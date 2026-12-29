# Settings -> Appearance Declutter Design

Status: Design spec (read-only handoff for `@comp-settings`)
Target files (for implementer, not edited here):
- `web/ui/settings/settings_modal.js`
- `web/ui/settings/settings_append.css`
- `web/ui/settings/settings_data.js`
- `web/ui/settings/css/live.css` (override from `settings_append.css` only; avoid rewriting `live.css` directly)

Reference screenshot inspected: `media_1798579378821_7a587884.png`

---

## 1. Visual Audit: Why the Current Appearance Pane Feels Cluttered

From the screenshot (`kali.best/plugins`, Settings -> Appearance) and the live code (`web/ui/settings/settings_modal.js:1760-1910`, `web/ui/settings/css/live.css:2745-2763`):

1. **One giant outer border box around everything.** `live.css:2745-2763` gives `#agy-appearance-panel` a `1px solid var(--agy-m3-border)`, `background: var(--agy-m3-surface-subtle)`, and `padding: 14px 16px`. `live.css:2580-2588` re-applies `background-color: color-mix(...) !important` under `html.agy-bg-active.agy-bg-glass`. `settings_append.css:1092-1099` never resets those properties, so every section lives inside one heavy box with nested bordered sub-boxes (`.agy-colors-section`).
2. **Wrong vertical priority.** Above the fold in the 1024x786 modal, users see `Sidebar & Tab Bar`, `Profile Identity`, and `Festive Effects`. The actual `Theme` header is literally sliced off at the bottom edge of the viewport, and `Background` / shaders are completely off-screen.
3. **Six clunky `[On] [Off]` dual-pill pairs plus one raw checkbox.** `Browser Tabs (Pinned)`, `Sidebar`, `Mask Native Identity`, `Holiday Snow`, `Composer Frost`, and `Christmas Hat` all render two side-by-side `.agy-bg-seg-btn` pills (`On` / `Off`) instead of native `.csg-switch` toggles. `Glass` renders a bare `<input type="checkbox">`. Visual scan weight is doubled, and `Browser Tabs` / `Sidebar` put 4 equal-looking pills (`[On] [Off] [Top] [Bottom]`) in one crowded line even when the feature is disabled.
4. **Inconsistent headings and section chrome.** Sub-sections use `.agy-bg-title` with bottom `border-bottom` dividers inside `#agy-appearance-panel`, while the native sections below (`.csg-native-appearance-sections`) use `<h3>` + `.csg-settings-card`. The `Theme` and `Seasonal touches` controls are duplicated below the fold (`settings_data.js:356-425`).
5. **Unrelated profile editing inside Appearance.** `Profile Identity` (avatar picker, display name, plan badge presets, free-text badge input, mask switch) belongs with `Account` (`Hide name and email`, plan tier, email, Sign Out).
6. **Aggressive/broken footer identity.** The screenshot shows `? Sign In` in the Settings sidebar footer (`#csg-btn-account`) and `? Sign in Guest` in the main sidebar bottom-left (`#sidebar-account-footer-button`). See Section 6 for the exact root causes and selector fixes.

---

## 2. Target Layout: Breathing `.csg-settings-card` Stack

Remove the outer box from `#agy-appearance-panel` and render distinct `.csg-settings-card` sections separated by a `20px` vertical gap (`gap: 20px`). Zero nested bordered cards inside any card. Every card uses the existing `.csg-settings-card` token surface (`settings_append.css:286-291`) and `.csg-settings-row` hairline dividers (`settings_append.css:300-312`).

### 2.1 Section Order (Top to Bottom)

| # | Heading (`<h3>`) | Primary Purpose | Default Visibility |
| --- | --- | --- | --- |
| 1 | `Theme` | Preset selection (`38` themes: `6` Light, `32` Dark), `Default` reset, `All \| Light \| Dark` filter, collapsible inline `Colors` overrides | First card, immediately visible above the fold |
| 2 | `Background & Glass` | Upload / URL / Search (`66` shaders), `Glass` `.csg-switch`, `Pointer` `.csg-segmented` (`Off \| Subtle \| Normal \| Reactive`), compact shader grid | Second card, immediately below `Theme` |
| 3 | `Layout` | `Browser Tabs` `.csg-switch` + conditional `Top \| Bottom` `.csg-segmented`; `Sidebar` `.csg-switch` + conditional `Left \| Right` `.csg-segmented` | Third card |
| 4 | `Seasonal Effects` | 3 `.csg-settings-row` toggles (`Holiday Snow`, `Composer Frost`, `Christmas Hat`) + subtle December auto-off note | Fourth card |
| 5 | `Typography & Chat` | Deduplicated native controls kept from `settings_data.js`: `Conversation steps`, `Language`, `Contrast`, `Font`, `Font size`, `Code Preview` | Fifth card (replaces `.csg-native-appearance-sections` duplicates) |
| - | `Profile Identity` | **Migrated to `Account` tab** (see Section 4). Optional 1-row link card at the bottom of Appearance if cross-navigation is desired. | Removed from Appearance main flow |

