# Darkmatter Plugins: 1:1 Parity & Real Working Runtime Spec

Status: Design spec (read-only audit, 2026-12-29)
Owner: `design-plugins-1to1`
Target consumers: `plugins-runtime-fr`, `file-marketplace`

Audited sources:
- `parity/dom/live_rip/plugins.html` (487,967 bytes; first match `[data-testid='aux-pane-split'] > div:first-child` at offset `0..175544` holds the complete 11-section marketplace snapshot; offsets `175544..487967` repeat individual `[data-testid*='plugin']` and `[data-testid*='customization']` captures)
- `web/ui/mcp/plugins_marketplace.js` (1,918 lines, exports `window.CSGPluginsMarketplace`, `MARKETPLACE_SURFACE_ID = 29`)
- `src/orchestrator/csg_orch_daemon.c` (plugin routes at L17093-L17185, state store at L3577-L3836, skills/slash scanners at L3249-L3410)
- `web/ui/assets/plugins/catalog.json` (1 featured entry, 10 sections, 60 cards, 59 local icon files)
- `web/ui/settings/settings_append.css` (`.csg-switch` at L368-L401)
- `web/ui/dusk/dusk_runtime.js` & `web/ui/dusk/guest_vfs.js` (VFS API verification)

All UI copy in Darkmatter uses Darkmatter branding. References to the upstream
live rip appear only to document exact DOM geometry, classes, and legacy strings
that must be rebranded.

---

## 1. Gap Inventory: `plugins_marketplace.js` vs `parity/dom/live_rip/plugins.html`

### 1.1 Shell & Layout Container

| Area | `parity/dom/live_rip/plugins.html` | `web/ui/mcp/plugins_marketplace.js` | Gap / Action |
|---|---|---|---|
| Scroll container | `div.flex-1.overflow-y-auto.min-h-0.[scrollbar-gutter:stable]` | `div.flex-1.min-h-0.min-w-0.overflow-y-auto.custom-scrollbar.flex.flex-col.bg-background` (L1562) | Add `[scrollbar-gutter:stable]` to prevent horizontal shift when switching tabs or filtering. |
| Sticky header | `div.sticky.top-0.z-20.bg-background` > `w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4` | Matches class stack (L522-L523). | Keep exact match. |
| Body container | `w-full max-w-4xl mx-auto px-4 sm:px-8 pt-2 pb-6` > `div.flex.flex-col.gap-4[data-testid="customizations-marketplace"]` > `div.flex.flex-col.gap-10` | `w-full max-w-4xl mx-auto px-4 sm:px-8 pb-20 flex flex-col gap-6` (L1570). Missing `pt-2`, missing `data-testid="customizations-marketplace"`, gap is `gap-6` (24px) instead of `gap-10` (40px). | Restore `pt-2`, `data-testid="customizations-marketplace"`, and `gap-10` between shelves. Keep `pb-20` on scroll bottom if footer sits above shell dock; otherwise `pb-6`. |
| Titlebar heading | `h1.text-xl.font-medium.text-foreground.select-none.sm:px-3.m-0` (`Plugins`) | Inline override `style="font-size:18px;font-weight:450;line-height:28px;"` (L525). | Remove hardcoded inline font override so Tailwind theme tokens (`text-xl font-medium`) govern parity in both light and dark themes. |
| Titlebar slot | Live rip wraps body in `div[data-main-content-body="true"]` below 40px `data-main-content-header="true"`. | Mounted inside shell aux pane via `shell_hydrate.js` (`L9339`, `L11520`). | Leave shell chrome to `shell_hydrate.js`; never render a duplicate sidebar. |

### 1.2 Tabs: Browse / Installed / Updates & Header Actions

| Area | `parity/dom/live_rip/plugins.html` | `web/ui/mcp/plugins_marketplace.js` | Gap / Action |
|---|---|---|---|
| Tab nav container | `<nav aria-label="Plugins views" class="agy-pill inline-flex items-center h-8 rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none" data-testid="plugins-tabs">` | Uses `rounded-full` and `style="border-radius:9999px;"` (L527). | Match live rip `rounded-lg` (`8px`) on `<nav>` and `rounded-md` (`6px`) on tab links (`px-2`, not `px-2.5`). |
| Browse & Installed tabs | `plugins-tab-browse` ("Marketplace", `href="/customizations"`) and `plugins-tab-installed` ("Installed", `href="/customizations/installed"`). Active tab has `aria-current="page" data-status="active" bg-secondary text-foreground active`. | Present with `href="/plugins"` and `href="/plugins/installed"`, inline `font-size:14px;font-weight:350;line-height:20px;`. | Keep `/plugins` routes and `data-testid` anchors. Remove inline `border-radius:9999px` override. |
| Updates tab (Darkmatter extension) | Not present in `live_rip/plugins.html` (`Update` count = 0). | Not present in `plugins_marketplace.js`. | Add 3rd tab `data-testid="plugins-tab-updates"` ("Updates", `href="/plugins/updates"`) inside `[data-testid="plugins-tabs"]` with an inline numeric count pill (`data-testid="plugins-updates-badge"`) shown when `updatesCount > 0`. Hide/suppress count when `0`. |
| Add Custom trigger (Darkmatter extension) | Not present in `live_rip/plugins.html` (`Custom` count = 0). | Not present in `plugins_marketplace.js`. | Add button `data-testid="plugins-add-custom-button"` ("Add Custom") in the header action cluster beside `<nav data-testid="plugins-tabs">` (`h-8 px-2.5 rounded-lg bg-secondary text-foreground hover:bg-secondary/80`), opening the Custom Plugin Install modal (Section 3). |

### 1.3 Search & Filter Bar

