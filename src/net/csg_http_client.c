#define _POSIX_C_SOURCE 200809L

#include "net/csg_http_client.h"

#include <errno.h>
#include <limits.h>
#include <netdb.h>
#include <netinet/tcp.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/types.h>
#include <unistd.h>

const char *csg_http_client_strerror(int err) {
    switch (err) {
        case CSG_HTTP_OK: return "ok";
        case CSG_HTTP_ERR_ARG: return "invalid argument";
        case CSG_HTTP_ERR_URL: return "invalid URL";
        case CSG_HTTP_ERR_BUF: return "buffer too small";
        case CSG_HTTP_ERR_SOCKET: return "TCP connect failed";
        case CSG_HTTP_ERR_TIMEOUT: return "socket timeout";
        case CSG_HTTP_ERR_TLS: return "TLS error";
        case CSG_HTTP_ERR_IO: return "I/O error";
        case CSG_HTTP_ERR_PARSE: return "HTTP parse error";
        case CSG_HTTP_ERR_HEADER_TOO_LARGE: return "HTTP headers exceed limit";
        case CSG_HTTP_ERR_BODY_TOO_LARGE: return "HTTP body exceeds limit";
        case CSG_HTTP_ERR_CHUNKED: return "invalid chunked encoding";
        case CSG_HTTP_ERR_MEM: return "out of memory";
        default: return "unknown HTTP client error";
    }
}

static char http_ascii_lower(char c) {
    if (c >= 'A' && c <= 'Z') {
        return (char)(c + ('a' - 'A'));
    }
    return c;
}

static bool http_ascii_ieq_n(const char *a, const char *b, size_t len) {
    for (size_t i = 0; i < len; ++i) {
        if (http_ascii_lower(a[i]) != http_ascii_lower(b[i])) {
            return false;
        }
    }
    return true;
}

static bool http_ascii_ieq(const char *a, const char *b) {
    size_t la = strlen(a);
    size_t lb = strlen(b);
    if (la != lb) {
        return false;
    }
    return http_ascii_ieq_n(a, b, la);
}

static bool http_ascii_icontains(const char *haystack, const char *needle) {
    size_t hlen = strlen(haystack);
    size_t nlen = strlen(needle);
    if (nlen == 0u || nlen > hlen) {
        return false;
    }
    for (size_t i = 0; i + nlen <= hlen; ++i) {
        if (http_ascii_ieq_n(haystack + i, needle, nlen)) {
            return true;
        }
    }
    return false;
}

static const char *http_trim_ws(const char *start, const char *end, size_t *len_out) {
    while (start < end && (*start == ' ' || *start == '\t' || *start == '\r' || *start == '\n')) {
        ++start;
    }
    while (end > start && (end[-1] == ' ' || end[-1] == '\t' || end[-1] == '\r' || end[-1] == '\n')) {
        --end;
    }
    *len_out = (size_t)(end - start);
    return start;
}

static bool http_has_crlf(const char *s) {
    if (!s) {
        return false;
    }
    for (const char *p = s; *p != '\0'; ++p) {
        if (*p == '\r' || *p == '\n') {
            return true;
        }
    }
    return false;
}

static bool http_append_str(char *out, size_t cap, size_t *off, const char *s, size_t len) {
    if (*off + len >= cap) {
        return false;
    }
    if (len > 0u) {
        memcpy(out + *off, s, len);
        *off += len;
    }
    out[*off] = '\0';
    return true;
}

static bool http_append_cstr(char *out, size_t cap, size_t *off, const char *s) {
    return http_append_str(out, cap, off, s, strlen(s));
}

int csg_http_parse_url(const char *url, csg_http_url_t *out) {
    if (!url || !out || url[0] == '\0') {
        return CSG_HTTP_ERR_ARG;
    }
    memset(out, 0, sizeof(*out));

    const char *sep = strstr(url, "://");
    if (!sep) {
        return CSG_HTTP_ERR_URL;
    }

    size_t scheme_len = (size_t)(sep - url);
    if (scheme_len == 4u && http_ascii_ieq_n(url, "http", 4u)) {
        memcpy(out->scheme, "http", 5u);
        out->use_tls = false;
        out->port = 80u;
    } else if (scheme_len == 5u && http_ascii_ieq_n(url, "https", 5u)) {
        memcpy(out->scheme, "https", 6u);
        out->use_tls = true;
        out->port = 443u;
    } else {
        return CSG_HTTP_ERR_URL;
    }

    const char *auth_start = sep + 3;
    const char *path_start = strpbrk(auth_start, "/?#");
    const char *auth_end = path_start ? path_start : (auth_start + strlen(auth_start));
    if (auth_end == auth_start) {
        return CSG_HTTP_ERR_URL;
    }

    const char *host_start = auth_start;
    const char *host_end = auth_end;
    const char *port_start = NULL;

    if (*host_start == '[') {
        const char *rb = memchr(host_start, ']', (size_t)(auth_end - host_start));
        if (!rb) {
            return CSG_HTTP_ERR_URL;
        }
        ++host_start;
        host_end = rb;
        if (rb + 1 < auth_end) {
            if (rb[1] != ':') {
                return CSG_HTTP_ERR_URL;
            }
            port_start = rb + 2;
        }
    } else {
        const char *colon = memchr(auth_start, ':', (size_t)(auth_end - auth_start));
        if (colon) {
            host_end = colon;
            port_start = colon + 1;
        }
    }

    size_t host_len = (size_t)(host_end - host_start);
    if (host_len == 0u || host_len >= sizeof(out->host)) {
        return CSG_HTTP_ERR_URL;
    }
    memcpy(out->host, host_start, host_len);
    out->host[host_len] = '\0';

    if (port_start) {
        size_t port_len = (size_t)(auth_end - port_start);
        if (port_len == 0u) {
            return CSG_HTTP_ERR_URL;
        }
        uint32_t port_val = 0u;
        for (size_t i = 0; i < port_len; ++i) {
            if (port_start[i] < '0' || port_start[i] > '9') {
                return CSG_HTTP_ERR_URL;
            }
            port_val = port_val * 10u + (uint32_t)(port_start[i] - '0');
            if (port_val > 65535u) {
                return CSG_HTTP_ERR_URL;
            }
        }
        if (port_val == 0u) {
            return CSG_HTTP_ERR_URL;
        }
        out->port = (uint16_t)port_val;
    }

    if (path_start && *path_start != '\0') {
        const char *frag = strchr(path_start, '#');
        size_t plen = frag ? (size_t)(frag - path_start) : strlen(path_start);
        if (*path_start == '?') {
            if (plen + 2u > sizeof(out->path)) {
                return CSG_HTTP_ERR_URL;
            }
            out->path[0] = '/';
            memcpy(out->path + 1u, path_start, plen);
            out->path[plen + 1u] = '\0';
        } else {
            if (plen >= sizeof(out->path)) {
                return CSG_HTTP_ERR_URL;
            }
            memcpy(out->path, path_start, plen);
            out->path[plen] = '\0';
        }
    } else {
        out->path[0] = '/';
        out->path[1] = '\0';
    }

    if (http_has_crlf(out->host) || http_has_crlf(out->path)) {
        return CSG_HTTP_ERR_URL;
    }

    return CSG_HTTP_OK;
}

