# Slice 23 Inventory: Remaining `src/uikit/` and `web/ui/ports/`

Scope: All `src/uikit/` and `web/ui/ports/` directories not covered by Slices 01-15:
- 13 remaining top-level `src/uikit/` directories: `agents`, `assets`, `brand`, `footer`, `grid`, `ipc`, `kali`, `mods`, `motion`, `onboarding`, `orchestrator`, `pwa`, `qr`
- All 10 `src/uikit/ports/` directories: `chat-runtime`, `ctx-app`, `ctx-chat`, `ctx-editor`, `ctx-files`, `hmr`, `mods-port`, `shortcut-runtime`, `sidebar-port`, `tabstrip-port`
- 7 remaining `web/ui/ports/` directories: `chat-runtime`, `ctx-app`, `ctx-chat`, `ctx-editor`, `ctx-files`, `hmr`, `mods-port`

Summary metrics:
- Directories audited: **30**
- Files audited: **126**
- Total lines audited: **34,252**
- Findings: **P0 = 5**, **P1 = 11**, **P2 = 7**

---

## 1. Files & Line Counts

### 1.1 Remaining `src/uikit/` Modules (48 files, 12,951 lines)

| Directory | File | Lines | Build / Runtime Wiring |
| :--- | :--- | ---: | :--- |
| `src/uikit/agents/` | `csg_uikit_agents.c` | 814 | Orphaned (not in CMake/Makefile) |
| `src/uikit/agents/` | `csg_uikit_agents.h` | 299 | Orphaned |
| `src/uikit/agents/` | `test_uikit_agents.c` | 169 | Orphaned (not in CTest) |
| `src/uikit/assets/` | `csg_uikit_assets.c` | 113 | In `CMakeLists.txt:206` (`csg_uikit_assets`) |
| `src/uikit/assets/` | `csg_uikit_assets.h` | 132 | In `CMakeLists.txt` |
| `src/uikit/assets/` | `csg_uikit_assets_data.inc` | 686 | Included by `csg_uikit_assets.c` |
| `src/uikit/assets/` | `test_uikit_assets.c` | 153 | In CTest (`csg_test_uikit_assets`) |
| `src/uikit/brand/` | `csg_uikit_brand.c` | 172 | Orphaned (not in CMake/Makefile) |
| `src/uikit/brand/` | `csg_uikit_brand.h` | 103 | Orphaned |
| `src/uikit/brand/` | `csg_uikit_brand_data.inc` | 62 | Included by `csg_uikit_brand.c` |
| `src/uikit/brand/` | `test_uikit_brand.c` | 124 | Orphaned (not in CTest) |
| `src/uikit/footer/` | `csg_uikit_footer.c` | 964 | Orphaned (not in CMake/Makefile) |
| `src/uikit/footer/` | `csg_uikit_footer.h` | 223 | Orphaned |
| `src/uikit/footer/` | `test_uikit_footer.c` | 142 | Orphaned (not in CTest) |
| `src/uikit/grid/` | `csg_uikit_grid.c` | 583 | Orphaned (not in CMake/Makefile) |
| `src/uikit/grid/` | `csg_uikit_grid.h` | 201 | Orphaned |
| `src/uikit/grid/` | `csg_uikit_grid_a.c` | 934 | Orphaned |
| `src/uikit/grid/` | `csg_uikit_grid_a.h` | 200 | Orphaned |
| `src/uikit/grid/` | `csg_uikit_grid_b.c` | 673 | Orphaned |
| `src/uikit/grid/` | `csg_uikit_grid_b.h` | 190 | Orphaned |
| `src/uikit/grid/` | `test_uikit_grid.c` | 228 | Orphaned (not in CTest) |
| `src/uikit/grid/` | `test_uikit_grid_a.c` | 144 | Orphaned (not in CTest) |
| `src/uikit/grid/` | `test_uikit_grid_b.c` | 167 | Orphaned (not in CTest) |
| `src/uikit/ipc/` | `csg_uikit_ipc.c` | 495 | Orphaned (not in CMake/Makefile) |
| `src/uikit/ipc/` | `csg_uikit_ipc.h` | 206 | Orphaned |
| `src/uikit/ipc/` | `test_uikit_ipc.c` | 168 | Orphaned (not in CTest) |
| `src/uikit/kali/` | `csg_uikit_kali.c` | 645 | Orphaned (not in CMake/Makefile) |
| `src/uikit/kali/` | `csg_uikit_kali.h` | 252 | Orphaned |
| `src/uikit/kali/` | `test_uikit_kali.c` | 183 | Orphaned (not in CTest) |
| `src/uikit/mods/` | `csg_uikit_mods.c` | 771 | Orphaned (not in CMake/Makefile) |
| `src/uikit/mods/` | `csg_uikit_mods.h` | 196 | Orphaned |
| `src/uikit/mods/` | `test_uikit_mods.c` | 149 | Orphaned (not in CTest) |
| `src/uikit/motion/` | `csg_uikit_motion.c` | 155 | In `CMakeLists.txt:296` (`csg_uikit_motion`) |
| `src/uikit/motion/` | `csg_uikit_motion.h` | 140 | In `CMakeLists.txt` |
| `src/uikit/motion/` | `csg_uikit_motion_data.inc` | 214 | Included by `csg_uikit_motion.c` |
| `src/uikit/motion/` | `test_uikit_motion.c` | 148 | In CTest (`csg_test_uikit_motion`) |
| `src/uikit/onboarding/` | `csg_uikit_onboarding.c` | 785 | Orphaned (not in CMake/Makefile) |
| `src/uikit/onboarding/` | `csg_uikit_onboarding.h` | 301 | Orphaned |
| `src/uikit/onboarding/` | `test_uikit_onboarding.c` | 170 | Orphaned (not in CTest) |
| `src/uikit/orchestrator/` | `csg_uikit_orchestrator.c` | 80 | Orphaned (not in CMake/Makefile) |
| `src/uikit/orchestrator/` | `csg_uikit_orchestrator.h` | 53 | Orphaned |
| `src/uikit/orchestrator/` | `test_uikit_orchestrator.c` | 26 | Orphaned (not in CTest) |
| `src/uikit/pwa/` | `csg_uikit_pwa.c` | 175 | Orphaned (not in CMake/Makefile) |
| `src/uikit/pwa/` | `csg_uikit_pwa.h` | 91 | Orphaned |
| `src/uikit/pwa/` | `test_uikit_pwa.c` | 79 | Orphaned (not in CTest) |
| `src/uikit/qr/` | `csg_uikit_qr.c` | 49 | In `CMakeLists.txt:337` (`csg_uikit_qr`) |
| `src/uikit/qr/` | `csg_uikit_qr.h` | 39 | In `CMakeLists.txt` |
| `src/uikit/qr/` | `test_uikit_qr.c` | 21 | In CTest (`csg_test_uikit_qr`) |

