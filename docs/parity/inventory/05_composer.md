# Parity Inventory 05: Composer Bar (`web/ui/composer/` + `src/uikit/composer/`)

Audited against Antigravity 2.43.1 (`parity/dom/live_rip/composer.html`, `parity/dom/live_rip/composer.json`, `parity/dom/live_rip/slash_menu.html`, `parity/dom/live_rip/dropdowns.html`, `parity/engine/snapshots/ref/home.json`, `parity/engine/snapshots/ref/chat_thread.json`, `parity/reverse/bundles/main.js`, and `docs/parity/interactive-wiring-inventory.md`).

Summary counts:
- Files audited: 14 (13 text files = 37,155 lines + 1 binary WASM = 22,141 bytes; raw `wc -l` = 37,228)
- Discrepancies and gaps: P0=5, P1=11, P2=8

---

## 1. Files & Line Counts

| Path | Lines | Notes |
| --- | ---: | --- |
| `src/uikit/composer/csg_composer_wasm.c` | 133 | WASM reactor bridge for C snow engine + scope gate |
| `src/uikit/composer/csg_uikit_composer.c` | 684 | Static-const 40-node VDOM descriptor, 16 tokens, 14 events, 5 menu refs |
| `src/uikit/composer/csg_uikit_composer.h` | 206 | Composer node/event enums, layout/snow/menu structs, API declarations |
| `src/uikit/composer/csg_uikit_composer_anchors.inc` | 228 | Static-const 212-row parity anchor metadata table (`composer-0001`..`composer-0212`) |
| `src/uikit/composer/test_uikit_composer.c` | 143 | C11 unit test for descriptor, VDOM zero-alloc mount, snow, scope gate, anchors |
| `web/ui/composer/composer.html` | 387 | Standalone composer harness HTML + 5 inline menus |
| `web/ui/composer/composer.js` | 2970 | `CsgComposerController`, `CsgComposerPalette`, `CsgPermissionModeController`, `CsgChatBarSwitchersController` |
| `web/ui/composer/composer_append.css` | 563 | Custom properties, snow/christmas theme tokens, standalone positioning, menu/chip styles |
| `web/ui/composer/composer_voice_ext.js` | 1519 | 212-row JS parity anchor table + 20-line `CsgComposerVoiceDock` stub (unloaded in live shell) |
| `web/ui/composer/csg_composer_snow.wasm` | 73* | Binary WASM module (22,141 bytes; `*` = raw `wc -l`) |
| `web/ui/composer/css/compiled_tailwind.css` | 16936 | Verbatim copy of `parity/css/stylesheets/compiled_tailwind.css` (MD5 `d41ab6d0b133a53c5f5624756997103a`) |
| `web/ui/composer/css/jetbox.css` | 3328 | Verbatim copy of `parity/css/stylesheets/jetbox.css` (MD5 `ed31b1b43683b0aa52baa580ff8c6e04`) |
| `web/ui/composer/css/live.css` | 9992 | Verbatim copy of `parity/css/stylesheets/live.css` (MD5 `a98d672978c2823c3c741f124245c558`) |
| `web/ui/composer/test_composer_parity.mjs` | 66 | Node parity check (212/212 anchors, zero hardcoded projects, WASM snow smoke test; PASS) |
| **Total** | **37,228** | **14 files (37,155 text lines + 22,141-byte WASM)** |

---

## 2. Implemented & Verified 1:1