static bool header_list_has(const csg_header_list_t *list, const char *name) {
    if (!list) {
        return false;
    }
    for (size_t i = 0; i < list->count; ++i) {
        if (http_ascii_ieq(list->items[i].name, name)) {
            return true;
        }
    }
    return false;
}

int csg_http_client_build_request_head(
    const csg_http_request_t *req,
    const csg_http_url_t *url,
    char *out,
    size_t cap,
    size_t *len_out
) {
    if (!req || !req->method || req->method[0] == '\0' || !url || !out || !len_out || cap == 0u) {
        return CSG_HTTP_ERR_ARG;
    }
    if (http_has_crlf(req->method)) {
        return CSG_HTTP_ERR_ARG;
    }
    if (req->headers && req->headers->count > CSG_MAX_HEADERS) {
        return CSG_HTTP_ERR_ARG;
    }

    size_t off = 0u;
    out[0] = '\0';

    if (!http_append_cstr(out, cap, &off, req->method) ||
        !http_append_cstr(out, cap, &off, " ") ||
        !http_append_cstr(out, cap, &off, url->path) ||
        !http_append_cstr(out, cap, &off, " HTTP/1.1\r\n")) {
        return CSG_HTTP_ERR_BUF;
    }

    bool has_host = header_list_has(req->headers, "Host");
    bool has_content_length = header_list_has(req->headers, "Content-Length");
    bool has_transfer_encoding = header_list_has(req->headers, "Transfer-Encoding");
    bool has_connection = header_list_has(req->headers, "Connection");

    if (!has_host) {
        char host_hdr[320];
        bool default_port = (!url->use_tls && url->port == 80u) || (url->use_tls && url->port == 443u);
        bool is_ipv6 = (strchr(url->host, ':') != NULL);
        int n = 0;
        if (default_port) {
            n = snprintf(host_hdr, sizeof(host_hdr), is_ipv6 ? "Host: [%s]\r\n" : "Host: %s\r\n", url->host);
        } else {
            n = snprintf(
                host_hdr,
                sizeof(host_hdr),
                is_ipv6 ? "Host: [%s]:%u\r\n" : "Host: %s:%u\r\n",
                url->host,
                (unsigned int)url->port
            );
        }
        if (n < 0 || (size_t)n >= sizeof(host_hdr) || !http_append_str(out, cap, &off, host_hdr, (size_t)n)) {
            return CSG_HTTP_ERR_BUF;
        }
    }

    if (req->headers && req->headers->count > 0u) {
        bool emitted[CSG_MAX_HEADERS];
        memset(emitted, 0, sizeof(emitted));

        const char *order = NULL;
        if (req->header_order && req->header_order[0] != '\0') {
            order = req->header_order;
        } else if (req->fingerprint && req->fingerprint->header_order &&
                   req->fingerprint->header_order[0] != '\0') {
            order = req->fingerprint->header_order;
        } else if (req->provider && req->provider->fingerprint.header_order &&
                   req->provider->fingerprint.header_order[0] != '\0') {
            order = req->provider->fingerprint.header_order;
        }

        if (order) {
            const char *p = order;
            while (*p != '\0') {
                const char *comma = strchr(p, ',');
                const char *end = comma ? comma : (p + strlen(p));
                size_t tlen = 0u;
                const char *tok = http_trim_ws(p, end, &tlen);
                if (tlen > 0u) {
                    char tok_buf[CSG_MAX_HEADER_NAME];
                    if (tlen >= sizeof(tok_buf)) {
                        return CSG_HTTP_ERR_ARG;
                    }
                    memcpy(tok_buf, tok, tlen);
                    tok_buf[tlen] = '\0';

                    for (size_t i = 0; i < req->headers->count; ++i) {
                        const csg_http_header_t *h = &req->headers->items[i];
                        if (!emitted[i] && h->name[0] != '\0' && http_ascii_ieq(h->name, tok_buf)) {
                            if (http_has_crlf(h->name) || http_has_crlf(h->value)) {
                                return CSG_HTTP_ERR_ARG;
                            }
                            if (!http_append_cstr(out, cap, &off, h->name) ||
                                !http_append_cstr(out, cap, &off, ": ") ||
                                !http_append_cstr(out, cap, &off, h->value) ||
                                !http_append_cstr(out, cap, &off, "\r\n")) {
                                return CSG_HTTP_ERR_BUF;
                            }
                            emitted[i] = true;
                        }
                    }
                }
                p = comma ? (comma + 1) : end;
            }
        }

        for (size_t i = 0; i < req->headers->count; ++i) {
            const csg_http_header_t *h = &req->headers->items[i];
            if (!emitted[i] && h->name[0] != '\0') {
                if (http_has_crlf(h->name) || http_has_crlf(h->value)) {
                    return CSG_HTTP_ERR_ARG;
                }
                if (!http_append_cstr(out, cap, &off, h->name) ||
                    !http_append_cstr(out, cap, &off, ": ") ||
                    !http_append_cstr(out, cap, &off, h->value) ||
                    !http_append_cstr(out, cap, &off, "\r\n")) {
                    return CSG_HTTP_ERR_BUF;
                }
            }
        }
    }

    if (req->body_len > 0u && !has_content_length && !has_transfer_encoding) {
        char cl_hdr[64];
        int n = snprintf(cl_hdr, sizeof(cl_hdr), "Content-Length: %zu\r\n", req->body_len);
        if (n < 0 || (size_t)n >= sizeof(cl_hdr) || !http_append_str(out, cap, &off, cl_hdr, (size_t)n)) {
            return CSG_HTTP_ERR_BUF;
        }
    }

    if (req->close_after_request && !has_connection) {
        if (!http_append_cstr(out, cap, &off, "Connection: close\r\n")) {
            return CSG_HTTP_ERR_BUF;
        }
    }

    if (!http_append_cstr(out, cap, &off, "\r\n")) {
        return CSG_HTTP_ERR_BUF;
    }

    *len_out = off;
    return CSG_HTTP_OK;
}

