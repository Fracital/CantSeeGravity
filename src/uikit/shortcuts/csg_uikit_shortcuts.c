#include "uikit/shortcuts/csg_uikit_shortcuts.h"

#include <ctype.h>
#include <string.h>

/*
 * Static-const Command Palette (FastPick) surface nodes.
 * Rects grounded in parity/dom/menus/07_search_modal.json (viewport 1829x983):
 *   - dialog:  x=595, y=246, w=640, h=531
 *   - listbox: x=596, y=284, w=638, h=492
 */
static const csg_uikit_node_t g_shortcuts_nodes[] = {
	{ CSG_SHORTCUTS_NODE_BACKDROP, 0, "div", "csg-fastpick-backdrop", "agy-fastpick-backdrop", "", 0.0f, 0.0f, CSG_SHORTCUTS_VIEWPORT_W, CSG_SHORTCUTS_VIEWPORT_H, CSG_SHORTCUTS_EV_BACKDROP_CLOSE, CSG_SHORTCUTS_EVMASK_CLICK | CSG_SHORTCUTS_EVMASK_KEYDOWN },
	{ CSG_SHORTCUTS_NODE_DIALOG, CSG_SHORTCUTS_NODE_BACKDROP, "div", "csg-fastpick-dialog", "agy-fastpick-dialog outline-none", "", CSG_PALETTE_DIALOG_X, CSG_PALETTE_DIALOG_Y, CSG_PALETTE_DIALOG_W, CSG_PALETTE_DIALOG_H, 0, 0 },
	{ CSG_SHORTCUTS_NODE_FASTPICK, CSG_SHORTCUTS_NODE_DIALOG, "div", "csg-fastpick", "agy-fastpick surface-glass bg-muted rounded-xl border border-border", "", CSG_PALETTE_DIALOG_X, CSG_PALETTE_DIALOG_Y, CSG_PALETTE_DIALOG_W, CSG_PALETTE_DIALOG_H, 0, 0 },
	{ CSG_SHORTCUTS_NODE_HEADER, CSG_SHORTCUTS_NODE_FASTPICK, "div", "csg-fastpick-header", "agy-fastpick-header flex items-center w-full h-9 p-1", "", 596.0f, 247.0f, 638.0f, 36.0f, 0, 0 },
	{ CSG_SHORTCUTS_NODE_PREFIX_BTN, CSG_SHORTCUTS_NODE_HEADER, "button", "csg-fastpick-prefix", "agy-fastpick-prefix-btn", "Conversations", 599.5f, 250.75f, 119.59f, 28.0f, CSG_SHORTCUTS_EV_PREFIX_TOGGLE, CSG_SHORTCUTS_EVMASK_CLICK },
	{ CSG_SHORTCUTS_NODE_INPUT_WRAP, CSG_SHORTCUTS_NODE_HEADER, "div", "csg-fastpick-input-wrap", "agy-fastpick-input-wrap relative flex items-center w-full", "", 723.09f, 254.95f, 474.41f, 19.59f, 0, 0 },
	{ CSG_SHORTCUTS_NODE_INPUT, CSG_SHORTCUTS_NODE_INPUT_WRAP, "input", "csg-fastpick-input", "agy-fastpick-input w-full bg-transparent text-foreground border-none outline-none px-2 py-0", "", 723.09f, 254.95f, 474.41f, 19.59f, CSG_SHORTCUTS_EV_PALETTE_INPUT, CSG_SHORTCUTS_EVMASK_INPUT | CSG_SHORTCUTS_EVMASK_KEYDOWN | CSG_SHORTCUTS_EVMASK_SUBMIT },
	{ CSG_SHORTCUTS_NODE_FILTER_BTN, CSG_SHORTCUTS_NODE_HEADER, "button", "csg-fastpick-filter", "agy-fastpick-filter-btn", "", 1201.5f, 250.75f, 28.0f, 28.0f, CSG_SHORTCUTS_EV_FILTER_TOGGLE, CSG_SHORTCUTS_EVMASK_CLICK },
	{ CSG_SHORTCUTS_NODE_BODY, CSG_SHORTCUTS_NODE_FASTPICK, "div", "csg-fastpick-body", "agy-fastpick-body border-t border-border h-fit rounded-b-xl overflow-hidden", "", CSG_PALETTE_LISTBOX_X, CSG_PALETTE_LISTBOX_Y, CSG_PALETTE_LISTBOX_W, CSG_PALETTE_LISTBOX_H, 0, 0 },
	{ CSG_SHORTCUTS_NODE_LISTBOX, CSG_SHORTCUTS_NODE_BODY, "div", "csg-fastpick-listbox", "agy-fastpick-listbox flex flex-col gap-1 overflow-y-auto max-h-[50vh] p-1", "", CSG_PALETTE_LISTBOX_X, CSG_PALETTE_LISTBOX_Y, CSG_PALETTE_LISTBOX_W, CSG_PALETTE_LISTBOX_H, CSG_SHORTCUTS_EV_LISTBOX_ACTIVATE, CSG_SHORTCUTS_EVMASK_CLICK | CSG_SHORTCUTS_EVMASK_KEYDOWN },
	{ CSG_SHORTCUTS_NODE_GROUP_PRIMARY, CSG_SHORTCUTS_NODE_LISTBOX, "div", "csg-fastpick-group-0", "agy-fastpick-group flex flex-col gap-0.5", "", 599.5f, 287.75f, 630.0f, 471.14f, 0, 0 },
	{ CSG_SHORTCUTS_NODE_SHOW_MORE, CSG_SHORTCUTS_NODE_GROUP_PRIMARY, "div", "csg-fastpick-show-more", "agy-fastpick-show-more text-muted-foreground px-2.5 py-1.5 cursor-pointer rounded", "Show more...", 599.5f, 729.75f, 630.0f, 29.14f, CSG_SHORTCUTS_EV_GROUP_EXPAND, CSG_SHORTCUTS_EVMASK_CLICK },
	{ CSG_SHORTCUTS_NODE_EMPTY_STATE, CSG_SHORTCUTS_NODE_LISTBOX, "div", "csg-fastpick-empty", "agy-fastpick-empty flex items-center justify-center p-3", "No results found", 600.0f, 288.0f, 630.0f, 40.0f, 0, 0 },
	{ CSG_SHORTCUTS_NODE_OVERLAY_ROOT, 0, "div", "csg-shortcuts-overlay", "agy-shortcuts-overlay", "", 0.0f, 0.0f, CSG_SHORTCUTS_VIEWPORT_W, CSG_SHORTCUTS_VIEWPORT_H, CSG_SHORTCUTS_EV_OVERLAY_CLOSE, CSG_SHORTCUTS_EVMASK_CLICK | CSG_SHORTCUTS_EVMASK_KEYDOWN },
	{ CSG_SHORTCUTS_NODE_OVERLAY_MODAL, CSG_SHORTCUTS_NODE_OVERLAY_ROOT, "div", "csg-shortcuts-modal", "agy-shortcuts-modal surface-glass", "Keyboard Shortcuts", 562.5f, 108.0f, 704.0f, 766.0f, 0, 0 },
	{ CSG_SHORTCUTS_NODE_OVERLAY_CLOSE, CSG_SHORTCUTS_NODE_OVERLAY_MODAL, "button", "csg-shortcuts-close", "agy-shortcut-keycap", "Esc", 1207.06f, 121.13f, 42.44f, 30.0f, CSG_SHORTCUTS_EV_OVERLAY_CLOSE, CSG_SHORTCUTS_EVMASK_CLICK }
};