- Verbatim stylesheets: `web/ui/composer/css/{compiled_tailwind,jetbox,live}.css` match `parity/css/stylesheets/*.css` byte-for-byte (MD5 verified).
- C11-to-JS parity anchor registry: all 212 `docs/checklist/feature_parity.json` rows for `ui-composer` match 1:1 between `src/uikit/composer/csg_uikit_composer_anchors.inc` and `web/ui/composer/composer_voice_ext.js` (`node web/ui/composer/test_composer_parity.mjs` passes 212/212).
- Real C snow engine WASM bridge: `csg_composer_wasm.c` -> `csg_composer_snow.wasm` runs `csg_snow_step`, `csg_snow_pack_vertices`, `csg_snow_pack_puffs`, `csg_snow_puff`, and drift height/corner profile packing with zero CSS snow animation, `visibilitychange` idle pause (`composer.js:395-404`), and typing/clear puffs (`composer.js:743-750`).
- Scope header gate: `csg_uikit_composer_show_scope_header()` (`csg_uikit_composer.c:632-634`, WASM export `csg_composer_wasm.c:131-133`, JS `composer.js:110-127`) shows workspace/branch row strictly on `new_conversation` with no active conversation.
- Zero hardcoded workspace rows in `composer.html`: `setWorkspaces()` (`composer.js:130-156`) and `openProjectPicker()` (`composer.js:2470-2523`) hydrate strictly from live state / `/api/projects` with live search filter and `"No Project"` option.
- Slash (`/`) and `@` mention typeahead core: `CsgComposerPalette` (`composer.js:900-1365`) hydrates `/api/slash-commands` (with 15 built-in fallback commands) and `/api/mentions?q=...`, supports Up/Down/Enter/Tab/Escape keyboard navigation, mouse hover sync, and auto-grow up to `300px`.
- Queued messages stack: `CsgComposerPalette` (`composer.js:1417-1556`) implements enqueue, collapse/expand, `Send all (N)`, `Send Now`, `Edit`, `Move Up`, `Move Down`, and `Delete` backed by `/api/messages/queue` using verbatim Antigravity Tailwind classes (`AGY_BTN_PRIMARY_SM`, `AGY_BTN_GHOST_ICON_SM`, `AGY_BTN_SECONDARY_XS`).
- Agent permissions / execution mode switcher: `CsgPermissionModeController` (`composer.js:1671-1900`) implements all 5 modes (`Turbo` default, `Auto`, `Ask`, `Plan`, `Review`), `localStorage` + `POST /api/preferences` persistence, custom event dispatch, and `window.fetch` hook injecting `permissionMode` and `model` into `/api/messages/{stream,send,cross-project}`.
- Message input focus ring neutralization (`composer_append.css:154-184`), Enter/Shift+Enter submission, Up/Down prompt history (50 entries), and clipboard paste / file drag-and-drop listeners.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

