#ifndef CSG_UIKIT_CTX_APP_H
#define CSG_UIKIT_CTX_APP_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_CTX_APP_ABI_VERSION 1u
#define CSG_CTX_APP_SURFACE_ID  CSG_SURF_ID_CTX_APP /* 12, events 2300..2399 */
#define CSG_CTX_APP_EVENT_MIN   2300u
#define CSG_CTX_APP_EVENT_MAX   2399u
#define CSG_CTX_APP_Z_INDEX     2147482000

/* Event mask bits aligned with csg_vdom.h */
#define CSG_CTX_APP_EV_CLICK   ((uint8_t)(1u << CSG_EV_CLICK))
#define CSG_CTX_APP_EV_KEYDOWN ((uint8_t)(1u << CSG_EV_KEYDOWN))
#define CSG_CTX_APP_EV_HOVER   ((uint8_t)0x20u)
#define CSG_CTX_APP_EV_OPEN    ((uint8_t)0x40u)

typedef enum csg_ctx_app_item_kind {
	CSG_CTX_APP_ITEM_ACTION    = 0,
	CSG_CTX_APP_ITEM_HEADER    = 1,
	CSG_CTX_APP_ITEM_SEPARATOR = 2,
	CSG_CTX_APP_ITEM_CHECKBOX  = 3,
	CSG_CTX_APP_ITEM_SUBMENU   = 4
} csg_ctx_app_item_kind_t;

typedef enum csg_ctx_app_item_flags {
	CSG_CTX_APP_FLAG_NONE        = 0x00u,
	CSG_CTX_APP_FLAG_CHECKED     = 0x01u,
	CSG_CTX_APP_FLAG_DISABLED    = 0x02u,
	CSG_CTX_APP_FLAG_HAS_SUBMENU = 0x04u,
	CSG_CTX_APP_FLAG_HIDDEN_ACCEL = 0x08u,
	CSG_CTX_APP_FLAG_DESTRUCTIVE = 0x10u
} csg_ctx_app_item_flags_t;

typedef enum csg_ctx_app_dispatch_kind {
	CSG_CTX_APP_DISPATCH_NONE    = 0, /* separator or non-interactive header */
	CSG_CTX_APP_DISPATCH_IPC     = 1, /* Electron IPC channel */
	CSG_CTX_APP_DISPATCH_ROUTE   = 2, /* Hub renderer command / route */
	CSG_CTX_APP_DISPATCH_PAGE    = 3, /* WebContents page command */
	CSG_CTX_APP_DISPATCH_SUBMENU = 4  /* Opens child submenu */
} csg_ctx_app_dispatch_kind_t;

typedef struct csg_ctx_app_item {
	const char *id;
	const char *label;
	const char *accelerator;
	const char *icon_id;
	const char *role;
	const char *submenu_id;
	const char *channel;
	const char *payload;
	const char *ref_source;
	uint16_t    node_id;
	uint16_t    event_id;
	uint8_t     kind;
	uint8_t     flags;
	uint8_t     dispatch_kind;
	uint8_t     event_mask;
	float       x;
	float       y;
	float       w;
	float       h;
} csg_ctx_app_item_t;

typedef struct csg_ctx_app_menu {
	const char               *id;
	const char               *title;
	const char               *role;
	const char               *anchor_dom_id;
	const char               *ref_source;
	uint16_t                  root_node_id;
	uint16_t                  trigger_event_id;
	float                     trigger_x;
	float                     trigger_y;
	float                     trigger_w;
	float                     trigger_h;
	float                     panel_x;
	float                     panel_y;
	float                     panel_w;
	float                     panel_h;
	int32_t                   z_index;
	uint16_t                  item_count;
	const csg_ctx_app_item_t *items;
} csg_ctx_app_menu_t;

typedef struct csg_ctx_app_dispatch_result {
	const csg_ctx_app_menu_t *menu;
	const csg_ctx_app_item_t *item;
	uint8_t                   dispatch_kind;
	const char               *channel;
	const char               *payload;
	int                       ok;
} csg_ctx_app_dispatch_result_t;

typedef void (*csg_ctx_app_dispatch_cb)(void *user,
                                        const csg_ctx_app_dispatch_result_t *res);

typedef struct csg_ctx_app_desc {
	uint32_t                   abi_version;
	uint16_t                   surface_id;
	float                      viewport_w;
	float                      viewport_h;
	const csg_uikit_surface_t *surface;
	uint16_t                   menu_count;
	const csg_ctx_app_menu_t  *menus;
} csg_ctx_app_desc_t;

/* Shared VDOM surface descriptor consumed directly by csg_vdom_mount_surface(). */
const csg_uikit_surface_t *csg_uikit_ctx_app_surface(void);

/* Registry descriptor and zero-alloc lookups. */
const csg_ctx_app_desc_t *csg_uikit_ctx_app_descriptor(void);
const csg_ctx_app_menu_t *csg_ctx_app_menu_find(const char *menu_id);
const csg_ctx_app_item_t *csg_ctx_app_item_find(const csg_ctx_app_menu_t *menu,
                                                const char *item_id);
const csg_ctx_app_item_t *csg_ctx_app_item_by_event(uint16_t event_id,
                                                    const csg_ctx_app_menu_t **out_menu);

/* Dispatches an item by event_id with zero heap allocations. Returns 1 on match. */
int csg_ctx_app_dispatch(uint16_t event_id,
                         csg_ctx_app_dispatch_cb cb,
                         void *user,
                         csg_ctx_app_dispatch_result_t *out_res);

/* Matches a normalized accelerator string (e.g. "CmdOrCtrl+Shift+N") to an item. */
const csg_ctx_app_item_t *csg_ctx_app_match_accelerator(const char *accelerator,
                                                        const csg_ctx_app_menu_t **out_menu);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CTX_APP_H */
