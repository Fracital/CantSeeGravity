/*
 * Drop-in context menu helper for ctx-files navigation, sidebar project rows,
 * conversation rows, aux/browser tabs, pins, group headers, customize sidebar,
 * workspace picker, plugin/agent rows, and Electron window menu.
 *
 * Mirrors src/uikit/ports/ctx-files/csg_uikit_ctx_files.c 1:1
 * (surface id 15, canonical event range 2600..2699).
 */

export const CTX_FILES_SURFACE_ID = 15;
export const CTX_FILES_EVENT_BASE = 2600;
export const CTX_FILES_EVENT_LAST = 2699;
export const CTX_FILES_Z_INDEX = 2147482000;

export const CTX_FILES_TOKENS = Object.freeze([
  { cssVar: "--ctx-overlay-bg", value: "var(--card, #11261e)" },
  { cssVar: "--ctx-overlay-border", value: "var(--border, #264036)" },
  { cssVar: "--ctx-overlay-fg", value: "var(--foreground, #eef4f1)" },
  { cssVar: "--ctx-overlay-fg-muted", value: "var(--muted-foreground, #9ab0a7)" },
  { cssVar: "--ctx-overlay-hover-bg", value: "var(--secondary, #1b362b)" },
  { cssVar: "--ctx-overlay-destructive", value: "var(--destructive, #e23a3a)" },
  { cssVar: "--ctx-overlay-radius", value: "12px" },
  { cssVar: "--ctx-overlay-item-radius", value: "7px" },
  { cssVar: "--ctx-overlay-min-width", value: "160px" },
  { cssVar: "--ctx-overlay-z-index", value: "2147482000" }
]);

