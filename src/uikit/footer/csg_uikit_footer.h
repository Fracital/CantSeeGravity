#ifndef CSG_UIKIT_FOOTER_H
#define CSG_UIKIT_FOOTER_H

#include "accounts/csg_accounts.h"
#include "accounts/csg_usage_ui.h"
#include "providers/csg_provider.h"
#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Workbench Status Bar & Footer UIKit descriptor (src/uikit/footer/).
 *
 * Grounded in:
 *   - parity/dom/geometry.json[792..881] (composer footer, workspace/env bar,
 *     announcements section, holiday reset banner)
 *   - parity/dom/live_dom.json (status-loading-spinner, status-unread-dot,
 *     holiday-hat-button, holiday-hat-card-wrapper, settings-button)
 *   - parity/dom/menus/05_model_picker.json (model selector + View Usage)
 *   - parity/css/custom_properties.json (Stock Dark palette tokens)
 *   - parity/reverse/bundles/main.js (86 data-testid anchors + toast-viewport L19906)
 *   - parity/reverse/asar/dist/tray.js (system tray status & agent count)
 *
 * Default static web target is Chrome-icon "Browser" (Dusk + STOMP + VFS + Git)
 * above calm "Darcy Reed . Guest". Zero heap allocation, zero idle timers,
 * zero hardcoded remote host defaults, static const data only.
 */

typedef enum csg_footer_node_id {
	CSG_FOOTER_NODE_ROOT               = 1,
	CSG_FOOTER_NODE_ANNOUNCEMENTS      = 2,
	CSG_FOOTER_NODE_HOLIDAY_BANNER     = 3,
	CSG_FOOTER_NODE_HOLIDAY_TITLE      = 4,
	CSG_FOOTER_NODE_HOLIDAY_SUBTITLE   = 5,
	CSG_FOOTER_NODE_HOLIDAY_DISMISS    = 6,
	CSG_FOOTER_NODE_HOLIDAY_GOT_IT     = 7,
	CSG_FOOTER_NODE_CONN_BANNER        = 8,
	CSG_FOOTER_NODE_CONN_BANNER_TEXT   = 9,
	CSG_FOOTER_NODE_TRUST_BANNER       = 10,
	CSG_FOOTER_NODE_TRUST_TEXT         = 11,
	CSG_FOOTER_NODE_TRUST_BTN          = 12,
	CSG_FOOTER_NODE_TRUST_ERROR        = 13,
	CSG_FOOTER_NODE_RESET_BANNER       = 14,
	CSG_FOOTER_NODE_RESET_DISMISS      = 15,
	CSG_FOOTER_NODE_WORKSPACE_BAR      = 16,
	CSG_FOOTER_NODE_PROJECT_BTN        = 17,
	CSG_FOOTER_NODE_PROJECT_BADGE      = 18,
	CSG_FOOTER_NODE_ENV_BTN            = 19,
	CSG_FOOTER_NODE_BRANCH_STATUS      = 20,
	CSG_FOOTER_NODE_COMPOSER_FOOTER    = 21,
	CSG_FOOTER_NODE_ADD_CONTEXT_BTN    = 22,
	CSG_FOOTER_NODE_MODEL_BTN          = 23,
	CSG_FOOTER_NODE_MODEL_LABEL        = 24,
	CSG_FOOTER_NODE_MODE_BTN           = 25,
	CSG_FOOTER_NODE_MODE_LABEL         = 26,
	CSG_FOOTER_NODE_SEND_BTN           = 27,
	CSG_FOOTER_NODE_STATUS_BAR         = 28,
	CSG_FOOTER_NODE_STATUS_BRANCH      = 29,
	CSG_FOOTER_NODE_STATUS_SYNC        = 30,
	CSG_FOOTER_NODE_STATUS_MODEL       = 31,
	CSG_FOOTER_NODE_STATUS_QUOTA       = 32,
	CSG_FOOTER_NODE_STATUS_CONN        = 33,
	CSG_FOOTER_NODE_STATUS_PROBLEMS    = 34,
	CSG_FOOTER_NODE_STATUS_VERSION     = 35,
	CSG_FOOTER_NODE_STATUS_TRAY        = 36,
	CSG_FOOTER_NODE_STATUS_NOTIF_BTN   = 37,
	CSG_FOOTER_NODE_STICKY_SHELVES     = 38,
	CSG_FOOTER_NODE_TOAST_VIEWPORT     = 39,
	CSG_FOOTER_NODE_TOAST_ITEM         = 40,
	CSG_FOOTER_NODE_TOAST_DISMISS      = 41,
	CSG_FOOTER_NODE_TOAST_ACTION       = 42,
	CSG_FOOTER_NODE_BOTTOM_TERMINAL    = 43,
	CSG_FOOTER_NODE_TERM_RESIZE        = 44,
	CSG_FOOTER_NODE_TERM_TITLE         = 45,
	CSG_FOOTER_NODE_TERM_SHELL         = 46,
	CSG_FOOTER_NODE_BOTTOM_SHEET       = 47,
	CSG_FOOTER_NODE_SHEET_GRABBER      = 48
} csg_footer_node_id_t;

