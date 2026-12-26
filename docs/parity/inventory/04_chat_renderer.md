# Slice 04 Parity Inventory: Chat Renderer (`web/ui/chat/` + `src/uikit/chat/`)

Audit date: 2026-12-26
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/chat_thread.html`, `parity/engine/snapshots/ref/chat_thread.json`, `parity/engine/snapshots/ref/chat_narrow.json`, `parity/engine/snapshots/ref/dot_hover_preview.json`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`).

Summary counts:
- Audited handwritten slice files: 9 files, 5,867 lines (plus 3 verbatim captured vendor CSS stylesheets totaling 30,256 lines; 12 files / 36,123 lines overall).
- Findings: **P0 = 5**, **P1 = 16**, **P2 = 7** (28 total).

---

## 1. Files & Line Counts

### Handwritten Slice Files (Audited Line-by-Line)

| File | Lines | Role |
|---|---:|---|
| `web/ui/chat/chat_renderer.js` | 3,401 | Live stream turn renderer, markdown/syntax parser, worked-for-collapsible, changed-files-card, SSE client, scroll controller, lightbox, standalone `ChatSurfaceController` |
| `web/ui/chat/chat_append.css` | 1,209 | Append stylesheet for standalone and live chat surfaces, syntax tokens, lightbox, worked-for, scroll-to-bottom, changed-files-card |
| `web/ui/chat/chat_store.js` | 434 | Memory-bounded LRU chat store (24 chats, 60 turns, 8 MiB), scroll state restore (64 chats), idle pinned-tab prewarmer |
| `web/ui/chat/index.html` | 18 | Standalone chat surface harness loading verbatim CSS + `chat_append.css` + `chat_renderer.js` |
| `web/ui/chat/chat_i18n.js` | 106 | Verbatim `en.json` chat i18n subset + thinking/scroll/board formatters |
| `web/ui/chat/export_imported_chats.mjs` | 140 | CLI exporter reading local Antigravity `conversation_summaries.db` + `transcript.jsonl` into `captures/imported_chats.json` |
| `src/uikit/chat/csg_uikit_chat.c` | 389 | Static C11 VDOM descriptors for `Conversation`, `TurnDiff`, `ConversationFiles`, `ConversationEmpty` |
| `src/uikit/chat/csg_uikit_chat.h` | 70 | C11 chat surface constants, event IDs (`400..440`), and surface accessors |
| `src/uikit/chat/test_uikit_chat.c` | 100 | C11 unit test verifying VDOM mount, zero-alloc idle ticks, and `CSG_CHAT_EV_COPY_CODE` dispatch |
| **Subtotal (handwritten)** | **5,867** | **9 files** |

### Verbatim Captured Vendor Stylesheets in `web/ui/chat/`

| File | Lines | Notes |
|---|---:|---|
| `web/ui/chat/compiled_tailwind.css` | 16,936 | Verbatim Antigravity Tailwind bundle |
| `web/ui/chat/jetbox.css` | 3,328 | Verbatim Antigravity Jetbox stylesheet |
| `web/ui/chat/live.css` | 9,992 | Verbatim Antigravity live stylesheet |
| **Total (all files in slice dirs)** | **36,123** | **12 files** |

---

## 2. Implemented & Verified 1:1