export const CTX_FILES_SURFACE_NODES = Object.freeze([
  { id: 15000, parentId: 0, tag: "div", domId: "csg-ctx-files-root", x: 0, y: 0, w: 1829, h: 983, eventId: 0 },
  { id: 15001, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-project-row", x: 220, y: 225, w: 224, h: 286, eventId: 2600 },
  { id: 15002, parentId: 15000, tag: "div", domId: "csg-ctx-conversation-row", x: 220, y: 225, w: 180, h: 278, eventId: 2610 },
  { id: 15003, parentId: 15000, tag: "div", domId: "csg-ctx-conv-submenus", x: 404, y: 350, w: 210, h: 160, eventId: 2629 },
  { id: 15004, parentId: 15000, tag: "div", domId: "csg-ctx-aux-tab", x: 960, y: 42, w: 200, h: 204, eventId: 2649 },
  { id: 15005, parentId: 15000, tag: "div", domId: "csg-ctx-browser-tab", x: 260, y: 36, w: 240, h: 360, eventId: 2656 },
  { id: 15006, parentId: 15000, tag: "div", domId: "csg-ctx-pinned-actions", x: 200, y: 195, w: 224, h: 113, eventId: 2670 },
  { id: 15007, parentId: 15000, tag: "div", domId: "csg-ctx-conv-group-header", x: 200, y: 240, w: 224, h: 226, eventId: 2673 },
  { id: 15008, parentId: 15000, tag: "div", domId: "csg-ctx-workspace-picker", x: 662, y: 456, w: 248, h: 378, eventId: 2680 },
  { id: 15009, parentId: 15000, tag: "div", domId: "csg-ctx-customize-sidebar", x: 224, y: 195, w: 240, h: 157, eventId: 2685 },
  { id: 15010, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-plugin-row", x: 220, y: 160, w: 180, h: 94, eventId: 2690 },
  { id: 15011, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-agent-row", x: 220, y: 120, w: 180, h: 94, eventId: 2693 },
  { id: 15012, parentId: 15000, tag: "div", domId: "csg-ctx-electron-window-menu", x: 8, y: 70, w: 200, h: 124, eventId: 2696 }
]);

const selTestId = (v) => `[data-${"testid"}="${v}"]`;

export const CTX_FILES_MENUS = Object.freeze([
  Object.freeze({
    id: "sidebar_project_row",
    title: "Project options",
    targetSelector: selTestId("project-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22792,
    panelRect: Object.freeze({ x: 220, y: 225, w: 224, h: 286 }),
    items: Object.freeze([
      { id: "proj_pin", label: "Pin Project", shortcut: "", iconId: "keep", testId: "group-header-pin-item", actionName: "ctx_files:project.toggle_pin", refAnchor: "main.js:22561,22798", eventId: 2600, kind: "action" },
      { id: "proj_copy_name", label: "Copy Project Name", shortcut: "", iconId: "content_copy", testId: "group-header-copy-item", actionName: "ctx_files:project.copy_name", refAnchor: "main.js:22561,22799", eventId: 2601, kind: "action" },
      { id: "proj_settings", label: "Project Settings", shortcut: "", iconId: "settings", testId: "group-header-settings-item", actionName: "ctx_files:project.open_settings", refAnchor: "main.js:22561,22799", eventId: 2602, kind: "action" },
      { id: "proj_reveal", label: "Reveal in File Manager", shortcut: "", iconId: "folder_open", testId: "group-header-reveal-item", actionName: "ctx_files:project.reveal_in_file_manager", refAnchor: "main.js:22561,22797", eventId: 2603, kind: "action" },
      { id: "proj_open_ide", label: "Open in IDE", shortcut: "", iconId: "open_in_new", testId: "group-header-cider-item", actionName: "ctx_files:project.open_in_ide", refAnchor: "main.js:22562,22797", eventId: 2604, kind: "action" },
      { id: "proj_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "group-header-rename-item", actionName: "ctx_files:project.rename", refAnchor: "main.js:22562", eventId: 2605, kind: "action" },
      { id: "proj_move_up", label: "Move Up", shortcut: "", iconId: "arrow_upward", testId: "group-header-move-up-item", actionName: "ctx_files:project.move_up", refAnchor: "main.js:22562", eventId: 2606, kind: "action" },
      { id: "proj_move_down", label: "Move Down", shortcut: "", iconId: "arrow_downward", testId: "group-header-move-down-item", actionName: "ctx_files:project.move_down", refAnchor: "main.js:22563", eventId: 2607, kind: "action" },
      { id: "proj_archive", label: "Archive Project", shortcut: "", iconId: "archive", testId: "group-header-archive-item", actionName: "ctx_files:project.archive", refAnchor: "main.js:22563,22800", eventId: 2608, kind: "action" },
      { id: "proj_delete", label: "Delete Project", shortcut: "", iconId: "delete", testId: "group-header-delete-item", actionName: "ctx_files:project.delete", refAnchor: "main.js:22563,22800", eventId: 2609, kind: "action", destructive: true }
    ])
  }),

  Object.freeze({
    id: "conversation_row",
    title: "More options",
    targetSelector: '[data-testid^="conversation-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20135,
    panelRect: Object.freeze({ x: 220, y: 225, w: 180, h: 278 }),
    items: Object.freeze([
      { id: "conv_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "conversation-rename-menu-item", actionName: "ctx_files:conversation.rename", refAnchor: "main.js:20144", eventId: 2610, kind: "action" },
      { id: "conv_pin", label: "Unpin", shortcut: "Alt+Shift+P", iconId: "keep_off", testId: "conversation-pin-menu-item", actionName: "ctx_files:conversation.toggle_pin", refAnchor: "main.js:20144", eventId: 2611, kind: "action" },
      { id: "conv_pin_workspace", label: "Pin Entire Project", shortcut: "", iconId: "keep", testId: "conversation-pin-workspace-menu-item", actionName: "ctx_files:conversation.toggle_pin_workspace", refAnchor: "main.js:20144", eventId: 2612, kind: "action" },
      { id: "conv_mark_unread", label: "Mark Unread", shortcut: "", iconId: "mark_chat_unread", testId: "conversation-mark-read-menu-item", actionName: "ctx_files:conversation.toggle_unread", refAnchor: "main.js:20144", eventId: 2613, kind: "action" },
      { id: "conv_move_to_group", label: "Move to Group", shortcut: "", iconId: "folder", testId: "conversation-groups-submenu", submenuId: "conv_group_submenu", actionName: "ctx_files:conversation.move_to_group", refAnchor: "main.js:20116,20148", eventId: 2614, kind: "submenu", hasSubmenu: true },
      { id: "conv_move_to_project", label: "Move to Project", shortcut: "", iconId: "cloud", testId: "conversation-projects-submenu", submenuId: "conv_project_submenu", actionName: "ctx_files:conversation.move_to_project", refAnchor: "main.js:20124,20148", eventId: 2615, kind: "submenu", hasSubmenu: true },
      { id: "conv_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20148" },
      { id: "conv_open_new_tab", label: "Open in New Tab", shortcut: "", iconId: "open_in_new", testId: "conversation-open-in-new-tab-menu-item", actionName: "ctx_files:conversation.open_in_new_tab", refAnchor: "main.js:20147", eventId: 2616, kind: "action" },
      { id: "conv_copy_link", label: "Copy Link", shortcut: "", iconId: "link", testId: "conversation-copy-link-menu-item", actionName: "ctx_files:conversation.copy_link", refAnchor: "main.js:20145", eventId: 2617, kind: "action" },
      { id: "conv_copy", label: "Copy", shortcut: "", iconId: "content_copy", testId: "conversation-copy-submenu", submenuId: "conv_copy_submenu", actionName: "ctx_files:conversation.copy_submenu", refAnchor: "main.js:20130,20145", eventId: 2618, kind: "submenu", hasSubmenu: true },
      { id: "conv_fork", label: "Fork", shortcut: "", iconId: "fork_left", testId: "conversation-fork-submenu", submenuId: "conv_fork_submenu", actionName: "ctx_files:conversation.fork_submenu", refAnchor: "main.js:20115,20145", eventId: 2619, kind: "submenu", hasSubmenu: true },
      { id: "conv_split", label: "Split", shortcut: "", iconId: "splitscreen_vertical_add", testId: "conversation-split-submenu", submenuId: "conv_split_submenu", actionName: "ctx_files:conversation.split_submenu", refAnchor: "main.js:20127,20146", eventId: 2620, kind: "submenu", hasSubmenu: true },
      { id: "conv_share", label: "Share", shortcut: "", iconId: "link_2", testId: "conversation-share-menu-item", actionName: "ctx_files:conversation.share", refAnchor: "main.js:20147", eventId: 2621, kind: "action" },
      { id: "conv_sep_2", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20148" },
      { id: "conv_stop", label: "Stop", shortcut: "", iconId: "stop_circle", testId: "conversation-stop-menu-item", actionName: "ctx_files:conversation.stop", refAnchor: "main.js:20148", eventId: 2622, kind: "action" },
      { id: "conv_archive", label: "Archive", shortcut: "Ctrl+Shift+A", iconId: "archive", testId: "conversation-archive-menu-item", actionName: "ctx_files:conversation.archive", refAnchor: "main.js:20148", eventId: 2623, kind: "action" },
      { id: "conv_delete", label: "Delete", shortcut: "", iconId: "delete", testId: "conversation-delete-menu-item", actionName: "ctx_files:conversation.delete", refAnchor: "main.js:20149", eventId: 2624, kind: "action", destructive: true },
      { id: "conv_restore", label: "Restore", shortcut: "", iconId: "unarchive", testId: "conversation-restore-menu-item", actionName: "ctx_files:conversation.restore", refAnchor: "main.js:20141", eventId: 2625, kind: "action", archivedOnly: true },
      { id: "conv_delete_perm", label: "Delete Permanently", shortcut: "", iconId: "delete", testId: "conversation-delete-menu-item", actionName: "ctx_files:conversation.delete_permanently", refAnchor: "main.js:20141", eventId: 2626, kind: "action", archivedOnly: true, destructive: true },
      { id: "conv_resolve", label: "Resolve", shortcut: "", iconId: "check", testId: "conversation-resolve-menu-item", actionName: "ctx_files:conversation.resolve", refAnchor: "main.js:20142", eventId: 2627, kind: "action", inboxOnly: true },
      { id: "conv_snooze", label: "Snooze", shortcut: "", iconId: "schedule", testId: "conversation-snooze-submenu", submenuId: "conv_snooze_submenu", actionName: "ctx_files:conversation.snooze_submenu", refAnchor: "main.js:20142", eventId: 2628, kind: "submenu", inboxOnly: true, hasSubmenu: true }
    ])
  }),

  Object.freeze({
    id: "conv_submenus",
    title: "Conversation Submenus",
    targetSelector: '[data-testid^="conversation-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20115,
    panelRect: Object.freeze({ x: 404, y: 350, w: 210, h: 160 }),
    items: Object.freeze([
      { id: "copy_link", label: "Conversation Link", shortcut: "", iconId: "link", testId: "conversation-copy-link", actionName: "ctx_files:copy.conversation_link", refAnchor: "main.js:20130", eventId: 2629, kind: "action" },
      { id: "copy_name", label: "Conversation Name", shortcut: "", iconId: "content_copy", testId: "conversation-copy-name", actionName: "ctx_files:copy.conversation_name", refAnchor: "main.js:20131", eventId: 2630, kind: "action" },
      { id: "copy_id", label: "Conversation ID", shortcut: "", iconId: "content_copy", testId: "conversation-copy-id", actionName: "ctx_files:copy.conversation_id", refAnchor: "main.js:20131", eventId: 2631, kind: "action" },
      { id: "copy_workspace_name", label: "Workspace Name", shortcut: "", iconId: "content_copy", testId: "conversation-copy-workspace-name", actionName: "ctx_files:copy.workspace_name", refAnchor: "main.js:20131", eventId: 2632, kind: "action" },
      { id: "copy_project_name", label: "Project Name", shortcut: "", iconId: "content_copy", testId: "conversation-copy-project-name", actionName: "ctx_files:copy.project_name", refAnchor: "main.js:20131", eventId: 2633, kind: "action" },
      { id: "fork_current", label: "Fork in Current Workspace", shortcut: "", iconId: "fork_left", testId: "conversation-fork-current", actionName: "ctx_files:fork.current_workspace", refAnchor: "main.js:17674,20115", eventId: 2634, kind: "action" },
      { id: "fork_shared", label: "Fork in Shared Workspace", shortcut: "", iconId: "fork_left", testId: "conversation-fork-shared", actionName: "ctx_files:fork.shared_workspace", refAnchor: "main.js:17674,20115", eventId: 2635, kind: "action" },
      { id: "fork_new_workspace", label: "Fork in New Workspace", shortcut: "", iconId: "fork_left", testId: "conversation-fork-new-workspace", actionName: "ctx_files:fork.new_workspace", refAnchor: "main.js:17674,20115", eventId: 2636, kind: "action" },
      { id: "split_right", label: "Split Right", shortcut: "Ctrl+\\", iconId: "splitscreen_vertical_add", testId: "conversation-split-split-right", actionName: "ctx_files:split.right", refAnchor: "main.js:20127", eventId: 2637, kind: "action" },
      { id: "split_down", label: "Split Down", shortcut: "Ctrl+Shift+\\", iconId: "splitscreen_vertical_add", testId: "conversation-split-split-down", actionName: "ctx_files:split.down", refAnchor: "main.js:20127", eventId: 2638, kind: "action" },
      { id: "split_replace_new", label: "Replace with New", shortcut: "", iconId: "open_in_new", testId: "conversation-split-replace-with-new", actionName: "ctx_files:split.replace_with_new", refAnchor: "main.js:20128", eventId: 2639, kind: "action" },
      { id: "split_remove", label: "Remove from Split", shortcut: "", iconId: "close", testId: "conversation-split-remove-from-split", actionName: "ctx_files:split.remove_from_split", refAnchor: "main.js:20128", eventId: 2640, kind: "action", splitOnly: true },
      { id: "group_new", label: "New Group", shortcut: "", iconId: "add", testId: "conversation-groups-new", actionName: "ctx_files:group_sub.new_group", refAnchor: "main.js:20116", eventId: 2641, kind: "action" },
      { id: "group_remove", label: "Remove from Group", shortcut: "", iconId: "remove", testId: "conversation-groups-remove", actionName: "ctx_files:group_sub.remove_from_group", refAnchor: "main.js:20116", eventId: 2642, kind: "action" },
      { id: "move_proj_new", label: "New Project...", shortcut: "", iconId: "add", testId: "conversation-projects-new", actionName: "ctx_files:proj_sub.new_project", refAnchor: "main.js:20125", eventId: 2643, kind: "action" },
      { id: "move_proj_remove", label: "Remove from Project", shortcut: "", iconId: "remove", testId: "conversation-projects-remove", actionName: "ctx_files:proj_sub.remove_from_project", refAnchor: "main.js:20125", eventId: 2644, kind: "action" },
      { id: "snooze_1h", label: "In 1 hour", shortcut: "", iconId: "schedule", testId: "conversation-snooze-menu-one_hour", actionName: "ctx_files:snooze.one_hour", refAnchor: "main.js:16746", eventId: 2645, kind: "action" },
      { id: "snooze_3h", label: "In 3 hours", shortcut: "", iconId: "schedule", testId: "conversation-snooze-menu-three_hours", actionName: "ctx_files:snooze.three_hours", refAnchor: "main.js:16746", eventId: 2646, kind: "action" },
      { id: "snooze_tomorrow", label: "Tomorrow", shortcut: "9:00 AM", iconId: "schedule", testId: "conversation-snooze-menu-tomorrow", actionName: "ctx_files:snooze.tomorrow", refAnchor: "main.js:16747", eventId: 2647, kind: "action" },
      { id: "snooze_next_week", label: "Next week", shortcut: "Mon 9:00 AM", iconId: "schedule", testId: "conversation-snooze-menu-next_week", actionName: "ctx_files:snooze.next_week", refAnchor: "main.js:16747", eventId: 2648, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "aux_tab",
    title: "Tab Actions",
    targetSelector: ".agy-aux-tab",
    refFile: "parity/reverse/bundles/main.js",
    refLine: 23354,
    panelRect: Object.freeze({ x: 960, y: 42, w: 200, h: 204 }),
    items: Object.freeze([
      { id: "tab_keep_open", label: "Keep Open", shortcut: "", iconId: "keep", testId: "keep-open-tab", actionName: "ctx_files:tab.keep_open", refAnchor: "main.js:23357", eventId: 2649, kind: "action" },
      { id: "tab_pin", label: "Pin Tab", shortcut: "", iconId: "keep", testId: "pin-tab", actionName: "ctx_files:tab.toggle_pin", refAnchor: "main.js:23358", eventId: 2650, kind: "action" },
      { id: "tab_mute", label: "Mute Tab", shortcut: "", iconId: "volume_off", testId: "toggle-mute-tab", actionName: "ctx_files:tab.toggle_mute", refAnchor: "main.js:23358", eventId: 2651, kind: "action" },
      { id: "tab_close", label: "Close Tab", shortcut: "Ctrl+W", iconId: "close", testId: "close-tab", actionName: "ctx_files:tab.close", refAnchor: "main.js:23358", eventId: 2652, kind: "action" },
      { id: "tab_close_others", label: "Close Other Tabs", shortcut: "", iconId: "close", testId: "close-other-tabs", actionName: "ctx_files:tab.close_others", refAnchor: "main.js:23358", eventId: 2653, kind: "action" },
      { id: "tab_close_left", label: "Close Tabs to the Left", shortcut: "", iconId: "arrow_back", testId: "close-tabs-to-the-left", actionName: "ctx_files:tab.close_left", refAnchor: "main.js:23358", eventId: 2654, kind: "action" },
      { id: "tab_close_right", label: "Close Tabs to the Right", shortcut: "", iconId: "arrow_forward", testId: "close-tabs-to-the-right", actionName: "ctx_files:tab.close_right", refAnchor: "main.js:23359", eventId: 2655, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "browser_tab",
    title: "Browser Tab Actions",
    targetSelector: "#agy-browser-tabstrip .agy-tab",
    refFile: "live.js",
    refLine: 11804,
    panelRect: Object.freeze({ x: 260, y: 36, w: 240, h: 360 }),
    items: Object.freeze([
      { id: "btab_unsplit_only", label: "Unsplit to Only This Tab", shortcut: "", iconId: "unsplit", testId: "btab-unsplit-only", actionName: "ctx_files:browser_tab.unsplit_only", refAnchor: "live.js:11834", eventId: 2656, kind: "action", splitOnly: true },
      { id: "btab_unsplit", label: "Unsplit", shortcut: "", iconId: "unsplit", testId: "btab-unsplit", actionName: "ctx_files:browser_tab.unsplit", refAnchor: "live.js:11845", eventId: 2657, kind: "action", splitOnly: true },
      { id: "btab_sep_split", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11852" },
      { id: "btab_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "btab-rename", actionName: "ctx_files:browser_tab.rename", refAnchor: "live.js:11856", eventId: 2658, kind: "action" },
      { id: "btab_unpin", label: "Unpin", shortcut: "", iconId: "keep_off", testId: "btab-unpin", actionName: "ctx_files:browser_tab.unpin", refAnchor: "live.js:11865", eventId: 2659, kind: "action" },
      { id: "btab_duplicate", label: "Duplicate Tab", shortcut: "", iconId: "content_copy", testId: "btab-duplicate", actionName: "ctx_files:browser_tab.duplicate", refAnchor: "live.js:11870", eventId: 2660, kind: "action" },
      { id: "btab_archive", label: "Archive", shortcut: "", iconId: "archive", testId: "btab-archive", actionName: "ctx_files:browser_tab.archive", refAnchor: "live.js:11874", eventId: 2661, kind: "action" },
      { id: "btab_split", label: "Open in Split Pane", shortcut: "", iconId: "splitscreen_vertical_add", testId: "btab-split", actionName: "ctx_files:browser_tab.open_split", refAnchor: "live.js:11885", eventId: 2662, kind: "action" },
      { id: "btab_sep_mon", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11899" },
      { id: "btab_monitor_1", label: "Move to Monitor 1", shortcut: "", iconId: "monitor", testId: "btab-monitor-1", actionName: "ctx_files:browser_tab.move_monitor_1", refAnchor: "live.js:11901", eventId: 2663, kind: "action" },
      { id: "btab_monitor_2", label: "Move to Monitor 2", shortcut: "", iconId: "monitor", testId: "btab-monitor-2", actionName: "ctx_files:browser_tab.move_monitor_2", refAnchor: "live.js:11914", eventId: 2664, kind: "action" },
      { id: "btab_move_first", label: "Move Active Session First on Type", shortcut: "", iconId: "", testId: "btab-move-first", actionName: "ctx_files:browser_tab.toggle_move_first", refAnchor: "live.js:11930", eventId: 2665, kind: "checkbox" },
      { id: "btab_sep_grp", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11940" },
      { id: "btab_new_group", label: "New Folder Group...", shortcut: "", iconId: "folder", testId: "btab-new-group", actionName: "ctx_files:browser_tab.new_group", refAnchor: "live.js:11965", eventId: 2666, kind: "action" },
      { id: "btab_ungroup", label: "Ungroup", shortcut: "", iconId: "close", testId: "btab-ungroup", actionName: "ctx_files:browser_tab.ungroup", refAnchor: "live.js:11955", eventId: 2667, kind: "action" },
      { id: "btab_sep_del", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11988" },
      { id: "btab_delete", label: "Delete", shortcut: "", iconId: "delete", testId: "btab-delete", actionName: "ctx_files:browser_tab.delete", refAnchor: "live.js:11990", eventId: 2668, kind: "action", destructive: true },
      { id: "btab_close_others", label: "Close Other Tabs", shortcut: "", iconId: "close", testId: "btab-close-others", actionName: "ctx_files:browser_tab.close_others", refAnchor: "live.js:11928", eventId: 2669, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "pinned_actions",
    title: "Pinned Actions",
    targetSelector: selTestId("pinned-section-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22575,
    panelRect: Object.freeze({ x: 200, y: 195, w: 224, h: 113 }),
    items: Object.freeze([
      { id: "pin_hdr", label: "Sort By", kind: "header", testId: "group-header-sort-label", actionName: "ctx_files:pins.header", refAnchor: "main.js:22566", eventId: 0 },
      { id: "pin_sort_updated", label: "Last Updated", kind: "radio", testId: "group-header-sort-last_updated-item", actionName: "ctx_files:pins.sort_last_updated", refAnchor: "main.js:22560", eventId: 2670 },
      { id: "pin_sort_prompt", label: "Last Prompt", kind: "radio", testId: "group-header-sort-last_user_prompt-item", actionName: "ctx_files:pins.sort_last_prompt", refAnchor: "main.js:22560", eventId: 2671 },
      { id: "pin_sort_manual", label: "Manual Order", kind: "radio", checked: true, testId: "group-header-sort-custom-item", actionName: "ctx_files:pins.sort_manual", refAnchor: "main.js:22560", eventId: 2672 }
    ])
  }),

  Object.freeze({
    id: "conversation_group_header",
    title: "Group Actions",
    targetSelector: selTestId("conversation-group-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22569,
    panelRect: Object.freeze({ x: 200, y: 240, w: 224, h: 226 }),
    items: Object.freeze([
      { id: "grp_hdr", label: "Sort By", kind: "header", testId: "group-header-sort-label", actionName: "ctx_files:group.header", refAnchor: "main.js:22566", eventId: 0 },
      { id: "grp_sort_updated", label: "Last Updated", kind: "radio", checked: true, testId: "group-header-sort-last_updated-item", actionName: "ctx_files:group.sort_last_updated", refAnchor: "main.js:22566", eventId: 2673 },
      { id: "grp_sort_prompt", label: "Last Prompt", kind: "radio", testId: "group-header-sort-last_user_prompt-item", actionName: "ctx_files:group.sort_last_prompt", refAnchor: "main.js:22566", eventId: 2674 },
      { id: "grp_sort_manual", label: "Manual Order", kind: "radio", testId: "group-header-sort-custom-item", actionName: "ctx_files:group.sort_manual", refAnchor: "main.js:22566", eventId: 2675 },
      { id: "grp_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22566" },
      { id: "grp_rename", label: "Rename Group", iconId: "edit", testId: "group-header-rename-item", actionName: "ctx_files:group.rename", refAnchor: "main.js:22569", eventId: 2676, kind: "action" },
      { id: "grp_move_up", label: "Move Up", iconId: "arrow_upward", testId: "group-header-move-up-item", actionName: "ctx_files:group.move_up", refAnchor: "main.js:22569", eventId: 2677, kind: "action" },
      { id: "grp_move_down", label: "Move Down", iconId: "arrow_downward", testId: "group-header-move-down-item", actionName: "ctx_files:group.move_down", refAnchor: "main.js:22569", eventId: 2678, kind: "action" },
      { id: "grp_delete", label: "Delete Group", iconId: "delete", testId: "group-header-delete-item", actionName: "ctx_files:group.delete", refAnchor: "main.js:22569", eventId: 2679, kind: "action", destructive: true }
    ])
  }),

  Object.freeze({
    id: "workspace_picker",
    title: "Search Projects",
    targetSelector: "#csg-composer-workspace-btn",
    refFile: "parity/dom/menus/diffs/11_workspace_picker.json",
    refLine: 1,
    panelRect: Object.freeze({ x: 662, y: 456, w: 248, h: 378 }),
    items: Object.freeze([
      { id: "ws_search", label: "Search Projects", iconId: "search", testId: "workspace-picker-search", actionName: "ctx_files:workspace.search", refAnchor: "11_workspace_picker.json:28", eventId: 2680, kind: "search" },
      { id: "ws_select_project", label: "cantseegravity", iconId: "folder_project", checked: true, testId: "workspace-picker-item", actionName: "ctx_files:workspace.select", refAnchor: "11_workspace_picker.json:45", eventId: 2681, kind: "action" },
      { id: "ws_project_settings", label: "Project Settings", iconId: "settings", testId: "workspace-picker-settings", actionName: "ctx_files:workspace.open_settings", refAnchor: "11_workspace_picker.json:55", eventId: 2682, kind: "action" },
      { id: "ws_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "11_workspace_picker.json:271" },
      { id: "ws_new_project", label: "New Project", iconId: "folder_plus", testId: "workspace-picker-new", actionName: "ctx_files:workspace.new_project", refAnchor: "main.js:20288", eventId: 2683, kind: "action" },
      { id: "ws_sep_2", label: "", kind: "separator", eventId: 0, refAnchor: "11_workspace_picker.json:271" },
      { id: "ws_no_project", label: "No Project", iconId: "folder_off", testId: "workspace-picker-none", actionName: "ctx_files:workspace.no_project", refAnchor: "main.js:20325", eventId: 2684, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "customize_sidebar",
    title: "Customize Sidebar",
    targetSelector: selTestId("customize-sidebar-button"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22611,
    panelRect: Object.freeze({ x: 224, y: 195, w: 240, h: 157 }),
    items: Object.freeze([
      { id: "sb_group_by", label: "Group By", shortcut: "Status", testId: "customize-group-by", submenuId: "sb_group_by_sub", actionName: "ctx_files:sidebar.group_by", refAnchor: "main.js:22614", eventId: 2685, kind: "submenu", hasSubmenu: true },
      { id: "sb_sort_by", label: "Sort By", shortcut: "Last Updated", testId: "filter-sort-by", submenuId: "sb_sort_by_sub", actionName: "ctx_files:sidebar.sort_by", refAnchor: "main.js:22615", eventId: 2686, kind: "submenu", hasSubmenu: true },
      { id: "sb_filters", label: "Filters", testId: "customize-advanced-filters", submenuId: "sb_filters_sub", actionName: "ctx_files:sidebar.filters", refAnchor: "main.js:22598", eventId: 2687, kind: "submenu", hasSubmenu: true },
      { id: "sb_archived_only", label: "Archived Only", testId: "customize-archived-only", actionName: "ctx_files:sidebar.toggle_archived_only", refAnchor: "main.js:22616", eventId: 2688, kind: "checkbox" },
      { id: "sb_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22617" },
      { id: "sb_advanced", label: "Advanced", testId: "customize-advanced", submenuId: "sb_advanced_sub", actionName: "ctx_files:sidebar.advanced", refAnchor: "main.js:22603", eventId: 2689, kind: "submenu", hasSubmenu: true }
    ])
  }),

  Object.freeze({
    id: "sidebar_plugin_row",
    title: "Plugin Actions",
    targetSelector: selTestId("plugin-sidebar-sortable-item"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22491,
    panelRect: Object.freeze({ x: 220, y: 160, w: 180, h: 94 }),
    items: Object.freeze([
      { id: "plug_hide", label: "Hide", iconId: "visibility_off", testId: "plugin-sidebar-hide-menu-item", actionName: "ctx_files:plugin.hide", refAnchor: "main.js:22491", eventId: 2690, kind: "action" },
      { id: "plug_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22492" },
      { id: "plug_move_up", label: "Move Up", iconId: "arrow_upward", testId: "plugin-sidebar-move-up-menu-item", actionName: "ctx_files:plugin.move_up", refAnchor: "main.js:22492", eventId: 2691, kind: "action" },
      { id: "plug_move_down", label: "Move Down", iconId: "arrow_downward", testId: "plugin-sidebar-move-down-menu-item", actionName: "ctx_files:plugin.move_down", refAnchor: "main.js:22492", eventId: 2692, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "sidebar_agent_row",
    title: "Agent Actions",
    targetSelector: '[data-testid^="sidebar-agent-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20234,
    panelRect: Object.freeze({ x: 220, y: 120, w: 180, h: 94 }),
    items: Object.freeze([
      { id: "agent_hide", label: "Hide from Sidebar", iconId: "visibility_off", testId: "sidebar-agent-hide", actionName: "ctx_files:agent.hide", refAnchor: "main.js:20236", eventId: 2693, kind: "action" },
      { id: "agent_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20236" },
      { id: "agent_move_up", label: "Move Up", iconId: "arrow_upward", testId: "sidebar-agent-move-up", actionName: "ctx_files:agent.move_up", refAnchor: "main.js:20236", eventId: 2694, kind: "action" },
      { id: "agent_move_down", label: "Move Down", iconId: "arrow_downward", testId: "sidebar-agent-move-down", actionName: "ctx_files:agent.move_down", refAnchor: "main.js:20237", eventId: 2695, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "electron_window_menu",
    title: "Application Menu",
    targetSelector: "#app-logo-menu-trigger",
    refFile: "parity/reverse/asar/dist/menu.js",
    refLine: 244,
    panelRect: Object.freeze({ x: 8, y: 70, w: 200, h: 124 }),
    items: Object.freeze([
      { id: "file_new_window", label: "New Window", shortcut: "CmdOrCtrl+Shift+N", iconId: "open_in_new", testId: "electron-file-new-window", actionName: "ctx_files:window.new_window", refAnchor: "menu.js:250", eventId: 2696, kind: "action" },
      { id: "file_connect_wsl", label: "Connect to WSL", iconId: "terminal", testId: "electron-file-connect-wsl", submenuId: "wsl_distros", actionName: "ctx_files:window.connect_wsl", refAnchor: "menu.js:319", eventId: 2697, kind: "submenu", hasSubmenu: true },
      { id: "file_reopen_locally", label: "Reopen Locally", iconId: "computer", testId: "electron-file-reopen-locally", actionName: "ctx_files:window.reopen_locally", refAnchor: "menu.js:343", eventId: 2698, kind: "action" },
      { id: "help_docs", label: "Docs", iconId: "help", testId: "electron-help-docs", actionName: "ctx_files:window.open_docs", refAnchor: "menu.js:285", eventId: 2699, kind: "action" }
    ])
  })
]);

export function findCtxFilesMenu(id) {
  return CTX_FILES_MENUS.find((m) => m.id === id) || null;
}

export function findCtxFilesItem(eventId) {
  for (const m of CTX_FILES_MENUS) {
    for (const item of m.items) {
      if (item.eventId === eventId) return item;
    }
  }
  return null;
}

export function createCtxFilesState() {
  return {
    openMenuId: null,
    activeTargetId: "",
    activeWorkspace: "cantseegravity",
    searchQuery: "",
    renameBuffer: "",
    clipboardText: "",
    activeGroup: "",
    activeWslDistro: "",
    lastRoute: "",
    projectPinned: false,
    projectArchived: false,
    projectDeleted: false,
    projectOrder: 1,
    convPinned: false,
    convWorkspacePinned: false,
    convUnread: false,
    convArchived: false,
    convDeleted: 0,
    convStopped: false,
    convResolved: false,
    convSnoozeHours: 0,
    convSplitCount: 1,
    convForkMode: 0,
    convShared: false,
    tabCount: 5,
    tabActiveIndex: 2,
    tabPinned: false,
    tabMuted: false,
    tabKeepOpen: false,
    tabMonitor: 1,
    tabMoveFirstOnType: false,
    tabGrouped: false,
    pinsSortMode: "manual",
    groupSortMode: "last_updated",
    groupOrder: 1,
    groupDeleted: false,
    sidebarGroupBy: "status",
    sidebarSortBy: "last_updated",
    sidebarFilterMask: 0,
    sidebarArchivedOnly: false,
    sidebarAdvancedOpen: false,
    pluginHidden: false,
    pluginOrder: 1,
    agentHidden: false,
    agentOrder: 1,
    newWindowCount: 0,
    newTabCount: 0,
    openSubmenuId: null,
    lastEventId: 0,
    lastAction: "",
    dispatchCount: 0
  };
}

const GROUP_BY_CYCLE = ["project", "repo", "env", "status", "none"];
const SORT_BY_CYCLE = ["last_updated", "last_prompt", "manual"];

export function dispatchCtxFilesAction(state, eventId, payload = "") {
  const item = findCtxFilesItem(eventId);
  if (!state || !item) return null;
  const p = payload || state.activeTargetId || "default";

  switch (eventId) {
    case 2600: state.projectPinned = !state.projectPinned; break;
    case 2601: state.clipboardText = p; break;
    case 2602: state.lastRoute = "/settings/project"; break;
    case 2603: state.lastRoute = "ipc:reveal-in-file-manager"; break;
    case 2604: state.lastRoute = "ipc:open-in-ide"; break;
    case 2605: state.renameBuffer = p; break;
    case 2606: if (state.projectOrder > 0) state.projectOrder--; break;
    case 2607: state.projectOrder++; break;
    case 2608: state.projectArchived = true; break;
    case 2609: state.projectDeleted = true; break;

    case 2610: state.renameBuffer = p; break;
    case 2611: state.convPinned = !state.convPinned; break;
    case 2612: state.convWorkspacePinned = !state.convWorkspacePinned; break;
    case 2613: state.convUnread = !state.convUnread; break;
    case 2614: state.openSubmenuId = "conv_group_submenu"; state.activeGroup = p; break;
    case 2615: state.openSubmenuId = "conv_project_submenu"; state.activeWorkspace = p; break;
    case 2616: state.newTabCount++; state.lastRoute = "/c/new-tab"; break;
    case 2617: state.clipboardText = "https://antigravity.local/c/active"; break;
    case 2618: state.openSubmenuId = "conv_copy_submenu"; break;
    case 2619: state.openSubmenuId = "conv_fork_submenu"; break;
    case 2620: state.openSubmenuId = "conv_split_submenu"; break;
    case 2621: state.convShared = true; state.lastRoute = "ipc:conversation.share"; break;
    case 2622: state.convStopped = true; break;
    case 2623: state.convArchived = true; break;
    case 2624: state.convDeleted = 1; break;
    case 2625: state.convArchived = false; break;
    case 2626: state.convDeleted = 2; break;
    case 2627: state.convResolved = !state.convResolved; break;
    case 2628: state.openSubmenuId = "conv_snooze_submenu"; break;

    case 2629: state.clipboardText = "https://antigravity.local/c/link"; break;
    case 2630: state.clipboardText = p; break;
    case 2631: state.clipboardText = "cascade-id"; break;
    case 2632: state.clipboardText = state.activeWorkspace; break;
    case 2633: state.clipboardText = state.activeWorkspace; break;
    case 2634: state.convForkMode = 1; state.lastRoute = "ipc:conversation.fork.current"; break;
    case 2635: state.convForkMode = 2; state.lastRoute = "ipc:conversation.fork.shared"; break;
    case 2636: state.convForkMode = 3; state.lastRoute = "ipc:conversation.fork.new"; break;
    case 2637: state.convSplitCount++; state.lastRoute = "split:horizontal"; break;
    case 2638: state.convSplitCount++; state.lastRoute = "split:vertical"; break;
    case 2639: state.lastRoute = "split:replace_new"; break;
    case 2640: if (state.convSplitCount > 1) state.convSplitCount--; break;
    case 2641: state.activeGroup = p; break;
    case 2642: state.activeGroup = ""; break;
    case 2643: state.lastRoute = "ipc:project.create"; break;
    case 2644: state.activeWorkspace = "outside-of-project"; break;
    case 2645: state.convSnoozeHours = 1; break;
    case 2646: state.convSnoozeHours = 3; break;
    case 2647: state.convSnoozeHours = 24; break;
    case 2648: state.convSnoozeHours = 168; break;

    case 2649: state.tabKeepOpen = true; break;
    case 2650: state.tabPinned = !state.tabPinned; break;
    case 2651: state.tabMuted = !state.tabMuted; break;
    case 2652: if (state.tabCount > 0) state.tabCount--; break;
    case 2653: state.tabCount = 1; state.tabActiveIndex = 0; break;
    case 2654:
      if (state.tabActiveIndex > 0 && state.tabCount > state.tabActiveIndex) {
        state.tabCount -= state.tabActiveIndex;
        state.tabActiveIndex = 0;
      }
      break;
    case 2655:
      if (state.tabCount > state.tabActiveIndex + 1) {
        state.tabCount = state.tabActiveIndex + 1;
      }
      break;

    case 2656: state.convSplitCount = 1; state.lastRoute = "/c/focus-only"; break;
    case 2657: if (state.convSplitCount > 1) state.convSplitCount--; break;
    case 2658: state.renameBuffer = p; break;
    case 2659: state.convPinned = false; break;
    case 2660: if (state.tabCount < 16) state.tabCount++; break;
    case 2661: state.convArchived = true; break;
    case 2662: state.convSplitCount++; break;
    case 2663: state.tabMonitor = 1; break;
    case 2664: state.tabMonitor = 2; break;
    case 2665: state.tabMoveFirstOnType = !state.tabMoveFirstOnType; break;
    case 2666: state.tabGrouped = true; state.activeGroup = p; break;
    case 2667: state.tabGrouped = false; state.activeGroup = ""; break;
    case 2668: state.convDeleted = 1; if (state.tabCount > 0) state.tabCount--; break;
    case 2669: state.tabCount = 1; state.tabActiveIndex = 0; break;

    case 2670: state.pinsSortMode = "last_updated"; break;
    case 2671: state.pinsSortMode = "last_prompt"; break;
    case 2672: state.pinsSortMode = "manual"; break;

    case 2673: state.groupSortMode = "last_updated"; break;
    case 2674: state.groupSortMode = "last_prompt"; break;
    case 2675: state.groupSortMode = "manual"; break;
    case 2676: state.renameBuffer = p; break;
    case 2677: if (state.groupOrder > 0) state.groupOrder--; break;
    case 2678: state.groupOrder++; break;
    case 2679: state.groupDeleted = true; break;

    case 2680: state.searchQuery = p; break;
    case 2681: state.activeWorkspace = p; break;
    case 2682: state.lastRoute = "/settings/project"; break;
    case 2683: state.lastRoute = "ipc:dialog.open-folder"; break;
    case 2684: state.activeWorkspace = "outside-of-project"; break;

    case 2685: {
      const idx = GROUP_BY_CYCLE.indexOf(state.sidebarGroupBy);
      state.sidebarGroupBy = GROUP_BY_CYCLE[(idx + 1) % GROUP_BY_CYCLE.length];
      break;
    }
    case 2686: {
      const idx = SORT_BY_CYCLE.indexOf(state.sidebarSortBy);
      state.sidebarSortBy = SORT_BY_CYCLE[(idx + 1) % SORT_BY_CYCLE.length];
      break;
    }
    case 2687: state.sidebarFilterMask ^= 1; break;
    case 2688: state.sidebarArchivedOnly = !state.sidebarArchivedOnly; break;
    case 2689: state.sidebarAdvancedOpen = !state.sidebarAdvancedOpen; break;

    case 2690: state.pluginHidden = true; break;
    case 2691: if (state.pluginOrder > 0) state.pluginOrder--; break;
    case 2692: state.pluginOrder++; break;

    case 2693: state.agentHidden = true; break;
    case 2694: if (state.agentOrder > 0) state.agentOrder--; break;
    case 2695: state.agentOrder++; break;

    case 2696: state.newWindowCount++; state.lastRoute = "ipc:menu:new-window"; break;
    case 2697: state.activeWslDistro = p; state.lastRoute = "ipc:wsl:connect"; break;
    case 2698: state.activeWslDistro = ""; state.lastRoute = "ipc:wsl:reopen-local"; break;
    case 2699: state.lastRoute = "https://antigravity.google/docs"; break;
    default:
      return null;
  }

  state.lastEventId = eventId;
  state.lastAction = item.actionName;
  state.dispatchCount++;

  if (typeof window !== "undefined") {
    if (typeof window.CsgCtxFilesDispatch === "function") {
      window.CsgCtxFilesDispatch({ eventId, actionName: item.actionName, payload: p, state });
    }
    if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:ctx-files-action", {
        detail: { eventId, actionName: item.actionName, payload: p }
      }));
    }
  }
  return { eventId, actionName: item.actionName, payload: p };
}

export function attachCtxFilesMenus(rootEl, state = createCtxFilesState()) {
  if (typeof document === "undefined" || !rootEl) return () => {};
  let activePanel = null;
  let activeSubPanel = null;

  const SUBMENU_ITEMS = {
    conv_copy_submenu: [2629, 2630, 2631, 2632, 2633],
    conv_fork_submenu: [2634, 2635, 2636],
    conv_split_submenu: [2637, 2638, 2639, 2640],
    conv_group_submenu: [2641, 2642],
    conv_project_submenu: [2643, 2644],
    conv_snooze_submenu: [2645, 2646, 2647, 2648],
    sb_group_by_sub: [2685],
    sb_sort_by_sub: [2686],
    sb_filters_sub: [2687],
    sb_advanced_sub: [2689],
    wsl_distros: [2697, 2698]
  };

  function closeSubPanel() {
    if (activeSubPanel) {
      activeSubPanel.remove();
      activeSubPanel = null;
    }
    state.openSubmenuId = null;
  }

  function closePanel() {
    closeSubPanel();
    if (activePanel) {
      activePanel.remove();
      activePanel = null;
    }
    state.openMenuId = null;
  }

  function openSubmenu(submenuId, anchorBtn) {
    closeSubPanel();
    const ids = SUBMENU_ITEMS[submenuId];
    if (!ids || !ids.length) return;
    state.openSubmenuId = submenuId;
    const sub = document.createElement("div");
    sub.className = "csg-ctx-files-panel csg-ctx-files-submenu agy-overlay surface-glass";
    sub.setAttribute("role", "menu");
    sub.setAttribute("data-submenu-id", submenuId);
    const r = anchorBtn.getBoundingClientRect();
    sub.style.left = `${Math.max(4, Math.min(r.right + 4, (window.innerWidth || 1280) - 216))}px`;
    sub.style.top = `${Math.max(4, Math.min(r.top - 4, (window.innerHeight || 720) - 180))}px`;

    for (const evId of ids) {
      const it = findCtxFilesItem(evId);
      if (!it) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "csg-ctx-files-item";
      b.setAttribute("role", "menuitem");
      if (it.testId) b.setAttribute("data-testid", it.testId);
      const lbl = document.createElement("span");
      lbl.className = "csg-ctx-files-item-label";
      lbl.textContent = it.label;
      b.appendChild(lbl);
      if (it.shortcut) {
        const sc = document.createElement("span");
        sc.className = "csg-ctx-files-item-hint";
        sc.textContent = it.shortcut;
        b.appendChild(sc);
      }
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        dispatchCtxFilesAction(state, it.eventId, state.activeTargetId);
        closePanel();
      });
      sub.appendChild(b);
    }
    document.body.appendChild(sub);
    activeSubPanel = sub;
  }

  function openMenu(menuDef, x, y, targetId) {
    closePanel();
    state.openMenuId = menuDef.id;
    state.activeTargetId = targetId || "";

    const panel = document.createElement("div");
    panel.className = "csg-ctx-files-panel agy-overlay surface-glass";
    panel.setAttribute("role", "menu");
    panel.setAttribute("data-menu-id", menuDef.id);
    panel.style.left = `${Math.max(4, Math.min(x, (window.innerWidth || 1280) - menuDef.panelRect.w - 8))}px`;
    panel.style.top = `${Math.max(4, Math.min(y, (window.innerHeight || 720) - menuDef.panelRect.h - 8))}px`;

    for (const item of menuDef.items) {
      if (item.kind === "separator") {
        const sep = document.createElement("div");
        sep.className = "csg-ctx-files-sep";
        sep.setAttribute("role", "separator");
        panel.appendChild(sep);
        continue;
      }
      if (item.kind === "header") {
        const hdr = document.createElement("div");
        hdr.className = "csg-ctx-files-header";
        hdr.setAttribute("role", "presentation");
        hdr.textContent = item.label;
        panel.appendChild(hdr);
        continue;
      }
      if (item.kind === "search") {
        const wrap = document.createElement("div");
        wrap.className = "csg-ctx-files-search";
        const inp = document.createElement("input");
        inp.type = "text";
        inp.placeholder = item.label;
        inp.addEventListener("input", () => {
          dispatchCtxFilesAction(state, item.eventId, inp.value);
        });
        wrap.appendChild(inp);
        panel.appendChild(wrap);
        continue;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-ctx-files-item";
      btn.setAttribute("role", item.kind === "radio" ? "menuitemradio" : item.kind === "checkbox" ? "menuitemcheckbox" : "menuitem");
      if (item.testId) btn.setAttribute("data-testid", item.testId);
      if (item.destructive) btn.setAttribute("data-destructive", "true");
      if (item.hasSubmenu) btn.setAttribute("aria-haspopup", "menu");

      if (item.iconId) {
        const ic = document.createElement("span");
        ic.className = "csg-ctx-files-item-icon";
        ic.setAttribute("aria-hidden", "true");
        ic.dataset.icon = item.iconId;
        btn.appendChild(ic);
      }

      const lbl = document.createElement("span");
      lbl.className = "csg-ctx-files-item-label";
      lbl.textContent = item.label;
      btn.appendChild(lbl);

      if (item.shortcut) {
        const sc = document.createElement("span");
        sc.className = "csg-ctx-files-item-hint";
        sc.textContent = item.shortcut;
        btn.appendChild(sc);
      }

      if (item.hasSubmenu) {
        const ch = document.createElement("span");
        ch.className = "csg-ctx-files-item-chevron";
        ch.setAttribute("aria-hidden", "true");
        ch.textContent = ">";
        btn.appendChild(ch);
      }

      if (item.hasSubmenu && item.submenuId) {
        btn.addEventListener("pointerenter", () => {
          openSubmenu(item.submenuId, btn);
        });
      }

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        dispatchCtxFilesAction(state, item.eventId, state.activeTargetId);
        if (item.hasSubmenu && item.submenuId) {
          openSubmenu(item.submenuId, btn);
        } else {
          closePanel();
        }
      });
      panel.appendChild(btn);
    }

    document.body.appendChild(panel);
    activePanel = panel;
  }

  function onContextMenu(ev) {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    for (const menuDef of CTX_FILES_MENUS) {
      if (menuDef.id === "conv_submenus") continue;
      const match = target.closest(menuDef.targetSelector);
      if (match) {
        ev.preventDefault();
        ev.stopPropagation();
        const tid = match.getAttribute("data-cascade-id") || match.getAttribute("data-tab-id") || match.getAttribute("data-project-id") || match.id || "";
        openMenu(menuDef, ev.clientX, ev.clientY, tid);
        return;
      }
    }
  }

  function onDocPointerDown(ev) {
    const insideMain = activePanel && ev.target instanceof Node && activePanel.contains(ev.target);
    const insideSub = activeSubPanel && ev.target instanceof Node && activeSubPanel.contains(ev.target);
    if (activePanel && !insideMain && !insideSub) {
      closePanel();
    }
  }

  function matchAccelerator(ev) {
    const mod = ev.ctrlKey || ev.metaKey;
    const key = (ev.key || "").toLowerCase();
    if (ev.altKey && ev.shiftKey && !mod && key === "p") return 2611;
    if (mod && ev.shiftKey && !ev.altKey && key === "a") return 2623;
    if (mod && !ev.shiftKey && !ev.altKey && (ev.key === "\\" || ev.code === "Backslash")) return 2637;
    if (mod && ev.shiftKey && !ev.altKey && (ev.key === "|" || ev.key === "\\" || ev.code === "Backslash")) return 2638;
    if (mod && !ev.shiftKey && !ev.altKey && key === "w") return 2652;
    if (mod && ev.shiftKey && !ev.altKey && key === "n") return 2696;
    return 0;
  }

  function onDocKeyDown(ev) {
    if (ev.key === "Escape" && activePanel) {
      closePanel();
      return;
    }
    const accelEventId = matchAccelerator(ev);
    if (accelEventId) {
      ev.preventDefault();
      dispatchCtxFilesAction(state, accelEventId, state.activeTargetId || "accelerator");
      if (activePanel) closePanel();
    }
  }

  const CLICK_TRIGGER_MENU_IDS = new Set([
    "workspace_picker",
    "customize_sidebar",
    "pinned_actions",
    "electron_window_menu"
  ]);

  function onTriggerClick(ev) {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    for (const menuDef of CTX_FILES_MENUS) {
      if (!CLICK_TRIGGER_MENU_IDS.has(menuDef.id)) continue;
      const match = target.closest(menuDef.targetSelector);
      if (match) {
        ev.preventDefault();
        ev.stopPropagation();
        if (state.openMenuId === menuDef.id) {
          closePanel();
          return;
        }
        const rect = match.getBoundingClientRect();
        openMenu(menuDef, rect.left, rect.bottom + 4, match.id || menuDef.id);
        return;
      }
    }
  }

  rootEl.addEventListener("contextmenu", onContextMenu);
  rootEl.addEventListener("click", onTriggerClick);
  document.addEventListener("pointerdown", onDocPointerDown);
  document.addEventListener("keydown", onDocKeyDown);

  return () => {
    closePanel();
    rootEl.removeEventListener("contextmenu", onContextMenu);
    rootEl.removeEventListener("click", onTriggerClick);
    document.removeEventListener("pointerdown", onDocPointerDown);
    document.removeEventListener("keydown", onDocKeyDown);
  };
}

if (typeof window !== "undefined") {
  window.CsgCtxFiles = {
    CTX_FILES_SURFACE_ID,
    CTX_FILES_EVENT_BASE,
    CTX_FILES_EVENT_LAST,
    CTX_FILES_TOKENS,
    CTX_FILES_SURFACE_NODES,
    CTX_FILES_MENUS,
    findCtxFilesMenu,
    findCtxFilesItem,
    createCtxFilesState,
    dispatchCtxFilesAction,
    attachCtxFilesMenus
  };
}
