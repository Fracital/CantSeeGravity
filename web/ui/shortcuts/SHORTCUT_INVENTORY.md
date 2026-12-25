# Antigravity Keyboard Shortcuts & Command Palette Inventory

Grounded 100% in `/home/dev/src/cantseegravity/parity/` (zero invented bindings).

## Summary

- **Core `jra` / `sk` / `ygf` actions (`parity/reverse/bundles/main.js`)**: 96 total (70 with default keybindings, 26 palette-only / user-bindable)
- **Additional captured shortcuts** (Electron `menu.js`, `computerTray.js`, `proceedPlanArtifact`, Settings modal composer send toggles, FastPick navigation): 9
- **Total inventory entries**: 105
- **`parity/reverse/bundles/prism_bundle.js`**: 0 shortcut/keybinding registrations (syntax highlighter bundle only).

## DOM Cross-Check & Discrepancies

| Source | Finding | Agreement Status |
| --- | --- | --- |
| `parity/dom/live_dom.json` @21503 | `<kbd data-testid="new-conversation-shortcut">Ctrl+Shift+O</kbd>` on New Conversation button | **AGREES** with `ygf.openNewConversation` (`Ctrl+N` / `Ctrl+Shift+O` / `Ctrl+Shift+L`). `Ctrl+Shift+O` is shown because `Ctrl+N` is browser-reserved (`disableInWeb`). |
| `parity/dom/menus/diffs/08_settings_modal.json` | `Enter` / `Shift+Enter` and `Ctrl+Enter` composer send toggles | **DOM-ONLY PREFERENCE**: Not bound in `ygf` (`submitPrompt` is unbound by default); stored as a General Settings preference. |
| `parity/dom/controls.json` (86 controls) | 0 inline shortcut strings | **EXPECTED**: Sidebar `.agy-sidebar-shortcut-hint` `<kbd>` nodes are `hidden` until `:hover` or `[data-sidebar-modifier-held="true"]`. |
| `parity/reverse/bundles/main.js` + `asar/dist/menu.js` | 69 other bound `ygf` shortcuts + 5 Electron menu accelerators + `proceedPlanArtifact` | **BUNDLE-ONLY** (not visible in static baseline DOM because Shortcuts Overlay was not open during capture). |

## Command Palette Surface Geometry & CSS (`07_search_modal.png` & `07_search_modal.json`)

- **Viewport**: `1829 x 983`
- **Trigger button**: `Search Conversations` at `x=146, y=20, w=28, h=28`
- **Dialog (`role="dialog"`, `.agy-fastpick.surface-glass`)**: `x=595, y=246` (`25vh` top offset), `w=640` (`40rem`), `h=531`
- **Results Listbox (`role="listbox"`)**: `x=596, y=284, w=638, h=492` (`max-h-[50vh]`, `p-1`, `gap-1`, `overflow-y-auto`)
- **Recycled CSS rules (`parity/css/stylesheets/compiled_tailwind.css`)**: `.agy-fastpick.surface-glass` (`background-color: var(--card)` `#131317`, `backdrop-filter: blur(40px) saturate(1.8)`), `.surface-glass` (`border-color: var(--glass-border)` `rgb(255 255 255 / 0.085)`), `.agy-shortcut-keycap` (`height: calc(1.125rem * var(--app-font-scale, 1))`, `border-radius: 9999px`, `background-color: color-mix(in srgb, var(--foreground) 9%, transparent)`).

## Complete Shortcut Table

