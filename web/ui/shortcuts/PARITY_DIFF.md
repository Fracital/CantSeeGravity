# Antigravity Shortcuts Parity Diff Table

Audits every reference shortcut in `parity/reverse/bundles/main.js` (`jra@2114629`, `sk@2119197`, `ygf@15030962`, resolved via `parity/assets/fetched/i18n/en.json`), `parity/reverse/asar/dist/menu.js`, `parity/reverse/asar/dist/computer/computerTray.js`, and `parity/dom/menus/diffs/08_settings_modal.json` against `src/uikit/shortcuts/csg_uikit_shortcuts.c` and `web/ui/shortcuts/shortcuts_dispatcher.js`.

## Root Cause of Earlier Gap (74 vs 105)

1. Initial `csg_uikit_shortcuts.c` had 74 rows (omitting 21 palette-only unbound `jra` actions, 10 bound/special actions including `startVoiceRecording`, `stopVoiceRecording`, `insertMentionSelection`, `insertQuoteSelection`, `findInPane`, `conversationView.unpinConversation`, `composer.sendMessage`, `composer.insertNewline`, `palette.navigate`, `computerUse.stopAll`, and secondary alternate combos like `Ctrl+N`, `Ctrl+Shift+L`, `Ctrl+Alt+B`, `Ctrl+\``, `Ctrl+I`, `Ctrl++`).
2. Initial `shortcuts_dispatcher.js` had 68 rows instead of all 105.
3. **Fixed now**: both `src/uikit/shortcuts/csg_uikit_shortcuts.c` (120 rows covering all 105 unique actions + all secondary combos, 114 VDOM event bindings) and `web/ui/shortcuts/shortcuts_dispatcher.js` (all 105 entries) are generated from `web/ui/shortcuts/shortcuts_inventory.json` and fire real routes (`routes.json`), IPC channels (`ipc:menu:*`, `ipc:ssh:*`, `ipc:computer:*`), palette modes (`palette:*`), or C VDOM action events.

## Summary Counts

- Total reference actions: **105** (96 `jra` + 9 extra captured)
- Status `bound` (key combo wired in C + JS + verified by firing): **78**
- Status `unbound` (palette-only / user-bindable in reference `ygf`, wired in C + JS command palette): **27**
- Status `wrong key`: **0**
- Status `wrong target`: **0**
- Status `missing`: **0**

## Complete 105-Row Parity Diff Table