### 2.2 ASCII Wireframe (Desktop, 672px content max-width)

```
Appearance
Configure the agent's visual theme and display preferences.

Theme                                [Default]  ( All | Light | Dark )
+--------------------------------------------------------------------+
| [ swatch ] [ swatch ] [ swatch ] [ swatch ]                        |
| [ swatch ] [ swatch ] [ swatch ] [ swatch ]   (max-h 240px scroll) |
|--------------------------------------------------------------------|
| Colors                (o)(o)(o)   [Reset all*]   [Customize v]     |
| (expanded only when toggled open:)                                 |
|   Accent              (o)(o)(o)(o)(o)(o)  [#d6006c]    [Reset*]    |
|   Background          (o)(o)(o)(o)(o)(o)  [#05000a]    [Reset*]    |
|   Ribbon / Shader     (o)(o)(o)(o)(o)(o)  [#7a003f]    [Reset*]    |
+--------------------------------------------------------------------+

(20px vertical gap)

Background & Glass                       [Upload]  [Reset*]
+--------------------------------------------------------------------+
| Glass                                                  (=== O) ON  |
|--------------------------------------------------------------------|
| Pointer                           ( Off | Subtle | Normal | React )|
|--------------------------------------------------------------------|
| [ Wallpaper image/GIF/video URL... ]  [ Search 66 shaders... ]     |
| [ bg ] [ bg ] [ bg ] [ bg ] [ bg ]            (max-h 200px scroll) |
+--------------------------------------------------------------------+

(20px vertical gap)

Layout
+--------------------------------------------------------------------+
| Browser Tabs                                                       |
| Show pinned conversations in a tab bar.   ( Top | Bottom ) (=== O) |
|--------------------------------------------------------------------|
| Sidebar                                                            |
| Dock the navigation sidebar left or right. ( Left | Right ) (=== O)|
+--------------------------------------------------------------------+
  * Segmented position pill only renders when that row's switch is ON.

(20px vertical gap)

Seasonal Effects                 Auto-enables in December; off Jan-Nov
+--------------------------------------------------------------------+
| Holiday Snow                                           (O ===) OFF |
|--------------------------------------------------------------------|
| Composer Frost                                         (O ===) OFF |
|--------------------------------------------------------------------|
| Christmas Hat                                          (O ===) OFF |
+--------------------------------------------------------------------+
```

### 2.3 Outer Wrapper CSS Reset (`settings_append.css`)

Add these overrides after line 1099 of `web/ui/settings/settings_append.css` (higher specificity than `live.css:2580` and `live.css:2745`, so we never rewrite `live.css`):

```css
#csg-settings-content #agy-appearance-panel,
html.agy-bg-active.agy-bg-glass [role="dialog"] #agy-appearance-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  min-width: 0;
  padding: 0 !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 0 !important;
  background: transparent !important;
  background-color: transparent !important;
  box-shadow: none !important;
  box-sizing: border-box;
}

#agy-appearance-panel[data-agy-prepended="1"] {
  margin-top: 0;
}

.csg-ap-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

.csg-ap-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 28px;
}

.csg-ap-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  letter-spacing: -0.112px;
  color: var(--foreground);
}

.csg-ap-section-note {
  font-size: 12px;
  line-height: 16px;
  color: var(--muted-foreground);
}

/* Remove nested border box around Colors inside Card 1 */
#csg-settings-content .csg-ap-colors-collapse,
html.agy-bg-active.agy-bg-glass [role="dialog"] .csg-ap-colors-collapse {
  border: none !important;
  border-radius: 0 !important;
  background: transparent !important;
  background-color: transparent !important;
  padding: 0;
}

.csg-ap-card-pad {
  padding: 14px 16px;
}

.csg-ap-grid-wrap {
  padding: 12px 14px;
}

.csg-ap-colors-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 16px 14px;
  border-top: 1px solid var(--border);
}

.csg-ap-colors-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.csg-ap-colors-dot {
  width: 12px;
  height: 12px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.csg-ap-row-controls {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.csg-ap-inputs-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 12px 14px 0;
}

@media (max-width: 767px) {
  .csg-ap-inputs-row {
    grid-template-columns: 1fr;
  }

  .csg-ap-row-controls {
    width: 100%;
    justify-content: flex-end;
  }
}

/* Note: override #csg-settings-content .agy-card padding for Appearance cards
   so .csg-settings-row dividers run edge-to-edge cleanly without double padding. */
#csg-settings-content .csg-ap-section > .csg-settings-card {
  padding: 0;
  gap: 0;
}

#csg-settings-content .csg-ap-section .csg-settings-row {
  padding: 12px 16px;
  min-height: 48px;
  box-sizing: border-box;
}
```

