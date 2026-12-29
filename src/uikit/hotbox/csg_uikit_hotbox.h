#ifndef CSG_UIKIT_HOTBOX_H
#define CSG_UIKIT_HOTBOX_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-memory C11 UIKit descriptor and binary VDOM patch emitter for the
 * Hotbox (John Book) sidecar panel (web/ui/terminal/hotbox_panel.js).
 *
 * Registered surface entry:
 *   CSG_SURF_ID_HOTBOX = 36  (events 3600..3699)
 *
 * Zero heap allocation, zero idle timers, strict C11, plain ASCII only.
 * The "Live" green-dot badge is intentionally omitted from the header.
 */

#define CSG_HOTBOX_SUGGESTED_SURFACE_ID 36u
#define CSG_HOTBOX_EVENT_BASE           3600u
#define CSG_HOTBOX_EVENT_MAX            3699u
#define CSG_HOTBOX_DEFAULT_SEAT_COUNT   6u
#define CSG_HOTBOX_TELEMETRY_ROW_COUNT  6u
#define CSG_HOTBOX_MAX_SEATS            8u
#define CSG_HOTBOX_PATCH_BUF_CAP        32768u

typedef enum csg_hotbox_tab {
	CSG_HB_TAB_OVERVIEW = 0,
	CSG_HB_TAB_BOARD    = 1,
	CSG_HB_TAB_NOTES    = 2
} csg_hotbox_tab_t;

typedef enum csg_hotbox_bar_status {
	CSG_HB_BAR_SHAME    = 0,
	CSG_HB_BAR_GRINDING = 1,
	CSG_HB_BAR_PROUD    = 2
} csg_hotbox_bar_status_t;

typedef enum csg_hotbox_theme {
	CSG_HB_THEME_DARK  = 0,
	CSG_HB_THEME_LIGHT = 1
} csg_hotbox_theme_t;

