#ifndef DARKMATTER_IPC_H
#define DARKMATTER_IPC_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define DM_IPC_MAGIC_0           'D'
#define DM_IPC_MAGIC_1           'M'
#define DM_IPC_MAGIC_2           'I'
#define DM_IPC_MAGIC_3           'P'
#define DM_IPC_VERSION           1u
#define DM_IPC_HEADER_LEN        24u
#define DM_IPC_MAC_LEN           32u
#define DM_IPC_NONCE_LEN         32u
#define DM_IPC_KEY_LEN           32u
#define DM_IPC_MAX_PAYLOAD       262144u
#define DM_IPC_MAX_FRAME         (DM_IPC_HEADER_LEN + DM_IPC_MAX_PAYLOAD + DM_IPC_MAC_LEN)
#define DM_IPC_MAX_PEERS         4u
#define DM_IPC_AUTH_TIMEOUT_SEC  2
#define DM_IPC_AUTH_MAX_FAILS    5u
#define DM_IPC_AUTH_LOCK_SEC     60
#define DM_IPC_PATH_CAP          256u
#define DM_IPC_CHAIN_ID_CAP      65u

/* Frame flags */
#define DM_IPC_FLAG_AUTHED       1u

/* Wire message types */
#define DM_IPC_HELLO_CHALLENGE   0x0001u
#define DM_IPC_HELLO_AUTH        0x0002u
#define DM_IPC_HELLO_OK          0x0003u
#define DM_IPC_PING              0x0004u
#define DM_IPC_PONG              0x0005u
#define DM_IPC_AG_SNAPSHOT       0x0010u
#define DM_IPC_AG_DELTA          0x0011u
#define DM_IPC_CMD_REQUEST       0x0020u
#define DM_IPC_CMD_RESPONSE      0x0021u
#define DM_IPC_ERROR             0x00FFu

/* Client roles */
#define DM_IPC_ROLE_AG_BRIDGE    1u
#define DM_IPC_ROLE_ADMIN        2u
#define DM_IPC_ROLE_CLIENT       3u

typedef struct dm_ipc_header {
    uint16_t version;
    uint16_t msg_type;
    uint32_t flags;
    uint32_t payload_len;
    uint64_t seq;
} dm_ipc_header_t;

typedef enum dm_ipc_peer_state {
    DM_IPC_PEER_FREE = 0,
    DM_IPC_PEER_WAIT_AUTH = 1,
    DM_IPC_PEER_AUTHED = 2
} dm_ipc_peer_state_t;

typedef struct dm_ipc_peer {
    int fd;
    int is_inherited;
    dm_ipc_peer_state_t state;
    uint32_t role;
    int32_t peer_pid;
    uint32_t peer_uid;
    uint32_t peer_gid;
    int64_t connected_at;
    int64_t last_io_at;
    uint8_t server_nonce[DM_IPC_NONCE_LEN];
    uint8_t client_nonce[DM_IPC_NONCE_LEN];
    uint8_t session_key[DM_IPC_KEY_LEN];
    uint64_t next_rx_seq;
    uint64_t next_tx_seq;
    uint8_t *rx_buf;
    size_t rx_len;
    uint8_t *tx_buf;
    size_t tx_len;
    size_t tx_sent;
} dm_ipc_peer_t;

typedef void (*dm_ipc_frame_cb)(void *user_ctx, dm_ipc_peer_t *peer,
                                uint16_t msg_type, const uint8_t *payload,
                                uint32_t payload_len);
typedef void (*dm_ipc_peer_cb)(void *user_ctx, dm_ipc_peer_t *peer, int connected);

typedef struct dm_ipc_server_cfg {
    char socket_path[DM_IPC_PATH_CAP];
    char key_path[DM_IPC_PATH_CAP];
    char allow_exe_prefix[DM_IPC_PATH_CAP];
    char chain_id[DM_IPC_CHAIN_ID_CAP];
    int inherit_fd;
    dm_ipc_frame_cb on_frame;
    dm_ipc_peer_cb on_peer_change;
    void *user_ctx;
} dm_ipc_server_cfg_t;