Key visual spacing rules:
- Gap between section cards: `20px` (matches `gap: 20px` on `#agy-appearance-panel` and `margin-bottom: 24px` used across other panes).
- Gap between section heading (`<h3>`) and its `.csg-settings-card`: `8px`.
- Internal card row padding: `12px 16px`, minimum height `48px` (also comfortable on mobile touch screens).
- Zero nested bordered boxes: do NOT add `border: 1px solid` on `.agy-colors-section`, `.agy-ap-sidebar-section`, or inner wrappers inside `.csg-settings-card`. Only individual interactive controls (swatch buttons, inputs, segmented pills) have subtle hairlines.
- Remove `.csg-native-appearance-sections` border-top divider duplication by rendering `Typography & Chat` as a standard `.csg-ap-section` directly inside the same vertical stack.

---

## 3. Card-by-Card Markup & Behavior Spec

### 3.1 Card 1: `Theme`

- Header row (outside card, `.csg-ap-section-head`):
  - Left: `<h3 class="csg-ap-section-title">Theme</h3>`
  - Right: `Default` reset button (`.agy-bg-seg-btn` with `data-ap-theme-default="1"`) + `.csg-segmented` filter group (`All | Light | Dark` with `data-ap-theme-filter="all|light|dark"`, `aria-pressed="true|false"`).
- Inside `.csg-settings-card`:
  - Grid container `.csg-ap-grid-wrap` containing `.agy-theme-grid` (`max-height: 240px; overflow-y: auto;`). Keeps existing `data-ap-theme-card` swatch cards unchanged.
  - Inline collapsible `Colors` row separated by `border-top: 1px solid var(--border)`:
    - Always-visible summary row (`.csg-settings-row`):
      - Label: `Colors` (subtitle: `Override accent, background, or shader tint.`)
      - Right cluster (`.csg-ap-row-controls`):
        - 3 miniature circular preview dots (`.csg-ap-colors-dot`) reflecting `activeAccent`, `activeBg`, `activeRibbon`
        - Conditional `Reset all` button (`data-ap-color-reset-all="1"`) shown only when `hasAnyOverride` is true
        - Disclosure button (`type="button"`, `class="csg-select-pill"`, `data-ap-colors-toggle="1"`, `aria-expanded="${Boolean(state.colorsExpanded)}"`, `aria-controls="csg-ap-colors-body"`) labeled `Customize` (closed) or `Hide` (open)
    - Collapsible body (`id="csg-ap-colors-body"`, `class="csg-ap-colors-body"`, rendered when `state.colorsExpanded` is true or `hasAnyOverride` is true on first visit):
      - `renderColorRow("accent", "Accent", ...)`
      - `renderColorRow("bg", "Background", ...)`
      - `renderColorRow("ribbon", "Ribbon / Shader", ...)`
      - No outer border box on this container; only the `border-top: 1px solid var(--border)` hairline from the summary row.
- New state key: `colorsExpanded: false` (in-memory UI state; defaults collapsed so the card stays crisp and `Background & Glass` starts visible).

### 3.2 Card 2: `Background & Glass`

- Header row (outside card, `.csg-ap-section-head`):
  - Left: `<h3 class="csg-ap-section-title">Background &amp; Glass</h3>`
  - Right:
    - Hidden `<input type="file" accept="image/*,video/*" style="display:none;" data-ap-bg-file="1" />`
    - `Upload` button (`class="csg-select-pill"`, `style="background:var(--primary);color:var(--primary-foreground);"`, `data-ap-bg-upload="1"`)
    - `Reset` button (`class="csg-select-pill"`, `data-ap-bg-clear="1"`, hidden when `state.wallpaper === "none"`)
- Inside `.csg-settings-card`:
  - Row 1 (`.csg-settings-row`): `Glass`
    - Label: `Glass` / Description: `Translucent frosted surfaces over active wallpaper or shader.`
    - Control: native `.csg-switch` (`data-switch="glass"`, `aria-checked="${state.glass !== false}"`), replacing `<input type="checkbox" data-ap-glass="1">`.
  - Row 2 (`.csg-settings-row`): `Pointer`
    - Label: `Pointer` / Description: `How strongly shaders react to cursor movement.`
    - Control: `.csg-segmented` pill group (`Off | Subtle | Normal | Reactive`) using `data-ap-pointer` with `aria-pressed="${curPointer === k}"`.
  - Block 3 (separated by `border-top: 1px solid var(--border)`):
    - `.csg-ap-inputs-row`: URL input (`data-ap-bg-url="1"`, placeholder `Wallpaper image, GIF, or video URL...`) + Shader search input (`data-ap-bg-search="1"`, placeholder `Search ${SETTINGS_WALLPAPERS.length} shaders...`, currently `66`).
    - `.csg-ap-grid-wrap`: `.agy-bg-grid.agy-bg-grid-compact` (`max-height: 200px; overflow-y: auto;`, `data-ap-bg-grid="1"`).

