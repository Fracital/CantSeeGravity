#include "app/csg_tray.h"

#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
    size_t n;
    if (!dst || cap == 0u) {
        return;
    }
    if (!src) {
        dst[0] = '\0';
        return;
    }
    n = strlen(src);
    if (n >= cap) {
        n = cap - 1u;
    }
    if (n > 0u) {
        memcpy(dst, src, n);
    }
    dst[n] = '\0';
}

static bool ascii_ieq(const char *a, const char *b) {
    unsigned char ca;
    unsigned char cb;
    if (!a || !b) {
        return false;
    }
    while (*a != '\0' && *b != '\0') {
        ca = (unsigned char)*a++;
        cb = (unsigned char)*b++;
        if (ca >= 'A' && ca <= 'Z') {
            ca = (unsigned char)(ca + ('a' - 'A'));
        }
        if (cb >= 'A' && cb <= 'Z') {
            cb = (unsigned char)(cb + ('a' - 'A'));
        }
        if (ca != cb) {
            return false;
        }
    }
    return *a == '\0' && *b == '\0';
}

static const csg_tray_backend_spec_t k_backend_specs[4] = {
    {
        CSG_TRAY_BACKEND_NONE,
        "web-noop",
        "none",
        CSG_TRAY_ICON_1X_PATH,
        CSG_TRAY_ICON_2X_PATH,
        false,
        false,
        true
    },
    {
        CSG_TRAY_BACKEND_LINUX_SNI,
        "linux-sni",
        "StatusNotifierItem/X11",
        CSG_TRAY_ICON_1X_PATH,
        CSG_TRAY_ICON_2X_PATH,
        true,
        true,
        true
    },
    {
        CSG_TRAY_BACKEND_MACOS_NSSTATUSITEM,
        "macos-nsstatusitem",
        "NSStatusItem",
        CSG_TRAY_ICON_1X_PATH,
        CSG_TRAY_ICON_2X_PATH,
        true,
        true,
        true
    },
    {
        CSG_TRAY_BACKEND_WINDOWS_SHELL_NOTIFY,
        "windows-shell-notify",
        "Shell_NotifyIconW",
        CSG_TRAY_ICON_1X_PATH,
        CSG_TRAY_ICON_2X_PATH,
        false,
        true,
        true
    }
};

csg_tray_backend_t csg_tray_default_backend(void) {
#if defined(CSG_WASM) || defined(__EMSCRIPTEN__)
    return CSG_TRAY_BACKEND_NONE;
#elif defined(_WIN32)
    return CSG_TRAY_BACKEND_WINDOWS_SHELL_NOTIFY;
#elif defined(__APPLE__)
    return CSG_TRAY_BACKEND_MACOS_NSSTATUSITEM;
#elif defined(__linux__)
    return CSG_TRAY_BACKEND_LINUX_SNI;
#else
    return CSG_TRAY_BACKEND_NONE;
#endif
}

const csg_tray_backend_spec_t *csg_tray_get_backend_spec(csg_tray_backend_t backend) {
    size_t i;
    for (i = 0u; i < sizeof(k_backend_specs) / sizeof(k_backend_specs[0]); ++i) {
        if (k_backend_specs[i].backend == backend) {
            return &k_backend_specs[i];
        }
    }
    return &k_backend_specs[0];
}

const char *csg_tray_view_name(csg_tray_view_t view) {
    switch (view) {
        case CSG_TRAY_VIEW_HOME:        return "home";
        case CSG_TRAY_VIEW_CHAT:        return "chat";
        case CSG_TRAY_VIEW_SETTINGS:    return "settings";
        case CSG_TRAY_VIEW_PLUGINS:     return "plugins";
        case CSG_TRAY_VIEW_MCP:         return "mcp";
        case CSG_TRAY_VIEW_AUTOMATIONS: return "automations";
        default:                        return "home";
    }
}

csg_tray_view_t csg_tray_view_from_name(const char *name) {
    if (ascii_ieq(name, "chat")) {
        return CSG_TRAY_VIEW_CHAT;
    }
    if (ascii_ieq(name, "settings")) {
        return CSG_TRAY_VIEW_SETTINGS;
    }
    if (ascii_ieq(name, "plugins")) {
        return CSG_TRAY_VIEW_PLUGINS;
    }
    if (ascii_ieq(name, "mcp")) {
        return CSG_TRAY_VIEW_MCP;
    }
    if (ascii_ieq(name, "automations")) {
        return CSG_TRAY_VIEW_AUTOMATIONS;
    }
    return CSG_TRAY_VIEW_HOME;
}

