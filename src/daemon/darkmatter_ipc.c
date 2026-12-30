#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif

#include "darkmatter_ipc.h"
#include "darkmatter_daemon.h"

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>

/* --- Little-endian wire encoding helpers --- */

static void put_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
}

static void put_u32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
}

static void put_u64_le(uint8_t *p, uint64_t v) {
    size_t i;
    for (i = 0u; i < 8u; i++) {
        p[i] = (uint8_t)((v >> (i * 8u)) & 0xffu);
    }
}

static uint16_t get_u16_le(const uint8_t *p) {
    return (uint16_t)(((uint16_t)p[0]) | ((uint16_t)p[1] << 8));
}

static uint32_t get_u32_le(const uint8_t *p) {
    return ((uint32_t)p[0]) |
           ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) |
           ((uint32_t)p[3] << 24);
}

static uint64_t get_u64_le(const uint8_t *p) {
    uint64_t v = 0u;
    size_t i;
    for (i = 0u; i < 8u; i++) {
        v |= ((uint64_t)p[i]) << (i * 8u);
    }
    return v;
}

void dm_ipc_encode_header(uint8_t out[DM_IPC_HEADER_LEN], uint16_t msg_type,
                          uint32_t flags, uint32_t payload_len, uint64_t seq) {
    out[0] = DM_IPC_MAGIC_0;
    out[1] = DM_IPC_MAGIC_1;
    out[2] = DM_IPC_MAGIC_2;
    out[3] = DM_IPC_MAGIC_3;
    put_u16_le(out + 4u, DM_IPC_VERSION);
    put_u16_le(out + 6u, msg_type);
    put_u32_le(out + 8u, flags);
    put_u32_le(out + 12u, payload_len);
    put_u64_le(out + 16u, seq);
}

int dm_ipc_decode_header(const uint8_t in[DM_IPC_HEADER_LEN], dm_ipc_header_t *hdr) {
    if (!in || !hdr) return -1;
    if (in[0] != DM_IPC_MAGIC_0 || in[1] != DM_IPC_MAGIC_1 ||
        in[2] != DM_IPC_MAGIC_2 || in[3] != DM_IPC_MAGIC_3) {
        return -1;
    }
    hdr->version = get_u16_le(in + 4u);
    hdr->msg_type = get_u16_le(in + 6u);
    hdr->flags = get_u32_le(in + 8u);
    hdr->payload_len = get_u32_le(in + 12u);
    hdr->seq = get_u64_le(in + 16u);
    if (hdr->version != DM_IPC_VERSION) return -1;
    if (hdr->payload_len > DM_IPC_MAX_PAYLOAD) return -1;
    return 0;
}

static int ipc_set_nonblock_cloexec(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) return -1;
    if (fcntl(fd, F_SETFL, flags | O_NONBLOCK) < 0) return -1;
    flags = fcntl(fd, F_GETFD, 0);
    if (flags >= 0) {
        (void)fcntl(fd, F_SETFD, flags | FD_CLOEXEC);
    }
    return 0;
}

static int ipc_hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static int ipc_hex_decode(const char *hex, uint8_t *out, size_t out_len) {
    size_t i;
    for (i = 0u; i < out_len; i++) {
        int hi = ipc_hex_val(hex[i * 2u]);
        int lo = ipc_hex_val(hex[i * 2u + 1u]);
        if (hi < 0 || lo < 0) return -1;
        out[i] = (uint8_t)((hi << 4) | lo);
    }
    return 0;
}

static int ipc_ensure_private_parent_dir(const char *file_path) {
    char dir[DM_IPC_PATH_CAP];
    const char *slash;
    struct stat st;
    size_t dlen;

    if (!file_path || !file_path[0]) return -1;
    slash = strrchr(file_path, '/');
    if (!slash) return 0;
    dlen = (size_t)(slash - file_path);
    if (dlen == 0u) return 0;
    if (dlen >= sizeof(dir)) return -1;
    memcpy(dir, file_path, dlen);
    dir[dlen] = '\0';

    if (mkdir(dir, 0700) != 0 && errno != EEXIST) {
        return -1;
    }
    if (lstat(dir, &st) != 0 || !S_ISDIR(st.st_mode)) {
        return -1;
    }
    if (st.st_uid != geteuid()) {
        return -1;
    }
    if ((st.st_mode & 0077) != 0) {
        return -1;
    }
    return 0;
}

