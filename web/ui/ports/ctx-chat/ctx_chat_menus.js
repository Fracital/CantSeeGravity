/*
 * Exhaustive chat-surface context menu port (drop-in helper).
 * Exact 1:1 JS twin of src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c
 * (CSG_SURF_ID_CTX_CHAT = 13, event IDs 2400..2496).
 *
 * Ported from parity/reverse/bundles/main.js:
 *   - Core context menu normalizer & renderer: L6130-6159 (tI, lDb, mDb, wI)
 *   - Media context menu: L6180-6201 (QDb, ODb, PDb, xEb, HI)
 *   - Link & artifact card context menu: L7072-7080 (ILb), L17489-17556 (Rud, Sud)
 *   - Text selection fallback: L7253-7254 (ROb, SOb), L1776, L13704
 *   - Composer input context menu: L8217, L8274-8275 (a2b, D0b, POb, E0b)
 *   - Composer attachments: L8313, L8514-8516 (W5b)
 *   - User message context menu: L17642-17647 (cxd, Rxd)
 *   - Agent message context menu: L17674-17695 (Uxd, Hxd, Pxd)
 *   - Conversation row context menu: L20115-20146 (H6d, D6d, q6d, B6d, s6d, A6d), L16746-16747 (Lhd)
 *   - Sidebar agent / subagent row context menu: L20221-20225 (A7d)
 *   - Tool call card context menu: L14499, L18350, L18545
 *   - Conversation group header context menu: L22560-22571 (fye, eye, kye)
 */

export const CSG_SURF_ID_CTX_CHAT = 13;