### 1.2 `src/uikit/ports/` Modules (38 files, 11,318 lines)

| Directory | File | Lines | Build / Runtime Wiring |
| :--- | :--- | ---: | :--- |
| `src/uikit/ports/chat-runtime/` | `csg_chat_runtime_strings.c` | 293 | Orphaned (not in CMake/Makefile) |
| `src/uikit/ports/chat-runtime/` | `csg_chat_runtime_strings.h` | 53 | Orphaned |
| `src/uikit/ports/chat-runtime/` | `csg_chat_runtime_wasm.c` | 83 | Standalone WASM reactor entry |
| `src/uikit/ports/chat-runtime/` | `csg_uikit_chat_runtime.c` | 760 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/chat-runtime/` | `csg_uikit_chat_runtime.h` | 370 | In `csg_web` |
| `src/uikit/ports/chat-runtime/` | `test_chat_runtime_strings.c` | 84 | Orphaned (not in CTest) |
| `src/uikit/ports/chat-runtime/` | `test_uikit_chat_runtime.c` | 171 | Orphaned (not in CTest) |
| `src/uikit/ports/ctx-app/` | `csg_uikit_ctx_app.c` | 1054 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/ctx-app/` | `csg_uikit_ctx_app.h` | 141 | In `csg_web` |
| `src/uikit/ports/ctx-app/` | `test_uikit_ctx_app.c` | 140 | Orphaned (not in CTest) |
| `src/uikit/ports/ctx-chat/` | `csg_uikit_ctx_chat.c` | 954 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/ctx-chat/` | `csg_uikit_ctx_chat.h` | 238 | In `csg_web` |
| `src/uikit/ports/ctx-chat/` | `test_uikit_ctx_chat.c` | 139 | Orphaned (not in CTest) |
| `src/uikit/ports/ctx-editor/` | `csg_uikit_ctx_editor.c` | 998 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/ctx-editor/` | `csg_uikit_ctx_editor.h` | 244 | In `csg_web` |
| `src/uikit/ports/ctx-editor/` | `test_uikit_ctx_editor.c` | 134 | Orphaned (not in CTest) |
| `src/uikit/ports/ctx-files/` | `csg_uikit_ctx_files.c` | 643 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/ctx-files/` | `csg_uikit_ctx_files.h` | 159 | In `csg_web` |
| `src/uikit/ports/ctx-files/` | `test_uikit_ctx_files.c` | 120 | Orphaned (not in CTest) |
| `src/uikit/ports/hmr/` | `csg_hmr_wasm_entry.c` | 135 | Standalone HMR WASM reactor entry |
| `src/uikit/ports/hmr/` | `csg_uikit_hmr.c` | 183 | In `csg_web` + duplicate in `csg_test_uikit_hmr` |
| `src/uikit/ports/hmr/` | `csg_uikit_hmr.h` | 69 | In `csg_web` |
| `src/uikit/ports/hmr/` | `csg_uikit_hmr_data.inc` | 79 | Included by `csg_uikit_hmr.c` |
| `src/uikit/ports/hmr/` | `test_uikit_hmr.c` | 87 | In CTest (`csg_test_uikit_hmr`) |
| `src/uikit/ports/mods-port/` | `csg_mods_port.c` | 993 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/mods-port/` | `csg_mods_port.h` | 304 | In `csg_web` |
| `src/uikit/ports/mods-port/` | `test_mods_port.c` | 189 | Orphaned (not in CTest) |
| `src/uikit/ports/shortcut-runtime/` | `csg_shortcut_runtime.c` | 331 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/shortcut-runtime/` | `csg_shortcut_runtime.h` | 154 | In `csg_web` |
| `src/uikit/ports/shortcut-runtime/` | `csg_shortcut_runtime_data.inc` | 261 | Included by `csg_shortcut_runtime.c` |
| `src/uikit/ports/shortcut-runtime/` | `test_shortcut_runtime.c` | 266 | Orphaned (not in CTest) |
| `src/uikit/ports/sidebar-port/` | `csg_sidebar_port.c` | 550 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/sidebar-port/` | `csg_sidebar_port.h` | 196 | In `csg_web` |
| `src/uikit/ports/sidebar-port/` | `csg_sidebar_port_glyphs.inc` | 170 | Included by `csg_sidebar_port.c` |
| `src/uikit/ports/sidebar-port/` | `test_sidebar_port.c` | 131 | Orphaned (not in CTest) |
| `src/uikit/ports/tabstrip-port/` | `csg_uikit_tabstrip_port.c` | 416 | In `csg_web` + `csg_ports_registry.c` |
| `src/uikit/ports/tabstrip-port/` | `csg_uikit_tabstrip_port.h` | 167 | In `csg_web` |
| `src/uikit/ports/tabstrip-port/` | `test_uikit_tabstrip_port.c` | 159 | Orphaned (not in CTest) |