typedef struct dm_ipc_server {
    dm_ipc_server_cfg_t cfg;
    int listen_fd;
    int has_bound_sock;
    uint8_t ipc_key[DM_IPC_KEY_LEN];
    unsigned int auth_fails;
    int64_t auth_window_start;
    int64_t auth_locked_until;
    dm_ipc_peer_t peers[DM_IPC_MAX_PEERS];
} dm_ipc_server_t;

/* Encoding helpers */
void dm_ipc_encode_header(uint8_t out[DM_IPC_HEADER_LEN], uint16_t msg_type,
                          uint32_t flags, uint32_t payload_len, uint64_t seq);
int dm_ipc_decode_header(const uint8_t in[DM_IPC_HEADER_LEN], dm_ipc_header_t *hdr);

/* Key management */
int dm_ipc_load_or_create_key(const char *key_path, uint8_t out_key[DM_IPC_KEY_LEN]);
int dm_ipc_load_key(const char *key_path, uint8_t out_key[DM_IPC_KEY_LEN]);

/* Server lifecycle & poll integration */
dm_ipc_server_t *dm_ipc_server_create(const dm_ipc_server_cfg_t *cfg);
int dm_ipc_server_bind(dm_ipc_server_t *srv);
int dm_ipc_server_attach_fd(dm_ipc_server_t *srv, int fd, uint32_t assumed_role);
size_t dm_ipc_server_fill_pollfds(dm_ipc_server_t *srv, void *pfds_ptr,
                                  int *map_peer_idx, size_t max_fds);
void dm_ipc_server_handle_poll(dm_ipc_server_t *srv, const void *pfds_ptr,
                               const int *map_peer_idx, size_t count);
void dm_ipc_server_tick(dm_ipc_server_t *srv, int64_t now_sec);
int dm_ipc_server_send_frame(dm_ipc_peer_t *peer, uint16_t msg_type,
                             const uint8_t *payload, uint32_t payload_len);
dm_ipc_peer_t *dm_ipc_server_find_bridge(dm_ipc_server_t *srv);
void dm_ipc_server_close_peer(dm_ipc_server_t *srv, dm_ipc_peer_t *peer);
void dm_ipc_server_destroy(dm_ipc_server_t *srv);

/* Reusable C11 IPC client helpers */
typedef struct dm_ipc_client {
    int fd;
    int authed;
    uint32_t role;
    int32_t daemon_pid;
    char chain_id[DM_IPC_CHAIN_ID_CAP];
    uint8_t session_key[DM_IPC_KEY_LEN];
    uint64_t next_rx_seq;
    uint64_t next_tx_seq;
} dm_ipc_client_t;

int dm_ipc_client_connect_unix(dm_ipc_client_t *c, const char *socket_path);
int dm_ipc_client_attach_fd(dm_ipc_client_t *c, int fd);
int dm_ipc_client_handshake(dm_ipc_client_t *c, const uint8_t ipc_key[DM_IPC_KEY_LEN],
                            uint32_t role, int timeout_ms);
int dm_ipc_client_send_frame(dm_ipc_client_t *c, uint16_t msg_type,
                             const uint8_t *payload, uint32_t payload_len,
                             int timeout_ms);
int dm_ipc_client_send_raw(dm_ipc_client_t *c, const uint8_t *bytes, size_t len,
                           int timeout_ms);
int dm_ipc_client_recv_frame(dm_ipc_client_t *c, uint16_t *msg_type_out,
                             uint8_t *payload_out, uint32_t payload_cap,
                             uint32_t *payload_len_out, int timeout_ms);
void dm_ipc_client_close(dm_ipc_client_t *c);

#ifdef __cplusplus
}
#endif

#endif /* DARKMATTER_IPC_H */