typedef enum csg_hotbox_node_id {
	CSG_HB_NODE_ROOT               = 1,
	CSG_HB_NODE_APP                = 2,
	CSG_HB_NODE_HEADER             = 3,
	CSG_HB_NODE_HEADER_TOP         = 4,
	CSG_HB_NODE_BRAND              = 5,
	CSG_HB_NODE_BRAND_ICON_WRAP    = 6,
	CSG_HB_NODE_BRAND_TEXT         = 7,
	CSG_HB_NODE_BRAND_TITLE_ROW    = 8,
	CSG_HB_NODE_BOOK_TITLE         = 9,
	CSG_HB_NODE_BOOK_SUBTITLE      = 10,
	CSG_HB_NODE_HEADER_PILLS       = 11,
	CSG_HB_NODE_PILL_ACTIVITY      = 12,
	CSG_HB_NODE_ACTIVITY_DOT       = 13,
	CSG_HB_NODE_ACTIVITY_LABEL     = 14,
	CSG_HB_NODE_ACTIVITY_WORKERS   = 15,
	CSG_HB_NODE_PILL_STATUS        = 16,
	CSG_HB_NODE_PILL_MODE          = 17,
	CSG_HB_NODE_PILL_ROUND         = 18,
	CSG_HB_NODE_HEADER_ACTIONS     = 19,
	CSG_HB_NODE_BTN_REFRESH        = 20,
	CSG_HB_NODE_BTN_REFRESH_LABEL  = 21,

	CSG_HB_NODE_BLUNT_BANNER       = 22,
	CSG_HB_NODE_BLUNT_TAG          = 23,
	CSG_HB_NODE_BLUNT_DISPLAY      = 24,
	CSG_HB_NODE_BLUNT_TEXT         = 25,
	CSG_HB_NODE_BLUNT_EDIT_HINT    = 26,
	CSG_HB_NODE_BLUNT_FORM         = 27,
	CSG_HB_NODE_BLUNT_INPUT        = 28,
	CSG_HB_NODE_BLUNT_SAVE_BTN     = 29,
	CSG_HB_NODE_BLUNT_CANCEL_BTN   = 30,

	CSG_HB_NODE_TABS               = 31,
	CSG_HB_NODE_TAB_OVERVIEW       = 32,
	CSG_HB_NODE_TAB_BOARD          = 33,
	CSG_HB_NODE_TAB_COUNT_BOARD    = 34,
	CSG_HB_NODE_TAB_NOTES          = 35,
	CSG_HB_NODE_TAB_COUNT_NOTES    = 36,

	CSG_HB_NODE_TOAST              = 37,
	CSG_HB_NODE_MAIN               = 38,

	/* Overview tab */
	CSG_HB_NODE_PANEL_OVERVIEW     = 39,
	CSG_HB_NODE_OVERVIEW_STACK     = 40,
	CSG_HB_NODE_GRAPH_CARD         = 41,
	CSG_HB_NODE_GRAPH_HEAD         = 42,
	CSG_HB_NODE_GRAPH_TITLE_GRP    = 43,
	CSG_HB_NODE_GRAPH_TITLE        = 44,
	CSG_HB_NODE_GRAPH_ROUND_BADGE  = 45,
	CSG_HB_NODE_GRAPH_HINT         = 46,
	CSG_HB_NODE_GRAPH_STAGE        = 47,
	CSG_HB_NODE_SMOKE_CANVAS       = 48,
	CSG_HB_NODE_GRAPH_WRAP         = 49,
	CSG_HB_NODE_QUICK_GRID         = 50,
	CSG_HB_NODE_QBTN_PASS          = 51,
	CSG_HB_NODE_QBTN_PASS_LBL      = 52,
	CSG_HB_NODE_QBTN_HOLD          = 53,
	CSG_HB_NODE_QBTN_HOLD_LBL      = 54,
	CSG_HB_NODE_QBTN_PUFF          = 55,
	CSG_HB_NODE_QBTN_PUFF_LBL      = 56,
	CSG_HB_NODE_QBTN_PUFF_BADGE    = 57,
	CSG_HB_NODE_QBTN_ASH           = 58,
	CSG_HB_NODE_QBTN_ASH_LBL       = 59,
	CSG_HB_NODE_QBTN_NEXT_ROUND    = 60,
	CSG_HB_NODE_QBTN_NEXT_LBL      = 61,
	CSG_HB_NODE_QBTN_ADD_SEAT      = 62,
	CSG_HB_NODE_QBTN_ADD_LBL       = 63,
	CSG_HB_NODE_ADD_SEAT_FORM      = 64,
	CSG_HB_NODE_SEAT_NAME_INPUT    = 65,
	CSG_HB_NODE_SEAT_ROLE_INPUT    = 66,
	CSG_HB_NODE_SEAT_ICON_INPUT    = 67,
	CSG_HB_NODE_ADD_SEAT_SUBMIT    = 68,
	CSG_HB_NODE_ADD_SEAT_CANCEL    = 69,

	CSG_HB_NODE_TELE_CARD          = 70,
	CSG_HB_NODE_TELE_HEAD          = 71,
	CSG_HB_NODE_TELE_TITLE         = 72,
	CSG_HB_NODE_TELE_TAG           = 73,
	CSG_HB_NODE_TELE_LIST          = 74,

	CSG_HB_NODE_MEMBERS_CARD       = 75,
	CSG_HB_NODE_MEMBERS_HEAD       = 76,
	CSG_HB_NODE_MEMBERS_TITLE      = 77,
	CSG_HB_NODE_SEATS_COUNT        = 78,
	CSG_HB_NODE_SEATS_LIST         = 79,

	CSG_HB_NODE_TARGET_FOOTER      = 80,
	CSG_HB_NODE_TARGET_TOP         = 81,
	CSG_HB_NODE_TARGET_INFO        = 82,
	CSG_HB_NODE_TARGET_KICKER      = 83,
	CSG_HB_NODE_TARGET_LABEL       = 84,
	CSG_HB_NODE_TARGET_PILLS       = 85,
	CSG_HB_NODE_BAR_SHAME          = 86,
	CSG_HB_NODE_BAR_GRINDING       = 87,
	CSG_HB_NODE_BAR_PROUD          = 88,
	CSG_HB_NODE_TARGET_BODY        = 89,
	CSG_HB_NODE_SESH_STRIP         = 90,

	/* Board tab */
	CSG_HB_NODE_PANEL_BOARD        = 91,
	CSG_HB_NODE_BOARD_TOOLBAR      = 92,
	CSG_HB_NODE_FILTER_PILLS       = 93,
	CSG_HB_NODE_FILTER_ALL         = 94,
	CSG_HB_NODE_FILTER_JOAJ        = 95,
	CSG_HB_NODE_FILTER_JOHN        = 96,
	CSG_HB_NODE_FILTER_IDEA        = 97,
	CSG_HB_NODE_FILTER_DISPATCH    = 98,
	CSG_HB_NODE_FEED               = 99,
	CSG_HB_NODE_COMPOSER           = 100,
	CSG_HB_NODE_COMPOSER_ROW1      = 101,
	CSG_HB_NODE_COMP_SEAT          = 102,
	CSG_HB_NODE_COMP_KIND          = 103,
	CSG_HB_NODE_COMP_TITLE         = 104,
	CSG_HB_NODE_COMPOSER_ROW2      = 105,
	CSG_HB_NODE_COMP_TEXT          = 106,
	CSG_HB_NODE_COMP_SUBMIT        = 107,

	/* Notes tab */
	CSG_HB_NODE_PANEL_NOTES        = 108,
	CSG_HB_NODE_NOTES_STACK        = 109,
	CSG_HB_NODE_NOTES_EMPTY        = 110,
	CSG_HB_NODE_SPOTLIGHT_CARD     = 111,
	CSG_HB_NODE_SPOTLIGHT_HEAD     = 112,
	CSG_HB_NODE_SPOTLIGHT_TITLE    = 113,
	CSG_HB_NODE_SPOTLIGHT_COUNT    = 114,
	CSG_HB_NODE_SPOTLIGHT_BODY     = 115,
	CSG_HB_NODE_JOHNS_CARD         = 116,
	CSG_HB_NODE_JOHNS_HEAD         = 117,
	CSG_HB_NODE_JOHNS_TITLE        = 118,
	CSG_HB_NODE_JOHNS_COUNT        = 119,
	CSG_HB_NODE_JOHNS_LIST         = 120,
	CSG_HB_NODE_DRE_CARD           = 121,
	CSG_HB_NODE_SPURTS_CARD        = 122,
	CSG_HB_NODE_JSON_DETAILS       = 123,
	CSG_HB_NODE_JSON_SUMMARY       = 124,
	CSG_HB_NODE_JSON_PRE           = 125
} csg_hotbox_node_id_t;

