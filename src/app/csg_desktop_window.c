/*
 * Cross-platform native desktop window launcher for Darkmatter.
 *
 * Pure ISO C11 with zero link-time GUI SDK dependencies so Zig cross-compiles
 * all 5 desktop targets cleanly:
 *   - Linux:   dlopen GTK3 + WebKit2GTK-4.1 (or 4.0) persistent webview window;
 *              falls back to Chromium/Brave/Chrome --app= window, then xdg-open.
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

#include <dlfcn.h>
#include <errno.h>
#include <stdint.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

typedef struct csg_gdk_rgba {
    double red;
    double green;
    double blue;
    double alpha;
} csg_gdk_rgba_t;

typedef int (*fn_gtk_init_check)(int *argc, char ***argv);
typedef void *(*fn_gtk_window_new)(int type);
typedef void (*fn_gtk_window_set_title)(void *window, const char *title);
typedef void (*fn_gtk_window_set_default_size)(void *window, int width, int height);
typedef void (*fn_gtk_window_set_position)(void *window, int position);
typedef void (*fn_gtk_container_add)(void *container, void *widget);
typedef void (*fn_gtk_widget_show_all)(void *widget);
typedef void (*fn_gtk_main)(void);
typedef void (*fn_gtk_main_quit)(void);

typedef unsigned long (*fn_g_signal_connect_data)(
    void *instance,
    const char *detailed_signal,
    void (*c_handler)(void),
    void *data,
    void *destroy_data,
    int connect_flags);
typedef void (*fn_g_object_set)(void *object, const char *first_property_name, ...);

typedef void *(*fn_webkit_website_data_manager_new)(const char *first_property_name, ...);
typedef void *(*fn_webkit_web_context_new_with_data_mgr)(void *data_mgr);
typedef void *(*fn_webkit_web_view_new_with_context)(void *context);
typedef void *(*fn_webkit_web_view_new)(void);
typedef void *(*fn_webkit_web_view_get_settings)(void *web_view);
typedef void (*fn_webkit_web_view_set_background_color)(void *web_view, const csg_gdk_rgba_t *rgba);
typedef void (*fn_webkit_web_view_load_uri)(void *web_view, const char *uri);

/* Load a function pointer from dlsym without triggering -Wpedantic object->func cast. */
static void *csg_dlsym_raw(void *lib, const char *name) {
    return dlsym(lib, name);
}

#define CSG_LOAD_SYM(out_var, lib, name)          \
    do {                                          \
        void *csg_sym_ = csg_dlsym_raw(lib, name); \
        memcpy(&(out_var), &csg_sym_, sizeof(out_var)); \
    } while (0)

static void ensure_dir_p(const char *path) {
    char buf[1024];
    size_t len = strlen(path);
    if (len == 0 || len >= sizeof(buf)) {
        return;
    }
    memcpy(buf, path, len + 1);
    for (char *p = buf + 1; *p; ++p) {
        if (*p == '/') {
            *p = '\0';
            (void)mkdir(buf, 0700);
            *p = '/';
        }
    }
    (void)mkdir(buf, 0700);
}

