# CantSeeGravity UI parity verification ledger

Live reference source: Antigravity `2.43.1` Hub Web UI at `http://127.0.0.1:36279` (`parity/dom/live_rip/<surface>.{json,html}`).
Target live URL: `https://cantseegravity.int.eli.gift/` (viewport `1829x983`).
Diff tool: `node parity/verify/verify_dom_diff.mjs --max 40` (`parity/verify/dom_diff_report.json`).
C-vs-JS tool: `node parity/verify/verify_cjs_identity.mjs` (target `43/43 identical, missing=0`).

## Baseline totals (2026-12-25)

Closed-state initial baseline (`143` ref testids): `matched=36 missing=107 tag=1 cls=31 sty=36`.

True open-state totals on live `7afdaa5` (Wave 30 + 30b live on `edge`, all `16` surfaces including open `usage`, `titlebar_more_menu`, `plugins`, and `automations`):

- Surfaces: `16` (`6/16` at `missing=0` + `2` zero-testid surfaces = `8/16` zero-missing; `4` more at `missing=1`!)
- Reference `data-testid` count: `249`
- Matched: `202` (`81.1%` matched; `+49` vs `68a1f47`)
- Missing: `47` (`23` in `chat_thread`, `9` in `ssh_footer`, `8` in `plugins`, `3` in `usage`, and only `1` each in `composer`, `aux_panel`, `settings`, `automations`)
- Tag mismatches: `10` (`chat_thread=2`, `settings=4`, `usage=4`)
- Class mismatches: `75` (`header=0`, `tabstrip=0`, `dropdowns=0`, `context_menus=0`, `sidebar=1`, `composer=1`, `aux_panel=1`, `plugins=2`)
- Style mismatches: `202` (dominated by Christmas theme fg/border tokens vs stock dark ref)
- Open-state verification diagnostics: `chat_thread` (`?c=c83b9aa3-e36d-495d-989c-24b829f94229`, 81 testids), `aux_panel` (`auxOpen=true, panelVisible=true`, 81 testids), `settings` (`openedByCtrlComma=true` with focus inside `#aux-side-panel`, `activeTag=csg-settings-search`, 114 testids), `usage` (`clicked=true`, 112 testids), `dropdowns` (`opened=[account,model,project,branch]`), `context_menus` (`method=contextmenu, hasPopup=true`, 98 testids), `titlebar_more_menu` (`hasMarkRead=true, hasPluginsTrigger=true`, 91 testids), `plugins` (`hasView=true`, 85 testids), `automations` (`hasEmpty=true`, 88 testids).

## Surface status table