### 3.3 Card 3: `Layout`

- Header row (outside card): `<h3 class="csg-ap-section-title">Layout</h3>`
- Inside `.csg-settings-card`:
  - Row 1 (`.csg-settings-row`): `Browser Tabs`
    - Left:
      - Title: `Browser Tabs`
      - Description: `Show pinned conversations in a tab bar.`
    - Right (`.csg-ap-row-controls`):
      - **Conditional** `.csg-segmented` (`role="group" aria-label="Browser tabs position"`), rendered **only when `tbOn` is true**:
        - `Top` button (`data-ap-tb-pos="top"`, `aria-pressed="${tbPos === "top"}"`)
        - `Bottom` button (`data-ap-tb-pos="bottom"`, `aria-pressed="${tbPos === "bottom"}"`)
      - Native `.csg-switch` (`data-switch="showBrowserTabBar"`, `aria-checked="${tbOn}"`, `aria-label="Browser Tabs"`)
  - Row 2 (`.csg-settings-row`): `Sidebar`
    - Left:
      - Title: `Sidebar`
      - Description: `Toggle and dock the sidebar left or right.`
    - Right (`.csg-ap-row-controls`):
      - **Conditional** `.csg-segmented` (`role="group" aria-label="Sidebar position"`), rendered **only when `sbOn` is true**:
        - `Left` button (`data-ap-sb-pos="left"`, `aria-pressed="${sbPos === "left"}"`)
        - `Right` button (`data-ap-sb-pos="right"`, `aria-pressed="${sbPos === "right"}"`)
      - Native `.csg-switch` (`data-switch="sidebarVisible"`, `aria-checked="${sbOn}"`, `aria-label="Sidebar"`)

Notice how clean this is:
- When a bar is OFF, the user sees only the row label and the off switch (no dead `Top | Bottom` or `Left | Right` pills cluttering the row).
- Toggling the switch ON smoothly reveals the position segmented pill right next to it while preserving `state.browserTabs` / `state.sidebarPosition`.
- Keep `applyLayoutPrefsToDocument()` unchanged; it already writes `csg.tabstrip.visible`, `csg.tabstrip.position`, `csg.sidebar.visible`, `csg.sidebar.side`, and dispatches `csg:appearance-layout-changed` (`settings_modal.js:1357-1409`).

### 3.4 Card 4: `Seasonal Effects`

- Header row (outside card, `.csg-ap-section-head`):
  - Left: `<h3 class="csg-ap-section-title">Seasonal Effects</h3>`
  - Right: `<span class="csg-ap-section-note">${seasonalNote}</span>`
    - When `state.festiveUserConfigured` is false: `Auto-on in December, off Jan-Nov`
    - When `state.festiveUserConfigured` is true: `Manual override active` (with an optional subtle text button `Use seasonal default` if desired in a follow-up)
- Inside `.csg-settings-card`: 3 crisp `.csg-settings-row` rows, each with a native `.csg-switch`:
  1. `Holiday Snow` (`data-switch="festiveSnow"`, description `Gentle snowfall overlay in compatible themes.`)
  2. `Composer Frost` (`data-switch="festiveFrost"`, description `Subtle frost trim around the message composer.`)
  3. `Christmas Hat` (`data-switch="festiveChristmasHat"`, description `Small seasonal hat accent on app icons.`)
- Design choice: **3 direct switches (no extra master switch)** keeps the card at 3 compact rows with zero nested indentation. Clicking any toggle calls `applyFestiveEffectsToDocument(true)` (already wired at `settings_modal.js:5201`), which stamps `userConfigured: true` in `agy.festive.v1` so manual choices persist across months (`theme_presets.js:113-147`).
- Deduplication: remove the redundant native `seasonal_touches` row (`settings_data.js:413-423`) from Appearance so users do not see two conflicting snow/seasonal toggles on the same pane. Keep `SETTINGS_EVENT_IDS.SEASONAL_TOGGLE` mapped to `festiveSnow` or `festive` group telemetry if tests reference the event ID.

### 3.5 Deduplicating `.csg-native-appearance-sections`

In `settings_data.js:319-488`, the native groups below `#agy-appearance-panel` currently duplicate:
- `Theme` segmented (`settings_data.js:356-373`) -> **Remove** (replaced by Card 1 `Theme` grid).
- `Seasonal touches` switch (`settings_data.js:413-423`) -> **Remove** (replaced by Card 4 `Seasonal Effects`).
- `Dark Theme` -> `Preset`, `Background`, `Foreground`, `Accent` (`settings_data.js:426-475`) -> **Remove** (replaced by Card 1 `Theme` + inline `Colors` drawer).