static int run_linux_webkit(const csg_window_opts_t *opts) {
    void *lib_gtk = dlopen("libgtk-3.so.0", RTLD_LAZY | RTLD_GLOBAL);
    if (!lib_gtk) {
        return -1;
    }
    void *lib_gobj = dlopen("libgobject-2.0.so.0", RTLD_LAZY | RTLD_GLOBAL);
    if (!lib_gobj) {
        return -1;
    }
    void *lib_wk = dlopen("libwebkit2gtk-4.1.so.0", RTLD_LAZY | RTLD_GLOBAL);
    if (!lib_wk) {
        lib_wk = dlopen("libwebkit2gtk-4.0.so.37", RTLD_LAZY | RTLD_GLOBAL);
    }
    if (!lib_wk) {
        return -1;
    }

    fn_gtk_init_check p_gtk_init_check = NULL;
    fn_gtk_window_new p_gtk_window_new = NULL;
    fn_gtk_window_set_title p_gtk_window_set_title = NULL;
    fn_gtk_window_set_default_size p_gtk_window_set_default_size = NULL;
    fn_gtk_window_set_position p_gtk_window_set_position = NULL;
    fn_gtk_container_add p_gtk_container_add = NULL;
    fn_gtk_widget_show_all p_gtk_widget_show_all = NULL;
    fn_gtk_main p_gtk_main = NULL;
    fn_gtk_main_quit p_gtk_main_quit = NULL;
    fn_g_signal_connect_data p_g_signal_connect_data = NULL;
    fn_g_object_set p_g_object_set = NULL;
    fn_webkit_website_data_manager_new p_wk_dm_new = NULL;
    fn_webkit_web_context_new_with_data_mgr p_wk_ctx_new = NULL;
    fn_webkit_web_view_new_with_context p_wk_new_ctx = NULL;
    fn_webkit_web_view_new p_wk_new = NULL;
    fn_webkit_web_view_get_settings p_wk_get_settings = NULL;
    fn_webkit_web_view_set_background_color p_wk_set_bg = NULL;
    fn_webkit_web_view_load_uri p_wk_load_uri = NULL;

    CSG_LOAD_SYM(p_gtk_init_check, lib_gtk, "gtk_init_check");
    CSG_LOAD_SYM(p_gtk_window_new, lib_gtk, "gtk_window_new");
    CSG_LOAD_SYM(p_gtk_window_set_title, lib_gtk, "gtk_window_set_title");
    CSG_LOAD_SYM(p_gtk_window_set_default_size, lib_gtk, "gtk_window_set_default_size");
    CSG_LOAD_SYM(p_gtk_window_set_position, lib_gtk, "gtk_window_set_position");
    CSG_LOAD_SYM(p_gtk_container_add, lib_gtk, "gtk_container_add");
    CSG_LOAD_SYM(p_gtk_widget_show_all, lib_gtk, "gtk_widget_show_all");
    CSG_LOAD_SYM(p_gtk_main, lib_gtk, "gtk_main");
    CSG_LOAD_SYM(p_gtk_main_quit, lib_gtk, "gtk_main_quit");
    CSG_LOAD_SYM(p_g_signal_connect_data, lib_gobj, "g_signal_connect_data");
    CSG_LOAD_SYM(p_g_object_set, lib_gobj, "g_object_set");
    CSG_LOAD_SYM(p_wk_dm_new, lib_wk, "webkit_website_data_manager_new");
    CSG_LOAD_SYM(p_wk_ctx_new, lib_wk, "webkit_web_context_new_with_website_data_manager");
    CSG_LOAD_SYM(p_wk_new_ctx, lib_wk, "webkit_web_view_new_with_context");
    CSG_LOAD_SYM(p_wk_new, lib_wk, "webkit_web_view_new");
    CSG_LOAD_SYM(p_wk_get_settings, lib_wk, "webkit_web_view_get_settings");
    CSG_LOAD_SYM(p_wk_set_bg, lib_wk, "webkit_web_view_set_background_color");
    CSG_LOAD_SYM(p_wk_load_uri, lib_wk, "webkit_web_view_load_uri");

    if (!p_gtk_init_check || !p_gtk_window_new || !p_gtk_window_set_title ||
        !p_gtk_window_set_default_size || !p_gtk_container_add ||
        !p_gtk_widget_show_all || !p_gtk_main || !p_gtk_main_quit ||
        !p_g_signal_connect_data || !p_wk_load_uri ||
        (!p_wk_new && !p_wk_new_ctx)) {
        return -1;
    }

    int fake_argc = 1;
    char prog[] = "darkmatter";
    char *fake_argv_buf[2];
    fake_argv_buf[0] = prog;
    fake_argv_buf[1] = NULL;
    char **fake_argv = fake_argv_buf;

    if (!p_gtk_init_check(&fake_argc, &fake_argv)) {
        return -1;
    }

    void *win = p_gtk_window_new(0); /* GTK_WINDOW_TOPLEVEL */
    if (!win) {
        return -1;
    }
    p_gtk_window_set_title(win, opts->title);
    p_gtk_window_set_default_size(win, opts->width, opts->height);
    if (p_gtk_window_set_position) {
        p_gtk_window_set_position(win, 1); /* GTK_WIN_POS_CENTER */
    }

    void *webview = NULL;
    const char *home = getenv("HOME");
    if (home && home[0] && p_wk_dm_new && p_wk_ctx_new && p_wk_new_ctx) {
        char data_dir[1024];
        char cache_dir[1024];
        int dn = snprintf(data_dir, sizeof(data_dir), "%s/.cantseegravity/webview-data", home);
        int cn = snprintf(cache_dir, sizeof(cache_dir), "%s/.cantseegravity/webview-cache", home);
        if (dn > 0 && (size_t)dn < sizeof(data_dir) && cn > 0 && (size_t)cn < sizeof(cache_dir)) {
            ensure_dir_p(data_dir);
            ensure_dir_p(cache_dir);
            void *dm = p_wk_dm_new("base-data-directory", data_dir,
                                   "base-cache-directory", cache_dir,
                                   (const char *)NULL);
            if (dm) {
                void *ctx = p_wk_ctx_new(dm);
                if (ctx) {
                    webview = p_wk_new_ctx(ctx);
                }
            }
        }
    }
    if (!webview && p_wk_new) {
        webview = p_wk_new();
    }
    if (!webview) {
        return -1;
    }

    if (p_wk_set_bg) {
        csg_gdk_rgba_t bg;
        bg.red = 5.0 / 255.0;
        bg.green = 0.0;
        bg.blue = 10.0 / 255.0;
        bg.alpha = 1.0;
        p_wk_set_bg(webview, &bg);
    }

    if (p_wk_get_settings && p_g_object_set) {
        void *settings = p_wk_get_settings(webview);
        if (settings) {
            p_g_object_set(settings,
                           "enable-javascript", 1,
                           "enable-webgl", 1,
                           "enable-developer-extras", 1,
                           "javascript-can-open-windows-automatically", 1,
                           (const char *)NULL);
        }
    }

    p_gtk_container_add(win, webview);
    (void)p_g_signal_connect_data(win, "destroy", p_gtk_main_quit, NULL, NULL, 0);
    p_wk_load_uri(webview, opts->url);
    p_gtk_widget_show_all(win);
    p_gtk_main();
    return 0;
}