| Surface | Owner | Ref dump | Closed baseline (m/miss/tag/cls/sty) | Open-state current on `7afdaa5` (m/miss/tag/cls/sty) | Status | Commit | Verifier proof |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `chat_thread` | `@chat-runtime`, `@ui-chat` | `parity/dom/live_rip/chat_thread.{html,json}` | `5/16/0/4/5` (of `21`) | `34/23/2/9/34` (of `57`) | `IN_PROGRESS` | `7afdaa5` | `+13` matched live (`81` testids); expandable `worked-for-collapsible`, `before_seq` pagination + autoscroll live |
| `sidebar` | `@ui-sidebar`, `@sidebar-port` | `parity/dom/live_rip/sidebar.{html,json}` | `7/9/1/6/7` (of `16`) | `16/0/0/1/16` (of `16`) | `DEPLOYED` | `7afdaa5` | `16/16` matched (`missing=0, tag=0, cls=1`), `status-loading-spinner` + `status-unread-dot` live, zero UUID titles |
| `header` | `@ui-header`, `@ui-shell` | `parity/dom/live_rip/header.{html,json}` | `4/0/0/4/4` (of `4`) | `4/0/0/0/4` (of `4`) | `DEPLOYED` | `7afdaa5` | `4/4` matched (`missing=0, tag=0, cls=0`) |
| `tabstrip` | `@ui-chrome`, `@ui-shell` | `parity/dom/live_rip/tabstrip.{html,json}` | `1/0/0/1/1` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `7afdaa5` | `1/1` matched (`missing=0, tag=0, cls=0`), delegated tab switching + verbatim `live.css` `24px` tabs |
| `composer` | `@ui-composer`, `@ui-shell` | `parity/dom/live_rip/composer.{html,json}` | `5/16/0/4/5` (of `21`) | `19/1/0/1/19` (of `20`) | `DEPLOYED` | `7afdaa5` | `19/20` matched (`tag=0, cls=1`; only `environment-selector-trigger` missing) |
| `aux_panel` | `@ui-terminal`, `@ui-shell` | `parity/dom/live_rip/aux_panel.{html,json}` | `13/16/0/11/13` (of `29`) | `27/1/0/1/27` (of `28`) | `DEPLOYED` | `7afdaa5` | `27/28` matched (`tag=0, cls=1`, `auxOpen=true, panelVisible=true`) |
| `settings` | `@ui-settings` | `parity/dom/live_rip/settings.{html,json}` | `1/32/0/1/1` (of `33`) | `32/1/4/27/32` (of `33`) | `IN_PROGRESS` | `7afdaa5` | `32/33` matched live (`openedByCtrlComma=true`, `114` testids) |
| `usage` | `@ui-settings`, `@ui-accounts` | `parity/dom/live_rip/usage.{html,json}` | new in Wave 30 | `32/3/4/27/32` (of `35`) | `DEPLOYED` | `7afdaa5` | `32/35` matched live (`112` testids), live `/api/usage` + `.agy-usage-card` hover/clock popovers |
| `dropdowns` | `@ui-modelpop`, `@ui-dialogs` | `parity/dom/live_rip/dropdowns.{html,json}` | `0/1/0/0/0` (of `1`) | `1/0/0/0/1` (of `1`) | `DEPLOYED` | `7afdaa5` | `1/1` matched (`missing=0, tag=0, cls=0`), all 4 triggers opened (`account,model,project,branch`) |
| `context_menus` | `@ui-menus` | `parity/dom/live_rip/context_menus.{html,json}` | `0/17/0/0/0` (of `17`) | `17/0/0/0/17` (of `17`) | `DEPLOYED` | `7afdaa5` | `17/17` matched live (`missing=0, tag=0, cls=0`, `hasPopup=true`, `98` testids) |
| `plugins` | `@ui-mcp`, `@ui-shell` | `parity/dom/live_rip/plugins.{html,json}` | new in Wave 27 | `10/8/0/2/10` (of `18`) | `DEPLOYED` | `7afdaa5` | `10/18` matched (`tag=0, hasView=true`, `85` testids); Featured `Firebase` hero + 59 self-hosted logos live |
| `automations` | `@ui-automations`, `@ui-shell` | `parity/dom/live_rip/automations.{html,json}` | new in Wave 29 | `6/1/0/4/6` (of `7`) | `DEPLOYED` | `7afdaa5` | `6/7` matched (`tag=0, hasEmpty=true`, `88` testids); immediate paint + live `/api/automations` |
| `profile_dropdown` | `@ui-accounts` | `parity/dom/live_rip/profile_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `DEPLOYED` | `7afdaa5` | `0` ref testids (class-driven `.agy-m3-*` popover + `View Usage` submenu); verified via SBS + CDP |
| `titlebar_more_menu` | `@ui-menus`, `@ui-shell` | `parity/dom/live_rip/titlebar_more_menu.{html,json}` | new in Wave 27 | `2/0/0/2/2` (of `2`) | `DEPLOYED` | `7afdaa5` | `2/2` matched live (`missing=0, tag=0`, `hasMarkRead=true, hasPluginsTrigger=true`) |
| `logo_dropdown` | `@ui-menus`, `@ui-chrome` | `parity/dom/live_rip/logo_dropdown.{html,json}` | new in Wave 27 | `0/0/0/0/0` (of `0`) | `UNCHECKED` | `7afdaa5` | `0` ref testids in Hub web UI (`#1843`) |
| `ssh_footer` | `@ui-sidebar`, `@ui-shell` | `parity/dom/live_rip/ssh_footer.{html,json}` | new in Wave 27 | `1/9/0/1/1` (of `10`) | `IN_PROGRESS` | `7afdaa5` | `SSH: devbox` footer row live (no invented green dot, chevron present, left-aligned with `Darcy Reed`) |
| `ssr_zero_leak` | `@orchestrator`, `@web` | `web/astro/` + `holyWisp` `127.0.0.1:23104` | 6 `no-store` headers, anonymous unauth shell | local PASS (`GET` + `HEAD`) | `IN_PROGRESS` | `6ca90c7` | `24/24` CTest, unauth `auth=false pinned=0 turns=0`, `sw.js` zero HTML/API cache live, needs edge wire-up |
| `desktop_instant_boot` | `@perf` | `src/app/csg_boot_snapshot.{h,c}` | `<50ms` target | `0.029 ms` warm | `VERIFIED_LOCAL` | `6ca90c7` | CTest `#24` PASS, mode `0600`, secret scrubber, `HTTP_EXPOSURE_CHECK=0` |

