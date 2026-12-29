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

static const char *const k_chat_icons[CSG_CHAT_ICON_COUNT] = {
	/* CSG_CHAT_ICON_COPY */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"w-4 h-4\"><path d=\"M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z\"/></svg>",
	/* CSG_CHAT_ICON_CHECK */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"w-4 h-4\"><path d=\"M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z\"/></svg>",
	/* CSG_CHAT_ICON_FORK */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-4 w-4\"><path d=\"M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z\"></path></svg>",
	/* CSG_CHAT_ICON_THUMB_UP */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-4 w-4\"><path d=\"M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z\"/></svg>",
	/* CSG_CHAT_ICON_THUMB_DOWN */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-4 w-4\"><path d=\"M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z\"/></svg>",
	/* CSG_CHAT_ICON_UNDO */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"w-4 h-4\"><path d=\"M280-200v-80h284q63 0 109.5-40T720-420q0-60-46.5-100T564-560H312l104 104-56 56-200-200 200-200 56 56-104 104h252q97 0 166.5 63T800-420q0 94-69.5 157T564-200H280Z\"/></svg>",
	/* CSG_CHAT_ICON_CHEVRON_RIGHT */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"csg-wf-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-200 text-muted-foreground group-hover:text-secondary-foreground\"><path d=\"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z\"></path></svg>",
	/* CSG_CHAT_ICON_DIFFERENCE */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-3.5 w-3.5 opacity-70\"><path d=\"M500-520h80v-80h80v-80h-80v-80h-80v80h-80v80h80v80Zm-80 160h240v-80H420v80ZM320-200q-33 0-56.5-23.5T240-280v-560q0-33 23.5-56.5T320-920h280l240 240v400q0 33-23.5 56.5T760-200H320Zm0-80h440v-360L560-840H320v560ZM160-40q-33 0-56.5-23.5T80-120v-560h80v560h440v80H160Zm160-240v-560 560Z\"></path></svg>",
	/* CSG_CHAT_ICON_ARTIFACT_DOC */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-3.5 w-3.5 shrink-0 opacity-75\"><path d=\"M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z\"></path></svg>",
	/* CSG_CHAT_ICON_SCROLL_DOWN */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M450-780v485.08L222.15-522.77L180-480L480-180L780-480l-42.15-42.77L510-294.92V-780H450Z\"/></svg>",
	/* CSG_CHAT_ICON_ERROR */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-4 w-4 shrink-0\"><path d=\"M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z\"/></svg>"
};