static int run_linux_browser_fallback(const csg_window_opts_t *opts) {
    static const char *const browsers[] = {
        "google-chrome",
        "brave-browser",
        "brave",
        "chromium",
        "chromium-browser",
        NULL
    };
    char app_arg[1024];
    char size_arg[64];
    char profile_arg[1024];
    int an = snprintf(app_arg, sizeof(app_arg), "--app=%s", opts->url);
    int sn = snprintf(size_arg, sizeof(size_arg), "--window-size=%d,%d", opts->width, opts->height);
    if (an <= 0 || (size_t)an >= sizeof(app_arg) || sn <= 0 || (size_t)sn >= sizeof(size_arg)) {
        return 1;
    }

    profile_arg[0] = '\0';
    const char *home = getenv("HOME");
    if (home && home[0]) {
        char pdir[960];
        int pn = snprintf(pdir, sizeof(pdir), "%s/.cantseegravity/app-profile", home);
        if (pn > 0 && (size_t)pn < sizeof(pdir)) {
            ensure_dir_p(pdir);
            (void)snprintf(profile_arg, sizeof(profile_arg), "--user-data-dir=%s", pdir);
        }
    }

    for (size_t i = 0; browsers[i] != NULL; ++i) {
        pid_t pid = fork();
        if (pid == 0) {
            char *argv[6];
            int k = 0;
            argv[k++] = (char *)(uintptr_t)browsers[i];
            argv[k++] = app_arg;
            argv[k++] = size_arg;
            argv[k++] = (char *)(uintptr_t)"--class=Darkmatter";
            if (profile_arg[0]) {
                argv[k++] = profile_arg;
            }
            argv[k] = NULL;
            execvp(browsers[i], argv);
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

    pid_t pid = fork();
    if (pid == 0) {
        execlp("xdg-open", "xdg-open", opts->url, (char *)NULL);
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
    if (run_linux_webkit(opts) == 0) {
        return 0;
    }
    return run_linux_browser_fallback(opts);
}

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
                execl(mac_browsers[i], mac_browsers[i], app_arg, size_arg, (char *)NULL);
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
        char cmd[1400];
        int cn = snprintf(cmd, sizeof(cmd), "\"%s\" --app=%s --window-size=%d,%d",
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
