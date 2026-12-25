#ifndef CSG_UIKIT_IPC_H
#define CSG_UIKIT_IPC_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity IPC, Notifications, Mic &
 * Local Storage surfaces.
 *
 * Grounded in:
 *   - parity/reverse/asar/dist/preload.js (contextBridge globals & IPC channels)
 *   - parity/reverse/asar/dist/ipcHandlers.js (notification:*, mic:*, storage:*, agent:*, shell:*)
 *   - parity/reverse/bundles/main.js (L19833..L19909 Toast/Notification/Permission/NUX DOM)
 *   - parity/css/stylesheets/compiled_tailwind.css (.toast-viewport, .toast-root, .agy-toast, .surface-glass)
 *   - parity/css/custom_properties.json (resolved dark-theme tokens)
 *   - parity/reverse/js_analysis/ipc_channels.json (49 bundle string tokens audited)
 *   - parity/reverse/js_analysis/routes.json (10 SPA routes)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

/* Captured reference viewport (parity/dom/live_dom.json, parity/dom/geometry.json) */
#define CSG_IPC_VIEWPORT_W 1829.0f
#define CSG_IPC_VIEWPORT_H 983.0f

/* Node IDs (1..24) for the IPC/Notifications/Mic/Storage VDOM surface */
enum {
	CSG_IPC_NODE_ROOT                  = 1,
	/* Toast Notification Viewport (verbatim main.js L19909 + compiled_tailwind.css) */
	CSG_IPC_NODE_TOAST_VIEWPORT        = 2,
	CSG_IPC_NODE_TOAST_NOTIF           = 3,  /* data-testid="toast-notification" */
	CSG_IPC_NODE_TOAST_NOTIF_CONTENT   = 4,
	CSG_IPC_NODE_TOAST_NOTIF_AVATAR    = 5,  /* data-testid="toast-notification-agent-avatar" */
	CSG_IPC_NODE_TOAST_NOTIF_TITLE     = 6,
	CSG_IPC_NODE_TOAST_NOTIF_DISMISS   = 7,  /* data-testid="toast-notification-dismiss" */
	CSG_IPC_NODE_TOAST_NOTIF_DESC      = 8,
	CSG_IPC_NODE_TOAST_NOTIF_ACTION    = 9,  /* data-testid="toast-notification-action" */
	CSG_IPC_NODE_TOAST_NOTIF_ACTION2   = 10, /* data-testid="toast-notification-secondary-action" */
	/* Permission Toast (verbatim main.js L19897-L19899) */
	CSG_IPC_NODE_TOAST_PERM            = 11, /* data-testid="toast-permission" */
	CSG_IPC_NODE_TOAST_PERM_TITLE      = 12,
	CSG_IPC_NODE_TOAST_PERM_DESC       = 13,
	CSG_IPC_NODE_TOAST_PERM_ALLOW      = 14,
	CSG_IPC_NODE_TOAST_PERM_DENY       = 15,
	/* NUX Toast (verbatim main.js L19833-L19834) */
	CSG_IPC_NODE_NUX_TOAST             = 16,
	/* DESIGN: Desktop Mic panel (not mounted in idle live_dom.json) */
	CSG_IPC_NODE_MIC_PANEL             = 17,
	CSG_IPC_NODE_MIC_STATUS_BADGE      = 18,
	CSG_IPC_NODE_MIC_BTN_REQUEST       = 19,
	CSG_IPC_NODE_MIC_BTN_PREFS         = 20,
	/* DESIGN: Local Storage panel (not mounted in idle live_dom.json) */
	CSG_IPC_NODE_STORAGE_PANEL         = 21,
	CSG_IPC_NODE_STORAGE_QUOTA_BADGE   = 22,
	CSG_IPC_NODE_STORAGE_BTN_REFRESH   = 23,
	CSG_IPC_NODE_NOTIF_BTN_PREFS       = 24,
	CSG_IPC_NODE_STORAGE_KV_LIST       = 25,
	CSG_IPC_NODE_BTN_TOAST_DEMO        = 26
};

/* Event handler IDs (1600..1619 reserved for IPC/Notifications/Mic/Storage surface) */
enum {
	CSG_IPC_EV_TOAST_DISMISS      = 1601,
	CSG_IPC_EV_TOAST_ACTION       = 1602,
	CSG_IPC_EV_TOAST_ACTION2      = 1603,
	CSG_IPC_EV_PERM_ALLOW         = 1604,
	CSG_IPC_EV_PERM_DENY          = 1605,
	CSG_IPC_EV_MIC_REQUEST        = 1606,
	CSG_IPC_EV_MIC_OPEN_PREFS     = 1607,
	CSG_IPC_EV_STORAGE_REFRESH    = 1608,
	CSG_IPC_EV_NOTIF_OPEN_PREFS   = 1609,
	CSG_IPC_EV_TOAST_DEMO         = 1610
};

/* Event bitmask matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_IPC_EVMASK_CLICK (1u << 1)

typedef enum csg_ipc_port_status {
	CSG_IPC_NOT_IMPLEMENTED = 0,
	CSG_IPC_PARTIAL         = 1,
	CSG_IPC_IMPLEMENTED     = 2
} csg_ipc_port_status_t;

typedef enum csg_ipc_direction {
	CSG_IPC_DIR_INVOKE    = 0, /* renderer -> main (ipcRenderer.invoke) */
	CSG_IPC_DIR_SEND      = 1, /* renderer -> main (ipcRenderer.send) */
	CSG_IPC_DIR_SEND_SYNC = 2, /* renderer -> main (ipcRenderer.sendSync) */
	CSG_IPC_DIR_EVENT     = 3  /* main -> renderer (ipcRenderer.on) */
} csg_ipc_direction_t;