static const csg_uikit_token_t g_shortcuts_tokens[] = {
	{ "--background", "#070708" },
	{ "--shell", "#111114" },
	{ "--card", "#131317" },
	{ "--glass", "#131317" },
	{ "--glass-border", "rgb(255 255 255 / 0.085)" },
	{ "--glass-highlight", "rgb(255 255 255 / 0.085)" },
	{ "--border", "rgb(255 255 255 / 0.06)" },
	{ "--muted", "rgb(255 255 255 / 0.042)" },
	{ "--secondary", "rgb(255 255 255 / 0.075)" },
	{ "--sidebar-secondary", "rgb(255 255 255 / 0.09)" },
	{ "--foreground", "#FFFFFF" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted-foreground", "#87888F" },
	{ "--placeholder", "#636470" },
	{ "--primary", "#2F71E3" },
	{ "--font-weight-normal", "400" },
	{ "--font-weight-medium", "500" },
	{ "--text-xs", "calc(0.6875rem * var(--app-font-scale, 1) + var(--app-mobile-font-offset, 0rem))" },
	{ "--text-sm", "calc(0.75rem * var(--app-font-scale, 1) + var(--app-mobile-font-offset, 0rem))" },
	{ "--text-base", "calc(0.875rem * var(--app-font-scale, 1) + var(--app-mobile-font-offset, 0rem))" }
};

/*
 * Static-const event bindings: 9 palette DOM events + all 105 reference actions.
 */
static const csg_uikit_event_binding_t g_shortcuts_events[] = {
	{ CSG_SHORTCUTS_EV_BACKDROP_CLOSE, "click", "palette.close" },
	{ CSG_SHORTCUTS_EV_PREFIX_TOGGLE, "click", "palette.togglePrefixMenu" },
	{ CSG_SHORTCUTS_EV_PALETTE_INPUT, "input", "palette.updateQuery" },
	{ CSG_SHORTCUTS_EV_PALETTE_KEYDOWN, "keydown", "palette.navigate" },
	{ CSG_SHORTCUTS_EV_PALETTE_SUBMIT, "submit", "palette.executeSelected" },
	{ CSG_SHORTCUTS_EV_FILTER_TOGGLE, "click", "palette.toggleSortFilter" },
	{ CSG_SHORTCUTS_EV_LISTBOX_ACTIVATE, "click", "palette.executeSelected" },
	{ CSG_SHORTCUTS_EV_GROUP_EXPAND, "click", "palette.expandGroup" },
	{ CSG_SHORTCUTS_EV_OVERLAY_CLOSE, "click", "overlay.closeShortcuts" },
	{ 6010u, "keydown", "acceptAgentStep" },
	{ 6011u, "keydown", "rejectAgentStep" },
	{ 6012u, "keydown", "toggleModelSelector" },
	{ 6013u, "keydown", "startVoiceRecording" },
	{ 6014u, "keydown", "stopVoiceRecording" },
	{ 6015u, "keydown", "toggleVoiceRecording" },
	{ 6016u, "keydown", "toggleVoiceMute" },
	{ 6017u, "keydown", "toggleVoiceAgentMute" },
	{ 6018u, "keydown", "toggleBottomPane" },
	{ 6019u, "keydown", "toggleFileWordWrap" },
	{ 6020u, "keydown", "toggleProjectSelector" },
	{ 6021u, "keydown", "toggleEnvironmentSelector" },
	{ 6022u, "keydown", "toggleAuxPane" },
	{ 6023u, "keydown", "toggleMaximizeAuxPane" },
	{ 6024u, "keydown", "toggleOverviewPanel" },
	{ 6025u, "keydown", "openNewConversation" },
	{ 6026u, "keydown", "openNewWindow" },
	{ 6027u, "keydown", "closeTab" },
	{ 6028u, "keydown", "settings.open" },
	{ 6029u, "keydown", "settings.search" },
	{ 6030u, "keydown", "createSplitTerminal" },
	{ 6031u, "keydown", "splitConvoVertical" },
	{ 6032u, "keydown", "splitConvoHorizontal" },
	{ 6033u, "click", "equalizeSplitPanes" },
	{ 6034u, "keydown", "openNewTerminalTab" },
	{ 6035u, "keydown", "openNewAuxTab" },
	{ 6036u, "keydown", "reopenClosedAuxTab" },
	{ 6037u, "keydown", "openCommandPalette" },
	{ 6038u, "keydown", "openCommandPaletteWithPrefix" },
	{ 6039u, "keydown", "openConvoPicker" },
	{ 6040u, "keydown", "openConvoPickerV2" },
	{ 6041u, "keydown", "openWorkspaceSelector" },
	{ 6042u, "keydown", "openInCider" },
	{ 6043u, "click", "mentionSelection" },
	{ 6044u, "keydown", "insertMentionSelection" },
	{ 6045u, "keydown", "insertQuoteSelection" },
	{ 6046u, "keydown", "insertSideQuestionSelection" },
	{ 6047u, "keydown", "insertCodeSearchSelection" },
	{ 6048u, "keydown", "artifactStartComment" },
	{ 6049u, "keydown", "focusInput" },
	{ 6050u, "click", "zoomIn" },
	{ 6051u, "click", "zoomOut" },
	{ 6052u, "click", "zoomReset" },
	{ 6053u, "keydown", "findInPane" },
	{ 6054u, "keydown", "goBack" },
	{ 6055u, "keydown", "goForward" },
	{ 6056u, "keydown", "codeSearch" },
	{ 6057u, "click", "openScheduledTasks" },
	{ 6058u, "keydown", "conversation.selectNext" },
	{ 6059u, "keydown", "conversation.selectPrevious" },
	{ 6060u, "keydown", "sidebar.selectItem1" },
	{ 6061u, "keydown", "sidebar.selectItem2" },
	{ 6062u, "keydown", "sidebar.selectItem3" },
	{ 6063u, "keydown", "sidebar.selectItem4" },
	{ 6064u, "keydown", "sidebar.selectItem5" },
	{ 6065u, "keydown", "sidebar.selectItem6" },
	{ 6066u, "keydown", "sidebar.selectItem7" },
	{ 6067u, "keydown", "sidebar.selectItem8" },
	{ 6068u, "keydown", "sidebar.selectItem9" },
	{ 6069u, "keydown", "conversation.moveUp" },
	{ 6070u, "keydown", "conversation.moveDown" },
	{ 6071u, "keydown", "openShortcutsOverlay" },
	{ 6072u, "keydown", "terminal.sendSelectionToAgent" },
	{ 6073u, "click", "refreshGcert" },
	{ 6074u, "keydown", "sidebar.toggleSidebar" },
	{ 6075u, "click", "sidebar.feedback" },
	{ 6076u, "click", "conversationView.copyConversationMarkdown" },
	{ 6077u, "keydown", "conversationView.archiveConversation" },
	{ 6078u, "keydown", "conversationView.pinConversation" },
	{ 6079u, "keydown", "conversationView.unpinConversation" },
	{ 6080u, "keydown", "conversationView.resolveConversation" },
	{ 6081u, "keydown", "conversationView.findInConversation" },
	{ 6082u, "click", "conversations.markAllAsRead" },
	{ 6083u, "click", "conversationView.markAsRead" },
	{ 6084u, "click", "conversationView.markAsUnread" },
	{ 6085u, "click", "conversationView.renameConversation" },
	{ 6086u, "click", "conversationView.moveToNewGroup" },
	{ 6087u, "click", "conversationView.removeFromGroup" },
	{ 6088u, "click", "conversationView.openTrajectoryDebugView" },
	{ 6089u, "click", "conversationView.copyConversationId" },
	{ 6090u, "click", "conversationView.copyTrajectoryId" },
	{ 6091u, "keydown", "conversationView.jumpToPreviousTurn" },
	{ 6092u, "keydown", "conversationView.jumpToNextTurn" },
	{ 6093u, "click", "downloadDiagnostics" },
	{ 6094u, "click", "toggleTheme" },
	{ 6095u, "click", "sshRemote.connectToHost" },
	{ 6096u, "click", "sshRemote.stopServer" },
	{ 6097u, "click", "sshRemote.switchToThisComputer" },
	{ 6098u, "keydown", "auxPane.selectPreviousTab" },
	{ 6099u, "keydown", "auxPane.selectNextTab" },
	{ 6100u, "click", "sidebar.collapseAllFolders" },
	{ 6101u, "click", "sidebar.expandAllFolders" },
	{ 6102u, "keydown", "selectAllInView" },
	{ 6103u, "keydown", "terminalSelectAll" },
	{ 6104u, "keydown", "cancelInvocation" },
	{ 6105u, "click", "submitPrompt" },
	{ 6106u, "keydown", "proceedPlanArtifact" },
	{ 6107u, "keydown", "electron.toggleDevTools" },
	{ 6108u, "keydown", "electron.zoomReset" },
	{ 6109u, "keydown", "electron.zoomIn" },
	{ 6110u, "keydown", "electron.zoomOut" },
	{ 6111u, "keydown", "composer.sendMessage" },
	{ 6112u, "keydown", "composer.insertNewline" },
	{ 6113u, "keydown", "palette.navigate" },
	{ 6114u, "keydown", "computerUse.stopAll" }
};

/*
 * Complete static-const keybinding table: all 105 reference actions (96 jra + 9 extra)
 * expanded across every alternate key combo (Win/Linux + macOS).
 */
static const csg_shortcut_binding_t g_shortcut_bindings[] = {
	{ "acceptAgentStep", "Accept Step", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT, "enter", "Alt+Enter", CSG_MOD_ALT, "enter", "Opt+Enter", false, false, "action:acceptAgentStep", 6010u },
	{ "rejectAgentStep", "Reject Step", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT | CSG_MOD_SHIFT, "backspace", "Alt+Shift+Backspace", CSG_MOD_ALT | CSG_MOD_SHIFT, "backspace", "Opt+Shift+Backspace", false, false, "action:rejectAgentStep", 6011u },
	{ "toggleModelSelector", "Toggle Model Selector", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "/", "Ctrl+/", CSG_MOD_META, "/", "Cmd+/", false, false, "action:toggleModelSelector", 6012u },
	{ "startVoiceRecording", "Start Voice Recording", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "m", "Ctrl+M", CSG_MOD_CTRL, "m", "Ctrl+M", false, false, "action:startVoiceRecording", 6013u },
	{ "stopVoiceRecording", "Stop Voice Recording", "other", CSG_SCOPE_COMPOSER, CSG_MOD_NONE, "m", "M", CSG_MOD_NONE, "m", "M", false, false, "action:stopVoiceRecording", 6014u },
	{ "toggleVoiceRecording", "Toggle Voice Recording", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "m", "Ctrl+M", CSG_MOD_CTRL, "m", "Ctrl+M", false, false, "action:toggleVoiceRecording", 6015u },
	{ "toggleVoiceMute", "Mute Voice Mic", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_ALT, "m", "Alt+M", CSG_MOD_ALT, "m", "Opt+M", false, false, "action:toggleVoiceMute", 6016u },
	{ "toggleVoiceAgentMute", "Mute Voice Speaker", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_ALT | CSG_MOD_SHIFT, "m", "Alt+Shift+M", CSG_MOD_ALT | CSG_MOD_SHIFT, "m", "Opt+Shift+M", false, false, "action:toggleVoiceAgentMute", 6017u },
	{ "toggleBottomPane", "Toggle Terminal", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "j", "Ctrl+J", CSG_MOD_META, "j", "Cmd+J", false, false, "route:/terminal-standalone", 6018u },
	{ "toggleBottomPane", "Toggle Terminal", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "`", "Ctrl+`", CSG_MOD_CTRL, "`", "Ctrl+`", false, false, "route:/terminal-standalone", 6018u },
	{ "toggleFileWordWrap", "Toggle Word Wrap", "other", CSG_SCOPE_EDITOR, CSG_MOD_ALT, "z", "Alt+Z", CSG_MOD_ALT, "z", "Opt+Z", false, false, "action:toggleFileWordWrap", 6019u },
	{ "toggleProjectSelector", "Toggle Project Selector", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, ";", "Ctrl+;", CSG_MOD_META, ";", "Cmd+;", false, false, "action:toggleProjectSelector", 6020u },
	{ "toggleEnvironmentSelector", "Toggle Environment Selector", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, ".", "Ctrl+.", CSG_MOD_META, ".", "Cmd+.", false, false, "action:toggleEnvironmentSelector", 6021u },
	{ "toggleAuxPane", "Toggle Side Panel", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "b", "Ctrl+Shift+B", CSG_MOD_SHIFT | CSG_MOD_META, "b", "Shift+Cmd+B", false, false, "action:toggleAuxPane", 6022u },
	{ "toggleAuxPane", "Toggle Side Panel", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_ALT, "b", "Ctrl+Alt+B", CSG_MOD_ALT | CSG_MOD_META, "b", "Opt+Cmd+B", false, false, "action:toggleAuxPane", 6022u },
	{ "toggleMaximizeAuxPane", "Toggle Maximize Side Panel", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "m", "Ctrl+Shift+M", CSG_MOD_SHIFT | CSG_MOD_META, "m", "Shift+Cmd+M", false, false, "action:toggleMaximizeAuxPane", 6023u },
	{ "toggleOverviewPanel", "Toggle Overview Panel", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_ALT, "o", "Ctrl+Alt+O", CSG_MOD_ALT | CSG_MOD_META, "o", "Opt+Cmd+O", false, false, "action:toggleOverviewPanel", 6024u },
	{ "openNewConversation", "New Conversation", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "n", "Ctrl+N", CSG_MOD_META, "n", "Cmd+N", false, false, "action:openNewConversation", 6025u },
	{ "openNewConversation", "New Conversation", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "o", "Ctrl+Shift+O", CSG_MOD_SHIFT | CSG_MOD_META, "o", "Shift+Cmd+O", false, false, "action:openNewConversation", 6025u },
	{ "openNewConversation", "New Conversation", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "l", "Ctrl+Shift+L", CSG_MOD_SHIFT | CSG_MOD_META, "l", "Shift+Cmd+L", false, false, "action:openNewConversation", 6025u },
	{ "openNewWindow", "New Window", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "n", "Ctrl+Shift+N", CSG_MOD_SHIFT | CSG_MOD_META, "n", "Shift+Cmd+N", false, false, "ipc:menu:new-window", 6026u },
	{ "closeTab", "Close Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "w", "Ctrl+W", CSG_MOD_META, "w", "Cmd+W", false, false, "action:closeTab", 6027u },
	{ "settings.open", "Open Settings", "navigation", CSG_SCOPE_SETTINGS, CSG_MOD_CTRL, ",", "Ctrl+,", CSG_MOD_META, ",", "Cmd+,", false, false, "route:/settings", 6028u },
	{ "settings.search", "Search Settings", "navigation", CSG_SCOPE_SETTINGS, CSG_MOD_CTRL | CSG_MOD_ALT, ",", "Ctrl+Alt+,", CSG_MOD_ALT | CSG_MOD_META, ",", "Opt+Cmd+,", false, false, "palette:settings:", 6029u },
	{ "createSplitTerminal", "Split Terminal", "layout", CSG_SCOPE_TERMINAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "5", "Ctrl+Shift+5", CSG_MOD_META, "\\", "Cmd+\\", false, false, "route:/terminal-standalone", 6030u },
	{ "splitConvoVertical", "Split Conversation Vertically", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL | CSG_MOD_SHIFT, "d", "Ctrl+Shift+D", CSG_MOD_SHIFT | CSG_MOD_META, "d", "Shift+Cmd+D", false, false, "action:splitConvoVertical", 6031u },
	{ "splitConvoHorizontal", "Split Conversation Horizontally", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL, "d", "Ctrl+D", CSG_MOD_META, "d", "Cmd+D", false, false, "action:splitConvoHorizontal", 6032u },
	{ "equalizeSplitPanes", "Equalize Split Panes", "other", CSG_SCOPE_WINDOW, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:equalizeSplitPanes", 6033u },
	{ "openNewTerminalTab", "New Terminal Tab", "layout", CSG_SCOPE_TERMINAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "`", "Ctrl+Shift+`", CSG_MOD_CTRL | CSG_MOD_SHIFT, "`", "Ctrl+Shift+`", false, false, "route:/terminal-standalone", 6034u },
	{ "openNewAuxTab", "New Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "t", "Ctrl+T", CSG_MOD_META, "t", "Cmd+T", false, false, "action:openNewAuxTab", 6035u },
	{ "reopenClosedAuxTab", "Reopen Closed Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "t", "Ctrl+Shift+T", CSG_MOD_SHIFT | CSG_MOD_META, "t", "Shift+Cmd+T", false, false, "action:reopenClosedAuxTab", 6036u },
	{ "openCommandPalette", "File Picker", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "p", "Ctrl+P", CSG_MOD_META, "p", "Cmd+P", false, false, "palette:files:", 6037u },
	{ "openCommandPaletteWithPrefix", "Open Command Palette", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "p", "Ctrl+Shift+P", CSG_MOD_SHIFT | CSG_MOD_META, "p", "Shift+Cmd+P", false, false, "palette:>", 6038u },
	{ "openConvoPicker", "Open Conversation Picker", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "k", "Ctrl+K", CSG_MOD_META, "k", "Cmd+K", false, false, "palette:conversations:", 6039u },
	{ "openConvoPickerV2", "Search Conversations", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_ALT, "k", "Ctrl+Alt+K", CSG_MOD_ALT | CSG_MOD_META, "k", "Opt+Cmd+K", false, false, "palette:conversations:", 6040u },
	{ "openWorkspaceSelector", "Open Workspace Selector", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "k", "Ctrl+Shift+K", CSG_MOD_SHIFT | CSG_MOD_META, "k", "Shift+Cmd+K", false, false, "palette:projects:", 6041u },
	{ "openInCider", "Open in Cider", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_ALT | CSG_MOD_SHIFT, "c", "Alt+Shift+C", CSG_MOD_ALT | CSG_MOD_SHIFT, "c", "Opt+Shift+C", false, false, "action:openInCider", 6042u },
	{ "mentionSelection", "Add to Chat", "other", CSG_SCOPE_EDITOR, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:mentionSelection", 6043u },
	{ "insertMentionSelection", "Add to Chat", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "l", "Ctrl+L", CSG_MOD_META, "l", "Cmd+L", false, false, "action:insertMentionSelection", 6044u },
	{ "insertMentionSelection", "Add to Chat", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "i", "Ctrl+I", CSG_MOD_META, "i", "Cmd+I", false, false, "action:insertMentionSelection", 6044u },
	{ "insertQuoteSelection", "Quote Selection", "other", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "l", "Ctrl+L", CSG_MOD_META, "l", "Cmd+L", false, false, "action:insertQuoteSelection", 6045u },
	{ "insertQuoteSelection", "Quote Selection", "other", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "i", "Ctrl+I", CSG_MOD_META, "i", "Cmd+I", false, false, "action:insertQuoteSelection", 6045u },
	{ "insertSideQuestionSelection", "Side Question Selection", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "e", "Ctrl+E", CSG_MOD_META, "e", "Cmd+E", false, false, "action:insertSideQuestionSelection", 6046u },
	{ "insertCodeSearchSelection", "Open in Code Search", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_ALT, "c", "Alt+C", CSG_MOD_ALT, "c", "Opt+C", false, false, "action:insertCodeSearchSelection", 6047u },
	{ "artifactStartComment", "Comment on Selection", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_NONE, "c", "C", CSG_MOD_NONE, "c", "C", false, false, "action:artifactStartComment", 6048u },
	{ "artifactStartComment", "Comment on Selection", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL | CSG_MOD_ALT, "m", "Ctrl+Alt+M", CSG_MOD_ALT | CSG_MOD_META, "m", "Opt+Cmd+M", false, false, "action:artifactStartComment", 6048u },
	{ "focusInput", "Focus Input", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "l", "Ctrl+L", CSG_MOD_META, "l", "Cmd+L", false, false, "action:focusInput", 6049u },
	{ "focusInput", "Focus Input", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "i", "Ctrl+I", CSG_MOD_META, "i", "Cmd+I", false, false, "action:focusInput", 6049u },
	{ "zoomIn", "Zoom In", "layout", CSG_SCOPE_WINDOW, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:menu:hub-zoom-in", 6050u },
	{ "zoomOut", "Zoom Out", "layout", CSG_SCOPE_WINDOW, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:menu:hub-zoom-out", 6051u },
	{ "zoomReset", "Reset Zoom", "layout", CSG_SCOPE_WINDOW, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:menu:hub-reset-zoom", 6052u },
	{ "findInPane", "Find in Pane", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "f", "Ctrl+F", CSG_MOD_META, "f", "Cmd+F", false, false, "action:findInPane", 6053u },
	{ "goBack", "Go Back", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "[", "Ctrl+[", CSG_MOD_META, "[", "Cmd+[", false, false, "action:goBack", 6054u },
	{ "goForward", "Go Forward", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "]", "Ctrl+]", CSG_MOD_META, "]", "Cmd+]", false, false, "action:goForward", 6055u },
	{ "codeSearch", "Code Search", "conversation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "f", "Ctrl+Shift+F", CSG_MOD_SHIFT | CSG_MOD_META, "f", "Shift+Cmd+F", false, false, "palette:search:", 6056u },
	{ "openScheduledTasks", "Automations", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "route:/automations", 6057u },
	{ "conversation.selectNext", "Select Next Conversation", "navigation", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT, "arrowdown", "Alt+ArrowDown", CSG_MOD_ALT, "arrowdown", "Opt+ArrowDown", false, false, "action:conversation.selectNext", 6058u },
	{ "conversation.selectPrevious", "Select Previous Conversation", "navigation", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT, "arrowup", "Alt+ArrowUp", CSG_MOD_ALT, "arrowup", "Opt+ArrowUp", false, false, "action:conversation.selectPrevious", 6059u },
	{ "sidebar.selectItem1", "Select Sidebar Item 1", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "1", "Ctrl+1", CSG_MOD_META, "1", "Cmd+1", false, true, "action:sidebar.selectItem1", 6060u },
	{ "sidebar.selectItem2", "Select Sidebar Item 2", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "2", "Ctrl+2", CSG_MOD_META, "2", "Cmd+2", false, true, "action:sidebar.selectItem2", 6061u },
	{ "sidebar.selectItem3", "Select Sidebar Item 3", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "3", "Ctrl+3", CSG_MOD_META, "3", "Cmd+3", false, true, "action:sidebar.selectItem3", 6062u },
	{ "sidebar.selectItem4", "Select Sidebar Item 4", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "4", "Ctrl+4", CSG_MOD_META, "4", "Cmd+4", false, true, "action:sidebar.selectItem4", 6063u },
	{ "sidebar.selectItem5", "Select Sidebar Item 5", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "5", "Ctrl+5", CSG_MOD_META, "5", "Cmd+5", false, true, "action:sidebar.selectItem5", 6064u },
	{ "sidebar.selectItem6", "Select Sidebar Item 6", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "6", "Ctrl+6", CSG_MOD_META, "6", "Cmd+6", false, true, "action:sidebar.selectItem6", 6065u },
	{ "sidebar.selectItem7", "Select Sidebar Item 7", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "7", "Ctrl+7", CSG_MOD_META, "7", "Cmd+7", false, true, "action:sidebar.selectItem7", 6066u },
	{ "sidebar.selectItem8", "Select Sidebar Item 8", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "8", "Ctrl+8", CSG_MOD_META, "8", "Cmd+8", false, true, "action:sidebar.selectItem8", 6067u },
	{ "sidebar.selectItem9", "Select Sidebar Item 9", "other", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "9", "Ctrl+9", CSG_MOD_META, "9", "Cmd+9", false, true, "action:sidebar.selectItem9", 6068u },
	{ "conversation.moveUp", "Move Conversation Up", "navigation", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT | CSG_MOD_SHIFT, "arrowup", "Alt+Shift+ArrowUp", CSG_MOD_ALT | CSG_MOD_SHIFT, "arrowup", "Opt+Shift+ArrowUp", false, false, "action:conversation.moveUp", 6069u },
	{ "conversation.moveDown", "Move Conversation Down", "navigation", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT | CSG_MOD_SHIFT, "arrowdown", "Alt+Shift+ArrowDown", CSG_MOD_ALT | CSG_MOD_SHIFT, "arrowdown", "Opt+Shift+ArrowDown", false, false, "action:conversation.moveDown", 6070u },
	{ "openShortcutsOverlay", "Open Keyboard Shortcuts", "navigation", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "/", "Ctrl+Shift+/", CSG_MOD_ALT | CSG_MOD_META, "/", "Opt+Cmd+/", false, false, "overlay:shortcuts", 6071u },
	{ "terminal.sendSelectionToAgent", "Terminal: Add to Chat", "layout", CSG_SCOPE_TERMINAL, CSG_MOD_CTRL, "l", "Ctrl+L", CSG_MOD_META, "l", "Cmd+L", false, false, "action:terminal.sendSelectionToAgent", 6072u },
	{ "refreshGcert", "Refresh gcert Credentials", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:refreshGcert", 6073u },
	{ "sidebar.toggleSidebar", "Toggle Sidebar", "layout", CSG_SCOPE_GLOBAL, CSG_MOD_CTRL, "b", "Ctrl+B", CSG_MOD_META, "b", "Cmd+B", false, false, "action:sidebar.toggleSidebar", 6074u },
	{ "sidebar.feedback", "Provide Feedback", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:sidebar.feedback", 6075u },
	{ "conversationView.copyConversationMarkdown", "Copy Conversation Markdown", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.copyConversationMarkdown", 6076u },
	{ "conversationView.archiveConversation", "Archive This Conversation", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL | CSG_MOD_ALT, "a", "Ctrl+Alt+A", CSG_MOD_ALT | CSG_MOD_META, "a", "Opt+Cmd+A", false, false, "action:conversationView.archiveConversation", 6077u },
	{ "conversationView.pinConversation", "Pin This Conversation", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT | CSG_MOD_SHIFT, "p", "Alt+Shift+P", CSG_MOD_ALT | CSG_MOD_META, "p", "Opt+Cmd+P", false, false, "action:conversationView.pinConversation", 6078u },
	{ "conversationView.unpinConversation", "Unpin This Conversation", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_ALT | CSG_MOD_SHIFT, "p", "Alt+Shift+P", CSG_MOD_ALT | CSG_MOD_META, "p", "Opt+Cmd+P", false, false, "action:conversationView.unpinConversation", 6079u },
	{ "conversationView.resolveConversation", "Resolve / Return to Inbox", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL | CSG_MOD_ALT, "r", "Ctrl+Alt+R", CSG_MOD_ALT | CSG_MOD_META, "r", "Opt+Cmd+R", false, false, "action:conversationView.resolveConversation", 6080u },
	{ "conversationView.findInConversation", "Find in Conversation", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL, "f", "Ctrl+F", CSG_MOD_META, "f", "Cmd+F", false, false, "action:conversationView.findInConversation", 6081u },
	{ "conversations.markAllAsRead", "Mark All as Read", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversations.markAllAsRead", 6082u },
	{ "conversationView.markAsRead", "Mark This Conversation as Read", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.markAsRead", 6083u },
	{ "conversationView.markAsUnread", "Mark This Conversation as Unread", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.markAsUnread", 6084u },
	{ "conversationView.renameConversation", "Rename This Conversation", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.renameConversation", 6085u },
	{ "conversationView.moveToNewGroup", "Move to New Group", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.moveToNewGroup", 6086u },
	{ "conversationView.removeFromGroup", "Remove from Group", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.removeFromGroup", 6087u },
	{ "conversationView.openTrajectoryDebugView", "Open Trajectory Debug View", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.openTrajectoryDebugView", 6088u },
	{ "conversationView.copyConversationId", "Copy Conversation ID", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.copyConversationId", 6089u },
	{ "conversationView.copyTrajectoryId", "Copy Trajectory ID", "other", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:conversationView.copyTrajectoryId", 6090u },
	{ "conversationView.jumpToPreviousTurn", "Jump to Previous Prompt", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL | CSG_MOD_ALT, "[", "Ctrl+Alt+[", CSG_MOD_ALT | CSG_MOD_META, "[", "Opt+Cmd+[", false, false, "action:conversationView.jumpToPreviousTurn", 6091u },
	{ "conversationView.jumpToPreviousTurn", "Jump to Previous Prompt", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "[", "[", CSG_MOD_NONE, "[", "[", false, false, "action:conversationView.jumpToPreviousTurn", 6091u },
	{ "conversationView.jumpToNextTurn", "Jump to Next Prompt", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL | CSG_MOD_ALT, "]", "Ctrl+Alt+]", CSG_MOD_ALT | CSG_MOD_META, "]", "Opt+Cmd+]", false, false, "action:conversationView.jumpToNextTurn", 6092u },
	{ "conversationView.jumpToNextTurn", "Jump to Next Prompt", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_NONE, "]", "]", CSG_MOD_NONE, "]", "]", false, false, "action:conversationView.jumpToNextTurn", 6092u },
	{ "downloadDiagnostics", "Download Diagnostics", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:downloadDiagnostics", 6093u },
	{ "toggleTheme", "Toggle Between Light/Dark Themes", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:toggleTheme", 6094u },
	{ "sshRemote.connectToHost", "Connect to SSH Host...", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:ssh:connect", 6095u },
	{ "sshRemote.stopServer", "Stop SSH Server...", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:ssh:stop-server", 6096u },
	{ "sshRemote.switchToThisComputer", "Switch to This Computer", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "ipc:ssh:open-local-window", 6097u },
	{ "auxPane.selectPreviousTab", "Previous Side Panel Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "tab", "Ctrl+Shift+Tab", CSG_MOD_CTRL | CSG_MOD_SHIFT, "tab", "Ctrl+Shift+Tab", false, false, "action:auxPane.selectPreviousTab", 6098u },
	{ "auxPane.selectPreviousTab", "Previous Side Panel Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, ",", "Ctrl+Shift+,", CSG_MOD_SHIFT | CSG_MOD_META, ",", "Shift+Cmd+,", false, false, "action:auxPane.selectPreviousTab", 6098u },
	{ "auxPane.selectNextTab", "Next Side Panel Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "tab", "Ctrl+Tab", CSG_MOD_CTRL, "tab", "Ctrl+Tab", false, false, "action:auxPane.selectNextTab", 6099u },
	{ "auxPane.selectNextTab", "Next Side Panel Tab", "navigation", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, ".", "Ctrl+Shift+.", CSG_MOD_SHIFT | CSG_MOD_META, ".", "Shift+Cmd+.", false, false, "action:auxPane.selectNextTab", 6099u },
	{ "sidebar.collapseAllFolders", "Collapse All Folders", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:sidebar.collapseAllFolders", 6100u },
	{ "sidebar.expandAllFolders", "Expand All Folders", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:sidebar.expandAllFolders", 6101u },
	{ "selectAllInView", "Select All", "other", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "a", "Ctrl+A", CSG_MOD_META, "a", "Cmd+A", false, false, "action:selectAllInView", 6102u },
	{ "terminalSelectAll", "Select All", "layout", CSG_SCOPE_TERMINAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "a", "Ctrl+Shift+A", CSG_MOD_META, "a", "Cmd+A", false, false, "action:terminalSelectAll", 6103u },
	{ "terminalSelectAll", "Select All", "layout", CSG_SCOPE_TERMINAL, CSG_MOD_CTRL | CSG_MOD_SHIFT, "a", "Ctrl+Shift+A", CSG_MOD_CTRL | CSG_MOD_SHIFT, "a", "Ctrl+Shift+A", false, false, "action:terminalSelectAll", 6103u },
	{ "cancelInvocation", "Cancel Generation", "conversation", CSG_SCOPE_CONVERSATION, CSG_MOD_CTRL, "d", "Ctrl+D", CSG_MOD_CTRL, "c", "Ctrl+C", false, false, "action:cancelInvocation", 6104u },
	{ "submitPrompt", "Submit Prompt (Alternate to Enter)", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", false, false, "action:submitPrompt", 6105u },
	{ "proceedPlanArtifact", "Proceed with Plan", "conversation", CSG_SCOPE_EDITOR, CSG_MOD_CTRL, "enter", "Ctrl+Enter", CSG_MOD_META, "enter", "Cmd+Enter", false, true, "action:proceedPlanArtifact", 6106u },
	{ "electron.toggleDevTools", "Toggle Developer Tools", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL | CSG_MOD_SHIFT, "i", "Ctrl+Shift+I", CSG_MOD_ALT | CSG_MOD_META, "i", "Opt+Cmd+I", true, true, "ipc:menu:hub-toggle-devtools", 6107u },
	{ "electron.zoomReset", "Actual Size", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "0", "Ctrl+0", CSG_MOD_META, "0", "Cmd+0", true, false, "ipc:menu:hub-reset-zoom", 6108u },
	{ "electron.zoomIn", "Zoom In", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "+", "Ctrl++", CSG_MOD_META, "+", "Cmd++", true, false, "ipc:menu:hub-zoom-in", 6109u },
	{ "electron.zoomIn", "Zoom In", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "=", "Ctrl+=", CSG_MOD_META, "=", "Cmd+=", true, false, "ipc:menu:hub-zoom-in", 6109u },
	{ "electron.zoomOut", "Zoom Out", "layout", CSG_SCOPE_WINDOW, CSG_MOD_CTRL, "-", "Ctrl+-", CSG_MOD_META, "-", "Cmd+-", true, false, "ipc:menu:hub-zoom-out", 6110u },
	{ "composer.sendMessage", "Send Message (Enter / Ctrl+Enter)", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_NONE, "enter", "Enter", CSG_MOD_NONE, "enter", "Enter", false, true, "action:composer.sendMessage", 6111u },
	{ "composer.sendMessage", "Send Message (Enter / Ctrl+Enter)", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_CTRL, "enter", "Ctrl+Enter", CSG_MOD_META, "enter", "Cmd+Enter", false, true, "action:composer.sendMessage", 6111u },
	{ "composer.insertNewline", "Insert New Line", "conversation", CSG_SCOPE_COMPOSER, CSG_MOD_SHIFT, "enter", "Shift+Enter", CSG_MOD_SHIFT, "enter", "Shift+Enter", false, true, "action:composer.insertNewline", 6112u },
	{ "palette.navigate", "Command Palette Navigation (Up/Down/Home/End/Enter/Esc/Backspace)", "navigation", CSG_SCOPE_PALETTE, CSG_MOD_NONE, "arrowdown", "ArrowDown", CSG_MOD_NONE, "arrowdown", "ArrowDown", false, true, "palette:navigate", 6113u },
	{ "computerUse.stopAll", "Stop All Computer Use Agents (Configurable Global Shortcut)", "other", CSG_SCOPE_GLOBAL, CSG_MOD_NONE, "", "", CSG_MOD_NONE, "", "", true, true, "ipc:computer:stopAll", 6114u }
};

static const csg_uikit_surface_t g_shortcuts_surface = {
	"shortcuts",
	g_shortcuts_nodes,
	sizeof(g_shortcuts_nodes) / sizeof(g_shortcuts_nodes[0]),
	g_shortcuts_tokens,
	sizeof(g_shortcuts_tokens) / sizeof(g_shortcuts_tokens[0]),
	g_shortcuts_events,
	sizeof(g_shortcuts_events) / sizeof(g_shortcuts_events[0])
};

static bool key_eq_ci(const char *a, const char *b) {
	if (!a || !b) return false;
	while (*a && *b) {
		if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) return false;
		a++;
		b++;
	}
	return *a == *b;
}

/*
 * Static-const stock DOM anchor catalog for all 14 ui-shortcuts data-testid
 * checklist rows (docs/checklist/feature_parity.json, grounded verbatim in
 * parity/reverse/bundles/main.js).
 */
static const csg_shortcut_anchor_t g_shortcut_anchors[] = {
	{ "ui-shortcuts-keys-0003", "ask-question-shortcut-badge", "div", "rounded bg-border shrink-0 select-none w-4 h-4 flex items-center justify-center", "parity/reverse/bundles/main.js:L17723" },
	{ "ui-shortcuts-keys-0004", "ask-question-writein-shortcut-badge", "div", "rounded bg-border shrink-0 select-none w-4 h-4 flex items-center justify-center", "parity/reverse/bundles/main.js:L17727" },
	{ "search-nav-0004", "breadcrumb-collapsible-label", "span", "ml-1.5 flex min-w-0 items-center overflow-hidden @max-[880px]/titlebar:hidden", "parity/reverse/bundles/main.js:L20076" },
	{ "search-nav-0005", "breadcrumb-name-skeleton", "span", "inline-block h-3.5 w-20 rounded bg-muted animate-pulse", "parity/reverse/bundles/main.js:L21978" },
	{ "search-nav-0006", "breadcrumb-segment", "a", "no-underline focus-visible:![--tw-ring-inset:inset]", "parity/reverse/bundles/main.js:L20077" },
	{ "ui-shortcuts-keys-0005", "empty-file-open-shortcut", "span", "shrink-0 whitespace-nowrap text-sm text-muted-foreground", "parity/reverse/bundles/main.js:L23139" },
	{ "search-nav-0007", "palette-conversation-icon", "svg", "shrink-0", "parity/reverse/bundles/main.js:L19969" },
	{ "search-nav-0008", "palette-delete-button", "button", "agy-fastpick-delete-btn", "parity/reverse/bundles/main.js:L19953" },
	{ "search-nav-0009", "palette-filter-archived", "span", "agy-fastpick-filter-opt", "parity/reverse/bundles/main.js:L19987" },
	{ "search-nav-0010", "palette-filter-scheduled", "span", "agy-fastpick-filter-opt", "parity/reverse/bundles/main.js:L19988" },
	{ "search-nav-0011", "palette-filter-unread", "span", "agy-fastpick-filter-opt", "parity/reverse/bundles/main.js:L19987" },
	{ "search-nav-0012", "palette-sort-last_updated", "span", "agy-fastpick-sort-opt", "parity/reverse/bundles/main.js:L19986" },
	{ "search-nav-0013", "palette-sort-last_user_prompt", "span", "agy-fastpick-sort-opt", "parity/reverse/bundles/main.js:L19986" },
	{ "ui-shortcuts-keys-0006", "sidebar-row-shortcut-badge", "div", "agy-row-shortcut-badge absolute top-0 bottom-0 right-0 pl-7 flex items-center justify-end z-20 opacity-0 pointer-events-none", "parity/reverse/bundles/main.js:L20197" }
};

const csg_uikit_surface_t *csg_uikit_shortcuts_surface(void) {
	return &g_shortcuts_surface;
}

const csg_shortcut_binding_t *csg_uikit_shortcuts_table(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(g_shortcut_bindings) / sizeof(g_shortcut_bindings[0]);
	}
	return g_shortcut_bindings;
}

const csg_shortcut_anchor_t *csg_uikit_shortcuts_anchors(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(g_shortcut_anchors) / sizeof(g_shortcut_anchors[0]);
	}
	return g_shortcut_anchors;
}

const csg_shortcut_anchor_t *csg_uikit_shortcuts_find_anchor(const char *test_id) {
	if (!test_id) return NULL;
	const size_t n = sizeof(g_shortcut_anchors) / sizeof(g_shortcut_anchors[0]);
	for (size_t i = 0; i < n; i++) {
		if (strcmp(g_shortcut_anchors[i].test_id, test_id) == 0) {
			return &g_shortcut_anchors[i];
		}
	}
	return NULL;
}

const csg_shortcut_binding_t *csg_uikit_shortcuts_match(uint8_t mods, const char *key,
                                                        bool is_macos,
                                                        csg_shortcut_scope_t scope) {
	if (!key || key[0] == '\0') return NULL;
	const size_t n = sizeof(g_shortcut_bindings) / sizeof(g_shortcut_bindings[0]);
	const csg_shortcut_binding_t *global_fallback = NULL;
	for (size_t i = 0; i < n; i++) {
		const csg_shortcut_binding_t *b = &g_shortcut_bindings[i];
		const uint8_t b_mods = is_macos ? b->mac_mods : b->win_mods;
		const char   *b_key  = is_macos ? b->mac_key  : b->win_key;
		if (!b_key || b_key[0] == '\0') continue;
		if (b_mods != mods || !key_eq_ci(b_key, key)) continue;
		if (b->scope == scope) return b;
		if (b->scope == CSG_SCOPE_GLOBAL && !global_fallback) global_fallback = b;
	}
	return global_fallback;
}

const csg_shortcut_binding_t *csg_uikit_shortcuts_find_action(const char *action_id) {
	if (!action_id) return NULL;
	const size_t n = sizeof(g_shortcut_bindings) / sizeof(g_shortcut_bindings[0]);
	for (size_t i = 0; i < n; i++) {
		if (strcmp(g_shortcut_bindings[i].action_id, action_id) == 0) {
			return &g_shortcut_bindings[i];
		}
	}
	return NULL;
}

const csg_uikit_node_t *csg_uikit_shortcuts_find_node(uint16_t id) {
	for (size_t i = 0; i < g_shortcuts_surface.node_count; i++) {
		if (g_shortcuts_surface.nodes[i].id == id) return &g_shortcuts_surface.nodes[i];
	}
	return NULL;
}

const char *csg_uikit_shortcuts_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < g_shortcuts_surface.token_count; i++) {
		if (strcmp(g_shortcuts_surface.tokens[i].css_var, css_var) == 0) return g_shortcuts_surface.tokens[i].value;
	}
	return NULL;
}
