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
	/* Shell & card tokens (parity/css/custom_properties.json) */
	{ "--background",                             "#070708" },
	{ "--foreground",                             "#FFFFFF" },
	{ "--primary",                                "#2F71E3" },
	{ "--primary-foreground",                     "#FFFFFF" },
	{ "--error",                                  "#de5555" },
	{ "--warning",                                "#f3c949" },
	{ "--success",                                "#7aae66" },
	{ "--code-foreground",                        "color-mix(in oklab, #BCBDC6 65%, #2F71E3)" },
	{ "--secondary",                              "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",                   "#BCBDC6" },
	{ "--muted",                                  "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",                       "#87888F" },
	{ "--border",                                 "rgb(255 255 255 / 0.06)" },
	{ "--card",                                   "#131317" },
	{ "--card-border",                            "rgb(255 255 255 / 0.08)" },

	/* Editor & diff theme tokens (parity/reverse/bundles/main.js @2084103 Atom One Dark) */
	{ "--editor-diff-inserted-line-background",   "#1e863829" },
	{ "--editor-diff-inserted-text-background",   "#1e86383c" },
	{ "--editor-diff-removed-line-background",    "#ff00001f" },
	{ "--editor-diff-removed-text-background",    "#ff000034" },
	{ "--editor-line-number-foreground",          "#636D83" },
	{ "--editor-selection-background",            "#3E4451" },
	{ "--editor-find-match-background",           "#528BFF3D" },
	{ "--editor-font-family",                     "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace" },

	/* Dark syntax tokens (parity/css/stylesheets/jetbox.css .theme-dark) */
	{ "--syntax-default-fg",                      "#f8f8f2" },
	{ "--syntax-comment",                         "#8292a2" },
	{ "--syntax-punctuation",                     "#f8f8f2" },
	{ "--syntax-property",                        "#f92672" },
	{ "--syntax-deleted",                         "#f92672" },
	{ "--syntax-inserted",                        "#a6e22e" },
	{ "--syntax-number",                          "#ae81ff" },
	{ "--syntax-string",                          "#a6e22e" },
	{ "--syntax-keyword",                         "#66d9ef" },
	{ "--syntax-function",                        "#e6db74" },
	{ "--syntax-regex",                           "#fd971f" }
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
	{ CSG_EDITOR_EV_SELECT_DIFF_MODE,   "click", "editor.diff.select_mode" },
	{ CSG_EDITOR_EV_CODE_PREVIEW_MODE,  "click", "editor.code.preview_toggle" },
	{ CSG_EDITOR_EV_ARTIFACT_REVIEW,    "click", "editor.artifact.review_toggle" },
	{ CSG_EDITOR_EV_ARTIFACT_SUBMIT,    "click", "editor.artifact.review_submit" },
	{ CSG_EDITOR_EV_REVIEW_PLUGIN_SRC,  "click", "editor.review.plugin_source_caution" }
};

/*
 * 1. Diff Viewer surface (sidePanelV2/reviewTab + TurnDiff).
 *
 * Captured container rects (parity/dom/geometry.json):
 *   - id 500 (side panel root): 1829,  0, 628.8, 983.0 (geometry.json[888])
 *   - id 501 (tab strip):       1829,  0, 628.8,  40.0 (geometry.json[889])
 *   - id 502 (tab scroller):    1835,  4, 480.0,  32.0 (geometry.json[890] scroller slot)
 *   - id 506 (panel body):      1829, 40, 620.8, 935.0 (geometry.json[891])
 *
 * Inner toolbar, accordion, gutter, diff rows, and expansion banner classes
 * are taken verbatim from parity/reverse/bundles/main.js (@5620265 Wdc,
 * @5621563 YP, @5623715 dec, @5633900 wec, @9601369 QKa); inner rects are
 * DESIGN anchored inside geometry.json[891] (620.8 x 935).
 */