static int parse_hex_size(const char *s, size_t len, size_t *out) {
    if (len == 0u) {
        return CSG_HTTP_ERR_CHUNKED;
    }
    size_t val = 0u;
    for (size_t i = 0; i < len; ++i) {
        unsigned char c = (unsigned char)s[i];
        unsigned int digit = 0u;
        if (c >= '0' && c <= '9') {
            digit = (unsigned int)(c - '0');
        } else if (c >= 'a' && c <= 'f') {
            digit = 10u + (unsigned int)(c - 'a');
        } else if (c >= 'A' && c <= 'F') {
            digit = 10u + (unsigned int)(c - 'A');
        } else {
            return CSG_HTTP_ERR_CHUNKED;
        }
        if (val > (SIZE_MAX >> 4)) {
            return CSG_HTTP_ERR_CHUNKED;
        }
        val = (val << 4) | digit;
    }
    *out = val;
    return CSG_HTTP_OK;
}

static int find_crlf(const uint8_t *buf, size_t len, size_t start, size_t *pos_out) {
    for (size_t i = start; i + 1u < len; ++i) {
        if (buf[i] == '\r' && buf[i + 1u] == '\n') {
            *pos_out = i;
            return 0;
        }
    }
    return -1;
}

int csg_http_decode_chunked(
    const uint8_t *in,
    size_t in_len,
    uint8_t **out_buf,
    size_t *out_len,
    size_t max_bytes
) {
    if (!in || !out_buf || !out_len) {
        return CSG_HTTP_ERR_ARG;
    }
    *out_buf = NULL;
    *out_len = 0u;

    size_t limit = max_bytes > 0u ? max_bytes : CSG_HTTP_DEFAULT_MAX_RESPONSE_BYTES;
    size_t cap = 256u;
    if (cap > limit + 1u) {
        cap = limit + 1u;
    }
    uint8_t *dst = (uint8_t *)malloc(cap);
    if (!dst) {
        return CSG_HTTP_ERR_MEM;
    }
    size_t dst_len = 0u;
    size_t pos = 0u;

    for (;;) {
        size_t line_end = 0u;
        if (find_crlf(in, in_len, pos, &line_end) != 0) {
            free(dst);
            return CSG_HTTP_ERR_CHUNKED;
        }

        const char *size_start = (const char *)(in + pos);
        const char *size_end = (const char *)(in + line_end);
        const char *semi = memchr(size_start, ';', (size_t)(size_end - size_start));
        if (semi) {
            size_end = semi;
        }
        size_t trimmed_len = 0u;
        size_start = http_trim_ws(size_start, size_end, &trimmed_len);

        size_t chunk_len = 0u;
        if (parse_hex_size(size_start, trimmed_len, &chunk_len) != CSG_HTTP_OK) {
            free(dst);
            return CSG_HTTP_ERR_CHUNKED;
        }

        pos = line_end + 2u;

        if (chunk_len == 0u) {
            /* Skip optional trailer headers until empty CRLF line. */
            for (;;) {
                size_t tr_end = 0u;
                if (find_crlf(in, in_len, pos, &tr_end) != 0) {
                    free(dst);
                    return CSG_HTTP_ERR_CHUNKED;
                }
                if (tr_end == pos) {
                    dst[dst_len] = '\0';
                    *out_buf = dst;
                    *out_len = dst_len;
                    return CSG_HTTP_OK;
                }
                pos = tr_end + 2u;
            }
        }

        if (chunk_len > in_len - pos || in_len - pos - chunk_len < 2u) {
            free(dst);
            return CSG_HTTP_ERR_CHUNKED;
        }
        if (in[pos + chunk_len] != '\r' || in[pos + chunk_len + 1u] != '\n') {
            free(dst);
            return CSG_HTTP_ERR_CHUNKED;
        }
        if (chunk_len > limit - dst_len) {
            free(dst);
            return CSG_HTTP_ERR_BODY_TOO_LARGE;
        }

        size_t needed = dst_len + chunk_len + 1u;
        if (needed > cap) {
            size_t new_cap = cap;
            while (new_cap < needed) {
                if (new_cap > (SIZE_MAX / 2u)) {
                    new_cap = needed;
                    break;
                }
                new_cap *= 2u;
            }
            if (new_cap > limit + 1u) {
                new_cap = limit + 1u;
            }
            uint8_t *tmp = (uint8_t *)realloc(dst, new_cap);
            if (!tmp) {
                free(dst);
                return CSG_HTTP_ERR_MEM;
            }
            dst = tmp;
            cap = new_cap;
        }

        memcpy(dst + dst_len, in + pos, chunk_len);
        dst_len += chunk_len;
        pos += chunk_len + 2u;
    }
}

