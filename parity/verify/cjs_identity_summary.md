# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 41
Verdicts: identical=37, differing=3, missing=1

## Summary Table

| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |
| accounts | @ui-accounts | 63 | 72 | 0 / 2 | 0 / 28 | 0 / 0 / 0 | 0.5 | differing |
| agents | @ui-agents | 52 | 57 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0 | identical |
| assets | @ui-assets | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | identical |
| automations | @ui-automations | 77 | 77 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| brand | @ui-brand | 11 | 12 | 0 / 1 | 0 / 2 | 0 / 0 / 0 | 0.02 | differing |
| browser | @ui-browser | 72 | 72 | 0 / 0 | 0 / 31 | 0 / 0 / 0 | 0 | identical |
| chat | @ui-chat | 39 | 39 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |
| chat-runtime | @chat-runtime | 36 | 36 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0.01 | identical |
| chrome | @ui-chrome | 86 | 86 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| composer | @ui-composer | 40 | 45 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 1 | identical |
| ctx-app | @ctx-app | 86 | 86 | 0 / 0 | 0 / 65 | 0 / 0 / 0 | 0 | identical |
| ctx-chat | @ctx-chat | 25 | 25 | 0 / 0 | 0 / 97 | 0 / 0 / 0 | 0 | identical |
| ctx-editor | @ctx-editor | 11 | 11 | 0 / 0 | 0 / 77 | 0 / 0 / 0 | 0 | identical |
| ctx-files | @ctx-files | 13 | 13 | 0 / 0 | 0 / 100 | 0 / 0 / 0 | 0 | identical |
| dialogs | @ui-dialogs | 39 | 39 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| editor | @ui-editor | 34 | 34 | 0 / 0 | 0 / 18 | 0 / 0 / 0 | 0.05 | identical |
| footer | @ui-footer | 48 | 48 | 0 / 0 | 0 / 21 | 0 / 0 / 0 | 0.01 | identical |
| grid | @ui-grid | 36 | 36 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| grid-a | @ui-grid-a | 68 | 68 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| grid-b | @ui-grid-b | 48 | 48 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0.01 | identical |
| header | @ui-header | 36 | 36 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |
| hmr | @hmr | 4 | 4 | 0 / 0 | 0 / 1 | 0 / 0 / 0 | 0 | identical |
| ipc | @ui-ipc | 26 | 26 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| kali | @ui-kali | 41 | 41 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| mcp | @ui-mcp | 123 | 123 | 0 / 0 | 0 / 35 | 0 / 0 / 0 | 0 | identical |
| menus | @ui-menus | 92 | 92 | 0 / 0 | 0 / 52 | 0 / 0 / 0 | 0 | identical |
| modelpop | @ui-modelpop | 57 | 82 | 0 / 0 | 0 / 25 | 0 / 0 / 0 | 0.34 | identical |
| mods | @ui-mods | 49 | 49 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0 | identical |
| mods-port | @mods-port | 30 | 30 | 0 / 0 | 0 / 12 | 0 / 0 / 0 | 0 | identical |
| motion | @ui-motion | 5 | 5 | 0 / 0 | 0 / 3 | 0 / 0 / 0 | 0 | identical |
| onboarding | @ui-onboarding | 37 | 37 | 0 / 0 | 0 / 17 | 0 / 0 / 0 | 0 | identical |
| orchestrator | @orchestrator | 20 | 20 | 0 / 0 | 0 / 4 | 0 / 0 / 0 | 0.64 | identical |
| pwa | @ui-pwa | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | missing |
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 0 | identical |
| shell | @ui-shell | 98 | 101 | 0 / 3 | 1 / 10 | 0 / 0 / 0 | 4 | differing |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 127 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 93 | 93 | 0 / 0 | 0 / 28 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 60 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 0 | 0 | identical |
| terminal | @ui-terminal | 30 | 30 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |

## Per-Pair Mismatch Details

### accounts (@ui-accounts) - differing
- JS-only nodes (2): csg-profile-dropdown-style (web/ui/accounts/profile_dropdown.js:88), agy-account-menu (web/ui/accounts/profile_dropdown.js:151)
- Worst geometry delta (58/63 nodes matched in live DOM): account-plan (src/uikit/accounts/csg_uikit_accounts.c:147) C=[707.5,255.34,624,208.09] JS=[707.5,254.84,624,208.09] max_delta=0.5px

### brand (@ui-brand) - differing
- JS-only nodes (1): window-control-install (web/ui/brand/pwa_install.js:11)
- Worst geometry delta (11/11 nodes matched in live DOM): home-greeting-mark (src/uikit/brand/csg_uikit_brand.c:48) C=[983,312.5,112,112] JS=[982.98,312.5,112,112] max_delta=0.02px

### pwa (@ui-pwa) - missing
- Error: Missing C surface under src/uikit/

### shell (@ui-shell) - differing
- JS-only nodes (3): csg-pwa-install-btn (web/ui/shell/index.html:196), window-control-install (web/ui/shell/index.html:196), holiday-frost-dismiss-button (web/ui/shell/index.html:383)
- Unmatched C events (1/10): shell.open_settings[click] (src/uikit/shell/csg_uikit_shell.c:560, no_target_or_action_in_js)
- Worst geometry delta (98/98 nodes matched in live DOM): conversation-list-sidebar (src/uikit/shell/csg_uikit_shell.c:80) C=[0,201,256,725] JS=[0,201,256,721] max_delta=4px