| Area | `parity/dom/live_rip/plugins.html` | `web/ui/mcp/plugins_marketplace.js` | Gap / Action |
|---|---|---|---|
| Search field | `div.agy-field.focus-within-ring.relative.flex.items-center.h-8.grow.rounded-lg.bg-muted.border.border-border.transition-colors` with `SEARCH_SVG_16` (`left-2 text-muted-foreground`) and `input[type="text"][placeholder="Search plugins..."][data-testid="customizations-search"]`. | Matches classes and SVG, but adds inline `background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);` and `style="height:30px;font-size:14px;font-weight:350;"` (L542-L546). | Drop dark-only inline rgba overrides so light/dark CSS vars (`bg-muted`, `border-border`) apply cleanly. |
| Search caret & IME | Controlled input preserving focus across typing. | `render(preserveSearchCaret)` (L1544-L1587) replaces `container.innerHTML` on every keystroke and restores caret manually. | Update only the results body container (`[data-testid="customizations-results"]`) on search input instead of rewriting the sticky header `<input>`, preserving IME composition and focus natively. |
| Filter button | `button.agy-button.agy-button-custom...agy-pill.h-8.w-8.shrink-0.flex.items-center.justify-center.rounded-lg[data-testid="marketplace-filter-button"][aria-label="Filter plugins"][aria-haspopup="menu"]` with `FILTER_SVG_16`. | Uses `rounded-full` and inline `border-radius:9999px;background-color:rgba(255,255,255,0.043);` (L549). | Match `rounded-lg` and token background (`bg-muted border border-border`). |
| Filter menu categories | 10 shelves in marketplace. | `filterItems` (L489-L496) only lists `all` + 5 categories (`google-workspace`, `build-with-google`, `developer-tools`, `cloud-hosting-deployment`, `business`). Missing 5 shelves. | Populate all 10 categories plus `"custom"` ("Custom Plugins") and `"installed-only"` / `"needs-auth"` status toggles. |

### 1.4 Featured Spotlight Hero Carousel

| Area | `parity/dom/live_rip/plugins.html` | `web/ui/mcp/plugins_marketplace.js` | Gap / Action |
|---|---|---|---|
| Host & geometry | `section.agy-spotlight-host[aria-label="Featured"][data-testid="featured-carousel"][data-picked="false"]`. `.agy-spotlight-card` is `flex-col rounded-[24px]`, stage `176px` mobile; `@container agy-spotlight (min-width: 580px)` switches to `flex-row h-[248px]`, panel `clamp(268px, 42.1cqw, 350px)`. | Matches container query, `248px` height, `24px` radius, `4000ms` progress ring, and sway keyframes. | Keep container query geometry. |
| Background gradient | Dual theme layers: light (`dark:hidden`, `rgb(243, 245, 252)` with soft blue radials) and dark (`hidden dark:block`, `rgb(17, 22, 40)` with blue radials). | Renders dark layer only (L461), omits light-mode gradient layer. | Restore both light and dark gradient layers so light theme does not render a dark navy block. |
| Tile coordinates & icons | 6 tiles: `Firebase` (12%,35%,0deg), `Notion` (27%,66%,3deg), `Context7` (42%,32%,-2deg), `Linear` (58%,64%,4deg), `Dynatrace` (73%,34%,-3deg), `Stripe` (88%,63%,2deg). | `FEATURED_MEMBERS` (L161-L234) alters `Linear`/`Stripe` rotations (`2deg`/`3deg` vs `4deg`/`2deg`) and maps 4 icons to WRONG bundled assets (`notion` -> `google-docs`, `context7` -> `chrome-devtools`, `linear` -> `blender`, `dynatrace` -> `google-drive`) because only `firebase-4e2c1dfed0.svg` and `stripe-f9bdc72d25.svg` exist in `web/ui/assets/plugins/`. | Either bundle the 4 real SVG assets in `web/ui/assets/plugins/` (preferred) or fall back cleanly to the monogram tile glyph rather than displaying another vendor's logo. Fix rotations to match live rip (`4deg`, `2deg`). |
| Panel crossfade & a11y | Uses `opacity` + `visibility` transition (`140ms ease-in` out, `200ms ease-out 140ms` in) in `col-start-1 row-start-1`. Pairs tile `id` / `aria-controls` with panel `id` / `aria-labelledby`. | Uses `display: none` / `display: flex` (no fade, L246-L247), omits `id`, `aria-controls`, and `aria-labelledby`, and adds inline `font-size:20px` on `h3` instead of `text-2xl`. | Restore `opacity`/`visibility` crossfade, `aria-controls`/`aria-labelledby` IDs, and `text-2xl` class. |
| Active `data-testid` bug | Active panel carries `featured-carousel-eyebrow`, `featured-carousel-headline`, `featured-carousel-description`, `featured-carousel-actions`, `featured-carousel-primary-action`. | Only emitted on initial active panel during SSR string build (L407-L445). `selectFeaturedIndex()` (L655-L702) never moves those `data-testid` attributes to the newly selected panel, so queries read the stale first slide after clicking another tile. | Move the 5 `featured-carousel-*` `data-testid` attributes to the active panel inside `selectFeaturedIndex()`. |
| Description branding | `Notion` and `Linear` descriptions say `"Antigravity"`. | Already cleaned to `"workspace"` / `"editor"` in `plugins_marketplace.js`. | Keep Darkmatter-clean copy; verify no `"Antigravity"` leaks from `catalog.json` (Section 1.8). |
| Skeleton shimmer | Tiles 1..5 carry `skeleton-shimmer` while image loads, fading out `opacity-0` -> `opacity-100` on load. | Omitted (`decoding="sync" loading="eager"`). | Add `skeleton-shimmer` class removed on `img.onload` (with immediate reveal when cached/`img.complete`). |

### 1.5 Category Shelves (10 Shelves, 60 Cards)

Live rip has 10 category shelves below `Featured`, each with `h2.text-lg.font-medium.text-foreground` + `p.text-sm.text-muted-foreground` inside `div.flex.flex-col.gap-1.px-3`, and a `grid gap-2 grid-cols-1 sm:grid-cols-2` of 6 cards:

1. `Google Workspace` (6): Google Docs, Google Sheets, Google Slides, Google Drive (installed), Google Calendar, Gmail
2. `Build with Google` (6): Gemini API (installed), Chrome DevTools, Android CLI, Firebase (installed), Google Darkmatter SDK (rebranded from `Google Antigravity SDK`), Google Developer Knowledge
3. `Design, Creative & Media` (6): Blender, Canva, Figma, invideo, Kling AI, Mobbin
4. `Robotics & Hardware Engineering` (6): Robotics Overview, CAD and Simulation, Robotics Planning & Control, Robotics Simulation (MuJoCo), Human-Robot Interaction, Robotics Hardware Design
5. `Science` (6): Science Overview, Scientific Literature, Structural Biology, Genomics, Chemistry, Mass Spectrometry
6. `Productivity & Project Management` (6): Any.do, Atlassian Teamwork Graph CLI, ClickUp, Docusign, Dropbox, Granola
7. `Cloud Hosting & Deployment` (6): Cloudflare, Netlify, Railway, Spacefast, Vercel, Wix
8. `Developer Tools` (6): Arize AX, Auth0, Base44, Better Stack, Browserbase, Clerk
9. `Business` (6): Bigin, Databricks, Intercom, Levels.fyi, Semrush, Stripe
10. `More Plugins` (6): GitHub, Boost, Deep Review, Looker, Harvey, n8n

