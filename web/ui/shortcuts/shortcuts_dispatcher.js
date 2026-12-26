/*
 * Antigravity Keyboard Shortcut Dispatcher & Command Palette (FastPick)
 *
 * Grounded in:
 *   - parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962,
 *     categories@7600652, DX prefixes@7577000, FastPick@10016000..10025500)
 *   - parity/reverse/asar/dist/menu.js (Electron accelerators)
 *   - parity/reverse/js_analysis/routes.json (10 captured routes)
 *   - parity/dom/menus/07_search_modal.json & parity/screenshots/07_search_modal.png
 *
 * Zero external libraries, zero bundler, zero npm/npx.
 */
(function (global) {
  "use strict";

  var IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

  /* Exact prefix modes from parity/reverse/bundles/main.js (DX @7577000) */
  var FASTPICK_MODES = [
    { id: "Conversations", title: "Conversations", prefixes: ["conversations:"], placeholder: "Search for conversations...", hasSections: false },
    { id: "Commands",      title: "Commands",      prefixes: ["commands:", ">"], placeholder: "Type a command...",           hasSections: true  },
    { id: "Files",         title: "Files",         prefixes: ["files:"],         placeholder: "Search files by name...",     hasSections: true  },
    { id: "Projects",      title: "Projects",      prefixes: ["projects:"],      placeholder: "Switch workspace or project...", hasSections: false },
    { id: "Code Search",   title: "Code Search",   prefixes: ["search:"],        placeholder: "Search code across workspace...", hasSections: false },
    { id: "Settings",      title: "Settings",      prefixes: ["settings:"],      placeholder: "Search settings...",          hasSections: false }
  ];

  /* Captured conversations from parity/dom/menus/07_search_modal.json for visual parity */
  var CAPTURED_CONVERSATIONS = [
    { id: "conv:cantseegravity", title: "cantseegravity", subtitle: "cantseegravity", detail: "3m",  pinned: true },
    { id: "conv:kruger",         title: "kruger",         subtitle: "KrunkNative",    detail: "7m",  pinned: true },
    { id: "conv:holywisp",       title: "holyWisp",       subtitle: "holyWisp",       detail: "8m",  pinned: true },
    { id: "conv:vibeos",         title: "vibeOS",         subtitle: "vibeos",         detail: "12m", pinned: true },
    { id: "conv:powermouse",     title: "powerMouse",     subtitle: "powerMouse",     detail: "1h",  pinned: true },
    { id: "conv:lilxan",         title: "lil xan",        subtitle: "infra",          detail: "1h",  pinned: true },
    { id: "conv:holt",           title: "holt",           subtitle: "holt",           detail: "20h", pinned: true },
    { id: "conv:greeting1",      title: "General Greeting", subtitle: "infra",        detail: "1d",  pinned: false },
    { id: "conv:h",              title: "h",              subtitle: "infra",          detail: "1d",  pinned: false },
    { id: "conv:casual1",        title: "Casual Greeting", subtitle: "infra",         detail: "1d",  pinned: false },
    { id: "conv:casual2",        title: "Casual Greeting", subtitle: "KrunkNative",   detail: "1d",  pinned: false },
    { id: "conv:fracital",       title: "fracital",       subtitle: "fracital",       detail: "2d",  pinned: true },
    { id: "conv:poppytroppy",    title: "poppytroppy",    subtitle: "poppytroppy",    detail: "2d",  pinned: true },
    { id: "conv:kewl",           title: "kewl",           subtitle: "kewl",           detail: "2d",  pinned: false }
  ];

  /* Captured routes from parity/reverse/js_analysis/routes.json */
  var CAPTURED_ROUTES = [
    "/auth",
    "/files",
    "/oauth-callback",
    "/plugins",
    "/plugins/",
    "/plugins/browse",
    "/plugins/installed",
    "/settings",
    "/settings-standalone",
    "/terminal-standalone"
  ];

  /* Complete 105-entry grounded keybinding registry (all 96 jra + 9 extra captured) */
  var DEFAULT_SHORTCUTS = [
  {
    "actionId": "acceptAgentStep",
    "label": "Accept Step",
    "category": "other",
    "scope": "conversation",
    "winLinux": [
      "Alt+Enter"
    ],
    "macOS": [
      "⌥Enter"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:acceptAgentStep"
  },
  {
    "actionId": "rejectAgentStep",
    "label": "Reject Step",
    "category": "other",
    "scope": "conversation",
    "winLinux": [
      "Alt+Shift+Backspace"
    ],
    "macOS": [
      "⌥⇧Backspace"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:rejectAgentStep"
  },
  {
    "actionId": "toggleModelSelector",
    "label": "Toggle Model Selector",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+/"
    ],
    "macOS": [
      "⌘/"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleModelSelector"
  },
  {
    "actionId": "startVoiceRecording",
    "label": "Start Voice Recording",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+M"
    ],
    "macOS": [
      "⌃M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:startVoiceRecording"
  },
  {
    "actionId": "stopVoiceRecording",
    "label": "Stop Voice Recording",
    "category": "other",
    "scope": "composer",
    "winLinux": [
      "M"
    ],
    "macOS": [
      "M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:stopVoiceRecording"
  },
  {
    "actionId": "toggleVoiceRecording",
    "label": "Toggle Voice Recording",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+M"
    ],
    "macOS": [
      "⌃M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleVoiceRecording"
  },
  {
    "actionId": "toggleVoiceMute",
    "label": "Mute Voice Mic",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Alt+M"
    ],
    "macOS": [
      "⌥M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleVoiceMute"
  },
  {
    "actionId": "toggleVoiceAgentMute",
    "label": "Mute Voice Speaker",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Alt+Shift+M"
    ],
    "macOS": [
      "⌥⇧M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleVoiceAgentMute"
  },
  {
    "actionId": "toggleBottomPane",
    "label": "Toggle Terminal",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+J",
      "Ctrl+`"
    ],
    "macOS": [
      "⌘J",
      "⌃`"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleBottomPane"
  },
  {
    "actionId": "toggleFileWordWrap",
    "label": "Toggle Word Wrap",
    "category": "other",
    "scope": "editor",
    "winLinux": [
      "Alt+Z"
    ],
    "macOS": [
      "⌥Z"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleFileWordWrap"
  },
  {
    "actionId": "toggleProjectSelector",
    "label": "Toggle Project Selector",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+;"
    ],
    "macOS": [
      "⌘;"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleProjectSelector"
  },
  {
    "actionId": "toggleEnvironmentSelector",
    "label": "Toggle Environment Selector",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+."
    ],
    "macOS": [
      "⌘."
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleEnvironmentSelector"
  },
  {
    "actionId": "toggleAuxPane",
    "label": "Toggle Side Panel",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+B",
      "Ctrl+Alt+B"
    ],
    "macOS": [
      "⇧⌘B",
      "⌥⌘B"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleAuxPane"
  },
  {
    "actionId": "toggleMaximizeAuxPane",
    "label": "Toggle Maximize Side Panel",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+M"
    ],
    "macOS": [
      "⇧⌘M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleMaximizeAuxPane"
  },
  {
    "actionId": "toggleOverviewPanel",
    "label": "Toggle Overview Panel",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+Alt+O"
    ],
    "macOS": [
      "⌥⌘O"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleOverviewPanel"
  },
  {
    "actionId": "openNewConversation",
    "label": "New Conversation",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+N",
      "Ctrl+Shift+L"
    ],
    "macOS": [
      "⌘N",
      "⇧⌘L"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:openNewConversation"
  },
  {
    "actionId": "openNewWindow",
    "label": "New Window",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+N"
    ],
    "macOS": [
      "⇧⌘N"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "ipc:menu:new-window"
  },
  {
    "actionId": "closeTab",
    "label": "Close Tab",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+W"
    ],
    "macOS": [
      "⌘W"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:closeTab"
  },
  {
    "actionId": "settings.open",
    "label": "Open Settings",
    "category": "navigation",
    "scope": "settings",
    "winLinux": [
      "Ctrl+,"
    ],
    "macOS": [
      "⌘,"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "route:/settings"
  },
  {
    "actionId": "settings.search",
    "label": "Search Settings",
    "category": "navigation",
    "scope": "settings",
    "winLinux": [
      "Ctrl+Alt+,"
    ],
    "macOS": [
      "⌥⌘,"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:settings:"
  },
  {
    "actionId": "createSplitTerminal",
    "label": "Split Terminal",
    "category": "layout",
    "scope": "terminal",
    "winLinux": [
      "Ctrl+Shift+5"
    ],
    "macOS": [
      "⌘\\"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:createSplitTerminal"
  },
  {
    "actionId": "splitConvoVertical",
    "label": "Split Conversation Vertically",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+Shift+D"
    ],
    "macOS": [
      "⇧⌘D"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:splitConvoVertical"
  },
  {
    "actionId": "splitConvoHorizontal",
    "label": "Split Conversation Horizontally",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+D"
    ],
    "macOS": [
      "⌘D"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:splitConvoHorizontal"
  },
  {
    "actionId": "equalizeSplitPanes",
    "label": "Equalize Split Panes",
    "category": "other",
    "scope": "window",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:equalizeSplitPanes"
  },
  {
    "actionId": "openNewTerminalTab",
    "label": "New Terminal Tab",
    "category": "layout",
    "scope": "terminal",
    "winLinux": [
      "Ctrl+Shift+`"
    ],
    "macOS": [
      "⌃⇧`"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:openNewTerminalTab"
  },
  {
    "actionId": "openNewAuxTab",
    "label": "New Tab",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+T"
    ],
    "macOS": [
      "⌘T"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:openNewAuxTab"
  },
  {
    "actionId": "reopenClosedAuxTab",
    "label": "Reopen Closed Tab",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+T"
    ],
    "macOS": [
      "⇧⌘T"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:reopenClosedAuxTab"
  },
  {
    "actionId": "openCommandPalette",
    "label": "File Picker",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+P"
    ],
    "macOS": [
      "⌘P"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:files:"
  },
  {
    "actionId": "openCommandPaletteWithPrefix",
    "label": "Open Command Palette",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+Shift+P"
    ],
    "macOS": [
      "⇧⌘P"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:>"
  },
  {
    "actionId": "openConvoPicker",
    "label": "Open Conversation Picker",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+K"
    ],
    "macOS": [
      "⌘K"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:conversations:"
  },
  {
    "actionId": "openConvoPickerV2",
    "label": "Search Conversations",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+Alt+K"
    ],
    "macOS": [
      "⌥⌘K"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:conversations:"
  },
  {
    "actionId": "openWorkspaceSelector",
    "label": "Open Workspace Selector",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+Shift+K"
    ],
    "macOS": [
      "⇧⌘K"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:projects:"
  },
  {
    "actionId": "openInCider",
    "label": "Open in Cider",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Alt+Shift+C"
    ],
    "macOS": [
      "⌥⇧C"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:openInCider"
  },
  {
    "actionId": "mentionSelection",
    "label": "Add to Chat",
    "category": "other",
    "scope": "editor",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:mentionSelection"
  },
  {
    "actionId": "insertMentionSelection",
    "label": "Add to Chat",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "Ctrl+L",
      "Ctrl+I"
    ],
    "macOS": [
      "⌘L",
      "⌘I"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:insertMentionSelection"
  },
  {
    "actionId": "insertQuoteSelection",
    "label": "Quote Selection",
    "category": "other",
    "scope": "editor",
    "winLinux": [
      "Ctrl+L",
      "Ctrl+I"
    ],
    "macOS": [
      "⌘L",
      "⌘I"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:insertQuoteSelection"
  },
  {
    "actionId": "insertSideQuestionSelection",
    "label": "Side Question Selection",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "Ctrl+E"
    ],
    "macOS": [
      "⌘E"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:insertSideQuestionSelection"
  },
  {
    "actionId": "insertCodeSearchSelection",
    "label": "Open in Code Search",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "Alt+C"
    ],
    "macOS": [
      "⌥C"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:insertCodeSearchSelection"
  },
  {
    "actionId": "artifactStartComment",
    "label": "Comment on Selection",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "C",
      "Ctrl+Alt+M"
    ],
    "macOS": [
      "C",
      "⌥⌘M"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:artifactStartComment"
  },
  {
    "actionId": "focusInput",
    "label": "Focus Input",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Ctrl+L",
      "Ctrl+I"
    ],
    "macOS": [
      "⌘L",
      "⌘I"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:focusInput"
  },
  {
    "actionId": "zoomIn",
    "label": "Zoom In",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+=",
      "Ctrl++"
    ],
    "macOS": [
      "⌘=",
      "⌘+"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:window:zoom-in"
  },
  {
    "actionId": "zoomOut",
    "label": "Zoom Out",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+-"
    ],
    "macOS": [
      "⌘-"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:window:zoom-out"
  },
  {
    "actionId": "zoomReset",
    "label": "Reset Zoom",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+0"
    ],
    "macOS": [
      "⌘0"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:window:reset-zoom"
  },
  {
    "actionId": "findInPane",
    "label": "Find in Pane",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "Ctrl+F"
    ],
    "macOS": [
      "⌘F"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:findInPane"
  },
  {
    "actionId": "goBack",
    "label": "Go Back",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+[",
      "Alt+ArrowLeft"
    ],
    "macOS": [
      "⌘[",
      "⌥ArrowLeft"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:goBack"
  },
  {
    "actionId": "goForward",
    "label": "Go Forward",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+]",
      "Alt+ArrowRight"
    ],
    "macOS": [
      "⌘]",
      "⌥ArrowRight"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:goForward"
  },
  {
    "actionId": "codeSearch",
    "label": "Code Search",
    "category": "conversation",
    "scope": "global",
    "winLinux": [
      "Ctrl+Shift+F"
    ],
    "macOS": [
      "⇧⌘F"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "palette:search:"
  },
  {
    "actionId": "openScheduledTasks",
    "label": "Automations",
    "category": "navigation",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "route:/automations"
  },
  {
    "actionId": "conversation.selectNext",
    "label": "Select Next Conversation",
    "category": "navigation",
    "scope": "conversation",
    "winLinux": [
      "Alt+ArrowDown"
    ],
    "macOS": [
      "⌥ArrowDown"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversation.selectNext"
  },
  {
    "actionId": "conversation.selectPrevious",
    "label": "Select Previous Conversation",
    "category": "navigation",
    "scope": "conversation",
    "winLinux": [
      "Alt+ArrowUp"
    ],
    "macOS": [
      "⌥ArrowUp"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversation.selectPrevious"
  },
  {
    "actionId": "sidebar.selectItem1",
    "label": "Select Sidebar Item 1",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+1"
    ],
    "macOS": [
      "⌘1"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem1"
  },
  {
    "actionId": "sidebar.selectItem2",
    "label": "Select Sidebar Item 2",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+2"
    ],
    "macOS": [
      "⌘2"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem2"
  },
  {
    "actionId": "sidebar.selectItem3",
    "label": "Select Sidebar Item 3",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+3"
    ],
    "macOS": [
      "⌘3"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem3"
  },
  {
    "actionId": "sidebar.selectItem4",
    "label": "Select Sidebar Item 4",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+4"
    ],
    "macOS": [
      "⌘4"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem4"
  },
  {
    "actionId": "sidebar.selectItem5",
    "label": "Select Sidebar Item 5",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+5"
    ],
    "macOS": [
      "⌘5"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem5"
  },
  {
    "actionId": "sidebar.selectItem6",
    "label": "Select Sidebar Item 6",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+6"
    ],
    "macOS": [
      "⌘6"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem6"
  },
  {
    "actionId": "sidebar.selectItem7",
    "label": "Select Sidebar Item 7",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+7"
    ],
    "macOS": [
      "⌘7"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem7"
  },
  {
    "actionId": "sidebar.selectItem8",
    "label": "Select Sidebar Item 8",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+8"
    ],
    "macOS": [
      "⌘8"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem8"
  },
  {
    "actionId": "sidebar.selectItem9",
    "label": "Select Sidebar Item 9",
    "category": "other",
    "scope": "global",
    "winLinux": [
      "Ctrl+9"
    ],
    "macOS": [
      "⌘9"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:sidebar.selectItem9"
  },
  {
    "actionId": "conversation.moveUp",
    "label": "Move Conversation Up",
    "category": "navigation",
    "scope": "conversation",
    "winLinux": [
      "Alt+Shift+ArrowUp"
    ],
    "macOS": [
      "⌥⇧ArrowUp"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversation.moveUp"
  },
  {
    "actionId": "conversation.moveDown",
    "label": "Move Conversation Down",
    "category": "navigation",
    "scope": "conversation",
    "winLinux": [
      "Alt+Shift+ArrowDown"
    ],
    "macOS": [
      "⌥⇧ArrowDown"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversation.moveDown"
  },
  {
    "actionId": "openShortcutsOverlay",
    "label": "Open Keyboard Shortcuts",
    "category": "navigation",
    "scope": "global",
    "winLinux": [
      "Ctrl+Shift+/"
    ],
    "macOS": [
      "⌥⌘/"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "overlay:shortcuts"
  },
  {
    "actionId": "terminal.sendSelectionToAgent",
    "label": "Terminal: Add to Chat",
    "category": "layout",
    "scope": "terminal",
    "winLinux": [
      "Ctrl+L"
    ],
    "macOS": [
      "⌘L"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:terminal.sendSelectionToAgent"
  },
  {
    "actionId": "refreshGcert",
    "label": "Refresh gcert Credentials",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:refreshGcert"
  },
  {
    "actionId": "sidebar.toggleSidebar",
    "label": "Toggle Sidebar",
    "category": "layout",
    "scope": "global",
    "winLinux": [
      "Ctrl+B"
    ],
    "macOS": [
      "⌘B"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:sidebar.toggleSidebar"
  },
  {
    "actionId": "sidebar.feedback",
    "label": "Provide Feedback",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:sidebar.feedback"
  },
  {
    "actionId": "conversationView.copyConversationMarkdown",
    "label": "Copy Conversation Markdown",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.copyConversationMarkdown"
  },
  {
    "actionId": "conversationView.archiveConversation",
    "label": "Archive This Conversation",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+Alt+A"
    ],
    "macOS": [
      "⌥⌘A"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.archiveConversation"
  },
  {
    "actionId": "conversationView.pinConversation",
    "label": "Pin This Conversation",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Alt+Shift+P"
    ],
    "macOS": [
      "⌥⌘P"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.pinConversation"
  },
  {
    "actionId": "conversationView.unpinConversation",
    "label": "Unpin This Conversation",
    "category": "other",
    "scope": "conversation",
    "winLinux": [
      "Alt+Shift+P"
    ],
    "macOS": [
      "⌥⌘P"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.unpinConversation"
  },
  {
    "actionId": "conversationView.resolveConversation",
    "label": "Resolve / Return to Inbox",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+Alt+R"
    ],
    "macOS": [
      "⌥⌘R"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.resolveConversation"
  },
  {
    "actionId": "conversationView.findInConversation",
    "label": "Find in Conversation",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+F"
    ],
    "macOS": [
      "⌘F"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.findInConversation"
  },
  {
    "actionId": "conversations.markAllAsRead",
    "label": "Mark All as Read",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversations.markAllAsRead"
  },
  {
    "actionId": "conversationView.markAsRead",
    "label": "Mark This Conversation as Read",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.markAsRead"
  },
  {
    "actionId": "conversationView.markAsUnread",
    "label": "Mark This Conversation as Unread",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.markAsUnread"
  },
  {
    "actionId": "conversationView.renameConversation",
    "label": "Rename This Conversation",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.renameConversation"
  },
  {
    "actionId": "conversationView.moveToNewGroup",
    "label": "Move to New Group",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.moveToNewGroup"
  },
  {
    "actionId": "conversationView.removeFromGroup",
    "label": "Remove from Group",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.removeFromGroup"
  },
  {
    "actionId": "conversationView.openTrajectoryDebugView",
    "label": "Open Trajectory Debug View",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.openTrajectoryDebugView"
  },
  {
    "actionId": "conversationView.copyConversationId",
    "label": "Copy Conversation ID",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.copyConversationId"
  },
  {
    "actionId": "conversationView.copyTrajectoryId",
    "label": "Copy Trajectory ID",
    "category": "other",
    "scope": "conversation",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.copyTrajectoryId"
  },
  {
    "actionId": "conversationView.jumpToPreviousTurn",
    "label": "Jump to Previous Prompt",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+Alt+[",
      "["
    ],
    "macOS": [
      "⌥⌘[",
      "["
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.jumpToPreviousTurn"
  },
  {
    "actionId": "conversationView.jumpToNextTurn",
    "label": "Jump to Next Prompt",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+Alt+]",
      "]"
    ],
    "macOS": [
      "⌥⌘]",
      "]"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:conversationView.jumpToNextTurn"
  },
  {
    "actionId": "downloadDiagnostics",
    "label": "Download Diagnostics",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:downloadDiagnostics"
  },
  {
    "actionId": "toggleTheme",
    "label": "Toggle Between Light/Dark Themes",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:toggleTheme"
  },
  {
    "actionId": "sshRemote.connectToHost",
    "label": "Connect to SSH Host...",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "ipc:ssh:connect"
  },
  {
    "actionId": "sshRemote.stopServer",
    "label": "Stop SSH Server...",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "ipc:ssh:stop-server"
  },
  {
    "actionId": "sshRemote.switchToThisComputer",
    "label": "Switch to This Computer",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "ipc:ssh:open-local-window"
  },
  {
    "actionId": "auxPane.selectPreviousTab",
    "label": "Previous Side Panel Tab",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+Tab",
      "Ctrl+Shift+,"
    ],
    "macOS": [
      "⌃⇧Tab",
      "⇧⌘,"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:auxPane.selectPreviousTab"
  },
  {
    "actionId": "auxPane.selectNextTab",
    "label": "Next Side Panel Tab",
    "category": "navigation",
    "scope": "window",
    "winLinux": [
      "Ctrl+Tab",
      "Ctrl+Shift+."
    ],
    "macOS": [
      "⌃Tab",
      "⇧⌘."
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:auxPane.selectNextTab"
  },
  {
    "actionId": "sidebar.collapseAllFolders",
    "label": "Collapse All Folders",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:sidebar.collapseAllFolders"
  },
  {
    "actionId": "sidebar.expandAllFolders",
    "label": "Expand All Folders",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:sidebar.expandAllFolders"
  },
  {
    "actionId": "selectAllInView",
    "label": "Select All",
    "category": "other",
    "scope": "editor",
    "winLinux": [
      "Ctrl+A"
    ],
    "macOS": [
      "⌘A"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:selectAllInView"
  },
  {
    "actionId": "terminalSelectAll",
    "label": "Select All",
    "category": "layout",
    "scope": "terminal",
    "winLinux": [
      "Ctrl+Shift+A"
    ],
    "macOS": [
      "⌘A",
      "⌃⇧A"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:terminalSelectAll"
  },
  {
    "actionId": "cancelInvocation",
    "label": "Cancel Generation",
    "category": "conversation",
    "scope": "conversation",
    "winLinux": [
      "Ctrl+D"
    ],
    "macOS": [
      "⌃C"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:cancelInvocation"
  },
  {
    "actionId": "submitPrompt",
    "label": "Submit Prompt (Alternate to Enter)",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": false,
    "hideFromCommandPalette": false,
    "target": "action:submitPrompt"
  },
  {
    "actionId": "proceedPlanArtifact",
    "label": "Proceed with Plan",
    "category": "conversation",
    "scope": "editor",
    "winLinux": [
      "Ctrl+Enter"
    ],
    "macOS": [
      "⌘Enter"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:proceedPlanArtifact"
  },
  {
    "actionId": "electron.toggleDevTools",
    "label": "Toggle Developer Tools",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+Shift+I"
    ],
    "macOS": [
      "⌥⌘I"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": true,
    "target": "ipc:menu:hub-toggle-devtools"
  },
  {
    "actionId": "electron.zoomReset",
    "label": "Actual Size",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+0"
    ],
    "macOS": [
      "⌘0"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:menu:hub-reset-zoom"
  },
  {
    "actionId": "electron.zoomIn",
    "label": "Zoom In",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl++",
      "Ctrl+="
    ],
    "macOS": [
      "⌘+",
      "⌘="
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:menu:hub-zoom-in"
  },
  {
    "actionId": "electron.zoomOut",
    "label": "Zoom Out",
    "category": "layout",
    "scope": "window",
    "winLinux": [
      "Ctrl+-"
    ],
    "macOS": [
      "⌘-"
    ],
    "disableInWeb": true,
    "hideFromCommandPalette": false,
    "target": "ipc:menu:hub-zoom-out"
  },
  {
    "actionId": "composer.sendMessage",
    "label": "Send Message (Enter / Ctrl+Enter)",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Enter",
      "Ctrl+Enter"
    ],
    "macOS": [
      "Enter",
      "⌘Enter"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:composer.sendMessage"
  },
  {
    "actionId": "composer.insertNewline",
    "label": "Insert New Line",
    "category": "conversation",
    "scope": "composer",
    "winLinux": [
      "Shift+Enter"
    ],
    "macOS": [
      "⇧Enter"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "action:composer.insertNewline"
  },
  {
    "actionId": "palette.navigate",
    "label": "Command Palette Navigation (Up/Down/Home/End/Enter/Esc/Backspace)",
    "category": "navigation",
    "scope": "palette",
    "winLinux": [
      "ArrowDown",
      "ArrowUp",
      "Home",
      "End",
      "Enter",
      "Ctrl+Enter",
      "Escape",
      "Backspace"
    ],
    "macOS": [
      "ArrowDown",
      "ArrowUp",
      "Home",
      "End",
      "Enter",
      "⌘Enter",
      "Escape",
      "Backspace"
    ],
    "disableInWeb": false,
    "hideFromCommandPalette": true,
    "target": "palette:navigate"
  },
  {
    "actionId": "computerUse.stopAll",
    "label": "Stop All Computer Use Agents (Configurable Global Shortcut)",
    "category": "other",
    "scope": "global",
    "winLinux": [],
    "macOS": [],
    "disableInWeb": true,
    "hideFromCommandPalette": true,
    "target": "ipc:computer:stopAll"
  }
];

  function parseCombo(str, isMac) {
    var spec = { ctrl: false, alt: false, shift: false, meta: false, key: "" };
    if (!str) return spec;
    if (isMac) {
      var s = str;
      if (s.indexOf("⌃") !== -1) { spec.ctrl = true;  s = s.replace("⌃", ""); }
      if (s.indexOf("⌥") !== -1) { spec.alt = true;   s = s.replace("⌥", ""); }
      if (s.indexOf("⇧") !== -1) { spec.shift = true; s = s.replace("⇧", ""); }
      if (s.indexOf("⌘") !== -1) { spec.meta = true;  s = s.replace("⌘", ""); }
      spec.key = s.toLowerCase();
      return spec;
    }
    var parts = str.split("+");
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p === "" && i === parts.length - 1 && str.endsWith("++")) {
        spec.key = "+";
      } else if (p === "Ctrl") {
        spec.ctrl = true;
      } else if (p === "Alt") {
        spec.alt = true;
      } else if (p === "Shift") {
        spec.shift = true;
      } else if (p === "Meta") {
        spec.meta = true;
      } else {
        spec.key = p.toLowerCase();
      }
    }
    return spec;
  }

  function matchesEvent(ev, spec) {
    if (!!ev.ctrlKey !== spec.ctrl) return false;
    if (!!ev.altKey !== spec.alt) return false;
    if (!!ev.shiftKey !== spec.shift) return false;
    if (!!ev.metaKey !== spec.meta) return false;
    var k = (ev.key || "").toLowerCase();
    if (k === spec.key) return true;
    /* Handle hubZoom.js NumpadAdd / NumpadSubtract / Numpad0 / shifted "+" / "_" */
    if (spec.key === "+" && (k === "+" || ev.code === "NumpadAdd")) return true;
    if (spec.key === "-" && (k === "-" || k === "_" || ev.code === "NumpadSubtract")) return true;
    if (spec.key === "0" && !ev.shiftKey && (k === "0" || ev.code === "Digit0" || ev.code === "Numpad0")) return true;
    /* Handle shifted punctuation (e.g., Ctrl+Shift+/ produces "?" on US keyboards) */
    if (spec.shift && spec.key === "/" && k === "?") return true;
    if (spec.shift && spec.key === "," && k === "<") return true;
    if (spec.shift && spec.key === "." && k === ">") return true;
    if (spec.shift && spec.key === "`" && k === "~") return true;
    if (spec.shift && spec.key === "5" && k === "%") return true;
    return false;
  }

  function isBrowserReservedKey(ev) {
    if (!ev) return false;
    if (typeof global !== "undefined" && global.electron) return false;
    var k = (ev.key || "").toLowerCase();
    var c = ev.code || "";
    var mod = Boolean(ev.ctrlKey || ev.metaKey);
    if (k === "f5" || c === "F5" || k === "f12" || c === "F12") return true;
    if (mod && !ev.altKey && (k === "r" || c === "KeyR")) return true;
    if (mod && ev.shiftKey && !ev.altKey && (k === "i" || c === "KeyI")) return true;
    return false;
  }

  function isTextInput(el) {
    if (!el) return false;
    var tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || el.isContentEditable;
  }

  function displayHint(entry) {
    var list = IS_MAC ? entry.macOS : entry.winLinux;
    if (!list || list.length === 0) return "";
    /* openNewConversation displays Ctrl+N (Cmd+N on macOS); Ctrl+Shift+O is never shown */
    return list[0];
  }

  /* Exact stock DOM anchor builders for all 14 ui-shortcuts data-testid checklist rows (main.js) */
  var SHORTCUT_ANCHOR_SPECS = [
    { checklistId: "ui-shortcuts-keys-0003", testId: "ask-question-shortcut-badge",         tag: "div",    cls: "rounded bg-border shrink-0 select-none w-4 h-4 flex items-center justify-center", locator: "parity/reverse/bundles/main.js:L17723" },
    { checklistId: "ui-shortcuts-keys-0004", testId: "ask-question-writein-shortcut-badge", tag: "div",    cls: "rounded bg-border shrink-0 select-none w-4 h-4 flex items-center justify-center", locator: "parity/reverse/bundles/main.js:L17727" },
    { checklistId: "search-nav-0004",        testId: "breadcrumb-collapsible-label",        tag: "span",   cls: "ml-1.5 flex min-w-0 items-center overflow-hidden @max-[880px]/titlebar:hidden", locator: "parity/reverse/bundles/main.js:L20076" },
    { checklistId: "search-nav-0005",        testId: "breadcrumb-name-skeleton",            tag: "span",   cls: "inline-block h-3.5 w-20 rounded bg-muted animate-pulse", locator: "parity/reverse/bundles/main.js:L21978" },
    { checklistId: "search-nav-0006",        testId: "breadcrumb-segment",                  tag: "a",      cls: "no-underline focus-visible:![--tw-ring-inset:inset]", locator: "parity/reverse/bundles/main.js:L20077" },
    { checklistId: "ui-shortcuts-keys-0005", testId: "empty-file-open-shortcut",            tag: "span",   cls: "shrink-0 whitespace-nowrap text-sm text-muted-foreground", locator: "parity/reverse/bundles/main.js:L23139" },
    { checklistId: "search-nav-0007",        testId: "palette-conversation-icon",           tag: "svg",    cls: "shrink-0", locator: "parity/reverse/bundles/main.js:L19969" },
    { checklistId: "search-nav-0008",        testId: "palette-delete-button",               tag: "button", cls: "agy-fastpick-delete-btn", locator: "parity/reverse/bundles/main.js:L19953" },
    { checklistId: "search-nav-0009",        testId: "palette-filter-archived",             tag: "span",   cls: "agy-fastpick-filter-opt", locator: "parity/reverse/bundles/main.js:L19987" },
    { checklistId: "search-nav-0010",        testId: "palette-filter-scheduled",            tag: "span",   cls: "agy-fastpick-filter-opt", locator: "parity/reverse/bundles/main.js:L19988" },
    { checklistId: "search-nav-0011",        testId: "palette-filter-unread",               tag: "span",   cls: "agy-fastpick-filter-opt", locator: "parity/reverse/bundles/main.js:L19987" },
    { checklistId: "search-nav-0012",        testId: "palette-sort-last_updated",           tag: "span",   cls: "agy-fastpick-sort-opt", locator: "parity/reverse/bundles/main.js:L19986" },
    { checklistId: "search-nav-0013",        testId: "palette-sort-last_user_prompt",       tag: "span",   cls: "agy-fastpick-sort-opt", locator: "parity/reverse/bundles/main.js:L19986" },
    { checklistId: "ui-shortcuts-keys-0006", testId: "sidebar-row-shortcut-badge",          tag: "div",    cls: "agy-row-shortcut-badge absolute top-0 bottom-0 right-0 pl-7 flex items-center justify-end z-20 opacity-0 pointer-events-none", locator: "parity/reverse/bundles/main.js:L20197" }
  ];

  function createStockAnchorElement(doc, testId, text) {
    var spec = SHORTCUT_ANCHOR_SPECS.find(function (a) { return a.testId === testId; });
    if (!spec || !doc) return null;
    var el = doc.createElement(spec.tag);
    el.setAttribute("data-testid", spec.testId);
    el.className = spec.cls;
    if (text != null) el.textContent = String(text);
    return el;
  }

  /* Reference hubZoom.js constants (parity/reverse/asar/dist/hubZoom.js:9-10) */
  var ZOOM_LEVEL_KEY = "zoomLevel";
  var ZOOM_STEP = 0.5;

  function CsgShortcutsController(opts) {
    opts = opts || {};
    this.shortcuts = opts.shortcuts || DEFAULT_SHORTCUTS.slice();
    this.zoomLevel = 0;
    try {
      if (typeof localStorage !== "undefined") {
        var savedZoom = parseFloat(localStorage.getItem(ZOOM_LEVEL_KEY));
        if (Number.isFinite(savedZoom)) this.zoomLevel = savedZoom;
      }
    } catch (_) {}
    this.conversations = (opts.conversations || CAPTURED_CONVERSATIONS).map(function (c, i) {
      return Object.assign({ updatedRank: i, promptRank: i, unread: i % 3 === 0, archived: false, scheduled: false }, c);
    });
    this.sortBy = "last_updated";
    this.activeFilters = [];
    this.filterMenuOpen = false;
    this.onAction = opts.onAction || null;
    this.paletteOpen = false;
    this.overlayOpen = false;
    this.mode = FASTPICK_MODES[0]; /* Default: Conversations (07_search_modal.png) */
    this.query = "";
    this.highlightedIndex = 0;
    this.expandedGroups = {};
    this.lastBackspaceTs = -Infinity;
    this.renderedItems = [];
    this.els = {};
  }

  CsgShortcutsController.prototype.setSortBy = function (sortKey) {
    if (sortKey !== "last_updated" && sortKey !== "last_user_prompt") return false;
    this.sortBy = sortKey;
    this.filterMenuOpen = false;
    this.renderResults();
    return true;
  };

  CsgShortcutsController.prototype.toggleFilter = function (filterKey) {
    if (filterKey !== "unread" && filterKey !== "archived" && filterKey !== "scheduled") return false;
    var idx = this.activeFilters.indexOf(filterKey);
    if (idx === -1) this.activeFilters.push(filterKey);
    else this.activeFilters.splice(idx, 1);
    this.filterMenuOpen = false;
    this.renderResults();
    return true;
  };

  CsgShortcutsController.prototype.deleteConversation = function (convId) {
    var before = this.conversations.length;
    this.conversations = this.conversations.filter(function (c) { return c.id !== convId; });
    if (this.conversations.length !== before) {
      this.renderResults();
      return true;
    }
    return false;
  };

  CsgShortcutsController.prototype.applyZoomAction = function (action) {
    /* Exact parity/reverse/asar/dist/hubZoom.js:68-82 (ZOOM_STEP=0.5, ZOOM_LEVEL_KEY="zoomLevel") */
    var next = 0;
    if (action === "in") next = this.zoomLevel + ZOOM_STEP;
    else if (action === "out") next = this.zoomLevel - ZOOM_STEP;
    else next = 0;
    this.zoomLevel = Math.round(next * 100) / 100;
    var scale = Math.pow(1.2, this.zoomLevel);
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.style.setProperty("--app-font-scale", String(Math.round(scale * 10000) / 10000));
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(ZOOM_LEVEL_KEY, String(this.zoomLevel));
      }
    } catch (_) {}
    return { zoomLevel: this.zoomLevel, zoomFactor: Math.round(scale * 10000) / 10000 };
  };

  CsgShortcutsController.prototype.dispatchAction = function (actionId, payload) {
    /* Palette & overlay DOM actions matching g_shortcuts_events[] in csg_uikit_shortcuts.c */
    if (actionId === "palette.close") { this.closePalette(); return { actionId: actionId, target: "palette:close", payload: payload || null, timestamp: Date.now() }; }
    if (actionId === "palette.togglePrefixMenu") { if (this.els.prefixMenu) this.els.prefixMenu.hidden = !this.els.prefixMenu.hidden; return { actionId: actionId, target: "palette:togglePrefixMenu", payload: payload || null, timestamp: Date.now() }; }
    if (actionId === "palette.updateQuery") { this.query = (payload && payload.query) || ""; this.highlightedIndex = 0; this.renderResults(); return { actionId: actionId, target: "palette:updateQuery", payload: payload || null, timestamp: Date.now() }; }
    if (actionId === "palette.executeSelected") { this.activateIndex(this.highlightedIndex); return { actionId: actionId, target: "palette:executeSelected", payload: payload || null, timestamp: Date.now() }; }
    if (actionId === "palette.toggleSortFilter") {
      this.filterMenuOpen = !this.filterMenuOpen;
      return { actionId: actionId, target: "palette:toggleSortFilter", payload: { open: this.filterMenuOpen, sortBy: this.sortBy, filters: this.activeFilters.slice() }, timestamp: Date.now() };
    }
    if (actionId === "palette.deleteConversation" && payload && payload.id) {
      var removed = this.deleteConversation(payload.id);
      return { actionId: actionId, target: "palette:deleteConversation", payload: { id: payload.id, removed: removed }, timestamp: Date.now() };
    }
    if (actionId === "palette.expandGroup") { this.expandedGroups[(payload && payload.groupId) || "conversations"] = true; this.renderResults(); return { actionId: actionId, target: "palette:expandGroup", payload: payload || null, timestamp: Date.now() }; }
    if (actionId === "overlay.closeShortcuts") { this.closeShortcutsOverlay(); return { actionId: actionId, target: "overlay:closeShortcuts", payload: payload || null, timestamp: Date.now() }; }

    var entry = this.shortcuts.find(function (s) { return s.actionId === actionId; });
    var target = (entry && entry.target) || ("action:" + actionId);

    /* 1. Built-in palette, overlay, new conversation, and inline terminal pane targets */
    if (actionId === "openNewConversation") {
      if (typeof CustomEvent === "function" && typeof global.dispatchEvent === "function") {
        global.dispatchEvent(new CustomEvent("csg:new-conversation", { detail: { action: actionId, source: "shortcut" } }));
      }
    } else if (actionId === "toggleBottomPane" || actionId === "openNewTerminalTab" || actionId === "createSplitTerminal") {
      if (typeof CustomEvent === "function" && typeof global.dispatchEvent === "function") {
        global.dispatchEvent(new CustomEvent("csg:toggle-terminal-pane", { detail: { action: actionId } }));
      }
    } else if (target.indexOf("palette:") === 0) {
      var pref = target.slice("palette:".length);
      var mode = FASTPICK_MODES.find(function (m) { return m.prefixes.indexOf(pref) !== -1; }) || FASTPICK_MODES[1];
      this.openPalette(mode.id);
      if (typeof CustomEvent === "function" && typeof global.dispatchEvent === "function") {
        global.dispatchEvent(new CustomEvent("csg:open-command-palette", {
          detail: { actionId: actionId, prefix: pref, mode: mode.id }
        }));
      }
    } else if (target === "overlay:shortcuts") {
      this.toggleShortcutsOverlay();
      if (typeof CustomEvent === "function" && typeof global.dispatchEvent === "function") {
        global.dispatchEvent(new CustomEvent("csg:open-shortcuts-overlay", {
          detail: { actionId: actionId, open: this.overlayOpen }
        }));
      }
    } else if (target.indexOf("route:") === 0) {
      var route = target.slice("route:".length);
      if (global.csgRouter && typeof global.csgRouter.navigate === "function") {
        global.csgRouter.navigate(route);
      } else if (typeof global.location !== "undefined") {
        global.location.hash = "#" + route;
      }
    } else if (target.indexOf("ipc:") === 0) {
      var channel = target.slice("ipc:".length);
      if (channel === "window:zoom-in" || channel === "menu:hub-zoom-in") {
        payload = Object.assign({}, payload || {}, this.applyZoomAction("in"));
      } else if (channel === "window:zoom-out" || channel === "menu:hub-zoom-out") {
        payload = Object.assign({}, payload || {}, this.applyZoomAction("out"));
      } else if (channel === "window:reset-zoom" || channel === "menu:hub-reset-zoom") {
        payload = Object.assign({}, payload || {}, this.applyZoomAction("reset"));
      }
      if (global.electronNative && typeof global.electronNative.send === "function") {
        global.electronNative.send(channel, payload || {});
      } else if (global.csgBridge && typeof global.csgBridge.invoke === "function") {
        global.csgBridge.invoke(channel, payload || {});
      }
    } else if (global.csgBridge && typeof global.csgBridge.dispatchAction === "function") {
      global.csgBridge.dispatchAction(actionId, payload || {});
    }

    var matchedShortcut = (payload && payload.shortcut) || (entry ? displayHint(entry) : "");
    var detail = { actionId: actionId, shortcut: matchedShortcut, target: target, payload: payload || null, timestamp: Date.now() };
    if (typeof CustomEvent === "function") {
      if (typeof global.dispatchEvent === "function") {
        global.dispatchEvent(new CustomEvent("csg:shortcut", { detail: { actionId: actionId, shortcut: matchedShortcut, target: target } }));
      }
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("csg:shortcut-action", { detail: detail }));
      }
    }
    if (typeof this.onAction === "function") {
      this.onAction(detail);
    }
    return detail;
  };

  CsgShortcutsController.prototype.mount = function (root) {
    var self = this;
    this.els.backdrop = root.querySelector("#csg-fastpick-backdrop");
    this.els.prefixBtn = root.querySelector("#csg-fastpick-prefix");
    this.els.prefixLabel = root.querySelector("[data-fastpick-prefix-label]");
    this.els.prefixMenu = root.querySelector("[data-fastpick-prefix-menu]");
    this.els.input = root.querySelector("#csg-fastpick-input");
    this.els.listbox = root.querySelector("#csg-fastpick-listbox");
    this.els.overlay = root.querySelector("#csg-shortcuts-overlay");
    this.els.overlayList = root.querySelector("[data-shortcuts-overlay-list]");
    this.els.overlayClose = root.querySelector("#csg-shortcuts-close");

    if (this.els.backdrop) {
      this.els.backdrop.addEventListener("mousedown", function (e) {
        if (e.target === self.els.backdrop) self.closePalette();
      });
    }

    if (this.els.prefixBtn && this.els.prefixMenu) {
      this.els.prefixMenu.innerHTML = "";
      FASTPICK_MODES.forEach(function (m) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "agy-fastpick-prefix-opt";
        btn.setAttribute("data-prefix-option", m.title);
        btn.textContent = m.title;
        btn.addEventListener("click", function () {
          self.setMode(m.id);
          self.els.prefixMenu.hidden = true;
          if (self.els.input) self.els.input.focus();
        });
        self.els.prefixMenu.appendChild(btn);
      });
      this.els.prefixBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        self.els.prefixMenu.hidden = !self.els.prefixMenu.hidden;
      });
    }

    if (this.els.input) {
      this.els.input.addEventListener("input", function (e) {
        var val = e.target.value;
        /* Auto-switch mode on prefix match (e.g. typing ">" switches to Commands) */
        for (var i = 0; i < FASTPICK_MODES.length; i++) {
          var m = FASTPICK_MODES[i];
          for (var j = 0; j < m.prefixes.length; j++) {
            var p = m.prefixes[j];
            if (val.toLowerCase().indexOf(p) === 0) {
              self.setMode(m.id);
              self.query = val.slice(p.length).trimStart();
              self.els.input.value = self.query;
              self.highlightedIndex = 0;
              self.renderResults();
              return;
            }
          }
        }
        self.query = val;
        self.highlightedIndex = 0;
        self.renderResults();
      });

      this.els.input.addEventListener("keydown", function (e) {
        self.handlePaletteKeydown(e);
      });

      this.els.input.addEventListener("submit", function (e) {
        e.preventDefault();
        self.dispatchAction("palette.executeSelected");
      });
    }

    if (this.els.overlayClose) {
      this.els.overlayClose.addEventListener("click", function () {
        self.closeShortcutsOverlay();
      });
    }
    if (this.els.overlay) {
      this.els.overlay.addEventListener("mousedown", function (e) {
        if (e.target === self.els.overlay) self.closeShortcutsOverlay();
      });
    }

    CsgShortcutsController.prototype.handleGlobalKeydown = function (e) {
      if (isBrowserReservedKey(e)) return null;
      if (typeof document !== "undefined" && document.documentElement) {
        if ((IS_MAC && e.key === "Meta") || (!IS_MAC && e.key === "Control")) {
          document.documentElement.setAttribute("data-sidebar-modifier-held", "true");
        }
      }
      if (this.overlayOpen && e.key === "Escape") {
        if (typeof e.preventDefault === "function") e.preventDefault();
        this.closeShortcutsOverlay();
        return null;
      }
      if (this.paletteOpen && e.key === "Escape") {
        if (typeof e.preventDefault === "function") e.preventDefault();
        this.closePalette();
        return null;
      }

      /* Match against registered shortcuts */
      var inInput = isTextInput(e.target);
      for (var i = 0; i < this.shortcuts.length; i++) {
        var entry = this.shortcuts[i];
        var combos = IS_MAC ? entry.macOS : entry.winLinux;
        if (!combos || combos.length === 0) continue;
        for (var j = 0; j < combos.length; j++) {
          var spec = parseCombo(combos[j], IS_MAC);
          if (!matchesEvent(e, spec)) continue;
          /* Allow modifier shortcuts inside inputs; block bare-key shortcuts inside inputs */
          if (inInput && !spec.ctrl && !spec.meta && !spec.alt) continue;
          if (typeof e.preventDefault === "function") e.preventDefault();
          if (typeof e.stopPropagation === "function") e.stopPropagation();
          return this.dispatchAction(entry.actionId, { shortcut: combos[j] });
        }
      }
      return null;
    };

    /* Global keydown + modifier-held sidebar hint tracking */
    document.addEventListener("keydown", function (e) {
      self.handleGlobalKeydown(e);
    }, true);

    document.addEventListener("keyup", function (e) {
      if ((IS_MAC && e.key === "Meta") || (!IS_MAC && e.key === "Control")) {
        document.documentElement.removeAttribute("data-sidebar-modifier-held");
      }
    });
    window.addEventListener("blur", function () {
      document.documentElement.removeAttribute("data-sidebar-modifier-held");
    });

    this.renderResults();
    this.renderShortcutsOverlay();
  };

  CsgShortcutsController.prototype.setMode = function (modeId) {
    var m = FASTPICK_MODES.find(function (x) { return x.id === modeId; }) || FASTPICK_MODES[0];
    this.mode = m;
    if (this.els.prefixLabel) this.els.prefixLabel.textContent = m.title;
    if (this.els.input) this.els.input.placeholder = m.placeholder;
    if (this.els.prefixMenu) {
      var opts = this.els.prefixMenu.querySelectorAll(".agy-fastpick-prefix-opt");
      opts.forEach(function (o) {
        o.setAttribute("aria-selected", o.textContent === m.title ? "true" : "false");
      });
    }
    this.highlightedIndex = 0;
    this.renderResults();
  };

  CsgShortcutsController.prototype.openPalette = function (modeId) {
    if (modeId) this.setMode(modeId);
    this.paletteOpen = true;
    if (this.els.backdrop) this.els.backdrop.hidden = false;
    if (this.els.prefixMenu) this.els.prefixMenu.hidden = true;
    this.renderResults();
    if (this.els.input) {
      this.els.input.focus();
      this.els.input.select();
    }
  };

  CsgShortcutsController.prototype.closePalette = function () {
    this.paletteOpen = false;
    if (this.els.backdrop) this.els.backdrop.hidden = true;
    if (this.els.prefixMenu) this.els.prefixMenu.hidden = true;
  };

  CsgShortcutsController.prototype.toggleShortcutsOverlay = function () {
    this.overlayOpen = !this.overlayOpen;
    if (this.els.overlay) this.els.overlay.hidden = !this.overlayOpen;
    if (this.overlayOpen) this.renderShortcutsOverlay();
  };

  CsgShortcutsController.prototype.closeShortcutsOverlay = function () {
    this.overlayOpen = false;
    if (this.els.overlay) this.els.overlay.hidden = true;
  };

  CsgShortcutsController.prototype.buildGroups = function () {
    var q = (this.query || "").trim().toLowerCase();
    var filterFn = function (text) { return !q || (text || "").toLowerCase().indexOf(q) !== -1; };

    if (this.mode.id === "Conversations") {
      var self = this;
      var convs = this.conversations.filter(function (c) {
        if (!filterFn(c.title + " " + c.subtitle)) return false;
        if (self.activeFilters.indexOf("unread") !== -1 && !c.unread) return false;
        if (self.activeFilters.indexOf("archived") !== -1 && !c.archived) return false;
        if (self.activeFilters.indexOf("scheduled") !== -1 && !c.scheduled) return false;
        return true;
      }).sort(function (a, b) {
        return self.sortBy === "last_user_prompt" ? (b.promptRank - a.promptRank) : (a.updatedRank - b.updatedRank);
      }).map(function (c) {
        return {
          id: c.id,
          label: c.title,
          subtitle: c.subtitle,
          detail: c.detail,
          actionId: "openConvoPicker",
          payload: { conversationId: c.id, title: c.title }
        };
      });
      if (convs.length === 0) return [];
      var maxInitial = 13;
      var expanded = !!this.expandedGroups["conversations"];
      var visible = expanded ? convs : convs.slice(0, maxInitial);
      return [{
        id: "conversations",
        barrier: null,
        items: visible,
        showMoreCount: expanded ? 0 : Math.max(0, convs.length - maxInitial)
      }];
    }

    if (this.mode.id === "Commands") {
      var byCat = { navigation: [], conversation: [], layout: [], other: [] };
      this.shortcuts.forEach(function (s) {
        if (s.hideFromCommandPalette) return;
        if (!filterFn(s.label + " " + s.actionId + " " + s.category)) return;
        var bucket = byCat[s.category] || byCat.other;
        bucket.push({
          id: "cmd:" + s.actionId,
          label: s.label,
          subtitle: s.actionId,
          shortcut: displayHint(s),
          actionId: s.actionId
        });
      });
      var labels = { navigation: "Navigation", conversation: "Conversation", layout: "Layout & Terminal", other: "Other Commands" };
      var groups = [];
      ["navigation", "conversation", "layout", "other"].forEach(function (cat) {
        if (byCat[cat].length > 0) {
          groups.push({ id: "cat:" + cat, barrier: { type: "label", label: labels[cat] }, items: byCat[cat], showMoreCount: 0 });
        }
      });
      return groups;
    }

    if (this.mode.id === "Settings") {
      var settingsItems = [
        { id: "set:general",   label: "General Settings",   subtitle: "/settings", actionId: "settings.open", payload: { tab: "General" } },
        { id: "set:shortcuts", label: "Keyboard Shortcuts", subtitle: "/settings", actionId: "openShortcutsOverlay" },
        { id: "set:plugins",   label: "Installed Plugins",  subtitle: "/plugins/installed", actionId: "plugins.browse" }
      ].filter(function (x) { return filterFn(x.label + " " + x.subtitle); });
      return settingsItems.length ? [{ id: "settings", barrier: { type: "label", label: "Settings" }, items: settingsItems, showMoreCount: 0 }] : [];
    }

    /* Files / Projects / Code Search */
    var routeItems = CAPTURED_ROUTES.filter(filterFn).map(function (r) {
      return { id: "route:" + r, label: r, subtitle: "Captured route", actionId: "files.open", payload: { route: r } };
    });
    return routeItems.length ? [{ id: "routes", barrier: { type: "label", label: this.mode.title }, items: routeItems, showMoreCount: 0 }] : [];
  };

  CsgShortcutsController.prototype.renderResults = function () {
    var self = this;
    if (!this.els.listbox) return;
    var groups = this.buildGroups();
    this.renderedItems = [];
    this.els.listbox.innerHTML = "";

    if (groups.length === 0) {
      var empty = document.createElement("div");
      empty.id = "csg-fastpick-empty";
      empty.className = "agy-fastpick-empty";
      var p = document.createElement("p");
      p.textContent = "No results found";
      empty.appendChild(p);
      this.els.listbox.appendChild(empty);
      return;
    }

    var flatIndex = 0;
    groups.forEach(function (g, gi) {
      var groupEl = document.createElement("div");
      if (gi === 0) groupEl.id = "csg-fastpick-group-0";
      groupEl.className = "agy-fastpick-group";
      groupEl.setAttribute("role", "group");

      if (g.barrier) {
        if (g.barrier.type === "label") {
          var lbl = document.createElement("div");
          lbl.className = "agy-fastpick-barrier-label";
          lbl.textContent = g.barrier.label;
          groupEl.appendChild(lbl);
        } else if (gi > 0) {
          var line = document.createElement("div");
          line.className = "agy-fastpick-barrier-line";
          groupEl.appendChild(line);
        }
      }

      g.items.forEach(function (item) {
        var idx = flatIndex++;
        self.renderedItems.push({ kind: "item", item: item });
        var row = document.createElement("div");
        row.className = "agy-fastpick-item";
        row.setAttribute("role", "option");
        row.setAttribute("data-item-id", item.id);
        row.setAttribute("data-index", String(idx));
        if (idx === self.highlightedIndex) row.setAttribute("data-highlighted", "true");

        var left = document.createElement("div");
        left.className = "agy-fastpick-item-left";
        var titleRow = document.createElement("div");
        titleRow.className = "agy-fastpick-item-title-row";

        var labelSpan = document.createElement("span");
        labelSpan.className = "agy-fastpick-item-label";
        labelSpan.textContent = item.label;
        titleRow.appendChild(labelSpan);

        if (item.subtitle) {
          var subSpan = document.createElement("span");
          subSpan.className = "agy-fastpick-item-subtitle";
          subSpan.textContent = item.subtitle;
          titleRow.appendChild(subSpan);
        }
        left.appendChild(titleRow);
        row.appendChild(left);

        var right = document.createElement("div");
        right.className = "agy-fastpick-item-right";
        if (item.shortcut) {
          var kbd = document.createElement("kbd");
          kbd.className = "agy-shortcut-keycap";
          if (IS_MAC) kbd.setAttribute("data-compact-glyphs", "true");
          kbd.textContent = item.shortcut;
          right.appendChild(kbd);
        }
        if (item.detail) {
          var det = document.createElement("span");
          det.className = "agy-fastpick-item-detail";
          det.textContent = item.detail;
          right.appendChild(det);
        }
        row.appendChild(right);

        row.addEventListener("mouseenter", function () {
          self.setHighlighted(idx);
        });
        row.addEventListener("click", function () {
          self.activateIndex(idx);
        });
        groupEl.appendChild(row);
      });

      if (g.showMoreCount > 0) {
        var smIdx = flatIndex++;
        self.renderedItems.push({ kind: "showMore", groupId: g.id });
        var sm = document.createElement("div");
        if (gi === 0) sm.id = "csg-fastpick-show-more";
        sm.className = "agy-fastpick-show-more";
        sm.setAttribute("role", "option");
        sm.setAttribute("data-index", String(smIdx));
        if (smIdx === self.highlightedIndex) sm.setAttribute("data-highlighted", "true");
        sm.textContent = "Show " + g.showMoreCount + " more...";
        sm.addEventListener("click", function () {
          self.expandedGroups[g.id] = true;
          self.renderResults();
        });
        groupEl.appendChild(sm);
      }

      self.els.listbox.appendChild(groupEl);
    });

    var emptyNode = document.createElement("div");
    emptyNode.id = "csg-fastpick-empty";
    emptyNode.className = "agy-fastpick-empty";
    emptyNode.hidden = true;
    var emptyP = document.createElement("p");
    emptyP.textContent = "No results found";
    emptyNode.appendChild(emptyP);
    this.els.listbox.appendChild(emptyNode);

    if (this.highlightedIndex >= this.renderedItems.length) {
      this.highlightedIndex = Math.max(0, this.renderedItems.length - 1);
      this.syncHighlightDom();
    }
  };

  CsgShortcutsController.prototype.setHighlighted = function (idx) {
    if (this.renderedItems.length === 0) return;
    this.highlightedIndex = Math.max(0, Math.min(idx, this.renderedItems.length - 1));
    this.syncHighlightDom();
  };

  CsgShortcutsController.prototype.syncHighlightDom = function () {
    if (!this.els.listbox) return;
    var nodes = this.els.listbox.querySelectorAll("[data-index]");
    for (var i = 0; i < nodes.length; i++) {
      var match = Number(nodes[i].getAttribute("data-index")) === this.highlightedIndex;
      if (match) {
        nodes[i].setAttribute("data-highlighted", "true");
        if (typeof nodes[i].scrollIntoView === "function") {
          nodes[i].scrollIntoView({ block: "nearest" });
        }
      } else {
        nodes[i].removeAttribute("data-highlighted");
      }
    }
  };

  CsgShortcutsController.prototype.activateIndex = function (idx) {
    var entry = this.renderedItems[idx];
    if (!entry) return;
    if (entry.kind === "showMore") {
      this.expandedGroups[entry.groupId] = true;
      this.renderResults();
      return;
    }
    this.closePalette();
    this.dispatchAction(entry.item.actionId, entry.item.payload || { id: entry.item.id });
  };

  CsgShortcutsController.prototype.handlePaletteKeydown = function (e) {
    /* Exact FastPick keyboard semantics from main.js r_d/s_d @10019484..10025500 */
    if (e.key === "ArrowDown") {
      e.preventDefault();
      this.setHighlighted(this.highlightedIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      this.setHighlighted(this.highlightedIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      this.activateIndex(this.highlightedIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.closePalette();
    } else if (e.key === "Backspace" && this.els.input && this.els.input.value.length === 0) {
      var now = performance.now();
      if (!e.repeat && now - this.lastBackspaceTs >= 500) {
        this.setMode("Conversations");
        e.preventDefault();
      }
      this.lastBackspaceTs = now;
    }
  };

  CsgShortcutsController.prototype.renderShortcutsOverlay = function () {
    if (!this.els.overlayList) return;
    this.els.overlayList.innerHTML = "";
    var byCat = { navigation: [], conversation: [], layout: [], other: [] };
    this.shortcuts.forEach(function (s) {
      var combos = IS_MAC ? s.macOS : s.winLinux;
      if (!combos || combos.length === 0) return;
      (byCat[s.category] || byCat.other).push(s);
    });
    var titles = { navigation: "Navigation", conversation: "Conversation & Composer", layout: "Layout & Terminal", other: "Editor & Other" };
    ["navigation", "conversation", "layout", "other"].forEach(function (cat) {
      if (byCat[cat].length === 0) return;
      var sec = document.createElement("div");
      var h = document.createElement("div");
      h.className = "agy-fastpick-barrier-label";
      h.textContent = titles[cat];
      sec.appendChild(h);

      byCat[cat].forEach(function (s) {
        var row = document.createElement("div");
        row.className = "agy-shortcuts-row";
        var lbl = document.createElement("span");
        lbl.textContent = s.label;
        row.appendChild(lbl);

        var keys = document.createElement("span");
        keys.className = "agy-shortcuts-keys";
        var combos = IS_MAC ? s.macOS : s.winLinux;
        combos.forEach(function (c) {
          var kbd = document.createElement("kbd");
          kbd.className = "agy-shortcut-keycap";
          if (IS_MAC) kbd.setAttribute("data-compact-glyphs", "true");
          kbd.textContent = c;
          keys.appendChild(kbd);
        });
        row.appendChild(keys);
        sec.appendChild(row);
      });
      this.els.overlayList.appendChild(sec);
    }, this);
  };

  global.CsgShortcutsController = CsgShortcutsController;
  global.CSG_FASTPICK_MODES = FASTPICK_MODES;
  global.CSG_DEFAULT_SHORTCUTS = DEFAULT_SHORTCUTS;
  global.CSG_SHORTCUT_ANCHOR_SPECS = SHORTCUT_ANCHOR_SPECS;
  global.csgCreateShortcutAnchor = createStockAnchorElement;
})(typeof window !== "undefined" ? window : globalThis);
