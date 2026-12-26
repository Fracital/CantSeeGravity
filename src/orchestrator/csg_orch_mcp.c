#define _POSIX_C_SOURCE 200809L

#include "orchestrator/csg_orch_mcp.h"

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

static void mcp_copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) { dst[0] = '\0'; return; }
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	if (n > 0u) memcpy(dst, src, n);
	dst[n] = '\0';
}

static size_t mcp_json_escape_str(const char *src, char *dst, size_t cap) {
	if (!dst || cap == 0u) return 0u;
	if (!src) { dst[0] = '\0'; return 0u; }
	size_t w = 0u;
	for (const unsigned char *p = (const unsigned char *)src; *p && w + 7u < cap; p++) {
		unsigned char c = *p;
		if (c == '"' || c == '\\') {
			dst[w++] = '\\';
			dst[w++] = (char)c;
		} else if (c == '\b') {
			dst[w++] = '\\';
			dst[w++] = 'b';
		} else if (c == '\f') {
			dst[w++] = '\\';
			dst[w++] = 'f';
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
	dst[w] = '\0';
	return w;
}

static bool mcp_sanitize_json_object(const char *src, char *dst, size_t cap) {
	if (!dst || cap < 3u) return false;
	if (!src || src[0] == '\0') {
		dst[0] = '{';
		dst[1] = '}';
		dst[2] = '\0';
		return true;
	}
	/* Reject raw newlines/control chars that could inject extra JSON-RPC stdio frames */
	const char *p = src;
	while (*p == ' ' || *p == '\t') p++;
	if (*p != '{') return false;
	size_t w = 0u;
	bool in_str = false;
	for (; *p && w + 1u < cap; p++) {
		unsigned char c = (unsigned char)*p;
		if (c == '\r' || c == '\n') {
			if (in_str) return false;
			dst[w++] = ' ';
			continue;
		}
		if (c < 0x20u && c != '\t') return false;
		if (in_str) {
			if (c == '\\' && p[1]) {
				if (w + 2u >= cap) return false;
				dst[w++] = *p++;
				dst[w++] = *p;
				continue;
			}
			if (c == '"') in_str = false;
		} else if (c == '"') {
			in_str = true;
		}
		dst[w++] = (char)c;
	}
	if (*p != '\0' || in_str) return false;
	dst[w] = '\0';
	return true;
}

static bool write_all(int fd, const char *buf, size_t len) {
	size_t off = 0u;
	while (off < len) {
		ssize_t w = write(fd, buf + off, len - off);
		if (w < 0) {
			if (errno == EINTR) continue;
			return false;
		}
		off += (size_t)w;
	}
	return true;
}

static bool read_line_timeout(int fd, char *out, size_t cap, int timeout_ms) {
	if (!out || cap < 2u || fd < 0) return false;
	size_t pos = 0u;
	for (;;) {
		struct pollfd pfd;
		pfd.fd = fd;
		pfd.events = POLLIN;
		pfd.revents = 0;
		int pr = poll(&pfd, 1, timeout_ms);
		if (pr <= 0) return false;
		char c = 0;
		ssize_t r = read(fd, &c, 1);
		if (r <= 0) {
			if (r < 0 && errno == EINTR) continue;
			return pos > 0u;
		}
		if (c == '\n') {
			out[pos] = '\0';
			return true;
		}
		if (c != '\r' && pos + 1u < cap) {
			out[pos++] = c;
		}
	}
}

/* Extract a JSON string value for key (handles \" and \\ escapes, zero alloc) */
static bool json_extract_string(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap == 0u) return false;
	out[0] = '\0';

	char needle[96];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\":", key);
	if (nlen <= 0 || (size_t)nlen >= sizeof(needle)) return false;

	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t') p++;
	if (*p != '"') return false;
	p++;

	size_t w = 0u;
	while (*p && *p != '"') {
		char ch = *p++;
		if (ch == '\\' && *p) {
			char esc = *p++;
			if (esc == 'n') ch = '\n';
			else if (esc == 'r') ch = '\r';
			else if (esc == 't') ch = '\t';
			else ch = esc;
		}
		if (w + 1u < cap) out[w++] = ch;
	}
	out[w] = '\0';
	return *p == '"';
}

void csg_mcp_client_init(csg_mcp_client_t *m) {
	if (!m) return;
	memset(m, 0, sizeof(*m));
	m->pid = -1;
	m->fd_to_child = -1;
	m->fd_from_child = -1;
	m->next_id = 1u;
}