### 1.3 Remaining `web/ui/ports/` Modules (40 files, 9,983 lines)

| Directory | File | Lines | Build / Shell Wiring |
| :--- | :--- | ---: | :--- |
| `web/ui/ports/chat-runtime/` | `PORT_TABLE.md` | 41 | Doc |
| `web/ui/ports/chat-runtime/` | `chat_runtime.css` | 76 | Standalone harness only |
| `web/ui/ports/chat-runtime/` | `chat_runtime.js` | 529 | Standalone harness only (not in shell) |
| `web/ui/ports/chat-runtime/` | `chat_runtime_strings.js` | 143 | Standalone harness only |
| `web/ui/ports/chat-runtime/` | `index.html` | 66 | Standalone harness |
| `web/ui/ports/chat-runtime/` | `test_chat_review_diff.mjs` | 107 | Node test |
| `web/ui/ports/chat-runtime/` | `test_chat_runtime_headless.mjs` | 271 | Node test |
| `web/ui/ports/chat-runtime/` | `test_chat_runtime_strings.mjs` | 70 | Node test |
| `web/ui/ports/ctx-app/` | `MENU_PARITY_TABLE.md` | 90 | Doc |
| `web/ui/ports/ctx-app/` | `ctx_app.css` | 78 | Standalone harness |
| `web/ui/ports/ctx-app/` | `ctx_app_menus.js` | 903 | Copied in `Makefile:95`; not imported in shell |
| `web/ui/ports/ctx-app/` | `index.html` | 16 | Standalone harness |
| `web/ui/ports/ctx-app/` | `test_ctx_app_menus.mjs` | 113 | Node test |
| `web/ui/ports/ctx-chat/` | `MENU_PARITY_TABLE.md` | 125 | Doc |
| `web/ui/ports/ctx-chat/` | `ctx_chat.css` | 151 | Standalone harness |
| `web/ui/ports/ctx-chat/` | `ctx_chat_menus.js` | 1232 | Standalone harness (not in shell) |
| `web/ui/ports/ctx-chat/` | `index.html` | 55 | Standalone harness |
| `web/ui/ports/ctx-chat/` | `test_ctx_chat.mjs` | 209 | Node test |
| `web/ui/ports/ctx-editor/` | `MENU_PARITY.md` | 97 | Doc |
| `web/ui/ports/ctx-editor/` | `ctx_editor.css` | 104 | Standalone harness |
| `web/ui/ports/ctx-editor/` | `ctx_editor_helper.js` | 594 | Standalone harness (not in shell) |
| `web/ui/ports/ctx-editor/` | `ctx_editor_registry.js` | 335 | Standalone harness |
| `web/ui/ports/ctx-editor/` | `index.html` | 57 | Standalone harness |
| `web/ui/ports/ctx-editor/` | `test_ctx_editor.mjs` | 120 | Node test |
| `web/ui/ports/ctx-editor/` | `test_ctx_editor_cdp.mjs` | 264 | CDP test |
| `web/ui/ports/ctx-files/` | `MENU_PARITY.md` | 106 | Doc |
| `web/ui/ports/ctx-files/` | `ctx_files.css` | 154 | Standalone harness |
| `web/ui/ports/ctx-files/` | `ctx_files_menus.js` | 803 | Standalone harness (not in shell) |
| `web/ui/ports/ctx-files/` | `index.html` | 65 | Standalone harness |
| `web/ui/ports/ctx-files/` | `test_ctx_files.mjs` | 75 | Node test |
| `web/ui/ports/ctx-files/` | `test_ctx_files_live.mjs` | 241 | Live CDP test |
| `web/ui/ports/hmr/` | `hmr_client.js` | 710 | Dev-only (`tools/hmr/dev_server.mjs`) |
| `web/ui/ports/hmr/` | `hmr_probe.css` | 48 | Dev-only |
| `web/ui/ports/hmr/` | `hmr_probe_surface.js` | 71 | Dev-only |
| `web/ui/ports/hmr/` | `index.html` | 83 | Dev-only |
| `web/ui/ports/mods-port/` | `MODS_PORT_TABLE.md` | 35 | Doc |
| `web/ui/ports/mods-port/` | `index.html` | 15 | Standalone harness |
| `web/ui/ports/mods-port/` | `mods_port.css` | 381 | Standalone harness |
| `web/ui/ports/mods-port/` | `mods_port.js` | 810 | Standalone harness (not in shell) |
| `web/ui/ports/mods-port/` | `test_mods_port.mjs` | 124 | Node test |

