#include "uikit/ports/ctx-editor/csg_uikit_ctx_editor.h"

#include <string.h>

#define CTX_OVERLAY_CLS \
	"agy-overlay bg-card text-foreground rounded-[10px] border border-border " \
	"shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px " \
	"scrollbar-none animate-slideIn"

/* -------------------------------------------------------------------------
 * 1. editor_code_context
 *    main.js:18742,18758-18759,17027 (byte 8569642),8217,8274-8275; menu.js:84-95
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_editor_code[] = {
	{
		"editor_undo", "Undo", "undo", "Ctrl+Z", "menuitem",
		"editor-ctx-undo", "editor:undo", NULL, "menu.js:85",
		CSG_CTX_ED_EV_UNDO, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_redo", "Redo", "redo", "Ctrl+Shift+Z", "menuitem",
		"editor-ctx-redo", "editor:redo", NULL, "menu.js:86",
		CSG_CTX_ED_EV_REDO, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"editor_cut", "Cut", "content_cut", "Ctrl+X", "menuitem",
		"editor-ctx-cut", "editor:cut", NULL, "main.js:8217",
		CSG_CTX_ED_EV_CUT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_copy", "Copy", "content_copy", "Ctrl+C", "menuitem",
		"editor-ctx-copy", "editor:copy", NULL, "main.js:7253",
		CSG_CTX_ED_EV_COPY, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_paste", "Paste", "content_paste", "Ctrl+V", "menuitem",
		"editor-ctx-paste", "editor:paste", NULL, "main.js:8217",
		CSG_CTX_ED_EV_PASTE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_select_all", "Select All", "select_all", "Ctrl+A", "menuitem",
		"editor-ctx-select-all", "editor:select-all", NULL, "main.js:8275",
		CSG_CTX_ED_EV_SELECT_ALL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"editor_find_refs", "Find References", "manage_search", "Shift+F12", "menuitem",
		"context-menu-find-references", "editor:find-references", NULL, "main.js:18758",
		CSG_CTX_ED_EV_FIND_REFS, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_add_to_chat", "Ask Agent About Selection", "chat_add_on", "Ctrl+L", "menuitem",
		"editor-ctx-ask-agent", "editor:ask_agent", NULL, "main.js:18758",
		CSG_CTX_ED_EV_ADD_TO_CHAT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_add_comment", "Comment", "add_comment", "Ctrl+Shift+M", "menuitem",
		"editor-ctx-comment", "editor:add-comment", NULL, "main.js:13705",
		CSG_CTX_ED_EV_ADD_COMMENT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sep_3", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"editor_copy_line_link", "Copy Line Link", "link", "", "menuitem",
		"editor-ctx-copy-line-link", "editor:copy_line_link", NULL, "main.js:17027",
		CSG_CTX_ED_EV_COPY_LINE_LINK, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_copy_path", "Copy File Path", "content_copy", "", "menuitem",
		"editor-ctx-copy-file-path", "editor:copy-file-path", NULL, "main.js:18758",
		CSG_CTX_ED_EV_COPY_FILE_PATH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_copy_rel_path", "Copy Relative Path", "content_copy", "", "menuitem",
		"editor-ctx-copy-rel-path", "editor:copy_rel_path", NULL, "main.js:17027",
		CSG_CTX_ED_EV_COPY_REL_PATH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_copy_name", "Copy File Name", "description", "", "menuitem",
		"editor-ctx-copy-file-name", "editor:copy-file-name", NULL, "main.js:18759",
		CSG_CTX_ED_EV_COPY_FILE_NAME, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sep_4", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"editor_open_ext", "Open in External Editor", "open_in_new", "", "menuitem",
		"editor-ctx-open-external", "ipc:shell.openEditor", NULL, "main.js:18782",
		CSG_CTX_ED_EV_OPEN_EXT_EDITOR, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_reveal", "Reveal in File Manager", "folder_open", "", "menuitem",
		"editor-ctx-reveal", "ipc:shell.reveal", NULL, "main.js:3035",
		CSG_CTX_ED_EV_REVEAL_FILE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_toggle_wrap", "Toggle Word Wrap", "subdirectory_arrow_left", "Alt+Z",
		"menuitemcheckbox", "toggle-word-wrap", "editor:toggle_wrap", NULL, "main.js:18777",
		CSG_CTX_ED_EV_TOGGLE_WORD_WRAP, CSG_CTX_ED_ITEM_CHECKBOX,
		CSG_CTX_ED_FLAG_CHECKED, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_view_submenu", "View Options", "tune", "", "menuitem",
		"editor-ctx-view-options", "submenu:editor_view_options_sub",
		"editor_view_options_sub", "main.js:18775",
		CSG_CTX_ED_EV_OPEN_VIEW_SUBMENU, CSG_CTX_ED_ITEM_SUBMENU,
		CSG_CTX_ED_FLAG_HAS_SUBMENU,
		CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_HOVER | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 2. editor_view_options_sub (main.js:18775-18783)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_editor_view_sub[] = {
	{
		"editor_sub_find", "Search", "search", "Ctrl+F", "menuitem",
		"editor-sub-find", "editor:toggle-find", NULL, "main.js:18779",
		CSG_CTX_ED_EV_SUB_FIND, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sub_refresh", "Refresh", "refresh", "", "menuitem",
		"file-view-refresh", "editor:refresh-file", NULL, "main.js:18778",
		CSG_CTX_ED_EV_SUB_REFRESH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sub_copy_content", "Copy Content", "file_copy", "", "menuitem",
		"editor-sub-copy-content", "editor:copy-content", NULL, "main.js:18778",
		CSG_CTX_ED_EV_SUB_COPY_CONTENT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sub_download", "Download File", "download", "", "menuitem",
		"editor-sub-download", "editor:download-file", NULL, "main.js:18778",
		CSG_CTX_ED_EV_SUB_DOWNLOAD, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sub_view_diff", "View Diff", "difference", "", "menuitem",
		"editor-sub-view-diff", "editor:toggle-diff", NULL, "main.js:18775",
		CSG_CTX_ED_EV_SUB_VIEW_DIFF, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"editor_sub_rtl", "Switch to RTL text direction", "format_textdirection_r_to_l", "",
		"menuitemcheckbox", "toggle-file-rtl", "editor:toggle-rtl", NULL, "main.js:18780",
		CSG_CTX_ED_EV_SUB_TOGGLE_RTL, CSG_CTX_ED_ITEM_CHECKBOX,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 3. editor_tab_context (main.js:23356-23369)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_editor_tab[] = {
	{
		"tab_keep_open", "Keep Open", "open_in_new", "", "menuitem",
		"keep-open-tab", "tab:keep-open", NULL, "main.js:23357",
		CSG_CTX_ED_EV_TAB_KEEP_OPEN, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_pin", "Pin Tab", "keep", "", "menuitem",
		"pin-tab", "tab:toggle-pin", NULL, "main.js:23358",
		CSG_CTX_ED_EV_TAB_TOGGLE_PIN, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"tab_open_new", "Open in New Tab", "tab", "", "menuitem",
		"tab-ctx-open-new", "tab:open-in-new-tab", NULL, "main.js:6181",
		CSG_CTX_ED_EV_TAB_OPEN_NEW, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_copy_path", "Copy Path", "content_copy", "", "menuitem",
		"tab-ctx-copy-path", "tab:copy-path", NULL, "main.js:18766",
		CSG_CTX_ED_EV_TAB_COPY_PATH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"tab_close", "Close Tab", "close", "Ctrl+W", "menuitem",
		"close-tab", "tab:close", NULL, "main.js:23358",
		CSG_CTX_ED_EV_TAB_CLOSE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_close_others", "Close Other Tabs", "tab_close", "", "menuitem",
		"close-other-tabs", "tab:close-others", NULL, "main.js:23358",
		CSG_CTX_ED_EV_TAB_CLOSE_OTHERS, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_close_left", "Close Tabs to the Left", "chevron_left", "", "menuitem",
		"close-tabs-to-the-left", "tab:close-left", NULL, "main.js:23358",
		CSG_CTX_ED_EV_TAB_CLOSE_LEFT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"tab_close_right", "Close Tabs to the Right", "chevron_right", "", "menuitem",
		"close-tabs-to-the-right", "tab:close-right", NULL, "main.js:23359",
		CSG_CTX_ED_EV_TAB_CLOSE_RIGHT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 4. diff_view_context (main.js:18773-18779,18935-18938,23457,30076-30077)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_diff_view[] = {
	{
		"diff_copy", "Copy Selected Lines", "content_copy", "Ctrl+C", "menuitem",
		"diff-ctx-copy", "diff:copy_lines", NULL, "main.js:7253",
		CSG_CTX_ED_EV_DIFF_COPY, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_accept", "Accept Hunk", "check", "", "menuitem",
		"diff-ctx-accept-hunk", "diff:accept_hunk", NULL, "main.js:18935",
		CSG_CTX_ED_EV_DIFF_ACCEPT_HUNK, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_revert", "Revert Hunk", "undo", "", "menuitem",
		"diff-ctx-revert-hunk", "diff:revert_hunk", NULL, "main.js:23457",
		CSG_CTX_ED_EV_DIFF_REVERT_HUNK, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_DESTRUCTIVE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"diff_add_comment", "Comment", "add_comment", "Ctrl+Shift+M", "menuitem",
		"diff-ctx-comment", "diff:add-line-comment", NULL, "main.js:13705",
		CSG_CTX_ED_EV_DIFF_COMMENT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_ask_agent", "Ask Agent About Diff", "chat_add_on", "Ctrl+L", "menuitem",
		"diff-ctx-ask-agent", "diff:ask_agent", NULL, "main.js:18758",
		CSG_CTX_ED_EV_DIFF_ASK_AGENT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_open_file", "Open File at Line", "open_in_new", "", "menuitem",
		"diff-ctx-open-file", "diff:open_file", NULL, "main.js:18775",
		CSG_CTX_ED_EV_DIFF_OPEN_AT_LINE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"diff_toggle_split", "Side-by-Side Diff", "view_column_2", "", "menuitemcheckbox",
		"diff-ctx-toggle-split", "diff:toggle_split", NULL, "main.js:18774",
		CSG_CTX_ED_EV_DIFF_TOGGLE_SPLIT, CSG_CTX_ED_ITEM_CHECKBOX,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_toggle_expand", "Expand Diffs", "unfold_more", "", "menuitem",
		"diff-ctx-toggle-expand", "diff:toggle-expand-all", NULL, "main.js:18774",
		CSG_CTX_ED_EV_DIFF_TOGGLE_EXP, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_toggle_ws", "Hide Whitespace Changes", "space_bar", "", "menuitemcheckbox",
		"diff-ctx-toggle-whitespace", "diff:toggle-whitespace", NULL, "main.js:18775",
		CSG_CTX_ED_EV_DIFF_TOGGLE_WS, CSG_CTX_ED_ITEM_CHECKBOX,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_sep_3", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"diff_stage", "Stage change", "add", "", "menuitem",
		"diff-ctx-stage", "diff:stage-change", NULL, "main.js:30076",
		CSG_CTX_ED_EV_DIFF_STAGE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_unstage", "Unstage change", "remove", "", "menuitem",
		"diff-ctx-unstage", "diff:unstage-change", NULL, "main.js:30076",
		CSG_CTX_ED_EV_DIFF_UNSTAGE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"diff_copy_path", "Copy Path", "content_copy", "", "menuitem",
		"diff-ctx-copy-path", "diff:copy-path", NULL, "main.js:18766",
		CSG_CTX_ED_EV_DIFF_COPY_PATH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 5. terminal_viewport_context
 *    main.js:23035-23037 (byte 11785137), 22924-22925 (byte 11745796), 15122, 1781
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_terminal_viewport[] = {
	{
		"term_copy", "Copy", "content_copy", "Ctrl+Shift+C", "menuitem",
		"terminal-context-menu-copy", "terminal:copy", NULL, "main.js:23036",
		CSG_CTX_ED_EV_TERM_COPY, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_paste", "Paste", "content_paste", "Ctrl+Shift+V", "menuitem",
		"terminal-context-menu-paste", "terminal:paste", NULL, "main.js:23036",
		CSG_CTX_ED_EV_TERM_PASTE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_select_all", "Select All", "select_all", "Ctrl+Shift+A", "menuitem",
		"terminal-context-menu-select-all", "terminal:select_all", NULL, "main.js:15122",
		CSG_CTX_ED_EV_TERM_SELECT_ALL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"term_add_to_chat", "Terminal: Add to Chat", "chat_add_on", "Ctrl+L", "menuitem",
		"terminal-context-menu-add-to-chat", "terminal:add-to-chat", NULL, "main.js:1781",
		CSG_CTX_ED_EV_TERM_ADD_TO_CHAT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_clear", "Clear Terminal", "delete_sweep", "Ctrl+K", "menuitem",
		"terminal-context-menu-clear", "terminal:clear", NULL, "main.js:22923",
		CSG_CTX_ED_EV_TERM_CLEAR, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"term_split", "Split Terminal", "splitscreen_vertical_add", "Ctrl+Shift+5", "menuitem",
		"bottom-terminal-panel-menu-split", "terminal:split", NULL, "main.js:22925",
		CSG_CTX_ED_EV_TERM_SPLIT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_kill", "Kill Terminal", "close", "", "menuitem",
		"bottom-terminal-panel-menu-kill", "terminal:kill", NULL, "main.js:22924",
		CSG_CTX_ED_EV_TERM_KILL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_DESTRUCTIVE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 6. terminal_session_context (main.js:22921-22925, byte 11745796)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_terminal_session[] = {
	{
		"term_row_split", "Split Terminal", "splitscreen_vertical_add", "", "menuitem",
		"term-row-ctx-split", "terminal:split-session", NULL, "main.js:22923",
		CSG_CTX_ED_EV_TERM_ROW_SPLIT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_row_new", "New Terminal", "add", "Ctrl+Shift+`", "menuitem",
		"term-row-ctx-new", "terminal:new-session", NULL, "main.js:22924",
		CSG_CTX_ED_EV_TERM_ROW_NEW, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_row_clear", "Clear Terminal", "delete_sweep", "", "menuitem",
		"term-row-ctx-clear", "terminal:clear-session", NULL, "main.js:22923",
		CSG_CTX_ED_EV_TERM_ROW_CLEAR, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"term_row_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"term_row_kill", "Kill Terminal", "close", "", "menuitem",
		"term-row-ctx-kill", "terminal:kill-session", NULL, "main.js:22923",
		CSG_CTX_ED_EV_TERM_ROW_KILL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_DESTRUCTIVE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 7. output_panel_context (main.js:19109,23227,23264,7253,8275,18777)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_output_panel[] = {
	{
		"out_copy", "Copy", "content_copy", "Ctrl+C", "menuitem",
		"output-ctx-copy", "output:copy-selection", NULL, "main.js:7253",
		CSG_CTX_ED_EV_OUT_COPY, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"out_copy_all", "Copy Content", "file_copy", "", "menuitem",
		"output-ctx-copy-all", "output:copy-all", NULL, "main.js:18778",
		CSG_CTX_ED_EV_OUT_COPY_ALL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"out_select_all", "Select All", "select_all", "Ctrl+A", "menuitem",
		"output-ctx-select-all", "output:select-all", NULL, "main.js:8275",
		CSG_CTX_ED_EV_OUT_SELECT_ALL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"out_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"out_add_to_chat", "Attach terminal output", "chat_add_on", "", "menuitem",
		"output-ctx-attach-chat", "output:attach-to-chat", NULL, "main.js:23264",
		CSG_CTX_ED_EV_OUT_ATTACH_CHAT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"out_toggle_wrap", "Toggle Word Wrap", "subdirectory_arrow_left", "Alt+Z",
		"menuitemcheckbox", "output-ctx-word-wrap", "output:toggle-word-wrap", NULL,
		"main.js:18777",
		CSG_CTX_ED_EV_OUT_TOGGLE_WRAP, CSG_CTX_ED_ITEM_CHECKBOX,
		CSG_CTX_ED_FLAG_CHECKED, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"out_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"out_clear", "Clear", "delete_sweep", "", "menuitem",
		"output-ctx-clear", "output:clear", NULL, "main.js:19109",
		CSG_CTX_ED_EV_OUT_CLEAR, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 8. file_row_context (main.js:18938,18758-18784,3035,6181,30076-30077)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_file_row[] = {
	{
		"file_open_new_tab", "Open in New Tab", "tab", "Ctrl+Enter", "menuitem",
		"file-row-ctx-open-new-tab", "file:open-in-new-tab", NULL, "main.js:6181",
		CSG_CTX_ED_EV_FILE_OPEN_NEW_TAB, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_view_diff", "View Diff", "difference", "", "menuitem",
		"file-row-ctx-view-diff", "file:view-diff", NULL, "main.js:18775",
		CSG_CTX_ED_EV_FILE_VIEW_DIFF, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_reveal", "Show in File Explorer", "folder_open", "", "menuitem",
		"file-row-ctx-reveal", "ipc:shell.reveal", NULL, "main.js:3035",
		CSG_CTX_ED_EV_FILE_REVEAL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"file_copy_path", "Copy Path", "content_copy", "Alt+Ctrl+C", "menuitem",
		"file-row-ctx-copy-path", "file:copy-path", NULL, "main.js:18766",
		CSG_CTX_ED_EV_FILE_COPY_PATH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_copy_rel", "Copy Relative Path", "description", "Alt+Shift+Ctrl+C", "menuitem",
		"file-row-ctx-copy-rel", "file:copy-relative-path", NULL, "main.js:18759",
		CSG_CTX_ED_EV_FILE_COPY_REL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_add_to_chat", "Add to Chat", "chat_add_on", "", "menuitem",
		"file-row-ctx-add-to-chat", "file:add-to-chat", NULL, "main.js:18758",
		CSG_CTX_ED_EV_FILE_ADD_TO_CHAT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"file_stage", "Stage change", "add", "", "menuitem",
		"file-row-ctx-stage", "file:stage", NULL, "main.js:30076",
		CSG_CTX_ED_EV_FILE_STAGE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_unstage", "Unstage change", "remove", "", "menuitem",
		"file-row-ctx-unstage", "file:unstage", NULL, "main.js:30076",
		CSG_CTX_ED_EV_FILE_UNSTAGE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_revert", "Discard unstaged changes", "undo", "", "menuitem",
		"file-row-ctx-revert", "file:revert", NULL, "main.js:30076",
		CSG_CTX_ED_EV_FILE_REVERT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_DESTRUCTIVE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"file_sep_3", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"file_refresh", "Refresh", "refresh", "", "menuitem",
		"file-row-ctx-refresh", "file:refresh", NULL, "main.js:18784",
		CSG_CTX_ED_EV_FILE_REFRESH, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

/* -------------------------------------------------------------------------
 * 9. editable_input_context (main.js:8217,8274-8275 byte 6662184; menu.js:84-93)
 * ------------------------------------------------------------------------- */
