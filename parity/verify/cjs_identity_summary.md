# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 42
Verdicts: identical=39, differing=2, missing=1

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
| composer | @ui-composer | 40 | 45 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 1 | identical |
| ctx-app | @ctx-app | 86 | 86 | 0 / 0 | 0 / 65 | 0 / 0 / 0 | 0 | identical |
| ctx-chat | @ctx-chat | 25 | 25 | 0 / 0 | 0 / 97 | 0 / 0 / 0 | 0 | identical |
| ctx-editor | @ctx-editor | 11 | 11 | 0 / 0 | 0 / 77 | 0 / 0 / 0 | 0 | identical |
| ctx-files | @ctx-files | 13 | 13 | 0 / 0 | 0 / 100 | 0 / 0 / 0 | 0 | identical |
| dialogs | @ui-dialogs | 57 | 57 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0 | identical |
| editor | @ui-editor | 64 | 64 | 0 / 0 | 0 / 24 | 0 / 0 / 0 | 0.05 | identical |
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
| remote | @ui-remote | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | missing |
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 1 | identical |
| shell | @ui-shell | 116 | 133 | 0 / 17 | 0 / 11 | 0 / 0 / 0 | 10 | differing |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 126 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 97 | 97 | 0 / 0 | 0 / 30 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 63 | 0 / 3 | 0 / 16 | 0 / 0 / 0 | 0.01 | differing |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 0 | 0 | identical |
| terminal | @ui-terminal | 39 | 39 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |

## Per-Pair Mismatch Details

### remote (@ui-remote) - missing
- Error: Missing C surface under src/uikit/

### shell (@ui-shell) - differing
- JS-only nodes (17): side-panel-strip (web/ui/shell/index.html:450), side-panel-tab-strip-scroller (web/ui/shell/index.html:450), csg-remote-trust-dialog (web/ui/shell/shell_hydrate.js:1484), remote-trust-dialog (web/ui/shell/shell_hydrate.js:1488), mcp-tool-row (web/ui/shell/shell_hydrate.js:1506), device-trust-prompt (web/ui/shell/shell_hydrate.js:1517) ...
- Worst geometry delta (114/116 nodes matched in live DOM): csg-projects-list (src/uikit/shell/csg_uikit_shell.c:320) C=[8,229,230,0] JS=[8,233,240,0] max_delta=10px
- Capture geometry deltas (1): antigravity.agentSidePanelInputBox (src/uikit/shell/csg_uikit_shell.c:550) C=[655,868,768,82] cap[817]=[655,833,768,118] delta=36px

### sidebar-port (@sidebar-port) - differing
- JS-only nodes (3): sidebar-file-row (web/ui/ports/sidebar-port/sidebar_files_review.mjs:58), review-diff-file (web/ui/ports/sidebar-port/sidebar_files_review.mjs:77), review-diff-hunk (web/ui/ports/sidebar-port/sidebar_files_review.mjs:85)
- Worst geometry delta (60/60 nodes matched in live DOM): automations-label (src/uikit/ports/sidebar-port/csg_sidebar_port.c:95) C=[42,82,81.6,20] JS=[42,82,81.59,20] max_delta=0.01px

