# CantSeeGravity UI parity verification ledger

Live reference source: Antigravity `2.43.1` Hub Web UI at `http://127.0.0.1:36279` (`parity/dom/live_rip/<surface>.{json,html}`).
Target live URL: `https://cantseegravity.int.eli.gift/` (viewport `1829x983`).
Diff tool: `node parity/verify/verify_dom_diff.mjs --max 40` (`parity/verify/dom_diff_report.json`).
C-vs-JS tool: `node parity/verify/verify_cjs_identity.mjs` (target `43/43 identical, missing=0`).

## Baseline totals (2026-12-25)

Closed-state initial baseline (`143` ref testids): `matched=36 missing=107 tag=1 cls=31 sty=36`.

True open-state totals on live `d395ade` (Wave 25 `dist/web/` live; `cantseegravity-ssr.service` on `edge` still awaiting `dist/server/` sync for `shell.html` + `HEAD /`):

- Surfaces: `9`
- Reference `data-testid` count: `172`
- Matched: `54` (`+14` vs `6ca90c7`, driven by `context_menus` `0/17 -> 17/17`)
- Missing: `118`
- Tag mismatches: `1`
- Class mismatches: `20` (`context_menus` `cls=0`, `header` `cls=0`, `tabstrip` `cls=0`)
- Style mismatches: `54`
- Open-state verification diagnostics: `chat_thread` (`?c=c83b9aa3-e36d-495d-989c-24b829f94229`, 40 testids), `aux_panel` (`auxOpen=true, panelVisible=true`, 50 testids), `settings` (`openedByCtrlComma=true` with focus inside `#aux-side-panel`, `activeTag=csg-settings-search`), `dropdowns` (`opened=[account,model,project,branch]`), `context_menus` (`method=contextmenu, hasPopup=true`, 71 testids).

## Surface status table

| Surface | Owner | Ref dump | Closed baseline (m/miss/tag/cls/sty) | Open-state current on `d395ade` (m/miss/tag/cls/sty) | Status | Commit | Verifier proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `chat_thread` | `@chat-runtime`, `@ui-chat` | `parity/dom/live_rip/chat_thread.{html,json}` | `5/16/0/4/5` (of `21`) | `7/47/0/3/7` (of `54`) | `IN_PROGRESS` | `d395ade` | live `?c=` opened (`40` testids); `chat_renderer.js` live; awaiting `dist/server/shell.html` sync |
| `sidebar` | `@ui-sidebar`, `@sidebar-port` | `parity/dom/live_rip/sidebar.{html,json}` | `7/9/1/6/7` (of `16`) | `7/10/1/6/7` (of `17`) | `IN_PROGRESS` | `d395ade` | `sidebar-navigation-items` `<nav>` vs `<div>`; awaiting `dist/server/shell.html` sync |
| `header` | `@ui-header`, `@ui-shell` | `parity/dom/live_rip/header.{html,json}` | `4/0/0/4/4` (of `4`) | `4/0/0/0/4` (of `4`) | `IN_PROGRESS` | `d395ade` | `cls=0`, `tag=0`; awaiting `dist/server/shell.html` sync for `first-paint.468476dc.css` |
| `tabstrip` | `@ui-chrome`, `@ui-shell` | `parity/dom/live_rip/tabstrip.{html,json}` | `1/0/0/1/1` (of `1`) | `1/0/0/0/1` (of `1`) | `IN_PROGRESS` | `d395ade` | `cls=0`, pinned-only `.agy-tab`, zero unpinned flash |
| `composer` | `@ui-composer`, `@ui-shell` | `parity/dom/live_rip/composer.{html,json}` | `5/16/0/4/5` (of `21`) | `5/14/0/4/5` (of `19`) | `IN_PROGRESS` | `d395ade` | `16` verbatim testids landed in `dist/server/src/lib/shell.html`; awaiting `cantseegravity-ssr.service` sync on `edge` |
| `aux_panel` | `@ui-terminal`, `@ui-shell` | `parity/dom/live_rip/aux_panel.{html,json}` | `13/16/0/11/13` (of `29`) | `12/14/0/6/12` (of `26`) | `IN_PROGRESS` | `d395ade` | `auxOpen=true, panelVisible=true` confirmed; awaiting `dist/server/shell.html` sync |
| `settings` | `@ui-settings` | `parity/dom/live_rip/settings.{html,json}` | `1/32/0/1/1` (of `33`) | `1/32/0/1/1` (of `33`) | `IN_PROGRESS` | `d395ade` | `openedByCtrlComma=true` (even with focus in `#aux-side-panel`); `32` real missing `data-testid="settings-*"` attrs live |
| `dropdowns` | `@ui-modelpop`, `@ui-dialogs` | `parity/dom/live_rip/dropdowns.{html,json}` | `0/1/0/0/0` (of `1`) | `0/1/0/0/0` (of `1`) | `IN_PROGRESS` | `d395ade` | all 4 triggers opened (`account,model,project,branch`); `settings-search-results` missing live |
| `context_menus` | `@ui-menus` | `parity/dom/live_rip/context_menus.{html,json}` | `0/17/0/0/0` (of `17`) | `17/0/0/0/17` (of `17`) | `DEPLOYED` | `d395ade` | `17/17` matched live (`tag=0, cls=0`, `hasPopup=true`); remaining `sty=17` is Christmas theme fg/border |
| `ssr_zero_leak` | `@orchestrator`, `@web` | `web/astro/` + `holyWisp` `127.0.0.1:23104` | 6 `no-store` headers, anonymous unauth shell | local PASS (`GET` + `HEAD`) | `IN_PROGRESS` | `6ca90c7` | `24/24` CTest, unauth `auth=false pinned=0 turns=0`, `sw.js` zero HTML/API cache live, needs edge wire-up |
| `desktop_instant_boot` | `@perf` | `src/app/csg_boot_snapshot.{h,c}` | `<50ms` target | `0.029 ms` warm | `VERIFIED_LOCAL` | `6ca90c7` | CTest `#24` PASS, mode `0600`, secret scrubber, `HTTP_EXPOSURE_CHECK=0` |

## Verification rules

1. Every surface must be checked in its OPEN/ACTIVE state (open chat `?c=c83b9aa3-e36d-495d-989c-24b829f94229`, open Settings modal, open right aux panel, open dropdowns, open context menus) so closed panels are not falsely counted as missing.
2. Status transitions: `UNCHECKED` -> `IN_PROGRESS` -> `PORTED_LOCAL` -> `DEPLOYED` -> `VERIFIED_LIVE`.
3. A surface moves to `VERIFIED_LIVE` only when:
   - `verify_dom_diff.mjs` reports `0` unexpected tag/class/style/testid mismatches for that surface.
   - `verify_cjs_identity.mjs` stays `43/43 identical, missing=0`.
   - A real `1829x983` PNG screenshot of `https://cantseegravity.int.eli.gift/` is inspected visually via `read_file`.
4. Never commit fake/invented HTML classes or CSS overrides when verbatim Antigravity markup exists in `parity/dom/live_rip/` or `parity/reverse/bundles/main.js`.
