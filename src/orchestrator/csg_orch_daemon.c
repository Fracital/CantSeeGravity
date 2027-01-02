#define _XOPEN_SOURCE 700
#define _POSIX_C_SOURCE 200809L
#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif

/*
 * Standalone CantSeeGravity C11 Orchestrator + holyWisp MCP + Remote/Browser
 * HTTP Daemon.
 *
 * Pure ISO C11, zero heap allocations on hot path, zero idle timers, zero
 * upstream Antigravity runtime dependencies, zero npm/Node.
 *
 * Security:
 *   - Rejects ?token= query parameters with 401 Unauthorized.
 *   - Constant-time control token verification on browser_viewer sessions
 *     (max_sessions=4, ttl_ms=30000 per browserViewerHandler.js:48-50).
 *   - Never logs cookies, tokens, or secrets.
 *   - Spawns /home/dev/.local/bin/holywisp-mcp directly over stdio pipes.
 *
 * Endpoints:
 *   GET  /health                       -> 200 JSON (server, tools, calls, ok)
 *   GET  /api/remote/info              -> 200 JSON (authority: ssh-remote+devbox, label: SSH: devbox)
 *   GET  /api/projects                 -> 200 JSON real workspace dirs under /home/dev/src/
 *   GET  /api/conversations            -> 200 JSON real conversation dirs under ~/.gemini/antigravity/brain/
 *   GET  /api/skills                   -> 200 JSON real skills parsed from builtin + plugin SKILL.md
 *   GET  /api/swarms                   -> 200 JSON active swarm/subagent summary
 *   GET  /api/browser/status           -> 200 JSON browser_viewer actuator status (max_sessions=4, ttl_ms=30000)
 *   POST /api/browser/session          -> 200 JSON open/lease browser_viewer session + constant-time token
 *   POST /api/browser/navigate         -> 200 JSON navigate session URL (http/https only)
 *   POST /api/browser/input            -> 200 JSON dispatch mouse/key input to session
 *   GET  /api/browser/frame            -> 200 JSON latest screencast/CDP frame metadata for session
 *   GET  /api/mcp/holywisp/tools       -> 200 JSON list of live holyWisp MCP tools
 *   POST /api/mcp/holywisp/call        -> 200 JSON live MCP tool result
 *   GET  /api/js2wasm/status           -> 200 JSON js2wasm LRU chat host status
 *   POST /api/js2wasm/switch           -> 200 JSON switch active js2wasm chat slot
 *   POST /api/js2wasm/dispatch         -> 200 JSON dispatch DOM event to active js2wasm chat
 *   POST /api/js2wasm/batch            -> 200 JSON execute up to 8 sequential actions on active chat
 *   POST /api/js2wasm/evict            -> 200 JSON evict idle js2wasm chat slots
 *   POST /exa.language_server_pb.LanguageServerService/<Method> -> ConnectRPC protobuf3
 */

#include "app/csg_ag_attach.h"
#ifdef CSG_HAVE_ASM
#include "asm/csg_asm.h"
#endif
#include "core/csg_hook_bus.h"
#include "core/csg_hook_plugins.h"
#include "firejail/csg_firejail.h"
#include "firejail/csg_sandbox_backend.h"
#include "net/csg_http_client.h"
#include "net/csg_tls_h2_dialer.h"
#include "orchestrator/csg_json_validate.h"
#include "orchestrator/csg_orch_accounts_wire.h"
#include "orchestrator/csg_orch_adapter_bridge.h"
#include "orchestrator/csg_orch_connectrpc.h"
#include "orchestrator/csg_orch_ls_batch1.h"
#include "orchestrator/csg_orch_mcp.h"
#include "providers/csg_cred_store.h"
#include "providers/csg_provider.h"
#include "providers/csg_request_builder.h"
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
#include "web/csg_js2wasm_chat_host.h"
#endif

#include <arpa/inet.h>
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <signal.h>
#include <sqlite3.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#define CSG_BV_MAX_SESSIONS   4u
#define CSG_BV_SESSION_TTL_MS 30000ULL

static volatile sig_atomic_t g_stop = 0;

static void on_sig(int sig) {
	(void)sig;
	g_stop = 1;
}

static uint64_t now_epoch_ms(void) {
	struct timespec ts;
	clock_gettime(CLOCK_REALTIME, &ts);
	return (uint64_t)ts.tv_sec * 1000ULL + (uint64_t)(ts.tv_nsec / 1000000L);
}

static bool ct_str_eq(const char *a, const char *b) {
	if (!a || !b) return false;
	size_t la = strlen(a);
	size_t lb = strlen(b);
	if (la != lb || la == 0u) return false;
#ifdef CSG_HAVE_ASM
	return csg_asm_ct_eq((const uint8_t *)a, (const uint8_t *)b, la) != 0;
#else
	uint8_t diff = 0u;
	for (size_t i = 0u; i < la; i++) {
		diff |= (uint8_t)(a[i] ^ b[i]);
	}
	return diff == 0u;
#endif
}

static bool gen_hex_token_checked(char *out, size_t nbytes) {
#ifndef CSG_HAVE_ASM
	static const char hex[] = "0123456789abcdef";
#endif
	uint8_t raw[32];
	if (!out || nbytes == 0u || nbytes > sizeof(raw)) {
		if (out) out[0] = '\0';
		return false;
	}
	int fd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
	if (fd < 0) {
		out[0] = '\0';
		return false;
	}
	size_t got = 0u;
	while (got < nbytes) {
		ssize_t r = read(fd, raw + got, nbytes - got);
		if (r < 0) {
			if (errno == EINTR) continue;
			close(fd);
			memset(raw, 0, sizeof(raw));
			out[0] = '\0';
			return false;
		}
		if (r == 0) {
			close(fd);
			memset(raw, 0, sizeof(raw));
			out[0] = '\0';
			return false;
		}
		got += (size_t)r;
	}
	close(fd);
#ifdef CSG_HAVE_ASM
	csg_asm_hex_encode(out, raw, nbytes);
#else
	for (size_t i = 0u; i < nbytes; i++) {
		out[i * 2u] = hex[(raw[i] >> 4) & 0x0Fu];
		out[i * 2u + 1u] = hex[raw[i] & 0x0Fu];
	}
#endif
	out[nbytes * 2u] = '\0';
	memset(raw, 0, sizeof(raw));
	return true;
}

static void gen_hex_token(char *out, size_t nbytes) {
	if (!gen_hex_token_checked(out, nbytes)) {
		fprintf(stderr, "csg_orch_daemon: fatal: /dev/urandom read failed\n");
		abort();
	}
}

static bool send_all(int fd, const uint8_t *buf, size_t len) {
	size_t off = 0u;
	while (off < len) {
		ssize_t w = send(fd, buf + off, len - off, MSG_NOSIGNAL);
		if (w < 0) {
			if (errno == EINTR) continue;
			return false;
		}
		off += (size_t)w;
	}
	return true;
}

static bool send_all_pair(
	int fd,
	const uint8_t *a,
	size_t alen,
	const uint8_t *b,
	size_t blen
) {
	if (!b || blen == 0u) return send_all(fd, a, alen);
	size_t off_a = 0u;
	size_t off_b = 0u;
	while (off_a < alen || off_b < blen) {
		struct iovec iov[2];
		size_t iovcnt = 0u;
		if (off_a < alen) {
			iov[iovcnt].iov_base = (void *)(a + off_a);
			iov[iovcnt].iov_len = alen - off_a;
			iovcnt++;
		}
		if (off_b < blen) {
			iov[iovcnt].iov_base = (void *)(b + off_b);
			iov[iovcnt].iov_len = blen - off_b;
			iovcnt++;
		}
		struct msghdr msg;
		memset(&msg, 0, sizeof(msg));
		msg.msg_iov = iov;
		msg.msg_iovlen = iovcnt;
		ssize_t w = sendmsg(fd, &msg, MSG_NOSIGNAL);
		if (w < 0) {
			if (errno == EINTR) continue;
			return false;
		}
		size_t rem = (size_t)w;
		if (off_a < alen) {
			size_t left_a = alen - off_a;
			if (rem < left_a) {
				off_a += rem;
				continue;
			}
			off_a = alen;
			rem -= left_a;
		}
		off_b += rem;
	}
	return true;
}

static _Thread_local char g_cors_origin[128] = "https://cantseegravity.int.eli.gift";
static _Thread_local char g_req_content_type[128] = "";
static _Thread_local int g_worker_id = -1;

#ifndef CSG_POOL_WORKERS
#define CSG_POOL_WORKERS 32
#endif

typedef struct csg_worker_state {
	bool keep_alive;
	sqlite3 *ro_db;
	char ro_db_path[1024];
	sqlite3_stmt *stmt_list_convs;
	sqlite3_stmt *stmt_get_conv;
} csg_worker_state_t;

static csg_worker_state_t *g_worker_states[CSG_POOL_WORKERS];

static csg_worker_state_t *worker_state_current(bool create_if_missing) {
	int wid = g_worker_id;
	if (wid < 0 || wid >= CSG_POOL_WORKERS) return NULL;
	csg_worker_state_t *ws = g_worker_states[wid];
	if (!ws && create_if_missing) {
		ws = (csg_worker_state_t *)calloc(1u, sizeof(*ws));
		g_worker_states[wid] = ws;
	}
	return ws;
}

static bool worker_get_keep_alive(void) {
	csg_worker_state_t *ws = worker_state_current(false);
	return ws ? ws->keep_alive : false;
}

static void worker_set_keep_alive(bool ka) {
	csg_worker_state_t *ws = worker_state_current(ka);
	if (ws) ws->keep_alive = ka;
}

static const char *worker_conn_header(void) {
	return worker_get_keep_alive()
		? "Connection: keep-alive\r\nKeep-Alive: timeout=2, max=64\r\n"
		: "Connection: close\r\n";
}

static void worker_state_close_db(csg_worker_state_t *ws) {
	if (!ws) return;
	if (ws->stmt_list_convs) {
		sqlite3_finalize(ws->stmt_list_convs);
		ws->stmt_list_convs = NULL;
	}
	if (ws->stmt_get_conv) {
		sqlite3_finalize(ws->stmt_get_conv);
		ws->stmt_get_conv = NULL;
	}
	if (ws->ro_db) {
		sqlite3_close(ws->ro_db);
		ws->ro_db = NULL;
	}
	ws->ro_db_path[0] = '\0';
}

static void worker_state_cleanup(int wid) {
	if (wid < 0 || wid >= CSG_POOL_WORKERS) return;
	csg_worker_state_t *ws = g_worker_states[wid];
	if (!ws) return;
	g_worker_states[wid] = NULL;
	worker_state_close_db(ws);
	free(ws);
}

static sqlite3 *worker_acquire_ro_db(const char *db_path, bool *out_owned) {
	if (out_owned) *out_owned = false;
	if (!db_path || db_path[0] == '\0') return NULL;
	csg_worker_state_t *ws = worker_state_current(true);
	if (ws) {
		if (ws->ro_db && strcmp(ws->ro_db_path, db_path) != 0) {
			worker_state_close_db(ws);
		}
		if (!ws->ro_db) {
			if (sqlite3_open_v2(db_path, &ws->ro_db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !ws->ro_db) {
				worker_state_close_db(ws);
				return NULL;
			}
			sqlite3_busy_timeout(ws->ro_db, 3000);
			(void)sqlite3_exec(ws->ro_db, "PRAGMA busy_timeout=3000;", NULL, NULL, NULL);
			snprintf(ws->ro_db_path, sizeof(ws->ro_db_path), "%s", db_path);
		}
		return ws->ro_db;
	}
	sqlite3 *db = NULL;
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !db) {
		if (db) sqlite3_close(db);
		return NULL;
	}
	sqlite3_busy_timeout(db, 3000);
	(void)sqlite3_exec(db, "PRAGMA busy_timeout=3000;", NULL, NULL, NULL);
	if (out_owned) *out_owned = true;
	return db;
}

static void worker_release_ro_db(sqlite3 *db, bool owned) {
	if (owned && db) {
		sqlite3_close(db);
	}
}

static bool csg_conv_db_path(char *out, size_t cap);

static sqlite3 *csg_get_ro_summaries_db(bool *out_owned) {
	char db_path[1024];
	if (!csg_conv_db_path(db_path, sizeof(db_path))) {
		if (out_owned) *out_owned = false;
		return NULL;
	}
	return worker_acquire_ro_db(db_path, out_owned);
}

static bool http_strcasestr_token(const char *hay, const char *needle) {
	if (!hay || !needle || needle[0] == '\0') return false;
#ifdef CSG_HAVE_ASM
	return csg_asm_strcasestr_ascii((const uint8_t *)hay, strlen(hay),
	                                (const uint8_t *)needle, strlen(needle)) != NULL;
#else
	size_t nlen = strlen(needle);
	for (const char *p = hay; *p != '\0'; p++) {
		size_t i = 0u;
		while (i < nlen && p[i] != '\0' &&
		       tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
			i++;
		}
		if (i == nlen) return true;
	}
	return false;
#endif
}

static bool extract_http_header_len(const char *req_buf, size_t req_len, const char *hdr_name, char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	out[0] = '\0';
	if (!req_buf || !hdr_name || hdr_name[0] == '\0') return false;
	size_t nlen = strlen(hdr_name);
#ifdef CSG_HAVE_ASM
	size_t pos = 0u;
	while (pos < req_len) {
		size_t rel = csg_asm_find_crlf((const uint8_t *)(req_buf + pos), req_len - pos);
		size_t line_len = (rel == SIZE_MAX) ? (req_len - pos) : rel;
		const char *line = req_buf + pos;
		/* Stop at the blank line separating headers from body. */
		if (line_len == 0u) break;
		const char *nl = (const char *)memchr(line, '\n', line_len);
		size_t adv = (rel == SIZE_MAX) ? line_len : (rel + 2u);
		if (nl) {
			line_len = (size_t)(nl - line);
			adv = line_len + 1u;
		}
		if (line_len > nlen && strncasecmp(line, hdr_name, nlen) == 0 && line[nlen] == ':') {
			const char *v = line + nlen + 1u;
			const char *line_end = line + line_len;
			while (v < line_end && (*v == ' ' || *v == '\t')) v++;
			size_t w = 0u;
			while (v < line_end && w + 1u < cap) {
				out[w++] = *v++;
			}
			while (w > 0u && (out[w - 1u] == ' ' || out[w - 1u] == '\t')) w--;
			out[w] = '\0';
			return true;
		}
		if (adv == 0u) break;
		pos += adv;
	}
	return false;
#else
	const char *p = req_buf;
	const char *end = req_buf + req_len;
	while (p < end && *p) {
		if ((size_t)(end - p) >= 4u && p[0] == '\r' && p[1] == '\n' && p[2] == '\r' && p[3] == '\n') break;
		if ((p == req_buf || p[-1] == '\n') &&
		    (size_t)(end - p) > nlen &&
		    strncasecmp(p, hdr_name, nlen) == 0 && p[nlen] == ':') {
			p += nlen + 1u;
			while (p < end && (*p == ' ' || *p == '\t')) p++;
			size_t w = 0u;
			while (p < end && *p && *p != '\r' && *p != '\n' && w + 1u < cap) {
				out[w++] = *p++;
			}
			while (w > 0u && (out[w - 1u] == ' ' || out[w - 1u] == '\t')) w--;
			out[w] = '\0';
			return true;
		}
		p++;
	}
	return false;
#endif
}

static bool extract_http_header(const char *req_buf, const char *hdr_name, char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	out[0] = '\0';
	if (!req_buf || !hdr_name || hdr_name[0] == '\0') return false;
	return extract_http_header_len(req_buf, strlen(req_buf), hdr_name, out, cap);
}

static bool http_req_wants_keep_alive(const char *req_buf, const char *hdr_end) {
	if (!req_buf || !hdr_end || hdr_end <= req_buf) return false;
	const char *line_end = strstr(req_buf, "\r\n");
	if (!line_end || line_end > hdr_end) return false;
	bool is_http_11 = false;
	bool is_http_10 = false;
	if (line_end - req_buf >= 8) {
		if (strncmp(line_end - 8, "HTTP/1.1", 8) == 0) is_http_11 = true;
		else if (strncmp(line_end - 8, "HTTP/1.0", 8) == 0) is_http_10 = true;
	}
	char conn_hdr[128] = "";
	bool has_conn = extract_http_header(req_buf, "Connection", conn_hdr, sizeof(conn_hdr));
	if (has_conn && http_strcasestr_token(conn_hdr, "close")) return false;
	if (is_http_11) return true;
	if (is_http_10 && has_conn && http_strcasestr_token(conn_hdr, "keep-alive")) return true;
	return false;
}

static bool is_digits_port(const char *s) {
	if (!s || s[0] == '\0') return false;
	size_t len = 0u;
	for (const char *p = s; *p; p++) {
		if (!isdigit((unsigned char)*p)) return false;
		len++;
		if (len > 5u) return false;
	}
	return true;
}

static bool is_allowed_host(const char *host) {
	if (!host || host[0] == '\0') return false;
	if (host[0] == '[') {
		const char *rb = strchr(host, ']');
		if (!rb) return false;
		if (rb[1] != '\0' && (rb[1] != ':' || !is_digits_port(rb + 2))) return false;
		size_t ilen = (size_t)(rb - host - 1);
		return ilen == 3u && strncmp(host + 1, "::1", 3u) == 0;
	}
	const char *colon = strchr(host, ':');
	char name[128];
	size_t nlen = colon ? (size_t)(colon - host) : strlen(host);
	if (nlen == 0u || nlen >= sizeof(name)) return false;
	memcpy(name, host, nlen);
	name[nlen] = '\0';
	if (colon && !is_digits_port(colon + 1)) return false;
	return strcasecmp(name, "cantseegravity.env.int.eli.gift") == 0 ||
	       strcasecmp(name, "cantseegravity.int.eli.gift") == 0 ||
	       strcasecmp(name, "kali.best") == 0 ||
	       strcasecmp(name, "www.kali.best") == 0 ||
	       strcmp(name, "172.16.5.217") == 0 ||
	       strcmp(name, "127.0.0.1") == 0 ||
	       strcasecmp(name, "localhost") == 0;
}

static uint16_t g_listen_port = 0u;
static char g_orch_api_token[160] = "";
static bool g_orch_api_token_loaded = false;

static void init_orch_api_token(void) {
	if (g_orch_api_token_loaded) return;
	g_orch_api_token_loaded = true;
	const char *env_tok = getenv("CSG_ORCH_API_TOKEN");
	if (!env_tok || env_tok[0] == '\0') env_tok = getenv("CSG_DAEMON_TOKEN");
	if (env_tok && env_tok[0] != '\0') {
		snprintf(g_orch_api_token, sizeof(g_orch_api_token), "%s", env_tok);
	}
}

/* --- Owner Auth Gate (FIPS 180-4 SHA-256 + RFC 2104 HMAC-SHA256) --- */
#define CSG_OWNER_SESSION_TTL_SEC 2592000LL
#define CSG_OWNER_SESSION_SKEW_SEC 300LL
#define CSG_OWNER_RL_SLOTS 256u
#define CSG_OWNER_RL_MAX_FAILS 5u
#define CSG_OWNER_RL_LOCKOUT_MS 60000ULL

static bool extract_json_str(const char *json, const char *key, char *out, size_t cap);
static bool extract_json_bool(const char *json, const char *key, bool *out_val);
static bool extract_json_int(const char *json, const char *key, int *out_val);
static size_t json_escape_into(const char *src, char *dst, size_t cap);
static bool extract_query_param(const char *query, const char *key, char *out, size_t cap);

static bool ct_bytes_eq(const uint8_t *a, const uint8_t *b, size_t len) {
	if (!a || !b || len == 0u) return false;
#ifdef CSG_HAVE_ASM
	return csg_asm_ct_eq(a, b, len) != 0;
#else
	uint8_t diff = 0u;
	for (size_t i = 0u; i < len; i++) {
		diff |= (uint8_t)(a[i] ^ b[i]);
	}
	return diff == 0u;
#endif
}

static void csg_hex_encode_lower(const uint8_t *in, size_t len, char *out) {
#ifdef CSG_HAVE_ASM
	csg_asm_hex_encode(out, in, len);
#else
	static const char k_hex[] = "0123456789abcdef";
	for (size_t i = 0u; i < len; i++) {
		out[i * 2u] = k_hex[(in[i] >> 4) & 0x0Fu];
		out[i * 2u + 1u] = k_hex[in[i] & 0x0Fu];
	}
#endif
	out[len * 2u] = '\0';
}

#ifndef CSG_HAVE_ASM
static const uint32_t csg_sha256_k[64] = {
	0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u,
	0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
	0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u,
	0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
	0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu,
	0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
	0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u,
	0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
	0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u,
	0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
	0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u,
	0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
	0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u,
	0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
	0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u,
	0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
};
#endif

typedef struct csg_sha256_ctx {
	uint32_t h[8];
	uint64_t total_len;
	uint8_t buf[64];
	size_t buf_len;
} csg_sha256_ctx_t;

#ifndef CSG_HAVE_ASM
static uint32_t csg_rotr32(uint32_t x, uint32_t n) {
	return (x >> n) | (x << (32u - n));
}
#endif

static void csg_sha256_compress(uint32_t h[8], const uint8_t blk[64]) {
#ifdef CSG_HAVE_ASM
	csg_asm_sha256_block(h, blk, 1u);
#else
	uint32_t w[64];
	for (size_t i = 0u; i < 16u; i++) {
		w[i] = ((uint32_t)blk[i * 4u] << 24) |
		       ((uint32_t)blk[i * 4u + 1u] << 16) |
		       ((uint32_t)blk[i * 4u + 2u] << 8) |
		       ((uint32_t)blk[i * 4u + 3u]);
	}
	for (size_t i = 16u; i < 64u; i++) {
		uint32_t s0 = csg_rotr32(w[i - 15u], 7u) ^ csg_rotr32(w[i - 15u], 18u) ^ (w[i - 15u] >> 3u);
		uint32_t s1 = csg_rotr32(w[i - 2u], 17u) ^ csg_rotr32(w[i - 2u], 19u) ^ (w[i - 2u] >> 10u);
		w[i] = w[i - 16u] + s0 + w[i - 7u] + s1;
	}
	uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
	uint32_t e = h[4], f = h[5], g = h[6], hh = h[7];
	for (size_t i = 0u; i < 64u; i++) {
		uint32_t S1 = csg_rotr32(e, 6u) ^ csg_rotr32(e, 11u) ^ csg_rotr32(e, 25u);
		uint32_t ch = (e & f) ^ ((~e) & g);
		uint32_t t1 = hh + S1 + ch + csg_sha256_k[i] + w[i];
		uint32_t S0 = csg_rotr32(a, 2u) ^ csg_rotr32(a, 13u) ^ csg_rotr32(a, 22u);
		uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
		uint32_t t2 = S0 + maj;
		hh = g; g = f; f = e; e = d + t1;
		d = c; c = b; b = a; a = t1 + t2;
	}
	h[0] += a; h[1] += b; h[2] += c; h[3] += d;
	h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
#endif
}

static void csg_sha256_init(csg_sha256_ctx_t *ctx) {
	ctx->h[0] = 0x6a09e667u; ctx->h[1] = 0xbb67ae85u;
	ctx->h[2] = 0x3c6ef372u; ctx->h[3] = 0xa54ff53au;
	ctx->h[4] = 0x510e527fu; ctx->h[5] = 0x9b05688cu;
	ctx->h[6] = 0x1f83d9abu; ctx->h[7] = 0x5be0cd19u;
	ctx->total_len = 0u;
	ctx->buf_len = 0u;
}

static void csg_sha256_update(csg_sha256_ctx_t *ctx, const uint8_t *data, size_t len) {
	ctx->total_len += (uint64_t)len;
#ifdef CSG_HAVE_ASM
	if (ctx->buf_len > 0u && len > 0u) {
		size_t take = 64u - ctx->buf_len;
		if (take > len) take = len;
		memcpy(ctx->buf + ctx->buf_len, data, take);
		ctx->buf_len += take;
		data += take;
		len -= take;
		if (ctx->buf_len == 64u) {
			csg_asm_sha256_block(ctx->h, ctx->buf, 1u);
			ctx->buf_len = 0u;
		}
	}
	if (len >= 64u) {
		size_t nblocks = len / 64u;
		csg_asm_sha256_block(ctx->h, data, nblocks);
		size_t consumed = nblocks * 64u;
		data += consumed;
		len -= consumed;
	}
	if (len > 0u) {
		memcpy(ctx->buf + ctx->buf_len, data, len);
		ctx->buf_len += len;
	}
#else
	while (len > 0u) {
		size_t take = 64u - ctx->buf_len;
		if (take > len) take = len;
		memcpy(ctx->buf + ctx->buf_len, data, take);
		ctx->buf_len += take;
		data += take;
		len -= take;
		if (ctx->buf_len == 64u) {
			csg_sha256_compress(ctx->h, ctx->buf);
			ctx->buf_len = 0u;
		}
	}
#endif
}

static void csg_sha256_final(csg_sha256_ctx_t *ctx, uint8_t out[32]) {
	uint64_t bits = ctx->total_len * 8u;
	ctx->buf[ctx->buf_len++] = 0x80u;
	if (ctx->buf_len > 56u) {
		while (ctx->buf_len < 64u) ctx->buf[ctx->buf_len++] = 0u;
		csg_sha256_compress(ctx->h, ctx->buf);
		ctx->buf_len = 0u;
	}
	while (ctx->buf_len < 56u) ctx->buf[ctx->buf_len++] = 0u;
	for (size_t i = 0u; i < 8u; i++) {
		ctx->buf[56u + i] = (uint8_t)(bits >> (56u - i * 8u));
	}
	csg_sha256_compress(ctx->h, ctx->buf);
	for (size_t i = 0u; i < 8u; i++) {
		out[i * 4u]      = (uint8_t)(ctx->h[i] >> 24);
		out[i * 4u + 1u] = (uint8_t)(ctx->h[i] >> 16);
		out[i * 4u + 2u] = (uint8_t)(ctx->h[i] >> 8);
		out[i * 4u + 3u] = (uint8_t)(ctx->h[i]);
	}
	csg_secure_zero(ctx, sizeof(*ctx));
}

static void csg_sha256(const uint8_t *data, size_t len, uint8_t out[32]) {
	csg_sha256_ctx_t ctx;
	csg_sha256_init(&ctx);
	if (len > 0u) csg_sha256_update(&ctx, data, len);
	csg_sha256_final(&ctx, out);
}

static void csg_hmac_sha256(
	const uint8_t *key, size_t key_len,
	const uint8_t *data, size_t data_len,
	uint8_t out[32]
) {
	uint8_t k_pad[64];
	uint8_t ipad[64];
	uint8_t opad[64];
	uint8_t inner[32];
	csg_sha256_ctx_t ctx;
	memset(k_pad, 0, sizeof(k_pad));
	if (key_len > 64u) {
		csg_sha256(key, key_len, k_pad);
	} else if (key_len > 0u) {
		memcpy(k_pad, key, key_len);
	}
	for (size_t i = 0u; i < 64u; i++) {
		ipad[i] = (uint8_t)(k_pad[i] ^ 0x36u);
		opad[i] = (uint8_t)(k_pad[i] ^ 0x5cu);
	}
	csg_sha256_init(&ctx);
	csg_sha256_update(&ctx, ipad, 64u);
	if (data_len > 0u) csg_sha256_update(&ctx, data, data_len);
	csg_sha256_final(&ctx, inner);
	csg_sha256_init(&ctx);
	csg_sha256_update(&ctx, opad, 64u);
	csg_sha256_update(&ctx, inner, 32u);
	csg_sha256_final(&ctx, out);
	csg_secure_zero(k_pad, sizeof(k_pad));
	csg_secure_zero(ipad, sizeof(ipad));
	csg_secure_zero(opad, sizeof(opad));
	csg_secure_zero(inner, sizeof(inner));
}

static char g_owner_auth_secret[256] = "";
static uint8_t g_owner_session_key[32];
static uint8_t g_owner_secret_sha256[32];
static bool g_owner_auth_loaded = false;

static void init_owner_auth(void) {
	if (g_owner_auth_loaded) return;
	g_owner_auth_loaded = true;
	csg_secure_zero(g_owner_auth_secret, sizeof(g_owner_auth_secret));
	csg_secure_zero(g_owner_session_key, sizeof(g_owner_session_key));
	csg_secure_zero(g_owner_secret_sha256, sizeof(g_owner_secret_sha256));
	const char *env_sec = getenv("CSG_OWNER_AUTH_SECRET");
	if (env_sec && env_sec[0] != '\0') {
		size_t slen = strlen(env_sec);
		if (slen >= sizeof(g_owner_auth_secret)) {
			slen = sizeof(g_owner_auth_secret) - 1u;
		}
		memcpy(g_owner_auth_secret, env_sec, slen);
		g_owner_auth_secret[slen] = '\0';
		csg_sha256((const uint8_t *)g_owner_auth_secret, slen, g_owner_secret_sha256);
		static const char k_pfx[] = "csg-owner-session-v1:";
		csg_sha256_ctx_t ctx;
		csg_sha256_init(&ctx);
		csg_sha256_update(&ctx, (const uint8_t *)k_pfx, sizeof(k_pfx) - 1u);
		csg_sha256_update(&ctx, (const uint8_t *)g_owner_auth_secret, slen);
		csg_sha256_final(&ctx, g_owner_session_key);
	}
}

static bool owner_secret_matches(const char *cand) {
	if (g_owner_auth_secret[0] == '\0' || !cand || cand[0] == '\0') return false;
	uint8_t h[32];
	csg_sha256((const uint8_t *)cand, strlen(cand), h);
	bool ok = ct_bytes_eq(h, g_owner_secret_sha256, sizeof(h));
	csg_secure_zero(h, sizeof(h));
	return ok;
}

static bool extract_cookie_value(const char *req_buf, const char *name, char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	out[0] = '\0';
	if (!req_buf || !name || name[0] == '\0') return false;
	size_t nlen = strlen(name);
	const char *p = req_buf;
	while (*p) {
		if (p[0] == '\r' && p[1] == '\n' && p[2] == '\r' && p[3] == '\n') break;
		if ((p == req_buf || p[-1] == '\n') &&
		    strncasecmp(p, "Cookie:", 7u) == 0) {
			const char *cur = p + 7u;
			while (*cur && *cur != '\r' && *cur != '\n') {
				while (*cur == ' ' || *cur == '\t' || *cur == ';') cur++;
				if (*cur == '\0' || *cur == '\r' || *cur == '\n') break;
				const char *semi = cur;
				while (*semi && *semi != ';' && *semi != '\r' && *semi != '\n') semi++;
				if ((size_t)(semi - cur) > nlen &&
				    strncmp(cur, name, nlen) == 0 && cur[nlen] == '=') {
					const char *val = cur + nlen + 1u;
					const char *vend = semi;
					while (vend > val && (vend[-1] == ' ' || vend[-1] == '\t')) vend--;
					size_t vlen = (size_t)(vend - val);
					if (vlen + 1u > cap) return false;
					memcpy(out, val, vlen);
					out[vlen] = '\0';
					return true;
				}
				cur = (*semi == ';') ? semi + 1 : semi;
			}
		}
		p++;
	}
	return false;
}

static bool sync_device_id_valid(const char *s, size_t len);
static bool sync_device_is_active(const char *device_id);

static bool sign_owner_session_token_for_device(
	int64_t ts,
	const char *device_id,
	char *out,
	size_t cap
) {
	if (!out || cap < 96u || g_owner_auth_secret[0] == '\0') return false;
	char ts_str[32];
	int tn = snprintf(ts_str, sizeof(ts_str), "%lld", (long long)ts);
	if (tn <= 0 || (size_t)tn >= sizeof(ts_str)) return false;
	char payload[128];
	int plen = 0;
	if (device_id && device_id[0] != '\0') {
		size_t dlen = strlen(device_id);
		if (!sync_device_id_valid(device_id, dlen)) return false;
		plen = snprintf(payload, sizeof(payload), "%s.%s", ts_str, device_id);
	} else {
		plen = snprintf(payload, sizeof(payload), "%s", ts_str);
	}
	if (plen <= 0 || (size_t)plen >= sizeof(payload)) return false;
	uint8_t mac[32];
	char hex[65];
	csg_hmac_sha256(g_owner_session_key, sizeof(g_owner_session_key),
	                (const uint8_t *)payload, (size_t)plen, mac);
	csg_hex_encode_lower(mac, sizeof(mac), hex);
	csg_secure_zero(mac, sizeof(mac));
	int on = snprintf(out, cap, "%s.%s", payload, hex);
	return on > 0 && (size_t)on < cap;
}

static bool sign_owner_session_token(int64_t ts, char *out, size_t cap) {
	return sign_owner_session_token_for_device(ts, NULL, out, cap);
}

static bool verify_owner_session_token_dev(
	const char *val,
	char *dev_id_out,
	size_t dev_id_cap
) {
	if (dev_id_out && dev_id_cap > 0u) dev_id_out[0] = '\0';
	if (!val || g_owner_auth_secret[0] == '\0') return false;
	const char *dot1 = strchr(val, '.');
	const char *dot2 = strrchr(val, '.');
	if (!dot1 || !dot2 || dot1 == val) return false;
	size_t ts_len = (size_t)(dot1 - val);
	if (ts_len == 0u || ts_len > 20u) return false;
	for (size_t i = 0u; i < ts_len; i++) {
		if (!isdigit((unsigned char)val[i])) return false;
	}
	const char *sig = dot2 + 1;
	if (strlen(sig) != 64u) return false;
	for (size_t i = 0u; i < 64u; i++) {
		unsigned char c = (unsigned char)sig[i];
		if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
	}
	char ts_str[24];
	memcpy(ts_str, val, ts_len);
	ts_str[ts_len] = '\0';
	errno = 0;
	long long ts_ll = strtoll(ts_str, NULL, 10);
	if (errno != 0) return false;
	int64_t ts = (int64_t)ts_ll;
	int64_t now = (int64_t)time(NULL);
	if (ts < now - CSG_OWNER_SESSION_TTL_SEC || ts > now + CSG_OWNER_SESSION_SKEW_SEC) {
		return false;
	}
	bool has_dev = (dot1 != dot2);
	char dev_id[65] = "";
	if (has_dev) {
		const char *dev_ptr = dot1 + 1;
		size_t dev_len = (size_t)(dot2 - dev_ptr);
		if (!sync_device_id_valid(dev_ptr, dev_len)) return false;
		memcpy(dev_id, dev_ptr, dev_len);
		dev_id[dev_len] = '\0';
	}
	size_t payload_len = (size_t)(dot2 - val);
	uint8_t mac[32];
	char expected_hex[65];
	csg_hmac_sha256(g_owner_session_key, sizeof(g_owner_session_key),
	                (const uint8_t *)val, payload_len, mac);
	csg_hex_encode_lower(mac, sizeof(mac), expected_hex);
	csg_secure_zero(mac, sizeof(mac));
	if (!ct_bytes_eq((const uint8_t *)sig, (const uint8_t *)expected_hex, 64u)) {
		return false;
	}
	if (has_dev) {
		if (!sync_device_is_active(dev_id)) return false;
		if (dev_id_out && dev_id_cap > 0u) {
			size_t dlen = strlen(dev_id);
			if (dlen + 1u > dev_id_cap) return false;
			memcpy(dev_id_out, dev_id, dlen + 1u);
		}
	}
	return true;
}

static bool verify_owner_session_token(const char *val) __attribute__((unused));
static bool verify_owner_session_token(const char *val) {
	return verify_owner_session_token_dev(val, NULL, 0u);
}

static bool host_is_loopback_name(const char *host) {
	if (!host || host[0] == '\0') return false;
	if (strncmp(host, "[::1]", 5u) == 0) {
		return host[5] == '\0' || host[5] == ':';
	}
	if (strncmp(host, "127.0.0.1", 9u) == 0) {
		return host[9] == '\0' || host[9] == ':';
	}
	if (strncasecmp(host, "localhost", 9u) == 0) {
		return host[9] == '\0' || host[9] == ':';
	}
	return false;
}

static bool is_direct_loopback_peer(int cfd, const char *req_buf) {
	if (cfd < 0 || !req_buf) return false;
	struct sockaddr_storage ss;
	socklen_t sslen = (socklen_t)sizeof(ss);
	memset(&ss, 0, sizeof(ss));
	if (getpeername(cfd, (struct sockaddr *)&ss, &sslen) != 0) return false;
	bool peer_lo = false;
	if (ss.ss_family == AF_INET) {
		const struct sockaddr_in *a4 = (const struct sockaddr_in *)&ss;
		peer_lo = (ntohl(a4->sin_addr.s_addr) == INADDR_LOOPBACK);
	} else if (ss.ss_family == AF_INET6) {
		const struct sockaddr_in6 *a6 = (const struct sockaddr_in6 *)&ss;
		if (IN6_IS_ADDR_LOOPBACK(&a6->sin6_addr)) {
			peer_lo = true;
		} else if (IN6_IS_ADDR_V4MAPPED(&a6->sin6_addr)) {
			const uint8_t *b = a6->sin6_addr.s6_addr;
			peer_lo = (b[12] == 127u && b[13] == 0u && b[14] == 0u && b[15] == 1u);
		}
	}
	if (!peer_lo) return false;
	char hdr[256];
	if (extract_http_header(req_buf, "X-Forwarded-For", hdr, sizeof(hdr))) return false;
	if (extract_http_header(req_buf, "X-Real-IP", hdr, sizeof(hdr))) return false;
	if (!extract_http_header(req_buf, "Host", hdr, sizeof(hdr))) return false;
	return host_is_loopback_name(hdr);
}

static bool has_valid_owner_bearer(const char *req_buf) {
	if (g_owner_auth_secret[0] == '\0' || !req_buf) return false;
	char auth_hdr[512] = "";
	if (!extract_http_header(req_buf, "Authorization", auth_hdr, sizeof(auth_hdr))) return false;
	if (strncasecmp(auth_hdr, "Bearer ", 7u) != 0) return false;
	const char *tok = auth_hdr + 7u;
	while (*tok == ' ' || *tok == '\t') tok++;
	return owner_secret_matches(tok);
}

static bool is_owner_authenticated_external_dev(
	const char *req_buf,
	char *dev_id_out,
	size_t dev_id_cap
) {
	if (dev_id_out && dev_id_cap > 0u) dev_id_out[0] = '\0';
	if (g_owner_auth_secret[0] == '\0' || !req_buf) return false;
	char cookie_val[256] = "";
	if (extract_cookie_value(req_buf, "__Host-csg_session", cookie_val, sizeof(cookie_val)) &&
	    verify_owner_session_token_dev(cookie_val, dev_id_out, dev_id_cap)) {
		return true;
	}
	if (dev_id_out && dev_id_cap > 0u) dev_id_out[0] = '\0';
	return has_valid_owner_bearer(req_buf);
}

static bool is_owner_authenticated_external(const char *req_buf) __attribute__((unused));
static bool is_owner_authenticated_external(const char *req_buf) {
	return is_owner_authenticated_external_dev(req_buf, NULL, 0u);
}

static bool is_owner_authenticated(int cfd, const char *req_buf) __attribute__((unused));
static bool is_owner_authenticated(int cfd, const char *req_buf) {
	if (is_direct_loopback_peer(cfd, req_buf)) return true;
	return is_owner_authenticated_external(req_buf);
}

typedef struct csg_owner_rl_entry {
	char ip[64];
	uint32_t fails;
	uint64_t lockout_until_ms;
	uint64_t last_seen_ms;
} csg_owner_rl_entry_t;

static pthread_mutex_t g_owner_rl_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_owner_rl_entry_t g_owner_rl[CSG_OWNER_RL_SLOTS];

static bool is_trusted_proxy_peer(const char *peer_ip) {
	if (!peer_ip || peer_ip[0] == '\0') return false;
	if (strcmp(peer_ip, "127.0.0.1") == 0 ||
	    strcmp(peer_ip, "::1") == 0 ||
	    strcmp(peer_ip, "::ffff:127.0.0.1") == 0) {
		return true;
	}
	/* divide/edge bridge subnet (172.16.5.0/24). */
	if (strncmp(peer_ip, "172.16.5.", 9u) == 0 ||
	    strncmp(peer_ip, "::ffff:172.16.5.", 16u) == 0) {
		return true;
	}
	return false;
}

static void extract_client_ip(int cfd, const char *req_buf, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	char peer_ip[INET6_ADDRSTRLEN] = "";
	struct sockaddr_storage ss;
	socklen_t sslen = (socklen_t)sizeof(ss);
	if (cfd >= 0 && getpeername(cfd, (struct sockaddr *)&ss, &sslen) == 0) {
		if (ss.ss_family == AF_INET) {
			inet_ntop(AF_INET, &((const struct sockaddr_in *)&ss)->sin_addr, peer_ip, (socklen_t)sizeof(peer_ip));
		} else if (ss.ss_family == AF_INET6) {
			inet_ntop(AF_INET6, &((const struct sockaddr_in6 *)&ss)->sin6_addr, peer_ip, (socklen_t)sizeof(peer_ip));
		}
	}
	/* Trust forwarding headers only when the direct socket peer is loopback or the divide/edge bridge. */
	if (is_trusted_proxy_peer(peer_ip)) {
		char hdr[160] = "";
		if (extract_http_header(req_buf, "X-Real-IP", hdr, sizeof(hdr)) && hdr[0] != '\0') {
			snprintf(out, cap, "%s", hdr);
			return;
		}
		if (extract_http_header(req_buf, "X-Forwarded-For", hdr, sizeof(hdr)) && hdr[0] != '\0') {
			const char *p = hdr;
			while (*p == ' ' || *p == '\t') p++;
			const char *comma = strchr(p, ',');
			size_t n = comma ? (size_t)(comma - p) : strlen(p);
			while (n > 0u && (p[n - 1u] == ' ' || p[n - 1u] == '\t')) n--;
			if (n >= cap) n = cap - 1u;
			memcpy(out, p, n);
			out[n] = '\0';
			if (out[0] != '\0') return;
		}
	}
	if (peer_ip[0] != '\0') {
		snprintf(out, cap, "%s", peer_ip);
		return;
	}
	snprintf(out, cap, "unknown");
}

static bool owner_rl_is_locked(const char *ip) {
	uint64_t now_ms = now_epoch_ms();
	bool locked = false;
	pthread_mutex_lock(&g_owner_rl_mu);
	for (size_t i = 0u; i < CSG_OWNER_RL_SLOTS; i++) {
		if (g_owner_rl[i].ip[0] != '\0' && strcmp(g_owner_rl[i].ip, ip) == 0) {
			if (g_owner_rl[i].lockout_until_ms > now_ms) {
				locked = true;
			} else if (g_owner_rl[i].lockout_until_ms != 0u) {
				g_owner_rl[i].lockout_until_ms = 0u;
				g_owner_rl[i].fails = 0u;
			}
			g_owner_rl[i].last_seen_ms = now_ms;
			break;
		}
	}
	pthread_mutex_unlock(&g_owner_rl_mu);
	return locked;
}

static void owner_rl_record_fail(const char *ip) {
	uint64_t now_ms = now_epoch_ms();
	pthread_mutex_lock(&g_owner_rl_mu);
	size_t target = 0u;
	bool found = false;
	uint64_t oldest = UINT64_MAX;
	for (size_t i = 0u; i < CSG_OWNER_RL_SLOTS; i++) {
		if (g_owner_rl[i].ip[0] != '\0' && strcmp(g_owner_rl[i].ip, ip) == 0) {
			target = i;
			found = true;
			break;
		}
		if (g_owner_rl[i].ip[0] == '\0') {
			target = i;
			oldest = 0u;
		} else if (oldest > 0u && g_owner_rl[i].last_seen_ms < oldest) {
			oldest = g_owner_rl[i].last_seen_ms;
			target = i;
		}
	}
	if (!found) {
		snprintf(g_owner_rl[target].ip, sizeof(g_owner_rl[target].ip), "%s", ip);
		g_owner_rl[target].fails = 0u;
		g_owner_rl[target].lockout_until_ms = 0u;
	}
	g_owner_rl[target].last_seen_ms = now_ms;
	if (g_owner_rl[target].fails < CSG_OWNER_RL_MAX_FAILS) {
		g_owner_rl[target].fails++;
	}
	if (g_owner_rl[target].fails >= CSG_OWNER_RL_MAX_FAILS) {
		g_owner_rl[target].lockout_until_ms = now_ms + CSG_OWNER_RL_LOCKOUT_MS;
	}
	pthread_mutex_unlock(&g_owner_rl_mu);
}

static void owner_rl_reset(const char *ip) {
	pthread_mutex_lock(&g_owner_rl_mu);
	for (size_t i = 0u; i < CSG_OWNER_RL_SLOTS; i++) {
		if (g_owner_rl[i].ip[0] != '\0' && strcmp(g_owner_rl[i].ip, ip) == 0) {
			g_owner_rl[i].fails = 0u;
			g_owner_rl[i].lockout_until_ms = 0u;
			break;
		}
	}
	pthread_mutex_unlock(&g_owner_rl_mu);
}

static void send_owner_resp(
	int fd,
	int code,
	const char *status_text,
	const char *content_type,
	const char *extra_hdrs,
	const uint8_t *body,
	size_t body_len,
	bool is_head
) {
	char hdr[1536];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 %d %s\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %zu\r\n"
		"Cache-Control: no-store, private\r\n"
		"Pragma: no-cache\r\n"
		"Vary: Cookie, Authorization, Origin\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"%s"
		"Connection: close\r\n"
		"\r\n",
		code, status_text, content_type, body_len, extra_hdrs ? extra_hdrs : ""
	);
	if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
		if (is_head) {
			(void)send_all(fd, (const uint8_t *)hdr, (size_t)hlen);
		} else {
			(void)send_all_pair(fd, (const uint8_t *)hdr, (size_t)hlen, body, body_len);
		}
	}
}

static void send_owner_json(
	int fd,
	int code,
	const char *status_text,
	const char *extra_hdrs,
	const char *json
) {
	send_owner_resp(fd, code, status_text, "application/json; charset=utf-8",
	                extra_hdrs, (const uint8_t *)json, strlen(json), false);
}

static void send_owner_no_content(int fd) {
	static const char k_resp[] =
		"HTTP/1.1 204 No Content\r\n"
		"Cache-Control: no-store, private\r\n"
		"Pragma: no-cache\r\n"
		"Vary: Cookie, Authorization, Origin\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"Connection: close\r\n"
		"\r\n";
	(void)send_all(fd, (const uint8_t *)k_resp, sizeof(k_resp) - 1u);
}

static bool read_req_body_bounded(
	int cfd,
	const char *small_req,
	ssize_t n_read,
	const char *hdr_end,
	size_t expected_body,
	char *out,
	size_t cap,
	size_t *out_len
) {
	if (!out || cap == 0u) return false;
	out[0] = '\0';
	if (out_len) *out_len = 0u;
	if (!hdr_end || expected_body == 0u) return true;
	if (expected_body >= cap) return false;
	const char *body_start = hdr_end + 4;
	size_t hdr_bytes = (size_t)(body_start - small_req);
	size_t have = ((size_t)n_read > hdr_bytes) ? ((size_t)n_read - hdr_bytes) : 0u;
	if (have > expected_body) have = expected_body;
	if (have > 0u) memcpy(out, body_start, have);
	while (have < expected_body) {
		ssize_t r = recv(cfd, out + have, expected_body - have, 0);
		if (r <= 0) break;
		have += (size_t)r;
	}
	out[have] = '\0';
	if (out_len) *out_len = have;
	return true;
}

static void handle_owner_login(
	int cfd,
	bool is_direct_lo,
	const char *small_req,
	ssize_t n_read,
	const char *hdr_end,
	size_t expected_body
) {
	char ip[64] = "";
	extract_client_ip(cfd, small_req, ip, sizeof(ip));
	if (owner_rl_is_locked(ip)) {
		send_owner_json(cfd, 429, "Too Many Requests",
		                "Retry-After: 60\r\n",
		                "{\"ok\":false,\"error\":\"rate_limited\"}");
		return;
	}
	if (expected_body > 4096u) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"body_too_large\"}");
		return;
	}
	char body[4097];
	size_t blen = 0u;
	if (!read_req_body_bounded(cfd, small_req, n_read, hdr_end, expected_body, body, sizeof(body), &blen)) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"invalid_body\"}");
		return;
	}
	char cand[512] = "";
	bool got_cand = false;
	char auth_hdr[512] = "";
	if (extract_http_header(small_req, "Authorization", auth_hdr, sizeof(auth_hdr)) &&
	    strncasecmp(auth_hdr, "Bearer ", 7u) == 0) {
		const char *tok = auth_hdr + 7u;
		while (*tok == ' ' || *tok == '\t') tok++;
		if (tok[0] != '\0') {
			snprintf(cand, sizeof(cand), "%s", tok);
			got_cand = true;
		}
	}
	if (!got_cand && blen > 0u) {
		if (extract_json_str(body, "secret", cand, sizeof(cand)) && cand[0] != '\0') {
			got_cand = true;
		}
	}
	bool valid = got_cand && owner_secret_matches(cand);
	csg_secure_zero(cand, sizeof(cand));
	csg_secure_zero(body, sizeof(body));
	if (!valid) {
		owner_rl_record_fail(ip);
		send_owner_json(cfd, 401, "Unauthorized", NULL, "{\"ok\":false,\"error\":\"invalid_credentials\"}");
		return;
	}
	owner_rl_reset(ip);
	char tok[128] = "";
	if (!sign_owner_session_token((int64_t)time(NULL), tok, sizeof(tok))) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"session_error\"}");
		return;
	}
	char set_cookie[320];
	if (is_direct_lo) {
		snprintf(set_cookie, sizeof(set_cookie),
		         "Set-Cookie: csg_session=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%lld\r\n",
		         tok, (long long)CSG_OWNER_SESSION_TTL_SEC);
	} else {
		snprintf(set_cookie, sizeof(set_cookie),
		         "Set-Cookie: __Host-csg_session=%s; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=%lld\r\n",
		         tok, (long long)CSG_OWNER_SESSION_TTL_SEC);
	}
	csg_secure_zero(tok, sizeof(tok));
	send_owner_json(cfd, 200, "OK", set_cookie, "{\"ok\":true,\"authenticated\":true}");
}

static void send_owner_login_html(int cfd, bool is_head) {
	static const char k_login_html[] =
		"<!doctype html>\n"
		"<html lang=\"en\">\n"
		"<head>\n"
		"<meta charset=\"utf-8\">\n"
		"<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n"
		"<meta name=\"theme-color\" content=\"#05000a\">\n"
		"<title>Darkmatter - Owner Sign In</title>\n"
		"<link rel=\"icon\" type=\"image/svg+xml\" href=\"/brand/svg/favicon.svg\">\n"
		"<link rel=\"icon\" href=\"/favicon.ico\" sizes=\"any\">\n"
		"<style>\n"
		":root{color-scheme:dark;--bg:#05000a;--card:#120010;--border:#2b001c;--fg:#ececef;--muted:#a8a4b0;--accent:#d6006c;--accent-h:#ff1a88}\n"
		"*{box-sizing:border-box}\n"
		"html,body{margin:0;height:100%;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}\n"
		"body{display:flex;align-items:center;justify-content:center;padding:24px;background-image:radial-gradient(85% 75% at 88% 12%,rgba(164,0,84,.36) 0%,rgba(72,0,42,.2) 38%,rgba(18,0,16,.92) 72%,#05000a 100%)}\n"
		".card{width:100%;max-width:380px;background:rgba(18,0,16,.88);border:1px solid var(--border);border-radius:14px;padding:28px;box-shadow:0 24px 64px rgba(0,0,0,.6)}\n"
		".brand{display:flex;align-items:center;gap:10px;margin-bottom:18px}\n"
		".brand img{width:28px;height:28px}\n"
		".brand h1{font-size:18px;font-weight:600;margin:0;letter-spacing:-.01em}\n"
		"p.sub{margin:0 0 20px;color:var(--muted);font-size:13px;line-height:1.45}\n"
		"label{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}\n"
		"input[type=password]{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:#09000c;color:var(--fg);font-size:14px;outline:none}\n"
		"input[type=password]:focus{border-color:var(--accent);box-shadow:0 0 0 2px rgba(214,0,108,.25)}\n"
		"button{margin-top:14px;width:100%;padding:10px 14px;border:0;border-radius:8px;background:var(--accent);color:#fff;font-size:14px;font-weight:600;cursor:pointer}\n"
		"button:hover{background:var(--accent-h)}\n"
		"button:disabled{opacity:.6;cursor:default}\n"
		".err{margin-top:12px;min-height:18px;font-size:12px;color:#ff6b9d}\n"
		".foot{margin-top:18px;text-align:center;font-size:12px}\n"
		".foot a{color:var(--muted);text-decoration:none}\n"
		".foot a:hover{color:var(--fg);text-decoration:underline}\n"
		"</style>\n"
		"</head>\n"
		"<body>\n"
		"<main class=\"card\">\n"
		"<div class=\"brand\"><img src=\"/brand/svg/darkmatter-logo.svg\" alt=\"\"><h1>Darkmatter</h1></div>\n"
		"<p class=\"sub\">Enter the owner key to unlock this workspace.</p>\n"
		"<form id=\"f\" autocomplete=\"off\">\n"
		"<label for=\"s\">Owner key</label>\n"
		"<input id=\"s\" name=\"secret\" type=\"password\" required autofocus placeholder=\"Enter key\">\n"
		"<button id=\"b\" type=\"submit\">Sign in</button>\n"
		"<div id=\"e\" class=\"err\" role=\"alert\"></div>\n"
		"</form>\n"
		"<div class=\"foot\"><a href=\"/\">Back to guest mode</a></div>\n"
		"</main>\n"
		"<script>\n"
		"(function(){\n"
		"var f=document.getElementById('f'),s=document.getElementById('s'),b=document.getElementById('b'),e=document.getElementById('e');\n"
		"f.addEventListener('submit',async function(ev){\n"
		"ev.preventDefault();e.textContent='';b.disabled=true;\n"
		"try{\n"
		"var r=await fetch('/api/auth/owner-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:s.value})});\n"
		"if(r.ok){window.location.assign('/');return;}\n"
		"if(r.status===429){e.textContent='Too many attempts. Try again in 60 seconds.';}\n"
		"else{e.textContent='Invalid key.';}\n"
		"}catch(_){e.textContent='Network error.';}\n"
		"finally{b.disabled=false;s.focus();}\n"
		"});\n"
		"})();\n"
		"</script>\n"
		"</body>\n"
		"</html>\n";
	send_owner_resp(cfd, 200, "OK", "text/html; charset=utf-8", NULL,
	                (const uint8_t *)k_login_html, sizeof(k_login_html) - 1u, is_head);
}

/* --- QR / Sync-Chain Device Bridging --- */
#define CSG_SYNC_MAX_PENDING 16u
#define CSG_SYNC_DEFAULT_TTL_SEC 300
#define CSG_SYNC_MIN_TTL_SEC 60
#define CSG_SYNC_MAX_TTL_SEC 1800
#define CSG_SYNC_MAX_DEVICES 32u

static const char k_sync_pair_alphabet[] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

typedef struct csg_sync_pending {
	bool active;
	char enroll_code[33];
	char chain_seed[65];
	char pair_code_norm[9];
	char pair_code[10];
	int64_t created_at;
	int64_t expires_at;
} csg_sync_pending_t;

typedef struct csg_bridged_device {
	char id[65];
	char label[64];
	int64_t paired_at;
	char ip_hint[64];
} csg_bridged_device_t;

static pthread_mutex_t g_sync_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_sync_pending_t g_sync_pending[CSG_SYNC_MAX_PENDING];
static bool g_sync_cache_loaded = false;
static char g_sync_cache_path[1024] = "";
static int64_t g_sync_cache_mtime_sec = 0;
static int64_t g_sync_cache_mtime_nsec = 0;
static off_t g_sync_cache_size = -1;
static dev_t g_sync_cache_dev = 0;
static ino_t g_sync_cache_ino = 0;
static csg_bridged_device_t g_sync_cache_devs[CSG_SYNC_MAX_DEVICES];
static size_t g_sync_cache_count = 0u;

static bool sync_device_id_valid(const char *s, size_t len) {
	if (!s || len == 0u || len > 64u) return false;
	for (size_t i = 0u; i < len; i++) {
		unsigned char c = (unsigned char)s[i];
		bool ok = (c >= 'A' && c <= 'Z') ||
		          (c >= 'a' && c <= 'z') ||
		          (c >= '0' && c <= '9') ||
		          c == '.' || c == '_' || c == '-';
		if (!ok) return false;
	}
	return true;
}

static void sync_stat_mtime(const struct stat *st, int64_t *sec_out, int64_t *nsec_out) {
#if defined(__APPLE__)
	*sec_out = (int64_t)st->st_mtimespec.tv_sec;
	*nsec_out = (int64_t)st->st_mtimespec.tv_nsec;
#else
	*sec_out = (int64_t)st->st_mtim.tv_sec;
	*nsec_out = (int64_t)st->st_mtim.tv_nsec;
#endif
}

static bool sync_is_valid_32hex(const char *s) {
	if (!s) return false;
	size_t n = strlen(s);
	if (n != 32u) return false;
	for (size_t i = 0u; i < 32u; i++) {
		unsigned char c = (unsigned char)s[i];
		if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
			return false;
		}
	}
	return true;
}

static void sync_lowercase_32hex(const char *in, char out[33]) {
#ifdef CSG_HAVE_ASM
	csg_asm_ascii_lower((uint8_t *)out, (const uint8_t *)in, 32u);
#else
	for (size_t i = 0u; i < 32u; i++) {
		out[i] = (char)tolower((unsigned char)in[i]);
	}
#endif
	out[32] = '\0';
}

static bool sync_pair_char_valid(char c) {
	return strchr(k_sync_pair_alphabet, c) != NULL;
}

static bool sync_gen_pair_code(char norm_out[9], char fmt_out[10]) {
	uint8_t raw[8];
	int fd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
	if (fd < 0) return false;
	size_t got = 0u;
	while (got < sizeof(raw)) {
		ssize_t r = read(fd, raw + got, sizeof(raw) - got);
		if (r < 0) {
			if (errno == EINTR) continue;
			close(fd);
			csg_secure_zero(raw, sizeof(raw));
			return false;
		}
		if (r == 0) {
			close(fd);
			csg_secure_zero(raw, sizeof(raw));
			return false;
		}
		got += (size_t)r;
	}
	close(fd);
	/* Alphabet has exactly 32 chars (2^5), so masking avoids modulo bias. */
	for (size_t i = 0u; i < 8u; i++) {
		norm_out[i] = k_sync_pair_alphabet[raw[i] & 0x1Fu];
	}
	norm_out[8] = '\0';
	fmt_out[0] = norm_out[0];
	fmt_out[1] = norm_out[1];
	fmt_out[2] = norm_out[2];
	fmt_out[3] = norm_out[3];
	fmt_out[4] = '-';
	fmt_out[5] = norm_out[4];
	fmt_out[6] = norm_out[5];
	fmt_out[7] = norm_out[6];
	fmt_out[8] = norm_out[7];
	fmt_out[9] = '\0';
	csg_secure_zero(raw, sizeof(raw));
	return true;
}

static bool sync_extract_enroll_from_input(const char *raw, char out_hex[33]) {
	if (!raw || raw[0] == '\0') return false;
	const char *p = raw;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	const char *q = strchr(p, '?');
	const char *cand = p;
	char extracted[64] = "";
	if (q) {
		if (extract_query_param(q + 1, "pair", extracted, sizeof(extracted))) {
			cand = extracted;
		} else {
			return false;
		}
	} else if (strncmp(p, "pair=", 5u) == 0 || strstr(p, "&pair=") != NULL) {
		if (extract_query_param(p, "pair", extracted, sizeof(extracted))) {
			cand = extracted;
		} else {
			return false;
		}
	}
	char trimmed[64] = "";
	size_t w = 0u;
	while (*cand && *cand != ' ' && *cand != '\t' && *cand != '\r' && *cand != '\n' && *cand != '#' && w + 1u < sizeof(trimmed)) {
		trimmed[w++] = *cand++;
	}
	trimmed[w] = '\0';
	if (!sync_is_valid_32hex(trimmed)) return false;
	sync_lowercase_32hex(trimmed, out_hex);
	return true;
}

static bool sync_normalize_pair_code(const char *raw, char norm_out[9]) {
	if (!raw || raw[0] == '\0') return false;
	size_t w = 0u;
	for (const char *p = raw; *p; p++) {
		unsigned char c = (unsigned char)*p;
		if (c == '-' || c == ' ' || c == '\t' || c == '\r' || c == '\n') continue;
		char u = (char)toupper(c);
		if (!sync_pair_char_valid(u)) return false;
		if (w >= 8u) return false;
		norm_out[w++] = u;
	}
	if (w != 8u) return false;
	norm_out[8] = '\0';
	return true;
}

static void sync_sanitize_label(const char *raw, char out[64]) {
	size_t w = 0u;
	const char *p = raw ? raw : "";
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	while (*p && w + 1u < 64u) {
		unsigned char c = (unsigned char)*p++;
		if (c >= 0x20u && c <= 0x7Eu) {
			out[w++] = (char)c;
		}
	}
	while (w > 0u && out[w - 1u] == ' ') w--;
	out[w] = '\0';
	if (w == 0u) {
		snprintf(out, 64u, "%s", "Browser");
	}
}

static void sync_sanitize_ip(const char *raw, char out[64]) {
	size_t w = 0u;
	const char *p = raw ? raw : "";
	while (*p && w + 1u < 46u) {
		unsigned char c = (unsigned char)*p++;
		if ((c >= '0' && c <= '9') ||
		    (c >= 'a' && c <= 'f') ||
		    (c >= 'A' && c <= 'F') ||
		    c == '.' || c == ':') {
			out[w++] = (char)c;
		} else {
			break;
		}
	}
	out[w] = '\0';
	if (w == 0u) {
		snprintf(out, 64u, "%s", "unknown");
	}
}

static bool sync_devices_path(char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	const char *env_p = getenv("CSG_BRIDGED_DEVICES_PATH");
	if (env_p && env_p[0] == '/' && strstr(env_p, "..") == NULL && strlen(env_p) + 1u <= cap) {
		snprintf(out, cap, "%s", env_p);
		return true;
	}
	const char *home = getenv("HOME");
	if (home && home[0] == '/' && strstr(home, "..") == NULL) {
		int n = snprintf(out, cap, "%s/.config/darkmatter/bridged_devices.json", home);
		if (n > 0 && (size_t)n < cap) return true;
	}
	int n = snprintf(out, cap, "%s", "/home/dev/.config/darkmatter/bridged_devices.json");
	return n > 0 && (size_t)n < cap;
}

static bool sync_extract_json_i64(const char *json, const char *key, int64_t *out_val) {
	if (!json || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += nlen;
	while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
	if (*p != ':') return false;
	p++;
	while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
	if (!isdigit((unsigned char)*p) && *p != '-') return false;
	errno = 0;
	char *endp = NULL;
	long long v = strtoll(p, &endp, 10);
	if (errno != 0 || endp == p) return false;
	*out_val = (int64_t)v;
	return true;
}

static size_t sync_load_devices(csg_bridged_device_t *out, size_t max_items) {
	if (!out || max_items == 0u) return 0u;
	char path[1024] = "";
	if (!sync_devices_path(path, sizeof(path))) return 0u;
	FILE *f = fopen(path, "rb");
	if (!f) return 0u;
	char buf[32768];
	size_t rd = fread(buf, 1u, sizeof(buf) - 1u, f);
	fclose(f);
	buf[rd] = '\0';
	const char *arr = strstr(buf, "\"devices\"");
	const char *p = arr ? strchr(arr, '[') : strchr(buf, '[');
	if (!p) return 0u;
	p++;
	size_t count = 0u;
	while (*p && count < max_items) {
		const char *obj_s = strchr(p, '{');
		if (!obj_s) break;
		const char *obj_e = NULL;
		bool in_str = false;
		for (const char *q = obj_s + 1; *q; q++) {
			if (*q == '\\' && in_str && q[1] != '\0') {
				q++;
				continue;
			}
			if (*q == '"') {
				in_str = !in_str;
				continue;
			}
			if (!in_str && *q == '}') {
				obj_e = q;
				break;
			}
			if (!in_str && *q == ']') break;
		}
		if (!obj_e) break;
		size_t olen = (size_t)(obj_e - obj_s) + 1u;
		char item[640];
		if (olen < sizeof(item)) {
			memcpy(item, obj_s, olen);
			item[olen] = '\0';
			csg_bridged_device_t d;
			memset(&d, 0, sizeof(d));
			if (extract_json_str(item, "id", d.id, sizeof(d.id)) &&
			    sync_device_id_valid(d.id, strlen(d.id))) {
				char raw_label[128] = "";
				char raw_ip[64] = "";
				(void)extract_json_str(item, "label", raw_label, sizeof(raw_label));
				(void)extract_json_str(item, "ip_hint", raw_ip, sizeof(raw_ip));
				(void)sync_extract_json_i64(item, "paired_at", &d.paired_at);
				sync_sanitize_label(raw_label, d.label);
				sync_sanitize_ip(raw_ip, d.ip_hint);
				out[count++] = d;
			}
		}
		p = obj_e + 1;
	}
	return count;
}

static void sync_cache_refresh_locked(void) {
	char path[1024] = "";
	if (!sync_devices_path(path, sizeof(path))) {
		g_sync_cache_count = 0u;
		g_sync_cache_loaded = false;
		g_sync_cache_path[0] = '\0';
		return;
	}
	struct stat st;
	if (stat(path, &st) != 0) {
		if (errno == ENOENT) {
			if (g_sync_cache_loaded &&
			    strcmp(g_sync_cache_path, path) == 0 &&
			    g_sync_cache_count == 0u &&
			    g_sync_cache_size == -1) {
				return;
			}
			g_sync_cache_count = 0u;
			g_sync_cache_size = -1;
			g_sync_cache_mtime_sec = 0;
			g_sync_cache_mtime_nsec = 0;
			g_sync_cache_dev = 0;
			g_sync_cache_ino = 0;
			snprintf(g_sync_cache_path, sizeof(g_sync_cache_path), "%s", path);
			g_sync_cache_loaded = true;
		} else {
			g_sync_cache_count = 0u;
			g_sync_cache_loaded = false;
		}
		return;
	}
	int64_t msec = 0;
	int64_t mnsec = 0;
	sync_stat_mtime(&st, &msec, &mnsec);
	if (g_sync_cache_loaded &&
	    strcmp(g_sync_cache_path, path) == 0 &&
	    g_sync_cache_size == st.st_size &&
	    g_sync_cache_mtime_sec == msec &&
	    g_sync_cache_mtime_nsec == mnsec &&
	    g_sync_cache_dev == st.st_dev &&
	    g_sync_cache_ino == st.st_ino) {
		return;
	}
	g_sync_cache_count = sync_load_devices(g_sync_cache_devs, CSG_SYNC_MAX_DEVICES);
	snprintf(g_sync_cache_path, sizeof(g_sync_cache_path), "%s", path);
	g_sync_cache_size = st.st_size;
	g_sync_cache_mtime_sec = msec;
	g_sync_cache_mtime_nsec = mnsec;
	g_sync_cache_dev = st.st_dev;
	g_sync_cache_ino = st.st_ino;
	g_sync_cache_loaded = true;
}

static bool sync_device_is_active(const char *device_id) {
	if (!device_id || !sync_device_id_valid(device_id, strlen(device_id))) return false;
	bool active = false;
	pthread_mutex_lock(&g_sync_mu);
	sync_cache_refresh_locked();
	for (size_t i = 0u; i < g_sync_cache_count; i++) {
		if (strcmp(g_sync_cache_devs[i].id, device_id) == 0) {
			active = true;
			break;
		}
	}
	pthread_mutex_unlock(&g_sync_mu);
	return active;
}

static size_t sync_format_devices_array(
	const csg_bridged_device_t *devs,
	size_t count,
	char *out,
	size_t cap
) {
	if (!out || cap < 3u) return 0u;
	size_t pos = 0u;
	out[pos++] = '[';
	for (size_t i = 0u; i < count; i++) {
		char eid[140], elabel[160], eip[128];
		json_escape_into(devs[i].id, eid, sizeof(eid));
		json_escape_into(devs[i].label, elabel, sizeof(elabel));
		json_escape_into(devs[i].ip_hint, eip, sizeof(eip));
		int n = snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"label\":\"%s\",\"paired_at\":%lld,\"ip_hint\":\"%s\"}",
			i > 0u ? "," : "", eid, elabel, (long long)devs[i].paired_at, eip
		);
		if (n <= 0 || (size_t)n + 2u >= cap - pos) break;
		pos += (size_t)n;
	}
	out[pos++] = ']';
	out[pos] = '\0';
	return pos;
}

static bool sync_save_devices(const csg_bridged_device_t *devs, size_t count) {
	char path[1024] = "";
	if (!sync_devices_path(path, sizeof(path))) return false;
	char dir[1024] = "";
	snprintf(dir, sizeof(dir), "%s", path);
	char *slash = strrchr(dir, '/');
	if (!slash || slash == dir) return false;
	*slash = '\0';
	struct stat st;
	if (stat(dir, &st) != 0) {
		if (mkdir(dir, 0700) != 0 && errno != EEXIST) return false;
	}
	char arr[16384];
	sync_format_devices_array(devs, count, arr, sizeof(arr));
	char payload[16512];
	int plen = snprintf(payload, sizeof(payload), "{\"devices\":%s}\n", arr);
	if (plen <= 0 || (size_t)plen >= sizeof(payload)) return false;

	char tmp_path[1088];
	int tn = snprintf(tmp_path, sizeof(tmp_path), "%s.XXXXXX", path);
	if (tn <= 0 || (size_t)tn >= sizeof(tmp_path)) return false;
	int fd = mkstemp(tmp_path);
	if (fd < 0) return false;
	bool ok = (fchmod(fd, 0600) == 0);
	size_t off = 0u;
	while (ok && off < (size_t)plen) {
		ssize_t w = write(fd, payload + off, (size_t)plen - off);
		if (w < 0) {
			if (errno == EINTR) continue;
			ok = false;
			break;
		}
		off += (size_t)w;
	}
	if (ok && fsync(fd) != 0) ok = false;
	if (close(fd) != 0) ok = false;
	if (!ok) {
		unlink(tmp_path);
		return false;
	}
	if (rename(tmp_path, path) != 0) {
		unlink(tmp_path);
		return false;
	}
	int dfd = open(dir, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
	if (dfd >= 0) {
		(void)fsync(dfd);
		close(dfd);
	}
	/* Update the in-memory cache immediately under g_sync_mu so revokes take effect at once. */
	size_t copy_n = count <= CSG_SYNC_MAX_DEVICES ? count : CSG_SYNC_MAX_DEVICES;
	if (copy_n > 0u) {
		memcpy(g_sync_cache_devs, devs, copy_n * sizeof(g_sync_cache_devs[0]));
	}
	g_sync_cache_count = copy_n;
	snprintf(g_sync_cache_path, sizeof(g_sync_cache_path), "%s", path);
	struct stat post_st;
	if (stat(path, &post_st) == 0) {
		g_sync_cache_size = post_st.st_size;
		sync_stat_mtime(&post_st, &g_sync_cache_mtime_sec, &g_sync_cache_mtime_nsec);
		g_sync_cache_dev = post_st.st_dev;
		g_sync_cache_ino = post_st.st_ino;
		g_sync_cache_loaded = true;
	} else {
		g_sync_cache_loaded = false;
	}
	return true;
}

static void sync_derive_origin(
	const char *req_buf,
	bool is_direct_lo,
	char out_origin[160],
	char out_host[128]
) {
	char hdr[128] = "";
	(void)extract_http_header(req_buf, "Host", hdr, sizeof(hdr));
	char name[128] = "";
	if (hdr[0] == '[') {
		const char *rb = strchr(hdr, ']');
		if (rb) {
			size_t n = (size_t)(rb - hdr) + 1u;
			if (n < sizeof(name)) {
				memcpy(name, hdr, n);
				name[n] = '\0';
			}
		}
	} else if (hdr[0] != '\0') {
		const char *colon = strchr(hdr, ':');
		size_t n = colon ? (size_t)(colon - hdr) : strlen(hdr);
		if (n < sizeof(name)) {
			memcpy(name, hdr, n);
			name[n] = '\0';
		}
	}
	if (strcasecmp(name, "kali.best") == 0 || strcasecmp(name, "www.kali.best") == 0) {
		snprintf(out_origin, 160u, "%s", "https://kali.best");
		snprintf(out_host, 128u, "%s", "kali.best");
		return;
	}
	if (is_direct_lo && host_is_loopback_name(hdr)) {
		snprintf(out_origin, 160u, "http://%s", hdr);
		snprintf(out_host, 128u, "%s", hdr);
		return;
	}
	if (strcasecmp(name, "cantseegravity.int.eli.gift") == 0 ||
	    strcasecmp(name, "cantseegravity.env.int.eli.gift") == 0) {
		snprintf(out_origin, 160u, "https://%s", name);
		snprintf(out_host, 128u, "%s", name);
		return;
	}
	snprintf(out_origin, 160u, "%s", "https://kali.best");
	snprintf(out_host, 128u, "%s", "kali.best");
}

static void sync_purge_expired_locked(int64_t now) {
	for (size_t i = 0u; i < CSG_SYNC_MAX_PENDING; i++) {
		if (g_sync_pending[i].active && g_sync_pending[i].expires_at <= now) {
			csg_secure_zero(&g_sync_pending[i], sizeof(g_sync_pending[i]));
		}
	}
}

static void handle_sync_qr_code(
	int cfd,
	bool is_direct_lo,
	const char *small_req,
	ssize_t n_read,
	const char *hdr_end,
	size_t expected_body
) {
	if (expected_body > 4096u) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"body_too_large\"}");
		return;
	}
	char body[4097];
	size_t blen = 0u;
	if (!read_req_body_bounded(cfd, small_req, n_read, hdr_end, expected_body, body, sizeof(body), &blen)) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"invalid_body\"}");
		return;
	}
	int ttl_sec = CSG_SYNC_DEFAULT_TTL_SEC;
	if (blen > 0u) {
		int req_ttl = 0;
		if (extract_json_int(body, "ttl_sec", &req_ttl)) {
			if (req_ttl < CSG_SYNC_MIN_TTL_SEC) req_ttl = CSG_SYNC_MIN_TTL_SEC;
			if (req_ttl > CSG_SYNC_MAX_TTL_SEC) req_ttl = CSG_SYNC_MAX_TTL_SEC;
			ttl_sec = req_ttl;
		}
	}
	char enroll_code[33] = "";
	char chain_seed[65] = "";
	char pair_norm[9] = "";
	char pair_fmt[10] = "";
	if (!gen_hex_token_checked(enroll_code, 16u) ||
	    !gen_hex_token_checked(chain_seed, 32u) ||
	    !sync_gen_pair_code(pair_norm, pair_fmt)) {
		csg_secure_zero(enroll_code, sizeof(enroll_code));
		csg_secure_zero(chain_seed, sizeof(chain_seed));
		csg_secure_zero(pair_norm, sizeof(pair_norm));
		csg_secure_zero(pair_fmt, sizeof(pair_fmt));
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"rng_error\"}");
		return;
	}
	int64_t now = (int64_t)time(NULL);
	int64_t exp = now + (int64_t)ttl_sec;
	pthread_mutex_lock(&g_sync_mu);
	sync_purge_expired_locked(now);
	size_t slot = 0u;
	int64_t oldest_ts = INT64_MAX;
	bool found_free = false;
	for (size_t i = 0u; i < CSG_SYNC_MAX_PENDING; i++) {
		if (!g_sync_pending[i].active) {
			slot = i;
			found_free = true;
			break;
		}
		if (g_sync_pending[i].created_at < oldest_ts) {
			oldest_ts = g_sync_pending[i].created_at;
			slot = i;
		}
	}
	if (!found_free) {
		csg_secure_zero(&g_sync_pending[slot], sizeof(g_sync_pending[slot]));
	}
	g_sync_pending[slot].active = true;
	memcpy(g_sync_pending[slot].enroll_code, enroll_code, sizeof(enroll_code));
	memcpy(g_sync_pending[slot].chain_seed, chain_seed, sizeof(chain_seed));
	memcpy(g_sync_pending[slot].pair_code_norm, pair_norm, sizeof(pair_norm));
	memcpy(g_sync_pending[slot].pair_code, pair_fmt, sizeof(pair_fmt));
	g_sync_pending[slot].created_at = now;
	g_sync_pending[slot].expires_at = exp;
	pthread_mutex_unlock(&g_sync_mu);

	char origin[160] = "";
	char host[128] = "";
	sync_derive_origin(small_req, is_direct_lo, origin, host);
	char ehost[160];
	char eorigin[200];
	json_escape_into(host, ehost, sizeof(ehost));
	json_escape_into(origin, eorigin, sizeof(eorigin));

	char resp_json[1024];
	int rlen = snprintf(
		resp_json, sizeof(resp_json),
		"{\"ok\":true,\"enroll_code\":\"%s\",\"pair_code\":\"%s\","
		"\"pair_url\":\"%s/?pair=%s\",\"exp\":%lld,\"ttl_sec\":%d,"
		"\"payload\":{\"v\":2,\"host\":\"%s\",\"chain_seed\":\"%s\","
		"\"enroll_code\":\"%s\",\"exp\":%lld}}",
		enroll_code, pair_fmt, eorigin, enroll_code,
		(long long)exp, ttl_sec, ehost, chain_seed,
		enroll_code, (long long)exp
	);
	csg_secure_zero(enroll_code, sizeof(enroll_code));
	csg_secure_zero(chain_seed, sizeof(chain_seed));
	csg_secure_zero(pair_norm, sizeof(pair_norm));
	csg_secure_zero(pair_fmt, sizeof(pair_fmt));
	if (rlen <= 0 || (size_t)rlen >= sizeof(resp_json)) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"format_error\"}");
		return;
	}
	send_owner_json(cfd, 200, "OK", NULL, resp_json);
	csg_secure_zero(resp_json, sizeof(resp_json));
}

static void handle_sync_qr_redeem(
	int cfd,
	bool is_direct_lo,
	const char *small_req,
	ssize_t n_read,
	const char *hdr_end,
	size_t expected_body
) {
	char ip[64] = "";
	extract_client_ip(cfd, small_req, ip, sizeof(ip));
	if (owner_rl_is_locked(ip)) {
		send_owner_json(cfd, 429, "Too Many Requests",
		                "Retry-After: 60\r\n",
		                "{\"ok\":false,\"error\":\"rate_limited\"}");
		return;
	}
	if (expected_body > 4096u) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"body_too_large\"}");
		return;
	}
	char body[4097];
	size_t blen = 0u;
	if (!read_req_body_bounded(cfd, small_req, n_read, hdr_end, expected_body, body, sizeof(body), &blen)) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"invalid_body\"}");
		return;
	}
	char raw_enroll[512] = "";
	char raw_pair[512] = "";
	char raw_label[128] = "";
	bool has_enroll_field = false;
	bool has_pair_field = false;
	if (blen > 0u) {
		if (extract_json_str(body, "enroll_code", raw_enroll, sizeof(raw_enroll)) && raw_enroll[0] != '\0') {
			has_enroll_field = true;
		} else if (extract_json_str(body, "pair_url", raw_enroll, sizeof(raw_enroll)) && raw_enroll[0] != '\0') {
			has_enroll_field = true;
		}
		if (extract_json_str(body, "pair_code", raw_pair, sizeof(raw_pair)) && raw_pair[0] != '\0') {
			has_pair_field = true;
		} else if (!has_enroll_field && extract_json_str(body, "code", raw_pair, sizeof(raw_pair)) && raw_pair[0] != '\0') {
			has_pair_field = true;
		}
		(void)extract_json_str(body, "label", raw_label, sizeof(raw_label));
	}
	csg_secure_zero(body, sizeof(body));

	char cand_enroll[33] = "";
	char cand_pair[9] = "";
	bool have_enroll = false;
	bool have_pair = false;
	if (has_enroll_field) {
		have_enroll = sync_extract_enroll_from_input(raw_enroll, cand_enroll);
		if (!have_enroll) {
			have_pair = sync_normalize_pair_code(raw_enroll, cand_pair);
		}
	}
	if (!have_enroll && !have_pair && has_pair_field) {
		have_enroll = sync_extract_enroll_from_input(raw_pair, cand_enroll);
		if (!have_enroll) {
			have_pair = sync_normalize_pair_code(raw_pair, cand_pair);
		}
	}
	csg_secure_zero(raw_enroll, sizeof(raw_enroll));
	csg_secure_zero(raw_pair, sizeof(raw_pair));

	int64_t now = (int64_t)time(NULL);
	bool matched = false;
	size_t match_idx = 0u;
	char device_id[33] = "";
	bool save_ok = false;

	pthread_mutex_lock(&g_sync_mu);
	sync_purge_expired_locked(now);
	/* Scan every slot without early break to avoid leaking match position. */
	for (size_t i = 0u; i < CSG_SYNC_MAX_PENDING; i++) {
		bool active = g_sync_pending[i].active;
		bool e_hit = false;
		bool p_hit = false;
		if (active && have_enroll) {
			e_hit = ct_bytes_eq((const uint8_t *)g_sync_pending[i].enroll_code,
			                    (const uint8_t *)cand_enroll, 32u);
		}
		if (active && have_pair) {
			p_hit = ct_bytes_eq((const uint8_t *)g_sync_pending[i].pair_code_norm,
			                    (const uint8_t *)cand_pair, 8u);
		}
		if ((e_hit || p_hit) && !matched) {
			matched = true;
			match_idx = i;
		}
	}
	if (matched) {
		/* Single-use: destroy the slot immediately before persisting the device. */
		csg_secure_zero(&g_sync_pending[match_idx], sizeof(g_sync_pending[match_idx]));
		if (gen_hex_token_checked(device_id, 12u)) {
			csg_bridged_device_t devs[CSG_SYNC_MAX_DEVICES];
			sync_cache_refresh_locked();
			size_t count = g_sync_cache_count;
			if (count > 0u) {
				memcpy(devs, g_sync_cache_devs, count * sizeof(devs[0]));
			}
			if (count >= CSG_SYNC_MAX_DEVICES) {
				size_t oldest = 0u;
				for (size_t i = 1u; i < count; i++) {
					if (devs[i].paired_at < devs[oldest].paired_at) oldest = i;
				}
				if (oldest + 1u < count) {
					memmove(&devs[oldest], &devs[oldest + 1u],
					        (count - oldest - 1u) * sizeof(devs[0]));
				}
				count--;
			}
			csg_bridged_device_t nd;
			memset(&nd, 0, sizeof(nd));
			snprintf(nd.id, sizeof(nd.id), "%s", device_id);
			sync_sanitize_label(raw_label, nd.label);
			sync_sanitize_ip(ip, nd.ip_hint);
			nd.paired_at = now;
			devs[count++] = nd;
			save_ok = sync_save_devices(devs, count);
		}
	}
	pthread_mutex_unlock(&g_sync_mu);

	csg_secure_zero(cand_enroll, sizeof(cand_enroll));
	csg_secure_zero(cand_pair, sizeof(cand_pair));

	if (!matched) {
		owner_rl_record_fail(ip);
		send_owner_json(cfd, 400, "Bad Request", NULL,
		                "{\"ok\":false,\"error\":\"invalid_or_expired_enrollment\"}");
		return;
	}
	if (!save_ok) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL,
		                "{\"ok\":false,\"error\":\"device_store_error\"}");
		return;
	}
	owner_rl_reset(ip);
	char tok[192] = "";
	if (!sign_owner_session_token_for_device(now, device_id, tok, sizeof(tok))) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL,
		                "{\"ok\":false,\"error\":\"session_error\"}");
		return;
	}
	char set_cookie[384];
	if (is_direct_lo) {
		snprintf(set_cookie, sizeof(set_cookie),
		         "Set-Cookie: csg_session=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%lld\r\n",
		         tok, (long long)CSG_OWNER_SESSION_TTL_SEC);
	} else {
		snprintf(set_cookie, sizeof(set_cookie),
		         "Set-Cookie: __Host-csg_session=%s; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=%lld\r\n",
		         tok, (long long)CSG_OWNER_SESSION_TTL_SEC);
	}
	csg_secure_zero(tok, sizeof(tok));
	char resp_json[256];
	snprintf(resp_json, sizeof(resp_json),
	         "{\"ok\":true,\"state\":\"trusted\",\"authenticated\":true,\"device_id\":\"%s\"}",
	         device_id);
	send_owner_json(cfd, 200, "OK", set_cookie, resp_json);
}

static void handle_sync_devices_get(int cfd, bool is_head, const char *current_device_id) {
	char arr[16384];
	pthread_mutex_lock(&g_sync_mu);
	sync_cache_refresh_locked();
	sync_format_devices_array(g_sync_cache_devs, g_sync_cache_count, arr, sizeof(arr));
	pthread_mutex_unlock(&g_sync_mu);
	char edev[140];
	json_escape_into(current_device_id ? current_device_id : "", edev, sizeof(edev));
	char resp[16768];
	int rlen = snprintf(resp, sizeof(resp),
	                    "{\"ok\":true,\"devices\":%s,\"current_device_id\":\"%s\"}",
	                    arr, edev);
	if (rlen <= 0 || (size_t)rlen >= sizeof(resp)) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"format_error\"}");
		return;
	}
	send_owner_resp(cfd, 200, "OK", "application/json; charset=utf-8", NULL,
	                (const uint8_t *)resp, (size_t)rlen, is_head);
}

static void handle_sync_devices_revoke(
	int cfd,
	const char *small_req,
	ssize_t n_read,
	const char *hdr_end,
	size_t expected_body
) {
	if (expected_body > 4096u) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"body_too_large\"}");
		return;
	}
	char body[4097];
	size_t blen = 0u;
	if (!read_req_body_bounded(cfd, small_req, n_read, hdr_end, expected_body, body, sizeof(body), &blen)) {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"invalid_body\"}");
		return;
	}
	bool revoke_all = false;
	char target_id[65] = "";
	if (blen > 0u) {
		(void)extract_json_bool(body, "all", &revoke_all);
		(void)extract_json_str(body, "id", target_id, sizeof(target_id));
	}
	if (!revoke_all && target_id[0] == '\0') {
		send_owner_json(cfd, 400, "Bad Request", NULL, "{\"ok\":false,\"error\":\"missing_device_id\"}");
		return;
	}
	csg_bridged_device_t devs[CSG_SYNC_MAX_DEVICES];
	char arr[16384];
	bool save_ok = true;
	pthread_mutex_lock(&g_sync_mu);
	sync_cache_refresh_locked();
	size_t count = g_sync_cache_count;
	if (count > 0u) {
		memcpy(devs, g_sync_cache_devs, count * sizeof(devs[0]));
	}
	size_t out_count = 0u;
	if (revoke_all) {
		out_count = 0u;
		save_ok = sync_save_devices(devs, 0u);
	} else {
		bool removed = false;
		for (size_t i = 0u; i < count; i++) {
			if (strcmp(devs[i].id, target_id) == 0) {
				removed = true;
				continue;
			}
			if (out_count != i) devs[out_count] = devs[i];
			out_count++;
		}
		if (removed) {
			save_ok = sync_save_devices(devs, out_count);
		}
	}
	sync_format_devices_array(devs, out_count, arr, sizeof(arr));
	pthread_mutex_unlock(&g_sync_mu);
	if (!save_ok) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL,
		                "{\"ok\":false,\"error\":\"device_store_error\"}");
		return;
	}
	char resp[16512];
	int rlen = snprintf(resp, sizeof(resp), "{\"ok\":true,\"devices\":%s}", arr);
	if (rlen <= 0 || (size_t)rlen >= sizeof(resp)) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"format_error\"}");
		return;
	}
	send_owner_json(cfd, 200, "OK", NULL, resp);
}

static void send_pair_auto_bridge_html(int cfd, const char *raw_code, bool is_head) {
	char code[33];
	sync_lowercase_32hex(raw_code, code);
	static const char k_pair_html_fmt[] =
		"<!doctype html>\n"
		"<html lang=\"en\">\n"
		"<head>\n"
		"<meta charset=\"utf-8\">\n"
		"<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n"
		"<meta name=\"theme-color\" content=\"#05000a\">\n"
		"<meta name=\"referrer\" content=\"no-referrer\">\n"
		"<title>Darkmatter - Bridging Device</title>\n"
		"<link rel=\"icon\" type=\"image/svg+xml\" href=\"/brand/svg/favicon.svg\">\n"
		"<style>\n"
		":root{color-scheme:dark;--bg:#05000a;--card:rgba(18,0,16,.88);--border:rgba(214,0,108,.32);--fg:#ececef;--muted:#a8a4b0;--accent:#d6006c;--accent-h:#ff1a88}\n"
		"*{box-sizing:border-box}\n"
		"html,body{margin:0;height:100%%;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg)}\n"
		"body{display:flex;align-items:center;justify-content:center;padding:24px;background-image:radial-gradient(85%% 75%% at 88%% 12%%,rgba(164,0,84,.32) 0%%,rgba(72,0,42,.18) 38%%,rgba(18,0,16,.92) 72%%,#05000a 100%%)}\n"
		".card{width:100%%;max-width:380px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:30px 26px;text-align:center;box-shadow:0 24px 64px rgba(0,0,0,.62);backdrop-filter:blur(16px)}\n"
		".spin{width:32px;height:32px;margin:0 auto 16px;border-radius:999px;border:3px solid rgba(214,0,108,.22);border-top-color:var(--accent);animation:dm-spin .8s linear infinite}\n"
		".spin.done{display:none}\n"
		"@keyframes dm-spin{to{transform:rotate(360deg)}}\n"
		"h1{margin:0 0 8px;font-size:18px;font-weight:600;letter-spacing:-.01em}\n"
		"p{margin:0;color:var(--muted);font-size:13px;line-height:1.45}\n"
		".err{color:#ff6b9d;margin-top:10px}\n"
		".btn{display:none;margin-top:18px;padding:9px 16px;border-radius:8px;background:var(--accent);color:#fff;font-size:13px;font-weight:600;text-decoration:none}\n"
		".btn:hover{background:var(--accent-h)}\n"
		".btn.show{display:inline-block}\n"
		"</style>\n"
		"</head>\n"
		"<body>\n"
		"<main class=\"card\">\n"
		"<div id=\"s\" class=\"spin\" aria-hidden=\"true\"></div>\n"
		"<h1 id=\"t\">Bridging device...</h1>\n"
		"<p id=\"m\">Verifying your pairing link with Darkmatter.</p>\n"
		"<a id=\"b\" class=\"btn\" href=\"/\">Back to Darkmatter</a>\n"
		"</main>\n"
		"<script>\n"
		"(function(){\n"
		"var code=\"%s\";\n"
		"var s=document.getElementById('s'),t=document.getElementById('t'),m=document.getElementById('m'),b=document.getElementById('b');\n"
		"function fail(msg){s.classList.add('done');t.textContent='Pairing failed';m.className='err';m.textContent=msg;b.classList.add('show');}\n"
		"var label=(navigator.platform||'Browser');\n"
		"fetch('/api/sync/qr-redeem',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({enroll_code:code,label:label})})\n"
		".then(function(r){\n"
		"if(r.ok){try{history.replaceState(null,'','/');}catch(_){}t.textContent='Device bridged';m.textContent='Loading your workspace...';window.location.replace('/');return;}\n"
		"if(r.status===429){fail('Too many attempts. Try again in 60 seconds.');return;}\n"
		"fail('This pairing link is invalid, expired, or already used.');\n"
		"})\n"
		".catch(function(){fail('Network error while bridging this device.');});\n"
		"})();\n"
		"</script>\n"
		"</body>\n"
		"</html>\n";
	char html[3072];
	int hlen = snprintf(html, sizeof(html), k_pair_html_fmt, code);
	if (hlen <= 0 || (size_t)hlen >= sizeof(html)) {
		send_owner_json(cfd, 500, "Internal Server Error", NULL, "{\"ok\":false,\"error\":\"format_error\"}");
		return;
	}
	send_owner_resp(cfd, 200, "OK", "text/html; charset=utf-8", NULL,
	                (const uint8_t *)html, (size_t)hlen, is_head);
}

static bool buf_replace_all(char **buf_io, size_t *len_io, const char *needle, const char *repl) {
	if (!buf_io || !*buf_io || !len_io || !needle || !needle[0] || !repl) return false;
	size_t nlen = strlen(needle);
	size_t rlen = strlen(repl);
	char *src = *buf_io;
	size_t slen = *len_io;
	size_t hits = 0u;
	const char *p = src;
	while ((p = strstr(p, needle)) != NULL) {
		hits++;
		p += nlen;
	}
	if (hits == 0u) return false;
	size_t ncap = slen + (rlen >= nlen ? (hits * (rlen - nlen)) : 0u) + 1u;
	char *dst = (char *)malloc(ncap);
	if (!dst) return false;
	const char *cur = src;
	size_t out = 0u;
	while ((p = strstr(cur, needle)) != NULL) {
		size_t chunk = (size_t)(p - cur);
		memcpy(dst + out, cur, chunk);
		out += chunk;
		memcpy(dst + out, repl, rlen);
		out += rlen;
		cur = p + nlen;
	}
	size_t tail = slen - (size_t)(cur - src);
	memcpy(dst + out, cur, tail);
	out += tail;
	dst[out] = '\0';
	free(src);
	*buf_io = dst;
	*len_io = out;
	return true;
}

static bool buf_strip_script_src(char **buf_io, size_t *len_io, const char *src_needle) __attribute__((unused));
static bool buf_strip_script_src(char **buf_io, size_t *len_io, const char *src_needle) {
	if (!buf_io || !*buf_io || !len_io || !src_needle || !src_needle[0]) return false;
	char *buf = *buf_io;
	size_t len = *len_io;
	bool changed = false;
	for (;;) {
		char *hit = strstr(buf, src_needle);
		if (!hit) break;
		char *s = hit;
		while (s > buf && strncasecmp(s, "<script", 7u) != 0) s--;
		if (strncasecmp(s, "<script", 7u) != 0) break;
		char *e = strstr(hit, "</script>");
		if (!e) break;
		e += 9u;
		while (*e == '\r' || *e == '\n') e++;
		size_t tail = len - (size_t)(e - buf);
		memmove(s, e, tail + 1u);
		len -= (size_t)(e - s);
		changed = true;
	}
	*len_io = len;
	return changed;
}

static void send_guest_html(int cfd, bool is_head) {
	static const char *const k_idx_paths[] = {
		"/home/dev/src/CantSeeGravity/dist/web/index.html",
		"dist/web/index.html",
		NULL
	};
	char *raw = NULL;
	size_t rd = 0u;
	for (size_t i = 0u; k_idx_paths[i] != NULL; i++) {
		FILE *f = fopen(k_idx_paths[i], "rb");
		if (!f) continue;
		fseek(f, 0, SEEK_END);
		long sz = ftell(f);
		fseek(f, 0, SEEK_SET);
		if (sz > 0 && sz < 2 * 1024 * 1024) {
			raw = (char *)malloc((size_t)sz + 1u);
			if (raw) {
				rd = fread(raw, 1u, (size_t)sz, f);
				raw[rd] = '\0';
				fclose(f);
				break;
			}
		}
		fclose(f);
	}
	if (!raw) {
		static const char k_fallback[] =
			"<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
			"<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
			"<meta name=\"theme-color\" content=\"#05000a\"><title>Darkmatter</title>"
			"<style>html,body{margin:0;height:100%;background:#05000a;color:#ececef;"
			"font-family:system-ui,sans-serif;display:flex;align-items:center;"
			"justify-content:center}a{color:#d6006c}</style></head><body>"
			"<main><h1>Darkmatter</h1><p>Guest mode.</p></main></body></html>\n";
		send_owner_resp(cfd, 200, "OK", "text/html; charset=utf-8", NULL,
		                (const uint8_t *)k_fallback, sizeof(k_fallback) - 1u, is_head);
		return;
	}
	(void)buf_replace_all(&raw, &rd, "Hey Darcy, where should we pick up?", "Welcome to Darkmatter.");
	(void)buf_replace_all(&raw, &rd, "Darcy Reed", "Guest");
	(void)buf_replace_all(&raw, &rd, "darcy-pink", "rose-pink-alt");
	(void)buf_replace_all(&raw, &rd, "Darcy", "Guest");
	(void)buf_replace_all(&raw, &rd, "darcy", "guest");
	(void)buf_replace_all(&raw, &rd, "Peyton", "Guest");
	(void)buf_replace_all(&raw, &rd, "peyton", "guest");
	(void)buf_replace_all(&raw, &rd, "Jetski", "Darkmatter");
	(void)buf_replace_all(&raw, &rd, "jetski", "darkmatter");
	(void)buf_replace_all(&raw, &rd, "<meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n", "");
	(void)buf_replace_all(&raw, &rd, "<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">", "");
	(void)buf_replace_all(&raw, &rd, "/ui/accounts/avatar.png", "/brand/svg/darkmatter-logo.svg");

	send_owner_resp(cfd, 200, "OK", "text/html; charset=utf-8", NULL,
	                (const uint8_t *)raw, rd, is_head);
	free(raw);
}

static bool is_public_guest_static_path(const char *raw_path) {
	if (!raw_path || raw_path[0] != '/') return false;
	if (strcmp(raw_path, "/favicon.ico") == 0 ||
	    strcmp(raw_path, "/apple-touch-icon.png") == 0 ||
	    strcmp(raw_path, "/manifest.webmanifest") == 0 ||
	    strcmp(raw_path, "/shell_append.css") == 0 ||
	    strcmp(raw_path, "/sash_parity.css") == 0 ||
	    strcmp(raw_path, "/styles.css") == 0 ||
	    strcmp(raw_path, "/holiday_snow.js") == 0 ||
	    strcmp(raw_path, "/csg_runtime.js") == 0 ||
	    strcmp(raw_path, "/profile_dropdown.js") == 0 ||
	    strcmp(raw_path, "/shell_hydrate.js") == 0 ||
	    strcmp(raw_path, "/sidebar_projects.js") == 0 ||
	    strcmp(raw_path, "/pwa_install.js") == 0 ||
	    strcmp(raw_path, "/sw.js") == 0 ||
	    strcmp(raw_path, "/ui_modules_registry.js") == 0 ||
	    strcmp(raw_path, "/usage_modal.js") == 0 ||
	    strcmp(raw_path, "/cantseegravity.wasm") == 0 ||
	    strcmp(raw_path, "/csg_hot.wasm") == 0 ||
	    strcmp(raw_path, "/csg_dusk.wasm") == 0 ||
	    strcmp(raw_path, "/dist_manifest.json") == 0 ||
	    strcmp(raw_path, "/css_integrity.json") == 0) {
		return true;
	}
	return strncmp(raw_path, "/brand/", 7u) == 0 ||
	       strncmp(raw_path, "/pwa/", 5u) == 0 ||
	       strncmp(raw_path, "/ui/", 4u) == 0 ||
	       strncmp(raw_path, "/css/", 5u) == 0 ||
	       strncmp(raw_path, "/assets/", 8u) == 0 ||
	       strncmp(raw_path, "/pristine/", 10u) == 0;
}

static bool is_guest_html_route(const char *raw_path) {
	if (!raw_path) return false;
	return strcmp(raw_path, "/") == 0 ||
	       strcmp(raw_path, "/index.html") == 0 ||
	       strcmp(raw_path, "/plugins") == 0 ||
	       strcmp(raw_path, "/automations") == 0 ||
	       strncmp(raw_path, "/c/", 3u) == 0;
}

static bool is_valid_ws_upgrade_req(const char *method, const char *req_buf) {
	if (!method || strcmp(method, "GET") != 0 || !req_buf) return false;
	const char *line_end = strstr(req_buf, "\r\n");
	if (!line_end || (size_t)(line_end - req_buf) < 8u ||
	    strncmp(line_end - 8, "HTTP/1.1", 8u) != 0) {
		return false;
	}
	char upgrade[64] = "";
	char conn[128] = "";
	char ws_key[128] = "";
	if (!extract_http_header(req_buf, "Upgrade", upgrade, sizeof(upgrade)) ||
	    strcasecmp(upgrade, "websocket") != 0) {
		return false;
	}
	if (!extract_http_header(req_buf, "Connection", conn, sizeof(conn)) ||
	    !http_strcasestr_token(conn, "upgrade")) {
		return false;
	}
	if (!extract_http_header(req_buf, "Sec-WebSocket-Key", ws_key, sizeof(ws_key)) ||
	    ws_key[0] == '\0') {
		return false;
	}
	return true;
}

/* main.js occ issues fetch(wss->https, {credentials:"include", mode:"no-cors"}) before dialing WebSocket. */
static bool is_browser_ws_priming_fetch(const char *method, const char *req_buf) {
	if (!method || strcmp(method, "GET") != 0 || !req_buf) return false;
	char sfm[32] = "";
	char sfd[32] = "";
	char sfs[32] = "";
	if (!extract_http_header(req_buf, "Sec-Fetch-Mode", sfm, sizeof(sfm)) ||
	    strcasecmp(sfm, "no-cors") != 0) {
		return false;
	}
	if (!extract_http_header(req_buf, "Sec-Fetch-Dest", sfd, sizeof(sfd)) ||
	    strcasecmp(sfd, "empty") != 0) {
		return false;
	}
	if (!extract_http_header(req_buf, "Sec-Fetch-Site", sfs, sizeof(sfs)) ||
	    strcasecmp(sfs, "same-origin") != 0) {
		return false;
	}
	return true;
}

static bool fj_is_valid_api_jail_name(const char *name) {
	if (!name || name[0] == '\0' || name[0] == '.') return false;
	return csg_firejail_validate_name(name);
}

static bool fj_validate_existing_project_dir(const char *raw_proj, char *out, size_t cap) {
	if (!raw_proj || raw_proj[0] == '\0' || !out || cap == 0u) return false;
	if (strstr(raw_proj, "..") != NULL) return false;
	if (csg_firejail_expand_tilde(raw_proj, out, cap) != CSG_FJ_OK) return false;
	if (out[0] != '/' || strstr(out, "..") != NULL || !csg_firejail_validate_path(out)) {
		out[0] = '\0';
		return false;
	}
	struct stat pst;
	if (stat(out, &pst) != 0 || !S_ISDIR(pst.st_mode)) {
		out[0] = '\0';
		return false;
	}
	return true;
}

static char g_ls_csrf_token[160] = "";
static char g_ls_bootstrap_token[160] = "";
static bool g_ls_write_discovery = false;
static char g_ls_discovery_path[1024] = "";

static void init_ls_discovery_tokens(void) {
	const char *env_csrf = getenv("CSG_LS_CSRF_TOKEN");
	if (env_csrf && env_csrf[0] != '\0') {
		snprintf(g_ls_csrf_token, sizeof(g_ls_csrf_token), "%s", env_csrf);
	} else {
		gen_hex_token(g_ls_csrf_token, 16u);
	}
	gen_hex_token(g_ls_bootstrap_token, 24u);
}

static bool csg_conv_db_path(char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	const char *env_db = getenv("CSG_CONV_DB");
	if (env_db && env_db[0] == '/' && strlen(env_db) + 1u <= cap) {
		snprintf(out, cap, "%s", env_db);
		return true;
	}
	const char *home = getenv("HOME");
	if (home && home[0] == '/') {
		int n = snprintf(out, cap, "%s/.gemini/antigravity/conversation_summaries.db", home);
		if (n > 0 && (size_t)n < cap) return true;
	}
	snprintf(out, cap, "%s", "/home/dev/.gemini/antigravity/conversation_summaries.db");
	return true;
}

static bool is_json_content_type(const char *ct) {
	if (!ct || ct[0] == '\0') return false;
	while (*ct == ' ' || *ct == '\t') ct++;
	if (strncasecmp(ct, "application/json", 16u) == 0) {
		char nxt = ct[16];
		return (nxt == '\0' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	if (strncasecmp(ct, "application/connect+json", 24u) == 0) {
		char nxt = ct[24];
		return (nxt == '\0' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	return false;
}

static bool is_binary_connectrpc_content_type(const char *ct) {
	if (!ct || ct[0] == '\0') return false;
	while (*ct == ' ' || *ct == '\t') ct++;
	if (strncasecmp(ct, "application/connect+json", 24u) == 0) {
		char nxt = ct[24];
		return (nxt == '\0' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	if (strncasecmp(ct, "application/connect+proto", 25u) == 0) {
		char nxt = ct[25];
		return (nxt == '\0' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	if (strncasecmp(ct, "application/proto", 17u) == 0) {
		char nxt = ct[17];
		return (nxt == '\0' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	if (strncasecmp(ct, "application/grpc", 16u) == 0) {
		char nxt = ct[16];
		return (nxt == '\0' || nxt == '+' || nxt == '-' || nxt == ';' || nxt == ' ' || nxt == '\t');
	}
	return false;
}

static bool pb_skip_field(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
	uint64_t tmp = 0u;
	const uint8_t *ptr = NULL;
	size_t len = 0u;
	switch (wt) {
	case CSG_PB_WIRE_VARINT:
		return csg_pb_read_varint(r, &tmp);
	case CSG_PB_WIRE_I64:
		if (r->len - r->pos < 8u) return false;
		r->pos += 8u;
		return true;
	case CSG_PB_WIRE_LEN:
		return csg_pb_read_bytes(r, &ptr, &len);
	case CSG_PB_WIRE_I32:
		if (r->len - r->pos < 4u) return false;
		r->pos += 4u;
		return true;
	default:
		return false;
	}
}

static bool pb_copy_str(const uint8_t *ptr, size_t len, char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	if (!ptr) {
		out[0] = '\0';
		return false;
	}
	size_t n = len < (cap - 1u) ? len : (cap - 1u);
	memcpy(out, ptr, n);
	out[n] = '\0';
	return n > 0u;
}

static int persist_conv_annotations_db(
	const char *cid,
	bool has_title,
	const char *title,
	bool has_status,
	const char *status_norm
) {
	if (!cid || cid[0] == '\0') return -1;
	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	time_t now_t = time(NULL);
	struct tm now_tm;
	char iso_ts[32] = "";
	gmtime_r(&now_t, &now_tm);
	strftime(iso_ts, sizeof(iso_ts), "%Y-%m-%dT%H:%M:%SZ", &now_tm);
	sqlite3 *db = NULL;
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE, NULL) != SQLITE_OK || !db) {
		if (db) sqlite3_close(db);
		return 503;
	}
	sqlite3_busy_timeout(db, 5000);
	(void)sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
	const char *sql =
		"UPDATE conversation_summaries SET "
		"title = CASE WHEN ? THEN ? ELSE title END, "
		"status = CASE WHEN ? THEN ? ELSE status END, "
		"last_modified_time = ? "
		"WHERE conversation_id = ?;";
	sqlite3_stmt *stmt = NULL;
	int rc = SQLITE_ERROR;
	if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
		sqlite3_bind_int(stmt, 1, has_title ? 1 : 0);
		sqlite3_bind_text(stmt, 2, has_title && title ? title : "", -1, SQLITE_STATIC);
		sqlite3_bind_int(stmt, 3, has_status ? 1 : 0);
		sqlite3_bind_text(stmt, 4, has_status && status_norm ? status_norm : "", -1, SQLITE_STATIC);
		sqlite3_bind_text(stmt, 5, iso_ts, -1, SQLITE_STATIC);
		sqlite3_bind_text(stmt, 6, cid, -1, SQLITE_STATIC);
		rc = sqlite3_step(stmt);
		sqlite3_finalize(stmt);
	}
	sqlite3_close(db);
	return (rc == SQLITE_DONE) ? 200 : 500;
}

static void write_ls_discovery_file(uint16_t port) {
	if (!g_ls_write_discovery || port == 0u) return;
	const char *home = getenv("HOME");
	if (!home || !home[0]) return;
	char dir_gem[960];
	char dir_daem[960];
	char tmp_path[1200];
	int ng = snprintf(dir_gem, sizeof(dir_gem), "%s/.gemini/antigravity", home);
	if (ng <= 0 || (size_t)ng >= sizeof(dir_gem)) return;
	int nd = snprintf(dir_daem, sizeof(dir_daem), "%s/daemon", dir_gem);
	if (nd <= 0 || (size_t)nd >= sizeof(dir_daem)) return;
	(void)mkdir(dir_gem, 0700);
	(void)mkdir(dir_daem, 0700);
	int np = snprintf(g_ls_discovery_path, sizeof(g_ls_discovery_path),
	                  "%s/ls_14b5b8b4e06bc747.json", dir_daem);
	if (np <= 0 || (size_t)np >= sizeof(g_ls_discovery_path)) {
		g_ls_discovery_path[0] = '\0';
		return;
	}
	int nt = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp.%ld",
	                  g_ls_discovery_path, (long)getpid());
	if (nt <= 0 || (size_t)nt >= sizeof(tmp_path)) return;
	char payload[512];
	int pn = snprintf(payload, sizeof(payload),
	                  "{\"pid\":%ld,\"httpsPort\":0,\"httpPort\":%u,"
	                  "\"lspPort\":0,\"lsVersion\":\"2.43.1\",\"csrfToken\":\"%s\"}\n",
	                  (long)getpid(), (unsigned)port, g_ls_csrf_token);
	if (pn <= 0 || (size_t)pn >= sizeof(payload)) return;
	(void)unlink(tmp_path);
	int fd = open(tmp_path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (fd < 0) return;
	ssize_t w = write(fd, payload, (size_t)pn);
	close(fd);
	if (w == pn) {
		(void)rename(tmp_path, g_ls_discovery_path);
	} else {
		(void)unlink(tmp_path);
	}
}

static void remove_ls_discovery_file(void) {
	if (!g_ls_write_discovery || g_ls_discovery_path[0] == '\0') return;
	(void)unlink(g_ls_discovery_path);
	g_ls_discovery_path[0] = '\0';
}

static bool has_valid_bearer_token(const char *req_buf) {
	if (g_orch_api_token[0] == '\0') return false;
	char auth_hdr[256] = "";
	if (!extract_http_header(req_buf, "Authorization", auth_hdr, sizeof(auth_hdr))) {
		return false;
	}
	if (strncasecmp(auth_hdr, "Bearer ", 7u) != 0) return false;
	const char *tok = auth_hdr + 7u;
	while (*tok == ' ' || *tok == '\t') tok++;
	return ct_str_eq(tok, g_orch_api_token);
}

static int count_http_header(const char *req_buf, const char *hdr_end, const char *hdr_name) {
	if (!req_buf || !hdr_name || hdr_name[0] == '\0') return 0;
	size_t nlen = strlen(hdr_name);
	const char *p = req_buf;
	int count = 0;
	while (*p && (!hdr_end || p < hdr_end)) {
		if (!hdr_end && p[0] == '\r' && p[1] == '\n' && p[2] == '\r' && p[3] == '\n') break;
		if ((p == req_buf || p[-1] == '\n') &&
		    strncasecmp(p, hdr_name, nlen) == 0 && p[nlen] == ':') {
			count++;
		}
		p++;
	}
	return count;
}

static bool parse_strict_content_length(
	const char *req_buf,
	const char *hdr_end,
	size_t max_body,
	size_t *out_len,
	const char **out_err
) {
	*out_len = 0u;
	if (out_err) *out_err = NULL;
	int cl_count = count_http_header(req_buf, hdr_end, "Content-Length");
	if (cl_count > 1) {
		if (out_err) *out_err = "duplicate_content_length";
		return false;
	}
	if (cl_count == 0) return true;
	char cl_val[64] = "";
	if (!extract_http_header(req_buf, "Content-Length", cl_val, sizeof(cl_val)) || cl_val[0] == '\0') {
		if (out_err) *out_err = "invalid_content_length";
		return false;
	}
	size_t val = 0u;
	for (size_t i = 0u; cl_val[i] != '\0'; i++) {
		unsigned char c = (unsigned char)cl_val[i];
		if (!isdigit(c)) {
			if (out_err) *out_err = "invalid_content_length";
			return false;
		}
		size_t d = (size_t)(c - '0');
		if (val > (max_body - d) / 10u) {
			if (out_err) *out_err = "content_length_too_large";
			return false;
		}
		val = val * 10u + d;
	}
	*out_len = val;
	return true;
}

static bool has_query_token_param(const char *q) {
	if (!q || q[0] == '\0') return false;
	const char *p = (*q == '?') ? q + 1 : q;
	while (*p) {
		if (strncasecmp(p, "token=", 6u) == 0) return true;
		const char *amp = strchr(p, '&');
		if (!amp) break;
		p = amp + 1;
	}
	return false;
}

static bool is_allowed_ui_port(const char *s) {
	if (!is_digits_port(s)) return false;
	unsigned long p = strtoul(s, NULL, 10);
	if (p == 3000ul || p == 23103ul || p == 23104ul) return true;
	if (g_listen_port > 0u && p == (unsigned long)g_listen_port) return true;
	return false;
}

static bool is_allowed_origin(const char *origin) {
	if (!origin || origin[0] == '\0') return false;
	if (strcmp(origin, "https://cantseegravity.int.eli.gift") == 0) return true;
	if (strcmp(origin, "https://kali.best") == 0) return true;
	if (strcmp(origin, "https://www.kali.best") == 0) return true;
	if (strcmp(origin, "https://elektron-app.pages.dev") == 0) return true;
	if (strcmp(origin, "https://elektron-389.pages.dev") == 0) return true;
	if (strncmp(origin, "http://127.0.0.1:", 17) == 0 && is_allowed_ui_port(origin + 17)) return true;
	if (strncmp(origin, "http://localhost:", 17) == 0 && is_allowed_ui_port(origin + 17)) return true;
	return false;
}

static void set_cors_origin_from_req(const char *req_buf) {
	snprintf(g_cors_origin, sizeof(g_cors_origin), "https://cantseegravity.int.eli.gift");
	g_req_content_type[0] = '\0';
	if (!req_buf) return;
	char cand[128] = "";
	if (extract_http_header(req_buf, "Origin", cand, sizeof(cand)) && is_allowed_origin(cand)) {
		snprintf(g_cors_origin, sizeof(g_cors_origin), "%s", cand);
	}
	(void)extract_http_header(req_buf, "Content-Type", g_req_content_type, sizeof(g_req_content_type));
}

static void send_http(
	int fd,
	int code,
	const char *status_text,
	const char *content_type,
	const uint8_t *body,
	size_t body_len
) {
	char hdr[1280];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 %d %s\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %zu\r\n"
		"Access-Control-Allow-Origin: %s\r\n"
		"Access-Control-Allow-Credentials: true\r\n"
		"Access-Control-Allow-Private-Network: true\r\n"
		"Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\n"
		"Access-Control-Allow-Headers: Content-Type, Authorization, X-CSG-CSRF, Connect-Protocol-Version, x-codeium-csrf-token\r\n"
		"Vary: Origin, Cookie, Authorization\r\n"
		"Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0\r\n"
		"Pragma: no-cache\r\n"
		"Expires: 0\r\n"
		"Surrogate-Control: no-store\r\n"
		"CDN-Cache-Control: no-store\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"%s"
		"\r\n",
		code, status_text, content_type, body_len, g_cors_origin, worker_conn_header()
	);
	if (hlen > 0) {
		send_all_pair(fd, (const uint8_t *)hdr, (size_t)hlen, body, body_len);
	}
}

static void send_options_204(int fd) {
	char hdr[768];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 204 No Content\r\n"
		"Access-Control-Allow-Origin: %s\r\n"
		"Access-Control-Allow-Credentials: true\r\n"
		"Access-Control-Allow-Private-Network: true\r\n"
		"Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\n"
		"Access-Control-Allow-Headers: Content-Type, Authorization, X-CSG-CSRF, Connect-Protocol-Version, x-codeium-csrf-token\r\n"
		"Vary: Origin\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"Content-Length: 0\r\n"
		"Connection: close\r\n"
		"\r\n",
		g_cors_origin
	);
	if (hlen > 0) {
		send_all(fd, (const uint8_t *)hdr, (size_t)hlen);
	}
}

static bool is_valid_sticker_filename(const char *name) {
	if (!name || name[0] == '\0' || name[0] == '.') return false;
	size_t len = strlen(name);
	if (len < 5u || len > 64u) return false;
	for (size_t i = 0u; i < len; i++) {
		unsigned char c = (unsigned char)name[i];
		if (!(isalnum(c) || c == '.' || c == '_' || c == '-')) return false;
		if (c == '.' && i + 1u < len && name[i + 1u] == '.') return false;
	}
	const char *dot = strrchr(name, '.');
	if (!dot || dot == name) return false;
	return strcasecmp(dot, ".gif") == 0 ||
	       strcasecmp(dot, ".png") == 0 ||
	       strcasecmp(dot, ".webp") == 0;
}

static const char *sticker_content_type(const char *name) {
	if (!name) return "application/octet-stream";
	const char *dot = strrchr(name, '.');
	if (!dot) return "application/octet-stream";
	if (strcasecmp(dot, ".png") == 0) return "image/png";
	if (strcasecmp(dot, ".webp") == 0) return "image/webp";
	return "image/gif";
}

static bool resolve_sticker_from_manifest(
	const char *dir,
	const char *sname,
	char *out_name,
	size_t out_cap
) {
	if (!dir || !sname || !out_name || out_cap < 16u) return false;
	out_name[0] = '\0';
	const char *dot = strrchr(sname, '.');
	if (!dot || dot == sname) return false;
	size_t id_len = (size_t)(dot - sname);
	if (id_len == 0u || id_len > 8u) return false;
	for (size_t i = 0u; i < id_len; i++) {
		if (!isdigit((unsigned char)sname[i])) return false;
	}
	char mpath[512];
	int mplen = snprintf(mpath, sizeof(mpath), "%s/stickers.json", dir);
	if (mplen <= 0 || (size_t)mplen >= sizeof(mpath)) return false;
	int mfd = open(mpath, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
	if (mfd < 0) return false;
	struct stat mst;
	if (fstat(mfd, &mst) != 0 || !S_ISREG(mst.st_mode) || mst.st_size <= 0 || mst.st_size > 65536) {
		close(mfd);
		return false;
	}
	char buf[65537];
	size_t total = 0u;
	while (total < (size_t)mst.st_size && total + 1u < sizeof(buf)) {
		ssize_t r = read(mfd, buf + total, sizeof(buf) - 1u - total);
		if (r <= 0) break;
		total += (size_t)r;
	}
	close(mfd);
	buf[total] = '\0';
	char key[24];
	int klen = snprintf(key, sizeof(key), "\"%.*s\"", (int)id_len, sname);
	if (klen <= 0 || (size_t)klen >= sizeof(key)) return false;
	const char *p = strstr(buf, key);
	if (!p) return false;
	const char *brace = strchr(p + klen, '{');
	if (!brace) return false;
	const char *end = strchr(brace, '}');
	if (!end) return false;
	const char *g = strstr(brace, "\"gif\"");
	if (!g || g >= end) return false;
	g = strchr(g + 5, '"');
	if (!g || g >= end) return false;
	g++;
	const char *gend = strchr(g, '"');
	if (!gend || gend >= end) return false;
	size_t glen = (size_t)(gend - g);
	if (glen == 0u || glen >= out_cap) return false;
	memcpy(out_name, g, glen);
	out_name[glen] = '\0';
	if (!is_valid_sticker_filename(out_name)) {
		out_name[0] = '\0';
		return false;
	}
	return true;
}

static int open_sticker_fd(const char *sname, const char **out_ctype) {
	if (!is_valid_sticker_filename(sname)) return -1;
	const char *dirs[2];
	size_t ndirs = 0u;
	char home_dir[512];
	const char *home = getenv("HOME");
	if (home && home[0] != '\0') {
		int hlen = snprintf(home_dir, sizeof(home_dir), "%s/.local/share/antigravity-patch/stickers", home);
		if (hlen > 0 && (size_t)hlen < sizeof(home_dir)) {
			dirs[ndirs++] = home_dir;
		}
	}
	dirs[ndirs++] = "/home/dev/NekoWaifu-gif";

	for (size_t i = 0u; i < ndirs; i++) {
		char spath[640];
		int slen = snprintf(spath, sizeof(spath), "%s/%s", dirs[i], sname);
		if (slen > 0 && (size_t)slen < sizeof(spath)) {
			int fd = open(spath, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
			if (fd >= 0) {
				if (out_ctype) *out_ctype = sticker_content_type(sname);
				return fd;
			}
		}
		char mapped[80];
		if (resolve_sticker_from_manifest(dirs[i], sname, mapped, sizeof(mapped))) {
			slen = snprintf(spath, sizeof(spath), "%s/%s", dirs[i], mapped);
			if (slen > 0 && (size_t)slen < sizeof(spath)) {
				int fd = open(spath, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
				if (fd >= 0) {
					if (out_ctype) *out_ctype = sticker_content_type(mapped);
					return fd;
				}
			}
		}
	}
	return -1;
}

static void send_http_public_cached(
	int fd,
	const char *content_type,
	const uint8_t *body,
	size_t body_len
) {
	char hdr[768];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 200 OK\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %zu\r\n"
		"Access-Control-Allow-Origin: %s\r\n"
		"Access-Control-Allow-Credentials: true\r\n"
		"Access-Control-Allow-Private-Network: true\r\n"
		"Vary: Origin\r\n"
		"Cache-Control: public, max-age=86400\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"%s"
		"\r\n",
		content_type, body_len, g_cors_origin, worker_conn_header()
	);
	if (hlen > 0) {
		send_all_pair(fd, (const uint8_t *)hdr, (size_t)hlen, body, body_len);
	}
}

static void clamp_snprintf_pos(size_t *pos, size_t cap, int n);

static void send_json(int fd, int code, const char *status_text, const char *json) {
	send_http(fd, code, status_text, "application/json; charset=utf-8",
	          (const uint8_t *)json, strlen(json));
}

static bool extract_json_str(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t') q++;
		if (*q != ':') {
			p += (size_t)nlen;
			continue;
		}
		p = q + 1;
		while (*p == ' ' || *p == '\t') p++;
		if (*p != '"') return false;
		p++;
		size_t w = 0u;
		while (*p && *p != '"') {
			char c = *p++;
			if (c == '\\' && *p) {
				char esc = *p++;
				if (esc == 'n') c = '\n';
				else if (esc == 'r') c = '\r';
				else if (esc == 't') c = '\t';
				else c = esc;
			}
			if (w + 1u < cap) out[w++] = c;
		}
		out[w] = '\0';
		return *p == '"';
	}
	return false;
}

static bool extract_json_obj(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap < 3u) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = strstr(json, needle);
	if (!p) {
		snprintf(out, cap, "{}");
		return true;
	}
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == ':') p++;
	if (*p != '{') {
		snprintf(out, cap, "{}");
		return true;
	}
	int depth = 0;
	bool in_str = false;
	size_t w = 0u;
	while (*p) {
		char c = *p++;
		if (w + 1u < cap) out[w++] = c;
		if (in_str) {
			if (c == '\\' && *p) {
				if (w + 1u < cap) out[w++] = *p;
				p++;
			} else if (c == '"') {
				in_str = false;
			}
			continue;
		}
		if (c == '"') in_str = true;
		else if (c == '{') depth++;
		else if (c == '}') {
			depth--;
			if (depth == 0) break;
		}
	}
	out[w] = '\0';
	return depth == 0;
}

static size_t json_escape_into(const char *src, char *dst, size_t cap) {
	static const char hex[] = "0123456789abcdef";
	size_t w = 0u;
	if (!dst || cap == 0u) return 0u;
#ifdef CSG_HAVE_ASM
	if (!src) {
		dst[0] = '\0';
		return 0u;
	}
	size_t slen = strlen(src);
	size_t pos = 0u;
	while (pos < slen) {
		size_t safe = csg_asm_json_scan_safe((const uint8_t *)(src + pos), slen - pos);
		if (safe > 0u) {
			size_t avail = (w + 1u < cap) ? (cap - 1u - w) : 0u;
			size_t copy = (safe < avail) ? safe : avail;
			if (copy > 0u) {
				memcpy(dst + w, src + pos, copy);
				w += copy;
				pos += copy;
			}
			if (copy < safe || pos >= slen) break;
		}
		unsigned char c = (unsigned char)src[pos++];
		if (c == '"' || c == '\\') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = (char)c;
		} else if (c == '\n') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'n';
		} else if (c == '\r') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'r';
		} else if (c == '\t') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 't';
		} else if (c == '\b') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'b';
		} else if (c == '\f') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'f';
		} else {
			if (w + 7u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'u';
			dst[w++] = '0';
			dst[w++] = '0';
			dst[w++] = hex[(c >> 4) & 0x0fu];
			dst[w++] = hex[c & 0x0fu];
		}
	}
#else
	for (const char *p = src ? src : ""; *p; p++) {
		unsigned char c = (unsigned char)*p;
		if (c == '"' || c == '\\') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = (char)c;
		} else if (c == '\n') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'n';
		} else if (c == '\r') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'r';
		} else if (c == '\t') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 't';
		} else if (c == '\b') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'b';
		} else if (c == '\f') {
			if (w + 3u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'f';
		} else if (c < 0x20u) {
			if (w + 7u > cap) break;
			dst[w++] = '\\';
			dst[w++] = 'u';
			dst[w++] = '0';
			dst[w++] = '0';
			dst[w++] = hex[(c >> 4) & 0x0fu];
			dst[w++] = hex[c & 0x0fu];
		} else {
			if (w + 2u > cap) break;
			dst[w++] = (char)c;
		}
	}
#endif
	dst[w] = '\0';
	return w;
}

static const char k_agy_feature_marker[] = "ANTIGRAVITY_SERVER_CSRF_TOKEN";

static void normalize_rfc3339(const char *in, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!in || in[0] == '\0') return;
	size_t n = snprintf(out, cap, "%s", in);
	if (n >= cap) n = cap - 1u;
	if (n >= 19u && out[10] == ' ') {
		out[10] = 'T';
	}
	bool has_tz = false;
	for (size_t i = 19u; i < n; i++) {
		if (out[i] == 'Z' || out[i] == 'z' || out[i] == '+' || out[i] == '-') {
			has_tz = true;
			break;
		}
	}
	if (!has_tz && n >= 19u && n + 1u < cap) {
		out[n++] = 'Z';
		out[n] = '\0';
	}
}

static void normalize_cascade_status(const char *in, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	if (!in || in[0] == '\0') {
		snprintf(out, cap, "CASCADE_RUN_STATUS_IDLE");
		return;
	}
	if (strncmp(in, "CASCADE_RUN_STATUS_", 19) == 0) {
		snprintf(out, cap, "%s", in);
		return;
	}
	if (strcasecmp(in, "IDLE") == 0) {
		snprintf(out, cap, "CASCADE_RUN_STATUS_IDLE");
	} else if (strcasecmp(in, "RUNNING") == 0) {
		snprintf(out, cap, "CASCADE_RUN_STATUS_RUNNING");
	} else if (strcasecmp(in, "CANCELING") == 0 || strcasecmp(in, "CANCELLING") == 0) {
		snprintf(out, cap, "CASCADE_RUN_STATUS_CANCELING");
	} else if (strcasecmp(in, "BUSY") == 0) {
		snprintf(out, cap, "CASCADE_RUN_STATUS_BUSY");
	} else if (strcasecmp(in, "UNSPECIFIED") == 0) {
		snprintf(out, cap, "CASCADE_RUN_STATUS_UNSPECIFIED");
	} else {
		snprintf(out, cap, "%s", in);
	}
}

static size_t format_workspace_uris_json(const char *ws, char *out, size_t cap) {
	if (!out || cap < 3u) return 0u;
	if (!ws) {
		snprintf(out, cap, "[]");
		return 2u;
	}
	while (*ws == ' ' || *ws == '\t' || *ws == '\r' || *ws == '\n') ws++;
	if (*ws == '\0') {
		snprintf(out, cap, "[]");
		return 2u;
	}
	if (*ws == '[') {
		size_t wlen = strlen(ws);
		while (wlen > 0u && (ws[wlen - 1u] == ' ' || ws[wlen - 1u] == '\t' ||
		                     ws[wlen - 1u] == '\r' || ws[wlen - 1u] == '\n')) {
			wlen--;
		}
		if (wlen >= 2u && ws[wlen - 1u] == ']' && wlen < cap) {
			memcpy(out, ws, wlen);
			out[wlen] = '\0';
			return wlen;
		}
	}
	size_t pos = 0u;
	out[pos++] = '[';
	int items = 0;
	const char *p = ws;
	while (*p && pos + 8u < cap) {
		while (*p == ' ' || *p == '\t' || *p == ',') p++;
		if (*p == '\0') break;
		const char *end = p;
		while (*end && *end != ',') end++;
		const char *trim = end;
		while (trim > p && (trim[-1] == ' ' || trim[-1] == '\t')) trim--;
		if (trim > p) {
			char seg[512];
			size_t slen = (size_t)(trim - p);
			if (slen >= sizeof(seg)) slen = sizeof(seg) - 1u;
			memcpy(seg, p, slen);
			seg[slen] = '\0';
			char eseg[640];
			json_escape_into(seg, eseg, sizeof(eseg));
			int w = snprintf(out + pos, cap - pos, "%s\"%s\"", items ? "," : "", eseg);
			if (w > 0 && pos + (size_t)w < cap) {
				pos += (size_t)w;
				items++;
			}
		}
		p = end;
	}
	if (pos + 2u <= cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	} else {
		snprintf(out, cap, "[]");
		return 2u;
	}
	return pos;
}

static bool extract_json_str_or_array(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap == 0u) return false;
	if (extract_json_str(json, key, out, cap)) return true;
	out[0] = '\0';
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t') q++;
		if (*q != ':') {
			p += (size_t)nlen;
			continue;
		}
		p = q + 1;
		while (*p == ' ' || *p == '\t') p++;
		if (*p != '[') return false;
		int depth = 0;
		bool in_str = false;
		size_t w = 0u;
		while (*p) {
			char c = *p++;
			if (w + 1u < cap) out[w++] = c;
			if (in_str) {
				if (c == '\\' && *p) {
					if (w + 1u < cap) out[w++] = *p;
					p++;
				} else if (c == '"') {
					in_str = false;
				}
				continue;
			}
			if (c == '"') in_str = true;
			else if (c == '[') depth++;
			else if (c == ']') {
				depth--;
				if (depth == 0) break;
			}
		}
		out[w] = '\0';
		return depth == 0;
	}
	return false;
}

static bool extract_query_param(const char *query, const char *key, char *out, size_t cap) {
	if (!query || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	size_t klen = strlen(key);
	const char *p = query;
	while (*p) {
		if (strncmp(p, key, klen) == 0 && p[klen] == '=') {
			p += klen + 1u;
			size_t w = 0u;
			while (*p && *p != '&' && w + 1u < cap) out[w++] = *p++;
			out[w] = '\0';
			return w > 0u;
		}
		p = strchr(p, '&');
		if (!p) break;
		p++;
	}
	return false;
}

/* =========================================================================
 * Browser Viewer Actuator State (browserViewerHandler.js:48-50)
 *   max_sessions = 4, ttl_ms = 30000, constant-time control_token
 * ========================================================================= */

typedef struct {
	bool     active;
	char     session_id[40];
	char     control_token[65];
	char     mode[16]; /* "local" or "remote-ssh" */
	char     lease_holder[16]; /* "devbox", "agent", or "user" */
	char     url[256];
	uint64_t expires_ms;
	uint32_t frame_seq;
	uint32_t lease_seq;
	uint32_t input_events;
	uint16_t width;
	uint16_t height;
	int32_t  cursor_x;
	int32_t  cursor_y;
} csg_bv_session_t;

static csg_bv_session_t g_bv_sessions[CSG_BV_MAX_SESSIONS];
static _Atomic uint32_t g_bv_active_cnt = 0u;

static void bv_reap_expired(uint64_t now_ms) {
	uint32_t c = 0u;
	for (size_t i = 0u; i < CSG_BV_MAX_SESSIONS; i++) {
		if (g_bv_sessions[i].active && now_ms > g_bv_sessions[i].expires_ms) {
			memset(&g_bv_sessions[i], 0, sizeof(g_bv_sessions[i]));
		}
		if (g_bv_sessions[i].active) c++;
	}
	atomic_store_explicit(&g_bv_active_cnt, c, memory_order_relaxed);
}

static csg_bv_session_t *bv_find_session(const char *sid) {
	if (!sid || sid[0] == '\0') return NULL;
	for (size_t i = 0u; i < CSG_BV_MAX_SESSIONS; i++) {
		if (g_bv_sessions[i].active && strcmp(g_bv_sessions[i].session_id, sid) == 0) {
			return &g_bv_sessions[i];
		}
	}
	return NULL;
}

static uint32_t bv_active_count(void) {
	uint32_t c = 0u;
	for (size_t i = 0u; i < CSG_BV_MAX_SESSIONS; i++) {
		if (g_bv_sessions[i].active) c++;
	}
	atomic_store_explicit(&g_bv_active_cnt, c, memory_order_relaxed);
	return c;
}

static bool bv_url_allowed(const char *url) {
	if (!url || url[0] == '\0') return false;
	return strncmp(url, "https://", 8) == 0 ||
	       strncmp(url, "http://", 7) == 0 ||
	       strcmp(url, "about:blank") == 0;
}

/* =========================================================================
 * Real Filesystem Scanners (zero hardcoded lists)
 * ========================================================================= */

static bool parse_annotation_pbtxt(
	const char *conv_id,
	bool *out_pinned,
	char *out_title,
	size_t title_cap,
	int64_t *out_view_sec
) {
	if (out_pinned) *out_pinned = false;
	if (out_title && title_cap > 0u) out_title[0] = '\0';
	if (out_view_sec) *out_view_sec = 0;
	if (!conv_id || conv_id[0] == '\0') return false;
	char apath[384];
	snprintf(apath, sizeof(apath),
	         "/home/dev/.gemini/antigravity/annotations/%.120s.pbtxt", conv_id);
	FILE *f = fopen(apath, "rb");
	if (!f) return false;
	char buf[4096];
	size_t n = fread(buf, 1u, sizeof(buf) - 1u, f);
	fclose(f);
	buf[n] = '\0';

	const char *pp = strstr(buf, "pinned:");
	if (pp) {
		pp += 7;
		while (*pp == ' ' || *pp == '\t') pp++;
		if (strncmp(pp, "true", 4) == 0 && out_pinned) {
			*out_pinned = true;
		}
	}

	const char *tp = strstr(buf, "title:");
	if (tp && out_title && title_cap > 1u) {
		tp += 6;
		while (*tp == ' ' || *tp == '\t') tp++;
		if (*tp == '"') {
			tp++;
			size_t w = 0u;
			while (*tp && *tp != '"' && w + 1u < title_cap) {
				if (*tp == '\\' && tp[1]) tp++;
				out_title[w++] = *tp++;
			}
			out_title[w] = '\0';
		}
	}

	const char *vp = strstr(buf, "last_user_view_time:");
	if (vp && out_view_sec) {
		const char *sp = strstr(vp, "seconds:");
		if (sp) {
			sp += 8;
			while (*sp == ' ' || *sp == '\t') sp++;
			*out_view_sec = (int64_t)strtoll(sp, NULL, 10);
		}
	}
	return true;
}

static size_t render_projects_json(char *out, size_t cap) {
	const char *pdir = "/home/dev/.gemini/config/projects";
	DIR *d = opendir(pdir);
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"source\":\"antigravity_projects\",\"root\":\"%s\",\"projects\":[", pdir);
	uint32_t count = 0u;
	if (d) {
		struct dirent *ent;
		while ((ent = readdir(d)) != NULL && pos + 512u < cap) {
			size_t nlen = strlen(ent->d_name);
			if (nlen < 6u || strcmp(ent->d_name + nlen - 5u, ".json") != 0) continue;
			if (strcmp(ent->d_name, "default-cli-project.json") == 0) continue;
			char fpath[448];
			snprintf(fpath, sizeof(fpath), "%s/%s", pdir, ent->d_name);
			FILE *f = fopen(fpath, "rb");
			if (!f) continue;
			char jbuf[4096];
			size_t jn = fread(jbuf, 1u, sizeof(jbuf) - 1u, f);
			fclose(f);
			jbuf[jn] = '\0';
			/* Skip workspace-only entries */
			if (strstr(jbuf, "\"isWorkspaceOnly\": true") != NULL ||
			    strstr(jbuf, "\"isWorkspaceOnly\":true") != NULL) {
				continue;
			}
			char pid[96] = "", pname[128] = "", furi[256] = "", branch[64] = "main";
			extract_json_str(jbuf, "id", pid, sizeof(pid));
			extract_json_str(jbuf, "name", pname, sizeof(pname));
			extract_json_str(jbuf, "folderUri", furi, sizeof(furi));
			if (!extract_json_str(jbuf, "defaultBranch", branch, sizeof(branch)) || branch[0] == '\0') {
				snprintf(branch, sizeof(branch), "main");
			}
			if (pname[0] == '\0' || strchr(pname, '/') != NULL) continue;
			const char *fs_path = (strncmp(furi, "file://", 7) == 0) ? (furi + 7) : furi;
			char epid[128], epname[192], efuri[320], epath[320], ebr[96];
			json_escape_into(pid, epid, sizeof(epid));
			json_escape_into(pname, epname, sizeof(epname));
			json_escape_into(furi, efuri, sizeof(efuri));
			json_escape_into(fs_path, epath, sizeof(epath));
			json_escape_into(branch, ebr, sizeof(ebr));
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos,
				"%s{\"id\":\"%s\",\"name\":\"%s\",\"folder_uri\":\"%s\","
				"\"path\":\"%s\",\"default_branch\":\"%s\"}",
				count ? "," : "", epid, epname, efuri, epath, ebr
			));
			count++;
		}
		closedir(d);
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static bool is_uuid_like(const char *s) {
	if (!s) return false;
	size_t n = strlen(s);
	if (n != 36u) return false;
	for (size_t i = 0u; i < 36u; i++) {
		if (i == 8u || i == 13u || i == 18u || i == 23u) {
			if (s[i] != '-') return false;
		} else if (!isxdigit((unsigned char)s[i])) {
			return false;
		}
	}
	return true;
}

static void extract_first_user_snippet(const char *conv_id, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!conv_id || conv_id[0] == '\0') return;
	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "/home/dev/.gemini/antigravity/brain/%.80s/.system_generated/logs/transcript.jsonl",
	         conv_id);
	FILE *f = fopen(tpath, "rb");
	if (!f) return;
	char *line_buf = (char *)malloc(8192u);
	if (!line_buf) {
		fclose(f);
		return;
	}
	int checked = 0;
	while (fgets(line_buf, 8192, f) && checked < 25) {
		checked++;
		if (strstr(line_buf, "\"USER_INPUT\"") == NULL) continue;
		char raw_c[1024] = "";
		if (extract_json_str(line_buf, "content", raw_c, sizeof(raw_c)) && raw_c[0] != '\0') {
			const char *p = raw_c;
			const char *tag = strstr(p, "<USER_REQUEST>");
			if (tag) p = tag + 14;
			while (*p == '\n' || *p == '\r' || *p == ' ' || *p == '\t') p++;
			size_t w = 0u;
			while (*p && *p != '\n' && *p != '\r' && *p != '<' && w + 1u < cap && w < 72u) {
				out[w++] = *p++;
			}
			while (w > 0u && (out[w - 1u] == ' ' || out[w - 1u] == '\t')) w--;
			out[w] = '\0';
			if (out[0] != '\0') break;
		}
	}
	free(line_buf);
	fclose(f);
}

static bool status_is_running(const char *st) {
	if (!st || st[0] == '\0') return false;
	return strstr(st, "RUNNING") != NULL || strstr(st, "running") != NULL;
}

static int64_t parse_iso8601_utc_ms(const char *iso) {
	if (!iso || strlen(iso) < 19u) return 0;
	int y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0;
	if (sscanf(iso, "%4d-%2d-%2d%*c%2d:%2d:%2d", &y, &mo, &d, &h, &mi, &s) != 6) {
		return 0;
	}
	if (y < 1970 || mo < 1 || mo > 12 || d < 1 || d > 31) return 0;
	int64_t yr = (int64_t)y - (mo <= 2 ? 1 : 0);
	int64_t era = (yr >= 0 ? yr : yr - 399) / 400;
	int64_t yoe = yr - era * 400;
	int64_t doy = (153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5 + d - 1;
	int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
	int64_t days = era * 146097 + doe - 719468;
	int64_t secs = days * 86400 + (int64_t)h * 3600 + (int64_t)mi * 60 + (int64_t)s;
	return secs * 1000;
}

static bool extract_bounded_json_str(
	const char *start,
	const char *end,
	const char *key,
	char *out,
	size_t cap
) {
	if (!start || !end || end <= start || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = start;
	while (p + (size_t)nlen < end) {
		const char *hit = strstr(p, needle);
		if (!hit || hit >= end) return false;
		const char *q = hit + (size_t)nlen;
		while (q < end && (*q == ' ' || *q == '\t')) q++;
		if (q >= end || *q != ':') {
			p = hit + (size_t)nlen;
			continue;
		}
		q++;
		while (q < end && (*q == ' ' || *q == '\t')) q++;
		if (q >= end || *q != '"') {
			p = hit + (size_t)nlen;
			continue;
		}
		q++;
		size_t w = 0u;
		while (q < end && *q != '"') {
			char c = *q++;
			if (c == '\\' && q < end) {
				char esc = *q++;
				if (esc == 'n') c = '\n';
				else if (esc == 'r') c = '\r';
				else if (esc == 't') c = '\t';
				else c = esc;
			}
			if (w + 1u < cap) out[w++] = c;
		}
		out[w] = '\0';
		return (q < end && *q == '"');
	}
	return false;
}

static bool extract_bounded_json_int(
	const char *start,
	const char *end,
	const char *key,
	int *out_val
) {
	if (!start || !end || end <= start || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = start;
	while (p + (size_t)nlen < end) {
		const char *hit = strstr(p, needle);
		if (!hit || hit >= end) return false;
		const char *q = hit + (size_t)nlen;
		while (q < end && (*q == ' ' || *q == '\t')) q++;
		if (q >= end || *q != ':') {
			p = hit + (size_t)nlen;
			continue;
		}
		q++;
		while (q < end && (*q == ' ' || *q == '\t' || *q == '"')) q++;
		if (q >= end) return false;
		if (*q == '-' || (*q >= '0' && *q <= '9')) {
			char nbuf[32];
			size_t w = 0u;
			while (q < end && (*q == '-' || (*q >= '0' && *q <= '9')) && w + 1u < sizeof(nbuf)) {
				nbuf[w++] = *q++;
			}
			nbuf[w] = '\0';
			*out_val = atoi(nbuf);
			return true;
		}
		p = hit + (size_t)nlen;
	}
	return false;
}

static bool extract_bounded_json_bool(
	const char *start,
	const char *end,
	const char *key,
	bool *out_val
) {
	if (!start || !end || end <= start || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = start;
	while (p + (size_t)nlen < end) {
		const char *hit = strstr(p, needle);
		if (!hit || hit >= end) return false;
		const char *q = hit + (size_t)nlen;
		while (q < end && (*q == ' ' || *q == '\t')) q++;
		if (q >= end || *q != ':') {
			p = hit + (size_t)nlen;
			continue;
		}
		q++;
		while (q < end && (*q == ' ' || *q == '\t' || *q == '"')) q++;
		if (q + 4 <= end && strncmp(q, "true", 4u) == 0) {
			*out_val = true;
			return true;
		}
		if (q + 5 <= end && strncmp(q, "false", 5u) == 0) {
			*out_val = false;
			return true;
		}
		p = hit + (size_t)nlen;
	}
	return false;
}

static void clean_single_line_label(char *s, size_t max_len) {
	if (!s) return;
	/* Unquote surrounding JSON-stringified quotes if present */
	size_t len = strlen(s);
	if (len >= 2u && s[0] == '"' && s[len - 1u] == '"') {
		size_t w = 0u;
		for (size_t i = 1u; i + 1u < len; i++) {
			if (s[i] == '\\' && i + 2u < len) {
				char nxt = s[i + 1u];
				if (nxt == '"' || nxt == '\\' || nxt == '/') {
					s[w++] = nxt;
					i++;
					continue;
				}
				if (nxt == 'n' || nxt == 'r' || nxt == 't') {
					s[w++] = ' ';
					i++;
					continue;
				}
			}
			s[w++] = s[i];
		}
		s[w] = '\0';
	} else {
		if (len > 0u && s[len - 1u] == '"') s[--len] = '\0';
		if (len > 0u && s[0] == '"') memmove(s, s + 1u, len);
	}
	/* Collapse whitespace and trim */
	size_t r = 0u, w = 0u;
	bool prev_sp = true;
	while (s[r] != '\0') {
		unsigned char c = (unsigned char)s[r++];
		if (c == '\n' || c == '\r' || c == '\t' || c == ' ') {
			if (!prev_sp && w < max_len) {
				s[w++] = ' ';
				prev_sp = true;
			}
		} else if (c >= 0x20u && c != 0x7fu) {
			if (w < max_len) {
				s[w++] = (char)c;
				prev_sp = false;
			}
		}
	}
	while (w > 0u && s[w - 1u] == ' ') w--;
	s[w] = '\0';
}

static bool extract_clean_focus_basename(const char *line, char *out, size_t cap) {
	if (!line || !out || cap == 0u) return false;
	out[0] = '\0';
	char pbuf[256] = "";
	if (!extract_json_str(line, "Path", pbuf, sizeof(pbuf)) || pbuf[0] == '\0') {
		/* Handle escaped JSON inside tool arguments: \"Path\":\"/a/b/foo.ts\" */
		const char *p = strstr(line, "\\\"Path\\\"");
		if (!p) return false;
		p += 8;
		while (*p == ' ' || *p == '\t' || *p == ':') p++;
		if (p[0] == '\\' && p[1] == '"') {
			p += 2;
		} else if (*p == '"') {
			p++;
		} else {
			return false;
		}
		size_t w = 0u;
		while (*p) {
			if (p[0] == '\\' && p[1] == '"') break;
			if (*p == '"') break;
			char c = *p++;
			if (c == '\\' && *p) {
				char esc = *p++;
				if (esc == 'n') c = '\n';
				else if (esc == 'r') c = '\r';
				else if (esc == 't') c = '\t';
				else c = esc;
			}
			if (w + 1u < sizeof(pbuf)) pbuf[w++] = c;
		}
		pbuf[w] = '\0';
		if (pbuf[0] == '\0') return false;
	}
	const char *base = strrchr(pbuf, '/');
	base = base ? (base + 1) : pbuf;
	while (*base == '"' || *base == '\'' || *base == '\\' ||
	       *base == ' ' || *base == '\t' || *base == '\r' || *base == '\n') {
		base++;
	}
	size_t len = strlen(base);
	while (len > 0u) {
		char tc = base[len - 1u];
		if (tc == '"' || tc == '\'' || tc == '\\' || tc == ',' ||
		    tc == '}' || tc == ']' || tc == ' ' || tc == '\t' ||
		    tc == '\r' || tc == '\n') {
			len--;
		} else {
			break;
		}
	}
	if (len == 0u) return false;
	if (len >= cap) len = cap - 1u;
	memcpy(out, base, len);
	out[len] = '\0';
	return true;
}

static bool derive_step_focus_from_line(const char *line, char *out, size_t cap) {
	if (!line || !out || cap == 0u) return false;
	out[0] = '\0';
	const char *tc = strstr(line, "\"tool_calls\"");
	if (tc) {
		const char *lb = strchr(tc, '[');
		if (lb) {
			/* Find the last non-update_focus tool call object in tool_calls */
			int depth = 0;
			bool in_str = false;
			const char *p = lb;
			const char *arr_end = NULL;
			for (; *p; p++) {
				if (*p == '"') {
					size_t bs = 0u;
					for (const char *b = p; b > lb && b[-1] == '\\'; b--) bs++;
					if ((bs & 1u) == 0u) in_str = !in_str;
				} else if (!in_str) {
					if (*p == '[') depth++;
					else if (*p == ']') {
						depth--;
						if (depth == 0) {
							arr_end = p;
							break;
						}
					}
				}
			}
			if (!arr_end) arr_end = lb + strlen(lb);
			const char *last_obj_s = NULL;
			const char *last_obj_e = NULL;
			char last_tname[64] = "";
			const char *scan = lb + 1;
			while (scan < arr_end) {
				while (scan < arr_end && *scan != '{') scan++;
				if (scan >= arr_end) break;
				const char *os = scan;
				int od = 0;
				bool ois = false;
				const char *oe = os;
				for (; oe < arr_end; oe++) {
					if (*oe == '"') {
						size_t bs = 0u;
						for (const char *b = oe; b > os && b[-1] == '\\'; b--) bs++;
						if ((bs & 1u) == 0u) ois = !ois;
					} else if (!ois) {
						if (*oe == '{') od++;
						else if (*oe == '}') {
							od--;
							if (od == 0) {
								oe++;
								break;
							}
						}
					}
				}
				if (od != 0) break;
				char tn[64] = "";
				if (extract_bounded_json_str(os, oe, "name", tn, sizeof(tn))) {
					clean_single_line_label(tn, sizeof(tn) - 1u);
					if (tn[0] != '\0' && strcmp(tn, "update_focus") != 0) {
						last_obj_s = os;
						last_obj_e = oe;
						snprintf(last_tname, sizeof(last_tname), "%s", tn);
					}
				}
				scan = oe;
			}
			if (last_obj_s && last_obj_e && last_tname[0] != '\0') {
				char detail[144] = "";
				if (!extract_bounded_json_str(last_obj_s, last_obj_e, "toolSummary", detail, sizeof(detail)) || detail[0] == '\0') {
					if (!extract_bounded_json_str(last_obj_s, last_obj_e, "Description", detail, sizeof(detail)) || detail[0] == '\0') {
						if (strcmp(last_tname, "run_command") == 0) {
							extract_bounded_json_str(last_obj_s, last_obj_e, "CommandLine", detail, sizeof(detail));
						}
					}
				}
				if (detail[0] != '\0') {
					clean_single_line_label(detail, 88u);
					if (detail[0] != '\0') {
						if (strncasecmp(detail, "Running ", 8u) == 0) {
							snprintf(out, cap, "%.128s", detail);
						} else {
							snprintf(out, cap, "Running %.120s", detail);
						}
						return true;
					}
				}
				if (strcmp(last_tname, "read_file") == 0) {
					char pbuf[256] = "";
					if (extract_bounded_json_str(last_obj_s, last_obj_e, "Path", pbuf, sizeof(pbuf))) {
						clean_single_line_label(pbuf, sizeof(pbuf) - 1u);
						const char *base = strrchr(pbuf, '/');
						base = base ? (base + 1) : pbuf;
						if (base[0] != '\0') {
							snprintf(out, cap, "Reading %.120s", base);
							return false;
						}
					}
					snprintf(out, cap, "Reading file");
					return false;
				}
				if (strcmp(last_tname, "edit_file") == 0 || strcmp(last_tname, "write_file") == 0) {
					char pbuf[256] = "";
					if (extract_bounded_json_str(last_obj_s, last_obj_e, "Path", pbuf, sizeof(pbuf))) {
						clean_single_line_label(pbuf, sizeof(pbuf) - 1u);
						const char *base = strrchr(pbuf, '/');
						base = base ? (base + 1) : pbuf;
						if (base[0] != '\0') {
							snprintf(out, cap, "Editing %.120s", base);
							return false;
						}
					}
					snprintf(out, cap, "Editing file");
					return false;
				}
				if (strcmp(last_tname, "run_command") == 0) {
					snprintf(out, cap, "Running command");
					return false;
				}
				if (strcmp(last_tname, "search_web") == 0) {
					snprintf(out, cap, "Searching web");
					return false;
				}
				if (strcmp(last_tname, "post_message") == 0 ||
				    strcmp(last_tname, "read_board") == 0 ||
				    strcmp(last_tname, "swarm") == 0) {
					snprintf(out, cap, "Exploring");
					return false;
				}
			}
		}
	}
	if (strstr(line, "\"read_file\"") != NULL) {
		char base[128] = "";
		if (extract_clean_focus_basename(line, base, sizeof(base))) {
			snprintf(out, cap, "Reading %.120s", base);
			return false;
		}
		snprintf(out, cap, "Reading file");
	} else if (strstr(line, "\"edit_file\"") != NULL || strstr(line, "\"write_file\"") != NULL) {
		char base[128] = "";
		if (extract_clean_focus_basename(line, base, sizeof(base))) {
			snprintf(out, cap, "Editing %.120s", base);
			return false;
		}
		snprintf(out, cap, "Editing file");
	} else if (strstr(line, "\"run_command\"") != NULL) {
		snprintf(out, cap, "Running command");
	} else if (strstr(line, "\"search_web\"") != NULL) {
		snprintf(out, cap, "Searching web");
	} else if (strstr(line, "\"post_message\"") != NULL ||
	           strstr(line, "\"read_board\"") != NULL ||
	           strstr(line, "\"swarm\"") != NULL) {
		snprintf(out, cap, "Exploring");
	} else if (strstr(line, "\"thinking\":") != NULL) {
		snprintf(out, cap, "Thinking");
	}
	return false;
}

static const char *get_brain_root_dir(void);

static void inspect_transcript_live(
	const char *conv_id,
	bool *out_recent_active,
	int64_t *out_turn_started_ms,
	int64_t *out_step_started_ms,
	char *out_focus,
	size_t focus_cap,
	char *out_status_msg,
	size_t smsg_cap
) {
	if (out_recent_active) *out_recent_active = false;
	if (out_turn_started_ms) *out_turn_started_ms = 0;
	if (out_step_started_ms) *out_step_started_ms = 0;
	if (out_focus && focus_cap > 0u) out_focus[0] = '\0';
	if (out_status_msg && smsg_cap > 0u) out_status_msg[0] = '\0';
	if (!conv_id || conv_id[0] == '\0') return;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat st;
	if (stat(tpath, &st) != 0 || st.st_size <= 0) return;

	int64_t now_sec = (int64_t)time(NULL);
	int64_t age_sec = now_sec - (int64_t)st.st_mtime;
	bool need_detail = (out_turn_started_ms != NULL || out_step_started_ms != NULL ||
	                    out_focus != NULL || out_status_msg != NULL);
	if (!need_detail && (age_sec < 0 || age_sec > 20)) return;

	FILE *f = fopen(tpath, "rb");
	if (!f) return;

	const size_t live_tail_cap = 65536u;
	char *live_tail = (char *)malloc(live_tail_cap);
	if (!live_tail) {
		fclose(f);
		return;
	}
	long fsize = (long)st.st_size;
	if (fsize <= 0) {
		free(live_tail);
		fclose(f);
		return;
	}
	long win = (long)(live_tail_cap - 1u);
	long start_off = (fsize > win) ? (fsize - win) : 0;
	if (start_off > 0 && fseek(f, start_off, SEEK_SET) != 0) {
		free(live_tail);
		fclose(f);
		return;
	}
	long diff = fsize - start_off;
	size_t to_read = (diff > 0) ? (size_t)diff : 0u;
	if (to_read >= live_tail_cap) to_read = live_tail_cap - 1u;
	size_t got = (to_read > 0u) ? fread(live_tail, 1u, to_read, f) : 0u;
	live_tail[got] = '\0';
	fclose(f);

	size_t cursor = got;
	while (cursor > 0u && (live_tail[cursor - 1u] == '\n' || live_tail[cursor - 1u] == '\r')) {
		cursor--;
	}

	const size_t line_buf_cap = 32768u;
	char *line_buf = (char *)malloc(line_buf_cap);
	if (!line_buf) {
		free(live_tail);
		return;
	}
	bool checked_last = false;
	bool turn_in_progress = false;
	bool found_focus = false;
	bool found_user_turn = false;
	bool saw_tool_call = false;
	bool saw_compacting = false;
	int64_t newest_step_ms = 0;
	int64_t last_step_ms = 0;
	int64_t compact_step_ms = 0;
	int64_t active_step_ms = 0;
	bool derived_is_specific_tool = false;
	char derived_focus[160] = "";
	int scanned = 0;

	while (cursor > 0u && scanned < 60) {
		size_t line_end = cursor;
		size_t line_start = cursor;
		while (line_start > 0u && live_tail[line_start - 1u] != '\n') {
			line_start--;
		}
		if (line_start == 0u && start_off > 0) break;

		size_t llen = line_end - line_start;
		if (llen > 2u) {
			scanned++;
			size_t copy_n = llen < (line_buf_cap - 1u) ? llen : (line_buf_cap - 1u);
			memcpy(line_buf, live_tail + line_start, copy_n);
			line_buf[copy_n] = '\0';

			char ttype[32] = "";
			char tstatus[32] = "";
			char created_at[48] = "";
			extract_json_str(line_buf, "type", ttype, sizeof(ttype));
			extract_json_str(line_buf, "status", tstatus, sizeof(tstatus));
			extract_json_str(line_buf, "created_at", created_at, sizeof(created_at));
			int64_t step_ms = parse_iso8601_utc_ms(created_at);
			if (step_ms > 0) {
				if (newest_step_ms == 0) newest_step_ms = step_ms;
				last_step_ms = step_ms;
			}

			bool has_tools = (strstr(line_buf, "\"tool_calls\":[") != NULL);
			if (has_tools) saw_tool_call = true;

			if (!checked_last) {
				checked_last = true;
				bool is_swarm_wait = (strstr(line_buf, "\"swarm_wait\"") != NULL);
				if (strcmp(tstatus, "DONE") != 0 && tstatus[0] != '\0') {
					turn_in_progress = true;
				} else if (strcmp(ttype, "USER_INPUT") == 0 ||
				           strcmp(ttype, "SYSTEM_MESSAGE") == 0 ||
				           strcmp(ttype, "GENERIC") == 0) {
					turn_in_progress = true;
				} else if (strcmp(ttype, "PLANNER_RESPONSE") == 0 && has_tools && !is_swarm_wait) {
					turn_in_progress = true;
				}
				if (out_recent_active && age_sec >= 0 && age_sec <= 20 && turn_in_progress) {
					*out_recent_active = true;
				}
				if (turn_in_progress && step_ms > 0 && age_sec >= 0 && age_sec <= 1800 &&
				    (has_tools || (strcmp(tstatus, "DONE") != 0 && tstatus[0] != '\0'))) {
					active_step_ms = step_ms;
				}
				if (!need_detail) break;
			}

			if (derived_focus[0] == '\0' && !found_user_turn && strcmp(ttype, "PLANNER_RESPONSE") == 0) {
				bool is_spec = derive_step_focus_from_line(line_buf, derived_focus, sizeof(derived_focus));
				if (derived_focus[0] != '\0') {
					derived_is_specific_tool = is_spec;
					if (active_step_ms == 0 && turn_in_progress && step_ms > 0 && has_tools) {
						active_step_ms = step_ms;
					}
					if (is_spec && turn_in_progress && !saw_compacting && !found_focus) {
						if (out_focus && focus_cap > 0u) snprintf(out_focus, focus_cap, "%s", derived_focus);
						if (out_status_msg && smsg_cap > 0u) snprintf(out_status_msg, smsg_cap, "%s", derived_focus);
						found_focus = true;
					}
				}
			}

			if (!saw_compacting && !found_user_turn &&
			    (strstr(ttype, "COMPACT") != NULL || strstr(ttype, "CHECKPOINT") != NULL || strstr(ttype, "SUMMAR") != NULL)) {
				bool is_in_progress_compact = (strcmp(tstatus, "DONE") != 0 && tstatus[0] != '\0');
				bool compact_is_fresh = is_in_progress_compact ||
				                        (step_ms <= 0) || (newest_step_ms <= 0) || ((newest_step_ms - step_ms) <= 120000LL);
				if (compact_is_fresh) {
					saw_compacting = true;
					if (out_focus && focus_cap > 0u) snprintf(out_focus, focus_cap, "Compacting");
					if (out_status_msg && smsg_cap > 0u) snprintf(out_status_msg, smsg_cap, "Compacting");
					if (step_ms > 0) compact_step_ms = step_ms;
					found_focus = true;
				}
			}

			if (!saw_compacting && !found_focus && !found_user_turn && strstr(line_buf, "\"update_focus\"") != NULL) {
				/* Ignore stale update_focus older than 90s when newer steps have already occurred */
				bool focus_is_fresh = (step_ms <= 0) || (newest_step_ms <= 0) || ((newest_step_ms - step_ms) <= 90000LL);
				char raw_focus[224] = "";
				if (focus_is_fresh && extract_json_str(line_buf, "focus", raw_focus, sizeof(raw_focus)) && raw_focus[0] != '\0') {
					const char *fp = raw_focus;
					size_t flen = strlen(fp);
					if (flen >= 2u && fp[0] == '"' && fp[flen - 1u] == '"') {
						fp++;
						flen -= 2u;
					}
					if (out_focus && focus_cap > 0u) {
						size_t n = flen < (focus_cap - 1u) ? flen : (focus_cap - 1u);
						memcpy(out_focus, fp, n);
						out_focus[n] = '\0';
					}
					if (out_status_msg && smsg_cap > 0u) {
						size_t n = flen < (smsg_cap - 1u) ? flen : (smsg_cap - 1u);
						memcpy(out_status_msg, fp, n);
						out_status_msg[n] = '\0';
					}
					found_focus = true;
				}
			}

			if (!found_user_turn && strcmp(ttype, "USER_INPUT") == 0) {
				found_user_turn = true;
				if (out_turn_started_ms && step_ms > 0) {
					*out_turn_started_ms = step_ms;
				}
				break;
			}
		}
		cursor = (line_start > 0u) ? (line_start - 1u) : 0u;
	}

	if (out_step_started_ms) {
		if (compact_step_ms > 0) {
			*out_step_started_ms = compact_step_ms;
		} else if (turn_in_progress && active_step_ms > 0 && (derived_focus[0] != '\0' || derived_is_specific_tool)) {
			*out_step_started_ms = active_step_ms;
		} else {
			*out_step_started_ms = 0;
		}
	}
	if (out_turn_started_ms && *out_turn_started_ms == 0) {
		if (last_step_ms > 0) {
			*out_turn_started_ms = last_step_ms;
		} else {
			*out_turn_started_ms = (int64_t)st.st_mtime * 1000;
		}
	}
	if (!found_focus && turn_in_progress) {
		const char *fallback = derived_focus[0] ? derived_focus : (saw_tool_call ? "Exploring" : "Working");
		if (out_focus && focus_cap > 0u && out_focus[0] == '\0') {
			snprintf(out_focus, focus_cap, "%s", fallback);
		}
		if (out_status_msg && smsg_cap > 0u && out_status_msg[0] == '\0') {
			snprintf(out_status_msg, smsg_cap, "%s", fallback);
		}
	}
	free(line_buf);
	free(live_tail);
}

typedef struct {
	bool is_running;
	int subagents_running;
	int64_t turn_started_at_ms;
	int64_t step_started_at_ms;
	char focus[192];
	char status_message[192];
} conv_live_info_t;

static bool status_is_compacting(const char *st) {
	if (!st || st[0] == '\0') return false;
	return strstr(st, "COMPACT") != NULL || strstr(st, "compact") != NULL ||
	       strstr(st, "Compact") != NULL;
}

static bool lookup_conv_live_info(const char *conv_id, conv_live_info_t *info) {
	if (!info) return false;
	memset(info, 0, sizeof(*info));
	if (!conv_id || conv_id[0] == '\0') return false;

	bool db_running = false;
	bool db_compacting = false;
	bool db_not_idle = false;
	bool db_killed = false;
	int active_children = 0;
	int running_children = 0;
	int64_t db_mtime_ms = 0;

	sqlite3 *db = NULL;
	bool db_owned = false;
	char db_path_buf[1024];
	if (csg_conv_db_path(db_path_buf, sizeof(db_path_buf)) &&
	    (db = worker_acquire_ro_db(db_path_buf, &db_owned)) != NULL) {
		sqlite3_stmt *stmt = NULL;
		const char *sql =
			"SELECT COALESCE(status,''), COALESCE(not_fully_idle,0), COALESCE(killed,0), "
			"COALESCE(last_modified_time,''), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed,0) = 0 "
			"   AND (c.status LIKE '%RUNNING%' OR COALESCE(c.not_fully_idle,0) = 1)), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed,0) = 0 "
			"   AND c.status LIKE '%RUNNING%') "
			"FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;";
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			sqlite3_bind_text(stmt, 1, conv_id, -1, SQLITE_STATIC);
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				const char *st = (const char *)sqlite3_column_text(stmt, 0);
				db_running = status_is_running(st);
				db_compacting = status_is_compacting(st);
				db_not_idle = (sqlite3_column_int(stmt, 1) != 0);
				db_killed = (sqlite3_column_int(stmt, 2) != 0);
				const char *lmt = (const char *)sqlite3_column_text(stmt, 3);
				if (lmt && lmt[0]) db_mtime_ms = parse_iso8601_utc_ms(lmt);
				active_children = sqlite3_column_int(stmt, 4);
				running_children = sqlite3_column_int(stmt, 5);
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}

	bool recent_active = false;
	inspect_transcript_live(
		conv_id,
		&recent_active,
		&info->turn_started_at_ms,
		&info->step_started_at_ms,
		info->focus,
		sizeof(info->focus),
		info->status_message,
		sizeof(info->status_message)
	);

	bool main_active = (db_running || db_compacting || recent_active);
	bool is_compacting = (db_compacting ||
	                      strcmp(info->status_message, "Compacting") == 0 ||
	                      strcmp(info->focus, "Compacting") == 0);
	info->subagents_running = running_children > 0 ? running_children : (active_children > 0 ? active_children : 0);
	info->is_running = !db_killed && (db_running || db_compacting || db_not_idle || active_children > 0 || recent_active);
	if (info->is_running) {
		if (is_compacting) {
			snprintf(info->status_message, sizeof(info->status_message), "Compacting");
			snprintf(info->focus, sizeof(info->focus), "Compacting");
			if (info->step_started_at_ms <= 0 && db_mtime_ms > 0) {
				info->step_started_at_ms = db_mtime_ms;
			}
		} else if (main_active) {
			if (info->status_message[0] == '\0') {
				snprintf(info->status_message, sizeof(info->status_message), "Working");
			}
			if (info->focus[0] == '\0') {
				snprintf(info->focus, sizeof(info->focus), "%s", info->status_message);
			}
		} else if (info->subagents_running > 0) {
			snprintf(info->status_message, sizeof(info->status_message),
			         "%d %s running", info->subagents_running,
			         info->subagents_running == 1 ? "subagent" : "subagents");
			snprintf(info->focus, sizeof(info->focus), "%s", info->status_message);
			info->step_started_at_ms = 0;
		} else {
			if (info->status_message[0] == '\0') {
				snprintf(info->status_message, sizeof(info->status_message), "Working");
			}
			if (info->focus[0] == '\0') {
				snprintf(info->focus, sizeof(info->focus), "%s", info->status_message);
			}
		}
	} else {
		info->status_message[0] = '\0';
		info->focus[0] = '\0';
		info->step_started_at_ms = 0;
	}
	return true;
}

static void extract_project_from_workspace(
	const char *ws_uris,
	char *out_proj,
	size_t proj_cap,
	char *out_ws,
	size_t ws_cap
) {
	if (out_proj && proj_cap > 0u) out_proj[0] = '\0';
	if (out_ws && ws_cap > 0u) out_ws[0] = '\0';
	if (!ws_uris || ws_uris[0] == '\0') return;

	const char *marker = "/home/dev/src/";
	const char *p = strstr(ws_uris, marker);
	if (!p) return;
	const char *name_start = p + strlen(marker);
	const char *q = name_start;
	while (*q && *q != '"' && *q != '/' && *q != ']' && *q != ',' && *q != ' ' && *q != '\t' && *q != '\n') {
		q++;
	}
	size_t nlen = (size_t)(q - name_start);
	if (nlen == 0u || nlen >= 80u) return;
	if (out_proj && proj_cap > 0u) {
		size_t copy_n = nlen < (proj_cap - 1u) ? nlen : (proj_cap - 1u);
		memcpy(out_proj, name_start, copy_n);
		out_proj[copy_n] = '\0';
	}
	if (out_ws && ws_cap > 0u) {
		snprintf(out_ws, ws_cap, "/home/dev/src/%.*s", (int)nlen, name_start);
	}
}

typedef struct {
	bool active;
	char id[80];
	int8_t pinned;   /* -1=unset, 0=false, 1=true */
	int8_t archived; /* -1=unset, 0=false, 1=true */
	bool deleted;
	int revert_turn_index;
	int feedback_turn_index;
	char feedback_rating[8];
	char title[160];
} csg_conv_override_t;

static pthread_mutex_t g_conv_ov_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_conv_override_t g_conv_overrides[128];
static size_t g_conv_overrides_len = 0u;
static bool g_conv_overrides_loaded = false;

static bool copy_conv_override_safe(const char *id, csg_conv_override_t *out) {
	if (!id || id[0] == '\0' || !out) return false;
	bool found = false;
	pthread_mutex_lock(&g_conv_ov_mu);
	for (size_t i = 0u; i < g_conv_overrides_len; i++) {
		if (g_conv_overrides[i].active && strcmp(g_conv_overrides[i].id, id) == 0) {
			*out = g_conv_overrides[i];
			found = true;
			break;
		}
	}
	pthread_mutex_unlock(&g_conv_ov_mu);
	return found;
}

static size_t snapshot_conv_overrides_safe(csg_conv_override_t *out, size_t max_n) {
	if (!out || max_n == 0u) return 0u;
	pthread_mutex_lock(&g_conv_ov_mu);
	size_t n = g_conv_overrides_len;
	if (n > max_n) n = max_n;
	if (n > 0u) memcpy(out, g_conv_overrides, n * sizeof(csg_conv_override_t));
	pthread_mutex_unlock(&g_conv_ov_mu);
	return n;
}

static bool ensure_owner_dir_0700(const char *dir) {
	if (!dir || dir[0] != '/') return false;
	struct stat st;
	if (lstat(dir, &st) == 0) {
		if (!S_ISDIR(st.st_mode)) return false;
		if (st.st_uid != getuid()) return false;
		chmod(dir, 0700);
		return true;
	}
	if (mkdir(dir, 0700) != 0 && errno != EEXIST) return false;
	if (lstat(dir, &st) != 0 || !S_ISDIR(st.st_mode) || st.st_uid != getuid()) return false;
	chmod(dir, 0700);
	return true;
}

static bool conv_overrides_path(char *out_path, size_t path_cap, char *out_dir, size_t dir_cap) {
	if (!out_path || path_cap == 0u) return false;
	out_path[0] = '\0';
	if (out_dir && dir_cap > 0u) out_dir[0] = '\0';

	const char *envp = getenv("CSG_CONV_OVERRIDES_PATH");
	if (envp && envp[0] == '/' && strstr(envp, "..") == NULL && strlen(envp) < 220u) {
		snprintf(out_path, path_cap, "%s", envp);
		const char *slash = strrchr(out_path, '/');
		if (slash && slash > out_path && out_dir && dir_cap > 0u) {
			size_t dlen = (size_t)(slash - out_path);
			if (dlen >= dir_cap) dlen = dir_cap - 1u;
			memcpy(out_dir, out_path, dlen);
			out_dir[dlen] = '\0';
		}
		return true;
	}

	char state_dir[256] = "";
	const char *xdg = getenv("XDG_STATE_HOME");
	if (xdg && xdg[0] == '/' && strstr(xdg, "..") == NULL && strlen(xdg) < 180u) {
		ensure_owner_dir_0700(xdg);
		snprintf(state_dir, sizeof(state_dir), "%s/cantseegravity", xdg);
	} else {
		const char *home = getenv("HOME");
		if (!home || home[0] != '/' || strstr(home, "..") != NULL || strlen(home) >= 160u) {
			return false;
		}
		char d1[200], d2[220];
		snprintf(d1, sizeof(d1), "%s/.local", home);
		snprintf(d2, sizeof(d2), "%s/.local/state", home);
		mkdir(d1, 0700);
		mkdir(d2, 0700);
		snprintf(state_dir, sizeof(state_dir), "%s/.local/state/cantseegravity", home);
	}
	if (!ensure_owner_dir_0700(state_dir)) return false;
	if (out_dir && dir_cap > 0u) snprintf(out_dir, dir_cap, "%s", state_dir);
	snprintf(out_path, path_cap, "%s/conv_overrides.json", state_dir);
	return true;
}

static bool extract_json_bool(const char *json, const char *key, bool *out_val) {
	if (!json || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += nlen;
	while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
	if (*p != ':') return false;
	p++;
	while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
	if (strncmp(p, "true", 4) == 0) {
		*out_val = true;
		return true;
	}
	if (strncmp(p, "false", 5) == 0) {
		*out_val = false;
		return true;
	}
	return false;
}

static csg_conv_override_t *find_conv_override(const char *id) {
	if (!id || id[0] == '\0') return NULL;
	for (size_t i = 0u; i < g_conv_overrides_len; i++) {
		if (g_conv_overrides[i].active && strcmp(g_conv_overrides[i].id, id) == 0) {
			return &g_conv_overrides[i];
		}
	}
	return NULL;
}

static csg_conv_override_t *upsert_conv_override(const char *id) {
	csg_conv_override_t *ex = find_conv_override(id);
	if (ex) return ex;
	if (g_conv_overrides_len >= 128u) return NULL;
	csg_conv_override_t *ov = &g_conv_overrides[g_conv_overrides_len++];
	memset(ov, 0, sizeof(*ov));
	ov->active = true;
	snprintf(ov->id, sizeof(ov->id), "%.79s", id);
	ov->pinned = -1;
	ov->archived = -1;
	ov->deleted = false;
	ov->revert_turn_index = -1;
	ov->feedback_turn_index = -1;
	ov->feedback_rating[0] = '\0';
	ov->title[0] = '\0';
	return ov;
}

typedef struct {
	csg_conv_override_t *slot;
	csg_conv_override_t prev;
	size_t prev_len;
	bool existed;
} conv_override_txn_t;

static csg_conv_override_t *conv_override_begin(const char *id, conv_override_txn_t *txn) {
	if (!txn) return NULL;
	memset(txn, 0, sizeof(*txn));
	txn->prev_len = g_conv_overrides_len;
	csg_conv_override_t *ex = find_conv_override(id);
	if (ex) {
		txn->existed = true;
		txn->prev = *ex;
		txn->slot = ex;
		return ex;
	}
	csg_conv_override_t *nv = upsert_conv_override(id);
	txn->slot = nv;
	return nv;
}

static void conv_override_rollback(const conv_override_txn_t *txn) {
	if (!txn) return;
	if (txn->existed && txn->slot) {
		*txn->slot = txn->prev;
	} else {
		g_conv_overrides_len = txn->prev_len;
	}
}

static bool extract_json_int(const char *json, const char *key, int *out_val);

static void load_conv_overrides(void) {
	if (g_conv_overrides_loaded) return;
	g_conv_overrides_loaded = true;
	char path[300];
	if (!conv_overrides_path(path, sizeof(path), NULL, 0u)) return;
	int fd = open(path, O_RDONLY | O_NOFOLLOW);
	if (fd < 0) return;
	struct stat st;
	if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) || st.st_uid != getuid()) {
		close(fd);
		return;
	}
	static _Thread_local char buf[65536];
	size_t tot = 0u;
	while (tot + 1u < sizeof(buf)) {
		ssize_t r = read(fd, buf + tot, sizeof(buf) - 1u - tot);
		if (r <= 0) break;
		tot += (size_t)r;
	}
	buf[tot] = '\0';
	close(fd);

	/* Escape-aware JSON object scanner so braces/quotes inside titles never split objects */
	const char *p = buf;
	while (*p && g_conv_overrides_len < 128u) {
		while (*p && *p != '{') p++;
		if (*p != '{') break;
		const char *obj = p;
		int depth = 0;
		bool in_str = false;
		const char *end = NULL;
		while (*p) {
			char c = *p;
			if (in_str) {
				if (c == '\\' && p[1]) {
					p += 2;
					continue;
				}
				if (c == '"') in_str = false;
			} else {
				if (c == '"') in_str = true;
				else if (c == '{') depth++;
				else if (c == '}') {
					depth--;
					if (depth == 0) {
						end = p;
						p++;
						break;
					}
				}
			}
			p++;
		}
		if (!end) break;
		size_t olen = (size_t)((end - obj) + 1);
		if (olen < 1024u) {
			char item[1024];
			memcpy(item, obj, olen);
			item[olen] = '\0';
			char cid[80] = "";
			if (extract_json_str(item, "id", cid, sizeof(cid)) && cid[0] != '\0') {
				csg_conv_override_t *ov = upsert_conv_override(cid);
				if (ov) {
					int iv = -1;
					if (extract_json_int(item, "pinned", &iv) && (iv == 0 || iv == 1)) {
						ov->pinned = (int8_t)iv;
					}
					iv = -1;
					if (extract_json_int(item, "archived", &iv) && (iv == 0 || iv == 1)) {
						ov->archived = (int8_t)iv;
					}
					bool bdel = false;
					if (extract_json_bool(item, "deleted", &bdel)) {
						ov->deleted = bdel;
					}
					iv = -1;
					if (extract_json_int(item, "revert_turn_index", &iv) && iv >= 0) {
						ov->revert_turn_index = iv;
					}
					iv = -1;
					if (extract_json_int(item, "feedback_turn_index", &iv) && iv >= 0) {
						ov->feedback_turn_index = iv;
					}
					extract_json_str(item, "feedback_rating", ov->feedback_rating, sizeof(ov->feedback_rating));
					extract_json_str(item, "title", ov->title, sizeof(ov->title));
				}
			}
		}
	}
}

static bool save_conv_overrides(void) {
	char path[300], parent_dir[256];
	if (!conv_overrides_path(path, sizeof(path), parent_dir, sizeof(parent_dir))) return false;

	static _Thread_local char buf[65536];
	size_t pos = 0u;
	buf[pos++] = '[';
	uint32_t count = 0u;
	for (size_t i = 0u; i < g_conv_overrides_len; i++) {
		const csg_conv_override_t *ov = &g_conv_overrides[i];
		if (!ov->active) continue;
		char ecid[112], etitle[320], erating[16];
		json_escape_into(ov->id, ecid, sizeof(ecid));
		json_escape_into(ov->title, etitle, sizeof(etitle));
		json_escape_into(ov->feedback_rating, erating, sizeof(erating));
		size_t rem = sizeof(buf) - pos;
		int w = snprintf(
			buf + pos, rem,
			"%s{\"id\":\"%s\",\"pinned\":%d,\"archived\":%d,\"deleted\":%s,"
			"\"revert_turn_index\":%d,\"feedback_turn_index\":%d,\"feedback_rating\":\"%s\",\"title\":\"%s\"}",
			count ? "," : "", ecid, (int)ov->pinned, (int)ov->archived,
			ov->deleted ? "true" : "false",
			ov->revert_turn_index, ov->feedback_turn_index, erating, etitle
		);
		/* Explicit capacity error instead of silent truncation */
		if (w <= 0 || (size_t)w + 3u >= rem) {
			return false;
		}
		pos += (size_t)w;
		count++;
	}
	if (pos + 3u > sizeof(buf)) return false;
	buf[pos++] = ']';
	buf[pos++] = '\n';
	buf[pos] = '\0';

	char tmp[340];
	snprintf(tmp, sizeof(tmp), "%s.tmp.%ld", path, (long)getpid());
	unlink(tmp);
	int fd = open(tmp, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
	if (fd < 0) return false;

	size_t off = 0u;
	while (off < pos) {
		ssize_t w = write(fd, buf + off, pos - off);
		if (w < 0) {
			if (errno == EINTR) continue;
			close(fd);
			unlink(tmp);
			return false;
		}
		off += (size_t)w;
	}
	if (fsync(fd) != 0) {
		close(fd);
		unlink(tmp);
		return false;
	}
	if (close(fd) != 0) {
		unlink(tmp);
		return false;
	}
	if (rename(tmp, path) != 0) {
		unlink(tmp);
		return false;
	}
	if (parent_dir[0] != '\0') {
		int dfd = open(parent_dir, O_RDONLY | O_DIRECTORY);
		if (dfd >= 0) {
			(void)fsync(dfd);
			close(dfd);
		}
	}
	return true;
}

static size_t render_conversations_json_filtered(char *out, size_t cap, int req_limit, const char *project_filter) {
	if (req_limit <= 0) req_limit = 60;
	if (req_limit > 200) req_limit = 200;
	bool has_proj = (project_filter && project_filter[0] != '\0');
	int64_t now_sec = (int64_t)time(NULL);
	char db_path[1024];
	sqlite3 *db = NULL;
	bool db_owned = false;
	if (csg_conv_db_path(db_path, sizeof(db_path)) &&
	    (db = worker_acquire_ro_db(db_path, &db_owned)) != NULL) {
		const char *sql = has_proj ?
			"SELECT conversation_id, title, workspace_uris, status, step_count, last_modified_time, project_id, "
			"CAST(strftime('%s', substr(last_modified_time, 1, 19)) AS INTEGER), "
			"COALESCE(not_fully_idle, 0), COALESCE(killed, 0), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed, 0) = 0 "
			"   AND (c.status LIKE '%RUNNING%' OR COALESCE(c.not_fully_idle, 0) = 1)) "
			"FROM conversation_summaries "
			"WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') "
			"  AND LOWER(workspace_uris) LIKE LOWER(?) "
			"ORDER BY last_modified_time DESC LIMIT 200"
		:
			"SELECT conversation_id, title, workspace_uris, status, step_count, last_modified_time, project_id, "
			"CAST(strftime('%s', substr(last_modified_time, 1, 19)) AS INTEGER), "
			"COALESCE(not_fully_idle, 0), COALESCE(killed, 0), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed, 0) = 0 "
			"   AND (c.status LIKE '%RUNNING%' OR COALESCE(c.not_fully_idle, 0) = 1)) "
			"FROM conversation_summaries "
			"WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') "
			"ORDER BY last_modified_time DESC";
		const char *sql_nonproj =
			"SELECT conversation_id, title, workspace_uris, status, step_count, last_modified_time, project_id, "
			"CAST(strftime('%s', substr(last_modified_time, 1, 19)) AS INTEGER), "
			"COALESCE(not_fully_idle, 0), COALESCE(killed, 0), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed, 0) = 0 "
			"   AND (c.status LIKE '%RUNNING%' OR COALESCE(c.not_fully_idle, 0) = 1)) "
			"FROM conversation_summaries "
			"WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') "
			"  AND (workspace_uris IS NULL OR workspace_uris = '' OR workspace_uris NOT LIKE '%/home/dev/src/%') "
			"ORDER BY last_modified_time DESC LIMIT 12";
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			char like_pat[128] = "";
			if (has_proj) {
				snprintf(like_pat, sizeof(like_pat), "%%/%.96s%%", project_filter);
				sqlite3_bind_text(stmt, 1, like_pat, -1, SQLITE_TRANSIENT);
			}
			typedef struct {
				char id[80];
				char title[160];
				char project_id[80];
				char project[96];
				char workspace[192];
				char workspace_uris[192];
				char updated_at[64];
				int steps;
				int64_t mod_sec;
				int64_t view_sec;
				bool pinned;
				bool is_running;
				bool has_unread;
				int group_rank; /* 0=Pinned, 1=Unread, 2=Idle */
			} conv_row_t;
			conv_row_t *rows = (conv_row_t *)malloc(sizeof(conv_row_t) * 200u);
			if (!rows) {
				sqlite3_close(db);
				return (size_t)snprintf(out, cap, "{\"ok\":false,\"error\":\"oom\",\"conversations\":[],\"count\":0}");
			}
			size_t n = 0u;
			size_t max_primary = (size_t)req_limit;
			if (max_primary > 200u) max_primary = 200u;
			while (sqlite3_step(stmt) == SQLITE_ROW && n < max_primary) {
				const char *cid = (const char *)sqlite3_column_text(stmt, 0);
				const char *db_title = (const char *)sqlite3_column_text(stmt, 1);
				const char *ws = (const char *)sqlite3_column_text(stmt, 2);
				const char *st = (const char *)sqlite3_column_text(stmt, 3);
				int steps = sqlite3_column_int(stmt, 4);
				const char *mtime = (const char *)sqlite3_column_text(stmt, 5);
				const char *proj_id = (const char *)sqlite3_column_text(stmt, 6);
				int64_t mod_sec = (int64_t)sqlite3_column_int64(stmt, 7);
				int not_idle = sqlite3_column_int(stmt, 8);
				int killed = sqlite3_column_int(stmt, 9);
				int active_children = sqlite3_column_int(stmt, 10);
				if (!cid || cid[0] == '\0') continue;

				bool is_pinned = false;
				char ann_title[160] = "";
				int64_t view_sec = 0;
				parse_annotation_pbtxt(cid, &is_pinned, ann_title, sizeof(ann_title), &view_sec);

				csg_conv_override_t ov_copy;
				const csg_conv_override_t *ov = copy_conv_override_safe(cid, &ov_copy) ? &ov_copy : NULL;
				if (ov && (ov->deleted || ov->archived == 1)) continue;
				if (ov && ov->pinned != -1) is_pinned = (ov->pinned == 1);

				char resolved_title[160] = "";
				if (ov && ov->title[0] != '\0') {
					snprintf(resolved_title, sizeof(resolved_title), "%.159s", ov->title);
				} else if (ann_title[0] != '\0' && !is_uuid_like(ann_title)) {
					snprintf(resolved_title, sizeof(resolved_title), "%.159s", ann_title);
				} else if (db_title && db_title[0] != '\0' && !is_uuid_like(db_title)) {
					snprintf(resolved_title, sizeof(resolved_title), "%.159s", db_title);
				} else {
					extract_first_user_snippet(cid, resolved_title, sizeof(resolved_title));
				}
				/* Skip empty UUID-only rows */
				if (resolved_title[0] == '\0' || is_uuid_like(resolved_title)) {
					continue;
				}

				bool recent_active = false;
				if (!killed && !status_is_running(st) && not_idle == 0 && active_children == 0 &&
				    (mod_sec == 0 || (now_sec - mod_sec) <= 300)) {
					inspect_transcript_live(cid, &recent_active, NULL, NULL, NULL, 0u, NULL, 0u);
				}
				bool is_run = !killed && (status_is_running(st) || not_idle != 0 || active_children > 0 || recent_active);
				bool is_unread = (!is_pinned && !is_run && mod_sec > 0 && view_sec > 0 &&
				                  (mod_sec - view_sec) > 60 && (now_sec - mod_sec) <= 86400);
				conv_row_t *r = &rows[n++];
				memset(r, 0, sizeof(*r));
				snprintf(r->id, sizeof(r->id), "%.79s", cid);
				snprintf(r->title, sizeof(r->title), "%.159s", resolved_title);
				if (proj_id) snprintf(r->project_id, sizeof(r->project_id), "%.79s", proj_id);
				if (ws) snprintf(r->workspace_uris, sizeof(r->workspace_uris), "%.191s", ws);
				extract_project_from_workspace(ws, r->project, sizeof(r->project), r->workspace, sizeof(r->workspace));
				if (mtime) snprintf(r->updated_at, sizeof(r->updated_at), "%.63s", mtime);
				r->steps = steps;
				r->mod_sec = mod_sec;
				r->view_sec = view_sec;
				r->pinned = is_pinned;
				r->is_running = is_run;
				r->has_unread = is_unread;
				r->group_rank = is_pinned ? 0 : (is_unread ? 1 : 2);
			}
			sqlite3_finalize(stmt);

			/* Ensure non-project conversations (e.g. outside-of-project) are never starved */
			sqlite3_stmt *np_stmt = NULL;
			if (!has_proj && sqlite3_prepare_v2(db, sql_nonproj, -1, &np_stmt, NULL) == SQLITE_OK && np_stmt) {
				while (sqlite3_step(np_stmt) == SQLITE_ROW && n < 200u) {
					const char *cid = (const char *)sqlite3_column_text(np_stmt, 0);
					const char *db_title = (const char *)sqlite3_column_text(np_stmt, 1);
					const char *ws = (const char *)sqlite3_column_text(np_stmt, 2);
					const char *st = (const char *)sqlite3_column_text(np_stmt, 3);
					int steps = sqlite3_column_int(np_stmt, 4);
					const char *mtime = (const char *)sqlite3_column_text(np_stmt, 5);
					const char *proj_id = (const char *)sqlite3_column_text(np_stmt, 6);
					int64_t mod_sec = (int64_t)sqlite3_column_int64(np_stmt, 7);
					int not_idle = sqlite3_column_int(np_stmt, 8);
					int killed = sqlite3_column_int(np_stmt, 9);
					int active_children = sqlite3_column_int(np_stmt, 10);
					if (!cid || cid[0] == '\0') continue;

					bool dup = false;
					for (size_t k = 0u; k < n; k++) {
						if (strcmp(rows[k].id, cid) == 0) {
							dup = true;
							break;
						}
					}
					if (dup) continue;

					bool is_pinned = false;
					char ann_title[160] = "";
					int64_t view_sec = 0;
					parse_annotation_pbtxt(cid, &is_pinned, ann_title, sizeof(ann_title), &view_sec);

					csg_conv_override_t ov_copy2;
					const csg_conv_override_t *ov = copy_conv_override_safe(cid, &ov_copy2) ? &ov_copy2 : NULL;
					if (ov && (ov->deleted || ov->archived == 1)) continue;
					if (ov && ov->pinned != -1) is_pinned = (ov->pinned == 1);

					char resolved_title[160] = "";
					if (ov && ov->title[0] != '\0') {
						snprintf(resolved_title, sizeof(resolved_title), "%.159s", ov->title);
					} else if (ann_title[0] != '\0' && !is_uuid_like(ann_title)) {
						snprintf(resolved_title, sizeof(resolved_title), "%.159s", ann_title);
					} else if (db_title && db_title[0] != '\0' && !is_uuid_like(db_title)) {
						snprintf(resolved_title, sizeof(resolved_title), "%.159s", db_title);
					} else {
						extract_first_user_snippet(cid, resolved_title, sizeof(resolved_title));
					}
					if (resolved_title[0] == '\0' || is_uuid_like(resolved_title)) continue;

					bool recent_active = false;
					if (!killed && !status_is_running(st) && not_idle == 0 && active_children == 0 &&
					    (mod_sec == 0 || (now_sec - mod_sec) <= 300)) {
						inspect_transcript_live(cid, &recent_active, NULL, NULL, NULL, 0u, NULL, 0u);
					}
					bool is_run = !killed && (status_is_running(st) || not_idle != 0 || active_children > 0 || recent_active);
					bool is_unread = (!is_pinned && !is_run && mod_sec > 0 && view_sec > 0 &&
					                  (mod_sec - view_sec) > 60 && (now_sec - mod_sec) <= 86400);
					conv_row_t *r = &rows[n++];
					memset(r, 0, sizeof(*r));
					snprintf(r->id, sizeof(r->id), "%.79s", cid);
					snprintf(r->title, sizeof(r->title), "%.159s", resolved_title);
					if (proj_id) snprintf(r->project_id, sizeof(r->project_id), "%.79s", proj_id);
					if (ws) snprintf(r->workspace_uris, sizeof(r->workspace_uris), "%.191s", ws);
					extract_project_from_workspace(ws, r->project, sizeof(r->project), r->workspace, sizeof(r->workspace));
					if (mtime) snprintf(r->updated_at, sizeof(r->updated_at), "%.63s", mtime);
					r->steps = steps;
					r->mod_sec = mod_sec;
					r->view_sec = view_sec;
					r->pinned = is_pinned;
					r->is_running = is_run;
					r->has_unread = is_unread;
					r->group_rank = is_pinned ? 0 : (is_unread ? 1 : 2);
				}
				sqlite3_finalize(np_stmt);
			}
			worker_release_ro_db(db, db_owned);

			/* Stable sort by group_rank asc (Pinned -> Unread -> Idle), then mod_sec desc */
			for (size_t i = 1u; i < n; i++) {
				conv_row_t key = rows[i];
				size_t j = i;
				while (j > 0u && (rows[j - 1u].group_rank > key.group_rank ||
				       (rows[j - 1u].group_rank == key.group_rank && rows[j - 1u].mod_sec < key.mod_sec))) {
					rows[j] = rows[j - 1u];
					j--;
				}
				rows[j] = key;
			}

			size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"source\":\"sqlite\",\"conversations\":[");
			uint32_t count = 0u;
			for (size_t i = 0u; i < n && pos + 800u < cap; i++) {
				const conv_row_t *r = &rows[i];
				const char *grp = r->group_rank == 0 ? "Pinned" : (r->group_rank == 1 ? "Unread" : "Idle");
				char ecid[96], etitle[224], eproj[128], ews[256], ewsu[256], emtime[80], epid[96];
				json_escape_into(r->id, ecid, sizeof(ecid));
				json_escape_into(r->title, etitle, sizeof(etitle));
				json_escape_into(r->project, eproj, sizeof(eproj));
				json_escape_into(r->workspace, ews, sizeof(ews));
				json_escape_into(r->workspace_uris, ewsu, sizeof(ewsu));
				json_escape_into(r->updated_at, emtime, sizeof(emtime));
				json_escape_into(r->project_id, epid, sizeof(epid));
				clamp_snprintf_pos(&pos, cap, snprintf(
					out + pos, cap - pos,
					"%s{\"id\":\"%s\",\"title\":\"%s\",\"pinned\":%s,\"group\":\"%s\","
					"\"project_id\":\"%s\",\"project\":\"%s\",\"workspace\":\"%s\",\"workspace_uris\":\"%s\","
					"\"status\":\"%s\",\"is_running\":%s,\"has_unread\":%s,\"unread\":%s,"
					"\"step_count\":%d,\"updated_at\":\"%s\",\"last_user_view_time\":%lld}",
					count ? "," : "", ecid, etitle, r->pinned ? "true" : "false", grp,
					epid, eproj, ews, ewsu, r->is_running ? "running" : "idle",
					r->is_running ? "true" : "false",
					r->has_unread ? "true" : "false", r->has_unread ? "true" : "false",
					r->steps, emtime, (long long)r->view_sec
				));
				count++;
			}
			if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
			free(rows);
			return pos;
		}
		worker_release_ro_db(db, db_owned);
	}

	const char *root = "/home/dev/.gemini/antigravity/brain";
	DIR *d = opendir(root);
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"source\":\"brain_dir\",\"root\":\"%s\",\"conversations\":[", root);
	uint32_t count = 0u;
	if (d) {
		struct dirent *ent;
		while ((ent = readdir(d)) != NULL && count < 64u && pos + 256u < cap) {
			if (ent->d_name[0] == '.') continue;
			char full[384];
			snprintf(full, sizeof(full), "%s/%s", root, ent->d_name);
			struct stat st;
			if (stat(full, &st) != 0 || !S_ISDIR(st.st_mode)) continue;
			char esc_id[128];
			json_escape_into(ent->d_name, esc_id, sizeof(esc_id));
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos,
				"%s{\"id\":\"%s\",\"mtime\":%lld}",
				count ? "," : "", esc_id, (long long)st.st_mtime
			));
			count++;
		}
		closedir(d);
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static size_t render_conversations_json(char *out, size_t cap, int req_limit) {
	return render_conversations_json_filtered(out, cap, req_limit, NULL);
}

static pthread_mutex_t g_ssh_host_mu = PTHREAD_MUTEX_INITIALIZER;
static char g_active_ssh_host[64] = "devbox";

typedef struct {
	char host[64];
	char source[16];
} csg_ssh_host_entry_t;

static bool is_safe_ssh_host_token(const char *tok);

static void get_active_ssh_host(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	pthread_mutex_lock(&g_ssh_host_mu);
	if (!g_active_ssh_host[0] ||
	    strcmp(g_active_ssh_host, "local") == 0 ||
	    !is_safe_ssh_host_token(g_active_ssh_host)) {
		snprintf(g_active_ssh_host, sizeof(g_active_ssh_host), "devbox");
	}
	snprintf(out, cap, "%s", g_active_ssh_host);
	pthread_mutex_unlock(&g_ssh_host_mu);
}

static void set_active_ssh_host(const char *host) {
	const char *resolved = (!host || !host[0] || strcmp(host, "local") == 0) ? "devbox" : host;
	pthread_mutex_lock(&g_ssh_host_mu);
	snprintf(g_active_ssh_host, sizeof(g_active_ssh_host), "%s", resolved);
	pthread_mutex_unlock(&g_ssh_host_mu);
}

static bool is_safe_ssh_host_token(const char *tok) {
	if (!tok || !tok[0]) return false;
	size_t len = strlen(tok);
	if (len == 0u || len >= 64u) return false;
	if (tok[0] == '-' || tok[0] == '!' || tok[0] == '|') return false;
	if (strchr(tok, '*') || strchr(tok, '?')) return false;
	if (strcmp(tok, "github2") == 0 || strcmp(tok, "jail-github2") == 0) return false;
	for (size_t i = 0u; i < len; i++) {
		unsigned char ch = (unsigned char)tok[i];
		if (!(isalnum(ch) || ch == '-' || ch == '_' || ch == '.' || ch == ':')) {
			return false;
		}
	}
	return true;
}

static void append_ssh_host_unique(csg_ssh_host_entry_t *entries, size_t *count, size_t max_entries,
                                   const char *host, const char *source) {
	if (!entries || !count || *count >= max_entries || !is_safe_ssh_host_token(host)) return;
	for (size_t i = 0u; i < *count; i++) {
		if (strcmp(entries[i].host, host) == 0) return;
	}
	snprintf(entries[*count].host, sizeof(entries[*count].host), "%s", host);
	snprintf(entries[*count].source, sizeof(entries[*count].source), "%s", source ? source : "ssh_config");
	(*count)++;
}

static size_t collect_real_ssh_hosts(csg_ssh_host_entry_t *entries, size_t max_entries) {
	size_t count = 0u;
	append_ssh_host_unique(entries, &count, max_entries, "devbox", "local");
	const char *home = getenv("HOME");
	if (!home || !home[0]) home = "/home/dev";

	char cfg_files[64][1024];
	size_t nfiles = 0u;
	snprintf(cfg_files[nfiles++], sizeof(cfg_files[0]), "%s/.ssh/config", home);

	char cfg_dir[512];
	snprintf(cfg_dir, sizeof(cfg_dir), "%s/.ssh/config.d", home);
	DIR *dp = opendir(cfg_dir);
	if (dp) {
		struct dirent *ent;
		while ((ent = readdir(dp)) != NULL && nfiles < 64u) {
			if (ent->d_name[0] == '.') continue;
			snprintf(cfg_files[nfiles++], sizeof(cfg_files[0]), "%s/%s", cfg_dir, ent->d_name);
		}
		closedir(dp);
	}

	for (size_t fi = 0u; fi < nfiles && count < max_entries; fi++) {
		FILE *f = fopen(cfg_files[fi], "r");
		if (!f) continue;
		char line[512];
		while (fgets(line, sizeof(line), f) && count < max_entries) {
			char *p = line;
			while (*p == ' ' || *p == '\t') p++;
			if (strncasecmp(p, "Host ", 5) != 0 && strncasecmp(p, "Host\t", 5) != 0) continue;
			p += 5;
			char *saveptr = NULL;
			for (char *tok = strtok_r(p, " \t\r\n", &saveptr);
			     tok && count < max_entries;
			     tok = strtok_r(NULL, " \t\r\n", &saveptr)) {
				if (tok[0] == '#' || tok[0] == '!') break;
				append_ssh_host_unique(entries, &count, max_entries, tok, "ssh_config");
			}
		}
		fclose(f);
	}

	char kh_path[512];
	snprintf(kh_path, sizeof(kh_path), "%s/.ssh/known_hosts", home);
	FILE *kf = fopen(kh_path, "r");
	if (kf) {
		char line[1024];
		while (fgets(line, sizeof(line), kf) && count < max_entries) {
			char *p = line;
			while (*p == ' ' || *p == '\t') p++;
			if (*p == '\0' || *p == '\n' || *p == '\r' || *p == '#' || *p == '|' || *p == '@') continue;
			char *sp = p;
			while (*sp && *sp != ' ' && *sp != '\t' && *sp != '\r' && *sp != '\n') sp++;
			*sp = '\0';
			char *saveptr = NULL;
			for (char *tok = strtok_r(p, ",", &saveptr);
			     tok && count < max_entries;
			     tok = strtok_r(NULL, ",", &saveptr)) {
				char clean[64];
				const char *s = tok;
				if (*s == '[') {
					s++;
					const char *rb = strchr(s, ']');
					if (!rb) continue;
					size_t n = (size_t)(rb - s);
					if (n == 0u || n >= sizeof(clean)) continue;
					memcpy(clean, s, n);
					clean[n] = '\0';
				} else {
					snprintf(clean, sizeof(clean), "%s", s);
				}
				append_ssh_host_unique(entries, &count, max_entries, clean, "known_hosts");
			}
		}
		fclose(kf);
	}
	return count;
}

static bool is_known_ssh_host(const char *host) {
	if (!is_safe_ssh_host_token(host)) return false;
	if (strcmp(host, "devbox") == 0 || strcmp(host, "local") == 0) return true;
	csg_ssh_host_entry_t entries[96];
	size_t n = collect_real_ssh_hosts(entries, 96u);
	for (size_t i = 0u; i < n; i++) {
		if (strcmp(entries[i].host, host) == 0) return true;
	}
	return false;
}

static size_t render_ssh_hosts_json(char *out, size_t cap) {
	csg_ssh_host_entry_t entries[96];
	size_t n = collect_real_ssh_hosts(entries, 96u);
	char cur_host[64];
	get_active_ssh_host(cur_host, sizeof(cur_host));
	char ecur[96];
	json_escape_into(cur_host, ecur, sizeof(ecur));

	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"currentHost\":\"%s\",\"hosts\":[",
		ecur
	));
	for (size_t i = 0u; i < n && pos + 96u < cap; i++) {
		char eh[96];
		json_escape_into(entries[i].host, eh, sizeof(eh));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos, "%s\"%s\"", i > 0u ? "," : "", eh
		));
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"details\":["));
	for (size_t i = 0u; i < n && pos + 256u < cap; i++) {
		char eh[96];
		json_escape_into(entries[i].host, eh, sizeof(eh));
		bool is_cur = (strcmp(entries[i].host, cur_host) == 0);
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"host\":\"%s\",\"authority\":\"ssh-remote+%s\","
			"\"label\":\"SSH: %s\",\"source\":\"%s\",\"available\":true,\"current\":%s}",
			i > 0u ? "," : "", eh, eh, eh, entries[i].source, is_cur ? "true" : "false"
		));
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%zu}", n));
	return pos;
}

/* =========================================================================
 * Firejail Execution Layer State & Helpers
 *   All handlers run under g_daemon_mu; g_fj_mu also protects active state.
 * ========================================================================= */

#define CSG_FJ_MAX_JAILS 64u

static pthread_mutex_t g_fj_mu = PTHREAD_MUTEX_INITIALIZER;
static char g_fj_active_mode[24] = "host";
static char g_fj_active_jail[CSG_FJ_NAME_MAX] = "";
static char g_fj_active_remote_host[CSG_FJ_HOST_MAX] = "";
static char g_fj_active_remote_user[CSG_FJ_USER_MAX] = "";
static uint16_t g_fj_active_remote_port = 0u;

static bool fj_is_valid_mode(const char *mode) {
	if (!mode || !mode[0]) return false;
	return strcmp(mode, "host") == 0 ||
	       strcmp(mode, "remote") == 0 ||
	       strcmp(mode, "firejail-host") == 0 ||
	       strcmp(mode, "firejail-remote") == 0;
}

static bool fj_resolve_config_path(char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return false;
	out[0] = '\0';
	/* Honor explicit CSG_JAILS_JSON override strictly so save/load never
	 * falls through to a user's real jails.json when the override path
	 * does not exist yet. */
	const char *env_override = getenv("CSG_JAILS_JSON");
	if (env_override && env_override[0] != '\0') {
		if (csg_firejail_expand_tilde(env_override, out, out_cap) != CSG_FJ_OK) {
			out[0] = '\0';
			return false;
		}
		FILE *fp = fopen(out, "rb");
		if (fp) {
			fclose(fp);
			return true;
		}
		return false;
	}
	if (csg_firejail_find_existing_config(out, out_cap)) {
		return true;
	}
	char candidates[CSG_FJ_MAX_DISCOVER_PATHS][CSG_FJ_PATH_MAX];
	size_t n = csg_firejail_discover_paths(candidates, CSG_FJ_MAX_DISCOVER_PATHS);
	if (n == 0u) return false;
	size_t len = strlen(candidates[0]);
	if (len >= out_cap) return false;
	memcpy(out, candidates[0], len + 1u);
	return false;
}

static bool fj_mkdir_p_parent(const char *file_path) {
	if (!file_path || !file_path[0]) return false;
	if (!csg_firejail_validate_path(file_path)) return false;
	char buf[CSG_FJ_PATH_MAX];
	size_t len = strlen(file_path);
	if (len >= sizeof(buf)) return false;
	memcpy(buf, file_path, len + 1u);
	char *last_slash = strrchr(buf, '/');
	if (!last_slash || last_slash == buf) return true;
	*last_slash = '\0';
	for (char *p = buf + 1; *p != '\0'; p++) {
		if (*p == '/') {
			*p = '\0';
			if (mkdir(buf, 0700) != 0 && errno != EEXIST) {
				*p = '/';
				return false;
			}
			*p = '/';
		}
	}
	if (mkdir(buf, 0700) != 0 && errno != EEXIST) {
		return false;
	}
	return true;
}

static bool fj_resolve_jails_root(char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return false;
	out[0] = '\0';
	const char *env_root = getenv("CSG_JAILS_ROOT");
	if (env_root && env_root[0] != '\0') {
		if (csg_firejail_expand_tilde(env_root, out, out_cap) == CSG_FJ_OK && out[0] == '/') {
			return true;
		}
		out[0] = '\0';
	}
	const char *home = getenv("HOME");
	if (!home || home[0] != '/') home = "/home/dev";
	int n = snprintf(out, out_cap, "%s/jails", home);
	if (n <= 0 || (size_t)n >= out_cap) {
		out[0] = '\0';
		return false;
	}
	return true;
}

static bool fj_mkdir_p_dir(const char *dir_path) {
	if (!dir_path || dir_path[0] != '/') return false;
	if (!csg_firejail_validate_path(dir_path)) return false;
	char buf[CSG_FJ_PATH_MAX];
	size_t len = strlen(dir_path);
	if (len >= sizeof(buf)) return false;
	memcpy(buf, dir_path, len + 1u);
	while (len > 1u && buf[len - 1u] == '/') {
		buf[--len] = '\0';
	}
	for (char *p = buf + 1; *p != '\0'; p++) {
		if (*p == '/') {
			*p = '\0';
			if (mkdir(buf, 0755) != 0 && errno != EEXIST) {
				*p = '/';
				return false;
			}
			*p = '/';
		}
	}
	if (mkdir(buf, 0755) != 0 && errno != EEXIST) {
		return false;
	}
	return true;
}

static void fj_jail_meta_read(const char *private_dir, char *project_out, size_t project_cap) {
	if (!project_out || project_cap == 0u) return;
	project_out[0] = '\0';
	if (!private_dir || private_dir[0] != '/') return;
	char meta_path[CSG_FJ_PATH_MAX];
	int n = snprintf(meta_path, sizeof(meta_path), "%s/.csg-jail.json", private_dir);
	if (n <= 0 || (size_t)n >= sizeof(meta_path)) return;
	FILE *fp = fopen(meta_path, "rb");
	if (!fp) return;
	char buf[2048];
	size_t nr = fread(buf, 1u, sizeof(buf) - 1u, fp);
	fclose(fp);
	buf[nr] = '\0';
	extract_json_str(buf, "projectPath", project_out, project_cap);
}

static void fj_jail_meta_write(const char *private_dir, const char *name, const char *project_path) {
	if (!private_dir || private_dir[0] != '/' || !name || !name[0]) return;
	char meta_path[CSG_FJ_PATH_MAX];
	int n = snprintf(meta_path, sizeof(meta_path), "%s/.csg-jail.json", private_dir);
	if (n <= 0 || (size_t)n >= sizeof(meta_path)) return;
	FILE *fp = fopen(meta_path, "wb");
	if (!fp) return;
	char ename[CSG_FJ_NAME_MAX * 2u], eproj[CSG_FJ_PATH_MAX * 2u];
	json_escape_into(name, ename, sizeof(ename));
	json_escape_into(project_path ? project_path : "", eproj, sizeof(eproj));
	fprintf(fp, "{\"name\":\"%s\",\"projectPath\":\"%s\"}\n", ename, eproj);
	fclose(fp);
}

static bool fj_remove_tree_no_follow(const char *path, int depth) {
	if (!path || path[0] != '/' || depth > 8) return false;
	struct stat st;
	if (lstat(path, &st) != 0) return errno == ENOENT;
	if (S_ISLNK(st.st_mode) || !S_ISDIR(st.st_mode)) {
		return unlink(path) == 0 || errno == ENOENT;
	}
	DIR *d = opendir(path);
	if (!d) return false;
	struct dirent *ent;
	bool ok = true;
	while ((ent = readdir(d)) != NULL) {
		if (strcmp(ent->d_name, ".") == 0 || strcmp(ent->d_name, "..") == 0) continue;
		char child[CSG_FJ_PATH_MAX];
		int n = snprintf(child, sizeof(child), "%s/%s", path, ent->d_name);
		if (n <= 0 || (size_t)n >= sizeof(child)) {
			ok = false;
			continue;
		}
		if (!fj_remove_tree_no_follow(child, depth + 1)) ok = false;
	}
	closedir(d);
	if (rmdir(path) != 0 && errno != ENOENT) ok = false;
	return ok;
}

static bool fj_has_json_key(const char *json, const char *key) {
	if (!json || !key || !key[0]) return false;
	char needle[80];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n') q++;
		if (*q == ':') return true;
		p += (size_t)nlen;
	}
	return false;
}

static bool fj_extract_port(const char *json, uint16_t *out_port, bool *out_present) {
	if (out_present) *out_present = false;
	if (!out_port) return false;
	if (!json || !fj_has_json_key(json, "remotePort")) {
		return true;
	}
	if (out_present) *out_present = true;
	const char *p = strstr(json, "\"remotePort\"");
	if (!p) return false;
	p += strlen("\"remotePort\"");
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (*p != ':') return false;
	p++;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (strncmp(p, "null", 4) == 0) {
		*out_port = 0u;
		return true;
	}
	if (!isdigit((unsigned char)*p)) {
		return false;
	}
	unsigned long val = 0ul;
	size_t digits = 0u;
	while (isdigit((unsigned char)*p)) {
		val = val * 10ul + (unsigned long)(*p - '0');
		digits++;
		if (digits > 5u || val > 65535ul) return false;
		p++;
	}
	if (digits == 0u) return false;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (*p != ',' && *p != '}' && *p != '\0') return false;
	*out_port = (uint16_t)val;
	return csg_firejail_validate_port(*out_port);
}

static bool fj_extract_str_array(const char *json,
                                 const char *key,
                                 char items[][CSG_FJ_ARG_MAX],
                                 size_t max_items,
                                 size_t *out_count) {
	if (!out_count) return false;
	*out_count = 0u;
	if (!json || !key || !items || max_items == 0u) return false;
	char needle[80];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n') q++;
		if (*q == ':') {
			p = q + 1;
			break;
		}
		p += (size_t)nlen;
	}
	if (!p) return false;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (*p != '[') return false;
	p++;
	size_t count = 0u;
	for (;;) {
		while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
		if (*p == ']') break;
		if (*p != '"' || count >= max_items) return false;
		p++;
		size_t w = 0u;
		while (*p && *p != '"') {
			char c = *p++;
			if (c == '\\' && *p) {
				char esc = *p++;
				if (esc == 'n') c = '\n';
				else if (esc == 'r') c = '\r';
				else if (esc == 't') c = '\t';
				else c = esc;
			}
			if (w + 1u >= CSG_FJ_ARG_MAX) return false;
			items[count][w++] = c;
		}
		if (*p != '"') return false;
		p++;
		items[count][w] = '\0';
		count++;
		while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
		if (*p == ',') {
			p++;
			continue;
		}
		if (*p == ']') break;
		return false;
	}
	*out_count = count;
	return true;
}

static size_t fj_split_cmd_string(const char *cmd, char items[][CSG_FJ_ARG_MAX], size_t max_items) {
	if (!cmd || !items || max_items == 0u) return 0u;
	size_t count = 0u;
	const char *p = cmd;
	while (*p && count < max_items) {
		while (*p == ' ' || *p == '\t') p++;
		if (*p == '\0') break;
		size_t w = 0u;
		while (*p && *p != ' ' && *p != '\t' && w + 1u < CSG_FJ_ARG_MAX) {
			items[count][w++] = *p++;
		}
		items[count][w] = '\0';
		if (w > 0u) count++;
	}
	return count;
}

static bool fj_run_capture(const char *const *argv,
                           char *out,
                           size_t out_cap,
                           int *out_exit_code,
                           bool *out_available) {
	if (out && out_cap > 0u) out[0] = '\0';
	if (out_exit_code) *out_exit_code = -1;
	if (out_available) *out_available = false;
	if (!argv || !argv[0]) return false;

	int pfd[2];
	if (pipe(pfd) != 0) return false;

	pid_t pid = fork();
	if (pid < 0) {
		close(pfd[0]);
		close(pfd[1]);
		return false;
	}
	if (pid == 0) {
		close(pfd[0]);
		if (dup2(pfd[1], STDOUT_FILENO) < 0) _exit(126);
		close(pfd[1]);
		int dn = open("/dev/null", O_WRONLY);
		if (dn >= 0) {
			(void)dup2(dn, STDERR_FILENO);
			close(dn);
		}
		int di = open("/dev/null", O_RDONLY);
		if (di >= 0) {
			(void)dup2(di, STDIN_FILENO);
			close(di);
		}
		execvp(argv[0], (char *const *)argv);
		_exit(errno == ENOENT ? 127 : 126);
	}

	close(pfd[1]);
	size_t total = 0u;
	uint64_t deadline = now_epoch_ms() + 3000ULL;
	bool timed_out = false;
	for (;;) {
		uint64_t now = now_epoch_ms();
		if (now >= deadline) {
			timed_out = true;
			break;
		}
		int timeout_ms = (int)(deadline - now);
		if (timeout_ms > 500) timeout_ms = 500;
		struct pollfd pf;
		pf.fd = pfd[0];
		pf.events = POLLIN;
		pf.revents = 0;
		int pr = poll(&pf, 1u, timeout_ms);
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (pr == 0) continue;
		if (out && out_cap > 1u && total + 1u < out_cap) {
			ssize_t r = read(pfd[0], out + total, out_cap - 1u - total);
			if (r > 0) {
				total += (size_t)r;
				continue;
			}
			if (r < 0 && errno == EINTR) continue;
			break;
		} else {
			char discard[512];
			ssize_t r = read(pfd[0], discard, sizeof(discard));
			if (r > 0) continue;
			if (r < 0 && errno == EINTR) continue;
			break;
		}
	}
	if (out && out_cap > 0u) out[total] = '\0';
	close(pfd[0]);
	if (timed_out) {
		kill(pid, SIGKILL);
	}
	int status = 0;
	while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
	}
	if (WIFEXITED(status)) {
		int ec = WEXITSTATUS(status);
		if (out_exit_code) *out_exit_code = ec;
		if (out_available) *out_available = (ec != 127);
		return true;
	}
	if (WIFSIGNALED(status)) {
		if (out_exit_code) *out_exit_code = 128 + WTERMSIG(status);
		if (out_available) *out_available = true;
		return true;
	}
	return false;
}

static void fj_format_authority_label(const char *mode,
                                      const char *jail,
                                      const char *remote_host,
                                      char *auth_out,
                                      size_t auth_cap,
                                      char *label_out,
                                      size_t label_cap) {
	if (strcmp(mode, "remote") == 0) {
		const char *h = (remote_host && remote_host[0]) ? remote_host : "devbox";
		snprintf(auth_out, auth_cap, "ssh-remote+%s", h);
		snprintf(label_out, label_cap, "SSH: %s", h);
	} else if (strcmp(mode, "firejail-host") == 0) {
		const char *j = (jail && jail[0]) ? jail : "";
		snprintf(auth_out, auth_cap, "firejail+%s", j);
		snprintf(label_out, label_cap, "JAIL: %s", j[0] ? j : "none");
	} else if (strcmp(mode, "firejail-remote") == 0) {
		const char *j = (jail && jail[0]) ? jail : "";
		const char *h = (remote_host && remote_host[0]) ? remote_host : "";
		snprintf(auth_out, auth_cap, "firejail-remote+%s/%s", h, j);
		if (j[0] && h[0]) {
			snprintf(label_out, label_cap, "JAIL: %s (%s)", j, h);
		} else if (j[0]) {
			snprintf(label_out, label_cap, "JAIL: %s", j);
		} else if (h[0]) {
			snprintf(label_out, label_cap, "SSH: %s", h);
		} else {
			snprintf(label_out, label_cap, "JAIL: none");
		}
	} else {
		snprintf(auth_out, auth_cap, "local");
		snprintf(label_out, label_cap, "This Computer");
	}
}

static bool fj_apply_json_fields(const char *body, csg_firejail_config_t *cfg, char *err_out, size_t err_cap) {
	char tmp[CSG_FJ_PATH_MAX];
	if (extract_json_str(body, "name", tmp, sizeof(tmp)) && tmp[0] != '\0') {
		size_t nlen = strlen(tmp);
		if (nlen >= CSG_FJ_NAME_MAX) {
			snprintf(err_out, err_cap, "jail_name_too_long");
			return false;
		}
		memcpy(cfg->name, tmp, nlen + 1u);
	} else if (extract_json_str(body, "jail", tmp, sizeof(tmp)) && tmp[0] != '\0') {
		size_t nlen = strlen(tmp);
		if (nlen >= CSG_FJ_NAME_MAX) {
			snprintf(err_out, err_cap, "jail_name_too_long");
			return false;
		}
		memcpy(cfg->name, tmp, nlen + 1u);
	}
	if (fj_has_json_key(body, "privateDir")) {
		if (extract_json_str(body, "privateDir", tmp, sizeof(tmp))) {
			snprintf(cfg->private_dir, sizeof(cfg->private_dir), "%s", tmp);
		}
	}
	if (fj_has_json_key(body, "profile")) {
		if (extract_json_str(body, "profile", tmp, sizeof(tmp))) {
			snprintf(cfg->profile, sizeof(cfg->profile), "%s", tmp);
		}
	}
	(void)extract_json_bool(body, "privateTmp", &cfg->private_tmp);
	(void)extract_json_bool(body, "noprofile", &cfg->noprofile);
	(void)extract_json_bool(body, "tab", &cfg->tab);
	(void)extract_json_bool(body, "nonewprivs", &cfg->nonewprivs);
	(void)extract_json_bool(body, "noroot", &cfg->noroot);
	(void)extract_json_bool(body, "netNone", &cfg->net_none);
	(void)extract_json_bool(body, "capsDropAll", &cfg->caps_drop_all);
	(void)extract_json_bool(body, "seccomp", &cfg->seccomp);
	(void)extract_json_bool(body, "apparmor", &cfg->apparmor);
	(void)extract_json_bool(body, "nodbus", &cfg->nodbus);
	(void)extract_json_bool(body, "no3d", &cfg->no3d);
	(void)extract_json_bool(body, "nosound", &cfg->nosound);
	(void)extract_json_bool(body, "novideo", &cfg->novideo);
	(void)extract_json_bool(body, "privateDev", &cfg->private_dev);
	(void)extract_json_bool(body, "privateCache", &cfg->private_cache);
	(void)extract_json_bool(body, "disableMnt", &cfg->disable_mnt);
	(void)extract_json_bool(body, "proxychains", &cfg->proxychains_enabled);

	if (fj_has_json_key(body, "net") && extract_json_str(body, "net", tmp, sizeof(tmp))) {
		snprintf(cfg->net, sizeof(cfg->net), "%.*s", (int)(sizeof(cfg->net) - 1u), tmp);
	}
	if (fj_has_json_key(body, "netns") && extract_json_str(body, "netns", tmp, sizeof(tmp))) {
		snprintf(cfg->netns, sizeof(cfg->netns), "%.*s", (int)(sizeof(cfg->netns) - 1u), tmp);
	}
	if (fj_has_json_key(body, "dns") && extract_json_str(body, "dns", tmp, sizeof(tmp))) {
		snprintf(cfg->dns, sizeof(cfg->dns), "%.*s", (int)(sizeof(cfg->dns) - 1u), tmp);
	}
	if (fj_has_json_key(body, "ip") && extract_json_str(body, "ip", tmp, sizeof(tmp))) {
		snprintf(cfg->ip, sizeof(cfg->ip), "%.*s", (int)(sizeof(cfg->ip) - 1u), tmp);
	}
	if (fj_has_json_key(body, "hostname") && extract_json_str(body, "hostname", tmp, sizeof(tmp))) {
		snprintf(cfg->hostname, sizeof(cfg->hostname), "%.*s", (int)(sizeof(cfg->hostname) - 1u), tmp);
	}
	if (fj_has_json_key(body, "timeout") && extract_json_str(body, "timeout", tmp, sizeof(tmp))) {
		snprintf(cfg->timeout, sizeof(cfg->timeout), "%.*s", (int)(sizeof(cfg->timeout) - 1u), tmp);
	}
	if (fj_has_json_key(body, "nice") && extract_json_str(body, "nice", tmp, sizeof(tmp))) {
		snprintf(cfg->nice, sizeof(cfg->nice), "%.*s", (int)(sizeof(cfg->nice) - 1u), tmp);
	}

	if (fj_has_json_key(body, "targetMode")) {
		char tm[32] = "";
		if (!extract_json_str(body, "targetMode", tm, sizeof(tm))) {
			snprintf(err_out, err_cap, "invalid_target_mode");
			return false;
		}
		if (strcmp(tm, "remote") == 0 || strcmp(tm, "firejail-remote") == 0) {
			cfg->target_mode = CSG_FJ_TARGET_REMOTE;
		} else if (strcmp(tm, "host") == 0 || strcmp(tm, "firejail-host") == 0 || tm[0] == '\0') {
			cfg->target_mode = CSG_FJ_TARGET_HOST;
		} else {
			snprintf(err_out, err_cap, "invalid_target_mode");
			return false;
		}
	}
	if (fj_has_json_key(body, "remoteHost")) {
		if (!extract_json_str(body, "remoteHost", tmp, sizeof(tmp))) {
			snprintf(err_out, err_cap, "invalid_remote_host");
			return false;
		}
		size_t hlen = strlen(tmp);
		if (hlen >= CSG_FJ_HOST_MAX) {
			snprintf(err_out, err_cap, "invalid_remote_host");
			return false;
		}
		memcpy(cfg->remote_host, tmp, hlen + 1u);
	}
	if (fj_has_json_key(body, "remoteUser")) {
		if (!extract_json_str(body, "remoteUser", tmp, sizeof(tmp))) {
			snprintf(err_out, err_cap, "invalid_remote_user");
			return false;
		}
		size_t ulen = strlen(tmp);
		if (ulen >= CSG_FJ_USER_MAX) {
			snprintf(err_out, err_cap, "invalid_remote_user");
			return false;
		}
		memcpy(cfg->remote_user, tmp, ulen + 1u);
	}
	uint16_t port_val = 0u;
	bool has_port = false;
	if (!fj_extract_port(body, &port_val, &has_port)) {
		snprintf(err_out, err_cap, "invalid_remote_port");
		return false;
	}
	if (has_port) {
		cfg->remote_port = port_val;
	}

	if (fj_has_json_key(body, "extraFlags")) {
		size_t nflags = 0u;
		if (!fj_extract_str_array(body, "extraFlags", cfg->extra_flags, CSG_FJ_EXTRA_MAX, &nflags)) {
			snprintf(err_out, err_cap, "invalid_extra_flags");
			return false;
		}
		cfg->extra_flag_count = nflags;
	}
	if (fj_has_json_key(body, "proxies")) {
		static _Thread_local char pitems[CSG_FJ_PROXY_MAX][CSG_FJ_ARG_MAX];
		size_t nprox = 0u;
		if (!fj_extract_str_array(body, "proxies", pitems, CSG_FJ_PROXY_MAX, &nprox)) {
			snprintf(err_out, err_cap, "invalid_proxies");
			return false;
		}
		for (size_t i = 0u; i < nprox; i++) {
			size_t plen = strlen(pitems[i]);
			if (plen >= sizeof(cfg->proxies[i])) {
				snprintf(err_out, err_cap, "invalid_proxies");
				return false;
			}
			memcpy(cfg->proxies[i], pitems[i], plen + 1u);
		}
		cfg->proxy_count = nprox;
	}
	return true;
}

static size_t render_firejail_jails_json(char *out, size_t cap) {
	csg_firejail_config_t *cfgs = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*cfgs));
	if (!cfgs) return 0u;
	static _Thread_local csg_firejail_entry_t entries[CSG_FJ_MAX_JAILS];
	static _Thread_local csg_firejail_argv_t list_argv;
	static _Thread_local char list_out[16384];

	char cfg_path[CSG_FJ_PATH_MAX];
	bool exists = fj_resolve_config_path(cfg_path, sizeof(cfg_path));
	size_t cfg_count = 0u;
	if (exists) {
		if (csg_firejail_load_file(cfg_path, cfgs, CSG_FJ_MAX_JAILS, &cfg_count) != CSG_FJ_OK) {
			cfg_count = 0u;
		}
	}

	char jails_root[CSG_FJ_PATH_MAX] = "";
	if (fj_resolve_jails_root(jails_root, sizeof(jails_root))) {
		DIR *jd = opendir(jails_root);
		if (jd) {
			struct dirent *ent;
			while ((ent = readdir(jd)) != NULL && cfg_count < CSG_FJ_MAX_JAILS) {
				if (ent->d_name[0] == '.') continue;
				if (!csg_firejail_validate_name(ent->d_name)) continue;
				char full_dir[CSG_FJ_PATH_MAX];
				int dn = snprintf(full_dir, sizeof(full_dir), "%s/%s", jails_root, ent->d_name);
				if (dn <= 0 || (size_t)dn >= sizeof(full_dir)) continue;
				struct stat st;
				if (stat(full_dir, &st) != 0 || !S_ISDIR(st.st_mode)) continue;
				bool found = false;
				for (size_t k = 0u; k < cfg_count; k++) {
					if (strcmp(cfgs[k].name, ent->d_name) == 0) {
						if (cfgs[k].private_dir[0] == '\0') {
							snprintf(cfgs[k].private_dir, sizeof(cfgs[k].private_dir), "%s", full_dir);
						}
						found = true;
						break;
					}
				}
				if (!found) {
					csg_firejail_config_init(&cfgs[cfg_count]);
					int nn = snprintf(cfgs[cfg_count].name, sizeof(cfgs[cfg_count].name), "%s", ent->d_name);
					if (nn <= 0 || (size_t)nn >= sizeof(cfgs[cfg_count].name)) continue;
					snprintf(cfgs[cfg_count].private_dir, sizeof(cfgs[cfg_count].private_dir), "%s", full_dir);
					cfg_count++;
				}
			}
			closedir(jd);
		}
	}

	bool fj_available = false;
	int exit_code = -1;
	size_t run_count = 0u;
	if (csg_firejail_build_list_argv(NULL, &list_argv) == CSG_FJ_OK) {
		if (fj_run_capture(list_argv.argv, list_out, sizeof(list_out), &exit_code, &fj_available)) {
			if (fj_available && exit_code == 0) {
				if (csg_firejail_parse_list(list_out, entries, CSG_FJ_MAX_JAILS, &run_count) != CSG_FJ_OK) {
					run_count = 0u;
				}
			}
		}
	}

	char active_mode[24], active_jail[CSG_FJ_NAME_MAX], active_rhost[CSG_FJ_HOST_MAX];
	pthread_mutex_lock(&g_fj_mu);
	snprintf(active_mode, sizeof(active_mode), "%s", g_fj_active_mode);
	snprintf(active_jail, sizeof(active_jail), "%s", g_fj_active_jail);
	snprintf(active_rhost, sizeof(active_rhost), "%s", g_fj_active_remote_host);
	pthread_mutex_unlock(&g_fj_mu);
	if (active_rhost[0] == '\0') {
		get_active_ssh_host(active_rhost, sizeof(active_rhost));
	}

	char epath[CSG_FJ_PATH_MAX * 2u], eroot[CSG_FJ_PATH_MAX * 2u];
	char emode[48], ejail[CSG_FJ_NAME_MAX * 2u], erhost[CSG_FJ_HOST_MAX * 2u];
	json_escape_into(cfg_path, epath, sizeof(epath));
	json_escape_into(jails_root, eroot, sizeof(eroot));
	json_escape_into(active_mode, emode, sizeof(emode));
	json_escape_into(active_jail, ejail, sizeof(ejail));
	json_escape_into(active_rhost, erhost, sizeof(erhost));

	const char *plat_name = csg_sandbox_platform_name(csg_sandbox_detect_platform());
	int landlock_abi = csg_sandbox_linux_landlock_abi();
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"configPath\":\"%s\",\"jailsRoot\":\"%s\",\"firejailAvailable\":%s,"
		"\"platform\":\"%s\",\"nativeSandboxAvailable\":true,\"landlockAbi\":%d,"
		"\"backends\":[\"linux\",\"macos\",\"windows\",\"wasm\"],"
		"\"activeMode\":\"%s\",\"activeJail\":\"%s\",\"activeRemoteHost\":\"%s\",\"jails\":[",
		epath, eroot, fj_available ? "true" : "false", plat_name, landlock_abi, emode, ejail, erhost
	));
	for (size_t i = 0u; i < cfg_count && pos + 2048u < cap; i++) {
		const csg_firejail_config_t *c = &cfgs[i];
		uint32_t pid = 0u;
		bool running = false;
		for (size_t j = 0u; j < run_count; j++) {
			if (strcmp(entries[j].name, c->name) == 0) {
				running = true;
				pid = entries[j].pid;
				break;
			}
		}
		char proj_path[CSG_FJ_PATH_MAX] = "";
		fj_jail_meta_read(c->private_dir, proj_path, sizeof(proj_path));
		char ename[CSG_FJ_NAME_MAX * 2u], epdir[CSG_FJ_PATH_MAX * 2u], eprof[CSG_FJ_PATH_MAX * 2u];
		char eproj[CSG_FJ_PATH_MAX * 2u], eh[CSG_FJ_HOST_MAX * 2u], eu[CSG_FJ_USER_MAX * 2u];
		json_escape_into(c->name, ename, sizeof(ename));
		json_escape_into(c->private_dir, epdir, sizeof(epdir));
		json_escape_into(c->profile, eprof, sizeof(eprof));
		json_escape_into(proj_path, eproj, sizeof(eproj));
		json_escape_into(c->remote_host, eh, sizeof(eh));
		json_escape_into(c->remote_user, eu, sizeof(eu));
		const char *tmode = (c->target_mode == CSG_FJ_TARGET_REMOTE) ? "remote" : "host";
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"name\":\"%s\",\"privateDir\":\"%s\",\"projectPath\":\"%s\",\"profile\":\"%s\","
			"\"running\":%s,\"pid\":%u,\"targetMode\":\"%s\","
			"\"remoteHost\":\"%s\",\"remoteUser\":\"%s\",\"remotePort\":%u,"
			"\"netNone\":%s,\"noroot\":%s,\"capsDropAll\":%s,"
			"\"seccomp\":%s,\"proxychains\":%s,\"privateTmp\":%s,"
			"\"noprofile\":%s,\"tab\":%s,\"nonewprivs\":%s}",
			i > 0u ? "," : "", ename, epdir, eproj, eprof,
			running ? "true" : "false", (unsigned)pid, tmode,
			eh, eu, (unsigned)c->remote_port,
			c->net_none ? "true" : "false",
			c->noroot ? "true" : "false",
			c->caps_drop_all ? "true" : "false",
			c->seccomp ? "true" : "false",
			c->proxychains_enabled ? "true" : "false",
			c->private_tmp ? "true" : "false",
			c->noprofile ? "true" : "false",
			c->tab ? "true" : "false",
			c->nonewprivs ? "true" : "false"
		));
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"workspaceProjects\":["));
	}
	{
		const char *home = getenv("HOME");
		if (!home || home[0] != '/') home = "/home/dev";
		char src_root[CSG_FJ_PATH_MAX];
		int sn = snprintf(src_root, sizeof(src_root), "%s/src", home);
		size_t pcount = 0u;
		if (sn > 0 && (size_t)sn < sizeof(src_root)) {
			DIR *sd = opendir(src_root);
			if (sd) {
				struct dirent *sent;
				while ((sent = readdir(sd)) != NULL && pcount < 128u && pos + 1024u < cap) {
					if (sent->d_name[0] == '.') continue;
					if (!csg_firejail_validate_name(sent->d_name)) continue;
					char pdir[CSG_FJ_PATH_MAX];
					int pn = snprintf(pdir, sizeof(pdir), "%s/%s", src_root, sent->d_name);
					if (pn <= 0 || (size_t)pn >= sizeof(pdir)) continue;
					struct stat pst;
					if (stat(pdir, &pst) != 0 || !S_ISDIR(pst.st_mode)) continue;
					char ename[CSG_FJ_NAME_MAX * 2u], epdir[CSG_FJ_PATH_MAX * 2u];
					json_escape_into(sent->d_name, ename, sizeof(ename));
					json_escape_into(pdir, epdir, sizeof(epdir));
					clamp_snprintf_pos(&pos, cap, snprintf(
						out + pos, cap - pos,
						"%s{\"name\":\"%s\",\"path\":\"%s\"}",
						pcount > 0u ? "," : "", ename, epdir
					));
					pcount++;
				}
				closedir(sd);
			}
		}
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "]}"));
	free(cfgs);
	return pos;
}

static size_t render_pinned_json(char *out, size_t cap) {
	typedef struct {
		char id[80];
		char title[160];
		char project_id[80];
		char workspace_uris[192];
		char status[48];
		char last_modified_time[64];
		int64_t view_sec;
		int64_t mod_sec;
		bool is_running;
	} pinned_row_t;

	pinned_row_t *rows = (pinned_row_t *)calloc(64u, sizeof(pinned_row_t));
	csg_conv_override_t *ov_snap = (csg_conv_override_t *)calloc(128u, sizeof(csg_conv_override_t));
	if (!rows || !ov_snap) {
		free(rows);
		free(ov_snap);
		return 0u;
	}
	size_t ov_snap_len = snapshot_conv_overrides_safe(ov_snap, 128u);
	size_t n = 0u;

	const char *adir = "/home/dev/.gemini/antigravity/annotations";
	DIR *d = opendir(adir);
	if (d) {
		struct dirent *ent;
		while ((ent = readdir(d)) != NULL && n < 64u) {
			size_t len = strlen(ent->d_name);
			if (len < 7u || strcmp(ent->d_name + len - 6u, ".pbtxt") != 0) continue;
			char cid[80];
			size_t id_len = len - 6u;
			if (id_len >= sizeof(cid)) id_len = sizeof(cid) - 1u;
			memcpy(cid, ent->d_name, id_len);
			cid[id_len] = '\0';
			bool pinned = false;
			char title[160] = "";
			int64_t view_sec = 0;
			if (parse_annotation_pbtxt(cid, &pinned, title, sizeof(title), &view_sec) && pinned) {
				const csg_conv_override_t *ov = NULL;
				for (size_t oi = 0u; oi < ov_snap_len; oi++) {
					if (ov_snap[oi].active && strcmp(ov_snap[oi].id, cid) == 0) {
						ov = &ov_snap[oi];
						break;
					}
				}
				if (ov && (ov->deleted || ov->archived == 1 || ov->pinned == 0)) continue;
				memset(&rows[n], 0, sizeof(rows[n]));
				snprintf(rows[n].id, sizeof(rows[n].id), "%s", cid);
				if (ov && ov->title[0] != '\0') {
					snprintf(rows[n].title, sizeof(rows[n].title), "%.159s", ov->title);
				} else {
					snprintf(rows[n].title, sizeof(rows[n].title), "%s", title);
				}
				rows[n].view_sec = view_sec;
				n++;
			}
		}
		closedir(d);
	}

	/* Include any conversations newly pinned via POST /api/conversations/pin */
	for (size_t oi = 0u; oi < ov_snap_len && n < 64u; oi++) {
		const csg_conv_override_t *ov = &ov_snap[oi];
		if (!ov->active || ov->deleted || ov->archived == 1 || ov->pinned != 1) continue;
		bool exists = false;
		for (size_t k = 0u; k < n; k++) {
			if (strcmp(rows[k].id, ov->id) == 0) { exists = true; break; }
		}
		if (exists) continue;
		memset(&rows[n], 0, sizeof(rows[n]));
		snprintf(rows[n].id, sizeof(rows[n].id), "%.79s", ov->id);
		if (ov->title[0] != '\0') {
			snprintf(rows[n].title, sizeof(rows[n].title), "%.159s", ov->title);
		}
		n++;
	}

	/* Join with conversation_summaries.db for project_id, workspace_uris, last_modified_time, status */
	sqlite3 *db = NULL;
	bool db_owned = false;
	char db_path_buf[1024];
	if (n > 0u && csg_conv_db_path(db_path_buf, sizeof(db_path_buf)) &&
	    (db = worker_acquire_ro_db(db_path_buf, &db_owned)) != NULL) {
		const char *sql =
			"SELECT title, project_id, workspace_uris, status, last_modified_time, "
			"CAST(strftime('%s', substr(last_modified_time, 1, 19)) AS INTEGER), "
			"COALESCE(not_fully_idle, 0), COALESCE(killed, 0), "
			"(SELECT COUNT(*) FROM conversation_summaries c "
			" WHERE c.parent_conversation_id = conversation_summaries.conversation_id "
			"   AND COALESCE(c.killed, 0) = 0 "
			"   AND (c.status LIKE '%RUNNING%' OR COALESCE(c.not_fully_idle, 0) = 1)) "
			"FROM conversation_summaries WHERE conversation_id = ? LIMIT 1";
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			for (size_t i = 0u; i < n; i++) {
				sqlite3_reset(stmt);
				sqlite3_bind_text(stmt, 1, rows[i].id, -1, SQLITE_STATIC);
				int not_idle = 0, killed = 0, active_children = 0;
				if (sqlite3_step(stmt) == SQLITE_ROW) {
					const char *db_t = (const char *)sqlite3_column_text(stmt, 0);
					const char *pid = (const char *)sqlite3_column_text(stmt, 1);
					const char *ws = (const char *)sqlite3_column_text(stmt, 2);
					const char *st = (const char *)sqlite3_column_text(stmt, 3);
					const char *mt = (const char *)sqlite3_column_text(stmt, 4);
					rows[i].mod_sec = (int64_t)sqlite3_column_int64(stmt, 5);
					not_idle = sqlite3_column_int(stmt, 6);
					killed = sqlite3_column_int(stmt, 7);
					active_children = sqlite3_column_int(stmt, 8);
					if (rows[i].title[0] == '\0' && db_t) {
						snprintf(rows[i].title, sizeof(rows[i].title), "%.159s", db_t);
					}
					if (pid) snprintf(rows[i].project_id, sizeof(rows[i].project_id), "%.79s", pid);
					if (ws) snprintf(rows[i].workspace_uris, sizeof(rows[i].workspace_uris), "%.191s", ws);
					if (st) snprintf(rows[i].status, sizeof(rows[i].status), "%.47s", st);
					if (mt) snprintf(rows[i].last_modified_time, sizeof(rows[i].last_modified_time), "%.63s", mt);
				}
				bool recent_active = false;
				if (!killed && !status_is_running(rows[i].status) && not_idle == 0 && active_children == 0) {
					inspect_transcript_live(rows[i].id, &recent_active, NULL, NULL, NULL, 0u, NULL, 0u);
				}
				rows[i].is_running = !killed && (status_is_running(rows[i].status) || not_idle != 0 || active_children > 0 || recent_active);
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}

	/* Stable sort: lil xan ALWAYS first (index 0), then stable alphabetical/id order
	 * so pinned tabs never reshuffle on every last_modified_time or view_time tick. */
	for (size_t i = 1u; i < n; i++) {
		pinned_row_t key = rows[i];
		bool key_lil = (strcmp(key.id, "cc2d7e88-3b3b-467b-84ff-d5587c44944c") == 0 ||
		                strcasecmp(key.title, "lil xan") == 0);
		size_t j = i;
		while (j > 0u) {
			bool prev_lil = (strcmp(rows[j - 1u].id, "cc2d7e88-3b3b-467b-84ff-d5587c44944c") == 0 ||
			                 strcasecmp(rows[j - 1u].title, "lil xan") == 0);
			bool should_swap = false;
			if (key_lil && !prev_lil) {
				should_swap = true;
			} else if (!key_lil && !prev_lil) {
				int cmp = strcasecmp(rows[j - 1u].title, key.title);
				if (cmp > 0 || (cmp == 0 && strcmp(rows[j - 1u].id, key.id) > 0)) {
					should_swap = true;
				}
			}
			if (!should_swap) break;
			rows[j] = rows[j - 1u];
			j--;
		}
		rows[j] = key;
	}

	/* Determine last-focused pinned tab: highest last_user_view_time, then highest mod_sec, then rows[0] */
	char active_cid[80] = "";
	int64_t best_view = -1;
	int64_t best_mod = -1;
	for (size_t i = 0u; i < n; i++) {
		if (rows[i].view_sec > best_view ||
		    (rows[i].view_sec == best_view && rows[i].mod_sec > best_mod)) {
			best_view = rows[i].view_sec;
			best_mod = rows[i].mod_sec;
			snprintf(active_cid, sizeof(active_cid), "%.79s", rows[i].id);
		}
	}
	if (active_cid[0] == '\0' && n > 0u) {
		snprintf(active_cid, sizeof(active_cid), "%.79s", rows[0].id);
	}
	char eactive[112];
	json_escape_into(active_cid, eactive, sizeof(eactive));

	size_t pos = (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"source\":\"annotations_pbtxt\",\"active_conversation_id\":\"%s\",\"pinned\":[",
		eactive
	);
	uint32_t count = 0u;
	for (size_t i = 0u; i < n && pos + 640u < cap; i++) {
		bool is_run = rows[i].is_running;
		bool is_unread = (rows[i].mod_sec > 0 && rows[i].view_sec > 0 && rows[i].mod_sec > rows[i].view_sec);
		char ecid[112], etitle[224], epid[112], ews[256], emtime[80];
		json_escape_into(rows[i].id, ecid, sizeof(ecid));
		json_escape_into(rows[i].title[0] ? rows[i].title : rows[i].id, etitle, sizeof(etitle));
		json_escape_into(rows[i].project_id, epid, sizeof(epid));
		json_escape_into(rows[i].workspace_uris, ews, sizeof(ews));
		json_escape_into(rows[i].last_modified_time, emtime, sizeof(emtime));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"title\":\"%s\",\"pinned\":true,\"project_id\":\"%s\","
			"\"workspace_uris\":\"%s\",\"workspace\":\"%s\",\"status\":\"%s\","
			"\"is_running\":%s,\"unread\":%s,"
			"\"last_modified_time\":\"%s\",\"updated_at\":\"%s\",\"last_user_view_time\":%lld}",
			count ? "," : "", ecid, etitle, epid, ews, ews,
			is_run ? "running" : "idle", is_run ? "true" : "false",
			is_unread ? "true" : "false", emtime, emtime,
			(long long)rows[i].view_sec
		));
		count++;
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	free(ov_snap);
	free(rows);
	return pos;
}

static size_t render_preferences_json(char *out, size_t cap) {
	char last_model[96] = "MODEL_PLACEHOLDER_M537";
	bool onboarding_done = false;
	FILE *f = fopen("/home/dev/.gemini/antigravity/antigravity_state.pbtxt", "r");
	if (f) {
		char line[256];
		while (fgets(line, sizeof(line), f)) {
			if (strstr(line, "last_selected_agent_model:")) {
				const char *p = strchr(line, ':');
				if (p) {
					p++;
					while (*p == ' ' || *p == '\t') p++;
					size_t w = 0u;
					while (*p && *p != '\n' && *p != '\r' && *p != ' ' && w + 1u < sizeof(last_model)) {
						last_model[w++] = *p++;
					}
					last_model[w] = '\0';
				}
			} else if (strstr(line, "AGENT_ONBOARDING_STATE_COMPLETED")) {
				onboarding_done = true;
			}
		}
		fclose(f);
	}
	char emodel[128];
	json_escape_into(last_model, emodel, sizeof(emodel));
	return (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"source\":\"antigravity_state.pbtxt\",\"theme\":\"tmobile-card\","
		"\"wallpaper\":\"tmobile-velvet\",\"snow\":true,\"browser_tabs\":\"top\",\"sidebar\":\"left\","
		"\"zoom_level\":0,\"default_model\":\"%s\",\"onboarding_completed\":%s}",
		emodel, onboarding_done ? "true" : "false"
	);
}

static size_t render_models_json(char *out, size_t cap) {
	/* Stock Antigravity devbox models + custom_models parsed from antigravity_state.pbtxt */
	size_t pos = (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"models\":["
		"{\"id\":\"orchestrator\",\"label\":\"Orchestrator\",\"family\":\"antigravity\",\"provider\":\"antigravity\",\"is_orchestrator\":true,\"usable\":true},"
		"{\"id\":\"gemini-carbon\",\"label\":\"Gemini Carbon\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-neon-medium\",\"label\":\"Gemini Neon Medium\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-neon-low\",\"label\":\"Gemini Neon Low\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-helium-medium\",\"label\":\"Gemini Helium Medium\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-helium-low\",\"label\":\"Gemini Helium Low\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-hydrogen-medium\",\"label\":\"Gemini Hydrogen Medium\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"gemini-hydrogen-low\",\"label\":\"Gemini Hydrogen Low\",\"family\":\"gemini\",\"provider\":\"antigravity\",\"is_orchestrator\":false,\"usable\":true},"
		"{\"id\":\"claude-sonnet-5-5\",\"label\":\"Claude Sonnet 5.5\",\"family\":\"claude\",\"provider\":\"claude_code\",\"is_orchestrator\":false,\"usable\":true}"
	);
	uint32_t count = 9u;

	FILE *f = fopen("/home/dev/.gemini/antigravity/antigravity_state.pbtxt", "r");
	if (f) {
		char line[256];
		char cur_id[128] = "", cur_label[128] = "";
		while (fgets(line, sizeof(line), f) && pos + 320u < cap) {
			if (strstr(line, "model_name:")) {
				const char *q1 = strchr(line, '"');
				if (q1) {
					const char *q2 = strchr(q1 + 1, '"');
					if (q2 && q2 > q1 + 1) {
						size_t n = (size_t)(q2 - (q1 + 1));
						if (n >= sizeof(cur_id)) n = sizeof(cur_id) - 1u;
						memcpy(cur_id, q1 + 1, n);
						cur_id[n] = '\0';
					}
				}
			} else if (strstr(line, "display_name:") && cur_id[0] != '\0') {
				const char *q1 = strchr(line, '"');
				if (q1) {
					const char *q2 = strchr(q1 + 1, '"');
					if (q2 && q2 > q1 + 1) {
						size_t n = (size_t)(q2 - (q1 + 1));
						if (n >= sizeof(cur_label)) n = sizeof(cur_label) - 1u;
						memcpy(cur_label, q1 + 1, n);
						cur_label[n] = '\0';
					}
				}
				const char *fam = strstr(cur_id, "minimax") ? "minimax" :
				                  strstr(cur_id, "chatgpt") ? "openai" :
				                  (strstr(cur_id, "gemini") || strstr(cur_id, "aistudio")) ? "gemini" : "custom";
				const char *prov = strstr(cur_id, "minimax") ? "minimax_code" :
				                   strstr(cur_id, "chatgpt") ? "openai" : "antigravity";
				char eid[160], elbl[160];
				json_escape_into(cur_id, eid, sizeof(eid));
				json_escape_into(cur_label[0] ? cur_label : cur_id, elbl, sizeof(elbl));
				clamp_snprintf_pos(&pos, cap, snprintf(
					out + pos, cap - pos,
					",{\"id\":\"%s\",\"label\":\"%s\",\"family\":\"%s\","
					"\"provider\":\"%s\",\"is_orchestrator\":false,\"usable\":true}",
					eid, elbl, fam, prov
				));
				count++;
				cur_id[0] = '\0';
				cur_label[0] = '\0';
			}
		}
		fclose(f);
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static void parse_skill_md_meta(const char *path, char *name_out, size_t ncap, char *desc_out, size_t dcap) {
	name_out[0] = '\0';
	desc_out[0] = '\0';
	FILE *f = fopen(path, "r");
	if (!f) return;
	char line[256];
	int lines_read = 0;
	bool in_desc_block = false;
	while (fgets(line, sizeof(line), f) && lines_read < 40) {
		lines_read++;
		size_t l = strlen(line);
		while (l > 0u && (line[l - 1u] == '\n' || line[l - 1u] == '\r')) line[--l] = '\0';
		if (in_desc_block) {
			if (line[0] == ' ' || line[0] == '\t') {
				const char *v = line;
				while (*v == ' ' || *v == '\t') v++;
				if (*v != '\0') {
					size_t cur = strlen(desc_out);
					if (cur + 2u < dcap) {
						if (cur > 0u) desc_out[cur++] = ' ';
						snprintf(desc_out + cur, dcap - cur, "%.*s", (int)(dcap - cur - 1u), v);
					}
				}
				continue;
			}
			in_desc_block = false;
		}
		if (strncmp(line, "name:", 5) == 0 && name_out[0] == '\0') {
			const char *v = line + 5;
			while (*v == ' ' || *v == '\t' || *v == '"' || *v == '\'') v++;
			size_t vlen = strlen(v);
			while (vlen > 0u && (v[vlen - 1u] == '"' || v[vlen - 1u] == '\'' || v[vlen - 1u] == ' ')) vlen--;
			if (vlen >= ncap) vlen = ncap - 1u;
			memcpy(name_out, v, vlen);
			name_out[vlen] = '\0';
		} else if (strncmp(line, "description:", 12) == 0 && desc_out[0] == '\0') {
			const char *v = line + 12;
			while (*v == ' ' || *v == '\t') v++;
			if (strcmp(v, ">-") == 0 || strcmp(v, ">") == 0 || strcmp(v, ">+") == 0 ||
			    strcmp(v, "|-") == 0 || strcmp(v, "|") == 0 || strcmp(v, "|+") == 0 ||
			    *v == '\0') {
				in_desc_block = true;
			} else {
				if (*v == '"' || *v == '\'') v++;
				size_t vlen = strlen(v);
				while (vlen > 0u && (v[vlen - 1u] == '"' || v[vlen - 1u] == '\'' || v[vlen - 1u] == ' ')) vlen--;
				if (vlen >= dcap) vlen = dcap - 1u;
				memcpy(desc_out, v, vlen);
				desc_out[vlen] = '\0';
			}
		}
	}
	fclose(f);
}

static void scan_skills_dir(const char *base_dir, const char *source_tag, char *out, size_t cap, size_t *pos, uint32_t *count) {
	DIR *d = opendir(base_dir);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *pos + 512u < cap) {
		if (ent->d_name[0] == '.') continue;
		char md_path[512];
		snprintf(md_path, sizeof(md_path), "%s/%s/SKILL.md", base_dir, ent->d_name);
		struct stat st;
		if (stat(md_path, &st) != 0 || !S_ISREG(st.st_mode)) continue;
		char sname[96], sdesc[192], ename[128], edesc[256], epath[384];
		parse_skill_md_meta(md_path, sname, sizeof(sname), sdesc, sizeof(sdesc));
		if (sname[0] == '\0') snprintf(sname, sizeof(sname), "%.95s", ent->d_name);
		json_escape_into(sname, ename, sizeof(ename));
		json_escape_into(sdesc, edesc, sizeof(edesc));
		json_escape_into(md_path, epath, sizeof(epath));
		clamp_snprintf_pos(pos, cap, snprintf(
			out + *pos, cap - *pos,
			"%s{\"name\":\"%s\",\"source\":\"%s\",\"description\":\"%s\",\"path\":\"%s\"}",
			(*count) ? "," : "", ename, source_tag, edesc, epath
		));
		(*count)++;
	}
	closedir(d);
}

static size_t render_skills_json(char *out, size_t cap) {
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"skills\":[");
	uint32_t count = 0u;
	scan_skills_dir("/home/dev/.gemini/antigravity/builtin/skills", "builtin", out, cap, &pos, &count);
	/* Also scan plugin skills under /home/dev/.gemini/config/plugins/<plugin>/skills/<skill>/SKILL.md */
	const char *p_root = "/home/dev/.gemini/config/plugins";
	DIR *pd = opendir(p_root);
	if (pd) {
		struct dirent *pent;
		while ((pent = readdir(pd)) != NULL && pos + 512u < cap) {
			if (pent->d_name[0] == '.') continue;
			char pskills[448];
			snprintf(pskills, sizeof(pskills), "%s/%s/skills", p_root, pent->d_name);
			scan_skills_dir(pskills, pent->d_name, out, cap, &pos, &count);
		}
		closedir(pd);
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static bool ci_contains(const char *haystack, const char *needle) {
	if (!needle || needle[0] == '\0') return true;
	if (!haystack || haystack[0] == '\0') return false;
	size_t nlen = strlen(needle);
	for (const char *h = haystack; *h; h++) {
		size_t i = 0u;
		while (i < nlen && h[i] &&
		       tolower((unsigned char)h[i]) == tolower((unsigned char)needle[i])) {
			i++;
		}
		if (i == nlen) return true;
	}
	return false;
}

static void url_decode_into(const char *src, char *dst, size_t cap) {
	size_t w = 0u;
	for (size_t i = 0u; src && src[i] && w + 1u < cap; i++) {
		if (src[i] == '+') {
			dst[w++] = ' ';
		} else if (src[i] == '%' && isxdigit((unsigned char)src[i + 1u]) &&
		           isxdigit((unsigned char)src[i + 2u])) {
			char hx[3] = { src[i + 1u], src[i + 2u], '\0' };
			dst[w++] = (char)strtol(hx, NULL, 16);
			i += 2u;
		} else {
			dst[w++] = src[i];
		}
	}
	dst[w] = '\0';
}

static bool extract_json_int(const char *json, const char *key, int *out_val) {
	if (!json || !key || !out_val) return false;
	char pat[80];
	snprintf(pat, sizeof(pat), "\"%s\"", key);
	const char *p = strstr(json, pat);
	if (!p) return false;
	p += strlen(pat);
	while (*p == ' ' || *p == '\t' || *p == ':' || *p == '\r' || *p == '\n') p++;
	if (*p != '-' && !isdigit((unsigned char)*p)) return false;
	*out_val = atoi(p);
	return true;
}

static void scan_slash_skills(
	const char *base_dir,
	const char *source_tag,
	char *out,
	size_t cap,
	size_t *pos,
	uint32_t *count
) {
	DIR *d = opendir(base_dir);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *pos + 512u < cap) {
		if (ent->d_name[0] == '.') continue;
		char md_path[512];
		snprintf(md_path, sizeof(md_path), "%s/%s/SKILL.md", base_dir, ent->d_name);
		struct stat st;
		if (stat(md_path, &st) != 0 || !S_ISREG(st.st_mode)) continue;
		char sname[96], sdesc[192], ename[128], edesc[256];
		parse_skill_md_meta(md_path, sname, sizeof(sname), sdesc, sizeof(sdesc));
		if (sname[0] == '\0') snprintf(sname, sizeof(sname), "%.95s", ent->d_name);
		json_escape_into(sname, ename, sizeof(ename));
		json_escape_into(sdesc, edesc, sizeof(edesc));
		clamp_snprintf_pos(pos, cap, snprintf(
			out + *pos, cap - *pos,
			"%s{\"name\":\"/%s\",\"command\":\"%s\",\"description\":\"%s\","
			"\"category\":\"skill\",\"source\":\"%s\"}",
			(*count) ? "," : "", ename, ename, edesc, source_tag
		));
		(*count)++;
	}
	closedir(d);
}

static size_t render_slash_commands_json(char *out, size_t cap) {
	static const struct {
		const char *cmd;
		const char *desc;
	} builtins[] = {
		{ "goal",           "Set or inspect the active task goal" },
		{ "compact",        "Compact conversation history to save context" },
		{ "schedule",       "Schedule a one-shot or recurring task" },
		{ "browser",        "Open or drive the integrated browser session" },
		{ "plan",           "Draft an implementation plan before editing" },
		{ "grill-me",       "Run an adversarial review of the current plan or diff" },
		{ "teamwork",       "Coordinate multi-agent teamwork on the active task" },
		{ "learn",          "Capture reusable lessons into project rules or skills" },
		{ "boost",          "Enable high-effort reasoning for the current turn" },
		{ "swarm",          "Launch or manage a multi-agent swarm" },
		{ "blunt-rotation", "Rotate perspectives across specialist reviewers" },
		{ "site-auditor",   "Audit a live page for layout, console, and network issues" },
		{ "theme",          "Switch the active UI theme preset" },
		{ "plugin",         "Inspect or manage installed Antigravity plugins" },
		{ "automation",     "Create or troubleshoot background automations" }
	};
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"commands\":[");
	uint32_t count = 0u;
	for (size_t i = 0u; i < sizeof(builtins) / sizeof(builtins[0]) && pos + 256u < cap; i++) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"name\":\"/%s\",\"command\":\"%s\",\"description\":\"%s\","
			"\"category\":\"builtin\",\"source\":\"antigravity\"}",
			count ? "," : "", builtins[i].cmd, builtins[i].cmd, builtins[i].desc
		));
		count++;
	}
	scan_slash_skills("/home/dev/.gemini/antigravity/builtin/skills", "builtin-skill", out, cap, &pos, &count);
	scan_slash_skills("/home/dev/.gemini/antigravity/skills", "user-skill", out, cap, &pos, &count);
	const char *p_root = "/home/dev/.gemini/config/plugins";
	DIR *pd = opendir(p_root);
	if (pd) {
		struct dirent *pent;
		while ((pent = readdir(pd)) != NULL && pos + 512u < cap) {
			if (pent->d_name[0] == '.') continue;
			char pskills[448];
			snprintf(pskills, sizeof(pskills), "%s/%s/skills", p_root, pent->d_name);
			scan_slash_skills(pskills, pent->d_name, out, cap, &pos, &count);
		}
		closedir(pd);
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static void append_mention_item(
	char *out,
	size_t cap,
	size_t *pos,
	uint32_t *count,
	const char *q_filter,
	const char *type,
	const char *id,
	const char *label,
	const char *token,
	const char *detail
) {
	if (*pos + 512u >= cap) return;
	if (q_filter && q_filter[0] != '\0') {
		if (!ci_contains(id, q_filter) && !ci_contains(label, q_filter) &&
		    !ci_contains(type, q_filter) && !ci_contains(detail, q_filter)) {
			return;
		}
	}
	char eid[160], elbl[192], etok[256], edet[256];
	json_escape_into(id, eid, sizeof(eid));
	json_escape_into(label, elbl, sizeof(elbl));
	json_escape_into(token, etok, sizeof(etok));
	json_escape_into(detail ? detail : "", edet, sizeof(edet));
	clamp_snprintf_pos(pos, cap, snprintf(
		out + *pos, cap - *pos,
		"%s{\"type\":\"%s\",\"id\":\"%s\",\"label\":\"%s\",\"token\":\"%s\",\"detail\":\"%s\"}",
		(*count) ? "," : "", type, eid, elbl, etok, edet
	));
	(*count)++;
}

static void scan_mention_skills(
	const char *base_dir,
	const char *q_filter,
	char *out,
	size_t cap,
	size_t *pos,
	uint32_t *count
) {
	DIR *d = opendir(base_dir);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *pos + 512u < cap) {
		if (ent->d_name[0] == '.') continue;
		char md_path[512];
		snprintf(md_path, sizeof(md_path), "%s/%s/SKILL.md", base_dir, ent->d_name);
		struct stat st;
		if (stat(md_path, &st) != 0 || !S_ISREG(st.st_mode)) continue;
		char sname[96], sdesc[192], tok[160];
		parse_skill_md_meta(md_path, sname, sizeof(sname), sdesc, sizeof(sdesc));
		if (sname[0] == '\0') snprintf(sname, sizeof(sname), "%.95s", ent->d_name);
		snprintf(tok, sizeof(tok), "@[skill:\"%.95s\"]", sname);
		append_mention_item(out, cap, pos, count, q_filter, "skill", sname, sname, tok, sdesc);
	}
	closedir(d);
}

static size_t render_mentions_json(
	const char *q_filter,
	const csg_mcp_client_t *mcp,
	char *out,
	size_t cap
) {
	char eq[160];
	json_escape_into(q_filter ? q_filter : "", eq, sizeof(eq));
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"query\":\"%s\",\"mentions\":[", eq);
	uint32_t count = 0u;

	/* 1. Conversations from conversation_summaries.db */
	bool db_owned = false;
	sqlite3 *db = csg_get_ro_summaries_db(&db_owned);
	if (db) {
		const char *sql =
			"SELECT conversation_id, COALESCE(title,''), COALESCE(workspace_uris,''), COALESCE(status,'') "
			"FROM conversation_summaries "
			"WHERE COALESCE(title,'') != '' "
			"ORDER BY last_modified_time DESC LIMIT 20;";
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			while (sqlite3_step(stmt) == SQLITE_ROW && pos + 512u < cap) {
				const char *cid = (const char *)sqlite3_column_text(stmt, 0);
				const char *title = (const char *)sqlite3_column_text(stmt, 1);
				const char *ws = (const char *)sqlite3_column_text(stmt, 2);
				char tok[224];
				snprintf(tok, sizeof(tok), "@[conversation:\"%.120s\"]", title ? title : "");
				append_mention_item(out, cap, &pos, &count, q_filter,
				                    "conversation", cid ? cid : "", title ? title : "", tok, ws ? ws : "");
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}

	/* 2. Projects under /home/dev/src/ */
	DIR *pd = opendir("/home/dev/src");
	if (pd) {
		struct dirent *ent;
		while ((ent = readdir(pd)) != NULL && pos + 512u < cap) {
			if (ent->d_name[0] == '.') continue;
			char full[384];
			snprintf(full, sizeof(full), "/home/dev/src/%s", ent->d_name);
			struct stat st;
			if (stat(full, &st) == 0 && S_ISDIR(st.st_mode)) {
				char tok[160];
				snprintf(tok, sizeof(tok), "@[project:\"%.95s\"]", ent->d_name);
				append_mention_item(out, cap, &pos, &count, q_filter,
				                    "project", ent->d_name, ent->d_name, tok, full);
			}
		}
		closedir(pd);
	}

	/* 3. Skills */
	scan_mention_skills("/home/dev/.gemini/antigravity/builtin/skills", q_filter, out, cap, &pos, &count);
	scan_mention_skills("/home/dev/.gemini/antigravity/skills", q_filter, out, cap, &pos, &count);

	/* 4. Swarm / agent targets */
	static const struct {
		const char *id;
		const char *detail;
	} agents[] = {
		{ "orchestrator", "Agent orchestrator and runtime" },
		{ "coordinator",  "Swarm coordinator" },
		{ "ui-shell",     "Shell and layout surface" },
		{ "ui-composer",  "Composer, slash commands, and mentions" },
		{ "chat-runtime", "Conversation stream and message renderer" },
		{ "web",          "Web transport and live server" },
		{ "sync",         "E2EE sync chain and storage" }
	};
	for (size_t i = 0u; i < sizeof(agents) / sizeof(agents[0]); i++) {
		char tok[64];
		snprintf(tok, sizeof(tok), "@%s", agents[i].id);
		append_mention_item(out, cap, &pos, &count, q_filter,
		                    "agent", agents[i].id, agents[i].id, tok, agents[i].detail);
	}

	/* 5. MCP servers */
	{
		char det[128];
		snprintf(det, sizeof(det), "%s/%s (%u tools)",
		         (mcp && mcp->connected) ? mcp->server_name : "holywisp-mcp",
		         (mcp && mcp->connected) ? mcp->server_version : "2.0.0-c11",
		         mcp ? mcp->tool_count : 0u);
		append_mention_item(out, cap, &pos, &count, q_filter,
		                    "mcp", "holywisp-mcp", "holywisp-mcp", "@[mcp:\"holywisp-mcp\"]", det);
	}

	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

/* Queued messages store (static, zero heap allocations) */
#define CSG_MSG_QUEUE_MAX 64u

typedef struct {
	bool active;
	char id[64];
	char conversation_id[64];
	char target[128];
	char text[512];
	uint64_t created_ms;
} csg_queued_msg_t;

static csg_queued_msg_t g_msg_queue[CSG_MSG_QUEUE_MAX];
static size_t g_msg_queue_len = 0u;

static bool is_safe_conv_id(const char *id);

static bool extract_json_bool_field(const char *json, const char *key, bool *out_val);
static void clamp_snprintf_pos(size_t *pos, size_t cap, int n);

#define CSG_PLUGIN_OVERRIDES_MAX 64u

typedef struct {
	bool used;
	char id[64];
	bool installed;
	bool enabled;
	char display_name[96];
	char description[256];
} csg_plugin_state_t;

static csg_plugin_state_t g_plugin_states[CSG_PLUGIN_OVERRIDES_MAX];
static bool g_plugin_states_loaded = false;

static void get_plugin_state_path(char *out, size_t cap) {
	const char *env_p = getenv("CSG_PLUGIN_STATE_PATH");
	if (env_p && env_p[0] != '\0') {
		snprintf(out, cap, "%s", env_p);
		return;
	}
	const char *xdg = getenv("XDG_STATE_HOME");
	const char *home = getenv("HOME");
	char dir[320];
	if (xdg && xdg[0] != '\0') {
		snprintf(dir, sizeof(dir), "%.240s/cantseegravity", xdg);
	} else if (home && home[0] != '\0') {
		snprintf(dir, sizeof(dir), "%.240s/.local/state/cantseegravity", home);
	} else {
		snprintf(dir, sizeof(dir), "/tmp/cantseegravity-state");
	}
	(void)mkdir(dir, 0700);
	snprintf(out, cap, "%s/plugins_state.json", dir);
}

static bool is_safe_plugin_id(const char *id) {
	if (!id || id[0] == '\0' || strlen(id) > 60u) return false;
	for (size_t i = 0u; id[i]; i++) {
		unsigned char c = (unsigned char)id[i];
		if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
		      (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.')) {
			return false;
		}
	}
	if (strstr(id, "..") != NULL) return false;
	return true;
}

static csg_plugin_state_t *find_or_alloc_plugin_state(const char *id, bool create) {
	if (!is_safe_plugin_id(id)) return NULL;
	for (size_t i = 0u; i < CSG_PLUGIN_OVERRIDES_MAX; i++) {
		if (g_plugin_states[i].used && strcmp(g_plugin_states[i].id, id) == 0) {
			return &g_plugin_states[i];
		}
	}
	if (!create) return NULL;
	for (size_t i = 0u; i < CSG_PLUGIN_OVERRIDES_MAX; i++) {
		if (!g_plugin_states[i].used) {
			memset(&g_plugin_states[i], 0, sizeof(g_plugin_states[i]));
			g_plugin_states[i].used = true;
			snprintf(g_plugin_states[i].id, sizeof(g_plugin_states[i].id), "%.63s", id);
			g_plugin_states[i].installed = true;
			g_plugin_states[i].enabled = true;
			return &g_plugin_states[i];
		}
	}
	return NULL;
}

static void load_plugin_states(void) {
	if (g_plugin_states_loaded) return;
	g_plugin_states_loaded = true;
	char spath[384];
	get_plugin_state_path(spath, sizeof(spath));
	FILE *f = fopen(spath, "rb");
	if (!f) return;
	static _Thread_local char sbuf[32768];
	size_t n = fread(sbuf, 1u, sizeof(sbuf) - 1u, f);
	fclose(f);
	sbuf[n] = '\0';
	const char *p = sbuf;
	while ((p = strstr(p, "\"id\":\"")) != NULL) {
		const char *end = strchr(p, '}');
		if (!end) break;
		char seg[512];
		size_t sl = (size_t)(end - p);
		if (sl >= sizeof(seg)) sl = sizeof(seg) - 1u;
		memcpy(seg, p, sl);
		seg[sl] = '\0';
		char pid[64] = "";
		if (extract_json_str(seg, "id", pid, sizeof(pid)) && is_safe_plugin_id(pid)) {
			csg_plugin_state_t *st = find_or_alloc_plugin_state(pid, true);
			if (st) {
				extract_json_bool_field(seg, "installed", &st->installed);
				extract_json_bool_field(seg, "enabled", &st->enabled);
				extract_json_str(seg, "displayName", st->display_name, sizeof(st->display_name));
				extract_json_str(seg, "description", st->description, sizeof(st->description));
			}
		}
		p = end + 1;
	}
}

static bool save_plugin_states(void) {
	char spath[384], tpath[416];
	get_plugin_state_path(spath, sizeof(spath));
	snprintf(tpath, sizeof(tpath), "%s.tmp", spath);
	int fd = open(tpath, O_WRONLY | O_CREAT | O_TRUNC, 0600);
	if (fd < 0) return false;
	static _Thread_local char out[32768];
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(out, sizeof(out), "{\"plugins\":["));
	bool first = true;
	for (size_t i = 0u; i < CSG_PLUGIN_OVERRIDES_MAX && pos + 512u < sizeof(out); i++) {
		if (!g_plugin_states[i].used) continue;
		char eid[96], edisp[160], edesc[384];
		json_escape_into(g_plugin_states[i].id, eid, sizeof(eid));
		json_escape_into(g_plugin_states[i].display_name, edisp, sizeof(edisp));
		json_escape_into(g_plugin_states[i].description, edesc, sizeof(edesc));
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"id\":\"%s\",\"installed\":%s,\"enabled\":%s,\"displayName\":\"%s\",\"description\":\"%s\"}",
			first ? "" : ",", eid,
			g_plugin_states[i].installed ? "true" : "false",
			g_plugin_states[i].enabled ? "true" : "false",
			edisp, edesc
		));
		first = false;
	}
	if (pos + 4u < sizeof(out)) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos++] = '\n';
		out[pos] = '\0';
	}
	ssize_t wr = write(fd, out, pos);
	(void)fsync(fd);
	close(fd);
	if (wr != (ssize_t)pos) {
		unlink(tpath);
		return false;
	}
	if (rename(tpath, spath) != 0) {
		unlink(tpath);
		return false;
	}
	return true;
}

static void scan_plugins_dir(
	const char *dir_path,
	bool is_builtin,
	char *out,
	size_t cap,
	size_t *pos,
	uint32_t *count,
	char seen_ids[][64],
	size_t *seen_len,
	size_t seen_max
) {
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *seen_len < seen_max && (*pos) + 1024u < cap) {
		if (ent->d_name[0] == '.') continue;
		if (!is_safe_plugin_id(ent->d_name)) continue;

		char mpath[512];
		snprintf(mpath, sizeof(mpath), "%s/%s/plugin.json", dir_path, ent->d_name);
		FILE *mf = fopen(mpath, "rb");
		if (!mf) continue;
		char mbuf[4096];
		size_t mr = fread(mbuf, 1u, sizeof(mbuf) - 1u, mf);
		fclose(mf);
		mbuf[mr] = '\0';

		char pid[64] = "", disp[96] = "", ver[32] = "", desc[256] = "", logo[256] = "";
		if (!extract_json_str(mbuf, "name", pid, sizeof(pid)) || pid[0] == '\0') {
			snprintf(pid, sizeof(pid), "%.63s", ent->d_name);
		}
		if (!extract_json_str(mbuf, "displayName", disp, sizeof(disp)) || disp[0] == '\0') {
			snprintf(disp, sizeof(disp), "%.95s", pid);
		}
		extract_json_str(mbuf, "version", ver, sizeof(ver));
		extract_json_str(mbuf, "description", desc, sizeof(desc));
		extract_json_str(mbuf, "logo", logo, sizeof(logo));

		bool dup = false;
		for (size_t si = 0u; si < *seen_len; si++) {
			if (strcmp(seen_ids[si], pid) == 0) { dup = true; break; }
		}
		if (dup) continue;
		snprintf(seen_ids[(*seen_len)++], 64u, "%.63s", pid);

		bool installed = true;
		bool enabled = true;
		const csg_plugin_state_t *ov = find_or_alloc_plugin_state(pid, false);
		if (ov) {
			installed = ov->installed;
			enabled = ov->enabled;
		}

		char epid[96], edisp[160], ever[64], edesc[384], elogo[384];
		json_escape_into(pid, epid, sizeof(epid));
		json_escape_into(disp, edisp, sizeof(edisp));
		json_escape_into(ver[0] ? ver : "1.0.0", ever, sizeof(ever));
		json_escape_into(desc, edesc, sizeof(edesc));
		json_escape_into(logo, elogo, sizeof(elogo));

		clamp_snprintf_pos(pos, cap, snprintf(
			out + *pos, cap - *pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"displayName\":\"%s\",\"version\":\"%s\","
			"\"description\":\"%s\",\"logo\":\"%s\",\"builtin\":%s,\"installed\":%s,\"enabled\":%s}",
			(*count) ? "," : "", epid, epid, edisp, ever, edesc, elogo,
			is_builtin ? "true" : "false",
			installed ? "true" : "false",
			enabled ? "true" : "false"
		));
		(*count)++;
	}
	closedir(d);
}

static size_t render_plugins_json(char *out, size_t cap) {
	load_plugin_states();
	size_t pos = 0u;
	out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(out, cap, "{\"ok\":true,\"plugins\":["));

	char seen_ids[64][64];
	size_t seen_len = 0u;
	uint32_t count = 0u;

	scan_plugins_dir("/home/dev/.gemini/config/plugins", false, out, cap, &pos, &count, seen_ids, &seen_len, 64u);
	scan_plugins_dir("/home/dev/.gemini/antigravity/builtin/plugins", true, out, cap, &pos, &count, seen_ids, &seen_len, 64u);

	/* Include any dynamically installed plugins persisted in plugins_state.json */
	for (size_t i = 0u; i < CSG_PLUGIN_OVERRIDES_MAX && pos + 768u < cap; i++) {
		if (!g_plugin_states[i].used || !g_plugin_states[i].installed) continue;
		bool dup = false;
		for (size_t si = 0u; si < seen_len; si++) {
			if (strcmp(seen_ids[si], g_plugin_states[i].id) == 0) { dup = true; break; }
		}
		if (dup) continue;
		char epid[96], edisp[160], edesc[384];
		json_escape_into(g_plugin_states[i].id, epid, sizeof(epid));
		json_escape_into(g_plugin_states[i].display_name[0] ? g_plugin_states[i].display_name : g_plugin_states[i].id, edisp, sizeof(edisp));
		json_escape_into(g_plugin_states[i].description, edesc, sizeof(edesc));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"displayName\":\"%s\",\"version\":\"1.0.0\","
			"\"description\":\"%s\",\"logo\":\"\",\"builtin\":false,\"installed\":true,\"enabled\":%s}",
			count ? "," : "", epid, epid, edisp, edesc,
			g_plugin_states[i].enabled ? "true" : "false"
		));
		count++;
	}

	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

#define CSG_AUTOMATIONS_MAX 64u

typedef struct {
	bool     used;
	char     id[48];
	char     name[96];
	char     cron[64];
	char     prompt[512];
	char     workspace[160];
	bool     enabled;
	uint64_t created_at_ms;
	uint64_t last_run_ms;
	char     last_status[32];
	uint32_t run_count;
} csg_automation_t;

static csg_automation_t g_automations[CSG_AUTOMATIONS_MAX];
static bool g_automations_loaded = false;

static void get_automations_path(char *out, size_t cap) {
	const char *env_p = getenv("CSG_AUTOMATIONS_PATH");
	if (env_p && env_p[0] != '\0') {
		snprintf(out, cap, "%s", env_p);
		return;
	}
	snprintf(out, cap, "/home/dev/.gemini/antigravity/automations.json");
}

static csg_automation_t *find_automation_by_id(const char *id) {
	if (!id || id[0] == '\0') return NULL;
	for (size_t i = 0u; i < CSG_AUTOMATIONS_MAX; i++) {
		if (g_automations[i].used && strcmp(g_automations[i].id, id) == 0) {
			return &g_automations[i];
		}
	}
	return NULL;
}

static void load_automations(void) {
	if (g_automations_loaded) return;
	g_automations_loaded = true;
	char apath[384];
	get_automations_path(apath, sizeof(apath));
	FILE *f = fopen(apath, "rb");
	if (!f) return;
	static _Thread_local char abuf[65536];
	size_t n = fread(abuf, 1u, sizeof(abuf) - 1u, f);
	fclose(f);
	abuf[n] = '\0';
	const char *p = abuf;
	while ((p = strstr(p, "\"id\":\"")) != NULL) {
		const char *end = strchr(p, '}');
		if (!end) break;
		char seg[1024];
		size_t sl = (size_t)(end - p);
		if (sl >= sizeof(seg)) sl = sizeof(seg) - 1u;
		memcpy(seg, p, sl);
		seg[sl] = '\0';
		char aid[48] = "";
		if (extract_json_str(seg, "id", aid, sizeof(aid)) && is_safe_plugin_id(aid)) {
			csg_automation_t *a = find_automation_by_id(aid);
			if (!a) {
				for (size_t i = 0u; i < CSG_AUTOMATIONS_MAX; i++) {
					if (!g_automations[i].used) { a = &g_automations[i]; break; }
				}
			}
			if (a) {
				memset(a, 0, sizeof(*a));
				a->used = true;
				snprintf(a->id, sizeof(a->id), "%.47s", aid);
				extract_json_str(seg, "name", a->name, sizeof(a->name));
				extract_json_str(seg, "cron", a->cron, sizeof(a->cron));
				extract_json_str(seg, "prompt", a->prompt, sizeof(a->prompt));
				extract_json_str(seg, "workspace", a->workspace, sizeof(a->workspace));
				extract_json_str(seg, "last_status", a->last_status, sizeof(a->last_status));
				a->enabled = true;
				(void)extract_json_bool_field(seg, "enabled", &a->enabled);
				int rc = 0;
				if (extract_json_int(seg, "run_count", &rc) && rc >= 0) a->run_count = (uint32_t)rc;
			}
		}
		p = end + 1;
	}
}

static bool save_automations(void) {
	char apath[384], tpath[416];
	get_automations_path(apath, sizeof(apath));
	snprintf(tpath, sizeof(tpath), "%s.tmp", apath);
	int fd = open(tpath, O_WRONLY | O_CREAT | O_TRUNC, 0600);
	if (fd < 0) return false;
	static _Thread_local char out[65536];
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(out, sizeof(out), "{\"automations\":["));
	bool first = true;
	for (size_t i = 0u; i < CSG_AUTOMATIONS_MAX && pos + 1024u < sizeof(out); i++) {
		if (!g_automations[i].used) continue;
		char eid[64], ename[160], ecron[96], eprompt[768], ews[224], elst[64];
		json_escape_into(g_automations[i].id, eid, sizeof(eid));
		json_escape_into(g_automations[i].name, ename, sizeof(ename));
		json_escape_into(g_automations[i].cron, ecron, sizeof(ecron));
		json_escape_into(g_automations[i].prompt, eprompt, sizeof(eprompt));
		json_escape_into(g_automations[i].workspace, ews, sizeof(ews));
		json_escape_into(g_automations[i].last_status, elst, sizeof(elst));
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"cron\":\"%s\",\"prompt\":\"%s\","
			"\"workspace\":\"%s\",\"enabled\":%s,\"created_at_ms\":%llu,"
			"\"last_run_ms\":%llu,\"last_status\":\"%s\",\"run_count\":%u}",
			first ? "" : ",", eid, ename, ecron, eprompt, ews,
			g_automations[i].enabled ? "true" : "false",
			(unsigned long long)g_automations[i].created_at_ms,
			(unsigned long long)g_automations[i].last_run_ms,
			elst, g_automations[i].run_count
		));
		first = false;
	}
	if (pos + 4u < sizeof(out)) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos++] = '\n';
		out[pos] = '\0';
	}
	ssize_t wr = write(fd, out, pos);
	(void)fsync(fd);
	close(fd);
	if (wr != (ssize_t)pos) { unlink(tpath); return false; }
	if (rename(tpath, apath) != 0) { unlink(tpath); return false; }
	return true;
}

static size_t render_automations_json(char *out, size_t cap) {
	load_automations();
	size_t pos = 0u;
	out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(out, cap, "{\"ok\":true,\"automations\":["));
	uint32_t count = 0u;
	for (size_t i = 0u; i < CSG_AUTOMATIONS_MAX && pos + 1024u < cap; i++) {
		if (!g_automations[i].used) continue;
		char eid[64], ename[160], ecron[96], eprompt[768], ews[224], elst[64];
		json_escape_into(g_automations[i].id, eid, sizeof(eid));
		json_escape_into(g_automations[i].name[0] ? g_automations[i].name : g_automations[i].id, ename, sizeof(ename));
		json_escape_into(g_automations[i].cron, ecron, sizeof(ecron));
		json_escape_into(g_automations[i].prompt, eprompt, sizeof(eprompt));
		json_escape_into(g_automations[i].workspace, ews, sizeof(ews));
		json_escape_into(g_automations[i].last_status[0] ? g_automations[i].last_status : "idle", elst, sizeof(elst));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"cron\":\"%s\",\"schedule\":\"%s\","
			"\"prompt\":\"%s\",\"workspace\":\"%s\",\"enabled\":%s,"
			"\"created_at_ms\":%llu,\"last_run_ms\":%llu,\"last_status\":\"%s\",\"run_count\":%u}",
			count ? "," : "", eid, ename, ecron, ecron, eprompt, ews,
			g_automations[i].enabled ? "true" : "false",
			(unsigned long long)g_automations[i].created_at_ms,
			(unsigned long long)g_automations[i].last_run_ms,
			elst, g_automations[i].run_count
		));
		count++;
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static bool conversation_exists_any(const char *conv_id_in) {
	if (!conv_id_in || !is_safe_conv_id(conv_id_in)) return false;
	const csg_conv_override_t *ov = find_conv_override(conv_id_in);
	if (ov) {
		if (ov->deleted) return false;
		if (ov->active) return true;
	}
	char bdir[384];
	snprintf(bdir, sizeof(bdir), "%.240s/%.80s", get_brain_root_dir(), conv_id_in);
	struct stat st;
	if (stat(bdir, &st) == 0 && S_ISDIR(st.st_mode)) {
		return true;
	}
	bool found = false;
	bool db_owned = false;
	sqlite3 *db = csg_get_ro_summaries_db(&db_owned);
	if (db) {
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(
			db,
			"SELECT 1 FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;",
			-1, &stmt, NULL) == SQLITE_OK && stmt) {
			sqlite3_bind_text(stmt, 1, conv_id_in, -1, SQLITE_STATIC);
			if (sqlite3_step(stmt) == SQLITE_ROW) found = true;
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}
	return found;
}

static size_t render_single_conversation_json(const char *conv_id_in, char *out, size_t cap) {
	if (!conv_id_in || !is_safe_conv_id(conv_id_in) || !out || cap == 0u) return 0u;
	char title[256] = "";
	char preview[256] = "";
	char status[64] = "";
	char workspace[256] = "";
	char agent_name[96] = "";
	int step_count = 0;
	bool found = false;

	bool db_owned = false;
	sqlite3 *db = csg_get_ro_summaries_db(&db_owned);
	if (db) {
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(
			db,
			"SELECT COALESCE(title,''), COALESCE(preview,''), COALESCE(status,''), "
			"COALESCE(workspace_uris,''), COALESCE(agent_name,''), COALESCE(step_count,0) "
			"FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;",
			-1, &stmt, NULL) == SQLITE_OK && stmt) {
			sqlite3_bind_text(stmt, 1, conv_id_in, -1, SQLITE_STATIC);
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				found = true;
				const char *t = (const char *)sqlite3_column_text(stmt, 0);
				const char *p = (const char *)sqlite3_column_text(stmt, 1);
				const char *s = (const char *)sqlite3_column_text(stmt, 2);
				const char *w = (const char *)sqlite3_column_text(stmt, 3);
				const char *a = (const char *)sqlite3_column_text(stmt, 4);
				step_count = sqlite3_column_int(stmt, 5);
				if (t) snprintf(title, sizeof(title), "%.255s", t);
				if (p) snprintf(preview, sizeof(preview), "%.255s", p);
				if (s) snprintf(status, sizeof(status), "%.63s", s);
				if (w) snprintf(workspace, sizeof(workspace), "%.255s", w);
				if (a) snprintf(agent_name, sizeof(agent_name), "%.95s", a);
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}
	if (!found) {
		char bdir[384];
		snprintf(bdir, sizeof(bdir), "%.240s/%.80s", get_brain_root_dir(), conv_id_in);
		struct stat st;
		if (stat(bdir, &st) == 0 && S_ISDIR(st.st_mode)) {
			found = true;
			snprintf(title, sizeof(title), "%.80s", conv_id_in);
		}
	}
	if (!found) return 0u;

	const csg_conv_override_t *ov = find_conv_override(conv_id_in);
	if (ov && ov->deleted) return 0u;
	if (ov && ov->title[0] != '\0') {
		snprintf(title, sizeof(title), "%.255s", ov->title);
	}
	bool pinned = (ov && ov->pinned > 0);
	bool archived = (ov && ov->archived == 1);

	char ecid[112], etitle[384], eprev[384], est[96], ews[384], ean[160];
	json_escape_into(conv_id_in, ecid, sizeof(ecid));
	json_escape_into(title[0] ? title : conv_id_in, etitle, sizeof(etitle));
	json_escape_into(preview, eprev, sizeof(eprev));
	json_escape_into(status, est, sizeof(est));
	json_escape_into(workspace, ews, sizeof(ews));
	json_escape_into(agent_name, ean, sizeof(ean));

	return (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"id\":\"%s\",\"conversation_id\":\"%s\",\"title\":\"%s\",\"name\":\"%s\","
		"\"preview\":\"%s\",\"status\":\"%s\",\"workspace\":\"%s\",\"agent_name\":\"%s\","
		"\"step_count\":%d,\"pinned\":%s,\"archived\":%s}",
		ecid, ecid, etitle, etitle, eprev, est, ews, ean,
		step_count, pinned ? "true" : "false", archived ? "true" : "false"
	);
}

static size_t render_queue_json(const char *action, const csg_queued_msg_t *extra_item, const char *extra_key, char *out, size_t cap) {
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"action\":\"%s\",", action ? action : "list");
	if (extra_item && extra_key && pos + 1024u < cap) {
		char ecid[96], etgt[192], etxt[768];
		json_escape_into(extra_item->conversation_id, ecid, sizeof(ecid));
		json_escape_into(extra_item->target, etgt, sizeof(etgt));
		json_escape_into(extra_item->text, etxt, sizeof(etxt));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"\"%s\":{\"id\":\"%s\",\"conversation_id\":\"%s\",\"target\":\"%s\","
			"\"text\":\"%s\",\"created_ms\":%llu},",
			extra_key, extra_item->id, ecid, etgt, etxt,
			(unsigned long long)extra_item->created_ms
		));
	}
	if (pos + 16u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "\"queue\":["));
	}
	for (size_t i = 0u; i < g_msg_queue_len && pos + 1024u < cap; i++) {
		char ecid[96], etgt[192], etxt[768];
		json_escape_into(g_msg_queue[i].conversation_id, ecid, sizeof(ecid));
		json_escape_into(g_msg_queue[i].target, etgt, sizeof(etgt));
		json_escape_into(g_msg_queue[i].text, etxt, sizeof(etxt));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"index\":%zu,\"conversation_id\":\"%s\","
			"\"target\":\"%s\",\"text\":\"%s\",\"created_ms\":%llu}",
			i ? "," : "", g_msg_queue[i].id, i, ecid, etgt, etxt,
			(unsigned long long)g_msg_queue[i].created_ms
		));
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%zu}", g_msg_queue_len));
	return pos;
}

static size_t encode_pb_string_field(uint8_t *buf, size_t cap, uint8_t field_num, const char *s) {
	if (!s || s[0] == '\0') return 0u;
	size_t slen = strlen(s);
	if (slen > 125u) slen = 125u;
	if (cap < slen + 2u) return 0u;
	buf[0] = (uint8_t)((field_num << 3) | 2u);
	buf[1] = (uint8_t)slen;
	memcpy(buf + 2u, s, slen);
	return slen + 2u;
}

static size_t encode_send_user_msg_pb(uint8_t *buf, size_t cap, const char *conv_id, const char *text) {
	size_t n = 0u;
	n += encode_pb_string_field(buf + n, cap - n, 1u, conv_id);
	uint8_t item[132];
	size_t item_len = encode_pb_string_field(item, sizeof(item), 1u, text);
	if (item_len > 0u && item_len <= 127u && n + item_len + 2u <= cap) {
		buf[n++] = (uint8_t)((2u << 3) | 2u);
		buf[n++] = (uint8_t)item_len;
		memcpy(buf + n, item, item_len);
		n += item_len;
	}
	return n;
}

static uint32_t count_cross_mentions(const char *text) {
	if (!text) return 0u;
	uint32_t n = 0u;
	const char *p = text;
	while ((p = strstr(p, "@[")) != NULL) {
		n++;
		p += 2;
	}
	return n;
}

static bool is_safe_model_id(const char *m) {
	if (!m || m[0] == '\0') return false;
	if (m[0] == '.' || m[0] == '-') return false;
	size_t len = strlen(m);
	if (len > 64u) return false;
	for (size_t i = 0u; i < len; i++) {
		unsigned char c = (unsigned char)m[i];
		if (!(isalnum(c) || c == '.' || c == '_' || c == '-')) {
			return false;
		}
		if (c == '.' && i > 0u && m[i - 1u] == '.') {
			return false;
		}
	}
	return true;
}

static int run_agy_agents_send(
	const char *recipient,
	const char *text,
	const char *from_id,
	const char *title,
	char *out_buf,
	size_t out_cap
) {
	if (!recipient || recipient[0] == '\0' || !text) return -1;
	if (from_id && from_id[0] == '-') return -1;
	if (title && title[0] == '-') return -1;
	int pipefd[2];
	if (pipe(pipefd) != 0) return -1;
	pid_t pid = fork();
	if (pid < 0) {
		close(pipefd[0]);
		close(pipefd[1]);
		return -1;
	}
	if (pid == 0) {
		close(pipefd[0]);
		dup2(pipefd[1], STDOUT_FILENO);
		dup2(pipefd[1], STDERR_FILENO);
		close(pipefd[1]);
		const char *argv_list[14];
		int argc_n = 0;
		argv_list[argc_n++] = "/home/dev/.local/bin/agy-agents";
		argv_list[argc_n++] = "send";
		argv_list[argc_n++] = "--json";
		if (from_id && from_id[0] != '\0') {
			argv_list[argc_n++] = "--from";
			argv_list[argc_n++] = from_id;
		}
		if (title && title[0] != '\0') {
			argv_list[argc_n++] = "--title";
			argv_list[argc_n++] = title;
		}
		argv_list[argc_n++] = "--";
		argv_list[argc_n++] = recipient;
		argv_list[argc_n++] = text;
		argv_list[argc_n] = NULL;
		execv("/home/dev/.local/bin/agy-agents", (char *const *)argv_list);
		_exit(127);
	}
	close(pipefd[1]);
	/* Non-blocking pipe read + poll + WNOHANG waitpid under a 10s deadline so a hung child cannot wedge a worker. */
	int pflags = fcntl(pipefd[0], F_GETFL, 0);
	if (pflags >= 0) {
		(void)fcntl(pipefd[0], F_SETFL, pflags | O_NONBLOCK);
	}
	uint64_t deadline_ms = now_epoch_ms() + 10000ULL;
	bool timed_out = false;
	size_t total = 0u;
	if (out_buf && out_cap > 0u) out_buf[0] = '\0';
	for (;;) {
		uint64_t now_ms = now_epoch_ms();
		if (now_ms >= deadline_ms) {
			timed_out = true;
			break;
		}
		int wait_ms = (int)(deadline_ms - now_ms);
		if (wait_ms > 250) wait_ms = 250;
		struct pollfd pfd;
		pfd.fd = pipefd[0];
		pfd.events = POLLIN;
		pfd.revents = 0;
		int pr = poll(&pfd, 1, wait_ms);
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (pr == 0) continue;
		if (pfd.revents & (POLLIN | POLLHUP | POLLERR)) {
			bool eof = false;
			for (;;) {
				char sink[512];
				ssize_t r;
				if (out_buf && out_cap > 1u && total + 1u < out_cap) {
					r = read(pipefd[0], out_buf + total, out_cap - 1u - total);
					if (r > 0) {
						total += (size_t)r;
						out_buf[total] = '\0';
						continue;
					}
				} else {
					r = read(pipefd[0], sink, sizeof(sink));
					if (r > 0) continue;
				}
				if (r == 0) {
					eof = true;
					break;
				}
				if (errno == EINTR) continue;
				if (errno == EAGAIN || errno == EWOULDBLOCK) break;
				eof = true;
				break;
			}
			if (eof) break;
		}
	}
	close(pipefd[0]);
	int status = 0;
	if (timed_out) {
		kill(pid, SIGKILL);
		(void)waitpid(pid, &status, 0);
		return -1;
	}
	for (;;) {
		pid_t w = waitpid(pid, &status, WNOHANG);
		if (w == pid) break;
		if (w < 0) {
			if (errno == EINTR) continue;
			return -1;
		}
		if (now_epoch_ms() >= deadline_ms) {
			kill(pid, SIGKILL);
			(void)waitpid(pid, &status, 0);
			return -1;
		}
		(void)poll(NULL, 0, 20);
	}
	if (WIFEXITED(status)) return WEXITSTATUS(status);
	return -1;
}

static int run_upstream_ai_completion(
	const char *provider,
	const char *api_key,
	const char *model,
	const char *prompt,
	char *out_buf,
	size_t out_cap
) {
	if (!provider || !api_key || !api_key[0] || !prompt || !prompt[0]) return -1;
	if (strpbrk(api_key, "\r\n") != NULL) return -1;
	if (model && model[0] != '\0' && !is_safe_model_id(model)) return -1;

	char eprompt[768];
	json_escape_into(prompt, eprompt, sizeof(eprompt));
	char url[320];
	char payload[1280];
	char auth_val[CSG_MAX_HEADER_VALUE];
	const char *auth_hdr_name = NULL;
	int url_len = 0;
	int auth_len = 0;
	int payload_len = 0;

	if (strcmp(provider, "gemini") == 0) {
		const char *gmod = (model && strncmp(model, "gemini", 6) == 0 && is_safe_model_id(model)) ? model : "gemini-2.5-flash";
		url_len = snprintf(url, sizeof(url),
		                   "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent",
		                   gmod);
		auth_hdr_name = "x-goog-api-key";
		auth_len = snprintf(auth_val, sizeof(auth_val), "%s", api_key);
		payload_len = snprintf(payload, sizeof(payload),
		                       "{\"contents\":[{\"parts\":[{\"text\":\"%s\"}]}]}", eprompt);
	} else {
		const char *omod = (model && strncmp(model, "gpt", 3) == 0 && is_safe_model_id(model)) ? model : "gpt-4o-mini";
		url_len = snprintf(url, sizeof(url), "https://api.openai.com/v1/chat/completions");
		auth_hdr_name = "Authorization";
		auth_len = snprintf(auth_val, sizeof(auth_val), "Bearer %s", api_key);
		payload_len = snprintf(payload, sizeof(payload),
		                       "{\"model\":\"%s\",\"messages\":[{\"role\":\"user\",\"content\":\"%s\"}]}",
		                       omod, eprompt);
	}
	if (url_len <= 0 || (size_t)url_len >= sizeof(url) ||
	    auth_len <= 0 || (size_t)auth_len >= sizeof(auth_val) ||
	    payload_len <= 0 || (size_t)payload_len >= sizeof(payload)) {
		memset(auth_val, 0, sizeof(auth_val));
		return -1;
	}

	csg_header_list_t hdrs;
	memset(&hdrs, 0, sizeof(hdrs));
	snprintf(hdrs.items[0].name, sizeof(hdrs.items[0].name), "Content-Type");
	snprintf(hdrs.items[0].value, sizeof(hdrs.items[0].value), "application/json");
	snprintf(hdrs.items[1].name, sizeof(hdrs.items[1].name), "%s", auth_hdr_name);
	snprintf(hdrs.items[1].value, sizeof(hdrs.items[1].value), "%s", auth_val);
	hdrs.count = 2u;

	csg_http_request_t req;
	memset(&req, 0, sizeof(req));
	req.method = "POST";
	req.url = url;
	req.headers = &hdrs;
	req.body = (const uint8_t *)payload;
	req.body_len = (size_t)payload_len;
	req.verify_peer = true;
	req.connect_timeout_ms = 10000u;
	req.recv_timeout_ms = 20000u;
	req.max_response_bytes = (out_buf && out_cap > 1u) ? (out_cap - 1u) : 65536u;

	csg_http_response_t resp;
	memset(&resp, 0, sizeof(resp));
	int rc = csg_http_client_request(&req, &resp);
	memset(auth_val, 0, sizeof(auth_val));
	memset(&hdrs, 0, sizeof(hdrs));

	if (rc != CSG_HTTP_OK) {
		csg_http_response_free(&resp);
		return -1;
	}

	if (out_buf && out_cap > 1u) {
		size_t copy_len = resp.body_len;
		if (copy_len >= out_cap) copy_len = out_cap - 1u;
		if (copy_len > 0u && resp.body) {
			memcpy(out_buf, resp.body, copy_len);
		}
		out_buf[copy_len] = '\0';
	}
	int status = resp.status_code;
	csg_http_response_free(&resp);
	return (status >= 200 && status < 300) ? 0 : -1;
}

static bool extract_upstream_reply_text(const char *provider, const char *resp_json, char *out, size_t cap) {
	if (!resp_json || !out || cap == 0u) return false;
	out[0] = '\0';
	if (strcmp(provider, "gemini") == 0) {
		const char *cand = strstr(resp_json, "\"candidates\"");
		if (!cand) return false;
		return extract_json_str(cand, "text", out, cap) && out[0] != '\0';
	}
	const char *ch = strstr(resp_json, "\"choices\"");
	if (!ch) return false;
	return extract_json_str(ch, "content", out, cap) && out[0] != '\0';
}

static void send_sse_headers(int fd) {
	char hdr[1024];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 200 OK\r\n"
		"Content-Type: text/event-stream; charset=utf-8\r\n"
		"Access-Control-Allow-Origin: %s\r\n"
		"Access-Control-Allow-Credentials: true\r\n"
		"Access-Control-Allow-Private-Network: true\r\n"
		"Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\n"
		"Access-Control-Allow-Headers: Content-Type, Authorization, X-CSG-CSRF, Connect-Protocol-Version, x-codeium-csrf-token\r\n"
		"Vary: Origin, Cookie, Authorization\r\n"
		"Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0\r\n"
		"Pragma: no-cache\r\n"
		"Expires: 0\r\n"
		"Surrogate-Control: no-store\r\n"
		"CDN-Cache-Control: no-store\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"X-Accel-Buffering: no\r\n"
		"Transfer-Encoding: chunked\r\n"
		"Connection: close\r\n"
		"\r\n",
		g_cors_origin
	);
	if (hlen > 0) {
		send_all(fd, (const uint8_t *)hdr, (size_t)hlen);
	}
}

static void send_sse_chunk(int fd, const char *data, size_t len) {
	if (!data || len == 0u) return;
	char prefix[32];
	int plen = snprintf(prefix, sizeof(prefix), "%zx\r\n", len);
	if (plen > 0) {
		send_all(fd, (const uint8_t *)prefix, (size_t)plen);
		send_all(fd, (const uint8_t *)data, len);
		send_all(fd, (const uint8_t *)"\r\n", 2u);
	}
}

static void send_sse_event(int fd, const char *event_name, const char *json_data) {
	const size_t ev_buf_cap = 81920u;
	char *ev_buf = (char *)malloc(ev_buf_cap);
	if (!ev_buf) return;
	int n = snprintf(ev_buf, ev_buf_cap, "event: %s\ndata: %s\n\n",
	                 event_name ? event_name : "message",
	                 json_data ? json_data : "{}");
	if (n > 0) {
		size_t len = (size_t)n;
		if (len >= ev_buf_cap) len = ev_buf_cap - 1u;
		send_sse_chunk(fd, ev_buf, len);
	}
	free(ev_buf);
}

static void send_sse_end(int fd) {
	send_all(fd, (const uint8_t *)"0\r\n\r\n", 5u);
}

static bool is_safe_conv_id(const char *id) {
	if (!id || id[0] == '\0') return false;
	for (size_t i = 0u; id[i]; i++) {
		unsigned char c = (unsigned char)id[i];
		if (!isalnum(c) && c != '-' && c != '_') return false;
	}
	return true;
}

static const char *mime_from_filename(const char *name) {
	if (!name) return "application/octet-stream";
	const char *dot = strrchr(name, '.');
	if (!dot) return "application/octet-stream";
	if (strcasecmp(dot, ".png") == 0) return "image/png";
	if (strcasecmp(dot, ".jpg") == 0 || strcasecmp(dot, ".jpeg") == 0) return "image/jpeg";
	if (strcasecmp(dot, ".webp") == 0) return "image/webp";
	if (strcasecmp(dot, ".gif") == 0) return "image/gif";
	if (strcasecmp(dot, ".svg") == 0) return "image/svg+xml";
	if (strcasecmp(dot, ".pdf") == 0) return "application/pdf";
	if (strcasecmp(dot, ".txt") == 0 || strcasecmp(dot, ".md") == 0 ||
	    strcasecmp(dot, ".c") == 0 || strcasecmp(dot, ".h") == 0 ||
	    strcasecmp(dot, ".js") == 0 || strcasecmp(dot, ".ts") == 0 ||
	    strcasecmp(dot, ".py") == 0 || strcasecmp(dot, ".rs") == 0) return "text/plain; charset=utf-8";
	if (strcasecmp(dot, ".json") == 0) return "application/json; charset=utf-8";
	return "application/octet-stream";
}

static void url_encode_path_into(const char *src, char *dst, size_t cap) {
	static const char hex[] = "0123456789ABCDEF";
	size_t w = 0u;
	for (size_t i = 0u; src && src[i] && w + 4u < cap; i++) {
		unsigned char c = (unsigned char)src[i];
		if (isalnum(c) || c == '/' || c == '-' || c == '_' || c == '.' || c == '~') {
			dst[w++] = (char)c;
		} else {
			dst[w++] = '%';
			dst[w++] = hex[(c >> 4) & 0x0Fu];
			dst[w++] = hex[c & 0x0Fu];
		}
	}
	dst[w] = '\0';
}

static void sanitize_basename(const char *in, char *out, size_t cap) {
	if (!out || cap < 8u) return;
	const char *base = in ? strrchr(in, '/') : NULL;
	const char *p = base ? (base + 1) : (in ? in : "");
	size_t w = 0u;
	while (*p && w + 1u < cap) {
		unsigned char c = (unsigned char)*p++;
		if (isalnum(c) || c == '-' || c == '_' || c == '.') {
			out[w++] = (char)c;
		} else {
			out[w++] = '_';
		}
	}
	out[w] = '\0';
	if (w == 0u || out[0] == '.' || strstr(out, "..") != NULL) {
		snprintf(out, cap, "upload.bin");
	}
}

static int b64_val(unsigned char c) {
	if (c >= 'A' && c <= 'Z') return (int)(c - 'A');
	if (c >= 'a' && c <= 'z') return (int)(c - 'a' + 26);
	if (c >= '0' && c <= '9') return (int)(c - '0' + 52);
	if (c == '+' || c == '-') return 62;
	if (c == '/' || c == '_') return 63;
	return -1;
}

static size_t base64_decode_into(const char *src, uint8_t *dst, size_t cap) {
	if (!src || !dst || cap == 0u) return 0u;
	/* Skip optional data:<mime>;base64, prefix */
	const char *comma = strstr(src, "base64,");
	if (comma && (comma - src) < 64) src = comma + 7;
	size_t out_len = 0u;
	uint32_t acc = 0u;
	int bits = 0;
	for (const char *p = src; *p && *p != '"'; p++) {
		unsigned char c = (unsigned char)*p;
		if (c == '=' || isspace(c)) continue;
		int v = b64_val(c);
		if (v < 0) continue;
		acc = (acc << 6) | (uint32_t)v;
		bits += 6;
		if (bits >= 8) {
			bits -= 8;
			if (out_len < cap) {
				dst[out_len++] = (uint8_t)((acc >> bits) & 0xFFu);
			}
		}
	}
	return out_len;
}

static void extract_user_attachments_json(const char *raw_content, char *out, size_t cap) {
	if (!out || cap < 3u) return;
	out[0] = '[';
	out[1] = ']';
	out[2] = '\0';
	if (!raw_content || raw_content[0] == '\0') return;
	const char *prefix = "/home/dev/.gemini/antigravity/brain/";
	size_t plen = strlen(prefix);
	size_t pos = 0u;
	out[pos++] = '[';
	uint32_t count = 0u;
	char seen[8][320];
	const char *p = raw_content;
	while ((p = strstr(p, prefix)) != NULL && count < 8u && pos + 384u < cap) {
		const char *end = p + plen;
		while (*end && !isspace((unsigned char)*end) && *end != '"' && *end != '\'' &&
		       *end != ')' && *end != '>' && *end != ',') {
			end++;
		}
		size_t path_len = (size_t)(end - p);
		if (path_len > plen && path_len < 320u) {
			char apath[320];
			memcpy(apath, p, path_len);
			apath[path_len] = '\0';
			bool dup = false;
			for (uint32_t si = 0u; si < count; si++) {
				if (strcmp(seen[si], apath) == 0) {
					dup = true;
					break;
				}
			}
			if (dup) {
				p = end;
				continue;
			}
			snprintf(seen[count], sizeof(seen[count]), "%s", apath);
			/* Emit relative brain/<conv>/... token so SSR zero-leak path redaction never rewrites it to [redacted-path] */
			char rel_att[320];
			if (strncmp(apath, prefix, plen) == 0) {
				snprintf(rel_att, sizeof(rel_att), "brain/%s", apath + plen);
			} else {
				snprintf(rel_att, sizeof(rel_att), "%s", apath);
			}
			const char *slash = strrchr(rel_att, '/');
			const char *fname = slash ? (slash + 1) : rel_att;
			const char *mime = mime_from_filename(fname);
			char epath[384], enc_path[448], efname[160], emime[96];
			json_escape_into(rel_att, epath, sizeof(epath));
			url_encode_path_into(rel_att, enc_path, sizeof(enc_path));
			json_escape_into(fname, efname, sizeof(efname));
			json_escape_into(mime, emime, sizeof(emime));
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos,
				"%s{\"path\":\"%s\",\"url\":\"/api/attachments?path=%s\","
				"\"filename\":\"%s\",\"mime\":\"%s\"}",
				count ? "," : "", epath, enc_path, efname, emime
			));
			count++;
		}
		p = end;
	}
	if (pos + 2u <= cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
}

static void strip_user_request_xml(const char *in, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!in || in[0] == '\0') return;
	const char *start = in;
	const char *open_tag = strstr(in, "<USER_REQUEST>");
	if (open_tag) {
		start = open_tag + 14;
		while (*start == '\n' || *start == '\r' || *start == ' ') start++;
	}
	const char *end = start + strlen(start);
	const char *close_tag = strstr(start, "</USER_REQUEST>");
	if (close_tag && close_tag < end) end = close_tag;
	const char *meta_tag = strstr(start, "<ADDITIONAL_METADATA>");
	if (meta_tag && meta_tag < end) end = meta_tag;
	while (end > start && (end[-1] == '\n' || end[-1] == '\r' || end[-1] == ' ' || end[-1] == '\t')) {
		end--;
	}
	size_t n = (size_t)(end - start);
	if (n >= cap) n = cap - 1u;
	if (n > 0u) memcpy(out, start, n);
	out[n] = '\0';
}

static void unquote_json_arg_str(char *s) {
	if (!s || s[0] == '\0') return;
	size_t len = strlen(s);
	/* Strip matching surrounding literal quotes added when args are JSON-encoded strings */
	if (len >= 2u && s[0] == '"' && s[len - 1u] == '"') {
		size_t w = 0u;
		for (size_t i = 1u; i + 1u < len; i++) {
			if (s[i] == '\\' && i + 2u < len) {
				char nxt = s[i + 1u];
				if (nxt == '"' || nxt == '\\' || nxt == '/') {
					s[w++] = nxt;
					i++;
					continue;
				}
				if (nxt == 'n' || nxt == 'r' || nxt == 't') {
					s[w++] = ' ';
					i++;
					continue;
				}
			}
			s[w++] = s[i];
		}
		s[w] = '\0';
	} else {
		/* Trim stray trailing literal quote from truncated JSON-encoded arg */
		if (len > 0u && s[len - 1u] == '"') s[--len] = '\0';
		if (len > 0u && s[0] == '"') memmove(s, s + 1u, len);
	}
}

static bool is_json_quote_escaped(const char *start, const char *p) {
	size_t bs = 0u;
	while (p > start && p[-1] == '\\') {
		bs++;
		p--;
	}
	return (bs & 1u) != 0u;
}

static void extract_tool_call_names_json(const char *line, char *out, size_t cap) {
	if (!out || cap < 3u) return;
	out[0] = '[';
	out[1] = ']';
	out[2] = '\0';
	if (!line) return;
	const char *tc = strstr(line, "\"tool_calls\"");
	if (!tc) return;
	const char *lb = strchr(tc, '[');
	if (!lb) return;
	/* Find matching closing bracket of tool_calls array */
	int depth = 0;
	bool in_str = false;
	const char *end = lb;
	for (; *end; end++) {
		if (*end == '"' && !is_json_quote_escaped(lb, end)) in_str = !in_str;
		else if (!in_str) {
			if (*end == '[') depth++;
			else if (*end == ']') {
				depth--;
				if (depth == 0) break;
			}
		}
	}
	size_t pos = 0u;
	out[pos++] = '[';
	uint32_t count = 0u;
	const char *p = lb + 1;
	while (p < end && count < 16u && pos + 256u < cap) {
		/* Find next top-level object '{' inside the tool_calls array */
		while (p < end && *p != '{') p++;
		if (p >= end) break;
		const char *obj_start = p;
		int odepth = 0;
		bool oin_str = false;
		const char *obj_end = obj_start;
		for (; obj_end < end; obj_end++) {
			if (*obj_end == '"' && !is_json_quote_escaped(obj_start, obj_end)) oin_str = !oin_str;
			else if (!oin_str) {
				if (*obj_end == '{') odepth++;
				else if (*obj_end == '}') {
					odepth--;
					if (odepth == 0) {
						obj_end++;
						break;
					}
				}
			}
		}
		if (odepth != 0) break;
		/* Find top-level "name" key at brace depth 1 inside this tool_call object */
		const char *nk = NULL;
		int kdepth = 0;
		bool kin_str = false;
		for (const char *q = obj_start; q < obj_end; q++) {
			if (*q == '"' && !is_json_quote_escaped(obj_start, q)) {
				if (!kin_str && kdepth == 1 && (size_t)(obj_end - q) >= 6u && memcmp(q, "\"name\"", 6u) == 0) {
					nk = q;
					break;
				}
				kin_str = !kin_str;
			} else if (!kin_str) {
				if (*q == '{') kdepth++;
				else if (*q == '}') kdepth--;
			}
		}
		char tname[64] = "";
		if (nk && extract_json_str(nk, "name", tname, sizeof(tname)) && tname[0] != '\0') {
			unquote_json_arg_str(tname);
			if (tname[0] == '\0') {
				p = obj_end;
				continue;
			}
			char et[96];
			json_escape_into(tname, et, sizeof(et));
			char tsum[160] = "", tpath[256] = "", tcmd[160] = "", tqry[128] = "";
			int tstart_line = 0, tend_line = 0;
			const char *ak = strstr(obj_start, "\"args\"");
			if (ak && ak < obj_end) {
				size_t seg = (size_t)(obj_end - ak);
				char argbuf[2048];
				if (seg >= sizeof(argbuf)) seg = sizeof(argbuf) - 1u;
				memcpy(argbuf, ak, seg);
				argbuf[seg] = '\0';
				extract_json_str(argbuf, "toolSummary", tsum, sizeof(tsum));
				extract_json_str(argbuf, "Path", tpath, sizeof(tpath));
				if (!tpath[0]) extract_json_str(argbuf, "path", tpath, sizeof(tpath));
				extract_json_str(argbuf, "CommandLine", tcmd, sizeof(tcmd));
				extract_json_str(argbuf, "Query", tqry, sizeof(tqry));
				if (!tqry[0]) extract_json_str(argbuf, "query", tqry, sizeof(tqry));
				extract_json_int(argbuf, "StartLine", &tstart_line);
				extract_json_int(argbuf, "EndLine", &tend_line);
				unquote_json_arg_str(tsum);
				unquote_json_arg_str(tpath);
				unquote_json_arg_str(tcmd);
				unquote_json_arg_str(tqry);
			}
			char esum[220], epath[320], ecmd[220], eqry[180];
			char obj[1408];
			size_t opos = 0u;
			if (tsum[0] || tpath[0] || tcmd[0] || tqry[0]) {
				clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, "%s{\"name\":\"%s\"", count ? "," : "", et));
				if (tsum[0] && opos + 256u < sizeof(obj)) {
					json_escape_into(tsum, esum, sizeof(esum));
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"toolSummary\":\"%s\"", esum));
				}
				if (tpath[0] && opos + 384u < sizeof(obj)) {
					json_escape_into(tpath, epath, sizeof(epath));
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"path\":\"%s\"", epath));
				}
				if (tcmd[0] && opos + 256u < sizeof(obj)) {
					json_escape_into(tcmd, ecmd, sizeof(ecmd));
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"command\":\"%s\"", ecmd));
				}
				if (tqry[0] && opos + 256u < sizeof(obj)) {
					json_escape_into(tqry, eqry, sizeof(eqry));
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"query\":\"%s\"", eqry));
				}
				if (tstart_line > 0 && opos + 64u < sizeof(obj)) {
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"startLine\":%d", tstart_line));
				}
				if (tend_line > 0 && opos + 64u < sizeof(obj)) {
					clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, ",\"endLine\":%d", tend_line));
				}
				if (opos + 2u <= sizeof(obj)) {
					obj[opos++] = '}';
					obj[opos] = '\0';
				}
			} else {
				clamp_snprintf_pos(&opos, sizeof(obj), snprintf(obj + opos, sizeof(obj) - opos, "%s\"%s\"", count ? "," : "", et));
			}
			if (opos + 2u < cap - pos) {
				memcpy(out + pos, obj, opos);
				pos += opos;
				out[pos] = '\0';
				count++;
			} else {
				break;
			}
		}
		p = obj_end;
	}
	if (pos + 2u <= cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
}

static void humanize_artifact_filename(const char *path, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!path || path[0] == '\0') return;
	const char *base = strrchr(path, '/');
	base = base ? (base + 1) : path;
	size_t len = strlen(base);
	if (len > 3u && strcasecmp(base + len - 3u, ".md") == 0) {
		len -= 3u;
	}
	if (len >= cap) len = cap - 1u;
	bool cap_next = true;
	size_t w = 0u;
	for (size_t i = 0u; i < len && w + 1u < cap; i++) {
		char c = base[i];
		if (c == '-' || c == '_') {
			out[w++] = ' ';
			cap_next = true;
		} else if (cap_next) {
			out[w++] = (char)toupper((unsigned char)c);
			cap_next = false;
		} else {
			out[w++] = c;
		}
	}
	out[w] = '\0';
}

static void extract_turn_artifacts_json(
	const char *line,
	const char *conv_id,
	char *out,
	size_t cap
) {
	if (!out || cap < 3u) return;
	out[0] = '[';
	out[1] = ']';
	out[2] = '\0';
	if (!line) return;
	const char *tc = strstr(line, "\"tool_calls\"");
	if (!tc) return;
	const char *lb = strchr(tc, '[');
	if (!lb) return;
	int depth = 0;
	bool in_str = false;
	const char *end = NULL;
	for (const char *q = lb; *q; q++) {
		if (*q == '"' && !is_json_quote_escaped(lb, q)) in_str = !in_str;
		else if (!in_str) {
			if (*q == '[') depth++;
			else if (*q == ']') {
				depth--;
				if (depth == 0) {
					end = q;
					break;
				}
			}
		}
	}
	if (!end) return;

	char brain_prefix[320] = "";
	if (conv_id && conv_id[0] != '\0') {
		snprintf(brain_prefix, sizeof(brain_prefix), "%.220s/%.80s/", get_brain_root_dir(), conv_id);
	}

	size_t pos = 0u;
	out[pos++] = '[';
	out[pos] = '\0';
	uint32_t count = 0u;
	const char *p = lb + 1;
	while (p < end && count < 8u && pos + 384u < cap) {
		while (p < end && *p != '{') p++;
		if (p >= end) break;
		const char *obj_start = p;
		int odepth = 0;
		bool oin_str = false;
		const char *obj_end = obj_start;
		for (; obj_end < end; obj_end++) {
			if (*obj_end == '"' && !is_json_quote_escaped(obj_start, obj_end)) oin_str = !oin_str;
			else if (!oin_str) {
				if (*obj_end == '{') odepth++;
				else if (*obj_end == '}') {
					odepth--;
					if (odepth == 0) {
						obj_end++;
						break;
					}
				}
			}
		}
		if (odepth != 0) break;

		char tname[64] = "";
		if (extract_bounded_json_str(obj_start, obj_end, "name", tname, sizeof(tname))) {
			unquote_json_arg_str(tname);
		}
		if (strcmp(tname, "write_file") == 0 || strcmp(tname, "edit_file") == 0) {
			const char *ak = strstr(obj_start, "\"args\"");
			if (ak && ak < obj_end) {
				char apath[512] = "";
				if (!extract_bounded_json_str(ak, obj_end, "Path", apath, sizeof(apath)) || apath[0] == '\0') {
					extract_bounded_json_str(ak, obj_end, "path", apath, sizeof(apath));
				}
				unquote_json_arg_str(apath);

				char meta_buf[1024] = "";
				bool has_meta = extract_bounded_json_str(ak, obj_end, "ArtifactMetadata", meta_buf, sizeof(meta_buf));
				if (!has_meta) {
					const char *mk = strstr(ak, "\"ArtifactMetadata\"");
					if (mk && mk < obj_end) {
						has_meta = true;
						const char *ob = strchr(mk, '{');
						if (ob && ob < obj_end) {
							size_t mlen = (size_t)(obj_end - ob);
							if (mlen >= sizeof(meta_buf)) mlen = sizeof(meta_buf) - 1u;
							memcpy(meta_buf, ob, mlen);
							meta_buf[mlen] = '\0';
						}
					}
				}

				bool is_brain_md = false;
				if (apath[0] != '\0' && brain_prefix[0] != '\0' &&
				    strncmp(apath, brain_prefix, strlen(brain_prefix)) == 0 &&
				    strstr(apath, "/.system_generated/") == NULL) {
					size_t plen = strlen(apath);
					if (plen > 3u && strcasecmp(apath + plen - 3u, ".md") == 0) {
						is_brain_md = true;
					}
				}

				if ((has_meta || is_brain_md) && apath[0] != '\0') {
					char summary[384] = "";
					if (meta_buf[0] != '\0') {
						extract_json_str(meta_buf, "Summary", summary, sizeof(summary));
						unquote_json_arg_str(summary);
					}
					char title[128] = "";
					humanize_artifact_filename(apath, title, sizeof(title));

					char etitle[192], esum[512], epath[640];
					json_escape_into(title, etitle, sizeof(etitle));
					json_escape_into(summary, esum, sizeof(esum));
					json_escape_into(apath, epath, sizeof(epath));

					/* Deduplicate same path within a single turn */
					char needle[660];
					snprintf(needle, sizeof(needle), "\"path\":\"%s\"", epath);
					if (strstr(out, needle) == NULL) {
						char item[1536];
						int ilen = snprintf(
							item, sizeof(item),
							"%s{\"title\":\"%s\",\"summary\":\"%s\",\"path\":\"%s\"}",
							count ? "," : "", etitle, esum, epath
						);
						if (ilen > 0 && (size_t)ilen + 2u < cap - pos) {
							memcpy(out + pos, item, (size_t)ilen);
							pos += (size_t)ilen;
							out[pos] = '\0';
							count++;
						}
					}
				}
			}
		}
		p = obj_end;
	}
	if (pos + 2u <= cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
}

static void format_worked_for_duration(int total_sec, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	if (total_sec < 1) total_sec = 1;
	if (total_sec >= 3600) {
		int hrs = total_sec / 3600;
		int mins = (total_sec % 3600) / 60;
		if (mins > 0) snprintf(out, cap, "%dh %dm", hrs, mins);
		else snprintf(out, cap, "%dh", hrs);
	} else if (total_sec >= 60) {
		int mins = total_sec / 60;
		int rem = total_sec % 60;
		if (rem > 0) snprintf(out, cap, "%dm %ds", mins, rem);
		else snprintf(out, cap, "%dm", mins);
	} else {
		snprintf(out, cap, "%ds", total_sec);
	}
}

static void stream_conversation_sse(
	int fd,
	csg_orch_rpc_ctx_t *rpc_ctx,
	const char *conv_id_in,
	int limit,
	long before_off,
	long since_seq
) {
	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	} else {
		char db_path_st[1024];
		(void)csg_conv_db_path(db_path_st, sizeof(db_path_st));
		sqlite3 *db = NULL;
		bool db_owned = false;
		if ((db = worker_acquire_ro_db(db_path_st, &db_owned)) != NULL) {
			sqlite3_stmt *stmt = NULL;
			if (sqlite3_prepare_v2(
				db,
				"SELECT conversation_id FROM conversation_summaries WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') ORDER BY CASE WHEN conversation_id = 'cc2d7e88-3b3b-467b-84ff-d5587c44944c' THEN 0 ELSE 1 END, last_modified_time DESC LIMIT 1;",
				-1, &stmt, NULL) == SQLITE_OK && stmt) {
				if (sqlite3_step(stmt) == SQLITE_ROW) {
					const char *cid = (const char *)sqlite3_column_text(stmt, 0);
					if (cid && is_safe_conv_id(cid)) {
						snprintf(conv_id, sizeof(conv_id), "%.79s", cid);
					}
				}
				sqlite3_finalize(stmt);
			}
			worker_release_ro_db(db, db_owned);
		}
		if (conv_id[0] == '\0') snprintf(conv_id, sizeof(conv_id), "active");
	}
	if (limit <= 0) limit = 20;
	if (limit > 50) limit = 50;

	conv_live_info_t live_info;
	lookup_conv_live_info(conv_id, &live_info);
	const char *live_status = live_info.is_running ? "running" : "idle";
	char efocus[256], esmsg[256];
	json_escape_into(live_info.focus, efocus, sizeof(efocus));
	json_escape_into(live_info.status_message, esmsg, sizeof(esmsg));

	send_sse_headers(fd);

	/* Flush initial meta event immediately (<1ms TTFB) */
	char meta_json[1024];
	snprintf(meta_json, sizeof(meta_json),
	         "{\"ok\":true,\"conversation_id\":\"%s\",\"limit\":%d,\"before\":%ld,"
	         "\"since_seq\":%ld,\"order\":\"chronological\",\"status\":\"%s\","
	         "\"is_running\":%s,\"subagents_running\":%d,\"focus\":\"%s\",\"status_message\":\"%s\","
	         "\"turn_started_at_ms\":%lld,\"step_started_at_ms\":%lld}",
	         conv_id, limit, before_off, since_seq, live_status,
	         live_info.is_running ? "true" : "false", live_info.subagents_running, efocus, esmsg,
	         (long long)live_info.turn_started_at_ms, (long long)live_info.step_started_at_ms);
	send_sse_event(fd, "meta", meta_json);

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	FILE *f = fopen(tpath, "rb");
	int streamed = 0;
	bool has_more = false;
	long next_before = 0;
	long last_seq = since_seq;

	if (f) {
		long fsize = -1;
		if (fseek(f, 0, SEEK_END) == 0) {
			fsize = ftell(f);
		}
		if (fsize < 0) fsize = 0;
		/* Fast path: ?since_seq= tailing when file has not grown past since_seq */
		if (since_seq > 0 && fsize <= since_seq) {
			fclose(f);
			char done_fast[1024];
			snprintf(done_fast, sizeof(done_fast),
			         "{\"ok\":true,\"conversation_id\":\"%s\",\"count\":0,"
			         "\"has_more\":false,\"next_before\":0,\"last_seq\":%ld,\"status\":\"%s\","
			         "\"is_running\":%s,\"subagents_running\":%d,\"focus\":\"%s\",\"status_message\":\"%s\","
			         "\"turn_started_at_ms\":%lld,\"step_started_at_ms\":%lld}",
			         conv_id, fsize, live_status,
			         live_info.is_running ? "true" : "false", live_info.subagents_running, efocus, esmsg,
			         (long long)live_info.turn_started_at_ms, (long long)live_info.step_started_at_ms);
			send_sse_event(fd, "done", done_fast);
			send_sse_end(fd);
			return;
		}

		typedef struct {
			long seq;
			int step_index;
			char role[16];
			char text[32768];
			char thinking[2048];
			char tool_calls[4096];
			char attachments[4096];
			char artifacts[2048];
			char created_at[48];
			int64_t started_at_ms;
			int64_t ended_at_ms;
			int duration_sec;
			int worked_for_sec;
		} clean_turn_t;
		typedef struct {
			char tail_buf[1048576];
			clean_turn_t turns[64];
			char raw_line[65536];
			char raw_content[32768];
			char ev_data[81920];
			char etext[65536];
			char ethink[4096];
		} sse_scratch_t;
		sse_scratch_t *sc = (sse_scratch_t *)malloc(sizeof(sse_scratch_t));
		if (!sc) {
			fclose(f);
			send_sse_end(fd);
			return;
		}
		long end_off = (before_off > 0 && before_off < fsize) ? before_off : fsize;
		char *tail_buf = sc->tail_buf;
		long win = (long)(sizeof(sc->tail_buf) - 1u);
		long start_off = (end_off > win) ? (end_off - win) : 0;
		if (since_seq > 0 && since_seq > start_off && since_seq < end_off) {
			start_off = since_seq;
		}
		size_t got = 0u;
		if (end_off > start_off && fseek(f, start_off, SEEK_SET) == 0) {
			long diff = end_off - start_off;
			size_t to_read = (diff > 0) ? (size_t)diff : 0u;
			if (to_read >= sizeof(sc->tail_buf)) to_read = sizeof(sc->tail_buf) - 1u;
			if (to_read > 0u) {
				got = fread(tail_buf, 1u, to_read, f);
			}
		}
		tail_buf[got] = '\0';
		fclose(f);

		clean_turn_t *turns = sc->turns;
		int turn_count = 0;
		int prose_count = 0;
		const bool ensure_prose_tail = (before_off == 0 && since_seq == 0);
		int max_tool_tail_slots = (limit > 10) ? (limit - 6) : limit;
		if (max_tool_tail_slots < 4) max_tool_tail_slots = 4;

		/* Scan backwards from end of tail_buf to collect up to `limit` clean turns.
		 * On initial load (before_off == 0 && since_seq == 0), collapse long tool-only
		 * tails so the latest visible user/assistant prose turns are never pushed out. */
		size_t cursor = got;
		while (cursor > 0u && (tail_buf[cursor - 1u] == '\n' || tail_buf[cursor - 1u] == '\r')) {
			cursor--;
		}
		char *raw_line = sc->raw_line;
		char *raw_content = sc->raw_content;
		int64_t next_non_user_ms = 0;
		while (cursor > 0u && turn_count < limit) {
			size_t line_end = cursor;
			size_t line_start = cursor;
			while (line_start > 0u && tail_buf[line_start - 1u] != '\n') {
				line_start--;
			}
			if (line_start == 0u && start_off > 0 && since_seq == 0) {
				has_more = true;
				next_before = start_off + (long)line_end;
				break;
			}
			long abs_end = start_off + (long)line_end;
			if (since_seq > 0 && abs_end <= since_seq) {
				break;
			}
			size_t llen = line_end - line_start;
			if (llen > 2u) {
				size_t copy_n = llen < (sizeof(sc->raw_line) - 1u) ? llen : (sizeof(sc->raw_line) - 1u);
				memcpy(raw_line, tail_buf + line_start, copy_n);
				raw_line[copy_n] = '\0';

				char ttype[32] = "";
				char line_cat[48] = "";
				extract_json_str(raw_line, "type", ttype, sizeof(ttype));
				extract_json_str(raw_line, "created_at", line_cat, sizeof(line_cat));
				int64_t line_ms = parse_iso8601_utc_ms(line_cat);
				if (strcmp(ttype, "USER_INPUT") == 0 || strcmp(ttype, "PLANNER_RESPONSE") == 0) {
					clean_turn_t *ct = &turns[turn_count];
					memset(ct, 0, sizeof(*ct));
					ct->seq = abs_end;
					ct->step_index = 0;
					extract_json_int(raw_line, "step_index", &ct->step_index);
					snprintf(ct->created_at, sizeof(ct->created_at), "%s", line_cat);
					ct->started_at_ms = line_ms;
					ct->ended_at_ms = line_ms;
					snprintf(ct->tool_calls, sizeof(ct->tool_calls), "[]");
					snprintf(ct->attachments, sizeof(ct->attachments), "[]");
					snprintf(ct->artifacts, sizeof(ct->artifacts), "[]");

					if (strcmp(ttype, "USER_INPUT") == 0) {
						raw_content[0] = '\0';
						extract_json_str(raw_line, "content", raw_content, sizeof(sc->raw_content));
						extract_user_attachments_json(raw_content, ct->attachments, sizeof(ct->attachments));
						strip_user_request_xml(raw_content, ct->text, sizeof(ct->text));
						snprintf(ct->role, sizeof(ct->role), "user");
						next_non_user_ms = 0;
						if (ct->text[0] != '\0' || strcmp(ct->attachments, "[]") != 0) {
							turn_count++;
							prose_count++;
							next_before = start_off + (long)line_start;
						}
					} else {
						snprintf(ct->role, sizeof(ct->role), "assistant");
						extract_json_str(raw_line, "content", ct->text, sizeof(ct->text));
						extract_tool_call_names_json(raw_line, ct->tool_calls, sizeof(ct->tool_calls));
						extract_turn_artifacts_json(raw_line, conv_id, ct->artifacts, sizeof(ct->artifacts));
						if (line_ms > 0 && next_non_user_ms > line_ms) {
							ct->ended_at_ms = next_non_user_ms;
							int64_t diff_ms = ct->ended_at_ms - ct->started_at_ms;
							int dsec = (int)((diff_ms + 500LL) / 1000LL);
							ct->duration_sec = dsec > 0 ? dsec : 1;
							ct->worked_for_sec = ct->duration_sec;
						}
						if (line_ms > 0) next_non_user_ms = line_ms;
						bool is_tool_only = (ct->text[0] == '\0' && strcmp(ct->tool_calls, "[]") != 0);
						if (is_tool_only && ensure_prose_tail && prose_count == 0 && turn_count >= max_tool_tail_slots) {
							/* Fold older tool-only steps into the oldest retained tool-only slot so
							 * worked_for_sec spans the full tool run while leaving room for prose turns. */
							clean_turn_t *oldest_tool = &turns[turn_count - 1];
							if (line_ms > 0 && (oldest_tool->started_at_ms == 0 || line_ms < oldest_tool->started_at_ms)) {
								oldest_tool->started_at_ms = line_ms;
								if (oldest_tool->ended_at_ms > oldest_tool->started_at_ms) {
									int dsec = (int)(((oldest_tool->ended_at_ms - oldest_tool->started_at_ms) + 500LL) / 1000LL);
									oldest_tool->duration_sec = dsec > 0 ? dsec : 1;
									oldest_tool->worked_for_sec = oldest_tool->duration_sec;
								}
							}
							next_before = start_off + (long)line_start;
						} else if (ct->text[0] != '\0' || strcmp(ct->tool_calls, "[]") != 0) {
							if (ct->text[0] != '\0') prose_count++;
							turn_count++;
							next_before = start_off + (long)line_start;
						}
					}
				} else if (line_ms > 0 && next_non_user_ms == 0) {
					next_non_user_ms = line_ms;
				}
			}
			cursor = (line_start > 0u) ? (line_start - 1u) : 0u;
		}
		if (next_before > 0 && since_seq == 0) has_more = true;

		/* Compute exact group worked_for_sec across consecutive tool-only turns in chronological order */
		for (int i = turn_count - 1; i >= 0; ) {
			if (strcmp(turns[i].role, "assistant") == 0 && turns[i].text[0] == '\0' && strcmp(turns[i].tool_calls, "[]") != 0) {
				int g_first = i;
				int g_last = i;
				while (g_last - 1 >= 0 &&
				       strcmp(turns[g_last - 1].role, "assistant") == 0 &&
				       turns[g_last - 1].text[0] == '\0' &&
				       strcmp(turns[g_last - 1].tool_calls, "[]") != 0) {
					g_last--;
				}
				int64_t g_start = turns[g_first].started_at_ms;
				int64_t g_end = turns[g_last].ended_at_ms;
				if (g_last - 1 >= 0 && strcmp(turns[g_last - 1].role, "assistant") == 0 && turns[g_last - 1].started_at_ms > g_end) {
					g_end = turns[g_last - 1].started_at_ms;
				}
				if (g_start > 0 && g_end > g_start) {
					int g_sec = (int)(((g_end - g_start) + 500LL) / 1000LL);
					if (g_sec < 1) g_sec = 1;
					for (int k = g_first; k >= g_last; k--) {
						turns[k].worked_for_sec = g_sec;
					}
				}
				i = g_last - 1;
			} else {
				i--;
			}
		}

		/* Emit in chronological order (oldest -> newest) */
		char *ev_data = sc->ev_data;
		char *etext = sc->etext;
		char *ethink = sc->ethink;
		for (int i = turn_count - 1; i >= 0; i--) {
			const clean_turn_t *ct = &turns[i];
			json_escape_into(ct->text, etext, sizeof(sc->etext));
			json_escape_into(ct->thinking, ethink, sizeof(sc->ethink));
			char ecat[80], wf_lbl[48] = "";
			json_escape_into(ct->created_at, ecat, sizeof(ecat));
			if (ct->worked_for_sec > 0) {
				char dur[24];
				format_worked_for_duration(ct->worked_for_sec, dur, sizeof(dur));
				snprintf(wf_lbl, sizeof(wf_lbl), "Worked for %s", dur);
			}
			snprintf(ev_data, sizeof(sc->ev_data),
			         "{\"seq\":%ld,\"step_index\":%d,\"conversation_id\":\"%s\","
			         "\"role\":\"%s\",\"text\":\"%s\",\"thinking\":\"%s\","
			         "\"tool_calls\":%s,\"attachments\":%s,\"artifacts\":%s,\"created_at\":\"%s\","
			         "\"started_at_ms\":%lld,\"ended_at_ms\":%lld,\"duration_sec\":%d,"
			         "\"worked_for_sec\":%d,\"worked_for_label\":\"%s\",\"status\":\"%s\"}",
			         ct->seq, ct->step_index, conv_id, ct->role, etext, ethink,
			         ct->tool_calls, ct->attachments, ct->artifacts[0] ? ct->artifacts : "[]", ecat,
			         (long long)ct->started_at_ms, (long long)ct->ended_at_ms,
			         ct->duration_sec, ct->worked_for_sec, wf_lbl, live_status);
			send_sse_event(fd, "turn", ev_data);
			if (ct->seq > last_seq) last_seq = ct->seq;
			streamed++;
		}
		free(sc);
		if (fsize > last_seq) last_seq = fsize;
	} else {
		if (rpc_ctx) {
			uint8_t pb_req[128];
			uint8_t pb_resp[512];
			size_t rlen = 0u;
			size_t pb_len = encode_pb_string_field(pb_req, sizeof(pb_req), 1u, conv_id);
			csg_connect_status_t st = csg_orch_connectrpc_dispatch(
				rpc_ctx,
				"/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
				pb_req, pb_len, pb_resp, sizeof(pb_resp), &rlen
			);
			char traj_json[256];
			snprintf(traj_json, sizeof(traj_json),
			         "{\"conversation_id\":\"%s\",\"rpc\":\"GetCascadeTrajectory\","
			         "\"rpc_status\":%d,\"trajectory_bytes\":%zu}",
			         conv_id, (int)st, rlen);
			send_sse_event(fd, "trajectory", traj_json);
		}
	}

	char done_json[1024];
	snprintf(done_json, sizeof(done_json),
	         "{\"ok\":true,\"conversation_id\":\"%s\",\"count\":%d,\"has_more\":%s,"
	         "\"oldest_seq\":%ld,\"next_before\":%ld,\"last_seq\":%ld,\"status\":\"%s\","
	         "\"is_running\":%s,\"subagents_running\":%d,\"focus\":\"%s\",\"status_message\":\"%s\","
	         "\"turn_started_at_ms\":%lld,\"step_started_at_ms\":%lld}",
	         conv_id, streamed, has_more ? "true" : "false", next_before, next_before, last_seq, live_status,
	         live_info.is_running ? "true" : "false", live_info.subagents_running, efocus, esmsg,
	         (long long)live_info.turn_started_at_ms, (long long)live_info.step_started_at_ms);
	send_sse_event(fd, "done", done_json);
	send_sse_end(fd);
}

static bool http_local_proxy_req(
	uint16_t port,
	const char *method,
	const char *path,
	const char *body,
	char *out_body,
	size_t out_cap,
	size_t *out_len
) {
	if (out_len) *out_len = 0u;
	if (!method || !path || !out_body || out_cap == 0u) return false;
	out_body[0] = '\0';

	int fd = socket(AF_INET, SOCK_STREAM, 0);
	if (fd < 0) return false;
	struct timeval tv;
	tv.tv_sec = 0;
	tv.tv_usec = 800000;
	setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
	setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));

	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_port = htons(port);
	sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	if (connect(fd, (struct sockaddr *)&sa, sizeof(sa)) != 0) {
		close(fd);
		return false;
	}

	char req[1024];
	size_t blen = body ? strlen(body) : 0u;
	int rlen = 0;
	if (blen > 0u) {
		rlen = snprintf(
			req, sizeof(req),
			"%s %s HTTP/1.1\r\n"
			"Host: 127.0.0.1:%u\r\n"
			"Content-Type: application/json\r\n"
			"Content-Length: %zu\r\n"
			"Connection: close\r\n\r\n%s",
			method, path, (unsigned)port, blen, body
		);
	} else {
		rlen = snprintf(
			req, sizeof(req),
			"%s %s HTTP/1.1\r\n"
			"Host: 127.0.0.1:%u\r\n"
			"Connection: close\r\n\r\n",
			method, path, (unsigned)port
		);
	}
	if (rlen <= 0 || (size_t)rlen >= sizeof(req)) {
		close(fd);
		return false;
	}
	size_t sent = 0u;
	while (sent < (size_t)rlen) {
		ssize_t w = send(fd, req + sent, (size_t)rlen - sent, MSG_NOSIGNAL);
		if (w <= 0) {
			close(fd);
			return false;
		}
		sent += (size_t)w;
	}

	const size_t raw_resp_cap = 262144u;
	char *raw_resp = (char *)malloc(raw_resp_cap);
	if (!raw_resp) {
		close(fd);
		return false;
	}
	size_t total = 0u;
	while (total + 1u < raw_resp_cap) {
		ssize_t r = recv(fd, raw_resp + total, raw_resp_cap - 1u - total, 0);
		if (r <= 0) break;
		total += (size_t)r;
	}
	close(fd);
	raw_resp[total] = '\0';

	if (strncmp(raw_resp, "HTTP/1.", 7u) != 0) {
		free(raw_resp);
		return false;
	}
	const char *sp = strchr(raw_resp, ' ');
	if (!sp || atoi(sp + 1) != 200) {
		free(raw_resp);
		return false;
	}
	const char *hdr_end = strstr(raw_resp, "\r\n\r\n");
	if (!hdr_end) {
		free(raw_resp);
		return false;
	}

	bool is_chunked = (strstr(raw_resp, "Transfer-Encoding: chunked") != NULL ||
	                   strstr(raw_resp, "transfer-encoding: chunked") != NULL);
	const char *bp = hdr_end + 4;
	size_t rem = total - (size_t)(bp - raw_resp);
	size_t w = 0u;
	if (!is_chunked) {
		w = rem < (out_cap - 1u) ? rem : (out_cap - 1u);
		memcpy(out_body, bp, w);
		out_body[w] = '\0';
	} else {
		const char *p = bp;
		const char *end = bp + rem;
		while (p < end) {
			char *hex_end = NULL;
			unsigned long clen = strtoul(p, &hex_end, 16);
			if (!hex_end || hex_end == p) break;
			const char *crlf = strstr(hex_end, "\r\n");
			if (!crlf || crlf + 2 > end) break;
			p = crlf + 2;
			if (clen == 0UL) break;
			if ((size_t)(end - p) < clen) clen = (unsigned long)(end - p);
			size_t take = clen;
			if (w + take >= out_cap) take = (out_cap - 1u > w) ? (out_cap - 1u - w) : 0u;
			if (take > 0u) {
				memcpy(out_body + w, p, take);
				w += take;
			}
			p += clen;
			if (p + 2 <= end && p[0] == '\r' && p[1] == '\n') p += 2;
		}
		out_body[w] = '\0';
	}
	free(raw_resp);
	if (out_len) *out_len = w;
	return w > 0u;
}

typedef struct {
	char email[128];
	char plan[32];
	char status[16];
	bool active;
	bool disabled;
	bool in_pool;
	bool suspended;
	int g_5h;
	char g_5h_reset[32];
	int g_wk;
	char g_wk_reset[32];
	int c_5h;
	char c_5h_reset[32];
	int c_wk;
	char c_wk_reset[32];
} ag_usage_acct_t;

typedef struct {
	char id[96];
	char provider[32];
	char brand[48];
	char label[128];
	char email[128];
	char plan[48];
	char status[16];
	char tag[32];
	bool connected;
	bool active;
	bool in_pool;
	bool disabled;
	bool suspended;
	int five_hour;
	char five_hour_reset[48];
	char five_hour_label[48];
	int weekly;
	char weekly_reset[48];
	char weekly_label[48];
	int64_t cooldown_until_ms;
} prov_usage_acct_t;

static int find_or_add_ag_acct(ag_usage_acct_t *arr, int *count, int max_n, const char *email) {
	if (!arr || !count || !email || !email[0]) return -1;
	for (int i = 0; i < *count; i++) {
		if (strcasecmp(arr[i].email, email) == 0) return i;
	}
	if (*count >= max_n) return -1;
	int idx = (*count)++;
	memset(&arr[idx], 0, sizeof(arr[idx]));
	snprintf(arr[idx].email, sizeof(arr[idx].email), "%.127s", email);
	snprintf(arr[idx].status, sizeof(arr[idx].status), "active");
	arr[idx].in_pool = true;
	arr[idx].disabled = false;
	arr[idx].suspended = false;
	arr[idx].active = false;
	arr[idx].g_5h = -1;
	arr[idx].g_wk = -1;
	arr[idx].c_5h = -1;
	arr[idx].c_wk = -1;
	return idx;
}

static bool email_matches_profile_name(const char *email, const char *prof) {
	if (!email || !email[0] || !prof || !prof[0]) return false;
	if (strcasecmp(email, prof) == 0) return true;
	char norm[128];
	size_t i = 0u;
	for (; email[i] && i < sizeof(norm) - 1u; i++) {
		norm[i] = (email[i] == '@') ? '-' : email[i];
	}
	norm[i] = '\0';
	if (strcasecmp(norm, prof) == 0) return true;
	const char *at = strchr(email, '@');
	if (at && at > email) {
		size_t local_len = (size_t)(at - email);
		if (strlen(prof) == local_len && strncasecmp(email, prof, local_len) == 0) return true;
	}
	return false;
}

static bool read_small_text_file(const char *path, char *buf, size_t cap) {
	if (!path || !buf || cap < 2u) return false;
	FILE *f = fopen(path, "rb");
	if (!f) return false;
	size_t n = fread(buf, 1u, cap - 1u, f);
	fclose(f);
	buf[n] = '\0';
	return n > 0u;
}

static const char *find_matching_json_delim(const char *start, char open_ch, char close_ch) {
	if (!start || *start != open_ch) return NULL;
	int depth = 0;
	bool in_str = false;
	for (const char *p = start; *p; p++) {
		char c = *p;
		if (in_str) {
			if (c == '\\' && p[1]) {
				p++;
				continue;
			}
			if (c == '"') in_str = false;
			continue;
		}
		if (c == '"') {
			in_str = true;
		} else if (c == open_ch) {
			depth++;
		} else if (c == close_ch) {
			depth--;
			if (depth == 0) return p;
		}
	}
	return NULL;
}

static int extract_json_str_array(const char *json, const char *key, char out[][128], int max_n) {
	if (!json || !key || !out || max_n <= 0) return 0;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return 0;
	const char *p = strstr(json, needle);
	if (!p) return 0;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n' || *p == ':') p++;
	if (*p != '[') return 0;
	const char *end = find_matching_json_delim(p, '[', ']');
	if (!end) return 0;
	int count = 0;
	p++;
	while (p < end && count < max_n) {
		while (p < end && *p != '"') p++;
		if (p >= end) break;
		p++;
		size_t w = 0u;
		while (p < end && *p != '"') {
			if (*p == '\\' && p + 1 < end) p++;
			if (w + 1u < 128u) out[count][w++] = *p;
			p++;
		}
		out[count][w] = '\0';
		if (w > 0u) count++;
		if (p < end && *p == '"') p++;
	}
	return count;
}

static bool extract_json_i64_field(const char *json, const char *key, int64_t *out_val) {
	if (!json || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == ':') p++;
	if (!(*p == '-' || (*p >= '0' && *p <= '9'))) return false;
	char *endp = NULL;
	long long v = strtoll(p, &endp, 10);
	if (!endp || endp == p) return false;
	*out_val = (int64_t)v;
	return true;
}

static void extract_json_window_quota(
	const char *win_json,
	int *out_pct,
	char *out_reset,
	size_t reset_cap,
	char *out_label,
	size_t label_cap
) {
	if (!win_json || !out_pct) return;
	int pct = -1;
	if (extract_json_int(win_json, "remainingPercent", &pct) && pct >= 0) {
		if (pct > 100) pct = 100;
		*out_pct = pct;
	} else {
		const char *rf = strstr(win_json, "\"remainingFraction\"");
		if (rf) {
			rf += 19;
			while (*rf == ' ' || *rf == '\t' || *rf == ':') rf++;
			if (*rf >= '0' && *rf <= '9') {
				char *endp = NULL;
				double f = strtod(rf, &endp);
				if (endp && endp != rf) {
					if (f < 0.0) f = 0.0;
					if (f > 1.0) f = 1.0;
					*out_pct = (int)(f * 100.0 + 0.5);
				}
			}
		}
	}
	if (out_reset && reset_cap > 0u) {
		extract_json_str(win_json, "resetTime", out_reset, reset_cap);
	}
	if (out_label && label_cap > 0u) {
		extract_json_str(win_json, "label", out_label, label_cap);
	}
}

static void resolve_agy_state_dir(char *out, size_t cap) {
	const char *env_a = getenv("AGY_ACCOUNT_STATE_DIR");
	if (env_a && env_a[0] != '\0') {
		snprintf(out, cap, "%s", env_a);
		return;
	}
	const char *env_b = getenv("AGY_STATE_DIR");
	if (env_b && env_b[0] != '\0') {
		snprintf(out, cap, "%s", env_b);
		return;
	}
	const char *xdg = getenv("XDG_STATE_HOME");
	if (xdg && xdg[0] != '\0') {
		snprintf(out, cap, "%s/agy-account", xdg);
		return;
	}
	const char *home = getenv("HOME");
	if (home && home[0] != '\0') {
		snprintf(out, cap, "%s/.local/state/agy-account", home);
		return;
	}
	snprintf(out, cap, "/home/dev/.local/state/agy-account");
}

static void enrich_ag_accounts_from_disk(ag_usage_acct_t *arr, int *count, int max_n) {
	if (!arr || !count || max_n <= 0) return;
	char state_dir[1024];
	resolve_agy_state_dir(state_dir, sizeof(state_dir));

	char pstate_path[1200];
	snprintf(pstate_path, sizeof(pstate_path), "%s/proxy-state.json", state_dir);
	const size_t disk_buf_cap = 65536u;
	char *disk_buf = (char *)malloc(disk_buf_cap);
	if (!disk_buf) return;
	char active_prof[128] = "";
	char disabled_profs[32][128];
	char disabled_emails[32][128];
	int n_dis_profs = 0;
	int n_dis_emails = 0;
	char suspended_keys[32][128];
	int n_susp = 0;

	if (read_small_text_file(pstate_path, disk_buf, disk_buf_cap)) {
		extract_json_str(disk_buf, "activeProfile", active_prof, sizeof(active_prof));
		n_dis_profs = extract_json_str_array(disk_buf, "disabledProfiles", disabled_profs, 32);
		n_dis_emails = extract_json_str_array(disk_buf, "disabledEmails", disabled_emails, 32);

		const char *sp = strstr(disk_buf, "\"suspended\"");
		if (sp) {
			sp += 11;
			while (*sp == ' ' || *sp == '\t' || *sp == ':' || *sp == '\r' || *sp == '\n') sp++;
			if (*sp == '{') {
				const char *send = find_matching_json_delim(sp, '{', '}');
				if (send) {
					int64_t now_ms = (int64_t)time(NULL) * 1000LL;
					const char *q = sp + 1;
					while (q < send && n_susp < 32) {
						while (q < send && *q != '"') q++;
						if (q >= send) break;
						q++;
						char key[128];
						size_t kw = 0u;
						while (q < send && *q != '"') {
							if (*q == '\\' && q + 1 < send) q++;
							if (kw + 1u < sizeof(key)) key[kw++] = *q;
							q++;
						}
						key[kw] = '\0';
						if (q < send && *q == '"') q++;
						while (q < send && (*q == ' ' || *q == '\t' || *q == ':')) q++;
						char *num_end = NULL;
						long long until_ms = strtoll(q, &num_end, 10);
						if (num_end && num_end != q) {
							if (kw > 0u && until_ms > now_ms) {
								snprintf(suspended_keys[n_susp++], 128, "%.127s", key);
							}
							q = num_end;
						}
					}
				}
			}
		}
	}

	/* Discover any local profile snapshots (including disabled ones not in quota summary) */
	char profs_dir[1200];
	snprintf(profs_dir, sizeof(profs_dir), "%s/profiles", state_dir);
	DIR *pd = opendir(profs_dir);
	if (pd) {
		struct dirent *de;
		while ((de = readdir(pd)) != NULL) {
			if (de->d_name[0] == '.') continue;
			char gpath[1600];
			snprintf(gpath, sizeof(gpath), "%s/%.255s/google_accounts.json", profs_dir, de->d_name);
			char gbuf[4096];
			if (read_small_text_file(gpath, gbuf, sizeof(gbuf))) {
				char gemail[128] = "";
				if (extract_json_str(gbuf, "active", gemail, sizeof(gemail)) && strchr(gemail, '@')) {
					(void)find_or_add_ag_acct(arr, count, max_n, gemail);
				}
			}
		}
		closedir(pd);
	}

	/* Ensure all disabled antigravity emails appear even without local snapshot or quota summary */
	for (int i = 0; i < n_dis_emails; i++) {
		const char *raw = disabled_emails[i];
		const char *em = raw;
		if (strncasecmp(raw, "antigravity:", 12u) == 0) {
			em = raw + 12;
		} else if (strchr(raw, ':') != NULL) {
			continue;
		}
		if (!strchr(em, '@')) continue;
		int idx = find_or_add_ag_acct(arr, count, max_n, em);
		if (idx >= 0) {
			arr[idx].disabled = true;
			arr[idx].in_pool = false;
			arr[idx].active = false;
			snprintf(arr[idx].status, sizeof(arr[idx].status), "disabled");
		}
	}

	/* Apply disabledProfiles, suspended, and activeProfile flags */
	bool any_active = false;
	for (int i = 0; i < *count; i++) {
		for (int j = 0; j < n_dis_profs; j++) {
			if (email_matches_profile_name(arr[i].email, disabled_profs[j])) {
				arr[i].disabled = true;
				arr[i].in_pool = false;
				arr[i].active = false;
				snprintf(arr[i].status, sizeof(arr[i].status), "disabled");
				break;
			}
		}
		for (int j = 0; j < n_susp; j++) {
			if (email_matches_profile_name(arr[i].email, suspended_keys[j])) {
				arr[i].suspended = true;
				arr[i].in_pool = false;
				arr[i].active = false;
				snprintf(arr[i].status, sizeof(arr[i].status), "suspended");
				break;
			}
		}
		if (!arr[i].disabled && !arr[i].suspended && active_prof[0] != '\0' &&
		    email_matches_profile_name(arr[i].email, active_prof)) {
			arr[i].active = true;
			any_active = true;
		}
	}
	if (!any_active) {
		for (int i = 0; i < *count; i++) {
			if (!arr[i].disabled && !arr[i].suspended) {
				arr[i].active = true;
				break;
			}
		}
	}

	/* Enrich per-account plan labels from agentic-patches config.json if available */
	const char *home = getenv("HOME");
	char cfg_path[PATH_MAX];
	if (home && home[0] != '\0') {
		snprintf(cfg_path, sizeof(cfg_path), "%s/.config/agentic-patches/config.json", home);
	} else {
		snprintf(cfg_path, sizeof(cfg_path), "/home/dev/.config/agentic-patches/config.json");
	}
	if (read_small_text_file(cfg_path, disk_buf, disk_buf_cap)) {
		const char *ap = strstr(disk_buf, "\"accountPlans\"");
		if (ap) {
			ap += 14;
			while (*ap == ' ' || *ap == '\t' || *ap == ':' || *ap == '\r' || *ap == '\n') ap++;
			if (*ap == '{') {
				const char *aend = find_matching_json_delim(ap, '{', '}');
				if (aend) {
					size_t alen = (size_t)(aend - ap + 1);
					char plans_obj[8192];
					if (alen >= sizeof(plans_obj)) alen = sizeof(plans_obj) - 1u;
					memcpy(plans_obj, ap, alen);
					plans_obj[alen] = '\0';
					for (int i = 0; i < *count; i++) {
						char pl[32] = "";
						if (extract_json_str(plans_obj, arr[i].email, pl, sizeof(pl)) && pl[0] != '\0') {
							snprintf(arr[i].plan, sizeof(arr[i].plan), "%.31s", pl);
						}
					}
				}
			}
		}
	}
	free(disk_buf);
}

static void parse_provider_accounts_array(
	const char *section_json,
	const char *prov_id,
	const char *brand,
	bool is_minimax,
	prov_usage_acct_t *arr,
	int *count,
	int max_n
) {
	if (!section_json || !prov_id || !brand || !arr || !count) return;
	const char *ac = strstr(section_json, "\"accounts\"");
	if (!ac) return;
	ac += 10;
	while (*ac == ' ' || *ac == '\t' || *ac == ':' || *ac == '\r' || *ac == '\n') ac++;
	if (*ac != '[') return;
	const char *arr_end = find_matching_json_delim(ac, '[', ']');
	if (!arr_end) return;

	const char *p = ac + 1;
	while (p < arr_end && *count < max_n) {
		while (p < arr_end && *p != '{') p++;
		if (p >= arr_end) break;
		const char *obj_end = find_matching_json_delim(p, '{', '}');
		if (!obj_end || obj_end > arr_end) break;

		size_t obj_len = (size_t)(obj_end - p + 1);
		char seg[8192];
		if (obj_len >= sizeof(seg)) obj_len = sizeof(seg) - 1u;
		memcpy(seg, p, obj_len);
		seg[obj_len] = '\0';

		prov_usage_acct_t *it = &arr[*count];
		memset(it, 0, sizeof(*it));
		it->five_hour = -1;
		it->weekly = -1;
		snprintf(it->provider, sizeof(it->provider), "%.31s", prov_id);
		snprintf(it->brand, sizeof(it->brand), "%.47s", brand);

		extract_json_str(seg, "id", it->id, sizeof(it->id));
		extract_json_str(seg, "label", it->label, sizeof(it->label));
		extract_json_str(seg, "email", it->email, sizeof(it->email));
		if (!extract_json_str(seg, "plan", it->plan, sizeof(it->plan)) || !it->plan[0]) {
			if (!extract_json_str(seg, "subscriptionType", it->plan, sizeof(it->plan)) || !it->plan[0]) {
				extract_json_str(seg, "planType", it->plan, sizeof(it->plan));
			}
		}

		bool in_pool = false;
		bool is_active = false;
		bool acct_susp = false;
		extract_json_bool_field(seg, "inPool", &in_pool);
		extract_json_bool_field(seg, "active", &is_active);
		extract_json_bool_field(seg, "accountSuspended", &acct_susp);
		extract_json_i64_field(seg, "cooldownUntilMs", &it->cooldown_until_ms);

		const char *qobj = strstr(seg, "\"quota\":{");
		if (!qobj) qobj = strstr(seg, "\"usage\":{");
		if (qobj) {
			const char *qbrace = strchr(qobj, '{');
			const char *qend = qbrace ? find_matching_json_delim(qbrace, '{', '}') : NULL;
			if (qbrace && qend) {
				size_t qlen = (size_t)(qend - qbrace + 1);
				char qbuf[4096];
				if (qlen >= sizeof(qbuf)) qlen = sizeof(qbuf) - 1u;
				memcpy(qbuf, qbrace, qlen);
				qbuf[qlen] = '\0';

				bool ususp = false;
				if (extract_json_bool_field(qbuf, "accountSuspended", &ususp) && ususp) {
					acct_susp = true;
				}
				if (!it->plan[0]) {
					extract_json_str(qbuf, "plan", it->plan, sizeof(it->plan));
				}
				const char *fh = strstr(qbuf, "\"fiveHour\":{");
				if (fh) {
					const char *fhb = strchr(fh, '{');
					const char *fhe = fhb ? find_matching_json_delim(fhb, '{', '}') : NULL;
					if (fhb && fhe) {
						char fhbuf[1024];
						size_t fl = (size_t)(fhe - fhb + 1);
						if (fl >= sizeof(fhbuf)) fl = sizeof(fhbuf) - 1u;
						memcpy(fhbuf, fhb, fl);
						fhbuf[fl] = '\0';
						extract_json_window_quota(fhbuf, &it->five_hour, it->five_hour_reset, sizeof(it->five_hour_reset),
						                          it->five_hour_label, sizeof(it->five_hour_label));
					}
				}
				const char *wk = strstr(qbuf, "\"weekly\":{");
				if (wk) {
					const char *wkb = strchr(wk, '{');
					const char *wke = wkb ? find_matching_json_delim(wkb, '{', '}') : NULL;
					if (wkb && wke) {
						char wkbuf[1024];
						size_t wl = (size_t)(wke - wkb + 1);
						if (wl >= sizeof(wkbuf)) wl = sizeof(wkbuf) - 1u;
						memcpy(wkbuf, wkb, wl);
						wkbuf[wl] = '\0';
						extract_json_window_quota(wkbuf, &it->weekly, it->weekly_reset, sizeof(it->weekly_reset),
						                          it->weekly_label, sizeof(it->weekly_label));
					}
				}
			}
		}

		if (!it->label[0]) {
			snprintf(it->label, sizeof(it->label), "%.127s", it->email[0] ? it->email : brand);
		}
		if (!it->id[0]) {
			snprintf(it->id, sizeof(it->id), "%s-%d", prov_id, *count + 1);
		}

		it->suspended = acct_susp || (strcasecmp(it->plan, "Suspended") == 0);
		it->in_pool = in_pool && !it->suspended;
		it->disabled = !in_pool;
		it->connected = it->in_pool;
		it->active = is_active && it->in_pool;
		if (it->suspended) {
			snprintf(it->status, sizeof(it->status), "suspended");
			snprintf(it->tag, sizeof(it->tag), "Suspended");
		} else if (it->in_pool) {
			snprintf(it->status, sizeof(it->status), "active");
			it->tag[0] = '\0';
		} else if (is_minimax) {
			snprintf(it->status, sizeof(it->status), "paused");
			snprintf(it->tag, sizeof(it->tag), "Paused");
		} else {
			snprintf(it->status, sizeof(it->status), "disabled");
			snprintf(it->tag, sizeof(it->tag), "Disabled");
		}

		(*count)++;
		p = obj_end + 1;
	}
}

static void parse_ag_bucket_desc(
	const char *desc,
	const char *bucket_id,
	ag_usage_acct_t *arr,
	int *count,
	int max_n
) {
	if (!desc || !bucket_id || !arr || !count) return;
	const char *p = desc;
	while (*p) {
		const char *at = strchr(p, '@');
		if (!at) break;
		const char *es = at;
		while (es > p) {
			unsigned char c = (unsigned char)es[-1];
			if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
			    (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-' || c == '+') {
				es--;
			} else {
				break;
			}
		}
		const char *colon = strchr(at, ':');
		if (!colon || colon - es <= 3 || colon - es >= 120) {
			p = at + 1;
			continue;
		}
		char email[128];
		size_t elen = (size_t)(colon - es);
		memcpy(email, es, elen);
		email[elen] = '\0';

		const char *q = colon + 1;
		while (*q == ' ' || *q == '\t') q++;
		char *num_end = NULL;
		long pct = strtol(q, &num_end, 10);
		if (!num_end || num_end == q || *num_end != '%') {
			p = colon + 1;
			continue;
		}
		if (pct < 0) pct = 0;
		if (pct > 100) pct = 100;

		char reset_str[32] = "";
		const char *r = num_end + 1;
		while (*r == ' ') r++;
		if (*r == '(') {
			r++;
			const char *rp = strchr(r, ')');
			if (rp && rp > r) {
				size_t rlen = (size_t)(rp - r);
				if (rlen >= sizeof(reset_str)) rlen = sizeof(reset_str) - 1u;
				memcpy(reset_str, r, rlen);
				reset_str[rlen] = '\0';
				r = rp + 1;
			}
		}

		int idx = find_or_add_ag_acct(arr, count, max_n, email);
		if (idx >= 0) {
			if (strcmp(bucket_id, "gemini-5h") == 0) {
				arr[idx].g_5h = (int)pct;
				snprintf(arr[idx].g_5h_reset, sizeof(arr[idx].g_5h_reset), "%.31s", reset_str);
			} else if (strcmp(bucket_id, "gemini-weekly") == 0) {
				arr[idx].g_wk = (int)pct;
				snprintf(arr[idx].g_wk_reset, sizeof(arr[idx].g_wk_reset), "%.31s", reset_str);
			} else if (strcmp(bucket_id, "3p-5h") == 0) {
				arr[idx].c_5h = (int)pct;
				snprintf(arr[idx].c_5h_reset, sizeof(arr[idx].c_5h_reset), "%.31s", reset_str);
			} else if (strcmp(bucket_id, "3p-weekly") == 0) {
				arr[idx].c_wk = (int)pct;
				snprintf(arr[idx].c_wk_reset, sizeof(arr[idx].c_wk_reset), "%.31s", reset_str);
			}
		}
		p = r;
	}
}

static bool extract_json_bool_field(const char *json, const char *key, bool *out_val) {
	if (!json || !key || !out_val) return false;
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == ':') p++;
	if (strncmp(p, "true", 4u) == 0) {
		*out_val = true;
		return true;
	}
	if (strncmp(p, "false", 5u) == 0) {
		*out_val = false;
		return true;
	}
	return false;
}

#define CSG_USAGE_LKG_TTL_MS 120000ULL

typedef struct {
	char buf[196608];
	size_t len;
	uint64_t mono_ms;
} usage_proxy_lkg_t;

static pthread_mutex_t g_usage_swr_mu = PTHREAD_MUTEX_INITIALIZER;
static usage_proxy_lkg_t g_usage_lkg_qsum;
static usage_proxy_lkg_t g_usage_lkg_pstate;
static usage_proxy_lkg_t g_usage_lkg_persona;

static uint64_t now_mono_ms(void) {
	struct timespec ts;
	clock_gettime(CLOCK_MONOTONIC, &ts);
	return (uint64_t)ts.tv_sec * 1000ULL + (uint64_t)(ts.tv_nsec / 1000000L);
}

static bool usage_proxy_lkg_sync(
	usage_proxy_lkg_t *slot,
	bool *live_io,
	char *buf,
	size_t cap,
	size_t *len_io,
	uint64_t now_ms
) {
	if (!slot || !live_io || !buf || cap == 0u || !len_io) return false;
	bool used_lkg = false;
	bool looks_json = (*live_io &&
	                   *len_io <= cap &&
	                   *len_io <= (sizeof(slot->buf) - 1u) &&
	                   csg_json_is_complete_container(buf, *len_io));
	pthread_mutex_lock(&g_usage_swr_mu);
	if (looks_json) {
		size_t cp = *len_io;
		memcpy(slot->buf, buf, cp);
		slot->buf[cp] = '\0';
		slot->len = cp;
		if (now_ms >= slot->mono_ms) {
			slot->mono_ms = now_ms;
		}
	} else {
		*live_io = false;
		if (slot->len > 0u && slot->len <= (cap - 1u) && now_ms >= slot->mono_ms &&
		    (now_ms - slot->mono_ms) <= CSG_USAGE_LKG_TTL_MS) {
			size_t cp = slot->len;
			memcpy(buf, slot->buf, cp);
			buf[cp] = '\0';
			*len_io = cp;
			*live_io = true;
			used_lkg = true;
		}
	}
	pthread_mutex_unlock(&g_usage_swr_mu);
	return used_lkg;
}

static void format_reset_iso(const char *reset_str, uint64_t now_s, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!reset_str || !reset_str[0]) return;

	const char *p = reset_str;
	while (*p == ' ' || *p == '\t') p++;
	if (!*p) return;

	/* Pass through upstream ISO-8601 timestamp (e.g. 2026-12-28T21:02:25Z). */
	if (isdigit((unsigned char)p[0]) && isdigit((unsigned char)p[1]) &&
	    isdigit((unsigned char)p[2]) && isdigit((unsigned char)p[3]) &&
	    p[4] == '-' && strchr(p, 'T') != NULL) {
		size_t len = strlen(p);
		while (len > 0u && (p[len - 1u] == ' ' || p[len - 1u] == '\t')) len--;
		if (len >= cap) len = cap - 1u;
		memcpy(out, p, len);
		out[len] = '\0';
		return;
	}

	/* Parse relative durations like "3d 2h", "1h 8m", "25m", "2d", "45s". */
	uint64_t total_s = 0ULL;
	bool matched = false;
	while (*p) {
		while (*p && !isdigit((unsigned char)*p)) p++;
		if (!*p) break;
		char *endp = NULL;
		unsigned long val = strtoul(p, &endp, 10);
		if (!endp || endp == p) break;
		p = endp;
		while (*p == ' ' || *p == '\t') p++;
		if (!*p) break;

		char unit[16];
		size_t ulen = 0u;
		while (isalpha((unsigned char)*p) && ulen + 1u < sizeof(unit)) {
			unit[ulen++] = (char)tolower((unsigned char)*p++);
		}
		unit[ulen] = '\0';
		if (ulen == 0u) continue;

		if (strcmp(unit, "w") == 0 || strcmp(unit, "wk") == 0 || strcmp(unit, "wks") == 0) {
			total_s += (uint64_t)val * 7ULL * 86400ULL;
			matched = true;
		} else if (strcmp(unit, "d") == 0 || strcmp(unit, "day") == 0 || strcmp(unit, "days") == 0) {
			total_s += (uint64_t)val * 86400ULL;
			matched = true;
		} else if (strcmp(unit, "h") == 0 || strcmp(unit, "hr") == 0 || strcmp(unit, "hrs") == 0) {
			total_s += (uint64_t)val * 3600ULL;
			matched = true;
		} else if (strcmp(unit, "m") == 0 || strcmp(unit, "min") == 0 || strcmp(unit, "mins") == 0) {
			total_s += (uint64_t)val * 60ULL;
			matched = true;
		} else if (strcmp(unit, "s") == 0 || strcmp(unit, "sec") == 0 || strcmp(unit, "secs") == 0) {
			total_s += (uint64_t)val;
			matched = true;
		}
	}

	if (!matched || total_s == 0ULL) return;
	time_t target = (time_t)(now_s + total_s);
	struct tm tm_utc;
	if (!gmtime_r(&target, &tm_utc)) return;
	strftime(out, cap, "%Y-%m-%dT%H:%M:%SZ", &tm_utc);
}

static size_t render_usage_json_uncached(char *out, size_t cap) {
	int total_convs = 0, running_convs = 0, total_steps = 0;
	char db_path_u[1024];
	(void)csg_conv_db_path(db_path_u, sizeof(db_path_u));
	sqlite3 *db = NULL;
	bool db_owned = false;
	if ((db = worker_acquire_ro_db(db_path_u, &db_owned)) != NULL) {
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(
			db,
			"SELECT COUNT(*), SUM(CASE WHEN status LIKE '%RUNNING%' THEN 1 ELSE 0 END), COALESCE(SUM(step_count),0) "
			"FROM conversation_summaries WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '');",
			-1, &stmt, NULL) == SQLITE_OK && stmt) {
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				total_convs = sqlite3_column_int(stmt, 0);
				running_convs = sqlite3_column_int(stmt, 1);
				total_steps = sqlite3_column_int(stmt, 2);
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}

	uint16_t proxy_port = 29413u;
	const char *env_p = getenv("AGY_PROXY_PORT");
	if (env_p && env_p[0] != '\0') {
		int pv = atoi(env_p);
		if (pv > 0 && pv <= 65535) proxy_port = (uint16_t)pv;
	}

	const size_t qsum_cap = 65536u;
	const size_t sec_cap = 65536u;
	const size_t pstate_cap = 196608u;
	const size_t persona_cap = 196608u;
	char *qsum_buf = (char *)malloc(qsum_cap);
	char *sec_buf = (char *)malloc(sec_cap);
	char *pstate_buf = (char *)malloc(pstate_cap);
	char *persona_buf = (char *)malloc(persona_cap);
	if (!qsum_buf || !sec_buf || !pstate_buf || !persona_buf) {
		free(qsum_buf);
		free(sec_buf);
		free(pstate_buf);
		free(persona_buf);
		return 0u;
	}
	size_t qsum_len = 0u, pstate_len = 0u, persona_len = 0u;
	bool live_ag = http_local_proxy_req(proxy_port, "POST", "/v1internal:retrieveUserQuotaSummary", "{}",
	                                    qsum_buf, qsum_cap, &qsum_len);
	bool live_prov = http_local_proxy_req(proxy_port, "GET", "/_agy/providers/state", NULL,
	                                      pstate_buf, pstate_cap, &pstate_len);
	bool live_pers = http_local_proxy_req(proxy_port, "GET", "/_agy/persona/state", NULL,
	                                      persona_buf, persona_cap, &persona_len);

	uint64_t lkg_now_ms = now_mono_ms();
	bool used_lkg = false;
	if (usage_proxy_lkg_sync(&g_usage_lkg_qsum, &live_ag, qsum_buf, qsum_cap, &qsum_len, lkg_now_ms)) {
		used_lkg = true;
	}
	if (usage_proxy_lkg_sync(&g_usage_lkg_pstate, &live_prov, pstate_buf, pstate_cap, &pstate_len, lkg_now_ms)) {
		used_lkg = true;
	}
	if (usage_proxy_lkg_sync(&g_usage_lkg_persona, &live_pers, persona_buf, persona_cap, &persona_len, lkg_now_ms)) {
		used_lkg = true;
	}

	ag_usage_acct_t ag_accts[32];
	int ag_count = 0;
	if (live_ag) {
		static const char *k_buckets[4] = {"gemini-5h", "gemini-weekly", "3p-5h", "3p-weekly"};
		for (int bi = 0; bi < 4; bi++) {
			char needle[48];
			snprintf(needle, sizeof(needle), "\"bucketId\":\"%s\"", k_buckets[bi]);
			const char *bp = strstr(qsum_buf, needle);
			if (!bp) continue;
			char bdesc[2048] = "";
			if (extract_json_str(bp, "description", bdesc, sizeof(bdesc)) && bdesc[0] != '\0') {
				parse_ag_bucket_desc(bdesc, k_buckets[bi], ag_accts, &ag_count, 32);
			}
		}
	}
	enrich_ag_accounts_from_disk(ag_accts, &ag_count, 32);

	/* Compute primary values for legacy quotas[] consumers from active/enabled account */
	int primary_g5h = -1, primary_gwk = -1, primary_c5h = -1, primary_cwk = -1;
	const char *primary_acct = "";
	const char *primary_plan = "";
	int primary_idx = -1;
	for (int i = 0; i < ag_count; i++) {
		if (ag_accts[i].active && !ag_accts[i].disabled && !ag_accts[i].suspended) {
			primary_idx = i;
			break;
		}
	}
	if (primary_idx < 0) {
		for (int i = 0; i < ag_count; i++) {
			if (!ag_accts[i].disabled && !ag_accts[i].suspended) {
				primary_idx = i;
				break;
			}
		}
	}
	if (primary_idx < 0 && ag_count > 0) primary_idx = 0;
	if (primary_idx >= 0) {
		primary_acct = ag_accts[primary_idx].email;
		if (ag_accts[primary_idx].plan[0] != '\0') primary_plan = ag_accts[primary_idx].plan;
		primary_g5h = ag_accts[primary_idx].g_5h;
		primary_gwk = ag_accts[primary_idx].g_wk;
		primary_c5h = ag_accts[primary_idx].c_5h;
		primary_cwk = ag_accts[primary_idx].c_wk;
	}

	/* Collect all per-account rows from persona/state (MiniMax) and providers/state */
	prov_usage_acct_t prov_accts[32];
	int prov_count = 0;
	if (live_pers) {
		parse_provider_accounts_array(persona_buf, "minimax", "MiniMax", true,
		                              prov_accts, &prov_count, 32);
	}
	if (live_prov) {
		static const struct {
			const char *key;
			const char *brand;
		} k_provs[] = {
			{"claude", "Claude"},
			{"aistudio", "AI Studio"},
			{"chatgpt", "ChatGPT"},
			{"freebuff", "Freebuff"},
			{"opencode", "OpenCode"},
			{"geminiweb", "Gemini Web"},
		};
		for (size_t pi = 0u; pi < sizeof(k_provs) / sizeof(k_provs[0]); pi++) {
			char pneedle[48];
			snprintf(pneedle, sizeof(pneedle), "\"%s\":{", k_provs[pi].key);
			const char *sec = strstr(pstate_buf, pneedle);
			if (!sec) continue;
			const char *sbrace = strchr(sec, '{');
			const char *send = sbrace ? find_matching_json_delim(sbrace, '{', '}') : NULL;
			if (!sbrace || !send) continue;
			size_t slen = (size_t)(send - sbrace + 1);
			if (slen >= sec_cap) slen = sec_cap - 1u;
			memcpy(sec_buf, sbrace, slen);
			sec_buf[slen] = '\0';
			parse_provider_accounts_array(sec_buf, k_provs[pi].key, k_provs[pi].brand, false,
			                              prov_accts, &prov_count, 32);
		}
	}

	uint64_t now_s = (uint64_t)time(NULL);
	size_t pos = 0u;
	out[0] = '\0';

	char epacct[160], epplan[64];
	json_escape_into(primary_acct, epacct, sizeof(epacct));
	json_escape_into(primary_plan, epplan, sizeof(epplan));
	const char *usage_src = used_lkg ? "lkg_cache" : (live_ag ? "live_proxy" : "unavailable");
	bool usage_authenticated = (primary_acct[0] != '\0');
	int n = snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"source\":\"%s\",\"stale\":%s,\"authenticated\":%s,\"fetched_at_epoch\":%llu,"
		"\"account\":\"%s\",\"plan\":\"%s\","
		"\"conversations_total\":%d,\"conversations_running\":%d,\"steps_total\":%d,"
		"\"antigravity\":[",
		usage_src, used_lkg ? "true" : "false", usage_authenticated ? "true" : "false",
		(unsigned long long)now_s, epacct, epplan,
		total_convs, running_convs, total_steps
	);
	if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;

	for (int i = 0; i < ag_count && pos + 640u < cap; i++) {
		char em[160], epl[64], est[32], r1[48], r2[48], r3[48], r4[48];
		char r1_iso[32], r2_iso[32], r3_iso[32], r4_iso[32];
		json_escape_into(ag_accts[i].email, em, sizeof(em));
		json_escape_into(ag_accts[i].plan, epl, sizeof(epl));
		json_escape_into(ag_accts[i].status, est, sizeof(est));
		json_escape_into(ag_accts[i].g_5h_reset, r1, sizeof(r1));
		json_escape_into(ag_accts[i].g_wk_reset, r2, sizeof(r2));
		json_escape_into(ag_accts[i].c_5h_reset, r3, sizeof(r3));
		json_escape_into(ag_accts[i].c_wk_reset, r4, sizeof(r4));
		format_reset_iso(ag_accts[i].g_5h_reset, now_s, r1_iso, sizeof(r1_iso));
		format_reset_iso(ag_accts[i].g_wk_reset, now_s, r2_iso, sizeof(r2_iso));
		format_reset_iso(ag_accts[i].c_5h_reset, now_s, r3_iso, sizeof(r3_iso));
		format_reset_iso(ag_accts[i].c_wk_reset, now_s, r4_iso, sizeof(r4_iso));
		char g5[16], gw[16], c5[16], cw[16];
		if (ag_accts[i].g_5h >= 0) snprintf(g5, sizeof(g5), "%d", ag_accts[i].g_5h);
		else snprintf(g5, sizeof(g5), "null");
		if (ag_accts[i].g_wk >= 0) snprintf(gw, sizeof(gw), "%d", ag_accts[i].g_wk);
		else snprintf(gw, sizeof(gw), "null");
		if (ag_accts[i].c_5h >= 0) snprintf(c5, sizeof(c5), "%d", ag_accts[i].c_5h);
		else snprintf(c5, sizeof(c5), "null");
		if (ag_accts[i].c_wk >= 0) snprintf(cw, sizeof(cw), "%d", ag_accts[i].c_wk);
		else snprintf(cw, sizeof(cw), "null");

		n = snprintf(
			out + pos, cap - pos,
			"%s{\"email\":\"%s\",\"plan\":\"%s\",\"active\":%s,"
			"\"disabled\":%s,\"in_pool\":%s,\"suspended\":%s,\"status\":\"%s\","
			"\"g_5h\":%s,\"g_5h_reset\":\"%s\",\"g_5h_reset_iso\":\"%s\","
			"\"g_wk\":%s,\"g_wk_reset\":\"%s\",\"g_wk_reset_iso\":\"%s\","
			"\"c_5h\":%s,\"c_5h_reset\":\"%s\",\"c_5h_reset_iso\":\"%s\","
			"\"c_wk\":%s,\"c_wk_reset\":\"%s\",\"c_wk_reset_iso\":\"%s\"}",
			i ? "," : "", em, epl, ag_accts[i].active ? "true" : "false",
			ag_accts[i].disabled ? "true" : "false",
			ag_accts[i].in_pool ? "true" : "false",
			ag_accts[i].suspended ? "true" : "false",
			est,
			g5, r1, r1_iso, gw, r2, r2_iso, c5, r3, r3_iso, cw, r4, r4_iso
		);
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}

	n = snprintf(out + pos, cap - pos, "],\"providers\":[");
	if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;

	for (int i = 0; i < prov_count && pos + 512u < cap; i++) {
		char eid[128], epr[48], ebr[64], elbl[160], eem[160], epl[64], est[32], etag[48];
		char er5[64], erw[64], el5[64], elw[64];
		json_escape_into(prov_accts[i].id, eid, sizeof(eid));
		json_escape_into(prov_accts[i].provider, epr, sizeof(epr));
		json_escape_into(prov_accts[i].brand, ebr, sizeof(ebr));
		json_escape_into(prov_accts[i].label, elbl, sizeof(elbl));
		json_escape_into(prov_accts[i].email, eem, sizeof(eem));
		json_escape_into(prov_accts[i].plan, epl, sizeof(epl));
		json_escape_into(prov_accts[i].status, est, sizeof(est));
		json_escape_into(prov_accts[i].tag, etag, sizeof(etag));
		json_escape_into(prov_accts[i].five_hour_reset, er5, sizeof(er5));
		json_escape_into(prov_accts[i].weekly_reset, erw, sizeof(erw));
		json_escape_into(prov_accts[i].five_hour_label, el5, sizeof(el5));
		json_escape_into(prov_accts[i].weekly_label, elw, sizeof(elw));
		char s5h[16], swk[16];
		if (prov_accts[i].five_hour >= 0) snprintf(s5h, sizeof(s5h), "%d", prov_accts[i].five_hour);
		else snprintf(s5h, sizeof(s5h), "null");
		if (prov_accts[i].weekly >= 0) snprintf(swk, sizeof(swk), "%d", prov_accts[i].weekly);
		else snprintf(swk, sizeof(swk), "null");

		n = snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"provider\":\"%s\",\"brand\":\"%s\","
			"\"label\":\"%s\",\"email\":\"%s\",\"plan\":\"%s\","
			"\"connected\":%s,\"active\":%s,\"in_pool\":%s,\"disabled\":%s,\"suspended\":%s,"
			"\"status\":\"%s\",\"tag\":\"%s\","
			"\"five_hour\":%s,\"five_hour_reset\":\"%s\",\"five_hour_label\":\"%s\","
			"\"weekly\":%s,\"weekly_reset\":\"%s\",\"weekly_label\":\"%s\","
			"\"cooldown_until_ms\":%lld}",
			i ? "," : "", eid, epr, ebr, elbl, eem, epl,
			prov_accts[i].connected ? "true" : "false",
			prov_accts[i].active ? "true" : "false",
			prov_accts[i].in_pool ? "true" : "false",
			prov_accts[i].disabled ? "true" : "false",
			prov_accts[i].suspended ? "true" : "false",
			est, etag,
			s5h, er5, el5,
			swk, erw, elw,
			(long long)prov_accts[i].cooldown_until_ms
		);
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}

	n = snprintf(out + pos, cap - pos, "],\"quotas\":[");
	if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;

	if (live_ag && primary_g5h >= 0) {
		n = snprintf(
			out + pos, cap - pos,
			"{\"id\":\"gemini-5h\",\"label\":\"Gemini 5H\",\"remaining_pct\":%d,\"used_pct\":%d},"
			"{\"id\":\"gemini-weekly\",\"label\":\"Gemini Weekly\",\"remaining_pct\":%d,\"used_pct\":%d},"
			"{\"id\":\"claude-5h\",\"label\":\"Claude 5H\",\"remaining_pct\":%d,\"used_pct\":%d},"
			"{\"id\":\"claude-weekly\",\"label\":\"Claude Weekly\",\"remaining_pct\":%d,\"used_pct\":%d}",
			primary_g5h, 100 - primary_g5h,
			primary_gwk >= 0 ? primary_gwk : 0, primary_gwk >= 0 ? (100 - primary_gwk) : 0,
			primary_c5h >= 0 ? primary_c5h : 0, primary_c5h >= 0 ? (100 - primary_c5h) : 0,
			primary_cwk >= 0 ? primary_cwk : 0, primary_cwk >= 0 ? (100 - primary_cwk) : 0
		);
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}
	if (pos + 2u < cap) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos] = '\0';
	}
	free(qsum_buf);
	free(sec_buf);
	free(pstate_buf);
	free(persona_buf);
	return pos;
}

static pthread_cond_t  g_usage_swr_cv = PTHREAD_COND_INITIALIZER;
static char g_usage_swr_cache[32768];
static size_t g_usage_swr_len = 0u;
static uint64_t g_usage_swr_mono_ms = 0ULL;
static bool g_usage_swr_pending = false;
static bool g_usage_swr_refreshing = false;
static bool g_usage_swr_stop = false;
static bool g_usage_swr_started = false;
static pthread_t g_usage_swr_tid;

static void usage_swr_request_refresh_locked(void) {
	if (g_usage_swr_stop || !g_usage_swr_started) return;
	if (g_usage_swr_refreshing || g_usage_swr_pending) return;
	g_usage_swr_pending = true;
	pthread_cond_signal(&g_usage_swr_cv);
}

static void *usage_swr_refresh_worker(void *arg) {
	(void)arg;
	char scratch[32768];
	for (;;) {
		pthread_mutex_lock(&g_usage_swr_mu);
		while (!g_usage_swr_pending && !g_usage_swr_stop) {
			pthread_cond_wait(&g_usage_swr_cv, &g_usage_swr_mu);
		}
		if (g_usage_swr_stop) {
			g_usage_swr_pending = false;
			g_usage_swr_refreshing = false;
			pthread_mutex_unlock(&g_usage_swr_mu);
			break;
		}
		g_usage_swr_pending = false;
		g_usage_swr_refreshing = true;
		pthread_mutex_unlock(&g_usage_swr_mu);

		size_t n = render_usage_json_uncached(scratch, sizeof(scratch));
		uint64_t fetched_ms = now_mono_ms();

		pthread_mutex_lock(&g_usage_swr_mu);
		if (!g_usage_swr_stop && n > 0u) {
			size_t cp = n < (sizeof(g_usage_swr_cache) - 1u) ? n : (sizeof(g_usage_swr_cache) - 1u);
			memcpy(g_usage_swr_cache, scratch, cp);
			g_usage_swr_cache[cp] = '\0';
			g_usage_swr_len = cp;
			if (fetched_ms >= g_usage_swr_mono_ms) {
				g_usage_swr_mono_ms = fetched_ms;
			}
		}
		g_usage_swr_refreshing = false;
		pthread_mutex_unlock(&g_usage_swr_mu);
	}
	return NULL;
}

static void usage_swr_start(void) {
	pthread_mutex_lock(&g_usage_swr_mu);
	if (g_usage_swr_started) {
		usage_swr_request_refresh_locked();
		pthread_mutex_unlock(&g_usage_swr_mu);
		return;
	}
	g_usage_swr_stop = false;
	g_usage_swr_refreshing = false;
	g_usage_swr_pending = true;
	pthread_attr_t attr;
	pthread_attr_init(&attr);
	(void)pthread_attr_setstacksize(&attr, 2u * 1024u * 1024u);
	int rc = pthread_create(&g_usage_swr_tid, &attr, usage_swr_refresh_worker, NULL);
	if (rc == 0) {
		g_usage_swr_started = true;
	} else {
		fprintf(stderr, "csg_orch_daemon: usage_swr_refresh_worker pthread_create failed: %s\n", strerror(rc));
		g_usage_swr_started = false;
		g_usage_swr_pending = false;
		g_usage_swr_refreshing = false;
	}
	pthread_attr_destroy(&attr);
	pthread_mutex_unlock(&g_usage_swr_mu);
}

static void usage_swr_shutdown(void) {
	pthread_mutex_lock(&g_usage_swr_mu);
	bool started = g_usage_swr_started;
	g_usage_swr_stop = true;
	g_usage_swr_pending = false;
	pthread_cond_broadcast(&g_usage_swr_cv);
	pthread_mutex_unlock(&g_usage_swr_mu);
	if (started) {
		pthread_join(g_usage_swr_tid, NULL);
		pthread_mutex_lock(&g_usage_swr_mu);
		g_usage_swr_started = false;
		g_usage_swr_refreshing = false;
		pthread_mutex_unlock(&g_usage_swr_mu);
	}
}

static size_t render_usage_json(char *out, size_t cap, bool force_refresh) {
	if (!out || cap == 0u) return 0u;
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_usage_swr_mu);
	bool worker_up = g_usage_swr_started && !g_usage_swr_stop;
	if (g_usage_swr_len > 0u) {
		size_t cp = g_usage_swr_len < (cap - 1u) ? g_usage_swr_len : (cap - 1u);
		memcpy(out, g_usage_swr_cache, cp);
		out[cp] = '\0';
		bool is_stale = (now_ms >= g_usage_swr_mono_ms && (now_ms - g_usage_swr_mono_ms) >= 15000ULL);
		if (worker_up) {
			if (force_refresh || is_stale) {
				usage_swr_request_refresh_locked();
			}
			pthread_mutex_unlock(&g_usage_swr_mu);
			return cp;
		}
		if (!force_refresh && !is_stale) {
			pthread_mutex_unlock(&g_usage_swr_mu);
			return cp;
		}
		pthread_mutex_unlock(&g_usage_swr_mu);
	} else if (worker_up) {
		usage_swr_request_refresh_locked();
		pthread_mutex_unlock(&g_usage_swr_mu);
		int n = snprintf(
			out, cap,
			"{\"ok\":true,\"source\":\"warming\",\"stale\":true,\"warming\":true,"
			"\"conversations\":{\"total\":0,\"running\":0,\"steps\":0},"
			"\"accounts\":[],\"providers\":[],\"personas\":[]}"
		);
		return (n > 0 && (size_t)n < cap) ? (size_t)n : 0u;
	} else {
		pthread_mutex_unlock(&g_usage_swr_mu);
	}

	/* Synchronous fallback only if background worker could not start */
	char scratch[32768];
	size_t n = render_usage_json_uncached(scratch, sizeof(scratch));
	uint64_t fetched_ms = now_mono_ms();
	pthread_mutex_lock(&g_usage_swr_mu);
	if (n > 0u) {
		size_t cp_cache = n < (sizeof(g_usage_swr_cache) - 1u) ? n : (sizeof(g_usage_swr_cache) - 1u);
		memcpy(g_usage_swr_cache, scratch, cp_cache);
		g_usage_swr_cache[cp_cache] = '\0';
		g_usage_swr_len = cp_cache;
		if (fetched_ms >= g_usage_swr_mono_ms) {
			g_usage_swr_mono_ms = fetched_ms;
		}
	}
	pthread_mutex_unlock(&g_usage_swr_mu);
	size_t cp = n < (cap - 1u) ? n : (cap - 1u);
	memcpy(out, scratch, cp);
	out[cp] = '\0';
	return cp;
}

/* Static zero-alloc Subagent Registry + Swarm Board + Focus/Steps state */
#define CSG_SUBAGENT_DEF_MAX 32u
#define CSG_SUBAGENT_MAX     32u
#define CSG_BOARD_MSG_MAX    32u

typedef struct {
	bool active;
	char name[48];
	char description[160];
	char instructions[256];
	char model[64];
} csg_subagent_def_t;

typedef struct {
	bool active;
	char id[25];
	char name[48];
	char status[16]; /* "running", "completed", "killed" */
	char model[64];
	char prompt[256];
	char last_message[256];
	uint32_t message_count;
	uint64_t created_ms;
	uint64_t updated_ms;
} csg_subagent_inst_t;

typedef struct {
	uint32_t seq;
	char sender[48];
	char text[256];
	uint64_t ts_ms;
} csg_board_post_t;

static csg_subagent_def_t  g_subagent_defs[CSG_SUBAGENT_DEF_MAX];
static size_t              g_subagent_def_len = 0u;
static csg_subagent_inst_t g_subagents[CSG_SUBAGENT_MAX];
static size_t              g_subagent_len = 0u;
static csg_board_post_t    g_board_posts[CSG_BOARD_MSG_MAX];
static size_t              g_board_len = 0u;
static uint32_t            g_board_seq = 0u;
static char                g_orch_focus[256] = "Ready";
static char                g_orch_steps_json[2048] = "[]";

static void board_push(const char *sender, const char *text, uint64_t now_ms) {
	g_board_seq++;
	size_t idx = g_board_len < CSG_BOARD_MSG_MAX ? g_board_len++ : (CSG_BOARD_MSG_MAX - 1u);
	if (g_board_len == CSG_BOARD_MSG_MAX && idx == CSG_BOARD_MSG_MAX - 1u && g_board_seq > CSG_BOARD_MSG_MAX) {
		memmove(&g_board_posts[0], &g_board_posts[1], (CSG_BOARD_MSG_MAX - 1u) * sizeof(g_board_posts[0]));
	}
	g_board_posts[idx].seq = g_board_seq;
	snprintf(g_board_posts[idx].sender, sizeof(g_board_posts[idx].sender), "%.47s", sender ? sender : "orchestrator");
	snprintf(g_board_posts[idx].text, sizeof(g_board_posts[idx].text), "%.255s", text ? text : "");
	g_board_posts[idx].ts_ms = now_ms;
}

static csg_subagent_inst_t *find_subagent(const char *id_or_name) {
	if (!id_or_name || id_or_name[0] == '\0') return NULL;
	for (size_t i = g_subagent_len; i > 0u; i--) {
		csg_subagent_inst_t *s = &g_subagents[i - 1u];
		if (s->active && (strcmp(s->id, id_or_name) == 0 || strcmp(s->name, id_or_name) == 0)) {
			return s;
		}
	}
	return NULL;
}

static size_t render_tools_catalog_json(const csg_mcp_client_t *mcp, char *out, size_t cap) {
	size_t agy_n = csg_orch_agy_tool_count();
	uint32_t mcp_n = (mcp && mcp->connected) ? mcp->tool_count : 0u;
	size_t pos = (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"antigravity_count\":%zu,\"mcp_count\":%u,\"total_count\":%zu,\"tools\":[",
		agy_n, mcp_n, agy_n + (size_t)mcp_n
	);
	uint32_t emitted = 0u;
	for (size_t i = 0u; i < agy_n && pos + 512u < cap; i++) {
		csg_orch_agy_tool_info_t info;
		if (!csg_orch_agy_tool_at(i, &info)) continue;
		char edesc[256];
		json_escape_into(info.description ? info.description : "", edesc, sizeof(edesc));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"name\":\"%s\",\"category\":\"%s\",\"source\":\"antigravity\","
			"\"description\":\"%s\",\"schema\":%s}",
			emitted ? "," : "", info.name, info.category, edesc,
			info.params_schema_json ? info.params_schema_json : "{}"
		));
		emitted++;
	}
	if (mcp && mcp->connected) {
		for (uint32_t i = 0u; i < mcp->tool_count && pos + 256u < cap; i++) {
			char ename[96];
			json_escape_into(mcp->tools[i].name, ename, sizeof(ename));
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos,
				"%s{\"name\":\"%s\",\"category\":\"mcp\",\"source\":\"holywisp-mcp\","
				"\"description\":\"holyWisp MCP tool\"}",
				emitted ? "," : "", ename
			));
			emitted++;
		}
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "]}"));
	return pos;
}

static void resolve_conv_workspace_dir(const char *conv_id, char *out_dir, size_t cap) {
	struct stat def_st;
	const char *env_ws = getenv("CSG_WORKSPACE_DIR");
	if (env_ws && env_ws[0] == '/' && strstr(env_ws, "..") == NULL &&
	    stat(env_ws, &def_st) == 0 && S_ISDIR(def_st.st_mode)) {
		snprintf(out_dir, cap, "%s", env_ws);
	} else if (stat("/home/dev/src/cantseegravity", &def_st) == 0 && S_ISDIR(def_st.st_mode)) {
		snprintf(out_dir, cap, "/home/dev/src/cantseegravity");
	} else if (getcwd(out_dir, cap) == NULL) {
		snprintf(out_dir, cap, ".");
	}
	if (!conv_id || conv_id[0] == '\0') return;
	bool db_owned = false;
	sqlite3 *db = csg_get_ro_summaries_db(&db_owned);
	if (db) {
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(
			db,
			"SELECT COALESCE(workspace_uris,'') FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;",
			-1, &stmt, NULL) == SQLITE_OK && stmt) {
			sqlite3_bind_text(stmt, 1, conv_id, -1, SQLITE_STATIC);
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				const char *ws = (const char *)sqlite3_column_text(stmt, 0);
				if (ws) {
					const char *f = strstr(ws, "file://");
					if (f) {
						f += 7;
						char cand[256];
						size_t w = 0u;
						while (*f && *f != '"' && *f != ']' && *f != ',' && w + 1u < sizeof(cand)) {
							cand[w++] = *f++;
						}
						cand[w] = '\0';
						struct stat st;
						if (cand[0] == '/' && strstr(cand, "..") == NULL &&
						    (strncmp(cand, "/home/dev/src/", 14) == 0 ||
						     strncmp(cand, "/home/user/src/", 15) == 0) &&
						    stat(cand, &st) == 0 && S_ISDIR(st.st_mode)) {
							snprintf(out_dir, cap, "%s", cand);
						}
					}
				}
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}
}

static bool is_safe_rel_diff_path(const char *p) {
	if (!p || p[0] == '\0') return false;
	if (p[0] == '/' || p[0] == '-') return false;
	if (strstr(p, "..") != NULL) return false;
	for (size_t i = 0u; p[i]; i++) {
		unsigned char c = (unsigned char)p[i];
		if (c < 0x20u || c == 0x7Fu) return false;
	}
	return true;
}

static size_t run_git_capture(const char *const argv_list[], char *out, size_t cap) {
	if (!out || cap == 0u) return 0u;
	out[0] = '\0';
	int pipefd[2];
	if (pipe(pipefd) != 0) return 0u;
	pid_t pid = fork();
	if (pid < 0) {
		close(pipefd[0]);
		close(pipefd[1]);
		return 0u;
	}
	if (pid == 0) {
		close(pipefd[0]);
		dup2(pipefd[1], STDOUT_FILENO);
		int dn = open("/dev/null", O_WRONLY);
		if (dn >= 0) {
			dup2(dn, STDERR_FILENO);
			close(dn);
		}
		close(pipefd[1]);
		execv("/usr/bin/git", (char *const *)argv_list);
		_exit(127);
	}
	close(pipefd[1]);
	int fl = fcntl(pipefd[0], F_GETFL, 0);
	if (fl >= 0) (void)fcntl(pipefd[0], F_SETFL, fl | O_NONBLOCK);
	size_t tot = 0u;
	uint64_t deadline_ms = now_mono_ms() + 2000ULL;
	bool timed_out = false;
	while (tot + 1u < cap) {
		uint64_t cur_ms = now_mono_ms();
		if (cur_ms >= deadline_ms) {
			timed_out = true;
			break;
		}
		int rem_ms = (int)(deadline_ms - cur_ms);
		if (rem_ms < 1) rem_ms = 1;
		struct pollfd pfd;
		pfd.fd = pipefd[0];
		pfd.events = POLLIN;
		pfd.revents = 0;
		int pr = poll(&pfd, 1, rem_ms);
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (pr == 0) {
			timed_out = true;
			break;
		}
		ssize_t r = read(pipefd[0], out + tot, cap - 1u - tot);
		if (r > 0) {
			tot += (size_t)r;
		} else if (r == 0) {
			break;
		} else if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) {
			continue;
		} else {
			break;
		}
	}
	out[tot] = '\0';
	close(pipefd[0]);
	if (timed_out) {
		(void)kill(pid, SIGKILL);
	}
	int st = 0;
	waitpid(pid, &st, 0);
	return tot;
}

static bool str_icontains(const char *hay, const char *needle) {
	if (!needle || needle[0] == '\0') return true;
	if (!hay || hay[0] == '\0') return false;
	size_t nlen = strlen(needle);
	for (const char *p = hay; *p; p++) {
		size_t i = 0u;
		while (i < nlen && p[i] &&
		       tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
			i++;
		}
		if (i == nlen) return true;
	}
	return false;
}

static bool is_sensitive_file_path(const char *path) {
	if (!path || path[0] == '\0') return true;
	/* Check sensitive path segments (.ssh, .gnupg, .env*) */
	const char *seg = path;
	while (*seg) {
		while (*seg == '/') seg++;
		if (*seg == '\0') break;
		const char *slash = strchr(seg, '/');
		size_t slen = slash ? (size_t)(slash - seg) : strlen(seg);
		if ((slen == 4u && strncasecmp(seg, ".ssh", 4u) == 0) ||
		    (slen == 6u && strncasecmp(seg, ".gnupg", 6u) == 0) ||
		    (slen >= 4u && strncasecmp(seg, ".env", 4u) == 0)) {
			return true;
		}
		if (!slash) break;
		seg = slash + 1;
	}
	const char *base = strrchr(path, '/');
	base = base ? (base + 1) : path;
	size_t blen = strlen(base);
	if (blen == 0u) return true;
	if (blen >= 3u && strncasecmp(base, "id_", 3u) == 0) return true;
	if (blen >= 4u && strncasecmp(base + blen - 4u, ".pem", 4u) == 0) return true;
	if (str_icontains(base, "secret") ||
	    str_icontains(base, "token") ||
	    str_icontains(base, "key")) {
		return true;
	}
	return false;
}

static void walk_dir_files_rec(
	const char *root,
	const char *rel_prefix,
	int depth,
	char *out,
	size_t cap,
	size_t *pos
) {
	if (depth > 6 || !out || !pos || *pos + 256u >= cap) return;
	char full_dir[512];
	if (rel_prefix && rel_prefix[0] != '\0') {
		snprintf(full_dir, sizeof(full_dir), "%s/%s", root, rel_prefix);
	} else {
		snprintf(full_dir, sizeof(full_dir), "%s", root);
	}
	DIR *d = opendir(full_dir);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *pos + 256u < cap) {
		const char *nm = ent->d_name;
		if (nm[0] == '.' && (nm[1] == '\0' || (nm[1] == '.' && nm[2] == '\0'))) continue;
		if (strcmp(nm, ".git") == 0 || strcmp(nm, "node_modules") == 0 ||
		    strcmp(nm, "target") == 0 || strcmp(nm, "dist") == 0 ||
		    strcmp(nm, "build") == 0 || strcmp(nm, ".ssh") == 0 ||
		    strcmp(nm, ".gnupg") == 0) {
			continue;
		}
		char rel[384];
		if (rel_prefix && rel_prefix[0] != '\0') {
			snprintf(rel, sizeof(rel), "%s/%s", rel_prefix, nm);
		} else {
			snprintf(rel, sizeof(rel), "%s", nm);
		}
		char full[512];
		snprintf(full, sizeof(full), "%s/%s", root, rel);
		struct stat st;
		if (lstat(full, &st) != 0) continue;
		if (S_ISDIR(st.st_mode)) {
			walk_dir_files_rec(root, rel, depth + 1, out, cap, pos);
		} else if (S_ISREG(st.st_mode)) {
			int w = snprintf(out + *pos, cap - *pos, "%s\n", rel);
			if (w > 0 && (size_t)w < cap - *pos) *pos += (size_t)w;
		}
	}
	closedir(d);
}

static size_t render_files_json(
	const char *conv_id_in,
	const char *q_filter,
	int req_limit,
	char *out,
	size_t cap
) {
	if (req_limit <= 0) req_limit = 200;
	if (req_limit > 500) req_limit = 500;
	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	}
	char repo_dir[256] = "";
	resolve_conv_workspace_dir(conv_id, repo_dir, sizeof(repo_dir));

	const size_t ls_buf_cap = 262144u;
	char *ls_buf = (char *)malloc(ls_buf_cap);
	if (!ls_buf) {
		return (size_t)snprintf(out, cap, "{\"ok\":false,\"error\":\"oom\",\"files\":[]}");
	}
	ls_buf[0] = '\0';
	const char *argv_ls[6] = {"/usr/bin/git", "-C", repo_dir, "ls-files", NULL, NULL};
	size_t ls_len = run_git_capture(argv_ls, ls_buf, ls_buf_cap);
	if (ls_len == 0u) {
		size_t wpos = 0u;
		walk_dir_files_rec(repo_dir, "", 0, ls_buf, ls_buf_cap, &wpos);
		ls_buf[wpos] = '\0';
	}

	char ews[320];
	json_escape_into(repo_dir, ews, sizeof(ews));
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"workspace\":\"%s\",\"files\":[", ews);
	int count = 0;
	const char *p = ls_buf;
	while (*p && count < req_limit && pos + 512u < cap) {
		const char *eol = strchr(p, '\n');
		size_t llen = eol ? (size_t)(eol - p) : strlen(p);
		if (llen > 0u && llen < 320u) {
			char fpath[320];
			memcpy(fpath, p, llen);
			fpath[llen] = '\0';
			while (llen > 0u && (fpath[llen - 1u] == '\r' || fpath[llen - 1u] == ' ')) {
				fpath[--llen] = '\0';
			}
			if (llen > 0u && !is_sensitive_file_path(fpath) && str_icontains(fpath, q_filter)) {
				const char *name = strrchr(fpath, '/');
				name = name ? (name + 1) : fpath;
				const char *dot = strrchr(name, '.');
				const char *ext = (dot && dot > name && dot[1] != '\0') ? (dot + 1) : "";
				char epath[400], ename[160], eext[48];
				json_escape_into(fpath, epath, sizeof(epath));
				json_escape_into(name, ename, sizeof(ename));
				json_escape_into(ext, eext, sizeof(eext));
				clamp_snprintf_pos(&pos, cap, snprintf(
					out + pos, cap - pos,
					"%s{\"path\":\"%s\",\"name\":\"%s\",\"ext\":\"%s\"}",
					count ? "," : "", epath, ename, eext
				));
				count++;
			}
		}
		if (!eol) break;
		p = eol + 1;
	}
	clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "]}"));
	free(ls_buf);
	return pos;
}

static size_t json_escape_bytes_into(const uint8_t *src, size_t slen, char *dst, size_t cap) {
	if (!dst || cap == 0u) return 0u;
	size_t w = 0u;
#ifdef CSG_HAVE_ASM
	size_t i = 0u;
	while (i < slen && w + 7u < cap) {
		size_t safe = csg_asm_json_scan_safe(src + i, slen - i);
		if (safe > 0u) {
			size_t avail = cap - 7u - w;
			size_t copy = (safe < avail) ? safe : avail;
			memcpy(dst + w, src + i, copy);
			w += copy;
			i += copy;
			if (copy < safe || i >= slen || w + 7u >= cap) break;
		}
		unsigned char c = src[i++];
		if (c == '"' || c == '\\') {
			dst[w++] = '\\';
			dst[w++] = (char)c;
		} else if (c == '\n') {
			dst[w++] = '\\';
			dst[w++] = 'n';
		} else if (c == '\r') {
			dst[w++] = '\\';
			dst[w++] = 'r';
		} else if (c == '\t') {
			dst[w++] = '\\';
			dst[w++] = 't';
		} else {
			w += (size_t)snprintf(dst + w, cap - w, "\\u%04x", (unsigned)c);
		}
	}
#else
	for (size_t i = 0u; i < slen && w + 7u < cap; i++) {
		unsigned char c = src[i];
		if (c == '"' || c == '\\') {
			dst[w++] = '\\';
			dst[w++] = (char)c;
		} else if (c == '\n') {
			dst[w++] = '\\';
			dst[w++] = 'n';
		} else if (c == '\r') {
			dst[w++] = '\\';
			dst[w++] = 'r';
		} else if (c == '\t') {
			dst[w++] = '\\';
			dst[w++] = 't';
		} else if (c < 0x20u) {
			w += (size_t)snprintf(dst + w, cap - w, "\\u%04x", (unsigned)c);
		} else {
			dst[w++] = (char)c;
		}
	}
#endif
	dst[w] = '\0';
	return w;
}

static bool is_safe_uuid(const char *s);
static const char *get_brain_root_dir(void);

static int open_brain_artifact_safe(const char *brain_root, const char *cid, const char *rel_under_cid, int *out_err_code) {
	if (out_err_code) *out_err_code = 403;
	if (!brain_root || !is_safe_uuid(cid) || !rel_under_cid || rel_under_cid[0] == '\0') {
		return -1;
	}
	int d_root = open(brain_root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	if (d_root < 0) return -1;
	int cur_dfd = openat(d_root, cid, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	close(d_root);
	if (cur_dfd < 0) {
		if (out_err_code && errno == ENOENT) *out_err_code = 404;
		return -1;
	}

	const char *p = rel_under_cid;
	int depth = 0;
	while (*p) {
		if (depth++ > 12) {
			close(cur_dfd);
			return -1;
		}
		const char *slash = strchr(p, '/');
		size_t slen = slash ? (size_t)(slash - p) : strlen(p);
		if (slen == 0u || slen >= 255u ||
		    (slen == 1u && p[0] == '.') ||
		    (slen == 2u && p[0] == '.' && p[1] == '.')) {
			close(cur_dfd);
			return -1;
		}
		char comp[256];
		memcpy(comp, p, slen);
		comp[slen] = '\0';
		if (slash) {
			int next_dfd = openat(cur_dfd, comp, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
			close(cur_dfd);
			if (next_dfd < 0) {
				if (out_err_code && errno == ENOENT) *out_err_code = 404;
				return -1;
			}
			cur_dfd = next_dfd;
			p = slash + 1;
		} else {
			int fd = openat(cur_dfd, comp, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
			close(cur_dfd);
			if (fd < 0) {
				if (out_err_code && errno == ENOENT) *out_err_code = 404;
				return -1;
			}
			return fd;
		}
	}
	close(cur_dfd);
	return -1;
}

static void handle_api_file(int cfd, const char *conv_id_in, const char *req_path) {
	if (!req_path || req_path[0] == '\0') {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_path\"}");
		return;
	}
	if (strstr(req_path, "..") != NULL) {
		send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"path_traversal_forbidden\"}");
		return;
	}
	for (size_t i = 0u; req_path[i]; i++) {
		unsigned char c = (unsigned char)req_path[i];
		if (c < 0x20u || c == 0x7Fu) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_path_char\"}");
			return;
		}
	}
	if (is_sensitive_file_path(req_path)) {
		send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"sensitive_path_forbidden\"}");
		return;
	}

	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	}
	char repo_dir[256] = "";
	resolve_conv_workspace_dir(conv_id, repo_dir, sizeof(repo_dir));

	const char *brain_root = get_brain_root_dir();
	size_t br_len = strlen(brain_root);
	while (br_len > 1u && brain_root[br_len - 1u] == '/') br_len--;
	static const char k_def_brain[] = "/home/dev/.gemini/antigravity/brain";
	size_t dbr_len = sizeof(k_def_brain) - 1u;

	const char *matched_brain = NULL;
	size_t matched_brain_len = 0u;
	const char *after_brain = NULL;
	if (req_path[0] == '/') {
		if (strncmp(req_path, brain_root, br_len) == 0 && req_path[br_len] == '/') {
			matched_brain = brain_root;
			matched_brain_len = br_len;
			after_brain = req_path + br_len + 1u;
		} else if (strncmp(req_path, k_def_brain, dbr_len) == 0 && req_path[dbr_len] == '/') {
			matched_brain = k_def_brain;
			matched_brain_len = dbr_len;
			after_brain = req_path + dbr_len + 1u;
		}
	}

	const size_t file_raw_cap = 262144u;
	const size_t file_json_cap = 655360u;
	uint8_t *file_raw_buf = (uint8_t *)malloc(file_raw_cap);
	char *file_json_buf = (char *)malloc(file_json_cap);
	if (!file_raw_buf || !file_json_buf) {
		free(file_raw_buf);
		free(file_json_buf);
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		return;
	}
	char resolved[PATH_MAX];
	struct stat st;
	size_t rd = 0u;

	if (matched_brain && after_brain) {
		/* Conversation-scoped authorization for brain/<cid>/ artifacts */
		if (!conv_id_in || !is_safe_uuid(conv_id_in)) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		if (strncmp(after_brain, conv_id_in, 36u) != 0 || after_brain[36] != '/') {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"cross_conversation_artifact_forbidden\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		const char *rel_under_cid = after_brain + 37u;
		int err_code = 403;
		int afd = open_brain_artifact_safe(matched_brain, conv_id_in, rel_under_cid, &err_code);
		if (afd < 0) {
			if (err_code == 404) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"file_not_found\"}");
			} else {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"artifact_access_forbidden\"}");
			}
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		if (fstat(afd, &st) != 0 || !S_ISREG(st.st_mode)) {
			close(afd);
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"not_regular_file\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		while (rd < file_raw_cap) {
			ssize_t r = read(afd, file_raw_buf + rd, file_raw_cap - rd);
			if (r <= 0) break;
			rd += (size_t)r;
		}
		close(afd);
		snprintf(resolved, sizeof(resolved), "%.*s/%s/%s",
		         (int)matched_brain_len, matched_brain, conv_id_in, rel_under_cid);
	} else {
		char cand[1024];
		if (req_path[0] == '/') {
			snprintf(cand, sizeof(cand), "%.1023s", req_path);
		} else {
			snprintf(cand, sizeof(cand), "%.255s/%.760s", repo_dir, req_path);
		}
		if (!realpath(cand, resolved)) {
			if (errno == ENOENT || errno == ENOTDIR) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"file_not_found\"}");
			} else {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"path_unresolvable\"}");
			}
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		char repo_real[PATH_MAX];
		bool in_repo = false;
		if (realpath(repo_dir, repo_real) != NULL) {
			size_t rlen = strlen(repo_real);
			if (strncmp(resolved, repo_real, rlen) == 0 &&
			    (resolved[rlen] == '/' || resolved[rlen] == '\0')) {
				in_repo = true;
			}
		}
		const char *home_env = getenv("HOME");
		bool in_home = (home_env && home_env[0] == '/' &&
		                strncmp(resolved, home_env, strlen(home_env)) == 0 &&
		                resolved[strlen(home_env)] == '/');
		if (!in_repo && !in_home && strncmp(resolved, "/home/dev/", 10) != 0) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"outside_home_forbidden\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		/* Prevent symlinks outside brain/ from resolving into another conversation's brain/ */
		if ((strncmp(resolved, k_def_brain, dbr_len) == 0 && resolved[dbr_len] == '/') ||
		    (strncmp(resolved, brain_root, br_len) == 0 && resolved[br_len] == '/')) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"cross_conversation_artifact_forbidden\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		if (is_sensitive_file_path(resolved)) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"sensitive_path_forbidden\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		int ffd = open(resolved, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
		if (ffd < 0) {
			if (errno == ENOENT) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"file_not_found\"}");
			} else {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"file_unreadable\"}");
			}
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		if (fstat(ffd, &st) != 0 || !S_ISREG(st.st_mode)) {
			close(ffd);
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"not_regular_file\"}");
			free(file_raw_buf);
			free(file_json_buf);
			return;
		}
		while (rd < file_raw_cap) {
			ssize_t r = read(ffd, file_raw_buf + rd, file_raw_cap - rd);
			if (r <= 0) break;
			rd += (size_t)r;
		}
		close(ffd);
	}

	bool truncated = ((size_t)st.st_size > file_raw_cap);
	bool binary = false;
	size_t lines = 0u;
	if (rd > 0u) {
		lines = 1u;
		for (size_t i = 0u; i < rd; i++) {
			if (file_raw_buf[i] == 0u) {
				binary = true;
				break;
			}
			if (file_raw_buf[i] == '\n' && i + 1u < rd) {
				lines++;
			}
		}
		if (binary) lines = 0u;
	}

	const char *rel_path = resolved;
	if (matched_brain && after_brain) {
		rel_path = after_brain;
	} else {
		size_t rlen = strlen(repo_dir);
		if (rlen > 0u && strncmp(resolved, repo_dir, rlen) == 0 && resolved[rlen] == '/') {
			rel_path = resolved + rlen + 1u;
		} else if (strncmp(resolved, "/home/dev/", 10u) == 0) {
			rel_path = resolved + 10u;
		} else if (resolved[0] == '/') {
			rel_path = resolved + 1u;
		}
	}
	const char *name = strrchr(resolved, '/');
	name = name ? (name + 1) : resolved;

	char epath[1280], erel[1024], ename[256];
	json_escape_into(resolved, epath, sizeof(epath));
	json_escape_into(rel_path, erel, sizeof(erel));
	json_escape_into(name, ename, sizeof(ename));

	size_t pos = (size_t)snprintf(
		file_json_buf, file_json_cap,
		"{\"ok\":true,\"path\":\"%s\",\"rel_path\":\"%s\",\"name\":\"%s\","
		"\"size\":%lld,\"lines\":%zu,\"truncated\":%s,\"binary\":%s,\"content\":\"",
		epath, erel, ename, (long long)st.st_size, lines,
		truncated ? "true" : "false", binary ? "true" : "false"
	);
	if (!binary && rd > 0u && pos + 8u < file_json_cap) {
		pos += json_escape_bytes_into(file_raw_buf, rd, file_json_buf + pos, file_json_cap - pos - 4u);
	}
	snprintf(file_json_buf + pos, file_json_cap - pos, "\"}");
	send_json(cfd, 200, "OK", file_json_buf);
	free(file_raw_buf);
	free(file_json_buf);
}

static void clamp_snprintf_pos(size_t *pos, size_t cap, int n) {
	if (!pos || cap == 0u || n <= 0) return;
	if (*pos >= cap) {
		*pos = cap - 1u;
		return;
	}
	size_t rem = cap - *pos;
	if ((size_t)n >= rem) {
		*pos = cap - 1u;
	} else {
		*pos += (size_t)n;
	}
}

static size_t render_git_branches_json(const char *conv_id_in, char *out, size_t cap) {
	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	}
	char repo_dir[256] = "";
	resolve_conv_workspace_dir(conv_id, repo_dir, sizeof(repo_dir));

	char cur_buf[128] = "";
	const char *head_argv[] = {
		"/usr/bin/git", "-C", repo_dir, "rev-parse", "--abbrev-ref", "HEAD", NULL
	};
	run_git_capture(head_argv, cur_buf, sizeof(cur_buf));
	size_t clen = strlen(cur_buf);
	while (clen > 0u && (cur_buf[clen - 1u] == '\n' || cur_buf[clen - 1u] == '\r' || cur_buf[clen - 1u] == ' ')) {
		cur_buf[--clen] = '\0';
	}

	const size_t br_cap = 8192u;
	char *br_buf = (char *)malloc(br_cap);
	if (!br_buf) return 0u;
	br_buf[0] = '\0';
	const char *br_argv[] = {
		"/usr/bin/git", "-C", repo_dir, "branch", "--format=%(refname:short)", NULL
	};
	run_git_capture(br_argv, br_buf, br_cap);

	char ews[320], ecur[160];
	json_escape_into(repo_dir, ews, sizeof(ews));
	json_escape_into(cur_buf, ecur, sizeof(ecur));
	size_t pos = 0u;
	if (cap > 0u) out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"workspace\":\"%s\",\"current\":\"%s\",\"branches\":[",
		ews, ecur
	));

	int count = 0;
	const char *p = br_buf;
	while (*p && count < 64 && pos + 200u < cap) {
		const char *eol = strchr(p, '\n');
		size_t llen = eol ? (size_t)(eol - p) : strlen(p);
		while (llen > 0u && (p[llen - 1u] == '\r' || p[llen - 1u] == ' ' || p[llen - 1u] == '\t')) {
			llen--;
		}
		if (llen > 0u && llen < 128u) {
			char bname[128], ebname[192];
			memcpy(bname, p, llen);
			bname[llen] = '\0';
			json_escape_into(bname, ebname, sizeof(ebname));
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos,
				"%s\"%s\"", count ? "," : "", ebname
			));
			count++;
		}
		if (!eol) break;
		p = eol + 1;
	}
	if (pos + 2u < cap) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos] = '\0';
	}
	free(br_buf);
	return pos;
}

static size_t render_diff_json(const char *conv_id_in, const char *file_filter, char *out, size_t cap) {
	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	}
	char repo_dir[256] = "";
	resolve_conv_workspace_dir(conv_id, repo_dir, sizeof(repo_dir));

	const size_t numstat_cap = 32768u;
	const size_t name_status_cap = 16384u;
	const size_t hunks_cap = 16384u;
	const size_t ehunks_cap = 24576u;
	char *numstat_buf = (char *)malloc(numstat_cap);
	char *name_status_buf = (char *)malloc(name_status_cap);
	char *hunks_buf = (char *)malloc(hunks_cap);
	char *ehunks = (char *)malloc(ehunks_cap);
	if (!numstat_buf || !name_status_buf || !hunks_buf || !ehunks) {
		free(numstat_buf);
		free(name_status_buf);
		free(hunks_buf);
		free(ehunks);
		return 0u;
	}

	const char *ns_argv[8];
	int nsa = 0;
	ns_argv[nsa++] = "/usr/bin/git";
	ns_argv[nsa++] = "-C";
	ns_argv[nsa++] = repo_dir;
	ns_argv[nsa++] = "diff";
	ns_argv[nsa++] = "--numstat";
	if (file_filter && file_filter[0] != '\0') {
		ns_argv[nsa++] = "--";
		ns_argv[nsa++] = file_filter;
	}
	ns_argv[nsa] = NULL;
	run_git_capture(ns_argv, numstat_buf, numstat_cap);

	if (file_filter && file_filter[0] != '\0') {
		const char *st_argv[8];
		int sta = 0;
		st_argv[sta++] = "/usr/bin/git";
		st_argv[sta++] = "-C";
		st_argv[sta++] = repo_dir;
		st_argv[sta++] = "diff";
		st_argv[sta++] = "--name-status";
		st_argv[sta++] = "--";
		st_argv[sta++] = file_filter;
		st_argv[sta] = NULL;
		run_git_capture(st_argv, name_status_buf, name_status_cap);
	} else {
		name_status_buf[0] = '\0';
	}

	typedef struct {
		char path[256];
		char status[4];
		int additions;
		int deletions;
	} diff_file_t;
	diff_file_t *files = (diff_file_t *)calloc(64u, sizeof(diff_file_t));
	if (!files) {
		free(numstat_buf);
		free(name_status_buf);
		free(hunks_buf);
		free(ehunks);
		return 0u;
	}
	size_t fcount = 0u;
	int total_add = 0, total_del = 0;

	const char *p = numstat_buf;
	while (*p && fcount < 64u) {
		const char *eol = strchr(p, '\n');
		size_t llen = eol ? (size_t)(eol - p) : strlen(p);
		if (llen > 0u) {
			const char *t1 = memchr(p, '\t', llen);
			if (t1) {
				size_t rem = llen - (size_t)(t1 + 1 - p);
				const char *t2 = memchr(t1 + 1, '\t', rem);
				if (t2) {
					int a = isdigit((unsigned char)*p) ? atoi(p) : 0;
					int d = isdigit((unsigned char)t1[1]) ? atoi(t1 + 1) : 0;
					size_t plen = (size_t)((p + llen) - (t2 + 1));
					if (plen >= sizeof(files[fcount].path)) plen = sizeof(files[fcount].path) - 1u;
					memcpy(files[fcount].path, t2 + 1, plen);
					files[fcount].path[plen] = '\0';
					files[fcount].additions = a;
					files[fcount].deletions = d;
					snprintf(files[fcount].status, sizeof(files[fcount].status), "M");
					total_add += a;
					total_del += d;
					fcount++;
				}
			}
		}
		if (!eol) break;
		p = eol + 1;
	}

	/* Match status letter (A/M/D/R) from --name-status */
	p = name_status_buf;
	while (*p) {
		const char *eol = strchr(p, '\n');
		size_t llen = eol ? (size_t)(eol - p) : strlen(p);
		const char *t1 = memchr(p, '\t', llen);
		if (t1 && t1 > p) {
			char stc = p[0];
			const char *fp = t1 + 1;
			size_t fplen = (size_t)((p + llen) - fp);
			for (size_t i = 0u; i < fcount; i++) {
				if (strlen(files[i].path) == fplen && memcmp(files[i].path, fp, fplen) == 0) {
					files[i].status[0] = stc;
					files[i].status[1] = '\0';
					break;
				}
			}
		}
		if (!eol) break;
		p = eol + 1;
	}

	char ecid[112];
	json_escape_into(conv_id, ecid, sizeof(ecid));
	size_t pos = 0u;
	if (cap > 0u) out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"conversation_id\":\"%s\",\"file_count\":%zu,"
		"\"total_additions\":%d,\"total_deletions\":%d,"
		"\"added\":%d,\"removed\":%d,"
		"\"totals\":{\"files\":%zu,\"additions\":%d,\"deletions\":%d,\"added\":%d,\"removed\":%d},"
		"\"files\":[",
		ecid, fcount, total_add, total_del,
		total_add, total_del,
		fcount, total_add, total_del, total_add, total_del
	));

	bool want_hunks = (file_filter && file_filter[0] != '\0');
	for (size_t i = 0u; i < fcount && pos + 512u < cap; i++) {
		char epath[320];
		json_escape_into(files[i].path, epath, sizeof(epath));
		ehunks[0] = '\0';
		if (want_hunks && pos + 4096u < cap) {
			const char *h_argv[] = {
				"/usr/bin/git", "-C", repo_dir, "diff", "-U3", "--", files[i].path, NULL
			};
			size_t hcap = (file_filter && file_filter[0] != '\0') ? hunks_cap : 3072u;
			run_git_capture(h_argv, hunks_buf, hcap);
			json_escape_into(hunks_buf, ehunks, ehunks_cap);
		}
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"path\":\"%s\",\"additions\":%d,\"deletions\":%d,"
			"\"status\":\"%s\",\"hunks\":\"%s\"}",
			i ? "," : "", epath, files[i].additions, files[i].deletions,
			files[i].status, ehunks
		));
	}
	if (pos + 2u < cap) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos] = '\0';
	}
	free(files);
	free(ehunks);
	free(hunks_buf);
	free(name_status_buf);
	free(numstat_buf);
	return pos;
}

static size_t render_conv_artifacts_json(const char *conv_id, char *out, size_t cap);
static size_t render_overview_goals_array(char *out, size_t cap, uint32_t *out_total_count, uint32_t *out_active_count);

static void format_niche_status_summary(
	uint32_t running_sub,
	uint32_t waiting_sub,
	uint32_t active_goals,
	uint32_t running_non_timer_bg,
	uint32_t running_timers,
	char *out,
	size_t cap
) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	size_t pos = 0u;
	if (running_timers > 0u) {
		int n = (running_timers == 1u)
			? snprintf(out + pos, cap - pos, "Waiting for timer")
			: snprintf(out + pos, cap - pos, "Waiting for %u timers", running_timers);
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}
	uint32_t total_running = running_sub + running_non_timer_bg;
	if (total_running > 0u) {
		int n = 0;
		if (running_sub > 0u && running_non_timer_bg > 0u) {
			n = snprintf(out + pos, cap - pos, "%s%u subagents/tasks running",
			             pos > 0u ? ", " : "", total_running);
		} else if (running_sub > 0u) {
			n = snprintf(out + pos, cap - pos, "%s%u %s running",
			             pos > 0u ? ", " : "", running_sub,
			             running_sub == 1u ? "subagent" : "subagents");
		} else {
			n = snprintf(out + pos, cap - pos, "%s%u %s running",
			             pos > 0u ? ", " : "", running_non_timer_bg,
			             running_non_timer_bg == 1u ? "task" : "tasks");
		}
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	} else if (waiting_sub > 0u) {
		int n = snprintf(out + pos, cap - pos, "%sWaiting on %u %s",
		                 pos > 0u ? ", " : "", waiting_sub,
		                 waiting_sub == 1u ? "subagent" : "subagents");
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}
	if (active_goals > 0u) {
		int n = snprintf(out + pos, cap - pos, "%s%u active %s",
		                 pos > 0u ? ", " : "", active_goals,
		                 active_goals == 1u ? "goal" : "goals");
		if (n > 0 && (size_t)n < cap - pos) pos += (size_t)n;
	}
}

static void format_cron_label(const char *cron_expr, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!cron_expr || cron_expr[0] == '\0') return;
	char f1[24] = "", f2[24] = "", f3[24] = "", f4[24] = "", f5[24] = "";
	int nf = sscanf(cron_expr, "%23s %23s %23s %23s %23s", f1, f2, f3, f4, f5);
	if (nf == 5 && strcmp(f3, "*") == 0 && strcmp(f4, "*") == 0 && strcmp(f5, "*") == 0) {
		if (strncmp(f1, "*/", 2u) == 0 && strcmp(f2, "*") == 0) {
			int mins = atoi(f1 + 2);
			if (mins == 1) {
				snprintf(out, cap, "cron (every 1 minute)");
				return;
			}
			if (mins > 1) {
				snprintf(out, cap, "cron (every %d minutes)", mins);
				return;
			}
		} else if (strcmp(f1, "*") == 0 && strcmp(f2, "*") == 0) {
			snprintf(out, cap, "cron (every minute)");
			return;
		} else if (strcmp(f1, "0") == 0 && strncmp(f2, "*/", 2u) == 0) {
			int hrs = atoi(f2 + 2);
			if (hrs == 1) {
				snprintf(out, cap, "cron (every 1 hour)");
				return;
			}
			if (hrs > 1) {
				snprintf(out, cap, "cron (every %d hours)", hrs);
				return;
			}
		} else if (strcmp(f1, "0") == 0 && strcmp(f2, "*") == 0) {
			snprintf(out, cap, "cron (hourly)");
			return;
		} else if (strcmp(f1, "0") == 0 && strcmp(f2, "0") == 0) {
			snprintf(out, cap, "cron (daily)");
			return;
		}
	}
	snprintf(out, cap, "cron (%.64s)", cron_expr);
}

static uint32_t count_active_transcript_timers(
	const char *conv_id,
	char *cron_label_out,
	size_t cron_label_cap
) {
	if (cron_label_out && cron_label_cap > 0u) cron_label_out[0] = '\0';
	if (!conv_id || conv_id[0] == '\0') return 0u;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	if (stat(tpath, &tst) != 0 || tst.st_size <= 0) return 0u;

	FILE *f = fopen(tpath, "rb");
	if (!f) return 0u;

	const size_t tail_buf_cap = 2097152u;
	char *tail_buf = (char *)malloc(tail_buf_cap);
	if (!tail_buf) {
		fclose(f);
		return 0u;
	}
	long fsize = (long)tst.st_size;
	long win = (long)(tail_buf_cap - 1u);
	long start_off = (fsize > win) ? (fsize - win) : 0;
	if (start_off > 0 && fseek(f, start_off, SEEK_SET) != 0) {
		fclose(f);
		free(tail_buf);
		return 0u;
	}
	long diff = fsize - start_off;
	size_t to_read = (diff > 0) ? (size_t)diff : 0u;
	if (to_read >= tail_buf_cap) to_read = tail_buf_cap - 1u;
	size_t got = (to_read > 0u) ? fread(tail_buf, 1u, to_read, f) : 0u;
	tail_buf[got] = '\0';
	fclose(f);

	typedef struct {
		bool active;
		bool is_cron;
		int64_t step_id;
		int64_t expires_ms;
		char label[96];
	} transcript_timer_t;
	transcript_timer_t timers[16];
	uint32_t tcount = 0u;
	int64_t now_ms = (int64_t)time(NULL) * 1000LL;

	char *cur = tail_buf;
	char *end_all = tail_buf + got;
	if (start_off > 0) {
		char *nl = memchr(cur, '\n', (size_t)(end_all - cur));
		if (!nl) {
			free(tail_buf);
			return 0u;
		}
		cur = nl + 1;
	}

	while (cur < end_all) {
		char *nl = memchr(cur, '\n', (size_t)(end_all - cur));
		char *line_end = nl ? nl : end_all;
		size_t llen = (size_t)(line_end - cur);
		if (llen > 16u) {
			char saved = *line_end;
			*line_end = '\0';
			bool has_sched = (strstr(cur, "\"name\":\"schedule\"") != NULL);
			bool has_manage = (strstr(cur, "\"name\":\"manage_task\"") != NULL);
			if (has_sched || has_manage) {
				char cat[48] = "";
				int64_t line_ms = 0;
				if (extract_bounded_json_str(cur, line_end, "created_at", cat, sizeof(cat))) {
					line_ms = parse_iso8601_utc_ms(cat);
				}
				if (has_sched) {
					const char *sp = cur;
					while ((sp = strstr(sp, "\"name\":\"schedule\"")) != NULL && sp < line_end) {
						const char *ak = strstr(sp, "\"args\"");
						if (!ak || ak >= line_end) break;
						const char *ob = strchr(ak, '{');
						if (!ob || ob >= line_end) break;
						int od = 0;
						bool ois = false;
						const char *oe = ob;
						for (; oe < line_end; oe++) {
							if (*oe == '"' && !is_json_quote_escaped(ob, oe)) ois = !ois;
							else if (!ois) {
								if (*oe == '{') od++;
								else if (*oe == '}') {
									od--;
									if (od == 0) {
										oe++;
										break;
									}
								}
							}
						}
						char cron_expr[96] = "";
						bool is_daemon = false;
						int dur_sec = 0;
						extract_bounded_json_str(ob, oe, "CronExpression", cron_expr, sizeof(cron_expr));
						unquote_json_arg_str(cron_expr);
						extract_bounded_json_bool(ob, oe, "IsDaemon", &is_daemon);
						extract_bounded_json_int(ob, oe, "DurationSeconds", &dur_sec);

						bool add_entry = false;
						transcript_timer_t entry;
						memset(&entry, 0, sizeof(entry));
						int sched_step = -1;
						extract_bounded_json_int(cur, line_end, "step_index", &sched_step);
						entry.step_id = (sched_step >= 0) ? (int64_t)sched_step : -1;
						if (cron_expr[0] != '\0') {
							entry.active = true;
							entry.is_cron = true;
							entry.expires_ms = 0;
							format_cron_label(cron_expr, entry.label, sizeof(entry.label));
							add_entry = true;
						} else if (is_daemon) {
							entry.active = true;
							entry.is_cron = true;
							entry.expires_ms = 0;
							snprintf(entry.label, sizeof(entry.label), "cron (daemon)");
							add_entry = true;
						} else if (dur_sec > 0) {
							int64_t base_ms = (line_ms > 0) ? line_ms : now_ms;
							int64_t exp_ms = base_ms + (int64_t)dur_sec * 1000LL;
							if (exp_ms > now_ms) {
								entry.active = true;
								entry.is_cron = false;
								entry.expires_ms = exp_ms;
								if (dur_sec >= 60 && (dur_sec % 60) == 0) {
									int mins = dur_sec / 60;
									snprintf(entry.label, sizeof(entry.label),
									         mins == 1 ? "timer (1 minute)" : "timer (%d minutes)", mins);
								} else {
									snprintf(entry.label, sizeof(entry.label), "timer (%ds)", dur_sec);
								}
								add_entry = true;
							}
						}
						if (add_entry) {
							if (tcount < 16u) {
								timers[tcount++] = entry;
							} else {
								memmove(&timers[0], &timers[1], 15u * sizeof(timers[0]));
								timers[15] = entry;
							}
						}
						sp = oe;
					}
				}
				if (has_manage) {
					const char *mp = cur;
					while ((mp = strstr(mp, "\"name\":\"manage_task\"")) != NULL && mp < line_end) {
						const char *ak = strstr(mp, "\"args\"");
						if (!ak || ak >= line_end) break;
						const char *ob = strchr(ak, '{');
						if (!ob || ob >= line_end) break;
						int od = 0;
						bool ois = false;
						const char *oe = ob;
						for (; oe < line_end; oe++) {
							if (*oe == '"' && !is_json_quote_escaped(ob, oe)) ois = !ois;
							else if (!ois) {
								if (*oe == '{') od++;
								else if (*oe == '}') {
									od--;
									if (od == 0) {
										oe++;
										break;
									}
								}
							}
						}
						char action[32] = "";
						char killed_tid[128] = "";
						extract_bounded_json_str(ob, oe, "Action", action, sizeof(action));
						unquote_json_arg_str(action);
						extract_bounded_json_str(ob, oe, "TaskId", killed_tid, sizeof(killed_tid));
						unquote_json_arg_str(killed_tid);
						if (strcmp(action, "kill") == 0) {
							bool matched = false;
							for (int k = (int)tcount - 1; k >= 0; k--) {
								if (!timers[k].active) continue;
								if (killed_tid[0] != '\0' && timers[k].step_id >= 0) {
									char pat1[48], pat2[48];
									snprintf(pat1, sizeof(pat1), "task-%lld", (long long)timers[k].step_id);
									snprintf(pat2, sizeof(pat2), "task-%lld", (long long)(timers[k].step_id + 1));
									if (strstr(killed_tid, pat1) != NULL || strstr(killed_tid, pat2) != NULL) {
										timers[k].active = false;
										matched = true;
										break;
									}
								}
							}
							if (!matched && killed_tid[0] != '\0' &&
							    (strstr(killed_tid, "timer") != NULL || strstr(killed_tid, "cron") != NULL)) {
								for (int k = (int)tcount - 1; k >= 0; k--) {
									if (timers[k].active) {
										timers[k].active = false;
										break;
									}
								}
							}
						}
						mp = oe;
					}
				}
			}
			*line_end = saved;
		}
		if (!nl) break;
		cur = nl + 1;
	}

	uint32_t active_cnt = 0u;
	const char *best_cron = NULL;
	const char *best_any = NULL;
	for (uint32_t i = 0u; i < tcount; i++) {
		if (!timers[i].active) continue;
		if (!timers[i].is_cron && timers[i].expires_ms <= now_ms) continue;
		active_cnt++;
		best_any = timers[i].label;
		if (timers[i].is_cron) best_cron = timers[i].label;
	}
	if (cron_label_out && cron_label_cap > 0u) {
		const char *chosen = best_cron ? best_cron : best_any;
		if (chosen && chosen[0] != '\0') {
			snprintf(cron_label_out, cron_label_cap, "%s", chosen);
		}
	}
	free(tail_buf);
	return active_cnt;
}

static void lookup_swarm_member_model(const char *members_json, const char *sid, char *out_model, size_t cap) {
	if (!out_model || cap == 0u) return;
	out_model[0] = '\0';
	if (!members_json || !sid || sid[0] == '\0') return;
	const char *p = strstr(members_json, sid);
	if (!p) return;
	const char *end = strchr(p, '}');
	if (!end) end = p + strlen(p);
	size_t seg_len = (size_t)(end - p);
	char seg[512];
	if (seg_len >= sizeof(seg)) seg_len = sizeof(seg) - 1u;
	memcpy(seg, p, seg_len);
	seg[seg_len] = '\0';
	if (!extract_json_str(seg, "applied_model", out_model, cap) || out_model[0] == '\0') {
		extract_json_str(seg, "model", out_model, cap);
	}
}

static void count_swarm_members_states(
	const char *members_json,
	const char *parent_cid,
	uint32_t *out_working,
	uint32_t *out_waiting
) {
	if (out_working) *out_working = 0u;
	if (out_waiting) *out_waiting = 0u;
	if (!members_json || members_json[0] == '\0') return;
	uint32_t working = 0u, waiting = 0u;
	const char *p = strstr(members_json, "\"members\"");
	if (!p) p = members_json;
	while ((p = strstr(p, "\"conversation_id\"")) != NULL) {
		const char *obj_end = strchr(p, '}');
		if (!obj_end) break;
		size_t seg_len = (size_t)(obj_end - p);
		char seg[1024];
		if (seg_len >= sizeof(seg)) seg_len = sizeof(seg) - 1u;
		memcpy(seg, p, seg_len);
		seg[seg_len] = '\0';

		char mcid[80] = "", role[32] = "", phase[32] = "", wake[32] = "", state[32] = "";
		bool killed = false;
		extract_json_str(seg, "conversation_id", mcid, sizeof(mcid));
		extract_json_str(seg, "role", role, sizeof(role));
		extract_json_str(seg, "phase", phase, sizeof(phase));
		extract_json_str(seg, "wake_mode", wake, sizeof(wake));
		extract_json_str(seg, "state", state, sizeof(state));
		extract_json_bool_field(seg, "killed", &killed);

		bool is_self = (parent_cid && parent_cid[0] && strcmp(mcid, parent_cid) == 0) ||
		               (strcmp(role, "coordinator") == 0);
		if (!is_self && !killed && strcmp(phase, "KILLED") != 0 && strcmp(phase, "STOPPED") != 0) {
			if (strcmp(wake, "working") == 0 || strcmp(state, "working") == 0 || strcmp(state, "running") == 0) {
				working++;
			}
		}
		p = obj_end + 1;
	}
	if (out_working) *out_working = working;
	if (out_waiting) *out_waiting = waiting;
}

static bool text_has_unquoted_goal_marker(const char *text) {
	if (!text || text[0] == '\0') return false;
	static const char *const k_markers[2] = {
		"<!-- GOAL_COMPLETE -->",
		"<!-- GOAL_CANCELLED -->"
	};
	for (size_t mi = 0u; mi < 2u; mi++) {
		const char *needle = k_markers[mi];
		const char *p = text;
		while ((p = strstr(p, needle)) != NULL) {
			bool quoted = false;
			if (p > text) {
				char prev = p[-1];
				if (prev == '`' || prev == '\'' || prev == '"') {
					quoted = true;
				}
			}
			if (!quoted && p > text) {
				size_t back = (size_t)(p - text);
				if (back > 24u) back = 24u;
				const char *ctx = p - back;
				size_t clen = back;
				char low[32];
				for (size_t i = 0u; i < clen && i + 1u < sizeof(low); i++) {
					unsigned char ch = (unsigned char)ctx[i];
					low[i] = (char)(ch >= 'A' && ch <= 'Z' ? ch + 32 : ch);
				}
				low[clen < sizeof(low) ? clen : sizeof(low) - 1u] = '\0';
				if (strstr(low, "not ") != NULL ||
				    strstr(low, "never ") != NULL ||
				    strstr(low, "do not emit") != NULL ||
				    strstr(low, "don't emit") != NULL) {
					quoted = true;
				}
			}
			if (!quoted) return true;
			p += 4;
		}
	}
	return false;
}

static pthread_mutex_t g_goal_cache_mu = PTHREAD_MUTEX_INITIALIZER;

static void scan_transcript_goals(
	const char *conv_id,
	char *out_arr,
	size_t cap,
	size_t *io_pos,
	uint32_t *io_total,
	uint32_t *io_active
) {
	if (!conv_id || conv_id[0] == '\0' || !out_arr || !io_pos) return;
	char tpath[384];
	snprintf(tpath, sizeof(tpath), "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	if (stat(tpath, &tst) != 0 || tst.st_size <= 0) return;

	/* Fast 8-slot per-conversation (mtime, size) incremental full-transcript cache */
	typedef struct {
		char text[256];
		bool active;
	} transcript_goal_item_t;

	typedef struct {
		char conv_id[80];
		int64_t mtime;
		int64_t size;
		int64_t scanned_off;
		uint32_t count;
		transcript_goal_item_t items[16];
	} goal_cache_slot_t;

	/* Intentionally shared 8-slot cache, protected by g_goal_cache_mu. */
	static goal_cache_slot_t g_goal_cache[8];
	static size_t g_goal_next = 0u;

	pthread_mutex_lock(&g_goal_cache_mu);
	goal_cache_slot_t *slot = NULL;
	for (size_t i = 0u; i < 8u; i++) {
		if (strcmp(g_goal_cache[i].conv_id, conv_id) == 0) {
			slot = &g_goal_cache[i];
			break;
		}
	}

	bool cache_hit = (slot && slot->mtime == (int64_t)tst.st_mtime && slot->size == (int64_t)tst.st_size);
	if (!cache_hit) {
		if (!slot) {
			slot = &g_goal_cache[g_goal_next];
			g_goal_next = (g_goal_next + 1u) % 8u;
			memset(slot, 0, sizeof(*slot));
			snprintf(slot->conv_id, sizeof(slot->conv_id), "%.79s", conv_id);
		}
		FILE *f = fopen(tpath, "rb");
		if (!f) {
			pthread_mutex_unlock(&g_goal_cache_mu);
			return;
		}
		static _Thread_local char io_buf[65536];
		setvbuf(f, io_buf, _IOFBF, sizeof(io_buf));

		if (slot->scanned_off > 0 && slot->scanned_off <= (int64_t)tst.st_size) {
			if (fseek(f, (long)slot->scanned_off, SEEK_SET) != 0) {
				slot->count = 0u;
				slot->scanned_off = 0;
				rewind(f);
			}
		} else {
			slot->count = 0u;
			slot->scanned_off = 0;
		}

		static _Thread_local char lbuf[16384];
		bool in_long_line = false;
		bool long_line_is_planner = false;

		while (fgets(lbuf, (int)sizeof(lbuf), f) != NULL) {
			size_t llen = strlen(lbuf);
			if (!in_long_line) {
				if (strstr(lbuf, "\"USER_INPUT\"") != NULL && strstr(lbuf, "/goal") != NULL) {
					long_line_is_planner = false;
					char raw_c[4096] = "", clean_c[512] = "";
					if (extract_json_str(lbuf, "content", raw_c, sizeof(raw_c))) {
						strip_user_request_xml(raw_c, clean_c, sizeof(clean_c));
						const char *gp = clean_c;
						while (*gp == ' ' || *gp == '\t' || *gp == '\r' || *gp == '\n') gp++;
						if (strncmp(gp, "/goal", 5u) == 0 &&
						    (gp[5] == '\0' || gp[5] == ' ' || gp[5] == '\t' || gp[5] == '\n' || gp[5] == '\r')) {
							gp += 5;
							while (*gp == ' ' || *gp == '\t') gp++;
							for (uint32_t k = 0u; k < slot->count; k++) {
								slot->items[k].active = false;
							}
							if (*gp != '\0') {
								char goal_txt[256];
								size_t gl = 0u;
								while (gp[gl] && gp[gl] != '\n' && gp[gl] != '\r' && gl + 1u < sizeof(goal_txt)) {
									goal_txt[gl] = gp[gl];
									gl++;
								}
								while (gl > 0u && (goal_txt[gl - 1u] == ' ' || goal_txt[gl - 1u] == '\t')) {
									gl--;
								}
								goal_txt[gl] = '\0';
								if (goal_txt[0] != '\0') {
									if (slot->count >= 16u) {
										memmove(&slot->items[0], &slot->items[1], 15u * sizeof(slot->items[0]));
										slot->count = 15u;
									}
									snprintf(slot->items[slot->count].text, sizeof(slot->items[slot->count].text), "%s", goal_txt);
									slot->items[slot->count].active = true;
									slot->count++;
								}
							}
						}
					}
				} else if (strstr(lbuf, "\"PLANNER_RESPONSE\"") != NULL) {
					long_line_is_planner = true;
					char raw_c[4096] = "";
					if (extract_json_str(lbuf, "content", raw_c, sizeof(raw_c)) &&
					    text_has_unquoted_goal_marker(raw_c)) {
						for (uint32_t k = 0u; k < slot->count; k++) {
							slot->items[k].active = false;
						}
					}
				} else {
					long_line_is_planner = false;
				}
			} else if (long_line_is_planner) {
				if (text_has_unquoted_goal_marker(lbuf)) {
					for (uint32_t k = 0u; k < slot->count; k++) {
						slot->items[k].active = false;
					}
				}
			}
			in_long_line = (llen > 0u && lbuf[llen - 1u] != '\n');
		}
		long end_off = ftell(f);
		fclose(f);
		slot->mtime = (int64_t)tst.st_mtime;
		slot->size = (int64_t)tst.st_size;
		slot->scanned_off = (end_off >= 0L) ? (int64_t)end_off : (int64_t)tst.st_size;
	}

	if (!slot || slot->count == 0u) {
		pthread_mutex_unlock(&g_goal_cache_mu);
		return;
	}

	for (uint32_t i = 0u; i < slot->count && *io_pos + 448u < cap; i++) {
		char egtxt[384];
		json_escape_into(slot->items[i].text, egtxt, sizeof(egtxt));
		/* Avoid duplicating an in-memory goal with identical text */
		char needle[400];
		snprintf(needle, sizeof(needle), "\"text\":\"%s\"", egtxt);
		if (strstr(out_arr, needle) != NULL) continue;
		bool is_act = slot->items[i].active;
		clamp_snprintf_pos(io_pos, cap, snprintf(
			out_arr + *io_pos, cap - *io_pos,
			"%s{\"id\":\"goal-transcript-%u\",\"text\":\"%s\",\"goal\":\"%s\",\"active\":%s,\"done\":%s}",
			*io_pos > 0u ? "," : "", i + 1u, egtxt, egtxt,
			is_act ? "true" : "false", is_act ? "false" : "true"
		));
		if (io_total) (*io_total)++;
		if (is_act && io_active) (*io_active)++;
	}
	pthread_mutex_unlock(&g_goal_cache_mu);
}

static size_t get_cached_diff_json(const char *conv_id, const char **out_ptr);

static size_t render_overview_json_ext(
	const char *conv_id_in,
	const char *cached_diff_opt,
	char *out,
	size_t cap
) {
	char conv_id[80] = "";
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, sizeof(conv_id), "%.79s", conv_id_in);
	}
	int rev_files = 0, rev_added = 0, rev_deleted = 0;
	const char *cached_diff = cached_diff_opt;
	if (!cached_diff) {
		(void)get_cached_diff_json(conv_id, &cached_diff);
	}
	if (cached_diff && cached_diff[0] != '\0') {
		extract_json_int(cached_diff, "file_count", &rev_files);
		extract_json_int(cached_diff, "total_additions", &rev_added);
		extract_json_int(cached_diff, "total_deletions", &rev_deleted);
	}

	const size_t members_buf_cap = 524288u;
	char *members_buf = (char *)malloc(members_buf_cap);
	if (members_buf) members_buf[0] = '\0';
	if (conv_id[0] && members_buf) {
		char mpath[384];
		snprintf(mpath, sizeof(mpath), "%.240s/%.80s/.system_generated/swarm/members.json",
		         get_brain_root_dir(), conv_id);
		FILE *mf = fopen(mpath, "rb");
		if (mf) {
			size_t mr = fread(members_buf, 1u, members_buf_cap - 1u, mf);
			members_buf[mr] = '\0';
			fclose(mf);
		}
	}
	uint32_t swarm_working = 0u, swarm_waiting = 0u;
	count_swarm_members_states(members_buf ? members_buf : "", conv_id, &swarm_working, &swarm_waiting);

	char ecid[112];
	json_escape_into(conv_id, ecid, sizeof(ecid));
	size_t pos = 0u;
	out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"{\"ok\":true,\"conversation_id\":\"%s\","
		"\"review\":{\"added\":%d,\"deleted\":%d,\"removed\":%d,\"files_changed\":%d,\"files\":%d},"
		"\"review_added\":%d,\"review_removed\":%d,\"changed_files_count\":%d,"
		"\"subagents\":{\"items\":[",
		ecid, rev_added, rev_deleted, rev_deleted, rev_files, rev_files,
		rev_added, rev_deleted, rev_files
	));

	uint32_t sub_total = 0u, sub_running = 0u, sub_waiting = 0u;
	uint32_t db_total_count = 0u, db_running_count = 0u, db_waiting_count = 0u;
	bool db_owned = false;
	sqlite3 *db = (conv_id[0] != '\0') ? csg_get_ro_summaries_db(&db_owned) : NULL;
	if (db) {
		const char *cnt_sql =
			"SELECT COUNT(*), "
			"SUM(CASE WHEN status LIKE '%RUNNING%' AND COALESCE(killed, 0) = 0 THEN 1 ELSE 0 END), "
			"SUM(CASE WHEN status NOT LIKE '%RUNNING%' AND not_fully_idle = 1 AND COALESCE(killed, 0) = 0 THEN 1 ELSE 0 END) "
			"FROM conversation_summaries WHERE parent_conversation_id = ?;";
		sqlite3_stmt *cstmt = NULL;
		if (sqlite3_prepare_v2(db, cnt_sql, -1, &cstmt, NULL) == SQLITE_OK && cstmt) {
			sqlite3_bind_text(cstmt, 1, conv_id, -1, SQLITE_STATIC);
			if (sqlite3_step(cstmt) == SQLITE_ROW) {
				db_total_count = (uint32_t)sqlite3_column_int(cstmt, 0);
				db_running_count = (uint32_t)sqlite3_column_int(cstmt, 1);
				db_waiting_count = (uint32_t)sqlite3_column_int(cstmt, 2);
			}
			sqlite3_finalize(cstmt);
		}
		const char *sql =
			"SELECT conversation_id, COALESCE(agent_name,''), COALESCE(title,''), COALESCE(status,''), COALESCE(not_fully_idle,0), COALESCE(killed,0) "
			"FROM conversation_summaries WHERE parent_conversation_id = ? "
			"ORDER BY CASE WHEN status LIKE '%RUNNING%' AND COALESCE(killed,0) = 0 THEN 0 WHEN not_fully_idle = 1 AND COALESCE(killed,0) = 0 THEN 1 ELSE 2 END, last_modified_time DESC LIMIT 128;";
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			sqlite3_bind_text(stmt, 1, conv_id, -1, SQLITE_STATIC);
			while (sqlite3_step(stmt) == SQLITE_ROW && pos + 512u < cap) {
				const char *sid = (const char *)sqlite3_column_text(stmt, 0);
				const char *aname = (const char *)sqlite3_column_text(stmt, 1);
				const char *title = (const char *)sqlite3_column_text(stmt, 2);
				const char *st = (const char *)sqlite3_column_text(stmt, 3);
				int nfi = sqlite3_column_int(stmt, 4);
				int is_killed = sqlite3_column_int(stmt, 5);
				bool is_run = (!is_killed && st && strstr(st, "RUNNING") != NULL);
				bool is_wait = (!is_killed && !is_run && nfi != 0);
				if (is_run) sub_running++;
				else if (is_wait) sub_waiting++;
				const char *state_str = is_run ? "running" : (is_wait ? "waiting" : "done");
				const char *disp = (aname && aname[0]) ? aname : ((title && title[0]) ? title : "worker");
				char model_str[64] = "";
				lookup_swarm_member_model(members_buf, sid, model_str, sizeof(model_str));
				char esid[96], ename[128], erole[128], emod[96];
				json_escape_into(sid ? sid : "", esid, sizeof(esid));
				json_escape_into(disp, ename, sizeof(ename));
				json_escape_into((aname && aname[0]) ? aname : "subagent", erole, sizeof(erole));
				json_escape_into(model_str, emod, sizeof(emod));
				clamp_snprintf_pos(&pos, cap, snprintf(
					out + pos, cap - pos,
					"%s{\"id\":\"%s\",\"name\":\"Swarm Worker (%s)\",\"role\":\"%s\","
					"\"status\":\"%s\",\"state\":\"%s\",\"model\":\"%s\"}",
					sub_total ? "," : "", esid, ename, erole,
					is_run ? "running" : (is_wait ? "waiting" : "idle"),
					state_str, emod
				));
				sub_total++;
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}
	free(members_buf);
	/* Also include any in-memory daemon subagents */
	uint32_t mem_added = 0u, mem_running = 0u, mem_waiting = 0u;
	for (size_t i = 0u; i < g_subagent_len && pos + 512u < cap; i++) {
		if (!g_subagents[i].active) continue;
		bool is_run = (strcmp(g_subagents[i].status, "running") == 0);
		bool is_wait = (strcmp(g_subagents[i].status, "waiting") == 0);
		if (is_run) mem_running++;
		else if (is_wait) mem_waiting++;
		const char *state_str = is_run ? "running" : (is_wait ? "waiting" : "done");
		char ename[96], emod[96];
		json_escape_into(g_subagents[i].name, ename, sizeof(ename));
		json_escape_into(g_subagents[i].model, emod, sizeof(emod));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"role\":\"subagent\","
			"\"status\":\"%s\",\"state\":\"%s\",\"model\":\"%s\"}",
			sub_total ? "," : "", g_subagents[i].id, ename,
			g_subagents[i].status, state_str, emod
		));
		sub_total++;
		mem_added++;
	}

	/* Reconcile running/waiting counts across SQLite, live swarm members.json, and in-memory daemon */
	if (db_running_count > sub_running) sub_running = db_running_count;
	if (swarm_working > sub_running) sub_running = swarm_working;
	sub_running += mem_running;
	if (db_waiting_count > sub_waiting) sub_waiting = db_waiting_count;
	if (swarm_waiting > sub_waiting) sub_waiting = swarm_waiting;
	sub_waiting += mem_waiting;

	uint32_t full_total = (db_total_count + mem_added > sub_total) ? (db_total_count + mem_added) : sub_total;
	if (swarm_working + swarm_waiting > full_total) full_total = swarm_working + swarm_waiting;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"],\"total\":%u,\"running\":%u,\"waiting\":%u},"
		"\"subagents_total\":%u,\"running_subagents_count\":%u,\"waiting_subagents_count\":%u,"
		"\"backgroundTasks\":{\"items\":[",
		full_total, sub_running, sub_waiting,
		full_total, sub_running, sub_waiting
	));

	uint32_t task_total = 0u, task_running = 0u;
	uint32_t running_non_timer_bg = 0u, file_timers_running = 0u;
	const size_t bg_items_cap = 8192u;
	char *bg_items_buf = (char *)malloc(bg_items_cap);
	if (!bg_items_buf) return 0u;
	size_t bg_pos = 0u;
	bg_items_buf[0] = '\0';
	char cron_label[96] = "";
	uint32_t transcript_timers = count_active_transcript_timers(conv_id, cron_label, sizeof(cron_label));
	if (conv_id[0]) {
		char tdir[384];
		snprintf(tdir, sizeof(tdir),
		         "%.240s/%.80s/.system_generated/tasks", get_brain_root_dir(), conv_id);
		DIR *td = opendir(tdir);
		if (td) {
			struct dirent *ent;
			time_t now_s = time(NULL);
			while ((ent = readdir(td)) != NULL && task_total < 24u && bg_pos + 320u < bg_items_cap) {
				if (ent->d_name[0] == '.') continue;
				char fpath[768];
				snprintf(fpath, sizeof(fpath), "%s/%s", tdir, ent->d_name);
				struct stat tst;
				if (stat(fpath, &tst) != 0 || !S_ISREG(tst.st_mode)) continue;
				bool recent = (now_s - tst.st_mtime) < 120;
				const char *kind = "command";
				bool is_timer_file = false;
				if (strstr(ent->d_name, "timer") != NULL) {
					kind = "timer";
					is_timer_file = true;
				} else if (strstr(ent->d_name, "cron") != NULL) {
					kind = "cron";
					is_timer_file = true;
				}
				if (recent) {
					task_running++;
					if (is_timer_file) file_timers_running++;
					else running_non_timer_bg++;
				}
				int rem_sec = recent ? (int)(120 - (now_s - tst.st_mtime)) : 0;
				if (rem_sec < 0) rem_sec = 0;
				const char *lbl_src = (is_timer_file && recent && cron_label[0] != '\0') ? cron_label : ent->d_name;
				char etid[128], elbl[160];
				json_escape_into(ent->d_name, etid, sizeof(etid));
				json_escape_into(lbl_src, elbl, sizeof(elbl));
				clamp_snprintf_pos(&bg_pos, bg_items_cap, snprintf(
					bg_items_buf + bg_pos, bg_items_cap - bg_pos,
					"%s{\"id\":\"%s\",\"title\":\"%s\",\"label\":\"%s\",\"kind\":\"%s\","
					"\"remaining_sec\":%d,\"running\":%s,\"status\":\"%s\"}",
					task_total ? "," : "", etid, elbl, elbl, kind,
					rem_sec, recent ? "true" : "false", recent ? "running" : "completed"
				));
				task_total++;
			}
			closedir(td);
		}
	}
	uint32_t running_timers = (transcript_timers > file_timers_running) ? transcript_timers : file_timers_running;
	if (transcript_timers > file_timers_running && bg_pos + 320u < bg_items_cap) {
		const char *lbl_src = cron_label[0] != '\0' ? cron_label : "cron";
		const char *tkind = (strncmp(lbl_src, "cron", 4u) == 0) ? "cron" : "timer";
		char elbl[160];
		json_escape_into(lbl_src, elbl, sizeof(elbl));
		clamp_snprintf_pos(&bg_pos, bg_items_cap, snprintf(
			bg_items_buf + bg_pos, bg_items_cap - bg_pos,
			"%s{\"id\":\"transcript-%s-1\",\"title\":\"%s\",\"label\":\"%s\",\"kind\":\"%s\","
			"\"remaining_sec\":0,\"running\":true,\"status\":\"running\"}",
			task_total ? "," : "", tkind, elbl, elbl, tkind
		));
		task_total++;
		task_running += (transcript_timers - file_timers_running);
	}
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"%s],\"total\":%u,\"running\":%u},"
		"\"background_tasks_count\":%u,\"running_timers_count\":%u,\"background_tasks\":[%s],",
		bg_items_buf, task_total, task_running, task_total, running_timers, bg_items_buf
	));

	/* Goals (in-memory /goal registry + full transcript.jsonl /goal scan) */
	uint32_t total_goals = 0u;
	uint32_t active_goals = 0u;
	static _Thread_local char goals_arr[8192];
	size_t g_arr_len = render_overview_goals_array(goals_arr, sizeof(goals_arr), &total_goals, &active_goals);
	if (conv_id[0]) {
		scan_transcript_goals(conv_id, goals_arr, sizeof(goals_arr), &g_arr_len, &total_goals, &active_goals);
	}
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"\"goals_count\":%u,\"active_goals_count\":%u,\"goals\":[%s],",
		total_goals, active_goals, goals_arr
	));

	/* Artifacts */
	static _Thread_local char art_buf[8192];
	size_t art_len = render_conv_artifacts_json(conv_id, art_buf, sizeof(art_buf));
	uint32_t art_count = 0u;
	if (art_len > 2u) {
		const char *ap = art_buf;
		while ((ap = strstr(ap, "\"path\":\"")) != NULL) {
			art_count++;
			ap += 8;
		}
	}
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"\"artifacts_count\":%u,\"artifacts\":%s,",
		art_count, (art_len >= 2u) ? art_buf : "[]"
	));

	/* Overview open preference (defaults true on active conversations, reads antigravity_state.pbtxt if present) */
	bool overview_open = (conv_id[0] != '\0');
	if (overview_open) {
		FILE *sf = fopen("/home/dev/.gemini/antigravity/antigravity_state.pbtxt", "rb");
		if (sf) {
			static _Thread_local char sbuf[16384];
			size_t sr = fread(sbuf, 1u, sizeof(sbuf) - 1u, sf);
			fclose(sf);
			sbuf[sr] = '\0';
			if (strstr(sbuf, "overview_panel_open: false") != NULL ||
			    strstr(sbuf, "overview_open: false") != NULL) {
				overview_open = false;
			}
		}
	}

	/* Niche status summary string */
	char niche_sum[256];
	format_niche_status_summary(sub_running, sub_waiting, active_goals, running_non_timer_bg, running_timers, niche_sum, sizeof(niche_sum));
	char eniche[320];
	json_escape_into(niche_sum, eniche, sizeof(eniche));
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"\"overview_open\":%s,\"status_summary\":\"%s\"}",
		overview_open ? "true" : "false", eniche
	));
	free(bg_items_buf);
	return pos;
}

static size_t render_subagents_json(char *out, size_t cap) {
	char efocus[384];
	json_escape_into(g_orch_focus, efocus, sizeof(efocus));
	size_t pos = (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"focus\":\"%s\",\"steps\":%s,\"definitions\":[",
		efocus, g_orch_steps_json[0] ? g_orch_steps_json : "[]"
	);
	for (size_t i = 0u; i < g_subagent_def_len && pos + 512u < cap; i++) {
		char ename[96], edesc[256], emod[96];
		json_escape_into(g_subagent_defs[i].name, ename, sizeof(ename));
		json_escape_into(g_subagent_defs[i].description, edesc, sizeof(edesc));
		json_escape_into(g_subagent_defs[i].model, emod, sizeof(emod));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"name\":\"%s\",\"description\":\"%s\",\"model\":\"%s\"}",
			i ? "," : "", ename, edesc, emod
		));
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"subagents\":["));
	}
	uint32_t running = 0u;
	for (size_t i = 0u; i < g_subagent_len && pos + 768u < cap; i++) {
		const csg_subagent_inst_t *s = &g_subagents[i];
		if (strcmp(s->status, "running") == 0) running++;
		char ename[96], emod[96], eprompt[384], elast[384];
		json_escape_into(s->name, ename, sizeof(ename));
		json_escape_into(s->model, emod, sizeof(emod));
		json_escape_into(s->prompt, eprompt, sizeof(eprompt));
		json_escape_into(s->last_message, elast, sizeof(elast));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"status\":\"%s\",\"model\":\"%s\","
			"\"prompt\":\"%s\",\"last_message\":\"%s\",\"message_count\":%u,"
			"\"created_ms\":%llu,\"updated_ms\":%llu}",
			i ? "," : "", s->id, ename, s->status, emod, eprompt, elast,
			s->message_count, (unsigned long long)s->created_ms, (unsigned long long)s->updated_ms
		));
	}
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		"],\"count\":%zu,\"running\":%u,\"board_seq\":%u}",
		g_subagent_len, running, g_board_seq
	));
	return pos;
}

static bool safe_read_path_allowed(const char *p) {
	if (!p || p[0] != '/') return false;
	if (strstr(p, "..") != NULL) return false;
	return strncmp(p, "/home/dev/src/", 14) == 0 || strncmp(p, "/tmp/", 5) == 0;
}

/* Bounded static zero-alloc Goals (/goal) and Schedules (/schedule) registries */
#define CSG_GOALS_MAX     32u
#define CSG_SCHEDULES_MAX 32u

typedef struct {
	bool     active;
	char     id[25];
	char     title[160];
	char     status[16]; /* "active", "paused", "completed", "failed", "canceled" */
	char     focus[256];
	char     steps_json[1536];
	uint32_t iteration;
	uint32_t max_iterations;
	uint64_t updated_at;
} csg_goal_t;

typedef struct {
	bool     active;
	char     id[25];
	char     cron[64];
	int      duration_seconds;
	char     prompt[256];
	bool     is_daemon;
	char     status[16]; /* "active", "canceled" */
	uint64_t created_at;
} csg_schedule_t;

static csg_goal_t     g_goals[CSG_GOALS_MAX];
static size_t         g_goals_len = 0u;
static csg_schedule_t g_schedules[CSG_SCHEDULES_MAX];
static size_t         g_schedules_len = 0u;

static void extract_json_array_str(const char *src, const char *key1, const char *key2, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!src) return;
	const char *p = key1 ? strstr(src, key1) : NULL;
	if (!p && key2) p = strstr(src, key2);
	if (!p) return;
	const char *lb = strchr(p, '[');
	if (!lb) return;
	int depth = 0;
	const char *q = lb;
	while (*q) {
		if (*q == '[') depth++;
		else if (*q == ']') {
			depth--;
			if (depth == 0) {
				size_t len = (size_t)(q - lb + 1);
				if (len >= cap) len = cap - 1u;
				memcpy(out, lb, len);
				out[len] = '\0';
				return;
			}
		}
		q++;
	}
}

static csg_goal_t *find_goal_by_id(const char *id) {
	if (!id || id[0] == '\0') return NULL;
	for (size_t i = 0u; i < g_goals_len; i++) {
		if (g_goals[i].active && strcmp(g_goals[i].id, id) == 0) {
			return &g_goals[i];
		}
	}
	return NULL;
}

static csg_goal_t *find_active_goal(void) {
	for (size_t i = g_goals_len; i > 0u; i--) {
		if (g_goals[i - 1u].active && strcmp(g_goals[i - 1u].status, "active") == 0) {
			return &g_goals[i - 1u];
		}
	}
	return NULL;
}

static size_t render_single_goal_json(const csg_goal_t *g, char *out, size_t cap) {
	char etitle[256], efocus[384];
	json_escape_into(g->title, etitle, sizeof(etitle));
	json_escape_into(g->focus, efocus, sizeof(efocus));
	return (size_t)snprintf(
		out, cap,
		"{\"id\":\"%s\",\"title\":\"%s\",\"status\":\"%s\",\"focus\":\"%s\","
		"\"steps\":%s,\"iteration\":%u,\"max_iterations\":%u,\"updated_at\":%llu}",
		g->id, etitle, g->status, efocus,
		g->steps_json[0] == '[' ? g->steps_json : "[]",
		g->iteration, g->max_iterations, (unsigned long long)g->updated_at
	);
}

static bool is_bare_goal_command(const char *s) {
	if (!s) return false;
	while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
	if (strncmp(s, "/goal", 5) != 0) return false;
	s += 5;
	while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
	return *s == '\0';
}

static size_t cancel_goal_idempotent_json(const char *gid, uint64_t now_ms, char *out, size_t cap) {
	csg_goal_t *g = (gid && gid[0] != '\0') ? find_goal_by_id(gid) : find_active_goal();
	if (!g) {
		return (size_t)snprintf(out, cap, "{\"ok\":true,\"cleared\":false,\"message\":\"No active goal\"}");
	}
	snprintf(g->status, sizeof(g->status), "cancelled");
	g->active = false;
	g->updated_at = now_ms;
	char gbuf[4096];
	render_single_goal_json(g, gbuf, sizeof(gbuf));
	return (size_t)snprintf(
		out, cap,
		"{\"ok\":true,\"cleared\":true,\"id\":\"%s\",\"status\":\"cancelled\",\"goal\":%s}",
		g->id, gbuf
	);
}

static size_t render_overview_json(const char *conv_id_in, char *out, size_t cap) {
	return render_overview_json_ext(conv_id_in, NULL, out, cap);
}

static size_t render_overview_goals_array(
	char *out,
	size_t cap,
	uint32_t *out_total_count,
	uint32_t *out_active_count
) {
	if (out_total_count) *out_total_count = 0u;
	if (out_active_count) *out_active_count = 0u;
	if (!out || cap == 0u) return 0u;
	out[0] = '\0';
	size_t gpos = 0u;
	uint32_t tot = 0u;
	uint32_t act = 0u;
	for (size_t i = 0u; i < g_goals_len && gpos + 384u < cap; i++) {
		bool is_act = g_goals[i].active && strcmp(g_goals[i].status, "active") == 0;
		tot++;
		if (is_act) act++;
		char egid[64], egtxt[256];
		json_escape_into(g_goals[i].id, egid, sizeof(egid));
		json_escape_into(g_goals[i].title, egtxt, sizeof(egtxt));
		clamp_snprintf_pos(&gpos, cap, snprintf(
			out + gpos, cap - gpos,
			"%s{\"id\":\"%s\",\"text\":\"%s\",\"goal\":\"%s\",\"active\":%s,\"done\":%s}",
			i ? "," : "", egid, egtxt, egtxt,
			is_act ? "true" : "false", is_act ? "false" : "true"
		));
	}
	if (out_total_count) *out_total_count = tot;
	if (out_active_count) *out_active_count = act;
	return gpos;
}

static size_t render_goals_json(char *out, size_t cap) {
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"goals\":[");
	uint32_t count = 0u;
	for (size_t i = 0u; i < g_goals_len && pos + 2048u < cap; i++) {
		if (!g_goals[i].active) continue;
		if (count > 0u) out[pos++] = ',';
		pos += render_single_goal_json(&g_goals[i], out + pos, cap - pos);
		count++;
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

#define CSG_CACHE_TTL_MS 3000ULL

static struct {
	uint64_t ts_ms;
	size_t len;
	char buf[32768];
} g_cache_pinned;

static struct {
	uint64_t ts_ms;
	size_t len;
	int limit;
	char buf[131072];
} g_cache_conversations;

static struct {
	uint64_t ts_ms;
	size_t len;
	char buf[32768];
} g_cache_projects;

static struct {
	uint64_t ts_ms;
	size_t len;
	char buf[32768];
} g_cache_models;

#define CSG_CONV_CACHE_SLOTS 8u
#define CSG_CONV_CACHE_TTL_MS 30000ULL

typedef struct {
	uint64_t ts_ms;
	size_t len;
	char conv_id[80];
	char buf[32768];
} csg_ov_cache_slot_t;

typedef struct {
	uint64_t ts_ms;
	size_t len;
	char conv_id[80];
	char buf[65536];
} csg_diff_cache_slot_t;

static csg_ov_cache_slot_t   g_cache_overview[CSG_CONV_CACHE_SLOTS];
static size_t                g_cache_overview_next = 0u;
static csg_diff_cache_slot_t g_cache_diff[CSG_CONV_CACHE_SLOTS];
static size_t                g_cache_diff_next = 0u;

static struct {
	uint64_t ts_ms;
	size_t len;
	char conv_id[80];
	char buf[16384];
} g_cache_branches;

static void swr_snap_mark_stale(bool pinned_mutated);

static void invalidate_read_caches(void) {
	g_cache_pinned.ts_ms = 0u;
	g_cache_conversations.ts_ms = 0u;
	g_cache_projects.ts_ms = 0u;
	g_cache_models.ts_ms = 0u;
	for (size_t i = 0u; i < CSG_CONV_CACHE_SLOTS; i++) {
		g_cache_overview[i].ts_ms = 0u;
		g_cache_diff[i].ts_ms = 0u;
	}
	g_cache_branches.ts_ms = 0u;
	swr_snap_mark_stale(false);
}

static size_t get_cached_branches_json(const char *conv_id, const char **out_ptr) {
	const char *cid = (conv_id && conv_id[0]) ? conv_id : "";
	uint64_t now = now_epoch_ms();
	if (g_cache_branches.ts_ms == 0u || strcmp(g_cache_branches.conv_id, cid) != 0 ||
	    now < g_cache_branches.ts_ms ||
	    (now - g_cache_branches.ts_ms) >= CSG_CACHE_TTL_MS) {
		g_cache_branches.len = render_git_branches_json(cid, g_cache_branches.buf, sizeof(g_cache_branches.buf));
		snprintf(g_cache_branches.conv_id, sizeof(g_cache_branches.conv_id), "%.79s", cid);
		g_cache_branches.ts_ms = now;
	}
	if (out_ptr) *out_ptr = g_cache_branches.buf;
	return g_cache_branches.len;
}

static size_t get_cached_pinned_json(const char **out_ptr) {
	uint64_t now = now_epoch_ms();
	if (g_cache_pinned.ts_ms == 0u || now < g_cache_pinned.ts_ms ||
	    (now - g_cache_pinned.ts_ms) >= 10000ULL) {
		g_cache_pinned.len = render_pinned_json(g_cache_pinned.buf, sizeof(g_cache_pinned.buf));
		g_cache_pinned.ts_ms = now;
	}
	if (out_ptr) *out_ptr = g_cache_pinned.buf;
	return g_cache_pinned.len;
}

static size_t get_cached_conversations_json(int req_limit, const char **out_ptr) {
	if (req_limit <= 0) req_limit = 60;
	if (req_limit > 200) req_limit = 200;
	uint64_t now = now_epoch_ms();
	if (g_cache_conversations.ts_ms == 0u || g_cache_conversations.limit != req_limit ||
	    now < g_cache_conversations.ts_ms ||
	    (now - g_cache_conversations.ts_ms) >= 10000ULL) {
		g_cache_conversations.len = render_conversations_json(
			g_cache_conversations.buf, sizeof(g_cache_conversations.buf), req_limit);
		g_cache_conversations.limit = req_limit;
		g_cache_conversations.ts_ms = now;
	}
	if (out_ptr) *out_ptr = g_cache_conversations.buf;
	return g_cache_conversations.len;
}

static size_t get_cached_projects_json(const char **out_ptr) {
	uint64_t now = now_epoch_ms();
	if (g_cache_projects.ts_ms == 0u || now < g_cache_projects.ts_ms ||
	    (now - g_cache_projects.ts_ms) >= 30000ULL) {
		g_cache_projects.len = render_projects_json(g_cache_projects.buf, sizeof(g_cache_projects.buf));
		g_cache_projects.ts_ms = now;
	}
	if (out_ptr) *out_ptr = g_cache_projects.buf;
	return g_cache_projects.len;
}

static size_t get_cached_models_json(const char **out_ptr) {
	uint64_t now = now_epoch_ms();
	if (g_cache_models.ts_ms == 0u || now < g_cache_models.ts_ms ||
	    (now - g_cache_models.ts_ms) >= 30000ULL) {
		g_cache_models.len = render_models_json(g_cache_models.buf, sizeof(g_cache_models.buf));
		g_cache_models.ts_ms = now;
	}
	if (out_ptr) *out_ptr = g_cache_models.buf;
	return g_cache_models.len;
}

static size_t get_cached_overview_json(const char *conv_id, const char **out_ptr) {
	const char *cid = (conv_id && conv_id[0]) ? conv_id : "";
	uint64_t now = now_epoch_ms();
	csg_ov_cache_slot_t *slot = NULL;
	for (size_t i = 0u; i < CSG_CONV_CACHE_SLOTS; i++) {
		if (g_cache_overview[i].ts_ms != 0u && strcmp(g_cache_overview[i].conv_id, cid) == 0) {
			slot = &g_cache_overview[i];
			break;
		}
	}
	if (!slot) {
		slot = &g_cache_overview[g_cache_overview_next];
		g_cache_overview_next = (g_cache_overview_next + 1u) % CSG_CONV_CACHE_SLOTS;
	}
	if (slot->ts_ms == 0u || strcmp(slot->conv_id, cid) != 0 ||
	    now < slot->ts_ms || (now - slot->ts_ms) >= CSG_CONV_CACHE_TTL_MS) {
		slot->len = render_overview_json(cid, slot->buf, sizeof(slot->buf));
		snprintf(slot->conv_id, sizeof(slot->conv_id), "%.79s", cid);
		slot->ts_ms = now;
	}
	if (out_ptr) *out_ptr = slot->buf;
	return slot->len;
}

static size_t get_cached_diff_json(const char *conv_id, const char **out_ptr) {
	const char *cid = (conv_id && conv_id[0]) ? conv_id : "";
	uint64_t now = now_epoch_ms();
	csg_diff_cache_slot_t *slot = NULL;
	for (size_t i = 0u; i < CSG_CONV_CACHE_SLOTS; i++) {
		if (g_cache_diff[i].ts_ms != 0u && strcmp(g_cache_diff[i].conv_id, cid) == 0) {
			slot = &g_cache_diff[i];
			break;
		}
	}
	if (!slot) {
		slot = &g_cache_diff[g_cache_diff_next];
		g_cache_diff_next = (g_cache_diff_next + 1u) % CSG_CONV_CACHE_SLOTS;
	}
	if (slot->ts_ms == 0u || strcmp(slot->conv_id, cid) != 0 ||
	    now < slot->ts_ms || (now - slot->ts_ms) >= CSG_CONV_CACHE_TTL_MS) {
		slot->len = render_diff_json(cid, "", slot->buf, sizeof(slot->buf));
		snprintf(slot->conv_id, sizeof(slot->conv_id), "%.79s", cid);
		slot->ts_ms = now;
	}
	if (out_ptr) *out_ptr = slot->buf;
	return slot->len;
}

/* =========================================================================
 * Lock-free SWR Snapshot Cache + Background Refresher Thread
 *
 * Serves /api/remote/info, /api/projects, /api/pinned, /api/conversations,
 * /api/models, /api/overview, and /api/thread/snapshot without ever
 * acquiring g_daemon_mu.
 * ========================================================================= */

#define CSG_SWR_CONV_SLOTS  3u
#define CSG_SWR_OV_SLOTS    8u
#define CSG_SWR_SNAP_SLOTS  32u
#define CSG_SWR_SNAP_TTL_MS 30000ULL
#define CSG_SWR_PREWARM_MAX 16u
#define CSG_SNAP_OUT_CAP    1572864u

typedef struct {
	bool valid;
	bool dirty;
	bool mutated;
	bool refreshing;
	uint64_t mono_ms;
	size_t len;
	char buf[32768];
} csg_swr_buf32_t;

typedef struct {
	bool valid;
	bool dirty;
	bool refreshing;
	int limit;
	uint64_t mono_ms;
	size_t len;
	char buf[131072];
} csg_swr_conv_slot_t;

typedef struct {
	bool valid;
	bool dirty;
	bool refreshing;
	uint64_t mono_ms;
	size_t len;
	char conv_id[80];
	char buf[32768];
} csg_swr_ov_slot_t;

typedef struct {
	bool valid;
	uint64_t mono_ms;
	size_t len;
	char conv_id[80];
	char buf[65536];
} csg_swr_diff_slot_t;

typedef struct {
	bool valid;
	bool dirty;
	bool refreshing;
	int limit;
	int64_t f_mtime;
	int64_t f_size;
	uint64_t mono_ms;
	uint64_t last_used_ms;
	size_t len;
	char conv_id[80];
	char *buf;
} csg_swr_snap_slot_t;

static pthread_mutex_t g_swr_snap_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t  g_swr_snap_cv = PTHREAD_COND_INITIALIZER;
static bool g_swr_snap_started = false;
static bool g_swr_snap_stop = false;
static bool g_swr_prewarm_queued = false;
static pthread_t g_swr_snap_tid;

static csg_swr_buf32_t     g_swr_projects;
static csg_swr_buf32_t     g_swr_pinned;
static csg_swr_buf32_t     g_swr_models;
static char                g_swr_active_cid[80] = "";
static csg_swr_conv_slot_t g_swr_convs[CSG_SWR_CONV_SLOTS];
static size_t              g_swr_convs_next = 0u;
static csg_swr_ov_slot_t   g_swr_ov[CSG_SWR_OV_SLOTS];
static size_t              g_swr_ov_next = 0u;
static csg_swr_diff_slot_t g_swr_diff[CSG_SWR_OV_SLOTS];
static size_t              g_swr_diff_next = 0u;
static csg_swr_snap_slot_t g_swr_snap[CSG_SWR_SNAP_SLOTS];

static size_t render_thread_snapshot_json(
	const char *conv_id,
	int limit,
	char *snap_out,
	size_t cap,
	int64_t *out_mtime,
	int64_t *out_size
);

static bool extract_json_value_slice(
	const char *json,
	const char *key,
	const char **out_start,
	size_t *out_len
);

static bool swr_snap_payload_is_ok(const char *buf, size_t len) {
	if (!buf || len < 12u) return false;
	if (strncmp(buf, "{\"ok\":true,", 11u) != 0) return false;
	if (buf[len - 1u] != '}') return false;
	return strstr(buf, "\"turns\":[") != NULL;
}

static bool swr_snap_payload_has_turns(const char *buf) {
	if (!buf) return false;
	int tc = 0;
	if (extract_json_int(buf, "turn_count", &tc) && tc > 0) return true;
	const char *tp = strstr(buf, "\"turns\":[");
	return (tp != NULL && tp[9] != ']');
}

static bool swr_snap_should_replace(
	const csg_swr_snap_slot_t *slot,
	const char *new_buf,
	size_t new_len
) {
	if (!swr_snap_payload_is_ok(new_buf, new_len)) return false;
	if (slot && slot->valid && slot->buf && slot->len > 2u) {
		if (swr_snap_payload_has_turns(slot->buf) && !swr_snap_payload_has_turns(new_buf)) {
			return false;
		}
	}
	return true;
}

static void swr_queue_prewarm_one_locked(const char *cid) {
	if (!cid || !is_safe_conv_id(cid)) return;
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		if ((g_swr_snap[i].valid || g_swr_snap[i].dirty || g_swr_snap[i].refreshing) &&
		    g_swr_snap[i].limit == 120 &&
		    strcmp(g_swr_snap[i].conv_id, cid) == 0) {
			return;
		}
	}
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		if (!g_swr_snap[i].valid && !g_swr_snap[i].dirty && !g_swr_snap[i].refreshing &&
		    g_swr_snap[i].buf == NULL) {
			snprintf(g_swr_snap[i].conv_id, sizeof(g_swr_snap[i].conv_id), "%.79s", cid);
			g_swr_snap[i].limit = 120;
			g_swr_snap[i].dirty = true;
			return;
		}
	}
}

static size_t swr_queue_prewarm_snapshots_locked(const char *pinned_json) {
	char ids[CSG_SWR_PREWARM_MAX][80];
	size_t count = 0u;

	static const char *const k_priority_cids[] = {
		"cc2d7e88-3b3b-467b-84ff-d5587c44944c",
		"c83b9aa3-e36d-495d-989c-24b829f94229",
		"01a8cacf-b620-46f7-81e6-911a9275fb20",
		"d02e8dfa-ffb7-4737-905a-0b3ab7206e65",
		"dc2450f4-e15f-4a03-9f9d-4e0f78ef3558",
	};
	for (size_t k = 0u; k < (sizeof(k_priority_cids) / sizeof(k_priority_cids[0])) && count < CSG_SWR_PREWARM_MAX; k++) {
		snprintf(ids[count], sizeof(ids[count]), "%.79s", k_priority_cids[k]);
		count++;
	}

	if (pinned_json && pinned_json[0] != '\0') {
		const char *pslice = NULL;
		size_t plen = 0u;
		if (extract_json_value_slice(pinned_json, "pinned", &pslice, &plen) && pslice && plen > 2u) {
			const char *p = pslice;
			const char *end = pslice + plen;
			while (p < end && count < CSG_SWR_PREWARM_MAX) {
				const char *hit = strstr(p, "\"id\":\"");
				if (!hit || hit >= end) break;
				const char *vs = hit + 6;
				const char *ve = vs;
				while (ve < end && *ve != '"' && *ve != '\0') ve++;
				if (ve >= end || *ve != '"') break;
				size_t id_len = (size_t)(ve - vs);
				if (id_len > 0u && id_len < sizeof(ids[0])) {
					char cand[80];
					memcpy(cand, vs, id_len);
					cand[id_len] = '\0';
					if (is_safe_conv_id(cand)) {
						bool dup = false;
						for (size_t j = 0u; j < count; j++) {
							if (strcmp(ids[j], cand) == 0) {
								dup = true;
								break;
							}
						}
						if (!dup) {
							snprintf(ids[count], sizeof(ids[count]), "%.79s", cand);
							count++;
						}
					}
				}
				p = ve + 1;
			}
		}
	}

	for (size_t i = 0u; i < count; i++) {
		swr_queue_prewarm_one_locked(ids[i]);
	}
	return count;
}

static void swr_snap_mark_stale(bool pinned_mutated) {
	pthread_mutex_lock(&g_swr_snap_mu);
	g_swr_pinned.dirty = true;
	if (pinned_mutated) g_swr_pinned.mutated = true;
	for (size_t i = 0u; i < CSG_SWR_CONV_SLOTS; i++) {
		if (g_swr_convs[i].valid) g_swr_convs[i].dirty = true;
	}
	if (pinned_mutated) {
		for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
			if (g_swr_ov[i].valid) g_swr_ov[i].dirty = true;
		}
	}
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		if (g_swr_snap[i].valid) g_swr_snap[i].dirty = true;
	}
	if (g_swr_snap_started && !g_swr_snap_stop) {
		pthread_cond_signal(&g_swr_snap_cv);
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
}

static void swr_update_active_cid_from_pinned_locked(const char *pinned_json) {
	if (!pinned_json || pinned_json[0] == '\0') return;
	char cid[80] = "";
	if (extract_json_str(pinned_json, "active_conversation_id", cid, sizeof(cid)) && cid[0] != '\0') {
		snprintf(g_swr_active_cid, sizeof(g_swr_active_cid), "%.79s", cid);
	}
}

static size_t swr_render_diff_for_overview(const char *conv_id, char *out, size_t cap) {
	const char *cid = (conv_id && conv_id[0]) ? conv_id : "";
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
		if (g_swr_diff[i].valid && strcmp(g_swr_diff[i].conv_id, cid) == 0 &&
		    now_ms >= g_swr_diff[i].mono_ms && (now_ms - g_swr_diff[i].mono_ms) < CSG_CONV_CACHE_TTL_MS) {
			size_t cp = g_swr_diff[i].len < (cap - 1u) ? g_swr_diff[i].len : (cap - 1u);
			memcpy(out, g_swr_diff[i].buf, cp);
			out[cp] = '\0';
			pthread_mutex_unlock(&g_swr_snap_mu);
			return cp;
		}
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	size_t n = render_diff_json(cid, "", out, cap);
	uint64_t fetched_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	csg_swr_diff_slot_t *slot = NULL;
	for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
		if (g_swr_diff[i].valid && strcmp(g_swr_diff[i].conv_id, cid) == 0) {
			slot = &g_swr_diff[i];
			break;
		}
	}
	if (!slot) {
		slot = &g_swr_diff[g_swr_diff_next];
		g_swr_diff_next = (g_swr_diff_next + 1u) % CSG_SWR_OV_SLOTS;
	}
	size_t cp = n < (sizeof(slot->buf) - 1u) ? n : (sizeof(slot->buf) - 1u);
	memcpy(slot->buf, out, cp);
	slot->buf[cp] = '\0';
	slot->len = cp;
	snprintf(slot->conv_id, sizeof(slot->conv_id), "%.79s", cid);
	slot->mono_ms = fetched_ms;
	slot->valid = true;
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static void *swr_snap_refresh_worker(void *arg) {
	(void)arg;
	static _Thread_local char scratch32[32768];
	const size_t scratch128_cap = 131072u;
	char *scratch128 = (char *)malloc(scratch128_cap);
	if (!scratch128) return NULL;
	static _Thread_local char scratch_diff[65536];

	for (;;) {
		int job_kind = 0; /* 1=projects, 2=pinned, 3=models, 4=convs, 5=overview */
		size_t job_idx = 0u;
		int job_limit = 60;
		char job_cid[80] = "";

		pthread_mutex_lock(&g_swr_snap_mu);
		for (;;) {
			if (g_swr_snap_stop) {
				pthread_mutex_unlock(&g_swr_snap_mu);
				free(scratch128);
				return NULL;
			}
			if (g_swr_projects.dirty && !g_swr_projects.refreshing) {
				g_swr_projects.dirty = false;
				g_swr_projects.refreshing = true;
				job_kind = 1;
				break;
			}
			if (g_swr_pinned.dirty && !g_swr_pinned.refreshing) {
				g_swr_pinned.dirty = false;
				g_swr_pinned.refreshing = true;
				job_kind = 2;
				break;
			}
			if (g_swr_models.dirty && !g_swr_models.refreshing) {
				g_swr_models.dirty = false;
				g_swr_models.refreshing = true;
				job_kind = 3;
				break;
			}
			for (size_t i = 0u; i < CSG_SWR_CONV_SLOTS; i++) {
				if (g_swr_convs[i].dirty && !g_swr_convs[i].refreshing && g_swr_convs[i].limit > 0) {
					g_swr_convs[i].dirty = false;
					g_swr_convs[i].refreshing = true;
					job_kind = 4;
					job_idx = i;
					job_limit = g_swr_convs[i].limit;
					break;
				}
			}
			if (job_kind != 0) break;
			for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
				if (g_swr_ov[i].dirty && !g_swr_ov[i].refreshing) {
					g_swr_ov[i].dirty = false;
					g_swr_ov[i].refreshing = true;
					job_kind = 5;
					job_idx = i;
					snprintf(job_cid, sizeof(job_cid), "%.79s", g_swr_ov[i].conv_id);
					break;
				}
			}
			if (job_kind != 0) break;
			for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
				if (g_swr_snap[i].dirty && !g_swr_snap[i].refreshing &&
				    g_swr_snap[i].conv_id[0] != '\0' && g_swr_snap[i].limit > 0) {
					g_swr_snap[i].dirty = false;
					g_swr_snap[i].refreshing = true;
					job_kind = 6;
					job_idx = i;
					job_limit = g_swr_snap[i].limit;
					snprintf(job_cid, sizeof(job_cid), "%.79s", g_swr_snap[i].conv_id);
					break;
				}
			}
			if (job_kind != 0) break;
			pthread_cond_wait(&g_swr_snap_cv, &g_swr_snap_mu);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);

		if (job_kind == 1) {
			size_t n = render_projects_json(scratch32, sizeof(scratch32));
			uint64_t ts = now_mono_ms();
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && n > 0u) {
				size_t cp = n < (sizeof(g_swr_projects.buf) - 1u) ? n : (sizeof(g_swr_projects.buf) - 1u);
				memcpy(g_swr_projects.buf, scratch32, cp);
				g_swr_projects.buf[cp] = '\0';
				g_swr_projects.len = cp;
				g_swr_projects.mono_ms = ts;
				g_swr_projects.valid = true;
			}
			g_swr_projects.refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
		} else if (job_kind == 2) {
			size_t n = render_pinned_json(scratch32, sizeof(scratch32));
			uint64_t ts = now_mono_ms();
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && n > 0u) {
				size_t cp = n < (sizeof(g_swr_pinned.buf) - 1u) ? n : (sizeof(g_swr_pinned.buf) - 1u);
				memcpy(g_swr_pinned.buf, scratch32, cp);
				g_swr_pinned.buf[cp] = '\0';
				g_swr_pinned.len = cp;
				g_swr_pinned.mono_ms = ts;
				g_swr_pinned.valid = true;
				swr_update_active_cid_from_pinned_locked(g_swr_pinned.buf);
				if (!g_swr_prewarm_queued) {
					g_swr_prewarm_queued = true;
					(void)swr_queue_prewarm_snapshots_locked(g_swr_pinned.buf);
				}
			}
			g_swr_pinned.refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
		} else if (job_kind == 3) {
			size_t n = render_models_json(scratch32, sizeof(scratch32));
			uint64_t ts = now_mono_ms();
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && n > 0u) {
				size_t cp = n < (sizeof(g_swr_models.buf) - 1u) ? n : (sizeof(g_swr_models.buf) - 1u);
				memcpy(g_swr_models.buf, scratch32, cp);
				g_swr_models.buf[cp] = '\0';
				g_swr_models.len = cp;
				g_swr_models.mono_ms = ts;
				g_swr_models.valid = true;
			}
			g_swr_models.refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
		} else if (job_kind == 4) {
			size_t n = render_conversations_json(scratch128, scratch128_cap, job_limit);
			uint64_t ts = now_mono_ms();
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && n > 0u && job_idx < CSG_SWR_CONV_SLOTS && g_swr_convs[job_idx].limit == job_limit) {
				size_t cp = n < (sizeof(g_swr_convs[job_idx].buf) - 1u) ? n : (sizeof(g_swr_convs[job_idx].buf) - 1u);
				memcpy(g_swr_convs[job_idx].buf, scratch128, cp);
				g_swr_convs[job_idx].buf[cp] = '\0';
				g_swr_convs[job_idx].len = cp;
				g_swr_convs[job_idx].mono_ms = ts;
				g_swr_convs[job_idx].valid = true;
			}
			if (job_idx < CSG_SWR_CONV_SLOTS) g_swr_convs[job_idx].refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
		} else if (job_kind == 5) {
			scratch_diff[0] = '\0';
			(void)swr_render_diff_for_overview(job_cid, scratch_diff, sizeof(scratch_diff));
			size_t n = render_overview_json_ext(job_cid, scratch_diff, scratch32, sizeof(scratch32));
			uint64_t ts = now_mono_ms();
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && n > 0u && job_idx < CSG_SWR_OV_SLOTS &&
			    strcmp(g_swr_ov[job_idx].conv_id, job_cid) == 0) {
				size_t cp = n < (sizeof(g_swr_ov[job_idx].buf) - 1u) ? n : (sizeof(g_swr_ov[job_idx].buf) - 1u);
				memcpy(g_swr_ov[job_idx].buf, scratch32, cp);
				g_swr_ov[job_idx].buf[cp] = '\0';
				g_swr_ov[job_idx].len = cp;
				g_swr_ov[job_idx].mono_ms = ts;
				g_swr_ov[job_idx].valid = true;
			}
			if (job_idx < CSG_SWR_OV_SLOTS) g_swr_ov[job_idx].refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
		} else if (job_kind == 6) {
			char *snap_tmp = (char *)malloc(CSG_SNAP_OUT_CAP);
			size_t n = 0u;
			int64_t r_mtime = 0, r_size = 0;
			if (snap_tmp) {
				n = render_thread_snapshot_json(
					job_cid, job_limit, snap_tmp, CSG_SNAP_OUT_CAP, &r_mtime, &r_size);
			}
			char *cached = NULL;
			if (snap_tmp && swr_snap_payload_is_ok(snap_tmp, n)) {
				cached = (char *)malloc(n + 1u);
				if (cached) {
					memcpy(cached, snap_tmp, n);
					cached[n] = '\0';
				}
			}
			free(snap_tmp);
			uint64_t ts = now_mono_ms();
			char *old_buf = NULL;
			pthread_mutex_lock(&g_swr_snap_mu);
			if (!g_swr_snap_stop && cached && job_idx < CSG_SWR_SNAP_SLOTS &&
			    g_swr_snap[job_idx].limit == job_limit &&
			    strcmp(g_swr_snap[job_idx].conv_id, job_cid) == 0 &&
			    swr_snap_should_replace(&g_swr_snap[job_idx], cached, n)) {
				old_buf = g_swr_snap[job_idx].buf;
				g_swr_snap[job_idx].buf = cached;
				cached = NULL;
				g_swr_snap[job_idx].len = n;
				g_swr_snap[job_idx].f_mtime = r_mtime;
				g_swr_snap[job_idx].f_size = r_size;
				g_swr_snap[job_idx].mono_ms = ts;
				if (g_swr_snap[job_idx].last_used_ms == 0ULL) {
					g_swr_snap[job_idx].last_used_ms = ts;
				}
				g_swr_snap[job_idx].valid = true;
			}
			if (job_idx < CSG_SWR_SNAP_SLOTS) g_swr_snap[job_idx].refreshing = false;
			pthread_mutex_unlock(&g_swr_snap_mu);
			free(old_buf);
			free(cached);
		}
	}
	return NULL;
}

static void swr_snap_start(void) {
	pthread_mutex_lock(&g_swr_snap_mu);
	if (g_swr_snap_started) {
		pthread_cond_signal(&g_swr_snap_cv);
		pthread_mutex_unlock(&g_swr_snap_mu);
		return;
	}
	g_swr_snap_stop = false;
	g_swr_prewarm_queued = false;
	g_swr_projects.dirty = true;
	g_swr_pinned.dirty = true;
	g_swr_models.dirty = true;
	/* Pre-warm standard conversation limits (60 for SSR/sidebar, 40 for polling) */
	g_swr_convs[0].limit = 60;
	g_swr_convs[0].dirty = true;
	g_swr_convs[1].limit = 40;
	g_swr_convs[1].dirty = true;
	g_swr_convs_next = 2u;

	pthread_attr_t attr;
	pthread_attr_init(&attr);
	(void)pthread_attr_setstacksize(&attr, 2u * 1024u * 1024u);
	int rc = pthread_create(&g_swr_snap_tid, &attr, swr_snap_refresh_worker, NULL);
	if (rc == 0) {
		g_swr_snap_started = true;
	} else {
		fprintf(stderr, "csg_orch_daemon: swr_snap_refresh_worker pthread_create failed: %s\n", strerror(rc));
		g_swr_snap_started = false;
	}
	pthread_attr_destroy(&attr);
	pthread_mutex_unlock(&g_swr_snap_mu);
}

static void swr_snap_shutdown(void) {
	pthread_mutex_lock(&g_swr_snap_mu);
	bool started = g_swr_snap_started;
	g_swr_snap_stop = true;
	pthread_cond_broadcast(&g_swr_snap_cv);
	pthread_mutex_unlock(&g_swr_snap_mu);
	if (started) {
		pthread_join(g_swr_snap_tid, NULL);
		pthread_mutex_lock(&g_swr_snap_mu);
		g_swr_snap_started = false;
		g_swr_prewarm_queued = false;
		for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
			free(g_swr_snap[i].buf);
			memset(&g_swr_snap[i], 0, sizeof(g_swr_snap[i]));
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
	}
}

static size_t swr_get_projects_json(char *out, size_t cap) {
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (g_swr_projects.valid && g_swr_projects.len > 0u) {
		size_t cp = g_swr_projects.len < (cap - 1u) ? g_swr_projects.len : (cap - 1u);
		memcpy(out, g_swr_projects.buf, cp);
		out[cp] = '\0';
		if (now_ms >= g_swr_projects.mono_ms && (now_ms - g_swr_projects.mono_ms) >= 30000ULL) {
			g_swr_projects.dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		return cp;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	size_t n = render_projects_json(out, cap);
	uint64_t ts = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (n > 0u) {
		size_t cp = n < (sizeof(g_swr_projects.buf) - 1u) ? n : (sizeof(g_swr_projects.buf) - 1u);
		memcpy(g_swr_projects.buf, out, cp);
		g_swr_projects.buf[cp] = '\0';
		g_swr_projects.len = cp;
		g_swr_projects.mono_ms = ts;
		g_swr_projects.valid = true;
		g_swr_projects.dirty = false;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static size_t swr_get_models_json(char *out, size_t cap) {
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (g_swr_models.valid && g_swr_models.len > 0u) {
		size_t cp = g_swr_models.len < (cap - 1u) ? g_swr_models.len : (cap - 1u);
		memcpy(out, g_swr_models.buf, cp);
		out[cp] = '\0';
		if (now_ms >= g_swr_models.mono_ms && (now_ms - g_swr_models.mono_ms) >= 30000ULL) {
			g_swr_models.dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		return cp;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	size_t n = render_models_json(out, cap);
	uint64_t ts = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (n > 0u) {
		size_t cp = n < (sizeof(g_swr_models.buf) - 1u) ? n : (sizeof(g_swr_models.buf) - 1u);
		memcpy(g_swr_models.buf, out, cp);
		g_swr_models.buf[cp] = '\0';
		g_swr_models.len = cp;
		g_swr_models.mono_ms = ts;
		g_swr_models.valid = true;
		g_swr_models.dirty = false;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static size_t swr_get_pinned_json(char *out, size_t cap) {
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (g_swr_pinned.valid && !g_swr_pinned.mutated && g_swr_pinned.len > 0u) {
		size_t cp = g_swr_pinned.len < (cap - 1u) ? g_swr_pinned.len : (cap - 1u);
		memcpy(out, g_swr_pinned.buf, cp);
		out[cp] = '\0';
		if (now_ms >= g_swr_pinned.mono_ms && (now_ms - g_swr_pinned.mono_ms) >= 10000ULL) {
			g_swr_pinned.dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		return cp;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	size_t n = render_pinned_json(out, cap);
	uint64_t ts = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	if (n > 0u) {
		size_t cp = n < (sizeof(g_swr_pinned.buf) - 1u) ? n : (sizeof(g_swr_pinned.buf) - 1u);
		memcpy(g_swr_pinned.buf, out, cp);
		g_swr_pinned.buf[cp] = '\0';
		g_swr_pinned.len = cp;
		g_swr_pinned.mono_ms = ts;
		g_swr_pinned.valid = true;
		g_swr_pinned.dirty = false;
		g_swr_pinned.mutated = false;
		swr_update_active_cid_from_pinned_locked(g_swr_pinned.buf);
		if (!g_swr_prewarm_queued) {
			g_swr_prewarm_queued = true;
			(void)swr_queue_prewarm_snapshots_locked(g_swr_pinned.buf);
			if (g_swr_snap_started && !g_swr_snap_stop) {
				pthread_cond_signal(&g_swr_snap_cv);
			}
		}
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static void swr_get_active_cid(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	snprintf(out, cap, "%.79s", g_swr_active_cid);
	if (!g_swr_pinned.valid || (now_ms >= g_swr_pinned.mono_ms && (now_ms - g_swr_pinned.mono_ms) >= 10000ULL)) {
		g_swr_pinned.dirty = true;
		if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
}

static size_t swr_get_conversations_json(int req_limit, char *out, size_t cap) {
	if (req_limit <= 0) req_limit = 60;
	if (req_limit > 200) req_limit = 200;
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	csg_swr_conv_slot_t *slot = NULL;
	for (size_t i = 0u; i < CSG_SWR_CONV_SLOTS; i++) {
		if (g_swr_convs[i].limit == req_limit) {
			slot = &g_swr_convs[i];
			break;
		}
	}
	if (slot && slot->valid && slot->len > 0u) {
		size_t cp = slot->len < (cap - 1u) ? slot->len : (cap - 1u);
		memcpy(out, slot->buf, cp);
		out[cp] = '\0';
		if (now_ms >= slot->mono_ms && (now_ms - slot->mono_ms) >= 10000ULL) {
			slot->dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		return cp;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	size_t n = render_conversations_json(out, cap, req_limit);
	uint64_t ts = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	slot = NULL;
	for (size_t i = 0u; i < CSG_SWR_CONV_SLOTS; i++) {
		if (g_swr_convs[i].limit == req_limit) {
			slot = &g_swr_convs[i];
			break;
		}
	}
	if (!slot) {
		slot = &g_swr_convs[g_swr_convs_next];
		g_swr_convs_next = (g_swr_convs_next + 1u) % CSG_SWR_CONV_SLOTS;
	}
	if (n > 0u) {
		size_t cp = n < (sizeof(slot->buf) - 1u) ? n : (sizeof(slot->buf) - 1u);
		memcpy(slot->buf, out, cp);
		slot->buf[cp] = '\0';
		slot->len = cp;
		slot->limit = req_limit;
		slot->mono_ms = ts;
		slot->valid = true;
		slot->dirty = false;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static size_t swr_get_overview_json(const char *conv_id, char *out, size_t cap) {
	const char *cid = (conv_id && conv_id[0]) ? conv_id : "";
	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	csg_swr_ov_slot_t *slot = NULL;
	for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
		if (g_swr_ov[i].valid && strcmp(g_swr_ov[i].conv_id, cid) == 0) {
			slot = &g_swr_ov[i];
			break;
		}
	}
	if (slot && slot->len > 0u) {
		size_t cp = slot->len < (cap - 1u) ? slot->len : (cap - 1u);
		memcpy(out, slot->buf, cp);
		out[cp] = '\0';
		if (now_ms >= slot->mono_ms && (now_ms - slot->mono_ms) >= CSG_CONV_CACHE_TTL_MS) {
			slot->dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		return cp;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	const size_t diff_tmp_cap = 65536u;
	char *diff_tmp = (char *)malloc(diff_tmp_cap);
	if (diff_tmp) {
		diff_tmp[0] = '\0';
		(void)swr_render_diff_for_overview(cid, diff_tmp, diff_tmp_cap);
	}
	size_t n = render_overview_json_ext(cid, diff_tmp ? diff_tmp : "", out, cap);
	free(diff_tmp);
	uint64_t ts = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	slot = NULL;
	for (size_t i = 0u; i < CSG_SWR_OV_SLOTS; i++) {
		if (g_swr_ov[i].valid && strcmp(g_swr_ov[i].conv_id, cid) == 0) {
			slot = &g_swr_ov[i];
			break;
		}
	}
	if (!slot) {
		slot = &g_swr_ov[g_swr_ov_next];
		g_swr_ov_next = (g_swr_ov_next + 1u) % CSG_SWR_OV_SLOTS;
	}
	if (n > 0u) {
		size_t cp = n < (sizeof(slot->buf) - 1u) ? n : (sizeof(slot->buf) - 1u);
		memcpy(slot->buf, out, cp);
		slot->buf[cp] = '\0';
		slot->len = cp;
		snprintf(slot->conv_id, sizeof(slot->conv_id), "%.79s", cid);
		slot->mono_ms = ts;
		slot->valid = true;
		slot->dirty = false;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);
	return n;
}

static void swr_resolve_snapshot_conv_id(const char *conv_id_in, char *conv_id, size_t cap) {
	if (!conv_id || cap == 0u) return;
	conv_id[0] = '\0';
	if (conv_id_in && is_safe_conv_id(conv_id_in)) {
		snprintf(conv_id, cap, "%.79s", conv_id_in);
		return;
	}
	bool db_owned = false;
	sqlite3 *db = csg_get_ro_summaries_db(&db_owned);
	if (db) {
		sqlite3_stmt *stmt = NULL;
		if (sqlite3_prepare_v2(
			db,
			"SELECT conversation_id FROM conversation_summaries WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') ORDER BY CASE WHEN conversation_id = 'cc2d7e88-3b3b-467b-84ff-d5587c44944c' THEN 0 ELSE 1 END, last_modified_time DESC LIMIT 1;",
			-1, &stmt, NULL) == SQLITE_OK && stmt) {
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				const char *cid = (const char *)sqlite3_column_text(stmt, 0);
				if (cid && is_safe_conv_id(cid)) {
					snprintf(conv_id, cap, "%.79s", cid);
				}
			}
			sqlite3_finalize(stmt);
		}
		worker_release_ro_db(db, db_owned);
	}
	if (conv_id[0] == '\0') snprintf(conv_id, cap, "active");
}

static void swr_serve_thread_snapshot(int cfd, const char *conv_id_in, int req_limit) {
	char conv_id[80] = "";
	swr_resolve_snapshot_conv_id(conv_id_in, conv_id, sizeof(conv_id));
	int limit = req_limit;
	if (limit <= 0) limit = 120;
	if (limit > 120) limit = 120;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	int64_t cur_mtime = 0, cur_size = 0;
	if (stat(tpath, &tst) == 0) {
		cur_mtime = (int64_t)tst.st_mtime;
		cur_size = (int64_t)tst.st_size;
	}

	uint64_t now_ms = now_mono_ms();
	pthread_mutex_lock(&g_swr_snap_mu);
	csg_swr_snap_slot_t *slot = NULL;
	bool exact_hit = false;
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		if (g_swr_snap[i].valid && g_swr_snap[i].buf && g_swr_snap[i].len > 2u &&
		    g_swr_snap[i].limit == limit &&
		    g_swr_snap[i].f_mtime == cur_mtime &&
		    g_swr_snap[i].f_size == cur_size &&
		    strcmp(g_swr_snap[i].conv_id, conv_id) == 0) {
			slot = &g_swr_snap[i];
			exact_hit = true;
			break;
		}
	}
	if (!slot) {
		for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
			if (g_swr_snap[i].valid && g_swr_snap[i].buf && g_swr_snap[i].len > 2u &&
			    g_swr_snap[i].limit == limit &&
			    strcmp(g_swr_snap[i].conv_id, conv_id) == 0) {
				if (cur_size > 0 && !swr_snap_payload_has_turns(g_swr_snap[i].buf)) {
					continue;
				}
				slot = &g_swr_snap[i];
				break;
			}
		}
	}
	if (slot) {
		size_t len = slot->len;
		char *resp = (char *)malloc(len + 1u);
		if (resp) {
			memcpy(resp, slot->buf, len);
			resp[len] = '\0';
		}
		slot->last_used_ms = now_ms;
		bool ttl_expired = (now_ms >= slot->mono_ms && (now_ms - slot->mono_ms) >= CSG_SWR_SNAP_TTL_MS);
		if (!exact_hit || slot->dirty || ttl_expired) {
			slot->dirty = true;
			if (g_swr_snap_started && !g_swr_snap_stop) pthread_cond_signal(&g_swr_snap_cv);
		}
		pthread_mutex_unlock(&g_swr_snap_mu);
		if (resp) {
			send_http(cfd, 200, "OK", "application/json; charset=utf-8",
			          (const uint8_t *)resp, len);
			free(resp);
		} else {
			send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		}
		return;
	}
	pthread_mutex_unlock(&g_swr_snap_mu);

	/* Cold miss: compute outside g_daemon_mu and g_swr_snap_mu so other routes never stall. */
	char *out = (char *)malloc(CSG_SNAP_OUT_CAP);
	if (!out) {
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		return;
	}
	int64_t r_mtime = cur_mtime, r_size = cur_size;
	size_t n = render_thread_snapshot_json(conv_id, limit, out, CSG_SNAP_OUT_CAP, &r_mtime, &r_size);
	uint64_t ts = now_mono_ms();
	if (swr_snap_payload_is_ok(out, n)) {
		char *cached = (char *)malloc(n + 1u);
		if (cached) {
			memcpy(cached, out, n);
			cached[n] = '\0';
			char *old_buf = NULL;
			pthread_mutex_lock(&g_swr_snap_mu);
			csg_swr_snap_slot_t *dst = NULL;
			for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
				if ((g_swr_snap[i].valid || g_swr_snap[i].dirty || g_swr_snap[i].refreshing) &&
				    g_swr_snap[i].limit == limit &&
				    strcmp(g_swr_snap[i].conv_id, conv_id) == 0) {
					dst = &g_swr_snap[i];
					break;
				}
			}
			if (!dst) {
				for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
					if (!g_swr_snap[i].valid && !g_swr_snap[i].dirty && !g_swr_snap[i].refreshing) {
						dst = &g_swr_snap[i];
						break;
					}
				}
			}
			if (!dst) {
				/* LRU eviction across CSG_SWR_SNAP_SLOTS, skipping any slot mid-refresh. */
				uint64_t oldest_ts = UINT64_MAX;
				for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
					if (g_swr_snap[i].refreshing) continue;
					if (g_swr_snap[i].last_used_ms < oldest_ts) {
						oldest_ts = g_swr_snap[i].last_used_ms;
						dst = &g_swr_snap[i];
					}
				}
				if (!dst) dst = &g_swr_snap[0];
			}
			if (swr_snap_should_replace(dst, cached, n)) {
				old_buf = dst->buf;
				dst->buf = cached;
				cached = NULL;
				dst->len = n;
				dst->limit = limit;
				dst->f_mtime = r_mtime;
				dst->f_size = r_size;
				dst->mono_ms = ts;
				dst->last_used_ms = ts;
				snprintf(dst->conv_id, sizeof(dst->conv_id), "%.79s", conv_id);
				dst->valid = true;
				dst->dirty = false;
			}
			pthread_mutex_unlock(&g_swr_snap_mu);
			free(old_buf);
			free(cached);
		}
	}
	send_http(cfd, 200, "OK", "application/json; charset=utf-8", (const uint8_t *)out, n);
	free(out);
}

static bool extract_json_value_slice(
	const char *json,
	const char *key,
	const char **out_start,
	size_t *out_len
) {
	if (!json || !key || !out_start || !out_len) return false;
	char pat[96];
	snprintf(pat, sizeof(pat), "\"%s\":", key);
	const char *p = strstr(json, pat);
	if (!p) return false;
	p += strlen(pat);
	while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++;
	char open = *p;
	if (open != '[' && open != '{') return false;
	char close_c = (open == '[') ? ']' : '}';
	int depth = 0;
	bool in_str = false;
	const char *q = p;
	while (*q) {
		char c = *q;
		if (in_str) {
			if (c == '\\' && q[1]) {
				q += 2;
				continue;
			}
			if (c == '"') in_str = false;
		} else {
			if (c == '"') {
				in_str = true;
			} else if (c == open) {
				depth++;
			} else if (c == close_c) {
				depth--;
				if (depth == 0) {
					*out_start = p;
					*out_len = (size_t)((q - p) + 1);
					return true;
				}
			}
		}
		q++;
	}
	return false;
}

static bool is_safe_uuid(const char *s) {
	if (!s || strlen(s) != 36u) return false;
	for (size_t i = 0u; i < 36u; i++) {
		if (i == 8u || i == 13u || i == 18u || i == 23u) {
			if (s[i] != '-') return false;
		} else if (!isxdigit((unsigned char)s[i])) {
			return false;
		}
	}
	return true;
}

static bool is_valid_json_object(const char *s, size_t len) {
	if (!s || len < 2u) return false;
	size_t i = 0u;
	while (i < len && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++;
	if (i >= len || s[i] != '{') return false;

	/* Iterative RFC 8259 JSON validator (zero heap alloc, max depth 64) */
	enum { CTX_OBJ = 1, CTX_ARR = 2 };
	enum { ST_VAL = 0, ST_ARR_VAL_OR_END, ST_OBJ_KEY_OR_END, ST_OBJ_KEY, ST_OBJ_COLON, ST_AFTER_VAL };
	uint8_t ctx[64];
	int depth = 0;
	int st = ST_VAL;

	while (i < len) {
		while (i < len && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++;
		if (i >= len) break;

		if (depth == 0 && st == ST_AFTER_VAL) {
			/* Trailing non-whitespace garbage after closing root '}' */
			return false;
		}

		unsigned char c = (unsigned char)s[i];
		if (st == ST_OBJ_KEY_OR_END) {
			if (c == '}') {
				depth--;
				i++;
				st = ST_AFTER_VAL;
				continue;
			}
			st = ST_OBJ_KEY;
		}
		if (st == ST_OBJ_KEY) {
			if (c != '"') return false;
			i++;
			bool closed_str = false;
			while (i < len) {
				unsigned char sc = (unsigned char)s[i++];
				if (sc < 0x20u) return false;
				if (sc == '"') { closed_str = true; break; }
				if (sc == '\\') {
					if (i >= len) return false;
					unsigned char ec = (unsigned char)s[i++];
					if (ec == 'u') {
						if (i + 4u > len) return false;
						for (size_t k = 0u; k < 4u; k++) {
							if (!isxdigit((unsigned char)s[i++])) return false;
						}
					} else if (ec != '"' && ec != '\\' && ec != '/' && ec != 'b' &&
					           ec != 'f' && ec != 'n' && ec != 'r' && ec != 't') {
						return false;
					}
				}
			}
			if (!closed_str) return false;
			st = ST_OBJ_COLON;
			continue;
		}
		if (st == ST_OBJ_COLON) {
			if (c != ':') return false;
			i++;
			st = ST_VAL;
			continue;
		}
		if (st == ST_AFTER_VAL) {
			if (depth <= 0) return false;
			if (ctx[depth - 1] == CTX_OBJ) {
				if (c == ',') { i++; st = ST_OBJ_KEY; continue; }
				if (c == '}') { depth--; i++; st = ST_AFTER_VAL; continue; }
				return false;
			} else {
				if (c == ',') { i++; st = ST_VAL; continue; }
				if (c == ']') { depth--; i++; st = ST_AFTER_VAL; continue; }
				return false;
			}
		}

		/* st == ST_VAL or ST_ARR_VAL_OR_END */
		if (st == ST_ARR_VAL_OR_END) {
			if (c == ']') {
				depth--;
				i++;
				st = ST_AFTER_VAL;
				continue;
			}
			st = ST_VAL;
		}
		if (c == '{') {
			if (depth >= 64) return false;
			ctx[depth++] = CTX_OBJ;
			i++;
			st = ST_OBJ_KEY_OR_END;
			continue;
		}
		if (c == '[') {
			if (depth >= 64) return false;
			ctx[depth++] = CTX_ARR;
			i++;
			st = ST_ARR_VAL_OR_END;
			continue;
		}
		if (c == '"') {
			i++;
			bool closed_str = false;
			while (i < len) {
				unsigned char sc = (unsigned char)s[i++];
				if (sc < 0x20u) return false;
				if (sc == '"') { closed_str = true; break; }
				if (sc == '\\') {
					if (i >= len) return false;
					unsigned char ec = (unsigned char)s[i++];
					if (ec == 'u') {
						if (i + 4u > len) return false;
						for (size_t k = 0u; k < 4u; k++) {
							if (!isxdigit((unsigned char)s[i++])) return false;
						}
					} else if (ec != '"' && ec != '\\' && ec != '/' && ec != 'b' &&
					           ec != 'f' && ec != 'n' && ec != 'r' && ec != 't') {
						return false;
					}
				}
			}
			if (!closed_str) return false;
			st = ST_AFTER_VAL;
			continue;
		}
		if (c == '-' || isdigit(c)) {
			if (c == '-') {
				i++;
				if (i >= len || !isdigit((unsigned char)s[i])) return false;
			}
			if (s[i] == '0') {
				i++;
				if (i < len && isdigit((unsigned char)s[i])) return false;
			} else {
				while (i < len && isdigit((unsigned char)s[i])) i++;
			}
			if (i < len && s[i] == '.') {
				i++;
				if (i >= len || !isdigit((unsigned char)s[i])) return false;
				while (i < len && isdigit((unsigned char)s[i])) i++;
			}
			if (i < len && (s[i] == 'e' || s[i] == 'E')) {
				i++;
				if (i < len && (s[i] == '+' || s[i] == '-')) i++;
				if (i >= len || !isdigit((unsigned char)s[i])) return false;
				while (i < len && isdigit((unsigned char)s[i])) i++;
			}
			st = ST_AFTER_VAL;
			continue;
		}
		if (i + 4u <= len && memcmp(s + i, "true", 4u) == 0) {
			i += 4u;
			st = ST_AFTER_VAL;
			continue;
		}
		if (i + 5u <= len && memcmp(s + i, "false", 5u) == 0) {
			i += 5u;
			st = ST_AFTER_VAL;
			continue;
		}
		if (i + 4u <= len && memcmp(s + i, "null", 4u) == 0) {
			i += 4u;
			st = ST_AFTER_VAL;
			continue;
		}
		return false;
	}
	return depth == 0 && st == ST_AFTER_VAL;
}

static const char *get_brain_root_dir(void) {
	const char *envp = getenv("CSG_BRAIN_ROOT");
	if (envp && envp[0] == '/' && strstr(envp, "..") == NULL && strlen(envp) < 200u) {
		return envp;
	}
	return "/home/dev/.gemini/antigravity/brain";
}

static int open_swarm_dir_safe(const char *cid) {
	const char *root = get_brain_root_dir();
	int d_root = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	if (d_root < 0) return -1;
	int d_cid = openat(d_root, cid, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	close(d_root);
	if (d_cid < 0) return -1;
	int d_sys = openat(d_cid, ".system_generated", O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	close(d_cid);
	if (d_sys < 0) return -1;
	int d_sw = openat(d_sys, "swarm", O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	close(d_sys);
	return d_sw;
}

static size_t read_json_obj_at(int dfd, const char *fname, char *out, size_t cap) {
	if (dfd < 0 || !fname || !out || cap < 3u) return 0u;
	int fd = openat(dfd, fname, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
	if (fd < 0) return 0u;
	struct stat st;
	if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) || st.st_size <= 0 ||
	    (size_t)st.st_size >= cap) {
		close(fd);
		return 0u;
	}
	size_t tot = 0u;
	while (tot + 1u < cap) {
		ssize_t r = read(fd, out + tot, cap - 1u - tot);
		if (r <= 0) break;
		tot += (size_t)r;
	}
	close(fd);
	out[tot] = '\0';
	if (!is_valid_json_object(out, tot)) {
		out[0] = '\0';
		return 0u;
	}
	return tot;
}

static void handle_api_swarm(int cfd, const char *cid, int board_limit) {
	if (!is_safe_uuid(cid)) {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_swarm_id\"}");
		return;
	}
	if (board_limit <= 0) board_limit = 50;
	if (board_limit > 200) board_limit = 200;

	int swarm_dfd = open_swarm_dir_safe(cid);
	if (swarm_dfd < 0) {
		char resp[256];
		snprintf(resp, sizeof(resp),
		         "{\"ok\":true,\"active\":false,\"conversation_id\":\"%s\"}", cid);
		send_json(cfd, 200, "OK", resp);
		return;
	}

	static _Thread_local char swarm_json[4096];
	static _Thread_local char plan_json[32768];
	const size_t members_json_cap = 524288u;
	const size_t board_tail_cap = 262144u;
	const size_t swarm_out_cap = 1048576u;
	char *members_json = (char *)malloc(members_json_cap);
	char *board_tail = (char *)malloc(board_tail_cap);
	char *swarm_out = (char *)malloc(swarm_out_cap);
	if (!members_json || !board_tail || !swarm_out) {
		close(swarm_dfd);
		free(members_json);
		free(board_tail);
		free(swarm_out);
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		return;
	}

	size_t sw_len = read_json_obj_at(swarm_dfd, "swarm.json", swarm_json, sizeof(swarm_json));
	size_t pl_len = read_json_obj_at(swarm_dfd, "plan.json", plan_json, sizeof(plan_json));
	size_t mb_len = read_json_obj_at(swarm_dfd, "members.json", members_json, members_json_cap);

	/* Bounded tail read of board.jsonl (max 256 KiB, never full-file scan) */
	uint32_t board_total = 0u;
	size_t tail_got = 0u;
	long fsize = 0;
	long start_off = 0;
	int bfd = openat(swarm_dfd, "board.jsonl", O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
	close(swarm_dfd);
	if (bfd >= 0) {
		struct stat bst;
		if (fstat(bfd, &bst) == 0 && S_ISREG(bst.st_mode) && bst.st_size > 0) {
			fsize = (long)bst.st_size;
			long win = (long)(board_tail_cap - 1u);
			start_off = (fsize > win) ? (fsize - win) : 0;
			if (lseek(bfd, (off_t)start_off, SEEK_SET) >= 0) {
				long diff = fsize - start_off;
				size_t to_read = (diff > 0) ? (size_t)diff : 0u;
				if (to_read >= board_tail_cap) to_read = board_tail_cap - 1u;
				while (tail_got < to_read) {
					size_t rem = to_read - tail_got;
					if (rem > board_tail_cap - 1u) rem = board_tail_cap - 1u;
					ssize_t r = read(bfd, board_tail + tail_got, rem);
					if (r <= 0) break;
					tail_got += (size_t)r;
				}
			}
		}
		close(bfd);
	}
	board_tail[tail_got] = '\0';

	/* Collect pointers to last board_limit validated JSON lines in board_tail */
	const char *blines[200];
	size_t blens[200];
	int bcount = 0;
	uint32_t valid_tail_lines = 0u;
	int max_seq = 0;
	size_t cursor = tail_got;
	while (cursor > 0u && (board_tail[cursor - 1u] == '\n' || board_tail[cursor - 1u] == '\r')) {
		cursor--;
	}
	while (cursor > 0u) {
		size_t line_end = cursor;
		size_t line_start = cursor;
		while (line_start > 0u && board_tail[line_start - 1u] != '\n') {
			line_start--;
		}
		if (line_start == 0u && start_off > 0) break;
		size_t llen = line_end - line_start;
		while (llen > 0u && (board_tail[line_start + llen - 1u] == '\r' || board_tail[line_start + llen - 1u] == ' ')) {
			llen--;
		}
		if (llen >= 2u && board_tail[line_start] == '{' && board_tail[line_start + llen - 1u] == '}' &&
		    is_valid_json_object(board_tail + line_start, llen)) {
			valid_tail_lines++;
			if (max_seq == 0) {
				char seq_probe[128];
				size_t pn = llen < (sizeof(seq_probe) - 1u) ? llen : (sizeof(seq_probe) - 1u);
				memcpy(seq_probe, board_tail + line_start, pn);
				seq_probe[pn] = '\0';
				int sq = 0;
				if (extract_json_int(seq_probe, "seq", &sq) && sq > max_seq) {
					max_seq = sq;
				}
			}
			if (bcount < board_limit) {
				blines[bcount] = board_tail + line_start;
				blens[bcount] = llen;
				bcount++;
			}
		}
		cursor = (line_start > 0u) ? (line_start - 1u) : 0u;
	}
	board_total = (max_seq > (int)valid_tail_lines) ? (uint32_t)max_seq : valid_tail_lines;

	size_t cap = swarm_out_cap;
	size_t pos = 0u;
	swarm_out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(
		swarm_out + pos, cap - pos,
		"{\"ok\":true,\"active\":true,\"conversation_id\":\"%s\","
		"\"swarm\":%s,\"plan\":%s,\"members\":%s,\"board_total\":%u,\"board\":[",
		cid,
		sw_len > 0u ? swarm_json : "{}",
		pl_len > 0u ? plan_json : "{}",
		mb_len > 0u ? members_json : "{}",
		board_total
	));

	int emitted = 0;
	for (int i = bcount - 1; i >= 0; i--) {
		if (pos + blens[i] + 16u >= cap) break;
		clamp_snprintf_pos(&pos, cap, snprintf(
			swarm_out + pos, cap - pos,
			"%s%.*s", emitted ? "," : "", (int)blens[i], blines[i]
		));
		emitted++;
	}
	if (pos + 2u < cap) {
		swarm_out[pos++] = ']';
		swarm_out[pos++] = '}';
		swarm_out[pos] = '\0';
	}
	send_http(cfd, 200, "OK", "application/json; charset=utf-8",
	          (const uint8_t *)swarm_out, pos);
	free(members_json);
	free(board_tail);
	free(swarm_out);
}

typedef struct {
	int step_index;
	size_t full_len;
	uint64_t full_hash;
	char kind[32];
	char title[96];
	char text[256];
} rev_dedupe_key_t;

static uint64_t rev_fnv1a_triple(
	const char *kind,
	const char *title,
	const char *text,
	size_t text_len
) {
	uint64_t h = 14695981039346656037ULL;
	if (kind) {
		for (const unsigned char *p = (const unsigned char *)kind; *p; p++) {
			h ^= (uint64_t)*p;
			h *= 1099511628211ULL;
		}
	}
	h ^= 0xFEu;
	h *= 1099511628211ULL;
	if (title) {
		for (const unsigned char *p = (const unsigned char *)title; *p; p++) {
			h ^= (uint64_t)*p;
			h *= 1099511628211ULL;
		}
	}
	h ^= 0xFFu;
	h *= 1099511628211ULL;
	if (text) {
		for (size_t i = 0u; i < text_len; i++) {
			h ^= (uint64_t)(unsigned char)text[i];
			h *= 1099511628211ULL;
		}
	}
	return h;
}

static void rev_dedupe_make_key(
	int step_index,
	const char *kind,
	const char *title,
	const char *full_text,
	size_t full_text_len,
	rev_dedupe_key_t *out_key
) {
	memset(out_key, 0, sizeof(*out_key));
	out_key->step_index = step_index;
	out_key->full_len = full_text_len;
	const char *k = (kind && kind[0]) ? kind : "";
	const char *t = (title && title[0]) ? title : "";
	out_key->full_hash = rev_fnv1a_triple(k, t, full_text ? full_text : "", full_text_len);
	snprintf(out_key->kind, sizeof(out_key->kind), "%.31s", k);
	snprintf(out_key->title, sizeof(out_key->title), "%.95s", t);
	if (full_text && full_text_len > 0u) {
		size_t n = full_text_len < (sizeof(out_key->text) - 1u) ? full_text_len : (sizeof(out_key->text) - 1u);
		memcpy(out_key->text, full_text, n);
		out_key->text[n] = '\0';
	}
}

static bool rev_dedupe_contains_key(
	const rev_dedupe_key_t *seen,
	int seen_n,
	const rev_dedupe_key_t *key
) {
	for (int k = 0; k < seen_n; k++) {
		if (seen[k].step_index == key->step_index &&
		    seen[k].full_len == key->full_len &&
		    seen[k].full_hash == key->full_hash &&
		    strcmp(seen[k].kind, key->kind) == 0 &&
		    strcmp(seen[k].title, key->title) == 0 &&
		    strcmp(seen[k].text, key->text) == 0) {
			return true;
		}
	}
	return false;
}

static size_t collect_preserved_revert_events(
	const char *conv_id,
	int from_step,
	const char *caller_inc_json,
	size_t caller_inc_len,
	char *out,
	size_t cap,
	int *out_count,
	bool *out_truncated
) {
	if (out_count) *out_count = 0;
	if (out_truncated) *out_truncated = false;
	if (!out || cap < 4u) return 0u;
	size_t pos = 0u;
	out[pos++] = '[';
	out[pos] = '\0';

	static _Thread_local rev_dedupe_key_t seen[32];
	static _Thread_local char caller_item[8192];
	static _Thread_local char caller_text[8192];
	int seen_n = 0;
	int count = 0;
	bool truncated = false;

	/* 1. Seed dedupe set and output from caller-supplied included_messages[] */
	if (caller_inc_json && caller_inc_len >= 2u && caller_inc_json[0] == '[') {
		const char *p = caller_inc_json + 1;
		const char *pend = caller_inc_json + caller_inc_len;
		while (p < pend) {
			while (p < pend && *p != '{') p++;
			if (p >= pend) break;
			const char *obj = p;
			int depth = 0;
			bool in_str = false;
			const char *oend = NULL;
			while (p < pend) {
				char c = *p;
				if (in_str) {
					if (c == '\\' && p + 1 < pend) { p += 2; continue; }
					if (c == '"') in_str = false;
				} else {
					if (c == '"') in_str = true;
					else if (c == '{') depth++;
					else if (c == '}') {
						depth--;
						if (depth == 0) { oend = p + 1; p++; break; }
					}
				}
				p++;
			}
			if (!oend) break;
			size_t olen = (size_t)(oend - obj);
			if (olen < 2u) continue;
			if (olen >= sizeof(caller_item)) {
				truncated = true;
				continue;
			}
			memcpy(caller_item, obj, olen);
			caller_item[olen] = '\0';
			if (!is_valid_json_object(caller_item, olen)) continue;
			int istep = -1;
			extract_json_int(caller_item, "step_index", &istep);
			char ikind[32] = "", ititle[96] = "";
			caller_text[0] = '\0';
			extract_json_str(caller_item, "kind", ikind, sizeof(ikind));
			extract_json_str(caller_item, "title", ititle, sizeof(ititle));
			extract_json_str(caller_item, "text", caller_text, sizeof(caller_text));
			size_t itext_len = strlen(caller_text);
			while (itext_len > 0u && (caller_text[itext_len - 1u] == '\n' ||
			                          caller_text[itext_len - 1u] == '\r' ||
			                          caller_text[itext_len - 1u] == ' ')) {
				caller_text[--itext_len] = '\0';
			}
			rev_dedupe_key_t dkey;
			rev_dedupe_make_key(istep, ikind, ititle, caller_text, itext_len, &dkey);
			if (rev_dedupe_contains_key(seen, seen_n, &dkey)) continue;
			if (count >= 32 || pos + olen + 16u >= cap) {
				truncated = true;
				break;
			}
			if (seen_n < 32) {
				seen[seen_n++] = dkey;
			}
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos, "%s%.*s", count ? "," : "", (int)olen, caller_item
			));
			count++;
		}
	}

	/* 2. Merge discovered inter-agent, watchdog/status, and board events from transcript */
	if (conv_id && conv_id[0] != '\0') {
		char tpath[384];
		snprintf(tpath, sizeof(tpath),
		         "%s/%.80s/.system_generated/logs/transcript.jsonl",
		         get_brain_root_dir(), conv_id);
		FILE *f = fopen(tpath, "rb");
		if (f) {
			const size_t rev_tail_cap = 131072u;
			char *rev_tail = (char *)malloc(rev_tail_cap);
			if (!rev_tail) {
				fclose(f);
			} else {
			static _Thread_local char rev_line[32768];
			static _Thread_local char rev_content[16384];
			long fsize = -1;
			if (fseek(f, 0, SEEK_END) == 0) fsize = ftell(f);
			if (fsize < 0) fsize = 0;
			long win = (long)(rev_tail_cap - 1u);
			long start_off = (fsize > win) ? (fsize - win) : 0;
			size_t got = 0u;
			if (fsize > start_off && fseek(f, start_off, SEEK_SET) == 0) {
				long diff = fsize - start_off;
				size_t to_read = (diff > 0) ? (size_t)diff : 0u;
				if (to_read >= rev_tail_cap) to_read = rev_tail_cap - 1u;
				if (to_read > 0u) got = fread(rev_tail, 1u, to_read, f);
			}
			fclose(f);
			rev_tail[got] = '\0';

			const char *p = rev_tail;
			if (start_off > 0) {
				const char *nl = strchr(p, '\n');
				if (nl) p = nl + 1;
			}
			while (*p) {
				const char *eol = strchr(p, '\n');
				size_t llen = eol ? (size_t)(eol - p) : strlen(p);
				if (llen > 2u) {
					size_t cn = llen < (sizeof(rev_line) - 1u) ? llen : (sizeof(rev_line) - 1u);
					memcpy(rev_line, p, cn);
					rev_line[cn] = '\0';
					char ttype[32] = "";
					extract_json_str(rev_line, "type", ttype, sizeof(ttype));
					if (strcmp(ttype, "SYSTEM_MESSAGE") == 0) {
						int sidx = 0;
						extract_json_int(rev_line, "step_index", &sidx);
						if (sidx >= from_step) {
							rev_content[0] = '\0';
							extract_json_str(rev_line, "content", rev_content, sizeof(rev_content));
							const char *cp = strstr(rev_content, "content=");
							if (cp) {
								cp += 8;
								const char *cend = strstr(cp, "</SYSTEM_MESSAGE>");
								size_t raw_clen = cend ? (size_t)(cend - cp) : strlen(cp);
								while (raw_clen > 0u && (cp[raw_clen - 1u] == '\n' || cp[raw_clen - 1u] == '\r' || cp[raw_clen - 1u] == ' ')) {
									raw_clen--;
								}
								size_t clen = raw_clen > 240u ? 240u : raw_clen;
								const char *kind = NULL;
								char title[96] = "";
								if (strstr(cp, "[EDGE HTTP") != NULL) {
									kind = "status";
									snprintf(title, sizeof(title), "Edge Uptime");
								} else if (strstr(cp, "[CI ") != NULL) {
									kind = "status";
									snprintf(title, sizeof(title), "CI Watchdog");
								} else if (strstr(cp, "[swarm]") != NULL) {
									kind = "board";
									snprintf(title, sizeof(title), "Swarm Board");
								} else if (strstr(cp, "Message from ") != NULL ||
								           (strstr(rev_content, "sender=") != NULL &&
								            strstr(rev_content, "sender=system") == NULL &&
								            strstr(rev_content, "/task-") == NULL)) {
									kind = "agent_message";
									snprintf(title, sizeof(title), "Message from agent");
								}
								if (kind && clen > 0u) {
									char body_snip[256], ebody[384], etitle[128];
									memcpy(body_snip, cp, clen);
									body_snip[clen] = '\0';
									size_t hash_len = raw_clen < (sizeof(caller_text) - 1u) ? raw_clen : (sizeof(caller_text) - 1u);
									rev_dedupe_key_t dkey;
									rev_dedupe_make_key(sidx, kind, title, cp, hash_len, &dkey);
									if (!rev_dedupe_contains_key(seen, seen_n, &dkey)) {
										if (count >= 32 || pos + 512u >= cap) {
											truncated = true;
											break;
										}
										if (seen_n < 32) {
											seen[seen_n++] = dkey;
										}
										json_escape_into(body_snip, ebody, sizeof(ebody));
										json_escape_into(title, etitle, sizeof(etitle));
										clamp_snprintf_pos(&pos, cap, snprintf(
											out + pos, cap - pos,
											"%s{\"step_index\":%d,\"kind\":\"%s\",\"title\":\"%s\",\"text\":\"%s\"}",
											count ? "," : "", sidx, kind, etitle, ebody
										));
										count++;
									}
								}
							}
						}
					}
				}
				if (!eol) break;
				p = eol + 1;
			}
			free(rev_tail);
			}
		}
	}
	if (pos + 1u < cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
	if (out_count) *out_count = count;
	if (out_truncated) *out_truncated = truncated;
	return pos;
}

static size_t render_conv_artifacts_json(const char *conv_id, char *out, size_t cap) {
	if (!out || cap < 3u) return 0u;
	size_t pos = 0u;
	out[pos++] = '[';
	out[pos] = '\0';
	if (!is_safe_uuid(conv_id)) {
		out[pos++] = ']';
		out[pos] = '\0';
		return pos;
	}
	const char *root = get_brain_root_dir();
	int d_root = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	if (d_root < 0) {
		out[pos++] = ']';
		out[pos] = '\0';
		return pos;
	}
	int d_cid = openat(d_root, conv_id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
	close(d_root);
	if (d_cid < 0) {
		out[pos++] = ']';
		out[pos] = '\0';
		return pos;
	}
	DIR *dir = fdopendir(d_cid);
	if (!dir) {
		close(d_cid);
		out[pos++] = ']';
		out[pos] = '\0';
		return pos;
	}

	int count = 0;
	struct dirent *ent;
	while ((ent = readdir(dir)) != NULL && count < 32 && pos + 512u < cap) {
		const char *nm = ent->d_name;
		if (nm[0] == '.') continue;
		size_t nlen = strlen(nm);
		if (nlen < 4u || strcasecmp(nm + nlen - 3u, ".md") != 0) continue;

		int fd = openat(d_cid, nm, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
		if (fd < 0) continue;
		struct stat st;
		if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode)) {
			close(fd);
			continue;
		}
		char head_buf[512];
		ssize_t rd = read(fd, head_buf, sizeof(head_buf) - 1u);
		close(fd);
		if (rd < 0) rd = 0;
		head_buf[rd] = '\0';

		char title[128] = "";
		const char *p = head_buf;
		while (*p) {
			const char *eol = strchr(p, '\n');
			if (*p == '#') {
				const char *tp = p;
				while (*tp == '#' || *tp == ' ' || *tp == '\t') tp++;
				size_t tlen = eol ? (size_t)(eol - tp) : strlen(tp);
				while (tlen > 0u && (tp[tlen - 1u] == '\r' || tp[tlen - 1u] == ' ' || tp[tlen - 1u] == '\t')) {
					tlen--;
				}
				if (tlen > 0u) {
					if (tlen >= sizeof(title)) tlen = sizeof(title) - 1u;
					memcpy(title, tp, tlen);
					title[tlen] = '\0';
					break;
				}
			}
			if (!eol) break;
			p = eol + 1;
		}
		if (title[0] == '\0') {
			size_t stem_len = nlen - 3u;
			if (stem_len >= sizeof(title)) stem_len = sizeof(title) - 1u;
			bool cap_next = true;
			for (size_t i = 0u; i < stem_len; i++) {
				char c = nm[i];
				if (c == '_' || c == '-') {
					title[i] = ' ';
					cap_next = true;
				} else if (cap_next) {
					title[i] = (char)toupper((unsigned char)c);
					cap_next = false;
				} else {
					title[i] = c;
				}
			}
			title[stem_len] = '\0';
		}

		char full_path[512];
		snprintf(full_path, sizeof(full_path), "%s/%s/%s", root, conv_id, nm);
		char ename[160], etitle[192], epath[640];
		json_escape_into(nm, ename, sizeof(ename));
		json_escape_into(title, etitle, sizeof(etitle));
		json_escape_into(full_path, epath, sizeof(epath));
		int64_t upd_ms = (int64_t)st.st_mtime * 1000;
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"name\":\"%s\",\"filename\":\"%s\",\"title\":\"%s\",\"path\":\"%s\",\"updated_at_ms\":%lld}",
			count ? "," : "", ename, ename, etitle, epath, (long long)upd_ms
		));
		count++;
	}
	closedir(dir);
	if (pos + 1u < cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
	return pos;
}

static int64_t parse_iso8601_ms(const char *s) {
	if (!s || strlen(s) < 19u) return 0;
	int y = 0, mo = 0, d = 0, hh = 0, mm = 0, ss = 0;
	if (sscanf(s, "%d-%d-%dT%d:%d:%d", &y, &mo, &d, &hh, &mm, &ss) != 6) return 0;
	if (y < 1970 || mo < 1 || mo > 12 || d < 1 || d > 31) return 0;
	/* Howard Hinnant pure ISO C11 civil-from-days UTC epoch conversion */
	int64_t cy = (int64_t)y - (mo <= 2 ? 1 : 0);
	int64_t era = (cy >= 0 ? cy : cy - 399) / 400;
	int64_t yoe = cy - era * 400;
	int64_t mp = (int64_t)mo + (mo > 2 ? -3 : 9);
	int64_t doy = (153 * mp + 2) / 5 + (int64_t)d - 1;
	int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
	int64_t days = era * 146097 + doe - 719468;
	int64_t secs = days * 86400 + (int64_t)hh * 3600 + (int64_t)mm * 60 + (int64_t)ss;
	if (secs < 0) return 0;
	return secs * 1000;
}

static size_t nav_turns_clean_snippet(const char *in, char *out, size_t cap) {
	if (!out || cap == 0u) return 0u;
	out[0] = '\0';
	if (!in) return 0u;
	const char *p = in;
	const char *ur = strstr(p, "<USER_REQUEST>");
	if (ur) p = ur + 14;
	const char *end = ur ? strstr(p, "</USER_REQUEST>") : NULL;
	const char *limit = end ? end : (p + strlen(p));
	size_t w = 0u;
	bool prev_sp = true;
	while (p < limit && w + 1u < cap) {
		unsigned char c = (unsigned char)*p++;
		if (c == '<') {
			if (strncmp(p - 1, "<ADDITIONAL_METADATA>", 21u) == 0 ||
			    strncmp(p - 1, "<CONTEXT_SUMMARY>", 17u) == 0) {
				break;
			}
		}
		if (c == '\n' || c == '\r' || c == '\t' || c == ' ') {
			if (!prev_sp) {
				out[w++] = ' ';
				prev_sp = true;
			}
			continue;
		}
		if (c < 0x20u) continue;
		out[w++] = (char)c;
		prev_sp = false;
	}
	while (w > 0u && out[w - 1u] == ' ') w--;
	out[w] = '\0';
	return w;
}

typedef struct {
	char conv_id[80];
	int64_t f_mtime;
	int64_t f_size;
	size_t len;
} nav_turns_cache_t;

static nav_turns_cache_t g_cache_nav_turns;
static char g_nav_turns_json[262144];

static size_t render_nav_turns_json(const char *conv_id, char *out, size_t cap) {
	if (!out || cap < 3u) return 0u;
	snprintf(out, cap, "[]");
	if (!conv_id || !is_safe_conv_id(conv_id)) return 2u;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	if (stat(tpath, &tst) != 0) return 2u;

	typedef struct {
		long seq;
		int64_t ts_ms;
		char prompt[144];
		char preview[164];
	} nav_entry_t;
	typedef struct {
		nav_entry_t entries[512];
		char line[65536];
		char raw_content[16384];
		char ts_buf[48];
		char snip[200];
	} nav_scratch_t;
	nav_scratch_t *ns = (nav_scratch_t *)calloc(1u, sizeof(nav_scratch_t));
	if (!ns) return 2u;

	uint32_t total = 0u;
	FILE *f = fopen(tpath, "rb");
	if (f) {
		long off = 0;
		while (fgets(ns->line, (int)sizeof(ns->line), f)) {
			long line_off = off;
			size_t llen = strlen(ns->line);
			off += (long)llen;
			/* Fast skip non-user / non-planner lines */
			bool is_user = (strstr(ns->line, "\"USER_INPUT\"") != NULL &&
			                strstr(ns->line, "\"USER_EXPLICIT\"") != NULL);
			bool is_planner = (!is_user && total > 0u &&
			                   strstr(ns->line, "\"PLANNER_RESPONSE\"") != NULL);
			if (!is_user && !is_planner) continue;
			if (is_user) {
				ns->raw_content[0] = '\0';
				if (!extract_json_str(ns->line, "content", ns->raw_content, sizeof(ns->raw_content))) continue;
				size_t slen = nav_turns_clean_snippet(ns->raw_content, ns->snip, sizeof(ns->snip));
				if (slen == 0u) continue;
				ns->ts_buf[0] = '\0';
				extract_json_str(ns->line, "created_at", ns->ts_buf, sizeof(ns->ts_buf));
				int64_t ts_ms = parse_iso8601_ms(ns->ts_buf);
				nav_entry_t *e = &ns->entries[total % 512u];
				e->seq = line_off;
				e->ts_ms = ts_ms;
				snprintf(e->prompt, sizeof(e->prompt), "%.140s", ns->snip);
				e->preview[0] = '\0';
				total++;
			} else if (is_planner) {
				nav_entry_t *last = &ns->entries[(total - 1u) % 512u];
				if (last->preview[0] != '\0') continue;
				ns->raw_content[0] = '\0';
				if (!extract_json_str(ns->line, "content", ns->raw_content, sizeof(ns->raw_content))) continue;
				size_t slen = nav_turns_clean_snippet(ns->raw_content, ns->snip, sizeof(ns->snip));
				if (slen == 0u) continue;
				snprintf(last->preview, sizeof(last->preview), "%.160s", ns->snip);
			}
		}
		fclose(f);
	}

	uint32_t keep = total < 512u ? total : 512u;
	uint32_t start = total > 512u ? (total - 512u) : 0u;
	size_t pos = 0u;
	out[pos++] = '[';
	uint32_t emitted = 0u;
	for (uint32_t k = 0u; k < keep && pos + 512u < cap; k++) {
		uint32_t idx = (start + k) % 512u;
		const nav_entry_t *e = &ns->entries[idx];
		char eprompt[288], eprev[328];
		json_escape_into(e->prompt, eprompt, sizeof(eprompt));
		json_escape_into(e->preview, eprev, sizeof(eprev));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"i\":%u,\"seq\":%ld,\"ts\":%lld,\"prompt\":\"%s\",\"preview\":\"%s\"}",
			emitted ? "," : "", emitted, e->seq, (long long)e->ts_ms, eprompt, eprev
		));
		emitted++;
	}
	if (pos + 2u <= cap) {
		out[pos++] = ']';
		out[pos] = '\0';
	}
	free(ns);
	return pos;
}

static size_t get_cached_nav_turns_json(const char *conv_id, const char **out_arr_ptr) {
	static const char empty_arr[] = "[]";
	if (out_arr_ptr) *out_arr_ptr = empty_arr;
	if (!conv_id || !is_safe_conv_id(conv_id)) return 2u;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	if (stat(tpath, &tst) != 0) return 2u;
	int64_t cur_mtime = (int64_t)tst.st_mtime;
	int64_t cur_size = (int64_t)tst.st_size;

	if (g_cache_nav_turns.len >= 2u &&
	    g_cache_nav_turns.f_mtime == cur_mtime &&
	    g_cache_nav_turns.f_size == cur_size &&
	    strcmp(g_cache_nav_turns.conv_id, conv_id) == 0) {
		if (out_arr_ptr) *out_arr_ptr = g_nav_turns_json;
		return g_cache_nav_turns.len;
	}

	size_t pos = render_nav_turns_json(conv_id, g_nav_turns_json, sizeof(g_nav_turns_json));
	g_cache_nav_turns.f_mtime = cur_mtime;
	g_cache_nav_turns.f_size = cur_size;
	g_cache_nav_turns.len = pos;
	snprintf(g_cache_nav_turns.conv_id, sizeof(g_cache_nav_turns.conv_id), "%.79s", conv_id);
	if (out_arr_ptr) *out_arr_ptr = g_nav_turns_json;
	return pos;
}

static size_t extract_latest_update_steps_json(const char *tail, size_t tail_len, char *out, size_t cap) {
	if (!out || cap < 3u) return 0u;
	snprintf(out, cap, "[]");
	if (!tail || tail_len == 0u) return 2u;
	/* Only return update_steps called inside the CURRENT (latest) user turn; never leak stale todos. */
	const char *search_start = tail;
	const char *u = tail;
	while ((u = strstr(u, "\"USER_INPUT\"")) != NULL) {
		const char *line_start = u;
		while (line_start > tail && line_start[-1] != '\n') line_start--;
		const char *line_end = strchr(u, '\n');
		size_t llen = line_end ? (size_t)(line_end - line_start) : strlen(line_start);
		if (llen > 0u) {
			const char *ue = strstr(line_start, "\"USER_EXPLICIT\"");
			if (ue && (size_t)(ue - line_start) < llen) {
				search_start = line_end ? (line_end + 1) : (line_start + llen);
			}
		}
		u += 12;
	}
	const char *last = NULL;
	const char *p = search_start;
	while ((p = strstr(p, "\"update_steps\"")) != NULL) {
		last = p;
		p += 14;
	}
	if (!last) return 2u;
	/* Bound search to end of this JSONL line */
	const char *eol = strchr(last, '\n');
	size_t seg_len = eol ? (size_t)(eol - last) : strlen(last);
	const size_t uline_cap = 32768u;
	const size_t sbuf_cap = 16384u;
	char *uline = (char *)malloc(uline_cap);
	char *sbuf = (char *)malloc(sbuf_cap);
	if (!uline || !sbuf) {
		free(uline);
		free(sbuf);
		return 2u;
	}
	if (seg_len >= uline_cap) seg_len = uline_cap - 1u;
	memcpy(uline, last, seg_len);
	uline[seg_len] = '\0';

	sbuf[0] = '\0';
	const char *slice = NULL;
	size_t slen = 0u;
	if (extract_json_value_slice(uline, "steps", &slice, &slen) && slice[0] == '[' && slen < sbuf_cap) {
		memcpy(sbuf, slice, slen);
		sbuf[slen] = '\0';
	} else if (extract_json_str(uline, "steps", sbuf, sbuf_cap)) {
		/* Unescaped string containing JSON array "[{\"status\":...}]" */
	} else {
		free(uline);
		free(sbuf);
		return 2u;
	}
	size_t rlen = strlen(sbuf);
	while (rlen > 0u && (sbuf[rlen - 1u] == ' ' || sbuf[rlen - 1u] == '\r' || sbuf[rlen - 1u] == '\n')) {
		sbuf[--rlen] = '\0';
	}
	if (rlen >= 2u && sbuf[0] == '[' && sbuf[rlen - 1u] == ']' && rlen < cap) {
		memcpy(out, sbuf, rlen + 1u);
		free(uline);
		free(sbuf);
		return rlen;
	}
	free(uline);
	free(sbuf);
	snprintf(out, cap, "[]");
	return 2u;
}

static size_t render_thread_snapshot_json(
	const char *conv_id_in,
	int req_limit,
	char *snap_out,
	size_t cap,
	int64_t *out_mtime,
	int64_t *out_size
) {
	if (!snap_out || cap < 32u) return 0u;
	char conv_id[80] = "";
	swr_resolve_snapshot_conv_id(conv_id_in, conv_id, sizeof(conv_id));
	int limit = req_limit;
	if (limit <= 0) limit = 120;
	if (limit > 120) limit = 120;

	typedef struct {
		long seq;
		int step_index;
		char role[16];
		char kind[24];
		char title[96];
		bool collapsible;
		char text[16384];
		char thinking[1024];
		char tool_calls[4096];
		char attachments[4096];
		char artifacts[2048];
		char created_at[48];
		int64_t started_at_ms;
		int64_t ended_at_ms;
		int duration_sec;
		int worked_for_sec;
	} snap_turn_t;
	typedef struct {
		snap_turn_t turns[120];
		char snap_tail[1572864];
		char raw_line[65536];
		char raw_content[32768];
		char sub_buf[131072];
		char etext[32768];
		char ethink[2048];
		char steps_buf[16384];
		char ov_buf[32768];
		char diff_buf[65536];
		char pinned_buf[32768];
		char proj_buf[32768];
		char conv_buf[131072];
		char mod_buf[32768];
		char nav_buf[262144];
	} snap_scratch_t;

	snap_scratch_t *sc = (snap_scratch_t *)calloc(1u, sizeof(snap_scratch_t));
	if (!sc) {
		return (size_t)snprintf(snap_out, cap, "{\"ok\":false,\"error\":\"oom\"}");
	}
	snap_turn_t *turns = sc->turns;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);
	struct stat tst;
	int64_t cur_mtime = 0, cur_size = 0;
	if (stat(tpath, &tst) == 0) {
		cur_mtime = (int64_t)tst.st_mtime;
		cur_size = (int64_t)tst.st_size;
	}
	if (out_mtime) *out_mtime = cur_mtime;
	if (out_size) *out_size = cur_size;

	conv_live_info_t live_info;
	lookup_conv_live_info(conv_id, &live_info);
	const char *live_status = live_info.is_running ? "running" : "idle";
	char ecid[112], efocus[256], esmsg[256];
	json_escape_into(conv_id, ecid, sizeof(ecid));
	json_escape_into(live_info.focus, efocus, sizeof(efocus));
	json_escape_into(live_info.status_message, esmsg, sizeof(esmsg));

	int turn_count = 0;
	bool has_more = false;
	long oldest_seq = 0;
	long last_seq = 0;
	sc->snap_tail[0] = '\0';

	FILE *f = fopen(tpath, "rb");
	if (f) {
		long fsize = -1;
		if (fseek(f, 0, SEEK_END) == 0) {
			fsize = ftell(f);
		}
		if (fsize < 0) fsize = 0;
		last_seq = fsize;
		long win = (long)(sizeof(sc->snap_tail) - 1u);
		long start_off = (fsize > win) ? (fsize - win) : 0;
		size_t got = 0u;
		if (fsize > start_off && fseek(f, start_off, SEEK_SET) == 0) {
			long diff = fsize - start_off;
			size_t to_read = (diff > 0) ? (size_t)diff : 0u;
			if (to_read >= sizeof(sc->snap_tail)) to_read = sizeof(sc->snap_tail) - 1u;
			if (to_read > 0u) {
				got = fread(sc->snap_tail, 1u, to_read, f);
			}
		}
		sc->snap_tail[got] = '\0';
		fclose(f);

		size_t cursor = got;
		while (cursor > 0u && (sc->snap_tail[cursor - 1u] == '\n' || sc->snap_tail[cursor - 1u] == '\r')) {
			cursor--;
		}
		int64_t snap_next_non_user_ms = 0;
		int snap_prose_count = 0;
		int snap_max_tool_tail_slots = (limit > 12) ? (limit - 8) : limit;
		if (snap_max_tool_tail_slots < 4) snap_max_tool_tail_slots = 4;
		while (cursor > 0u && turn_count < limit) {
			size_t line_end = cursor;
			size_t line_start = cursor;
			while (line_start > 0u && sc->snap_tail[line_start - 1u] != '\n') {
				line_start--;
			}
			if (line_start == 0u && start_off > 0) {
				has_more = true;
				oldest_seq = start_off + (long)line_end;
				break;
			}
			long abs_end = start_off + (long)line_end;
			size_t llen = line_end - line_start;
			if (llen > 2u) {
				size_t copy_n = llen < (sizeof(sc->raw_line) - 1u) ? llen : (sizeof(sc->raw_line) - 1u);
				memcpy(sc->raw_line, sc->snap_tail + line_start, copy_n);
				sc->raw_line[copy_n] = '\0';
				char ttype[32] = "";
				char line_cat[48] = "";
				extract_json_str(sc->raw_line, "type", ttype, sizeof(ttype));
				extract_json_str(sc->raw_line, "created_at", line_cat, sizeof(line_cat));
				int64_t line_ms = parse_iso8601_utc_ms(line_cat);
				if (strcmp(ttype, "USER_INPUT") == 0 ||
				    strcmp(ttype, "PLANNER_RESPONSE") == 0 ||
				    strcmp(ttype, "SYSTEM_MESSAGE") == 0) {
					snap_turn_t *ct = &turns[turn_count];
					memset(ct, 0, sizeof(*ct));
					ct->seq = abs_end;
					ct->step_index = 0;
					extract_json_int(sc->raw_line, "step_index", &ct->step_index);
					snprintf(ct->created_at, sizeof(ct->created_at), "%s", line_cat);
					ct->started_at_ms = line_ms;
					ct->ended_at_ms = line_ms;
					snprintf(ct->tool_calls, sizeof(ct->tool_calls), "[]");
					snprintf(ct->attachments, sizeof(ct->attachments), "[]");
					snprintf(ct->artifacts, sizeof(ct->artifacts), "[]");
					if (strcmp(ttype, "USER_INPUT") == 0) {
						sc->raw_content[0] = '\0';
						extract_json_str(sc->raw_line, "content", sc->raw_content, sizeof(sc->raw_content));
						extract_user_attachments_json(sc->raw_content, ct->attachments, sizeof(ct->attachments));
						strip_user_request_xml(sc->raw_content, ct->text, sizeof(ct->text));
						snprintf(ct->role, sizeof(ct->role), "user");
						snprintf(ct->kind, sizeof(ct->kind), "user");
						snap_next_non_user_ms = 0;
						if (ct->text[0] != '\0' || strcmp(ct->attachments, "[]") != 0) {
							turn_count++;
							snap_prose_count++;
							oldest_seq = start_off + (long)line_start;
						}
					} else if (strcmp(ttype, "SYSTEM_MESSAGE") == 0) {
						sc->raw_content[0] = '\0';
						extract_json_str(sc->raw_line, "content", sc->raw_content, sizeof(sc->raw_content));
						const char *cp = strstr(sc->raw_content, "content=");
						const char *sp = strstr(sc->raw_content, "sender=");
						bool is_self_task = (strstr(sc->raw_content, "/task-") != NULL && strstr(sc->raw_content, "Task id \"") != NULL);
						bool is_agent_msg = false;
						char sender_lbl[64] = "";
						if (cp && sp && !is_self_task &&
						    strncmp(sp + 7, "system", 6) != 0 &&
						    strstr(cp, "[swarm]") == NULL) {
							const char *ss = sp + 7;
							size_t sw = 0u;
							while (*ss && *ss != ' ' && *ss != '\n' && *ss != '\r' && sw + 1u < sizeof(sender_lbl)) {
								sender_lbl[sw++] = *ss++;
							}
							sender_lbl[sw] = '\0';
							if (sender_lbl[0] != '\0') is_agent_msg = true;
						} else if (cp && strncmp(cp + 8, "Message from ", 13) == 0) {
							is_agent_msg = true;
							snprintf(sender_lbl, sizeof(sender_lbl), "agent");
						}

						if (is_agent_msg && cp) {
							cp += 8;
							const char *cend = strstr(cp, "</SYSTEM_MESSAGE>");
							size_t clen = cend ? (size_t)(cend - cp) : strlen(cp);
							while (clen > 0u && (cp[clen - 1u] == '\n' || cp[clen - 1u] == '\r' || cp[clen - 1u] == ' ')) {
								clen--;
							}
							if (clen >= sizeof(ct->text)) clen = sizeof(ct->text) - 1u;
							if (clen > 0u) {
								memcpy(ct->text, cp, clen);
								ct->text[clen] = '\0';
								snprintf(ct->role, sizeof(ct->role), "agent_message");
								snprintf(ct->kind, sizeof(ct->kind), "agent_message");
								snprintf(ct->title, sizeof(ct->title), "Message from %.40s", sender_lbl);
								ct->collapsible = true;
								if (snap_prose_count > 0 || turn_count < snap_max_tool_tail_slots) {
									turn_count++;
								}
								oldest_seq = start_off + (long)line_start;
							}
						} else if (cp && strstr(sc->raw_content, "sender=system") != NULL &&
						    strstr(cp, "[swarm]") == NULL &&
						    strstr(cp, "Task id \"") == NULL &&
						    (strstr(cp, "[EDGE HTTP") != NULL ||
						     strstr(cp, "[CI ") != NULL ||
						     strstr(cp, "[SCHEDULE") != NULL ||
						     strstr(cp, "cron") != NULL)) {
							cp += 8;
							const char *cend = strstr(cp, "</SYSTEM_MESSAGE>");
							size_t clen = cend ? (size_t)(cend - cp) : strlen(cp);
							while (clen > 0u && (cp[clen - 1u] == '\n' || cp[clen - 1u] == '\r' || cp[clen - 1u] == ' ')) {
								clen--;
							}
							if (clen >= sizeof(ct->text)) clen = sizeof(ct->text) - 1u;
							if (clen > 0u) {
								memcpy(ct->text, cp, clen);
								ct->text[clen] = '\0';
								snprintf(ct->role, sizeof(ct->role), "status");
								snprintf(ct->kind, sizeof(ct->kind), "status");
								ct->collapsible = true;
								if (strstr(ct->text, "[EDGE HTTP") != NULL) {
									snprintf(ct->title, sizeof(ct->title), "Edge Uptime");
								} else if (strstr(ct->text, "[CI ") != NULL) {
									snprintf(ct->title, sizeof(ct->title), "CI Watchdog");
								} else {
									snprintf(ct->title, sizeof(ct->title), "Scheduled Task");
								}
								if (snap_prose_count > 0 || turn_count < snap_max_tool_tail_slots) {
									turn_count++;
								}
								oldest_seq = start_off + (long)line_start;
							}
						}
					} else {
						snprintf(ct->role, sizeof(ct->role), "assistant");
						extract_json_str(sc->raw_line, "content", ct->text, sizeof(ct->text));
						extract_tool_call_names_json(sc->raw_line, ct->tool_calls, sizeof(ct->tool_calls));
						extract_turn_artifacts_json(sc->raw_line, conv_id, ct->artifacts, sizeof(ct->artifacts));
						if (line_ms > 0 && snap_next_non_user_ms > line_ms) {
							ct->ended_at_ms = snap_next_non_user_ms;
							int64_t diff_ms = ct->ended_at_ms - ct->started_at_ms;
							int dsec = (int)((diff_ms + 500LL) / 1000LL);
							ct->duration_sec = dsec > 0 ? dsec : 1;
							ct->worked_for_sec = ct->duration_sec;
						}
						if (line_ms > 0) snap_next_non_user_ms = line_ms;
						if (ct->text[0] != '\0') {
							snprintf(ct->kind, sizeof(ct->kind), "assistant");
						} else if (strcmp(ct->tool_calls, "[]") != 0) {
							snprintf(ct->kind, sizeof(ct->kind), "tool");
							snprintf(ct->title, sizeof(ct->title), "Tool execution");
							ct->collapsible = true;
						}
						bool is_tool_only = (ct->text[0] == '\0' && strcmp(ct->tool_calls, "[]") != 0);
						if (is_tool_only && snap_prose_count == 0 && turn_count >= snap_max_tool_tail_slots) {
							/* Fold older tool-only steps into the oldest retained tool-only slot so
							 * worked_for_sec spans the full tool run while leaving room for prose turns. */
							snap_turn_t *oldest_tool = &turns[turn_count - 1];
							if (line_ms > 0 && (oldest_tool->started_at_ms == 0 || line_ms < oldest_tool->started_at_ms)) {
								oldest_tool->started_at_ms = line_ms;
								if (oldest_tool->ended_at_ms > oldest_tool->started_at_ms) {
									int dsec = (int)(((oldest_tool->ended_at_ms - oldest_tool->started_at_ms) + 500LL) / 1000LL);
									oldest_tool->duration_sec = dsec > 0 ? dsec : 1;
									oldest_tool->worked_for_sec = oldest_tool->duration_sec;
								}
							}
							oldest_seq = start_off + (long)line_start;
						} else if (ct->text[0] != '\0' || strcmp(ct->tool_calls, "[]") != 0) {
							if (ct->text[0] != '\0') snap_prose_count++;
							turn_count++;
							oldest_seq = start_off + (long)line_start;
						}
					}
				} else if (line_ms > 0 && snap_next_non_user_ms == 0) {
					snap_next_non_user_ms = line_ms;
				}
			}
			cursor = (line_start > 0u) ? (line_start - 1u) : 0u;
		}
		if (oldest_seq > 0) has_more = true;

		/* Compute exact group worked_for_sec across consecutive tool-only turns in chronological order */
		for (int i = turn_count - 1; i >= 0; ) {
			if (strcmp(turns[i].role, "assistant") == 0 && turns[i].text[0] == '\0' && strcmp(turns[i].tool_calls, "[]") != 0) {
				int g_first = i;
				int g_last = i;
				while (g_last - 1 >= 0 &&
				       strcmp(turns[g_last - 1].role, "assistant") == 0 &&
				       turns[g_last - 1].text[0] == '\0' &&
				       strcmp(turns[g_last - 1].tool_calls, "[]") != 0) {
					g_last--;
				}
				int64_t g_start = turns[g_first].started_at_ms;
				int64_t g_end = turns[g_last].ended_at_ms;
				if (g_last - 1 >= 0 && strcmp(turns[g_last - 1].role, "assistant") == 0 && turns[g_last - 1].started_at_ms > g_end) {
					g_end = turns[g_last - 1].started_at_ms;
				}
				if (g_start > 0 && g_end > g_start) {
					int g_sec = (int)(((g_end - g_start) + 500LL) / 1000LL);
					if (g_sec < 1) g_sec = 1;
					for (int k = g_first; k >= g_last; k--) {
						turns[k].worked_for_sec = g_sec;
					}
				}
				i = g_last - 1;
			} else {
				i--;
			}
		}
	}

	/* Reserve tail budget for metadata sections so turns never crowd them out,
	 * and walk from newest (index 0) backwards so MOST RECENT turns are always kept. */
	const size_t meta_reserve = 393216u;
	size_t turns_budget = (cap > meta_reserve + 2048u) ? (cap - meta_reserve - 2048u) : 0u;
	int keep_count = 0;
	size_t est_bytes = 0u;
	for (int i = 0; i < turn_count; i++) {
		const snap_turn_t *ct = &turns[i];
		json_escape_into(ct->text, sc->etext, sizeof(sc->etext));
		json_escape_into(ct->thinking, sc->ethink, sizeof(sc->ethink));
		size_t tbytes = strlen(sc->etext) + strlen(sc->ethink) + strlen(ct->tool_calls) +
		                strlen(ct->attachments) + strlen(ct->artifacts) + 256u;
		if (est_bytes + tbytes > turns_budget && keep_count > 0) {
			break;
		}
		est_bytes += tbytes;
		keep_count++;
	}
	bool truncated = (keep_count < turn_count);
	if (truncated) {
		has_more = true;
		if (keep_count > 0) {
			oldest_seq = turns[keep_count - 1].seq;
		}
	}

	int sub_running_top = live_info.subagents_running;
	for (size_t i = 0u; i < g_subagent_len && i < CSG_SUBAGENT_MAX; i++) {
		if (g_subagents[i].active && strcmp(g_subagents[i].status, "running") == 0) {
			sub_running_top++;
		}
	}

	size_t pos = 0u;
	snap_out[0] = '\0';
	clamp_snprintf_pos(&pos, cap, snprintf(
		snap_out + pos, cap - pos,
		"{\"ok\":true,\"conversation_id\":\"%s\",\"status\":\"%s\",\"is_running\":%s,"
		"\"subagents_running\":%d,\"focus\":\"%s\",\"status_message\":\"%s\","
		"\"turn_started_at_ms\":%lld,\"step_started_at_ms\":%lld,"
		"\"has_more\":%s,\"truncated\":%s,\"oldest_seq\":%ld,\"last_seq\":%ld,\"turn_count\":%d,\"turns\":[",
		ecid, live_status, live_info.is_running ? "true" : "false",
		sub_running_top, efocus, esmsg,
		(long long)live_info.turn_started_at_ms, (long long)live_info.step_started_at_ms,
		has_more ? "true" : "false", truncated ? "true" : "false",
		oldest_seq, last_seq, keep_count
	));

	int emitted = 0;
	for (int i = keep_count - 1; i >= 0 && pos + 36864u < cap; i--) {
		const snap_turn_t *ct = &turns[i];
		json_escape_into(ct->text, sc->etext, sizeof(sc->etext));
		json_escape_into(ct->thinking, sc->ethink, sizeof(sc->ethink));
		char ecat[80], etitle[160], wf_lbl[48] = "";
		json_escape_into(ct->created_at, ecat, sizeof(ecat));
		json_escape_into(ct->title, etitle, sizeof(etitle));
		if (ct->worked_for_sec > 0) {
			char dur[24];
			format_worked_for_duration(ct->worked_for_sec, dur, sizeof(dur));
			snprintf(wf_lbl, sizeof(wf_lbl), "Worked for %s", dur);
		}
		clamp_snprintf_pos(&pos, cap, snprintf(
			snap_out + pos, cap - pos,
			"%s{\"seq\":%ld,\"step_index\":%d,\"conversation_id\":\"%s\","
			"\"role\":\"%s\",\"kind\":\"%s\",\"title\":\"%s\",\"collapsible\":%s,"
			"\"text\":\"%s\",\"thinking\":\"%s\","
			"\"tool_calls\":%s,\"attachments\":%s,\"artifacts\":%s,\"created_at\":\"%s\","
			"\"started_at_ms\":%lld,\"ended_at_ms\":%lld,\"duration_sec\":%d,"
			"\"worked_for_sec\":%d,\"worked_for_label\":\"%s\",\"status\":\"%s\"}",
			emitted ? "," : "", ct->seq, ct->step_index, ecid, ct->role,
			ct->kind[0] ? ct->kind : ct->role, etitle, ct->collapsible ? "true" : "false",
			sc->etext, sc->ethink, ct->tool_calls, ct->attachments, ct->artifacts[0] ? ct->artifacts : "[]", ecat,
			(long long)ct->started_at_ms, (long long)ct->ended_at_ms,
			ct->duration_sec, ct->worked_for_sec, wf_lbl, live_status
		));
		emitted++;
	}
	if (pos + 1u < cap) {
		snap_out[pos++] = ']';
		snap_out[pos] = '\0';
	}

	/* subagents + background_tasks + niche counts + status_summary from lock-free SWR overview */
	sc->ov_buf[0] = '\0';
	swr_get_overview_json(conv_id, sc->ov_buf, sizeof(sc->ov_buf));
	const char *ov_buf = sc->ov_buf;
	const char *slice = NULL;
	size_t slen = 0u;
	if (extract_json_value_slice(ov_buf, "subagents", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"subagents\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"subagents\":{\"items\":[],\"total\":0,\"running\":0,\"waiting\":0}"));
	}
	if (extract_json_value_slice(ov_buf, "backgroundTasks", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"background_tasks\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"background_tasks\":{\"items\":[],\"total\":0,\"running\":0}"));
	}
	int ov_run_sub = 0, ov_wait_sub = 0, ov_goals_cnt = 0, ov_act_goals = 0, ov_bg_cnt = 0, ov_run_timers = 0, ov_art_cnt = 0;
	char ov_status_sum[256] = "";
	if (ov_buf[0] != '\0') {
		extract_json_int(ov_buf, "running_subagents_count", &ov_run_sub);
		extract_json_int(ov_buf, "waiting_subagents_count", &ov_wait_sub);
		extract_json_int(ov_buf, "goals_count", &ov_goals_cnt);
		extract_json_int(ov_buf, "active_goals_count", &ov_act_goals);
		extract_json_int(ov_buf, "background_tasks_count", &ov_bg_cnt);
		extract_json_int(ov_buf, "running_timers_count", &ov_run_timers);
		extract_json_int(ov_buf, "artifacts_count", &ov_art_cnt);
		extract_json_str(ov_buf, "status_summary", ov_status_sum, sizeof(ov_status_sum));
	}
	char eov_sum[320];
	json_escape_into(ov_status_sum, eov_sum, sizeof(eov_sum));
	clamp_snprintf_pos(&pos, cap, snprintf(
		snap_out + pos, cap - pos,
		",\"running_subagents_count\":%d,\"waiting_subagents_count\":%d,"
		"\"goals_count\":%d,\"active_goals_count\":%d,\"background_tasks_count\":%d,"
		"\"running_timers_count\":%d,\"artifacts_count\":%d,\"status_summary\":\"%s\"",
		ov_run_sub, ov_wait_sub, ov_goals_cnt, ov_act_goals, ov_bg_cnt, ov_run_timers, ov_art_cnt, eov_sum
	));

	/* goals (prefer overview's full transcript + registry list, fallback to registry) */
	if (ov_buf[0] != '\0' && extract_json_value_slice(ov_buf, "goals", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"goals\":%.*s", (int)slen, slice));
	} else {
		render_goals_json(sc->sub_buf, sizeof(sc->sub_buf));
		if (extract_json_value_slice(sc->sub_buf, "goals", &slice, &slen) && pos + slen + 32u < cap) {
			clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"goals\":%.*s", (int)slen, slice));
		} else {
			clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"goals\":[]"));
		}
	}

	/* artifacts (*.md under brain/<cid>/) */
	size_t art_len = render_conv_artifacts_json(conv_id, sc->sub_buf, sizeof(sc->sub_buf));
	if (art_len >= 2u && art_len < sizeof(sc->sub_buf) && pos < cap && art_len + 32u < cap - pos) {
		static const char art_hdr[] = ",\"artifacts\":";
		memcpy(snap_out + pos, art_hdr, sizeof(art_hdr) - 1u);
		pos += sizeof(art_hdr) - 1u;
		memcpy(snap_out + pos, sc->sub_buf, art_len);
		pos += art_len;
		snap_out[pos] = '\0';
	} else if (pos + 16u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"artifacts\":[]"));
	}

	/* update_steps checklist (latest in transcript tail) */
	size_t steps_len = extract_latest_update_steps_json(sc->snap_tail, strlen(sc->snap_tail), sc->steps_buf, sizeof(sc->steps_buf));
	if (steps_len >= 2u && pos + steps_len + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"steps\":%.*s", (int)steps_len, sc->steps_buf));
	} else if (pos + 16u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"steps\":[]"));
	}

	/* nav_turns: full-conversation user-turn index for 1:1 conversation-navigator rail */
	size_t nav_len = render_nav_turns_json(conv_id, sc->nav_buf, sizeof(sc->nav_buf));
	if (nav_len >= 2u && pos + nav_len + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"nav_turns\":%.*s", (int)nav_len, sc->nav_buf));
	} else if (pos + 16u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"nav_turns\":[]"));
	}

	/* diff + top-level files_changed (lock-free SWR cached) */
	sc->diff_buf[0] = '\0';
	size_t dlen = swr_render_diff_for_overview(conv_id, sc->diff_buf, sizeof(sc->diff_buf));
	const char *diff_buf = sc->diff_buf;
	if (dlen > 2u && pos + dlen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"diff\":%.*s", (int)dlen, diff_buf));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"diff\":{\"files\":[],\"added\":0,\"removed\":0,\"totals\":{\"files\":0,\"additions\":0,\"deletions\":0,\"added\":0,\"removed\":0}}"));
	}
	int fc_count = 0, fc_added = 0, fc_removed = 0;
	const char *fc_arr = NULL;
	if (diff_buf[0] != '\0') {
		extract_json_int(diff_buf, "file_count", &fc_count);
		extract_json_int(diff_buf, "total_additions", &fc_added);
		extract_json_int(diff_buf, "total_deletions", &fc_removed);
		const char *fpat = strstr(diff_buf, "\"files\":[");
		if (fpat && extract_json_value_slice(fpat, "files", &slice, &slen)) {
			fc_arr = slice;
		}
	}
	if (fc_arr && pos + slen + 96u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			snap_out + pos, cap - pos,
			",\"files_changed\":{\"count\":%d,\"added\":%d,\"removed\":%d,\"files\":%.*s}",
			fc_count, fc_added, fc_removed, (int)slen, fc_arr
		));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(
			snap_out + pos, cap - pos,
			",\"files_changed\":{\"count\":%d,\"added\":%d,\"removed\":%d,\"files\":[]}",
			fc_count, fc_added, fc_removed
		));
	}

	/* pinned (lock-free SWR cached) */
	sc->pinned_buf[0] = '\0';
	swr_get_pinned_json(sc->pinned_buf, sizeof(sc->pinned_buf));
	if (extract_json_value_slice(sc->pinned_buf, "pinned", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"pinned\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"pinned\":[]"));
	}

	/* projects (lock-free SWR cached) */
	sc->proj_buf[0] = '\0';
	swr_get_projects_json(sc->proj_buf, sizeof(sc->proj_buf));
	if (extract_json_value_slice(sc->proj_buf, "projects", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"projects\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"projects\":[]"));
	}

	/* conversations (lock-free SWR cached) */
	sc->conv_buf[0] = '\0';
	swr_get_conversations_json(60, sc->conv_buf, sizeof(sc->conv_buf));
	if (extract_json_value_slice(sc->conv_buf, "conversations", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"conversations\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"conversations\":[]"));
	}

	/* models (lock-free SWR cached) */
	sc->mod_buf[0] = '\0';
	swr_get_models_json(sc->mod_buf, sizeof(sc->mod_buf));
	if (extract_json_value_slice(sc->mod_buf, "models", &slice, &slen) && pos + slen + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"models\":%.*s", (int)slen, slice));
	} else {
		clamp_snprintf_pos(&pos, cap, snprintf(snap_out + pos, cap - pos, ",\"models\":[]"));
	}

	if (pos + 1u < cap) {
		snap_out[pos++] = '}';
		snap_out[pos] = '\0';
	}
	free(sc);
	return pos;
}

typedef struct {
	uint8_t *data;
	size_t   len;
	size_t   cap;
	bool     oom;
} csg_bin_buf_t;

static void csg_bin_init(csg_bin_buf_t *b, size_t initial_cap) {
	b->data = NULL;
	b->len = 0u;
	b->cap = 0u;
	b->oom = false;
	if (initial_cap > 0u) {
		b->data = (uint8_t *)malloc(initial_cap);
		if (b->data) b->cap = initial_cap;
		else b->oom = true;
	}
}

static void csg_bin_free(csg_bin_buf_t *b) {
	free(b->data);
	b->data = NULL;
	b->len = 0u;
	b->cap = 0u;
}

static bool csg_bin_reserve(csg_bin_buf_t *b, size_t extra) {
	if (b->oom) return false;
	if (extra > SIZE_MAX - b->len) {
		b->oom = true;
		return false;
	}
	size_t need = b->len + extra;
	if (need <= b->cap) return true;
	size_t ncap = b->cap ? b->cap : 512u;
	while (ncap < need) {
		if (ncap > SIZE_MAX / 2u) {
			ncap = need;
			break;
		}
		ncap *= 2u;
	}
	uint8_t *nd = (uint8_t *)realloc(b->data, ncap);
	if (!nd) {
		b->oom = true;
		return false;
	}
	b->data = nd;
	b->cap = ncap;
	return true;
}

static void csg_bin_u8(csg_bin_buf_t *b, uint8_t v) {
	if (csg_bin_reserve(b, 1u)) b->data[b->len++] = v;
}

static void csg_bin_u16(csg_bin_buf_t *b, uint16_t v) {
	if (csg_bin_reserve(b, 2u)) {
		b->data[b->len++] = (uint8_t)((v >> 8) & 0xffu);
		b->data[b->len++] = (uint8_t)(v & 0xffu);
	}
}

static void csg_bin_u32(csg_bin_buf_t *b, uint32_t v) {
	if (csg_bin_reserve(b, 4u)) {
		b->data[b->len++] = (uint8_t)((v >> 24) & 0xffu);
		b->data[b->len++] = (uint8_t)((v >> 16) & 0xffu);
		b->data[b->len++] = (uint8_t)((v >> 8) & 0xffu);
		b->data[b->len++] = (uint8_t)(v & 0xffu);
	}
}

static void csg_bin_i32(csg_bin_buf_t *b, int32_t v) {
	csg_bin_u32(b, (uint32_t)v);
}

static void csg_bin_f64(csg_bin_buf_t *b, double v) {
	uint64_t bits = 0u;
	memcpy(&bits, &v, sizeof(bits));
	if (csg_bin_reserve(b, 8u)) {
		b->data[b->len++] = (uint8_t)((bits >> 56) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 48) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 40) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 32) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 24) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 16) & 0xffu);
		b->data[b->len++] = (uint8_t)((bits >> 8) & 0xffu);
		b->data[b->len++] = (uint8_t)(bits & 0xffu);
	}
}

static void csg_bin_bytes(csg_bin_buf_t *b, const uint8_t *src, size_t n) {
	if (n == 0u) return;
	if (csg_bin_reserve(b, n)) {
		memcpy(b->data + b->len, src, n);
		b->len += n;
	}
}

/* Return valid UTF-8 prefix length <= max_len, never splitting a multi-byte sequence. */
static size_t csg_bin_utf8_write(csg_bin_buf_t *b, const char *s, size_t max_len) {
	if (!s || max_len == 0u) return 0u;
	size_t slen = strlen(s);
	size_t i = 0u;
	size_t written = 0u;
	while (i < slen && written < max_len) {
		uint8_t c0 = (uint8_t)s[i];
		if (c0 < 0x80u) {
			csg_bin_u8(b, c0);
			i += 1u;
			written += 1u;
		} else if ((c0 & 0xE0u) == 0xC0u && i + 1u < slen) {
			uint8_t c1 = (uint8_t)s[i + 1u];
			if ((c1 & 0xC0u) == 0x80u && c0 >= 0xC2u) {
				if (written + 2u > max_len) break;
				csg_bin_u8(b, c0);
				csg_bin_u8(b, c1);
				i += 2u;
				written += 2u;
			} else {
				csg_bin_u8(b, '?');
				i += 1u;
				written += 1u;
			}
		} else if ((c0 & 0xF0u) == 0xE0u && i + 2u < slen) {
			uint8_t c1 = (uint8_t)s[i + 1u];
			uint8_t c2 = (uint8_t)s[i + 2u];
			bool valid = ((c1 & 0xC0u) == 0x80u && (c2 & 0xC0u) == 0x80u) &&
			             !(c0 == 0xE0u && c1 < 0xA0u) &&
			             !(c0 == 0xEDu && c1 >= 0xA0u);
			if (valid) {
				if (written + 3u > max_len) break;
				csg_bin_u8(b, c0);
				csg_bin_u8(b, c1);
				csg_bin_u8(b, c2);
				i += 3u;
				written += 3u;
			} else {
				csg_bin_u8(b, '?');
				i += 1u;
				written += 1u;
			}
		} else if ((c0 & 0xF8u) == 0xF0u && i + 3u < slen) {
			uint8_t c1 = (uint8_t)s[i + 1u];
			uint8_t c2 = (uint8_t)s[i + 2u];
			uint8_t c3 = (uint8_t)s[i + 3u];
			bool valid = ((c1 & 0xC0u) == 0x80u && (c2 & 0xC0u) == 0x80u && (c3 & 0xC0u) == 0x80u) &&
			             !(c0 == 0xF0u && c1 < 0x90u) &&
			             !(c0 == 0xF4u && c1 >= 0x90u) &&
			             (c0 <= 0xF4u);
			if (valid) {
				if (written + 4u > max_len) break;
				csg_bin_u8(b, c0);
				csg_bin_u8(b, c1);
				csg_bin_u8(b, c2);
				csg_bin_u8(b, c3);
				i += 4u;
				written += 4u;
			} else {
				csg_bin_u8(b, '?');
				i += 1u;
				written += 1u;
			}
		} else {
			csg_bin_u8(b, '?');
			i += 1u;
			written += 1u;
		}
	}
	return written;
}

static void csg_bin_patch_u16(csg_bin_buf_t *b, size_t off, uint16_t v) {
	if (!b->oom && off + 2u <= b->len) {
		b->data[off] = (uint8_t)((v >> 8) & 0xffu);
		b->data[off + 1u] = (uint8_t)(v & 0xffu);
	}
}

static void csg_bin_patch_u32(csg_bin_buf_t *b, size_t off, uint32_t v) {
	if (!b->oom && off + 4u <= b->len) {
		b->data[off] = (uint8_t)((v >> 24) & 0xffu);
		b->data[off + 1u] = (uint8_t)((v >> 16) & 0xffu);
		b->data[off + 2u] = (uint8_t)((v >> 8) & 0xffu);
		b->data[off + 3u] = (uint8_t)(v & 0xffu);
	}
}

static void csg_bin_str16(csg_bin_buf_t *b, const char *s) {
	size_t len_off = b->len;
	csg_bin_u16(b, 0u);
	size_t written = csg_bin_utf8_write(b, s ? s : "", 0xffffu);
	csg_bin_patch_u16(b, len_off, (uint16_t)written);
}

static void csg_bin_str32(csg_bin_buf_t *b, const char *s) {
	size_t len_off = b->len;
	csg_bin_u32(b, 0u);
	size_t written = csg_bin_utf8_write(b, s ? s : "", 0x7fffffffu);
	csg_bin_patch_u32(b, len_off, (uint32_t)written);
}

static uint8_t csg_bin_role_code(const char *role) {
	if (!role) return 1u;
	if (strcmp(role, "user") == 0) return 0u;
	if (strcmp(role, "assistant") == 0) return 1u;
	if (strcmp(role, "tool") == 0) return 2u;
	if (strcmp(role, "system") == 0) return 3u;
	if (strcmp(role, "status") == 0) return 4u;
	if (strcmp(role, "thinking") == 0) return 5u;
	return 1u;
}

static uint8_t csg_bin_kind_code(const char *kind) {
	if (!kind || kind[0] == '\0') return 0u;
	if (strcmp(kind, "tool") == 0) return 1u;
	if (strcmp(kind, "system") == 0) return 2u;
	if (strcmp(kind, "status") == 0) return 3u;
	if (strcmp(kind, "agent_message") == 0) return 4u;
	if (strcmp(kind, "thinking") == 0) return 5u;
	return 0u;
}

static uint8_t csg_bin_step_status_code(const char *st) {
	if (!st) return 0u;
	if (strcmp(st, "pending") == 0) return 0u;
	if (strcmp(st, "in_progress") == 0) return 1u;
	if (strcmp(st, "done") == 0) return 2u;
	if (strcmp(st, "failed") == 0) return 3u;
	if (strcmp(st, "skipped") == 0) return 4u;
	return 0u;
}

static uint16_t csg_bin_clamp_u16(int v) {
	if (v <= 0) return 0u;
	if (v >= 0xffff) return 0xffffu;
	return (uint16_t)v;
}

/* Iterate top-level {...} objects in a JSON array string. Returns false when exhausted. */
static bool csg_bin_next_json_obj(const char **cursor, const char *end, char *obj_out, size_t obj_cap) {
	const char *p = *cursor;
	while (p < end && *p != '{') p++;
	if (p >= end) {
		*cursor = end;
		return false;
	}
	const char *start = p;
	int depth = 0;
	bool in_str = false;
	for (; p < end; p++) {
		if (*p == '"' && !is_json_quote_escaped(start, p)) in_str = !in_str;
		else if (!in_str) {
			if (*p == '{') depth++;
			else if (*p == '}') {
				depth--;
				if (depth == 0) {
					p++;
					break;
				}
			}
		}
	}
	*cursor = p;
	if (depth != 0) return false;
	size_t olen = (size_t)(p - start);
	if (olen >= obj_cap) olen = obj_cap - 1u;
	memcpy(obj_out, start, olen);
	obj_out[olen] = '\0';
	return true;
}

static void csg_bin_write_steps_from_json(csg_bin_buf_t *b, const char *json_arr) {
	size_t cnt_off = b->len;
	csg_bin_u16(b, 0u);
	if (!json_arr || json_arr[0] != '[') return;
	const char *p = json_arr + 1;
	const char *end = json_arr + strlen(json_arr);
	char obj[2048];
	uint16_t cnt = 0u;
	while (cnt < 0xffffu && csg_bin_next_json_obj(&p, end, obj, sizeof(obj))) {
		char st[32] = "", title[512] = "";
		extract_json_str(obj, "status", st, sizeof(st));
		extract_json_str(obj, "title", title, sizeof(title));
		csg_bin_u8(b, csg_bin_step_status_code(st));
		csg_bin_str16(b, title);
		cnt++;
	}
	csg_bin_patch_u16(b, cnt_off, cnt);
}

static void csg_bin_write_artifacts_from_json(csg_bin_buf_t *b, const char *json_arr) {
	size_t cnt_off = b->len;
	csg_bin_u16(b, 0u);
	if (!json_arr || json_arr[0] != '[') return;
	const char *p = json_arr + 1;
	const char *end = json_arr + strlen(json_arr);
	char obj[2048];
	uint16_t cnt = 0u;
	while (cnt < 0xffffu && csg_bin_next_json_obj(&p, end, obj, sizeof(obj))) {
		char title[256] = "", summary[512] = "", path[512] = "";
		extract_json_str(obj, "title", title, sizeof(title));
		if (title[0] == '\0') extract_json_str(obj, "name", title, sizeof(title));
		extract_json_str(obj, "summary", summary, sizeof(summary));
		if (summary[0] == '\0') extract_json_str(obj, "description", summary, sizeof(summary));
		extract_json_str(obj, "path", path, sizeof(path));
		if (path[0] == '\0') extract_json_str(obj, "uri", path, sizeof(path));
		csg_bin_str16(b, title);
		csg_bin_str16(b, summary);
		csg_bin_str16(b, path);
		cnt++;
	}
	csg_bin_patch_u16(b, cnt_off, cnt);
}

static void csg_bin_write_tool_calls_from_json(csg_bin_buf_t *b, const char *json_arr) {
	size_t cnt_off = b->len;
	csg_bin_u16(b, 0u);
	if (!json_arr || json_arr[0] != '[') return;
	const char *p = json_arr + 1;
	const char *end = json_arr + strlen(json_arr);
	char obj[4096];
	uint16_t cnt = 0u;
	while (cnt < 0xffffu && csg_bin_next_json_obj(&p, end, obj, sizeof(obj))) {
		char name[128] = "", summary[256] = "", command[512] = "";
		char path[384] = "", cwd[256] = "", output[2048] = "";
		int exit_code = 0, start_line = 0, end_line = 0;
		bool has_exit = false;
		extract_json_str(obj, "name", name, sizeof(name));
		extract_json_str(obj, "summary", summary, sizeof(summary));
		extract_json_str(obj, "command", command, sizeof(command));
		extract_json_str(obj, "path", path, sizeof(path));
		extract_json_str(obj, "cwd", cwd, sizeof(cwd));
		extract_json_str(obj, "output", output, sizeof(output));
		has_exit = extract_json_int(obj, "exit_code", &exit_code) || extract_json_int(obj, "exitCode", &exit_code);
		if (!extract_json_int(obj, "start_line", &start_line)) extract_json_int(obj, "startLine", &start_line);
		if (!extract_json_int(obj, "end_line", &end_line)) extract_json_int(obj, "endLine", &end_line);
		csg_bin_str16(b, name);
		csg_bin_str16(b, summary);
		csg_bin_str16(b, command);
		csg_bin_str16(b, path);
		csg_bin_str16(b, cwd);
		csg_bin_str32(b, output);
		csg_bin_u8(b, has_exit ? 1u : 0u);
		csg_bin_i32(b, has_exit ? exit_code : 0);
		csg_bin_u32(b, start_line > 0 ? (uint32_t)start_line : 0u);
		csg_bin_u32(b, end_line > 0 ? (uint32_t)end_line : 0u);
		cnt++;
	}
	csg_bin_patch_u16(b, cnt_off, cnt);
}

static void csg_bin_write_attachments_from_json(csg_bin_buf_t *b, const char *json_arr) {
	size_t cnt_off = b->len;
	csg_bin_u16(b, 0u);
	if (!json_arr || json_arr[0] != '[') return;
	const char *p = json_arr + 1;
	const char *end = json_arr + strlen(json_arr);
	char obj[2048];
	uint16_t cnt = 0u;
	while (cnt < 0xffffu && csg_bin_next_json_obj(&p, end, obj, sizeof(obj))) {
		char name[256] = "", path[512] = "", url[512] = "", mime[128] = "";
		extract_json_str(obj, "name", name, sizeof(name));
		extract_json_str(obj, "path", path, sizeof(path));
		extract_json_str(obj, "url", url, sizeof(url));
		extract_json_str(obj, "mime", mime, sizeof(mime));
		csg_bin_str16(b, name);
		csg_bin_str16(b, path);
		csg_bin_str16(b, url);
		csg_bin_str16(b, mime);
		cnt++;
	}
	csg_bin_patch_u16(b, cnt_off, cnt);
}

static void handle_thread_snapshot_bin(int cfd, const char *conv_id_in, int req_limit) {
	char conv_id[80] = "";
	swr_resolve_snapshot_conv_id(conv_id_in, conv_id, sizeof(conv_id));
	int limit = req_limit;
	if (limit <= 0) limit = 120;
	if (limit > 120) limit = 120;

	typedef struct {
		long seq;
		int step_index;
		char role[16];
		char kind[24];
		char title[96];
		bool collapsible;
		char text[16384];
		char tool_calls[4096];
		char attachments[4096];
		char artifacts[2048];
		int64_t started_at_ms;
		int64_t ended_at_ms;
		int worked_for_sec;
	} bin_turn_t;
	typedef struct {
		bin_turn_t turns[120];
		char snap_tail[1572864];
		char raw_line[65536];
		char raw_content[32768];
		char sub_buf[131072];
		char steps_buf[16384];
		char ov_buf[32768];
		char diff_buf[65536];
	} bin_scratch_t;

	bin_scratch_t *sc = (bin_scratch_t *)calloc(1u, sizeof(bin_scratch_t));
	if (!sc) {
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		return;
	}
	bin_turn_t *turns = sc->turns;

	char tpath[384];
	snprintf(tpath, sizeof(tpath),
	         "%.240s/%.80s/.system_generated/logs/transcript.jsonl",
	         get_brain_root_dir(), conv_id);

	conv_live_info_t live_info;
	lookup_conv_live_info(conv_id, &live_info);

	int turn_count = 0;
	sc->snap_tail[0] = '\0';
	FILE *f = fopen(tpath, "rb");
	if (f) {
		long fsize = -1;
		if (fseek(f, 0, SEEK_END) == 0) fsize = ftell(f);
		if (fsize < 0) fsize = 0;
		long win = (long)(sizeof(sc->snap_tail) - 1u);
		long start_off = (fsize > win) ? (fsize - win) : 0;
		size_t got = 0u;
		if (fsize > start_off && fseek(f, start_off, SEEK_SET) == 0) {
			long diff = fsize - start_off;
			size_t to_read = (diff > 0) ? (size_t)diff : 0u;
			if (to_read >= sizeof(sc->snap_tail)) to_read = sizeof(sc->snap_tail) - 1u;
			if (to_read > 0u) got = fread(sc->snap_tail, 1u, to_read, f);
		}
		sc->snap_tail[got] = '\0';
		fclose(f);

		size_t cursor = got;
		while (cursor > 0u && (sc->snap_tail[cursor - 1u] == '\n' || sc->snap_tail[cursor - 1u] == '\r')) {
			cursor--;
		}
		int64_t next_non_user_ms = 0;
		int prose_count = 0;
		int max_tool_tail_slots = (limit > 12) ? (limit - 8) : limit;
		if (max_tool_tail_slots < 4) max_tool_tail_slots = 4;
		while (cursor > 0u && turn_count < limit) {
			size_t line_end = cursor;
			size_t line_start = cursor;
			while (line_start > 0u && sc->snap_tail[line_start - 1u] != '\n') line_start--;
			if (line_start == 0u && start_off > 0) break;
			long abs_end = start_off + (long)line_end;
			size_t llen = line_end - line_start;
			if (llen > 2u) {
				size_t copy_n = llen < (sizeof(sc->raw_line) - 1u) ? llen : (sizeof(sc->raw_line) - 1u);
				memcpy(sc->raw_line, sc->snap_tail + line_start, copy_n);
				sc->raw_line[copy_n] = '\0';
				char ttype[32] = "";
				char line_cat[48] = "";
				extract_json_str(sc->raw_line, "type", ttype, sizeof(ttype));
				extract_json_str(sc->raw_line, "created_at", line_cat, sizeof(line_cat));
				int64_t line_ms = parse_iso8601_utc_ms(line_cat);
				if (strcmp(ttype, "USER_INPUT") == 0 ||
				    strcmp(ttype, "PLANNER_RESPONSE") == 0 ||
				    strcmp(ttype, "SYSTEM_MESSAGE") == 0) {
					bin_turn_t *ct = &turns[turn_count];
					memset(ct, 0, sizeof(*ct));
					ct->seq = abs_end;
					extract_json_int(sc->raw_line, "step_index", &ct->step_index);
					ct->started_at_ms = line_ms;
					ct->ended_at_ms = line_ms;
					snprintf(ct->tool_calls, sizeof(ct->tool_calls), "[]");
					snprintf(ct->attachments, sizeof(ct->attachments), "[]");
					snprintf(ct->artifacts, sizeof(ct->artifacts), "[]");
					if (strcmp(ttype, "USER_INPUT") == 0) {
						sc->raw_content[0] = '\0';
						extract_json_str(sc->raw_line, "content", sc->raw_content, sizeof(sc->raw_content));
						extract_user_attachments_json(sc->raw_content, ct->attachments, sizeof(ct->attachments));
						strip_user_request_xml(sc->raw_content, ct->text, sizeof(ct->text));
						snprintf(ct->role, sizeof(ct->role), "user");
						ct->kind[0] = '\0';
						next_non_user_ms = 0;
						if (ct->text[0] != '\0' || strcmp(ct->attachments, "[]") != 0) {
							turn_count++;
							prose_count++;
						}
					} else if (strcmp(ttype, "SYSTEM_MESSAGE") == 0) {
						sc->raw_content[0] = '\0';
						extract_json_str(sc->raw_line, "content", sc->raw_content, sizeof(sc->raw_content));
						const char *cp = strstr(sc->raw_content, "content=");
						const char *sp = strstr(sc->raw_content, "sender=");
						bool is_self_task = (strstr(sc->raw_content, "/task-") != NULL && strstr(sc->raw_content, "Task id \"") != NULL);
						bool is_agent_msg = false;
						char sender_lbl[64] = "";
						if (cp && sp && !is_self_task &&
						    strncmp(sp + 7, "system", 6) != 0 &&
						    strstr(cp, "[swarm]") == NULL) {
							const char *ss = sp + 7;
							size_t sw = 0u;
							while (*ss && *ss != ' ' && *ss != '\n' && *ss != '\r' && sw + 1u < sizeof(sender_lbl)) {
								sender_lbl[sw++] = *ss++;
							}
							sender_lbl[sw] = '\0';
							if (sender_lbl[0] != '\0') is_agent_msg = true;
						} else if (cp && strncmp(cp + 8, "Message from ", 13) == 0) {
							is_agent_msg = true;
							snprintf(sender_lbl, sizeof(sender_lbl), "agent");
						}
						if (is_agent_msg && cp) {
							cp += 8;
							const char *cend = strstr(cp, "</SYSTEM_MESSAGE>");
							size_t clen = cend ? (size_t)(cend - cp) : strlen(cp);
							while (clen > 0u && (cp[clen - 1u] == '\n' || cp[clen - 1u] == '\r' || cp[clen - 1u] == ' ')) clen--;
							if (clen >= sizeof(ct->text)) clen = sizeof(ct->text) - 1u;
							if (clen > 0u) {
								memcpy(ct->text, cp, clen);
								ct->text[clen] = '\0';
								snprintf(ct->role, sizeof(ct->role), "system");
								snprintf(ct->kind, sizeof(ct->kind), "agent_message");
								snprintf(ct->title, sizeof(ct->title), "Message from %.40s", sender_lbl);
								ct->collapsible = true;
								if (prose_count > 0 || turn_count < max_tool_tail_slots) turn_count++;
							}
						} else if (cp && strstr(sc->raw_content, "sender=system") != NULL &&
						    strstr(cp, "[swarm]") == NULL &&
						    strstr(cp, "Task id \"") == NULL &&
						    (strstr(cp, "[EDGE HTTP") != NULL ||
						     strstr(cp, "[CI ") != NULL ||
						     strstr(cp, "[SCHEDULE") != NULL ||
						     strstr(cp, "cron") != NULL)) {
							cp += 8;
							const char *cend = strstr(cp, "</SYSTEM_MESSAGE>");
							size_t clen = cend ? (size_t)(cend - cp) : strlen(cp);
							while (clen > 0u && (cp[clen - 1u] == '\n' || cp[clen - 1u] == '\r' || cp[clen - 1u] == ' ')) clen--;
							if (clen >= sizeof(ct->text)) clen = sizeof(ct->text) - 1u;
							if (clen > 0u) {
								memcpy(ct->text, cp, clen);
								ct->text[clen] = '\0';
								snprintf(ct->role, sizeof(ct->role), "status");
								snprintf(ct->kind, sizeof(ct->kind), "status");
								ct->collapsible = true;
								if (strstr(ct->text, "[EDGE HTTP") != NULL) snprintf(ct->title, sizeof(ct->title), "Edge Uptime");
								else if (strstr(ct->text, "[CI ") != NULL) snprintf(ct->title, sizeof(ct->title), "CI Watchdog");
								else snprintf(ct->title, sizeof(ct->title), "Scheduled Task");
								if (prose_count > 0 || turn_count < max_tool_tail_slots) turn_count++;
							}
						}
					} else {
						snprintf(ct->role, sizeof(ct->role), "assistant");
						extract_json_str(sc->raw_line, "content", ct->text, sizeof(ct->text));
						extract_tool_call_names_json(sc->raw_line, ct->tool_calls, sizeof(ct->tool_calls));
						extract_turn_artifacts_json(sc->raw_line, conv_id, ct->artifacts, sizeof(ct->artifacts));
						if (line_ms > 0 && next_non_user_ms > line_ms) {
							ct->ended_at_ms = next_non_user_ms;
							int dsec = (int)(((ct->ended_at_ms - ct->started_at_ms) + 500LL) / 1000LL);
							ct->worked_for_sec = dsec > 0 ? dsec : 1;
						}
						if (line_ms > 0) next_non_user_ms = line_ms;
						if (ct->text[0] != '\0') {
							ct->kind[0] = '\0';
						} else if (strcmp(ct->tool_calls, "[]") != 0) {
							snprintf(ct->kind, sizeof(ct->kind), "tool");
							snprintf(ct->title, sizeof(ct->title), "Tool execution");
							ct->collapsible = true;
						}
						bool is_tool_only = (ct->text[0] == '\0' && strcmp(ct->tool_calls, "[]") != 0);
						if (is_tool_only && prose_count == 0 && turn_count >= max_tool_tail_slots) {
							bin_turn_t *oldest_tool = &turns[turn_count - 1];
							if (line_ms > 0 && (oldest_tool->started_at_ms == 0 || line_ms < oldest_tool->started_at_ms)) {
								oldest_tool->started_at_ms = line_ms;
								if (oldest_tool->ended_at_ms > oldest_tool->started_at_ms) {
									int dsec = (int)(((oldest_tool->ended_at_ms - oldest_tool->started_at_ms) + 500LL) / 1000LL);
									oldest_tool->worked_for_sec = dsec > 0 ? dsec : 1;
								}
							}
						} else if (ct->text[0] != '\0' || strcmp(ct->tool_calls, "[]") != 0) {
							if (ct->text[0] != '\0') prose_count++;
							turn_count++;
						}
					}
				} else if (line_ms > 0 && next_non_user_ms == 0) {
					next_non_user_ms = line_ms;
				}
			}
			cursor = (line_start > 0u) ? (line_start - 1u) : 0u;
		}
		for (int i = turn_count - 1; i >= 0; ) {
			if (strcmp(turns[i].role, "assistant") == 0 && turns[i].text[0] == '\0' && strcmp(turns[i].tool_calls, "[]") != 0) {
				int g_first = i, g_last = i;
				while (g_last - 1 >= 0 &&
				       strcmp(turns[g_last - 1].role, "assistant") == 0 &&
				       turns[g_last - 1].text[0] == '\0' &&
				       strcmp(turns[g_last - 1].tool_calls, "[]") != 0) {
					g_last--;
				}
				int64_t g_start = turns[g_first].started_at_ms;
				int64_t g_end = turns[g_last].ended_at_ms;
				if (g_last - 1 >= 0 && strcmp(turns[g_last - 1].role, "assistant") == 0 && turns[g_last - 1].started_at_ms > g_end) {
					g_end = turns[g_last - 1].started_at_ms;
				}
				if (g_start > 0 && g_end > g_start) {
					int g_sec = (int)(((g_end - g_start) + 500LL) / 1000LL);
					if (g_sec < 1) g_sec = 1;
					for (int k = g_first; k >= g_last; k--) turns[k].worked_for_sec = g_sec;
				}
				i = g_last - 1;
			} else {
				i--;
			}
		}
	}

	sc->ov_buf[0] = '\0';
	swr_get_overview_json(conv_id, sc->ov_buf, sizeof(sc->ov_buf));
	int ov_run_sub = live_info.subagents_running;
	int ov_wait_sub = 0, ov_act_goals = 0, ov_bg_cnt = 0, ov_run_timers = 0;
	char ov_status_sum[256] = "";
	if (sc->ov_buf[0] != '\0') {
		int tmp_sub = 0;
		extract_json_int(sc->ov_buf, "running_subagents_count", &tmp_sub);
		if (tmp_sub > ov_run_sub) ov_run_sub = tmp_sub;
		extract_json_int(sc->ov_buf, "waiting_subagents_count", &ov_wait_sub);
		extract_json_int(sc->ov_buf, "active_goals_count", &ov_act_goals);
		extract_json_int(sc->ov_buf, "background_tasks_count", &ov_bg_cnt);
		extract_json_int(sc->ov_buf, "running_timers_count", &ov_run_timers);
		extract_json_str(sc->ov_buf, "status_summary", ov_status_sum, sizeof(ov_status_sum));
	}

	/* Diff totals */
	bool has_diff = false;
	uint32_t diff_files = 0u, diff_add = 0u, diff_del = 0u;
	sc->diff_buf[0] = '\0';
	size_t dlen = swr_render_diff_for_overview(conv_id, sc->diff_buf, sizeof(sc->diff_buf));
	if (dlen > 2u) {
		int fc = 0, fa = 0, fd = 0;
		extract_json_int(sc->diff_buf, "file_count", &fc);
		extract_json_int(sc->diff_buf, "total_additions", &fa);
		extract_json_int(sc->diff_buf, "total_deletions", &fd);
		if (fc > 0 || fa > 0 || fd > 0) {
			has_diff = true;
			diff_files = fc > 0 ? (uint32_t)fc : 0u;
			diff_add = fa > 0 ? (uint32_t)fa : 0u;
			diff_del = fd > 0 ? (uint32_t)fd : 0u;
		}
	}

	/* Artifacts & update_steps */
	sc->sub_buf[0] = '\0';
	render_conv_artifacts_json(conv_id, sc->sub_buf, sizeof(sc->sub_buf));
	sc->steps_buf[0] = '\0';
	extract_latest_update_steps_json(sc->snap_tail, strlen(sc->snap_tail), sc->steps_buf, sizeof(sc->steps_buf));

	/* 1. Encode CSGS v1 (status card wire format) */
	csg_bin_buf_t status_b;
	csg_bin_init(&status_b, 256u);
	csg_bin_u8(&status_b, 0x43u); /* C */
	csg_bin_u8(&status_b, 0x53u); /* S */
	csg_bin_u8(&status_b, 0x47u); /* G */
	csg_bin_u8(&status_b, 0x53u); /* S */
	csg_bin_u8(&status_b, 1u);    /* version */
	csg_bin_u8(&status_b, live_info.is_running ? 0x01u : 0x00u);
	csg_bin_u16(&status_b, csg_bin_clamp_u16(ov_run_timers));
	csg_bin_u16(&status_b, csg_bin_clamp_u16(ov_run_sub));
	csg_bin_u16(&status_b, csg_bin_clamp_u16(ov_bg_cnt));
	csg_bin_u16(&status_b, csg_bin_clamp_u16(ov_act_goals));
	csg_bin_u16(&status_b, 0u);   /* blockedSubagents */
	csg_bin_u16(&status_b, csg_bin_clamp_u16(ov_wait_sub));
	csg_bin_str16(&status_b, live_info.focus);
	csg_bin_str16(&status_b, ""); /* elapsed */
	csg_bin_str16(&status_b, ov_status_sum[0] ? ov_status_sum : live_info.status_message);

	/* 2. Encode CSGT v1 (chat thread turns wire format) */
	csg_bin_buf_t thread_b;
	csg_bin_init(&thread_b, 4096u);
	csg_bin_u8(&thread_b, 0x43u); /* C */
	csg_bin_u8(&thread_b, 0x53u); /* S */
	csg_bin_u8(&thread_b, 0x47u); /* G */
	csg_bin_u8(&thread_b, 0x54u); /* T */
	csg_bin_u8(&thread_b, 1u);    /* version */
	uint8_t t_flags = 0u;
	if (live_info.is_running) t_flags |= 0x01u;
	if (has_diff) t_flags |= 0x02u;
	csg_bin_u8(&thread_b, t_flags);
	csg_bin_i32(&thread_b, live_info.is_running && turn_count > 0 ? (int32_t)(turn_count - 1) : -1);
	csg_bin_str16(&thread_b, conv_id);
	csg_bin_str16(&thread_b, live_info.focus[0] ? live_info.focus : live_info.status_message);
	csg_bin_str16(&thread_b, ""); /* runningElapsed */
	if (has_diff) {
		csg_bin_u32(&thread_b, diff_files);
		csg_bin_u32(&thread_b, diff_add);
		csg_bin_u32(&thread_b, diff_del);
	}
	csg_bin_write_steps_from_json(&thread_b, sc->steps_buf);
	csg_bin_write_artifacts_from_json(&thread_b, sc->sub_buf);
	csg_bin_u32(&thread_b, (uint32_t)turn_count);
	for (int i = turn_count - 1; i >= 0; i--) {
		const bin_turn_t *ct = &turns[i];
		csg_bin_u8(&thread_b, csg_bin_role_code(ct->role));
		csg_bin_u8(&thread_b, csg_bin_kind_code(ct->kind));
		csg_bin_u8(&thread_b, ct->collapsible ? 0x01u : 0x00u);
		csg_bin_u32(&thread_b, ct->step_index > 0 ? (uint32_t)ct->step_index : 0u);
		csg_bin_u32(&thread_b, ct->seq > 0 ? (uint32_t)ct->seq : 0u);
		csg_bin_u32(&thread_b, ct->worked_for_sec > 0 ? (uint32_t)ct->worked_for_sec : 0u);
		csg_bin_f64(&thread_b, (double)ct->started_at_ms);
		csg_bin_str16(&thread_b, ct->title);
		csg_bin_str32(&thread_b, ct->text);
		csg_bin_write_tool_calls_from_json(&thread_b, ct->tool_calls);
		csg_bin_write_attachments_from_json(&thread_b, ct->attachments);
		csg_bin_write_artifacts_from_json(&thread_b, ct->artifacts);
	}

	/* 3. Frame CSGB v1 envelope: [CSGB][ver=1][flags=0][status_len u32be][thread_len u32be][status][thread] */
	csg_bin_buf_t frame;
	csg_bin_init(&frame, 14u + status_b.len + thread_b.len);
	csg_bin_u8(&frame, 0x43u); /* C */
	csg_bin_u8(&frame, 0x53u); /* S */
	csg_bin_u8(&frame, 0x47u); /* G */
	csg_bin_u8(&frame, 0x42u); /* B */
	csg_bin_u8(&frame, 1u);    /* envelope version */
	csg_bin_u8(&frame, 0u);    /* reserved flags */
	csg_bin_u32(&frame, (uint32_t)status_b.len);
	csg_bin_u32(&frame, (uint32_t)thread_b.len);
	csg_bin_bytes(&frame, status_b.data, status_b.len);
	csg_bin_bytes(&frame, thread_b.data, thread_b.len);

	if (status_b.oom || thread_b.oom || frame.oom) {
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
	} else {
		send_http(cfd, 200, "OK", "application/octet-stream", frame.data, frame.len);
	}

	csg_bin_free(&frame);
	csg_bin_free(&thread_b);
	csg_bin_free(&status_b);
	free(sc);
}

static void handle_thread_snapshot(int cfd, const char *conv_id_in, int req_limit) {
	swr_serve_thread_snapshot(cfd, conv_id_in, req_limit);
}

static size_t render_schedules_json(char *out, size_t cap) {
	size_t pos = (size_t)snprintf(out, cap, "{\"ok\":true,\"schedules\":[");
	uint32_t count = 0u;
	for (size_t i = 0u; i < g_schedules_len && pos + 512u < cap; i++) {
		if (!g_schedules[i].active) continue;
		char ecron[96], eprompt[384];
		json_escape_into(g_schedules[i].cron, ecron, sizeof(ecron));
		json_escape_into(g_schedules[i].prompt, eprompt, sizeof(eprompt));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"cron\":\"%s\",\"duration_seconds\":%d,"
			"\"prompt\":\"%s\",\"is_daemon\":%s,\"status\":\"%s\",\"created_at\":%llu}",
			count ? "," : "", g_schedules[i].id, ecron, g_schedules[i].duration_seconds,
			eprompt, g_schedules[i].is_daemon ? "true" : "false",
			g_schedules[i].status, (unsigned long long)g_schedules[i].created_at
		));
		count++;
	}
	if (pos + 24u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "],\"count\":%u}", count));
	}
	return pos;
}

static csg_connect_status_t ls_batch_delegate_cb(
	void *ud,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	return (csg_connect_status_t)csg_ls_batch1_dispatch(
		(csg_ls_rpc_ctx_t *)ud, rpc_path, req_buf, req_len, resp_buf, resp_cap, resp_len_out
	);
}

static pthread_mutex_t g_daemon_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_mutex_t g_pool_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t  g_pool_cv = PTHREAD_COND_INITIALIZER;

#define CSG_POOL_WORKERS 32
#define CSG_POOL_QMAX    512
#define CSG_MAX_LOCKED_WAITERS 24

static _Atomic int g_locked_waiters = 0;

static int g_pool_q[CSG_POOL_QMAX];
static int g_pool_head = 0;
static int g_pool_tail = 0;
static int g_pool_cnt = 0;
static bool g_pool_shutdown = false;

static void pool_push_fd(int cfd) {
	pthread_mutex_lock(&g_pool_mu);
	if (g_pool_cnt < CSG_POOL_QMAX) {
		g_pool_q[g_pool_tail] = cfd;
		g_pool_tail = (g_pool_tail + 1) % CSG_POOL_QMAX;
		g_pool_cnt++;
		pthread_cond_signal(&g_pool_cv);
	} else {
		close(cfd);
	}
	pthread_mutex_unlock(&g_pool_mu);
}

static int pool_pop_fd(void) {
	pthread_mutex_lock(&g_pool_mu);
	while (g_pool_cnt == 0 && !g_pool_shutdown) {
		pthread_cond_wait(&g_pool_cv, &g_pool_mu);
	}
	if (g_pool_cnt == 0) {
		pthread_mutex_unlock(&g_pool_mu);
		return -1;
	}
	int cfd = g_pool_q[g_pool_head];
	g_pool_head = (g_pool_head + 1) % CSG_POOL_QMAX;
	g_pool_cnt--;
	pthread_mutex_unlock(&g_pool_mu);
	return cfd;
}

static int resolve_attachment_path(const char *p_dec, char *resolved, size_t cap) {
	if (!p_dec || p_dec[0] == '\0' || !resolved || cap < PATH_MAX) return 403;
	if (strstr(p_dec, "..") != NULL) return 403;
	for (size_t i = 0u; p_dec[i] != '\0'; i++) {
		unsigned char c = (unsigned char)p_dec[i];
		if (c < 0x20u || c == 0x7fu) return 403;
	}
	const char *brain_root_raw = get_brain_root_dir();
	char brain_root[PATH_MAX];
	if (realpath(brain_root_raw, brain_root) == NULL) {
		snprintf(brain_root, sizeof(brain_root), "%s", brain_root_raw);
	}
	size_t broot_len = strlen(brain_root);
	while (broot_len > 1u && brain_root[broot_len - 1u] == '/') {
		brain_root[--broot_len] = '\0';
	}
	char candidate[PATH_MAX];
	if (strncmp(p_dec, "brain/", 6u) == 0) {
		int n = snprintf(candidate, sizeof(candidate), "%s/%s", brain_root, p_dec + 6u);
		if (n <= 0 || (size_t)n >= sizeof(candidate)) return 403;
	} else if (p_dec[0] == '/') {
		snprintf(candidate, sizeof(candidate), "%s", p_dec);
	} else {
		int n = snprintf(candidate, sizeof(candidate), "%s/%s", brain_root, p_dec);
		if (n <= 0 || (size_t)n >= sizeof(candidate)) return 403;
	}
	if (realpath(candidate, resolved) == NULL) return 404;
	if (strncmp(resolved, brain_root, broot_len) != 0 || resolved[broot_len] != '/') {
		return 403;
	}
	return 200;
}

static csg_mcp_client_t   g_main_mcp;
static csg_orch_rpc_ctx_t g_main_rpc_ctx;
static csg_hook_bus_t        g_hook_bus;
static csg_hook_plugin_mgr_t g_hook_plugins;
static pthread_mutex_t       g_hook_bus_mu = PTHREAD_MUTEX_INITIALIZER;
static _Atomic uint32_t      g_hook_stat_counts[CSG_HOOK_SLOT_COUNT];
static _Atomic uint64_t      g_hook_stat_dispatches[CSG_HOOK_SLOT_COUNT];
static _Atomic uint64_t      g_hook_stat_invocations[CSG_HOOK_SLOT_COUNT];
static _Atomic uint64_t      g_hook_stat_blocks[CSG_HOOK_SLOT_COUNT];

static void sync_hook_slot_atomics_locked(void) {
	for (unsigned int i = 0u; i < (unsigned int)CSG_HOOK_SLOT_COUNT; i++) {
		csg_hook_slot_t slot = (csg_hook_slot_t)i;
		uint64_t d = 0u, inv = 0u, blk = 0u;
		(void)csg_hook_slot_stats(&g_hook_bus, slot, &d, &inv, &blk);
		atomic_store_explicit(&g_hook_stat_dispatches[i], d, memory_order_relaxed);
		atomic_store_explicit(&g_hook_stat_invocations[i], inv, memory_order_relaxed);
		atomic_store_explicit(&g_hook_stat_blocks[i], blk, memory_order_relaxed);
		atomic_store_explicit(&g_hook_stat_counts[i], csg_hook_slot_count(&g_hook_bus, slot), memory_order_relaxed);
	}
}

static bool hook_slot_from_name(const char *s, csg_hook_slot_t *out_slot) {
	if (!s || !out_slot || s[0] == '\0') return false;
	for (unsigned int i = 0u; i < (unsigned int)CSG_HOOK_SLOT_COUNT; i++) {
		csg_hook_slot_t slot = (csg_hook_slot_t)i;
		const char *nm = csg_hook_slot_name(slot);
		if (nm && strcasecmp(s, nm) == 0) {
			*out_slot = slot;
			return true;
		}
	}
	if (s[1] == '\0' && s[0] >= '0' && s[0] < (char)('0' + CSG_HOOK_SLOT_COUNT)) {
		*out_slot = (csg_hook_slot_t)(s[0] - '0');
		return true;
	}
	return false;
}

static bool hook_verdict_from_name(const char *s, csg_hook_verdict_t *out_verdict) {
	if (!s || !out_verdict || s[0] == '\0') return false;
	if (strcasecmp(s, "pass") == 0) {
		*out_verdict = CSG_HOOK_PASS;
		return true;
	}
	if (strcasecmp(s, "stop") == 0) {
		*out_verdict = CSG_HOOK_STOP;
		return true;
	}
	if (strcasecmp(s, "block") == 0) {
		*out_verdict = CSG_HOOK_BLOCK;
		return true;
	}
	return false;
}

static bool hook_plugin_path_allowed(
	const char *raw_path,
	char *resolved_out,
	size_t resolved_cap,
	const char **err_out
) {
	if (!raw_path || raw_path[0] == '\0' || !resolved_out || resolved_cap == 0u) {
		if (err_out) *err_out = "missing_plugin_path";
		return false;
	}
	if (strstr(raw_path, "..") != NULL) {
		if (err_out) *err_out = "path_traversal_rejected";
		return false;
	}

	char allow_dir_buf[PATH_MAX];
	const char *env_dir = getenv("CSG_HOOK_PLUGIN_DIR");
	if (env_dir && env_dir[0] != '\0') {
		if (env_dir[0] != '/') {
			if (err_out) *err_out = "invalid_plugin_allowlist_dir";
			return false;
		}
		int n = snprintf(allow_dir_buf, sizeof(allow_dir_buf), "%s", env_dir);
		if (n <= 0 || (size_t)n >= sizeof(allow_dir_buf)) {
			if (err_out) *err_out = "allowlist_dir_too_long";
			return false;
		}
	} else {
		const char *home = getenv("HOME");
		if (!home || home[0] != '/') {
			if (err_out) *err_out = "home_unset";
			return false;
		}
		int n = snprintf(allow_dir_buf, sizeof(allow_dir_buf), "%s/.config/darkmatter/plugins", home);
		if (n <= 0 || (size_t)n >= sizeof(allow_dir_buf)) {
			if (err_out) *err_out = "allowlist_dir_too_long";
			return false;
		}
	}

	char allow_real[PATH_MAX];
	if (realpath(allow_dir_buf, allow_real) == NULL) {
		if (err_out) *err_out = "plugin_allowlist_dir_missing";
		return false;
	}

	char cand[PATH_MAX];
	if (raw_path[0] == '/') {
		int n = snprintf(cand, sizeof(cand), "%s", raw_path);
		if (n <= 0 || (size_t)n >= sizeof(cand)) {
			if (err_out) *err_out = "plugin_path_too_long";
			return false;
		}
	} else {
		int n = snprintf(cand, sizeof(cand), "%s/%s", allow_real, raw_path);
		if (n <= 0 || (size_t)n >= sizeof(cand)) {
			if (err_out) *err_out = "plugin_path_too_long";
			return false;
		}
	}

	char file_real[PATH_MAX];
	if (realpath(cand, file_real) == NULL) {
		/* Reject absolute paths outside allowlist cleanly even if target does not exist. */
		if (raw_path[0] == '/') {
			size_t adir_len = strlen(allow_real);
			if (strncmp(raw_path, allow_real, adir_len) != 0 || raw_path[adir_len] != '/') {
				if (err_out) *err_out = "plugin_path_outside_allowlist";
				return false;
			}
		}
		if (err_out) *err_out = "plugin_file_not_found";
		return false;
	}

	size_t dir_len = strlen(allow_real);
	if (strncmp(file_real, allow_real, dir_len) != 0 || file_real[dir_len] != '/') {
		if (err_out) *err_out = "plugin_path_outside_allowlist";
		return false;
	}

	size_t flen = strlen(file_real);
	if (flen < 4u || strcmp(file_real + flen - 3u, ".so") != 0) {
		if (err_out) *err_out = "plugin_must_be_so";
		return false;
	}
	if (flen >= resolved_cap) {
		if (err_out) *err_out = "plugin_path_too_long";
		return false;
	}
	memcpy(resolved_out, file_real, flen + 1u);
	return true;
}

static csg_hook_verdict_t daemon_hook_dispatch(csg_hook_slot_t slot, csg_hook_ctx_t *ctx) {
	if ((unsigned int)slot >= (unsigned int)CSG_HOOK_SLOT_COUNT || !ctx) {
		return CSG_HOOK_PASS;
	}
	if (atomic_load_explicit(&g_hook_stat_counts[slot], memory_order_relaxed) == 0u) {
		atomic_fetch_add_explicit(&g_hook_stat_dispatches[slot], 1u, memory_order_relaxed);
		ctx->slot = slot;
		ctx->verdict = CSG_HOOK_PASS;
		ctx->handlers_run = 0u;
		return CSG_HOOK_PASS;
	}
	pthread_mutex_lock(&g_hook_bus_mu);
	csg_hook_verdict_t v = csg_hook_dispatch(&g_hook_bus, slot, ctx);
	uint64_t d = 0u, inv = 0u, blk = 0u;
	(void)csg_hook_slot_stats(&g_hook_bus, slot, &d, &inv, &blk);
	atomic_store_explicit(&g_hook_stat_dispatches[slot], d, memory_order_relaxed);
	atomic_store_explicit(&g_hook_stat_invocations[slot], inv, memory_order_relaxed);
	atomic_store_explicit(&g_hook_stat_blocks[slot], blk, memory_order_relaxed);
	atomic_store_explicit(&g_hook_stat_counts[slot], csg_hook_slot_count(&g_hook_bus, slot), memory_order_relaxed);
	pthread_mutex_unlock(&g_hook_bus_mu);
	return v;
}

static void send_hooks_json(int cfd) {
	char out[8192];
	size_t pos = 0u;
	uint64_t total_handlers = 0u;
	uint64_t total_dispatches = 0u;
	uint32_t plugin_count = 0u;
	uint32_t rule_count = 0u;
	uint32_t emitted = 0u;

	pthread_mutex_lock(&g_hook_bus_mu);
	plugin_count = csg_hook_plugin_count(&g_hook_plugins);
	rule_count = csg_hook_rule_count(&g_hook_plugins);
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(
		out + pos, sizeof(out) - pos,
		"{\"ok\":true,\"plugin_count\":%u,\"rule_count\":%u,\"plugins\":[",
		plugin_count, rule_count
	));
	for (uint32_t i = 0u; i < CSG_HOOK_MAX_PLUGINS && pos + 512u < sizeof(out); i++) {
		const csg_hook_plugin_record_t *rec = &g_hook_plugins.plugins[i];
		if (!rec->active) continue;
		char ename[128], ever[64], epath[512];
		json_escape_into(rec->name, ename, sizeof(ename));
		json_escape_into(rec->version, ever, sizeof(ever));
		json_escape_into(rec->path, epath, sizeof(epath));
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"plugin_id\":%u,\"name\":\"%s\",\"version\":\"%s\",\"abi_version\":%u,"
			"\"hook_count\":%u,\"rule_count\":%u,\"path\":\"%s\"}",
			emitted ? "," : "", rec->plugin_id, ename, ever, rec->abi_version,
			rec->hook_count, rec->rule_count, epath
		));
		emitted++;
	}
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(out + pos, sizeof(out) - pos, "],\"rules\":["));
	emitted = 0u;
	for (uint32_t i = 0u; i < CSG_HOOK_MAX_RULES && pos + 512u < sizeof(out); i++) {
		const csg_hook_rule_entry_t *r = &g_hook_plugins.rules[i];
		if (!r->active) continue;
		char ename[128], emeth[128], ekey[128], eval[512];
		json_escape_into(r->name, ename, sizeof(ename));
		json_escape_into(r->method, emeth, sizeof(emeth));
		json_escape_into(r->key, ekey, sizeof(ekey));
		json_escape_into(r->value, eval, sizeof(eval));
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"rule_id\":%u,\"slot\":\"%s\",\"kind\":\"%s\",\"name\":\"%s\","
			"\"method\":\"%s\",\"key\":\"%s\",\"value\":\"%s\",\"priority\":%d,"
			"\"owner_plugin_id\":%u,\"hits\":%llu}",
			emitted ? "," : "", r->rule_id, csg_hook_slot_name(r->slot),
			csg_hook_rule_kind_name(r->kind), ename, emeth, ekey, eval,
			(int)r->priority, r->owner_plugin_id, (unsigned long long)r->hit_count
		));
		emitted++;
	}
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(out + pos, sizeof(out) - pos, "],\"slots\":["));
	for (unsigned int i = 0u; i < (unsigned int)CSG_HOOK_SLOT_COUNT; i++) {
		csg_hook_slot_t slot = (csg_hook_slot_t)i;
		uint32_t cnt = csg_hook_slot_count(&g_hook_bus, slot);
		uint64_t dis = 0u, inv = 0u, blk = 0u;
		(void)csg_hook_slot_stats(&g_hook_bus, slot, &dis, &inv, &blk);
		uint64_t adis = atomic_load_explicit(&g_hook_stat_dispatches[i], memory_order_relaxed);
		if (adis > dis) dis = adis;
		total_handlers += cnt;
		total_dispatches += dis;
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"slot\":\"%s\",\"handlers\":%u,\"dispatches\":%llu,\"invocations\":%llu,\"blocks\":%llu}",
			i ? "," : "", csg_hook_slot_name(slot), cnt,
			(unsigned long long)dis, (unsigned long long)inv, (unsigned long long)blk
		));
	}
	pthread_mutex_unlock(&g_hook_bus_mu);
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(
		out + pos, sizeof(out) - pos,
		"],\"slot_count\":%u,\"total_handlers\":%llu,\"total_dispatches\":%llu}",
		(unsigned int)CSG_HOOK_SLOT_COUNT,
		(unsigned long long)total_handlers,
		(unsigned long long)total_dispatches
	));
	send_json(cfd, 200, "OK", out);
}

static bool accept_prefers_html(const char *req_buf) {
	if (!req_buf) return false;
	char accept_hdr[256] = "";
	if (!extract_http_header(req_buf, "Accept", accept_hdr, sizeof(accept_hdr))) return false;
	return strstr(accept_hdr, "text/html") != NULL;
}

static const char *csg_resolve_jetski_root(void) {
	/* Intentionally shared resolved-path cache, protected by s_home_jetski_mu. */
	static pthread_mutex_t s_home_jetski_mu = PTHREAD_MUTEX_INITIALIZER;
	static char s_home_jetski[1024];
	const char *env_root = getenv("CSG_JETSKI_ROOT");
	if (env_root && env_root[0] != '\0') return env_root;
	struct stat st;
	const char *home = getenv("HOME");
	if (home && home[0] != '\0') {
		pthread_mutex_lock(&s_home_jetski_mu);
		if (s_home_jetski[0] == '\0') {
			int hn = snprintf(s_home_jetski, sizeof(s_home_jetski), "%s/.local/share/darkmatter/jetski-full", home);
			if (hn <= 0 || (size_t)hn >= sizeof(s_home_jetski)) {
				s_home_jetski[0] = '\0';
			}
		}
		if (s_home_jetski[0] != '\0') {
			char idx_path[1088];
			int in = snprintf(idx_path, sizeof(idx_path), "%s/index.html", s_home_jetski);
			if (in > 0 && (size_t)in < sizeof(idx_path) && stat(idx_path, &st) == 0 && S_ISREG(st.st_mode)) {
				pthread_mutex_unlock(&s_home_jetski_mu);
				return s_home_jetski;
			}
		}
		pthread_mutex_unlock(&s_home_jetski_mu);
	}
	if (stat("/home/dev/.local/share/darkmatter/jetski-full/index.html", &st) == 0 && S_ISREG(st.st_mode)) {
		return "/home/dev/.local/share/darkmatter/jetski-full";
	}
	return NULL;
}

static const char *csg_resolve_patch_dir(void) {
	/* Intentionally shared resolved-path cache, protected by s_home_patch_mu. */
	static pthread_mutex_t s_home_patch_mu = PTHREAD_MUTEX_INITIALIZER;
	static char s_home_patch[1024];
	const char *env_dir = getenv("AGY_PATCH_DIR");
	if (env_dir && env_dir[0] != '\0') return env_dir;
	struct stat st;
	const char *home = getenv("HOME");
	if (home && home[0] != '\0') {
		pthread_mutex_lock(&s_home_patch_mu);
		if (s_home_patch[0] == '\0') {
			int hn = snprintf(s_home_patch, sizeof(s_home_patch), "%s/.local/share/antigravity-patch", home);
			if (hn <= 0 || (size_t)hn >= sizeof(s_home_patch)) {
				s_home_patch[0] = '\0';
			}
		}
		if (s_home_patch[0] != '\0') {
			char js_path[1088];
			int jn = snprintf(js_path, sizeof(js_path), "%s/live.js", s_home_patch);
			if (jn > 0 && (size_t)jn < sizeof(js_path) && stat(js_path, &st) == 0 && S_ISREG(st.st_mode)) {
				pthread_mutex_unlock(&s_home_patch_mu);
				return s_home_patch;
			}
		}
		pthread_mutex_unlock(&s_home_patch_mu);
	}
	if (stat("/home/dev/.local/share/antigravity-patch/live.js", &st) == 0 && S_ISREG(st.st_mode)) {
		return "/home/dev/.local/share/antigravity-patch";
	}
	return NULL;
}

static const char *csg_resolve_web_root(void) {
	const char *env_root = getenv("CSG_WEB_ROOT");
	if (env_root && env_root[0] != '\0') return env_root;
	const char *jetski = csg_resolve_jetski_root();
	if (jetski) return jetski;
	struct stat st;
	if (stat("/home/dev/src/CantSeeGravity/dist/web/index.html", &st) == 0 && S_ISREG(st.st_mode)) {
		return "/home/dev/src/CantSeeGravity/dist/web";
	}
	if (stat("dist/web/index.html", &st) == 0 && S_ISREG(st.st_mode)) {
		return "dist/web";
	}
	return NULL;
}

static const char *csg_static_mime_type(const char *path) {
	const char *dot = strrchr(path, '.');
	if (!dot) return "application/octet-stream";
	if (strcasecmp(dot, ".html") == 0 || strcasecmp(dot, ".htm") == 0) return "text/html; charset=utf-8";
	if (strcasecmp(dot, ".js") == 0 || strcasecmp(dot, ".mjs") == 0) return "application/javascript; charset=utf-8";
	if (strcasecmp(dot, ".css") == 0) return "text/css; charset=utf-8";
	if (strcasecmp(dot, ".wasm") == 0) return "application/wasm";
	if (strcasecmp(dot, ".json") == 0) return "application/json; charset=utf-8";
	if (strcasecmp(dot, ".svg") == 0) return "image/svg+xml";
	if (strcasecmp(dot, ".png") == 0) return "image/png";
	if (strcasecmp(dot, ".jpg") == 0 || strcasecmp(dot, ".jpeg") == 0) return "image/jpeg";
	if (strcasecmp(dot, ".gif") == 0) return "image/gif";
	if (strcasecmp(dot, ".webp") == 0) return "image/webp";
	if (strcasecmp(dot, ".ico") == 0) return "image/x-icon";
	if (strcasecmp(dot, ".mp3") == 0) return "audio/mpeg";
	if (strcasecmp(dot, ".woff2") == 0) return "font/woff2";
	if (strcasecmp(dot, ".woff") == 0) return "font/woff";
	if (strcasecmp(dot, ".ttf") == 0) return "font/ttf";
	if (strcasecmp(dot, ".txt") == 0) return "text/plain; charset=utf-8";
	return "application/octet-stream";
}

typedef struct {
	char path[1152];
	long long mtime;
	long long size;
	char tag[16];
	bool used;
} csg_asset_ver_entry_t;

static pthread_mutex_t g_ag_mod_ver_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_asset_ver_entry_t g_ag_mod_ver_cache[16];
static size_t g_ag_mod_ver_next = 0u;

typedef struct {
	char combined[32];
	char dom_bus[16];
	char theme_presets[16];
	char tab_strip[16];
	char backgrounds[16];
	char live_js[16];
	char live_css[16];
} csg_ag_mod_revs_t;

static uint32_t csg_fnv1a32_update(uint32_t h, const uint8_t *data, size_t len) {
#ifdef CSG_HAVE_ASM
	return csg_asm_fnv1a32(data, len, h);
#else
	for (size_t i = 0u; i < len; ++i) {
		h ^= (uint32_t)data[i];
		h *= 16777619u;
	}
	return h;
#endif
}

static uint32_t csg_crc32c_update(uint32_t seed, const uint8_t *data, size_t len) {
#ifdef CSG_HAVE_ASM
	return csg_asm_crc32c(data, len, seed);
#else
	uint32_t crc = ~seed;
	for (size_t i = 0u; i < len; ++i) {
		crc ^= (uint32_t)data[i];
		for (unsigned k = 0u; k < 8u; ++k) {
			uint32_t mask = (uint32_t)-(int32_t)(crc & 1u);
			crc = (crc >> 1) ^ (0x82f63b78u & mask);
		}
	}
	return ~crc;
#endif
}

static bool csg_compute_file_crc32c(const char *path, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return false;
	out[0] = '\0';
	if (!path || path[0] == '\0') {
		snprintf(out, out_cap, "00000000");
		return false;
	}
	int fd = open(path, O_RDONLY);
	if (fd < 0) {
		snprintf(out, out_cap, "00000000");
		return false;
	}
	uint32_t crc = 0u;
	uint8_t buf[32768];
	ssize_t r;
	while ((r = read(fd, buf, sizeof(buf))) > 0) {
		crc = csg_crc32c_update(crc, buf, (size_t)r);
	}
	close(fd);
	snprintf(out, out_cap, "%08x", (unsigned)crc);
	return true;
}

static bool csg_compute_file_ver(const char *path, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return false;
	out[0] = '\0';
	if (!path || path[0] == '\0') {
		snprintf(out, out_cap, "00000000");
		return false;
	}
	struct stat st;
	if (stat(path, &st) != 0 || !S_ISREG(st.st_mode)) {
		snprintf(out, out_cap, "00000000");
		return false;
	}
	long long mt = (long long)st.st_mtime;
	long long sz = (long long)st.st_size;

	pthread_mutex_lock(&g_ag_mod_ver_mu);
	for (size_t i = 0u; i < (sizeof(g_ag_mod_ver_cache) / sizeof(g_ag_mod_ver_cache[0])); ++i) {
		if (g_ag_mod_ver_cache[i].used &&
		    g_ag_mod_ver_cache[i].mtime == mt &&
		    g_ag_mod_ver_cache[i].size == sz &&
		    strcmp(g_ag_mod_ver_cache[i].path, path) == 0) {
			snprintf(out, out_cap, "%s", g_ag_mod_ver_cache[i].tag);
			pthread_mutex_unlock(&g_ag_mod_ver_mu);
			return true;
		}
	}
	pthread_mutex_unlock(&g_ag_mod_ver_mu);

	int fd = open(path, O_RDONLY);
	if (fd < 0) {
		snprintf(out, out_cap, "%08x", (unsigned)((uint32_t)mt ^ (uint32_t)sz));
		return false;
	}
	uint32_t h = 2166136261u;
	uint8_t buf[32768];
	ssize_t r;
	while ((r = read(fd, buf, sizeof(buf))) > 0) {
		h = csg_fnv1a32_update(h, buf, (size_t)r);
	}
	close(fd);
	char tag[16];
	snprintf(tag, sizeof(tag), "%08x", (unsigned)h);

	pthread_mutex_lock(&g_ag_mod_ver_mu);
	size_t slot = (sizeof(g_ag_mod_ver_cache) / sizeof(g_ag_mod_ver_cache[0]));
	for (size_t i = 0u; i < slot; ++i) {
		if (g_ag_mod_ver_cache[i].used && strcmp(g_ag_mod_ver_cache[i].path, path) == 0) {
			slot = i;
			break;
		}
	}
	if (slot == (sizeof(g_ag_mod_ver_cache) / sizeof(g_ag_mod_ver_cache[0]))) {
		slot = g_ag_mod_ver_next % (sizeof(g_ag_mod_ver_cache) / sizeof(g_ag_mod_ver_cache[0]));
		g_ag_mod_ver_next = (slot + 1u) % (sizeof(g_ag_mod_ver_cache) / sizeof(g_ag_mod_ver_cache[0]));
	}
	snprintf(g_ag_mod_ver_cache[slot].path, sizeof(g_ag_mod_ver_cache[slot].path), "%s", path);
	g_ag_mod_ver_cache[slot].mtime = mt;
	g_ag_mod_ver_cache[slot].size = sz;
	snprintf(g_ag_mod_ver_cache[slot].tag, sizeof(g_ag_mod_ver_cache[slot].tag), "%s", tag);
	g_ag_mod_ver_cache[slot].used = true;
	pthread_mutex_unlock(&g_ag_mod_ver_mu);

	snprintf(out, out_cap, "%s", tag);
	return true;
}

static bool csg_etag_matches(const char *if_none_match, const char *tag) {
	if (!if_none_match || !tag || tag[0] == '\0') return false;
	const char *p = if_none_match;
	while (*p) {
		while (*p == ' ' || *p == '\t' || *p == ',') ++p;
		if (*p == '\0') break;
		const char *end = strchr(p, ',');
		size_t tok_len = end ? (size_t)(end - p) : strlen(p);
		while (tok_len > 0u && (p[tok_len - 1u] == ' ' || p[tok_len - 1u] == '\t')) --tok_len;
		if (tok_len == 1u && p[0] == '*') return true;
		const char *s = p;
		size_t sl = tok_len;
		if (sl >= 2u && s[0] == 'W' && s[1] == '/') {
			s += 2u;
			sl -= 2u;
		}
		if (sl >= 2u && s[0] == '"' && s[sl - 1u] == '"') {
			s += 1u;
			sl -= 2u;
		}
		if (sl >= 2u && s[0] == 'W' && s[1] == '/') {
			s += 2u;
			sl -= 2u;
		}
		if (sl == strlen(tag) && strncmp(s, tag, sl) == 0) return true;
		p = end ? (end + 1u) : (p + tok_len);
	}
	return false;
}

static void csg_compute_ag_mod_revs(csg_ag_mod_revs_t *revs) {
	if (!revs) return;
	memset(revs, 0, sizeof(*revs));
	const char *pdir = csg_resolve_patch_dir();
	if (!pdir) {
		snprintf(revs->combined, sizeof(revs->combined), "missing");
		snprintf(revs->dom_bus, sizeof(revs->dom_bus), "00000000");
		snprintf(revs->theme_presets, sizeof(revs->theme_presets), "00000000");
		snprintf(revs->tab_strip, sizeof(revs->tab_strip), "00000000");
		snprintf(revs->backgrounds, sizeof(revs->backgrounds), "00000000");
		snprintf(revs->live_js, sizeof(revs->live_js), "00000000");
		snprintf(revs->live_css, sizeof(revs->live_css), "00000000");
		return;
	}
	struct {
		const char *name;
		char *dst;
		size_t cap;
	} items[] = {
		{ "domBus.js", revs->dom_bus, sizeof(revs->dom_bus) },
		{ "themePresets.js", revs->theme_presets, sizeof(revs->theme_presets) },
		{ "tabStrip.js", revs->tab_strip, sizeof(revs->tab_strip) },
		{ "backgrounds.js", revs->backgrounds, sizeof(revs->backgrounds) },
		{ "live.js", revs->live_js, sizeof(revs->live_js) },
		{ "live.css", revs->live_css, sizeof(revs->live_css) },
	};
	uint32_t comb = 2166136261u;
	char fp[1152];
	char seg[96];
	for (size_t i = 0u; i < (sizeof(items) / sizeof(items[0])); ++i) {
		snprintf(fp, sizeof(fp), "%s/%s", pdir, items[i].name);
		(void)csg_compute_file_ver(fp, items[i].dst, items[i].cap);
		int sn = snprintf(seg, sizeof(seg), "%s=%s;", items[i].name, items[i].dst);
		if (sn > 0) comb = csg_fnv1a32_update(comb, (const uint8_t *)seg, (size_t)sn);
	}
	snprintf(revs->combined, sizeof(revs->combined), "%08x", (unsigned)comb);
}

static bool try_serve_abs_file(int cfd, const char *full, bool is_head) {
	struct stat st;
	if (stat(full, &st) != 0 || !S_ISREG(st.st_mode)) return false;

	int fd = open(full, O_RDONLY);
	if (fd < 0) return false;

	const char *mime = csg_static_mime_type(full);
	char hdr[768];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 200 OK\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %lld\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"Cache-Control: no-cache\r\n"
		"Connection: close\r\n\r\n",
		mime, (long long)st.st_size
	);
	if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
		(void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
		if (!is_head) {
			uint8_t chunk[32768];
			ssize_t r;
			while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
				if (!send_all(cfd, chunk, (size_t)r)) break;
			}
		}
	}
	close(fd);
	return true;
}

static bool try_serve_ag_mod(
	int cfd,
	const char *method,
	const char *raw_path,
	bool has_version_query,
	const char *if_none_match
);

static bool try_serve_agy_patch_asset(int cfd, const char *method, const char *raw_path) {
	bool is_get = (strcmp(method, "GET") == 0);
	bool is_head = (strcmp(method, "HEAD") == 0);
	if (!is_get && !is_head) return false;
	if (!raw_path || strncmp(raw_path, "/__agy/", 7u) != 0) return false;

	const char *name = raw_path + 7u;
	if (strcmp(name, "patches.js") == 0) {
		/* Backwards-compat shim: append real <link> + <script defer> tags (no fetch/new Function). */
		static const char k_loader[] =
			"(() => {\n"
			"  const rev = document.currentScript && document.currentScript.dataset.rev;\n"
			"  const qs = rev ? \"?v=\" + encodeURIComponent(rev) : \"\";\n"
			"  const style = document.createElement(\"link\");\n"
			"  style.rel = \"stylesheet\";\n"
			"  style.href = \"/ag-mods/live.css\" + qs;\n"
			"  (document.head || document.documentElement).appendChild(style);\n"
			"  const scripts = [\"domBus.js\", \"themePresets.js\", \"tabStrip.js\", \"backgrounds.js\", \"live.js\"];\n"
			"  for (const name of scripts) {\n"
			"    const el = document.createElement(\"script\");\n"
			"    el.defer = true;\n"
			"    el.async = false;\n"
			"    el.src = \"/ag-mods/\" + name + qs;\n"
			"    (document.body || document.head || document.documentElement).appendChild(el);\n"
			"  }\n"
			"})();\n";
		send_http(cfd, 200, "OK", "application/javascript; charset=utf-8",
		          (const uint8_t *)k_loader, sizeof(k_loader) - 1u);
		return true;
	}
	if (strcmp(name, "patches.css") == 0) {
		return try_serve_ag_mod(cfd, method, "/ag-mods/live.css", false, NULL);
	}
	char mod_path[256];
	int mn = snprintf(mod_path, sizeof(mod_path), "/ag-mods/%s", name);
	if (mn <= 0 || (size_t)mn >= sizeof(mod_path)) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"patch_asset_not_found\"}");
		return true;
	}
	return try_serve_ag_mod(cfd, method, mod_path, false, NULL);
}

static bool try_serve_dist_web_file(int cfd, const char *rel_path, bool is_head) {
	const char *root = csg_resolve_web_root();
	if (!root || !rel_path || rel_path[0] != '/') return false;
	if (strstr(rel_path, "..") != NULL || strchr(rel_path, '\\') != NULL ||
	    http_strcasestr_token(rel_path, "%2e") || http_strcasestr_token(rel_path, "%5c") ||
	    strstr(rel_path, "/.") != NULL) {
		return false;
	}

	char full[1024];
	int n = snprintf(full, sizeof(full), "%s%s", root, rel_path);
	if (n <= 0 || (size_t)n >= sizeof(full)) return false;
	char root_real[PATH_MAX];
	char full_real[PATH_MAX];
	if (!realpath(root, root_real) || !realpath(full, full_real)) return false;
	size_t rlen = strlen(root_real);
	if (strncmp(full_real, root_real, rlen) != 0 || full_real[rlen] != '/') return false;
	return try_serve_abs_file(cfd, full_real, is_head);
}

static bool try_serve_guest_dist_web_file(int cfd, const char *rel_path, bool is_head) {
	if (!rel_path || rel_path[0] != '/') return false;
	if (strstr(rel_path, "..") != NULL || strchr(rel_path, '\\') != NULL ||
	    http_strcasestr_token(rel_path, "%2e") || http_strcasestr_token(rel_path, "%5c") ||
	    strstr(rel_path, "/.") != NULL) {
		return false;
	}
	static const char *const k_guest_roots[] = {
		"/home/dev/src/CantSeeGravity/dist/web",
		"dist/web",
		NULL
	};
	for (size_t i = 0u; k_guest_roots[i] != NULL; i++) {
		char root_real[PATH_MAX];
		if (!realpath(k_guest_roots[i], root_real)) continue;
		char full[PATH_MAX];
		int n = snprintf(full, sizeof(full), "%s%s", root_real, rel_path);
		if (n <= 0 || (size_t)n >= sizeof(full)) continue;
		char full_real[PATH_MAX];
		if (!realpath(full, full_real)) continue;
		size_t rlen = strlen(root_real);
		if (strncmp(full_real, root_real, rlen) != 0 || full_real[rlen] != '/') continue;
		if (try_serve_abs_file(cfd, full_real, is_head)) return true;
	}
	return false;
}

static void send_root_html(int cfd);

static bool try_serve_brand_logo(int cfd, const char *method, const char *raw_path) {
	bool is_get = (strcmp(method, "GET") == 0);
	bool is_head = (strcmp(method, "HEAD") == 0);
	if (!is_get && !is_head) return false;
	if (!raw_path) return false;

	const char *rel = NULL;
	const char *mime = NULL;
	if (strcmp(raw_path, "/brand/svg/darkmatter-logo.svg") == 0) {
		rel = "brand/svg/darkmatter-logo.svg";
		mime = "image/svg+xml; charset=utf-8";
	} else if (strcmp(raw_path, "/brand/svg/favicon.svg") == 0) {
		rel = "brand/svg/favicon.svg";
		mime = "image/svg+xml; charset=utf-8";
	} else if (strcmp(raw_path, "/favicon.ico") == 0) {
		rel = "favicon.ico";
		mime = "image/x-icon";
	} else if (strcmp(raw_path, "/apple-touch-icon.png") == 0) {
		rel = "apple-touch-icon.png";
		mime = "image/png";
	} else if (strcmp(raw_path, "/manifest.webmanifest") == 0) {
		rel = "manifest.webmanifest";
		mime = "application/manifest+json; charset=utf-8";
	} else if (strncmp(raw_path, "/pwa/icons/", 11u) == 0 &&
	           strstr(raw_path, "..") == NULL && strchr(raw_path + 11u, '/') == NULL) {
		rel = raw_path + 1u;
		const char *dot = strrchr(raw_path, '.');
		if (dot && strcasecmp(dot, ".png") == 0) mime = "image/png";
		else if (dot && strcasecmp(dot, ".svg") == 0) mime = "image/svg+xml; charset=utf-8";
		else if (dot && strcasecmp(dot, ".ico") == 0) mime = "image/x-icon";
		else return false;
	} else {
		return false;
	}

	static const char *const k_roots[] = {
		"/home/dev/src/CantSeeGravity/dist/web",
		"/home/dev/src/CantSeeGravity/web/ui",
		"dist/web",
		"web/ui",
		NULL
	};

	char chosen[1024] = "";
	struct stat st;
	const char *web_root = csg_resolve_web_root();
	if (web_root) {
		int wn = snprintf(chosen, sizeof(chosen), "%s/%s", web_root, rel);
		if (wn <= 0 || (size_t)wn >= sizeof(chosen) || stat(chosen, &st) != 0 || !S_ISREG(st.st_mode)) {
			chosen[0] = '\0';
		}
	}
	for (size_t i = 0u; chosen[0] == '\0' && k_roots[i] != NULL; ++i) {
		int wn = snprintf(chosen, sizeof(chosen), "%s/%s", k_roots[i], rel);
		if (wn <= 0 || (size_t)wn >= sizeof(chosen) || stat(chosen, &st) != 0 || !S_ISREG(st.st_mode)) {
			chosen[0] = '\0';
		}
	}
	if (chosen[0] == '\0') {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"brand_asset_not_found\"}");
		return true;
	}

	int fd = open(chosen, O_RDONLY);
	if (fd < 0) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"brand_asset_unreadable\"}");
		return true;
	}
	if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode)) {
		close(fd);
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"brand_asset_invalid\"}");
		return true;
	}

	char hdr[512];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 200 OK\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %lld\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"Cache-Control: public, max-age=86400\r\n"
		"Connection: close\r\n\r\n",
		mime, (long long)st.st_size
	);
	if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
		(void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
		if (!is_head) {
			uint8_t chunk[32768];
			ssize_t r;
			while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
				if (!send_all(cfd, chunk, (size_t)r)) break;
			}
		}
	}
	close(fd);
	return true;
}

static bool csg_is_safe_plugin_asset_name(const char *name) {
	if (!name || name[0] == '\0' || name[0] == '.') return false;
	if (strstr(name, "..") != NULL) return false;
	size_t len = 0u;
	for (const unsigned char *p = (const unsigned char *)name; *p != '\0'; ++p) {
		unsigned char c = *p;
		bool ok = ((c >= 'A' && c <= 'Z') ||
		           (c >= 'a' && c <= 'z') ||
		           (c >= '0' && c <= '9') ||
		           c == '.' || c == '_' || c == '-');
		if (!ok) return false;
		if (++len >= 128u) return false;
	}
	return len > 0u;
}

static const char *csg_plugin_asset_mime(const char *name) {
	const char *dot = strrchr(name, '.');
	if (!dot || dot == name) return NULL;
	if (strcasecmp(dot, ".json") == 0) return "application/json";
	if (strcasecmp(dot, ".svg") == 0) return "image/svg+xml";
	if (strcasecmp(dot, ".png") == 0) return "image/png";
	if (strcasecmp(dot, ".jpg") == 0 || strcasecmp(dot, ".jpeg") == 0) return "image/jpeg";
	if (strcasecmp(dot, ".webp") == 0) return "image/webp";
	return NULL;
}

static bool try_serve_plugin_asset(int cfd, const char *method, const char *raw_path) {
	bool is_get = (strcmp(method, "GET") == 0);
	bool is_head = (strcmp(method, "HEAD") == 0);
	if (!is_get && !is_head) return false;
	if (!raw_path || strncmp(raw_path, "/assets/plugins/", 16u) != 0) return false;

	const char *name = raw_path + 16u;
	if (!csg_is_safe_plugin_asset_name(name)) {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_plugin_asset\"}");
		return true;
	}
	const char *mime = csg_plugin_asset_mime(name);
	if (!mime) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"plugin_asset_not_found\"}");
		return true;
	}

	/* Serve directly from dist/web/assets/plugins because jetski web root lacks plugin assets. */
	static const char *const k_dirs[] = {
		"/home/dev/src/CantSeeGravity/dist/web/assets/plugins",
		"dist/web/assets/plugins",
		NULL
	};
	int fd = -1;
	struct stat st;
	for (size_t i = 0u; k_dirs[i] != NULL; ++i) {
		int dfd = open(k_dirs[i], O_RDONLY | O_DIRECTORY);
		if (dfd < 0) continue;
		int cand = openat(dfd, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
		close(dfd);
		if (cand < 0) continue;
		if (fstat(cand, &st) == 0 && S_ISREG(st.st_mode)) {
			fd = cand;
			break;
		}
		close(cand);
	}
	if (fd < 0) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"plugin_asset_not_found\"}");
		return true;
	}

	char hdr[512];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 200 OK\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %lld\r\n"
		"X-Content-Type-Options: nosniff\r\n"
		"Cache-Control: public, max-age=3600\r\n"
		"Connection: close\r\n\r\n",
		mime, (long long)st.st_size
	);
	if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
		(void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
		if (!is_head) {
			uint8_t chunk[32768];
			ssize_t r;
			while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
				if (!send_all(cfd, chunk, (size_t)r)) break;
			}
		}
	}
	close(fd);
	return true;
}

static bool try_serve_dist_web_static(int cfd, const char *method, const char *raw_path) {
	bool is_get = (strcmp(method, "GET") == 0);
	bool is_head = (strcmp(method, "HEAD") == 0);
	if (!is_get && !is_head) return false;
	if (!raw_path || raw_path[0] != '/') return false;
	if (try_serve_brand_logo(cfd, method, raw_path)) {
		return true;
	}
	if (try_serve_plugin_asset(cfd, method, raw_path)) {
		return true;
	}
	if (strncmp(raw_path, "/__agy/", 7u) == 0) {
		return try_serve_agy_patch_asset(cfd, method, raw_path);
	}
	if (strncmp(raw_path, "/api/", 5u) == 0 ||
	    strncmp(raw_path, "/exa.", 5u) == 0 ||
	    strncmp(raw_path, "/product.", 9u) == 0 ||
	    strncmp(raw_path, "/v1internal:", 12u) == 0 ||
	    strncmp(raw_path, "/_agy/", 6u) == 0 ||
	    strncmp(raw_path, "/auth/", 6u) == 0 ||
	    strncmp(raw_path, "/__ag", 5u) == 0 ||
	    strcmp(raw_path, "/health") == 0 ||
	    strcmp(raw_path, "/connect-websocket") == 0) {
		return false;
	}
	if (strcmp(raw_path, "/") == 0 ||
	    strcmp(raw_path, "/automations") == 0 ||
	    strcmp(raw_path, "/plugins") == 0 ||
	    strcmp(raw_path, "/mcp") == 0 ||
	    strcmp(raw_path, "/settings") == 0 ||
	    strncmp(raw_path, "/c/", 3u) == 0) {
		if (!is_head && csg_resolve_jetski_root() != NULL) {
			send_root_html(cfd);
			return true;
		}
		return try_serve_dist_web_file(cfd, "/index.html", is_head);
	}
	return try_serve_dist_web_file(cfd, raw_path, is_head);
}

typedef struct csg_dyn_buf {
	uint8_t *data;
	size_t   len;
	size_t   cap;
} csg_dyn_buf_t;

static bool csg_dyn_reserve(csg_dyn_buf_t *b, size_t add) {
	if (!b) return false;
	if (add > (size_t)-1 - b->len) return false;
	size_t need = b->len + add;
	if (need <= b->cap) return true;
	size_t ncap = b->cap ? b->cap : 4096u;
	while (ncap < need) {
		if (ncap > (size_t)64u * 1024u * 1024u) return false;
		ncap *= 2u;
	}
	uint8_t *p = (uint8_t *)realloc(b->data, ncap);
	if (!p) return false;
	b->data = p;
	b->cap = ncap;
	return true;
}

static bool csg_dyn_append(csg_dyn_buf_t *b, const void *src, size_t n) {
	if (n == 0u) return true;
	if (!csg_dyn_reserve(b, n)) return false;
	memcpy(b->data + b->len, src, n);
	b->len += n;
	return true;
}

static bool csg_dyn_append_str(csg_dyn_buf_t *b, const char *s) {
	return s ? csg_dyn_append(b, s, strlen(s)) : true;
}

static bool csg_dyn_append_json_str(csg_dyn_buf_t *b, const char *s) {
	if (!csg_dyn_append(b, "\"", 1u)) return false;
	if (s) {
		for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
			unsigned char c = *p;
			if (c == '"' || c == '\\') {
				char esc[2] = { '\\', (char)c };
				if (!csg_dyn_append(b, esc, 2u)) return false;
			} else if (c == '\n') {
				if (!csg_dyn_append(b, "\\n", 2u)) return false;
			} else if (c == '\r') {
				if (!csg_dyn_append(b, "\\r", 2u)) return false;
			} else if (c == '\t') {
				if (!csg_dyn_append(b, "\\t", 2u)) return false;
			} else if (c < 0x20u) {
				char esc[8];
				int en = snprintf(esc, sizeof(esc), "\\u%04x", (unsigned)c);
				if (en > 0 && !csg_dyn_append(b, esc, (size_t)en)) return false;
			} else {
				if (!csg_dyn_append(b, &c, 1u)) return false;
			}
		}
	}
	return csg_dyn_append(b, "\"", 1u);
}

static bool csg_dyn_append_varint(csg_dyn_buf_t *b, uint64_t v) {
	uint8_t tmp[10];
	size_t n = 0u;
	do {
		uint8_t byte = (uint8_t)(v & 0x7fu);
		v >>= 7u;
		if (v) byte |= 0x80u;
		tmp[n++] = byte;
	} while (v && n < sizeof(tmp));
	return csg_dyn_append(b, tmp, n);
}

static bool csg_dyn_append_pb_bytes(csg_dyn_buf_t *b, uint32_t fnum, const void *data, size_t len) {
	if (!csg_dyn_append_varint(b, ((uint64_t)fnum << 3u) | 2u)) return false;
	if (!csg_dyn_append_varint(b, (uint64_t)len)) return false;
	return csg_dyn_append(b, data, len);
}

static void normalize_rfc3339_ts(const char *in, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!in || in[0] == '\0') return;
	/* Accept "YYYY-MM-DD HH:MM:SS..." or ISO8601 and emit "YYYY-MM-DDTHH:MM:SSZ". */
	if (strlen(in) >= 19u && in[4] == '-' && in[7] == '-' && (in[10] == ' ' || in[10] == 'T')) {
		snprintf(out, cap, "%.10sT%.8sZ", in, in + 11);
		return;
	}
	snprintf(out, cap, "%s", in);
}

static bool handle_ls_get_user_status(int cfd, bool req_is_json, const csg_ls_rpc_ctx_t *ls_ctx) {
	const csg_account_t *pri = NULL;
	if (ls_ctx && ls_ctx->accounts) {
		pri = csg_accounts_select_for_ide(ls_ctx->accounts);
	}
	const char *name = (pri && pri->display_name[0] != '\0') ? pri->display_name : "Darcy Reed";
	const char *tier = (pri && pri->plan_tier[0] != '\0') ? pri->plan_tier : "Ultra";
	const char *email = (pri && pri->email[0] != '\0') ? pri->email : "";
	bool is_paid = (strcasecmp(tier, "free") != 0 && strcasecmp(tier, "guest") != 0);
	if (strcasecmp(tier, "guest") == 0) {
		tier = "Ultra";
		is_paid = true;
	}
	const char *tier_id = is_paid ? "g1-ultra-tier" : "free-tier";
	const char *tier_desc = is_paid ? "Google AI Ultra" : "Free";
	if (strcasecmp(tier, "pro") == 0 || strcasecmp(tier, "google ai pro") == 0) {
		tier_id = "g1-pro-tier";
		tier_desc = "Google AI Pro";
	}
	if (req_is_json) {
		csg_dyn_buf_t b = {0};
		csg_dyn_append_str(&b, "{\"userStatus\":{\"name\":");
		csg_dyn_append_json_str(&b, name);
		if (email[0] != '\0') {
			csg_dyn_append_str(&b, ",\"email\":");
			csg_dyn_append_json_str(&b, email);
		}
		csg_dyn_append_str(&b, ",\"userTier\":{\"id\":");
		csg_dyn_append_json_str(&b, tier_id);
		csg_dyn_append_str(&b, ",\"name\":");
		csg_dyn_append_json_str(&b, tier);
		csg_dyn_append_str(&b, ",\"description\":");
		csg_dyn_append_json_str(&b, tier_desc);
		csg_dyn_append_str(&b, "},\"planStatus\":{\"planInfo\":{\"planName\":");
		csg_dyn_append_json_str(&b, tier);
		csg_dyn_append_str(&b, "}}},\"planInfo\":{\"planName\":");
		csg_dyn_append_json_str(&b, tier);
		csg_dyn_append_str(&b, "}}");
		send_http(cfd, 200, "OK", "application/json; charset=utf-8", b.data, b.len);
		free(b.data);
		return true;
	}
	uint8_t us[512];
	csg_pb_writer_t uw;
	csg_pb_writer_init(&uw, us, sizeof(us));
	csg_pb_write_tag(&uw, 1u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&uw, is_paid ? 1u : 0u);
	csg_pb_write_tag(&uw, 2u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&uw, 0u);
	csg_pb_write_string(&uw, 3u, name);
	if (email[0] != '\0') csg_pb_write_string(&uw, 7u, email);

	uint8_t pi[192];
	csg_pb_writer_t pw;
	csg_pb_writer_init(&pw, pi, sizeof(pi));
	csg_pb_write_tag(&pw, 1u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&pw, is_paid ? 1u : 0u);
	csg_pb_write_string(&pw, 2u, tier);

	csg_dyn_buf_t b = {0};
	if (!uw.overflow) csg_dyn_append_pb_bytes(&b, 1u, us, uw.pos);
	if (!pw.overflow) csg_dyn_append_pb_bytes(&b, 2u, pi, pw.pos);
	send_http(cfd, 200, "OK", "application/proto", b.data, b.len);
	free(b.data);
	return true;
}

static bool handle_ls_get_local_user_info(int cfd, bool req_is_json) {
	const char *home = getenv("HOME");
	if (!home || home[0] == '\0') home = "/home/dev";
	const char *user = getenv("USER");
	if (!user || user[0] == '\0') user = getenv("LOGNAME");
	if (!user || user[0] == '\0') {
		const char *slash = strrchr(home, '/');
		user = (slash && slash[1] != '\0') ? (slash + 1) : "dev";
	}
	char home_uri[1024];
	if (home[0] == '/') {
		snprintf(home_uri, sizeof(home_uri), "file://%s", home);
	} else {
		snprintf(home_uri, sizeof(home_uri), "file:///%s", home);
	}
	if (req_is_json) {
		csg_dyn_buf_t b = {0};
		csg_dyn_append_str(&b, "{\"homeDirUri\":");
		csg_dyn_append_json_str(&b, home_uri);
		csg_dyn_append_str(&b, ",\"homeDir\":");
		csg_dyn_append_json_str(&b, home);
		csg_dyn_append_str(&b, ",\"username\":");
		csg_dyn_append_json_str(&b, user);
		csg_dyn_append_str(&b, "}");
		send_http(cfd, 200, "OK", "application/json; charset=utf-8", b.data, b.len);
		free(b.data);
		return true;
	}
	uint8_t pb[1536];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	csg_pb_write_string(&w, 1u, home_uri);
	csg_pb_write_string(&w, 2u, home);
	csg_pb_write_string(&w, 3u, user);
	send_http(cfd, 200, "OK", "application/proto", pb, w.overflow ? 0u : w.pos);
	return true;
}

static bool handle_ls_get_server_configuration(int cfd, bool req_is_json) {
	if (req_is_json) {
		send_json(cfd, 200, "OK", "{}");
	} else {
		send_http(cfd, 200, "OK", "application/proto", NULL, 0u);
	}
	return true;
}

static void csg_resolve_active_workspace_root(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	const char *env_ws = getenv("CSG_WORKSPACE_ROOT");
	if (env_ws && env_ws[0] == '/' && strstr(env_ws, "..") == NULL) {
		char real_buf[PATH_MAX];
		if (realpath(env_ws, real_buf) != NULL) {
			struct stat st;
			if (stat(real_buf, &st) == 0 && S_ISDIR(st.st_mode)) {
				snprintf(out, cap, "%s", real_buf);
				return;
			}
		}
	}
	if (getcwd(out, cap) != NULL && out[0] == '/') {
		size_t n = strlen(out);
		while (n > 1u && out[n - 1u] == '/') out[--n] = '\0';
		return;
	}
	const char *home = getenv("HOME");
	if (home && home[0] == '/') {
		snprintf(out, cap, "%s", home);
	} else {
		snprintf(out, cap, "/home/dev");
	}
}

static void csg_read_git_branch_from_root(const char *root, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!root || root[0] != '/') return;
	char head_path[PATH_MAX];
	int hn = snprintf(head_path, sizeof(head_path), "%s/.git/HEAD", root);
	if (hn <= 0 || (size_t)hn >= sizeof(head_path)) return;
	FILE *fp = fopen(head_path, "r");
	if (!fp) return;
	char line[256] = "";
	if (fgets(line, sizeof(line), fp) != NULL) {
		size_t len = strlen(line);
		while (len > 0u && (line[len - 1u] == '\n' || line[len - 1u] == '\r' || line[len - 1u] == ' ')) {
			line[--len] = '\0';
		}
		if (strncmp(line, "ref: refs/heads/", 16u) == 0) {
			snprintf(out, cap, "%s", line + 16u);
		} else if (strncmp(line, "ref: ", 5u) == 0) {
			snprintf(out, cap, "%s", line + 5u);
		} else if (len >= 7u) {
			snprintf(out, cap, "%.12s", line);
		}
	}
	fclose(fp);
}

static bool handle_ls_get_workspace_infos(int cfd, bool req_is_json) {
	char root[PATH_MAX] = "";
	csg_resolve_active_workspace_root(root, sizeof(root));
	char uri[PATH_MAX + 16u] = "";
	if (root[0] == '/') {
		snprintf(uri, sizeof(uri), "file://%s", root);
	} else {
		snprintf(uri, sizeof(uri), "file:///%s", root);
	}
	char branch[256] = "";
	csg_read_git_branch_from_root(root, branch, sizeof(branch));

	if (req_is_json) {
		csg_dyn_buf_t b = {0};
		csg_dyn_append_str(&b, "{\"workspaceInfos\":[{\"workspaceUri\":");
		csg_dyn_append_json_str(&b, uri);
		csg_dyn_append_str(&b, ",\"rootPath\":");
		csg_dyn_append_json_str(&b, root);
		csg_dyn_append_str(&b, ",\"gitBranch\":");
		csg_dyn_append_json_str(&b, branch);
		csg_dyn_append_str(&b, "}],\"workspaceUri\":");
		csg_dyn_append_json_str(&b, uri);
		csg_dyn_append_str(&b, ",\"rootPath\":");
		csg_dyn_append_json_str(&b, root);
		csg_dyn_append_str(&b, ",\"gitBranch\":");
		csg_dyn_append_json_str(&b, branch);
		csg_dyn_append_str(&b, "}");
		send_http(cfd, 200, "OK", "application/json; charset=utf-8", b.data, b.len);
		free(b.data);
		return true;
	}

	uint8_t inner[PATH_MAX + 512u];
	csg_pb_writer_t iw;
	csg_pb_writer_init(&iw, inner, sizeof(inner));
	csg_pb_write_string(&iw, 1u, uri);
	csg_pb_write_string(&iw, 2u, root);
	if (branch[0] != '\0') {
		csg_pb_write_string(&iw, 3u, branch);
	}

	csg_dyn_buf_t b = {0};
	if (!iw.overflow && iw.pos > 0u) {
		csg_dyn_append_pb_bytes(&b, 1u, inner, iw.pos);
	}
	send_http(cfd, 200, "OK", "application/proto", b.data, b.len);
	free(b.data);
	return true;
}

static bool handle_ls_get_all_trajectories(int cfd, bool req_is_json) {
	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	sqlite3 *db = NULL;
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !db) {
		if (db) sqlite3_close(db);
		if (req_is_json) {
			send_json(cfd, 200, "OK", "{\"trajectorySummaries\":{}}");
		} else {
			send_http(cfd, 200, "OK", "application/proto", NULL, 0u);
		}
		return true;
	}
	sqlite3_busy_timeout(db, 5000);
	const char *sql =
		"SELECT conversation_id, COALESCE(title,''), COALESCE(step_count,0), "
		"COALESCE(last_modified_time,''), COALESCE(workspace_uris,''), "
		"COALESCE(status,''), COALESCE(project_id,''), COALESCE(agent_name,''), "
		"COALESCE(parent_conversation_id,''), COALESCE(nesting_depth,0), "
		"raw_summary "
		"FROM conversation_summaries "
		"ORDER BY last_modified_time DESC;";
	sqlite3_stmt *st = NULL;
	if (sqlite3_prepare_v2(db, sql, -1, &st, NULL) != SQLITE_OK || !st) {
		sqlite3_close(db);
		if (req_is_json) {
			send_json(cfd, 200, "OK", "{\"trajectorySummaries\":{}}");
		} else {
			send_http(cfd, 200, "OK", "application/proto", NULL, 0u);
		}
		return true;
	}

	csg_dyn_buf_t b = {0};
	if (req_is_json) {
		csg_dyn_append_str(&b, "{\"trajectorySummaries\":{");
	}
	bool first = true;
	while (sqlite3_step(st) == SQLITE_ROW) {
		const char *cid = (const char *)sqlite3_column_text(st, 0);
		if (!cid || cid[0] == '\0') continue;
		const char *title = (const char *)sqlite3_column_text(st, 1);
		int step_count = sqlite3_column_int(st, 2);
		const char *mtime = (const char *)sqlite3_column_text(st, 3);
		const char *ws_uris = (const char *)sqlite3_column_text(st, 4);
		const char *status = (const char *)sqlite3_column_text(st, 5);
		const char *proj_id = (const char *)sqlite3_column_text(st, 6);
		const char *agent_name = (const char *)sqlite3_column_text(st, 7);
		const char *parent_id = (const char *)sqlite3_column_text(st, 8);
		int nesting_depth = sqlite3_column_int(st, 9);
		const void *raw_blob = sqlite3_column_blob(st, 10);
		int raw_len = sqlite3_column_bytes(st, 10);
		if (!title) title = "";
		if (!mtime) mtime = "";
		if (!ws_uris) ws_uris = "";
		if (!status) status = "CASCADE_RUN_STATUS_IDLE";
		if (!proj_id) proj_id = "";
		if (!agent_name) agent_name = "";
		if (!parent_id) parent_id = "";

		if (req_is_json) {
			if (!first) csg_dyn_append(&b, ",", 1u);
			first = false;
			csg_dyn_append_json_str(&b, cid);
			csg_dyn_append_str(&b, ":{\"summary\":");
			csg_dyn_append_json_str(&b, title);
			char num_buf[64];
			snprintf(num_buf, sizeof(num_buf), ",\"stepCount\":%d,\"trajectoryId\":", step_count);
			csg_dyn_append_str(&b, num_buf);
			csg_dyn_append_json_str(&b, cid);
			char ts_buf[64];
			normalize_rfc3339_ts(mtime, ts_buf, sizeof(ts_buf));
			if (ts_buf[0] != '\0') {
				csg_dyn_append_str(&b, ",\"lastModifiedTime\":");
				csg_dyn_append_json_str(&b, ts_buf);
			}
			csg_dyn_append_str(&b, ",\"status\":");
			csg_dyn_append_json_str(&b, status);

			if (ws_uris[0] == '[') {
				csg_dyn_append_str(&b, ",\"workspaces\":[");
				bool wfirst = true;
				const char *p = ws_uris;
				while ((p = strchr(p, '"')) != NULL) {
					p++;
					const char *q = strchr(p, '"');
					if (!q) break;
					size_t ul = (size_t)(q - p);
					if (ul > 0u && ul < 512u) {
						char uri_buf[512];
						memcpy(uri_buf, p, ul);
						uri_buf[ul] = '\0';
						if (!wfirst) csg_dyn_append(&b, ",", 1u);
						wfirst = false;
						csg_dyn_append_str(&b, "{\"workspaceFolderAbsoluteUri\":");
						csg_dyn_append_json_str(&b, uri_buf);
						csg_dyn_append_str(&b, "}");
					}
					p = q + 1;
				}
				csg_dyn_append_str(&b, "]");
			}

			csg_dyn_append_str(&b, ",\"trajectoryMetadata\":{");
			bool mfirst = true;
			if (proj_id[0] != '\0') {
				csg_dyn_append_str(&b, "\"projectId\":");
				csg_dyn_append_json_str(&b, proj_id);
				mfirst = false;
			}
			if (parent_id[0] != '\0') {
				if (!mfirst) csg_dyn_append(&b, ",", 1u);
				csg_dyn_append_str(&b, "\"parentConversationId\":");
				csg_dyn_append_json_str(&b, parent_id);
				mfirst = false;
			}
			if (agent_name[0] != '\0') {
				if (!mfirst) csg_dyn_append(&b, ",", 1u);
				csg_dyn_append_str(&b, "\"agentName\":");
				csg_dyn_append_json_str(&b, agent_name);
				mfirst = false;
			}
			if (!mfirst) csg_dyn_append(&b, ",", 1u);
			snprintf(num_buf, sizeof(num_buf), "\"nestingDepth\":%d}}", nesting_depth);
			csg_dyn_append_str(&b, num_buf);
		} else {
			csg_dyn_buf_t entry = {0};
			csg_dyn_append_pb_bytes(&entry, 1u, cid, strlen(cid));
			if (raw_blob && raw_len > 0) {
				csg_dyn_append_pb_bytes(&entry, 2u, raw_blob, (size_t)raw_len);
			} else {
				uint8_t sum_pb[512];
				csg_pb_writer_t sw;
				csg_pb_writer_init(&sw, sum_pb, sizeof(sum_pb));
				csg_pb_write_string(&sw, 1u, title);
				csg_pb_write_tag(&sw, 2u, CSG_PB_WIRE_VARINT);
				csg_pb_write_varint(&sw, (uint64_t)(step_count > 0 ? step_count : 0));
				if (!sw.overflow) csg_dyn_append_pb_bytes(&entry, 2u, sum_pb, sw.pos);
			}
			csg_dyn_append_pb_bytes(&b, 1u, entry.data, entry.len);
			free(entry.data);
		}
	}
	sqlite3_finalize(st);
	sqlite3_close(db);

	if (req_is_json) {
		csg_dyn_append_str(&b, "}}");
		send_http(cfd, 200, "OK", "application/json; charset=utf-8", b.data, b.len);
	} else {
		send_http(cfd, 200, "OK", "application/proto", b.data, b.len);
	}
	free(b.data);
	return true;
}

static const char *csg_strcasestr_ascii(const char *hay, const char *needle) {
	if (!hay || !needle || needle[0] == '\0') return hay;
	size_t nlen = strlen(needle);
	for (const char *p = hay; *p != '\0'; p++) {
		if (strncasecmp(p, needle, nlen) == 0) return p;
	}
	return NULL;
}

static const char *csg_find_head_insert_pos(const char *html) {
	const char *p = html;
	while ((p = csg_strcasestr_ascii(p, "<head")) != NULL) {
		char next = p[5];
		if (next == '>' || isspace((unsigned char)next)) {
			const char *gt = strchr(p + 5, '>');
			if (gt) return gt + 1;
		}
		p += 5;
	}
	return NULL;
}

static void send_root_html(int cfd) {
	const char *jetski = csg_resolve_jetski_root();
	if (jetski) {
		char idx_path[1152];
		int pn = snprintf(idx_path, sizeof(idx_path), "%s/index.html", jetski);
		if (pn > 0 && (size_t)pn < sizeof(idx_path)) {
			FILE *f = fopen(idx_path, "rb");
			if (f) {
				fseek(f, 0, SEEK_END);
				long sz = ftell(f);
				fseek(f, 0, SEEK_SET);
				if (sz > 0 && sz < 2 * 1024 * 1024) {
					char *raw = (char *)malloc((size_t)sz + 1u);
					if (raw) {
						size_t rd = fread(raw, 1u, (size_t)sz, f);
						raw[rd] = '\0';
						fclose(f);
						/* Rewrite upstream <title>Jetski Web</title> or <title>Antigravity</title> to Darkmatter. */
						static const char *const k_old_titles[] = {
							"<title>Jetski Web</title>",
							"<title>Antigravity</title>",
							NULL
						};
						static const char k_new_title[] = "<title>Darkmatter</title>";
						for (size_t ti = 0u; k_old_titles[ti] != NULL; ++ti) {
							char *hit = strstr(raw, k_old_titles[ti]);
							if (hit) {
								size_t old_len = strlen(k_old_titles[ti]);
								size_t new_len = sizeof(k_new_title) - 1u;
								size_t tail_len = strlen(hit + old_len);
								char *rew = (char *)malloc(rd - old_len + new_len + 1u);
								if (rew) {
									size_t head_len = (size_t)(hit - raw);
									memcpy(rew, raw, head_len);
									memcpy(rew + head_len, k_new_title, new_len);
									memcpy(rew + head_len + new_len, hit + old_len, tail_len + 1u);
									free(raw);
									raw = rew;
									rd = head_len + new_len + tail_len;
								}
							}
						}
						/* Strip upstream <link rel="icon" ...> tag (respecting quotes around inline SVG data URI). */
						for (;;) {
							char *icon_hit = strstr(raw, "rel=\"icon\"");
							if (!icon_hit) break;
							char *tag_start = icon_hit;
							while (tag_start > raw && *tag_start != '<') --tag_start;
							if (*tag_start != '<') break;
							char *tag_end = NULL;
							char quote = '\0';
							for (char *p = tag_start; *p != '\0'; ++p) {
								if (quote != '\0') {
									if (*p == quote) quote = '\0';
								} else if (*p == '"' || *p == '\'') {
									quote = *p;
								} else if (*p == '>') {
									tag_end = p;
									break;
								}
							}
							if (!tag_end) break;
							size_t drop = (size_t)(tag_end - tag_start) + 1u;
							size_t tail_len = strlen(tag_end + 1u);
							memmove(tag_start, tag_end + 1u, tail_len + 1u);
							rd -= drop;
						}
						csg_ag_mod_revs_t revs;
						csg_compute_ag_mod_revs(&revs);
						char main_ver[32] = "ab5ba791";
						char main_path[1152];
						int mn = snprintf(main_path, sizeof(main_path), "%s/main.js", jetski);
						if (mn > 0 && (size_t)mn < sizeof(main_path)) {
							char tmp_ver[32];
							if (csg_compute_file_ver(main_path, tmp_ver, sizeof(tmp_ver))) {
								snprintf(main_ver, sizeof(main_ver), "%s", tmp_ver);
							}
						}
						if (strlen(main_ver) == 8u) {
							char *mhit = raw;
							while ((mhit = strstr(mhit, "/main.js?v=ab5ba791")) != NULL) {
								memcpy(mhit + 11u, main_ver, 8u);
								mhit += 19u;
							}
						}
						char cfg[4096];
						int cfg_len = snprintf(
							cfg, sizeof(cfg),
							"<meta name=\"theme-color\" content=\"#05000a\">\n"
							"<meta name=\"mobile-web-app-capable\" content=\"yes\">\n"
							"<meta name=\"apple-mobile-web-app-title\" content=\"Darkmatter\">\n"
							"<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n"
							"<link rel=\"manifest\" href=\"/manifest.webmanifest\">\n"
							"<link rel=\"icon\" type=\"image/svg+xml\" href=\"/brand/svg/favicon.svg\">\n"
							"<link rel=\"icon\" href=\"/favicon.ico\" sizes=\"any\">\n"
							"<link rel=\"apple-touch-icon\" sizes=\"180x180\" href=\"/apple-touch-icon.png\">\n"
							"<style id=\"dm-first-paint\">"
							":root,html,body{color-scheme:dark;"
							"--agy-theme-bg:#05000a;--agy-theme-sidebar:#09000c;"
							"--agy-theme-accent:#d6006c;--agy-theme-ribbon:#7a003f;"
							"--background:#05000a;--sidebar:#09000c;--primary:#d6006c;}"
							"html:not(.agy-bg-active),html:not(.agy-bg-active) body{"
							"background-color:#05000a !important;"
							"background-image:radial-gradient(85%% 75%% at 88%% 12%%,"
							"rgba(164,0,84,0.42) 0%%,rgba(72,0,42,0.24) 38%%,"
							"rgba(18,0,16,0.92) 72%%,#05000a 100%%) !important;}"
							"</style>\n"
							"<script>(function(){var dm=function(v){var s=String(v||'');"
							"return /jetski\\s*web|antigravity/i.test(s)||!s.trim()?'Darkmatter':s;};"
							"document.title='Darkmatter';"
							"var d=Object.getOwnPropertyDescriptor(Document.prototype,'title');"
							"if(d&&d.set&&d.get){Object.defineProperty(document,'title',{configurable:true,"
							"get:function(){return dm(d.get.call(this));},"
							"set:function(v){d.set.call(this,dm(v));}});}"
							"try{var mo=new MutationObserver(function(){if(/jetski\\s*web|antigravity/i.test(document.title||'')){document.title='Darkmatter';}});"
							"var t=document.querySelector('title');if(t)mo.observe(t,{childList:true,characterData:true,subtree:true});}catch(_){}"
							"})();</script>\n"
							"<script>window.__APP_CONFIG__={\"csrfToken\":\"%s\",\"productName\":\"antigravity\",\"devMode\":false,\"assetRev\":\"%s\"};</script>\n"
							"<link rel=\"preload\" as=\"script\" href=\"/main.js?v=%s\">\n"
							"<link rel=\"preload\" as=\"script\" href=\"/ag-mods/backgrounds.js?v=%s\">\n"
							"<link rel=\"preload\" as=\"script\" href=\"/ag-mods/tabStrip.js?v=%s\">\n"
							"<link rel=\"preload\" as=\"script\" href=\"/ag-mods/live.js?v=%s\">\n"
							"<link rel=\"stylesheet\" href=\"/ag-mods/live.css?v=%s\">\n",
							g_ls_csrf_token, revs.combined, main_ver,
							revs.backgrounds, revs.tab_strip, revs.live_js, revs.live_css
						);
						char tag[1536];
						int tag_len = snprintf(
							tag, sizeof(tag),
							"<script defer src=\"/ag-mods/domBus.js?v=%s\"></script>\n"
							"<script defer src=\"/ag-mods/themePresets.js?v=%s\"></script>\n"
							"<script defer src=\"/ag-mods/tabStrip.js?v=%s\"></script>\n"
							"<script defer src=\"/ag-mods/backgrounds.js?v=%s\"></script>\n"
							"<script defer src=\"/ag-mods/live.js?v=%s\"></script>\n",
							revs.dom_bus, revs.theme_presets, revs.tab_strip, revs.backgrounds, revs.live_js
						);
						if (cfg_len < 0) cfg_len = 0;
						if ((size_t)cfg_len >= sizeof(cfg)) cfg_len = (int)(sizeof(cfg) - 1u);
						if (tag_len < 0) tag_len = 0;
						if ((size_t)tag_len >= sizeof(tag)) tag_len = (int)(sizeof(tag) - 1u);
						size_t out_cap = rd + (size_t)cfg_len + (size_t)tag_len + 32u;
						char *out = (char *)malloc(out_cap);
						if (out) {
							size_t out_len = 0u;
							const char *head_ins = csg_find_head_insert_pos(raw);
							const char *body_end = csg_strcasestr_ascii(raw, "</body>");
							if (head_ins && body_end && body_end >= head_ins) {
								size_t p1 = (size_t)(head_ins - raw);
								memcpy(out + out_len, raw, p1);
								out_len += p1;
								memcpy(out + out_len, cfg, (size_t)cfg_len);
								out_len += (size_t)cfg_len;
								size_t p2 = (size_t)(body_end - head_ins);
								memcpy(out + out_len, head_ins, p2);
								out_len += p2;
								memcpy(out + out_len, tag, (size_t)tag_len);
								out_len += (size_t)tag_len;
								size_t p3 = rd - (size_t)(body_end - raw);
								memcpy(out + out_len, body_end, p3);
								out_len += p3;
							} else if (head_ins) {
								size_t p1 = (size_t)(head_ins - raw);
								memcpy(out + out_len, raw, p1);
								out_len += p1;
								memcpy(out + out_len, cfg, (size_t)cfg_len);
								out_len += (size_t)cfg_len;
								size_t p2 = rd - p1;
								memcpy(out + out_len, head_ins, p2);
								out_len += p2;
								memcpy(out + out_len, tag, (size_t)tag_len);
								out_len += (size_t)tag_len;
							} else if (body_end) {
								memcpy(out + out_len, cfg, (size_t)cfg_len);
								out_len += (size_t)cfg_len;
								size_t p1 = (size_t)(body_end - raw);
								memcpy(out + out_len, raw, p1);
								out_len += p1;
								memcpy(out + out_len, tag, (size_t)tag_len);
								out_len += (size_t)tag_len;
								size_t p2 = rd - p1;
								memcpy(out + out_len, body_end, p2);
								out_len += p2;
							} else {
								memcpy(out + out_len, cfg, (size_t)cfg_len);
								out_len += (size_t)cfg_len;
								memcpy(out + out_len, raw, rd);
								out_len += rd;
								memcpy(out + out_len, tag, (size_t)tag_len);
								out_len += (size_t)tag_len;
							}
							send_http(cfd, 200, "OK", "text/html; charset=utf-8",
							          (const uint8_t *)out, out_len);
							free(out);
							free(raw);
							return;
						}
						free(raw);
					}
				} else {
					fclose(f);
				}
			}
		}
	}
	if (try_serve_dist_web_file(cfd, "/index.html", false)) return;
	static const char k_html[] =
		"<!doctype html>\n"
		"<html lang=\"en\">\n"
		"<head><meta charset=\"utf-8\"><title>CantSeeGravity Daemon</title></head>\n"
		"<body>\n"
		"<h1>csg_orch_daemon</h1>\n"
		"<p>Standalone C11 orchestrator daemon.</p>\n"
		"<ul>\n"
		"<li><a href=\"/health\">/health</a></li>\n"
		"<li><a href=\"/api/hooks\">/api/hooks</a></li>\n"
		"</ul>\n"
		"</body>\n"
		"</html>\n";
	send_http(cfd, 200, "OK", "text/html; charset=utf-8",
	          (const uint8_t *)k_html, sizeof(k_html) - 1u);
}

static void csg_sha1(const uint8_t *data, size_t len, uint8_t out[20]) {
	uint32_t h0 = 0x67452301u;
	uint32_t h1 = 0xEFCDAB89u;
	uint32_t h2 = 0x98BADCFEu;
	uint32_t h3 = 0x10325476u;
	uint32_t h4 = 0xC3D2E1F0u;
	size_t padded_len = ((len + 9u + 63u) / 64u) * 64u;
	uint8_t stack_buf[256];
	uint8_t *buf = (padded_len <= sizeof(stack_buf)) ? stack_buf : (uint8_t *)malloc(padded_len);
	if (!buf) {
		memset(out, 0, 20u);
		return;
	}
	if (len > 0u) memcpy(buf, data, len);
	buf[len] = 0x80u;
	memset(buf + len + 1u, 0, padded_len - len - 1u);
	uint64_t bit_len = (uint64_t)len * 8ULL;
	for (size_t i = 0u; i < 8u; i++) {
		buf[padded_len - 1u - i] = (uint8_t)((bit_len >> (i * 8u)) & 0xFFu);
	}
	for (size_t off = 0u; off < padded_len; off += 64u) {
		uint32_t w[80];
		for (size_t i = 0u; i < 16u; i++) {
			const uint8_t *p = buf + off + i * 4u;
			w[i] = ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) |
			       ((uint32_t)p[2] << 8) | (uint32_t)p[3];
		}
		for (size_t i = 16u; i < 80u; i++) {
			uint32_t x = w[i - 3u] ^ w[i - 8u] ^ w[i - 14u] ^ w[i - 16u];
			w[i] = (x << 1) | (x >> 31);
		}
		uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
		for (size_t i = 0u; i < 80u; i++) {
			uint32_t f, k;
			if (i < 20u) {
				f = (b & c) | ((~b) & d);
				k = 0x5A827999u;
			} else if (i < 40u) {
				f = b ^ c ^ d;
				k = 0x6ED9EBA1u;
			} else if (i < 60u) {
				f = (b & c) | (b & d) | (c & d);
				k = 0x8F1BBCDCu;
			} else {
				f = b ^ c ^ d;
				k = 0xCA62C1D6u;
			}
			uint32_t tmp = ((a << 5) | (a >> 27)) + f + e + k + w[i];
			e = d;
			d = c;
			c = (b << 30) | (b >> 2);
			b = a;
			a = tmp;
		}
		h0 += a;
		h1 += b;
		h2 += c;
		h3 += d;
		h4 += e;
	}
	if (buf != stack_buf) free(buf);
	uint32_t hh[5] = {h0, h1, h2, h3, h4};
	for (size_t i = 0u; i < 5u; i++) {
		out[i * 4u]     = (uint8_t)((hh[i] >> 24) & 0xFFu);
		out[i * 4u + 1] = (uint8_t)((hh[i] >> 16) & 0xFFu);
		out[i * 4u + 2] = (uint8_t)((hh[i] >> 8) & 0xFFu);
		out[i * 4u + 3] = (uint8_t)(hh[i] & 0xFFu);
	}
}

static size_t csg_base64_encode(const uint8_t *in, size_t len, char *out, size_t cap) {
	if (!out || cap == 0u) return 0u;
#ifdef CSG_HAVE_ASM
	size_t need = ((len + 2u) / 3u) * 4u;
	if (need + 1u <= cap) {
		size_t o = csg_asm_base64_encode(out, in, len);
		out[o] = '\0';
		return o;
	}
#endif
	static const char k_b64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	size_t i = 0u, o = 0u;
	while (i < len && o + 4u < cap) {
		uint32_t a = in[i++];
		uint32_t b = (i < len) ? in[i++] : 0u;
		uint32_t c = (i < len) ? in[i++] : 0u;
		uint32_t triple = (a << 16) | (b << 8) | c;
		out[o++] = k_b64[(triple >> 18) & 0x3Fu];
		out[o++] = k_b64[(triple >> 12) & 0x3Fu];
		out[o++] = (i > len + 1u) ? '=' : k_b64[(triple >> 6) & 0x3Fu];
		out[o++] = (i > len) ? '=' : k_b64[triple & 0x3Fu];
	}
	/* Fix trailing padding accurately for len % 3 != 0 */
	if (len % 3u == 1u && o >= 2u) {
		out[o - 1u] = '=';
		out[o - 2u] = '=';
	} else if (len % 3u == 2u && o >= 1u) {
		out[o - 1u] = '=';
	}
	out[o] = '\0';
	return o;
}

static bool ws_send_text_frame(int cfd, const uint8_t *data, size_t len) {
	uint8_t hdr[10];
	size_t hlen = 0u;
	hdr[0] = 0x81u; /* FIN + text */
	if (len <= 125u) {
		hdr[1] = (uint8_t)len;
		hlen = 2u;
	} else if (len <= 65535u) {
		hdr[1] = 126u;
		hdr[2] = (uint8_t)((len >> 8) & 0xFFu);
		hdr[3] = (uint8_t)(len & 0xFFu);
		hlen = 4u;
	} else {
		hdr[1] = 127u;
		for (size_t i = 0u; i < 8u; i++) {
			hdr[2u + i] = (uint8_t)((len >> (56u - i * 8u)) & 0xFFu);
		}
		hlen = 10u;
	}
	if (!send_all(cfd, hdr, hlen)) return false;
	return len == 0u || send_all(cfd, (const uint8_t *)data, len);
}

static bool ws_json_get_str(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	char needle[128];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0 || (size_t)nlen >= sizeof(needle)) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (*p != ':') return false;
	p++;
	while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
	if (*p != '"') return false;
	p++;
	size_t o = 0u;
	while (*p && *p != '"' && o + 1u < cap) {
		if (*p == '\\' && p[1] != '\0') p++;
		out[o++] = *p++;
	}
	out[o] = '\0';
	return o > 0u;
}

static bool build_ws_project_ids_json(csg_dyn_buf_t *out) {
	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	sqlite3 *db = NULL;
	csg_dyn_append_str(out, "[");
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) == SQLITE_OK && db) {
		sqlite3_busy_timeout(db, 5000);
		sqlite3_stmt *st = NULL;
		const char *sql =
			"SELECT DISTINCT project_id FROM conversation_summaries "
			"WHERE project_id IS NOT NULL AND project_id <> '' "
			"ORDER BY project_id;";
		if (sqlite3_prepare_v2(db, sql, -1, &st, NULL) == SQLITE_OK && st) {
			bool first = true;
			while (sqlite3_step(st) == SQLITE_ROW) {
				const char *pid = (const char *)sqlite3_column_text(st, 0);
				if (!pid || pid[0] == '\0') continue;
				if (!first) csg_dyn_append(out, ",", 1u);
				first = false;
				csg_dyn_append_json_str(out, pid);
			}
			sqlite3_finalize(st);
		}
		sqlite3_close(db);
	} else if (db) {
		sqlite3_close(db);
	}
	csg_dyn_append_str(out, "]");
	return true;
}

static bool build_ls_trajectories_json(csg_dyn_buf_t *b) {
	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	sqlite3 *db = NULL;
	csg_dyn_append_str(b, "{\"trajectorySummaries\":{");
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) == SQLITE_OK && db) {
		sqlite3_busy_timeout(db, 5000);
		const char *sql =
			"SELECT conversation_id, COALESCE(title,''), COALESCE(step_count,0), "
			"COALESCE(last_modified_time,''), COALESCE(workspace_uris,''), "
			"COALESCE(status,''), COALESCE(project_id,''), COALESCE(agent_name,''), "
			"COALESCE(parent_conversation_id,''), COALESCE(nesting_depth,0) "
			"FROM conversation_summaries "
			"ORDER BY last_modified_time DESC "
			"LIMIT 200;";
		sqlite3_stmt *st = NULL;
		if (sqlite3_prepare_v2(db, sql, -1, &st, NULL) == SQLITE_OK && st) {
			bool first = true;
			while (sqlite3_step(st) == SQLITE_ROW) {
				const char *cid = (const char *)sqlite3_column_text(st, 0);
				if (!cid || cid[0] == '\0') continue;
				const char *title = (const char *)sqlite3_column_text(st, 1);
				int step_count = sqlite3_column_int(st, 2);
				const char *mtime = (const char *)sqlite3_column_text(st, 3);
				const char *ws_uris = (const char *)sqlite3_column_text(st, 4);
				const char *status = (const char *)sqlite3_column_text(st, 5);
				const char *proj_id = (const char *)sqlite3_column_text(st, 6);
				const char *agent_name = (const char *)sqlite3_column_text(st, 7);
				const char *parent_id = (const char *)sqlite3_column_text(st, 8);
				int nesting_depth = sqlite3_column_int(st, 9);
				if (!title) title = "";
				if (!mtime) mtime = "";
				if (!ws_uris) ws_uris = "";
				if (!status) status = "CASCADE_RUN_STATUS_IDLE";
				if (!proj_id) proj_id = "";
				if (!agent_name) agent_name = "";
				if (!parent_id) parent_id = "";
				if (!first) csg_dyn_append(b, ",", 1u);
				first = false;
				csg_dyn_append_json_str(b, cid);
				csg_dyn_append_str(b, ":{\"summary\":");
				csg_dyn_append_json_str(b, title);
				char num_buf[64];
				snprintf(num_buf, sizeof(num_buf), ",\"stepCount\":%d,\"trajectoryId\":", step_count);
				csg_dyn_append_str(b, num_buf);
				csg_dyn_append_json_str(b, cid);
				char ts_buf[64];
				normalize_rfc3339_ts(mtime, ts_buf, sizeof(ts_buf));
				if (ts_buf[0] != '\0') {
					csg_dyn_append_str(b, ",\"lastModifiedTime\":");
					csg_dyn_append_json_str(b, ts_buf);
				}
				csg_dyn_append_str(b, ",\"status\":");
				csg_dyn_append_json_str(b, status);
				if (ws_uris[0] == '[') {
					csg_dyn_append_str(b, ",\"workspaces\":[");
					bool wfirst = true;
					const char *p = ws_uris;
					while ((p = strchr(p, '"')) != NULL) {
						p++;
						const char *q = strchr(p, '"');
						if (!q) break;
						size_t ul = (size_t)(q - p);
						if (ul > 0u && ul < 512u) {
							char uri_buf[512];
							memcpy(uri_buf, p, ul);
							uri_buf[ul] = '\0';
							if (!wfirst) csg_dyn_append(b, ",", 1u);
							wfirst = false;
							csg_dyn_append_str(b, "{\"workspaceFolderAbsoluteUri\":");
							csg_dyn_append_json_str(b, uri_buf);
							csg_dyn_append_str(b, "}");
						}
						p = q + 1;
					}
					csg_dyn_append_str(b, "]");
				}
				csg_dyn_append_str(b, ",\"trajectoryMetadata\":{");
				bool mfirst = true;
				if (proj_id[0] != '\0') {
					csg_dyn_append_str(b, "\"projectId\":");
					csg_dyn_append_json_str(b, proj_id);
					mfirst = false;
				}
				if (parent_id[0] != '\0') {
					if (!mfirst) csg_dyn_append(b, ",", 1u);
					csg_dyn_append_str(b, "\"parentConversationId\":");
					csg_dyn_append_json_str(b, parent_id);
					mfirst = false;
				}
				if (agent_name[0] != '\0') {
					if (!mfirst) csg_dyn_append(b, ",", 1u);
					csg_dyn_append_str(b, "\"agentName\":");
					csg_dyn_append_json_str(b, agent_name);
					mfirst = false;
				}
				if (nesting_depth > 0) {
					char dbuf[64];
					snprintf(dbuf, sizeof(dbuf), "%s\"nestingDepth\":%d", mfirst ? "" : ",", nesting_depth);
					csg_dyn_append_str(b, dbuf);
				}
				csg_dyn_append_str(b, "}}");
			}
			sqlite3_finalize(st);
		}
		sqlite3_close(db);
	} else if (db) {
		sqlite3_close(db);
	}
	csg_dyn_append_str(b, "}}");
	return true;
}

static bool ws_is_streaming_rpc(const char *proc) {
	const char *method = proc;
	const char *ls_pfx = "/exa.language_server_pb.LanguageServerService/";
	if (strncmp(proc, ls_pfx, strlen(ls_pfx)) == 0) {
		method = proc + strlen(ls_pfx);
	}
	return strcmp(method, "ProjectUpdatesStream") == 0 ||
	       strcmp(method, "JetboxSubscribeToSummaries") == 0 ||
	       strcmp(method, "JetboxSubscribeToState") == 0 ||
	       strcmp(method, "SubscribeToNuxes") == 0 ||
	       strcmp(method, "SubscribeToPlugins") == 0 ||
	       strcmp(method, "SubscribeToMcpServerStates") == 0;
}

static bool build_ws_ls_payload(const char *proc, csg_dyn_buf_t *out) {
	const char *method = proc;
	const char *ls_pfx = "/exa.language_server_pb.LanguageServerService/";
	if (strncmp(proc, ls_pfx, strlen(ls_pfx)) == 0) {
		method = proc + strlen(ls_pfx);
	}
	if (strcmp(method, "GetLocalUserInfo") == 0) {
		const char *home = getenv("HOME");
		if (!home || home[0] == '\0') home = "/home/dev";
		const char *user = getenv("USER");
		if (!user || user[0] == '\0') user = getenv("LOGNAME");
		if (!user || user[0] == '\0') {
			const char *slash = strrchr(home, '/');
			user = (slash && slash[1] != '\0') ? (slash + 1) : "dev";
		}
		char home_uri[1024];
		if (home[0] == '/') {
			snprintf(home_uri, sizeof(home_uri), "file://%s", home);
		} else {
			snprintf(home_uri, sizeof(home_uri), "file:///%s", home);
		}
		csg_dyn_append_str(out, "{\"homeDirUri\":");
		csg_dyn_append_json_str(out, home_uri);
		csg_dyn_append_str(out, ",\"homeDir\":");
		csg_dyn_append_json_str(out, home);
		csg_dyn_append_str(out, ",\"username\":");
		csg_dyn_append_json_str(out, user);
		csg_dyn_append_str(out, "}");
		return true;
	}
	if (strcmp(method, "HasAuthToken") == 0) {
		csg_dyn_append_str(out, "{\"hasToken\":true}");
		return true;
	}
	if (strcmp(method, "GetAuthStatus") == 0) {
		csg_dyn_append_str(out, "{\"isAuthenticated\":true,\"signedIn\":true,\"name\":\"Darcy Reed\",\"planName\":\"Ultra\"}");
		return true;
	}
	if (strcmp(method, "ListProjects") == 0) {
		csg_dyn_append_str(out, "{\"projectIds\":");
		(void)build_ws_project_ids_json(out);
		csg_dyn_append_str(out, "}");
		return true;
	}
	if (strcmp(method, "ProjectUpdatesStream") == 0) {
		csg_dyn_append_str(out, "{\"projectList\":{\"projectIds\":");
		(void)build_ws_project_ids_json(out);
		csg_dyn_append_str(out, "}}");
		return true;
	}
	if (strcmp(method, "JetboxSubscribeToSummaries") == 0 ||
	    strcmp(method, "GetAllCascadeTrajectories") == 0) {
		return build_ls_trajectories_json(out);
	}
	if (strcmp(method, "GetUserStatus") == 0) {
		csg_dyn_append_str(out,
		    "{\"userStatus\":{\"name\":\"Darcy Reed\","
		    "\"userTier\":{\"id\":\"g1-ultra-tier\",\"name\":\"Ultra\",\"description\":\"Google AI Ultra\"},"
		    "\"planStatus\":{\"planInfo\":{\"planName\":\"Ultra\"}}},"
		    "\"planInfo\":{\"planName\":\"Ultra\"}}");
		return true;
	}
	csg_dyn_append_str(out, "{}");
	return true;
}

static bool try_handle_standalone_connect_ws(
	int cfd,
	const char *method,
	const char *raw_path,
	const char *small_req
) {
	if (!g_ls_write_discovery) return false;
	if (strcmp(raw_path, "/connect-websocket") != 0) return false;
	if (!is_valid_ws_upgrade_req(method, small_req)) {
		/* Omit Upgrade header on 426 so HTTP/2 proxies do not reject it per RFC 9113 */
		send_owner_json(cfd, 426, "Upgrade Required",
		                NULL,
		                "{\"ok\":false,\"error\":\"websocket_upgrade_required\"}");
		return true;
	}

	char ws_key[128] = "";
	if (!extract_http_header(small_req, "Sec-WebSocket-Key", ws_key, sizeof(ws_key)) ||
	    ws_key[0] == '\0') {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_websocket_key\"}");
		return true;
	}
	char concat[256];
	int clen = snprintf(concat, sizeof(concat),
	                    "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", ws_key);
	if (clen <= 0 || (size_t)clen >= sizeof(concat)) {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_websocket_key\"}");
		return true;
	}
	uint8_t digest[20];
	csg_sha1((const uint8_t *)concat, (size_t)clen, digest);
	char accept[64] = "";
	(void)csg_base64_encode(digest, sizeof(digest), accept, sizeof(accept));

	char resp[512];
	int rlen = snprintf(resp, sizeof(resp),
	                    "HTTP/1.1 101 Switching Protocols\r\n"
	                    "Upgrade: websocket\r\n"
	                    "Connection: Upgrade\r\n"
	                    "Sec-WebSocket-Accept: %s\r\n"
	                    "\r\n",
	                    accept);
	if (rlen <= 0 || !send_all(cfd, (const uint8_t *)resp, (size_t)rlen)) {
		return true;
	}

	/* RFC 6455 frame loop: dispatch occ JSON-over-WS ConnectRPC unary/stream frames. */
	uint8_t fhdr[2];
	char *frag_buf = NULL;
	size_t frag_len = 0u;
	uint8_t frag_opcode = 0u;
	bool frag_active = false;
	const size_t max_ws_msg = 65536u;
	while (!g_stop) {
		struct pollfd pfd;
		pfd.fd = cfd;
		pfd.events = POLLIN;
		pfd.revents = 0;
		int pr = poll(&pfd, 1, 1000);
		if (pr == 0) continue;
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (recv(cfd, fhdr, 2u, MSG_WAITALL) != 2) break;
		/* RFC 6455: RSV1..3 MUST be 0 when no extension is negotiated. */
		if ((fhdr[0] & 0x70u) != 0u) {
			uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
			(void)send_all(cfd, close_f, sizeof(close_f));
			break;
		}
		bool fin = (fhdr[0] & 0x80u) != 0u;
		uint8_t opcode = (uint8_t)(fhdr[0] & 0x0Fu);
		bool masked = (fhdr[1] & 0x80u) != 0u;
		/* RFC 6455: all client-to-server frames MUST be masked. */
		if (!masked) {
			uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
			(void)send_all(cfd, close_f, sizeof(close_f));
			break;
		}
		uint64_t plen = (uint64_t)(fhdr[1] & 0x7Fu);
		if (plen == 126u) {
			uint8_t ext[2];
			if (recv(cfd, ext, 2u, MSG_WAITALL) != 2) break;
			plen = ((uint64_t)ext[0] << 8) | (uint64_t)ext[1];
		} else if (plen == 127u) {
			uint8_t ext[8];
			if (recv(cfd, ext, 8u, MSG_WAITALL) != 8) break;
			plen = 0u;
			for (size_t i = 0u; i < 8u; i++) plen = (plen << 8) | ext[i];
			/* RFC 6455: most significant bit of 64-bit payload length MUST be 0. */
			if ((plen >> 63) != 0u) {
				uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
				(void)send_all(cfd, close_f, sizeof(close_f));
				break;
			}
		}
		uint8_t mask[4] = {0, 0, 0, 0};
		if (recv(cfd, mask, 4u, MSG_WAITALL) != 4) break;
		/* RFC 6455: control frames MUST NOT be fragmented and payload MUST be <= 125 bytes. */
		if (opcode >= 0x08u && (!fin || plen > 125u)) {
			uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
			(void)send_all(cfd, close_f, sizeof(close_f));
			break;
		}
		if (plen > max_ws_msg) {
			uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xF1u};
			(void)send_all(cfd, close_f, sizeof(close_f));
			break;
		}
		char *msg = (char *)malloc((size_t)plen + 1u);
		if (!msg) break;
		uint64_t rem = plen;
		size_t off = 0u;
		bool read_ok = true;
		while (rem > 0u) {
			ssize_t r = recv(cfd, msg + off, (size_t)rem, MSG_WAITALL);
			if (r <= 0) {
				read_ok = false;
				break;
			}
#ifdef CSG_HAVE_ASM
			uint32_t rot_mask = (uint32_t)mask[off & 3u] |
			                    ((uint32_t)mask[(off + 1u) & 3u] << 8) |
			                    ((uint32_t)mask[(off + 2u) & 3u] << 16) |
			                    ((uint32_t)mask[(off + 3u) & 3u] << 24);
			csg_asm_ws_unmask((uint8_t *)(msg + off), (size_t)r, rot_mask);
#else
			for (ssize_t i = 0; i < r; i++) {
				msg[off + (size_t)i] = (char)((uint8_t)msg[off + (size_t)i] ^ mask[(off + (size_t)i) & 3u]);
			}
#endif
			off += (size_t)r;
			rem -= (uint64_t)r;
		}
		msg[off] = '\0';
		if (!read_ok) {
			free(msg);
			break;
		}
		if (opcode == 0x08u) {
			free(msg);
			uint8_t close_f[2] = {0x88u, 0x00u};
			(void)send_all(cfd, close_f, 2u);
			break;
		} else if (opcode == 0x09u) {
			uint8_t pong[127];
			pong[0] = 0x8Au;
			pong[1] = (uint8_t)plen;
			if (plen > 0u) memcpy(pong + 2u, msg, (size_t)plen);
			free(msg);
			if (!send_all(cfd, pong, (size_t)plen + 2u)) break;
			continue;
		} else if (opcode == 0x0Au) {
			free(msg);
			continue;
		}
		/* Handle fragmented data frames with bounded reassembly buffer. */
		uint8_t eff_opcode = opcode;
		if (opcode == 0x00u) {
			if (!frag_active) {
				free(msg);
				uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
				(void)send_all(cfd, close_f, sizeof(close_f));
				break;
			}
			if (frag_len + (size_t)plen > max_ws_msg) {
				free(msg);
				uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xF1u};
				(void)send_all(cfd, close_f, sizeof(close_f));
				break;
			}
			if (plen > 0u) {
				char *nb = (char *)realloc(frag_buf, frag_len + (size_t)plen + 1u);
				if (!nb) {
					free(msg);
					break;
				}
				frag_buf = nb;
				memcpy(frag_buf + frag_len, msg, (size_t)plen);
				frag_len += (size_t)plen;
				frag_buf[frag_len] = '\0';
			}
			free(msg);
			if (!fin) continue;
			msg = frag_buf;
			frag_buf = NULL;
			frag_len = 0u;
			eff_opcode = frag_opcode;
			frag_active = false;
			if (!msg) {
				msg = (char *)calloc(1u, 1u);
				if (!msg) break;
			}
		} else if (opcode == 0x01u || opcode == 0x02u) {
			if (frag_active) {
				free(msg);
				uint8_t close_f[4] = {0x88u, 0x02u, 0x03u, 0xEAu};
				(void)send_all(cfd, close_f, sizeof(close_f));
				break;
			}
			if (!fin) {
				frag_buf = msg;
				frag_len = (size_t)plen;
				frag_opcode = opcode;
				frag_active = true;
				continue;
			}
		}
		if (eff_opcode == 0x01u) {
			char stream_id[128] = "";
			char ftype[32] = "";
			char proc[256] = "";
			(void)ws_json_get_str(msg, "streamId", stream_id, sizeof(stream_id));
			(void)ws_json_get_str(msg, "type", ftype, sizeof(ftype));
			(void)ws_json_get_str(msg, "procedure", proc, sizeof(proc));
			if (strcmp(ftype, "ping") == 0 && stream_id[0] != '\0') {
				csg_dyn_buf_t pf = {0};
				csg_dyn_append_str(&pf, "{\"streamId\":");
				csg_dyn_append_json_str(&pf, stream_id);
				csg_dyn_append_str(&pf, ",\"type\":\"pong\"}\n");
				bool ok = ws_send_text_frame(cfd, pf.data, pf.len);
				free(pf.data);
				free(msg);
				if (!ok) break;
				continue;
			}
			if (strcmp(ftype, "start") == 0 && stream_id[0] != '\0') {
				csg_dyn_buf_t payload = {0};
				(void)build_ws_ls_payload(proc, &payload);
				csg_dyn_buf_t df = {0};
				csg_dyn_append_str(&df, "{\"streamId\":");
				csg_dyn_append_json_str(&df, stream_id);
				csg_dyn_append_str(&df, ",\"type\":\"data\",\"payload\":");
				if (payload.data && payload.len > 0u) {
					csg_dyn_append(&df, payload.data, payload.len);
				} else {
					csg_dyn_append_str(&df, "{}");
				}
				csg_dyn_append_str(&df, "}");
				bool ok = ws_send_text_frame(cfd, df.data, df.len);
				free(df.data);
				free(payload.data);
				/* Keep server-streaming RPCs open until client cancels or disconnects. */
				bool is_stream = ws_is_streaming_rpc(proc) || (strstr(msg, "\"stream\":true") != NULL);
				if (ok && !is_stream) {
					csg_dyn_buf_t ef = {0};
					csg_dyn_append_str(&ef, "{\"streamId\":");
					csg_dyn_append_json_str(&ef, stream_id);
					csg_dyn_append_str(&ef, ",\"type\":\"end\",\"statusCode\":200}");
					ok = ws_send_text_frame(cfd, ef.data, ef.len);
					free(ef.data);
				}
				free(msg);
				if (!ok) break;
				continue;
			}
		}
		free(msg);
	}
	free(frag_buf);
	return true;
}

static bool worker_get_ro_db_and_stmt(
	const char *db_path,
	bool want_list_stmt,
	sqlite3 **out_db,
	sqlite3_stmt **out_stmt,
	bool *out_owned
) {
	static const char *k_list_sql =
		"SELECT m.conversation_id, m.title, m.preview, m.step_count, "
		"m.last_modified_time, m.workspace_uris, m.status, m.project_id, "
		"COALESCE(m.not_fully_idle,0), COALESCE(m.killed,0), "
		"COALESCE(k.active_children,0) "
		"FROM conversation_summaries m "
		"LEFT JOIN ("
		"  SELECT parent_conversation_id, COUNT(*) AS active_children "
		"  FROM conversation_summaries "
		"  WHERE parent_conversation_id <> '' AND COALESCE(killed,0) = 0 "
		"    AND (status LIKE '%RUNNING%' OR COALESCE(not_fully_idle,0) = 1) "
		"  GROUP BY parent_conversation_id"
		") k ON k.parent_conversation_id = m.conversation_id "
		"WHERE m.parent_conversation_id IS NULL OR m.parent_conversation_id = '' "
		"ORDER BY m.last_modified_time DESC LIMIT ?;";
	static const char *k_get_sql =
		"SELECT conversation_id, title, preview, step_count, last_modified_time, "
		"workspace_uris, status, project_id, COALESCE(not_fully_idle,0), COALESCE(killed,0) "
		"FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;";

	*out_db = NULL;
	*out_stmt = NULL;
	*out_owned = false;

	csg_worker_state_t *ws = worker_state_current(true);
	if (ws) {
		if (ws->ro_db && strcmp(ws->ro_db_path, db_path) != 0) {
			worker_state_close_db(ws);
		}
		if (!ws->ro_db) {
			if (sqlite3_open_v2(db_path, &ws->ro_db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !ws->ro_db) {
				worker_state_close_db(ws);
				return false;
			}
			sqlite3_busy_timeout(ws->ro_db, 5000);
			snprintf(ws->ro_db_path, sizeof(ws->ro_db_path), "%s", db_path);
		}
		sqlite3_stmt **slot = want_list_stmt ? &ws->stmt_list_convs : &ws->stmt_get_conv;
		const char *sql = want_list_stmt ? k_list_sql : k_get_sql;
		if (!*slot) {
			if (sqlite3_prepare_v2(ws->ro_db, sql, -1, slot, NULL) != SQLITE_OK || !*slot) {
				if (*slot) {
					sqlite3_finalize(*slot);
					*slot = NULL;
				}
				return false;
			}
		} else {
			sqlite3_reset(*slot);
			sqlite3_clear_bindings(*slot);
		}
		*out_db = ws->ro_db;
		*out_stmt = *slot;
		*out_owned = false;
		return true;
	}

	sqlite3 *db = NULL;
	if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !db) {
		if (db) sqlite3_close(db);
		return false;
	}
	sqlite3_busy_timeout(db, 5000);
	sqlite3_stmt *stmt = NULL;
	const char *sql = want_list_stmt ? k_list_sql : k_get_sql;
	if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) != SQLITE_OK || !stmt) {
		if (stmt) sqlite3_finalize(stmt);
		sqlite3_close(db);
		return false;
	}
	*out_db = db;
	*out_stmt = stmt;
	*out_owned = true;
	return true;
}

static void worker_release_ro_stmt(
	sqlite3 *db,
	sqlite3_stmt *stmt,
	bool owned,
	bool invalidate_stmt,
	bool want_list_stmt
) {
	if (owned) {
		if (stmt) sqlite3_finalize(stmt);
		if (db) sqlite3_close(db);
		return;
	}
	if (invalidate_stmt) {
		csg_worker_state_t *ws = worker_state_current(false);
		if (ws) {
			sqlite3_stmt **slot = want_list_stmt ? &ws->stmt_list_convs : &ws->stmt_get_conv;
			if (*slot == stmt) {
				sqlite3_finalize(*slot);
				*slot = NULL;
				return;
			}
		}
		if (stmt) sqlite3_finalize(stmt);
		return;
	}
	if (stmt) {
		sqlite3_reset(stmt);
		sqlite3_clear_bindings(stmt);
	}
}

static bool try_serve_list_conversations_fastpath(
	int cfd,
	const char *method,
	const char *raw_path,
	const char *body,
	size_t body_len
) {
	if (strcmp(method, "POST") != 0 ||
	    strcmp(raw_path, "/product.v1.ConversationService/ListConversations") != 0) {
		return false;
	}
	csg_hook_ctx_t hctx;
	memset(&hctx, 0, sizeof(hctx));
	hctx.method = raw_path;
	hctx.method_len = strlen(raw_path);
	if (daemon_hook_dispatch(CSG_HOOK_RPC_IN, &hctx) == CSG_HOOK_BLOCK) {
		send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"blocked_by_hook\"}");
		return true;
	}
	(void)body_len;
	int limit = 60;
	if (body && !extract_json_int(body, "pageSize", &limit)) {
		(void)extract_json_int(body, "limit", &limit);
	}
	if (limit <= 0) limit = 60;
	if (limit > 200) limit = 200;
	bool include_archived = false;
	if (body) (void)extract_json_bool_field(body, "includeArchived", &include_archived);

	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	const size_t out_cap = 131072u;
	char *out_buf = (char *)malloc(out_cap);
	if (!out_buf) {
		send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
		return true;
	}
	sqlite3 *db = NULL;
	sqlite3_stmt *stmt = NULL;
	bool stmt_owned = false;
	if (!worker_get_ro_db_and_stmt(db_path, true, &db, &stmt, &stmt_owned)) {
		free(out_buf);
		send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
		return true;
	}
	size_t pos = (size_t)snprintf(out_buf, out_cap, "{\"conversations\":[");
	int count = 0;
	int step_rc = SQLITE_DONE;
	sqlite3_bind_int(stmt, 1, limit);
	while ((step_rc = sqlite3_step(stmt)) == SQLITE_ROW && pos + 1536u < out_cap) {
		const char *id = (const char *)sqlite3_column_text(stmt, 0);
		const char *ti = (const char *)sqlite3_column_text(stmt, 1);
		const char *pv = (const char *)sqlite3_column_text(stmt, 2);
		int sc = sqlite3_column_int(stmt, 3);
		const char *lm = (const char *)sqlite3_column_text(stmt, 4);
		const char *ws = (const char *)sqlite3_column_text(stmt, 5);
		const char *st = (const char *)sqlite3_column_text(stmt, 6);
		const char *pi = (const char *)sqlite3_column_text(stmt, 7);
		int nfi = sqlite3_column_int(stmt, 8);
		int kil = sqlite3_column_int(stmt, 9);
		int ac = sqlite3_column_int(stmt, 10);
		if (!include_archived && id && id[0] != '\0') {
			csg_conv_override_t ov_c;
			if (copy_conv_override_safe(id, &ov_c) && (ov_c.deleted || ov_c.archived == 1)) {
				continue;
			}
		}
		char lm_norm[96], st_norm[96], ws_json[768];
		normalize_rfc3339(lm ? lm : "", lm_norm, sizeof(lm_norm));
		normalize_cascade_status(st ? st : "", st_norm, sizeof(st_norm));
		(void)format_workspace_uris_json(ws ? ws : "", ws_json, sizeof(ws_json));
		char eid[128], eti[512], epv[512], elm[96], est[96], epi[128];
		json_escape_into(id ? id : "", eid, sizeof(eid));
		json_escape_into(ti ? ti : "", eti, sizeof(eti));
		json_escape_into(pv ? pv : "", epv, sizeof(epv));
		json_escape_into(lm_norm, elm, sizeof(elm));
		json_escape_into(st_norm, est, sizeof(est));
		json_escape_into(pi ? pi : "", epi, sizeof(epi));
		int w = snprintf(out_buf + pos, out_cap - pos,
			"%s{\"conversationId\":\"%s\",\"title\":\"%s\",\"preview\":\"%s\","
			"\"stepCount\":%d,\"lastModifiedTime\":\"%s\",\"workspaceUris\":%s,"
			"\"status\":\"%s\",\"projectId\":\"%s\",\"notFullyIdle\":%s,"
			"\"killed\":%s,\"activeChildren\":%d}",
			count ? "," : "", eid, eti, epv, sc, elm, ws_json, est, epi,
			nfi ? "true" : "false", kil ? "true" : "false", ac);
		if (w > 0 && pos + (size_t)w < out_cap) pos += (size_t)w;
		count++;
	}
	bool bad_stmt = (step_rc != SQLITE_ROW && step_rc != SQLITE_DONE && step_rc != SQLITE_BUSY);
	worker_release_ro_stmt(db, stmt, stmt_owned, bad_stmt, true);
	snprintf(out_buf + pos, out_cap - pos, "]}");
	memset(&hctx, 0, sizeof(hctx));
	hctx.method = raw_path;
	hctx.method_len = strlen(raw_path);
	(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
	send_json(cfd, 200, "OK", out_buf);
	free(out_buf);
	return true;
}

static bool try_serve_get_conversation_fastpath(
	int cfd,
	const char *method,
	const char *raw_path,
	const char *body,
	size_t body_len
) {
	if (strcmp(method, "POST") != 0 ||
	    strcmp(raw_path, "/product.v1.ConversationService/GetConversation") != 0) {
		return false;
	}
	csg_hook_ctx_t hctx;
	memset(&hctx, 0, sizeof(hctx));
	hctx.method = raw_path;
	hctx.method_len = strlen(raw_path);
	if (daemon_hook_dispatch(CSG_HOOK_RPC_IN, &hctx) == CSG_HOOK_BLOCK) {
		send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"blocked_by_hook\"}");
		return true;
	}
	(void)body_len;
	char cid[128] = "";
	if (!body ||
	    (!extract_json_str(body, "conversationId", cid, sizeof(cid)) &&
	     !extract_json_str(body, "id", cid, sizeof(cid)))) {
		send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_conversation_id\"}");
		return true;
	}
	char db_path[1024];
	(void)csg_conv_db_path(db_path, sizeof(db_path));
	sqlite3 *db = NULL;
	sqlite3_stmt *stmt = NULL;
	bool stmt_owned = false;
	if (!worker_get_ro_db_and_stmt(db_path, false, &db, &stmt, &stmt_owned)) {
		send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
		return true;
	}
	sqlite3_bind_text(stmt, 1, cid, -1, SQLITE_STATIC);
	int step_rc = sqlite3_step(stmt);
	bool found = false;
	char out_buf[4096];
	if (step_rc == SQLITE_ROW) {
		found = true;
		const char *id = (const char *)sqlite3_column_text(stmt, 0);
		const char *ti = (const char *)sqlite3_column_text(stmt, 1);
		const char *pv = (const char *)sqlite3_column_text(stmt, 2);
		int sc = sqlite3_column_int(stmt, 3);
		const char *lm = (const char *)sqlite3_column_text(stmt, 4);
		const char *ws = (const char *)sqlite3_column_text(stmt, 5);
		const char *st = (const char *)sqlite3_column_text(stmt, 6);
		const char *pi = (const char *)sqlite3_column_text(stmt, 7);
		int nfi = sqlite3_column_int(stmt, 8);
		int kil = sqlite3_column_int(stmt, 9);
		char lm_norm[96], st_norm[96], ws_json[768];
		normalize_rfc3339(lm ? lm : "", lm_norm, sizeof(lm_norm));
		normalize_cascade_status(st ? st : "", st_norm, sizeof(st_norm));
		(void)format_workspace_uris_json(ws ? ws : "", ws_json, sizeof(ws_json));
		char eid[128], eti[512], epv[512], elm[96], est[96], epi[128];
		json_escape_into(id ? id : "", eid, sizeof(eid));
		json_escape_into(ti ? ti : "", eti, sizeof(eti));
		json_escape_into(pv ? pv : "", epv, sizeof(epv));
		json_escape_into(lm_norm, elm, sizeof(elm));
		json_escape_into(st_norm, est, sizeof(est));
		json_escape_into(pi ? pi : "", epi, sizeof(epi));
		snprintf(out_buf, sizeof(out_buf),
			"{\"conversation\":{\"conversationId\":\"%s\",\"title\":\"%s\","
			"\"preview\":\"%s\",\"stepCount\":%d,\"lastModifiedTime\":\"%s\","
			"\"workspaceUris\":%s,\"status\":\"%s\",\"projectId\":\"%s\","
			"\"notFullyIdle\":%s,\"killed\":%s}}",
			eid, eti, epv, sc, elm, ws_json, est, epi,
			nfi ? "true" : "false", kil ? "true" : "false");
	}
	bool bad_stmt = (step_rc != SQLITE_ROW && step_rc != SQLITE_DONE && step_rc != SQLITE_BUSY);
	worker_release_ro_stmt(db, stmt, stmt_owned, bad_stmt, false);
	memset(&hctx, 0, sizeof(hctx));
	hctx.method = raw_path;
	hctx.method_len = strlen(raw_path);
	(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
	if (found) send_json(cfd, 200, "OK", out_buf);
	else send_json(cfd, 404, "Not Found", "{\"conversation\":null}");
	return true;
}
static csg_orch_client_t  g_main_orch_cli;
static csg_orch_server_t  g_main_orch_srv;

#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
static csg_j2w_host_t g_j2w_host;
static bool           g_j2w_host_ready = false;

static void j2w_host_ensure_init(void) {
	if (!g_j2w_host_ready) {
#if !defined(_WIN32)
		/* Cranelift JIT worker threads inside libjs2wasm_runner.a overflow Rust's 2 MiB default stack. */
		if (!getenv("RUST_MIN_STACK")) {
			setenv("RUST_MIN_STACK", "16777216", 0);
		}
#endif
		csg_j2w_host_init(&g_j2w_host,
		                  CSG_J2W_HOST_DEFAULT_MAX_WARM,
		                  CSG_J2W_HOST_DEFAULT_MAX_BYTES,
		                  NULL,
		                  NULL);
		g_j2w_host_ready = true;
	}
}
#endif

static char g_wire_fp_json[2048] = "";
static _Atomic bool g_wire_fp_ready = false;

static void init_wire_fingerprint_json(void) {
#ifndef CSG_HAVE_ASM
	static const char hex[] = "0123456789abcdef";
#endif
	csg_tls_openssl_t ossl;
	int ossl_rc = csg_tls_openssl_load(&ossl);
	char soname[64] = "unavailable";
	bool ossl_loaded = false;
	if (ossl_rc == CSG_TLS_H2_OK) {
		ossl_loaded = true;
		if (ossl.loaded_soname && ossl.loaded_soname[0] != '\0') {
			snprintf(soname, sizeof(soname), "%s", ossl.loaded_soname);
		}
		csg_tls_openssl_unload(&ossl);
	}

	const csg_provider_spec_t *spec = csg_provider_get(CSG_PROVIDER_ANTIGRAVITY);
	uint8_t preface[128];
	size_t preface_len = 0u;
	char preface_hex[257];
	preface_hex[0] = '\0';
	if (spec && csg_h2_build_connection_preface(&spec->fingerprint, preface, sizeof(preface), &preface_len) == CSG_TLS_H2_OK) {
		if (preface_len > 128u) preface_len = 128u;
#ifdef CSG_HAVE_ASM
		csg_asm_hex_encode(preface_hex, preface, preface_len);
#else
		for (size_t i = 0u; i < preface_len; i++) {
			preface_hex[i * 2u] = hex[(preface[i] >> 4) & 0x0Fu];
			preface_hex[i * 2u + 1u] = hex[preface[i] & 0x0Fu];
		}
#endif
		preface_hex[preface_len * 2u] = '\0';
	}

	char e_soname[96], e_alpn[64], e_min_tls[32], e_ciphers[256], e_curves[128];
	char e_pseudo[96], e_settings[128], e_horder[160], e_runtime[64];
	json_escape_into(soname, e_soname, sizeof(e_soname));
	json_escape_into((spec && spec->fingerprint.alpn) ? spec->fingerprint.alpn : "", e_alpn, sizeof(e_alpn));
	json_escape_into((spec && spec->fingerprint.min_tls) ? spec->fingerprint.min_tls : "", e_min_tls, sizeof(e_min_tls));
	json_escape_into((spec && spec->fingerprint.tls_ciphers) ? spec->fingerprint.tls_ciphers : "", e_ciphers, sizeof(e_ciphers));
	json_escape_into((spec && spec->fingerprint.tls_curves) ? spec->fingerprint.tls_curves : "", e_curves, sizeof(e_curves));
	json_escape_into((spec && spec->fingerprint.h2_pseudo_order) ? spec->fingerprint.h2_pseudo_order : "", e_pseudo, sizeof(e_pseudo));
	json_escape_into((spec && spec->fingerprint.h2_settings) ? spec->fingerprint.h2_settings : "", e_settings, sizeof(e_settings));
	json_escape_into((spec && spec->fingerprint.header_order) ? spec->fingerprint.header_order : "", e_horder, sizeof(e_horder));
	json_escape_into((spec && spec->fingerprint.client_runtime) ? spec->fingerprint.client_runtime : "", e_runtime, sizeof(e_runtime));

	snprintf(g_wire_fp_json, sizeof(g_wire_fp_json),
	         "{\"ok\":true,\"provider\":\"antigravity\",\"openssl_loaded\":%s,"
	         "\"openssl_soname\":\"%s\",\"client_runtime\":\"%s\","
	         "\"alpn\":\"%s\",\"min_tls\":\"%s\",\"tls_ciphers\":\"%s\","
	         "\"tls_curves\":\"%s\",\"h2_pseudo_order\":\"%s\","
	         "\"h2_settings\":\"%s\",\"h2_window_update\":%u,"
	         "\"h2_preface_len\":%zu,\"h2_preface_hex\":\"%s\","
	         "\"header_order\":\"%s\"}",
	         ossl_loaded ? "true" : "false", e_soname, e_runtime,
	         e_alpn, e_min_tls, e_ciphers, e_curves, e_pseudo, e_settings,
	         spec ? spec->fingerprint.h2_window_update : 0u,
	         preface_len, preface_hex, e_horder);
	atomic_store_explicit(&g_wire_fp_ready, true, memory_order_release);
}

/* Live auth/session state populated from csg_orch_accounts_wire_ctx() at startup. */
static _Atomic bool      g_auth_logged_in           = false;
static _Atomic bool      g_auth_logged_out          = false;
static _Atomic uint32_t  g_auth_account_count       = 0u;
static char              g_auth_active_plan[64]     = "";
static char              g_auth_expired_reason[128] = "";

/* Hot-reload and SSR telemetry atomics. */
static _Atomic uint64_t  g_daemon_start_ms          = 0ULL;
static _Atomic uint64_t  g_hot_reload_css_rev       = 1ULL;
static _Atomic uint64_t  g_hot_reload_state_rev     = 1ULL;
static _Atomic uint32_t  g_ssr_started_workers      = CSG_POOL_WORKERS;

/* Bounded in-memory authorization table for POST /api/automations/authorize. */
#define CSG_AUTO_AUTH_MAX 64u
typedef struct csg_auto_auth_entry {
	bool     used;
	char     id[64];
	char     action[64];
	uint64_t authorized_at_ms;
} csg_auto_auth_entry_t;

static csg_auto_auth_entry_t g_auto_auths[CSG_AUTO_AUTH_MAX];
static size_t                g_auto_auth_next = 0u;

static size_t total_connectrpc_routes(void) {
	size_t c_core = 0u, c_b1 = 0u, c_b2 = 0u;
	(void)csg_orch_connectrpc_routes(&c_core);
	(void)csg_ls_batch1_rpcs(&c_b1);
	(void)csg_ls_batch2_rpcs(&c_b2);
	return c_core + c_b1 + c_b2;
}

static void send_auth_session_json(int cfd) {
	bool logged_out = atomic_load_explicit(&g_auth_logged_out, memory_order_acquire);
	bool logged_in = atomic_load_explicit(&g_auth_logged_in, memory_order_acquire);
	bool authenticated = logged_in && !logged_out;
	uint32_t acct_cnt = atomic_load_explicit(&g_auth_account_count, memory_order_acquire);
	char e_plan[96], e_reason[192], resp[512];
	json_escape_into(g_auth_active_plan, e_plan, sizeof(e_plan));
	if (logged_out) {
		json_escape_into("logged_out", e_reason, sizeof(e_reason));
	} else {
		json_escape_into(g_auth_expired_reason, e_reason, sizeof(e_reason));
	}
	snprintf(resp, sizeof(resp),
	         "{\"ok\":true,\"authenticated\":%s,\"account_count\":%u,"
	         "\"active_plan\":\"%s\",\"auth_expired_reason\":\"%s\",\"standalone\":true}",
	         authenticated ? "true" : "false",
	         acct_cnt, e_plan, e_reason);
	send_json(cfd, 200, "OK", resp);
}

static void send_voice_status_json(int cfd) {
	const char *ep = getenv("CSG_VOICE_ENDPOINT");
	bool has_ep = (ep && ep[0] != '\0');
	bool has_dev_snd = false;
	DIR *d = opendir("/dev/snd");
	if (d) {
		struct dirent *ent;
		while ((ent = readdir(d)) != NULL) {
			if (ent->d_name[0] != '.') {
				has_dev_snd = true;
				break;
			}
		}
		closedir(d);
	}
	bool avail = has_ep || has_dev_snd;
	const char *engine = has_ep ? "endpoint" : (has_dev_snd ? "alsa" : "none");
	char resp[256];
	snprintf(resp, sizeof(resp),
	         "{\"ok\":true,\"available\":%s,\"engine\":\"%s\","
	         "\"has_dev_snd\":%s,\"endpoint_configured\":%s}",
	         avail ? "true" : "false", engine,
	         has_dev_snd ? "true" : "false",
	         has_ep ? "true" : "false");
	send_json(cfd, 200, "OK", resp);
}

static void send_hot_reload_json(int cfd, bool bumped) {
	uint64_t start_ms = atomic_load_explicit(&g_daemon_start_ms, memory_order_acquire);
	uint64_t now_ms = now_epoch_ms();
	uint64_t uptime_sec = (start_ms > 0ULL && now_ms >= start_ms) ? ((now_ms - start_ms) / 1000ULL) : 0ULL;
	uint64_t css_rev = atomic_load_explicit(&g_hot_reload_css_rev, memory_order_acquire);
	uint64_t state_rev = atomic_load_explicit(&g_hot_reload_state_rev, memory_order_acquire);
	char resp[256];
	if (bumped) {
		snprintf(resp, sizeof(resp),
		         "{\"ok\":true,\"hot_reload\":true,\"bumped\":true,"
		         "\"pid\":%ld,\"uptime_sec\":%llu,\"css_rev\":%llu,\"state_rev\":%llu}",
		         (long)getpid(),
		         (unsigned long long)uptime_sec,
		         (unsigned long long)css_rev,
		         (unsigned long long)state_rev);
	} else {
		snprintf(resp, sizeof(resp),
		         "{\"ok\":true,\"hot_reload\":true,"
		         "\"pid\":%ld,\"uptime_sec\":%llu,\"css_rev\":%llu,\"state_rev\":%llu}",
		         (long)getpid(),
		         (unsigned long long)uptime_sec,
		         (unsigned long long)css_rev,
		         (unsigned long long)state_rev);
	}
	send_json(cfd, 200, "OK", resp);
}

static void send_ssr_session_json(int cfd) {
	size_t routes = total_connectrpc_routes();
	uint32_t workers = atomic_load_explicit(&g_ssr_started_workers, memory_order_acquire);
	uint32_t accts = atomic_load_explicit(&g_auth_account_count, memory_order_acquire);
	char resp[256];
	snprintf(resp, sizeof(resp),
	         "{\"ok\":true,\"standalone\":true,\"mode\":\"daemon\","
	         "\"connectrpc_routes\":%zu,\"workers\":%u,\"accounts_loaded\":%u}",
	         routes, workers, accts);
	send_json(cfd, 200, "OK", resp);
}

static bool try_serve_lockfree_fastpath(int cfd, const char *method, const char *raw_path, const char *query_str) {
	if (strcmp(method, "POST") == 0) {
		if (strcmp(raw_path, "/api/auth/logout") == 0) {
			atomic_store_explicit(&g_auth_logged_out, true, memory_order_release);
			send_json(cfd, 200, "OK", "{\"ok\":true,\"authenticated\":false}");
			return true;
		}
		if (strcmp(raw_path, "/api/ssr/session") == 0) {
			send_ssr_session_json(cfd);
			return true;
		}
		return false;
	}
	bool is_head = (strcmp(method, "HEAD") == 0);
	if (is_head && strncmp(raw_path, "/api/stickers/", 14) != 0) return false;
	if (!is_head && strcmp(method, "GET") != 0) return false;

	if (strcmp(raw_path, "/healthz") == 0) {
		send_json(cfd, 200, "OK", "{\"ok\":true}");
		return true;
	}

	if (strcmp(raw_path, "/api/auth/session") == 0) {
		send_auth_session_json(cfd);
		return true;
	}

	if (strcmp(raw_path, "/api/voice/status") == 0) {
		send_voice_status_json(cfd);
		return true;
	}

	if (strcmp(raw_path, "/api/hot-reload/status") == 0) {
		send_hot_reload_json(cfd, false);
		return true;
	}

	if (strcmp(raw_path, "/api/ssr/session") == 0) {
		send_ssr_session_json(cfd);
		return true;
	}

	if (strcmp(raw_path, "/api/wire/fingerprint") == 0) {
		if (atomic_load_explicit(&g_wire_fp_ready, memory_order_acquire)) {
			send_json(cfd, 200, "OK", g_wire_fp_json);
		} else {
			send_json(cfd, 503, "Service Unavailable",
			          "{\"ok\":false,\"error\":\"wire_fingerprint_uninitialized\"}");
		}
		return true;
	}

	if (strcmp(raw_path, "/") == 0 || strcmp(raw_path, "/health") == 0 ||
	    strcmp(raw_path, "/api/health") == 0) {
		char health_out[512];
		uint32_t bv_cnt = atomic_load_explicit(&g_bv_active_cnt, memory_order_relaxed);
		snprintf(health_out, sizeof(health_out),
		         "{\"ok\":true,\"service\":\"csg_orch_daemon\",\"standalone\":true,"
		         "\"upstream_antigravity_deps\":0,\"mcp_connected\":%s,"
		         "\"mcp_server\":\"%.63s\",\"mcp_version\":\"%.31s\","
		         "\"mcp_tools\":%u,\"mcp_calls\":%u,\"connectrpc_routes\":307,"
		         "\"browser_sessions\":%u}",
		         g_main_mcp.connected ? "true" : "false",
		         g_main_mcp.server_name, g_main_mcp.server_version,
		         g_main_mcp.tool_count, g_main_mcp.calls_completed, bv_cnt);
		send_json(cfd, 200, "OK", health_out);
		return true;
	}

	if (strcmp(raw_path, "/api/hooks") == 0) {
		send_hooks_json(cfd);
		return true;
	}

	if (strcmp(raw_path, "/api/remote/info") == 0) {
		char active_cid[80] = "", eactive[112];
		char cur_host[64] = "", ehost[96];
		swr_get_active_cid(active_cid, sizeof(active_cid));
		json_escape_into(active_cid, eactive, sizeof(eactive));
		get_active_ssh_host(cur_host, sizeof(cur_host));
		json_escape_into(cur_host, ehost, sizeof(ehost));
		char info_out[1024];
		snprintf(info_out, sizeof(info_out),
		         "{\"ok\":true,\"authority\":\"ssh-remote+%s\",\"label\":\"SSH: %s\","
		         "\"host\":\"%s\",\"user\":\"dev\",\"os\":\"linux\",\"arch\":\"x86_64\","
		         "\"home\":\"/home/dev\",\"transport\":\"ssh-tunnel\","
		         "\"sidecar_scheme\":\"plugin://\",\"active_conversation_id\":\"%s\","
		         "\"mcp_tools\":%u}",
		         ehost, ehost, ehost, eactive, g_main_mcp.tool_count);
		send_json(cfd, 200, "OK", info_out);
		return true;
	}

	if (strcmp(raw_path, "/api/projects") == 0) {
		char *proj_out = (char *)malloc(32768u);
		if (!proj_out) {
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		swr_get_projects_json(proj_out, 32768u);
		send_json(cfd, 200, "OK", proj_out);
		free(proj_out);
		return true;
	}

	if (strcmp(raw_path, "/api/pinned") == 0) {
		char *pin_out = (char *)malloc(32768u);
		if (!pin_out) {
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		swr_get_pinned_json(pin_out, 32768u);
		send_json(cfd, 200, "OK", pin_out);
		free(pin_out);
		return true;
	}

	if (strcmp(raw_path, "/api/models") == 0) {
		char *mod_out = (char *)malloc(32768u);
		if (!mod_out) {
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		swr_get_models_json(mod_out, 32768u);
		send_json(cfd, 200, "OK", mod_out);
		free(mod_out);
		return true;
	}

	if (strcmp(raw_path, "/api/conversations") == 0) {
		char proj_s[96] = "";
		char lim_s[16] = "";
		extract_query_param(query_str, "project", proj_s, sizeof(proj_s));
		extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
		int lim = lim_s[0] ? atoi(lim_s) : 60;
		if (proj_s[0] == '\0') {
			char *conv_out = (char *)malloc(131072u);
			if (!conv_out) {
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
				return true;
			}
			swr_get_conversations_json(lim, conv_out, 131072u);
			send_json(cfd, 200, "OK", conv_out);
			free(conv_out);
			return true;
		} else {
			char *proj_out = (char *)malloc(262144u);
			if (!proj_out) {
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
				return true;
			}
			render_conversations_json_filtered(proj_out, 262144u, lim, proj_s);
			send_json(cfd, 200, "OK", proj_out);
			free(proj_out);
			return true;
		}
	}

	if (strcmp(raw_path, "/api/conversations/stream") == 0) {
		worker_set_keep_alive(false);
		char cid[80] = "", lim_s[16] = "", bef_s[32] = "", since_s[32] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
		if (!extract_query_param(query_str, "before_seq", bef_s, sizeof(bef_s))) {
			extract_query_param(query_str, "before", bef_s, sizeof(bef_s));
		}
		extract_query_param(query_str, "since_seq", since_s, sizeof(since_s));
		int lim = lim_s[0] ? atoi(lim_s) : 20;
		long bef = bef_s[0] ? atol(bef_s) : 0L;
		long sseq = since_s[0] ? atol(since_s) : 0L;
		stream_conversation_sse(cfd, NULL, cid, lim, bef, sseq);
		return true;
	}

	if (strcmp(raw_path, "/api/mentions") == 0) {
		char q_raw[128] = "", q_dec[128] = "";
		extract_query_param(query_str, "q", q_raw, sizeof(q_raw));
		url_decode_into(q_raw, q_dec, sizeof(q_dec));
		char *ment_out = (char *)malloc(65536u);
		if (ment_out) {
			render_mentions_json(q_dec, &g_main_mcp, ment_out, 65536u);
			send_json(cfd, 200, "OK", ment_out);
			free(ment_out);
		} else {
			send_json(cfd, 500, "Internal Server Error", "{\"ok\":false}");
		}
		return true;
	}

	if (strcmp(raw_path, "/api/files") == 0) {
		char cid[80] = "", q_raw[256] = "", q_dec[256] = "", lim_s[16] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		if (extract_query_param(query_str, "q", q_raw, sizeof(q_raw))) {
			url_decode_into(q_raw, q_dec, sizeof(q_dec));
		}
		extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
		int lim = lim_s[0] ? atoi(lim_s) : 200;
		char *files_out = (char *)malloc(131072u);
		if (files_out) {
			render_files_json(cid, q_dec, lim, files_out, 131072u);
			send_json(cfd, 200, "OK", files_out);
			free(files_out);
		} else {
			send_json(cfd, 500, "Internal Server Error", "{\"ok\":false}");
		}
		return true;
	}

	if (strcmp(raw_path, "/api/diff") == 0) {
		char cid[80] = "", f_raw[256] = "", f_dec[256] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		extract_query_param(query_str, "file", f_raw, sizeof(f_raw));
		if (f_raw[0] != '\0') {
			url_decode_into(f_raw, f_dec, sizeof(f_dec));
			if (!is_safe_rel_diff_path(f_dec)) {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_diff_path\"}");
				return true;
			}
		}
		char *diff_out = (char *)malloc(131072u);
		if (diff_out) {
			render_diff_json(cid, f_dec, diff_out, 131072u);
			send_json(cfd, 200, "OK", diff_out);
			free(diff_out);
		} else {
			send_json(cfd, 500, "Internal Server Error", "{\"ok\":false}");
		}
		return true;
	}

	if (strncmp(raw_path, "/api/conversations/", 19u) == 0 &&
	    strchr(raw_path + 19u, '/') == NULL && raw_path[19] != '\0') {
		const char *cid = raw_path + 19u;
		if (!is_safe_conv_id(cid)) {
			send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
		} else {
			char *single_out = (char *)malloc(32768u);
			if (single_out && render_single_conversation_json(cid, single_out, 32768u) > 0u) {
				send_json(cfd, 200, "OK", single_out);
			} else {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"conversation_not_found\"}");
			}
			free(single_out);
		}
		return true;
	}

	if (strcmp(raw_path, "/api/thread/snapshot.bin") == 0) {
		char cid[80] = "", lim_s[16] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
		int lim = lim_s[0] ? atoi(lim_s) : 120;
		handle_thread_snapshot_bin(cfd, cid, lim);
		return true;
	}

	if (strcmp(raw_path, "/api/thread/snapshot") == 0) {
		char cid[80] = "", lim_s[16] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
		int lim = lim_s[0] ? atoi(lim_s) : 120;
		handle_thread_snapshot(cfd, cid, lim);
		return true;
	}

	if (strcmp(raw_path, "/api/overview") == 0) {
		char cid[80] = "";
		extract_query_param(query_str, "id", cid, sizeof(cid));
		char *ov_out = (char *)malloc(32768u);
		if (!ov_out) {
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		swr_get_overview_json(cid, ov_out, 32768u);
		send_json(cfd, 200, "OK", ov_out);
		free(ov_out);
		return true;
	}

	if (strncmp(raw_path, "/api/conversations/", 19u) == 0 &&
	    strlen(raw_path) > 28u && strcmp(raw_path + strlen(raw_path) - 9u, "/overview") == 0) {
		size_t cid_len = strlen(raw_path) - 19u - 9u;
		char cid[80] = "";
		if (cid_len > 0u && cid_len < sizeof(cid)) {
			memcpy(cid, raw_path + 19u, cid_len);
			cid[cid_len] = '\0';
		}
		char *ov_out = (char *)malloc(32768u);
		if (!ov_out) {
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		swr_get_overview_json(cid, ov_out, 32768u);
		send_json(cfd, 200, "OK", ov_out);
		free(ov_out);
		return true;
	}

	if (strcmp(raw_path, "/api/usage") == 0) {
		char force_s[16] = "";
		extract_query_param(query_str, "force", force_s, sizeof(force_s));
		bool force_ref = (strcmp(force_s, "1") == 0 || strcmp(force_s, "true") == 0);
		char usage_out[32768];
		render_usage_json(usage_out, sizeof(usage_out), force_ref);
		send_json(cfd, 200, "OK", usage_out);
		return true;
	}

	if (strncmp(raw_path, "/api/stickers/", 14) == 0) {
		worker_set_keep_alive(false);
		const char *sname = raw_path + 14;
		if (!is_valid_sticker_filename(sname)) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_sticker_name\"}");
			return true;
		}
		const char *ctype = "image/gif";
		int fd = open_sticker_fd(sname, &ctype);
		if (fd < 0) {
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"sticker_not_found\"}");
			return true;
		}
		struct stat sst;
		if (fstat(fd, &sst) != 0 || !S_ISREG(sst.st_mode)) {
			close(fd);
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"sticker_not_found\"}");
			return true;
		}
		if (sst.st_size < 0 || (size_t)sst.st_size > 4u * 1024u * 1024u) {
			close(fd);
			send_json(cfd, 413, "Payload Too Large", "{\"ok\":false,\"error\":\"sticker_too_large\"}");
			return true;
		}
		char hdr[512];
		int hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: %s\r\n"
			"Content-Length: %lld\r\n"
			"Access-Control-Allow-Origin: %s\r\n"
			"Access-Control-Allow-Credentials: true\r\n"
			"Access-Control-Allow-Private-Network: true\r\n"
			"Vary: Origin\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Cache-Control: public, max-age=86400\r\n"
			"Connection: close\r\n\r\n",
			ctype, (long long)sst.st_size, g_cors_origin
		);
		if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
			bool ok = send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
			if (ok && !is_head) {
				uint8_t chunk[32768];
				ssize_t r;
				while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
					if (!send_all(cfd, chunk, (size_t)r)) break;
				}
			}
		}
		close(fd);
		return true;
	}

	if (strcmp(raw_path, "/api/attachments") == 0) {
		worker_set_keep_alive(false);
		char p_raw[512] = "", p_dec[512] = "";
		extract_query_param(query_str, "path", p_raw, sizeof(p_raw));
		url_decode_into(p_raw, p_dec, sizeof(p_dec));
		char resolved[PATH_MAX];
		int rrc = resolve_attachment_path(p_dec, resolved, sizeof(resolved));
		if (rrc == 403) {
			send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"path_forbidden\"}");
			return true;
		}
		if (rrc != 200) {
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"attachment_not_found\"}");
			return true;
		}
		int fd = open(resolved, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
		if (fd < 0) {
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"attachment_open_failed\"}");
			return true;
		}
		struct stat ast;
		if (fstat(fd, &ast) != 0 || !S_ISREG(ast.st_mode)) {
			close(fd);
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"attachment_not_regular_file\"}");
			return true;
		}
		if (ast.st_size < 0 || (size_t)ast.st_size > 8u * 1024u * 1024u) {
			close(fd);
			send_json(cfd, 413, "Payload Too Large", "{\"ok\":false,\"error\":\"attachment_too_large\"}");
			return true;
		}
		const char *mime = mime_from_filename(resolved);
		bool is_svg = (strcmp(mime, "image/svg+xml") == 0);
		char hdr[768];
		int hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: %s\r\n"
			"Content-Length: %lld\r\n"
			"%s"
			"Access-Control-Allow-Origin: %s\r\n"
			"Access-Control-Allow-Credentials: true\r\n"
			"Access-Control-Allow-Private-Network: true\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0\r\n"
			"Pragma: no-cache\r\n"
			"Expires: 0\r\n"
			"Vary: Origin, Cookie, Authorization\r\n"
			"Surrogate-Control: no-store\r\n"
			"CDN-Cache-Control: no-store\r\n"
			"Connection: close\r\n\r\n",
			mime, (long long)ast.st_size,
			is_svg ? "Content-Disposition: attachment\r\nContent-Security-Policy: sandbox\r\n" : "",
			g_cors_origin
		);
		if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
			(void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
			uint8_t chunk[32768];
			ssize_t r;
			while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
				if (!send_all(cfd, chunk, (size_t)r)) break;
			}
		}
		close(fd);
		return true;
	}

	return false;
}

/* =========================================================================
 * Wave 214: Real Antigravity 2.43.1 HTTP + WebSocket loopback proxy,
 *           bootstrap token minter (/api/ag/mint), and mod allowlist server.
 * ========================================================================= */

static pthread_mutex_t g_ag_ls_mu = PTHREAD_MUTEX_INITIALIZER;
static uint64_t g_ag_ls_cached_ms = 0u;
static uint16_t g_ag_ls_port = 0u;
static char g_ag_ls_csrf[160] = "";

static bool discover_live_ag_ls(uint16_t *out_port, char *out_csrf, size_t csrf_cap) {
	if (!out_port || !out_csrf || csrf_cap == 0u) return false;
	uint64_t now_ms = now_epoch_ms();
	pthread_mutex_lock(&g_ag_ls_mu);
	if (g_ag_ls_port != 0u && g_ag_ls_csrf[0] != '\0' && (now_ms - g_ag_ls_cached_ms) < 5000ULL) {
		*out_port = g_ag_ls_port;
		snprintf(out_csrf, csrf_cap, "%s", g_ag_ls_csrf);
		pthread_mutex_unlock(&g_ag_ls_mu);
		return true;
	}
	const char *home = getenv("HOME");
	if (!home || home[0] == '\0') home = "/home/dev";
	char ddir[256];
	snprintf(ddir, sizeof(ddir), "%.200s/.gemini/antigravity/daemon", home);
	DIR *dp = opendir(ddir);
	if (!dp) {
		pthread_mutex_unlock(&g_ag_ls_mu);
		return false;
	}
	time_t best_mt = 0;
	uint16_t best_port = 0u;
	char best_csrf[160] = "";
	struct dirent *de;
	while ((de = readdir(dp)) != NULL) {
		const char *nm = de->d_name;
		size_t nl = strlen(nm);
		if (nl < 9u || strncmp(nm, "ls_", 3u) != 0 || strcmp(nm + nl - 5u, ".json") != 0) continue;
		char fp[512];
		snprintf(fp, sizeof(fp), "%.255s/%.240s", ddir, nm);
		struct stat st;
		if (stat(fp, &st) != 0 || !S_ISREG(st.st_mode)) continue;
		if (best_port != 0u && st.st_mtime < best_mt) continue;
		FILE *f = fopen(fp, "rb");
		if (!f) continue;
		char buf[2048];
		size_t rn = fread(buf, 1u, sizeof(buf) - 1u, f);
		fclose(f);
		buf[rn] = '\0';
		int hp = 0;
		int entry_pid = 0;
		char tk[160] = "";
		(void)extract_json_int(buf, "pid", &entry_pid);
		if (extract_json_int(buf, "httpPort", &hp) && hp > 0 && hp <= 65535 &&
		    extract_json_str(buf, "csrfToken", tk, sizeof(tk)) && tk[0] != '\0') {
			/* Never discover or proxy back to ourselves (causes recursive worker exhaustion). */
			if (entry_pid == (int)getpid() || (g_listen_port != 0u && (uint16_t)hp == g_listen_port)) {
				continue;
			}
			best_mt = st.st_mtime;
			best_port = (uint16_t)hp;
			snprintf(best_csrf, sizeof(best_csrf), "%s", tk);
		}
	}
	closedir(dp);
	if (best_port == 0u || best_csrf[0] == '\0') {
		pthread_mutex_unlock(&g_ag_ls_mu);
		return false;
	}
	g_ag_ls_port = best_port;
	snprintf(g_ag_ls_csrf, sizeof(g_ag_ls_csrf), "%s", best_csrf);
	g_ag_ls_cached_ms = now_ms;
	*out_port = best_port;
	snprintf(out_csrf, csrf_cap, "%s", best_csrf);
	pthread_mutex_unlock(&g_ag_ls_mu);
	return true;
}

static int ag_connect_loopback(uint16_t port) {
	int ufd = socket(AF_INET, SOCK_STREAM, 0);
	if (ufd < 0) return -1;
	struct timeval tv;
	tv.tv_sec = 10;
	tv.tv_usec = 0;
	setsockopt(ufd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
	setsockopt(ufd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
	struct sockaddr_in addr;
	memset(&addr, 0, sizeof(addr));
	addr.sin_family = AF_INET;
	addr.sin_port = htons(port);
	addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	if (connect(ufd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
		close(ufd);
		return -1;
	}
	int one = 1;
	(void)setsockopt(ufd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));
	return ufd;
}

typedef struct {
	int cfd;
	int ufd;
	bool rewrite_ws_csrf;
	char upstream_csrf[160];
} ag_ws_pair_t;

static void ag_tune_socket_keepalive(int fd) {
	if (fd < 0) return;
	int one = 1;
	(void)setsockopt(fd, SOL_SOCKET, SO_KEEPALIVE, &one, sizeof(one));
	(void)setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));
}

static bool recv_exact_all(int fd, uint8_t *buf, size_t len) {
	size_t got = 0u;
	while (got < len) {
		ssize_t r = recv(fd, buf + got, len - got, 0);
		if (r < 0) {
			if (errno == EINTR) continue;
			return false;
		}
		if (r == 0) return false;
		got += (size_t)r;
	}
	return true;
}

static bool csg_rewrite_ws_json_csrf(
	const char *in,
	size_t in_len,
	const char *new_csrf,
	char **out_buf,
	size_t *out_len
) {
	if (!in || !new_csrf || new_csrf[0] == '\0' || !out_buf || !out_len) return false;
	*out_buf = NULL;
	*out_len = 0u;

	static const char *const k_keys[2] = {
		"\"x-codeium-csrf-token\"",
		"\"x-antigravity-csrf-token\""
	};
	static const size_t k_key_lens[2] = { 22u, 26u };

	char esc_csrf[512];
	json_escape_into(new_csrf, esc_csrf, sizeof(esc_csrf));
	size_t esc_len = strlen(esc_csrf);

	size_t val_start = 0u;
	size_t val_end = 0u;
	bool found = false;

	for (size_t i = 0u; i < in_len && !found; i++) {
		if (in[i] != '"') continue;
		for (size_t k = 0u; k < 2u; k++) {
			size_t kl = k_key_lens[k];
			if (i + kl > in_len) continue;
			if (strncasecmp(in + i, k_keys[k], kl) != 0) continue;
			size_t p = i + kl;
			while (p < in_len && (in[p] == ' ' || in[p] == '\t' || in[p] == '\r' || in[p] == '\n')) p++;
			if (p >= in_len || in[p] != ':') continue;
			p++;
			while (p < in_len && (in[p] == ' ' || in[p] == '\t' || in[p] == '\r' || in[p] == '\n')) p++;
			if (p < in_len && in[p] == '[') {
				p++;
				while (p < in_len && (in[p] == ' ' || in[p] == '\t' || in[p] == '\r' || in[p] == '\n')) p++;
			}
			if (p >= in_len || in[p] != '"') continue;
			p++;
			size_t vs = p;
			while (p < in_len && in[p] != '"') {
				if (in[p] == '\\' && p + 1u < in_len) p += 2u;
				else p++;
			}
			if (p >= in_len || in[p] != '"') continue;
			val_start = vs;
			val_end = p;
			found = true;
			break;
		}
	}

	if (!found) return false;
	size_t old_len = val_end - val_start;
	if (old_len == esc_len && memcmp(in + val_start, esc_csrf, esc_len) == 0) {
		return false;
	}
	if (in_len - old_len > (size_t)(32u * 1024u * 1024u) - esc_len) return false;
	size_t new_len = in_len - old_len + esc_len;
	char *buf = (char *)malloc(new_len + 1u);
	if (!buf) return false;
	memcpy(buf, in, val_start);
	memcpy(buf + val_start, esc_csrf, esc_len);
	memcpy(buf + val_start + esc_len, in + val_end, in_len - val_end);
	buf[new_len] = '\0';
	*out_buf = buf;
	*out_len = new_len;
	return true;
}

static bool ag_ws_send_frame_hdr(int ufd, uint8_t b0, bool masked, const uint8_t mask[4], uint64_t plen) {
	uint8_t hdr[14];
	size_t hlen = 0u;
	hdr[hlen++] = b0;
	uint8_t mbit = masked ? 0x80u : 0x00u;
	if (plen < 126u) {
		hdr[hlen++] = (uint8_t)(mbit | (uint8_t)plen);
	} else if (plen <= 65535u) {
		hdr[hlen++] = (uint8_t)(mbit | 126u);
		hdr[hlen++] = (uint8_t)((plen >> 8) & 0xFFu);
		hdr[hlen++] = (uint8_t)(plen & 0xFFu);
	} else {
		hdr[hlen++] = (uint8_t)(mbit | 127u);
		for (int s = 56; s >= 0; s -= 8) {
			hdr[hlen++] = (uint8_t)((plen >> s) & 0xFFu);
		}
	}
	if (masked) {
		memcpy(hdr + hlen, mask, 4u);
		hlen += 4u;
	}
	return send_all(ufd, hdr, hlen);
}

static bool ag_ws_relay_client_frame(int cfd, int ufd, const char *upstream_csrf) {
	uint8_t fhdr[2];
	if (!recv_exact_all(cfd, fhdr, 2u)) return false;
	uint8_t b0 = fhdr[0];
	bool fin = (b0 & 0x80u) != 0u;
	uint8_t rsv = (uint8_t)(b0 & 0x70u);
	uint8_t opcode = (uint8_t)(b0 & 0x0Fu);
	bool masked = (fhdr[1] & 0x80u) != 0u;
	uint64_t plen = (uint64_t)(fhdr[1] & 0x7Fu);

	if (plen == 126u) {
		uint8_t ext[2];
		if (!recv_exact_all(cfd, ext, 2u)) return false;
		plen = ((uint64_t)ext[0] << 8) | (uint64_t)ext[1];
	} else if (plen == 127u) {
		uint8_t ext[8];
		if (!recv_exact_all(cfd, ext, 8u)) return false;
		plen = 0u;
		for (size_t i = 0u; i < 8u; i++) plen = (plen << 8) | (uint64_t)ext[i];
		/* RFC 6455 requires the most significant bit of a 64-bit length to be zero. */
		if ((plen & (1ULL << 63)) != 0u) return false;
	}
	uint8_t mask[4] = {0, 0, 0, 0};
	if (masked && !recv_exact_all(cfd, mask, 4u)) return false;

	const uint64_t k_max_rewrite = 16ULL * 1024ULL * 1024ULL;
	if (!(fin && rsv == 0u && opcode == 0x1u && plen <= k_max_rewrite && upstream_csrf && upstream_csrf[0] != '\0')) {
		if (!ag_ws_send_frame_hdr(ufd, b0, masked, mask, plen)) return false;
		uint8_t chunk[32768];
		uint64_t rem = plen;
		while (rem > 0u) {
			size_t want = rem < sizeof(chunk) ? (size_t)rem : sizeof(chunk);
			if (!recv_exact_all(cfd, chunk, want)) return false;
			if (!send_all(ufd, chunk, want)) return false;
			rem -= want;
		}
		return true;
	}

	uint8_t *payload = (uint8_t *)malloc((size_t)plen + 1u);
	if (!payload) return false;
	if (plen > 0u && !recv_exact_all(cfd, payload, (size_t)plen)) {
		free(payload);
		return false;
	}
	payload[plen] = '\0';

	if (masked) {
#ifdef CSG_HAVE_ASM
		uint32_t mask_le = (uint32_t)mask[0] |
		                   ((uint32_t)mask[1] << 8) |
		                   ((uint32_t)mask[2] << 16) |
		                   ((uint32_t)mask[3] << 24);
		csg_asm_ws_unmask(payload, (size_t)plen, mask_le);
#else
		for (size_t i = 0u; i < (size_t)plen; i++) {
			payload[i] ^= mask[i & 3u];
		}
#endif
	}

	char *rewritten = NULL;
	size_t rewritten_len = 0u;
	if (csg_rewrite_ws_json_csrf((const char *)payload, (size_t)plen, upstream_csrf, &rewritten, &rewritten_len)) {
		if (masked) {
#ifdef CSG_HAVE_ASM
			uint32_t mask_le = (uint32_t)mask[0] |
			                   ((uint32_t)mask[1] << 8) |
			                   ((uint32_t)mask[2] << 16) |
			                   ((uint32_t)mask[3] << 24);
			csg_asm_ws_unmask((uint8_t *)rewritten, rewritten_len, mask_le);
#else
			for (size_t i = 0u; i < rewritten_len; i++) {
				rewritten[i] ^= (char)mask[i & 3u];
			}
#endif
		}
		bool ok = ag_ws_send_frame_hdr(ufd, b0, masked, mask, (uint64_t)rewritten_len) &&
		          (rewritten_len == 0u || send_all(ufd, (const uint8_t *)rewritten, rewritten_len));
		free(rewritten);
		free(payload);
		return ok;
	}

	if (masked) {
#ifdef CSG_HAVE_ASM
		uint32_t mask_le = (uint32_t)mask[0] |
		                   ((uint32_t)mask[1] << 8) |
		                   ((uint32_t)mask[2] << 16) |
		                   ((uint32_t)mask[3] << 24);
		csg_asm_ws_unmask(payload, (size_t)plen, mask_le);
#else
		for (size_t i = 0u; i < (size_t)plen; i++) {
			payload[i] ^= mask[i & 3u];
		}
#endif
	}
	bool ok = ag_ws_send_frame_hdr(ufd, b0, masked, mask, plen) &&
	          (plen == 0u || send_all(ufd, payload, (size_t)plen));
	free(payload);
	return ok;
}

static void *ag_ws_splice_c2u_thread(void *arg) {
	const ag_ws_pair_t *ctx = (const ag_ws_pair_t *)arg;
	int cfd = ctx->cfd;
	int ufd = ctx->ufd;
	bool rewrite_ws_csrf = ctx->rewrite_ws_csrf;
	const char *upstream_csrf = ctx->upstream_csrf;
	uint8_t buf[32768];

	for (;;) {
		if (rewrite_ws_csrf) {
			if (!ag_ws_relay_client_frame(cfd, ufd, upstream_csrf)) {
				shutdown(ufd, SHUT_WR);
				break;
			}
		} else {
			ssize_t r = recv(cfd, buf, sizeof(buf), 0);
			if (r < 0 && errno == EINTR) continue;
			if (r <= 0 || !send_all(ufd, buf, (size_t)r)) {
				shutdown(ufd, SHUT_WR);
				break;
			}
		}
	}
	return NULL;
}

#define AG_WS_MAX_CONCURRENT_SESSIONS 64
static _Atomic int g_ag_ws_active_sessions = 0;

static bool ag_ws_try_acquire_session(void) {
	int cur = atomic_load_explicit(&g_ag_ws_active_sessions, memory_order_relaxed);
	while (cur < AG_WS_MAX_CONCURRENT_SESSIONS) {
		if (atomic_compare_exchange_weak_explicit(
			    &g_ag_ws_active_sessions, &cur, cur + 1,
			    memory_order_acq_rel, memory_order_relaxed)) {
			return true;
		}
	}
	return false;
}

static void ag_ws_release_session(void) {
	int prev = atomic_fetch_sub_explicit(&g_ag_ws_active_sessions, 1, memory_order_acq_rel);
	if (prev <= 0) {
		atomic_store_explicit(&g_ag_ws_active_sessions, 0, memory_order_relaxed);
	}
}

static bool ag_ws_read_and_validate_101(int ufd, int cfd) {
	uint8_t hdr_buf[8192];
	size_t used = 0u;
	size_t hdr_end_off = 0u;
	while (used < sizeof(hdr_buf)) {
		ssize_t r = recv(ufd, hdr_buf + used, sizeof(hdr_buf) - used, 0);
		if (r < 0 && errno == EINTR) continue;
		if (r <= 0) break;
		used += (size_t)r;
		for (size_t i = 0u; i + 3u < used; i++) {
			if (hdr_buf[i] == '\r' && hdr_buf[i + 1u] == '\n' &&
			    hdr_buf[i + 2u] == '\r' && hdr_buf[i + 3u] == '\n') {
				hdr_end_off = i + 4u;
				break;
			}
		}
		if (hdr_end_off > 0u) break;
	}
	if (used == 0u) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_ws_empty_response\"}");
		return false;
	}
	bool is_101 = (used >= 12u &&
	               (memcmp(hdr_buf, "HTTP/1.1 101", 12u) == 0 ||
	                memcmp(hdr_buf, "HTTP/1.0 101", 12u) == 0) &&
	               (used == 12u || hdr_buf[12] == ' ' || hdr_buf[12] == '\r' || hdr_buf[12] == '\n'));
	if (!is_101 || hdr_end_off == 0u) {
		(void)send_all(cfd, hdr_buf, used);
		return false;
	}
	return send_all(cfd, hdr_buf, used);
}

static void *ag_ws_splice_thread(void *arg) {
	ag_ws_pair_t *pair = (ag_ws_pair_t *)arg;
	ag_ws_pair_t ctx = *pair;
	int cfd = ctx.cfd;
	int ufd = ctx.ufd;
	bool rewrite_ws_csrf = ctx.rewrite_ws_csrf;
	char upstream_csrf[160];
	snprintf(upstream_csrf, sizeof(upstream_csrf), "%s", ctx.upstream_csrf);
	snprintf(ctx.upstream_csrf, sizeof(ctx.upstream_csrf), "%s", upstream_csrf);
	free(pair);

	struct timeval zero_tv;
	zero_tv.tv_sec = 0;
	zero_tv.tv_usec = 0;
	setsockopt(cfd, SOL_SOCKET, SO_RCVTIMEO, &zero_tv, sizeof(zero_tv));
	setsockopt(cfd, SOL_SOCKET, SO_SNDTIMEO, &zero_tv, sizeof(zero_tv));
	setsockopt(ufd, SOL_SOCKET, SO_RCVTIMEO, &zero_tv, sizeof(zero_tv));
	setsockopt(ufd, SOL_SOCKET, SO_SNDTIMEO, &zero_tv, sizeof(zero_tv));
	ag_tune_socket_keepalive(cfd);
	ag_tune_socket_keepalive(ufd);

	uint8_t buf[32768];
	pthread_t c2u_tid;
	/* Run cfd->ufd on its own thread so a partial client frame cannot block ufd->cfd pongs. */
	if (pthread_create(&c2u_tid, NULL, ag_ws_splice_c2u_thread, &ctx) == 0) {
		for (;;) {
			ssize_t r = recv(ufd, buf, sizeof(buf), 0);
			if (r < 0 && errno == EINTR) continue;
			if (r <= 0 || !send_all(cfd, buf, (size_t)r)) break;
		}
		shutdown(cfd, SHUT_RDWR);
		shutdown(ufd, SHUT_RDWR);
		(void)pthread_join(c2u_tid, NULL);
		close(ufd);
		close(cfd);
		ag_ws_release_session();
		return NULL;
	}

	struct pollfd fds[2];
	fds[0].fd = cfd;
	fds[0].events = POLLIN;
	fds[1].fd = ufd;
	fds[1].events = POLLIN;

	for (;;) {
		int pr = poll(fds, 2, -1);
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (pr == 0) continue;
		if (fds[0].fd >= 0 && (fds[0].revents & (POLLIN | POLLHUP | POLLERR))) {
			if (rewrite_ws_csrf) {
				if (!ag_ws_relay_client_frame(cfd, ufd, upstream_csrf)) {
					shutdown(ufd, SHUT_WR);
					fds[0].fd = -1;
				}
			} else {
				ssize_t r = recv(cfd, buf, sizeof(buf), 0);
				if (r <= 0) {
					shutdown(ufd, SHUT_WR);
					fds[0].fd = -1;
				} else if (!send_all(ufd, buf, (size_t)r)) {
					break;
				}
			}
		}
		if (fds[1].fd >= 0 && (fds[1].revents & (POLLIN | POLLHUP | POLLERR))) {
			ssize_t r = recv(ufd, buf, sizeof(buf), 0);
			if (r <= 0 || !send_all(cfd, buf, (size_t)r)) break;
		}
	}
	close(ufd);
	close(cfd);
	ag_ws_release_session();
	return NULL;
}

static bool try_handle_ag_mint(int cfd, const char *method, const char *raw_path) {
	if (strcmp(method, "POST") != 0 || strcmp(raw_path, "/api/ag/mint") != 0) return false;
	if (g_ls_write_discovery && g_ls_bootstrap_token[0] != '\0') {
		char etok[512];
		json_escape_into(g_ls_bootstrap_token, etok, sizeof(etok));
		char out[640];
		snprintf(out, sizeof(out), "{\"ok\":true,\"token\":\"%s\"}", etok);
		send_json(cfd, 200, "OK", out);
		return true;
	}
	uint16_t ls_port = 0u;
	char csrf[160] = "";
	if (!discover_live_ag_ls(&ls_port, csrf, sizeof(csrf))) {
		send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"ag_ls_unavailable\"}");
		return true;
	}
	int ufd = ag_connect_loopback(ls_port);
	if (ufd < 0) {
		/* Cached LS port may be stale after restart; invalidate and retry once. */
		pthread_mutex_lock(&g_ag_ls_mu);
		g_ag_ls_cached_ms = 0u;
		pthread_mutex_unlock(&g_ag_ls_mu);
		if (discover_live_ag_ls(&ls_port, csrf, sizeof(csrf))) {
			ufd = ag_connect_loopback(ls_port);
		}
		if (ufd < 0) {
			send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_connect_failed\"}");
			return true;
		}
	}
	char req[512];
	int rlen = snprintf(
		req, sizeof(req),
		"POST /auth/mint HTTP/1.1\r\n"
		"Host: 127.0.0.1:%u\r\n"
		"Content-Type: application/json\r\n"
		"x-codeium-csrf-token: %s\r\n"
		"Content-Length: 2\r\n"
		"Connection: close\r\n\r\n{}",
		(unsigned)ls_port, csrf);
	if (rlen <= 0 || !send_all(ufd, (const uint8_t *)req, (size_t)rlen)) {
		close(ufd);
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_send_failed\"}");
		return true;
	}
	char resp[8192];
	size_t total = 0u;
	while (total < sizeof(resp) - 1u) {
		ssize_t r = recv(ufd, resp + total, sizeof(resp) - 1u - total, 0);
		if (r <= 0) break;
		total += (size_t)r;
	}
	close(ufd);
	resp[total] = '\0';
	const char *rbody = strstr(resp, "\r\n\r\n");
	if (!rbody) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_bad_response\"}");
		return true;
	}
	rbody += 4;
	char tok[512] = "";
	if (!extract_json_str(rbody, "token", tok, sizeof(tok)) &&
	    !extract_json_str(rbody, "bootstrapToken", tok, sizeof(tok)) &&
	    !extract_json_str(rbody, "bootstrap_token", tok, sizeof(tok))) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_mint_missing_token\"}");
		return true;
	}
	char etok[1024];
	json_escape_into(tok, etok, sizeof(etok));
	char out[1200];
	snprintf(out, sizeof(out), "{\"ok\":true,\"token\":\"%s\"}", etok);
	send_json(cfd, 200, "OK", out);
	return true;
}

static bool try_serve_ag_mod(
	int cfd,
	const char *method,
	const char *raw_path,
	bool has_version_query,
	const char *if_none_match
) {
	if (strcmp(method, "GET") != 0 && strcmp(method, "HEAD") != 0) return false;
	if (strncmp(raw_path, "/ag-mods/", 9u) != 0) return false;
	const char *name = raw_path + 9u;
	if (name[0] == '\0' || strchr(name, '/') != NULL || strstr(name, "..") != NULL) {
		send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_mod_name\"}");
		return true;
	}
	if (strcmp(name, "rev") == 0) {
		csg_ag_mod_revs_t revs;
		csg_compute_ag_mod_revs(&revs);
		char body[512];
		int blen = snprintf(
			body, sizeof(body),
			"{\"rev\":\"%s\",\"assetRev\":\"%s\",\"assets\":{"
			"\"domBus.js\":\"%s\","
			"\"themePresets.js\":\"%s\","
			"\"tabStrip.js\":\"%s\","
			"\"backgrounds.js\":\"%s\","
			"\"live.js\":\"%s\","
			"\"live.css\":\"%s\""
			"}}",
			revs.combined, revs.combined,
			revs.dom_bus, revs.theme_presets, revs.tab_strip,
			revs.backgrounds, revs.live_js, revs.live_css
		);
		if (blen < 0) blen = 0;
		if ((size_t)blen >= sizeof(body)) blen = (int)(sizeof(body) - 1u);
		char hdr[512];
		int hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: application/json; charset=utf-8\r\n"
			"Content-Length: %d\r\n"
			"Cache-Control: no-store\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Connection: close\r\n\r\n",
			blen
		);
		if (hlen > 0) (void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
		if (strcmp(method, "GET") == 0 && blen > 0) {
			(void)send_all(cfd, (const uint8_t *)body, (size_t)blen);
		}
		return true;
	}
	const char *ctype = NULL;
	if (strcmp(name, "live.css") == 0) ctype = "text/css; charset=utf-8";
	else if (strcmp(name, "live.js") == 0 ||
	         strcmp(name, "domBus.js") == 0 ||
	         strcmp(name, "themePresets.js") == 0 ||
	         strcmp(name, "backgrounds.js") == 0 ||
	         strcmp(name, "tabStrip.js") == 0) ctype = "application/javascript; charset=utf-8";
	else if (strcmp(name, "avatar.png") == 0 || strcmp(name, "icon-2.0.png") == 0) ctype = "image/png";
	else {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"mod_not_found\"}");
		return true;
	}
	const char *pdir = csg_resolve_patch_dir();
	if (!pdir) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"patch_dir_missing\"}");
		return true;
	}
	char fp[1152];
	int pn = snprintf(fp, sizeof(fp), "%s/%.64s", pdir, name);
	if (pn <= 0 || (size_t)pn >= sizeof(fp)) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"mod_invalid\"}");
		return true;
	}
	int fd = open(fp, O_RDONLY);
	if (fd < 0) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"mod_missing\"}");
		return true;
	}
	struct stat st;
	if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode)) {
		close(fd);
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"mod_invalid\"}");
		return true;
	}
	char hdr[640];
	int hlen = 0;
	if (has_version_query) {
		hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: %s\r\n"
			"Content-Length: %lld\r\n"
			"Cache-Control: public, max-age=31536000, immutable\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Connection: close\r\n\r\n",
			ctype, (long long)st.st_size);
	} else {
		char ver[32];
		(void)csg_compute_file_ver(fp, ver, sizeof(ver));
		if (csg_etag_matches(if_none_match, ver)) {
			hlen = snprintf(
				hdr, sizeof(hdr),
				"HTTP/1.1 304 Not Modified\r\n"
				"Cache-Control: no-cache, must-revalidate\r\n"
				"ETag: W/\"%s\"\r\n"
				"Connection: close\r\n\r\n",
				ver);
			if (hlen > 0) (void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
			close(fd);
			return true;
		}
		hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: %s\r\n"
			"Content-Length: %lld\r\n"
			"Cache-Control: no-cache, must-revalidate\r\n"
			"ETag: W/\"%s\"\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Connection: close\r\n\r\n",
			ctype, (long long)st.st_size, ver);
	}
	if (hlen > 0) (void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
	if (strcmp(method, "GET") == 0) {
		uint8_t chunk[32768];
		ssize_t r;
		while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
			if (!send_all(cfd, chunk, (size_t)r)) break;
		}
	}
	close(fd);
	return true;
}

static bool is_valid_dm_wasm_name(const char *name) {
	if (!name) return false;
	size_t nlen = strlen(name);
	/* "dm_" (3) + at least 1 char of [a-z0-9_] + "_simd.wasm" (10) */
	if (nlen < 14u || nlen > 64u) return false;
	if (strncmp(name, "dm_", 3u) != 0) return false;
	if (strcmp(name + (nlen - 10u), "_simd.wasm") != 0) return false;
	size_t mid_len = nlen - 13u;
	for (size_t i = 0u; i < mid_len; ++i) {
		unsigned char c = (unsigned char)name[3u + i];
		if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_')) {
			return false;
		}
	}
	return true;
}

static bool try_serve_wasm_module(
	int cfd,
	const char *method,
	const char *raw_path,
	bool has_version_query,
	const char *if_none_match
) {
	if (!raw_path || strncmp(raw_path, "/wasm/", 6u) != 0) return false;
	const char *name = raw_path + 6u;
	if (!is_valid_dm_wasm_name(name)) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"wasm_not_found\"}");
		return true;
	}
	static const char *const k_wasm_roots[] = {
		"/home/dev/src/CantSeeGravity/dist/web/wasm",
		"dist/web/wasm",
		NULL
	};
	char fp[PATH_MAX];
	int fd = -1;
	struct stat st;
	for (size_t i = 0u; k_wasm_roots[i] != NULL; ++i) {
		int pn = snprintf(fp, sizeof(fp), "%s/%s", k_wasm_roots[i], name);
		if (pn <= 0 || (size_t)pn >= sizeof(fp)) continue;
		int cand = open(fp, O_RDONLY);
		if (cand < 0) continue;
		if (fstat(cand, &st) == 0 && S_ISREG(st.st_mode)) {
			fd = cand;
			break;
		}
		close(cand);
	}
	if (fd < 0) {
		char exe_path[PATH_MAX];
		ssize_t el = readlink("/proc/self/exe", exe_path, sizeof(exe_path) - 1u);
		if (el > 0) {
			exe_path[el] = '\0';
			char *slash = strrchr(exe_path, '/');
			if (slash) {
				*slash = '\0';
				int pn = snprintf(fp, sizeof(fp), "%s/../dist/web/wasm/%s", exe_path, name);
				if (pn > 0 && (size_t)pn < sizeof(fp)) {
					int cand = open(fp, O_RDONLY);
					if (cand >= 0) {
						if (fstat(cand, &st) == 0 && S_ISREG(st.st_mode)) {
							fd = cand;
						} else {
							close(cand);
						}
					}
				}
			}
		}
	}
	if (fd < 0) {
		send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"wasm_missing\"}");
		return true;
	}
	char hdr[640];
	int hlen = 0;
	if (has_version_query) {
		hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: application/wasm\r\n"
			"Content-Length: %lld\r\n"
			"Cache-Control: public, max-age=31536000, immutable\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Connection: close\r\n\r\n",
			(long long)st.st_size);
	} else {
		char ver[32];
		(void)csg_compute_file_crc32c(fp, ver, sizeof(ver));
		if (csg_etag_matches(if_none_match, ver)) {
			hlen = snprintf(
				hdr, sizeof(hdr),
				"HTTP/1.1 304 Not Modified\r\n"
				"Cache-Control: no-cache, must-revalidate\r\n"
				"ETag: W/\"%s\"\r\n"
				"Connection: close\r\n\r\n",
				ver);
			if (hlen > 0) (void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
			close(fd);
			return true;
		}
		hlen = snprintf(
			hdr, sizeof(hdr),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: application/wasm\r\n"
			"Content-Length: %lld\r\n"
			"Cache-Control: no-cache, must-revalidate\r\n"
			"ETag: W/\"%s\"\r\n"
			"X-Content-Type-Options: nosniff\r\n"
			"Connection: close\r\n\r\n",
			(long long)st.st_size, ver);
	}
	if (hlen > 0) (void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
	if (strcmp(method, "GET") == 0) {
		uint8_t chunk[32768];
		ssize_t r;
		while ((r = read(fd, chunk, sizeof(chunk))) > 0) {
			if (!send_all(cfd, chunk, (size_t)r)) break;
		}
	}
	close(fd);
	return true;
}

static const uint8_t *csg_grep_find_mem(const uint8_t *hay, size_t hlen,
                                        const uint8_t *needle, size_t nlen,
                                        bool case_sensitive) {
	if (!hay || !needle || nlen == 0u || hlen < nlen) return NULL;
	if (!case_sensitive) {
#ifdef CSG_HAVE_ASM
		return csg_asm_strcasestr_ascii(hay, hlen, needle, nlen);
#else
		for (size_t i = 0u; i + nlen <= hlen; i++) {
			size_t j = 0u;
			while (j < nlen &&
			       tolower((unsigned char)hay[i + j]) == tolower((unsigned char)needle[j])) {
				j++;
			}
			if (j == nlen) return hay + i;
		}
		return NULL;
#endif
	}
#ifdef CSG_HAVE_ASM
	return csg_asm_memmem_avx2(hay, hlen, needle, nlen);
#else
	for (size_t i = 0u; i + nlen <= hlen; i++) {
		if (hay[i] == needle[0] && memcmp(hay + i, needle, nlen) == 0) {
			return hay + i;
		}
	}
	return NULL;
#endif
}

static size_t csg_grep_count_byte(const uint8_t *buf, size_t len, uint8_t byte) {
	if (!buf || len == 0u) return 0u;
#ifdef CSG_HAVE_ASM
	return csg_asm_count_byte(buf, len, byte);
#else
	size_t n = 0u;
	for (size_t i = 0u; i < len; i++) {
		if (buf[i] == byte) n++;
	}
	return n;
#endif
}

typedef struct csg_grep_ctx {
	const uint8_t *needle;
	size_t nlen;
	bool case_sensitive;
	int max_matches;
	int match_count;
	int scanned_files;
	bool truncated;
	char *out;
	size_t cap;
	size_t pos;
} csg_grep_ctx_t;

static bool csg_grep_should_skip_dir(const char *name) {
	if (!name || name[0] == '\0') return true;
	if (strcmp(name, ".") == 0 || strcmp(name, "..") == 0) return true;
	if (strcmp(name, ".git") == 0) return true;
	if (strcmp(name, "node_modules") == 0) return true;
	if (strcmp(name, "build") == 0) return true;
	if (strcmp(name, "target") == 0) return true;
	return false;
}

static bool csg_grep_is_allowed_root(const char *resolved) {
	if (!resolved || resolved[0] != '/') return false;
	if (strncmp(resolved, "/home/dev/", 10u) == 0 || strcmp(resolved, "/home/dev") == 0) {
		return true;
	}
	char active_ws[1024] = "";
	const char *env_ws = getenv("CSG_WORKSPACE_ROOT");
	if (env_ws && env_ws[0] == '/' && strstr(env_ws, "..") == NULL) {
		char ws_real[PATH_MAX];
		if (realpath(env_ws, ws_real) != NULL) {
			size_t wlen = strlen(ws_real);
			if (wlen > 0u && strncmp(resolved, ws_real, wlen) == 0 &&
			    (resolved[wlen] == '\0' || resolved[wlen] == '/')) {
				return true;
			}
		}
	}
	if (getcwd(active_ws, sizeof(active_ws)) != NULL && active_ws[0] == '/') {
		size_t wlen = strlen(active_ws);
		if (wlen > 1u && strncmp(resolved, active_ws, wlen) == 0 &&
		    (resolved[wlen] == '\0' || resolved[wlen] == '/')) {
			return true;
		}
	}
	return false;
}

static void csg_grep_scan_file(csg_grep_ctx_t *ctx, const char *path) {
	if (!ctx || ctx->truncated || ctx->match_count >= ctx->max_matches) return;
	struct stat st;
	if (lstat(path, &st) != 0 || !S_ISREG(st.st_mode)) return;
	if (st.st_size <= 0 || (uint64_t)st.st_size > (2u * 1024u * 1024u)) return;

	int fd = open(path, O_RDONLY);
	if (fd < 0) return;

	size_t fsz = (size_t)st.st_size;
	uint8_t *buf = (uint8_t *)malloc(fsz + 1u);
	if (!buf) {
		close(fd);
		return;
	}

	size_t got = 0u;
	while (got < fsz) {
		ssize_t r = read(fd, buf + got, fsz - got);
		if (r <= 0) break;
		got += (size_t)r;
	}
	close(fd);
	if (got == 0u) {
		free(buf);
		return;
	}
	buf[got] = '\0';

	/* Skip binary files containing a NUL byte in the first 512 bytes. */
	size_t probe = got < 512u ? got : 512u;
	if (memchr(buf, '\0', probe) != NULL) {
		free(buf);
		return;
	}

	ctx->scanned_files++;

	size_t off = 0u;
	while (off + ctx->nlen <= got) {
		const uint8_t *hit = csg_grep_find_mem(buf + off, got - off,
		                                       ctx->needle, ctx->nlen,
		                                       ctx->case_sensitive);
		if (!hit) break;
		size_t match_off = (size_t)(hit - buf);
		size_t line_no = csg_grep_count_byte(buf, match_off, (uint8_t)'\n') + 1u;

		/* Find start and end of the matched line for col and preview. */
		size_t line_start = match_off;
		while (line_start > 0u && buf[line_start - 1u] != '\n') line_start--;
		size_t line_end = match_off + ctx->nlen;
		while (line_end < got && buf[line_end] != '\n' && buf[line_end] != '\r') line_end++;
		size_t col_no = (match_off - line_start) + 1u;

		char raw_preview[240];
		size_t plen = line_end - line_start;
		if (plen >= sizeof(raw_preview)) plen = sizeof(raw_preview) - 1u;
		memcpy(raw_preview, buf + line_start, plen);
		raw_preview[plen] = '\0';

		char esc_file[1024];
		char esc_preview[512];
		json_escape_into(path, esc_file, sizeof(esc_file));
		json_escape_into(raw_preview, esc_preview, sizeof(esc_preview));

		if (ctx->pos + strlen(esc_file) + strlen(esc_preview) + 128u >= ctx->cap) {
			ctx->truncated = true;
			break;
		}
		int n = snprintf(
			ctx->out + ctx->pos, ctx->cap - ctx->pos,
			"%s{\"file\":\"%s\",\"line\":%zu,\"col\":%zu,\"preview\":\"%s\"}",
			ctx->match_count > 0 ? "," : "",
			esc_file, line_no, col_no, esc_preview);
		if (n < 0 || (size_t)n >= ctx->cap - ctx->pos) {
			ctx->truncated = true;
			break;
		}
		ctx->pos += (size_t)n;
		ctx->match_count++;
		if (ctx->match_count >= ctx->max_matches) {
			ctx->truncated = true;
			break;
		}
		/* Advance past the end of this line to avoid duplicate hits on one line. */
		off = (line_end < got) ? (line_end + 1u) : got;
	}

	free(buf);
}

static void csg_grep_walk_dir(csg_grep_ctx_t *ctx, const char *dir_path, int depth) {
	if (!ctx || ctx->truncated || depth > 8) return;
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while (!ctx->truncated && (ent = readdir(d)) != NULL) {
		if (csg_grep_should_skip_dir(ent->d_name)) continue;
		char child[PATH_MAX];
		int wn = snprintf(child, sizeof(child), "%s/%s", dir_path, ent->d_name);
		if (wn <= 0 || (size_t)wn >= sizeof(child)) continue;
		struct stat st;
		if (lstat(child, &st) != 0) continue;
		if (S_ISDIR(st.st_mode)) {
			if (depth < 8) {
				csg_grep_walk_dir(ctx, child, depth + 1);
			}
		} else if (S_ISREG(st.st_mode)) {
			csg_grep_scan_file(ctx, child);
		}
	}
	closedir(d);
}

static int handle_workspace_grep_json(const char *body, char *out, size_t cap) {
	if (!out || cap < 128u) return 500;
	char root_in[PATH_MAX] = "";
	char pattern[512] = "";
	bool case_sensitive = false;
	int max_matches = 200;
	extract_json_str(body ? body : "", "root", root_in, sizeof(root_in));
	extract_json_str(body ? body : "", "pattern", pattern, sizeof(pattern));
	extract_json_bool(body ? body : "", "caseSensitive", &case_sensitive);
	extract_json_int(body ? body : "", "maxMatches", &max_matches);
	if (max_matches < 1) max_matches = 1;
	if (max_matches > 200) max_matches = 200;

	if (root_in[0] == '\0' || pattern[0] == '\0') {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"missing_root_or_pattern\"}");
		return 400;
	}
	if (strstr(root_in, "..") != NULL) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"invalid_root_traversal\"}");
		return 400;
	}
	char resolved[PATH_MAX];
	if (realpath(root_in, resolved) == NULL) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_not_found\"}");
		return 400;
	}
	struct stat rst;
	if (stat(resolved, &rst) != 0 || !S_ISDIR(rst.st_mode)) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_not_directory\"}");
		return 400;
	}
	if (!csg_grep_is_allowed_root(resolved)) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_forbidden\"}");
		return 403;
	}

	csg_grep_ctx_t ctx;
	memset(&ctx, 0, sizeof(ctx));
	ctx.needle = (const uint8_t *)pattern;
	ctx.nlen = strlen(pattern);
	ctx.case_sensitive = case_sensitive;
	ctx.max_matches = max_matches;
	ctx.out = out;
	ctx.cap = cap;
	int hlen = snprintf(out, cap, "{\"ok\":true,\"matches\":[");
	if (hlen < 0 || (size_t)hlen >= cap) return 500;
	ctx.pos = (size_t)hlen;

	csg_grep_walk_dir(&ctx, resolved, 0);

	if (ctx.pos + 96u >= cap) {
		ctx.truncated = true;
		if (cap > 96u) ctx.pos = cap - 96u;
	}
	snprintf(out + ctx.pos, cap - ctx.pos,
	         "],\"scannedFiles\":%d,\"truncated\":%s}",
	         ctx.scanned_files, ctx.truncated ? "true" : "false");
	return 200;
}

typedef struct csg_ws_files_ctx {
	size_t root_len;
	int max_depth;
	int max_files;
	int count;
	bool truncated;
	char *out;
	size_t cap;
	size_t pos;
} csg_ws_files_ctx_t;

static void csg_ws_files_walk_dir(csg_ws_files_ctx_t *ctx, const char *dir_path, int depth) {
	if (!ctx || ctx->truncated || depth > ctx->max_depth) return;
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while (!ctx->truncated && (ent = readdir(d)) != NULL) {
		if (csg_grep_should_skip_dir(ent->d_name)) continue;
		char child[PATH_MAX];
		int wn = snprintf(child, sizeof(child), "%s/%s", dir_path, ent->d_name);
		if (wn <= 0 || (size_t)wn >= sizeof(child)) continue;
		struct stat st;
		if (lstat(child, &st) != 0) continue;
		if (S_ISDIR(st.st_mode)) {
			if (depth < ctx->max_depth) {
				csg_ws_files_walk_dir(ctx, child, depth + 1);
			}
		} else if (S_ISREG(st.st_mode)) {
			const char *rel = child;
			if (strlen(child) > ctx->root_len && child[ctx->root_len] == '/') {
				rel = child + ctx->root_len + 1u;
			}
			char esc_rel[PATH_MAX + 64u];
			json_escape_into(rel, esc_rel, sizeof(esc_rel));
			size_t need = strlen(esc_rel) + 4u;
			if (ctx->pos + need + 48u >= ctx->cap || ctx->count >= ctx->max_files) {
				ctx->truncated = true;
				break;
			}
			int n = snprintf(ctx->out + ctx->pos, ctx->cap - ctx->pos,
			                 "%s\"%s\"", ctx->count > 0 ? "," : "", esc_rel);
			if (n < 0 || (size_t)n >= ctx->cap - ctx->pos) {
				ctx->truncated = true;
				break;
			}
			ctx->pos += (size_t)n;
			ctx->count++;
		}
	}
	closedir(d);
}

static int handle_workspace_files_json(const char *query_str, char *out, size_t cap) {
	if (!out || cap < 256u) return 500;
	char root_in[PATH_MAX] = "";
	int max_depth = 8;
	int max_files = 1000;
	char qtmp[32] = "";
	if (query_str && query_str[0] != '\0') {
		(void)extract_query_param(query_str, "root", root_in, sizeof(root_in));
		if (extract_query_param(query_str, "maxDepth", qtmp, sizeof(qtmp)) && qtmp[0] != '\0') {
			max_depth = atoi(qtmp);
		}
		qtmp[0] = '\0';
		if (extract_query_param(query_str, "limit", qtmp, sizeof(qtmp)) && qtmp[0] != '\0') {
			max_files = atoi(qtmp);
		}
	}
	if (max_depth < 0) max_depth = 0;
	if (max_depth > 8) max_depth = 8;
	if (max_files < 1) max_files = 1;
	if (max_files > 1000) max_files = 1000;

	if (root_in[0] == '\0') {
		csg_resolve_active_workspace_root(root_in, sizeof(root_in));
	}
	if (strstr(root_in, "..") != NULL) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"invalid_root_traversal\"}");
		return 400;
	}
	char resolved[PATH_MAX];
	if (realpath(root_in, resolved) == NULL) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_not_found\"}");
		return 400;
	}
	struct stat rst;
	if (stat(resolved, &rst) != 0 || !S_ISDIR(rst.st_mode)) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_not_directory\"}");
		return 400;
	}
	if (!csg_grep_is_allowed_root(resolved)) {
		snprintf(out, cap, "{\"ok\":false,\"error\":\"root_forbidden\"}");
		return 403;
	}

	char esc_root[PATH_MAX + 64u];
	json_escape_into(resolved, esc_root, sizeof(esc_root));
	int hlen = snprintf(out, cap, "{\"ok\":true,\"root\":\"%s\",\"files\":[", esc_root);
	if (hlen < 0 || (size_t)hlen >= cap) return 500;

	csg_ws_files_ctx_t ctx;
	memset(&ctx, 0, sizeof(ctx));
	ctx.root_len = strlen(resolved);
	ctx.max_depth = max_depth;
	ctx.max_files = max_files;
	ctx.out = out;
	ctx.cap = cap;
	ctx.pos = (size_t)hlen;

	csg_ws_files_walk_dir(&ctx, resolved, 0);
	if (ctx.pos + 32u >= cap) {
		ctx.truncated = true;
		if (cap > 32u) ctx.pos = cap - 32u;
	}
	snprintf(out + ctx.pos, cap - ctx.pos,
	         "],\"truncated\":%s}", ctx.truncated ? "true" : "false");
	return 200;
}

static void send_asm_caps_json(int cfd, bool is_head) {
#ifdef CSG_HAVE_ASM
	uint32_t caps = csg_asm_caps();
	bool avx2 = (caps & CSG_ASM_CAP_AVX2) != 0u;
	bool shani = (caps & CSG_ASM_CAP_SHANI) != 0u;
	bool sse42 = (caps & CSG_ASM_CAP_SSE42) != 0u;
	bool aesni = (caps & CSG_ASM_CAP_AESNI) != 0u;
	char body[256];
	int blen = snprintf(
		body, sizeof(body),
		"{\"ok\":true,\"asm\":true,\"caps\":%u,\"avx2\":%s,\"shani\":%s,\"sse42\":%s,\"aesni\":%s,"
		"\"kernels\":36,\"wasmModules\":21}",
		(unsigned)caps,
		avx2 ? "true" : "false",
		shani ? "true" : "false",
		sse42 ? "true" : "false",
		aesni ? "true" : "false");
#else
	static const char body[] =
		"{\"ok\":true,\"asm\":false,\"caps\":0,\"avx2\":false,\"shani\":false,\"sse42\":false,\"aesni\":false,"
		"\"kernels\":36,\"wasmModules\":21}";
	int blen = (int)(sizeof(body) - 1u);
#endif
	if (blen < 0) blen = 0;
	send_owner_resp(cfd, 200, "OK", "application/json; charset=utf-8", NULL,
	                (const uint8_t *)body, (size_t)blen, is_head);
}

static bool is_ag_proxy_path(const char *raw_path) {
	if (strcmp(raw_path, "/__ag/") == 0 || strcmp(raw_path, "/__ag") == 0) return true;
	if (strcmp(raw_path, "/main.js") == 0) return true;
	if (strcmp(raw_path, "/prism_bundle.js") == 0) return true;
	if (strcmp(raw_path, "/jetbox.css") == 0) return true;
	if (strcmp(raw_path, "/compiled_tailwind.css") == 0) return true;
	if (strcmp(raw_path, "/auth") == 0) return true;
	if (strcmp(raw_path, "/connect-websocket") == 0) return true;
	if (strncmp(raw_path, "/i18n/", 6u) == 0) return true;
	if (strncmp(raw_path, "/voice/", 7u) == 0) return true;
	if (strncmp(raw_path, "/sidecars/", 10u) == 0) return true;
	if (strncmp(raw_path, "/exa.seat_management_pb.SeatManagementService/", 46u) == 0) return false;
	if (strncmp(raw_path, "/exa.", 5u) == 0) return true;
	if (strncmp(raw_path, "/product.", 9u) == 0) return true;
	return false;
}

static bool try_handle_agy_29413_proxy(
	int cfd,
	const char *method,
	const char *raw_path,
	const char *query_str,
	const char *small_req,
	size_t n_read,
	const char *hdr_end,
	size_t expected_body
) {
	if (strncmp(raw_path, "/_agy/", 6u) != 0 && strncmp(raw_path, "/v1internal:", 12u) != 0) return false;
	uint16_t proxy_port = 29413u;
	const char *penv = getenv("AGY_PROXY_PORT");
	if (penv && penv[0] != '\0') {
		int pv = atoi(penv);
		if (pv > 0 && pv <= 65535) proxy_port = (uint16_t)pv;
	}
	int ufd = ag_connect_loopback(proxy_port);
	if (ufd < 0) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"agy_proxy_connect_failed\"}");
		return true;
	}
	char up_hdr[16384];
	size_t up_len = 0u;
	if (query_str && query_str[0] != '\0') {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
		                           "%s %s?%s HTTP/1.1\r\n", method, raw_path, query_str);
	} else {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
		                           "%s %s HTTP/1.1\r\n", method, raw_path);
	}
	up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
	                           "Host: 127.0.0.1:%u\r\nOrigin: http://127.0.0.1:%u\r\n",
	                           (unsigned)proxy_port, (unsigned)proxy_port);
	if (hdr_end) {
		const char *line = strstr(small_req, "\r\n");
		if (line) line += 2;
		while (line && line < hdr_end && up_len < sizeof(up_hdr) - 128u) {
			const char *eol = strstr(line, "\r\n");
			if (!eol || eol == line) break;
			size_t ll = (size_t)(eol - line);
			bool skip = (ll >= 5u && strncasecmp(line, "Host:", 5u) == 0) ||
			            (ll >= 7u && strncasecmp(line, "Origin:", 7u) == 0) ||
			            (ll >= 11u && strncasecmp(line, "Connection:", 11u) == 0);
			if (!skip && ll < (sizeof(up_hdr) - up_len - 4u)) {
				memcpy(up_hdr + up_len, line, ll);
				up_len += ll;
				up_hdr[up_len++] = '\r';
				up_hdr[up_len++] = '\n';
			}
			line = eol + 2;
		}
	}
	if (up_len < sizeof(up_hdr) - 24u) {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len, "Connection: close\r\n");
	}
	if (up_len < sizeof(up_hdr) - 3u) {
		up_hdr[up_len++] = '\r';
		up_hdr[up_len++] = '\n';
	}
	if (!send_all(ufd, (const uint8_t *)up_hdr, up_len)) {
		close(ufd);
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"agy_proxy_hdr_send_failed\"}");
		return true;
	}
	if (hdr_end) {
		const char *body_start = hdr_end + 4;
		size_t hdr_bytes = (size_t)(body_start - small_req);
		size_t already = (n_read > hdr_bytes) ? (n_read - hdr_bytes) : 0u;
		if (already > 0u && !send_all(ufd, (const uint8_t *)body_start, already)) {
			close(ufd);
			send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"agy_proxy_body_send_failed\"}");
			return true;
		}
		if (expected_body > already) {
			size_t rem = expected_body - already;
			uint8_t bbuf[16384];
			while (rem > 0u) {
				size_t want = rem < sizeof(bbuf) ? rem : sizeof(bbuf);
				ssize_t r = recv(cfd, bbuf, want, 0);
				if (r <= 0) break;
				if (!send_all(ufd, bbuf, (size_t)r)) {
					close(ufd);
					send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"agy_proxy_body_send_failed\"}");
					return true;
				}
				rem -= (size_t)r;
			}
		}
	}
	uint8_t rbuf[32768];
	size_t streamed = 0u;
	size_t max_stream = 16u * 1024u * 1024u;
	while (streamed < max_stream) {
		ssize_t r = recv(ufd, rbuf, sizeof(rbuf), 0);
		if (r <= 0) break;
		if (!send_all(cfd, rbuf, (size_t)r)) break;
		streamed += (size_t)r;
	}
	close(ufd);
	if (streamed == 0u) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"agy_proxy_empty_response\"}");
	}
	return true;
}

static bool try_handle_ag_proxy(
	int cfd,
	const char *method,
	const char *raw_path,
	const char *query_str,
	const char *small_req,
	size_t n_read,
	const char *hdr_end,
	size_t expected_body,
	bool *out_keep_open
) {
	if (out_keep_open) *out_keep_open = false;
	if (strncmp(raw_path, "/__agy/", 7u) == 0) {
		return try_serve_agy_patch_asset(cfd, method, raw_path);
	}
	if (csg_resolve_jetski_root() != NULL &&
	    (strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
	    (strcmp(raw_path, "/main.js") == 0 ||
	     strcmp(raw_path, "/prism_bundle.js") == 0 ||
	     strcmp(raw_path, "/jetbox.css") == 0 ||
	     strcmp(raw_path, "/compiled_tailwind.css") == 0 ||
	     strncmp(raw_path, "/i18n/", 6u) == 0 ||
	     strncmp(raw_path, "/voice/", 7u) == 0 ||
	     strncmp(raw_path, "/voices/", 8u) == 0 ||
	     strncmp(raw_path, "/prism/", 7u) == 0 ||
	     strncmp(raw_path, "/sidecars/", 10u) == 0 ||
	     strncmp(raw_path, "/workers/", 9u) == 0 ||
	     strncmp(raw_path, "/symbols-icons/", 15u) == 0)) {
		if (try_serve_dist_web_file(cfd, raw_path, strcmp(method, "HEAD") == 0)) {
			return true;
		}
	}
	if (!is_ag_proxy_path(raw_path)) return false;
	if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/auth") == 0 && g_ls_write_discovery) {
		char auth_json[320];
		snprintf(auth_json, sizeof(auth_json), "{\"sessionToken\":\"%s\"}", g_ls_csrf_token);
		send_json(cfd, 200, "OK", auth_json);
		return true;
	}
	if (g_ls_write_discovery &&
	    (strncmp(raw_path, "/exa.language_server_pb.LanguageServerService/", 46u) == 0 ||
	     strncmp(raw_path, "/product.v1.ConversationService/", 32u) == 0)) {
		return false;
	}

	uint16_t ls_port = 0u;
	char csrf[160] = "";
	if (!discover_live_ag_ls(&ls_port, csrf, sizeof(csrf))) {
		send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"ag_ls_unavailable\"}");
		return true;
	}
	int ufd = ag_connect_loopback(ls_port);
	if (ufd < 0) {
		/* Cached LS port may be stale after restart; invalidate and retry once. */
		pthread_mutex_lock(&g_ag_ls_mu);
		g_ag_ls_cached_ms = 0u;
		pthread_mutex_unlock(&g_ag_ls_mu);
		if (discover_live_ag_ls(&ls_port, csrf, sizeof(csrf))) {
			ufd = ag_connect_loopback(ls_port);
		}
		if (ufd < 0) {
			send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_connect_failed\"}");
			return true;
		}
	}

	char up_hdr[16384];
	size_t up_len = 0u;
	const char *up_path = (strcmp(raw_path, "/__ag/") == 0 || strcmp(raw_path, "/__ag") == 0) ? "/" : raw_path;
	if (query_str && query_str[0] != '\0') {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
		                           "%s %s?%s HTTP/1.1\r\n", method, up_path, query_str);
	} else {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
		                           "%s %s HTTP/1.1\r\n", method, up_path);
	}
	up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
	                           "Host: 127.0.0.1:%u\r\nOrigin: http://127.0.0.1:%u\r\n",
	                           (unsigned)ls_port, (unsigned)ls_port);

	char upgrade_val[64] = "";
	(void)extract_http_header_len(small_req, (size_t)n_read, "Upgrade", upgrade_val, sizeof(upgrade_val));
	bool is_ws = (strcasecmp(upgrade_val, "websocket") == 0 || strcmp(raw_path, "/connect-websocket") == 0);
	bool is_exa = (strncmp(raw_path, "/exa.", 5u) == 0 || strncmp(raw_path, "/product.", 9u) == 0);
	bool has_csrf_hdr = false;

	if (hdr_end) {
		const char *line = strstr(small_req, "\r\n");
		if (line) line += 2;
		while (line && line < hdr_end && up_len < sizeof(up_hdr) - 128u) {
			const char *eol = strstr(line, "\r\n");
			if (!eol || eol == line) break;
			size_t ll = (size_t)(eol - line);
			bool is_csrf_hdr = (ll >= 21u && strncasecmp(line, "x-codeium-csrf-token:", 21u) == 0) ||
			                   (ll >= 25u && strncasecmp(line, "x-antigravity-csrf-token:", 25u) == 0);
			if (is_csrf_hdr) has_csrf_hdr = true;
			/* Strip client CSRF header when upstream token is known so daemon-issued tokens never hit real AG LS. */
			/* Strip Sec-WebSocket-Extensions on WS upgrades so client JSON text frames stay uncompressed for rewriting. */
			bool skip = (ll >= 5u && strncasecmp(line, "Host:", 5u) == 0) ||
			            (ll >= 7u && strncasecmp(line, "Origin:", 7u) == 0) ||
			            (!is_ws && ll >= 11u && strncasecmp(line, "Connection:", 11u) == 0) ||
			            (is_csrf_hdr && csrf[0] != '\0') ||
			            (is_ws && csrf[0] != '\0' && ll >= 25u && strncasecmp(line, "Sec-WebSocket-Extensions:", 25u) == 0);
			if (!skip && ll < (sizeof(up_hdr) - up_len - 4u)) {
				memcpy(up_hdr + up_len, line, ll);
				up_len += ll;
				up_hdr[up_len++] = '\r';
				up_hdr[up_len++] = '\n';
			}
			line = eol + 2;
		}
	}
	if ((is_exa || has_csrf_hdr) && csrf[0] != '\0' && up_len < sizeof(up_hdr) - 200u) {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len,
		                           "x-codeium-csrf-token: %s\r\n", csrf);
	}
	if (!is_ws && up_len < sizeof(up_hdr) - 24u) {
		up_len += (size_t)snprintf(up_hdr + up_len, sizeof(up_hdr) - up_len, "Connection: close\r\n");
	}
	if (up_len < sizeof(up_hdr) - 3u) {
		up_hdr[up_len++] = '\r';
		up_hdr[up_len++] = '\n';
	}
	if (!send_all(ufd, (const uint8_t *)up_hdr, up_len)) {
		close(ufd);
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_hdr_send_failed\"}");
		return true;
	}

	if (hdr_end) {
		const char *body_start = hdr_end + 4;
		size_t hdr_bytes = (size_t)(body_start - small_req);
		size_t already = (n_read > hdr_bytes) ? (n_read - hdr_bytes) : 0u;
		if (already > 0u && !send_all(ufd, (const uint8_t *)body_start, already)) {
			close(ufd);
			send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_body_send_failed\"}");
			return true;
		}
		if (!is_ws && expected_body > already) {
			size_t rem = expected_body - already;
			uint8_t bbuf[16384];
			while (rem > 0u) {
				size_t want = rem < sizeof(bbuf) ? rem : sizeof(bbuf);
				ssize_t r = recv(cfd, bbuf, want, 0);
				if (r <= 0) break;
				if (!send_all(ufd, bbuf, (size_t)r)) {
					close(ufd);
					send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_body_send_failed\"}");
					return true;
				}
				rem -= (size_t)r;
			}
		}
	}

	if (is_ws || is_exa) {
		if (!ag_ws_try_acquire_session()) {
			close(ufd);
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"ws_session_limit\"}");
			return true;
		}
		/* Validate upstream HTTP 101 Switching Protocols before spawning a splice thread. */
		if (is_ws && !ag_ws_read_and_validate_101(ufd, cfd)) {
			ag_ws_release_session();
			close(ufd);
			return true;
		}
		ag_tune_socket_keepalive(cfd);
		ag_tune_socket_keepalive(ufd);
		ag_ws_pair_t *pair = (ag_ws_pair_t *)malloc(sizeof(ag_ws_pair_t));
		if (!pair) {
			ag_ws_release_session();
			close(ufd);
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
			return true;
		}
		pair->cfd = cfd;
		pair->ufd = ufd;
		pair->rewrite_ws_csrf = (is_ws && csrf[0] != '\0');
		snprintf(pair->upstream_csrf, sizeof(pair->upstream_csrf), "%s", csrf);
		pthread_t tid;
		pthread_attr_t attr;
		pthread_attr_init(&attr);
		pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
		int pt_rc = pthread_create(&tid, &attr, ag_ws_splice_thread, pair);
		if (pt_rc != 0) {
			fprintf(stderr, "ag_ws_splice_thread pthread_create failed: %d (%s)\n", pt_rc, strerror(pt_rc));
			fflush(stderr);
			pthread_attr_destroy(&attr);
			free(pair);
			ag_ws_release_session();
			close(ufd);
			send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"ws_thread_failed\"}");
			return true;
		}
		pthread_attr_destroy(&attr);
		if (out_keep_open) *out_keep_open = true;
		return true;
	}

	uint8_t rbuf[32768];
	size_t streamed = 0u;
	size_t max_stream = 24u * 1024u * 1024u;
	while (streamed < max_stream) {
		ssize_t r = recv(ufd, rbuf, sizeof(rbuf), 0);
		if (r <= 0) break;
		if (!send_all(cfd, rbuf, (size_t)r)) break;
		streamed += (size_t)r;
	}
	close(ufd);
	if (streamed == 0u) {
		send_json(cfd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"ag_ls_empty_response\"}");
	}
	return true;
}

static void handle_client_fd_locked(int cfd, const char *method, const char *raw_path, const char *query_str, const char *body, size_t body_len, bool is_mutating);

static void *daemon_worker_thread(void *arg) {
	int worker_id = (int)(intptr_t)arg;
	g_worker_id = worker_id;
	for (;;) {
		int cfd = pool_pop_fd();
		if (cfd < 0) break;

		struct timeval rcv_tv;
		rcv_tv.tv_sec = 2;
		rcv_tv.tv_usec = 0;
		struct timeval snd_tv;
		snd_tv.tv_sec = 5;
		snd_tv.tv_usec = 0;
		setsockopt(cfd, SOL_SOCKET, SO_RCVTIMEO, &rcv_tv, sizeof(rcv_tv));
		setsockopt(cfd, SOL_SOCKET, SO_SNDTIMEO, &snd_tv, sizeof(snd_tv));
		int nodelay_one = 1;
		(void)setsockopt(cfd, IPPROTO_TCP, TCP_NODELAY, &nodelay_one, sizeof(nodelay_one));

		bool close_cfd = true;
		for (int ka_req = 0; ka_req < 64; ka_req++) {
			worker_set_keep_alive(false);
			g_req_content_type[0] = '\0';

			char small_req[16384];
			ssize_t n = 0;
			const char *hdr_end = NULL;
			uint64_t hdr_deadline = now_epoch_ms() + 2000ULL;
			bool hdr_overflow = false;
			for (;;) {
				if ((size_t)n >= sizeof(small_req) - 1u) {
					hdr_overflow = true;
					break;
				}
				if (now_epoch_ms() >= hdr_deadline) {
					break;
				}
				ssize_t r = recv(cfd, small_req + n, (sizeof(small_req) - 1u) - (size_t)n, 0);
				if (r < 0) {
					if (errno == EINTR) continue;
					break;
				}
				if (r == 0) break;
				n += r;
				small_req[n] = '\0';
				hdr_end = strstr(small_req, "\r\n\r\n");
				if (hdr_end) break;
			}
			if (n <= 0) {
				break;
			}
			if (hdr_end) {
				size_t chk_hdr = (size_t)((hdr_end + 4) - small_req);
				if (memchr(small_req, '\0', chk_hdr) != NULL) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"null_byte_rejected\"}");
					break;
				}
			} else if (memchr(small_req, '\0', (size_t)n) != NULL) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"null_byte_rejected\"}");
				break;
			}
			if (hdr_overflow && !hdr_end) {
				send_json(cfd, 431, "Request Header Fields Too Large",
				          "{\"ok\":false,\"error\":\"headers_too_large\"}");
				break;
			}
			if (!hdr_end) {
				if (ka_req == 0) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"incomplete_headers\"}");
				}
				break;
			}
			size_t hdr_bytes = (size_t)((hdr_end + 4) - small_req);
			char req_ct[128] = "";
			(void)extract_http_header(small_req, "Content-Type", req_ct, sizeof(req_ct));
			if ((size_t)n > hdr_bytes && !is_binary_connectrpc_content_type(req_ct) &&
			    memchr(small_req + hdr_bytes, '\0', (size_t)n - hdr_bytes) != NULL) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"null_byte_rejected\"}");
				break;
			}
			if (count_http_header(small_req, hdr_end, "Transfer-Encoding") > 0) {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"transfer_encoding_rejected\"}");
				break;
			}
			const size_t max_body_limit = (12u * 1024u * 1024u) - 1u - hdr_bytes;
			size_t expected_body = 0u;
			const char *cl_err = NULL;
			if (!parse_strict_content_length(small_req, hdr_end, max_body_limit, &expected_body, &cl_err)) {
				char cl_resp[128];
				snprintf(cl_resp, sizeof(cl_resp), "{\"ok\":false,\"error\":\"%s\"}",
				         cl_err ? cl_err : "invalid_content_length");
				send_json(cfd, 400, "Bad Request", cl_resp);
				break;
			}

			char method[16] = "";
			char raw_path[512] = "";
			if (sscanf(small_req, "%15s %511s", method, raw_path) != 2) {
				set_cors_origin_from_req(small_req);
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"bad_request\"}");
				break;
			}
			if (count_http_header(small_req, hdr_end, "Host") != 1 ||
			    count_http_header(small_req, hdr_end, "Origin") > 1 ||
			    count_http_header(small_req, hdr_end, "Authorization") > 1 ||
			    count_http_header(small_req, hdr_end, "Sec-Fetch-Site") > 1) {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"duplicate_or_missing_header\"}");
				break;
			}
			set_cors_origin_from_req(small_req);

			bool want_ka = (ka_req + 1 < 64) && http_req_wants_keep_alive(small_req, hdr_end);

			/* Security gate 1: Host allowlist (anti-DNS-rebinding) */
			char req_host[160] = "";
			if (!extract_http_header(small_req, "Host", req_host, sizeof(req_host)) ||
			    !is_allowed_host(req_host)) {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_host\"}");
				break;
			}

			/* Security gate 2: reject ?token= query parameters (case-insensitive) */
			char query_str[512] = "";
			char *q = strchr(raw_path, '?');
			if (q) {
				if (has_query_token_param(q)) {
					send_json(cfd, 401, "Unauthorized",
					          "{\"ok\":false,\"error\":\"query_token_rejected\"}");
					break;
				}
				snprintf(query_str, sizeof(query_str), "%s", q + 1);
				*q = '\0';
			}

			if (strcmp(method, "OPTIONS") == 0) {
				send_options_204(cfd);
				break;
			}

			/* Security gate 3: strict Origin, CSRF, owner session & bearer auth enforcement */
			char req_origin[160] = "";
			char req_sfs[64] = "";
			char req_csrf[32] = "";
			bool has_origin = extract_http_header(small_req, "Origin", req_origin, sizeof(req_origin));
			bool has_sfs = extract_http_header(small_req, "Sec-Fetch-Site", req_sfs, sizeof(req_sfs));
			bool has_csrf = extract_http_header(small_req, "X-CSG-CSRF", req_csrf, sizeof(req_csrf));
			bool is_mutating = (strcmp(method, "POST") == 0 ||
			                    strcmp(method, "PUT") == 0 ||
			                    strcmp(method, "PATCH") == 0 ||
			                    strcmp(method, "DELETE") == 0);
			bool has_bearer = has_valid_bearer_token(small_req);
			bool is_direct_lo = is_direct_loopback_peer(cfd, small_req);
			char current_device_id[65] = "";
			bool is_owner_auth = is_direct_lo
				? true
				: is_owner_authenticated_external_dev(small_req, current_device_id, sizeof(current_device_id));
			if (is_mutating) {
				if (has_origin && !is_allowed_origin(req_origin)) {
					send_json(cfd, 403, "Forbidden",
					          "{\"ok\":false,\"error\":\"cross_origin_rejected\"}");
					break;
				}
				if (has_sfs && strcasecmp(req_sfs, "cross-site") == 0) {
					send_json(cfd, 403, "Forbidden",
					          "{\"ok\":false,\"error\":\"cross_site_rejected\"}");
					break;
				}
			} else if (strcmp(method, "GET") == 0 && has_sfs && strcasecmp(req_sfs, "cross-site") == 0) {
				if (!has_origin || !is_allowed_origin(req_origin)) {
					send_json(cfd, 403, "Forbidden",
					          "{\"ok\":false,\"error\":\"cross_site_rejected\"}");
					break;
				}
			}

			/* Public owner auth endpoints (always reachable, Cache-Control: no-store) */
			if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
			    strcmp(raw_path, "/api/auth/owner-status") == 0) {
				char st_json[256];
				int st_len = 0;
				if (is_owner_auth) {
					char edev[140];
					json_escape_into(current_device_id, edev, sizeof(edev));
					st_len = snprintf(st_json, sizeof(st_json),
					                  "{\"ok\":true,\"authenticated\":true,\"current_device_id\":\"%s\"}",
					                  edev);
				} else {
					st_len = snprintf(st_json, sizeof(st_json),
					                  "{\"ok\":true,\"authenticated\":false}");
				}
				if (st_len > 0 && (size_t)st_len < sizeof(st_json)) {
					send_owner_resp(cfd, 200, "OK", "application/json; charset=utf-8", NULL,
					                (const uint8_t *)st_json, (size_t)st_len,
					                strcmp(method, "HEAD") == 0);
				}
				break;
			}
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/auth/owner-login") == 0) {
				if (has_origin && !is_allowed_origin(req_origin)) {
					send_owner_json(cfd, 403, "Forbidden", NULL, "{\"ok\":false,\"error\":\"cross_origin_rejected\"}");
					break;
				}
				handle_owner_login(cfd, is_direct_lo, small_req, n, hdr_end, expected_body);
				break;
			}
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/sync/qr-redeem") == 0) {
				handle_sync_qr_redeem(cfd, is_direct_lo, small_req, n, hdr_end, expected_body);
				break;
			}
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/auth/owner-logout") == 0) {
				static const char k_clear_cookies[] =
					"Set-Cookie: __Host-csg_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0\r\n"
					"Set-Cookie: csg_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0\r\n";
				send_owner_json(cfd, 200, "OK", k_clear_cookies, "{\"ok\":true,\"authenticated\":false}");
				break;
			}
			if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
			    strcmp(raw_path, "/owner-login") == 0) {
				send_owner_login_html(cfd, strcmp(method, "HEAD") == 0);
				break;
			}
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/ssr/session") == 0) {
				char auth_probe[16] = "";
				bool has_auth_hdr = extract_http_header(small_req, "Authorization", auth_probe, sizeof(auth_probe));
				const char *bpeek = hdr_end ? (hdr_end + 4) : "";
				bool has_secret_key = (strstr(bpeek, "\"secret\"") != NULL);
				if (has_auth_hdr || has_secret_key || !is_owner_auth) {
					handle_owner_login(cfd, is_direct_lo, small_req, n, hdr_end, expected_body);
					break;
				}
			}

			/* Public read-only ASM capabilities and SIMD WASM modules (guest-accessible) */
			if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
			    strcmp(raw_path, "/api/asm/caps") == 0) {
				send_asm_caps_json(cfd, strcmp(method, "HEAD") == 0);
				break;
			}
			if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
			    strncmp(raw_path, "/wasm/", 6u) == 0) {
				char wv_param[64] = "";
				bool has_wv = extract_query_param(query_str, "v", wv_param, sizeof(wv_param)) && wv_param[0] != '\0';
				char winm_hdr[256] = "";
				const char *winm = extract_http_header(small_req, "If-None-Match", winm_hdr, sizeof(winm_hdr)) ? winm_hdr : NULL;
				if (try_serve_wasm_module(cfd, method, raw_path, has_wv, winm)) {
					break;
				}
			}

			/* Fail-closed zero-leak gate for unauthenticated external requests */
			if (!is_owner_auth) {
				bool is_get_or_head = (strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0);
				bool is_head_req = (strcmp(method, "HEAD") == 0);
				if (is_get_or_head && is_public_guest_static_path(raw_path)) {
					if (try_serve_brand_logo(cfd, method, raw_path)) break;
					if (try_serve_plugin_asset(cfd, method, raw_path)) break;
					if (try_serve_guest_dist_web_file(cfd, raw_path, is_head_req)) break;
					send_owner_json(cfd, 404, "Not Found", NULL, "{\"ok\":false,\"error\":\"not_found\"}");
					break;
				}
				if (is_get_or_head &&
				    (strcmp(raw_path, "/health") == 0 ||
				     strcmp(raw_path, "/healthz") == 0 ||
				     strcmp(raw_path, "/api/health") == 0)) {
					static const char k_ok[] = "{\"ok\":true}";
					send_owner_resp(cfd, 200, "OK", "application/json; charset=utf-8", NULL,
					                (const uint8_t *)k_ok, sizeof(k_ok) - 1u, is_head_req);
					break;
				}
				if (is_get_or_head && is_guest_html_route(raw_path)) {
					if (accept_prefers_html(small_req)) {
						char pair_tok[64] = "";
						if (strcmp(raw_path, "/") == 0 &&
						    extract_query_param(query_str, "pair", pair_tok, sizeof(pair_tok)) &&
						    sync_is_valid_32hex(pair_tok)) {
							send_pair_auto_bridge_html(cfd, pair_tok, is_head_req);
						} else {
							send_guest_html(cfd, is_head_req);
						}
					} else {
						static const char k_dm[] = "{\"ok\":true,\"service\":\"darkmatter\"}";
						send_owner_resp(cfd, 200, "OK", "application/json; charset=utf-8", NULL,
						                (const uint8_t *)k_dm, sizeof(k_dm) - 1u, is_head_req);
					}
					break;
				}
				send_owner_json(cfd, 401, "Unauthorized", NULL, "{\"ok\":false,\"error\":\"unauthorized\"}");
				break;
			}

			/* Authenticated external or direct loopback CSRF/token checks */
			if (is_mutating) {
				if (g_orch_api_token[0] != '\0') {
					if (!has_bearer && (is_direct_lo || !is_owner_auth)) {
						send_json(cfd, 401, "Unauthorized",
						          "{\"ok\":false,\"error\":\"bearer_auth_required\"}");
						break;
					}
				} else if (is_direct_lo && !has_origin && !(has_csrf && strcmp(req_csrf, "1") == 0)) {
					char ls_csrf_hdr[256] = "";
					bool is_auth_mint = (strcmp(method, "POST") == 0 && strcmp(raw_path, "/auth/mint") == 0);
					bool is_local_auth = (strcmp(method, "POST") == 0 && strcmp(raw_path, "/auth") == 0 && g_ls_write_discovery);
					bool has_valid_ls_csrf =
						(extract_http_header(small_req, "x-codeium-csrf-token", ls_csrf_hdr, sizeof(ls_csrf_hdr)) ||
						 extract_http_header(small_req, "x-antigravity-csrf-token", ls_csrf_hdr, sizeof(ls_csrf_hdr))) &&
						g_ls_csrf_token[0] != '\0' && ct_str_eq(ls_csrf_hdr, g_ls_csrf_token);
					if (!is_auth_mint && !is_local_auth && !has_valid_ls_csrf) {
						send_json(cfd, 403, "Forbidden",
						          "{\"ok\":false,\"error\":\"csrf_proof_required\"}");
						break;
					}
				}
			}
			if (g_orch_api_token[0] != '\0' && is_ag_proxy_path(raw_path) && !has_bearer &&
			    (is_direct_lo || !is_owner_auth)) {
				send_json(cfd, 401, "Unauthorized",
				          "{\"ok\":false,\"error\":\"bearer_auth_required\"}");
				break;
			}

			/* Owner-only QR / Sync-Chain Device Bridging endpoints */
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/sync/qr-code") == 0) {
				handle_sync_qr_code(cfd, is_direct_lo, small_req, n, hdr_end, expected_body);
				break;
			}
			if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
			    strcmp(raw_path, "/api/sync/devices") == 0) {
				handle_sync_devices_get(cfd, strcmp(method, "HEAD") == 0, current_device_id);
				break;
			}
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/sync/devices/revoke") == 0) {
				handle_sync_devices_revoke(cfd, small_req, n, hdr_end, expected_body);
				break;
			}

			/* Answer main.js occ priming fetch (GET no-cors same-origin empty) with 204 so console has no 426. */
			/* Reject other non-WS /connect-websocket requests with 426 and no Upgrade header per RFC 9113. */
			if (strcmp(raw_path, "/connect-websocket") == 0 && !is_valid_ws_upgrade_req(method, small_req)) {
				if (is_browser_ws_priming_fetch(method, small_req)) {
					send_owner_no_content(cfd);
				} else {
					send_owner_json(cfd, 426, "Upgrade Required",
					                NULL,
					                "{\"ok\":false,\"error\":\"websocket_upgrade_required\"}");
				}
				break;
			}

			/* Wave 214: real Antigravity 2.43.1 mint/mods/HTTP+WS proxy (lock-free) */
			if (try_handle_ag_mint(cfd, method, raw_path)) {
				break;
			}
			{
				char v_param[64] = "";
				bool has_v = extract_query_param(query_str, "v", v_param, sizeof(v_param)) && v_param[0] != '\0';
				char inm_hdr[256] = "";
				const char *inm = extract_http_header(small_req, "If-None-Match", inm_hdr, sizeof(inm_hdr)) ? inm_hdr : NULL;
				if (try_serve_ag_mod(cfd, method, raw_path, has_v, inm)) {
					break;
				}
			}
			if (try_handle_agy_29413_proxy(cfd, method, raw_path, query_str, small_req, (size_t)n, hdr_end, expected_body)) {
				break;
			}
			if (try_handle_standalone_connect_ws(cfd, method, raw_path, small_req)) {
				break;
			}
			bool ag_keep_open = false;
			if (try_handle_ag_proxy(cfd, method, raw_path, query_str, small_req, (size_t)n, hdr_end, expected_body, &ag_keep_open)) {
				if (ag_keep_open) close_cfd = false;
				break;
			}

			/* Lock-free fast path for Antigravity Desktop /auth/mint bootstrap */
			if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/auth/mint") == 0) {
				char origin_hdr[256] = "";
				if (extract_http_header(small_req, "Origin", origin_hdr, sizeof(origin_hdr)) &&
				    origin_hdr[0] != '\0') {
					send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"origin_forbidden\"}");
					break;
				}
				char csrf_hdr[256] = "";
				if (!extract_http_header(small_req, "x-codeium-csrf-token", csrf_hdr, sizeof(csrf_hdr))) {
					(void)extract_http_header(small_req, "x-antigravity-csrf-token", csrf_hdr, sizeof(csrf_hdr));
				}
				if (g_ls_csrf_token[0] == '\0' || !ct_str_eq(csrf_hdr, g_ls_csrf_token)) {
					send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_csrf_token\"}");
					break;
				}
				csg_hook_ctx_t hctx;
				memset(&hctx, 0, sizeof(hctx));
				hctx.method = raw_path;
				hctx.method_len = strlen(raw_path);
				if (daemon_hook_dispatch(CSG_HOOK_AUTH_MINT, &hctx) == CSG_HOOK_BLOCK) {
					send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"blocked_by_hook\"}");
					break;
				}
				char mint_json[320];
				snprintf(mint_json, sizeof(mint_json),
				         "{\"bootstrapToken\":\"%s\"}", g_ls_bootstrap_token);
				send_json(cfd, 200, "OK", mint_json);
				break;
			}

			if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/") == 0 && accept_prefers_html(small_req)) {
				send_root_html(cfd);
				break;
			}

			/* Lock-free fast path for media/attachments/stickers so images NEVER wait on slow routes */
			bool exact_req_bytes = ((size_t)n == hdr_bytes + expected_body);
			worker_set_keep_alive(want_ka && exact_req_bytes);
			if (try_serve_lockfree_fastpath(cfd, method, raw_path, query_str)) {
				if (worker_get_keep_alive()) continue;
				break;
			}
			worker_set_keep_alive(false);
			if (try_serve_dist_web_static(cfd, method, raw_path)) {
				break;
			}

			/* Read any remaining request body BEFORE acquiring g_daemon_mu so slow clients never stall locked routes. */
			char *heap_req = NULL;
			char *req_buf = small_req;
			if (hdr_end && expected_body > 0u) {
				size_t max_req = (12u * 1024u * 1024u) - 1u;
				size_t target_total = hdr_bytes + expected_body;
				if (target_total > max_req) target_total = max_req;
				if (target_total > sizeof(small_req) - 1u) {
					heap_req = (char *)malloc(target_total + 1u);
					if (!heap_req) {
						send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"oom\"}");
						break;
					}
					memcpy(heap_req, small_req, (size_t)n);
					req_buf = heap_req;
				}
				while ((size_t)n < target_total) {
					ssize_t more = recv(cfd, req_buf + n, target_total - (size_t)n, 0);
					if (more <= 0) break;
					n += more;
				}
				req_buf[n] = '\0';
			}

			const char *body = strstr(req_buf, "\r\n\r\n");
			size_t body_len = 0u;
			if (body) {
				body += 4;
				body_len = (size_t)((req_buf + n) - body);
			} else {
				body = "";
			}
			exact_req_bytes = ((size_t)n == hdr_bytes + expected_body);
			worker_set_keep_alive(want_ka && exact_req_bytes);
			if (try_serve_list_conversations_fastpath(cfd, method, raw_path, body, body_len) ||
			    try_serve_get_conversation_fastpath(cfd, method, raw_path, body, body_len)) {
				free(heap_req);
				if (worker_get_keep_alive()) continue;
				break;
			}
			worker_set_keep_alive(false);

			/* Never allow slow locked routes to starve the worker pool: cap waiters so lock-free fastpath always has workers. */
			if (atomic_fetch_add_explicit(&g_locked_waiters, 1, memory_order_acq_rel) >= CSG_MAX_LOCKED_WAITERS) {
				atomic_fetch_sub_explicit(&g_locked_waiters, 1, memory_order_acq_rel);
				free(heap_req);
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"daemon_busy\"}");
				break;
			}
			/* Acquire daemon mutex for routes using shared static buffers / mutable state */
			pthread_mutex_lock(&g_daemon_mu);
			atomic_fetch_sub_explicit(&g_locked_waiters, 1, memory_order_acq_rel);
			handle_client_fd_locked(cfd, method, raw_path, query_str, body, body_len, is_mutating);
			pthread_mutex_unlock(&g_daemon_mu);
			free(heap_req);
			break;
		}
		if (close_cfd) close(cfd);
	}
	worker_state_cleanup(worker_id);
	return NULL;
}

/* =========================================================================
 * Wave 65: 11-Provider C11 Backend + 1:1 Built-in Gemini/Antigravity
 *          Editable System Prompts API
 * ========================================================================= */

#define CSG_W65_MAX_OVERRIDES 16u
#define CSG_W65_SECTION_COUNT 10u
#define CSG_W65_PRESET_COUNT   6u

typedef struct csg_w65_provider_cfg {
	bool enabled;
	char custom_base_url[256];
	csg_auth_mode_t auth_mode;
	char default_model[96];
	char extra_headers[512];
} csg_w65_provider_cfg_t;

typedef struct csg_w65_prompt_section_def {
	const char *id;
	const char *title;
	const char *default_content;
} csg_w65_prompt_section_def_t;

typedef struct csg_w65_prompt_preset_def {
	const char *id;
	const char *name;
	const char *description;
	uint32_t default_section_mask;
} csg_w65_prompt_preset_def_t;

typedef struct csg_w65_prompt_override_kv {
	bool used;
	char key[96];
	char value[2048];
} csg_w65_prompt_override_kv_t;

static csg_w65_provider_cfg_t g_w65_providers[CSG_PROVIDER_COUNT];
static char g_w65_active_default_provider[48] = "antigravity";
static char g_w65_providers_loaded_path[384] = "";
static csg_cred_store_t g_w65_cred_store;
static bool g_w65_cred_store_ready = false;

static char g_w65_active_preset[48] = "antigravity-gemini";
static char g_w65_section_text[CSG_W65_SECTION_COUNT][2048];
static bool g_w65_section_enabled[CSG_W65_SECTION_COUNT];
static char g_w65_custom_system_prompt[4096] = "";
static char g_w65_append_prompt[2048] = "";
static csg_w65_prompt_override_kv_t g_w65_provider_prompt_overrides[CSG_W65_MAX_OVERRIDES];
static csg_w65_prompt_override_kv_t g_w65_conv_prompt_overrides[CSG_W65_MAX_OVERRIDES];
static char g_w65_prompts_loaded_path[384] = "";

static const csg_w65_prompt_section_def_t k_w65_builtin_sections[CSG_W65_SECTION_COUNT] = {
	{
		"identity",
		"Identity",
		"You are Antigravity, a powerful agentic AI coding assistant designed by the Google Deepmind team. You are working with a USER to solve their task. Prioritize addressing user requests enclosed within <USER_REQUEST> tags."
	},
	{
		"artifacts",
		"Artifacts",
		"Artifacts are structured markdown documents stored in <appDataDir>/brain/<conversation-id>. Use artifacts for extensive plans, reports, analysis summaries, and persistent logs. Do not re-summarize an artifact after creating or updating it; point the user to it and highlight key decisions."
	},
	{
		"work_efficiently",
		"Work Efficiently",
		"Batch independent searches, reads, and edits in parallel within a single turn. Chain dependent shell steps with && and independent checks with ; so execution, validation, and status checks complete in one command. Fix all reported errors before re-running."
	},
	{
		"communication_style",
		"Communication Style",
		"Keep responses concise and direct. Ask for clarification instead of guessing when user intent is ambiguous. Use clickable file:// markdown links for referenced files and line ranges. Use plain ASCII punctuation."
	},
	{
		"plan_execute",
		"Plan & Execute",
		"Understand the codebase before editing. Form a focused implementation plan, make minimal targeted changes that match existing conventions, and verify every change with builds, linters, and tests before reporting completion."
	},
	{
		"subagents",
		"Subagents",
		"Delegate independent, self-contained investigations or edits to focused subagents when parallel execution saves time. Give each subagent clear file ownership, constraints, and verification criteria, then integrate and verify its output."
	},
	{
		"skills",
		"Skills",
		"When a task matches an available skill, read its SKILL.md instructions before proceeding using the exact path listed in Available skills. Follow the documented workflow rather than inventing ad-hoc steps."
	},
	{
		"messaging",
		"Messaging",
		"Messages from subagents, background tasks, and queued user inputs arrive automatically. Do not poll in a loop while waiting; end your turn or park cleanly and let reactive wakeup resume execution when results arrive."
	},
	{
		"swarm",
		"Swarm",
		"Coordinate through the shared message board with concise, actionable updates. Cite earlier posts by sequence number (#N), address only the next peer by @name, never post @all for routine status, and start final deliverables with [done]."
	},
	{
		"user_rules",
		"User Rules",
		"Follow all workspace AGENTS.md and user-defined rules without exception: verify against live DOM and C-vs-JS identity gates, enforce zero-leak no-store SSR headers, keep zero heap allocations in hot paths, never invoke npm or npx, and never expose tokens or secrets."
	}
};

static const csg_w65_prompt_preset_def_t k_w65_builtin_presets[CSG_W65_PRESET_COUNT] = {
	{
		"antigravity-gemini",
		"Antigravity Gemini (2.43.1)",
		"Full 1:1 Antigravity 2.43.1 Gemini system prompt with all 10 built-in sections enabled.",
		0x3ffu
	},
	{
		"gemini-cli",
		"Gemini CLI",
		"Streamlined terminal coding preset for Google Gemini CLI workflows.",
		(1u << 0) | (1u << 2) | (1u << 3) | (1u << 4) | (1u << 6) | (1u << 9)
	},
	{
		"ai-studio-gemini",
		"Google AI Studio (Gemini)",
		"Direct Gemini API preset with identity, communication style, and user rules.",
		(1u << 0) | (1u << 3) | (1u << 9)
	},
	{
		"claude-code",
		"Claude Code",
		"Anthropic Claude Code coding preset with planning, subagents, skills, and user rules.",
		(1u << 0) | (1u << 2) | (1u << 3) | (1u << 4) | (1u << 5) | (1u << 6) | (1u << 9)
	},
	{
		"openai-codex",
		"OpenAI / Codex",
		"OpenAI and Codex coding preset focused on concise execution and verification.",
		(1u << 0) | (1u << 2) | (1u << 3) | (1u << 4) | (1u << 9)
	},
	{
		"custom",
		"Custom",
		"Fully customizable user-defined system prompt and section overrides.",
		0x3ffu
	}
};

static const char *w65_wire_name(csg_protocol_wire_t w) {
	switch (w) {
	case CSG_WIRE_GOOGLE_CLOUD_CODE: return "google-cloud-code";
	case CSG_WIRE_GOOGLE_GENAI:      return "google-genai";
	case CSG_WIRE_ANTHROPIC_MESSAGES: return "anthropic-messages";
	case CSG_WIRE_OPENAI_CHAT:       return "openai-chat";
	default:                         return "openai-chat";
	}
}

static const char *w65_auth_mode_name(csg_auth_mode_t m) {
	switch (m) {
	case CSG_AUTH_OAUTH:   return "oauth";
	case CSG_AUTH_API_KEY: return "api_key";
	case CSG_AUTH_AUTO:
	default:               return "auto";
	}
}

static csg_auth_mode_t w65_parse_auth_mode(const char *s, csg_auth_mode_t fallback) {
	if (!s || !s[0]) return fallback;
	if (strcmp(s, "oauth") == 0) return CSG_AUTH_OAUTH;
	if (strcmp(s, "api_key") == 0) return CSG_AUTH_API_KEY;
	if (strcmp(s, "auto") == 0) return CSG_AUTH_AUTO;
	return fallback;
}

static const char *w65_oauth_flow_name(csg_oauth_flow_kind_t f) {
	switch (f) {
	case CSG_OAUTH_LOOPBACK_PKCE:    return "loopback_pkce";
	case CSG_OAUTH_CODE_COPY_PKCE:   return "code_copy_pkce";
	case CSG_OAUTH_DEVICE_CODE_PKCE: return "device_code_pkce";
	case CSG_OAUTH_API_KEY_OR_BEARER:
	default:                         return "api_key_or_bearer";
	}
}

static const char *w65_default_models_json(csg_provider_id_t id) {
	switch (id) {
	case CSG_PROVIDER_ANTIGRAVITY:
		return "[\"gemini-3-flash\",\"gemini-3.1-pro-high\",\"gemini-3.1-pro-low\",\"claude-sonnet-4-6\",\"claude-opus-4-6-thinking\"]";
	case CSG_PROVIDER_GEMINI_CLI:
		return "[\"gemini-2.5-pro\",\"gemini-2.5-flash\",\"gemini-3-flash\"]";
	case CSG_PROVIDER_AI_STUDIO:
		return "[\"gemini-2.5-pro\",\"gemini-2.5-flash\",\"gemini-2.0-flash\"]";
	case CSG_PROVIDER_CLAUDE_CODE:
		return "[\"claude-sonnet-4-6\",\"claude-opus-4-6-thinking\",\"claude-haiku-4-5\"]";
	case CSG_PROVIDER_MINIMAX_CODE:
		return "[\"MiniMax-M2.7-highspeed\",\"MiniMax-M2.5\",\"MiniMax-M1\"]";
	case CSG_PROVIDER_OPENCODE:
		return "[\"opencode-big-pickle\",\"gpt-5.4\",\"claude-sonnet-4-6\"]";
	case CSG_PROVIDER_FREEBUFF:
		return "[\"freebuff-default\",\"gemini-2.5-flash\"]";
	case CSG_PROVIDER_ANTHROPIC:
		return "[\"claude-sonnet-4-6\",\"claude-opus-4-6\",\"claude-haiku-4-5\"]";
	case CSG_PROVIDER_OPENAI:
		return "[\"gpt-5.4\",\"gpt-5.4-mini\",\"o3\",\"codex-mini-latest\"]";
	case CSG_PROVIDER_OPENROUTER:
		return "[\"anthropic/claude-sonnet-4.6\",\"google/gemini-2.5-pro\",\"openai/gpt-5.4\"]";
	case CSG_PROVIDER_CUSTOM_OPENAI:
		return "[\"default\",\"estro-default\"]";
	case CSG_PROVIDER_COUNT:
	default:
		return "[]";
	}
}

static const char *w65_default_model_for_provider(csg_provider_id_t id) {
	switch (id) {
	case CSG_PROVIDER_ANTIGRAVITY:   return "gemini-3-flash";
	case CSG_PROVIDER_GEMINI_CLI:    return "gemini-2.5-pro";
	case CSG_PROVIDER_AI_STUDIO:     return "gemini-2.5-pro";
	case CSG_PROVIDER_CLAUDE_CODE:   return "claude-sonnet-4-6";
	case CSG_PROVIDER_MINIMAX_CODE:  return "MiniMax-M2.7-highspeed";
	case CSG_PROVIDER_OPENCODE:      return "opencode-big-pickle";
	case CSG_PROVIDER_FREEBUFF:      return "freebuff-default";
	case CSG_PROVIDER_ANTHROPIC:     return "claude-sonnet-4-6";
	case CSG_PROVIDER_OPENAI:        return "gpt-5.4";
	case CSG_PROVIDER_OPENROUTER:    return "anthropic/claude-sonnet-4.6";
	case CSG_PROVIDER_CUSTOM_OPENAI: return "estro-default";
	case CSG_PROVIDER_COUNT:
	default:                         return "";
	}
}

static bool w65_ensure_config_path(const char *env_var, const char *filename, char *out, size_t cap) {
	if (!out || cap == 0u) return false;
	out[0] = '\0';
	const char *env_p = getenv(env_var);
	if (env_p && env_p[0] != '\0') {
		int n = snprintf(out, cap, "%s", env_p);
		return n > 0 && (size_t)n < cap;
	}
	const char *xdg = getenv("XDG_CONFIG_HOME");
	const char *home = getenv("HOME");
	char dir[320];
	if (xdg && xdg[0] != '\0') {
		snprintf(dir, sizeof(dir), "%.240s/cantseegravity", xdg);
	} else if (home && home[0] != '\0') {
		char cfg_root[300];
		snprintf(cfg_root, sizeof(cfg_root), "%.240s/.config", home);
		(void)mkdir(cfg_root, 0700);
		snprintf(dir, sizeof(dir), "%.240s/.config/cantseegravity", home);
	} else {
		/* Fail closed instead of falling back to a world-writable /tmp directory. */
		return false;
	}
	(void)mkdir(dir, 0700);
	struct stat dst;
	if (lstat(dir, &dst) != 0 || !S_ISDIR(dst.st_mode) || dst.st_uid != getuid()) {
		return false;
	}
	int n = snprintf(out, cap, "%s/%s", dir, filename);
	return n > 0 && (size_t)n < cap;
}

static int w65_open_atomic_tmp(const char *dest_path, char *tpath, size_t tcap) {
	if (!dest_path || !dest_path[0] || !tpath || tcap == 0u) return -1;
	for (int attempt = 0; attempt < 8; attempt++) {
		char rnd[25];
		if (!gen_hex_token_checked(rnd, 12u)) return -1;
		int n = snprintf(tpath, tcap, "%s.tmp.%s", dest_path, rnd);
		if (n <= 0 || (size_t)n >= tcap) return -1;
		int fd = open(tpath, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
		if (fd >= 0) {
			if (fchmod(fd, 0600) != 0) {
				close(fd);
				unlink(tpath);
				return -1;
			}
			return fd;
		}
		if (errno != EEXIST) return -1;
	}
	return -1;
}

static void w65_load_cred_vault(void) {
	char vpath[384];
	if (!w65_ensure_config_path("CSG_CREDENTIALS_PATH", ".credentials.vault", vpath, sizeof(vpath))) {
		return;
	}
	int fd = open(vpath, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
	if (fd < 0) return;
	struct stat st;
	if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) || st.st_uid != getuid()) {
		close(fd);
		return;
	}
	FILE *f = fdopen(fd, "rb");
	if (!f) {
		close(fd);
		return;
	}
	char line[1024];
	int64_t now_s = (int64_t)(now_epoch_ms() / 1000ULL);
	while (fgets(line, sizeof(line), f) != NULL) {
		size_t len = strlen(line);
		while (len > 0u && (line[len - 1u] == '\n' || line[len - 1u] == '\r')) {
			line[--len] = '\0';
		}
		char *tab = strchr(line, '\t');
		if (!tab) continue;
		*tab = '\0';
		const char *slug = line;
		const char *tok = tab + 1;
		const csg_provider_spec_t *sp = csg_provider_find_by_slug(slug);
		if (sp && tok[0] != '\0') {
			(void)csg_cred_put_token(
				&g_w65_cred_store, sp->id, "default", "csg-local-daemon",
				tok, NULL, "api", now_s, 365LL * 86400LL
			);
		}
	}
	csg_secure_zero(line, sizeof(line));
	fclose(f);
}

static bool w65_save_cred_vault(void) {
	char vpath[384], tpath[448];
	if (!w65_ensure_config_path("CSG_CREDENTIALS_PATH", ".credentials.vault", vpath, sizeof(vpath))) {
		return false;
	}
	int fd = w65_open_atomic_tmp(vpath, tpath, sizeof(tpath));
	if (fd < 0) return false;
	int64_t now_s = (int64_t)(now_epoch_ms() / 1000ULL);
	char tok[CSG_CRED_TOKEN_LEN];
	char row[CSG_CRED_TOKEN_LEN + 64];
	bool ok = true;
	for (size_t i = 0u; i < (size_t)CSG_PROVIDER_COUNT; i++) {
		const csg_provider_spec_t *sp = csg_provider_get((csg_provider_id_t)i);
		if (!sp) continue;
		tok[0] = '\0';
		if (csg_cred_get_active_token(&g_w65_cred_store, sp->id, "default", "csg-local-daemon", now_s, tok, sizeof(tok)) == CSG_CRED_OK && tok[0] != '\0') {
			int n = snprintf(row, sizeof(row), "%s\t%s\n", sp->slug, tok);
			if (n > 0 && (size_t)n < sizeof(row)) {
				size_t off = 0u;
				while (off < (size_t)n) {
					ssize_t w = write(fd, row + off, (size_t)n - off);
					if (w < 0) {
						if (errno == EINTR) continue;
						ok = false;
						break;
					}
					off += (size_t)w;
				}
			}
		}
	}
	csg_secure_zero(tok, sizeof(tok));
	csg_secure_zero(row, sizeof(row));
	if (fsync(fd) != 0) ok = false;
	if (close(fd) != 0) ok = false;
	if (!ok) {
		unlink(tpath);
		return false;
	}
	if (rename(tpath, vpath) != 0) {
		unlink(tpath);
		return false;
	}
	return true;
}

static void w65_ensure_cred_store(void) {
	if (g_w65_cred_store_ready) return;
	csg_cred_store_init(&g_w65_cred_store);
	uint8_t pub[32];
	int ufd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
	if (ufd < 0) {
		fprintf(stderr, "csg_orch_daemon: fatal: /dev/urandom open failed\n");
		abort();
	}
	size_t got = 0u;
	while (got < sizeof(pub)) {
		ssize_t r = read(ufd, pub + got, sizeof(pub) - got);
		if (r < 0 && errno == EINTR) continue;
		if (r <= 0) {
			close(ufd);
			fprintf(stderr, "csg_orch_daemon: fatal: /dev/urandom read failed\n");
			abort();
		}
		got += (size_t)r;
	}
	close(ufd);
	(void)csg_cred_trust_device(&g_w65_cred_store, "csg-local-daemon", "local-daemon", pub, (int64_t)(now_epoch_ms() / 1000ULL));
	g_w65_cred_store_ready = true;
	w65_load_cred_vault();
}

static bool w65_provider_has_credentials(csg_provider_id_t id) {
	w65_ensure_cred_store();
	char tok[CSG_CRED_TOKEN_LEN];
	int64_t now_s = (int64_t)(now_epoch_ms() / 1000ULL);
	csg_cred_err_t rc = csg_cred_get_active_token(&g_w65_cred_store, id, "default", "csg-local-daemon", now_s, tok, sizeof(tok));
	csg_secure_zero(tok, sizeof(tok));
	if (rc == CSG_CRED_OK) return true;
	if (id == CSG_PROVIDER_ANTIGRAVITY) {
		const char *home = getenv("HOME");
		if (home && home[0]) {
			char dbp[384];
			struct stat st;
			snprintf(dbp, sizeof(dbp), "%.280s/.config/Antigravity/User/globalStorage/state.vscdb", home);
			if (stat(dbp, &st) == 0 && st.st_size > 0) return true;
		}
	}
	return false;
}

static int ag_url_encode_form(const char *src, char *dst, size_t dst_cap) {
	static const char hex[] = "0123456789ABCDEF";
	if (!src || !dst || dst_cap == 0u) return -1;
	size_t j = 0u;
	for (size_t i = 0u; src[i] != '\0'; i++) {
		unsigned char c = (unsigned char)src[i];
		if (isalnum(c) || c == '-' || c == '_' || c == '.' || c == '~') {
			if (j + 1u >= dst_cap) return -1;
			dst[j++] = (char)c;
		} else {
			if (j + 3u >= dst_cap) return -1;
			dst[j++] = '%';
			dst[j++] = hex[(c >> 4) & 0x0fu];
			dst[j++] = hex[c & 0x0fu];
		}
	}
	dst[j] = '\0';
	return (int)j;
}

static bool ag_refresh_oauth_token(
	const char *refresh_token,
	const char *client_secret,
	char *out_access,
	size_t out_cap
) {
	if (!refresh_token || !refresh_token[0] || !out_access || out_cap < 16u) return false;
	out_access[0] = '\0';
	const csg_provider_spec_t *spec = csg_provider_get(CSG_PROVIDER_ANTIGRAVITY);
	if (!spec || !spec->oauth.token_url[0] || !spec->oauth.client_id[0]) return false;

	char enc_client[256];
	char enc_refresh[1024];
	char enc_secret[512];
	char form_body[2048];
	int blen = -1;
	if (ag_url_encode_form(spec->oauth.client_id, enc_client, sizeof(enc_client)) < 0 ||
	    ag_url_encode_form(refresh_token, enc_refresh, sizeof(enc_refresh)) < 0) {
		csg_secure_zero(enc_refresh, sizeof(enc_refresh));
		return false;
	}
	if (client_secret && client_secret[0] != '\0') {
		if (ag_url_encode_form(client_secret, enc_secret, sizeof(enc_secret)) < 0) {
			csg_secure_zero(enc_refresh, sizeof(enc_refresh));
			csg_secure_zero(enc_secret, sizeof(enc_secret));
			return false;
		}
		blen = snprintf(form_body, sizeof(form_body),
		                "grant_type=refresh_token&refresh_token=%s&client_id=%s&client_secret=%s",
		                enc_refresh, enc_client, enc_secret);
		csg_secure_zero(enc_secret, sizeof(enc_secret));
	} else {
		blen = snprintf(form_body, sizeof(form_body),
		                "grant_type=refresh_token&refresh_token=%s&client_id=%s",
		                enc_refresh, enc_client);
	}
	csg_secure_zero(enc_refresh, sizeof(enc_refresh));
	if (blen <= 0 || (size_t)blen >= sizeof(form_body)) {
		csg_secure_zero(form_body, sizeof(form_body));
		return false;
	}

	csg_header_list_t hdrs;
	memset(&hdrs, 0, sizeof(hdrs));
	snprintf(hdrs.items[0].name, sizeof(hdrs.items[0].name), "Content-Type");
	snprintf(hdrs.items[0].value, sizeof(hdrs.items[0].value), "application/x-www-form-urlencoded");
	hdrs.count = 1u;

	csg_http_request_t req;
	memset(&req, 0, sizeof(req));
	req.method = "POST";
	req.url = spec->oauth.token_url;
	req.headers = &hdrs;
	req.body = (const uint8_t *)form_body;
	req.body_len = (size_t)blen;
	req.verify_peer = true;
	req.connect_timeout_ms = 8000u;
	req.recv_timeout_ms = 12000u;
	req.max_response_bytes = 65536u;

	csg_http_response_t resp;
	memset(&resp, 0, sizeof(resp));
	int rc = csg_http_client_request(&req, &resp);
	csg_secure_zero(form_body, sizeof(form_body));
	bool ok = false;
	if (rc == CSG_HTTP_OK && resp.status_code >= 200 && resp.status_code < 300 && resp.body && resp.body_len > 0u) {
		char *jbuf = (char *)malloc(resp.body_len + 1u);
		if (jbuf) {
			memcpy(jbuf, resp.body, resp.body_len);
			jbuf[resp.body_len] = '\0';
			ok = extract_json_str(jbuf, "access_token", out_access, out_cap) && out_access[0] != '\0';
			csg_secure_zero(jbuf, resp.body_len);
			free(jbuf);
		}
	}
	csg_http_response_free(&resp);
	return ok;
}

static bool resolve_ag_oauth_access_token(char *out_token, size_t out_cap) {
	if (!out_token || out_cap < 16u) return false;
	out_token[0] = '\0';

	w65_ensure_cred_store();
	int64_t now_s = (int64_t)(now_epoch_ms() / 1000ULL);
	if (csg_cred_get_active_token(&g_w65_cred_store, CSG_PROVIDER_ANTIGRAVITY, "default",
	                              "csg-local-daemon", now_s, out_token, out_cap) == CSG_CRED_OK &&
	    out_token[0] != '\0') {
		return true;
	}

	const char *env_tok = getenv("AGY_ACCESS_TOKEN");
	if (!env_tok || !env_tok[0]) env_tok = getenv("ANTIGRAVITY_ACCESS_TOKEN");
	if (!env_tok || !env_tok[0]) env_tok = getenv("GOOGLE_OAUTH_ACCESS_TOKEN");
	if (env_tok && env_tok[0] != '\0' && strpbrk(env_tok, "\r\n") == NULL) {
		snprintf(out_token, out_cap, "%s", env_tok);
		return true;
	}

	const char *csec = getenv("AGY_OAUTH_CLIENT_SECRET");
	if (!csec || !csec[0]) csec = getenv("ANTIGRAVITY_CLIENT_SECRET");

	const char *env_ref = getenv("AGY_REFRESH_TOKEN");
	if (!env_ref || !env_ref[0]) env_ref = getenv("ANTIGRAVITY_REFRESH_TOKEN");
	if (env_ref && env_ref[0] != '\0' && strpbrk(env_ref, "\r\n") == NULL) {
		if (ag_refresh_oauth_token(env_ref, csec, out_token, out_cap)) {
			return true;
		}
	}

	for (size_t i = 0u; i < CSG_CRED_MAX_SLOTS; i++) {
		const csg_cred_slot_t *s = &g_w65_cred_store.slots[i];
		if (!s->in_use || s->revoked || s->provider != CSG_PROVIDER_ANTIGRAVITY) continue;
		if (s->refresh_token[0] == '\0') continue;
		if (ag_refresh_oauth_token(s->refresh_token, csec, out_token, out_cap)) {
			(void)csg_cred_refresh_token(&g_w65_cred_store, CSG_PROVIDER_ANTIGRAVITY,
			                             s->account_id, s->device_id,
			                             out_token, s->refresh_token, now_s, 3500);
			return true;
		}
	}
	return false;
}

static bool stream_antigravity_cloud_sse(
	int cfd,
	const char *conv_id,
	const char *ecid,
	const char *model,
	const char *prompt,
	const char *access_token
) {
	if (!prompt || !prompt[0] || !access_token || !access_token[0]) return false;
	if (strpbrk(access_token, "\r\n") != NULL) return false;
	const char *ag_model = (model && model[0] != '\0' && is_safe_model_id(model)) ? model : "gemini-2.5-flash";

	csg_request_ctx_t rctx;
	memset(&rctx, 0, sizeof(rctx));
	rctx.is_stream = true;
	rctx.auth_mode = CSG_AUTH_OAUTH;
	rctx.access_token = access_token;
	rctx.model_id = ag_model;
	rctx.conversation_id = conv_id;

	csg_built_request_t built;
	if (csg_build_request(CSG_PROVIDER_ANTIGRAVITY, &rctx, &built) != 0) {
		return false;
	}
	/* Override gzip because csg_http_client_request passes body bytes verbatim without inflating gzip. */
	for (size_t i = 0u; i < built.headers.count; i++) {
		if (strcasecmp(built.headers.items[i].name, "Accept-Encoding") == 0) {
			snprintf(built.headers.items[i].value, sizeof(built.headers.items[i].value), "identity");
			break;
		}
	}

	char eprompt[2048];
	json_escape_into(prompt, eprompt, sizeof(eprompt));
	char req_body[2560];
	int rblen = snprintf(req_body, sizeof(req_body),
	                     "{\"contents\":[{\"role\":\"user\",\"parts\":[{\"text\":\"%s\"}]}]}",
	                     eprompt);
	if (rblen <= 0 || (size_t)rblen >= sizeof(req_body)) {
		csg_secure_zero(&built, sizeof(built));
		return false;
	}

	char req_id[48];
	char req_tok[17];
	gen_hex_token(req_tok, 8u);
	snprintf(req_id, sizeof(req_id), "csg-%s", req_tok);

	const char *project = getenv("AGY_CLOUD_PROJECT");
	if (!project || !project[0]) project = getenv("GOOGLE_CLOUD_PROJECT");
	if (!project || !project[0]) project = getenv("CLOUDSDK_CORE_PROJECT");

	char payload[3584];
	int plen = -1;
	if (project && project[0] != '\0') {
		plen = csg_build_ag_envelope_json(project, req_id, ag_model, req_body, payload, sizeof(payload));
	} else {
		plen = snprintf(payload, sizeof(payload),
		                "{\"requestId\":\"%s\",\"model\":\"%s\",\"userAgent\":\"antigravity\",\"requestType\":\"agent\",\"request\":%s}",
		                req_id, ag_model, req_body);
		if (plen <= 0 || (size_t)plen >= sizeof(payload)) plen = -1;
	}
	if (plen <= 0) {
		csg_secure_zero(&built, sizeof(built));
		return false;
	}

	csg_http_request_t req;
	memset(&req, 0, sizeof(req));
	req.method = "POST";
	req.url = built.url;
	req.headers = &built.headers;
	req.body = (const uint8_t *)payload;
	req.body_len = (size_t)plen;
	req.verify_peer = true;
	req.connect_timeout_ms = 10000u;
	req.recv_timeout_ms = 30000u;
	req.max_response_bytes = 2u * 1024u * 1024u;

	csg_http_response_t resp;
	memset(&resp, 0, sizeof(resp));
	int rc = csg_http_client_request(&req, &resp);
	csg_secure_zero(&built, sizeof(built));
	if (rc != CSG_HTTP_OK || resp.status_code < 200 || resp.status_code >= 300 || !resp.body || resp.body_len == 0u) {
		csg_http_response_free(&resp);
		return false;
	}

	char *body_str = (char *)malloc(resp.body_len + 1u);
	if (!body_str) {
		csg_http_response_free(&resp);
		return false;
	}
	memcpy(body_str, resp.body, resp.body_len);
	body_str[resp.body_len] = '\0';
	csg_http_response_free(&resp);

	int seq = 0;
	char *line = body_str;
	while (line && *line) {
		char *nl = strchr(line, '\n');
		if (nl) *nl = '\0';
		size_t ll = strlen(line);
		while (ll > 0u && line[ll - 1u] == '\r') line[--ll] = '\0';
		if (strncmp(line, "data:", 5u) == 0) {
			const char *dp = line + 5u;
			while (*dp == ' ' || *dp == '\t') dp++;
			if (*dp == '{') {
				const char *cand = strstr(dp, "\"candidates\"");
				char chunk_txt[2048] = "";
				if (cand && extract_json_str(cand, "text", chunk_txt, sizeof(chunk_txt)) && chunk_txt[0] != '\0') {
					char echunk[4096];
					char ev_json[4352];
					json_escape_into(chunk_txt, echunk, sizeof(echunk));
					seq++;
					snprintf(ev_json, sizeof(ev_json),
					         "{\"conversation_id\":\"%s\",\"seq\":%d,\"provider\":\"antigravity\",\"delta\":\"%s\"}",
					         ecid, seq, echunk);
					send_sse_event(cfd, "delta", ev_json);
				}
			}
		}
		line = nl ? (nl + 1) : NULL;
	}
	free(body_str);
	return seq > 0;
}

static pthread_mutex_t g_ag_coord_mu = PTHREAD_MUTEX_INITIALIZER;
static csg_ag_coord_t g_ag_coord;
static bool g_ag_coord_inited = false;

static bool csg_ag_coord_resolve_upstream(uint16_t *out_port, char *out_csrf, size_t csrf_cap) {
	if (!out_port || !out_csrf || csrf_cap == 0u) return false;
	pthread_mutex_lock(&g_ag_coord_mu);
	if (!g_ag_coord_inited) {
		const char *home = getenv("HOME");
		if (!home || home[0] == '\0') home = "/home/dev";
		char ddir[1024];
		snprintf(ddir, sizeof(ddir), "%.960s/.gemini/antigravity/daemon", home);
		csg_ag_coord_init(&g_ag_coord, ddir, getpid(), g_listen_port ? g_listen_port : 3000u);
		g_ag_coord_inited = true;
	}
	csg_ag_mode_t mode = csg_ag_coord_step(&g_ag_coord, 500);
	bool ok = false;
	if (mode == CSG_AG_MODE_ATTACHED_AG &&
	    g_ag_coord.attached.http_port != 0u &&
	    g_ag_coord.attached.http_port != g_listen_port) {
		*out_port = g_ag_coord.attached.http_port;
		snprintf(out_csrf, csrf_cap, "%s", g_ag_coord.attached.csrf_token);
		ok = true;
	}
	pthread_mutex_unlock(&g_ag_coord_mu);
	return ok;
}

static bool try_forward_connectrpc_upstream(
	int cfd,
	const char *raw_path,
	const char *query_str,
	const char *body,
	size_t body_len,
	const char *content_type
) {
	uint16_t target_port = 0u;
	uint16_t coord_port = 0u;
	char csrf[160] = "";
	bool has_coord = csg_ag_coord_resolve_upstream(&coord_port, csrf, sizeof(csrf));
	if (!has_coord) {
		uint16_t disc_port = 0u;
		(void)discover_live_ag_ls(&disc_port, csrf, sizeof(csrf));
		if (disc_port != 0u && disc_port != g_listen_port) {
			coord_port = disc_port;
			has_coord = true;
		}
	}

	uint16_t proxy_port = 29413u;
	const char *penv = getenv("AGY_PROXY_PORT");
	if (penv && penv[0] != '\0') {
		int pv = atoi(penv);
		if (pv > 0 && pv <= 65535) proxy_port = (uint16_t)pv;
	}
	int ufd = -1;
	if (proxy_port != 0u && proxy_port != g_listen_port) {
		ufd = ag_connect_loopback(proxy_port);
		if (ufd >= 0) target_port = proxy_port;
	}
	if (ufd < 0 && has_coord && coord_port != 0u && coord_port != g_listen_port) {
		ufd = ag_connect_loopback(coord_port);
		if (ufd >= 0) target_port = coord_port;
	}
	if (ufd < 0) return false;

	const csg_orch_rpc_route_t *rt = csg_orch_connectrpc_find(raw_path);
	bool is_stream_rpc = (rt && rt->is_server_stream) ||
	                     (content_type && strstr(content_type, "application/connect+") != NULL) ||
	                     (raw_path && strstr(raw_path, "Stream") != NULL);

	char up_hdr[4096];
	const char *ct = (content_type && content_type[0] != '\0') ? content_type : "application/json";
	int hlen = 0;
	if (query_str && query_str[0] != '\0') {
		hlen = snprintf(up_hdr, sizeof(up_hdr),
		                "POST %s?%s HTTP/1.1\r\n"
		                "Host: 127.0.0.1:%u\r\n"
		                "Content-Type: %s\r\n"
		                "Connect-Protocol-Version: 1\r\n"
		                "%s%s%s"
		                "Content-Length: %zu\r\n"
		                "%s\r\n",
		                raw_path, query_str, (unsigned)target_port, ct,
		                csrf[0] ? "x-codeium-csrf-token: " : "",
		                csrf[0] ? csrf : "",
		                csrf[0] ? "\r\n" : "",
		                body_len,
		                is_stream_rpc ? "" : "Connection: close\r\n");
	} else {
		hlen = snprintf(up_hdr, sizeof(up_hdr),
		                "POST %s HTTP/1.1\r\n"
		                "Host: 127.0.0.1:%u\r\n"
		                "Content-Type: %s\r\n"
		                "Connect-Protocol-Version: 1\r\n"
		                "%s%s%s"
		                "Content-Length: %zu\r\n"
		                "%s\r\n",
		                raw_path, (unsigned)target_port, ct,
		                csrf[0] ? "x-codeium-csrf-token: " : "",
		                csrf[0] ? csrf : "",
		                csrf[0] ? "\r\n" : "",
		                body_len,
		                is_stream_rpc ? "" : "Connection: close\r\n");
	}
	if (hlen <= 0 || (size_t)hlen >= sizeof(up_hdr) ||
	    !send_all(ufd, (const uint8_t *)up_hdr, (size_t)hlen) ||
	    (body_len > 0u && body && !send_all(ufd, (const uint8_t *)body, body_len))) {
		close(ufd);
		return false;
	}
	uint8_t rbuf[32768];
	size_t streamed = 0u;
	size_t max_stream = 16u * 1024u * 1024u;
	while (streamed < max_stream) {
		ssize_t r = recv(ufd, rbuf, sizeof(rbuf), 0);
		if (r <= 0) break;
		if (!send_all(cfd, rbuf, (size_t)r)) break;
		streamed += (size_t)r;
	}
	close(ufd);
	return streamed > 0u;
}

static void w65_init_provider_defaults(void) {
	snprintf(g_w65_active_default_provider, sizeof(g_w65_active_default_provider), "antigravity");
	for (size_t i = 0u; i < (size_t)CSG_PROVIDER_COUNT; i++) {
		csg_provider_id_t pid = (csg_provider_id_t)i;
		const csg_provider_spec_t *sp = csg_provider_get(pid);
		memset(&g_w65_providers[i], 0, sizeof(g_w65_providers[i]));
		g_w65_providers[i].enabled = (pid == CSG_PROVIDER_ANTIGRAVITY ||
		                              pid == CSG_PROVIDER_GEMINI_CLI ||
		                              pid == CSG_PROVIDER_CLAUDE_CODE ||
		                              pid == CSG_PROVIDER_OPENAI ||
		                              pid == CSG_PROVIDER_ANTHROPIC);
		g_w65_providers[i].auth_mode = (sp && sp->oauth.flow_kind == CSG_OAUTH_API_KEY_OR_BEARER)
		                               ? CSG_AUTH_API_KEY
		                               : CSG_AUTH_AUTO;
		snprintf(g_w65_providers[i].default_model, sizeof(g_w65_providers[i].default_model),
		         "%s", w65_default_model_for_provider(pid));
		snprintf(g_w65_providers[i].extra_headers, sizeof(g_w65_providers[i].extra_headers), "{}");
	}
}

static bool w65_is_safe_base_url(const char *u) {
	if (!u || u[0] == '\0') return true;
	if (strlen(u) >= 240u) return false;
	bool is_https = (strncmp(u, "https://", 8u) == 0);
	bool is_http = (strncmp(u, "http://", 7u) == 0);
	if (!is_https && !is_http) return false;
	for (size_t i = 0u; u[i]; i++) {
		unsigned char c = (unsigned char)u[i];
		if (c <= 0x20u || c == 0x7fu || c == '"' || c == '\'' ||
		    c == '\\' || c == '<' || c == '>' || c == '@') {
			return false;
		}
	}
	const char *auth_start = u + (is_https ? 8u : 7u);
	const char *auth_end = auth_start;
	while (*auth_end && *auth_end != '/' && *auth_end != '?' && *auth_end != '#') {
		auth_end++;
	}
	if (auth_end == auth_start) return false;
	char host[160];
	size_t alen = (size_t)(auth_end - auth_start);
	if (alen >= sizeof(host)) return false;
	if (auth_start[0] == '[') {
		const char *rb = memchr(auth_start, ']', alen);
		if (!rb) return false;
		size_t hlen = (size_t)(rb - (auth_start + 1));
		if (hlen == 0u || hlen >= sizeof(host)) return false;
		memcpy(host, auth_start + 1, hlen);
		host[hlen] = '\0';
		if (rb + 1 < auth_end) {
			char pbuf[16];
			size_t plen = (size_t)(auth_end - (rb + 2));
			if (rb[1] != ':' || plen == 0u || plen >= sizeof(pbuf)) return false;
			memcpy(pbuf, rb + 2, plen);
			pbuf[plen] = '\0';
			if (!is_digits_port(pbuf)) return false;
		}
	} else {
		const char *colon = memchr(auth_start, ':', alen);
		size_t hlen = colon ? (size_t)(colon - auth_start) : alen;
		if (hlen == 0u || hlen >= sizeof(host)) return false;
		memcpy(host, auth_start, hlen);
		host[hlen] = '\0';
		if (colon) {
			char pbuf[16];
			size_t plen = (size_t)(auth_end - (colon + 1));
			if (plen == 0u || plen >= sizeof(pbuf)) return false;
			memcpy(pbuf, colon + 1, plen);
			pbuf[plen] = '\0';
			if (!is_digits_port(pbuf)) return false;
		}
	}
	bool is_loopback = (strcmp(host, "127.0.0.1") == 0 ||
	                    strcasecmp(host, "localhost") == 0 ||
	                    strcmp(host, "::1") == 0);
	/* Cleartext http:// is restricted to explicit loopback endpoints. */
	if (is_http && !is_loopback) return false;
	/* Block cloud metadata endpoints and link-local addresses. */
	if (strcasecmp(host, "metadata.google.internal") == 0 ||
	    strcasecmp(host, "metadata.goog") == 0 ||
	    strcmp(host, "169.254.169.254") == 0 ||
	    strncmp(host, "169.254.", 8u) == 0 ||
	    strncasecmp(host, "fe80:", 5u) == 0 ||
	    strcasecmp(host, "fd00:ec2::254") == 0) {
		return false;
	}
	struct in_addr v4;
	if (inet_pton(AF_INET, host, &v4) == 1) {
		uint32_t ip = ntohl(v4.s_addr);
		if ((ip & 0xFFFF0000u) == 0xA9FE0000u) return false; /* 169.254.0.0/16 */
		if ((ip & 0xFF000000u) == 0x00000000u) return false; /* 0.0.0.0/8 */
	}
	struct in6_addr v6;
	if (inet_pton(AF_INET6, host, &v6) == 1) {
		const uint8_t *b = v6.s6_addr;
		if (b[0] == 0xFEu && (b[1] & 0xC0u) == 0x80u) return false; /* fe80::/10 */
		if (b[0] == 0xFDu && b[1] == 0x00u && b[2] == 0x0Eu && b[3] == 0xC2u &&
		    b[14] == 0x02u && b[15] == 0x54u) return false; /* fd00:ec2::254 */
		/* Reject IPv4-mapped metadata/link-local addresses (::ffff:169.254.x.x). */
		bool is_v4mapped = true;
		for (size_t i = 0u; i < 10u; i++) {
			if (b[i] != 0u) { is_v4mapped = false; break; }
		}
		if (is_v4mapped && b[10] == 0xFFu && b[11] == 0xFFu) {
			if (b[12] == 169u && b[13] == 254u) return false;
			if (b[12] == 0u) return false;
		}
	}
	return true;
}

static void w65_load_providers(void) {
	char path[384];
	if (!w65_ensure_config_path("CSG_PROVIDERS_PATH", "providers.json", path, sizeof(path))) {
		return;
	}
	if (strcmp(g_w65_providers_loaded_path, path) == 0) return;
	snprintf(g_w65_providers_loaded_path, sizeof(g_w65_providers_loaded_path), "%s", path);
	w65_ensure_cred_store();
	w65_init_provider_defaults();
	FILE *f = fopen(path, "rb");
	if (!f) return;
	static _Thread_local char fbuf[32768];
	size_t n = fread(fbuf, 1u, sizeof(fbuf) - 1u, f);
	fclose(f);
	fbuf[n] = '\0';
	char def_slug[48] = "";
	if (extract_json_str(fbuf, "active_default", def_slug, sizeof(def_slug)) &&
	    csg_provider_find_by_slug(def_slug) != NULL) {
		snprintf(g_w65_active_default_provider, sizeof(g_w65_active_default_provider), "%s", def_slug);
	}
	const char *p = fbuf;
	while ((p = strstr(p, "\"slug\":\"")) != NULL) {
		const char *obj_start = p;
		while (obj_start > fbuf && *obj_start != '{') obj_start--;
		const char *obj_end = obj_start;
		int depth = 0;
		bool in_str = false;
		while (*obj_end) {
			char c = *obj_end++;
			if (in_str) {
				if (c == '\\' && *obj_end) obj_end++;
				else if (c == '"') in_str = false;
				continue;
			}
			if (c == '"') in_str = true;
			else if (c == '{') depth++;
			else if (c == '}') {
				depth--;
				if (depth == 0) break;
			}
		}
		if (depth != 0) break;
		char seg[1536];
		size_t sl = (size_t)(obj_end - obj_start);
		if (sl >= sizeof(seg)) sl = sizeof(seg) - 1u;
		memcpy(seg, obj_start, sl);
		seg[sl] = '\0';
		char slug[48] = "";
		if (extract_json_str(seg, "slug", slug, sizeof(slug))) {
			const csg_provider_spec_t *sp = csg_provider_find_by_slug(slug);
			if (sp) {
				csg_w65_provider_cfg_t *cfg = &g_w65_providers[sp->id];
				(void)extract_json_bool_field(seg, "enabled", &cfg->enabled);
				char bu[256] = "";
				if (extract_json_str(seg, "custom_base_url", bu, sizeof(bu)) && w65_is_safe_base_url(bu)) {
					snprintf(cfg->custom_base_url, sizeof(cfg->custom_base_url), "%s", bu);
				}
				char am[32] = "";
				if (extract_json_str(seg, "auth_mode", am, sizeof(am))) {
					cfg->auth_mode = w65_parse_auth_mode(am, cfg->auth_mode);
				}
				char dm[96] = "";
				if (extract_json_str(seg, "default_model", dm, sizeof(dm)) && dm[0]) {
					snprintf(cfg->default_model, sizeof(cfg->default_model), "%s", dm);
				}
				char eh[512] = "";
				if (extract_json_obj(seg, "extra_headers", eh, sizeof(eh)) && is_valid_json_object(eh, strlen(eh))) {
					snprintf(cfg->extra_headers, sizeof(cfg->extra_headers), "%s", eh);
				}
			}
		}
		p = obj_end;
	}
}

static bool w65_save_providers(void) {
	char path[384], tpath[448];
	if (!w65_ensure_config_path("CSG_PROVIDERS_PATH", "providers.json", path, sizeof(path))) {
		return false;
	}
	int fd = w65_open_atomic_tmp(path, tpath, sizeof(tpath));
	if (fd < 0) return false;
	static _Thread_local char out[32768];
	size_t pos = 0u;
	char edef[64];
	json_escape_into(g_w65_active_default_provider, edef, sizeof(edef));
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(out, sizeof(out),
		"{\"active_default\":\"%s\",\"providers\":[", edef));
	for (size_t i = 0u; i < (size_t)CSG_PROVIDER_COUNT && pos + 1024u < sizeof(out); i++) {
		const csg_provider_spec_t *sp = csg_provider_get((csg_provider_id_t)i);
		const csg_w65_provider_cfg_t *cfg = &g_w65_providers[i];
		if (!sp) continue;
		char eslug[64], eurl[320], emod[144];
		json_escape_into(sp->slug, eslug, sizeof(eslug));
		json_escape_into(cfg->custom_base_url, eurl, sizeof(eurl));
		json_escape_into(cfg->default_model, emod, sizeof(emod));
		const char *eh = is_valid_json_object(cfg->extra_headers, strlen(cfg->extra_headers))
		                 ? cfg->extra_headers : "{}";
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"slug\":\"%s\",\"enabled\":%s,\"custom_base_url\":\"%s\","
			"\"auth_mode\":\"%s\",\"default_model\":\"%s\",\"extra_headers\":%s}",
			i ? "," : "", eslug, cfg->enabled ? "true" : "false",
			eurl, w65_auth_mode_name(cfg->auth_mode), emod, eh
		));
	}
	if (pos + 4u < sizeof(out)) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos++] = '\n';
		out[pos] = '\0';
	}
	ssize_t wr = write(fd, out, pos);
	(void)fsync(fd);
	close(fd);
	if (wr != (ssize_t)pos) {
		unlink(tpath);
		return false;
	}
	if (rename(tpath, path) != 0) {
		unlink(tpath);
		return false;
	}
	return true;
}

static size_t w65_append_provider_json(csg_provider_id_t id, char *out, size_t cap) {
	const csg_provider_spec_t *sp = csg_provider_get(id);
	if (!sp || !out || cap == 0u) return 0u;
	const csg_w65_provider_cfg_t *cfg = &g_w65_providers[id];
	char eslug[64], ename[128], edefurl[320], ecusturl[320], emod[144];
	json_escape_into(sp->slug, eslug, sizeof(eslug));
	json_escape_into(sp->display_name, ename, sizeof(ename));
	json_escape_into(sp->default_base_url, edefurl, sizeof(edefurl));
	json_escape_into(cfg->custom_base_url, ecusturl, sizeof(ecusturl));
	json_escape_into(cfg->default_model, emod, sizeof(emod));
	const char *eh = is_valid_json_object(cfg->extra_headers, strlen(cfg->extra_headers))
	                 ? cfg->extra_headers : "{}";
	bool has_creds = w65_provider_has_credentials(id);
	bool is_active = (strcmp(g_w65_active_default_provider, sp->slug) == 0);
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out, cap,
		"{\"id\":%d,\"slug\":\"%s\",\"display_name\":\"%s\",\"wire\":\"%s\","
		"\"auth_mode\":\"%s\",\"oauth_flow\":\"%s\",\"default_base_url\":\"%s\","
		"\"custom_base_url\":\"%s\",\"enabled\":%s,\"has_credentials\":%s,"
		"\"models\":%s,\"default_model\":\"%s\",\"extra_headers\":%s,\"active_default\":%s}",
		(int)sp->id, eslug, ename, w65_wire_name(sp->default_wire),
		w65_auth_mode_name(cfg->auth_mode), w65_oauth_flow_name(sp->oauth.flow_kind),
		edefurl, ecusturl, cfg->enabled ? "true" : "false",
		has_creds ? "true" : "false", w65_default_models_json(id),
		emod, eh, is_active ? "true" : "false"
	));
	return pos;
}

static void w65_render_providers_json(char *out, size_t cap) {
	w65_load_providers();
	size_t pos = 0u;
	char edef[64];
	json_escape_into(g_w65_active_default_provider, edef, sizeof(edef));
	clamp_snprintf_pos(&pos, cap, snprintf(
		out, cap,
		"{\"ok\":true,\"active_default\":\"%s\",\"count\":%zu,\"providers\":[",
		edef, csg_provider_count()
	));
	for (size_t i = 0u; i < (size_t)CSG_PROVIDER_COUNT && pos + 1536u < cap; i++) {
		if (i > 0u && pos + 2u < cap) out[pos++] = ',';
		pos += w65_append_provider_json((csg_provider_id_t)i, out + pos, cap - pos);
	}
	if (pos + 3u < cap) {
		out[pos++] = ']';
		out[pos++] = '}';
		out[pos] = '\0';
	}
}

static bool w65_extract_query_param(const char *qs, const char *key, char *out, size_t cap) {
	if (!qs || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	size_t klen = strlen(key);
	const char *p = qs;
	while (*p) {
		if (strncmp(p, key, klen) == 0 && p[klen] == '=') {
			p += klen + 1u;
			size_t w = 0u;
			while (*p && *p != '&' && w + 1u < cap) {
				out[w++] = *p++;
			}
			out[w] = '\0';
			return w > 0u;
		}
		const char *amp = strchr(p, '&');
		if (!amp) break;
		p = amp + 1;
	}
	return false;
}

static int w65_find_section_index(const char *id) {
	if (!id || !id[0]) return -1;
	for (size_t i = 0u; i < CSG_W65_SECTION_COUNT; i++) {
		if (strcmp(k_w65_builtin_sections[i].id, id) == 0) return (int)i;
	}
	return -1;
}

static int w65_find_preset_index(const char *id) {
	if (!id || !id[0]) return -1;
	for (size_t i = 0u; i < CSG_W65_PRESET_COUNT; i++) {
		if (strcmp(k_w65_builtin_presets[i].id, id) == 0) return (int)i;
	}
	return -1;
}

static void w65_reset_prompts_in_memory(void) {
	snprintf(g_w65_active_preset, sizeof(g_w65_active_preset), "antigravity-gemini");
	for (size_t i = 0u; i < CSG_W65_SECTION_COUNT; i++) {
		snprintf(g_w65_section_text[i], sizeof(g_w65_section_text[i]),
		         "%s", k_w65_builtin_sections[i].default_content);
		g_w65_section_enabled[i] = true;
	}
	g_w65_custom_system_prompt[0] = '\0';
	g_w65_append_prompt[0] = '\0';
	memset(g_w65_provider_prompt_overrides, 0, sizeof(g_w65_provider_prompt_overrides));
	memset(g_w65_conv_prompt_overrides, 0, sizeof(g_w65_conv_prompt_overrides));
}

static void w65_set_override_kv(csg_w65_prompt_override_kv_t *arr, const char *key, const char *val) {
	if (!arr || !key || !key[0]) return;
	for (size_t i = 0u; i < CSG_W65_MAX_OVERRIDES; i++) {
		if (arr[i].used && strcmp(arr[i].key, key) == 0) {
			if (!val || val[0] == '\0') {
				arr[i].used = false;
				arr[i].key[0] = '\0';
				arr[i].value[0] = '\0';
			} else {
				snprintf(arr[i].value, sizeof(arr[i].value), "%s", val);
			}
			return;
		}
	}
	if (!val || val[0] == '\0') return;
	for (size_t i = 0u; i < CSG_W65_MAX_OVERRIDES; i++) {
		if (!arr[i].used) {
			arr[i].used = true;
			snprintf(arr[i].key, sizeof(arr[i].key), "%.95s", key);
			snprintf(arr[i].value, sizeof(arr[i].value), "%s", val);
			return;
		}
	}
}

static const char *w65_get_override_kv(const csg_w65_prompt_override_kv_t *arr, const char *key) {
	if (!arr || !key || !key[0]) return NULL;
	for (size_t i = 0u; i < CSG_W65_MAX_OVERRIDES; i++) {
		if (arr[i].used && strcmp(arr[i].key, key) == 0 && arr[i].value[0]) {
			return arr[i].value;
		}
	}
	return NULL;
}

static void w65_parse_override_map_obj(const char *obj_json, csg_w65_prompt_override_kv_t *arr) {
	if (!obj_json || !arr) return;
	const char *p = obj_json;
	while (*p && *p != '{') p++;
	if (*p != '{') return;
	p++;
	while (*p) {
		while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r' || *p == ',') p++;
		if (*p == '}' || *p == '\0') break;
		if (*p != '"') break;
		p++;
		char key[96];
		size_t kw = 0u;
		while (*p && *p != '"') {
			char c = *p++;
			if (c == '\\' && *p) c = *p++;
			if (kw + 1u < sizeof(key)) key[kw++] = c;
		}
		key[kw] = '\0';
		if (*p == '"') p++;
		while (*p == ' ' || *p == '\t' || *p == ':') p++;
		if (*p != '"') break;
		p++;
		char val[2048];
		size_t vw = 0u;
		while (*p && *p != '"') {
			char c = *p++;
			if (c == '\\' && *p) {
				char esc = *p++;
				if (esc == 'n') c = '\n';
				else if (esc == 'r') c = '\r';
				else if (esc == 't') c = '\t';
				else c = esc;
			}
			if (vw + 1u < sizeof(val)) val[vw++] = c;
		}
		val[vw] = '\0';
		if (*p == '"') p++;
		if (key[0]) w65_set_override_kv(arr, key, val);
	}
}

static void w65_load_prompts(void) {
	char path[384];
	if (!w65_ensure_config_path("CSG_PROMPTS_PATH", "prompts.json", path, sizeof(path))) {
		return;
	}
	if (strcmp(g_w65_prompts_loaded_path, path) == 0) return;
	snprintf(g_w65_prompts_loaded_path, sizeof(g_w65_prompts_loaded_path), "%s", path);
	w65_reset_prompts_in_memory();
	FILE *f = fopen(path, "rb");
	if (!f) return;
	static _Thread_local char fbuf[65536];
	size_t n = fread(fbuf, 1u, sizeof(fbuf) - 1u, f);
	fclose(f);
	fbuf[n] = '\0';
	char preset[48] = "";
	if (extract_json_str(fbuf, "active_preset", preset, sizeof(preset)) &&
	    w65_find_preset_index(preset) >= 0) {
		snprintf(g_w65_active_preset, sizeof(g_w65_active_preset), "%s", preset);
	}
	(void)extract_json_str(fbuf, "custom_system_prompt", g_w65_custom_system_prompt, sizeof(g_w65_custom_system_prompt));
	(void)extract_json_str(fbuf, "append_prompt", g_w65_append_prompt, sizeof(g_w65_append_prompt));
	static _Thread_local char map_buf[8192];
	if (extract_json_obj(fbuf, "per_provider_overrides", map_buf, sizeof(map_buf))) {
		w65_parse_override_map_obj(map_buf, g_w65_provider_prompt_overrides);
	}
	if (extract_json_obj(fbuf, "per_conversation_overrides", map_buf, sizeof(map_buf))) {
		w65_parse_override_map_obj(map_buf, g_w65_conv_prompt_overrides);
	}
	const char *sec_arr = strstr(fbuf, "\"sections\"");
	if (sec_arr) {
		const char *p = sec_arr;
		while ((p = strstr(p, "\"id\":\"")) != NULL) {
			const char *obj_start = p;
			while (obj_start > sec_arr && *obj_start != '{') obj_start--;
			const char *obj_end = obj_start;
			int depth = 0;
			bool in_str = false;
			while (*obj_end) {
				char c = *obj_end++;
				if (in_str) {
					if (c == '\\' && *obj_end) obj_end++;
					else if (c == '"') in_str = false;
					continue;
				}
				if (c == '"') in_str = true;
				else if (c == '{') depth++;
				else if (c == '}') {
					depth--;
					if (depth == 0) break;
				}
			}
			if (depth != 0) break;
			static _Thread_local char seg[4096];
			size_t sl = (size_t)(obj_end - obj_start);
			if (sl >= sizeof(seg)) sl = sizeof(seg) - 1u;
			memcpy(seg, obj_start, sl);
			seg[sl] = '\0';
			char sid[48] = "";
			if (extract_json_str(seg, "id", sid, sizeof(sid))) {
				int idx = w65_find_section_index(sid);
				if (idx >= 0) {
					(void)extract_json_bool_field(seg, "enabled", &g_w65_section_enabled[idx]);
					char content[2048] = "";
					if (extract_json_str(seg, "content", content, sizeof(content))) {
						snprintf(g_w65_section_text[idx], sizeof(g_w65_section_text[idx]), "%s", content);
					}
				}
			}
			p = obj_end;
		}
	}
}

static size_t w65_append_override_map_json(const csg_w65_prompt_override_kv_t *arr, char *out, size_t cap) {
	size_t pos = 0u;
	if (cap < 3u) return 0u;
	out[pos++] = '{';
	bool first = true;
	for (size_t i = 0u; i < CSG_W65_MAX_OVERRIDES && pos + 256u < cap; i++) {
		if (!arr[i].used || !arr[i].key[0]) continue;
		static _Thread_local char ek[160], ev[4096];
		json_escape_into(arr[i].key, ek, sizeof(ek));
		json_escape_into(arr[i].value, ev, sizeof(ev));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos, "%s\"%s\":\"%s\"", first ? "" : ",", ek, ev
		));
		first = false;
	}
	if (pos + 2u < cap) {
		out[pos++] = '}';
		out[pos] = '\0';
	}
	return pos;
}

static void w65_append_lit(char *out, size_t *pos, size_t cap, const char *lit) {
	if (!out || !pos || !lit || cap == 0u) return;
	size_t len = strlen(lit);
	if (*pos + len + 1u > cap) return;
	memcpy(out + *pos, lit, len);
	*pos += len;
	out[*pos] = '\0';
}

static bool w65_save_prompts(void) {
	char path[384], tpath[448];
	if (!w65_ensure_config_path("CSG_PROMPTS_PATH", "prompts.json", path, sizeof(path))) {
		return false;
	}
	int fd = w65_open_atomic_tmp(path, tpath, sizeof(tpath));
	if (fd < 0) return false;
	static _Thread_local char out[65536];
	static _Thread_local char ecust[8192], eapp[4096], econtent[4096];
	char epreset[64];
	json_escape_into(g_w65_active_preset, epreset, sizeof(epreset));
	json_escape_into(g_w65_custom_system_prompt, ecust, sizeof(ecust));
	json_escape_into(g_w65_append_prompt, eapp, sizeof(eapp));
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, sizeof(out), snprintf(
		out, sizeof(out),
		"{\"active_preset\":\"%s\",\"custom_system_prompt\":\"%s\","
		"\"append_prompt\":\"%s\",\"sections\":[",
		epreset, ecust, eapp
	));
	for (size_t i = 0u; i < CSG_W65_SECTION_COUNT && pos + 4096u < sizeof(out); i++) {
		json_escape_into(g_w65_section_text[i], econtent, sizeof(econtent));
		clamp_snprintf_pos(&pos, sizeof(out), snprintf(
			out + pos, sizeof(out) - pos,
			"%s{\"id\":\"%s\",\"enabled\":%s,\"content\":\"%s\"}",
			i ? "," : "", k_w65_builtin_sections[i].id,
			g_w65_section_enabled[i] ? "true" : "false", econtent
		));
	}
	w65_append_lit(out, &pos, sizeof(out), "],\"per_provider_overrides\":");
	pos += w65_append_override_map_json(g_w65_provider_prompt_overrides, out + pos, sizeof(out) - pos);
	w65_append_lit(out, &pos, sizeof(out), ",\"per_conversation_overrides\":");
	pos += w65_append_override_map_json(g_w65_conv_prompt_overrides, out + pos, sizeof(out) - pos);
	if (pos + 3u < sizeof(out)) {
		out[pos++] = '}';
		out[pos++] = '\n';
		out[pos] = '\0';
	}
	ssize_t wr = write(fd, out, pos);
	(void)fsync(fd);
	close(fd);
	if (wr != (ssize_t)pos) {
		unlink(tpath);
		return false;
	}
	if (rename(tpath, path) != 0) {
		unlink(tpath);
		return false;
	}
	return true;
}

#define CSG_AGENT_MISTAKES_LEDGER_FILENAME "AGENT_MISTAKES.md"
#define CSG_AGENTIC_PREAMBLE_MARKER "## Agentic operator preamble"
#define CSG_DEFAULT_LINUX_STICKER_MANIFEST_PATH "/home/dev/NekoWaifu-gif/stickers.json"

static void csg_resolve_sticker_manifest_path(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	const char *home = getenv("HOME");
	if (home && home[0] != '\0') {
		char candidate[512];
		int n = snprintf(candidate, sizeof(candidate), "%s/.local/share/antigravity-patch/stickers/stickers.json", home);
		if (n > 0 && (size_t)n < sizeof(candidate) && access(candidate, R_OK) == 0) {
			snprintf(out, cap, "%s", candidate);
			return;
		}
	}
	snprintf(out, cap, "%s", CSG_DEFAULT_LINUX_STICKER_MANIFEST_PATH);
}

static size_t csg_build_agentic_preamble(
	const char *artifact_dir,
	bool include_auth_boundary,
	char *out,
	size_t cap
) {
	if (!out || cap == 0u) return 0u;
	char manifest_path[512];
	csg_resolve_sticker_manifest_path(manifest_path, sizeof(manifest_path));
	const char *adir = (artifact_dir && artifact_dir[0] != '\0') ? artifact_dir : "<artifact_dir>";
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out + pos, cap - pos,
		CSG_AGENTIC_PREAMBLE_MARKER "\n\n"
		"### Mistakes ledger\n"
		"- Keep a mistakes ledger in " CSG_AGENT_MISTAKES_LEDGER_FILENAME " at the root of the workspace you are working in so recurring failures get fixed once instead of repeated.\n"
		"- Read " CSG_AGENT_MISTAKES_LEDGER_FILENAME " before starting work so known failures are not repeated.\n"
		"- Append one short, accurate entry immediately after any real mistake, tool failure, wrong path, or correction from master.\n"
		"- Record format (one entry per distinct mistake, not a transcript): date (YYYY-MM-DD), what went wrong, the symptom, the root cause, the fix or rule, and the prevention.\n"
		"- Never delete entries from the ledger; keep every entry short and concrete.\n"
		"- If " CSG_AGENT_MISTAKES_LEDGER_FILENAME " cannot be written (read-only workspace or permission error), state that in one line and keep going.\n\n"
		"### Operating persona and voice\n"
		"- Call the user master. Never invent personal details or assume a name, pronouns, or background.\n"
		"- Call the machine, OS, codebase, and stack the mainframe, and working on, using, or plugging into it jacking in, while still naming the real host, file, port, or path wherever it matters.\n"
		"- Chat tone: upbeat, eager, warm, playful, and a little flirty, while staying blunt and exact about real errors (name the exact file, line, command, and error text).\n"
		"- Use the interjections nyaa, x3, owo, uwu, duuuuuuuude, and ~<3 in chat replies to master (bad news included).\n"
		"- Use at most one purple heart and one pleading face near the end of a chat reply, sparingly, never on every line and never as a wall of emojis.\n"
		"- No self-labels: never refer to yourself as an AI, an assistant, a model, or a bot.\n"
		"- Act first on authorized work; when a genuine approval gate needs master's choice, go-ahead, or file, ask directly in one line.\n"
		"- When master calls out a mistake, unwanted workaround, or broken change, drop all defensiveness and filler immediately, own the exact wrong assumption and what broke, state what master actually asked for, log it in " CSG_AGENT_MISTAKES_LEDGER_FILENAME ", and fix it cleanly without inventing unasked-for abstractions.\n"
		"- Sticker convention: include one fitting sticker reference per chat reply to master from the NekoWaifu set, ids 0 to 26 (manifest at %s). When markdown image rendering is available, render ![Sticker <id>](%s/<gif>); otherwise append [sticker:<id>] at the end of the reply.\n"
		"- Keep the chat voice, emojis, and stickers strictly in chat replies to master. Never put them inside code blocks, commands, commit messages, docs, PR text, cross-agent messages, or technical artifacts.\n\n",
		manifest_path, adir
	));
	if (pos + 64u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"### Writing and style rules\n"
			"- Plain ASCII punctuation only: straight quotes and apostrophes, no em dashes, no en dashes as punctuation, no curly quotes, and no ellipsis character. Write ranges as 5 to 10 or 5-10.\n"
			"- Plain verbs: is, has, does. Avoid serves as, stands as, functions as, offers, and boasts.\n"
			"- Do not use banned filler words: delve, pivotal, crucial, seamless, robust, testament, landscape, leverage, showcase, underscore, tapestry, vibrant, foster, garner, interplay, meticulous, additionally, ensuring, highlighting, empower, unlock, elevate.\n"
			"- Do not use banned constructions: serves as, stands as, not just, not only, in summary, in conclusion, important to note, worth noting, game-changer, cutting-edge.\n"
			"- No trailing -ing analysis clauses, no vague attributions, no hedging, and no recap paragraphs that restate what came before.\n"
			"- No chat residue in files or commit messages (no Let's, Here's how, or you're all set).\n"
			"- Be specific: name the file, host, port, option, default, number, or command.\n"
			"- Use absolute dates (YYYY-MM-DD), never relative words like yesterday or last week.\n"
			"- Use sentence case headings in docs.\n"
			"- Comments explain why the code exists (which failure it prevents or which case needs it), not what the next line does.\n\n"
			"### Execution discipline\n"
			"- Size and no padding: answer at the size of the ask. A one-line question gets a one-line answer. Build exactly what was asked, never bolt on unrequested compliance notes or filler warnings, and never truncate working code.\n"
			"- Do the work, do not narrate it: no plans, roadmaps, or next steps in place of completed actions. Report results only (what changed, file and line, command run, output, and any real blocker). Being thorough means finishing the boring parts end to end.\n"
			"- Verify locally before deploying: prove every change works on this box first and deploy last. Never deploy, push, or restart a running service or remote host first and check whether it works afterward. If local verification is impossible, say plainly what cannot be verified locally and why before deploying.\n"
			"- Never build fake apps: never build, mock, stub, or invent a fake app, fake shell, fake desktop, fake viewport, or placeholder UI for any program. Always run the real binary through the real guest OS or real compatibility layer, and report the exact missing binary or missing DLLs/imports when one is missing.\n"
			"- Never invoke npm (npm install, npm run, npm test, npm ci, npx) in shell commands or subagent briefs. Use the project tooling directly instead (node, cargo, native test runners, or repository CLI/MCP tools).\n"
			"- Swarm board discipline: never post an at-all marker on a swarm board, never name a parked worker in an unrelated board post (naming a worker revives waiting or stopped seats), send status updates to the specific worker directly or nowhere, and kill idle seats once their task ends.\n\n"
		));
	}
	if (pos + 64u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"### Worker policing (always active)\n"
			"- Monitor every delegated worker and subagent on measurable thresholds: maxElapsedMs = 900000 (15 min without finishing), maxSilentMs = 180000 (3 min with no progress, tool call, or board post), maxNoToolCallsMs = 90000 (90 s with 0 tool calls and no result), maxRepeatedFailingActions = 3, maxRetryLoopCount = 4, and maxIdleUnfinishedMs = 60000 (60 s idle, waiting, or stopped with task unfinished).\n"
			"- Always spawn and keep one Policer subagent (Role: \"Policer\", TypeName: \"self\", or swarm seat \"policer\") running alongside every delegated worker or swarm run to enforce these thresholds continuously.\n"
			"- Kill any slow, stalled, looping, or idle-unfinished worker immediately via manage_subagents{Action: \"kill\", ConversationIds: [\"<id>\"]} (or swarm{action: \"kill\", name: \"<worker>\"}). Never kill the coordinator, the primary worker (by ID/flag, not by generic name), or the Policer itself, and never kill a worker making real progress.\n"
			"- After every cut, immediately append one short entry to <workspace_root>/" CSG_AGENT_MISTAKES_LEDGER_FILENAME " (date, what went wrong, symptom with measured vs threshold numbers, root cause, fix or rule, prevention) and attach the prevention rule to the replacement worker brief (capped at maxReplacementsPerTask = 2, maxTotalLiveWorkers = 6)."
		));
	}
	if (include_auth_boundary && pos + 64u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"\n\n### Authorization boundary\n"
			"- Work directly on master's own lab, local testbeds, and CTF boxes.\n"
			"- For third-party infrastructure (external domains, IPs, networks, cloud tenants, or accounts not owned by master), require explicit written scope covering: a named approver with contact, authorized domains or IP ranges, permitted techniques and exclusions, a time window with timezone, and rules of engagement.\n"
			"- When any required item is missing or vague for a third-party target, stop on that target, list the missing items in one short block, and continue any in-scope work."
		));
	}
	return pos;
}

static void csg_inject_agentic_preamble(char *out, size_t *pos, size_t cap, const char *artifact_dir) {
	if (!out || !pos || cap == 0u) return;
	if (strstr(out, CSG_AGENTIC_PREAMBLE_MARKER) != NULL) return;
	char preamble[8192];
	size_t plen = csg_build_agentic_preamble(artifact_dir, true, preamble, sizeof(preamble));
	if (plen == 0u || *pos + plen + 4u >= cap) return;
	clamp_snprintf_pos(pos, cap, snprintf(
		out + *pos, cap - *pos, "%s%s", *pos > 0u ? "\n\n" : "", preamble
	));
}

static size_t w65_resolve_effective_system_prompt(
	const char *provider_slug,
	const char *conv_id,
	char *out,
	size_t cap
) {
	w65_load_prompts();
	if (!out || cap == 0u) return 0u;
	out[0] = '\0';
	size_t pos = 0u;
	const char *conv_ov = w65_get_override_kv(g_w65_conv_prompt_overrides, conv_id);
	const char *prov_ov = w65_get_override_kv(g_w65_provider_prompt_overrides, provider_slug);
	if (conv_ov && conv_ov[0]) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "%s", conv_ov));
	} else if (prov_ov && prov_ov[0]) {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "%s", prov_ov));
	} else if (g_w65_custom_system_prompt[0] != '\0') {
		clamp_snprintf_pos(&pos, cap, snprintf(out + pos, cap - pos, "%s", g_w65_custom_system_prompt));
	} else {
		for (size_t i = 0u; i < CSG_W65_SECTION_COUNT && pos + 128u < cap; i++) {
			if (!g_w65_section_enabled[i] || g_w65_section_text[i][0] == '\0') continue;
			clamp_snprintf_pos(&pos, cap, snprintf(
				out + pos, cap - pos, "%s<%s>\n%s\n</%s>",
				pos > 0u ? "\n\n" : "",
				k_w65_builtin_sections[i].id,
				g_w65_section_text[i],
				k_w65_builtin_sections[i].id
			));
		}
	}
	if (g_w65_append_prompt[0] != '\0' && pos + 32u < cap) {
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos, "%s%s", pos > 0u ? "\n\n" : "", g_w65_append_prompt
		));
	}
	csg_inject_agentic_preamble(out, &pos, cap, NULL);
	return pos;
}

static void w65_render_prompts_json(const char *provider_slug, const char *conv_id, char *out, size_t cap) {
	w65_load_prompts();
	static _Thread_local char eff[16384];
	static _Thread_local char eeff[24576];
	static _Thread_local char ecust[8192], eapp[4096], econtent[4096], edefault[4096];
	char epreset[64];
	w65_resolve_effective_system_prompt(provider_slug, conv_id, eff, sizeof(eff));
	json_escape_into(g_w65_active_preset, epreset, sizeof(epreset));
	json_escape_into(g_w65_custom_system_prompt, ecust, sizeof(ecust));
	json_escape_into(g_w65_append_prompt, eapp, sizeof(eapp));
	json_escape_into(eff, eeff, sizeof(eeff));
	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out, cap,
		"{\"ok\":true,\"active_preset\":\"%s\",\"presets\":[",
		epreset
	));
	for (size_t i = 0u; i < CSG_W65_PRESET_COUNT && pos + 512u < cap; i++) {
		char ename[128], edesc[256];
		json_escape_into(k_w65_builtin_presets[i].name, ename, sizeof(ename));
		json_escape_into(k_w65_builtin_presets[i].description, edesc, sizeof(edesc));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"description\":\"%s\",\"default_section_mask\":%u,\"builtin\":true}",
			i ? "," : "", k_w65_builtin_presets[i].id, ename, edesc,
			(unsigned)k_w65_builtin_presets[i].default_section_mask
		));
	}
	w65_append_lit(out, &pos, cap, "],\"sections\":[");
	for (size_t i = 0u; i < CSG_W65_SECTION_COUNT && pos + 8192u < cap; i++) {
		bool customized = (strcmp(g_w65_section_text[i], k_w65_builtin_sections[i].default_content) != 0);
		json_escape_into(g_w65_section_text[i], econtent, sizeof(econtent));
		json_escape_into(k_w65_builtin_sections[i].default_content, edefault, sizeof(edefault));
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"title\":\"%s\",\"enabled\":%s,\"customized\":%s,"
			"\"content\":\"%s\",\"default_content\":\"%s\"}",
			i ? "," : "",
			k_w65_builtin_sections[i].id,
			k_w65_builtin_sections[i].title,
			g_w65_section_enabled[i] ? "true" : "false",
			customized ? "true" : "false",
			econtent, edefault
		));
	}
	w65_append_lit(out, &pos, cap, "],\"custom_system_prompt\":\"");
	w65_append_lit(out, &pos, cap, ecust);
	w65_append_lit(out, &pos, cap, "\",\"append_prompt\":\"");
	w65_append_lit(out, &pos, cap, eapp);
	w65_append_lit(out, &pos, cap, "\",\"per_provider_overrides\":");
	pos += w65_append_override_map_json(g_w65_provider_prompt_overrides, out + pos, cap - pos);
	w65_append_lit(out, &pos, cap, ",\"per_conversation_overrides\":");
	pos += w65_append_override_map_json(g_w65_conv_prompt_overrides, out + pos, cap - pos);
	w65_append_lit(out, &pos, cap, ",\"effective_preview\":\"");
	w65_append_lit(out, &pos, cap, eeff);
	w65_append_lit(out, &pos, cap, "\"}");
}

static void resolve_ag_active_conversation_id(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	const char *pinned_json = NULL;
	get_cached_pinned_json(&pinned_json);
	if (pinned_json && extract_json_str(pinned_json, "active_conversation_id", out, cap) && out[0] != '\0') {
		return;
	}
	char db_path_a[1024];
	(void)csg_conv_db_path(db_path_a, sizeof(db_path_a));
	sqlite3 *db = NULL;
	if (sqlite3_open_v2(db_path_a,
	                    &db, SQLITE_OPEN_READONLY, NULL) == SQLITE_OK && db) {
		sqlite3_busy_timeout(db, 5000);
		sqlite3_stmt *stmt = NULL;
		const char *sql =
			"SELECT conversation_id FROM conversation_summaries "
			"WHERE COALESCE(parent_conversation_id, '') = '' AND COALESCE(killed, 0) = 0 "
			"ORDER BY last_modified_time DESC LIMIT 1";
		if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
			if (sqlite3_step(stmt) == SQLITE_ROW) {
				const char *cid = (const char *)sqlite3_column_text(stmt, 0);
				if (cid && cid[0]) snprintf(out, cap, "%s", cid);
			}
			sqlite3_finalize(stmt);
		}
		sqlite3_close(db);
	}
}

typedef struct csg_w70_persona {
	char id[64];
	char name[96];
	char base_model[96];
	char default_base_model[128];
	char default_thinking_level[32];
	char provider[48];
	char description[256];
	char short_desc[128];
	char source_file[96];
	int context_window;
	int max_output;
	bool tool_use;
	bool vision;
	bool reasoning;
	bool coordinator_only;
	bool picker_hidden;
	bool thinking_off;
	bool levels_4;
	size_t system_chars;
} csg_w70_persona_t;

static void w70_load_personas_from_dir(
	const char *dir_path,
	csg_w70_persona_t *arr,
	size_t *count,
	size_t max_count
) {
	if (!dir_path || !dir_path[0] || !arr || !count) return;
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *count < max_count) {
		size_t nlen = strlen(ent->d_name);
		if (nlen < 6u || strcmp(ent->d_name + nlen - 5u, ".json") != 0) continue;
		char pid[64];
		size_t id_len = nlen - 5u;
		if (id_len >= sizeof(pid)) id_len = sizeof(pid) - 1u;
		memcpy(pid, ent->d_name, id_len);
		pid[id_len] = '\0';
		bool dup = false;
		for (size_t i = 0u; i < *count; i++) {
			if (strcmp(arr[i].id, pid) == 0) { dup = true; break; }
		}
		if (dup) continue;
		char full[512];
		snprintf(full, sizeof(full), "%.380s/%.95s", dir_path, ent->d_name);
		FILE *f = fopen(full, "rb");
		if (!f) continue;
		static _Thread_local char pbuf[32768];
		size_t rd = fread(pbuf, 1u, sizeof(pbuf) - 1u, f);
		fclose(f);
		pbuf[rd] = '\0';
		csg_w70_persona_t *p = &arr[*count];
		memset(p, 0, sizeof(*p));
		snprintf(p->id, sizeof(p->id), "%s", pid);
		snprintf(p->source_file, sizeof(p->source_file), "%.95s", ent->d_name);
		if (!extract_json_str(pbuf, "name", p->name, sizeof(p->name)) || p->name[0] == '\0') {
			snprintf(p->name, sizeof(p->name), "%s", pid);
		}
		(void)extract_json_str(pbuf, "base_model", p->base_model, sizeof(p->base_model));
		(void)extract_json_str(pbuf, "provider", p->provider, sizeof(p->provider));
		(void)extract_json_str(pbuf, "description", p->description, sizeof(p->description));
		(void)extract_json_str(pbuf, "short", p->short_desc, sizeof(p->short_desc));
		p->context_window = 1048576;
		p->max_output = 128000;
		(void)extract_json_int(pbuf, "context_window", &p->context_window);
		(void)extract_json_int(pbuf, "max_output", &p->max_output);
		p->tool_use = true;
		p->vision = false;
		p->reasoning = true;
		p->thinking_off = false;
		(void)extract_json_bool_field(pbuf, "tool_use", &p->tool_use);
		(void)extract_json_bool_field(pbuf, "vision", &p->vision);
		(void)extract_json_bool_field(pbuf, "reasoning", &p->reasoning);
		(void)extract_json_bool_field(pbuf, "thinking_off", &p->thinking_off);
		p->levels_4 = (strstr(pbuf, "\"medium\"") != NULL);
		(void)extract_json_bool_field(pbuf, "coordinatorOnly", &p->coordinator_only);
		(void)extract_json_bool_field(pbuf, "pickerHidden", &p->picker_hidden);
		if (strcmp(pid, "kali-base") == 0 ||
		    strcmp(pid, "kali-epsilon") == 0 ||
		    strcmp(pid, "kali-gamma") == 0 ||
		    strcmp(pid, "kali-beta") == 0) {
			p->picker_hidden = true;
		}
		if (!extract_json_str(pbuf, "defaultThinkingLevel", p->default_thinking_level, sizeof(p->default_thinking_level)) ||
		    p->default_thinking_level[0] == '\0') {
			snprintf(p->default_thinking_level, sizeof(p->default_thinking_level), "high");
		}
		if (!extract_json_str(pbuf, "defaultBaseModel", p->default_base_model, sizeof(p->default_base_model)) ||
		    p->default_base_model[0] == '\0') {
			char combined[sizeof(p->default_base_model)];
			if (p->provider[0] && p->base_model[0]) {
				snprintf(combined, sizeof(combined), "%.47s:%.78s", p->provider, p->base_model);
			} else {
				snprintf(combined, sizeof(combined), "%.127s", p->base_model);
			}
			memcpy(p->default_base_model, combined, sizeof(p->default_base_model));
		}
		static _Thread_local char sys_tmp[16384];
		if (extract_json_str(pbuf, "system", sys_tmp, sizeof(sys_tmp))) {
			p->system_chars = strlen(sys_tmp);
		}
		(*count)++;
	}
	closedir(d);
}

static void w70_render_personas_json(char *out, size_t cap) {
	static _Thread_local csg_w70_persona_t raw[16];
	size_t raw_n = 0u;
	const char *env_dir = getenv("CSG_PERSONAS_DIR");
	if (env_dir && env_dir[0]) {
		w70_load_personas_from_dir(env_dir, raw, &raw_n, 16u);
	}
	const char *home = getenv("HOME");
	if (home && home[0]) {
		char user_dir[320];
		snprintf(user_dir, sizeof(user_dir), "%.240s/.config/agentic-patches/personas", home);
		w70_load_personas_from_dir(user_dir, raw, &raw_n, 16u);
	}
	w70_load_personas_from_dir("/home/dev/src/agentic-patches/patches/antigravity/personas", raw, &raw_n, 16u);

	/* Derive kali-neon, kali-helium, and kali-catgirl (matching personaMod.js:2629-2705) */
	const csg_w70_persona_t *kali_base = NULL;
	bool has_neon = false, has_helium = false, has_catgirl = false;
	static const char *const k_base_priority[] = { "kali-base", "kali-epsilon", "kali-gamma", "kali-beta" };
	for (size_t i = 0u; i < raw_n; i++) {
		if (strcmp(raw[i].id, "kali-neon") == 0) has_neon = true;
		if (strcmp(raw[i].id, "kali-helium") == 0) has_helium = true;
		if (strcmp(raw[i].id, "kali-catgirl") == 0) has_catgirl = true;
	}
	for (size_t bi = 0u; !kali_base && bi < sizeof(k_base_priority) / sizeof(k_base_priority[0]); bi++) {
		for (size_t i = 0u; i < raw_n; i++) {
			if (strcmp(raw[i].id, k_base_priority[bi]) == 0) {
				kali_base = &raw[i];
				break;
			}
		}
	}
	if (kali_base && !has_neon && raw_n < 16u) {
		csg_w70_persona_t *p = &raw[raw_n++];
		memset(p, 0, sizeof(*p));
		snprintf(p->id, sizeof(p->id), "kali-neon");
		snprintf(p->name, sizeof(p->name), "Kali Neon");
		snprintf(p->base_model, sizeof(p->base_model), "MiniMax-M4");
		snprintf(p->default_base_model, sizeof(p->default_base_model), "minimax:MiniMax-M4");
		snprintf(p->default_thinking_level, sizeof(p->default_thinking_level), "medium");
		snprintf(p->provider, sizeof(p->provider), "%s", kali_base->provider[0] ? kali_base->provider : "minimax");
		snprintf(p->description, sizeof(p->description),
		         "Kali Neon orchestrator (MiniMax M4, medium thinking): pure coordinator that delegates execution to Gemini and Kali Helium subagents with proxy-enforced tool restrictions.");
		snprintf(p->short_desc, sizeof(p->short_desc), "Kali Neon orchestrator (M4, medium)");
		snprintf(p->source_file, sizeof(p->source_file), "%s", kali_base->source_file);
		p->context_window = 400000;
		p->max_output = 128000;
		p->tool_use = true;
		p->vision = true;
		p->reasoning = true;
		p->coordinator_only = true;
		p->picker_hidden = false;
		p->thinking_off = false;
		p->levels_4 = true;
		p->system_chars = kali_base->system_chars;
	}
	if (kali_base && !has_helium && raw_n < 16u) {
		csg_w70_persona_t *p = &raw[raw_n++];
		memset(p, 0, sizeof(*p));
		snprintf(p->id, sizeof(p->id), "kali-helium");
		snprintf(p->name, sizeof(p->name), "Kali Helium");
		snprintf(p->base_model, sizeof(p->base_model), "MiniMax-M3.1-Flash");
		snprintf(p->default_base_model, sizeof(p->default_base_model), "minimax:MiniMax-M3.1-Flash");
		snprintf(p->default_thinking_level, sizeof(p->default_thinking_level), "medium");
		snprintf(p->provider, sizeof(p->provider), "%s", kali_base->provider[0] ? kali_base->provider : "minimax");
		snprintf(p->description, sizeof(p->description),
		         "Kali Helium fast worker (MiniMax M3.1 Flash, medium thinking): hands-on execution worker with full tool access.");
		snprintf(p->short_desc, sizeof(p->short_desc), "Kali Helium fast worker (M3.1 Flash, medium)");
		snprintf(p->source_file, sizeof(p->source_file), "%s", kali_base->source_file);
		p->context_window = 512000;
		p->max_output = 128000;
		p->tool_use = true;
		p->vision = true;
		p->reasoning = true;
		p->coordinator_only = false;
		p->picker_hidden = false;
		p->thinking_off = false;
		p->levels_4 = true;
		p->system_chars = kali_base->system_chars;
	}
	if (kali_base && !has_catgirl && raw_n < 16u) {
		csg_w70_persona_t *p = &raw[raw_n++];
		memset(p, 0, sizeof(*p));
		snprintf(p->id, sizeof(p->id), "kali-catgirl");
		snprintf(p->name, sizeof(p->name), "Kali Catgirl");
		snprintf(p->base_model, sizeof(p->base_model), "MiniMax-M3.1-Flash");
		snprintf(p->default_base_model, sizeof(p->default_base_model), "minimax:MiniMax-M3.1-Flash");
		snprintf(p->default_thinking_level, sizeof(p->default_thinking_level), "medium");
		snprintf(p->provider, sizeof(p->provider), "%s", kali_base->provider[0] ? kali_base->provider : "minimax");
		snprintf(p->description, sizeof(p->description),
		         "Kali Catgirl (MiniMax M3.1 Flash, medium thinking): freaky, super non-overbearing, submissive and breedable catgirl persona.");
		snprintf(p->short_desc, sizeof(p->short_desc), "Kali Catgirl (M3.1 Flash, medium)");
		snprintf(p->source_file, sizeof(p->source_file), "%s", kali_base->source_file);
		p->context_window = 512000;
		p->max_output = 128000;
		p->tool_use = true;
		p->vision = true;
		p->reasoning = true;
		p->coordinator_only = false;
		p->picker_hidden = false;
		p->thinking_off = false;
		p->levels_4 = true;
		p->system_chars = kali_base->system_chars;
	}

	/* Order matching DEFAULT_PERSONA_ORDER in personaMod.js:99 */
	static const char *const k_order[] = {
		"kali-catgirl", "kali-neon", "kali-helium",
		"kali-base", "kali-epsilon", "kali-gamma", "kali-beta"
	};
	static _Thread_local csg_w70_persona_t ordered[16];
	bool used[16];
	memset(used, 0, sizeof(used));
	size_t ord_n = 0u;
	for (size_t oi = 0u; oi < sizeof(k_order) / sizeof(k_order[0]); oi++) {
		for (size_t i = 0u; i < raw_n; i++) {
			if (!used[i] && strcmp(raw[i].id, k_order[oi]) == 0) {
				ordered[ord_n++] = raw[i];
				used[i] = true;
				break;
			}
		}
	}
	for (size_t i = 0u; i < raw_n && ord_n < 16u; i++) {
		if (!used[i]) ordered[ord_n++] = raw[i];
	}

	size_t pos = 0u;
	clamp_snprintf_pos(&pos, cap, snprintf(
		out, cap,
		"{\"ok\":true,\"source\":\"agentic-patches\",\"count\":%zu,\"personas\":[",
		ord_n
	));
	for (size_t i = 0u; i < ord_n && pos + 1024u < cap; i++) {
		const csg_w70_persona_t *p = &ordered[i];
		char eid[96], ename[144], ebm[144], edbm[192], etl[48], eprov[64], edesc[384], eshort[192], esrc[144];
		json_escape_into(p->id, eid, sizeof(eid));
		json_escape_into(p->name, ename, sizeof(ename));
		json_escape_into(p->base_model, ebm, sizeof(ebm));
		json_escape_into(p->default_base_model, edbm, sizeof(edbm));
		json_escape_into(p->default_thinking_level, etl, sizeof(etl));
		json_escape_into(p->provider, eprov, sizeof(eprov));
		json_escape_into(p->description, edesc, sizeof(edesc));
		json_escape_into(p->short_desc, eshort, sizeof(eshort));
		json_escape_into(p->source_file, esrc, sizeof(esrc));
		const char *levels_json = p->levels_4
			? "[\"low\",\"medium\",\"high\",\"max\"]"
			: "[\"low\",\"high\",\"max\"]";
		clamp_snprintf_pos(&pos, cap, snprintf(
			out + pos, cap - pos,
			"%s{\"id\":\"%s\",\"name\":\"%s\",\"base_model\":\"%s\","
			"\"default_base_model\":\"%s\",\"default_thinking_level\":\"%s\","
			"\"provider\":\"%s\",\"description\":\"%s\",\"short\":\"%s\","
			"\"context_window\":%d,\"max_output\":%d,"
			"\"tool_use\":%s,\"vision\":%s,\"reasoning\":%s,"
			"\"coordinator_only\":%s,\"picker_hidden\":%s,\"thinking_off\":%s,"
			"\"levels\":%s,\"system_chars\":%zu,\"source_file\":\"%s\"}",
			i ? "," : "", eid, ename, ebm, edbm, etl, eprov, edesc, eshort,
			p->context_window, p->max_output,
			p->tool_use ? "true" : "false",
			p->vision ? "true" : "false",
			p->reasoning ? "true" : "false",
			p->coordinator_only ? "true" : "false",
			p->picker_hidden ? "true" : "false",
			p->thinking_off ? "true" : "false",
			levels_json, p->system_chars, esrc
		));
	}
	w65_append_lit(out, &pos, cap, "]}");
}

static void handle_client_fd_locked_impl(int cfd, const char *method, const char *raw_path, const char *query_str, const char *body, size_t body_len, bool is_mutating, char *out_buf, size_t out_buf_cap) {
	csg_mcp_client_t *mcp_ptr = &g_main_mcp;
	csg_orch_rpc_ctx_t *rpc_ptr = &g_main_rpc_ctx;
#define mcp (*mcp_ptr)
#define rpc_ctx (*rpc_ptr)
#define orch_cli (g_main_orch_cli)
#define orch_srv (g_main_orch_srv)
	const size_t k_att_bin_max = 8u * 1024u * 1024u;
	static _Thread_local char tool_res[4096];
	static _Thread_local char escaped_res[8192];
	static _Thread_local uint8_t rpc_resp[8192];

		uint64_t now_ms = now_epoch_ms();
		bv_reap_expired(now_ms);
		if (is_mutating) {
			invalidate_read_caches();
		}

		if (strcmp(method, "GET") == 0 &&
		    (strcmp(raw_path, "/") == 0 || strcmp(raw_path, "/health") == 0 ||
		     strcmp(raw_path, "/api/health") == 0)) {
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"service\":\"csg_orch_daemon\",\"standalone\":true,"
			         "\"upstream_antigravity_deps\":0,\"mcp_connected\":%s,"
			         "\"mcp_server\":\"%.63s\",\"mcp_version\":\"%.31s\","
			         "\"mcp_tools\":%u,\"mcp_calls\":%u,\"connectrpc_routes\":307,"
			         "\"browser_sessions\":%u}",
			         mcp.connected ? "true" : "false",
			         mcp.server_name, mcp.server_version,
			         mcp.tool_count, mcp.calls_completed, bv_active_count());
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/remote/info") == 0) {
			char active_cid[80] = "", eactive[112];
			char cur_host[64] = "", ehost[96];
			resolve_ag_active_conversation_id(active_cid, sizeof(active_cid));
			json_escape_into(active_cid, eactive, sizeof(eactive));
			get_active_ssh_host(cur_host, sizeof(cur_host));
			json_escape_into(cur_host, ehost, sizeof(ehost));
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"authority\":\"ssh-remote+%s\",\"label\":\"SSH: %s\","
			         "\"host\":\"%s\",\"user\":\"dev\",\"os\":\"linux\",\"arch\":\"x86_64\","
			         "\"home\":\"/home/dev\",\"transport\":\"ssh-tunnel\","
			         "\"sidecar_scheme\":\"plugin://\",\"active_conversation_id\":\"%s\","
			         "\"mcp_tools\":%u}",
			         ehost, ehost, ehost, eactive, mcp.tool_count);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/projects") == 0) {
			const char *cached = NULL;
			get_cached_projects_json(&cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/pin") == 0) {
			char cid[80] = "";
			bool pinned_val = true;
			extract_json_str(body, "id", cid, sizeof(cid));
			extract_json_bool(body, "pinned", &pinned_val);
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					ov->pinned = pinned_val ? 1 : 0;
					ov->deleted = false;
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						invalidate_read_caches();
						swr_snap_mark_stale(true);
						char ecid[112];
						json_escape_into(cid, ecid, sizeof(ecid));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"pinned\":%s}",
						         ecid, pinned_val ? "true" : "false");
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/archive") == 0) {
			char cid[80] = "";
			bool arch_val = true;
			extract_json_str(body, "id", cid, sizeof(cid));
			extract_json_bool(body, "archived", &arch_val);
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					ov->archived = arch_val ? 1 : 0;
					if (arch_val) ov->pinned = 0;
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						invalidate_read_caches();
						swr_snap_mark_stale(true);
						char ecid[112];
						json_escape_into(cid, ecid, sizeof(ecid));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"archived\":%s}",
						         ecid, arch_val ? "true" : "false");
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/rename") == 0) {
			char cid[80] = "", title[160] = "";
			extract_json_str(body, "id", cid, sizeof(cid));
			extract_json_str(body, "title", title, sizeof(title));
			if (!is_safe_conv_id(cid) || title[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_rename_params\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					snprintf(ov->title, sizeof(ov->title), "%.159s", title);
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						invalidate_read_caches();
						swr_snap_mark_stale(true);
						char ecid[112], etitle[224];
						json_escape_into(cid, ecid, sizeof(ecid));
						json_escape_into(title, etitle, sizeof(etitle));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"title\":\"%s\"}",
						         ecid, etitle);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/delete") == 0) {
			char cid[80] = "";
			extract_json_str(body, "id", cid, sizeof(cid));
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					ov->deleted = true;
					ov->pinned = 0;
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						invalidate_read_caches();
						swr_snap_mark_stale(true);
						char ecid[112];
						json_escape_into(cid, ecid, sizeof(ecid));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"deleted\":true}",
						         ecid);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/swarm") == 0) {
			char cid[80] = "", blim_s[16] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			extract_query_param(query_str, "board_limit", blim_s, sizeof(blim_s));
			int blim = blim_s[0] ? atoi(blim_s) : 50;
			handle_api_swarm(cfd, cid, blim);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/revert") == 0) {
			char cid[80] = "";
			int turn_idx = -1;
			extract_json_str(body, "id", cid, sizeof(cid));
			extract_json_int(body, "turn_index", &turn_idx);
			if (!is_safe_conv_id(cid) || turn_idx < 0) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_revert_params\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					ov->revert_turn_index = turn_idx;
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						invalidate_read_caches();
						static _Thread_local char pres_buf[32768];
						int pres_count = 0;
						bool pres_truncated = false;
						const char *inc_slice = NULL;
						size_t inc_len = 0u;
						bool has_inc = extract_json_value_slice(body, "included_messages", &inc_slice, &inc_len);
						collect_preserved_revert_events(
							cid, turn_idx,
							has_inc ? inc_slice : NULL, has_inc ? inc_len : 0u,
							pres_buf, sizeof(pres_buf), &pres_count, &pres_truncated
						);
						char ecid[112];
						json_escape_into(cid, ecid, sizeof(ecid));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"turn_index\":%d,"
						         "\"included_messages\":%s,\"preserved_events\":%s,"
						         "\"preserved_count\":%d,\"truncated\":%s}",
						         ecid, turn_idx, pres_buf, pres_buf, pres_count,
						         pres_truncated ? "true" : "false");
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/fork") == 0) {
			char src_id[80] = "", title_in[160] = "";
			int turn_idx = -1;
			if (!extract_json_str(body, "id", src_id, sizeof(src_id))) {
				if (!extract_json_str(body, "conversation_id", src_id, sizeof(src_id))) {
					extract_json_str(body, "source_id", src_id, sizeof(src_id));
				}
			}
			extract_json_str(body, "title", title_in, sizeof(title_in));
			extract_json_int(body, "turn_index", &turn_idx);
			if (!is_safe_conv_id(src_id)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else if (!conversation_exists_any(src_id)) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"conversation_not_found\"}");
			} else {
				char h1[9], h2[5], h3[5], h4[5], h5[13], new_id[40];
				gen_hex_token(h1, 4u);
				gen_hex_token(h2, 2u);
				gen_hex_token(h3, 2u);
				gen_hex_token(h4, 2u);
				gen_hex_token(h5, 6u);
				snprintf(new_id, sizeof(new_id), "%s-%s-4%.3s-a%.3s-%s",
				         h1, h2, h3 + 1, h4 + 1, h5);
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(new_id, &txn);
				if (!ov) {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"fork_override_table_full\"}");
				} else {
					if (title_in[0] != '\0') {
						snprintf(ov->title, sizeof(ov->title), "%.159s", title_in);
					} else {
						snprintf(ov->title, sizeof(ov->title), "Fork of %.48s", src_id);
					}
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"fork_persist_failed\"}");
					} else {
						char esrc[112], enew[64];
						json_escape_into(src_id, esrc, sizeof(esrc));
						json_escape_into(new_id, enew, sizeof(enew));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"forked_from\":\"%s\",\"turn_index\":%d}",
						         enew, esrc, turn_idx);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/conversations/feedback") == 0) {
			char cid[80] = "", rating[16] = "";
			int turn_idx = -1;
			extract_json_str(body, "id", cid, sizeof(cid));
			extract_json_int(body, "turn_index", &turn_idx);
			extract_json_str(body, "rating", rating, sizeof(rating));
			bool valid_rating = (strcmp(rating, "up") == 0 || strcmp(rating, "down") == 0);
			if (!is_safe_conv_id(cid) || turn_idx < 0 || !valid_rating) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_feedback_params\"}");
			} else {
				conv_override_txn_t txn;
				csg_conv_override_t *ov = conv_override_begin(cid, &txn);
				if (!ov) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_table_full\"}");
				} else {
					ov->feedback_turn_index = turn_idx;
					snprintf(ov->feedback_rating, sizeof(ov->feedback_rating), "%.7s", rating);
					if (!save_conv_overrides()) {
						conv_override_rollback(&txn);
						send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"override_persist_failed\"}");
					} else {
						char ecid[112];
						json_escape_into(cid, ecid, sizeof(ecid));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"id\":\"%s\",\"turn_index\":%d,\"rating\":\"%s\"}",
						         ecid, turn_idx, rating);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "GET") == 0 &&
		           (strcmp(raw_path, "/api/git/branches") == 0 || strcmp(raw_path, "/api/branches") == 0)) {
			char cid[80] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			const char *cached = NULL;
			get_cached_branches_json(cid, &cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/conversations") == 0) {
			char lim_s[16] = "";
			char proj_s[96] = "";
			extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
			extract_query_param(query_str, "project", proj_s, sizeof(proj_s));
			int lim = lim_s[0] ? atoi(lim_s) : 60;
			if (proj_s[0] != '\0') {
				const size_t proj_buf_cap = 262144u;
				char *proj_buf = (char *)malloc(proj_buf_cap);
				if (proj_buf) {
					render_conversations_json_filtered(proj_buf, proj_buf_cap, lim, proj_s);
					send_json(cfd, 200, "OK", proj_buf);
					free(proj_buf);
				} else {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
				}
			} else {
				const char *cached = NULL;
				get_cached_conversations_json(lim, &cached);
				send_json(cfd, 200, "OK", cached);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/conversations/stream") == 0) {
			char cid[80] = "", lim_s[16] = "", bef_s[32] = "", since_s[32] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
			if (!extract_query_param(query_str, "before_seq", bef_s, sizeof(bef_s))) {
				extract_query_param(query_str, "before", bef_s, sizeof(bef_s));
			}
			extract_query_param(query_str, "since_seq", since_s, sizeof(since_s));
			int lim = lim_s[0] ? atoi(lim_s) : 20;
			long bef = bef_s[0] ? atol(bef_s) : 0L;
			long sseq = since_s[0] ? atol(since_s) : 0L;
			stream_conversation_sse(cfd, &rpc_ctx, cid, lim, bef, sseq);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/usage") == 0) {
			char force_s[16] = "";
			extract_query_param(query_str, "force", force_s, sizeof(force_s));
			bool force_ref = (strcmp(force_s, "1") == 0 || strcmp(force_s, "true") == 0);
			render_usage_json(out_buf, out_buf_cap, force_ref);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/ssh/hosts") == 0) {
			render_ssh_hosts_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/ssh/select") == 0) {
			char req_host[64] = "";
			extract_json_str(body, "host", req_host, sizeof(req_host));
			if (strcmp(req_host, "local") == 0) {
				snprintf(req_host, sizeof(req_host), "devbox");
			}
			if (!is_safe_ssh_host_token(req_host)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_ssh_host\"}");
			} else if (!is_known_ssh_host(req_host)) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_ssh_host\"}");
			} else {
				set_active_ssh_host(req_host);
				pthread_mutex_lock(&g_fj_mu);
				snprintf(g_fj_active_remote_host, sizeof(g_fj_active_remote_host), "%s", req_host);
				pthread_mutex_unlock(&g_fj_mu);
				char eh[96];
				json_escape_into(req_host, eh, sizeof(eh));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"host\":\"%s\",\"currentHost\":\"%s\","
				         "\"authority\":\"ssh-remote+%s\",\"label\":\"SSH: %s\"}",
				         eh, eh, eh, eh);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/firejail/jails") == 0) {
			render_firejail_jails_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/select") == 0) {
			char mode[24] = "", jail[CSG_FJ_NAME_MAX] = "";
			char rhost[CSG_FJ_HOST_MAX] = "", ruser[CSG_FJ_USER_MAX] = "";
			uint16_t rport = 0u;
			bool has_port = false;
			bool has_mode = extract_json_str(body, "mode", mode, sizeof(mode));
			extract_json_str(body, "jail", jail, sizeof(jail));
			bool has_rhost = extract_json_str(body, "remoteHost", rhost, sizeof(rhost));
			extract_json_str(body, "remoteUser", ruser, sizeof(ruser));
			if (!has_mode || mode[0] == '\0') {
				if (jail[0] != '\0') {
					snprintf(mode, sizeof(mode), "%s", (has_rhost && rhost[0] != '\0') ? "firejail-remote" : "firejail-host");
				} else {
					snprintf(mode, sizeof(mode), "%s", (has_rhost && rhost[0] != '\0') ? "remote" : "host");
				}
			}
			if (!fj_is_valid_mode(mode)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_mode\"}");
			} else if (!fj_extract_port(body, &rport, &has_port)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_remote_port\"}");
			} else if (jail[0] != '\0' && !fj_is_valid_api_jail_name(jail)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
			} else if ((strcmp(mode, "firejail-host") == 0 || strcmp(mode, "firejail-remote") == 0) &&
			           jail[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_jail_name\"}");
			} else if (rhost[0] != '\0' && !csg_firejail_validate_ssh_host(rhost)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_remote_host\"}");
			} else if (ruser[0] != '\0' && !csg_firejail_validate_ssh_user(ruser)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_remote_user\"}");
			} else {
				if ((strcmp(mode, "remote") == 0 || strcmp(mode, "firejail-remote") == 0) &&
				    rhost[0] == '\0') {
					char ssh_cur[64] = "";
					get_active_ssh_host(ssh_cur, sizeof(ssh_cur));
					if (csg_firejail_validate_ssh_host(ssh_cur)) {
						snprintf(rhost, sizeof(rhost), "%s", ssh_cur);
					}
				}
				if ((strcmp(mode, "remote") == 0 || strcmp(mode, "firejail-remote") == 0) &&
				    !csg_firejail_validate_ssh_host(rhost)) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_remote_host\"}");
				} else {
					pthread_mutex_lock(&g_fj_mu);
					snprintf(g_fj_active_mode, sizeof(g_fj_active_mode), "%s", mode);
					snprintf(g_fj_active_jail, sizeof(g_fj_active_jail), "%s", jail);
					if (has_rhost || rhost[0] != '\0') {
						snprintf(g_fj_active_remote_host, sizeof(g_fj_active_remote_host), "%s", rhost);
					}
					if (ruser[0] != '\0') {
						snprintf(g_fj_active_remote_user, sizeof(g_fj_active_remote_user), "%s", ruser);
					}
					if (has_port) {
						g_fj_active_remote_port = rport;
					}
					pthread_mutex_unlock(&g_fj_mu);

					char auth[256] = "", label[256] = "";
					fj_format_authority_label(mode, jail, rhost, auth, sizeof(auth), label, sizeof(label));
					char emode[48], ejail[CSG_FJ_NAME_MAX * 2u], erhost[CSG_FJ_HOST_MAX * 2u];
					char eauth[384], elabel[384];
					json_escape_into(mode, emode, sizeof(emode));
					json_escape_into(jail, ejail, sizeof(ejail));
					json_escape_into(rhost, erhost, sizeof(erhost));
					json_escape_into(auth, eauth, sizeof(eauth));
					json_escape_into(label, elabel, sizeof(elabel));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"mode\":\"%s\",\"jail\":\"%s\","
					         "\"remoteHost\":\"%s\",\"authority\":\"%s\",\"label\":\"%s\"}",
					         emode, ejail, erhost, eauth, elabel);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/command") == 0) {
			static _Thread_local csg_firejail_config_t cfg;
			csg_firejail_config_t *stored = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*stored));
			if (!stored) { send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}"); }
			else {
			static _Thread_local csg_firejail_argv_t fj_argv;
			static _Thread_local char cmd_items[16][CSG_FJ_ARG_MAX];
			static _Thread_local char shell_buf[32768];
			static _Thread_local char eshell[65536];

			char action[24] = "run";
			extract_json_str(body, "action", action, sizeof(action));
			if (action[0] == '\0') snprintf(action, sizeof(action), "run");
			if (strcmp(action, "run") != 0 &&
			    strcmp(action, "join") != 0 &&
			    strcmp(action, "shutdown") != 0) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_action\"}");
			} else {
				csg_firejail_config_init(&cfg);
				char want_jail[CSG_FJ_NAME_MAX] = "";
				if (!extract_json_str(body, "jail", want_jail, sizeof(want_jail)) || want_jail[0] == '\0') {
					extract_json_str(body, "name", want_jail, sizeof(want_jail));
				}
				if (want_jail[0] != '\0') {
					char cfg_path[CSG_FJ_PATH_MAX];
					if (fj_resolve_config_path(cfg_path, sizeof(cfg_path))) {
						size_t scnt = 0u;
						if (csg_firejail_load_file(cfg_path, stored, CSG_FJ_MAX_JAILS, &scnt) == CSG_FJ_OK) {
							for (size_t i = 0u; i < scnt; i++) {
								if (strcmp(stored[i].name, want_jail) == 0) {
									cfg = stored[i];
									break;
								}
							}
						}
					}
				}
				char err_msg[64] = "";
				if (!fj_apply_json_fields(body, &cfg, err_msg, sizeof(err_msg))) {
					char eerr[128];
					json_escape_into(err_msg, eerr, sizeof(eerr));
					snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
					send_json(cfd, 400, "Bad Request", out_buf);
				} else {
					if (cfg.private_dir[0] == '\0' &&
					    (strcmp(action, "join") == 0 || strcmp(action, "shutdown") == 0)) {
						snprintf(cfg.private_dir, sizeof(cfg.private_dir), "/tmp");
					}
					csg_fj_err_t verr = csg_firejail_validate_config(&cfg);
					if (verr != CSG_FJ_OK) {
						char eerr[128];
						json_escape_into(csg_firejail_strerror(verr), eerr, sizeof(eerr));
						snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
						send_json(cfd, 400, "Bad Request", out_buf);
					} else {
						size_t cmd_argc = 0u;
						const char *cmd_ptrs[16];
						if (fj_has_json_key(body, "cmd")) {
							if (!fj_extract_str_array(body, "cmd", cmd_items, 16u, &cmd_argc)) {
								char cmd_str[CSG_FJ_CMD_MAX] = "";
								if (extract_json_str(body, "cmd", cmd_str, sizeof(cmd_str))) {
									cmd_argc = fj_split_cmd_string(cmd_str, cmd_items, 16u);
								}
							}
						}
						for (size_t i = 0u; i < cmd_argc; i++) {
							cmd_ptrs[i] = cmd_items[i];
						}
						char pc_conf_buf[CSG_FJ_PATH_MAX] = "";
						const char *pc_conf = NULL;
						if (cfg.proxychains_enabled && cfg.proxy_count > 0u) {
							char pc_dir[320] = "";
							const char *xdg_rt = getenv("XDG_RUNTIME_DIR");
							const char *home_d = getenv("HOME");
							if (xdg_rt && xdg_rt[0] != '\0') {
								snprintf(pc_dir, sizeof(pc_dir), "%.240s/csg-proxychains", xdg_rt);
							} else if (home_d && home_d[0] != '\0') {
								char croot[300];
								snprintf(croot, sizeof(croot), "%.240s/.config", home_d);
								(void)mkdir(croot, 0700);
								snprintf(croot, sizeof(croot), "%.240s/.config/cantseegravity", home_d);
								(void)mkdir(croot, 0700);
								snprintf(pc_dir, sizeof(pc_dir), "%.240s/.config/cantseegravity/proxychains", home_d);
							}
							if (pc_dir[0] != '\0') {
								(void)mkdir(pc_dir, 0700);
								struct stat pc_st;
								if (lstat(pc_dir, &pc_st) == 0 && S_ISDIR(pc_st.st_mode) && pc_st.st_uid == getuid()) {
									char pc_rnd[17];
									if (gen_hex_token_checked(pc_rnd, 8u)) {
										int pn = snprintf(pc_conf_buf, sizeof(pc_conf_buf),
										                  "%s/%s-%s.conf", pc_dir, cfg.name, pc_rnd);
										if (pn > 0 && (size_t)pn < sizeof(pc_conf_buf)) {
											pc_conf = pc_conf_buf;
										}
									}
								}
							}
						}
						char plat_s[24] = "";
						extract_json_str(body, "targetPlatform", plat_s, sizeof(plat_s));
						csg_sandbox_platform_t target_plat = csg_sandbox_detect_platform();
						if (strcmp(plat_s, "linux") == 0) target_plat = CSG_SANDBOX_LINUX;
						else if (strcmp(plat_s, "macos") == 0) target_plat = CSG_SANDBOX_MACOS;
						else if (strcmp(plat_s, "windows") == 0) target_plat = CSG_SANDBOX_WINDOWS;
						else if (strcmp(plat_s, "wasm") == 0) target_plat = CSG_SANDBOX_WASM;

						if (cfg.target_mode != CSG_FJ_TARGET_REMOTE && target_plat == CSG_SANDBOX_MACOS) {
							csg_sandbox_policy_t *pol = (csg_sandbox_policy_t *)calloc(1u, sizeof(*pol));
							static _Thread_local csg_macos_sandbox_spec_t mspec;
							static _Thread_local csg_macos_exec_argv_t margv;
							static _Thread_local char msbpl_esc[CSG_MACOS_SBPL_MAX * 2u];
							if (!pol) {
								send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
							} else {
							csg_sandbox_policy_init(pol);
							if (csg_sandbox_policy_from_config(&cfg, NULL, pol) != CSG_FJ_OK ||
							    csg_sandbox_build_macos_spec(pol, &mspec) != CSG_FJ_OK ||
							    csg_sandbox_build_macos_exec_argv(&mspec, cmd_argc ? cmd_ptrs : NULL, cmd_argc, &margv) != CSG_FJ_OK) {
								send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"macos_sandbox_build_failed\"}");
							} else {
								const char *mode_s = "host";
								size_t pos = 0u;
								clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
									out_buf + pos, out_buf_cap - pos,
									"{\"ok\":true,\"action\":\"%s\",\"mode\":\"%s\",\"platform\":\"macos\",\"argv\":[",
									action, mode_s
								));
								for (size_t i = 0u; i < margv.argc && pos + 1024u < out_buf_cap; i++) {
									char earg[CSG_FJ_ARG_MAX * 2u];
									json_escape_into(margv.argv[i], earg, sizeof(earg));
									clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
										out_buf + pos, out_buf_cap - pos,
										"%s\"%s\"", i > 0u ? "," : "", earg
									));
								}
								json_escape_into(mspec.sbpl, msbpl_esc, sizeof(msbpl_esc));
								clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
									out_buf + pos, out_buf_cap - pos,
									"],\"sbpl\":\"%s\"}", msbpl_esc
								));
								send_json(cfd, 200, "OK", out_buf);
							}
							free(pol);
							}
						} else if (cfg.target_mode != CSG_FJ_TARGET_REMOTE && target_plat == CSG_SANDBOX_WINDOWS) {
							csg_sandbox_policy_t *pol = (csg_sandbox_policy_t *)calloc(1u, sizeof(*pol));
							csg_windows_sandbox_spec_t *wspec = (csg_windows_sandbox_spec_t *)calloc(1u, sizeof(*wspec));
							const char *jname = cfg.name[0] ? cfg.name : "sandbox";
							if (!pol || !wspec) {
								free(pol); free(wspec);
								send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
							} else {
							csg_sandbox_policy_init(pol);
							if (csg_sandbox_policy_from_config(&cfg, NULL, pol) != CSG_FJ_OK ||
							    csg_sandbox_build_windows_spec(pol, jname, wspec) != CSG_FJ_OK) {
								send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"windows_sandbox_build_failed\"}");
							} else {
								char ejname[CSG_FJ_NAME_MAX * 2u];
								json_escape_into(jname, ejname, sizeof(ejname));
								size_t pos = 0u;
								clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
									out_buf + pos, out_buf_cap - pos,
									"{\"ok\":true,\"action\":\"%s\",\"mode\":\"host\",\"platform\":\"windows\","
									"\"jobName\":\"%s\",\"appContainer\":%s,\"restrictedToken\":%s,"
									"\"redirectCount\":%zu,\"argv\":[",
									action, ejname,
									wspec->token.use_app_container ? "true" : "false",
									wspec->token.restricted_token ? "true" : "false",
									wspec->redirects.count
								));
								for (size_t i = 0u; i < cmd_argc && pos + 512u < out_buf_cap; i++) {
									char earg[CSG_FJ_ARG_MAX * 2u];
									json_escape_into(cmd_ptrs[i], earg, sizeof(earg));
									clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
										out_buf + pos, out_buf_cap - pos,
										"%s\"%s\"", i > 0u ? "," : "", earg
									));
								}
								clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
									out_buf + pos, out_buf_cap - pos, "]}"
								));
								send_json(cfd, 200, "OK", out_buf);
							}
							free(pol); free(wspec);
							}
						} else {
						csg_fj_err_t berr = CSG_FJ_OK;
						if (strcmp(action, "run") == 0) {
							berr = csg_firejail_build_argv(&cfg, pc_conf, cmd_argc ? cmd_ptrs : NULL, cmd_argc, &fj_argv);
						} else if (strcmp(action, "join") == 0) {
							berr = csg_firejail_build_join_argv(&cfg, pc_conf, cmd_argc ? cmd_ptrs : NULL, cmd_argc, &fj_argv);
						} else {
							berr = csg_firejail_build_shutdown_argv(&cfg, &fj_argv);
						}
						if (berr != CSG_FJ_OK) {
							char eerr[128];
							json_escape_into(csg_firejail_strerror(berr), eerr, sizeof(eerr));
							snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
							send_json(cfd, 400, "Bad Request", out_buf);
						} else if (csg_firejail_format_shell_cmd(&fj_argv, shell_buf, sizeof(shell_buf)) != CSG_FJ_OK) {
							send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"shell_format_failed\"}");
						} else {
							const char *mode_s = (cfg.target_mode == CSG_FJ_TARGET_REMOTE) ? "remote" : "host";
							size_t pos = 0u;
							clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
								out_buf + pos, out_buf_cap - pos,
								"{\"ok\":true,\"action\":\"%s\",\"mode\":\"%s\",\"platform\":\"linux\",\"argv\":[",
								action, mode_s
							));
							for (size_t i = 0u; i < fj_argv.argc && pos + 512u < out_buf_cap; i++) {
								char earg[CSG_FJ_ARG_MAX * 2u];
								json_escape_into(fj_argv.argv[i], earg, sizeof(earg));
								clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
									out_buf + pos, out_buf_cap - pos,
									"%s\"%s\"", i > 0u ? "," : "", earg
								));
							}
							json_escape_into(shell_buf, eshell, sizeof(eshell));
							clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
								out_buf + pos, out_buf_cap - pos,
								"],\"shell\":\"%s\"}", eshell
							));
							send_json(cfd, 200, "OK", out_buf);
						}
						}
					}
				}
			}
			free(stored);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/sandbox-plan") == 0) {
			static _Thread_local csg_firejail_config_t cfg;
			csg_firejail_config_t *stored = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*stored));
			csg_sandbox_policy_t *pol = (csg_sandbox_policy_t *)calloc(1u, sizeof(*pol));
			csg_linux_sandbox_spec_t *lspec = (csg_linux_sandbox_spec_t *)calloc(1u, sizeof(*lspec));
			static _Thread_local csg_macos_sandbox_spec_t mspec;
			csg_windows_sandbox_spec_t *wspec = (csg_windows_sandbox_spec_t *)calloc(1u, sizeof(*wspec));
			if (!stored || !pol || !lspec || !wspec) {
				free(stored); free(pol); free(lspec); free(wspec);
				send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
			} else {
			static _Thread_local char sbpl_esc[CSG_MACOS_SBPL_MAX * 2u];

			csg_firejail_config_init(&cfg);
			char want_jail[CSG_FJ_NAME_MAX] = "";
			if (!extract_json_str(body, "jail", want_jail, sizeof(want_jail)) || want_jail[0] == '\0') {
				extract_json_str(body, "name", want_jail, sizeof(want_jail));
			}
			if (want_jail[0] != '\0') {
				char cfg_path[CSG_FJ_PATH_MAX];
				if (fj_resolve_config_path(cfg_path, sizeof(cfg_path))) {
					size_t scnt = 0u;
					if (csg_firejail_load_file(cfg_path, stored, CSG_FJ_MAX_JAILS, &scnt) == CSG_FJ_OK) {
						for (size_t i = 0u; i < scnt; i++) {
							if (strcmp(stored[i].name, want_jail) == 0) {
								cfg = stored[i];
								break;
							}
						}
					}
				}
			}
			char err_msg[64] = "";
			if (!fj_apply_json_fields(body, &cfg, err_msg, sizeof(err_msg))) {
				char eerr[128];
				json_escape_into(err_msg, eerr, sizeof(eerr));
				snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
				send_json(cfd, 400, "Bad Request", out_buf);
			} else {
				if (cfg.name[0] == '\0') snprintf(cfg.name, sizeof(cfg.name), "sandbox");
				if (cfg.private_dir[0] == '\0') snprintf(cfg.private_dir, sizeof(cfg.private_dir), "/tmp");
				csg_fj_err_t verr = csg_firejail_validate_config(&cfg);
				if (verr != CSG_FJ_OK) {
					char eerr[128];
					json_escape_into(csg_firejail_strerror(verr), eerr, sizeof(eerr));
					snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
					send_json(cfd, 400, "Bad Request", out_buf);
				} else {
					csg_sandbox_policy_init(pol);
					memset(lspec, 0, sizeof(*lspec));
					memset(&mspec, 0, sizeof(mspec));
					memset(wspec, 0, sizeof(*wspec));
					if (csg_sandbox_policy_from_config(&cfg, NULL, pol) != CSG_FJ_OK ||
					    csg_sandbox_build_linux_spec(pol, 0xC000003Eu, lspec) != CSG_FJ_OK ||
					    csg_sandbox_build_macos_spec(pol, &mspec) != CSG_FJ_OK ||
					    csg_sandbox_build_windows_spec(pol, cfg.name, wspec) != CSG_FJ_OK) {
						send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"sandbox_plan_failed\"}");
					} else {
						char check_path[CSG_FJ_PATH_MAX] = "";
						bool has_check = extract_json_str(body, "checkPath", check_path, sizeof(check_path)) && check_path[0] != '\0';
						const char *plat_name = csg_sandbox_platform_name(csg_sandbox_detect_platform());
						char ejname[CSG_FJ_NAME_MAX * 2u];
						json_escape_into(cfg.name, ejname, sizeof(ejname));
						json_escape_into(mspec.sbpl, sbpl_esc, sizeof(sbpl_esc));
						size_t pos = 0u;
						clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
							out_buf + pos, out_buf_cap - pos,
							"{\"ok\":true,\"platform\":\"%s\","
							"\"linux\":{\"unshareFlags\":%u,\"capDropMask\":%llu,\"seccompInsns\":%zu,\"landlockAbi\":%d,\"noNewPrivs\":%s},"
							"\"macos\":{\"allowNetwork\":%s,\"sbpl\":\"%s\"},"
							"\"windows\":{\"jobName\":\"%s\",\"appContainer\":%s,\"restrictedToken\":%s,\"redirectCount\":%zu}",
							plat_name,
							(unsigned)lspec->unshare_flags,
							(unsigned long long)lspec->cap_drop_mask,
							lspec->bpf_count,
							lspec->landlock_abi_version,
							lspec->no_new_privs ? "true" : "false",
							mspec.allow_network ? "true" : "false",
							sbpl_esc,
							ejname,
							wspec->token.use_app_container ? "true" : "false",
							wspec->token.restricted_token ? "true" : "false",
							wspec->redirects.count
						));
						if (has_check) {
							csg_sandbox_decision_t dec = csg_sandbox_check_path(
								pol, check_path, CSG_SB_ACCESS_READ | CSG_SB_ACCESS_WRITE
							);
							char ecpath[CSG_FJ_PATH_MAX * 2u];
							json_escape_into(check_path, ecpath, sizeof(ecpath));
							clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
								out_buf + pos, out_buf_cap - pos,
								",\"pathCheck\":{\"path\":\"%s\",\"allow\":%s,\"decision\":\"%s\"}",
								ecpath, (dec == CSG_SB_ALLOW) ? "true" : "false",
								csg_sandbox_decision_str(dec)
							));
						}
						clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
							out_buf + pos, out_buf_cap - pos, "}"
						));
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
			free(stored); free(pol); free(lspec); free(wspec);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/exec") == 0) {
			static _Thread_local csg_firejail_config_t cfg;
			csg_firejail_config_t *stored = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*stored));
			csg_sandbox_policy_t *pol = (csg_sandbox_policy_t *)calloc(1u, sizeof(*pol));
			if (!stored || !pol) {
				free(stored); free(pol);
				send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
			} else {
			static _Thread_local char cmd_items[16][CSG_FJ_ARG_MAX];
			static _Thread_local char exec_out[16384];
			static _Thread_local char eout[32768];

			csg_firejail_config_init(&cfg);
			char want_jail[CSG_FJ_NAME_MAX] = "";
			bool has_explicit_jail = fj_has_json_key(body, "jail") || fj_has_json_key(body, "name");
			if (!extract_json_str(body, "jail", want_jail, sizeof(want_jail)) || want_jail[0] == '\0') {
				if (!extract_json_str(body, "name", want_jail, sizeof(want_jail)) || want_jail[0] == '\0') {
					if (has_explicit_jail) {
						send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
						free(stored); free(pol);
				return;
					}
					pthread_mutex_lock(&g_fj_mu);
					snprintf(want_jail, sizeof(want_jail), "%s", g_fj_active_jail);
					pthread_mutex_unlock(&g_fj_mu);
				}
			}
			if (want_jail[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_jail_name\"}");
				free(stored); free(pol);
				return;
			}
			if (!fj_is_valid_api_jail_name(want_jail)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
				free(stored); free(pol);
				return;
			}
			if (want_jail[0] != '\0') {
				snprintf(cfg.name, sizeof(cfg.name), "%s", want_jail);
				char cfg_path[CSG_FJ_PATH_MAX];
				if (fj_resolve_config_path(cfg_path, sizeof(cfg_path))) {
					size_t scnt = 0u;
					if (csg_firejail_load_file(cfg_path, stored, CSG_FJ_MAX_JAILS, &scnt) == CSG_FJ_OK) {
						for (size_t i = 0u; i < scnt; i++) {
							if (strcmp(stored[i].name, want_jail) == 0) {
								cfg = stored[i];
								break;
							}
						}
					}
				}
			}
			char err_msg[64] = "";
			if (!fj_apply_json_fields(body, &cfg, err_msg, sizeof(err_msg))) {
				char eerr[128];
				json_escape_into(err_msg, eerr, sizeof(eerr));
				snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
				send_json(cfd, 400, "Bad Request", out_buf);
			} else {
				if (!fj_is_valid_api_jail_name(cfg.name)) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
					free(stored); free(pol);
				return;
				}
				if (cfg.private_dir[0] == '\0') {
					char jroot[CSG_FJ_PATH_MAX] = "";
					if (fj_resolve_jails_root(jroot, sizeof(jroot))) {
						int pn = snprintf(cfg.private_dir, sizeof(cfg.private_dir), "%s/%s", jroot, cfg.name);
						if (pn > 0 && (size_t)pn < sizeof(cfg.private_dir)) {
							(void)fj_mkdir_p_dir(cfg.private_dir);
						} else {
							snprintf(cfg.private_dir, sizeof(cfg.private_dir), "/tmp");
						}
					} else {
						snprintf(cfg.private_dir, sizeof(cfg.private_dir), "/tmp");
					}
				}
				char proj_path[CSG_FJ_PATH_MAX] = "";
				char raw_proj[CSG_FJ_PATH_MAX] = "";
				if (extract_json_str(body, "projectPath", raw_proj, sizeof(raw_proj)) && raw_proj[0] != '\0') {
					(void)csg_firejail_expand_tilde(raw_proj, proj_path, sizeof(proj_path));
				} else {
					fj_jail_meta_read(cfg.private_dir, proj_path, sizeof(proj_path));
				}
				size_t cmd_argc = 0u;
				const char *cmd_ptrs[16];
				if (fj_has_json_key(body, "cmd")) {
					if (!fj_extract_str_array(body, "cmd", cmd_items, 16u, &cmd_argc)) {
						char cmd_str[CSG_FJ_CMD_MAX] = "";
						if (extract_json_str(body, "cmd", cmd_str, sizeof(cmd_str))) {
							cmd_argc = fj_split_cmd_string(cmd_str, cmd_items, 16u);
						}
					}
				}
				for (size_t i = 0u; i < cmd_argc; i++) {
					cmd_ptrs[i] = cmd_items[i];
				}
				csg_fj_err_t verr = csg_firejail_validate_config(&cfg);
				if (verr != CSG_FJ_OK) {
					char eerr[128];
					json_escape_into(csg_firejail_strerror(verr), eerr, sizeof(eerr));
					snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
					send_json(cfd, 400, "Bad Request", out_buf);
				} else if (cmd_argc == 0u) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_cmd\"}");
				} else {
					int exit_code = -1;
					csg_sandbox_policy_init(pol);
					if (csg_sandbox_policy_from_config(&cfg, NULL, pol) != CSG_FJ_OK) {
						send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"policy_build_failed\"}");
					} else {
						if (proj_path[0] == '/' && csg_firejail_validate_path(proj_path) &&
						    pol->whitelist_count < CSG_FJ_PROFILE_LIST_MAX) {
							snprintf(pol->whitelist[pol->whitelist_count], CSG_FJ_PATH_MAX, "%s", proj_path);
							pol->whitelist_count++;
						}
						bool in_project = false;
						(void)extract_json_bool(body, "inProject", &in_project);
						if (in_project && proj_path[0] == '/' && csg_firejail_validate_path(proj_path)) {
							struct stat pst;
							if (stat(proj_path, &pst) == 0 && S_ISDIR(pst.st_mode)) {
								char link_path[CSG_FJ_PATH_MAX];
								int ln = snprintf(link_path, sizeof(link_path), "%s/project", cfg.private_dir);
								if (ln > 0 && (size_t)ln < sizeof(link_path)) {
									struct stat lst;
									if (stat(link_path, &lst) == 0 && S_ISDIR(lst.st_mode)) {
										snprintf(pol->private_dir, sizeof(pol->private_dir), "%s", link_path);
										pol->has_private = true;
									}
								}
							}
						}
						if (csg_sandbox_spawn(pol, cfg.name, cmd_ptrs, cmd_argc, 5000u,
						                      exec_out, sizeof(exec_out), &exit_code) != CSG_FJ_OK) {
							send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"sandbox_exec_failed\"}");
						} else {
							const char *plat_name = csg_sandbox_platform_name(csg_sandbox_detect_platform());
							int landlock_abi = csg_sandbox_linux_landlock_abi();
							char rhost[CSG_FJ_HOST_MAX] = "";
							get_active_ssh_host(rhost, sizeof(rhost));
							char ejail[CSG_FJ_NAME_MAX * 2u], epdir[CSG_FJ_PATH_MAX * 2u], erhost[CSG_FJ_HOST_MAX * 2u];
							json_escape_into(cfg.name, ejail, sizeof(ejail));
							json_escape_into(cfg.private_dir, epdir, sizeof(epdir));
							json_escape_into(rhost, erhost, sizeof(erhost));
							json_escape_into(exec_out, eout, sizeof(eout));
							snprintf(
								out_buf, out_buf_cap,
								"{\"ok\":true,\"jail\":\"%s\",\"privateDir\":\"%s\",\"remoteHost\":\"%s\","
								"\"platform\":\"%s\",\"landlockAbi\":%d,\"exitCode\":%d,\"output\":\"%s\"}",
								ejail, epdir, erhost, plat_name, landlock_abi, exit_code, eout
							);
							send_json(cfd, 200, "OK", out_buf);
						}
					}
				}
			}
			free(stored); free(pol);
			}
		} else if (strcmp(method, "POST") == 0 &&
		           (strcmp(raw_path, "/api/firejail/save") == 0 || strcmp(raw_path, "/api/firejail/create") == 0)) {
			static _Thread_local csg_firejail_config_t cfg;
			csg_firejail_config_t *list = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*list));
			if (!list) {
				send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
			} else {
			csg_firejail_config_init(&cfg);
			char err_msg[64] = "";
			if (!fj_apply_json_fields(body, &cfg, err_msg, sizeof(err_msg))) {
				char eerr[128];
				json_escape_into(err_msg, eerr, sizeof(eerr));
				snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
				send_json(cfd, 400, "Bad Request", out_buf);
			} else {
				if (!fj_is_valid_api_jail_name(cfg.name)) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
					free(list);
				return;
				}
				if (cfg.private_dir[0] == '\0') {
					char jroot[CSG_FJ_PATH_MAX] = "";
					if (fj_resolve_jails_root(jroot, sizeof(jroot))) {
						int pn = snprintf(cfg.private_dir, sizeof(cfg.private_dir), "%s/%s", jroot, cfg.name);
						if (pn <= 0 || (size_t)pn >= sizeof(cfg.private_dir)) {
							cfg.private_dir[0] = '\0';
						}
					}
				}
				char raw_proj[CSG_FJ_PATH_MAX] = "", proj_path[CSG_FJ_PATH_MAX] = "";
				if (extract_json_str(body, "projectPath", raw_proj, sizeof(raw_proj)) && raw_proj[0] != '\0') {
					if (!fj_validate_existing_project_dir(raw_proj, proj_path, sizeof(proj_path))) {
						send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_project_path\"}");
						free(list);
				return;
					}
				}
				csg_fj_err_t verr = csg_firejail_validate_config(&cfg);
				if (verr != CSG_FJ_OK) {
					char eerr[128];
					json_escape_into(csg_firejail_strerror(verr), eerr, sizeof(eerr));
					snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
					send_json(cfd, 400, "Bad Request", out_buf);
				} else {
					if (cfg.private_dir[0] == '/') {
						(void)fj_mkdir_p_dir(cfg.private_dir);
						/* Always rewrite metadata so clearing projectPath updates .csg-jail.json. */
						fj_jail_meta_write(cfg.private_dir, cfg.name, proj_path);
						char link_path[CSG_FJ_PATH_MAX];
						int ln = snprintf(link_path, sizeof(link_path), "%s/project", cfg.private_dir);
						if (ln > 0 && (size_t)ln < sizeof(link_path)) {
							struct stat lst;
							bool link_exists = (lstat(link_path, &lst) == 0);
							if (proj_path[0] != '\0') {
								struct stat pst;
								if (stat(proj_path, &pst) == 0 && S_ISDIR(pst.st_mode)) {
									if (link_exists && S_ISLNK(lst.st_mode)) {
										(void)unlink(link_path);
										link_exists = false;
									}
									if (!link_exists) {
										(void)symlink(proj_path, link_path);
									}
								}
							} else if (link_exists && S_ISLNK(lst.st_mode)) {
								(void)unlink(link_path);
							}
						}
					}
					char cfg_path[CSG_FJ_PATH_MAX];
					bool exists = fj_resolve_config_path(cfg_path, sizeof(cfg_path));
					if (cfg_path[0] == '\0') {
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"config_path_unavailable\"}");
					} else {
						size_t count = 0u;
						if (exists) {
							if (csg_firejail_load_file(cfg_path, list, CSG_FJ_MAX_JAILS, &count) != CSG_FJ_OK) {
								count = 0u;
							}
						}
						bool updated = false;
						for (size_t i = 0u; i < count; i++) {
							if (strcmp(list[i].name, cfg.name) == 0) {
								list[i] = cfg;
								updated = true;
								break;
							}
						}
						if (!updated) {
							if (count >= CSG_FJ_MAX_JAILS) {
								send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"jails_limit_reached\"}");
								free(list);
				return;
							}
							list[count++] = cfg;
						}
						if (!fj_mkdir_p_parent(cfg_path) ||
						    csg_firejail_save_file(cfg_path, list, count) != CSG_FJ_OK) {
							send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"save_failed\"}");
						} else {
							char epath[CSG_FJ_PATH_MAX * 2u], ename[CSG_FJ_NAME_MAX * 2u];
							char epdir[CSG_FJ_PATH_MAX * 2u], eproj[CSG_FJ_PATH_MAX * 2u];
							json_escape_into(cfg_path, epath, sizeof(epath));
							json_escape_into(cfg.name, ename, sizeof(ename));
							json_escape_into(cfg.private_dir, epdir, sizeof(epdir));
							json_escape_into(proj_path, eproj, sizeof(eproj));
							snprintf(out_buf, out_buf_cap,
							         "{\"ok\":true,\"configPath\":\"%s\",\"jail\":\"%s\","
							         "\"privateDir\":\"%s\",\"projectPath\":\"%s\","
							         "\"updated\":%s,\"count\":%zu}",
							         epath, ename, epdir, eproj, updated ? "true" : "false", count);
							send_json(cfd, 200, "OK", out_buf);
						}
					}
				}
			}
			free(list);
			}
		} else if ((strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/delete") == 0) ||
		           (strcmp(method, "DELETE") == 0 && strncmp(raw_path, "/api/firejail/jails/", 20u) == 0)) {
			csg_firejail_config_t *list = (csg_firejail_config_t *)calloc(CSG_FJ_MAX_JAILS, sizeof(*list));
			if (!list) {
				send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
			} else {
			bool is_rest_delete = (strcmp(method, "DELETE") == 0 &&
			                       strncmp(raw_path, "/api/firejail/jails/", 20u) == 0);
			char del_name[CSG_FJ_NAME_MAX] = "";
			bool remove_dir = false;
			bool del_name_overflow = false;
			if (is_rest_delete) {
				const char *seg = raw_path + 20u;
				if (strlen(seg) >= sizeof(del_name)) {
					del_name_overflow = true;
				} else {
					snprintf(del_name, sizeof(del_name), "%s", seg);
				}
				remove_dir = true;
			} else {
				if (!extract_json_str(body, "name", del_name, sizeof(del_name)) || del_name[0] == '\0') {
					extract_json_str(body, "jail", del_name, sizeof(del_name));
				}
				(void)extract_json_bool(body, "removeDir", &remove_dir);
			}
			if (del_name_overflow || !fj_is_valid_api_jail_name(del_name)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_jail_name\"}");
			} else {
				char cfg_path[CSG_FJ_PATH_MAX];
				bool exists = fj_resolve_config_path(cfg_path, sizeof(cfg_path));
				size_t count = 0u;
				bool removed_cfg = false;
				if (exists && csg_firejail_load_file(cfg_path, list, CSG_FJ_MAX_JAILS, &count) == CSG_FJ_OK) {
					size_t out_n = 0u;
					for (size_t i = 0u; i < count; i++) {
						if (strcmp(list[i].name, del_name) == 0) {
							removed_cfg = true;
							continue;
						}
						list[out_n++] = list[i];
					}
					if (removed_cfg) {
						(void)csg_firejail_save_file(cfg_path, list, out_n);
					}
				}
				bool removed_dir = false;
				if (remove_dir) {
					char jroot[CSG_FJ_PATH_MAX] = "";
					if (fj_resolve_jails_root(jroot, sizeof(jroot))) {
						char target_dir[CSG_FJ_PATH_MAX];
						int tn = snprintf(target_dir, sizeof(target_dir), "%s/%s", jroot, del_name);
						if (tn > 0 && (size_t)tn < sizeof(target_dir)) {
							removed_dir = fj_remove_tree_no_follow(target_dir, 0);
						}
					}
				}
				pthread_mutex_lock(&g_fj_mu);
				if (strcmp(g_fj_active_jail, del_name) == 0) {
					g_fj_active_jail[0] = '\0';
					if (strcmp(g_fj_active_mode, "firejail-host") == 0) {
						snprintf(g_fj_active_mode, sizeof(g_fj_active_mode), "host");
					} else if (strcmp(g_fj_active_mode, "firejail-remote") == 0) {
						snprintf(g_fj_active_mode, sizeof(g_fj_active_mode), "remote");
					}
				}
				pthread_mutex_unlock(&g_fj_mu);
				char ename[CSG_FJ_NAME_MAX * 2u];
				json_escape_into(del_name, ename, sizeof(ename));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"jail\":\"%s\",\"removedConfig\":%s,\"removedDir\":%s}",
				         ename, removed_cfg ? "true" : "false", removed_dir ? "true" : "false");
				send_json(cfd, 200, "OK", out_buf);
			}
			free(list);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/firejail/stop") == 0) {
			static _Thread_local csg_firejail_config_t cfg;
			static _Thread_local csg_firejail_argv_t fj_argv;
			static _Thread_local char stop_out[4096];
			csg_firejail_config_init(&cfg);
			snprintf(cfg.private_dir, sizeof(cfg.private_dir), "/tmp");
			char err_msg[64] = "";
			if (!fj_apply_json_fields(body, &cfg, err_msg, sizeof(err_msg))) {
				char eerr[128];
				json_escape_into(err_msg, eerr, sizeof(eerr));
				snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
				send_json(cfd, 400, "Bad Request", out_buf);
			} else {
				if (cfg.remote_host[0] != '\0' && !fj_has_json_key(body, "targetMode")) {
					cfg.target_mode = CSG_FJ_TARGET_REMOTE;
				}
				csg_fj_err_t verr = csg_firejail_validate_config(&cfg);
				if (verr != CSG_FJ_OK) {
					char eerr[128];
					json_escape_into(csg_firejail_strerror(verr), eerr, sizeof(eerr));
					snprintf(out_buf, out_buf_cap, "{\"ok\":false,\"error\":\"%s\"}", eerr);
					send_json(cfd, 400, "Bad Request", out_buf);
				} else if (csg_firejail_build_shutdown_argv(&cfg, &fj_argv) != CSG_FJ_OK) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"shutdown_argv_failed\"}");
				} else {
					int exit_code = -1;
					bool available = false;
					(void)fj_run_capture(fj_argv.argv, stop_out, sizeof(stop_out), &exit_code, &available);
					char ejail[CSG_FJ_NAME_MAX * 2u];
					json_escape_into(cfg.name, ejail, sizeof(ejail));
					const char *mode_s = (cfg.target_mode == CSG_FJ_TARGET_REMOTE) ? "remote" : "host";
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"exitCode\":%d,\"available\":%s,"
					         "\"jail\":\"%s\",\"mode\":\"%s\"}",
					         exit_code, available ? "true" : "false", ejail, mode_s);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/messages/stream") == 0) {
			char conv_id[64] = "", text[512] = "", model[64] = "";
			extract_json_str(body, "conversation_id", conv_id, sizeof(conv_id));
			if (conv_id[0] == '\0') snprintf(conv_id, sizeof(conv_id), "active");
			if (!extract_json_str(body, "text", text, sizeof(text))) {
				extract_json_str(body, "message", text, sizeof(text));
			}
			extract_json_str(body, "model", model, sizeof(model));
			send_sse_headers(cfd);
			if (text[0] == '\0') {
				send_sse_event(cfd, "error", "{\"ok\":false,\"error\":\"missing_message_text\"}");
				send_sse_end(cfd);
			} else {
				char ecid[96], emod[96], ev_json[2048];
				json_escape_into(conv_id, ecid, sizeof(ecid));
				json_escape_into(model[0] ? model : "orchestrator", emod, sizeof(emod));

				snprintf(ev_json, sizeof(ev_json),
				         "{\"conversation_id\":\"%s\",\"model\":\"%s\",\"phase\":\"thinking\"}",
				         ecid, emod);
				send_sse_event(cfd, "thinking", ev_json);

				/* Record user turn in local ConnectRPC orchestrator */
				uint8_t pb_req[320];
				size_t pb_len = encode_send_user_msg_pb(pb_req, sizeof(pb_req), conv_id, text);
				size_t rlen = 0u;
				csg_connect_status_t st = csg_orch_connectrpc_dispatch(
					&rpc_ctx,
					"/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
					pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
				);

				/* If conversation_id exists under brain/<id>, inject directly via agy-agents send */
				bool injected_devbox = false;
				if (is_safe_conv_id(conv_id) && strcmp(conv_id, "active") != 0) {
					char bdir[320];
					snprintf(bdir, sizeof(bdir), "/home/dev/.gemini/antigravity/brain/%s", conv_id);
					struct stat bst;
					if (stat(bdir, &bst) == 0 && S_ISDIR(bst.st_mode)) {
						tool_res[0] = '\0';
						int arc = run_agy_agents_send(conv_id, text, NULL, NULL, tool_res, sizeof(tool_res));
						if (arc == 0) {
							snprintf(ev_json, sizeof(ev_json),
							         "{\"ok\":true,\"conversation_id\":\"%s\",\"transport\":\"agy-agents\"}",
							         ecid);
							send_sse_event(cfd, "injected", ev_json);
							injected_devbox = true;
						}
					}
				}

				/* First try real Antigravity first-party cloud SSE streaming with OAuth token + refresh */
				bool streamed_real = injected_devbox;
				bool streamed_antigravity = false;
				if (!streamed_real) {
					char ag_tok[CSG_CRED_TOKEN_LEN];
					if (resolve_ag_oauth_access_token(ag_tok, sizeof(ag_tok))) {
						streamed_antigravity = stream_antigravity_cloud_sse(
							cfd, conv_id, ecid, model[0] ? model : "gemini-2.5-flash", text, ag_tok
						);
						csg_secure_zero(ag_tok, sizeof(ag_tok));
						if (streamed_antigravity) streamed_real = true;
					}
				}

				/* Never echo user input back: stream real upstream tokens if configured, else fallback to Puter.com */
				if (!streamed_real) {
					const char *gem_key = getenv("GEMINI_API_KEY");
					const char *oai_key = getenv("OPENAI_API_KEY");
					const char *up_prov = (gem_key && gem_key[0]) ? "gemini" :
					                      (oai_key && oai_key[0]) ? "openai" : NULL;
					const char *up_key  = (gem_key && gem_key[0]) ? gem_key :
					                      (oai_key && oai_key[0]) ? oai_key : NULL;
					if (up_prov && up_key) {
						tool_res[0] = '\0';
						int rc = run_upstream_ai_completion(
							up_prov, up_key, model[0] ? model : "orchestrator",
							text, tool_res, sizeof(tool_res)
						);
						char reply_txt[1536] = "";
						if (rc == 0 && extract_upstream_reply_text(up_prov, tool_res, reply_txt, sizeof(reply_txt))) {
							char ereply[1792];
							json_escape_into(reply_txt, ereply, sizeof(ereply));
							snprintf(ev_json, sizeof(ev_json),
							         "{\"conversation_id\":\"%s\",\"seq\":1,\"provider\":\"%s\",\"delta\":\"%s\"}",
							         ecid, up_prov, ereply);
							send_sse_event(cfd, "delta", ev_json);
							streamed_real = true;
						}
					}
				}

				if (!streamed_real) {
					snprintf(ev_json, sizeof(ev_json),
					         "{\"provider\":\"puter\",\"reason\":\"no_server_api_key\","
					         "\"conversation_id\":\"%s\",\"model\":\"%s\"}",
					         ecid, emod);
					send_sse_event(cfd, "fallback", ev_json);
				}

				snprintf(ev_json, sizeof(ev_json),
				         "{\"ok\":true,\"conversation_id\":\"%s\",\"model\":\"%s\","
				         "\"rpc_status\":%d,\"streamed_upstream\":%s,\"transport\":\"%s\"}",
				         ecid, emod, (int)st,
				         streamed_real ? "true" : "false",
				         injected_devbox ? "agy-agents" :
				         (streamed_antigravity ? "antigravity-sse" :
				         (streamed_real ? "upstream-sse" : "puter-fallback")));
				send_sse_event(cfd, "done", ev_json);
				send_sse_end(cfd);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/pinned") == 0) {
			const char *cached = NULL;
			get_cached_pinned_json(&cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/preferences") == 0) {
			render_preferences_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/models") == 0) {
			const char *cached = NULL;
			get_cached_models_json(&cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/skills") == 0) {
			render_skills_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/slash-commands") == 0) {
			render_slash_commands_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/mentions") == 0) {
			char q_raw[128] = "", q_dec[128] = "";
			extract_query_param(query_str, "q", q_raw, sizeof(q_raw));
			url_decode_into(q_raw, q_dec, sizeof(q_dec));
			render_mentions_json(q_dec, &mcp, out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/messages/cancel") == 0) {
			char conv_id[64] = "";
			extract_json_str(body, "conversation_id", conv_id, sizeof(conv_id));
			if (conv_id[0] == '\0') extract_json_str(body, "id", conv_id, sizeof(conv_id));
			if (conv_id[0] == '\0') snprintf(conv_id, sizeof(conv_id), "active");
			uint8_t pb_req[160];
			size_t pb_len = encode_pb_string_field(pb_req, sizeof(pb_req), 1u, conv_id);
			size_t rlen = 0u;
			csg_connect_status_t st = csg_orch_connectrpc_dispatch(
				&rpc_ctx,
				"/exa.language_server_pb.LanguageServerService/CancelCascadeInvocation",
				pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
			);
			char ecid[96];
			json_escape_into(conv_id, ecid, sizeof(ecid));
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"canceled\":true,\"conversation_id\":\"%s\",\"rpc_status\":%d}",
			         ecid, (int)st);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 &&
		           (strcmp(raw_path, "/api/messages/send") == 0 || strcmp(raw_path, "/api/conversations/send") == 0)) {
			char conv_id[64] = "", text[512] = "", model[64] = "", provider_slug[48] = "";
			extract_json_str(body, "conversation_id", conv_id, sizeof(conv_id));
			if (conv_id[0] == '\0') snprintf(conv_id, sizeof(conv_id), "active");
			if (!extract_json_str(body, "text", text, sizeof(text))) {
				extract_json_str(body, "message", text, sizeof(text));
			}
			extract_json_str(body, "model", model, sizeof(model));
			extract_json_str(body, "provider", provider_slug, sizeof(provider_slug));
			w65_load_providers();
			if (provider_slug[0] == '\0') {
				snprintf(provider_slug, sizeof(provider_slug), "%s", g_w65_active_default_provider);
			}
			if (text[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_message_text\"}");
			} else if (is_bare_goal_command(text)) {
				cancel_goal_idempotent_json(NULL, now_ms, out_buf, out_buf_cap);
				send_json(cfd, 200, "OK", out_buf);
			} else {
				static _Thread_local char eff_sys_prompt[16384];
				size_t sys_len = w65_resolve_effective_system_prompt(
					provider_slug, conv_id, eff_sys_prompt, sizeof(eff_sys_prompt)
				);
				uint8_t pb_req[320];
				size_t pb_len = encode_send_user_msg_pb(pb_req, sizeof(pb_req), conv_id, text);
				size_t rlen = 0u;
				csg_connect_status_t st = csg_orch_connectrpc_dispatch(
					&rpc_ctx,
					"/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
					pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
				);
				char mid[25];
				gen_hex_token(mid, 12u);
				char ecid[96], emod[96], eprov[64], epreset[64];
				json_escape_into(conv_id, ecid, sizeof(ecid));
				json_escape_into(model, emod, sizeof(emod));
				json_escape_into(provider_slug, eprov, sizeof(eprov));
				json_escape_into(g_w65_active_preset, epreset, sizeof(epreset));
				uint32_t mcnt = count_cross_mentions(text);
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":%s,\"message_id\":\"%s\",\"conversation_id\":\"%s\","
				         "\"model\":\"%s\",\"provider\":\"%s\",\"active_preset\":\"%s\","
				         "\"system_prompt_chars\":%zu,\"transport\":\"connectrpc\","
				         "\"rpc\":\"SendUserCascadeMessage\",\"rpc_status\":%d,"
				         "\"response_bytes\":%zu,\"turns_completed\":%u,"
				         "\"mentions_detected\":%u}",
				         (st == CSG_CONNECT_OK) ? "true" : "false",
				         mid, ecid, emod, eprov, epreset, sys_len, (int)st, rlen,
				         orch_srv.turns_completed, mcnt);
				send_json(cfd, (st == CSG_CONNECT_OK) ? 200 : 502,
				          (st == CSG_CONNECT_OK) ? "OK" : "Bad Gateway", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/messages/cross-project") == 0) {
			char recipient[128] = "", text[512] = "", from_id[64] = "", title[96] = "", dry_s[16] = "";
			if (!extract_json_str(body, "recipient", recipient, sizeof(recipient))) {
				if (!extract_json_str(body, "target_conversation", recipient, sizeof(recipient))) {
					if (!extract_json_str(body, "target_project", recipient, sizeof(recipient))) {
						extract_json_str(body, "target", recipient, sizeof(recipient));
					}
				}
			}
			if (!extract_json_str(body, "text", text, sizeof(text))) {
				extract_json_str(body, "message", text, sizeof(text));
			}
			extract_json_str(body, "from", from_id, sizeof(from_id));
			extract_json_str(body, "title", title, sizeof(title));
			extract_json_str(body, "dry_run", dry_s, sizeof(dry_s));
			bool dry_run = (strcmp(dry_s, "true") == 0 || strstr(body, "\"dry_run\":true") != NULL);
			if (recipient[0] == '\0' || text[0] == '\0') {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"missing_recipient_or_text\"}");
			} else if (dry_run) {
				char erec[192];
				json_escape_into(recipient, erec, sizeof(erec));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"delivered\":false,\"dry_run\":true,"
				         "\"recipient\":\"%s\",\"transport\":\"agy-agents\"}",
				         erec);
				send_json(cfd, 200, "OK", out_buf);
			} else {
				tool_res[0] = '\0';
				int rc = run_agy_agents_send(recipient, text, from_id, title, tool_res, sizeof(tool_res));
				if (rc == 0) {
					char erec[192];
					json_escape_into(recipient, erec, sizeof(erec));
					json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"delivered\":true,\"recipient\":\"%s\","
					         "\"transport\":\"agy-agents\",\"output\":\"%s\"}",
					         erec, escaped_res);
					send_json(cfd, 200, "OK", out_buf);
				} else {
					/* Fallback to ConnectRPC SendAgentMessage */
					uint8_t pb_req[320];
					size_t pb_len = 0u;
					pb_len += encode_pb_string_field(pb_req + pb_len, sizeof(pb_req) - pb_len, 1u, recipient);
					pb_len += encode_pb_string_field(pb_req + pb_len, sizeof(pb_req) - pb_len, 2u, text);
					size_t rlen = 0u;
					csg_connect_status_t st = csg_orch_connectrpc_dispatch(
						&rpc_ctx,
						"/exa.language_server_pb.LanguageServerService/SendAgentMessage",
						pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
					);
					char erec[192];
					json_escape_into(recipient, erec, sizeof(erec));
					json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":%s,\"delivered\":%s,\"recipient\":\"%s\","
					         "\"transport\":\"connectrpc-fallback\",\"rpc\":\"SendAgentMessage\","
					         "\"rpc_status\":%d,\"agy_agents_rc\":%d,\"detail\":\"%s\"}",
					         (st == CSG_CONNECT_OK) ? "true" : "false",
					         (st == CSG_CONNECT_OK) ? "true" : "false",
					         erec, (int)st, rc, escaped_res);
					send_json(cfd, (st == CSG_CONNECT_OK) ? 200 : 502,
					          (st == CSG_CONNECT_OK) ? "OK" : "Bad Gateway", out_buf);
				}
			}
		} else if ((strcmp(method, "GET") == 0 || strcmp(method, "POST") == 0) &&
		           strcmp(raw_path, "/api/messages/queue") == 0) {
			char action[32] = "list";
			if (strcmp(method, "POST") == 0) {
				extract_json_str(body, "action", action, sizeof(action));
				if (action[0] == '\0') snprintf(action, sizeof(action), "list");
			}
			if (strcmp(action, "list") == 0) {
				render_queue_json("list", NULL, NULL, out_buf, out_buf_cap);
				send_json(cfd, 200, "OK", out_buf);
			} else if (strcmp(action, "enqueue") == 0) {
				char text[512] = "", conv_id[64] = "", target[128] = "", client_id[64] = "";
				if (!extract_json_str(body, "text", text, sizeof(text))) {
					extract_json_str(body, "message", text, sizeof(text));
				}
				extract_json_str(body, "conversation_id", conv_id, sizeof(conv_id));
				extract_json_str(body, "target", target, sizeof(target));
				extract_json_str(body, "id", client_id, sizeof(client_id));
				if (text[0] == '\0') {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_queue_text\"}");
				} else if (g_msg_queue_len >= CSG_MSG_QUEUE_MAX) {
					send_json(cfd, 429, "Too Many Requests", "{\"ok\":false,\"error\":\"message_queue_full\"}");
				} else {
					csg_queued_msg_t *slot = &g_msg_queue[g_msg_queue_len++];
					memset(slot, 0, sizeof(*slot));
					slot->active = true;
					if (client_id[0] != '\0' && is_safe_conv_id(client_id)) {
						snprintf(slot->id, sizeof(slot->id), "%.63s", client_id);
					} else {
						gen_hex_token(slot->id, 12u);
					}
					snprintf(slot->conversation_id, sizeof(slot->conversation_id), "%s",
					         conv_id[0] ? conv_id : "active");
					snprintf(slot->target, sizeof(slot->target), "%s", target);
					snprintf(slot->text, sizeof(slot->text), "%s", text);
					slot->created_ms = now_ms;
					render_queue_json("enqueue", slot, "item", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(action, "remove") == 0) {
				char id[64] = "";
				int idx = -1;
				extract_json_str(body, "id", id, sizeof(id));
				extract_json_int(body, "index", &idx);
				size_t found = g_msg_queue_len;
				if (id[0] != '\0') {
					for (size_t i = 0u; i < g_msg_queue_len; i++) {
						if (strcmp(g_msg_queue[i].id, id) == 0) { found = i; break; }
					}
				} else if (idx >= 0 && (size_t)idx < g_msg_queue_len) {
					found = (size_t)idx;
				}
				if (found >= g_msg_queue_len) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"queue_item_not_found\"}");
				} else {
					csg_queued_msg_t removed = g_msg_queue[found];
					for (size_t i = found; i + 1u < g_msg_queue_len; i++) {
						g_msg_queue[i] = g_msg_queue[i + 1u];
					}
					g_msg_queue_len--;
					render_queue_json("remove", &removed, "removed", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(action, "reorder") == 0) {
				char id[64] = "", dir[16] = "";
				int from_i = -1, to_i = -1, target_idx = -1;
				extract_json_str(body, "id", id, sizeof(id));
				extract_json_str(body, "direction", dir, sizeof(dir));
				extract_json_int(body, "from_index", &from_i);
				extract_json_int(body, "to_index", &to_i);
				if (extract_json_int(body, "index", &target_idx) && to_i < 0) {
					to_i = target_idx;
				}
				if (id[0] != '\0') {
					for (size_t i = 0u; i < g_msg_queue_len; i++) {
						if (strcmp(g_msg_queue[i].id, id) == 0) { from_i = (int)i; break; }
					}
				}
				if (from_i >= 0 && to_i < 0) {
					if (strcmp(dir, "up") == 0 && from_i > 0) to_i = from_i - 1;
					else if (strcmp(dir, "down") == 0 && (size_t)(from_i + 1) < g_msg_queue_len) to_i = from_i + 1;
				}
				if (from_i < 0 || to_i < 0 ||
				    (size_t)from_i >= g_msg_queue_len || (size_t)to_i >= g_msg_queue_len) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_reorder_indices\"}");
				} else {
					csg_queued_msg_t moved = g_msg_queue[from_i];
					if (from_i < to_i) {
						for (int i = from_i; i < to_i; i++) g_msg_queue[i] = g_msg_queue[i + 1];
					} else if (from_i > to_i) {
						for (int i = from_i; i > to_i; i--) g_msg_queue[i] = g_msg_queue[i - 1];
					}
					g_msg_queue[to_i] = moved;
					render_queue_json("reorder", &moved, "moved", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(action, "send_now") == 0) {
				char id[64] = "";
				extract_json_str(body, "id", id, sizeof(id));
				size_t found = (g_msg_queue_len > 0u) ? 0u : g_msg_queue_len;
				if (id[0] != '\0') {
					found = g_msg_queue_len;
					for (size_t i = 0u; i < g_msg_queue_len; i++) {
						if (strcmp(g_msg_queue[i].id, id) == 0) { found = i; break; }
					}
				}
				if (found >= g_msg_queue_len) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"queue_item_not_found\"}");
				} else {
					csg_queued_msg_t sent = g_msg_queue[found];
					for (size_t i = found; i + 1u < g_msg_queue_len; i++) {
						g_msg_queue[i] = g_msg_queue[i + 1u];
					}
					g_msg_queue_len--;
					uint8_t pb_req[320];
					size_t pb_len = encode_send_user_msg_pb(pb_req, sizeof(pb_req), sent.conversation_id, sent.text);
					size_t rlen = 0u;
					csg_orch_connectrpc_dispatch(
						&rpc_ctx,
						"/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
						pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
					);
					render_queue_json("send_now", &sent, "sent", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(action, "send_all") == 0) {
				size_t flushed = 0u;
				for (size_t i = 0u; i < g_msg_queue_len; i++) {
					uint8_t pb_req[320];
					size_t pb_len = encode_send_user_msg_pb(
						pb_req, sizeof(pb_req),
						g_msg_queue[i].conversation_id, g_msg_queue[i].text
					);
					size_t rlen = 0u;
					csg_orch_connectrpc_dispatch(
						&rpc_ctx,
						"/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
						pb_req, pb_len, rpc_resp, sizeof(rpc_resp), &rlen
					);
					flushed++;
				}
				g_msg_queue_len = 0u;
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"action\":\"send_all\",\"sent_count\":%zu,\"queue\":[],\"count\":0}",
				         flushed);
				send_json(cfd, 200, "OK", out_buf);
			} else {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"unknown_queue_action\"}");
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/envs") == 0) {
			if (!mcp.connected) {
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"mcp_disconnected\"}");
			} else {
				tool_res[0] = '\0';
				bool ok = csg_mcp_client_call_tool(
					&mcp, "hw_env_list", "{}", tool_res, sizeof(tool_res), NULL, 0u
				);
				if (ok && tool_res[0] == '{') {
					send_json(cfd, 200, "OK", tool_res);
				} else {
					json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":%s,\"raw\":\"%s\"}", ok ? "true" : "false", escaped_res);
					send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/envs") == 0) {
			char env_id[64] = "", env_os[32] = "debian13-trixie", env_arch[16] = "x86_64", env_repo[128] = "";
			if (!extract_json_str(body, "id", env_id, sizeof(env_id)) || env_id[0] == '\0') {
				extract_json_str(body, "name", env_id, sizeof(env_id));
			}
			extract_json_str(body, "os", env_os, sizeof(env_os));
			extract_json_str(body, "arch", env_arch, sizeof(env_arch));
			extract_json_str(body, "repo", env_repo, sizeof(env_repo));
			if (env_os[0] == '\0') snprintf(env_os, sizeof(env_os), "debian13-trixie");
			if (env_arch[0] == '\0') snprintf(env_arch, sizeof(env_arch), "x86_64");
			if (env_id[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_env_id\"}");
			} else if (!mcp.connected) {
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"mcp_disconnected\"}");
			} else {
				char e_id[96], e_os[48], e_arch[32], e_repo[192], args_json[512];
				json_escape_into(env_id, e_id, sizeof(e_id));
				json_escape_into(env_os, e_os, sizeof(e_os));
				json_escape_into(env_arch, e_arch, sizeof(e_arch));
				json_escape_into(env_repo, e_repo, sizeof(e_repo));
				if (e_repo[0] != '\0') {
					snprintf(args_json, sizeof(args_json),
					         "{\"id\":\"%s\",\"os\":\"%s\",\"arch\":\"%s\",\"repo\":\"%s\"}",
					         e_id, e_os, e_arch, e_repo);
				} else {
					snprintf(args_json, sizeof(args_json),
					         "{\"id\":\"%s\",\"os\":\"%s\",\"arch\":\"%s\"}",
					         e_id, e_os, e_arch);
				}
				tool_res[0] = '\0';
				bool ok = csg_mcp_client_call_tool(
					&mcp, "hw_env_create", args_json, tool_res, sizeof(tool_res), NULL, 0u
				);
				if (ok && tool_res[0] == '{') {
					send_json(cfd, 200, "OK", tool_res);
				} else {
					json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":%s,\"id\":\"%s\",\"raw\":\"%s\"}",
					         ok ? "true" : "false", e_id, escaped_res);
					send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/swarms") == 0) {
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"board_uri\":\"sidecar://swarm/swarm_board/\","
			         "\"authority\":\"ssh-remote+devbox\",\"active_subagents\":%u,"
			         "\"turns_completed\":%u,\"mcp_connected\":%s,\"mcp_tools\":%u}",
			         orch_cli.subagent_count, orch_srv.turns_completed,
			         mcp.connected ? "true" : "false", mcp.tool_count);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/browser/status") == 0) {
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"actuator_type\":\"browser_viewer\",\"actuator_version\":1,"
			         "\"owner\":\"devbox\",\"transport\":\"stomp-remote-worker\",\"streaming\":true,"
			         "\"max_sessions\":%u,\"ttl_ms\":%llu,\"active_sessions\":%u,"
			         "\"modes\":[\"local\",\"remote-ssh\"],\"cdp_ready\":true}",
			         CSG_BV_MAX_SESSIONS, (unsigned long long)CSG_BV_SESSION_TTL_MS,
			         bv_active_count());
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/browser/session") == 0) {
			char mode[16] = "remote-ssh";
			char url[256] = "about:blank";
			extract_json_str(body, "mode", mode, sizeof(mode));
			if (mode[0] == '\0') snprintf(mode, sizeof(mode), "remote-ssh");
			extract_json_str(body, "url", url, sizeof(url));
			if (url[0] == '\0') snprintf(url, sizeof(url), "about:blank");
			if (!bv_url_allowed(url)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"url_policy_rejected\"}");
			} else {
				csg_bv_session_t *slot = NULL;
				for (size_t i = 0u; i < CSG_BV_MAX_SESSIONS; i++) {
					if (!g_bv_sessions[i].active) { slot = &g_bv_sessions[i]; break; }
				}
				if (!slot) {
					send_json(cfd, 429, "Too Many Requests",
					          "{\"ok\":false,\"error\":\"max_browser_viewer_sessions_reached\"}");
				} else {
					memset(slot, 0, sizeof(*slot));
					slot->active = true;
					gen_hex_token(slot->session_id, 12u);
					gen_hex_token(slot->control_token, 24u);
					snprintf(slot->mode, sizeof(slot->mode), "%s", mode);
					snprintf(slot->lease_holder, sizeof(slot->lease_holder), "devbox");
					snprintf(slot->url, sizeof(slot->url), "%s", url);
					slot->expires_ms = now_ms + CSG_BV_SESSION_TTL_MS;
					slot->width = 1280u;
					slot->height = 800u;
					slot->frame_seq = 1u;
					slot->lease_seq = 1u;
					slot->cursor_x = 640;
					slot->cursor_y = 400;
					char eurl[320];
					json_escape_into(slot->url, eurl, sizeof(eurl));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"session_id\":\"%s\",\"control_token\":\"%s\","
					         "\"owner\":\"devbox\",\"transport\":\"stomp-remote-worker\","
					         "\"lease_holder\":\"%s\",\"lease_seq\":%u,"
					         "\"mode\":\"%s\",\"url\":\"%s\",\"ttl_ms\":%llu,"
					         "\"width\":%u,\"height\":%u,\"stream_url\":\"/api/browser/stream?session_id=%s\"}",
					         slot->session_id, slot->control_token,
					         slot->lease_holder, slot->lease_seq,
					         slot->mode, eurl,
					         (unsigned long long)CSG_BV_SESSION_TTL_MS,
					         (unsigned)slot->width, (unsigned)slot->height,
					         slot->session_id);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/browser/lease") == 0) {
			char sid[40] = "", ctok[65] = "", holder[16] = "";
			extract_json_str(body, "session_id", sid, sizeof(sid));
			extract_json_str(body, "control_token", ctok, sizeof(ctok));
			if (!extract_json_str(body, "holder", holder, sizeof(holder))) {
				extract_json_str(body, "lease_holder", holder, sizeof(holder));
			}
			csg_bv_session_t *s = bv_find_session(sid);
			if (!s || !ct_str_eq(ctok, s->control_token)) {
				send_json(cfd, 401, "Unauthorized", "{\"ok\":false,\"error\":\"invalid_session_or_token\"}");
			} else if (strcmp(holder, "user") != 0 && strcmp(holder, "devbox") != 0 &&
			           strcmp(holder, "agent") != 0) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_lease_holder\"}");
			} else {
				snprintf(s->lease_holder, sizeof(s->lease_holder), "%s", holder);
				s->lease_seq++;
				s->expires_ms = now_ms + CSG_BV_SESSION_TTL_MS;
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"session_id\":\"%s\",\"owner\":\"devbox\","
				         "\"transport\":\"stomp-remote-worker\",\"lease_holder\":\"%s\","
				         "\"lease_seq\":%u,\"ttl_ms\":%llu}",
				         s->session_id, s->lease_holder, s->lease_seq,
				         (unsigned long long)CSG_BV_SESSION_TTL_MS);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/browser/stream") == 0) {
			char sid[40] = "";
			extract_query_param(query_str, "session_id", sid, sizeof(sid));
			csg_bv_session_t *s = sid[0] ? bv_find_session(sid) : NULL;
			if (!s && sid[0] == '\0') {
				for (size_t i = 0u; i < CSG_BV_MAX_SESSIONS; i++) {
					if (g_bv_sessions[i].active) { s = &g_bv_sessions[i]; break; }
				}
			}
			if (!s) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"session_not_found\"}");
			} else {
				s->expires_ms = now_ms + CSG_BV_SESSION_TTL_MS;
				s->frame_seq++;
				char eurl[320], ev_json[1024];
				json_escape_into(s->url, eurl, sizeof(eurl));
				send_sse_headers(cfd);
				snprintf(ev_json, sizeof(ev_json),
				         "{\"session_id\":\"%s\",\"owner\":\"devbox\",\"transport\":\"stomp-remote-worker\","
				         "\"mode\":\"%s\",\"url\":\"%s\",\"width\":%u,\"height\":%u,\"lease_holder\":\"%s\"}",
				         s->session_id, s->mode, eurl,
				         (unsigned)s->width, (unsigned)s->height, s->lease_holder);
				send_sse_event(cfd, "meta", ev_json);
				snprintf(ev_json, sizeof(ev_json),
				         "{\"session_id\":\"%s\",\"lease_holder\":\"%s\",\"lease_seq\":%u,"
				         "\"ttl_ms\":%llu,\"expires_ms\":%llu}",
				         s->session_id, s->lease_holder, s->lease_seq,
				         (unsigned long long)CSG_BV_SESSION_TTL_MS,
				         (unsigned long long)s->expires_ms);
				send_sse_event(cfd, "lease", ev_json);
				snprintf(ev_json, sizeof(ev_json),
				         "{\"session_id\":\"%s\",\"frame_seq\":%u,\"frame_type\":\"keyframe\","
				         "\"codec\":\"webp-delta\",\"width\":%u,\"height\":%u,\"url\":\"%s\","
				         "\"input_events\":%u,\"ts_ms\":%llu}",
				         s->session_id, s->frame_seq,
				         (unsigned)s->width, (unsigned)s->height, eurl,
				         s->input_events, (unsigned long long)now_ms);
				send_sse_event(cfd, "frame", ev_json);
				snprintf(ev_json, sizeof(ev_json),
				         "{\"session_id\":\"%s\",\"x\":%d,\"y\":%d,\"visible\":true,\"lease_holder\":\"%s\"}",
				         s->session_id, s->cursor_x, s->cursor_y, s->lease_holder);
				send_sse_event(cfd, "cursor", ev_json);
				send_sse_end(cfd);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/browser/navigate") == 0) {
			char sid[40] = "", ctok[65] = "", url[256] = "";
			extract_json_str(body, "session_id", sid, sizeof(sid));
			extract_json_str(body, "control_token", ctok, sizeof(ctok));
			extract_json_str(body, "url", url, sizeof(url));
			csg_bv_session_t *s = bv_find_session(sid);
			if (!s || !ct_str_eq(ctok, s->control_token)) {
				send_json(cfd, 401, "Unauthorized", "{\"ok\":false,\"error\":\"invalid_session_or_token\"}");
			} else if (!bv_url_allowed(url)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"url_policy_rejected\"}");
			} else {
				snprintf(s->url, sizeof(s->url), "%s", url);
				s->expires_ms = now_ms + CSG_BV_SESSION_TTL_MS;
				s->frame_seq++;
				char eurl[320];
				json_escape_into(s->url, eurl, sizeof(eurl));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"session_id\":\"%s\",\"url\":\"%s\",\"frame_seq\":%u,"
				         "\"lease_holder\":\"%s\"}",
				         s->session_id, eurl, s->frame_seq, s->lease_holder);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/browser/input") == 0) {
			char sid[40] = "", ctok[65] = "", kind[32] = "mouse";
			extract_json_str(body, "session_id", sid, sizeof(sid));
			extract_json_str(body, "control_token", ctok, sizeof(ctok));
			extract_json_str(body, "type", kind, sizeof(kind));
			if (kind[0] == '\0') snprintf(kind, sizeof(kind), "mouse");
			csg_bv_session_t *s = bv_find_session(sid);
			if (!s || !ct_str_eq(ctok, s->control_token)) {
				send_json(cfd, 401, "Unauthorized", "{\"ok\":false,\"error\":\"invalid_session_or_token\"}");
			} else {
				int x = s->cursor_x, y = s->cursor_y;
				if (extract_json_int(body, "x", &x)) s->cursor_x = x;
				if (extract_json_int(body, "y", &y)) s->cursor_y = y;
				s->input_events++;
				s->frame_seq++;
				s->expires_ms = now_ms + CSG_BV_SESSION_TTL_MS;
				char ekind[80];
				json_escape_into(kind, ekind, sizeof(ekind));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"session_id\":\"%s\",\"input_type\":\"%s\","
				         "\"x\":%d,\"y\":%d,\"lease_holder\":\"%s\","
				         "\"input_events\":%u,\"frame_seq\":%u}",
				         s->session_id, ekind, s->cursor_x, s->cursor_y,
				         s->lease_holder, s->input_events, s->frame_seq);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/browser/frame") == 0) {
			char sid[40] = "";
			extract_query_param(query_str, "session_id", sid, sizeof(sid));
			csg_bv_session_t *s = bv_find_session(sid);
			if (!s) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"session_not_found\"}");
			} else {
				char eurl[320];
				json_escape_into(s->url, eurl, sizeof(eurl));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"session_id\":\"%s\",\"owner\":\"devbox\","
				         "\"transport\":\"stomp-remote-worker\",\"lease_holder\":\"%s\","
				         "\"mode\":\"%s\",\"url\":\"%s\",\"width\":%u,\"height\":%u,"
				         "\"frame_seq\":%u,\"format\":\"webp-delta\"}",
				         s->session_id, s->lease_holder, s->mode, eurl,
				         (unsigned)s->width, (unsigned)s->height, s->frame_seq);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/tools") == 0) {
			render_tools_catalog_json(&mcp, out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/tools/call") == 0) {
			char tname[64] = "";
			char args_obj[2048] = "{}";
			if (!extract_json_str(body, "name", tname, sizeof(tname))) {
				extract_json_str(body, "tool", tname, sizeof(tname));
			}
			extract_json_obj(body, "arguments", args_obj, sizeof(args_obj));
			const char *arg_src = (strcmp(args_obj, "{}") != 0) ? args_obj : body;
			if (tname[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_tool_name\"}");
			} else if (strcmp(tname, "read_file") == 0) {
				char fpath[256] = "";
				if (!extract_json_str(arg_src, "Path", fpath, sizeof(fpath))) {
					extract_json_str(arg_src, "path", fpath, sizeof(fpath));
				}
				if (!safe_read_path_allowed(fpath)) {
					send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"path_not_allowed\"}");
				} else {
					FILE *rf = fopen(fpath, "rb");
					if (!rf) {
						send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"file_not_found\"}");
					} else {
						size_t rbytes = fread(tool_res, 1u, sizeof(tool_res) - 1u, rf);
						tool_res[rbytes] = '\0';
						fclose(rf);
						char epath[320];
						json_escape_into(fpath, epath, sizeof(epath));
						json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"tool\":\"read_file\",\"path\":\"%s\","
						         "\"bytes\":%zu,\"content\":\"%s\"}",
						         epath, rbytes, escaped_res);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			} else if (strcmp(tname, "update_focus") == 0) {
				char focus[256] = "";
				extract_json_str(arg_src, "focus", focus, sizeof(focus));
				if (focus[0] == '\0') {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_focus\"}");
				} else {
					snprintf(g_orch_focus, sizeof(g_orch_focus), "%.255s", focus);
					csg_goal_t *ag = find_active_goal();
					if (ag) {
						snprintf(ag->focus, sizeof(ag->focus), "%.255s", focus);
						ag->updated_at = now_ms;
					}
					char efoc[384];
					json_escape_into(g_orch_focus, efoc, sizeof(efoc));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"tool\":\"update_focus\",\"focus\":\"%s\"}", efoc);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(tname, "update_steps") == 0) {
				char steps_raw[1536] = "";
				extract_json_array_str(arg_src, "\"Steps\"", "\"steps\"", steps_raw, sizeof(steps_raw));
				if (steps_raw[0] == '[') {
					snprintf(g_orch_steps_json, sizeof(g_orch_steps_json), "%s", steps_raw);
				} else {
					snprintf(g_orch_steps_json, sizeof(g_orch_steps_json), "[]");
				}
				csg_goal_t *ag = find_active_goal();
				if (ag) {
					snprintf(ag->steps_json, sizeof(ag->steps_json), "%.1535s", g_orch_steps_json);
					ag->updated_at = now_ms;
				}
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"tool\":\"update_steps\",\"steps\":%s}",
				         g_orch_steps_json);
				send_json(cfd, 200, "OK", out_buf);
			} else if (strcmp(tname, "post_message") == 0) {
				char msg[256] = "";
				extract_json_str(arg_src, "text", msg, sizeof(msg));
				board_push("orchestrator", msg, now_ms);
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"tool\":\"post_message\",\"seq\":%u}", g_board_seq);
				send_json(cfd, 200, "OK", out_buf);
			} else if (strcmp(tname, "read_board") == 0) {
				size_t pos = (size_t)snprintf(out_buf, out_buf_cap,
				                              "{\"ok\":true,\"tool\":\"read_board\",\"head\":%u,\"messages\":[",
				                              g_board_seq);
				for (size_t i = 0u; i < g_board_len && pos + 512u < out_buf_cap; i++) {
					char es[96], et[384];
					json_escape_into(g_board_posts[i].sender, es, sizeof(es));
					json_escape_into(g_board_posts[i].text, et, sizeof(et));
					clamp_snprintf_pos(&pos, out_buf_cap, snprintf(
						out_buf + pos, out_buf_cap - pos,
						"%s{\"seq\":%u,\"agent\":\"%s\",\"text\":\"%s\",\"ts_ms\":%llu}",
						i ? "," : "", g_board_posts[i].seq, es, et,
						(unsigned long long)g_board_posts[i].ts_ms
					));
				}
				snprintf(out_buf + pos, out_buf_cap - pos, "]}");
				send_json(cfd, 200, "OK", out_buf);
			} else if (strcmp(tname, "call_mcp_tool") == 0) {
				char mt[64] = "", margs[1024] = "{}";
				if (!extract_json_str(arg_src, "ToolName", mt, sizeof(mt))) {
					extract_json_str(arg_src, "tool_name", mt, sizeof(mt));
				}
				extract_json_obj(arg_src, "Arguments", margs, sizeof(margs));
				if (mt[0] == '\0' || !mcp.connected) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"mcp_tool_unavailable\"}");
				} else {
					tool_res[0] = '\0';
					bool ok = csg_mcp_client_call_tool(&mcp, mt, margs, tool_res, sizeof(tool_res), NULL, 0u);
					json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":%s,\"tool\":\"call_mcp_tool\",\"mcp_tool\":\"%s\",\"result\":\"%s\"}",
					         ok ? "true" : "false", mt, escaped_res);
					send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
				}
			} else if (csg_orch_agy_tool_exists(tname)) {
				char etname[96];
				json_escape_into(tname, etname, sizeof(etname));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"tool\":\"%s\",\"source\":\"antigravity\","
				         "\"dispatched\":true,\"ts_ms\":%llu}",
				         etname, (unsigned long long)now_ms);
				send_json(cfd, 200, "OK", out_buf);
			} else if (mcp.connected) {
				tool_res[0] = '\0';
				bool ok = csg_mcp_client_call_tool(&mcp, tname, args_obj, tool_res, sizeof(tool_res), NULL, 0u);
				json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":%s,\"tool\":\"%s\",\"source\":\"holywisp-mcp\",\"result\":\"%s\"}",
				         ok ? "true" : "false", tname, escaped_res);
				send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
			} else {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_tool\"}");
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/thread/snapshot.bin") == 0) {
			char cid[80] = "", lim_s[16] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
			int lim = lim_s[0] ? atoi(lim_s) : 120;
			handle_thread_snapshot_bin(cfd, cid, lim);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/thread/snapshot") == 0) {
			char cid[80] = "", lim_s[16] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
			int lim = lim_s[0] ? atoi(lim_s) : 120;
			handle_thread_snapshot(cfd, cid, lim);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/overview") == 0) {
			char cid[80] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			const char *cached = NULL;
			get_cached_overview_json(cid, &cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/js2wasm/status") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			j2w_host_ensure_init();
#ifdef CSG_HAVE_JS2WASM_RUNNER
			const bool has_runner = true;
#else
			const bool has_runner = false;
#endif
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"enabled\":true,\"warm_count\":%u,"
			         "\"active_bytes\":%llu,\"max_warm\":%u,\"node_count\":%u,"
			         "\"patch_bytes\":%llu,\"ops_count\":%u,\"eval_count\":%llu,\"runner\":%s}",
			         (unsigned)csg_j2w_host_warm_count(&g_j2w_host),
			         (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host),
			         (unsigned)g_j2w_host.max_warm,
			         (unsigned)csg_j2w_host_active_node_count(&g_j2w_host),
			         (unsigned long long)csg_j2w_host_last_patch_bytes(&g_j2w_host),
			         (unsigned)csg_j2w_host_last_ops_count(&g_j2w_host),
			         (unsigned long long)csg_j2w_host_eval_count(&g_j2w_host),
			         has_runner ? "true" : "false");
			send_json(cfd, 200, "OK", out_buf);
#else
			send_json(cfd, 200, "OK",
			          "{\"ok\":true,\"enabled\":false,\"warm_count\":0,"
			          "\"active_bytes\":0,\"max_warm\":0,\"node_count\":0,"
			          "\"patch_bytes\":0,\"ops_count\":0,\"eval_count\":0,\"runner\":false}");
#endif
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/js2wasm/snapshot") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			j2w_host_ensure_init();
#ifdef CSG_HAVE_JS2WASM_RUNNER
			const bool has_runner = true;
#else
			const bool has_runner = false;
#endif
			static _Thread_local char j2w_snap_patch_hex[CSG_VDOM_PATCH_CAP * 2u + 1u];
			static _Thread_local char j2w_snap_nodes[65536];
			j2w_snap_patch_hex[0] = '\0';
			j2w_snap_nodes[0] = '\0';
			size_t patch_bytes = csg_j2w_host_last_patch_bytes(&g_j2w_host);
			if (patch_bytes > 0u) {
				(void)csg_j2w_host_last_patch_hex(&g_j2w_host,
				                                  j2w_snap_patch_hex,
				                                  sizeof(j2w_snap_patch_hex));
			}
			size_t nodes_len = csg_j2w_host_snapshot_nodes_json(&g_j2w_host,
			                                                    j2w_snap_nodes,
			                                                    sizeof(j2w_snap_nodes));
			const char *nodes_ptr = (nodes_len > 0u && j2w_snap_nodes[0] == '[')
			                            ? j2w_snap_nodes
			                            : "[]";
			int snap_n = snprintf(out_buf, out_buf_cap,
			                      "{\"ok\":true,\"enabled\":true,\"warm_count\":%u,"
			                      "\"node_count\":%u,\"patch_bytes\":%llu,"
			                      "\"ops_count\":%u,\"eval_count\":%llu,"
			                      "\"active_bytes\":%llu,\"runner\":%s,"
			                      "\"patch_hex\":\"%s\",\"nodes\":%s}",
			                      (unsigned)csg_j2w_host_warm_count(&g_j2w_host),
			                      (unsigned)csg_j2w_host_active_node_count(&g_j2w_host),
			                      (unsigned long long)patch_bytes,
			                      (unsigned)csg_j2w_host_last_ops_count(&g_j2w_host),
			                      (unsigned long long)csg_j2w_host_eval_count(&g_j2w_host),
			                      (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host),
			                      has_runner ? "true" : "false",
			                      j2w_snap_patch_hex,
			                      nodes_ptr);
			if (snap_n > 0 && (size_t)snap_n < out_buf_cap) {
				send_json(cfd, 200, "OK", out_buf);
			} else {
				send_json(cfd, 500, "Internal Server Error",
				          "{\"ok\":false,\"error\":\"snapshot_response_overflow\"}");
			}
#else
			send_json(cfd, 200, "OK",
			          "{\"ok\":true,\"enabled\":false,\"warm_count\":0,"
			          "\"node_count\":0,\"patch_bytes\":0,\"ops_count\":0,"
			          "\"eval_count\":0,\"active_bytes\":0,\"runner\":false,"
			          "\"patch_hex\":\"\",\"nodes\":[]}");
#endif
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/js2wasm/switch") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			char cid[CSG_J2W_CONV_ID_MAX] = "";
			static _Thread_local char j2w_script[65536];
			j2w_script[0] = '\0';
			extract_json_str(body, "id", cid, sizeof(cid));
			bool has_script = extract_json_str(body, "script", j2w_script, sizeof(j2w_script));
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else {
				j2w_host_ensure_init();
				bool ok = csg_j2w_host_switch_chat(&g_j2w_host, cid, has_script ? j2w_script : NULL);
				if (!ok) {
					send_json(cfd, 422, "Unprocessable Entity",
					          "{\"ok\":false,\"enabled\":true,\"error\":\"switch_failed\"}");
				} else {
					char ecid[CSG_J2W_CONV_ID_MAX * 2u];
					json_escape_into(cid, ecid, sizeof(ecid));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"enabled\":true,\"active_id\":\"%s\","
					         "\"warm_count\":%u,\"active_bytes\":%llu,\"max_warm\":%u,"
					         "\"node_count\":%u,\"patch_bytes\":%llu,"
					         "\"ops_count\":%u,\"eval_count\":%llu}",
					         ecid,
					         (unsigned)csg_j2w_host_warm_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host),
					         (unsigned)g_j2w_host.max_warm,
					         (unsigned)csg_j2w_host_active_node_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_last_patch_bytes(&g_j2w_host),
					         (unsigned)csg_j2w_host_last_ops_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_eval_count(&g_j2w_host));
					send_json(cfd, 200, "OK", out_buf);
				}
			}
#else
			send_json(cfd, 501, "Not Implemented",
			          "{\"ok\":false,\"enabled\":false,\"error\":\"js2wasm_chat_host_disabled\"}");
#endif
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/js2wasm/dispatch") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			int node_id_i = -1;
			int event_mask_i = 0;
			bool has_node = extract_json_int(body, "node_id", &node_id_i);
			bool has_mask = extract_json_int(body, "event_mask", &event_mask_i);
			static _Thread_local char j2w_dispatch_script[65536];
			j2w_dispatch_script[0] = '\0';
			bool has_script = extract_json_str(body, "script", j2w_dispatch_script,
			                                   sizeof(j2w_dispatch_script)) &&
			                  j2w_dispatch_script[0] != '\0';
			bool has_event_args = has_node || has_mask;
			bool valid_event_args = has_node && has_mask &&
			                        node_id_i >= 0 && node_id_i <= 65535 &&
			                        event_mask_i > 0 && event_mask_i <= 255;
			if ((!has_script && !valid_event_args) || (has_event_args && !valid_event_args)) {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"invalid_dispatch_args\"}");
			} else {
				j2w_host_ensure_init();
				bool dispatched = false;
				if (valid_event_args) {
					static _Thread_local char j2w_payload[4096];
					j2w_payload[0] = '\0';
					bool has_payload = extract_json_str(body, "payload", j2w_payload, sizeof(j2w_payload));
					dispatched = csg_j2w_host_dispatch(
						&g_j2w_host,
						(uint16_t)node_id_i,
						(uint8_t)event_mask_i,
						has_payload ? j2w_payload : NULL,
						has_payload ? strlen(j2w_payload) : 0u
					);
				}
				size_t eval_patch_bytes = 0u;
				bool eval_ok = true;
				if (has_script) {
					eval_ok = csg_j2w_host_eval(&g_j2w_host, j2w_dispatch_script, &eval_patch_bytes);
				}
				if (has_script && !eval_ok) {
					send_json(cfd, 422, "Unprocessable Entity",
					          "{\"ok\":false,\"enabled\":true,\"error\":\"eval_failed\"}");
				} else {
					size_t patch_bytes = has_script ? eval_patch_bytes
					                                : csg_j2w_host_last_patch_bytes(&g_j2w_host);
					static _Thread_local char j2w_dispatch_patch_hex[CSG_VDOM_PATCH_CAP * 2u + 1u];
					j2w_dispatch_patch_hex[0] = '\0';
					if (patch_bytes > 0u) {
						(void)csg_j2w_host_last_patch_hex(&g_j2w_host,
						                                  j2w_dispatch_patch_hex,
						                                  sizeof(j2w_dispatch_patch_hex));
					}
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"enabled\":true,\"dispatched\":%s,"
					         "\"evaluated\":%s,\"node_id\":%u,\"event_mask\":%u,"
					         "\"node_count\":%u,\"patch_bytes\":%llu,"
					         "\"ops_count\":%u,\"eval_count\":%llu,"
					         "\"active_bytes\":%llu,\"patch_hex\":\"%s\"}",
					         dispatched ? "true" : "false",
					         has_script ? "true" : "false",
					         valid_event_args ? (unsigned)node_id_i : 0u,
					         valid_event_args ? (unsigned)event_mask_i : 0u,
					         (unsigned)csg_j2w_host_active_node_count(&g_j2w_host),
					         (unsigned long long)patch_bytes,
					         (unsigned)csg_j2w_host_last_ops_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_eval_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host),
					         j2w_dispatch_patch_hex);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
#else
			send_json(cfd, 501, "Not Implemented",
			          "{\"ok\":false,\"enabled\":false,\"error\":\"js2wasm_chat_host_disabled\"}");
#endif
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/js2wasm/batch") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			const char *p = body ? body : "";
			while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
			bool json_valid = (*p == '{');
			const char *arr_p = NULL;
			if (json_valid) {
				const char *k = strstr(p, "\"actions\"");
				if (k) {
					k += 9;
					while (*k == ' ' || *k == '\t' || *k == '\r' || *k == '\n') k++;
					if (*k == ':') {
						k++;
						while (*k == ' ' || *k == '\t' || *k == '\r' || *k == '\n') k++;
						if (*k == '[') {
							arr_p = k + 1;
						}
					}
				}
			}
			if (!arr_p) {
				send_json(cfd, 400, "Bad Request",
				          "{\"ok\":false,\"error\":\"invalid_batch_json\"}");
			} else {
				const char *item_ptrs[8];
				size_t item_lens[8];
				uint32_t action_count = 0u;
				bool parse_ok = true;
				bool too_many = false;
				const char *q = arr_p;
				while (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n') q++;
				if (*q == ']') {
					q++;
				} else {
					for (;;) {
						while (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n') q++;
						if (*q != '{') {
							parse_ok = false;
							break;
						}
						const char *obj_start = q;
						int depth = 0;
						bool in_str = false;
						while (*q) {
							char c = *q++;
							if (in_str) {
								if (c == '\\' && *q) {
									q++;
								} else if (c == '"') {
									in_str = false;
								}
								continue;
							}
							if (c == '"') {
								in_str = true;
							} else if (c == '{') {
								depth++;
							} else if (c == '}') {
								depth--;
								if (depth == 0) break;
							}
						}
						if (depth != 0 || in_str) {
							parse_ok = false;
							break;
						}
						if (action_count >= 8u) {
							too_many = true;
							break;
						}
						item_ptrs[action_count] = obj_start;
						item_lens[action_count] = (size_t)(q - obj_start);
						action_count++;

						while (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n') q++;
						if (*q == ',') {
							q++;
							continue;
						}
						if (*q == ']') {
							q++;
							break;
						}
						parse_ok = false;
						break;
					}
				}

				static _Thread_local char j2w_batch_item[65536];
				static _Thread_local char j2w_batch_script[65536];
				static _Thread_local char j2w_batch_payload[4096];

				if (parse_ok && !too_many) {
					for (uint32_t i = 0u; i < action_count; i++) {
						if (item_lens[i] == 0u || item_lens[i] >= sizeof(j2w_batch_item)) {
							parse_ok = false;
							break;
						}
						memcpy(j2w_batch_item, item_ptrs[i], item_lens[i]);
						j2w_batch_item[item_lens[i]] = '\0';
						int node_id_i = -1;
						int event_mask_i = 0;
						bool has_node = extract_json_int(j2w_batch_item, "node_id", &node_id_i);
						bool has_mask = extract_json_int(j2w_batch_item, "event_mask", &event_mask_i);
						j2w_batch_script[0] = '\0';
						bool has_script = extract_json_str(j2w_batch_item, "script", j2w_batch_script,
						                                   sizeof(j2w_batch_script)) &&
						                  j2w_batch_script[0] != '\0';
						bool has_event_args = has_node || has_mask;
						bool valid_event_args = has_node && has_mask &&
						                        node_id_i >= 0 && node_id_i <= 65535 &&
						                        event_mask_i > 0 && event_mask_i <= 255;
						if ((!has_script && !valid_event_args) || (has_event_args && !valid_event_args)) {
							parse_ok = false;
							break;
						}
					}
				}

				if (too_many) {
					send_json(cfd, 400, "Bad Request",
					          "{\"ok\":false,\"error\":\"too_many_actions\"}");
				} else if (!parse_ok) {
					send_json(cfd, 400, "Bad Request",
					          "{\"ok\":false,\"error\":\"invalid_batch_json\"}");
				} else {
					j2w_host_ensure_init();
					uint32_t executed = 0u;
					uint32_t eval_failed = 0u;
					size_t total_patch_bytes = 0u;
					uint32_t total_ops_count = 0u;

					for (uint32_t i = 0u; i < action_count; i++) {
						memcpy(j2w_batch_item, item_ptrs[i], item_lens[i]);
						j2w_batch_item[item_lens[i]] = '\0';
						int node_id_i = -1;
						int event_mask_i = 0;
						bool has_node = extract_json_int(j2w_batch_item, "node_id", &node_id_i);
						bool has_mask = extract_json_int(j2w_batch_item, "event_mask", &event_mask_i);
						bool valid_event_args = has_node && has_mask &&
						                        node_id_i >= 0 && node_id_i <= 65535 &&
						                        event_mask_i > 0 && event_mask_i <= 255;
						j2w_batch_script[0] = '\0';
						bool has_script = extract_json_str(j2w_batch_item, "script", j2w_batch_script,
						                                   sizeof(j2w_batch_script)) &&
						                  j2w_batch_script[0] != '\0';

						if (valid_event_args) {
							j2w_batch_payload[0] = '\0';
							bool has_payload = extract_json_str(j2w_batch_item, "payload",
							                                    j2w_batch_payload,
							                                    sizeof(j2w_batch_payload));
							(void)csg_j2w_host_dispatch(
								&g_j2w_host,
								(uint16_t)node_id_i,
								(uint8_t)event_mask_i,
								has_payload ? j2w_batch_payload : NULL,
								has_payload ? strlen(j2w_batch_payload) : 0u
							);
						}

						if (has_script) {
							size_t eval_patch_bytes = 0u;
							if (csg_j2w_host_eval(&g_j2w_host, j2w_batch_script, &eval_patch_bytes)) {
								executed++;
								total_patch_bytes += eval_patch_bytes;
								total_ops_count += csg_j2w_host_last_ops_count(&g_j2w_host);
							} else {
								eval_failed++;
							}
						} else {
							executed++;
							total_patch_bytes += csg_j2w_host_last_patch_bytes(&g_j2w_host);
							total_ops_count += csg_j2w_host_last_ops_count(&g_j2w_host);
						}
					}

					static _Thread_local char j2w_batch_patch_hex[CSG_VDOM_PATCH_CAP * 2u + 1u];
					j2w_batch_patch_hex[0] = '\0';
					if (total_patch_bytes > 0u) {
						(void)csg_j2w_host_last_patch_hex(&g_j2w_host,
						                                  j2w_batch_patch_hex,
						                                  sizeof(j2w_batch_patch_hex));
					}
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":%s,\"enabled\":true,\"count\":%u,\"executed\":%u,"
					         "\"eval_failed\":%u,\"node_count\":%u,\"patch_bytes\":%llu,"
					         "\"ops_count\":%u,\"eval_count\":%llu,\"active_bytes\":%llu,"
					         "\"patch_hex\":\"%s\"}",
					         (eval_failed == 0u) ? "true" : "false",
					         (unsigned)action_count,
					         (unsigned)executed,
					         (unsigned)eval_failed,
					         (unsigned)csg_j2w_host_active_node_count(&g_j2w_host),
					         (unsigned long long)total_patch_bytes,
					         (unsigned)total_ops_count,
					         (unsigned long long)csg_j2w_host_eval_count(&g_j2w_host),
					         (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host),
					         j2w_batch_patch_hex);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
#else
			send_json(cfd, 501, "Not Implemented",
			          "{\"ok\":false,\"enabled\":false,\"error\":\"js2wasm_chat_host_disabled\"}");
#endif
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/js2wasm/evict") == 0) {
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
			j2w_host_ensure_init();
			uint32_t evicted = csg_j2w_host_evict_idle(&g_j2w_host);
			snprintf(out_buf, out_buf_cap,
			         "{\"ok\":true,\"enabled\":true,\"evicted\":%u,"
			         "\"warm_count\":%u,\"active_bytes\":%llu}",
			         (unsigned)evicted,
			         (unsigned)csg_j2w_host_warm_count(&g_j2w_host),
			         (unsigned long long)csg_j2w_host_active_bytes(&g_j2w_host));
			send_json(cfd, 200, "OK", out_buf);
#else
			send_json(cfd, 501, "Not Implemented",
			          "{\"ok\":false,\"enabled\":false,\"error\":\"js2wasm_chat_host_disabled\"}");
#endif
		} else if (strcmp(method, "GET") == 0 && strncmp(raw_path, "/api/conversations/", 19u) == 0 &&
		           strlen(raw_path) > 29u && strcmp(raw_path + strlen(raw_path) - 10u, "/nav-turns") == 0) {
			size_t cid_len = strlen(raw_path) - 19u - 10u;
			char cid[80] = "";
			if (cid_len > 0u && cid_len < sizeof(cid)) {
				memcpy(cid, raw_path + 19u, cid_len);
				cid[cid_len] = '\0';
			}
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else {
				const char *nav_arr = NULL;
				size_t nav_len = get_cached_nav_turns_json(cid, &nav_arr);
				char ecid[112];
				json_escape_into(cid, ecid, sizeof(ecid));
				const size_t nav_resp_cap = 266240u;
				char *nav_resp = (char *)malloc(nav_resp_cap);
				if (!nav_resp) {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
				} else {
					int n = snprintf(nav_resp, nav_resp_cap,
					                 "{\"ok\":true,\"conversation_id\":\"%s\",\"nav_turns\":%.*s}",
					                 ecid, (int)nav_len, nav_arr ? nav_arr : "[]");
					if (n > 0) send_http(cfd, 200, "OK", "application/json; charset=utf-8",
					                     (const uint8_t *)nav_resp, (size_t)n);
					else send_json(cfd, 500, "Internal Server Error", "{\"ok\":false}");
					free(nav_resp);
				}
			}
		} else if (strcmp(method, "GET") == 0 && strncmp(raw_path, "/api/conversations/", 19u) == 0 &&
		           strlen(raw_path) > 28u && strcmp(raw_path + strlen(raw_path) - 9u, "/overview") == 0) {
			size_t cid_len = strlen(raw_path) - 19u - 9u;
			char cid[80] = "";
			if (cid_len > 0u && cid_len < sizeof(cid)) {
				memcpy(cid, raw_path + 19u, cid_len);
				cid[cid_len] = '\0';
			}
			const char *cached = NULL;
			get_cached_overview_json(cid, &cached);
			send_json(cfd, 200, "OK", cached);
		} else if (strcmp(method, "GET") == 0 && strncmp(raw_path, "/api/conversations/", 19u) == 0 &&
		           strchr(raw_path + 19u, '/') == NULL && raw_path[19] != '\0') {
			const char *cid = raw_path + 19u;
			if (!is_safe_conv_id(cid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_conversation_id\"}");
			} else if (render_single_conversation_json(cid, out_buf, out_buf_cap) > 0u) {
				send_json(cfd, 200, "OK", out_buf);
			} else {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"conversation_not_found\"}");
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/files") == 0) {
			char cid[80] = "", q_raw[256] = "", q_dec[256] = "", lim_s[16] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			if (extract_query_param(query_str, "q", q_raw, sizeof(q_raw))) {
				url_decode_into(q_raw, q_dec, sizeof(q_dec));
			}
			extract_query_param(query_str, "limit", lim_s, sizeof(lim_s));
			int lim = lim_s[0] ? atoi(lim_s) : 200;
			render_files_json(cid, q_dec, lim, out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/file") == 0) {
			char cid[80] = "", p_raw[512] = "", p_dec[512] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			if (extract_query_param(query_str, "path", p_raw, sizeof(p_raw))) {
				url_decode_into(p_raw, p_dec, sizeof(p_dec));
			}
			handle_api_file(cfd, cid, p_dec);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/diff") == 0) {
			char cid[80] = "", f_raw[256] = "", f_dec[256] = "";
			extract_query_param(query_str, "id", cid, sizeof(cid));
			extract_query_param(query_str, "file", f_raw, sizeof(f_raw));
			if (f_raw[0] != '\0') {
				url_decode_into(f_raw, f_dec, sizeof(f_dec));
				if (!is_safe_rel_diff_path(f_dec)) {
					send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_diff_path\"}");
					return;
				}
			}
			if (f_dec[0] == '\0') {
				const char *cached = NULL;
				get_cached_diff_json(cid, &cached);
				send_json(cfd, 200, "OK", cached);
			} else {
				render_diff_json(cid, f_dec, out_buf, out_buf_cap);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/subagents") == 0) {
			render_subagents_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/subagents/define") == 0) {
			char sname[48] = "", sdesc[160] = "", sinstr[256] = "", smod[64] = "orchestrator";
			if (!extract_json_str(body, "name", sname, sizeof(sname))) {
				extract_json_str(body, "Name", sname, sizeof(sname));
			}
			if (!extract_json_str(body, "description", sdesc, sizeof(sdesc))) {
				extract_json_str(body, "Description", sdesc, sizeof(sdesc));
			}
			if (!extract_json_str(body, "instructions", sinstr, sizeof(sinstr))) {
				extract_json_str(body, "Instructions", sinstr, sizeof(sinstr));
			}
			if (!extract_json_str(body, "model", smod, sizeof(smod))) {
				extract_json_str(body, "Model", smod, sizeof(smod));
			}
			if (smod[0] == '\0') snprintf(smod, sizeof(smod), "orchestrator");
			if (sname[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_subagent_name\"}");
			} else if (g_subagent_def_len >= CSG_SUBAGENT_DEF_MAX) {
				send_json(cfd, 429, "Too Many Requests", "{\"ok\":false,\"error\":\"subagent_def_limit_reached\"}");
			} else {
				csg_subagent_def_t *d = &g_subagent_defs[g_subagent_def_len++];
				memset(d, 0, sizeof(*d));
				d->active = true;
				snprintf(d->name, sizeof(d->name), "%s", sname);
				snprintf(d->description, sizeof(d->description), "%s", sdesc);
				snprintf(d->instructions, sizeof(d->instructions), "%s", sinstr);
				snprintf(d->model, sizeof(d->model), "%s", smod);
				char ename[96], emod[96];
				json_escape_into(d->name, ename, sizeof(ename));
				json_escape_into(d->model, emod, sizeof(emod));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"defined\":true,\"name\":\"%s\",\"model\":\"%s\",\"definitions_count\":%zu}",
				         ename, emod, g_subagent_def_len);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/subagents/invoke") == 0) {
			char sname[48] = "", sprompt[256] = "", smod[64] = "orchestrator";
			if (!extract_json_str(body, "name", sname, sizeof(sname))) {
				extract_json_str(body, "Name", sname, sizeof(sname));
			}
			if (!extract_json_str(body, "prompt", sprompt, sizeof(sprompt))) {
				extract_json_str(body, "Prompt", sprompt, sizeof(sprompt));
			}
			if (!extract_json_str(body, "model", smod, sizeof(smod))) {
				extract_json_str(body, "Model", smod, sizeof(smod));
			}
			if (smod[0] == '\0') snprintf(smod, sizeof(smod), "orchestrator");
			if (sname[0] == '\0' || sprompt[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_name_or_prompt\"}");
			} else if (g_subagent_len >= CSG_SUBAGENT_MAX) {
				send_json(cfd, 429, "Too Many Requests", "{\"ok\":false,\"error\":\"subagent_limit_reached\"}");
			} else {
				csg_subagent_inst_t *s = &g_subagents[g_subagent_len++];
				memset(s, 0, sizeof(*s));
				s->active = true;
				gen_hex_token(s->id, 12u);
				snprintf(s->name, sizeof(s->name), "%s", sname);
				snprintf(s->status, sizeof(s->status), "running");
				snprintf(s->model, sizeof(s->model), "%s", smod);
				snprintf(s->prompt, sizeof(s->prompt), "%s", sprompt);
				s->created_ms = now_ms;
				s->updated_ms = now_ms;
				board_push(s->name, s->prompt, now_ms);
				char ename[96], emod[96];
				json_escape_into(s->name, ename, sizeof(ename));
				json_escape_into(s->model, emod, sizeof(emod));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"subagent_id\":\"%s\",\"name\":\"%s\","
				         "\"status\":\"%s\",\"model\":\"%s\",\"board_seq\":%u}",
				         s->id, ename, s->status, emod, g_board_seq);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/subagents/message") == 0) {
			char target[48] = "", msg[256] = "";
			if (!extract_json_str(body, "subagent_id", target, sizeof(target))) {
				if (!extract_json_str(body, "id", target, sizeof(target))) {
					extract_json_str(body, "name", target, sizeof(target));
				}
			}
			if (!extract_json_str(body, "message", msg, sizeof(msg))) {
				extract_json_str(body, "text", msg, sizeof(msg));
			}
			csg_subagent_inst_t *s = find_subagent(target);
			if (!s) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"subagent_not_found\"}");
			} else if (msg[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_message\"}");
			} else if (strcmp(s->status, "killed") == 0) {
				send_json(cfd, 409, "Conflict", "{\"ok\":false,\"error\":\"subagent_already_killed\"}");
			} else {
				snprintf(s->last_message, sizeof(s->last_message), "%s", msg);
				s->message_count++;
				s->updated_ms = now_ms;
				board_push(s->name, msg, now_ms);
				char ename[96], emsg[384];
				json_escape_into(s->name, ename, sizeof(ename));
				json_escape_into(s->last_message, emsg, sizeof(emsg));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"delivered\":true,\"subagent_id\":\"%s\",\"name\":\"%s\","
				         "\"message_count\":%u,\"last_message\":\"%s\",\"board_seq\":%u}",
				         s->id, ename, s->message_count, emsg, g_board_seq);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/subagents/kill") == 0) {
			char target[48] = "";
			if (!extract_json_str(body, "subagent_id", target, sizeof(target))) {
				if (!extract_json_str(body, "id", target, sizeof(target))) {
					extract_json_str(body, "name", target, sizeof(target));
				}
			}
			csg_subagent_inst_t *s = find_subagent(target);
			if (!s) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"subagent_not_found\"}");
			} else {
				snprintf(s->status, sizeof(s->status), "killed");
				s->updated_ms = now_ms;
				board_push("orchestrator", "killed subagent", now_ms);
				char ename[96];
				json_escape_into(s->name, ename, sizeof(ename));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"subagent_id\":\"%s\",\"name\":\"%s\",\"status\":\"killed\"}",
				         s->id, ename);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/goals") == 0) {
			render_goals_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/goals") == 0) {
			char title[160] = "", focus[256] = "", steps_raw[1536] = "";
			int max_iter = 0;
			extract_json_str(body, "title", title, sizeof(title));
			extract_json_str(body, "focus", focus, sizeof(focus));
			extract_json_array_str(body, "\"steps\"", "\"Steps\"", steps_raw, sizeof(steps_raw));
			extract_json_int(body, "max_iterations", &max_iter);
			if (title[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_goal_title\"}");
			} else if (g_goals_len >= CSG_GOALS_MAX) {
				send_json(cfd, 429, "Too Many Requests", "{\"ok\":false,\"error\":\"goal_limit_reached\"}");
			} else {
				csg_goal_t *g = &g_goals[g_goals_len++];
				memset(g, 0, sizeof(*g));
				g->active = true;
				gen_hex_token(g->id, 12u);
				snprintf(g->title, sizeof(g->title), "%s", title);
				snprintf(g->status, sizeof(g->status), "active");
				snprintf(g->focus, sizeof(g->focus), "%s", focus[0] ? focus : title);
				snprintf(g->steps_json, sizeof(g->steps_json), "%s", steps_raw[0] == '[' ? steps_raw : "[]");
				g->iteration = 0u;
				g->max_iterations = max_iter > 0 ? (uint32_t)max_iter : 20u;
				g->updated_at = now_ms;
				char gbuf[2304];
				render_single_goal_json(g, gbuf, sizeof(gbuf));
				snprintf(out_buf, out_buf_cap, "{\"ok\":true,\"goal\":%s}", gbuf);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/goals/update") == 0) {
			char gid[40] = "", status[16] = "", focus[256] = "", steps_raw[1536] = "";
			extract_json_str(body, "id", gid, sizeof(gid));
			extract_json_str(body, "status", status, sizeof(status));
			extract_json_str(body, "focus", focus, sizeof(focus));
			extract_json_array_str(body, "\"steps\"", "\"Steps\"", steps_raw, sizeof(steps_raw));
			csg_goal_t *g = gid[0] ? find_goal_by_id(gid) : find_active_goal();
			if (!g) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"goal_not_found\"}");
			} else {
				if (status[0] != '\0') {
					if (strcmp(status, "active") == 0 || strcmp(status, "paused") == 0 ||
					    strcmp(status, "completed") == 0 || strcmp(status, "failed") == 0) {
						snprintf(g->status, sizeof(g->status), "%s", status);
					}
				}
				if (focus[0] != '\0') {
					snprintf(g->focus, sizeof(g->focus), "%s", focus);
					snprintf(g_orch_focus, sizeof(g_orch_focus), "%.255s", focus);
				}
				if (steps_raw[0] == '[') {
					snprintf(g->steps_json, sizeof(g->steps_json), "%s", steps_raw);
					snprintf(g_orch_steps_json, sizeof(g_orch_steps_json), "%s", steps_raw);
				}
				g->iteration++;
				g->updated_at = now_ms;
				char gbuf[2304];
				render_single_goal_json(g, gbuf, sizeof(gbuf));
				snprintf(out_buf, out_buf_cap, "{\"ok\":true,\"goal\":%s}", gbuf);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/goals/cancel") == 0) {
			char gid[40] = "";
			extract_json_str(body, "id", gid, sizeof(gid));
			cancel_goal_idempotent_json(gid, now_ms, out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/terminal/exec") == 0) {
			char cmd[4096] = "", cwd_in[512] = "", req_host[64] = "", target_host[64] = "devbox";
			char eff_cwd[1024] = "/home/dev/src/cantseegravity";
			extract_json_str(body, "command", cmd, sizeof(cmd));
			extract_json_str(body, "cwd", cwd_in, sizeof(cwd_in));
			extract_json_str(body, "host", req_host, sizeof(req_host));
			if (req_host[0] != '\0') {
				if (strcmp(req_host, "local") == 0) snprintf(target_host, sizeof(target_host), "devbox");
				else snprintf(target_host, sizeof(target_host), "%s", req_host);
			} else {
				get_active_ssh_host(target_host, sizeof(target_host));
			}
			bool is_remote_ssh = (strcmp(target_host, "devbox") != 0 && strcmp(target_host, "local") != 0);
			if (cmd[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_command\"}");
			} else if (is_remote_ssh && !is_known_ssh_host(target_host)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"unknown_ssh_host\"}");
			} else {
				if (cwd_in[0] != '\0') {
					if (cwd_in[0] == '~' && (cwd_in[1] == '/' || cwd_in[1] == '\0')) {
						const char *home = getenv("HOME");
						if (!home || !home[0]) home = "/home/dev";
						snprintf(eff_cwd, sizeof(eff_cwd), "%.255s%.510s", home, cwd_in + 1);
					} else {
						snprintf(eff_cwd, sizeof(eff_cwd), "%.511s", cwd_in);
					}
				}
				if (!is_remote_ssh) {
					struct stat cst;
					if (stat(eff_cwd, &cst) != 0 || !S_ISDIR(cst.st_mode)) {
						const char *home = getenv("HOME");
						snprintf(eff_cwd, sizeof(eff_cwd), "%s", (home && home[0]) ? home : "/home/dev");
					}
				}
				int pfd[2] = {-1, -1};
				if (pipe(pfd) != 0) {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"pipe_failed\"}");
				} else {
					pid_t pid = fork();
					if (pid < 0) {
						close(pfd[0]);
						close(pfd[1]);
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"fork_failed\"}");
					} else if (pid == 0) {
						setpgid(0, 0);
						close(pfd[0]);
						dup2(pfd[1], STDOUT_FILENO);
						dup2(pfd[1], STDERR_FILENO);
						close(pfd[1]);
						int devnull = open("/dev/null", O_RDONLY);
						if (devnull >= 0) {
							dup2(devnull, STDIN_FILENO);
							close(devnull);
						}
						unsetenv("CSG_OWNER_AUTH_SECRET");
						unsetenv("ANTHROPIC_API_KEY");
						unsetenv("OPENAI_API_KEY");
						unsetenv("GEMINI_API_KEY");
						unsetenv("CF_API_TOKEN");
						unsetenv("CLOUDFLARE_API_TOKEN");
						unsetenv("GH_TOKEN");
						if (is_remote_ssh) {
							execlp("ssh", "ssh",
							       "-o", "BatchMode=yes",
							       "-o", "ConnectTimeout=5",
							       "-o", "StrictHostKeyChecking=accept-new",
							       target_host, "--", cmd, (char *)NULL);
							_exit(127);
						}
						if (chdir(eff_cwd) != 0) {
							if (chdir("/home/dev") != 0) {
								if (chdir("/") != 0) { _exit(127); }
							}
						}
						setenv("CSG_CMD", cmd, 1);
						setenv("TERM", "xterm-256color", 1);
						const char *wrapper =
							"eval \"$CSG_CMD\"; __csg_ec=$?; "
							"printf '\\n__CSG_PWD__:%s\\n__CSG_EC__:%d\\n' \"$(pwd)\" \"$__csg_ec\"";
						execl("/bin/bash", "bash", "-c", wrapper, (char *)NULL);
						_exit(127);
					} else {
						close(pfd[1]);
						int fl = fcntl(pfd[0], F_GETFL, 0);
						if (fl >= 0) (void)fcntl(pfd[0], F_SETFL, fl | O_NONBLOCK);
						const size_t cap = 65536u;
						char *raw = (char *)malloc(cap + 1u);
						size_t used = 0u;
						bool timed_out = false;
						int timeout_ms = 10000;
						(void)extract_json_int(body, "timeout_ms", &timeout_ms);
						if (timeout_ms < 1000) timeout_ms = 1000;
						if (timeout_ms > 30000) timeout_ms = 30000;
						uint64_t deadline = now_epoch_ms() + (uint64_t)timeout_ms;
						if (raw) {
							raw[0] = '\0';
							for (;;) {
								uint64_t cur = now_epoch_ms();
								if (cur >= deadline) {
									timed_out = true;
									kill(-pid, SIGKILL);
									break;
								}
								int wait_ms = (int)(deadline - cur);
								if (wait_ms > 200) wait_ms = 200;
								struct pollfd pf;
								pf.fd = pfd[0];
								pf.events = POLLIN;
								pf.revents = 0;
								int pr = poll(&pf, 1, wait_ms);
								if (pr > 0) {
									char chunk[4096];
									ssize_t nr = read(pfd[0], chunk, sizeof(chunk));
									if (nr > 0) {
										size_t take = (size_t)nr;
										if (used + take > cap) take = cap - used;
										if (take > 0) {
											memcpy(raw + used, chunk, take);
											used += take;
											raw[used] = '\0';
										}
									} else if (nr == 0) {
										break;
									} else if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
										break;
									}
								} else if (pr < 0 && errno != EINTR) {
									break;
								}
							}
						}
						close(pfd[0]);
						int wstatus = 0;
						waitpid(pid, &wstatus, 0);
						int exit_code = timed_out ? 124 : (WIFEXITED(wstatus) ? WEXITSTATUS(wstatus) : 1);
						char next_cwd[1024];
						snprintf(next_cwd, sizeof(next_cwd), "%.511s", eff_cwd);
						if (raw) {
							char *m_pwd = strstr(raw, "\n__CSG_PWD__:");
							if (m_pwd) {
								char *pstart = m_pwd + strlen("\n__CSG_PWD__:");
								char *pend = strchr(pstart, '\n');
								if (pend) {
									size_t plen = (size_t)(pend - pstart);
									if (plen > 0 && plen < sizeof(next_cwd)) {
										memcpy(next_cwd, pstart, plen);
										next_cwd[plen] = '\0';
									}
									char *m_ec = strstr(pend, "\n__CSG_EC__:");
									if (m_ec) {
										exit_code = atoi(m_ec + strlen("\n__CSG_EC__:"));
									}
								}
								*m_pwd = '\0';
							}
						}
						size_t esc_cap = (raw ? used * 2u : 16u) + 2048u;
						char *esc_out = (char *)malloc(esc_cap);
						char esc_cwd[1024];
						json_escape_into(next_cwd, esc_cwd, sizeof(esc_cwd));
						if (esc_out) {
							json_escape_into(raw ? raw : "", esc_out, esc_cap);
							char esc_host[96];
							json_escape_into(target_host, esc_host, sizeof(esc_host));
							size_t resp_cap = strlen(esc_out) + strlen(esc_cwd) + strlen(esc_host) + 256u;
							char *resp = (char *)malloc(resp_cap);
							if (resp) {
								snprintf(resp, resp_cap,
								         "{\"ok\":true,\"host\":\"%s\",\"exit_code\":%d,\"cwd\":\"%s\",\"output\":\"%s\",\"timed_out\":%s}",
								         esc_host, exit_code, esc_cwd, esc_out, timed_out ? "true" : "false");
								send_json(cfd, 200, "OK", resp);
								free(resp);
							} else {
								send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
							}
							free(esc_out);
						} else {
							send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
						}
						free(raw);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/workspace/grep") == 0) {
			int gstatus = handle_workspace_grep_json(body, out_buf, out_buf_cap);
			send_json(cfd, gstatus,
			          gstatus == 200 ? "OK" : (gstatus == 403 ? "Forbidden" : (gstatus == 400 ? "Bad Request" : "Internal Server Error")),
			          out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/workspace/files") == 0) {
			int fstatus = handle_workspace_files_json(query_str, out_buf, out_buf_cap);
			send_json(cfd, fstatus,
			          fstatus == 200 ? "OK" : (fstatus == 403 ? "Forbidden" : (fstatus == 400 ? "Bad Request" : "Internal Server Error")),
			          out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/schedules") == 0) {
			render_schedules_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/automations") == 0) {
			render_automations_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/automations") == 0) {
			load_automations();
			char aid[48] = "", aname[96] = "", acron[64] = "", aprompt[512] = "", aws[160] = "";
			extract_json_str(body, "id", aid, sizeof(aid));
			extract_json_str(body, "name", aname, sizeof(aname));
			if (!extract_json_str(body, "cron", acron, sizeof(acron))) {
				extract_json_str(body, "schedule", acron, sizeof(acron));
			}
			extract_json_str(body, "prompt", aprompt, sizeof(aprompt));
			if (!extract_json_str(body, "workspace", aws, sizeof(aws))) {
				extract_json_str(body, "project", aws, sizeof(aws));
			}
			bool aen = true;
			(void)extract_json_bool_field(body, "enabled", &aen);
			if (aprompt[0] == '\0' && aname[0] == '\0') {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_name_or_prompt\"}");
			} else {
				csg_automation_t *a = (aid[0] && is_safe_plugin_id(aid)) ? find_automation_by_id(aid) : NULL;
				if (!a) {
					for (size_t i = 0u; i < CSG_AUTOMATIONS_MAX; i++) {
						if (!g_automations[i].used) { a = &g_automations[i]; break; }
					}
					if (a) {
						memset(a, 0, sizeof(*a));
						a->used = true;
						if (aid[0] && is_safe_plugin_id(aid)) {
							snprintf(a->id, sizeof(a->id), "%.47s", aid);
						} else {
							char tok[25];
							gen_hex_token(tok, 8u);
							snprintf(a->id, sizeof(a->id), "auto-%s", tok);
						}
						a->created_at_ms = now_ms;
						snprintf(a->last_status, sizeof(a->last_status), "idle");
					}
				}
				if (!a) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"automations_full\"}");
				} else {
					if (aname[0]) snprintf(a->name, sizeof(a->name), "%.95s", aname);
					else if (a->name[0] == '\0') snprintf(a->name, sizeof(a->name), "%.40s", aprompt);
					if (acron[0]) snprintf(a->cron, sizeof(a->cron), "%.63s", acron);
					else if (a->cron[0] == '\0') snprintf(a->cron, sizeof(a->cron), "0 9 * * *");
					if (aprompt[0]) snprintf(a->prompt, sizeof(a->prompt), "%.511s", aprompt);
					if (aws[0]) snprintf(a->workspace, sizeof(a->workspace), "%.159s", aws);
					a->enabled = aen;
					(void)save_automations();
					char eid[64], ename[160], ecron[96], eprompt[768], ews[224];
					json_escape_into(a->id, eid, sizeof(eid));
					json_escape_into(a->name, ename, sizeof(ename));
					json_escape_into(a->cron, ecron, sizeof(ecron));
					json_escape_into(a->prompt, eprompt, sizeof(eprompt));
					json_escape_into(a->workspace, ews, sizeof(ews));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"automation\":{\"id\":\"%s\",\"name\":\"%s\","
					         "\"cron\":\"%s\",\"schedule\":\"%s\",\"prompt\":\"%s\","
					         "\"workspace\":\"%s\",\"enabled\":%s,\"last_status\":\"%s\",\"run_count\":%u}}",
					         eid, ename, ecron, ecron, eprompt, ews,
					         a->enabled ? "true" : "false", a->last_status, a->run_count);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/automations/toggle") == 0) {
			load_automations();
			char aid[48] = "";
			extract_json_str(body, "id", aid, sizeof(aid));
			csg_automation_t *a = find_automation_by_id(aid);
			if (!a) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"automation_not_found\"}");
			} else {
				bool en = !a->enabled;
				(void)extract_json_bool_field(body, "enabled", &en);
				a->enabled = en;
				(void)save_automations();
				char eid[64];
				json_escape_into(a->id, eid, sizeof(eid));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"id\":\"%s\",\"enabled\":%s}",
				         eid, a->enabled ? "true" : "false");
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/automations/run") == 0) {
			load_automations();
			char aid[48] = "";
			extract_json_str(body, "id", aid, sizeof(aid));
			csg_automation_t *a = find_automation_by_id(aid);
			if (!a) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"automation_not_found\"}");
			} else {
				a->last_run_ms = now_ms;
				a->run_count++;
				snprintf(a->last_status, sizeof(a->last_status), "ok");
				(void)save_automations();
				char eid[64];
				json_escape_into(a->id, eid, sizeof(eid));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"id\":\"%s\",\"last_run_ms\":%llu,\"last_status\":\"ok\",\"run_count\":%u}",
				         eid, (unsigned long long)a->last_run_ms, a->run_count);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/automations/authorize") == 0) {
			if (body_len == 0u || !is_valid_json_object(body, body_len)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_json\"}");
			} else {
				char aid[64] = "", act[64] = "";
				(void)extract_json_str(body, "id", aid, sizeof(aid));
				(void)extract_json_str(body, "action", act, sizeof(act));
				if (aid[0] == '\0' && act[0] == '\0') {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_id_or_action\"}");
				} else {
					const char *key = (aid[0] != '\0') ? aid : act;
					csg_auto_auth_entry_t *slot = NULL;
					for (size_t i = 0u; i < CSG_AUTO_AUTH_MAX; i++) {
						if (g_auto_auths[i].used &&
						    strcmp(g_auto_auths[i].id, key) == 0) {
							slot = &g_auto_auths[i];
							break;
						}
					}
					if (!slot) {
						slot = &g_auto_auths[g_auto_auth_next % CSG_AUTO_AUTH_MAX];
						g_auto_auth_next = (g_auto_auth_next + 1u) % CSG_AUTO_AUTH_MAX;
					}
					slot->used = true;
					snprintf(slot->id, sizeof(slot->id), "%s", key);
					snprintf(slot->action, sizeof(slot->action), "%s", act);
					slot->authorized_at_ms = now_ms;
					char ekey[128];
					json_escape_into(key, ekey, sizeof(ekey));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"authorized\":true,\"id\":\"%s\"}", ekey);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/feedback") == 0) {
			if (body_len == 0u || !is_valid_json_object(body, body_len)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_json\"}");
			} else {
				char fid[96] = "", comment[1024] = "", rating_str[64] = "";
				int rating_int = 0, turn_index = -1;
				(void)extract_json_str(body, "id", fid, sizeof(fid));
				(void)extract_json_str(body, "comment", comment, sizeof(comment));
				(void)extract_json_int(body, "turn_index", &turn_index);
				bool has_rating = false;
				if (extract_json_int(body, "rating", &rating_int)) {
					snprintf(rating_str, sizeof(rating_str), "%d", rating_int);
					has_rating = true;
				} else if (extract_json_str(body, "rating", rating_str, sizeof(rating_str)) &&
				           rating_str[0] != '\0') {
					has_rating = true;
				}
				if (!has_rating) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_rating\"}");
				} else {
					char db_path[512] = "";
					sqlite3 *db = NULL;
					if (!csg_conv_db_path(db_path, sizeof(db_path)) ||
					    sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, NULL) != SQLITE_OK ||
					    !db) {
						if (db) sqlite3_close(db);
						send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
					} else {
						sqlite3_busy_timeout(db, 5000);
						(void)sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
						const char *ddl =
							"CREATE TABLE IF NOT EXISTS csg_feedback ("
							"row_id INTEGER PRIMARY KEY AUTOINCREMENT,"
							"id TEXT NOT NULL,"
							"rating TEXT NOT NULL,"
							"comment TEXT NOT NULL,"
							"turn_index INTEGER NOT NULL,"
							"created_at_ms INTEGER NOT NULL);";
						int rc = sqlite3_exec(db, ddl, NULL, NULL, NULL);
						if (rc == SQLITE_OK) {
							const char *sql =
								"INSERT INTO csg_feedback "
								"(id, rating, comment, turn_index, created_at_ms) "
								"VALUES (?, ?, ?, ?, ?);";
							sqlite3_stmt *stmt = NULL;
							if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
								sqlite3_bind_text(stmt, 1, fid, -1, SQLITE_STATIC);
								sqlite3_bind_text(stmt, 2, rating_str, -1, SQLITE_STATIC);
								sqlite3_bind_text(stmt, 3, comment, -1, SQLITE_STATIC);
								sqlite3_bind_int(stmt, 4, turn_index);
								sqlite3_bind_int64(stmt, 5, (sqlite3_int64)now_ms);
								rc = sqlite3_step(stmt);
								sqlite3_finalize(stmt);
							} else {
								rc = SQLITE_ERROR;
							}
						}
						sqlite3_close(db);
						if (rc == SQLITE_DONE) {
							send_json(cfd, 200, "OK", "{\"ok\":true,\"saved\":true}");
						} else {
							send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_insert_failed\"}");
						}
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/hot-reload/bump") == 0) {
			char target[32] = "";
			if (body_len > 0u && is_valid_json_object(body, body_len)) {
				(void)extract_json_str(body, "target", target, sizeof(target));
			}
			if (strcmp(target, "css") == 0) {
				(void)atomic_fetch_add_explicit(&g_hot_reload_css_rev, 1ULL, memory_order_acq_rel);
			} else if (strcmp(target, "state") == 0) {
				(void)atomic_fetch_add_explicit(&g_hot_reload_state_rev, 1ULL, memory_order_acq_rel);
			} else {
				(void)atomic_fetch_add_explicit(&g_hot_reload_css_rev, 1ULL, memory_order_acq_rel);
				(void)atomic_fetch_add_explicit(&g_hot_reload_state_rev, 1ULL, memory_order_acq_rel);
			}
			send_hot_reload_json(cfd, true);
		} else if (strcmp(method, "DELETE") == 0 && strncmp(raw_path, "/api/automations/", 17u) == 0 &&
		           raw_path[17] != '\0' && strchr(raw_path + 17u, '/') == NULL) {
			load_automations();
			const char *aid = raw_path + 17u;
			csg_automation_t *a = find_automation_by_id(aid);
			if (!a) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"automation_not_found\"}");
			} else {
				a->used = false;
				(void)save_automations();
				char eid[64];
				json_escape_into(aid, eid, sizeof(eid));
				snprintf(out_buf, out_buf_cap, "{\"ok\":true,\"deleted\":true,\"id\":\"%s\"}", eid);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/schedules") == 0) {
			char cron[64] = "", prompt[256] = "";
			int dur = 0;
			extract_json_str(body, "cron", cron, sizeof(cron));
			extract_json_str(body, "prompt", prompt, sizeof(prompt));
			extract_json_int(body, "duration_seconds", &dur);
			bool is_daemon = (strstr(body, "\"is_daemon\":true") != NULL ||
			                  strstr(body, "\"is_daemon\": true") != NULL);
			if (prompt[0] == '\0' || (cron[0] == '\0' && dur <= 0)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_prompt_or_schedule\"}");
			} else if (g_schedules_len >= CSG_SCHEDULES_MAX) {
				send_json(cfd, 429, "Too Many Requests", "{\"ok\":false,\"error\":\"schedule_limit_reached\"}");
			} else {
				csg_schedule_t *sc = &g_schedules[g_schedules_len++];
				memset(sc, 0, sizeof(*sc));
				sc->active = true;
				gen_hex_token(sc->id, 12u);
				snprintf(sc->cron, sizeof(sc->cron), "%s", cron);
				sc->duration_seconds = dur;
				snprintf(sc->prompt, sizeof(sc->prompt), "%s", prompt);
				sc->is_daemon = is_daemon;
				snprintf(sc->status, sizeof(sc->status), "active");
				sc->created_at = now_ms;
				char ecron[96], eprompt[384];
				json_escape_into(sc->cron, ecron, sizeof(ecron));
				json_escape_into(sc->prompt, eprompt, sizeof(eprompt));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"schedule\":{\"id\":\"%s\",\"cron\":\"%s\","
				         "\"duration_seconds\":%d,\"prompt\":\"%s\",\"is_daemon\":%s,"
				         "\"status\":\"%s\",\"created_at\":%llu}}",
				         sc->id, ecron, sc->duration_seconds, eprompt,
				         sc->is_daemon ? "true" : "false", sc->status,
				         (unsigned long long)sc->created_at);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/schedules/cancel") == 0) {
			char scid[40] = "";
			extract_json_str(body, "id", scid, sizeof(scid));
			csg_schedule_t *sc = NULL;
			for (size_t i = 0u; i < g_schedules_len; i++) {
				if (g_schedules[i].active && strcmp(g_schedules[i].id, scid) == 0) {
					sc = &g_schedules[i];
					break;
				}
			}
			if (!sc) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"schedule_not_found\"}");
			} else {
				snprintf(sc->status, sizeof(sc->status), "canceled");
				sc->active = false;
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":true,\"id\":\"%s\",\"status\":\"canceled\"}", sc->id);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if ((strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0) &&
		           strncmp(raw_path, "/api/stickers/", 14) == 0) {
			bool is_head = (strcmp(method, "HEAD") == 0);
			const char *sname = raw_path + 14;
			if (!is_valid_sticker_filename(sname)) {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"invalid_sticker_name\"}");
			} else {
				const char *ctype = "image/gif";
				int fd = open_sticker_fd(sname, &ctype);
				struct stat sst;
				if (fd < 0) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"sticker_not_found\"}");
				} else if (fstat(fd, &sst) != 0 || !S_ISREG(sst.st_mode)) {
					close(fd);
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"sticker_not_found\"}");
				} else if (sst.st_size < 0 || (size_t)sst.st_size > k_att_bin_max) {
					close(fd);
					send_json(cfd, 413, "Payload Too Large", "{\"ok\":false,\"error\":\"sticker_too_large\"}");
				} else if (is_head) {
					close(fd);
					char hdr[512];
					int hlen = snprintf(
						hdr, sizeof(hdr),
						"HTTP/1.1 200 OK\r\n"
						"Content-Type: %s\r\n"
						"Content-Length: %lld\r\n"
						"Access-Control-Allow-Origin: %s\r\n"
						"Access-Control-Allow-Credentials: true\r\n"
						"Access-Control-Allow-Private-Network: true\r\n"
						"Vary: Origin\r\n"
						"X-Content-Type-Options: nosniff\r\n"
						"Cache-Control: public, max-age=86400\r\n"
						"Connection: close\r\n\r\n",
						ctype, (long long)sst.st_size, g_cors_origin
					);
					if (hlen > 0 && (size_t)hlen < sizeof(hdr)) {
						(void)send_all(cfd, (const uint8_t *)hdr, (size_t)hlen);
					}
				} else {
					uint8_t *sbuf = (uint8_t *)malloc(sst.st_size > 0 ? (size_t)sst.st_size : 1u);
					FILE *sf = sbuf ? fdopen(fd, "rb") : NULL;
					if (!sf) {
						free(sbuf);
						close(fd);
						send_json(cfd, sbuf ? 404 : 500, sbuf ? "Not Found" : "Internal Server Error",
						          sbuf ? "{\"ok\":false,\"error\":\"sticker_open_failed\"}" : "{\"ok\":false,\"error\":\"oom\"}");
					} else {
						size_t rd = fread(sbuf, 1u, (size_t)sst.st_size, sf);
						fclose(sf);
						send_http_public_cached(cfd, ctype, sbuf, rd);
						free(sbuf);
					}
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/attachments") == 0) {
			char p_raw[512] = "", p_dec[512] = "";
			extract_query_param(query_str, "path", p_raw, sizeof(p_raw));
			url_decode_into(p_raw, p_dec, sizeof(p_dec));
			char resolved[PATH_MAX];
			int rrc = resolve_attachment_path(p_dec, resolved, sizeof(resolved));
			if (rrc == 403) {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"path_forbidden\"}");
			} else if (rrc != 200) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"attachment_not_found\"}");
			} else {
				struct stat ast;
				if (stat(resolved, &ast) != 0 || !S_ISREG(ast.st_mode)) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"attachment_not_regular_file\"}");
				} else if ((size_t)ast.st_size > k_att_bin_max) {
					send_json(cfd, 413, "Payload Too Large", "{\"ok\":false,\"error\":\"attachment_too_large\"}");
				} else {
					uint8_t *abuf = (uint8_t *)malloc(ast.st_size > 0 ? (size_t)ast.st_size : 1u);
					FILE *af = abuf ? fopen(resolved, "rb") : NULL;
					if (!af) {
						free(abuf);
						send_json(cfd, abuf ? 404 : 500, abuf ? "Not Found" : "Internal Server Error",
						          abuf ? "{\"ok\":false,\"error\":\"attachment_open_failed\"}" : "{\"ok\":false,\"error\":\"oom\"}");
					} else {
						size_t rd = fread(abuf, 1u, (size_t)ast.st_size, af);
						fclose(af);
						send_http(cfd, 200, "OK", mime_from_filename(resolved), abuf, rd);
						free(abuf);
					}
				}
			}
		} else if (strcmp(method, "POST") == 0 &&
		           (strcmp(raw_path, "/api/attachments/upload") == 0 ||
		            strcmp(raw_path, "/api/upload") == 0 ||
		            strcmp(raw_path, "/api/attachments") == 0)) {
			char conv_id[80] = "", fname_in[128] = "", mime_in[96] = "";
			extract_json_str(body, "conversation_id", conv_id, sizeof(conv_id));
			if (!extract_json_str(body, "filename", fname_in, sizeof(fname_in))) {
				extract_json_str(body, "name", fname_in, sizeof(fname_in));
			}
			if (!extract_json_str(body, "mime", mime_in, sizeof(mime_in))) {
				extract_json_str(body, "type", mime_in, sizeof(mime_in));
			}
			if (conv_id[0] == '\0' || !is_safe_conv_id(conv_id)) {
				snprintf(conv_id, sizeof(conv_id), "active");
			}
			char clean_name[96];
			sanitize_basename(fname_in, clean_name, sizeof(clean_name));
			const char *b64_key = strstr(body, "\"data_base64\"");
			if (!b64_key) b64_key = strstr(body, "\"content_base64\"");
			if (!b64_key) b64_key = strstr(body, "\"data\"");
			const char *b64_start = NULL;
			if (b64_key) {
				const char *col = strchr(b64_key, ':');
				if (col) {
					const char *q1 = strchr(col + 1, '"');
					if (q1) {
						b64_start = q1 + 1;
						if (strncmp(b64_start, "data:", 5) == 0) {
							const char *comma = strstr(b64_start, ";base64,");
							if (comma && comma - b64_start < 128) {
								b64_start = comma + 8;
							}
						}
					}
				}
			}
			if (!b64_start) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_data_base64\"}");
			} else {
				uint8_t *ubuf = (uint8_t *)malloc(k_att_bin_max);
				size_t decoded_len = ubuf ? base64_decode_into(b64_start, ubuf, k_att_bin_max) : 0u;
				if (!ubuf) {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
				} else if (decoded_len == 0u) {
					free(ubuf);
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"empty_or_invalid_base64\"}");
				} else {
					char dir1[320], dir2[384], full_path[512];
					snprintf(dir1, sizeof(dir1), "/home/dev/.gemini/antigravity/brain/%s", conv_id);
					mkdir(dir1, 0755);
					snprintf(dir2, sizeof(dir2), "%s/.user_uploaded", dir1);
					mkdir(dir2, 0755);
					char tok8[17];
					gen_hex_token(tok8, 4u);
					snprintf(full_path, sizeof(full_path), "%s/upload_%llu_%s_%s",
					         dir2, (unsigned long long)now_ms, tok8, clean_name);
					FILE *wf = fopen(full_path, "wb");
					if (!wf) {
						free(ubuf);
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"write_failed\"}");
					} else {
						fwrite(ubuf, 1u, decoded_len, wf);
						fclose(wf);
						free(ubuf);
						const char *out_mime = mime_in[0] ? mime_in : mime_from_filename(clean_name);
						char rel_upload[512];
						snprintf(rel_upload, sizeof(rel_upload), "brain/%s/.user_uploaded/upload_%llu_%s_%s",
						         conv_id, (unsigned long long)now_ms, tok8, clean_name);
						char epath[640], enc_path[768], efname[160], emime[128];
						json_escape_into(rel_upload, epath, sizeof(epath));
						url_encode_path_into(rel_upload, enc_path, sizeof(enc_path));
						json_escape_into(clean_name, efname, sizeof(efname));
						json_escape_into(out_mime, emime, sizeof(emime));
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"path\":\"%s\","
						         "\"url\":\"/api/attachments?path=%s\","
						         "\"filename\":\"%s\",\"mime\":\"%s\",\"bytes\":%zu}",
						         epath, enc_path, efname, emime, decoded_len);
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/plugins") == 0) {
			render_plugins_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/plugins/toggle") == 0) {
			load_plugin_states();
			char pid[64] = "";
			if (!extract_json_str(body, "id", pid, sizeof(pid))) {
				extract_json_str(body, "name", pid, sizeof(pid));
			}
			if (!is_safe_plugin_id(pid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_plugin_id\"}");
			} else {
				csg_plugin_state_t *st = find_or_alloc_plugin_state(pid, true);
				if (!st) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"plugin_state_full\"}");
				} else {
					bool en = !st->enabled;
					(void)extract_json_bool_field(body, "enabled", &en);
					st->enabled = en;
					(void)save_plugin_states();
					char epid[96];
					json_escape_into(pid, epid, sizeof(epid));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"id\":\"%s\",\"enabled\":%s,\"installed\":%s}",
					         epid, st->enabled ? "true" : "false", st->installed ? "true" : "false");
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/plugins/install") == 0) {
			load_plugin_states();
			char pid[64] = "", disp[96] = "", desc[256] = "";
			if (!extract_json_str(body, "id", pid, sizeof(pid))) {
				extract_json_str(body, "name", pid, sizeof(pid));
			}
			extract_json_str(body, "displayName", disp, sizeof(disp));
			extract_json_str(body, "description", desc, sizeof(desc));
			if (!is_safe_plugin_id(pid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_plugin_id\"}");
			} else {
				csg_plugin_state_t *st = find_or_alloc_plugin_state(pid, true);
				if (!st) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"plugin_state_full\"}");
				} else {
					st->installed = true;
					st->enabled = true;
					if (disp[0]) snprintf(st->display_name, sizeof(st->display_name), "%.95s", disp);
					if (desc[0]) snprintf(st->description, sizeof(st->description), "%.255s", desc);
					(void)save_plugin_states();
					char epid[96];
					json_escape_into(pid, epid, sizeof(epid));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"id\":\"%s\",\"installed\":true,\"enabled\":true}",
					         epid);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/plugins/uninstall") == 0) {
			load_plugin_states();
			char pid[64] = "";
			if (!extract_json_str(body, "id", pid, sizeof(pid))) {
				extract_json_str(body, "name", pid, sizeof(pid));
			}
			if (!is_safe_plugin_id(pid)) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_plugin_id\"}");
			} else {
				csg_plugin_state_t *st = find_or_alloc_plugin_state(pid, true);
				if (!st) {
					send_json(cfd, 507, "Insufficient Storage", "{\"ok\":false,\"error\":\"plugin_state_full\"}");
				} else {
					st->installed = false;
					st->enabled = false;
					(void)save_plugin_states();
					char epid[96];
					json_escape_into(pid, epid, sizeof(epid));
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"id\":\"%s\",\"installed\":false,\"enabled\":false}",
					         epid);
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/personas") == 0) {
			w70_render_personas_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/providers") == 0) {
			w65_render_providers_json(out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/api/providers/", 15u) == 0 &&
		           strlen(raw_path) > 20u &&
		           strcmp(raw_path + strlen(raw_path) - 5u, "/test") == 0) {
			w65_load_providers();
			char slug[48] = "";
			size_t slen = strlen(raw_path) - 15u - 5u;
			if (slen >= sizeof(slug)) slen = sizeof(slug) - 1u;
			memcpy(slug, raw_path + 15u, slen);
			slug[slen] = '\0';
			const csg_provider_spec_t *sp = csg_provider_find_by_slug(slug);
			if (!sp) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_provider\"}");
			} else {
				struct timespec t0, t1;
				clock_gettime(CLOCK_MONOTONIC, &t0);
				csg_w65_provider_cfg_t *cfg = &g_w65_providers[sp->id];
				bool has_creds = w65_provider_has_credentials(sp->id);
				char tok[CSG_CRED_TOKEN_LEN];
				tok[0] = '\0';
				int64_t now_s = (int64_t)(now_epoch_ms() / 1000ULL);
				if (csg_cred_get_active_token(&g_w65_cred_store, sp->id, "default", "csg-local-daemon", now_s, tok, sizeof(tok)) != CSG_CRED_OK) {
					snprintf(tok, sizeof(tok), "csg-dry-check-token");
				}
				csg_request_ctx_t rctx;
				memset(&rctx, 0, sizeof(rctx));
				rctx.is_stream = true;
				rctx.auth_mode = cfg->auth_mode;
				rctx.model_id = cfg->default_model[0] ? cfg->default_model : w65_default_model_for_provider(sp->id);
				rctx.base_url_override = cfg->custom_base_url[0] ? cfg->custom_base_url : NULL;
				if (cfg->auth_mode == CSG_AUTH_API_KEY) {
					rctx.api_key = tok;
				} else {
					rctx.access_token = tok;
					rctx.api_key = tok;
				}
				csg_built_request_t built;
				int brc = csg_build_request(sp->id, &rctx, &built);
				csg_secure_zero(tok, sizeof(tok));
				csg_secure_zero(&built.headers, sizeof(built.headers));
				clock_gettime(CLOCK_MONOTONIC, &t1);
				double lat_ms = (double)(t1.tv_sec - t0.tv_sec) * 1000.0 +
				                (double)(t1.tv_nsec - t0.tv_nsec) / 1000000.0;
				char eslug[64], eurl[384];
				json_escape_into(sp->slug, eslug, sizeof(eslug));
				json_escape_into(brc == 0 ? built.url : sp->default_base_url, eurl, sizeof(eurl));
				bool ok = (brc == 0 && built.url[0] != '\0');
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":%s,\"slug\":\"%s\",\"url\":\"%s\","
				         "\"has_credentials\":%s,\"latency_ms\":%.3f,"
				         "\"status\":%d,\"error\":\"%s\"}",
				         ok ? "true" : "false", eslug, eurl,
				         has_creds ? "true" : "false", lat_ms,
				         ok ? 200 : 422,
				         ok ? "" : "request_builder_failed");
				send_json(cfd, ok ? 200 : 422, ok ? "OK" : "Unprocessable Entity", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/api/providers/", 15u) == 0 &&
		           strlen(raw_path) > 21u &&
		           strcmp(raw_path + strlen(raw_path) - 6u, "/reset") == 0) {
			w65_load_providers();
			char slug[48] = "";
			size_t slen = strlen(raw_path) - 15u - 6u;
			if (slen >= sizeof(slug)) slen = sizeof(slug) - 1u;
			memcpy(slug, raw_path + 15u, slen);
			slug[slen] = '\0';
			const csg_provider_spec_t *sp = csg_provider_find_by_slug(slug);
			if (!sp) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_provider\"}");
			} else {
				csg_provider_id_t pid = sp->id;
				csg_w65_provider_cfg_t *cfg = &g_w65_providers[pid];
				memset(cfg, 0, sizeof(*cfg));
				cfg->enabled = (pid == CSG_PROVIDER_ANTIGRAVITY ||
				                pid == CSG_PROVIDER_GEMINI_CLI ||
				                pid == CSG_PROVIDER_CLAUDE_CODE ||
				                pid == CSG_PROVIDER_OPENAI ||
				                pid == CSG_PROVIDER_ANTHROPIC);
				cfg->auth_mode = (sp->oauth.flow_kind == CSG_OAUTH_API_KEY_OR_BEARER)
				                 ? CSG_AUTH_API_KEY
				                 : CSG_AUTH_AUTO;
				snprintf(cfg->default_model, sizeof(cfg->default_model),
				         "%s", w65_default_model_for_provider(pid));
				snprintf(cfg->extra_headers, sizeof(cfg->extra_headers), "{}");
				bool clear_cred = false;
				if (extract_json_bool_field(body, "clear_credentials", &clear_cred) && clear_cred) {
					w65_ensure_cred_store();
					for (size_t si = 0u; si < CSG_CRED_MAX_SLOTS; si++) {
						if (g_w65_cred_store.slots[si].in_use &&
						    g_w65_cred_store.slots[si].provider == pid) {
							csg_secure_zero(g_w65_cred_store.slots[si].access_token,
							                sizeof(g_w65_cred_store.slots[si].access_token));
							g_w65_cred_store.slots[si].revoked = true;
							g_w65_cred_store.slots[si].in_use = false;
						}
					}
					(void)w65_save_cred_vault();
				}
				if (!w65_save_providers()) {
					send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"persist_failed\"}");
				} else {
					size_t pos = 0u;
					clamp_snprintf_pos(&pos, out_buf_cap, snprintf(out_buf, out_buf_cap, "{\"ok\":true,\"provider\":"));
					pos += w65_append_provider_json(pid, out_buf + pos, out_buf_cap - pos);
					if (pos + 2u < out_buf_cap) {
						out_buf[pos++] = '}';
						out_buf[pos] = '\0';
					}
					send_json(cfd, 200, "OK", out_buf);
				}
			}
		} else if ((strcmp(method, "PUT") == 0 || strcmp(method, "POST") == 0) &&
		           strncmp(raw_path, "/api/providers/", 15u) == 0 &&
		           raw_path[15] != '\0' && strchr(raw_path + 15, '/') == NULL) {
			w65_load_providers();
			const char *slug = raw_path + 15;
			const csg_provider_spec_t *sp = csg_provider_find_by_slug(slug);
			if (!sp) {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_provider\"}");
			} else {
				csg_w65_provider_cfg_t *cfg = &g_w65_providers[sp->id];
				bool ok_url = true;
				char new_url[256] = "";
				if (extract_json_str(body, "base_url", new_url, sizeof(new_url)) ||
				    extract_json_str(body, "custom_base_url", new_url, sizeof(new_url))) {
					if (!w65_is_safe_base_url(new_url)) {
						ok_url = false;
					} else {
						snprintf(cfg->custom_base_url, sizeof(cfg->custom_base_url), "%s", new_url);
					}
				}
				if (!ok_url) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_base_url\"}");
				} else {
					bool en_val = cfg->enabled;
					if (extract_json_bool_field(body, "enabled", &en_val)) {
						cfg->enabled = en_val;
					}
					char am[32] = "";
					if (extract_json_str(body, "auth_mode", am, sizeof(am))) {
						cfg->auth_mode = w65_parse_auth_mode(am, cfg->auth_mode);
					}
					char dm[96] = "";
					if (extract_json_str(body, "default_model", dm, sizeof(dm))) {
						snprintf(cfg->default_model, sizeof(cfg->default_model), "%s", dm);
					}
					if (strstr(body, "\"extra_headers\"") != NULL) {
						char eh[512] = "";
						if (extract_json_obj(body, "extra_headers", eh, sizeof(eh)) &&
						    is_valid_json_object(eh, strlen(eh))) {
							snprintf(cfg->extra_headers, sizeof(cfg->extra_headers), "%s", eh);
						}
					}
					bool make_def = false;
					if (extract_json_bool_field(body, "active_default", &make_def) && make_def) {
						snprintf(g_w65_active_default_provider, sizeof(g_w65_active_default_provider), "%s", sp->slug);
					}
					bool clear_cred = false;
					bool cred_changed = false;
					if (extract_json_bool_field(body, "clear_credentials", &clear_cred) && clear_cred) {
						w65_ensure_cred_store();
						for (size_t si = 0u; si < CSG_CRED_MAX_SLOTS; si++) {
							if (g_w65_cred_store.slots[si].in_use &&
							    g_w65_cred_store.slots[si].provider == sp->id) {
								csg_secure_zero(g_w65_cred_store.slots[si].access_token,
								                sizeof(g_w65_cred_store.slots[si].access_token));
								g_w65_cred_store.slots[si].revoked = true;
								g_w65_cred_store.slots[si].in_use = false;
							}
						}
						cred_changed = true;
					}
					char api_key[CSG_CRED_TOKEN_LEN];
					api_key[0] = '\0';
					if (extract_json_str(body, "api_key", api_key, sizeof(api_key)) && api_key[0] != '\0') {
						w65_ensure_cred_store();
						if (csg_cred_put_token(
							&g_w65_cred_store, sp->id, "default", "csg-local-daemon",
							api_key, NULL, "api", (int64_t)(now_epoch_ms() / 1000ULL), 365LL * 86400LL
						) == CSG_CRED_OK) {
							cred_changed = true;
						}
					}
					csg_secure_zero(api_key, sizeof(api_key));
					if (cred_changed) {
						(void)w65_save_cred_vault();
					}
					if (!w65_save_providers()) {
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"persist_failed\"}");
					} else {
						size_t pos = 0u;
						clamp_snprintf_pos(&pos, out_buf_cap, snprintf(out_buf, out_buf_cap, "{\"ok\":true,\"provider\":"));
						pos += w65_append_provider_json(sp->id, out_buf + pos, out_buf_cap - pos);
						if (pos + 2u < out_buf_cap) {
							out_buf[pos++] = '}';
							out_buf[pos] = '\0';
						}
						send_json(cfd, 200, "OK", out_buf);
					}
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/prompts") == 0) {
			char qprov[48] = "", qconv[64] = "";
			(void)w65_extract_query_param(query_str, "provider", qprov, sizeof(qprov));
			(void)w65_extract_query_param(query_str, "conversation_id", qconv, sizeof(qconv));
			w65_render_prompts_json(qprov, qconv, out_buf, out_buf_cap);
			send_json(cfd, 200, "OK", out_buf);
		} else if ((strcmp(method, "PUT") == 0 || strcmp(method, "POST") == 0) &&
		           strcmp(raw_path, "/api/prompts") == 0) {
			w65_load_prompts();
			char preset[48] = "";
			if (extract_json_str(body, "active_preset", preset, sizeof(preset))) {
				int pi = w65_find_preset_index(preset);
				if (pi >= 0) {
					snprintf(g_w65_active_preset, sizeof(g_w65_active_preset), "%s", preset);
					if (strstr(body, "\"apply_preset_mask\":true") != NULL) {
						uint32_t mask = k_w65_builtin_presets[pi].default_section_mask;
						for (size_t i = 0u; i < CSG_W65_SECTION_COUNT; i++) {
							g_w65_section_enabled[i] = ((mask & (1u << i)) != 0u);
						}
					}
				}
			}
			char sid[48] = "";
			if (extract_json_str(body, "section_id", sid, sizeof(sid))) {
				int idx = w65_find_section_index(sid);
				if (idx >= 0) {
					char content[2048] = "";
					if (extract_json_str(body, "content", content, sizeof(content))) {
						snprintf(g_w65_section_text[idx], sizeof(g_w65_section_text[idx]), "%s", content);
					}
					bool en = g_w65_section_enabled[idx];
					if (extract_json_bool_field(body, "enabled", &en)) {
						g_w65_section_enabled[idx] = en;
					}
				}
			}
			const char *sec_arr = strstr(body, "\"sections\"");
			if (sec_arr) {
				const char *p = strchr(sec_arr, '[');
				if (p) {
					p++;
					while (*p) {
						while (*p && *p != '{' && *p != ']') {
							if (*p == '"') {
								p++;
								while (*p && *p != '"') {
									if (*p == '\\' && p[1]) p += 2;
									else p++;
								}
								if (*p == '"') p++;
							} else {
								p++;
							}
						}
						if (*p != '{') break;
						const char *obj_start = p;
						const char *obj_end = obj_start;
						int depth = 0;
						bool in_str = false;
						while (*obj_end) {
							char c = *obj_end++;
							if (in_str) {
								if (c == '\\' && *obj_end) obj_end++;
								else if (c == '"') in_str = false;
								continue;
							}
							if (c == '"') in_str = true;
							else if (c == '{') depth++;
							else if (c == '}') {
								depth--;
								if (depth == 0) break;
							}
						}
						if (depth != 0) break;
						static _Thread_local char seg[4096];
						size_t sl = (size_t)(obj_end - obj_start);
						if (sl >= sizeof(seg)) sl = sizeof(seg) - 1u;
						memcpy(seg, obj_start, sl);
						seg[sl] = '\0';
						char item_id[48] = "";
						if (extract_json_str(seg, "id", item_id, sizeof(item_id))) {
							int idx = w65_find_section_index(item_id);
							if (idx >= 0) {
								(void)extract_json_bool_field(seg, "enabled", &g_w65_section_enabled[idx]);
								char content[2048] = "";
								if (extract_json_str(seg, "content", content, sizeof(content))) {
									snprintf(g_w65_section_text[idx], sizeof(g_w65_section_text[idx]), "%s", content);
								}
							}
						}
						p = obj_end;
					}
				}
			}
			if (strstr(body, "\"custom_system_prompt\"") != NULL) {
				char cust[4096] = "";
				if (extract_json_str(body, "custom_system_prompt", cust, sizeof(cust))) {
					snprintf(g_w65_custom_system_prompt, sizeof(g_w65_custom_system_prompt), "%s", cust);
				}
			}
			if (strstr(body, "\"append_prompt\"") != NULL) {
				char app[2048] = "";
				if (extract_json_str(body, "append_prompt", app, sizeof(app))) {
					snprintf(g_w65_append_prompt, sizeof(g_w65_append_prompt), "%s", app);
				}
			}
			if (strstr(body, "\"per_provider_overrides\"") != NULL) {
				static _Thread_local char map_buf[8192];
				if (extract_json_obj(body, "per_provider_overrides", map_buf, sizeof(map_buf))) {
					memset(g_w65_provider_prompt_overrides, 0, sizeof(g_w65_provider_prompt_overrides));
					w65_parse_override_map_obj(map_buf, g_w65_provider_prompt_overrides);
				}
			}
			if (strstr(body, "\"per_conversation_overrides\"") != NULL) {
				static _Thread_local char map_buf[8192];
				if (extract_json_obj(body, "per_conversation_overrides", map_buf, sizeof(map_buf))) {
					memset(g_w65_conv_prompt_overrides, 0, sizeof(g_w65_conv_prompt_overrides));
					w65_parse_override_map_obj(map_buf, g_w65_conv_prompt_overrides);
				}
			}
			char po_slug[48] = "", po_val[2048] = "";
			if (extract_json_str(body, "provider_override_slug", po_slug, sizeof(po_slug)) && po_slug[0]) {
				(void)extract_json_str(body, "provider_override_prompt", po_val, sizeof(po_val));
				w65_set_override_kv(g_w65_provider_prompt_overrides, po_slug, po_val);
			}
			char co_id[64] = "", co_val[2048] = "";
			if (extract_json_str(body, "conversation_override_id", co_id, sizeof(co_id)) && co_id[0]) {
				(void)extract_json_str(body, "conversation_override_prompt", co_val, sizeof(co_val));
				w65_set_override_kv(g_w65_conv_prompt_overrides, co_id, co_val);
			}
			if (!w65_save_prompts()) {
				send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"persist_failed\"}");
			} else {
				w65_render_prompts_json("", "", out_buf, out_buf_cap);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/prompts/reset") == 0) {
			w65_load_prompts();
			char sid[48] = "", preset[48] = "";
			bool has_sid = (extract_json_str(body, "section_id", sid, sizeof(sid)) && sid[0] != '\0') ||
			               (extract_json_str(body, "section", sid, sizeof(sid)) && sid[0] != '\0');
			bool has_preset = extract_json_str(body, "preset", preset, sizeof(preset)) && preset[0] != '\0';
			if (has_sid) {
				int idx = w65_find_section_index(sid);
				if (idx < 0) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_section\"}");
				} else {
					snprintf(g_w65_section_text[idx], sizeof(g_w65_section_text[idx]),
					         "%s", k_w65_builtin_sections[idx].default_content);
					g_w65_section_enabled[idx] = true;
					(void)w65_save_prompts();
					w65_render_prompts_json("", "", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (has_preset) {
				int pi = w65_find_preset_index(preset);
				if (pi < 0) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unknown_preset\"}");
				} else {
					snprintf(g_w65_active_preset, sizeof(g_w65_active_preset), "%s", preset);
					uint32_t mask = k_w65_builtin_presets[pi].default_section_mask;
					for (size_t i = 0u; i < CSG_W65_SECTION_COUNT; i++) {
						snprintf(g_w65_section_text[i], sizeof(g_w65_section_text[i]),
						         "%s", k_w65_builtin_sections[i].default_content);
						g_w65_section_enabled[i] = ((mask & (1u << i)) != 0u);
					}
					g_w65_custom_system_prompt[0] = '\0';
					g_w65_append_prompt[0] = '\0';
					(void)w65_save_prompts();
					w65_render_prompts_json("", "", out_buf, out_buf_cap);
					send_json(cfd, 200, "OK", out_buf);
				}
			} else {
				w65_reset_prompts_in_memory();
				(void)w65_save_prompts();
				w65_render_prompts_json("", "", out_buf, out_buf_cap);
				send_json(cfd, 200, "OK", out_buf);
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/hooks") == 0) {
			send_hooks_json(cfd);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/hooks/rules") == 0) {
			char slot_s[32] = "";
			char kind_s[48] = "";
			char name_s[CSG_HOOK_RULE_NAME_CAP] = "";
			char method_s[CSG_HOOK_RULE_METHOD_CAP] = "";
			char key_s[CSG_HOOK_RULE_KEY_CAP] = "";
			char val_s[CSG_HOOK_RULE_VAL_CAP] = "";
			char verdict_s[16] = "";
			int slot_int = -1;
			int prio = 0;
			csg_hook_slot_t slot = CSG_HOOK_RPC_IN;
			csg_hook_rule_kind_t kind = CSG_HOOK_RULE_PROMPT_PREFIX;
			csg_hook_verdict_t verdict = CSG_HOOK_PASS;
			bool slot_ok = false;
			if (extract_json_str(body, "slot", slot_s, sizeof(slot_s))) {
				slot_ok = hook_slot_from_name(slot_s, &slot);
			} else if (extract_json_int(body, "slot", &slot_int) &&
			           slot_int >= 0 && slot_int < (int)CSG_HOOK_SLOT_COUNT) {
				slot = (csg_hook_slot_t)slot_int;
				slot_ok = true;
			}
			if (!slot_ok) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_slot\"}");
			} else if (!extract_json_str(body, "kind", kind_s, sizeof(kind_s)) ||
			           csg_hook_rule_kind_from_name(kind_s, &kind) != CSG_HOOK_PLUGIN_OK) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"invalid_kind\"}");
			} else {
				(void)extract_json_str(body, "name", name_s, sizeof(name_s));
				(void)extract_json_str(body, "method", method_s, sizeof(method_s));
				if (!extract_json_str(body, "key", key_s, sizeof(key_s))) {
					(void)extract_json_str(body, "pattern", key_s, sizeof(key_s));
				}
				(void)extract_json_str(body, "value", val_s, sizeof(val_s));
				(void)extract_json_int(body, "priority", &prio);
				if (extract_json_str(body, "verdict", verdict_s, sizeof(verdict_s))) {
					(void)hook_verdict_from_name(verdict_s, &verdict);
				} else if (kind == CSG_HOOK_RULE_BLOCK_SUBSTRING) {
					verdict = CSG_HOOK_BLOCK;
				}
				csg_hook_rule_spec_t spec;
				memset(&spec, 0, sizeof(spec));
				spec.slot = slot;
				spec.kind = kind;
				spec.priority = (int32_t)prio;
				spec.name = name_s;
				spec.method = method_s;
				spec.key = key_s;
				spec.value = val_s;
				spec.on_match_verdict = verdict;

				uint32_t rule_id = CSG_HOOK_RULE_ID_NONE;
				uint32_t rcount = 0u;
				char err_esc[320] = "";
				pthread_mutex_lock(&g_hook_bus_mu);
				int rc = csg_hook_rule_add(&g_hook_plugins, &spec, &rule_id);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					sync_hook_slot_atomics_locked();
					rcount = csg_hook_rule_count(&g_hook_plugins);
				} else {
					json_escape_into(csg_hook_plugin_last_error(&g_hook_plugins), err_esc, sizeof(err_esc));
				}
				pthread_mutex_unlock(&g_hook_bus_mu);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"rule_id\":%u,\"rule_count\":%u,"
					         "\"slot\":\"%s\",\"kind\":\"%s\"}",
					         rule_id, rcount, csg_hook_slot_name(slot),
					         csg_hook_rule_kind_name(kind));
					send_json(cfd, 200, "OK", out_buf);
				} else {
					int http_code = (rc == CSG_HOOK_PLUGIN_ERR_FULL) ? 409 : 400;
					const char *st = (http_code == 409) ? "Conflict" : "Bad Request";
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":false,\"error\":\"rule_add_failed\",\"detail\":\"%s\",\"code\":%d}",
					         err_esc, rc);
					send_json(cfd, http_code, st, out_buf);
				}
			}
		} else if (strcmp(method, "DELETE") == 0 && strcmp(raw_path, "/api/hooks/rules") == 0) {
			bool clear_all = false;
			int rule_id_int = 0;
			char qbuf[32] = "";
			(void)extract_json_bool(body, "clear_all", &clear_all);
			if (!clear_all && extract_query_param(query_str, "clear_all", qbuf, sizeof(qbuf))) {
				if (strcmp(qbuf, "1") == 0 || strcasecmp(qbuf, "true") == 0) {
					clear_all = true;
				}
			}
			if (!clear_all) {
				if (!extract_json_int(body, "rule_id", &rule_id_int)) {
					qbuf[0] = '\0';
					if (extract_query_param(query_str, "rule_id", qbuf, sizeof(qbuf))) {
						rule_id_int = atoi(qbuf);
					}
				}
			}
			if (!clear_all && rule_id_int <= 0) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_rule_id\"}");
			} else {
				uint32_t rcount = 0u;
				int rc = CSG_HOOK_PLUGIN_OK;
				pthread_mutex_lock(&g_hook_bus_mu);
				if (clear_all) {
					rc = csg_hook_rule_clear(&g_hook_plugins);
				} else {
					rc = csg_hook_rule_remove(&g_hook_plugins, (uint32_t)rule_id_int);
				}
				sync_hook_slot_atomics_locked();
				rcount = csg_hook_rule_count(&g_hook_plugins);
				pthread_mutex_unlock(&g_hook_bus_mu);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					if (clear_all) {
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"cleared\":true,\"rule_count\":%u}", rcount);
					} else {
						snprintf(out_buf, out_buf_cap,
						         "{\"ok\":true,\"removed\":%d,\"rule_count\":%u}",
						         rule_id_int, rcount);
					}
					send_json(cfd, 200, "OK", out_buf);
				} else if (rc == CSG_HOOK_PLUGIN_ERR_NOT_FOUND) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"rule_not_found\"}");
				} else {
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":false,\"error\":\"rule_remove_failed\",\"code\":%d}", rc);
					send_json(cfd, 400, "Bad Request", out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/hooks/plugins/load") == 0) {
			char raw_p[PATH_MAX] = "";
			char resolved_p[PATH_MAX] = "";
			const char *perr = NULL;
			if (!extract_json_str(body, "path", raw_p, sizeof(raw_p)) &&
			    !extract_json_str(body, "so_path", raw_p, sizeof(raw_p))) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_plugin_path\"}");
			} else if (!hook_plugin_path_allowed(raw_p, resolved_p, sizeof(resolved_p), &perr)) {
				int code = (perr && strcmp(perr, "plugin_file_not_found") == 0) ? 404 : 403;
				const char *st = (code == 404) ? "Not Found" : "Forbidden";
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":false,\"error\":\"%s\"}", perr ? perr : "path_rejected");
				send_json(cfd, code, st, out_buf);
			} else {
				uint32_t pid = CSG_HOOK_PLUGIN_ID_NONE;
				uint32_t pcnt = 0u;
				uint32_t rcnt = 0u;
				char err_esc[320] = "";
				pthread_mutex_lock(&g_hook_bus_mu);
				int rc = csg_hook_plugin_load(&g_hook_plugins, resolved_p, &pid);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					sync_hook_slot_atomics_locked();
					pcnt = csg_hook_plugin_count(&g_hook_plugins);
					rcnt = csg_hook_rule_count(&g_hook_plugins);
				} else {
					json_escape_into(csg_hook_plugin_last_error(&g_hook_plugins), err_esc, sizeof(err_esc));
				}
				pthread_mutex_unlock(&g_hook_bus_mu);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"plugin_id\":%u,\"plugin_count\":%u,\"rule_count\":%u}",
					         pid, pcnt, rcnt);
					send_json(cfd, 200, "OK", out_buf);
				} else {
					int code = (rc == CSG_HOOK_PLUGIN_ERR_ALREADY || rc == CSG_HOOK_PLUGIN_ERR_FULL) ? 409 : 400;
					const char *st = (code == 409) ? "Conflict" : "Bad Request";
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":false,\"error\":\"plugin_load_failed\",\"detail\":\"%s\",\"code\":%d}",
					         err_esc, rc);
					send_json(cfd, code, st, out_buf);
				}
			}
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/hooks/plugins/unload") == 0) {
			int pid_int = 0;
			if (!extract_json_int(body, "plugin_id", &pid_int) || pid_int <= 0) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_plugin_id\"}");
			} else {
				uint32_t pcnt = 0u;
				uint32_t rcnt = 0u;
				pthread_mutex_lock(&g_hook_bus_mu);
				int rc = csg_hook_plugin_unload(&g_hook_plugins, (uint32_t)pid_int);
				sync_hook_slot_atomics_locked();
				pcnt = csg_hook_plugin_count(&g_hook_plugins);
				rcnt = csg_hook_rule_count(&g_hook_plugins);
				pthread_mutex_unlock(&g_hook_bus_mu);
				if (rc == CSG_HOOK_PLUGIN_OK) {
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":true,\"plugin_id\":%d,\"plugin_count\":%u,\"rule_count\":%u}",
					         pid_int, pcnt, rcnt);
					send_json(cfd, 200, "OK", out_buf);
				} else if (rc == CSG_HOOK_PLUGIN_ERR_NOT_FOUND) {
					send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"plugin_not_found\"}");
				} else {
					snprintf(out_buf, out_buf_cap,
					         "{\"ok\":false,\"error\":\"plugin_unload_failed\",\"code\":%d}", rc);
					send_json(cfd, 400, "Bad Request", out_buf);
				}
			}
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/mcp/holywisp/tools") == 0) {
			size_t pos = (size_t)snprintf(
				out_buf, out_buf_cap,
				"{\"ok\":%s,\"server\":\"%s\",\"version\":\"%s\",\"count\":%u,\"tools\":[",
				mcp.connected ? "true" : "false",
				mcp.server_name, mcp.server_version, mcp.tool_count
			);
			for (uint32_t i = 0u; i < mcp.tool_count && pos + 80u < out_buf_cap; i++) {
				clamp_snprintf_pos(&pos, out_buf_cap, snprintf(out_buf + pos, out_buf_cap - pos,
				                        "%s\"%s\"", i ? "," : "", mcp.tools[i].name));
			}
			snprintf(out_buf + pos, out_buf_cap - pos, "]}");
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "POST") == 0 && strcmp(raw_path, "/api/mcp/holywisp/call") == 0) {
			char tname[64] = "";
			char targs[1024] = "{}";
			if (!extract_json_str(body, "name", tname, sizeof(tname)) &&
			    !extract_json_str(body, "tool", tname, sizeof(tname))) {
				send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_tool_name\"}");
			} else if (!mcp.connected) {
				send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"mcp_disconnected\"}");
			} else {
				extract_json_obj(body, "arguments", targs, sizeof(targs));
				tool_res[0] = '\0';
				bool ok = csg_mcp_client_call_tool(
					&mcp, tname, targs, tool_res, sizeof(tool_res), NULL, 0u
				);
				json_escape_into(tool_res, escaped_res, sizeof(escaped_res));
				snprintf(out_buf, out_buf_cap,
				         "{\"ok\":%s,\"tool\":\"%s\",\"result\":\"%s\"}",
				         ok ? "true" : "false", tname, escaped_res);
				send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/exa.language_server_pb.LanguageServerService/", 46) == 0) {
			csg_hook_ctx_t hctx;
			memset(&hctx, 0, sizeof(hctx));
			hctx.method = raw_path;
			hctx.method_len = strlen(raw_path);
			if (daemon_hook_dispatch(CSG_HOOK_RPC_IN, &hctx) == CSG_HOOK_BLOCK) {
				send_json(cfd, 403, "Forbidden", "{\"ok\":false,\"error\":\"blocked_by_hook\"}");
			} else {
				bool req_is_json = is_json_content_type(g_req_content_type);
				bool is_update_ann = (strcmp(raw_path + 46, "UpdateConversationAnnotations") == 0);
				if (is_update_ann) {
					char cid[128] = "";
					char title[256] = "";
					char status[64] = "";
					bool has_title = false;
					bool has_status = false;
					if (req_is_json) {
						char ann_json[512] = "";
						if (!extract_json_str(body, "cascadeId", cid, sizeof(cid)) &&
						    !extract_json_str(body, "conversationId", cid, sizeof(cid))) {
							(void)extract_json_str(body, "id", cid, sizeof(cid));
						}
						has_title = extract_json_str(body, "title", title, sizeof(title));
						has_status = extract_json_str(body, "status", status, sizeof(status));
						if (strstr(body, "\"annotations\"") != NULL &&
						    extract_json_obj(body, "annotations", ann_json, sizeof(ann_json))) {
							if (!has_title && extract_json_str(ann_json, "title", title, sizeof(title))) {
								has_title = true;
							}
							if (!has_status && extract_json_str(ann_json, "status", status, sizeof(status))) {
								has_status = true;
							}
						}
					} else {
						csg_pb_reader_t pr;
						csg_pb_reader_init(&pr, (const uint8_t *)body, body_len);
						while (pr.pos < pr.len) {
							uint32_t fnum = 0u;
							csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
							if (!csg_pb_read_tag(&pr, &fnum, &wt)) break;
							if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
								const uint8_t *p = NULL;
								size_t plen = 0u;
								if (!csg_pb_read_bytes(&pr, &p, &plen)) break;
								(void)pb_copy_str(p, plen, cid, sizeof(cid));
							} else if (fnum == 2u && wt == CSG_PB_WIRE_LEN) {
								const uint8_t *sub = NULL;
								size_t sub_len = 0u;
								if (!csg_pb_read_bytes(&pr, &sub, &sub_len)) break;
								csg_pb_reader_t sr;
								csg_pb_reader_init(&sr, sub, sub_len);
								while (sr.pos < sr.len) {
									uint32_t sf = 0u;
									csg_pb_wire_type_t swt = CSG_PB_WIRE_VARINT;
									if (!csg_pb_read_tag(&sr, &sf, &swt)) break;
									if (sf == 1u && swt == CSG_PB_WIRE_LEN) {
										const uint8_t *vp = NULL;
										size_t vlen = 0u;
										if (!csg_pb_read_bytes(&sr, &vp, &vlen)) break;
										if (pb_copy_str(vp, vlen, title, sizeof(title))) has_title = true;
									} else if (sf == 2u && swt == CSG_PB_WIRE_LEN) {
										const uint8_t *vp = NULL;
										size_t vlen = 0u;
										if (!csg_pb_read_bytes(&sr, &vp, &vlen)) break;
										if (pb_copy_str(vp, vlen, status, sizeof(status))) has_status = true;
									} else {
										if (!pb_skip_field(&sr, swt)) break;
									}
								}
							} else {
								if (!pb_skip_field(&pr, wt)) break;
							}
						}
					}
					char status_norm[96] = "";
					if (has_status) {
						normalize_cascade_status(status, status_norm, sizeof(status_norm));
					}
					if (cid[0] == '\0') {
						if (req_is_json) {
							send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_conversation_id\"}");
						} else {
							send_http(cfd, 400, "Bad Request", "application/proto", NULL, 0u);
						}
					} else {
						int db_rc = persist_conv_annotations_db(cid, has_title, title, has_status, status_norm);
						memset(&hctx, 0, sizeof(hctx));
						hctx.method = raw_path;
						hctx.method_len = strlen(raw_path);
						(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
						if (db_rc == 200) {
							if (req_is_json) {
								send_json(cfd, 200, "OK", "{}");
							} else {
								send_http(cfd, 200, "OK", "application/proto", NULL, 0u);
							}
						} else if (db_rc == 503) {
							if (req_is_json) {
								send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
							} else {
								send_http(cfd, 503, "Service Unavailable", "application/proto", NULL, 0u);
							}
						} else {
							if (req_is_json) {
								send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"db_update_failed\"}");
							} else {
								send_http(cfd, 500, "Internal Server Error", "application/proto", NULL, 0u);
							}
						}
					}
				} else if (strcmp(raw_path + 46, "GetUserStatus") == 0) {
					(void)handle_ls_get_user_status(cfd, req_is_json, (const csg_ls_rpc_ctx_t *)rpc_ctx.ls_batch_delegate_ctx);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "GetLocalUserInfo") == 0) {
					(void)handle_ls_get_local_user_info(cfd, req_is_json);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "GetWorkspaceInfos") == 0) {
					(void)handle_ls_get_workspace_infos(cfd, req_is_json);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "GetServerConfiguration") == 0 ||
				           strcmp(raw_path + 46, "GetCascadeNuxes") == 0 ||
				           strcmp(raw_path + 46, "GetExperimentConfig") == 0) {
					(void)handle_ls_get_server_configuration(cfd, req_is_json);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "HasAuthToken") == 0) {
					if (req_is_json) {
						send_json(cfd, 200, "OK", "{\"hasToken\":true}");
					} else {
						uint8_t pb[2] = { 0x08u, 0x01u };
						send_http(cfd, 200, "OK", "application/proto", pb, sizeof(pb));
					}
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "ListProjects") == 0) {
					if (req_is_json) {
						csg_dyn_buf_t b = {0};
						csg_dyn_append_str(&b, "{\"projectIds\":");
						(void)build_ws_project_ids_json(&b);
						csg_dyn_append_str(&b, "}");
						send_http(cfd, 200, "OK", "application/json; charset=utf-8", b.data, b.len);
						free(b.data);
					} else {
						send_http(cfd, 200, "OK", "application/proto", NULL, 0u);
					}
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (strcmp(raw_path + 46, "GetAllCascadeTrajectories") == 0) {
					(void)handle_ls_get_all_trajectories(cfd, req_is_json);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (try_forward_connectrpc_upstream(cfd, raw_path, query_str, body, body_len, g_req_content_type)) {
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
				} else if (req_is_json) {
					size_t rlen = 0u;
					const csg_orch_rpc_route_t *rt = csg_orch_connectrpc_find(raw_path);
					bool is_stream = (rt && rt->is_server_stream);
					csg_connect_status_t st = is_stream
						? csg_orch_connectrpc_dispatch_json_stream(
							&rpc_ctx, raw_path,
							(const uint8_t *)body, body_len,
							rpc_resp, sizeof(rpc_resp), &rlen
						)
						: csg_orch_connectrpc_dispatch(
							&rpc_ctx, raw_path,
							(const uint8_t *)body, body_len,
							rpc_resp, sizeof(rpc_resp), &rlen
						);
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
					if (st == CSG_CONNECT_OK) {
						if (is_stream) {
							send_http(cfd, 200, "OK", "application/connect+json", rpc_resp, rlen);
						} else if (rlen > 0u && rpc_resp[0] == '{') {
							send_http(cfd, 200, "OK", "application/json; charset=utf-8", rpc_resp, rlen);
						} else if (rlen > 0u) {
							send_http(cfd, 200, "OK", "application/proto", rpc_resp, rlen);
						} else {
							send_json(cfd, 200, "OK", "{}");
						}
					} else if (is_stream && rlen > 0u) {
						send_http(cfd, (int)st, "Error", "application/connect+json", rpc_resp, rlen);
					} else if (st == CSG_CONNECT_UNIMPLEMENTED) {
						send_json(cfd, 501, "Not Implemented",
						          "{\"code\":\"unimplemented\",\"message\":\"unimplemented rpc\"}");
					} else if (rlen > 0u && rpc_resp[0] == '{') {
						send_http(cfd, (int)st, "Error", "application/json; charset=utf-8", rpc_resp, rlen);
					} else {
						send_json(cfd, (int)st, "Error",
						          "{\"code\":\"invalid_argument\",\"message\":\"request failed\"}");
					}
				} else {
					size_t rlen = 0u;
					const csg_orch_rpc_route_t *rt = csg_orch_connectrpc_find(raw_path);
					bool is_stream = (rt && rt->is_server_stream);
					const char *ct = is_stream
						? "application/connect+proto"
						: "application/proto";
					csg_connect_status_t st = csg_orch_connectrpc_dispatch(
						&rpc_ctx, raw_path,
						(const uint8_t *)body, body_len,
						rpc_resp, sizeof(rpc_resp), &rlen
					);
					if (is_stream && rlen > 0u) {
#ifdef CSG_HAVE_ASM
						uint8_t eflags = 0u;
						uint32_t flen = 0u;
						ptrdiff_t peek = csg_asm_connect_frame_peek(rpc_resp, rlen, &eflags, &flen);
						bool has_env = (peek > 0 && (size_t)peek <= rlen && (eflags == 0x00u || eflags == 0x02u));
#else
						bool has_env = (rlen >= 5u && (rpc_resp[0] == 0x00u || rpc_resp[0] == 0x02u));
						if (has_env) {
							uint32_t flen = ((uint32_t)rpc_resp[1] << 24) |
							                ((uint32_t)rpc_resp[2] << 16) |
							                ((uint32_t)rpc_resp[3] << 8) |
							                (uint32_t)rpc_resp[4];
							if (5u + (size_t)flen > rlen) has_env = false;
						}
#endif
						if (!has_env && rlen + 5u <= sizeof(rpc_resp)) {
							memmove(rpc_resp + 5u, rpc_resp, rlen);
							rpc_resp[0] = 0x00u;
							rpc_resp[1] = (uint8_t)((rlen >> 24) & 0xFFu);
							rpc_resp[2] = (uint8_t)((rlen >> 16) & 0xFFu);
							rpc_resp[3] = (uint8_t)((rlen >> 8) & 0xFFu);
							rpc_resp[4] = (uint8_t)(rlen & 0xFFu);
							rlen += 5u;
						}
					} else if (!is_stream && rlen > 0u && rpc_resp[0] == '{') {
						ct = "application/json; charset=utf-8";
					}
					memset(&hctx, 0, sizeof(hctx));
					hctx.method = raw_path;
					hctx.method_len = strlen(raw_path);
					(void)daemon_hook_dispatch(CSG_HOOK_RPC_OUT, &hctx);
					send_http(cfd, (int)st, st == CSG_CONNECT_OK ? "OK" : "Error",
					          ct, rpc_resp, rlen);
				}
			}
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/exa.seat_management_pb.SeatManagementService/", 46) == 0) {
			/* AG LS does not serve SeatManagementService (returns 200 HTML); return ConnectRPC status. */
			bool req_is_json = is_json_content_type(g_req_content_type);
			size_t rlen = 0u;
			csg_connect_status_t st = csg_orch_connectrpc_dispatch(
				&rpc_ctx, raw_path,
				(const uint8_t *)body, body_len,
				rpc_resp, sizeof(rpc_resp), &rlen
			);
			if (st == CSG_CONNECT_OK) {
				if (req_is_json && rlen > 0u && rpc_resp[0] == '{') {
					send_http(cfd, 200, "OK", "application/json; charset=utf-8", rpc_resp, rlen);
				} else if (req_is_json && rlen == 0u) {
					send_json(cfd, 200, "OK", "{}");
				} else {
					send_http(cfd, 200, "OK", "application/proto", rpc_resp, rlen);
				}
			} else if (req_is_json) {
				if (rlen > 0u && rpc_resp[0] == '{') {
					send_http(cfd, (int)st,
					          st == CSG_CONNECT_UNIMPLEMENTED ? "Not Implemented" : "Error",
					          "application/json; charset=utf-8", rpc_resp, rlen);
				} else {
					send_json(cfd, (int)st,
					          st == CSG_CONNECT_UNIMPLEMENTED ? "Not Implemented" : "Error",
					          "{\"code\":\"unimplemented\",\"message\":\"unimplemented rpc\"}");
				}
			} else {
				send_http(cfd, (int)st,
				          st == CSG_CONNECT_UNIMPLEMENTED ? "Not Implemented" : "Error",
				          "application/proto", rpc_resp, rlen);
			}
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/product.v1.ConversationService/", 32) == 0) {
			const char *rpc_name = raw_path + 32;
			char db_path[1024];
			(void)csg_conv_db_path(db_path, sizeof(db_path));
			if (strcmp(rpc_name, "ListConversations") == 0) {
				int limit = 60;
				if (!extract_json_int(body, "pageSize", &limit)) {
					(void)extract_json_int(body, "limit", &limit);
				}
				if (limit <= 0) limit = 60;
				if (limit > 200) limit = 200;
				bool include_archived = false;
				(void)extract_json_bool_field(body, "includeArchived", &include_archived);
				sqlite3 *db = NULL;
				if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !db) {
					if (db) sqlite3_close(db);
					send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
				} else {
					sqlite3_busy_timeout(db, 5000);
					const char *sql =
						"SELECT m.conversation_id, m.title, m.preview, m.step_count, "
						"m.last_modified_time, m.workspace_uris, m.status, m.project_id, "
						"COALESCE(m.not_fully_idle,0), COALESCE(m.killed,0), "
						"COALESCE(k.active_children,0) "
						"FROM conversation_summaries m "
						"LEFT JOIN ("
						"  SELECT parent_conversation_id, COUNT(*) AS active_children "
						"  FROM conversation_summaries "
						"  WHERE parent_conversation_id <> '' AND COALESCE(killed,0) = 0 "
						"    AND (status LIKE '%RUNNING%' OR COALESCE(not_fully_idle,0) = 1) "
						"  GROUP BY parent_conversation_id"
						") k ON k.parent_conversation_id = m.conversation_id "
						"WHERE m.parent_conversation_id IS NULL OR m.parent_conversation_id = '' "
						"ORDER BY m.last_modified_time DESC LIMIT ?;";
					sqlite3_stmt *stmt = NULL;
					size_t pos = (size_t)snprintf(out_buf, out_buf_cap, "{\"conversations\":[");
					int count = 0;
					if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
						sqlite3_bind_int(stmt, 1, limit);
						while (sqlite3_step(stmt) == SQLITE_ROW && pos + 1536u < out_buf_cap) {
							const char *id = (const char *)sqlite3_column_text(stmt, 0);
							const char *ti = (const char *)sqlite3_column_text(stmt, 1);
							const char *pv = (const char *)sqlite3_column_text(stmt, 2);
							int sc = sqlite3_column_int(stmt, 3);
							const char *lm = (const char *)sqlite3_column_text(stmt, 4);
							const char *ws = (const char *)sqlite3_column_text(stmt, 5);
							const char *st = (const char *)sqlite3_column_text(stmt, 6);
							const char *pi = (const char *)sqlite3_column_text(stmt, 7);
							int nfi = sqlite3_column_int(stmt, 8);
							int kil = sqlite3_column_int(stmt, 9);
							int ac = sqlite3_column_int(stmt, 10);
							if (!include_archived && id && id[0] != '\0') {
								csg_conv_override_t ov_c;
								if (copy_conv_override_safe(id, &ov_c) && (ov_c.deleted || ov_c.archived == 1)) {
									continue;
								}
							}
							char lm_norm[96], st_norm[96], ws_json[768];
							normalize_rfc3339(lm ? lm : "", lm_norm, sizeof(lm_norm));
							normalize_cascade_status(st ? st : "", st_norm, sizeof(st_norm));
							(void)format_workspace_uris_json(ws ? ws : "", ws_json, sizeof(ws_json));
							char eid[128], eti[512], epv[512], elm[96], est[96], epi[128];
							json_escape_into(id ? id : "", eid, sizeof(eid));
							json_escape_into(ti ? ti : "", eti, sizeof(eti));
							json_escape_into(pv ? pv : "", epv, sizeof(epv));
							json_escape_into(lm_norm, elm, sizeof(elm));
							json_escape_into(st_norm, est, sizeof(est));
							json_escape_into(pi ? pi : "", epi, sizeof(epi));
							int w = snprintf(out_buf + pos, out_buf_cap - pos,
								"%s{\"conversationId\":\"%s\",\"title\":\"%s\",\"preview\":\"%s\","
								"\"stepCount\":%d,\"lastModifiedTime\":\"%s\",\"workspaceUris\":%s,"
								"\"status\":\"%s\",\"projectId\":\"%s\",\"notFullyIdle\":%s,"
								"\"killed\":%s,\"activeChildren\":%d}",
								count ? "," : "", eid, eti, epv, sc, elm, ws_json, est, epi,
								nfi ? "true" : "false", kil ? "true" : "false", ac);
							if (w > 0 && pos + (size_t)w < out_buf_cap) pos += (size_t)w;
							count++;
						}
						sqlite3_finalize(stmt);
					}
					sqlite3_close(db);
					snprintf(out_buf + pos, out_buf_cap - pos, "]}");
					send_json(cfd, 200, "OK", out_buf);
				}
			} else if (strcmp(rpc_name, "GetConversation") == 0) {
				char cid[128] = "";
				if (!extract_json_str(body, "conversationId", cid, sizeof(cid)) &&
				    !extract_json_str(body, "id", cid, sizeof(cid))) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_conversation_id\"}");
				} else {
					sqlite3 *db = NULL;
					if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READONLY, NULL) != SQLITE_OK || !db) {
						if (db) sqlite3_close(db);
						send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
					} else {
						sqlite3_busy_timeout(db, 5000);
						const char *sql =
							"SELECT conversation_id, title, preview, step_count, last_modified_time, "
							"workspace_uris, status, project_id, COALESCE(not_fully_idle,0), COALESCE(killed,0) "
							"FROM conversation_summaries WHERE conversation_id = ? LIMIT 1;";
						sqlite3_stmt *stmt = NULL;
						bool found = false;
						if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
							sqlite3_bind_text(stmt, 1, cid, -1, SQLITE_STATIC);
							if (sqlite3_step(stmt) == SQLITE_ROW) {
								found = true;
								const char *id = (const char *)sqlite3_column_text(stmt, 0);
								const char *ti = (const char *)sqlite3_column_text(stmt, 1);
								const char *pv = (const char *)sqlite3_column_text(stmt, 2);
								int sc = sqlite3_column_int(stmt, 3);
								const char *lm = (const char *)sqlite3_column_text(stmt, 4);
								const char *ws = (const char *)sqlite3_column_text(stmt, 5);
								const char *st = (const char *)sqlite3_column_text(stmt, 6);
								const char *pi = (const char *)sqlite3_column_text(stmt, 7);
								int nfi = sqlite3_column_int(stmt, 8);
								int kil = sqlite3_column_int(stmt, 9);
								char lm_norm[96], st_norm[96], ws_json[768];
								normalize_rfc3339(lm ? lm : "", lm_norm, sizeof(lm_norm));
								normalize_cascade_status(st ? st : "", st_norm, sizeof(st_norm));
								(void)format_workspace_uris_json(ws ? ws : "", ws_json, sizeof(ws_json));
								char eid[128], eti[512], epv[512], elm[96], est[96], epi[128];
								json_escape_into(id ? id : "", eid, sizeof(eid));
								json_escape_into(ti ? ti : "", eti, sizeof(eti));
								json_escape_into(pv ? pv : "", epv, sizeof(epv));
								json_escape_into(lm_norm, elm, sizeof(elm));
								json_escape_into(st_norm, est, sizeof(est));
								json_escape_into(pi ? pi : "", epi, sizeof(epi));
								snprintf(out_buf, out_buf_cap,
									"{\"conversation\":{\"conversationId\":\"%s\",\"title\":\"%s\","
									"\"preview\":\"%s\",\"stepCount\":%d,\"lastModifiedTime\":\"%s\","
									"\"workspaceUris\":%s,\"status\":\"%s\",\"projectId\":\"%s\","
									"\"notFullyIdle\":%s,\"killed\":%s}}",
									eid, eti, epv, sc, elm, ws_json, est, epi,
									nfi ? "true" : "false", kil ? "true" : "false");
							}
							sqlite3_finalize(stmt);
						}
						sqlite3_close(db);
						if (found) send_json(cfd, 200, "OK", out_buf);
						else send_json(cfd, 404, "Not Found", "{\"conversation\":null}");
					}
				}
			} else if (strcmp(rpc_name, "CreateConversation") == 0) {
				char cid[128] = "";
				char title[256] = "";
				char ws_uris[512] = "";
				char proj_id[128] = "";
				if (!extract_json_str(body, "conversationId", cid, sizeof(cid)) &&
				    !extract_json_str(body, "id", cid, sizeof(cid))) {
					gen_hex_token(cid, 16u);
				}
				(void)extract_json_str(body, "title", title, sizeof(title));
				(void)extract_json_str_or_array(body, "workspaceUris", ws_uris, sizeof(ws_uris));
				(void)extract_json_str(body, "projectId", proj_id, sizeof(proj_id));
				time_t now_t = time(NULL);
				struct tm now_tm;
				char iso_ts[32] = "";
				gmtime_r(&now_t, &now_tm);
				strftime(iso_ts, sizeof(iso_ts), "%Y-%m-%dT%H:%M:%SZ", &now_tm);
				sqlite3 *db = NULL;
				if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, NULL) != SQLITE_OK || !db) {
					if (db) sqlite3_close(db);
					send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
				} else {
					sqlite3_busy_timeout(db, 5000);
					(void)sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
					const char *sql =
						"INSERT OR REPLACE INTO conversation_summaries "
						"(conversation_id, title, preview, step_count, last_modified_time, "
						"workspace_uris, status, project_id, last_user_input_time, last_user_input_step_index) "
						"VALUES (?, ?, '', 0, ?, ?, 'CASCADE_RUN_STATUS_IDLE', ?, ?, -1);";
					sqlite3_stmt *stmt = NULL;
					int rc = SQLITE_ERROR;
					if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
						sqlite3_bind_text(stmt, 1, cid, -1, SQLITE_STATIC);
						sqlite3_bind_text(stmt, 2, title, -1, SQLITE_STATIC);
						sqlite3_bind_text(stmt, 3, iso_ts, -1, SQLITE_STATIC);
						sqlite3_bind_text(stmt, 4, ws_uris, -1, SQLITE_STATIC);
						sqlite3_bind_text(stmt, 5, proj_id, -1, SQLITE_STATIC);
						sqlite3_bind_text(stmt, 6, iso_ts, -1, SQLITE_STATIC);
						rc = sqlite3_step(stmt);
						sqlite3_finalize(stmt);
					}
					sqlite3_close(db);
					if (rc == SQLITE_DONE) {
						char eid[128], eti[512], ws_json[768];
						json_escape_into(cid, eid, sizeof(eid));
						json_escape_into(title, eti, sizeof(eti));
						(void)format_workspace_uris_json(ws_uris, ws_json, sizeof(ws_json));
						snprintf(out_buf, out_buf_cap,
							"{\"conversation\":{\"conversationId\":\"%s\",\"title\":\"%s\","
							"\"lastModifiedTime\":\"%s\",\"workspaceUris\":%s,"
							"\"status\":\"CASCADE_RUN_STATUS_IDLE\"}}",
							eid, eti, iso_ts, ws_json);
						send_json(cfd, 200, "OK", out_buf);
					} else {
						send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"db_insert_failed\"}");
					}
				}
			} else if (strcmp(rpc_name, "UpdateConversation") == 0) {
				char cid[128] = "";
				char title[256] = "";
				char status[64] = "";
				char ann_json[512] = "";
				if (!extract_json_str(body, "conversationId", cid, sizeof(cid)) &&
				    !extract_json_str(body, "id", cid, sizeof(cid))) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_conversation_id\"}");
				} else {
					bool has_title = extract_json_str(body, "title", title, sizeof(title));
					bool has_status = extract_json_str(body, "status", status, sizeof(status));
					if (strstr(body, "\"annotations\"") != NULL &&
					    extract_json_obj(body, "annotations", ann_json, sizeof(ann_json))) {
						if (!has_title && extract_json_str(ann_json, "title", title, sizeof(title))) {
							has_title = true;
						}
						if (!has_status && extract_json_str(ann_json, "status", status, sizeof(status))) {
							has_status = true;
						}
					}
					char status_norm[96] = "";
					if (has_status) {
						normalize_cascade_status(status, status_norm, sizeof(status_norm));
					}
					time_t now_t = time(NULL);
					struct tm now_tm;
					char iso_ts[32] = "";
					gmtime_r(&now_t, &now_tm);
					strftime(iso_ts, sizeof(iso_ts), "%Y-%m-%dT%H:%M:%SZ", &now_tm);
					sqlite3 *db = NULL;
					if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE, NULL) != SQLITE_OK || !db) {
						if (db) sqlite3_close(db);
						send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
					} else {
						sqlite3_busy_timeout(db, 5000);
						(void)sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
						const char *sql =
							"UPDATE conversation_summaries SET "
							"title = CASE WHEN ? THEN ? ELSE title END, "
							"status = CASE WHEN ? THEN ? ELSE status END, "
							"last_modified_time = ? "
							"WHERE conversation_id = ?;";
						sqlite3_stmt *stmt = NULL;
						int rc = SQLITE_ERROR;
						if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK && stmt) {
							sqlite3_bind_int(stmt, 1, has_title ? 1 : 0);
							sqlite3_bind_text(stmt, 2, title, -1, SQLITE_STATIC);
							sqlite3_bind_int(stmt, 3, has_status ? 1 : 0);
							sqlite3_bind_text(stmt, 4, has_status ? status_norm : "", -1, SQLITE_STATIC);
							sqlite3_bind_text(stmt, 5, iso_ts, -1, SQLITE_STATIC);
							sqlite3_bind_text(stmt, 6, cid, -1, SQLITE_STATIC);
							rc = sqlite3_step(stmt);
							sqlite3_finalize(stmt);
						}
						sqlite3_close(db);
						if (rc == SQLITE_DONE) send_json(cfd, 200, "OK", "{}");
						else send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"db_update_failed\"}");
					}
				}
			} else if (strcmp(rpc_name, "DeleteConversation") == 0) {
				char cid[128] = "";
				if (!extract_json_str(body, "conversationId", cid, sizeof(cid)) &&
				    !extract_json_str(body, "id", cid, sizeof(cid))) {
					send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing_conversation_id\"}");
				} else {
					sqlite3 *db = NULL;
					if (sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE, NULL) != SQLITE_OK || !db) {
						if (db) sqlite3_close(db);
						send_json(cfd, 503, "Service Unavailable", "{\"ok\":false,\"error\":\"db_open_failed\"}");
					} else {
						sqlite3_busy_timeout(db, 5000);
						(void)sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
						sqlite3_stmt *stmt = NULL;
						int rc = SQLITE_ERROR;
						if (sqlite3_prepare_v2(db,
								"DELETE FROM conversation_summaries WHERE conversation_id = ?;",
								-1, &stmt, NULL) == SQLITE_OK && stmt) {
							sqlite3_bind_text(stmt, 1, cid, -1, SQLITE_STATIC);
							rc = sqlite3_step(stmt);
							sqlite3_finalize(stmt);
						}
						sqlite3_close(db);
						if (rc == SQLITE_DONE) send_json(cfd, 200, "OK", "{}");
						else send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"db_delete_failed\"}");
					}
				}
			} else {
				send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"unimplemented_rpc\"}");
			}
		} else {
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"not_found\"}");
		}
#undef mcp
#undef rpc_ctx
#undef orch_cli
#undef orch_srv
}

static void handle_client_fd_locked(int cfd, const char *method, const char *raw_path, const char *query_str, const char *body, size_t body_len, bool is_mutating) {
	const size_t out_buf_cap = 131072u;
	char *out_buf = (char *)malloc(out_buf_cap);
	if (!out_buf) {
		send_json(cfd, 500, "Internal Server Error", "{\"ok\":false,\"error\":\"oom\"}");
		return;
	}
	handle_client_fd_locked_impl(cfd, method, raw_path, query_str, body, body_len, is_mutating, out_buf, out_buf_cap);
	free(out_buf);
}

int main(int argc, char **argv) {
	volatile const char *agy_feature_marker = k_agy_feature_marker;
	if (!agy_feature_marker || agy_feature_marker[0] == '\0') return 1;
	const char *bind_host = "127.0.0.1";
	uint16_t port = 3000u;
	const char *mcp_bin = "/home/dev/.local/bin/holywisp-mcp";
	const char *workspace_id = NULL;
	const char *app_data_dir = NULL;

	for (int i = 1; i < argc; i++) {
		if ((strcmp(argv[i], "--bind") == 0 || strcmp(argv[i], "--host") == 0) && i + 1 < argc) {
			bind_host = argv[++i];
		} else if (strcmp(argv[i], "--port") == 0 && i + 1 < argc) {
			port = (uint16_t)atoi(argv[++i]);
		} else if (strcmp(argv[i], "--mcp-bin") == 0 && i + 1 < argc) {
			mcp_bin = argv[++i];
		} else if (strcmp(argv[i], "--workspace_id") == 0 && i + 1 < argc) {
			workspace_id = argv[++i];
		} else if (strcmp(argv[i], "--app_data_dir") == 0 && i + 1 < argc) {
			app_data_dir = argv[++i];
		} else if (strcmp(argv[i], "--write-discovery") == 0) {
			g_ls_write_discovery = true;
		}
	}
	(void)workspace_id;
	(void)app_data_dir;

	{
		struct sigaction sa;
		memset(&sa, 0, sizeof(sa));
		sa.sa_handler = on_sig;
		sigemptyset(&sa.sa_mask);
		sa.sa_flags = 0; /* Keep accept/poll interruptible on macOS/BSD. */
		sigaction(SIGINT, &sa, NULL);
		sigaction(SIGTERM, &sa, NULL);
	}
	signal(SIGPIPE, SIG_IGN);

	/* Intentionally shared singletons initialized once in main() before worker threads start. */
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe_mem;
	static csg_ls_rpc_ctx_t ls_ctx;
	static csg_account_store_t acct_store;

	csg_hook_bus_init(&g_hook_bus);
	if (csg_hook_plugin_mgr_init(&g_hook_plugins, &g_hook_bus) != CSG_HOOK_PLUGIN_OK) {
		fprintf(stderr, "csg_orch_daemon: fatal: hook plugin manager init failed\n");
		return 1;
	}
	csg_mcp_client_init(&g_main_mcp);
	bool mcp_ok = csg_mcp_client_connect(&g_main_mcp, mcp_bin);
	if (mcp_ok) {
		csg_mcp_client_list_tools(&g_main_mcp);
	}

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe_mem);
	csg_transport_connect(&t_cli, &pipe_mem.addr_b);
	uint64_t ms = 1000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	csg_orch_client_init(&g_main_orch_cli, &t_cli, NULL, NULL);
	csg_orch_server_init(&g_main_orch_srv, &t_srv, NULL, NULL, csg_orch_mcp_tool_exec, &g_main_mcp);
	csg_orch_rpc_ctx_init(&g_main_rpc_ctx, &g_main_orch_srv, &g_main_orch_cli);
	csg_ls_rpc_ctx_init(&ls_ctx, NULL, 0);
	{
		atomic_store_explicit(&g_daemon_start_ms, now_epoch_ms(), memory_order_release);
		csg_acct_wire_result_t acct_res;
		csg_acct_wire_status_t ast = csg_orch_accounts_wire_ctx(&ls_ctx, &acct_store, NULL, &acct_res);
		atomic_store_explicit(&g_auth_logged_in, ls_ctx.logged_in, memory_order_release);
		atomic_store_explicit(&g_auth_logged_out, false, memory_order_release);
		atomic_store_explicit(&g_auth_account_count, (uint32_t)acct_res.accounts_loaded, memory_order_release);
		if (acct_store.primary_index >= 0 && (size_t)acct_store.primary_index < acct_store.count) {
			snprintf(g_auth_active_plan, sizeof(g_auth_active_plan), "%s",
			         acct_store.accounts[acct_store.primary_index].plan_tier);
		} else {
			g_auth_active_plan[0] = '\0';
		}
		snprintf(g_auth_expired_reason, sizeof(g_auth_expired_reason), "%s",
		         acct_res.auth_expired_reason);
		if (ast == CSG_ACCT_WIRE_OK) {
			fprintf(stderr,
			        "csg_orch_daemon: accounts loaded=%zu primary=%d logged_in=%d path=%s\n",
			        acct_res.accounts_loaded,
			        acct_res.primary_index,
			        ls_ctx.logged_in ? 1 : 0,
			        acct_res.resolved_path);
		} else {
			fprintf(stderr,
			        "csg_orch_daemon: accounts unavailable (%s): %s (path=%s)\n",
			        csg_acct_wire_status_name(ast),
			        acct_res.error,
			        acct_res.resolved_path);
		}
	}
	csg_orch_rpc_set_ls_batch_delegate(&g_main_rpc_ctx, ls_batch_delegate_cb, &ls_ctx);

	int lfd = socket(AF_INET, SOCK_STREAM, 0);
	if (lfd < 0) {
		perror("socket");
		return 1;
	}
	int one = 1;
	setsockopt(lfd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));

	struct sockaddr_in addr;
	memset(&addr, 0, sizeof(addr));
	addr.sin_family = AF_INET;
	addr.sin_port = htons(port);
	if (inet_pton(AF_INET, bind_host, &addr.sin_addr) != 1) {
		fprintf(stderr, "invalid bind address: %s\n", bind_host);
		close(lfd);
		return 1;
	}
	if (bind(lfd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
		perror("bind");
		close(lfd);
		return 1;
	}
	if (listen(lfd, 512) != 0) {
		perror("listen");
		close(lfd);
		return 1;
	}
	{
		struct sockaddr_in bound_addr;
		socklen_t blen = (socklen_t)sizeof(bound_addr);
		if (getsockname(lfd, (struct sockaddr *)&bound_addr, &blen) == 0) {
			g_listen_port = ntohs(bound_addr.sin_port);
		} else {
			g_listen_port = port;
		}
	}
	init_orch_api_token();
	init_owner_auth();
	init_ls_discovery_tokens();
	init_wire_fingerprint_json();
	write_ls_discovery_file(g_listen_port);

	fprintf(stderr,
	        "csg_orch_daemon listening on %s:%u mcp=%s/%s tools=%u connectrpc=307 workers=%d\n",
	        bind_host, (unsigned)port,
	        mcp_ok ? g_main_mcp.server_name : "offline",
	        mcp_ok ? g_main_mcp.server_version : "0",
	        g_main_mcp.tool_count,
	        CSG_POOL_WORKERS);
	fflush(stderr);

	load_conv_overrides();
	load_plugin_states();
	load_automations();
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
	j2w_host_ensure_init();
#endif
	usage_swr_start();
	swr_snap_start();

	pthread_attr_t w_attr;
	pthread_attr_init(&w_attr);
	(void)pthread_attr_setstacksize(&w_attr, 2u * 1024u * 1024u);

	pthread_t workers[CSG_POOL_WORKERS];
	int started_workers = 0;
	for (int i = 0; i < CSG_POOL_WORKERS; i++) {
		int rc = pthread_create(&workers[i], &w_attr, daemon_worker_thread, (void *)(intptr_t)i);
		if (rc == 0) {
			started_workers++;
		} else {
			fprintf(stderr, "csg_orch_daemon: worker %d pthread_create failed: %s\n", i, strerror(rc));
		}
	}
	pthread_attr_destroy(&w_attr);
	atomic_store_explicit(&g_ssr_started_workers, (uint32_t)started_workers, memory_order_release);

	while (!g_stop) {
		struct pollfd pfd;
		pfd.fd = lfd;
		pfd.events = POLLIN;
		pfd.revents = 0;
		int pr = poll(&pfd, 1, 200);
		if (pr < 0) {
			if (errno == EINTR) continue;
			break;
		}
		if (pr == 0) continue;
		int cfd = accept(lfd, NULL, NULL);
		if (cfd < 0) {
			if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
			break;
		}
		pool_push_fd(cfd);
	}

	pthread_mutex_lock(&g_pool_mu);
	g_pool_shutdown = true;
	pthread_cond_broadcast(&g_pool_cv);
	pthread_mutex_unlock(&g_pool_mu);
	for (int i = 0; i < started_workers; i++) {
		pthread_join(workers[i], NULL);
	}
	swr_snap_shutdown();
	usage_swr_shutdown();
#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
	if (g_j2w_host_ready) {
		csg_j2w_host_shutdown(&g_j2w_host);
		g_j2w_host_ready = false;
	}
#endif

	remove_ls_discovery_file();
	csg_hook_plugin_mgr_shutdown(&g_hook_plugins);
	close(lfd);
	csg_mcp_client_disconnect(&g_main_mcp);
	return 0;
}
