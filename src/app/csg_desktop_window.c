/*
 * Cross-platform native desktop window launcher for Darkmatter.
 *
 * Pure ISO C11 with zero link-time GUI SDK dependencies:
 *   - Linux:   Elektron pure-C11 ek_native_window (Wayland/X11 + EGL + GL 3.3)
 *              driven by ek_engine (QuickJS-NG + DOM/CSS/HTML + libcurl).
 *   - macOS:   Chromium/Brave/Chrome --app= window if installed, else open(1).
 *   - Windows: Edge/Chrome --app= window via CreateProcessA, else ShellExecuteA.
 */

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#endif

#include "app/csg_desktop_window.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(__linux__) && !defined(__ANDROID__) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)

#if defined(CSG_HAVE_ELEKTRON)

#include "elektron/ek_engine.h"
#include "elektron/ek_layout.h"
#include "elektron/ek_native_window.h"

#include <time.h>

typedef struct csg_desktop_state {
    ek_engine_t *engine;
    ek_layout_context_t *layout;
    uint32_t fb_w;
    uint32_t fb_h;
    float logical_w;
    float logical_h;
    float dpr;
} csg_desktop_state_t;

static void csg_desktop_on_resize(
    ek_native_window_t *win,
    uint32_t logical_w,
    uint32_t logical_h,
    uint32_t fb_w,
    uint32_t fb_h,
    float dpr,
    void *user_data) {
    (void)win;
    csg_desktop_state_t *st = (csg_desktop_state_t *)user_data;
    if (!st) {
        return;
    }
    st->logical_w = (float)logical_w;
    st->logical_h = (float)logical_h;
    st->fb_w = fb_w;
    st->fb_h = fb_h;
    st->dpr = dpr;
    if (st->engine) {
        ek_engine_set_viewport(st->engine, (int)logical_w, (int)logical_h, (double)dpr);
    }
}

static void csg_desktop_on_close(ek_native_window_t *win, void *user_data) {
    (void)user_data;
    if (win) {
        ek_native_window_request_close(win);
    }
}

int csg_desktop_window_run(const csg_window_opts_t *opts) {
    if (!opts || !opts->url || !opts->url[0]) {
        return 1;
    }
    const char *disp = getenv("DISPLAY");
    const char *wdisp = getenv("WAYLAND_DISPLAY");
    if ((!disp || !disp[0]) && (!wdisp || !wdisp[0])) {
        fprintf(stderr,
                "darkmatter: no graphical display (DISPLAY/WAYLAND_DISPLAY unset); "
                "open %s or pass --headless\n",
                opts->url);
        return 1;
    }

    int width = opts->width > 0 ? opts->width : 1280;
    int height = opts->height > 0 ? opts->height : 720;

    ek_engine_opts_t eng_opts;
    memset(&eng_opts, 0, sizeof(eng_opts));
    eng_opts.js_opts.initial_url = opts->url;
    eng_opts.js_opts.viewport_width = width;
    eng_opts.js_opts.viewport_height = height;
    eng_opts.js_opts.device_pixel_ratio = 1.0;
    eng_opts.fetch_external_resources = 1;

    ek_engine_t *engine = ek_engine_create(&eng_opts);
    if (!engine) {
        fprintf(stderr, "darkmatter: failed to initialize Elektron engine\n");
        return 1;
    }

    if (ek_engine_load_url(engine, opts->url) != 0) {
        const char *err = ek_engine_last_error(engine);
        fprintf(stderr, "darkmatter: failed to load %s: %s\n",
                opts->url, (err && err[0]) ? err : "unknown error");
        ek_engine_destroy(engine);
        return 1;
    }

    csg_desktop_state_t st;
    memset(&st, 0, sizeof(st));
    st.engine = engine;
    st.logical_w = (float)width;
    st.logical_h = (float)height;
    st.fb_w = (uint32_t)width;
    st.fb_h = (uint32_t)height;
    st.dpr = 1.0f;

    ek_native_window_config_t win_cfg;
    memset(&win_cfg, 0, sizeof(win_cfg));
    win_cfg.title = (opts->title && opts->title[0]) ? opts->title : "Darkmatter";
    win_cfg.width = (uint32_t)width;
    win_cfg.height = (uint32_t)height;
    win_cfg.resizable = true;
    win_cfg.vsync = true;
    win_cfg.allow_headless_fallback = false;

    ek_native_window_callbacks_t win_cbs;
    memset(&win_cbs, 0, sizeof(win_cbs));
    win_cbs.on_resize = csg_desktop_on_resize;
    win_cbs.on_close = csg_desktop_on_close;

    ek_native_window_t *win = ek_native_window_create(&win_cfg, &win_cbs, &st);
    if (!win) {
        fprintf(stderr, "darkmatter: failed to create native Elektron window\n");
        ek_engine_destroy(engine);
        return 1;
    }

    ek_native_window_get_size(win, NULL, NULL, &st.fb_w, &st.fb_h, &st.dpr);
    st.layout = ek_layout_create();
    if (st.layout) {
        (void)ek_layout_load_font(st.layout, NULL);
        if (ek_native_window_make_current(win)) {
            (void)ek_layout_painter_init(st.layout);
        }
    }

    while (ek_native_window_is_open(win)) {
        (void)ek_native_window_poll_events(win);
        (void)ek_engine_tick(engine, ek_js_dom_now_ms());
        if (ek_native_window_make_current(win)) {
            (void)ek_native_window_swap_buffers(win);
        }
        struct timespec ts;
        ts.tv_sec = 0;
        ts.tv_nsec = 4000000L;
        (void)nanosleep(&ts, NULL);
    }

    if (st.layout) {
        if (ek_native_window_make_current(win)) {
            ek_layout_painter_shutdown(st.layout);
        }
        ek_layout_destroy(st.layout);
    }
    ek_native_window_destroy(win);
    ek_engine_destroy(engine);
    return 0;
}