bool csg_tray_format_running_agents(uint32_t running_agents, char *out, size_t cap) {
    int written;
    if (!out || cap == 0u) {
        return false;
    }
    if (running_agents == 0u) {
        copy_str(out, cap, CSG_TRAY_NO_AGENTS_LABEL);
        return strlen(CSG_TRAY_NO_AGENTS_LABEL) < cap;
    }
    if (running_agents == 1u) {
        written = snprintf(out, cap, "1 agent running");
    } else {
        written = snprintf(out, cap, "%u agents running", (unsigned int)running_agents);
    }
    if (written < 0 || (size_t)written >= cap) {
        out[cap - 1u] = '\0';
        return false;
    }
    return true;
}

bool csg_tray_format_tooltip(uint32_t running_agents, char *out, size_t cap) {
    char agents_buf[64];
    int written;
    if (!out || cap == 0u) {
        return false;
    }
    (void)csg_tray_format_running_agents(running_agents, agents_buf, sizeof(agents_buf));
    written = snprintf(out, cap, "%s - %s", CSG_TRAY_APP_NAME, agents_buf);
    if (written < 0 || (size_t)written >= cap) {
        out[cap - 1u] = '\0';
        return false;
    }
    return true;
}

void csg_tray_snapshot_clear(csg_tray_snapshot_t *snap) {
    if (!snap) {
        return;
    }
    memset(snap, 0, sizeof(*snap));
    snap->visible = true;
    snap->view = CSG_TRAY_VIEW_HOME;
    snap->sidebar_open = true;
    snap->aux_panel_open = false;
}

bool csg_tray_init(csg_tray_state_t *state, csg_tray_backend_t backend) {
    const csg_tray_backend_spec_t *spec;
    if (!state) {
        return false;
    }
    memset(state, 0, sizeof(*state));
    spec = csg_tray_get_backend_spec(backend);
    state->backend = spec->backend;
    state->initialized = true;
    state->visible = true;
    state->has_snapshot = false;
    state->quit_requested = false;
    state->running_agents = 0u;
    state->last_action = CSG_TRAY_ACTION_NONE;
    state->next_seq = 1u;
    csg_tray_snapshot_clear(&state->saved_snapshot);
    (void)csg_tray_format_tooltip(0u, state->tooltip, sizeof(state->tooltip));
    return true;
}

void csg_tray_set_callbacks(
    csg_tray_state_t *state,
    csg_tray_capture_cb on_hide_capture,
    csg_tray_restore_cb on_restore,
    csg_tray_action_cb on_action,
    void *user_data
) {
    if (!state) {
        return;
    }
    state->on_hide_capture = on_hide_capture;
    state->on_restore = on_restore;
    state->on_action = on_action;
    state->user_data = user_data;
}

bool csg_tray_set_running_agents(csg_tray_state_t *state, uint32_t count) {
    if (!state || !state->initialized) {
        return false;
    }
    state->running_agents = count;
    return csg_tray_format_tooltip(count, state->tooltip, sizeof(state->tooltip));
}

bool csg_tray_build_menu(
    const csg_tray_state_t *state,
    csg_tray_menu_item_t *out_items,
    size_t max_items,
    size_t *out_count
) {
    const char *toggle_label;
    if (!state || !state->initialized || !out_items || max_items < 5u) {
        return false;
    }
    memset(out_items, 0, max_items * sizeof(out_items[0]));

    toggle_label = state->visible ? "Hide " CSG_TRAY_APP_NAME : "Show " CSG_TRAY_APP_NAME;

    out_items[0].action = CSG_TRAY_ACTION_TOGGLE_WINDOW;
    copy_str(out_items[0].label, sizeof(out_items[0].label), toggle_label);
    out_items[0].enabled = true;
    out_items[0].is_separator = false;

    out_items[1].action = CSG_TRAY_ACTION_NEW_CONVERSATION;
    copy_str(out_items[1].label, sizeof(out_items[1].label), "New Conversation");
    out_items[1].enabled = true;
    out_items[1].is_separator = false;

    out_items[2].action = CSG_TRAY_ACTION_SETTINGS;
    copy_str(out_items[2].label, sizeof(out_items[2].label), "Settings");
    out_items[2].enabled = true;
    out_items[2].is_separator = false;

    out_items[3].action = CSG_TRAY_ACTION_NONE;
    out_items[3].label[0] = '\0';
    out_items[3].enabled = false;
    out_items[3].is_separator = true;

    out_items[4].action = CSG_TRAY_ACTION_QUIT;
    copy_str(out_items[4].label, sizeof(out_items[4].label), "Quit");
    out_items[4].enabled = true;
    out_items[4].is_separator = false;

    if (out_count) {
        *out_count = 5u;
    }
    return true;
}

