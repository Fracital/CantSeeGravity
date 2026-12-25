#include "csg_settings.h"

#include <string.h>

static const char *k_section_labels[] = {
    [CSG_SET_SEC_PREFERENCES]    = "Preferences",
    [CSG_SET_SEC_AGENT]          = "Agent",
    [CSG_SET_SEC_PROJECTS]       = "Projects",
    [CSG_SET_SEC_NOT_IN_PROJECT] = "Not in Project",
};

static const char *k_tab_labels[CSG_SET_TAB_COUNT] = {
    [CSG_SET_TAB_GENERAL]            = "General",
    [CSG_SET_TAB_APPEARANCE]         = "Appearance",
    [CSG_SET_TAB_VOICE]              = "Voice",
    [CSG_SET_TAB_KEYBOARD_SHORTCUTS] = "Keyboard Shortcuts",
    [CSG_SET_TAB_NOTIFICATIONS]      = "Notifications",
    [CSG_SET_TAB_MODELS]             = "Models",
    [CSG_SET_TAB_USAGE]              = "Usage",
    [CSG_SET_TAB_PERMISSIONS]        = "Permissions",
    [CSG_SET_TAB_BROWSER]            = "Browser",
    [CSG_SET_TAB_CONVERSATIONS]      = "Conversations",
    [CSG_SET_TAB_SYNC]               = "Sync Chain",
};

static const csg_settings_section_t k_tab_sections[CSG_SET_TAB_COUNT] = {
    [CSG_SET_TAB_GENERAL]            = CSG_SET_SEC_PREFERENCES,
    [CSG_SET_TAB_APPEARANCE]         = CSG_SET_SEC_PREFERENCES,
    [CSG_SET_TAB_VOICE]              = CSG_SET_SEC_PREFERENCES,
    [CSG_SET_TAB_KEYBOARD_SHORTCUTS] = CSG_SET_SEC_PREFERENCES,
    [CSG_SET_TAB_NOTIFICATIONS]      = CSG_SET_SEC_PREFERENCES,
    [CSG_SET_TAB_MODELS]             = CSG_SET_SEC_AGENT,
    [CSG_SET_TAB_USAGE]              = CSG_SET_SEC_AGENT,
    [CSG_SET_TAB_PERMISSIONS]        = CSG_SET_SEC_AGENT,
    [CSG_SET_TAB_BROWSER]            = CSG_SET_SEC_AGENT,
    [CSG_SET_TAB_CONVERSATIONS]      = CSG_SET_SEC_NOT_IN_PROJECT,
    [CSG_SET_TAB_SYNC]               = CSG_SET_SEC_PREFERENCES,
};

void csg_settings_init_defaults(csg_settings_state_t *s) {
    if (!s) {
        return;
    }
    memset(s, 0, sizeof(*s));
    s->open = false;
    s->active_tab = CSG_SET_TAB_GENERAL; /* Matches 08_settings_modal.json default pane */
    s->theme = CSG_THEME_DARCY_PINK;
    s->snow_over_chatbar = true;
    s->seasonal_hat_toggle = false;
    s->low_idle_memory_mode = true;
    s->udp_transport_primary = true;
    s->puter_guest_default = true;
    s->darcy_ultra_badge = true;
}

const char *csg_settings_tab_label(csg_settings_tab_t tab) {
    if ((int)tab < 0 || tab >= CSG_SET_TAB_COUNT) {
        return "General";
    }
    return k_tab_labels[tab];
}

csg_settings_section_t csg_settings_tab_section(csg_settings_tab_t tab) {
    if ((int)tab < 0 || tab >= CSG_SET_TAB_COUNT) {
        return CSG_SET_SEC_PREFERENCES;
    }
    return k_tab_sections[tab];
}

const char *csg_settings_section_label(csg_settings_section_t sec) {
    if ((int)sec < 0 || sec > CSG_SET_SEC_NOT_IN_PROJECT) {
        return "Preferences";
    }
    return k_section_labels[sec];
}

/* Exact sidebar items & footer from parity/dom/menus/diffs/08_settings_modal.json. */
static const csg_settings_nav_item_t k_nav_items[] = {
    { "general",            "General",            CSG_SET_SEC_PREFERENCES,    442.0f, 181.0f, 170.0f, 20.0f, false },
    { "appearance",         "Appearance",         CSG_SET_SEC_PREFERENCES,    442.0f, 211.0f, 170.0f, 20.0f, false },
    { "voice",              "Voice",              CSG_SET_SEC_PREFERENCES,    442.0f, 241.0f, 170.0f, 20.0f, false },
    { "keyboard-shortcuts", "Keyboard Shortcuts", CSG_SET_SEC_PREFERENCES,    442.0f, 271.0f, 170.0f, 20.0f, false },
    { "notifications",      "Notifications",      CSG_SET_SEC_PREFERENCES,    442.0f, 301.0f, 170.0f, 20.0f, false },
    { "models",             "Models",             CSG_SET_SEC_AGENT,          442.0f, 371.0f, 170.0f, 20.0f, false },
    { "usage",              "Usage",              CSG_SET_SEC_AGENT,          442.0f, 401.0f, 170.0f, 20.0f, false },
    { "permissions",        "Permissions",        CSG_SET_SEC_AGENT,          442.0f, 431.0f, 170.0f, 20.0f, false },
    { "browser",            "Browser",            CSG_SET_SEC_AGENT,          442.0f, 461.0f, 170.0f, 20.0f, false },
    { "conversations",      "Conversations",      CSG_SET_SEC_NOT_IN_PROJECT, 420.0f, 687.0f, 192.0f, 20.0f, false },
    { "give-feedback",      "Give Feedback",      CSG_SET_SEC_NOT_IN_PROJECT, 442.0f, 783.0f, 170.0f, 20.0f, false },
    { "account-footer",     "Darcy Reed · Ultra", CSG_SET_SEC_NOT_IN_PROJECT, 412.0f, 828.0f, 208.0f, 48.0f, false },
    { "sync-chain",         "Sync Chain",         CSG_SET_SEC_PREFERENCES,    442.0f, 331.0f, 170.0f, 20.0f, true  },
};

const csg_settings_nav_item_t *csg_settings_nav_items(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_nav_items) / sizeof(k_nav_items[0]);
    }
    return k_nav_items;
}

void csg_settings_set_theme(csg_settings_state_t *s, csg_theme_id_t theme) {
    if (!s || (int)theme < 0 || theme >= CSG_THEME_COUNT) {
        return;
    }
    s->theme = theme;
    const csg_theme_tokens_t *tok = csg_theme_get(theme);
    s->snow_over_chatbar = tok->snow_default_on != 0u;
}