bool csg_mcp_client_connect(csg_mcp_client_t *m, const char *mcp_bin) {
	if (!m || !mcp_bin || mcp_bin[0] == '\0') return false;
	if (m->connected) return true;

	int in_pipe[2] = { -1, -1 };
	int out_pipe[2] = { -1, -1 };
	if (pipe(in_pipe) != 0) return false;
	if (pipe(out_pipe) != 0) {
		close(in_pipe[0]);
		close(in_pipe[1]);
		return false;
	}

	pid_t pid = fork();
	if (pid < 0) {
		close(in_pipe[0]); close(in_pipe[1]);
		close(out_pipe[0]); close(out_pipe[1]);
		return false;
	}

	if (pid == 0) {
		dup2(in_pipe[0], STDIN_FILENO);
		dup2(out_pipe[1], STDOUT_FILENO);
		int devnull = open("/dev/null", O_WRONLY);
		if (devnull >= 0) {
			dup2(devnull, STDERR_FILENO);
			close(devnull);
		}
		close(in_pipe[0]); close(in_pipe[1]);
		close(out_pipe[0]); close(out_pipe[1]);

		char *argv_exec[2];
		argv_exec[0] = (char *)mcp_bin;
		argv_exec[1] = NULL;
		execv(mcp_bin, argv_exec);
		_exit(127);
	}

	close(in_pipe[0]);
	close(out_pipe[1]);
	m->pid = (int)pid;
	m->fd_to_child = in_pipe[1];
	m->fd_from_child = out_pipe[0];

	/* 1. JSON-RPC initialize */
	char init_req[256];
	uint32_t id = m->next_id++;
	int len = snprintf(
		init_req, sizeof(init_req),
		"{\"jsonrpc\":\"2.0\",\"id\":%u,\"method\":\"initialize\","
		"\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},"
		"\"clientInfo\":{\"name\":\"cantseegravity-orchestrator\",\"version\":\"1.0.0\"}}}\n",
		id
	);
	if (len <= 0 || !write_all(m->fd_to_child, init_req, (size_t)len)) {
		csg_mcp_client_disconnect(m);
		return false;
	}

	if (!read_line_timeout(m->fd_from_child, m->line_buf, sizeof(m->line_buf), 5000)) {
		csg_mcp_client_disconnect(m);
		return false;
	}

	const char *sinfo = strstr(m->line_buf, "\"serverInfo\"");
	if (sinfo) {
		json_extract_string(sinfo, "name", m->server_name, sizeof(m->server_name));
		json_extract_string(sinfo, "version", m->server_version, sizeof(m->server_version));
	}

	/* 2. notifications/initialized */
	static const char k_notif[] = "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\",\"params\":{}}\n";
	if (!write_all(m->fd_to_child, k_notif, sizeof(k_notif) - 1u)) {
		csg_mcp_client_disconnect(m);
		return false;
	}

	m->connected = true;
	return true;
}

bool csg_mcp_client_list_tools(csg_mcp_client_t *m) {
	if (!m || !m->connected) return false;
	m->tool_count = 0u;

	char req[128];
	uint32_t id = m->next_id++;
	int len = snprintf(req, sizeof(req),
	                   "{\"jsonrpc\":\"2.0\",\"id\":%u,\"method\":\"tools/list\",\"params\":{}}\n",
	                   id);
	if (len <= 0 || !write_all(m->fd_to_child, req, (size_t)len)) return false;
	if (!read_line_timeout(m->fd_from_child, m->line_buf, sizeof(m->line_buf), 5000)) return false;

	/* Parse top-level tool entries inside "tools":[{ "name":"...", "description":... }] */
	const char *p = strstr(m->line_buf, "\"tools\"");
	if (!p) return false;
	p = strchr(p, '[');
	if (!p) return false;
	p++;

	int depth = 0;
	bool in_str = false;
	while (*p && m->tool_count < CSG_MCP_MAX_TOOLS) {
		char ch = *p;
		if (in_str) {
			if (ch == '\\' && p[1]) { p += 2; continue; }
			if (ch == '"') in_str = false;
			p++;
			continue;
		}
		if (ch == '"') {
			if (depth == 1 && strncmp(p, "\"name\"", 6) == 0) {
				char tname[CSG_MCP_TOOL_NAME_MAX];
				if (json_extract_string(p, "name", tname, sizeof(tname)) && tname[0] != '\0') {
					mcp_copy_str(m->tools[m->tool_count].name,
					             sizeof(m->tools[m->tool_count].name), tname);
					m->tool_count++;
				}
			}
			in_str = true;
			p++;
			continue;
		}
		if (ch == '{') depth++;
		else if (ch == '}') depth--;
		else if (ch == ']' && depth == 0) break;
		p++;
	}

	return m->tool_count > 0u;
}

