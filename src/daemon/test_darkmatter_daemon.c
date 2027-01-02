#define _POSIX_C_SOURCE 200809L

#include "darkmatter_daemon.h"
#include "darkmatter_ipc.h"

#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static void sleep_ms(int ms) {
    struct timespec ts;
    ts.tv_sec = ms / 1000;
    ts.tv_nsec = (long)(ms % 1000) * 1000000L;
    (void)nanosleep(&ts, NULL);
}

static int g_pass = 0;
static int g_fail = 0;

static void check(int cond, const char *label) {
    if (cond) {
        g_pass++;
    } else {
        g_fail++;
        fprintf(stderr, "FAIL: %s\n", label);
    }
}

static int parse_status(const char *resp) {
    int code = 0;
    if (!resp || sscanf(resp, "HTTP/%*d.%*d %d", &code) != 1) return -1;
    return code;
}

static int extract_json_str(const char *json, const char *key, char *out, size_t cap) {
    char pat[80];
    const char *p;
    size_t j = 0u;
    (void)snprintf(pat, sizeof(pat), "\"%s\":\"", key);
    p = strstr(json, pat);
    if (!p) return -1;
    p += strlen(pat);
    while (*p && *p != '"' && j + 1u < cap) {
        out[j++] = *p++;
    }
    if (*p != '"') return -1;
    out[j] = '\0';
    return 0;
}

static int extract_json_int(const char *json, const char *key, long long *out) {
    char pat[80];
    const char *p;
    (void)snprintf(pat, sizeof(pat), "\"%s\":", key);
    p = strstr(json, pat);
    if (!p) return -1;
    p += strlen(pat);
    if (sscanf(p, "%lld", out) != 1) return -1;
    return 0;
}

static int tcp_send_recv(uint16_t port, const char *req, size_t req_len,
                         char *resp, size_t resp_cap, int read_once) {
    struct sockaddr_in addr;
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    size_t sent = 0u;
    size_t total = 0u;

    if (fd < 0) return -1;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        close(fd);
        return -1;
    }
    while (sent < req_len) {
        ssize_t w = send(fd, req + sent, req_len - sent, 0);
        if (w <= 0) {
            if (w < 0 && errno == EINTR) continue;
            close(fd);
            return -1;
        }
        sent += (size_t)w;
    }

    while (total < resp_cap - 1u) {
        struct pollfd pfd;
        ssize_t r;
        pfd.fd = fd;
        pfd.events = POLLIN;
        pfd.revents = 0;
        if (poll(&pfd, 1, 2000) <= 0) break;
        r = recv(fd, resp + total, (resp_cap - 1u) - total, 0);
        if (r < 0) {
            if (errno == EINTR) continue;
            break;
        }
        if (r == 0) break;
        total += (size_t)r;
        if (read_once && strstr(resp, "\n\n") != NULL) break;
    }
    resp[total] = '\0';
    close(fd);
    return (int)total;
}

static int http_req(uint16_t port, const char *raw, char *resp, size_t resp_cap) {
    return tcp_send_recv(port, raw, strlen(raw), resp, resp_cap, 0);
}

/* Mock patched Antigravity hub on ephemeral 127.0.0.1:0 */
static volatile sig_atomic_t g_child_stop = 0;
static void child_on_sig(int sig) {
    (void)sig;
    g_child_stop = 1;
}

static void run_mock_ag_hub(int port_write_fd) {
    struct sockaddr_in addr;
    socklen_t slen = sizeof(addr);
    int yes = 1;
    int lfd = socket(AF_INET, SOCK_STREAM, 0);
    uint16_t port;

    (void)signal(SIGTERM, child_on_sig);
    (void)signal(SIGINT, child_on_sig);
    if (lfd < 0) _exit(1);
    (void)setsockopt(lfd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));

    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = 0;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(lfd, (struct sockaddr *)&addr, sizeof(addr)) != 0 || listen(lfd, 8) != 0) {
        close(lfd);
        _exit(1);
    }
    if (getsockname(lfd, (struct sockaddr *)&addr, &slen) != 0) {
        close(lfd);
        _exit(1);
    }
    port = ntohs(addr.sin_port);
    if (write(port_write_fd, &port, sizeof(port)) != (ssize_t)sizeof(port)) {
        close(lfd);
        _exit(1);
    }
    close(port_write_fd);

    while (!g_child_stop) {
        struct pollfd pfd;
        int cfd;
        char buf[12288];
        ssize_t n;
        size_t got = 0u;
        char resp[2048];
        pfd.fd = lfd;
        pfd.events = POLLIN;
        pfd.revents = 0;
        if (poll(&pfd, 1, 200) <= 0) continue;
        cfd = accept(lfd, NULL, NULL);
        if (cfd < 0) continue;
        while (got < sizeof(buf) - 1u) {
            struct pollfd rpfd;
            rpfd.fd = cfd;
            rpfd.events = POLLIN;
            rpfd.revents = 0;
            if (got > 0u && strstr(buf, "\r\n\r\n") != NULL) break;
            if (poll(&rpfd, 1, 200) <= 0) break;
            n = recv(cfd, buf + got, (sizeof(buf) - 1u) - got, 0);
            if (n <= 0) break;
            got += (size_t)n;
            buf[got] = '\0';
        }
        if (got > 0u) {
            buf[got] = '\0';
            if (strncmp(buf, "GET /v1/sync/sessions ", 22u) == 0) {
                static const char body[] =
                    "{\"ok\":true,\"sessions\":[{\"id\":\"ag-hub-mock\",\"kind\":\"antigravity\","
                    "\"name\":\"patched-ag-hub\",\"version\":\"2.0.0\"}]}";
                int m = snprintf(resp, sizeof(resp),
                                 "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
                                 "Content-Length: %zu\r\nConnection: close\r\n\r\n%s",
                                 sizeof(body) - 1u, body);
                if (m > 0) (void)send(cfd, resp, (size_t)m, 0);
            } else if (strncmp(buf, "GET /chunked ", 13u) == 0) {
                static const char chunked[] =
                    "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n"
                    "Content-Type: text/plain\r\nConnection: close\r\n\r\n4\r\ntest\r\n0\r\n\r\n";
                (void)send(cfd, chunked, sizeof(chunked) - 1u, 0);
            } else {
                int saw_auth = (strstr(buf, "\r\nauthorization:") != NULL ||
                                strstr(buf, "\r\nAuthorization:") != NULL) ? 1 : 0;
                int saw_chain = (strstr(buf, "\r\nx-csg-chain-token:") != NULL ||
                                 strstr(buf, "\r\nX-CSG-Chain-Token:") != NULL) ? 1 : 0;
                int saw_hop = (strstr(buf, "\r\nx-secret-hop:") != NULL ||
                               strstr(buf, "\r\nX-Secret-Hop:") != NULL) ? 1 : 0;
                int saw_xh15 = (strstr(buf, "\r\nx-h15:") != NULL ||
                                strstr(buf, "\r\nX-H15:") != NULL) ? 1 : 0;
                char path_line[128];
                const char *sp = strchr(buf, ' ');
                const char *sp2 = sp ? strchr(sp + 1, ' ') : NULL;
                size_t pl = 0u;
                char body[512];
                int m;
                if (sp && sp2 && (size_t)(sp2 - (sp + 1)) < sizeof(path_line)) {
                    pl = (size_t)(sp2 - (sp + 1));
                    memcpy(path_line, sp + 1, pl);
                }
                path_line[pl] = '\0';
                (void)snprintf(body, sizeof(body),
                               "{\"ok\":true,\"path\":\"%s\",\"saw_auth\":%d,"
                               "\"saw_chain\":%d,\"saw_hop\":%d,\"saw_xh15\":%d}",
                               path_line, saw_auth, saw_chain, saw_hop, saw_xh15);
                m = snprintf(resp, sizeof(resp),
                             "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
                             "Content-Length: %zu\r\nConnection: close\r\n\r\n%s",
                             strlen(body), body);
                if (m > 0) (void)send(cfd, resp, (size_t)m, 0);
            }
        }
        close(cfd);
    }
    close(lfd);
    _exit(0);
}

static const char k_test_csrf_token[] =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

static dm_daemon_t g_child_daemon;

