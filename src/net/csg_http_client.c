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
        case CSG_HTTP_ERR_GZIP: return "invalid gzip/DEFLATE stream";
        case CSG_HTTP_ERR_H2: return "HTTP/2 protocol error";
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
    if (!out->tls_ciphers || out->tls_ciphers[0] == '\0') {
        out->tls_ciphers =
            "TLS_AES_128_GCM_SHA256:TLS_CHACHA20_POLY1305_SHA256:TLS_AES_256_GCM_SHA384";
    }
    if (!out->tls_curves || out->tls_curves[0] == '\0') {
        out->tls_curves = "X25519MLKEM768:X25519:P-256:P-384";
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

/* --------------------------------------------------------------------------
 * Pure ISO C11 CRC-32 IEEE (0xEDB88320) for RFC 1952 gzip trailer checking.
 * -------------------------------------------------------------------------- */

static uint32_t g_crc32_table[256];
static pthread_once_t g_crc32_once = PTHREAD_ONCE_INIT;

static void crc32_init_table(void) {
    for (uint32_t i = 0u; i < 256u; ++i) {
        uint32_t c = i;
        for (int k = 0; k < 8; ++k) {
            c = (c & 1u) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
        }
        g_crc32_table[i] = c;
    }
}

static uint32_t http_crc32_ieee(uint32_t init, const uint8_t *buf, size_t len) {
    pthread_once(&g_crc32_once, crc32_init_table);
    uint32_t crc = init ^ 0xFFFFFFFFu;
    for (size_t i = 0u; i < len; ++i) {
        crc = g_crc32_table[(crc ^ buf[i]) & 0xFFu] ^ (crc >> 8);
    }
    return crc ^ 0xFFFFFFFFu;
}

/* --------------------------------------------------------------------------
 * Pure ISO C11 RFC 1952 gzip / RFC 1951 DEFLATE inflater.
 * -------------------------------------------------------------------------- */

typedef struct inflate_bits {
    const uint8_t *src;
    size_t len;
    size_t pos;
    uint64_t bitbuf;
    int bitcnt;
} inflate_bits_t;

static void inflate_ensure(inflate_bits_t *b, int need) {
    while (b->bitcnt < need && b->pos < b->len && b->bitcnt <= 56) {
        b->bitbuf |= ((uint64_t)b->src[b->pos++]) << b->bitcnt;
        b->bitcnt += 8;
    }
}

static int inflate_read_bits(inflate_bits_t *b, int n, uint32_t *out) {
    if (n == 0) {
        *out = 0u;
        return 0;
    }
    inflate_ensure(b, n);
    if (b->bitcnt < n) {
        return -1;
    }
    uint64_t mask = (n == 64) ? ~UINT64_C(0) : ((UINT64_C(1) << n) - 1u);
    *out = (uint32_t)(b->bitbuf & mask);
    b->bitbuf >>= n;
    b->bitcnt -= n;
    return 0;
}

static void inflate_align_byte(inflate_bits_t *b) {
    int rem = b->bitcnt & 7;
    if (rem > 0) {
        b->bitbuf >>= rem;
        b->bitcnt -= rem;
    }
}

static void inflate_rewind_buffered_bytes(inflate_bits_t *b) {
    inflate_align_byte(b);
    while (b->bitcnt >= 8 && b->pos > 0u) {
        b->pos--;
        b->bitcnt -= 8;
    }
    b->bitbuf = 0u;
    b->bitcnt = 0;
}

#define INFLATE_MAXBITS 15
#define INFLATE_MAXSYMS 288

typedef struct inflate_huff {
    int counts[INFLATE_MAXBITS + 1];
    uint16_t symbols[INFLATE_MAXSYMS];
} inflate_huff_t;

static int inflate_huff_build(inflate_huff_t *h, const uint8_t *lens, int nsyms) {
    if (nsyms < 0 || nsyms > INFLATE_MAXSYMS) {
        return -1;
    }
    memset(h->counts, 0, sizeof(h->counts));
    for (int i = 0; i < nsyms; ++i) {
        if (lens[i] > INFLATE_MAXBITS) {
            return -1;
        }
        h->counts[lens[i]]++;
    }
    if (h->counts[0] == nsyms) {
        /* Empty tree: valid for unused dynamic distance table. */
        return 0;
    }
    int left = 1;
    for (int len = 1; len <= INFLATE_MAXBITS; ++len) {
        left <<= 1;
        left -= h->counts[len];
        if (left < 0) {
            return -1;
        }
    }
    int offs[INFLATE_MAXBITS + 1];
    offs[1] = 0;
    for (int len = 1; len < INFLATE_MAXBITS; ++len) {
        offs[len + 1] = offs[len] + h->counts[len];
    }
    for (int sym = 0; sym < nsyms; ++sym) {
        int l = (int)lens[sym];
        if (l != 0) {
            h->symbols[offs[l]++] = (uint16_t)sym;
        }
    }
    return 0;
}

static int inflate_huff_decode(inflate_bits_t *b, const inflate_huff_t *h, uint32_t *sym_out) {
    uint32_t code = 0u;
    uint32_t first = 0u;
    int index = 0;
    for (int len = 1; len <= INFLATE_MAXBITS; ++len) {
        uint32_t bit = 0u;
        if (inflate_read_bits(b, 1, &bit) != 0) {
            return -1;
        }
        code |= bit;
        int count = h->counts[len];
        if (code < first + (uint32_t)count) {
            *sym_out = h->symbols[index + (int)(code - first)];
            return 0;
        }
        index += count;
        first += (uint32_t)count;
        first <<= 1;
        code <<= 1;
    }
    return -1;
}

static int inflate_out_reserve(uint8_t **out, size_t *cap, size_t need, size_t limit) {
    if (need <= *cap) {
        return CSG_HTTP_OK;
    }
    if (need > limit + 1u) {
        return CSG_HTTP_ERR_BODY_TOO_LARGE;
    }
    size_t new_cap = *cap > 0u ? *cap : 4096u;
    while (new_cap < need) {
        if (new_cap > (SIZE_MAX / 2u)) {
            new_cap = need;
            break;
        }
        new_cap *= 2u;
    }
    if (new_cap > limit + 1u) {
        new_cap = limit + 1u;
    }
    uint8_t *tmp = (uint8_t *)realloc(*out, new_cap);
    if (!tmp) {
        return CSG_HTTP_ERR_MEM;
    }
    *out = tmp;
    *cap = new_cap;
    return CSG_HTTP_OK;
}

static int inflate_decode_codes(
    inflate_bits_t *b,
    const inflate_huff_t *lencode,
    const inflate_huff_t *distcode,
    uint8_t **out,
    size_t *out_len,
    size_t *out_cap,
    size_t limit
) {
    static const uint16_t len_base[29] = {
        3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
        35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258
    };
    static const uint8_t len_extra[29] = {
        0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
        3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0
    };
    static const uint16_t dist_base[30] = {
        1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
        257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577
    };
    static const uint8_t dist_extra[30] = {
        0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
        7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13
    };

    for (;;) {
        uint32_t sym = 0u;
        if (inflate_huff_decode(b, lencode, &sym) != 0) {
            return CSG_HTTP_ERR_GZIP;
        }
        if (sym < 256u) {
            if (*out_len >= limit) {
                return CSG_HTTP_ERR_BODY_TOO_LARGE;
            }
            int rc = inflate_out_reserve(out, out_cap, *out_len + 2u, limit);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            (*out)[(*out_len)++] = (uint8_t)sym;
        } else if (sym == 256u) {
            return CSG_HTTP_OK;
        } else {
            sym -= 257u;
            if (sym >= 29u) {
                return CSG_HTTP_ERR_GZIP;
            }
            uint32_t extra = 0u;
            if (inflate_read_bits(b, (int)len_extra[sym], &extra) != 0) {
                return CSG_HTTP_ERR_GZIP;
            }
            size_t match_len = (size_t)len_base[sym] + (size_t)extra;

            uint32_t dsym = 0u;
            if (inflate_huff_decode(b, distcode, &dsym) != 0 || dsym >= 30u) {
                return CSG_HTTP_ERR_GZIP;
            }
            uint32_t dextra = 0u;
            if (inflate_read_bits(b, (int)dist_extra[dsym], &dextra) != 0) {
                return CSG_HTTP_ERR_GZIP;
            }
            size_t dist = (size_t)dist_base[dsym] + (size_t)dextra;
            if (dist == 0u || dist > *out_len) {
                return CSG_HTTP_ERR_GZIP;
            }
            if (match_len > limit - *out_len) {
                return CSG_HTTP_ERR_BODY_TOO_LARGE;
            }
            int rc = inflate_out_reserve(out, out_cap, *out_len + match_len + 1u, limit);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            for (size_t i = 0u; i < match_len; ++i) {
                (*out)[*out_len] = (*out)[*out_len - dist];
                (*out_len)++;
            }
        }
    }
}

static uint16_t read_le16(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static uint32_t read_le32(const uint8_t *p) {
    return (uint32_t)p[0] |
           ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) |
           ((uint32_t)p[3] << 24);
}

int csg_http_gzip_inflate(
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
    /* RFC 1952 minimum: 10-byte header + 8-byte trailer. */
    if (in_len < 18u) {
        return CSG_HTTP_ERR_GZIP;
    }
    if (in[0] != 0x1Fu || in[1] != 0x8Bu || in[2] != 8u) {
        return CSG_HTTP_ERR_GZIP;
    }
    uint8_t flg = in[3];
    if ((flg & 0xE0u) != 0u) {
        return CSG_HTTP_ERR_GZIP;
    }

    size_t pos = 10u;
    if (flg & 0x04u) {
        if (in_len - pos < 2u) {
            return CSG_HTTP_ERR_GZIP;
        }
        uint16_t xlen = read_le16(in + pos);
        pos += 2u;
        if (in_len - pos < (size_t)xlen) {
            return CSG_HTTP_ERR_GZIP;
        }
        pos += (size_t)xlen;
    }
    if (flg & 0x08u) {
        while (pos < in_len && in[pos] != 0u) {
            pos++;
        }
        if (pos >= in_len) {
            return CSG_HTTP_ERR_GZIP;
        }
        pos++;
    }
    if (flg & 0x10u) {
        while (pos < in_len && in[pos] != 0u) {
            pos++;
        }
        if (pos >= in_len) {
            return CSG_HTTP_ERR_GZIP;
        }
        pos++;
    }
    if (flg & 0x02u) {
        if (in_len - pos < 2u) {
            return CSG_HTTP_ERR_GZIP;
        }
        uint16_t fhcrc = read_le16(in + pos);
        uint16_t calc = (uint16_t)(http_crc32_ieee(0u, in, pos) & 0xFFFFu);
        if (fhcrc != calc) {
            return CSG_HTTP_ERR_GZIP;
        }
        pos += 2u;
    }

    if (in_len - pos < 8u) {
        return CSG_HTTP_ERR_GZIP;
    }

    inflate_bits_t bits;
    bits.src = in;
    bits.len = in_len;
    bits.pos = pos;
    bits.bitbuf = 0u;
    bits.bitcnt = 0;

    size_t cap = 256u;
    if (cap > limit + 1u) {
        cap = limit + 1u;
    }
    uint8_t *dst = (uint8_t *)malloc(cap);
    if (!dst) {
        return CSG_HTTP_ERR_MEM;
    }
    size_t dst_len = 0u;

    uint32_t bfinal = 0u;
    int rc = CSG_HTTP_OK;
    do {
        uint32_t btype = 0u;
        if (inflate_read_bits(&bits, 1, &bfinal) != 0 ||
            inflate_read_bits(&bits, 2, &btype) != 0) {
            rc = CSG_HTTP_ERR_GZIP;
            break;
        }
        if (btype == 0u) {
            inflate_rewind_buffered_bytes(&bits);
            if (bits.len - bits.pos < 4u) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            uint16_t blen = read_le16(bits.src + bits.pos);
            uint16_t bnlen = read_le16(bits.src + bits.pos + 2u);
            bits.pos += 4u;
            if ((uint16_t)(blen ^ bnlen) != 0xFFFFu) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            if (bits.len - bits.pos < (size_t)blen) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            if ((size_t)blen > limit - dst_len) {
                rc = CSG_HTTP_ERR_BODY_TOO_LARGE;
                break;
            }
            rc = inflate_out_reserve(&dst, &cap, dst_len + (size_t)blen + 1u, limit);
            if (rc != CSG_HTTP_OK) {
                break;
            }
            if (blen > 0u) {
                memcpy(dst + dst_len, bits.src + bits.pos, (size_t)blen);
                dst_len += (size_t)blen;
                bits.pos += (size_t)blen;
            }
        } else if (btype == 1u) {
            uint8_t lit_lens[288];
            uint8_t dist_lens[32];
            for (int i = 0; i <= 143; ++i) lit_lens[i] = 8u;
            for (int i = 144; i <= 255; ++i) lit_lens[i] = 9u;
            for (int i = 256; i <= 279; ++i) lit_lens[i] = 7u;
            for (int i = 280; i <= 287; ++i) lit_lens[i] = 8u;
            for (int i = 0; i < 32; ++i) dist_lens[i] = 5u;

            inflate_huff_t lencode;
            inflate_huff_t distcode;
            if (inflate_huff_build(&lencode, lit_lens, 288) != 0 ||
                inflate_huff_build(&distcode, dist_lens, 32) != 0) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            rc = inflate_decode_codes(&bits, &lencode, &distcode, &dst, &dst_len, &cap, limit);
            if (rc != CSG_HTTP_OK) {
                break;
            }
        } else if (btype == 2u) {
            static const uint8_t cl_order[19] = {
                16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15
            };
            uint32_t hlit_raw = 0u, hdist_raw = 0u, hclen_raw = 0u;
            if (inflate_read_bits(&bits, 5, &hlit_raw) != 0 ||
                inflate_read_bits(&bits, 5, &hdist_raw) != 0 ||
                inflate_read_bits(&bits, 4, &hclen_raw) != 0) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            int hlit = (int)hlit_raw + 257;
            int hdist = (int)hdist_raw + 1;
            int hclen = (int)hclen_raw + 4;
            if (hlit > 286 || hdist > 30) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            uint8_t cl_lens[19];
            memset(cl_lens, 0, sizeof(cl_lens));
            for (int i = 0; i < hclen; ++i) {
                uint32_t v = 0u;
                if (inflate_read_bits(&bits, 3, &v) != 0) {
                    rc = CSG_HTTP_ERR_GZIP;
                    break;
                }
                cl_lens[cl_order[i]] = (uint8_t)v;
            }
            if (rc != CSG_HTTP_OK) {
                break;
            }
            inflate_huff_t cl_code;
            if (inflate_huff_build(&cl_code, cl_lens, 19) != 0) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            uint8_t lens[320];
            memset(lens, 0, sizeof(lens));
            int total = hlit + hdist;
            int idx = 0;
            while (idx < total) {
                uint32_t sym = 0u;
                if (inflate_huff_decode(&bits, &cl_code, &sym) != 0) {
                    rc = CSG_HTTP_ERR_GZIP;
                    break;
                }
                if (sym < 16u) {
                    lens[idx++] = (uint8_t)sym;
                } else {
                    uint8_t val = 0u;
                    int rep = 0;
                    uint32_t ex = 0u;
                    if (sym == 16u) {
                        if (idx == 0 || inflate_read_bits(&bits, 2, &ex) != 0) {
                            rc = CSG_HTTP_ERR_GZIP;
                            break;
                        }
                        val = lens[idx - 1];
                        rep = 3 + (int)ex;
                    } else if (sym == 17u) {
                        if (inflate_read_bits(&bits, 3, &ex) != 0) {
                            rc = CSG_HTTP_ERR_GZIP;
                            break;
                        }
                        val = 0u;
                        rep = 3 + (int)ex;
                    } else if (sym == 18u) {
                        if (inflate_read_bits(&bits, 7, &ex) != 0) {
                            rc = CSG_HTTP_ERR_GZIP;
                            break;
                        }
                        val = 0u;
                        rep = 11 + (int)ex;
                    } else {
                        rc = CSG_HTTP_ERR_GZIP;
                        break;
                    }
                    if (idx + rep > total) {
                        rc = CSG_HTTP_ERR_GZIP;
                        break;
                    }
                    for (int r = 0; r < rep; ++r) {
                        lens[idx++] = val;
                    }
                }
            }
            if (rc != CSG_HTTP_OK) {
                break;
            }
            if (lens[256] == 0u) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            inflate_huff_t lencode;
            inflate_huff_t distcode;
            if (inflate_huff_build(&lencode, lens, hlit) != 0 ||
                inflate_huff_build(&distcode, lens + hlit, hdist) != 0) {
                rc = CSG_HTTP_ERR_GZIP;
                break;
            }
            rc = inflate_decode_codes(&bits, &lencode, &distcode, &dst, &dst_len, &cap, limit);
            if (rc != CSG_HTTP_OK) {
                break;
            }
        } else {
            rc = CSG_HTTP_ERR_GZIP;
            break;
        }
    } while (!bfinal);

    if (rc != CSG_HTTP_OK) {
        free(dst);
        return rc;
    }

    inflate_rewind_buffered_bytes(&bits);
    if (bits.len - bits.pos < 8u) {
        free(dst);
        return CSG_HTTP_ERR_GZIP;
    }
    uint32_t expected_crc = read_le32(bits.src + bits.pos);
    uint32_t expected_isize = read_le32(bits.src + bits.pos + 4u);
    uint32_t actual_crc = http_crc32_ieee(0u, dst, dst_len);
    uint32_t actual_isize = (uint32_t)(dst_len & 0xFFFFFFFFu);
    if (actual_crc != expected_crc || actual_isize != expected_isize) {
        free(dst);
        return CSG_HTTP_ERR_GZIP;
    }

    dst[dst_len] = '\0';
    *out_buf = dst;
    *out_len = dst_len;
    return CSG_HTTP_OK;
}

static int maybe_inflate_gzip(csg_http_response_t *resp, size_t max_bytes) {
    if (!resp || !resp->body || resp->body_len == 0u) {
        return CSG_HTTP_OK;
    }
    const char *ce = csg_http_response_get_header(resp, "Content-Encoding");
    if (!ce) {
        return CSG_HTTP_OK;
    }
    size_t len = 0u;
    const char *trimmed = http_trim_ws(ce, ce + strlen(ce), &len);
    bool is_gzip = (len == 4u && http_ascii_ieq_n(trimmed, "gzip", 4u)) ||
                   (len == 6u && http_ascii_ieq_n(trimmed, "x-gzip", 6u));
    if (!is_gzip) {
        return CSG_HTTP_OK;
    }
    uint8_t *inflated = NULL;
    size_t inflated_len = 0u;
    int rc = csg_http_gzip_inflate(resp->body, resp->body_len, &inflated, &inflated_len, max_bytes);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }
    free(resp->body);
    resp->body = inflated;
    resp->body_len = inflated_len;
    return CSG_HTTP_OK;
}