Keep the genuinely distinct controls in a single clean Card 5 (`Typography & Chat`) below `Seasonal Effects`:
- `Conversation steps` (`Default | Verbose` `.csg-segmented`)
- `Language` (`.csg-select-pill`)
- `Contrast` (`Default | Strong` `.csg-segmented`)
- `Font` (`.csg-select-pill`)
- `Font size` (`.csg-select-pill`)
- `Code Preview` (`.csg-switch`, if still useful alongside `Colors`; moves cleanly into Card 1 `Colors` header or stays in Card 5)

---

## 4. Migration Plan: `Profile Identity` -> `Account`

### Rationale

- Appearance controls how the app *looks* (theme, wallpaper, layout, seasonal decoration). Identity controls *who you appear as* (avatar, display name, plan badge, masking).
- The `Account` pane (`settings_modal.js:3089-3136`, `settings_data.js:1166-1213`) already owns `Hide name and email`, plan tier display, email, and `Sign Out`.
- **The renderer already exists.** `settings_modal.js:4436-4467` already has a complete `grp.layout === "profile_identity"` card that renders:
  - Avatar upload/drop button (`.agy-ap-identity-avatar-btn`)
  - Display Name input + `Save` button
  - Plan Badge input + optional `Clear PFP` + `Reset` buttons
  - `Mask Native Identity` as a native `.csg-switch` (`data-identity-mask="1"`)!
- It just needs to be mounted inside `renderAccountPane()` (and optionally receive the `Auto | Ultra | Pro | Max` preset `.csg-segmented` pill right above the custom badge input).

### Exact Fields & Storage Preserved (Zero Breaking Change)

| State Key | Storage Key (`localStorage`) | Event / Contract |
| --- | --- | --- |
| `identityDisplayName` | `agy.identity.v1` -> `displayName` | `csg:profile-identity-changed` |
| `identityPlanBadge` | `agy.identity.v1` -> `planBadge` | `csg:profile-identity-changed` |
| `identityMaskNative` | `agy.identity.v1` -> `maskNativeIdentity` | `csg:profile-identity-changed` |
| `identityAvatarUrl` | `agy.identity.v1` -> `avatarDataUrl` | `csg:profile-identity-changed` |
| `identityHasCustomAvatar` | `agy.identity.v1` -> `hasCustomAvatar` | `csg:profile-identity-changed` |

### Exact Changes Required

1. In `renderAppearancePane()` (`settings_modal.js:1798-1832`): remove the `data-agy-appearance-identity="1"` block (and its `badgeBtnsHtml` / `maskOn` locals).
2. In `renderAccountPane()` (`settings_modal.js:3089-3136`): add a `Profile Identity` section card between `General` and `Account` using the existing `.csg-settings-card` markup from `settings_modal.js:4436-4467`. Include the `.csg-segmented` plan badge presets (`Auto | Ultra | Pro | Max` via `data-identity-badge-preset`) alongside the custom `Plan Badge` input.
3. Keep all existing event bindings (`[data-identity-file]`, `[data-identity-avatar-btn]`, `[data-identity-name]`, `[data-identity-badge]`, `[data-identity-save]`, `[data-identity-clear-pfp]`, `[data-identity-reset]`, `[data-identity-mask]`, `[data-identity-badge-preset]`) intact in `bindEvents()`. Only `[data-identity-mask-val]` can be removed once the dual `[On] [Off]` pills are gone.
4. Keep `Profile Identity` searchable in Settings search (`settings_data.js` under `slug: "account"`, `groups: [{ title: "Profile Identity", layout: "profile_identity", controls: [] }]`) so typing "avatar", "display name", or "mask" still jumps straight to `Account`.
5. Note on `Account` terms/plan copy (`settings_modal.js:3091,3121,3132`): leave those lines untouched in this Appearance pass, or track separately for Darkmatter rebranding.
6. Optional fallback link card (only if discoverability from Appearance is desired): one compact row at the very bottom of Appearance:
   - `Profile Identity` / `Display name, avatar, plan badge, and masking moved to Account.` / `<button type="button" class="csg-select-pill" data-tab-jump="account">Open Account</button>`.

---

## 5. Replacing Every `[On] [Off]` Pair with Native `.csg-switch`

### Complete Inventory (6 dual-pill pairs + 1 bare checkbox)

