# Workbench Grid Layout & Shell Containers (Part A: A-M) Parity Inventory

Checklist slice: `docs/checklist/feature_parity.json`, surface `"Workbench Grid & Split Panes (Part A: A-M)"`, rows `shell-grid-a-0001..shell-grid-a-0568` (568 PARITY rows).

## 1. Shell Containers, Grid Regions, and Resize Handles

Every rect below is grounded in `parity/dom/geometry.json` (viewport `1829x983`), `parity/dom/live_dom.json`, `parity/css/custom_properties.json`, `parity/css/stylesheets/compiled_tailwind.css`, `parity/css/stylesheets/live.css`, and `parity/reverse/bundles/main.js`.

| Region | Anchor / Selector | Artifact & Locator | Captured Rect (x, y, w x h) | Sizing / Behavior Rule |
|---|---|---|---|---|
| Root Shell | `.agy-shell` | `parity/dom/geometry.json[5]` | `(0, 0, 1829 x 983)` | `w-full h-full flex flex-col`; `padding-top: env(safe-area-inset-top)` |
| Inset Shell | `.agy-inset-shell` | `parity/dom/geometry.json[6]` | `(0, 0, 1829 x 983)` | `--card-gap: 0.5rem`, `--card-radius: 0.75rem`, `--sash-line-top: 40px` (`compiled_tailwind.css:L14439-14515`) |
| Sidebar Split | `data-testid="sidebar-split"` | `parity/dom/geometry.json[7]`, `main.js:L23593` | `(0, 0, 1829 x 983)` | `--split-root-size: 1829px`; right flip via `live.css:L4867` |
| Left Sidebar Pane | `aside.bg-sidebar` | `parity/dom/geometry.json[10]` | `(0, 0, 256 x 983)` | `--sidebar-width: min(256px, max(0px, 100vw - 309px))` (`custom_properties.json`) |
| Sidebar Nav | `data-testid="sidebar-navigation-items"` | `parity/dom/geometry.json[13]` | `(8, 40, 240 x 104)` | `flex flex-col gap-1 px-2` |
| Conversation List | `data-testid="conversation-list-sidebar"` | `parity/dom/geometry.json[37..38]`, `main.js:L20251-20259` | `(0, 169, 256 x 753)`; virtual stage `(8, 169, 240 x 3498)` | Virtualized `33px` / `49px` rows, `overscan: 10`, bottom `32px` mask fade |
| Pinned Header | `data-testid="pinned-section-header"` | `parity/dom/geometry.json[43]` | `(8, 169, 240 x 24)` | Sticky section header (`24px` height) |
| Sidebar Sash Track | `[data-split-sash]` | `parity/dom/geometry.json[750]` | `(256, 0, 1 x 983)` | `w-[1px] h-full z-30` |
| Sidebar Sash Handle | `data-testid="sidebar-sash"` | `parity/dom/geometry.json[752]`, `main.js:L18861-18868` | `(252.5, 0, 8 x 983)` | `sashSize: 8` (`12` with handle), collapse on `>= 64px` overshoot held `220ms`, reset click `<= 8px` / `300ms`, `sash-drag-shield` at `z-index: 9999` |
| Main Sheet | `.agy-sheet` | `parity/dom/geometry.json[756]`, `main.js:L23587` | `(257, 0, 1572 x 983)` | `--settled-content-width: calc(100vw - var(--sidebar-width) - var(--aux-pane-width))` |
| Aux Pane Split | `data-testid="aux-pane-split"` | `parity/dom/geometry.json[757]`, `main.js:L23589` | `(257, 0, 1572 x 983)` | `--split-root-size: 1572px`; desktop min content `300px`, mobile `180px`, narrow threshold `618px` (`main.js:L23576-23578`) |
| Pane Titlebar | `header` / `pane-titlebar-toolbar` | `parity/dom/geometry.json[762,765]` | `(257, 0, 1572 x 40)` / toolbar `(1729, 6, 100 x 28)` | `--pane-titlebar-height: 40px` |
| Main Content Body | `[data-main-content-body]` | `parity/dom/geometry.json[779]` | `(257, 40, 1564 x 935)` | Inset margin `0 var(--card-gap-right) var(--card-gap) var(--card-gap-left)`; tiling grid `[data-split-panes]` (`compiled_tailwind.css:L14645-14760`) |
| Home Greeting | `data-testid="home-greeting"` | `parity/dom/geometry.json[788]`, `main.js:L22409` | `(835.1, 312.5, 407.9 x 168)` | Live DOM anchor (`shell-grid-a-0396`) |
| Composer Dock | `data-testid="agent-input-box"` | `parity/dom/geometry.json[799,817]` | `(655, 833, 768 x 118)` | `--max-conversation-width: 48rem` (`768px`) |
| Aux Pane Sash | `data-testid="side-panel-sash"` | `parity/dom/geometry.json[882]`, `main.js:L23589` | `(1829, 0, 0 x 983)` | `w-0` when collapsed; `8px-12px` hit area when docked |
| Aux Side Panel | `[data-side-panel-body]` | `parity/dom/geometry.json[884,889,891]` | `(1829, 0, 628.8 x 983)`; header `40px`; body `620.8 x 935` | Default `360px` (`main.js:L23578`), captured `628.8px` |
| Top-Left Cluster | floating cluster | `parity/dom/geometry.json[894]` | `(0, 0, 159.6 x 40)` | `--static-cluster-width: 168px` (`custom_properties.json`) |
| Top-Right Cluster | floating cluster | `parity/dom/geometry.json[909]` | `(1793, 0, 36 x 40)` | `--right-cluster-width: 44px` (`custom_properties.json`) |
| Modal Backdrop | `data-testid="modal-backdrop"` | `main.js:L6294`, `jetbox.css:L799` | `(0, 0, 1829 x 983)` (fixed inset-0) | `--sdk-z-index-modal-backdrop: 1040`, `animate-backdropFadeIn` (`shell-grid-a-0568`) |