/* --------------------------------------------------------------------------
 * RFC 7541 HPACK decoder (static table 1..61, dynamic table, Appendix B Huffman).
 * -------------------------------------------------------------------------- */

typedef struct hpack_kv {
    const char *name;
    const char *value;
} hpack_kv_t;

static const hpack_kv_t g_hpack_static_table[61] = {
    { ":authority", "" },
    { ":method", "GET" },
    { ":method", "POST" },
    { ":path", "/" },
    { ":path", "/index.html" },
    { ":scheme", "http" },
    { ":scheme", "https" },
    { ":status", "200" },
    { ":status", "204" },
    { ":status", "206" },
    { ":status", "304" },
    { ":status", "400" },
    { ":status", "404" },
    { ":status", "500" },
    { "accept-charset", "" },
    { "accept-encoding", "gzip, deflate" },
    { "accept-language", "" },
    { "accept-ranges", "" },
    { "accept", "" },
    { "access-control-allow-origin", "" },
    { "age", "" },
    { "allow", "" },
    { "authorization", "" },
    { "cache-control", "" },
    { "content-disposition", "" },
    { "content-encoding", "" },
    { "content-language", "" },
    { "content-length", "" },
    { "content-location", "" },
    { "content-range", "" },
    { "content-type", "" },
    { "cookie", "" },
    { "date", "" },
    { "etag", "" },
    { "expect", "" },
    { "expires", "" },
    { "from", "" },
    { "host", "" },
    { "if-match", "" },
    { "if-modified-since", "" },
    { "if-none-match", "" },
    { "if-range", "" },
    { "if-unmodified-since", "" },
    { "last-modified", "" },
    { "link", "" },
    { "location", "" },
    { "max-forwards", "" },
    { "proxy-authenticate", "" },
    { "proxy-authorization", "" },
    { "range", "" },
    { "referer", "" },
    { "refresh", "" },
    { "retry-after", "" },
    { "server", "" },
    { "set-cookie", "" },
    { "strict-transport-security", "" },
    { "transfer-encoding", "" },
    { "user-agent", "" },
    { "vary", "" },
    { "via", "" },
    { "www-authenticate", "" }
};