| Control | Current Markup (`settings_modal.js`) | Replacement `data-switch` | Handler Status (`settings_modal.js:5196-5222`) |
| --- | --- | --- | --- |
| `Browser Tabs (Pinned)` | `[data-ap-tb-enabled="1\|0"]` (lines 1775-1776) | `data-switch="showBrowserTabBar"` | Already wired at line 5200 (`applyLayoutPrefsToDocument()`) |
| `Sidebar` | `[data-ap-sb-visible="1\|0"]` (lines 1788-1789) | `data-switch="sidebarVisible"` | **Add** `key === "sidebarVisible"` to line 5200 (`applyLayoutPrefsToDocument()`) |
| `Mask Native Identity` | `[data-identity-mask-val="1\|0"]` (lines 1825-1826) | `data-identity-mask="1"` (moved to `Account`) | Already wired at lines 4460 & 5296 |
| `Holiday Snow` | `[data-ap-festive-key="festiveSnow"]` (lines 1751-1752) | `data-switch="festiveSnow"` | Already wired at line 5201 (`applyFestiveEffectsToDocument(true)`) |
| `Composer Frost` | `[data-ap-festive-key="festiveFrost"]` (lines 1751-1752) | `data-switch="festiveFrost"` | Already wired at line 5201 (`applyFestiveEffectsToDocument(true)`) |
| `Christmas Hat` | `[data-ap-festive-key="festiveChristmasHat"]` (lines 1751-1752) | `data-switch="festiveChristmasHat"` | Already wired at line 5201 (`applyFestiveEffectsToDocument(true)`) |
| `Glass` | `<input type="checkbox" data-ap-glass="1">` (line 1870) | `data-switch="glass"` | **Add** `else if (key === "glass") { applyTheme(state.theme); applyWallpaperToDocument(state.wallpaper); }` in `[data-switch]` |

### Exact Reusable Markup (matches `settings_append.css:359-393` and `settings_modal.js:2284-2295`)

```html
<div class="csg-settings-row">
  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
    <div id="csg-ap-lbl-holiday-snow" class="text-sm font-medium text-foreground">Holiday Snow</div>
    <div id="csg-ap-desc-holiday-snow" class="text-xs text-muted-foreground">
      Gentle snowfall overlay in compatible themes.
    </div>
  </div>
  <button
    type="button"
    role="switch"
    aria-checked="false"
    aria-labelledby="csg-ap-lbl-holiday-snow"
    aria-describedby="csg-ap-desc-holiday-snow"
    class="csg-switch"
    data-switch="festiveSnow"
    data-event-id="EVENT_ID_HERE"
  >
    <span class="csg-switch-thumb" aria-hidden="true"></span>
  </button>
</div>
```

### CSS Reuse (Zero New Switch CSS Needed)

`web/ui/settings/settings_append.css` already defines everything required:
- `.csg-switch` (`44x24px`, pill radius, `background: var(--sidebar-secondary)`, `transition: background-color 200ms ease-in-out`) at lines 359-372.
- `.csg-switch[aria-checked="true"]` (`background: var(--primary)`) at lines 374-376.
- `.csg-switch-thumb` (`16x16px` white circle, `translateX(4px)` off -> `translateX(24px)` on) at lines 378-392.
- `.csg-switch:focus-visible` (`outline: 2px solid var(--agy-m3-accent, #8ab4f8); outline-offset: 2px;`) at lines 463-468.

Note: also convert the `[data-ap-theme-filter]` and `[data-ap-pointer]` pill groups from `.agy-bg-seg` to `.csg-segmented` (`settings_append.css:314-357`) with `aria-pressed="${active}"` on each button so every segmented control on the pane shares one visual language and focus ring.

### ARIA, Keyboard, and Focus Preservation

- **Role & state:** `role="switch"` with `aria-checked="true"` or `aria-checked="false"` (boolean string, updated on re-render).
- **Accessible name & description:** `aria-labelledby` pointing to the row title `<div>` and `aria-describedby` pointing to the subtitle `<div>` (avoid duplicating visible text into `aria-label` when `aria-labelledby` is present).
- **Keyboard support:** Because every switch is a native `<button type="button">`, browsers handle `Tab`, `Enter`, and `Space` natively with zero custom `keydown` handler.
- **Focus restoration across `render()`:** The existing `[data-switch]` listener calls `render()`, which replaces pane innerHTML. Capture `const focusKey = btn.dataset.switch;` before `render()`, and if `document.activeElement === btn`, restore focus via `rootEl.querySelector(\`[data-switch="${focusKey}"]\`)?.focus({ preventScroll: true })` right after `render()`. (Without this, keyboard users toggling with `Space` lose focus to `document.body`.)
- **Telemetry / event IDs:**
  - `showBrowserTabBar` -> `SETTINGS_EVENT_IDS.DARK_PRESET`
  - `sidebarVisible` -> `SETTINGS_EVENT_IDS.DARK_PRESET`
  - `glass` -> `SETTINGS_EVENT_IDS.DARK_PRESET`
  - `festiveSnow`, `festiveFrost`, `festiveChristmasHat` -> `SETTINGS_EVENT_IDS.SNOW_TOGGLE`
  - All already pass through `dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, { key, value })`.