typedef enum csg_footer_event_id {
	CSG_FOOTER_EV_DISMISS_HOLIDAY      = 8101,
	CSG_FOOTER_EV_ACK_HOLIDAY          = 8102,
	CSG_FOOTER_EV_TRUST_WORKSPACE      = 8103,
	CSG_FOOTER_EV_DISMISS_RESET_BANNER = 8104,
	CSG_FOOTER_EV_SELECT_PROJECT       = 8105,
	CSG_FOOTER_EV_SELECT_ENVIRONMENT   = 8106,
	CSG_FOOTER_EV_ADD_CONTEXT          = 8107,
	CSG_FOOTER_EV_SELECT_MODEL         = 8108,
	CSG_FOOTER_EV_SELECT_MODE          = 8109,
	CSG_FOOTER_EV_SEND_MESSAGE         = 8110,
	CSG_FOOTER_EV_OPEN_BRANCH_PICKER   = 8111,
	CSG_FOOTER_EV_TRIGGER_SYNC         = 8112,
	CSG_FOOTER_EV_OPEN_USAGE_VIEW      = 8113,
	CSG_FOOTER_EV_OPEN_CONN_STATUS     = 8114,
	CSG_FOOTER_EV_OPEN_PROBLEMS        = 8115,
	CSG_FOOTER_EV_OPEN_ABOUT_VERSION   = 8116,
	CSG_FOOTER_EV_OPEN_TRAY_MENU       = 8117,
	CSG_FOOTER_EV_TOGGLE_NOTIFICATIONS = 8118,
	CSG_FOOTER_EV_DISMISS_TOAST        = 8119,
	CSG_FOOTER_EV_TOAST_ACTION         = 8120,
	CSG_FOOTER_EV_TERM_SELECT_SHELL    = 8121
} csg_footer_event_id_t;

#define CSG_FOOTER_EVMASK_CLICK (1u << CSG_EV_CLICK)

typedef enum csg_footer_provenance {
	CSG_FOOTER_PROV_CAPTURED = 0,
	CSG_FOOTER_PROV_DESIGN   = 1
} csg_footer_provenance_t;

typedef enum csg_footer_align {
	CSG_FOOTER_ALIGN_LEFT  = 0,
	CSG_FOOTER_ALIGN_RIGHT = 1
} csg_footer_align_t;

/*
 * Data-driven status bar indicator descriptor.
 * Adding a new status indicator is adding one entry to k_footer_status_items[].
 */
typedef struct csg_footer_status_item {
	const char             *id;
	const char             *testid;
	const char             *label;
	const char             *default_value;
	const char             *aria_label;
	const char             *artifact;
	const char             *locator;
	uint16_t                node_id;
	uint16_t                event_id;
	csg_footer_align_t      align;
	csg_footer_provenance_t provenance;
} csg_footer_status_item_t;