/* RFC 7541 Appendix B canonical Huffman code bit lengths (symbols 0..255 + EOS 256). */
static const uint8_t g_hpack_huff_lens[257] = {
    13,23,28,28,28,28,28,28,28,24,30,28,28,30,28,28,
    28,28,28,28,28,28,30,28,28,28,28,28,28,28,28,28,
     6,10,10,12,13, 6, 8,11,10,10, 8,11, 8, 6, 6, 6,
     5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 7, 8,15, 6,12,10,
    13, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
     7, 7, 7, 7, 7, 7, 7, 7, 8, 7, 8,13,19,13,14, 6,
    15, 5, 6, 5, 6, 5, 6, 6, 6, 5, 7, 7, 6, 6, 6, 5,
     6, 7, 6, 5, 5, 6, 7, 7, 7, 7, 7,15,11,14,13,28,
    20,22,20,20,22,22,22,23,22,23,23,23,23,23,24,23,
    24,24,22,23,24,23,23,23,23,21,22,23,22,23,23,24,
    22,21,20,22,22,23,23,21,23,22,22,24,21,22,23,23,
    21,21,22,21,23,22,23,23,20,22,22,22,23,22,22,23,
    26,26,20,19,22,23,22,25,26,26,26,27,27,26,24,25,
    19,21,26,27,27,26,27,24,21,21,26,26,28,27,27,27,
    20,24,20,21,22,21,21,23,22,22,25,25,24,24,26,23,
    26,27,26,26,27,27,27,27,27,28,27,27,27,27,27,26,
    30
};

