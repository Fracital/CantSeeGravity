# C vs JS Mechanical Identity Verification Report

Viewport: 1829x983
Pairs checked: 40
Verdicts: identical=39, differing=1, missing=0

## Summary Table

| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |
| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |
| accounts | @ui-accounts | 63 | 70 | 0 / 0 | 0 / 28 | 0 / 0 / 0 | 0.5 | identical |
| agents | @ui-agents | 52 | 57 | 0 / 0 | 0 / 20 | 0 / 0 / 0 | 0 | identical |
| assets | @ui-assets | 0 | 0 | 0 / 0 | 0 / 0 | 0 / 0 / 0 | n/a | identical |
| automations | @ui-automations | 77 | 77 | 0 / 0 | 0 / 22 | 0 / 0 / 0 | 0 | identical |
| brand | @ui-brand | 11 | 11 | 0 / 0 | 0 / 2 | 0 / 0 / 0 | 0.02 | identical |
| browser | @ui-browser | 72 | 72 | 0 / 0 | 0 / 31 | 0 / 0 / 0 | 0 | identical |
| chat | @ui-chat | 39 | 39 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |
| chat-runtime | @chat-runtime | 36 | 36 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0.01 | identical |
| chrome | @ui-chrome | 82 | 82 | 0 / 0 | 0 / 21 | 0 / 0 / 0 | 0 | identical |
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
| motion | @ui-motion | 4 | 4 | 0 / 0 | 0 / 2 | 0 / 0 / 0 | 0 | identical |
| onboarding | @ui-onboarding | 37 | 37 | 0 / 0 | 0 / 17 | 0 / 0 / 0 | 0 | identical |
| orchestrator | @orchestrator | 20 | 20 | 0 / 0 | 0 / 4 | 0 / 0 / 0 | 0.64 | identical |
| settings | @ui-settings | 44 | 44 | 0 / 0 | 0 / 42 | 0 / 0 / 0 | 0 | identical |
| shell | @ui-shell | 98 | 98 | 0 / 0 | 0 / 10 | 0 / 0 / 0 | 0 | identical |
| shortcut-runtime | @shortcut-runtime | 1 | 1 | 0 / 0 | 0 / 127 | 0 / 0 / 0 | 0 | identical |
| shortcuts | @ui-shortcuts | 16 | 16 | 0 / 0 | 0 / 114 | 0 / 0 / 0 | 1 | identical |
| sidebar | @ui-sidebar | 91 | 91 | 0 / 0 | 0 / 26 | 0 / 0 / 0 | 0 | identical |
| sidebar-port | @sidebar-port | 60 | 60 | 0 / 0 | 0 / 16 | 0 / 0 / 0 | 0.01 | identical |
| tabstrip-port | @tabstrip-port | 11 | 11 | 0 / 0 | 0 / 8 | 0 / 0 / 1 | 0 | differing |
| terminal | @ui-terminal | 30 | 30 | 0 / 0 | 0 / 14 | 0 / 0 / 0 | 0 | identical |

## Per-Pair Mismatch Details

### tabstrip-port (@tabstrip-port) - differing
- Token mismatches vs parity/ ground truth (1): --agy-tabstrip-active-bg: C=var(--agy-theme-selected-bg, color-mix(in srgb, var(--agy-theme-accent, #8ab4f8) 18%, var(--agy-theme-bg, #1a1a22))) (src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c:33) vs GT=color-mix(in srgb, var(--agy-theme-bg, #1a1a22) 64%, #0b0d14)|#ffffff
- Worst geometry delta (11/11 nodes matched in live DOM): agy-browser-tabstrip (src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c:162) C=[0,0,1829,36] JS=[0,0,1829,36] max_delta=0px

