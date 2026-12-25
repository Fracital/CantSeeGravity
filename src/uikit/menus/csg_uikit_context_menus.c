#include "uikit/menus/csg_uikit_context_menus.h"

#include <string.h>

/*
 * Exhaustive static-const context menu table covering all 16 additional
 * reference menus from parity/reverse/asar/dist/{menu,tray,main}.js and
 * parity/reverse/bundles/main.js. Zero heap allocs, zero idle timers.
 */

/* 1. Application / Logo Chevron Menu (menu.js + main.js @12056265 app-logo-menu) */
static const csg_ctx_menu_item_t k_ctx_app_logo[] = {
	{ "app_new_window",    "New Window",              "Ctrl+Shift+N", "open_new_tab", "menuitem", NULL, "ipc:window.new",            1401u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_open_folder",   "Open Folder...",          "Ctrl+O",       "folder",       "menuitem", NULL, "ipc:dialog.open_folder",    1402u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_cmd_palette",   "Command Palette",         "Ctrl+Shift+P", "search",       "menuitem", NULL, "cmd:openCommandPalette",    1403u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_wsl_connect",   "Connect to WSL",          NULL,           NULL,           "menuitem", "wsl_distros_submenu", "ipc:wsl.list_distros", 1404u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_HAS_SUBMENU },
	{ "app_reopen_local",  "Reopen Locally",          NULL,           NULL,           "menuitem", NULL, "ipc:wsl.reopen_locally",    1405u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_sep_1",         NULL,                      NULL,           NULL,           "separator",NULL, NULL,                        0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "app_undo",          "Undo",                    "Ctrl+Z",       NULL,           "menuitem", NULL, "page:undo",                 1406u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_redo",          "Redo",                    "Ctrl+Shift+Z", NULL,           "menuitem", NULL, "page:redo",                 1407u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_cut",           "Cut",                     "Ctrl+X",       NULL,           "menuitem", NULL, "page:cut",                  1408u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_copy",          "Copy",                    "Ctrl+C",       "copy",         "menuitem", NULL, "page:copy",                 1409u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_paste",         "Paste",                   "Ctrl+V",       NULL,           "menuitem", NULL, "page:paste",                1410u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_select_all",    "Select All",              "Ctrl+A",       NULL,           "menuitem", NULL, "page:selectAll",            1411u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_sep_2",         NULL,                      NULL,           NULL,           "separator",NULL, NULL,                        0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "app_zoom_in",       "Zoom In",                 "Ctrl+=",       NULL,           "menuitem", NULL, "ipc:hub-zoom-in",           1412u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_zoom_out",      "Zoom Out",                "Ctrl+-",       NULL,           "menuitem", NULL, "ipc:hub-zoom-out",          1413u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_reset_zoom",    "Actual Size",             "Ctrl+0",       NULL,           "menuitem", NULL, "ipc:hub-reset-zoom",        1414u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_reload",        "Reload",                  "Ctrl+R",       "refresh",      "menuitem", NULL, "page:reload",               1415u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_devtools",      "Toggle Developer Tools",  "Ctrl+Shift+I", NULL,           "menuitem", NULL, "ipc:hub-toggle-devtools",   1416u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_sep_3",         NULL,                      NULL,           NULL,           "separator",NULL, NULL,                        0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "app_updates",       "Check for Updates",       NULL,           "refresh",      "menuitem", NULL, "ipc:updater.check",         1417u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "app_docs",          "Docs",                    NULL,           "globe",        "menuitem", NULL, "url:https://antigravity.google/docs", 1418u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 2. System Tray Context Menu (asar/dist/tray.js + asar/dist/main.js) */
static const csg_ctx_menu_item_t k_ctx_tray[] = {
	{ "tray_running_agents", "No agents running",  NULL, NULL, "menuitem",  NULL, NULL,                   1420u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DISABLED },
	{ "tray_sep_1",          NULL,                 NULL, NULL, "separator", NULL, NULL,                   0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "tray_toggle",         "Toggle Antigravity", NULL, NULL, "menuitem",  NULL, "ipc:tray.toggle",      1421u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tray_wsl",            "Connect to WSL",     NULL, NULL, "menuitem",  "wsl_distros_submenu", "ipc:wsl.list_distros", 1422u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_HAS_SUBMENU },
	{ "tray_quit",           "Quit",               "Ctrl+Q", NULL, "menuitem", NULL, "ipc:app.quit",      1423u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 3. Chat Message / Bubble Context Menu (main.js @4950540 C2b + @8948000) */
static const csg_ctx_menu_item_t k_ctx_chat_message[] = {
	{ "msg_copy",          "Copy Message",          "Ctrl+C", "copy",       "menuitem", NULL, "chat:copy_message",     1430u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "msg_copy_md",       "Copy as Markdown",      NULL,     "copy",       "menuitem", NULL, "chat:copy_markdown",    1431u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "msg_quote_reply",   "Quote Reply",           NULL,     "at_sign",    "menuitem", NULL, "chat:quote_reply",      1432u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "msg_sep_1",         NULL,                    NULL,     NULL,         "separator",NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "msg_retry",         "Retry from Here",       NULL,     "refresh",    "menuitem", NULL, "chat:retry_step",       1433u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "msg_revert",        "Revert to Here",        NULL,     "unpin",      "menuitem", NULL, "chat:revert_step",      1434u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "msg_fork",          "Fork Conversation",     NULL,     "git_fork",   "menuitem", "conversation_fork_submenu", "chat:fork_step", 1435u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_HAS_SUBMENU },
	{ "msg_sep_2",         NULL,                    NULL,     NULL,         "separator",NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "msg_raw_step",      "Inspect Step JSON",     NULL,     "info",       "menuitem", NULL, "chat:inspect_step",     1436u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 4. Link Context Menu (main.js ILb / link-context-menu-default-hint) */
static const csg_ctx_menu_item_t k_ctx_link[] = {
	{ "link_open_preview",  "Open in Browser Pane",   "Default", "globe",        "menuitem", NULL, "browser:open_pane",     1440u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "link_open_external", "Open in System Browser", NULL,      "open_new_tab", "menuitem", NULL, "ipc:shell.openExternal",1441u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "link_sep_1",         NULL,                     NULL,      NULL,           "separator",NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "link_copy_url",      "Copy Link Address",      NULL,      "copy",         "menuitem", NULL, "clipboard:copy_url",    1442u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "link_bookmark",      "Bookmark Link",          NULL,      "paperclip",    "menuitem", NULL, "browser:bookmark_url",  1443u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 5. Markdown Table Context Menu (main.js @5546741 markdown-table-menu) */
static const csg_ctx_menu_item_t k_ctx_markdown_table[] = {
	{ "tbl_copy_md",    "Copy as Markdown",    NULL, "copy",       "menuitem", NULL, "table:copy_markdown", 1445u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "tbl_width_full", "Expand to Full Width",NULL, "split_pane", "menuitem", NULL, "table:toggle_width",  1446u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 6. Media Overflow Context Menu (main.js media-overflow-menu) */
static const csg_ctx_menu_item_t k_ctx_media[] = {
	{ "media_open",     "Open Full Size",         NULL, "open_new_tab", "menuitem", NULL, "media:open_full",   1450u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "media_copy",     "Copy Image",             NULL, "copy",         "menuitem", NULL, "media:copy_image",  1451u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "media_download", "Download",               NULL, "paperclip",    "menuitem", NULL, "media:download",    1452u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "media_reveal",   "Reveal in File Manager", NULL, "folder",       "menuitem", NULL, "ipc:shell.reveal",  1453u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 7. Project Row Context Menu (main.js @11562155 bye / fye) */
static const csg_ctx_menu_item_t k_ctx_project_row[] = {
	{ "proj_sort_hdr",  "Sort By",                NULL, NULL,            "presentation",  NULL, NULL,                    0u,    CSG_MENU_ITEM_HEADER,    CSG_MENU_FLAG_NONE },
	{ "proj_sort_upd",  "Last Updated",           NULL, NULL,            "menuitemradio", NULL, "project:sort_updated",  1460u, CSG_MENU_ITEM_RADIO,     CSG_MENU_FLAG_CHECKED },
	{ "proj_sort_prm",  "Last Prompt",            NULL, NULL,            "menuitemradio", NULL, "project:sort_prompt",   1461u, CSG_MENU_ITEM_RADIO,     CSG_MENU_FLAG_NONE },
	{ "proj_sort_man",  "Manual Order",           NULL, NULL,            "menuitemradio", NULL, "project:sort_manual",   1462u, CSG_MENU_ITEM_RADIO,     CSG_MENU_FLAG_NONE },
	{ "proj_sep_1",     NULL,                     NULL, NULL,            "separator",     NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "proj_pin",       "Pin Project",            NULL, "unpin",         "menuitem",      NULL, "project:toggle_pin",    1463u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_copy",      "Copy Path",              NULL, "copy",          "menuitem",      NULL, "project:copy_path",     1464u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_settings",  "Project Settings",       NULL, "advanced",      "menuitem",      NULL, "route:/settings/project", 1465u, CSG_MENU_ITEM_ACTION,  CSG_MENU_FLAG_NONE },
	{ "proj_reveal",    "Reveal in File Manager", NULL, "folder",        "menuitem",      NULL, "ipc:shell.reveal",      1466u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_rename",    "Rename",                 NULL, "pencil",        "menuitem",      NULL, "project:rename",        1467u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_move_up",   "Move Up",                NULL, NULL,            "menuitem",      NULL, "project:move_up",       1468u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_move_down", "Move Down",              NULL, NULL,            "menuitem",      NULL, "project:move_down",     1469u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_archive",   "Archive",                NULL, "archive",       "menuitem",      NULL, "project:archive",       1470u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "proj_delete",    "Delete",                 NULL, "trash",         "menuitem",      NULL, "project:delete",        1471u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DESTRUCTIVE }
};

/* 8. Conversation Copy Submenu (main.js @10256330 conversation-copy-submenu) */
static const csg_ctx_menu_item_t k_ctx_conv_copy_sub[] = {
	{ "ccopy_link",       "Copy Link",                   NULL, "copy", "menuitem", NULL, "conv:copy_link",       1475u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "ccopy_id",         "Copy Conversation ID",        NULL, "copy", "menuitem", NULL, "conv:copy_id",         1476u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "ccopy_transcript", "Copy Transcript as Markdown", NULL, "copy", "menuitem", NULL, "conv:copy_transcript", 1477u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 9. Conversation Fork Submenu (main.js @10256330) */
static const csg_ctx_menu_item_t k_ctx_conv_fork_sub[] = {
	{ "cfork_here",     "Fork Conversation",    NULL, "git_fork",     "menuitem", NULL, "conv:fork_here",     1480u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "cfork_worktree", "Fork in New Worktree", NULL, "git_fork",     "menuitem", NULL, "conv:fork_worktree", 1481u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "cfork_new_tab",  "Fork in New Tab",      NULL, "open_new_tab", "menuitem", NULL, "conv:fork_new_tab",  1482u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 10. Conversation Split Submenu (main.js @10256330 conversation-split-submenu) */
static const csg_ctx_menu_item_t k_ctx_conv_split_sub[] = {
	{ "csplit_right", "Split Right", NULL, "split_pane", "menuitem", NULL, "conv:split_right", 1485u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "csplit_left",  "Split Left",  NULL, "split_pane", "menuitem", NULL, "conv:split_left",  1486u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE },
	{ "csplit_down",  "Split Down",  NULL, "split_pane", "menuitem", NULL, "conv:split_down",  1487u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE }
};

/* 11. File Viewer / Editor Context Menu (main.js @8569642 file-viewer-root) */
static const csg_ctx_menu_item_t k_ctx_file_viewer[] = {
	{ "fv_copy",       "Copy",                     "Ctrl+C", "copy",         "menuitem", NULL, "editor:copy",            1490u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_copy_link",  "Copy Line Link",           NULL,     "copy",         "menuitem", NULL, "editor:copy_line_link",  1491u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_copy_path",  "Copy Relative Path",       NULL,     "copy",         "menuitem", NULL, "editor:copy_rel_path",   1492u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_sep_1",      NULL,                       NULL,     NULL,           "separator",NULL, NULL,                     0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "fv_ask_agent",  "Ask Agent About Selection",NULL,     "at_sign",      "menuitem", NULL, "editor:ask_agent",       1493u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_open_ext",   "Open in External Editor",  NULL,     "open_new_tab", "menuitem", NULL, "ipc:shell.openEditor",   1494u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_reveal",     "Reveal in File Manager",   NULL,     "folder",       "menuitem", NULL, "ipc:shell.reveal",       1495u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "fv_sep_2",      NULL,                       NULL,     NULL,           "separator",NULL, NULL,                     0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "fv_word_wrap",  "Toggle Word Wrap",         "Alt+Z",  NULL,           "menuitemcheckbox", NULL, "editor:toggle_wrap", 1496u, CSG_MENU_ITEM_CHECKBOX, CSG_MENU_FLAG_CHECKED }
};

/* 12. Diff View Context Menu (TurnDiff / WorkspaceFile diff) */
static const csg_ctx_menu_item_t k_ctx_diff_view[] = {
	{ "diff_copy",       "Copy Selected Lines",    "Ctrl+C", "copy",         "menuitem", NULL, "diff:copy_lines",       1500u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "diff_accept",     "Accept Hunk",            NULL,     "check",        "menuitem", NULL, "diff:accept_hunk",      1501u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "diff_revert",     "Revert Hunk",            NULL,     "unpin",        "menuitem", NULL, "diff:revert_hunk",      1502u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DESTRUCTIVE },
	{ "diff_sep_1",      NULL,                     NULL,     NULL,           "separator",NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "diff_open_file",  "Open File at Line",      NULL,     "open_new_tab", "menuitem", NULL, "diff:open_file",        1503u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "diff_side_by",    "Side-by-Side Diff",      NULL,     "split_pane",   "menuitemcheckbox", NULL, "diff:toggle_split", 1504u, CSG_MENU_ITEM_CHECKBOX, CSG_MENU_FLAG_NONE },
	{ "diff_ask_agent",  "Ask Agent About Diff",   NULL,     "at_sign",      "menuitem", NULL, "diff:ask_agent",        1505u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 13. Terminal Context Menu (main.js @11745796 + @11785137 terminal-active) */
static const csg_ctx_menu_item_t k_ctx_terminal[] = {
	{ "term_copy",   "Copy",           "Ctrl+Shift+C", "copy",       "menuitem", NULL, "terminal:copy",       1510u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "term_paste",  "Paste",          "Ctrl+Shift+V", NULL,         "menuitem", NULL, "terminal:paste",      1511u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "term_select", "Select All",     NULL,           NULL,         "menuitem", NULL, "terminal:select_all", 1512u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "term_clear",  "Clear Terminal", "Ctrl+L",       NULL,         "menuitem", NULL, "terminal:clear",      1513u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "term_sep_1",  NULL,             NULL,           NULL,         "separator",NULL, NULL,                  0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "term_split",  "Split Terminal", NULL,           "split_pane", "menuitem", NULL, "terminal:split",      1514u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "term_kill",   "Kill Terminal",  NULL,           "trash",      "menuitem", NULL, "terminal:kill",       1515u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DESTRUCTIVE }
};

/* 14. Tool Call / Artifact Card Context Menu (main.js @8839594 artifact-card) */
static const csg_ctx_menu_item_t k_ctx_tool_call[] = {
	{ "tool_copy_out",   "Copy Command / Output", NULL, "copy",         "menuitem", NULL, "tool:copy_output",     1520u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tool_open_art",   "Open Artifact",         NULL, "open_new_tab", "menuitem", NULL, "tool:open_artifact",   1521u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tool_open_pane",  "Open in Browser Pane",  NULL, "globe",        "menuitem", NULL, "browser:open_pane",    1522u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tool_reveal",     "Reveal Output File",    NULL, "folder",       "menuitem", NULL, "ipc:shell.reveal",     1523u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tool_sep_1",      NULL,                    NULL, NULL,           "separator",NULL, NULL,                   0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "tool_rerun",      "Re-run Tool",           NULL, "refresh",      "menuitem", NULL, "tool:rerun",           1524u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "tool_ask_agent",  "Ask Agent About Result",NULL, "at_sign",      "menuitem", NULL, "tool:ask_agent",       1525u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 15. Agent / Subagent Row Context Menu (main.js @11569154 new-agent-menu) */
static const csg_ctx_menu_item_t k_ctx_agent_row[] = {
	{ "ag_switch",       "Switch to Agent",             NULL, "plugins",      "menuitem", NULL, "agent:switch",            1530u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "ag_open_tab",     "Open Agent in New Tab",       NULL, "open_new_tab", "menuitem", NULL, "agent:open_new_tab",      1531u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "ag_new_personal", "New Personal Agent",          NULL, "pencil",       "menuitem", NULL, "agent:new_personal",      1532u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "ag_new_team",     "New Team Agent",              NULL, "plugins",      "menuitem", NULL, "agent:new_team",          1533u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "ag_sep_1",        NULL,                          NULL, NULL,           "separator",NULL, NULL,                      0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "ag_cancel",       "Cancel Running Turn",         NULL, "trash",        "menuitem", NULL, "agent:cancel_turn",       1534u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DESTRUCTIVE },
	{ "ag_transcript",   "Inspect Subagent Transcript", NULL, "info",         "menuitem", NULL, "agent:inspect_transcript",1535u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE }
};

/* 16. JJ Worktree / Environment Selector Menu (main.js @10516142 jj-worktree-menu) */
static const csg_ctx_menu_item_t k_ctx_jj_worktree[] = {
	{ "wt_local",    "Local Checkout",     NULL, "folder_project", "menuitem", NULL, "worktree:select_local", 1540u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_CHECKED },
	{ "wt_new",      "New Worktree",       NULL, "git_fork",       "menuitem", NULL, "worktree:create_new",   1541u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE },
	{ "wt_sep_1",    NULL,                 NULL, NULL,             "separator",NULL, NULL,                    0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE },
	{ "wt_previous", "Previous Worktrees", NULL, "refresh",        "menuitem", "jj_previous_worktrees_menu", "worktree:list_previous", 1542u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_HAS_SUBMENU }
};

static const csg_ctx_menu_def_t k_context_menus[CSG_CTX_TARGET_COUNT] = {
	{ "app_logo_menu",            "Application Menu",    "app-logo",       "parity/reverse/asar/dist/menu.js + main.js@12056265", CSG_CTX_TARGET_APP_LOGO,       CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_app_logo) / sizeof(k_ctx_app_logo[0])),             k_ctx_app_logo },
	{ "tray_context_menu",        "System Tray",         "tray",           "parity/reverse/asar/dist/tray.js + asar/dist/main.js",CSG_CTX_TARGET_TRAY,           CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_tray) / sizeof(k_ctx_tray[0])),                     k_ctx_tray },
	{ "chat_message_context_menu","Message Actions",     "chat-message",   "parity/reverse/bundles/main.js@4950540,8948000",      CSG_CTX_TARGET_CHAT_MESSAGE,   CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_chat_message) / sizeof(k_ctx_chat_message[0])),     k_ctx_chat_message },
	{ "link_context_menu",        "Link Actions",        "link",           "parity/reverse/bundles/main.js#ILb",                  CSG_CTX_TARGET_LINK,           CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_link) / sizeof(k_ctx_link[0])),                     k_ctx_link },
	{ "markdown_table_menu",      "Table Actions",       "markdown-table", "parity/reverse/bundles/main.js@5546741",              CSG_CTX_TARGET_MARKDOWN_TABLE, CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_markdown_table) / sizeof(k_ctx_markdown_table[0])), k_ctx_markdown_table },
	{ "media_overflow_menu",      "Media Actions",       "media",          "parity/reverse/bundles/main.js#media-overflow-menu",  CSG_CTX_TARGET_MEDIA,          CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_media) / sizeof(k_ctx_media[0])),                   k_ctx_media },
	{ "project_row_context_menu", "Project Actions",     "project-row",    "parity/reverse/bundles/main.js@11562155",             CSG_CTX_TARGET_PROJECT_ROW,    CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_project_row) / sizeof(k_ctx_project_row[0])),       k_ctx_project_row },
	{ "conversation_copy_submenu","Copy",                "conv-copy-sub",  "parity/reverse/bundles/main.js@10256330",             CSG_CTX_TARGET_CONV_COPY_SUB,  CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_conv_copy_sub) / sizeof(k_ctx_conv_copy_sub[0])),   k_ctx_conv_copy_sub },
	{ "conversation_fork_submenu","Fork",                "conv-fork-sub",  "parity/reverse/bundles/main.js@10256330",             CSG_CTX_TARGET_CONV_FORK_SUB,  CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_conv_fork_sub) / sizeof(k_ctx_conv_fork_sub[0])),   k_ctx_conv_fork_sub },
	{ "conversation_split_submenu","Split",              "conv-split-sub", "parity/reverse/bundles/main.js@10256330",             CSG_CTX_TARGET_CONV_SPLIT_SUB, CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_conv_split_sub) / sizeof(k_ctx_conv_split_sub[0])), k_ctx_conv_split_sub },
	{ "file_viewer_context_menu", "Editor Actions",      "file-viewer",    "parity/reverse/bundles/main.js@8569642",              CSG_CTX_TARGET_FILE_VIEWER,    CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_file_viewer) / sizeof(k_ctx_file_viewer[0])),       k_ctx_file_viewer },
	{ "diff_view_context_menu",   "Diff Actions",        "diff-view",      "parity/reverse/bundles/main.js#TurnDiff",             CSG_CTX_TARGET_DIFF_VIEW,      CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_diff_view) / sizeof(k_ctx_diff_view[0])),           k_ctx_diff_view },
	{ "terminal_context_menu",    "Terminal Actions",    "terminal",       "parity/reverse/bundles/main.js@11745796,11785137",    CSG_CTX_TARGET_TERMINAL,       CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_terminal) / sizeof(k_ctx_terminal[0])),             k_ctx_terminal },
	{ "tool_call_card_context_menu","Tool Call Actions", "tool-call-card", "parity/reverse/bundles/main.js@8839594",              CSG_CTX_TARGET_TOOL_CALL_CARD, CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_tool_call) / sizeof(k_ctx_tool_call[0])),           k_ctx_tool_call },
	{ "agent_row_context_menu",   "Agent Actions",       "agent-row",      "parity/reverse/bundles/main.js@11569154",             CSG_CTX_TARGET_AGENT_ROW,      CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_agent_row) / sizeof(k_ctx_agent_row[0])),           k_ctx_agent_row },
	{ "jj_worktree_menu",         "Worktree Selector",   "jj-worktree",    "parity/reverse/bundles/main.js@10516142",             CSG_CTX_TARGET_JJ_WORKTREE,    CSG_MENU_Z_INDEX, (uint16_t)(sizeof(k_ctx_jj_worktree) / sizeof(k_ctx_jj_worktree[0])),       k_ctx_jj_worktree }
};