static void ipc_copy_str(char *dst, size_t cap, const char *src) {
    size_t len;
    if (!dst || cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    len = strlen(src);
    if (len >= cap) len = cap - 1u;
    memcpy(dst, src, len);
    dst[len] = '\0';
}

/* --- IPC MAC derivation helpers --- */

static void ipc_compute_client_mac(const uint8_t ipc_key[DM_IPC_KEY_LEN],
                                   const uint8_t server_nonce[DM_IPC_NONCE_LEN],
                                   const uint8_t client_nonce[DM_IPC_NONCE_LEN],
                                   uint32_t role,
                                   int32_t client_pid,
                                   uint8_t out[DM_IPC_MAC_LEN]) {
    static const char tag[] = "dm-ipc-v1-client:";
    uint8_t msg[sizeof(tag) - 1u + DM_IPC_NONCE_LEN + DM_IPC_NONCE_LEN + 8u];
    size_t off = 0u;
    memcpy(msg + off, tag, sizeof(tag) - 1u);
    off += sizeof(tag) - 1u;
    memcpy(msg + off, server_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    memcpy(msg + off, client_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    put_u32_le(msg + off, role);
    off += 4u;
    put_u32_le(msg + off, (uint32_t)client_pid);
    off += 4u;
    dm_hmac_sha256(ipc_key, DM_IPC_KEY_LEN, msg, off, out);
    dm_secure_zero(msg, sizeof(msg));
}

static void ipc_compute_server_mac(const uint8_t ipc_key[DM_IPC_KEY_LEN],
                                   const uint8_t client_nonce[DM_IPC_NONCE_LEN],
                                   const uint8_t server_nonce[DM_IPC_NONCE_LEN],
                                   int32_t daemon_pid,
                                   uint8_t out[DM_IPC_MAC_LEN]) {
    static const char tag[] = "dm-ipc-v1-server:";
    uint8_t msg[sizeof(tag) - 1u + DM_IPC_NONCE_LEN + DM_IPC_NONCE_LEN + 4u];
    size_t off = 0u;
    memcpy(msg + off, tag, sizeof(tag) - 1u);
    off += sizeof(tag) - 1u;
    memcpy(msg + off, client_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    memcpy(msg + off, server_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    put_u32_le(msg + off, (uint32_t)daemon_pid);
    off += 4u;
    dm_hmac_sha256(ipc_key, DM_IPC_KEY_LEN, msg, off, out);
    dm_secure_zero(msg, sizeof(msg));
}

static void ipc_derive_session_key(const uint8_t ipc_key[DM_IPC_KEY_LEN],
                                   const uint8_t server_nonce[DM_IPC_NONCE_LEN],
                                   const uint8_t client_nonce[DM_IPC_NONCE_LEN],
                                   uint8_t out_key[DM_IPC_KEY_LEN]) {
    static const char tag[] = "dm-ipc-v1-sess:";
    uint8_t msg[sizeof(tag) - 1u + DM_IPC_NONCE_LEN + DM_IPC_NONCE_LEN];
    size_t off = 0u;
    memcpy(msg + off, tag, sizeof(tag) - 1u);
    off += sizeof(tag) - 1u;
    memcpy(msg + off, server_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    memcpy(msg + off, client_nonce, DM_IPC_NONCE_LEN);
    off += DM_IPC_NONCE_LEN;
    dm_hmac_sha256(ipc_key, DM_IPC_KEY_LEN, msg, off, out_key);
    dm_secure_zero(msg, sizeof(msg));
}

static void ipc_compute_frame_mac(const uint8_t session_key[DM_IPC_KEY_LEN],
                                  const uint8_t hdr[DM_IPC_HEADER_LEN],
                                  const uint8_t *payload,
                                  uint32_t payload_len,
                                  uint8_t out[DM_IPC_MAC_LEN]) {
    uint8_t stack_buf[2048];
    size_t total = DM_IPC_HEADER_LEN + (size_t)payload_len;
    uint8_t *buf = stack_buf;
    if (total > sizeof(stack_buf)) {
        buf = (uint8_t *)malloc(total);
        if (!buf) {
            memset(out, 0, DM_IPC_MAC_LEN);
            return;
        }
    }
    memcpy(buf, hdr, DM_IPC_HEADER_LEN);
    if (payload_len > 0u && payload) {
        memcpy(buf + DM_IPC_HEADER_LEN, payload, payload_len);
    }
    dm_hmac_sha256(session_key, DM_IPC_KEY_LEN, buf, total, out);
    if (buf != stack_buf) {
        dm_secure_zero(buf, total);
        free(buf);
    } else {
        dm_secure_zero(stack_buf, total);
    }
}

/* --- Key loading & creation (0600, O_NOFOLLOW, atomic rename) --- */

int dm_ipc_load_key(const char *key_path, uint8_t out_key[DM_IPC_KEY_LEN]) {
    struct stat st;
    int fd;
    char buf[128];
    ssize_t n;
    size_t len;

    if (!key_path || !key_path[0] || !out_key) return -1;
    fd = open(key_path, O_RDONLY | O_NOFOLLOW);
    if (fd < 0) return -1;
    if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) ||
        st.st_uid != geteuid() || (st.st_mode & 0077) != 0) {
        close(fd);
        return -1;
    }
    n = read(fd, buf, sizeof(buf) - 1u);
    close(fd);
    if (n < 64) {
        dm_secure_zero(buf, sizeof(buf));
        return -1;
    }
    buf[n] = '\0';
    len = (size_t)n;
    while (len > 0u && (buf[len - 1u] == '\n' || buf[len - 1u] == '\r' || buf[len - 1u] == ' ')) {
        buf[--len] = '\0';
    }
    if (len != 64u || ipc_hex_decode(buf, out_key, DM_IPC_KEY_LEN) != 0) {
        dm_secure_zero(buf, sizeof(buf));
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }
    dm_secure_zero(buf, sizeof(buf));
    return 0;
}

int dm_ipc_load_or_create_key(const char *key_path, uint8_t out_key[DM_IPC_KEY_LEN]) {
    char tmp_path[DM_IPC_PATH_CAP + 16u];
    char hex[DM_IPC_KEY_LEN * 2u + 2u];
    int fd;
    ssize_t w;

    if (!key_path || !key_path[0] || !out_key) return -1;
    if (dm_ipc_load_key(key_path, out_key) == 0) {
        return 0;
    }
    {
        struct stat st;
        if (lstat(key_path, &st) == 0) {
            /* File exists but failed validation (wrong owner, mode, symlink, or corrupt): fail closed */
            return -1;
        }
    }
    if (ipc_ensure_private_parent_dir(key_path) != 0) return -1;
    if (dm_csprng_bytes(out_key, DM_IPC_KEY_LEN) != 0) return -1;
    if (snprintf(tmp_path, sizeof(tmp_path), "%s.XXXXXX", key_path) >= (int)sizeof(tmp_path)) {
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }

    fd = mkstemp(tmp_path);
    if (fd < 0) {
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }
    if (fchmod(fd, 0600) != 0) {
        close(fd);
        (void)unlink(tmp_path);
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }
    dm_hex_encode(out_key, DM_IPC_KEY_LEN, hex);
    hex[64] = '\n';
    hex[65] = '\0';
    w = write(fd, hex, 65u);
    dm_secure_zero(hex, sizeof(hex));
    if (w != 65 || fsync(fd) != 0) {
        close(fd);
        (void)unlink(tmp_path);
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }
    close(fd);
    if (rename(tmp_path, key_path) != 0) {
        (void)unlink(tmp_path);
        dm_secure_zero(out_key, DM_IPC_KEY_LEN);
        return -1;
    }
    return 0;
}

/* --- Kernel peer verification (SO_PEERCRED + optional /proc/<pid>/exe allowlist) --- */

static int ipc_verify_peer_cred(const dm_ipc_server_t *srv, int fd,
                                int32_t *pid_out, uint32_t *uid_out, uint32_t *gid_out) {
#if defined(__linux__) && defined(SO_PEERCRED)
    struct ucred cred;
    socklen_t clen = sizeof(cred);
    memset(&cred, 0, sizeof(cred));
    if (getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &cred, &clen) != 0) {
        return -1;
    }
    if (cred.uid != geteuid() || cred.gid != getegid() || cred.pid <= 0) {
        return -1;
    }
    if (srv->cfg.allow_exe_prefix[0]) {
        char proc_path[64];
        char exe_buf[512];
        ssize_t elen;
        size_t plen = strlen(srv->cfg.allow_exe_prefix);
        static const char deleted_suffix[] = " (deleted)";
        size_t dlen = sizeof(deleted_suffix) - 1u;

        (void)snprintf(proc_path, sizeof(proc_path), "/proc/%ld/exe", (long)cred.pid);
        elen = readlink(proc_path, exe_buf, sizeof(exe_buf) - 1u);
        if (elen <= 0) return -1;
        exe_buf[elen] = '\0';
        if ((size_t)elen >= dlen &&
            strcmp(exe_buf + ((size_t)elen - dlen), deleted_suffix) == 0) {
            return -1;
        }
        if ((size_t)elen < plen || strncmp(exe_buf, srv->cfg.allow_exe_prefix, plen) != 0) {
            return -1;
        }
    }
    if (pid_out) *pid_out = (int32_t)cred.pid;
    if (uid_out) *uid_out = (uint32_t)cred.uid;
    if (gid_out) *gid_out = (uint32_t)cred.gid;
    return 0;
#elif defined(__APPLE__) && defined(LOCAL_PEERPID)
    pid_t peer_pid = 0;
    socklen_t plen = (socklen_t)sizeof(peer_pid);
    uid_t euid = (uid_t)-1;
    gid_t egid = (gid_t)-1;
    (void)srv;
    if (getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, &peer_pid, &plen) != 0 || peer_pid <= 0) {
        return -1;
    }
    if (getpeereid(fd, &euid, &egid) != 0) {
        return -1;
    }
    if (euid != geteuid() || egid != getegid()) {
        return -1;
    }
    if (pid_out) *pid_out = (int32_t)peer_pid;
    if (uid_out) *uid_out = (uint32_t)euid;
    if (gid_out) *gid_out = (uint32_t)egid;
    return 0;
#else
    (void)srv;
    (void)fd;
    if (pid_out) *pid_out = (int32_t)getpid();
    if (uid_out) *uid_out = (uint32_t)geteuid();
    if (gid_out) *gid_out = (uint32_t)getegid();
    return 0;
#endif
}

/* --- Low-level TX queue helper --- */

static int ipc_queue_bytes(dm_ipc_peer_t *peer, const uint8_t *data, size_t len) {
    if (!peer || !peer->tx_buf) return -1;
    /* Compact sent prefix first */
    if (peer->tx_sent > 0u) {
        size_t rem = peer->tx_len - peer->tx_sent;
        if (rem > 0u) {
            memmove(peer->tx_buf, peer->tx_buf + peer->tx_sent, rem);
        }
        peer->tx_len = rem;
        peer->tx_sent = 0u;
    }
    if (peer->tx_len + len > DM_IPC_MAX_FRAME) {
        return -1;
    }
    memcpy(peer->tx_buf + peer->tx_len, data, len);
    peer->tx_len += len;
    /* Try immediate non-blocking flush */
    while (peer->tx_sent < peer->tx_len) {
        ssize_t w = send(peer->fd, peer->tx_buf + peer->tx_sent,
                         peer->tx_len - peer->tx_sent, MSG_NOSIGNAL);
        if (w < 0) {
            if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) break;
            return -1;
        }
        if (w == 0) return -1;
        peer->tx_sent += (size_t)w;
    }
    if (peer->tx_sent >= peer->tx_len) {
        peer->tx_len = 0u;
        peer->tx_sent = 0u;
    }
    return 0;
}

static int ipc_send_handshake_frame(dm_ipc_peer_t *peer, uint16_t msg_type,
                                    uint32_t flags, const uint8_t *payload,
                                    uint32_t payload_len) {
    uint8_t hdr[DM_IPC_HEADER_LEN];
    dm_ipc_encode_header(hdr, msg_type, flags, payload_len, 0u);
    if (ipc_queue_bytes(peer, hdr, DM_IPC_HEADER_LEN) != 0) return -1;
    if (payload_len > 0u && payload) {
        if (ipc_queue_bytes(peer, payload, payload_len) != 0) return -1;
    }
    return 0;
}

int dm_ipc_server_send_frame(dm_ipc_peer_t *peer, uint16_t msg_type,
                             const uint8_t *payload, uint32_t payload_len) {
    uint8_t hdr[DM_IPC_HEADER_LEN];
    uint8_t mac[DM_IPC_MAC_LEN];
    uint64_t seq;
    if (!peer || peer->state != DM_IPC_PEER_AUTHED || peer->fd < 0) return -1;
    if (payload_len > DM_IPC_MAX_PAYLOAD) return -1;
    seq = peer->next_tx_seq;
    dm_ipc_encode_header(hdr, msg_type, DM_IPC_FLAG_AUTHED, payload_len, seq);
    ipc_compute_frame_mac(peer->session_key, hdr, payload, payload_len, mac);
    if (ipc_queue_bytes(peer, hdr, DM_IPC_HEADER_LEN) != 0) {
        dm_secure_zero(mac, sizeof(mac));
        return -1;
    }
    if (payload_len > 0u && payload) {
        if (ipc_queue_bytes(peer, payload, payload_len) != 0) {
            dm_secure_zero(mac, sizeof(mac));
            return -1;
        }
    }
    if (ipc_queue_bytes(peer, mac, DM_IPC_MAC_LEN) != 0) {
        dm_secure_zero(mac, sizeof(mac));
        return -1;
    }
    dm_secure_zero(mac, sizeof(mac));
    peer->next_tx_seq = seq + 1u;
    return 0;
}

/* --- Server lifecycle --- */

dm_ipc_server_t *dm_ipc_server_create(const dm_ipc_server_cfg_t *cfg) {
    dm_ipc_server_t *srv;
    size_t i;

    if (!cfg) return NULL;
    srv = (dm_ipc_server_t *)calloc(1u, sizeof(*srv));
    if (!srv) return NULL;
    srv->cfg = *cfg;
    srv->listen_fd = -1;
    for (i = 0u; i < DM_IPC_MAX_PEERS; i++) {
        srv->peers[i].fd = -1;
        srv->peers[i].rx_buf = (uint8_t *)malloc(DM_IPC_MAX_FRAME);
        srv->peers[i].tx_buf = (uint8_t *)malloc(DM_IPC_MAX_FRAME);
        if (!srv->peers[i].rx_buf || !srv->peers[i].tx_buf) {
            dm_ipc_server_destroy(srv);
            return NULL;
        }
    }
    if (cfg->key_path[0]) {
        if (dm_ipc_load_or_create_key(cfg->key_path, srv->ipc_key) != 0) {
            dm_ipc_server_destroy(srv);
            return NULL;
        }
    } else {
        if (dm_csprng_bytes(srv->ipc_key, DM_IPC_KEY_LEN) != 0) {
            dm_ipc_server_destroy(srv);
            return NULL;
        }
    }
    return srv;
}

int dm_ipc_server_bind(dm_ipc_server_t *srv) {
    struct sockaddr_un addr;
    struct stat st;
    mode_t old_umask;
    int fd;

    if (!srv || !srv->cfg.socket_path[0]) return -1;
    if (strlen(srv->cfg.socket_path) >= sizeof(addr.sun_path)) return -1;
    if (ipc_ensure_private_parent_dir(srv->cfg.socket_path) != 0) return -1;

    /* Only unlink stale path if lstat confirms it is a Unix socket */
    if (lstat(srv->cfg.socket_path, &st) == 0) {
        if (!S_ISSOCK(st.st_mode)) {
            return -1;
        }
        if (st.st_uid != geteuid()) {
            return -1;
        }
        if (unlink(srv->cfg.socket_path) != 0) {
            return -1;
        }
    }

    fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    (void)ipc_set_nonblock_cloexec(fd);

    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    ipc_copy_str(addr.sun_path, sizeof(addr.sun_path), srv->cfg.socket_path);

    old_umask = umask(0177);
    if (bind(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        umask(old_umask);
        close(fd);
        return -1;
    }
    umask(old_umask);

    if (chmod(srv->cfg.socket_path, 0600) != 0 || listen(fd, 8) != 0) {
        close(fd);
        (void)unlink(srv->cfg.socket_path);
        return -1;
    }
    srv->listen_fd = fd;
    srv->has_bound_sock = 1;
    return 0;
}

static int ipc_auth_locked(dm_ipc_server_t *srv, int64_t now) {
    if (srv->auth_locked_until > now) return 1;
    if (srv->auth_locked_until != 0 && srv->auth_locked_until <= now) {
        srv->auth_locked_until = 0;
        srv->auth_fails = 0u;
        srv->auth_window_start = now;
    }
    return 0;
}

static void ipc_record_auth_fail(dm_ipc_server_t *srv, int64_t now) {
    if ((now - srv->auth_window_start) > 300) {
        srv->auth_fails = 0u;
        srv->auth_window_start = now;
    }
    srv->auth_fails++;
    if (srv->auth_fails >= DM_IPC_AUTH_MAX_FAILS) {
        srv->auth_locked_until = now + DM_IPC_AUTH_LOCK_SEC;
    }
}

static int ipc_open_peer_slot(dm_ipc_server_t *srv, int fd, int is_inherited,
                              int32_t pid, uint32_t uid, uint32_t gid,
                              int64_t now) {
    size_t i;
    dm_ipc_peer_t *peer = NULL;
    uint8_t challenge[DM_IPC_NONCE_LEN + 4u];

    for (i = 0u; i < DM_IPC_MAX_PEERS; i++) {
        if (srv->peers[i].state == DM_IPC_PEER_FREE) {
            peer = &srv->peers[i];
            break;
        }
    }
    if (!peer) {
        close(fd);
        return -1;
    }
    if (dm_csprng_bytes(peer->server_nonce, DM_IPC_NONCE_LEN) != 0) {
        close(fd);
        return -1;
    }
    peer->fd = fd;
    peer->is_inherited = is_inherited;
    peer->state = DM_IPC_PEER_WAIT_AUTH;
    peer->role = 0u;
    peer->peer_pid = pid;
    peer->peer_uid = uid;
    peer->peer_gid = gid;
    peer->connected_at = now;
    peer->last_io_at = now;
    peer->next_rx_seq = 1u;
    peer->next_tx_seq = 1u;
    peer->rx_len = 0u;
    peer->tx_len = 0u;
    peer->tx_sent = 0u;
    dm_secure_zero(peer->client_nonce, sizeof(peer->client_nonce));
    dm_secure_zero(peer->session_key, sizeof(peer->session_key));

    memcpy(challenge, peer->server_nonce, DM_IPC_NONCE_LEN);
    put_u32_le(challenge + DM_IPC_NONCE_LEN, (uint32_t)getpid());
    if (ipc_send_handshake_frame(peer, DM_IPC_HELLO_CHALLENGE, 0u,
                                 challenge, (uint32_t)sizeof(challenge)) != 0) {
        dm_ipc_server_close_peer(srv, peer);
        return -1;
    }
    dm_secure_zero(challenge, sizeof(challenge));
    return 0;
}

int dm_ipc_server_attach_fd(dm_ipc_server_t *srv, int fd, uint32_t assumed_role) {
    int32_t pid = (int32_t)getpid();
    uint32_t uid = (uint32_t)geteuid();
    uint32_t gid = (uint32_t)getegid();
    int64_t now = (int64_t)time(NULL);
    (void)assumed_role;
    if (!srv || fd < 0) return -1;
    if (ipc_set_nonblock_cloexec(fd) != 0) return -1;
    (void)ipc_verify_peer_cred(srv, fd, &pid, &uid, &gid);
    return ipc_open_peer_slot(srv, fd, 1, pid, uid, gid, now);
}

void dm_ipc_server_close_peer(dm_ipc_server_t *srv, dm_ipc_peer_t *peer) {
    int was_authed;
    if (!peer || peer->state == DM_IPC_PEER_FREE) return;
    was_authed = (peer->state == DM_IPC_PEER_AUTHED);
    if (peer->fd >= 0) {
        close(peer->fd);
        peer->fd = -1;
    }
    peer->state = DM_IPC_PEER_FREE;
    if (peer->rx_buf && peer->rx_len > 0u) {
        dm_secure_zero(peer->rx_buf, peer->rx_len);
    }
    if (peer->tx_buf && peer->tx_len > 0u) {
        dm_secure_zero(peer->tx_buf, peer->tx_len);
    }
    dm_secure_zero(peer->server_nonce, sizeof(peer->server_nonce));
    dm_secure_zero(peer->client_nonce, sizeof(peer->client_nonce));
    dm_secure_zero(peer->session_key, sizeof(peer->session_key));
    peer->rx_len = 0u;
    peer->tx_len = 0u;
    peer->tx_sent = 0u;
    peer->role = 0u;
    peer->peer_pid = 0;
    if (was_authed && srv && srv->cfg.on_peer_change) {
        srv->cfg.on_peer_change(srv->cfg.user_ctx, peer, 0);
    }
}

static void ipc_accept_peer(dm_ipc_server_t *srv, int64_t now) {
    int cfd;
    int32_t pid = 0;
    uint32_t uid = 0u;
    uint32_t gid = 0u;

    cfd = accept(srv->listen_fd, NULL, NULL);
    if (cfd < 0) return;
    if (ipc_auth_locked(srv, now)) {
        close(cfd);
        return;
    }
    if (ipc_set_nonblock_cloexec(cfd) != 0) {
        close(cfd);
        return;
    }
    if (ipc_verify_peer_cred(srv, cfd, &pid, &uid, &gid) != 0) {
        ipc_record_auth_fail(srv, now);
        close(cfd);
        return;
    }
    (void)ipc_open_peer_slot(srv, cfd, 0, pid, uid, gid, now);
}

static int ipc_process_peer_frames(dm_ipc_server_t *srv, dm_ipc_peer_t *peer, int64_t now) {
    for (;;) {
        dm_ipc_header_t hdr;
        size_t mac_len;
        size_t frame_len;
        const uint8_t *payload;

        if (peer->rx_len < DM_IPC_HEADER_LEN) return 0;
        if (dm_ipc_decode_header(peer->rx_buf, &hdr) != 0) {
            return -1;
        }
        mac_len = (peer->state == DM_IPC_PEER_AUTHED) ? DM_IPC_MAC_LEN : 0u;
        frame_len = DM_IPC_HEADER_LEN + (size_t)hdr.payload_len + mac_len;
        if (peer->rx_len < frame_len) return 0;
        payload = peer->rx_buf + DM_IPC_HEADER_LEN;

        if (peer->state == DM_IPC_PEER_WAIT_AUTH) {
            uint32_t role;
            int32_t claimed_pid;
            uint8_t expected_mac[DM_IPC_MAC_LEN];
            uint8_t server_mac[DM_IPC_MAC_LEN];
            uint8_t ok_payload[DM_IPC_MAC_LEN + 2u + DM_IPC_CHAIN_ID_CAP];
            size_t clen;

            /* Only HELLO_AUTH with seq=0 is permitted prior to auth */
            if (hdr.msg_type != DM_IPC_HELLO_AUTH || hdr.seq != 0u ||
                hdr.payload_len != (DM_IPC_NONCE_LEN + 8u + DM_IPC_MAC_LEN)) {
                ipc_record_auth_fail(srv, now);
                return -1;
            }
            memcpy(peer->client_nonce, payload, DM_IPC_NONCE_LEN);
            role = get_u32_le(payload + DM_IPC_NONCE_LEN);
            claimed_pid = (int32_t)get_u32_le(payload + DM_IPC_NONCE_LEN + 4u);

            if (claimed_pid != peer->peer_pid ||
                (role != DM_IPC_ROLE_AG_BRIDGE && role != DM_IPC_ROLE_ADMIN && role != DM_IPC_ROLE_CLIENT)) {
                ipc_record_auth_fail(srv, now);
                return -1;
            }
            ipc_compute_client_mac(srv->ipc_key, peer->server_nonce, peer->client_nonce,
                                   role, peer->peer_pid, expected_mac);
            if (!dm_consttime_eq(expected_mac, payload + DM_IPC_NONCE_LEN + 8u, DM_IPC_MAC_LEN)) {
                dm_secure_zero(expected_mac, sizeof(expected_mac));
                ipc_record_auth_fail(srv, now);
                return -1;
            }
            dm_secure_zero(expected_mac, sizeof(expected_mac));

            ipc_derive_session_key(srv->ipc_key, peer->server_nonce, peer->client_nonce,
                                   peer->session_key);
            ipc_compute_server_mac(srv->ipc_key, peer->client_nonce, peer->server_nonce,
                                   (int32_t)getpid(), server_mac);
            clen = strlen(srv->cfg.chain_id);
            if (clen >= DM_IPC_CHAIN_ID_CAP) clen = DM_IPC_CHAIN_ID_CAP - 1u;
            memcpy(ok_payload, server_mac, DM_IPC_MAC_LEN);
            put_u16_le(ok_payload + DM_IPC_MAC_LEN, (uint16_t)clen);
            if (clen > 0u) {
                memcpy(ok_payload + DM_IPC_MAC_LEN + 2u, srv->cfg.chain_id, clen);
            }
            dm_secure_zero(server_mac, sizeof(server_mac));

            if (ipc_send_handshake_frame(peer, DM_IPC_HELLO_OK, DM_IPC_FLAG_AUTHED,
                                         ok_payload, (uint32_t)(DM_IPC_MAC_LEN + 2u + clen)) != 0) {
                return -1;
            }
            peer->state = DM_IPC_PEER_AUTHED;
            peer->role = role;
            peer->next_rx_seq = 1u;
            peer->next_tx_seq = 1u;
            srv->auth_fails = 0u;
            if (srv->cfg.on_peer_change) {
                srv->cfg.on_peer_change(srv->cfg.user_ctx, peer, 1);
            }
        } else {
            uint8_t expected_mac[DM_IPC_MAC_LEN];
            const uint8_t *got_mac = peer->rx_buf + DM_IPC_HEADER_LEN + hdr.payload_len;
            if ((hdr.flags & DM_IPC_FLAG_AUTHED) == 0u || hdr.seq != peer->next_rx_seq) {
                return -1;
            }
            ipc_compute_frame_mac(peer->session_key, peer->rx_buf, payload, hdr.payload_len, expected_mac);
            if (!dm_consttime_eq(expected_mac, got_mac, DM_IPC_MAC_LEN)) {
                dm_secure_zero(expected_mac, sizeof(expected_mac));
                return -1;
            }
            dm_secure_zero(expected_mac, sizeof(expected_mac));
            peer->next_rx_seq = hdr.seq + 1u;

            if (hdr.msg_type == DM_IPC_PING) {
                (void)dm_ipc_server_send_frame(peer, DM_IPC_PONG, payload, hdr.payload_len);
            } else if (srv->cfg.on_frame) {
                srv->cfg.on_frame(srv->cfg.user_ctx, peer, hdr.msg_type, payload, hdr.payload_len);
            }
        }

        /* Consume processed frame */
        {
            size_t rem = peer->rx_len - frame_len;
            if (rem > 0u) {
                memmove(peer->rx_buf, peer->rx_buf + frame_len, rem);
            }
            peer->rx_len = rem;
        }
    }
}

size_t dm_ipc_server_fill_pollfds(dm_ipc_server_t *srv, void *pfds_ptr,
                                  int *map_peer_idx, size_t max_fds) {
    struct pollfd *pfds = (struct pollfd *)pfds_ptr;
    size_t n = 0u;
    size_t i;

    if (!srv || !pfds || !map_peer_idx) return 0u;
    if (srv->listen_fd >= 0 && n < max_fds) {
        pfds[n].fd = srv->listen_fd;
        pfds[n].events = POLLIN;
        pfds[n].revents = 0;
        map_peer_idx[n] = -1; /* listen socket */
        n++;
    }
    for (i = 0u; i < DM_IPC_MAX_PEERS && n < max_fds; i++) {
        dm_ipc_peer_t *p = &srv->peers[i];
        if (p->state == DM_IPC_PEER_FREE || p->fd < 0) continue;
        pfds[n].fd = p->fd;
        pfds[n].events = (short)(POLLIN | (p->tx_len > p->tx_sent ? POLLOUT : 0));
        pfds[n].revents = 0;
        map_peer_idx[n] = (int)i;
        n++;
    }
    return n;
}

void dm_ipc_server_handle_poll(dm_ipc_server_t *srv, const void *pfds_ptr,
                               const int *map_peer_idx, size_t count) {
    const struct pollfd *pfds = (const struct pollfd *)pfds_ptr;
    int64_t now = (int64_t)time(NULL);
    size_t i;

    if (!srv || !pfds || !map_peer_idx) return;
    for (i = 0u; i < count; i++) {
        short rev = pfds[i].revents;
        if (!rev) continue;
        if (map_peer_idx[i] == -1) {
            if (rev & POLLIN) ipc_accept_peer(srv, now);
            continue;
        }
        {
            dm_ipc_peer_t *peer = &srv->peers[map_peer_idx[i]];
            if (peer->state == DM_IPC_PEER_FREE) continue;
            if (rev & (POLLERR | POLLNVAL)) {
                dm_ipc_server_close_peer(srv, peer);
                continue;
            }
            if (rev & POLLOUT) {
                while (peer->tx_sent < peer->tx_len) {
                    ssize_t w = send(peer->fd, peer->tx_buf + peer->tx_sent,
                                     peer->tx_len - peer->tx_sent, MSG_NOSIGNAL);
                    if (w < 0) {
                        if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) break;
                        dm_ipc_server_close_peer(srv, peer);
                        peer = NULL;
                        break;
                    }
                    if (w == 0) {
                        dm_ipc_server_close_peer(srv, peer);
                        peer = NULL;
                        break;
                    }
                    peer->tx_sent += (size_t)w;
                }
                if (!peer) continue;
                if (peer->tx_sent >= peer->tx_len) {
                    peer->tx_len = 0u;
                    peer->tx_sent = 0u;
                }
            }
            if (rev & (POLLIN | POLLHUP)) {
                size_t avail = DM_IPC_MAX_FRAME - peer->rx_len;
                ssize_t r;
                if (avail == 0u) {
                    dm_ipc_server_close_peer(srv, peer);
                    continue;
                }
                r = recv(peer->fd, peer->rx_buf + peer->rx_len, avail, 0);
                if (r < 0) {
                    if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                        dm_ipc_server_close_peer(srv, peer);
                    }
                    continue;
                }
                if (r == 0) {
                    dm_ipc_server_close_peer(srv, peer);
                    continue;
                }
                peer->rx_len += (size_t)r;
                peer->last_io_at = now;
                if (ipc_process_peer_frames(srv, peer, now) != 0) {
                    dm_ipc_server_close_peer(srv, peer);
                }
            }
        }
    }
}

