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

/*
 * Pure-C11 zero-malloc binary VDOM patch emitter.
 * Zero libc imports (no malloc/snprintf/strcmp/strlen) so wasm32-wasi links
 * cleanly with zero runtime dependencies.
 */

static uint8_t g_editor_patch_buf[CSG_EDITOR_DEFAULT_PATCH_CAP];

typedef struct ed_patch_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t pos;
	bool     overflow;
} ed_patch_writer_t;

static size_t ed_strlen(const char *s) {
	size_t n = 0u;
	if (!s) return 0u;
	while (s[n] != '\0') n++;
	return n;
}

static bool ed_streq(const char *a, const char *b) {
	size_t i = 0u;
	if (!a || !b) return a == b;
	while (a[i] != '\0' && b[i] != '\0') {
		if (a[i] != b[i]) return false;
		i++;
	}
	return a[i] == b[i];
}

static char ed_ascii_lower(char c) {
	if (c >= 'A' && c <= 'Z') return (char)(c + ('a' - 'A'));
	return c;
}

static bool ed_contains_ci(const char *haystack, const char *needle) {
	size_t hlen, nlen, i, j;
	if (!needle || needle[0] == '\0') return true;
	if (!haystack) return false;
	hlen = ed_strlen(haystack);
	nlen = ed_strlen(needle);
	if (nlen > hlen) return false;
	for (i = 0u; i <= hlen - nlen; i++) {
		bool ok = true;
		for (j = 0u; j < nlen; j++) {
			if (ed_ascii_lower(haystack[i + j]) != ed_ascii_lower(needle[j])) {
				ok = false;
				break;
			}
		}
		if (ok) return true;
	}
	return false;
}

static const char *ed_basename(const char *path) {
	const char *last = path ? path : "";
	size_t i = 0u;
	if (!path) return "";
	while (path[i] != '\0') {
		if (path[i] == '/') last = &path[i + 1u];
		i++;
	}
	return last;
}

static bool ed_is_trimmed_empty(const char *s) {
	size_t i = 0u;
	if (!s) return true;
	while (s[i] != '\0') {
		if (s[i] != ' ' && s[i] != '\t' && s[i] != '\r' && s[i] != '\n') return false;
		i++;
	}
	return true;
}

static bool ed_filter_invalid(const char *s) {
	size_t i = 0u;
	bool saw_open = false;
	bool saw_close = false;
	if (!s) return false;
	while (s[i] == ' ' || s[i] == '\t') i++;
	if (s[i] != '[') return false;
	saw_open = true;
	while (s[i] != '\0') {
		if (s[i] == ']') {
			saw_close = true;
			break;
		}
		i++;
	}
	return saw_open && !saw_close;
}

static uint32_t ed_fmt_u32(uint32_t val, char *dst, uint32_t cap) {
	char tmp[16];
	uint32_t n = 0u;
	uint32_t i;
	if (!dst || cap < 2u) return 0u;
	if (val == 0u) {
		dst[0] = '0';
		dst[1] = '\0';
		return 1u;
	}
	while (val > 0u && n < (uint32_t)sizeof(tmp)) {
		tmp[n++] = (char)('0' + (val % 10u));
		val /= 10u;
	}
	if (n + 1u > cap) return 0u;
	for (i = 0u; i < n; i++) dst[i] = tmp[n - 1u - i];
	dst[n] = '\0';
	return n;
}

static size_t ed_str_append(char *dst, size_t cap, size_t pos, const char *src) {
	size_t i = 0u;
	if (!dst || !src || pos >= cap) return pos;
	while (src[i] != '\0' && pos + 1u < cap) {
		dst[pos++] = src[i++];
	}
	dst[pos] = '\0';
	return pos;
}

static void ed_pw_init(ed_patch_writer_t *w, uint8_t *buf, uint32_t cap) {
	w->buf = buf;
	w->cap = cap;
	w->pos = 0u;
	w->overflow = (buf == NULL || cap == 0u);
}

static void ed_pw_u8(ed_patch_writer_t *w, uint8_t v) {
	if (w->overflow || w->pos + 1u > w->cap) {
		w->overflow = true;
		return;
	}
	w->buf[w->pos++] = v;
}

static void ed_pw_u16_be(ed_patch_writer_t *w, uint16_t v) {
	if (w->overflow || w->pos + 2u > w->cap) {
		w->overflow = true;
		return;
	}
	w->buf[w->pos++] = (uint8_t)((v >> 8) & 0xFFu);
	w->buf[w->pos++] = (uint8_t)(v & 0xFFu);
}

static void ed_pw_bytes(ed_patch_writer_t *w, const void *src, uint32_t len) {
	const uint8_t *p = (const uint8_t *)src;
	uint32_t i;
	if (len == 0u) return;
	if (w->overflow || !p || w->pos + len > w->cap) {
		w->overflow = true;
		return;
	}
	for (i = 0u; i < len; i++) w->buf[w->pos + i] = p[i];
	w->pos += len;
}

static void ed_op_clear(ed_patch_writer_t *w) {
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_CLEAR_ROOT);
}

static void ed_op_elem(ed_patch_writer_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = ed_strlen(tag);
	if (tlen == 0u || tlen > 255u) {
		w->overflow = true;
		return;
	}
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_CREATE_ELEM);
	ed_pw_u16_be(w, id);
	ed_pw_u16_be(w, parent_id);
	ed_pw_u8(w, (uint8_t)tlen);
	ed_pw_bytes(w, tag, (uint32_t)tlen);
}

static void ed_op_text(ed_patch_writer_t *w, uint16_t id, const char *text) {
	size_t len = ed_strlen(text);
	if (!text) return;
	if (len > 65535u) {
		w->overflow = true;
		return;
	}
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_SET_TEXT);
	ed_pw_u16_be(w, id);
	ed_pw_u16_be(w, (uint16_t)len);
	ed_pw_bytes(w, text, (uint32_t)len);
}

static void ed_op_attr(ed_patch_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = ed_strlen(key);
	size_t vlen = ed_strlen(val);
	if (!key || klen == 0u || klen > 255u || vlen > 65535u) {
		w->overflow = true;
		return;
	}
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_SET_ATTR);
	ed_pw_u16_be(w, id);
	ed_pw_u8(w, (uint8_t)klen);
	ed_pw_bytes(w, key, (uint32_t)klen);
	ed_pw_u16_be(w, (uint16_t)vlen);
	if (vlen > 0u) ed_pw_bytes(w, val, (uint32_t)vlen);
}

static void ed_op_style(ed_patch_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = ed_strlen(prop);
	size_t vlen = ed_strlen(val);
	if (!prop || plen == 0u || plen > 255u || vlen > 255u) {
		w->overflow = true;
		return;
	}
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_SET_STYLE);
	ed_pw_u16_be(w, id);
	ed_pw_u8(w, (uint8_t)plen);
	ed_pw_bytes(w, prop, (uint32_t)plen);
	ed_pw_u8(w, (uint8_t)vlen);
	if (vlen > 0u) ed_pw_bytes(w, val, (uint32_t)vlen);
}

static void ed_op_svg(ed_patch_writer_t *w, uint16_t id, const char *markup) {
	size_t len = ed_strlen(markup);
	if (!markup || len == 0u || len > 65535u) {
		w->overflow = true;
		return;
	}
	ed_pw_u8(w, (uint8_t)CSG_ED_OP_SET_SVG);
	ed_pw_u16_be(w, id);
	ed_pw_u16_be(w, (uint16_t)len);
	ed_pw_bytes(w, markup, (uint32_t)len);
}

