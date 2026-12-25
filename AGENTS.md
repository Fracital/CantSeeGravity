# CantSeeGravity agent workflow

This file defines the required workflow for building, verifying, and shipping CantSeeGravity (`/home/dev/src/cantseegravity`, remote `git@github.com:Fracital/CantSeeGravity.git`).

## Live Antigravity DOM rip workflow (zero invented UI)

Never invent HTML tags, custom pills, badges, wrappers, or CSS classes when real Antigravity markup exists.

### Live reference source on devbox

- Antigravity 2.43.1 Web UI runs at `http://127.0.0.1:36279` (served by the running `language_server` process, exposes `window.__APP_CONFIG__`).
- Do not restart the running Electron `antigravity-app` process to attach `--remote-debugging-port` while active sessions are open.
- Before running headless browsers or heavy builds, respect `lil xan` (`cc2d7e88-3b3b-467b-84ff-d5587c44944c`) resource caps via `agy-agents`: single headless browser instance, under 200MB RAM, under 50MB disk, and delete `/tmp/csg-*` temp profiles after dumping.

### Step 1: rip the real DOM first

Run the dumper against the live Antigravity Web UI with mods and the Christmas/Threads theme active, loading the target chat thread:

```bash
node parity/scripts/dump_live_ag_dom.mjs \
  --url http://127.0.0.1:36279 \
  --chat c83b9aa3-e36d-495d-989c-24b829f94229
```

Outputs live under `parity/dom/live_rip/<surface>.json` and `<surface>.html` (verbatim `outerHTML`, computed styles, class lists, `data-testid` attributes, bounding rects, and reference PNGs) for:

- `chat_thread`: user bubbles, assistant turns, `sidecar://` links (`Open the Swarm UI`), `conversation://` links, collapsible tool groups (`worked-for-collapsible`), Exploring shimmer (`animate-shimmer-text`), Copy/Retry icon actions, image/file attachments, stickers, code blocks, inline code, and queued messages with `Send all`
- `browser_tabstrip`: pinned-only `.agy-tab` elements, ages, close buttons, and active tab state
- `sidebar`: project rows, conversation rows (`conversation-row-sidebar` / `agy-sidebar-row`), relative ages, and Darcy Reed account footer
- `composer`: `#agent-input-box`, model picker, mode toggle, snow ridge, and attachment strip
- `aux_panel`: Overview, Subagents list, Files, Terminal, and Plugins
- `settings`: Settings dialog, all panes, Sync modal, QR modal, and controls
- `dropdowns_menus`: account popover, project/branch/SSH picker, and context menus

Fallback reference files when a surface is not yet in `parity/dom/live_rip/`:

- `parity/dom/live_dom.json`
- `parity/reverse/bundles/main.js`
- `parity/css/stylesheets/{compiled_tailwind,jetbox,live}.css`

### Step 2: port verbatim markup and Tailwind classes

- Copy the exact tag hierarchy, `data-testid` attributes, and Tailwind/Antigravity class names from `parity/dom/live_rip/`.
- Use the existing verbatim stylesheets (`compiled_tailwind.css`, `jetbox.css`, `live.css`) instead of writing custom CSS overrides.
- Do not add `bg-background` to `#agy-shell` (hides the WebGL Threads wallpaper behind the frosted sidebar).
- Do not add hardcoded `position: fixed` coordinates to Settings CSS; keep responsive flex layout.
- Do not add hardcoded placeholder tabs (such as `New Conversation`) to `#agy-browser-tabstrip`; it holds pinned conversations only.
- Do not intercept `Ctrl+R`, `Ctrl+Shift+R`, `Meta+R`, `F5`, `F12`, or `Ctrl+Shift+I` in browser mode.

### Step 3: automated DOM diff and C-vs-JS identity gates

Before shipping any UI change:

```bash
node parity/verify/verify_dom_diff.mjs \
  --ref parity/dom/live_rip \
  --url https://cantseegravity.int.eli.gift/?c=c83b9aa3-e36d-495d-989c-24b829f94229

node parity/verify/verify_cjs_identity.mjs
```

Required result: zero unexpected structural/class/style mismatches in `verify_dom_diff.mjs` and `43/43 identical, missing=0` in `verify_cjs_identity.mjs`.

### Step 4: Astro + SSR and instant desktop boot

