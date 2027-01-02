#define _XOPEN_SOURCE 700
#define main csg_orch_daemon_main
#include "csg_orch_daemon.c"
#undef main

#include "orchestrator/csg_json_validate.h"
#include <assert.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>

static int http_req_local(
	uint16_t port,
	const char *method,
	const char *path,
	const char *host_hdr,
	const char *extra_hdrs,
	const char *body,
	char *resp,
	size_t cap
) {
	int fd = socket(AF_INET, SOCK_STREAM, 0);
	if (fd < 0) return -1;
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_port = htons(port);
	sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	if (connect(fd, (struct sockaddr *)&sa, sizeof(sa)) != 0) {
		close(fd);
		return -1;
	}
	{
		struct timeval tv;
		tv.tv_sec = 5;
		tv.tv_usec = 0;
		(void)setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
		(void)setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
	}
	char host_buf[128];
	if (host_hdr && host_hdr[0]) {
		snprintf(host_buf, sizeof(host_buf), "%s", host_hdr);
	} else {
		snprintf(host_buf, sizeof(host_buf), "127.0.0.1:%u", (unsigned)port);
	}
	size_t blen = body ? strlen(body) : 0u;
	char req[4096];
	int rlen = snprintf(
		req, sizeof(req),
		"%s %s HTTP/1.1\r\n"
		"Host: %s\r\n"
		"%s"
		"Content-Length: %zu\r\n"
		"Connection: close\r\n\r\n%s",
		method, path, host_buf, extra_hdrs ? extra_hdrs : "",
		blen, body ? body : ""
	);
	ssize_t wr = write(fd, req, (size_t)rlen);
	if (wr != rlen) {
		close(fd);
		return -1;
	}
	size_t tot = 0u;
	while (tot + 1u < cap) {
		ssize_t rd = read(fd, resp + tot, cap - 1u - tot);
		if (rd <= 0) break;
		tot += (size_t)rd;
	}
	resp[tot] = '\0';
	close(fd);
	int code = 0;
	if (sscanf(resp, "HTTP/1.%*d %d", &code) != 1) return -1;
	return code;
}

static int http_req_local_bin(
	uint16_t port,
	const char *method,
	const char *path,
	const char *host_hdr,
	const char *extra_hdrs,
	const char *body,
	size_t blen,
	char *resp,
	size_t cap,
	size_t *resp_len_out
) {
	int fd = socket(AF_INET, SOCK_STREAM, 0);
	if (fd < 0) return -1;
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	sa.sin_port = htons(port);
	if (connect(fd, (struct sockaddr *)&sa, sizeof(sa)) != 0) {
		close(fd);
		return -1;
	}
	{
		struct timeval tv;
		tv.tv_sec = 5;
		tv.tv_usec = 0;
		(void)setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
	}
	char host_buf[128];
	if (host_hdr && host_hdr[0]) {
		snprintf(host_buf, sizeof(host_buf), "%s", host_hdr);
	} else {
		snprintf(host_buf, sizeof(host_buf), "127.0.0.1:%u", (unsigned)port);
	}
	char req[4096];
	int hlen = snprintf(
		req, sizeof(req),
		"%s %s HTTP/1.1\r\n"
		"Host: %s\r\n"
		"%s"
		"Content-Length: %zu\r\n"
		"Connection: close\r\n\r\n",
		method, path, host_buf, extra_hdrs ? extra_hdrs : "", blen
	);
	if (hlen <= 0 || (size_t)hlen + blen > sizeof(req)) {
		close(fd);
		return -1;
	}
	if (body && blen > 0u) {
		memcpy(req + hlen, body, blen);
	}
	size_t total = (size_t)hlen + blen;
	ssize_t wr = write(fd, req, total);
	if (wr != (ssize_t)total) {
		close(fd);
		return -1;
	}
	size_t tot = 0u;
	while (tot + 1u < cap) {
		ssize_t rd = read(fd, resp + tot, cap - 1u - tot);
		if (rd <= 0) break;
		tot += (size_t)rd;
	}
	resp[tot] = '\0';
	if (resp_len_out) *resp_len_out = tot;
	close(fd);
	int code = 0;
	if (sscanf(resp, "HTTP/1.%*d %d", &code) != 1) return -1;
	return code;
}

static int http_get_local(uint16_t port, const char *path, char *resp, size_t cap) {
	return http_req_local(port, "GET", path, NULL, NULL, NULL, resp, cap);
}

static bool waitpid_bounded(pid_t pid, int *status_out, int timeout_ms) {
	int elapsed = 0;
	while (elapsed < timeout_ms) {
		int st = 0;
		pid_t r = waitpid(pid, &st, WNOHANG);
		if (r == pid) {
			if (status_out) *status_out = st;
			return true;
		}
		if (r < 0) return false;
		struct timespec ts = { 0, 20 * 1000 * 1000 };
		nanosleep(&ts, NULL);
		elapsed += 20;
	}
	(void)kill(pid, SIGKILL);
	int st = 0;
	(void)waitpid(pid, &st, 0);
	if (status_out) *status_out = st;
	return false;
}

static uint16_t pick_free_port(void) {
	int fd = socket(AF_INET, SOCK_STREAM, 0);
	assert(fd >= 0);
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	sa.sin_port = 0;
	assert(bind(fd, (struct sockaddr *)&sa, sizeof(sa)) == 0);
	socklen_t slen = sizeof(sa);
	assert(getsockname(fd, (struct sockaddr *)&sa, &slen) == 0);
	uint16_t port = ntohs(sa.sin_port);
	close(fd);
	return port;
}

static void test_json_validator_unit(void) {
	/* Valid containers */
	const char *v1 = "{}";
	const char *v2 = "[]";
	const char *v3 = "  {\"ok\":true,\"n\":-12.5e+2,\"s\":\"a\\nb\\u0041\",\"nil\":null,\"arr\":[1,0,false]}  ";
	assert(csg_json_is_complete_container(v1, strlen(v1)));
	assert(csg_json_is_complete_container(v2, strlen(v2)));
	assert(csg_json_is_complete_container(v3, strlen(v3)));

	/* Nesting depth exactly 64 is accepted; 65 is rejected */
	char nest64[129];
	for (size_t i = 0u; i < 64u; i++) {
		nest64[i] = '[';
		nest64[64u + i] = ']';
	}
	nest64[128] = '\0';
	assert(csg_json_is_complete_container(nest64, 128u));

	char nest65[131];
	for (size_t i = 0u; i < 65u; i++) {
		nest65[i] = '[';
		nest65[65u + i] = ']';
	}
	nest65[130] = '\0';
	assert(!csg_json_is_complete_container(nest65, 130u));

	/* NULL / zero-length */
	assert(!csg_json_is_complete_container(NULL, 0u));
	assert(!csg_json_is_complete_container(v1, 0u));

	/* Root primitives */
	assert(!csg_json_is_complete_container("\"hi\"", 4u));
	assert(!csg_json_is_complete_container("123", 3u));
	assert(!csg_json_is_complete_container("true", 4u));
	assert(!csg_json_is_complete_container("null", 4u));

	/* Truncated containers */
	assert(!csg_json_is_complete_container("{\"a\":1", 6u));
	assert(!csg_json_is_complete_container("[1,2", 4u));

	/* Trailing garbage */
	assert(!csg_json_is_complete_container("{}x", 3u));
	assert(!csg_json_is_complete_container("{} {}", 5u));

	/* Embedded NUL */
	const char nul_in[] = "{\"a\":\0}";
	assert(!csg_json_is_complete_container(nul_in, 7u));

	/* Unescaped control char */
	const char ctrl_in[] = "{\"a\":\"\x01\"}";
	assert(!csg_json_is_complete_container(ctrl_in, strlen(ctrl_in)));

	/* Bad escapes */
	assert(!csg_json_is_complete_container("{\"a\":\"\\x\"}", 10u));
	assert(!csg_json_is_complete_container("{\"a\":\"\\u123\"}", 13u));

	/* Malformed numbers */
	assert(!csg_json_is_complete_container("{\"n\":01}", 8u));
	assert(!csg_json_is_complete_container("{\"n\":1.}", 8u));
	assert(!csg_json_is_complete_container("{\"n\":1e}", 8u));
	assert(!csg_json_is_complete_container("{\"n\":-}", 7u));

	/* Trailing commas */
	assert(!csg_json_is_complete_container("{\"a\":1,}", 8u));
	assert(!csg_json_is_complete_container("[1,]", 4u));
}

static void test_swr_snapshot_w153_unit(void) {
	assert(CSG_SWR_SNAP_SLOTS == 32u);
	assert(CSG_SWR_SNAP_TTL_MS == 30000ULL);
	assert(CSG_SWR_PREWARM_MAX == 16u);

	/* Payload validation rejects empty/error/truncated responses */
	const char *err_json = "{\"ok\":false,\"error\":\"oom\"}";
	const char *empty_obj = "{}";
	const char *trunc_json = "{\"ok\":true,\"turns\":[";
	const char *empty_turns = "{\"ok\":true,\"conversation_id\":\"x\",\"turn_count\":0,\"turns\":[]}";
	const char *good_turns = "{\"ok\":true,\"conversation_id\":\"x\",\"turn_count\":2,\"turns\":[{\"seq\":1},{\"seq\":2}]}";
	const char *newer_turns = "{\"ok\":true,\"conversation_id\":\"x\",\"turn_count\":3,\"turns\":[{\"seq\":1},{\"seq\":2},{\"seq\":3}]}";

	assert(!swr_snap_payload_is_ok(NULL, 0u));
	assert(!swr_snap_payload_is_ok(empty_obj, strlen(empty_obj)));
	assert(!swr_snap_payload_is_ok(err_json, strlen(err_json)));
	assert(!swr_snap_payload_is_ok(trunc_json, strlen(trunc_json)));
	assert(swr_snap_payload_is_ok(empty_turns, strlen(empty_turns)));
	assert(swr_snap_payload_is_ok(good_turns, strlen(good_turns)));

	/* Populated slot must never be overwritten by error or empty-turns payload */
	csg_swr_snap_slot_t slot;
	memset(&slot, 0, sizeof(slot));
	slot.valid = true;
	slot.buf = (char *)good_turns;
	slot.len = strlen(good_turns);
	assert(!swr_snap_should_replace(&slot, err_json, strlen(err_json)));
	assert(!swr_snap_should_replace(&slot, empty_turns, strlen(empty_turns)));
	assert(swr_snap_should_replace(&slot, newer_turns, strlen(newer_turns)));

	/* Empty slot accepts valid initial payload */
	csg_swr_snap_slot_t empty_slot;
	memset(&empty_slot, 0, sizeof(empty_slot));
	assert(swr_snap_should_replace(&empty_slot, empty_turns, strlen(empty_turns)));
	assert(!swr_snap_should_replace(&empty_slot, err_json, strlen(err_json)));

	/* Prewarm queue caps at 16 and always includes lil xan, cantseegravity, powerMouse, vibeos, and kewl */
	pthread_mutex_lock(&g_swr_snap_mu);
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		free(g_swr_snap[i].buf);
		memset(&g_swr_snap[i], 0, sizeof(g_swr_snap[i]));
	}
	const char *sample_pinned =
		"{\"ok\":true,\"pinned\":["
		"{\"id\":\"cc2d7e88-3b3b-467b-84ff-d5587c44944c\"},"
		"{\"id\":\"pin-a1\"},{\"id\":\"pin-a2\"},{\"id\":\"pin-a3\"},"
		"{\"id\":\"pin-a4\"},{\"id\":\"pin-a5\"},{\"id\":\"pin-a6\"},"
		"{\"id\":\"pin-a7\"},{\"id\":\"pin-a8\"},{\"id\":\"pin-a9\"},"
		"{\"id\":\"pin-a10\"},{\"id\":\"pin-a11\"},{\"id\":\"pin-a12\"},"
		"{\"id\":\"pin-a13\"},{\"id\":\"pin-a14\"}"
		"]}";
	size_t queued = swr_queue_prewarm_snapshots_locked(sample_pinned);
	assert(queued == CSG_SWR_PREWARM_MAX);
	bool saw_lil_xan = false;
	bool saw_csg = false;
	bool saw_powermouse = false;
	bool saw_vibeos = false;
	bool saw_kewl = false;
	size_t dirty_cnt = 0u;
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		if (g_swr_snap[i].dirty) {
			dirty_cnt++;
			assert(g_swr_snap[i].limit == 120);
			if (strcmp(g_swr_snap[i].conv_id, "cc2d7e88-3b3b-467b-84ff-d5587c44944c") == 0) saw_lil_xan = true;
			if (strcmp(g_swr_snap[i].conv_id, "c83b9aa3-e36d-495d-989c-24b829f94229") == 0) saw_csg = true;
			if (strcmp(g_swr_snap[i].conv_id, "01a8cacf-b620-46f7-81e6-911a9275fb20") == 0) saw_powermouse = true;
			if (strcmp(g_swr_snap[i].conv_id, "d02e8dfa-ffb7-4737-905a-0b3ab7206e65") == 0) saw_vibeos = true;
			if (strcmp(g_swr_snap[i].conv_id, "dc2450f4-e15f-4a03-9f9d-4e0f78ef3558") == 0) saw_kewl = true;
		}
	}
	assert(dirty_cnt == CSG_SWR_PREWARM_MAX);
	assert(saw_lil_xan);
	assert(saw_csg);
	assert(saw_powermouse);
	assert(saw_vibeos);
	assert(saw_kewl);
	for (size_t i = 0u; i < CSG_SWR_SNAP_SLOTS; i++) {
		memset(&g_swr_snap[i], 0, sizeof(g_swr_snap[i]));
	}

	/* Stale-while-revalidate: expired cached slot serves immediately and marks dirty */
	const char *stale_cid = "w153-swr-stale-test";
	const char *stale_body = "{\"ok\":true,\"conversation_id\":\"w153-swr-stale-test\",\"turn_count\":1,\"turns\":[{\"seq\":42}]}";
	g_swr_snap[0].valid = true;
	g_swr_snap[0].dirty = false;
	g_swr_snap[0].limit = 120;
	g_swr_snap[0].mono_ms = 0ULL;
	g_swr_snap[0].len = strlen(stale_body);
	g_swr_snap[0].buf = strdup(stale_body);
	assert(g_swr_snap[0].buf != NULL);
	snprintf(g_swr_snap[0].conv_id, sizeof(g_swr_snap[0].conv_id), "%s", stale_cid);
	pthread_mutex_unlock(&g_swr_snap_mu);

	int sv[2] = {-1, -1};
	assert(socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == 0);
	assert(try_serve_lockfree_fastpath(sv[0], "GET", "/api/thread/snapshot", "id=w153-swr-stale-test&limit=120"));
	shutdown(sv[0], SHUT_WR);
	char wire[4096];
	ssize_t nrd = read(sv[1], wire, sizeof(wire) - 1u);
	assert(nrd > 0);
	wire[nrd] = '\0';
	close(sv[0]);
	close(sv[1]);
	assert(strstr(wire, "HTTP/1.1 200 OK") != NULL);
	assert(strstr(wire, "\"seq\":42") != NULL);

	pthread_mutex_lock(&g_swr_snap_mu);
	assert(g_swr_snap[0].dirty == true);
	free(g_swr_snap[0].buf);
	memset(&g_swr_snap[0], 0, sizeof(g_swr_snap[0]));
	pthread_mutex_unlock(&g_swr_snap_mu);
}

typedef struct w87_sse_srv_ctx {
	int listen_fd;
	uint16_t port;
	char target_file[512];
	volatile int round;
	volatile int round2_saw_tool_output;
	volatile int failed;
} w87_sse_srv_ctx_t;

