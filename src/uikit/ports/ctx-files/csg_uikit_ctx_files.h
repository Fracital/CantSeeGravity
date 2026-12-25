#ifndef CSG_UIKIT_CTX_FILES_H
#define CSG_UIKIT_CTX_FILES_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_CTX_FILES_ABI_VERSION  1u
#define CSG_CTX_FILES_Z_INDEX      2147482000
#define CSG_CTX_FILES_EVENT_BASE   2600u
#define CSG_CTX_FILES_EVENT_LAST   2699u
#define CSG_CTX_FILES_EVENT_COUNT  100u
#define CSG_CTX_FILES_MAX_STR      64u
#define CSG_CTX_FILES_MAX_TABS     16u
#define CSG_CTX_FILES_MAX_ITEMS    24u

typedef enum csg_ctx_menu_kind {
	CSG_CTX_KIND_ACTION    = 0,
	CSG_CTX_KIND_HEADER    = 1,
	CSG_CTX_KIND_SEPARATOR = 2,
	CSG_CTX_KIND_SEARCH    = 3,
	CSG_CTX_KIND_RADIO     = 4,
	CSG_CTX_KIND_CHECKBOX  = 5,
	CSG_CTX_KIND_SUBMENU   = 6
} csg_ctx_menu_kind_t;

typedef enum csg_ctx_menu_flags {
	CSG_CTX_FLAG_NONE        = 0x00u,
	CSG_CTX_FLAG_CHECKED     = 0x01u,
	CSG_CTX_FLAG_DISABLED    = 0x02u,
	CSG_CTX_FLAG_HAS_SUBMENU = 0x04u,
	CSG_CTX_FLAG_DESTRUCTIVE = 0x08u,
	CSG_CTX_FLAG_ARCHIVED    = 0x10u,
	CSG_CTX_FLAG_INBOX       = 0x20u,
	CSG_CTX_FLAG_SPLIT_ONLY  = 0x40u
} csg_ctx_menu_flags_t;

typedef struct csg_ctx_menu_item {
	const char *id;
	const char *label;
	const char *shortcut;
	const char *icon_id;
	const char *test_id;
	const char *submenu_id;
	const char *action_name;
	const char *ref_anchor;
	uint16_t    event_id;
	uint8_t     kind;
	uint8_t     flags;
} csg_ctx_menu_item_t;

typedef struct csg_ctx_menu_def {
	const char                *id;
	const char                *title;
	const char                *target_selector;
	const char                *ref_file;
	uint32_t                   ref_line;
	float                      panel_x;
	float                      panel_y;
	float                      panel_w;
	float                      panel_h;
	uint16_t                   item_count;
	const csg_ctx_menu_item_t *items;
} csg_ctx_menu_def_t;

typedef struct csg_ctx_files_state {
	int16_t  open_menu_index;
	int16_t  focused_item_index;
	int16_t  open_submenu_index;
	float    anchor_x;
	float    anchor_y;

	/* Target state mutated by real actions (zero heap allocation) */
	char     active_target_id[CSG_CTX_FILES_MAX_STR];
	char     active_workspace[CSG_CTX_FILES_MAX_STR];
	char     search_query[CSG_CTX_FILES_MAX_STR];
	char     rename_buffer[CSG_CTX_FILES_MAX_STR];
	char     clipboard_text[CSG_CTX_FILES_MAX_STR];
	char     active_group[CSG_CTX_FILES_MAX_STR];
	char     active_wsl_distro[CSG_CTX_FILES_MAX_STR];
	char     last_route[CSG_CTX_FILES_MAX_STR];

	uint8_t  project_pinned;
	uint8_t  project_archived;
	uint8_t  project_deleted;
	int16_t  project_order;

	uint8_t  conv_pinned;
	uint8_t  conv_workspace_pinned;
	uint8_t  conv_unread;
	uint8_t  conv_archived;
	uint8_t  conv_deleted;
	uint8_t  conv_stopped;
	uint8_t  conv_resolved;
	uint8_t  conv_snooze_hours;
	uint8_t  conv_split_count;
	uint8_t  conv_fork_mode;
	uint8_t  conv_shared;

	uint8_t  tab_count;
	uint8_t  tab_active_index;
	uint8_t  tab_pinned;
	uint8_t  tab_muted;
	uint8_t  tab_keep_open;
	uint8_t  tab_monitor;
	uint8_t  tab_move_first_on_type;
	uint8_t  tab_grouped;

	uint8_t  pins_sort_mode;     /* 0=last_updated, 1=last_prompt, 2=manual */
	uint8_t  group_sort_mode;    /* 0=last_updated, 1=last_prompt, 2=manual */
	int16_t  group_order;
	uint8_t  group_deleted;

	uint8_t  sidebar_group_by;   /* 0=project, 1=repo, 2=env, 3=status, 4=none */
	uint8_t  sidebar_sort_by;    /* 0=last_updated, 1=last_prompt, 2=manual */
	uint8_t  sidebar_filter_mask;
	uint8_t  sidebar_archived_only;
	uint8_t  sidebar_advanced_open;

	uint8_t  plugin_hidden;
	int16_t  plugin_order;
	uint8_t  agent_hidden;
	int16_t  agent_order;

	uint16_t new_window_count;
	uint16_t new_tab_count;
	uint16_t last_event_id;
	const char *last_action;
	uint32_t dispatch_count;
} csg_ctx_files_state_t;

/* Shared VDOM surface descriptor consumed by csg_vdom_mount_surface(). */
const csg_uikit_surface_t *csg_uikit_ctx_files_surface(void);

/* Menu catalog accessors (static const, zero heap allocation). */
size_t                    csg_uikit_ctx_files_menu_count(void);
const csg_ctx_menu_def_t *csg_uikit_ctx_files_menu_at(size_t idx);
const csg_ctx_menu_def_t *csg_uikit_ctx_files_menu_find(const char *id);
const csg_ctx_menu_item_t *csg_uikit_ctx_files_item_find(uint16_t event_id);

/* Runtime state machine and action dispatcher (zero heap allocation, zero timers). */
void csg_ctx_files_init(csg_ctx_files_state_t *st);
int  csg_ctx_files_open(csg_ctx_files_state_t *st, const char *menu_id,
                        const char *target_id, float x, float y);
void csg_ctx_files_close(csg_ctx_files_state_t *st);
int  csg_ctx_files_dispatch(csg_ctx_files_state_t *st, uint16_t event_id,
                            const char *payload);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CTX_FILES_H */
