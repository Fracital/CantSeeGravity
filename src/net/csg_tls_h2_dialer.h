#ifndef CSG_TLS_H2_DIALER_H
#define CSG_TLS_H2_DIALER_H

#include "providers/csg_provider.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_H2_CLIENT_PREFACE_LEN 24u
#define CSG_H2_FRAME_HEADER_LEN 9u
#define CSG_H2_WINDOW_UPDATE_FRAME_LEN 13u
#define CSG_H2_MAX_SETTINGS 16u

#define CSG_H2_FRAME_DATA 0x00u
#define CSG_H2_FRAME_HEADERS 0x01u
#define CSG_H2_FRAME_PRIORITY 0x02u
#define CSG_H2_FRAME_RST_STREAM 0x03u
#define CSG_H2_FRAME_SETTINGS 0x04u
#define CSG_H2_FRAME_PUSH_PROMISE 0x05u
#define CSG_H2_FRAME_PING 0x06u
#define CSG_H2_FRAME_GOAWAY 0x07u
#define CSG_H2_FRAME_WINDOW_UPDATE 0x08u
#define CSG_H2_FRAME_CONTINUATION 0x09u

#define CSG_H2_FLAG_NONE 0x00u
#define CSG_H2_FLAG_ACK 0x01u
#define CSG_H2_FLAG_END_STREAM 0x01u
#define CSG_H2_FLAG_END_HEADERS 0x04u
#define CSG_H2_FLAG_PADDED 0x08u
#define CSG_H2_FLAG_PRIORITY 0x20u

#define CSG_H2_SETTING_HEADER_TABLE_SIZE 0x0001u
#define CSG_H2_SETTING_ENABLE_PUSH 0x0002u
#define CSG_H2_SETTING_MAX_CONCURRENT_STREAMS 0x0003u
#define CSG_H2_SETTING_INITIAL_WINDOW_SIZE 0x0004u
#define CSG_H2_SETTING_MAX_FRAME_SIZE 0x0005u
#define CSG_H2_SETTING_MAX_HEADER_LIST_SIZE 0x0006u

#define CSG_H2_DEFAULT_CLIENT_PREFACE "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"

#define CSG_SSL_VERIFY_NONE 0x00
#define CSG_SSL_VERIFY_PEER 0x01
#define CSG_SSL_CTRL_SET_TLSEXT_HOSTNAME 55
#define CSG_SSL_CTRL_SET_GROUPS_LIST 92
#define CSG_SSL_CTRL_SET_SIGALGS_LIST 98
#define CSG_SSL_CTRL_SET_MIN_PROTO_VERSION 123
#define CSG_OPENSSL_VERSION 0
#define CSG_TLSEXT_NAMETYPE_host_name 0
#define CSG_TLS1_2_VERSION 0x0303
#define CSG_TLS1_3_VERSION 0x0304

/* Go crypto/tls default signature algorithms order in OpenSSL name syntax. */
#define CSG_TLS_DEFAULT_GO_SIGALGS \
    "rsa_pss_rsae_sha256:ecdsa_secp256r1_sha256:ed25519:" \
    "rsa_pss_rsae_sha384:rsa_pss_rsae_sha512:" \
    "rsa_pkcs1_sha256:rsa_pkcs1_sha384:rsa_pkcs1_sha512:" \
    "ecdsa_secp384r1_sha384:ecdsa_secp521r1_sha512"

enum {
    CSG_TLS_H2_OK = 0,
    CSG_TLS_H2_ERR_ARG = -1,
    CSG_TLS_H2_ERR_BUF = -2,
    CSG_TLS_H2_ERR_PARSE = -3,
    CSG_TLS_H2_ERR_DLOPEN = -4,
    CSG_TLS_H2_ERR_SYMBOL = -5,
    CSG_TLS_H2_ERR_SSL_CTX = -6,
    CSG_TLS_H2_ERR_CIPHER = -7,
    CSG_TLS_H2_ERR_GROUPS = -8,
    CSG_TLS_H2_ERR_ALPN = -9,
    CSG_TLS_H2_ERR_SOCKET = -10,
    CSG_TLS_H2_ERR_HANDSHAKE = -11,
    CSG_TLS_H2_ERR_IO = -12,
    CSG_TLS_H2_ERR_SIGALGS = -13
};

typedef struct csg_h2_setting {
    uint16_t id;
    uint32_t value;
} csg_h2_setting_t;

typedef struct csg_h2_frame_header {
    uint32_t length;
    uint8_t type;
    uint8_t flags;
    uint32_t stream_id;
} csg_h2_frame_header_t;

typedef struct csg_h2_pseudo_headers {
    const char *method;
    const char *authority;
    const char *scheme;
    const char *path;
} csg_h2_pseudo_headers_t;