### `[data-switch]` Handler Addition (`settings_modal.js:5196-5222`)

```js
const key = btn.dataset.switch;
const shouldRestoreFocus = document.activeElement === btn;
state[key] = !state[key];
if (key === "showBrowserTabBar" || key === "sidebarVisible" || key === "moveActiveSessionFirstOnType") {
  applyLayoutPrefsToDocument();
} else if (key === "glass") {
  applyTheme(state.theme);
  applyWallpaperToDocument(state.wallpaper);
} else if (key === "festiveSnow" || key === "festiveFrost" || key === "festiveChristmasHat") {
  applyFestiveEffectsToDocument(true);
}
// ... existing sync / emit / dispatchSettingsJs2Wasm ...
render();
if (shouldRestoreFocus) {
  const next = rootEl.querySelector(`[data-switch="${CSS.escape(String(key || ""))}"]`);
  if (next && typeof next.focus === "function") next.focus({ preventScroll: true });
}
```

(Check `Number.isFinite(Number(btn.dataset.eventId))` before calling `emit()`, or make sure every new switch passes a valid `data-event-id`.)

### Segmented Control Toggle Details (`Layout` Card)

For `Browser Tabs` (`Top | Bottom`) and `Sidebar` (`Left | Right`), use `.csg-segmented`:

```html
<div class="csg-segmented" role="group" aria-label="Browser tabs position">
  <button type="button" aria-pressed="true" data-ap-tb-pos="top">Top</button>
  <button type="button" aria-pressed="false" data-ap-tb-pos="bottom">Bottom</button>
</div>
```

---

## 6. Fix Note: `? Sign In` and `? Sign in Guest` Footer Identity

In the screenshot (`media_1798579378821_7a587884.png`):
- Settings sidebar footer (`#csg-btn-account`): green avatar + `? Sign In`
- Main sidebar bottom-left (`#sidebar-account-footer-button`): `?` monogram + `Sign in Guest`

### Root Causes in Current Source

1. **`web/ui/settings/settings_modal.js:4616-4636` (Settings sidebar footer `#csg-btn-account`):**
   - `isGenericLabel` (line 4616) only filters empty strings and `"default"`. It does **not** reject `"?"`, `"Sign In"`, `"Sign in"`, `"? Sign In"`, or `"Sign in Guest"`. If `window.__CSG_SSR_STATE__.account.displayName` or `state.usage.primary.displayName` contains any of those strings, it wins immediately over `"Darcy Reed"`.
   - `domFooterName` (lines 4617-4621) reads full `document.querySelector("#sidebar-account-footer-button")?.textContent`. That concatenates the avatar monogram `<span>` (`"?"` or `"D"`) with `#sidebar-account-name` and `#sidebar-account-tier`. Its regex only rejects exact `/^sign in$/i`, so `"? Sign in"` or `"D Darcy Reed"` leaks right through!
   - Ultimate fallback (line 4624) is `"Account"` instead of `"Darcy Reed"` (with subtle `"Guest"` subtitle when no email exists and unauthenticated).
   - Avatar fallback (lines 4679-4681) renders a literal `>?</span>` whenever `footerAvatar` is empty.

2. **`web/ui/accounts/profile_dropdown.js:47-51` (Main sidebar footer `#sidebar-account-footer-button`):**
   - Current HEAD already sets `DEFAULT_GUEST_NAME = "Darcy Reed"`, `DEFAULT_GUEST_TIER = "Guest"`, and `cleanDisplayName()` rejecting `"?"` and `/^sign\s+in(\s+guest)?$/i`.
   - Gap: `cleanDisplayName()` does **not** reject leading-question-mark variants like `"? Sign In"` or `"? Sign in Guest"` if a stale `localStorage["csg.profile.v1"]` or SSR payload carries one. Tightening the regex closes that leak permanently.

3. **`web/ui/shell/index.html:401-428`:**
   - Current HEAD already renders `"D"`, `"Darcy Reed"`, and `&middot; Guest` statically inside `#sidebar-account-footer-button`.
   - Verify no stale deployed bundle or SSR branch (`web/astro/src/lib/ssr_state.mjs:2129`, `renderSshFooterHtml`) reintroduces `?` or `Sign in` on byte-1 SSR.

### Exact Selector & Code Fixes

**A. `web/ui/settings/settings_modal.js:4614-4687` (`#csg-btn-account`):**