- Web routes render SSR HTML via `web/astro/` (`output: "server"`), pre-populating pinned tabs, projects, conversations, models, and active chat turns into the first HTML byte plus `<script id="__CSG_SSR_STATE__" type="application/json">`.
- Initial HTML must never flash unpinned tabs or empty lists before hydration. Hydration attaches listeners to SSR nodes directly and reconciles strictly to pinned conversations.
- Native C11 desktop startup reads `~/.cache/cantseegravity/boot_snapshot.json` synchronously for instant first frame (target under 50ms), refreshes state asynchronously, and defers secondary modules (STOMP, QR WASM, secondary settings panes) until after first paint.

### Zero-leak SSR, cache, and credential isolation

- Every SSR HTML route (`/`, `/c/*`, `/?c=*`) and `/api/*` endpoint must emit:
  - `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`
  - `Pragma: no-cache`
  - `Expires: 0`
  - `Vary: Cookie, Authorization`
  - `Surrogate-Control: no-store`
  - `CDN-Cache-Control: no-store`
- Unauthenticated requests must never receive any user's pinned tabs, projects, conversations, transcripts, or account data in SSR HTML or `__CSG_SSR_STATE__`. They receive only a clean anonymous shell.
- Never serialize tokens, cookies, API keys, CSRF tokens, sync words, OAuth secrets, or private filesystem paths into SSR HTML, `__CSG_SSR_STATE__`, `sw.js` caches, or `boot_snapshot.json`.
- `sw.js` must never cache HTML navigations (`/`, `/c/*`, `/?c=*`) or `/api/*` responses. Cache static immutable assets only.
- Desktop `~/.cache/cantseegravity/boot_snapshot.json` must be written with mode `0600` (owner-only), contain zero credentials or tokens, and never be served over HTTP.
- Before every deploy, run unauthenticated `curl` checks against `/` and `/?c=<id>` to confirm `no-store` headers and zero leaked conversation titles, credentials, or tokens.

### Step 5: visual proof and continuous side-by-side review

Run side-by-side visual comparisons at every UI milestone (local preview before deploy and live URL after deploy):

```bash
node parity/scripts/side_by_side_review.mjs \
  --ref-url http://127.0.0.1:36279 \
  --live-url https://cantseegravity.int.eli.gift/ \
  --chat c83b9aa3-e36d-495d-989c-24b829f94229
```

Outputs stitched horizontal PNGs (left: real Antigravity `2.43.1`, right: CantSeeGravity) under `parity/screenshots/sbs/<surface>.png` plus `summary.json` for: `home`, `chat_thread`, `plugins`, `profile_dropdown`, `settings`, `aux_panel`, and `context_menu`.

Before reporting any UI or rendering task complete:

1. Visually inspect every affected `parity/screenshots/sbs/<surface>.png` with `read_file`.
2. Log any remaining pixel, typography, color, hover-state, or layout discrepancy in `docs/parity/ui-parity-ledger.md` before marking a surface `VERIFIED_LIVE`.
3. Confirm: pinned-only browser tabstrip with zero flash, hover-only `Ctrl+Shift+O` shortcut hint, unboxed red `Open the Swarm UI` link with Swarm icon, 4-icon response action bar, zero empty Copy ghost turns, `display: inline` warm gray code chips, `M`-badge file links, clean Plugins page and Darcy Reed profile dropdown matching Antigravity verbatim, and 0px left-edge drift against `#agent-input-box`.

## Repo and operational rules

- Never invoke `npm` or `npx`. Use `make`, `node`, `cargo`, `holywisp`, `holywisp-mcp`, or `vibebox` directly.
- Plain ASCII punctuation only in code, docs, comments, commit messages, and board posts (no em dashes, no en dashes, no curly quotes, no ellipsis characters).
- Verify locally before deploying or pushing: `make wasm && make lint && make test && make release`.
- Push only as `e9x` over `git@github.com:Fracital/CantSeeGravity.git` (never `github2`).
- Deploy via `holywisp-mcp` (`hw_deploy` + `hw_edge_reload`).
- Zero secrets or tokens in URLs, DOM, storage, or logs. Use `HttpOnly; Secure; SameSite=Strict` cookies.
- Keep commits small, SSH-signed as David Reed, with no AI attribution.
- Swarm board discipline: never post `@all`, and never name a parked worker in an unrelated board post.