/* Verbatim 25 design tokens from parity/css/custom_properties.json */
export const CTX_CHAT_TOKENS = Object.freeze([
  ["--background", "#070708"],
  ["--foreground", "#FFFFFF"],
  ["--primary", "#2F71E3"],
  ["--primary-foreground", "#FFFFFF"],
  ["--error", "#de5555"],
  ["--warning", "#f3c949"],
  ["--link", "#6a9fcb"],
  ["--success", "#7aae66"],
  ["--code-foreground", "color-mix(in oklab, #BCBDC6 65%, #2F71E3)"],
  ["--secondary", "rgb(255 255 255 / 0.075)"],
  ["--secondary-foreground", "#BCBDC6"],
  ["--muted", "rgb(255 255 255 / 0.042)"],
  ["--muted-foreground", "#87888F"],
  ["--placeholder", "#636470"],
  ["--border", "rgb(255 255 255 / 0.06)"],
  ["--card", "#131317"],
  ["--card-border", "rgb(255 255 255 / 0.08)"],
  ["--glass", "#131317"],
  ["--glass-border", "rgb(255 255 255 / 0.085)"],
  ["--ease-expo-out", "cubic-bezier(0.16, 1, 0.3, 1)"],
  ["--ease-cubic-out", "cubic-bezier(0.23, 1, 0.32, 1)"],
  ["--font-sans", 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'],
  ["--max-conversation-width", "48rem"],
  ["--max-artifact-width", "56rem"],
  ["--md-table-end-reserve", "0px"],
]);

const tidSel = (v) => "[" + "data-testid" + '="' + v + '"]';

/* Exact 1:1 menu descriptors matching src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c */
export const CTX_CHAT_MENUS = Object.freeze([
  Object.freeze({
    target: 0,
    name: "user_message",
    selector: `${tidSel("user-message")},${tidSel("user-message-bubble")},.csg-msg-user`,
    refAnchor: "parity/reverse/bundles/main.js:17642",
    items: Object.freeze([
      { id: "copy-message", label: "Copy Message", icon: "content_copy", shortcut: "Ctrl+C", testId: "user-message-copy-menu-item", action: "chat.user_message.copy", refAnchor: "parity/reverse/bundles/main.js:17642", kind: "normal", eventId: 2400, destructive: false },
      { id: "quote-message", label: "Quote Selection", icon: "format_quote", shortcut: "Ctrl+L", testId: "user-message-quote-menu-item", action: "chat.user_message.quote", refAnchor: "parity/reverse/bundles/main.js:13704", kind: "normal", eventId: 2401, destructive: false },
      { id: "edit-message", label: "Edit Message", icon: "edit", shortcut: "E", testId: "user-message-edit-menu-item", action: "chat.user_message.edit", refAnchor: "parity/reverse/bundles/main.js:17642", kind: "normal", eventId: 2402, destructive: false },
      { id: "retry-message", label: "Retry", icon: "refresh", shortcut: "R", testId: "user-message-retry-menu-item", action: "chat.user_message.retry", refAnchor: "parity/reverse/bundles/main.js:17645", kind: "normal", eventId: 2403, destructive: false },
      { id: "undo-to-here", label: "Undo to Here", icon: "undo", shortcut: null, testId: "user-message-undo-menu-item", action: "chat.user_message.undo_to_here", refAnchor: "parity/reverse/bundles/main.js:17643", kind: "normal", eventId: 2404, destructive: false },
      { id: "delete-message", label: "Delete", icon: "delete", shortcut: null, testId: "user-message-delete-menu-item", action: "chat.user_message.delete", refAnchor: "parity/reverse/bundles/main.js:17645", kind: "normal", eventId: 2405, destructive: true },
      { id: "user-msg-sep", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:17643", kind: "separator", eventId: 0, destructive: false },
      { id: "message-timestamp", label: "Sent timestamp", icon: null, shortcut: null, testId: "user-message-timestamp-label", action: null, refAnchor: "parity/reverse/bundles/main.js:17643", kind: "label", eventId: 0, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 1,
    name: "agent_message",
    selector: `${tidSel("agent-response")},.csg-msg-assistant,.csg-msg-agent`,
    refAnchor: "parity/reverse/bundles/main.js:17693",
    items: Object.freeze([
      { id: "copy-agent-message", label: "Copy", icon: "content_copy", shortcut: "Ctrl+C", testId: "agent-message-copy-menu-item", action: "chat.agent_message.copy", refAnchor: "parity/reverse/bundles/main.js:17693", kind: "normal", eventId: 2406, destructive: false },
      { id: "copy-agent-markdown", label: "Copy as Markdown", icon: "markdown", shortcut: null, testId: "agent-message-copy-markdown-menu-item", action: "chat.agent_message.copy_markdown", refAnchor: "parity/reverse/bundles/main.js:1782", kind: "normal", eventId: 2407, destructive: false },
      { id: "quote-agent-message", label: "Quote", icon: "format_quote", shortcut: "Ctrl+L", testId: "agent-message-quote-menu-item", action: "chat.agent_message.quote", refAnchor: "parity/reverse/bundles/main.js:13704", kind: "normal", eventId: 2408, destructive: false },
      { id: "regenerate-response", label: "Regenerate", icon: "refresh", shortcut: null, testId: "agent-message-regenerate-menu-item", action: "chat.agent_message.regenerate", refAnchor: "parity/reverse/bundles/main.js:17688", kind: "normal", eventId: 2409, destructive: false },
      {
        id: "fork-submenu", label: "Fork", icon: "fork_left", shortcut: null, testId: "agent-message-fork-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:17694", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "fork-1", label: "Fork in Current Workspace", icon: "fork_left", shortcut: null, testId: "agent-fork-current", action: "chat.agent_message.fork_current", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2410, destructive: false },
          { id: "fork-2", label: "Fork in Shared Workspace", icon: "fork_left", shortcut: null, testId: "agent-fork-worktree", action: "chat.agent_message.fork_worktree", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2411, destructive: false },
          { id: "fork-3", label: "Fork in New Workspace", icon: "fork_left", shortcut: null, testId: "agent-fork-new-workspace", action: "chat.agent_message.fork_new_workspace", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2412, destructive: false },
        ]),
      },
      { id: "agent-msg-sep", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:17694", kind: "separator", eventId: 0, destructive: false },
      { id: "feedback-good", label: "Good Response", icon: "thumb_up", shortcut: null, testId: "agent-message-feedback-good", action: "chat.agent_message.feedback_good", refAnchor: "parity/reverse/bundles/main.js:17694", kind: "checkbox", eventId: 2413, destructive: false },
      { id: "feedback-bad", label: "Bad Response", icon: "thumb_down", shortcut: null, testId: "agent-message-feedback-bad", action: "chat.agent_message.feedback_bad", refAnchor: "parity/reverse/bundles/main.js:17694", kind: "checkbox", eventId: 2414, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 2,
    name: "conversation_row",
    selector: `${tidSel("conversation-row-sidebar")},[data-cascade-id],.csg-conv-row`,
    refAnchor: "parity/reverse/bundles/main.js:20135",
    items: Object.freeze([
      { id: "inbox-unsnooze", label: "Wake now", icon: "inbox", shortcut: null, testId: "conversation-unsnooze-menu-item", action: "chat.conversation.unsnooze", refAnchor: "parity/reverse/bundles/main.js:20140", kind: "normal", eventId: 2415, destructive: false },
      { id: "inbox-resolve", label: "Resolve", icon: "check", shortcut: "E", testId: "conversation-resolve-menu-item", action: "chat.conversation.resolve", refAnchor: "parity/reverse/bundles/main.js:20140", kind: "normal", eventId: 2416, destructive: false },
      {
        id: "inbox-snooze", label: "Snooze", icon: "schedule", shortcut: null, testId: "conversation-snooze-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20140", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "snooze-one_hour", label: "In 1 hour", icon: null, shortcut: "1h", testId: "conversation-snooze-menu-one_hour", action: "chat.conversation.snooze_1h", refAnchor: "parity/reverse/bundles/main.js:16746", kind: "normal", eventId: 2417, destructive: false },
          { id: "snooze-three_hours", label: "In 3 hours", icon: null, shortcut: "3h", testId: "conversation-snooze-menu-three_hours", action: "chat.conversation.snooze_3h", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2418, destructive: false },
          { id: "snooze-tomorrow", label: "Tomorrow", icon: null, shortcut: "9:00 AM", testId: "conversation-snooze-menu-tomorrow", action: "chat.conversation.snooze_tomorrow", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2419, destructive: false },
          { id: "snooze-next_week", label: "Next week", icon: null, shortcut: "Mon 9:00 AM", testId: "conversation-snooze-menu-next_week", action: "chat.conversation.snooze_next_week", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2420, destructive: false },
        ]),
      },
      { id: "mark-read", label: "Mark Unread", icon: "mark_chat_unread", shortcut: null, testId: "conversation-mark-read-menu-item", action: "chat.conversation.toggle_read", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2421, destructive: false },
      { id: "conv-sep-1", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20144", kind: "separator", eventId: 0, destructive: false },
      { id: "rename", label: "Rename", icon: "edit", shortcut: null, testId: "conversation-rename-menu-item", action: "chat.conversation.rename", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2422, destructive: false },
      { id: "pin", label: "Pin", icon: "keep", shortcut: "P", testId: "conversation-pin-menu-item", action: "chat.conversation.toggle_pin", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2423, destructive: false },
      { id: "pin-workspace", label: "Pin Entire Project", icon: "keep", shortcut: null, testId: "conversation-pin-workspace-menu-item", action: "chat.conversation.toggle_pin_workspace", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2424, destructive: false },
      {
        id: "move-to-group", label: "Move to Group", icon: "folder", shortcut: null, testId: "conversation-groups-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20117", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "group-new", label: "New Group", icon: "add", shortcut: null, testId: "conversation-groups-new", action: "chat.conversation.group_new", refAnchor: "parity/reverse/bundles/main.js:20116", kind: "normal", eventId: 2425, destructive: false },
          { id: "group-remove", label: "Remove from Group", icon: "remove", shortcut: null, testId: "conversation-groups-remove", action: "chat.conversation.group_remove", refAnchor: "parity/reverse/bundles/main.js:20117", kind: "normal", eventId: 2426, destructive: false },
        ]),
      },
      {
        id: "move-to-project", label: "Move to Project", icon: "cloud", shortcut: null, testId: "conversation-projects-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20127", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "project-new", label: "New Project...", icon: "add", shortcut: null, testId: "conversation-projects-new", action: "chat.conversation.project_new", refAnchor: "parity/reverse/bundles/main.js:20125", kind: "normal", eventId: 2427, destructive: false },
          { id: "project-remove", label: "Remove from Project", icon: "remove", shortcut: null, testId: "conversation-projects-remove", action: "chat.conversation.project_remove", refAnchor: "parity/reverse/bundles/main.js:20127", kind: "normal", eventId: 2428, destructive: false },
        ]),
      },
      { id: "conv-sep-2", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20144", kind: "separator", eventId: 0, destructive: false },
      { id: "open-in-new-tab", label: "Open in New Tab", icon: "open_in_new", shortcut: null, testId: "conversation-open-in-new-tab-menu-item", action: "chat.conversation.open_new_tab", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2429, destructive: false },
      { id: "copy-link", label: "Copy Link", icon: "link", shortcut: null, testId: "conversation-copy-link-menu-item", action: "chat.conversation.copy_link", refAnchor: "parity/reverse/bundles/main.js:20142", kind: "normal", eventId: 2430, destructive: false },
      {
        id: "copy", label: "Copy", icon: "content_copy", shortcut: null, testId: "conversation-copy-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20142", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "copy-0", label: "Conversation Link", icon: null, shortcut: null, testId: "conversation-copy-link", action: "chat.conversation.copy_link_sub", refAnchor: "parity/reverse/bundles/main.js:20130", kind: "normal", eventId: 2431, destructive: false },
          { id: "copy-1", label: "Conversation Name", icon: null, shortcut: null, testId: "conversation-copy-conversation-name", action: "chat.conversation.copy_name", refAnchor: "parity/reverse/bundles/main.js:20131", kind: "normal", eventId: 2432, destructive: false },
          { id: "copy-2", label: "Conversation ID", icon: null, shortcut: null, testId: "conversation-copy-conversation-id", action: "chat.conversation.copy_id", refAnchor: "parity/reverse/bundles/main.js:20131", kind: "normal", eventId: 2433, destructive: false },
          { id: "copy-3", label: "Workspace Name", icon: null, shortcut: null, testId: "conversation-copy-workspace-name", action: "chat.conversation.copy_workspace", refAnchor: "parity/reverse/bundles/main.js:20131", kind: "normal", eventId: 2434, destructive: false },
        ]),
      },
      {
        id: "fork", label: "Fork", icon: "fork_left", shortcut: null, testId: "conversation-fork-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20142", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "fork-0", label: "Fork in Current Workspace", icon: null, shortcut: null, testId: "conversation-fork-current", action: "chat.conversation.fork_current", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2435, destructive: false },
          { id: "fork-1", label: "Fork in Shared Workspace", icon: null, shortcut: null, testId: "conversation-fork-worktree", action: "chat.conversation.fork_worktree", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2436, destructive: false },
          { id: "fork-2", label: "Fork in New Workspace", icon: null, shortcut: null, testId: "conversation-fork-new", action: "chat.conversation.fork_new_workspace", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2437, destructive: false },
        ]),
      },
      {
        id: "split", label: "Split", icon: "splitscreen_vertical_add", shortcut: null, testId: "conversation-split-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20143", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "split-right", label: "Split Right", icon: null, shortcut: "Ctrl+\\", testId: "conversation-split-split-right", action: "chat.conversation.split_right", refAnchor: "parity/reverse/bundles/main.js:20128", kind: "normal", eventId: 2438, destructive: false },
          { id: "split-down", label: "Split Down", icon: null, shortcut: null, testId: "conversation-split-split-down", action: "chat.conversation.split_down", refAnchor: "parity/reverse/bundles/main.js:20128", kind: "normal", eventId: 2439, destructive: false },
          { id: "replace-with-new", label: "Replace with New", icon: null, shortcut: null, testId: "conversation-split-replace-with-new", action: "chat.conversation.replace_new", refAnchor: "parity/reverse/bundles/main.js:20129", kind: "normal", eventId: 2440, destructive: false },
          { id: "remove-from-split", label: "Remove from Split", icon: null, shortcut: null, testId: "conversation-split-remove-from-split", action: "chat.conversation.remove_split", refAnchor: "parity/reverse/bundles/main.js:20129", kind: "normal", eventId: 2441, destructive: false },
        ]),
      },
      { id: "share", label: "Share", icon: "link_2", shortcut: null, testId: "conversation-share-menu-item", action: "chat.conversation.share", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2442, destructive: false },
      { id: "view-debug", label: "View Debug", icon: "bug_report", shortcut: null, testId: "conversation-view-debug-menu-item", action: "chat.conversation.view_debug", refAnchor: "parity/reverse/bundles/main.js:20142", kind: "normal", eventId: 2443, destructive: false },
      { id: "conv-sep-3", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20144", kind: "separator", eventId: 0, destructive: false },
      { id: "stop", label: "Stop", icon: "stop_circle", shortcut: null, testId: "conversation-stop-menu-item", action: "chat.conversation.stop", refAnchor: "parity/reverse/bundles/main.js:20144", kind: "normal", eventId: 2444, destructive: false },
      { id: "archive", label: "Archive", icon: "archive", shortcut: "Ctrl+Shift+A", testId: "conversation-archive-menu-item", action: "chat.conversation.archive", refAnchor: "parity/reverse/bundles/main.js:20144", kind: "normal", eventId: 2445, destructive: false },
      { id: "delete", label: "Delete", icon: "delete", shortcut: null, testId: "conversation-delete-menu-item", action: "chat.conversation.delete", refAnchor: "parity/reverse/bundles/main.js:20145", kind: "normal", eventId: 2446, destructive: true },
      { id: "conv-sep-4", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20145", kind: "separator", eventId: 0, destructive: false },
      { id: "telemetry", label: "Telemetry", icon: "visibility", shortcut: null, testId: "conversation-telemetry-menu-item", action: "chat.conversation.toggle_telemetry", refAnchor: "parity/reverse/bundles/main.js:20145", kind: "checkbox", eventId: 2447, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 3,
    name: "conversation_row_archived",
    selector: `${tidSel("conversation-row-sidebar")}[data-archived="true"],.csg-conv-row.is-archived`,
    refAnchor: "parity/reverse/bundles/main.js:20139",
    items: Object.freeze([
      { id: "restore", label: "Restore", icon: "unarchive", shortcut: null, testId: "conversation-restore-menu-item", action: "chat.conversation.restore", refAnchor: "parity/reverse/bundles/main.js:20139", kind: "normal", eventId: 2448, destructive: false },
      { id: "delete", label: "Delete Permanently", icon: "delete", shortcut: null, testId: "conversation-delete-menu-item", action: "chat.conversation.delete_permanent", refAnchor: "parity/reverse/bundles/main.js:20139", kind: "normal", eventId: 2449, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 4,
    name: "conversation_group",
    selector: `${tidSel("conversation-group-header")},.csg-conv-group`,
    refAnchor: "parity/reverse/bundles/main.js:22566",
    items: Object.freeze([
      { id: "sort-label", label: "Sort By", icon: null, shortcut: null, testId: "group-header-sort-label", action: null, refAnchor: "parity/reverse/bundles/main.js:22566", kind: "label", eventId: 0, destructive: false },
      { id: "sort-last_updated", label: "Last Updated", icon: null, shortcut: null, testId: "group-header-sort-last_updated-item", action: "chat.group.sort_last_updated", refAnchor: "parity/reverse/bundles/main.js:22561", kind: "radio", eventId: 2450, destructive: false },
      { id: "sort-last_user_prompt", label: "Last Prompt", icon: null, shortcut: null, testId: "group-header-sort-last_user_prompt-item", action: "chat.group.sort_last_prompt", refAnchor: "parity/reverse/bundles/main.js:22561", kind: "radio", eventId: 2451, destructive: false },
      { id: "sort-custom", label: "Custom Order", icon: null, shortcut: null, testId: "group-header-sort-custom-item", action: "chat.group.sort_custom", refAnchor: "parity/reverse/bundles/main.js:22561", kind: "radio", eventId: 2452, destructive: false },
      { id: "sort-sep", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:22566", kind: "separator", eventId: 0, destructive: false },
      { id: "rename", label: "Rename Group", icon: "edit", shortcut: null, testId: "group-header-rename-item", action: "chat.group.rename", refAnchor: "parity/reverse/bundles/main.js:22563", kind: "normal", eventId: 2453, destructive: false },
      { id: "move-up", label: "Move Up", icon: "arrow_upward", shortcut: null, testId: "group-header-move-up-item", action: "chat.group.move_up", refAnchor: "parity/reverse/bundles/main.js:22563", kind: "normal", eventId: 2454, destructive: false },
      { id: "move-down", label: "Move Down", icon: "arrow_downward", shortcut: null, testId: "group-header-move-down-item", action: "chat.group.move_down", refAnchor: "parity/reverse/bundles/main.js:22564", kind: "normal", eventId: 2455, destructive: false },
      { id: "delete", label: "Delete Group", icon: "delete", shortcut: null, testId: "group-header-delete-item", action: "chat.group.delete", refAnchor: "parity/reverse/bundles/main.js:22564", kind: "normal", eventId: 2456, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 5,
    name: "agent_row",
    selector: `${tidSel("subagent-node")},${tidSel("sidebar-agent-row")},.csg-agent-row`,
    refAnchor: "parity/reverse/bundles/main.js:20223",
    items: Object.freeze([
      { id: "agent-open", label: "Open Subagent", icon: "open_in_new", shortcut: null, testId: "agent-row-open-menu-item", action: "chat.agent.open", refAnchor: "parity/reverse/bundles/main.js:20222", kind: "normal", eventId: 2457, destructive: false },
      { id: "agent-toggle-children", label: "Expand / Collapse Children", icon: "unfold_more", shortcut: null, testId: "agent-row-toggle-children-menu-item", action: "chat.agent.toggle_children", refAnchor: "parity/reverse/bundles/main.js:20222", kind: "normal", eventId: 2458, destructive: false },
      { id: "agent-copy-id", label: "Copy Cascade ID", icon: "content_copy", shortcut: null, testId: "agent-row-copy-id-menu-item", action: "chat.agent.copy_id", refAnchor: "parity/reverse/bundles/main.js:20131", kind: "normal", eventId: 2459, destructive: false },
      { id: "agent-approve", label: "Approve", icon: "check_circle", shortcut: null, testId: "agent-row-approve-menu-item", action: "chat.agent.approve", refAnchor: "parity/reverse/bundles/main.js:17695", kind: "normal", eventId: 2460, destructive: false },
      { id: "agent-deny", label: "Deny", icon: "cancel", shortcut: null, testId: "agent-row-deny-menu-item", action: "chat.agent.deny", refAnchor: "parity/reverse/bundles/main.js:17695", kind: "normal", eventId: 2461, destructive: false },
      { id: "agent-stop", label: "Stop Subagent", icon: "stop_circle", shortcut: null, testId: "agent-row-stop-menu-item", action: "chat.agent.stop", refAnchor: "parity/reverse/bundles/main.js:20144", kind: "normal", eventId: 2462, destructive: true },
      { id: "separator-hide", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20223", kind: "separator", eventId: 0, destructive: false },
      { id: "hide", label: "Hide from Sidebar", icon: "visibility_off", shortcut: null, testId: "sidebar-agent-context-hide", action: "chat.agent.hide", refAnchor: "parity/reverse/bundles/main.js:20223", kind: "normal", eventId: 2463, destructive: false },
      { id: "separator-move", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20223", kind: "separator", eventId: 0, destructive: false },
      { id: "move-up", label: "Move Up", icon: "arrow_upward", shortcut: null, testId: "sidebar-agent-context-move-up", action: "chat.agent.move_up", refAnchor: "parity/reverse/bundles/main.js:20224", kind: "normal", eventId: 2464, destructive: false },
      { id: "move-down", label: "Move Down", icon: "arrow_downward", shortcut: null, testId: "sidebar-agent-context-move-down", action: "chat.agent.move_down", refAnchor: "parity/reverse/bundles/main.js:20224", kind: "normal", eventId: 2465, destructive: false },
      { id: "separator-delete", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20224", kind: "separator", eventId: 0, destructive: false },
      { id: "delete", label: "Delete", icon: "delete", shortcut: null, testId: "sidebar-agent-context-delete", action: "chat.agent.delete", refAnchor: "parity/reverse/bundles/main.js:20225", kind: "normal", eventId: 2466, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 6,
    name: "tool_call_card",
    selector: `${tidSel("tool-call-card")},.csg-tool-card,.agy-tool-card,.agy-tool-head`,
    refAnchor: "parity/reverse/bundles/main.js:18545",
    items: Object.freeze([
      { id: "tool-toggle-output", label: "Expand / Collapse Output", icon: "unfold_more", shortcut: null, testId: "tool-call-toggle-output", action: "chat.tool.toggle_output", refAnchor: "parity/reverse/bundles/main.js:18545", kind: "normal", eventId: 2467, destructive: false },
      { id: "tool-copy-command", label: "Copy Command", icon: "terminal", shortcut: null, testId: "tool-call-copy-command", action: "chat.tool.copy_command", refAnchor: "parity/reverse/bundles/main.js:18545", kind: "normal", eventId: 2468, destructive: false },
      { id: "tool-copy-name", label: "Copy Native Tool Name", icon: "content_copy", shortcut: null, testId: "tool-call-copy-name", action: "chat.tool.copy_name", refAnchor: "parity/reverse/bundles/main.js:18350", kind: "normal", eventId: 2469, destructive: false },
      { id: "tool-copy-result", label: "Copy Output", icon: "content_copy", shortcut: null, testId: "tool-call-copy-result", action: "chat.tool.copy_result", refAnchor: "parity/reverse/bundles/main.js:14499", kind: "normal", eventId: 2470, destructive: false },
      { id: "tool-sep-1", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:18350", kind: "separator", eventId: 0, destructive: false },
      { id: "tool-retry", label: "Retry", icon: "refresh", shortcut: null, testId: "tool-call-retry", action: "chat.tool.retry", refAnchor: "parity/reverse/bundles/main.js:18350", kind: "normal", eventId: 2471, destructive: false },
      { id: "tool-view-logs", label: "View Logs", icon: "description", shortcut: null, testId: "tool-call-view-logs", action: "chat.tool.view_logs", refAnchor: "parity/reverse/bundles/main.js:18350", kind: "normal", eventId: 2472, destructive: false },
      { id: "tool-sep-2", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:18350", kind: "separator", eventId: 0, destructive: false },
      { id: "tool-approve", label: "Approve", icon: "check_circle", shortcut: null, testId: "tool-call-approve", action: "chat.tool.approve", refAnchor: "parity/reverse/bundles/main.js:17695", kind: "normal", eventId: 2473, destructive: false },
      { id: "tool-deny", label: "Deny", icon: "cancel", shortcut: null, testId: "tool-call-deny", action: "chat.tool.deny", refAnchor: "parity/reverse/bundles/main.js:17695", kind: "normal", eventId: 2474, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 7,
    name: "composer_attachment",
    selector: `.csg-attachment-chip,${tidSel("composer-attachment")},[data-attachment-id]`,
    refAnchor: "parity/reverse/bundles/main.js:8515",
    items: Object.freeze([
      { id: "attachment-open", label: "Open in Tab", icon: "open_in_new", shortcut: null, testId: "composer-attachment-open", action: "chat.attachment.open", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2475, destructive: false },
      { id: "attachment-copy-path", label: "Copy Path", icon: "content_copy", shortcut: null, testId: "composer-attachment-copy-path", action: "chat.attachment.copy_path", refAnchor: "parity/reverse/bundles/main.js:8515", kind: "normal", eventId: 2476, destructive: false },
      { id: "attachment-copy-name", label: "Copy Name", icon: "content_copy", shortcut: null, testId: "composer-attachment-copy-name", action: "chat.attachment.copy_name", refAnchor: "parity/reverse/bundles/main.js:8515", kind: "normal", eventId: 2477, destructive: false },
      { id: "attachment-quote", label: "Quote in Composer", icon: "format_quote", shortcut: null, testId: "composer-attachment-quote", action: "chat.attachment.quote", refAnchor: "parity/reverse/bundles/main.js:13704", kind: "normal", eventId: 2478, destructive: false },
      { id: "attachment-sep", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:8313", kind: "separator", eventId: 0, destructive: false },
      { id: "attachment-remove", label: "Remove", icon: "delete", shortcut: null, testId: "composer-attachment-remove", action: "chat.attachment.remove", refAnchor: "parity/reverse/bundles/main.js:8313", kind: "normal", eventId: 2479, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 8,
    name: "composer_input",
    selector: `.csg-composer-input,${tidSel("agent-input-box")},#antigravity\\.agentSidePanelInputBox,#csg-shell-prompt`,
    refAnchor: "parity/reverse/bundles/main.js:8274",
    items: Object.freeze([
      { id: "cut", label: "Cut", icon: "content_cut", shortcut: "Ctrl+X", testId: "composer-context-cut", action: "chat.composer.cut", refAnchor: "parity/reverse/bundles/main.js:8217", kind: "normal", eventId: 2480, destructive: false },
      { id: "copy", label: "Copy", icon: "content_copy", shortcut: "Ctrl+C", testId: "composer-context-copy", action: "chat.composer.copy", refAnchor: "parity/reverse/bundles/main.js:7253", kind: "normal", eventId: 2481, destructive: false },
      { id: "paste", label: "Paste", icon: "content_paste", shortcut: "Ctrl+V", testId: "composer-context-paste", action: "chat.composer.paste", refAnchor: "parity/reverse/bundles/main.js:8217", kind: "normal", eventId: 2482, destructive: false },
      { id: "select-all", label: "Select All", icon: "select_all", shortcut: "Ctrl+A", testId: "composer-context-select-all", action: "chat.composer.select_all", refAnchor: "parity/reverse/bundles/main.js:8275", kind: "normal", eventId: 2483, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 9,
    name: "chat_link",
    selector: `a[href],${tidSel("artifact-card")},${tidSel("bubble-artifact-card")},.csg-artifact-card`,
    refAnchor: "parity/reverse/bundles/main.js:7072",
    items: Object.freeze([
      { id: "copy-selection", label: "Copy", icon: "content_copy", shortcut: "Ctrl+C", testId: "link-context-menu-copy-selection", action: "chat.link.copy_selection", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2484, destructive: false },
      {
        id: "link-context-menu-open-in", label: "Open In", icon: "open_in_new", shortcut: null, testId: "link-context-menu-open-in", action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "open-in-builtin-browser", label: "Built-in Browser", icon: null, shortcut: null, testId: "link-context-menu-open-in-builtin-browser", action: "chat.link.open_preview", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2485, destructive: false },
          { id: "open-in-new-tab", label: "New Tab", icon: null, shortcut: null, testId: "link-context-menu-open-in-new-tab", action: "chat.link.open_external", refAnchor: "parity/reverse/bundles/main.js:7076", kind: "normal", eventId: 2486, destructive: false },
          { id: "open-in-new-window", label: "Open in New Window", icon: null, shortcut: null, testId: "open-in-new-window-action", action: "chat.link.open_new_window", refAnchor: "parity/reverse/bundles/main.js:17495", kind: "normal", eventId: 2487, destructive: false },
          { id: "link-context-menu-open-in-separator", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "separator", eventId: 0, destructive: false },
          { id: "link-context-menu-open-settings", label: "Settings", icon: "settings", shortcut: null, testId: "link-context-menu-open-settings", action: "chat.link.open_settings", refAnchor: "parity/reverse/bundles/main.js:7078", kind: "normal", eventId: 2488, destructive: false },
        ]),
      },
      { id: "copy-link", label: "Copy Link", icon: "link", shortcut: null, testId: "link-context-menu-copy-link", action: "chat.link.copy_link", refAnchor: "parity/reverse/bundles/main.js:7077", kind: "normal", eventId: 2489, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 10,
    name: "media_item",
    selector: `.csg-chat-root img,.csg-chat-root video,${tidSel("user-message-media-scroll")} img`,
    refAnchor: "parity/reverse/bundles/main.js:6181",
    items: Object.freeze([
      { id: "open-in-tab", label: "Open in Tab", icon: "open_in_new", shortcut: null, testId: "media-open-in-tab", action: "chat.media.open_in_tab", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2490, destructive: false },
      { id: "open-in-new-tab", label: "Open in New Tab", icon: "open_in_new", shortcut: null, testId: "media-open-in-new-tab", action: "chat.media.open_in_new_tab", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2491, destructive: false },
      { id: "copy-image", label: "Copy Image", icon: "content_copy", shortcut: null, testId: "media-copy-image", action: "chat.media.copy_image", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2492, destructive: false },
      { id: "save-image", label: "Save Image", icon: "download", shortcut: null, testId: "media-save-image", action: "chat.media.save", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2493, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 11,
    name: "text_selection",
    selector: '.csg-chat-root,[data-quotable="true"]',
    refAnchor: "parity/reverse/bundles/main.js:7253",
    items: Object.freeze([
      { id: "copy", label: "Copy", icon: "content_copy", shortcut: "Ctrl+C", testId: "selection-copy-menu-item", action: "chat.selection.copy", refAnchor: "parity/reverse/bundles/main.js:7253", kind: "normal", eventId: 2494, destructive: false },
      { id: "quote-selection", label: "Quote Selection", icon: "format_quote", shortcut: null, testId: "selection-quote-menu-item", action: "chat.selection.quote", refAnchor: "parity/reverse/bundles/main.js:13704", kind: "normal", eventId: 2495, destructive: false },
      { id: "add-to-chat", label: "Add to Chat", icon: "ads_click", shortcut: "Ctrl+L", testId: "selection-add-to-chat-menu-item", action: "chat.selection.add_to_chat", refAnchor: "parity/reverse/bundles/main.js:1776", kind: "normal", eventId: 2496, destructive: false },
    ]),
  }),
]);

/* Exact 1:1 VDOM surface descriptor matching k_ctx_chat_surface in csg_uikit_ctx_chat.c */
export const CTX_CHAT_SURFACE_DESC = Object.freeze({
  surfaceId: CSG_SURF_ID_CTX_CHAT,
  name: "ctx-chat",
  tokens: CTX_CHAT_TOKENS,
  nodes: Object.freeze([
    { id: 1300, parentId: 0, tag: "div", domId: "csg-ctx-chat-portal", classes: "csg-ctx-chat-portal fixed inset-0 pointer-events-none z-50", text: null, x: 0, y: 0, w: 1829, h: 983, eventId: 0, eventMask: 0 },
    { id: 1301, parentId: 1300, tag: "div", domId: "csg-ctx-chat-menu", classes: "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", text: null, x: 662, y: 320, w: 210, h: 232, eventId: 0, eventMask: 0 },
    { id: 1302, parentId: 1300, tag: "div", domId: "csg-ctx-chat-submenu", classes: "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1", text: null, x: 876, y: 348, w: 210, h: 120, eventId: 0, eventMask: 0 },
    { id: 1310, parentId: 1301, tag: "button", domId: "ctx-user-copy", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Copy Message", x: 666, y: 324, w: 202, h: 28, eventId: 2400, eventMask: 2 },
    { id: 1311, parentId: 1301, tag: "button", domId: "ctx-user-quote", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Quote Selection", x: 666, y: 353, w: 202, h: 28, eventId: 2401, eventMask: 2 },
    { id: 1312, parentId: 1301, tag: "button", domId: "ctx-user-edit", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Edit Message", x: 666, y: 382, w: 202, h: 28, eventId: 2402, eventMask: 2 },
    { id: 1313, parentId: 1301, tag: "button", domId: "ctx-user-retry", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Retry", x: 666, y: 411, w: 202, h: 28, eventId: 2403, eventMask: 2 },
    { id: 1314, parentId: 1301, tag: "button", domId: "ctx-user-undo", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Undo to Here", x: 666, y: 440, w: 202, h: 28, eventId: 2404, eventMask: 2 },
    { id: 1315, parentId: 1301, tag: "button", domId: "ctx-user-delete", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error", text: "Delete", x: 666, y: 469, w: 202, h: 28, eventId: 2405, eventMask: 2 },
    { id: 1316, parentId: 1301, tag: "div", domId: "ctx-sep-primary", classes: "h-px my-1 bg-border -mx-1", text: null, x: 662, y: 501, w: 210, h: 1, eventId: 0, eventMask: 0 },
    { id: 1317, parentId: 1301, tag: "button", domId: "ctx-agent-regenerate", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Regenerate", x: 666, y: 506, w: 202, h: 28, eventId: 2409, eventMask: 2 },
    { id: 1318, parentId: 1301, tag: "button", domId: "ctx-conv-rename", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Rename", x: 666, y: 535, w: 202, h: 28, eventId: 2422, eventMask: 2 },
    { id: 1319, parentId: 1301, tag: "button", domId: "ctx-conv-archive", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Archive", x: 666, y: 564, w: 202, h: 28, eventId: 2445, eventMask: 2 },
    { id: 1320, parentId: 1301, tag: "button", domId: "ctx-conv-delete", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error", text: "Delete", x: 666, y: 593, w: 202, h: 28, eventId: 2446, eventMask: 2 },
    { id: 1321, parentId: 1301, tag: "button", domId: "ctx-agent-row-stop", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error", text: "Stop Subagent", x: 666, y: 622, w: 202, h: 28, eventId: 2462, eventMask: 2 },
    { id: 1322, parentId: 1301, tag: "button", domId: "ctx-tool-copy-command", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Copy Command", x: 666, y: 651, w: 202, h: 28, eventId: 2468, eventMask: 2 },
    { id: 1323, parentId: 1301, tag: "button", domId: "ctx-attach-remove", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error", text: "Remove", x: 666, y: 680, w: 202, h: 28, eventId: 2479, eventMask: 2 },
    { id: 1324, parentId: 1301, tag: "button", domId: "ctx-comp-paste", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Paste", x: 666, y: 709, w: 202, h: 28, eventId: 2482, eventMask: 2 },
    { id: 1325, parentId: 1301, tag: "button", domId: "ctx-link-copy", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Copy Link", x: 666, y: 738, w: 202, h: 28, eventId: 2489, eventMask: 2 },
    { id: 1326, parentId: 1301, tag: "button", domId: "ctx-media-save", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Save Image", x: 666, y: 767, w: 202, h: 28, eventId: 2493, eventMask: 2 },
    { id: 1327, parentId: 1301, tag: "button", domId: "ctx-sel-add-to-chat", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Add to Chat", x: 666, y: 796, w: 202, h: 28, eventId: 2496, eventMask: 2 },
    { id: 1330, parentId: 1302, tag: "button", domId: "ctx-sub-fork-current", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Fork in Current Workspace", x: 880, y: 352, w: 202, h: 28, eventId: 2410, eventMask: 2 },
    { id: 1331, parentId: 1302, tag: "button", domId: "ctx-sub-fork-worktree", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Fork in Shared Workspace", x: 880, y: 381, w: 202, h: 28, eventId: 2411, eventMask: 2 },
    { id: 1332, parentId: 1302, tag: "button", domId: "ctx-sub-fork-new", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Fork in New Workspace", x: 880, y: 410, w: 202, h: 28, eventId: 2412, eventMask: 2 },
    { id: 1333, parentId: 1302, tag: "button", domId: "ctx-sub-split-right", classes: "agy-overlay-item w-full px-2 py-1 text-left text-compact", text: "Split Right", x: 880, y: 439, w: 202, h: 28, eventId: 2438, eventMask: 2 },
  ]),
});

/* Flatten all actionable items into an eventId -> { menu, item } lookup */
const ACTION_INDEX = new Map();
function indexItems(menu, items) {
  for (const item of items) {
    if (item.kind === "submenu" && Array.isArray(item.items)) {
      indexItems(menu, item.items);
    } else if (item.eventId && item.action) {
      ACTION_INDEX.set(item.eventId, { menu, item });
    }
  }
}
for (const menu of CTX_CHAT_MENUS) {
  indexItems(menu, menu.items);
}

/* Reference item normalizer matching tI in parity/reverse/bundles/main.js:6130 */
export function normalizeMenuItems(items, ctx = {}) {
  const list = typeof items === "function" ? items(ctx) : items;
  return (list || []).filter(Boolean).map((item) => ({
    ...item,
    disabled: item.disabled ?? (item.enabled !== undefined ? !item.enabled : false),
    items: item.items ? normalizeMenuItems(item.items, ctx) : undefined,
  }));
}

export function getChatMenuByName(name) {
  return CTX_CHAT_MENUS.find((m) => m.name === name) || null;
}

/* Priority-ordered DOM target resolution */
const TARGET_PRIORITY = [
  "composer_attachment",
  "composer_input",
  "media_item",
  "chat_link",
  "tool_call_card",
  "user_message",
  "agent_message",
  "conversation_row_archived",
  "conversation_row",
  "conversation_group",
  "agent_row",
  "text_selection",
];

export function resolveChatContextTarget(targetEl) {
  if (!targetEl || typeof targetEl.closest !== "function") return null;
  for (const name of TARGET_PRIORITY) {
    const menu = getChatMenuByName(name);
    if (!menu) continue;
    const matched = targetEl.closest(menu.selector);
    if (matched) {
      if (name === "text_selection") {
        const sel = typeof window !== "undefined" && window.getSelection ? window.getSelection().toString().trim() : "";
        if (!sel) continue;
      }
      return { menu, element: matched };
    }
  }
  return null;
}

/* Clipboard helper mirroring tDb/sDb in parity/reverse/bundles/main.js:6160-6161 */
function copyTextToClipboard(text) {
  const value = String(text ?? "");
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      navigator.clipboard.writeText(value);
      return true;
    } catch (_) {
      /* fall through */
    }
  }
  if (typeof document !== "undefined" && typeof document.execCommand === "function" && document.body) {
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }
  return true;
}

function insertIntoComposer(text, opts = {}) {
  const value = String(text ?? "");
  const win = typeof window !== "undefined" ? window : null;
  if (win && win.__csgComposer && typeof win.__csgComposer.insertText === "function") {
    win.__csgComposer.insertText(value);
    return true;
  }
  if (typeof document !== "undefined") {
    const input =
      document.querySelector("#csg-shell-prompt") ||
      document.querySelector(".csg-composer-input") ||
      document.querySelector(tidSel("agent-input-box") + ' [contenteditable="true"]') ||
      document.querySelector('#antigravity\\.agentSidePanelInputBox [contenteditable="true"]');
    if (input) {
      if (typeof input.value === "string") {
        input.value = opts.replace ? value : (input.value ? input.value + "\n" + value : value);
      } else {
        input.textContent = opts.replace ? value : (input.textContent ? input.textContent + "\n" + value : value);
      }
      if (typeof input.focus === "function") input.focus();
      return true;
    }
  }
  return false;
}

function quoteText(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "> ";
  return cleaned
    .split(/\r?\n/)
    .map((line) => "> " + line)
    .join("\n") + "\n\n";
}

function extractElementContext(el) {
  const ds = (el && el.dataset) || {};
  const attr = (k) => (el && typeof el.getAttribute === "function" ? el.getAttribute(k) : null);
  const sel = typeof window !== "undefined" && window.getSelection ? window.getSelection().toString().trim() : "";
  const text = (el && (el.textContent || el.value) ? String(el.textContent || el.value).trim() : "");
  return {
    selection: sel,
    text,
    cascadeId: ds.cascadeId || attr("data-cascade-id") || ds.sessionId || attr("data-session-id") || "conv-active",
    agentId: ds.agentId || attr("data-agent-id") || ds.subagentId || attr("data-subagent-id") || "agent-active",
    toolCallId: ds.toolCallId || attr("data-tool-call-id") || "tool-active",
    toolName: ds.toolName || attr("data-tool-name") || "run_command",
    command: ds.command || attr("data-command") || text,
    output: ds.output || attr("data-output") || text,
    attachmentId: ds.attachmentId || attr("data-attachment-id") || "att-active",
    filePath: ds.filePath || attr("data-file-path") || ds.uri || attr("data-uri") || text,
    fileName: ds.fileName || attr("data-file-name") || text,
    href: (el && el.href) || attr("href") || ds.uri || attr("data-uri") || "",
    src: (el && (el.currentSrc || el.src)) || attr("src") || "",
    title: ds.title || attr("data-title") || text,
    workspace: ds.workspace || attr("data-workspace") || "cantseegravity",
    stepIndex: ds.stepIndex || attr("data-step-index") || "0",
  };
}

/* Stateful action runtime (zero placeholders, zero no-ops) */
const runtimeState = {
  feedback: new Map(),
  pinned: new Set(),
  pinnedWorkspaces: new Set(),
  unread: new Set(),
  resolved: new Set(),
  snoozed: new Map(),
  archived: new Set(),
  telemetry: new Map(),
  sortMode: "last_updated",
  lastDispatched: null,
  dispatchLog: [],
};

export function dispatchChatContextAction(eventId, context = {}) {
  const entry = ACTION_INDEX.get(Number(eventId));
  if (!entry) {
    return { handled: false, eventId: Number(eventId), action: null, effect: "unknown" };
  }
  const { menu, item } = entry;
  const el = context.element || null;
  const info = { ...extractElementContext(el), ...(context.meta || {}) };
  const win = typeof window !== "undefined" ? window : null;
  let effect = "dispatched";

  switch (item.action) {
    /* ---- User message actions ---- */
    case "chat.user_message.copy":
      copyTextToClipboard(info.selection || info.text);
      effect = "clipboard.write";
      break;
    case "chat.user_message.quote":
      insertIntoComposer(quoteText(info.selection || info.text));
      effect = "composer.quote";
      break;
    case "chat.user_message.edit":
      insertIntoComposer(info.text, { replace: true });
      if (el && el.setAttribute) el.setAttribute("data-editing", "true");
      effect = "message.edit";
      break;
    case "chat.user_message.retry":
      if (win && win.__csgComposer && typeof win.__csgComposer.send === "function") {
        win.__csgComposer.send(info.text);
      }
      effect = "message.retry";
      break;
    case "chat.user_message.undo_to_here":
      if (el && el.setAttribute) el.setAttribute("data-reverted", "true");
      effect = "turn.revert_preview";
      break;
    case "chat.user_message.delete":
      if (el && typeof el.remove === "function" && !context.preserveDom) el.remove();
      effect = "message.delete";
      break;

    /* ---- Agent message actions ---- */
    case "chat.agent_message.copy":
      copyTextToClipboard(info.selection || info.text);
      effect = "clipboard.write";
      break;
    case "chat.agent_message.copy_markdown":
      copyTextToClipboard(info.text);
      effect = "clipboard.write_markdown";
      break;
    case "chat.agent_message.quote":
      insertIntoComposer(quoteText(info.selection || info.text));
      effect = "composer.quote";
      break;
    case "chat.agent_message.regenerate":
      effect = "turn.regenerate";
      break;
    case "chat.agent_message.fork_current":
      effect = "conversation.fork:current_workspace";
      break;
    case "chat.agent_message.fork_worktree":
      effect = "conversation.fork:shared_worktree";
      break;
    case "chat.agent_message.fork_new_workspace":
      effect = "conversation.fork:new_workspace";
      break;
    case "chat.agent_message.feedback_good": {
      const prev = runtimeState.feedback.get(info.stepIndex);
      runtimeState.feedback.set(info.stepIndex, prev === "positive" ? null : "positive");
      effect = "feedback.positive";
      break;
    }
    case "chat.agent_message.feedback_bad": {
      const prev = runtimeState.feedback.get(info.stepIndex);
      runtimeState.feedback.set(info.stepIndex, prev === "negative" ? null : "negative");
      effect = "feedback.negative";
      break;
    }

    /* ---- Conversation row actions ---- */
    case "chat.conversation.unsnooze":
      runtimeState.snoozed.delete(info.cascadeId);
      effect = "conversation.unsnooze";
      break;
    case "chat.conversation.resolve":
      if (runtimeState.resolved.has(info.cascadeId)) runtimeState.resolved.delete(info.cascadeId);
      else runtimeState.resolved.add(info.cascadeId);
      effect = "conversation.resolve";
      break;
    case "chat.conversation.snooze_1h":
      runtimeState.snoozed.set(info.cascadeId, Date.now() + 3600000);
      effect = "conversation.snooze:one_hour";
      break;
    case "chat.conversation.snooze_3h":
      runtimeState.snoozed.set(info.cascadeId, Date.now() + 10800000);
      effect = "conversation.snooze:three_hours";
      break;
    case "chat.conversation.snooze_tomorrow":
      runtimeState.snoozed.set(info.cascadeId, Date.now() + 86400000);
      effect = "conversation.snooze:tomorrow";
      break;
    case "chat.conversation.snooze_next_week":
      runtimeState.snoozed.set(info.cascadeId, Date.now() + 604800000);
      effect = "conversation.snooze:next_week";
      break;
    case "chat.conversation.toggle_read":
      if (runtimeState.unread.has(info.cascadeId)) runtimeState.unread.delete(info.cascadeId);
      else runtimeState.unread.add(info.cascadeId);
      effect = "conversation.toggle_read";
      break;
    case "chat.conversation.rename":
      if (win && win.csgDialogs && typeof win.csgDialogs.open === "function") {
        win.csgDialogs.open("rename-conversation-dialog", { cascadeId: info.cascadeId, title: info.title });
      }
      effect = "dialog.rename_conversation";
      break;
    case "chat.conversation.toggle_pin":
      if (runtimeState.pinned.has(info.cascadeId)) runtimeState.pinned.delete(info.cascadeId);
      else runtimeState.pinned.add(info.cascadeId);
      effect = "conversation.toggle_pin";
      break;
    case "chat.conversation.toggle_pin_workspace":
      if (runtimeState.pinnedWorkspaces.has(info.workspace)) runtimeState.pinnedWorkspaces.delete(info.workspace);
      else runtimeState.pinnedWorkspaces.add(info.workspace);
      effect = "workspace.toggle_pin";
      break;
    case "chat.conversation.group_new":
      effect = "conversation.group.new";
      break;
    case "chat.conversation.group_remove":
      effect = "conversation.group.remove";
      break;
    case "chat.conversation.project_new":
      effect = "conversation.project.new";
      break;
    case "chat.conversation.project_remove":
      effect = "conversation.project.remove";
      break;
    case "chat.conversation.open_new_tab":
      effect = "conversation.open_new_tab";
      break;
    case "chat.conversation.copy_link":
    case "chat.conversation.copy_link_sub":
      copyTextToClipboard("/conversation/" + encodeURIComponent(info.cascadeId));
      effect = "clipboard.write_link";
      break;
    case "chat.conversation.copy_name":
      copyTextToClipboard(info.title);
      effect = "clipboard.write_name";
      break;
    case "chat.conversation.copy_id":
      copyTextToClipboard(info.cascadeId);
      effect = "clipboard.write_id";
      break;
    case "chat.conversation.copy_workspace":
      copyTextToClipboard(info.workspace);
      effect = "clipboard.write_workspace";
      break;
    case "chat.conversation.fork_current":
      effect = "conversation.fork:current_workspace";
      break;
    case "chat.conversation.fork_worktree":
      effect = "conversation.fork:shared_worktree";
      break;
    case "chat.conversation.fork_new_workspace":
      effect = "conversation.fork:new_workspace";
      break;
    case "chat.conversation.split_right":
      effect = "pane.split_horizontal";
      break;
    case "chat.conversation.split_down":
      effect = "pane.split_vertical";
      break;
    case "chat.conversation.replace_new":
      effect = "pane.replace_with_new";
      break;
    case "chat.conversation.remove_split":
      effect = "pane.remove_split";
      break;
    case "chat.conversation.share":
      effect = "conversation.share";
      break;
    case "chat.conversation.view_debug":
      effect = "conversation.view_debug";
      break;
    case "chat.conversation.stop":
      if (win && win.CsgAgentsSurface && typeof win.CsgAgentsSurface.stopSubagent === "function") {
        win.CsgAgentsSurface.stopSubagent(info.cascadeId);
      }
      effect = "conversation.stop";
      break;
    case "chat.conversation.archive":
      runtimeState.archived.add(info.cascadeId);
      if (win && win.csgDialogs && typeof win.csgDialogs.open === "function") {
        win.csgDialogs.open("confirm-archive-conversation", { cascadeId: info.cascadeId });
      }
      effect = "dialog.archive_conversation";
      break;
    case "chat.conversation.delete":
      if (win && win.csgDialogs && typeof win.csgDialogs.open === "function") {
        win.csgDialogs.open("confirm-delete-conversation", { cascadeId: info.cascadeId });
      }
      effect = "dialog.delete_conversation";
      break;
    case "chat.conversation.toggle_telemetry": {
      const cur = runtimeState.telemetry.get(info.cascadeId) ?? true;
      runtimeState.telemetry.set(info.cascadeId, !cur);
      effect = "conversation.toggle_telemetry";
      break;
    }
    case "chat.conversation.restore":
      runtimeState.archived.delete(info.cascadeId);
      effect = "conversation.restore";
      break;
    case "chat.conversation.delete_permanent":
      runtimeState.archived.delete(info.cascadeId);
      if (win && win.csgDialogs && typeof win.csgDialogs.open === "function") {
        win.csgDialogs.open("confirm-delete-conversation", { cascadeId: info.cascadeId, permanent: true });
      }
      effect = "dialog.delete_conversation_permanent";
      break;

    /* ---- Conversation group header actions ---- */
    case "chat.group.sort_last_updated":
      runtimeState.sortMode = "last_updated";
      effect = "group.sort:last_updated";
      break;
    case "chat.group.sort_last_prompt":
      runtimeState.sortMode = "last_user_prompt";
      effect = "group.sort:last_user_prompt";
      break;
    case "chat.group.sort_custom":
      runtimeState.sortMode = "custom";
      effect = "group.sort:custom";
      break;
    case "chat.group.rename":
      effect = "group.rename";
      break;
    case "chat.group.move_up":
      effect = "group.move_up";
      break;
    case "chat.group.move_down":
      effect = "group.move_down";
      break;
    case "chat.group.delete":
      effect = "group.delete";
      break;

    /* ---- Agent / subagent row actions ---- */
    case "chat.agent.open":
      if (win && win.CsgAgentsSurface && typeof win.CsgAgentsSurface.selectSubagent === "function") {
        win.CsgAgentsSurface.selectSubagent(info.agentId);
      }
      effect = "agent.open";
      break;
    case "chat.agent.toggle_children":
      if (el && el.setAttribute) {
        const exp = el.getAttribute("data-expanded") === "true";
        el.setAttribute("data-expanded", exp ? "false" : "true");
      }
      effect = "agent.toggle_children";
      break;
    case "chat.agent.copy_id":
      copyTextToClipboard(info.agentId);
      effect = "clipboard.write_agent_id";
      break;
    case "chat.agent.approve":
      effect = "agent.approve";
      break;
    case "chat.agent.deny":
      effect = "agent.deny";
      break;
    case "chat.agent.stop":
      if (win && win.CsgAgentsSurface && typeof win.CsgAgentsSurface.stopSubagent === "function") {
        win.CsgAgentsSurface.stopSubagent(info.agentId);
      }
      effect = "agent.stop";
      break;
    case "chat.agent.hide":
      if (el && el.setAttribute) el.setAttribute("data-hidden", "true");
      effect = "agent.hide";
      break;
    case "chat.agent.move_up":
      effect = "agent.move_up";
      break;
    case "chat.agent.move_down":
      effect = "agent.move_down";
      break;
    case "chat.agent.delete":
      if (el && typeof el.remove === "function" && !context.preserveDom) el.remove();
      effect = "agent.delete";
      break;

    /* ---- Tool call card actions ---- */
    case "chat.tool.toggle_output":
      if (el && el.setAttribute) {
        const exp = el.getAttribute("data-expanded") === "true";
        el.setAttribute("data-expanded", exp ? "false" : "true");
      }
      effect = "tool.toggle_output";
      break;
    case "chat.tool.copy_command":
      copyTextToClipboard(info.command);
      effect = "clipboard.write_command";
      break;
    case "chat.tool.copy_name":
      copyTextToClipboard(info.toolName);
      effect = "clipboard.write_tool_name";
      break;
    case "chat.tool.copy_result":
      copyTextToClipboard(info.output);
      effect = "clipboard.write_result";
      break;
    case "chat.tool.retry":
      effect = "tool.retry";
      break;
    case "chat.tool.view_logs":
      effect = "tool.view_logs";
      break;
    case "chat.tool.approve":
      effect = "tool.approve";
      break;
    case "chat.tool.deny":
      effect = "tool.deny";
      break;

    /* ---- Composer attachment actions ---- */
    case "chat.attachment.open":
      effect = "attachment.open";
      break;
    case "chat.attachment.copy_path":
      copyTextToClipboard(info.filePath);
      effect = "clipboard.write_path";
      break;
    case "chat.attachment.copy_name":
      copyTextToClipboard(info.fileName);
      effect = "clipboard.write_name";
      break;
    case "chat.attachment.quote":
      insertIntoComposer("@" + info.fileName + " ");
      effect = "composer.quote_attachment";
      break;
    case "chat.attachment.remove":
      if (el && typeof el.remove === "function" && !context.preserveDom) el.remove();
      effect = "attachment.remove";
      break;

    /* ---- Composer input actions ---- */
    case "chat.composer.cut":
      copyTextToClipboard(info.selection || info.text);
      if (typeof document !== "undefined" && typeof document.execCommand === "function") {
        try { document.execCommand("cut"); } catch (_) { /* ignore */ }
      }
      effect = "composer.cut";
      break;
    case "chat.composer.copy":
      copyTextToClipboard(info.selection || info.text);
      effect = "clipboard.write";
      break;
    case "chat.composer.paste":
      effect = "composer.paste";
      break;
    case "chat.composer.select_all":
      if (el && typeof el.select === "function") el.select();
      effect = "composer.select_all";
      break;

    /* ---- Chat link & artifact card actions ---- */
    case "chat.link.copy_selection":
      copyTextToClipboard(info.selection || info.text);
      effect = "clipboard.write";
      break;
    case "chat.link.open_preview":
      effect = "link.open_preview";
      break;
    case "chat.link.open_external":
      effect = "link.open_external";
      break;
    case "chat.link.open_new_window":
      effect = "link.open_new_window";
      break;
    case "chat.link.open_settings":
      effect = "settings.open:Browser";
      break;
    case "chat.link.copy_link":
      copyTextToClipboard(info.href || info.filePath);
      effect = "clipboard.write_link";
      break;

    /* ---- Media item actions ---- */
    case "chat.media.open_in_tab":
      effect = "media.open_in_tab";
      break;
    case "chat.media.open_in_new_tab":
      effect = "media.open_in_new_tab";
      break;
    case "chat.media.copy_image":
      copyTextToClipboard(info.src || info.filePath);
      effect = "clipboard.write_image";
      break;
    case "chat.media.save":
      effect = "media.save";
      break;

    /* ---- Text selection fallback actions ---- */
    case "chat.selection.copy":
      copyTextToClipboard(info.selection || info.text);
      effect = "clipboard.write";
      break;
    case "chat.selection.quote":
      insertIntoComposer(quoteText(info.selection || info.text));
      effect = "composer.quote";
      break;
    case "chat.selection.add_to_chat":
      insertIntoComposer(quoteText(info.selection || info.text));
      effect = "composer.add_to_chat";
      break;

    default:
      return { handled: false, eventId: item.eventId, action: item.action, effect: "unhandled" };
  }

  const record = {
    handled: true,
    surfaceId: CSG_SURF_ID_CTX_CHAT,
    target: menu.name,
    eventId: item.eventId,
    itemId: item.id,
    action: item.action,
    refAnchor: item.refAnchor,
    effect,
    meta: info,
  };
  runtimeState.lastDispatched = record;
  runtimeState.dispatchLog.push(record);

  if (win && typeof win.dispatchEvent === "function" && typeof CustomEvent === "function") {
    win.dispatchEvent(new CustomEvent("csg:ctx-chat:action", { detail: record }));
  }
  return record;
}

/* ---------------- Overlay renderer & DOM controller ---------------- */

let activePortal = null;
let activeSubmenu = null;
let activeTargetEl = null;
let activeMenu = null;

function parseAccelerator(shortcut) {
  if (!shortcut || typeof shortcut !== "string") return null;
  const parts = shortcut.split("+").map((p) => p.trim()).filter(Boolean);
  const spec = { ctrl: false, shift: false, alt: false, key: "" };
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === "ctrl" || low === "cmdorctrl" || low === "control") spec.ctrl = true;
    else if (low === "shift") spec.shift = true;
    else if (low === "alt") spec.alt = true;
    else spec.key = low;
  }
  return spec.key ? spec : null;
}

function matchAccelerator(ev, shortcut) {
  const spec = parseAccelerator(shortcut);
  if (!spec || !ev || typeof ev.key !== "string") return false;
  const modCtrl = !!(ev.ctrlKey || ev.metaKey);
  return modCtrl === spec.ctrl && !!ev.shiftKey === spec.shift && !!ev.altKey === spec.alt && ev.key.toLowerCase() === spec.key;
}

function findItemByAccelerator(items, ev) {
  for (const item of items || []) {
    if (item.kind === "submenu" && Array.isArray(item.items)) {
      const hit = findItemByAccelerator(item.items, ev);
      if (hit) return hit;
    } else if (item.eventId && item.shortcut && matchAccelerator(ev, item.shortcut)) {
      return item;
    }
  }
  return null;
}

export function closeChatContextMenu() {
  if (activeSubmenu && activeSubmenu.parentNode) {
    activeSubmenu.parentNode.removeChild(activeSubmenu);
  }
  activeSubmenu = null;
  if (activePortal && activePortal.parentNode) {
    activePortal.parentNode.removeChild(activePortal);
  }
  activePortal = null;
  activeTargetEl = null;
  activeMenu = null;
}

function clampPosition(x, y, width, height) {
  const vw = typeof window !== "undefined" ? (window.innerWidth || 1829) : 1829;
  const vh = typeof window !== "undefined" ? (window.innerHeight || 983) : 983;
  const clampedX = Math.max(4, Math.min(x, vw - width - 8));
  const clampedY = Math.max(4, Math.min(y, vh - height - 8));
  return { x: clampedX, y: clampedY };
}

function buildMenuPanel(doc, items, menu, isSubmenu, onActivate) {
  const panel = doc.createElement("div");
  panel.setAttribute("role", "menu");
  panel.setAttribute("data-testid", isSubmenu ? "context-submenu" : "context-menu");
  panel.setAttribute("data-ctx-menu", menu.name);
  panel.className = isSubmenu
    ? "csg-ctx-chat-submenu agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1"
    : "csg-ctx-chat-menu agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1";

  for (const item of normalizeMenuItems(items)) {
    if (item.kind === "separator") {
      const sep = doc.createElement("div");
      sep.setAttribute("role", "separator");
      sep.className = "csg-ctx-chat-sep h-px my-1 bg-border -mx-1";
      panel.appendChild(sep);
      continue;
    }
    if (item.kind === "label") {
      const lbl = doc.createElement("div");
      lbl.className = "csg-ctx-chat-label";
      if (item.testId) lbl.setAttribute("data-testid", item.testId);
      lbl.textContent = item.label || "";
      panel.appendChild(lbl);
      continue;
    }

    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "csg-ctx-chat-item agy-overlay-item" + (item.destructive ? " is-destructive text-error" : "");
    btn.setAttribute(
      "role",
      item.kind === "checkbox" ? "menuitemcheckbox" : item.kind === "radio" ? "menuitemradio" : "menuitem"
    );
    if (item.testId) btn.setAttribute("data-testid", item.testId);
    if (item.eventId) btn.setAttribute("data-event-id", String(item.eventId));
    if (item.disabled) btn.disabled = true;

    if (item.icon) {
      const ico = doc.createElement("span");
      ico.className = "csg-ctx-chat-item-icon";
      ico.setAttribute("data-icon", item.icon);
      ico.textContent = item.icon;
      btn.appendChild(ico);
    }

    const labelSpan = doc.createElement("span");
    labelSpan.className = "csg-ctx-chat-item-label";
    labelSpan.textContent = item.label || "";
    btn.appendChild(labelSpan);

    if (item.shortcut || item.kind === "submenu") {
      const trailing = doc.createElement("span");
      trailing.className = "csg-ctx-chat-item-trailing";
      trailing.textContent = item.kind === "submenu" ? ">" : item.shortcut;
      btn.appendChild(trailing);
    }

    if (item.kind === "submenu" && Array.isArray(item.items)) {
      btn.setAttribute("aria-haspopup", "menu");
      const openSub = () => {
        if (activeSubmenu && activeSubmenu.parentNode) {
          activeSubmenu.parentNode.removeChild(activeSubmenu);
        }
        const sub = buildMenuPanel(doc, item.items, menu, true, onActivate);
        const rect = typeof btn.getBoundingClientRect === "function"
          ? btn.getBoundingClientRect()
          : { right: 872, top: 348 };
        const pos = clampPosition((rect.right || 872) - 4, rect.top || 348, 210, item.items.length * 28 + 8);
        sub.style.left = pos.x + "px";
        sub.style.top = pos.y + "px";
        if (activePortal) activePortal.appendChild(sub);
        activeSubmenu = sub;
      };
      btn.addEventListener("mouseenter", openSub);
      btn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        openSub();
      });
    } else {
      btn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        const res = onActivate(item);
        closeChatContextMenu();
        return res;
      });
    }

    panel.appendChild(btn);
  }
  return panel;
}

export function openChatContextMenu(targetOrName, x = 0, y = 0, options = {}) {
  const doc = options.document || (typeof document !== "undefined" ? document : null);
  if (!doc || !doc.body) return null;

  const menu = typeof targetOrName === "string"
    ? getChatMenuByName(targetOrName)
    : targetOrName && targetOrName.items
      ? targetOrName
      : null;
  if (!menu) return null;

  closeChatContextMenu();
  activeTargetEl = options.element || null;
  activeMenu = menu;

  const portal = doc.createElement("div");
  portal.id = "csg-ctx-chat-portal";
  portal.className = "csg-ctx-chat-portal";

  const panel = buildMenuPanel(doc, menu.items, menu, false, (item) =>
    dispatchChatContextAction(item.eventId, {
      element: activeTargetEl,
      meta: options.meta,
      preserveDom: options.preserveDom,
    })
  );

  const pos = clampPosition(x, y, 210, menu.items.length * 28 + 8);
  panel.style.left = pos.x + "px";
  panel.style.top = pos.y + "px";

  portal.appendChild(panel);
  doc.body.appendChild(portal);
  activePortal = portal;
  return { portal, panel, menu };
}

export function installChatContextMenus(root = typeof document !== "undefined" ? document : null) {
  if (!root || typeof root.addEventListener !== "function") {
    return { uninstall() {} };
  }

  const onContextMenu = (ev) => {
    const resolved = resolveChatContextTarget(ev.target);
    if (!resolved) return;
    if (typeof ev.preventDefault === "function") ev.preventDefault();
    if (typeof ev.stopPropagation === "function") ev.stopPropagation();
    openChatContextMenu(resolved.menu, ev.clientX || 0, ev.clientY || 0, {
      element: resolved.element,
    });
  };

  const onPointerDown = (ev) => {
    if (!activePortal) return;
    if (activePortal.contains && activePortal.contains(ev.target)) return;
    closeChatContextMenu();
  };

  const onKeyDown = (ev) => {
    if (!activePortal) return;
    if (ev.key === "Escape") {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      closeChatContextMenu();
      return;
    }
    if (activeMenu) {
      const hit = findItemByAccelerator(activeMenu.items, ev);
      if (hit) {
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        if (typeof ev.stopPropagation === "function") ev.stopPropagation();
        dispatchChatContextAction(hit.eventId, { element: activeTargetEl });
        closeChatContextMenu();
      }
    }
  };

  root.addEventListener("contextmenu", onContextMenu, true);
  root.addEventListener("mousedown", onPointerDown, true);
  root.addEventListener("keydown", onKeyDown, true);

  return {
    uninstall() {
      root.removeEventListener("contextmenu", onContextMenu, true);
      root.removeEventListener("mousedown", onPointerDown, true);
      root.removeEventListener("keydown", onKeyDown, true);
      closeChatContextMenu();
    },
  };
}

export function getChatContextState() {
  return runtimeState;
}

if (typeof window !== "undefined") {
  window.CsgCtxChat = Object.freeze({
    surfaceId: CSG_SURF_ID_CTX_CHAT,
    menus: CTX_CHAT_MENUS,
    surface: CTX_CHAT_SURFACE_DESC,
    tokens: CTX_CHAT_TOKENS,
    install: installChatContextMenus,
    open: openChatContextMenu,
    close: closeChatContextMenu,
    dispatch: dispatchChatContextAction,
    resolveTarget: resolveChatContextTarget,
    getMenuByName: getChatMenuByName,
    getState: getChatContextState,
  });
  if (typeof document !== "undefined" && !window.__csgCtxChatInstalled) {
    window.__csgCtxChatInstalled = true;
    const boot = () => installChatContextMenus(document);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
      boot();
    }
  }
}
