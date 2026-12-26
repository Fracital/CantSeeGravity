#define _POSIX_C_SOURCE 200809L

#include "infra/csg_device_trust.h"
#include "infra/csg_infra_rpc.h"
#include "infra/csg_infra_runtime.h"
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

static void json_escape_copy(char *dst, size_t dst_cap, const char *src) {
    if (!dst || dst_cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t o = 0u;
    for (const unsigned char *p = (const unsigned char *)src; *p && o + 2u < dst_cap; ++p) {
        unsigned char c = *p;
        if (c == '"' || c == '\\') {
            if (o + 2u >= dst_cap) break;
            dst[o++] = '\\';
            dst[o++] = (char)c;
        } else if (c == '\n') {
            if (o + 2u >= dst_cap) break;
            dst[o++] = '\\';
            dst[o++] = 'n';
        } else if (c == '\r') {
            if (o + 2u >= dst_cap) break;
            dst[o++] = '\\';
            dst[o++] = 'r';
        } else if (c == '\t') {
            if (o + 2u >= dst_cap) break;
            dst[o++] = '\\';
            dst[o++] = 't';
        } else if (c < 0x20u) {
            if (o + 6u >= dst_cap) break;
            int w = snprintf(dst + o, dst_cap - o, "\\u%04x", (unsigned)c);
            if (w > 0) o += (size_t)w;
        } else {
            dst[o++] = (char)c;
        }
    }
    dst[o] = '\0';
}

static bool json_get_str(const char *json, const char *key, char *out, size_t cap) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) return false;
    p += strlen(pat);
    while (*p == ' ' || *p == '\t' || *p == ':') p++;
    if (*p != '"') return false;
    p++;
    size_t i = 0;
    while (*p && *p != '"' && i + 1u < cap) {
        if (*p == '\\' && p[1]) p++;
        out[i++] = *p++;
    }
    out[i] = '\0';
    return i > 0;
}

static bool json_get_obj(const char *json, const char *key, char *out, size_t cap) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) {
        snprintf(out, cap, "{}");
        return true;
    }
    p += strlen(pat);
    while (*p == ' ' || *p == '\t' || *p == ':') p++;
    if (*p != '{') {
        snprintf(out, cap, "{}");
        return true;
    }
    int depth = 0;
    bool in_str = false;
    size_t i = 0;
    while (*p && i + 1u < cap) {
        char c = *p++;
        out[i++] = c;
        if (c == '"' && (i < 2 || out[i - 2] != '\\')) in_str = !in_str;
        if (!in_str) {
            if (c == '{') depth++;
            else if (c == '}') {
                depth--;
                if (depth == 0) break;
            }
        }
    }
    out[i] = '\0';
    return i > 0;
}

static void send_http(int fd, int status, const char *status_text, const char *body) {
    size_t blen = body ? strlen(body) : 0u;
    char hdr[512];
    int hlen = snprintf(hdr, sizeof(hdr),
                        "HTTP/1.1 %d %s\r\n"
                        "Content-Type: application/json; charset=utf-8\r\n"
                        "Content-Length: %zu\r\n"
                        "Cache-Control: no-store\r\n"
                        "X-Content-Type-Options: nosniff\r\n"
                        "Connection: close\r\n\r\n",
                        status, status_text, blen);
    if (hlen > 0) (void)write(fd, hdr, (size_t)hlen);
    if (blen > 0) (void)write(fd, body, blen);
}