Gaps in `plugins_marketplace.js`:
- `buildFallbackCatalog()` (L962-L1060) includes only 2 sections and 11 cards (missing `Google Darkmatter SDK` and all 8 other shelves). If `/assets/plugins/catalog.json` is unavailable or slow, 49 cards disappear.
- Shelf header uses `text-base` and `text-xs` (L1514-L1517) instead of live rip `text-lg` (`18px`) and `text-sm` (`14px`), and grid uses `gap-3` (`12px`) instead of `gap-2` (`8px`).
- Section `div` uses `px-3 flex flex-col gap-0.5` instead of `gap-1`.

### 1.6 Plugin Cards, Action Controls & Badges

| Area | `parity/dom/live_rip/plugins.html` | `web/ui/mcp/plugins_marketplace.js` | Gap / Action |
|---|---|---|---|
| Card container | `div.agy-card.relative.isolate.rounded-xl.hover:bg-muted/70.transition-colors[data-testid="customization-card"][data-card-name="..."]` with inner `div.flex.items-center.gap-3.p-3.min-h-[72px]`. | Adds `.csg-mkt-card` (`padding:16px 18px; border:1px solid ...; background: color(srgb 0.0784 0.0784 0.0941 / 0.66)`) (L254, L582). | Match `p-3` (`12px`) inner padding, `min-h-[72px]`, and borderless hover-tinted `.agy-card` (`hover:bg-muted/70`) or subtle theme-token surface. |
| Description text | Single-line `div.text-sm.text-muted-foreground.truncate`, text block has `pr-4`. | Two-line clamp `.csg-mkt-card-desc` (`12px`, `line-clamp:2`) with `pr-2` (L256, L587). | Match single-line `text-sm text-muted-foreground truncate` with `pr-4`. Full description appears on `title` tooltip and Detail view. |
| Icon slot | `48x48` (`w-12 h-12 rounded-xl`), `skeleton-shimmer` while loading. | `48x48`, no shimmer; `deep-review` has `icon: null` in `catalog.json` (renders `FALLBACK_ICON_SVG`). | Add `skeleton-shimmer` (removed on load) and keep `FALLBACK_ICON_SVG` for null/untrusted icons. |
| Uninstalled / Installed right action | Uninstalled: `button.agy-button.agy-button-icon.h-6.w-6` with `PLUS_SVG_22` (`aria-label="Install <name>"`). Installed: `MORE_VERT_SVG_22` (`aria-label="More actions for <name>"`). | Matches icons and labels (L610-L624). | Keep. Add `"Update"` menu item inside `renderCardActionMenu()` when `updateAvailable === true`. |
| Status badges | `customization-card` badge row uses `flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0` for inline badges (`Built-in`, `Update`, `Disabled`, `Auth required`, `Custom`). | Title row exists (L588) but renders zero badges on marketplace cards. | Render compact inline pill badges (`rounded-md px-1.5 py-0.5 text-[11px] font-medium`) using `data-testid`s: `customization-builtin-badge`, `customization-custom-badge`, `customization-update-badge`, `customization-disabled-badge`, `customization-auth-badge`. |

### 1.7 Icons & SVG Inventory

Live rip header + body uses 5 distinct Material Symbols (`viewBox="0 -960 960 960"`):
- `PLUS_SVG_22` (57x uninstalled card `+` actions) and `PLUS_SVG_16` (6x featured `Add` buttons)
- `MORE_VERT_SVG_22` (3x installed card kebabs: Google Drive, Gemini API, Firebase)
- `SEARCH_SVG_16` (1x search input)
- `FILTER_SVG_16` (1x filter button)
- `13x13` plus icon (7x outside marketplace panel, e.g. sidebar)

All 4 marketplace SVGs are already present verbatim in `plugins_marketplace.js` (L99-L115). New icons needed for Detail/Custom modal (back arrow, shield/permissions, terminal/slash, key/auth, update arrow, trash/uninstall, upload/json, check/warning) must use the same `viewBox="0 -960 960 960"` inline SVG style with `fill="currentColor" aria-hidden="true"`. Replace `&larr;` in `renderDetailView()` (L1294) with a proper `16x16` back-arrow SVG.

### 1.8 Footer & Catalog Hygiene

| Area | `parity/dom/live_rip/plugins.html` | Current Repo | Gap / Action |
|---|---|---|---|
| Footer DOM | `<footer aria-label="Marketplace notice" data-testid="marketplace-footer" class="mt-4 border-t border-border/60 pt-5 px-3"><p data-testid="third-party-tools-disclaimer" class="m-0 text-sm text-muted-foreground leading-relaxed">...</p></footer>` | `renderPluginsFooter()` (L628-L636) matches structure and links `https://policies.google.com/privacy`. | Replace upstream `"Google does not control..."` copy if policy requires Darkmatter-specific disclaimer, or preserve exact notice with Darkmatter naming (currently says `"your Darkmatter instance"`). |
| `catalog.json` non-ASCII & branding | Raw upstream dump. | Lines 172 and 275 contain non-ASCII em-dashes; `"Google Antigravity SDK"` and `"Connect Antigravity to your ..."` appear in descriptions. | Normalize `catalog.json` descriptions to plain ASCII and rewrite `"Antigravity"` to `"Darkmatter"` in display copy when rendering (and clean source JSON in `file-marketplace`). |

### 1.9 Backend Gaps (`src/orchestrator/csg_orch_daemon.c`)

1. `POST /api/plugins/install` (L17118-L17145) only saves `id`, `displayName`, `description`, `installed=true`, `enabled=true`. It ignores and discards `version`, `skills`, `rules`, `slashCommands`, `mcpServers`, `permissions`, `auth`, and `source`, and writes no `plugin.json` or component files to disk.
2. `POST /api/plugins/uninstall` (L17146-L17165) keeps the slot marked `used = true` with `installed = false` inside fixed `g_plugin_states[64]`. After 64 distinct plugin IDs, installs return HTTP `507 plugin_state_full`. Reclaim uninstalled override slots for non-disk/custom plugins, and delete their custom plugin directory on disk.
3. `render_skills_json()` (L3249-L3269) and `render_slash_commands_json()` (L3384-L3396) scan `/home/dev/.gemini/config/plugins/<plugin>/skills/` without checking `g_plugin_states` `installed` / `enabled`. Toggling a plugin off or uninstalling it leaves its skills and slash commands active in API responses.
4. `render_plugins_json()` (L3798-L3836) omits `skills`, `rules`, `slashCommands`, `mcpServers`, `permissions`, `auth`, `source`, `updateAvailable`, `latestVersion`, and `homepage`.
5. `load_plugin_states()` (L3644-L3676) uses naive `strstr(p, "\"id\":\"")` + `strchr(p, '}')` scanning, which breaks on whitespace after colons or nested JSON objects.
6. `is_safe_plugin_id()` (L3610-L3621) permits leading `.` / `-` and uppercase `A-Z` (Section 5.1).
7. Hardcoded legacy branding/paths: `/home/dev/.gemini/antigravity/builtin/plugins` (L3809), `"Inspect or manage installed Antigravity plugins"` (L3368), and `"source":"antigravity"` (L3377). Support `CSG_PLUGINS_DIR` / `~/.darkmatter/plugins` ahead of legacy fallback dirs.