```js
const cleanAccountLabel = (v) => {
  const s = String(v || "").replace(/^\?\s*/, "").trim();
  if (!s || s === "?" || /^(default|sign\s+in(\s+guest)?|guest|account)$/i.test(s)) return "";
  return s;
};
const domFooterName = (() => {
  if (typeof document === "undefined") return "";
  const nameEl = document.querySelector("#sidebar-account-footer-button #sidebar-account-name, #sidebar-account-footer-button .agy-sidebar-profile-name");
  if (nameEl) return cleanAccountLabel(nameEl.textContent);
  const raw = String(document.querySelector("#sidebar-account-footer-button")?.textContent || "").trim();
  const cleaned = raw.replace(/\s*\u00b7\s*(Ultra|Pro|Free|Guest)\b.*$/i, "").replace(/\s+(Ultra|Pro|Free|Guest)\b.*$/i, "").trim();
  return cleanAccountLabel(cleaned);
})();
const resolvedDisplayName =
  cleanAccountLabel(ssrAcct && ssrAcct.displayName) ||
  domFooterName ||
  cleanAccountLabel(state.identityDisplayName) ||
  cleanAccountLabel(primary && primary.displayName) ||
  cleanAccountLabel(primary && primary.email) ||
  "Darcy Reed";
const footerName = state.hideNameAndEmail
  ? "Account"
  : (state.identityMaskNative && cleanAccountLabel(state.identityDisplayName)
    ? cleanAccountLabel(state.identityDisplayName)
    : resolvedDisplayName);
const footerEmail = state.hideNameAndEmail
  ? ""
  : ((ssrAcct && ssrAcct.email) || (primary && primary.email) || (footerName === "Darcy Reed" ? "Guest" : ""));
const footerInitial = (String(footerName || "D").trim().charAt(0) || "D").toUpperCase();
```

Replace the avatar fallback at lines 4679-4681 (`>?</span>`) with:

```js
: `<span class="csg-settings-avatar-img inline-flex items-center justify-center rounded-full bg-secondary text-foreground" style="width:28px;height:28px;font-size:12px;font-weight:500;">${escHtml(footerInitial)}</span>`
```

Result:
- Signed in: displays real name (or custom `identityDisplayName` if masked) and email.
- Unauthenticated / Guest: displays calm `Darcy Reed` with muted `Guest` subtitle and either `FALLBACK_AVATAR_URL` or monogram `D`. Never `?`, never `Sign In`, never `Sign in Guest`.
- Privacy toggle (`hideNameAndEmail`): displays `Account` with empty subtitle and no `?`.

**B. `web/ui/accounts/profile_dropdown.js:47-51` (`#sidebar-account-footer-button`):**

```js
function cleanDisplayName(raw) {
  const s = String(raw || "").replace(/^\?\s*/, "").trim();
  if (!s || s === "?" || /^sign\s+in(\s+guest)?$/i.test(s)) return "";
  return s;
}
```

---

## 7. Verification Checklist for Implementer (`@comp-settings`)

1. Open Settings -> Appearance at `1280x720` and `1024x786`:
   - `Theme` card (`Default`, `All | Light | Dark`, swatch grid) is the **first** visible card above the fold.
   - `Background & Glass` card starts immediately below `Theme` with `20px` gap.
   - Zero giant outer border on `#agy-appearance-panel` (computed `borderTopWidth === "0px"`, `backgroundColor === "rgba(0, 0, 0, 0)"`).
   - Zero nested bordered boxes inside Card 1 `Colors` when expanded.
2. Assert zero `[On]`/`[Off]` dual-pill button pairs remain in Appearance (`querySelectorAll('[data-ap-tb-enabled],[data-ap-sb-visible],[data-ap-festive-key],[data-identity-mask-val]').length === 0`).
3. Assert all switches use `button[role="switch"].csg-switch` with valid `aria-checked`, `aria-labelledby`, and respond to both click and `Space`/`Enter` while keeping focus on the toggled switch after re-render.
4. Assert `Browser Tabs` `Top | Bottom` segmented pill is hidden when `showBrowserTabBar` is `false` and visible when `true`; same for `Sidebar` `Left | Right`.
5. Assert `Seasonal Effects` shows the December auto-off note when unconfigured and stays OFF in Jan-Nov unless manually toggled (`agy.festive.v1` receives `userConfigured: true` only on explicit click).
6. Assert `Profile Identity` appears under `Account`, persists to `agy.identity.v1`, and emits `csg:profile-identity-changed`.
7. Assert `#csg-btn-account` and `#sidebar-account-footer-button` never contain `?`, `Sign In`, or `Sign in Guest` in either guest or authenticated states (guest renders `Darcy Reed` / `Guest` with avatar or `D` monogram).
8. Verify mobile (`390x844`): URL/search inputs stack to 1 column, row padding remains `12px 16px`, zero horizontal overflow.
9. Run `node --check web/ui/settings/settings_modal.js`, `node tests/test_festive_season.mjs`, and `node web/astro/src/components/test_settings_dialog.mjs` (never invoke `npm`/`npx`).