static int apply_socket_timeouts(int fd, uint32_t send_ms, uint32_t recv_ms) {
    struct timeval tv_send;
    tv_send.tv_sec = (time_t)(send_ms / 1000u);
    tv_send.tv_usec = (suseconds_t)((send_ms % 1000u) * 1000u);
    if (setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv_send, sizeof(tv_send)) != 0) {
        return CSG_HTTP_ERR_SOCKET;
    }

    struct timeval tv_recv;
    tv_recv.tv_sec = (time_t)(recv_ms / 1000u);
    tv_recv.tv_usec = (suseconds_t)((recv_ms % 1000u) * 1000u);
    if (setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv_recv, sizeof(tv_recv)) != 0) {
        return CSG_HTTP_ERR_SOCKET;
    }
    return CSG_HTTP_OK;
}

static int tcp_connect_timed(const char *host, uint16_t port, uint32_t send_ms, uint32_t recv_ms) {
    char port_str[16];
    snprintf(port_str, sizeof(port_str), "%u", (unsigned int)port);

    struct addrinfo hints;
    memset(&hints, 0, sizeof(hints));
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_family = AF_UNSPEC;

    struct addrinfo *res = NULL;
    if (getaddrinfo(host, port_str, &hints, &res) != 0) {
        return -1;
    }

    int fd = -1;
    for (struct addrinfo *it = res; it != NULL; it = it->ai_next) {
        int cand = socket(it->ai_family, it->ai_socktype, it->ai_protocol);
        if (cand < 0) {
            continue;
        }
        if (apply_socket_timeouts(cand, send_ms, recv_ms) != CSG_HTTP_OK) {
            close(cand);
            continue;
        }
        if (connect(cand, it->ai_addr, it->ai_addrlen) == 0) {
            int nodelay = 1;
            (void)setsockopt(cand, IPPROTO_TCP, TCP_NODELAY, &nodelay, sizeof(nodelay));
            fd = cand;
            break;
        }
        close(cand);
    }
    freeaddrinfo(res);
    return fd;
}

typedef struct http_stream {
    bool use_tls;
    int fd;
    csg_tls_h2_conn_t tls;
    csg_tls_openssl_t owned_ossl;
    bool owns_ossl;
    bool owns_ssl_ctx;
} http_stream_t;

#define HTTP_TLS_CTX_CACHE_CAP 16u

typedef struct http_tls_ctx_entry {
    bool used;
    bool verify_peer;
    char alpn[64];
    char min_tls[16];
    char tls_ciphers[256];
    char tls_curves[256];
    char h2_settings[256];
    uint32_t h2_window_update;
    void *ctx;
} http_tls_ctx_entry_t;

static pthread_mutex_t g_http_tls_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_tls_openssl_t g_http_ossl;
static bool g_http_ossl_loaded = false;
static http_tls_ctx_entry_t g_http_tls_cache[HTTP_TLS_CTX_CACHE_CAP];

static void http_resolve_fingerprint(
    const csg_http_request_t *req,
    csg_tls_h2_fingerprint_t *out
) {
    memset(out, 0, sizeof(*out));
    if (req->fingerprint) {
        *out = *req->fingerprint;
    } else if (req->provider) {
        *out = req->provider->fingerprint;
    }
    if (!out->alpn || out->alpn[0] == '\0') {
        out->alpn = req->prefer_h2 ? "h2,http/1.1" : "http/1.1";
    }
    if (!out->min_tls || out->min_tls[0] == '\0') {
        out->min_tls = "TLSv1.3";
    }
}

static bool http_copy_key_str(char *dst, size_t cap, const char *src) {
    const char *s = src ? src : "";
    size_t len = strlen(s);
    if (len >= cap) {
        return false;
    }
    memcpy(dst, s, len + 1u);
    return true;
}