---

## 2. Complete Plugin Detail View Specification

Route: `#plugins/<id>` (hash) / `/plugins/<id>` (history), rendered inside the main scroll pane under the sticky back-navigation bar. Back button (`data-testid="plugin-detail-back"`) returns to the previous tab (`Marketplace`, `Installed`, or `Updates`).

### 2.1 Header Banner

- Left cluster:
  - Icon tile (`56x56` rounded-2xl `bg-card border border-border`, `skeleton-shimmer` while loading, `FALLBACK_ICON_SVG` on null/error).
  - Title (`h2.text-xl.font-medium.text-foreground`) + inline badges: source (`Official` | `Built-in` | `Custom`), version (`v1.2.0`), status (`Enabled` | `Disabled` | `Not installed`), and `Update available` pill when `latestVersion` > `version`.
  - Meta row (`text-xs text-muted-foreground`): category label, author/publisher, `id` monospace chip, and last updated date (ISO `YYYY-MM-DD`).
- Right action cluster (`flex items-center gap-2 flex-wrap`):
  - **Not installed**: Primary `Install` button (`data-testid="plugin-detail-install"`).
  - **Installed**:
    - **Enable/Disable toggle**: Uses the existing `.csg-switch` / `.csg-switch-thumb` component (`web/ui/settings/settings_append.css:368-401`):
      ```html
      <label class="inline-flex items-center gap-2 cursor-pointer select-none">
        <span class="text-xs text-muted-foreground" data-testid="plugin-detail-switch-label">Enabled</span>
        <button type="button" role="switch" aria-checked="true"
                aria-label="Enable <Plugin Name>"
                class="csg-switch" data-testid="plugin-detail-toggle"
                data-plugin-id="<id>">
          <span class="csg-switch-thumb"></span>
        </button>
      </label>
      ```
      Built-in plugins flagged `locked: true` disable the switch with tooltip `"Required by Darkmatter"`.
    - **Update button** (`data-testid="plugin-detail-update"`): Shown only when `updateAvailable === true`. Label: `Update to v<latestVersion>`. Displays spinner/disabled state while applying; if the new version introduces elevated permission scopes not yet approved, opens the Permission Approval dialog (Section 5.4) before finalizing.
    - **Uninstall button** (`data-testid="plugin-detail-uninstall"`): Secondary destructive text button (`text-destructive hover:bg-destructive/10`). Hidden for `locked: true` built-ins. Opens the Uninstall Confirmation dialog (Section 2.4).

### 2.2 Detail Section Tabs

Horizontal underline/pill tablist (`role="tablist"`, `data-testid="plugin-detail-tabs"`) with 6 tabs. Empty tabs remain visible with a muted `(0)` count and an honest empty state (never hidden with placeholder stubs).

1. **Overview** (`data-testid="plugin-detail-tab-overview"`):
   - Full plugin description rendered as safe plain text / sanitized Markdown subset (paragraphs, inline code, bullet lists, `https://` links with `rel="noopener noreferrer"`).
   - Capability summary grid (4 compact metric cards): Skills count, Slash Commands count, MCP Servers count, Permissions count.
   - Metadata table: Plugin ID, Version, Source (`catalog` | `builtin` | `custom-json` | `custom-url` | `custom-vfs`), Storage location (`/home/user/.darkmatter/plugins/<id>/` or backend state path), License, Homepage/Docs link (`https://` only), and Checksum/SHA-256 (if provided by manifest).
   - Active runtime state banner if installed and disabled: `"This plugin is installed but disabled. Its skills, rules, slash commands, and MCP servers are inactive."`
2. **Skills** (`data-testid="plugin-detail-tab-skills"`):
   - Lists each skill from `manifest.skills[]`: skill ID, title, description, trigger hint, and file path (`skills/<name>/SKILL.md`).
   - Expandable read-only preview of `SKILL.md` body rendered as escaped `<pre>` text (never HTML-injected).
   - Shows active badge (`Active` when plugin installed+enabled, `Inactive` otherwise).
   - Empty state: `"This plugin does not register any skills."`
3. **Slash Commands** (`data-testid="plugin-detail-tab-commands"`):
   - Lists each command from `manifest.slashCommands[]`: monospace `/<command>` chip, description, optional argument signature (`[args]`), and target skill/action binding.
   - Action button `"Copy /<command>"` (writes `/<command>` to clipboard).
   - Active/Inactive badge synchronized with plugin enable state.
   - Empty state: `"This plugin does not register any slash commands."`
4. **MCP Servers** (`data-testid="plugin-detail-tab-mcp"`):
   - Lists each server from `manifest.mcpServers[]`: server ID, display name, transport pill (`streamable-http` | `sse` | `stdio`), endpoint URL (or redacted command args for `stdio`, never secret env values), tool count (when connected/probed), and connection status dot (`connected` | `disconnected` | `auth-required` | `disabled`).
   - Quick action `"Open in MCP Hub"` (`href="#mcp/<serverId>"`) linking to the MCP Hub drawer.
   - Note: `stdio` entries require local `darkmatter-daemon` and display a clear inline warning if unavailable.
   - Empty state: `"This plugin does not declare any MCP servers."`
5. **Permissions** (`data-testid="plugin-detail-tab-permissions"`):
   - Lists each scope from `manifest.permissions[]` grouped by risk level (`standard` vs `elevated`):
     - Scope identifier (e.g. `fs.read`, `fs.write`, `network.https`, `mcp.connect`, `shell.exec`, `secrets.read`, `browser.drive`, `account.oauth`).
     - Plain-language justification from manifest (`reason`), clamped to 240 chars.
     - Risk badge (`Standard` muted vs `Elevated` warning accent).
     - Grant state (`Granted` | `Prompt on use` | `Denied` | `Pending review`).
   - For installed plugins, includes a `"Reset approvals"` button that clears cached per-plugin grants and re-prompts on next activation.
   - Empty state: `"This plugin requests no special permissions."`