void dm_ipc_server_tick(dm_ipc_server_t *srv, int64_t now_sec) {
    size_t i;
    if (!srv) return;
    for (i = 0u; i < DM_IPC_MAX_PEERS; i++) {
        dm_ipc_peer_t *p = &srv->peers[i];
        if (p->state == DM_IPC_PEER_WAIT_AUTH &&
            (now_sec - p->connected_at) > DM_IPC_AUTH_TIMEOUT_SEC) {
            ipc_record_auth_fail(srv, now_sec);
            dm_ipc_server_close_peer(srv, p);
        }
    }
}

dm_ipc_peer_t *dm_ipc_server_find_bridge(dm_ipc_server_t *srv) {
    size_t i;
    if (!srv) return NULL;
    for (i = 0u; i < DM_IPC_MAX_PEERS; i++) {
        if (srv->peers[i].state == DM_IPC_PEER_AUTHED &&
            srv->peers[i].role == DM_IPC_ROLE_AG_BRIDGE) {
            return &srv->peers[i];
        }
    }
    return NULL;
}

void dm_ipc_server_destroy(dm_ipc_server_t *srv) {
    size_t i;
    if (!srv) return;
    for (i = 0u; i < DM_IPC_MAX_PEERS; i++) {
        if (srv->peers[i].state != DM_IPC_PEER_FREE) {
            dm_ipc_server_close_peer(srv, &srv->peers[i]);
        }
        if (srv->peers[i].rx_buf) {
            dm_secure_zero(srv->peers[i].rx_buf, DM_IPC_MAX_FRAME);
            free(srv->peers[i].rx_buf);
            srv->peers[i].rx_buf = NULL;
        }
        if (srv->peers[i].tx_buf) {
            dm_secure_zero(srv->peers[i].tx_buf, DM_IPC_MAX_FRAME);
            free(srv->peers[i].tx_buf);
            srv->peers[i].tx_buf = NULL;
        }
    }
    if (srv->listen_fd >= 0) {
        close(srv->listen_fd);
        srv->listen_fd = -1;
    }
    if (srv->has_bound_sock && srv->cfg.socket_path[0]) {
        struct stat st;
        if (lstat(srv->cfg.socket_path, &st) == 0 && S_ISSOCK(st.st_mode)) {
            (void)unlink(srv->cfg.socket_path);
        }
    }
    dm_secure_zero(srv->ipc_key, sizeof(srv->ipc_key));
    free(srv);
}

