# CantSeeGravity UI parity verification ledger

Live reference source: Antigravity `2.43.1` Hub Web UI at `http://127.0.0.1:36279` (`parity/dom/live_rip/<surface>.{json,html}`).
Target live URL: `https://cantseegravity.int.eli.gift/` (viewport `1829x983`).
Diff tool: `node parity/verify/verify_dom_diff.mjs --max 40` (`parity/verify/dom_diff_report.json`).
C-vs-JS tool: `node parity/verify/verify_cjs_identity.mjs` (target `43/43 identical, missing=0`).

## Baseline totals (2026-12-25)

Closed-state initial baseline (`143` ref testids): `matched=36 missing=107 tag=1 cls=31 sty=36`.

True open-state totals on live `68a1f47` (Wave 29 live on `edge`, all `15` surfaces including open `titlebar_more_menu`, `plugins`, and `automations`):

- Surfaces: `15` (`7/15` at `missing=0` + `2` zero-testid surfaces = `9/15` zero-missing; `4` more at `missing=1`!)
- Reference `data-testid` count: `192`
- Matched: `153` (`79.7%` matched; `missing` dropped `62 -> 39`)
- Missing: `39` (`20` in `ssh_footer`, `15` in `chat_thread`, and only `1` each in `sidebar`, `settings`, `plugins`, `automations`)
- Tag mismatches: `5` (`chat_thread=1`, `settings=4`)
- Class mismatches: `40` (`header=0`, `tabstrip=0`, `dropdowns=0`, `context_menus=0`, `sidebar=1`, `composer=1`, `aux_panel=1`, `chat_thread=1`)
- Style mismatches: `153` (dominated by Christmas theme fg/border tokens vs stock dark ref)
- Open-state verification diagnostics: `chat_thread` (`?c=c83b9aa3-e36d-495d-989c-24b829f94229`, 81 testids), `aux_panel` (`auxOpen=true, panelVisible=true`, 80 testids), `settings` (`openedByCtrlComma=true` with focus inside `#aux-side-panel`, `activeTag=csg-settings-search`, 113 testids), `dropdowns` (`opened=[account,model,project,branch]`), `context_menus` (`method=contextmenu, hasPopup=true`, 97 testids), `titlebar_more_menu` (`hasMarkRead=true, hasPluginsTrigger=true`, 90 testids), `plugins` (`hasView=true`, 90 testids), `automations` (`hasEmpty=true`, 82 testids).

## Surface status table

