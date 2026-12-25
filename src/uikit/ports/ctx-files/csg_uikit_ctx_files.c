#include "uikit/ports/ctx-files/csg_uikit_ctx_files.h"

#include <string.h>

static void csg_copy_str(char *dst, size_t cap, const char *src) {
	size_t i = 0;
	if (!dst || cap == 0) {
		return;
	}
	if (!src) {
		dst[0] = '\0';
		return;
	}
	while (i + 1u < cap && src[i] != '\0') {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

/* -------------------------------------------------------------------------
 * Menu 1: Sidebar Project / Workspace Row Context Menu
 * Reference: parity/reverse/bundles/main.js:22561-22568, 22781, 22792-22801
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_sidebar_project_row[] = {
	{ "proj_pin",       "Pin Project",            "", "keep",         "group-header-pin-item",      "", "ctx_files:project.toggle_pin",            "main.js:22561,22798", 2600u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_copy_name", "Copy Project Name",      "", "content_copy", "group-header-copy-item",     "", "ctx_files:project.copy_name",             "main.js:22561,22799", 2601u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_settings",  "Project Settings",       "", "settings",     "group-header-settings-item", "", "ctx_files:project.open_settings",         "main.js:22561,22799", 2602u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_reveal",    "Reveal in File Manager", "", "folder_open",  "group-header-reveal-item",   "", "ctx_files:project.reveal_in_file_manager","main.js:22561,22797", 2603u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_open_ide",  "Open in IDE",            "", "open_in_new",  "group-header-cider-item",    "", "ctx_files:project.open_in_ide",           "main.js:22562,22797", 2604u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_rename",    "Rename",                 "", "edit",         "group-header-rename-item",   "", "ctx_files:project.rename",                "main.js:22562",       2605u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_move_up",   "Move Up",                "", "arrow_upward", "group-header-move-up-item",  "", "ctx_files:project.move_up",               "main.js:22562",       2606u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_move_down", "Move Down",              "", "arrow_downward","group-header-move-down-item","","ctx_files:project.move_down",             "main.js:22563",       2607u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_archive",   "Archive Project",        "", "archive",      "group-header-archive-item",  "", "ctx_files:project.archive",               "main.js:22563,22800", 2608u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "proj_delete",    "Delete Project",         "", "delete",       "group-header-delete-item",   "", "ctx_files:project.delete",                "main.js:22563,22800", 2609u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_DESTRUCTIVE }
};

/* -------------------------------------------------------------------------
 * Menu 2: Sidebar Conversation Row Context Menu & More Menu
 * Reference: parity/reverse/bundles/main.js:20135-20165, 20186
 *            web/ui/menus/captures/16_conversation_more.json
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_conversation_row[] = {
	{ "conv_rename",          "Rename",              "",             "edit",                   "conversation-rename-menu-item",          "",                     "ctx_files:conversation.rename",              "main.js:20144",       2610u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_pin",             "Unpin",               "Alt+Shift+P",  "keep_off",               "conversation-pin-menu-item",             "",                     "ctx_files:conversation.toggle_pin",          "main.js:20144",       2611u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_pin_workspace",   "Pin Entire Project",  "",             "keep",                   "conversation-pin-workspace-menu-item",   "",                     "ctx_files:conversation.toggle_pin_workspace","main.js:20144",       2612u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_mark_unread",     "Mark Unread",         "",             "mark_chat_unread",       "conversation-mark-read-menu-item",       "",                     "ctx_files:conversation.toggle_unread",       "main.js:20144",       2613u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_move_to_group",   "Move to Group",       "",             "folder",                 "conversation-groups-submenu",            "conv_group_submenu",   "ctx_files:conversation.move_to_group",       "main.js:20116,20148", 2614u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "conv_move_to_project", "Move to Project",     "",             "cloud",                  "conversation-projects-submenu",          "conv_project_submenu", "ctx_files:conversation.move_to_project",     "main.js:20124,20148", 2615u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "conv_sep_1",           "",                    "",             "",                       "",                                       "",                     "",                                           "main.js:20148",       0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "conv_open_new_tab",    "Open in New Tab",     "",             "open_in_new",            "conversation-open-in-new-tab-menu-item", "",                     "ctx_files:conversation.open_in_new_tab",     "main.js:20147",       2616u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_copy_link",       "Copy Link",           "",             "link",                   "conversation-copy-link-menu-item",       "",                     "ctx_files:conversation.copy_link",           "main.js:20145",       2617u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_copy",            "Copy",                "",             "content_copy",           "conversation-copy-submenu",              "conv_copy_submenu",    "ctx_files:conversation.copy_submenu",        "main.js:20130,20145", 2618u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "conv_fork",            "Fork",                "",             "fork_left",              "conversation-fork-submenu",              "conv_fork_submenu",    "ctx_files:conversation.fork_submenu",        "main.js:20115,20145", 2619u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "conv_split",           "Split",               "",             "splitscreen_vertical_add","conversation-split-submenu",            "conv_split_submenu",   "ctx_files:conversation.split_submenu",       "main.js:20127,20146", 2620u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "conv_share",           "Share",               "",             "link_2",                 "conversation-share-menu-item",           "",                     "ctx_files:conversation.share",               "main.js:20147",       2621u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_sep_2",           "",                    "",             "",                       "",                                       "",                     "",                                           "main.js:20148",       0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "conv_stop",            "Stop",                "",             "stop_circle",            "conversation-stop-menu-item",            "",                     "ctx_files:conversation.stop",                "main.js:20148",       2622u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_archive",         "Archive",             "Ctrl+Shift+A", "archive",                "conversation-archive-menu-item",         "",                     "ctx_files:conversation.archive",             "main.js:20148",       2623u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "conv_delete",          "Delete",              "",             "delete",                 "conversation-delete-menu-item",          "",                     "ctx_files:conversation.delete",              "main.js:20149",       2624u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_DESTRUCTIVE },
	{ "conv_restore",         "Restore",             "",             "unarchive",              "conversation-restore-menu-item",         "",                     "ctx_files:conversation.restore",             "main.js:20141",       2625u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_ARCHIVED },
	{ "conv_delete_perm",     "Delete Permanently",  "",             "delete",                 "conversation-delete-menu-item",          "",                     "ctx_files:conversation.delete_permanently",  "main.js:20141",       2626u, CSG_CTX_KIND_ACTION,    (uint8_t)(CSG_CTX_FLAG_ARCHIVED | CSG_CTX_FLAG_DESTRUCTIVE) },
	{ "conv_resolve",         "Resolve",             "",             "check",                  "conversation-resolve-menu-item",         "",                     "ctx_files:conversation.resolve",             "main.js:20142",       2627u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_INBOX },
	{ "conv_snooze",          "Snooze",              "",             "schedule",               "conversation-snooze-submenu",            "conv_snooze_submenu",  "ctx_files:conversation.snooze_submenu",      "main.js:20142",       2628u, CSG_CTX_KIND_SUBMENU,   (uint8_t)(CSG_CTX_FLAG_INBOX | CSG_CTX_FLAG_HAS_SUBMENU) }
};

/* -------------------------------------------------------------------------
 * Menu 3: Conversation Submenus (Copy, Fork, Split, Group, Project, Snooze)
 * Reference: main.js:20130 (D6d), 17674/20115 (Hxd/q6d), 20127 (B6d),
 *            20116 (s6d), 20124 (A6d), 16746 (Lhd)
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_conv_submenus[] = {
	{ "copy_link",          "Conversation Link",         "",             "link",         "conversation-copy-link",           "", "ctx_files:copy.conversation_link",    "main.js:20130",       2629u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "copy_name",          "Conversation Name",         "",             "content_copy", "conversation-copy-name",           "", "ctx_files:copy.conversation_name",    "main.js:20131",       2630u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "copy_id",            "Conversation ID",           "",             "content_copy", "conversation-copy-id",             "", "ctx_files:copy.conversation_id",      "main.js:20131",       2631u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "copy_workspace_name","Workspace Name",            "",             "content_copy", "conversation-copy-workspace-name", "", "ctx_files:copy.workspace_name",       "main.js:20131",       2632u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "copy_project_name",  "Project Name",              "",             "content_copy", "conversation-copy-project-name",   "", "ctx_files:copy.project_name",         "main.js:20131",       2633u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "fork_current",       "Fork in Current Workspace", "",             "fork_left",    "conversation-fork-current",        "", "ctx_files:fork.current_workspace",    "main.js:17674,20115", 2634u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "fork_shared",        "Fork in Shared Workspace",  "",             "fork_left",    "conversation-fork-shared",         "", "ctx_files:fork.shared_workspace",     "main.js:17674,20115", 2635u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "fork_new_workspace", "Fork in New Workspace",     "",             "fork_left",    "conversation-fork-new-workspace",  "", "ctx_files:fork.new_workspace",        "main.js:17674,20115", 2636u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "split_right",        "Split Right",               "Ctrl+\\",      "splitscreen_vertical_add","conversation-split-split-right",   "", "ctx_files:split.right",       "main.js:20127",       2637u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "split_down",         "Split Down",                "Ctrl+Shift+\\","splitscreen_vertical_add","conversation-split-split-down",    "", "ctx_files:split.down",        "main.js:20127",       2638u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "split_replace_new",  "Replace with New",          "",             "open_in_new",  "conversation-split-replace-with-new","", "ctx_files:split.replace_with_new",    "main.js:20128",       2639u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "split_remove",       "Remove from Split",         "",             "close",        "conversation-split-remove-from-split","", "ctx_files:split.remove_from_split",  "main.js:20128",       2640u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_SPLIT_ONLY },
	{ "group_new",          "New Group",                 "",             "add",          "conversation-groups-new",          "", "ctx_files:group_sub.new_group",       "main.js:20116",       2641u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "group_remove",       "Remove from Group",         "",             "remove",       "conversation-groups-remove",       "", "ctx_files:group_sub.remove_from_group","main.js:20116",      2642u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "move_proj_new",      "New Project...",            "",             "add",          "conversation-projects-new",        "", "ctx_files:proj_sub.new_project",      "main.js:20125",       2643u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "move_proj_remove",   "Remove from Project",       "",             "remove",       "conversation-projects-remove",     "", "ctx_files:proj_sub.remove_from_project","main.js:20125",     2644u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "snooze_1h",          "In 1 hour",                 "",             "schedule",     "conversation-snooze-menu-one_hour","", "ctx_files:snooze.one_hour",           "main.js:16746",       2645u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "snooze_3h",          "In 3 hours",                "",             "schedule",     "conversation-snooze-menu-three_hours","","ctx_files:snooze.three_hours",       "main.js:16746",       2646u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "snooze_tomorrow",    "Tomorrow",                  "9:00 AM",      "schedule",     "conversation-snooze-menu-tomorrow","", "ctx_files:snooze.tomorrow",           "main.js:16747",       2647u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "snooze_next_week",   "Next week",                 "Mon 9:00 AM",  "schedule",     "conversation-snooze-menu-next_week","","ctx_files:snooze.next_week",         "main.js:16747",       2648u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 4: Aux / Side Panel Tab Context Menu
 * Reference: parity/reverse/bundles/main.js:23354-23369 (AGe)
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_aux_tab[] = {
	{ "tab_keep_open",    "Keep Open",               "",       "keep",          "keep-open-tab",          "", "ctx_files:tab.keep_open",    "main.js:23357", 2649u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_pin",          "Pin Tab",                 "",       "keep",          "pin-tab",                "", "ctx_files:tab.toggle_pin",   "main.js:23358", 2650u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_mute",         "Mute Tab",                "",       "volume_off",    "toggle-mute-tab",        "", "ctx_files:tab.toggle_mute",  "main.js:23358", 2651u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_close",        "Close Tab",               "Ctrl+W", "close",         "close-tab",              "", "ctx_files:tab.close",        "main.js:23358", 2652u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_close_others", "Close Other Tabs",        "",       "close",         "close-other-tabs",       "", "ctx_files:tab.close_others", "main.js:23358", 2653u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_close_left",   "Close Tabs to the Left",  "",       "arrow_back",    "close-tabs-to-the-left", "", "ctx_files:tab.close_left",   "main.js:23358", 2654u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE },
	{ "tab_close_right",  "Close Tabs to the Right", "",       "arrow_forward", "close-tabs-to-the-right","", "ctx_files:tab.close_right",  "main.js:23359", 2655u, CSG_CTX_KIND_ACTION, CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 5: Top Browser Tab Strip Context Menu
 * Reference: live.js:11804-12085, parity/reverse/asar/dist/customPatches.js:1539
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_browser_tab[] = {
	{ "btab_unsplit_only", "Unsplit to Only This Tab",          "", "unsplit",      "btab-unsplit-only",  "", "ctx_files:browser_tab.unsplit_only",     "live.js:11834", 2656u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_SPLIT_ONLY },
	{ "btab_unsplit",      "Unsplit",                           "", "unsplit",      "btab-unsplit",       "", "ctx_files:browser_tab.unsplit",          "live.js:11845", 2657u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_SPLIT_ONLY },
	{ "btab_sep_split",    "",                                  "", "",             "",                   "", "",                                       "live.js:11852", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "btab_rename",       "Rename",                            "", "edit",         "btab-rename",        "", "ctx_files:browser_tab.rename",           "live.js:11856", 2658u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_unpin",        "Unpin",                             "", "keep_off",     "btab-unpin",         "", "ctx_files:browser_tab.unpin",            "live.js:11865", 2659u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_duplicate",    "Duplicate Tab",                     "", "content_copy", "btab-duplicate",     "", "ctx_files:browser_tab.duplicate",        "live.js:11870", 2660u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_archive",      "Archive",                           "", "archive",      "btab-archive",       "", "ctx_files:browser_tab.archive",          "live.js:11874", 2661u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_split",        "Open in Split Pane",                "", "splitscreen_vertical_add","btab-split","", "ctx_files:browser_tab.open_split",     "live.js:11885", 2662u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_sep_mon",      "",                                  "", "",             "",                   "", "",                                       "live.js:11899", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "btab_monitor_1",    "Move to Monitor 1",                 "", "monitor",      "btab-monitor-1",     "", "ctx_files:browser_tab.move_monitor_1",   "live.js:11901", 2663u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_monitor_2",    "Move to Monitor 2",                 "", "monitor",      "btab-monitor-2",     "", "ctx_files:browser_tab.move_monitor_2",   "live.js:11914", 2664u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_move_first",   "Move Active Session First on Type", "", "",             "btab-move-first",    "", "ctx_files:browser_tab.toggle_move_first","live.js:11930", 2665u, CSG_CTX_KIND_CHECKBOX,  CSG_CTX_FLAG_NONE },
	{ "btab_sep_grp",      "",                                  "", "",             "",                   "", "",                                       "live.js:11940", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "btab_new_group",    "New Folder Group...",               "", "folder",       "btab-new-group",     "", "ctx_files:browser_tab.new_group",        "live.js:11965", 2666u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_ungroup",      "Ungroup",                           "", "close",        "btab-ungroup",       "", "ctx_files:browser_tab.ungroup",          "live.js:11955", 2667u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "btab_sep_del",      "",                                  "", "",             "",                   "", "",                                       "live.js:11988", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "btab_delete",       "Delete",                            "", "delete",       "btab-delete",        "", "ctx_files:browser_tab.delete",           "live.js:11990", 2668u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_DESTRUCTIVE },
	{ "btab_close_others", "Close Other Tabs",                  "", "close",        "btab-close-others",  "", "ctx_files:browser_tab.close_others",     "live.js:11928", 2669u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 6: Pinned Section Header Context Menu & Pinned Actions Dropdown
 * Reference: parity/reverse/bundles/main.js:22560-22576 (Zxe/aye/fye/mye)
 *            web/ui/menus/captures/15_pinned_actions.json
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_pinned_actions[] = {
	{ "pin_hdr",          "Sort By",      "", "", "group-header-sort-label",                  "", "ctx_files:pins.header",            "main.js:22566", 0u,    CSG_CTX_KIND_HEADER, CSG_CTX_FLAG_NONE },
	{ "pin_sort_updated", "Last Updated", "", "", "group-header-sort-last_updated-item",      "", "ctx_files:pins.sort_last_updated", "main.js:22560", 2670u, CSG_CTX_KIND_RADIO,  CSG_CTX_FLAG_NONE },
	{ "pin_sort_prompt",  "Last Prompt",  "", "", "group-header-sort-last_user_prompt-item",  "", "ctx_files:pins.sort_last_prompt",  "main.js:22560", 2671u, CSG_CTX_KIND_RADIO,  CSG_CTX_FLAG_NONE },
	{ "pin_sort_manual",  "Manual Order", "", "", "group-header-sort-custom-item",            "", "ctx_files:pins.sort_manual",       "main.js:22560", 2672u, CSG_CTX_KIND_RADIO,  CSG_CTX_FLAG_CHECKED }
};

/* -------------------------------------------------------------------------
 * Menu 7: Conversation Group Header Context Menu
 * Reference: parity/reverse/bundles/main.js:22569-22574 (kye/lye)
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_conv_group_header[] = {
	{ "grp_hdr",          "Sort By",      "", "",              "group-header-sort-label",                 "", "ctx_files:group.header",            "main.js:22566", 0u,    CSG_CTX_KIND_HEADER,    CSG_CTX_FLAG_NONE },
	{ "grp_sort_updated", "Last Updated", "", "",              "group-header-sort-last_updated-item",     "", "ctx_files:group.sort_last_updated", "main.js:22566", 2673u, CSG_CTX_KIND_RADIO,     CSG_CTX_FLAG_CHECKED },
	{ "grp_sort_prompt",  "Last Prompt",  "", "",              "group-header-sort-last_user_prompt-item", "", "ctx_files:group.sort_last_prompt",  "main.js:22566", 2674u, CSG_CTX_KIND_RADIO,     CSG_CTX_FLAG_NONE },
	{ "grp_sort_manual",  "Manual Order", "", "",              "group-header-sort-custom-item",           "", "ctx_files:group.sort_manual",       "main.js:22566", 2675u, CSG_CTX_KIND_RADIO,     CSG_CTX_FLAG_NONE },
	{ "grp_sep_1",        "",             "", "",              "",                                        "", "",                                  "main.js:22566", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "grp_rename",       "Rename Group", "", "edit",          "group-header-rename-item",                "", "ctx_files:group.rename",            "main.js:22569", 2676u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "grp_move_up",      "Move Up",      "", "arrow_upward",  "group-header-move-up-item",               "", "ctx_files:group.move_up",           "main.js:22569", 2677u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "grp_move_down",    "Move Down",    "", "arrow_downward","group-header-move-down-item",             "", "ctx_files:group.move_down",         "main.js:22569", 2678u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "grp_delete",       "Delete Group", "", "delete",        "group-header-delete-item",                "", "ctx_files:group.delete",            "main.js:22569", 2679u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_DESTRUCTIVE }
};

/* -------------------------------------------------------------------------
 * Menu 8: Workspace Picker Menu
 * Reference: parity/reverse/bundles/main.js:20288, 20325, 23803
 *            parity/dom/menus/diffs/11_workspace_picker.json
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_workspace_picker[] = {
	{ "ws_search",           "Search Projects",  "", "search",         "workspace-picker-search",   "", "ctx_files:workspace.search",        "11_workspace_picker.json:28", 2680u, CSG_CTX_KIND_SEARCH,    CSG_CTX_FLAG_NONE },
	{ "ws_select_project",   "cantseegravity",   "", "folder_project", "workspace-picker-item",     "", "ctx_files:workspace.select",        "11_workspace_picker.json:45", 2681u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_CHECKED },
	{ "ws_project_settings", "Project Settings", "", "settings",       "workspace-picker-settings", "", "ctx_files:workspace.open_settings", "11_workspace_picker.json:55", 2682u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "ws_sep_1",            "",                 "", "",               "",                          "", "",                                  "11_workspace_picker.json:271",0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "ws_new_project",      "New Project",      "", "folder_plus",    "workspace-picker-new",      "", "ctx_files:workspace.new_project",   "main.js:20288",               2683u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "ws_sep_2",            "",                 "", "",               "",                          "", "",                                  "11_workspace_picker.json:271",0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "ws_no_project",       "No Project",       "", "folder_off",     "workspace-picker-none",     "", "ctx_files:workspace.no_project",    "main.js:20325",               2684u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 9: Customize Sidebar Menu (with Group By, Sort By, Filters, Advanced)
 * Reference: parity/reverse/bundles/main.js:22595-22618 (Lye/Mye/Nye/Oye)
 *            web/ui/menus/captures/14_customize_sidebar.json
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_customize_sidebar[] = {
	{ "sb_group_by",      "Group By",      "Status",       "", "customize-group-by",         "sb_group_by_sub",  "ctx_files:sidebar.group_by",             "main.js:22614", 2685u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "sb_sort_by",       "Sort By",       "Last Updated", "", "filter-sort-by",             "sb_sort_by_sub",   "ctx_files:sidebar.sort_by",              "main.js:22615", 2686u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "sb_filters",       "Filters",       "",             "", "customize-advanced-filters", "sb_filters_sub",   "ctx_files:sidebar.filters",              "main.js:22598", 2687u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU },
	{ "sb_archived_only", "Archived Only", "",             "", "customize-archived-only",    "",                 "ctx_files:sidebar.toggle_archived_only", "main.js:22616", 2688u, CSG_CTX_KIND_CHECKBOX,  CSG_CTX_FLAG_NONE },
	{ "sb_sep_1",         "",              "",             "", "",                           "",                 "",                                       "main.js:22617", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "sb_advanced",      "Advanced",      "",             "", "customize-advanced",         "sb_advanced_sub",  "ctx_files:sidebar.advanced",             "main.js:22603", 2689u, CSG_CTX_KIND_SUBMENU,   CSG_CTX_FLAG_HAS_SUBMENU }
};

/* -------------------------------------------------------------------------
 * Menu 10: Sidebar Plugin Row Context Menu
 * Reference: parity/reverse/bundles/main.js:22491-22496 (qxe/rxe)
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_sidebar_plugin_row[] = {
	{ "plug_hide",      "Hide",      "", "visibility_off", "plugin-sidebar-hide-menu-item",      "", "ctx_files:plugin.hide",      "main.js:22491", 2690u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "plug_sep_1",     "",          "", "",               "",                                   "", "",                           "main.js:22492", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "plug_move_up",   "Move Up",   "", "arrow_upward",   "plugin-sidebar-move-up-menu-item",   "", "ctx_files:plugin.move_up",   "main.js:22492", 2691u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "plug_move_down", "Move Down", "", "arrow_downward", "plugin-sidebar-move-down-menu-item", "", "ctx_files:plugin.move_down", "main.js:22492", 2692u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 11: Sidebar Agent Row Context Menu
 * Reference: parity/reverse/bundles/main.js:20228-20237
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_sidebar_agent_row[] = {
	{ "agent_hide",      "Hide from Sidebar", "", "visibility_off", "sidebar-agent-hide",      "", "ctx_files:agent.hide",      "main.js:20236", 2693u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "agent_sep_1",     "",                  "", "",               "",                        "", "",                          "main.js:20236", 0u,    CSG_CTX_KIND_SEPARATOR, CSG_CTX_FLAG_NONE },
	{ "agent_move_up",   "Move Up",           "", "arrow_upward",   "sidebar-agent-move-up",   "", "ctx_files:agent.move_up",   "main.js:20236", 2694u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE },
	{ "agent_move_down", "Move Down",         "", "arrow_downward", "sidebar-agent-move-down", "", "ctx_files:agent.move_down", "main.js:20237", 2695u, CSG_CTX_KIND_ACTION,    CSG_CTX_FLAG_NONE }
};

/* -------------------------------------------------------------------------
 * Menu 12: Electron Application Window / File / WSL Menu
 * Reference: parity/reverse/asar/dist/menu.js:244-366
 * ------------------------------------------------------------------------- */
static const csg_ctx_menu_item_t k_menu_electron_window[] = {
	{ "file_new_window",     "New Window",     "CmdOrCtrl+Shift+N", "open_in_new", "electron-file-new-window",     "",            "ctx_files:window.new_window",     "menu.js:250", 2696u, CSG_CTX_KIND_ACTION,  CSG_CTX_FLAG_NONE },
	{ "file_connect_wsl",    "Connect to WSL", "",                  "terminal",    "electron-file-connect-wsl",    "wsl_distros", "ctx_files:window.connect_wsl",    "menu.js:319", 2697u, CSG_CTX_KIND_SUBMENU, CSG_CTX_FLAG_HAS_SUBMENU },
	{ "file_reopen_locally", "Reopen Locally", "",                  "computer",    "electron-file-reopen-locally", "",            "ctx_files:window.reopen_locally", "menu.js:343", 2698u, CSG_CTX_KIND_ACTION,  CSG_CTX_FLAG_NONE },
	{ "help_docs",           "Docs",           "",                  "help",        "electron-help-docs",           "",            "ctx_files:window.open_docs",      "menu.js:285", 2699u, CSG_CTX_KIND_ACTION,  CSG_CTX_FLAG_NONE }
};

static const csg_ctx_menu_def_t k_menus[] = {
	{ "sidebar_project_row",       "Project options",    "[data-testid=\"project-header\"]",            "parity/reverse/bundles/main.js", 22792u, 220.0f, 225.0f, 224.0f, 286.0f, (uint16_t)(sizeof(k_menu_sidebar_project_row) / sizeof(k_menu_sidebar_project_row[0])), k_menu_sidebar_project_row },
	{ "conversation_row",          "More options",       "[data-testid^=\"conversation-row-\"]",        "parity/reverse/bundles/main.js", 20135u, 220.0f, 225.0f, 180.0f, 278.0f, (uint16_t)(sizeof(k_menu_conversation_row) / sizeof(k_menu_conversation_row[0])), k_menu_conversation_row },
	{ "conv_submenus",             "Conversation Submenus","[data-testid^=\"conversation-row-\"]",      "parity/reverse/bundles/main.js", 20115u, 404.0f, 350.0f, 210.0f, 160.0f, (uint16_t)(sizeof(k_menu_conv_submenus) / sizeof(k_menu_conv_submenus[0])), k_menu_conv_submenus },
	{ "aux_tab",                   "Tab Actions",        ".agy-aux-tab",                                "parity/reverse/bundles/main.js", 23354u, 960.0f,  42.0f, 200.0f, 204.0f, (uint16_t)(sizeof(k_menu_aux_tab) / sizeof(k_menu_aux_tab[0])), k_menu_aux_tab },
	{ "browser_tab",               "Browser Tab Actions","#agy-browser-tabstrip .agy-tab",              "live.js",                        11804u, 260.0f,  36.0f, 240.0f, 360.0f, (uint16_t)(sizeof(k_menu_browser_tab) / sizeof(k_menu_browser_tab[0])), k_menu_browser_tab },
	{ "pinned_actions",            "Pinned Actions",     "[data-testid=\"pinned-section-header\"]",     "parity/reverse/bundles/main.js", 22575u, 200.0f, 195.0f, 224.0f, 113.0f, (uint16_t)(sizeof(k_menu_pinned_actions) / sizeof(k_menu_pinned_actions[0])), k_menu_pinned_actions },
	{ "conversation_group_header", "Group Actions",      "[data-testid=\"conversation-group-header\"]", "parity/reverse/bundles/main.js", 22569u, 200.0f, 240.0f, 224.0f, 226.0f, (uint16_t)(sizeof(k_menu_conv_group_header) / sizeof(k_menu_conv_group_header[0])), k_menu_conv_group_header },
	{ "workspace_picker",          "Search Projects",    "#csg-composer-workspace-btn",                 "parity/dom/menus/diffs/11_workspace_picker.json", 1u, 662.0f, 456.0f, 248.0f, 378.0f, (uint16_t)(sizeof(k_menu_workspace_picker) / sizeof(k_menu_workspace_picker[0])), k_menu_workspace_picker },
	{ "customize_sidebar",         "Customize Sidebar",  "[data-testid=\"customize-sidebar-button\"]",  "parity/reverse/bundles/main.js", 22611u, 224.0f, 195.0f, 240.0f, 157.0f, (uint16_t)(sizeof(k_menu_customize_sidebar) / sizeof(k_menu_customize_sidebar[0])), k_menu_customize_sidebar },
	{ "sidebar_plugin_row",        "Plugin Actions",     "[data-testid=\"plugin-sidebar-sortable-item\"]","parity/reverse/bundles/main.js", 22491u, 220.0f, 160.0f, 180.0f,  94.0f, (uint16_t)(sizeof(k_menu_sidebar_plugin_row) / sizeof(k_menu_sidebar_plugin_row[0])), k_menu_sidebar_plugin_row },
	{ "sidebar_agent_row",         "Agent Actions",      "[data-testid^=\"sidebar-agent-row-\"]",       "parity/reverse/bundles/main.js", 20234u, 220.0f, 120.0f, 180.0f,  94.0f, (uint16_t)(sizeof(k_menu_sidebar_agent_row) / sizeof(k_menu_sidebar_agent_row[0])), k_menu_sidebar_agent_row },
	{ "electron_window_menu",      "Application Menu",   "#app-logo-menu-trigger",                      "parity/reverse/asar/dist/menu.js", 244u,  8.0f,  70.0f, 200.0f, 124.0f, (uint16_t)(sizeof(k_menu_electron_window) / sizeof(k_menu_electron_window[0])), k_menu_electron_window }
};

/* -------------------------------------------------------------------------
 * Shared VDOM Surface Nodes (13 nodes: root + 12 context menu panels)
 * ------------------------------------------------------------------------- */
static const csg_uikit_node_t k_surface_nodes[] = {
	{ 15000u, 0u,     "div", "csg-ctx-files-root",           "agy-ctx-files-layer",                                      "Context Menus",          0.0f,   0.0f, 1829.0f, 983.0f, 0u,    0u },
	{ 15001u, 15000u, "div", "csg-ctx-sidebar-project-row",  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Project options",       220.0f, 225.0f, 224.0f, 286.0f, 2600u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15002u, 15000u, "div", "csg-ctx-conversation-row",     "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "More options",          220.0f, 225.0f, 180.0f, 278.0f, 2610u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15003u, 15000u, "div", "csg-ctx-conv-submenus",        "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Conversation Submenus", 404.0f, 350.0f, 210.0f, 160.0f, 2629u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15004u, 15000u, "div", "csg-ctx-aux-tab",              "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Tab Actions",           960.0f,  42.0f, 200.0f, 204.0f, 2649u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15005u, 15000u, "div", "csg-ctx-browser-tab",          "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Browser Tab Actions",   260.0f,  36.0f, 240.0f, 360.0f, 2656u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15006u, 15000u, "div", "csg-ctx-pinned-actions",       "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Pinned Actions",        200.0f, 195.0f, 224.0f, 113.0f, 2670u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15007u, 15000u, "div", "csg-ctx-conv-group-header",    "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Group Actions",         200.0f, 240.0f, 224.0f, 226.0f, 2673u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15008u, 15000u, "div", "csg-ctx-workspace-picker",     "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Search Projects",       662.0f, 456.0f, 248.0f, 378.0f, 2680u, (uint8_t)((1u << CSG_EV_CLICK) | (1u << CSG_EV_INPUT)) },
	{ 15009u, 15000u, "div", "csg-ctx-customize-sidebar",    "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Customize Sidebar",     224.0f, 195.0f, 240.0f, 157.0f, 2685u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15010u, 15000u, "div", "csg-ctx-sidebar-plugin-row",   "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Plugin Actions",        220.0f, 160.0f, 180.0f,  94.0f, 2690u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15011u, 15000u, "div", "csg-ctx-sidebar-agent-row",    "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Agent Actions",         220.0f, 120.0f, 180.0f,  94.0f, 2693u, (uint8_t)(1u << CSG_EV_CLICK) },
	{ 15012u, 15000u, "div", "csg-ctx-electron-window-menu", "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", "Application Menu",        8.0f,  70.0f, 200.0f, 124.0f, 2696u, (uint8_t)(1u << CSG_EV_CLICK) }
};

/* -------------------------------------------------------------------------
 * Design Tokens (matching parity/css/stylesheets/live.css overlay surface)
 * ------------------------------------------------------------------------- */
static const csg_uikit_token_t k_surface_tokens[] = {
	{ "--ctx-overlay-bg",          "var(--card, #11261e)" },
	{ "--ctx-overlay-border",      "var(--border, #264036)" },
	{ "--ctx-overlay-fg",          "var(--foreground, #eef4f1)" },
	{ "--ctx-overlay-fg-muted",    "var(--muted-foreground, #9ab0a7)" },
	{ "--ctx-overlay-hover-bg",    "var(--secondary, #1b362b)" },
	{ "--ctx-overlay-destructive", "var(--destructive, #e23a3a)" },
	{ "--ctx-overlay-radius",      "12px" },
	{ "--ctx-overlay-item-radius", "7px" },
	{ "--ctx-overlay-min-width",   "160px" },
	{ "--ctx-overlay-z-index",     "2147482000" }
};

/* -------------------------------------------------------------------------
 * Canonical Event Bindings (2600..2699, 100 entries, zero gaps)
 * ------------------------------------------------------------------------- */
static const csg_uikit_event_binding_t k_surface_events[] = {
	{ 2600u, "click", "ctx_files:project.toggle_pin" },
	{ 2601u, "click", "ctx_files:project.copy_name" },
	{ 2602u, "click", "ctx_files:project.open_settings" },
	{ 2603u, "click", "ctx_files:project.reveal_in_file_manager" },
	{ 2604u, "click", "ctx_files:project.open_in_ide" },
	{ 2605u, "click", "ctx_files:project.rename" },
	{ 2606u, "click", "ctx_files:project.move_up" },
	{ 2607u, "click", "ctx_files:project.move_down" },
	{ 2608u, "click", "ctx_files:project.archive" },
	{ 2609u, "click", "ctx_files:project.delete" },
	{ 2610u, "click", "ctx_files:conversation.rename" },
	{ 2611u, "click", "ctx_files:conversation.toggle_pin" },
	{ 2612u, "click", "ctx_files:conversation.toggle_pin_workspace" },
	{ 2613u, "click", "ctx_files:conversation.toggle_unread" },
	{ 2614u, "click", "ctx_files:conversation.move_to_group" },
	{ 2615u, "click", "ctx_files:conversation.move_to_project" },
	{ 2616u, "click", "ctx_files:conversation.open_in_new_tab" },
	{ 2617u, "click", "ctx_files:conversation.copy_link" },
	{ 2618u, "click", "ctx_files:conversation.copy_submenu" },
	{ 2619u, "click", "ctx_files:conversation.fork_submenu" },
	{ 2620u, "click", "ctx_files:conversation.split_submenu" },
	{ 2621u, "click", "ctx_files:conversation.share" },
	{ 2622u, "click", "ctx_files:conversation.stop" },
	{ 2623u, "click", "ctx_files:conversation.archive" },
	{ 2624u, "click", "ctx_files:conversation.delete" },
	{ 2625u, "click", "ctx_files:conversation.restore" },
	{ 2626u, "click", "ctx_files:conversation.delete_permanently" },
	{ 2627u, "click", "ctx_files:conversation.resolve" },
	{ 2628u, "click", "ctx_files:conversation.snooze_submenu" },
	{ 2629u, "click", "ctx_files:copy.conversation_link" },
	{ 2630u, "click", "ctx_files:copy.conversation_name" },
	{ 2631u, "click", "ctx_files:copy.conversation_id" },
	{ 2632u, "click", "ctx_files:copy.workspace_name" },
	{ 2633u, "click", "ctx_files:copy.project_name" },
	{ 2634u, "click", "ctx_files:fork.current_workspace" },
	{ 2635u, "click", "ctx_files:fork.shared_workspace" },
	{ 2636u, "click", "ctx_files:fork.new_workspace" },
	{ 2637u, "click", "ctx_files:split.right" },
	{ 2638u, "click", "ctx_files:split.down" },
	{ 2639u, "click", "ctx_files:split.replace_with_new" },
	{ 2640u, "click", "ctx_files:split.remove_from_split" },
	{ 2641u, "click", "ctx_files:group_sub.new_group" },
	{ 2642u, "click", "ctx_files:group_sub.remove_from_group" },
	{ 2643u, "click", "ctx_files:proj_sub.new_project" },
	{ 2644u, "click", "ctx_files:proj_sub.remove_from_project" },
	{ 2645u, "click", "ctx_files:snooze.one_hour" },
	{ 2646u, "click", "ctx_files:snooze.three_hours" },
	{ 2647u, "click", "ctx_files:snooze.tomorrow" },
	{ 2648u, "click", "ctx_files:snooze.next_week" },
	{ 2649u, "click", "ctx_files:tab.keep_open" },
	{ 2650u, "click", "ctx_files:tab.toggle_pin" },
	{ 2651u, "click", "ctx_files:tab.toggle_mute" },
	{ 2652u, "click", "ctx_files:tab.close" },
	{ 2653u, "click", "ctx_files:tab.close_others" },
	{ 2654u, "click", "ctx_files:tab.close_left" },
	{ 2655u, "click", "ctx_files:tab.close_right" },
	{ 2656u, "click", "ctx_files:browser_tab.unsplit_only" },
	{ 2657u, "click", "ctx_files:browser_tab.unsplit" },
	{ 2658u, "click", "ctx_files:browser_tab.rename" },
	{ 2659u, "click", "ctx_files:browser_tab.unpin" },
	{ 2660u, "click", "ctx_files:browser_tab.duplicate" },
	{ 2661u, "click", "ctx_files:browser_tab.archive" },
	{ 2662u, "click", "ctx_files:browser_tab.open_split" },
	{ 2663u, "click", "ctx_files:browser_tab.move_monitor_1" },
	{ 2664u, "click", "ctx_files:browser_tab.move_monitor_2" },
	{ 2665u, "click", "ctx_files:browser_tab.toggle_move_first" },
	{ 2666u, "click", "ctx_files:browser_tab.new_group" },
	{ 2667u, "click", "ctx_files:browser_tab.ungroup" },
	{ 2668u, "click", "ctx_files:browser_tab.delete" },
	{ 2669u, "click", "ctx_files:browser_tab.close_others" },
	{ 2670u, "click", "ctx_files:pins.sort_last_updated" },
	{ 2671u, "click", "ctx_files:pins.sort_last_prompt" },
	{ 2672u, "click", "ctx_files:pins.sort_manual" },
	{ 2673u, "click", "ctx_files:group.sort_last_updated" },
	{ 2674u, "click", "ctx_files:group.sort_last_prompt" },
	{ 2675u, "click", "ctx_files:group.sort_manual" },
	{ 2676u, "click", "ctx_files:group.rename" },
	{ 2677u, "click", "ctx_files:group.move_up" },
	{ 2678u, "click", "ctx_files:group.move_down" },
	{ 2679u, "click", "ctx_files:group.delete" },
	{ 2680u, "input", "ctx_files:workspace.search" },
	{ 2681u, "click", "ctx_files:workspace.select" },
	{ 2682u, "click", "ctx_files:workspace.open_settings" },
	{ 2683u, "click", "ctx_files:workspace.new_project" },
	{ 2684u, "click", "ctx_files:workspace.no_project" },
	{ 2685u, "click", "ctx_files:sidebar.group_by" },
	{ 2686u, "click", "ctx_files:sidebar.sort_by" },
	{ 2687u, "click", "ctx_files:sidebar.filters" },
	{ 2688u, "click", "ctx_files:sidebar.toggle_archived_only" },
	{ 2689u, "click", "ctx_files:sidebar.advanced" },
	{ 2690u, "click", "ctx_files:plugin.hide" },
	{ 2691u, "click", "ctx_files:plugin.move_up" },
	{ 2692u, "click", "ctx_files:plugin.move_down" },
	{ 2693u, "click", "ctx_files:agent.hide" },
	{ 2694u, "click", "ctx_files:agent.move_up" },
	{ 2695u, "click", "ctx_files:agent.move_down" },
	{ 2696u, "click", "ctx_files:window.new_window" },
	{ 2697u, "click", "ctx_files:window.connect_wsl" },
	{ 2698u, "click", "ctx_files:window.reopen_locally" },
	{ 2699u, "click", "ctx_files:window.open_docs" }
};

static const csg_uikit_surface_t k_surface = {
	"ctx-files",
	k_surface_nodes,
	sizeof(k_surface_nodes) / sizeof(k_surface_nodes[0]),
	k_surface_tokens,
	sizeof(k_surface_tokens) / sizeof(k_surface_tokens[0]),
	k_surface_events,
	sizeof(k_surface_events) / sizeof(k_surface_events[0])
};

const csg_uikit_surface_t *csg_uikit_ctx_files_surface(void) {
	return &k_surface;
}

size_t csg_uikit_ctx_files_menu_count(void) {
	return sizeof(k_menus) / sizeof(k_menus[0]);
}

const csg_ctx_menu_def_t *csg_uikit_ctx_files_menu_at(size_t idx) {
	if (idx >= csg_uikit_ctx_files_menu_count()) {
		return NULL;
	}
	return &k_menus[idx];
}

const csg_ctx_menu_def_t *csg_uikit_ctx_files_menu_find(const char *id) {
	size_t i;
	if (!id) {
		return NULL;
	}
	for (i = 0; i < csg_uikit_ctx_files_menu_count(); i++) {
		if (strcmp(k_menus[i].id, id) == 0) {
			return &k_menus[i];
		}
	}
	return NULL;
}

const csg_ctx_menu_item_t *csg_uikit_ctx_files_item_find(uint16_t event_id) {
	size_t m;
	size_t i;
	if (event_id < CSG_CTX_FILES_EVENT_BASE || event_id > CSG_CTX_FILES_EVENT_LAST) {
		return NULL;
	}
	for (m = 0; m < csg_uikit_ctx_files_menu_count(); m++) {
		for (i = 0; i < k_menus[m].item_count; i++) {
			if (k_menus[m].items[i].event_id == event_id) {
				return &k_menus[m].items[i];
			}
		}
	}
	return NULL;
}

void csg_ctx_files_init(csg_ctx_files_state_t *st) {
	if (!st) {
		return;
	}
	memset(st, 0, sizeof(*st));
	st->open_menu_index = -1;
	st->focused_item_index = -1;
	st->open_submenu_index = -1;
	csg_copy_str(st->active_workspace, sizeof(st->active_workspace), "cantseegravity");
	st->conv_split_count = 1u;
	st->tab_count = 5u;
	st->tab_active_index = 2u;
	st->tab_monitor = 1u;
	st->pins_sort_mode = 2u;   /* Manual Order default per 15_pinned_actions */
	st->sidebar_group_by = 3u; /* Status default per 14_customize_sidebar */
	st->project_order = 1;
	st->group_order = 1;
	st->plugin_order = 1;
	st->agent_order = 1;
}

int csg_ctx_files_open(csg_ctx_files_state_t *st, const char *menu_id,
                       const char *target_id, float x, float y) {
	size_t i;
	if (!st || !menu_id) {
		return 0;
	}
	for (i = 0; i < csg_uikit_ctx_files_menu_count(); i++) {
		if (strcmp(k_menus[i].id, menu_id) == 0) {
			st->open_menu_index = (int16_t)i;
			st->focused_item_index = 0;
			st->open_submenu_index = -1;
			st->anchor_x = x;
			st->anchor_y = y;
			csg_copy_str(st->active_target_id, sizeof(st->active_target_id),
			             target_id ? target_id : "");
			return 1;
		}
	}
	return 0;
}

void csg_ctx_files_close(csg_ctx_files_state_t *st) {
	if (!st) {
		return;
	}
	st->open_menu_index = -1;
	st->focused_item_index = -1;
	st->open_submenu_index = -1;
}

int csg_ctx_files_dispatch(csg_ctx_files_state_t *st, uint16_t event_id,
                           const char *payload) {
	const csg_ctx_menu_item_t *item;
	const char *p;
	if (!st) {
		return 0;
	}
	item = csg_uikit_ctx_files_item_find(event_id);
	if (!item) {
		return 0;
	}
	p = (payload && payload[0] != '\0') ? payload : st->active_target_id;
	if (!p || p[0] == '\0') {
		p = "default";
	}

	switch (event_id) {
	/* Sidebar project row (2600..2609) */
	case 2600u: st->project_pinned = (uint8_t)!st->project_pinned; break;
	case 2601u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), p); break;
	case 2602u: csg_copy_str(st->last_route, sizeof(st->last_route), "/settings/project"); break;
	case 2603u: csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:reveal-in-file-manager"); break;
	case 2604u: csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:open-in-ide"); break;
	case 2605u: csg_copy_str(st->rename_buffer, sizeof(st->rename_buffer), p); break;
	case 2606u: if (st->project_order > 0) st->project_order--; break;
	case 2607u: st->project_order++; break;
	case 2608u: st->project_archived = 1u; break;
	case 2609u: st->project_deleted = 1u; break;

	/* Conversation row (2610..2628) */
	case 2610u: csg_copy_str(st->rename_buffer, sizeof(st->rename_buffer), p); break;
	case 2611u: st->conv_pinned = (uint8_t)!st->conv_pinned; break;
	case 2612u: st->conv_workspace_pinned = (uint8_t)!st->conv_workspace_pinned; break;
	case 2613u: st->conv_unread = (uint8_t)!st->conv_unread; break;
	case 2614u: st->open_submenu_index = 1; csg_copy_str(st->active_group, sizeof(st->active_group), p); break;
	case 2615u: st->open_submenu_index = 2; csg_copy_str(st->active_workspace, sizeof(st->active_workspace), p); break;
	case 2616u: st->new_tab_count++; csg_copy_str(st->last_route, sizeof(st->last_route), "/c/new-tab"); break;
	case 2617u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), "https://antigravity.local/c/active"); break;
	case 2618u: st->open_submenu_index = 3; break;
	case 2619u: st->open_submenu_index = 4; break;
	case 2620u: st->open_submenu_index = 5; break;
	case 2621u: st->conv_shared = 1u; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:conversation.share"); break;
	case 2622u: st->conv_stopped = 1u; break;
	case 2623u: st->conv_archived = 1u; break;
	case 2624u: st->conv_deleted = 1u; break;
	case 2625u: st->conv_archived = 0u; break;
	case 2626u: st->conv_deleted = 2u; break;
	case 2627u: st->conv_resolved = (uint8_t)!st->conv_resolved; break;
	case 2628u: st->open_submenu_index = 6; break;

	/* Conversation submenus (2629..2648) */
	case 2629u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), "https://antigravity.local/c/link"); break;
	case 2630u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), p); break;
	case 2631u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), "cascade-id"); break;
	case 2632u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), st->active_workspace); break;
	case 2633u: csg_copy_str(st->clipboard_text, sizeof(st->clipboard_text), st->active_workspace); break;
	case 2634u: st->conv_fork_mode = 1u; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:conversation.fork.current"); break;
	case 2635u: st->conv_fork_mode = 2u; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:conversation.fork.shared"); break;
	case 2636u: st->conv_fork_mode = 3u; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:conversation.fork.new"); break;
	case 2637u: st->conv_split_count++; csg_copy_str(st->last_route, sizeof(st->last_route), "split:horizontal"); break;
	case 2638u: st->conv_split_count++; csg_copy_str(st->last_route, sizeof(st->last_route), "split:vertical"); break;
	case 2639u: csg_copy_str(st->last_route, sizeof(st->last_route), "split:replace_new"); break;
	case 2640u: if (st->conv_split_count > 1u) st->conv_split_count--; break;
	case 2641u: csg_copy_str(st->active_group, sizeof(st->active_group), p); break;
	case 2642u: st->active_group[0] = '\0'; break;
	case 2643u: csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:project.create"); break;
	case 2644u: csg_copy_str(st->active_workspace, sizeof(st->active_workspace), "outside-of-project"); break;
	case 2645u: st->conv_snooze_hours = 1u; break;
	case 2646u: st->conv_snooze_hours = 3u; break;
	case 2647u: st->conv_snooze_hours = 24u; break;
	case 2648u: st->conv_snooze_hours = 168u; break;

	/* Aux / side panel tabs (2649..2655) */
	case 2649u: st->tab_keep_open = 1u; break;
	case 2650u: st->tab_pinned = (uint8_t)!st->tab_pinned; break;
	case 2651u: st->tab_muted = (uint8_t)!st->tab_muted; break;
	case 2652u: if (st->tab_count > 0u) st->tab_count--; break;
	case 2653u: st->tab_count = 1u; st->tab_active_index = 0u; break;
	case 2654u:
		if (st->tab_active_index > 0u && st->tab_count > st->tab_active_index) {
			st->tab_count = (uint8_t)(st->tab_count - st->tab_active_index);
			st->tab_active_index = 0u;
		}
		break;
	case 2655u:
		if (st->tab_count > (uint8_t)(st->tab_active_index + 1u)) {
			st->tab_count = (uint8_t)(st->tab_active_index + 1u);
		}
		break;

	/* Browser tab strip (2656..2669) */
	case 2656u: st->conv_split_count = 1u; csg_copy_str(st->last_route, sizeof(st->last_route), "/c/focus-only"); break;
	case 2657u: if (st->conv_split_count > 1u) st->conv_split_count--; break;
	case 2658u: csg_copy_str(st->rename_buffer, sizeof(st->rename_buffer), p); break;
	case 2659u: st->conv_pinned = 0u; break;
	case 2660u: if (st->tab_count < CSG_CTX_FILES_MAX_TABS) st->tab_count++; break;
	case 2661u: st->conv_archived = 1u; break;
	case 2662u: st->conv_split_count++; break;
	case 2663u: st->tab_monitor = 1u; break;
	case 2664u: st->tab_monitor = 2u; break;
	case 2665u: st->tab_move_first_on_type = (uint8_t)!st->tab_move_first_on_type; break;
	case 2666u: st->tab_grouped = 1u; csg_copy_str(st->active_group, sizeof(st->active_group), p); break;
	case 2667u: st->tab_grouped = 0u; st->active_group[0] = '\0'; break;
	case 2668u: st->conv_deleted = 1u; if (st->tab_count > 0u) st->tab_count--; break;
	case 2669u: st->tab_count = 1u; st->tab_active_index = 0u; break;

	/* Pinned actions (2670..2672) */
	case 2670u: st->pins_sort_mode = 0u; break;
	case 2671u: st->pins_sort_mode = 1u; break;
	case 2672u: st->pins_sort_mode = 2u; break;

	/* Conversation group header (2673..2679) */
	case 2673u: st->group_sort_mode = 0u; break;
	case 2674u: st->group_sort_mode = 1u; break;
	case 2675u: st->group_sort_mode = 2u; break;
	case 2676u: csg_copy_str(st->rename_buffer, sizeof(st->rename_buffer), p); break;
	case 2677u: if (st->group_order > 0) st->group_order--; break;
	case 2678u: st->group_order++; break;
	case 2679u: st->group_deleted = 1u; break;

	/* Workspace picker (2680..2684) */
	case 2680u: csg_copy_str(st->search_query, sizeof(st->search_query), p); break;
	case 2681u: csg_copy_str(st->active_workspace, sizeof(st->active_workspace), p); break;
	case 2682u: csg_copy_str(st->last_route, sizeof(st->last_route), "/settings/project"); break;
	case 2683u: csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:dialog.open-folder"); break;
	case 2684u: csg_copy_str(st->active_workspace, sizeof(st->active_workspace), "outside-of-project"); break;

	/* Customize sidebar (2685..2689) */
	case 2685u: st->sidebar_group_by = (uint8_t)((st->sidebar_group_by + 1u) % 5u); break;
	case 2686u: st->sidebar_sort_by = (uint8_t)((st->sidebar_sort_by + 1u) % 3u); break;
	case 2687u: st->sidebar_filter_mask ^= 0x01u; break;
	case 2688u: st->sidebar_archived_only = (uint8_t)!st->sidebar_archived_only; break;
	case 2689u: st->sidebar_advanced_open = (uint8_t)!st->sidebar_advanced_open; break;

	/* Sidebar plugin row (2690..2692) */
	case 2690u: st->plugin_hidden = 1u; break;
	case 2691u: if (st->plugin_order > 0) st->plugin_order--; break;
	case 2692u: st->plugin_order++; break;

	/* Sidebar agent row (2693..2695) */
	case 2693u: st->agent_hidden = 1u; break;
	case 2694u: if (st->agent_order > 0) st->agent_order--; break;
	case 2695u: st->agent_order++; break;

	/* Electron window / File / WSL menu (2696..2699) */
	case 2696u: st->new_window_count++; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:menu:new-window"); break;
	case 2697u: csg_copy_str(st->active_wsl_distro, sizeof(st->active_wsl_distro), p); csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:wsl:connect"); break;
	case 2698u: st->active_wsl_distro[0] = '\0'; csg_copy_str(st->last_route, sizeof(st->last_route), "ipc:wsl:reopen-local"); break;
	case 2699u: csg_copy_str(st->last_route, sizeof(st->last_route), "https://antigravity.google/docs"); break;

	default:
		return 0;
	}

	st->last_event_id = event_id;
	st->last_action = item->action_name;
	st->dispatch_count++;
	return 1;
}
