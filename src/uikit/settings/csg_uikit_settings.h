#ifndef CSG_UIKIT_SETTINGS_H
#define CSG_UIKIT_SETTINGS_H

#include "accounts/csg_accounts.h"
#include "accounts/csg_usage_ui.h"
#include "ui/csg_settings.h"
#include "ui/csg_theme.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const Settings UIKit descriptor aligned 1:1 with:
 *   - parity/dom/menus/diffs/08_settings_modal.json (dialog 1024x786 at 403,98;
 *     viewport 1829x983; search combobox 206x30 at 413,112; close 28x28 at 1382,115)
 *   - web/ui/settings/captures/pane_*.json (all 10 live Antigravity settings panes)
 *   - parity/css/custom_properties.json (exact dark-mode CSS tokens)
 *   - src/web/csg_uikit.h (shared static-const ABI consumed by csg_vdom_mount_surface)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_SETTINGS_VIEWPORT_W      1829.0f
#define CSG_SETTINGS_VIEWPORT_H      983.0f
#define CSG_SETTINGS_DIALOG_X        403.0f
#define CSG_SETTINGS_DIALOG_Y        98.0f
#define CSG_SETTINGS_SEARCH_X        413.0f
#define CSG_SETTINGS_SEARCH_Y        112.0f
#define CSG_SETTINGS_CLOSE_X         1382.0f
#define CSG_SETTINGS_CLOSE_Y         115.0f
#define CSG_SETTINGS_CLOSE_W         28.0f
#define CSG_SETTINGS_CLOSE_H         28.0f
#define CSG_SETTINGS_HEADER_X        715.0f
#define CSG_SETTINGS_HEADER_Y        123.0f
#define CSG_SETTINGS_HEADER_W        624.0f
#define CSG_SETTINGS_HEADER_H        28.0f

typedef enum csg_settings_event_id {
	CSG_SET_EV_CLOSE               = 500,
	CSG_SET_EV_SEARCH_INPUT        = 501,

	CSG_SET_EV_TAB_GENERAL         = 510,
	CSG_SET_EV_TAB_APPEARANCE      = 511,
	CSG_SET_EV_TAB_VOICE           = 512,
	CSG_SET_EV_TAB_SHORTCUTS       = 513,
	CSG_SET_EV_TAB_NOTIFICATIONS   = 514,
	CSG_SET_EV_TAB_MODELS          = 515,
	CSG_SET_EV_TAB_USAGE           = 516,
	CSG_SET_EV_TAB_PERMISSIONS     = 517,
	CSG_SET_EV_TAB_BROWSER         = 518,
	CSG_SET_EV_TAB_CONVERSATIONS   = 519,
	CSG_SET_EV_TAB_SYNC            = 520,

	CSG_SET_EV_LAYOUT_KNOWLEDGE    = 530,
	CSG_SET_EV_LAYOUT_SWE          = 531,
	CSG_SET_EV_QUEUED_QUEUE        = 532,
	CSG_SET_EV_QUEUED_IMMEDIATE    = 533,
	CSG_SET_EV_SEND_ENTER          = 534,
	CSG_SET_EV_SEND_CTRL_ENTER     = 535,

	CSG_SET_EV_STEPS_DEFAULT       = 540,
	CSG_SET_EV_STEPS_VERBOSE       = 541,
	CSG_SET_EV_LANG_SELECT         = 542,
	CSG_SET_EV_THEME_SYSTEM        = 543,
	CSG_SET_EV_THEME_LIGHT         = 544,
	CSG_SET_EV_THEME_DARK          = 545,
	CSG_SET_EV_THEME_DARCY_PINK    = 546,
	CSG_SET_EV_THEME_SNOW          = 547,
	CSG_SET_EV_CONTRAST_DEFAULT    = 548,
	CSG_SET_EV_CONTRAST_STRONG     = 549,
	CSG_SET_EV_FONT_SELECT         = 550,
	CSG_SET_EV_FONT_SIZE_SELECT    = 551,
	CSG_SET_EV_SEASONAL_TOGGLE     = 552,
	CSG_SET_EV_SNOW_TOGGLE         = 553,
	CSG_SET_EV_DARK_PRESET         = 554,
	CSG_SET_EV_COLOR_BG            = 555,
	CSG_SET_EV_COLOR_FG            = 556,
	CSG_SET_EV_COLOR_ACCENT        = 557,

	CSG_SET_EV_VOICE_MIC           = 560,
	CSG_SET_EV_SHORTCUT_SEARCH     = 565,

	CSG_SET_EV_NOTIF_ENABLE        = 570,
	CSG_SET_EV_NOTIF_SOUND         = 571,
	CSG_SET_EV_NOTIF_VOLUME        = 572,

	CSG_SET_EV_MODEL_ORCHESTRATOR  = 580,
	CSG_SET_EV_MODEL_EXECUTOR      = 581,
	CSG_SET_EV_MODEL_OPEN_PICKER   = 582,
	CSG_SET_EV_MODEL_AUTODETECT    = 583,

	CSG_SET_EV_USAGE_REFRESH       = 590,
	CSG_SET_EV_USAGE_OVERAGE       = 591,
	CSG_SET_EV_ACCOUNT_SET_PRIMARY = 592,
	CSG_SET_EV_ACCOUNT_CLAIM_RESET = 593,
	CSG_SET_EV_ACCOUNT_SWITCHER    = 594,

	CSG_SET_EV_PERM_PRESET         = 600,
	CSG_SET_EV_PERM_TOOLS          = 601,
	CSG_SET_EV_PERM_NETWORK        = 602,

	CSG_SET_EV_BROWSER_JS_POLICY   = 610,
	CSG_SET_EV_BROWSER_RULES       = 611,
	CSG_SET_EV_BROWSER_INTEGRATED_TOGGLE = 612,
	CSG_SET_EV_BROWSER_STREAM_MODE = 613,

	CSG_SET_EV_CONV_BREAKDOWN      = 615,

	CSG_SET_EV_SYNC_JOIN           = 620,
	CSG_SET_EV_SYNC_LEAVE          = 621,
	CSG_SET_EV_SYNC_LOW_IDLE       = 622,
	CSG_SET_EV_SYNC_UDP_PRIMARY    = 623,
	CSG_SET_EV_SYNC_OPEN_QR        = 624,
	CSG_SET_EV_IMPORT_SUBMIT       = 625,
	CSG_SET_EV_DEBUG_UPLOAD        = 626,
	CSG_SET_EV_MEMORY_MANAGE       = 627,
	CSG_SET_EV_ENV_CONNECT_DEVBOX  = 628,

	CSG_SET_EV_FEEDBACK            = 630,
	CSG_SET_EV_ACCOUNT_FOOTER      = 631,
	CSG_SET_EV_TAB_ACCOUNTS        = 632,
	CSG_SET_EV_TAB_MODS            = 633,
	CSG_SET_EV_TAB_MULTIMONITOR    = 634,
	CSG_SET_EV_TAB_COS             = 635,
	CSG_SET_EV_TAB_ENVIRONMENTS    = 636,
	CSG_SET_EV_TAB_ACCOUNT         = 639,
	CSG_SET_EV_TAB_FEEDBACK        = 640,
	CSG_SET_EV_ACCOUNT_TELEMETRY   = 641,
	CSG_SET_EV_ACCOUNT_MARKETING   = 642,
	CSG_SET_EV_ACCOUNT_HIDE_PII    = 643,
	CSG_SET_EV_ACCOUNT_SIGN_OUT    = 644,
	CSG_SET_EV_TAB_FIREJAIL        = 649,
	CSG_SET_EV_MOBILE_BACK         = 650
} csg_settings_event_id_t;

