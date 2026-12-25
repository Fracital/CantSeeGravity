# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 41
Verdicts: identical=35, differing=6, missing=0

## Summary Table

| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |
| accounts | @ui-accounts | 65 | 72 | 0 / 0 | 0 / 28 | 0 / 0 / 0 | 0.5 | identical |
| agents | @ui-agents | 84 | 89 | 0 / 0 | 0 / 27 | 0 / 0 / 0 | 0 | identical |
| assets | @ui-assets | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | identical |
| automations | @ui-automations | 77 | 77 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| brand | @ui-brand | 11 | 11 | 0 / 0 | 0 / 2 | 0 / 0 / 0 | 0.02 | identical |
| browser | @ui-browser | 72 | 72 | 0 / 0 | 0 / 31 | 0 / 0 / 0 | 0 | identical |
| chat | @ui-chat | 39 | 39 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |
| chat-runtime | @chat-runtime | 36 | 36 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0.01 | identical |
| chrome | @ui-chrome | 86 | 86 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| composer | @ui-composer | 40 | 45 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 2 | differing |
| ctx-app | @ctx-app | 86 | 86 | 0 / 0 | 0 / 65 | 0 / 0 / 0 | 1578 | differing |
| ctx-chat | @ctx-chat | 25 | 25 | 0 / 0 | 0 / 97 | 0 / 0 / 0 | 0 | identical |
| ctx-editor | @ctx-editor | 11 | 11 | 0 / 0 | 0 / 77 | 0 / 0 / 0 | 0 | identical |
| ctx-files | @ctx-files | 13 | 13 | 0 / 0 | 0 / 100 | 0 / 0 / 0 | 0 | identical |
| dialogs | @ui-dialogs | 57 | 57 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0 | identical |
| editor | @ui-editor | 64 | 64 | 0 / 0 | 0 / 24 | 0 / 0 / 0 | 0.05 | identical |
| footer | @ui-footer | 48 | 48 | 0 / 0 | 0 / 21 | 0 / 0 / 0 | 0.01 | identical |
| grid | @ui-grid | 37 | 37 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| grid-a | @ui-grid-a | 68 | 68 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| grid-b | @ui-grid-b | 48 | 48 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0.01 | identical |
| header | @ui-header | 36 | 36 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 1578 | differing |
| hmr | @hmr | 4 | 4 | 0 / 0 | 0 / 1 | 0 / 0 / 0 | 0 | identical |
| ipc | @ui-ipc | 26 | 26 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| kali | @ui-kali | 41 | 41 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| mcp | @ui-mcp | 123 | 123 | 0 / 0 | 0 / 35 | 0 / 0 / 0 | 0 | identical |
| menus | @ui-menus | 128 | 130 | 0 / 2 | 0 / 52 | 0 / 0 / 0 | 0 | differing |
| modelpop | @ui-modelpop | 67 | 92 | 0 / 0 | 0 / 25 | 0 / 0 / 0 | 0.34 | identical |
| mods | @ui-mods | 49 | 49 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |
| mods-port | @mods-port | 30 | 30 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| motion | @ui-motion | 5 | 5 | 0 / 0 | 0 / 3 | 0 / 0 / 0 | 0 | identical |
| onboarding | @ui-onboarding | 57 | 57 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0 | identical |
| orchestrator | @orchestrator | 20 | 20 | 0 / 0 | 0 / 4 | 0 / 0 / 0 | 0.64 | identical |
| pwa | @pwa-install | 4 | 4 | 0 / 0 | 0 / 1 | 0 / 0 / 0 | 0 | identical |
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 1721 | differing |
| shell | @ui-shell | 114 | 116 | 0 / 2 | 0 / 11 | 0 / 0 / 0 | 910 | differing |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 126 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 97 | 97 | 0 / 0 | 0 / 30 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 60 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 0 | 0 | identical |
| terminal | @ui-terminal | 39 | 39 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |

## Per-Pair Mismatch Details

### composer (@ui-composer) - differing
- Worst geometry delta (40/40 nodes matched in live DOM): csg-composer-footer-left (src/uikit/composer/csg_uikit_composer.c:306) C=[662,916,608.98,28] JS=[662,916,610.98,28] max_delta=2px

### ctx-app (@ctx-app) - differing
- Worst geometry delta (86/86 nodes matched in live DOM): hdr_more_plugins (src/uikit/ports/ctx-app/csg_uikit_ctx_app.c:601) C=[1582,43,170,27] JS=[3160,82,170,27] max_delta=1578px

### header (@ui-header) - differing
- Worst geometry delta (36/36 nodes matched in live DOM): header-more-menu-popup (src/uikit/header/csg_uikit_header.c:173) C=[1577,38,180,37] JS=[3155,77,180,37] max_delta=1578px

### menus (@ui-menus) - differing
- JS-only nodes (2): app-logo-menu-trigger (web/ui/menus/menus_runtime.js:24), titlebar-more-actions (web/ui/menus/menus_runtime.js:25)
- Worst geometry delta (92/128 nodes matched in live DOM): csg-menus-root (src/uikit/menus/csg_uikit_menus.c:339) C=[0,0,1829,983] JS=[0,0,1829,983] max_delta=0px

### settings (@ui-settings) - differing
- Worst geometry delta (44/44 nodes matched in live DOM): csg-gen-queued-queue (src/uikit/settings/csg_uikit_settings.c:106) C=[1131,406,59,26] JS=[2852,917,59,26] max_delta=1721px

### shell (@ui-shell) - differing
- JS-only nodes (2): project-row-sidebar (web/ui/shell/shell_hydrate.js:1076), conversation-row-sidebar (web/ui/shell/shell_hydrate.js:1346)
- Worst geometry delta (114/114 nodes matched in live DOM): settings-button (src/uikit/shell/csg_uikit_shell.c:555) C=[8,910,240,32] JS=[0,0,0,0] max_delta=910px
- Capture geometry deltas (1): antigravity.agentSidePanelInputBox (src/uikit/shell/csg_uikit_shell.c:550) C=[655,868,768,82] cap[817]=[655,833,768,118] delta=36px