static int http_get_cached_tls_ctx(
    const csg_tls_h2_fingerprint_t *fp,
    bool verify_peer,
    const csg_tls_openssl_t **out_ossl,
    void **out_ctx,
    bool *out_cached
) {
    *out_ossl = NULL;
    *out_ctx = NULL;
    *out_cached = false;

    if (!fp) {
        return CSG_HTTP_ERR_ARG;
    }
    if (fp->h2_settings && fp->h2_settings[0] != '\0') {
        csg_h2_setting_t parsed[CSG_H2_MAX_SETTINGS];
        size_t count = 0u;
        if (csg_h2_parse_settings(fp->h2_settings, parsed, CSG_H2_MAX_SETTINGS, &count) != CSG_TLS_H2_OK) {
            return CSG_HTTP_ERR_TLS;
        }
    }

    http_tls_ctx_entry_t key;
    memset(&key, 0, sizeof(key));
    key.verify_peer = verify_peer;
    key.h2_window_update = fp->h2_window_update;
    bool cacheable =
        http_copy_key_str(key.alpn, sizeof(key.alpn), fp->alpn) &&
        http_copy_key_str(key.min_tls, sizeof(key.min_tls), fp->min_tls) &&
        http_copy_key_str(key.tls_ciphers, sizeof(key.tls_ciphers), fp->tls_ciphers) &&
        http_copy_key_str(key.tls_curves, sizeof(key.tls_curves), fp->tls_curves) &&
        http_copy_key_str(key.h2_settings, sizeof(key.h2_settings), fp->h2_settings);

    pthread_mutex_lock(&g_http_tls_mu);
    if (!g_http_ossl_loaded) {
        if (csg_tls_openssl_load(&g_http_ossl) != CSG_TLS_H2_OK) {
            pthread_mutex_unlock(&g_http_tls_mu);
            return CSG_HTTP_ERR_TLS;
        }
        g_http_ossl_loaded = true;
    }

    if (cacheable) {
        for (size_t i = 0; i < HTTP_TLS_CTX_CACHE_CAP; ++i) {
            const http_tls_ctx_entry_t *e = &g_http_tls_cache[i];
            if (e->used &&
                e->verify_peer == key.verify_peer &&
                e->h2_window_update == key.h2_window_update &&
                strcmp(e->alpn, key.alpn) == 0 &&
                strcmp(e->min_tls, key.min_tls) == 0 &&
                strcmp(e->tls_ciphers, key.tls_ciphers) == 0 &&
                strcmp(e->tls_curves, key.tls_curves) == 0 &&
                strcmp(e->h2_settings, key.h2_settings) == 0) {
                *out_ossl = &g_http_ossl;
                *out_ctx = e->ctx;
                *out_cached = true;
                pthread_mutex_unlock(&g_http_tls_mu);
                return CSG_HTTP_OK;
            }
        }
    }

    const void *method = g_http_ossl.TLS_client_method();
    if (!method) {
        pthread_mutex_unlock(&g_http_tls_mu);
        return CSG_HTTP_ERR_TLS;
    }
    void *ctx = g_http_ossl.SSL_CTX_new(method);
    if (!ctx) {
        pthread_mutex_unlock(&g_http_tls_mu);
        return CSG_HTTP_ERR_TLS;
    }
    if (csg_tls_ctx_configure_fingerprint(&g_http_ossl, ctx, fp, verify_peer) != CSG_TLS_H2_OK) {
        g_http_ossl.SSL_CTX_free(ctx);
        pthread_mutex_unlock(&g_http_tls_mu);
        return CSG_HTTP_ERR_TLS;
    }

    if (cacheable) {
        for (size_t i = 0; i < HTTP_TLS_CTX_CACHE_CAP; ++i) {
            if (!g_http_tls_cache[i].used) {
                g_http_tls_cache[i] = key;
                g_http_tls_cache[i].used = true;
                g_http_tls_cache[i].ctx = ctx;
                *out_cached = true;
                break;
            }
        }
    }

    *out_ossl = &g_http_ossl;
    *out_ctx = ctx;
    pthread_mutex_unlock(&g_http_tls_mu);
    return CSG_HTTP_OK;
}

static void http_stream_close(http_stream_t *s) {
    if (!s) {
        return;
    }
    if (s->use_tls) {
        if (!s->owns_ssl_ctx) {
            s->tls.ssl_ctx = NULL;
        }
        csg_tls_h2_close(&s->tls);
        s->owns_ssl_ctx = false;
        if (s->owns_ossl) {
            csg_tls_openssl_unload(&s->owned_ossl);
            s->owns_ossl = false;
        }
    } else if (s->fd >= 0) {
        close(s->fd);
        s->fd = -1;
    }
}

static int http_stream_send_all(http_stream_t *s, const uint8_t *data, size_t len) {
    if (s->use_tls) {
        int rc = csg_tls_h2_send_all(&s->tls, data, len);
        return (rc == CSG_TLS_H2_OK) ? CSG_HTTP_OK : CSG_HTTP_ERR_IO;
    }
    size_t sent = 0u;
    while (sent < len) {
        ssize_t n = send(s->fd, data + sent, len - sent, 0);
        if (n < 0) {
            if (errno == EINTR) {
                continue;
            }
            if (errno == EAGAIN || errno == EWOULDBLOCK) {
                return CSG_HTTP_ERR_TIMEOUT;
            }
            return CSG_HTTP_ERR_IO;
        }
        if (n == 0) {
            return CSG_HTTP_ERR_IO;
        }
        sent += (size_t)n;
    }
    return CSG_HTTP_OK;
}

static int http_stream_recv(http_stream_t *s, uint8_t *buf, size_t cap, size_t *nread_out, bool *eof_out) {
    *nread_out = 0u;
    *eof_out = false;
    if (s->use_tls) {
        int want = cap > (size_t)INT_MAX ? INT_MAX : (int)cap;
        int n = s->tls.ossl->SSL_read(s->tls.ssl, buf, want);
        if (n > 0) {
            *nread_out = (size_t)n;
            return CSG_HTTP_OK;
        }
        int err = s->tls.ossl->SSL_get_error(s->tls.ssl, n);
        /* SSL_ERROR_ZERO_RETURN (6) means clean TLS close_notify; errno timeout means SO_RCVTIMEO. */
        if (err == 6) {
            *eof_out = true;
            return CSG_HTTP_OK;
        }
        if (errno == EAGAIN || errno == EWOULDBLOCK) {
            return CSG_HTTP_ERR_TIMEOUT;
        }
        if (n == 0) {
            *eof_out = true;
            return CSG_HTTP_OK;
        }
        return CSG_HTTP_ERR_IO;
    }

    for (;;) {
        ssize_t n = recv(s->fd, buf, cap, 0);
        if (n > 0) {
            *nread_out = (size_t)n;
            return CSG_HTTP_OK;
        }
        if (n == 0) {
            *eof_out = true;
            return CSG_HTTP_OK;
        }
        if (errno == EINTR) {
            continue;
        }
        if (errno == EAGAIN || errno == EWOULDBLOCK) {
            return CSG_HTTP_ERR_TIMEOUT;
        }
        return CSG_HTTP_ERR_IO;
    }
}