uint16_t csg_uikit_context_menus_count(void) {
	return (uint16_t)CSG_CTX_TARGET_COUNT;
}

const csg_ctx_menu_def_t *csg_uikit_context_menu_get(uint16_t index) {
	if (index >= (uint16_t)CSG_CTX_TARGET_COUNT) return NULL;
	return &k_context_menus[index];
}

const csg_ctx_menu_def_t *csg_uikit_context_menu_find(const char *id) {
	if (!id) return NULL;
	for (uint16_t i = 0; i < (uint16_t)CSG_CTX_TARGET_COUNT; i++) {
		if (strcmp(k_context_menus[i].id, id) == 0) {
			return &k_context_menus[i];
		}
	}
	return NULL;
}

const csg_ctx_menu_def_t *csg_uikit_context_menu_for_target(csg_ctx_target_t target) {
	if ((unsigned)target >= (unsigned)CSG_CTX_TARGET_COUNT) return NULL;
	return &k_context_menus[(unsigned)target];
}

const csg_ctx_menu_item_t *csg_uikit_context_menu_item_find(const csg_ctx_menu_def_t *menu,
                                                            const char *item_id) {
	if (!menu || !item_id) return NULL;
	for (uint16_t i = 0; i < menu->item_count; i++) {
		if (menu->items[i].id && strcmp(menu->items[i].id, item_id) == 0) {
			return &menu->items[i];
		}
	}
	return NULL;
}

const char *csg_uikit_context_menus_resolve_action(const char *menu_id, const char *item_id) {
	const csg_ctx_menu_def_t *menu = csg_uikit_context_menu_find(menu_id);
	const csg_ctx_menu_item_t *item = csg_uikit_context_menu_item_find(menu, item_id);
	if (!item) return NULL;
	if ((item->flags & CSG_MENU_FLAG_DISABLED) != 0) return NULL;
	if (item->kind == CSG_MENU_ITEM_HEADER || item->kind == CSG_MENU_ITEM_SEPARATOR) return NULL;
	return item->action;
}
