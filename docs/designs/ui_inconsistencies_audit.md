# Darkmatter UI Inconsistencies Audit

Scope: read-only sweep of `web/ui/{shell,header,composer,modelpop,accounts,settings,sidebar,menus}/` and rendered `dist/web/` in headless Chrome (ephemeral `127.0.0.1:0` server) at desktop `1440x900` and mobile `390x844`.

Zero product source files were modified.

## Summary Counts (New / Remaining Beyond Active Dispatches)

- **P0 (broken / dead UI / severe clipping or branding leak)**: 5
- **P1 (layering, anchoring, dead selector drift, mobile touch targets, branding leaks)**: 10
- **P2 (label/copy/icon/CSS inconsistencies and stale test/dist hygiene)**: 9
- **Total new/remaining findings**: 24
- **Already dispatched (tracked separately below, not double-counted)**: 6 urgent fixes (`#241`, `#242`, `#244`, `#245`, `#246`, `#247`) plus overlay coordinator bus (`#257` through `#262`).

## Already Dispatched (Do Not Duplicate)

| Dispatch | Owner | Symptom Confirmed During Audit |
|---|---|---|
| `#241` + `#260` | `fix-composer-popups` | `+` (`add-context`) popup positioning above button, effort flyout hover grace, `View Usage` wiring, `CSGOverlayCoordinator` wiring. |
| `#242` | `fix-mobile-target` | `devbox` / `SSH: browser` fallbacks in `responsive_mobile.js` and `#mcp-button` mobile drawer parity (reported ready in `#250`). |
| `#244` + `#261` | `comp-modelpop` | Inline `Reasoning Effort` in `renderOrchestratorSubmenuHtml()` removed in favor of cascading level-2 flyout, `#csg-model-selector-view-usage` wired, `CSGOverlayCoordinator` wiring (reported ready in `#256`). |
| `#245` + `#259` | `comp-footer` | Dead `#agy-sidebar-usage-toggle-btn` vs `#titlebar-history-button`, hide `#titlebar-open-editor` on non-Conversation views (Chrome confirmed `overviewBtn` visible on `NewRun` at `1332,42`), pin `#toggle-aux-sidebar` (Chrome confirmed **592px horizontal shift**: `x=1396 -> x=804` on toggle) + open-state icon, vector favicon, `CSGOverlayCoordinator`. |
| `#246` + `#262` | `comp-accounts` | `bindTitlebarUsageClock()` binding `#agy-sidebar-usage-toggle-btn` and profile dropdown `View Usage` popover fallback (reported ready in `#251`), `CSGOverlayCoordinator`. |
| `#247` | `comp-settings` | Appearance declutter, `[On] [Off]` pairs to `.csg-switch`, Profile Identity moved to Account, Custom Instructions UX, pruned internal patch flags in `SETTINGS_MOD_DEFINITIONS` (reported ready in `#240`, `#255`). |
| `#257` | `fix-overlay-bus` | Shared `window.CSGOverlayCoordinator` to dismiss prior popovers when clicking another dropdown. |

---

## P0 Findings (5)

### P0-1: Command Palette "Toggle Sidebar" action is 100% dead
- **Location**: `web/ui/shell/shell_hydrate.js:3873` (and `12455`, `12714`)
- **Evidence**: Command Palette looks up `document.getElementById("sidebar-toggle-button")` (does not exist; real DOM ID is `sidebar-toggle` in `web/ui/shell/index.html:297`), then falls back to `new CustomEvent("csg:shortcut", { detail: { actionId: "toggle-sidebar" } })`. `handleShellShortcutAction()` at line `12455` only handles camelCase `"toggleSidebar"` / `"toggleLeftSidebar"`, so the hyphenated `"toggle-sidebar"` silently no-ops.
- **1-line fix**: Change `getElementById("sidebar-toggle-button")` to `getElementById("sidebar-toggle")` and `actionId: "toggle-sidebar"` to `actionId: "toggleSidebar"` in `web/ui/shell/shell_hydrate.js:3873`.