static const csg_ctx_ed_item_t g_items_editable_input[] = {
	{
		"edit_undo", "Undo", "undo", "Ctrl+Z", "menuitem",
		"edit-ctx-undo", "page:undo", NULL, "menu.js:85",
		CSG_CTX_ED_EV_EDIT_UNDO, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_redo", "Redo", "redo", "Ctrl+Shift+Z", "menuitem",
		"edit-ctx-redo", "page:redo", NULL, "menu.js:86",
		CSG_CTX_ED_EV_EDIT_REDO, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_sep_1", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"edit_cut", "Cut", "content_cut", "Ctrl+X", "menuitem",
		"edit-ctx-cut", "page:cut", NULL, "main.js:8217",
		CSG_CTX_ED_EV_EDIT_CUT, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_copy", "Copy", "content_copy", "Ctrl+C", "menuitem",
		"edit-ctx-copy", "page:copy", NULL, "main.js:7253",
		CSG_CTX_ED_EV_EDIT_COPY, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_paste", "Paste", "content_paste", "Ctrl+V", "menuitem",
		"edit-ctx-paste", "page:paste", NULL, "main.js:8217",
		CSG_CTX_ED_EV_EDIT_PASTE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_delete", "Delete", "delete", "", "menuitem",
		"edit-ctx-delete", "page:delete", NULL, "menu.js:91",
		CSG_CTX_ED_EV_EDIT_DELETE, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	},
	{
		"edit_sep_2", "", "", "", "separator",
		NULL, "", NULL, "main.js:6139",
		0u, CSG_CTX_ED_ITEM_SEPARATOR, CSG_CTX_ED_FLAG_NONE, 0u
	},
	{
		"edit_select_all", "Select All", "select_all", "Ctrl+A", "menuitem",
		"edit-ctx-select-all", "page:selectAll", NULL, "main.js:8275",
		CSG_CTX_ED_EV_EDIT_SELECT_ALL, CSG_CTX_ED_ITEM_ACTION,
		CSG_CTX_ED_FLAG_NONE, CSG_CTX_ED_EV_CLICK | CSG_CTX_ED_EV_KEYDOWN
	}
};

