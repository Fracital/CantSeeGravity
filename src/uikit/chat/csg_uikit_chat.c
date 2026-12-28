#include "csg_uikit_chat.h"

/* Bitmask helper matching csg_vdom_on(): (1u << CSG_EV_CLICK) == 0x02 */
#define CHAT_EV_CLICK_MASK ((uint8_t)(1u << 1))

/*
 * Captured CSS custom properties verbatim from parity/css/custom_properties.json.
 * Zero heap allocation, zero runtime mutation.
 */
static const csg_uikit_token_t k_chat_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--primary",                 "#2F71E3" },
	{ "--primary-foreground",      "#FFFFFF" },
	{ "--error",                   "#de5555" },
	{ "--warning",                 "#f3c949" },
	{ "--link",                    "#6a9fcb" },
	{ "--success",                 "#7aae66" },
	{ "--code-foreground",         "#d7ba7d" },
	{ "--secondary",               "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",    "#BCBDC6" },
	{ "--muted",                   "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",        "#87888F" },
	{ "--placeholder",             "#636470" },
	{ "--border",                  "rgb(255 255 255 / 0.06)" },
	{ "--card",                    "#131317" },
	{ "--card-border",             "rgb(255 255 255 / 0.08)" },
	{ "--glass",                   "#131317" },
	{ "--glass-border",            "rgb(255 255 255 / 0.085)" },
	{ "--ease-expo-out",           "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",          "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--font-sans",               "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--max-conversation-width",  "48rem" },
	{ "--max-artifact-width",      "56rem" },
	{ "--md-table-end-reserve",    "0px" }
};

static const csg_uikit_event_binding_t k_conversation_events[] = {
	{ CSG_CHAT_EV_VIEW_CONVERSATION, "click", "chat.view.conversation" },
	{ CSG_CHAT_EV_VIEW_TURN_DIFF,    "click", "chat.view.turn_diff" },
	{ CSG_CHAT_EV_VIEW_FILES,        "click", "chat.view.files" },
	{ CSG_CHAT_EV_COPY_MESSAGE,      "click", "chat.message.copy" },
	{ CSG_CHAT_EV_COPY_CODE,         "click", "chat.code.copy" },
	{ CSG_CHAT_EV_FORK_TURN,         "click", "chat.turn.fork" },
	{ CSG_CHAT_EV_FEEDBACK_UP,       "click", "chat.feedback.up" },
	{ CSG_CHAT_EV_FEEDBACK_DOWN,     "click", "chat.feedback.down" },
	{ CSG_CHAT_EV_UNDO_TURN,         "click", "chat.turn.undo" },
	{ CSG_CHAT_EV_OPEN_ARTIFACT,     "click", "chat.artifact.open" },
	{ CSG_CHAT_EV_SCROLL_BOTTOM,     "click", "chat.scroll.bottom" },
	{ CSG_CHAT_EV_DISMISS_BANNER,    "click", "chat.banner.dismiss" },
	{ CSG_CHAT_EV_SELECT_IMPORTED,   "click", "chat.imported.select" }
};

static const csg_uikit_event_binding_t k_turn_diff_events[] = {
	{ CSG_CHAT_EV_TOGGLE_DIFF_FILE,  "click", "chat.diff.toggle_file" }
};

static const csg_uikit_event_binding_t k_files_events[] = {
	{ CSG_CHAT_EV_OPEN_FILE,         "click", "chat.file.open" }
};

/*
 * 1. Conversation surface (SavedDestination$Conversation).
 *
 * Captured rects (parity/dom/geometry.json):
 *   - id 100 (pane root):   257, 40, 1564, 935 (geometry.json[779])
 *   - id 101 (scroller):    257, 40, 1564, 793 (geometry.json[786])
 *   - id 102 (thread col):  655, 64,  768, 745 (x=655, w=768 from geometry.json[796] + --max-conversation-width: 48rem)
 *
 * Inner message list / code block / artifact / shimmer / banner rects are
 * DESIGN rects anchored to the 768px conversation column and visually aligned
 * with parity/screenshots/00_live_antigravity_main.png (since live_dom.json
 * captured the Hub Home state rather than an open conversation).
 *
 * All class strings stay < CSG_VDOM_VAL_MAX (96) and text < CSG_VDOM_TEXT_MAX (160)
 * so csg_vdom_mount_surface() mounts every node cleanly with zero truncation.
 */