### P0-2: Mobile `permissions-selector-trigger` collapses to 28px width with empty label
- **Location**: `web/ui/mobile/responsive_mobile.css` / `web/ui/composer/composer_append.css` (rendered button `[data-testid="permissions-selector-trigger"]`)
- **Evidence**: Headless Chrome at `390x844` measured `permsBtn` = `{ x: 263, y: 729, w: 28, h: 36, right: 291, bottom: 765, text: "" }`. Label `"Turbo"` disappears completely and hit target is `28x36` (well below the `44x44` mobile minimum).
- **1-line fix**: Give `[data-testid="permissions-selector-trigger"]` `min-width: 44px; min-height: 44px;` and `flex-shrink: 0;` in `web/ui/mobile/responsive_mobile.css` while hiding verbose secondary model text first so the permission mode pill keeps its icon and accessible hit box.

### P0-3: Sidebar "Customize Sidebar" menu and "Create New Project" modal use hardcoded static coordinates and clip off-screen on mobile
- **Location**: `web/ui/sidebar/sidebar.js:681` and `web/ui/sidebar/sidebar.js:694`
- **Evidence**:
  - `[data-testid="customize-sidebar-menu"]` has inline `style="top:196px;left:224px;"` (never anchored to its trigger button; drifts on resize/scroll and clips on `390px` mobile).
  - `[data-testid="project-folder-selection-step"]` has inline `style="top:120px;left:280px;width:340px;"` (`280 + 340 = 620px > 390px`, clipping 230px off the right edge on mobile).
- **1-line fix**: Replace hardcoded `top`/`left` inline styles with viewport-clamped anchor positioning on desktop and centered `position: fixed; left: 12px; right: 12px; width: auto; max-width: 360px;` on mobile (`<= 767px`).

### P0-4: Leftover Google / Antigravity third-party disclaimer in Plugins view
- **Location**: `web/ui/shell/shell_hydrate.js:9568-9569`
- **Evidence**: Renders verbatim text: `"Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here: https://policies.google.com/privacy"`. (While `plugins_marketplace.js` cleans this in `#249`, the fallback renderer inside `shell_hydrate.js` still ships the raw Google/Antigravity text.)
- **1-line fix**: Replace lines `9568-9569` with neutral Darkmatter third-party plugin notice copy and remove the `policies.google.com/privacy` link.

### P0-5: `dist/web/` is stale relative to `web/ui/` source
- **Location**: `dist/web/index.html` vs `web/ui/shell/index.html` (and `dist/web/ui/mobile/responsive_mobile.js` noted in `#250`)
- **Evidence**: Verified directly on disk: `web/ui/shell/index.html` has `#mcp-button` (`True`), `dist/web/index.html` does NOT (`False`), so Chrome rendering `dist/web/` shows `mcpBtn: null` and pre-fix `overviewBtn` / `auxToggle` / `usageBtn` behavior.
- **1-line fix**: Rebuild and resync `dist/web/` (including `Makefile` copies flagged in `#258`) after the active wave lands, before running `--dist` verification.

---

## P1 Findings (10)

### P1-1: Severe z-index inversion and 7-way collision at `z-index: 2147482000`
- **Location**:
  - `web/ui/composer/composer.js:4603` (`flyout.style.zIndex = "10000"`)
  - `web/ui/shell/shell_append.css:1546` (`.csg-popover-menu { z-index: 99992; }`)
  - `web/ui/sidebar/sidebar_append.css:513` (`#agy-account-menu { z-index: 2147482000; }`)
  - `web/ui/settings/settings_append.css:158` (`#csg-settings-backdrop { z-index: 2147482000; }`)
  - `web/ui/modelpop/modelpop_append.css:46` (`.agy-effort-flyout.csg-modelpop-live { z-index: 2000 -> 2147482000; }`, overridden by `2147482100` at line `155`)
  - `web/ui/modelpop/modelpop.css:89` (`.agy-overlay.surface-glass { z-index: 2147482000; }`)
  - `web/ui/menus/menus_append.css:198,472` (`Typeahead menu`, `.csg-menu-surface.agy-overlay` at `2147482000`)
  - `web/ui/composer/composer_append.css:666` (`[data-mention-menu] { z-index: 2147482000; }`)
  - `web/ui/accounts/profile_dropdown.js:244` (`[data-agy-usage-popover='1'] { z-index: 2147482010; }`)
  - `web/ui/shell/shell_hydrate.js:13426` (`#csg-downloads-dropdown { z-index: 2147482150; }`)
  - `web/ui/menus/menus_append.css:243,362` (`#agy-account-menu { z-index: 2147483000; }`, submenu `2147483010`)
