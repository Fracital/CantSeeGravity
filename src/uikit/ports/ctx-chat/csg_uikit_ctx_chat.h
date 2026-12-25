#ifndef CSG_UIKIT_CTX_CHAT_H
#define CSG_UIKIT_CTX_CHAT_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Chat surface context menu descriptors ported 1:1 from
 * parity/reverse/bundles/main.js (wI at L6146, QDb at L6181, ILb at L7072,
 * ROb at L7253, a2b at L8274, Rud at L17489, cxd at L17642, Uxd at L17693,
 * H6d at L20135, A7d at L20223, fye at L22566).
 *
 * Pure static const data: zero heap allocations, zero idle timers.
 * Surface ID: CSG_SURF_ID_CTX_CHAT (13), event ID range 2400..2499.
 */

#define CSG_CTX_CHAT_VIEWPORT_W     1829.0f
#define CSG_CTX_CHAT_VIEWPORT_H      983.0f
#define CSG_CTX_CHAT_MENU_MIN_W      160.0f
#define CSG_CTX_CHAT_SUBMENU_MIN_W   210.0f
#define CSG_CTX_CHAT_ITEM_H           28.0f
#define CSG_CTX_CHAT_SEP_H             9.0f
#define CSG_CTX_CHAT_MENU_PAD          4.0f
#define CSG_CTX_CHAT_MENU_RADIUS      10.0f

typedef enum csg_ctx_chat_target {
	CSG_CTX_CHAT_TARGET_USER_MESSAGE              = 0,
	CSG_CTX_CHAT_TARGET_AGENT_MESSAGE             = 1,
	CSG_CTX_CHAT_TARGET_CONVERSATION_ROW          = 2,
	CSG_CTX_CHAT_TARGET_CONVERSATION_ROW_ARCHIVED = 3,
	CSG_CTX_CHAT_TARGET_CONVERSATION_GROUP        = 4,
	CSG_CTX_CHAT_TARGET_AGENT_ROW                 = 5,
	CSG_CTX_CHAT_TARGET_TOOL_CALL_CARD            = 6,
	CSG_CTX_CHAT_TARGET_COMPOSER_ATTACHMENT       = 7,
	CSG_CTX_CHAT_TARGET_COMPOSER_INPUT            = 8,
	CSG_CTX_CHAT_TARGET_CHAT_LINK                 = 9,
	CSG_CTX_CHAT_TARGET_MEDIA_ITEM                = 10,
	CSG_CTX_CHAT_TARGET_TEXT_SELECTION            = 11,
	CSG_CTX_CHAT_TARGET_COUNT                     = 12
} csg_ctx_chat_target_t;

typedef enum csg_ctx_chat_item_kind {
	CSG_CTX_ITEM_NORMAL    = 0,
	CSG_CTX_ITEM_SUBMENU   = 1,
	CSG_CTX_ITEM_SEPARATOR = 2,
	CSG_CTX_ITEM_CHECKBOX  = 3,
	CSG_CTX_ITEM_RADIO     = 4,
	CSG_CTX_ITEM_LABEL     = 5
} csg_ctx_chat_item_kind_t;

/* Canonical event IDs inside CSG_SURF_ID_CTX_CHAT range (2400..2499). */
enum {
	/* User message (main.js:17642-17647, 13704) */
	CSG_CTX_CHAT_EV_USER_COPY                = 2400,
	CSG_CTX_CHAT_EV_USER_QUOTE               = 2401,
	CSG_CTX_CHAT_EV_USER_EDIT                = 2402,
	CSG_CTX_CHAT_EV_USER_RETRY               = 2403,
	CSG_CTX_CHAT_EV_USER_UNDO_TO_HERE        = 2404,
	CSG_CTX_CHAT_EV_USER_DELETE              = 2405,

	/* Agent message (main.js:17674-17695, 1782, 13704) */
	CSG_CTX_CHAT_EV_AGENT_COPY               = 2406,
	CSG_CTX_CHAT_EV_AGENT_COPY_MARKDOWN      = 2407,
	CSG_CTX_CHAT_EV_AGENT_QUOTE              = 2408,
	CSG_CTX_CHAT_EV_AGENT_REGENERATE         = 2409,
	CSG_CTX_CHAT_EV_AGENT_FORK_CURRENT       = 2410,
	CSG_CTX_CHAT_EV_AGENT_FORK_WORKTREE      = 2411,
	CSG_CTX_CHAT_EV_AGENT_FORK_NEW_WORKSPACE = 2412,
	CSG_CTX_CHAT_EV_AGENT_FEEDBACK_GOOD      = 2413,
	CSG_CTX_CHAT_EV_AGENT_FEEDBACK_BAD       = 2414,

