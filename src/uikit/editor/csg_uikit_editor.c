#include "csg_uikit_editor.h"

/* Bitmask helpers matching csg_vdom_on(): (1u << CSG_EV_CLICK)==0x02, (1u << CSG_EV_INPUT)==0x04 */
#define ED_EV_CLICK_MASK ((uint8_t)(1u << 1))
#define ED_EV_INPUT_MASK ((uint8_t)(1u << 2))

/*
 * Captured CSS custom properties grounded in:
 *   - parity/css/custom_properties.json (core shell & card tokens)
 *   - parity/reverse/bundles/main.js @2084103 (Atom One Dark diffEditor & editor tokens)
 *   - parity/css/stylesheets/compiled_tailwind.css @8461 (Tailwind diffEditor mappings)
 *   - parity/css/stylesheets/jetbox.css .theme-dark (Okaidia syntax palette)
 * Zero heap allocation, zero runtime mutation.
 */
static const csg_uikit_token_t k_editor_tokens[] = {
	/* Shell & card tokens synced with web/ui/editor/index.html stylesheets */
	{ "--background",                             "#101010" },
	{ "--foreground",                             "#cccccc" },
	{ "--primary",                                "#007acc" },
	{ "--primary-foreground",                     "#FFFFFF" },
	{ "--error",                                  "#de5555" },
	{ "--warning",                                "#e8975f" },
	{ "--success",                                "#7aae66" },
	{ "--code-foreground",                        "#d7ba7d" },
	{ "--secondary",                              "#272727" },
	{ "--secondary-foreground",                   "#9d9d9d" },
	{ "--muted",                                  "var(--foreground)" },
	{ "--muted-foreground",                       "#6e6e6e" },
	{ "--border",                                 "#191919" },
	{ "--card",                                   "#191919" },
	{ "--card-border",                            "#222222" },

	/* Syntax tokens synced with web/ui/assets/css/jetbox.css */
	{ "--syntax-default-fg",                      "black" },
	{ "--syntax-comment",                         "slategray" },
	{ "--syntax-punctuation",                     "#999" },
	{ "--syntax-property",                        "#905" },
	{ "--syntax-deleted",                         "#905" },
	{ "--syntax-inserted",                        "#5c8a00" },
	{ "--syntax-number",                          "#905" },
	{ "--syntax-string",                          "#5c8a00" },
	{ "--syntax-keyword",                         "#07a" },
	{ "--syntax-function",                        "#dd4a68" },
	{ "--syntax-regex",                           "#e90" }
};

static const csg_uikit_event_binding_t k_editor_events[] = {
	{ CSG_EDITOR_EV_SELECT_TAB,         "click", "editor.tab.select" },
	{ CSG_EDITOR_EV_CLOSE_TAB,          "click", "editor.tab.close" },
	{ CSG_EDITOR_EV_BREADCRUMB_NAV,     "click", "editor.breadcrumb.navigate" },
	{ CSG_EDITOR_EV_TOGGLE_SPLIT,       "click", "editor.diff.toggle_split" },
	{ CSG_EDITOR_EV_TOGGLE_WHITESPACE,  "click", "editor.diff.toggle_whitespace" },
	{ CSG_EDITOR_EV_TOGGLE_WORD_WRAP,   "click", "editor.view.toggle_word_wrap" },
	{ CSG_EDITOR_EV_TOGGLE_FIND,        "click", "editor.view.toggle_find" },
	{ CSG_EDITOR_EV_EXPAND_ALL_DIFFS,   "click", "editor.diff.expand_all" },
	{ CSG_EDITOR_EV_COLLAPSE_ALL_DIFFS, "click", "editor.diff.collapse_all" },
	{ CSG_EDITOR_EV_TOGGLE_FILE_ACC,    "click", "editor.diff.toggle_file" },
	{ CSG_EDITOR_EV_EXPAND_CONTEXT_ALL, "click", "editor.diff.expand_context_all" },
	{ CSG_EDITOR_EV_EXPAND_CONTEXT_TOP, "click", "editor.diff.expand_context_top10" },
	{ CSG_EDITOR_EV_EXPAND_CONTEXT_BOT, "click", "editor.diff.expand_context_bot10" },
	{ CSG_EDITOR_EV_COPY_CODE,          "click", "editor.code.copy" },
	{ CSG_EDITOR_EV_TOGGLE_DIR,         "click", "editor.tree.toggle_dir" },
	{ CSG_EDITOR_EV_OPEN_FILE,          "click", "editor.tree.open_file" },
	{ CSG_EDITOR_EV_FILTER_TREE,        "input", "editor.tree.filter" },
	{ CSG_EDITOR_EV_ADD_LINE_COMMENT,   "click", "editor.diff.comment_line" },
	{ CSG_EDITOR_EV_CLEAR_FILTER,       "click", "editor.tree.clear_filter" },
	{ CSG_EDITOR_EV_SELECT_DIFF_MODE,   "click", "editor.diff.select_mode" }
};