- **Evidence**: Seven unrelated overlays tie at `2147482000`, while `.csg-popover-menu` (`99992`) and `composer.js` effort flyout (`10000`) sit orders of magnitude below Settings, Usage, Downloads, and Account popovers.
- **1-line fix**: Define a single CSS z-index ladder in `shell_append.css` (`--z-modal`, `--z-popover`, `--z-submenu`, `--z-tooltip`) and point all overlays (including `.csg-popover-menu` and `composer.js:4603`) to those tokens.

### P1-2: `web/ui/menus/menus_runtime.js:34` trigger selector does not match `#app-logo-menu-trigger`
- **Location**: `web/ui/menus/menus_runtime.js:34` vs `web/ui/shell/index.html:293`
- **Evidence**: `menus_runtime.js:34` binds `"[aria-label='Darkmatter menu'], [aria-label='Antigravity menu']"`, but `web/ui/shell/index.html:293` renders `id="app-logo-menu-trigger" aria-label="Application Menu"`. In Chrome, clicking `#app-logo-menu-trigger` worked via another handler in `shell_hydrate.js`, leaving the `menus_runtime.js` binding dead and retaining the old `'Antigravity menu'` selector.
- **1-line fix**: Update `menus_runtime.js:34` selector to `"#app-logo-menu-trigger, [aria-label='Application Menu'], [aria-label='Darkmatter menu']"`.

### P1-3: All 10 `anchorDomId` entries in `menu_registry.js` point to nonexistent DOM IDs
- **Location**: `web/ui/menus/menu_registry.js` (e.g. line `118` `"csg-composer-plus-btn"`)
- **Evidence**: Cross-check against `web/ui/shell/index.html` found 10/10 missing IDs: `#csg-composer-plus-btn`, `#csg-composer-mode-btn`, `#csg-composer-workspace-btn`, `#csg-header-more-btn`, `#csg-composer-model-btn`, `#csg-header-search-btn`, `#csg-sidebar-settings-btn`, `#csg-sidebar-customize-btn`, `#csg-sidebar-pinned-actions-btn`, `#csg-sidebar-conv-more-btn`.
- **1-line fix**: Update each `anchorDomId` in `web/ui/menus/menu_registry.js` to the real shell ID/selector (e.g. `add-context-button` testid, `permissions-selector-trigger`, `csg-workspace-picker`, `titlebar-more-actions`, `model-selector-trigger`, `sidebar-search-button`, `settings-button`).

### P1-4: Leftover `devbox` strings in Settings Browser & Environments definitions
- **Location**: `web/ui/settings/settings_data.js:894,908,909,1141,1152,1154`
- **Evidence**:
  - `:894`: `"Run the integrated Chromium browser locally or stream it over SSH from devbox."`
  - `:908-909`: `defaultValue: "SSH Stream (devbox)"`, `options: ["SSH Stream (devbox)", "Local CDP", "Auto"]`
  - `:1141`: `"Connected SSH remotes, holyWisp environments, and devbox runtime status."`
  - `:1152,1154`: `id: "env_devbox"`, `"Primary holyWisp devbox environment."`
- **1-line fix**: Replace `"devbox"` with `"remote host"` / `"SSH Stream"` across `settings_data.js:894,908,909,1141,1154` and rename `env_devbox` label/copy to neutral remote host copy.

