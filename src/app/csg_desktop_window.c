/*
 * Cross-platform native desktop window launcher for Darkmatter.
 *
 * Pure ISO C11 with zero link-time GUI SDK dependencies so Zig cross-compiles
 * all 5 desktop targets cleanly:
 *   - Linux:   dlopen GTK3 + WebKit2GTK-4.1 (or 4.0) frameless persistent webview
 *              window with JS bridge (window.__CSG_IS_DESKTOP__ = true,
 *              minimize/maximize/close/drag via window.webkit.messageHandlers.csg);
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
typedef void (*fn_gtk_window_set_decorated)(void *window, int setting);
typedef void (*fn_gtk_window_iconify)(void *window);
typedef void (*fn_gtk_window_maximize)(void *window);
typedef void (*fn_gtk_window_unmaximize)(void *window);
typedef int (*fn_gtk_window_is_maximized)(void *window);
typedef void (*fn_gtk_window_close)(void *window);
typedef void (*fn_gtk_window_begin_move_drag)(void *window, int button, int root_x, int root_y, unsigned int timestamp);
typedef void (*fn_gtk_container_add)(void *container, void *widget);
typedef void (*fn_gtk_widget_show_all)(void *widget);
typedef void (*fn_gtk_main)(void);
typedef void (*fn_gtk_main_quit)(void);

typedef void *(*fn_gdk_display_get_default)(void);
typedef void *(*fn_gdk_display_get_default_seat)(void *display);
typedef void *(*fn_gdk_seat_get_pointer)(void *seat);
typedef void (*fn_gdk_device_get_position)(void *device, void **screen, int *x, int *y);

typedef unsigned long (*fn_g_signal_connect_data)(
    void *instance,
    const char *detailed_signal,
    void (*c_handler)(void),
    void *data,
    void *destroy_data,
    int connect_flags);
typedef void (*fn_g_object_set)(void *object, const char *first_property_name, ...);
typedef void *(*fn_g_object_new)(unsigned long object_type, const char *first_property_name, ...);
typedef void (*fn_g_free)(void *mem);

typedef unsigned long (*fn_webkit_web_view_get_type)(void);
typedef void *(*fn_webkit_website_data_manager_new)(const char *first_property_name, ...);
typedef void *(*fn_webkit_web_context_new_with_data_mgr)(void *data_mgr);
typedef void (*fn_webkit_web_context_set_cache_model)(void *context, int model);
typedef void (*fn_webkit_web_context_set_process_model)(void *context, int model);
typedef void *(*fn_webkit_web_view_new_with_context)(void *context);
typedef void *(*fn_webkit_web_view_new_with_ucm)(void *ucm);
typedef void *(*fn_webkit_web_view_new)(void);
typedef void *(*fn_webkit_web_view_get_settings)(void *web_view);
typedef void (*fn_webkit_web_view_set_background_color)(void *web_view, const csg_gdk_rgba_t *rgba);
typedef void (*fn_webkit_web_view_load_uri)(void *web_view, const char *uri);
typedef void (*fn_webkit_settings_set_ua_app)(void *settings, const char *app_name, const char *app_version);

typedef void *(*fn_webkit_ucm_new)(void);
typedef int (*fn_webkit_ucm_register_handler)(void *ucm, const char *name);
typedef void (*fn_webkit_ucm_add_script)(void *ucm, void *script);
typedef void *(*fn_webkit_user_script_new)(
    const char *source,
    int injected_frames,
    int injection_time,
    const char *const *allow_list,
    const char *const *block_list);
typedef void *(*fn_webkit_js_result_get_js_value)(void *js_result);
typedef char *(*fn_jsc_value_to_string)(void *value);

typedef struct csg_wk_bridge {
    void *win;
    fn_gtk_window_iconify p_iconify;
    fn_gtk_window_maximize p_maximize;
    fn_gtk_window_unmaximize p_unmaximize;
    fn_gtk_window_is_maximized p_is_maximized;
    fn_gtk_window_close p_close;
    fn_gtk_window_begin_move_drag p_begin_drag;
    fn_gdk_display_get_default p_gdk_disp;
    fn_gdk_display_get_default_seat p_gdk_seat;
    fn_gdk_seat_get_pointer p_gdk_ptr;
    fn_gdk_device_get_position p_gdk_pos;
    fn_webkit_js_result_get_js_value p_js_val;
    fn_jsc_value_to_string p_jsc_to_str;
    fn_g_free p_g_free;
} csg_wk_bridge_t;

static csg_wk_bridge_t g_wk_bridge;

static const char *const CSG_DESKTOP_INIT_JS =
    "(function(){"
    "try{window.__CSG_IS_DESKTOP__=true;window.csgDesktop=true;"
    "window.__CSG_WISP_URL__='wss://wisp.baby/wisp/';"
    "window.__CSG_API_BASE__='https://api.kali.best';}catch(_){}"
    "var post=function(msg){try{if(window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.csg){window.webkit.messageHandlers.csg.postMessage(msg);}}catch(_){}};"
    "document.addEventListener('click',function(ev){"
    "var t=ev.target&&ev.target.closest?ev.target.closest('[data-testid=\"window-control-minimize\"],[data-testid=\"window-control-maximize\"],[data-testid=\"window-control-close\"]'):null;"
    "if(!t)return;"
    "var tid=t.getAttribute('data-testid');"
    "if(tid==='window-control-minimize')post('minimize');"
    "else if(tid==='window-control-maximize')post('maximize');"
    "else if(tid==='window-control-close')post('close');"
    "},true);"
    "document.addEventListener('mousedown',function(ev){"
    "if(ev.button!==0)return;"
    "var bar=ev.target&&ev.target.closest?ev.target.closest('#agy-browser-tabstrip.agy-tabstrip--top'):null;"
    "if(!bar)return;"
    "if(ev.target.closest('button,a,input,select,textarea,.agy-tab,.agy-tab-close,.agy-tabstrip-action,.agy-tabstrip-winbtn,.agy-tabstrip-new,.agy-tabstrip-scroll-btn,.agy-tabstrip-profile,[data-no-drag]'))return;"
    "post('drag');"
    "},true);"
    "document.addEventListener('dblclick',function(ev){"
    "var bar=ev.target&&ev.target.closest?ev.target.closest('#agy-browser-tabstrip.agy-tabstrip--top'):null;"
    "if(!bar)return;"
    "if(ev.target.closest('button,a,input,select,textarea,.agy-tab,.agy-tab-close,.agy-tabstrip-action,.agy-tabstrip-winbtn,.agy-tabstrip-new,.agy-tabstrip-scroll-btn,.agy-tabstrip-profile,[data-no-drag]'))return;"
    "post('maximize');"
    "},true);"
    "})();";

static void on_wk_script_message(void *ucm, void *js_result, void *user_data) {
    (void)ucm;
    (void)user_data;
    if (!g_wk_bridge.win || !js_result || !g_wk_bridge.p_js_val || !g_wk_bridge.p_jsc_to_str) {
        return;
    }
    void *val = g_wk_bridge.p_js_val(js_result);
    if (!val) {
        return;
    }
    char *msg = g_wk_bridge.p_jsc_to_str(val);
    if (!msg) {
        return;
    }
    if (strcmp(msg, "minimize") == 0) {
        if (g_wk_bridge.p_iconify) g_wk_bridge.p_iconify(g_wk_bridge.win);
    } else if (strcmp(msg, "maximize") == 0) {
        if (g_wk_bridge.p_is_maximized && g_wk_bridge.p_unmaximize && g_wk_bridge.p_maximize) {
            if (g_wk_bridge.p_is_maximized(g_wk_bridge.win)) {
                g_wk_bridge.p_unmaximize(g_wk_bridge.win);
            } else {
                g_wk_bridge.p_maximize(g_wk_bridge.win);
            }
        }
    } else if (strcmp(msg, "close") == 0) {
        if (g_wk_bridge.p_close) g_wk_bridge.p_close(g_wk_bridge.win);
    } else if (strcmp(msg, "drag") == 0) {
        if (g_wk_bridge.p_begin_drag && g_wk_bridge.p_gdk_disp &&
            g_wk_bridge.p_gdk_seat && g_wk_bridge.p_gdk_ptr && g_wk_bridge.p_gdk_pos) {
            void *disp = g_wk_bridge.p_gdk_disp();
            void *seat = disp ? g_wk_bridge.p_gdk_seat(disp) : NULL;
            void *ptr = seat ? g_wk_bridge.p_gdk_ptr(seat) : NULL;
            if (ptr) {
                int rx = 0, ry = 0;
                void *scr = NULL;
                g_wk_bridge.p_gdk_pos(ptr, &scr, &rx, &ry);
                g_wk_bridge.p_begin_drag(g_wk_bridge.win, 1, rx, ry, 0u);
            }
        }
    }
    if (g_wk_bridge.p_g_free) {
        g_wk_bridge.p_g_free(msg);
    }
}

/* Load a function pointer from dlsym without triggering -Wpedantic object->func cast. */
static void *csg_dlsym_raw(void *lib, const char *name) {
    return dlsym(lib, name);
}