## 2. Captured Controls (shell-grid-a-0001..shell-grid-a-0011)

All 11 controls from `parity/dom/controls.json` are wired into both `src/uikit/grid/csg_uikit_grid_a.c` (with exact float rects and event IDs `3101..3112`) and `web/ui/grid-a/index.html`:

- `shell-grid-a-0001`: More options (`button`, `controls.json[5]`, `24x24` at `232,209`)
- `shell-grid-a-0002`: Create New Project (`button`, `controls.json[31]`, `20x20` at `234,648`)
- `shell-grid-a-0003`: More actions (`button`, `controls.json[69]`, `28x28` at `1743,20`)
- `shell-grid-a-0004`: Hotbox (`button`, `controls.json[70]`, `28x28` at `1775,20`)
- `shell-grid-a-0005`: Got it (`button`, `controls.json[73]`, `52x24` at `752,906`)
- `shell-grid-a-0006`: Hide Seasonal Touches (`button`, `controls.json[74]`, `20x20` at `1425,746`)
- `shell-grid-a-0007`: cantseegravity (`button`, `controls.json[75]`, `144x28` at `732,852`)
- `shell-grid-a-0008`: Local Checkout (`button`, `controls.json[76]`, `138x28` at `875,852`)
- `shell-grid-a-0009`: Message input (`div`, `controls.json[77]`, `758x40` at `1039,894`)
- `shell-grid-a-0010`: Add Context (`button`, `controls.json[78]`, `28x28` at `676,930`)
- `shell-grid-a-0011`: hidden file `input@(0,0)` (`input`, `controls.json[79]`, `0x0` at `0,0`)

## 3. A-M Data-Testid Anchors (shell-grid-a-0012..shell-grid-a-0568)

- Total A-M `data-testid` anchors: **557** (`parity/reverse/bundles/main.js`).
- Captured in live DOM snapshot (`parity/dom/live_dom.json`): **2** (`home-greeting` at `shell-grid-a-0396`, `aria-label` at `shell-grid-a-0038`).
- Bundle-defined interactive/conditional anchors (rendered on modal/panel/overlay/feature state): **555** (e.g. `aux-pane-floating-composer*`, `builtin-browser-overlay-host`, `card-deck-edge`, `cloud-trigger-editor-panel`, `comment-overlay-rect`, `comment-thread`, `comments-modal`, `coordinator-hover-card`, `credential-modal`, `custom-view-pane-title`, `modal-backdrop`).
- All 568 checklist rows are stored statically in `k_grid_a_checklist[568]` inside `src/uikit/grid/csg_uikit_grid_a.c` (zero heap allocation, sized to the captured maximum of 568).