/*
 * Complete 87-row checklist anchor record for shell-footer-0001..shell-footer-0087.
 */
typedef struct csg_footer_anchor {
	const char             *checklist_id;
	const char             *testid;
	const char             *tag;
	const char             *artifact;
	const char             *locator;
	csg_footer_provenance_t provenance;
} csg_footer_anchor_t;

/*
 * Default execution target descriptor for static web (no hardcoded SSH host).
 */
typedef struct csg_footer_target_desc {
	const char *id;
	const char *label;
	const char *kind;
	const char *icon_url;
} csg_footer_target_desc_t;

/*
 * Calm signed-out account descriptor (no "?" or "Sign in Guest").
 */
typedef struct csg_footer_account_desc {
	const char *display_name;
	const char *tier_label;
	const char *avatar_initial;
	const char *html_separator;
} csg_footer_account_desc_t;

/* Static const descriptor accessors (zero heap allocation). */
const csg_uikit_surface_t      *csg_uikit_footer_surface(void);
const csg_footer_status_item_t *csg_uikit_footer_status_items(size_t *out_count);
const csg_footer_anchor_t      *csg_uikit_footer_anchors(size_t *out_count);
const csg_footer_target_desc_t *csg_uikit_footer_default_target(void);
const csg_footer_account_desc_t *csg_uikit_footer_default_account(void);

/*
 * Format stacked footer target label (zero heap allocation):
 *   browser / empty -> "Browser"
 *   host / local    -> "This Computer"
 *   firejail-host   -> "JAIL: <jail>" or "JAIL: none"
 *   firejail-remote -> "JAIL: <jail> (<host>)" / "JAIL: <jail>" / "SSH: <host>"
 *   remote + host   -> "SSH: <host>"
 */
size_t csg_uikit_footer_format_target_label(
	const char *mode,
	const char *host,
	const char *jail,
	char *out_buf,
	size_t out_cap
);

/*
 * Format calm signed-out / account label (zero heap allocation):
 *   defaults to "Darcy Reed" and "Guest" (outputs "Darcy Reed . Guest").
 */
size_t csg_uikit_footer_format_account_label(
	const char *display_name,
	const char *tier_label,
	char *out_buf,
	size_t out_cap
);

/*
 * Live @infra quota/usage bindings (delegates directly to csg_usage_ui.h).
 * Zero heap allocation; writes into caller-supplied out_buf.
 */
size_t csg_uikit_footer_render_usage_json(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

size_t csg_uikit_footer_render_usage_html(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

/*
 * Live @oauth + @infra model/mode/quota status formatter.
 * Reads real provider metadata via csg_provider_get() and real quota via
 * csg_accounts_select_for_ide() + csg_account_find_quota_const().
 */
size_t csg_uikit_footer_format_model_status(
	csg_provider_id_t provider_id,
	const csg_account_store_t *store,
	const char *model_id,
	const char *mode_label,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

/*
 * Exact parity/reverse/asar/dist/tray.js:L50-54 running-agent label formatter:
 *   0 -> "No agents running"
 *   1 -> "1 agent running"
 *   N -> "<N> agents running"
 */
size_t csg_uikit_footer_format_tray_label(
	uint32_t running_agents,
	char *out_buf,
	size_t out_cap
);

/*
 * Mount the static footer surface via csg_vdom_mount_surface() and overlay
 * live @infra + @oauth values into the VDOM back-buffer with zero heap allocs.
 */
void csg_uikit_footer_mount_live(
	csg_vdom_t *v,
	const csg_account_store_t *store,
	csg_provider_id_t provider_id,
	const char *model_id,
	const char *mode_label,
	const char *branch_name,
	uint32_t latency_ms,
	uint32_t error_count,
	uint32_t warning_count,
	uint32_t running_agents,
	int64_t now_sec
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_FOOTER_H */
