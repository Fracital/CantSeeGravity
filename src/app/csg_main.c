/*
 * Darkmatter Native C11 Executable Entry Point.
 *
 * Pure ISO C11, zero heap allocations (static arena buffer), compiles cleanly
 * with -Wall -Wextra -Werror -Wpedantic on Linux, macOS, and Windows.
 *
 * Flags:
 *   --version   Print version and C11 core build info, exit 0.
 *   --health    Initialize csg_ide core, load boot snapshot synchronously,
 *               run one event-driven tick, print JSON health summary, exit 0.
 *   --ssh <host>  Start a managed loopback SSH tunnel to <host>:127.0.0.1:3000,
 *                 pass ?api=...&remote=<host> to the UI, and terminate ssh on exit.
 *   --snapshot <path>  Override boot_snapshot.json path for --health / boot.
 */

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#endif

#include "ide/csg_ide.h"
#include "app/csg_desktop_window.h"

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#include "app/csg_boot_snapshot.h"
#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#define CSG_HAVE_BOOT_SNAPSHOT 1
#define CSG_HAVE_POSIX_SSH 1
#else
#define CSG_HAVE_BOOT_SNAPSHOT 0
#define CSG_HAVE_POSIX_SSH 0
#endif

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CSG_APP_VERSION "0.1.0"
#define CSG_DEFAULT_UI_URL "https://kali.best/"
#define CSG_DEFAULT_WINDOW_TITLE "Darkmatter"
#define CSG_DEFAULT_WINDOW_WIDTH 1440
#define CSG_DEFAULT_WINDOW_HEIGHT 900
#define CSG_API_BASE "https://api.kali.best"
#define CSG_UPDATES_URL "https://api.kali.best/v1/updates"
#define CSG_PINNED_ED25519_PUBKEY_HEX "3a5628800711db27a8a2c318ee90af761429836d39132a6cea51bd0c61f5179f"
#define CSG_SSH_REMOTE_PORT 3000
#define CSG_SSH_POLL_TIMEOUT_MS 5000
#define CSG_SSH_POLL_STEP_MS 50

/* Static arena & snapshot buffers: zero heap allocations on startup or tick. */
static unsigned char g_ide_arena[CSG_IDE_DEFAULT_ARENA_BYTES];
#if CSG_HAVE_BOOT_SNAPSHOT
static char g_snapshot_buf[CSG_BOOT_SNAPSHOT_MAX];
#endif

static void print_version(void) {
    printf("darkmatter %s (C11 native core, arena=%u bytes, zero-alloc)\n",
           CSG_APP_VERSION, (unsigned)sizeof(g_ide_arena));
}

#if CSG_HAVE_POSIX_SSH
static bool csg_is_valid_ssh_host(const char *host) {
    if (!host || !host[0] || host[0] == '-') {
        return false;
    }
    size_t len = 0u;
    for (const unsigned char *p = (const unsigned char *)host; *p; ++p) {
        unsigned char c = *p;
        bool ok = (c >= 'a' && c <= 'z') ||
                  (c >= 'A' && c <= 'Z') ||
                  (c >= '0' && c <= '9') ||
                  c == '.' || c == '_' || c == '-' || c == '@' || c == ':';
        if (!ok) {
            return false;
        }
        ++len;
        if (len > 253u) {
            return false;
        }
    }
    return len > 0u;
}

static bool csg_url_encode_param(const char *src, char *dst, size_t dst_cap) {
    static const char hex[] = "0123456789ABCDEF";
    size_t out = 0u;
    if (!src || !dst || dst_cap == 0u) {
        return false;
    }
    for (const unsigned char *p = (const unsigned char *)src; *p; ++p) {
        unsigned char c = *p;
        bool unreserved = (c >= 'a' && c <= 'z') ||
                          (c >= 'A' && c <= 'Z') ||
                          (c >= '0' && c <= '9') ||
                          c == '.' || c == '_' || c == '-' || c == '~';
        if (unreserved) {
            if (out + 1u >= dst_cap) return false;
            dst[out++] = (char)c;
        } else {
            if (out + 3u >= dst_cap) return false;
            dst[out++] = '%';
            dst[out++] = hex[(c >> 4) & 0x0Fu];
            dst[out++] = hex[c & 0x0Fu];
        }
    }
    dst[out] = '\0';
    return true;
}