static const csg_ctx_ed_menu_t g_ctx_ed_menus[CSG_CTX_EDITOR_MENU_COUNT] = {
	{
		"editor_code_context",
		"Editor Context Menu",
		".file-viewer-root, .csg-code-viewer, .csg-editor-surface, [data-ctx-target=\"file-viewer\"], [data-ctx-target=\"editor\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:18742,18758-18759,17027; menu.js:84-95",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_editor_code) / sizeof(g_items_editor_code[0])),
		g_items_editor_code
	},
	{
		"editor_view_options_sub",
		"View Options",
		"",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:18775-18783",
		CSG_CTX_EDITOR_Z_INDEX + 1,
		(uint16_t)(sizeof(g_items_editor_view_sub) / sizeof(g_items_editor_view_sub[0])),
		g_items_editor_view_sub
	},
	{
		"editor_tab_context",
		"Editor Tab Context Menu",
		"[data-side-panel-strip] [role=\"tab\"], .csg-editor-tab, [data-ctx-target=\"editor-tab\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:23356-23369",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_editor_tab) / sizeof(g_items_editor_tab[0])),
		g_items_editor_tab
	},
	{
		"diff_view_context",
		"Diff View Context Menu",
		".csg-diff-card, .csg-split-row, [data-diff-type], [data-ctx-target=\"diff-view\"], [data-ctx-target=\"diff\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:18773-18779,18935-18938,23457,30076-30077",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_diff_view) / sizeof(g_items_diff_view[0])),
		g_items_diff_view
	},
	{
		"terminal_viewport_context",
		"Terminal Viewport Context Menu",
		"[data-testid=\"terminal-active\"], .xterm, .csg-terminal-viewport, [data-ctx-target=\"terminal\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:23035-23037,22924-22925,15122,1781",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_terminal_viewport) / sizeof(g_items_terminal_viewport[0])),
		g_items_terminal_viewport
	},
	{
		"terminal_session_context",
		"Terminal Session Row Context Menu",
		"[data-testid^=\"bottom-terminal-panel-row\"], .csg-term-sidebar-row, [data-ctx-target=\"terminal-session\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:22921-22925",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_terminal_session) / sizeof(g_items_terminal_session[0])),
		g_items_terminal_session
	},
	{
		"output_panel_context",
		"Output Panel Context Menu",
		"[data-testid=\"output-panel\"], .csg-output-panel, [data-ctx-target=\"output\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:19109,23227,23264,7253,8275,18777",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_output_panel) / sizeof(g_items_output_panel[0])),
		g_items_output_panel
	},
	{
		"file_row_context",
		"File Row Context Menu",
		"[data-testid=\"changed-file-row\"], .csg-file-row, .csg-tree-row, [data-ctx-target=\"file-row\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:18938,18758-18784,3035,6181,30076-30077",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_file_row) / sizeof(g_items_file_row[0])),
		g_items_file_row
	},
	{
		"editable_input_context",
		"Editable Input Context Menu",
		".file-viewer-root input, .file-viewer-root textarea, [data-testid=\"comment-box-row\"] textarea, [data-ctx-target=\"editable\"]",
		"menu",
		CTX_OVERLAY_CLS,
		"main.js:8217,8274-8275; menu.js:84-93",
		CSG_CTX_EDITOR_Z_INDEX,
		(uint16_t)(sizeof(g_items_editable_input) / sizeof(g_items_editable_input[0])),
		g_items_editable_input
	}
};

