#define _POSIX_C_SOURCE 200809L

#include "net/csg_tls_h2_dialer.h"

#include <dlfcn.h>
#include <errno.h>
#include <limits.h>
#include <netdb.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/types.h>
#include <unistd.h>

static void *csg_dlsym_raw(void *handle, const char *name) {
    return dlsym(handle, name);
}

/* Copy dlsym object pointer into function pointer via memcpy to satisfy ISO C11 -Wpedantic. */
#define CSG_LOAD_SYM(dst_fn, handle, sym_name)             \
    do {                                                   \
        void *csg_sym_ = csg_dlsym_raw((handle), (sym_name)); \
        if (!csg_sym_) {                                   \
            csg_tls_openssl_unload(ossl);                  \
            return CSG_TLS_H2_ERR_SYMBOL;                  \
        }                                                  \
        memcpy(&(dst_fn), &csg_sym_, sizeof(dst_fn));      \
    } while (0)

const char *csg_tls_h2_strerror(int err) {
    switch (err) {
        case CSG_TLS_H2_OK: return "ok";
        case CSG_TLS_H2_ERR_ARG: return "invalid argument";
        case CSG_TLS_H2_ERR_BUF: return "output buffer too small";
        case CSG_TLS_H2_ERR_PARSE: return "parse error";
        case CSG_TLS_H2_ERR_DLOPEN: return "dlopen libssl failed";
        case CSG_TLS_H2_ERR_SYMBOL: return "missing OpenSSL symbol";
        case CSG_TLS_H2_ERR_SSL_CTX: return "SSL_CTX_new failed";
        case CSG_TLS_H2_ERR_CIPHER: return "SSL_CTX_set_ciphersuites failed";
        case CSG_TLS_H2_ERR_GROUPS: return "SSL_CTX_set1_groups_list failed";
        case CSG_TLS_H2_ERR_ALPN: return "SSL_CTX_set_alpn_protos failed";
        case CSG_TLS_H2_ERR_SOCKET: return "TCP connect failed";
        case CSG_TLS_H2_ERR_HANDSHAKE: return "TLS handshake failed";
        case CSG_TLS_H2_ERR_IO: return "TLS I/O error";
        case CSG_TLS_H2_ERR_SIGALGS: return "SSL_CTX_set1_sigalgs_list failed";
        default: return "unknown error";
    }
}

static char csg_ascii_lower(char c) {
    if (c >= 'A' && c <= 'Z') {
        return (char)(c + ('a' - 'A'));
    }
    return c;
}

static bool csg_ascii_ieq_n(const char *a, const char *b, size_t len) {
    for (size_t i = 0; i < len; ++i) {
        if (csg_ascii_lower(a[i]) != csg_ascii_lower(b[i])) {
            return false;
        }
    }
    return true;
}

static bool csg_ascii_ieq(const char *a, const char *b) {
    size_t la = strlen(a);
    size_t lb = strlen(b);
    if (la != lb) {
        return false;
    }
    return csg_ascii_ieq_n(a, b, la);
}

static const char *csg_trim_ws_span(const char *start, const char *end, size_t *len_out) {
    while (start < end && (*start == ' ' || *start == '\t' || *start == '\r' || *start == '\n')) {
        ++start;
    }
    while (end > start && (end[-1] == ' ' || end[-1] == '\t' || end[-1] == '\r' || end[-1] == '\n')) {
        --end;
    }
    *len_out = (size_t)(end - start);
    return start;
}

static void write_be16(uint8_t *out, uint16_t v) {
    out[0] = (uint8_t)((v >> 8) & 0xFFu);
    out[1] = (uint8_t)(v & 0xFFu);
}

static void write_be24(uint8_t *out, uint32_t v) {
    out[0] = (uint8_t)((v >> 16) & 0xFFu);
    out[1] = (uint8_t)((v >> 8) & 0xFFu);
    out[2] = (uint8_t)(v & 0xFFu);
}

static void write_be32(uint8_t *out, uint32_t v) {
    out[0] = (uint8_t)((v >> 24) & 0xFFu);
    out[1] = (uint8_t)((v >> 16) & 0xFFu);
    out[2] = (uint8_t)((v >> 8) & 0xFFu);
    out[3] = (uint8_t)(v & 0xFFu);
}

static uint32_t read_be24(const uint8_t *in) {
    return ((uint32_t)in[0] << 16) | ((uint32_t)in[1] << 8) | (uint32_t)in[2];
}

static uint32_t read_be32(const uint8_t *in) {
    return ((uint32_t)in[0] << 24) | ((uint32_t)in[1] << 16) | ((uint32_t)in[2] << 8) | (uint32_t)in[3];
}