---

## 2. Implemented & Verified Capabilities

- **Zero-allocation static-const C11 VDOM descriptors**: All 23 C11 surface modules (`src/uikit/*` and `src/uikit/ports/*`) define static `const csg_uikit_surface_t` descriptors with zero heap allocations (`alloc_count == 0`) and zero idle timers.
- **Complete 10-port registration in `csg_web`**: `src/web/csg_ports_registry.c` registers all 10 `src/uikit/ports/*` surfaces (`CSG_SURF_ID_TABSTRIP_PORT` through `CSG_SURF_ID_HMR`) into `csg_vdom_register_surface()`.
- **Verified asset/token/motion/QR descriptors in CTest**:
  - `src/uikit/assets/` (`csg_test_uikit_assets`): 155 dark/light CSS custom properties, 88 SVG icon entries, 100 font descriptors, SHA-256 verified manifest.
  - `src/uikit/motion/` (`csg_test_uikit_motion`): 45 keyframes, 18 cubic-bezier curves, 51 transitions, 32 animations, 10 interaction states; seasonal Santa hat strictly OFF by default (`CSG_UIKIT_MOTION_SEASONAL_HAT_DEFAULT = 0`).
  - `src/uikit/qr/` (`csg_test_uikit_qr`): 8-node QR Sync & Device Trust VDOM surface.
- **Grid layout & zoom math parity (`src/uikit/grid/csg_uikit_grid.c`)**: Pure zero-alloc layout clamping, virtualizer overscan (`10`), 4-mode layout rotation (`SINGLE`, `SPLIT_H`, `SPLIT_V`, `AUX_DOCKED`), and exact `hubZoom.js` (`1.2^level`, step `0.5`, clamp `[0.25, 5.0]`).
- **CSG1 wire codec & transport helpers (`src/uikit/kali/csg_uikit_kali.c`)**: Big-endian 8-byte header (`magic=0x4B4C`, `op`, `gate`, `scan_id`, `len`) with bounds-checked encode/decode over `CSG_CHAN_RELIABLE_ORDERED`.
- **HMR snapshot/rehydrate pipeline (`src/uikit/ports/hmr/` + `web/ui/ports/hmr/`)**: 32-byte versioned binary snapshot (`CSGH` magic, schema version check, non-rehydratable flag) with FOUC-free CSS hot swap (`insertBefore` + `void nextStyle.sheet`) and WASM reactor rehydration fallback.
- **Zero-alloc i18n & tool summary formatters (`src/uikit/ports/chat-runtime/csg_chat_runtime_strings.c`)**: 48 Chrome i18n message IDs from `en.json` plus `fqd`/`gqd`/`dtd`/`hzd` exact parity formatters.
- **Zero unsafe C string functions / zero `eval()` / zero non-ASCII**: Static scan confirmed 0 `strcpy`/`strcat`/`sprintf`/`gets`, 0 `eval`/`new Function`, and 0 non-ASCII characters across all 126 files.

