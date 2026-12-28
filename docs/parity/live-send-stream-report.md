# Live daily-driver tab-switch, composer, and SSE E2E report

- Date: 2026-12-28T03:52:58Z
- Target: `https://cantseegravity.int.eli.gift/` (viewport `1829x983`, headless Chrome via CDP)
- Harness: `parity/verify/verify_live_send_stream.mjs`
- Command: `flock -x -w 180 /tmp/csg-chrome.lock timeout 160 node parity/verify/verify_live_send_stream.mjs`
- Result: PASS (`exit 0`, `failures: 0`, `consoleErrors: 0`, `pageErrors: 0`, `sendPostRequests: 0`)

## Summary table

| Check | Result | Measured detail |
| --- | --- | --- |
| Pinned tabs discovery | PASS | 14 pinned tabs found; all 5 targets matched |
| Rapid tab switches (5 tabs x 2 rounds) | PASS | 10/10 settled, latency 1317-5158 ms (median 3499 ms), max CLS 0.063429 |
| DOM turn cap (<= 160 turns per chat) | PASS | Max 27 DOM turns (`lil xan`), range 1-27 |
| Duplicate live status banners | PASS | 0 duplicates across all 10 switches |
| Cross-chat bleed | PASS | 0 bleed across all 10 switches (`threadCount=1`, `activeTabId == threadCid == urlCid`, unique fingerprints) |
| Composer draft typing | PASS | `#csg-shell-prompt` accepted `"draft line one"`, height 40 px |
| Composer Shift+Enter newline | PASS | `Shift+Enter` keydown `defaultPrevented=false`, 0 send POSTs; multiline `"draft line one\ndraft line two"`, auto-grow 40 px -> 64 px |
| Composer `@` mention popup | PASS | Visible above composer (`x=656, y=635, w=768, h=238`), 159 options |
| Composer `/` slash menu | PASS | Visible above composer (`x=656, y=635, w=768, h=238`), 46 options |
| Send button enablement | PASS | Disabled when empty (`true`), enabled on draft (`true`), disabled after clear (`true`) |
| SSE `/api/conversations/stream` | PASS | HTTP 200 on `https://cantseegravity.env.int.eli.gift/api/conversations/stream`, `text/event-stream; charset=utf-8`, `private, no-store, no-cache, must-revalidate, max-age=0`, 6 events (`meta`, 5x `turn`) in 105 ms |
| Console / page errors | PASS | 0 console errors, 0 uncaught page exceptions |
| Production chat spam guard | PASS | 0 POST requests to send endpoints |

## Tab-switch matrix (10 switches)

| Switch | Round | Tab | Latency (ms) | CLS | DOM turns | User / Agent | Live status / Glimmer | Dup banners | Bleed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | cantseegravity | 2688 | 0.000000 | 22 | 2 / 20 | 0 / 1 | 0 | false |
| 2 | 1 | lil xan | 2482 | 0.000457 | 27 | 5 / 22 | 0 / 0 | 0 | false |
| 3 | 1 | powerMouse | 3516 | 0.001857 | 6 | 2 / 4 | 1 / 1 | 0 | false |
| 4 | 1 | vibeos | 5158 | 0.000000 | 9 | 0 / 9 | 1 / 1 | 0 | false |
| 5 | 1 | kewl | 3330 | 0.000152 | 1 | 0 / 1 | 0 / 0 | 0 | false |
| 6 | 2 | cantseegravity | 1317 | 0.001857 | 15 | 1 / 14 | 0 / 0 | 0 | false |
| 7 | 2 | lil xan | 4482 | 0.001143 | 27 | 5 / 22 | 0 / 0 | 0 | false |
| 8 | 2 | powerMouse | 3826 | 0.003184 | 3 | 0 / 3 | 0 / 0 | 0 | false |
| 9 | 2 | vibeos | 3481 | 0.063429 | 9 | 0 / 9 | 0 / 0 | 0 | false |
| 10 | 2 | kewl | 4607 | 0.000000 | 1 | 0 / 1 | 0 / 0 | 0 | false |

## Notes and defects

- No app defects found in `web/ui/composer/` or `web/ui/chat/live_status_expand.js`.
- `https://cantseegravity.int.eli.gift/api/conversations/stream` returns HTTP 404 on the Astro SSR origin; `shell_hydrate.js` falls back to `ENV_API_BASE` (`https://cantseegravity.env.int.eli.gift/api/conversations/stream`), which returned HTTP 200 with strict `no-store` headers and streamed `meta` + `turn` events in 105 ms.
- In headless Chrome CDP on Linux, synthetic `Input.dispatchKeyEvent` with `Shift` modifier does not trigger OS keybinding `insertLineBreak` even when `keydown` arrives with `defaultPrevented=false`. The harness verifies `keydown` non-submission (`defaultPrevented=false`, 0 send POSTs) and exercises Blink `insertLineBreak` to confirm `#csg-shell-prompt` multiline rendering and height auto-grow (40 px -> 64 px).