/* -------------------------------------------------------------------------
 * Shared VDOM surface descriptor (csg_uikit_surface_t contract)
 * ------------------------------------------------------------------------- */
static const csg_uikit_token_t g_ctx_ed_tokens[] = {
	{ "--ctx-menu-bg",         "var(--card, #1c1d1f)" },
	{ "--ctx-menu-fg",         "var(--foreground, #e8e9ec)" },
	{ "--ctx-menu-border",     "var(--border, rgba(255,255,255,0.12))" },
	{ "--ctx-menu-hover-bg",   "var(--secondary, rgba(255,255,255,0.08))" },
	{ "--ctx-menu-muted-fg",   "var(--muted-foreground, #9aa0a6)" },
	{ "--ctx-menu-danger-fg",  "var(--destructive, #ef4444)" },
	{ "--ctx-menu-radius",     "12px" },
	{ "--ctx-menu-min-w",      "160px" },
	{ "--ctx-menu-z-index",    "2147482000" }
};

static const csg_uikit_node_t g_ctx_ed_nodes[] = {
	{ 1u, 0u, "div", "ctx-editor-portal", "csg-ctx-editor-portal", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ 2u, 1u, "div", "context-menu-popup", CTX_OVERLAY_CLS, "", 0.0f, 0.0f, 236.0f, 340.0f, 0u, 0u },
	{ 3u, 1u, "div", "context-submenu-popup", CTX_OVERLAY_CLS, "", 240.0f, 0.0f, 204.0f, 180.0f, CSG_CTX_ED_EV_SUB_FIND, CSG_CTX_ED_EV_CLICK },
	{ 4u, 2u, "div", "ctx-target-editor", "agy-overlay-group", "Editor Context Menu", 4.0f, 4.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_COPY, CSG_CTX_ED_EV_CLICK },
	{ 5u, 2u, "div", "ctx-target-tab", "agy-overlay-group", "Editor Tab Context Menu", 4.0f, 34.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_TAB_CLOSE, CSG_CTX_ED_EV_CLICK },
	{ 6u, 2u, "div", "ctx-target-diff", "agy-overlay-group", "Diff View Context Menu", 4.0f, 64.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_DIFF_COPY, CSG_CTX_ED_EV_CLICK },
	{ 7u, 2u, "div", "ctx-target-terminal", "agy-overlay-group", "Terminal Viewport Context Menu", 4.0f, 94.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_TERM_COPY, CSG_CTX_ED_EV_CLICK },
	{ 8u, 2u, "div", "ctx-target-term-session", "agy-overlay-group", "Terminal Session Row Context Menu", 4.0f, 124.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_TERM_ROW_SPLIT, CSG_CTX_ED_EV_CLICK },
	{ 9u, 2u, "div", "ctx-target-output", "agy-overlay-group", "Output Panel Context Menu", 4.0f, 154.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_OUT_COPY, CSG_CTX_ED_EV_CLICK },
	{ 10u, 2u, "div", "ctx-target-file-row", "agy-overlay-group", "File Row Context Menu", 4.0f, 184.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_FILE_OPEN_NEW_TAB, CSG_CTX_ED_EV_CLICK },
	{ 11u, 2u, "div", "ctx-target-editable", "agy-overlay-group", "Editable Input Context Menu", 4.0f, 214.0f, 228.0f, 28.0f, CSG_CTX_ED_EV_EDIT_COPY, CSG_CTX_ED_EV_CLICK }
};