| # | Action ID | Label | Scope | Category | Windows / Linux | macOS | Dispatch Target | Source & Locator |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `acceptAgentStep` | Accept Step | conversation | other | `Alt+Enter` | `⌥Enter` | `action:acceptAgentStep` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 2 | `rejectAgentStep` | Reject Step | conversation | other | `Alt+Shift+Backspace` | `⌥⇧Backspace` | `action:rejectAgentStep` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 3 | `toggleModelSelector` | Toggle Model Selector | composer | conversation | `Ctrl+/` | `⌘/` | `action:toggleModelSelector` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 4 | `startVoiceRecording` | Start Voice Recording | composer | conversation | `Ctrl+M` | `⌃M` | `action:startVoiceRecording` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 5 | `stopVoiceRecording` | Stop Voice Recording | composer | other | `M` | `M` | `action:stopVoiceRecording` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 6 | `toggleVoiceRecording` | Toggle Voice Recording | composer | conversation | `Ctrl+M` | `⌃M` | `action:toggleVoiceRecording` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 7 | `toggleVoiceMute` | Mute Voice Mic | composer | conversation | `Alt+M` | `⌥M` | `action:toggleVoiceMute` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 8 | `toggleVoiceAgentMute` | Mute Voice Speaker | composer | conversation | `Alt+Shift+M` | `⌥⇧M` | `action:toggleVoiceAgentMute` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 9 | `toggleBottomPane` | Toggle Terminal | window | layout | `Ctrl+J / Ctrl+`` | `⌘J / ⌃`` | `action:toggleBottomPane` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 10 | `toggleFileWordWrap` | Toggle Word Wrap | editor | other | `Alt+Z` | `⌥Z` | `action:toggleFileWordWrap` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 11 | `toggleProjectSelector` | Toggle Project Selector | composer | conversation | `Ctrl+;` | `⌘;` | `action:toggleProjectSelector` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 12 | `toggleEnvironmentSelector` | Toggle Environment Selector | composer | conversation | `Ctrl+.` | `⌘.` | `action:toggleEnvironmentSelector` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 13 | `toggleAuxPane` | Toggle Side Panel | window | layout | `Ctrl+Shift+B / Ctrl+Alt+B` | `⇧⌘B / ⌥⌘B` | `action:toggleAuxPane` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 14 | `toggleMaximizeAuxPane` | Toggle Maximize Side Panel | window | layout | `Ctrl+Shift+M` | `⇧⌘M` | `action:toggleMaximizeAuxPane` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 15 | `toggleOverviewPanel` | Toggle Overview Panel | window | layout | `Ctrl+Alt+O` | `⌥⌘O` | `action:toggleOverviewPanel` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 16 | `openNewConversation` | New Conversation | global | navigation | `Ctrl+N / Ctrl+Shift+O / Ctrl+Shift+L` | `⌘N / ⇧⌘O / ⇧⌘L` | `action:openNewConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 17 | `openNewWindow` | New Window | window | navigation | `Ctrl+Shift+N` | `⇧⌘N` | `ipc:menu:new-window` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 18 | `closeTab` | Close Tab | window | navigation | `Ctrl+W` | `⌘W` | `action:closeTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 19 | `settings.open` | Open Settings | settings | navigation | `Ctrl+,` | `⌘,` | `route:/settings` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 20 | `settings.search` | Search Settings | settings | navigation | `Ctrl+Alt+,` | `⌥⌘Comma` | `route:/settings?search=1` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 21 | `createSplitTerminal` | Split Terminal | terminal | layout | `Ctrl+Shift+5` | `⌘\` | `action:createSplitTerminal` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 22 | `splitConvoVertical` | Split Conversation Vertically | conversation | conversation | `Ctrl+Shift+D` | `⇧⌘D` | `action:splitConvoVertical` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 23 | `splitConvoHorizontal` | Split Conversation Horizontally | conversation | conversation | `Ctrl+D` | `⌘D` | `action:splitConvoHorizontal` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 24 | `equalizeSplitPanes` | Equalize Split Panes | window | other | `*(unbound)*` | `*(unbound)*` | `action:equalizeSplitPanes` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 25 | `openNewTerminalTab` | New Terminal Tab | terminal | layout | `Ctrl+Shift+Backquote` | `⌃⇧Backquote` | `action:openNewTerminalTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 26 | `openNewAuxTab` | New Tab | window | navigation | `Ctrl+T` | `⌘T` | `action:openNewAuxTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 27 | `reopenClosedAuxTab` | Reopen Closed Tab | window | navigation | `Ctrl+Shift+T` | `⇧⌘T` | `action:reopenClosedAuxTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 28 | `openCommandPalette` | File Picker | global | navigation | `Ctrl+P` | `⌘P` | `palette:files:` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 29 | `openCommandPaletteWithPrefix` | Open Command Palette | global | navigation | `Ctrl+Shift+P` | `⇧⌘P` | `palette:>` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 30 | `openConvoPicker` | Open Conversation Picker | global | navigation | `Ctrl+K` | `⌘K` | `palette:conversations:` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 31 | `openConvoPickerV2` | Search Conversations | global | navigation | `Ctrl+Alt+K` | `⌥⌘K` | `palette:conversations:` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 32 | `openWorkspaceSelector` | Open Workspace Selector | global | navigation | `Ctrl+Shift+K` | `⇧⌘K` | `palette:projects:` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 33 | `openInCider` | Open in Cider | global | navigation | `Alt+Shift+C` | `⌥⇧C` | `action:openInCider` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 34 | `mentionSelection` | Add to Chat | editor | other | `*(unbound)*` | `*(unbound)*` | `action:mentionSelection` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 35 | `insertMentionSelection` | Add to Chat | editor | conversation | `Ctrl+L / Ctrl+I` | `⌘L / ⌘I` | `action:insertMentionSelection` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 36 | `insertQuoteSelection` | Quote Selection | editor | other | `Ctrl+L / Ctrl+I` | `⌘L / ⌘I` | `action:insertQuoteSelection` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 37 | `insertSideQuestionSelection` | Side Question Selection | editor | conversation | `Ctrl+E` | `⌘E` | `action:insertSideQuestionSelection` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 38 | `insertCodeSearchSelection` | Open in Code Search | editor | conversation | `Alt+C` | `⌥C` | `action:insertCodeSearchSelection` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 39 | `artifactStartComment` | Comment on Selection | editor | conversation | `C / Ctrl+Alt+M` | `C / ⌥⌘M` | `action:artifactStartComment` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 40 | `focusInput` | Focus Input | composer | conversation | `Ctrl+L / Ctrl+I` | `⌘L / ⌘I` | `action:focusInput` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 41 | `zoomIn` | Zoom In | window | layout | `*(unbound)*` | `*(unbound)*` | `ipc:menu:hub-zoom-in` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 42 | `zoomOut` | Zoom Out | window | layout | `*(unbound)*` | `*(unbound)*` | `ipc:menu:hub-zoom-out` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 43 | `zoomReset` | Reset Zoom | window | layout | `*(unbound)*` | `*(unbound)*` | `ipc:menu:hub-reset-zoom` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 44 | `findInPane` | Find in Pane | editor | conversation | `Ctrl+F` | `⌘F` | `action:findInPane` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 45 | `goBack` | Go Back | window | navigation | `Ctrl+[` | `⌘[` | `action:goBack` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 46 | `goForward` | Go Forward | window | navigation | `Ctrl+]` | `⌘]` | `action:goForward` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 47 | `codeSearch` | Code Search | global | conversation | `Ctrl+Shift+F` | `⇧⌘F` | `palette:search:` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 48 | `openScheduledTasks` | Automations | global | navigation | `*(unbound)*` | `*(unbound)*` | `route:/automations` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 49 | `conversation.selectNext` | Select Next Conversation | conversation | navigation | `Alt+ArrowDown` | `⌥ArrowDown` | `action:conversation.selectNext` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 50 | `conversation.selectPrevious` | Select Previous Conversation | conversation | navigation | `Alt+ArrowUp` | `⌥ArrowUp` | `action:conversation.selectPrevious` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 51 | `sidebar.selectItem1` | Select Sidebar Item 1 | global | other | `Ctrl+1` | `⌘1` | `action:sidebar.selectItem1` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 52 | `sidebar.selectItem2` | Select Sidebar Item 2 | global | other | `Ctrl+2` | `⌘2` | `action:sidebar.selectItem2` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 53 | `sidebar.selectItem3` | Select Sidebar Item 3 | global | other | `Ctrl+3` | `⌘3` | `action:sidebar.selectItem3` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 54 | `sidebar.selectItem4` | Select Sidebar Item 4 | global | other | `Ctrl+4` | `⌘4` | `action:sidebar.selectItem4` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 55 | `sidebar.selectItem5` | Select Sidebar Item 5 | global | other | `Ctrl+5` | `⌘5` | `action:sidebar.selectItem5` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 56 | `sidebar.selectItem6` | Select Sidebar Item 6 | global | other | `Ctrl+6` | `⌘6` | `action:sidebar.selectItem6` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 57 | `sidebar.selectItem7` | Select Sidebar Item 7 | global | other | `Ctrl+7` | `⌘7` | `action:sidebar.selectItem7` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 58 | `sidebar.selectItem8` | Select Sidebar Item 8 | global | other | `Ctrl+8` | `⌘8` | `action:sidebar.selectItem8` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 59 | `sidebar.selectItem9` | Select Sidebar Item 9 | global | other | `Ctrl+9` | `⌘9` | `action:sidebar.selectItem9` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 60 | `conversation.moveUp` | Move Conversation Up | conversation | navigation | `Alt+Shift+ArrowUp` | `⌥⇧ArrowUp` | `action:conversation.moveUp` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 61 | `conversation.moveDown` | Move Conversation Down | conversation | navigation | `Alt+Shift+ArrowDown` | `⌥⇧ArrowDown` | `action:conversation.moveDown` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 62 | `openShortcutsOverlay` | Open Keyboard Shortcuts | global | navigation | `Ctrl+Shift+/` | `⌥⌘Slash` | `action:openShortcutsOverlay` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 63 | `terminal.sendSelectionToAgent` | Terminal: Add to Chat | terminal | layout | `Ctrl+L` | `⌘L` | `action:terminal.sendSelectionToAgent` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 64 | `refreshGcert` | Refresh gcert Credentials | global | other | `*(unbound)*` | `*(unbound)*` | `action:refreshGcert` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 65 | `sidebar.toggleSidebar` | Toggle Sidebar | global | layout | `Ctrl+B` | `⌘B` | `action:sidebar.toggleSidebar` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 66 | `sidebar.feedback` | Provide Feedback | global | other | `*(unbound)*` | `*(unbound)*` | `action:sidebar.feedback` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 67 | `conversationView.copyConversationMarkdown` | Copy Conversation Markdown | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.copyConversationMarkdown` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 68 | `conversationView.archiveConversation` | Archive This Conversation | conversation | conversation | `Ctrl+Alt+A` | `⌥⌘A` | `action:conversationView.archiveConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 69 | `conversationView.pinConversation` | Pin This Conversation | conversation | conversation | `Alt+Shift+P` | `⌥⌘P` | `action:conversationView.pinConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 70 | `conversationView.unpinConversation` | Unpin This Conversation | conversation | other | `Alt+Shift+P` | `⌥⌘P` | `action:conversationView.unpinConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 71 | `conversationView.resolveConversation` | Resolve / Return to Inbox | conversation | conversation | `Ctrl+Alt+R` | `⌥⌘R` | `action:conversationView.resolveConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 72 | `conversationView.findInConversation` | Find in Conversation | conversation | conversation | `Ctrl+F` | `⌘F` | `action:conversationView.findInConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 73 | `conversations.markAllAsRead` | Mark All as Read | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversations.markAllAsRead` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 74 | `conversationView.markAsRead` | Mark This Conversation as Read | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.markAsRead` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 75 | `conversationView.markAsUnread` | Mark This Conversation as Unread | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.markAsUnread` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 76 | `conversationView.renameConversation` | Rename This Conversation | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.renameConversation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 77 | `conversationView.moveToNewGroup` | Move to New Group | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.moveToNewGroup` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 78 | `conversationView.removeFromGroup` | Remove from Group | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.removeFromGroup` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 79 | `conversationView.openTrajectoryDebugView` | Open Trajectory Debug View | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.openTrajectoryDebugView` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 80 | `conversationView.copyConversationId` | Copy Conversation ID | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.copyConversationId` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 81 | `conversationView.copyTrajectoryId` | Copy Trajectory ID | conversation | other | `*(unbound)*` | `*(unbound)*` | `action:conversationView.copyTrajectoryId` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 82 | `conversationView.jumpToPreviousTurn` | Jump to Previous Prompt | conversation | conversation | `Ctrl+Alt+BracketLeft / [` | `⌥⌘BracketLeft / [` | `action:conversationView.jumpToPreviousTurn` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 83 | `conversationView.jumpToNextTurn` | Jump to Next Prompt | conversation | conversation | `Ctrl+Alt+BracketRight / ]` | `⌥⌘BracketRight / ]` | `action:conversationView.jumpToNextTurn` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 84 | `downloadDiagnostics` | Download Diagnostics | global | other | `*(unbound)*` | `*(unbound)*` | `action:downloadDiagnostics` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 85 | `toggleTheme` | Toggle Between Light/Dark Themes | global | other | `*(unbound)*` | `*(unbound)*` | `action:toggleTheme` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 86 | `sshRemote.connectToHost` | Connect to SSH Host... | global | other | `*(unbound)*` | `*(unbound)*` | `ipc:ssh:connect` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 87 | `sshRemote.stopServer` | Stop SSH Server... | global | other | `*(unbound)*` | `*(unbound)*` | `ipc:ssh:stop-server` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 88 | `sshRemote.switchToThisComputer` | Switch to This Computer | global | other | `*(unbound)*` | `*(unbound)*` | `ipc:ssh:open-local-window` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 89 | `auxPane.selectPreviousTab` | Previous Side Panel Tab | window | navigation | `Ctrl+Shift+Tab / Ctrl+Shift+Comma` | `⌃⇧Tab / ⇧⌘Comma` | `action:auxPane.selectPreviousTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 90 | `auxPane.selectNextTab` | Next Side Panel Tab | window | navigation | `Ctrl+Tab / Ctrl+Shift+Period` | `⌃Tab / ⇧⌘Period` | `action:auxPane.selectNextTab` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 91 | `sidebar.collapseAllFolders` | Collapse All Folders | global | other | `*(unbound)*` | `*(unbound)*` | `action:sidebar.collapseAllFolders` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 92 | `sidebar.expandAllFolders` | Expand All Folders | global | other | `*(unbound)*` | `*(unbound)*` | `action:sidebar.expandAllFolders` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 93 | `selectAllInView` | Select All | editor | other | `Ctrl+A` | `⌘A` | `action:selectAllInView` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 94 | `terminalSelectAll` | Select All | terminal | layout | `Ctrl+Shift+A` | `⌘A / ⌃⇧A` | `action:terminalSelectAll` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 95 | `cancelInvocation` | Cancel Generation | conversation | conversation | `Ctrl+D` | `⌃C` | `action:cancelInvocation` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 96 | `submitPrompt` | Submit Prompt (Alternate to Enter) | composer | conversation | `*(unbound)*` | `*(unbound)*` | `action:submitPrompt` | `parity/reverse/bundles/main.js` (jra@2114629, sk@2119197, ygf@15030962) |
| 97 | `proceedPlanArtifact` | Proceed with Plan | editor | conversation | `Ctrl+Enter` | `⌘Enter` | `action:proceedPlanArtifact` | `parity/reverse/bundles/main.js` (Jud@8835130) |
| 98 | `electron.toggleDevTools` | Toggle Developer Tools | window | layout | `Ctrl+Shift+I` | `⌥⌘I` | `ipc:menu:hub-toggle-devtools` | `parity/reverse/asar/dist/menu.js` (L74 (hub-toggle-devtools)) |
| 99 | `electron.zoomReset` | Actual Size | window | layout | `Ctrl+0` | `⌘0` | `ipc:menu:hub-reset-zoom` | `parity/reverse/asar/dist/menu.js` (L203 (hub-reset-zoom)) |
| 100 | `electron.zoomIn` | Zoom In | window | layout | `Ctrl++ / Ctrl+=` | `⌘+ / ⌘=` | `ipc:menu:hub-zoom-in` | `parity/reverse/asar/dist/menu.js` (L213,L224 (hub-zoom-in / hub-zoom-in-equal)) |
| 101 | `electron.zoomOut` | Zoom Out | window | layout | `Ctrl+-` | `⌘-` | `ipc:menu:hub-zoom-out` | `parity/reverse/asar/dist/menu.js` (L235 (hub-zoom-out)) |
| 102 | `composer.sendMessage` | Send Message (Enter / Ctrl+Enter) | composer | conversation | `Enter / Ctrl+Enter` | `Enter / ⌘Enter` | `action:composer.sendMessage` | `parity/dom/menus/diffs/08_settings_modal.json` (Settings > General > Keyboard shortcuts (x=1189,y=481 & x=1241,y=481)) |
| 103 | `composer.insertNewline` | Insert New Line | composer | conversation | `Shift+Enter` | `⇧Enter` | `action:composer.insertNewline` | `parity/dom/menus/diffs/08_settings_modal.json` (Settings > General > Keyboard shortcuts (Press Enter to send, Shift+Enter for a new line.)) |
| 104 | `palette.navigate` | Command Palette Navigation (Up/Down/Home/End/Enter/Esc/Backspace) | palette | navigation | `ArrowDown / ArrowUp / Home / End / Enter / Ctrl+Enter / Escape / Backspace` | `ArrowDown / ArrowUp / Home / End / Enter / ⌘Enter / Escape / Backspace` | `palette:navigate` | `parity/reverse/bundles/main.js` (FastPick r_d/s_d @10019484..10025500) |
| 105 | `computerUse.stopAll` | Stop All Computer Use Agents (Configurable Global Shortcut) | global | other | `(user-configured globalShortcut)` | `(user-configured globalShortcut)` | `ipc:computer:stopAll` | `parity/reverse/asar/dist/computer/computerTray.js` (L186 (globalShortcut.register(o.stopAllShortcut))) |