### P1-5: Leftover `Antigravity` / `Google` user-visible strings and `antigravity.google` links in Settings
- **Location**: `web/ui/settings/settings_data.js:768,1038,1182,1193,1308` and `web/ui/settings/settings_modal.js:2166-2186,3227`
- **Evidence**:
  - `settings_data.js:768`: `learnMoreUrl: "https://antigravity.google/docs/permissions"`
  - `settings_data.js:1038`: `"Toggle Antigravity patches and UI mods on the fly."`
  - `settings_data.js:1182`: `"When toggled on, Antigravity collects usage data to help Google enhance performance and features."`
  - `settings_data.js:1193`: `"Receive product updates, tips, and promotions from Google Antigravity via email."`
  - `settings_modal.js:2166-2186`: `"When toggled on, Antigravity will use your AI credits..."` plus `https://antigravity.google/g1-activity` and `https://antigravity.google/g1-credits`.
  - `settings_modal.js:3227`: `https://antigravity.google/terms`.
- **1-line fix**: Reword all user-facing strings to `Darkmatter` and remove/neutralize dead `antigravity.google` links (or point to Darkmatter docs/account URLs).

### P1-6: Leftover `"Antigravity"` badge in Sync Session target switcher
- **Location**: `web/ui/shell/shell_hydrate.js:9162-9163` and `9198-9199`
- **Evidence**: `session.kind === "antigravity" ? "Antigravity" : ...` renders `[Antigravity]` inside the execution target switcher label (`#csg-remote-switcher`).
- **1-line fix**: Map `kind === "antigravity"` display label to `"Darkmatter Desktop"` (or `"Desktop"`) while keeping the internal key check unchanged.

### P1-7: Leftover `"Antigravity"` column heading in Usage popover
- **Location**: `web/ui/accounts/profile_dropdown.js:407,409`
- **Evidence**: `for (const lbl of ["Antigravity", "G 5h", "G Wk", "C 5h", "C Wk"])` renders `"Antigravity"` as the section title inside `[data-agy-usage-popover='1']`.
- **1-line fix**: Change `"Antigravity"` header label to `"Accounts"` or `"Darkmatter"` in `profile_dropdown.js:407,409`.

### P1-8: Mobile composer top pill row and quick-action chips clip horizontally past `390px`
- **Location**: `web/ui/mobile/responsive_mobile.css` / `#csg-branch-picker`, quick-action chips `Attach` and `Voice`
- **Evidence**: Headless Chrome at `390x844` (non-scrolled initial state) reported offscreen/clipped controls right of `vw=390`:
  - `#csg-branch-picker`: `[339, 584, 422, 616]` (32px past right edge)
  - `Attach` chip: `[346, 630, 402, 666]` (12px past right edge)
  - `Voice` chip: `[407, 630, 457, 666]` (67px past right edge)
  - Also `Swarm` `[22, 899, 84, 931]`, `Overview` `[88, 899, 164, 931]`, `csg-mobile-aux-close` `[172, 893, 216, 937]` sit below `vh=844` inside a hidden/offscreen mobile aux container.
- **1-line fix**: Add visible right-edge fade mask + `overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity;` (or `flex-wrap: wrap` for the pill bar) and `aria-hidden`/offscreen `display: none` when the mobile aux sheet is closed.

### P1-9: Conflicting `#agy-account-menu` definitions across two stylesheets
- **Location**: `web/ui/sidebar/sidebar_append.css:509-519` vs `web/ui/menus/menus_append.css:243`
- **Evidence**: `sidebar_append.css:509` defines `#agy-account-menu { position: absolute; bottom: 76px; left: 8px; z-index: 2147482000; ... }` while `menus_append.css:243` overrides `#agy-account-menu` with `z-index: 2147483000`. Depending on stylesheet load order, positioning and layering jump unpredictably.
- **1-line fix**: Delete the duplicate `#agy-account-menu` rule in `sidebar_append.css:509-520` and keep one canonical definition using the shared z-index token.

### P1-10: Muddy Google `#4285f4` gradient stop remains in AI Studio family SVGs and accent fallbacks
- **Location**:
  - `web/ui/modelpop/brand_family_svgs.js:10` (`"aistudio"`, `stops=['#4285f4', '#9b72cb']`)
  - `web/ui/modelpop/brand_family_svgs.js:40` (`"ai-studio"`, `stops=['#4285f4', '#9b72cb']`)
  - `web/ui/modelpop/modelpop.js:88` (`AISTUDIO_CLEAN_SVG`, `stops=['#4285f4', '#9b72cb']`)
  - `web/ui/accounts/accounts.js:18` (`VERBATIM_FAMILY_SVGS`, contains `#4285f4`)
  - `web/ui/header/header_append.css:614-615` (`var(--agy-group-color, #4285f4)`)