static void handle_client(int fd, csg_mcp_client_t *mcp, const csg_infra_runtime_t *rt) {
    char req[8192];
    ssize_t n = read(fd, req, sizeof(req) - 1u);
    if (n <= 0) return;
    req[n] = '\0';

    char method[16] = {0};
    char path[256] = {0};
    if (sscanf(req, "%15s %255s", method, path) != 2) {
        send_http(fd, 400, "Bad Request", "{\"ok\":false,\"error\":\"bad request\"}");
        return;
    }

    /* Security gate: reject ?token= in URL outright */
    if (strstr(path, "token=") != NULL) {
        send_http(fd, 401, "Unauthorized",
                  "{\"ok\":false,\"error\":\"query string tokens rejected\"}");
        return;
    }

    char *q = strchr(path, '?');
    if (q) *q = '\0';

    const char *body = strstr(req, "\r\n\r\n");
    body = body ? body + 4 : "";

    if ((strcmp(path, "/") == 0 || strcmp(path, "/health") == 0 ||
         strcmp(path, "/v1/remote/health") == 0) &&
        (strcmp(method, "GET") == 0 || strcmp(method, "HEAD") == 0)) {
        char esc_srv[160];
        json_escape_copy(esc_srv, sizeof(esc_srv),
                         mcp->server_name[0] ? mcp->server_name : "holywisp-mcp");
        char out[512];
        snprintf(out, sizeof(out),
                 "{\"ok\":true,\"service\":\"cantseegravity-devbox-bridge\","
                 "\"standalone\":true,\"upstream_antigravity_required\":false,"
                 "\"mcp_server\":\"%s\",\"mcp_tools\":%u,\"rpc_routes\":%zu}",
                 esc_srv,
                 (unsigned)mcp->tool_count,
                 csg_infra_rpc_route_count());
        send_http(fd, 200, "OK", strcmp(method, "HEAD") == 0 ? "" : out);
        return;
    }

    if (strcmp(path, "/api/mcp/holywisp/tools") == 0 && strcmp(method, "GET") == 0) {
        char esc_srv[160];
        json_escape_copy(esc_srv, sizeof(esc_srv), mcp->server_name);
        char out[4096];
        size_t pos = (size_t)snprintf(out, sizeof(out),
                                      "{\"ok\":true,\"server\":\"%s\",\"count\":%u,\"tools\":[",
                                      esc_srv, (unsigned)mcp->tool_count);
        for (size_t i = 0; i < mcp->tool_count && i < 64u; ++i) {
            char esc_tool[160];
            json_escape_copy(esc_tool, sizeof(esc_tool), mcp->tools[i].name);
            int w = snprintf(out + pos, sizeof(out) - pos, "%s\"%s\"",
                             i > 0 ? "," : "", esc_tool);
            if (w > 0 && pos + (size_t)w < sizeof(out) - 16u) pos += (size_t)w;
        }
        snprintf(out + pos, sizeof(out) - pos, "]}");
        send_http(fd, 200, "OK", out);
        return;
    }

    if (strcmp(path, "/api/mcp/holywisp/call") == 0 && strcmp(method, "POST") == 0) {
        char tool[128] = {0};
        char args[1024] = {0};
        if (!json_get_str(body, "tool", tool, sizeof(tool))) {
            send_http(fd, 400, "Bad Request", "{\"ok\":false,\"error\":\"missing tool\"}");
            return;
        }
        json_get_obj(body, "arguments", args, sizeof(args));
        char result_text[4096];
        result_text[0] = '\0';
        if (!csg_mcp_client_call_tool(mcp, tool, args, result_text, sizeof(result_text), NULL, 0u)) {
            send_http(fd, 502, "Bad Gateway", "{\"ok\":false,\"error\":\"mcp call failed\"}");
            return;
        }
        char esc_tool[256];
        json_escape_copy(esc_tool, sizeof(esc_tool), tool);
        char out[4608];
        if (result_text[0] == '{' || result_text[0] == '[') {
            snprintf(out, sizeof(out),
                     "{\"ok\":true,\"tool\":\"%s\",\"result\":%s}",
                     esc_tool, result_text);
        } else {
            char esc_res[2048];
            json_escape_copy(esc_res, sizeof(esc_res), result_text[0] ? result_text : "ok");
            snprintf(out, sizeof(out),
                     "{\"ok\":true,\"tool\":\"%s\",\"result\":\"%s\"}",
                     esc_tool, esc_res);
        }
        send_http(fd, 200, "OK", out);
        return;
    }

    (void)rt;
    send_http(fd, 404, "Not Found", "{\"ok\":false,\"error\":\"not found\"}");
}

int main(int argc, char **argv) {
    uint16_t port = 3000u;
    const char *bind_ip = "127.0.0.1";
    if (argc > 1) port = (uint16_t)atoi(argv[1]);
    (void)bind_ip;

    signal(SIGINT, on_sig);
    signal(SIGTERM, on_sig);
    signal(SIGPIPE, SIG_IGN);

    csg_infra_runtime_t rt;
    csg_infra_runtime_init(&rt, "Antigravity");

    csg_mcp_client_t mcp;
    const char *mcp_bin = getenv("CSG_HOLYWISP_MCP_BIN");
    if (!mcp_bin || !mcp_bin[0]) mcp_bin = "/home/dev/.local/bin/holywisp-mcp";
    if (!csg_mcp_client_connect(&mcp, mcp_bin)) {
        fprintf(stderr, "[csg_devbox_bridge] failed to spawn %s\n", mcp_bin);
        return 1;
    }
    size_t ntools = csg_mcp_client_list_tools(&mcp);

    int sfd = socket(AF_INET, SOCK_STREAM, 0);
    if (sfd < 0) {
        perror("socket");
        csg_mcp_client_disconnect(&mcp);
        return 1;
    }
    int one = 1;
    (void)setsockopt(sfd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    /* Security invariant: bind strictly to loopback 127.0.0.1 (INADDR_LOOPBACK). */
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(sfd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        perror("bind");
        close(sfd);
        csg_mcp_client_disconnect(&mcp);
        return 1;
    }
    if (listen(sfd, 32) != 0) {
        perror("listen");
        close(sfd);
        csg_mcp_client_disconnect(&mcp);
        return 1;
    }

    fprintf(stdout,
            "[csg_devbox_bridge] listening on %s:%u (mcp=%s tools=%zu standalone=true)\n",
            bind_ip, (unsigned)port, mcp.server_name, ntools);
    fflush(stdout);

    while (!g_stop) {
        int cfd = accept(sfd, NULL, NULL);
        if (cfd < 0) {
            if (errno == EINTR) continue;
            break;
        }
        handle_client(cfd, &mcp, &rt);
        close(cfd);
    }

    close(sfd);
    csg_mcp_client_disconnect(&mcp);
    return 0;
}