static const csg_uikit_node_t k_diff_surface_nodes[] = {
	/* Editor diff workbench container & tab strip (1829x983 live Chromium verified) */
	{ 500,   0, "section", "csg-editor-diff-panel",
	  "h-full w-full flex flex-col browser-hole-ancestor bg-background",
	  NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ 501, 500, "div", "csg-editor-tabstrip",
	  "agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5",
	  NULL, 0.0f, 0.0f, 1829.0f, 40.0f, 0, 0 },
	{ 502, 501, "div", "side-panel-tab-strip-scroller",
	  "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1",
	  NULL, 6.0f, 5.5f, 303.1f, 28.0f, 0, 0 },
	{ 503, 502, "button", "csg-tab-review",
	  "csg-aux-tab is-active inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-sm",
	  "Review", 6.0f, 5.5f, 135.5f, 28.0f,
	  CSG_EDITOR_EV_SELECT_TAB, ED_EV_CLICK_MASK },
	{ 504, 502, "button", "csg-tab-files",
	  "csg-aux-tab inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-sm",
	  "Files", 143.5f, 5.5f, 50.5f, 28.0f,
	  CSG_EDITOR_EV_SELECT_TAB, ED_EV_CLICK_MASK },
	{ 505, 502, "button", "csg-tab-file-0",
	  "csg-aux-tab inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-sm",
	  "csg_uikit.h", 196.0f, 5.5f, 113.1f, 28.0f,
	  CSG_EDITOR_EV_SELECT_TAB, ED_EV_CLICK_MASK },

	/* Editor diff body pane */
	{ 506, 500, "div", "csg-editor-diff-body",
	  "flex-grow basis-0 overflow-hidden flex flex-col rounded-xl bg-background",
	  NULL, 248.0f, 40.0f, 1581.0f, 943.0f, 0, 0 },

	/* Review toolbar (main.js @9601369: search, split/unified, whitespace, wrap, expand/collapse) */
	{ 507, 506, "div", "csg-diff-toolbar",
	  "csg-diff-toolbar shrink-0 flex items-center justify-between px-3 h-9 border-b",
	  NULL, 248.0f, 72.0f, 1581.0f, 36.0f, 0, 0 },
	{ 508, 507, "div", "csg-diff-summary",
	  "flex items-center gap-2 text-xs font-mono text-secondary-foreground",
	  "3 files changed +42 -8", 260.0f, 80.92f, 245.92f, 17.14f, 0, 0 },
	{ 509, 507, "div", "csg-diff-controls",
	  "flex items-center gap-1",
	  NULL, 1254.05f, 76.5f, 562.95f, 26.0f, 0, 0 },
	{ 510, 509, "button", "csg-diff-btn-split",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "Unified", 1367.94f, 76.5f, 62.28f, 26.0f,
	  CSG_EDITOR_EV_TOGGLE_SPLIT, ED_EV_CLICK_MASK },
	{ 511, 509, "button", "csg-diff-btn-ws",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "Ignore Whitespace", 1436.22f, 76.5f, 132.08f, 26.0f,
	  CSG_EDITOR_EV_TOGGLE_WHITESPACE, ED_EV_CLICK_MASK },
	{ 512, 509, "button", "csg-diff-btn-wrap",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "Word Wrap", 1574.3f, 76.5f, 85.89f, 26.0f,
	  CSG_EDITOR_EV_TOGGLE_WORD_WRAP, ED_EV_CLICK_MASK },
	{ 513, 509, "button", "csg-diff-btn-find",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "Search", 1666.19f, 76.5f, 61.23f, 26.0f,
	  CSG_EDITOR_EV_TOGGLE_FIND, ED_EV_CLICK_MASK },
	{ 514, 509, "button", "csg-diff-btn-expand",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "Expand All", 1733.42f, 76.5f, 83.58f, 26.0f,
	  CSG_EDITOR_EV_EXPAND_ALL_DIFFS, ED_EV_CLICK_MASK },

	/* Diff file accordion card (classes verbatim from main.js @5620265..5634200) */
	{ 515, 506, "div", "csg-diff-scroll",
	  "h-full overflow-y-auto outline-none w-full p-2 flex flex-col gap-3",
	  NULL, 248.0f, 108.0f, 1581.0f, 875.0f, 0, 0 },
	{ 516, 515, "article", "csg-diff-file-0",
	  "csg-diff-card rounded-xl border border-card-border bg-card overflow-hidden",
	  NULL, 260.0f, 120.0f, 1557.0f, 544.1f, 0, 0 },
	{ 517, 516, "header", "csg-diff-file-hdr-0",
	  "min-h-7 box-border flex items-center justify-between border-b border-border px-2.5 py-1",
	  NULL, 261.0f, 121.0f, 1555.0f, 35.0f, 0, 0 },
	{ 518, 517, "button", "csg-diff-file-toggle-0",
	  "flex items-center gap-2 text-sm font-medium text-foreground truncate",
	  "src/web/csg_uikit.h", 271.0f, 125.0f, 178.44f, 26.0f,
	  CSG_EDITOR_EV_TOGGLE_FILE_ACC, ED_EV_CLICK_MASK },
	{ 519, 517, "div", "csg-diff-file-meta-0",
	  "flex items-center gap-2 shrink-0",
	  NULL, 1660.77f, 125.0f, 145.23f, 26.0f, 0, 0 },
	{ 520, 519, "span", "csg-diff-lang-0",
	  "csg-lang-chip text-xs font-mono text-muted-foreground",
	  "c", 1708.78f, 128.0f, 7.16f, 20.0f, 0, 0 },
	{ 521, 519, "button", "csg-diff-copy-0",
	  "csg-copy-btn text-xs text-secondary-foreground hover:text-foreground",
	  "Copy code", 1784.0f, 125.0f, 22.0f, 26.0f,
	  CSG_EDITOR_EV_COPY_CODE, ED_EV_CLICK_MASK },

	/* Collapsed context expansion banner (verbatim structure from main.js @5633900 wec) */
	{ 522, 516, "div", "csg-diff-expand-0",
	  "relative py-0.5 flex items-center justify-center select-none bg-muted/20",
	  NULL, 261.0f, 156.0f, 1555.0f, 28.5f, 0, 0 },
	{ 523, 522, "button", "csg-diff-expand-all-0",
	  "relative border rounded-md bg-muted hover:bg-secondary px-2 py-0.5 text-xs",
	  "14 hidden lines", 923.17f, 159.0f, 117.03f, 22.5f,
	  CSG_EDITOR_EV_EXPAND_CONTEXT_ALL, ED_EV_CLICK_MASK },
	{ 524, 522, "button", "csg-diff-expand-top-0",
	  "relative border rounded-t-md bg-muted hover:bg-secondary px-1 py-0.5 text-xs",
	  "+10", 1044.2f, 159.0f, 52.81f, 22.5f,
	  CSG_EDITOR_EV_EXPAND_CONTEXT_TOP, ED_EV_CLICK_MASK },

	/* Context, Removed, and Added rows (verbatim classes from main.js @5620265, @5621563, @5623715) */
	{ 525, 516, "div", "csg-diff-row-ctx-0",
	  "code-line group flex flex-nowrap select-contain font-mono text-xs",
	  NULL, 261.0f, 184.5f, 1555.0f, 19.2f, 0, 0 },
	{ 526, 525, "span", "csg-gutter-ctx-0",
	  "text-editorLineNumber-foreground relative inline-flex justify-end pl-1 pr-[9px]",
	  "15", 261.0f, 184.5f, 27.4f, 19.2f, 0, 0 },
	{ 527, 525, "div", "csg-line-ctx-0",
	  "relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap line-content",
	  "typedef struct csg_uikit_node {", 288.4f, 184.5f, 1527.6f, 19.2f, 0, 0 },

	{ 528, 516, "div", "csg-diff-row-del-0",
	  "code-line group flex flex-nowrap select-contain font-mono text-xs",
	  NULL, 261.0f, 242.1f, 1555.0f, 19.2f, 0, 0 },
	{ 529, 528, "span", "csg-gutter-del-0",
	  "text-editorLineNumber-foreground relative inline-flex justify-end pl-1 pr-[9px]",
	  "16", 261.0f, 242.1f, 27.4f, 19.2f,
	  CSG_EDITOR_EV_ADD_LINE_COMMENT, ED_EV_CLICK_MASK },
	{ 530, 528, "div", "csg-line-del-0",
	  "relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap bg-diffEditor-removedLineBackground",
	  "    uint16_t id;", 288.4f, 242.1f, 1527.6f, 19.2f, 0, 0 },

	{ 531, 516, "div", "csg-diff-row-add-0",
	  "code-line group flex flex-nowrap select-contain font-mono text-xs",
	  NULL, 261.0f, 280.4f, 1555.0f, 19.2f, 0, 0 },
	{ 532, 531, "span", "csg-gutter-add-0",
	  "text-editorLineNumber-foreground relative inline-flex justify-end pl-1 pr-[9px]",
	  "16", 261.0f, 280.4f, 27.4f, 19.2f,
	  CSG_EDITOR_EV_ADD_LINE_COMMENT, ED_EV_CLICK_MASK },
	{ 533, 531, "div", "csg-line-add-0",
	  "relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap bg-diffEditor-insertedLineBackground",
	  "    uint16_t    id;", 288.4f, 280.4f, 1527.6f, 19.2f, 0, 0 },

	/* Stock main.js parity anchors (editor-diff-0002..0031) */
	{ 534, 532, "span", "diff-gutter-strip",
	  "csg-gutter-strip csg-gutter-strip--modified",
	  NULL, 285.39f, 279.94f, 3.0f, 20.19f, 0, 0 },
	{ 535, 519, "span", "diff-line-count",
	  "text-sm flex flex-row gap-1 whitespace-nowrap",
	  "+42 -8", 1660.77f, 130.0f, 40.02f, 16.0f, 0, 0 },
	{ 536, 508, "span", "diff-source-label",
	  "text-sm text-muted-foreground shrink-0",
	  "(Working Tree)", 418.8f, 81.48f, 87.13f, 16.0f, 0, 0 },
	{ 537, 509, "button", "diff-view-mode-trigger",
	  "csg-ed-toolbtn text-xs px-2 h-7 rounded-md",
	  "All Changes", 1254.05f, 76.5f, 107.89f, 26.0f,
	  CSG_EDITOR_EV_SELECT_DIFF_MODE, ED_EV_CLICK_MASK },
	{ 538, 509, "div", "diff-view-mode-option",
	  "csg-diff-mode-opt text-xs px-2 py-1",
	  "Working Tree", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_SELECT_DIFF_MODE, ED_EV_CLICK_MASK },
	{ 539, 538, "span", "diff-view-mode-detail",
	  "text-muted-foreground truncate",
	  "Uncommitted edits", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 540, 509, "div", "code-block-preview-toggle",
	  "flex items-center gap-1",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 541, 540, "button", "code-block-preview-button",
	  "csg-ed-toolbtn text-xs",
	  "Preview", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_CODE_PREVIEW_MODE, ED_EV_CLICK_MASK },
	{ 542, 540, "button", "code-block-raw-button",
	  "csg-ed-toolbtn text-xs",
	  "Raw", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_CODE_PREVIEW_MODE, ED_EV_CLICK_MASK },
	{ 543, 500, "input", "file-tree-filter-input",
	  "csg-file-tree-filter",
	  NULL, 8.0f, 48.0f, 231.0f, 28.0f,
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
	  NULL, 28.0f, 125.0f, 16.0f, 16.0f, 0, 0 },
	{ 548, 500, "span", "file-tree-vcs-dot",
	  "h-2 w-2 shrink-0 rounded-full bg-amber-500",
	  NULL, 214.39f, 128.98f, 8.0f, 8.0f, 0, 0 },
	{ 549, 500, "div", "file-tree-paused-notice",
	  "p-2 shrink-0 text-xs text-muted-foreground",
	  "Workspace watcher paused", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 550, 506, "div", "review-changes-loading",
	  "flex items-center justify-center h-full w-full bg-background",
	  "Loading changes...", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 551, 506, "button", "review-plugin-source-caution",
	  "csg-ed-toolbtn text-xs",
	  "Review plugin source", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_REVIEW_PLUGIN_SRC, ED_EV_CLICK_MASK },
	{ 552, 515, "div", "artifact-view",
	  "flex flex-col relative",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 553, 552, "div", "artifact-editor-header",
	  "bg-inherit w-full border-b border-border shrink-0 pl-4 p-2",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 554, 552, "div", "artifact-card",
	  "border p-2 my-0.5 rounded-xl flex flex-col gap-1 items-start",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 555, 554, "div", "artifact-card-header",
	  "flex flex-col gap-1 items-start w-full",
	  "Artifact", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 556, 554, "button", "artifact-card-split-button",
	  "csg-ed-toolbtn text-xs",
	  "Open", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_OPEN_FILE, ED_EV_CLICK_MASK },
	{ 557, 554, "button", "artifact-card-url-split-button",
	  "csg-ed-toolbtn text-xs",
	  "Open URL", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_OPEN_FILE, ED_EV_CLICK_MASK },
	{ 558, 552, "div", "artifact-loading-spinner",
	  "flex items-center justify-center",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 559, 552, "div", "artifact-pdf-view",
	  "relative h-full w-full",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 560, 552, "button", "artifact-review-trigger",
	  "csg-ed-toolbtn text-xs",
	  "Review", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_ARTIFACT_REVIEW, ED_EV_CLICK_MASK },
	{ 561, 552, "div", "artifact-review-popup",
	  "flex flex-col gap-2 border rounded-xl p-3",
	  NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 562, 561, "button", "artifact-review-submit",
	  "csg-ed-toolbtn text-xs",
	  "Submit Review", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_EDITOR_EV_ARTIFACT_SUBMIT, ED_EV_CLICK_MASK },
	{ 563, 552, "div", "artifact-update-notice",
	  "text-xs text-muted-foreground",
	  "Artifact updated", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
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
