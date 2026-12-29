#ifndef CSG_UIKIT_BROWSER_H
#define CSG_UIKIT_BROWSER_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter Browser, Webview & Computer
 * Actuator surfaces (283 parity rows: browser-actuator-0001..0283).
 *
 * Grounded in:
 *   - parity/dom/geometry.json[884..891] (aux panel / browser-hole-ancestor:
 *     628.8x983, 40px header strip, 620.8x935 body)
 *   - parity/css/stylesheets/compiled_tailwind.css (--color-computer-live-stage,
 *     @container/browser-bar, @container/omnibox, browser-hole-* rules L14862-14880)
 *   - parity/css/stylesheets/live.css (#agy-browser-tabstrip L4669-4725)
 *   - parity/reverse/bundles/main.js (154 data-testid anchors)
 *   - parity/reverse/asar/dist/preload.js (window.agyComputerPreview, 61 IPC channels)
 *   - parity/reverse/asar/dist/wcvIpcHandlers.js (26 wcv:* handlers)
 *   - parity/reverse/asar/dist/wcvZOrderController.js (CDP Input.dispatchMouseEvent,
 *     Input.dispatchKeyEvent, Input.insertText, capturePage/Page.captureScreenshot)
 *   - parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js
 *     (15 actuator verbs, 5 resolved-app outcomes)
 *   - parity/reverse/language_server/rpc_paths.json (14 Browser/ComputerViewerService RPCs)
 *   - parity/reverse/asar/dist/{scriptJail,scriptJailLockdown,guestPermissionPolicy,
 *     guestNetworkSanitizer,webviewDownloadRouting,webviewPopupSecurity,
 *     webviewSecurityState,webviewUploadValidation}.js (8 security/policy modules)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

/* Captured aux-panel / browser-hole geometry (parity/dom/geometry.json[884..891]) */
#define CSG_BROWSER_PANEL_X   1829.0f
#define CSG_BROWSER_PANEL_Y      0.0f
#define CSG_BROWSER_PANEL_W    628.8f
#define CSG_BROWSER_PANEL_H    983.0f
#define CSG_BROWSER_HEADER_H    40.0f
#define CSG_BROWSER_BODY_W     620.8f
#define CSG_BROWSER_BODY_H     935.0f

/* Assigned numeric surface ID in src/web/csg_uikit.h (CSG_SURF_ID_BROWSER) */
#define CSG_BROWSER_SURFACE_ID_HINT 31u

/* Verbatim Chrome product icon (web/ui/brand/svg/chrome-product-icon.svg) */
#define CSG_BROWSER_CHROME_ICON_PATH    "/brand/svg/chrome-product-icon.svg"
#define CSG_BROWSER_CHROME_ICON_VIEWBOX "0 -960 960 960"
#define CSG_BROWSER_CHROME_ICON_PATH_D \
	"M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"

/* Gemini 6-stop palette (zero muddy 4-color rainbow stops) */
#define CSG_BROWSER_GEMINI_STOP_1 "#b668a4"
#define CSG_BROWSER_GEMINI_STOP_2 "#994b75"
#define CSG_BROWSER_GEMINI_STOP_3 "#caaa6f"
#define CSG_BROWSER_GEMINI_STOP_4 "#4cbd9f"
#define CSG_BROWSER_GEMINI_STOP_5 "#3990f9"
#define CSG_BROWSER_GEMINI_STOP_6 "#3884f4"

/* Dusk STOMP proxy defaults (matching web/ui/dusk/dusk_stomp.js) */
#define CSG_BROWSER_STOMP_DEFAULT_DIR   "/stomp/"
#define CSG_BROWSER_STOMP_PRIMARY_RELAY "wss://vibeos.fracit.al/wisp/"
#define CSG_BROWSER_STOMP_RELAY_COUNT   3u
#define CSG_BROWSER_STOMP_ASSET_COUNT   5u
#define CSG_BROWSER_DEFAULT_MODE        "stomp-web"
#define CSG_BROWSER_DEFAULT_SESSION_ID  ""

/* Captured runtime timing/budget constants (wcvZOrderController.js & computerActuatorHandler.js) */
#define CSG_WCV_CAPTURE_RETRY_MS             35u
#define CSG_WCV_CDP_CAPTURE_TIMEOUT_MS     2000u
#define CSG_WCV_PRESS_OP_TIMEOUT_MS         100u
#define CSG_COMPUTER_FG_RESTORE_TIMEOUT_MS  500u
#define CSG_COMPUTER_MAX_LOCKED_APPS         16u
#define CSG_COMPUTER_MAX_WINDOW_SHOTS        16u

/* Node IDs (1..72) forming the Browser, Webview & Computer Actuator DOM tree */
enum {
	CSG_BROWSER_NODE_PANEL_ROOT             = 1,
	CSG_BROWSER_NODE_HOLE_ANCESTOR          = 2,
	CSG_BROWSER_NODE_HEADER_STRIP           = 3,
	CSG_BROWSER_NODE_TAB_STRIP              = 4,
	CSG_BROWSER_NODE_TAB_FAVICON_AGENT      = 5,
	CSG_BROWSER_NODE_TAB_FAVICON_CURSOR     = 6,
	CSG_BROWSER_NODE_TAB_FAVICON_RING       = 7,
	CSG_BROWSER_NODE_URL_BAR                = 8,
	CSG_BROWSER_NODE_OMNIBOX_PILL           = 9,
	CSG_BROWSER_NODE_URL_INPUT              = 10,
	CSG_BROWSER_NODE_URL_DISPLAY            = 11,
	CSG_BROWSER_NODE_URL_DANGEROUS_SCHEME   = 12,
	CSG_BROWSER_NODE_AUTOCOMPLETE_DROPDOWN  = 13,
	CSG_BROWSER_NODE_AUTOCOMPLETE_OPTION    = 14,
	CSG_BROWSER_NODE_HISTORY_DELETE_ITEM    = 15,
	CSG_BROWSER_NODE_BAR_DOWNLOADS          = 16,
	CSG_BROWSER_NODE_BAR_DRAFT_CAPSULE      = 17,
	CSG_BROWSER_NODE_BAR_DRAFT_REOPEN       = 18,
	CSG_BROWSER_NODE_BAR_DRAFT_DISCARD      = 19,
	CSG_BROWSER_NODE_BAR_INSPECT            = 20,
	CSG_BROWSER_NODE_BAR_OPEN_EXTERNAL      = 21,
	CSG_BROWSER_NODE_BAR_SCREENSHOT         = 22,
	CSG_BROWSER_NODE_BODY_STAGE             = 23,
	CSG_BROWSER_NODE_WEBVIEW_FRAME          = 24,
	CSG_BROWSER_NODE_INITIAL_STATE          = 25,
	CSG_BROWSER_NODE_LOOPBACK_LOADING       = 26,
	CSG_BROWSER_NODE_LOOPBACK_UNAVAILABLE   = 27,
	CSG_BROWSER_NODE_UNEMBEDDABLE_STATE     = 28,
	CSG_BROWSER_NODE_UNEMBEDDABLE_OPEN_WS   = 29,
	CSG_BROWSER_NODE_ERROR_OVERLAY          = 30,
	CSG_BROWSER_NODE_ERROR_RETRY            = 31,
	CSG_BROWSER_NODE_ERROR_OPEN_EXTERNAL    = 32,
	CSG_BROWSER_NODE_CERT_INTERSTITIAL      = 33,
	CSG_BROWSER_NODE_CERT_ERROR_CODE        = 34,
	CSG_BROWSER_NODE_CERT_ADVANCED_BTN      = 35,
	CSG_BROWSER_NODE_CERT_ADVANCED_PANEL    = 36,
	CSG_BROWSER_NODE_CERT_BACK_BTN          = 37,
	CSG_BROWSER_NODE_CERT_PROCEED_BTN       = 38,
	CSG_BROWSER_NODE_CURSOR_OVERLAY         = 39,
	CSG_BROWSER_NODE_CURSOR_POINTER         = 40,
	CSG_BROWSER_NODE_CURSOR_RIPPLE          = 41,
	CSG_BROWSER_NODE_CURSOR_PILL            = 42,
	CSG_BROWSER_NODE_CURSOR_STOP_BTN        = 43,
	CSG_BROWSER_NODE_DOWNLOAD_DRAWER        = 44,
	CSG_BROWSER_NODE_DOWNLOADS_CLEAR_ALL    = 45,
	CSG_BROWSER_NODE_DOWNLOADS_CLOSE        = 46,
	CSG_BROWSER_NODE_DOWNLOAD_ITEM          = 47,
	CSG_BROWSER_NODE_PICKED_ELEMENT_ACTIONS = 48,
	CSG_BROWSER_NODE_PICKED_ADD_TO_CHAT     = 49,
	CSG_BROWSER_NODE_PICKED_COMMENT         = 50,
	CSG_BROWSER_NODE_DEVICE_CHOOSER         = 51,
	CSG_BROWSER_NODE_DEVICE_CONNECT         = 52,
	CSG_BROWSER_NODE_DEVICE_CANCEL          = 53,
	CSG_BROWSER_NODE_PROMPT_CARD            = 54,
	CSG_BROWSER_NODE_PROMPT_INPUT           = 55,
	CSG_BROWSER_NODE_PROMPT_OK              = 56,
	CSG_BROWSER_NODE_PROMPT_CANCEL          = 57,
	CSG_BROWSER_NODE_SITE_DATA_DIALOG       = 58,
	CSG_BROWSER_NODE_CLEAR_DATA_BTN         = 59,
	CSG_BROWSER_NODE_CLEAR_DATA_CONFIRM     = 60,
	CSG_BROWSER_NODE_COMPUTER_LIVE_PANE     = 61,
	CSG_BROWSER_NODE_COMPUTER_WINDOW_STRIP  = 62,
	CSG_BROWSER_NODE_COMPUTER_WINDOW_TAB    = 63,
	CSG_BROWSER_NODE_COMPUTER_LIVE_STAGE    = 64,
	CSG_BROWSER_NODE_COMPUTER_VIEWPORT_RING = 65,
	CSG_BROWSER_NODE_COMPUTER_STOP_BTN      = 66,
	CSG_BROWSER_NODE_COMPUTER_RECONNECT_BTN = 67,
	CSG_BROWSER_NODE_COMPUTER_CONFIRM_CARD  = 68,
	CSG_BROWSER_NODE_COMPUTER_PERMS_CARD    = 69,
	CSG_BROWSER_NODE_COMPUTER_PERMS_CONT    = 70,
	CSG_BROWSER_NODE_COMPUTER_APP_POLICIES  = 71,
	CSG_BROWSER_NODE_COMPUTER_REVOKE_ALL    = 72,
	CSG_BROWSER_NODE_BUILTIN_WEBVIEW_POOL   = 73,
	CSG_BROWSER_NODE_BUILTIN_BACK           = 74,
	CSG_BROWSER_NODE_BUILTIN_FORWARD        = 75,
	CSG_BROWSER_NODE_BUILTIN_RELOAD         = 76,
	CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BOX   = 77,
	CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BTN   = 78
};

/* Event handler IDs (1500..1549 reserved for browser/webview/actuator surface) */
enum {
	CSG_BROWSER_EV_NAVIGATE                = 1501,
	CSG_BROWSER_EV_URL_INPUT               = 1502,
	CSG_BROWSER_EV_AUTOCOMPLETE_SELECT     = 1503,
	CSG_BROWSER_EV_HISTORY_DELETE          = 1504,
	CSG_BROWSER_EV_TOGGLE_DOWNLOADS        = 1505,
	CSG_BROWSER_EV_DRAFT_REOPEN            = 1506,
	CSG_BROWSER_EV_DRAFT_DISCARD           = 1507,
	CSG_BROWSER_EV_TOGGLE_INSPECT          = 1508,
	CSG_BROWSER_EV_OPEN_EXTERNAL           = 1509,
	CSG_BROWSER_EV_CAPTURE_SCREENSHOT      = 1510,
	CSG_BROWSER_EV_UNEMBEDDABLE_OPEN_WS    = 1511,
	CSG_BROWSER_EV_ERROR_RETRY             = 1512,
	CSG_BROWSER_EV_CERT_TOGGLE_ADVANCED    = 1513,
	CSG_BROWSER_EV_CERT_BACK               = 1514,
	CSG_BROWSER_EV_CERT_PROCEED            = 1515,
	CSG_BROWSER_EV_AGENT_STOP              = 1516,
	CSG_BROWSER_EV_DOWNLOADS_CLEAR_ALL     = 1517,
	CSG_BROWSER_EV_DOWNLOADS_CLOSE         = 1518,
	CSG_BROWSER_EV_PICKED_ADD_TO_CHAT      = 1519,
	CSG_BROWSER_EV_PICKED_COMMENT          = 1520,
	CSG_BROWSER_EV_DEVICE_CONNECT          = 1521,
	CSG_BROWSER_EV_DEVICE_CANCEL           = 1522,
	CSG_BROWSER_EV_PROMPT_OK               = 1523,
	CSG_BROWSER_EV_PROMPT_CANCEL           = 1524,
	CSG_BROWSER_EV_CLEAR_DATA_OPEN         = 1525,
	CSG_BROWSER_EV_CLEAR_DATA_CONFIRM      = 1526,
	CSG_BROWSER_EV_COMPUTER_SELECT_WINDOW  = 1527,
	CSG_BROWSER_EV_COMPUTER_STOP           = 1528,
	CSG_BROWSER_EV_COMPUTER_RECONNECT      = 1529,
	CSG_BROWSER_EV_COMPUTER_PERMS_CONTINUE = 1530,
	CSG_BROWSER_EV_COMPUTER_REVOKE_ALL     = 1531
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_BROWSER_EVMASK_CLICK   (1u << 1)
#define CSG_BROWSER_EVMASK_INPUT   (1u << 2)
#define CSG_BROWSER_EVMASK_SUBMIT  (1u << 3)
#define CSG_BROWSER_EVMASK_KEYDOWN (1u << 4)

/* Implementation parity classification */
typedef enum {
	CSG_PARITY_REAL   = 0, /* Real webview/DOM/protocol implementation */
	CSG_PARITY_DESIGN = 1  /* Requires native OS/Electron/LS backend; honest DESIGN contract */
} csg_browser_impl_kind_t;

/* Computer actuator resolved-app outcome (computerActuatorHandler.js L448, L5124-5132) */
typedef enum {
	CSG_ACTUATOR_OUTCOME_FOUND            = 0,
	CSG_ACTUATOR_OUTCOME_DENIED           = 1,
	CSG_ACTUATOR_OUTCOME_BLOCKED_BY_USER  = 2,
	CSG_ACTUATOR_OUTCOME_HOSTED_BY_DENIED = 3,
	CSG_ACTUATOR_OUTCOME_NOT_FOUND        = 4
} csg_actuator_outcome_t;

typedef struct csg_browser_ipc_entry {
	const char             *checklist_id;
	const char             *channel;
	const char             *artifact;
	const char             *locator;
	csg_browser_impl_kind_t impl_kind;
} csg_browser_ipc_entry_t;

typedef struct csg_computer_actuator_verb {
	const char             *checklist_id;
	const char             *verb;
	const char             *locator;
	bool                    is_gated;
	bool                    is_read_only;
	bool                    is_element_call;
	csg_browser_impl_kind_t impl_kind;
} csg_computer_actuator_verb_t;

typedef struct csg_browser_testid_anchor {
	const char *checklist_id;
	const char *testid;
	const char *locator;
} csg_browser_testid_anchor_t;

typedef struct csg_browser_security_module {
	const char             *checklist_id;
	const char             *module_name;
	const char             *artifact;
	const char             *summary;
	csg_browser_impl_kind_t impl_kind;
} csg_browser_security_module_t;

typedef enum {
	CSG_BROWSER_MODE_LOCAL     = 0,
	CSG_BROWSER_MODE_STOMP_WEB = 1,
	CSG_BROWSER_MODE_REMOTE    = 2
} csg_browser_transport_mode_t;

typedef enum {
	CSG_BROWSER_SEC_NEUTRAL   = 0,
	CSG_BROWSER_SEC_SECURE    = 1,
	CSG_BROWSER_SEC_INSECURE  = 2,
	CSG_BROWSER_SEC_DANGEROUS = 3
} csg_browser_security_state_t;

typedef struct csg_browser_icon_desc {
	const char *name;
	const char *path;
	const char *view_box;
	const char *path_d;
	uint16_t    width;
	uint16_t    height;
} csg_browser_icon_desc_t;

typedef struct csg_browser_nav_check {
	bool                         allowed;
	bool                         dangerous;
	csg_browser_security_state_t security;
	const char                  *scheme;
} csg_browser_nav_check_t;

/* Primary UIKit surface descriptor (consumed by csg_vdom_mount_surface) */
const csg_uikit_surface_t *csg_uikit_browser_surface(void);
/* Compact integrated browser widget descriptor (for mountIntegratedBrowserWidget A/B slot) */
const csg_uikit_surface_t *csg_uikit_browser_widget_surface(void);
const csg_uikit_node_t    *csg_uikit_browser_find_node(uint16_t id);
const char                *csg_uikit_browser_find_token(const char *css_var);

/* Zero-malloc runtime helpers for WASM/JS parity (matches dusk_stomp.js) */
const csg_browser_icon_desc_t *csg_uikit_browser_icons(size_t *out_count);
const char *const             *csg_uikit_browser_stomp_relays(size_t *out_count);
const char *const             *csg_uikit_browser_stomp_assets(size_t *out_count);
csg_browser_nav_check_t        csg_uikit_browser_check_nav_url(const char *raw_url, bool allow_about);
const char                    *csg_uikit_browser_security_label(csg_browser_security_state_t security);
const char                    *csg_uikit_browser_mode_name(csg_browser_transport_mode_t mode);
bool                           csg_uikit_browser_permission_denied(const char *permission,
                                                                   bool agent_controlling);

/* Complete static-const parity catalogs covering all 283 checklist rows */
const csg_browser_ipc_entry_t       *csg_uikit_browser_preload_channels(size_t *out_count);
const csg_browser_ipc_entry_t       *csg_uikit_browser_wcv_channels(size_t *out_count);
const csg_browser_ipc_entry_t       *csg_uikit_browser_rpc_paths(size_t *out_count);
const csg_computer_actuator_verb_t  *csg_uikit_browser_actuator_verbs(size_t *out_count);
const char                          *csg_uikit_browser_outcome_name(csg_actuator_outcome_t outcome);
const csg_browser_testid_anchor_t   *csg_uikit_browser_testid_anchors(size_t *out_count);
const csg_browser_security_module_t *csg_uikit_browser_security_modules(size_t *out_count);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_BROWSER_H */