| Sev | Location | Selector / Element | Ref (Antigravity 2.43.1) | Live (CantSeeGravity) |
| --- | --- | --- | --- | --- |
| **P0** | `web/ui/composer/composer.html:19-236` | `#csg-composer-root` subtree | 20 exact `data-testid` anchors in `live_rip/composer.json` (`agent-input-box`, `holiday-hat-button`, `holiday-snow-overlay`, `holiday-snow-ridge-hit`, `holiday-frost-dismiss-button`, `input-box-bottom-toolbar`, `project-selector-trigger`, `environment-selector-trigger`, `holiday-frost-overlay`, `add-context-button`, `model-selector-trigger`, `model-selector-trigger-label`, `permissions-selector-trigger`, `send-button`, etc.) | Standalone `composer.html` omits all 20 `data-testid` attributes and substitutes custom `data-role="..."` and `#csg-composer-*` IDs, breaking DOM diff parity on standalone composer. |
| **P1** | `web/ui/composer/composer_append.css:262-274` | `#csg-composer-plus-btn` (`add-context-button`) | `live_rip/composer.json`: `backgroundColor: rgba(0, 0, 0, 0)`, `color: rgb(188, 189, 198)` (`text-secondary-foreground hover:bg-secondary`). | Overrides to filled red circle `background-color: var(--accent, #f13941); color: #ffffff;`. |
| **P1** | `web/ui/composer/composer.html:64-68`, `composer.js:406-412`, `composer_append.css:133-136` | `#csg-composer-snow-dismiss` (`holiday-frost-dismiss-button`) | `live_rip/composer.html`: includes `can-hover:pointer-events-none can-hover:opacity-0` so dismiss button is hidden until ridge hover or focus. | Missing `can-hover:pointer-events-none can-hover:opacity-0`; `composer.js:408` sets `data-ridge-hover="true"` on root with no CSS rule in `composer_append.css`, leaving the `x` button permanently visible. |
| **P1** | `web/ui/composer/composer.html:103-112`, `src/uikit/composer/csg_uikit_composer.c:180-198` | `#csg-composer-env-btn` (`environment-selector-trigger`) | `live_rip/composer.html` & `composer.json`: `aria-label="Select Environment"`, `aria-haspopup="dialog"`, laptop Material icon, label `"Local Checkout"`, `h-7 text-base` (`138.47x28` at `804.66,837`). | `aria-label="Select branch, current: main"`, `aria-haspopup="menu"`, git-branch SVG, label `"main"`, `h-6 text-sm` (`69.98x24`), and menu header literally renders `"Branch (DESIGN)"` (`composer.html:367`). |
| **P1** | `web/ui/composer/composer.html:161-171` | `#csg-composer-input` (`[role="combobox"]`) | `live_rip/composer.html`: `spellcheck="false"`, `autocapitalize="off"`, `autocorrect="off"`, `autocomplete="off"`, `aria-autocomplete="list"`, `aria-expanded="false"`, `data-lexical-editor="true"`, `white-space: pre-wrap; word-break: break-word`, `<p data-lexical-placeholder="true">`. | `spellcheck="true"`, missing `autocapitalize`/`autocorrect`/`autocomplete`/`aria-autocomplete`/`aria-expanded`/`white-space: pre-wrap; word-break: break-word`. |
| **P1** | `web/ui/composer/composer_append.css:107-125` | `#csg-composer-root`, `#csg-composer-card`, `#csg-composer-frost-wrap` | `live_rip/composer.json`: `#antigravity.agentSidePanelInputBox` has `padding: 0px`, `backgroundColor: rgba(0, 0, 0, 0)`, `boxShadow: none`; inner card uses `p-1` (4px); frost wrap `inset-0`. | Forces `padding: 1px !important`, `background-color: var(--composer-outer-bg)`, `box-shadow: var(--composer-shadow)`, `#csg-composer-card { padding: 3px !important }`, `#csg-composer-frost-wrap { inset: -1px !important }`. |
| **P1** | `web/ui/composer/composer.html:210-217` | `#csg-composer-mode-btn` (`permissions-selector-trigger`) | `live_rip/composer.html`: responsive container-query classes `@max-[400px]/input-footer:w-7 @max-[400px]/input-footer:justify-center @max-[400px]/input-footer:!p-1.5` on button and `@max-[400px]/input-footer:hidden` on label + chevron. | All `@max-[400px]/input-footer:*` classes omitted from `composer.html:210-217` (causes footer crowding/overflow below 400px width). |
| **P1** | `web/ui/composer/composer.js:2112-2127` | `createModelFamilyBadgeSvg()` (live shell model picker) | `live.css:1471-1515` & `composer.html:194,259`: 4-color gradient Gemini sparkle and official Anthropic Claude burst path. | Replaces logos with simplified flat `#5489D6` Gemini star, 4-line asterisk for Claude, and hand-drawn hexagon for Kali/MiniMax. |
| **P2** | `web/ui/composer/composer_append.css:93-101` | `.csg-composer-standalone #csg-composer-dock` | `parity/engine/snapshots/ref/home.json:31293`: responsive flex dock (`max-width: max(30vw, var(--max-conversation-width, 48rem))`). | Hardcoded `position: fixed; left: 257px; top: 833px; width: 1564px; height: 142px;` breaks on any viewport other than 1829x983. |
| **P2** | `web/ui/composer/composer.html:24-48` | `[data-role="csg-composer-holiday-notice"]` (`holiday-hat-card-wrapper`) | `live_rip/composer.html`: animated `height: 0px; margin-inline: 14px; transition: height 460ms cubic-bezier(0.22, 1, 0.36, 1)`, left `h-7 w-7 rounded-lg bg-secondary` refresh icon badge, `bg-primary` `"Got it"` button, `rounded-md` close button. | Static `hidden` attribute (no animation), omits left icon badge, uses `bg-secondary` for `"Got it"` and `rounded-full` for close button. |
| **P2** | `web/ui/composer/composer.js:1265-1340`, `composer_append.css:544-555` | `CsgComposerPalette.popoverEl` (`chat-mention-menu`, `chat-mention-chip`) | `main.js:7814-7821,8179` & `live_rip/slash_menu.html`: `aria-label="Typeahead menu"`, grouped section headers (`chat-mention-section-header`), searching row (`mention-menu-searching-row`), footer (`mention-menu-footer`), and inline `chat-mention-chip` pills inside the editor. | Flat ungrouped list, no searching indicator, no footer hint, and inserts raw plain text `@[project:"..."]` into the editor; `.csg-mention-chip` CSS (`composer_append.css:544-555`) is completely unused. |
| **P2** | `web/ui/composer/composer.js:2309-2314`, `2358-2361` | `setProject()`, `setModel()` DOM span updates | `live_rip/composer.html`: `project-selector-trigger` first `<span>` is the folder icon wrapper `<span class="relative inline-flex shrink-0"><svg.../></span>`. | `btn.querySelector("span").textContent = val` overwrites the icon wrapper span if `#csg-workspace-label` is not the first span, destroying the folder icon; `setModel()` similarly assumes flat sibling `<span>` layout. |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