static int http_stream_dial_tls(
    http_stream_t *s,
    const csg_http_url_t *url,
    const csg_http_request_t *req,
    uint32_t send_ms,
    uint32_t recv_ms
) {
    csg_tls_h2_fingerprint_t fp;
    http_resolve_fingerprint(req, &fp);

    const csg_tls_openssl_t *ossl = NULL;
    void *ctx = NULL;
    bool owns_ctx = false;

    if (!req->ossl) {
        bool cached = false;
        int rc = http_get_cached_tls_ctx(&fp, req->verify_peer, &ossl, &ctx, &cached);
        if (rc != CSG_HTTP_OK) {
            return rc;
        }
        owns_ctx = !cached;
    } else {
        ossl = req->ossl;
        if (fp.h2_settings && fp.h2_settings[0] != '\0') {
            csg_h2_setting_t parsed[CSG_H2_MAX_SETTINGS];
            size_t count = 0u;
            if (csg_h2_parse_settings(fp.h2_settings, parsed, CSG_H2_MAX_SETTINGS, &count) != CSG_TLS_H2_OK) {
                return CSG_HTTP_ERR_TLS;
            }
        }
        const void *method = ossl->TLS_client_method();
        if (!method) {
            return CSG_HTTP_ERR_TLS;
        }
        ctx = ossl->SSL_CTX_new(method);
        if (!ctx) {
            return CSG_HTTP_ERR_TLS;
        }
        owns_ctx = true;
        if (csg_tls_ctx_configure_fingerprint(ossl, ctx, &fp, req->verify_peer) != CSG_TLS_H2_OK) {
            ossl->SSL_CTX_free(ctx);
            return CSG_HTTP_ERR_TLS;
        }
    }

    memset(&s->tls, 0, sizeof(s->tls));
    s->tls.ossl = ossl;
    s->tls.ssl_ctx = ctx;
    s->tls.fd = -1;
    s->owns_ssl_ctx = owns_ctx;

    /* Set SO_RCVTIMEO/SO_SNDTIMEO before SSL_connect so stalled handshakes also time out. */
    int fd = tcp_connect_timed(url->host, url->port, send_ms, recv_ms);
    if (fd < 0) {
        return CSG_HTTP_ERR_SOCKET;
    }
    s->tls.fd = fd;

    void *ssl = ossl->SSL_new(ctx);
    if (!ssl) {
        return CSG_HTTP_ERR_TLS;
    }
    s->tls.ssl = ssl;

    if (ossl->SSL_set_fd(ssl, fd) != 1) {
        return CSG_HTTP_ERR_TLS;
    }

    char host_buf[256];
    size_t hlen = strlen(url->host);
    if (hlen >= sizeof(host_buf)) {
        return CSG_HTTP_ERR_URL;
    }
    memcpy(host_buf, url->host, hlen + 1u);
    if (ossl->SSL_ctrl(ssl, CSG_SSL_CTRL_SET_TLSEXT_HOSTNAME, CSG_TLSEXT_NAMETYPE_host_name, host_buf) != 1) {
        return CSG_HTTP_ERR_TLS;
    }

    if (ossl->SSL_connect(ssl) != 1) {
        return CSG_HTTP_ERR_TLS;
    }

    const unsigned char *alpn_data = NULL;
    unsigned int alpn_len = 0u;
    ossl->SSL_get0_alpn_selected(ssl, &alpn_data, &alpn_len);
    if (alpn_data && alpn_len > 0u) {
        size_t copy = alpn_len < sizeof(s->tls.negotiated_alpn) - 1u ? alpn_len : sizeof(s->tls.negotiated_alpn) - 1u;
        memcpy(s->tls.negotiated_alpn, alpn_data, copy);
        s->tls.negotiated_alpn[copy] = '\0';
    }

    const char *ver = ossl->SSL_get_version(ssl);
    if (ver) {
        snprintf(s->tls.tls_version, sizeof(s->tls.tls_version), "%s", ver);
    }

    const void *cipher = ossl->SSL_get_current_cipher(ssl);
    if (cipher) {
        const char *cname = ossl->SSL_CIPHER_get_name(cipher);
        if (cname) {
            snprintf(s->tls.tls_cipher, sizeof(s->tls.tls_cipher), "%s", cname);
        }
    }

    return CSG_HTTP_OK;
}

static int parse_response_head(
    const char *head,
    size_t head_len,
    csg_http_response_t *resp,
    bool *has_content_length_out,
    size_t *content_length_out
) {
    *has_content_length_out = false;
    *content_length_out = 0u;

    const char *end = head + head_len;
    const char *line_end = strstr(head, "\r\n");
    if (!line_end || line_end > end) {
        line_end = end;
    }

    const char *sp1 = memchr(head, ' ', (size_t)(line_end - head));
    if (!sp1) {
        return CSG_HTTP_ERR_PARSE;
    }
    size_t ver_len = (size_t)(sp1 - head);
    if (ver_len == 0u || ver_len >= sizeof(resp->http_version)) {
        return CSG_HTTP_ERR_PARSE;
    }
    memcpy(resp->http_version, head, ver_len);
    resp->http_version[ver_len] = '\0';

    const char *code_start = sp1 + 1;
    while (code_start < line_end && *code_start == ' ') {
        ++code_start;
    }
    if ((size_t)(line_end - code_start) < 3u) {
        return CSG_HTTP_ERR_PARSE;
    }
    int status = 0;
    for (size_t i = 0; i < 3u; ++i) {
        if (code_start[i] < '0' || code_start[i] > '9') {
            return CSG_HTTP_ERR_PARSE;
        }
        status = status * 10 + (code_start[i] - '0');
    }
    resp->status_code = status;

    const char *reason_start = code_start + 3;
    while (reason_start < line_end && *reason_start == ' ') {
        ++reason_start;
    }
    size_t rlen = (size_t)(line_end - reason_start);
    if (rlen >= sizeof(resp->reason)) {
        rlen = sizeof(resp->reason) - 1u;
    }
    memcpy(resp->reason, reason_start, rlen);
    resp->reason[rlen] = '\0';

    const char *p = (line_end + 2 <= end) ? (line_end + 2) : end;
    while (p < end) {
        const char *nl = strstr(p, "\r\n");
        const char *cur_end = (nl && nl <= end) ? nl : end;
        if (cur_end == p) {
            break;
        }
        const char *colon = memchr(p, ':', (size_t)(cur_end - p));
        if (!colon) {
            return CSG_HTTP_ERR_PARSE;
        }

        size_t nlen = 0u;
        const char *name = http_trim_ws(p, colon, &nlen);
        size_t vlen = 0u;
        const char *val = http_trim_ws(colon + 1, cur_end, &vlen);

        if (resp->headers.count < CSG_MAX_HEADERS && nlen > 0u) {
            csg_http_header_t *hdr = &resp->headers.items[resp->headers.count++];
            size_t cn = nlen < sizeof(hdr->name) - 1u ? nlen : sizeof(hdr->name) - 1u;
            size_t cv = vlen < sizeof(hdr->value) - 1u ? vlen : sizeof(hdr->value) - 1u;
            memcpy(hdr->name, name, cn);
            hdr->name[cn] = '\0';
            memcpy(hdr->value, val, cv);
            hdr->value[cv] = '\0';

            if (http_ascii_ieq(hdr->name, "Transfer-Encoding") && http_ascii_icontains(hdr->value, "chunked")) {
                resp->is_chunked = true;
            } else if (http_ascii_ieq(hdr->name, "Content-Length")) {
                size_t cl = 0u;
                bool ok = (hdr->value[0] != '\0');
                for (size_t i = 0; ok && hdr->value[i] != '\0'; ++i) {
                    if (hdr->value[i] < '0' || hdr->value[i] > '9') {
                        ok = false;
                        break;
                    }
                    unsigned int d = (unsigned int)(hdr->value[i] - '0');
                    if (cl > (SIZE_MAX - d) / 10u) {
                        return CSG_HTTP_ERR_PARSE;
                    }
                    cl = cl * 10u + d;
                }
                if (!ok) {
                    return CSG_HTTP_ERR_PARSE;
                }
                *has_content_length_out = true;
                *content_length_out = cl;
            }
        }

        p = (cur_end + 2 <= end) ? (cur_end + 2) : end;
    }

    return CSG_HTTP_OK;
}