static void sanitize_snapshot(csg_tray_snapshot_t *snap) {
    snap->conversation_id[CSG_TRAY_ID_MAX - 1u] = '\0';
    snap->settings_tab[CSG_TRAY_ID_MAX - 1u] = '\0';
    snap->open_menu_id[CSG_TRAY_ID_MAX - 1u] = '\0';
    snap->aux_tab_id[CSG_TRAY_ID_MAX - 1u] = '\0';
    if (snap->scroll_chat_top < 0.0) {
        snap->scroll_chat_top = 0.0;
    }
    if (snap->scroll_sidebar_top < 0.0) {
        snap->scroll_sidebar_top = 0.0;
    }
    if (snap->scroll_aux_top < 0.0) {
        snap->scroll_aux_top = 0.0;
    }
    if (snap->scroll_page_top < 0.0) {
        snap->scroll_page_top = 0.0;
    }
}

bool csg_tray_hide(csg_tray_state_t *state, const csg_tray_snapshot_t *snapshot) {
    if (!state || !state->initialized) {
        return false;
    }
    if (snapshot) {
        state->saved_snapshot = *snapshot;
        sanitize_snapshot(&state->saved_snapshot);
        state->saved_snapshot.visible = false;
        state->saved_snapshot.snapshot_seq = state->next_seq++;
        state->has_snapshot = true;
    } else if (state->visible) {
        /* Only recapture when transitioning from visible -> hidden so a
         * repeated hide does not clobber the already-saved UI snapshot. */
        if (state->on_hide_capture) {
            csg_tray_snapshot_t captured;
            csg_tray_snapshot_clear(&captured);
            if (state->on_hide_capture(&captured, state->user_data)) {
                state->saved_snapshot = captured;
                sanitize_snapshot(&state->saved_snapshot);
            }
        }
        state->saved_snapshot.visible = false;
        state->saved_snapshot.snapshot_seq = state->next_seq++;
        state->has_snapshot = true;
    }
    state->visible = false;
    return true;
}

bool csg_tray_restore(csg_tray_state_t *state, csg_tray_snapshot_t *out_snapshot) {
    if (!state || !state->initialized) {
        return false;
    }
    state->visible = true;
    state->saved_snapshot.visible = true;
    if (out_snapshot) {
        *out_snapshot = state->saved_snapshot;
    }
    if (state->on_restore) {
        state->on_restore(&state->saved_snapshot, state->user_data);
    }
    return true;
}

bool csg_tray_toggle(
    csg_tray_state_t *state,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
) {
    if (!state || !state->initialized) {
        return false;
    }
    if (state->visible) {
        return csg_tray_hide(state, current_snapshot);
    }
    return csg_tray_restore(state, out_restored);
}

bool csg_tray_on_click(
    csg_tray_state_t *state,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
) {
    return csg_tray_toggle(state, current_snapshot, out_restored);
}

bool csg_tray_trigger_action(
    csg_tray_state_t *state,
    csg_tray_action_t action,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
) {
    if (!state || !state->initialized) {
        return false;
    }
    state->last_action = action;
    switch (action) {
        case CSG_TRAY_ACTION_TOGGLE_WINDOW:
            if (!csg_tray_toggle(state, current_snapshot, out_restored)) {
                return false;
            }
            break;
        case CSG_TRAY_ACTION_NEW_CONVERSATION:
        case CSG_TRAY_ACTION_SETTINGS:
            if (!state->visible) {
                (void)csg_tray_restore(state, out_restored);
            } else if (out_restored) {
                *out_restored = state->saved_snapshot;
                out_restored->visible = true;
            }
            break;
        case CSG_TRAY_ACTION_QUIT:
            state->quit_requested = true;
            break;
        case CSG_TRAY_ACTION_NONE:
        default:
            return false;
    }
    if (state->on_action) {
        state->on_action(action, state->user_data);
    }
    return true;
}
