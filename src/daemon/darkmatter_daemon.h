#ifndef DARKMATTER_DAEMON_H
#define DARKMATTER_DAEMON_H

#include <stddef.h>
#include <stdint.h>
#include <time.h>

#ifdef __cplusplus
extern "C" {
#endif

#define DM_DAEMON_VERSION        "1.1.0"
#define DM_DEFAULT_LISTEN_HOST   "127.0.0.1"
#define DM_DEFAULT_LISTEN_PORT   29415u
#define DM_DEFAULT_AG_HUB_HOST   "127.0.0.1"
#define DM_DEFAULT_AG_HUB_PORT   29414u
#define DM_DEFAULT_NAME          "darkmatter-local"

#define DM_MAX_HEADER_BYTES      8192u
#define DM_MAX_BODY_BYTES        65536u
#define DM_MAX_URI_BYTES         2048u
#define DM_MAX_PROXY_RESP_BYTES  65536u
#define DM_MAX_RESP_BYTES        73728u
#define DM_MCP_CONFIG_MAX_BYTES  65536u
#define DM_MAX_MCP_SERVERS       32u
#define DM_MAX_MCP_ARGS          16u
#define DM_MAX_MCP_ENV           16u
#define DM_MAX_MCP_RESP_BYTES    65536u
#define DM_MCP_CALL_TIMEOUT_MS   3000
#define DM_IDLE_TIMEOUT_SEC      10
#define DM_TOTAL_REQ_TIMEOUT_SEC 15
#define DM_CMD_TIMEOUT_SEC       5
#define DM_SSE_HEARTBEAT_SEC     15
#define DM_AG_HUB_CONNECT_MS     200
#define DM_AG_HUB_IO_MS          400
#define DM_RT_RING_CAP           64u
#define DM_RT_DELTA_MAX_BYTES    16384u
#define DM_RT_SNAPSHOT_MAX_BYTES 262144u

#define DM_QR_TTL_MIN_SEC        30
#define DM_QR_TTL_MAX_SEC        300
#define DM_QR_TTL_DEFAULT_SEC    300
#define DM_MAX_PENDING_QR        8u
#define DM_MAX_DEVICES           128u
#define DM_MAX_REVOKED           32u
#define DM_MAX_CONNS             64u
#define DM_MAX_SSE_CONNS         8u
#define DM_MAX_CONNS_PER_IP      32u
#define DM_IPC_INLINE_BUF_BYTES  4096u
#define DM_CSRF_TOKEN_CAP        128u
#define DM_RATE_LIMIT_SLOTS      64u
#define DM_RATE_LIMIT_MAX_FAILS  5u
#define DM_RATE_LIMIT_LOCK_SEC   60

#define DM_KEY_LEN               32u
#define DM_SHA256_LEN            32u
#define DM_CHAIN_ID_CAP          65u
#define DM_HOST_CAP              64u
#define DM_NAME_CAP              64u
#define DM_PATH_CAP              256u
#define DM_IP_CAP                46u
#define DM_DEVICE_ID_CAP         65u
#define DM_TOKEN_CAP             160u

typedef struct dm_ipc_server dm_ipc_server_t;

typedef struct dm_rt_delta {
    uint64_t rev;
    int64_t ts;
    char event_name[32];
    size_t json_len;
    char json[DM_RT_DELTA_MAX_BYTES];
} dm_rt_delta_t;

typedef struct dm_rt_state {
    uint64_t sync_rev;
    uint64_t next_cmd_id;
    int64_t snapshot_ts;
    int64_t last_event_ts;
    int ag_ipc_connected;
    int32_t ag_ipc_pid;
    size_t snapshot_len;
    char snapshot[DM_RT_SNAPSHOT_MAX_BYTES + 1u];
    size_t delta_count;
    size_t delta_head;
    dm_rt_delta_t deltas[DM_RT_RING_CAP];
} dm_rt_state_t;

typedef struct dm_config {
    char listen_host[DM_HOST_CAP];
    uint16_t listen_port;
    char ag_hub_host[DM_HOST_CAP];
    uint16_t ag_hub_port;
    char session_name[DM_NAME_CAP];
    char chain_id[DM_CHAIN_ID_CAP];
    char state_dir[DM_PATH_CAP];
    char mcp_config_path[DM_PATH_CAP];
    char ipc_socket_path[DM_PATH_CAP];
    char ipc_key_path[DM_PATH_CAP];
    char ipc_allow_exe_prefix[DM_PATH_CAP];
    int ipc_inherit_fd;
    int disable_ipc;
    int allow_non_loopback;
    int sse_heartbeat_sec;
} dm_config_t;

typedef struct dm_pending_qr {
    int active;
    uint8_t code_hash[DM_SHA256_LEN];
    uint8_t words_hash[DM_SHA256_LEN];
    int64_t exp;
    int64_t created_at;
} dm_pending_qr_t;

typedef struct dm_device_entry {
    int active;
    char device_id[DM_DEVICE_ID_CAP];
    uint8_t token_hash[DM_SHA256_LEN];
    int64_t created_at;
} dm_device_entry_t;

typedef struct dm_revoked_entry {
    int active;
    uint8_t token_hash[DM_SHA256_LEN];
} dm_revoked_entry_t;

typedef struct dm_rate_slot {
    int active;
    char ip[DM_IP_CAP];
    unsigned int fails;
    int64_t window_start;
    int64_t locked_until;
} dm_rate_slot_t;

typedef enum dm_conn_mode {
    DM_CONN_FREE = 0,
    DM_CONN_READ_REQ = 1,
    DM_CONN_WRITE_RESP = 2,
    DM_CONN_SSE = 3,
    DM_CONN_WAIT_IPC = 4
} dm_conn_mode_t;

typedef struct dm_conn {
    int fd;
    dm_conn_mode_t mode;
    int is_loopback;
    char peer_ip[DM_IP_CAP];
    char allow_origin[256];
    uint64_t pending_req_id;
    int64_t started_at;
    int64_t last_io_at;
    int64_t last_heartbeat_at;
    char req_buf[DM_MAX_HEADER_BYTES + DM_MAX_BODY_BYTES + 1u];
    size_t req_len;
    size_t req_expected;
    int req_headers_done;
    char resp_buf[DM_MAX_RESP_BYTES];
    size_t resp_len;
    size_t resp_sent;
    char *dyn_resp;
    size_t dyn_resp_len;
    size_t dyn_resp_sent;
} dm_conn_t;

typedef struct dm_daemon {
    dm_config_t cfg;
    int listen_fd;
    uint16_t bound_port;
    uint8_t chain_key[DM_KEY_LEN];
    char chain_id[DM_CHAIN_ID_CAP];
    dm_pending_qr_t pending_qr[DM_MAX_PENDING_QR];
    dm_device_entry_t devices[DM_MAX_DEVICES];
    dm_revoked_entry_t revoked[DM_MAX_REVOKED];
    dm_rate_slot_t rate_limits[DM_RATE_LIMIT_SLOTS];
    unsigned int global_rate_fails;
    int64_t global_rate_window_start;
    int64_t global_rate_locked_until;
    dm_conn_t conns[DM_MAX_CONNS];
    dm_ipc_server_t *ipc;
    dm_rt_state_t *rt;
    uint64_t qr_seq;
    char csrf_token[DM_CSRF_TOKEN_CAP];
    size_t csrf_token_len;
    int allow_legacy_csrf;
} dm_daemon_t;

/* Cryptographic and safety helpers */
void dm_secure_zero(void *ptr, size_t n);
int dm_consttime_eq(const void *a, const void *b, size_t n);
void dm_sha256(const uint8_t *data, size_t len, uint8_t out[DM_SHA256_LEN]);
void dm_hmac_sha256(const uint8_t *key, size_t key_len,
                    const uint8_t *data, size_t data_len,
                    uint8_t out[DM_SHA256_LEN]);
int dm_csprng_bytes(uint8_t *out, size_t len);
void dm_hex_encode(const uint8_t *in, size_t len, char *out);

/* Validation helpers (exposed for unit tests) */
int dm_is_loopback_host(const char *host);
int dm_is_allowed_host(const char *host_hdr, const char *listen_host);
int dm_is_allowed_origin(const char *origin_hdr);
int dm_is_safe_path(const char *path);

/* Daemon lifecycle */
void dm_config_defaults(dm_config_t *cfg);
int dm_parse_host_port(const char *spec, char *host_out, size_t host_cap, uint16_t *port_out);
int dm_daemon_init(dm_daemon_t *d, const dm_config_t *cfg);
int dm_daemon_bind(dm_daemon_t *d);
int dm_daemon_step(dm_daemon_t *d, int timeout_ms);
void dm_daemon_close(dm_daemon_t *d);

#ifdef __cplusplus
}
#endif

#endif /* DARKMATTER_DAEMON_H */
