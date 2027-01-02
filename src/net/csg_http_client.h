#ifndef CSG_HTTP_CLIENT_H
#define CSG_HTTP_CLIENT_H

#include "net/csg_tls_h2_dialer.h"
#include "providers/csg_provider.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_HTTP_DEFAULT_CONNECT_TIMEOUT_MS 15000u
#define CSG_HTTP_DEFAULT_RECV_TIMEOUT_MS 30000u
#define CSG_HTTP_DEFAULT_MAX_RESPONSE_BYTES (16u * 1024u * 1024u)
#define CSG_HTTP_MAX_HEADER_BYTES (64u * 1024u)

enum {
    CSG_HTTP_OK = 0,
    CSG_HTTP_ERR_ARG = -1,
    CSG_HTTP_ERR_URL = -2,
    CSG_HTTP_ERR_BUF = -3,
    CSG_HTTP_ERR_SOCKET = -4,
    CSG_HTTP_ERR_TIMEOUT = -5,
    CSG_HTTP_ERR_TLS = -6,
    CSG_HTTP_ERR_IO = -7,
    CSG_HTTP_ERR_PARSE = -8,
    CSG_HTTP_ERR_HEADER_TOO_LARGE = -9,
    CSG_HTTP_ERR_BODY_TOO_LARGE = -10,
    CSG_HTTP_ERR_CHUNKED = -11,
    CSG_HTTP_ERR_MEM = -12,
    CSG_HTTP_ERR_GZIP = -13,
    CSG_HTTP_ERR_H2 = -14
};

typedef struct csg_http_url {
    char scheme[16];
    char host[256];
    uint16_t port;
    bool use_tls;
    char path[2048];
} csg_http_url_t;

typedef struct csg_http_request {
    const char *method;
    const char *url;
    const csg_header_list_t *headers;
    const char *header_order;
    const uint8_t *body;
    size_t body_len;
    const csg_provider_spec_t *provider;
    const csg_tls_openssl_t *ossl;
    bool verify_peer;
    uint32_t connect_timeout_ms;
    uint32_t recv_timeout_ms;
    size_t max_response_bytes;
    const csg_tls_h2_fingerprint_t *fingerprint;
    bool close_after_request;
    bool prefer_h2;
} csg_http_request_t;

typedef struct csg_http_response {
    int status_code;
    char reason[128];
    char http_version[16];
    csg_header_list_t headers;
    bool is_chunked;
    uint8_t *body;
    size_t body_len;
    char tls_version[32];
    char tls_cipher[96];
    char negotiated_alpn[32];
} csg_http_response_t;

const char *csg_http_client_strerror(int err);

int csg_http_parse_url(const char *url, csg_http_url_t *out);

int csg_http_client_build_request_head(
    const csg_http_request_t *req,
    const csg_http_url_t *url,
    char *out,
    size_t cap,
    size_t *len_out
);

int csg_http_decode_chunked(
    const uint8_t *in,
    size_t in_len,
    uint8_t **out_buf,
    size_t *out_len,
    size_t max_bytes
);

int csg_http_gzip_inflate(
    const uint8_t *in,
    size_t in_len,
    uint8_t **out_buf,
    size_t *out_len,
    size_t max_bytes
);

int csg_http_h2_hpack_decode(
    const uint8_t *in,
    size_t in_len,
    int *status_out,
    csg_header_list_t *headers_out
);

int csg_http_client_request(
    const csg_http_request_t *req,
    csg_http_response_t *resp
);

const char *csg_http_response_get_header(
    const csg_http_response_t *resp,
    const char *name
);

void csg_http_response_free(csg_http_response_t *resp);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HTTP_CLIENT_H */