static int csg_find_free_loopback_port(void) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) {
        return -1;
    }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = 0;
    if (bind(fd, (struct sockaddr *)&addr, (socklen_t)sizeof(addr)) != 0) {
        close(fd);
        return -1;
    }
    socklen_t len = (socklen_t)sizeof(addr);
    if (getsockname(fd, (struct sockaddr *)&addr, &len) != 0) {
        close(fd);
        return -1;
    }
    int port = (int)ntohs(addr.sin_port);
    close(fd);
    return (port > 0 && port <= 65535) ? port : -1;
}

static void csg_sleep_ms(int ms) {
    struct timespec ts;
    ts.tv_sec = ms / 1000;
    ts.tv_nsec = (long)(ms % 1000) * 1000000L;
    while (nanosleep(&ts, &ts) < 0 && errno == EINTR) {
    }
}

static void csg_stop_ssh_tunnel(pid_t pid) {
    if (pid <= 0) {
        return;
    }
    (void)kill(pid, SIGTERM);
    int status = 0;
    for (int i = 0; i < 40; ++i) {
        pid_t r = waitpid(pid, &status, WNOHANG);
        if (r == pid || (r < 0 && errno == ECHILD)) {
            return;
        }
        csg_sleep_ms(50);
    }
    (void)kill(pid, SIGKILL);
    while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
    }
}

static int csg_start_ssh_tunnel_on_port(const char *host, int port, pid_t *out_pid) {
    if (!csg_is_valid_ssh_host(host) || port <= 0 || !out_pid) {
        return -1;
    }

    char forward_spec[64];
    int fn = snprintf(forward_spec, sizeof(forward_spec),
                      "127.0.0.1:%d:127.0.0.1:%d", port, CSG_SSH_REMOTE_PORT);
    if (fn <= 0 || (size_t)fn >= sizeof(forward_spec)) {
        return -1;
    }

    pid_t pid = fork();
    if (pid < 0) {
        fprintf(stderr, "darkmatter: fork failed for ssh tunnel: %s\n", strerror(errno));
        return -1;
    }
    if (pid == 0) {
        char a_ssh[] = "ssh";
        char a_n[] = "-N";
        char a_o[] = "-o";
        char a_batch[] = "BatchMode=yes";
        char a_exit[] = "ExitOnForwardFailure=yes";
        char a_keep[] = "ServerAliveInterval=30";
        char a_cnt[] = "ServerAliveCountMax=3";
        char a_l[] = "-L";
        char a_sep[] = "--";
        char host_buf[256];
        snprintf(host_buf, sizeof(host_buf), "%s", host);
        char *ssh_argv[] = {
            a_ssh, a_n,
            a_o, a_batch,
            a_o, a_exit,
            a_o, a_keep,
            a_o, a_cnt,
            a_l, forward_spec,
            a_sep, host_buf,
            NULL
        };
        execvp("ssh", ssh_argv);
        fprintf(stderr, "darkmatter: execvp ssh failed: %s\n", strerror(errno));
        _exit(127);
    }

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons((uint16_t)port);

    int max_attempts = CSG_SSH_POLL_TIMEOUT_MS / CSG_SSH_POLL_STEP_MS;
    bool connected = false;
    for (int i = 0; i < max_attempts; ++i) {
        int status = 0;
        pid_t r = waitpid(pid, &status, WNOHANG);
        if (r == pid) {
            fprintf(stderr, "darkmatter: ssh tunnel to %s exited early (status=%d)\n",
                    host, WIFEXITED(status) ? WEXITSTATUS(status) : -1);
            return -1;
        }
        int fd = socket(AF_INET, SOCK_STREAM, 0);
        if (fd >= 0) {
            if (connect(fd, (struct sockaddr *)&addr, (socklen_t)sizeof(addr)) == 0) {
                close(fd);
                connected = true;
                break;
            }
            close(fd);
        }
        csg_sleep_ms(CSG_SSH_POLL_STEP_MS);
    }

    if (!connected) {
        fprintf(stderr, "darkmatter: timed out waiting for ssh tunnel on 127.0.0.1:%d (%s)\n",
                port, host);
        csg_stop_ssh_tunnel(pid);
        return -1;
    }

    *out_pid = pid;
    return 0;
}

