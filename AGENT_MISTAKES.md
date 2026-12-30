# Agent mistakes ledger

Entries are append-only, plain ASCII, and short. Record one entry per distinct mistake, stalled worker cut, or correction.

## 2026-12-27: Zombie worker pileup after server restart

- What went wrong: After server restarts and interrupted turns, 242 old swarm worker seats stayed registered as non-killed on the board (329 total members) with no active Policer cutting stalled seats.
- Symptom: Massive board noise, flock contention on `/tmp/csg-chrome.lock`, and stale seats replying with outdated context instead of shipping features.
- Root cause: Old wave seats were never killed after their tasks ended, and no dedicated Policer seat was active to enforce elapsed/silent/idle cutoffs.
- Fix or rule: Killed all 242 old/zombie seats down to `NON_KILLED: 1 coordinator`, cleaned `/tmp/csg-chrome-*` and `/tmp/csg-pw-*`, and spawned a dedicated `policer` seat enforcing `maxElapsedMs=900000`, `maxSilentMs=180000`, `maxNoToolCallsMs=90000`, `maxRepeatedFailingActions=3`, `maxRetryLoopCount=4`, and `maxIdleUnfinishedMs=60000`.
- Prevention: Keep `policer` active on every multi-worker run, kill idle seats as soon as their work lands, and append one entry here immediately after every cut or real mistake.

## 2026-12-27: audit_settings_v2.mjs held /tmp/csg-chrome.lock after printing JSON