1. **[P0] Entire `web/ui/composer/composer_voice_ext.js` unloaded and `CsgComposerVoiceDock` is a stub (`composer_voice_ext.js:1-1519`)**
   - Missing control/API/state: `composer_voice_ext.js` is only imported by `test_composer_parity.mjs:7` and is never loaded in `web/ui/shell/index.html`, `composer.html`, or `csg_runtime.js`. `CsgComposerVoiceDock` (`composer_voice_ext.js:1495-1514`) only mutates 3 `dataset` strings and implements zero DOM or audio logic. Over 80 Antigravity voice/dictation surfaces (`voice-dock*`, `voice-call-*`, `voice-speed-*`, `voice-picker*`, `voice-mic-warning*`, `voice-transcript-*`, `voice-speaking-glow`, `dictation-languages-*`, `dictation-native-audio-prompt*`) are absent.
   - Fix spec: Build real voice call dock and dictation controller (WebRTC / MediaRecorder + Web Speech / backend STT+TTS endpoints), render verbatim `voice-dock`, speed slider, mute/end/feedback controls, and load it lazily from `composer.js` / `shell_hydrate.js` on mic or voice-start click.

2. **[P0] Standalone mic button is a visual no-op (`composer.js:480-486`); live shell dictation lacks interim/error/language/shortcut support (`composer.js:2720-2777`)**
   - Missing control/API/state: Standalone `#csg-composer-mic-btn` only toggles `dataset.recording` with zero speech capture. Live shell `toggleVoiceMic()` (`composer.js:2720-2777`) hardcodes `continuous = false`, `interimResults = false`, `lang = "en-US"`, lacks `chat-composer-dictation-finalizing` state, lacks `chat-composer-dictation-error` + dismiss banner, and is not wired to hold-to-talk `Ctrl+M` (`web/ui/shortcuts/shortcuts_dispatcher.js:1971-1980`).
   - Fix spec: Share a unified dictation engine between standalone and live shell with interim streaming text, finalizing spinner, dismissible `chat-composer-dictation-error` alert, configured language from Settings -> Voice, and `csg:voice:ptt-start`/`stop` listeners.

3. **[P0] Seasonal Santa hat and Holiday reset notice card completely unwired (`composer.html:19-48`, `composer.js:103, 194-205`)**
   - Missing control/API/state: `this.hatBtn` (`#csg-composer-seasonal-hat`) is queried at `composer.js:103` but never bound to a click listener. Notice card controls `[data-role="csg-composer-hide-hat-btn"]` / `holiday-hat-close-button` and `[data-role="csg-composer-holiday-got-it"]` / `holiday-hat-celebrate-button` have zero listeners in both standalone `composer.js` and live shell.
   - Fix spec: Bind `#csg-composer-seasonal-hat` click to toggle `holiday-hat-card-wrapper` (`data-open="true"/"false"` + height transition), bind close button to hide/persist hat dismissal, and bind `"Got it"` celebrate button to trigger `csg_composer_snow_puff` + dismiss notice.

