#ifndef CSG_SETTINGS_H
#define CSG_SETTINGS_H

#include "csg_theme.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Settings modal model aligned 1:1 with parity/dom/menus/diffs/08_settings_modal.json:
 * Dialog rect: 1024x786 (x=403, y=98 at 1829x983), Search combobox 206x30,
 * Sections: Preferences (General, Appearance, Voice, Keyboard Shortcuts, Notifications),
 * Agent (Models, Usage, Permissions, Browser), Projects, Not in Project (Conversations),
 * plus Sync Chain (DESIGN).
 */

#define CSG_SETTINGS_DIALOG_W 1024.0f
#define CSG_SETTINGS_DIALOG_H 786.0f
#define CSG_SETTINGS_SEARCH_W 206.0f
#define CSG_SETTINGS_SEARCH_H 30.0f

typedef enum csg_settings_section {
    CSG_SET_SEC_PREFERENCES    = 0,
    CSG_SET_SEC_AGENT          = 1,
    CSG_SET_SEC_PROJECTS       = 2,
    CSG_SET_SEC_NOT_IN_PROJECT = 3,
} csg_settings_section_t;

typedef enum csg_settings_tab {
    CSG_SET_TAB_GENERAL            = 0,
    CSG_SET_TAB_APPEARANCE         = 1,
    CSG_SET_TAB_VOICE              = 2,
    CSG_SET_TAB_KEYBOARD_SHORTCUTS = 3,
    CSG_SET_TAB_NOTIFICATIONS      = 4,
    CSG_SET_TAB_MODELS             = 5,
    CSG_SET_TAB_USAGE              = 6,
    CSG_SET_TAB_PERMISSIONS        = 7,
    CSG_SET_TAB_BROWSER            = 8,
    CSG_SET_TAB_CONVERSATIONS      = 9,
    CSG_SET_TAB_SYNC               = 10,
    CSG_SET_TAB_COUNT              = 11,
} csg_settings_tab_t;

typedef struct csg_settings_nav_item {
    const char *id;
    const char *label;
    csg_settings_section_t section;
    float x;
    float y;
    float w;
    float h;
    bool is_design;
} csg_settings_nav_item_t;

typedef struct csg_settings_state {
    bool open;
    csg_settings_tab_t active_tab;
    csg_theme_id_t theme;
    bool snow_over_chatbar;
    bool seasonal_hat_toggle;
    bool low_idle_memory_mode;
    bool udp_transport_primary;
    bool puter_guest_default;
    bool darcy_ultra_badge;
    char search_query[64];
} csg_settings_state_t;

void csg_settings_init_defaults(csg_settings_state_t *s);
const char *csg_settings_tab_label(csg_settings_tab_t tab);
csg_settings_section_t csg_settings_tab_section(csg_settings_tab_t tab);
const char *csg_settings_section_label(csg_settings_section_t sec);
void csg_settings_set_theme(csg_settings_state_t *s, csg_theme_id_t theme);
const csg_settings_nav_item_t *csg_settings_nav_items(size_t *out_count);

#endif /* CSG_SETTINGS_H */
