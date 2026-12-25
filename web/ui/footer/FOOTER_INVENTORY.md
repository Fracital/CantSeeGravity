# Workbench Status Bar & Footer Inventory (`ui-footer`)

Grounded strictly in `/home/dev/src/cantseegravity/parity/`. Every item cites its exact artifact, locator, and measured `geometry.json` rect (viewport `1829x983`) or is explicitly marked `DESIGN` when not mounted in the idle signed-in baseline capture.

## 1. Captured Surfaces (Visual & DOM Truth)

| Element | Artifact & Locator | Measured Rect `(x, y, w x h)` | Provenance |
| --- | --- | --- | --- |
| Footer / bottom stack container | `parity/dom/geometry.json` `elements[795]` | `(257, 833, 1564 x 142)` | CAPTURED |
| Announcements & tips section | `parity/dom/geometry.json` `elements[793]` | `(655, 817, 768 x 0)` | CAPTURED |
| Holiday reset gift banner (`holiday-hat-card-wrapper`) | `parity/dom/geometry.json` `elements[803..816]` | `(669, 833, 740 x 104)` | CAPTURED |
| Holiday gift title (`"A holiday reset, on us"`) | `parity/dom/geometry.json` `elements[810]` | `(726, 848, 634 x 16)` | CAPTURED |
| Holiday gift subtitle (`"Your Gemini usage limits have been reset!"`) | `parity/dom/geometry.json` `elements[811]` | `(726, 866, 634 x 16)` | CAPTURED |
| Holiday gift dismiss (`aria-label="Hide holiday hat"`) | `parity/dom/geometry.json` `elements[812]` | `(1372, 848, 20 x 20)` | CAPTURED |
| Holiday gift confirm (`"Got it"`) | `parity/dom/geometry.json` `elements[816]` | `(726, 894, 52.3 x 24)` | CAPTURED |
| Composer shell (`antigravity.agentSidePanelInputBox`) | `parity/dom/geometry.json` `elements[817]` | `(655, 833, 768 x 118)` | CAPTURED |
| Workspace & environment context bar | `parity/dom/geometry.json` `elements[824..828]` | `(656, 834, 766 x 36)` | CAPTURED |
| Project selector (`cantseegravity`) + badge | `parity/dom/geometry.json` `elements[832..838]` | `(660, 838, 143.7 x 28)` | CAPTURED |
| Environment / checkout selector (`Local Checkout`) | `parity/dom/geometry.json` `elements[841..846]` | `(805.7, 838, 138.5 x 28)` | CAPTURED |
| Composer footer (`.agy-composer-footer`) | `parity/dom/geometry.json` `elements[856]` | `(660, 914, 758 x 32)` | CAPTURED |
| Add Context button (`aria-label="Add Context"`) | `parity/dom/geometry.json` `elements[858]` | `(662, 916, 28 x 28)` | CAPTURED |
| Model selector (`Orchestrator Gemini Neon Medium`) | `parity/dom/geometry.json` `elements[865..869]` | `(690, 916, 227.7 x 28)` | CAPTURED |
| Model picker overlay + `View Usage` entry | `parity/dom/menus/05_model_picker.json` | `(690, 716, 354 x 196)` | CAPTURED |
| Mode / permissions preset (`Turbo`) | `parity/dom/geometry.json` `elements[871..876]` | `(1307.3, 916, 78.7 x 28)` | CAPTURED |
| Send message button (`.agy-send-button`) | `parity/dom/geometry.json` `elements[879..881]` | `(1388, 916, 28 x 28)` | CAPTURED |
| Row status slot (`.agy-row-status`) | `parity/dom/geometry.json` `elements[76]` | `(224, 201, 16 x 16)` | CAPTURED |
| Status loading spinner (`status-loading-spinner`) | `parity/dom/live_dom.json` + `main.js:L17065` | `(224, 234, 16 x 16)` | CAPTURED |
| Unread status dot (`status-unread-dot`) | `parity/dom/live_dom.json` | `(224, 267, 16 x 16)` | CAPTURED |
| Language server disconnect warning banner | `parity/screenshots/00_live_antigravity_main.png` | Above composer (`768 x 36`) | CAPTURED (screenshot) |

## 2. Bundle-Grounded DESIGN Surfaces (Not Mounted in Idle Baseline DOM)

| Surface | Artifact & Locator | Notes |
| --- | --- | --- |
| Bottom-right toast viewport (`z-[7000] toast-viewport fixed bottom-3 right-3 max-w-sm`) | `parity/reverse/bundles/main.js` `L19899-L19906` | Renders `toast-notification`, `toast-notification-dismiss`, `toast-notification-action`, `toast-notification-secondary-action`, `toast-permission` (max stack 5). |
| Workbench status bar (`csg-workbench-statusbar`) | `parity/reverse/bundles/main.js` (`L14224`, `L15176`, `L15364`, `L18356`, `L20617`, `L22045`) + `tray.js:L50-54` | Antigravity Hub does not render a traditional VS Code bottom status bar strip in `01_hub_stock_dark.png`; this data-driven status bar consolidates branch/repo, sync, live `@oauth` model/mode, live `@infra` quota/usage, connection/latency, problems, `app-version`, tray agent count, and notifications. |
| Bottom terminal panel (`bottom-terminal-panel*`) | `parity/reverse/bundles/main.js` `L19736`, `L22924-L23056` | Resize handle, title, active shell, empty/starting states, split/kill menu actions. |
| Bottom sheet (`bottom-sheet*`) & sticky shelves (`bottom-sticky-shelves`) | `parity/reverse/bundles/main.js` `L5715`, `L7558-L7560`, `L20208` | Mobile/narrow drawer backdrop, grabber `h-1 w-9`, sticky bottom shelf container. |
| System tray icon & menu (`shell-footer-0087`) | `parity/reverse/asar/dist/tray.js` `L50-L197` | Exact `formatRunningAgentsLabel`, `formatTrayToolTip`, `shouldShowTray`, `updateTrayAgentCount`, `setTrayComputerSection`, `setTrayTitle`. |

## 3. Live Wiring Contracts

- **Quota & Usage (`@infra`)**: `src/uikit/footer/csg_uikit_footer.c` delegates directly to `csg_usage_render_json()` and `csg_usage_render_html()` in `src/accounts/csg_usage_ui.h` and reads active account quotas via `csg_accounts_select_for_ide()` / `csg_account_find_quota_const()`. `web/ui/footer/footer.js` exposes `updateUsageFromJson()` and `updateUsageHtml()`.
- **Model & Mode (`@oauth`)**: `src/uikit/footer/csg_uikit_footer.c` reads provider specs via `csg_provider_get()` in `src/providers/csg_provider.h` and formats live model/mode/provider/quota text with zero heap allocations.

## 4. Checklist Coverage

All 85 rows `shell-footer-0001..shell-footer-0085` in `docs/checklist/feature_parity.json` are registered in both `src/uikit/footer/csg_uikit_footer.c` (`k_footer_anchors[85]`) and `web/ui/footer/footer.js` (`FOOTER_CHECKLIST_ANCHORS`), with `CAPTURED` vs `DESIGN` provenance explicitly recorded.