/*
 * 1. Diff Viewer surface synced with web/ui/editor/index.html at 1829x983.
 */
static const csg_uikit_node_t k_diff_surface_nodes[] = {
	{ 500,   0, "section", "csg-editor-diff-panel",
	  "h-full w-full flex flex-col browser-hole-ancestor bg-background",
	  NULL, 0.0f, 0.0f, 1829.0f, 335.0f, 0, 0 },
	{ 502, 500, "div", "side-panel-tab-strip-scroller",
	  "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1",
	  NULL, 6.0f, 1.5f, 269.14f, 36.0f, 0, 0 },
	{ 534, 500, "span", "diff-gutter-strip",
	  "csg-gutter-strip csg-gutter-strip--modified",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 535, 500, "span", "diff-line-count",
	  "text-sm flex flex-row gap-1 whitespace-nowrap",
	  "+42 -8", 343.95f, 85.0f, 48.94f, 16.0f, 0, 0 },
	{ 536, 500, "span", "diff-source-label",
	  "text-sm text-muted-foreground shrink-0",
	  "(Working Tree)", 400.89f, 85.0f, 77.77f, 16.0f, 0, 0 },
	{ 537, 500, "button", "diff-view-mode-trigger",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "All Changes", 1504.34f, 81.0f, 184.66f, 24.0f,
	  CSG_EDITOR_EV_SELECT_DIFF_MODE, ED_EV_CLICK_MASK },
	{ 538, 500, "div", "diff-view-mode-option",
	  "csg-diff-mode-opt text-xs px-2 py-1",
	  "Working Tree", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_SELECT_DIFF_MODE, ED_EV_CLICK_MASK },
	{ 539, 538, "span", "diff-view-mode-detail",
	  "text-muted-foreground truncate",
	  "Uncommitted edits", 1587.23f, 85.0f, 77.77f, 16.0f, 0, 0 },
	{ 543, 500, "input", "file-tree-filter-input",
	  "csg-file-tree-filter",
	  NULL, 37.0f, 53.0f, 185.0f, 16.0f,
	  CSG_EDITOR_EV_FILTER_TREE, ED_EV_INPUT_MASK },
	{ 544, 500, "button", "file-tree-filter-clear",
	  "csg-tree-filter-clear",
	  "Clear", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_CLEAR_FILTER, ED_EV_CLICK_MASK },
	{ 545, 500, "div", "file-tree-filter-empty",
	  "px-1 pt-2 pb-0.5 text-sm text-muted-foreground",
	  "No matching files", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 546, 500, "div", "file-tree-filter-error",
	  "px-1 pt-2 pb-0.5 text-xs text-muted-foreground",
	  "Invalid filter pattern", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 547, 500, "div", "file-tree-node-icon",
	  "shrink-0 h-4 w-4 flex items-center justify-center",
	  NULL, 34.0f, 93.0f, 16.0f, 16.0f, 0, 0 },
	{ 548, 500, "span", "file-tree-vcs-dot",
	  "h-2 w-2 shrink-0 rounded-full bg-amber-500",
	  NULL, 217.0f, 169.0f, 8.0f, 8.0f, 0, 0 },
	{ 549, 500, "div", "file-tree-paused-notice",
	  "p-2 shrink-0 text-xs text-muted-foreground",
	  "Workspace watcher paused", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 550, 500, "div", "review-changes-loading",
	  "flex items-center justify-center h-full w-full bg-background",
	  "Loading changes...", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 564, 500, "div", "diff-scroll-container",
	  "h-full overflow-y-auto outline-none w-full",
	  NULL, 240.0f, 114.0f, 1589.0f, 221.0f, 0, 0 },
	{ 565, 564, "div", "code-gutter-diff",
	  "text-editorLineNumber-foreground",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 566, 565, "button", "gutter-comment-button",
	  "csg-gutter-comment-btn",
	  "+", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_ADD_LINE_COMMENT, ED_EV_CLICK_MASK },
	{ 567, 564, "div", "inline-comment-composer",
	  "csg-inline-comment-composer",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 568, 567, "input", "inline-comment-input",
	  "csg-inline-comment-input",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 569, 500, "div", "find-bar",
	  "csg-find-bar",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 570, 569, "input", "find-input",
	  "csg-find-input",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 571, 569, "span", "find-count",
	  "csg-find-count",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

/*
 * 2. Code Editor / File Viewer surface.
 * Grounded in geometry.json[888..891] (side panel) + nav[aria-label="Breadcrumb"]
 * (live.css @136556) + code block header (main.js @5166865).
 */
static const csg_uikit_node_t k_code_surface_nodes[] = {
	{ 600,   0, "section", "csg-code-viewer-panel",
	  "h-full w-full flex flex-col bg-background",
	  NULL, 1829.0f, 40.0f, 620.8f, 935.0f, 0, 0 },
	{ 601, 600, "nav", "csg-editor-breadcrumb",
	  "flex items-center gap-1.5 px-3 h-8 border-b border-border text-xs select-none",
	  NULL, 1829.0f, 40.0f, 620.8f, 32.0f, 0, 0 },
	{ 602, 601, "button", "csg-bc-seg-0",
	  "text-muted-foreground hover:text-foreground",
	  "src", 1841.0f, 47.0f, 24.0f, 18.0f,
	  CSG_EDITOR_EV_BREADCRUMB_NAV, ED_EV_CLICK_MASK },
	{ 603, 601, "span", "csg-bc-sep-0",
	  "text-muted-foreground", "/", 1869.0f, 47.0f, 8.0f, 18.0f, 0, 0 },
	{ 604, 601, "button", "csg-bc-seg-1",
	  "text-muted-foreground hover:text-foreground",
	  "web", 1881.0f, 47.0f, 28.0f, 18.0f,
	  CSG_EDITOR_EV_BREADCRUMB_NAV, ED_EV_CLICK_MASK },
	{ 605, 601, "span", "csg-bc-sep-1",
	  "text-muted-foreground", "/", 1913.0f, 47.0f, 8.0f, 18.0f, 0, 0 },
	{ 606, 601, "span", "csg-bc-seg-2",
	  "text-foreground font-medium",
	  "csg_uikit.h", 1925.0f, 47.0f, 84.0f, 18.0f, 0, 0 },

	{ 607, 600, "div", "csg-code-hdr",
	  "min-h-7 flex items-center justify-between border-b border-border px-3 py-1",
	  NULL, 1829.0f, 72.0f, 620.8f, 32.0f, 0, 0 },
	{ 608, 607, "span", "csg-code-lang",
	  "csg-lang-chip font-mono text-xs text-muted-foreground",
	  "c", 1841.0f, 79.0f, 24.0f, 18.0f, 0, 0 },
	{ 609, 607, "div", "csg-code-actions",
	  "flex items-center gap-2",
	  NULL, 2310.0f, 76.0f, 128.0f, 24.0f, 0, 0 },
	{ 610, 609, "button", "csg-code-wrap",
	  "csg-ed-toolbtn text-xs px-2 h-6 rounded",
	  "Wrap", 2310.0f, 76.0f, 48.0f, 24.0f,
	  CSG_EDITOR_EV_TOGGLE_WORD_WRAP, ED_EV_CLICK_MASK },
	{ 611, 609, "button", "csg-code-copy",
	  "csg-ed-toolbtn text-xs px-2 h-6 rounded",
	  "Copy", 2366.0f, 76.0f, 48.0f, 24.0f,
	  CSG_EDITOR_EV_COPY_CODE, ED_EV_CLICK_MASK },

	{ 612, 600, "div", "csg-code-body",
	  "flex-1 min-h-0 overflow-auto font-mono text-xs py-2 theme-dark",
	  NULL, 1829.0f, 104.0f, 620.8f, 871.0f, 0, 0 },
	{ 613, 612, "div", "csg-code-row-1",
	  "code-line flex flex-nowrap select-contain",
	  NULL, 1829.0f, 112.0f, 620.8f, 20.0f, 0, 0 },
	{ 614, 613, "span", "csg-code-ln-1",
	  "text-editorLineNumber-foreground inline-flex justify-end pl-1 pr-[9px] select-none",
	  "1", 1829.0f, 112.0f, 40.0f, 20.0f, 0, 0 },
	{ 615, 613, "div", "csg-code-txt-1",
	  "flex-1 pl-1.5 pr-8 whitespace-pre line-content",
	  "#ifndef CSG_UIKIT_H", 1869.0f, 112.0f, 580.8f, 20.0f, 0, 0 }
};

/*
 * 3. File Tree surface (sidePanelV2/fileTreeTab & ConversationFiles).
 * Grounded in geometry.json[891] (620.8 x 935) and main.js @2633416 (fileTreeTab).
 */
static const csg_uikit_node_t k_file_tree_nodes[] = {
	{ 700,   0, "aside", "csg-file-tree-panel",
	  "h-full w-full flex flex-col bg-background border-r border-border",
	  NULL, 1829.0f, 40.0f, 240.0f, 935.0f, 0, 0 },
	{ 701, 700, "div", "csg-file-tree-filter-wrap",
	  "px-2 py-2 border-b border-border",
	  NULL, 1829.0f, 40.0f, 240.0f, 44.0f, 0, 0 },
	{ 702, 701, "input", "csg-file-tree-filter",
	  "w-full h-7 px-2 rounded-md bg-card border border-card-border text-xs text-foreground",
	  NULL, 1837.0f, 48.0f, 224.0f, 28.0f,
	  CSG_EDITOR_EV_FILTER_TREE, ED_EV_INPUT_MASK },
	{ 703, 700, "div", "csg-file-tree-list",
	  "flex-1 min-h-0 overflow-y-auto py-1 px-1.5 flex flex-col gap-0.5 select-none",
	  NULL, 1829.0f, 84.0f, 240.0f, 891.0f, 0, 0 },
	{ 704, 703, "button", "csg-tree-dir-0",
	  "csg-tree-row flex items-center gap-1.5 px-2 h-7 rounded-md text-sm text-foreground",
	  "src/uikit/editor", 1835.0f, 88.0f, 228.0f, 28.0f,
	  CSG_EDITOR_EV_TOGGLE_DIR, ED_EV_CLICK_MASK },
	{ 705, 703, "button", "csg-tree-file-0",
	  "csg-tree-row is-active flex items-center justify-between pl-6 pr-2 h-7 rounded-md",
	  "csg_uikit_editor.c", 1835.0f, 118.0f, 228.0f, 28.0f,
	  CSG_EDITOR_EV_OPEN_FILE, ED_EV_CLICK_MASK },
	{ 706, 703, "button", "csg-tree-file-1",
	  "csg-tree-row flex items-center justify-between pl-6 pr-2 h-7 rounded-md",
	  "csg_uikit_editor.h", 1835.0f, 148.0f, 228.0f, 28.0f,
	  CSG_EDITOR_EV_OPEN_FILE, ED_EV_CLICK_MASK }
};

/*
 * 4. Inline Diff surface (shared with @ui-chat inside 48rem = 768px message column).
 * Uses identical diff tokens, gutter, and header controls as DiffSurface so a diff
 * inside a chat message and a diff in the editor surface look and behave the same.
 */
static const csg_uikit_node_t k_inline_diff_nodes[] = {
	{ 800,   0, "div", "csg-inline-diff-card",
	  "csg-codeblock rounded-xl border border-card-border bg-card overflow-hidden",
	  NULL, 655.0f, 202.0f, 768.0f, 136.0f, 0, 0 },
	{ 801, 800, "div", "csg-inline-diff-hdr",
	  "min-h-7 flex items-center justify-between border-b border-border px-3 py-1",
	  NULL, 655.0f, 202.0f, 768.0f, 32.0f, 0, 0 },
	{ 802, 801, "span", "csg-inline-diff-lang",
	  "csg-lang-chip text-xs font-mono text-muted-foreground",
	  "diff", 667.0f, 209.0f, 36.0f, 18.0f, 0, 0 },
	{ 803, 801, "button", "csg-inline-diff-copy",
	  "csg-copy-btn text-xs text-secondary-foreground hover:text-foreground",
	  "Copy", 1368.0f, 207.0f, 44.0f, 22.0f,
	  CSG_EDITOR_EV_COPY_CODE, ED_EV_CLICK_MASK },
	{ 804, 800, "div", "csg-inline-diff-body",
	  "font-mono text-xs py-1 theme-dark",
	  NULL, 655.0f, 234.0f, 768.0f, 104.0f, 0, 0 },
	{ 805, 804, "div", "csg-inline-diff-del",
	  "code-line flex flex-nowrap bg-diffEditor-removedLineBackground px-2",
	  "- return 0;", 655.0f, 238.0f, 768.0f, 20.0f, 0, 0 },
	{ 806, 804, "div", "csg-inline-diff-add",
	  "code-line flex flex-nowrap bg-diffEditor-insertedLineBackground px-2",
	  "+ return csg_vdom_commit(v);", 655.0f, 258.0f, 768.0f, 20.0f, 0, 0 }
};

static const csg_uikit_surface_t k_diff_surface = {
	"EditorDiff",
	k_diff_surface_nodes,
	sizeof(k_diff_surface_nodes) / sizeof(k_diff_surface_nodes[0]),
	k_editor_tokens,
	sizeof(k_editor_tokens) / sizeof(k_editor_tokens[0]),
	k_editor_events,
	sizeof(k_editor_events) / sizeof(k_editor_events[0])
};

static const csg_uikit_surface_t k_code_surface = {
	"EditorCode",
	k_code_surface_nodes,
	sizeof(k_code_surface_nodes) / sizeof(k_code_surface_nodes[0]),
	k_editor_tokens,
	sizeof(k_editor_tokens) / sizeof(k_editor_tokens[0]),
	k_editor_events,
	sizeof(k_editor_events) / sizeof(k_editor_events[0])
};

static const csg_uikit_surface_t k_file_tree_surface = {
	"EditorFileTree",
	k_file_tree_nodes,
	sizeof(k_file_tree_nodes) / sizeof(k_file_tree_nodes[0]),
	k_editor_tokens,
	sizeof(k_editor_tokens) / sizeof(k_editor_tokens[0]),
	k_editor_events,
	sizeof(k_editor_events) / sizeof(k_editor_events[0])
};

static const csg_uikit_surface_t k_inline_diff_surface = {
	"EditorInlineDiff",
	k_inline_diff_nodes,
	sizeof(k_inline_diff_nodes) / sizeof(k_inline_diff_nodes[0]),
	k_editor_tokens,
	sizeof(k_editor_tokens) / sizeof(k_editor_tokens[0]),
	k_editor_events,
	sizeof(k_editor_events) / sizeof(k_editor_events[0])
};

const csg_uikit_surface_t *csg_uikit_editor_surface(void) {
	return &k_diff_surface;
}

const csg_uikit_surface_t *csg_uikit_editor_diff_surface(void) {
	return &k_diff_surface;
}

const csg_uikit_surface_t *csg_uikit_editor_code_surface(void) {
	return &k_code_surface;
}

const csg_uikit_surface_t *csg_uikit_editor_file_tree_surface(void) {
	return &k_file_tree_surface;
}

const csg_uikit_surface_t *csg_uikit_editor_inline_diff_surface(void) {
	return &k_inline_diff_surface;
}

const csg_uikit_surface_t *csg_uikit_editor_artifact_surface(void) {
	return &k_diff_surface;
}
