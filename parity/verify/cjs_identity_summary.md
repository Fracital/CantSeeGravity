# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 43
Verdicts: identical=42, differing=1, missing=0

## Summary Table

| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |
| accounts | @ui-accounts | 69 | 76 | 0 / 0 | 0 / 28 | 0 / 0 / 0 | 0.5 | identical |
| agents | @ui-agents | 89 | 94 | 0 / 0 | 0 / 29 | 0 / 0 / 0 | 0 | identical |
| assets | @ui-assets | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | identical |
| automations | @ui-automations | 77 | 77 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| brand | @ui-brand | 11 | 11 | 0 / 0 | 0 / 2 | 0 / 0 / 0 | 0.02 | identical |
| browser | @ui-browser | 72 | 72 | 0 / 0 | 0 / 31 | 0 / 0 / 0 | 0 | identical |
| chat | @ui-chat | 39 | 39 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |
| chat-runtime | @chat-runtime | 36 | 36 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0.01 | identical |
| chrome | @ui-chrome | 86 | 86 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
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
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 0.95 | identical |
| shell | @ui-shell | 133 | 133 | 0 / 0 | 0 / 11 | 0 / 3 / 0 | 1836 | differing |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 126 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 97 | 97 | 0 / 0 | 0 / 30 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 60 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 0 | 0 | identical |
| terminal | @ui-terminal | 39 | 39 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |

## Per-Pair Mismatch Details

### shell (@ui-shell) - differing
- Token value mismatches vs JS (3): --border: C=rgb(255 255 255 / 0.06) (src/uikit/shell/csg_uikit_shell.c:696) vs JS=rgba(255, 255, 255, 0.05) (web/ui/shell/shell_append.css:34); --card-border: C=rgb(255 255 255 / 0.08) (src/uikit/shell/csg_uikit_shell.c:698) vs JS=rgba(255, 255, 255, 0.08) (web/ui/shell/shell_append.css:36); --sidebar-width: C=0px (src/uikit/shell/csg_uikit_shell.c:723) vs JS=256px (web/ui/shell/shell_append.css:64)
- Worst geometry delta (122/133 nodes matched in live DOM): side-panel-tab-strip-scroller (src/uikit/shell/csg_uikit_shell.c:600) C=[1836,40.5,0,30] JS=[0,891.77,0,126] max_delta=1836px
- Capture geometry deltas (1): antigravity.agentSidePanelInputBox (src/uikit/shell/csg_uikit_shell.c:550) C=[655,877,768,82] cap[817]=[655,833,768,118] delta=44px

