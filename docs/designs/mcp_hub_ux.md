# Darkmatter MCP Hub UX Specification

Target route: `/mcp` (triggered by sidebar `#mcp-button`, `data-testid="mcp-button"`, `data-csg-destination="McpHub"`).
Surface ID: `MCP_SURFACE_ID = 33` (`CSG_SURF_ID_MCP` in `src/web/csg_uikit.h`).
Primary files this spec governs (for `@mcp-hub-ui` and `@mcp-hub-engine`):
- `web/ui/mcp/mcp_append.css` (remove legacy `#070708` / `#2f71e3` / `#131317` `:root` override block; bind directly to shell theme tokens)
- `web/ui/mcp/mcp_surface.js` (add hub mode alongside `plugins` marketplace view)
- `web/ui/mcp/mcp_data.js` (flagship + ecosystem connector catalogue)
- `web/ui/shell/build_shell.mjs` (add `#mcp-button` inside `#sidebar-navigation-items` directly below `#plugins-button`)

Design direction: ChatGPT Apps / Connectors directory clarity (single-purpose header, live health strip, clean flagship cards with crisp iconography, slide-over inspector drawer) blended into Darkmatter's T-Mobile Velvet frosted-glass shell.

---

## 1. Design Token Harmonization

`web/ui/mcp/mcp_append.css` lines 16-43 currently override `:root, html.dark` with stale blue/charcoal tokens (`--background: #070708`, `--primary: #2f71e3`, `--card: #131317`, `--sidebar: #111114`). Remove that override block and consume the active shell tokens defined in `web/ui/shell/index.html` (`<style id="agy-theme-style">`, `data-csg-theme="tmobile-card"`, `data-agy-wallpaper="tmobile-velvet"`) and `web/ui/shell/shell_append.css`.

### 1.1 Exact Token Mapping

| Role | Token Name (exact) | `tmobile-card` Value | MCP Hub Usage |
| --- | --- | --- | --- |
| App canvas | `--agy-theme-bg` / `--background` / `--shell-canvas` | `#05000a` | Hub backdrop beneath glass panels (transparent when `#main-sheet` sits over `#agy-bg-canvas` shader) |
| Sidebar | `--agy-theme-sidebar` / `--sidebar` | `#09000c` | Sidebar surface and sticky header glass base |
| Card surface | `--agy-theme-card` / `--agy-theme-surface` / `--card` | `#0f0011` | Connector cards, status bar, inspector drawer, modal base |
| Raised surface | `--agy-theme-raised` / `--secondary` | `#170013` | Secondary buttons, inactive segmented pill track, tool schema blocks |
| Muted surface | `--agy-theme-muted` / `--muted` | `#120010` | Subtle hover fill on list rows, log rows, table headers |
| Selected surface | `--agy-theme-selected-bg` / `--sidebar-secondary` | `#2b001c` | Active filter pill, active drawer tab, active sidebar `#mcp-button` |
| Hover surface | `--agy-theme-hover-bg` / `--accent` | `#2f001e` | Card hover tint, secondary CTA hover, pill hover |
| Hairline border | `--agy-theme-border` / `--card-border` / `--border` | `#260019` | Card borders, drawer divider, horizontal rules |
| Glass border | `--glass-border` / `--agy-theme-composer-border` | `#332f38` | Search input border, drawer edge, modal border, elevated popovers |
| Input fill | `--agy-theme-input-bg` | `#08000a` | Search bar, env editor inputs, JSON parameter editor |
| Input focus fill | `--agy-theme-input-focus-bg` | `#150013` | Focused search bar, JSON editor |
| Input border | `--agy-theme-input-border` | `#38343c` | Focused/default text inputs |
| Primary text | `--agy-theme-fg` / `--foreground` | `#ececef` | Titles, connector names, primary values |
| Muted text | `--agy-theme-fg-muted` / `--muted-foreground` | `#bebdc1` | Descriptions, metadata, timestamps, inactive tabs |
| Placeholder | `--agy-theme-placeholder` / `--placeholder` | `#a8a5aa` | Search placeholder, empty JSON hints |
| Brand accent | `--agy-theme-accent` / `--primary` | `#d6006c` | Primary `Connect` button, active `.csg-switch` track, focus ring base |
| Accent text | `--agy-theme-accent-fg` / `--primary-foreground` | `#ffffff` | Text on `--primary` buttons |
| Link accent | `--agy-theme-link` | `#dc3b8d` | Deep links, docs links, active tab underline indicator |
| Deep ribbon | `--agy-theme-ribbon` | `#7a003f` | Subtle radial glow accents inside flagship card art frames |
| Code accent | `--agy-theme-code` / `--code-foreground` | `#f472b6` | JSON keys, tool names, CLI flags in monospace views |
| Motion easing | `--ease-expo-out` / `--ease-cubic-out` | `cubic-bezier(0.16, 1, 0.3, 1)` / `cubic-bezier(0.23, 1, 0.32, 1)` | Drawer slide, card lift, pill transitions, mobile sheet drag settle |
| Blur budget | `--agy-panel-blur` | `12px` (default fallback in `shell_append.css`) | Frosted-glass cap `blur(min(var(--agy-panel-blur, 12px), 16px))` |
| Typography | `--font-sans` | `"Google Sans Flex", "Google Sans", system-ui, ...` | UI text; monospace uses `"Google Sans Code", ui-monospace, monospace` |

### 1.2 Semantic Status Colors (Preserved from `mcp_append.css` + Velvet-Safe Tints)

Keep these tokens scoped on `.csg-hub-root` (never overriding shell `:root`):
- `--csg-mcp-ok`: `var(--success, #7aae66)` (bg `rgba(122, 174, 102, 0.14)`, border `rgba(122, 174, 102, 0.36)`)
- `--csg-mcp-warn`: `var(--warning, #f3c949)` (bg `rgba(243, 201, 73, 0.14)`, border `rgba(243, 201, 73, 0.36)`)
- `--csg-mcp-err`: `var(--error, #de5555)` (bg `rgba(222, 85, 85, 0.14)`, border `rgba(222, 85, 85, 0.36)`)
- `--csg-mcp-info`: `var(--agy-theme-link, #dc3b8d)` (bg `rgba(214, 0, 108, 0.14)`, border `rgba(214, 0, 108, 0.38)`)
- `--csg-mcp-idle`: `var(--agy-theme-placeholder, #a8a5aa)` (bg `rgba(168, 165, 170, 0.12)`, border `rgba(168, 165, 170, 0.28)`)

### 1.3 Frosted Glass Surface Recipe

All hub glass containers match `shell_append.css` (`[data-testid="overview-panel-host-gutter"]`):