4. **[P0] Attachment upload vs chip rendering split-brain, O(N^2) base64, ObjectURL leak, and missing error/retry/zipping states (`composer.js:680-725, 1058-1097`)**
   - Missing control/API/state:
     - Live shell `CsgComposerPalette.uploadAttachment()` (`composer.js:1058-1097`) posts to `/api/attachments/upload` but never renders chips in `#chat-composer-attachments`, while standalone `CsgComposerController.addFileAttachment()` (`composer.js:680-686`) renders chips locally without ever uploading.
     - `composer.js:1076-1078` converts `Uint8Array` to base64 via byte-by-byte `bin += String.fromCharCode(bytes[i])` (stalls on multi-MB images).
     - `URL.createObjectURL(file)` (`composer.js:683, 1061`) is never revoked via `URL.revokeObjectURL()`.
     - Missing Antigravity attachment states: `chat-composer-attachment-preview` lightbox trigger, `chat-composer-attachment-retry`, `chat-composer-zipping-folder`, `chat-composer-attachments-disabled-notice`, `chat-composer-media-error` + dismiss, and `attached-context-pill` / `attached-context-pill-remove`.
   - Fix spec: Unify attachment store between `CsgComposerController` and `CsgComposerPalette`, upload via `FileReader.readAsDataURL` or chunked `TextDecoder`/multipart `FormData`, revoke blob URLs on remove/submit, and render retry/zipping/error banners with verbatim `main.js:7645-7654,8335` markup.

5. **[P1] Add Context (`+`) menu dead actions & missing Connectors submenu (`composer.html:242-254`, `composer.js:521-539, 2565-2639`)**
   - Missing control/API/state: Standalone `"Drive"` (`data-context-action="drive"`) has no handler in `composer.js:526-537` (no-op); `"Browser"` inserts a stub `"Current Tab"` chip without reading browser tab state. Live shell `openAddContextPicker()` (`composer.js:2565-2639`) invents 6 different menu labels instead of Antigravity's captured 6 (`Files`, `Folder`, `Mentions`, `Actions`, `Browser`, `Drive`) and omits the `composer-connectors-submenu` (`composer-connector-row`, `composer-connector-sign-in`, `composer-connectors-browse`, `composer-connectors-manage`).
   - Fix spec: Align live shell `+` menu items verbatim to `parity/dom/menus/diffs/09_composer_plus_menu.json`, wire Drive OAuth / login redirect, wire Browser active-tab attachment, and mount the MCP/Connectors submenu.

6. **[P1] Dead buttons in standalone menus: Model refresh, Workspace "New Project", and Branch `checkout_picker` (`composer.html:258, 359, 366-371`, `composer.js:542-630`)**
   - Missing control/API/state:
     - `model_picker` header refresh button (`composer.html:258`) has zero listener.
     - `workspace_picker` `"New Project"` button (`data-workspace-action="new"`, `composer.html:359`) has zero listener; live shell `openProjectPicker()` (`composer.js:2470-2523`) omits both `"Project Settings"` and `"New Project"`.
     - `checkout_picker` (`composer.html:366-371`) has zero click handler in `composer.js`.
     - Live shell `openModelPicker()` (`composer.js:2641-2691`) omits the header quota refresh button and `"New"` badges.
   - Fix spec: Wire model refresh to `refreshModels()` + `/api/usage`, wire `"New Project"` to folder picker / project creation modal, wire `"Project Settings"` to Settings -> Environments/Project, and bind `checkout_picker` selection to `setBranch()`.

7. **[P1] Missing split-send / queue-message button, drag-over tint, and composer notification cards (`composer.js:763-773, 1388-1400`)**
   - Missing control/API/state: While streaming, Antigravity renders `chat-composer-split-send`, `chat-composer-queue-message`, `send-button-loading`, and `send-button-pending` (`main.js:7804-7806,20863-20864`). Also missing: `conversation-view-drag-tint` visual overlay during file drag, `input-box-notification-card` (with `-badge` and `-refresh`), and `conversation-open-elsewhere-banner`.
   - Fix spec: Add split-send chevron/queue action when `streaming === true`, toggle drag-tint overlay on `dragenter`/`dragleave`/`drop`, and mount notification card slot above `.surface-composer`.

8. **[P1] `handleStopIfStreaming()` sends empty `{}` to `/api/messages/cancel` (`composer.js:2780-2800`)**
   - Missing control/API/state: `POST /api/messages/cancel` body is `{}` with no `conversationId` or `runId`, preventing targeted server-side cancellation when multiple runs exist.
   - Fix spec: Include active `conversationId` (from URL `?c=` or active shell state) in `/api/messages/cancel` payload.