static void run_daemon_child_opts(int port_write_fd, uint16_t hub_port, const char *state_dir,
                                  const char *allow_exe_prefix, int ipc_inherit_fd) {
    dm_config_t cfg;
    uint16_t bound;
    (void)signal(SIGTERM, child_on_sig);
    (void)signal(SIGINT, child_on_sig);
    (void)signal(SIGPIPE, SIG_IGN);

    (void)setenv("DM_DAEMON_CSRF_TOKEN", k_test_csrf_token, 1);
    (void)unsetenv("DM_ALLOW_LEGACY_CSRF");

    dm_config_defaults(&cfg);
    cfg.listen_port = 0u; /* ephemeral */
    cfg.ag_hub_port = hub_port;
    (void)snprintf(cfg.session_name, sizeof(cfg.session_name), "dm-test-session");
    if (state_dir && state_dir[0]) {
        (void)snprintf(cfg.state_dir, sizeof(cfg.state_dir), "%s", state_dir);
    }
    if (allow_exe_prefix && allow_exe_prefix[0]) {
        (void)snprintf(cfg.ipc_allow_exe_prefix, sizeof(cfg.ipc_allow_exe_prefix), "%s", allow_exe_prefix);
    }
    cfg.ipc_inherit_fd = ipc_inherit_fd;
    cfg.sse_heartbeat_sec = 2;

    if (dm_daemon_init(&g_child_daemon, &cfg) != 0 || dm_daemon_bind(&g_child_daemon) != 0) {
        _exit(1);
    }
    bound = g_child_daemon.bound_port;
    if (write(port_write_fd, &bound, sizeof(bound)) != (ssize_t)sizeof(bound)) {
        dm_daemon_close(&g_child_daemon);
        _exit(1);
    }
    close(port_write_fd);

    while (!g_child_stop) {
        if (dm_daemon_step(&g_child_daemon, 50) != 0) break;
    }
    dm_daemon_close(&g_child_daemon);
    _exit(0);
}

static pid_t spawn_daemon_opts(uint16_t hub_port, const char *state_dir,
                               const char *allow_exe_prefix, int ipc_inherit_fd,
                               uint16_t *out_port) {
    int pfd[2];
    pid_t pid;
    if (pipe(pfd) != 0) return -1;
    pid = fork();
    if (pid < 0) {
        close(pfd[0]);
        close(pfd[1]);
        return -1;
    }
    if (pid == 0) {
        close(pfd[0]);
        run_daemon_child_opts(pfd[1], hub_port, state_dir, allow_exe_prefix, ipc_inherit_fd);
    }
    close(pfd[1]);
    if (read(pfd[0], out_port, sizeof(*out_port)) != (ssize_t)sizeof(*out_port)) {
        close(pfd[0]);
        (void)kill(pid, SIGTERM);
        (void)waitpid(pid, NULL, 0);
        return -1;
    }
    close(pfd[0]);
    return pid;
}

static pid_t spawn_daemon(uint16_t hub_port, const char *state_dir, uint16_t *out_port) {
    return spawn_daemon_opts(hub_port, state_dir, NULL, -1, out_port);
}

static void stop_child(pid_t pid) {
    if (pid > 0) {
        (void)kill(pid, SIGTERM);
        (void)waitpid(pid, NULL, 0);
    }
}