static const csg_uikit_event_binding_t g_ctx_ed_events[] = {
	{ CSG_CTX_ED_EV_UNDO,              "click", "editor:undo" },
	{ CSG_CTX_ED_EV_REDO,              "click", "editor:redo" },
	{ CSG_CTX_ED_EV_CUT,               "click", "editor:cut" },
	{ CSG_CTX_ED_EV_COPY,              "click", "editor:copy" },
	{ CSG_CTX_ED_EV_PASTE,             "click", "editor:paste" },
	{ CSG_CTX_ED_EV_SELECT_ALL,        "click", "editor:select-all" },
	{ CSG_CTX_ED_EV_FIND_REFS,         "click", "editor:find-references" },
	{ CSG_CTX_ED_EV_ADD_TO_CHAT,       "click", "editor:ask_agent" },
	{ CSG_CTX_ED_EV_ADD_COMMENT,       "click", "editor:add-comment" },
	{ CSG_CTX_ED_EV_COPY_LINE_LINK,    "click", "editor:copy_line_link" },
	{ CSG_CTX_ED_EV_COPY_FILE_PATH,    "click", "editor:copy-file-path" },
	{ CSG_CTX_ED_EV_COPY_REL_PATH,     "click", "editor:copy_rel_path" },
	{ CSG_CTX_ED_EV_COPY_FILE_NAME,    "click", "editor:copy-file-name" },
	{ CSG_CTX_ED_EV_OPEN_EXT_EDITOR,   "click", "ipc:shell.openEditor" },
	{ CSG_CTX_ED_EV_REVEAL_FILE,       "click", "ipc:shell.reveal" },
	{ CSG_CTX_ED_EV_TOGGLE_WORD_WRAP,  "click", "editor:toggle_wrap" },
	{ CSG_CTX_ED_EV_OPEN_VIEW_SUBMENU, "click", "submenu:editor_view_options_sub" },
	{ CSG_CTX_ED_EV_SUB_FIND,          "click", "editor:toggle-find" },
	{ CSG_CTX_ED_EV_SUB_REFRESH,       "click", "editor:refresh-file" },
	{ CSG_CTX_ED_EV_SUB_COPY_CONTENT,  "click", "editor:copy-content" },
	{ CSG_CTX_ED_EV_SUB_DOWNLOAD,      "click", "editor:download-file" },
	{ CSG_CTX_ED_EV_SUB_VIEW_DIFF,     "click", "editor:toggle-diff" },
	{ CSG_CTX_ED_EV_SUB_TOGGLE_RTL,    "click", "editor:toggle-rtl" },
	{ CSG_CTX_ED_EV_TAB_KEEP_OPEN,     "click", "tab:keep-open" },
	{ CSG_CTX_ED_EV_TAB_TOGGLE_PIN,    "click", "tab:toggle-pin" },
	{ CSG_CTX_ED_EV_TAB_OPEN_NEW,      "click", "tab:open-in-new-tab" },
	{ CSG_CTX_ED_EV_TAB_COPY_PATH,     "click", "tab:copy-path" },
	{ CSG_CTX_ED_EV_TAB_CLOSE,         "click", "tab:close" },
	{ CSG_CTX_ED_EV_TAB_CLOSE_OTHERS,  "click", "tab:close-others" },
	{ CSG_CTX_ED_EV_TAB_CLOSE_LEFT,    "click", "tab:close-left" },
	{ CSG_CTX_ED_EV_TAB_CLOSE_RIGHT,   "click", "tab:close-right" },
	{ CSG_CTX_ED_EV_DIFF_COPY,         "click", "diff:copy_lines" },
	{ CSG_CTX_ED_EV_DIFF_ACCEPT_HUNK,  "click", "diff:accept_hunk" },
	{ CSG_CTX_ED_EV_DIFF_REVERT_HUNK,  "click", "diff:revert_hunk" },
	{ CSG_CTX_ED_EV_DIFF_COMMENT,      "click", "diff:add-line-comment" },
	{ CSG_CTX_ED_EV_DIFF_ASK_AGENT,    "click", "diff:ask_agent" },
	{ CSG_CTX_ED_EV_DIFF_OPEN_AT_LINE, "click", "diff:open_file" },
	{ CSG_CTX_ED_EV_DIFF_TOGGLE_SPLIT, "click", "diff:toggle_split" },
	{ CSG_CTX_ED_EV_DIFF_TOGGLE_EXP,   "click", "diff:toggle-expand-all" },
	{ CSG_CTX_ED_EV_DIFF_TOGGLE_WS,    "click", "diff:toggle-whitespace" },
	{ CSG_CTX_ED_EV_DIFF_STAGE,        "click", "diff:stage-change" },
	{ CSG_CTX_ED_EV_DIFF_UNSTAGE,      "click", "diff:unstage-change" },
	{ CSG_CTX_ED_EV_DIFF_COPY_PATH,    "click", "diff:copy-path" },
	{ CSG_CTX_ED_EV_TERM_COPY,         "click", "terminal:copy" },
	{ CSG_CTX_ED_EV_TERM_PASTE,        "click", "terminal:paste" },
	{ CSG_CTX_ED_EV_TERM_SELECT_ALL,   "click", "terminal:select_all" },
	{ CSG_CTX_ED_EV_TERM_ADD_TO_CHAT,  "click", "terminal:add-to-chat" },
	{ CSG_CTX_ED_EV_TERM_CLEAR,        "click", "terminal:clear" },
	{ CSG_CTX_ED_EV_TERM_SPLIT,        "click", "terminal:split" },
	{ CSG_CTX_ED_EV_TERM_KILL,         "click", "terminal:kill" },
	{ CSG_CTX_ED_EV_TERM_ROW_SPLIT,    "click", "terminal:split-session" },
	{ CSG_CTX_ED_EV_TERM_ROW_NEW,      "click", "terminal:new-session" },
	{ CSG_CTX_ED_EV_TERM_ROW_CLEAR,    "click", "terminal:clear-session" },
	{ CSG_CTX_ED_EV_TERM_ROW_KILL,     "click", "terminal:kill-session" },
	{ CSG_CTX_ED_EV_OUT_COPY,          "click", "output:copy-selection" },
	{ CSG_CTX_ED_EV_OUT_COPY_ALL,      "click", "output:copy-all" },
	{ CSG_CTX_ED_EV_OUT_SELECT_ALL,    "click", "output:select-all" },
	{ CSG_CTX_ED_EV_OUT_ATTACH_CHAT,   "click", "output:attach-to-chat" },
	{ CSG_CTX_ED_EV_OUT_TOGGLE_WRAP,   "click", "output:toggle-word-wrap" },
	{ CSG_CTX_ED_EV_OUT_CLEAR,         "click", "output:clear" },
	{ CSG_CTX_ED_EV_FILE_OPEN_NEW_TAB, "click", "file:open-in-new-tab" },
	{ CSG_CTX_ED_EV_FILE_VIEW_DIFF,    "click", "file:view-diff" },
	{ CSG_CTX_ED_EV_FILE_REVEAL,       "click", "ipc:shell.reveal" },
	{ CSG_CTX_ED_EV_FILE_COPY_PATH,    "click", "file:copy-path" },
	{ CSG_CTX_ED_EV_FILE_COPY_REL,     "click", "file:copy-relative-path" },
	{ CSG_CTX_ED_EV_FILE_ADD_TO_CHAT,  "click", "file:add-to-chat" },
	{ CSG_CTX_ED_EV_FILE_STAGE,        "click", "file:stage" },
	{ CSG_CTX_ED_EV_FILE_UNSTAGE,      "click", "file:unstage" },
	{ CSG_CTX_ED_EV_FILE_REVERT,       "click", "file:revert" },
	{ CSG_CTX_ED_EV_FILE_REFRESH,      "click", "file:refresh" },
	{ CSG_CTX_ED_EV_EDIT_UNDO,         "click", "page:undo" },
	{ CSG_CTX_ED_EV_EDIT_REDO,         "click", "page:redo" },
	{ CSG_CTX_ED_EV_EDIT_CUT,          "click", "page:cut" },
	{ CSG_CTX_ED_EV_EDIT_COPY,         "click", "page:copy" },
	{ CSG_CTX_ED_EV_EDIT_PASTE,        "click", "page:paste" },
	{ CSG_CTX_ED_EV_EDIT_DELETE,       "click", "page:delete" },
	{ CSG_CTX_ED_EV_EDIT_SELECT_ALL,   "click", "page:selectAll" }
};