6. **Auth / Sign-in** (`data-testid="plugin-detail-tab-auth"`):
   - Driven by `manifest.auth`:
     - `type: "none"`: `"No authentication required."`
     - `type: "oauth"`: Provider name, required scopes list, account status (`Connected` / `Sign in required`), and `Connect account` / `Disconnect` button. Never stores tokens in URL or DOM; uses backend cookie/daemon vault.
     - `type: "api-key"`: Masked secret input (`type="password" autocomplete="off"`), env key name (e.g. `SERVICE_API_KEY`), `Save key` / `Clear key` buttons. Value is write-only in UI (only `configured: true/false` and last-4 hint shown after save). Never written to `localStorage` in plaintext in static mode: static web displays `"API key storage requires darkmatter-daemon or backend session."`
     - `type: "daemon-chain"`: Indicates enrollment with `darkmatter-daemon` Sync Chain (`dm1.*` bearer), with status pill and link to Settings -> Sync.

### 2.3 Update Flow

- Triggered from `plugin-detail-update`, the card kebab menu (`Update`), or the `Updates` tab (`Update` / `Update all`).
- Compares semver `latestVersion` > installed `version` (strict `MAJOR.MINOR.PATCH` parser; pre-release suffixes rejected unless explicitly matched).
- Shows changelog summary (if present in catalog/manifest) and diff of newly added permissions, skills, slash commands, rules, and MCP servers.
- If new manifest adds any `elevated` permission not already granted, halts and opens the Permission Approval dialog (Section 5.4) before committing.
- On success: persists updated manifest + version, preserves user's `enabled` state and existing granted permissions, emits `csg:plugins-changed` with `action: "update"`.

### 2.4 Uninstall Confirmation Dialog

Triggered by any `Uninstall` action (Detail view, Installed card button, or Marketplace card kebab menu). Uses `<div role="alertdialog" aria-modal="true" data-testid="plugin-uninstall-dialog">`:

- Title: `"Uninstall <Plugin Name>?"`
- Body: Lists concrete teardown impact:
  - `"Removes <id> v<version> from your installed plugins."`
  - Count of active skills, rules, slash commands, and MCP servers that will be deactivated immediately.
  - Checkbox (unchecked by default, visible only for `custom-*` plugins): `"Also delete local files in /home/user/.darkmatter/plugins/<id>/"` (for backend mode, removes custom plugin dir and clears state).
- Actions:
  - `Cancel` (`data-testid="plugin-uninstall-cancel"`, default focus)
  - `Uninstall` (`data-testid="plugin-uninstall-confirm"`, destructive primary style)
- Keyboard: `Escape` cancels; `Enter` only submits when focus is on the confirm button; focus trap cycles inside dialog and restores to trigger on close.

---

## 3. Custom Plugin Install Modal

Opened from header button `data-testid="plugins-add-custom-button"` ("Add Custom") or slash command `/plugin install`. Modal container: `<div role="dialog" aria-modal="true" data-testid="custom-plugin-modal">`.

### 3.1 Three Input Tabs

1. **Paste Manifest JSON** (`data-testid="custom-plugin-tab-json"`):
   - Monospace `<textarea>` with placeholder template showing minimal valid manifest.
   - `"Validate & Preview"` button parses JSON (`JSON.parse`), checks byte limit (<= 256 KiB), and runs strict schema validation (Section 3.2).
2. **Fetch HTTPS Manifest URL** (`data-testid="custom-plugin-tab-url"`):
   - Text input (`type="url"`, placeholder `https://example.com/darkmatter-plugin.json`).
   - Enforces `https://` scheme strictly (rejects `http://`, `file://`, `javascript:`, `data:`, embedded credentials `user:pass@`, and private/link-local/loopback IP literals `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`).
   - Fetch uses `AbortController` timeout (10s), `redirect: "error"` (prevents HTTPS -> HTTP or SSRF redirect bypass), checks `content-length` <= 256 KiB, and reads text safely via stream byte cap.
   - Displays CORS/network error clearly if remote origin blocks browser fetch.
3. **Import Local Folder / VFS Path** (`data-testid="custom-plugin-tab-local"`):
   - Two controls:
     - **VFS path input** (e.g. `/home/user/.darkmatter/plugins/my-plugin/plugin.json` or folder `/home/user/.darkmatter/plugins/my-plugin/`), read via `CSGPluginRuntime`'s VFS adapter (`readFile` / `readdir`), rejecting `..` traversal and symlinks escaping the allowed root.
     - **Browser folder picker** (`<input type="file" webkitdirectory multiple>`): locates `plugin.json` at depth 0, reads referenced `skills/*/SKILL.md` and `rules/*.md` text files only (ignores binaries/executables; caps total import at 2 MiB and 32 files).

### 3.2 Canonical Plugin Manifest Schema (`manifestVersion: 1`)

Strict validator (`validatePluginManifest(raw)`): rejects unknown top-level keys, wrong types, oversized strings, unsafe IDs, and non-HTTPS URLs. Returns `{ ok: boolean, errors: Array<{ field, message }>, manifest: NormalizedManifest | null }`.

Required fields:
- `id`: string, regex `/^[a-z0-9][a-z0-9_-]{1,59}$/` (lowercase ASCII, starts alphanumeric, max 60 chars, no dots, no `..`, no reserved names: `__proto__`, `constructor`, `prototype`, `builtin`, `all`, `default`).
- `name` (or `displayName` alias normalized to `name`): string, 1..80 chars, printable ASCII (no control chars).
- `version`: string, strict semver `/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/`.
- `description`: string, 1..500 chars.

Optional fields:
- `manifestVersion`: integer, must be `1` (defaults to `1` if omitted).
- `author`: string, 0..80 chars.
- `category`: enum matching the 10 marketplace shelf slugs or `"custom"` (defaults to `"custom"`).
- `icon`: string, either relative local path inside plugin bundle (`/assets/plugins/...` or `assets/<file>.{svg,png}` with no `..`) or `https://` URL (no `data:image/svg+xml`, no `javascript:`).
- `homepage`: string, `https://` URL only.
- `skills`: array (max 24 items) of `{ id, name, description, content?, path? }`. `id` matches plugin ID regex; `content` <= 64 KiB plain text.
- `rules`: array (max 16 items) of `{ id, title, content, scope?: "global" | "workspace" }`. `content` <= 32 KiB plain text.
- `slashCommands`: array (max 24 items) of `{ command, description, argsHint?, skillId? }`. `command` matches `/^[a-z][a-z0-9-]{0,31}$/` (no leading `/`, cannot collide with built-in commands unless flagged and confirmed).
- `mcpServers`: array (max 8 items) of:
  - Remote: `{ id, name, transport: "streamable-http" | "sse", url }` (`url` must be `https://`, or loopback `http://127.0.0.1` / `http://localhost` only when explicitly marked `localOnly: true`).
  - Local: `{ id, name, transport: "stdio", command, args?: string[], envKeys?: string[] }` (executable basename allowlist check in daemon, zero shell interpolation, `envKeys` names only, never secret values inside manifests).