static int parse_u32_decimal(const char *s, size_t len, uint32_t *out) {
    if (len == 0) {
        return CSG_TLS_H2_ERR_PARSE;
    }
    uint64_t val = 0;
    for (size_t i = 0; i < len; ++i) {
        if (s[i] < '0' || s[i] > '9') {
            return CSG_TLS_H2_ERR_PARSE;
        }
        val = val * 10u + (uint64_t)(s[i] - '0');
        if (val > UINT32_MAX) {
            return CSG_TLS_H2_ERR_PARSE;
        }
    }
    *out = (uint32_t)val;
    return CSG_TLS_H2_OK;
}

int csg_h2_parse_settings(const char *spec, csg_h2_setting_t *out, size_t cap, size_t *count_out) {
    if (!spec || !out || !count_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    *count_out = 0;
    if (spec[0] == '\0') {
        return CSG_TLS_H2_OK;
    }

    size_t count = 0;
    const char *p = spec;
    while (*p != '\0') {
        const char *semi = strchr(p, ';');
        const char *end = semi ? semi : (p + strlen(p));
        size_t tlen = 0;
        const char *tok = csg_trim_ws_span(p, end, &tlen);
        if (tlen > 0) {
            if (count >= cap) {
                return CSG_TLS_H2_ERR_BUF;
            }
            const char *colon = memchr(tok, ':', tlen);
            if (!colon) {
                return CSG_TLS_H2_ERR_PARSE;
            }
            uint32_t id_u32 = 0;
            uint32_t val_u32 = 0;
            size_t id_len = (size_t)(colon - tok);
            size_t val_len = tlen - id_len - 1u;
            if (parse_u32_decimal(tok, id_len, &id_u32) != CSG_TLS_H2_OK || id_u32 == 0 || id_u32 > UINT16_MAX) {
                return CSG_TLS_H2_ERR_PARSE;
            }
            if (parse_u32_decimal(colon + 1, val_len, &val_u32) != CSG_TLS_H2_OK) {
                return CSG_TLS_H2_ERR_PARSE;
            }
            out[count].id = (uint16_t)id_u32;
            out[count].value = val_u32;
            ++count;
        }
        p = semi ? (semi + 1) : end;
    }

    *count_out = count;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_client_preface(uint8_t *out, size_t cap, size_t *len_out) {
    if (!out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (cap < CSG_H2_CLIENT_PREFACE_LEN) {
        return CSG_TLS_H2_ERR_BUF;
    }
    memcpy(out, CSG_H2_DEFAULT_CLIENT_PREFACE, CSG_H2_CLIENT_PREFACE_LEN);
    *len_out = CSG_H2_CLIENT_PREFACE_LEN;
    return CSG_TLS_H2_OK;
}

int csg_h2_encode_frame_header(uint8_t *out, size_t cap, uint32_t length, uint8_t type, uint8_t flags, uint32_t stream_id) {
    if (!out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (cap < CSG_H2_FRAME_HEADER_LEN) {
        return CSG_TLS_H2_ERR_BUF;
    }
    if (length > 0x00FFFFFFu) {
        return CSG_TLS_H2_ERR_ARG;
    }
    write_be24(out, length);
    out[3] = type;
    out[4] = flags;
    /* RFC 7540 Section 4.1: top reserved bit of stream identifier must be zero when sending. */
    write_be32(out + 5, stream_id & 0x7FFFFFFFu);
    return CSG_TLS_H2_OK;
}

int csg_h2_decode_frame_header(const uint8_t *in, size_t len, csg_h2_frame_header_t *hdr_out) {
    if (!in || !hdr_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (len < CSG_H2_FRAME_HEADER_LEN) {
        return CSG_TLS_H2_ERR_BUF;
    }
    hdr_out->length = read_be24(in);
    hdr_out->type = in[3];
    hdr_out->flags = in[4];
    hdr_out->stream_id = read_be32(in + 5) & 0x7FFFFFFFu;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_settings_frame(const char *settings_spec, uint8_t *out, size_t cap, size_t *len_out) {
    if (!out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    csg_h2_setting_t settings[CSG_H2_MAX_SETTINGS];
    size_t count = 0;
    if (settings_spec && settings_spec[0] != '\0') {
        int rc = csg_h2_parse_settings(settings_spec, settings, CSG_H2_MAX_SETTINGS, &count);
        if (rc != CSG_TLS_H2_OK) {
            return rc;
        }
    }

    size_t payload_len = count * 6u;
    size_t total_len = CSG_H2_FRAME_HEADER_LEN + payload_len;
    if (cap < total_len) {
        return CSG_TLS_H2_ERR_BUF;
    }

    int rc = csg_h2_encode_frame_header(out, cap, (uint32_t)payload_len, CSG_H2_FRAME_SETTINGS, CSG_H2_FLAG_NONE, 0u);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    for (size_t i = 0; i < count; ++i) {
        size_t off = CSG_H2_FRAME_HEADER_LEN + i * 6u;
        write_be16(out + off, settings[i].id);
        write_be32(out + off + 2u, settings[i].value);
    }

    *len_out = total_len;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_settings_ack(uint8_t *out, size_t cap, size_t *len_out) {
    if (!out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (cap < CSG_H2_FRAME_HEADER_LEN) {
        return CSG_TLS_H2_ERR_BUF;
    }
    int rc = csg_h2_encode_frame_header(out, cap, 0u, CSG_H2_FRAME_SETTINGS, CSG_H2_FLAG_ACK, 0u);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    *len_out = CSG_H2_FRAME_HEADER_LEN;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_window_update_frame(uint32_t stream_id, uint32_t increment, uint8_t *out, size_t cap, size_t *len_out) {
    if (!out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (increment == 0u || increment > 0x7FFFFFFFu) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (cap < CSG_H2_WINDOW_UPDATE_FRAME_LEN) {
        return CSG_TLS_H2_ERR_BUF;
    }
    int rc = csg_h2_encode_frame_header(out, cap, 4u, CSG_H2_FRAME_WINDOW_UPDATE, CSG_H2_FLAG_NONE, stream_id);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    write_be32(out + CSG_H2_FRAME_HEADER_LEN, increment & 0x7FFFFFFFu);
    *len_out = CSG_H2_WINDOW_UPDATE_FRAME_LEN;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_connection_preface(const csg_tls_h2_fingerprint_t *fp, uint8_t *out, size_t cap, size_t *len_out) {
    if (!fp || !out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t off = 0;
    size_t n = 0;
    int rc = csg_h2_build_client_preface(out + off, cap - off, &n);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    off += n;

    rc = csg_h2_build_settings_frame(fp->h2_settings, out + off, cap - off, &n);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    off += n;

    if (fp->h2_window_update > 0u) {
        rc = csg_h2_build_window_update_frame(0u, fp->h2_window_update, out + off, cap - off, &n);
        if (rc != CSG_TLS_H2_OK) {
            return rc;
        }
        off += n;
    }

    *len_out = off;
    return CSG_TLS_H2_OK;
}

int csg_h2_encode_alpn_wire(const char *alpn_csv, uint8_t *out, size_t cap, size_t *len_out) {
    if (!alpn_csv || !out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t off = 0;
    const char *p = alpn_csv;
    while (*p != '\0') {
        const char *comma = strchr(p, ',');
        const char *end = comma ? comma : (p + strlen(p));
        size_t tlen = 0;
        const char *tok = csg_trim_ws_span(p, end, &tlen);
        if (tlen > 0) {
            if (tlen > 255u) {
                return CSG_TLS_H2_ERR_PARSE;
            }
            if (off + 1u + tlen > cap) {
                return CSG_TLS_H2_ERR_BUF;
            }
            out[off++] = (uint8_t)tlen;
            memcpy(out + off, tok, tlen);
            off += tlen;
        }
        p = comma ? (comma + 1) : end;
    }
    if (off == 0) {
        return CSG_TLS_H2_ERR_PARSE;
    }
    *len_out = off;
    return CSG_TLS_H2_OK;
}

/* RFC 7541 Section 5.1 integer representation encoding. */
static int hpack_encode_int(uint8_t *out, size_t cap, size_t *off, uint8_t prefix_mask, uint8_t prefix_bits, uint32_t value) {
    uint32_t max_prefix = (1u << prefix_bits) - 1u;
    if (*off >= cap) {
        return CSG_TLS_H2_ERR_BUF;
    }
    if (value < max_prefix) {
        out[(*off)++] = (uint8_t)(prefix_mask | (uint8_t)value);
        return CSG_TLS_H2_OK;
    }
    out[(*off)++] = (uint8_t)(prefix_mask | (uint8_t)max_prefix);
    value -= max_prefix;
    while (value >= 128u) {
        if (*off >= cap) {
            return CSG_TLS_H2_ERR_BUF;
        }
        out[(*off)++] = (uint8_t)((value & 0x7Fu) | 0x80u);
        value >>= 7;
    }
    if (*off >= cap) {
        return CSG_TLS_H2_ERR_BUF;
    }
    out[(*off)++] = (uint8_t)value;
    return CSG_TLS_H2_OK;
}

/* Emit literal string without Huffman coding (H=0) for deterministic wire bytes. */
static int hpack_encode_string(uint8_t *out, size_t cap, size_t *off, const char *str, size_t len, bool lowercase) {
    if (len > UINT32_MAX) {
        return CSG_TLS_H2_ERR_ARG;
    }
    int rc = hpack_encode_int(out, cap, off, 0x00u, 7u, (uint32_t)len);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    if (*off + len > cap) {
        return CSG_TLS_H2_ERR_BUF;
    }
    if (lowercase) {
        for (size_t i = 0; i < len; ++i) {
            out[(*off)++] = (uint8_t)csg_ascii_lower(str[i]);
        }
    } else {
        memcpy(out + *off, str, len);
        *off += len;
    }
    return CSG_TLS_H2_OK;
}

/* RFC 7541 Appendix A static table lookup for exact match or name-only index. */
static uint8_t hpack_static_name_index(const char *name, size_t name_len, const char *value, size_t val_len, bool *exact_out) {
    *exact_out = false;
    if (name_len == 7 && csg_ascii_ieq_n(name, ":method", 7)) {
        if (val_len == 3 && memcmp(value, "GET", 3) == 0) {
            *exact_out = true;
            return 2u;
        }
        if (val_len == 4 && memcmp(value, "POST", 4) == 0) {
            *exact_out = true;
            return 3u;
        }
        return 2u;
    }
    if (name_len == 10 && csg_ascii_ieq_n(name, ":authority", 10)) {
        return 1u;
    }
    if (name_len == 7 && csg_ascii_ieq_n(name, ":scheme", 7)) {
        if (val_len == 4 && memcmp(value, "http", 4) == 0) {
            *exact_out = true;
            return 6u;
        }
        if (val_len == 5 && memcmp(value, "https", 5) == 0) {
            *exact_out = true;
            return 7u;
        }
        return 6u;
    }
    if (name_len == 5 && csg_ascii_ieq_n(name, ":path", 5)) {
        if (val_len == 1 && value[0] == '/') {
            *exact_out = true;
            return 4u;
        }
        return 4u;
    }
    if (name_len == 6 && csg_ascii_ieq_n(name, "accept", 6)) {
        return 19u;
    }
    if (name_len == 15 && csg_ascii_ieq_n(name, "accept-encoding", 15)) {
        if (val_len == 13 && memcmp(value, "gzip, deflate", 13) == 0) {
            *exact_out = true;
            return 16u;
        }
        return 16u;
    }
    if (name_len == 13 && csg_ascii_ieq_n(name, "authorization", 13)) {
        return 23u;
    }
    if (name_len == 12 && csg_ascii_ieq_n(name, "content-type", 12)) {
        return 31u;
    }
    if (name_len == 10 && csg_ascii_ieq_n(name, "user-agent", 10)) {
        return 58u;
    }
    return 0u;
}

static int hpack_emit_field(uint8_t *out, size_t cap, size_t *off, const char *name, size_t name_len, const char *value, size_t val_len) {
    bool exact = false;
    uint8_t idx = hpack_static_name_index(name, name_len, value, val_len, &exact);
    if (idx > 0 && exact) {
        /* Indexed Header Field Representation (RFC 7541 Section 6.1). */
        return hpack_encode_int(out, cap, off, 0x80u, 7u, idx);
    }
    /* Literal Header Field without Indexing (RFC 7541 Section 6.2.2). */
    if (idx > 0) {
        int rc = hpack_encode_int(out, cap, off, 0x00u, 4u, idx);
        if (rc != CSG_TLS_H2_OK) {
            return rc;
        }
        return hpack_encode_string(out, cap, off, value, val_len, false);
    }
    int rc = hpack_encode_int(out, cap, off, 0x00u, 4u, 0u);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    rc = hpack_encode_string(out, cap, off, name, name_len, true);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    return hpack_encode_string(out, cap, off, value, val_len, false);
}

static const char *pseudo_value_for_name(const csg_h2_pseudo_headers_t *pseudo, const char *name, size_t name_len) {
    if (!pseudo) {
        return NULL;
    }
    if (name_len == 7 && csg_ascii_ieq_n(name, ":method", 7)) {
        return pseudo->method;
    }
    if (name_len == 10 && csg_ascii_ieq_n(name, ":authority", 10)) {
        return pseudo->authority;
    }
    if (name_len == 7 && csg_ascii_ieq_n(name, ":scheme", 7)) {
        return pseudo->scheme;
    }
    if (name_len == 5 && csg_ascii_ieq_n(name, ":path", 5)) {
        return pseudo->path;
    }
    return NULL;
}

int csg_h2_hpack_encode_headers(
    const csg_tls_h2_fingerprint_t *fp,
    const csg_h2_pseudo_headers_t *pseudo,
    const csg_header_list_t *headers,
    uint8_t *out,
    size_t cap,
    size_t *len_out
) {
    if (!out || !len_out) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t off = 0;

    const char *pseudo_order = (fp && fp->h2_pseudo_order && fp->h2_pseudo_order[0])
        ? fp->h2_pseudo_order
        : ":method,:authority,:scheme,:path";

    if (pseudo) {
        const char *p = pseudo_order;
        while (*p != '\0') {
            const char *comma = strchr(p, ',');
            const char *end = comma ? comma : (p + strlen(p));
            size_t tlen = 0;
            const char *tok = csg_trim_ws_span(p, end, &tlen);
            if (tlen > 0) {
                const char *val = pseudo_value_for_name(pseudo, tok, tlen);
                if (val && val[0] != '\0') {
                    int rc = hpack_emit_field(out, cap, &off, tok, tlen, val, strlen(val));
                    if (rc != CSG_TLS_H2_OK) {
                        return rc;
                    }
                }
            }
            p = comma ? (comma + 1) : end;
        }
    }

    if (headers && headers->count > 0) {
        bool emitted[CSG_MAX_HEADERS];
        memset(emitted, 0, sizeof(emitted));
        size_t count = headers->count;
        if (count > CSG_MAX_HEADERS) {
            return CSG_TLS_H2_ERR_ARG;
        }

        const char *header_order = (fp && fp->header_order) ? fp->header_order : "";
        const char *p = header_order;
        while (*p != '\0') {
            const char *comma = strchr(p, ',');
            const char *end = comma ? comma : (p + strlen(p));
            size_t tlen = 0;
            const char *tok = csg_trim_ws_span(p, end, &tlen);
            if (tlen > 0) {
                char tok_buf[CSG_MAX_HEADER_NAME];
                if (tlen >= sizeof(tok_buf)) {
                    return CSG_TLS_H2_ERR_PARSE;
                }
                memcpy(tok_buf, tok, tlen);
                tok_buf[tlen] = '\0';

                for (size_t i = 0; i < count; ++i) {
                    if (!emitted[i] && csg_ascii_ieq(headers->items[i].name, tok_buf)) {
                        int rc = hpack_emit_field(
                            out, cap, &off,
                            headers->items[i].name, strlen(headers->items[i].name),
                            headers->items[i].value, strlen(headers->items[i].value)
                        );
                        if (rc != CSG_TLS_H2_OK) {
                            return rc;
                        }
                        emitted[i] = true;
                    }
                }
            }
            p = comma ? (comma + 1) : end;
        }

        for (size_t i = 0; i < count; ++i) {
            if (!emitted[i] && headers->items[i].name[0] != '\0') {
                int rc = hpack_emit_field(
                    out, cap, &off,
                    headers->items[i].name, strlen(headers->items[i].name),
                    headers->items[i].value, strlen(headers->items[i].value)
                );
                if (rc != CSG_TLS_H2_OK) {
                    return rc;
                }
            }
        }
    }

    *len_out = off;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_headers_frame(
    uint32_t stream_id,
    uint8_t flags,
    const uint8_t *hpack_block,
    size_t hpack_len,
    uint8_t *out,
    size_t cap,
    size_t *len_out
) {
    if (!out || !len_out || (hpack_len > 0 && !hpack_block)) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (stream_id == 0u || hpack_len > 0x00FFFFFFu) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t total = CSG_H2_FRAME_HEADER_LEN + hpack_len;
    if (cap < total) {
        return CSG_TLS_H2_ERR_BUF;
    }
    int rc = csg_h2_encode_frame_header(out, cap, (uint32_t)hpack_len, CSG_H2_FRAME_HEADERS, flags, stream_id);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    if (hpack_len > 0) {
        memcpy(out + CSG_H2_FRAME_HEADER_LEN, hpack_block, hpack_len);
    }
    *len_out = total;
    return CSG_TLS_H2_OK;
}

int csg_h2_build_data_frame(
    uint32_t stream_id,
    uint8_t flags,
    const uint8_t *payload,
    size_t payload_len,
    uint8_t *out,
    size_t cap,
    size_t *len_out
) {
    if (!out || !len_out || (payload_len > 0 && !payload)) {
        return CSG_TLS_H2_ERR_ARG;
    }
    if (stream_id == 0u || payload_len > 0x00FFFFFFu) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t total = CSG_H2_FRAME_HEADER_LEN + payload_len;
    if (cap < total) {
        return CSG_TLS_H2_ERR_BUF;
    }
    int rc = csg_h2_encode_frame_header(out, cap, (uint32_t)payload_len, CSG_H2_FRAME_DATA, flags, stream_id);
    if (rc != CSG_TLS_H2_OK) {
        return rc;
    }
    if (payload_len > 0) {
        memcpy(out + CSG_H2_FRAME_HEADER_LEN, payload, payload_len);
    }
    *len_out = total;
    return CSG_TLS_H2_OK;
}

int csg_tls_openssl_load(csg_tls_openssl_t *ossl) {
    if (!ossl) {
        return CSG_TLS_H2_ERR_ARG;
    }
    memset(ossl, 0, sizeof(*ossl));

    static const char *const k_candidates[] = {
        "libssl.so.4",
        "libssl.so.3",
        "libssl.so"
    };
    for (size_t i = 0; i < sizeof(k_candidates) / sizeof(k_candidates[0]); ++i) {
        void *h = dlopen(k_candidates[i], RTLD_LAZY | RTLD_LOCAL);
        if (h) {
            ossl->dl_handle = h;
            ossl->loaded_soname = k_candidates[i];
            break;
        }
    }
    if (!ossl->dl_handle) {
        return CSG_TLS_H2_ERR_DLOPEN;
    }

    void *h = ossl->dl_handle;
    void *ver_sym = csg_dlsym_raw(h, "OpenSSL_version");
    if (ver_sym) {
        memcpy(&ossl->OpenSSL_version, &ver_sym, sizeof(ossl->OpenSSL_version));
        const char *ver = ossl->OpenSSL_version(CSG_OPENSSL_VERSION);
        if (ver) {
            snprintf(ossl->loaded_version, sizeof(ossl->loaded_version), "%s", ver);
        }
    }
    CSG_LOAD_SYM(ossl->TLS_client_method, h, "TLS_client_method");
    CSG_LOAD_SYM(ossl->SSL_CTX_new, h, "SSL_CTX_new");
    CSG_LOAD_SYM(ossl->SSL_CTX_free, h, "SSL_CTX_free");
    CSG_LOAD_SYM(ossl->SSL_CTX_ctrl, h, "SSL_CTX_ctrl");
    CSG_LOAD_SYM(ossl->SSL_CTX_set_ciphersuites, h, "SSL_CTX_set_ciphersuites");
    CSG_LOAD_SYM(ossl->SSL_CTX_set_alpn_protos, h, "SSL_CTX_set_alpn_protos");
    CSG_LOAD_SYM(ossl->SSL_CTX_set_default_verify_paths, h, "SSL_CTX_set_default_verify_paths");
    CSG_LOAD_SYM(ossl->SSL_CTX_set_verify, h, "SSL_CTX_set_verify");
    CSG_LOAD_SYM(ossl->SSL_new, h, "SSL_new");
    CSG_LOAD_SYM(ossl->SSL_free, h, "SSL_free");
    CSG_LOAD_SYM(ossl->SSL_set_fd, h, "SSL_set_fd");
    CSG_LOAD_SYM(ossl->SSL_ctrl, h, "SSL_ctrl");
    CSG_LOAD_SYM(ossl->SSL_connect, h, "SSL_connect");
    CSG_LOAD_SYM(ossl->SSL_read, h, "SSL_read");
    CSG_LOAD_SYM(ossl->SSL_write, h, "SSL_write");
    CSG_LOAD_SYM(ossl->SSL_shutdown, h, "SSL_shutdown");
    CSG_LOAD_SYM(ossl->SSL_get0_alpn_selected, h, "SSL_get0_alpn_selected");
    CSG_LOAD_SYM(ossl->SSL_get_version, h, "SSL_get_version");
    CSG_LOAD_SYM(ossl->SSL_get_current_cipher, h, "SSL_get_current_cipher");
    CSG_LOAD_SYM(ossl->SSL_CIPHER_get_name, h, "SSL_CIPHER_get_name");
    CSG_LOAD_SYM(ossl->SSL_get_error, h, "SSL_get_error");
    CSG_LOAD_SYM(ossl->SSL_get_verify_result, h, "SSL_get_verify_result");

    return CSG_TLS_H2_OK;
}

void csg_tls_openssl_unload(csg_tls_openssl_t *ossl) {
    if (!ossl) {
        return;
    }
    if (ossl->dl_handle) {
        dlclose(ossl->dl_handle);
    }
    memset(ossl, 0, sizeof(*ossl));
}

const char *csg_tls_openssl_version_string(const csg_tls_openssl_t *ossl) {
    if (!ossl || ossl->loaded_version[0] == '\0') {
        return "";
    }
    return ossl->loaded_version;
}

static long parse_min_tls_version(const char *min_tls) {
    if (!min_tls || min_tls[0] == '\0') {
        return CSG_TLS1_3_VERSION;
    }
    if (strcmp(min_tls, "TLSv1.2") == 0) {
        return CSG_TLS1_2_VERSION;
    }
    return CSG_TLS1_3_VERSION;
}

/* SSL_CTX_set1_groups_list is a macro expanding to SSL_CTX_ctrl(ctx, SSL_CTRL_SET_GROUPS_LIST, 0, (char *)groups). */
int csg_tls_ctx_set_groups_list(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const char *groups,
    bool allow_pq_fallback
) {
    if (!ossl || !ossl->dl_handle || !ssl_ctx || !groups || groups[0] == '\0') {
        return CSG_TLS_H2_ERR_ARG;
    }
    char buf[256];
    size_t len = strlen(groups);
    if (len >= sizeof(buf)) {
        return CSG_TLS_H2_ERR_ARG;
    }
    memcpy(buf, groups, len + 1u);
    if (ossl->SSL_CTX_ctrl(ssl_ctx, CSG_SSL_CTRL_SET_GROUPS_LIST, 0, buf) == 1) {
        return CSG_TLS_H2_OK;
    }
    /* Do not silently drop X25519MLKEM768 unless the caller opted in to fallback. */
    if (allow_pq_fallback) {
        const char *colon = strchr(buf, ':');
        if (colon && strncmp(buf, "X25519MLKEM768:", 15) == 0 && colon[1] != '\0') {
            if (ossl->SSL_CTX_ctrl(ssl_ctx, CSG_SSL_CTRL_SET_GROUPS_LIST, 0, (void *)(colon + 1)) == 1) {
                return CSG_TLS_H2_OK;
            }
        }
    }
    return CSG_TLS_H2_ERR_GROUPS;
}

/* SSL_CTX_set1_sigalgs_list is a macro expanding to SSL_CTX_ctrl(ctx, SSL_CTRL_SET_SIGALGS_LIST, 0, (char *)s). */
int csg_tls_ctx_set_sigalgs_list(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const char *sigalgs_list
) {
    if (!ossl || !ossl->dl_handle || !ssl_ctx || !sigalgs_list || sigalgs_list[0] == '\0') {
        return CSG_TLS_H2_ERR_ARG;
    }
    char buf[512];
    size_t len = strlen(sigalgs_list);
    if (len >= sizeof(buf)) {
        return CSG_TLS_H2_ERR_ARG;
    }
    memcpy(buf, sigalgs_list, len + 1u);
    if (ossl->SSL_CTX_ctrl(ssl_ctx, CSG_SSL_CTRL_SET_SIGALGS_LIST, 0, buf) == 1) {
        return CSG_TLS_H2_OK;
    }
    return CSG_TLS_H2_ERR_SIGALGS;
}

int csg_tls_ctx_configure_fingerprint_ex(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const csg_tls_h2_fingerprint_t *fp,
    const csg_tls_h2_ctx_opts_t *opts
) {
    if (!ossl || !ossl->dl_handle || !ssl_ctx || !fp || !opts) {
        return CSG_TLS_H2_ERR_ARG;
    }

    long min_ver = parse_min_tls_version(fp->min_tls);
    if (ossl->SSL_CTX_ctrl(ssl_ctx, CSG_SSL_CTRL_SET_MIN_PROTO_VERSION, min_ver, NULL) != 1) {
        return CSG_TLS_H2_ERR_SSL_CTX;
    }

    if (fp->tls_ciphers && fp->tls_ciphers[0] != '\0') {
        if (ossl->SSL_CTX_set_ciphersuites(ssl_ctx, fp->tls_ciphers) != 1) {
            return CSG_TLS_H2_ERR_CIPHER;
        }
    }

    if (fp->tls_curves && fp->tls_curves[0] != '\0') {
        int grp_rc = csg_tls_ctx_set_groups_list(ossl, ssl_ctx, fp->tls_curves, opts->allow_pq_fallback);
        if (grp_rc != CSG_TLS_H2_OK) {
            return grp_rc;
        }
    }

    if (opts->sigalgs_list && opts->sigalgs_list[0] != '\0') {
        int sig_rc = csg_tls_ctx_set_sigalgs_list(ossl, ssl_ctx, opts->sigalgs_list);
        if (sig_rc != CSG_TLS_H2_OK) {
            return sig_rc;
        }
    }

    const char *alpn = (fp->alpn && fp->alpn[0] != '\0') ? fp->alpn : "h2,http/1.1";
    uint8_t alpn_wire[128];
    size_t alpn_wire_len = 0;
    int rc = csg_h2_encode_alpn_wire(alpn, alpn_wire, sizeof(alpn_wire), &alpn_wire_len);
    if (rc != CSG_TLS_H2_OK) {
        return CSG_TLS_H2_ERR_ALPN;
    }
    /* SSL_CTX_set_alpn_protos uses OpenSSL inverted convention: 0 indicates success. */
    if (ossl->SSL_CTX_set_alpn_protos(ssl_ctx, alpn_wire, (unsigned int)alpn_wire_len) != 0) {
        return CSG_TLS_H2_ERR_ALPN;
    }

    if (opts->verify_peer) {
        ossl->SSL_CTX_set_default_verify_paths(ssl_ctx);
        ossl->SSL_CTX_set_verify(ssl_ctx, CSG_SSL_VERIFY_PEER, NULL);
    } else {
        ossl->SSL_CTX_set_verify(ssl_ctx, CSG_SSL_VERIFY_NONE, NULL);
    }

    return CSG_TLS_H2_OK;
}

int csg_tls_ctx_configure_fingerprint(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const csg_tls_h2_fingerprint_t *fp,
    bool verify_peer
) {
    if (!fp) {
        return CSG_TLS_H2_ERR_ARG;
    }
    const char *sigalgs = NULL;
    if (fp->client_runtime && strcmp(fp->client_runtime, "go-net-http") == 0) {
        sigalgs = CSG_TLS_DEFAULT_GO_SIGALGS;
    }
    csg_tls_h2_ctx_opts_t opts = {
        .verify_peer = verify_peer,
        .allow_pq_fallback = false,
        .sigalgs_list = sigalgs
    };
    return csg_tls_ctx_configure_fingerprint_ex(ossl, ssl_ctx, fp, &opts);
}

static int tcp_connect_host(const char *host, uint16_t port) {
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
        if (connect(cand, it->ai_addr, it->ai_addrlen) == 0) {
            fd = cand;
            break;
        }
        close(cand);
    }
    freeaddrinfo(res);
    return fd;
}

int csg_tls_h2_dial(
    csg_tls_h2_conn_t *conn,
    const csg_tls_openssl_t *ossl,
    const csg_provider_spec_t *provider,
    const char *host,
    uint16_t port,
    bool verify_peer
) {
    if (!conn || !ossl || !ossl->dl_handle || !provider || !host || host[0] == '\0' || port == 0u) {
        return CSG_TLS_H2_ERR_ARG;
    }
    memset(conn, 0, sizeof(*conn));
    conn->ossl = ossl;
    conn->fd = -1;
    conn->next_stream_id = 1u;

    const void *method = ossl->TLS_client_method();
    if (!method) {
        return CSG_TLS_H2_ERR_SSL_CTX;
    }
    void *ctx = ossl->SSL_CTX_new(method);
    if (!ctx) {
        return CSG_TLS_H2_ERR_SSL_CTX;
    }
    conn->ssl_ctx = ctx;

    int rc = csg_tls_ctx_configure_fingerprint(ossl, ctx, &provider->fingerprint, verify_peer);
    if (rc != CSG_TLS_H2_OK) {
        csg_tls_h2_close(conn);
        return rc;
    }

    int fd = tcp_connect_host(host, port);
    if (fd < 0) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_SOCKET;
    }
    conn->fd = fd;

    void *ssl = ossl->SSL_new(ctx);
    if (!ssl) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_HANDSHAKE;
    }
    conn->ssl = ssl;

    if (ossl->SSL_set_fd(ssl, fd) != 1) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_HANDSHAKE;
    }

    /* SSL_set_tlsext_host_name expands to SSL_ctrl(ssl, SSL_CTRL_SET_TLSEXT_HOSTNAME, TLSEXT_NAMETYPE_host_name, host). */
    char host_buf[256];
    size_t hlen = strlen(host);
    if (hlen >= sizeof(host_buf)) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_ARG;
    }
    memcpy(host_buf, host, hlen + 1u);
    if (ossl->SSL_ctrl(ssl, CSG_SSL_CTRL_SET_TLSEXT_HOSTNAME, CSG_TLSEXT_NAMETYPE_host_name, host_buf) != 1) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_HANDSHAKE;
    }

    if (ossl->SSL_connect(ssl) != 1) {
        csg_tls_h2_close(conn);
        return CSG_TLS_H2_ERR_HANDSHAKE;
    }

    const unsigned char *alpn_data = NULL;
    unsigned int alpn_len = 0;
    ossl->SSL_get0_alpn_selected(ssl, &alpn_data, &alpn_len);
    if (alpn_data && alpn_len > 0) {
        size_t copy = alpn_len < sizeof(conn->negotiated_alpn) - 1u ? alpn_len : sizeof(conn->negotiated_alpn) - 1u;
        memcpy(conn->negotiated_alpn, alpn_data, copy);
        conn->negotiated_alpn[copy] = '\0';
    }

    const char *ver = ossl->SSL_get_version(ssl);
    if (ver) {
        snprintf(conn->tls_version, sizeof(conn->tls_version), "%s", ver);
    }

    const void *cipher = ossl->SSL_get_current_cipher(ssl);
    if (cipher) {
        const char *cname = ossl->SSL_CIPHER_get_name(cipher);
        if (cname) {
            snprintf(conn->tls_cipher, sizeof(conn->tls_cipher), "%s", cname);
        }
    }

    return CSG_TLS_H2_OK;
}

int csg_tls_h2_send_all(csg_tls_h2_conn_t *conn, const uint8_t *data, size_t len) {
    if (!conn || !conn->ossl || !conn->ssl || (!data && len > 0)) {
        return CSG_TLS_H2_ERR_ARG;
    }
    size_t sent = 0;
    while (sent < len) {
        size_t rem = len - sent;
        int chunk = rem > (size_t)INT_MAX ? INT_MAX : (int)rem;
        int n = conn->ossl->SSL_write(conn->ssl, data + sent, chunk);
        if (n <= 0) {
            return CSG_TLS_H2_ERR_IO;
        }
        sent += (size_t)n;
    }
    return CSG_TLS_H2_OK;
}

int csg_tls_h2_recv(csg_tls_h2_conn_t *conn, uint8_t *buf, size_t cap, size_t *nread_out) {
    if (!conn || !conn->ossl || !conn->ssl || !buf || !nread_out || cap == 0) {
        return CSG_TLS_H2_ERR_ARG;
    }
    int want = cap > (size_t)INT_MAX ? INT_MAX : (int)cap;
    int n = conn->ossl->SSL_read(conn->ssl, buf, want);
    if (n <= 0) {
        return CSG_TLS_H2_ERR_IO;
    }
    *nread_out = (size_t)n;
    return CSG_TLS_H2_OK;
}

void csg_tls_h2_close(csg_tls_h2_conn_t *conn) {
    if (!conn) {
        return;
    }
    if (conn->ossl && conn->ssl) {
        conn->ossl->SSL_shutdown(conn->ssl);
        conn->ossl->SSL_free(conn->ssl);
    }
    if (conn->ossl && conn->ssl_ctx) {
        conn->ossl->SSL_CTX_free(conn->ssl_ctx);
    }
    if (conn->fd >= 0) {
        close(conn->fd);
    }
    memset(conn, 0, sizeof(*conn));
    conn->fd = -1;
}
