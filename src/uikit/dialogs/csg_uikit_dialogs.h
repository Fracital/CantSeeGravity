#ifndef CSG_UIKIT_DIALOGS_H
#define CSG_UIKIT_DIALOGS_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor and data-driven overlay registry for every
 * Antigravity dialog, modal, popover, sheet, drawer, banner, toast, and tooltip.
 *
 * Grounded in:
 *   - parity/reverse/bundles/main.js (YI/ZI @4080906, QuickInput @10070368,
 *     Popover @6658461, BottomSheet @4588497, SidebarDrawer @12076030,
 *     WebviewPromptCard @6878018, Toast @10123406, CompactTooltip @4061853)
 *   - parity/css/stylesheets/compiled_tailwind.css (.toast-*, .aux-drawer-*)
 *   - parity/css/custom_properties.json & parity/css/computed_styles.json
 *   - parity/dom/menus/diffs/{08,09,10,11,13}_*.json
 *   - parity/dom/geometry.json ([804..816] inline composer banner)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

/* Exact z-index stacking hierarchy from parity/reverse/bundles/main.js */
enum {
	CSG_OVERLAY_Z_BASE             = 10,
	CSG_OVERLAY_Z_SIDEBAR_BACKDROP = 40,
	CSG_OVERLAY_Z_SIDEBAR_DRAWER   = 50,
	CSG_OVERLAY_Z_SHEET_BACKDROP   = 4000,
	CSG_OVERLAY_Z_SHEET_VIEWPORT   = 4001,
	CSG_OVERLAY_Z_MODAL            = 5000,
	CSG_OVERLAY_Z_QUICK_INPUT      = 5050,
	CSG_OVERLAY_Z_POPOVER          = 6000,
	CSG_OVERLAY_Z_WEBVIEW_CARD     = 6000,
	CSG_OVERLAY_Z_DEVICE_CHOOSER   = 6000,
	CSG_OVERLAY_Z_HOTBOX           = 6000,
	CSG_OVERLAY_Z_TOAST            = 7000,
	CSG_OVERLAY_Z_NUX_TOAST        = 7000,
	CSG_OVERLAY_Z_TOOLTIP          = 8000
};

/* Overlay layout and stack limits matching OVERLAY_INVENTORY.md */
enum {
	CSG_OVERLAY_MAX_TOASTS          = 5,
	CSG_OVERLAY_TOOLTIP_SIDE_OFFSET = 6,
	CSG_OVERLAY_STACK_CAP           = 16
};

/* Overlay surface kinds */
typedef enum csg_overlay_kind {
	CSG_OVERLAY_DIALOG      = 0,
	CSG_OVERLAY_ALERTDIALOG = 1,
	CSG_OVERLAY_POPOVER     = 2,
	CSG_OVERLAY_SHEET       = 3,
	CSG_OVERLAY_DRAWER      = 4,
	CSG_OVERLAY_TOAST       = 5,
	CSG_OVERLAY_BANNER      = 6,
	CSG_OVERLAY_TOOLTIP     = 7
} csg_overlay_kind_t;

/* Dismissal rule bitmask */
enum {
	CSG_DISMISS_ESCAPE        = (1u << 0),
	CSG_DISMISS_OUTSIDE_PRESS = (1u << 1),
	CSG_DISMISS_CLOSE_BUTTON  = (1u << 2),
	CSG_DISMISS_SWIPE_DOWN    = (1u << 3),
	CSG_DISMISS_TIMEOUT       = (1u << 4),
	CSG_DISMISS_POINTER_OUT   = (1u << 5),
	CSG_DISMISS_SCROLL        = (1u << 6)
};

/* Focus and lock state bitmask for runtime overlay stack entries */
enum {
	CSG_OVERLAY_FLAG_MODAL         = (1u << 0),
	CSG_OVERLAY_FLAG_FOCUS_TRAP    = (1u << 1),
	CSG_OVERLAY_FLAG_AUTOFOCUS     = (1u << 2),
	CSG_OVERLAY_FLAG_RESTORE_FOCUS = (1u << 3),
	CSG_OVERLAY_FLAG_PENDING_LOCK  = (1u << 4),
	CSG_OVERLAY_FLAG_DESTRUCTIVE   = (1u << 5),
	CSG_OVERLAY_FLAG_SAFE_AREA     = (1u << 6)
};