static int csg_start_ssh_tunnel(const char *host, pid_t *out_pid, int *out_port) {
    if (!csg_is_valid_ssh_host(host) || !out_pid || !out_port) {
        return -1;
    }
    int port = csg_find_free_loopback_port();
    if (port <= 0) {
        fprintf(stderr, "darkmatter: failed to allocate loopback port for --ssh %s\n", host);
        return -1;
    }
    if (csg_start_ssh_tunnel_on_port(host, port, out_pid) != 0) {
        return -1;
    }
    *out_port = port;
    return 0;
}

static _Atomic int g_ssh_stopping = 0;
static _Atomic pid_t g_ssh_child_pid = 0;
static char g_ssh_host[256];
static int g_ssh_port = 0;

static void *csg_ssh_supervisor_main(void *arg) {
    (void)arg;
    while (!atomic_load_explicit(&g_ssh_stopping, memory_order_acquire)) {
        pid_t cur = atomic_load_explicit(&g_ssh_child_pid, memory_order_acquire);
        if (cur > 0) {
            int status = 0;
            pid_t r = waitpid(cur, &status, WNOHANG);
            if (r == cur) {
                atomic_store_explicit(&g_ssh_child_pid, 0, memory_order_release);
                cur = 0;
            } else {
                csg_sleep_ms(250);
                continue;
            }
        }
        /* Back off 2s before respawning so sleep/wake or brief drops settle cleanly. */
        for (int i = 0; i < 8; ++i) {
            if (atomic_load_explicit(&g_ssh_stopping, memory_order_acquire)) {
                return NULL;
            }
            csg_sleep_ms(250);
        }
        if (atomic_load_explicit(&g_ssh_stopping, memory_order_acquire)) {
            return NULL;
        }
        pid_t new_pid = 0;
        if (csg_start_ssh_tunnel_on_port(g_ssh_host, g_ssh_port, &new_pid) == 0) {
            atomic_store_explicit(&g_ssh_child_pid, new_pid, memory_order_release);
        }
    }
    return NULL;
}
#endif

int main(int argc, char **argv) {
    bool want_version = false;
    bool want_health = false;
    bool want_api_info = false;
    bool want_headless = false;
    const char *snapshot_override = NULL;
    const char *url_override = NULL;
    const char *ssh_host = NULL;
    int win_width = CSG_DEFAULT_WINDOW_WIDTH;
    int win_height = CSG_DEFAULT_WINDOW_HEIGHT;

    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--version") == 0 || strcmp(argv[i], "-V") == 0) {
            want_version = true;
        } else if (strcmp(argv[i], "--health") == 0) {
            want_health = true;
        } else if (strcmp(argv[i], "--api-info") == 0) {
            want_api_info = true;
        } else if (strcmp(argv[i], "--headless") == 0) {
            want_headless = true;
        } else if (strcmp(argv[i], "--ssh") == 0) {
            if (i + 1 >= argc || !argv[i + 1][0]) {
                fprintf(stderr, "darkmatter: --ssh requires a host argument\n");
                return 1;
            }
            ssh_host = argv[++i];
        } else if (strcmp(argv[i], "--url") == 0 && i + 1 < argc) {
            url_override = argv[++i];
        } else if (strcmp(argv[i], "--width") == 0 && i + 1 < argc) {
            int v = atoi(argv[++i]);
            if (v >= 320 && v <= 7680) win_width = v;
        } else if (strcmp(argv[i], "--height") == 0 && i + 1 < argc) {
            int v = atoi(argv[++i]);
            if (v >= 240 && v <= 4320) win_height = v;
        } else if (strcmp(argv[i], "--snapshot") == 0 && i + 1 < argc) {
            snapshot_override = argv[++i];
        } else if (strcmp(argv[i], "--help") == 0 || strcmp(argv[i], "-h") == 0) {
            printf("Usage: darkmatter [--version] [--health] [--api-info] [--headless] "
                   "[--ssh <host>] [--url <url>] [--width <px>] [--height <px>] [--snapshot <path>]\n");
            return 0;
        }
    }

    if (want_version) {
        print_version();
        return 0;
    }

    if (want_api_info) {
        printf("{\"ok\":true,\"version\":\"%s\",\"api_base\":\"%s\","
               "\"updates_url\":\"%s\",\"ed25519_pubkey_hex\":\"%s\"}\n",
               CSG_APP_VERSION,
               CSG_API_BASE,
               CSG_UPDATES_URL,
               CSG_PINNED_ED25519_PUBKEY_HEX);
        return 0;
    }

    bool snap_exists = false;
    bool snap_hit = false;
    size_t snap_len = 0u;
