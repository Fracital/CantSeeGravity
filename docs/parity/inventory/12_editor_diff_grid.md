# Parity Inventory - Slice 12: Editor, Diff, Review, and Workbench Grid

Audit date: 2026-12-26
Auditor: inva-6
Scope: `web/ui/editor/`, `src/uikit/editor/`, `web/ui/grid/`, `web/ui/grid-a/`, `web/ui/grid-b/`
Reference targets: Antigravity 2.43.1 (`parity/dom/live_rip/aux_panel.html`, `parity/engine/snapshots/ref/aux_panel_review.json`, `parity/engine/snapshots/ref/aux_panel_files.json`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`)

---

## 1. Files & Line Counts

| Directory | File | Lines | Role |
|---|---|---:|---|
| `web/ui/editor/` | `diff_engine.js` | 553 | Myers O(ND) diff, 4000-line/2 MiB trim, intra-line token diff, context collapsing, Prism-like syntax tokenizer, TurnDiff payload adapter |
| `web/ui/editor/` | `editor_append.css` | 558 | Dark/light Atom One + Okaidia tokens, editor shell, file tree, breadcrumb, diff toolbar, diff card, gutter strip, split rows, expansion banner |
| `web/ui/editor/` | `editor_renderer.js` | 761 | Standalone editor/diff/file-viewer UI renderer, 30 stock `data-testid` anchors, event delegation, `SAMPLE_TURN_DIFFS` demo data |
| `web/ui/editor/` | `index.html` | 19 | Standalone harness loading verbatim Tailwind/Jetbox/Live CSS + `editor_append.css` + `diff_engine.js` + `editor_renderer.js` |
| `web/ui/editor/` | `test_diff_engine.mjs` | 98 | Node unit test for Myers diff, ignoreWhitespace, >4000-line trim, collapse/+10, intra-line diff, tokenizer, and 30 `data-testid` anchors |
| `web/ui/editor/` | `test_live_review.mjs` | 149 | Headless Chromium integration proof mounting real repo files into standalone `web/ui/editor/index.html` |
| `src/uikit/editor/` | `csg_uikit_editor.h` | 88 | C11 layout constants (1829x983), 24 event enum IDs (`500..523`), 6 surface getter declarations |
| `src/uikit/editor/` | `csg_uikit_editor.c` | 517 | Static const descriptors for `EditorDiff` (64 nodes), `EditorCode` (16 nodes), `EditorFileTree` (7 nodes), `EditorInlineDiff` (7 nodes), 34 tokens, 24 events |
| `src/uikit/editor/` | `test_uikit_editor.c` | 115 | C11 unit test verifying VDOM mount, zero heap allocations, 100 idle ticks, and 4 event dispatches |
| `web/ui/grid/` | `grid_append.css` | 742 | Hand-written workbench shell, sidebar, virtualized conversation list, sash, tiling grid, aux panel, frosted glass CSS |
| `web/ui/grid/` | `grid_tree.js` | 613 | ES module implementing `HUB_ZOOM`, `ConversationTreeController`, `attachSidebarSash`, `attachTilingSplitter`, `createMultiMonitorAdapter`, `bootWorkbenchGrid` |
| `web/ui/grid/` | `index.html` | 73 | Standalone workbench grid harness mounting `grid_append.css` + `grid_tree.js` |
| `web/ui/grid-a/` | `GRID_A_PARITY.md` | 53 | Parity documentation for checklist slice `shell-grid-a-0001..0568` (568 rows) |
| `web/ui/grid-a/` | `grid_a.css` | 847 | Shell/split/composer/aux CSS with hardcoded `position: fixed` 1829x983 pixel rects |
| `web/ui/grid-a/` | `grid_a_layout.js` | 390 | Standalone grid-a runtime: `fOd` sash drag, `.agy-layout-vars` sync, virtual list, 16 C ABI events, layout rotation, hub zoom + keyboard shortcuts |
| `web/ui/grid-a/` | `index.html` | 129 | Standalone grid-a harness with A-M DOM anchors and controls |
| `web/ui/grid-b/` | `PARITY_MATRIX.md` | 364 | Parity matrix for checklist slice `shell-grid-b-0001..0333` (333 rows) |
| `web/ui/grid-b/` | `grid_b.css` | 523 | Shell/split/inset-card/sash/aux-pane CSS for N-Z anchors |
| `web/ui/grid-b/` | `grid_b_data.js` | 44 | Auto-generated JS arrays (`CSG_GRID_B_CONTROLS` [2], `CSG_GRID_B_ANCHORS` [331]) |
| `web/ui/grid-b/` | `grid_b_runtime.js` | 402 | Standalone grid-b runtime: sidebar/aux pointer drag, Turbo preset cycling, hub zoom, media wheel zoom, layout rotation, 20 event bindings |
| `web/ui/grid-b/` | `index.html` | 112 | Standalone grid-b harness with N-Z DOM anchors and conditional containers |

**Totals**: **21 files**, **7,150 lines** (`web/ui/editor`: 6 files / 2,138 lines; `src/uikit/editor`: 3 files / 720 lines; `web/ui/grid`: 3 files / 1,428 lines; `web/ui/grid-a`: 4 files / 1,419 lines; `web/ui/grid-b`: 5 files / 1,445 lines).

---

## 2. Implemented & Verified 1:1

The following algorithms, tokens, and standalone mechanics match Antigravity 2.43.1 (`parity/reverse/bundles/main.js`, `parity/css/custom_properties.json`, `parity/dom/geometry.json`):

1. **Myers O(ND) Line Diff & Tie-Breaking** (`web/ui/editor/diff_engine.js:88-183`): Matches `jsdiff` in `main.js @2028755`, emitting deletions before insertions on diagonal ties.
2. **Large-File Diff Threshold & Prefix/Suffix Trimming** (`web/ui/editor/diff_engine.js:23-85, 187-225`): Matches `hkb`/`ikb`/`jkb`/`kkb` (`main.js @3548400`) with `MAX_DIFF_LINES = 4000`, `MAX_DIFF_BYTES = 2097152` (2 MiB), whitespace-stripped comparison (`ignoreWhitespace`), and fallback whole-middle replace when trimmed middle still exceeds threshold.
3. **Intra-Line Word/Token Diff Pairing** (`web/ui/editor/diff_engine.js:266-336`): Matches `eec` (`main.js @5625035`) and `sec` (`main.js @5631200`), pairing adjacent removed/added lines in split mode (or 1-to-1 in unified mode) with the `>= 0.4` matched-character ratio threshold (`main.js @5632050`).
4. **Collapsed Context Windowing** (`web/ui/editor/diff_engine.js:338-415`): Matches `wec` (`main.js @5633900, @5634190`) with `DEFAULT_CONTEXT = 3` (top=3, bottom=3) and `EXPAND_STEP = 10` (+10 top/bottom or expand all).
5. **Line Number Gutter Width Calculation** (`web/ui/editor/diff_engine.js:418-439`): Matches `Udc` (`main.js @5619750`) returning `Math.max(2, digits) + "ch"`.
6. **Atom One Dark & Light Diff Color Tokens** (`web/ui/editor/editor_append.css:40-53, 93-102` and `src/uikit/editor/csg_uikit_editor.c:35-42`): Exact RGBA hex values from `main.js @2084103` (Dark: `#1e863829`, `#1e86383c`, `#ff00001f`, `#ff000034`, `#636D83`) and `main.js @2080768` (Light: `#66e87b1f`, `#66e87b38`, `#f5918233`, `#f5918240`, `#9D9D9F`).
7. **Verbatim Material Symbols SVG Paths & i18n Strings** (`web/ui/editor/editor_renderer.js:21-46`): Matches `en.json` (`Copy code`, `Copied`, `View Split Diff`, `View Stacked Diff`, `Hide Whitespace Changes`, `Show Whitespace Changes`, `Expand All`, `Collapse All`).
8. **Hub Zoom Constants & Clamping Math** (`web/ui/grid/grid_tree.js:21-38`, `web/ui/grid-a/grid_a_layout.js:25-30`, `web/ui/grid-b/grid_b_runtime.js:17-41`): Matches `hubZoom.js:9-10` and `ipcHandlers.js:621-622` (`step = 0.5`, `base = 1.2`, range `[0.25x, 5.0x]`, `localStorage` key `"zoomLevel"`).
9. **Media Viewport Zoom Math** (`web/ui/grid-b/grid_b_runtime.js:22-48`): Matches `main.js:L17115` (`min = 0.25`, `max = 4.0`, `step = 0.25`).
10. **C11 Static VDOM Descriptor Invariants** (`src/uikit/editor/csg_uikit_editor.c`, `test_uikit_editor.c`): Zero heap allocations (`v.alloc_count == 0`), zero idle timers (100 idle ticks clean), valid parent-before-child ordering, 1:1 event IDs (`500..523`) matching `editor_renderer.js` `data-action` names.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

Severity counts: **P0 = 6**, **P1 = 10**, **P2 = 7** (Total = 23).

| ID | Severity | File:Line | Selector / Symbol | Reference (Antigravity 2.43.1) | Live / Current Implementation |
|---|---|---|---|---|---|
| P0-1 | P0 | `web/ui/editor/editor_renderer.js:740`, `web/ui/shell/index.html:359` | `window.CsgEditorSurface`, `#titlebar-open-editor` | Editor/Review/Files surfaces mount inside live shell aux panel and `#titlebar-open-editor` opens file/editor view | `editor_renderer.js`, `diff_engine.js`, and `editor_append.css` are NEVER loaded in `web/ui/shell/` or `web/csg_runtime.js`; `chat_renderer.js:2276` checks `window.CsgEditorSurface` which is always `undefined` |
| P0-2 | P0 | `web/ui/editor/editor_renderer.js:560-599, 691-726` | `#csg-diff-btn-find`, `#diff-view-mode-option`, `#artifact-view`, `#code-block-preview-toggle`, `#review-plugin-source-caution` | Interactive Find bar with match highlights; working mode switcher (`Working Tree` / `Turn Diff`); live artifact viewer & review comment popup; inline comment on gutter click | `editor.view.toggle_find` toggles boolean with zero UI; `diff-view-mode-option` never changes `diffViewMode`; `artifact-view`, `code-block-preview-toggle`, `review-plugin-source-caution` are hardcoded `display:none`; `comment_line`, `breadcrumb.navigate`, `plugin_source_caution` are `return;` no-ops |
| P0-3 | P0 | `web/ui/editor/editor_renderer.js:285-430, 749-759` | `SAMPLE_TURN_DIFFS`, `mountEditorApp` | Live workspace file tree, git working-tree diff, and `GetTurnDiffResponse` RPC stream | Renders 3 hardcoded demo files (`SAMPLE_TURN_DIFFS`); zero API/RPC fetch to workspace files or git diff; read-only code viewer with no editing or save |
| P0-4 | P0 | `web/ui/grid-a/grid_a.css:295-795` | `#ctrl-more-options`, `#titlebar-more-actions`, `#home-greeting`, `#agent-input-box`, `#ctrl-message-input`, `#side-panel-sash`, `#aux-pane-container`, `#top-left-cluster`, `#top-right-cluster` | Responsive flex layout driven by CSS custom properties (`--sidebar-width`, `--aux-pane-width`, `--settled-content-width`) | 25+ elements use hardcoded `position: fixed` with 1829x983 coordinates (e.g., `left: 1743px`, `left: 1829px`, `left: 835.1px; top: 312.5px`); completely broken on any viewport != 1829x983 |
| P0-5 | P0 | `web/ui/editor/editor_append.css:110-325`, `web/ui/grid/grid_append.css`, `web/ui/grid-a/grid_a.css`, `web/ui/grid-b/grid_b.css` | `.csg-file-tree`, `.csg-diff-toolbar`, `.csg-ed-toolbtn`, `#sidebar-pane`, `#aux-side-panel-wrap` | Responsive narrow/mobile layout (`main.js:L23576-23578`: mobile min content 180px, narrow threshold 618px, collapsible drawers, touch-friendly controls) | Zero `@media` queries in all 4 CSS files; `.csg-file-tree` stays fixed `248px` on 375px mobile; `.csg-ed-toolbtn` is `26px` high (below 44px touch target); `grid_tree.js` and `grid_a_layout.js` use mouse-only `mousedown`/`mousemove` (no touch/pointer drag) |
| P0-6 | P0 | `src/uikit/editor/csg_uikit_editor.c:495-517` | `csg_uikit_editor_*_surface()` | Native C11 desktop UI surfaces registered in app shell and backed by live state | Never linked into `Makefile` main target or desktop runtime (only standalone `test_uikit_editor.c`); `csg_uikit_editor_artifact_surface()` returns `&k_diff_surface`; no C11 diff engine or light theme tokens |
| P1-1 | P1 | `web/ui/editor/editor_renderer.js:84-94, 211-236` | `[data-gutter-diff]`, `[data-testid="diff-gutter-strip"]` | `main.js @5620200`: `data-testid="code-gutter-diff"` on every gutter span, `data-testid="diff-gutter-strip"` on every added/removed row | Uses `data-gutter-diff="true"` instead of `data-testid="code-gutter-diff"`; emits `data-testid="diff-gutter-strip"` only on the first added row of file 0 |
| P1-2 | P1 | `web/ui/editor/editor_renderer.js:559-560` | `#diff-view-mode-trigger` | `main.js @11849400`: `px-2 h-6 text-sm text-foreground rounded-md bg-secondary hover:bg-secondary/80` with `data-current-mode-id` and Radix popover | Uses `.csg-ed-toolbtn` (`height: 26px`, 1px border, transparent bg); missing `data-current-mode-id` and real popover menu |
| P1-3 | P1 | `web/ui/editor/editor_renderer.js:619-620, 646-656` | `#file-tree-filter-input` | `main.js @11823500`: leading search icon, `aria-label`, `Escape` clears input, borderless `bg-transparent text-sm` | No search icon, no `aria-label`, no `Escape` key handler, bordered `.csg-file-tree-filter`; calls full `container.innerHTML = ...` re-render on every keystroke, resetting scroll positions |
| P1-4 | P1 | `web/ui/editor/editor_renderer.js:126-140` | `.csg-expand-banner`, `.csg-expand-btn` | `main.js @5633900` (`wec`): `bg-muted/20`, split top/bottom `rounded-t-md`/`rounded-b-md` expand buttons with `aria-label` | Custom `.csg-expand-btn` classes; hides `+10` buttons whenever `collapsedCount < 10`; missing `aria-label` |
| P1-5 | P1 | `web/ui/editor/editor_renderer.js:244-256` | `.csg-diff-card-hdr` | `main.js @9611643` (`vcs-file-action`), `@9442745` (`vcs-commit-message`, `vcs-commit-submit`) | Missing per-file VCS actions (stage, unstage, revert/discard) and VCS commit message/submit UI |
| P1-6 | P1 | `web/ui/editor/diff_engine.js:228-262` | `KEYWORDS`, `detectLanguage`, `tokenizeLine` | Full syntax coloring across all common languages + multi-line comments/strings | Only 5 keyword sets (`c`, `js`, `ts`, `css`, `json`); `html` falls back to `KEYWORDS.js`; missing Python, Rust, Go, Shell, YAML, SQL, Markdown; stateless per-line regex breaks multi-line `/* */` and template literals |
| P1-7 | P1 | `web/ui/editor/diff_engine.js:187-225`, `editor_renderer.js:100-256` | `computeStringDiff`, `renderDiffCardHtml` | `main.js @9593254`: `non-text-diff-message` for binary files and image diff component (`Tdc`) | Treats all payloads as UTF-8 text; no binary detection, no `non-text-diff-message`, no image diff viewer |
| P1-8 | P1 | `web/ui/grid/grid_tree.js:529-571`, `web/ui/grid-b/grid_b_runtime.js:252-298` | `#aux-panel-sash`, `#more-actions-button`, `#tiling-splitter`, `#overlay-scrollbar`, `#vertical-scrollbar`, `#queued-messages-list` | Working aux-pane drag resize, titlebar menu, tiling splitter drag, custom overlay scrollbars, queued message drag reorder | `grid_tree.js:567` `#aux-panel-sash` mousedown only calls `ev.preventDefault()`; `grid_b_runtime.js:252-298` has 5 no-op `pointerdown` stubs; `grid_b_runtime.js` never renders `state.projects`/`state.conversations` |
| P1-9 | P1 | `web/ui/grid/grid_append.css:113`, `web/ui/grid-a/grid_a.css:154` | `.agy-shell`, `#agy-shell` | `AGENTS.md` / `live.css:2252`: `#agy-shell` must not paint opaque `bg-background` over WebGL Threads wallpaper | Both set `background-color: var(--background)` on shell (`grid_a.css` has zero `html.agy-bg-active` transparency rule) |
| P1-10 | P1 | `web/ui/grid/grid_tree.js:10-69`, `web/ui/grid-a/grid_a_layout.js:15-349`, `web/ui/grid-b/grid_b_runtime.js:10-149` | `GRID_CONSTANTS`, `applyWorkbenchZoom`, `applyZoomLevel`, `applyHubZoom` | Single canonical zoom & sidebar clamp policy across shell | 3 divergent implementations: `grid_tree.js` uses `pageEl.style.zoom` + `--app-font-scale` (sidebar `256..456`); `grid_a_layout.js` uses `--app-font-scale` + `--font-size` + keyboard shortcuts (sidebar `180..480`); `grid_b_runtime.js` uses `--app-font-scale` + `--font-size` without keyboard shortcuts (sidebar `256..456`, no drag-to-collapse) |
| P2-1 | P2 | `web/ui/editor/editor_append.css:82-104` | `.theme-light` | `jetbox.css .theme-light`: dark readable syntax colors on light `#FAFAFA` background | `.theme-light` never overrides `--syntax-*` tokens, leaving `#f8f8f2` white text and `#e6db74` yellow functions on `#FAFAFA` light background |
| P2-2 | P2 | `web/ui/editor/editor_renderer.js:529-534` | `#file-tree-vcs-dot`, `.csg-tree-badge` | Single VCS indicator per file row | Renders both colored dot (`file-tree-vcs-dot`) and letter badge (`M`/`A`/`D`) side-by-side; relies on Tailwind utility classes (`bg-emerald-500`, `bg-amber-500`, `bg-rose-500`) |
| P2-3 | P2 | `web/ui/editor/editor_renderer.js:200-238` | `.code-line` (unified mode) | Dual old/new line-number columns in unified diff view | Single line-number column (`modifiedLineNumber` for context/added, `originalLineNumber` for removed) |
| P2-4 | P2 | `web/ui/editor/editor_renderer.js:495, 518-538` | `.csg-aux-tab-close`, `.csg-file-tree` | Accessible tab close button and ARIA tree (`role="tree"`, `role="treeitem"`, `aria-expanded`, arrow-key nav) | `.csg-aux-tab-close` is a `<span>` nested inside `<button>` (invalid interactive nesting); file tree has no ARIA tree roles or keyboard navigation |
| P2-5 | P2 | `web/ui/grid/index.html:52-54`, `web/ui/grid-b/index.html:14-20` | `#more-actions-button`, `#hotbox-button`, `#toggle-side-panel-button`, `#sidebar-toggle`, `#toggle-aux-sidebar` | Verbatim Material Symbols SVG icons | `grid/index.html` uses ASCII placeholders (`...`, `H`, `[]`); `grid-b/index.html` renders empty `<button></button>` elements with no icon glyphs |
| P2-6 | P2 | `web/ui/grid/grid_tree.js:250-352`, `web/ui/grid-a/grid_a.css:235` | `ConversationTreeController.renderWindow()`, `#conversation-virtual-stage` | Keyed DOM recycling in virtualized list with dynamic total stage height | `grid_tree.js` calls `scrollEl.replaceChildren(canvas)` on every scroll tick (destroying focus/selection); `grid_a.css:235` hardcodes `height: 3498px` |
| P2-7 | P2 | `src/uikit/editor/csg_uikit_editor.c:130-360` | `k_diff_surface_nodes[538..563]` | Dynamic rects and live state binding | 26 conditional nodes have `0.0f, 0.0f, 0.0f, 0.0f` rects; hardcoded demo strings (`"3 files changed +42 -8"`, `"typedef struct csg_uikit_node {"`) baked into static nodes |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

### 4.1 Broken / Unwired / Partial Features in Slice 12

1. **Orphaned Standalone Surfaces (Zero Live-Shell Integration)**:
   - `web/ui/editor/` is completely disconnected from `web/ui/shell/index.html`, `web/ui/shell/shell_hydrate.js`, and `web/csg_runtime.js` (confirmed by `docs/parity/interactive-wiring-inventory.md:25,39-41,237-249`: 0/9 `WIRED_REAL`, 9/9 `PARTIAL`).
   - `web/ui/grid/`, `web/ui/grid-a/`, and `web/ui/grid-b/` are 3 separate standalone grid harnesses that duplicate overlapping functionality (`sidebar-split`, `aux-pane-split`, `tiling-splitter`, hub zoom, layout rotation) while none of them power the live production shell (`web/ui/shell/`).
2. **Stubbed / No-Op Actions in `web/ui/editor/editor_renderer.js`**:
   - `editor.view.toggle_find`: toggles `state.findVisible`, renders no search box, no match count, no next/prev, no `--editor-find-match-background` highlights.
   - `editor.diff.comment_line`: explicit `return;` no-op (no inline comment composer or thread).
   - `editor.breadcrumb.navigate`: explicit `return;` no-op (clicking path segments does nothing).
   - `editor.review.plugin_source_caution`: explicit `return;` no-op; button hardcoded `display:none`.
   - `editor.diff.select_mode`: toggles `diffModeMenuOpen`, never switches between `working-tree`, `turn-diff`, or `branch-diff`.
   - `editor.code.preview_toggle`: toggles `codePreviewMode`, container hardcoded `display:none`, no Markdown/SVG/HTML preview renderer.
   - `editor.artifact.review_toggle` / `editor.artifact.review_submit`: `#artifact-view` is hardcoded `display:none`; no artifact content loader or review form.
3. **Stubbed / No-Op Handlers in `web/ui/grid/` and `web/ui/grid-b/`**:
   - `grid/grid_tree.js:567`: `#aux-panel-sash` `mousedown` does not resize `#aux-side-panel-wrap`.
   - `grid/grid_tree.js:529`: `#more-actions-button` only toggles `dataset.open` with no menu.
   - `grid-b/grid_b_runtime.js:252-298`: `tiling-splitter`, `sash-drag-handle`, `overlay-scrollbar`, `vertical-scrollbar`, `queued-messages-list` are `preventDefault()`-only stubs.

### 4.2 Missing Antigravity 2.43.1 Systems (Verified in `parity/reverse/bundles/main.js`)

1. **Inline Code/Diff Comment Threads & Selection Popup** (`main.js @6855687`, `@8572963`, `@11811020`): `selection-comment-button`, `selection-popup-quote-button`, `selection-code-search-button`, `pane-selection-add-to-chat`, `comment-overlay-rect`, `comment-thread`, `comments-modal`. Completely absent from `web/ui/editor/`.
2. **VCS Staging, Reverting & Commit Workflow** (`main.js @9442745`, `@9611643`): `vcs-file-action` (stage/unstage/discard per file and per hunk), `vcs-commit-message`, `vcs-commit-submit`, `vcs-primary-action`. Completely absent.
3. **Rich Artifact / PDF / Notebook / Binary & Image Diff Viewers** (`main.js @8695064`, `@8705077`, `@9492252`, `@9593254`): `artifact-pdf-view`, `pdf-viewport`, `pdf-text-layer`, `pdf-selected-annotation-popover`, `notebook-viewer`, `non-text-diff-message`, and image diff viewer (`Tdc`). Only hidden placeholder `<div>` anchors exist.
4. **Editable File Buffer & Save / Dirty Indicator**: `web/ui/editor/editor_renderer.js` provides only a static read-only `<div>` code viewer (no text editing, no cursor/selection model, no dirty tab dot, no Ctrl+S save).
5. **Multi-Pane Tiling Grid & Drag-Drop Tabs** (`main.js @12098945`, `@11804946`): Real Antigravity supports arbitrary recursive N-pane splits, `side-panel-link-drop-zone`, `side-panel-drag-spacer`, `side-question-panel` (`main.js @10394276`), and `sidecar-iframe-slot`. `web/ui/grid/` only supports a 2-pane primary/secondary split, and `grid-a`/`grid-b` have no functional tiling splits at all.
6. **Custom Overlay Scrollbars with Diff Minimap Markers** (`main.js @5054907`, `@31134`): `overlay-scrollbar`, `overlay-scrollbar-thumb`, `scrollbar-markers-popover` are absent (only hidden empty `<div>` stubs in `grid-b/index.html`).

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### 5.1 C11 & Native Desktop Gaps (`src/uikit/editor/`)

1. **Not Wired Into Native Desktop Runtime**: `src/uikit/editor/csg_uikit_editor.c` is excluded from the main `Makefile` build list and has zero callers outside `src/uikit/editor/test_uikit_editor.c`.
2. **Static Snapshot Only (No C11 Diff Engine or Dynamic File Model)**: `csg_uikit_editor.c` exposes static `const` node arrays with hardcoded 1829x983 coordinates and hardcoded sample code lines (`"typedef struct csg_uikit_node {"`). There is no C11 implementation of Myers diff, intra-line diff, syntax tokenization, context expansion state, or file-tree filtering (all live only in JS `diff_engine.js`).
3. **Missing Artifact Surface & Light Theme Tokens**: `csg_uikit_editor_artifact_surface()` (`csg_uikit_editor.c:515`) aliases `&k_diff_surface`. `k_editor_tokens[34]` contains only dark-theme tokens (no Atom One Light or Prism light palette).
4. **Desktop-Only Fixed Coordinate Space**: `k_code_surface_nodes` and `k_file_tree_nodes` hardcode `x = 1829.0f` (off-screen right of 1829px viewport), and `k_inline_diff_nodes` hardcodes `x = 655.0f, w = 768.0f`, without dynamic layout recomputation on window resize or HiDPI scaling.
5. **No Native Desktop File Watcher / IPC Bridge**: `file-tree-paused-notice` and `review-changes-loading` have no native `inotify`/fs-watch or git-status IPC backing.

### 5.2 Mobile & Narrow-Viewport Gaps (`web/ui/editor/`, `web/ui/grid*`)

1. **Zero Responsive Breakpoints**: None of `editor_append.css`, `grid_append.css`, `grid_a.css`, or `grid_b.css` contain `@media` queries for mobile (`<= 618px` / `<= 768px`) or tablet viewports.
2. **Unusable Mobile Editor/Diff Layout**: Fixed `248px` `.csg-file-tree` sidebar permanently consumes ~66% of a 375px phone screen, squeezing `.csg-editor-pane` to `127px`. `.csg-diff-toolbar` (`height: 36px`, 6+ buttons) clips horizontally. Side-by-side split diff (`50% / 50%`) is unreadable on narrow screens and does not auto-fallback to unified mode.
3. **Broken Fixed-Position Layout in `grid_a.css`**: Hardcoded `position: fixed` coordinates (`left: 655px`, `left: 1743px`, `left: 1829px`) push the composer, greeting, and toolbar completely off-screen on mobile and tablet devices.
4. **Touch & Pointer Input Gaps**: `grid_tree.js` (`attachSidebarSash`, `attachTilingSplitter`) and `grid_a_layout.js` use `mousedown`/`mousemove`/`mouseup` instead of Pointer Events (`pointerdown`/`pointermove`/`pointerup` with `setPointerCapture`), breaking touch resizing on mobile/tablet. Interactive controls (`.csg-ed-toolbtn` at `26px`, `.csg-aux-tab-close` at `16px`, `.csg-expand-btn` at `~22px`) are well below the 44x44px mobile touch-target minimum.
5. **Safe-Area Insets**: `editor_append.css` and `grid_b.css` do not apply `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` padding for notched mobile devices and PWA standalone mode.
