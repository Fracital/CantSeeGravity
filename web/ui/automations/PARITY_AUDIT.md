# Automations & Scheduled Runs Parity Audit (`automations-0001..automations-0037`)

Every value below is grounded in `/home/dev/src/cantseegravity/parity/`. Items not present in the live DOM capture (`02_automations.png` was captured on the empty Automations view, and `02_automations.json` recorded `overlay.count = 0` because clicking `Automations` navigates to `/sidecars` rather than opening a floating overlay) are grounded in the stock React bundle `parity/reverse/bundles/main.js` and `parity/assets/fetched/i18n/en.json`, with layout rects absent from `geometry.json` explicitly marked **DESIGN**.

## 1. Surface Enumeration & Geometry Table (Viewport `1829 x 983`)

| Surface / Element | Provenance | Artifact & Locator | Exact Rect (`x, y, w, h`) |
|---|---|---|---|
| Root viewport shell | **CAPTURED** | `parity/dom/geometry.json` `geo[0]` | `0, 0, 1829, 983` |
| Left sidebar (`bg-sidebar`) | **CAPTURED** | `parity/dom/geometry.json` `geo[10]` | `0, 0, 256, 983` |
| Sidebar nav container (`sidebar-navigation-items`) | **CAPTURED** | `parity/dom/geometry.json` `geo[13]` | `8, 40, 240, 104` |
| Automations sidebar button (`automations-button`) | **CAPTURED** | `parity/dom/geometry.json` `geo[20]`, `controls.json[0]`, `live_dom.json`, `main.js:L22878` | `8, 76, 240, 32` (center `128, 92`) |
| Automations button icon (`ScheduleRoundedIcon`) | **CAPTURED** | `parity/dom/geometry.json` `geo[23]`, `parity/assets/fetched/main.js @3095005` | `18, 84, 16, 16` |
| Automations button label (`span.truncate`) | **CAPTURED** | `parity/dom/geometry.json` `geo[25]` | `42, 82, 81.6, 20` |
| Automations credential status dot (`automations-status-dot`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L22877` (`h-2 w-2 rounded-full bg-warning / bg-error`) | `230, 88, 8, 8` (**DESIGN** rect inside `geo[20]`) |
| Main Automations inset view (`sidecars-view`) | **CAPTURED** | `parity/dom/geometry.json` `geo[781]`, `02_automations.png`, `02_automations.json`, `main.js pLe` | `257, 40, 1564, 935` |
| Automations header (`Automations`, `Create with Prompt`, `+ New`) | **CAPTURED** (visual + markup) | `parity/screenshots/02_automations.png`, `main.js pLe` (`max-w-[880px]`) | `631, 72, 816, 36` (**DESIGN** computed from `max-w-[880px]` centered in `1564px`) |
| Empty state (`sidecar-list-empty`: "No automations yet") | **CAPTURED** (visual + markup) | `parity/screenshots/02_automations.png`, `main.js pLe`, `i18n/en.json` `3041351647527259111` / `1773712485726986320` | `643, 198, 448, 72` (**DESIGN** rect) |
| Automation list (`sidecar-list`, `automation-group`, `sidecar-row`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23770-23795` (`grid-cols-[minmax(0,1fr)_150px_150px_112px]`, `min-h-[52px]`) | `631, 176, 816, 420` (**DESIGN** rect) |
| Per-automation detail pane (`automation-detail-page`, `sidecar-detail`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23750-23768` (`max-w-[880px]`) | `631, 40, 880, 895` (**DESIGN** rect) |
| Settings pipeline & schedule editor (`automation-settings`, `automation-schedule-editor`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23650-23691` (`KJe`, `hKe`) | `663, 160, 816, 264` (**DESIGN** rect) |
| Instructions / Command / Raw Args cards | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23685-23701` (`iKe`, `jKe`, `kKe`, `lKe`) | `663, 444, 816, 312` (**DESIGN** rect) |
| Run history list (`automation-runs`, `automation-run`, `automation-status`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23702-23709` (`mKe`, `nKe`, grid `16px 168px minmax(0,1fr) 16px`) | `663, 768, 816, 160` (**DESIGN** rect) |
| Create / Edit automation flow (`new-sidecar-modal`, `automation-kind-toggle`) | **CAPTURED** (markup/CSS) | `parity/reverse/bundles/main.js:L23805-23865` (`oLe`, `max-w-2xl`) | `703, 40, 672, 680` (**DESIGN** rect) |

## 2. Checklist Mapping (`automations-0001..automations-0037`)

All 37 PARITY rows in `docs/checklist/feature_parity.json` are implemented across `web/ui/automations/` and `src/uikit/automations/`:

- `automations-0001`: `automations-button` (`index.html`, `csg_uikit_automations.c` node `3`, rect `8,76,240,32`)
- `automations-0002`: `sidecars-view` route surface (`index.html`, `csg_uikit_automations.c` node `5`)
- `automations-0003`: Visual baseline `02_automations.png` (`automations.css`, `index.html`, `?empty=1` / `02_empty` mode)
- `automations-0004..0005`: `automation-command`, `automation-command-text` (`automations.js`, nodes `38..39`)
- `automations-0006..0009`: `automation-detail-error`, `automation-detail-page`, `automation-error`, `automation-group` (`automations.js`, nodes `26, 25, 17, 13`)
- `automations-0010..0014`: `automation-instructions`, `automation-instructions-edit`, `automation-instructions-markdown`, `automation-instructions-reads`, `automation-instructions-text` (`automations.js`, nodes `33..37`)
- `automations-0015`: `automation-kind-toggle` (`automations.js`, node `47`)
- `automations-0016..0018`: `automation-last-run`, `automation-last-run-error`, `automation-last-run-starting` (`automations.js`, nodes `19..21`)
- `automations-0019..0021`: `automation-model-unavailable`, `automation-name`, `automation-next-run` (`automations.js`, nodes `29, 15, 18`)
- `automations-0022..0023`: `automation-raw-args`, `automation-raw-args-text` (`automations.js`, nodes `40..41`)
- `automations-0024..0028`: `automation-restart`, `automation-run`, `automation-run-now`, `automation-runs`, `automation-runs-all` (`automations.js`, nodes `23, 44, 22, 42, 43`)
- `automations-0029..0033`: `automation-schedule-editor`, `automation-settings`, `automation-settings-cancel`, `automation-settings-edit`, `automation-settings-save` (`automations.js`, nodes `30, 27, 32, 28, 31`)
- `automations-0034..0035`: `automation-status`, `automation-untrusted-warning` (`automations.js`, nodes `45, 16`)
- `automations-0036..0037`: `automations-button`, `automations-status-dot` (`index.html`, nodes `3..4`)

## 3. Runtime & Orchestrator Event Contract

Aligned with `parity/reverse/bundles/main.js` and `@orchestrator`'s wire contract (`src/orchestrator/csg_orchestrator_proto.h`, `csg_orchestrator.h`):

- **Execution kinds (`automation-kind-toggle`)**: `local`, `cloud`
- **Trigger types**: `cron` (5-field expression + optional `CRON_TZ=<IANA>`), `event` (cloud event triggers), `manual` (always-on command sidecars)
- **Recurrence modes (`automation-schedule-editor`)**: `hourly`, `hours` (`2, 3, 4, 6, 8, 12`), `daily`, `weekdays` (`1-5`), `days` (custom day-of-week bitset), `monthly` (`1..28`)
- **Sidecar status enum (`SidecarStatus`)**: `UNSPECIFIED (0)`, `RUNNING (1)`, `STOPPED (2)`, `ERRORED (3)`, `BACKOFF (4)`, `STARTING (5)`
- **Run history outcomes (`automation-status`) mapped to `@orchestrator` (`csg_orchestrator_proto.h`)**:
  - `ok` <- `CSG_ORCH_RUN_IDLE (1)` + `CSG_ORCH_STEP_DONE (3)`
  - `running` <- `CSG_ORCH_RUN_RUNNING (2)` / `CSG_ORCH_RUN_BUSY (4)` / `CSG_ORCH_STEP_RUNNING (2)`
  - `needsInput` <- `CSG_ORCH_STEP_WAITING (9)` (`needs_attention == true`)
  - `failed` <- `CSG_ORCH_STEP_ERROR (7)` / `CSG_ORCH_STYPE_ERROR_MESSAGE (17)`
  - `starting` <- `CSG_ORCH_STEP_PENDING (1)` / `CSG_ORCH_STEP_QUEUED (11)` (`CSG_ORCH_MSG_START_CASCADE`)
  - `unknown` <- `CSG_ORCH_RUN_UNSPECIFIED (0)`
- **Failure / retry banner (`Retry now` action)**: **DESIGN** extension layered onto `SidecarStatus.BACKOFF` / `ERRORED` so failed scheduled runs can be retried inline from the detail pane.
- **IPC / Routes**: `parity/reverse/js_analysis/routes.json` lists 10 routes; in `main.js`, Automations routes are `/sidecars`, `/sidecars/$sidecarId`, and `/sidecars/triggers/$triggerId`.