/* Fixed-capacity, zero-allocation LIFO overlay stack entry */
typedef struct csg_overlay_stack_entry {
	const char *id;
	uint16_t    z_index;
	uint16_t    opener_node_id;
	uint8_t     dismiss_flags;
	uint8_t     state_flags;
} csg_overlay_stack_entry_t;

typedef struct csg_overlay_stack {
	csg_overlay_stack_entry_t items[CSG_OVERLAY_STACK_CAP];
	size_t                    count;
} csg_overlay_stack_t;

/* Data-driven overlay definition entry */
typedef struct csg_overlay_def {
	const char        *id;
	csg_overlay_kind_t kind;
	const char        *trigger_id;
	uint16_t           z_index;
	uint16_t           backdrop_z;
	uint8_t            dismiss_flags;
	bool               modal;
	bool               focus_trap;
	float              x;
	float              y;
	float              w;
	float              h;
	const char        *route_or_action;
	const char        *source_artifact;
} csg_overlay_def_t;

/* Reference geometry for @ui-settings Settings modal (08_settings_modal.json) */
typedef struct csg_settings_modal_ref {
	uint16_t z_index;
	float    backdrop_x, backdrop_y, backdrop_w, backdrop_h;
	float    dialog_x, dialog_y, dialog_w, dialog_h;
	float    close_x, close_y, close_w, close_h;
	float    search_x, search_y, search_w, search_h;
} csg_settings_modal_ref_t;

/* Node IDs (600..659 reserved for dialogs/overlays surface) */
enum {
	CSG_DIALOGS_NODE_ROOT              = 600,
	CSG_DIALOGS_NODE_MODAL_SHELL       = 601,
	CSG_DIALOGS_NODE_MODAL_BACKDROP    = 602,
	CSG_DIALOGS_NODE_MODAL_POSITIONER  = 603,
	CSG_DIALOGS_NODE_MODAL_DIALOG      = 604,
	CSG_DIALOGS_NODE_MODAL_HEADER      = 605,
	CSG_DIALOGS_NODE_MODAL_TITLE       = 606,
	CSG_DIALOGS_NODE_MODAL_CLOSE       = 607,
	CSG_DIALOGS_NODE_MODAL_BODY        = 608,
	CSG_DIALOGS_NODE_MODAL_FOOTER      = 609,
	CSG_DIALOGS_NODE_MODAL_CANCEL      = 610,
	CSG_DIALOGS_NODE_MODAL_CONFIRM     = 611,

	CSG_DIALOGS_NODE_QUICK_INPUT_LAYER = 612,
	CSG_DIALOGS_NODE_QUICK_INPUT_BOX   = 613,
	CSG_DIALOGS_NODE_QUICK_INPUT_FIELD = 614,
	CSG_DIALOGS_NODE_QUICK_INPUT_LIST  = 615,

	CSG_DIALOGS_NODE_POPOVER_POS       = 616,
	CSG_DIALOGS_NODE_POPOVER_PANEL     = 617,
	CSG_DIALOGS_NODE_POPOVER_HEADING   = 618,

	CSG_DIALOGS_NODE_SHEET_BACKDROP    = 619,
	CSG_DIALOGS_NODE_SHEET_VIEWPORT    = 620,
	CSG_DIALOGS_NODE_SHEET_POPUP       = 621,
	CSG_DIALOGS_NODE_SHEET_GRABBER     = 622,

	CSG_DIALOGS_NODE_DRAWER_BACKDROP   = 623,
	CSG_DIALOGS_NODE_DRAWER_PANEL      = 624,

	CSG_DIALOGS_NODE_WEBVIEW_CARD      = 625,
	CSG_DIALOGS_NODE_WEBVIEW_INPUT     = 626,
	CSG_DIALOGS_NODE_WEBVIEW_SUBMIT    = 627,

	CSG_DIALOGS_NODE_BANNER_ROOT       = 628,
	CSG_DIALOGS_NODE_BANNER_TITLE      = 629,
	CSG_DIALOGS_NODE_BANNER_BODY       = 630,
	CSG_DIALOGS_NODE_BANNER_CTA        = 631,
	CSG_DIALOGS_NODE_BANNER_CLOSE      = 632,

	CSG_DIALOGS_NODE_TOAST_VIEWPORT    = 633,
	CSG_DIALOGS_NODE_TOAST_ROOT        = 634,
	CSG_DIALOGS_NODE_TOAST_TITLE       = 635,
	CSG_DIALOGS_NODE_TOAST_DESC        = 636,
	CSG_DIALOGS_NODE_TOAST_DISMISS     = 637,