---

## 3. Exact Bugs / Missing Features / Security / Perf Gaps

### P0 (Critical)

1. **[P0-1] Zero-leak SSR/cache policy violation in PWA precache list**
   - Location: `src/uikit/pwa/csg_uikit_pwa.c:72-73`
   - Issue: `CSG_PWA_PRECACHE[]` includes `"/"` and `"/index.html"`. Per zero-leak SSR policy, service workers must never cache HTML navigations (`/`, `/c/*`, `/?c=*`) or `/api/*` responses; only static immutable assets may be precached.

2. **[P0-2] C11 duplicate symbol linker collision with incompatible return types**
   - Locations: `src/uikit/kali/csg_uikit_kali.h:221,225` vs `src/uikit/mods/csg_uikit_mods.h:169,176`
   - Issue: Both modules define external symbols `csg_uikit_kali_surface(void)` and `csg_uikit_kali_routes(size_t *out_count)`. Worse, `csg_uikit_kali_routes` returns `const csg_kali_tool_route_t *` in `kali` and `const csg_kali_tool_route_desc_t *` in `mods` (different struct layouts). Linking both into a single desktop/WASM target fails at link time and risks ABI UB.

3. **[P0-3] HTML/XSS injection, JSON injection, and unchecked `snprintf` truncation**
   - Locations: `src/uikit/onboarding/csg_uikit_onboarding.c:663-698` and `722-741`
   - Issue:
     - `csg_provision_splash_render_html` (`:732-740`) interpolates `s->distro` and `s->status` directly into HTML (`<div>Setting up WSL: %s</div>`) with zero HTML entity escaping.
     - `csg_analytics_encode_command_usage` (`:674-678`) and `csg_analytics_encode_cortex_trajectory` (`:691-696`) interpolate raw `command_name` and `trajectory_id` into JSON strings with `"%s"` without escaping `"`, `\`, or control bytes.
     - All three return `n > 0 ? (size_t)n : 0u` without clamping to `out_cap - 1` when `snprintf` truncates (`(size_t)n >= out_cap`), causing caller buffer over-reads.

4. **[P0-4] Kali fail-closed scope gate bypasses and hardcoded allow-all stubs**
   - Locations:
     - `src/uikit/kali/csg_uikit_kali.c:484,488-498,515-525`
     - `src/uikit/mods/csg_uikit_mods.c:725-727,754`
     - `src/uikit/ports/mods-port/csg_mods_port.c:884,988-989`
   - Issue:
     - In `csg_kali_verify_scope` (`csg_uikit_kali.c:515-525`), URL host extraction strips only `/` and `:`, leaving `@`, `?`, and `#` intact. Combined with `match_wildcard()` (`:488-498`) doing a pure suffix check, `http://evil.com?x=.staging.example.test` or `http://evil.com@.staging.example.test` passes `*.staging.example.test` as `CSG_KALI_GATE_VERIFIED_IN_SCOPE`. Also CIDR `/0` (`prefix == 0`) produces `mask == 0`, matching all IPv4 targets.
     - In `csg_uikit_mods.c:726`, `CSG_KALI_EV_VERIFY_SCOPE` hardcodes `"127.0.0.1"` as the authorized scope, and `:754` allows `:` in hostnames (allowing `evil:80.127.0.0.1`).
     - In `csg_mods_port.c:988-989`, `CSG_MP_EV_KALI_VERIFY_SCOPE` calls `csg_mods_kali_scope_validate("127.0.0.1", "127.0.0.1")`, unconditionally setting `kali_scope_verified = true` regardless of actual target/scope.