- **Conversation view shell attributes** (`web/ui/chat/chat_renderer.js:2754-2790`): `conversation-view`, `autoscroll-viewport`, `data-overview-gutter-reserve="true"`, `data-media-drop-scope`, `data-autoscroll-overlay-host="true"`, `data-quotable-root="true"`, `load-older-messages-button`, and screen-reader `<h1>Conversation Log</h1>` match `parity/dom/live_rip/chat_thread.html`.
- **Conversation column width** (`chat_renderer.js:2772`, `chat_append.css:143`): `max-width: max(30vw, var(--max-conversation-width, 48rem))` matches Antigravity 768px centered column.
- **User message wrapper & bubble frame** (`chat_renderer.js:2835-2936`): `user-message`, `sr-only` "You said", `user-input-step`, `agy-user-bubble-frame`, `user-message-bubble`, `user-message-content`, `dir="auto"`, `data-quotable="true"`, and consecutive-user padding tightening (`pt-0.5` vs `pt-6`) in `mergeConsecutiveWorkedRows()`.
- **Assistant response container & step list** (`chat_renderer.js:2938-2970`): empty class on `data-testid="agent-response"`, `data-quotable="true"`, `sr-only` "Agent said", `data-step-list="true"`, and `turn-cards-container`.
- **Single merged `worked-for-collapsible` row** (`chat_renderer.js:2482-2752, 3067-3181`): consecutive worked-only turns and leading tool/thought steps merge into one `Worked for Xs >` / `Thought for Xs >` / `Exploring` collapsible with expandable thought text, categorized tool step icons/labels (`formatStepRowPresentation`), secret redaction (`redactSecretText` / `redactSecretsValue`), and bounded LRU expansion state (256 keys).
- **Changed files card** (`chat_renderer.js:3183-3355`): `changed-files-card`, `changed-files-card-header`, `+N`/`-M` counters, `changed-files-card-review` (`Review` button with difference icon dispatching `csg:open-review-diff`), expandable `max-h-[300px]` file list, and stale-fetch generation guard (`changedFilesMountGen`).
- **Scroll-to-bottom circular button** (`chat_renderer.js:1164-1215`, `chat_append.css:1163-1182`): 32x32 circular `agy-scroll-bottom` button (`scroll-to-bottom-button`), 25px sticky autoscroll threshold, 100px show threshold (`main.js @5062502`).
- **Image attachment strip & zoomable lightbox** (`chat_renderer.js:147-293`): 64x64 `h-16 w-16 rounded-xl` image thumbnails, `user-message-document-chip` file chips, and full-screen lightbox with 25%-300% zoom buttons, wheel zoom, keyboard shortcuts (`+`/`-`/`0`/`Escape`), and backdrop dismiss.
- **Inline links, stickers, and XSS-safe syntax coloring** (`chat_renderer.js:55-72, 295-745`): `sidecar://` Swarm pill (`remote-swarm-board-pill` with verbatim Swarm pixel icon), `conversation://` pill, `file://` chip with M-down/code SVG icon, `[sticker:0..26]` 96x96 GIFs with fallback pill, HTML comment stripping outside code spans, O(n) backtick span protection, entity-safe bare URL autolinking, and 35+ language syntax highlighter that escapes HTML before tokenization.
- **Memory-bounded LRU store & scroll restore** (`web/ui/chat/chat_store.js:1-434`): O(1) Map LRU eviction (24 chats / 60 turns / 8 MiB), 64 scroll states, idle pinned-tab prewarming (concurrency 2, `AbortController`, auto-abort on `document.hidden`).
- **Large-thread paint performance** (`chat_append.css:768-773`): `content-visibility: auto; contain-intrinsic-size: auto 96px; contain: layout style;` on stream rows.
- **C11 VDOM zero-alloc invariant** (`src/uikit/chat/test_uikit_chat.c:55-70`): static const surface tables mount with 0 heap allocations and 0 bytes per idle tick.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