static const csg_uikit_event_binding_t k_conversation_events[] = {
	{ CSG_CHAT_EV_VIEW_CONVERSATION,  "click", "chat.view.conversation" },
	{ CSG_CHAT_EV_VIEW_TURN_DIFF,     "click", "chat.view.turn_diff" },
	{ CSG_CHAT_EV_VIEW_FILES,         "click", "chat.view.files" },
	{ CSG_CHAT_EV_COPY_MESSAGE,       "click", "chat.message.copy" },
	{ CSG_CHAT_EV_COPY_CODE,          "click", "chat.code.copy" },
	{ CSG_CHAT_EV_FORK_TURN,          "click", "chat.turn.fork" },
	{ CSG_CHAT_EV_FEEDBACK_UP,        "click", "chat.feedback.up" },
	{ CSG_CHAT_EV_FEEDBACK_DOWN,      "click", "chat.feedback.down" },
	{ CSG_CHAT_EV_UNDO_TURN,          "click", "chat.turn.undo" },
	{ CSG_CHAT_EV_OPEN_ARTIFACT,      "click", "chat.artifact.open" },
	{ CSG_CHAT_EV_REVIEW_DIFF,        "click", "chat.diff.review" },
	{ CSG_CHAT_EV_SCROLL_BOTTOM,      "click", "chat.scroll.bottom" },
	{ CSG_CHAT_EV_DISMISS_BANNER,     "click", "chat.banner.dismiss" },
	{ CSG_CHAT_EV_OPEN_RUNNING_ITEMS, "click", "chat.status.open_running" },
	{ CSG_CHAT_EV_TOGGLE_WORKED_FOR,  "click", "chat.worked_for.toggle" },
	{ CSG_CHAT_EV_SELECT_IMPORTED,    "click", "chat.imported.select" }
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
	/* Verbatim worked-for collapsible row */
	{ 153, 110, "div", "worked-for-collapsible",
	  "flex flex-col w-full",
	  NULL, 647.5f, 631.55f, 768.0f, 32.0f, 0, 0 },
	{ 154, 153, "button", "csg-worked-for-btn-0",
	  "group flex items-center gap-1 text-left px-2 min-h-8 py-1 rounded-lg tabular-nums w-full",
	  NULL, 647.5f, 631.55f, 768.0f, 32.0f,
	  CSG_CHAT_EV_TOGGLE_WORKED_FOR, CHAT_EV_CLICK_MASK },
	{ 155, 154, "span", "csg-worked-for-label-0",
	  "text-muted-foreground group-hover:text-secondary-foreground",
	  "Worked for 1s", 655.5f, 639.55f, 120.0f, 16.0f, 0, 0 },
	{ 156, 153, "div", "csg-worked-for-panel-0",
	  "pl-3 border-l-2 border-border flex flex-col gap-1",
	  NULL, 655.5f, 663.55f, 760.0f, 0.0f, 0, 0 },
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

	/* Verbatim turn cards container + artifact card + changed files card */
	{ 157, 110, "div", "turn-cards-container",
	  "flex flex-col gap-2 w-full",
	  NULL, 647.5f, 641.23f, 768.0f, 84.0f, 0, 0 },
	/* Artifact / file card (max-w-[var(--max-artifact-width,56rem)] from main.js @8538727) */
	{ 119, 157, "button", "csg-artifact-card-0",
	  "csg-artifact-card flex items-center justify-between px-3 py-2 rounded-xl border bg-card",
	  NULL, 647.5f, 641.23f, 768.0f, 38.0f,
	  CSG_CHAT_EV_OPEN_ARTIFACT, CHAT_EV_CLICK_MASK },
	{ 120, 119, "span", "csg-artifact-title-0",
	  "csg-artifact-title text-sm font-medium text-foreground truncate",
	  "src/import/csg_import.c", 662.5f, 652.23f, 114.23f, 16.0f, 0, 0 },
	{ 121, 119, "span", "csg-artifact-meta-0",
	  "csg-artifact-meta text-xs text-muted-foreground",
	  "Imported transcript source", 1362.81f, 652.23f, 37.69f, 16.0f, 0, 0 },
	{ 158, 157, "div", "changed-files-card",
	  "flex flex-col w-full select-none csg-changed-files-card",
	  NULL, 647.5f, 687.23f, 768.0f, 38.0f, 0, 0 },
	{ 159, 158, "div", "changed-files-card-header",
	  "flex flex-nowrap items-center justify-between pl-3 p-2 border border-border rounded-xl",
	  NULL, 647.5f, 687.23f, 768.0f, 38.0f, 0, 0 },
	{ 160, 159, "div", "csg-changed-files-left",
	  "flex items-center gap-1.5 overflow-hidden",
	  NULL, 659.5f, 695.23f, 220.0f, 22.0f, 0, 0 },
	{ 161, 160, "span", "csg-changed-files-title",
	  "text-secondary-foreground truncate",
	  "1 file changed", 659.5f, 697.23f, 120.0f, 18.0f, 0, 0 },
	{ 162, 160, "span", "csg-changed-files-add",
	  "text-green-500 csg-diff-add",
	  "+0", 785.5f, 697.23f, 24.0f, 18.0f, 0, 0 },
	{ 163, 160, "span", "csg-changed-files-del",
	  "text-red-500 csg-diff-del",
	  "-0", 813.5f, 697.23f, 24.0f, 18.0f, 0, 0 },
	{ 164, 159, "button", "changed-files-card-review",
	  "shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-muted review-button",
	  "Review", 1338.5f, 694.23f, 68.0f, 24.0f,
	  CSG_CHAT_EV_REVIEW_DIFF, CHAT_EV_CLICK_MASK },

	/* Assistant action bar inside verbatim fieldset + cascade-system-message-toolbar */
	{ 150, 110, "fieldset", "csg-response-actions-0",
	  "min-w-0 border-0 p-0 m-0",
	  NULL, 647.5f, 1075.52f, 768.0f, 36.0f, 0, 0 },
	{ 151, 150, "div", "cascade-system-message-toolbar",
	  "flex flex-col px-2",
	  NULL, 647.5f, 1075.52f, 768.0f, 36.0f, 0, 0 },
	{ 122, 151, "div", "csg-msg-actions-0",
	  "-mx-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-3",
	  NULL, 647.5f, 1075.52f, 768.0f, 24.0f, 0, 0 },
	{ 152, 122, "div", "csg-msg-action-group-0",
	  "flex items-center",
	  NULL, 647.5f, 1075.52f, 96.0f, 24.0f, 0, 0 },
	{ 123, 152, "button", "csg-act-copy-0",
	  "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md",
	  "Copy", 647.5f, 1075.52f, 24.0f, 24.0f,
	  CSG_CHAT_EV_COPY_MESSAGE, CHAT_EV_CLICK_MASK },
	{ 124, 152, "button", "csg-act-fork-0",
	  "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md",
	  "Fork Conversation", 671.5f, 1075.52f, 24.0f, 24.0f,
	  CSG_CHAT_EV_FORK_TURN, CHAT_EV_CLICK_MASK },
	{ 125, 152, "button", "csg-act-up-0",
	  "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md",
	  "Good response", 695.5f, 1075.52f, 24.0f, 24.0f,
	  CSG_CHAT_EV_FEEDBACK_UP, CHAT_EV_CLICK_MASK },
	{ 126, 152, "button", "csg-act-down-0",
	  "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md",
	  "Bad response", 719.5f, 1075.52f, 24.0f, 24.0f,
	  CSG_CHAT_EV_FEEDBACK_DOWN, CHAT_EV_CLICK_MASK },
	{ 127, 122, "span", "csg-act-time-0",
	  "text-sm text-muted-foreground cursor-default px-1 whitespace-nowrap",
	  "just now", 747.5f, 1078.16f, 64.0f, 17.14f, 0, 0 },

	/* User message bubble (right-aligned rounded-2xl card - 00_live_antigravity_main.png) */
	{ 130, 102, "article", "csg-msg-user-1",
	  "csg-msg csg-msg-user flex flex-col items-end gap-1.5 w-full",
	  NULL, 647.5f, 104.0f, 768.0f, 535.55f, 0, 0 },
	{ 131, 130, "div", "csg-user-bubble-1",
	  "csg-user-bubble rounded-2xl border border-card-border bg-card px-4 py-3 text-foreground",
	  NULL, 816.47f, 104.0f, 599.03f, 503.13f, 0, 0 },
	{ 165, 131, "div", "user-message-content",
	  "text-foreground whitespace-pre-wrap break-words",
	  NULL, 832.47f, 116.0f, 567.03f, 479.13f, 0, 0 },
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

	/* Verbatim live status row + 2x2 agent-state dot spinner (chat_thread.html) */
	{ 170, 102, "div", "live-status-row",
	  "flex items-center gap-1.5 w-full",
	  NULL, 647.5f, 3315.78f, 768.0f, 20.0f, 0, 0 },
	{ 171, 170, "span", "status-loading-spinner",
	  "grid place-content-center shrink-0 opacity-70",
	  NULL, 647.5f, 3317.78f, 16.0f, 16.0f, 0, 0 },
	{ 172, 171, "span", "csg-agent-state-dot-0",
	  "rounded-full bg-current", NULL, 649.5f, 3319.78f, 4.0f, 4.0f, 0, 0 },
	{ 173, 171, "span", "csg-agent-state-dot-1",
	  "rounded-full bg-current", NULL, 655.5f, 3319.78f, 4.0f, 4.0f, 0, 0 },
	{ 174, 171, "span", "csg-agent-state-dot-2",
	  "rounded-full bg-current", NULL, 649.5f, 3325.78f, 4.0f, 4.0f, 0, 0 },
	{ 175, 171, "span", "csg-agent-state-dot-3",
	  "rounded-full bg-current", NULL, 655.5f, 3325.78f, 4.0f, 4.0f, 0, 0 },
	{ 176, 170, "button", "idle-status-text",
	  "flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums truncate",
	  "Working", 669.5f, 3317.78f, 160.0f, 16.0f,
	  CSG_CHAT_EV_OPEN_RUNNING_ITEMS, CHAT_EV_CLICK_MASK },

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

	/* Verbatim overlay scrollbar track + thumb */
	{ 177, 100, "div", "overlay-scrollbar",
	  "group absolute top-0.5 bottom-0.5 right-0.5 w-2 pointer-events-none",
	  NULL, 1811.0f, 80.0f, 8.0f, 895.0f, 0, 0 },
	{ 178, 177, "div", "overlay-scrollbar-thumb",
	  "rounded-full transition-[width,background-color] duration-150",
	  NULL, 1811.0f, 80.0f, 8.0f, 64.0f, 0, 0 },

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

/*
 * 5. Standalone status card surface (live-status-row + 2x2 dot spinner + inline artifact card).
 */
static const csg_uikit_node_t k_status_card_nodes[] = {
	{ 500,   0, "div", "csg-status-card-root",
	  "flex flex-col gap-2 w-full",
	  NULL, 0.0f, 0.0f, 768.0f, 92.0f, 0, 0 },
	{ 501, 500, "div", "live-status-row",
	  "flex items-center gap-1.5 w-full",
	  NULL, 0.0f, 0.0f, 768.0f, 20.0f, 0, 0 },
	{ 502, 501, "span", "status-loading-spinner",
	  "grid place-content-center shrink-0 opacity-70",
	  NULL, 0.0f, 2.0f, 16.0f, 16.0f, 0, 0 },
	{ 503, 502, "span", "csg-status-dot-0",
	  "rounded-full bg-current", NULL, 2.0f, 4.0f, 4.0f, 4.0f, 0, 0 },
	{ 504, 502, "span", "csg-status-dot-1",
	  "rounded-full bg-current", NULL, 8.0f, 4.0f, 4.0f, 4.0f, 0, 0 },
	{ 505, 502, "span", "csg-status-dot-2",
	  "rounded-full bg-current", NULL, 2.0f, 10.0f, 4.0f, 4.0f, 0, 0 },
	{ 506, 502, "span", "csg-status-dot-3",
	  "rounded-full bg-current", NULL, 8.0f, 10.0f, 4.0f, 4.0f, 0, 0 },
	{ 507, 501, "button", "idle-status-text",
	  "flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums truncate",
	  "Working", 22.0f, 2.0f, 160.0f, 16.0f,
	  CSG_CHAT_EV_OPEN_RUNNING_ITEMS, CHAT_EV_CLICK_MASK },
	{ 508, 500, "div", "artifact-card",
	  "rounded-xl border border-border bg-card/40 px-3.5 py-2.5 flex flex-col gap-1",
	  NULL, 0.0f, 28.0f, 768.0f, 64.0f,
	  CSG_CHAT_EV_OPEN_ARTIFACT, CHAT_EV_CLICK_MASK },
	{ 509, 508, "div", "csg-artifact-card-hdr",
	  "flex items-center gap-2 min-w-0",
	  NULL, 14.0f, 38.0f, 740.0f, 20.0f, 0, 0 },
	{ 510, 509, "span", "csg-artifact-card-icon",
	  "inline-flex shrink-0 items-center text-muted-foreground",
	  NULL, 14.0f, 41.0f, 14.0f, 14.0f, 0, 0 },
	{ 511, 509, "span", "csg-artifact-card-title",
	  "font-semibold text-sm text-foreground truncate",
	  "Project Tracker", 36.0f, 38.0f, 240.0f, 20.0f, 0, 0 },
	{ 512, 508, "div", "csg-artifact-card-summary",
	  "text-xs text-muted-foreground line-clamp-2",
	  "Live status and artifact summary", 14.0f, 62.0f, 740.0f, 18.0f, 0, 0 }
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

static const csg_uikit_surface_t k_status_card_surface = {
	"StatusCard",
	k_status_card_nodes,
	sizeof(k_status_card_nodes) / sizeof(k_status_card_nodes[0]),
	k_chat_tokens,
	sizeof(k_chat_tokens) / sizeof(k_chat_tokens[0]),
	k_conversation_events,
	sizeof(k_conversation_events) / sizeof(k_conversation_events[0])
};

const char *csg_uikit_chat_icon_svg(csg_chat_icon_id_t id) {
	if (id < 0 || id >= CSG_CHAT_ICON_COUNT) return NULL;
	return k_chat_icons[id];
}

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

const csg_uikit_surface_t *csg_uikit_chat_status_card_surface(void) {
	return &k_status_card_surface;
}
