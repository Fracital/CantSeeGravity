# CantSeeGravity UI parity verification ledger

Live reference source: Antigravity `2.43.1` Hub Web UI at `http://127.0.0.1:36279` (`parity/dom/live_rip/<surface>.{json,html}`).
Target live URL: `https://cantseegravity.int.eli.gift/` (viewport `1829x983`).
Diff tool: `node parity/verify/verify_dom_diff.mjs --max 40` (`parity/verify/dom_diff_report.json`).
C-vs-JS tool: `node parity/verify/verify_cjs_identity.mjs` (target `43/43 identical, missing=0`).

## Baseline totals (2026-12-25)

Closed-state initial baseline (`143` ref testids): `matched=36 missing=107 tag=1 cls=31 sty=36`.

True open-state totals on live `158c604` (Wave 26 / 26b / 26c live on `edge`; `14` surfaces including 5 newly ripped Wave 27 surfaces):

- Surfaces: `14` (original `9` surfaces: `153/180` matched, `+53` vs `69ad0d6`)
- Reference `data-testid` count: `222`
- Matched: `157` (`+57` vs `69ad0d6`)
- Missing: `65` (`27` across original 9 surfaces; `38` across newly ripped `plugins`, `titlebar_more_menu`, `ssh_footer`)
- Tag mismatches: `6` (`chat_thread=2`, `settings=4`)
- Class mismatches: `39` (`composer` `cls: 8 -> 1`, `aux_panel` `cls: 8 -> 1`, `header=0`, `tabstrip=0`, `dropdowns=0`, `context_menus=0`)
- Style mismatches: `157` (dominated by Christmas theme fg/border tokens vs stock dark ref)
- Open-state verification diagnostics: `chat_thread` (`?c=c83b9aa3-e36d-495d-989c-24b829f94229`, 78 testids), `aux_panel` (`auxOpen=true, panelVisible=true`, 78 testids), `settings` (`openedByCtrlComma=true` with focus inside `#aux-side-panel`, `activeTag=csg-settings-search`, 111 testids), `dropdowns` (`opened=[account,model,project,branch]`), `context_menus` (`method=contextmenu, hasPopup=true`, 95 testids).

## Surface status table

| Surface | Owner | Ref dump | Closed baseline (m/miss/tag/cls/sty) | Open-state current on `158c604` (m/miss/tag/cls/sty) | Status | Commit | Verifier proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `chat_thread` | `@chat-runtime`, `@ui-chat` | `parity/dom/live_rip/chat_thread.{html,json}` | `5/16/0/4/5` (of `21`) | `34/22/2/8/34` (of `56`) | `IN_PROGRESS` | `158c604` | `+12` matched live (`78` testids); `tag=2, cls=8`; remaining `22` are overview/subagent/turn-card testids |
| `sidebar` | `@ui-sidebar`, `@sidebar-port` | `parity/dom/live_rip/sidebar.{html,json}` | `7/9/1/6/7` (of `16`) | `14/3/0/1/14` (of `17`) | `IN_PROGRESS` | `158c604` | `+4` matched (`tag=0, cls=1`); only `3` dynamic status testids missing (`status-loading-spinner`, `status-task-running`, `status-unread-dot`) |
| `header` | `@ui-header`, `@ui-shell` | `parity/dom/live_rip/header.{html,json}` | `4/0/0/4/4` (of `4`) | `4/0/0/0/4` (of `4`) | `DEPLOYED` | `158c604` | `4/4` matched (`missing=0, tag=0, cls=0`) |
| `tabstrip` | `@ui-chrome`, `@ui-shell` | `parity/dom/live_rip/tabstrip.{html,json}` | `1/0/0/1/1` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `158c604` | `1/1` matched (`missing=0, tag=0, cls=0`), pinned-only `.agy-tab`, zero unpinned flash |
| `composer` | `@ui-composer`, `@ui-shell` | `parity/dom/live_rip/composer.{html,json}` | `5/16/0/4/5` (of `21`) | `21/0/0/1/21` (of `21`) | `DEPLOYED` | `158c604` | `21/21` matched (`missing=0, tag=0`, `cls: 8 -> 1`: only extra `agy-composer-footer` on `input-box-bottom-toolbar`) |
| `aux_panel` | `@ui-terminal`, `@ui-shell` | `parity/dom/live_rip/aux_panel.{html,json}` | `13/16/0/11/13` (of `29`) | `29/0/0/1/29` (of `29`) | `DEPLOYED` | `158c604` | `29/29` matched (`missing=0, tag=0`, `cls: 8 -> 1`, `auxOpen=true, panelVisible=true`) |
| `settings` | `@ui-settings` | `parity/dom/live_rip/settings.{html,json}` | `1/32/0/1/1` (of `33`) | `32/2/4/26/32` (of `34`) | `IN_PROGRESS` | `158c604` | jumped `1/33 -> 32/34` (`+31` matched live, `openedByCtrlComma=true`, `111` testids captured) |
| `dropdowns` | `@ui-modelpop`, `@ui-dialogs` | `parity/dom/live_rip/dropdowns.{html,json}` | `0/1/0/0/0` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `158c604` | `1/1` matched (`missing=0, tag=0, cls=0`), all 4 triggers opened (`account,model,project,branch`) |
| `context_menus` | `@ui-menus` | `parity/dom/live_rip/context_menus.{html,json}` | `0/17/0/0/0` (of `17`) | `17/0/0/0/17` (of `17`) | `DEPLOYED` | `158c604` | `17/17` matched live (`missing=0, tag=0, cls=0`, `hasPopup=true`, `95` testids) |
| `plugins` | `@ui-mcp`, `@ui-shell` | `parity/dom/live_rip/plugins.{html,json}` | new in Wave 27 | `3/15/0/1/3` (of `18`) | `IN_PROGRESS` | `158c604` | needs Plugins view click in `verify_dom_diff.mjs` to measure open-state Plugins page |
| `profile_dropdown` | `@ui-accounts` | `parity/dom/live_rip/profile_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `DEPLOYED` | `158c604` | `0` ref testids (class-driven `.agy-m3-*` popover); verified via SBS + CDP |
| `titlebar_more_menu` | `@ui-menus`, `@ui-shell` | `parity/dom/live_rip/titlebar_more_menu.{html,json}` | new in Wave 27 | `0/2/0/0/0` (of `2`) | `IN_PROGRESS` | `158c604` | `#1851` ported locally (`titlebar-mark-read-menu-item`, `plugins-submenu-trigger`), awaiting Wave 27 deploy |
| `logo_dropdown` | `@ui-menus`, `@ui-chrome` | `parity/dom/live_rip/logo_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `UNCHECKED` | `158c604` | `0` ref testids in Hub web UI (`#1843`) |
| `ssh_footer` | `@ui-sidebar`, `@ui-shell` | `parity/dom/live_rip/ssh_footer.{html,json}` | new in Wave 27 | `1/21/0/1/1` (of `22`) | `IN_PROGRESS` | `158c604` | Wave 27 `#1845` `SSH: devbox` footer row in progress |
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