| ID | Severity | File:Line | Selector / Element | Antigravity 2.43.1 Reference | CantSeeGravity Live / Standalone |
|---|---|---|---|---|---|
| **P0-1** | **P0** | `web/ui/chat/chat_append.css:1194-1203`, `web/ui/chat/chat_renderer.js:2855-2913` | `[data-testid="user-message-actions"]` | `main.js @8915719`, `ref/chat_thread.json`: uses `can-hover:opacity-0` (`@media (hover: hover)`) so touch devices always show Copy/Undo; on desktop uses `can-hover:absolute can-hover:end-full can-hover:top-1/2 can-hover:-translate-y-1/2` (plus `@max-[660px]/user-message:flex-col-reverse`) so actions float outside the bubble without stealing flex width. | `chat_append.css:1194` forces `opacity: 0; pointer-events: none` unconditionally (Copy and Undo are unreachable on touch/mobile). `chat_renderer.js:2855` places `uActions` as an in-flow flex sibling inside `bubbleRow`, consuming ~120px of horizontal space even while invisible and squeezing user bubbles on narrow viewports. |
| **P0-2** | **P0** | `web/ui/chat/chat_append.css:48-73` | `.csg-chat-shell`, `.csg-chat-shell .animate-shimmer-text` | Responsive flex pane (`flex-1 min-h-0 flex flex-col`); `.animate-shimmer-text` runs CSS shimmer keyframes at auto width. | Hardcodes `position: fixed; left: 257px; top: 40px; width: 1564px; height: 935px;` (breaks all non-1829x983 viewports in standalone mode). Lines 62-73 force `width: 84px !important; height: 20px !important; animation: none !important;` which kills the shimmer animation and clips text longer than 84px. |
| **P1-1** | **P1** | `web/ui/chat/chat_append.css:1098-1103, 1232-1239` | `[data-testid="worked-for-collapsible"]` | `ref/chat_thread.json`: `height: 32px` (`min-h-8`), `padding: 4px 8px`, `font-size: 14px`, `line-height: 20px`. | Overridden to `min-height: 26px; padding: 2px 8px; font-size: 13.5px; line-height: 1.4;`. |
| **P1-2** | **P1** | `web/ui/chat/chat_append.css:1132-1136` | `[data-markdown-root].prose.markdown` | `ref/chat_thread.json`: `font-size: 14px` (`text-base`), `line-height: 22.75px` (`leading-relaxed`). | Overridden to `font-size: 13.75px; line-height: 1.5;` (20.625px). |
| **P1-3** | **P1** | `web/ui/chat/chat_append.css:275-296` | `code:not(pre > code)`, `.csg-inline-code` | `ref/chat_thread.json`: `fontFamily: "Google Sans Code", ui-monospace, ...`, `fontSize: 12.6px` (`0.9em`), `color: oklab(0.719948 -0.0090816 -0.0723476)` (`--code-foreground`), `backgroundColor: rgba(255, 255, 255, 0.043)`. | Sets `font-family: var(--font-mono, "JetBrains Mono", ...)`, `font-size: 0.875em` (~12.03px), `color: var(--agy-theme-code-fg, #e69d98)`, `background-color: color-mix(in oklab, var(--muted) 75%, transparent)`. |
| **P1-4** | **P1** | `web/ui/chat/chat_renderer.js:2989-3063`, `web/ui/chat/chat_append.css:1158-1160` | `[data-testid="cascade-system-message-toolbar"]` | `ref/chat_thread.json`, `main.js @9014595`: inner bar has `pt-3` (12px), buttons grouped in `<div class="flex shrink-0 items-center">` (96x24), feedback buttons carry `aria-pressed`, timestamp uses `text-sm px-1 whitespace-nowrap`, plus optional running-subagents header (`2 subagents running`). | `chat_renderer.js:2989` uses `pt-2` then `chat_append.css:1158` overrides to `padding-top: 4px`; omits inner `flex shrink-0 items-center` wrapper; omits `aria-pressed` on feedback buttons (uses inline `style.color`); timestamp uses `text-xs ml-1.5` instead of `text-sm px-1`. |
| **P1-5** | **P1** | `web/ui/chat/chat_renderer.js:2919-2926` | `[data-testid="user-message-content"]` | `ref/chat_thread.json`, `main.js @8922971`: clamps long user messages to `max-h-[9em] overflow-hidden` with `maskImage: linear-gradient(to bottom, black 85%, transparent)` and toggles to `max-h-[40vh] overflow-y-auto` on click/keyboard focus. | No `max-h-[9em]` clamp, fade mask, or expand/collapse toggle; long pasted prompts expand unbounded in the thread. |
| **P1-6** | **P1** | `web/ui/chat/chat_renderer.js:350-455`, `web/ui/chat/chat_append.css:1206-1212` | `.inline-pill`, `.csg-file-link`, `[data-testid="remote-swarm-board-pill"]` | `ref/chat_thread.json`: `text-link` computes to `rgb(106, 159, 203)` in default dark theme and adapts dynamically via `--link` per theme. | Inline `style="color: var(--agy-theme-link, #d8716c);"` and `chat_append.css:1206` hardcode coral fallback `#d8716c`, overriding `--link` (`#6a9fcb`) whenever `--agy-theme-link` is unset. |
| **P2-1** | **P2** | `web/ui/chat/chat_append.css:235-244` | `.csg-msg-body h1, h2, h3` | Distinct typographic hierarchy for H1/H2/H3 in `.prose.markdown`. | Duplicate `.csg-msg-body h3` selector on lines 237-238; collapses H1, H2, and H3 to identical `font-size: 14px`. |
| **P2-2** | **P2** | `web/ui/chat/chat_append.css:154-174` | `.csg-chat-timeline`, `.csg-timeline-dot` | `ref/chat_thread.json`, `ref/dot_hover_preview.json`: `nav[data-testid="conversation-navigator"]` positioned `absolute inset-y-0 left-0 w-7` inside `conversation-view`, with `conversation-navigator-group` bars (28x17) and `conversation-navigator-turn` dots (28x11). | Fixed `left: 18px` column of 6px dots (collides with sidebar in desktop layouts and does not anchor inside `conversation-view`). |
| **P2-3** | **P2** | `web/ui/chat/chat_renderer.js:1505-1540` | `.csg-codeblock`, `.csg-code-copy` | Antigravity code block header with icon copy button, wrap toggle, and `--editor-*` surface tokens. | Custom `.csg-codeblock` / `.csg-code-lang` / `.csg-code-copy` text button with no word-wrap toggle. |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