- `permissions`: array (max 16 items) of `{ scope, reason?, risk?: "standard" | "elevated" }`. Scopes validated against known allowlist (Section 5.4).
- `auth`: `{ type: "none" | "oauth" | "api-key" | "daemon-chain", provider?, envKey?, scopes? }`.

### 3.3 Preview & Install Confirmation Step

Validation success transitions the modal to Step 2 (`data-testid="custom-plugin-preview"`):
- Renders icon, name, `id`, version, source badge (`Custom JSON` | `Custom URL` | `Local Import`), and author.
- Summary counts: `N skills`, `N rules`, `N slash commands`, `N MCP servers`, `N permissions`.
- Lists every declared slash command, MCP server URL/command, and permission scope with elevated-scope warning banner if any elevated scope is requested.
- Collision notice if `id` is already installed: shows `"Replace installed v<old> with v<new>"` or blocks if `id` belongs to a `builtin` plugin.
- Action bar: `Back` (returns to input preserving draft) and `Install Plugin` (disabled until user checks `"I trust this plugin source"` checkbox when source is custom JSON/URL/local or when elevated permissions exist).
- After install: closes modal, navigates to `#plugins/<id>` (or refreshes Installed tab), and fires `csg:plugins-changed`.

---

## 4. Runtime Lifecycle Contract: `window.CSGPluginRuntime`

New runtime module owned by `plugins-runtime-fr` (e.g. `web/ui/mcp/plugin_runtime.js`), loaded before or imported by `plugins_marketplace.js`. Frozen public API attached to `window.CSGPluginRuntime`.

### 4.1 Dual Persistence Architecture

The runtime detects backend availability once on `init()` (and retries on explicit `refresh()`):
- **Mode `"backend"`**: `GET /api/plugins` returns HTTP `200` with JSON `{ ok: true, plugins: [...] }`.
- **Mode `"static"`**: `fetch` is unavailable, returns `404`/`405`/`501`/`503`, fails network check, or `opts.mode === "static"` is forced.

Storage locations:
1. **Static web persistence**:
   - Index/state key: `localStorage["csg.plugins.installed.v1"]`
     ```json
     {
       "schemaVersion": 1,
       "updatedAt": "2026-12-29T00:00:00.000Z",
       "plugins": {
         "<id>": {
           "id": "<id>",
           "installed": true,
           "enabled": true,
           "source": "catalog",
           "version": "1.0.0",
           "installedAt": "2026-12-29T00:00:00.000Z",
           "updatedAt": "2026-12-29T00:00:00.000Z",
           "grantedScopes": ["network.https"],
           "manifestPath": "/home/user/.darkmatter/plugins/<id>/plugin.json",
           "manifest": { "...normalized manifest..." }
         }
       }
     }
     ```
   - Plugin bundle files in Dusk VFS at `/home/user/.darkmatter/plugins/<id>/`:
     - `plugin.json` (normalized manifest JSON)
     - `skills/<skillId>/SKILL.md` (when `content` present)
     - `rules/<ruleId>.md` (when `content` present)
   - Note on `window.CSGDusk.vfs` resolution: `web/ui/dusk/dusk_runtime.js:408-452` currently exports `createGuestVfs` and `createDuskRuntime` without mounting a singleton `.vfs` property on `window.CSGDusk`. The runtime adapter MUST resolve VFS in this order:
     1. `opts.vfs` (explicit injection for tests)
     2. `window.CSGDusk && window.CSGDusk.vfs` (if host runtime attached it)
     3. `await window.CSGDusk.createGuestVfs()` (lazy singleton cached inside `CSGPluginRuntime`, calling `mkdir({ recursive: true })`, `writeFile`, `readFile`, `readdir`, `rm`)
     4. In-memory fallback map only if neither `window.CSGDusk` nor `localStorage` is available (logs one warning).
2. **Live backend persistence** (same-origin, `credentials: "include"`):
   - `GET /api/plugins` -> `{ ok, plugins: [...], count }`
   - `POST /api/plugins/install` -> request `{ id, displayName, description, version?, manifest?, grantedScopes? }`; response `{ ok, id, installed, enabled, version? }`
   - `POST /api/plugins/toggle` -> request `{ id, enabled }`; response `{ ok, id, enabled, installed }`
   - `POST /api/plugins/uninstall` -> request `{ id, deleteFiles? }`; response `{ ok, id, installed: false, enabled: false }`
   - Note: Current `csg_orch_daemon.c` supports the 4 endpoints above. Extended fields (`manifest`, `version`, `grantedScopes`, `deleteFiles`) MUST be ignored gracefully by older daemon builds and mirrored into `localStorage["csg.plugins.installed.v1"]` / VFS as a client manifest cache until the backend stores full manifests on disk.
3. **Sync rule between dual stores**:
   - In `"backend"` mode, backend `installed`/`enabled` state is authoritative for plugin lifecycle; local VFS/cache merges rich manifest metadata (skills, rules, slashCommands, mcpServers, permissions) if the backend omits them.
   - In `"static"` mode, `localStorage["csg.plugins.installed.v1"]` + VFS is authoritative.
   - Every mutation (`install`, `uninstall`, `toggle`, `update`, `installCustom`) writes optimistically, rolls back cleanly on backend HTTP/network failure, and persists VFS writes atomically (`writeFile` of `plugin.json` last, `rm` on uninstall with `deleteFiles`).

### 4.2 Exact Public Methods (`window.CSGPluginRuntime`)

All mutating and I/O methods return Promises. Read-only snapshot getters (`getSlashCommands`, `getActiveSkills`, `getActiveRules`, `getActiveMcpServers`, `getPermissions`) are synchronous against the hydrated in-memory registry so composer slash-autocomplete and prompt assembly never block.

