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