### P0 (Broken Core Live-Shell Integrations)

1. **[P0-3] `CSGChatStore.set()` API mismatch breaks live LRU conversation caching**
   - Location: `web/ui/chat/chat_store.js:146, 410` (consumed by `web/ui/shell/shell_hydrate.js:3332`).
   - Defect: `shell_hydrate.js:3332` calls `window.CSGChatStore.set(cid, entry)`, but `chat_store.js` exports `put(cid, rawTurns, meta)` and has no `set` method. Every opened conversation silently skips `CSGChatStore`, breaking instant 0ms switch-back for conversations not prewarmed on boot.
   - Fix spec: Add `set(cid, entry)` alias on `createChatStore()` (normalizing `{ turns, lastSeq, status }` or array input to `put()`), and update `shell_hydrate.js:3332` to pass `(cid, entry.turns, { lastSeq: entry.lastSeq, status: entry.status })`.

2. **[P0-4] `CSGChatRenderer.renderMarkdown()` missing from `window.CSGChatRenderer`**
   - Location: `web/ui/chat/chat_renderer.js:3360-3385` (consumed by `web/ui/shell/shell_hydrate.js:2176`).
   - Defect: `shell_hydrate.js:2176` checks `typeof window.CSGChatRenderer.renderMarkdown === "function"`, which is always `false` because `chat_renderer.js` only exports `renderMarkdownToNodes` and `renderInlineMarkdown`. Callers fall back to a degraded regex markdown renderer.
   - Fix spec: Export `renderMarkdown(mdText)` on `chat_renderer.js` and `window.CSGChatRenderer` (rendering via `renderMarkdownToNodes` into an offscreen container and returning `innerHTML`, or returning the fragment directly where DOM nodes are expected).

3. **[P0-5] Live shell `revert-button` ("Undo to this point"), feedback buttons, and per-conversation collapsible state are unwired**
   - Location: `web/ui/chat/chat_renderer.js:2898-2911, 2956-2970, 3026-3049` (called from `web/ui/shell/shell_hydrate.js:3094, 3420`).
   - Defect: `renderStreamTurnToElement()` only executes `opts.onRevert(turn)` and `opts.onFeedback(turn, dir)` when callbacks are passed, and uses `opts.conversationId` to namespace `expandedWorkedForKeys`. In live shell, `shell_hydrate.js` passes only `{ index }`:
     - Clicking `revert-button` on any user bubble is a silent no-op.
     - Clicking `Good response` / `Bad response` only sets inline `style.color` with no event dispatch (`csg:feedback-turn`) and no API call.
     - `worked-for-collapsible` expansion keys (`${stepIndex}:worked`) collide across different conversations.
   - Fix spec: Dispatch fallback `CustomEvent`s (`csg:revert-turn`, `csg:feedback-turn`) inside `renderStreamTurnToElement()` when `opts.onRevert`/`opts.onFeedback` are omitted, toggle `aria-pressed` on feedback buttons, and pass `{ index, conversationId: cid, prevRole, onRevert, onRetry, onFeedback }` from `shell_hydrate.js`.