## Wave 75-78 live verification milestone (`c9ee3f1`, `357f5e4`, `24d0998`, `8656475`)

- Local gates on Wave 78 (`8656475`): `26/26` CTest PASS, `43/43 identical, missing=0` in `verify_cjs_identity.mjs`, `test_modelpop` PASS (`26/26` anchors), `test_composer_parity` `212/212`, `verify_menu_glyphs` `38/38` (`mismatches=0`), `test_terminal` PASS, zero-leak strict-HTTPS (`UNAUTH_ROOT_HTTP=200`, `ANON_DARCY=0`, `UNAUTH_ONERROR_HITS=0`, `7/7` `/api/*` `401` unauth, `7/7` `/api/*` `200` auth, `TOTAL_SECRET_LEAKS=0`).
- Live stress matrix and visual SBS review (`verify-a`, `uiwatch-1`, `uiwatch-2`, `pinwatch-1..4`, `adv-flyout-1..6`): `53/53` PASS, `0` FAIL on `https://cantseegravity.int.eli.gift/` (`1829x983`).

| Surface | Status | Commit | Wave 75-78 live verification notes |
| --- | --- | --- | --- |
| `home` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `0px` left-edge drift, `13` pinned-only tabs, Threads WebGL wallpaper + snow ridge, `newConvBg=rgb(21,21,26)`, `border=0px`, `sashW=7`, zero leaks |
| `chat_thread` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `0px` drift, `worked-for-collapsible` single-click expand, `display:inline` code chips, coral `Open the Swarm UI` link, 4-icon action bar, `sweepChatThreadIntegrity`, B4 scroll-to-bottom pill |
| `automations` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, clean route transition (`Plugins->Automations->Home` hides `#csg-plugins-view` and `#csg-automations-view`), immediate paint |
| `profile_dropdown` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `.agy-menu-usage-submenu` live with user email, zero overflow, SWR `/api/usage` (`<1ms` daemon warm) |
| `settings` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `1024x786` centered at `(403,99)`, `Ctrl+,` preload, C11/UI settings sync, zero MCP leak |
| `aux_panel` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `28x28` Hotbox + Aux Toggle with `4px` gap, Aux Pane Home 3-item list, `aux-pane-review` + `aux-pane-plugins` marketplace tabs, Overview anti-overlap |
| `context_menu` | `VERIFIED_LIVE` | `8656475` | `53/53` PASS, `38/38` menu glyphs exact, `chat_message_context_menu` + tab/sidebar menus verified live |
| `plugins` | `VERIFIED_LIVE` | `09fc01a` | `53/53` PASS, `mae_rgb=17.70`, `All categories` dropdown default-closed, Featured Hero right panel (`opacity:1`) + 6 tiles + Google Workspace `48x48` icons all visually verified 1:1 (`verify-a #4120`) |
| `ssr_zero_leak` | `VERIFIED_LIVE` | `8656475` | `HTTP 200` unauth shell (`X-CSG-SSR-Auth: 0`, `6` `no-store` headers + HSTS + Permissions-Policy, `ANON_DARCY=0`, `UNAUTH_ONERROR_HITS=0`), `7/7` `/api/*` `401` unauth / `200` auth, `TOTAL_SECRET_LEAKS=0` |

## Wave 30c-d side-by-side visual review and `--raw-chat` diff (`0c0f111` / `7a77fbd`)

Command 1 (`--raw-chat`):
`node parity/verify/verify_dom_diff.mjs --raw-chat --url https://cantseegravity.int.eli.gift/?c=c83b9aa3-e36d-495d-989c-24b829f94229`

