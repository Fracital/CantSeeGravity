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
 *   --snapshot <path>  Override boot_snapshot.json path for --health / boot.
 */

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#define _POSIX_C_SOURCE 200809L
#endif

#include "ide/csg_ide.h"
#include "app/csg_desktop_window.h"

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#include "app/csg_boot_snapshot.h"
#include <sys/stat.h>
#define CSG_HAVE_BOOT_SNAPSHOT 1
#else
#define CSG_HAVE_BOOT_SNAPSHOT 0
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

/* Static arena & snapshot buffers: zero heap allocations on startup or tick. */
static unsigned char g_ide_arena[CSG_IDE_DEFAULT_ARENA_BYTES];
#if CSG_HAVE_BOOT_SNAPSHOT
static char g_snapshot_buf[CSG_BOOT_SNAPSHOT_MAX];
#endif

static void print_version(void) {
    printf("darkmatter %s (C11 native core, arena=%u bytes, zero-alloc)\n",
           CSG_APP_VERSION, (unsigned)sizeof(g_ide_arena));
}

int main(int argc, char **argv) {
    bool want_version = false;
    bool want_health = false;
    bool want_api_info = false;
    bool want_headless = false;
    const char *snapshot_override = NULL;
    const char *url_override = NULL;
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
                   "[--url <url>] [--width <px>] [--height <px>] [--snapshot <path>]\n");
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
        printf("darkmatter %s ready (dom_nodes=%u snapshot_hit=%d snapshot_bytes=%zu)\n",
               CSG_APP_VERSION,
               (unsigned)ide.dom_count,
               snap_hit ? 1 : 0,
               snap_len);
        csg_ide_destroy(&ide);
        return 0;
    }

    const char *env_url = getenv("DARKMATTER_URL");
    const char *ui_url = (url_override && url_override[0])
        ? url_override
        : ((env_url && env_url[0]) ? env_url : CSG_DEFAULT_UI_URL);

    csg_window_opts_t win_opts;
    win_opts.url = ui_url;
    win_opts.title = CSG_DEFAULT_WINDOW_TITLE;
    win_opts.width = win_width;
    win_opts.height = win_height;

    int rc = csg_desktop_window_run(&win_opts);
    csg_ide_destroy(&ide);
    return rc;
}