| Method | Signature | Behavior & Return Value |
|---|---|---|
| `listCatalog` | `listCatalog(opts?) -> Promise<CatalogData>` | Fetches/caches `/assets/plugins/catalog.json`, merges Darkmatter fallback catalog (all 10 shelves), applies branding/ASCII normalization. Supports `opts.forceRefresh`. |
| `listInstalled` | `listInstalled(opts?) -> Promise<PluginRecord[]>` | Returns all installed plugins (merged backend + localStorage/VFS cache), each containing `{ id, name, description, version, latestVersion, updateAvailable, icon, category, source, builtin, locked, installed, enabled, grantedScopes, manifest }`. |
| `install` | `install(pluginId, opts?) -> Promise<PluginRecord>` | Validates `pluginId`, resolves manifest from catalog (or `opts.manifest`), checks permission approval for elevated scopes, persists to backend + VFS + `localStorage`, activates components, emits `csg:plugins-changed` (`action: "install"`). |
| `uninstall` | `uninstall(pluginId, opts?) -> Promise<{ ok: boolean, id: string }>` | Refuses `locked: true` built-ins. Tears down active skills, rules, slash commands, and MCP server bindings immediately; updates backend; deletes `localStorage` entry; removes `/home/user/.darkmatter/plugins/<id>/` when `opts.deleteFiles` is true (or always for catalog cache cleanup); emits `csg:plugins-changed` (`action: "uninstall"`). |
| `toggle` | `toggle(pluginId, enabled?) -> Promise<PluginRecord>` | If `enabled` omitted, flips current boolean. Refuses disabling `locked: true` built-ins. Persists to backend + `localStorage`. On `false`, runs real-time teardown (Section 4.4); on `true`, runs activation. Emits `csg:plugins-changed` (`action: "toggle"`). |
| `update` | `update(pluginId, opts?) -> Promise<PluginRecord>` | Compares installed semver vs `opts.manifest.version` or catalog `latestVersion`. Prompts on newly added elevated scopes. Writes updated manifest to backend + VFS + `localStorage`, re-runs teardown + activation if enabled, emits `csg:plugins-changed` (`action: "update"`). |
| `installCustom` | `installCustom(input, opts?) -> Promise<PluginRecord>` | `input` is `{ type: "json", raw }`, `{ type: "url", url }`, or `{ type: "vfs", path }` / `{ type: "files", files }`. Runs `validatePluginManifest()`, rejects built-in ID collisions, checks elevated scope approval, writes `plugin.json` + skills/rules files to `/home/user/.darkmatter/plugins/<id>/`, persists metadata, activates, emits `csg:plugins-changed` (`action: "install-custom"`). |
| `getSlashCommands` | `getSlashCommands() -> SlashCommandEntry[]` | Synchronous. Returns only commands belonging to plugins where `installed === true && enabled === true`. Each item: `{ name: "/<cmd>", command, description, argsHint, skillId, pluginId, source: "plugin" }`. |
| `getActiveSkills` | `getActiveSkills() -> SkillEntry[]` | Synchronous. Returns only skills belonging to `installed && enabled` plugins. Each item: `{ id, name, description, content, path, pluginId }`. |
| `getActiveRules` | `getActiveRules() -> RuleEntry[]` | Synchronous. Returns only rules belonging to `installed && enabled` plugins. Each item: `{ id, title, content, scope, pluginId }`. |
| `getActiveMcpServers` | `getActiveMcpServers() -> McpServerBinding[]` | Synchronous. Returns only MCP server definitions belonging to `installed && enabled` plugins, tagged with `pluginId` and current `grantedScopes`. |
| `getPermissions` | `getPermissions(pluginId?) -> PermissionEntry[]` | Synchronous. If `pluginId` given, returns that plugin's declared + granted/denied scopes. If omitted, returns flattened list across all installed plugins. |

Helper exports (recommended on the same object): `validateManifest(raw)`, `ready()` (resolves after initial hydration), `getMode()` (`"backend" | "static"`).

### 4.3 Event Contract

Dispatched on `window` using `CustomEvent`:

1. **`csg:plugins-changed`**:
   ```js
   window.dispatchEvent(new CustomEvent("csg:plugins-changed", {
     detail: {
       action: "hydrate" | "install" | "install-custom" | "toggle" | "update" | "uninstall" | "permissions-reset",
       pluginId: "<id>" | null,
       enabled: true | false | null,
       mode: "backend" | "static",
       counts: {
         installed: 3,
         enabled: 2,
         updates: 1,
         skills: 5,
         rules: 2,
         slashCommands: 4,
         mcpServers: 2
       },
       timestamp: 1735430400000
     }
   }));
   ```
   Consumers:
   - Composer slash-command menu refreshes from `CSGPluginRuntime.getSlashCommands()`.
   - Agent prompt/context builder refreshes from `getActiveSkills()` and `getActiveRules()`.
   - MCP Hub reconciles plugin-owned server bindings from `getActiveMcpServers()`.
   - Plugins Marketplace UI updates card buttons, Installed list, Updates badge, and Detail view.

2. **`csg:plugin-route`**:
   ```js
   window.dispatchEvent(new CustomEvent("csg:plugin-route", {
     detail: {
       view: "browse" | "installed" | "updates" | "detail" | "custom-install",
       pluginId: "<id>" | null,
       detailTab: "overview" | "skills" | "commands" | "mcp" | "permissions" | "auth" | null,
       source: "ui" | "slash" | "deeplink" | "history"
     }
   }));
   ```
   Listeners (shell router + `plugins_marketplace.js`) switch tab/detail view cleanly without forcing a page reload.

### 4.4 Real-Time Activation & Teardown

When a plugin transitions:
- **Activation** (`install`, `installCustom`, `toggle(id, true)`, `update` while enabled):
  1. Register plugin skills into in-memory active skill map (keyed `<pluginId>:<skillId>`).
  2. Register plugin rules into in-memory active rule map (keyed `<pluginId>:<ruleId>`).
  3. Register plugin slash commands into active command map, rejecting collisions with built-in commands unless explicitly prefixed as `/<pluginId>:<command>`.
  4. Register plugin MCP server bindings with the MCP Hub (does not auto-connect `stdio` or `oauth` servers until authorized).
  5. Emit `csg:plugins-changed`.
- **Teardown** (`toggle(id, false)`, `uninstall`, pre-swap inside `update`):
  1. Delete all entries keyed by `<pluginId>` from active skills, active rules, and active slash commands maps.
  2. Detach/disconnect any live plugin-owned MCP server bindings registered by `<pluginId>` (abort pending requests, clear timers, keep standalone user-added MCP servers untouched).
  3. Close any open plugin detail action menus or stale confirmations referencing `<pluginId>`.
  4. For `uninstall`, clear `grantedScopes` and remove VFS directory when requested.
  5. Emit `csg:plugins-changed` so composer, MCP Hub, and marketplace immediately reflect removal.

