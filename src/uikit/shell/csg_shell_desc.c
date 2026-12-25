#include "csg_shell_desc.h"

#include <string.h>

/* All geometry rects taken directly from parity/dom/geometry.json (1829x983). */
static const csg_shell_node_t k_shell_nodes[] = {
    {
        .id = 0, .parent_id = 0, .tag = "div", .dom_id = "root",
        .classes = "agy-shell flex w-full h-full overflow-hidden",
        .text = NULL,
        .x = 0.0f, .y = 0.0f, .w = 1829.0f, .h = 983.0f, .event_id = CSG_EVT_NONE,
    },
    {
        .id = 1, .parent_id = 0, .tag = "aside", .dom_id = "csg-sidebar",
        .classes = "agy-sidebar flex flex-col h-full shrink-0",
        .text = NULL,
        .x = 0.0f, .y = 0.0f, .w = 256.0f, .h = 983.0f, .event_id = CSG_EVT_NONE,
    },
    {
        .id = 2, .parent_id = 1, .tag = "div", .dom_id = "csg-sidebar-header",
        .classes = "flex items-center justify-between px-3",
        .text = "Antigravity",
        .x = 0.0f, .y = 0.0f, .w = 256.0f, .h = 40.0f, .event_id = CSG_EVT_NONE,
    },
    {
        .id = 3, .parent_id = 1, .tag = "button", .dom_id = "csg-btn-new-chat",
        .classes = "agy-nav-btn",
        .text = "New Conversation",
        .x = 8.0f, .y = 48.0f, .w = 240.0f, .h = 32.0f, .event_id = CSG_EVT_NEW_CONVERSATION,
    },
    {
        .id = 4, .parent_id = 1, .tag = "button", .dom_id = "csg-btn-automations",
        .classes = "agy-nav-btn",
        .text = "Automations",
        .x = 8.0f, .y = 84.0f, .w = 240.0f, .h = 32.0f, .event_id = CSG_EVT_OPEN_AUTOMATIONS,
    },
    {
        .id = 5, .parent_id = 1, .tag = "button", .dom_id = "csg-btn-plugins",
        .classes = "agy-nav-btn",
        .text = "Plugins",
        .x = 8.0f, .y = 120.0f, .w = 240.0f, .h = 32.0f, .event_id = CSG_EVT_OPEN_PLUGINS,
    },
    {
        .id = 6, .parent_id = 1, .tag = "button", .dom_id = "csg-btn-settings",
        .classes = "agy-nav-btn mt-auto",
        .text = "Settings",
        .x = 8.0f, .y = 943.0f, .w = 240.0f, .h = 32.0f, .event_id = CSG_EVT_OPEN_SETTINGS,
    },
    {
        .id = 7, .parent_id = 0, .tag = "main", .dom_id = "csg-main",
        .classes = "agy-sheet browser-hole-ancestor relative z-0 flex-1 flex flex-col min-w-0 min-h-0 h-full",
        .text = NULL,
        .x = 257.0f, .y = 0.0f, .w = 1572.0f, .h = 983.0f, .event_id = CSG_EVT_NONE,
    },
    {
        .id = 8, .parent_id = 7, .tag = "header", .dom_id = "csg-topbar",
        .classes = "flex items-center justify-between px-4 shrink-0",
        .text = "Darcy Reed · Ultra",
        .x = 257.0f, .y = 0.0f, .w = 1572.0f, .h = 40.0f, .event_id = CSG_EVT_NONE,
    },
    {
        /* parity/dom/geometry.json idx=788 */
        .id = 9, .parent_id = 7, .tag = "div", .dom_id = "csg-hero",
        .classes = "flex flex-col items-center select-none",
        .text = NULL,
        .x = 835.1f, .y = 312.5f, .w = 407.9f, .h = 168.0f, .event_id = CSG_EVT_NONE,
    },
    {
        /* parity/dom/geometry.json idx=789, parity/assets/svg_icons.json idx=72 */
        .id = 10, .parent_id = 9, .tag = "svg", .dom_id = "csg-hero-mark",
        .classes = "home-greeting-mark text-foreground transition-all",
        .text = NULL,
        .x = 983.0f, .y = 312.5f, .w = 112.0f, .h = 112.0f, .event_id = CSG_EVT_NONE,
    },
    {
        /* parity/dom/geometry.json idx=791 */
        .id = 11, .parent_id = 9, .tag = "h1", .dom_id = "csg-welcome-heading",
        .classes = "home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground",
        .text = "Welcome back, Darcy.",
        .x = 835.1f, .y = 448.5f, .w = 407.9f, .h = 32.0f, .event_id = CSG_EVT_NONE,
    },
    {
        /* parity/dom/geometry.json idx=817 (.surface-composer) */
        .id = 12, .parent_id = 7, .tag = "section", .dom_id = "csg-composer",
        .classes = "surface-composer relative",
        .text = NULL,
        .x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 118.0f, .event_id = CSG_EVT_NONE,
    },
    {
        /* C-driven snow particle canvas positioned over the composer */
        .id = 13, .parent_id = 12, .tag = "canvas", .dom_id = "csg-snow-canvas",
        .classes = "csg-snow-layer pointer-events-none",
        .text = NULL,
        .x = 655.0f, .y = 705.0f, .w = 768.0f, .h = 140.0f, .event_id = CSG_EVT_TOGGLE_SNOW,
    },
    {
        /* parity/dom/geometry.json idx=847 (.surface-composer-card) */
        .id = 14, .parent_id = 12, .tag = "div", .dom_id = "csg-composer-card",
        .classes = "surface-composer-card",
        .text = "Ask anything, @ to mention, / for actions",
        .x = 656.0f, .y = 870.0f, .w = 766.0f, .h = 80.0f, .event_id = CSG_EVT_SUBMIT_PROMPT,
    },
    {
        .id = 15, .parent_id = 14, .tag = "button", .dom_id = "csg-model-picker",
        .classes = "agy-pill-btn",
        .text = "Orchestrator Gemini Neon Medium",
        .x = 696.0f, .y = 918.0f, .w = 240.0f, .h = 26.0f, .event_id = CSG_EVT_OPEN_MODEL_PICKER,
    },
    {
        .id = 16, .parent_id = 14, .tag = "button", .dom_id = "csg-exec-mode",
        .classes = "agy-pill-btn",
        .text = "Turbo",
        .x = 1310.0f, .y = 918.0f, .w = 68.0f, .h = 26.0f, .event_id = CSG_EVT_OPEN_EXEC_MODE,
    },
};