	/* Conversation row (main.js:20115-20146, 16746-16747) */
	CSG_CTX_CHAT_EV_CONV_UNSNOOZE            = 2415,
	CSG_CTX_CHAT_EV_CONV_RESOLVE             = 2416,
	CSG_CTX_CHAT_EV_CONV_SNOOZE_1H           = 2417,
	CSG_CTX_CHAT_EV_CONV_SNOOZE_3H           = 2418,
	CSG_CTX_CHAT_EV_CONV_SNOOZE_TOMORROW     = 2419,
	CSG_CTX_CHAT_EV_CONV_SNOOZE_NEXT_WEEK    = 2420,
	CSG_CTX_CHAT_EV_CONV_TOGGLE_READ         = 2421,
	CSG_CTX_CHAT_EV_CONV_RENAME              = 2422,
	CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN          = 2423,
	CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN_WS       = 2424,
	CSG_CTX_CHAT_EV_CONV_GROUP_NEW           = 2425,
	CSG_CTX_CHAT_EV_CONV_GROUP_REMOVE        = 2426,
	CSG_CTX_CHAT_EV_CONV_PROJECT_NEW         = 2427,
	CSG_CTX_CHAT_EV_CONV_PROJECT_REMOVE      = 2428,
	CSG_CTX_CHAT_EV_CONV_OPEN_NEW_TAB        = 2429,
	CSG_CTX_CHAT_EV_CONV_COPY_LINK           = 2430,
	CSG_CTX_CHAT_EV_CONV_COPY_LINK_SUB       = 2431,
	CSG_CTX_CHAT_EV_CONV_COPY_NAME           = 2432,
	CSG_CTX_CHAT_EV_CONV_COPY_ID             = 2433,
	CSG_CTX_CHAT_EV_CONV_COPY_WORKSPACE      = 2434,
	CSG_CTX_CHAT_EV_CONV_FORK_CURRENT        = 2435,
	CSG_CTX_CHAT_EV_CONV_FORK_WORKTREE       = 2436,
	CSG_CTX_CHAT_EV_CONV_FORK_NEW_WORKSPACE  = 2437,
	CSG_CTX_CHAT_EV_CONV_SPLIT_RIGHT         = 2438,
	CSG_CTX_CHAT_EV_CONV_SPLIT_DOWN          = 2439,
	CSG_CTX_CHAT_EV_CONV_REPLACE_NEW         = 2440,
	CSG_CTX_CHAT_EV_CONV_REMOVE_SPLIT        = 2441,
	CSG_CTX_CHAT_EV_CONV_SHARE               = 2442,
	CSG_CTX_CHAT_EV_CONV_VIEW_DEBUG          = 2443,
	CSG_CTX_CHAT_EV_CONV_STOP                = 2444,
	CSG_CTX_CHAT_EV_CONV_ARCHIVE             = 2445,
	CSG_CTX_CHAT_EV_CONV_DELETE              = 2446,
	CSG_CTX_CHAT_EV_CONV_TOGGLE_TELEMETRY    = 2447,

	/* Archived conversation row (main.js:20139) */
	CSG_CTX_CHAT_EV_CONV_RESTORE             = 2448,
	CSG_CTX_CHAT_EV_CONV_DELETE_PERMANENT    = 2449,

	/* Conversation group header (main.js:22560-22571) */
	CSG_CTX_CHAT_EV_GROUP_SORT_UPDATED       = 2450,
	CSG_CTX_CHAT_EV_GROUP_SORT_PROMPT        = 2451,
	CSG_CTX_CHAT_EV_GROUP_SORT_CUSTOM        = 2452,
	CSG_CTX_CHAT_EV_GROUP_RENAME             = 2453,
	CSG_CTX_CHAT_EV_GROUP_MOVE_UP            = 2454,
	CSG_CTX_CHAT_EV_GROUP_MOVE_DOWN          = 2455,
	CSG_CTX_CHAT_EV_GROUP_DELETE             = 2456,

	/* Agent / subagent row (main.js:20221-20225) */
	CSG_CTX_CHAT_EV_AGENT_ROW_OPEN           = 2457,
	CSG_CTX_CHAT_EV_AGENT_ROW_TOGGLE_CHILD   = 2458,
	CSG_CTX_CHAT_EV_AGENT_ROW_COPY_ID        = 2459,
	CSG_CTX_CHAT_EV_AGENT_ROW_APPROVE        = 2460,
	CSG_CTX_CHAT_EV_AGENT_ROW_DENY           = 2461,
	CSG_CTX_CHAT_EV_AGENT_ROW_STOP           = 2462,
	CSG_CTX_CHAT_EV_AGENT_ROW_HIDE           = 2463,
	CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_UP        = 2464,
	CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_DOWN      = 2465,
	CSG_CTX_CHAT_EV_AGENT_ROW_DELETE         = 2466,