```css
.csg-hub-glass {
  background: color-mix(in srgb, var(--agy-theme-card, var(--card, #0f0011)) 72%, transparent);
  backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 16px)) saturate(1.35);
  -webkit-backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 16px)) saturate(1.35);
  border: 1px solid var(--glass-border, var(--agy-theme-border, #260019));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 12px 32px -16px rgba(0, 0, 0, 0.72);
}
```

When `html:not(.agy-bg-glass)` is active (glass disabled in Settings), fall back cleanly to opaque `background: var(--agy-theme-card, #0f0011)` with `backdrop-filter: none`.

---

## 2. Shell Integration & Navigation Entry

Add `#mcp-button` inside `#sidebar-navigation-items` in `web/ui/shell/build_shell.mjs` right after `#plugins-button`, using identical height (`32px`), padding (`px-2.5`), radius (`rounded-lg`), and icon sizing (`16x16`):

- Element: `<a id="mcp-button" href="/mcp" data-testid="mcp-button" ...>`
- Icon: 16x16 plug/connector vector glyph (`fill="currentColor"`, `aria-hidden="true"`).
- Label: `MCP Hub`
- Live counter pill (right-aligned, hidden when 0 connected): `.csg-mcp-nav-count` (`18px` height, `min-width: 18px`, `padding: 0 5px`, `border-radius: 9999px`, `font-size: 11px`, `background: var(--agy-theme-selected-bg)`, `color: var(--agy-theme-link)`, `border: 1px solid color-mix(in srgb, var(--agy-theme-accent) 42%, transparent)`). Displays connected server count (example: `3`).
- Active state (`location.pathname === "/mcp"`): `aria-current="page"`, `data-active="true"`, `background: var(--agy-theme-selected-bg)`, `color: var(--agy-theme-selected-fg)`, `box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--agy-theme-accent) 32%, transparent)`.
- Hover shortcut hint (`group-hover/sidebar-button:inline-flex`): `<kbd class="agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5">Ctrl+Shift+M</kbd>`.
- Mobile sidebar drawer (`<= 767px`): inherits `min-height: 44px` hit target (coordinated with `docs/designs/mcp_plugins_mobile.md`).

### 2.1 Overall Viewport Grid (Desktop `>= 1024px`)

Inside `#main-sheet` -> `<main id="csg-mcp-hub-main" class="csg-hub-root">`:
- Outer scroll area: `flex: 1; min-height: 0; overflow-y: auto; scrollbar-gutter: stable;`.
- Inner column `.csg-hub-column`: `width: 100%; max-width: 1080px; margin: 0 auto; padding: 28px 28px 80px; display: flex; flex-direction: column; gap: 20px; box-sizing: border-box;`.
- Sticky top block (`.csg-hub-sticky-top`): `position: sticky; top: 0; z-index: 10; padding-top: 4px; padding-bottom: 12px;` with subtle velvet fade mask (`linear-gradient(to bottom, color-mix(in srgb, var(--agy-theme-bg) 92%, transparent) 78%, transparent)`). Contains Header + Search Row + Filter Pill Bar.
- Right slide-over drawer (`.csg-hub-drawer`): `position: fixed; top: var(--agy-tabstrip-h, 36px); right: 0; bottom: 0; width: 460px; z-index: 62;` (matches `#aux-side-panel-wrap` z-index in `responsive_mobile.css`). Does NOT reflow the card grid behind it on desktop; renders with a translucent backdrop scrim `.csg-hub-scrim` (`rgba(5, 0, 10, 0.45)`, `backdrop-filter: blur(2px)`).
- On wide viewports (`>= 1440px`), pressing `Pin` in the drawer header is optional v2; v1 keeps the drawer as a crisp overlay so card columns never jump.

---

## 3. Section 1: Header, Search Bar & Filter Pills

### 3.1 Header Row (`.csg-hub-header`)
- Layout: `display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;`.
- Left stack (`.csg-hub-header-title-wrap`):
  - Title `<h1 class="csg-hub-title">`: exact copy `MCP Hub` (`font-size: 24px; line-height: 30px; font-weight: 600; letter-spacing: -0.02em; color: var(--agy-theme-fg);`).
  - Subtitle `<p class="csg-hub-subtitle">`: exact copy `Connect local tools, remote APIs, and edge sandboxes to Darkmatter.` (`font-size: 13px; line-height: 18px; color: var(--agy-theme-fg-muted); margin-top: 4px;`).
- Right cluster (`.csg-hub-header-actions`): `display: flex; align-items: center; gap: 8px;`
  - Secondary link button `.csg-hub-btn-ghost` (`height: 34px; padding: 0 12px; border-radius: 9999px;`): `Plugins` -> navigates to `/plugins`.
  - Secondary icon+label button `.csg-hub-btn-secondary` (`data-testid="mcp-hub-import-btn"`): `Import JSON` -> opens Add Custom MCP modal directly on the `Import mcp_config.json` tab.
  - Primary CTA `.csg-hub-btn-primary` (`data-testid="mcp-hub-add-btn"`, `background: var(--agy-theme-accent); color: var(--agy-theme-accent-fg);`): `+ Add Custom MCP` -> opens Add Custom MCP modal on the `Streamable HTTP` tab.

### 3.2 Search Bar (`.csg-hub-search-row`)
- Layout: `display: flex; align-items: center; gap: 10px;`.
- Search capsule `.csg-hub-search-box`:
  - `flex: 1; height: 42px; padding: 0 14px; border-radius: 9999px; background: var(--agy-theme-input-bg); border: 1px solid var(--agy-theme-input-border); display: flex; align-items: center; gap: 10px; transition: border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease;`
  - Focus-within: `background: var(--agy-theme-input-focus-bg); border-color: color-mix(in srgb, var(--agy-theme-accent) 68%, var(--agy-theme-input-border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--agy-theme-accent) 18%, transparent);`
  - Left icon: 16x16 magnifying glass (`#csg-icon-86`, `color: var(--agy-theme-placeholder)`).
  - Input `<input type="search" id="csg-hub-search" data-testid="mcp-hub-search-input">`:
    - Placeholder: `Search connectors, tools, or transports (e.g. ida, decompile, stdio)...`
    - Matches against: `displayName`, `id`, `description`, `category`, `transport`, `origin`, and every tool name inside `server.tools[]`.
    - Live filter debounce: `80ms`.
  - Right controls inside capsule:
    - Clear button `.csg-hub-search-clear` (`24x24px`, visible only when query non-empty, `aria-label="Clear search"`).
    - Shortcut badge `<kbd class="csg-hub-kbd">/</kbd>` (hidden when focused or non-empty; `height: 20px; padding: 0 6px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--agy-theme-raised); font-size: 11px; color: var(--agy-theme-fg-muted);`).
- Optional sort dropdown button right of search `.csg-hub-sort-btn` (`height: 42px; padding: 0 14px; border-radius: 9999px;`): cycles or opens popover with `Featured` (default), `Connected first`, `Name (A-Z)`, `Most tools`, `Lowest latency`.