typedef struct csg_ipc_channel_desc {
	const char           *checklist_id;
	const char           *channel;
	const char           *preload_global;
	csg_ipc_direction_t   direction;
	const char           *payload_shape;
	bool                  electron_has_handler;
	csg_ipc_port_status_t port_status;
} csg_ipc_channel_desc_t;

typedef struct csg_ipc_preload_global {
	const char           *checklist_id;
	const char           *global_name;
	const char           *locator;
	csg_ipc_port_status_t port_status;
} csg_ipc_preload_global_t;

typedef enum csg_ipc_bundle_class {
	CSG_IPC_CLASS_TAILWIND     = 0,
	CSG_IPC_CLASS_XML_ATTR     = 1,
	CSG_IPC_CLASS_URL_SCHEME   = 2,
	CSG_IPC_CLASS_SESSION_PART = 3,
	CSG_IPC_CLASS_UI_ENUM      = 4
} csg_ipc_bundle_class_t;

typedef struct csg_ipc_bundle_token {
	const char            *token;
	csg_ipc_bundle_class_t classification;
	bool                   is_real_ipc_channel;
} csg_ipc_bundle_token_t;

/* Shared UIKit surface contract */
const csg_uikit_surface_t      *csg_uikit_ipc_surface(void);
const csg_uikit_node_t         *csg_uikit_ipc_find_node(uint16_t id);
const char                     *csg_uikit_ipc_find_token(const char *css_var);

/* IPC channel & parity audit tables (static const, zero heap allocation) */
const csg_ipc_channel_desc_t   *csg_uikit_ipc_channels(size_t *out_count);
const csg_ipc_channel_desc_t   *csg_uikit_ipc_find_channel(const char *channel);
const csg_ipc_preload_global_t *csg_uikit_ipc_preload_globals(size_t *out_count);
const csg_ipc_bundle_token_t   *csg_uikit_ipc_bundle_tokens(size_t *out_count);
const char *const              *csg_uikit_ipc_routes(size_t *out_count);

size_t csg_uikit_ipc_count_by_status(csg_ipc_port_status_t status);
size_t csg_uikit_ipc_count_dangling_preload(void);

/*
 * Zero-heap-allocation, zero-idle-timer C11 runtime state & IPC dispatcher
 * for storage, notifications, mic, active agent count, logs, deep-link,
 * and channel routing across all 99 preload/main IPC channels.
 */
#define CSG_IPC_STORAGE_MAX_ITEMS 32u
#define CSG_IPC_STORAGE_KEY_MAX   64u
#define CSG_IPC_STORAGE_VAL_MAX   192u
#define CSG_IPC_NOTIF_MAX_QUEUE   8u
#define CSG_IPC_NOTIF_TITLE_MAX   96u
#define CSG_IPC_NOTIF_BODY_MAX    192u
#define CSG_IPC_LOG_BUF_MAX       512u
#define CSG_IPC_DEEPLINK_MAX      256u

typedef enum csg_ipc_dispatch_rc {
	CSG_IPC_RC_OK               = 0,
	CSG_IPC_RC_ERR_ARG          = -1,
	CSG_IPC_RC_ERR_UNKNOWN_CH   = -2,
	CSG_IPC_RC_ERR_DANGLING     = -3,
	CSG_IPC_RC_ERR_HOST_ONLY    = -4,
	CSG_IPC_RC_ERR_STORAGE_FULL = -5
} csg_ipc_dispatch_rc_t;

typedef struct csg_ipc_storage_item {
	bool in_use;
	char key[CSG_IPC_STORAGE_KEY_MAX];
	char val[CSG_IPC_STORAGE_VAL_MAX];
} csg_ipc_storage_item_t;

typedef struct csg_ipc_notification {
	char title[CSG_IPC_NOTIF_TITLE_MAX];
	char body[CSG_IPC_NOTIF_BODY_MAX];
	bool silent;
} csg_ipc_notification_t;

typedef struct csg_ipc_runtime {
	csg_ipc_storage_item_t storage[CSG_IPC_STORAGE_MAX_ITEMS];
	size_t                 storage_count;
	csg_ipc_notification_t notifications[CSG_IPC_NOTIF_MAX_QUEUE];
	size_t                 notification_count;
	uint32_t               active_agent_count;
	char                   mic_status[24];
	char                   stored_deep_link[CSG_IPC_DEEPLINK_MAX];
	char                   electron_logs[CSG_IPC_LOG_BUF_MAX];
	uint32_t               prefs_notif_opened;
	uint32_t               prefs_mic_opened;
	uint32_t               external_opened;
	uint32_t               dispatched_count;
} csg_ipc_runtime_t;

void csg_ipc_runtime_init(csg_ipc_runtime_t *rt);
csg_ipc_dispatch_rc_t csg_ipc_storage_set(csg_ipc_runtime_t *rt, const char *key, const char *val);
const char *csg_ipc_storage_get(const csg_ipc_runtime_t *rt, const char *key);
csg_ipc_dispatch_rc_t csg_ipc_dispatch(csg_ipc_runtime_t *rt, const char *channel,
                                       const char *arg_key, const char *arg_val,
                                       char *out_buf, size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_IPC_H */