static int g_hpack_huff_counts[31];
static uint32_t g_hpack_huff_first_code[31];
static int g_hpack_huff_first_sym[31];
static uint16_t g_hpack_huff_syms[257];
static pthread_once_t g_hpack_huff_once = PTHREAD_ONCE_INIT;

static void hpack_huff_init(void) {
    memset(g_hpack_huff_counts, 0, sizeof(g_hpack_huff_counts));
    for (int s = 0; s < 257; ++s) {
        g_hpack_huff_counts[g_hpack_huff_lens[s]]++;
    }
    uint32_t code = 0u;
    int offset = 0;
    for (int bl = 1; bl <= 30; ++bl) {
        g_hpack_huff_first_code[bl] = code;
        g_hpack_huff_first_sym[bl] = offset;
        for (int s = 0; s < 257; ++s) {
            if (g_hpack_huff_lens[s] == (uint8_t)bl) {
                g_hpack_huff_syms[offset++] = (uint16_t)s;
            }
        }
        code = (code + (uint32_t)g_hpack_huff_counts[bl]) << 1;
    }
}

static int hpack_huff_decode_str(
    const uint8_t *in,
    size_t in_len,
    char *out,
    size_t cap,
    size_t *out_len
) {
    pthread_once(&g_hpack_huff_once, hpack_huff_init);
    size_t olen = 0u;
    uint32_t cur = 0u;
    int cur_bits = 0;

    for (size_t i = 0u; i < in_len; ++i) {
        uint8_t byte = in[i];
        for (int bit = 7; bit >= 0; --bit) {
            cur = (cur << 1) | ((uint32_t)(byte >> bit) & 1u);
            cur_bits++;
            if (cur_bits > 30) {
                return CSG_HTTP_ERR_H2;
            }
            int cnt = g_hpack_huff_counts[cur_bits];
            if (cnt > 0) {
                uint32_t first = g_hpack_huff_first_code[cur_bits];
                if (cur >= first && cur < first + (uint32_t)cnt) {
                    uint16_t sym = g_hpack_huff_syms[g_hpack_huff_first_sym[cur_bits] + (int)(cur - first)];
                    if (sym == 256u) {
                        /* EOS symbol inside stream is invalid per RFC 7541 Section 5.2. */
                        return CSG_HTTP_ERR_H2;
                    }
                    if (olen + 1u >= cap) {
                        /* Truncate silently only if header exceeds fixed slot? No, reject oversize. */
                        return CSG_HTTP_ERR_HEADER_TOO_LARGE;
                    }
                    out[olen++] = (char)(unsigned char)sym;
                    cur = 0u;
                    cur_bits = 0;
                }
            }
        }
    }
    /* Remaining padding must be at most 7 bits of all 1s. */
    if (cur_bits > 7) {
        return CSG_HTTP_ERR_H2;
    }
    if (cur_bits > 0) {
        uint32_t expected_pad = (1u << cur_bits) - 1u;
        if (cur != expected_pad) {
            return CSG_HTTP_ERR_H2;
        }
    }
    out[olen] = '\0';
    *out_len = olen;
    return CSG_HTTP_OK;
}

static int hpack_decode_int(const uint8_t *in, size_t len, size_t *pos, uint8_t prefix_bits, uint32_t *out) {
    if (*pos >= len) {
        return CSG_HTTP_ERR_H2;
    }
    uint32_t mask = (1u << prefix_bits) - 1u;
    uint32_t val = (uint32_t)in[(*pos)++] & mask;
    if (val < mask) {
        *out = val;
        return CSG_HTTP_OK;
    }
    uint32_t m = 0u;
    for (;;) {
        if (*pos >= len || m > 28u) {
            return CSG_HTTP_ERR_H2;
        }
        uint8_t b = in[(*pos)++];
        uint32_t add = (uint32_t)(b & 0x7Fu);
        if (m == 28u && add > 0x0Fu) {
            return CSG_HTTP_ERR_H2;
        }
        uint32_t shifted = add << m;
        if (val > UINT32_MAX - shifted) {
            return CSG_HTTP_ERR_H2;
        }
        val += shifted;
        if ((b & 0x80u) == 0u) {
            break;
        }
        m += 7u;
    }
    *out = val;
    return CSG_HTTP_OK;
}