	CSG_DIALOGS_NODE_TOOLTIP           = 638,

	/* 10. SSH & Remote Connection Dialog (main.js:L19542..19559, L20274; ui-dialogs-0001..0018) */
	CSG_DIALOGS_NODE_SSH_DIALOG        = 639,
	CSG_DIALOGS_NODE_SSH_HOST_INPUT    = 640,
	CSG_DIALOGS_NODE_SSH_CONNECT_BTN   = 641,
	CSG_DIALOGS_NODE_SSH_VALIDATION    = 642,
	CSG_DIALOGS_NODE_SSH_PROGRESS      = 643,
	CSG_DIALOGS_NODE_SSH_ERROR         = 644,
	CSG_DIALOGS_NODE_SSH_CONFIG_FILE   = 645,
	CSG_DIALOGS_NODE_SSH_CONFIG_NAME   = 646,
	CSG_DIALOGS_NODE_SSH_CONFIG_CHOOSE = 647,
	CSG_DIALOGS_NODE_SSH_CONFIG_DEF    = 648,
	CSG_DIALOGS_NODE_SSH_GROUP_LABEL   = 649,
	CSG_DIALOGS_NODE_SSH_HOST_OPTION   = 650,
	CSG_DIALOGS_NODE_SSH_HOST_ICON     = 651,
	CSG_DIALOGS_NODE_SSH_HOST_ACTION   = 652,
	CSG_DIALOGS_NODE_SSH_HIDDEN_TOGGLE = 653,
	CSG_DIALOGS_NODE_SSH_HOST_LABEL    = 654,
	CSG_DIALOGS_NODE_SSH_SIGNIN_SUB    = 655,
	CSG_DIALOGS_NODE_SSH_PROJECT_ITEM  = 656,

	/* 11. QR Sync Enrollment & Scanner Modal (docs/sync/qr-enrollment-spec.md, 560x660 dead-center) */
	CSG_DIALOGS_NODE_QR_MODAL          = 657,
	CSG_DIALOGS_NODE_QR_BACKDROP       = 658,
	CSG_DIALOGS_NODE_QR_FRAME          = 659,
	CSG_DIALOGS_NODE_QR_HEADER         = 660,
	CSG_DIALOGS_NODE_QR_TITLE          = 661,
	CSG_DIALOGS_NODE_QR_CLOSE          = 662,
	CSG_DIALOGS_NODE_QR_TAB_PRESENT    = 663,
	CSG_DIALOGS_NODE_QR_TAB_SCAN       = 664,
	CSG_DIALOGS_NODE_QR_STATUS_BADGE   = 665,
	CSG_DIALOGS_NODE_QR_SVG_SLOT       = 666,
	CSG_DIALOGS_NODE_QR_TTL            = 667,
	CSG_DIALOGS_NODE_QR_WORDS_GRID     = 668,
	CSG_DIALOGS_NODE_QR_COPY_ALL       = 669,
	CSG_DIALOGS_NODE_QR_REGENERATE     = 670,
	CSG_DIALOGS_NODE_QR_SCAN_VIDEO     = 671,
	CSG_DIALOGS_NODE_QR_SCAN_STATUS    = 672,
	CSG_DIALOGS_NODE_QR_MANUAL_INPUT   = 673,
	CSG_DIALOGS_NODE_QR_MANUAL_SUBMIT  = 674,
	CSG_DIALOGS_NODE_TOAST_NOTIF_DISM  = 675,
	CSG_DIALOGS_NODE_TOAST_VP_ALIAS    = 676,
	CSG_DIALOGS_NODE_QR_POSITIONER     = 677,
	CSG_DIALOGS_NODE_QR_PANEL_PRESENT  = 678,
	CSG_DIALOGS_NODE_QR_TOGGLE_WORDS   = 679,
	CSG_DIALOGS_NODE_QR_PANEL_SCAN     = 680,
	CSG_DIALOGS_NODE_QR_SCAN_CAPTURE   = 681
};