/* --- Reusable C11 IPC client --- */

static int ipc_client_write_all(int fd, const uint8_t *buf, size_t len, int timeout_ms) {
    size_t sent = 0u;
    while (sent < len) {
        struct pollfd pfd;
        ssize_t w;
        pfd.fd = fd;
        pfd.events = POLLOUT;
        pfd.revents = 0;
        if (poll(&pfd, 1, timeout_ms) <= 0) return -1;
        w = send(fd, buf + sent, len - sent, MSG_NOSIGNAL);
        if (w < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            return -1;
        }
        if (w == 0) return -1;
        sent += (size_t)w;
    }
    return 0;
}

static int ipc_client_read_all(int fd, uint8_t *buf, size_t len, int timeout_ms) {
    size_t got = 0u;
    while (got < len) {
        struct pollfd pfd;
        ssize_t r;
        pfd.fd = fd;
        pfd.events = POLLIN;
        pfd.revents = 0;
        if (poll(&pfd, 1, timeout_ms) <= 0) return -1;
        r = recv(fd, buf + got, len - got, 0);
        if (r < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            return -1;
        }
        if (r == 0) return -1;
        got += (size_t)r;
    }
    return 0;
}

int dm_ipc_client_connect_unix(dm_ipc_client_t *c, const char *socket_path) {
    struct sockaddr_un addr;
    int fd;
    if (!c || !socket_path || !socket_path[0]) return -1;
    if (strlen(socket_path) >= sizeof(addr.sun_path)) return -1;
    memset(c, 0, sizeof(*c));
    c->fd = -1;

    fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return -1;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    ipc_copy_str(addr.sun_path, sizeof(addr.sun_path), socket_path);
    if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        close(fd);
        return -1;
    }
    c->fd = fd;
    c->next_rx_seq = 1u;
    c->next_tx_seq = 1u;
    return 0;
}

