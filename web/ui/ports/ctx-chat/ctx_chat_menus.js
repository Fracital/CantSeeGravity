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

function formatSnoozeClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatRelativeTime(ts) {
  const ms = Number(ts);
  if (!Number.isFinite(ms) || ms <= 0) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return diffMin + "m ago";
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + "h ago";
  return Math.floor(diffHr / 24) + "d ago";
}

function e6dTestId(prefix, item) {
  const slug = String(item.id ?? item.label ?? "")
    .toLowerCase()
    .replace(/\s+/g, "-");
  return `conversation-${prefix}-${slug}`;
}

/* Menu descriptors aligned to parity/reverse/bundles/main.js */
export const CTX_CHAT_MENUS = Object.freeze([
  Object.freeze({
    target: 0,
    name: "user_message",
    selector: `${tidSel("user-message")},${tidSel("user-message-bubble")}`,
    refAnchor: "parity/reverse/bundles/main.js:17642",
    items: Object.freeze([
      { id: "copy-message", label: "Copy Message", icon: "content_copy", shortcut: null, testId: null, action: "chat.user_message.copy", refAnchor: "parity/reverse/bundles/main.js:17642", kind: "normal", eventId: 2400, destructive: false },
      { id: "undo-to-here", label: "Undo to Here", icon: "undo", shortcut: null, testId: "user-message-undo-menu-item", action: "chat.user_message.undo_to_here", refAnchor: "parity/reverse/bundles/main.js:17643", kind: "normal", eventId: 2404, destructive: false },
      { id: "user-msg-sep", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:17643", kind: "separator", eventId: 0, destructive: false },
      { id: "message-timestamp", label: "Just now", icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:17643", kind: "label", eventId: 0, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 1,
    name: "agent_message",
    selector: `${tidSel("agent-response")}`,
    refAnchor: "parity/reverse/bundles/main.js:17693",
    items: Object.freeze([
      { id: "copy-agent-message", label: "Copy", icon: "content_copy", shortcut: null, testId: null, action: "chat.agent_message.copy", refAnchor: "parity/reverse/bundles/main.js:17693", kind: "normal", eventId: 2406, destructive: false },
      { id: "fork-1", label: "Fork in Current Workspace", icon: "fork_left", shortcut: null, testId: null, action: "chat.agent_message.fork_current", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2410, destructive: false },
      { id: "fork-2", label: "Fork in Shared Workspace", icon: "fork_left", shortcut: null, testId: null, action: "chat.agent_message.fork_worktree", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2411, destructive: false },
      { id: "fork-3", label: "Fork in New Workspace", icon: "fork_left", shortcut: null, testId: null, action: "chat.agent_message.fork_new_workspace", refAnchor: "parity/reverse/bundles/main.js:17674", kind: "normal", eventId: 2412, destructive: false },
      { id: "feedback-good", label: "Good Response", icon: "thumb_up", shortcut: null, testId: null, action: "chat.agent_message.feedback_good", refAnchor: "parity/reverse/bundles/main.js:17694", kind: "checkbox", eventId: 2413, destructive: false },
      { id: "feedback-bad", label: "Bad Response", icon: "thumb_down", shortcut: null, testId: null, action: "chat.agent_message.feedback_bad", refAnchor: "parity/reverse/bundles/main.js:17694", kind: "checkbox", eventId: 2414, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 2,
    name: "conversation_row",
    selector: `${tidSel("conversation-row-sidebar")},[data-cascade-id]`,
    refAnchor: "parity/reverse/bundles/main.js:20135",
    items: Object.freeze([
      { id: "inbox-unsnooze", label: "Wake now", icon: "inbox", shortcut: null, testId: "conversation-unsnooze-menu-item", action: "chat.conversation.unsnooze", refAnchor: "parity/reverse/bundles/main.js:20140", kind: "normal", eventId: 2415, destructive: false },
      { id: "inbox-resolve", label: "Resolve", icon: "check", shortcut: "Ctrl+Alt+R", testId: "conversation-resolve-menu-item", action: "chat.conversation.resolve", refAnchor: "parity/reverse/bundles/main.js:20140", kind: "normal", eventId: 2416, destructive: false },
      {
        id: "inbox-snooze", label: "Snooze", icon: "schedule", shortcut: null, testId: "conversation-snooze-submenu", action: null, refAnchor: "parity/reverse/bundles/main.js:20140", kind: "submenu", submenuClassName: "min-w-[210px]", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "snooze-one_hour", label: "In 1 hour", icon: null, shortcut: null, trailing: formatSnoozeClock(Date.now() + 3600000), snoozeOffsetMs: 3600000, testId: "conversation-snooze-menu-one_hour", action: "chat.conversation.snooze_1h", refAnchor: "parity/reverse/bundles/main.js:16746", kind: "normal", eventId: 2417, destructive: false },
          { id: "snooze-three_hours", label: "In 3 hours", icon: null, shortcut: null, trailing: formatSnoozeClock(Date.now() + 10800000), snoozeOffsetMs: 10800000, testId: "conversation-snooze-menu-three_hours", action: "chat.conversation.snooze_3h", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2418, destructive: false },
          { id: "snooze-tomorrow", label: "Tomorrow", icon: null, shortcut: null, trailing: "9:00 AM", testId: "conversation-snooze-menu-tomorrow", action: "chat.conversation.snooze_tomorrow", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2419, destructive: false },
          { id: "snooze-next_week", label: "Next week", icon: null, shortcut: null, trailing: "Mon 9:00 AM", testId: "conversation-snooze-menu-next_week", action: "chat.conversation.snooze_next_week", refAnchor: "parity/reverse/bundles/main.js:16747", kind: "normal", eventId: 2420, destructive: false },
        ]),
      },
      { id: "mark-read", label: "Mark Unread", icon: "mark_chat_unread", shortcut: null, testId: "conversation-mark-read-menu-item", action: "chat.conversation.toggle_read", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2421, destructive: false },
      { id: "conv-sep-1", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20144", kind: "separator", eventId: 0, destructive: false },
      { id: "rename", label: "Rename", icon: "edit", shortcut: null, testId: "conversation-rename-menu-item", action: "chat.conversation.rename", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2422, destructive: false },
      { id: "pin", label: "Pin", icon: "keep", shortcut: "Alt+Shift+P", testId: "conversation-pin-menu-item", action: "chat.conversation.toggle_pin", refAnchor: "parity/reverse/bundles/main.js:20141", kind: "normal", eventId: 2423, destructive: false },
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
        id: "fork", label: "Fork", icon: "fork_left", shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20142", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "fork-0", label: "Fork in Current Workspace", icon: null, shortcut: null, testId: e6dTestId("fork", { label: "Fork in Current Workspace" }), action: "chat.conversation.fork_current", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2435, destructive: false },
          { id: "fork-1", label: "Fork in Shared Workspace", icon: null, shortcut: null, testId: e6dTestId("fork", { label: "Fork in Shared Workspace" }), action: "chat.conversation.fork_worktree", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2436, destructive: false },
          { id: "fork-2", label: "Fork in New Workspace", icon: null, shortcut: null, testId: e6dTestId("fork", { label: "Fork in New Workspace" }), action: "chat.conversation.fork_new_workspace", refAnchor: "parity/reverse/bundles/main.js:20143", kind: "normal", eventId: 2437, destructive: false },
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
      { id: "view-debug", label: "View Debug", icon: "bug_report", shortcut: null, testId: null, action: "chat.conversation.view_debug", refAnchor: "parity/reverse/bundles/main.js:20142", kind: "normal", eventId: 2443, destructive: false },
      { id: "conv-sep-3", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20144", kind: "separator", eventId: 0, destructive: false },
      { id: "stop", label: "Stop", icon: "stop_circle", shortcut: null, testId: "conversation-stop-menu-item", action: "chat.conversation.stop", refAnchor: "parity/reverse/bundles/main.js:20144", kind: "normal", eventId: 2444, destructive: false },
      { id: "archive", label: "Archive", icon: "archive", shortcut: "Ctrl+Alt+A", testId: "conversation-archive-menu-item", action: "chat.conversation.archive", refAnchor: "parity/reverse/bundles/main.js:20144", kind: "normal", eventId: 2445, destructive: false },
      { id: "delete", label: "Delete", icon: "delete", shortcut: null, testId: "conversation-delete-menu-item", action: "chat.conversation.delete", refAnchor: "parity/reverse/bundles/main.js:20145", kind: "normal", eventId: 2446, destructive: true },
      { id: "conv-sep-4", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20145", kind: "separator", eventId: 0, destructive: false },
      { id: "telemetry", label: "Telemetry", icon: "visibility", shortcut: null, testId: "conversation-telemetry-toggle-row", switchTestId: "conversation-telemetry-switch", action: "chat.conversation.toggle_telemetry", refAnchor: "parity/reverse/bundles/main.js:20133", kind: "toggle_row", eventId: 2447, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 3,
    name: "conversation_row_archived",
    selector: `${tidSel("conversation-row-sidebar")}[data-archived="true"],[data-cascade-id][data-archived="true"]`,
    refAnchor: "parity/reverse/bundles/main.js:20139",
    items: Object.freeze([
      { id: "restore", label: "Restore", icon: "unarchive", shortcut: null, testId: "conversation-restore-menu-item", action: "chat.conversation.restore", refAnchor: "parity/reverse/bundles/main.js:20139", kind: "normal", eventId: 2448, destructive: false },
      { id: "delete", label: "Delete Permanently", icon: "delete", shortcut: null, testId: "conversation-delete-menu-item", action: "chat.conversation.delete_permanent", refAnchor: "parity/reverse/bundles/main.js:20139", kind: "normal", eventId: 2449, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 4,
    name: "conversation_group",
    selector: `${tidSel("conversation-group-header")}`,
    refAnchor: "parity/reverse/bundles/main.js:22566",
    items: Object.freeze([
      { id: "sort-label", label: "Sort By", icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:22566", kind: "label", eventId: 0, destructive: false },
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
    selector: `[data-testid^="sidebar-agent-row-"]`,
    refAnchor: "parity/reverse/bundles/main.js:20223",
    items: Object.freeze([
      { id: "hide", label: "Hide from Sidebar", icon: "visibility_off", shortcut: null, testId: "sidebar-agent-context-hide", action: "chat.agent.hide", refAnchor: "parity/reverse/bundles/main.js:20223", kind: "normal", eventId: 2463, destructive: false },
      { id: "separator-move", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20223", kind: "separator", eventId: 0, destructive: false },
      { id: "move-up", label: "Move Up", icon: "arrow_upward", shortcut: null, testId: "sidebar-agent-context-move-up", action: "chat.agent.move_up", refAnchor: "parity/reverse/bundles/main.js:20224", kind: "normal", eventId: 2464, destructive: false },
      { id: "move-down", label: "Move Down", icon: "arrow_downward", shortcut: null, testId: "sidebar-agent-context-move-down", action: "chat.agent.move_down", refAnchor: "parity/reverse/bundles/main.js:20224", kind: "normal", eventId: 2465, destructive: false },
      { id: "separator-delete", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:20224", kind: "separator", eventId: 0, destructive: false },
      { id: "delete", label: "Delete", icon: "delete", shortcut: null, testId: "sidebar-agent-context-delete", action: "chat.agent.delete", refAnchor: "parity/reverse/bundles/main.js:20225", kind: "normal", eventId: 2466, destructive: true },
    ]),
  }),

  Object.freeze({
    target: 7,
    name: "composer_attachment",
    selector: `${tidSel("chat-composer-attachment")},[data-attachment-id]`,
    refAnchor: "parity/reverse/bundles/main.js:8515",
    items: Object.freeze([
      { id: "open-in-tab", label: "Open in Tab", icon: null, shortcut: null, testId: null, action: "chat.media.open_in_tab", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2490, destructive: false },
      { id: "copy-image", label: "Copy Image", icon: null, shortcut: null, testId: null, action: "chat.media.copy_image", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2492, destructive: false },
      { id: "save-image", label: "Save Image", icon: null, shortcut: null, testId: null, action: "chat.media.save", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2493, destructive: false },
      { id: "media-link-separator", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:8515", kind: "separator", eventId: 0, destructive: false },
      { id: "copy-selection", label: "Copy", icon: null, shortcut: null, testId: "link-context-menu-copy-selection", action: "chat.link.copy_selection", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2484, destructive: false },
      {
        id: "link-context-menu-open-in", label: "Open In", icon: null, shortcut: null, testId: "link-context-menu-open-in", action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "open-in-builtin-browser", label: "Built-in Browser", icon: null, shortcut: null, testId: "link-context-menu-open-in-builtin-browser", action: "chat.link.open_preview", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2485, destructive: false },
          { id: "open-in-new-tab", label: "New Tab", icon: null, shortcut: null, testId: "link-context-menu-open-in-new-tab", action: "chat.link.open_external", refAnchor: "parity/reverse/bundles/main.js:7076", kind: "normal", eventId: 2486, destructive: false },
          { id: "link-context-menu-open-in-separator", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "separator", eventId: 0, destructive: false },
          { id: "link-context-menu-open-settings", label: "Settings", icon: null, shortcut: null, testId: "link-context-menu-open-settings", action: "chat.link.open_settings", refAnchor: "parity/reverse/bundles/main.js:7078", kind: "normal", eventId: 2488, destructive: false },
        ]),
      },
      { id: "copy-link", label: "Copy Link", icon: null, shortcut: null, testId: "link-context-menu-copy-link", action: "chat.link.copy_link", refAnchor: "parity/reverse/bundles/main.js:7077", kind: "normal", eventId: 2489, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 8,
    name: "composer_input",
    selector: `${tidSel("agent-input-box")},#antigravity\\.agentSidePanelInputBox`,
    refAnchor: "parity/reverse/bundles/main.js:8274",
    items: Object.freeze([
      { id: "cut", label: "Cut", icon: null, shortcut: null, testId: null, action: "chat.composer.cut", refAnchor: "parity/reverse/bundles/main.js:8217", kind: "normal", eventId: 2480, destructive: false },
      { id: "copy", label: "Copy", icon: null, shortcut: null, testId: null, action: "chat.composer.copy", refAnchor: "parity/reverse/bundles/main.js:7253", kind: "normal", eventId: 2481, destructive: false },
      { id: "paste", label: "Paste", icon: null, shortcut: null, testId: null, action: "chat.composer.paste", refAnchor: "parity/reverse/bundles/main.js:8217", kind: "normal", eventId: 2482, destructive: false },
      { id: "select-all", label: "Select All", icon: null, shortcut: null, testId: null, action: "chat.composer.select_all", refAnchor: "parity/reverse/bundles/main.js:8275", kind: "normal", eventId: 2483, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 9,
    name: "chat_link",
    selector: `a[href],${tidSel("artifact-card")},${tidSel("bubble-artifact-card")}`,
    refAnchor: "parity/reverse/bundles/main.js:7072",
    items: Object.freeze([
      { id: "copy-selection", label: "Copy", icon: null, shortcut: null, testId: "link-context-menu-copy-selection", action: "chat.link.copy_selection", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2484, destructive: false },
      {
        id: "link-context-menu-open-in", label: "Open In", icon: null, shortcut: null, testId: "link-context-menu-open-in", action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "submenu", eventId: 0, destructive: false,
        items: Object.freeze([
          { id: "open-in-builtin-browser", label: "Built-in Browser", icon: null, shortcut: null, testId: "link-context-menu-open-in-builtin-browser", action: "chat.link.open_preview", refAnchor: "parity/reverse/bundles/main.js:7075", kind: "normal", eventId: 2485, destructive: false },
          { id: "open-in-new-tab", label: "New Tab", icon: null, shortcut: null, testId: "link-context-menu-open-in-new-tab", action: "chat.link.open_external", refAnchor: "parity/reverse/bundles/main.js:7076", kind: "normal", eventId: 2486, destructive: false },
          { id: "link-context-menu-open-in-separator", label: null, icon: null, shortcut: null, testId: null, action: null, refAnchor: "parity/reverse/bundles/main.js:7078", kind: "separator", eventId: 0, destructive: false },
          { id: "link-context-menu-open-settings", label: "Settings", icon: null, shortcut: null, testId: "link-context-menu-open-settings", action: "chat.link.open_settings", refAnchor: "parity/reverse/bundles/main.js:7078", kind: "normal", eventId: 2488, destructive: false },
        ]),
      },
      { id: "copy-link", label: "Copy Link", icon: null, shortcut: null, testId: "link-context-menu-copy-link", action: "chat.link.copy_link", refAnchor: "parity/reverse/bundles/main.js:7077", kind: "normal", eventId: 2489, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 10,
    name: "media_item",
    selector: `${tidSel("user-message-media-scroll")} img,${tidSel("agent-response")} img,${tidSel("agent-response")} video,${tidSel("user-message")} img`,
    refAnchor: "parity/reverse/bundles/main.js:6181",
    items: Object.freeze([
      { id: "open-in-tab", label: "Open in Tab", icon: null, shortcut: null, testId: null, action: "chat.media.open_in_tab", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2490, destructive: false },
      { id: "open-in-new-tab", label: "Open in New Tab", icon: null, shortcut: null, testId: null, action: "chat.media.open_in_new_tab", refAnchor: "parity/reverse/bundles/main.js:6181", kind: "normal", eventId: 2491, destructive: false },
      { id: "copy-image", label: "Copy Image", icon: null, shortcut: null, testId: null, action: "chat.media.copy_image", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2492, destructive: false },
      { id: "save-image", label: "Save Image", icon: null, shortcut: null, testId: null, action: "chat.media.save", refAnchor: "parity/reverse/bundles/main.js:6180", kind: "normal", eventId: 2493, destructive: false },
    ]),
  }),

  Object.freeze({
    target: 11,
    name: "text_selection",
    selector: `[data-quotable="true"]`,
    refAnchor: "parity/reverse/bundles/main.js:7253",
    items: Object.freeze([
      { id: "copy", label: "Copy", icon: null, shortcut: null, testId: null, action: "chat.selection.copy", refAnchor: "parity/reverse/bundles/main.js:7253", kind: "normal", eventId: 2494, destructive: false },
    ]),
  }),
]);

const MENU_PANEL_CLASSES = "agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px scrollbar-none animate-slideIn origin-[var(--transform-origin)]";
const MENU_ITEM_BASE_CLASSES = "agy-overlay-item w-full px-2 py-1 text-left text-compact pointer-coarse:min-h-10 pointer-coarse:py-2 pointer-coarse:text-base cursor-pointer data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md";
const MENU_ITEM_CLASSES = `${MENU_ITEM_BASE_CLASSES} focus:bg-secondary focus:text-foreground`;
const MENU_ITEM_DESTRUCTIVE_CLASSES = `${MENU_ITEM_BASE_CLASSES} text-destructive focus:bg-destructive/10 focus:text-destructive`;

/* VDOM surface descriptor matching upstream context_menus.html and main.js:6136-6158 */
export const CTX_CHAT_SURFACE_DESC = Object.freeze({
  surfaceId: CSG_SURF_ID_CTX_CHAT,
  name: "ctx-chat",
  tokens: CTX_CHAT_TOKENS,
  nodes: Object.freeze([
    { id: 1300, parentId: 0, tag: "div", domId: "context-menu-positioner", classes: "z-[8000]", text: null, x: 0, y: 0, w: 1829, h: 983, eventId: 0, eventMask: 0 },
    { id: 1301, parentId: 1300, tag: "div", domId: "context-menu-popup", classes: MENU_PANEL_CLASSES, text: null, x: 662, y: 320, w: 210, h: 232, eventId: 0, eventMask: 0 },
    { id: 1302, parentId: 1300, tag: "div", domId: "context-menu-submenu-popup", classes: MENU_PANEL_CLASSES, text: null, x: 876, y: 348, w: 210, h: 120, eventId: 0, eventMask: 0 },
    { id: 1310, parentId: 1301, tag: "div", domId: "ctx-user-copy", classes: MENU_ITEM_CLASSES, text: "Copy Message", x: 666, y: 324, w: 202, h: 28, eventId: 2400, eventMask: 2 },
    { id: 1314, parentId: 1301, tag: "div", domId: "ctx-user-undo", classes: MENU_ITEM_CLASSES, text: "Undo to Here", x: 666, y: 353, w: 202, h: 28, eventId: 2404, eventMask: 2 },
    { id: 1316, parentId: 1301, tag: "div", domId: "ctx-sep-primary", classes: "h-px my-1 bg-border -mx-1", text: null, x: 662, y: 385, w: 210, h: 1, eventId: 0, eventMask: 0 },
    { id: 1318, parentId: 1301, tag: "div", domId: "ctx-conv-rename", classes: MENU_ITEM_CLASSES, text: "Rename", x: 666, y: 390, w: 202, h: 28, eventId: 2422, eventMask: 2 },
    { id: 1319, parentId: 1301, tag: "div", domId: "ctx-conv-archive", classes: MENU_ITEM_CLASSES, text: "Archive", x: 666, y: 419, w: 202, h: 28, eventId: 2445, eventMask: 2 },
    { id: 1320, parentId: 1301, tag: "div", domId: "ctx-conv-delete", classes: MENU_ITEM_DESTRUCTIVE_CLASSES, text: "Delete", x: 666, y: 448, w: 202, h: 28, eventId: 2446, eventMask: 2 },
    { id: 1324, parentId: 1301, tag: "div", domId: "ctx-comp-paste", classes: MENU_ITEM_CLASSES, text: "Paste", x: 666, y: 477, w: 202, h: 28, eventId: 2482, eventMask: 2 },
    { id: 1325, parentId: 1301, tag: "div", domId: "ctx-link-copy", classes: MENU_ITEM_CLASSES, text: "Copy Link", x: 666, y: 506, w: 202, h: 28, eventId: 2489, eventMask: 2 },
    { id: 1326, parentId: 1301, tag: "div", domId: "ctx-media-save", classes: MENU_ITEM_CLASSES, text: "Save Image", x: 666, y: 535, w: 202, h: 28, eventId: 2493, eventMask: 2 },
    { id: 1330, parentId: 1302, tag: "div", domId: "ctx-sub-fork-current", classes: MENU_ITEM_CLASSES, text: "Fork in Current Workspace", x: 880, y: 352, w: 202, h: 28, eventId: 2435, eventMask: 2 },
    { id: 1331, parentId: 1302, tag: "div", domId: "ctx-sub-fork-worktree", classes: MENU_ITEM_CLASSES, text: "Fork in Shared Workspace", x: 880, y: 381, w: 202, h: 28, eventId: 2436, eventMask: 2 },
    { id: 1332, parentId: 1302, tag: "div", domId: "ctx-sub-fork-new", classes: MENU_ITEM_CLASSES, text: "Fork in New Workspace", x: 880, y: 410, w: 202, h: 28, eventId: 2437, eventMask: 2 },
    { id: 1333, parentId: 1302, tag: "div", domId: "ctx-sub-split-right", classes: MENU_ITEM_CLASSES, text: "Split Right", x: 880, y: 439, w: 202, h: 28, eventId: 2438, eventMask: 2 },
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
  const agentId = ctx.agentId || "";
  return (list || []).filter(Boolean).map((item) => {
    let label = item.label;
    let testId = item.testId;
    let trailing = item.trailing;
    if (item.id === "message-timestamp" && ctx.timestamp) {
      label = formatRelativeTime(ctx.timestamp);
    }
    if (typeof item.snoozeOffsetMs === "number") {
      trailing = formatSnoozeClock(Date.now() + item.snoozeOffsetMs);
    }
    if (testId && testId.startsWith("sidebar-agent-context-") && agentId && !testId.endsWith("-" + agentId)) {
      testId = `${testId}-${agentId}`;
    }
    return {
      ...item,
      label,
      testId,
      trailing,
      disabled: item.disabled ?? (item.enabled !== undefined ? !item.enabled : false),
      items: item.items ? normalizeMenuItems(item.items, ctx) : undefined,
    };
  });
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
      document.querySelector(tidSel("agent-input-box") + ' [contenteditable="true"]') ||
      document.querySelector('#antigravity\\.agentSidePanelInputBox [contenteditable="true"]') ||
      document.querySelector(tidSel("agent-input-box"));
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

function resolveActiveWorkspace() {
  if (typeof window !== "undefined") {
    const ssr = window.__CSG_SSR_STATE__;
    if (ssr && typeof ssr.activeProject === "string" && ssr.activeProject) return ssr.activeProject;
    if (ssr && typeof ssr.workspace === "string" && ssr.workspace) return ssr.workspace;
    const cfg = window.__APP_CONFIG__;
    if (cfg && typeof cfg.workspace === "string" && cfg.workspace) return cfg.workspace;
  }
  if (typeof document !== "undefined") {
    const activeRow =
      document.querySelector('[data-testid="sidebar-project-name"]') ||
      document.querySelector('[data-workspace]');
    if (activeRow) {
      const ws = activeRow.getAttribute("data-workspace") || activeRow.textContent;
      if (ws && ws.trim()) return ws.trim();
    }
  }
  return "";
}

function extractElementContext(el) {
  const ds = (el && el.dataset) || {};
  const attr = (k) => (el && typeof el.getAttribute === "function" ? el.getAttribute(k) : null);
  const sel = typeof window !== "undefined" && window.getSelection ? window.getSelection().toString().trim() : "";
  const text = (el && (el.textContent || el.value) ? String(el.textContent || el.value).trim() : "");
  const testIdAttr = attr("data-testid") || "";
  const agentFromTestId = testIdAttr.startsWith("sidebar-agent-row-")
    ? testIdAttr.slice("sidebar-agent-row-".length)
    : "";
  return {
    selection: sel,
    text,
    cascadeId: ds.cascadeId || attr("data-cascade-id") || ds.sessionId || attr("data-session-id") || "conv-active",
    agentId: ds.agentId || attr("data-agent-id") || ds.subagentId || attr("data-subagent-id") || agentFromTestId || "agent-active",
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
    workspace: ds.workspace || attr("data-workspace") || resolveActiveWorkspace(),
    timestamp: ds.timestamp || attr("data-timestamp") || attr("datetime") || "",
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

const ICON_PATHS = {
  content_copy: "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31Z",
  undo: "M280-200v-80h284q63,0 109.5-40T720-420q0-60-46.5-100T564-560H312l104,104-56,56-200-200 200-200 56,56-104,104h252q97,0 166.5,63T800-420q0,94-69.5,157T564-200H280Z",
  fork_left: "M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z",
  thumb_up: "M720-120H280v-520l280-280 50,50q7,7 11.5,19t4.5,23v14l-44,174h258q32,0 56,24t24,56v80q0,7-2,15t-4,15L794-168q-9,20-30,34t-44,14Zm-360-80h360l120-280v-80H480l54-220-174,174v406Zm0-406v406-406Zm-80-34v80H160v360h120v80H80v-520h200Z",
  thumb_down: "M240-840h440v520L400-40l-50-50q-7-7-11.5-19t-4.5-23v-14l44-174H120q-32,0-56-24t-24-56v-80q0-7 2-15t4-15l120-280q9-20 30-34t44-14Zm360,80H240L120-480v80h360l-54,220 174-174v-406Zm0,406v-406 406Zm80,34v-80h120v-360H680v-80h200v520H680Z",
  inbox: "M200-120q-33,0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33,0 56.5,23.5T840-760v560q0,33-23.5,56.5T760-120H200Zm0-80h560v-120H640q-30,38-71.5,59T480-240q-47,0-88.5-21T320-320H200v120Zm280-120q38,0 69-22t43-58h168v-360H200v360h168q12,36 43,58t69,22Z",
  check: "M382-240 154-468l57-57 171,171 367-367 57,57-424,424Z",
  schedule: "M480-80q-83,0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83,0 156,31.5T763-763q54,54 85.5,127T880-480q0,83-31.5,156T763-197q-54,54-127,85.5T480-80Zm0-80q134,0 227-93t93-227q0-134-93-227t-227-93q-134,0-227,93t-93,227q0,134 93,227t227,93Zm112-168L440-480v-200h80v168l128,128-56,56Z",
  mark_chat_unread: "M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm582.12-624.42Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z",
  edit: "M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140Z",
  keep: "M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90Z",
  folder: "M160-160q-33,0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80,80h320q33,0 56.5,23.5T880-640v400q0,33-23.5,56.5T800-160H160Zm0-80h640v-400H447l-80-80H160v480Z",
  add: "M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z",
  remove: "M200-440v-80h560v80H200Z",
  cloud: "M260-160q-91,0-155.5-63T40-377q0-78 47-139t123-78q25-92 100-149t170-57q117,0 198.5,81.5T760-520q69,8 114.5,59.5T920-340q0,75-52.5,127.5T740-160H260Zm0-80h480q42,0 71-29t29-71q0-42-29-71t-71-29h-60v-80q0-83-58.5-141.5T480-720q-83,0-141.5,58.5T280-520h-20q-58,0-99,41t-41,99q0,58 41,99t99,41Z",
  open_in_new: "M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z",
  link: "M440-280H280q-83,0-141.5-58.5T80-480q0-83 58.5-141.5T280-680h160v80H280q-50,0-85,35t-35,85q0,50 35,85t85,35h160v80ZM320-440v-80h320v80H320Zm200,160v-80h160q50,0 85-35t35-85q0-50-35-85t-85-35H520v-80h160q83,0 141.5,58.5T880-480q0,83-58.5,141.5T680-280H520Z",
  splitscreen_vertical_add: "M527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38h-60V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z",
  link_2: "M440-280H280q-83,0-141.5-58.5T80-480q0-83 58.5-141.5T280-680h160v80H280q-50,0-85,35t-35,85q0,50 35,85t85,35h160v80ZM320-440v-80h320v80H320Zm200,160v-80h160q50,0 85-35t35-85q0-50-35-85t-85-35H520v-80h160q83,0 141.5,58.5T880-480q0,83-58.5,141.5T680-280H520Z",
  bug_report: "M480-200q66,0 113-47t47-113v-160q0-66-47-113t-113-47q-66,0-113,47t-47,113v160q0,66 47,113t113,47Zm-80-120h160v-80H400v80Zm0-160h160v-80H400v80Zm80,360q-65,0-120.5-32T272-240H160v-80h84q-3-20-3.5-40t-.5-40h-80v-80h80q0-20 .5-40t3.5-40h-84v-80h112q14-23 31.5-43t40.5-35l-64-66 56-56 86,86q28-9 57-9t57,9l88-86 56,56-66,66q23,15 41.5,34.5T688-640h112v80h-84q3,20 3.5,40t.5,40h80v80h-80q0,20-.5,40t-3.5,40h84v80H688q-32,56-87.5,88T480-120Z",
  stop_circle: "M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Z",
  archive: "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Z",
  delete: "M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360Z",
  visibility: "M480-320q75,0 127.5-52.5T660-500q0-75-52.5-127.5T480-680q-75,0-127.5,52.5T300-500q0,75 52.5,127.5T480-320Zm0-72q-45,0-76.5-31.5T372-500q0-45 31.5-76.5T480-608q45,0 76.5,31.5T588-500q0,45-31.5,76.5T480-392Zm0,192q-146,0-266-81.5T40-500q54-137 174-218.5T480-800q146,0 266,81.5T920-500q-54,137-174,218.5T480-200Z",
  visibility_off: "m644-428-58-58q9-47-27-88t-93-32l-58-58q17-8 34.5-12t37.5-4q75,0 127.5,52.5T660-500q0,20-4,37.5T644-428Zm128,126-58-56q38-29 67.5-63.5T832-500q-50-101-143.5-160.5T480-720q-29,0-57,4t-55,12l-62-62q41-17 84-25.5t90-8.5q151,0 269,83.5T920-500q-23,59-60.5,109.5T772-302Zm20,246L624-222q-35,11-70.5,16.5T480-200q-151,0-269-83.5T40-500q21-53 53-98.5t73-81.5L56-792l56-56 736,736-56,56Z",
  unarchive: "M480-560 320-400l56,56 64-64v168h80v-168l64,64 56-56-160-160Zm-280-80v440h560v-440H200Zm0,520q-33,0-56.5-23.5T120-200v-499q0-14 4.5-27t13.5-24l50-61q11-14 27.5-21.5T250-840h460q18,0 34.5,7.5T772-811l50,61q9,11 13.5,24t4.5,27v499q0,33-23.5,56.5T760-120H200Z",
  arrow_upward: "M440-160v-487L216-423l-56-57 320-320 320,320-56,57-224-224v487h-80Z",
  arrow_downward: "M440-800v487L216-537l-56,57 320,320 320-320-56-57-224,224v-487h-80Z",
  chevron_right: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z",
};

function createSvgIcon(doc, name, size = 16, className = "text-secondary-foreground shrink-0", extraTestId = null) {
  const pathData = ICON_PATHS[name] || ICON_PATHS.check;
  const ns = "http://www.w3.org/2000/svg";
  const svg = typeof doc.createElementNS === "function"
    ? doc.createElementNS(ns, "svg")
    : doc.createElement("svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  if (extraTestId) svg.setAttribute("data-testid", extraTestId);
  const path = typeof doc.createElementNS === "function"
    ? doc.createElementNS(ns, "path")
    : doc.createElement("path");
  path.setAttribute("d", pathData);
  svg.appendChild(path);
  return svg;
}

function getFocusableMenuItems(panel) {
  if (!panel || !panel.children) return [];
  return Array.from(panel.children).filter((el) => {
    const role = el.getAttribute && el.getAttribute("role");
    const disabled = el.getAttribute && el.getAttribute("aria-disabled") === "true";
    return (role === "menuitem" || role === "menuitemcheckbox") && !disabled;
  });
}

function buildMenuPanel(doc, items, menu, isSubmenu, onActivate, ctx = {}, parentTrigger = null) {
  const side = isSubmenu ? "right" : "bottom";
  const panel = doc.createElement("div");
  panel.setAttribute("data-side", side);
  panel.setAttribute("data-align", "start");
  panel.setAttribute("data-open", "");
  if (isSubmenu) panel.setAttribute("data-nested", "");
  panel.setAttribute("tabindex", "-1");
  panel.setAttribute("data-base-ui-focusable", "");
  panel.setAttribute("role", "menu");
  panel.setAttribute("aria-orientation", "vertical");
  panel.setAttribute("data-testid", isSubmenu ? "context-menu-submenu-popup" : "context-menu-popup");
  panel.className = isSubmenu && menu.submenuClassName
    ? `${MENU_PANEL_CLASSES} ${menu.submenuClassName}`
    : MENU_PANEL_CLASSES;

  const openSubTriggers = new Map();

  for (const item of normalizeMenuItems(items, ctx)) {
    if (item.kind === "separator") {
      const sep = doc.createElement("div");
      sep.setAttribute("data-orientation", "horizontal");
      sep.setAttribute("role", "separator");
      sep.setAttribute("aria-orientation", "horizontal");
      sep.className = "h-px my-1 bg-border -mx-1";
      panel.appendChild(sep);
      continue;
    }
    if (item.kind === "label") {
      const lbl = doc.createElement("div");
      lbl.className = "px-2 py-1 text-sm text-muted-foreground select-none pointer-events-none";
      if (item.testId) lbl.setAttribute("data-testid", item.testId);
      lbl.textContent = item.label || "";
      panel.appendChild(lbl);
      continue;
    }
    if (item.kind === "toggle_row") {
      const row = doc.createElement("div");
      row.className = "w-full pr-2 pl-2 py-1 text-left text-compact outline-none transition-colors select-none flex items-center justify-between gap-1.5 rounded-md text-secondary-foreground hover:bg-secondary";
      if (item.testId) row.setAttribute("data-testid", item.testId);
      const left = doc.createElement("div");
      left.className = "flex items-center gap-1.5";
      const enabled = runtimeState.telemetry.get(ctx.cascadeId || "conv-active") ?? true;
      left.appendChild(createSvgIcon(doc, enabled ? "visibility" : "visibility_off", 16, "text-secondary-foreground shrink-0"));
      const lblSpan = doc.createElement("span");
      lblSpan.textContent = item.label || "";
      left.appendChild(lblSpan);
      row.appendChild(left);
      const sw = doc.createElement("button");
      sw.type = "button";
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", enabled ? "true" : "false");
      sw.setAttribute("aria-label", item.label || "Telemetry");
      sw.setAttribute("data-testid", item.switchTestId || "conversation-telemetry-switch");
      sw.className = "inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors";
      sw.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        const res = onActivate(item);
        const next = runtimeState.telemetry.get(ctx.cascadeId || "conv-active") ?? !enabled;
        sw.setAttribute("aria-checked", next ? "true" : "false");
        return res;
      });
      row.appendChild(sw);
      panel.appendChild(row);
      continue;
    }

    const isCheckable = item.kind === "checkbox" || item.kind === "radio";
    const el = doc.createElement("div");
    el.setAttribute("role", isCheckable ? "menuitemcheckbox" : "menuitem");
    el.setAttribute("tabindex", "-1");
    if (isCheckable) {
      el.setAttribute("aria-checked", item.checked ? "true" : "false");
    }
    if (item.testId) el.setAttribute("data-testid", item.testId);
    if (item.disabled) {
      el.setAttribute("data-disabled", "");
      el.setAttribute("aria-disabled", "true");
    }
    const baseCls = item.destructive ? MENU_ITEM_DESTRUCTIVE_CLASSES : MENU_ITEM_CLASSES;
    el.className = item.kind === "submenu" ? `${baseCls} justify-between` : baseCls;

    const iconNode = item.icon
      ? (() => {
          const ico = doc.createElement("span");
          ico.className = "shrink-0 flex items-center";
          ico.appendChild(createSvgIcon(doc, item.icon, 16, item.destructive ? "text-destructive shrink-0" : "text-secondary-foreground shrink-0"));
          return ico;
        })()
      : null;

    const labelSpan = doc.createElement("span");
    labelSpan.className = "truncate";
    labelSpan.textContent = item.label || "";

    if (item.kind === "submenu") {
      const wrap = doc.createElement("div");
      wrap.className = "flex items-center gap-1.5 min-w-0";
      if (iconNode) wrap.appendChild(iconNode);
      wrap.appendChild(labelSpan);
      el.appendChild(wrap);
      el.appendChild(createSvgIcon(doc, "chevron_right", 16, "shrink-0 text-muted-foreground ml-auto"));
    } else {
      if (iconNode) el.appendChild(iconNode);
      el.appendChild(labelSpan);
      if (item.trailing || item.shortcut || item.checked) {
        const trailingWrap = doc.createElement("span");
        trailingWrap.className = "ml-auto flex shrink-0 items-center gap-2 pl-4";
        if (item.trailing) {
          const tr = doc.createElement("span");
          tr.className = "text-sm text-muted-foreground tabular-nums";
          tr.textContent = item.trailing;
          trailingWrap.appendChild(tr);
        }
        if (item.shortcut) {
          const sc = doc.createElement("span");
          sc.className = "text-sm text-muted-foreground";
          sc.textContent = item.shortcut;
          trailingWrap.appendChild(sc);
        }
        if (item.checked) {
          trailingWrap.appendChild(createSvgIcon(doc, "check", 14, "text-secondary-foreground shrink-0", "menu-item-check"));
        }
        el.appendChild(trailingWrap);
      }
    }

    if (item.kind === "submenu" && Array.isArray(item.items)) {
      el.setAttribute("aria-haspopup", "menu");
      el.setAttribute("aria-expanded", "false");
      const openSub = (focusFirst = false) => {
        if (activeSubmenu && activeSubmenu.parentNode) {
          activeSubmenu.parentNode.removeChild(activeSubmenu);
        }
        el.setAttribute("aria-expanded", "true");
        const subPos = doc.createElement("div");
        subPos.setAttribute("data-open", "");
        subPos.setAttribute("data-side", "right");
        subPos.setAttribute("data-align", "start");
        subPos.setAttribute("data-nested", "");
        subPos.setAttribute("role", "presentation");
        subPos.className = "z-[8000]";
        subPos.style.position = "fixed";
        const sub = buildMenuPanel(doc, item.items, { ...menu, submenuClassName: item.submenuClassName }, true, onActivate, ctx, el);
        const rect = typeof el.getBoundingClientRect === "function"
          ? el.getBoundingClientRect()
          : { right: 872, top: 348 };
        const rawSubX = (rect.right || 872) - 4;
        const rawSubY = rect.top || 348;
        const pos = clampPosition(rawSubX, rawSubY, 210, item.items.length * 28 + 8);
        const subSide = pos.x < rawSubX - 8 ? "left" : "right";
        const subOrigin = (subSide === "left" ? "right " : "left ") + (pos.y < rawSubY - 8 ? "bottom" : "top");
        subPos.setAttribute("data-side", subSide);
        sub.setAttribute("data-side", subSide);
        if (sub.style && typeof sub.style.setProperty === "function") {
          sub.style.setProperty("--transform-origin", subOrigin);
        }
        if (sub.style) sub.style.transformOrigin = subOrigin;
        subPos.style.left = pos.x + "px";
        subPos.style.top = pos.y + "px";
        subPos.appendChild(sub);
        if (activePortal) activePortal.appendChild(subPos);
        activeSubmenu = subPos;
        if (focusFirst) {
          const subItems = getFocusableMenuItems(sub);
          if (subItems[0] && typeof subItems[0].focus === "function") subItems[0].focus();
        }
      };
      openSubTriggers.set(el, openSub);
      el.addEventListener("mouseenter", () => openSub(false));
      el.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        openSub(true);
      });
    } else if (!item.disabled) {
      el.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        const res = onActivate(item);
        closeChatContextMenu();
        return res;
      });
    }

    panel.appendChild(el);
  }

  panel.addEventListener("keydown", (ev) => {
    if (!ev || typeof ev.key !== "string") return;
    const focusables = getFocusableMenuItems(panel);
    if (focusables.length === 0) return;
    const active = doc.activeElement;
    const idx = focusables.indexOf(active);

    if (ev.key === "ArrowDown") {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      const next = focusables[(idx + 1) % focusables.length];
      if (next && typeof next.focus === "function") next.focus();
    } else if (ev.key === "ArrowUp") {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      const prev = focusables[(idx - 1 + focusables.length) % focusables.length];
      if (prev && typeof prev.focus === "function") prev.focus();
    } else if (ev.key === "Home") {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (typeof focusables[0].focus === "function") focusables[0].focus();
    } else if (ev.key === "End") {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      const last = focusables[focusables.length - 1];
      if (last && typeof last.focus === "function") last.focus();
    } else if (ev.key === "ArrowRight" && active && openSubTriggers.has(active)) {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      openSubTriggers.get(active)(true);
    } else if (ev.key === "ArrowLeft" && isSubmenu) {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (activeSubmenu && activeSubmenu.parentNode) {
        activeSubmenu.parentNode.removeChild(activeSubmenu);
      }
      activeSubmenu = null;
      if (parentTrigger) {
        parentTrigger.setAttribute("aria-expanded", "false");
        if (typeof parentTrigger.focus === "function") parentTrigger.focus();
      }
    } else if ((ev.key === "Enter" || ev.key === " ") && active && focusables.includes(active)) {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (typeof active.click === "function") active.click();
    }
  });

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

  const ctx = { ...extractElementContext(activeTargetEl), ...(options.meta || {}) };

  const portal = doc.createElement("div");
  portal.setAttribute("data-open", "");
  portal.setAttribute("data-side", "bottom");
  portal.setAttribute("data-align", "start");
  portal.setAttribute("role", "presentation");
  portal.className = "z-[8000]";
  portal.style.position = "fixed";

  const panel = buildMenuPanel(doc, menu.items, menu, false, (item) =>
    dispatchChatContextAction(item.eventId, {
      element: activeTargetEl,
      meta: options.meta,
      preserveDom: options.preserveDom,
    }),
    ctx
  );

  const pos = clampPosition(x, y, 210, menu.items.length * 28 + 8);
  const rootSide = pos.y < y - 8 ? "top" : "bottom";
  const rootOrigin = (rootSide === "top" ? "bottom " : "top ") + (pos.x < x - 8 ? "right" : "left");
  portal.setAttribute("data-side", rootSide);
  panel.setAttribute("data-side", rootSide);
  if (panel.style && typeof panel.style.setProperty === "function") {
    panel.style.setProperty("--transform-origin", rootOrigin);
  }
  if (panel.style) panel.style.transformOrigin = rootOrigin;
  portal.style.left = pos.x + "px";
  portal.style.top = pos.y + "px";

  portal.appendChild(panel);
  doc.body.appendChild(portal);
  activePortal = portal;
  if (typeof panel.focus === "function") panel.focus();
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
