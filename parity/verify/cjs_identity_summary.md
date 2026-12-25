# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 43
Verdicts: identical=40, differing=3, missing=0

## Summary Table

| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |
| accounts | @ui-accounts | 68 | 75 | 0 / 0 | 0 / 28 | 0 / 0 / 0 | 0.5 | identical |
| agents | @ui-agents | 89 | 94 | 0 / 0 | 0 / 29 | 0 / 0 / 0 | 0 | identical |
| assets | @ui-assets | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | identical |
| automations | @ui-automations | 77 | 77 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| brand | @ui-brand | 11 | 11 | 0 / 0 | 0 / 2 | 0 / 0 / 0 | 0.02 | identical |
| browser | @ui-browser | 72 | 72 | 0 / 0 | 0 / 31 | 0 / 0 / 0 | 0 | identical |
| chat | @ui-chat | 39 | 39 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 13.12 | differing |
| chat-runtime | @chat-runtime | 36 | 36 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0.01 | identical |
| chrome | @ui-chrome | 87 | 87 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| composer | @ui-composer | 40 | 45 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 1 | identical |
| ctx-app | @ctx-app | 86 | 86 | 0 / 0 | 0 / 65 | 0 / 0 / 0 | 0 | identical |
| ctx-chat | @ctx-chat | 25 | 25 | 0 / 0 | 0 / 97 | 0 / 0 / 0 | 0 | identical |
| ctx-editor | @ctx-editor | 11 | 11 | 0 / 0 | 0 / 77 | 0 / 0 / 0 | 0 | identical |
| ctx-files | @ctx-files | 13 | 13 | 0 / 0 | 0 / 100 | 0 / 0 / 0 | 0 | identical |
| dialogs | @ui-dialogs | 75 | 75 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0 | identical |
| editor | @ui-editor | 64 | 64 | 0 / 0 | 0 / 24 | 0 / 0 / 0 | 0.04 | identical |
| footer | @ui-footer | 48 | 48 | 0 / 0 | 0 / 21 | 0 / 0 / 0 | 0.01 | identical |
| grid | @ui-grid | 37 | 37 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| grid-a | @ui-grid-a | 68 | 68 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| grid-b | @ui-grid-b | 48 | 48 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0.01 | identical |
| header | @ui-header | 36 | 36 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |
| hmr | @hmr | 4 | 4 | 0 / 0 | 0 / 1 | 0 / 0 / 0 | 0 | identical |
| ipc | @ui-ipc | 26 | 26 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| kali | @ui-kali | 41 | 41 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| mcp | @ui-mcp | 123 | 123 | 0 / 0 | 0 / 35 | 0 / 0 / 0 | 0 | identical |
| menus | @ui-menus | 128 | 128 | 0 / 0 | 0 / 52 | 0 / 0 / 0 | 0 | identical |
| modelpop | @ui-modelpop | 67 | 92 | 0 / 0 | 0 / 25 | 0 / 0 / 0 | 0.01 | identical |
| mods | @ui-mods | 49 | 49 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |
| mods-port | @mods-port | 30 | 30 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| motion | @ui-motion | 5 | 5 | 0 / 0 | 0 / 3 | 0 / 0 / 0 | 0 | identical |
| onboarding | @ui-onboarding | 57 | 57 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0 | identical |
| orchestrator | @orchestrator | 20 | 20 | 0 / 0 | 0 / 4 | 0 / 0 / 0 | 0.64 | identical |
| pwa | @pwa-install | 4 | 4 | 0 / 0 | 0 / 1 | 0 / 0 / 0 | 0 | identical |
| qr | @orchestrator | 8 | 8 | 0 / 0 | 0 / 3 | 0 / 0 / 0 | 0 | identical |
| remote | @Main Worker | 5 | 5 | 0 / 0 | 0 / 3 | 0 / 0 / 0 | 0 | identical |
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 0 | identical |
| shell | @ui-shell | 153 | 170 | 0 / 17 | 0 / 11 | 0 / 0 / 0 | 37 | differing |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 126 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 101 | 101 | 0 / 0 | 0 / 30 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 60 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 0 | 0 | identical |
| terminal | @ui-terminal | 39 | 53 | 0 / 14 | 0 / 16 | 0 / 0 / 0 | 0 | differing |

## Per-Pair Mismatch Details

### chat (@ui-chat) - differing
- Worst geometry delta (29/39 nodes matched in live DOM): csg-act-time-0 (src/uikit/chat/csg_uikit_chat.c:177) C=[1039.3,1108.58,214.64,17.14] JS=[1039.3,1108.91,201.52,17.14] max_delta=13.12px

### shell (@ui-shell) - differing
- JS-only nodes (17): csg-sidebar-ssh-footer (web/ui/shell/shell_hydrate.js:3202), sidebar-ssh-host-button (web/ui/shell/shell_hydrate.js:3204), titlebar-more-menu (web/ui/shell/shell_hydrate.js:1484), breadcrumb-segment (web/ui/shell/shell_hydrate.js:2061), conversation-navigator (web/ui/shell/shell_hydrate.js:2077), conversation-navigator-group (web/ui/shell/shell_hydrate.js:2084) ...
- Worst geometry delta (138/153 nodes matched in live DOM): conversation-list-sidebar (src/uikit/shell/csg_uikit_shell.c:80) C=[0,204,256,715] JS=[0,204,256,678] max_delta=37px
- Capture geometry deltas (1): antigravity.agentSidePanelInputBox (src/uikit/shell/csg_uikit_shell.c:550) C=[655.5,873,768,86] cap[817]=[655,833,768,118] delta=40px

### terminal (@ui-terminal) - differing
- JS-only nodes (14): status-loading-spinner (web/ui/terminal/overview_panel.js:64), subagent-node (web/ui/terminal/overview_panel.js:71), subagent-stop (web/ui/terminal/overview_panel.js:75), overview-panel-host (web/ui/terminal/overview_panel.js:123), overview-panel-settled-sentinel (web/ui/terminal/overview_panel.js:125), overview-panel-host-gutter (web/ui/terminal/overview_panel.js:126) ...
- Worst geometry delta (39/39 nodes matched in live DOM): bottom-terminal-panel (src/uikit/terminal/csg_uikit_terminal.c:26) C=[0,663,1829,320] JS=[0,663,1829,320] max_delta=0px