static const csg_uikit_node_t k_conversation_nodes[] = {
	/* Captured main content pane + viewbar + scroll region */
	{ 100,   0, "section", "csg-chat-pane",
	  "flex-1 min-h-0 flex flex-col relative rounded-xl",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 101, 100, "div", "csg-chat-scroller",
	  "csg-chat-scroller w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center px-4",
	  NULL, 257.0f, 80.0f, 1564.0f, 895.0f, 0, 0 },

	/* Left-edge turn timeline rail (DESIGN, visual truth: 00_live_antigravity_main.png) */
	{ 103, 101, "nav", "csg-chat-timeline",
	  "csg-chat-timeline select-none",
	  NULL, 18.0f, 425.5f, 6.0f, 132.0f, 0, 0 },

	/* Centered 48rem (768px) conversation thread */
	{ 102, 101, "div", "csg-chat-thread",
	  "csg-chat-thread w-full flex flex-col gap-6 pt-6 pb-8",
	  NULL, 647.5f, 104.0f, 768.0f, 3251.78f, 0, 0 },
	{ 108, 102, "button", "load-older-messages-button",
	  "csg-load-older-btn text-xs text-muted-foreground hover:text-foreground",
	  "Load older messages", 647.5f, 104.0f, 140.0f, 24.0f, 0, 0 },

	/* Surface view bar: Conversation / TurnDiff / ConversationFiles (DESIGN) */
	{ 104, 100, "div", "csg-chat-viewbar",
	  "csg-chat-viewbar flex items-center justify-between gap-2 pb-2 border-b border-border",
	  NULL, 257.0f, 40.0f, 1564.0f, 40.0f, 0, 0 },
	{ 105, 104, "button", "csg-chat-tab-conv",
	  "csg-chat-tab is-active text-sm font-medium px-2.5 py-1 rounded-lg",
	  "Conversation", 1317.47f, 45.22f, 107.95f, 28.56f,
	  CSG_CHAT_EV_VIEW_CONVERSATION, CHAT_EV_CLICK_MASK },
	{ 106, 104, "button", "csg-chat-tab-diff",
	  "csg-chat-tab text-sm font-medium px-2.5 py-1 rounded-lg",
	  "TurnDiff", 1433.42f, 45.22f, 72.14f, 28.56f,
	  CSG_CHAT_EV_VIEW_TURN_DIFF, CHAT_EV_CLICK_MASK },
	{ 107, 104, "button", "csg-chat-tab-files",
	  "csg-chat-tab text-sm font-medium px-2.5 py-1 rounded-lg",
	  "ConversationFiles", 1513.56f, 45.22f, 136.48f, 28.56f,
	  CSG_CHAT_EV_VIEW_FILES, CHAT_EV_CLICK_MASK },

	/* Assistant turn (DESIGN inner rects; classes grounded in live.css + main.js) */
	{ 110, 102, "article", "csg-msg-assistant-0",
	  "csg-msg csg-msg-assistant flex flex-col gap-3 w-full",
	  NULL, 647.5f, 663.55f, 768.0f, 434.39f, 0, 0 },
	{ 112, 110, "div", "csg-msg-body-0",
	  "prose markdown csg-msg-body text-foreground",
	  NULL, 647.5f, 663.55f, 768.0f, 401.97f, 0, 0 },
	{ 113, 112, "code", "csg-inline-code-0",
	  "csg-inline-code",
	  "src/web/csg_uikit.h", 647.5f, 722.33f, 68.47f, 18.0f, 0, 0 },

	/* Code block with language chip + copy control (DESIGN) */
	{ 114, 110, "div", "csg-codeblock-0",
	  "csg-codeblock rounded-xl border border-card-border bg-card overflow-hidden",
	  NULL, 647.5f, 529.97f, 768.0f, 61.42f, 0, 0 },
	{ 115, 114, "div", "csg-codeblock-hdr-0",
	  "csg-codeblock-header flex items-center justify-between px-3 py-1.5 border-b border-border",
	  NULL, 648.5f, 530.97f, 766.0f, 35.42f, 0, 0 },
	{ 116, 115, "span", "csg-code-lang-0",
	  "csg-code-lang text-xs font-mono text-muted-foreground",
	  "c", 660.5f, 538.33f, 22.63f, 19.7f, 0, 0 },
	{ 117, 115, "button", "csg-code-copy-0",
	  "csg-code-copy text-xs text-muted-foreground hover:text-foreground",
	  "Copy", 1355.33f, 536.97f, 47.17f, 22.42f,
	  CSG_CHAT_EV_COPY_CODE, CHAT_EV_CLICK_MASK },
	{ 118, 114, "pre", "csg-code-pre-0",
	  "csg-code-pre overflow-x-auto p-3 text-xs font-mono",
	  "const csg_uikit_surface_t *csg_uikit_chat_surface(void);",
	  648.5f, 566.39f, 766.0f, 24.0f, 0, 0 },

	/* Artifact / file card (max-w-[var(--max-artifact-width,56rem)] from main.js @8538727) */
	{ 119, 110, "button", "csg-artifact-card-0",
	  "csg-artifact-card flex items-center justify-between px-3 py-2 rounded-xl border bg-card",
	  NULL, 647.5f, 641.23f, 768.0f, 38.0f,
	  CSG_CHAT_EV_OPEN_ARTIFACT, CHAT_EV_CLICK_MASK },
	{ 120, 119, "span", "csg-artifact-title-0",
	  "csg-artifact-title text-sm font-medium text-foreground truncate",
	  "src/import/csg_import.c", 662.5f, 652.23f, 114.23f, 16.0f, 0, 0 },
	{ 121, 119, "span", "csg-artifact-meta-0",
	  "csg-artifact-meta text-xs text-muted-foreground",
	  "Imported transcript source", 1362.81f, 652.23f, 37.69f, 16.0f, 0, 0 },

	/* Assistant action bar (Copy, Fork, Thumbs Up, Thumbs Down, Timestamp - 00_live_antigravity_main.png) */
	{ 122, 110, "div", "csg-msg-actions-0",
	  "csg-msg-actions flex items-center gap-2 text-xs text-muted-foreground",
	  NULL, 647.5f, 1075.52f, 768.0f, 22.42f, 0, 0 },
	{ 123, 122, "button", "csg-act-copy-0",
	  "csg-action-btn", "Copy", 647.5f, 1075.52f, 43.17f, 22.42f,
	  CSG_CHAT_EV_COPY_MESSAGE, CHAT_EV_CLICK_MASK },
	{ 124, 122, "button", "csg-act-fork-0",
	  "csg-action-btn", "Fork Conversation", 698.67f, 1075.52f, 118.33f, 22.42f,
	  CSG_CHAT_EV_FORK_TURN, CHAT_EV_CLICK_MASK },
	{ 125, 122, "button", "csg-act-up-0",
	  "csg-action-btn", "Good Response", 825.0f, 1075.52f, 103.17f, 22.42f,
	  CSG_CHAT_EV_FEEDBACK_UP, CHAT_EV_CLICK_MASK },
	{ 126, 122, "button", "csg-act-down-0",
	  "csg-action-btn", "Bad Response", 936.17f, 1075.52f, 95.13f, 22.42f,
	  CSG_CHAT_EV_FEEDBACK_DOWN, CHAT_EV_CLICK_MASK },
	{ 127, 122, "span", "csg-act-time-0",
	  "csg-msg-time text-xs text-muted-foreground",
	  "just now", 1039.3f, 1078.16f, 193.91f, 17.14f, 0, 0 },

	/* User message bubble (right-aligned rounded-2xl card - 00_live_antigravity_main.png) */
	{ 130, 102, "article", "csg-msg-user-1",
	  "csg-msg csg-msg-user flex flex-col items-end gap-1.5 w-full",
	  NULL, 647.5f, 104.0f, 768.0f, 535.55f, 0, 0 },
	{ 131, 130, "div", "csg-user-bubble-1",
	  "csg-user-bubble rounded-2xl border border-card-border bg-card px-4 py-3 text-foreground",
	  NULL, 816.47f, 104.0f, 599.03f, 503.13f, 0, 0 },
	{ 132, 130, "div", "csg-user-actions-1",
	  "csg-msg-actions flex items-center justify-end gap-2 text-xs text-muted-foreground",
	  NULL, 1270.89f, 617.13f, 144.61f, 22.42f, 0, 0 },
	{ 133, 132, "span", "csg-user-time-1",
	  "csg-msg-time text-xs text-muted-foreground",
	  "1m ago", 1270.89f, 619.77f, 41.39f, 17.14f, 0, 0 },
	{ 134, 132, "button", "csg-user-copy-1",
	  "csg-action-btn", "Copy", 1320.28f, 617.13f, 43.17f, 22.42f,
	  CSG_CHAT_EV_COPY_MESSAGE, CHAT_EV_CLICK_MASK },
	{ 135, 132, "button", "csg-user-undo-1",
	  "csg-action-btn", "Undo", 1371.45f, 617.13f, 44.05f, 22.42f,
	  CSG_CHAT_EV_UNDO_TURN, CHAT_EV_CLICK_MASK },

	/* Streaming shimmer state (verbatim DOM from parity/reverse/bundles/main.js @4099477) */
	{ 136, 102, "span", "csg-streaming-shimmer",
	  "animate-shimmer-text text-sm text-muted-foreground",
	  NULL, 647.5f, 3339.78f, 768.0f, 16.0f, 0, 0 },
	{ 137, 136, "span", "csg-shimmer-mask",
	  "shimmer-text-mask", NULL, -888.5f, 3339.78f, 3072.0f, 16.0f, 0, 0 },
	{ 138, 137, "span", "csg-shimmer-track",
	  "shimmer-text-track", NULL, 647.5f, 3339.78f, 3072.0f, 16.0f, 0, 0 },
	{ 139, 138, "span", "csg-shimmer-content",
	  "shimmer-text-content", "Working", 647.5f, 3339.78f, 48.95f, 16.0f, 0, 0 },

	/* Connection status banner (visual truth: 00_live_antigravity_main.png) */
	{ 140, 102, "div", "csg-status-banner",
	  "csg-status-banner flex items-center justify-between px-3 py-2 rounded-xl border",
	  "Lost connection to the language server. Agent features may not work.",
	  647.5f, 1905.19f, 768.0f, 42.42f, 0, 0 },
	{ 141, 140, "button", "csg-status-dismiss",
	  "csg-action-btn text-xs", "Dismiss", 1342.06f, 1915.19f, 58.44f, 22.42f,
	  CSG_CHAT_EV_DISMISS_BANNER, CHAT_EV_CLICK_MASK },

	/* Floating scroll-to-bottom anchor button (threshold=100px from main.js @5062502) */
	{ 142, 100, "button", "csg-scroll-bottom-btn",
	  "csg-scroll-bottom-btn rounded-full border border-card-border bg-card shadow-md",
	  "Scroll to Bottom", 849.19f, 927.16f, 130.63f, 31.84f,
	  CSG_CHAT_EV_SCROLL_BOTTOM, CHAT_EV_CLICK_MASK },
	/* Inline file link title chip (chat_renderer.js:4804) */
	{ 143, 112, "span", "file-title-name",
	  "truncate", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Composer send/stop button selector anchor (chat_renderer.js:4928) */
	{ 144, 100, "button", "send-button",
	  "agy-send-button", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

/*
 * 2. TurnDiff surface (SavedDestination$TurnDiff).
 * Root pane rect grounded in geometry.json[779]; inner diff tree is DESIGN
 * using captured CSS tokens (--success, --error, --card, --card-border) and
 * .agy-sysprompt-diff-mark semantics from live.css.
 */
static const csg_uikit_node_t k_turn_diff_nodes[] = {
	{ 200,   0, "section", "csg-turndiff-pane",
	  "flex-1 min-h-0 flex flex-col relative rounded-xl",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 201, 200, "div", "csg-turndiff-wrap",
	  "csg-turndiff-wrap w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center px-4",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 202, 201, "div", "csg-turndiff-col",
	  "max-w-[var(--max-artifact-width,56rem)] w-full flex flex-col gap-4 py-6",
	  NULL, 591.0f, 64.0f, 896.0f, 887.0f, 0, 0 },
	{ 203, 202, "header", "csg-turndiff-hdr",
	  "flex items-center justify-between pb-3 border-b border-border",
	  NULL, 591.0f, 64.0f, 896.0f, 40.0f, 0, 0 },
	{ 204, 203, "h2", "csg-turndiff-title",
	  "text-base font-medium text-foreground",
	  "Turn Diff", 591.0f, 68.0f, 120.0f, 24.0f, 0, 0 },
	{ 205, 203, "span", "csg-turndiff-stats",
	  "csg-diff-stats text-xs font-mono",
	  "+42 -8", 1400.0f, 70.0f, 87.0f, 20.0f, 0, 0 },
	{ 206, 202, "div", "csg-turndiff-file-0",
	  "csg-diff-file rounded-xl border border-card-border bg-card overflow-hidden",
	  NULL, 591.0f, 120.0f, 896.0f, 240.0f, 0, 0 },
	{ 207, 206, "button", "csg-turndiff-file-hdr-0",
	  "csg-diff-file-hdr w-full flex items-center justify-between px-3 py-2 border-b",
	  "src/web/csg_uikit.h", 591.0f, 120.0f, 896.0f, 36.0f,
	  CSG_CHAT_EV_TOGGLE_DIFF_FILE, CHAT_EV_CLICK_MASK },
	{ 208, 206, "pre", "csg-turndiff-hunk-0",
	  "csg-diff-hunk overflow-x-auto p-3 text-xs font-mono",
	  "@@ -1,4 +1,6 @@\n+typedef struct csg_uikit_surface csg_uikit_surface_t;",
	  591.0f, 156.0f, 896.0f, 204.0f, 0, 0 }
};

/*
 * 3. ConversationFiles surface (SavedDestination$ConversationFiles).
 * Root pane rect grounded in geometry.json[779]; max width grounded in
 * --max-artifact-width (56rem = 896px); inner list rows are DESIGN.
 */
static const csg_uikit_node_t k_files_nodes[] = {
	{ 300,   0, "section", "csg-files-pane",
	  "flex-1 min-h-0 flex flex-col relative rounded-xl",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 301, 300, "div", "csg-files-wrap",
	  "w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center px-4",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 302, 301, "div", "csg-files-col",
	  "max-w-[var(--max-artifact-width,56rem)] w-full flex flex-col gap-3 py-6",
	  NULL, 591.0f, 64.0f, 896.0f, 887.0f, 0, 0 },
	{ 303, 302, "header", "csg-files-hdr",
	  "flex items-center justify-between pb-3 border-b border-border",
	  NULL, 591.0f, 64.0f, 896.0f, 36.0f, 0, 0 },
	{ 304, 303, "h2", "csg-files-title",
	  "text-base font-medium text-foreground",
	  "Conversation Files", 591.0f, 68.0f, 180.0f, 24.0f, 0, 0 },
	{ 305, 302, "ul", "csg-files-list",
	  "csg-files-list flex flex-col gap-2",
	  NULL, 591.0f, 112.0f, 896.0f, 320.0f, 0, 0 },
	{ 306, 305, "li", "csg-file-item-0",
	  "csg-file-row rounded-xl border border-card-border bg-card px-3 py-2.5",
	  NULL, 591.0f, 112.0f, 896.0f, 48.0f, 0, 0 },
	{ 307, 306, "button", "csg-file-open-0",
	  "w-full flex items-center justify-between text-left text-sm text-foreground",
	  "src/import/csg_import.c", 603.0f, 122.0f, 872.0f, 24.0f,
	  CSG_CHAT_EV_OPEN_FILE, CHAT_EV_CLICK_MASK }
};

/*
 * 4. Empty conversation surface (100% CAPTURED rects from parity/dom/geometry.json).
 *   - id 400 (pane):          geometry.json[779] 257, 40, 1564, 935
 *   - id 401 (home wrap):     geometry.json[784] 257, 40, 1564, 935
 *   - id 402 (scroll area):   geometry.json[786] 257, 40, 1564, 793
 *   - id 403 (greeting box):  geometry.json[788] 835.1, 312.5, 407.9, 168
 *   - id 404 (greeting mark): geometry.json[789] 983.0, 312.5, 112.0, 112.0 (svg_icons.json[72])
 *   - id 405 (greeting h1):   geometry.json[791] 835.1, 448.5, 407.9, 32.0
 *     computed_styles.json[791]: 24px / 350 / 32px / -0.36px / rgb(255,255,255)
 */
static const csg_uikit_node_t k_empty_nodes[] = {
	{ 400,   0, "section", "csg-chat-empty-pane",
	  "flex-1 min-h-0 flex flex-col rounded-xl",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 401, 400, "div", "csg-chat-empty-home",
	  "agy-home relative isolate w-full h-full flex",
	  NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ 402, 401, "div", "csg-chat-empty-scroll",
	  "w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center px-4 gap-6 pt-6 pb-4",
	  NULL, 257.0f, 40.0f, 1564.0f, 793.0f, 0, 0 },
	{ 403, 402, "div", "home-greeting",
	  "flex flex-col items-center select-none my-auto",
	  NULL, 835.1f, 312.5f, 407.9f, 168.0f, 0, 0 },
	{ 404, 403, "div", "home-greeting-mark",
	  "home-greeting-mark text-foreground transition-all",
	  NULL, 983.0f, 312.5f, 112.0f, 112.0f, 0, 0 },
	{ 405, 403, "h1", "home-greeting-title",
	  "home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground",
	  "Welcome back, Darcy. Where should we pick up?",
	  835.1f, 448.5f, 407.9f, 32.0f, 0, 0 }
};

static const csg_uikit_surface_t k_conversation_surface = {
	"Conversation",
	k_conversation_nodes,
	sizeof(k_conversation_nodes) / sizeof(k_conversation_nodes[0]),
	k_chat_tokens,
	sizeof(k_chat_tokens) / sizeof(k_chat_tokens[0]),
	k_conversation_events,
	sizeof(k_conversation_events) / sizeof(k_conversation_events[0])
};

static const csg_uikit_surface_t k_turn_diff_surface = {
	"TurnDiff",
	k_turn_diff_nodes,
	sizeof(k_turn_diff_nodes) / sizeof(k_turn_diff_nodes[0]),
	k_chat_tokens,
	sizeof(k_chat_tokens) / sizeof(k_chat_tokens[0]),
	k_turn_diff_events,
	sizeof(k_turn_diff_events) / sizeof(k_turn_diff_events[0])
};

static const csg_uikit_surface_t k_files_surface = {
	"ConversationFiles",
	k_files_nodes,
	sizeof(k_files_nodes) / sizeof(k_files_nodes[0]),
	k_chat_tokens,
	sizeof(k_chat_tokens) / sizeof(k_chat_tokens[0]),
	k_files_events,
	sizeof(k_files_events) / sizeof(k_files_events[0])
};

static const csg_uikit_surface_t k_empty_surface = {
	"ConversationEmpty",
	k_empty_nodes,
	sizeof(k_empty_nodes) / sizeof(k_empty_nodes[0]),
	k_chat_tokens,
	sizeof(k_chat_tokens) / sizeof(k_chat_tokens[0]),
	k_conversation_events,
	sizeof(k_conversation_events) / sizeof(k_conversation_events[0])
};

const csg_uikit_surface_t *csg_uikit_chat_surface(void) {
	return &k_conversation_surface;
}

const csg_uikit_surface_t *csg_uikit_chat_conversation_surface(void) {
	return &k_conversation_surface;
}

const csg_uikit_surface_t *csg_uikit_chat_turn_diff_surface(void) {
	return &k_turn_diff_surface;
}

const csg_uikit_surface_t *csg_uikit_chat_files_surface(void) {
	return &k_files_surface;
}

const csg_uikit_surface_t *csg_uikit_chat_empty_surface(void) {
	return &k_empty_surface;
}