int dm_ipc_client_attach_fd(dm_ipc_client_t *c, int fd) {
    if (!c || fd < 0) return -1;
    memset(c, 0, sizeof(*c));
    c->fd = fd;
    c->next_rx_seq = 1u;
    c->next_tx_seq = 1u;
    return 0;
}

int dm_ipc_client_send_raw(dm_ipc_client_t *c, const uint8_t *bytes, size_t len, int timeout_ms) {
    if (!c || c->fd < 0 || !bytes) return -1;
    return ipc_client_write_all(c->fd, bytes, len, timeout_ms);
}

int dm_ipc_client_handshake(dm_ipc_client_t *c, const uint8_t ipc_key[DM_IPC_KEY_LEN],
                            uint32_t role, int timeout_ms) {
    uint8_t hdr[DM_IPC_HEADER_LEN];
    dm_ipc_header_t h;
    uint8_t chal[DM_IPC_NONCE_LEN + 4u];
    uint8_t server_nonce[DM_IPC_NONCE_LEN];
    uint8_t client_nonce[DM_IPC_NONCE_LEN];
    uint8_t client_mac[DM_IPC_MAC_LEN];
    uint8_t auth_payload[DM_IPC_NONCE_LEN + 8u + DM_IPC_MAC_LEN];
    uint8_t ok_buf[DM_IPC_MAC_LEN + 2u + DM_IPC_CHAIN_ID_CAP];
    uint8_t expected_server_mac[DM_IPC_MAC_LEN];
    uint16_t chain_len;

    if (!c || c->fd < 0 || !ipc_key) return -1;

    /* 1. Receive HELLO_CHALLENGE */
    if (ipc_client_read_all(c->fd, hdr, DM_IPC_HEADER_LEN, timeout_ms) != 0) return -1;
    if (dm_ipc_decode_header(hdr, &h) != 0 || h.msg_type != DM_IPC_HELLO_CHALLENGE ||
        h.seq != 0u || h.payload_len != sizeof(chal)) {
        return -1;
    }
    if (ipc_client_read_all(c->fd, chal, sizeof(chal), timeout_ms) != 0) return -1;
    memcpy(server_nonce, chal, DM_IPC_NONCE_LEN);
    c->daemon_pid = (int32_t)get_u32_le(chal + DM_IPC_NONCE_LEN);

    /* 2. Send HELLO_AUTH */
    if (dm_csprng_bytes(client_nonce, DM_IPC_NONCE_LEN) != 0) return -1;
    ipc_compute_client_mac(ipc_key, server_nonce, client_nonce, role, (int32_t)getpid(), client_mac);
    memcpy(auth_payload, client_nonce, DM_IPC_NONCE_LEN);
    put_u32_le(auth_payload + DM_IPC_NONCE_LEN, role);
    put_u32_le(auth_payload + DM_IPC_NONCE_LEN + 4u, (uint32_t)getpid());
    memcpy(auth_payload + DM_IPC_NONCE_LEN + 8u, client_mac, DM_IPC_MAC_LEN);
    dm_ipc_encode_header(hdr, DM_IPC_HELLO_AUTH, 0u, (uint32_t)sizeof(auth_payload), 0u);
    if (ipc_client_write_all(c->fd, hdr, DM_IPC_HEADER_LEN, timeout_ms) != 0 ||
        ipc_client_write_all(c->fd, auth_payload, sizeof(auth_payload), timeout_ms) != 0) {
        dm_secure_zero(auth_payload, sizeof(auth_payload));
        return -1;
    }
    dm_secure_zero(auth_payload, sizeof(auth_payload));

    /* 3. Receive HELLO_OK and verify server_mac */
    if (ipc_client_read_all(c->fd, hdr, DM_IPC_HEADER_LEN, timeout_ms) != 0) return -1;
    if (dm_ipc_decode_header(hdr, &h) != 0 || h.msg_type != DM_IPC_HELLO_OK ||
        h.seq != 0u || (h.flags & DM_IPC_FLAG_AUTHED) == 0u ||
        h.payload_len < DM_IPC_MAC_LEN + 2u || h.payload_len > sizeof(ok_buf)) {
        return -1;
    }
    if (ipc_client_read_all(c->fd, ok_buf, h.payload_len, timeout_ms) != 0) return -1;
    ipc_compute_server_mac(ipc_key, client_nonce, server_nonce, c->daemon_pid, expected_server_mac);
    if (!dm_consttime_eq(expected_server_mac, ok_buf, DM_IPC_MAC_LEN)) {
        dm_secure_zero(expected_server_mac, sizeof(expected_server_mac));
        return -1;
    }
    dm_secure_zero(expected_server_mac, sizeof(expected_server_mac));

    chain_len = get_u16_le(ok_buf + DM_IPC_MAC_LEN);
    if ((uint32_t)(DM_IPC_MAC_LEN + 2u + chain_len) != h.payload_len ||
        chain_len >= sizeof(c->chain_id)) {
        return -1;
    }
    if (chain_len > 0u) {
        memcpy(c->chain_id, ok_buf + DM_IPC_MAC_LEN + 2u, chain_len);
    }
    c->chain_id[chain_len] = '\0';

    ipc_derive_session_key(ipc_key, server_nonce, client_nonce, c->session_key);
    dm_secure_zero(server_nonce, sizeof(server_nonce));
    dm_secure_zero(client_nonce, sizeof(client_nonce));
    c->role = role;
    c->authed = 1;
    c->next_rx_seq = 1u;
    c->next_tx_seq = 1u;
    return 0;
}

