#ifndef CSG_UIKIT_QR_H
#define CSG_UIKIT_QR_H

#include "qr/csg_qr_core.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 UIKit surface descriptor and zero-malloc VDOM patch emitter
 * for the QR Sync & Device Trust enrollment surface (zero heap allocations,
 * zero idle timers, plain ASCII).
 */

#define CSG_QR_SYNC_SURFACE_ID_SUGGESTED 37u /* CSG_SURF_ID_QRSYNC, events 9100..9199 */
#define CSG_QR_SYNC_WORD_COUNT           25u
#define CSG_QR_SYNC_DEFAULT_TTL_SEC      300u
#define CSG_QR_SYNC_MAX_TTL_SEC          3600u
#define CSG_QR_SYNC_CENTER_BADGE_PATH    "/brand/svg/qr-center-badge.svg"

/* Legacy pairing descriptor node IDs (preserved for test_uikit_qr.c). */
enum {
	CSG_QR_NODE_ROOT               = 1,
	CSG_QR_NODE_BACKDROP           = 2,
	CSG_QR_NODE_DIALOG_TITLE       = 3,
	CSG_QR_NODE_MODAL              = 4,
	CSG_QR_NODE_QR_SECTION         = 5,
	CSG_QR_NODE_QR_HOST            = 6,
	CSG_QR_NODE_COPY_LINK_ROW      = 7,
	CSG_QR_NODE_CODE_SLOT          = 8,
	CSG_QR_NODE_CODE_EXPIRY        = 9,
	CSG_QR_NODE_CODE               = 10,
	CSG_QR_NODE_COPY_CODE_BTN      = 11,
	CSG_QR_NODE_NEW_CODE_BTN       = 12,
	CSG_QR_NODE_CODE_REPLACED_NOTE = 13,
	CSG_QR_NODE_LOADING            = 14,
	CSG_QR_NODE_INITIALIZING       = 15,
	CSG_QR_NODE_RETRY_BTN          = 16,
	CSG_QR_NODE_ONE_TIME_WARNING   = 17,
	CSG_QR_NODE_EXPIRED_BANNER     = 18,
	CSG_QR_NODE_GENERATE_NEW_BTN   = 19,
	CSG_QR_NODE_ERROR              = 20
};

/* QR Sync Enrollment & Scanner Modal node IDs (matches qr_sync_modal.js). */
enum {
	CSG_QRM_NODE_ROOT         = 1,
	CSG_QRM_NODE_BACKDROP     = 2,
	CSG_QRM_NODE_POSITIONER   = 3,
	CSG_QRM_NODE_FRAME        = 4,
	CSG_QRM_NODE_HEADER       = 5,
	CSG_QRM_NODE_TITLE        = 6,
	CSG_QRM_NODE_HEADER_BTNS  = 7,
	CSG_QRM_NODE_COPY_ALL_BTN = 8,
	CSG_QRM_NODE_CLOSE_BTN    = 9,
	CSG_QRM_NODE_BODY         = 10,
	CSG_QRM_NODE_TABLIST      = 11,
	CSG_QRM_NODE_TAB_PRESENT  = 12,
	CSG_QRM_NODE_TAB_SCAN     = 13,
	CSG_QRM_NODE_STATUS_BADGE = 14,
	CSG_QRM_NODE_PANEL_PRES   = 15,
	CSG_QRM_NODE_SVG_SLOT     = 16,
	CSG_QRM_NODE_TTL          = 17,
	CSG_QRM_NODE_PRES_ACTIONS = 18,
	CSG_QRM_NODE_TOGGLE_WORDS = 19,
	CSG_QRM_NODE_REGENERATE   = 20,
	CSG_QRM_NODE_WORDS_GRID   = 21,
	CSG_QRM_NODE_PANEL_SCAN   = 22,
	CSG_QRM_NODE_SCAN_VIDEO   = 23,
	CSG_QRM_NODE_SCAN_STATUS  = 24,
	CSG_QRM_NODE_SCAN_CAP_ROW = 25,
	CSG_QRM_NODE_SCAN_CAPTURE = 26,
	CSG_QRM_NODE_SCAN_INPUT   = 27,
	CSG_QRM_NODE_SCAN_SUB_ROW = 28,
	CSG_QRM_NODE_SCAN_SUBMIT  = 29,
	CSG_QRM_NODE_WORD_BASE    = 100 /* 25 * 3 nodes: 100..174 */
};

enum {
	CSG_QR_EV_COPY_ALL     = 9101,
	CSG_QR_EV_SCAN         = 9102,
	CSG_QR_EV_REFRESH      = 9103,
	CSG_QR_EV_CLOSE        = 9104,
	CSG_QR_EV_TAB_PRESENT  = 9105,
	CSG_QR_EV_TOGGLE_WORDS = 9106,
	CSG_QR_EV_CAPTURE      = 9107,
	CSG_QR_EV_SUBMIT_RAW   = 9108
};

typedef enum csg_qr_modal_state {
	CSG_QR_STATE_GENERATING = 0,
	CSG_QR_STATE_READY      = 1,
	CSG_QR_STATE_COPIED     = 2,
	CSG_QR_STATE_EXPIRED    = 3,
	CSG_QR_STATE_SCANNING   = 4,
	CSG_QR_STATE_SCANNED    = 5,
	CSG_QR_STATE_FAILED     = 6
} csg_qr_modal_state_t;

typedef enum csg_qr_modal_mode {
	CSG_QR_MODE_PRESENT = 0,
	CSG_QR_MODE_SCAN    = 1
} csg_qr_modal_mode_t;

typedef struct csg_qr_modal_view {
	csg_qr_modal_state_t state;
	csg_qr_modal_mode_t  mode;
	bool                 is_open;
	bool                 words_visible;
	bool                 capture_visible;
	uint32_t             ttl_remaining_sec;
	const char          *error_text;
	const char          *camera_status;
	const char          *words[CSG_QR_SYNC_WORD_COUNT];
	size_t               word_count;
	const char          *qr_svg;
} csg_qr_modal_view_t;

/* Preserved 20-node pairing surface descriptor (used by test_uikit_qr.c). */
const csg_uikit_surface_t *csg_uikit_qr_surface(void);

/* Static-const 29-node QR Sync Enrollment & Scanner Modal surface descriptor. */
const csg_uikit_surface_t *csg_uikit_qr_modal_surface(void);

/*
 * Zero-malloc pure-C11 binary VDOM patch emitter targeting
 * web/ui/vdom/csg_vdom_applier.js (CSG_PATCH_* opcodes).
 * Returns bytes written to out_buf, or 0 on invalid arguments or overflow.
 */
uint32_t csg_uikit_qr_emit_modal(const csg_qr_modal_view_t *view,
                                 uint8_t *out_buf,
                                 uint32_t out_cap);

/*
 * Strict URI validator blocking javascript:, data:, vbscript:, file:,
 * filesystem:, blob:, and about: (even with ASCII whitespace/control
 * obfuscation). Permits only http://, https://, and darkmatter://sync.
 */
bool csg_uikit_qr_is_safe_uri(const char *uri);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_QR_H */