- Raw chat summary: `refHtmlBytes=569819 liveHtmlBytes=202243 markerDiffs=4 nodeDiffs=10`
- Zero-class-diff verbatim nodes: `[data-testid="agent-response"]` (`missingCls=[] extraCls=[]`), `[data-testid="worked-for-collapsible"]` (`missingCls=[] extraCls=[]`); `.inline-pill` has only `missingCls=["data-[popup-open]:bg-secondary"] extraCls=[]`.
- Remaining raw-chat missing testids: `conversation-view`, `overview-panel`, `subagent-node` (and `user-message` / `user-message-bubble` in the latest 30-turn window).
- Open-state 16-surface totals on `7a77fbd`: `ref_testids=249 matched=203 (81.5%) missing=46 tag_diff=13 class_diff=78 style_diff=203` (`plugins` improved to `16/18`, `missing=2`).

Command 2 (side-by-side PNG capture, `3662x1021` stitched, visually inspected via `read_file`):
`node parity/scripts/side_by_side_review.mjs --ref-url http://127.0.0.1:36279 --live-url https://cantseegravity.int.eli.gift/ --chat c83b9aa3-e36d-495d-989c-24b829f94229 --surfaces home,chat_thread,plugins,automations,profile_dropdown,settings,aux_panel`

| Surface | Dimensions | Size | `mae_rgb` | Artifact | Visual inspection notes (`read_file`) |
| --- | --- | --- | --- | --- | --- |
| `home` | `3662x1021` | `596.3KiB` | `18.30` | `parity/screenshots/sbs/home.png` | PASS: `24px` pinned-only tabstrip, zero red wash, `SSH: devbox` + chevron (no green dot) aligned with `Darcy Reed - Ultra`, `Projects` + `Conversations (+)` above footer, Threads WebGL wallpaper + snow ridge |
| `chat_thread` | `3662x1021` | `983.9KiB` | `21.81` | `parity/screenshots/sbs/chat_thread.png` | PASS (minor): verbatim coral `Open the Swarm UI` + Swarm icon, `Read 1 message from board >` / `Explored 1 step >` collapsibles, 4-icon action bar, warm-gray inline code chips, floating `Overview` card; minor: `Review` diff stats (`+47 -1`) and live subagents count (`1` vs `63`) |
| `plugins` | `3662x1021` | `689.8KiB` | `18.48` | `parity/screenshots/sbs/plugins.png` | GAP: `Marketplace` tab shows flat 2-column grid with generic plug icons instead of Featured `Firebase` hero + `Google Workspace` brand logos |
| `automations` | `3662x1021` | `549.9KiB` | `18.00` | `parity/screenshots/sbs/automations.png` | PASS (minor): immediate paint (`Automations` + `No automations yet` subtitle), zero blank/old-chat flash; minor: top-right `Create with Prompt` and `+ New` buttons not visible in capture |
| `profile_dropdown` | `3662x1021` | `651.7KiB` | `18.63` | `parity/screenshots/sbs/profile_dropdown.png` | HARNESS NOTE: CSG right panel stayed on Home (profile menu did not open in `side_by_side_review.mjs` capture) |
| `settings` | `3662x1021` | `668.9KiB` | `18.69` | `parity/screenshots/sbs/settings.png` | HARNESS NOTE: CSG right panel stayed on Home (Settings modal did not open in `side_by_side_review.mjs` capture) |
| `aux_panel` | `3662x1021` | `582.8KiB` | `19.15` | `parity/screenshots/sbs/aux_panel.png` | PASS: right aux panel opens with `Overview`, `Swarms`, `Files`, `Terminal`, `Plugins`, `Review`, `Browse` tabs and `Overview & Subagents` |

## Verification rules

1. Every surface must be checked in its OPEN/ACTIVE state (open chat `?c=c83b9aa3-e36d-495d-989c-24b829f94229`, open Settings modal, open right aux panel, open dropdowns, open context menus) so closed panels are not falsely counted as missing.
2. Status transitions: `UNCHECKED` -> `IN_PROGRESS` -> `PORTED_LOCAL` -> `DEPLOYED` -> `VERIFIED_LIVE`.
3. A surface moves to `VERIFIED_LIVE` only when:
   - `verify_dom_diff.mjs` reports `0` unexpected tag/class/style/testid mismatches for that surface.
   - `verify_cjs_identity.mjs` stays `43/43 identical, missing=0`.
   - A real `1829x983` PNG screenshot of `https://cantseegravity.int.eli.gift/` is inspected visually via `read_file`.
4. Never commit fake/invented HTML classes or CSS overrides when verbatim Antigravity markup exists in `parity/dom/live_rip/` or `parity/reverse/bundles/main.js`.