5. **[P0-5] Build/CTest/production shell wiring gaps across 10 `src/uikit/` modules, 9 port tests, and 7 `web/ui/ports/` modules**
   - Locations: `CMakeLists.txt:55-360`, `Makefile:25-105`, `web/ui/shell/`
   - Issue:
     - 10 of 13 remaining `src/uikit/` modules (`agents`, `brand`, `footer`, `grid`/`grid_a`/`grid_b`, `ipc`, `kali`, `mods`, `onboarding`, `orchestrator`, `pwa`) are completely absent from `CMakeLists.txt` and `Makefile` (never compiled or tested in CI).
     - `src/uikit/ports/chat-runtime/csg_chat_runtime_strings.c` is absent from `CMakeLists.txt` and `Makefile`.
     - 9 of 10 `src/uikit/ports/*/test_*.c` suites are not registered in CTest; meanwhile `CMakeLists.txt:264` duplicates `csg_uikit_hmr.c` in `csg_test_uikit_hmr` even though it is already compiled into `csg_web` at line 69.
     - All 7 remaining `web/ui/ports/` directories (`chat-runtime`, `ctx-app`, `ctx-chat`, `ctx-editor`, `ctx-files`, `hmr`, `mods-port`) are standalone harnesses not imported by `web/ui/shell/` or `web/astro/` (only `ctx_app_menus.js` is copied in `Makefile:95`).

### P1 (High)

1. **[P1-1] Wrong VDOM click event bitmask (`1u << 0` = `CSG_EV_NONE` instead of `1u << 1` = `CSG_EV_CLICK`)**
   - Locations: `src/uikit/brand/csg_uikit_brand.h:47`, `src/uikit/pwa/csg_uikit_pwa.c:14,24`
   - Issue: Both set `event_mask = 1u` (`CSG_EV_NONE`) instead of `(1u << 1)` (`CSG_EV_CLICK`). Click events on `app-logo-menu-trigger`, `brand-titlebar-color-mark`, `csg-pwa-install-btn`, and `window-control-install` are dropped by `csg_vdom_dispatch_event`.

2. **[P1-2] Raw icon ID strings rendered as visible text in chat context menu**
   - Location: `web/ui/ports/ctx-chat/ctx_chat_menus.js:1062-1067`
   - Issue: `ico.textContent = item.icon` outputs raw icon identifiers (`"pin"`, `"trash"`, `"copy"`) next to menu labels instead of SVG glyphs.

3. **[P1-3] Unconditional interception of browser shortcuts `Ctrl+W` and `Ctrl+Shift+N` in web mode**
   - Location: `web/ui/ports/ctx-files/ctx_files_menus.js:735-755`
   - Issue: `onDocKeyDown` calls `ev.preventDefault()` on `Ctrl+W` (`2652`) and `Ctrl+Shift+N` (`2696`) in web browser mode without checking Electron context or editable input focus.

4. **[P1-4] Unescaped `innerHTML` sink in app context menu renderer**
   - Location: `web/ui/ports/ctx-app/ctx_app_menus.js:680`
   - Issue: `row.innerHTML = ... ${item.label} ...` injects menu labels and formatted shortcuts without HTML escaping or DOM node construction.

5. **[P1-5] Agents surface wallpaper occlusion, case-sensitive model matching, and SVG gradient ID collision**
   - Locations: `src/uikit/agents/csg_uikit_agents.c:20,678-690,693-708`
   - Issue:
     - Line 20 adds `bg-background` to `.agy-shell` root (hides WebGL Threads wallpaper behind frosted sidebar).
     - Lines 678-690 use case-sensitive `strstr()` in `csg_uikit_agents_model_family()`, misclassifying mixed/uppercase IDs as `CSG_FAMILY_ORCHESTRATOR`.
     - Lines 693-708 reuse identical `id="agy-gem-base"` and `id="agy-gem-{r,y,g,b}"` across `CSG_FAMILY_ORCHESTRATOR` and `CSG_FAMILY_GEMINI`, breaking SVG fills when multiple icons share a document and one is hidden.

6. **[P1-6] Shortcut runtime WASM API cannot match multi-character keys**
   - Location: `src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c:277-300`
   - Issue: `csg_sr_wasm_match_index()` accepts only a single `uint32_t key_char` masked to 1 byte (`key_char & 0x7Fu`), making `"Enter"`, `"Escape"`, `"Tab"`, `"Backspace"`, `"ArrowUp"`, and `"F1"`..`"F12"` unmatchable via WASM.

7. **[P1-7] IPC runtime storage read stub, unvalidated external URL open, and notification overwrite**
   - Locations: `src/uikit/ipc/csg_uikit_ipc.c:415-417,439-443,483-486`
   - Issue:
     - `storage:get-items` / `storage:get-items-sync` (`:439-443`) emit only `{"count":N}` instead of serializing stored key/value pairs.
     - `shell:open-external` (`:483-486`) does not enforce an `http://`/`https://`/`mailto:` scheme allowlist.
     - `notification:send` (`:415-417`) overwrites slot 7 repeatedly once 8 notifications are queued instead of ring-buffer eviction.