### P1 (Unwired Controls & Missing Antigravity Systems)

4. **[P1-7] Inert `overlay-scrollbar` in `buildConversationViewShell()`**
   - Location: `web/ui/chat/chat_renderer.js:2792-2805`.
   - Missing: `overlay-scrollbar` and `overlay-scrollbar-thumb` are created with `data-visible="false"` and never updated on scroll, resize, or pointer drag.
   - Fix spec: Wire `viewport` scroll + `ResizeObserver` in `attachConversationScrollController()` to compute thumb height/offset, toggle `data-visible="true"` during scroll with idle fade-out, and support pointer drag scrubbing.

5. **[P1-8] Missing `conversation-navigator` rail and hover preview cards (`dot_hover_preview.json`)**
   - Location: `web/ui/chat/chat_renderer.js:2754-2790` (ref: `main.js @11387301`, `ref/dot_hover_preview.json`).
   - Missing: Antigravity renders `nav[data-testid="conversation-navigator"]` inside `conversation-view` with grouped `conversation-navigator-group` bars, `conversation-navigator-turn` dots, and floating `conversation-navigator-card` / `conversation-navigator-group-card` hover preview popovers showing turn snippet + click-to-jump. Live `buildConversationViewShell()` omits this entirely.
   - Fix spec: Build `conversation-navigator` inside `buildConversationViewShell()`, group turns into user/agent clusters, render hover preview card anchored to the right of the hovered dot/bar, and smooth-scroll to the target turn on click.

6. **[P1-9] Missing Antigravity rich markdown renderers (`main.js @5970265`)**
   - Location: `web/ui/chat/chat_renderer.js:1345-1499`.
   - Missing:
     - `mermaid` fenced code blocks (rendered as raw text code blocks instead of SVG diagrams).
     - LaTeX/KaTeX math rendering (`$$...$$` and `$...$` emit raw unrendered monospace text spans `.csg-math-block`/`.csg-math-inline`).
     - `carousel` and `images` fenced blocks (`Phc`, `Qhc` in `main.js @5970265`).
     - `interactive-html` / generative UI iframe sandbox (`Dhc`).
     - Nested lists (`ul`/`ol` indentation), horizontal rules (`---`/`***`), strikethrough (`~~text~~`), and H5/H6 headings (`#{1,4}` regex stops at H4).
   - Fix spec: Extend `renderMarkdownToNodes()` to handle H1-H6, `<hr>`, `~~del~~`, nested lists, and dispatch `mermaid`, `carousel`, `images`, and `interactive-html` fence blocks to dedicated lazy-loaded renderers.

7. **[P1-10] Unwired Quote-Selection (`data-quotable-root` / `data-quotable`)**
   - Location: `web/ui/chat/chat_renderer.js:2775, 2925, 2945` (ref: `main.js @4405487`).
   - Missing: DOM emits `data-quotable-root`, `data-quotable`, and `data-quotable-inline`, but no `selectionchange`/`mouseup` listener or floating "Quote" popover exists to insert quoted snippets into the composer.
   - Fix spec: Add selection listener scoped to `[data-quotable-root]` that shows a compact "Quote" popover button and dispatches `csg:quote-selection` with `{ text, conversationId, stepIndex }`.

8. **[P1-11] Missing `Fork Conversation` button and running-subagents badge in live toolbar**
   - Location: `web/ui/chat/chat_renderer.js:2989-3063` (ref: `main.js @9014595`, `ref/chat_thread.json`).
   - Missing: Standalone `ChatSurfaceController` has `Fork Conversation` (`chat_renderer.js:2158`), but live `renderStreamTurnToElement()` omits it from `cascade-system-message-toolbar`. Also missing the `Xyd` running-subagents status pill (`"2 subagents running"`) rendered above the action bar when child subagents are active.
   - Fix spec: Add optional `Fork Conversation` icon button dispatching `csg:fork-turn` and render a live subagent-count badge above the toolbar when `turn.active_subagents > 0`.