typedef enum csg_settings_control_kind {
	CSG_CTRL_RADIO_CARD    = 0,
	CSG_CTRL_SEGMENTED     = 1,
	CSG_CTRL_SWITCH        = 2,
	CSG_CTRL_COMBOBOX      = 3,
	CSG_CTRL_SLIDER        = 4,
	CSG_CTRL_COLOR_INPUT   = 5,
	CSG_CTRL_SEARCH_INPUT  = 6,
	CSG_CTRL_BUTTON        = 7,
	CSG_CTRL_LINK          = 8,
	CSG_CTRL_USAGE_SURFACE = 9,
	CSG_CTRL_ACCOUNT_POOL  = 10,
	CSG_CTRL_INFO_ROW      = 11
} csg_settings_control_kind_t;

typedef struct csg_settings_pane_desc {
	csg_settings_tab_t     tab;
	csg_settings_section_t section;
	const char            *slug;
	const char            *label;
	const char            *title;
	const char            *subtitle;
	float                  nav_x;
	float                  nav_y;
	float                  nav_w;
	float                  nav_h;
	uint16_t               nav_node_id;
	uint16_t               nav_event_id;
	uint16_t               first_control;
	uint16_t               control_count;
	bool                   is_design;
} csg_settings_pane_desc_t;

typedef struct csg_settings_control_desc {
	uint16_t                    id;
	csg_settings_tab_t          tab;
	const char                 *section_title;
	const char                 *label;
	const char                 *description;
	const char                 *aria_label;
	csg_settings_control_kind_t kind;
	float                       x;
	float                       y;
	float                       w;
	float                       h;
	const char                 *default_value;
	const char                 *options_csv;
	uint16_t                    event_id;
	bool                        is_design;
} csg_settings_control_desc_t;

typedef struct csg_settings_pref_key {
	const char *key;
	const char *default_value;
} csg_settings_pref_key_t;

