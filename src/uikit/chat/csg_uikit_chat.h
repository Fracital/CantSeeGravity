#ifndef CSG_UIKIT_CHAT_H
#define CSG_UIKIT_CHAT_H

#include "web/csg_uikit.h"

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Chat surface descriptors (Conversation, TurnDiff, ConversationFiles, Empty).
 * Pure static const data: zero heap allocations, zero idle timers.
 * Consumed directly by src/web/csg_vdom.c via csg_vdom_mount_surface().
 *
 * Grounded layout constants:
 *   - Viewport: 1829x983 (parity/dom/geometry.json)
 *   - Main content pane: x=257, y=40, w=1564, h=935 (geometry.json[779])
 *   - Scroll container:  x=257, y=40, w=1564, h=793 (geometry.json[786])
 *   - Conversation max width: 48rem = 768px (custom_properties.json --max-conversation-width)
 *   - Artifact max width:     56rem = 896px (custom_properties.json --max-artifact-width)
 *   - Auto-scroll sticky threshold: 25px (parity/reverse/bundles/main.js @5062502)
 *   - Scroll-to-bottom button threshold: 100px (parity/reverse/bundles/main.js @5062502)
 */

#define CSG_CHAT_VIEWPORT_W                 1829.0f
#define CSG_CHAT_VIEWPORT_H                  983.0f
#define CSG_CHAT_PANE_X                      257.0f
#define CSG_CHAT_PANE_Y                       40.0f
#define CSG_CHAT_PANE_W                     1564.0f
#define CSG_CHAT_PANE_H                      935.0f
#define CSG_CHAT_SCROLLER_H                  793.0f
#define CSG_CHAT_MAX_WIDTH_PX                768.0f
#define CSG_CHAT_ARTIFACT_MAX_WIDTH_PX       896.0f
#define CSG_CHAT_AUTO_SCROLL_THRESHOLD_PX     25.0f
#define CSG_CHAT_SCROLL_BTN_THRESHOLD_PX     100.0f

/* Event IDs bound on chat surface nodes (1<<CSG_EV_CLICK = 0x02) */
enum {
	CSG_CHAT_EV_VIEW_CONVERSATION  = 400,
	CSG_CHAT_EV_VIEW_TURN_DIFF     = 401,
	CSG_CHAT_EV_VIEW_FILES         = 402,
	CSG_CHAT_EV_COPY_MESSAGE       = 410,
	CSG_CHAT_EV_COPY_CODE          = 411,
	CSG_CHAT_EV_FORK_TURN          = 412,
	CSG_CHAT_EV_FEEDBACK_UP        = 413,
	CSG_CHAT_EV_FEEDBACK_DOWN      = 414,
	CSG_CHAT_EV_UNDO_TURN          = 415,
	CSG_CHAT_EV_TOGGLE_THINKING    = 416,
	CSG_CHAT_EV_OPEN_ARTIFACT      = 420,
	CSG_CHAT_EV_OPEN_FILE          = 421,
	CSG_CHAT_EV_TOGGLE_DIFF_FILE   = 422,
	CSG_CHAT_EV_SCROLL_BOTTOM      = 430,
	CSG_CHAT_EV_DISMISS_BANNER     = 431,
	CSG_CHAT_EV_SELECT_IMPORTED    = 440
};

/* Primary default chat surface (Conversation). */
const csg_uikit_surface_t *csg_uikit_chat_surface(void);

/* Individual SavedDestination surfaces owned by ui-chat. */
const csg_uikit_surface_t *csg_uikit_chat_conversation_surface(void);
const csg_uikit_surface_t *csg_uikit_chat_turn_diff_surface(void);
const csg_uikit_surface_t *csg_uikit_chat_files_surface(void);
const csg_uikit_surface_t *csg_uikit_chat_empty_surface(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CHAT_H */
