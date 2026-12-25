#ifndef CSG_UIKIT_CONTEXT_MENUS_H
#define CSG_UIKIT_CONTEXT_MENUS_H

#include "uikit/menus/csg_uikit_menus.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Exhaustive static-const reference context menu registry ported from:
 *   - parity/reverse/asar/dist/menu.js
 *   - parity/reverse/asar/dist/tray.js
 *   - parity/reverse/asar/dist/main.js
 *   - parity/reverse/bundles/main.js
 * Zero heap allocations, zero idle timers, pure static const tables.
 */

typedef enum csg_ctx_target {
	CSG_CTX_TARGET_APP_LOGO          = 0,
	CSG_CTX_TARGET_TRAY              = 1,
	CSG_CTX_TARGET_CHAT_MESSAGE      = 2,
	CSG_CTX_TARGET_LINK              = 3,
	CSG_CTX_TARGET_MARKDOWN_TABLE    = 4,
	CSG_CTX_TARGET_MEDIA             = 5,
	CSG_CTX_TARGET_PROJECT_ROW       = 6,
	CSG_CTX_TARGET_CONV_COPY_SUB     = 7,
	CSG_CTX_TARGET_CONV_FORK_SUB     = 8,
	CSG_CTX_TARGET_CONV_SPLIT_SUB    = 9,
	CSG_CTX_TARGET_FILE_VIEWER       = 10,
	CSG_CTX_TARGET_DIFF_VIEW         = 11,
	CSG_CTX_TARGET_TERMINAL          = 12,
	CSG_CTX_TARGET_TOOL_CALL_CARD    = 13,
	CSG_CTX_TARGET_AGENT_ROW         = 14,
	CSG_CTX_TARGET_JJ_WORKTREE       = 15,
	CSG_CTX_TARGET_COUNT             = 16
} csg_ctx_target_t;

typedef struct csg_ctx_menu_item {
	const char *id;
	const char *label;
	const char *shortcut;
	const char *icon_id;
	const char *role;
	const char *submenu_id;
	const char *action;       /* Real route, IPC channel, or IDE command; never NULL for actionable items */
	uint16_t    event_id;
	uint8_t     kind;         /* csg_menu_item_kind_t */
	uint8_t     flags;        /* csg_menu_item_flags_t */
} csg_ctx_menu_item_t;

typedef struct csg_ctx_menu_def {
	const char                *id;
	const char                *title;
	const char                *target_attr;  /* data-ctx-target value */
	const char                *source_ref;   /* Exact reference file + offset/line */
	uint8_t                    target_kind;  /* csg_ctx_target_t */
	int32_t                    z_index;
	uint16_t                   item_count;
	const csg_ctx_menu_item_t *items;
} csg_ctx_menu_def_t;

uint16_t                    csg_uikit_context_menus_count(void);
const csg_ctx_menu_def_t   *csg_uikit_context_menu_get(uint16_t index);
const csg_ctx_menu_def_t   *csg_uikit_context_menu_find(const char *id);
const csg_ctx_menu_def_t   *csg_uikit_context_menu_for_target(csg_ctx_target_t target);
const csg_ctx_menu_item_t  *csg_uikit_context_menu_item_find(const csg_ctx_menu_def_t *menu,
                                                             const char *item_id);

/* Resolves the real action string for (menu_id, item_id); returns NULL if disabled/non-actionable */
const char *csg_uikit_context_menus_resolve_action(const char *menu_id, const char *item_id);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CONTEXT_MENUS_H */