### 3.3 Category & Status Filter Pills (`.csg-hub-filter-bar`)
- Layout: `display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px 0;`.
- Overflow fade mask on right/left edges matching `responsive_mobile.css` `[data-csg-hscroll="1"]` pattern.
- Exact 8 pill labels (`role="tablist"`, `aria-label="Filter connectors"`):
  1. `All` (key: `all`, shows total count)
  2. `Connected` (key: `connected`, status filter; displays small 6px green dot `--csg-mcp-ok` + live count)
  3. `Reverse Engineering` (key: `reverse-engineering`)
  4. `Game Dev` (key: `game-dev`)
  5. `Infra & Ops` (key: `infra-ops`)
  6. `Databases` (key: `databases`)
  7. `Browser & Web` (key: `browser-web`)
  8. `Local` (key: `local`, filters `transport === "stdio"` or daemon-managed connectors)
- Pill styles (`.csg-hub-pill`):
  - Default: `height: 30px; padding: 0 12px; border-radius: 9999px; border: 1px solid var(--agy-theme-border); background: color-mix(in srgb, var(--agy-theme-card) 68%, transparent); color: var(--agy-theme-fg-muted); font-size: 12.5px; font-weight: 500; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;`
  - Hover: `background: var(--agy-theme-hover-bg); color: var(--agy-theme-hover-fg); border-color: var(--glass-border);`
  - Active (`aria-selected="true"`): `background: var(--agy-theme-selected-bg); color: var(--agy-theme-selected-fg); border-color: color-mix(in srgb, var(--agy-theme-accent) 62%, var(--agy-theme-border)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--agy-theme-accent) 22%, transparent);`
  - Count span (`.csg-hub-pill-count`): `font-size: 11px; color: var(--agy-theme-placeholder); font-variant-numeric: tabular-nums;`. Turns `var(--agy-theme-link)` when pill active.
- Multi-filter rule: `Connected` acts as a toggleable status filter if combined with `Shift+Click`, or standard single-select filter on plain `Click` (keeping UX simple and predictable).

---

## 4. Section 2: Compact Live "Connected" Status Bar

Class: `.csg-hub-status-bar.csg-hub-glass` (`data-testid="mcp-hub-status-bar"`).
Sits immediately below the sticky filter bar (scrolls with content so it never crowds small screens).

- Dimensions: `min-height: 56px; padding: 10px 16px; border-radius: 14px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;`.
- Left metrics group (`.csg-hub-metrics`, `display: flex; align-items: center; gap: 18px;`):
  1. **Connected Servers**: status dot (`8px`, pulses gently when probing, `--csg-mcp-ok` when `> 0`, `--csg-mcp-idle` when `0`) + value `<span data-testid="mcp-metric-connected">3 / 7</span>` + label `Connected`.
  2. Divider: `1px x 20px`, `background: var(--agy-theme-border)`.
  3. **Live Tools**: value `<span data-testid="mcp-metric-tools">48</span>` + label `Live tools`.
  4. Divider: `1px x 20px`.
  5. **Median Latency**: value `<span data-testid="mcp-metric-latency">42 ms</span>` (displays `-- ms` when 0 connected, colored `--csg-mcp-ok` `< 150ms`, `--csg-mcp-warn` `150-500ms`, `--csg-mcp-err` `> 500ms`) + label `Median ping`.
  6. Optional inline pill (only shown when daemon unreachable or sync enrolled; see Section 8):
     - Enrolled zero-nag pill: `Synced` with shield/check icon in `--csg-mcp-ok` (tooltip: `Enrolled in Sync Chain. Local daemon requests authenticate automatically.`).
     - Daemon offline pill: `Daemon offline` with `--csg-mcp-warn` dot (clicking opens Setup help banner).
- Metric typography: value `font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--agy-theme-fg);`, label `font-size: 12px; color: var(--agy-theme-fg-muted);`.
- Right CTA group (`.csg-hub-status-actions`, `display: flex; align-items: center; gap: 8px;`):
  - `Refresh All` (`.csg-hub-btn-secondary`, `data-testid="mcp-hub-refresh-all"`, `height: 32px; padding: 0 12px;`): spins 14px refresh icon while probing all enabled servers in parallel (`Promise.allSettled`, 6s per-server timeout). Disabled label during run: `Refreshing...`. Shortcut: `R` (when focus not in input).
  - `Add Custom MCP` (`.csg-hub-btn-primary`, `data-testid="mcp-hub-status-add-btn"`, `height: 32px; padding: 0 12px;`): same trigger as header CTA. (Hidden on desktop when sticky header CTA is visible in viewport? No, keep visible in status bar as requested and make header CTA subtle secondary or keep status bar button compact `+ Custom` when scrolled past header.)

---

## 5. Section 3: Flagship & Ecosystem Connector Cards

### 5.1 Section Headers
- Flagship section:
  - Title: `Flagship Connectors` (`15px`, weight `600`, `--agy-theme-fg`)
  - Subtitle: `First-class bridges with instant OS setup, daemon auto-discovery, and live tool runners.` (`12.5px`, `--agy-theme-fg-muted`)
- Ecosystem section:
  - Title: `Ecosystem` (`15px`, weight `600`, `--agy-theme-fg`)
  - Subtitle: `Standard MCP servers for source control, edge infrastructure, browser automation, and databases.` (`12.5px`, `--agy-theme-fg-muted`)
- Custom section (rendered only once the user adds 1+ custom servers):
  - Title: `Custom Servers`
  - Subtitle: `Servers added manually or imported from mcp_config.json.`

### 5.2 Flagship Connector Cards (`.csg-hub-flagship-grid`)
- Grid: `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px;`
  - Tablet (`768px-1023px`): `repeat(2, minmax(0, 1fr))`
  - Mobile (`<= 767px`): `1fr`
- Card anatomy (`.csg-connector-card.csg-connector-card--flagship.csg-hub-glass`):
  - `min-height: 212px; padding: 18px; border-radius: 16px; display: flex; flex-direction: column; gap: 12px; position: relative; overflow: hidden; cursor: pointer; transition: transform 180ms var(--ease-expo-out), border-color 140ms ease, background-color 140ms ease;`
  - Ambient top-right radial highlight: `radial-gradient(circle at 90% 10%, color-mix(in srgb, var(--connector-tint) 22%, transparent), transparent 62%)` (subtle, low opacity so T-Mobile Velvet remains dominant).
  - Hover: `transform: translateY(-2px); border-color: color-mix(in srgb, var(--agy-theme-accent) 46%, var(--glass-border));`
  - Focus-visible: `outline: 2px solid var(--agy-theme-accent); outline-offset: 2px;`
  - Selected (inspector drawer open for this card): `border-color: var(--agy-theme-accent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--agy-theme-accent) 35%, transparent), 0 16px 36px -18px rgba(214, 0, 108, 0.35);`