/* Verbatim Material Symbols SVG paths shared 1:1 with web/ui/editor/editor_renderer.js */
static const char k_glyph_chevron_right[] =
	"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z";
static const char k_glyph_arrow_down[] =
	"M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z";
static const char k_glyph_arrow_up[] =
	"M480-541.85l-184,184L253.85-400L480-626.15L706.15-400L664-357.85l-184-184Z";
static const char k_glyph_close[] =
	"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z";
static const char k_glyph_folder[] =
	"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z";
static const char k_glyph_draft[] =
	"M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z";
static const char k_glyph_copy[] =
	"M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z";
static const char k_glyph_search[] =
	"M100-220.77v-60H491.15v60H100Zm0-195.77v-60H289.23v60H100Zm0-195.77v-60H289.23v60H100ZM817.85-220L663.08-373.62Q640.23-357 613.27-348.31t-54.81,8.69q-75.18,0-128.17-52.54T377.31-519.81t53.01-127.65T558.55-700t128.14,52.54T739.61-520q0,27.85-8.69,54.81t-25.69,49.42L860-262.15L817.85-220ZM558.46-399.62q50.48,0 85.82-35t35.34-85.19T644.28-605t-85.82-35t-85.82,35t-35.34,85.19t35.34,85.19t85.82,35Z";
static const char k_glyph_splitscreen[] =
	"M212.31-527.31q-30.31,0-51.31-21t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v148.08q0,30.31-21,51.31t-51.31,21H212.31Zm0-60H747.69q5.39,0 8.85-3.46t3.46-8.85V-747.69q0-5.39-3.46-8.85T747.69-760H212.31q-5.39,0-8.85,3.46T200-747.69v148.08q0,5.39 3.46,8.85t8.85,3.46Zm0,447.31Q182-140 161-161t-21-51.31V-360q0-30.31 21-51.31t51.31-21H747.69q30.31,0 51.31,21T820-360v147.69Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q5.39,0 8.85-3.46t3.46-8.85V-360q0-5.39-3.46-8.85t-8.85-3.46H212.31q-5.39,0-8.85,3.46T200-360v147.69q0,5.39 3.46,8.85t8.85,3.46ZM200-587.31q0,0 0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v148.08q0,5.39 0,8.85t0,3.46ZM200-200q0,0 0-3.46t0-8.85V-360q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v147.69q0,5.39 0,8.85t0,3.46Z";
static const char k_glyph_view_col2[] =
	"M600-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31T600-820H735.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H600ZM587.69-747.69v535.38q0,4.62 3.85,8.46T600-200H735.38q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T735.38-760H600q-4.62,0-8.46,3.85t-3.85,8.46ZM224.62-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31t51.31-21H360q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31T360-140H224.62ZM212.31-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H360q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T360-760H224.62q-4.62,0-8.46,3.85t-3.85,8.46ZM747.69-760q0,0-3.46,0t-8.85,0H600q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H735.38q5.39,0 8.85,0t3.46,0Zm-375.38,0q0,0-3.46,0T360-760H224.62q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H360q5.39,0 8.85,0t3.46,0Z";
static const char k_glyph_space_bar[] =
	"M180-380V-600h60v160H720V-600h60v220H180Z";
static const char k_glyph_expand_all[] =
	"M480-93.85L253.85-320l42.77-42.77L480-180.15L663.38-362.77L706.15-320L480-93.85Zm-182.77-504L253.85-640L480-866.15L706.15-640l-43.38,42.15L480-779.85l-182.77,182Z";
static const char k_glyph_collapse_all[] =
	"M296-93.85L253.85-136L480-362.15L706.15-136L664-93.85l-184-184l-184,184Zm184-504L253.85-824L296-866.15l184,184l184-184L706.15-824L480-597.85Z";
static const char k_glyph_add_comment[] =
	"M450-410h60V-530H630v-60H510V-710H450v120H330v60H450v120ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z";
static const char k_glyph_progress[] =
	"M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z";

