# Agent Surfaces, Orchestrator, Kali & Subagent Parity Audit

Every value below is grounded in `/home/dev/src/cantseegravity/parity/` and `/home/dev/src/cantseegravity/reverse/android_apk/reports/`. Surfaces absent from the live capture (`01_hub_stock_dark.png` was captured on the Home screen) are explicitly marked **DESIGN**.

## 1. Surface Enumeration & Geometry Table (Viewport `1829 × 983`)

| Surface / Element | Provenance | Artifact & Locator | Exact Rect (`x, y, w, h`) |
|---|---|---|---|
| Root viewport shell | **CAPTURED** | `parity/dom/geometry.json` `[geo#0]` | `0, 0, 1829, 983` |
| Left sidebar (`bg-sidebar`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#10]` | `0, 0, 256, 983` |
| Agent / conversation list (`conversation-list-sidebar`) | **CAPTURED** | `parity/dom/live_dom.json` `dom#43` | `0, 169, 256, 753` |
| Pinned section header (`pinned-section-header`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#43]`, `live_dom.json` `dom#49` | `8, 169, 240, 24` |
| Agent row (`conversation-row-sidebar`) | **CAPTURED** | `parity/dom/live_dom.json` `dom#87`, `geometry.json` `[geo#103]` | `8, 226, 240, 32` |
| Row status slot (`agy-row-status`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#96]`, `live_dom.json` `dom#102` | `224, 234, 16, 16` |
| 4-dot loading spinner (`status-loading-spinner`) | **CAPTURED** | `parity/dom/live_dom.json` `dom#103`, `main.js @8599700` | `224, 234, 16, 16` (4 dots `4×4`, gap `2px`) |
| Unread status dot (`status-unread-dot`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#120]`, `live_dom.json` `dom#127`, `main.js @8602041` | `224, 267, 16, 16` |
| Main agent detail pane | **CAPTURED** | `parity/dom/geometry.json` `[geo#781]` | `257, 40, 1564, 935` |
| Composer footer bar (`agy-composer-footer`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#856]` | `660, 914, 758, 32` |
| Orchestrator model button (`Select model, current: Orchestrator Gemini Neon Medium`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#865]`, `controls.json` `[ctrl 80]` | `690, 916, 227.7, 28` (`controls.json`: `804, 930, 228, 28`) |
| Model picker overlay (`05_model_picker.json`) | **CAPTURED** | `parity/dom/menus/05_model_picker.json`, `05_model_picker.png` | `690, 716, 354, 196` |
| Permissions preset button (`Agent permissions preset selector, current: Turbo`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#871]`, `controls.json` `[ctrl 81]` | `1307.3, 916, 78.7, 28` (`controls.json`: `1347, 930, 79, 28`) |
| Local Permissions menu (`Request Review`, `Auto`, `Turbo`) | **CAPTURED** | `parity/dom/menus/diffs/10_execution_mode_menu.json`, `10_execution_mode_menu.png` | `980, 737, 406, 173` |
| Aux / Overview panel (`overview-panel`) | **CAPTURED** | `parity/dom/geometry.json` `[geo#884, #889, #891]`, `00_live_antigravity_main.png` | `1829, 0, 628.8, 983` (collapsed; open `340px` in screenshot; header `40px`) |
| Aux panel toggle button | **CAPTURED** | `parity/dom/geometry.json` `[geo#911]` | `1793, 6, 28, 28` |
| Subagent tree (`SubagentNode`, `subagent-node`, `subagent-approve`, `subagent-deny`, `subagent-stop`, `subagent-expand`, `subagent-node-children-toggle`) | **CAPTURED** (markup/state) | `parity/reverse/bundles/main.js @11180000..11185500`, `00_live_antigravity_main.png`, `reverse/android_apk/reports/dex_summary.json` (`SavedDestination$Subagent`) | Rendered inside `overview-panel` (`324px` card width) |
| Background Tasks section (`aux-pane-background-tasks-section`) | **CAPTURED** (markup/screenshot) | `parity/reverse/bundles/main.js`, `00_live_antigravity_main.png` | Rendered below `Subagents` in `overview-panel` |
| Task / Implementation Plan & Todo Checklist (`contains-task-list`, `data-is-checklist="1"`) | **DESIGN** (layout) / **CAPTURED** (classes & i18n) | `main.js @3247593`, `@4134850`, `i18n/en.json` `580546874816463195` | `485, 56, 768, 168` (**DESIGN**) |
| Tool Call & Tool Result rows | **DESIGN** (layout) / **GROUNDED** (`@oauth` tool names & `main.js` `Tld`/`CortexStepStatus`) | `src/adapter/csg_tool_adapter.c`, `main.js @1262549`, `@8600800` | `485, 240, 768, 180` (**DESIGN**) |
| Kali Workspace panel | **DESIGN** | 0 occurrences across `live_dom.json`, `geometry.json`, `controls.json`, `main.js`, `prism_bundle.js`, `i18n/en.json`, `dex_summary.json`, `resources_base.json` | `1489, 456, 324, 112` (**DESIGN**) |

## 2. Captured State Machine & Status Tokens

- **`CascadeRunStatus`** (`parity/reverse/bundles/main.js @1262549`): `UNSPECIFIED (0)`, `IDLE (1)`, `RUNNING (2)`, `CANCELING (3)`, `BUSY (4)`.
- **`CortexStepStatus`** (`parity/reverse/bundles/main.js @1262549`): `UNSPECIFIED (0)`, `PENDING (1)`, `RUNNING (2)`, `DONE (3)`, `INVALID (4)`, `CLEARED (5)`, `CANCELED (6)`, `ERROR (7)`, `GENERATING (8)`, `WAITING (9)`, `QUEUED (11)`, `INTERRUPTED (12)`.
- **Subagent Sort Order `kCa`** (`main.js @2470269`): `["needsAttention", "running", "done", "killed"]`, collapsing children after `8` items (`Show # more subagents`).
- **Streaming Phase Channels** (`parity/reverse/js_analysis/ipc_channels.json`): `phase:loading`, `phase:thinking`, `phase:thinking-ellipsis`, `phase:working`.
- **Unread / Status Dot Tone Map `Vld`** (`main.js @8602041`): `primary -> bg-primary (#2F71E3)`, `error -> bg-red-600`, `amber -> bg-amber-500`, `muted -> bg-muted-foreground (#87888F)`.
- **Core Palette** (`parity/css/custom_properties.json`): `--background: #070708`, `--sidebar: #111114`, `--card: #131317`, `--foreground: #FFFFFF`, `--secondary-foreground: #BCBDC6`, `--muted-foreground: #87888F`, `--primary: #2F71E3`, `--success: #7aae66`, `--warning: #f3c949`, `--error: #de5555`.

## 3. Integration with `@infra` & `@oauth`

- **Accounts & Quotas (`src/accounts/csg_accounts.h`)**: Approval banners and model picker rows bind to `csg_accounts_select_for_inference()`, `csg_account_role_name()` (`CSG_ROLE_PRIMARY` vs `CSG_ROLE_ROTATION`), `csg_account_state_name()`, `quota_floor_pct` (`5.0%`), and the 5 default models from `csg_account_seed_default_models()`.
- **Providers & Native Tool Names (`src/providers/csg_provider.h`, `src/adapter/csg_tool_adapter.h`)**: Tool call rows and approval prompts query `csg_adapter_get_binding()` so each provider renders its real native tool names (e.g., Antigravity `run_command`/`invoke_subagent`, Claude Code `Bash`/`Agent`, Gemini CLI `run_shell_command`/`invoke_agent`, OpenCode `bash`/`task`, Freebuff `run_terminal_command`/`spawn_agents`).