- Card vertical layout:
  1. **Top Row**: `44x44px` rounded-xl icon badge (`.csg-connector-icon`, rich custom inline SVG on subtle tinted glass square, `border-radius: 12px`, `border: 1px solid color-mix(in srgb, var(--connector-tint) 36%, var(--glass-border))`) + right-aligned live status pill (`.csg-status-chip`): `6px` dot + label (`Connected`, `Disconnected`, `Needs daemon`, `Auth required`, `Probing...`, `Error`).
  2. **Identity Block**:
     - Name (`.csg-connector-name`, `15.5px`, weight `600`, `--agy-theme-fg`) + optional micro `Flagship` eyebrow dot.
     - 2-line clamped description (`.csg-connector-desc`, `12.5px`, line-height `1.45`, `--agy-theme-fg-muted`, `-webkit-line-clamp: 2`).
  3. **Meta Row** (`.csg-connector-meta`): `display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: auto;`.
     - OS badge pills (`.csg-os-pill`): `Win`, `Linux`, `macOS` (`20px` height, `padding: 0 7px`, `font-size: 10.5px`, `border-radius: 6px`, `background: var(--agy-theme-raised)`, `border: 1px solid var(--agy-theme-border)`, `color: var(--agy-theme-fg-muted)`). The user's detected OS pill highlights subtly with `border-color: color-mix(in srgb, var(--agy-theme-accent) 45%, var(--agy-theme-border)); color: var(--agy-theme-fg);`.
     - Transport pill: `stdio`, `HTTP`, or `Same-origin`.
  4. **Footer Row** (`.csg-connector-footer`): `display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--agy-theme-border) 75%, transparent);`.
     - Left: tool count `<span class="csg-connector-tools">24 tools</span>` + latency when connected (`38 ms`, `tabular-nums`).
     - Right: single primary action button (stops card-click propagation or opens drawer on action):
       - When `disconnected` / `needs-daemon` / `auth-required` / `error`: `Connect` (`.csg-hub-btn-primary`, `height: 30px; padding: 0 14px; font-size: 12.5px;`).
       - When `connected`: `Manage` (`.csg-hub-btn-secondary`, `height: 30px; padding: 0 14px; font-size: 12.5px;`).
       - When `probing` / `connecting`: `Connecting...` with 12px inline spinner (`disabled`, `aria-busy="true"`).
     - Clicking anywhere else on the card opens the slide-over Inspector Drawer on `Overview`.

### 5.3 Flagship Catalogue Details

| ID | Display Name | Tint (`--connector-tint`) | Icon Motif (inline SVG, 24x24) | Category | OS Pills | Transport / Endpoint Shape | Default Tool Count Copy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ida-pro` | `IDA Pro` | `#e05a2b` | Hexagonal binary graph node + disassembly chevron bars | `Reverse Engineering`, `Local` | `Win`, `Linux`, `macOS` | `stdio` (`ida-pro-mcp` / `idalib-mcp --stdio --max-workers 4` via `darkmatter-daemon`) | `32 tools` (live once connected; shows `Schema ready` before probe) |
| `roblox-studio` | `Roblox Studio` | `#d6006c` | Tilted geometric square studio ring (accented velvet-magenta) | `Game Dev`, `Local` | `Win`, `Linux`, `macOS` | `stdio` (`roblox-studio-mcp-vinegar` on Linux; native Studio MCP plugin on Win/macOS) | `18 tools` |
| `holywisp` | `holyWisp` | `#3ecf8e` | Stylized flame/relay arc inside rounded terminal diamond | `Infra & Ops`, `Local` | `Win`, `Linux`, `macOS` | `Same-origin` `/api/mcp/holywisp/` (fallback Streamable HTTP `https://holywisp-mcp.int.eli.gift/mcp` or stdio `holywisp-mcp`) | `12 tools` (matches `mcp_data.js` `holywisp-mcp`: `hw_env_list`, `hw_env_create`, `hw_env_destroy`, `hw_env_start_dev`, `hw_env_url`, `hw_env_exec`, `hw_deploy`, `hw_edge_reload`, `hw_ci_latest`, `hw_dns_list`, `hw_tls_check`, `hw_site_status`) |

Exact Flagship card copy:
- **IDA Pro**: `Decompile, rename symbols, inspect xrefs, and script headless IDB analysis.`
- **Roblox Studio**: `Inspect DataModel trees, edit Luau scripts, and drive Studio playtests.`
- **holyWisp**: `Manage edge sandboxes, run remote exec, check DNS/TLS, and deploy sites.`

### 5.4 Ecosystem Connector Cards (`.csg-hub-ecosystem-grid`)
- Grid: `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;` (collapses to `1fr` on `<= 767px`).
- Card anatomy (`.csg-connector-card.csg-connector-card--compact.csg-hub-glass`):
  - `min-height: 92px; padding: 14px 16px; border-radius: 14px; display: flex; align-items: center; gap: 14px;`.
  - Left: `40x40px` icon square.
  - Middle (`flex: 1; min-width: 0;`):
    - Title row: name + 6px live status dot + tiny category tag.
    - 1-line truncated description.
    - Compact meta line: transport pill + tool count + OS pills (where local).
  - Right: `Connect` / `Manage` button (`height: 30px; padding: 0 12px;`).

| ID | Display Name | Tint | Category | Transport / Shape | Exact Copy |
| --- | --- | --- | --- | --- | --- |
| `github` | `GitHub` | `#9ca3af` | `Infra & Ops` | `HTTP` (OAuth / PAT) | `Read repos, diff pull requests, triage issues, and inspect Actions runs.` |
| `cloudflare` | `Cloudflare` | `#f38020` | `Infra & Ops` | `HTTP` (Bearer token) | `Query DNS zones, inspect Workers logs, manage KV, and purge edge cache.` |
| `chrome-devtools` | `Chrome DevTools` | `#34a853` | `Browser & Web`, `Local` | `stdio` (`chrome-devtools-mcp --isolated` via daemon) | `Capture traces, inspect DOM/CSS, monitor network, and evaluate console state.` |
| `postgres` | `Postgres` | `#336791` | `Databases`, `Local` | `stdio` / `HTTP` (conn string masked env) | `Inspect schemas, run read-only SQL queries, explain plans, and check table stats.` |

---

## 6. Section 4: Slide-Over Inspector Drawer

### 6.1 Dimensions, Animation & Responsive Modes
- Desktop (`>= 768px`):
  - Element: `<aside id="csg-hub-drawer" class="csg-hub-drawer csg-hub-glass" role="dialog" aria-modal="false" aria-labelledby="csg-drawer-title" hidden>`
  - Width: `460px` (`max-width: 92vw`).
  - Height: `calc(100dvh - var(--agy-tabstrip-h, 36px))`.
  - Background: `color-mix(in srgb, var(--agy-theme-card) 86%, transparent)` with `backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 16px)) saturate(1.45)`.
  - Left border: `1px solid var(--glass-border)`.
  - Slide transition: `transform 260ms var(--ease-expo-out)` (`translateX(100%)` -> `translateX(0)`).
  - Scrim `.csg-hub-scrim`: fades `opacity 0 -> 1` in `180ms ease`. Clicking scrim closes drawer.