#if CSG_HAVE_BOOT_SNAPSHOT
    char snap_path[CSG_BOOT_PATH_MAX];
    snap_path[0] = '\0';
    if (snapshot_override && snapshot_override[0]) {
        snprintf(snap_path, sizeof(snap_path), "%s", snapshot_override);
    } else {
        (void)csg_boot_default_snapshot_path(snap_path, sizeof(snap_path));
    }
    if (snap_path[0]) {
        struct stat st;
        snap_exists = (lstat(snap_path, &st) == 0);
        snap_hit = csg_boot_load_snapshot_sync(
            snap_path, g_snapshot_buf, sizeof(g_snapshot_buf), &snap_len);
    }
#else
    (void)snapshot_override;
#endif

    csg_ide_t ide;
    if (!csg_ide_init_buffer(&ide, CSG_MODE_SINGLE,
                             g_ide_arena, sizeof(g_ide_arena),
                             1829.0f, 983.0f)) {
        fprintf(stderr, "darkmatter: failed to initialize csg_ide core\n");
        return 1;
    }

    bool rendered = csg_ide_tick(&ide, 0.016f);
    bool snapshot_ok = (!snap_exists || snap_hit);
    bool health_ok = rendered && (ide.dom_count > 0u) && snapshot_ok;

    if (want_health) {
        printf("{\"ok\":%s,\"version\":\"%s\",\"dom_nodes\":%u,\"rendered\":%s,"
               "\"snapshot_exists\":%s,\"snapshot_hit\":%s,\"snapshot_ok\":%s,"
               "\"snapshot_bytes\":%zu,\"heap_allocs\":0}\n",
               health_ok ? "true" : "false",
               CSG_APP_VERSION,
               (unsigned)ide.dom_count,
               rendered ? "true" : "false",
               snap_exists ? "true" : "false",
               snap_hit ? "true" : "false",
               snapshot_ok ? "true" : "false",
               snap_len);
        csg_ide_destroy(&ide);
        return health_ok ? 0 : 1;
    }

    if (want_headless) {
        if (ssh_host && ssh_host[0]) {
#if CSG_HAVE_POSIX_SSH
            if (!csg_is_valid_ssh_host(ssh_host)) {
                fprintf(stderr, "darkmatter: invalid --ssh host: %s\n", ssh_host);
                csg_ide_destroy(&ide);
                return 1;
            }
            pid_t ssh_pid = 0;
            int ssh_port = 0;
            if (csg_start_ssh_tunnel(ssh_host, &ssh_pid, &ssh_port) != 0) {
                csg_ide_destroy(&ide);
                return 1;
            }
            char encoded_host[800];
            char ssh_url_buf[1024];
            if (!csg_url_encode_param(ssh_host, encoded_host, sizeof(encoded_host))) {
                csg_stop_ssh_tunnel(ssh_pid);
                csg_ide_destroy(&ide);
                return 1;
            }
            int un = snprintf(ssh_url_buf, sizeof(ssh_url_buf),
                              "http://127.0.0.1:%d/?remote=%s&desktop=1"
                              "&wisp=wss%%3A%%2F%%2Fwisp.baby%%2Fwisp%%2F",
                              ssh_port, encoded_host);
            if (un <= 0 || (size_t)un >= sizeof(ssh_url_buf)) {
                csg_stop_ssh_tunnel(ssh_pid);
                csg_ide_destroy(&ide);
                return 1;
            }
            const char *headless_url = (url_override && url_override[0]) ? url_override : ssh_url_buf;
            printf("darkmatter %s ready (dom_nodes=%u snapshot_hit=%d snapshot_bytes=%zu "
                   "ssh=%s port=%d url=%s)\n",
                   CSG_APP_VERSION,
                   (unsigned)ide.dom_count,
                   snap_hit ? 1 : 0,
                   snap_len,
                   ssh_host,
                   ssh_port,
                   headless_url);
            csg_stop_ssh_tunnel(ssh_pid);
            csg_ide_destroy(&ide);
            return 0;
#else
            fprintf(stderr, "darkmatter: --ssh is not supported on this platform\n");
            csg_ide_destroy(&ide);
            return 1;
#endif
        }
        printf("darkmatter %s ready (dom_nodes=%u snapshot_hit=%d snapshot_bytes=%zu)\n",
               CSG_APP_VERSION,
               (unsigned)ide.dom_count,
               snap_hit ? 1 : 0,
               snap_len);
        csg_ide_destroy(&ide);
        return 0;
    }