typedef struct csg_uikit_settings_descriptor {
	csg_uikit_surface_t                surface;
	float                              viewport_w;
	float                              viewport_h;
	float                              dialog_x;
	float                              dialog_y;
	float                              dialog_w;
	float                              dialog_h;
	float                              search_x;
	float                              search_y;
	float                              search_w;
	float                              search_h;
	float                              close_x;
	float                              close_y;
	float                              close_w;
	float                              close_h;
	float                              header_x;
	float                              header_y;
	float                              header_w;
	float                              header_h;
	const csg_settings_pane_desc_t    *panes;
	size_t                             pane_count;
	const csg_settings_control_desc_t *controls;
	size_t                             control_count;
	const csg_settings_pref_key_t     *pref_keys;
	size_t                             pref_key_count;
	const char *const                 *anchors;
	size_t                             anchor_count;
	const char *const                 *checklist_tabs;
	size_t                             checklist_tab_count;
	size_t                             checklist_row_count;
} csg_uikit_settings_descriptor_t;

typedef struct csg_default_appearance {
	const char *theme;
	const char *wallpaper;
	const char *accent;
	const char *bg;
	const char *fg;
	const char *ribbon;
	const char *pointer;
	bool        glass;
	const char *browser_tabs;
	const char *sidebar;
} csg_default_appearance_t;

typedef struct csg_theme_preset_desc {
	const char *name;
	const char *label;
	const char *description;
	const char *bg;
	const char *accent;
	const char *fg;
	const char *ribbon;
	const char *wallpaper;
	const char *pointer;
	bool        glass;
	const char *browser_tabs;
	const char *sidebar;
	bool        is_light;
	bool        is_native;
} csg_theme_preset_desc_t;

typedef struct csg_settings_nav_desc {
	const char *slug;
	const char *label;
	const char *section_id;
	const char *dom_id;
	const char *test_id;
	const char *icon_name;
	uint16_t    event_id;
	bool        is_design;
} csg_settings_nav_desc_t;

typedef struct csg_settings_mobile_header_desc {
	uint16_t    breakpoint_px;
	const char *dialog_attr;
	const char *view_list;
	const char *view_detail;
	const char *bar_id;
	const char *back_id;
	const char *back_label;
	const char *title_id;
	const char *close_id;
	uint16_t    swipe_edge_px;
	uint16_t    swipe_dx_px;
	uint16_t    swipe_dy_max_px;
} csg_settings_mobile_header_desc_t;

typedef struct csg_settings_primitive_desc {
	const char *name;
	const char *class_name;
	const char *role;
	const char *description;
} csg_settings_primitive_desc_t;

typedef struct csg_settings_sync_category_desc {
	const char *id;
	const char *state_key;
	const char *label;
	const char *description;
} csg_settings_sync_category_desc_t;

/* Accessors returning static const descriptors (zero heap alloc). */
const csg_uikit_settings_descriptor_t   *csg_uikit_settings_get_descriptor(void);
const csg_uikit_surface_t               *csg_uikit_settings_surface(void);
const csg_settings_pane_desc_t          *csg_uikit_settings_find_pane(csg_settings_tab_t tab);
const csg_default_appearance_t          *csg_uikit_settings_default_appearance(void);
const csg_theme_preset_desc_t           *csg_uikit_settings_theme_presets(size_t *out_count);
const csg_theme_preset_desc_t           *csg_uikit_settings_find_theme(const char *name);
const csg_settings_nav_desc_t           *csg_uikit_settings_nav_items(size_t *out_count);
const csg_settings_mobile_header_desc_t *csg_uikit_settings_mobile_header(void);
const csg_settings_primitive_desc_t     *csg_uikit_settings_primitives(size_t *out_count);
const csg_settings_sync_category_desc_t *csg_uikit_settings_sync_categories(size_t *out_count);

/*
 * Event handler routing settings DOM events into csg_settings_state_t and
 * csg_account_store_t (theme swaps, tab navigation, primary account selection,
 * banked quota reset, Sync Chain toggles).
 * Returns true if state changed and requires a VDOM re-render.
 */
bool csg_uikit_settings_handle_event(
	csg_settings_state_t *state,
	csg_account_store_t  *accounts,
	int64_t               now_sec,
	uint16_t              event_id,
	const char           *payload
);

/* View Usage surface delegation to @infra's src/accounts/csg_usage_ui.c. */
size_t csg_uikit_settings_render_usage_json(
	const csg_account_store_t *accounts,
	int64_t                    now_sec,
	char                      *out_buf,
	size_t                     out_cap
);

size_t csg_uikit_settings_render_usage_html(
	const csg_account_store_t *accounts,
	int64_t                    now_sec,
	char                      *out_buf,
	size_t                     out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_SETTINGS_H */