static const csg_uikit_surface_t g_ctx_ed_surface = {
	"ctx-editor",
	g_ctx_ed_nodes,
	sizeof(g_ctx_ed_nodes) / sizeof(g_ctx_ed_nodes[0]),
	g_ctx_ed_tokens,
	sizeof(g_ctx_ed_tokens) / sizeof(g_ctx_ed_tokens[0]),
	g_ctx_ed_events,
	sizeof(g_ctx_ed_events) / sizeof(g_ctx_ed_events[0])
};

static const csg_ctx_ed_desc_t g_ctx_ed_desc = {
	CSG_CTX_EDITOR_ABI_VERSION,
	CSG_CTX_EDITOR_SURFACE_ID,
	&g_ctx_ed_surface,
	CSG_CTX_EDITOR_MENU_COUNT,
	g_ctx_ed_menus
};

const csg_uikit_surface_t *csg_uikit_ctx_editor_surface(void) {
	return &g_ctx_ed_surface;
}

const csg_ctx_ed_desc_t *csg_uikit_ctx_editor_descriptor(void) {
	return &g_ctx_ed_desc;
}

const csg_ctx_ed_menu_t *csg_uikit_ctx_editor_find_menu(const char *menu_id) {
	uint16_t i;
	if (!menu_id) {
		return NULL;
	}
	for (i = 0u; i < CSG_CTX_EDITOR_MENU_COUNT; ++i) {
		if (strcmp(g_ctx_ed_menus[i].id, menu_id) == 0) {
			return &g_ctx_ed_menus[i];
		}
	}
	return NULL;
}