static void *w87_sse_server_thread(void *arg) {
	w87_sse_srv_ctx_t *sc = (w87_sse_srv_ctx_t *)arg;
	for (int req_i = 0; req_i < 2; req_i++) {
		struct sockaddr_in cli;
		socklen_t clen = sizeof(cli);
		int cfd = accept(sc->listen_fd, (struct sockaddr *)&cli, &clen);
		if (cfd < 0) {
			sc->failed = 1;
			break;
		}
		struct timeval tv = { 5, 0 };
		(void)setsockopt(cfd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
		char req[16384];
		size_t tot = 0u;
		while (tot + 1u < sizeof(req)) {
			ssize_t n = read(cfd, req + tot, sizeof(req) - 1u - tot);
			if (n <= 0) break;
			tot += (size_t)n;
			req[tot] = '\0';
			const char *hdr_end = strstr(req, "\r\n\r\n");
			if (hdr_end) {
				size_t cl = 0u;
				for (const char *p = req; p + 17 < hdr_end; p++) {
					if (strncasecmp(p, "\r\nContent-Length:", 17u) == 0) {
						cl = (size_t)strtoul(p + 17, NULL, 10);
						break;
					}
				}
				size_t body_got = tot - (size_t)((hdr_end + 4) - req);
				if (body_got >= cl) break;
			}
		}
		sc->round = req_i + 1;
		char body[2048];
		int blen = 0;
		if (req_i == 0) {
			blen = snprintf(
				body, sizeof(body),
				"data: {\"thoughtSignature\":\"sig-round-1\"}\n\n"
				"data: {\"functionCall\":{\"name\":\"read_file\",\"args\":{\"path\":\"%s\"}}}\n\n"
				"data: [DONE]\n\n",
				sc->target_file
			);
		} else {
			if (strstr(req, "DARKMATTER_SSE_TOOL_OK") != NULL) {
				sc->round2_saw_tool_output = 1;
			}
			blen = snprintf(
				body, sizeof(body),
				"data: {\"text\":\"Verified tool output\"}\n\n"
				"data: [DONE]\n\n"
			);
		}
		if (blen < 0) blen = 0;
		char resp[4096];
		int rlen = snprintf(
			resp, sizeof(resp),
			"HTTP/1.1 200 OK\r\n"
			"Content-Type: text/event-stream\r\n"
			"Content-Length: %d\r\n"
			"Connection: close\r\n\r\n%s",
			blen, body
		);
		if (rlen > 0) {
			size_t off = 0u;
			while (off < (size_t)rlen) {
				ssize_t w = write(cfd, resp + off, (size_t)rlen - off);
				if (w <= 0) break;
				off += (size_t)w;
			}
		}
		close(cfd);
	}
	return NULL;
}

static void test_w87_sse_tool_loop_e2e(void) {
	char tmp_dir[] = "/tmp/csg-sse-e2e-XXXXXX";
	assert(mkdtemp(tmp_dir) != NULL);

	char ag_dir[512];
	char daemon_dir[512];
	char hello_path[512];
	snprintf(ag_dir, sizeof(ag_dir), "%s/ag", tmp_dir);
	snprintf(daemon_dir, sizeof(daemon_dir), "%s/ag/daemon", tmp_dir);
	snprintf(hello_path, sizeof(hello_path), "%s/hello.txt", tmp_dir);
	assert(mkdir(ag_dir, 0700) == 0);
	assert(mkdir(daemon_dir, 0700) == 0);

	FILE *hf = fopen(hello_path, "wb");
	assert(hf != NULL);
	fputs("DARKMATTER_SSE_TOOL_OK", hf);
	fclose(hf);

	w87_sse_srv_ctx_t sc;
	memset(&sc, 0, sizeof(sc));
	snprintf(sc.target_file, sizeof(sc.target_file), "%s", hello_path);
	sc.listen_fd = socket(AF_INET, SOCK_STREAM, 0);
	assert(sc.listen_fd >= 0);
	int one = 1;
	(void)setsockopt(sc.listen_fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	sa.sin_port = 0;
	assert(bind(sc.listen_fd, (struct sockaddr *)&sa, sizeof(sa)) == 0);
	assert(listen(sc.listen_fd, 4) == 0);
	socklen_t slen = sizeof(sa);
	assert(getsockname(sc.listen_fd, (struct sockaddr *)&sa, &slen) == 0);
	sc.port = ntohs(sa.sin_port);

	pthread_t srv_th;
	assert(pthread_create(&srv_th, NULL, w87_sse_server_thread, &sc) == 0);

	char ep_url[128];
	snprintf(ep_url, sizeof(ep_url), "http://127.0.0.1:%u", (unsigned)sc.port);

	int err_pipe[2] = { -1, -1 };
	assert(pipe(err_pipe) == 0);

	pid_t child = fork();
	assert(child >= 0);
	if (child == 0) {
		close(err_pipe[0]);
		int dn = open("/dev/null", O_WRONLY);
		if (dn >= 0) {
			dup2(dn, STDOUT_FILENO);
			close(dn);
		}
		dup2(err_pipe[1], STDERR_FILENO);
		close(err_pipe[1]);
		char *argv_d[9];
		argv_d[0] = "csg_orch_daemon";
		argv_d[1] = "--standalone";
		argv_d[2] = "--app_data_dir";
		argv_d[3] = ag_dir;
		argv_d[4] = "--http_server_port";
		argv_d[5] = "0";
		argv_d[6] = "--cloud_code_endpoint";
		argv_d[7] = ep_url;
		argv_d[8] = NULL;
		_exit(csg_orch_daemon_main(8, argv_d));
	}
	close(err_pipe[1]);

	/* Read daemon ephemeral port from stderr startup line */
	uint16_t dport = 0u;
	char err_buf[2048];
	size_t err_tot = 0u;
	struct timeval ptv;
	(void)ptv;
	int fl = fcntl(err_pipe[0], F_GETFL, 0);
	if (fl >= 0) (void)fcntl(err_pipe[0], F_SETFL, fl | O_NONBLOCK);
	for (int i = 0; i < 150 && dport == 0u; i++) {
		ssize_t n = read(err_pipe[0], err_buf + err_tot, sizeof(err_buf) - 1u - err_tot);
		if (n > 0) {
			err_tot += (size_t)n;
			err_buf[err_tot] = '\0';
			const char *p = strstr(err_buf, "listening on 127.0.0.1:");
			if (p) {
				dport = (uint16_t)strtoul(p + 23, NULL, 10);
				break;
			}
		}
		struct timespec ts = { 0, 20 * 1000 * 1000 };
		nanosleep(&ts, NULL);
	}
	close(err_pipe[0]);
	assert(dport > 0u);

	static char resp[65536];
	int ready = 0;
	for (int i = 0; i < 100; i++) {
		if (http_get_local(dport, "/health", resp, sizeof(resp)) == 200) {
			ready = 1;
			break;
		}
		struct timespec ts = { 0, 20 * 1000 * 1000 };
		nanosleep(&ts, NULL);
	}
	assert(ready == 1);

	/* Encode SendUserCascadeMessageRequest protobuf3 */
	uint8_t item_pb[128];
	csg_pb_writer_t iw;
	csg_pb_writer_init(&iw, item_pb, sizeof(item_pb));
	csg_pb_write_string(&iw, 1u, "Read hello.txt and verify");

	uint8_t req_pb[256];
	csg_pb_writer_t rw;
	csg_pb_writer_init(&rw, req_pb, sizeof(req_pb));
	csg_pb_write_string(&rw, 1u, "w87-sse-cascade");
	assert(csg_pb_write_tag(&rw, 2u, CSG_PB_WIRE_LEN));
	assert(csg_pb_write_varint(&rw, (uint64_t)iw.pos));
	memcpy(rw.buf + rw.pos, item_pb, iw.pos);
	rw.pos += iw.pos;

	size_t send_rlen = 0u;
	int c_send = http_req_local_bin(
		dport, "POST",
		"/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
		NULL,
		"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/proto\r\nConnect-Protocol-Version: 1\r\n",
		(const char *)req_pb, rw.pos,
		resp, sizeof(resp), &send_rlen
	);
	assert(c_send == 200);

	/* StreamAgentStateUpdates cursor 0 as connect+json */
	const char *stream_req = "{\"afterSeq\":0}";
	size_t stream_rlen = 0u;
	int c_stream = http_req_local_bin(
		dport, "POST",
		"/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
		NULL,
		"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/connect+json\r\nConnect-Protocol-Version: 1\r\n",
		stream_req, strlen(stream_req),
		resp, sizeof(resp), &stream_rlen
	);
	assert(c_stream == 200);
	assert(sc.failed == 0);
	assert(sc.round == 2);
	assert(sc.round2_saw_tool_output == 1);
	const char *hdr_end = strstr(resp, "\r\n\r\n");
	assert(hdr_end != NULL);
	const uint8_t *cur = (const uint8_t *)(hdr_end + 4);
	size_t rem = stream_rlen - (size_t)(cur - (const uint8_t *)resp);
	bool saw_sig = false;
	bool saw_call_id = false;
	bool saw_final_text = false;
	while (rem >= CSG_CONNECT_ENVELOPE_SIZE) {
		uint8_t flags = 0u;
		const uint8_t *payload = NULL;
		size_t plen = 0u;
		if (!csg_connect_decode_envelope(cur, rem, &flags, &payload, &plen)) break;
		char jframe[4096];
		size_t copy_n = plen < sizeof(jframe) - 1u ? plen : sizeof(jframe) - 1u;
		memcpy(jframe, payload, copy_n);
		jframe[copy_n] = '\0';
		if (strstr(jframe, "\"thoughtSignature\":\"sig-round-1\"") != NULL) saw_sig = true;
		if (strstr(jframe, "\"toolCallId\":\"call-1\"") != NULL) saw_call_id = true;
		if (strstr(jframe, "Verified tool output") != NULL) saw_final_text = true;
		size_t adv = CSG_CONNECT_ENVELOPE_SIZE + plen;
		if (adv > rem) break;
		cur += adv;
		rem -= adv;
		if ((flags & CSG_CONNECT_FLAG_END_STREAM) != 0u) break;
	}
	assert(saw_sig);
	assert(saw_call_id);
	assert(saw_final_text);

	pthread_join(srv_th, NULL);
	close(sc.listen_fd);

	kill(child, SIGTERM);
	int st = 0;
	assert(waitpid_bounded(child, &st, 3000));

	/* Clean up temp directory tree */
	(void)unlink(hello_path);
	DIR *dd = opendir(daemon_dir);
	if (dd) {
		struct dirent *de;
		while ((de = readdir(dd)) != NULL) {
			if (strcmp(de->d_name, ".") == 0 || strcmp(de->d_name, "..") == 0) continue;
			char fp[768];
			snprintf(fp, sizeof(fp), "%s/%s", daemon_dir, de->d_name);
			(void)unlink(fp);
		}
		closedir(dd);
	}
	(void)rmdir(daemon_dir);
	(void)rmdir(ag_dir);
	(void)rmdir(tmp_dir);
}

int main(void) {
	test_json_validator_unit();
	test_swr_snapshot_w153_unit();
	test_w87_sse_tool_loop_e2e();
	const char *ov_test_path = "/tmp/csg_test_conv_overrides.json";
	const char *prov_test_path = "/tmp/csg_test_w65_providers.json";
	const char *cred_test_path = "/tmp/csg_test_w65_credentials.vault";
	const char *prompt_test_path = "/tmp/csg_test_w65_prompts.json";
	const char *jails_test_path = "/tmp/csg_test_jails.json";
	unlink(ov_test_path);
	unlink(prov_test_path);
	unlink(cred_test_path);
	unlink(prompt_test_path);
	unlink(jails_test_path);
	setenv("CSG_CONV_OVERRIDES_PATH", ov_test_path, 1);
	setenv("CSG_PROVIDERS_PATH", prov_test_path, 1);
	setenv("CSG_CREDENTIALS_PATH", cred_test_path, 1);
	setenv("CSG_PROMPTS_PATH", prompt_test_path, 1);
	setenv("CSG_JAILS_JSON", jails_test_path, 1);
	char jroot_test_path[128];
	snprintf(jroot_test_path, sizeof(jroot_test_path), "/tmp/csg_jroot_%ld", (long)getpid());
	(void)mkdir(jroot_test_path, 0755);
	setenv("CSG_JAILS_ROOT", jroot_test_path, 1);

	uint16_t port = pick_free_port();
	char port_str[16];
	snprintf(port_str, sizeof(port_str), "%u", (unsigned)port);

	pid_t child = fork();
	assert(child >= 0);
	if (child == 0) {
		int dn = open("/dev/null", O_WRONLY);
		if (dn >= 0) {
			dup2(dn, STDOUT_FILENO);
			dup2(dn, STDERR_FILENO);
			close(dn);
		}
		char *argv_d[6];
		argv_d[0] = "csg_orch_daemon";
		argv_d[1] = "--bind";
		argv_d[2] = "127.0.0.1";
		argv_d[3] = "--port";
		argv_d[4] = port_str;
		argv_d[5] = NULL;
		_exit(csg_orch_daemon_main(5, argv_d));
	}

	static char resp[131072];
	int ready = 0;
	for (int i = 0; i < 120; i++) {
		if (http_get_local(port, "/health", resp, sizeof(resp)) == 200) {
			ready = 1;
			break;
		}
		struct timespec ts = {0, 50000000};
		nanosleep(&ts, NULL);
	}
	assert(ready == 1);

	/* 1. GET /api/files?q=AGENTS&limit=20 */
	int c_files = http_get_local(port, "/api/files?q=AGENTS&limit=20", resp, sizeof(resp));
	assert(c_files == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"files\":[") != NULL);
	assert(strstr(resp, "\"path\":\"AGENTS.md\"") != NULL);
	assert(strstr(resp, "\"name\":\"AGENTS.md\"") != NULL);
	assert(strstr(resp, "\"ext\":\"md\"") != NULL);

	/* 2. GET /api/file?path=AGENTS.md (valid read) */
	int c_file = http_get_local(port, "/api/file?path=AGENTS.md", resp, sizeof(resp));
	assert(c_file == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"rel_path\":\"AGENTS.md\"") != NULL);
	assert(strstr(resp, "\"name\":\"AGENTS.md\"") != NULL);
	assert(strstr(resp, "\"truncated\":false") != NULL);
	assert(strstr(resp, "\"binary\":false") != NULL);
	assert(strstr(resp, "Darkmatter") != NULL);

	/* 3. Traversal rejection -> 403 */
	int c_trav = http_get_local(port, "/api/file?path=../../etc/passwd", resp, sizeof(resp));
	assert(c_trav == 403);

	/* 4. Sensitive paths -> 403 (.ssh, .env, *secret*, *token*, *.pem, id_*) */
	assert(http_get_local(port, "/api/file?path=/home/dev/.ssh/id_ed25519", resp, sizeof(resp)) == 403);
	assert(http_get_local(port, "/api/file?path=.env", resp, sizeof(resp)) == 403);
	assert(http_get_local(port, "/api/file?path=my_secret.txt", resp, sizeof(resp)) == 403);
	assert(http_get_local(port, "/api/file?path=api_token.json", resp, sizeof(resp)) == 403);
	assert(http_get_local(port, "/api/file?path=cert.pem", resp, sizeof(resp)) == 403);

	/* 5. Missing file -> 404 */
	assert(http_get_local(port, "/api/file?path=does_not_exist_wave34d.txt", resp, sizeof(resp)) == 404);

	/* 6. ?token= query param -> 401 */
	assert(http_get_local(port, "/api/files?token=leak", resp, sizeof(resp)) == 401);

	/* 7. GET /api/thread/snapshot -> 200 with unified fields + subagents_running + truncated */
	static char snap_resp[524288];
	int c_snap = http_get_local(port, "/api/thread/snapshot?id=c83b9aa3-e36d-495d-989c-24b829f94229&limit=5", snap_resp, sizeof(snap_resp));
	assert(c_snap == 200);
	assert(strstr(snap_resp, "\"ok\":true") != NULL);
	assert(strstr(snap_resp, "\"conversation_id\":\"c83b9aa3-e36d-495d-989c-24b829f94229\"") != NULL);
	assert(strstr(snap_resp, "\"turns\":[") != NULL);
	assert(strstr(snap_resp, "\"status\":") != NULL);
	assert(strstr(snap_resp, "\"is_running\":") != NULL);
	assert(strstr(snap_resp, "\"subagents_running\":") != NULL);
	assert(strstr(snap_resp, "\"step_started_at_ms\":") != NULL);
	assert(strstr(snap_resp, "\"artifacts\":[") != NULL);
	assert(strstr(snap_resp, "\"truncated\":") != NULL);
	assert(strstr(snap_resp, "\"focus\":") != NULL);
	assert(strstr(snap_resp, "\"subagents\":{") != NULL);
	assert(strstr(snap_resp, "\"background_tasks\":{") != NULL);
	assert(strstr(snap_resp, "\"goals\":[") != NULL);
	assert(strstr(snap_resp, "\"diff\":{") != NULL);
	assert(strstr(snap_resp, "\"pinned\":[") != NULL);
	assert(strstr(snap_resp, "\"projects\":[") != NULL);
	assert(strstr(snap_resp, "\"conversations\":[") != NULL);
	assert(strstr(snap_resp, "\"models\":[") != NULL);

	/* 8. GET /api/conversations/stream done event includes subagents_running */
	int c_sse = http_get_local(port, "/api/conversations/stream?id=c83b9aa3-e36d-495d-989c-24b829f94229&since_seq=999999999", resp, sizeof(resp));
	assert(c_sse == 200);
	assert(strstr(resp, "event: done") != NULL);
	assert(strstr(resp, "\"subagents_running\":") != NULL);
	assert(strstr(resp, "X-Content-Type-Options: nosniff") != NULL);

	/* 9. Wave 37b security hardening: Host allowlist, Origin & Sec-Fetch-Site CSRF gates */
	int c_evil_origin = http_req_local(
		port, "POST", "/api/goals/cancel", NULL,
		"Origin: https://evil.example\r\nContent-Type: application/json\r\n",
		"{}", resp, sizeof(resp));
	assert(c_evil_origin == 403);
	assert(strstr(resp, "cross_origin_rejected") != NULL);

	int c_evil_sfs = http_req_local(
		port, "POST", "/api/goals/cancel", NULL,
		"Sec-Fetch-Site: cross-site\r\nContent-Type: application/json\r\n",
		"{}", resp, sizeof(resp));
	assert(c_evil_sfs == 403);
	assert(strstr(resp, "cross_site_rejected") != NULL);

	int c_evil_host = http_req_local(
		port, "GET", "/api/remote/info", "evil.example", NULL, NULL, resp, sizeof(resp));
	assert(c_evil_host == 403);
	assert(strstr(resp, "invalid_host") != NULL);

	int c_get_sfs = http_req_local(
		port, "GET", "/api/remote/info", NULL,
		"Sec-Fetch-Site: cross-site\r\n", NULL, resp, sizeof(resp));
	assert(c_get_sfs == 403);
	assert(strstr(resp, "cross_site_rejected") != NULL);

	int c_ok_info = http_req_local(
		port, "GET", "/api/remote/info", NULL,
		"Origin: https://cantseegravity.int.eli.gift\r\n", NULL, resp, sizeof(resp));
	assert(c_ok_info == 200);
	assert(strstr(resp, "X-Content-Type-Options: nosniff") != NULL);
	assert(strstr(resp, "X-CSG-CSRF") != NULL);

	int c_ok_post = http_req_local(
		port, "POST", "/api/goals/cancel", NULL,
		"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/json\r\n",
		"{}", resp, sizeof(resp));
	assert(c_ok_post == 200);

	/* 10. Wave 40 persistent conversation mutations: pin, rename, archive, delete */
	const char *post_hdrs = "Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/json\r\n";
	assert(http_req_local(port, "POST", "/api/conversations/pin", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"pinned\":true}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"pinned\":true") != NULL);
	assert(http_req_local(port, "POST", "/api/conversations/rename", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"title\":\"Wave 40 Renamed\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"title\":\"Wave 40 Renamed\"") != NULL);
	assert(http_get_local(port, "/api/pinned", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "wave40-test-conv") != NULL);
	assert(strstr(resp, "Wave 40 Renamed") != NULL);

	/* Verify 0600 permissions on overrides file */
	struct stat ov_st;
	assert(stat(ov_test_path, &ov_st) == 0);
	assert((ov_st.st_mode & 0777) == 0600);

	/* Unpin -> removed from /api/pinned */
	assert(http_req_local(port, "POST", "/api/conversations/pin", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"pinned\":false}", resp, sizeof(resp)) == 200);
	assert(http_get_local(port, "/api/pinned", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "wave40-test-conv") == NULL);

	/* Archive + Delete */
	assert(http_req_local(port, "POST", "/api/conversations/archive", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"archived\":true}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"archived\":true") != NULL);
	assert(http_req_local(port, "POST", "/api/conversations/delete", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"deleted\":true") != NULL);

	/* 11. Wave 41 live git branches + revert + feedback endpoints */
	assert(http_get_local(port, "/api/git/branches?id=c83b9aa3-e36d-495d-989c-24b829f94229", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"current\":\"") != NULL);
	assert(strstr(resp, "\"branches\":[") != NULL);

	assert(http_req_local(port, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"turn_index\":3,\"included_messages\":["
	                      "{\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"keep me\"},"
	                      "{\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"keep me\"}"
	                      "]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"turn_index\":3") != NULL);
	assert(strstr(resp, "\"included_messages\":[") != NULL);
	assert(strstr(resp, "Message from web") != NULL);
	assert(strstr(resp, "\"preserved_count\":1") != NULL);
	assert(strstr(resp, "\"truncated\":false") != NULL);
	assert(http_req_local(port, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      "{\"id\":\"../bad\",\"turn_index\":3}", resp, sizeof(resp)) == 400);

	/* 12. Wave 44/45 GET /api/swarm real files + traversal rejection + malformed/large board */
	assert(http_get_local(port, "/api/swarm?id=c83b9aa3-e36d-495d-989c-24b829f94229&board_limit=5", snap_resp, sizeof(snap_resp)) == 200);
	assert(strstr(snap_resp, "\"ok\":true") != NULL);
	if (access("/home/dev/.gemini/antigravity/brain/c83b9aa3-e36d-495d-989c-24b829f94229/.system_generated/swarm/swarm.json", R_OK) == 0) {
		assert(strstr(snap_resp, "\"active\":true") != NULL);
		assert(strstr(snap_resp, "\"swarm\":{") != NULL);
		assert(strstr(snap_resp, "\"plan\":{") != NULL);
		assert(strstr(snap_resp, "\"members\":{") != NULL);
		assert(strstr(snap_resp, "\"board_total\":") != NULL);
		assert(strstr(snap_resp, "\"board\":[") != NULL);
	} else {
		assert(strstr(snap_resp, "\"active\":false") != NULL);
	}
	assert(http_get_local(port, "/api/swarm?id=../../etc/passwd", resp, sizeof(resp)) == 400);

	/* Wave 45 regression: malformed swarm files & >300KiB board.jsonl with partial lines */
	const char *tmp_brain = "/tmp/csg_test_brain_w45";
	const char *bad_cid = "11111111-2222-3333-4444-555555555555";
	char pbuf[256];
	mkdir(tmp_brain, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s", tmp_brain, bad_cid);
	mkdir(pbuf, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated", tmp_brain, bad_cid);
	mkdir(pbuf, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm", tmp_brain, bad_cid);
	mkdir(pbuf, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/swarm.json", tmp_brain, bad_cid);
	FILE *wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("{\"broken\": ", wf);
	fclose(wf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/plan.json", tmp_brain, bad_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("{\"goal\":{\"title\":\"Valid Plan\"}}", wf);
	fclose(wf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/members.json", tmp_brain, bad_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("not-json-at-all", wf);
	fclose(wf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/board.jsonl", tmp_brain, bad_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	for (int bi = 1; bi <= 2600; bi++) {
		fprintf(wf, "{\"seq\":%d,\"agent\":\"w\",\"text\":\"padding_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\"}\n", bi);
	}
	fputs("{\"seq\":2601,\"agent\":\"w\",\"text\":\"truncated_line_without_close\n", wf);
	fputs("{\"seq\":2602,\"agent\":\"w\",\"text\":\"final_valid_msg\"}\n", wf);
	fclose(wf);

	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/logs", tmp_brain, bad_cid);
	mkdir(pbuf, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/logs/transcript.jsonl", tmp_brain, bad_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("{\"step_index\":50,\"type\":\"SYSTEM_MESSAGE\",\"content\":\"<SYSTEM_MESSAGE>sender=system content=[EDGE HTTP RECOVERED] wisp.baby ok</SYSTEM_MESSAGE>\"}\n", wf);
	/* Wave 48: >512B transcript event */
	char big_edge[600];
	memset(big_edge, 'X', 560u);
	big_edge[560] = '\0';
	fprintf(wf, "{\"step_index\":51,\"type\":\"SYSTEM_MESSAGE\",\"content\":\"<SYSTEM_MESSAGE>sender=system content=[EDGE HTTP RECOVERED] %s</SYSTEM_MESSAGE>\"}\n", big_edge);
	/* Wave 96: stale update_steps from earlier turn MUST NOT leak after a newer USER_INPUT */
	fputs("{\"step_index\":48,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"tool_calls\":[{\"name\":\"update_steps\",\"args\":{\"steps\":\"[{\\\"status\\\":\\\"done\\\",\\\"title\\\":\\\"Stale step\\\"}]\"}}]}\n", wf);
	/* Wave 95: nav_turns user turn index + assistant preview (before step 53 so live focus stays Thinking) */
	fputs("{\"step_index\":51,\"source\":\"USER_EXPLICIT\",\"type\":\"USER_INPUT\",\"created_at\":\"2026-12-26T18:00:00Z\",\"content\":\"<USER_REQUEST>\\nhello nav turn\\n</USER_REQUEST>\"}\n", wf);
	fputs("{\"step_index\":52,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"created_at\":\"2026-12-26T18:00:05Z\",\"content\":\"reply preview text\"}\n", wf);
	/* Wave 49b addendum: pure thinking step must NOT appear in turns[], only in live focus */
	fputs("{\"step_index\":53,\"type\":\"PLANNER_RESPONSE\",\"status\":\"RUNNING\",\"thinking\":\"internal chain of thought\",\"content\":\"\"}\n", wf);
	fclose(wf);

	/* Wave 48: artifact file under bad_cid and another under other_cid */
	const char *other_cid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
	snprintf(pbuf, sizeof(pbuf), "%s/%s/note.md", tmp_brain, bad_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("# My Artifact\nHello Wave 48\n", wf);
	fclose(wf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s", tmp_brain, other_cid);
	mkdir(pbuf, 0700);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/other.md", tmp_brain, other_cid);
	wf = fopen(pbuf, "wb");
	assert(wf != NULL);
	fputs("# Other Conv Secret\n", wf);
	fclose(wf);

	uint16_t port2 = pick_free_port();
	char port2_str[16];
	snprintf(port2_str, sizeof(port2_str), "%u", (unsigned)port2);
	pid_t child2 = fork();
	assert(child2 >= 0);
	if (child2 == 0) {
		setenv("CSG_BRAIN_ROOT", tmp_brain, 1);
		int dn = open("/dev/null", O_WRONLY);
		if (dn >= 0) {
			dup2(dn, STDOUT_FILENO);
			dup2(dn, STDERR_FILENO);
			close(dn);
		}
		char *argv_d2[6] = {"csg_orch_daemon", "--bind", "127.0.0.1", "--port", port2_str, NULL};
		_exit(csg_orch_daemon_main(5, argv_d2));
	}
	int ready2 = 0;
	for (int i = 0; i < 120; i++) {
		if (http_get_local(port2, "/health", resp, sizeof(resp)) == 200) { ready2 = 1; break; }
		struct timespec ts = {0, 50000000};
		nanosleep(&ts, NULL);
	}
	assert(ready2 == 1);
	assert(http_get_local(port2, "/api/swarm?id=11111111-2222-3333-4444-555555555555&board_limit=5", snap_resp, sizeof(snap_resp)) == 200);
	assert(strstr(snap_resp, "\"swarm\":{}") != NULL);
	assert(strstr(snap_resp, "\"members\":{}") != NULL);
	assert(strstr(snap_resp, "\"title\":\"Valid Plan\"") != NULL);
	assert(strstr(snap_resp, "\"board_total\":2602") != NULL);
	assert(strstr(snap_resp, "final_valid_msg") != NULL);
	assert(strstr(snap_resp, "truncated_line_without_close") == NULL);

	/* Wave 47/48 regression: caller included_messages matching >512B + normal transcript events dedupes cleanly */
	char w48_rev[2048];
	snprintf(w48_rev, sizeof(w48_rev),
	         "{\"id\":\"11111111-2222-3333-4444-555555555555\",\"turn_index\":40,\"included_messages\":["
	         "{\"step_index\":50,\"kind\":\"status\",\"title\":\"Edge Uptime\",\"text\":\"[EDGE HTTP RECOVERED] wisp.baby ok\"},"
	         "{\"step_index\":51,\"kind\":\"status\",\"title\":\"Edge Uptime\",\"text\":\"[EDGE HTTP RECOVERED] %s\"}"
	         "]}",
	         big_edge);
	assert(http_req_local(port2, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      w48_rev, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"preserved_count\":2") != NULL);

	/* Wave 48 regression: same text/title/step with different kind BOTH preserved */
	assert(http_req_local(port2, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"turn_index\":3,\"included_messages\":["
	                      "{\"step_index\":88,\"kind\":\"status\",\"title\":\"Notice\",\"text\":\"same body\"},"
	                      "{\"step_index\":88,\"kind\":\"agent_message\",\"title\":\"Notice\",\"text\":\"same body\"}"
	                      "]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"preserved_count\":2") != NULL);

	/* Wave 49b addendum: snapshot drops kind:"thinking" turns while keeping live focus:"Thinking" */
	char art_q[384];
	snprintf(art_q, sizeof(art_q), "/api/thread/snapshot?id=%s&limit=20", bad_cid);
	assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"nav_turns\":[") != NULL);
	assert(strstr(resp, "\"steps\":[]") != NULL);
	assert(strstr(resp, "Stale step") == NULL);
	assert(strstr(resp, "hello nav turn") != NULL);
	assert(strstr(resp, "reply preview text") != NULL);
	assert(strstr(resp, "\"focus\":\"Thinking\"") != NULL);
	char *turns_end = strstr(resp, ",\"subagents\":");
	assert(turns_end != NULL);
	*turns_end = '\0';
	assert(strstr(resp, "\"kind\":\"thinking\"") == NULL);
	snprintf(art_q, sizeof(art_q), "/api/conversations/%s/nav-turns", bad_cid);
	assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"nav_turns\":[") != NULL);
	assert(strstr(resp, "\"prompt\":\"hello nav turn\"") != NULL);
	assert(strstr(resp, "\"preview\":\"reply preview text\"") != NULL);
	assert(strstr(resp, "\"title\":\"Thinking\"") == NULL);
	assert(strstr(resp, "internal chain of thought") == NULL);

	/* Wave 48/49b regression: conversation-scoped artifact auth & rel_path on GET /api/file */
	snprintf(art_q, sizeof(art_q), "/api/file?id=%s&path=%s/%s/note.md", bad_cid, tmp_brain, bad_cid);
	assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "Hello Wave 48") != NULL);
	char expect_rel[128];
	snprintf(expect_rel, sizeof(expect_rel), "\"rel_path\":\"%s/note.md\"", bad_cid);
	assert(strstr(resp, expect_rel) != NULL);
	/* Cross-conversation artifact path -> 403 */
	snprintf(art_q, sizeof(art_q), "/api/file?id=%s&path=%s/%s/other.md", bad_cid, tmp_brain, other_cid);
	assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 403);
	assert(strstr(resp, "cross_conversation_artifact_forbidden") != NULL);

	/* Wave 49b regression: artifact branch & ordinary file branch reject FIFO & directory with 403 not_regular_file */
	{
		char art_fifo[320];
		char art_sub[320];
		snprintf(art_fifo, sizeof(art_fifo), "%s/%s/w49b_fifo", tmp_brain, bad_cid);
		snprintf(art_sub, sizeof(art_sub), "%s/%s/w49b_sub", tmp_brain, bad_cid);
		if (mkfifo(art_fifo, 0600) != 0) {
			fprintf(stderr, "mkfifo(%s) failed: %s\n", art_fifo, strerror(errno));
			assert(0);
		}
		snprintf(art_q, sizeof(art_q), "/api/file?id=%s&path=%s", bad_cid, art_fifo);
		assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 403);
		assert(strstr(resp, "not_regular_file") != NULL);
		assert(unlink(art_fifo) == 0);

		if (mkdir(art_sub, 0700) != 0) {
			fprintf(stderr, "mkdir(%s) failed: %s\n", art_sub, strerror(errno));
			assert(0);
		}
		snprintf(art_q, sizeof(art_q), "/api/file?id=%s&path=%s", bad_cid, art_sub);
		assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 403);
		assert(strstr(resp, "not_regular_file") != NULL);
		assert(rmdir(art_sub) == 0);
	}

	/* Ordinary file branch: existing repo directory always returns 403 not_regular_file even on read-only mounts */
	assert(http_get_local(port2, "/api/file?path=src", resp, sizeof(resp)) == 403);
	assert(strstr(resp, "not_regular_file") != NULL);

	/* Ordinary file branch FIFO + temp dir when workspace is writable; skip cleanly in read-only bwrap CI */
	char ord_cwd[256] = "";
	if (!getcwd(ord_cwd, sizeof(ord_cwd))) {
		snprintf(ord_cwd, sizeof(ord_cwd), "/home/dev/src/cantseegravity");
	}
	char ord_root[320];
	snprintf(ord_root, sizeof(ord_root), "%s/.csg_w49b_XXXXXX", ord_cwd);
	if (!mkdtemp(ord_root)) {
		if (errno == EROFS || errno == EACCES || errno == ENOENT) {
			fprintf(stderr, "SKIP ordinary-file FIFO/dir test (read-only /home/dev/: %s)\n", strerror(errno));
		} else {
			fprintf(stderr, "mkdtemp(%s) failed: %s\n", ord_root, strerror(errno));
			assert(0);
		}
	} else {
		char ord_fifo[360];
		char ord_dir[360];
		snprintf(ord_fifo, sizeof(ord_fifo), "%s/fifo", ord_root);
		snprintf(ord_dir, sizeof(ord_dir), "%s/subdir", ord_root);
		if (mkfifo(ord_fifo, 0600) != 0) {
			fprintf(stderr, "mkfifo(%s) failed: %s\n", ord_fifo, strerror(errno));
			rmdir(ord_root);
			assert(0);
		}
		snprintf(art_q, sizeof(art_q), "/api/file?path=%s", ord_fifo);
		assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 403);
		assert(strstr(resp, "not_regular_file") != NULL);
		if (unlink(ord_fifo) != 0) {
			fprintf(stderr, "unlink(%s) failed: %s\n", ord_fifo, strerror(errno));
			assert(0);
		}

		if (mkdir(ord_dir, 0700) != 0) {
			fprintf(stderr, "mkdir(%s) failed: %s\n", ord_dir, strerror(errno));
			rmdir(ord_root);
			assert(0);
		}
		snprintf(art_q, sizeof(art_q), "/api/file?path=%s", ord_dir);
		assert(http_get_local(port2, art_q, resp, sizeof(resp)) == 403);
		assert(strstr(resp, "not_regular_file") != NULL);
		if (rmdir(ord_dir) != 0) {
			fprintf(stderr, "rmdir(%s) failed: %s\n", ord_dir, strerror(errno));
			assert(0);
		}
		if (rmdir(ord_root) != 0) {
			fprintf(stderr, "rmdir(%s) failed: %s\n", ord_root, strerror(errno));
			assert(0);
		}
	}

	/* Wave 47 regression: two caller messages differing only after byte 255 BOTH survive dedupe */
	char long_body[1600];
	char prefix260[261];
	memset(prefix260, 'A', 260u);
	prefix260[260] = '\0';
	snprintf(long_body, sizeof(long_body),
	         "{\"id\":\"wave40-test-conv\",\"turn_index\":3,\"included_messages\":["
	         "{\"step_index\":77,\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"%s_ONE\"},"
	         "{\"step_index\":77,\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"%s_TWO\"}"
	         "]}",
	         prefix260, prefix260);
	assert(http_req_local(port2, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      long_body, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"preserved_count\":2") != NULL);

	kill(child2, SIGTERM);
	int st2 = 0;
	waitpid(child2, &st2, 0);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/note.md", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/other.md", tmp_brain, other_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s", tmp_brain, other_cid); rmdir(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/logs/transcript.jsonl", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/logs", tmp_brain, bad_cid); rmdir(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/swarm.json", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/plan.json", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/members.json", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm/board.jsonl", tmp_brain, bad_cid); unlink(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated/swarm", tmp_brain, bad_cid); rmdir(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s/.system_generated", tmp_brain, bad_cid); rmdir(pbuf);
	snprintf(pbuf, sizeof(pbuf), "%s/%s", tmp_brain, bad_cid); rmdir(pbuf);
	rmdir(tmp_brain);

	assert(http_req_local(port, "POST", "/api/conversations/feedback", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"turn_index\":2,\"rating\":\"up\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(http_req_local(port, "POST", "/api/conversations/feedback", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"turn_index\":2,\"rating\":\"sideways\"}", resp, sizeof(resp)) == 400);

	/* 12b. Wave 45b/46 strict JSON object validator grammar & boundary checks */
	const char *j_ok = "{\"a\":1,\"b\":[true,false,null,\"hi\\u0041\\n\"],\"c\":{},\"d\":[]}";
	assert(is_valid_json_object(j_ok, strlen(j_ok)) == true);
	assert(is_valid_json_object("{}", 2u) == true);
	assert(is_valid_json_object("{foo}", 5u) == false);
	assert(is_valid_json_object("{\"a\":}", 6u) == false);
	assert(is_valid_json_object("{\"a\":1,}", 8u) == false);
	assert(is_valid_json_object("{\"a\":1,,}", 9u) == false);
	assert(is_valid_json_object("{\"a\":[1,]}", 10u) == false);
	assert(is_valid_json_object("{\"a\":01}", 8u) == false);
	assert(is_valid_json_object("{\"a\":1.}", 8u) == false);
	assert(is_valid_json_object("{\"a\":1e+}", 9u) == false);
	assert(is_valid_json_object("{\"a\":\"\\x41\"}", 12u) == false);
	assert(is_valid_json_object("{\"a\":\"\\u123g\"}", 14u) == false);
	assert(is_valid_json_object("{\"a\":1} trailing", 16u) == false);

	/* Depth > 64 rejection */
	char deep_json[256];
	size_t dp = 0u;
	deep_json[dp++] = '{';
	deep_json[dp++] = '"';
	deep_json[dp++] = 'a';
	deep_json[dp++] = '"';
	deep_json[dp++] = ':';
	for (int d = 0; d < 66; d++) deep_json[dp++] = '[';
	for (int d = 0; d < 66; d++) deep_json[dp++] = ']';
	deep_json[dp++] = '}';
	deep_json[dp] = '\0';
	assert(is_valid_json_object(deep_json, dp) == false);

	/* Wave 49 regression: derive_step_focus_from_line strips escaped/trailing quotes */
	{
		char fbuf[160];
		derive_step_focus_from_line(
			"{\"tool\":\"edit_file\",\"arguments\":\"{\\\"Path\\\":\\\"/a/b/foo.ts\\\",\\\"Target\\\":\\\"x\\\"}\"}",
			fbuf, sizeof(fbuf));
		assert(strcmp(fbuf, "Editing foo.ts") == 0);
		derive_step_focus_from_line(
			"{\"tool\":\"read_file\",\"args\":{\"Path\":\"\\\"/home/dev/src/cantseegravity/bar.c\\\"\"}}",
			fbuf, sizeof(fbuf));
		assert(strcmp(fbuf, "Reading bar.c") == 0);
		derive_step_focus_from_line(
			"{\"tool\":\"write_file\",\"args\":{\"Path\":\"/a/b/baz.md\\\"}\"}}",
			fbuf, sizeof(fbuf));
		assert(strcmp(fbuf, "Editing baz.md") == 0);
	}

	/* Distinct step_index messages with same title/text survive dedupe */
	assert(http_req_local(port, "POST", "/api/conversations/revert", NULL, post_hdrs,
	                      "{\"id\":\"wave40-test-conv\",\"turn_index\":3,\"included_messages\":["
	                      "{\"step_index\":10,\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"ping\"},"
	                      "{\"step_index\":11,\"kind\":\"agent_message\",\"title\":\"Message from web\",\"text\":\"ping\"}"
	                      "]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"preserved_count\":2") != NULL);
	assert(strstr(resp, "\"truncated\":false") != NULL);

	/* Wave 52 regression: POST /api/messages/cancel, GET /api/conversations/<id>, /api/messages/queue client id + index + send_all */
	assert(http_req_local(port, "POST", "/api/messages/cancel", NULL, post_hdrs,
	                      "{\"conversation_id\":\"wave52-conv\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"canceled\":true") != NULL);

	assert(http_req_local(port, "POST", "/api/messages/queue", NULL, post_hdrs,
	                      "{\"action\":\"enqueue\",\"id\":\"q-w52-1\",\"text\":\"first\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"id\":\"q-w52-1\"") != NULL);
	assert(http_req_local(port, "POST", "/api/messages/queue", NULL, post_hdrs,
	                      "{\"action\":\"enqueue\",\"id\":\"q-w52-2\",\"text\":\"second\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"id\":\"q-w52-2\"") != NULL);
	assert(http_req_local(port, "POST", "/api/messages/queue", NULL, post_hdrs,
	                      "{\"action\":\"reorder\",\"id\":\"q-w52-2\",\"index\":0}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"action\":\"reorder\"") != NULL);
	assert(http_req_local(port, "POST", "/api/messages/queue", NULL, post_hdrs,
	                      "{\"action\":\"send_all\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"sent_count\":2") != NULL);
	assert(strstr(resp, "\"count\":0") != NULL);

	assert(http_get_local(port, "/api/conversations/nonexistent-wave52-conv-xyz", resp, sizeof(resp)) == 404);

	/* Wave 56/57b regression: POST /api/conversations/fork validates source existence + persists */
	assert(http_req_local(port, "POST", "/api/conversations/fork", NULL, post_hdrs,
	                      "{\"id\":\"nonexistent-wave57b-src-xyz\",\"turn_index\":1}",
	                      resp, sizeof(resp)) == 404);
	assert(strstr(resp, "conversation_not_found") != NULL);

	/* Seed an active (non-deleted) source conversation, then fork it */
	assert(http_req_local(port, "POST", "/api/conversations/rename", NULL, post_hdrs,
	                      "{\"id\":\"wave57b-fork-src\",\"title\":\"Wave 57b Source\"}",
	                      resp, sizeof(resp)) == 200);
	assert(http_req_local(port, "POST", "/api/conversations/fork", NULL, post_hdrs,
	                      "{\"id\":\"wave57b-fork-src\",\"turn_index\":2,\"title\":\"Forked Wave 57b\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"forked_from\":\"wave57b-fork-src\"") != NULL);
	assert(strstr(resp, "\"id\":\"") != NULL);

	/* Wave 63b regression: unscoped /api/overview must NOT leak global subagents */
	assert(http_get_local(port, "/api/overview", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"subagents_total\":0") != NULL);
	assert(strstr(resp, "\"items\":[]") != NULL);

	/* Wave 65 regression: 11-provider backend + zero-leak credentials + 1:1 System Prompts API */
	assert(http_get_local(port, "/api/providers", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"count\":11") != NULL);
	assert(strstr(resp, "\"slug\":\"antigravity\"") != NULL);
	assert(strstr(resp, "\"slug\":\"anthropic\"") != NULL);
	assert(strstr(resp, "\"slug\":\"openai\"") != NULL);
	assert(strstr(resp, "\"slug\":\"openrouter\"") != NULL);
	assert(strstr(resp, "\"slug\":\"custom-openai\"") != NULL);

	assert(http_req_local(port, "PUT", "/api/providers/custom-openai", NULL, post_hdrs,
	                      "{\"enabled\":true,\"base_url\":\"https://estro.local:8443\","
	                      "\"auth_mode\":\"api_key\",\"default_model\":\"estro-v2\","
	                      "\"api_key\":\"sk-super-secret-wave65-never-echo\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"has_credentials\":true") != NULL);
	assert(strstr(resp, "sk-super-secret-wave65-never-echo") == NULL);

	assert(http_get_local(port, "/api/providers", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "https://estro.local:8443") != NULL);
	assert(strstr(resp, "sk-super-secret-wave65-never-echo") == NULL);

	/* Confirm providers.json on disk contains ZERO secret api_key */
	{
		FILE *pf = fopen(prov_test_path, "rb");
		assert(pf != NULL);
		char pbuf[16384];
		size_t pn = fread(pbuf, 1u, sizeof(pbuf) - 1u, pf);
		fclose(pf);
		pbuf[pn] = '\0';
		assert(strstr(pbuf, "https://estro.local:8443") != NULL);
		assert(strstr(pbuf, "sk-super-secret-wave65-never-echo") == NULL);
	}

	assert(http_req_local(port, "POST", "/api/providers/custom-openai/test", NULL, post_hdrs,
	                      "{}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"status\":200") != NULL);
	assert(strstr(resp, "https://estro.local:8443/v1/chat/completions") != NULL);
	assert(strstr(resp, "sk-super-secret-wave65-never-echo") == NULL);

	/* Clear credentials and reset single provider cleanly without leaking secrets */
	assert(http_req_local(port, "PUT", "/api/providers/custom-openai", NULL, post_hdrs,
	                      "{\"clear_credentials\":true}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"has_credentials\":false") != NULL);
	assert(strstr(resp, "sk-super-secret-wave65-never-echo") == NULL);

	assert(http_req_local(port, "POST", "/api/providers/custom-openai/reset", NULL, post_hdrs,
	                      "{}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"custom_base_url\":\"\"") != NULL);
	assert(strstr(resp, "\"default_model\":\"estro-default\"") != NULL);
	assert(strstr(resp, "\"enabled\":false") != NULL);

	assert(http_get_local(port, "/api/prompts", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"active_preset\":\"antigravity-gemini\"") != NULL);
	assert(strstr(resp, "\"default_section_mask\":1023") != NULL);
	assert(strstr(resp, "\"id\":\"identity\"") != NULL);
	assert(strstr(resp, "\"id\":\"user_rules\"") != NULL);
	assert(strstr(resp, "\"id\":\"openai-codex\"") != NULL);
	assert(strstr(resp, "\"effective_preview\":\"") != NULL);

	assert(http_req_local(port, "PUT", "/api/prompts", NULL, post_hdrs,
	                      "{\"sections\":[{\"id\": \"identity\", \"enabled\": true, \"content\": \"Custom Wave65 Identity\"},"
	                      "{\"id\": \"artifacts\", \"enabled\": false, \"content\": \"Custom Artifacts\"}],"
	                      "\"append_prompt\":\"Always verify.\","
	                      "\"per_provider_overrides\":{\"openai\":\"OpenAI Override\"}}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "Custom Wave65 Identity") != NULL);
	assert(strstr(resp, "Custom Artifacts") != NULL);
	assert(strstr(resp, "Always verify.") != NULL);
	assert(strstr(resp, "\"openai\":\"OpenAI Override\"") != NULL);

	/* Clearing per_provider_overrides with {} must remove prior entries */
	assert(http_req_local(port, "PUT", "/api/prompts", NULL, post_hdrs,
	                      "{\"per_provider_overrides\":{}}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "OpenAI Override") == NULL);

	/* Single-section reset accepts both section and section_id without wiping other sections */
	assert(http_req_local(port, "POST", "/api/prompts/reset", NULL, post_hdrs,
	                      "{\"section\":\"identity\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "Custom Wave65 Identity") == NULL);
	assert(strstr(resp, "You are Antigravity") != NULL);
	assert(strstr(resp, "Custom Artifacts") != NULL);

	assert(http_req_local(port, "POST", "/api/prompts/reset", NULL, post_hdrs,
	                      "{\"section_id\":\"artifacts\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "Custom Artifacts") == NULL);

	assert(http_req_local(port, "POST", "/api/prompts/reset", NULL, post_hdrs,
	                      "{\"scope\":\"all\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"append_prompt\":\"\"") != NULL);

	assert(http_req_local(port, "POST", "/api/messages/send", NULL, post_hdrs,
	                      "{\"conversation_id\":\"wave65-conv\",\"text\":\"hello\",\"provider\":\"openai\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"active_preset\":\"antigravity-gemini\"") != NULL);
	assert(strstr(resp, "\"provider\":\"openai\"") != NULL);
	assert(strstr(resp, "\"system_prompt_chars\":") != NULL);

	/* Wave 70b regression: active_conversation_id in /api/pinned + /api/remote/info and GET /api/personas */
	assert(http_get_local(port, "/api/pinned", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"active_conversation_id\":\"") != NULL);
	assert(http_get_local(port, "/api/remote/info", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"active_conversation_id\":\"") != NULL);
	assert(http_get_local(port, "/api/models", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"id\":\"orchestrator\"") != NULL);
	assert(strstr(resp, "\"id\":\"gemini-carbon\"") != NULL);
	assert(strstr(resp, "\"label\":\"Gemini Carbon\"") != NULL);
	assert(strstr(resp, "\"id\":\"gemini-neon-medium\"") != NULL);
	assert(strstr(resp, "\"id\":\"gemini-helium-medium\"") != NULL);
	assert(http_get_local(port, "/api/personas", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"personas\":[") != NULL);
	if (strstr(resp, "\"count\":0") == NULL) {
		const char *p_catgirl = strstr(resp, "\"id\":\"kali-catgirl\"");
		const char *p_neon = strstr(resp, "\"id\":\"kali-neon\"");
		const char *p_helium = strstr(resp, "\"id\":\"kali-helium\"");
		const char *p_epsilon = strstr(resp, "\"id\":\"kali-epsilon\"");
		assert(p_catgirl != NULL);
		assert(p_neon != NULL);
		assert(p_helium != NULL);
		assert(p_epsilon != NULL);
		assert(p_catgirl < p_neon);
		assert(p_neon < p_helium);
		assert(p_helium < p_epsilon);
		assert(strstr(p_neon, "\"default_base_model\":\"minimax:MiniMax-M4\"") != NULL);
		assert(strstr(p_neon, "\"default_thinking_level\":\"medium\"") != NULL);
		assert(strstr(p_helium, "\"default_base_model\":\"minimax:MiniMax-M3.1-Flash\"") != NULL);
		assert(strstr(p_helium, "\"default_thinking_level\":\"medium\"") != NULL);
		const char *p_base = strstr(resp, "\"id\":\"kali-base\"");
		if (p_base) {
			assert(p_helium < p_base);
			assert(p_base < p_epsilon);
		}
	}

	/* Wave 75 regression: /api/usage SWR fastpath returns 200 JSON immediately */
	assert(http_get_local(port, "/api/usage", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"source\":\"") != NULL);
	assert(strstr(resp, "\"stale\":") != NULL);
	assert(http_get_local(port, "/api/usage?force=1", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"source\":\"") != NULL);
	assert(strstr(resp, "\"stale\":") != NULL);

	/* Wave 153 regression: prewarmed /api/thread/snapshot fastpath for lil xan */
	assert(http_get_local(port, "/api/thread/snapshot?id=cc2d7e88-3b3b-467b-84ff-d5587c44944c&limit=120", snap_resp, sizeof(snap_resp)) == 200);
	assert(strstr(snap_resp, "\"ok\":true") != NULL);
	assert(strstr(snap_resp, "\"conversation_id\":\"cc2d7e88-3b3b-467b-84ff-d5587c44944c\"") != NULL);

	/* Wave 154: GET /api/js2wasm/snapshot gates + schema + patch_hex on dispatch/batch */
	assert(http_req_local(port, "GET", "/api/js2wasm/snapshot", "evil.example", NULL, NULL, resp, sizeof(resp)) == 403);
	assert(strstr(resp, "invalid_host") != NULL);
	assert(http_req_local(port, "GET", "/api/js2wasm/snapshot", NULL,
	                      "Sec-Fetch-Site: cross-site\r\n", NULL, resp, sizeof(resp)) == 403);
	assert(strstr(resp, "cross_site_rejected") != NULL);

	assert(http_get_local(port, "/api/js2wasm/snapshot", resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"enabled\":") != NULL);
		assert(strstr(jbody, "\"warm_count\":") != NULL);
		assert(strstr(jbody, "\"node_count\":") != NULL);
		assert(strstr(jbody, "\"patch_bytes\":") != NULL);
		assert(strstr(jbody, "\"ops_count\":") != NULL);
		assert(strstr(jbody, "\"eval_count\":") != NULL);
		assert(strstr(jbody, "\"active_bytes\":") != NULL);
		assert(strstr(jbody, "\"runner\":") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"\"") != NULL);
		assert(strstr(jbody, "\"nodes\":[]") != NULL);
	}

#ifdef CSG_HAVE_JS2WASM_CHAT_HOST
	assert(http_req_local(port, "POST", "/api/js2wasm/switch", NULL, post_hdrs,
	                      "{\"id\":\"wave154-snap-test\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);

	/* Batch with empty actions has patch_bytes=0 and patch_hex="" */
	assert(http_req_local(port, "POST", "/api/js2wasm/batch", NULL, post_hdrs,
	                      "{\"actions\":[]}", resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"patch_bytes\":0") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"\"") != NULL);
	}

	/* Event-only dispatch returns patch_hex key cleanly */
	assert(http_req_local(port, "POST", "/api/js2wasm/dispatch", NULL, post_hdrs,
	                      "{\"node_id\":0,\"event_mask\":1}", resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"patch_hex\":\"") != NULL);
	}

#ifdef CSG_HAVE_JS2WASM_RUNNER
	/* Mutate VDOM via dispatch script and verify non-empty patch_hex + snapshot nodes */
	assert(http_req_local(
	    port, "POST", "/api/js2wasm/dispatch", NULL, post_hdrs,
	    "{\"script\":\"const r=document.getElementById(\\\"root\\\");"
	    "const c=document.createElement(\\\"article\\\");"
	    "c.textContent=\\\"w154\\\";r.appendChild(c);\"}",
	    resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"\"") == NULL);
	}

	assert(http_get_local(port, "/api/js2wasm/snapshot", resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"enabled\":true") != NULL);
		assert(strstr(jbody, "\"runner\":true") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"\"") == NULL);
		assert(strstr(jbody, "\"tag\":\"article\"") != NULL);
	}

	/* Batch mutation returns non-empty patch_hex */
	assert(http_req_local(
	    port, "POST", "/api/js2wasm/batch", NULL, post_hdrs,
	    "{\"actions\":[{\"script\":\"const r=document.getElementById(\\\"root\\\");"
	    "const s=document.createElement(\\\"span\\\");"
	    "s.textContent=\\\"b154\\\";r.appendChild(s);\"}]}",
	    resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"") != NULL);
		assert(strstr(jbody, "\"patch_hex\":\"\"") == NULL);
	}
#endif

	assert(http_req_local(port, "POST", "/api/js2wasm/evict", NULL, post_hdrs,
	                      "{}", resp, sizeof(resp)) == 200);
#endif

	/* SSH host switcher: real host discovery + select + /api/remote/info reflection */
	assert(http_req_local(port, "GET", "/api/ssh/hosts", NULL, NULL, NULL, resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"currentHost\":\"devbox\"") != NULL);
		assert(strstr(jbody, "\"details\":[") != NULL);
		assert(strstr(jbody, "\"source\":\"local\"") != NULL);

		/* Pick the first real non-devbox host from /api/ssh/hosts if present and verify
		 * POST /api/ssh/select updates both /api/ssh/hosts and fast-path /api/remote/info. */
		char alt_host[64] = "";
		const char *hp = strstr(jbody, "\"hosts\":[");
		if (hp) {
			hp += strlen("\"hosts\":[");
			while (*hp && *hp != ']') {
				const char *q1 = strchr(hp, '"');
				if (!q1) break;
				const char *q2 = strchr(q1 + 1, '"');
				if (!q2) break;
				size_t hlen = (size_t)(q2 - (q1 + 1));
				if (hlen > 0 && hlen < sizeof(alt_host) &&
				    !(hlen == 6 && memcmp(q1 + 1, "devbox", 6) == 0)) {
					memcpy(alt_host, q1 + 1, hlen);
					alt_host[hlen] = '\0';
					break;
				}
				hp = q2 + 1;
			}
		}
		if (alt_host[0] != '\0') {
			char sel_body[128], expect_auth[128], expect_cur[128];
			snprintf(sel_body, sizeof(sel_body), "{\"host\":\"%s\"}", alt_host);
			snprintf(expect_auth, sizeof(expect_auth), "\"authority\":\"ssh-remote+%s\"", alt_host);
			snprintf(expect_cur, sizeof(expect_cur), "\"currentHost\":\"%s\"", alt_host);
			assert(http_req_local(port, "POST", "/api/ssh/select", NULL, post_hdrs,
			                      sel_body, resp, sizeof(resp)) == 200);
			assert(strstr(resp, expect_cur) != NULL);
			assert(http_req_local(port, "GET", "/api/remote/info", NULL, NULL, NULL,
			                      resp, sizeof(resp)) == 200);
			assert(strstr(resp, expect_auth) != NULL);
		}
	}
	assert(http_req_local(port, "POST", "/api/ssh/select", NULL, post_hdrs,
	                      "{\"host\":\"nonexistent-host-xyz-999\"}", resp, sizeof(resp)) == 404);
	assert(http_req_local(port, "POST", "/api/ssh/select", NULL, post_hdrs,
	                      "{\"host\":\"devbox\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"currentHost\":\"devbox\"") != NULL);
	assert(http_req_local(port, "GET", "/api/remote/info", NULL, NULL, NULL, resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"authority\":\"ssh-remote+devbox\"") != NULL);

	/* Firejail execution layer: jails list, select (4 modes + injection), command (host/remote + injection), save */
	assert(http_req_local(port, "GET", "/api/firejail/jails", "evil.example", NULL, NULL, resp, sizeof(resp)) == 403);
	assert(http_req_local(port, "GET", "/api/firejail/jails", NULL,
	                      "Sec-Fetch-Site: cross-site\r\n", NULL, resp, sizeof(resp)) == 403);
	assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"configPath\":\"") != NULL);
		assert(strstr(jbody, "\"firejailAvailable\":") != NULL);
		assert(strstr(jbody, "\"activeMode\":\"host\"") != NULL);
		assert(strstr(jbody, "\"activeJail\":\"") != NULL);
		assert(strstr(jbody, "\"activeRemoteHost\":\"") != NULL);
		assert(strstr(jbody, "\"jails\":[") != NULL);
	}

	/* POST /api/firejail/save persists a valid jail and GET /api/firejail/jails returns it */
	assert(http_req_local(port, "POST", "/api/firejail/save", NULL, post_hdrs,
	                      "{\"name\":\"testbox\",\"privateDir\":\"/tmp/csg-fj-testbox\","
	                      "\"netNone\":true,\"noroot\":true,\"capsDropAll\":true,\"seccomp\":true}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"count\":1") != NULL);
	assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"name\":\"testbox\"") != NULL);
	assert(strstr(resp, "\"privateDir\":\"/tmp/csg-fj-testbox\"") != NULL);
	/* Upsert existing jail keeps count at 1 */
	assert(http_req_local(port, "POST", "/api/firejail/save", NULL, post_hdrs,
	                      "{\"name\":\"testbox\",\"privateDir\":\"/tmp/csg-fj-testbox-v2\","
	                      "\"netNone\":false,\"noroot\":true}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"updated\":true") != NULL);
	assert(strstr(resp, "\"count\":1") != NULL);
	/* Save rejects invalid/injection input */
	assert(http_req_local(port, "POST", "/api/firejail/save", NULL, post_hdrs,
	                      "{\"name\":\"bad;id\",\"privateDir\":\"/tmp/x\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/save", NULL, post_hdrs,
	                      "{\"name\":\"okname\",\"privateDir\":\"../../etc\"}",
	                      resp, sizeof(resp)) == 400);

	/* POST /api/firejail/select covers all 4 modes */
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"host\"}", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"mode\":\"host\"") != NULL);
	assert(strstr(resp, "\"authority\":\"local\"") != NULL);
	assert(strstr(resp, "\"label\":\"This Computer\"") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"dev.example.com\",\"remoteUser\":\"dev\",\"remotePort\":2222}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"mode\":\"remote\"") != NULL);
	assert(strstr(resp, "\"authority\":\"ssh-remote+dev.example.com\"") != NULL);
	assert(strstr(resp, "\"label\":\"SSH: dev.example.com\"") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"firejail-host\",\"jail\":\"testbox\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"mode\":\"firejail-host\"") != NULL);
	assert(strstr(resp, "\"authority\":\"firejail+testbox\"") != NULL);
	assert(strstr(resp, "\"label\":\"JAIL: testbox\"") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"firejail-remote\",\"jail\":\"rbox\",\"remoteHost\":\"box.example.com\",\"remoteUser\":\"dev\",\"remotePort\":22}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"mode\":\"firejail-remote\"") != NULL);
	assert(strstr(resp, "\"authority\":\"firejail-remote+box.example.com/rbox\"") != NULL);
	assert(strstr(resp, "\"label\":\"JAIL: rbox (box.example.com)\"") != NULL);

	/* Verify GET /api/firejail/jails reflects active selection */
	assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"activeMode\":\"firejail-remote\"") != NULL);
	assert(strstr(resp, "\"activeJail\":\"rbox\"") != NULL);
	assert(strstr(resp, "\"activeRemoteHost\":\"box.example.com\"") != NULL);

	/* POST /api/firejail/select rejects invalid mode and injection attempts with 400 */
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"bogus\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"firejail-host\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"firejail-host\",\"jail\":\"evil;id\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"firejail-host\",\"jail\":\"../escape\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"evil;id\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"-oProxyCommand=x\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"ok.example\",\"remoteUser\":\"dev;id\"}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"ok.example\",\"remotePort\":99999}", resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
	                      "{\"mode\":\"remote\",\"remoteHost\":\"ok.example\",\"remotePort\":-1}", resp, sizeof(resp)) == 400);

	/* POST /api/firejail/command: host run, remote run, join, shutdown + 400 injection rejection */
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1\","
	                      "\"netNone\":true,\"noroot\":true,\"capsDropAll\":true,\"seccomp\":true,"
	                      "\"targetMode\":\"host\",\"cmd\":[\"echo\",\"hi there\"]}",
	                      resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"ok\":true") != NULL);
		assert(strstr(jbody, "\"action\":\"run\"") != NULL);
		assert(strstr(jbody, "\"mode\":\"host\"") != NULL);
		assert(strstr(jbody, "\"--name=sandbox1\"") != NULL);
		assert(strstr(jbody, "\"--private=/tmp/sb1\"") != NULL);
		assert(strstr(jbody, "\"--net=none\"") != NULL);
		assert(strstr(jbody, "\"--caps.drop=all\"") != NULL);
		assert(strstr(jbody, "\"--seccomp\"") != NULL);
		assert(strstr(jbody, "'hi there'") != NULL);
	}

	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"rbox\",\"privateDir\":\"/home/dev/rbox\","
	                      "\"targetMode\":\"remote\",\"remoteHost\":\"box.example.com\","
	                      "\"remoteUser\":\"dev\",\"remotePort\":2222,\"cmd\":[\"ls\",\"-la\"]}",
	                      resp, sizeof(resp)) == 200);
	{
		const char *jbody = strstr(resp, "\r\n\r\n");
		assert(jbody != NULL);
		jbody += 4;
		assert(csg_json_is_complete_container(jbody, strlen(jbody)));
		assert(strstr(jbody, "\"mode\":\"remote\"") != NULL);
		assert(strstr(jbody, "\"ssh\"") != NULL);
		assert(strstr(jbody, "\"-p\",\"2222\"") != NULL);
		assert(strstr(jbody, "\"dev@box.example.com\"") != NULL);
		assert(strstr(jbody, "\"--name=rbox\"") != NULL);
		assert(strstr(jbody, "\"--private=/home/dev/rbox\"") != NULL);
	}

	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"join\",\"jail\":\"testbox\",\"cmd\":[\"bash\"]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"--join=testbox\"") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"shutdown\",\"jail\":\"testbox\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"--shutdown=testbox\"") != NULL);

	/* Cross-platform firejail: macOS sandbox-exec + Windows spec + sandbox-plan */
	assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"nativeSandboxAvailable\":true") != NULL);
	assert(strstr(resp, "\"backends\":[\"linux\",\"macos\",\"windows\",\"wasm\"]") != NULL);
	assert(strstr(resp, "\"platform\":") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"macbox\",\"privateDir\":\"/tmp/macbox\","
	                      "\"netNone\":true,\"targetPlatform\":\"macos\",\"cmd\":[\"echo\",\"ok\"]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"platform\":\"macos\"") != NULL);
	assert(strstr(resp, "\"sandbox-exec\"") != NULL);
	assert(strstr(resp, "(version 1)") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"winbox\",\"privateDir\":\"/tmp/winbox\","
	                      "\"netNone\":true,\"targetPlatform\":\"windows\",\"cmd\":[\"echo\",\"ok\"]}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"platform\":\"windows\"") != NULL);
	assert(strstr(resp, "\"jobName\":\"winbox\"") != NULL);
	assert(strstr(resp, "\"redirectCount\":") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/sandbox-plan", NULL, post_hdrs,
	                      "{\"jail\":\"planbox\",\"privateDir\":\"/tmp/planbox\",\"netNone\":true,"
	                      "\"seccomp\":true,\"capsDropAll\":true,\"checkPath\":\"/etc/shadow\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"ok\":true") != NULL);
	assert(strstr(resp, "\"linux\":{") != NULL);
	assert(strstr(resp, "\"macos\":{") != NULL);
	assert(strstr(resp, "\"windows\":{") != NULL);
	assert(strstr(resp, "\"allow\":false") != NULL);

	assert(http_req_local(port, "POST", "/api/firejail/sandbox-plan", NULL, post_hdrs,
	                      "{\"jail\":\"planbox\",\"privateDir\":\"/tmp/planbox\",\"netNone\":true,"
	                      "\"checkPath\":\"/tmp/planbox/file.c\"}",
	                      resp, sizeof(resp)) == 200);
	assert(strstr(resp, "\"allow\":true") != NULL);

	/* Live POST /api/firejail/exec kernel Landlock enforcement check */
	{
		char allow_dir[128], deny_dir[128], allow_file[160], deny_file[160], req_body[512];
		snprintf(allow_dir, sizeof(allow_dir), "/tmp/csg_ll_allow_%ld", (long)getpid());
		snprintf(deny_dir, sizeof(deny_dir), "/tmp/csg_ll_deny_%ld", (long)getpid());
		snprintf(allow_file, sizeof(allow_file), "%s/ok.txt", allow_dir);
		snprintf(deny_file, sizeof(deny_file), "%s/secret.txt", deny_dir);
		(void)mkdir(allow_dir, 0700);
		(void)mkdir(deny_dir, 0700);
		FILE *fa = fopen(allow_file, "w");
		if (fa) { fputs("sandbox-ok", fa); fclose(fa); }
		FILE *fd = fopen(deny_file, "w");
		if (fd) { fputs("top-secret", fd); fclose(fd); }

		snprintf(req_body, sizeof(req_body),
		         "{\"jail\":\"execbox\",\"privateDir\":\"%s\",\"nonewprivs\":true,\"seccomp\":true,"
		         "\"cmd\":[\"/bin/cat\",\"%s\"]}",
		         allow_dir, allow_file);
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      req_body, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"ok\":true") != NULL);
		assert(strstr(resp, "\"exitCode\":0") != NULL);
		assert(strstr(resp, "sandbox-ok") != NULL);

		snprintf(req_body, sizeof(req_body),
		         "{\"jail\":\"execbox\",\"privateDir\":\"%s\",\"nonewprivs\":true,\"seccomp\":true,"
		         "\"cmd\":[\"/bin/cat\",\"%s\"]}",
		         allow_dir, deny_file);
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      req_body, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"ok\":true") != NULL);
		assert(strstr(resp, "top-secret") == NULL);

		(void)unlink(allow_file);
		(void)unlink(deny_file);
		(void)rmdir(allow_dir);
		(void)rmdir(deny_dir);
	}

	/* Decoupled ~/jails/ lifecycle: create with projectPath symlink, list, select, exec (root & inProject), delete no-follow */
	{
		char jroot[128], proj_dir[128], proj_file[160], jdir[192], req_body[512];
		snprintf(jroot, sizeof(jroot), "/tmp/csg_jroot_%ld", (long)getpid());
		snprintf(proj_dir, sizeof(proj_dir), "/tmp/csg_jproj_%ld", (long)getpid());
		snprintf(proj_file, sizeof(proj_file), "%s/keep.txt", proj_dir);
		snprintf(jdir, sizeof(jdir), "%s/projjail", jroot);
		(void)mkdir(proj_dir, 0755);
		FILE *fp = fopen(proj_file, "w");
		if (fp) { fputs("keep-me", fp); fclose(fp); }

		snprintf(req_body, sizeof(req_body),
		         "{\"name\":\"projjail\",\"projectPath\":\"%s\",\"netNone\":true}", proj_dir);
		assert(http_req_local(port, "POST", "/api/firejail/create", NULL, post_hdrs,
		                      req_body, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"ok\":true") != NULL);
		assert(strstr(resp, jdir) != NULL);

		assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"jailsRoot\":") != NULL);
		assert(strstr(resp, "\"workspaceProjects\":[") != NULL);
		assert(strstr(resp, "\"name\":\"projjail\"") != NULL);
		assert(strstr(resp, proj_dir) != NULL);

		assert(http_req_local(port, "POST", "/api/firejail/select", NULL, post_hdrs,
		                      "{\"jail\":\"projjail\"}", resp, sizeof(resp)) == 200);
		assert(http_req_local(port, "POST", "/api/ssh/select", NULL, post_hdrs,
		                      "{\"host\":\"devbox\"}", resp, sizeof(resp)) == 200);
		assert(http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"activeJail\":\"projjail\"") != NULL);
		assert(strstr(resp, "\"activeRemoteHost\":\"devbox\"") != NULL);

		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"cmd\":[\"pwd\"]}", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"exitCode\":0") != NULL);
		assert(strstr(resp, jdir) != NULL);

		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"inProject\":true,\"cmd\":[\"/bin/cat\",\"keep.txt\"]}", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"exitCode\":0") != NULL);
		assert(strstr(resp, "keep-me") != NULL);

		/* Verify /dev/null RW works while /etc/shadow and /tmp (privateTmp=true) stay denied */
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"inProject\":true,\"cmd\":[\"/bin/sh\",\"-c\",\"echo ok > /dev/null && cat /dev/null\"]}",
		                      resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"exitCode\":0") != NULL);
		{
			char deny_tmp[160], deny_body[320];
			struct stat st_deny;
			snprintf(deny_tmp, sizeof(deny_tmp), "/tmp/csg_orch_ll_deny_%ld", (long)getpid());
			(void)unlink(deny_tmp);
			snprintf(deny_body, sizeof(deny_body),
			         "{\"inProject\":true,\"cmd\":[\"touch\",\"%s\"]}", deny_tmp);
			assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
			                      deny_body, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"exitCode\":0") == NULL);
			assert(stat(deny_tmp, &st_deny) != 0);
			(void)unlink(deny_tmp);
		}
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"inProject\":true,\"cmd\":[\"/bin/cat\",\"/etc/shadow\"]}",
		                      resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"exitCode\":0") == NULL);

		assert(http_req_local(port, "POST", "/api/firejail/delete", NULL, post_hdrs,
		                      "{\"name\":\"projjail\",\"removeDir\":true}", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"removedDir\":true") != NULL);
		struct stat st_check;
		assert(stat(jdir, &st_check) != 0);
		assert(stat(proj_file, &st_check) == 0);

		(void)unlink(proj_file);
		(void)rmdir(proj_dir);
		(void)rmdir(jroot);
	}

	/* RESTful DELETE /api/firejail/jails/<name> removes config + dir and rejects traversal/dotfiles */
	{
		char jroot[128], proj_dir[128], proj_file[160], jdir[192], req_body[512];
		snprintf(jroot, sizeof(jroot), "/tmp/csg_jroot_%ld", (long)getpid());
		snprintf(proj_dir, sizeof(proj_dir), "/tmp/csg_jproj_del_%ld", (long)getpid());
		snprintf(proj_file, sizeof(proj_file), "%s/keep.txt", proj_dir);
		snprintf(jdir, sizeof(jdir), "%s/restjail", jroot);
		(void)mkdir(proj_dir, 0755);
		FILE *pf = fopen(proj_file, "wb");
		assert(pf != NULL);
		fputs("keep-rest", pf);
		fclose(pf);

		snprintf(req_body, sizeof(req_body),
		         "{\"name\":\"restjail\",\"projectPath\":\"%s\",\"netNone\":true}", proj_dir);
		assert(http_req_local(port, "POST", "/api/firejail/create", NULL, post_hdrs,
		                      req_body, resp, sizeof(resp)) == 200);
		struct stat st_check;
		assert(stat(jdir, &st_check) == 0);

		/* Reject traversal, dotfile, empty name, and nested path with 400 */
		assert(http_req_local(port, "DELETE", "/api/firejail/jails/../escape", NULL, post_hdrs,
		                      NULL, resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "DELETE", "/api/firejail/jails/.hidden", NULL, post_hdrs,
		                      NULL, resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "DELETE", "/api/firejail/jails/", NULL, post_hdrs,
		                      NULL, resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "DELETE", "/api/firejail/jails/a/b", NULL, post_hdrs,
		                      NULL, resp, sizeof(resp)) == 400);

		assert(http_req_local(port, "DELETE", "/api/firejail/jails/restjail", NULL, post_hdrs,
		                      NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"ok\":true") != NULL);
		assert(strstr(resp, "\"removedConfig\":true") != NULL);
		assert(strstr(resp, "\"removedDir\":true") != NULL);
		assert(stat(jdir, &st_check) != 0);
		assert(stat(proj_file, &st_check) == 0);

		(void)unlink(proj_file);
		(void)rmdir(proj_dir);
		(void)rmdir(jroot);
	}

	/* Command 400 injection rejection */
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"exec\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"bad;id\",\"privateDir\":\"/tmp/sb1\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1;id\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1\","
	                      "\"targetMode\":\"remote\",\"remoteHost\":\"bad;id\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1\","
	                      "\"targetMode\":\"remote\",\"remoteHost\":\"ok.example\",\"remoteUser\":\"bad;id\"}",
	                      resp, sizeof(resp)) == 400);
	assert(http_req_local(port, "POST", "/api/firejail/command", NULL, post_hdrs,
	                      "{\"action\":\"run\",\"jail\":\"sandbox1\",\"privateDir\":\"/tmp/sb1\","
	                      "\"targetMode\":\"remote\",\"remoteHost\":\"ok.example\",\"remotePort\":70000}",
	                      resp, sizeof(resp)) == 400);

	/* POST /api/firejail/stop rejects injection with 400 */
	assert(http_req_local(port, "POST", "/api/firejail/stop", NULL, post_hdrs,
	                      "{\"jail\":\"bad;id\"}", resp, sizeof(resp)) == 400);

	/* ConnectRPC 5-byte binary envelope (\x00\x00\x00\x00\x02{}) must NOT hit null_byte_rejected */
	{
		static const char rpc_env[7] = { '\x00', '\x00', '\x00', '\x00', '\x02', '{', '}' };
		const char *rpc_hdrs =
			"Origin: http://127.0.0.1:3000\r\n"
			"Content-Type: application/connect+json\r\n";
		size_t rlen = 0u;
		int rcode = http_req_local_bin(
			port, "POST",
			"/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
			NULL, rpc_hdrs, rpc_env, sizeof(rpc_env), resp, sizeof(resp), &rlen
		);
		assert(rcode == 200);
		assert(strstr(resp, "null_byte_rejected") == NULL);
		assert(strstr(resp, "Content-Type: application/connect+json") != NULL ||
		       strstr(resp, "content-type: application/connect+json") != NULL);
		/* Non-ConnectRPC text route with NUL byte in body must still return 400 null_byte_rejected */
		static const char bad_json[4] = { '{', '\x00', '}', '\n' };
		int bcode = http_req_local_bin(
			port, "POST", "/api/firejail/stop",
			NULL, post_hdrs, bad_json, sizeof(bad_json), resp, sizeof(resp), &rlen
		);
		assert(bcode == 400);
		assert(strstr(resp, "null_byte_rejected") != NULL);
	}

	/* CSRF rewriting regression tests (WS JSON frames + HTTP ConnectRPC proxy headers) */
	{
		char *rw = NULL;
		size_t rw_len = 0u;
		const char *ws_in =
			"{\"streamId\":7,\"type\":\"start\",\"headers\":{\"Content-Type\":[\"application/json\"],"
			"\"x-codeium-csrf-token\":[\"stale-daemon-tok\"]}}";
		assert(csg_rewrite_ws_json_csrf(ws_in, strlen(ws_in), "real-ls-uuid-0001", &rw, &rw_len));
		assert(rw != NULL);
		assert(strstr(rw, "\"real-ls-uuid-0001\"") != NULL);
		assert(strstr(rw, "stale-daemon-tok") == NULL);
		assert(rw_len == strlen(rw));
		free(rw);

		const char *ws_same = "{\"headers\":{\"x-codeium-csrf-token\":[\"real-ls-uuid-0001\"]}}";
		assert(!csg_rewrite_ws_json_csrf(ws_same, strlen(ws_same), "real-ls-uuid-0001", &rw, &rw_len));

		const char *ws_none = "{\"streamId\":1,\"type\":\"cancel\"}";
		assert(!csg_rewrite_ws_json_csrf(ws_none, strlen(ws_none), "real-ls-uuid-0001", &rw, &rw_len));

		const char *ws_alt = "{\"headers\":{\"x-antigravity-csrf-token\":\"old-tok\"}}";
		assert(csg_rewrite_ws_json_csrf(ws_alt, strlen(ws_alt), "new-tok-xyz", &rw, &rw_len));
		assert(rw != NULL && strstr(rw, "\"new-tok-xyz\"") != NULL);
		free(rw);

		/* Masked RFC 6455 text frame crossing 125 -> 126 byte boundary */
		int cpair[2];
		int upair[2];
		assert(socketpair(AF_UNIX, SOCK_STREAM, 0, cpair) == 0);
		assert(socketpair(AF_UNIX, SOCK_STREAM, 0, upair) == 0);
		char big_json[256];
		int bl = snprintf(
			big_json, sizeof(big_json),
			"{\"streamId\":9,\"pad\":\"12345678901234567890123456789012345678901234567890\","
			"\"headers\":{\"x-codeium-csrf-token\":[\"short\"]}}"
		);
		assert(bl > 0 && bl < 126);
		uint8_t mask[4] = { 0x37u, 0xFAu, 0x21u, 0x3Du };
		uint8_t fhdr[6] = { 0x81u, (uint8_t)(0x80u | (uint8_t)bl), mask[0], mask[1], mask[2], mask[3] };
		uint8_t masked_in[256];
		for (int i = 0; i < bl; i++) masked_in[i] = (uint8_t)big_json[i] ^ mask[i & 3];
		assert(send_all(cpair[0], fhdr, sizeof(fhdr)));
		assert(send_all(cpair[0], masked_in, (size_t)bl));
		assert(ag_ws_relay_client_frame(cpair[1], upair[0], "00000000-1111-2222-3333-444444444444"));
		uint8_t out_hdr[8];
		assert(recv_exact_all(upair[1], out_hdr, 2u));
		assert(out_hdr[0] == 0x81u);
		assert((out_hdr[1] & 0x80u) != 0u);
		uint64_t out_plen = (uint64_t)(out_hdr[1] & 0x7Fu);
		if (out_plen == 126u) {
			uint8_t ext[2];
			assert(recv_exact_all(upair[1], ext, 2u));
			out_plen = ((uint64_t)ext[0] << 8) | (uint64_t)ext[1];
		}
		assert(out_plen > 125u && out_plen < 256u);
		uint8_t out_mask[4];
		assert(recv_exact_all(upair[1], out_mask, 4u));
		uint8_t out_pay[256];
		assert(recv_exact_all(upair[1], out_pay, (size_t)out_plen));
		for (size_t i = 0u; i < (size_t)out_plen; i++) out_pay[i] ^= out_mask[i & 3u];
		out_pay[out_plen] = '\0';
		assert(strstr((const char *)out_pay, "00000000-1111-2222-3333-444444444444") != NULL);
		assert(strstr((const char *)out_pay, "\"short\"") == NULL);

		/* Control ping frame (0x9) and fragmented frame (FIN=0) pass through unchanged */
		uint8_t ping_hdr[6] = { 0x89u, 0x82u, 0x11u, 0x22u, 0x33u, 0x44u };
		uint8_t ping_pay[2] = { (uint8_t)('h' ^ 0x11u), (uint8_t)('i' ^ 0x22u) };
		assert(send_all(cpair[0], ping_hdr, sizeof(ping_hdr)));
		assert(send_all(cpair[0], ping_pay, sizeof(ping_pay)));
		assert(ag_ws_relay_client_frame(cpair[1], upair[0], "00000000-1111-2222-3333-444444444444"));
		uint8_t ctl_out[8];
		assert(recv_exact_all(upair[1], ctl_out, 8u));
		assert(ctl_out[0] == 0x89u && ctl_out[1] == 0x82u);
		assert((ctl_out[6] ^ ctl_out[2]) == 'h' && (ctl_out[7] ^ ctl_out[3]) == 'i');

		/* Invalid 64-bit payload length with MSB set is rejected */
		uint8_t bad_len[10] = { 0x81u, 0xFFu, 0x80u, 0, 0, 0, 0, 0, 0, 1 };
		assert(send_all(cpair[0], bad_len, sizeof(bad_len)));
		assert(!ag_ws_relay_client_frame(cpair[1], upair[0], "00000000-1111-2222-3333-444444444444"));

		close(cpair[0]);
		close(cpair[1]);
		close(upair[0]);
		close(upair[1]);

		/* Full-duplex splice: a partial client frame must not block upstream->client pong delivery,
		 * and client SHUT_WR must let upstream drain its final frame. */
		assert(socketpair(AF_UNIX, SOCK_STREAM, 0, cpair) == 0);
		assert(socketpair(AF_UNIX, SOCK_STREAM, 0, upair) == 0);
		ag_ws_pair_t *sp = (ag_ws_pair_t *)malloc(sizeof(ag_ws_pair_t));
		assert(sp != NULL);
		sp->cfd = cpair[1];
		sp->ufd = upair[0];
		sp->rewrite_ws_csrf = true;
		snprintf(sp->upstream_csrf, sizeof(sp->upstream_csrf), "real-ls-uuid-9999");
		pthread_t sp_tid;
		assert(pthread_create(&sp_tid, NULL, ag_ws_splice_thread, sp) == 0);

		const char *ping_json = "{\"streamId\":\"p1\",\"type\":\"ping\"}";
		size_t pj_len = strlen(ping_json);
		uint8_t pj_mask[4] = { 0x12u, 0x34u, 0x56u, 0x78u };
		uint8_t pj_hdr[2] = { 0x81u, (uint8_t)(0x80u | pj_len) };
		/* Send only the first 2 bytes of the client frame so c2u blocks mid-frame. */
		assert(send_all(cpair[0], pj_hdr, 2u));

		const uint8_t pong_frame[] = { 0x81u, 0x06u, 'p', 'o', 'n', 'g', '-', '1' };
		assert(send_all(upair[1], pong_frame, sizeof(pong_frame)));
		struct pollfd cpfd = { .fd = cpair[0], .events = POLLIN, .revents = 0 };
		assert(poll(&cpfd, 1, 500) == 1 && (cpfd.revents & POLLIN) != 0);
		uint8_t got_pong[8];
		assert(recv_exact_all(cpair[0], got_pong, sizeof(got_pong)));
		assert(memcmp(got_pong, pong_frame, sizeof(pong_frame)) == 0);

		/* Finish the partial client frame and verify it arrives intact upstream. */
		uint8_t pj_rest[128];
		memcpy(pj_rest, pj_mask, 4u);
		for (size_t i = 0u; i < pj_len; i++) pj_rest[4u + i] = (uint8_t)ping_json[i] ^ pj_mask[i & 3u];
		assert(send_all(cpair[0], pj_rest, 4u + pj_len));
		uint8_t got_cli_hdr[6];
		assert(recv_exact_all(upair[1], got_cli_hdr, 6u));
		assert(got_cli_hdr[0] == 0x81u && got_cli_hdr[1] == (uint8_t)(0x80u | pj_len));
		uint8_t got_cli_pay[128];
		assert(recv_exact_all(upair[1], got_cli_pay, pj_len));
		for (size_t i = 0u; i < pj_len; i++) got_cli_pay[i] ^= got_cli_hdr[2u + (i & 3u)];
		assert(memcmp(got_cli_pay, ping_json, pj_len) == 0);

		/* Client half-close must propagate SHUT_WR upstream while still delivering final server frame. */
		assert(shutdown(cpair[0], SHUT_WR) == 0);
		const uint8_t final_pong[] = { 0x81u, 0x05u, 'f', 'i', 'n', 'a', 'l' };
		assert(send_all(upair[1], final_pong, sizeof(final_pong)));
		uint8_t got_final[7];
		assert(recv_exact_all(cpair[0], got_final, sizeof(got_final)));
		assert(memcmp(got_final, final_pong, sizeof(final_pong)) == 0);
		close(upair[1]);
		assert(pthread_join(sp_tid, NULL) == 0);
		close(cpair[0]);

		/* try_handle_ag_proxy strips stale client x-codeium-csrf-token and injects real LS token */
		int srv = socket(AF_INET, SOCK_STREAM, 0);
		assert(srv >= 0);
		struct sockaddr_in sa;
		memset(&sa, 0, sizeof(sa));
		sa.sin_family = AF_INET;
		sa.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
		sa.sin_port = 0;
		assert(bind(srv, (struct sockaddr *)&sa, sizeof(sa)) == 0);
		socklen_t slen = sizeof(sa);
		assert(getsockname(srv, (struct sockaddr *)&sa, &slen) == 0);
		uint16_t fake_port = ntohs(sa.sin_port);
		assert(listen(srv, 1) == 0);

		bool saved_wd = g_ls_write_discovery;
		uint16_t saved_port = g_ag_ls_port;
		uint64_t saved_ms = g_ag_ls_cached_ms;
		char saved_csrf[160];
		snprintf(saved_csrf, sizeof(saved_csrf), "%s", g_ag_ls_csrf);
		g_ls_write_discovery = false;
		pthread_mutex_lock(&g_ag_ls_mu);
		g_ag_ls_port = fake_port;
		snprintf(g_ag_ls_csrf, sizeof(g_ag_ls_csrf), "real-upstream-csrf-tok");
		g_ag_ls_cached_ms = now_epoch_ms();
		pthread_mutex_unlock(&g_ag_ls_mu);

		int pc[2];
		assert(socketpair(AF_UNIX, SOCK_STREAM, 0, pc) == 0);
		const char *proxy_req =
			"POST /exa.language_server_pb.LanguageServerService/GetServerConfiguration HTTP/1.1\r\n"
			"Host: 127.0.0.1:3000\r\n"
			"Content-Type: application/json\r\n"
			"x-codeium-csrf-token: stale-daemon-csrf-tok\r\n"
			"Content-Length: 2\r\n\r\n{}";
		const char *hdr_end = strstr(proxy_req, "\r\n\r\n");
		bool keep_open = false;
		assert(try_handle_ag_proxy(
			pc[0], "POST",
			"/exa.language_server_pb.LanguageServerService/GetServerConfiguration",
			NULL, proxy_req, strlen(proxy_req), hdr_end, 2u, &keep_open
		));
		assert(keep_open);
		int uconn = accept(srv, NULL, NULL);
		assert(uconn >= 0);
		char captured[2048];
		ssize_t cr = recv(uconn, captured, sizeof(captured) - 1u, 0);
		assert(cr > 0);
		captured[cr] = '\0';
		assert(strstr(captured, "x-codeium-csrf-token: real-upstream-csrf-tok\r\n") != NULL);
		assert(strstr(captured, "stale-daemon-csrf-tok") == NULL);
		close(uconn);
		close(pc[1]);
		close(srv);

		g_ls_write_discovery = saved_wd;
		pthread_mutex_lock(&g_ag_ls_mu);
		g_ag_ls_port = saved_port;
		snprintf(g_ag_ls_csrf, sizeof(g_ag_ls_csrf), "%s", saved_csrf);
		g_ag_ls_cached_ms = saved_ms;
		pthread_mutex_unlock(&g_ag_ls_mu);
	}

	/* Verify /api/health alias and SeatManagementService ConnectRPC status (no HTML fallback). */
	{
		int c_ah = http_get_local(port, "/api/health", resp, sizeof(resp));
		assert(c_ah == 200);
		assert(strstr(resp, "\"ok\":true") != NULL);
		assert(!is_ag_proxy_path("/exa.seat_management_pb.SeatManagementService/GetUserStatus"));
		int c_seat = http_req_local(
			port,
			"POST",
			"/exa.seat_management_pb.SeatManagementService/GetUserStatus",
			NULL,
			"Content-Type: application/json\r\nX-CSG-CSRF: 1\r\n",
			"{}",
			resp, sizeof(resp)
		);
		assert(c_seat == 501);
		assert(strstr(resp, "\"code\":\"unimplemented\"") != NULL);
		assert(strstr(resp, "<!doctype") == NULL);
	}

	/* Verify /assets/plugins/ static serving and strict path validation. */
	{
		int c_cat = http_get_local(port, "/assets/plugins/catalog.json", resp, sizeof(resp));
		assert(c_cat == 200);
		assert(strstr(resp, "Content-Type: application/json\r\n") != NULL);
		const char *cat_body = strstr(resp, "\r\n\r\n");
		assert(cat_body != NULL && cat_body[4] != '\0');

		int c_svg = http_get_local(port, "/assets/plugins/google-drive-54781dd911.svg", resp, sizeof(resp));
		assert(c_svg == 200);
		assert(strstr(resp, "Content-Type: image/svg+xml\r\n") != NULL);
		assert(strstr(resp, "<svg") != NULL);

		int c_head = http_req_local(
			port, "HEAD", "/assets/plugins/google-drive-54781dd911.svg",
			NULL, NULL, NULL, resp, sizeof(resp)
		);
		assert(c_head == 200);
		assert(strstr(resp, "Content-Type: image/svg+xml\r\n") != NULL);
		const char *head_body = strstr(resp, "\r\n\r\n");
		assert(head_body != NULL && head_body[4] == '\0');

		int c_trav = http_get_local(port, "/assets/plugins/../index.html", resp, sizeof(resp));
		assert(c_trav == 400 || c_trav == 404);
		int c_pct = http_get_local(port, "/assets/plugins/%2e%2e/index.html", resp, sizeof(resp));
		assert(c_pct == 400);
		int c_dot = http_get_local(port, "/assets/plugins/.hidden.json", resp, sizeof(resp));
		assert(c_dot == 400);
		int c_dbl = http_get_local(port, "/assets/plugins/a..b.svg", resp, sizeof(resp));
		assert(c_dbl == 400);
		int c_sub = http_get_local(port, "/assets/plugins/sub/file.svg", resp, sizeof(resp));
		assert(c_sub == 400);
		int c_bs = http_get_local(port, "/assets/plugins/foo\\bar.svg", resp, sizeof(resp));
		assert(c_bs == 400);
		int c_miss = http_get_local(port, "/assets/plugins/does-not-exist.svg", resp, sizeof(resp));
		assert(c_miss == 404);
		int c_ext = http_get_local(port, "/assets/plugins/not-allowed.txt", resp, sizeof(resp));
		assert(c_ext == 404);
	}

	/* Wave 63: firejail validation (dotfile jail, empty jail on /exec, bad projectPath) + workspaceProjects cap */
	{
		assert(http_req_local(port, "POST", "/api/firejail/create", NULL, post_hdrs,
		                      "{\"name\":\".hidden\"}", resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"jail\":\".hidden\",\"cmd\":[\"pwd\"]}", resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "POST", "/api/firejail/exec", NULL, post_hdrs,
		                      "{\"jail\":\"\",\"cmd\":[\"pwd\"]}", resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "POST", "/api/firejail/create", NULL, post_hdrs,
		                      "{\"name\":\"badproj\",\"projectPath\":\"/etc/../etc\"}", resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "POST", "/api/firejail/create", NULL, post_hdrs,
		                      "{\"name\":\"badproj2\",\"projectPath\":\"/nonexistent/path/csg-w63\"}", resp, sizeof(resp)) == 400);
		assert(http_req_local(port, "POST", "/api/firejail/save", NULL, post_hdrs,
		                      "{\"name\":\"badproj3\",\"projectPath\":\"/etc/../etc\"}", resp, sizeof(resp)) == 400);

		/* Non-WS /connect-websocket returns 426 Upgrade Required without forbidden H2 Upgrade header */
		int c_ws426 = http_req_local(port, "GET", "/connect-websocket", NULL,
		                             "Accept: text/html\r\n", NULL, resp, sizeof(resp));
		assert(c_ws426 == 426);
		assert(strstr(resp, "\r\nUpgrade:") == NULL && strstr(resp, "\r\nupgrade:") == NULL);
		assert(strstr(resp, "websocket_upgrade_required") != NULL);

		/* Authenticated browser priming fetch from main.js occ returns 204 without Upgrade or body */
		int c_ws204 = http_req_local(port, "GET", "/connect-websocket", NULL,
		                             "Sec-Fetch-Mode: no-cors\r\n"
		                             "Sec-Fetch-Dest: empty\r\n"
		                             "Sec-Fetch-Site: same-origin\r\n", NULL, resp, sizeof(resp));
		assert(c_ws204 == 204);
		assert(strstr(resp, "\r\nUpgrade:") == NULL && strstr(resp, "\r\nupgrade:") == NULL);
		assert(strstr(resp, "Content-Length:") == NULL);
		assert(CSG_POOL_WORKERS >= 32);
		assert(CSG_MAX_LOCKED_WAITERS < CSG_POOL_WORKERS);

		/* workspaceProjects returns > 32 entries when > 32 dirs exist in $HOME/src */
		char src_dir[160];
		snprintf(src_dir, sizeof(src_dir), "%s/src", getenv("HOME") ? getenv("HOME") : "/home/dev");
		if (http_get_local(port, "/api/firejail/jails", resp, sizeof(resp)) == 200) {
			const char *wp = strstr(resp, "\"workspaceProjects\":[");
			assert(wp != NULL);
			size_t wp_count = 0u;
			const char *p = wp;
			const char *end = strchr(wp, ']');
			while (p && end && p < end) {
				const char *hit = strstr(p, "{\"name\":\"");
				if (!hit || hit >= end) break;
				wp_count++;
				p = hit + 9;
			}
			DIR *sd = opendir(src_dir);
			size_t fs_dirs = 0u;
			if (sd) {
				struct dirent *sent;
				while ((sent = readdir(sd)) != NULL) {
					if (sent->d_name[0] == '.') continue;
					fs_dirs++;
				}
				closedir(sd);
			}
			if (fs_dirs > 32u) {
				assert(wp_count > 32u);
			}
		}
	}

	/* P0 owner auth zero-leak gate verification on a dedicated child daemon */
	{
		static const char k_test_secret[] = "csg-w63-test-owner-secret-value-9f8e7d";
		char bridged_test_path[160];
		snprintf(bridged_test_path, sizeof(bridged_test_path),
		         "/tmp/csg-test-bridged-devices-%ld.json", (long)getpid());
		unlink(bridged_test_path);
		uint16_t aport = pick_free_port();
		pid_t achild = fork();
		assert(achild >= 0);
		if (achild == 0) {
			char pbuf[16];
			snprintf(pbuf, sizeof(pbuf), "%u", (unsigned)aport);
			setenv("CSG_OWNER_AUTH_SECRET", k_test_secret, 1);
			setenv("CSG_BRIDGED_DEVICES_PATH", bridged_test_path, 1);
			char *aargv[] = {
				"csg_orch_daemon", "--bind", "127.0.0.1", "--port", pbuf,
				"--mcp-bin", "/nonexistent/holywisp-mcp", NULL
			};
			_exit(csg_orch_daemon_main(7, aargv));
		}
		int aready = 0;
		for (int i = 0; i < 60; i++) {
			if (http_get_local(aport, "/healthz", resp, sizeof(resp)) == 200) {
				aready = 1;
				break;
			}
			struct timespec ts = { 0, 50000000L };
			nanosleep(&ts, NULL);
		}
		assert(aready == 1);

		const char *ext_hdrs = "X-Real-IP: 203.0.113.42\r\nX-Forwarded-For: 203.0.113.42\r\n";
		const char *ext_html_hdrs = "X-Real-IP: 203.0.113.42\r\nX-Forwarded-For: 203.0.113.42\r\nAccept: text/html\r\n";

		/* Unauthenticated external requests fail closed */
		assert(http_req_local(aport, "GET", "/api/auth/owner-status", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"authenticated\":false") != NULL);
		assert(strstr(resp, "current_device_id") == NULL);
		assert(strstr(resp, "no-store") != NULL);

		assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 401);
		assert(http_req_local(aport, "POST", "/exa.language_server_pb.LanguageServerService/GetUserStatus", "kali.best",
		                      "X-Real-IP: 203.0.113.42\r\nContent-Type: application/json\r\n", "{}", resp, sizeof(resp)) == 401);
		assert(http_req_local(aport, "GET", "/_agy/status", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 401);
		assert(http_req_local(aport, "GET", "/connect-websocket", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 401);
		assert(http_req_local(aport, "GET", "/connect-websocket", "kali.best",
		                      "X-Real-IP: 203.0.113.42\r\n"
		                      "Sec-Fetch-Mode: no-cors\r\n"
		                      "Sec-Fetch-Dest: empty\r\n"
		                      "Sec-Fetch-Site: same-origin\r\n", NULL, resp, sizeof(resp)) == 401);
		assert(http_req_local(aport, "GET", "/main.js", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 401);

		/* GET / JSON vs HTML zero-leak check */
		assert(http_req_local(aport, "GET", "/", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "{\"ok\":true,\"service\":\"darkmatter\"}") != NULL);
		assert(strstr(resp, "csg_orch_daemon") == NULL);
		assert(strstr(resp, "upstream_antigravity_deps") == NULL);

		assert(http_req_local(aport, "GET", "/health", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "mcp_server") == NULL);

		static char html_resp[262144];
		assert(http_req_local(aport, "GET", "/", "kali.best", ext_html_hdrs, NULL, html_resp, sizeof(html_resp)) == 200);
		assert(strstr(html_resp, "no-store") != NULL);
		assert(strstr(html_resp, "Darcy") == NULL);
		assert(strstr(html_resp, "darcy") == NULL);
		assert(strstr(html_resp, "jetski") == NULL);
		assert(strstr(html_resp, "Jetski") == NULL);
		assert(strstr(html_resp, "productName") == NULL);
		assert(strstr(html_resp, "csg-guest-owner-link") == NULL);
		assert(strstr(html_resp, "Owner Sign In") == NULL);

		/* Owner login page reachable */
		assert(http_req_local(aport, "GET", "/owner-login", "kali.best", ext_html_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "Owner key") != NULL);
		assert(strstr(resp, "no-store") != NULL);

		/* Public static guest assets (including root JS/WASM) remain reachable */
		assert(http_req_local(aport, "GET", "/manifest.webmanifest", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/brand/svg/darkmatter-logo.svg", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/holiday_snow.js", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "application/javascript") != NULL);
		assert(http_req_local(aport, "GET", "/csg_runtime.js", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/profile_dropdown.js", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/shell_hydrate.js", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/cantseegravity.wasm", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "application/wasm") != NULL);
		assert(http_req_local(aport, "GET", "/csg_hot.wasm", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/csg_dusk.wasm", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/dist_manifest.json", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/css_integrity.json", "kali.best", ext_hdrs, NULL, resp, sizeof(resp)) == 200);

		/* Bad secret -> 401 and no Set-Cookie */
		const char *login_hdrs = "X-Real-IP: 203.0.113.42\r\nOrigin: https://kali.best\r\nContent-Type: application/json\r\n";
		assert(http_req_local(aport, "POST", "/api/auth/owner-login", "kali.best", login_hdrs,
		                      "{\"secret\":\"wrong-secret\"}", resp, sizeof(resp)) == 401);
		assert(strstr(resp, "Set-Cookie:") == NULL);

		/* Cross-origin login rejected with 403 */
		assert(http_req_local(aport, "POST", "/api/auth/owner-login", "kali.best",
		                      "X-Real-IP: 203.0.113.42\r\nOrigin: https://evil.example\r\nContent-Type: application/json\r\n",
		                      "{\"secret\":\"wrong-secret\"}", resp, sizeof(resp)) == 403);

		/* Right secret -> 200 + __Host-csg_session cookie */
		char ok_body[160];
		snprintf(ok_body, sizeof(ok_body), "{\"secret\":\"%s\"}", k_test_secret);
		assert(http_req_local(aport, "POST", "/api/auth/owner-login", "kali.best", login_hdrs,
		                      ok_body, resp, sizeof(resp)) == 200);
		const char *sc = strstr(resp, "Set-Cookie: __Host-csg_session=");
		assert(sc != NULL);
		assert(strstr(sc, "HttpOnly") != NULL);
		assert(strstr(sc, "Secure") != NULL);
		assert(strstr(sc, "SameSite=Strict") != NULL);
		char cookie_hdr[320] = "";
		const char *val_start = sc + strlen("Set-Cookie: ");
		const char *val_end = strchr(val_start, ';');
		assert(val_end != NULL);
		snprintf(cookie_hdr, sizeof(cookie_hdr),
		         "X-Real-IP: 203.0.113.42\r\nCookie: %.*s\r\n",
		         (int)(val_end - val_start), val_start);

		/* Authenticated external requests succeed (2-part owner-login cookie has empty current_device_id) */
		assert(http_req_local(aport, "GET", "/api/auth/owner-status", "kali.best", cookie_hdr, NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"authenticated\":true") != NULL);
		assert(strstr(resp, "\"current_device_id\":\"\"") != NULL);
		assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", cookie_hdr, NULL, resp, sizeof(resp)) == 200);
		assert(http_req_local(aport, "GET", "/connect-websocket", "kali.best", cookie_hdr, NULL, resp, sizeof(resp)) == 426);
		assert(strstr(resp, "\r\nUpgrade:") == NULL && strstr(resp, "\r\nupgrade:") == NULL);
		assert(strstr(resp, "websocket_upgrade_required") != NULL);
		{
			char priming_hdr[448];
			snprintf(priming_hdr, sizeof(priming_hdr),
			         "%sSec-Fetch-Mode: no-cors\r\n"
			         "Sec-Fetch-Dest: empty\r\n"
			         "Sec-Fetch-Site: same-origin\r\n", cookie_hdr);
			assert(http_req_local(aport, "GET", "/connect-websocket", "kali.best", priming_hdr, NULL, resp, sizeof(resp)) == 204);
			assert(strstr(resp, "\r\nUpgrade:") == NULL && strstr(resp, "\r\nupgrade:") == NULL);
		}

		/* Bearer token auth works on external requests */
		char bearer_hdr[320];
		snprintf(bearer_hdr, sizeof(bearer_hdr),
		         "X-Real-IP: 203.0.113.42\r\nAuthorization: Bearer %s\r\n", k_test_secret);
		assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", bearer_hdr, NULL, resp, sizeof(resp)) == 200);

		/* Logout clears cookies */
		assert(http_req_local(aport, "POST", "/api/auth/owner-logout", "kali.best", login_hdrs,
		                      "{}", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "Set-Cookie: __Host-csg_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0") != NULL);
		assert(strstr(resp, "Set-Cookie: csg_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0") != NULL);

		/* Rate limit: 5 failed logins -> 6th returns 429 */
		const char *rl_hdrs = "X-Real-IP: 198.51.100.9\r\nOrigin: https://kali.best\r\nContent-Type: application/json\r\n";
		for (int i = 0; i < 5; i++) {
			assert(http_req_local(aport, "POST", "/api/auth/owner-login", "kali.best", rl_hdrs,
			                      "{\"secret\":\"bad\"}", resp, sizeof(resp)) == 401);
		}
		assert(http_req_local(aport, "POST", "/api/auth/owner-login", "kali.best", rl_hdrs,
		                      "{\"secret\":\"bad\"}", resp, sizeof(resp)) == 429);

		/* Wave 67: QR / Sync-Chain Device Bridging */
		{
			/* Unauth external rejected on owner-only sync endpoints */
			assert(http_req_local(aport, "POST", "/api/sync/qr-code", "kali.best", login_hdrs,
			                      "{}", resp, sizeof(resp)) == 401);
			assert(http_req_local(aport, "GET", "/api/sync/devices", "kali.best", ext_hdrs,
			                      NULL, resp, sizeof(resp)) == 401);
			assert(http_req_local(aport, "POST", "/api/sync/devices/revoke", "kali.best", login_hdrs,
			                      "{\"all\":true}", resp, sizeof(resp)) == 401);

			/* Cross-origin and cross-site redeem rejected with 403 */
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best",
			                      "X-Real-IP: 203.0.113.77\r\nOrigin: https://evil.example\r\nContent-Type: application/json\r\n",
			                      "{\"pair_code\":\"AAAA-BBBB\"}", resp, sizeof(resp)) == 403);
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best",
			                      "X-Real-IP: 203.0.113.77\r\nSec-Fetch-Site: cross-site\r\nContent-Type: application/json\r\n",
			                      "{\"pair_code\":\"AAAA-BBBB\"}", resp, sizeof(resp)) == 403);

			/* Authenticated owner generates enrollment QR + pair_code */
			char auth_json_hdr[384];
			snprintf(auth_json_hdr, sizeof(auth_json_hdr),
			         "X-Real-IP: 203.0.113.42\r\nOrigin: https://kali.best\r\n"
			         "Content-Type: application/json\r\nAuthorization: Bearer %s\r\n",
			         k_test_secret);
			assert(http_req_local(aport, "POST", "/api/sync/qr-code", "kali.best", auth_json_hdr,
			                      "{\"ttl_sec\":600}", resp, sizeof(resp)) == 200);
			assert(strstr(resp, "no-store") != NULL);
			assert(strstr(resp, "\"ok\":true") != NULL);
			assert(strstr(resp, "\"pair_url\":\"https://kali.best/?pair=") != NULL);
			assert(strstr(resp, "\"ttl_sec\":600") != NULL);
			assert(strstr(resp, "\"v\":2") != NULL);
			char enroll_code[64] = "";
			char pair_code[32] = "";
			assert(extract_json_str(resp, "enroll_code", enroll_code, sizeof(enroll_code)));
			assert(strlen(enroll_code) == 32u);
			assert(extract_json_str(resp, "pair_code", pair_code, sizeof(pair_code)));
			assert(strlen(pair_code) == 9u && pair_code[4] == '-');

			/* GET /?pair=<32-hex> serves auto-bridge HTML without leaking or consuming token */
			char pair_get_path[96];
			snprintf(pair_get_path, sizeof(pair_get_path), "/?pair=%s", enroll_code);
			assert(http_req_local(aport, "GET", pair_get_path, "kali.best", ext_html_hdrs,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "Bridging device...") != NULL);
			assert(strstr(resp, "/api/sync/qr-redeem") != NULL);
			assert(strstr(resp, "history.replaceState") != NULL);
			assert(strstr(resp, "Darcy") == NULL);
			assert(strstr(resp, "darcy") == NULL);
			assert(strstr(resp, "Jetski") == NULL);
			assert(strstr(resp, "jetski") == NULL);
			assert(strstr(resp, "productName") == NULL);

			/* Bad pair code -> 400 and no Set-Cookie */
			const char *redeem_hdrs = "X-Real-IP: 198.51.100.77\r\nOrigin: https://kali.best\r\nContent-Type: application/json\r\n";
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", redeem_hdrs,
			                      "{\"pair_code\":\"ZZZZ-2222\",\"label\":\"Bad\"}", resp, sizeof(resp)) == 400);
			assert(strstr(resp, "Set-Cookie:") == NULL);

			/* Valid pair_code (lowercase, no dash) -> 200 + 30-day __Host-csg_session cookie */
			char pc_lower[16] = "";
			size_t pw = 0u;
			for (size_t i = 0u; pair_code[i] && pw + 1u < sizeof(pc_lower); i++) {
				if (pair_code[i] == '-') continue;
				pc_lower[pw++] = (char)tolower((unsigned char)pair_code[i]);
			}
			pc_lower[pw] = '\0';
			char redeem_body[160];
			snprintf(redeem_body, sizeof(redeem_body),
			         "{\"pair_code\":\"%s\",\"label\":\"Test Phone\"}", pc_lower);
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", redeem_hdrs,
			                      redeem_body, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"state\":\"trusted\"") != NULL);
			assert(strstr(resp, "\"authenticated\":true") != NULL);
			const char *bsc = strstr(resp, "Set-Cookie: __Host-csg_session=");
			assert(bsc != NULL);
			assert(strstr(bsc, "HttpOnly") != NULL);
			assert(strstr(bsc, "Secure") != NULL);
			assert(strstr(bsc, "SameSite=Strict") != NULL);
			assert(strstr(bsc, "Max-Age=2592000") != NULL);
			char dev_id[64] = "";
			assert(extract_json_str(resp, "device_id", dev_id, sizeof(dev_id)));
			assert(dev_id[0] != '\0');
			char bridge_cookie_val[256] = "";
			const char *bvs = bsc + strlen("Set-Cookie: ");
			const char *bve = strchr(bvs, ';');
			assert(bve != NULL);
			assert((size_t)(bve - bvs) < sizeof(bridge_cookie_val));
			memcpy(bridge_cookie_val, bvs, (size_t)(bve - bvs));
			bridge_cookie_val[bve - bvs] = '\0';
			/* Verify 3-part <ts>.<device_id>.<64-hex-hmac> cookie format */
			const char *eq = strchr(bridge_cookie_val, '=');
			assert(eq != NULL);
			const char *tok_val = eq + 1;
			const char *td1 = strchr(tok_val, '.');
			const char *td2 = strrchr(tok_val, '.');
			assert(td1 != NULL && td2 != NULL && td1 < td2);
			assert((size_t)(td2 - (td1 + 1)) == strlen(dev_id));
			assert(strncmp(td1 + 1, dev_id, strlen(dev_id)) == 0);
			assert(strlen(td2 + 1) == 64u);

			char bridge_cookie_hdr[384];
			snprintf(bridge_cookie_hdr, sizeof(bridge_cookie_hdr),
			         "X-Real-IP: 198.51.100.77\r\nCookie: %s\r\n",
			         bridge_cookie_val);

			/* Reusing same pair_code OR enroll_code -> 400 (single-use) */
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", redeem_hdrs,
			                      redeem_body, resp, sizeof(resp)) == 400);
			char reuse_enroll[160];
			snprintf(reuse_enroll, sizeof(reuse_enroll), "{\"enroll_code\":\"%s\"}", enroll_code);
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", redeem_hdrs,
			                      reuse_enroll, resp, sizeof(resp)) == 400);

			/* Minted 3-part cookie unlocks GET /api/firejail/jails and reports current_device_id */
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", bridge_cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			char expect_cur_dev[128];
			snprintf(expect_cur_dev, sizeof(expect_cur_dev), "\"current_device_id\":\"%s\"", dev_id);
			assert(http_req_local(aport, "GET", "/api/sync/devices", "kali.best", bridge_cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, dev_id) != NULL);
			assert(strstr(resp, "Test Phone") != NULL);
			assert(strstr(resp, expect_cur_dev) != NULL);
			assert(http_req_local(aport, "GET", "/api/auth/owner-status", "kali.best", bridge_cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"authenticated\":true") != NULL);
			assert(strstr(resp, expect_cur_dev) != NULL);

			/* Tampering with device_id in cookie -> 401 and unauth owner-status */
			char tamper_val[256];
			snprintf(tamper_val, sizeof(tamper_val), "%s", bridge_cookie_val);
			char *tamper_pos = strchr(tamper_val, '.');
			assert(tamper_pos != NULL && tamper_pos[1] != '\0');
			tamper_pos[1] = (tamper_pos[1] == 'a') ? 'b' : 'a';
			char tamper_hdr[384];
			snprintf(tamper_hdr, sizeof(tamper_hdr),
			         "X-Real-IP: 198.51.100.77\r\nCookie: %s\r\n", tamper_val);
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", tamper_hdr,
			                      NULL, resp, sizeof(resp)) == 401);
			assert(http_req_local(aport, "GET", "/api/auth/owner-status", "kali.best", tamper_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"authenticated\":false") != NULL);
			assert(strstr(resp, "current_device_id") == NULL);

			/* Stripping device_id to form a 2-part cookie with the same signature -> 401 */
			char strip_hdr[384];
			snprintf(strip_hdr, sizeof(strip_hdr),
			         "X-Real-IP: 198.51.100.77\r\nCookie: __Host-csg_session=%.*s.%s\r\n",
			         (int)(td1 - tok_val), tok_val, td2 + 1);
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", strip_hdr,
			                      NULL, resp, sizeof(resp)) == 401);

			/* Bearer token GET /api/sync/devices returns bridged device with empty current_device_id */
			assert(http_req_local(aport, "GET", "/api/sync/devices", "kali.best", bearer_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, dev_id) != NULL);
			assert(strstr(resp, "Test Phone") != NULL);
			assert(strstr(resp, "\"current_device_id\":\"\"") != NULL);

			/* Revoke device cleanly and verify instant session invalidation */
			char rev_body[128];
			snprintf(rev_body, sizeof(rev_body), "{\"id\":\"%s\"}", dev_id);
			assert(http_req_local(aport, "POST", "/api/sync/devices/revoke", "kali.best", auth_json_hdr,
			                      rev_body, resp, sizeof(resp)) == 200);
			assert(strstr(resp, dev_id) == NULL);
			assert(http_req_local(aport, "GET", "/api/sync/devices", "kali.best", bearer_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, dev_id) == NULL);

			/* Previously valid bridged cookie MUST fail immediately */
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", bridge_cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 401);
			assert(http_req_local(aport, "GET", "/api/auth/owner-status", "kali.best", bridge_cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"authenticated\":false") != NULL);
			assert(strstr(resp, "current_device_id") == NULL);
			char revoked_html_hdr[448];
			snprintf(revoked_html_hdr, sizeof(revoked_html_hdr), "%sAccept: text/html\r\n", bridge_cookie_hdr);
			assert(http_req_local(aport, "GET", "/", "kali.best", revoked_html_hdr,
			                      NULL, html_resp, sizeof(html_resp)) == 200);
			assert(strstr(html_resp, "no-store") != NULL);
			assert(strstr(html_resp, "Darcy") == NULL);
			assert(strstr(html_resp, "darcy") == NULL);
			assert(strstr(html_resp, "jetski") == NULL);
			assert(strstr(html_resp, "Jetski") == NULL);
			assert(strstr(html_resp, "productName") == NULL);

			/* Redeem via full pair_url works too, then revoke all invalidates it immediately */
			assert(http_req_local(aport, "POST", "/api/sync/qr-code", "kali.best", auth_json_hdr,
			                      "{}", resp, sizeof(resp)) == 200);
			char pair_url2[160] = "";
			assert(extract_json_str(resp, "pair_url", pair_url2, sizeof(pair_url2)));
			char url_redeem[256];
			snprintf(url_redeem, sizeof(url_redeem), "{\"enroll_code\":\"%s\",\"label\":\"Laptop\"}", pair_url2);
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", redeem_hdrs,
			                      url_redeem, resp, sizeof(resp)) == 200);
			const char *bsc2 = strstr(resp, "Set-Cookie: __Host-csg_session=");
			assert(bsc2 != NULL);
			const char *bvs2 = bsc2 + strlen("Set-Cookie: ");
			const char *bve2 = strchr(bvs2, ';');
			assert(bve2 != NULL);
			char bridge_cookie_hdr2[384];
			snprintf(bridge_cookie_hdr2, sizeof(bridge_cookie_hdr2),
			         "X-Real-IP: 198.51.100.77\r\nCookie: %.*s\r\n",
			         (int)(bve2 - bvs2), bvs2);
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", bridge_cookie_hdr2,
			                      NULL, resp, sizeof(resp)) == 200);
			assert(http_req_local(aport, "POST", "/api/sync/devices/revoke", "kali.best", auth_json_hdr,
			                      "{\"all\":true}", resp, sizeof(resp)) == 200);
			assert(strstr(resp, "\"devices\":[]") != NULL);
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", bridge_cookie_hdr2,
			                      NULL, resp, sizeof(resp)) == 401);
			/* 2-part owner-login cookie remains valid after revoking all bridged devices */
			assert(http_req_local(aport, "GET", "/api/firejail/jails", "kali.best", cookie_hdr,
			                      NULL, resp, sizeof(resp)) == 200);

			/* Rate limit on qr-redeem: 5 fails -> 6th returns 429 */
			const char *qrl_hdrs = "X-Real-IP: 198.51.100.88\r\nOrigin: https://kali.best\r\nContent-Type: application/json\r\n";
			for (int i = 0; i < 5; i++) {
				assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", qrl_hdrs,
				                      "{\"pair_code\":\"AAAA-2222\"}", resp, sizeof(resp)) == 400);
			}
			assert(http_req_local(aport, "POST", "/api/sync/qr-redeem", "kali.best", qrl_hdrs,
			                      "{\"pair_code\":\"AAAA-2222\"}", resp, sizeof(resp)) == 429);
		}

		kill(achild, SIGTERM);
		int ast = 0;
		waitpid(achild, &ast, 0);
		unlink(bridged_test_path);
	}

	/* Wave 82: Drop-in Antigravity language_server CLI flags & lockfile handshake */
	{
		char daemon_bin[512] = "./csg_orch_daemon";
		if (access(daemon_bin, X_OK) != 0) {
			snprintf(daemon_bin, sizeof(daemon_bin), "./build/csg_orch_daemon");
		}
		assert(access(daemon_bin, X_OK) == 0);

		char tmp_dir[] = "/tmp/csg-ls-cli-test-XXXXXX";
		assert(mkdtemp(tmp_dir) != NULL);

		pid_t ls_pid = fork();
		assert(ls_pid >= 0);
		if (ls_pid == 0) {
			unsetenv("CSG_ORCH_API_TOKEN");
			unsetenv("CSG_LS_CSRF_TOKEN");
			char *args[] = {
				daemon_bin,
				"--standalone",
				"--app_data_dir", tmp_dir,
				"--http_server_port", "0",
				"--workspace_id", "test_ws",
				"--override_ide_name", "antigravity",
				"--override_ide_version", "2.43.1",
				"--persistent_mode",
				"--enable_sidecars",
				NULL
			};
			execv(daemon_bin, args);
			_exit(127);
		}

		uint64_t ws_h = ls_ws_fnv1a64("test_ws", 7u);
		char lock_path[768];
		char host_path[800];
		char keeper_path[800];
		char lease_path[800];
		snprintf(lock_path, sizeof(lock_path), "%s/daemon/ls_%016llx.json",
		         tmp_dir, (unsigned long long)ws_h);
		snprintf(host_path, sizeof(host_path), "%s.host", lock_path);
		snprintf(keeper_path, sizeof(keeper_path), "%s.keeper", lock_path);
		snprintf(lease_path, sizeof(lease_path), "%s.lease", lock_path);

		bool found_lock = false;
		for (int i = 0; i < 100; i++) {
			if (access(lock_path, R_OK) == 0 &&
			    access(host_path, R_OK) == 0 &&
			    access(keeper_path, R_OK) == 0 &&
			    access(lease_path, R_OK) == 0) {
				found_lock = true;
				break;
			}
			struct timespec ts = { 0, 50 * 1000 * 1000 };
			nanosleep(&ts, NULL);
		}
		assert(found_lock);

		struct stat lst;
		assert(stat(lock_path, &lst) == 0);
		assert((lst.st_mode & 0777) == 0600);

		FILE *lfp = fopen(lock_path, "r");
		assert(lfp != NULL);
		char lbuf[1024];
		size_t ln = fread(lbuf, 1, sizeof(lbuf) - 1u, lfp);
		fclose(lfp);
		lbuf[ln] = '\0';

		long parsed_pid = 0;
		unsigned parsed_http = 0u;
		unsigned parsed_https = 999u;
		unsigned parsed_lsp = 999u;
		const char *pp = strstr(lbuf, "\"pid\":");
		const char *hp = strstr(lbuf, "\"httpPort\":");
		const char *hsp = strstr(lbuf, "\"httpsPort\":");
		const char *lp = strstr(lbuf, "\"lspPort\":");
		assert(pp != NULL && hp != NULL && hsp != NULL && lp != NULL);
		assert(sscanf(pp, "\"pid\":%ld", &parsed_pid) == 1);
		assert(sscanf(hp, "\"httpPort\":%u", &parsed_http) == 1);
		assert(sscanf(hsp, "\"httpsPort\":%u", &parsed_https) == 1);
		assert(sscanf(lp, "\"lspPort\":%u", &parsed_lsp) == 1);
		assert(parsed_pid == (long)ls_pid);
		assert(parsed_http > 0u && parsed_http <= 65535u);
		assert(parsed_https == 0u);
		assert(parsed_lsp == 0u);

		char ls_ver[64] = "";
		char ls_csrf[160] = "";
		assert(extract_json_str(lbuf, "lsVersion", ls_ver, sizeof(ls_ver)));
		assert(strcmp(ls_ver, "2.43.1") == 0);
		assert(extract_json_str(lbuf, "csrfToken", ls_csrf, sizeof(ls_csrf)));
		assert(strlen(ls_csrf) == 36u);
		assert(ls_csrf[8] == '-' && ls_csrf[13] == '-' && ls_csrf[18] == '-' && ls_csrf[23] == '-');

		char hb_hdrs[256];
		snprintf(hb_hdrs, sizeof(hb_hdrs),
		         "Content-Type: application/json\r\nx-codeium-csrf-token: %s\r\n", ls_csrf);
		int hb_code = http_req_local((uint16_t)parsed_http, "POST",
		                             "/exa.language_server_pb.LanguageServerService/Heartbeat",
		                             NULL, hb_hdrs, "{}", resp, sizeof(resp));

		kill(ls_pid, SIGTERM);
		int ls_st = 0;
		bool exited_clean = waitpid_bounded(ls_pid, &ls_st, 2000);
		bool lock_removed = (access(lock_path, F_OK) != 0 &&
		                     access(host_path, F_OK) != 0 &&
		                     access(keeper_path, F_OK) != 0 &&
		                     access(lease_path, F_OK) != 0);

		char daem_dir[640];
		snprintf(daem_dir, sizeof(daem_dir), "%s/daemon", tmp_dir);
		(void)unlink(lock_path);
		(void)unlink(host_path);
		(void)unlink(keeper_path);
		(void)unlink(lease_path);
		(void)rmdir(daem_dir);
		(void)rmdir(tmp_dir);

		assert(hb_code == 200);
		assert(exited_clean);
		assert(WIFEXITED(ls_st) && WEXITSTATUS(ls_st) == 0);
		assert(lock_removed);
	}

	/* Wave 85: CLI overrides, stdin bridge token, exact sidecar formats, lease bump, and ephemeral TLS listener */
	{
		char daemon_bin[512] = "./csg_orch_daemon";
		if (access(daemon_bin, X_OK) != 0) {
			snprintf(daemon_bin, sizeof(daemon_bin), "./build/csg_orch_daemon");
		}
		assert(access(daemon_bin, X_OK) == 0);

		char tmp_dir[] = "/tmp/csg-ls-w85-test-XXXXXX";
		assert(mkdtemp(tmp_dir) != NULL);

		int tok_pipe[2];
		assert(pipe(tok_pipe) == 0);
		const char dummy_tok[] = "w85-test-bridge-token-line\n";
		assert(write(tok_pipe[1], dummy_tok, strlen(dummy_tok)) == (ssize_t)strlen(dummy_tok));
		close(tok_pipe[1]);

		pid_t ls_pid = fork();
		assert(ls_pid >= 0);
		if (ls_pid == 0) {
			unsetenv("CSG_ORCH_API_TOKEN");
			unsetenv("CSG_LS_CSRF_TOKEN");
			(void)dup2(tok_pipe[0], STDIN_FILENO);
			close(tok_pipe[0]);
			char *args[] = {
				daemon_bin,
				"--standalone",
				"--app_data_dir", tmp_dir,
				"--http_server_port", "0",
				"--https_server_port", "0",
				"--workspace_id", "w85_ws",
				"--override_ide_name", "antigravity",
				"--override_ide_version", "2.43.1",
				"--cloud_code_endpoint", "https://127.0.0.1:19999",
				"--api_server_url", "https://127.0.0.1:19998",
				"--host_bridge_url", "http://127.0.0.1:19997",
				"--read_host_bridge_token_from_stdin",
				"--persistent_mode",
				"--enable_sidecars",
				NULL
			};
			execv(daemon_bin, args);
			_exit(127);
		}
		close(tok_pipe[0]);

		uint64_t ws_h = ls_ws_fnv1a64("w85_ws", 6u);
		char lock_path[768], host_path[800], keeper_path[800], lease_path[800];
		snprintf(lock_path, sizeof(lock_path), "%s/daemon/ls_%016llx.json",
		         tmp_dir, (unsigned long long)ws_h);
		snprintf(host_path, sizeof(host_path), "%s.host", lock_path);
		snprintf(keeper_path, sizeof(keeper_path), "%s.keeper", lock_path);
		snprintf(lease_path, sizeof(lease_path), "%s.lease", lock_path);

		bool found = false;
		for (int i = 0; i < 120; i++) {
			if (access(lock_path, R_OK) == 0 &&
			    access(host_path, R_OK) == 0 &&
			    access(keeper_path, R_OK) == 0 &&
			    access(lease_path, R_OK) == 0) {
				found = true;
				break;
			}
			struct timespec ts = { 0, 50 * 1000 * 1000 };
			nanosleep(&ts, NULL);
		}
		assert(found);

		FILE *lfp = fopen(lock_path, "r");
		assert(lfp != NULL);
		char lbuf[1024];
		size_t ln = fread(lbuf, 1, sizeof(lbuf) - 1u, lfp);
		fclose(lfp);
		lbuf[ln] = '\0';

		unsigned parsed_http = 0u, parsed_https = 0u;
		char ls_csrf[160] = "";
		assert(sscanf(strstr(lbuf, "\"httpPort\":"), "\"httpPort\":%u", &parsed_http) == 1);
		assert(sscanf(strstr(lbuf, "\"httpsPort\":"), "\"httpsPort\":%u", &parsed_https) == 1);
		assert(parsed_http > 0u && parsed_http <= 65535u);
		assert(parsed_https > 0u && parsed_https <= 65535u);
		assert(extract_json_str(lbuf, "csrfToken", ls_csrf, sizeof(ls_csrf)));

		/* Verify .host format: "<hostname> <pid>\n" */
		char sbuf[256];
		FILE *sfp = fopen(host_path, "r");
		assert(sfp != NULL);
		size_t sn = fread(sbuf, 1, sizeof(sbuf) - 1u, sfp);
		fclose(sfp);
		sbuf[sn] = '\0';
		char hname[128] = "";
		long spid = 0, sppid = 0;
		long long sepoch = 0;
		unsigned long long sseq = 0u;
		char sver[32] = "";
		assert(sscanf(sbuf, "%127s %ld", hname, &spid) == 2);
		assert(spid == (long)ls_pid);

		/* Verify .keeper format: "<hostname> <ppid> <epoch> <pid>\n" */
		sfp = fopen(keeper_path, "r");
		assert(sfp != NULL);
		sn = fread(sbuf, 1, sizeof(sbuf) - 1u, sfp);
		fclose(sfp);
		sbuf[sn] = '\0';
		assert(sscanf(sbuf, "%127s %ld %lld %ld", hname, &sppid, &sepoch, &spid) == 4);
		assert(sppid == (long)getpid());
		assert(sepoch > 1700000000LL);
		assert(spid == (long)ls_pid);

		/* Verify .lease initial format: "<hostname> <pid> 1 v1\n" */
		sfp = fopen(lease_path, "r");
		assert(sfp != NULL);
		sn = fread(sbuf, 1, sizeof(sbuf) - 1u, sfp);
		fclose(sfp);
		sbuf[sn] = '\0';
		assert(sscanf(sbuf, "%127s %ld %llu %31s", hname, &spid, &sseq, sver) == 4);
		assert(spid == (long)ls_pid && sseq == 1u && strcmp(sver, "v1") == 0);

		/* Verify /api/health exposes sidecarsEnabled, persistentMode, httpsPort, hostBridgeConfigured (and never the token) */
		assert(http_req_local((uint16_t)parsed_http, "GET", "/api/health", NULL, NULL,
		                      NULL, resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"sidecarsEnabled\":true") != NULL);
		assert(strstr(resp, "\"persistentMode\":true") != NULL);
		assert(strstr(resp, "\"hostBridgeConfigured\":true") != NULL);
		assert(strstr(resp, "w85-test-bridge-token-line") == NULL);

		/* Verify Heartbeat bumps .lease seq to 2 */
		char hb_hdrs[256];
		snprintf(hb_hdrs, sizeof(hb_hdrs),
		         "Content-Type: application/json\r\nx-codeium-csrf-token: %s\r\n", ls_csrf);
		assert(http_req_local((uint16_t)parsed_http, "POST",
		                      "/exa.language_server_pb.LanguageServerService/Heartbeat",
		                      NULL, hb_hdrs, "{}", resp, sizeof(resp)) == 200);
		sfp = fopen(lease_path, "r");
		assert(sfp != NULL);
		sn = fread(sbuf, 1, sizeof(sbuf) - 1u, sfp);
		fclose(sfp);
		sbuf[sn] = '\0';
		sseq = 0u;
		assert(sscanf(sbuf, "%127s %ld %llu %31s", hname, &spid, &sseq, sver) == 4);
		assert(spid == (long)ls_pid && sseq == 2u && strcmp(sver, "v1") == 0);

		kill(ls_pid, SIGTERM);
		int ls_st = 0;
		bool exited_clean = waitpid_bounded(ls_pid, &ls_st, 3000);
		bool lock_removed = (access(lock_path, F_OK) != 0 &&
		                     access(host_path, F_OK) != 0 &&
		                     access(keeper_path, F_OK) != 0 &&
		                     access(lease_path, F_OK) != 0);
		char daem_dir[640];
		snprintf(daem_dir, sizeof(daem_dir), "%s/daemon", tmp_dir);
		(void)unlink(lock_path);
		(void)unlink(host_path);
		(void)unlink(keeper_path);
		(void)unlink(lease_path);
		(void)rmdir(daem_dir);
		(void)rmdir(tmp_dir);

		assert(exited_clean);
		assert(WIFEXITED(ls_st) && WEXITSTATUS(ls_st) == 0);
		assert(lock_removed);
	}

	/* Wave 86: SQLite-backed trajectory/steps loaders, K2B1 decompression, Accept-Encoding: knwp2, and prune API */
	{
		char tmp_home[512] = "/tmp/csg-traj-test-XXXXXX";
		assert(mkdtemp(tmp_home) != NULL);
		char dir_g[544], dir_a[576], dir_c[608], db_path[672];
		snprintf(dir_g, sizeof(dir_g), "%s/.gemini", tmp_home);
		snprintf(dir_a, sizeof(dir_a), "%s/antigravity", dir_g);
		snprintf(dir_c, sizeof(dir_c), "%s/conversations", dir_a);
		assert(mkdir(dir_g, 0700) == 0);
		assert(mkdir(dir_a, 0700) == 0);
		assert(mkdir(dir_c, 0700) == 0);
		const char *cid = "w86-test-conv-01";
		snprintf(db_path, sizeof(db_path), "%s/%s.db", dir_c, cid);

		/* Seed conversation_summaries.db with parent, killed, finished, and live subagents */
		char sum_db_path[672];
		snprintf(sum_db_path, sizeof(sum_db_path), "%s/conversation_summaries.db", dir_a);
		{
			sqlite3 *sdb = NULL;
			assert(sqlite3_open_v2(sum_db_path, &sdb, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, NULL) == SQLITE_OK && sdb != NULL);
			const char *sum_schema =
				"CREATE TABLE conversation_summaries ("
				"conversation_id text PRIMARY KEY, title text NOT NULL DEFAULT '', preview text NOT NULL DEFAULT '', "
				"step_count integer NOT NULL DEFAULT 0, last_modified_time datetime NOT NULL, "
				"workspace_uris text NOT NULL, status text NOT NULL DEFAULT '', source text NOT NULL DEFAULT '', "
				"project_id text NOT NULL DEFAULT '', agent_name text NOT NULL DEFAULT '', "
				"parent_conversation_id text NOT NULL DEFAULT '', nesting_depth integer NOT NULL DEFAULT 0, "
				"battle_id text NOT NULL DEFAULT '', winning_conversation_id text NOT NULL DEFAULT '', "
				"not_fully_idle numeric NOT NULL DEFAULT false, killed numeric NOT NULL DEFAULT false, "
				"last_user_input_time datetime NOT NULL, last_user_input_step_index integer NOT NULL DEFAULT -1, "
				"app_data_dir text NOT NULL DEFAULT '', raw_summary blob, group_id text NOT NULL DEFAULT '');";
			assert(sqlite3_exec(sdb, sum_schema, NULL, NULL, NULL) == SQLITE_OK);
			const char *sum_rows =
				"INSERT INTO conversation_summaries(conversation_id,title,preview,step_count,last_modified_time,workspace_uris,status,parent_conversation_id,not_fully_idle,killed,last_user_input_time) VALUES"
				"('w88-parent-01','Parent Conv','hi',5,'2027-01-02T09:00:00Z','[\"file:///home/dev/src/infra\"]','CASCADE_RUN_STATUS_IDLE','',0,0,'2027-01-02T09:00:00Z'),"
				"('w88-sub-killed','Killed Sub','dead',3,'2027-01-02T09:01:00Z','[\"file:///home/dev/src/infra\"]','CASCADE_RUN_STATUS_IDLE','w88-parent-01',1,1,'2027-01-02T09:01:00Z'),"
				"('w88-sub-finished','Finished Sub','done',4,'2027-01-02T09:02:00Z','[\"file:///home/dev/src/infra\"]','CASCADE_RUN_STATUS_IDLE','w88-parent-01',0,0,'2027-01-02T09:02:00Z'),"
				"('w88-sub-live','Live Sub','working',2,'2027-01-02T09:03:00Z','[\"file:///home/dev/src/infra\"]','CASCADE_RUN_STATUS_RUNNING','w88-parent-01',1,0,'2027-01-02T09:03:00Z');";
			assert(sqlite3_exec(sdb, sum_rows, NULL, NULL, NULL) == SQLITE_OK);
			sqlite3_close(sdb);
		}

		sqlite3 *db = NULL;
		assert(sqlite3_open_v2(db_path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, NULL) == SQLITE_OK && db != NULL);
		const char *schema_sql =
			"CREATE TABLE trajectory_meta(trajectory_id text, cascade_id text, trajectory_type integer, source integer);"
			"CREATE TABLE steps(idx integer PRIMARY KEY, step_type integer, status integer, has_subtrajectory numeric, "
			"metadata blob, error_details blob, permissions blob, task_details blob, render_info blob, step_payload blob, step_format integer);"
			"CREATE TABLE gen_metadata(idx integer PRIMARY KEY, data blob, size integer);"
			"CREATE TABLE executor_metadata(idx integer PRIMARY KEY, data blob);";
		assert(sqlite3_exec(db, schema_sql, NULL, NULL, NULL) == SQLITE_OK);

		assert(sqlite3_exec(db,
			"INSERT INTO trajectory_meta(trajectory_id, cascade_id, trajectory_type, source) "
			"VALUES('traj-w86-real-id', 'w86-test-conv-01', 2, 1);",
			NULL, NULL, NULL) == SQLITE_OK);

		for (int i = 1; i <= 12; i++) {
			char sql[128];
			snprintf(sql, sizeof(sql),
			         "INSERT INTO gen_metadata(idx, data, size) VALUES(%d, X'67656E%02X6161', 5);",
			         i, (unsigned)i);
			assert(sqlite3_exec(db, sql, NULL, NULL, NULL) == SQLITE_OK);
		}
		for (int i = 1; i <= 9; i++) {
			char sql[128];
			snprintf(sql, sizeof(sql),
			         "INSERT INTO executor_metadata(idx, data) VALUES(%d, X'657865%02X6262');",
			         i, (unsigned)i);
			assert(sqlite3_exec(db, sql, NULL, NULL, NULL) == SQLITE_OK);
		}

		const char *k_json_step =
			"{\"type\":\"planner_response\",\"text\":\"wave86 trajectory payload wave86 trajectory payload "
			"wave86 trajectory payload wave86 trajectory payload wave86 trajectory payload "
			"wave86 trajectory payload wave86 trajectory payload wave86 trajectory payload\"}";
		size_t k_json_len = strlen(k_json_step);
		uint8_t k_comp[1024];
		size_t k_comp_len = 0u;
		assert(csg_knwp2_blob_compress((const uint8_t *)k_json_step, k_json_len,
		                               k_comp, sizeof(k_comp), &k_comp_len) == 0);
		assert(csg_knwp2_blob_is_compressed(k_comp, k_comp_len));

		for (int s = 0; s < 4; s++) {
			sqlite3_stmt *stmt = NULL;
			assert(sqlite3_prepare_v2(
				db,
				"INSERT INTO steps(idx, step_type, status, has_subtrajectory, step_payload, step_format) "
				"VALUES(?1, ?2, ?3, 0, ?4, 1);",
				-1, &stmt, NULL) == SQLITE_OK);
			assert(sqlite3_bind_int(stmt, 1, s) == SQLITE_OK);
			assert(sqlite3_bind_int(stmt, 2, 10 + s) == SQLITE_OK);
			assert(sqlite3_bind_int(stmt, 3, 2) == SQLITE_OK);
			if (s == 2) {
				assert(sqlite3_bind_blob(stmt, 4, k_comp, (int)k_comp_len, SQLITE_STATIC) == SQLITE_OK);
			} else {
				char plain[32];
				int plen = snprintf(plain, sizeof(plain), "step-plain-%d", s);
				assert(sqlite3_bind_blob(stmt, 4, plain, plen, SQLITE_TRANSIENT) == SQLITE_OK);
			}
			assert(sqlite3_step(stmt) == SQLITE_DONE);
			sqlite3_finalize(stmt);
		}
		sqlite3_close(db);

		uint16_t port86 = pick_free_port();
		char port86_str[16];
		snprintf(port86_str, sizeof(port86_str), "%u", (unsigned)port86);
		pid_t pid86 = fork();
		assert(pid86 >= 0);
		if (pid86 == 0) {
			setenv("HOME", tmp_home, 1);
			unsetenv("CSG_CONV_DIR");
			int dn = open("/dev/null", O_WRONLY);
			if (dn >= 0) {
				dup2(dn, STDOUT_FILENO);
				dup2(dn, STDERR_FILENO);
				close(dn);
			}
			char *argv86[6] = {"csg_orch_daemon", "--bind", "127.0.0.1", "--port", port86_str, NULL};
			_exit(csg_orch_daemon_main(5, argv86));
		}

		int ready86 = 0;
		for (int i = 0; i < 120; i++) {
			if (http_get_local(port86, "/health", resp, sizeof(resp)) == 200) {
				ready86 = 1;
				break;
			}
			struct timespec ts = {0, 50000000};
			nanosleep(&ts, NULL);
		}
		assert(ready86 == 1);

		/* Build protobuf3 GetCascadeTrajectoryRequest { #1 cascade_id } */
		uint8_t traj_req[128];
		csg_pb_writer_t rw;
		csg_pb_writer_init(&rw, traj_req, sizeof(traj_req));
		assert(csg_pb_write_string(&rw, 1u, cid));

		static char raw_resp86[65536];
		size_t raw_rlen86 = 0u;
		assert(http_req_local_bin(
			port86, "POST",
			"/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
			NULL,
			"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/proto\r\nConnect-Protocol-Version: 1\r\n",
			(const char *)traj_req, rw.pos,
			raw_resp86, sizeof(raw_resp86), &raw_rlen86
		) == 200);
		assert(strstr(raw_resp86, "Content-Encoding: knwp2") == NULL);
		const char *hdr_end1 = strstr(raw_resp86, "\r\n\r\n");
		assert(hdr_end1 != NULL);
		const uint8_t *pb_body1 = (const uint8_t *)(hdr_end1 + 4);
		size_t pb_len1 = raw_rlen86 - (size_t)(pb_body1 - (const uint8_t *)raw_resp86);
		assert(pb_len1 > 0u);

		/* Verify real trajectory_id, num_total_steps == 4, and capped metadata <= 5 */
		uint32_t num_total_steps = 0u;
		uint32_t gen_meta_cnt = 0u;
		uint32_t exec_meta_cnt = 0u;
		char got_tid[128] = "";
		{
			csg_pb_reader_t r;
			csg_pb_reader_init(&r, pb_body1, pb_len1);
			while (r.pos < r.len) {
				uint32_t f = 0u;
				csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
				assert(csg_pb_read_tag(&r, &f, &wt));
				if (f == 1u && wt == CSG_PB_WIRE_LEN) {
					const uint8_t *sub = NULL;
					size_t slen = 0u;
					assert(csg_pb_read_bytes(&r, &sub, &slen));
					csg_pb_reader_t tr;
					csg_pb_reader_init(&tr, sub, slen);
					while (tr.pos < tr.len) {
						uint32_t tf = 0u;
						csg_pb_wire_type_t twt = CSG_PB_WIRE_VARINT;
						assert(csg_pb_read_tag(&tr, &tf, &twt));
						if (twt == CSG_PB_WIRE_LEN) {
							const uint8_t *b = NULL;
							size_t bl = 0u;
							assert(csg_pb_read_bytes(&tr, &b, &bl));
							if (tf == 1u && bl < sizeof(got_tid)) {
								memcpy(got_tid, b, bl);
								got_tid[bl] = '\0';
							} else if (tf == 5u) {
								gen_meta_cnt++;
							} else if (tf == 6u) {
								exec_meta_cnt++;
							}
						} else if (twt == CSG_PB_WIRE_VARINT) {
							uint64_t v = 0u;
							assert(csg_pb_read_varint(&tr, &v));
						} else {
							assert(0);
						}
					}
				} else if (f == 3u && wt == CSG_PB_WIRE_VARINT) {
					uint64_t v = 0u;
					assert(csg_pb_read_varint(&r, &v));
					num_total_steps = (uint32_t)v;
				} else if (wt == CSG_PB_WIRE_VARINT) {
					uint64_t v = 0u;
					assert(csg_pb_read_varint(&r, &v));
				} else {
					assert(0);
				}
			}
		}
		assert(strcmp(got_tid, "traj-w86-real-id") == 0);
		assert(num_total_steps == 4u);
		assert(gen_meta_cnt == 5u);
		assert(exec_meta_cnt == 5u);

		/* Verify Accept-Encoding: knwp2 -> Content-Encoding: knwp2 and byte-exact decompress */
		static char comp_resp86[65536];
		size_t comp_rlen86 = 0u;
		assert(http_req_local_bin(
			port86, "POST",
			"/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
			NULL,
			"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/proto\r\nConnect-Protocol-Version: 1\r\nAccept-Encoding: knwp2\r\n",
			(const char *)traj_req, rw.pos,
			comp_resp86, sizeof(comp_resp86), &comp_rlen86
		) == 200);
		assert(strstr(comp_resp86, "Content-Encoding: knwp2") != NULL);
		const char *hdr_end2 = strstr(comp_resp86, "\r\n\r\n");
		assert(hdr_end2 != NULL);
		const uint8_t *comp_body2 = (const uint8_t *)(hdr_end2 + 4);
		size_t comp_len2 = comp_rlen86 - (size_t)(comp_body2 - (const uint8_t *)comp_resp86);
		assert(csg_knwp2_blob_is_compressed(comp_body2, comp_len2));
		uint8_t dec_body2[65536];
		size_t dec_len2 = 0u;
		assert(csg_knwp2_blob_decompress(comp_body2, comp_len2, dec_body2, sizeof(dec_body2), &dec_len2) == 0);
		assert(dec_len2 == pb_len1);
		assert(memcmp(dec_body2, pb_body1, pb_len1) == 0);

		/* Verify GetCascadeTrajectorySteps transparently decompresses K2B1 step_payload */
		uint8_t steps_req[128];
		csg_pb_writer_t srw;
		csg_pb_writer_init(&srw, steps_req, sizeof(steps_req));
		assert(csg_pb_write_string(&srw, 1u, cid));
		assert(csg_pb_write_uint32(&srw, 3u, 10u));
		size_t steps_rlen = 0u;
		assert(http_req_local_bin(
			port86, "POST",
			"/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",
			NULL,
			"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/proto\r\nConnect-Protocol-Version: 1\r\nAccept-Encoding: knwp2\r\n",
			(const char *)steps_req, srw.pos,
			comp_resp86, sizeof(comp_resp86), &steps_rlen
		) == 200);
		assert(strstr(comp_resp86, "Content-Encoding: knwp2") != NULL);
		const char *hdr_end3 = strstr(comp_resp86, "\r\n\r\n");
		assert(hdr_end3 != NULL);
		const uint8_t *comp_body3 = (const uint8_t *)(hdr_end3 + 4);
		size_t comp_len3 = steps_rlen - (size_t)(comp_body3 - (const uint8_t *)comp_resp86);
		uint8_t dec_steps[65536];
		size_t dec_steps_len = 0u;
		assert(csg_knwp2_blob_decompress(comp_body3, comp_len3, dec_steps, sizeof(dec_steps), &dec_steps_len) == 0);
		uint32_t seen_steps = 0u;
		bool matched_decompressed_step = false;
		{
			csg_pb_reader_t r;
			csg_pb_reader_init(&r, dec_steps, dec_steps_len);
			while (r.pos < r.len) {
				uint32_t f = 0u;
				csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
				assert(csg_pb_read_tag(&r, &f, &wt));
				assert(f == 1u && wt == CSG_PB_WIRE_LEN);
				const uint8_t *sub = NULL;
				size_t slen = 0u;
				assert(csg_pb_read_bytes(&r, &sub, &slen));
				seen_steps++;
				csg_pb_reader_t sr;
				csg_pb_reader_init(&sr, sub, slen);
				while (sr.pos < sr.len) {
					uint32_t sf = 0u;
					csg_pb_wire_type_t swt = CSG_PB_WIRE_VARINT;
					assert(csg_pb_read_tag(&sr, &sf, &swt));
					if (swt == CSG_PB_WIRE_LEN) {
						const uint8_t *b = NULL;
						size_t bl = 0u;
						assert(csg_pb_read_bytes(&sr, &b, &bl));
						if (sf == 4u && bl == k_json_len && memcmp(b, k_json_step, k_json_len) == 0) {
							matched_decompressed_step = true;
						}
					} else if (swt == CSG_PB_WIRE_VARINT) {
						uint64_t v = 0u;
						assert(csg_pb_read_varint(&sr, &v));
					} else {
						assert(0);
					}
				}
			}
		}
		assert(seen_steps == 4u);
		assert(matched_decompressed_step);

		/* Verify POST /api/conversations/prune traversal rejection, dry-run, and apply */
		assert(http_req_local(port86, "POST", "/api/conversations/prune", NULL, post_hdrs,
		                      "{\"conversationId\":\"../bad\",\"keep\":5,\"apply\":false}",
		                      resp, sizeof(resp)) == 400);
		assert(http_req_local(port86, "POST", "/api/conversations/prune", NULL, post_hdrs,
		                      "{\"conversationId\":\"w86-test-conv-01\",\"keep\":5,\"apply\":false}",
		                      resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"gen_metadata_count\":12") != NULL);
		assert(strstr(resp, "\"executor_metadata_count\":9") != NULL);
		assert(strstr(resp, "\"deleted\":0") != NULL);

		assert(http_req_local(port86, "POST", "/api/conversations/prune", NULL, post_hdrs,
		                      "{\"conversationId\":\"w86-test-conv-01\",\"keep\":5,\"apply\":true}",
		                      resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"gen_metadata_count\":5") != NULL);
		assert(strstr(resp, "\"executor_metadata_count\":5") != NULL);
		assert(strstr(resp, "\"deleted\":11") != NULL);

		assert(http_req_local(port86, "POST", "/api/conversations/prune", NULL, post_hdrs,
		                      "{\"conversationId\":\"w86-test-conv-01\",\"keep\":5,\"apply\":false}",
		                      resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"gen_metadata_count\":5") != NULL);
		assert(strstr(resp, "\"executor_metadata_count\":5") != NULL);

		/* Verify dead/killed/finished subagents excluded from GetAllCascadeTrajectories and /api/conversations,
		 * while explicit GET /api/conversations/<id> remains readable (200). */
		assert(http_req_local(port86, "POST",
		                      "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",
		                      NULL,
		                      "Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/json\r\nConnect-Protocol-Version: 1\r\n",
		                      "{}", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"w88-parent-01\"") != NULL);
		assert(strstr(resp, "\"w88-sub-live\"") != NULL);
		assert(strstr(resp, "\"w88-sub-killed\"") == NULL);
		assert(strstr(resp, "\"w88-sub-finished\"") == NULL);

		assert(http_req_local_bin(
			port86, "POST",
			"/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",
			NULL,
			"Origin: https://cantseegravity.int.eli.gift\r\nContent-Type: application/proto\r\nConnect-Protocol-Version: 1\r\n",
			NULL, 0u, raw_resp86, sizeof(raw_resp86), &raw_rlen86
		) == 200);
		{
			const char *hdr_p = strstr(raw_resp86, "\r\n\r\n");
			assert(hdr_p != NULL);
			const uint8_t *pb_p = (const uint8_t *)(hdr_p + 4);
			size_t pb_l = raw_rlen86 - (size_t)(pb_p - (const uint8_t *)raw_resp86);
			bool saw_parent = false, saw_live = false, saw_killed = false, saw_fin = false;
			csg_pb_reader_t r;
			csg_pb_reader_init(&r, pb_p, pb_l);
			while (r.pos < r.len) {
				uint32_t f = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
				assert(csg_pb_read_tag(&r, &f, &wt));
				assert(f == 1u && wt == CSG_PB_WIRE_LEN);
				const uint8_t *ep = NULL; size_t el = 0u;
				assert(csg_pb_read_bytes(&r, &ep, &el));
				csg_pb_reader_t er;
				csg_pb_reader_init(&er, ep, el);
				while (er.pos < er.len) {
					uint32_t ef = 0u; csg_pb_wire_type_t ewt = CSG_PB_WIRE_VARINT;
					assert(csg_pb_read_tag(&er, &ef, &ewt));
					assert(ewt == CSG_PB_WIRE_LEN);
					const uint8_t *bp = NULL; size_t bl = 0u;
					assert(csg_pb_read_bytes(&er, &bp, &bl));
					if (ef == 1u) {
						if (bl == 13u && memcmp(bp, "w88-parent-01", 13u) == 0) saw_parent = true;
						if (bl == 12u && memcmp(bp, "w88-sub-live", 12u) == 0) saw_live = true;
						if (bl == 14u && memcmp(bp, "w88-sub-killed", 14u) == 0) saw_killed = true;
						if (bl == 16u && memcmp(bp, "w88-sub-finished", 16u) == 0) saw_fin = true;
					}
				}
			}
			assert(saw_parent && saw_live && !saw_killed && !saw_fin);
		}

		assert(http_get_local(port86, "/api/conversations?limit=60", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"w88-parent-01\"") != NULL);
		assert(strstr(resp, "\"w88-sub-killed\"") == NULL);
		assert(strstr(resp, "\"w88-sub-finished\"") == NULL);
		assert(strstr(resp, "\"w88-sub-live\"") == NULL);

		assert(http_get_local(port86, "/api/conversations/w88-sub-killed", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"w88-sub-killed\"") != NULL);
		assert(http_get_local(port86, "/api/conversations/w88-sub-finished", resp, sizeof(resp)) == 200);
		assert(strstr(resp, "\"w88-sub-finished\"") != NULL);

		kill(pid86, SIGTERM);
		int st86 = 0;
		assert(waitpid_bounded(pid86, &st86, 3000));
		(void)unlink(sum_db_path);
		(void)unlink(db_path);
		(void)rmdir(dir_c);
		(void)rmdir(dir_a);
		(void)rmdir(dir_g);
		(void)rmdir(tmp_home);
	}

	kill(child, SIGTERM);
	int st = 0;
	waitpid(child, &st, 0);
	unlink(ov_test_path);
	unlink(prov_test_path);
	unlink(cred_test_path);
	unlink(prompt_test_path);
	unlink(jails_test_path);

	printf("PASS test_orch_daemon files=200 file=200 traversal=403 sensitive=403 missing=404 token=401 snapshot=200 sse_subagents=ok sec_hardening=ok conv_mutations=ok wave41_git_revert_feedback=ok plugin_assets=ok wave63_owner_auth=ok wave67_qr_bridge=ok wave82_ls_cli_lock=ok wave85_cli_https_sidecars=ok wave86_sqlite_knwp2_prune=ok wave87_real_sse_loop=ok\n");
	return 0;
}
