#define _POSIX_C_SOURCE 200809L

/*
 * Standalone CantSeeGravity C11 Orchestrator + holyWisp MCP HTTP Daemon.
 *
 * Closes Gap A (/api/mcp/holywisp/call + /api/mcp/holywisp/tools) and Gap C
 * (https://cantseegravity.env.int.eli.gift/ upstream on devbox :3000) with
 * zero upstream Antigravity runtime dependencies, zero npm/Node, zero heap
 * allocations on the hot path, and zero idle timers.
 *
 * Security:
 *   - Rejects ?token= query parameters with 401 Unauthorized.
 *   - Never logs cookies, tokens, or secrets.
 *   - Spawns /home/dev/.local/bin/holywisp-mcp directly over stdio pipes.
 *
 * Endpoints:
 *   GET  /health                       -> 200 JSON (server, tools, calls, ok)
 *   GET  /api/mcp/holywisp/tools       -> 200 JSON list of live holyWisp MCP tools
 *   POST /api/mcp/holywisp/call        -> 200 JSON live MCP tool result ({"name":...,"arguments":...})
 *   POST /exa.language_server_pb.LanguageServerService/<Method> -> ConnectRPC protobuf3
 *   GET  /                             -> 200 JSON devbox orchestrator readiness
 */

#include "orchestrator/csg_orch_connectrpc.h"
#include "orchestrator/csg_orch_ls_batch1.h"
#include "orchestrator/csg_orch_mcp.h"

#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <signal.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static volatile sig_atomic_t g_stop = 0;

static void on_sig(int sig) {
	(void)sig;
	g_stop = 1;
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

static void send_http(
	int fd,
	int code,
	const char *status_text,
	const char *content_type,
	const uint8_t *body,
	size_t body_len
) {
	char hdr[512];
	int hlen = snprintf(
		hdr, sizeof(hdr),
		"HTTP/1.1 %d %s\r\n"
		"Content-Type: %s\r\n"
		"Content-Length: %zu\r\n"
		"Cache-Control: no-store\r\n"
		"Connection: close\r\n"
		"\r\n",
		code, status_text, content_type, body_len
	);
	if (hlen > 0) {
		send_all(fd, (const uint8_t *)hdr, (size_t)hlen);
		if (body && body_len > 0u) {
			send_all(fd, body, body_len);
		}
	}
}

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
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t' || *p == ':') p++;
	if (*p != '"') return false;
	p++;
	size_t w = 0u;
	while (*p && *p != '"') {
		char c = *p++;
		if (c == '\\' && *p) c = *p++;
		if (w + 1u < cap) out[w++] = c;
	}
	out[w] = '\0';
	return *p == '"';
}

/* Extract a JSON object value for key (e.g. "arguments":{...}) */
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
	size_t w = 0u;
	for (const char *p = src ? src : ""; *p && w + 2u < cap; p++) {
		unsigned char c = (unsigned char)*p;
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
		} else if (c >= 0x20u) {
			dst[w++] = (char)c;
		}
	}
	if (cap > 0u) dst[w] = '\0';
	return w;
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