- **Evidence**: Note `M144.248`, `M175.277`, `M55.39`, `#EA4335`, `#FBBC04` are all clean (`0` hits in JS), and `gemini` already uses the updated stops (`#b668a4/#3884f4/#4cbd9f`). Only `aistudio`/`ai-studio` and CSS fallbacks still carry `#4285f4` (plus `#34a853`/`#ea4335` status rings in `live.css:4146-4148,4176-4178,6555-6556`).
- **1-line fix**: Sync `aistudio`/`ai-studio` SVGs in `brand_family_svgs.js`, `modelpop.js:88`, and `accounts.js:18` to the clean `#b668a4/#3884f4/#4cbd9f` brand stops and replace `#4285f4` fallback in `header_append.css:614-615` with `var(--primary, #d6006c)`.

---

## P2 Findings (9)

### P2-1: Effort submenu label mismatch (`"Thinking effort"` vs `"Reasoning Effort"`)
- **Location**: `web/ui/composer/composer.js:4600,4613` vs `web/ui/modelpop/modelpop.js:2042` and `web/ui/menus/menu_registry.js:71`
- **Evidence**: `composer.js` renders `"Thinking effort"` in both `aria-label` and header text; `modelpop.js` and `menu_registry.js` render `"Reasoning Effort"`.
- **1-line fix**: Standardize `composer.js:4600,4613` to `"Reasoning Effort"` (matching `modelpop.js` and `menu_registry.js`).

### P2-2: `profile_dropdown.js` `cleanDisplayName()` does not strip leading `"? "`
- **Location**: `web/ui/accounts/profile_dropdown.js:47-51`
- **Evidence**: Rejects exact `"?"` and `"Sign in Guest"` but passes through `"? Darcy Reed"` or `"? Sign in Guest"` unchanged (unlike `cleanAccountLabel()` updated in `settings_modal.js` per `#240`).
- **1-line fix**: Normalize `const s = String(raw || "").trim().replace(/^\?\s*/, "");` at the top of `cleanDisplayName()`.

### P2-3: Inline `"On"` / `"Off"` text value in `customize-sidebar-menu`
- **Location**: `web/ui/sidebar/sidebar.js:688`
- **Evidence**: `Show Agents` row renders `<span class="text-xs text-muted-foreground">${state.showAgents ? "On" : "Off"}</span>` inside a `role="menu"` item instead of `role="menuitemcheckbox"` with a checkmark glyph or `.csg-switch`.
- **1-line fix**: Convert line `688` to `role="menuitemcheckbox" aria-checked="${state.showAgents}"` with a trailing check icon matching the sort radio rows above it.

### P2-4: Dead DOM ID lookup `#nav-back-button` / `#nav-forward-button`
- **Location**: `web/ui/shell/shell_hydrate.js:12365-12366`
- **Evidence**: Queries `#nav-back-button` and `#nav-forward-button`, neither of which exists in `web/ui/shell/index.html` or anywhere in `web/ui/`.
- **1-line fix**: Remove dead `syncNavHistoryButtons()` lookups or gate them only when history controls are mounted.

### P2-5: Dead DOM ID lookups `#csg-active-tab-summary` and `#csg-anchor-registry` in `header_tabs.js`
- **Location**: `web/ui/header/header_tabs.js:118` and `204`
- **Evidence**: Neither ID is defined anywhere in `web/ui/` or `dist/web/index.html`.
- **1-line fix**: Remove dead DOM writes in `header_tabs.js:118,204` (or keep behind an optional demo harness flag).