| # | Reference Action (`ygf`/`jra`) | Resolved Label (`en.json`) | Ref Win/Linux | Ref macOS | `disableInWeb` | Ours (C + JS) | Dispatched Target | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `acceptAgentStep` | Accept Step | `Alt+Enter` | `Opt+Enter` | `false` | `C:ev6010 + JS:DEFAULT_SHORTCUTS[0]` | `action:acceptAgentStep` | `bound` |
| 2 | `rejectAgentStep` | Reject Step | `Alt+Shift+Backspace` | `Opt+Shift+Backspace` | `false` | `C:ev6011 + JS:DEFAULT_SHORTCUTS[1]` | `action:rejectAgentStep` | `bound` |
| 3 | `toggleModelSelector` | Toggle Model Selector | `Ctrl+/` | `Cmd+/` | `false` | `C:ev6012 + JS:DEFAULT_SHORTCUTS[2]` | `action:toggleModelSelector` | `bound` |
| 4 | `startVoiceRecording` | Start Voice Recording | `Ctrl+M` | `Ctrl+M` | `false` | `C:ev6013 + JS:DEFAULT_SHORTCUTS[3]` | `action:startVoiceRecording` | `bound` |
| 5 | `stopVoiceRecording` | Stop Voice Recording | `M` | `M` | `false` | `C:ev6014 + JS:DEFAULT_SHORTCUTS[4]` | `action:stopVoiceRecording` | `bound` |
| 6 | `toggleVoiceRecording` | Toggle Voice Recording | `Ctrl+M` | `Ctrl+M` | `false` | `C:ev6015 + JS:DEFAULT_SHORTCUTS[5]` | `action:toggleVoiceRecording` | `bound` |
| 7 | `toggleVoiceMute` | Mute Voice Mic | `Alt+M` | `Opt+M` | `false` | `C:ev6016 + JS:DEFAULT_SHORTCUTS[6]` | `action:toggleVoiceMute` | `bound` |
| 8 | `toggleVoiceAgentMute` | Mute Voice Speaker | `Alt+Shift+M` | `Opt+Shift+M` | `false` | `C:ev6017 + JS:DEFAULT_SHORTCUTS[7]` | `action:toggleVoiceAgentMute` | `bound` |
| 9 | `toggleBottomPane` | Toggle Terminal | `Ctrl+J / Ctrl+`` | `Cmd+J / Ctrl+`` | `false` | `C:ev6018 + JS:DEFAULT_SHORTCUTS[8]` | `route:/terminal-standalone` | `bound` |
| 10 | `toggleFileWordWrap` | Toggle Word Wrap | `Alt+Z` | `Opt+Z` | `false` | `C:ev6019 + JS:DEFAULT_SHORTCUTS[9]` | `action:toggleFileWordWrap` | `bound` |
| 11 | `toggleProjectSelector` | Toggle Project Selector | `Ctrl+;` | `Cmd+;` | `false` | `C:ev6020 + JS:DEFAULT_SHORTCUTS[10]` | `action:toggleProjectSelector` | `bound` |
| 12 | `toggleEnvironmentSelector` | Toggle Environment Selector | `Ctrl+.` | `Cmd+.` | `false` | `C:ev6021 + JS:DEFAULT_SHORTCUTS[11]` | `action:toggleEnvironmentSelector` | `bound` |
| 13 | `toggleAuxPane` | Toggle Side Panel | `Ctrl+Shift+B / Ctrl+Alt+B` | `Shift+Cmd+B / Opt+Cmd+B` | `false` | `C:ev6022 + JS:DEFAULT_SHORTCUTS[12]` | `action:toggleAuxPane` | `bound` |
| 14 | `toggleMaximizeAuxPane` | Toggle Maximize Side Panel | `Ctrl+Shift+M` | `Shift+Cmd+M` | `false` | `C:ev6023 + JS:DEFAULT_SHORTCUTS[13]` | `action:toggleMaximizeAuxPane` | `bound` |
| 15 | `toggleOverviewPanel` | Toggle Overview Panel | `Ctrl+Alt+O` | `Opt+Cmd+O` | `false` | `C:ev6024 + JS:DEFAULT_SHORTCUTS[14]` | `action:toggleOverviewPanel` | `bound` |
| 16 | `openNewConversation` | New Conversation | `Ctrl+N / Ctrl+Shift+L` (Ctrl+Shift+O removed per wave 9) | `Cmd+N / Shift+Cmd+L` | `false` | `C:ev6025 + JS:DEFAULT_SHORTCUTS[15]` | `action:openNewConversation` | `bound` |
| 17 | `openNewWindow` | New Window | `Ctrl+Shift+N` | `Shift+Cmd+N` | `false` | `C:ev6026 + JS:DEFAULT_SHORTCUTS[16]` | `ipc:menu:new-window` | `bound` |
| 18 | `closeTab` | Close Tab | `Ctrl+W` | `Cmd+W` | `false` | `C:ev6027 + JS:DEFAULT_SHORTCUTS[17]` | `action:closeTab` | `bound` |
| 19 | `settings.open` | Open Settings | `Ctrl+,` | `Cmd+,` | `false` | `C:ev6028 + JS:DEFAULT_SHORTCUTS[18]` | `route:/settings` | `bound` |
| 20 | `settings.search` | Search Settings | `Ctrl+Alt+,` | `Opt+Cmd+,` | `false` | `C:ev6029 + JS:DEFAULT_SHORTCUTS[19]` | `palette:settings:` | `bound` |
| 21 | `createSplitTerminal` | Split Terminal | `Ctrl+Shift+5` | `Cmd+\` | `false` | `C:ev6030 + JS:DEFAULT_SHORTCUTS[20]` | `route:/terminal-standalone` | `bound` |
| 22 | `splitConvoVertical` | Split Conversation Vertically | `Ctrl+Shift+D` | `Shift+Cmd+D` | `false` | `C:ev6031 + JS:DEFAULT_SHORTCUTS[21]` | `action:splitConvoVertical` | `bound` |
| 23 | `splitConvoHorizontal` | Split Conversation Horizontally | `Ctrl+D` | `Cmd+D` | `false` | `C:ev6032 + JS:DEFAULT_SHORTCUTS[22]` | `action:splitConvoHorizontal` | `bound` |
| 24 | `equalizeSplitPanes` | Equalize Split Panes | `(unbound)` | `(unbound)` | `false` | `C:ev6033 + JS:DEFAULT_SHORTCUTS[23]` | `action:equalizeSplitPanes` | `unbound` |
| 25 | `openNewTerminalTab` | New Terminal Tab | `Ctrl+Shift+`` | `Ctrl+Shift+`` | `false` | `C:ev6034 + JS:DEFAULT_SHORTCUTS[24]` | `route:/terminal-standalone` | `bound` |
| 26 | `openNewAuxTab` | New Tab | `Ctrl+T` | `Cmd+T` | `false` | `C:ev6035 + JS:DEFAULT_SHORTCUTS[25]` | `action:openNewAuxTab` | `bound` |
| 27 | `reopenClosedAuxTab` | Reopen Closed Tab | `Ctrl+Shift+T` | `Shift+Cmd+T` | `false` | `C:ev6036 + JS:DEFAULT_SHORTCUTS[26]` | `action:reopenClosedAuxTab` | `bound` |
| 28 | `openCommandPalette` | File Picker | `Ctrl+P` | `Cmd+P` | `false` | `C:ev6037 + JS:DEFAULT_SHORTCUTS[27]` | `palette:files:` | `bound` |
| 29 | `openCommandPaletteWithPrefix` | Open Command Palette | `Ctrl+Shift+P` | `Shift+Cmd+P` | `false` | `C:ev6038 + JS:DEFAULT_SHORTCUTS[28]` | `palette:>` | `bound` |
| 30 | `openConvoPicker` | Open Conversation Picker | `Ctrl+K` | `Cmd+K` | `false` | `C:ev6039 + JS:DEFAULT_SHORTCUTS[29]` | `palette:conversations:` | `bound` |
| 31 | `openConvoPickerV2` | Search Conversations | `Ctrl+Alt+K` | `Opt+Cmd+K` | `false` | `C:ev6040 + JS:DEFAULT_SHORTCUTS[30]` | `palette:conversations:` | `bound` |
| 32 | `openWorkspaceSelector` | Open Workspace Selector | `Ctrl+Shift+K` | `Shift+Cmd+K` | `false` | `C:ev6041 + JS:DEFAULT_SHORTCUTS[31]` | `palette:projects:` | `bound` |
| 33 | `openInCider` | Open in Cider | `Alt+Shift+C` | `Opt+Shift+C` | `false` | `C:ev6042 + JS:DEFAULT_SHORTCUTS[32]` | `action:openInCider` | `bound` |
| 34 | `mentionSelection` | Add to Chat | `(unbound)` | `(unbound)` | `false` | `C:ev6043 + JS:DEFAULT_SHORTCUTS[33]` | `action:mentionSelection` | `unbound` |
| 35 | `insertMentionSelection` | Add to Chat | `Ctrl+L / Ctrl+I` | `Cmd+L / Cmd+I` | `false` | `C:ev6044 + JS:DEFAULT_SHORTCUTS[34]` | `action:insertMentionSelection` | `bound` |
| 36 | `insertQuoteSelection` | Quote Selection | `Ctrl+L / Ctrl+I` | `Cmd+L / Cmd+I` | `false` | `C:ev6045 + JS:DEFAULT_SHORTCUTS[35]` | `action:insertQuoteSelection` | `bound` |
| 37 | `insertSideQuestionSelection` | Side Question Selection | `Ctrl+E` | `Cmd+E` | `false` | `C:ev6046 + JS:DEFAULT_SHORTCUTS[36]` | `action:insertSideQuestionSelection` | `bound` |
| 38 | `insertCodeSearchSelection` | Open in Code Search | `Alt+C` | `Opt+C` | `false` | `C:ev6047 + JS:DEFAULT_SHORTCUTS[37]` | `action:insertCodeSearchSelection` | `bound` |
| 39 | `artifactStartComment` | Comment on Selection | `C / Ctrl+Alt+M` | `C / Opt+Cmd+M` | `false` | `C:ev6048 + JS:DEFAULT_SHORTCUTS[38]` | `action:artifactStartComment` | `bound` |
| 40 | `focusInput` | Focus Input | `Ctrl+L / Ctrl+I` | `Cmd+L / Cmd+I` | `false` | `C:ev6049 + JS:DEFAULT_SHORTCUTS[39]` | `action:focusInput` | `bound` |
| 41 | `zoomIn` | Zoom In | `(unbound)` | `(unbound)` | `false` | `C:ev6050 + JS:DEFAULT_SHORTCUTS[40]` | `ipc:menu:hub-zoom-in` | `unbound` |
| 42 | `zoomOut` | Zoom Out | `(unbound)` | `(unbound)` | `false` | `C:ev6051 + JS:DEFAULT_SHORTCUTS[41]` | `ipc:menu:hub-zoom-out` | `unbound` |
| 43 | `zoomReset` | Reset Zoom | `(unbound)` | `(unbound)` | `false` | `C:ev6052 + JS:DEFAULT_SHORTCUTS[42]` | `ipc:menu:hub-reset-zoom` | `unbound` |
| 44 | `findInPane` | Find in Pane | `Ctrl+F` | `Cmd+F` | `false` | `C:ev6053 + JS:DEFAULT_SHORTCUTS[43]` | `action:findInPane` | `bound` |
| 45 | `goBack` | Go Back | `Ctrl+[` | `Cmd+[` | `false` | `C:ev6054 + JS:DEFAULT_SHORTCUTS[44]` | `action:goBack` | `bound` |
| 46 | `goForward` | Go Forward | `Ctrl+]` | `Cmd+]` | `false` | `C:ev6055 + JS:DEFAULT_SHORTCUTS[45]` | `action:goForward` | `bound` |
| 47 | `codeSearch` | Code Search | `Ctrl+Shift+F` | `Shift+Cmd+F` | `false` | `C:ev6056 + JS:DEFAULT_SHORTCUTS[46]` | `palette:search:` | `bound` |
| 48 | `openScheduledTasks` | Automations | `(unbound)` | `(unbound)` | `false` | `C:ev6057 + JS:DEFAULT_SHORTCUTS[47]` | `route:/automations` | `unbound` |
| 49 | `conversation.selectNext` | Select Next Conversation | `Alt+ArrowDown` | `Opt+ArrowDown` | `false` | `C:ev6058 + JS:DEFAULT_SHORTCUTS[48]` | `action:conversation.selectNext` | `bound` |
| 50 | `conversation.selectPrevious` | Select Previous Conversation | `Alt+ArrowUp` | `Opt+ArrowUp` | `false` | `C:ev6059 + JS:DEFAULT_SHORTCUTS[49]` | `action:conversation.selectPrevious` | `bound` |
| 51 | `sidebar.selectItem1` | Select Sidebar Item 1 | `Ctrl+1` | `Cmd+1` | `false` | `C:ev6060 + JS:DEFAULT_SHORTCUTS[50]` | `action:sidebar.selectItem1` | `bound` |
| 52 | `sidebar.selectItem2` | Select Sidebar Item 2 | `Ctrl+2` | `Cmd+2` | `false` | `C:ev6061 + JS:DEFAULT_SHORTCUTS[51]` | `action:sidebar.selectItem2` | `bound` |
| 53 | `sidebar.selectItem3` | Select Sidebar Item 3 | `Ctrl+3` | `Cmd+3` | `false` | `C:ev6062 + JS:DEFAULT_SHORTCUTS[52]` | `action:sidebar.selectItem3` | `bound` |
| 54 | `sidebar.selectItem4` | Select Sidebar Item 4 | `Ctrl+4` | `Cmd+4` | `false` | `C:ev6063 + JS:DEFAULT_SHORTCUTS[53]` | `action:sidebar.selectItem4` | `bound` |
| 55 | `sidebar.selectItem5` | Select Sidebar Item 5 | `Ctrl+5` | `Cmd+5` | `false` | `C:ev6064 + JS:DEFAULT_SHORTCUTS[54]` | `action:sidebar.selectItem5` | `bound` |
| 56 | `sidebar.selectItem6` | Select Sidebar Item 6 | `Ctrl+6` | `Cmd+6` | `false` | `C:ev6065 + JS:DEFAULT_SHORTCUTS[55]` | `action:sidebar.selectItem6` | `bound` |
| 57 | `sidebar.selectItem7` | Select Sidebar Item 7 | `Ctrl+7` | `Cmd+7` | `false` | `C:ev6066 + JS:DEFAULT_SHORTCUTS[56]` | `action:sidebar.selectItem7` | `bound` |
| 58 | `sidebar.selectItem8` | Select Sidebar Item 8 | `Ctrl+8` | `Cmd+8` | `false` | `C:ev6067 + JS:DEFAULT_SHORTCUTS[57]` | `action:sidebar.selectItem8` | `bound` |
| 59 | `sidebar.selectItem9` | Select Sidebar Item 9 | `Ctrl+9` | `Cmd+9` | `false` | `C:ev6068 + JS:DEFAULT_SHORTCUTS[58]` | `action:sidebar.selectItem9` | `bound` |
| 60 | `conversation.moveUp` | Move Conversation Up | `Alt+Shift+ArrowUp` | `Opt+Shift+ArrowUp` | `false` | `C:ev6069 + JS:DEFAULT_SHORTCUTS[59]` | `action:conversation.moveUp` | `bound` |
| 61 | `conversation.moveDown` | Move Conversation Down | `Alt+Shift+ArrowDown` | `Opt+Shift+ArrowDown` | `false` | `C:ev6070 + JS:DEFAULT_SHORTCUTS[60]` | `action:conversation.moveDown` | `bound` |
| 62 | `openShortcutsOverlay` | Open Keyboard Shortcuts | `Ctrl+Shift+/` | `Opt+Cmd+/` | `false` | `C:ev6071 + JS:DEFAULT_SHORTCUTS[61]` | `overlay:shortcuts` | `bound` |
| 63 | `terminal.sendSelectionToAgent` | Terminal: Add to Chat | `Ctrl+L` | `Cmd+L` | `false` | `C:ev6072 + JS:DEFAULT_SHORTCUTS[62]` | `action:terminal.sendSelectionToAgent` | `bound` |
| 64 | `refreshGcert` | Refresh gcert Credentials | `(unbound)` | `(unbound)` | `false` | `C:ev6073 + JS:DEFAULT_SHORTCUTS[63]` | `action:refreshGcert` | `unbound` |
| 65 | `sidebar.toggleSidebar` | Toggle Sidebar | `Ctrl+B` | `Cmd+B` | `false` | `C:ev6074 + JS:DEFAULT_SHORTCUTS[64]` | `action:sidebar.toggleSidebar` | `bound` |
| 66 | `sidebar.feedback` | Provide Feedback | `(unbound)` | `(unbound)` | `false` | `C:ev6075 + JS:DEFAULT_SHORTCUTS[65]` | `action:sidebar.feedback` | `unbound` |
| 67 | `conversationView.copyConversationMarkdown` | Copy Conversation Markdown | `(unbound)` | `(unbound)` | `false` | `C:ev6076 + JS:DEFAULT_SHORTCUTS[66]` | `action:conversationView.copyConversationMarkdown` | `unbound` |
| 68 | `conversationView.archiveConversation` | Archive This Conversation | `Ctrl+Alt+A` | `Opt+Cmd+A` | `false` | `C:ev6077 + JS:DEFAULT_SHORTCUTS[67]` | `action:conversationView.archiveConversation` | `bound` |
| 69 | `conversationView.pinConversation` | Pin This Conversation | `Alt+Shift+P` | `Opt+Cmd+P` | `false` | `C:ev6078 + JS:DEFAULT_SHORTCUTS[68]` | `action:conversationView.pinConversation` | `bound` |
| 70 | `conversationView.unpinConversation` | Unpin This Conversation | `Alt+Shift+P` | `Opt+Cmd+P` | `false` | `C:ev6079 + JS:DEFAULT_SHORTCUTS[69]` | `action:conversationView.unpinConversation` | `bound` |
| 71 | `conversationView.resolveConversation` | Resolve / Return to Inbox | `Ctrl+Alt+R` | `Opt+Cmd+R` | `false` | `C:ev6080 + JS:DEFAULT_SHORTCUTS[70]` | `action:conversationView.resolveConversation` | `bound` |
| 72 | `conversationView.findInConversation` | Find in Conversation | `Ctrl+F` | `Cmd+F` | `false` | `C:ev6081 + JS:DEFAULT_SHORTCUTS[71]` | `action:conversationView.findInConversation` | `bound` |
| 73 | `conversations.markAllAsRead` | Mark All as Read | `(unbound)` | `(unbound)` | `false` | `C:ev6082 + JS:DEFAULT_SHORTCUTS[72]` | `action:conversations.markAllAsRead` | `unbound` |
| 74 | `conversationView.markAsRead` | Mark This Conversation as Read | `(unbound)` | `(unbound)` | `false` | `C:ev6083 + JS:DEFAULT_SHORTCUTS[73]` | `action:conversationView.markAsRead` | `unbound` |
| 75 | `conversationView.markAsUnread` | Mark This Conversation as Unread | `(unbound)` | `(unbound)` | `false` | `C:ev6084 + JS:DEFAULT_SHORTCUTS[74]` | `action:conversationView.markAsUnread` | `unbound` |
| 76 | `conversationView.renameConversation` | Rename This Conversation | `(unbound)` | `(unbound)` | `false` | `C:ev6085 + JS:DEFAULT_SHORTCUTS[75]` | `action:conversationView.renameConversation` | `unbound` |
| 77 | `conversationView.moveToNewGroup` | Move to New Group | `(unbound)` | `(unbound)` | `false` | `C:ev6086 + JS:DEFAULT_SHORTCUTS[76]` | `action:conversationView.moveToNewGroup` | `unbound` |
| 78 | `conversationView.removeFromGroup` | Remove from Group | `(unbound)` | `(unbound)` | `false` | `C:ev6087 + JS:DEFAULT_SHORTCUTS[77]` | `action:conversationView.removeFromGroup` | `unbound` |
| 79 | `conversationView.openTrajectoryDebugView` | Open Trajectory Debug View | `(unbound)` | `(unbound)` | `false` | `C:ev6088 + JS:DEFAULT_SHORTCUTS[78]` | `action:conversationView.openTrajectoryDebugView` | `unbound` |
| 80 | `conversationView.copyConversationId` | Copy Conversation ID | `(unbound)` | `(unbound)` | `false` | `C:ev6089 + JS:DEFAULT_SHORTCUTS[79]` | `action:conversationView.copyConversationId` | `unbound` |
| 81 | `conversationView.copyTrajectoryId` | Copy Trajectory ID | `(unbound)` | `(unbound)` | `false` | `C:ev6090 + JS:DEFAULT_SHORTCUTS[80]` | `action:conversationView.copyTrajectoryId` | `unbound` |
| 82 | `conversationView.jumpToPreviousTurn` | Jump to Previous Prompt | `Ctrl+Alt+[ / [` | `Opt+Cmd+[ / [` | `false` | `C:ev6091 + JS:DEFAULT_SHORTCUTS[81]` | `action:conversationView.jumpToPreviousTurn` | `bound` |
| 83 | `conversationView.jumpToNextTurn` | Jump to Next Prompt | `Ctrl+Alt+] / ]` | `Opt+Cmd+] / ]` | `false` | `C:ev6092 + JS:DEFAULT_SHORTCUTS[82]` | `action:conversationView.jumpToNextTurn` | `bound` |
| 84 | `downloadDiagnostics` | Download Diagnostics | `(unbound)` | `(unbound)` | `false` | `C:ev6093 + JS:DEFAULT_SHORTCUTS[83]` | `action:downloadDiagnostics` | `unbound` |
| 85 | `toggleTheme` | Toggle Between Light/Dark Themes | `(unbound)` | `(unbound)` | `false` | `C:ev6094 + JS:DEFAULT_SHORTCUTS[84]` | `action:toggleTheme` | `unbound` |
| 86 | `sshRemote.connectToHost` | Connect to SSH Host... | `(unbound)` | `(unbound)` | `false` | `C:ev6095 + JS:DEFAULT_SHORTCUTS[85]` | `ipc:ssh:connect` | `unbound` |
| 87 | `sshRemote.stopServer` | Stop SSH Server... | `(unbound)` | `(unbound)` | `false` | `C:ev6096 + JS:DEFAULT_SHORTCUTS[86]` | `ipc:ssh:stop-server` | `unbound` |
| 88 | `sshRemote.switchToThisComputer` | Switch to This Computer | `(unbound)` | `(unbound)` | `false` | `C:ev6097 + JS:DEFAULT_SHORTCUTS[87]` | `ipc:ssh:open-local-window` | `unbound` |
| 89 | `auxPane.selectPreviousTab` | Previous Side Panel Tab | `Ctrl+Shift+Tab / Ctrl+Shift+,` | `Ctrl+Shift+Tab / Shift+Cmd+,` | `false` | `C:ev6098 + JS:DEFAULT_SHORTCUTS[88]` | `action:auxPane.selectPreviousTab` | `bound` |
| 90 | `auxPane.selectNextTab` | Next Side Panel Tab | `Ctrl+Tab / Ctrl+Shift+.` | `Ctrl+Tab / Shift+Cmd+.` | `false` | `C:ev6099 + JS:DEFAULT_SHORTCUTS[89]` | `action:auxPane.selectNextTab` | `bound` |
| 91 | `sidebar.collapseAllFolders` | Collapse All Folders | `(unbound)` | `(unbound)` | `false` | `C:ev6100 + JS:DEFAULT_SHORTCUTS[90]` | `action:sidebar.collapseAllFolders` | `unbound` |
| 92 | `sidebar.expandAllFolders` | Expand All Folders | `(unbound)` | `(unbound)` | `false` | `C:ev6101 + JS:DEFAULT_SHORTCUTS[91]` | `action:sidebar.expandAllFolders` | `unbound` |
| 93 | `selectAllInView` | Select All | `Ctrl+A` | `Cmd+A` | `false` | `C:ev6102 + JS:DEFAULT_SHORTCUTS[92]` | `action:selectAllInView` | `bound` |
| 94 | `terminalSelectAll` | Select All | `Ctrl+Shift+A` | `Cmd+A / Ctrl+Shift+A` | `false` | `C:ev6103 + JS:DEFAULT_SHORTCUTS[93]` | `action:terminalSelectAll` | `bound` |
| 95 | `cancelInvocation` | Cancel Generation | `Ctrl+D` | `Ctrl+C` | `false` | `C:ev6104 + JS:DEFAULT_SHORTCUTS[94]` | `action:cancelInvocation` | `bound` |
| 96 | `submitPrompt` | Submit Prompt (Alternate to Enter) | `(unbound)` | `(unbound)` | `false` | `C:ev6105 + JS:DEFAULT_SHORTCUTS[95]` | `action:submitPrompt` | `unbound` |
| 97 | `proceedPlanArtifact` | Proceed with Plan | `Ctrl+Enter` | `Cmd+Enter` | `false` | `C:ev6106 + JS:DEFAULT_SHORTCUTS[96]` | `action:proceedPlanArtifact` | `bound` |
| 98 | `electron.toggleDevTools` | Toggle Developer Tools | `Ctrl+Shift+I` | `Opt+Cmd+I` | `true` | `C:ev6107 + JS:DEFAULT_SHORTCUTS[97]` | `ipc:menu:hub-toggle-devtools` | `bound` |
| 99 | `electron.zoomReset` | Actual Size | `Ctrl+0` | `Cmd+0` | `true` | `C:ev6108 + JS:DEFAULT_SHORTCUTS[98]` | `ipc:menu:hub-reset-zoom` | `bound` |
| 100 | `electron.zoomIn` | Zoom In | `Ctrl++ / Ctrl+=` | `Cmd++ / Cmd+=` | `true` | `C:ev6109 + JS:DEFAULT_SHORTCUTS[99]` | `ipc:menu:hub-zoom-in` | `bound` |
| 101 | `electron.zoomOut` | Zoom Out | `Ctrl+-` | `Cmd+-` | `true` | `C:ev6110 + JS:DEFAULT_SHORTCUTS[100]` | `ipc:menu:hub-zoom-out` | `bound` |
| 102 | `composer.sendMessage` | Send Message (Enter / Ctrl+Enter) | `Enter / Ctrl+Enter` | `Enter / Cmd+Enter` | `false` | `C:ev6111 + JS:DEFAULT_SHORTCUTS[101]` | `action:composer.sendMessage` | `bound` |
| 103 | `composer.insertNewline` | Insert New Line | `Shift+Enter` | `Shift+Enter` | `false` | `C:ev6112 + JS:DEFAULT_SHORTCUTS[102]` | `action:composer.insertNewline` | `bound` |
| 104 | `palette.navigate` | Command Palette Navigation (Up/Down/Home/End/Enter/Esc/Backspace) | `ArrowDown / ArrowUp / Home / End / Enter / Ctrl+Enter / Escape / Backspace` | `ArrowDown / ArrowUp / Home / End / Enter / Cmd+Enter / Escape / Backspace` | `false` | `C:ev6113 + JS:DEFAULT_SHORTCUTS[103]` | `palette:navigate` | `bound` |
| 105 | `computerUse.stopAll` | Stop All Computer Use Agents (Configurable Global Shortcut) | `(unbound)` | `(unbound)` | `true` | `C:ev6114 + JS:DEFAULT_SHORTCUTS[104]` | `ipc:computer:stopAll` | `unbound` |