static void ed_emit_svg_glyph(ed_patch_writer_t *w, uint16_t id, uint16_t parent_id,
                              uint32_t size, const char *path_d, const char *extra_cls) {
	char sz_buf[16];
	char markup[2048];
	size_t p = 0u;
	ed_fmt_u32(size, sz_buf, (uint32_t)sizeof(sz_buf));
	p = ed_str_append(markup, sizeof(markup), p,
	                  "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"");
	p = ed_str_append(markup, sizeof(markup), p, sz_buf);
	p = ed_str_append(markup, sizeof(markup), p, "\" height=\"");
	p = ed_str_append(markup, sizeof(markup), p, sz_buf);
	p = ed_str_append(markup, sizeof(markup), p,
	                  "\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0");
	if (extra_cls && extra_cls[0] != '\0') {
		p = ed_str_append(markup, sizeof(markup), p, " ");
		p = ed_str_append(markup, sizeof(markup), p, extra_cls);
	}
	p = ed_str_append(markup, sizeof(markup), p, "\"><path d=\"");
	p = ed_str_append(markup, sizeof(markup), p, path_d);
	(void)ed_str_append(markup, sizeof(markup), p, "\"></path></svg>");
	ed_op_elem(w, id, parent_id, "svg");
	ed_op_svg(w, id, markup);
}

static const csg_uikit_surface_t *ed_surface_for_kind(csg_editor_view_kind_t kind) {
	switch (kind) {
	case CSG_EDITOR_VIEW_CODE:
		return &k_code_surface;
	case CSG_EDITOR_VIEW_FILE_TREE:
		return &k_file_tree_surface;
	case CSG_EDITOR_VIEW_INLINE_DIFF:
		return &k_inline_diff_surface;
	case CSG_EDITOR_VIEW_ARTIFACT:
	case CSG_EDITOR_VIEW_DIFF:
	default:
		return &k_diff_surface;
	}
}

uint32_t csg_uikit_editor_wasm_abi_version(void) {
	return CSG_EDITOR_WASM_ABI_VERSION;
}

uint16_t csg_uikit_editor_action_event_id(const char *action_name) {
	size_t i;
	size_t n = sizeof(k_editor_events) / sizeof(k_editor_events[0]);
	if (!action_name) return 0u;
	for (i = 0u; i < n; i++) {
		if (ed_streq(k_editor_events[i].action_name, action_name)) {
			return k_editor_events[i].event_id;
		}
	}
	return 0u;
}

static uint16_t ed_lookup_node_event(const csg_uikit_surface_t *s, uint16_t node_id, uint8_t event_mask) {
	size_t i;
	for (i = 0u; i < s->node_count; i++) {
		const csg_uikit_node_t *n = &s->nodes[i];
		if (n->id == node_id && (n->event_mask & event_mask) != 0u) {
			return n->event_id;
		}
	}
	return 0u;
}

uint16_t csg_uikit_editor_dispatch_event(uint16_t node_id, uint8_t event_mask) {
	uint16_t ev = ed_lookup_node_event(&k_diff_surface, node_id, event_mask);
	if (ev != 0u) return ev;
	ev = ed_lookup_node_event(&k_code_surface, node_id, event_mask);
	if (ev != 0u) return ev;
	ev = ed_lookup_node_event(&k_file_tree_surface, node_id, event_mask);
	if (ev != 0u) return ev;
	return ed_lookup_node_event(&k_inline_diff_surface, node_id, event_mask);
}

uint32_t csg_uikit_editor_emit_surface_patch(csg_editor_view_kind_t kind,
                                             uint8_t *out_buf,
                                             uint32_t out_cap) {
	const csg_uikit_surface_t *s = ed_surface_for_kind(kind);
	ed_patch_writer_t w;
	size_t i;
	ed_pw_init(&w, out_buf, out_cap);
	if (w.overflow) return 0u;

	ed_op_clear(&w);
	for (i = 0u; i < s->node_count; i++) {
		const csg_uikit_node_t *n = &s->nodes[i];
		ed_op_elem(&w, n->id, n->parent_id, n->tag);
		if (n->dom_id && n->dom_id[0] != '\0') {
			ed_op_attr(&w, n->id, "data-testid", n->dom_id);
			ed_op_attr(&w, n->id, "id", n->dom_id);
		}
		if (n->classes && n->classes[0] != '\0') {
			ed_op_attr(&w, n->id, "class", n->classes);
		}
		if (n->text && n->text[0] != '\0') {
			ed_op_text(&w, n->id, n->text);
		}
		if (n->event_id != 0u) {
			size_t ei;
			size_t en = sizeof(k_editor_events) / sizeof(k_editor_events[0]);
			for (ei = 0u; ei < en; ei++) {
				if (k_editor_events[ei].event_id == n->event_id) {
					ed_op_attr(&w, n->id, "data-action", k_editor_events[ei].action_name);
					break;
				}
			}
		}
	}
	return w.overflow ? 0u : w.pos;
}

uint32_t csg_uikit_editor_emit_shell_patch(const csg_editor_render_state_t *state,
                                           uint8_t *out_buf,
                                           uint32_t out_cap) {
	ed_patch_writer_t w;
	const char *route;
	const char *active_tab;
	const char *diff_mode;
	const char *tree_filter;
	const char *find_query;
	bool is_review_like;
	bool filter_err;
	uint32_t total_add = 0u;
	uint32_t total_del = 0u;
	uint16_t matched = 0u;
	uint16_t next_id = 1000u;
	uint16_t root_id, strip_id, scroller_id, body_id, aside_id, fwrap_id, fbox_id;
	uint16_t finput_id, tree_id, right_id, bcwrap_id, bcnav_id, bcrow_id;
	uint16_t i;
	uint16_t fcount;
	uint16_t tcount;
	char num_buf[24];
	char plus_buf[28];
	char minus_buf[28];
	char files_lbl[48];

	if (!state) return 0u;
	ed_pw_init(&w, out_buf, out_cap);
	if (w.overflow) return 0u;

	route = state->route ? state->route : "/files";
	active_tab = state->active_tab ? state->active_tab : "review";
	diff_mode = state->diff_view_mode ? state->diff_view_mode : "working-tree";
	tree_filter = state->tree_filter ? state->tree_filter : "";
	find_query = state->find_query ? state->find_query : "";
	is_review_like = ed_streq(active_tab, "review") || ed_streq(active_tab, "files");
	filter_err = ed_filter_invalid(tree_filter);

	fcount = state->file_count > CSG_EDITOR_MAX_FILES ? CSG_EDITOR_MAX_FILES : state->file_count;
	tcount = state->open_tab_count > CSG_EDITOR_MAX_OPEN_TABS ? CSG_EDITOR_MAX_OPEN_TABS : state->open_tab_count;

	for (i = 0u; i < fcount; i++) {
		total_add += state->files[i].additions;
		total_del += state->files[i].deletions;
		if (!filter_err && (ed_is_trimmed_empty(tree_filter) || ed_contains_ci(state->files[i].uri, tree_filter))) {
			matched++;
		}
	}

	ed_op_clear(&w);

	root_id = next_id++;
	ed_op_elem(&w, root_id, 0u, "div");
	ed_op_attr(&w, root_id, "class", "h-full w-full flex flex-col browser-hole-ancestor");
	ed_op_attr(&w, root_id, "data-side-panel-focus-scope", "true");
	ed_op_attr(&w, root_id, "data-route", route);

	/* 1. Side panel tab strip */
	strip_id = next_id++;
	ed_op_elem(&w, strip_id, root_id, "div");
	ed_op_attr(&w, strip_id, "data-side-panel-strip", "true");
	ed_op_attr(&w, strip_id, "class", "agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5");
	ed_op_attr(&w, strip_id, "data-active-tab-id", active_tab);
	ed_op_style(&w, strip_id, "height", "40px");
	ed_op_style(&w, strip_id, "padding-top", "0px");
	ed_op_style(&w, strip_id, "--strip-top-padding", "0px");
	ed_op_style(&w, strip_id, "--strip-row-height", "40px");

	scroller_id = next_id++;
	ed_op_elem(&w, scroller_id, strip_id, "div");
	ed_op_attr(&w, scroller_id, "data-testid", "side-panel-tab-strip-scroller");
	ed_op_attr(&w, scroller_id, "class", "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1");
	ed_op_style(&w, scroller_id, "scrollbar-width", "none");
	ed_op_style(&w, scroller_id, "overscroll-behavior-y", "none");

	for (i = 0u; i < tcount; i++) {
		const char *tid = state->open_tabs[i] ? state->open_tabs[i] : "";
		bool is_active = ed_streq(active_tab, tid);
		bool is_file = !ed_streq(tid, "review") && !ed_streq(tid, "files");
		const char *lbl = ed_streq(tid, "review") ? "Review" : (ed_streq(tid, "files") ? "Files" : ed_basename(tid));
		const char *glyph = ed_streq(tid, "review") ? k_glyph_splitscreen : (ed_streq(tid, "files") ? k_glyph_folder : k_glyph_draft);
		uint16_t outer_id = next_id++;
		uint16_t btn_id = next_id++;
		uint16_t icon_wrap = next_id++;
		uint16_t icon_id = next_id++;
		uint16_t title_id = next_id++;

		ed_op_elem(&w, outer_id, scroller_id, "div");
		ed_op_attr(&w, outer_id, "class",
		           is_active
		               ? "agy-aux-tab group relative flex shrink-0 max-w-full items-center overflow-hidden rounded-lg min-w-12 bg-secondary text-foreground"
		               : "agy-aux-tab group relative flex shrink-0 max-w-full items-center overflow-hidden rounded-lg min-w-12 bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground");

		ed_op_elem(&w, btn_id, outer_id, "button");
		ed_op_attr(&w, btn_id, "type", "button");
		ed_op_attr(&w, btn_id, "data-tab-id", tid);
		ed_op_attr(&w, btn_id, "data-action", "editor.tab.select");
		ed_op_attr(&w, btn_id, "data-tab", tid);
		if (is_active) ed_op_attr(&w, btn_id, "aria-current", "page");
		ed_op_attr(&w, btn_id, "class",
		           is_file
		               ? "flex min-w-0 cursor-pointer items-center border-none bg-transparent py-1 text-left text-inherit outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary grow gap-1 pl-1.5 pr-0.5"
		               : "flex min-w-0 cursor-pointer items-center border-none bg-transparent py-1 text-left text-inherit outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary grow gap-1 pl-1.5 pr-2");

		ed_op_elem(&w, icon_wrap, btn_id, "div");
		ed_op_attr(&w, icon_wrap, "class", "relative flex shrink-0 items-center justify-center w-4 h-4");
		ed_emit_svg_glyph(&w, icon_id, icon_wrap, 16u, glyph, NULL);

		ed_op_elem(&w, title_id, btn_id, "div");
		ed_op_attr(&w, title_id, "class", "agy-aux-tab-title min-w-0 whitespace-nowrap truncate grow");
		ed_op_text(&w, title_id, lbl);

		if (is_file) {
			uint16_t close_id = next_id++;
			uint16_t close_svg = next_id++;
			ed_op_elem(&w, close_id, outer_id, "button");
			ed_op_attr(&w, close_id, "type", "button");
			ed_op_attr(&w, close_id, "class", "agy-hover-actions flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-secondary border-none bg-transparent cursor-pointer");
			ed_op_attr(&w, close_id, "aria-label", "Close");
			ed_op_attr(&w, close_id, "data-action", "editor.tab.close");
			ed_op_attr(&w, close_id, "data-tab", tid);
			ed_emit_svg_glyph(&w, close_svg, close_id, 12u, k_glyph_close, NULL);
		}
	}

	/* 2. Body split: left file tree aside + right content column */
	body_id = next_id++;
	ed_op_elem(&w, body_id, root_id, "div");
	ed_op_attr(&w, body_id, "class", "flex-1 min-h-0 flex");

	aside_id = next_id++;
	ed_op_elem(&w, aside_id, body_id, "aside");
	ed_op_attr(&w, aside_id, "class", "w-60 shrink-0 border-r border-border flex flex-col min-h-0");

	fwrap_id = next_id++;
	ed_op_elem(&w, fwrap_id, aside_id, "div");
	ed_op_attr(&w, fwrap_id, "class", "p-2 border-b border-border");

	fbox_id = next_id++;
	ed_op_elem(&w, fbox_id, fwrap_id, "div");
	ed_op_attr(&w, fbox_id, "class", "flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-1 focus-within:border-ring");

	ed_emit_svg_glyph(&w, next_id++, fbox_id, 14u, k_glyph_search, NULL);

	finput_id = next_id++;
	ed_op_elem(&w, finput_id, fbox_id, "input");
	ed_op_attr(&w, finput_id, "data-testid", "file-tree-filter-input");
	ed_op_attr(&w, finput_id, "aria-label", "Filter files");
	ed_op_attr(&w, finput_id, "class", "flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none border-none");
	ed_op_attr(&w, finput_id, "data-action", "editor.tree.filter");
	ed_op_attr(&w, finput_id, "type", "text");
	ed_op_attr(&w, finput_id, "placeholder", "Filter files...");
	ed_op_attr(&w, finput_id, "value", tree_filter);

	if (tree_filter[0] != '\0') {
		uint16_t clr_id = next_id++;
		ed_op_elem(&w, clr_id, fbox_id, "button");
		ed_op_attr(&w, clr_id, "type", "button");
		ed_op_attr(&w, clr_id, "data-testid", "file-tree-filter-clear");
		ed_op_attr(&w, clr_id, "aria-label", "Clear filter");
		ed_op_attr(&w, clr_id, "title", "Clear filter");
		ed_op_attr(&w, clr_id, "class", "flex items-center justify-center rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer border-none bg-transparent");
		ed_op_attr(&w, clr_id, "data-action", "editor.tree.clear_filter");
		ed_emit_svg_glyph(&w, next_id++, clr_id, 14u, k_glyph_close, NULL);
	}

	if (filter_err) {
		uint16_t err_id = next_id++;
		ed_op_elem(&w, err_id, aside_id, "div");
		ed_op_attr(&w, err_id, "data-testid", "file-tree-filter-error");
		ed_op_attr(&w, err_id, "role", "status");
		ed_op_attr(&w, err_id, "class", "px-1 pt-2 pb-0.5 text-xs text-muted-foreground");
		ed_op_text(&w, err_id, "Invalid filter pattern");
	} else if (matched == 0u) {
		uint16_t empty_id = next_id++;
		ed_op_elem(&w, empty_id, aside_id, "div");
		ed_op_attr(&w, empty_id, "data-testid", "file-tree-filter-empty");
		ed_op_attr(&w, empty_id, "role", "status");
		ed_op_attr(&w, empty_id, "class", "px-1 pt-2 pb-0.5 text-sm text-muted-foreground");
		ed_op_text(&w, empty_id, "Empty directory");
	}

	if (state->tree_paused) {
		uint16_t paused_id = next_id++;
		ed_op_elem(&w, paused_id, aside_id, "div");
		ed_op_attr(&w, paused_id, "data-testid", "file-tree-paused-notice");
		ed_op_attr(&w, paused_id, "class", "p-2 shrink-0 text-xs text-muted-foreground");
		ed_op_text(&w, paused_id, "Resume it to browse workspace files.");
	}

	tree_id = next_id++;
	ed_op_elem(&w, tree_id, aside_id, "div");
	ed_op_attr(&w, tree_id, "class", "group/tree flex-1 min-h-0 overflow-y-auto p-1.5");
	ed_op_attr(&w, tree_id, "data-csg-editor-tree-slot", "true");

	for (i = 0u; i < fcount; i++) {
		const csg_editor_file_summary_t *f = &state->files[i];
		const char *uri = f->uri ? f->uri : "";
		char status_str[2];
		const char *dot_cls;
		const char *vcs_title;
		uint16_t row_id, inner_id, ic_id, name_id, dot_id;

		if (filter_err || (!ed_is_trimmed_empty(tree_filter) && !ed_contains_ci(uri, tree_filter))) {
			continue;
		}
		status_str[0] = f->status ? f->status : 'M';
		status_str[1] = '\0';
		dot_cls = (f->status == 'A') ? "h-2 w-2 shrink-0 rounded-full bg-emerald-500"
		        : (f->status == 'D') ? "h-2 w-2 shrink-0 rounded-full bg-rose-500"
		        : (f->status == 'U') ? "h-2 w-2 shrink-0 rounded-full bg-teal-400"
		                             : "h-2 w-2 shrink-0 rounded-full bg-amber-500";
		vcs_title = (f->status == 'A') ? "Added"
		          : (f->status == 'D') ? "Deleted"
		          : (f->status == 'U') ? "Untracked"
		                               : "Modified";

		row_id = next_id++;
		ed_op_elem(&w, row_id, tree_id, "button");
		ed_op_attr(&w, row_id, "type", "button");
		ed_op_attr(&w, row_id, "class",
		           (f->active || ed_streq(active_tab, uri))
		               ? "w-full flex items-stretch text-left border-0 p-0 cursor-pointer text-sm rounded bg-secondary text-foreground"
		               : "w-full flex items-stretch text-left border-0 p-0 cursor-pointer text-sm rounded bg-transparent text-secondary-foreground hover:text-foreground hover:bg-muted/60");
		ed_op_attr(&w, row_id, "data-action", "editor.tree.open_file");
		ed_op_attr(&w, row_id, "data-uri", uri);

		inner_id = next_id++;
		ed_op_elem(&w, inner_id, row_id, "div");
		ed_op_attr(&w, inner_id, "class", "flex items-center gap-1.5 py-1 pl-2 pr-2 flex-grow min-w-0");

		ic_id = next_id++;
		ed_op_elem(&w, ic_id, inner_id, "div");
		ed_op_attr(&w, ic_id, "data-testid", "file-tree-node-icon");
		ed_op_attr(&w, ic_id, "class", "shrink-0 h-4 w-4 flex items-center justify-center");
		ed_emit_svg_glyph(&w, next_id++, ic_id, 16u, k_glyph_draft, NULL);

		name_id = next_id++;
		ed_op_elem(&w, name_id, inner_id, "div");
		ed_op_attr(&w, name_id, "class", "whitespace-nowrap truncate flex-grow min-w-0");
		ed_op_text(&w, name_id, ed_basename(uri));

		dot_id = next_id++;
		ed_op_elem(&w, dot_id, inner_id, "span");
		ed_op_attr(&w, dot_id, "data-testid", "file-tree-vcs-dot");
		ed_op_attr(&w, dot_id, "data-vcs-status", status_str);
		ed_op_attr(&w, dot_id, "title", vcs_title);
		ed_op_attr(&w, dot_id, "aria-label", vcs_title);
		ed_op_attr(&w, dot_id, "class", dot_cls);
	}

	/* 3. Right pane: breadcrumb + toolbar/find/scroll host */
	right_id = next_id++;
	ed_op_elem(&w, right_id, body_id, "div");
	ed_op_attr(&w, right_id, "class", "flex-1 min-w-0 flex flex-col min-h-0");

	bcwrap_id = next_id++;
	ed_op_elem(&w, bcwrap_id, right_id, "div");
	ed_op_attr(&w, bcwrap_id, "class", "flex items-center px-3 py-1 border-b border-border shrink-0");

	bcnav_id = next_id++;
	ed_op_elem(&w, bcnav_id, bcwrap_id, "nav");
	ed_op_attr(&w, bcnav_id, "aria-label", "File path breadcrumbs");
	ed_op_attr(&w, bcnav_id, "class", "flex-1 min-w-0");

	bcrow_id = next_id++;
	ed_op_elem(&w, bcrow_id, bcnav_id, "div");
	ed_op_attr(&w, bcrow_id, "class", "flex items-center overflow-x-auto scrollbar-none gap-0.5 py-0.5");

	{
		uint16_t bc_item = next_id++;
		uint16_t bc_btn = next_id++;
		uint16_t bc_ic = next_id++;
		const char *bc_lbl = ed_streq(active_tab, "review") ? "Review"
		                   : (ed_streq(active_tab, "files") ? "Files" : ed_basename(active_tab));
		const char *bc_glyph = ed_streq(active_tab, "review") ? k_glyph_splitscreen
		                     : (ed_streq(active_tab, "files") ? k_glyph_folder : k_glyph_draft);
		ed_op_elem(&w, bc_item, bcrow_id, "div");
		ed_op_attr(&w, bc_item, "class", "flex items-center gap-1 shrink-0");
		ed_op_attr(&w, bc_item, "data-uri", active_tab);
		ed_op_elem(&w, bc_btn, bc_item, "button");
		ed_op_attr(&w, bc_btn, "type", "button");
		ed_op_attr(&w, bc_btn, "class", "flex items-center gap-1 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring rounded px-0.5 whitespace-nowrap font-normal bg-transparent border-0 cursor-pointer text-foreground hover:text-foreground");
		ed_op_attr(&w, bc_btn, "data-action", "editor.breadcrumb.navigate");
		ed_op_attr(&w, bc_btn, "data-bc-path", is_review_like ? "" : active_tab);
		ed_op_attr(&w, bc_btn, "data-bc-idx", "0");
		ed_op_elem(&w, bc_ic, bc_btn, "div");
		ed_op_attr(&w, bc_ic, "class", "shrink-0 h-4 w-4 flex items-center justify-center");
		ed_emit_svg_glyph(&w, next_id++, bc_ic, 16u, bc_glyph, NULL);
		ed_op_text(&w, bc_btn, bc_lbl);
	}

	if (is_review_like) {
		const bool is_wt = ed_streq(diff_mode, "working-tree");
		const char *mode_label = is_wt ? "All Changes" : "Turn Diff";
		const char *source_label = is_wt ? "Working Tree" : "Turn Diff";
		const char *hz_base = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group focus-visible:text-foreground focus-visible:bg-secondary border-0 ";
		const char *hz_norm = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group focus-visible:text-foreground focus-visible:bg-secondary border-0 bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary";
		const char *hz_sel = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group focus-visible:text-foreground focus-visible:bg-secondary border-0 bg-secondary text-foreground";
		uint16_t tb_id = next_id++;
		uint16_t left_id = next_id++;
		uint16_t cnt_id = next_id++;
		uint16_t lc_id = next_id++;
		uint16_t add_id = next_id++;
		uint16_t del_id = next_id++;
		uint16_t src_id = next_id++;
		uint16_t act_id = next_id++;
		uint16_t mode_btn = next_id++;
		uint16_t mode_lbl_id = next_id++;
		uint16_t mode_det_id = next_id++;
		uint16_t b_find, b_split, b_ws, b_exp;
		size_t p;

		(void)hz_base;

		ed_fmt_u32((uint32_t)fcount, num_buf, (uint32_t)sizeof(num_buf));
		p = ed_str_append(files_lbl, sizeof(files_lbl), 0u, num_buf);
		(void)ed_str_append(files_lbl, sizeof(files_lbl), p, " files changed");

		ed_fmt_u32(total_add, num_buf, (uint32_t)sizeof(num_buf));
		p = ed_str_append(plus_buf, sizeof(plus_buf), 0u, "+");
		(void)ed_str_append(plus_buf, sizeof(plus_buf), p, num_buf);

		ed_fmt_u32(total_del, num_buf, (uint32_t)sizeof(num_buf));
		p = ed_str_append(minus_buf, sizeof(minus_buf), 0u, "-");
		(void)ed_str_append(minus_buf, sizeof(minus_buf), p, num_buf);

		ed_op_elem(&w, tb_id, right_id, "div");
		ed_op_attr(&w, tb_id, "class", "flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border shrink-0");

		ed_op_elem(&w, left_id, tb_id, "div");
		ed_op_attr(&w, left_id, "class", "flex items-center gap-2 text-xs min-w-0");

		ed_op_elem(&w, cnt_id, left_id, "span");
		ed_op_attr(&w, cnt_id, "class", "text-muted-foreground");
		ed_op_text(&w, cnt_id, files_lbl);

		ed_op_elem(&w, lc_id, left_id, "span");
		ed_op_attr(&w, lc_id, "data-testid", "diff-line-count");
		ed_op_attr(&w, lc_id, "class", "text-sm flex flex-row gap-1 whitespace-nowrap");

		ed_op_elem(&w, add_id, lc_id, "span");
		ed_op_attr(&w, add_id, "class", "text-green-500");
		ed_op_text(&w, add_id, plus_buf);

		ed_op_elem(&w, del_id, lc_id, "span");
		ed_op_attr(&w, del_id, "class", "text-red-500");
		ed_op_text(&w, del_id, minus_buf);

		ed_op_elem(&w, src_id, left_id, "span");
		ed_op_attr(&w, src_id, "data-testid", "diff-source-label");
		ed_op_attr(&w, src_id, "class", "text-sm text-muted-foreground shrink-0");
		ed_op_text(&w, src_id, source_label);

		ed_op_elem(&w, act_id, tb_id, "div");
		ed_op_attr(&w, act_id, "class", "relative flex items-center gap-1 shrink-0");

		ed_op_elem(&w, mode_btn, act_id, "button");
		ed_op_attr(&w, mode_btn, "type", "button");
		ed_op_attr(&w, mode_btn, "data-testid", "diff-view-mode-trigger");
		ed_op_attr(&w, mode_btn, "data-current-mode-id", diff_mode);
		ed_op_attr(&w, mode_btn, "class", "px-2 h-6 text-sm text-foreground rounded-md bg-secondary hover:bg-secondary/80 focus:outline-none flex items-center justify-between gap-1 select-none min-w-0 overflow-hidden border-0 cursor-pointer");
		ed_op_attr(&w, mode_btn, "data-action", "editor.diff.select_mode");

		ed_op_elem(&w, mode_lbl_id, mode_btn, "span");
		ed_op_attr(&w, mode_lbl_id, "class", "truncate min-w-0");
		ed_op_text(&w, mode_lbl_id, mode_label);

		ed_op_elem(&w, mode_det_id, mode_btn, "span");
		ed_op_attr(&w, mode_det_id, "data-testid", "diff-view-mode-detail");
		ed_op_attr(&w, mode_det_id, "class", "text-secondary-foreground truncate min-w-0 max-w-[160px]");
		ed_op_attr(&w, mode_det_id, "title", source_label);
		ed_op_text(&w, mode_det_id, source_label);
		ed_emit_svg_glyph(&w, next_id++, mode_btn, 12u, k_glyph_arrow_down, "text-secondary-foreground");

		if (state->diff_mode_menu_open) {
			uint16_t opt_id = next_id++;
			uint16_t opt_row = next_id++;
			uint16_t opt_lbl = next_id++;
			uint16_t opt_det = next_id++;
			ed_op_elem(&w, opt_id, act_id, "div");
			ed_op_attr(&w, opt_id, "data-testid", "diff-view-mode-option");
			ed_op_attr(&w, opt_id, "class", "absolute right-0 top-7 p-1.5 border border-border rounded-lg min-w-[200px] max-w-[400px] bg-card shadow-md z-[100] cursor-pointer text-sm text-foreground hover:bg-secondary");
			ed_op_attr(&w, opt_id, "data-mode-id", is_wt ? "turn-diff" : "working-tree");
			ed_op_attr(&w, opt_id, "data-mode-pick", "true");
			ed_op_attr(&w, opt_id, "data-action", "editor.diff.select_mode");
			ed_op_elem(&w, opt_row, opt_id, "span");
			ed_op_attr(&w, opt_row, "class", "flex items-baseline justify-between gap-2");
			ed_op_elem(&w, opt_lbl, opt_row, "span");
			ed_op_text(&w, opt_lbl, is_wt ? "Turn Diff" : "Working Tree");
			ed_op_elem(&w, opt_det, opt_row, "span");
			ed_op_attr(&w, opt_det, "data-testid", "diff-view-mode-detail");
			ed_op_attr(&w, opt_det, "class", "text-muted-foreground truncate text-xs");
			ed_op_text(&w, opt_det, is_wt ? "Current turn edits" : "Uncommitted edits");
		}

		b_find = next_id++;
		ed_op_elem(&w, b_find, act_id, "button");
		ed_op_attr(&w, b_find, "type", "button");
		ed_op_attr(&w, b_find, "class", state->find_visible ? hz_sel : hz_norm);
		ed_op_attr(&w, b_find, "title", "Search");
		ed_op_attr(&w, b_find, "aria-label", "Search");
		ed_op_attr(&w, b_find, "data-action", "editor.view.toggle_find");
		ed_op_attr(&w, b_find, "aria-pressed", state->find_visible ? "true" : "false");
		ed_emit_svg_glyph(&w, next_id++, b_find, 18u, k_glyph_search, NULL);

		b_split = next_id++;
		ed_op_elem(&w, b_split, act_id, "button");
		ed_op_attr(&w, b_split, "type", "button");
		ed_op_attr(&w, b_split, "class", state->render_side_by_side ? hz_sel : hz_norm);
		ed_op_attr(&w, b_split, "title", state->render_side_by_side ? "View Stacked Diff" : "View Split Diff");
		ed_op_attr(&w, b_split, "aria-label", state->render_side_by_side ? "View Stacked Diff" : "View Split Diff");
		ed_op_attr(&w, b_split, "data-action", "editor.diff.toggle_split");
		ed_op_attr(&w, b_split, "aria-pressed", state->render_side_by_side ? "true" : "false");
		ed_emit_svg_glyph(&w, next_id++, b_split, 18u, state->render_side_by_side ? k_glyph_splitscreen : k_glyph_view_col2, NULL);

		b_ws = next_id++;
		ed_op_elem(&w, b_ws, act_id, "button");
		ed_op_attr(&w, b_ws, "type", "button");
		ed_op_attr(&w, b_ws, "class", state->ignore_whitespace ? hz_sel : hz_norm);
		ed_op_attr(&w, b_ws, "title", state->ignore_whitespace ? "Show Whitespace Changes" : "Hide Whitespace Changes");
		ed_op_attr(&w, b_ws, "aria-label", state->ignore_whitespace ? "Show Whitespace Changes" : "Hide Whitespace Changes");
		ed_op_attr(&w, b_ws, "data-action", "editor.diff.toggle_whitespace");
		ed_op_attr(&w, b_ws, "aria-pressed", state->ignore_whitespace ? "true" : "false");
		ed_emit_svg_glyph(&w, next_id++, b_ws, 18u, k_glyph_space_bar, NULL);

		b_exp = next_id++;
		ed_op_elem(&w, b_exp, act_id, "button");
		ed_op_attr(&w, b_exp, "type", "button");
		ed_op_attr(&w, b_exp, "class", state->expand_all ? hz_sel : hz_norm);
		ed_op_attr(&w, b_exp, "title", state->expand_all ? "Collapse All" : "Expand All");
		ed_op_attr(&w, b_exp, "aria-label", state->expand_all ? "Collapse All" : "Expand All");
		ed_op_attr(&w, b_exp, "data-action", state->expand_all ? "editor.diff.collapse_all" : "editor.diff.expand_all");
		ed_op_attr(&w, b_exp, "aria-pressed", state->expand_all ? "true" : "false");
		ed_emit_svg_glyph(&w, next_id++, b_exp, 18u, state->expand_all ? k_glyph_collapse_all : k_glyph_expand_all, NULL);
	}

	if (state->find_visible) {
		uint16_t fb_id = next_id++;
		uint16_t fl_id = next_id++;
		uint16_t fbw_id = next_id++;
		uint16_t fi_id = next_id++;
		uint16_t fc_id = next_id++;
		uint16_t fr_id = next_id++;
		uint16_t prev_b, next_b, cls_b;
		char fc_buf[36];

		fc_buf[0] = '\0';
		if (find_query[0] != '\0') {
			if (state->find_match_count > 0u) {
				char b1[16], b2[16];
				size_t fp = 0u;
				ed_fmt_u32(state->find_match_index + 1u, b1, (uint32_t)sizeof(b1));
				ed_fmt_u32(state->find_match_count, b2, (uint32_t)sizeof(b2));
				fp = ed_str_append(fc_buf, sizeof(fc_buf), fp, b1);
				fp = ed_str_append(fc_buf, sizeof(fc_buf), fp, "/");
				(void)ed_str_append(fc_buf, sizeof(fc_buf), fp, b2);
			} else {
				(void)ed_str_append(fc_buf, sizeof(fc_buf), 0u, "0/0");
			}
		}

		ed_op_elem(&w, fb_id, right_id, "div");
		ed_op_attr(&w, fb_id, "data-testid", "find-bar");
		ed_op_attr(&w, fb_id, "class", "flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-card");

		ed_op_elem(&w, fl_id, fb_id, "div");
		ed_op_attr(&w, fl_id, "class", "flex items-center gap-1.5 flex-1 min-w-0");

		ed_op_elem(&w, fbw_id, fl_id, "div");
		ed_op_attr(&w, fbw_id, "class", "flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-0.5 focus-within:border-ring max-w-[260px] flex-1");
		ed_emit_svg_glyph(&w, next_id++, fbw_id, 14u, k_glyph_search, NULL);

		fi_id = next_id++;
		ed_op_elem(&w, fi_id, fbw_id, "input");
		ed_op_attr(&w, fi_id, "data-testid", "find-input");
		ed_op_attr(&w, fi_id, "type", "text");
		ed_op_attr(&w, fi_id, "class", "flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none border-none");
		ed_op_attr(&w, fi_id, "placeholder", "Find in diff...");
		ed_op_attr(&w, fi_id, "value", find_query);

		ed_op_elem(&w, fc_id, fl_id, "span");
		ed_op_attr(&w, fc_id, "data-testid", "find-count");
		ed_op_attr(&w, fc_id, "class", "text-xs text-muted-foreground font-mono");
		if (fc_buf[0] != '\0') ed_op_text(&w, fc_id, fc_buf);

		ed_op_elem(&w, fr_id, fb_id, "div");
		ed_op_attr(&w, fr_id, "class", "flex items-center gap-1");

		prev_b = next_id++;
		ed_op_elem(&w, prev_b, fr_id, "button");
		ed_op_attr(&w, prev_b, "type", "button");
		ed_op_attr(&w, prev_b, "class", "h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer");
		ed_op_attr(&w, prev_b, "data-action", "editor.find.prev");
		ed_op_attr(&w, prev_b, "aria-label", "Previous match");
		ed_op_attr(&w, prev_b, "title", "Previous match");
		ed_emit_svg_glyph(&w, next_id++, prev_b, 14u, k_glyph_arrow_up, NULL);

		next_b = next_id++;
		ed_op_elem(&w, next_b, fr_id, "button");
		ed_op_attr(&w, next_b, "type", "button");
		ed_op_attr(&w, next_b, "class", "h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer");
		ed_op_attr(&w, next_b, "data-action", "editor.find.next");
		ed_op_attr(&w, next_b, "aria-label", "Next match");
		ed_op_attr(&w, next_b, "title", "Next match");
		ed_emit_svg_glyph(&w, next_id++, next_b, 14u, k_glyph_arrow_down, NULL);

		cls_b = next_id++;
		ed_op_elem(&w, cls_b, fr_id, "button");
		ed_op_attr(&w, cls_b, "type", "button");
		ed_op_attr(&w, cls_b, "class", "h-6 w-6 flex items-center justify-center rounded bg-transparent border-0 text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer");
		ed_op_attr(&w, cls_b, "data-action", "editor.find.close");
		ed_op_attr(&w, cls_b, "aria-label", "Close find");
		ed_op_attr(&w, cls_b, "title", "Close find");
		ed_emit_svg_glyph(&w, next_id++, cls_b, 14u, k_glyph_close, NULL);
	}

	if (is_review_like && state->loading_changes) {
		uint16_t ld_id = next_id++;
		ed_op_elem(&w, ld_id, right_id, "div");
		ed_op_attr(&w, ld_id, "data-testid", "review-changes-loading");
		ed_op_attr(&w, ld_id, "class", "flex items-center justify-center h-full w-full bg-background");
		ed_emit_svg_glyph(&w, next_id++, ld_id, 40u, k_glyph_progress, "animate-spin");
	} else {
		uint16_t scroll_id = next_id++;
		ed_op_elem(&w, scroll_id, right_id, "div");
		ed_op_attr(&w, scroll_id, "data-testid", "diff-scroll-container");
		ed_op_attr(&w, scroll_id, "class",
		           is_review_like
		               ? "flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3"
		               : "flex-1 min-h-0 overflow-y-auto");
		if (is_review_like) {
			if (fcount == 0u) {
				uint16_t emp_id = next_id++;
				ed_op_elem(&w, emp_id, scroll_id, "div");
				ed_op_attr(&w, emp_id, "class", "flex items-center justify-center p-6 text-sm text-muted-foreground select-none");
				ed_op_text(&w, emp_id, "No changes to review");
			} else {
				for (i = 0u; i < fcount; i++) {
					const csg_editor_file_summary_t *f = &state->files[i];
					const char *uri = f->uri ? f->uri : "";
					char idx_buf[16];
					uint16_t art_id, hdr_id, tog_id, uri_id, rhs_id, lc2_id, pa_id, md_id, cp_id;
					size_t p;

					ed_fmt_u32((uint32_t)i, idx_buf, (uint32_t)sizeof(idx_buf));
					ed_fmt_u32(f->additions, num_buf, (uint32_t)sizeof(num_buf));
					p = ed_str_append(plus_buf, sizeof(plus_buf), 0u, "+");
					(void)ed_str_append(plus_buf, sizeof(plus_buf), p, num_buf);
					ed_fmt_u32(f->deletions, num_buf, (uint32_t)sizeof(num_buf));
					p = ed_str_append(minus_buf, sizeof(minus_buf), 0u, "-");
					(void)ed_str_append(minus_buf, sizeof(minus_buf), p, num_buf);

					art_id = next_id++;
					ed_op_elem(&w, art_id, scroll_id, "article");
					ed_op_attr(&w, art_id, "class", "rounded-lg border border-border bg-card overflow-hidden");
					ed_op_attr(&w, art_id, "data-file-uri", uri);

					hdr_id = next_id++;
					ed_op_elem(&w, hdr_id, art_id, "header");
					ed_op_attr(&w, hdr_id, "class", "flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5 bg-muted/30");

					tog_id = next_id++;
					ed_op_elem(&w, tog_id, hdr_id, "button");
					ed_op_attr(&w, tog_id, "type", "button");
					ed_op_attr(&w, tog_id, "class", "flex items-center gap-1.5 min-w-0 bg-transparent border-0 p-0 cursor-pointer text-left text-sm text-foreground");
					ed_op_attr(&w, tog_id, "data-action", "editor.diff.toggle_file");
					ed_op_attr(&w, tog_id, "data-file", idx_buf);
					ed_emit_svg_glyph(&w, next_id++, tog_id, 14u, f->collapsed ? k_glyph_chevron_right : k_glyph_arrow_down, NULL);

					uri_id = next_id++;
					ed_op_elem(&w, uri_id, tog_id, "span");
					ed_op_attr(&w, uri_id, "class", "font-mono text-xs truncate text-foreground");
					ed_op_text(&w, uri_id, uri);

					rhs_id = next_id++;
					ed_op_elem(&w, rhs_id, hdr_id, "div");
					ed_op_attr(&w, rhs_id, "class", "flex items-center gap-2 shrink-0");

					lc2_id = next_id++;
					ed_op_elem(&w, lc2_id, rhs_id, "span");
					ed_op_attr(&w, lc2_id, "data-testid", "diff-line-count");
					ed_op_attr(&w, lc2_id, "class", "text-sm flex flex-row gap-1 whitespace-nowrap");

					pa_id = next_id++;
					ed_op_elem(&w, pa_id, lc2_id, "span");
					ed_op_attr(&w, pa_id, "class", "text-green-500");
					ed_op_text(&w, pa_id, plus_buf);

					md_id = next_id++;
					ed_op_elem(&w, md_id, lc2_id, "span");
					ed_op_attr(&w, md_id, "class", "text-red-500");
					ed_op_text(&w, md_id, minus_buf);

					cp_id = next_id++;
					ed_op_elem(&w, cp_id, rhs_id, "button");
					ed_op_attr(&w, cp_id, "type", "button");
					ed_op_attr(&w, cp_id, "class", "appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors");
					ed_op_attr(&w, cp_id, "aria-label", "Copy code");
					ed_op_attr(&w, cp_id, "title", "Copy code");
					ed_op_attr(&w, cp_id, "data-action", "editor.code.copy");
					ed_op_attr(&w, cp_id, "data-file", idx_buf);
					ed_emit_svg_glyph(&w, next_id++, cp_id, 14u, k_glyph_copy, "h-3.5 w-3.5");

					if (!f->collapsed) {
						uint16_t slot_id = next_id++;
						ed_op_elem(&w, slot_id, art_id, "div");
						ed_op_attr(&w, slot_id, "class", "overflow-x-auto font-mono text-sm");
						ed_op_attr(&w, slot_id, "data-csg-editor-card-body", idx_buf);
					}
				}
			}
		} else {
			uint16_t code_slot = next_id++;
			ed_op_elem(&w, code_slot, scroll_id, "div");
			ed_op_attr(&w, code_slot, "data-csg-editor-code-body", "true");
		}
	}

	return w.overflow ? 0u : w.pos;
}

uint32_t csg_uikit_editor_emit_diff_row_patch(const csg_editor_diff_row_spec_t *row,
                                              uint8_t *out_buf,
                                              uint32_t out_cap) {
	ed_patch_writer_t w;
	uint16_t r_id, g_id, s_id, c_id, lc_id, cb_id;
	const char *side;
	const char *lw;
	char dt_buf[8];
	char line_buf[16];
	uint32_t p_line;
	bool has_p_line;
	char body_cls[256];
	size_t p;

	if (!row || row->row_id == 0u) return 0u;
	ed_pw_init(&w, out_buf, out_cap);
	if (w.overflow) return 0u;

	r_id = row->row_id;
	g_id = (uint16_t)(r_id + 1u);
	s_id = (uint16_t)(r_id + 2u);
	c_id = (uint16_t)(r_id + 3u);
	lc_id = (uint16_t)(r_id + 4u);
	cb_id = (uint16_t)(r_id + 5u);

	side = row->side ? row->side : (row->has_mod_line ? "modified" : "original");
	lw = row->line_num_width ? row->line_num_width : "3ch";
	has_p_line = row->has_mod_line || row->has_orig_line;
	p_line = row->has_mod_line ? row->mod_line : row->orig_line;
	ed_fmt_u32((uint32_t)row->diff_type, dt_buf, (uint32_t)sizeof(dt_buf));

	ed_op_elem(&w, r_id, row->parent_id, "div");
	ed_op_attr(&w, r_id, "class",
	           row->active_commenting
	               ? "code-line group flex flex-nowrap select-contain active-commenting"
	               : "code-line group flex flex-nowrap select-contain");
	ed_op_style(&w, r_id, "min-height", "1.2rem");
	ed_op_attr(&w, r_id, "data-file-uri", row->file_uri ? row->file_uri : "");
	ed_op_attr(&w, r_id, "data-diff-type", dt_buf);
	ed_op_attr(&w, r_id, "data-side", side);

	if (row->has_orig_line) {
		ed_fmt_u32(row->orig_line, line_buf, (uint32_t)sizeof(line_buf));
		ed_op_attr(&w, r_id, "data-current-original-line", line_buf);
	}
	if (row->has_mod_line) {
		ed_fmt_u32(row->mod_line, line_buf, (uint32_t)sizeof(line_buf));
		ed_op_attr(&w, r_id, "data-current-modified-line", line_buf);
	}
	if (has_p_line) {
		ed_fmt_u32(p_line, line_buf, (uint32_t)sizeof(line_buf));
		ed_op_attr(&w, r_id, "data-line-start", line_buf);
		ed_op_attr(&w, r_id, "data-line-end", line_buf);
	} else {
		ed_op_attr(&w, r_id, "data-empty-line", "true");
	}

	ed_op_elem(&w, g_id, r_id, "span");
	ed_op_attr(&w, g_id, "data-testid", "code-gutter-diff");
	if (row->diff_type == 0u || row->diff_type == 1u || row->diff_type == 3u) {
		ed_op_attr(&w, g_id, "data-gutter-side", side);
	}
	ed_op_attr(&w, g_id, "class", "text-editorLineNumber-foreground relative inline-flex justify-end box-content pl-1 pr-[9px] flex-shrink-0 select-none");
	ed_op_style(&w, g_id, "width", lw);

	if (has_p_line) {
		uint16_t num_id = (uint16_t)(r_id + 6u);
		ed_fmt_u32(p_line, line_buf, (uint32_t)sizeof(line_buf));
		ed_op_elem(&w, num_id, g_id, "span");
		ed_op_attr(&w, num_id, "class", "text-right");
		ed_op_text(&w, num_id, line_buf);
	}
	if (row->diff_type == 0u || row->diff_type == 1u || row->diff_type == 3u) {
		ed_op_elem(&w, s_id, g_id, "span");
		ed_op_attr(&w, s_id, "data-testid", "diff-gutter-strip");
		ed_op_attr(&w, s_id, "aria-hidden", "true");
		ed_op_attr(&w, s_id, "class",
		           ed_streq(side, "original")
		               ? "pointer-events-none absolute right-0 top-[-0.5px] bottom-[-0.5px] w-[3px] forced-colors:[forced-color-adjust:none] bg-rose-500"
		               : "pointer-events-none absolute right-0 top-[-0.5px] bottom-[-0.5px] w-[3px] forced-colors:[forced-color-adjust:none] bg-emerald-500");
	}

	p = ed_str_append(body_cls, sizeof(body_cls), 0u, "relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap");
	if (row->bg_class && row->bg_class[0] != '\0') {
		p = ed_str_append(body_cls, sizeof(body_cls), p, " ");
		(void)ed_str_append(body_cls, sizeof(body_cls), p, row->bg_class);
	}
	ed_op_elem(&w, c_id, r_id, "div");
	ed_op_attr(&w, c_id, "class", body_cls);
	ed_op_style(&w, c_id, "word-break", "break-word");

	if (has_p_line) {
		ed_fmt_u32(p_line, line_buf, (uint32_t)sizeof(line_buf));
		ed_op_elem(&w, cb_id, c_id, "button");
		ed_op_attr(&w, cb_id, "type", "button");
		ed_op_attr(&w, cb_id, "data-testid", "gutter-comment-button");
		ed_op_attr(&w, cb_id, "data-action", "editor.diff.comment_line");
		ed_op_attr(&w, cb_id, "data-line-num", line_buf);
		ed_op_attr(&w, cb_id, "data-side", side);
		ed_op_attr(&w, cb_id, "data-file-uri", row->file_uri ? row->file_uri : "");
		ed_op_attr(&w, cb_id, "title", "Add comment");
		ed_op_attr(&w, cb_id, "class", "bg-primary text-primary-foreground border-none cursor-pointer h-[18px] w-[18px] shrink-0 flex items-center justify-center rounded-md opacity-0 pointer-events-none group-[:hover]:opacity-100 group-[:hover]:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity absolute left-0 top-[0.6rem] -translate-x-1/2 -translate-y-1/2 z-30");
		ed_emit_svg_glyph(&w, (uint16_t)(r_id + 7u), cb_id, 12u, k_glyph_add_comment, NULL);
	}

	ed_op_elem(&w, lc_id, c_id, "div");
	ed_op_attr(&w, lc_id, "class", "line-content group/line overflow-y-clip");
	ed_op_style(&w, lc_id, "min-height", "1.2rem");
	if (row->text && row->text[0] != '\0') ed_op_text(&w, lc_id, row->text);

	return w.overflow ? 0u : w.pos;
}

uint8_t *csg_uikit_editor_patch_ptr(void) {
	return g_editor_patch_buf;
}

uint32_t csg_uikit_editor_patch_cap(void) {
	return CSG_EDITOR_DEFAULT_PATCH_CAP;
}

uint32_t csg_uikit_editor_emit_surface_wasm(uint32_t kind) {
	return csg_uikit_editor_emit_surface_patch((csg_editor_view_kind_t)kind,
	                                           g_editor_patch_buf,
	                                           CSG_EDITOR_DEFAULT_PATCH_CAP);
}