typedef enum csg_hotbox_event_id {
	CSG_HB_EV_REFRESH             = 3600,
	CSG_HB_EV_BLUNT_EDIT          = 3601,
	CSG_HB_EV_BLUNT_INPUT         = 3602,
	CSG_HB_EV_BLUNT_SAVE          = 3603,
	CSG_HB_EV_BLUNT_CANCEL        = 3604,
	CSG_HB_EV_TAB_OVERVIEW        = 3605,
	CSG_HB_EV_TAB_BOARD           = 3606,
	CSG_HB_EV_TAB_NOTES           = 3607,
	CSG_HB_EV_ACTION_PASS         = 3608,
	CSG_HB_EV_ACTION_HOLD         = 3609,
	CSG_HB_EV_ACTION_PUFF         = 3610,
	CSG_HB_EV_ACTION_ASH          = 3611,
	CSG_HB_EV_ACTION_NEXT_ROUND   = 3612,
	CSG_HB_EV_ACTION_TOGGLE_ADD   = 3613,
	CSG_HB_EV_ADD_SEAT_SUBMIT     = 3614,
	CSG_HB_EV_ADD_SEAT_CANCEL     = 3615,
	CSG_HB_EV_BAR_SHAME           = 3616,
	CSG_HB_EV_BAR_GRINDING        = 3617,
	CSG_HB_EV_BAR_PROUD           = 3618,
	CSG_HB_EV_FILTER_ALL          = 3619,
	CSG_HB_EV_FILTER_JOAJ         = 3620,
	CSG_HB_EV_FILTER_JOHN         = 3621,
	CSG_HB_EV_FILTER_IDEA         = 3622,
	CSG_HB_EV_FILTER_DISPATCH     = 3623,
	CSG_HB_EV_COMPOSER_SUBMIT     = 3624,
	CSG_HB_EV_COPY_JSON           = 3625,
	CSG_HB_EV_PASS_SEAT           = 3626,
	CSG_HB_EV_REMOVE_SEAT         = 3627,
	CSG_HB_EV_CROWN_ENTRY         = 3628
} csg_hotbox_event_id_t;

typedef struct csg_hotbox_seat_desc {
	const char *name;
	const char *role;
	const char *icon;
} csg_hotbox_seat_desc_t;

typedef struct csg_hotbox_state {
	csg_hotbox_theme_t      theme;
	csg_hotbox_tab_t        active_tab;
	csg_hotbox_bar_status_t bar_status;
	uint32_t                round;
	uint32_t                active_workers;
	uint32_t                puff_count;
	uint32_t                board_count;
	uint32_t                notes_count;
	uint32_t                entry_count;
	uint32_t                smoke_density_pct;
	uint32_t                puff_rate;
	uint32_t                cc_pct;
	uint32_t                ash_pct;
	bool                    holding_context;
	const char             *active_holder;
	const char             *in_the_blunt;
	const char             *target_label;
	const char             *target_current;
	const char             *target_target;
	const char             *filter;
} csg_hotbox_state_t;

const csg_uikit_surface_t    *csg_uikit_hotbox_surface(void);
const csg_hotbox_seat_desc_t *csg_uikit_hotbox_default_seats(size_t *out_count);
const csg_uikit_node_t       *csg_uikit_hotbox_find_node(uint16_t node_id);
const char                   *csg_uikit_hotbox_bar_status_key(csg_hotbox_bar_status_t st);
const char                   *csg_uikit_hotbox_bar_status_label(csg_hotbox_bar_status_t st);
const char                   *csg_uikit_hotbox_brand_svg(void);

void csg_uikit_hotbox_state_init(csg_hotbox_state_t *st);

/*
 * Emit a full attribute-complete binary VDOM patch stream matching
 * web/ui/terminal/hotbox_panel.js renderHotboxHtml() and decodable by
 * web/ui/vdom/csg_vdom_applier.js. Returns bytes written, or 0 on overflow.
 */
uint32_t csg_uikit_hotbox_emit_patch(
	const csg_hotbox_state_t *st,
	uint8_t                  *out_buf,
	uint32_t                  out_cap
);

uint32_t csg_uikit_hotbox_emit_default_patch(
	uint8_t *out_buf,
	uint32_t out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_HOTBOX_H */