typedef struct csg_tls_openssl {
    void *dl_handle;
    const char *loaded_soname;
    char loaded_version[128];

    const char *(*OpenSSL_version)(int type);
    const void *(*TLS_client_method)(void);
    void *(*SSL_CTX_new)(const void *method);
    void (*SSL_CTX_free)(void *ctx);
    long (*SSL_CTX_ctrl)(void *ctx, int cmd, long larg, void *parg);
    int (*SSL_CTX_set_ciphersuites)(void *ctx, const char *str);
    int (*SSL_CTX_set_alpn_protos)(void *ctx, const unsigned char *protos, unsigned int protos_len);
    int (*SSL_CTX_set_default_verify_paths)(void *ctx);
    void (*SSL_CTX_set_verify)(void *ctx, int mode, void *callback);

    void *(*SSL_new)(void *ctx);
    void (*SSL_free)(void *ssl);
    int (*SSL_set_fd)(void *ssl, int fd);
    long (*SSL_ctrl)(void *ssl, int cmd, long larg, void *parg);
    int (*SSL_connect)(void *ssl);
    int (*SSL_read)(void *ssl, void *buf, int num);
    int (*SSL_write)(void *ssl, const void *buf, int num);
    int (*SSL_shutdown)(void *ssl);
    void (*SSL_get0_alpn_selected)(const void *ssl, const unsigned char **data, unsigned int *len);
    const char *(*SSL_get_version)(const void *ssl);
    const void *(*SSL_get_current_cipher)(const void *ssl);
    const char *(*SSL_CIPHER_get_name)(const void *c);
    int (*SSL_get_error)(const void *ssl, int ret);
    long (*SSL_get_verify_result)(const void *ssl);
} csg_tls_openssl_t;

typedef struct csg_tls_h2_conn {
    const csg_tls_openssl_t *ossl;
    void *ssl_ctx;
    void *ssl;
    int fd;
    uint32_t next_stream_id;
    char negotiated_alpn[32];
    char tls_version[32];
    char tls_cipher[96];
} csg_tls_h2_conn_t;

const char *csg_tls_h2_strerror(int err);

/* HTTP/2 wire frame builders */
int csg_h2_parse_settings(const char *spec, csg_h2_setting_t *out, size_t cap, size_t *count_out);
int csg_h2_build_client_preface(uint8_t *out, size_t cap, size_t *len_out);
int csg_h2_encode_frame_header(uint8_t *out, size_t cap, uint32_t length, uint8_t type, uint8_t flags, uint32_t stream_id);
int csg_h2_decode_frame_header(const uint8_t *in, size_t len, csg_h2_frame_header_t *hdr_out);
int csg_h2_build_settings_frame(const char *settings_spec, uint8_t *out, size_t cap, size_t *len_out);
int csg_h2_build_settings_ack(uint8_t *out, size_t cap, size_t *len_out);
int csg_h2_build_window_update_frame(uint32_t stream_id, uint32_t increment, uint8_t *out, size_t cap, size_t *len_out);
int csg_h2_build_connection_preface(const csg_tls_h2_fingerprint_t *fp, uint8_t *out, size_t cap, size_t *len_out);

/* ALPN wire format encoder: "h2,http/1.1" -> "\x02h2\x08http/1.1" */
int csg_h2_encode_alpn_wire(const char *alpn_csv, uint8_t *out, size_t cap, size_t *len_out);

/* HPACK header block encoder respecting h2_pseudo_order and header_order */
int csg_h2_hpack_encode_headers(
    const csg_tls_h2_fingerprint_t *fp,
    const csg_h2_pseudo_headers_t *pseudo,
    const csg_header_list_t *headers,
    uint8_t *out,
    size_t cap,
    size_t *len_out
);

int csg_h2_build_headers_frame(
    uint32_t stream_id,
    uint8_t flags,
    const uint8_t *hpack_block,
    size_t hpack_len,
    uint8_t *out,
    size_t cap,
    size_t *len_out
);

int csg_h2_build_data_frame(
    uint32_t stream_id,
    uint8_t flags,
    const uint8_t *payload,
    size_t payload_len,
    uint8_t *out,
    size_t cap,
    size_t *len_out
);

typedef struct csg_tls_h2_ctx_opts {
    bool verify_peer;
    bool allow_pq_fallback;
    const char *sigalgs_list;
} csg_tls_h2_ctx_opts_t;

/* Runtime OpenSSL loader (dlopen libssl.so.4, fallback libssl.so.3, libssl.so) */
int csg_tls_openssl_load(csg_tls_openssl_t *ossl);
void csg_tls_openssl_unload(csg_tls_openssl_t *ossl);
const char *csg_tls_openssl_version_string(const csg_tls_openssl_t *ossl);

int csg_tls_ctx_set_groups_list(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const char *groups,
    bool allow_pq_fallback
);

int csg_tls_ctx_set_sigalgs_list(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const char *sigalgs_list
);

int csg_tls_ctx_configure_fingerprint_ex(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const csg_tls_h2_fingerprint_t *fp,
    const csg_tls_h2_ctx_opts_t *opts
);

int csg_tls_ctx_configure_fingerprint(
    const csg_tls_openssl_t *ossl,
    void *ssl_ctx,
    const csg_tls_h2_fingerprint_t *fp,
    bool verify_peer
);

int csg_tls_h2_dial(
    csg_tls_h2_conn_t *conn,
    const csg_tls_openssl_t *ossl,
    const csg_provider_spec_t *provider,
    const char *host,
    uint16_t port,
    bool verify_peer
);

int csg_tls_h2_send_all(csg_tls_h2_conn_t *conn, const uint8_t *data, size_t len);
int csg_tls_h2_recv(csg_tls_h2_conn_t *conn, uint8_t *buf, size_t cap, size_t *nread_out);
void csg_tls_h2_close(csg_tls_h2_conn_t *conn);

#ifdef __cplusplus
}
#endif

#endif /* CSG_TLS_H2_DIALER_H */