- Mobile (`<= 767px`):
  - Becomes a bottom sheet: `position: fixed; left: 0; right: 0; bottom: 0; width: 100%; max-height: 88dvh; border-radius: 20px 20px 0 0; padding-bottom: env(safe-area-inset-bottom, 0px);`
  - Top drag handle pill: `36x4px`, `border-radius: 9999px`, `background: var(--agy-theme-placeholder)`, centered in a `20px` touch strip. Swipe-down threshold: `>= 96px` vertical delta or velocity `> 0.55 px/ms` dismisses.
  - Slide transition: `transform 260ms var(--ease-expo-out)` (`translateY(100%)` -> `translateY(0)`).

### 6.2 Sticky Drawer Header & Tab Strip
- Header (`.csg-drawer-header`, `padding: 16px 18px 12px; display: flex; align-items: center; gap: 12px;`):
  - `36x36px` connector icon.
  - Title stack: `<h2 id="csg-drawer-title">` (16px, weight 600) + subtitle line (live status dot + state label + latency + transport).
  - Right controls:
    - Enable/disable native switch: `role="switch" class="csg-switch"` (reusing exact `44x24px` switch from `web/ui/settings/settings_append.css:368-401`, `--primary` when checked, 16px thumb `translateX(4px)` -> `translateX(24px)`).
    - Close button `.csg-drawer-close` (`32x32px` desktop, `44x44px` mobile, `aria-label="Close inspector"`, shortcut `Esc`).
- Tab strip (`.csg-drawer-tabs`, `role="tablist"`, `display: flex; align-items: center; gap: 2px; padding: 0 14px; border-bottom: 1px solid var(--agy-theme-border); overflow-x: auto; scrollbar-width: none;`):
  - Exact 6 tabs (`data-drawer-tab`):
    1. `Overview` (`overview`)
    2. `Tools` (`tools`, shows compact count suffix e.g. `Tools 12`)
    3. `Auth & Env` (`auth`)
    4. `Setup` (`setup`)
    5. `Logs` (`logs`, shows amber/red dot if recent JSON-RPC errors)
    6. `Permissions` (`permissions`)
  - Tab button style (`.csg-drawer-tab`): `height: 36px; padding: 0 10px; font-size: 12.5px; font-weight: 500; color: var(--agy-theme-fg-muted); border: 0; border-bottom: 2px solid transparent; background: transparent; white-space: nowrap; cursor: pointer;`.
  - Active (`aria-selected="true"`): `color: var(--agy-theme-fg); border-bottom-color: var(--agy-theme-accent);`.
- Scrollable tab body (`.csg-drawer-body`): `flex: 1; min-height: 0; overflow-y: auto; padding: 16px 18px 24px; display: flex; flex-direction: column; gap: 16px;`.

### 6.3 Tab 1: `Overview`
- **Status Card** (`.csg-drawer-card`):
  - Large status dot + state text + one-line recovery hint if not connected (e.g., `Start darkmatter-daemon on 127.0.0.1:29415 to bridge local stdio servers.`).
  - 2x2 key-value meta grid: `Transport`, `Endpoint / Command` (truncated with copy icon, zero secret query params ever rendered), `Last ping`, `Protocol` (`MCP 2025-03-26 / JSON-RPC 2.0` or server-reported version).
- **Quick Actions Grid** (2x2 buttons, `.csg-drawer-quick-actions`):
  1. `Test Ping` (`data-testid="mcp-action-ping"`): sends `ping` (or `tools/list` fallback for servers without `ping`), updates latency readout and logs entry. Shows inline toast: `Ping OK (38 ms)` or error code.
  2. `Restart` (`data-testid="mcp-action-restart"`): cycles `disconnect -> probing -> connecting -> connected`.
  3. `Disconnect` (`data-testid="mcp-action-disconnect"`): switches to `Connect` when disconnected.
  4. `Copy Deep Link` (`data-testid="mcp-action-deeplink"`): copies sanitized `darkmatter://mcp/connect?id=<slug>&transport=<t>` (never includes tokens, keys, or passwords). Toast: `Deep link copied`.
- **Capabilities Card**: chip list showing server-reported MCP capabilities (`tools`, `resources`, `prompts`, `logging`, `sampling`, `notifications`).
- **About & Suggested Prompts**: 2-sentence description + 2-3 clickable starter prompt chips that insert the prompt into `#csg-shell-prompt` and close the drawer.

### 6.4 Tab 2: `Tools`
- **Search Input**: compact `34px` capsule (`Filter tools by name or description...`). Shows count `12 of 12 tools`.
- **Tool Accordion List** (`.csg-tool-list`):
  - Each row (`.csg-tool-item`): header shows monospace tool name (`color: var(--agy-theme-code)`), 1-line description, permission pill (`Allow` / `Ask` / `Deny`), and expand chevron.
  - Only 1 tool expanded at a time by default to keep scrolling crisp inside `460px`.
- **Expanded Tool Panel**:
  - Sub-toggle: `Form` | `Schema` | `JSON`.
  - **Schema Viewer**: read-only formatted JSON Schema (`inputSchema`) with required field pills (`required`, `type: string`).
  - **Interactive JSON Parameter Runner**:
    - Editable monospace `<textarea class="csg-json-editor">` pre-filled with minimal valid skeleton generated from `inputSchema.properties`.
    - Client-side JSON syntax validation before send (inline red underline + error text `Invalid JSON at line 3`).
    - Buttons: `Run Tool` (`.csg-hub-btn-primary`, sends JSON-RPC `tools/call`; respects permission rule: if tool is `Ask`, prompts inline confirmation bar `Run this tool now? [Cancel] [Run once]`; if `Deny`, disables button with copy `Blocked by Permissions tab`), `Format`, `Reset`.
    - **Response Pane** (shown after execution):
      - Header bar: status badge (`OK` / `Error <code>`), exact round-trip timing (`42 ms`, `performance.now()` delta), payload byte size, and `Copy` button (copies formatted response JSON).
      - Formatted JSON/text output box (`max-height: 260px; overflow: auto; background: var(--agy-theme-input-bg); border: 1px solid var(--agy-theme-border); border-radius: 10px; font-size: 12px;`).