bool csg_mcp_client_has_tool(const csg_mcp_client_t *m, const char *tool_name) {
	if (!m || !tool_name || tool_name[0] == '\0') return false;
	for (uint32_t i = 0u; i < m->tool_count; i++) {
		if (strcmp(m->tools[i].name, tool_name) == 0) return true;
	}
	return false;
}

bool csg_mcp_client_call_tool(
	csg_mcp_client_t *m,
	const char *tool_name,
	const char *arguments_json,
	char *result_out,
	size_t result_cap,
	char *raw_json_out,
	size_t raw_json_cap
) {
	if (!m || !m->connected || !tool_name || tool_name[0] == '\0') return false;
	char etool[256];
	mcp_json_escape_str(tool_name, etool, sizeof(etool));
	char safe_args[768];
	if (!mcp_sanitize_json_object(arguments_json, safe_args, sizeof(safe_args))) {
		m->calls_failed++;
		return false;
	}

	char req[1280];
	uint32_t id = m->next_id++;
	int len = snprintf(
		req, sizeof(req),
		"{\"jsonrpc\":\"2.0\",\"id\":%u,\"method\":\"tools/call\","
		"\"params\":{\"name\":\"%s\",\"arguments\":%s}}\n",
		id, etool, safe_args
	);
	if (len <= 0 || (size_t)len >= sizeof(req)) {
		m->calls_failed++;
		return false;
	}

	if (!write_all(m->fd_to_child, req, (size_t)len)) {
		m->calls_failed++;
		return false;
	}
	if (!read_line_timeout(m->fd_from_child, m->line_buf, sizeof(m->line_buf), 10000)) {
		m->calls_failed++;
		return false;
	}

	if (raw_json_out && raw_json_cap > 0u) {
		mcp_copy_str(raw_json_out, raw_json_cap, m->line_buf);
	}

	if (strstr(m->line_buf, "\"error\"") != NULL && strstr(m->line_buf, "\"result\"") == NULL) {
		m->calls_failed++;
		if (result_out && result_cap > 0u) {
			mcp_copy_str(result_out, result_cap, m->line_buf);
		}
		return false;
	}

	m->calls_completed++;
	if (result_out && result_cap > 0u) {
		const char *content = strstr(m->line_buf, "\"content\"");
		if (!content || !json_extract_string(content, "text", result_out, result_cap)) {
			mcp_copy_str(result_out, result_cap, m->line_buf);
		}
	}
	return true;
}

void csg_mcp_client_disconnect(csg_mcp_client_t *m) {
	if (!m) return;
	if (m->fd_to_child >= 0) {
		close(m->fd_to_child);
		m->fd_to_child = -1;
	}
	if (m->fd_from_child >= 0) {
		close(m->fd_from_child);
		m->fd_from_child = -1;
	}
	if (m->pid > 0) {
		int status = 0;
		pid_t w = waitpid((pid_t)m->pid, &status, WNOHANG);
		if (w == 0) {
			kill((pid_t)m->pid, SIGTERM);
			waitpid((pid_t)m->pid, &status, 0);
		}
		m->pid = -1;
	}
	m->connected = false;
}

bool csg_orch_mcp_tool_exec(
	uint8_t provider_id,
	const csg_orch_native_tool_t *native_call,
	char *result_out,
	size_t result_cap,
	void *user_data
) {
	(void)provider_id;
	csg_mcp_client_t *m = (csg_mcp_client_t *)user_data;
	if (!m || !m->connected || !native_call) return false;

	/* Convention: first_param_key = MCP tool name (e.g. "hw_ci"), first_param_val = JSON args */
	const char *tool_name = native_call->has_param && native_call->first_param_key[0] != '\0'
		? native_call->first_param_key
		: native_call->name;
	const char *args_json = native_call->has_param && native_call->first_param_val[0] == '{'
		? native_call->first_param_val
		: "{}";

	return csg_mcp_client_call_tool(m, tool_name, args_json, result_out, result_cap, NULL, 0u);
}