9. **[P1-12] `TurnDiff` and `ConversationFiles` views orphaned in standalone harness**
   - Location: `web/ui/chat/chat_renderer.js:1671-1700, 2236-2307` (also noted in `docs/parity/interactive-wiring-inventory.md`).
   - Missing: `renderTurnDiff()` and `renderConversationFiles()` are methods on standalone `ChatSurfaceController` and are not exported on `window.CSGChatRenderer` or mounted in the live shell chat header/aux panel.
   - Fix spec: Export standalone `renderTurnDiffView(diffs)` and `renderConversationFilesView(files)` helpers on `window.CSGChatRenderer` and wire them to live `csg:open-review-diff` and conversation header view tabs.

10. **[P1-13] `MutationObserver` misses streaming text-node deltas and `loadOlderBtn` lacks error retry state**
    - Location: `web/ui/chat/chat_renderer.js:1265-1280, 1188-1197`.
    - Missing: `mutObs.observe(observeTarget, { childList: true, subtree: true })` does not set `characterData: true`, so in-place streaming text updates do not re-trigger `scheduleStickyBottom()`. On `loadOlder()` failure, `loadOlderBtn` silently resets without showing the i18n retry message (`CHAT_I18N_EN["1022545197366908167"]`).
    - Fix spec: Add `characterData: true` to `mutObs.observe()` and catch `loadOlder()` errors to render the localized retry state on `loadOlderBtn`.

### P2 (Partial / Secondary Wiring Gaps)

11. **[P2-4] Unwired `data-file-uri` and `.csg-mention-chip` clicks in live `renderStreamTurnToElement()`**
    - Location: `web/ui/chat/chat_renderer.js:2357-2375, 2926, 2997`.
    - Defect: `wireInteractivePills()` only binds `[data-sidecar-uri]` and `[data-conversation-id]`. Clicking a `.csg-file-link` (`file://...`) triggers default browser navigation (blocked by browser security) instead of dispatching `csg:open-file`. Clicking `.csg-mention-chip` is only wired in standalone `ChatSurfaceController`, not in `wireInteractivePills()`.
    - Fix spec: In `wireInteractivePills()`, intercept `[data-file-uri]` clicks with `ev.preventDefault()` and dispatch `csg:open-file`, and bind `.csg-mention-chip` clicks to dispatch `csg:mention-open`.

12. **[P2-5] `chat_store.js` memory estimator undercounts tool/diff payloads and SSE parser omits delta events**
    - Location: `web/ui/chat/chat_store.js:20-83`.
    - Defect: `estimateTurnBytes()` ignores `turn.diff`, `turn.changed_files`, `turn.files`, and tool call `args`/`result` strings, underestimating memory against the 8 MiB cap. `parseSseTurnsFromText()` ignores `delta`, `thinking`, and `tool` SSE event names emitted by `/api/messages/stream`.
    - Fix spec: Include serialized/estimated sizes of `diff`, `changed_files`, and tool `args`/`result` in `estimateTurnBytes()`, and handle `delta`/`thinking`/`tool` events in `parseSseTurnsFromText()`.

13. **[P2-6] Unconditional `DOMContentLoaded` auto-boot in `chat_renderer.js`**
    - Location: `web/ui/chat/chat_renderer.js:3394-3401`.
    - Defect: Importing `chat_renderer.js` registers a global `DOMContentLoaded` listener that calls `bootChatSurface()` and fetches `./captures/imported_chats.json` whenever `[data-csg-chat-root]` or `#csg-chat-root` exists.
    - Fix spec: Gate auto-boot on an explicit attribute such as `[data-csg-chat-standalone="1"]` so live shell embeds never trigger a stray fetch to `./captures/imported_chats.json`.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