static int hpack_decode_str(
    const uint8_t *in,
    size_t len,
    size_t *pos,
    char *out,
    size_t cap,
    size_t *out_len
) {
    if (*pos >= len) {
        return CSG_HTTP_ERR_H2;
    }
    bool huffman = (in[*pos] & 0x80u) != 0u;
    uint32_t slen = 0u;
    int rc = hpack_decode_int(in, len, pos, 7u, &slen);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }
    if ((size_t)slen > len - *pos) {
        return CSG_HTTP_ERR_H2;
    }
    const uint8_t *raw = in + *pos;
    *pos += (size_t)slen;
    if (huffman) {
        return hpack_huff_decode_str(raw, (size_t)slen, out, cap, out_len);
    }
    if ((size_t)slen >= cap) {
        return CSG_HTTP_ERR_HEADER_TOO_LARGE;
    }
    if (slen > 0u) {
        memcpy(out, raw, (size_t)slen);
    }
    out[slen] = '\0';
    *out_len = (size_t)slen;
    return CSG_HTTP_OK;
}

typedef struct hpack_dyn_entry {
    char *name;
    char *value;
    size_t name_len;
    size_t value_len;
} hpack_dyn_entry_t;

typedef struct hpack_dyn {
    hpack_dyn_entry_t *entries;
    size_t count;
    size_t cap;
    size_t size;
    size_t max_size;
    size_t protocol_max_size;
} hpack_dyn_t;

static void hpack_dyn_init(hpack_dyn_t *d, size_t max_size) {
    memset(d, 0, sizeof(*d));
    d->max_size = max_size;
    d->protocol_max_size = max_size;
}

static void hpack_dyn_free(hpack_dyn_t *d) {
    for (size_t i = 0u; i < d->count; ++i) {
        free(d->entries[i].name);
        free(d->entries[i].value);
    }
    free(d->entries);
    memset(d, 0, sizeof(*d));
}

static void hpack_dyn_evict(hpack_dyn_t *d) {
    while (d->size > d->max_size && d->count > 0u) {
        hpack_dyn_entry_t *last = &d->entries[d->count - 1u];
        size_t esize = last->name_len + last->value_len + 32u;
        free(last->name);
        free(last->value);
        d->count--;
        d->size = (d->size >= esize) ? (d->size - esize) : 0u;
    }
}

static int hpack_dyn_add(hpack_dyn_t *d, const char *name, size_t name_len, const char *val, size_t val_len) {
    size_t esize = name_len + val_len + 32u;
    if (esize > d->max_size) {
        while (d->count > 0u) {
            d->count--;
            free(d->entries[d->count].name);
            free(d->entries[d->count].value);
        }
        d->size = 0u;
        return CSG_HTTP_OK;
    }
    while (d->size + esize > d->max_size && d->count > 0u) {
        hpack_dyn_entry_t *last = &d->entries[d->count - 1u];
        size_t lsz = last->name_len + last->value_len + 32u;
        free(last->name);
        free(last->value);
        d->count--;
        d->size = (d->size >= lsz) ? (d->size - lsz) : 0u;
    }
    if (d->count == d->cap) {
        size_t ncap = d->cap > 0u ? d->cap * 2u : 16u;
        hpack_dyn_entry_t *ne = (hpack_dyn_entry_t *)realloc(d->entries, ncap * sizeof(*ne));
        if (!ne) {
            return CSG_HTTP_ERR_MEM;
        }
        d->entries = ne;
        d->cap = ncap;
    }
    char *nc = (char *)malloc(name_len + 1u);
    char *vc = (char *)malloc(val_len + 1u);
    if (!nc || !vc) {
        free(nc);
        free(vc);
        return CSG_HTTP_ERR_MEM;
    }
    if (name_len > 0u) memcpy(nc, name, name_len);
    nc[name_len] = '\0';
    if (val_len > 0u) memcpy(vc, val, val_len);
    vc[val_len] = '\0';

    if (d->count > 0u) {
        memmove(&d->entries[1], &d->entries[0], d->count * sizeof(*d->entries));
    }
    d->entries[0].name = nc;
    d->entries[0].value = vc;
    d->entries[0].name_len = name_len;
    d->entries[0].value_len = val_len;
    d->count++;
    d->size += esize;
    return CSG_HTTP_OK;
}

static int hpack_lookup(
    const hpack_dyn_t *d,
    uint32_t index,
    const char **name_out,
    size_t *name_len_out,
    const char **val_out,
    size_t *val_len_out
) {
    if (index == 0u) {
        return CSG_HTTP_ERR_H2;
    }
    if (index <= 61u) {
        const hpack_kv_t *e = &g_hpack_static_table[index - 1u];
        *name_out = e->name;
        *name_len_out = strlen(e->name);
        *val_out = e->value;
        *val_len_out = strlen(e->value);
        return CSG_HTTP_OK;
    }
    size_t didx = (size_t)(index - 62u);
    if (didx >= d->count) {
        return CSG_HTTP_ERR_H2;
    }
    *name_out = d->entries[didx].name;
    *name_len_out = d->entries[didx].name_len;
    *val_out = d->entries[didx].value;
    *val_len_out = d->entries[didx].value_len;
    return CSG_HTTP_OK;
}

static int hpack_emit_header(
    const char *name,
    size_t name_len,
    const char *value,
    size_t value_len,
    int *status_out,
    csg_header_list_t *headers_out
) {
    if (name_len == 7u && memcmp(name, ":status", 7u) == 0) {
        if (value_len < 3u) {
            return CSG_HTTP_ERR_H2;
        }
        int status = 0;
        for (size_t i = 0u; i < value_len; ++i) {
            if (value[i] < '0' || value[i] > '9') {
                return CSG_HTTP_ERR_H2;
            }
            status = status * 10 + (value[i] - '0');
        }
        if (status_out) {
            *status_out = status;
        }
        return CSG_HTTP_OK;
    }
    if (name_len > 0u && name[0] == ':') {
        return CSG_HTTP_OK;
    }
    if (headers_out && headers_out->count < CSG_MAX_HEADERS && name_len > 0u) {
        csg_http_header_t *h = &headers_out->items[headers_out->count++];
        size_t cn = name_len < sizeof(h->name) - 1u ? name_len : sizeof(h->name) - 1u;
        size_t cv = value_len < sizeof(h->value) - 1u ? value_len : sizeof(h->value) - 1u;
        memcpy(h->name, name, cn);
        h->name[cn] = '\0';
        if (cv > 0u) {
            memcpy(h->value, value, cv);
        }
        h->value[cv] = '\0';
    }
    return CSG_HTTP_OK;
}