### P2-6: Dead DOM ID fallback `#toggle-left-sidebar` and `#agy-sidebar`
- **Location**: `web/ui/shell/shell_hydrate.js:12300,13726` and `web/ui/menus/context_menus.js:1002`
- **Evidence**: Real IDs are `#sidebar-toggle` and `#sidebar-pane`; the fallback IDs never exist.
- **1-line fix**: Drop `#toggle-left-sidebar` / `#agy-sidebar` dead fallbacks after confirming no external host injects them.

### P2-7: `SETTINGS_PROMPT_PRESETS` default preset still uses ID `"antigravity-gemini"`
- **Location**: `web/ui/settings/settings_data.js:1286` and `web/ui/settings/settings_modal.js:1065,2588,6828`
- **Evidence**: Internal preset ID `"antigravity-gemini"` leaks into persisted state (`promptsActivePreset`) and debug/export views even though its display label is now `"Darkmatter Default"`.
- **1-line fix**: Add an alias mapping `"antigravity-gemini" -> "darkmatter-default"` on load and rename the canonical ID to `"darkmatter-default"`.

### P2-8: Excess `!important` and `outline: none` surface in `shell_append.css` and `header_append.css`
- **Location**: `web/ui/shell/shell_append.css` (`outline: none` = 14, `:focus-visible` = 28, `!important` = 260); `web/ui/header/header_append.css` (`outline: none` = 5, `:focus-visible` = 3, `!important` = 6); `web/ui/settings/settings_append.css` (`outline: none` = 7, `:focus-visible` = 9, `!important` = 29)
- **Evidence**: Static scan shows `header_append.css` strips focus outline in 5 rules while only defining 3 `:focus-visible` replacements, risking invisible keyboard focus rings on tabstrip/header controls.
- **1-line fix**: Ensure every `outline: none` rule in `header_append.css` and `shell_append.css` pairs with a `:focus-visible` ring using `--focus-ring-color`.

### P2-9: Desktop `plusBtn` x-coordinate jump during `#toggle-aux-sidebar` transition
- **Location**: `web/ui/shell/shell_append.css` / composer layout transition (measured in Chrome at `1440x900`)
- **Evidence**: Immediately after clicking `#toggle-aux-sidebar` and waiting 350ms+250ms, `#agent-input-box` sat at `left: 461` while `[data-testid="add-context-button"]` briefly measured `x: 291` (vs `x: 470` initially)  -  a 179px transient desync between the outer composer box and its inner bottom-bar `+` button.
- **1-line fix**: Align transition timing/properties on `#main-sheet` and `[id="antigravity.agentSidePanelInputBox"]` so the `+` button never detaches horizontally from `#agent-input-box` during aux sidebar animation.

---

## Checks That Passed Clean

- Duplicate DOM IDs in `web/ui/shell/index.html`: **0**
- Duplicate DOM IDs in `dist/web/index.html`: **0**
- Missing `data-testid` selector references across scoped `web/ui/` JS: **0**
- `M144.248`, `M175.277`, `M55.39` stale icon paths across scoped `web/ui/`: **0 hits**
- `#EA4335` / `#FBBC04` muddy stops in JS brand SVG maps: **0 hits** (only CSS ring token `--agy-ring-low: #ea4335` in `live.css`)
- `? Sign in` / `Sign in Guest` / `SSH: browser` strings in scoped `web/ui/` source: **0 hits**
- Console errors / uncaught page exceptions on initial `dist/web/` load at `1440x900` and `390x844`: **0**
- Horizontal document overflow (`scrollWidth > innerWidth`) on `dist/web/` at both `1440x900` (`1440`) and `390x844` (`390`): **false**
- Desktop `permissions-selector-trigger` popup placement: `[750, 611, 1156, 784]` (zero clipping)
- Mobile `permissions-selector-trigger` popup placement: `[8, 501, 382, 674]` (zero clipping)
- Profile dropdown `#agy-account-menu` opening from `#sidebar-account-footer-button`: visible at `[8, 482, 256, 850]` with calm `Darcy Reed - Guest` header
- `#settings-button` hidden in sidebar footer intentionally via `#settings-button[data-agy-hidden-native-settings='1']{display:none;}` (`profile_dropdown.js:157`) because Settings lives inside `#agy-account-menu`