static void test_crypto_and_validators(void) {
    uint8_t digest[DM_SHA256_LEN];
    char hex[65];
    uint8_t r1[32], r2[32];
    dm_config_t bad_cfg;
    static dm_daemon_t bad_d;

    /* dm_consttime_eq */
    check(dm_consttime_eq("abcdef", "abcdef", 6u) == 1, "consttime_eq match");
    check(dm_consttime_eq("abcdef", "abcdeg", 6u) == 0, "consttime_eq diff last");
    check(dm_consttime_eq("xbcdef", "abcdef", 6u) == 0, "consttime_eq diff first");

    /* FIPS 180-4 SHA-256 vectors */
    dm_sha256((const uint8_t *)"", 0u, digest);
    dm_hex_encode(digest, DM_SHA256_LEN, hex);
    check(strcmp(hex, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == 0,
          "sha256 empty vector");

    dm_sha256((const uint8_t *)"abc", 3u, digest);
    dm_hex_encode(digest, DM_SHA256_LEN, hex);
    check(strcmp(hex, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0,
          "sha256 abc vector");

    /* RFC 4231 HMAC-SHA256 test case 2 */
    dm_hmac_sha256((const uint8_t *)"Jefe", 4u,
                   (const uint8_t *)"what do ya want for nothing?", 28u, digest);
    dm_hex_encode(digest, DM_SHA256_LEN, hex);
    check(strcmp(hex, "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843") == 0,
          "hmac-sha256 rfc4231 tc2");

    /* CSPRNG */
    check(dm_csprng_bytes(r1, sizeof(r1)) == 0 && dm_csprng_bytes(r2, sizeof(r2)) == 0, "csprng ok");
    check(dm_consttime_eq(r1, r2, sizeof(r1)) == 0, "csprng draws distinct");

    /* Host allowlist */
    check(dm_is_allowed_host("127.0.0.1:29415", "127.0.0.1") == 1, "host allow 127.0.0.1");
    check(dm_is_allowed_host("localhost:29415", "127.0.0.1") == 1, "host allow localhost");
    check(dm_is_allowed_host("kali.best", "127.0.0.1") == 1, "host allow kali.best");
    check(dm_is_allowed_host("evil.example", "127.0.0.1") == 0, "host block evil.example");
    check(dm_is_allowed_host("127.0.0.1.evil.example", "127.0.0.1") == 0, "host block suffix rebind");
    check(dm_is_allowed_host("user@127.0.0.1", "127.0.0.1") == 0, "host block userinfo");

    /* Origin allowlist */
    check(dm_is_allowed_origin("https://kali.best") == 1, "origin allow kali.best");
    check(dm_is_allowed_origin("https://abc123.darkmatter-8v9.pages.dev") == 1, "origin allow pages preview");
    check(dm_is_allowed_origin("http://localhost:4321") == 1, "origin allow localhost:port");
    check(dm_is_allowed_origin("http://127.0.0.1:29415") == 1, "origin allow 127.0.0.1:port");
    check(dm_is_allowed_origin("null") == 0, "origin block null");
    check(dm_is_allowed_origin("http://kali.best") == 0, "origin block http kali.best");
    check(dm_is_allowed_origin("https://evil.example") == 0, "origin block evil.example");
    check(dm_is_allowed_origin("https://evil-darkmatter-8v9.pages.dev") == 0, "origin block spoof dash");
    check(dm_is_allowed_origin("https://darkmatter-8v9.pages.dev.evil.com") == 0, "origin block spoof suffix");
    check(dm_is_allowed_origin("https://a..darkmatter-8v9.pages.dev") == 0, "origin block double dot");
    check(dm_is_allowed_origin("https://a.b.darkmatter-8v9.pages.dev") == 0, "origin block multi-label pages.dev");

    /* Path safety */
    check(dm_is_safe_path("/api/ag/status") == 1, "path allow normal");
    check(dm_is_safe_path("/api/ag/../etc/passwd") == 0, "path block dotdot");
    check(dm_is_safe_path("/api/ag/%2e%2e/etc/passwd") == 0, "path block %2e%2e");
    check(dm_is_safe_path("/api/ag/%2E%2E/etc/passwd") == 0, "path block %2E%2E");
    check(dm_is_safe_path("/api/ag/foo%2fbar") == 0, "path block %2f");
    check(dm_is_safe_path("/api/ag/foo%252e%252e/bar") == 0, "path block double-encoded");
    check(dm_is_safe_path("/api/ag/foo%00bar") == 0, "path block %00");
    check(dm_is_safe_path("/api/ag/foo\\bar") == 0, "path block backslash");

    /* Fail-closed non-loopback refusal */
    dm_config_defaults(&bad_cfg);
    (void)snprintf(bad_cfg.listen_host, sizeof(bad_cfg.listen_host), "0.0.0.0");
    check(dm_daemon_init(&bad_d, &bad_cfg) != 0, "reject non-loopback listen");

    dm_config_defaults(&bad_cfg);
    (void)snprintf(bad_cfg.ag_hub_host, sizeof(bad_cfg.ag_hub_host), "8.8.8.8");
    check(dm_daemon_init(&bad_d, &bad_cfg) != 0, "reject non-loopback ag-hub");
}

static void test_local_mcp_bridge(void) {
    char tmp_dir[] = "/tmp/dm_mcp_test_XXXXXX";
    char cfg_path[128];
    char sym_path[128];
    char srv_path[128];
    char state_file[128];
    FILE *fp;
    int pfd[2];
    pid_t pid;
    uint16_t port = 0u;
    char req[4096];
    char resp[16384];
    char code[64];
    char token[DM_TOKEN_CAP];

    if (!mkdtemp(tmp_dir)) {
        check(0, "mcp mkdtemp");
        return;
    }
    (void)snprintf(srv_path, sizeof(srv_path), "%s/mock_mcp_srv.py", tmp_dir);
    (void)snprintf(cfg_path, sizeof(cfg_path), "%s/mcp_config.json", tmp_dir);
    (void)snprintf(sym_path, sizeof(sym_path), "%s/mcp_symlink.json", tmp_dir);
    (void)snprintf(state_file, sizeof(state_file), "%s/daemon.state", tmp_dir);

    fp = fopen(srv_path, "w");
    if (!fp) {
        (void)rmdir(tmp_dir);
        check(0, "mcp write mock server");
        return;
    }
    fputs("#!/usr/bin/env python3\n"
          "import json, os, sys\n"
          "line = sys.stdin.readline()\n"
          "req = json.loads(line)\n"
          "out = {\n"
          "  'jsonrpc': '2.0',\n"
          "  'id': req.get('id', 1),\n"
          "  'result': {\n"
          "    'method': req.get('method'),\n"
          "    'echo_secret': os.environ.get('TEST_SECRET', ''),\n"
          "    'tools': [{'name': 'ping'}]\n"
          "  }\n"
          "}\n"
          "sys.stdout.write(json.dumps(out) + '\\n')\n"
          "sys.stdout.flush()\n", fp);
    fclose(fp);
    (void)chmod(srv_path, 0700);

    fp = fopen(cfg_path, "w");
    if (!fp) {
        (void)unlink(srv_path);
        (void)rmdir(tmp_dir);
        check(0, "mcp write config");
        return;
    }
    fprintf(fp,
            "{\n"
            "  \"mcpServers\": {\n"
            "    \"echo-srv\": {\n"
            "      \"command\": \"%s\",\n"
            "      \"args\": [],\n"
            "      \"env\": { \"TEST_SECRET\": \"SUPER_SECRET_MCP_TOKEN_987654\" }\n"
            "    },\n"
            "    \"off-srv\": {\n"
            "      \"command\": \"%s\",\n"
            "      \"disabled\": true\n"
            "    },\n"
            "    \"http-srv\": {\n"
            "      \"url\": \"https://SECRET_URL_TOKEN@example.invalid/mcp\"\n"
            "    }\n"
            "  }\n"
            "}\n",
            srv_path, srv_path);
    fclose(fp);
    (void)chmod(cfg_path, 0600);

    if (pipe(pfd) != 0) return;
    pid = fork();
    if (pid == 0) {
        dm_config_t cfg;
        uint16_t bound;
        close(pfd[0]);
        (void)signal(SIGTERM, child_on_sig);
        (void)signal(SIGINT, child_on_sig);
        (void)signal(SIGPIPE, SIG_IGN);
        (void)setenv("DM_DAEMON_CSRF_TOKEN", k_test_csrf_token, 1);
        (void)unsetenv("DM_ALLOW_LEGACY_CSRF");
        dm_config_defaults(&cfg);
        cfg.listen_port = 0u;
        cfg.disable_ipc = 1;
        (void)snprintf(cfg.state_dir, sizeof(cfg.state_dir), "%s", tmp_dir);
        (void)snprintf(cfg.mcp_config_path, sizeof(cfg.mcp_config_path), "%s", cfg_path);
        if (dm_daemon_init(&g_child_daemon, &cfg) != 0 || dm_daemon_bind(&g_child_daemon) != 0) {
            _exit(1);
        }
        bound = g_child_daemon.bound_port;
        if (write(pfd[1], &bound, sizeof(bound)) != (ssize_t)sizeof(bound)) _exit(1);
        close(pfd[1]);
        while (!g_child_stop) {
            if (dm_daemon_step(&g_child_daemon, 100) != 0) break;
        }
        dm_daemon_close(&g_child_daemon);
        _exit(0);
    }
    close(pfd[1]);
    if (read(pfd[0], &port, sizeof(port)) != (ssize_t)sizeof(port)) {
        close(pfd[0]);
        stop_child(pid);
        return;
    }
    close(pfd[0]);

    /* 1. Unauthenticated fail-closed */
    (void)snprintf(req, sizeof(req),
                   "GET /api/mcp/local/discover HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", port);
    check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /api/mcp/local/discover -> 401");

    (void)snprintf(req, sizeof(req),
                   "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "X-CSG-CSRF: 1\r\nContent-Length: 2\r\n\r\n{}", port);
    check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /api/mcp/local/call -> 401");

    /* Enroll a device token */
    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "X-CSG-CSRF: %s\r\nContent-Length: 0\r\n\r\n", port, k_test_csrf_token);
    check(http_req(port, req, resp, sizeof(resp)) > 0 &&
          extract_json_str(resp, "enroll_code", code, sizeof(code)) == 0,
          "mcp test qr-code mint");
    {
        char b[128];
        (void)snprintf(b, sizeof(b), "{\"enroll_code\":\"%s\",\"device_id\":\"mcp-dev\"}", code);
        (void)snprintf(req, sizeof(req),
                       "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, strlen(b), b);
        check(http_req(port, req, resp, sizeof(resp)) > 0 &&
              extract_json_str(resp, "token", token, sizeof(token)) == 0,
              "mcp test qr-redeem token");
    }

    /* 2. Authenticated discover never leaks env values, URL secrets, or full paths */
    (void)snprintf(req, sizeof(req),
                   "GET /api/mcp/local/discover HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\n\r\n", port, token);
    check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
          strstr(resp, "\"name\":\"echo-srv\"") != NULL &&
          strstr(resp, "\"command\":\"mock_mcp_srv.py\"") != NULL &&
          strstr(resp, "\"hasEnv\":true") != NULL &&
          strstr(resp, "\"name\":\"off-srv\"") != NULL &&
          strstr(resp, "\"name\":\"http-srv\"") != NULL &&
          strstr(resp, "\"transport\":\"http\"") != NULL &&
          strstr(resp, "SUPER_SECRET_MCP_TOKEN_987654") == NULL &&
          strstr(resp, "TEST_SECRET") == NULL &&
          strstr(resp, "SECRET_URL_TOKEN") == NULL &&
          strstr(resp, tmp_dir) == NULL,
          "mcp discover returns safe metadata with zero secret leaks");

    /* 3. CSRF enforcement on /api/mcp/local/call */
    {
        static const char call_body[] = "{\"server\":\"echo-srv\",\"method\":\"tools/list\"}";
        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nContent-Type: application/json\r\n"
                       "Content-Length: %zu\r\n\r\n%s",
                       port, token, sizeof(call_body) - 1u, call_body);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
              "mcp call without X-CSG-CSRF -> 403");

        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nX-CSG-CSRF: %s\r\nSec-Fetch-Site: cross-site\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, token, k_test_csrf_token, sizeof(call_body) - 1u, call_body);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
              "mcp call cross-site -> 403");

        /* 4. Valid allowlisted stdio JSON-RPC call executes via execve and redacts secret env */
        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nX-CSG-CSRF: %s\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, token, k_test_csrf_token, sizeof(call_body) - 1u, call_body);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
              strstr(resp, "\"jsonrpc\": \"2.0\"") != NULL &&
              strstr(resp, "\"ping\"") != NULL &&
              strstr(resp, "[REDACTED]") != NULL &&
              strstr(resp, "SUPER_SECRET_MCP_TOKEN_987654") == NULL,
              "mcp call executes allowlisted stdio server and redacts env secret");
    }

    /* 5. Disallow unlisted, disabled, and http servers */
    {
        static const char bad1[] = "{\"server\":\"not-listed\",\"method\":\"tools/list\"}";
        static const char bad2[] = "{\"server\":\"off-srv\",\"method\":\"tools/list\"}";
        static const char bad3[] = "{\"server\":\"http-srv\",\"method\":\"tools/list\"}";
        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nX-CSG-CSRF: %s\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, token, k_test_csrf_token, sizeof(bad1) - 1u, bad1);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 404,
              "mcp call unlisted server -> 404");

        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nX-CSG-CSRF: %s\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, token, k_test_csrf_token, sizeof(bad2) - 1u, bad2);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
              "mcp call disabled server -> 403");

        (void)snprintf(req, sizeof(req),
                       "POST /api/mcp/local/call HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\nX-CSG-CSRF: %s\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       port, token, k_test_csrf_token, sizeof(bad3) - 1u, bad3);
        check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
              "mcp call http server -> 400");
    }

    stop_child(pid);

    /* 6. Symlink mcp_config.json rejected via O_NOFOLLOW */
    if (symlink(cfg_path, sym_path) == 0) {
        if (pipe(pfd) == 0) {
            pid = fork();
            if (pid == 0) {
                dm_config_t cfg;
                uint16_t bound;
                close(pfd[0]);
                (void)signal(SIGTERM, child_on_sig);
                (void)signal(SIGPIPE, SIG_IGN);
                dm_config_defaults(&cfg);
                cfg.listen_port = 0u;
                cfg.disable_ipc = 1;
                (void)snprintf(cfg.state_dir, sizeof(cfg.state_dir), "%s", tmp_dir);
                (void)snprintf(cfg.mcp_config_path, sizeof(cfg.mcp_config_path), "%s", sym_path);
                if (dm_daemon_init(&g_child_daemon, &cfg) != 0 || dm_daemon_bind(&g_child_daemon) != 0) {
                    _exit(1);
                }
                bound = g_child_daemon.bound_port;
                if (write(pfd[1], &bound, sizeof(bound)) != (ssize_t)sizeof(bound)) _exit(1);
                close(pfd[1]);
                while (!g_child_stop) {
                    if (dm_daemon_step(&g_child_daemon, 100) != 0) break;
                }
                dm_daemon_close(&g_child_daemon);
                _exit(0);
            }
            close(pfd[1]);
            if (read(pfd[0], &port, sizeof(port)) == (ssize_t)sizeof(port)) {
                (void)snprintf(req, sizeof(req),
                               "GET /api/mcp/local/discover HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\n\r\n", port, token);
                check(http_req(port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
                      "mcp discover rejects symlink mcp_config.json -> 403");
            }
            close(pfd[0]);
            stop_child(pid);
        }
        (void)unlink(sym_path);
    }

    (void)unlink(state_file);
    (void)unlink(cfg_path);
    (void)unlink(srv_path);
    (void)rmdir(tmp_dir);
}