static int hpack_decode_block(
    hpack_dyn_t *dyn,
    const uint8_t *in,
    size_t in_len,
    int *status_out,
    csg_header_list_t *headers_out
) {
    size_t pos = 0u;
    char name_buf[CSG_MAX_HEADER_NAME];
    char val_buf[CSG_MAX_HEADER_VALUE];

    while (pos < in_len) {
        uint8_t b = in[pos];
        if ((b & 0x80u) != 0u) {
            /* Indexed Header Field (RFC 7541 Section 6.1). */
            uint32_t idx = 0u;
            int rc = hpack_decode_int(in, in_len, &pos, 7u, &idx);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            const char *name = NULL, *val = NULL;
            size_t nlen = 0u, vlen = 0u;
            rc = hpack_lookup(dyn, idx, &name, &nlen, &val, &vlen);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            rc = hpack_emit_header(name, nlen, val, vlen, status_out, headers_out);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
        } else if ((b & 0x40u) != 0u) {
            /* Literal Header Field with Incremental Indexing (Section 6.2.1). */
            uint32_t idx = 0u;
            int rc = hpack_decode_int(in, in_len, &pos, 6u, &idx);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            const char *name = NULL;
            size_t nlen = 0u, vlen = 0u;
            if (idx > 0u) {
                const char *unused_val = NULL;
                size_t unused_vlen = 0u;
                rc = hpack_lookup(dyn, idx, &name, &nlen, &unused_val, &unused_vlen);
                if (rc != CSG_HTTP_OK) {
                    return rc;
                }
            } else {
                rc = hpack_decode_str(in, in_len, &pos, name_buf, sizeof(name_buf), &nlen);
                if (rc != CSG_HTTP_OK) {
                    return rc;
                }
                name = name_buf;
            }
            rc = hpack_decode_str(in, in_len, &pos, val_buf, sizeof(val_buf), &vlen);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            rc = hpack_dyn_add(dyn, name, nlen, val_buf, vlen);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            rc = hpack_emit_header(name, nlen, val_buf, vlen, status_out, headers_out);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
        } else if ((b & 0x20u) != 0u) {
            /* Dynamic Table Size Update (Section 6.3). */
            uint32_t new_max = 0u;
            int rc = hpack_decode_int(in, in_len, &pos, 5u, &new_max);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            if ((size_t)new_max > dyn->protocol_max_size) {
                return CSG_HTTP_ERR_H2;
            }
            dyn->max_size = (size_t)new_max;
            hpack_dyn_evict(dyn);
        } else {
            /* Literal without Indexing (0x00) or Never Indexed (0x10). */
            uint32_t idx = 0u;
            int rc = hpack_decode_int(in, in_len, &pos, 4u, &idx);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            const char *name = NULL;
            size_t nlen = 0u, vlen = 0u;
            if (idx > 0u) {
                const char *unused_val = NULL;
                size_t unused_vlen = 0u;
                rc = hpack_lookup(dyn, idx, &name, &nlen, &unused_val, &unused_vlen);
                if (rc != CSG_HTTP_OK) {
                    return rc;
                }
            } else {
                rc = hpack_decode_str(in, in_len, &pos, name_buf, sizeof(name_buf), &nlen);
                if (rc != CSG_HTTP_OK) {
                    return rc;
                }
                name = name_buf;
            }
            rc = hpack_decode_str(in, in_len, &pos, val_buf, sizeof(val_buf), &vlen);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
            rc = hpack_emit_header(name, nlen, val_buf, vlen, status_out, headers_out);
            if (rc != CSG_HTTP_OK) {
                return rc;
            }
        }
    }
    return CSG_HTTP_OK;
}

int csg_http_h2_hpack_decode(
    const uint8_t *in,
    size_t in_len,
    int *status_out,
    csg_header_list_t *headers_out
) {
    if (!in && in_len > 0u) {
        return CSG_HTTP_ERR_ARG;
    }
    if (status_out) {
        *status_out = 0;
    }
    if (headers_out) {
        memset(headers_out, 0, sizeof(*headers_out));
    }
    hpack_dyn_t dyn;
    hpack_dyn_init(&dyn, 4096u);
    int rc = hpack_decode_block(&dyn, in ? in : (const uint8_t *)"", in_len, status_out, headers_out);
    hpack_dyn_free(&dyn);
    return rc;
}

/* --------------------------------------------------------------------------
 * HTTP/2 client request/response framing over ALPN-negotiated "h2".
 * -------------------------------------------------------------------------- */

static bool h2_is_forbidden_header(const char *name) {
    return http_ascii_ieq(name, "host") ||
           http_ascii_ieq(name, "connection") ||
           http_ascii_ieq(name, "keep-alive") ||
           http_ascii_ieq(name, "proxy-connection") ||
           http_ascii_ieq(name, "transfer-encoding") ||
           http_ascii_ieq(name, "upgrade");
}

static int http_stream_recv_exact(http_stream_t *s, uint8_t *buf, size_t need) {
    size_t got = 0u;
    while (got < need) {
        size_t nread = 0u;
        bool eof = false;
        int rc = http_stream_recv(s, buf + got, need - got, &nread, &eof);
        if (rc != CSG_HTTP_OK) {
            return rc;
        }
        if (eof && nread == 0u) {
            return CSG_HTTP_ERR_H2;
        }
        got += nread;
    }
    return CSG_HTTP_OK;
}

static int h2_send_ping_ack(http_stream_t *s, const uint8_t payload[8]) {
    uint8_t frame[CSG_H2_FRAME_HEADER_LEN + 8u];
    if (csg_h2_encode_frame_header(frame, sizeof(frame), 8u, CSG_H2_FRAME_PING, CSG_H2_FLAG_ACK, 0u) != CSG_TLS_H2_OK) {
        return CSG_HTTP_ERR_H2;
    }
    memcpy(frame + CSG_H2_FRAME_HEADER_LEN, payload, 8u);
    return http_stream_send_all(s, frame, sizeof(frame));
}