1. **[P1-14] `csg_uikit_chat` surfaces are not registered in `src/web/csg_ports_registry.c`**
   - Location: `src/uikit/chat/csg_uikit_chat.h:58-65`, `src/web/csg_ports_registry.c:3-24`.
   - Gap: `csg_ports_registry.c` only registers `csg_uikit_chat_runtime_surface()`, never `csg_uikit_chat_surface()`, `csg_uikit_chat_turn_diff_surface()`, `csg_uikit_chat_files_surface()`, or `csg_uikit_chat_empty_surface()`. All 4 C11 chat surfaces are unreachable from the desktop VDOM router.
   - Fix spec: Register all 4 `csg_uikit_chat_*_surface()` descriptors in `src/web/csg_ports_registry.c` and map them to `CSG_DEST_CONVERSATION`, `CSG_DEST_TURN_DIFF`, `CSG_DEST_CONVERSATION_FILES`, and `CSG_DEST_HOME`.

2. **[P1-15] C11 `k_conversation_nodes` schema and layout diverged from Antigravity 2.43.1**
   - Location: `src/uikit/chat/csg_uikit_chat.c:76-255`.
   - Gap:
     - Uses legacy custom IDs/classes (`csg-chat-pane`, `csg-thinking-toggle-0`, `csg-msg-actions-0`, `csg-user-bubble-1`, `csg-scroll-bottom-btn`) instead of verbatim Antigravity `data-testid` structure (`conversation-view`, `autoscroll-viewport`, `worked-for-collapsible`, `agent-response`, `turn-cards-container`, `cascade-system-message-toolbar`, `user-message`, `user-input-step`, `user-message-bubble`, `user-message-actions`, `changed-files-card`, `overlay-scrollbar`, `conversation-navigator`).
     - Hardcodes 1829x983 coordinates (`x=257, y=40, w=1564, h=935`; thread `x=647.5, w=768`) with no responsive narrow/mobile layout calculation.
     - Applies `bg-background` on root pane `#csg-chat-pane` (occludes Threads WebGL wallpaper when mounted inside `#agy-shell`).
     - Missing event IDs in `csg_uikit_chat.h:39-55` for `Retry`, `Review` (`changed-files-card-review`), `Load older messages`, `Open sidecar/conversation/file pill`, `Toggle tool drawer`, and `Lightbox preview`.
   - Fix spec: Align `k_conversation_nodes` tags/classes/testids with `buildConversationViewShell()` + `renderStreamTurnToElement()`, remove `bg-background` from the transparent pane root, compute rects from viewport width instead of hardcoded 1829x983 constants, and add the missing event enum IDs.

3. **[P1-16] `src/mobile/` lacks chat turn model, streaming accumulator, and LRU store**
   - Location: `src/mobile/csg_mobile.h:71-135, 191-210`, `src/mobile/csg_mobile.c:21-29`.
   - Gap: Mobile C11 core tracks `csg_mobile_conversation_t` summary rows and destination enum values (`CSG_DEST_CONVERSATION`, `CSG_DEST_TURN_DIFF`, `CSG_DEST_CONVERSATION_FILES`), but has no turn struct (`role`, `content`, `thinking`, `tool_calls`, `attachments`, `changed_files`, `step_index`), no SSE/WebRTC delta turn accumulator, no `worked-for-collapsible` grouping helper, and no bounded LRU turn/scroll cache matching `chat_store.js`.
   - Fix spec: Add a fixed-budget `csg_mobile_turn_t` ring buffer and bounded conversation turn cache in `src/mobile/csg_mobile.[ch]` mirroring `chat_store.js` caps (e.g., 24 conversations / 60 turns) plus JNI/Swift bridge accessors for mobile chat rendering.

4. **[P2-7] Static placeholder data in C11 chat surfaces with no dynamic turn-list virtualization**
   - Location: `src/uikit/chat/csg_uikit_chat.c:130-255`.
   - Gap: `k_conversation_nodes` embeds static sample strings (`"src/import/csg_import.c"`, `"just now"`, `"1m ago"`, `"Welcome back, Darcy..."`) and has no dynamic frame builder for variable-length 500-2,000+ turn threads on native desktop.
   - Fix spec: Add a dynamic `csg_uikit_chat_build_frame(csg_vdom_t *v, const csg_chat_state_t *st)` builder that emits only the visible turn window (virtualized viewport + overscan) into `csg_vdom_t` while keeping zero per-frame heap allocations via fixed scratch arenas.