#else

int csg_desktop_window_run(const csg_window_opts_t *opts) {
    if (!opts || !opts->url || !opts->url[0]) {
        return 1;
    }
    fprintf(stderr,
            "darkmatter: built without Elektron native window support; open %s\n",
            opts->url);
    return 1;
}

#endif

#elif defined(__APPLE__) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)

#include <errno.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

int csg_desktop_window_run(const csg_window_opts_t *opts) {
    if (!opts || !opts->url || !opts->url[0]) {
        return 1;
    }
    static const char *const mac_browsers[] = {
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        NULL
    };
    char app_arg[1024];
    char size_arg[64];
    int an = snprintf(app_arg, sizeof(app_arg), "--app=%s", opts->url);
    int sn = snprintf(size_arg, sizeof(size_arg), "--window-size=%d,%d", opts->width, opts->height);
    if (an > 0 && (size_t)an < sizeof(app_arg) && sn > 0 && (size_t)sn < sizeof(size_arg)) {
        for (size_t i = 0; mac_browsers[i] != NULL; ++i) {
            if (access(mac_browsers[i], X_OK) != 0) {
                continue;
            }
            pid_t pid = fork();
            if (pid == 0) {
                execl(mac_browsers[i],
                      mac_browsers[i],
                      app_arg,
                      size_arg,
                      "--enable-gpu-rasterization",
                      "--enable-zero-copy",
                      "--ignore-gpu-blocklist",
                      "--disable-background-timer-throttling",
                      "--disable-renderer-backgrounding",
                      "--disable-backgrounding-occluded-windows",
                      "--no-first-run",
                      "--no-default-browser-check",
                      (char *)NULL);
                _exit(127);
            }
            if (pid > 0) {
                int status = 0;
                while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
                }
                if (WIFEXITED(status) && WEXITSTATUS(status) != 127) {
                    return WEXITSTATUS(status);
                }
            }
        }
    }
    pid_t pid = fork();
    if (pid == 0) {
        execl("/usr/bin/open", "open", opts->url, (char *)NULL);
        _exit(127);
    }
    if (pid > 0) {
        int status = 0;
        while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
        }
        return (WIFEXITED(status) && WEXITSTATUS(status) == 0) ? 0 : 1;
    }
    return 1;
}

#elif defined(_WIN32)

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>

int csg_desktop_window_run(const csg_window_opts_t *opts) {
    if (!opts || !opts->url || !opts->url[0]) {
        return 1;
    }
    static const char *const win_browsers[] = {
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        NULL
    };
    for (size_t i = 0; win_browsers[i] != NULL; ++i) {
        DWORD attr = GetFileAttributesA(win_browsers[i]);
        if (attr == INVALID_FILE_ATTRIBUTES) {
            continue;
        }
        char cmd[2048];
        int cn = snprintf(cmd, sizeof(cmd),
                          "\"%s\" --app=%s --window-size=%d,%d"
                          " --enable-gpu-rasterization"
                          " --enable-zero-copy"
                          " --ignore-gpu-blocklist"
                          " --disable-background-timer-throttling"
                          " --disable-renderer-backgrounding"
                          " --disable-backgrounding-occluded-windows"
                          " --no-first-run"
                          " --no-default-browser-check",
                          win_browsers[i], opts->url, opts->width, opts->height);
        if (cn <= 0 || (size_t)cn >= sizeof(cmd)) {
            continue;
        }
        STARTUPINFOA si;
        PROCESS_INFORMATION pi;
        ZeroMemory(&si, sizeof(si));
        si.cb = sizeof(si);
        ZeroMemory(&pi, sizeof(pi));
        if (CreateProcessA(NULL, cmd, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) {
            WaitForSingleObject(pi.hProcess, INFINITE);
            CloseHandle(pi.hThread);
            CloseHandle(pi.hProcess);
            return 0;
        }
    }
    HINSTANCE res = ShellExecuteA(NULL, "open", opts->url, NULL, NULL, SW_SHOWNORMAL);
    return ((INT_PTR)res > 32) ? 0 : 1;
}

#else

int csg_desktop_window_run(const csg_window_opts_t *opts) {
    if (!opts || !opts->url || !opts->url[0]) {
        return 1;
    }
    fprintf(stderr, "darkmatter: graphical window unavailable on this platform; open %s\n", opts->url);
    return 1;
}

#endif