No listener leaks: `CSGPluginRuntime` tracks one internal unsubscribe list per consumer and `plugins_marketplace.js` cleans up its `csg:plugins-changed` / `csg:plugin-route` listeners inside `controller.destroy()`.

---

## 5. Security Boundaries

### 5.1 Strict Plugin ID Allowlist

- Frontend & validator regex: `/^[a-z0-9][a-z0-9_-]{1,59}$/`
  - Lowercase ASCII letters, digits, hyphens, and underscores only.
  - Must start with `[a-z0-9]` (blocks dotfiles like `.hidden` and CLI-flag-like `-rf`).
  - Length 2..60 characters.
  - Rejects `.`, `..`, `/`, `\`, spaces, URL escapes, null bytes, and reserved JS keys (`__proto__`, `constructor`, `prototype`, `builtin`, `all`, `default`).
- Backend hardening (`src/orchestrator/csg_orch_daemon.c:3610`): tighten `is_safe_plugin_id()` to reject leading `.` or `-`, disallow uppercase collisions on case-insensitive filesystems, and forbid `..` and path separators before formatting any path under `plugins_state.json` or the plugins directory.
- VFS containment: normalize every target path and assert it strictly begins with `/home/user/.darkmatter/plugins/<validatedId>/` before reading, writing, or deleting.

### 5.2 Zero Code Execution & Zero `innerHTML` from Manifests

- Never call `eval()`, `new Function()`, `setTimeout(string)`, or dynamic `import()` on manifest content, URLs, or VFS files.
- Never interpolate untrusted manifest fields (`name`, `description`, `author`, `skill.content`, `rule.content`, `command.description`, `permission.reason`, `error.message`) into raw HTML without escaping, and prefer `document.createElement` + `textContent` / `setAttribute` for all manifest-derived DOM nodes in the Detail view and Custom Plugin preview modal.
- Markdown preview in Overview / Skills supports a tiny allowlisted renderer producing safe DOM nodes only (`p`, `ul`, `li`, `code`, `pre`, `strong`, `em`, `a` with `https://` href only + `rel="noopener noreferrer"`). Raw HTML tags in Markdown are rendered as literal text.
- Icon URLs reject `javascript:`, `data:`, `blob:`, `vbscript:`, and `http://` schemes. Local icons must resolve under `/assets/plugins/` or validated plugin bundle assets; SVG files from untrusted remote URLs are rendered exclusively inside `<img referrerpolicy="no-referrer">` (never inlined as `<svg>` DOM).

### 5.3 HTTPS-Only Remote URLs & SSRF Protection

- Remote manifest URLs (Custom Install modal) and remote plugin MCP endpoints (`streamable-http`, `sse`) must use `https://`.
- Exception: loopback `http://localhost` / `http://127.0.0.1` / `http://[::1]` allowed strictly for `localOnly: true` MCP servers running through local `darkmatter-daemon`.
- Reject URLs containing `userinfo` (`user:pass@host`).
- Custom manifest fetches enforce `redirect: "error"`, 10s timeout, `content-length` / streaming cap of 256 KiB, and block private/link-local/metadata IP ranges (`10.0.0.0/8`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`).
- Server-side fetching (if later added to `csg_orch_daemon.c`) must additionally resolve DNS before connect and reject private/loopback IPs to prevent DNS rebinding.

### 5.4 Permission Scope Allowlist & Elevated-Scope Prompt

Known permission scopes:

| Scope | Risk | Plain-language prompt |
|---|---|---|
| `workspace.read` | `standard` | Read files inside the active workspace. |
| `fs.read` | `standard` | Read files outside the active workspace. |
| `network.https` | `standard` | Make outbound HTTPS requests to plugin endpoints. |
| `mcp.connect` | `standard` | Register MCP server endpoints with the MCP Hub. |
| `workspace.write` | `elevated` | Create or modify files in the active workspace. |
| `fs.write` | `elevated` | Create, modify, or delete files on disk. |
| `shell.exec` | `elevated` | Execute local shell commands or `stdio` processes. |
| `secrets.read` | `elevated` | Access configured API keys or daemon credentials. |
| `browser.drive` | `elevated` | Control the integrated browser and read page content. |
| `account.oauth` | `elevated` | Connect to an external account via OAuth. |

Prompt rules:
- Unknown scopes are rejected during manifest validation (`unknown_permission_scope`).
- Any `install`, `installCustom`, or `update` that introduces an ungranted `elevated` scope opens `<div role="alertdialog" aria-modal="true" data-testid="plugin-permission-dialog">` listing each new elevated scope, its risk badge, and its `reason`.
- User must explicitly click `Allow & Install` (or `Allow & Update`). `Cancel` / `Escape` aborts without modifying state or persisting files.
- Secret values are never stored in `manifest`, `localStorage["csg.plugins.installed.v1"]`, or VFS `plugin.json`. `stdio` commands in `csg_orch_daemon.c` must execute via `execve` argv arrays without shell invocation.

---

## 6. Verification Checklist (for Implementers)

1. `node --check web/ui/mcp/plugins_marketplace.js` and `node --check web/ui/mcp/plugin_runtime.js` pass.
2. Static mode test: install, toggle off/on, update, uninstall, and custom JSON install persist across page reload via `localStorage["csg.plugins.installed.v1"]` and `/home/user/.darkmatter/plugins/<id>/`.
3. Backend mode test: `GET /api/plugins`, `POST /api/plugins/install`, `POST /api/plugins/toggle`, `POST /api/plugins/uninstall` stay synchronized; disabling or uninstalling removes the plugin's skills, rules, slash commands, and MCP bindings immediately.
4. Carousel test: clicking tile `0..5` moves `data-testid="featured-carousel-headline"` and `aria-selected="true"` to the clicked member and crossfades cleanly in both light and dark themes.
5. Security negative tests: reject IDs `../evil`, `.hidden`, `-flag`, `UPPER`, `__proto__`; reject `http://`, `file://`, `javascript:`, `data:image/svg+xml`, `https://127.0.0.1/x.json`, `https://user:pass@host/x.json`; confirm HTML/script payloads in manifest strings render as literal escaped text.
6. Pure ASCII check across all modified JS/CSS/JSON/MD files and zero `"Antigravity"` strings in Darkmatter UI copy.