#if CSG_HAVE_POSIX_SSH
    pid_t ssh_pid = 0;
    int ssh_port = 0;
    char ssh_url_buf[1024];
    ssh_url_buf[0] = '\0';
    if (ssh_host && ssh_host[0]) {
        if (!csg_is_valid_ssh_host(ssh_host)) {
            fprintf(stderr, "darkmatter: invalid --ssh host: %s\n", ssh_host);
            csg_ide_destroy(&ide);
            return 1;
        }
        if (csg_start_ssh_tunnel(ssh_host, &ssh_pid, &ssh_port) != 0) {
            csg_ide_destroy(&ide);
            return 1;
        }
        char encoded_host[800];
        if (!csg_url_encode_param(ssh_host, encoded_host, sizeof(encoded_host))) {
            csg_stop_ssh_tunnel(ssh_pid);
            csg_ide_destroy(&ide);
            return 1;
        }
        int un = snprintf(ssh_url_buf, sizeof(ssh_url_buf),
                          "http://127.0.0.1:%d/?remote=%s&desktop=1"
                          "&wisp=wss%%3A%%2F%%2Fwisp.baby%%2Fwisp%%2F",
                          ssh_port, encoded_host);
        if (un <= 0 || (size_t)un >= sizeof(ssh_url_buf)) {
            csg_stop_ssh_tunnel(ssh_pid);
            csg_ide_destroy(&ide);
            return 1;
        }
    }
#else
    if (ssh_host && ssh_host[0]) {
        fprintf(stderr, "darkmatter: --ssh is not supported on this platform\n");
        csg_ide_destroy(&ide);
        return 1;
    }
#endif

    const char *env_url = getenv("DARKMATTER_URL");
    const char *ui_url = (url_override && url_override[0])
        ? url_override
#if CSG_HAVE_POSIX_SSH
        : (ssh_url_buf[0] ? ssh_url_buf
#endif
        : ((env_url && env_url[0]) ? env_url : CSG_DEFAULT_UI_URL)
#if CSG_HAVE_POSIX_SSH
        )
#endif
        ;

    csg_window_opts_t win_opts;
    win_opts.url = ui_url;
    win_opts.title = CSG_DEFAULT_WINDOW_TITLE;
    win_opts.width = win_width;
    win_opts.height = win_height;

    int rc = 0;
#if CSG_HAVE_POSIX_SSH
    pthread_t ssh_sup_thr;
    bool ssh_sup_started = false;
    if (ssh_pid > 0) {
        snprintf(g_ssh_host, sizeof(g_ssh_host), "%s", ssh_host);
        g_ssh_port = ssh_port;
        atomic_store_explicit(&g_ssh_child_pid, ssh_pid, memory_order_release);
        atomic_store_explicit(&g_ssh_stopping, 0, memory_order_release);
        if (pthread_create(&ssh_sup_thr, NULL, csg_ssh_supervisor_main, NULL) == 0) {
            ssh_sup_started = true;
        }
    }
#endif
    rc = csg_desktop_window_run(&win_opts);
#if CSG_HAVE_POSIX_SSH
    if (ssh_sup_started) {
        atomic_store_explicit(&g_ssh_stopping, 1, memory_order_release);
        pid_t live_pid = atomic_exchange_explicit(&g_ssh_child_pid, 0, memory_order_acq_rel);
        if (live_pid > 0) {
            csg_stop_ssh_tunnel(live_pid);
        }
        pthread_join(ssh_sup_thr, NULL);
        live_pid = atomic_exchange_explicit(&g_ssh_child_pid, 0, memory_order_acq_rel);
        if (live_pid > 0) {
            csg_stop_ssh_tunnel(live_pid);
        }
    } else if (ssh_pid > 0) {
        csg_stop_ssh_tunnel(ssh_pid);
    }
#endif
    csg_ide_destroy(&ide);
    return rc;
}