int dm_ipc_client_send_frame(dm_ipc_client_t *c, uint16_t msg_type,
                             const uint8_t *payload, uint32_t payload_len,
                             int timeout_ms) {
    uint8_t hdr[DM_IPC_HEADER_LEN];
    uint8_t mac[DM_IPC_MAC_LEN];
    uint64_t seq;
    if (!c || c->fd < 0 || !c->authed || payload_len > DM_IPC_MAX_PAYLOAD) return -1;
    seq = c->next_tx_seq;
    dm_ipc_encode_header(hdr, msg_type, DM_IPC_FLAG_AUTHED, payload_len, seq);
    ipc_compute_frame_mac(c->session_key, hdr, payload, payload_len, mac);
    if (ipc_client_write_all(c->fd, hdr, DM_IPC_HEADER_LEN, timeout_ms) != 0) return -1;
    if (payload_len > 0u && payload &&
        ipc_client_write_all(c->fd, payload, payload_len, timeout_ms) != 0) {
        return -1;
    }
    if (ipc_client_write_all(c->fd, mac, DM_IPC_MAC_LEN, timeout_ms) != 0) return -1;
    dm_secure_zero(mac, sizeof(mac));
    c->next_tx_seq = seq + 1u;
    return 0;
}

int dm_ipc_client_recv_frame(dm_ipc_client_t *c, uint16_t *msg_type_out,
                             uint8_t *payload_out, uint32_t payload_cap,
                             uint32_t *payload_len_out, int timeout_ms) {
    uint8_t hdr[DM_IPC_HEADER_LEN];
    uint8_t mac[DM_IPC_MAC_LEN];
    uint8_t expected[DM_IPC_MAC_LEN];
    dm_ipc_header_t h;
    if (!c || c->fd < 0 || !c->authed) return -1;
    if (ipc_client_read_all(c->fd, hdr, DM_IPC_HEADER_LEN, timeout_ms) != 0) return -1;
    if (dm_ipc_decode_header(hdr, &h) != 0) return -1;
    if ((h.flags & DM_IPC_FLAG_AUTHED) == 0u || h.seq != c->next_rx_seq) return -1;
    if (h.payload_len > payload_cap) return -1;
    if (h.payload_len > 0u && payload_out &&
        ipc_client_read_all(c->fd, payload_out, h.payload_len, timeout_ms) != 0) {
        return -1;
    }
    if (ipc_client_read_all(c->fd, mac, DM_IPC_MAC_LEN, timeout_ms) != 0) return -1;
    ipc_compute_frame_mac(c->session_key, hdr, payload_out, h.payload_len, expected);
    if (!dm_consttime_eq(expected, mac, DM_IPC_MAC_LEN)) {
        dm_secure_zero(expected, sizeof(expected));
        return -1;
    }
    dm_secure_zero(expected, sizeof(expected));
    c->next_rx_seq = h.seq + 1u;
    if (msg_type_out) *msg_type_out = h.msg_type;
    if (payload_len_out) *payload_len_out = h.payload_len;
    return 0;
}

void dm_ipc_client_close(dm_ipc_client_t *c) {
    if (!c) return;
    if (c->fd >= 0) {
        close(c->fd);
        c->fd = -1;
    }
    dm_secure_zero(c->session_key, sizeof(c->session_key));
    c->authed = 0;
}