8. **[P1-8] Tabstrip port conflates active tab selection with running-agent activity dot**
   - Location: `src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c:325`
   - Issue: `csg_tabstrip_port_select()` sets `st->tabs[i].has_activity_dot = is_active`, erasing true running/unread agent indicators on inactive tabs and showing a false dot on idle active tabs.

9. **[P1-9] Sidebar port drops conversation ID from `active_route`**
   - Location: `src/uikit/ports/sidebar-port/csg_sidebar_port.c:498-503`
   - Issue: `CSG_SBP_EV_CONVERSATION_OPEN` writes literal `"/c/"` into `st->active_route` instead of `"/c/<conversation_id>"`.

10. **[P1-10] HMR binary snapshot silently truncates `conversation_count` to 8 bits**
    - Location: `src/uikit/ports/hmr/csg_uikit_hmr.c:83`
    - Issue: `dst[28] = (uint8_t)(state->conversation_count & 0xFFu)` corrupts `uint32_t conversation_count` values >= 256 across HMR rehydration.

11. **[P1-11] Private developer filesystem paths hardcoded in WASM/C11 chat-runtime**
    - Locations: `src/uikit/ports/chat-runtime/csg_chat_runtime_wasm.c:25,62`, `src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c:751`
    - Issue: Hardcodes `"file:///home/dev/src/cantseegravity"` and `"/home/dev/src/cantseegravity/README.md"`, violating zero-leak rules against embedding private host filesystem paths in WASM/runtime artifacts.

### P2 (Medium)

1. **[P2-1] Unchecked `snprintf` return values in chat-runtime string formatters**
   - Location: `src/uikit/ports/chat-runtime/csg_chat_runtime_strings.c:215-289`
   - Issue: `csg_cr_fmt_elapsed_hms`, `csg_cr_fmt_read_board`, and `csg_cr_fmt_tool_summary` return `(size_t)n` without clamping to `out_cap - 1` on truncation.

2. **[P2-2] Hardcoded `"cantseegravity"` repo prefix in footer live mount**
   - Location: `src/uikit/footer/csg_uikit_footer.c:892`
   - Issue: `snprintf(buf, sizeof(buf), "cantseegravity / %s", branch_name)` ignores active workspace/repo name.

3. **[P2-3] Hardcoded dummy URLs and cascade IDs in `ctx-files` C11 dispatcher**
   - Location: `src/uikit/ports/ctx-files/csg_uikit_ctx_files.c:525,539,541`
   - Issue: Copies literal `"https://antigravity.local/c/active"`, `"https://antigravity.local/c/link"`, and `"cascade-id"` into `st->clipboard_text` instead of formatting with `st->active_target_id` / `p`.

4. **[P2-4] Full `innerHTML` teardown and ungated tab sections in `mods_port.js`**
   - Location: `web/ui/ports/mods-port/mods_port.js:612-710`
   - Issue: Every click/toggle rebuilds `rootEl.innerHTML`, destroying focus and scroll state; seasonal holiday nodes and `#mods-port-kali-section` lack `.is-hidden` tab gating so they render across all tabs.

5. **[P2-5] Dev HMR client over-attaches listeners and performs partial HTML morph**
   - Location: `web/ui/ports/hmr/hmr_client.js:136-143,461-497`
   - Issue: `HmrVdomHost.applyPatchBytes` attaches `click`/`input`/`submit` listeners to every created node regardless of event mask; `applyHtmlPatch` only morphs `#agy-theme-style`, `#home-greeting-title`, and `document.title`, silently dropping all other HTML changes.

6. **[P2-6] Missing ARIA menu keyboard navigation across all 4 `web/ui/ports/ctx-*` runtimes**
   - Locations: `web/ui/ports/ctx-app/ctx_app_menus.js:707`, `web/ui/ports/ctx-chat/ctx_chat_menus.js:1168`, `web/ui/ports/ctx-editor/ctx_editor_helper.js:555`, `web/ui/ports/ctx-files/ctx_files_menus.js:748`
   - Issue: Only `Escape` is handled while menus are open; `ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`ArrowRight`/`ArrowLeft` submenu navigation is missing.

7. **[P2-7] Hardcoded Christmas theme color in PWA manifest descriptor**
   - Location: `src/uikit/pwa/csg_uikit_pwa.c:64-65`
   - Issue: `theme_color` and `background_color` are hardcoded to `#0c1f17` instead of Stock Dark `#070708` or active theme token.

---

## 4. Concrete Fix & Integration Specs