static int http_do_h2_request(
    http_stream_t *stream,
    const csg_http_request_t *req,
    const csg_http_url_t *url,
    csg_http_response_t *resp,
    size_t max_bytes
) {
    csg_tls_h2_fingerprint_t fp;
    http_resolve_fingerprint(req, &fp);
    if (!fp.h2_settings || fp.h2_settings[0] == '\0') {
        fp.h2_settings = "1:4096;2:0;4:4194304;6:10485760";
    }
    if (fp.h2_window_update == 0u) {
        fp.h2_window_update = 1073741824u;
    }
    if (!fp.h2_pseudo_order || fp.h2_pseudo_order[0] == '\0') {
        fp.h2_pseudo_order = ":method,:authority,:scheme,:path";
    }
    if (req->header_order && req->header_order[0] != '\0') {
        fp.header_order = req->header_order;
    }

    uint8_t preface[512];
    size_t preface_len = 0u;
    if (csg_h2_build_connection_preface(&fp, preface, sizeof(preface), &preface_len) != CSG_TLS_H2_OK) {
        return CSG_HTTP_ERR_H2;
    }
    int rc = http_stream_send_all(stream, preface, preface_len);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }

    char authority[320];
    bool default_port = (!url->use_tls && url->port == 80u) || (url->use_tls && url->port == 443u);
    bool is_ipv6 = (strchr(url->host, ':') != NULL);
    int an = 0;
    if (default_port) {
        an = snprintf(authority, sizeof(authority), is_ipv6 ? "[%s]" : "%s", url->host);
    } else {
        an = snprintf(authority, sizeof(authority), is_ipv6 ? "[%s]:%u" : "%s:%u", url->host, (unsigned int)url->port);
    }
    if (an < 0 || (size_t)an >= sizeof(authority)) {
        return CSG_HTTP_ERR_URL;
    }

    csg_header_list_t h2_hdrs;
    memset(&h2_hdrs, 0, sizeof(h2_hdrs));
    bool has_cl = false;
    if (req->headers) {
        for (size_t i = 0u; i < req->headers->count && h2_hdrs.count < CSG_MAX_HEADERS; ++i) {
            const csg_http_header_t *src = &req->headers->items[i];
            if (src->name[0] == '\0' || h2_is_forbidden_header(src->name)) {
                continue;
            }
            if (http_ascii_ieq(src->name, "content-length")) {
                has_cl = true;
            }
            h2_hdrs.items[h2_hdrs.count++] = *src;
        }
    }
    if (req->body_len > 0u && !has_cl && h2_hdrs.count < CSG_MAX_HEADERS) {
        csg_http_header_t *clh = &h2_hdrs.items[h2_hdrs.count++];
        snprintf(clh->name, sizeof(clh->name), "content-length");
        snprintf(clh->value, sizeof(clh->value), "%zu", req->body_len);
    }

    csg_h2_pseudo_headers_t pseudo;
    pseudo.method = req->method;
    pseudo.authority = authority;
    pseudo.scheme = url->use_tls ? "https" : "http";
    pseudo.path = url->path;

    uint8_t hpack_buf[16384];
    size_t hpack_len = 0u;
    if (csg_h2_hpack_encode_headers(&fp, &pseudo, &h2_hdrs, hpack_buf, sizeof(hpack_buf), &hpack_len) != CSG_TLS_H2_OK) {
        return CSG_HTTP_ERR_H2;
    }

    const uint32_t stream_id = 1u;
    uint8_t hdr_flags = CSG_H2_FLAG_END_HEADERS | (req->body_len == 0u ? CSG_H2_FLAG_END_STREAM : 0u);
    uint8_t frame_buf[CSG_H2_FRAME_HEADER_LEN + 16384u];
    size_t frame_len = 0u;
    if (csg_h2_build_headers_frame(stream_id, hdr_flags, hpack_buf, hpack_len, frame_buf, sizeof(frame_buf), &frame_len) != CSG_TLS_H2_OK) {
        return CSG_HTTP_ERR_H2;
    }
    rc = http_stream_send_all(stream, frame_buf, frame_len);
    if (rc != CSG_HTTP_OK) {
        return rc;
    }

    size_t sent_body = 0u;
    while (sent_body < req->body_len) {
        size_t chunk = req->body_len - sent_body;
        if (chunk > 16384u) {
            chunk = 16384u;
        }
        uint8_t dflags = (sent_body + chunk == req->body_len) ? CSG_H2_FLAG_END_STREAM : CSG_H2_FLAG_NONE;
        if (csg_h2_build_data_frame(stream_id, dflags, req->body + sent_body, chunk, frame_buf, sizeof(frame_buf), &frame_len) != CSG_TLS_H2_OK) {
            return CSG_HTTP_ERR_H2;
        }
        rc = http_stream_send_all(stream, frame_buf, frame_len);
        if (rc != CSG_HTTP_OK) {
            return rc;
        }
        sent_body += chunk;
    }

    snprintf(resp->http_version, sizeof(resp->http_version), "HTTP/2.0");

    hpack_dyn_t dyn;
    hpack_dyn_init(&dyn, 4096u);

    uint8_t *hdr_block = NULL;
    size_t hdr_block_len = 0u;
    size_t hdr_block_cap = 0u;
    bool in_headers = false;
    bool headers_end_stream = false;
    bool stream_done = false;
    bool got_final_headers = false;
    uint32_t pending_window = 0u;

    uint8_t *body = NULL;
    size_t body_len = 0u;
    size_t body_cap = 0u;

    uint8_t fhdr_raw[CSG_H2_FRAME_HEADER_LEN];
    uint8_t *payload = NULL;
    size_t payload_cap = 0u;

    while (!stream_done) {
        rc = http_stream_recv_exact(stream, fhdr_raw, sizeof(fhdr_raw));
        if (rc != CSG_HTTP_OK) {
            break;
        }
        csg_h2_frame_header_t fhdr;
        if (csg_h2_decode_frame_header(fhdr_raw, sizeof(fhdr_raw), &fhdr) != CSG_TLS_H2_OK) {
            rc = CSG_HTTP_ERR_H2;
            break;
        }
        if (fhdr.length > (1u << 20)) {
            rc = CSG_HTTP_ERR_H2;
            break;
        }
        if (fhdr.length > payload_cap) {
            uint8_t *np = (uint8_t *)realloc(payload, fhdr.length > 0u ? fhdr.length : 1u);
            if (!np) {
                rc = CSG_HTTP_ERR_MEM;
                break;
            }
            payload = np;
            payload_cap = fhdr.length;
        }
        if (fhdr.length > 0u) {
            rc = http_stream_recv_exact(stream, payload, fhdr.length);
            if (rc != CSG_HTTP_OK) {
                break;
            }
        }

        if (fhdr.type == CSG_H2_FRAME_SETTINGS) {
            if ((fhdr.flags & CSG_H2_FLAG_ACK) == 0u) {
                if ((fhdr.length % 6u) != 0u) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                for (uint32_t off = 0u; off < fhdr.length; off += 6u) {
                    uint16_t sid = (uint16_t)(((uint16_t)payload[off] << 8) | payload[off + 1u]);
                    uint32_t sval = ((uint32_t)payload[off + 2u] << 24) |
                                    ((uint32_t)payload[off + 3u] << 16) |
                                    ((uint32_t)payload[off + 4u] << 8) |
                                    (uint32_t)payload[off + 5u];
                    if (sid == CSG_H2_SETTING_HEADER_TABLE_SIZE) {
                        dyn.protocol_max_size = sval;
                        if (dyn.max_size > sval) {
                            dyn.max_size = sval;
                            hpack_dyn_evict(&dyn);
                        }
                    }
                }
                uint8_t ack[CSG_H2_FRAME_HEADER_LEN];
                size_t ack_len = 0u;
                if (csg_h2_build_settings_ack(ack, sizeof(ack), &ack_len) != CSG_TLS_H2_OK) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                rc = http_stream_send_all(stream, ack, ack_len);
                if (rc != CSG_HTTP_OK) {
                    break;
                }
            }
        } else if (fhdr.type == CSG_H2_FRAME_PING) {
            if (fhdr.length != 8u) {
                rc = CSG_HTTP_ERR_H2;
                break;
            }
            if ((fhdr.flags & CSG_H2_FLAG_ACK) == 0u) {
                rc = h2_send_ping_ack(stream, payload);
                if (rc != CSG_HTTP_OK) {
                    break;
                }
            }
        } else if (fhdr.type == CSG_H2_FRAME_WINDOW_UPDATE) {
            continue;
        } else if (fhdr.type == CSG_H2_FRAME_GOAWAY) {
            if (!got_final_headers) {
                rc = CSG_HTTP_ERR_H2;
            }
            stream_done = true;
            break;
        } else if (fhdr.type == CSG_H2_FRAME_RST_STREAM) {
            if (fhdr.stream_id == stream_id) {
                rc = CSG_HTTP_ERR_H2;
                stream_done = true;
                break;
            }
        } else if (fhdr.type == CSG_H2_FRAME_HEADERS && fhdr.stream_id == stream_id) {
            size_t off = 0u;
            size_t plen = (size_t)fhdr.length;
            if (fhdr.flags & CSG_H2_FLAG_PADDED) {
                if (plen < 1u) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                size_t pad_len = (size_t)payload[0];
                off = 1u;
                if (pad_len > plen - off) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                plen -= pad_len;
            }
            if (fhdr.flags & CSG_H2_FLAG_PRIORITY) {
                if (plen - off < 5u) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                off += 5u;
            }
            hdr_block_len = 0u;
            if (plen > off && !buf_append(&hdr_block, &hdr_block_len, &hdr_block_cap, payload + off, plen - off, CSG_HTTP_MAX_HEADER_BYTES)) {
                rc = CSG_HTTP_ERR_HEADER_TOO_LARGE;
                break;
            }
            headers_end_stream = (fhdr.flags & CSG_H2_FLAG_END_STREAM) != 0u;
            in_headers = (fhdr.flags & CSG_H2_FLAG_END_HEADERS) == 0u;
            if (!in_headers) {
                int status = 0;
                csg_header_list_t parsed_hdrs;
                memset(&parsed_hdrs, 0, sizeof(parsed_hdrs));
                rc = hpack_decode_block(&dyn, hdr_block ? hdr_block : (const uint8_t *)"", hdr_block_len, &status, &parsed_hdrs);
                if (rc != CSG_HTTP_OK) {
                    break;
                }
                if (status >= 100 && status < 200) {
                    /* Ignore informational 1xx headers and wait for final response headers. */
                    continue;
                }
                if (!got_final_headers) {
                    if (status <= 0) {
                        rc = CSG_HTTP_ERR_H2;
                        break;
                    }
                    resp->status_code = status;
                    resp->headers = parsed_hdrs;
                    got_final_headers = true;
                }
                if (headers_end_stream) {
                    stream_done = true;
                }
            }
        } else if (fhdr.type == CSG_H2_FRAME_CONTINUATION && fhdr.stream_id == stream_id && in_headers) {
            if (fhdr.length > 0u && !buf_append(&hdr_block, &hdr_block_len, &hdr_block_cap, payload, fhdr.length, CSG_HTTP_MAX_HEADER_BYTES)) {
                rc = CSG_HTTP_ERR_HEADER_TOO_LARGE;
                break;
            }
            if ((fhdr.flags & CSG_H2_FLAG_END_HEADERS) != 0u) {
                in_headers = false;
                int status = 0;
                csg_header_list_t parsed_hdrs;
                memset(&parsed_hdrs, 0, sizeof(parsed_hdrs));
                rc = hpack_decode_block(&dyn, hdr_block ? hdr_block : (const uint8_t *)"", hdr_block_len, &status, &parsed_hdrs);
                if (rc != CSG_HTTP_OK) {
                    break;
                }
                if (status >= 100 && status < 200) {
                    continue;
                }
                if (!got_final_headers) {
                    if (status <= 0) {
                        rc = CSG_HTTP_ERR_H2;
                        break;
                    }
                    resp->status_code = status;
                    resp->headers = parsed_hdrs;
                    got_final_headers = true;
                }
                if (headers_end_stream) {
                    stream_done = true;
                }
            }
        } else if (fhdr.type == CSG_H2_FRAME_DATA && fhdr.stream_id == stream_id) {
            size_t off = 0u;
            size_t plen = (size_t)fhdr.length;
            if (fhdr.flags & CSG_H2_FLAG_PADDED) {
                if (plen < 1u) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                size_t pad_len = (size_t)payload[0];
                off = 1u;
                if (pad_len > plen - off) {
                    rc = CSG_HTTP_ERR_H2;
                    break;
                }
                plen -= pad_len;
            }
            size_t dlen = plen - off;
            if (dlen > 0u) {
                if (!buf_append(&body, &body_len, &body_cap, payload + off, dlen, max_bytes)) {
                    rc = CSG_HTTP_ERR_BODY_TOO_LARGE;
                    break;
                }
            }
            if (fhdr.length > 0u) {
                pending_window += fhdr.length;
                if (pending_window >= 32768u && (fhdr.flags & CSG_H2_FLAG_END_STREAM) == 0u) {
                    uint8_t wu[CSG_H2_WINDOW_UPDATE_FRAME_LEN];
                    size_t wu_len = 0u;
                    if (csg_h2_build_window_update_frame(0u, pending_window, wu, sizeof(wu), &wu_len) == CSG_TLS_H2_OK) {
                        (void)http_stream_send_all(stream, wu, wu_len);
                    }
                    if (csg_h2_build_window_update_frame(stream_id, pending_window, wu, sizeof(wu), &wu_len) == CSG_TLS_H2_OK) {
                        (void)http_stream_send_all(stream, wu, wu_len);
                    }
                    pending_window = 0u;
                }
            }
            if ((fhdr.flags & CSG_H2_FLAG_END_STREAM) != 0u) {
                stream_done = true;
            }
        }
    }

    free(payload);
    free(hdr_block);
    hpack_dyn_free(&dyn);

    if (rc != CSG_HTTP_OK) {
        free(body);
        return rc;
    }
    if (!got_final_headers) {
        free(body);
        return CSG_HTTP_ERR_H2;
    }

    if (!body) {
        body = (uint8_t *)calloc(1u, 1u);
        if (!body) {
            return CSG_HTTP_ERR_MEM;
        }
    }
    resp->body = body;
    resp->body_len = body_len;

    rc = maybe_inflate_gzip(resp, max_bytes);
    return rc;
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

        if (strcmp(stream.tls.negotiated_alpn, "h2") == 0) {
            rc = http_do_h2_request(&stream, req, &url, resp, max_bytes);
            http_stream_close(&stream);
            if (rc != CSG_HTTP_OK) {
                csg_http_response_free(resp);
                return rc;
            }
            return CSG_HTTP_OK;
        }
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
        rc = maybe_inflate_gzip(resp, max_bytes);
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
    rc = maybe_inflate_gzip(resp, max_bytes);
    if (rc != CSG_HTTP_OK) {
        csg_http_response_free(resp);
        return rc;
    }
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