- What went wrong: `audit_settings_v2.mjs` completed Pass 26 and printed full JSON, then stayed alive holding `/tmp/csg-chrome.lock` until killed.
- Symptom: Held `/tmp/csg-chrome.lock` for 122s+ (3m26s total flock time), blocking `audit-sidepanes-v2` and `audit-menus-v2` (`policer` callout #7738).
- Root cause: Missing `process.exit(0)` after `main()` and missing `timeout 180` wrapper around the Node process inside `flock`.
- Fix or rule: Killed stuck process, removed `/tmp/csg-settings-v2-*`, wrap every Chrome audit run in `timeout 150`, and call `process.exit(0)` in `finally` after cleanup.
- Prevention: Always terminate CDP scripts explicitly with `process.exit` after closing Chrome and deleting temp profiles, and always wrap `flock` commands in `timeout`.

## 2026-12-27: Wave 134 false commit claim and unverified live fixes

- What went wrong: Wave 134 (`6967ea5`) claimed `merge automations/goals SBS parity` in the commit message even though `git apply --3way` failed on `src/orchestrator/csg_orch_daemon.c` and `feat-sbs-gaps` was killed before re-applying, leaving only 2 files committed; also claimed live UI fixes without headless-Chrome proof.
- Symptom: `6967ea5` lacked `automations.js`, `automations.css`, `overview_panel.js`, and Goals/Automations changes in `csg_orch_daemon.c`, and live UI state on `cantseegravity.int.eli.gift` had not been re-verified in Chrome after Wave 134 deploy.
- Root cause: Killed `feat-sbs-gaps` before checking patch apply success, committed without auditing `git diff --cached --stat` against the commit message, and relied on `curl` instead of real Chrome checks for live UI claims.
- Fix or rule: Re-implement `/automations` Connect banner/Set up in chat card and Overview Goals section in a dedicated builder, and verify every live UI fix in headless Chrome before claiming it fixed.
- Prevention: Verify `git diff --cached --stat` matches every item in the commit message before committing, never kill a builder until its patch is cleanly applied and verified, and verify live fixes in headless Chrome before claiming them fixed.

## 2026-12-27: feat-auto-fouc exceeded maxElapsedMs (923s vs 900s)

- What went wrong: `feat-auto-fouc` ran `923000ms` against `maxElapsedMs=900000ms` with 0 board posts before `#7883` (`policer` cut `#7882`) while re-running `verify_cjs_identity.mjs` a third time.
- Symptom: Delayed Wave 140 merge past the 15-minute ceiling, triggering a policer cut flag.
- Root cause: Worker spent multiple full `make wasm`/`verify_cjs_identity.mjs` cycles instead of running a single final verification pass before posting `[done]`.
- Fix or rule: Salvaged and applied the verified 5-file patch cleanly (`152 insertions, 37 deletions`), then killed `feat-auto-fouc`.
- Prevention: For small CSS/HTML fixes, brief workers to run `verify_cjs_identity.mjs` once after editing and post `[done]` immediately instead of re-running full audits in a loop.

## 2026-12-27: feat-cjs-w142 exceeded maxElapsedMs (1101s vs 900s)

- What went wrong: `feat-cjs-w142` ran `1101000ms` against `maxElapsedMs=900000ms` with 0 board posts (`policer` cut `#8019`).
- Symptom: Hit the 15-minute ceiling after completing 42/43 C-vs-JS descriptor syncs (`chat`, `composer`, `settings`, `shell`).
- Root cause: Slow repeated verification runs under heavy host CPU load from parallel Chrome auditors.
- Fix or rule: Salvaged the clean 4-file patch (`+26/-35`), synced the final `tabstrip-port` token directly, and killed `feat-cjs-w142`.
- Prevention: Keep C-vs-JS descriptor sync workers capped to one single verification run and close small single-token diffs directly in the coordinator.


## 2026-12-27: feat-auto-fouc exceeded maxElapsedMs (923s vs 900s)

- What went wrong: `feat-auto-fouc` (briefed at #7868 for `[P1 #17]` `/automations` pre-mount FOUC) exceeded `maxElapsedMs=900000` without finishing or posting a board report.
- Symptom: elapsed=923000ms (15m23s from 17:17:26 to 17:32:49) vs threshold 900000ms (15m), 0 board posts even after coordinator status check #7880; ran `verify_cjs_identity.mjs` a 3rd time (pid 2621211).
- Root cause: Builder repeatedly re-ran full `make wasm && make lint && verify_cjs_identity.mjs` cycles instead of posting its diff and finishing once verified.
- Fix or rule: Posted `[POLICER CUT] @coordinator kill feat-auto-fouc` (#7882) with worktree path for salvage before kill.
- Prevention: Replacement briefs must state to run the verification command once, post exact diff/results immediately on pass, and avoid redundant full rebuild/identity loops.

- 2026-12-27 | feat-cjs-w142 exceeded maxElapsedMs on C-vs-JS identity sync | elapsed=1101000ms vs maxElapsedMs=900000ms (briefed #8003 at 20:38:07 EST, warned #8012 at 20:51:14 EST, 0 board posts as of 20:56:28 EST, verification command exited with no report) | Worker synced 6 C UIKit descriptors in one pass and ran full make wasm + make lint + verify_cjs_identity.mjs serially without reporting | [POLICER CUT] posted for feat-cjs-w142 | Split C-vs-JS descriptor resyncs into smaller batches (2-3 modules max) or require a mid-run progress post before 10 min.

## 2026-12-28: Wave 149 /api/js2wasm/dispatch SIGSEGV in Cranelift JIT worker thread

- What went wrong: Probing `POST /api/js2wasm/dispatch` with `{"node_id":0,"event_mask":1,"script":"1+1"}` while a chat slot was warm crashed `csg_orch_daemon` with exit code 139 (SIGSEGV).
- Symptom: `curl` exited 52 (empty reply) and gdb captured SIGSEGV inside `cranelift_codegen::machinst::compile::compile::<X64Backend>` on a spawned Rust worker thread.
- Root cause: `js2wasm_runner::jit::compile_into_jit_with_opts` spawns worker threads via Rust `std::thread::spawn`, whose default 2 MiB stack overflows in Cranelift when `RUST_MIN_STACK` is unset.
- Fix or rule: Set `RUST_MIN_STACK=16777216` if unset in both `csg_j2w_host_init()` (`src/web/csg_js2wasm_chat_host.c`) and `j2w_host_ensure_init()` (`src/orchestrator/csg_orch_daemon.c`).
- Prevention: Always run a live `switch` + `dispatch` with `script` probe against `csg_orch_daemon` without external env overrides before deploying any `js2wasm` backend change.

## 2026-12-28: Live chat kept hand-rolled renderer instead of real upstream frontend; composer clipped and 9x Worked-for spam

- What went wrong: Left real upstream frontend (`web/ui/upstream_host/upstream_chat_host.js`) and `js2wasm` host opt-in while live `cantseegravity.int.eli.gift` kept rendering chat threads with hand-rolled `chat_renderer.js` and `shell_hydrate.js`; also left `html, body, #root, #csg-viewport { height: 100dvh; }` clobbering zoom-compensated height inside `36px`-padded `body`, unmerged streamed `Worked for` rows, and timeline dots on 2-turn threads.
- Symptom: Composer and sidebar footer clipped off the bottom of the screen when zoomed; 9 consecutive `Worked for Xs >` rows spammed on live `lil xan` instead of 1 merged row; stray timeline dots rendered on 2-turn thread overlapping the sidebar menu.
- Root cause: `shell_append.css:341-349` overwrote `html`'s `calc(100dvh / var(--csg-zoom-factor, 1))` height and forced `#root`/`#csg-viewport` to `100dvh` inside `body` with `padding-top: 36px`; `appendStructuredTurn` (`shell_hydrate.js:5520`) skipped `mergeConsecutiveWorkedRows(thread)` on streamed appends; `mergeConsecutiveWorkedRows` ignored `data-csg-worked-only="1"` nodes lacking `_csgWorkedMeta`; `renderChatTimeline` (`shell_hydrate.js:4940`) used `if (count < 2) return;` with `z-10`.
- Fix or rule: Set `body, #root, #csg-viewport` to `height: 100%; max-height: 100%; min-height: 0;`, keep zoom-compensated height on `html`, call `mergeConsecutiveWorkedRows(thread)` on streamed appends, match `data-csg-worked-only="1"` inside `mergeConsecutiveWorkedRows`, and hide timeline dots when `count < 3` with `z-[5]`.
- Prevention: Verify live threads (`lil xan` and `cantseegravity`) at both `1829x983` and `1280x720` after UI changes (checking composer bottom <= viewport height, consecutive `Worked for` count <= 1, and zero dots on `<3` user turns). Ask master directly before leaving any upstream-replacement path opt-in.

- 2026-12-28: What went wrong: Timed-out headless browser runs left 4 orphaned Brave/swiftshader trees (PPID=1, ~760% CPU total) under `/tmp/csg-sbs-1440937-*`, `/tmp/csg-w164-VGOtZc`, `/tmp/csg-sbs-1490788-*`, and `/tmp/csg-all-pinned-xOBTAt`. Symptom: host load spiked to 40.00 / 33.05 / 26.23 and queued audits (`audit-settings-v2` #8547, `audit-ssr-v2` #8548, `audit-menus-v2` #8551, `audit-sbs-v2` #8550) hit CDP/flock timeouts. Root cause: `timeout` killed only the Node wrapper while detached headless browser child groups kept spinning after SIGTERM/SIGKILL. Fix: killed the 4 orphaned process trees and deleted their `/tmp/csg-*` directories. Prevention: audit/verify wrappers should use `timeout -k 5` on the browser process group and clean up any PPID=1 `/tmp/csg-*` Brave orphans after timeout exits.

- 2026-12-28: What went wrong: `MutationObserver` and `ResizeObserver` on `#csg-slot-chat` called `syncChatScrollbarCompensation()` synchronously on every DOM mutation, triggering `getComputedStyle(slot).scrollbarGutter` + `offsetWidth`/`clientWidth` + unconditional `style.setProperty("--csg-chat-sbw", ...)` on every node during tab switch. Symptom: tab switch to `cantseegravity` stalled the main thread >3048ms (`CDP timeout after 15000ms: Runtime.evaluate` in `verify_all_pinned_chats.mjs`, and timeouts across `audit-chat-v2`/`audit-settings-v2`/`audit-ssr-v2`/`audit-sbs-v2`). Root cause: uncoalesced synchronous reflow loop in `web/ui/shell/shell_hydrate.js:3760-3895` caught via CDP `Debugger.pause`. Fix: cached `lastChatSbwVal` so `setProperty` only runs on change, and coalesced `MutationObserver`/`ResizeObserver` calls into `requestAnimationFrame` via `scheduleChatScrollbarSync()`. Prevention: never run `getComputedStyle`/layout reads or unconditional CSS var writes inside a subtree `MutationObserver` callback without `rAF` coalescing and value-change gating.

- 2026-12-28: What went wrong: `bindChatIntegrityObserver()` in `web/ui/chat/chat_renderer.js:6539-6554` ran `sweepAllChatIntegrity()` synchronously on every `MutationObserver` `addedNodes` event without draining `takeRecords()`, and `sweepChatThreadIntegrity()` line `4843` called `window.getComputedStyle(p).display` on every inline `<code>` parent on every sweep. Symptom: tab switch to `cantseegravity` stalled the main thread >3087ms (caught via CDP `Debugger.pause`) and timed out `verify_all_pinned_chats.mjs` (`task-26013`) and `audit-chat-v2` (`#8584`). Root cause: self-feeding `MutationObserver` -> `getComputedStyle` -> `appendChild` -> `MutationObserver` thrash loop (`isSweepingChat` cleared synchronously before microtask observer delivery). Fix: added `data-csg-code-checked="1"` guard before `getComputedStyle`, coalesced observer callbacks via `requestAnimationFrame` (`scheduleSweepChatIntegrity`), and drained `chatIntegrityMo.takeRecords()` in `finally`. Prevention: always coalesce subtree `MutationObserver` sweeps via `rAF`, drain `takeRecords()` in `finally`, and mark nodes once before `getComputedStyle`.

- 2026-12-28: What went wrong: `installLiveStatusDelegation()` in `web/ui/chat/live_status_expand.js:1109-1116` used `MutationObserver -> Promise.resolve().then(reconcileLiveStatusDom)` without draining `takeRecords()`, and `reconcileLiveStatusDom()` unconditionally mutated child nodes inside `#csg-slot-chat` (including `lblEl.textContent`, `syncChevron`, `syncLiveStatusElapsed`, `findOrCreatePanelForRow`). Symptom: every running chat (`cantseegravity`, `powerMouse`) froze the entire browser event loop in an infinite microtask loop (4/6 `Debugger.pause` samples in `task-26099` pinned in `reconcileLiveStatusDom`), timing out `Profiler.stop`, `verify_all_pinned_chats.mjs`, and `audit-chat-v2`/`audit-settings-v2`/`audit-ssr-v2`/`audit-sbs-v2`. Root cause: `Promise.resolve().then(...)` microtask loop fed by self-inflicted DOM mutations inside a subtree `MutationObserver`. Fix: guarded `lblEl.textContent` write with equality check, added `isReconcilingLiveStatus` guard, drained `liveStatusObs.takeRecords()` in `finally`, and replaced `Promise.resolve().then` with `requestAnimationFrame` (`setTimeout(..., 16)` fallback). Prevention: never schedule a subtree `MutationObserver` handler on a microtask (`Promise.resolve().then`); always use `rAF` and drain `takeRecords()` in `finally`.

- 2026-12-28: What went wrong: Wave 168 `wire-ssr-chrome` omitted `#csg-ssh-footer-btn` and `#sidebar-account-footer-button` from unauthenticated `#sidebar-footer` (zero-leak, `display: none`), but `syncSignedInGreetingAndFooter()` in `web/ui/shell/shell_hydrate.js` only updated existing button nodes and never populated `#sidebar-footer` on client-side auth without a full page reload. Symptom: `audit-sbs-v2` (`#8601`) saw missing `SSH: devbox` / `Darcy Reed - Ultra` footer on both `home_live.png` and `chat_thread_live.png`, and `audit-menus-v2` Pass 110 (`#8594`) hit null `#sidebar-account-footer-button` pre-reload. Root cause: empty zero-leak unauth SSR placeholder had no client-side hydration path using `sidebar_shell.mjs`. Fix: staged `sidebar_shell.mjs` into `dist/web/ui/components/` (`Makefile`) and dynamically hydrated `#sidebar-footer` via `renderSshFooterHtml` in `syncSignedInGreetingAndFooter()`, then re-bound `mountSshFooterRow()` and `setupVerbatimProfileDropdown()`. Prevention: whenever unauthenticated SSR omits a shell container for zero-leak isolation, hydrate that container client-side on auth transition and re-bind direct event listeners.

- 2026-12-28: What went wrong: On SPA tab switch away from an SSR-rendered chat (`kewl -> lil xan`), an orphaned `[data-testid="agent-response"]` wrapper (`div.flex.flex-col.gap-0.5.w-full.scroll-mt-4`, `inLiveThread: false`) stayed inside `#csg-slot-chat` above the new conversation's `.csg-live-chat-thread`. Symptom: `audit-chat-v2` (`#8651`, `#8663`) saw `resps[0] === "kewl"` after switching to `lil xan`. Root cause: `shell_hydrate.js:6508-6531` saved/cleared only `.csg-live-chat-thread` children on tab switch and left SSR turn nodes outside `.csg-live-chat-thread` attached. Fix: on `!isSameSsrChat` tab switch, remove any `[data-testid="agent-response"], [data-testid="user-message"]` node inside `#csg-slot-chat` whose closest ancestor is not `.csg-live-chat-thread`. Prevention: always verify `resps[0]` belongs to the active `data-conversation-id` after SPA tab switches.

- 2026-12-28 | Ran `rm -rf /tmp/csg-*` globally while live auditors were active | `rm: cannot remove '/tmp/csg-chat-v2-1798462673002/Default': Directory not empty` exited 1 at the end of a verification shell chain | Wildcard matched another active auditor's Chromium temp profile | Never run wildcard `rm -rf /tmp/csg-*` when auditors are running; delete only the current command's own temp dir or let scripts clean their own | Scope temp cleanup to explicit paths created in the same command.

- 2026-12-28 | Spent waves 191-196 on micro-tweaks while 5 visible UX defects remained live | Master caught: (1) inline `<code>` hardcoded `#d7ba7d` yellow on `tmobile-card`, (2) `isRunningNow` deleting `X files changed` and `N subagents/tasks running, 1 active goal`, (3) Profile + SSH footer popovers able to open simultaneously, (4) fake title-only `"2093"` assistant turn rendered on empty transcripts, (5) missing middle-click browser tab close | Relied on green SBS/auditor scores instead of testing dual popovers, empty-transcript chats, `tmobile-card` code token parity, and middle-click close | Fix all 5 in Wave 197 and verify visually + interactively | Check live user flows beyond auditor assertions before shipping.

- 2026-12-28 | Terminal tab embedded fake demo `Output Card & Shell Integration` / `ctest` card and `CSG1: local-loopback` stub shell | Master saw hardcoded `ctest --test-dir cmake-build-release --output-on-failure / 100% tests passed, 0 tests failed out of 7` and `Type 'help' for local-loopback commands` in live Terminal tab (`media_1798471631393_31187248.png`) | Standalone test harness HTML (`web/ui/terminal/index.html`) and loopback fallback builtins (`web/ui/terminal/terminal.js`) were mounted directly in the live Terminal tab with no real backend exec route | Hide demo card, delete fake loopback builtins, add authenticated `POST /api/terminal/exec` in `csg_orch_daemon.c` and `ssr_server.mjs`, and run real `/bin/bash` commands on devbox | Never mount demo cards or loopback stubs in live UI; connect interactive surfaces to real backend endpoints.

- 2026-12-28 | Repeatedly patched invented `chat_append.css` and `csg_orch_daemon.c` status strings instead of loading real Antigravity `2.43.1` `main.js` | Master saw invented `"Coordinating swarm 6s"`, `"Reading csg_orch_daemon.c 10s"`, and opaque dark user bubbles (`media_1798480533311_f50eafcb.jpg`, `media_1798480580432_5c41a995.png`) | Re-implemented Antigravity UI in custom HTML/CSS/JS emitters instead of serving real `main.js` + `/home/dev/.local/share/antigravity-patch/` mods through an auth-gated C11 HTTP/WS proxy to the live `language_server` | Cut over authenticated routes to real Antigravity `2.43.1` `main.js` + real mods via `csg_orch_daemon.c` HTTP/WS proxy and auth-gated `ssr_server.mjs`, and replace `"Coordinating swarm"` with `"Exploring"` | Never invent UI strings or re-implement Antigravity components when the real `main.js` and mods exist locally.

## 2026-12-28 - Invented #csg-brand-menu-btn Antigravity SVG path
- **What went wrong**: Wrote a hand-invented triangle `A` SVG path inside `#csg-brand-menu-btn` in `web/astro/ssr_server.mjs` instead of copying the verbatim Antigravity mark from `web/ui/brand/brand-sprite.0d6d80c9.svg`.
- **Symptom**: Master immediately spotted the fake Antigravity logo in the top-left sidebar header.
- **Root cause**: Skipped checking `web/ui/brand/brand-sprite.0d6d80c9.svg` before adding the compact brand icon button.
- **Fix / rule**: Use the exact verbatim `<path>` from `web/ui/brand/brand-sprite.0d6d80c9.svg` (`#csg-brand-mark`, `viewBox="0 0 180 180"`).
- **Prevention**: Before embedding any brand icon or SVG, grep `web/ui/brand/` and `parity/dom/live_rip/` first and copy verbatim.

## 2026-12-28 - Fabricated inline-styled #csg-ssh-host-bar and #csg-ssh-host-menu UI
- **What went wrong**: Added fabricated inline-styled `#csg-ssh-host-bar` and `#csg-ssh-host-menu` elements in `web/astro/ssr_server.mjs` instead of using verbatim Antigravity `HXd` markup and Tailwind classes from `parity/reverse/bundles/main.js`.
- **Symptom**: Master flagged the SSH dropdown button UI as fabricated (`SSH: edge` styling did not match real Antigravity).
- **Root cause**: Built a custom inline-styled button and popover instead of copying `function HXd({sshRemote:a})` from `parity/reverse/bundles/main.js`.
- **Fix / rule**: Replace fabricated `#csg-ssh-host-bar` / `#csg-ssh-host-menu` styling with verbatim Antigravity `HXd` markup and Tailwind classes (`compiled_tailwind.css` / `live.css`), defaulting to `devbox`.
- **Prevention**: Check `parity/reverse/bundles/main.js` and `parity/dom/live_rip/` for any matching component before writing wrapper DOM or inline styles.

## 2026-12-28 - Reparenting #agy-sidebar-usage-section stretched Usage table over entire chat
- **What went wrong**: `enhanceHeaderAndSsh` in `web/astro/ssr_server.mjs` (lines 1379-1425) reparented `#agy-sidebar-usage-section` and copied `bestCard.className` onto it; also shipped without clicking the top-right Usage toggle button open in headless Chrome.
- **Symptom**: Opening the Usage card in the right sidebar stretched the entire Usage table full-width right across the chat thread (`media_1798489192119_07f207d7.png`).
- **Root cause**: `live.js:35362-35428` and `live.css:6039-6069` already render `#agy-sidebar-usage-section` as its own bordered card inside the right sidebar; walking up from `Overview` matched an outer full-width container and overwrote `usageSec.className`.
- **Fix / rule**: Delete the `#agy-sidebar-usage-section` reparenting block and `display:none` override from `web/astro/ssr_server.mjs`, letting `live.js` and `live.css` own it natively.
- **Prevention**: Never reparent or overwrite `className` on `live.js`-managed sections; always click interactive toggles open in headless Chrome and inspect the open-state screenshot before shipping.

## 2026-12-28 - Invented #csg-downloads-menu instead of wiring real #csg-install-modal
- **What went wrong**: `#tabstrip-downloads-btn` in `web/astro/ssr_server.mjs` opened an invented `#csg-downloads-menu` with a transcript `.md` export and blank GitHub `/releases` link instead of the existing `#csg-install-modal` (`window.csgOpenInstallModal`) with `curl -fsSL https://raw.githubusercontent.com/Fracital/CantSeeGravity/main/install.sh | sh` from `web/ui/shell/shell_hydrate.js:1680-1804`.
- **Symptom**: Master clicked the top-right Download button and saw an invented transcript menu and blank GitHub releases link instead of the install modal with the `.sh` command.
- **Root cause**: Skipped grepping `web/ui/shell/shell_hydrate.js` for the existing `openInstallModal` implementation before wiring `#tabstrip-downloads-btn`.
- **Fix / rule**: Delete `#csg-downloads-menu`, `closeDownloadsMenu`, `exportActiveTranscript`, and `toggleDownloadsMenu` from `web/astro/ssr_server.mjs`, and port the verbatim `#csg-install-modal` (`window.csgOpenInstallModal`) directly on `#tabstrip-downloads-btn` click.
- **Prevention**: Always grep `web/ui/` for existing modals and handlers before wiring any button in `web/astro/ssr_server.mjs`.

## 2026-12-29 - Policer killed wasm-decoupler for silent/idle-unfinished threshold breach
- **What went wrong**: Worker `wasm-decoupler` (brief #296 at 2026-12-29 18:00:44) edited `src/uikit/mcp/csg_uikit_mcp_hub.c` (mtime 18:02:49) and `src/uikit/onboarding/csg_uikit_onboarding.c` (mtime 18:02:50), then entered `waiting` without posting `[done]` or any board message.
- **Symptom**: At 18:04:22, silent time was ~218s (threshold `maxSilentMs` = 180s) and idle-unfinished time after last file edit was ~92s (threshold `maxIdleUnfinishedMs` = 60s), with zero active CantSeeGravity build/ctest processes and `last_post_seq: None`.
- **Root cause**: Worker parked on `swarm_wait` after partial edits without running/reporting CTest/WASM verification or posting `[done]`.
- **Fix / rule**: Killed `wasm-decoupler` and escalated to `@coordinator` noting the two modified files in `src/uikit/`.
- **Prevention**: Replacement worker brief must require finishing the build/CTest check and posting `@verifier-3 [done] <summary>` before calling `swarm_wait` or ending the turn.

## 2026-12-29 - Policer escalated deep-bottom-band-menus for maxSilentMs breach; coordinator killed it
- **What went wrong**: Worker `deep-bottom-band-menus` (brief #374 at 2026-12-29 18:48:38) ran 435s with zero board posts (last read #377) before coordinator killed it after policer escalation #382.
- **Symptom**: Silent time 435s vs threshold `maxSilentMs` = 180s (2.4x breach), zero progress posts after #374.
- **Root cause**: Worker spent too long attempting all 4 tasks + headless Chrome captures under host load without posting a mid-run update or splitting into smaller pieces.
- **Fix or rule**: Escalated to `@coordinator` (#380, #382); coordinator killed `deep-bottom-band-menus`.
- **Prevention**: Replacement briefs for multi-item visual debugging should require a short board progress post before 150s or cap scope to 1-2 concrete items per worker.

- 2026-12-29 | Systemic UI parity drift (font sizing, Jails picker, resize repositioning, reload CLS, top-right header gaps, keyboard focus) | Symptom: `text-xs`/`text-sm` rendered 11px/12px fighting hardcoded `!important` overrides; Jails popup used folder icon + "Manage Firejail Sandboxes..." instead of Projects picker mechanic; open submenus did not reposition on resize; Settings `Conversations` got stuck and lacked bold `600` selected state; reload jumped sidebar width/font weight; right sidebar overlapped top-right buttons without `>` chevron or 3-dots button; Space/Tab on buttons risked chatbar capture. | Root cause: Ad-hoc inline styles and `!important` rules layered over upstream `compiled_tailwind.css` tokens (`--text-xs: 0.6875rem`), one-shot menu positioning without `ResizeObserver`, and custom modals invented instead of mirroring Antigravity's exact picker/panel patterns. | Fix/rule: Unified canonical `--dm-text-{xs,sm,base}` scale with zero `font-size !important` in `shell_append.css`, rebuilt Jails picker 1:1 with Projects (`Search Jails`, shield-slash `No Jail`, hover gear -> Settings `JAILS`), added `ResizeObserver` + `140ms` open animations across all menus/pickers, added zero-CLS `data-csg-prepaint` + byte-1 `"No conversations"`, aligned 4px top-right button gaps + Fullscreen button, and added `tests/test_ui_parity_invariants.mjs` + 24/7 daemon audit cron. | Prevention: Run `node tests/test_ui_parity_invariants.mjs` and inspect 1440x900 Chrome screenshots side-by-side before shipping UI changes; never override upstream Tailwind font tokens with ad-hoc inline `font-size`/`font-weight` styles.

- 2026-12-29 | Policer cut `c11-coreutils-builtin` for 3 hung `test_coreutils` loops and silent/idle-unfinished breach | Symptom: 3 concurrent `/tmp/test_coreutils_{clang,gcc,clang2}` processes (PIDs 1364702, 1366263, 1366470) spun for 3m00s, 2m26s, and 2m15s at ~66-71% CPU each with no `timeout` wrapper; worker sat `waiting` with last post `#437` (19:38:36, >10m silent) and last file edit at 19:45:50. | Root cause: Infinite loop inside `csg_coreutils.c`/`csg_git_vfs.c`/`test_coreutils.c` combined with un-timed repeated test runs and waiting without posting status. | Fix/rule: Killed PIDs 1364702, 1366263, 1366470, removed `/tmp/test_coreutils_*`, and flagged `c11-coreutils-builtin` for coordinator kill/replacement. | Prevention: Always wrap C test binary runs in `timeout 15` (and cap regex/sed/awk/git loops with iteration limits) so a hang fails immediately instead of piling up background CPU burners.

- **2026-12-29 | Systemic failure: invented custom UIs instead of copying Antigravity's existing interfaces**
  - Symptom: Top-right Usage button opened a fake floating popup (`Local session ledger: 0 requests`, `gemini-2.5-pro 100%`) instead of opening the real Right Side Panel Usage view; View Usage submenu had invented `Local ledger | 0 req | 0 tok` text + Refresh button + neon green rings; MCP Hub used an invented custom layout instead of reusing the existing Plugins page layout verbatim; fonts/weights/spacing drifted because custom overrides in `shell_append.css` and `profile_dropdown.js` beat `parity/dom/live_rip/*.json` + `live.css`.
  - Root cause: Workers wrote bespoke UI shells/components from imagination instead of cloning Antigravity's real DOM/CSS (`live.css`, `parity/dom/live_rip/*.json`, `plugins_marketplace.js`) and asserting computed styles via headless Chrome.
  - Fix/rule: Delete every invented UI layer immediately. Reuse Plugins DOM/CSS verbatim for MCP, wire Usage button directly to `#aux-side-panel-wrap` Usage matrix (`live.css:6114-6183,7858-8036`), remove all invented `Local ledger` text, and run an automated computed-style diff harness (`tests/test_atom_parity.mjs`) against `parity/dom/live_rip/*.json`.
  - Prevention: Every UI worker brief must name the exact upstream/existing DOM/CSS source to copy verbatim and forbid inventing custom layouts, status dots, footers, or popups.

- **2026-12-29 | Missed overlapping top-right buttons, un-dismissable non-dimmed modals, non-verbatim git/UI icons, and unaudited permissions-level popup**
  - Symptom: `#agy-sidebar-usage-toggle-btn` overlapped `#toggle-fullscreen-btn` because `shell_append.css:914` had `padding-right: 48px !important` overriding `64px`/`72px`; `renderRemoteTrustDialog` (`shell_hydrate.js:9500-9565`) injected invented `Device & Trust` section and lacked a dimmed backdrop + click-outside dismissal; git branch and other UI icons did not match Antigravity's verbatim SVGs; permissions-level (`#csg-exec-mode-menu`) and other submenus were not audited 1:1 against `parity/dom/live_rip/*.html`.
  - Root cause: Declared done before auditing every icon against `parity/dom/live_rip/*.html`, every modal for dimmed backdrop + click-outside dismiss, and every submenu/popup (including permissions level) with headless Chrome visual inspection.
  - Fix/rule: Fix `#agy-header` `padding-right: 72px !important` and tabstrip 4px gap parity; remove `Device & Trust` from Remote Environments popup; enforce dimmed backdrop + click-outside + Escape on every modal; audit and replace every icon and every submenu/popup (including permissions level) verbatim from `parity/dom/live_rip/`.
  - Prevention: Always verify every header button rect (zero overlap, equal gaps), every modal backdrop/click-dismiss, every icon SVG path against `parity/dom/live_rip/`, and screenshot every popup/submenu before shipping.

## 2026-12-30: 36px bottom alpha=0 band from fixed tabstrip inside #csg-viewport and white #mcp-button SVG

- What went wrong: On 1440x900 headless Chrome screenshots of `dist/web/`, rows `y=864..899` rendered transparent (`alpha=0` on canvas, `alpha=153` on sidebar), cutting off the bottom edge of the page, and `#mcp-button svg` rendered white (`rgb(236, 236, 239)`) while `#mcp-button > span.truncate` and `#plugins-button svg` rendered magenta (`rgb(220, 59, 141)`).
- Symptom: `home-1440.png` showed a 36px white/transparent bottom strip (previously misclassified as a Software Skia artifact) and inconsistent MCP icon color.
- Root cause: `#agy-browser-tabstrip` (`position: fixed; z-index: 99980; isolation: isolate`) was nested inside `#csg-viewport` (offset `y=36` by `#root`'s `padding-top: 36px`), causing the fixed layer to clip the backdrop compositing surface to `y=0..864`; moving it first inside `#root` hit `bundle.css:25250` `#root > div:first-child { height: 100% !important }`. Separately, `web/ui/shell/shell_append.css:1301-1307` omitted `#mcp-button`, `#mcp-button > span.truncate`, and `#mcp-button svg` from the `html.agy-custom-theme-active` `--agy-theme-link` rule block.
- Fix or rule: Moved `#agy-browser-tabstrip` to sit after `#csg-viewport` as a direct child of `#root` in `web/ui/shell/build_shell.mjs`, changed `#agy-browser-tabstrip.agy-tabstrip--top` from `position: fixed !important` to `position: absolute !important` in `web/ui/shell/shell_append.css:204`, and added `#mcp-button`, `#mcp-button > span.truncate`, and `#mcp-button svg` to `web/ui/shell/shell_append.css:1301-1310`.
- Prevention: Check bottom-row PNG mode (`RGB` vs `RGBA`) and pixel alpha at `y=height-1` in screenshot audits rather than dismissing `alpha=0` bands as headless Skia artifacts, and keep every sidebar `<a>` link in the same `html.agy-custom-theme-active` selector block.

## 2026-12-30: Hidden #toggle-aux-sidebar on McpHub shifted top-right header buttons by 32px

- What went wrong: Switching from Plugins to MCP Hub hid `#toggle-aux-sidebar`, causing `#agy-sidebar-usage-toggle-btn` and `#toggle-fullscreen-btn` to shift right by 32px.
- Symptom: `mcp-1440.png` showed only 2 icons (Usage, Fullscreen) in the top-right cluster while `plugins-1440.png` showed 3 icons (Usage, Fullscreen, Side Panel).
- Root cause: `web/ui/shell/shell_append.css:332` included `body[data-csg-destination="McpHub"] #toggle-aux-sidebar` inside the conversation-only `display: none !important;` rule block.
- Fix or rule: Removed `body[data-csg-destination="McpHub"] #toggle-aux-sidebar` from `web/ui/shell/shell_append.css:330-335`.
- Prevention: Verify top-right cluster rects (`usage`, `fullscreen`, `aux`) match with 0px shift across every sidebar route (NewRun, Plugins, MCP Hub, Automations, Conversation).

## 2026-12-30: rsync --delete wiped dist/web/ui/components/ after stage_ui_modules.mjs

- What went wrong: Running `rsync -a --delete --exclude='*.br' --exclude='*.gz' web/ui/ dist/web/ui/` after `node scripts/stage_ui_modules.mjs` deleted all 10 staged `.mjs` modules under `dist/web/ui/components/` (including `overview_aux_panel.mjs` and `settings_dialog.mjs`).
- Symptom: Clicking `#settings-button` or pressing `Ctrl+,` against local `dist/web/` silently failed to open `#csg-settings-dialog` (`Failed to fetch dynamically imported module: /ui/components/overview_aux_panel.mjs`); live `https://kali.best/` only survived on stale edge cache (`age: 45271`).
- Root cause: `scripts/stage_ui_modules.mjs` copies `web/astro/src/components/*.mjs` into `dist/web/ui/components/`, which does not exist under `web/ui/`.
- Fix or rule: Re-ran `node scripts/stage_ui_modules.mjs` to restore all 10 modules, verified `#csg-settings-dialog` opens (`General`, `Conversations`, `JAILS` section all render cleanly with `consoleErrors: []`), and redeployed `dist/web` to Cloudflare Pages.
- Prevention: Always run `node scripts/stage_ui_modules.mjs` after any `rsync` (or pass `--exclude='components/'`), and verify `dist/web/ui/components/settings_dialog.mjs` exists before deploying.

## 2026-12-30: Empty-state Add Project button rendered on desktop instead of mobile-only

- What went wrong: `renderProjects()` in `web/ui/shell/shell_hydrate.js:3169` rendered the `Add Project` button (`[data-action="empty-add-project"]`) on desktop sidebars instead of keeping it mobile-only, and `#projects-section-header button > span` was not included in the 50% muted resting color rule.
- Symptom: Master's side-by-side screenshot showed an unrequested `Add Project` button beside `No projects yet` on desktop and a brighter/shorter `Projects` header bar compared to real Antigravity.
- Root cause: Misinterpreted master's request for a mobile `Add Project` button by rendering `[data-action="empty-add-project"]` unconditionally with no desktop `display: none` rule; omitted `> span` child selector in `shell_append.css:1386-1400`.
- Fix or rule: Added `#csg-projects-list [data-action="empty-add-project"] { display: none !important; }` in `web/ui/shell/shell_append.css`, restored `display: inline-flex !important` inside `@media (max-width: 767px)` in `web/ui/mobile/responsive_mobile.css`, tagged the button `csg-mobile-only-add-project`, set `Projects` header `min-height: 28px`, and added `> span` to the 50% muted color rule.
- Prevention: Verify empty-state mobile helpers are hidden at `1440x900` (`0x0` rect) and visible at `390x844` before shipping.

## 2026-12-30: Live browser/Puter chat turns used legacy divs without reply actions

- What went wrong: `appendChatTurn()` in `web/ui/shell/shell_hydrate.js` rendered raw `.csg-msg-user` / `.csg-msg-assistant` divs with no `<fieldset aria-label="Response actions">` toolbar, no hover user Copy/Undo buttons, and un-constrained bubble width.
- Symptom: Master's screenshot of a live Puter reply (`asdsa` / `It looks like your message might be a typo...`) showed a wide stretched user bar and zero reply action buttons (Copy, Fork, Good/Bad response, timestamp).
- Root cause: Only `chat_thread_turns.mjs` / `chat_renderer.js` emitted the verbatim Antigravity user-bubble and response-actions DOM; the browser/Puter/API-key path in `shell_hydrate.js` bypassed them.
- Fix or rule: Upgraded `appendChatTurn()` and `appendStructuredTurn()` fallback in `web/ui/shell/shell_hydrate.js` to emit verbatim `.agy-user-bubble-frame` / `.agy-user-bubble` (compact `fit-content` right-aligned) and `<fieldset aria-label="Response actions">` (`action-copy`, `action-fork`, `action-thumb-up`, `action-thumb-down` + timestamp), revealed on non-empty stream completion, with delegated Copy/Feedback/Fork/Undo handlers and matching CSS in `web/ui/shell/shell_append.css`.
- Prevention: Test a real browser-sent user+assistant turn visually at `1440x900` whenever touching chat rendering so both SSR/backend and Puter/API-key paths stay 1:1 with Antigravity.

## 2026-12-30: Usage popover font drift, unstyled markdown blocks, and Firejail web host label

- What went wrong: `[data-agy-usage-popover='1']` (`profile_dropdown.js:302`) and `[data-agy-usage-modal='1']` (`usage_modal.js:157`) hardcoded `'Google Sans', Roboto, ...` and `13px`; `[data-markdown-root]` lacked `pre`/`table`/`blockquote`/`hr` surface rules; `firejail_layer.js` rendered `"This Computer (running directly without a sandbox)"` and `"Local"` on web plus 8 `#2F71E3` fallbacks.
- Symptom: `test_atom_parity.mjs` flagged `[HIGH]` `[role="dialog"]` `fontFamily`/`fontSize` diffs; `chat-md-1440.png` showed unstyled naked `<pre>` and `<table>` elements; `settings-firejail-1440.png` showed `"This Computer"` on web.
- Root cause: Missing `isBrowserWebRuntime()` guard in `firejail_layer.js`, leftover hardcoded font strings in `profile_dropdown.js`/`usage_modal.js`, and missing markdown block rules in `shell_append.css`.
- Fix or rule: Switched both usage popover/modal rules to `var(--font-sans, ...)` and `14px`, added crisp `[data-markdown-root]` `pre`/`table`/`blockquote`/`hr` styling in `shell_append.css`, replaced Firejail web host labels with `"Browser"` / `"Dusk VFS + WASM browser sandbox"` (keeping `"This Computer"` for Node/desktop), and replaced all 8 `#2F71E3` fallbacks with `#d6006c`.
- Prevention: Visually audit rich markdown replies and Firejail Settings in Chrome alongside `test_atom_parity.mjs`.

## 2026-12-30: Sidebar snap, dead top-left/more menu animations, and Puter overriding profile name

- What went wrong: Left sidebar snapped shut/open without animating; `#app-logo-menu-trigger`, logo submenus, `#titlebar-more-menu`, and MCP modals had zero entrance animations; `.agy-overlay` clipped `#app-logo-menu` submenus; `#csg-popover-anim-style` clobbered spring curves; Puter sign-in replaced `Darcy Reed` with `ading2210` and `Guest` with `Puter`.
- Symptom: Instant sidebar collapse/expand, static menus on click/hover, clipped File/Zoom submenus, missing `.is-closing` modal exits, and wrong corner display name/badge after Puter login.
- Root cause: Upstream `live.css` set `display:none !important` on collapsed `[aria-label="Sidebar"]` and `shell_append.css` set `flex-basis:0 !important` (winning over `width` transition); bare logo menu divs lacked `.agy-overlay`/`data-open`/`overflow:visible !important`; `#titlebar-more-menu` lacked `data-open` and `--transform-origin`; `openPopover()` injected a later `<style>` block overriding spring keyframes; `profile_dropdown.js` favored provider usernames and `"Puter"` over the local profile.
- Fix or rule: Beat `live.css` on desktop, removed `flex-basis:0 !important`, fixed inner `#sidebar-pane` width with `translate3d` slide, kept right-side `row-reverse` during collapse, smoothed `#aux-side-panel-wrap` border/bg/width transitions, wired 1-axis `160ms cubic-bezier(0.34,1.35,0.64,1)` spring animations across logo/submenus/more/downloads/popovers/pickers/context menus/modals/mobile sheets, added `overflow:visible !important` on `#app-logo-menu`, removed `#csg-popover-anim-style`, moved Escape before `menuItems` guard in `openPopover()`, added 140ms `.is-closing` exits and mobile sheet/hitbox fixes, and preserved local `Darcy Reed` display name with `Guest` default, real-tier upgrade (`Pro`/`Ultra`/etc.), and inline pencil editing in `#agy-account-menu`.
- Prevention: Sample intermediate animation frames (width/opacity/animationName) and inspect open submenu screenshots in headless Chrome before deploying UI animation fixes.

## 2026-12-30: Global theme link rule forced pink onto Plugins/MCP Hub tabs and card titles

- What went wrong: `html.agy-custom-theme-active a:not(.agy-tabstrip-action):not([role="tab"])` in `web/ui/settings/theme_presets.js:682` (baked into `#agy-theme-style`) forced `#dc3b8d` (`rgb(220, 59, 141)`) onto `[data-testid="plugins-tabs"] > a`, `[data-testid="mcp-hub-tabs"] > a`, and `[data-testid="customization-card"] a` titles; `shell_hydrate.js:10947` also hardcoded `color:var(--agy-theme-link,#ea7873)` inline.
- Symptom: `cron2_plugins_1440.png` and `cron2_mcp_1440.png` showed pink tab labels (`Marketplace`/`Installed`/`Updates`, `All`/`Connected`/`Local`) and pink card titles (`Google Docs`, `IDA Pro`, `Roblox Studio`, `holyWisp`) instead of real Antigravity's white/muted foreground (`rgb(255,255,255)` / `rgb(188,189,198)` in `parity/dom/live_rip/plugins.json`).
- Root cause: Broad `a` selector in `theme_presets.js` used `!important` without excluding `.text-foreground`, segmented tab pills, or card title links.
- Fix or rule: Excluded `.text-foreground`, `[data-testid="plugins-tabs"] > a`, `[data-testid="mcp-hub-tabs"] > a`, and `[data-testid="customization-card"] a` from `theme_presets.js:682-686`, set explicit `--muted-foreground` / `--foreground` with `text-decoration: none` in `shell_append.css` and `mcp_hub.css`, and replaced the inline style in `shell_hydrate.js:10947`.
- Prevention: Compare live rendered screenshots of Plugins and MCP Hub against `parity/dom/live_rip/plugins.json` whenever changing global `a` link theme selectors.