static const csg_shell_token_t k_tokens_dark[] = {
    { "--background", "#070708" },
    { "--sidebar", "#111114" },
    { "--card", "#131317" },
    { "--foreground", "#FFFFFF" },
    { "--secondary-foreground", "#BCBDC6" },
    { "--muted-foreground", "#87888F" },
    { "--primary", "#2F71E3" },
    { "--border", "rgb(255 255 255 / 0.06)" },
    { "--card-border", "rgb(255 255 255 / 0.08)" },
    { "--snow-ridge-top", "-8px" },
    { "--snow-dismiss-top", "-97px" },
};

static const csg_shell_token_t k_tokens_darcy_pink[] = {
    { "--csg-bg-app", "#c93678" },
    { "--csg-bg-sidebar", "#bc2f6f" },
    { "--csg-bg-composer", "#b82d6b" },
    { "--csg-bg-card", "#b22b67" },
    { "--csg-text-primary", "#fff5fa" },
    { "--csg-border-subtle", "rgba(240, 138, 184, 0.40)" },
    { "--csg-snow-default", "1" },
};

static const csg_shell_token_t k_tokens_light[] = {
    { "--csg-bg-app", "#ffffff" },
    { "--csg-bg-sidebar", "#f7f7f8" },
    { "--csg-bg-composer", "#ffffff" },
    { "--csg-bg-card", "#f4f4f5" },
    { "--csg-text-primary", "#18181b" },
    { "--csg-border-subtle", "rgba(0, 0, 0, 0.10)" },
    { "--csg-snow-default", "0" },
};

static const csg_shell_token_t k_tokens_snow[] = {
    { "--csg-bg-app", "#0e1726" },
    { "--csg-bg-sidebar", "#132035" },
    { "--csg-bg-composer", "#192a44" },
    { "--csg-bg-card", "#15243b" },
    { "--csg-text-primary", "#f0f9ff" },
    { "--csg-border-subtle", "rgba(203, 231, 255, 0.20)" },
    { "--csg-snow-default", "1" },
};

static const csg_shell_event_binding_t k_shell_events[] = {
    { CSG_EVT_NEW_CONVERSATION,  "click",   "ide.new_conversation" },
    { CSG_EVT_OPEN_AUTOMATIONS,  "click",   "ide.open_automations" },
    { CSG_EVT_OPEN_PLUGINS,      "click",   "ide.open_plugins" },
    { CSG_EVT_OPEN_SETTINGS,     "click",   "ide.open_settings" },
    { CSG_EVT_OPEN_SEARCH,       "click",   "ide.open_search" },
    { CSG_EVT_OPEN_MODEL_PICKER, "click",   "ide.open_model_picker" },
    { CSG_EVT_OPEN_EXEC_MODE,    "click",   "ide.open_exec_mode" },
    { CSG_EVT_SUBMIT_PROMPT,     "keydown", "ide.submit_prompt" },
    { CSG_EVT_TOGGLE_SNOW,       "custom",  "snow.toggle" },
};

const csg_shell_node_t *csg_shell_nodes(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_shell_nodes) / sizeof(k_shell_nodes[0]);
    }
    return k_shell_nodes;
}

const csg_shell_token_t *csg_shell_tokens(csg_theme_id_t theme, size_t *out_count) {
    switch (theme) {
        case CSG_THEME_DARCY_PINK:
            if (out_count) *out_count = sizeof(k_tokens_darcy_pink) / sizeof(k_tokens_darcy_pink[0]);
            return k_tokens_darcy_pink;
        case CSG_THEME_STOCK_LIGHT:
            if (out_count) *out_count = sizeof(k_tokens_light) / sizeof(k_tokens_light[0]);
            return k_tokens_light;
        case CSG_THEME_SNOW:
            if (out_count) *out_count = sizeof(k_tokens_snow) / sizeof(k_tokens_snow[0]);
            return k_tokens_snow;
        case CSG_THEME_STOCK_DARK:
        default:
            if (out_count) *out_count = sizeof(k_tokens_dark) / sizeof(k_tokens_dark[0]);
            return k_tokens_dark;
    }
}

const csg_shell_event_binding_t *csg_shell_events(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_shell_events) / sizeof(k_shell_events[0]);
    }
    return k_shell_events;
}

const csg_shell_node_t *csg_shell_find_by_dom_id(const char *dom_id) {
    if (!dom_id) {
        return NULL;
    }
    size_t n = sizeof(k_shell_nodes) / sizeof(k_shell_nodes[0]);
    for (size_t i = 0; i < n; ++i) {
        if (k_shell_nodes[i].dom_id && strcmp(k_shell_nodes[i].dom_id, dom_id) == 0) {
            return &k_shell_nodes[i];
        }
    }
    return NULL;
}