#define CSG_LOAD_SYM(out_var, lib, name)               \
    do {                                               \
        void *csg_sym_ = csg_dlsym_raw(lib, name);     \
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
    if (!lib_gtk) return -1;
    void *lib_gdk = dlopen("libgdk-3.so.0", RTLD_LAZY | RTLD_GLOBAL);
    void *lib_gobj = dlopen("libgobject-2.0.so.0", RTLD_LAZY | RTLD_GLOBAL);
    if (!lib_gobj) return -1;
    void *lib_glib = dlopen("libglib-2.0.so.0", RTLD_LAZY | RTLD_GLOBAL);
    void *lib_wk = dlopen("libwebkit2gtk-4.1.so.0", RTLD_LAZY | RTLD_GLOBAL);
    int wk_ver = 41;
    if (!lib_wk) {
        lib_wk = dlopen("libwebkit2gtk-4.0.so.37", RTLD_LAZY | RTLD_GLOBAL);
        wk_ver = 40;
    }
    if (!lib_wk) return -1;
    void *lib_jsc = dlopen(wk_ver == 41 ? "libjavascriptcoregtk-4.1.so.0" : "libjavascriptcoregtk-4.0.so.18",
                           RTLD_LAZY | RTLD_GLOBAL);

    fn_gtk_init_check p_gtk_init_check = NULL;
    fn_gtk_window_new p_gtk_window_new = NULL;
    fn_gtk_window_set_title p_gtk_window_set_title = NULL;
    fn_gtk_window_set_default_size p_gtk_window_set_default_size = NULL;
    fn_gtk_window_set_position p_gtk_window_set_position = NULL;
    fn_gtk_window_set_decorated p_gtk_window_set_decorated = NULL;
    fn_gtk_container_add p_gtk_container_add = NULL;
    fn_gtk_widget_show_all p_gtk_widget_show_all = NULL;
    fn_gtk_main p_gtk_main = NULL;
    fn_gtk_main_quit p_gtk_main_quit = NULL;
    fn_g_signal_connect_data p_g_signal_connect_data = NULL;
    fn_g_object_set p_g_object_set = NULL;
    fn_g_object_new p_g_object_new = NULL;
    fn_webkit_web_view_get_type p_wk_get_type = NULL;
    fn_webkit_website_data_manager_new p_wk_dm_new = NULL;
    fn_webkit_web_context_new_with_data_mgr p_wk_ctx_new = NULL;
    fn_webkit_web_context_set_cache_model p_wk_ctx_set_cache = NULL;
    fn_webkit_web_context_set_process_model p_wk_ctx_set_proc = NULL;
    fn_webkit_web_view_new_with_context p_wk_new_ctx = NULL;
    fn_webkit_web_view_new_with_ucm p_wk_new_ucm = NULL;
    fn_webkit_web_view_new p_wk_new = NULL;
    fn_webkit_web_view_get_settings p_wk_get_settings = NULL;
    fn_webkit_web_view_set_background_color p_wk_set_bg = NULL;
    fn_webkit_web_view_load_uri p_wk_load_uri = NULL;
    fn_webkit_settings_set_ua_app p_wk_set_ua = NULL;
    fn_webkit_ucm_new p_ucm_new = NULL;
    fn_webkit_ucm_register_handler p_ucm_reg = NULL;
    fn_webkit_ucm_add_script p_ucm_add_script = NULL;
    fn_webkit_user_script_new p_us_new = NULL;

    memset(&g_wk_bridge, 0, sizeof(g_wk_bridge));

    CSG_LOAD_SYM(p_gtk_init_check, lib_gtk, "gtk_init_check");
    CSG_LOAD_SYM(p_gtk_window_new, lib_gtk, "gtk_window_new");
    CSG_LOAD_SYM(p_gtk_window_set_title, lib_gtk, "gtk_window_set_title");
    CSG_LOAD_SYM(p_gtk_window_set_default_size, lib_gtk, "gtk_window_set_default_size");
    CSG_LOAD_SYM(p_gtk_window_set_position, lib_gtk, "gtk_window_set_position");
    CSG_LOAD_SYM(p_gtk_window_set_decorated, lib_gtk, "gtk_window_set_decorated");
    CSG_LOAD_SYM(g_wk_bridge.p_iconify, lib_gtk, "gtk_window_iconify");
    CSG_LOAD_SYM(g_wk_bridge.p_maximize, lib_gtk, "gtk_window_maximize");
    CSG_LOAD_SYM(g_wk_bridge.p_unmaximize, lib_gtk, "gtk_window_unmaximize");
    CSG_LOAD_SYM(g_wk_bridge.p_is_maximized, lib_gtk, "gtk_window_is_maximized");
    CSG_LOAD_SYM(g_wk_bridge.p_close, lib_gtk, "gtk_window_close");
    CSG_LOAD_SYM(g_wk_bridge.p_begin_drag, lib_gtk, "gtk_window_begin_move_drag");
    CSG_LOAD_SYM(p_gtk_container_add, lib_gtk, "gtk_container_add");
    CSG_LOAD_SYM(p_gtk_widget_show_all, lib_gtk, "gtk_widget_show_all");
    CSG_LOAD_SYM(p_gtk_main, lib_gtk, "gtk_main");
    CSG_LOAD_SYM(p_gtk_main_quit, lib_gtk, "gtk_main_quit");

    if (lib_gdk) {
        CSG_LOAD_SYM(g_wk_bridge.p_gdk_disp, lib_gdk, "gdk_display_get_default");
        CSG_LOAD_SYM(g_wk_bridge.p_gdk_seat, lib_gdk, "gdk_display_get_default_seat");
        CSG_LOAD_SYM(g_wk_bridge.p_gdk_ptr, lib_gdk, "gdk_seat_get_pointer");
        CSG_LOAD_SYM(g_wk_bridge.p_gdk_pos, lib_gdk, "gdk_device_get_position");
    }

    CSG_LOAD_SYM(p_g_signal_connect_data, lib_gobj, "g_signal_connect_data");
    CSG_LOAD_SYM(p_g_object_set, lib_gobj, "g_object_set");
    CSG_LOAD_SYM(p_g_object_new, lib_gobj, "g_object_new");
    if (lib_glib) {
        CSG_LOAD_SYM(g_wk_bridge.p_g_free, lib_glib, "g_free");
    }

    CSG_LOAD_SYM(p_wk_get_type, lib_wk, "webkit_web_view_get_type");
    CSG_LOAD_SYM(p_wk_dm_new, lib_wk, "webkit_website_data_manager_new");
    CSG_LOAD_SYM(p_wk_ctx_new, lib_wk, "webkit_web_context_new_with_website_data_manager");
    CSG_LOAD_SYM(p_wk_ctx_set_cache, lib_wk, "webkit_web_context_set_cache_model");
    CSG_LOAD_SYM(p_wk_ctx_set_proc, lib_wk, "webkit_web_context_set_process_model");
    CSG_LOAD_SYM(p_wk_new_ctx, lib_wk, "webkit_web_view_new_with_context");
    CSG_LOAD_SYM(p_wk_new_ucm, lib_wk, "webkit_web_view_new_with_user_content_manager");
    CSG_LOAD_SYM(p_wk_new, lib_wk, "webkit_web_view_new");
    CSG_LOAD_SYM(p_wk_get_settings, lib_wk, "webkit_web_view_get_settings");
    CSG_LOAD_SYM(p_wk_set_bg, lib_wk, "webkit_web_view_set_background_color");
    CSG_LOAD_SYM(p_wk_load_uri, lib_wk, "webkit_web_view_load_uri");
    CSG_LOAD_SYM(p_wk_set_ua, lib_wk, "webkit_settings_set_user_agent_with_application_details");
    CSG_LOAD_SYM(p_ucm_new, lib_wk, "webkit_user_content_manager_new");
    CSG_LOAD_SYM(p_ucm_reg, lib_wk, "webkit_user_content_manager_register_script_message_handler");
    CSG_LOAD_SYM(p_ucm_add_script, lib_wk, "webkit_user_content_manager_add_script");
    CSG_LOAD_SYM(p_us_new, lib_wk, "webkit_user_script_new");
    CSG_LOAD_SYM(g_wk_bridge.p_js_val, lib_wk, "webkit_javascript_result_get_js_value");
    if (lib_jsc) {
        CSG_LOAD_SYM(g_wk_bridge.p_jsc_to_str, lib_jsc, "jsc_value_to_string");
    }

    if (!p_gtk_init_check || !p_gtk_window_new || !p_gtk_window_set_title ||
        !p_gtk_window_set_default_size || !p_gtk_container_add ||
        !p_gtk_widget_show_all || !p_gtk_main || !p_gtk_main_quit ||
        !p_g_signal_connect_data || !p_wk_load_uri ||
        (!p_wk_new && !p_wk_new_ctx && !p_wk_new_ucm)) {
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
    g_wk_bridge.win = win;
    p_gtk_window_set_title(win, opts->title);
    p_gtk_window_set_default_size(win, opts->width, opts->height);
    if (p_gtk_window_set_position) {
        p_gtk_window_set_position(win, 1); /* GTK_WIN_POS_CENTER */
    }

    void *ucm = NULL;
    int have_bridge = 0;
    if (p_ucm_new && p_ucm_reg && p_ucm_add_script && p_us_new &&
        g_wk_bridge.p_js_val && g_wk_bridge.p_jsc_to_str) {
        ucm = p_ucm_new();
        if (ucm) {
            if (p_ucm_reg(ucm, "csg")) {
                void (*handler_cb)(void) = NULL;
                void (*typed_cb)(void *, void *, void *) = on_wk_script_message;
                memcpy(&handler_cb, &typed_cb, sizeof(handler_cb));
                (void)p_g_signal_connect_data(ucm, "script-message-received::csg", handler_cb, NULL, NULL, 0);
                /* INJECT_TOP_FRAME=1, INJECT_AT_DOCUMENT_START=0 */
                void *script = p_us_new(CSG_DESKTOP_INIT_JS, 1, 0, NULL, NULL);
                if (script) {
                    p_ucm_add_script(ucm, script);
                }
                have_bridge = 1;
            }
        }
    }

    void *ctx = NULL;
    const char *home = getenv("HOME");
    if (home && home[0] && p_wk_dm_new && p_wk_ctx_new) {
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
                ctx = p_wk_ctx_new(dm);
                if (ctx && p_wk_ctx_set_cache) {
                    p_wk_ctx_set_cache(ctx, 2 /* WEBKIT_CACHE_MODEL_WEB_BROWSER */);
                }
                if (ctx && p_wk_ctx_set_proc) {
                    p_wk_ctx_set_proc(ctx, 1 /* WEBKIT_PROCESS_MODEL_MULTIPLE_SECONDARY_PROCESSES */);
                }
            }
        }
    }

    void *webview = NULL;
    if (ctx && ucm && p_g_object_new && p_wk_get_type) {
        webview = p_g_object_new(p_wk_get_type(),
                                 "web-context", ctx,
                                 "user-content-manager", ucm,
                                 (const char *)NULL);
    }
    if (!webview && ucm && p_wk_new_ucm) {
        webview = p_wk_new_ucm(ucm);
    }
    if (!webview && ctx && p_wk_new_ctx) {
        webview = p_wk_new_ctx(ctx);
    }
    if (!webview && p_wk_new) {
        webview = p_wk_new();
    }
    if (!webview) {
        return -1;
    }

    /* Drop native OS titlebar only when the in-app window-control bridge is active. */
    if (have_bridge && p_gtk_window_set_decorated) {
        p_gtk_window_set_decorated(win, 0);
    }

    if (p_wk_set_bg) {
        csg_gdk_rgba_t bg;
        bg.red = 0.0;
        bg.green = 0.0;
        bg.blue = 0.0;
        bg.alpha = 1.0;
        p_wk_set_bg(webview, &bg);
    }

    if (p_wk_get_settings && p_g_object_set) {
        void *settings = p_wk_get_settings(webview);
        if (settings) {
            p_g_object_set(settings,
                           "enable-javascript", 1,
                           "hardware-acceleration-policy", 1, /* WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS */
                           "enable-webgl", 1,
                           "enable-accelerated-2d-canvas", 1,
                           "enable-smooth-scrolling", 1,
                           "enable-page-cache", 1,
                           "enable-dns-prefetching", 1,
                           "enable-html5-local-storage", 1,
                           "enable-html5-database", 1,
                           "enable-developer-extras", 1,
                           "javascript-can-open-windows-automatically", 1,
                           (const char *)NULL);
            if (p_wk_set_ua) {
                p_wk_set_ua(settings, "DarkmatterDesktop", "0.1.0");
            }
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
            char *argv[16];
            int k = 0;
            argv[k++] = (char *)(uintptr_t)browsers[i];
            argv[k++] = app_arg;
            argv[k++] = size_arg;
            argv[k++] = (char *)(uintptr_t)"--class=Darkmatter";
            argv[k++] = (char *)(uintptr_t)"--enable-gpu-rasterization";
            argv[k++] = (char *)(uintptr_t)"--enable-zero-copy";
            argv[k++] = (char *)(uintptr_t)"--ignore-gpu-blocklist";
            argv[k++] = (char *)(uintptr_t)"--disable-background-timer-throttling";
            argv[k++] = (char *)(uintptr_t)"--disable-renderer-backgrounding";
            argv[k++] = (char *)(uintptr_t)"--disable-backgrounding-occluded-windows";
            argv[k++] = (char *)(uintptr_t)"--no-first-run";
            argv[k++] = (char *)(uintptr_t)"--no-default-browser-check";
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