const csg_ctx_ed_item_t *csg_uikit_ctx_editor_find_item(const csg_ctx_ed_menu_t *menu,
                                                        const char *item_id) {
	uint16_t i;
	if (!menu || !item_id) {
		return NULL;
	}
	for (i = 0u; i < menu->item_count; ++i) {
		if (strcmp(menu->items[i].id, item_id) == 0) {
			return &menu->items[i];
		}
	}
	return NULL;
}

const csg_ctx_ed_item_t *csg_uikit_ctx_editor_find_by_event(uint16_t event_id,
                                                            const csg_ctx_ed_menu_t **out_menu) {
	uint16_t m;
	uint16_t i;
	if (event_id == 0u) {
		return NULL;
	}
	for (m = 0u; m < CSG_CTX_EDITOR_MENU_COUNT; ++m) {
		const csg_ctx_ed_menu_t *menu = &g_ctx_ed_menus[m];
		for (i = 0u; i < menu->item_count; ++i) {
			if (menu->items[i].event_id == event_id) {
				if (out_menu) {
					*out_menu = menu;
				}
				return &menu->items[i];
			}
		}
	}
	return NULL;
}

void csg_ctx_ed_state_init(csg_ctx_ed_state_t *st) {
	if (!st) {
		return;
	}
	memset(st, 0, sizeof(*st));
	st->word_wrap = true;
	st->output_word_wrap = true;
}

