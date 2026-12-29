# Mobile & Narrow-Viewport Design: MCP Hub and Plugins 1:1

Design specification for `390x844` mobile and narrow-viewport (`<= 768px`, `<= 480px`) layouts covering `#mcp-button` navigation, the Darkmatter MCP Hub (`#csg-mcp-view`), the 6-tab Inspector Bottom Sheet, the OS Pill Bar with copyable command blocks, and the 1:1 Plugins mobile views (`#csg-plugins-view`).

All tokens, breakpoints, z-index layers, gesture thresholds, and helper selectors are derived directly from:

- `web/ui/mobile/responsive_mobile.css`
- `web/ui/mobile/responsive_mobile.js`
- `web/ui/mcp/mcp_append.css`
- `web/ui/mcp/plugins_marketplace.js`
- `web/ui/sidebar/sidebar_append.css`
- `web/ui/settings/settings_append.css`
- `web/ui/shell/index.html`

No source files are modified by this document. Implementation targets are called out per section for `@mcp-hub-ui` and `@file-marketplace`.

---

## 1. Breakpoints, Constants, and Existing Infrastructure Reuse

### 1.1 Viewport Tiers and Existing `1px` Mismatch

| Tier | `responsive_mobile.css` / `.js` | `mcp_append.css` (current) | Target Behavior |
| --- | --- | --- | --- |
| Desktop | `>= 1024px` | `> 768px` | Untouched. Mobile chrome stays `display: none !important`. |
| Tablet | `768px - 1023px` | `768px` triggers mobile rule | Collapsible sidebar drawer (`min(280px, 42vw)`, `max-width: 300px`, `z-index: 65`) + slide-over aux/inspector panel (`min(420px, 60vw)`, `min-width: 300px`, `max-width: min(460px, 86vw)`, `z-index: 62`). |
| Mobile | `<= 767px` (`MOBILE_MAX_WIDTH = 767`) | `<= 768px` | Full mobile chrome: fixed top bar, fixed 5-tab frosted dock, full-width single-column canvas, bottom sheets. |
| Compact Phone | `<= 480px` (new sub-tier) | None | Tighter horizontal padding (`12px`), stacked card CTA row when needed, single-row icon-only secondary toolbar buttons, full-width modal footer actions. |

Action required for parity: align `mcp_append.css` line 572 from `@media (max-width: 768px)` to `@media (max-width: 767px)` so `768px` renders the tablet drawer cleanly instead of colliding with `responsive_mobile.css`. Keep a dedicated `@media (max-width: 480px)` block for compact phones (with `390x844` as the primary layout baseline). For standalone `/mcp` or `/plugins` pages loaded without the shell, keep the existing `.csg-mcp-shell` column stack fallback under `@media (max-width: 767px)`.

### 1.2 Layout Metrics and Safe-Area Constants

Reuse verbatim from `responsive_mobile.css` (`@media (max-width: 767px)`):

```css
--agy-tabstrip-h: 0px;
--mobile-topbar-h: 48px;
--mobile-topbar-offset: calc(48px + env(safe-area-inset-top, 0px));
--mobile-dock-h: 60px;
--mobile-dock-offset: calc(60px + env(safe-area-inset-bottom, 0px));
--csg-vkb-inset: 0px;
```

Scrollable view clearance inside `#main-sheet`:

- Top padding already applied by `#main-sheet`: `padding-top: var(--mobile-topbar-offset)`.
- Bottom padding already applied by `#main-sheet`: `padding-bottom: var(--mobile-dock-offset)`.
- Inner scroll clearance for `#csg-mcp-view > div` and `#csg-plugins-view > div`: `padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px))` (matches existing rule at `responsive_mobile.css:952-955`; replaces `mcp_append.css`'s `48px` when inside the shell).
- Virtual keyboard open (`html[data-csg-vkb-open="1"]`): `#csg-mobile-dock` slides down (`translateY(115%)`, `opacity: 0`). Any open bottom sheet raises its bottom edge or shrinks `max-height` to `calc(100dvh - var(--csg-vkb-inset, 0px) - env(safe-area-inset-top, 0px) - 12px)` and lifts toasts to `bottom: calc(var(--csg-vkb-inset, 0px) + 74px)`.

### 1.3 Touch, Typography, and Motion Rules

| Rule | Exact Value | Source / Reason |
| --- | --- | --- |
| Minimum tap target | `min-width: 44px; min-height: 44px` | Matches `.csg-m-icon-btn`, `#csg-mobile-aux-close`, and sidebar nav rules. |
| Visual toggle pill | `44px x 24px` `.csg-switch` | From `settings_append.css:368-399`; wrap in a `44px`-tall hit button/label or add `::after { inset: -10px -4px; }` tap expander so touch target is `>= 44px` height. |
| Editable input font size | `font-size: 16px` | Stops iOS Safari auto-zoom on focus (matches `#csg-shell-prompt` and `.csg-m-qs-input`). |
| Horizontal scroll fade | `data-csg-hscroll="1"` | Automatically wired by `responsive_mobile.js` (`HSCROLL_SELECTOR`) for `data-scroll-left="1"` / `data-scroll-right="1"` 24px/28px CSS mask fades, wheel-to-horizontal scrolling, and resize sync. |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` | Set `transition: none !important; animation: none !important;` on all new sheets, drawers, pills, progress rings, and snap carousels. |
| Tap highlight | `-webkit-tap-highlight-color: transparent` | Inherited from `body` in `responsive_mobile.css`. |
| Overflow containment | `width: 100%; max-width: 100vw; min-width: 0; overflow-x: hidden; box-sizing: border-box;` | Applied to `#csg-mcp-view`, `#csg-plugins-view`, and every card/sheet container. |
| Gesture constants | `EDGE_SWIPE_PX = 28`, `SWIPE_COMMIT_PX = 56`, `LONG_PRESS_MS = 450`, `LONG_PRESS_MOVE_PX = 10`, `VKB_THRESHOLD_PX = 120` | Reuse verbatim from `responsive_mobile.js:9-13`. |
| Sheet dismiss threshold | `lastDelta > 110 \|\| velocity > 0.55` (`px` / `px/ms`) | Matches `#aux-side-panel-wrap` drag-dismiss in `responsive_mobile.js:516`. |

### 1.4 Color and Surface Tokens (T-Mobile Velvet Default)

All components reference CSS custom properties only, falling back to Darkmatter's T-Mobile Velvet palette from `web/ui/shell/index.html`:

- `--background`: `#05000a`
- `--sidebar`: `#09000c`
- `--sidebar-secondary`: `#2b001c`
- `--sidebar-muted`: `color-mix(in srgb, #ececef 4.8%, transparent)`
- `--card`: `#0f0011`
- `--card-border` / `--border`: `#260019`
- `--primary`: `#d6006c`
- `--primary-foreground`: `#ffffff`
- `--foreground`: `#ececef`
- `--muted-foreground`: `#c4b8c8`
- `--success`: `#7aae66`
- `--warning`: `#f3c949`
- `--error`: `#de5555`
- Frosted sheet surface: `background: color-mix(in srgb, var(--card, #0f0011) 88%, transparent); backdrop-filter: blur(22px) saturate(1.4); -webkit-backdrop-filter: blur(22px) saturate(1.4);`
- Sticky inner header surface: `background: color-mix(in srgb, var(--card, #0f0011) 92%, transparent); backdrop-filter: blur(18px) saturate(1.35); -webkit-backdrop-filter: blur(18px) saturate(1.35);`

### 1.5 Z-Index Stack

| Layer | `z-index` | Element |
| --- | --- | --- |
| Mobile top bar | `50` | `#csg-mobile-topbar` |
| Mobile 5-tab dock | `52` | `#csg-mobile-dock` |
| Scrim backdrop | `58` | `#csg-mobile-backdrop` |
| Tablet aux panel | `62` | `#aux-side-panel-wrap` (`768px-1023px`) |
| Mobile sidebar drawer | `64` | `#sidebar-pane-wrap` (`<= 767px`) |
| Tablet sidebar drawer | `65` | `#sidebar-pane-wrap` (`768px-1023px`) |
| Mobile aux bottom sheet | `68` | `#aux-side-panel-wrap` (`<= 767px`) |
| Full-pane view sticky header | `20` | `.csg-mcp-sticky-head`, `.csg-mkt-sticky-head` (local stacking inside view) |
| Mobile sheets / modals | `99995` | `.csg-mobile-sheet-root` (Inspector Bottom Sheet, Plugin Detail Sheet, Custom Plugin Modal, Add Custom MCP Modal) |
| Destructive confirm dialog | `99997` | `.csg-mobile-confirm-root` (Uninstall / Disconnect confirmation stacked above a detail/inspector sheet) |
| Toast host | `max` (existing) | `[data-csg-toast-host="1"]` lifted above dock/keyboard |

---

## 2. `#mcp-button` in Mobile Sidebar Drawer & Quick Navigation

### 2.1 Sidebar Drawer Markup & Exact Parity with `#plugins-button`

Inside `#sidebar-navigation-items` (`web/ui/shell/index.html:318-336` and `web/ui/sidebar/sidebar.js:546-550`), insert `#mcp-button` immediately after `#plugins-button` using the exact same wrapper and classes:

```html
<div class="group relative flex w-full items-center">
  <a
    id="mcp-button"
    href="/mcp"
    data-testid="mcp-button"
    class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted"
    style="height: 32px;"
  >
    <span class="shrink-0 flex items-center">
      <span class="flex shrink-0 [&_svg]:size-4">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><!-- plug/connector symbol --></svg>
      </span>
    </span>
    <span class="truncate">MCP</span>
    <span class="csg-m-nav-count" data-mcp-connected-badge="1" hidden>0</span>
  </a>
</div>
```

Styling parity rules:

- Base color in `sidebar_append.css`: match `#plugins-button`:
  ```css
  #plugins-button,
  #mcp-button {
    color: var(--agy-theme-link, var(--primary));
  }
  ```
- Mobile drawer hit target (`responsive_mobile.css:421-426` already matches `#sidebar-pane #sidebar-navigation-items a, #sidebar-pane #sidebar-navigation-items button`):
  - `min-height: 44px !important; height: 44px !important; font-size: 14px !important; border-radius: 10px;`
  - Inside `<= 767px`, add subtle horizontal padding `padding-inline: 12px` and icon box `width: 20px; height: 20px` for crisp alignment alongside New Conversation, Automations, and Plugins.
- Active pill highlight (both `#plugins-button` and `#mcp-button` share the exact rule):
  ```css
  #sidebar-pane #sidebar-navigation-items a[aria-current="page"],
  #sidebar-pane #sidebar-navigation-items button[aria-current="page"],
  #sidebar-pane #sidebar-navigation-items a[data-active="true"],
  #sidebar-pane #sidebar-navigation-items button[data-active="true"] {
    background: color-mix(in srgb, var(--primary, #d6006c) 18%, var(--sidebar-secondary, #2b001c)) !important;
    color: var(--foreground, #ececef) !important;
    font-weight: 500 !important;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary, #d6006c) 40%, transparent);
  }
  ```
- Optional live connected count badge (`.csg-m-nav-count`): `margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 9999px; font-size: 11px; font-weight: 600; background: color-mix(in srgb, var(--success, #7aae66) 18%, transparent); color: var(--success, #7aae66);`. Hidden when count is `0`.
- Tap behavior on mobile (`<= 767px`): tapping `#mcp-button` sets `aria-current="page"` on `#mcp-button`, clears it on `#plugins-button` and `#automations-button`, sets `body.dataset.csgDestination = "MCP"`, closes the sidebar drawer (`hooks.closeSidebar()`), syncs backdrop, updates topbar title to `"MCP Hub"`, and sets dock active state to `"more"` (or `"chats"` if returning).

### 2.2 Quick Navigation Integration (`responsive_mobile.js`)

The 5-tab bottom dock stays unchanged (`Chats | Swarm | Files | Terminal | More`) to preserve 44px+ spacing at `390px` width (`78px` per tab). Add MCP Hub to three existing quick-navigation paths:

1. **More Action Sheet** (`openMoreActionSheet()` in `responsive_mobile.js:879-890`):
   - Add card `{ id: "mcp", label: "MCP Hub", sub: "Servers & live tools", icon: M_ICONS.mcp, run: ... }` immediately before `plugins`.
   - Update `plugins` card `sub` from `"Marketplace & MCP"` to `"Marketplace & skills"`.
   - Grid remains 2-column (`.csg-m-more-grid`, `gap: 8px`, `min-height: 54px` per card). Total cards: 11 (or 12 if `New MCP` is surfaced, or let `Settings` span `grid-column: 1 / -1` for visual balance).
2. **Quick Switcher / Fuzzy Command Palette** (`openQuickSwitcher()` in `responsive_mobile.js:970-1040`):
   - Add static entry `{ cat: "Settings", label: "MCP Hub", desc: "Connect & inspect MCP servers", ... }`, plus dynamic entries for each flagship/connected server (`cat: "MCP"`, label: server name, desc: status + tool count, action: open MCP Hub and open its Inspector Bottom Sheet).
   - Add `"MCP"` to the horizontal `cats` chip array (`["All", "Chats", "Files", "MCP", "Settings", "Themes", "Sandboxes"]`).
3. **Return-Home Cleanup** (`hideOverlayViewsAndReturnHome()` in `responsive_mobile.js:338-383`):
   - Extend overlay list to include `const mcpView = document.getElementById("csg-mcp-view");`.
   - Hide `#csg-mcp-view` and remove `aria-current` from `#mcp-button` when `Chats` dock tab or `New Conversation` is tapped.

---

## 3. MCP Hub (`390x844` Mobile Layout)

Container: `#csg-mcp-view` inside `#main-sheet`, full-width, `overflow-y: auto`, `overflow-x: hidden`.

### 3.1 Wireframe (`390x844` viewport)

```text
+--------------------------------------+  y=0   (safe-area-inset-top)
| [=]  (*) MCP Hub      [Local]   [+]  |  48px  #csg-mobile-topbar
+--------------------------------------+  y=48
| MCP Hub                      [+ Add] |  sticky compact header (row 1)
| [o] 3 connected . 42 tools   [Refr.] |  compact status strip
| [Q Search servers or tools...      ] |  44px search pill (16px font)
| ( All ) ( Connected ) ( Rev Eng ) >  |  hscroll category chips + fade
+--------------------------------------+
| FEATURED                             |  eyebrow (11px uppercase)
| +----------------------------------+ |
| | [IDA]  IDA Pro             [o]   | |  1-col flagship card
| |        Live decompiler & xrefs   | |  (<= 2-line desc clamp)
| |        [Win][Lin][Mac] 18 tools  | |
| | [        Manage (44px)         ] | |  full-width CTA button
| +----------------------------------+ |
| +----------------------------------+ |
| | [RBLX] Roblox Studio       [o]   | |
| |        ...                       | |
| | [       Connect (44px)         ] | |
| +----------------------------------+ |
| +----------------------------------+ |
| | [HW]   holyWisp            [o]   | |
| |        ...                       | |
| | [        Manage (44px)         ] | |
| +----------------------------------+ |
| ECOSYSTEM                            |
| +----------------------------------+ |
| | [GH]   GitHub        [o] 24 tools| |  compact 1-col ecosystem card
| |        PRs, issues, actions      | |
| | [       Connect (44px)         ] | |
| +----------------------------------+ |
|   (76px + safe-area dock clearance)  |
+--------------------------------------+  y=784
| Chats | Swarm | Files | Term | More  |  60px  #csg-mobile-dock
+--------------------------------------+  y=844 (safe-area-inset-bottom)
```

### 3.2 Compact Sticky Header, Status Strip, and Search

```css
.csg-mcp-mobile-head {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px 10px;
  background: color-mix(in srgb, var(--background, #05000a) 88%, transparent);
  backdrop-filter: blur(18px) saturate(1.35);
  -webkit-backdrop-filter: blur(18px) saturate(1.35);
  border-bottom: 1px solid var(--border, #260019);
}
```

- **Row 1 (Title + Primary CTA)**: `display: flex; align-items: center; justify-content: space-between; gap: 8px;`
  - Title `h1.csg-mcp-title`: `font-size: 18px; line-height: 24px; font-weight: 600;` (`17px` at `<= 480px`).
  - Trailing `+ Add` button (`.csg-mcp-add-btn`): `min-height: 44px; padding: 0 14px; border-radius: 9999px; background: var(--primary); color: var(--primary-foreground); font-size: 13px; font-weight: 500; white-space: nowrap; flex-shrink: 0;`. Opens "Add Custom MCP Server" modal (bottom sheet on mobile).
- **Row 2 (Compact Live Status Strip)**: `.csg-mcp-status-strip`
  - `display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px 6px 12px; border-radius: 12px; border: 1px solid var(--card-border); background: color-mix(in srgb, var(--card) 78%, transparent);`
  - Left summary (`flex: 1; min-width: 0; font-size: 12px; color: var(--muted-foreground); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`): pulsing green dot (`6px`) + `"3 live - 42 tools - 28ms"`. When daemon is offline: amber dot + `"Daemon offline - tap for setup"`.
  - Right Refresh icon button: `width: 44px; height: 44px; margin: -6px -10px -6px 0;` (visually compact, full `44x44` hit box).
- **Row 3 (Search Box)**: `.csg-mcp-search-box`
  - `height: 44px; min-height: 44px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--card-border); background: color-mix(in srgb, var(--card) 82%, transparent);`
  - Input: `font-size: 16px; line-height: 22px; min-width: 0; width: 100%;` (no iOS zoom).
  - Clear `X` button appears when query is non-empty (`width: 44px; height: 44px; margin-right: -12px;`).
- **Row 4 (Horizontally Scrollable Category Chips with Fade Masks)**:
  - Markup: `<div class="csg-mcp-cat-strip" data-csg-hscroll="1" role="tablist" aria-label="MCP categories">`
  - Chips: `All`, `Connected`, `Reverse Engineering`, `Game Dev`, `Infra & Ops`, `Databases`, `Browser & Web`, `Local`.
  - CSS:
    ```css
    .csg-mcp-cat-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 -14px;
      padding: 2px 14px 4px;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
      scroll-snap-type: x proximity;
    }
    .csg-mcp-cat-strip::-webkit-scrollbar {
      display: none;
    }
    .csg-mcp-cat-chip {
      height: 36px;
      min-height: 36px;
      padding: 0 12px;
      border-radius: 9999px;
      border: 1px solid var(--border, #260019);
      background: color-mix(in srgb, var(--card) 72%, transparent);
      color: var(--muted-foreground);
      font-size: 12.5px;
      font-weight: 500;
      white-space: nowrap;
      flex-shrink: 0;
      scroll-snap-align: start;
      cursor: pointer;
      touch-action: manipulation;
    }
    .csg-mcp-cat-chip[aria-selected="true"],
    .csg-mcp-cat-chip[aria-pressed="true"] {
      background: color-mix(in srgb, var(--primary) 22%, transparent);
      border-color: color-mix(in srgb, var(--primary) 55%, transparent);
      color: var(--foreground);
    }
    ```
  - Fade masks come directly from `responsive_mobile.css:26-44` because the strip carries `data-csg-hscroll="1"`: right-only 28px fade at start, both-sides 24px fade mid-scroll, left-only 28px fade at end.

### 3.3 1-Column Flagship & Ecosystem Cards (Zero Overflow)

Grid container `.csg-mcp-card-grid` on `<= 767px`:

```css
.csg-mcp-card-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 12px 14px 0;
}
```

At `<= 480px`: `padding-inline: 12px; gap: 10px;`.

Card anatomy (`.csg-mcp-card`):

- `display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px; border-radius: 16px; border: 1px solid var(--card-border); background: color-mix(in srgb, var(--card) 82%, transparent); box-sizing: border-box;`
- **Top row**: `display: flex; align-items: flex-start; gap: 12px; min-width: 0;`
  - Icon box: `width: 44px; height: 44px; min-width: 44px; border-radius: 12px;` (ecosystem: `40px x 40px`).
  - Meta column (`flex: 1 1 auto; min-width: 0;`):
    - Name row: `display: flex; align-items: center; gap: 6px; min-width: 0;`
      - Name: `font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`
      - Status dot: `width: 8px; height: 8px; border-radius: 9999px; flex-shrink: 0;`
        - `connected`: `var(--success, #7aae66)` + subtle ring `0 0 0 3px color-mix(in srgb, var(--success) 20%, transparent)`
        - `connecting` / `probing` / `reconnecting`: `var(--warning, #f3c949)` (pulse animation, disabled under reduced motion)
        - `error` / `auth-required`: `var(--error, #de5555)`
        - `disconnected` / `needs-daemon`: `var(--muted-foreground)` at 55% opacity
    - Description: `-webkit-line-clamp: 2; display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; font-size: 12.5px; line-height: 18px; color: var(--muted-foreground); margin-top: 2px;`
- **Meta row**: `display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; min-width: 0;`
  - Left: OS pills (`Win`, `Lin`, `Mac`) or transport badge (`stdio`, `HTTP`, `SSE`) at `height: 22px; padding: 0 7px; border-radius: 9999px; font-size: 10.5px; font-weight: 500;`.
  - Right: crisp tool count + latency label (`"18 tools"`, `"18 tools - 24ms"`, or `"Offline"`) in `font-size: 11.5px; font-variant-numeric: tabular-nums; color: var(--muted-foreground); white-space: nowrap;`.
- **CTA row**:
  - Primary CTA (`Connect` or `Manage`): `width: 100%; min-height: 44px; height: 44px; border-radius: 12px; font-size: 14px; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 6px; touch-action: manipulation;`
  - Connected cards use secondary style (`Manage`, opens Inspector Bottom Sheet to `Overview`).
  - Disconnected cards use primary magenta style (`Connect`, starts connection or opens `Setup` if `needs-daemon`).
  - Tapping the card body (outside the CTA button) also opens the Inspector Bottom Sheet so the user can inspect tools, auth, or setup before connecting.
- Zero horizontal overflow check at `390px`: `390 - (14*2 container) - (14*2 card) = 334px` inner width. With `44px` icon + `12px` gap, title/description column has `278px` (`min-width: 0`), meta pills wrap cleanly, and the `44px` CTA spans `100%` of `334px`.

### 3.4 Offline / Daemon-Not-Running Banner & Empty States

- Daemon offline banner: rendered directly below `.csg-mcp-mobile-head` (`margin: 12px 14px 0; padding: 12px 14px; border-radius: 14px;`), warning accent border (`color-mix(in srgb, var(--warning) 45%, transparent)`), concise copy (`"Local daemon (:29415) is not running. Remote HTTP servers still work."`), and a `44px`-tall inline action button (`"View Setup"`).
- Empty search/filter state: centered icon + `"No MCP servers match your filter."` + `44px` `"Clear filters"` pill button.

---

## 4. Inspector Bottom Sheet (Mobile `<= 767px`)

On desktop (`>= 1024px`) and tablet (`768px-1023px`), the Inspector is a `460px` (or `min(420px, 60vw)` on tablet) slide-over drawer. On mobile (`<= 767px`), it renders as a frosted bottom sheet using `.csg-mobile-sheet-root` (`z-index: 99995`).

### 4.1 Wireframe (`390x844`)

```text
+--------------------------------------+  (dimmed + blurred backdrop)
|         [===]  (drag handle)         |  20px handle bar (touch-action: none)
| [IDA] IDA Pro              [o]  [X]  |  sticky header (min-height 44px, X=44x44)
|       18 tools . 24ms . stdio        |
| (Overv)(Tools)(Auth)(Setup)(Logs) >  |  hscroll 6-tab bar + fade masks
+--------------------------------------+
|                                      |
|  [scrollable active tab body]        |  max-height: 88dvh total sheet
|  (overscroll-behavior: contain)      |
|                                      |
|  padding-bottom:                     |
|    calc(18px + safe-area-bottom)     |
+--------------------------------------+
```

### 4.2 Container, Header, and Swipe-Down-to-Dismiss Gesture

```css
.csg-mcp-inspector-sheet {
  width: 100%;
  max-width: 100vw;
  max-height: 88dvh;
  display: flex;
  flex-direction: column;
  border-radius: 16px 16px 0 0; /* rounded-t-2xl */
  border-top: 1px solid var(--border, rgba(255, 255, 255, 0.14));
  background: color-mix(in srgb, var(--card, #0f0011) 88%, transparent);
  backdrop-filter: blur(22px) saturate(1.4);
  -webkit-backdrop-filter: blur(22px) saturate(1.4);
  box-shadow: 0 -16px 48px rgba(0, 0, 0, 0.58);
  overflow: hidden;
  box-sizing: border-box;
  animation: csg-m-sheet-up 240ms cubic-bezier(0.16, 1, 0.3, 1);
}

.csg-mcp-inspector-sheet.csg-dragging {
  transition: none !important;
}

.csg-mcp-inspector-sticky {
  position: sticky;
  top: 0;
  z-index: 10;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--card, #0f0011) 92%, transparent);
  backdrop-filter: blur(18px) saturate(1.35);
  -webkit-backdrop-filter: blur(18px) saturate(1.35);
  border-bottom: 1px solid var(--border, #260019);
  touch-action: none;
  user-select: none;
}

.csg-mcp-inspector-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 14px 14px calc(18px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}
```

Gesture contract (exact match to `responsive_mobile.js:488-525`):

- **Drag target**: `.csg-m-aux-handle-bar` (`height: 20px`, centered pill `38px x 4px`) and the non-button area of the sticky title row. Never intercept touches inside `button`, `input`, `textarea`, or the horizontal 6-tab bar (`touch-action: pan-x`).
- **Move**: compute `dy = Math.max(0, touch.clientY - dragStartY)`, apply `transform: translateY(${dy}px)` directly with `.csg-dragging` active.
- **Release**: dismiss if `lastDelta > 110 || velocity > 0.55` (where `velocity = lastDelta / Math.max(1, Date.now() - dragStartTime)`). Otherwise animate back to `translateY(0)` over `200ms cubic-bezier(0.16, 1, 0.3, 1)`.
- **Backdrop tap / Close `X` / Escape key**: dismiss immediately. Close `X` is `44px x 44px` (`.csg-m-icon-btn`).
- **Keyboard open**: set `max-height: calc(100dvh - var(--csg-vkb-inset, 0px) - env(safe-area-inset-top, 0px) - 8px)` on `.csg-mcp-inspector-sheet` when `html[data-csg-vkb-open="1"]`.

### 4.3 Horizontally Scrollable 6-Tab Bar

Labels stay compact so ~4.5 tabs are visible at `390px` (clear affordance to scroll):

`Overview` | `Tools` | `Auth` | `Setup` | `Logs` | `Perms`

- Container: `<div class="csg-mcp-inspector-tabs" role="tablist" data-csg-hscroll="1" aria-label="Server inspector tabs">`
- CSS: `display: flex; align-items: center; gap: 4px; padding: 0 12px 8px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -webkit-overflow-scrolling: touch; touch-action: pan-x;`
- Tab button: `min-height: 36px; height: 36px; padding: 0 12px; border-radius: 9999px; font-size: 13px; font-weight: 500; white-space: nowrap; flex-shrink: 0;`. (To preserve strict 44px touch usability inside the sticky zone, give vertical padding `4px` around the pill row.)
- Active tab: `background: color-mix(in srgb, var(--primary) 20%, transparent); border: 1px solid color-mix(in srgb, var(--primary) 50%, transparent); color: var(--foreground);`.
- Auto-center tapped tab via `scrollTabIntoViewSafe(tabEl)` from `responsive_mobile.js`.
- Note: short labels map 1:1 to desktop tab IDs (`overview`, `tools`, `auth`, `setup`, `logs`, `permissions`) so state persists across resize.

### 4.4 Per-Tab Mobile Layouts

1. **`Overview`**:
   - Status card (connection state dot, transport, endpoint URL truncated with `break-all`, latency, protocol version, tool count).
   - 2x2 quick-action grid (`gap: 8px`, each button `min-height: 44px; border-radius: 12px;`): `Test Ping`, `Restart`, `Copy Link`, `Disconnect` (danger tint).
   - Capabilities list rendered as wrapped pills (`tools`, `resources`, `prompts`, `sampling`).
2. **`Tools` (Touch-Friendly JSON Runner)**:
   - Sticky mini search input inside tab (`height: 44px`, `font-size: 16px`, placeholder `"Filter tools..."`).
   - Vertical accordion cards for each tool (`border-radius: 14px`, header row `min-height: 52px` with tool name + chevron + permission pill).
   - Expanding a tool shows:
     - Description (`font-size: 13px`, `line-height: 19px`).
     - Schema summary rendered as stacked key rows (`param`, `type`, `required` badge) instead of wide tables.
     - JSON parameter editor: `<textarea class="csg-mcp-json-input" spellcheck="false" autocapitalize="off" autocomplete="off">` with `width: 100%; min-height: 120px; max-height: 240px; padding: 12px; border-radius: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 16px; line-height: 22px; overflow-x: auto; white-space: pre; box-sizing: border-box;` (16px prevents iOS zoom while preserving indentation!).
     - Action row: full-width `Run Tool` primary button (`min-height: 44px`, `flex: 1`) + `Format` secondary icon/text button (`min-height: 44px; min-width: 72px;`).
     - Response card: header with status badge (`OK` / `ERR`), elapsed time (`tabular-nums`), and `44x44` Copy button; body `<pre>` with `overflow-x: auto; white-space: pre; max-height: 260px; font-size: 12px;`.
3. **`Auth`**:
   - Zero-nag enrolled banner when Sync Chain token is active (green dot + `"Enrolled via Sync Chain"`).
   - Key/value env and header rows stacked vertically on mobile (not 3-column table!): key label on top (`font-size: 12px`), masked value input below (`height: 44px`, `font-size: 16px`) paired with `44x44` Reveal toggle and `44x44` Remove button. Never pre-print secret values in logs or copy handlers.
   - Full-width `Add Variable` and `Save Auth` (`min-height: 44px`) buttons.
4. **`Setup`**:
   - Embeds the OS Pill Bar and 1-tap copy command blocks defined in Section 5.
5. **`Logs`**:
   - Filter pills (`All | Req | Res | Err`) with `data-csg-hscroll="1"`.
   - Compact stacked JSON-RPC 2.0 rows (`min-height: 48px`, direction badge + method name + timestamp/latency). Tap a row to expand formatted JSON `<pre>` (`overflow-x: auto; white-space: pre; max-width: 100%;`).
   - Top row has `Clear` and `Copy` (`min-height: 44px`).
6. **`Perms` (`Allow / Ask / Deny` Segmented Pills)**:
   - Bulk action bar: `All Ask` / `All Allow` / `Reset` (`min-height: 44px`, wrapped cleanly if `<= 360px`).
   - Per-tool permission card (`padding: 12px; border-radius: 14px;`):
     - Top: tool name (`font-size: 14px; font-weight: 500; overflow-wrap: anywhere;`) + 1-line summary.
     - Bottom: full-width 3-segment pill control (`.csg-mcp-perm-group`):
       ```css
       .csg-mcp-perm-group {
         display: grid;
         grid-template-columns: repeat(3, minmax(0, 1fr));
         gap: 4px;
         padding: 4px;
         margin-top: 10px;
         border-radius: 12px;
         background: color-mix(in srgb, var(--background) 65%, transparent);
         border: 1px solid var(--border);
       }
       .csg-mcp-perm-pill {
         min-height: 44px;
         height: 44px;
         border: 0;
         border-radius: 9px;
         background: transparent;
         color: var(--muted-foreground);
         font-size: 13px;
         font-weight: 500;
         cursor: pointer;
         touch-action: manipulation;
       }
       .csg-mcp-perm-pill[data-tone="allow"][aria-pressed="true"] {
         background: color-mix(in srgb, var(--success) 22%, transparent);
         color: var(--success);
       }
       .csg-mcp-perm-pill[data-tone="ask"][aria-pressed="true"] {
         background: color-mix(in srgb, var(--warning) 22%, transparent);
         color: var(--warning);
       }
       .csg-mcp-perm-pill[data-tone="deny"][aria-pressed="true"] {
         background: color-mix(in srgb, var(--error) 22%, transparent);
         color: var(--error);
       }
       ```
     - Each pill at `390px` is roughly `(390 - 28 sheetpad - 24 cardpad - 16 group pad/gap) / 3 = 107px x 44px`, well above minimum target size.

---

## 5. OS Pill Bar (`Win | Linux | Mac`) & Copyable Command Blocks

Used inside the Inspector `Setup` tab, the daemon-offline setup sheet, and connector onboarding cards.

### 5.1 Wireframe (`390px`)

```text
+----------------------------------+
| ( Win )   ( *Linux* )   ( Mac )  |  44px segmented pill bar (3 equal cols)
+----------------------------------+
| Shell command              [Copy]|  header bar (Copy = 44px tall hit area)
| +------------------------------+ |
| | idalib-mcp --stdio --max-wor | |  white-space: pre; overflow-x: auto;
| | <---- internal scroll -----> | |  contained inside card (0 page overflow)
| +------------------------------+ |
| Config path                [Copy]|
| ~/.idapro/plugins                |
| [   Download config (.sh)      ] |  44px full-width secondary CTA
+----------------------------------+
```

### 5.2 OS Pill Bar CSS

```css
.csg-os-pill-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  border: 1px solid var(--border, #260019);
  background: color-mix(in srgb, var(--background, #05000a) 72%, transparent);
  box-sizing: border-box;
  width: 100%;
}

.csg-os-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  height: 44px;
  padding: 0 8px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}

.csg-os-pill-btn[aria-selected="true"] {
  background: var(--sidebar-secondary, #2b001c);
  color: var(--foreground);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary) 45%, transparent);
}
```

Labels stay strictly `Win`, `Linux`, `Mac` on `<= 767px` (desktop/tablet may display `Windows`, `Linux`, `macOS`). Auto-selected using OS detection heuristic; manual choice overrides and persists in `localStorage`.

### 5.3 Scrollable 1-Tap Copy Command Blocks (Zero Page Overflow)

The critical CSS invariant on mobile is `min-width: 0` on every flex/grid ancestor plus `overflow-x: auto` on the inner `<pre>` wrapper so long shell commands scroll horizontally inside the code card and never expand `document.documentElement.scrollWidth` past `390px`:

```css
.csg-cmd-card {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border, #260019);
  background: color-mix(in srgb, var(--background, #05000a) 88%, transparent);
  overflow: hidden;
  box-sizing: border-box;
}

.csg-cmd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  padding: 0 4px 0 12px;
  border-bottom: 1px solid var(--border, #260019);
}

.csg-cmd-label {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.csg-cmd-copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 64px;
  min-height: 44px;
  height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--primary, #d6006c);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  touch-action: manipulation;
}

.csg-cmd-scroll {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  touch-action: pan-x;
  box-sizing: border-box;
}

.csg-cmd-scroll > pre {
  margin: 0;
  padding: 12px;
  white-space: pre;
  word-break: normal;
  overflow-wrap: normal;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 19px;
  color: var(--foreground, #ececef);
  min-width: max-content;
}
```

Interaction details:

- Attach `data-csg-hscroll="1"` to `.csg-cmd-scroll` so overflowing lines show the 24px/28px right/left fade mask hint automatically.
- Tapping anywhere on `.csg-cmd-copy-btn` (or double-tapping `.csg-cmd-scroll`) writes the exact command string via `navigator.clipboard.writeText()`, swaps label to `"Copied"` with a checkmark icon for `1800ms`, triggers `navigator.vibrate(10)` if available, and calls `window.csgToast("Command copied")`.
- Never embed secrets, bearer tokens, or private env values in pre-filled copy commands; use placeholder variable names (`$DARKMATTER_TOKEN`).
- Download snippet CTA below the command blocks (`.csg-cmd-dl-btn`): `width: 100%; min-height: 44px; border-radius: 12px;`.

---

## 6. 1:1 Plugins Mobile Views (`#csg-plugins-view`)

Reconciles existing `responsive_mobile.css:943-982` rules with the full 1:1 Plugins parity surface (`Browse | Installed | Updates`, Spotlight carousel, category shelves, Plugin Detail sheet, Custom Plugin Install modal).

### 6.1 Header, Tabs, Search, and Filter Bar

- Sticky header (`top: 0; z-index: 20; padding: 12px 14px 10px;`):
  - Row 1: `Plugins` title (`18px`, `font-weight: 600`) + `+ Custom` pill button (`min-height: 44px`, opens Custom Plugin Install modal).
  - Row 2: Segmented tabs `[data-testid="plugins-tabs"]` (`Browse | Installed | Updates`), full-width 3-column grid (`width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 3px; border-radius: 9999px;`). Each tab link/button has `min-height: 40px` inside the `46px` bar (`>= 44px` hit row).
  - Row 3: Search input (`[data-testid="customizations-search"]`, `height: 44px`, `font-size: 16px !important` to override `plugins_marketplace.js:549`'s `14px` and stop iOS auto-zoom) + Filter button (`[data-testid="marketplace-filter-button"]`, `width: 44px; height: 44px; flex-shrink: 0;`).
  - Filter menu (`[data-testid="marketplace-filter-menu"]`): on `<= 767px`, convert from absolute desktop popover into a clean bottom sheet (or full-width dropdown anchored below Row 3 with `max-width: calc(100vw - 28px); left: 14px; right: 14px;`).

### 6.2 Spotlight Carousel Snap-Scroll

Existing `responsive_mobile.css:971-974` forces `[data-testid="featured-carousel-stage"] > .grid` to `repeat(3, minmax(0, 1fr))` which compresses tiles at `390px`. Replace with a horizontal snap-scroll track on `<= 767px`:

```css
#csg-plugins-view [data-testid="featured-carousel"] {
  border-radius: 18px !important;
  margin: 12px 14px 0 !important;
  overflow: hidden !important;
}

#csg-plugins-view [data-testid="featured-carousel-stage"] {
  height: auto !important;
  padding: 14px 12px 8px !important;
}

#csg-plugins-view [data-testid="featured-carousel-stage"] > .grid {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  gap: 10px !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  scroll-snap-type: x mandatory !important;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none !important;
  padding-bottom: 4px !important;
}

#csg-plugins-view [data-testid="featured-carousel-stage"] > .grid::-webkit-scrollbar {
  display: none;
}

#csg-plugins-view [data-testid="featured-carousel-member-tile"] {
  position: relative !important;
  left: auto !important;
  top: auto !important;
  transform: none !important;
  animation: none !important;
  flex: 0 0 60px !important;
  width: 60px !important;
  height: 60px !important;
  scroll-snap-align: center !important;
}

#csg-plugins-view .agy-spotlight-panel {
  padding: 12px 16px 16px !important;
}

#csg-plugins-view [data-testid="featured-carousel-actions"] {
  display: flex !important;
  gap: 8px !important;
  width: 100% !important;
  margin-top: 12px !important;
}

#csg-plugins-view [data-testid="featured-carousel-primary-action"] {
  flex: 1 1 auto !important;
  min-height: 44px !important;
  justify-content: center !important;
}
```

Behavior notes:

- Attach `data-csg-hscroll="1"` to `[data-testid="featured-carousel-stage"] > .grid` for edge fades.
- Keep desktop floating sway tiles untouched on `>= 768px`. On `<= 767px`, disabling sway/absolute offsets stops overlapping tiles and guarantees clean snap scrolling.
- Swiping tiles snaps cleanly; tapping a tile activates its panel copy (`eyebrow`, `headline`, `description`, `actions`) and calls `scrollTabIntoViewSafe(tile)`.
- Compact phones (`<= 480px`): carousel side margins tighten to `12px`, tile size stays `56px x 56px`.

### 6.3 1-Column Plugin Grid & Full-Width Action Controls

- Grid (`#csg-plugins-view [data-testid="customizations-marketplace"] .grid` and `.csg-plugin-grid`):
  - `grid-template-columns: minmax(0, 1fr) !important; gap: 10px !important; padding: 0 14px !important;` (`12px` side padding at `<= 480px`).
- Card (`[data-testid="customization-card"]`, `.csg-mkt-card`):
  - `display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 16px; min-width: 0;`
  - Top row: `44px x 44px` icon + name (`15px`, single-line truncate) + 2-line description (`-webkit-line-clamp: 2`) + status badge (`Installed` / `Update` / `Built-in`).
  - Bottom action bar (`display: flex; align-items: center; gap: 8px; width: 100%;`):
    - **Not installed**: full-width `Install` primary button (`flex: 1; min-height: 44px; border-radius: 12px;`).
    - **Installed**: `Manage` secondary button (`flex: 1; min-height: 44px;`) + `.csg-switch` toggle wrapped in a `min-width: 56px; min-height: 44px;` flex hit target (`align-items: center; justify-content: center;`).
    - **Update available**: `Update` primary button (`flex: 1; min-height: 44px;`) + `Details` secondary button (`min-height: 44px; padding: 0 14px;`).
    - **Installed tab**: optional stacked full-width `Uninstall` destructive outline button inside the card footer or inside the Detail Sheet (preferred in Detail Sheet to prevent accidental taps).
- Footer (`[data-testid="marketplace-footer"]`): `padding: 16px 14px calc(76px + env(safe-area-inset-bottom, 0px)); font-size: 12.5px;`.

### 6.4 Mobile Plugin Detail Sheet

Uses the exact same bottom sheet shell and swipe-down gesture contract as the Inspector Bottom Sheet (`max-height: 88dvh`, `border-radius: 16px 16px 0 0`, drag handle `20px`, sticky header with `44x44` close `X`, dismiss threshold `lastDelta > 110 || velocity > 0.55`).

- Sticky header: `40px x 40px` plugin icon + plugin name + author/version subtitle + `44x44` `X`.
- Sticky primary action bar directly beneath header (always reachable):
  - Not installed: full-width `Install` (`min-height: 44px`).
  - Installed: `Enable / Disable` row with `.csg-switch` (`44px` hit height) + `Update` button (only when update exists) + full-width `Uninstall` button at bottom of sheet body (`min-height: 44px`, danger tone, opens confirmation dialog at `z-index: 99997`).
- Horizontally scrollable section tabs (`data-csg-hscroll="1"`): `Overview` | `Skills` | `Commands` | `MCP` | `Perms` | `Auth`.
- Tab content rules:
  - `Overview`: description, badges, version, source URL (wrapped with `overflow-wrap: anywhere`).
  - `Skills` & `Commands`: 1-column cards showing trigger (`/cmd`) in monospace chip + description.
  - `MCP`: server status row linking directly to the Inspector Bottom Sheet (`44px` CTA `"Inspect Server"`).
  - `Perms`: list of granted scopes with calm status pills; elevated scopes display an explicit confirmation prompt before install.
  - `Auth`: sign-in / credential status with `44px` action buttons.

### 6.5 Custom Plugin Install Modal (Mobile Sheet)

On `<= 767px`, the Custom Plugin Install modal renders as a full-height or `90dvh` frosted bottom sheet (`z-index: 99995`) with keyboard adaptation (`html[data-csg-vkb-open="1"]`).

- Header: drag handle + `"Install Custom Plugin"` title + `44x44` `X`.
- Mode selector (3-column segmented pill bar, `min-height: 44px` each): `JSON` | `HTTPS URL` | `Local Path`.
- Body:
  - `JSON` mode: monospace `<textarea>` (`font-size: 16px`, `min-height: 180px`, `white-space: pre`, `overflow-x: auto`).
  - `HTTPS URL` mode: single `<input type="url">` (`height: 44px`, `font-size: 16px`, placeholder `"https://example.com/plugin.json"`) + full-width `Fetch Manifest` button (`min-height: 44px`). HTTPS only; show inline error card on rejected schemes.
  - `Local Path` mode: `<input type="text">` (`height: 44px`, `font-size: 16px`, placeholder `"/home/user/.darkmatter/plugins/..."`) + `Validate Path` button.
- Preview card (shown after validation): plugin name, ID, version, skills count, commands count, MCP servers count, and requested permissions list.
- Sticky footer (`position: sticky; bottom: 0; padding: 10px 14px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--border); background: color-mix(in srgb, var(--card) 94%, transparent);`):
  - `Cancel` (`min-height: 44px; flex: 1;`) + `Install Plugin` (`min-height: 44px; flex: 1.5;`, disabled until validation passes).
  - On `<= 360px` screens, stack footer buttons vertically (`flex-direction: column-reverse`).

---

## 7. Implementation Checklist & Verification Matrix

### 7.1 Target File Ownership

| Area | Owner | Files to Update |
| --- | --- | --- |
| `#mcp-button` sidebar markup & active pill | `@mcp-hub-ui` | `web/ui/shell/index.html` / `build_shell.mjs`, `web/ui/sidebar/sidebar.js`, `web/ui/sidebar/sidebar_append.css` |
| Mobile shell hooks (`More`, Quick Switcher, return-home) | `@mcp-hub-ui` | `web/ui/mobile/responsive_mobile.js`, `web/ui/mobile/responsive_mobile.css` |
| MCP Hub, Inspector Bottom Sheet, OS Pill Bar | `@mcp-hub-ui` | `web/ui/mcp/mcp_append.css` (fix `768px` -> `767px`), `web/ui/mcp/mcp_surface.js` |
| Plugins mobile Spotlight, 1-col grid, Detail Sheet, Custom Modal | `@file-marketplace` | `web/ui/mcp/plugins_marketplace.js`, `web/ui/mobile/responsive_mobile.css` (replace `repeat(3)` rule) |

### 7.2 Manual / CDP Verification Matrix

Verify at all four viewports: `390x844` (primary phone), `360x740` (compact Android), `768x1024` (tablet boundary), and `1280x800` (desktop regression check):

1. `document.documentElement.scrollWidth <= window.innerWidth` on MCP Hub, every Inspector tab (including long `Setup` commands and JSON runner), Plugins Browse/Installed/Updates, Plugin Detail Sheet, and Custom Plugin Install Modal.
2. Every interactive control (`#mcp-button`, `#plugins-button`, `+ Add`, `Refresh`, `Connect`/`Manage`, `X` close, `Allow`/`Ask`/`Deny`, `Win`/`Linux`/`Mac`, `Copy`, `Install`/`Update`/`Uninstall`, `.csg-switch` hit wrapper) measures `>= 44px` height (and `>= 44px` width for icon buttons).
3. All editable inputs and textareas report computed `font-size: 16px` on `<= 767px`.
4. `data-csg-hscroll="1"` strips (MCP category chips, Inspector 6-tab bar, command blocks, Spotlight tile strip, Plugin Detail tabs) show edge fade masks only on overflowing sides and update on scroll/resize.
5. Swipe-down on Inspector Bottom Sheet and Plugin Detail Sheet dismisses past `110px` or `0.55 px/ms` and springs back cleanly below threshold.
6. Opening the virtual keyboard (`visualViewport` shrink `> 120px`) hides `#csg-mobile-dock`, keeps focused inputs visible inside sheets, and lifts toasts clear of the keyboard.
7. `768x1024` uses the tablet drawer (`#sidebar-pane-wrap` `<= 300px`) with zero mobile bottom dock.
8. `1280x800` has zero visual change; all mobile-only chrome remains hidden.
9. `prefers-reduced-motion: reduce` disables sheet slide, pulse dot, spotlight progress/sway, and tab scroll transitions.