	/* Tool call card (main.js:14499, 18350, 18545) */
	CSG_CTX_CHAT_EV_TOOL_TOGGLE_OUTPUT       = 2467,
	CSG_CTX_CHAT_EV_TOOL_COPY_COMMAND        = 2468,
	CSG_CTX_CHAT_EV_TOOL_COPY_NAME           = 2469,
	CSG_CTX_CHAT_EV_TOOL_COPY_RESULT         = 2470,
	CSG_CTX_CHAT_EV_TOOL_RETRY               = 2471,
	CSG_CTX_CHAT_EV_TOOL_VIEW_LOGS           = 2472,
	CSG_CTX_CHAT_EV_TOOL_APPROVE             = 2473,
	CSG_CTX_CHAT_EV_TOOL_DENY                = 2474,

	/* Composer attachment (main.js:6180-6201, 8313, 8514-8516) */
	CSG_CTX_CHAT_EV_ATTACH_OPEN              = 2475,
	CSG_CTX_CHAT_EV_ATTACH_COPY_PATH         = 2476,
	CSG_CTX_CHAT_EV_ATTACH_COPY_NAME         = 2477,
	CSG_CTX_CHAT_EV_ATTACH_QUOTE             = 2478,
	CSG_CTX_CHAT_EV_ATTACH_REMOVE            = 2479,

	/* Composer input (main.js:8217, 8274-8275) */
	CSG_CTX_CHAT_EV_COMP_CUT                 = 2480,
	CSG_CTX_CHAT_EV_COMP_COPY                = 2481,
	CSG_CTX_CHAT_EV_COMP_PASTE               = 2482,
	CSG_CTX_CHAT_EV_COMP_SELECT_ALL          = 2483,

	/* Chat link & artifact card (main.js:7072-7080, 17489-17556) */
	CSG_CTX_CHAT_EV_LINK_COPY_SELECTION      = 2484,
	CSG_CTX_CHAT_EV_LINK_OPEN_PREVIEW        = 2485,
	CSG_CTX_CHAT_EV_LINK_OPEN_EXTERNAL       = 2486,
	CSG_CTX_CHAT_EV_LINK_OPEN_NEW_WINDOW     = 2487,
	CSG_CTX_CHAT_EV_LINK_OPEN_SETTINGS       = 2488,
	CSG_CTX_CHAT_EV_LINK_COPY                = 2489,

	/* Media item (main.js:6180-6201) */
	CSG_CTX_CHAT_EV_MEDIA_OPEN_TAB           = 2490,
	CSG_CTX_CHAT_EV_MEDIA_OPEN_NEW_TAB       = 2491,
	CSG_CTX_CHAT_EV_MEDIA_COPY_IMAGE         = 2492,
	CSG_CTX_CHAT_EV_MEDIA_SAVE               = 2493,

	/* Text selection fallback (main.js:7253-7254, 1776, 13704) */
	CSG_CTX_CHAT_EV_SEL_COPY                 = 2494,
	CSG_CTX_CHAT_EV_SEL_QUOTE                = 2495,
	CSG_CTX_CHAT_EV_SEL_ADD_TO_CHAT          = 2496,

	CSG_CTX_CHAT_EV_FIRST                    = 2400,
	CSG_CTX_CHAT_EV_LAST                     = 2496
};

typedef struct csg_ctx_chat_item csg_ctx_chat_item_t;

struct csg_ctx_chat_item {
	const char                *id;
	const char                *label;
	const char                *icon;
	const char                *shortcut;
	const char                *test_id;
	const char                *action;
	const char                *ref_anchor;
	csg_ctx_chat_item_kind_t   kind;
	uint16_t                   event_id;
	bool                       destructive;
	const csg_ctx_chat_item_t *submenu_items;
	size_t                     submenu_count;
};

typedef struct csg_ctx_chat_menu {
	csg_ctx_chat_target_t      target;
	const char                *name;
	const char                *selector;
	const char                *ref_anchor;
	const csg_ctx_chat_item_t *items;
	size_t                     item_count;
} csg_ctx_chat_menu_t;

typedef struct csg_ctx_chat_dispatch_result {
	bool                  handled;
	uint16_t              event_id;
	csg_ctx_chat_target_t target;
	const char           *item_id;
	const char           *action;
	const char           *ref_anchor;
} csg_ctx_chat_dispatch_result_t;

/* Primary UIKit surface descriptor for CSG_SURF_ID_CTX_CHAT. */
const csg_uikit_surface_t *csg_uikit_ctx_chat_surface(void);

/* Lookup menu descriptor by target enum or string name. */
const csg_ctx_chat_menu_t *csg_ctx_chat_menu_for_target(csg_ctx_chat_target_t target);
const csg_ctx_chat_menu_t *csg_ctx_chat_menu_by_name(const char *name);
size_t                     csg_ctx_chat_menu_count(void);

/* Pure zero-alloc action dispatcher for any event ID in 2400..2496. */
bool csg_ctx_chat_dispatch(uint16_t event_id, csg_ctx_chat_dispatch_result_t *out);

/* Count all actionable (non-separator, non-label, non-submenu-header) items. */
size_t csg_ctx_chat_actionable_item_count(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CTX_CHAT_H */