int main(int argc, char **argv) {
	const char *bind_host = "127.0.0.1";
	uint16_t port = 3000u;
	const char *mcp_bin = "/home/dev/.local/bin/holywisp-mcp";

	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--bind") == 0 && i + 1 < argc) bind_host = argv[++i];
		else if (strcmp(argv[i], "--port") == 0 && i + 1 < argc) port = (uint16_t)atoi(argv[++i]);
		else if (strcmp(argv[i], "--mcp-bin") == 0 && i + 1 < argc) mcp_bin = argv[++i];
	}

	signal(SIGINT, on_sig);
	signal(SIGTERM, on_sig);
	signal(SIGPIPE, SIG_IGN);

	/* Static zero-alloc state for MCP, CSG1 transport pair, orchestrator, ConnectRPC */
	static csg_mcp_client_t mcp;
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe_mem;
	static csg_orch_client_t orch_cli;
	static csg_orch_server_t orch_srv;
	static csg_orch_rpc_ctx_t rpc_ctx;
	static csg_ls_rpc_ctx_t ls_ctx;

	csg_mcp_client_init(&mcp);
	bool mcp_ok = csg_mcp_client_connect(&mcp, mcp_bin);
	if (mcp_ok) {
		csg_mcp_client_list_tools(&mcp);
	}

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe_mem);
	csg_transport_connect(&t_cli, &pipe_mem.addr_b);
	uint64_t ms = 1000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	csg_orch_client_init(&orch_cli, &t_cli, NULL, NULL);
	csg_orch_server_init(&orch_srv, &t_srv, NULL, NULL, csg_orch_mcp_tool_exec, &mcp);
	csg_orch_rpc_ctx_init(&rpc_ctx, &orch_srv, &orch_cli);
	csg_ls_rpc_ctx_init(&ls_ctx, NULL, 0);
	csg_orch_rpc_set_ls_batch_delegate(&rpc_ctx, ls_batch_delegate_cb, &ls_ctx);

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
	if (listen(lfd, 32) != 0) {
		perror("listen");
		close(lfd);
		return 1;
	}

	fprintf(stderr,
	        "csg_orch_daemon listening on %s:%u mcp=%s/%s tools=%u connectrpc=307\n",
	        bind_host, (unsigned)port,
	        mcp_ok ? mcp.server_name : "offline",
	        mcp_ok ? mcp.server_version : "0",
	        mcp.tool_count);
	fflush(stderr);

	static char req_buf[16384];
	static char out_buf[32768];
	static char tool_res[4096];
	static char escaped_res[8192];
	static uint8_t rpc_resp[8192];

	while (!g_stop) {
		int cfd = accept(lfd, NULL, NULL);
		if (cfd < 0) {
			if (errno == EINTR) continue;
			break;
		}

		ssize_t n = recv(cfd, req_buf, sizeof(req_buf) - 1u, 0);
		if (n <= 0) {
			close(cfd);
			continue;
		}
		req_buf[n] = '\0';

		char method[16] = "";
		char raw_path[256] = "";
		if (sscanf(req_buf, "%15s %255s", method, raw_path) != 2) {
			send_json(cfd, 400, "Bad Request", "{\"ok\":false,\"error\":\"bad_request\"}");
			close(cfd);
			continue;
		}

		/* Security gate: reject ?token= query parameters */
		char *q = strchr(raw_path, '?');
		if (q) {
			if (strstr(q, "token=") != NULL) {
				send_json(cfd, 401, "Unauthorized",
				          "{\"ok\":false,\"error\":\"query_token_rejected\"}");
				close(cfd);
				continue;
			}
			*q = '\0';
		}

		const char *body = strstr(req_buf, "\r\n\r\n");
		size_t body_len = 0u;
		if (body) {
			body += 4;
			body_len = (size_t)((req_buf + n) - body);
		} else {
			body = "";
		}

		if (strcmp(method, "GET") == 0 &&
		    (strcmp(raw_path, "/") == 0 || strcmp(raw_path, "/health") == 0)) {
			snprintf(out_buf, sizeof(out_buf),
			         "{\"ok\":true,\"service\":\"csg_orch_daemon\",\"standalone\":true,"
			         "\"upstream_antigravity_deps\":0,\"mcp_connected\":%s,"
			         "\"mcp_server\":\"%s\",\"mcp_version\":\"%s\","
			         "\"mcp_tools\":%u,\"mcp_calls\":%u,\"connectrpc_routes\":307}",
			         mcp.connected ? "true" : "false",
			         mcp.server_name, mcp.server_version,
			         mcp.tool_count, mcp.calls_completed);
			send_json(cfd, 200, "OK", out_buf);
		} else if (strcmp(method, "GET") == 0 && strcmp(raw_path, "/api/mcp/holywisp/tools") == 0) {
			size_t pos = (size_t)snprintf(
				out_buf, sizeof(out_buf),
				"{\"ok\":%s,\"server\":\"%s\",\"version\":\"%s\",\"count\":%u,\"tools\":[",
				mcp.connected ? "true" : "false",
				mcp.server_name, mcp.server_version, mcp.tool_count
			);
			for (uint32_t i = 0u; i < mcp.tool_count && pos + 80u < sizeof(out_buf); i++) {
				pos += (size_t)snprintf(out_buf + pos, sizeof(out_buf) - pos,
				                        "%s\"%s\"", i ? "," : "", mcp.tools[i].name);
			}
			snprintf(out_buf + pos, sizeof(out_buf) - pos, "]}");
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
				snprintf(out_buf, sizeof(out_buf),
				         "{\"ok\":%s,\"tool\":\"%s\",\"result\":\"%s\"}",
				         ok ? "true" : "false", tname, escaped_res);
				send_json(cfd, ok ? 200 : 502, ok ? "OK" : "Bad Gateway", out_buf);
			}
		} else if (strcmp(method, "POST") == 0 &&
		           strncmp(raw_path, "/exa.language_server_pb.LanguageServerService/", 46) == 0) {
			size_t rlen = 0u;
			csg_connect_status_t st = csg_orch_connectrpc_dispatch(
				&rpc_ctx, raw_path,
				(const uint8_t *)body, body_len,
				rpc_resp, sizeof(rpc_resp), &rlen
			);
			send_http(cfd, (int)st, st == CSG_CONNECT_OK ? "OK" : "Error",
			          "application/proto", rpc_resp, rlen);
		} else {
			send_json(cfd, 404, "Not Found", "{\"ok\":false,\"error\":\"not_found\"}");
		}

		close(cfd);
	}

	close(lfd);
	csg_mcp_client_disconnect(&mcp);
	return 0;
}