### 6.5 Tab 3: `Auth & Env`
- **Zero-Nag Daemon Status Banner** (for `Local` / `stdio` and `Same-origin` connectors):
  - When enrolled in Sync Chain + daemon reachable: green card `Sync Chain enrolled` / `Local requests carry your enrolled device token automatically. No extra prompt required.`
  - When Same-origin (`holywisp` at `/api/mcp/holywisp/`): `Uses same-origin HttpOnly device session (credentials: "same-origin"). Tokens are never exposed to the browser.`
  - When unauthenticated: calm info row with `Pair with Sync Chain` CTA (opens existing `qr_sync_modal.js`, surface `37`) or `Paste Bearer Token` input.
- **Auth Mode Selector** (segmented pill): `None` | `Bearer` | `OAuth` | `Custom Headers`.
  - `Bearer`: single masked password input (`type="password"`) with reveal toggle (`aria-label="Reveal value"`, auto-re-masks after `15s` or blur) + `Save` button. Values are never echoed into URLs, logs, `console`, or deep links.
  - `OAuth`: shows connection state (`Not signed in` / `Connected`), scopes list, `Sign in` / `Reconnect` / `Sign out` buttons.
  - `Custom Headers`: key/value row editor with per-row secret mask toggle checkbox (`Mask value`). Rejects CR/LF in header names/values before save.
- **Environment Variables Editor** (for `stdio` servers like `IDA Pro`, `Roblox Studio`, `Postgres`):
  - Repeatable rows: `KEY` (`^[A-Z_][A-Z0-9_]*$`, monospace) + `VALUE` (masked by default when key matches `KEY|TOKEN|SECRET|PASS|AUTH|COOKIE|DSN` or user toggles mask) + reveal button + remove trash button.
  - `+ Add Variable` button.
  - Footer: `Discard` + `Save & Restart` (`.csg-hub-btn-primary`).
- Security copy (muted footer): `Secrets stay masked and are never written to deep links, logs, or exported configs.`

### 6.6 Tab 4: `Setup`
- **OS Auto-Detect Strip**: reads `navigator.userAgentData?.platform`, falling back to `navigator.platform` and `navigator.userAgent` (defaults to `Linux` if indeterminate). Shows `Detected: Linux` subtle chip.
- **OS Switcher Pill Bar**: `Windows` | `Linux` | `macOS` (segmented pill, `role="tablist"`, persists manual override in `localStorage["csg.mcp.os_override.v1"]`).
- **Per-OS Step Cards** (exact paths and commands aligned with `docs/designs/mcp_connectors_os.md`):
  - Step 1: **Install / Prerequisite check** (exact binary or plugin path for selected OS).
  - Step 2: **1-Line Setup Command** (PowerShell for Windows, bash for Linux, zsh for macOS) inside scrollable code block (`white-space: pre; overflow-x: auto;`) with 1-tap `Copy` button (`Copied` feedback for `1.5s`).
  - Step 3: **Download Config / Helper**: `Download mcp_config.json` + OS script button (`.ps1` / `.sh` / `.command`).
  - Step 4: **Verify Connection**: `Run Probe` button executing the real handshake (`GET /api/mcp/local/discover` for daemon bridges or `tools/list` for HTTP/same-origin).
- Note for **holyWisp**: also shows the 3 transport choices side by side (`Same-origin /api/mcp/holywisp/`, `Streamable HTTP https://holywisp-mcp.int.eli.gift/mcp`, `Stdio CLI holywisp-mcp`) with `Use recommended` badge on same-origin when hosted behind Darkmatter.

### 6.7 Tab 5: `Logs`
- **Ring Buffer**: stores the latest `200` JSON-RPC 2.0 frames per server in memory (zero unbounded growth, oldest evicted FIFO).
- **Controls Row**:
  - Level/Direction filter pills: `All`, `Requests`, `Responses`, `Errors`.
  - `Pause` / `Resume` live auto-scroll toggle.
  - `Clear` button.
  - `Export redacted` button (downloads JSON array with `Authorization`, `Cookie`, and any known env secret keys replaced by `"[REDACTED]"`).
- **Traffic Row Anatomy** (`.csg-log-row`):
  - Compact single-line header: timestamp (`HH:MM:SS.mmm`, monospace `tabular-nums`), direction glyph (`->` request, `<-` response, `!!` error), `method` (`tools/call`, `tools/list`, `ping`), optional tool name, RPC `id`, latency (`38 ms`), status tint.
  - Click row to expand inline **Request / Response Inspect** showing pretty-printed JSON payload (secret fields automatically scrubbed as `"[REDACTED]"` before entering the ring buffer).
- Empty state: `No JSON-RPC traffic yet. Click Test Ping or run a tool to inspect frames.`

### 6.8 Tab 6: `Permissions`
- **Summary Strip**: counts `Allow: X` / `Ask: Y` / `Deny: Z` + `Bulk Reset` dropdown/button (`Set all to Allow`, `Set all to Ask`, `Set all to Deny`, `Reset to defaults`).
- **Default Policy Copy**: `Read-only tools default to Allow. Write, exec, and destroy tools default to Ask.`
- **Search / Filter Row**: search by tool name + filter pill (`All | Allow | Ask | Deny`).
- **Per-Tool Permission Rows** (`.csg-perm-row`):
  - Left: monospace tool name + brief description + micro risk badge (`read`, `write`, `exec`, `destructive` when classified).
  - Right: 3-way segmented pill (`.csg-perm-segment`, `role="radiogroup"`, `aria-label="Permission for <tool>"`):
    - `Allow` (active tint `--csg-mcp-ok`)
    - `Ask` (active tint `--csg-mcp-warn`)
    - `Deny` (active tint `--csg-mcp-err`)
  - Persists immediately in `localStorage["csg.mcp.permissions.v1"]` (keyed by `<serverId>:<toolName>`), dispatches `csg:mcp-permissions-changed`, and shows a subtle 1.5s `Saved` indicator in the summary strip.
- Bulk destructive confirmation: selecting `Set all to Allow` shows inline confirm strip (`Allow all 12 tools without asking? [Cancel] [Confirm Allow]`) before applying.

---

## 7. Section 5: "Add Custom MCP Server" Modal