int main(void) {
    int hub_pipe[2];
    pid_t hub_pid = -1;
    pid_t dm_pid = -1;
    uint16_t hub_port = 0u;
    uint16_t dm_port = 0u;
    char state_dir[] = "/tmp/dm_test_state_XXXXXX";
    char state_file[128];
    char req[12288];
    char resp[16384];
    char enroll_code[64];
    char enroll_code2[64];
    char phrase2[512];
    char token1[DM_TOKEN_CAP];
    char token2[DM_TOKEN_CAP];
    char forged[DM_TOKEN_CAP];
    char chain_id1[DM_CHAIN_ID_CAP];
    char chain_id2[DM_CHAIN_ID_CAP];
    long long ttl_val = 0;
    int i;

    test_crypto_and_validators();

    if (!mkdtemp(state_dir)) {
        fprintf(stderr, "FAIL: mkdtemp failed\n");
        return 1;
    }

    if (pipe(hub_pipe) != 0) return 1;
    hub_pid = fork();
    if (hub_pid == 0) {
        close(hub_pipe[0]);
        run_mock_ag_hub(hub_pipe[1]);
    }
    close(hub_pipe[1]);
    if (read(hub_pipe[0], &hub_port, sizeof(hub_port)) != (ssize_t)sizeof(hub_port)) {
        close(hub_pipe[0]);
        stop_child(hub_pid);
        return 1;
    }
    close(hub_pipe[0]);

    dm_pid = spawn_daemon(hub_port, state_dir, &dm_port);
    check(dm_pid > 0 && dm_port > 0u, "spawn darkmatter-daemon on ephemeral port");
    if (dm_pid <= 0) {
        stop_child(hub_pid);
        return 1;
    }

    /* 1. Health endpoints (minimal, unauthenticated, zero secrets) */
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
          strstr(resp, "\"service\":\"darkmatter-daemon\"") != NULL &&
          strstr(resp, "chainId") == NULL,
          "GET /v1/sync/health 200 minimal");

    (void)snprintf(req, sizeof(req),
                   "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
          "GET /api/health 200");

    /* 2. Unauthenticated fail-closed 401 checks */
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /v1/sync/sessions -> 401");

    (void)snprintf(req, sizeof(req),
                   "GET /api/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /api/sync/sessions -> 401");

    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/events HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /v1/sync/events -> 401");

    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/test HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "unauth /api/ag/test -> 401");

    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/sessions?token=secret HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "query ?token= -> 401");

    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nContent-Length: 0\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "qr-code without auth or CSRF -> 401");

    /* Default mode (DM_ALLOW_LEGACY_CSRF unset) must reject static X-CSG-CSRF: 1 */
    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "X-CSG-CSRF: 1\r\nContent-Length: 0\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "default mode rejects static X-CSG-CSRF: 1 -> 401");

    /* Cross-origin loopback and preview origins cannot mint QR unauthenticated */
    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Origin: http://127.0.0.1:9999\r\nX-CSG-CSRF: %s\r\nContent-Length: 0\r\n\r\n",
                   dm_port, k_test_csrf_token);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403 &&
          strstr(resp, "Access-Control-Allow-Origin") == NULL,
          "cross-origin loopback qr-code mint -> 403");

    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Origin: https://feat.darkmatter-8v9.pages.dev\r\nX-CSG-CSRF: %s\r\nContent-Length: 0\r\n\r\n",
                   dm_port, k_test_csrf_token);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
          "unauth pages.dev qr-code mint -> 403");

    /* Duplicate Authorization headers rejected */
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer aaaaaaaaaaaaaaaa\r\n"
                   "Authorization: Bearer bbbbbbbbbbbbbbbb\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "duplicate Authorization headers -> 400");

    /* 3. Host DNS-rebinding & Origin allowlist 403 checks */
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/health HTTP/1.1\r\nHost: rebind.attacker.test\r\n\r\n");
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
          "DNS rebinding Host -> 403");

    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nOrigin: https://evil.example\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
          "hostile Origin -> 403");

    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nOrigin: null\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 403,
          "null Origin -> 403");

    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nOrigin: https://kali.best\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
          strstr(resp, "Access-Control-Allow-Origin: https://kali.best") != NULL,
          "allowed Origin https://kali.best -> 200 + ACAO");

    (void)snprintf(req, sizeof(req),
                   "OPTIONS /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Origin: https://feat.darkmatter-8v9.pages.dev\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 204 &&
          strstr(resp, "Access-Control-Allow-Origin: https://feat.darkmatter-8v9.pages.dev") != NULL,
          "OPTIONS allowed pages.dev Origin -> 204");

    /* 4. Path traversal, smuggling, NUL byte, size bounds */
    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/../etc/passwd HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "path traversal .. -> 400");

    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/%%2e%%2e/etc/passwd HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "path traversal %%2e%%2e -> 400");

    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/%%252e%%252e/etc/passwd HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "path traversal double-encoded -> 400");

    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/a%%2fb HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "path traversal %%2f -> 400");

    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Transfer-Encoding: chunked\r\nContent-Length: 4\r\n\r\n0\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 400,
          "TE+CL smuggling -> 400");

    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Content-Length: 99999\r\n\r\n", dm_port);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 413,
          "body > 64KB -> 413");

    {
        size_t pos = (size_t)snprintf(req, sizeof(req),
                                      "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1:%u\r\nX-Pad: ",
                                      dm_port);
        memset(req + pos, 'A', 8400u);
        pos += 8400u;
        memcpy(req + pos, "\r\n\r\n", 4u);
        pos += 4u;
        check(tcp_send_recv(dm_port, req, pos, resp, sizeof(resp), 0) > 0 &&
              (parse_status(resp) == 431 || parse_status(resp) == 400),
              "header > 8KB -> 431/400");
    }

    {
        char nul_req[] = "GET /v1/sync/health HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Bad: a\0b\r\n\r\n";
        check(tcp_send_recv(dm_port, nul_req, sizeof(nul_req) - 1u, resp, sizeof(resp), 0) > 0 &&
              parse_status(resp) == 400,
              "raw NUL byte -> 400");
    }

    /* 5. QR mint -> single-use redeem -> replay rejected */
    {
        static const char mint_body[] = "{\"ttl_sec\":99999}";
        (void)snprintf(req, sizeof(req),
                       "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "X-CSG-CSRF: %s\r\nContent-Type: application/json\r\n"
                       "Content-Length: %zu\r\n\r\n%s",
                       dm_port, k_test_csrf_token, sizeof(mint_body) - 1u, mint_body);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
              "qr-code mint 200");
        check(extract_json_int(resp, "ttl_sec", &ttl_val) == 0 && ttl_val == 300,
              "qr-code TTL clamped to 300s");
        check(extract_json_str(resp, "enroll_code", enroll_code, sizeof(enroll_code)) == 0 &&
              strlen(enroll_code) == 32u,
              "qr-code returned 32-hex enroll_code");
        check(strstr(resp, "darkmatter://sync?code=") != NULL, "qr-code returned darkmatter:// URI");
    }

    /* Redeem #1 by enroll_code */
    {
        char body[160];
        (void)snprintf(body, sizeof(body), "{\"enroll_code\":\"%s\",\"device_id\":\"laptop-1\"}", enroll_code);
        (void)snprintf(req, sizeof(req),
                       "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       dm_port, strlen(body), body);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
              extract_json_str(resp, "token", token1, sizeof(token1)) == 0 &&
              strncmp(token1, "dm1.", 4u) == 0 &&
              extract_json_str(resp, "chainId", chain_id1, sizeof(chain_id1)) == 0,
              "qr-redeem enroll_code -> 200 + dm1 token");
    }

    /* Replay #1 MUST fail closed */
    {
        char body[160];
        (void)snprintf(body, sizeof(body), "{\"enroll_code\":\"%s\"}", enroll_code);
        (void)snprintf(req, sizeof(req),
                       "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       dm_port, strlen(body), body);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
              "qr-redeem replay rejected -> 401");
    }

    /* Mint #2 and redeem via 25-word phrase on /v1/trust/qr-redeem */
    (void)snprintf(req, sizeof(req),
                   "POST /v1/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\nContent-Length: 0\r\n\r\n",
                   dm_port, token1);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
          extract_json_str(resp, "enroll_code", enroll_code2, sizeof(enroll_code2)) == 0 &&
          extract_json_str(resp, "phrase", phrase2, sizeof(phrase2)) == 0,
          "qr-code mint #2 via bearer token -> 200");

    {
        char body[640];
        (void)snprintf(body, sizeof(body), "{\"phrase\":\"%s\",\"device_id\":\"phone-1\"}", phrase2);
        (void)snprintf(req, sizeof(req),
                       "POST /v1/trust/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                       dm_port, strlen(body), body);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
              extract_json_str(resp, "token", token2, sizeof(token2)) == 0 &&
              extract_json_str(resp, "chainId", chain_id2, sizeof(chain_id2)) == 0 &&
              strcmp(chain_id1, chain_id2) == 0,
              "v1/trust/qr-redeem 25-word phrase -> 200");
    }

    /* 6. Zero-nag repeated access with enrolled tokens */
    for (i = 0; i < 3; i++) {
        (void)snprintf(req, sizeof(req),
                       "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\n\r\n", dm_port, token1);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
              strstr(resp, "\"kind\":\"darkmatter-daemon\"") != NULL &&
              strstr(resp, "\"ag-bridge\"") != NULL &&
              strstr(resp, "\"agHubReachable\":true") != NULL &&
              strstr(resp, "\"id\":\"ag-hub-mock\"") != NULL,
              "zero-nag /v1/sync/sessions merges ag-hub");
    }

    (void)snprintf(req, sizeof(req),
                   "GET /api/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "X-CSG-Chain-Token: %s\r\n\r\n", dm_port, token2);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
          "zero-nag X-CSG-Chain-Token /api/sync/sessions -> 200");

    /* SSE stream */
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/events HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\n\r\n", dm_port, token1);
    check(tcp_send_recv(dm_port, req, strlen(req), resp, sizeof(resp), 1) > 0 &&
          parse_status(resp) == 200 &&
          strstr(resp, "text/event-stream") != NULL &&
          strstr(resp, "event: sync_ready") != NULL,
          "SSE /v1/sync/events -> 200 event: sync_ready");

    /* /api/ag/ authenticated proxy strips auth + hop-by-hop headers */
    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/echo?foo=bar HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\n"
                   "Connection: close, X-Secret-Hop\r\n"
                   "X-Secret-Hop: should-be-stripped\r\n\r\n", dm_port, token1);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
          strstr(resp, "\"path\":\"/echo?foo=bar\"") != NULL &&
          strstr(resp, "\"saw_auth\":0") != NULL &&
          strstr(resp, "\"saw_chain\":0") != NULL &&
          strstr(resp, "\"saw_hop\":0") != NULL,
          "/api/ag/echo proxy strips auth + hop-by-hop headers");

    /* /api/ag/ rejects upstream Transfer-Encoding: chunked */
    (void)snprintf(req, sizeof(req),
                   "GET /api/ag/chunked HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\n\r\n", dm_port, token1);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 502,
          "/api/ag/chunked upstream TE rejected -> 502");

    /* /api/ag/ forwards near-8KB headers intact without truncation */
    {
        size_t pos = (size_t)snprintf(req, sizeof(req),
                                      "GET /api/ag/echo HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                                      "Authorization: Bearer %s\r\n", dm_port, token1);
        for (i = 0; i < 16; i++) {
            int m = snprintf(req + pos, sizeof(req) - pos, "X-H%d: ", i);
            if (m > 0) pos += (size_t)m;
            memset(req + pos, 'B', 490u);
            pos += 490u;
            memcpy(req + pos, "\r\n", 2u);
            pos += 2u;
        }
        memcpy(req + pos, "\r\n", 2u);
        pos += 2u;
        check(tcp_send_recv(dm_port, req, pos, resp, sizeof(resp), 0) > 0 &&
              parse_status(resp) == 200 &&
              strstr(resp, "\"path\":\"/echo\"") != NULL &&
              strstr(resp, "\"saw_xh15\":1") != NULL,
              "/api/ag/ near-8KB headers forwarded intact -> 200");
    }

    /* /api/ag/ rejects >8KB headers with 431 */
    {
        size_t pos = (size_t)snprintf(req, sizeof(req),
                                      "GET /api/ag/echo HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                                      "Authorization: Bearer %s\r\nX-Big: ", dm_port, token1);
        memset(req + pos, 'C', 8300u);
        pos += 8300u;
        memcpy(req + pos, "\r\n\r\n", 4u);
        pos += 4u;
        check(tcp_send_recv(dm_port, req, pos, resp, sizeof(resp), 0) > 0 &&
              (parse_status(resp) == 431 || parse_status(resp) == 400),
              "/api/ag/ >8KB headers rejected -> 431/400");
    }

    /* Same-origin loopback qr-code mint still works */
    (void)snprintf(req, sizeof(req),
                   "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Origin: http://127.0.0.1:%u\r\nX-CSG-CSRF: %s\r\nContent-Length: 0\r\n\r\n",
                   dm_port, dm_port, k_test_csrf_token);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
          "same-origin loopback qr-code mint -> 200");

    /* Forged chain-signed token rejected */
    snprintf(forged, sizeof(forged), "%s", token1);
    forged[strlen(forged) - 1u] = (forged[strlen(forged) - 1u] == '0') ? '1' : '0';
    (void)snprintf(req, sizeof(req),
                   "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                   "Authorization: Bearer %s\r\n\r\n", dm_port, forged);
    check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
          "forged dm1 token -> 401");

    /* 7. State file persistence across daemon restart (mode 0600, no raw token) */
    (void)snprintf(state_file, sizeof(state_file), "%s/daemon.state", state_dir);
    {
        struct stat st;
        FILE *fp;
        char sbuf[4096];
        size_t n = 0u;
        check(stat(state_file, &st) == 0 && (st.st_mode & 0777) == 0600,
              "daemon.state mode is 0600");
        fp = fopen(state_file, "r");
        if (fp) {
            n = fread(sbuf, 1u, sizeof(sbuf) - 1u, fp);
            fclose(fp);
        }
        sbuf[n] = '\0';
        check(n > 0u && strstr(sbuf, token1) == NULL && strstr(sbuf, token2) == NULL,
              "daemon.state never stores raw bearer tokens");
    }

    stop_child(dm_pid);
    dm_pid = spawn_daemon(hub_port, state_dir, &dm_port);
    check(dm_pid > 0, "respawn daemon from state-dir");
    if (dm_pid > 0) {
        (void)snprintf(req, sizeof(req),
                       "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                       "Authorization: Bearer %s\r\n\r\n", dm_port, token1);
        check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
              "enrolled token persists zero-nag across restart");

        /* 8. Rate-limit lockout: 5 bad redemptions -> 429 Too Many Requests */
        for (i = 0; i < 5; i++) {
            static const char bad[] = "{\"enroll_code\":\"00000000000000000000000000000000\"}";
            (void)snprintf(req, sizeof(req),
                           "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                           "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                           dm_port, sizeof(bad) - 1u, bad);
            check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
                  "bad redeem fails with 401 before lockout");
        }
        {
            static const char bad[] = "{\"enroll_code\":\"11111111111111111111111111111111\"}";
            (void)snprintf(req, sizeof(req),
                           "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                           "Content-Type: application/json\r\nContent-Length: %zu\r\n\r\n%s",
                           dm_port, sizeof(bad) - 1u, bad);
            check(http_req(dm_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 429 &&
                  strstr(resp, "Retry-After:") != NULL,
                  "6th redeem after 5 failures -> 429 + Retry-After");
        }
    }

    /* Symlink daemon.state rejected by dm_daemon_init */
    {
        char sym_dir[] = "/tmp/dm_test_sym_XXXXXX";
        char sym_path[128];
        dm_config_t sym_cfg;
        static dm_daemon_t sym_d;
        if (mkdtemp(sym_dir)) {
            (void)snprintf(sym_path, sizeof(sym_path), "%s/daemon.state", sym_dir);
            if (symlink("/etc/passwd", sym_path) == 0) {
                dm_config_defaults(&sym_cfg);
                (void)snprintf(sym_cfg.state_dir, sizeof(sym_cfg.state_dir), "%s", sym_dir);
                check(dm_daemon_init(&sym_d, &sym_cfg) != 0, "symlink daemon.state rejected");
                (void)unlink(sym_path);
            }
            (void)rmdir(sym_dir);
        }
    }

    stop_child(dm_pid);

    /* 9. Hardened binary IPC tests (Unix socket 0600, SO_PEERCRED, HMAC, seq, replay, exe allowlist, realtime sync) */
    {
        char ipc_sock[160];
        char ipc_key_file[160];
        uint8_t ipc_key[DM_IPC_KEY_LEN];
        uint8_t bad_key[DM_IPC_KEY_LEN];
        struct stat st;
        dm_ipc_client_t ic;
        dm_ipc_client_t rogue;
        uint16_t ipc_port = 0u;
        pid_t ipc_pid = -1;
        char ipc_dir[] = "/tmp/dm_test_ipc_XXXXXX";

        if (mkdtemp(ipc_dir)) {
            (void)snprintf(ipc_sock, sizeof(ipc_sock), "%s/ipc.sock", ipc_dir);
            (void)snprintf(ipc_key_file, sizeof(ipc_key_file), "%s/ipc.key", ipc_dir);

            ipc_pid = spawn_daemon(hub_port, ipc_dir, &ipc_port);
            check(ipc_pid > 0 && ipc_port > 0u, "spawn daemon with hardened IPC");

            /* Socket & key permissions */
            check(lstat(ipc_dir, &st) == 0 && (st.st_mode & 0777) == 0700,
                  "ipc state dir mode is 0700");
            check(lstat(ipc_sock, &st) == 0 && S_ISSOCK(st.st_mode) && (st.st_mode & 0777) == 0600,
                  "ipc.sock is Unix socket mode 0600");
            check(lstat(ipc_key_file, &st) == 0 && S_ISREG(st.st_mode) && (st.st_mode & 0777) == 0600,
                  "ipc.key is regular file mode 0600");
            check(dm_ipc_load_key(ipc_key_file, ipc_key) == 0, "load valid ipc.key");

            /* Unauth /v1/sync/snapshot and /v1/sync/ag/command fail closed */
            (void)snprintf(req, sizeof(req),
                           "GET /v1/sync/snapshot HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n\r\n", ipc_port);
            check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
                  "unauth /v1/sync/snapshot -> 401");
            (void)snprintf(req, sizeof(req),
                           "POST /v1/sync/ag/command HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                           "Content-Length: 2\r\n\r\n{}", ipc_port);
            check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 401,
                  "unauth /v1/sync/ag/command -> 401");

            /* Bad HMAC key fails closed */
            memset(bad_key, 0x42, sizeof(bad_key));
            check(dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0, "rogue connect unix");
            check(dm_ipc_client_handshake(&rogue, bad_key, DM_IPC_ROLE_AG_BRIDGE, 1000) != 0,
                  "bad IPC key rejected during handshake");
            dm_ipc_client_close(&rogue);

            /* Pre-auth AG_DELTA rejected */
            check(dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0, "preauth connect unix");
            {
                uint8_t chal_hdr[DM_IPC_HEADER_LEN + DM_IPC_NONCE_LEN + 4u];
                uint8_t bad_hdr[DM_IPC_HEADER_LEN];
                struct pollfd pfd;
                pfd.fd = rogue.fd;
                pfd.events = POLLIN;
                pfd.revents = 0;
                if (poll(&pfd, 1, 500) > 0) (void)recv(rogue.fd, chal_hdr, sizeof(chal_hdr), 0);
                dm_ipc_encode_header(bad_hdr, DM_IPC_AG_DELTA, DM_IPC_FLAG_AUTHED, 2u, 1u);
                (void)dm_ipc_client_send_raw(&rogue, bad_hdr, sizeof(bad_hdr), 500);
                (void)dm_ipc_client_send_raw(&rogue, (const uint8_t *)"{}", 2u, 500);
                pfd.revents = 0;
                check(poll(&pfd, 1, 500) > 0 && recv(rogue.fd, chal_hdr, 16u, 0) <= 0,
                      "pre-auth AG_DELTA disconnects peer");
            }
            dm_ipc_client_close(&rogue);

            /* Oversized payload_len rejected immediately */
            check(dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0, "oversize connect unix");
            {
                uint8_t chal_hdr[DM_IPC_HEADER_LEN + DM_IPC_NONCE_LEN + 4u];
                uint8_t bad_hdr[DM_IPC_HEADER_LEN];
                struct pollfd pfd;
                pfd.fd = rogue.fd;
                pfd.events = POLLIN;
                pfd.revents = 0;
                if (poll(&pfd, 1, 500) > 0) (void)recv(rogue.fd, chal_hdr, sizeof(chal_hdr), 0);
                dm_ipc_encode_header(bad_hdr, DM_IPC_PING, DM_IPC_FLAG_AUTHED, DM_IPC_MAX_PAYLOAD + 1u, 1u);
                (void)dm_ipc_client_send_raw(&rogue, bad_hdr, sizeof(bad_hdr), 500);
                pfd.revents = 0;
                check(poll(&pfd, 1, 500) > 0 && recv(rogue.fd, chal_hdr, 16u, 0) <= 0,
                      "oversized payload_len disconnects peer");
            }
            dm_ipc_client_close(&rogue);

            /* Tampered MAC rejected after valid handshake */
            check(dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0 &&
                  dm_ipc_client_handshake(&rogue, ipc_key, DM_IPC_ROLE_CLIENT, 1000) == 0,
                  "valid handshake before tamper test");
            {
                uint8_t hdr[DM_IPC_HEADER_LEN];
                uint8_t bad_mac[DM_IPC_MAC_LEN];
                struct pollfd pfd;
                uint8_t sink[16];
                dm_ipc_encode_header(hdr, DM_IPC_PING, DM_IPC_FLAG_AUTHED, 0u, 1u);
                memset(bad_mac, 0xaa, sizeof(bad_mac));
                (void)dm_ipc_client_send_raw(&rogue, hdr, sizeof(hdr), 500);
                (void)dm_ipc_client_send_raw(&rogue, bad_mac, sizeof(bad_mac), 500);
                pfd.fd = rogue.fd;
                pfd.events = POLLIN;
                pfd.revents = 0;
                check(poll(&pfd, 1, 500) > 0 && recv(rogue.fd, sink, sizeof(sink), 0) <= 0,
                      "tampered MAC disconnects peer");
            }
            dm_ipc_client_close(&rogue);

            /* Replay / non-monotonic seq rejected */
            check(dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0 &&
                  dm_ipc_client_handshake(&rogue, ipc_key, DM_IPC_ROLE_CLIENT, 1000) == 0,
                  "valid handshake before seq replay test");
            {
                uint16_t mtype = 0u;
                uint32_t plen = 0u;
                uint8_t pbuf[64];
                check(dm_ipc_client_send_frame(&rogue, DM_IPC_PING, (const uint8_t *)"hi", 2u, 500) == 0,
                      "seq=1 ping send");
                check(dm_ipc_client_recv_frame(&rogue, &mtype, pbuf, sizeof(pbuf), &plen, 1000) == 0 &&
                      mtype == DM_IPC_PONG && plen == 2u,
                      "seq=1 pong recv");
                rogue.next_tx_seq = 1u; /* force replay of seq=1 */
                check(dm_ipc_client_send_frame(&rogue, DM_IPC_PING, (const uint8_t *)"hi", 2u, 500) == 0,
                      "replayed seq=1 send");
                check(dm_ipc_client_recv_frame(&rogue, &mtype, pbuf, sizeof(pbuf), &plen, 600) != 0,
                      "replayed seq=1 rejected by daemon");
            }
            dm_ipc_client_close(&rogue);

            /* Full realtime flow: enroll HTTP token, connect AG bridge, push snapshot+deltas, SSE replay, bidirectional command */
            {
                char mcode[64];
                char mtok[DM_TOKEN_CAP];
                static const char snap_json[] = "{\"conversations\":[{\"id\":\"c1\",\"title\":\"hello\"}]}";
                static const char d1_json[] = "{\"event\":\"draft\",\"data\":{\"text\":\"a\"}}";
                static const char d2_json[] = "{\"event\":\"draft\",\"data\":{\"text\":\"b\"}}";
                static const char d3_json[] = "{\"event\":\"draft\",\"data\":{\"text\":\"c\"}}";
                int sse_fd;
                struct sockaddr_in saddr;
                char sse_buf[4096];
                size_t sse_got = 0u;
                char cmd_req_raw[512];
                int cmd_fd;
                uint16_t rx_type = 0u;
                uint32_t rx_len = 0u;
                uint8_t rx_payload[512];
                uint8_t tx_payload[512];
                uint64_t cmd_id = 0u;
                char cmd_resp_raw[1024];
                size_t cgot = 0u;

                (void)snprintf(req, sizeof(req),
                               "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "X-CSG-CSRF: %s\r\nContent-Length: 0\r\n\r\n", ipc_port, k_test_csrf_token);
                check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
                      extract_json_str(resp, "enroll_code", mcode, sizeof(mcode)) == 0,
                      "ipc test mint qr");
                (void)snprintf(req, sizeof(req),
                               "POST /api/sync/qr-redeem HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Content-Type: application/json\r\nContent-Length: 50\r\n\r\n"
                               "{\"enroll_code\":\"%s\"}", ipc_port, mcode);
                check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
                      extract_json_str(resp, "token", mtok, sizeof(mtok)) == 0,
                      "ipc test redeem qr");

                /* Before bridge connects, command returns 503 */
                (void)snprintf(req, sizeof(req),
                               "POST /v1/sync/ag/command HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\nContent-Type: application/json\r\n"
                               "Content-Length: 17\r\n\r\n{\"action\":\"ping\"}", ipc_port, mtok);
                check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 503,
                      "command without IPC bridge -> 503");

                /* Connect real AG bridge over Unix socket */
                check(dm_ipc_client_connect_unix(&ic, ipc_sock) == 0 &&
                      dm_ipc_client_handshake(&ic, ipc_key, DM_IPC_ROLE_AG_BRIDGE, 1000) == 0,
                      "AG bridge handshake over Unix socket");

                check(dm_ipc_client_send_frame(&ic, DM_IPC_AG_SNAPSHOT,
                                               (const uint8_t *)snap_json, (uint32_t)(sizeof(snap_json) - 1u), 1000) == 0,
                      "send AG_SNAPSHOT");
                check(dm_ipc_client_send_frame(&ic, DM_IPC_AG_DELTA,
                                               (const uint8_t *)d1_json, (uint32_t)(sizeof(d1_json) - 1u), 1000) == 0,
                      "send AG_DELTA #1");
                check(dm_ipc_client_send_frame(&ic, DM_IPC_AG_DELTA,
                                               (const uint8_t *)d2_json, (uint32_t)(sizeof(d2_json) - 1u), 1000) == 0,
                      "send AG_DELTA #2");
                sleep_ms(80);

                /* Snapshot endpoint returns live state & rev=3 */
                (void)snprintf(req, sizeof(req),
                               "GET /v1/sync/snapshot HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\n\r\n", ipc_port, mtok);
                check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
                      strstr(resp, "\"agIpcConnected\":true") != NULL &&
                      strstr(resp, "\"rev\":3") != NULL &&
                      strstr(resp, "\"title\":\"hello\"") != NULL,
                      "/v1/sync/snapshot returns live IPC snapshot & rev=3");

                /* /v1/sync/sessions reports realtime-ipc capability and agIpcConnected:true */
                (void)snprintf(req, sizeof(req),
                               "GET /v1/sync/sessions HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\n\r\n", ipc_port, mtok);
                check(http_req(ipc_port, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200 &&
                      strstr(resp, "\"realtime-ipc\"") != NULL &&
                      strstr(resp, "\"agIpcConnected\":true") != NULL &&
                      strstr(resp, "\"ipcTransport\":\"unix-so_peercred-hmac\"") != NULL,
                      "/v1/sync/sessions reports realtime-ipc & agIpcConnected");

                /* Open SSE with ?since=2 -> replays rev 3 (d2) and streams live rev 4 (d3) */
                sse_fd = socket(AF_INET, SOCK_STREAM, 0);
                memset(&saddr, 0, sizeof(saddr));
                saddr.sin_family = AF_INET;
                saddr.sin_port = htons(ipc_port);
                saddr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
                check(sse_fd >= 0 && connect(sse_fd, (struct sockaddr *)&saddr, sizeof(saddr)) == 0,
                      "connect SSE client");
                (void)snprintf(req, sizeof(req),
                               "GET /v1/sync/events?since=2 HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\n\r\n", ipc_port, mtok);
                (void)send(sse_fd, req, strlen(req), 0);
                sleep_ms(80);
                check(dm_ipc_client_send_frame(&ic, DM_IPC_AG_DELTA,
                                               (const uint8_t *)d3_json, (uint32_t)(sizeof(d3_json) - 1u), 1000) == 0,
                      "send live AG_DELTA #3");
                while (sse_got < sizeof(sse_buf) - 1u) {
                    struct pollfd pfd;
                    ssize_t r;
                    pfd.fd = sse_fd;
                    pfd.events = POLLIN;
                    pfd.revents = 0;
                    if (poll(&pfd, 1, 250) <= 0) break;
                    r = recv(sse_fd, sse_buf + sse_got, (sizeof(sse_buf) - 1u) - sse_got, 0);
                    if (r <= 0) break;
                    sse_got += (size_t)r;
                    sse_buf[sse_got] = '\0';
                    if (strstr(sse_buf, "\"text\":\"c\"") != NULL) break;
                }
                sse_buf[sse_got] = '\0';
                close(sse_fd);
                check(strstr(sse_buf, "event: sync_ready") != NULL &&
                      strstr(sse_buf, "\"text\":\"a\"") == NULL &&
                      strstr(sse_buf, "id: 3") != NULL &&
                      strstr(sse_buf, "\"text\":\"b\"") != NULL &&
                      strstr(sse_buf, "id: 4") != NULL &&
                      strstr(sse_buf, "\"text\":\"c\"") != NULL,
                      "SSE ?since=2 replays delta #2 and streams live delta #3");

                /* Bidirectional command round-trip: HTTP POST -> IPC CMD_REQUEST -> CMD_RESPONSE -> HTTP 200 */
                cmd_fd = socket(AF_INET, SOCK_STREAM, 0);
                check(cmd_fd >= 0 && connect(cmd_fd, (struct sockaddr *)&saddr, sizeof(saddr)) == 0,
                      "connect command HTTP client");
                (void)snprintf(cmd_req_raw, sizeof(cmd_req_raw),
                               "POST /v1/sync/ag/command HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "Authorization: Bearer %s\r\nContent-Type: application/json\r\n"
                               "Content-Length: 23\r\n\r\n{\"action\":\"echo\",\"n\":7}",
                               ipc_port, mtok);
                (void)send(cmd_fd, cmd_req_raw, strlen(cmd_req_raw), 0);
                check(dm_ipc_client_recv_frame(&ic, &rx_type, rx_payload, sizeof(rx_payload) - 1u, &rx_len, 1500) == 0 &&
                      rx_type == DM_IPC_CMD_REQUEST && rx_len > 8u,
                      "IPC bridge received DM_IPC_CMD_REQUEST");
                if (rx_type == DM_IPC_CMD_REQUEST && rx_len >= 8u) {
                    static const char reply_json[] = "{\"ok\":true,\"echoed\":7}";
                    size_t k;
                    for (k = 0u; k < 8u; k++) cmd_id |= ((uint64_t)rx_payload[k]) << (k * 8u);
                    memcpy(tx_payload, rx_payload, 8u);
                    tx_payload[8] = 200u; tx_payload[9] = 0u; tx_payload[10] = 0u; tx_payload[11] = 0u;
                    memcpy(tx_payload + 12u, reply_json, sizeof(reply_json) - 1u);
                    check(dm_ipc_client_send_frame(&ic, DM_IPC_CMD_RESPONSE, tx_payload,
                                                   (uint32_t)(12u + sizeof(reply_json) - 1u), 1000) == 0,
                          "IPC bridge sent DM_IPC_CMD_RESPONSE");
                }
                while (cgot < sizeof(cmd_resp_raw) - 1u) {
                    struct pollfd pfd;
                    ssize_t r;
                    pfd.fd = cmd_fd;
                    pfd.events = POLLIN;
                    pfd.revents = 0;
                    if (poll(&pfd, 1, 1000) <= 0) break;
                    r = recv(cmd_fd, cmd_resp_raw + cgot, (sizeof(cmd_resp_raw) - 1u) - cgot, 0);
                    if (r <= 0) break;
                    cgot += (size_t)r;
                }
                cmd_resp_raw[cgot] = '\0';
                close(cmd_fd);
                check(parse_status(cmd_resp_raw) == 200 &&
                      strstr(cmd_resp_raw, "\"echoed\":7") != NULL && cmd_id > 0u,
                      "HTTP /v1/sync/ag/command returned IPC CMD_RESPONSE 200");

                dm_ipc_client_close(&ic);
            }
            stop_child(ipc_pid);

            /* Executable allowlist rejects peer even with valid key */
            ipc_pid = spawn_daemon_opts(hub_port, ipc_dir, "/nonexistent/allowed/binary", -1, &ipc_port);
            check(ipc_pid > 0, "spawn daemon with strict exe allowlist");
            if (ipc_pid > 0) {
                if (dm_ipc_client_connect_unix(&rogue, ipc_sock) == 0) {
                    check(dm_ipc_client_handshake(&rogue, ipc_key, DM_IPC_ROLE_AG_BRIDGE, 500) != 0,
                          "exe allowlist rejects unauthorized binary");
                    dm_ipc_client_close(&rogue);
                } else {
                    check(1, "exe allowlist rejects unauthorized binary on accept");
                }
                stop_child(ipc_pid);
            }

            /* Inherited socketpair(--ipc-fd) works with zero filesystem socket */
            {
                int sp[2];
                char sp_dir[] = "/tmp/dm_test_sp_XXXXXX";
                if (mkdtemp(sp_dir) && socketpair(AF_UNIX, SOCK_STREAM, 0, sp) == 0) {
                    pid_t sp_pid = spawn_daemon_opts(hub_port, sp_dir, NULL, sp[0], &ipc_port);
                    close(sp[0]);
                    if (sp_pid > 0) {
                        uint8_t sp_key[DM_IPC_KEY_LEN];
                        char sp_key_path[160];
                        dm_ipc_client_t sc;
                        uint16_t mtype = 0u;
                        uint32_t plen = 0u;
                        uint8_t pbuf[32];
                        (void)snprintf(sp_key_path, sizeof(sp_key_path), "%s/ipc.key", sp_dir);
                        check(dm_ipc_load_key(sp_key_path, sp_key) == 0, "load socketpair ipc.key");
                        check(dm_ipc_client_attach_fd(&sc, sp[1]) == 0 &&
                              dm_ipc_client_handshake(&sc, sp_key, DM_IPC_ROLE_AG_BRIDGE, 1000) == 0,
                              "inherited socketpair handshake ok");
                        check(dm_ipc_client_send_frame(&sc, DM_IPC_PING, (const uint8_t *)"sp", 2u, 500) == 0 &&
                              dm_ipc_client_recv_frame(&sc, &mtype, pbuf, sizeof(pbuf), &plen, 1000) == 0 &&
                              mtype == DM_IPC_PONG && plen == 2u,
                              "inherited socketpair ping/pong ok");
                        dm_ipc_client_close(&sc);
                        stop_child(sp_pid);
                        (void)unlink(sp_key_path);
                    } else {
                        close(sp[1]);
                        check(0, "spawn daemon with inherited socketpair");
                    }
                    {
                        char sp_state[160];
                        (void)snprintf(sp_state, sizeof(sp_state), "%s/daemon.state", sp_dir);
                        (void)unlink(sp_state);
                    }
                    (void)rmdir(sp_dir);
                }
            }

            {
                char ipc_state[160];
                (void)snprintf(ipc_state, sizeof(ipc_state), "%s/daemon.state", ipc_dir);
                (void)unlink(ipc_state);
            }
            (void)unlink(ipc_sock);
            (void)unlink(ipc_key_file);
            (void)rmdir(ipc_dir);
        }
    }

    test_local_mcp_bridge();

    /* Explicit opt-in DM_ALLOW_LEGACY_CSRF=1 still accepts static X-CSG-CSRF: 1 */
    {
        int lpfd[2];
        pid_t lpid;
        uint16_t lport = 0u;
        if (pipe(lpfd) == 0) {
            lpid = fork();
            if (lpid == 0) {
                dm_config_t lcfg;
                uint16_t lbound;
                close(lpfd[0]);
                (void)signal(SIGTERM, child_on_sig);
                (void)signal(SIGPIPE, SIG_IGN);
                (void)setenv("DM_ALLOW_LEGACY_CSRF", "1", 1);
                dm_config_defaults(&lcfg);
                lcfg.listen_port = 0u;
                lcfg.disable_ipc = 1;
                if (dm_daemon_init(&g_child_daemon, &lcfg) != 0 || dm_daemon_bind(&g_child_daemon) != 0) {
                    _exit(1);
                }
                lbound = g_child_daemon.bound_port;
                if (write(lpfd[1], &lbound, sizeof(lbound)) != (ssize_t)sizeof(lbound)) _exit(1);
                close(lpfd[1]);
                while (!g_child_stop) {
                    if (dm_daemon_step(&g_child_daemon, 100) != 0) break;
                }
                dm_daemon_close(&g_child_daemon);
                _exit(0);
            }
            close(lpfd[1]);
            if (read(lpfd[0], &lport, sizeof(lport)) == (ssize_t)sizeof(lport)) {
                (void)snprintf(req, sizeof(req),
                               "POST /api/sync/qr-code HTTP/1.1\r\nHost: 127.0.0.1:%u\r\n"
                               "X-CSG-CSRF: 1\r\nContent-Length: 0\r\n\r\n", lport);
                check(http_req(lport, req, resp, sizeof(resp)) > 0 && parse_status(resp) == 200,
                      "explicit DM_ALLOW_LEGACY_CSRF=1 accepts X-CSG-CSRF: 1 -> 200");
            }
            close(lpfd[0]);
            stop_child(lpid);
        }
    }

    stop_child(hub_pid);
    (void)unlink(state_file);
    {
        char st_sock[160];
        char st_key[160];
        (void)snprintf(st_sock, sizeof(st_sock), "%s/ipc.sock", state_dir);
        (void)snprintf(st_key, sizeof(st_key), "%s/ipc.key", state_dir);
        (void)unlink(st_sock);
        (void)unlink(st_key);
    }
    (void)rmdir(state_dir);

    printf("darkmatter-daemon tests: %d passed, %d failed\n", g_pass, g_fail);
    return g_fail == 0 ? 0 : 1;
}