/* Event IDs (1601..1620 reserved for dialogs/overlays surface) */
enum {
	CSG_DIALOGS_EV_MODAL_CLOSE         = 1601,
	CSG_DIALOGS_EV_MODAL_BACKDROP      = 1602,
	CSG_DIALOGS_EV_MODAL_CONFIRM       = 1603,
	CSG_DIALOGS_EV_MODAL_KEYDOWN       = 1604,
	CSG_DIALOGS_EV_QUICK_INPUT_CHANGE  = 1605,
	CSG_DIALOGS_EV_QUICK_INPUT_SUBMIT  = 1606,
	CSG_DIALOGS_EV_POPOVER_DISMISS     = 1607,
	CSG_DIALOGS_EV_SHEET_DISMISS       = 1608,
	CSG_DIALOGS_EV_DRAWER_DISMISS      = 1609,
	CSG_DIALOGS_EV_WEBVIEW_SUBMIT      = 1610,
	CSG_DIALOGS_EV_BANNER_DISMISS      = 1611,
	CSG_DIALOGS_EV_TOAST_DISMISS       = 1612,
	CSG_DIALOGS_EV_SSH_HOST_INPUT      = 1613,
	CSG_DIALOGS_EV_SSH_CONNECT         = 1614,
	CSG_DIALOGS_EV_SSH_CONFIG_CHOOSE   = 1615,
	CSG_DIALOGS_EV_SSH_CONFIG_DEFAULT  = 1616,
	CSG_DIALOGS_EV_SSH_HOST_SELECT     = 1617,
	CSG_DIALOGS_EV_SSH_HOST_ACTION     = 1618,
	CSG_DIALOGS_EV_SSH_HIDDEN_TOGGLE   = 1619,
	CSG_DIALOGS_EV_SSH_PROJECT_SELECT  = 1620,
	CSG_DIALOGS_EV_QR_CLOSE            = 1621,
	CSG_DIALOGS_EV_QR_TAB_PRESENT      = 1622,
	CSG_DIALOGS_EV_QR_TAB_SCAN         = 1623,
	CSG_DIALOGS_EV_QR_COPY_ALL         = 1624,
	CSG_DIALOGS_EV_QR_REGENERATE       = 1625,
	CSG_DIALOGS_EV_QR_MANUAL_SUBMIT    = 1626
};

/* Event bitmasks matching 1u << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_DIALOGS_EVMASK_CLICK   (1u << 1)
#define CSG_DIALOGS_EVMASK_INPUT   (1u << 2)
#define CSG_DIALOGS_EVMASK_SUBMIT  (1u << 3)
#define CSG_DIALOGS_EVMASK_KEYDOWN (1u << 4)

const csg_uikit_surface_t      *csg_uikit_dialogs_surface(void);
const csg_overlay_def_t        *csg_uikit_dialogs_registry(size_t *out_count);
const csg_overlay_def_t        *csg_uikit_dialogs_extended_registry(size_t *out_count);
const csg_overlay_def_t        *csg_uikit_dialogs_find_overlay(const char *id);
const csg_overlay_def_t        *csg_uikit_dialogs_find_any_overlay(const char *id);
const char                     *csg_overlay_kind_name(csg_overlay_kind_t kind);
const csg_uikit_node_t         *csg_uikit_dialogs_find_node(uint16_t id);
const char                     *csg_uikit_dialogs_find_token(const char *css_var);
const csg_settings_modal_ref_t *csg_uikit_dialogs_settings_ref(void);

/* Zero-alloc LIFO overlay stack helpers */
void                             csg_overlay_stack_init(csg_overlay_stack_t *st);
bool                             csg_overlay_stack_push(csg_overlay_stack_t *st,
                                                        const char *id,
                                                        uint16_t z_index,
                                                        uint8_t dismiss_flags,
                                                        uint8_t state_flags,
                                                        uint16_t opener_node_id);
bool                             csg_overlay_stack_pop(csg_overlay_stack_t *st,
                                                       csg_overlay_stack_entry_t *out_entry);
bool                             csg_overlay_stack_remove(csg_overlay_stack_t *st,
                                                          const char *id,
                                                          csg_overlay_stack_entry_t *out_entry);
const csg_overlay_stack_entry_t *csg_overlay_stack_top(const csg_overlay_stack_t *st);
bool                             csg_overlay_stack_contains(const csg_overlay_stack_t *st,
                                                            const char *id);
size_t                           csg_overlay_stack_depth(const csg_overlay_stack_t *st);
bool                             csg_overlay_stack_set_pending(csg_overlay_stack_t *st,
                                                               const char *id,
                                                               bool pending);
bool                             csg_overlay_stack_dismiss_top(csg_overlay_stack_t *st,
                                                               uint8_t trigger_flag,
                                                               csg_overlay_stack_entry_t *out_closed);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_DIALOGS_H */