9. **[P2] Snow WASM canvas never resizes (`composer.js:34-37, 295-296`) and inner frost canvas is never drawn (`composer.js:97, 246-250`)**
   - Missing control/API/state: `composer.js` never calls `this.wasm.csg_composer_snow_resize(...)` and subtracts hardcoded `SNOW_CANVAS_X = 639.0` / `SNOW_CANVAS_Y = 732.0`, so flakes do not adapt to composer width changes. `this.frostCanvas` (`#csg-composer-frost-canvas`) is cleared on disable but never receives frost crystal rendering in `_renderSnowFromC()`.
   - Fix spec: Call `csg_composer_snow_resize(0, 101, hostW, 118, 101)` inside `_syncSnowCanvasDpr()` using relative coordinates `(0, 0)` instead of `(639, 732)`, and render subtle corner frost crystals onto `this.frostCanvas`.

10. **[P2] Slash/mention trigger regex only matches end-of-string (`composer.js:1221-1255`)**
    - Missing control/API/state: `_onInput()` and `selectItem()` match `/...$` and `@...$` against the end of the entire prompt rather than the caret offset, so editing earlier text cannot invoke typeahead.
    - Fix spec: Slice prompt text at current caret offset (`selectionStart` for `<textarea>`, `window.getSelection()` range offset for `contenteditable`), match the token immediately before the caret, and replace only that range.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### C11 Native Desktop (`src/uikit/composer/`)
- **[P0] Unwired static descriptor**: `csg_uikit_composer.c` (40 nodes, 16 tokens, 14 events, 5 menu refs) is only compiled into `test_uikit_composer.c` and `csg_composer_wasm.c`; it is not mounted or driven by any native desktop window/renderer loop.
- **[P1] Fixed 1829x983 desktop geometry**: All 40 nodes in `k_composer_nodes[]` (`csg_uikit_composer.c:19-397`) and `k_composer_desc.layout` (`csg_uikit_composer.c:497-520`) carry hardcoded 1829x983 pixel rects with no dynamic layout solver. Furthermore, `k_composer_nodes[]` rects for `workspace_btn`, `env_btn`, `model_btn`, and `mode_btn` (`689,915,257.31x28`, `1277.98,915,79.02x28`) disagree with `k_composer_desc.layout` (`690,916,227.7x28`, `1307.3,916,78.7x28`).
- **[P1] Missing C11 VDOM nodes and events**: No nodes or event IDs exist in `csg_uikit_composer.h`/`.c` for: slash/mention typeahead listbox, queued messages card + actions, error/dictation/media banners, holiday reset notice card, voice call dock, connectors submenu, or split-send/queue button.
- **[P1] Stale environment node**: `CSG_COMPOSER_NODE_ENV_LABEL` (`csg_uikit_composer.c:195`) still encodes `"main"` and `checkout_picker` (`is_design = true`) instead of `"Local Checkout"` (`environment-selector-trigger`).
- **[P2] Minimal WASM surface**: `csg_composer_wasm.c` only exports snow physics + `csg_composer_show_scope_header()` + `csg_composer_descriptor_node_count()`; no WASM exports for VDOM patching, slash/mention filtering, queue state, or permission mode state.
- **[P2] Anchor table disconnected from VDOM**: `csg_uikit_composer_anchors.inc` (212 rows) is pure metadata; none of the 212 `testid` strings are attached to `csg_uikit_node_t` entries.

### Mobile (`src/mobile/` + Narrow/Touch Web Viewports)
- **[P1] Zero native mobile composer implementation**: `src/mobile/csg_mobile.c` and `src/mobile/csg_mobile.h` contain no composer state, input handling, slash/mention autocomplete, voice dictation, attachment upload, or permission mode switcher.
- **[P1] Narrow viewport and touch target regressions**:
  - `composer_append.css:93-101` pins standalone dock to `left: 257px; width: 1564px` (unusable on mobile).
  - `composer.html:210-217` omits `@max-[400px]/input-footer:*` collapse classes on the permissions button, causing footer horizontal overflow below 400px.
  - `composer_append.css:128-132` hardcodes `#csg-composer-snow-canvas` to `width: 800px` and `composer.js:295` hardcodes `SNOW_CANVAS_X = 639.0`, overflowing narrow mobile screens.
  - `.csg-menu-item` (`composer_append.css:469-484`) has `padding: 5px 8px; line-height: 19px` (~29px height) without `pointer-coarse:min-h-11` (44px touch target present in Antigravity `live_rip/dropdowns.html`).
