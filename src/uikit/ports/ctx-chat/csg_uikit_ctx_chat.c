#include "csg_uikit_ctx_chat.h"

#include <string.h>

#define CTX_CHAT_EV_CLICK_MASK ((uint8_t)(1u << 1))
#define ARR_LEN(a) (sizeof(a) / sizeof((a)[0]))

/*
 * Captured CSS custom properties verbatim from parity/css/custom_properties.json.
 * Zero heap allocation, zero idle timers.
 */
static const csg_uikit_token_t k_ctx_chat_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--primary",                 "#2F71E3" },
	{ "--primary-foreground",      "#FFFFFF" },
	{ "--error",                   "#de5555" },
	{ "--warning",                 "#f3c949" },
	{ "--link",                    "#6a9fcb" },
	{ "--success",                 "#7aae66" },
	{ "--code-foreground",         "color-mix(in oklab, #BCBDC6 65%, #2F71E3)" },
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
	{ "--font-sans",               "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--max-conversation-width",  "48rem" },
	{ "--max-artifact-width",      "56rem" },
	{ "--md-table-end-reserve",    "0px" }
};

/* ---------------- Submenu tables ---------------- */

static const csg_ctx_chat_item_t k_agent_fork_submenu[] = {
	{ "fork-1", "Fork in Current Workspace", "fork_left", NULL,
	  "agent-fork-current", "chat.agent_message.fork_current",
	  "parity/reverse/bundles/main.js:17674", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_FORK_CURRENT, false, NULL, 0 },
	{ "fork-2", "Fork in Shared Workspace", "fork_left", NULL,
	  "agent-fork-worktree", "chat.agent_message.fork_worktree",
	  "parity/reverse/bundles/main.js:17674", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_FORK_WORKTREE, false, NULL, 0 },
	{ "fork-3", "Fork in New Workspace", "fork_left", NULL,
	  "agent-fork-new-workspace", "chat.agent_message.fork_new_workspace",
	  "parity/reverse/bundles/main.js:17674", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_FORK_NEW_WORKSPACE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_snooze_submenu[] = {
	{ "snooze-one_hour", "In 1 hour", NULL, "1h",
	  "conversation-snooze-menu-one_hour", "chat.conversation.snooze_1h",
	  "parity/reverse/bundles/main.js:16746", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SNOOZE_1H, false, NULL, 0 },
	{ "snooze-three_hours", "In 3 hours", NULL, "3h",
	  "conversation-snooze-menu-three_hours", "chat.conversation.snooze_3h",
	  "parity/reverse/bundles/main.js:16747", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SNOOZE_3H, false, NULL, 0 },
	{ "snooze-tomorrow", "Tomorrow", NULL, "9:00 AM",
	  "conversation-snooze-menu-tomorrow", "chat.conversation.snooze_tomorrow",
	  "parity/reverse/bundles/main.js:16747", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SNOOZE_TOMORROW, false, NULL, 0 },
	{ "snooze-next_week", "Next week", NULL, "Mon 9:00 AM",
	  "conversation-snooze-menu-next_week", "chat.conversation.snooze_next_week",
	  "parity/reverse/bundles/main.js:16747", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SNOOZE_NEXT_WEEK, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_group_submenu[] = {
	{ "group-new", "New Group", "add", NULL,
	  "conversation-groups-new", "chat.conversation.group_new",
	  "parity/reverse/bundles/main.js:20116", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_GROUP_NEW, false, NULL, 0 },
	{ "group-remove", "Remove from Group", "remove", NULL,
	  "conversation-groups-remove", "chat.conversation.group_remove",
	  "parity/reverse/bundles/main.js:20117", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_GROUP_REMOVE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_project_submenu[] = {
	{ "project-new", "New Project...", "add", NULL,
	  "conversation-projects-new", "chat.conversation.project_new",
	  "parity/reverse/bundles/main.js:20125", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_PROJECT_NEW, false, NULL, 0 },
	{ "project-remove", "Remove from Project", "remove", NULL,
	  "conversation-projects-remove", "chat.conversation.project_remove",
	  "parity/reverse/bundles/main.js:20127", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_PROJECT_REMOVE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_copy_submenu[] = {
	{ "copy-0", "Conversation Link", NULL, NULL,
	  "conversation-copy-link", "chat.conversation.copy_link_sub",
	  "parity/reverse/bundles/main.js:20130", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_COPY_LINK_SUB, false, NULL, 0 },
	{ "copy-1", "Conversation Name", NULL, NULL,
	  "conversation-copy-conversation-name", "chat.conversation.copy_name",
	  "parity/reverse/bundles/main.js:20131", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_COPY_NAME, false, NULL, 0 },
	{ "copy-2", "Conversation ID", NULL, NULL,
	  "conversation-copy-conversation-id", "chat.conversation.copy_id",
	  "parity/reverse/bundles/main.js:20131", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_COPY_ID, false, NULL, 0 },
	{ "copy-3", "Workspace Name", NULL, NULL,
	  "conversation-copy-workspace-name", "chat.conversation.copy_workspace",
	  "parity/reverse/bundles/main.js:20131", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_COPY_WORKSPACE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_fork_submenu[] = {
	{ "fork-0", "Fork in Current Workspace", NULL, NULL,
	  "conversation-fork-current", "chat.conversation.fork_current",
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_FORK_CURRENT, false, NULL, 0 },
	{ "fork-1", "Fork in Shared Workspace", NULL, NULL,
	  "conversation-fork-worktree", "chat.conversation.fork_worktree",
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_FORK_WORKTREE, false, NULL, 0 },
	{ "fork-2", "Fork in New Workspace", NULL, NULL,
	  "conversation-fork-new", "chat.conversation.fork_new_workspace",
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_FORK_NEW_WORKSPACE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conv_split_submenu[] = {
	{ "split-right", "Split Right", NULL, "Ctrl+\\",
	  "conversation-split-split-right", "chat.conversation.split_right",
	  "parity/reverse/bundles/main.js:20128", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SPLIT_RIGHT, false, NULL, 0 },
	{ "split-down", "Split Down", NULL, NULL,
	  "conversation-split-split-down", "chat.conversation.split_down",
	  "parity/reverse/bundles/main.js:20128", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SPLIT_DOWN, false, NULL, 0 },
	{ "replace-with-new", "Replace with New", NULL, NULL,
	  "conversation-split-replace-with-new", "chat.conversation.replace_new",
	  "parity/reverse/bundles/main.js:20129", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_REPLACE_NEW, false, NULL, 0 },
	{ "remove-from-split", "Remove from Split", NULL, NULL,
	  "conversation-split-remove-from-split", "chat.conversation.remove_split",
	  "parity/reverse/bundles/main.js:20129", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_REMOVE_SPLIT, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_link_open_in_submenu[] = {
	{ "open-in-builtin-browser", "Built-in Browser", NULL, NULL,
	  "link-context-menu-open-in-builtin-browser", "chat.link.open_preview",
	  "parity/reverse/bundles/main.js:7075", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_OPEN_PREVIEW, false, NULL, 0 },
	{ "open-in-new-tab", "New Tab", NULL, NULL,
	  "link-context-menu-open-in-new-tab", "chat.link.open_external",
	  "parity/reverse/bundles/main.js:7076", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_OPEN_EXTERNAL, false, NULL, 0 },
	{ "open-in-new-window", "Open in New Window", NULL, NULL,
	  "open-in-new-window-action", "chat.link.open_new_window",
	  "parity/reverse/bundles/main.js:17495", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_OPEN_NEW_WINDOW, false, NULL, 0 },
	{ "link-context-menu-open-in-separator", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:7078", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "link-context-menu-open-settings", "Settings", "settings", NULL,
	  "link-context-menu-open-settings", "chat.link.open_settings",
	  "parity/reverse/bundles/main.js:7078", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_OPEN_SETTINGS, false, NULL, 0 }
};

/* ---------------- Top-level menu item tables ---------------- */

static const csg_ctx_chat_item_t k_user_message_items[] = {
	{ "copy-message", "Copy Message", "content_copy", "Ctrl+C",
	  "user-message-copy-menu-item", "chat.user_message.copy",
	  "parity/reverse/bundles/main.js:17642", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_COPY, false, NULL, 0 },
	{ "quote-message", "Quote Selection", "format_quote", "Ctrl+L",
	  "user-message-quote-menu-item", "chat.user_message.quote",
	  "parity/reverse/bundles/main.js:13704", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_QUOTE, false, NULL, 0 },
	{ "edit-message", "Edit Message", "edit", "E",
	  "user-message-edit-menu-item", "chat.user_message.edit",
	  "parity/reverse/bundles/main.js:17642", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_EDIT, false, NULL, 0 },
	{ "retry-message", "Retry", "refresh", "R",
	  "user-message-retry-menu-item", "chat.user_message.retry",
	  "parity/reverse/bundles/main.js:17645", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_RETRY, false, NULL, 0 },
	{ "undo-to-here", "Undo to Here", "undo", NULL,
	  "user-message-undo-menu-item", "chat.user_message.undo_to_here",
	  "parity/reverse/bundles/main.js:17643", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_UNDO_TO_HERE, false, NULL, 0 },
	{ "delete-message", "Delete", "delete", NULL,
	  "user-message-delete-menu-item", "chat.user_message.delete",
	  "parity/reverse/bundles/main.js:17645", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_USER_DELETE, true, NULL, 0 },
	{ "user-msg-sep", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:17643", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "message-timestamp", "Sent timestamp", NULL, NULL,
	  "user-message-timestamp-label", NULL,
	  "parity/reverse/bundles/main.js:17643", CSG_CTX_ITEM_LABEL,
	  0, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_agent_message_items[] = {
	{ "copy-agent-message", "Copy", "content_copy", "Ctrl+C",
	  "agent-message-copy-menu-item", "chat.agent_message.copy",
	  "parity/reverse/bundles/main.js:17693", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_COPY, false, NULL, 0 },
	{ "copy-agent-markdown", "Copy as Markdown", "markdown", NULL,
	  "agent-message-copy-markdown-menu-item", "chat.agent_message.copy_markdown",
	  "parity/reverse/bundles/main.js:1782", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_COPY_MARKDOWN, false, NULL, 0 },
	{ "quote-agent-message", "Quote", "format_quote", "Ctrl+L",
	  "agent-message-quote-menu-item", "chat.agent_message.quote",
	  "parity/reverse/bundles/main.js:13704", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_QUOTE, false, NULL, 0 },
	{ "regenerate-response", "Regenerate", "refresh", NULL,
	  "agent-message-regenerate-menu-item", "chat.agent_message.regenerate",
	  "parity/reverse/bundles/main.js:17688", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_REGENERATE, false, NULL, 0 },
	{ "fork-submenu", "Fork", "fork_left", NULL,
	  "agent-message-fork-submenu", NULL,
	  "parity/reverse/bundles/main.js:17694", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_agent_fork_submenu, ARR_LEN(k_agent_fork_submenu) },
	{ "agent-msg-sep", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:17694", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "feedback-good", "Good Response", "thumb_up", NULL,
	  "agent-message-feedback-good", "chat.agent_message.feedback_good",
	  "parity/reverse/bundles/main.js:17694", CSG_CTX_ITEM_CHECKBOX,
	  CSG_CTX_CHAT_EV_AGENT_FEEDBACK_GOOD, false, NULL, 0 },
	{ "feedback-bad", "Bad Response", "thumb_down", NULL,
	  "agent-message-feedback-bad", "chat.agent_message.feedback_bad",
	  "parity/reverse/bundles/main.js:17694", CSG_CTX_ITEM_CHECKBOX,
	  CSG_CTX_CHAT_EV_AGENT_FEEDBACK_BAD, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conversation_row_items[] = {
	{ "inbox-unsnooze", "Wake now", "inbox", NULL,
	  "conversation-unsnooze-menu-item", "chat.conversation.unsnooze",
	  "parity/reverse/bundles/main.js:20140", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_UNSNOOZE, false, NULL, 0 },
	{ "inbox-resolve", "Resolve", "check", "E",
	  "conversation-resolve-menu-item", "chat.conversation.resolve",
	  "parity/reverse/bundles/main.js:20140", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_RESOLVE, false, NULL, 0 },
	{ "inbox-snooze", "Snooze", "schedule", NULL,
	  "conversation-snooze-submenu", NULL,
	  "parity/reverse/bundles/main.js:20140", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_snooze_submenu, ARR_LEN(k_conv_snooze_submenu) },
	{ "mark-read", "Mark Unread", "mark_chat_unread", NULL,
	  "conversation-mark-read-menu-item", "chat.conversation.toggle_read",
	  "parity/reverse/bundles/main.js:20141", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_TOGGLE_READ, false, NULL, 0 },
	{ "conv-sep-1", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "rename", "Rename", "edit", NULL,
	  "conversation-rename-menu-item", "chat.conversation.rename",
	  "parity/reverse/bundles/main.js:20141", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_RENAME, false, NULL, 0 },
	{ "pin", "Pin", "keep", "P",
	  "conversation-pin-menu-item", "chat.conversation.toggle_pin",
	  "parity/reverse/bundles/main.js:20141", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN, false, NULL, 0 },
	{ "pin-workspace", "Pin Entire Project", "keep", NULL,
	  "conversation-pin-workspace-menu-item", "chat.conversation.toggle_pin_workspace",
	  "parity/reverse/bundles/main.js:20141", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN_WS, false, NULL, 0 },
	{ "move-to-group", "Move to Group", "folder", NULL,
	  "conversation-groups-submenu", NULL,
	  "parity/reverse/bundles/main.js:20117", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_group_submenu, ARR_LEN(k_conv_group_submenu) },
	{ "move-to-project", "Move to Project", "cloud", NULL,
	  "conversation-projects-submenu", NULL,
	  "parity/reverse/bundles/main.js:20127", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_project_submenu, ARR_LEN(k_conv_project_submenu) },
	{ "conv-sep-2", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "open-in-new-tab", "Open in New Tab", "open_in_new", NULL,
	  "conversation-open-in-new-tab-menu-item", "chat.conversation.open_new_tab",
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_OPEN_NEW_TAB, false, NULL, 0 },
	{ "copy-link", "Copy Link", "link", NULL,
	  "conversation-copy-link-menu-item", "chat.conversation.copy_link",
	  "parity/reverse/bundles/main.js:20142", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_COPY_LINK, false, NULL, 0 },
	{ "copy", "Copy", "content_copy", NULL,
	  "conversation-copy-submenu", NULL,
	  "parity/reverse/bundles/main.js:20142", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_copy_submenu, ARR_LEN(k_conv_copy_submenu) },
	{ "fork", "Fork", "fork_left", NULL,
	  "conversation-fork-submenu", NULL,
	  "parity/reverse/bundles/main.js:20142", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_fork_submenu, ARR_LEN(k_conv_fork_submenu) },
	{ "split", "Split", "splitscreen_vertical_add", NULL,
	  "conversation-split-submenu", NULL,
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_conv_split_submenu, ARR_LEN(k_conv_split_submenu) },
	{ "share", "Share", "link_2", NULL,
	  "conversation-share-menu-item", "chat.conversation.share",
	  "parity/reverse/bundles/main.js:20143", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_SHARE, false, NULL, 0 },
	{ "view-debug", "View Debug", "bug_report", NULL,
	  "conversation-view-debug-menu-item", "chat.conversation.view_debug",
	  "parity/reverse/bundles/main.js:20142", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_VIEW_DEBUG, false, NULL, 0 },
	{ "conv-sep-3", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "stop", "Stop", "stop_circle", NULL,
	  "conversation-stop-menu-item", "chat.conversation.stop",
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_STOP, false, NULL, 0 },
	{ "archive", "Archive", "archive", "Ctrl+Shift+A",
	  "conversation-archive-menu-item", "chat.conversation.archive",
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_ARCHIVE, false, NULL, 0 },
	{ "delete", "Delete", "delete", NULL,
	  "conversation-delete-menu-item", "chat.conversation.delete",
	  "parity/reverse/bundles/main.js:20145", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_DELETE, true, NULL, 0 },
	{ "conv-sep-4", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20145", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "telemetry", "Telemetry", "visibility", NULL,
	  "conversation-telemetry-menu-item", "chat.conversation.toggle_telemetry",
	  "parity/reverse/bundles/main.js:20145", CSG_CTX_ITEM_CHECKBOX,
	  CSG_CTX_CHAT_EV_CONV_TOGGLE_TELEMETRY, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conversation_archived_items[] = {
	{ "restore", "Restore", "unarchive", NULL,
	  "conversation-restore-menu-item", "chat.conversation.restore",
	  "parity/reverse/bundles/main.js:20139", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_RESTORE, false, NULL, 0 },
	{ "delete", "Delete Permanently", "delete", NULL,
	  "conversation-delete-menu-item", "chat.conversation.delete_permanent",
	  "parity/reverse/bundles/main.js:20139", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_CONV_DELETE_PERMANENT, true, NULL, 0 }
};

static const csg_ctx_chat_item_t k_conversation_group_items[] = {
	{ "sort-label", "Sort By", NULL, NULL,
	  "group-header-sort-label", NULL,
	  "parity/reverse/bundles/main.js:22566", CSG_CTX_ITEM_LABEL,
	  0, false, NULL, 0 },
	{ "sort-last_updated", "Last Updated", NULL, NULL,
	  "group-header-sort-last_updated-item", "chat.group.sort_last_updated",
	  "parity/reverse/bundles/main.js:22561", CSG_CTX_ITEM_RADIO,
	  CSG_CTX_CHAT_EV_GROUP_SORT_UPDATED, false, NULL, 0 },
	{ "sort-last_user_prompt", "Last Prompt", NULL, NULL,
	  "group-header-sort-last_user_prompt-item", "chat.group.sort_last_prompt",
	  "parity/reverse/bundles/main.js:22561", CSG_CTX_ITEM_RADIO,
	  CSG_CTX_CHAT_EV_GROUP_SORT_PROMPT, false, NULL, 0 },
	{ "sort-custom", "Custom Order", NULL, NULL,
	  "group-header-sort-custom-item", "chat.group.sort_custom",
	  "parity/reverse/bundles/main.js:22561", CSG_CTX_ITEM_RADIO,
	  CSG_CTX_CHAT_EV_GROUP_SORT_CUSTOM, false, NULL, 0 },
	{ "sort-sep", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:22566", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "rename", "Rename Group", "edit", NULL,
	  "group-header-rename-item", "chat.group.rename",
	  "parity/reverse/bundles/main.js:22563", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_GROUP_RENAME, false, NULL, 0 },
	{ "move-up", "Move Up", "arrow_upward", NULL,
	  "group-header-move-up-item", "chat.group.move_up",
	  "parity/reverse/bundles/main.js:22563", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_GROUP_MOVE_UP, false, NULL, 0 },
	{ "move-down", "Move Down", "arrow_downward", NULL,
	  "group-header-move-down-item", "chat.group.move_down",
	  "parity/reverse/bundles/main.js:22564", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_GROUP_MOVE_DOWN, false, NULL, 0 },
	{ "delete", "Delete Group", "delete", NULL,
	  "group-header-delete-item", "chat.group.delete",
	  "parity/reverse/bundles/main.js:22564", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_GROUP_DELETE, true, NULL, 0 }
};

static const csg_ctx_chat_item_t k_agent_row_items[] = {
	{ "agent-open", "Open Subagent", "open_in_new", NULL,
	  "agent-row-open-menu-item", "chat.agent.open",
	  "parity/reverse/bundles/main.js:20222", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_OPEN, false, NULL, 0 },
	{ "agent-toggle-children", "Expand / Collapse Children", "unfold_more", NULL,
	  "agent-row-toggle-children-menu-item", "chat.agent.toggle_children",
	  "parity/reverse/bundles/main.js:20222", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_TOGGLE_CHILD, false, NULL, 0 },
	{ "agent-copy-id", "Copy Cascade ID", "content_copy", NULL,
	  "agent-row-copy-id-menu-item", "chat.agent.copy_id",
	  "parity/reverse/bundles/main.js:20131", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_COPY_ID, false, NULL, 0 },
	{ "agent-approve", "Approve", "check_circle", NULL,
	  "agent-row-approve-menu-item", "chat.agent.approve",
	  "parity/reverse/bundles/main.js:17695", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_APPROVE, false, NULL, 0 },
	{ "agent-deny", "Deny", "cancel", NULL,
	  "agent-row-deny-menu-item", "chat.agent.deny",
	  "parity/reverse/bundles/main.js:17695", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_DENY, false, NULL, 0 },
	{ "agent-stop", "Stop Subagent", "stop_circle", NULL,
	  "agent-row-stop-menu-item", "chat.agent.stop",
	  "parity/reverse/bundles/main.js:20144", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_STOP, true, NULL, 0 },
	{ "separator-hide", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20223", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "hide", "Hide from Sidebar", "visibility_off", NULL,
	  "sidebar-agent-context-hide", "chat.agent.hide",
	  "parity/reverse/bundles/main.js:20223", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_HIDE, false, NULL, 0 },
	{ "separator-move", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20223", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "move-up", "Move Up", "arrow_upward", NULL,
	  "sidebar-agent-context-move-up", "chat.agent.move_up",
	  "parity/reverse/bundles/main.js:20224", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_UP, false, NULL, 0 },
	{ "move-down", "Move Down", "arrow_downward", NULL,
	  "sidebar-agent-context-move-down", "chat.agent.move_down",
	  "parity/reverse/bundles/main.js:20224", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_DOWN, false, NULL, 0 },
	{ "separator-delete", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:20224", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "delete", "Delete", "delete", NULL,
	  "sidebar-agent-context-delete", "chat.agent.delete",
	  "parity/reverse/bundles/main.js:20225", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_AGENT_ROW_DELETE, true, NULL, 0 }
};

static const csg_ctx_chat_item_t k_tool_call_items[] = {
	{ "tool-toggle-output", "Expand / Collapse Output", "unfold_more", NULL,
	  "tool-call-toggle-output", "chat.tool.toggle_output",
	  "parity/reverse/bundles/main.js:18545", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_TOGGLE_OUTPUT, false, NULL, 0 },
	{ "tool-copy-command", "Copy Command", "terminal", NULL,
	  "tool-call-copy-command", "chat.tool.copy_command",
	  "parity/reverse/bundles/main.js:18545", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_COPY_COMMAND, false, NULL, 0 },
	{ "tool-copy-name", "Copy Native Tool Name", "content_copy", NULL,
	  "tool-call-copy-name", "chat.tool.copy_name",
	  "parity/reverse/bundles/main.js:18350", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_COPY_NAME, false, NULL, 0 },
	{ "tool-copy-result", "Copy Output", "content_copy", NULL,
	  "tool-call-copy-result", "chat.tool.copy_result",
	  "parity/reverse/bundles/main.js:14499", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_COPY_RESULT, false, NULL, 0 },
	{ "tool-sep-1", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:18350", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "tool-retry", "Retry", "refresh", NULL,
	  "tool-call-retry", "chat.tool.retry",
	  "parity/reverse/bundles/main.js:18350", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_RETRY, false, NULL, 0 },
	{ "tool-view-logs", "View Logs", "description", NULL,
	  "tool-call-view-logs", "chat.tool.view_logs",
	  "parity/reverse/bundles/main.js:18350", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_VIEW_LOGS, false, NULL, 0 },
	{ "tool-sep-2", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:18350", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "tool-approve", "Approve", "check_circle", NULL,
	  "tool-call-approve", "chat.tool.approve",
	  "parity/reverse/bundles/main.js:17695", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_APPROVE, false, NULL, 0 },
	{ "tool-deny", "Deny", "cancel", NULL,
	  "tool-call-deny", "chat.tool.deny",
	  "parity/reverse/bundles/main.js:17695", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_TOOL_DENY, true, NULL, 0 }
};

static const csg_ctx_chat_item_t k_composer_attachment_items[] = {
	{ "attachment-open", "Open in Tab", "open_in_new", NULL,
	  "composer-attachment-open", "chat.attachment.open",
	  "parity/reverse/bundles/main.js:6181", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_ATTACH_OPEN, false, NULL, 0 },
	{ "attachment-copy-path", "Copy Path", "content_copy", NULL,
	  "composer-attachment-copy-path", "chat.attachment.copy_path",
	  "parity/reverse/bundles/main.js:8515", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_ATTACH_COPY_PATH, false, NULL, 0 },
	{ "attachment-copy-name", "Copy Name", "content_copy", NULL,
	  "composer-attachment-copy-name", "chat.attachment.copy_name",
	  "parity/reverse/bundles/main.js:8515", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_ATTACH_COPY_NAME, false, NULL, 0 },
	{ "attachment-quote", "Quote in Composer", "format_quote", NULL,
	  "composer-attachment-quote", "chat.attachment.quote",
	  "parity/reverse/bundles/main.js:13704", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_ATTACH_QUOTE, false, NULL, 0 },
	{ "attachment-sep", NULL, NULL, NULL,
	  NULL, NULL,
	  "parity/reverse/bundles/main.js:8313", CSG_CTX_ITEM_SEPARATOR,
	  0, false, NULL, 0 },
	{ "attachment-remove", "Remove", "delete", NULL,
	  "composer-attachment-remove", "chat.attachment.remove",
	  "parity/reverse/bundles/main.js:8313", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_ATTACH_REMOVE, true, NULL, 0 }
};

static const csg_ctx_chat_item_t k_composer_input_items[] = {
	{ "cut", "Cut", "content_cut", "Ctrl+X",
	  "composer-context-cut", "chat.composer.cut",
	  "parity/reverse/bundles/main.js:8217", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_COMP_CUT, false, NULL, 0 },
	{ "copy", "Copy", "content_copy", "Ctrl+C",
	  "composer-context-copy", "chat.composer.copy",
	  "parity/reverse/bundles/main.js:7253", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_COMP_COPY, false, NULL, 0 },
	{ "paste", "Paste", "content_paste", "Ctrl+V",
	  "composer-context-paste", "chat.composer.paste",
	  "parity/reverse/bundles/main.js:8217", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_COMP_PASTE, false, NULL, 0 },
	{ "select-all", "Select All", "select_all", "Ctrl+A",
	  "composer-context-select-all", "chat.composer.select_all",
	  "parity/reverse/bundles/main.js:8275", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_COMP_SELECT_ALL, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_chat_link_items[] = {
	{ "copy-selection", "Copy", "content_copy", "Ctrl+C",
	  "link-context-menu-copy-selection", "chat.link.copy_selection",
	  "parity/reverse/bundles/main.js:7075", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_COPY_SELECTION, false, NULL, 0 },
	{ "link-context-menu-open-in", "Open In", "open_in_new", NULL,
	  "link-context-menu-open-in", NULL,
	  "parity/reverse/bundles/main.js:7078", CSG_CTX_ITEM_SUBMENU,
	  0, false, k_link_open_in_submenu, ARR_LEN(k_link_open_in_submenu) },
	{ "copy-link", "Copy Link", "link", NULL,
	  "link-context-menu-copy-link", "chat.link.copy_link",
	  "parity/reverse/bundles/main.js:7077", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_LINK_COPY, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_media_item_items[] = {
	{ "open-in-tab", "Open in Tab", "open_in_new", NULL,
	  "media-open-in-tab", "chat.media.open_in_tab",
	  "parity/reverse/bundles/main.js:6181", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_MEDIA_OPEN_TAB, false, NULL, 0 },
	{ "open-in-new-tab", "Open in New Tab", "open_in_new", NULL,
	  "media-open-in-new-tab", "chat.media.open_in_new_tab",
	  "parity/reverse/bundles/main.js:6181", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_MEDIA_OPEN_NEW_TAB, false, NULL, 0 },
	{ "copy-image", "Copy Image", "content_copy", NULL,
	  "media-copy-image", "chat.media.copy_image",
	  "parity/reverse/bundles/main.js:6180", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_MEDIA_COPY_IMAGE, false, NULL, 0 },
	{ "save-image", "Save Image", "download", NULL,
	  "media-save-image", "chat.media.save",
	  "parity/reverse/bundles/main.js:6180", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_MEDIA_SAVE, false, NULL, 0 }
};

static const csg_ctx_chat_item_t k_text_selection_items[] = {
	{ "copy", "Copy", "content_copy", "Ctrl+C",
	  "selection-copy-menu-item", "chat.selection.copy",
	  "parity/reverse/bundles/main.js:7253", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_SEL_COPY, false, NULL, 0 },
	{ "quote-selection", "Quote Selection", "format_quote", NULL,
	  "selection-quote-menu-item", "chat.selection.quote",
	  "parity/reverse/bundles/main.js:13704", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_SEL_QUOTE, false, NULL, 0 },
	{ "add-to-chat", "Add to Chat", "ads_click", "Ctrl+L",
	  "selection-add-to-chat-menu-item", "chat.selection.add_to_chat",
	  "parity/reverse/bundles/main.js:1776", CSG_CTX_ITEM_NORMAL,
	  CSG_CTX_CHAT_EV_SEL_ADD_TO_CHAT, false, NULL, 0 }
};

/* ---------------- Menu registry ---------------- */

static const csg_ctx_chat_menu_t k_ctx_chat_menus[CSG_CTX_CHAT_TARGET_COUNT] = {
	{ CSG_CTX_CHAT_TARGET_USER_MESSAGE, "user_message",
	  "[data-testid=\"user-message\"],[data-testid=\"user-message-bubble\"],.csg-msg-user",
	  "parity/reverse/bundles/main.js:17642",
	  k_user_message_items, ARR_LEN(k_user_message_items) },
	{ CSG_CTX_CHAT_TARGET_AGENT_MESSAGE, "agent_message",
	  "[data-testid=\"agent-response\"],.csg-msg-assistant,.csg-msg-agent",
	  "parity/reverse/bundles/main.js:17693",
	  k_agent_message_items, ARR_LEN(k_agent_message_items) },
	{ CSG_CTX_CHAT_TARGET_CONVERSATION_ROW, "conversation_row",
	  "[data-testid=\"conversation-row-sidebar\"],[data-cascade-id],.csg-conv-row",
	  "parity/reverse/bundles/main.js:20135",
	  k_conversation_row_items, ARR_LEN(k_conversation_row_items) },
	{ CSG_CTX_CHAT_TARGET_CONVERSATION_ROW_ARCHIVED, "conversation_row_archived",
	  "[data-testid=\"conversation-row-sidebar\"][data-archived=\"true\"],.csg-conv-row.is-archived",
	  "parity/reverse/bundles/main.js:20139",
	  k_conversation_archived_items, ARR_LEN(k_conversation_archived_items) },
	{ CSG_CTX_CHAT_TARGET_CONVERSATION_GROUP, "conversation_group",
	  "[data-testid=\"conversation-group-header\"],.csg-conv-group",
	  "parity/reverse/bundles/main.js:22566",
	  k_conversation_group_items, ARR_LEN(k_conversation_group_items) },
	{ CSG_CTX_CHAT_TARGET_AGENT_ROW, "agent_row",
	  "[data-testid=\"subagent-node\"],[data-testid=\"sidebar-agent-row\"],.csg-agent-row",
	  "parity/reverse/bundles/main.js:20223",
	  k_agent_row_items, ARR_LEN(k_agent_row_items) },
	{ CSG_CTX_CHAT_TARGET_TOOL_CALL_CARD, "tool_call_card",
	  "[data-testid=\"tool-call-card\"],.csg-tool-card,.agy-tool-card,.agy-tool-head",
	  "parity/reverse/bundles/main.js:18545",
	  k_tool_call_items, ARR_LEN(k_tool_call_items) },
	{ CSG_CTX_CHAT_TARGET_COMPOSER_ATTACHMENT, "composer_attachment",
	  ".csg-attachment-chip,[data-testid=\"composer-attachment\"],[data-attachment-id]",
	  "parity/reverse/bundles/main.js:8515",
	  k_composer_attachment_items, ARR_LEN(k_composer_attachment_items) },
	{ CSG_CTX_CHAT_TARGET_COMPOSER_INPUT, "composer_input",
	  ".csg-composer-input,[data-testid=\"agent-input-box\"],#antigravity\\.agentSidePanelInputBox,#csg-shell-prompt",
	  "parity/reverse/bundles/main.js:8274",
	  k_composer_input_items, ARR_LEN(k_composer_input_items) },
	{ CSG_CTX_CHAT_TARGET_CHAT_LINK, "chat_link",
	  "a[href],[data-testid=\"artifact-card\"],[data-testid=\"bubble-artifact-card\"],.csg-artifact-card",
	  "parity/reverse/bundles/main.js:7072",
	  k_chat_link_items, ARR_LEN(k_chat_link_items) },
	{ CSG_CTX_CHAT_TARGET_MEDIA_ITEM, "media_item",
	  ".csg-chat-root img,.csg-chat-root video,[data-testid=\"user-message-media-scroll\"] img",
	  "parity/reverse/bundles/main.js:6181",
	  k_media_item_items, ARR_LEN(k_media_item_items) },
	{ CSG_CTX_CHAT_TARGET_TEXT_SELECTION, "text_selection",
	  ".csg-chat-root,[data-quotable=\"true\"]",
	  "parity/reverse/bundles/main.js:7253",
	  k_text_selection_items, ARR_LEN(k_text_selection_items) }
};

/* ---------------- Event binding table (2400..2496) ---------------- */

static const csg_uikit_event_binding_t k_ctx_chat_events[] = {
	{ CSG_CTX_CHAT_EV_USER_COPY,                "click", "chat.user_message.copy" },
	{ CSG_CTX_CHAT_EV_USER_QUOTE,               "click", "chat.user_message.quote" },
	{ CSG_CTX_CHAT_EV_USER_EDIT,                "click", "chat.user_message.edit" },
	{ CSG_CTX_CHAT_EV_USER_RETRY,               "click", "chat.user_message.retry" },
	{ CSG_CTX_CHAT_EV_USER_UNDO_TO_HERE,        "click", "chat.user_message.undo_to_here" },
	{ CSG_CTX_CHAT_EV_USER_DELETE,              "click", "chat.user_message.delete" },
	{ CSG_CTX_CHAT_EV_AGENT_COPY,               "click", "chat.agent_message.copy" },
	{ CSG_CTX_CHAT_EV_AGENT_COPY_MARKDOWN,      "click", "chat.agent_message.copy_markdown" },
	{ CSG_CTX_CHAT_EV_AGENT_QUOTE,              "click", "chat.agent_message.quote" },
	{ CSG_CTX_CHAT_EV_AGENT_REGENERATE,         "click", "chat.agent_message.regenerate" },
	{ CSG_CTX_CHAT_EV_AGENT_FORK_CURRENT,       "click", "chat.agent_message.fork_current" },
	{ CSG_CTX_CHAT_EV_AGENT_FORK_WORKTREE,      "click", "chat.agent_message.fork_worktree" },
	{ CSG_CTX_CHAT_EV_AGENT_FORK_NEW_WORKSPACE, "click", "chat.agent_message.fork_new_workspace" },
	{ CSG_CTX_CHAT_EV_AGENT_FEEDBACK_GOOD,      "click", "chat.agent_message.feedback_good" },
	{ CSG_CTX_CHAT_EV_AGENT_FEEDBACK_BAD,       "click", "chat.agent_message.feedback_bad" },
	{ CSG_CTX_CHAT_EV_CONV_UNSNOOZE,            "click", "chat.conversation.unsnooze" },
	{ CSG_CTX_CHAT_EV_CONV_RESOLVE,             "click", "chat.conversation.resolve" },
	{ CSG_CTX_CHAT_EV_CONV_SNOOZE_1H,           "click", "chat.conversation.snooze_1h" },
	{ CSG_CTX_CHAT_EV_CONV_SNOOZE_3H,           "click", "chat.conversation.snooze_3h" },
	{ CSG_CTX_CHAT_EV_CONV_SNOOZE_TOMORROW,     "click", "chat.conversation.snooze_tomorrow" },
	{ CSG_CTX_CHAT_EV_CONV_SNOOZE_NEXT_WEEK,    "click", "chat.conversation.snooze_next_week" },
	{ CSG_CTX_CHAT_EV_CONV_TOGGLE_READ,         "click", "chat.conversation.toggle_read" },
	{ CSG_CTX_CHAT_EV_CONV_RENAME,              "click", "chat.conversation.rename" },
	{ CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN,          "click", "chat.conversation.toggle_pin" },
	{ CSG_CTX_CHAT_EV_CONV_TOGGLE_PIN_WS,       "click", "chat.conversation.toggle_pin_workspace" },
	{ CSG_CTX_CHAT_EV_CONV_GROUP_NEW,           "click", "chat.conversation.group_new" },
	{ CSG_CTX_CHAT_EV_CONV_GROUP_REMOVE,        "click", "chat.conversation.group_remove" },
	{ CSG_CTX_CHAT_EV_CONV_PROJECT_NEW,         "click", "chat.conversation.project_new" },
	{ CSG_CTX_CHAT_EV_CONV_PROJECT_REMOVE,      "click", "chat.conversation.project_remove" },
	{ CSG_CTX_CHAT_EV_CONV_OPEN_NEW_TAB,        "click", "chat.conversation.open_new_tab" },
	{ CSG_CTX_CHAT_EV_CONV_COPY_LINK,           "click", "chat.conversation.copy_link" },
	{ CSG_CTX_CHAT_EV_CONV_COPY_LINK_SUB,       "click", "chat.conversation.copy_link_sub" },
	{ CSG_CTX_CHAT_EV_CONV_COPY_NAME,           "click", "chat.conversation.copy_name" },
	{ CSG_CTX_CHAT_EV_CONV_COPY_ID,             "click", "chat.conversation.copy_id" },
	{ CSG_CTX_CHAT_EV_CONV_COPY_WORKSPACE,      "click", "chat.conversation.copy_workspace" },
	{ CSG_CTX_CHAT_EV_CONV_FORK_CURRENT,        "click", "chat.conversation.fork_current" },
	{ CSG_CTX_CHAT_EV_CONV_FORK_WORKTREE,       "click", "chat.conversation.fork_worktree" },
	{ CSG_CTX_CHAT_EV_CONV_FORK_NEW_WORKSPACE,  "click", "chat.conversation.fork_new_workspace" },
	{ CSG_CTX_CHAT_EV_CONV_SPLIT_RIGHT,         "click", "chat.conversation.split_right" },
	{ CSG_CTX_CHAT_EV_CONV_SPLIT_DOWN,          "click", "chat.conversation.split_down" },
	{ CSG_CTX_CHAT_EV_CONV_REPLACE_NEW,         "click", "chat.conversation.replace_new" },
	{ CSG_CTX_CHAT_EV_CONV_REMOVE_SPLIT,        "click", "chat.conversation.remove_split" },
	{ CSG_CTX_CHAT_EV_CONV_SHARE,               "click", "chat.conversation.share" },
	{ CSG_CTX_CHAT_EV_CONV_VIEW_DEBUG,          "click", "chat.conversation.view_debug" },
	{ CSG_CTX_CHAT_EV_CONV_STOP,                "click", "chat.conversation.stop" },
	{ CSG_CTX_CHAT_EV_CONV_ARCHIVE,             "click", "chat.conversation.archive" },
	{ CSG_CTX_CHAT_EV_CONV_DELETE,              "click", "chat.conversation.delete" },
	{ CSG_CTX_CHAT_EV_CONV_TOGGLE_TELEMETRY,    "click", "chat.conversation.toggle_telemetry" },
	{ CSG_CTX_CHAT_EV_CONV_RESTORE,             "click", "chat.conversation.restore" },
	{ CSG_CTX_CHAT_EV_CONV_DELETE_PERMANENT,    "click", "chat.conversation.delete_permanent" },
	{ CSG_CTX_CHAT_EV_GROUP_SORT_UPDATED,       "click", "chat.group.sort_last_updated" },
	{ CSG_CTX_CHAT_EV_GROUP_SORT_PROMPT,        "click", "chat.group.sort_last_prompt" },
	{ CSG_CTX_CHAT_EV_GROUP_SORT_CUSTOM,        "click", "chat.group.sort_custom" },
	{ CSG_CTX_CHAT_EV_GROUP_RENAME,             "click", "chat.group.rename" },
	{ CSG_CTX_CHAT_EV_GROUP_MOVE_UP,            "click", "chat.group.move_up" },
	{ CSG_CTX_CHAT_EV_GROUP_MOVE_DOWN,          "click", "chat.group.move_down" },
	{ CSG_CTX_CHAT_EV_GROUP_DELETE,             "click", "chat.group.delete" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_OPEN,           "click", "chat.agent.open" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_TOGGLE_CHILD,   "click", "chat.agent.toggle_children" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_COPY_ID,        "click", "chat.agent.copy_id" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_APPROVE,        "click", "chat.agent.approve" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_DENY,           "click", "chat.agent.deny" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_STOP,           "click", "chat.agent.stop" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_HIDE,           "click", "chat.agent.hide" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_UP,        "click", "chat.agent.move_up" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_MOVE_DOWN,      "click", "chat.agent.move_down" },
	{ CSG_CTX_CHAT_EV_AGENT_ROW_DELETE,         "click", "chat.agent.delete" },
	{ CSG_CTX_CHAT_EV_TOOL_TOGGLE_OUTPUT,       "click", "chat.tool.toggle_output" },
	{ CSG_CTX_CHAT_EV_TOOL_COPY_COMMAND,        "click", "chat.tool.copy_command" },
	{ CSG_CTX_CHAT_EV_TOOL_COPY_NAME,           "click", "chat.tool.copy_name" },
	{ CSG_CTX_CHAT_EV_TOOL_COPY_RESULT,         "click", "chat.tool.copy_result" },
	{ CSG_CTX_CHAT_EV_TOOL_RETRY,               "click", "chat.tool.retry" },
	{ CSG_CTX_CHAT_EV_TOOL_VIEW_LOGS,           "click", "chat.tool.view_logs" },
	{ CSG_CTX_CHAT_EV_TOOL_APPROVE,             "click", "chat.tool.approve" },
	{ CSG_CTX_CHAT_EV_TOOL_DENY,                "click", "chat.tool.deny" },
	{ CSG_CTX_CHAT_EV_ATTACH_OPEN,              "click", "chat.attachment.open" },
	{ CSG_CTX_CHAT_EV_ATTACH_COPY_PATH,         "click", "chat.attachment.copy_path" },
	{ CSG_CTX_CHAT_EV_ATTACH_COPY_NAME,         "click", "chat.attachment.copy_name" },
	{ CSG_CTX_CHAT_EV_ATTACH_QUOTE,             "click", "chat.attachment.quote" },
	{ CSG_CTX_CHAT_EV_ATTACH_REMOVE,            "click", "chat.attachment.remove" },
	{ CSG_CTX_CHAT_EV_COMP_CUT,                 "click", "chat.composer.cut" },
	{ CSG_CTX_CHAT_EV_COMP_COPY,                "click", "chat.composer.copy" },
	{ CSG_CTX_CHAT_EV_COMP_PASTE,               "click", "chat.composer.paste" },
	{ CSG_CTX_CHAT_EV_COMP_SELECT_ALL,          "click", "chat.composer.select_all" },
	{ CSG_CTX_CHAT_EV_LINK_COPY_SELECTION,      "click", "chat.link.copy_selection" },
	{ CSG_CTX_CHAT_EV_LINK_OPEN_PREVIEW,        "click", "chat.link.open_preview" },
	{ CSG_CTX_CHAT_EV_LINK_OPEN_EXTERNAL,       "click", "chat.link.open_external" },
	{ CSG_CTX_CHAT_EV_LINK_OPEN_NEW_WINDOW,     "click", "chat.link.open_new_window" },
	{ CSG_CTX_CHAT_EV_LINK_OPEN_SETTINGS,       "click", "chat.link.open_settings" },
	{ CSG_CTX_CHAT_EV_LINK_COPY,                "click", "chat.link.copy_link" },
	{ CSG_CTX_CHAT_EV_MEDIA_OPEN_TAB,           "click", "chat.media.open_in_tab" },
	{ CSG_CTX_CHAT_EV_MEDIA_OPEN_NEW_TAB,       "click", "chat.media.open_in_new_tab" },
	{ CSG_CTX_CHAT_EV_MEDIA_COPY_IMAGE,         "click", "chat.media.copy_image" },
	{ CSG_CTX_CHAT_EV_MEDIA_SAVE,               "click", "chat.media.save" },
	{ CSG_CTX_CHAT_EV_SEL_COPY,                 "click", "chat.selection.copy" },
	{ CSG_CTX_CHAT_EV_SEL_QUOTE,                "click", "chat.selection.quote" },
	{ CSG_CTX_CHAT_EV_SEL_ADD_TO_CHAT,          "click", "chat.selection.add_to_chat" }
};

/*
 * Static VDOM surface nodes for the ctx-chat overlay portal (<= 128 nodes).
 * Anchored to the captured overlay geometry (main.js:6137-6142,
 * parity/dom/menus/diffs/09_composer_plus_menu.json min-w 160px, pad 4px).
 * Exact 1:1 twin of CTX_CHAT_SURFACE_DESC in web/ui/ports/ctx-chat/ctx_chat_menus.js.
 */
static const csg_uikit_node_t k_ctx_chat_nodes[] = {
	/* Portal root + primary menu shell + submenu shell */
	{ 1300,    0, "div",    "csg-ctx-chat-portal",
	  "csg-ctx-chat-portal fixed inset-0 pointer-events-none z-50",
	  NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ 1301, 1300, "div",    "csg-ctx-chat-menu",
	  "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1",
	  NULL, 662.0f, 320.0f, 210.0f, 232.0f, 0, 0 },
	{ 1302, 1300, "div",    "csg-ctx-chat-submenu",
	  "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md p-1",
	  NULL, 876.0f, 348.0f, 210.0f, 120.0f, 0, 0 },

	/* Representative mounted menu items covering all 12 targets */
	{ 1310, 1301, "button", "ctx-user-copy",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Copy Message", 666.0f, 324.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_COPY, CTX_CHAT_EV_CLICK_MASK },
	{ 1311, 1301, "button", "ctx-user-quote",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Quote Selection", 666.0f, 353.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_QUOTE, CTX_CHAT_EV_CLICK_MASK },
	{ 1312, 1301, "button", "ctx-user-edit",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Edit Message", 666.0f, 382.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_EDIT, CTX_CHAT_EV_CLICK_MASK },
	{ 1313, 1301, "button", "ctx-user-retry",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Retry", 666.0f, 411.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_RETRY, CTX_CHAT_EV_CLICK_MASK },
	{ 1314, 1301, "button", "ctx-user-undo",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Undo to Here", 666.0f, 440.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_UNDO_TO_HERE, CTX_CHAT_EV_CLICK_MASK },
	{ 1315, 1301, "button", "ctx-user-delete",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error",
	  "Delete", 666.0f, 469.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_USER_DELETE, CTX_CHAT_EV_CLICK_MASK },
	{ 1316, 1301, "div",    "ctx-sep-primary",
	  "h-px my-1 bg-border -mx-1",
	  NULL, 662.0f, 501.0f, 210.0f, 1.0f, 0, 0 },
	{ 1317, 1301, "button", "ctx-agent-regenerate",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Regenerate", 666.0f, 506.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_AGENT_REGENERATE, CTX_CHAT_EV_CLICK_MASK },
	{ 1318, 1301, "button", "ctx-conv-rename",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Rename", 666.0f, 535.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_CONV_RENAME, CTX_CHAT_EV_CLICK_MASK },
	{ 1319, 1301, "button", "ctx-conv-archive",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Archive", 666.0f, 564.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_CONV_ARCHIVE, CTX_CHAT_EV_CLICK_MASK },
	{ 1320, 1301, "button", "ctx-conv-delete",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error",
	  "Delete", 666.0f, 593.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_CONV_DELETE, CTX_CHAT_EV_CLICK_MASK },
	{ 1321, 1301, "button", "ctx-agent-row-stop",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error",
	  "Stop Subagent", 666.0f, 622.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_AGENT_ROW_STOP, CTX_CHAT_EV_CLICK_MASK },
	{ 1322, 1301, "button", "ctx-tool-copy-command",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Copy Command", 666.0f, 651.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_TOOL_COPY_COMMAND, CTX_CHAT_EV_CLICK_MASK },
	{ 1323, 1301, "button", "ctx-attach-remove",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact text-error",
	  "Remove", 666.0f, 680.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_ATTACH_REMOVE, CTX_CHAT_EV_CLICK_MASK },
	{ 1324, 1301, "button", "ctx-comp-paste",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Paste", 666.0f, 709.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_COMP_PASTE, CTX_CHAT_EV_CLICK_MASK },
	{ 1325, 1301, "button", "ctx-link-copy",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Copy Link", 666.0f, 738.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_LINK_COPY, CTX_CHAT_EV_CLICK_MASK },
	{ 1326, 1301, "button", "ctx-media-save",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Save Image", 666.0f, 767.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_MEDIA_SAVE, CTX_CHAT_EV_CLICK_MASK },
	{ 1327, 1301, "button", "ctx-sel-add-to-chat",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Add to Chat", 666.0f, 796.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_SEL_ADD_TO_CHAT, CTX_CHAT_EV_CLICK_MASK },

	/* Submenu mounted nodes (Fork / Snooze / Split / Open In) */
	{ 1330, 1302, "button", "ctx-sub-fork-current",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Fork in Current Workspace", 880.0f, 352.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_AGENT_FORK_CURRENT, CTX_CHAT_EV_CLICK_MASK },
	{ 1331, 1302, "button", "ctx-sub-fork-worktree",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Fork in Shared Workspace", 880.0f, 381.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_AGENT_FORK_WORKTREE, CTX_CHAT_EV_CLICK_MASK },
	{ 1332, 1302, "button", "ctx-sub-fork-new",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Fork in New Workspace", 880.0f, 410.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_AGENT_FORK_NEW_WORKSPACE, CTX_CHAT_EV_CLICK_MASK },
	{ 1333, 1302, "button", "ctx-sub-split-right",
	  "agy-overlay-item w-full px-2 py-1 text-left text-compact",
	  "Split Right", 880.0f, 439.0f, 202.0f, 28.0f,
	  CSG_CTX_CHAT_EV_CONV_SPLIT_RIGHT, CTX_CHAT_EV_CLICK_MASK }
};

static const csg_uikit_surface_t k_ctx_chat_surface = {
	"ctx-chat",
	k_ctx_chat_nodes,
	ARR_LEN(k_ctx_chat_nodes),
	k_ctx_chat_tokens,
	ARR_LEN(k_ctx_chat_tokens),
	k_ctx_chat_events,
	ARR_LEN(k_ctx_chat_events)
};

const csg_uikit_surface_t *csg_uikit_ctx_chat_surface(void) {
	return &k_ctx_chat_surface;
}

const csg_ctx_chat_menu_t *csg_ctx_chat_menu_for_target(csg_ctx_chat_target_t target) {
	if ((unsigned)target >= (unsigned)CSG_CTX_CHAT_TARGET_COUNT) {
		return NULL;
	}
	return &k_ctx_chat_menus[target];
}

const csg_ctx_chat_menu_t *csg_ctx_chat_menu_by_name(const char *name) {
	if (!name) {
		return NULL;
	}
	for (size_t i = 0; i < ARR_LEN(k_ctx_chat_menus); i++) {
		if (strcmp(k_ctx_chat_menus[i].name, name) == 0) {
			return &k_ctx_chat_menus[i];
		}
	}
	return NULL;
}

size_t csg_ctx_chat_menu_count(void) {
	return ARR_LEN(k_ctx_chat_menus);
}

static bool dispatch_item_list(csg_ctx_chat_target_t target,
                               const csg_ctx_chat_item_t *items,
                               size_t count,
                               uint16_t event_id,
                               csg_ctx_chat_dispatch_result_t *out) {
	for (size_t i = 0; i < count; i++) {
		const csg_ctx_chat_item_t *it = &items[i];
		if (it->kind == CSG_CTX_ITEM_SUBMENU && it->submenu_items && it->submenu_count > 0) {
			if (dispatch_item_list(target, it->submenu_items, it->submenu_count, event_id, out)) {
				return true;
			}
		} else if (it->event_id == event_id && it->action != NULL) {
			if (out) {
				out->handled    = true;
				out->event_id   = it->event_id;
				out->target     = target;
				out->item_id    = it->id;
				out->action     = it->action;
				out->ref_anchor = it->ref_anchor;
			}
			return true;
		}
	}
	return false;
}

bool csg_ctx_chat_dispatch(uint16_t event_id, csg_ctx_chat_dispatch_result_t *out) {
	if (out) {
		memset(out, 0, sizeof(*out));
	}
	if (event_id < CSG_CTX_CHAT_EV_FIRST || event_id > CSG_CTX_CHAT_EV_LAST) {
		return false;
	}
	for (size_t m = 0; m < ARR_LEN(k_ctx_chat_menus); m++) {
		const csg_ctx_chat_menu_t *menu = &k_ctx_chat_menus[m];
		if (dispatch_item_list(menu->target, menu->items, menu->item_count, event_id, out)) {
			return true;
		}
	}
	return false;
}

static size_t count_actionable_list(const csg_ctx_chat_item_t *items, size_t count) {
	size_t n = 0;
	for (size_t i = 0; i < count; i++) {
		const csg_ctx_chat_item_t *it = &items[i];
		if (it->kind == CSG_CTX_ITEM_SUBMENU && it->submenu_items && it->submenu_count > 0) {
			n += count_actionable_list(it->submenu_items, it->submenu_count);
		} else if (it->kind != CSG_CTX_ITEM_SEPARATOR &&
		           it->kind != CSG_CTX_ITEM_LABEL &&
		           it->action != NULL &&
		           it->event_id != 0) {
			n++;
		}
	}
	return n;
}

size_t csg_ctx_chat_actionable_item_count(void) {
	size_t total = 0;
	for (size_t m = 0; m < ARR_LEN(k_ctx_chat_menus); m++) {
		total += count_actionable_list(k_ctx_chat_menus[m].items, k_ctx_chat_menus[m].item_count);
	}
	return total;
}