Class: `.csg-hub-modal-backdrop` + `.csg-hub-modal.csg-hub-glass` (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="csg-add-mcp-title"`).
Dimensions: desktop `width: min(580px, 94vw); max-height: 86dvh; border-radius: 16px;`; mobile (`<= 767px`) full-width bottom sheet (`max-height: 92dvh; border-radius: 20px 20px 0 0;`).

### 7.1 Header & Transport Tabs
- Title: `Add Custom MCP Server`
- Subtitle: `Connect a remote endpoint, a local stdio command via darkmatter-daemon, or import mcp_config.json.`
- 4-tab segmented bar (`role="tablist"`):
  1. `Streamable HTTP` (default)
  2. `SSE`
  3. `Local Stdio`
  4. `Import mcp_config.json`

### 7.2 Tab Fields & Validation

1. **`Streamable HTTP`**:
   - `Server Name` (required, 2-48 chars, auto-generates slug ID `^[a-z0-9][a-z0-9-]{0,47}$`).
   - `Endpoint URL` (required, must be `https://...` or exact same-origin path `/api/...` or loopback `http://127.0.0.1:<port>/...` / `http://localhost:<port>/...`; rejects `javascript:`, `file:`, embedded credentials `user:pass@host`, and unencrypted remote `http://`).
   - `Category` select (`Reverse Engineering`, `Game Dev`, `Infra & Ops`, `Databases`, `Browser & Web`, `Local`).
   - `Auth` selector (`None`, `Bearer token`, `Custom header`). Bearer/header value masked.
   - `Protocol timeout (ms)` (optional, default `15000`, range `2000..60000`).

2. **`SSE`**:
   - Same fields as Streamable HTTP, plus `Endpoint URL` placeholder `https://example.com/sse` and note: `Legacy HTTP+SSE transport. Use Streamable HTTP when supported.`
   - Optional `POST Message Path` override (blank = server-announced endpoint event).

3. **`Local Stdio` (via `darkmatter-daemon`)**:
   - Inline daemon status strip: green `darkmatter-daemon reachable on 127.0.0.1:29415` or amber `darkmatter-daemon not running` with `Show start command` expander.
   - `Server Name` (required).
   - `Executable` (required, single binary name or absolute path; zero shell metacharacters, no `sh -c`, executed via direct argv array in daemon).
   - `Arguments` (repeatable arg chips or one-per-line textarea so whitespace/quotes never require shell parsing).
   - `Working Directory` (optional, validated safe path).
   - `Environment Variables` (masked KEY/VALUE editor identical to Drawer `Auth & Env`).
   - Security note: `Commands run directly through darkmatter-daemon without a shell wrapper.`

4. **`Import mcp_config.json`**:
   - Drag-and-drop zone (`.csg-dropzone`, `min-height: 112px`, dashed `--glass-border`, highlights `--agy-theme-accent` on `dragover`) accepting `.json` files up to `256 KB` OR click `Choose file`.
   - Below dropzone: monospace paste `<textarea>` supporting standard `{"mcpServers": { ... }}` schema.
   - **Live Preview List** (updates immediately after valid parse):
     - Shows checkbox per discovered server, normalized name, detected transport (`HTTP` / `SSE` / `stdio`), target URL or command, count of env vars (values always shown as `***` masked chips), and inline validation badge (`Ready`, `Duplicate (will rename/skip)`, `Unsupported scheme`).
     - Rejects invalid JSON, prototype keys (`__proto__`, `constructor`, `prototype`), non-HTTPS remote URLs, and missing command/url fields.
     - Displays summary: `2 of 3 servers ready to import`.

### 7.3 Modal Footer Actions
- Left: `Test Connection` (`.csg-hub-btn-secondary`; probes server without saving; shows green `Connected: 12 tools found (41 ms)` or inline error details). Disabled on `Import` tab.
- Right: `Cancel` (`.csg-hub-btn-ghost`) + `Add Server` / `Import Selected (N)` (`.csg-hub-btn-primary`).
- On save: persists non-secret config in `localStorage["csg.mcp.custom_servers.v1"]`, keeps secrets out of deep links/logs/exports, immediately appends card under `Custom Servers`, and kicks off connection probe.

---

## 8. Section 6: Empty States, Offline Daemon Banner & Zero-Nag Sync Chain UX

### 8.1 Empty States (`.csg-hub-empty`)
Centered frosted card (`padding: 40px 24px; border-radius: 16px; text-align: center; max-width: 460px; margin: 24px auto;`).

1. **No search matches**:
   - Title: `No connectors match "<query>"`
   - Body: `Try a tool name like "hw_env_list", a transport like "stdio", or clear your filters.`
   - CTA: `Clear search & filters` (resets query + selects `All`).
2. **`Connected` filter with 0 active servers**:
   - Title: `No servers connected yet`
   - Body: `Connect a flagship bridge like IDA Pro, Roblox Studio, or holyWisp to expose live tools.`
   - CTAs: `Browse All Connectors` (primary) + `Add Custom MCP` (secondary).
3. **`Local` filter with daemon offline**:
   - Shows the Daemon Offline Banner above the list; cards remain visible with `Needs daemon` status pills so users can still inspect `Setup`.
4. **No custom servers imported**:
   - Shown only if user explicitly selects a future `Custom` filter (not cluttered on `All`).
   - Copy: `No custom MCP servers added. Paste an mcp_config.json or configure a Streamable HTTP endpoint.`

### 8.2 Offline / Daemon-Not-Running Banner (`.csg-daemon-banner`)
Displayed directly above `Flagship Connectors` when `GET http://127.0.0.1:29415/api/health` (or `GET /v1/sync/health`) fails or times out, and dismissed only for the current session (`localStorage` is NOT permanently silenced so recovery stays visible).

- Style: `border-radius: 14px; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; background: rgba(243, 201, 73, 0.08); border: 1px solid rgba(243, 201, 73, 0.34);`
- Icon: 18px warning ring in `--csg-mcp-warn`.
- Exact copy:
  - Title: `Local daemon is not running` (`13.5px`, weight `600`, `--agy-theme-fg`)
  - Body: `Remote connectors (holyWisp, GitHub, Cloudflare) still work. Start darkmatter-daemon on 127.0.0.1:29415 to connect IDA Pro, Roblox Studio, Chrome DevTools, or local stdio servers.` (`12.5px`, `--agy-theme-fg-muted`)
- Right actions:
  - `Copy start command` (copies `./darkmatter-daemon --listen 127.0.0.1:29415`)
  - `Retry` (re-probes daemon health immediately; button spins while checking)
  - `Dismiss` (`X`, collapses banner to the compact `Daemon offline` pill inside the live status bar; clicking that pill restores the banner)
- Backoff behavior: retries silently on `5s -> 15s -> 30s -> 60s` only while `/mcp` is the active visible tab (`document.visibilityState === "visible"`). Zero noisy console spam or repeated modal popups.

### 8.3 Zero-Nag Sync Chain UX
Ground truth from `src/daemon/darkmatter_daemon.{h,c}`:
- Local daemon listens on `127.0.0.1:29415` (`DM_DEFAULT_LISTEN_PORT`).
- Existing daemon health/sync routes: `/api/health`, `/v1/sync/health`, `/v1/sync/sessions`, `/api/sync/sessions`, `/v1/sync/events`, `/api/sync/qr-code`, `/api/sync/qr-redeem`.
- Planned local MCP bridge routes (from `design-mcp-connect`): `GET /api/mcp/local/discover`, `POST /api/mcp/local/call`.
- When the browser holds an enrolled Sync Chain bearer token (`dm1.*` issued via `qr_sync_modal.js`, surface `37`):
  - **Zero popups, zero re-pair prompts, zero consent nags**: requests to `127.0.0.1:29415` attach `Authorization: Bearer <enrolled_token>` silently and receive `200 OK` without asking the user to click approve on each reload.
  - Status bar displays the quiet green `Synced` pill (not a banner).
  - Local connectors that discover cleanly on `darkmatter-daemon` auto-transition to `connected` on load if previously enabled.
  - Only on an explicit `401`/`403` (revoked or evicted token) does the UI surface a single non-blocking inline action inside the `Auth & Env` tab and banner: `Sync Chain token revoked. Re-pair device` (button opens `qr_sync_modal.js`). It never loops requests or opens the QR modal automatically.
- Same-origin `holywisp` (`/api/mcp/holywisp/`): uses `credentials: "same-origin"` (`holywisp_mcp_client.js`) and never prompts for a Sync Chain token.

---

## 9. Connection State Machine & Visual Transitions

States per connector (matches `docs/designs/mcp_connectors_os.md`):

| State | Dot Color | Label Copy | Card CTA | Drawer Transition Notes |
| --- | --- | --- | --- | --- |
| `disconnected` | `--csg-mcp-idle` | `Disconnected` | `Connect` | Static dot; setup hint shown |
| `probing` | `--csg-mcp-info` | `Probing...` | `Connecting...` (disabled) | Soft 1.2s opacity pulse |
| `connecting` | `--csg-mcp-info` | `Connecting...` | `Connecting...` (disabled) | Soft 1.2s opacity pulse |
| `connected` | `--csg-mcp-ok` | `Connected` | `Manage` | Solid green dot + live latency + tool count |
| `needs-daemon` | `--csg-mcp-warn` | `Needs daemon` | `Setup` / `Connect` | Clicking opens drawer on `Setup` tab |
| `auth-required` | `--csg-mcp-warn` | `Auth required` | `Authorize` | Clicking opens drawer on `Auth & Env` tab |
| `error` | `--csg-mcp-err` | `Error` | `Retry` | Shows concise error code + `Inspect logs` link |
| `reconnecting` | `--csg-mcp-warn` | `Reconnecting...` | `Cancel` | Displays retry attempt (`Retry 2/5 in 6s`) |

Primary transitions:
- `disconnected -> probing -> connecting -> connected` (happy path on `Connect` click)
- `disconnected -> probing -> needs-daemon` (daemon `:29415` unreachable for `stdio` connector)
- `disconnected -> probing -> auth-required` (HTTP `401` / missing required secret env var / unauthenticated OAuth)
- `connecting -> error` (timeout > 6s, DNS failure, invalid JSON-RPC handshake)
- `connected -> reconnecting -> connected | error` (dropped stream/SSE with jittered backoff `2s -> 6s -> 15s -> 30s`, max 5 auto-retries)
- `connected -> disconnected` (user clicks `Disconnect` or toggles `.csg-switch` off)

All transitions announce politely via a visually hidden `<div aria-live="polite" class="sr-only" id="csg-hub-announcer">`.

---

## 10. Keyboard Shortcuts & Accessibility

| Shortcut | Scope | Action |
| --- | --- | --- |
| `Ctrl+Shift+M` | Global shell | Navigate to `/mcp` (or toggle back to last route if already on `/mcp`) |
| `/` | `/mcp` (outside inputs) | Focus `#csg-hub-search` |
| `Esc` | Modal open | Close "Add Custom MCP" modal, return focus to triggering button |
| `Esc` | Drawer open | Close Inspector Drawer, return focus to originating connector card |
| `Esc` | Search focused with text | Clear search query (second `Esc` blurs search) |
| `R` | `/mcp` (outside inputs) | Trigger `Refresh All` |
| `A` | `/mcp` (outside inputs) | Open "Add Custom MCP" modal |
| `1`..`6` | Drawer open (outside inputs) | Switch drawer tab (`Overview`, `Tools`, `Auth & Env`, `Setup`, `Logs`, `Permissions`) |
| `ArrowLeft` / `ArrowRight` | Filter pills / drawer tabs / OS pills / permission segments | Roving tabindex navigation across options |
| `Enter` / `Space` | Connector card focused | Open Inspector Drawer on `Overview` |
| `Ctrl+Enter` | Drawer `Tools` JSON editor | Execute `Run Tool` |

Focus & contrast rules:
- All interactive elements expose visible `:focus-visible` ring: `outline: 2px solid var(--agy-theme-accent); outline-offset: 2px;`.
- Minimum contrast `>= 4.5:1` for body text (`#ececef` on `#0f0011` is `16.8:1`; `#bebdc1` on `#0f0011` is `10.4:1`; `#ffffff` on `#d6006c` is `5.3:1`).
- Mobile touch targets `>= 44x44px` on buttons, filter chips, drawer tabs, close `X`, and permission pills (`<= 767px`).
- Respect `@media (prefers-reduced-motion: reduce)`: disable dot pulses, spinner rotation transforms (replace with static status text), and slide durations (`transition-duration: 0ms`).

---

## 11. Implementation Checklist & Event Map

Suggested `MCP_EVENT_ACTIONS` additions (extending `web/ui/mcp/mcp_surface.js:92-128`, keeping existing `700..763` untouched):
- `770`: `mcp.hub.open`
- `771`: `mcp.hub.filter_select`
- `772`: `mcp.hub.refresh_all`
- `773`: `mcp.hub.drawer_open`
- `774`: `mcp.hub.drawer_close`
- `775`: `mcp.hub.drawer_tab`
- `776`: `mcp.hub.tool_run`
- `777`: `mcp.hub.ping`
- `778`: `mcp.hub.copy_deeplink`
- `779`: `mcp.hub.perm_set`
- `780`: `mcp.hub.perm_bulk`
- `781`: `mcp.hub.add_modal_open`
- `782`: `mcp.hub.add_submit`
- `783`: `mcp.hub.import_preview`
- `784`: `mcp.hub.import_commit`
- `785`: `mcp.hub.os_select`
- `786`: `mcp.hub.daemon_retry`

Persistence keys (non-secret metadata only):
- `localStorage["csg.mcp.custom_servers.v1"]` (custom server definitions; secrets excluded or kept session-only / daemon-stored)
- `localStorage["csg.mcp.permissions.v1"]` (map of `<serverId>:<toolName> -> "allow" | "ask" | "deny"`)
- `localStorage["csg.mcp.os_override.v1"]` (`"windows" | "linux" | "macos"`)
- `localStorage["csg.mcp.sort.v1"]` (`"featured" | "connected" | "name" | "tools" | "latency"`)

Zero secret leakage rules:
- Never place tokens, cookies, API keys, or DSN passwords in URLs, query strings, `darkmatter://mcp/connect?...` deep links, `localStorage`, exported logs, or console output.
- All DOM insertion escapes untrusted strings (no raw `innerHTML` with server-returned tool names, descriptions, or JSON payloads).