bool csg_ctx_ed_open_menu(csg_ctx_ed_state_t *st, const char *menu_id) {
	const csg_ctx_ed_menu_t *menu;
	if (!st || !menu_id) {
		return false;
	}
	menu = csg_uikit_ctx_editor_find_menu(menu_id);
	if (!menu) {
		return false;
	}
	st->active_menu_id = menu->id;
	st->active_submenu_id = NULL;
	st->open = true;
	return true;
}

void csg_ctx_ed_close(csg_ctx_ed_state_t *st) {
	if (!st) {
		return;
	}
	st->active_menu_id = NULL;
	st->active_submenu_id = NULL;
	st->open = false;
}

bool csg_ctx_ed_dispatch(csg_ctx_ed_state_t *st, uint16_t event_id) {
	const csg_ctx_ed_menu_t *menu = NULL;
	const csg_ctx_ed_item_t *item;
	if (!st) {
		return false;
	}
	item = csg_uikit_ctx_editor_find_by_event(event_id, &menu);
	if (!item || item->kind == CSG_CTX_ED_ITEM_SEPARATOR) {
		return false;
	}
	if ((item->flags & CSG_CTX_ED_FLAG_DISABLED) != 0u) {
		return false;
	}

	st->last_event_id = event_id;
	st->last_action = item->action;
	st->dispatch_count += 1u;

	if (item->kind == CSG_CTX_ED_ITEM_SUBMENU && item->submenu_id) {
		st->active_submenu_id = item->submenu_id;
		st->open = true;
		return true;
	}

	switch (event_id) {
	case CSG_CTX_ED_EV_TOGGLE_WORD_WRAP:
		st->word_wrap = !st->word_wrap;
		break;
	case CSG_CTX_ED_EV_SUB_TOGGLE_RTL:
		st->rtl_mode = !st->rtl_mode;
		break;
	case CSG_CTX_ED_EV_TAB_TOGGLE_PIN:
		st->tab_pinned = !st->tab_pinned;
		break;
	case CSG_CTX_ED_EV_DIFF_TOGGLE_SPLIT:
		st->split_diff = !st->split_diff;
		break;
	case CSG_CTX_ED_EV_DIFF_TOGGLE_EXP:
		st->expand_all_diffs = !st->expand_all_diffs;
		break;
	case CSG_CTX_ED_EV_DIFF_TOGGLE_WS:
		st->ignore_whitespace = !st->ignore_whitespace;
		break;
	case CSG_CTX_ED_EV_OUT_TOGGLE_WRAP:
		st->output_word_wrap = !st->output_word_wrap;
		break;
	default:
		break;
	}

	st->open = false;
	st->active_submenu_id = NULL;
	(void)menu;
	return true;
}