static bool buf_append(uint8_t **buf, size_t *len, size_t *cap, const uint8_t *src, size_t n, size_t max_bytes) {
    if (n > max_bytes - *len) {
        return false;
    }
    size_t needed = *len + n + 1u;
    if (needed > *cap) {
        size_t new_cap = *cap > 0u ? *cap : 4096u;
        while (new_cap < needed) {
            if (new_cap > (SIZE_MAX / 2u)) {
                new_cap = needed;
                break;
            }
            new_cap *= 2u;
        }
        if (new_cap > max_bytes + 1u) {
            new_cap = max_bytes + 1u;
        }
        uint8_t *tmp = (uint8_t *)realloc(*buf, new_cap);
        if (!tmp) {
            return false;
        }
        *buf = tmp;
        *cap = new_cap;
    }
    if (n > 0u) {
        memcpy(*buf + *len, src, n);
        *len += n;
    }
    (*buf)[*len] = '\0';
    return true;
}

static bool raw_chunked_complete(const uint8_t *buf, size_t len) {
    size_t pos = 0u;
    for (;;) {
        size_t line_end = 0u;
        if (find_crlf(buf, len, pos, &line_end) != 0) {
            return false;
        }
        const char *size_start = (const char *)(buf + pos);
        const char *size_end = (const char *)(buf + line_end);
        const char *semi = memchr(size_start, ';', (size_t)(size_end - size_start));
        if (semi) {
            size_end = semi;
        }
        size_t trimmed_len = 0u;
        size_start = http_trim_ws(size_start, size_end, &trimmed_len);
        size_t chunk_len = 0u;
        if (parse_hex_size(size_start, trimmed_len, &chunk_len) != CSG_HTTP_OK) {
            return true;
        }
        pos = line_end + 2u;
        if (chunk_len == 0u) {
            for (;;) {
                size_t tr_end = 0u;
                if (find_crlf(buf, len, pos, &tr_end) != 0) {
                    return false;
                }
                if (tr_end == pos) {
                    return true;
                }
                pos = tr_end + 2u;
            }
        }
        if (chunk_len > len - pos || len - pos - chunk_len < 2u) {
            return false;
        }
        pos += chunk_len + 2u;
    }
}