1. **Eliminate PWA HTML precaching (`P0-1`, `P1-1`, `P2-7`)**:
   - Remove `"/"` and `"/index.html"` from `CSG_PWA_PRECACHE[]` in `src/uikit/pwa/csg_uikit_pwa.c:72-73`.
   - Change `event_mask` from `1u` to `(1u << 1)` on lines 14 and 24 (and in `src/uikit/brand/csg_uikit_brand.h:47`).
   - Update `CSG_PWA_MANIFEST` theme/background colors to `#070708` (Stock Dark default).

2. **Resolve `kali` vs `mods` symbol collision (`P0-2`)**:
   - Rename the mods-embedded Kali helpers in `src/uikit/mods/csg_uikit_mods.{h,c}` to `csg_uikit_mods_kali_surface()` and `csg_uikit_mods_kali_routes()` (or delegate directly to `src/uikit/kali/csg_uikit_kali.h`).

3. **Harden C11 serializers & scope verifiers (`P0-3`, `P0-4`, `P2-1`)**:
   - Add zero-alloc `csg_html_escape()` and `csg_json_escape()` helpers and clamp all `snprintf` return lengths to `((size_t)n >= cap) ? (cap - 1u) : (size_t)n` in `csg_uikit_onboarding.c` and `csg_chat_runtime_strings.c`.
   - In `csg_kali_verify_scope` (`csg_uikit_kali.c`): reject targets containing `@`, `?`, `#`, or whitespace before host extraction; reject CIDR prefix `== 0`; require strict DNS label characters `[A-Za-z0-9.-]` in `match_wildcard` (no `:`).
   - Remove hardcoded `"127.0.0.1"` scope checks in `csg_uikit_mods.c:726` and `csg_mods_port.c:988` by accepting `(target, authorized_scope)` from caller/state.

4. **Wire orphaned C11 libraries, CTest suites, and remove private paths (`P0-5`, `P1-11`)**:
   - Add `csg_chat_runtime_strings.c` to `CSG_WEB_SOURCES` in `CMakeLists.txt` and `Makefile`.
   - Remove the duplicate `src/uikit/ports/hmr/csg_uikit_hmr.c` entry from `csg_test_uikit_hmr` (`CMakeLists.txt:264`).
   - Register CTest targets for all 9 remaining `src/uikit/ports/*/test_*.c` files and for the 10 orphaned `src/uikit/*` modules once the `kali`/`mods` collision is fixed.
   - Replace hardcoded `/home/dev/src/cantseegravity` paths in `csg_chat_runtime_wasm.c` and `csg_uikit_chat_runtime.c` with `"file:///workspace"` / relative fixture paths.

5. **Fix runtime bugs in C11 ports and web ports (`P1-2`..`P1-10`, `P2-2`..`P2-6`)**:
   - `ctx_chat_menus.js`: replace `ico.textContent = item.icon` with SVG lookup table (`buildSvgIcon`).
   - `ctx_app_menus.js`: replace `row.innerHTML` with `createElement`/`textContent` + trusted static SVG helper.
   - `ctx_files_menus.js`: guard `Ctrl+W`/`Ctrl+Shift+N` behind `isElectron` and ignore keystrokes when `document.activeElement` is editable.
   - `csg_uikit_agents.c`: remove `bg-background` from `.agy-shell`, use ASCII case-insensitive substring match in `csg_uikit_agents_model_family()`, and namespace gradient IDs per family (`agy-orch-*` vs `agy-gem-*`).
   - `csg_shortcut_runtime.c`: add `csg_sr_wasm_match_key(mods, key_ptr, key_len, ...)` reading key name from WASM scratch buffer so multi-char keys (`Enter`, `Escape`, `Tab`, `F1`-`F12`) work from WASM.
   - `csg_uikit_tabstrip_port.c`: decouple `has_activity_dot` from `is_active` and expose `csg_tabstrip_port_set_activity(st, index, active)`.
   - `csg_sidebar_port.c`: format `st->active_route` as `"/c/%s"` with `str_arg`.
   - `csg_uikit_hmr.c`: store `conversation_count` as `uint16_t` (or expand snapshot to 36 bytes and bump `CSG_UIKIT_HMR_SNAPSHOT_VERSION`).
   - `csg_uikit_ipc.c`: serialize actual KV JSON array in `storage:get-items`, validate `http://`/`https://`/`mailto:` in `shell:open-external`, and use ring-buffer eviction for notifications.
   - `mods_port.js`: apply `.is-hidden` to seasonal and Kali sections based on `state.activeTab` and patch DOM nodes incrementally instead of full `rootEl.innerHTML` replacement.
   - All 4 `web/ui/ports/ctx-*`: add shared ARIA roving-focus keyboard handler (`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`ArrowRight`/`ArrowLeft`).