| Surface | Owner | Ref dump | Closed baseline (m/miss/tag/cls/sty) | Open-state current on `68a1f47` (m/miss/tag/cls/sty) | Status | Commit | Verifier proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `chat_thread` | `@chat-runtime`, `@ui-chat` | `parity/dom/live_rip/chat_thread.{html,json}` | `5/16/0/4/5` (of `21`) | `21/15/1/1/21` (of `36`) | `IN_PROGRESS` | `68a1f47` | `tag: 2 -> 1`, `cls: 4 -> 1`; persistent `280px` Overview + inline subagents live |
| `sidebar` | `@ui-sidebar`, `@sidebar-port` | `parity/dom/live_rip/sidebar.{html,json}` | `7/9/1/6/7` (of `16`) | `16/1/0/1/16` (of `17`) | `IN_PROGRESS` | `68a1f47` | `status-loading-spinner` + `status-unread-dot` BOTH live (`14/17 -> 16/17`, `tag=0, cls=1`); only `status-task-running` missing |
| `header` | `@ui-header`, `@ui-shell` | `parity/dom/live_rip/header.{html,json}` | `4/0/0/4/4` (of `4`) | `4/0/0/0/4` (of `4`) | `DEPLOYED` | `68a1f47` | `4/4` matched (`missing=0, tag=0, cls=0`) |
| `tabstrip` | `@ui-chrome`, `@ui-shell` | `parity/dom/live_rip/tabstrip.{html,json}` | `1/0/0/1/1` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `68a1f47` | `1/1` matched (`missing=0, tag=0, cls=0`), pinned-only `.agy-tab`, live spinning wheels + 5s status poll |
| `composer` | `@ui-composer`, `@ui-shell` | `parity/dom/live_rip/composer.{html,json}` | `5/16/0/4/5` (of `21`) | `19/0/0/1/19` (of `19`) | `DEPLOYED` | `68a1f47` | `19/19` matched (`missing=0, tag=0, cls=1`), redundant `This Computer` pill hidden |
| `aux_panel` | `@ui-terminal`, `@ui-shell` | `parity/dom/live_rip/aux_panel.{html,json}` | `13/16/0/11/13` (of `29`) | `26/0/0/1/26` (of `26`) | `DEPLOYED` | `68a1f47` | `26/26` matched (`missing=0, tag=0, cls=1`, `auxOpen=true, panelVisible=true`) |
| `settings` | `@ui-settings` | `parity/dom/live_rip/settings.{html,json}` | `1/32/0/1/1` (of `33`) | `29/1/4/26/29` (of `30`) | `IN_PROGRESS` | `68a1f47` | `29/30` matched live (`openedByCtrlComma=true`, `113` testids); `DESIGN` badge removed, `tickletickets@outlook.com` live |
| `dropdowns` | `@ui-modelpop`, `@ui-dialogs` | `parity/dom/live_rip/dropdowns.{html,json}` | `0/1/0/0/0` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `68a1f47` | `1/1` matched (`missing=0, tag=0, cls=0`), all 4 triggers opened (`account,model,project,branch`) |
| `context_menus` | `@ui-menus` | `parity/dom/live_rip/context_menus.{html,json}` | `0/17/0/0/0` (of `17`) | `17/0/0/0/17` (of `17`) | `DEPLOYED` | `68a1f47` | `17/17` matched live (`missing=0, tag=0, cls=0`, `hasPopup=true`, `97` testids) |
| `plugins` | `@ui-mcp`, `@ui-shell` | `parity/dom/live_rip/plugins.{html,json}` | new in Wave 27 | `9/1/0/3/9` (of `10`) | `DEPLOYED` | `68a1f47` | `9/10` matched (`tag=0, hasView=true`, `90` testids); Featured `Firebase` hero + 59 self-hosted logos live |
| `automations` | `@ui-automations`, `@ui-shell` | `parity/dom/live_rip/automations.{html,json}` | new in Wave 29 | `6/1/0/4/6` (of `7`) | `DEPLOYED` | `68a1f47` | `6/7` matched (`tag=0, hasEmpty=true`, `82` testids); verbatim empty state + live `/api/automations` |
| `profile_dropdown` | `@ui-accounts` | `parity/dom/live_rip/profile_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `DEPLOYED` | `68a1f47` | `0` ref testids (class-driven `.agy-m3-*` popover); verified via SBS + CDP |
| `titlebar_more_menu` | `@ui-menus`, `@ui-shell` | `parity/dom/live_rip/titlebar_more_menu.{html,json}` | new in Wave 27 | `2/0/0/2/2` (of `2`) | `DEPLOYED` | `68a1f47` | `2/2` matched live (`missing=0, tag=0`, `hasMarkRead=true, hasPluginsTrigger=true`) |
| `logo_dropdown` | `@ui-menus`, `@ui-chrome` | `parity/dom/live_rip/logo_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `UNCHECKED` | `68a1f47` | `0` ref testids in Hub web UI (`#1843`) |
| `ssh_footer` | `@ui-sidebar`, `@ui-shell` | `parity/dom/live_rip/ssh_footer.{html,json}` | new in Wave 27 | `2/20/0/1/2` (of `22`) | `IN_PROGRESS` | `68a1f47` | `SSH: devbox` footer row live (`SSH_FOOTER=1`); ref dump includes full sidebar footer tree |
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