int csg_http_client_request(const csg_http_request_t *req, csg_http_response_t *resp) {
    if (!req || !resp || !req->method || !req->url) {
        return CSG_HTTP_ERR_ARG;
    }
    if (req->body_len > 0u && !req->body) {
        return CSG_HTTP_ERR_ARG;
    }
    memset(resp, 0, sizeof(*resp));

    csg_http_url_t url;
    int rc = csg_http_parse_url(req->url, &url);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }

    char head_buf[16384];
    size_t head_len = 0u;
    rc = csg_http_client_build_request_head(req, &url, head_buf, sizeof(head_buf), &head_len);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }

    uint32_t send_ms = req->connect_timeout_ms > 0u ? req->connect_timeout_ms : CSG_HTTP_DEFAULT_CONNECT_TIMEOUT_MS;
    uint32_t recv_ms = req->recv_timeout_ms > 0u ? req->recv_timeout_ms : CSG_HTTP_DEFAULT_RECV_TIMEOUT_MS;
    size_t max_bytes = req->max_response_bytes > 0u ? req->max_response_bytes : CSG_HTTP_DEFAULT_MAX_RESPONSE_BYTES;

    http_stream_t stream;
    memset(&stream, 0, sizeof(stream));
    stream.use_tls = url.use_tls;
    stream.fd = -1;

    if (url.use_tls) {
        rc = http_stream_dial_tls(&stream, &url, req, send_ms, recv_ms);
        if (rc != CSG_HTTP_OK) {
            http_stream_close(&stream);
            return rc;
        }
        snprintf(resp->tls_version, sizeof(resp->tls_version), "%s", stream.tls.tls_version);
        snprintf(resp->tls_cipher, sizeof(resp->tls_cipher), "%s", stream.tls.tls_cipher);
        snprintf(resp->negotiated_alpn, sizeof(resp->negotiated_alpn), "%s", stream.tls.negotiated_alpn);
    } else {
        stream.fd = tcp_connect_timed(url.host, url.port, send_ms, recv_ms);
        if (stream.fd < 0) {
            return CSG_HTTP_ERR_SOCKET;
        }
    }

    rc = http_stream_send_all(&stream, (const uint8_t *)head_buf, head_len);
    if (rc == CSG_HTTP_OK && req->body_len > 0u) {
        rc = http_stream_send_all(&stream, req->body, req->body_len);
    }
    if (rc != CSG_HTTP_OK) {
        http_stream_close(&stream);
        return rc;
    }

    uint8_t *raw = NULL;
    size_t raw_len = 0u;
    size_t raw_cap = 0u;
    size_t raw_limit = CSG_HTTP_MAX_HEADER_BYTES + max_bytes;
    if (raw_limit < max_bytes) {
        raw_limit = max_bytes;
    }

    size_t header_end = 0u;
    bool got_headers = false;
    bool eof = false;
    uint8_t tmp[8192];

    while (!got_headers) {
        size_t nread = 0u;
        rc = http_stream_recv(&stream, tmp, sizeof(tmp), &nread, &eof);
        if (rc != CSG_HTTP_OK) {
            free(raw);
            http_stream_close(&stream);
            return rc;
        }
        if (nread > 0u) {
            if (!buf_append(&raw, &raw_len, &raw_cap, tmp, nread, raw_limit)) {
                free(raw);
                http_stream_close(&stream);
                return CSG_HTTP_ERR_HEADER_TOO_LARGE;
            }
            for (size_t i = 0; i + 3u < raw_len; ++i) {
                if (raw[i] == '\r' && raw[i + 1u] == '\n' && raw[i + 2u] == '\r' && raw[i + 3u] == '\n') {
                    header_end = i;
                    got_headers = true;
                    break;
                }
            }
            if (!got_headers && raw_len > CSG_HTTP_MAX_HEADER_BYTES) {
                free(raw);
                http_stream_close(&stream);
                return CSG_HTTP_ERR_HEADER_TOO_LARGE;
            }
        }
        if (eof && !got_headers) {
            free(raw);
            http_stream_close(&stream);
            return CSG_HTTP_ERR_PARSE;
        }
    }

    bool has_cl = false;
    size_t content_length = 0u;
    rc = parse_response_head((const char *)raw, header_end, resp, &has_cl, &content_length);
    if (rc != CSG_HTTP_OK) {
        free(raw);
        http_stream_close(&stream);
        return rc;
    }

    size_t body_offset = header_end + 4u;
    bool no_body = http_ascii_ieq(req->method, "HEAD") ||
                   resp->status_code == 204 ||
                   resp->status_code == 304 ||
                   (resp->status_code >= 100 && resp->status_code < 200);

    if (no_body) {
        resp->body = (uint8_t *)calloc(1u, 1u);
        resp->body_len = 0u;
        free(raw);
        http_stream_close(&stream);
        return resp->body ? CSG_HTTP_OK : CSG_HTTP_ERR_MEM;
    }

    while (!eof) {
        size_t have = raw_len > body_offset ? (raw_len - body_offset) : 0u;
        if (!resp->is_chunked && has_cl && have >= content_length) {
            break;
        }
        if (resp->is_chunked && have > 0u && raw_chunked_complete(raw + body_offset, have)) {
            break;
        }
        size_t nread = 0u;
        rc = http_stream_recv(&stream, tmp, sizeof(tmp), &nread, &eof);
        if (rc != CSG_HTTP_OK) {
            free(raw);
            http_stream_close(&stream);
            csg_http_response_free(resp);
            return rc;
        }
        if (nread > 0u) {
            if (!buf_append(&raw, &raw_len, &raw_cap, tmp, nread, raw_limit)) {
                free(raw);
                http_stream_close(&stream);
                csg_http_response_free(resp);
                return CSG_HTTP_ERR_BODY_TOO_LARGE;
            }
        }
    }

    http_stream_close(&stream);

    const uint8_t *body_src = raw + body_offset;
    size_t body_avail = raw_len > body_offset ? (raw_len - body_offset) : 0u;

    if (resp->is_chunked) {
        rc = csg_http_decode_chunked(body_src, body_avail, &resp->body, &resp->body_len, max_bytes);
        free(raw);
        if (rc != CSG_HTTP_OK) {
            csg_http_response_free(resp);
            return rc;
        }
        return CSG_HTTP_OK;
    }

    size_t copy_len = has_cl ? (content_length < body_avail ? content_length : body_avail) : body_avail;
    if (has_cl && body_avail < content_length) {
        free(raw);
        csg_http_response_free(resp);
        return CSG_HTTP_ERR_PARSE;
    }
    if (copy_len > max_bytes) {
        free(raw);
        csg_http_response_free(resp);
        return CSG_HTTP_ERR_BODY_TOO_LARGE;
    }

    uint8_t *out_body = (uint8_t *)malloc(copy_len + 1u);
    if (!out_body) {
        free(raw);
        csg_http_response_free(resp);
        return CSG_HTTP_ERR_MEM;
    }
    if (copy_len > 0u) {
        memcpy(out_body, body_src, copy_len);
    }
    out_body[copy_len] = '\0';
    resp->body = out_body;
    resp->body_len = copy_len;
    free(raw);
    return CSG_HTTP_OK;
}

const char *csg_http_response_get_header(const csg_http_response_t *resp, const char *name) {
    if (!resp || !name) {
        return NULL;
    }
    for (size_t i = 0; i < resp->headers.count; ++i) {
        if (http_ascii_ieq(resp->headers.items[i].name, name)) {
            return resp->headers.items[i].value;
        }
    }
    return NULL;
}

void csg_http_response_free(csg_http_response_t *resp) {
    if (!resp) {
        return;
    }
    free(resp->body);
    memset(resp, 0, sizeof(*resp));
}
