# Slice 21 Inventory: Desktop App, IDE Core, Render, Snow, and UI

Scope: `src/app/`, `src/ide/`, `src/render/`, `src/snow/`, `src/ui/` (instant desktop boot, `boot_snapshot.json`, GPU/WebGL, native windowing, snow physics, theme/settings models).

Audit summary: 26 files, 3,459 lines. Findings: P0=6, P1=8, P2=5.

---

## 1. Files and Line Counts

| Directory | File | Lines | Build Targets | Role |
| :--- | :--- | ---: | :--- | :--- |
| `src/app/` | `src/app/csg_boot_snapshot.h` | 143 | `csg_boot_snapshot` (UNIX non-WASM) | Instant desktop boot snapshot API, deferred mask enum, timings struct |
| `src/app/` | `src/app/csg_boot_snapshot.c` | 500 | `csg_boot_snapshot` (UNIX non-WASM) | Sync snapshot loader, SSR script injector, secret scrubber, atomic/async writer |
| `src/app/` | `src/app/test_boot_snapshot.c` | 160 | `csg_test_boot_snapshot` (CTest) | Unit tests and <50ms cold/warm first-frame benchmark |
| `src/ide/` | `src/ide/csg_arena.h` | 51 | `csg_ide` (native + WASM) | Fixed-budget bump arena and frame memory budget API |
| `src/ide/` | `src/ide/csg_arena.c` | 160 | `csg_ide` (native + WASM) | Bump allocator, `strdup`, mark/rewind, idle budget tracking |
| `src/ide/` | `src/ide/csg_family_icons.h` | 34 | `csg_ide` (native + WASM) | Static inline SVG model family icon registry API |
| `src/ide/` | `src/ide/csg_family_icons.c` | 109 | `csg_ide` (native + WASM) | 7 inline 14x14 SVG logos and case-insensitive model matcher |
| `src/ide/` | `src/ide/csg_geometry.h` | 54 | `csg_ide` (native + WASM) | Shared anchor rects and unified icon metrics API |
| `src/ide/` | `src/ide/csg_geometry.c` | 61 | `csg_ide` (native + WASM) | 16 captured 1829x983 anchor rects and 8 icon/row metrics |
| `src/ide/` | `src/ide/csg_ide.h` | 114 | `csg_ide` (native + WASM) | Core IDE state, run modes, panels, lazy DOM node struct |
| `src/ide/` | `src/ide/csg_ide.c` | 335 | `csg_ide` (native + WASM) | IDE init/resize/input/tick loop, 5-node DOM builder, render emission |
| `src/ide/` | `src/ide/csg_multimonitor.h` | 91 | `csg_ide` (native + WASM) | Multi-monitor bridge state, pins, panes, 12 IPC channel defs |
| `src/ide/` | `src/ide/csg_multimonitor.c` | 203 | `csg_ide` (native + WASM) | Pure-C multi-monitor state machine and callback dispatch |
| `src/ide/` | `src/ide/csg_platform.h` | 85 | Header-only (`csg_ide`) | Input events, lifecycle, safe area, platform/storage/net vtables |
| `src/render/` | `src/render/csg_krunk_frontend.h` | 48 | `csg_ide` (native + WASM) | Optional GLFW + GLAD + Lexbor native frontend API |
| `src/render/` | `src/render/csg_krunk_frontend.c` | 181 | `csg_ide` (native + WASM) | OpenGL 3.3 fullscreen-quad blitter and Lexbor element counter |
| `src/render/` | `src/render/csg_painter.h` | 33 | `csg_ide` (native + WASM) | Software RGBA8 surface rasterizer, PPM writer, GL texture upload |
| `src/render/` | `src/render/csg_painter.c` | 194 | `csg_ide` (native + WASM) | Alpha-blended rect, AA round-rect, AA circle, PPM export, `glTexImage2D` |
| `src/render/` | `src/render/csg_render.h` | 67 | `csg_ide` (native + WASM) | Zero-alloc 2D command buffer (512 cmds) and dirty-rect API |
| `src/render/` | `src/render/csg_render.c` | 122 | `csg_ide` (native + WASM) | Dirty-rect union, rect/round-rect/circle/text command emitters |
| `src/snow/` | `src/snow/csg_snow.h` | 89 | `csg_ide` (native + WASM) | Holiday snow overlay state, flake/puff structs, vertex packers |
| `src/snow/` | `src/snow/csg_snow.c` | 289 | `csg_ide` (native + WASM) | Mulberry32 PRNG, 44 flakes, 128-bin drift ridge, Gaussian deposit, puffs |
| `src/ui/` | `src/ui/csg_settings.h` | 76 | `csg_ide` (native + WASM) | Settings modal sections, 11 tabs, nav item struct, state struct |
| `src/ui/` | `src/ui/csg_settings.c` | 108 | `csg_ide` (native + WASM) | Default settings state, tab/section labels, 13 hardcoded nav items |
| `src/ui/` | `src/ui/csg_theme.h` | 53 | `csg_ide` (native + WASM) | 4 theme IDs, RGBA8 theme tokens struct, layout metrics struct |
| `src/ui/` | `src/ui/csg_theme.c` | 99 | `csg_ide` (native + WASM) | Token tables (`darcy-pink`, `stock-dark`, `stock-light`, `snow`) and metrics |

Subtotals:
- `src/app/`: 3 files, 803 lines
- `src/ide/`: 11 files, 1,297 lines
- `src/render/`: 6 files, 645 lines
- `src/snow/`: 2 files, 378 lines
- `src/ui/`: 4 files, 336 lines
- **Total: 26 files, 3,459 lines**

---

## 2. Implemented and Verified Capabilities

1. **Instant desktop boot snapshot library (`src/app/csg_boot_snapshot.c`, `test_boot_snapshot.c`)**:
   - Resolves `$XDG_CACHE_HOME/cantseegravity/boot_snapshot.json` or `$HOME/.cache/cantseegravity/boot_snapshot.json`.
   - Synchronous zero-heap read into caller-provided buffer with fallback JSON on missing or invalid file.
   - Injects `<script id="__CSG_SSR_STATE__" type="application/json" data-csg-deferred-mask="7">` before `</head>` (or `</body>`) and escapes `</` to `<\/`.
   - Redacts sensitive JSON keys (substring match on 16 keywords) to `null` and strips standalone string values starting with 10 known secret prefixes (`Bearer `, `ya29.`, `AIza`, `sk-ant-`, `sk-`, `ghp_`, `gho_`, `csgdt_`, `__Host-`).
   - Atomic write via `<path>.tmp.<pid>` + `fchmod(0600)` + `fsync()` + `rename()` and detached POSIX thread async writer with `csg_boot_flush_async_writes()`.
   - Covered by `csg_test_boot_snapshot` verifying cold miss, secret scrubbing, `0600` permissions, `</script>` escaping, corrupt-file recovery, and `<50ms` timing.

2. **Fixed-budget bump arena and platform vtables (`src/ide/csg_arena.c`, `src/ide/csg_platform.h`)**:
   - Supports caller-owned static buffers (WASM/freestanding) and heap-backed arenas.
   - `csg_budget_begin_frame(b, true)` freezes per-frame allocations inside `csg_ide_tick()`.
   - `csg_platform.h` defines pure-C11 non-blocking input events (pointer, touch, scroll, key, UTF-8 text, IME preedit, safe area, lifecycle) and `platform`/`storage`/`net` vtables.

3. **Shared geometry and model family SVG icons (`src/ide/csg_geometry.c`, `src/ide/csg_family_icons.c`)**:
   - Static-const 14x14 inline SVGs for `gemini`, `orchestrator`, `claude`, `openai`, `deepseek`, `grok`, and `mistral` with zero heap allocation.
   - Static-const anchor table capturing 16 Antigravity 2.43.1 rects at `1829x983` plus unified row/chip/icon metrics.

4. **Multi-monitor state machine (`src/ide/csg_multimonitor.c`)**:
   - Zero-alloc state model mirroring the 12 `agy-multimonitor:*` IPC channel names from `preload.js:2454-2486`.
   - Supports enable/disable, config updates, monitor swap, activity tracking, pane reporting, conversation pinning/moving, rebalance, and state/apply-panes callbacks.

5. **2D render command buffer and software painter (`src/render/csg_render.c`, `src/render/csg_painter.c`)**:
   - Zero-alloc 512-command buffer with dirty-rect bounding-box union and zero-work idle short-circuit (`csg_render_has_work()`).
   - Software RGBA8 rasterizer with alpha blending for `CSG_CMD_RECT`, antialiased `CSG_CMD_ROUND_RECT`, and antialiased `CSG_CMD_CIRCLE`, plus PPM screenshot export.

6. **Holiday snow physics (`src/snow/csg_snow.c`)**:
   - Faithful C11 port of Antigravity `holiday-snow-overlay`: Mulberry32 PRNG, 44 flakes, active flake count `lroundf(20 + 24 * frac^1.5)`, 128-bin drift height with corner arc profile, Gaussian landing deposit, puff particle gravity (`70 px/s^2`), idle pause, and zero-copy `csg_snow_pack_vertices()` / `csg_snow_pack_puffs()`.

7. **Theme and settings data models (`src/ui/csg_theme.c`, `src/ui/csg_settings.c`)**:
   - 4 static theme palettes (`darcy-pink`, `stock-dark`, `stock-light`, `snow`) and default layout metrics.
   - Settings modal tab/section metadata and default flags.

---

## 3. Exact Bugs, Missing Features, Security, and Perf Gaps

### P0 (Critical / Blocking)

- **P0-1 [Architecture / Missing Feature] No native desktop executable or production wiring for `csg_boot_snapshot`**:
  - Locations: `src/app/csg_boot_snapshot.c:1-500`, `CMakeLists.txt:379-389`.
  - Detail: `csg_boot_snapshot` is built only as a static library and called exclusively by `src/app/test_boot_snapshot.c`. There is no desktop `main()` binary or webview host invoking `csg_boot_prepare_first_frame()`, `csg_boot_save_snapshot_async()`, or `csg_boot_flush_async_writes()`.

- **P0-2 [Concurrency / Memory Safety] Unsynchronized `static` 256 KiB buffers cause data races in `csg_boot_snapshot.c`**:
  - Locations: `src/app/csg_boot_snapshot.c:333` (`static char s_scrubbed[CSG_BOOT_SNAPSHOT_MAX]`), `src/app/csg_boot_snapshot.c:473` (`static char s_snap_buf[CSG_BOOT_SNAPSHOT_MAX]`).
  - Detail: `csg_boot_save_snapshot_async()` runs `csg_boot_save_snapshot_atomic()` on a detached worker thread while sharing the unprotected `static` buffer `s_scrubbed`. Any concurrent call to `csg_boot_save_snapshot_atomic()` from the UI thread corrupts the scrubbed JSON payload mid-write. `csg_boot_prepare_first_frame()` has the same non-reentrant static buffer hazard.

- **P0-3 [Security] Symlink / TOCTOU / predictable temp-file vulnerabilities on `boot_snapshot.json`**:
  - Locations: `src/app/csg_boot_snapshot.c:89` (`open(path, O_RDONLY | O_CLOEXEC)`), `src/app/csg_boot_snapshot.c:351-355` (`%s.tmp.%ld`, `O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC`), `src/app/csg_boot_snapshot.c:379` (`chmod(path, 0600)`).
  - Detail:
    1. `csg_boot_load_snapshot_sync()` opens `path` without `O_NOFOLLOW` and does not `fstat()` to verify `S_ISREG` or file size; a symlink or FIFO can block desktop boot or leak arbitrary files into `__CSG_SSR_STATE__`.
    2. `csg_boot_save_snapshot_atomic()` uses a predictable `.tmp.<pid>` name without `O_EXCL | O_NOFOLLOW` (vulnerable to symlink clobbering and intra-process filename collisions).
    3. Post-rename `chmod(path, 0600)` is TOCTOU-vulnerable and redundant with `fchmod(fd, 0600)`.

- **P0-4 [Missing Feature / Mobile Parity / Privacy] Stub `csg_ide` core: 5 static boxes, no input/text/panel rendering, broken mobile layout, hardcoded user PII**:
  - Locations: `src/ide/csg_ide.c:27-98`, `src/ide/csg_ide.c:105-113`, `src/ide/csg_ide.c:225-272`.
  - Detail:
    1. `rebuild_lazy_dom()` always emits the same 5 coarse rects (`root`, `tab-strip`, `sidebar`, `overview`, `composer`) regardless of `ide->active_panel`; no chat turns, sidebar items, pinned tabs, or settings panels exist.
    2. `csg_ide_on_input()` ignores keyboard/UTF-8/IME text (only marks dirty), ignores scroll/move events, and has no hit-testing outside the composer IME trigger.
    3. Mobile layout is broken: `sidebar_open=true` (256px) + `overview_open=true` (360px) = 616px overflows phone viewports (390px), pushing the composer off-screen; `safe_area.top`, `left`, and `right` are completely ignored.
    4. `init_common()` hardcodes `profile_name="Darcy Reed"`, `profile_tier="Ultra"`, `active_workspace="cantseegravity"` even when `signed_in=false`, violating clean anonymous shell isolation.
    5. `ide->storage` and `ide->net` bound by `csg_ide_bind_platform()` are never invoked.

- **P0-5 [Rendering Bug] `CSG_CMD_TEXT` and `CSG_CMD_CLIP_PUSH`/`POP` unimplemented in `csg_paint_software()`**:
  - Locations: `src/render/csg_painter.c:132-151`.
  - Detail: `csg_paint_software()` only rasterizes `CSG_CMD_RECT`, `CSG_CMD_ROUND_RECT`, and `CSG_CMD_CIRCLE`. `CSG_CMD_TEXT` falls into `default: break;`, so zero glyphs are ever drawn on native software/GL surfaces (all text emitted by `csg_ide_tick()` is invisible). Clip commands are also silently dropped.

- **P0-6 [Native Windowing / GPU] `csg_krunk_frontend.c` disabled in build, missing input/resize/HiDPI/vsync/shader checks and GPU/WebGL wallpaper**:
  - Locations: `src/render/csg_krunk_frontend.c:59-179`, `CMakeLists.txt:13-36`.
  - Detail:
    1. Neither `CSG_WITH_KRUNK_GL` nor `CSG_WITH_LEXBOR` is defined or linked in `CMakeLists.txt`; the frontend compiles as an empty no-op stub in all native and WASM builds.
    2. Even under `CSG_WITH_KRUNK_GL`, `csg_krunk_frontend_init()` does not check `vs`/`fs` compile failure or `GL_LINK_STATUS`, never calls `glfwSwapInterval(1)`, and registers zero GLFW callbacks (no keyboard, char/IME, mouse, scroll, resize, or content-scale events).
    3. `glViewport()` uses logical `fe->width/height` instead of `glfwGetFramebufferSize()` (broken on HiDPI/Retina).
    4. `csg_krunk_frontend_destroy()` calls `glfwTerminate()`, breaking multi-window sessions.
    5. No GPU/WebGL Threads wallpaper shader or hardware-accelerated 2D/snow pipeline exists; only a single CPU-to-GL texture blit.

### P1 (High Priority / Security, Correctness, Performance)

- **P1-1 [Security] `csg_boot_scrub_secrets` and `csg_boot_inject_ssr_state` bypasses and parsing bugs**:
  - Locations: `src/app/csg_boot_snapshot.c:46-55`, `130-166`, `186-210`, `292-304`, `465-499`.
  - Detail:
    1. `key_is_sensitive()` returns `false` for any key longer than 128 bytes (`len > 128u` at line 191), allowing trivial scrubbing bypass.
    2. Does not scrub private filesystem paths (`/home/...`, `/Users/...`, `workspace_path`, `cwd`) required by zero-leak SSR policy.
    3. `value_has_secret_prefix()` only checks index 0 of a string; tokens embedded mid-string (e.g. `"Authorization: Bearer ..."`) pass through unredacted.
    4. `csg_boot_prepare_first_frame()` does not call `csg_boot_scrub_secrets()` before injecting a loaded disk snapshot into HTML.
    5. `is_valid_json_object()` only checks leading `{` and trailing `}` (accepts malformed JSON like `{bad}` or `{"a":1}{"b":2}`).
    6. `csg_boot_inject_ssr_state()` calls `strstr(html_in, "</head>")` without bounding by `html_in_len` (over-read risk on non-NUL-terminated buffers) and does not escape `<!--` inside `<script>`.

- **P1-2 [Memory Safety / Accounting] `csg_arena` alignment UB/overflow and budget leak on reset/rewind**:
  - Locations: `src/ide/csg_arena.c:6-11`, `55-60`, `76-82`, `110-115`, `139-151`.
  - Detail:
    1. `align_up()` assumes power-of-two `align` and does not check `n + align - 1u` overflow; non-power-of-two `align` or overflow produces `start < a->offset`, causing `start - a->offset` underflow and memory corruption.
    2. `csg_arena_alloc()` aligns relative `offset`, not `(uintptr_t)(a->base + offset)`, yielding misaligned pointers if `buf` in `csg_arena_init_buffer()` is unaligned.
    3. `csg_arena_reset()` and `csg_arena_rewind()` never subtract reclaimed bytes from `a->budget->current_bytes`, permanently inflating budget usage.
    4. `csg_budget_record()` never enforces `idle_limit_bytes` and lacks overflow checking.

- **P1-3 [Layout / Mobile Parity] Hardcoded 1829x983 desktop geometry and conflicting tabbar heights**:
  - Locations: `src/ide/csg_geometry.c:9-37`, `src/ui/csg_theme.c:81`.
  - Detail: `k_geo_anchors[]` hardcodes fixed desktop pixel rects (including `aux-side-panel` off-screen at `x=1829.0f` and `settings-dialog` at `x=403, y=98`), with zero responsive/mobile layout calculation. `csg_geometry.c` sets `tab_strip_h = 34.0f` while `csg_theme.c` sets `top_tabbar_h = 40.0f`.

- **P1-4 [Desktop Windowing / Bugs] `csg_multimonitor` disconnected from OS displays, missing unpin, NULL-pane bug**:
  - Locations: `src/ide/csg_multimonitor.c:94-176`.
  - Detail:
    1. No OS display enumeration or native window placement (pure in-memory state).
    2. No `csg_mm_unpin_conversation()` exists; once 32 pins are added, `pin_count == CSG_MM_MAX_PINS` permanently blocks future pins.
    3. `csg_mm_report_window_panes()` sets `pane_count = count` even when `panes == NULL` and `count > 0` (line 112), exposing stale pane structs.
    4. `csg_mm_rebalance_now()` ignores `max_panes_per_monitor` and never computes `(x, y, w, h)` with `gap_px`; `csg_mm_resnap_windows()` only increments a counter.
    5. `csg_mm_move_conversation()` returns `true` and fires callbacks even when the pane table is full (`pane_count == CSG_MM_MAX_PANES`) and no move occurred.

- **P1-5 [Rendering] `csg_render` lacks clip API, font metadata, image/gradient commands, and silently drops >512 commands**:
  - Locations: `src/render/csg_render.h:13-35`, `src/render/csg_render.c:56-122`.
  - Detail: `CSG_CMD_CLIP_PUSH`/`POP` have no builder functions; `csg_render_text()` lacks font size/weight/family/clipping and stores an unowned pointer; `CSG_RENDER_MAX_CMDS` (512) is too small for full IDE frames and drops excess commands silently.

- **P1-6 [Performance / Compositing] `csg_painter` full-frame scalar rasterization, `glTexImage2D` per-frame realloc, opaque alpha overwrite**:
  - Locations: `src/render/csg_painter.c:30-38`, `56-103`, `132-151`, `175-193`.
  - Detail:
    1. `csg_paint_software()` ignores `list->dirty_x/y/w/h` and rasterizes all commands across the full 1829x983 surface every frame using scalar per-pixel blending.
    2. `csg_gl_present_surface()` calls `glTexImage2D()` every frame (reallocating GPU texture memory instead of `glTexSubImage2D()`) and ignores `src->stride_bytes` (missing `GL_UNPACK_ROW_LENGTH`).
    3. `blend_pixel()` unconditionally sets `p[3] = 255u`, preventing translucent frosted-glass compositing over the WebGL Threads wallpaper.
    4. `draw_round_rect()` does not clamp negative `radius` or non-positive `fw`/`fh`.

- **P1-7 [UI Parity / Privacy / ASCII Rule] `csg_settings` hardcodes fixed screen rects, user PII, and non-ASCII byte**:
  - Locations: `src/ui/csg_settings.c:77-92`.
  - Detail:
    1. `k_nav_items[]` hardcodes absolute 1829x983 screen coordinates (`x=442, y=181..828`) instead of responsive flex layout.
    2. Line 90 hardcodes `"Darcy Reed"` with a non-ASCII UTF-8 middle dot (`0xC2 0xB7`), leaking user identity into static binary data and violating plain-ASCII source rules.
    3. `csg_settings_state_t` is not wired into `csg_ide_t`, has no load/save persistence, and has no search filter for `search_query`.

- **P1-8 [Rendering / Snow Parity] `csg_ide_tick` renders frozen inactive flakes, omits snow drift/puffs, and misconfigures snow**:
  - Locations: `src/ide/csg_ide.c:131`, `192`, `206-212`, `236`, `284-292`, `321-329`.
  - Detail:
    1. Line 322 loops `i < ide->snow.flake_count` (44) instead of `ide->snow.active_flakes`, rendering up to 24 un-stepped frozen flakes.
    2. `csg_ide_tick()` never draws `drift_height` or `puffs`.
    3. Snow dirty rect omits the +/-16px horizontal spawn margin and 28px below `ridge_y`.
    4. `csg_ide.c` passes `fall_zone_h = 128.0f` and seed `0x20261225u` instead of `CSG_SNOW_RIDGE_Y` (`96.0f`) and Mulberry32 seed `5`.
    5. `csg_ide_set_theme()` does not validate `theme` bounds or sync `ide->snow.enabled` with `tok->snow_default_on`.

### P2 (Medium / Polish & Edge Cases)

- **P2-1 [Reliability / Portability] `csg_boot_snapshot` async write drop, truncation, POSIX-only paths**:
  - Locations: `src/app/csg_boot_snapshot.c:16`, `96-106`, `374-379`, `429-433`.
  - Detail: `csg_boot_save_snapshot_async()` drops new writes whenever `g_async_busy` is true instead of coalescing the latest pending snapshot; `csg_boot_load_snapshot_sync()` does not detect truncation at `out_cap - 1`; atomic rename does not `fsync()` the parent directory; POSIX-only (no Win32 or Android/iOS container path support); `k_empty_snapshot` hardcodes `"theme":"christmas"` which is undocumented in the header and absent from `csg_theme_id_t`.

- **P2-2 [DOM / Model Coverage] `csg_family_icons` duplicate SVG gradient IDs and missing model matchers**:
  - Locations: `src/ide/csg_family_icons.c:13`, `20`, `89-108`.
  - Detail: Inline SVGs for `gemini` and `orchestrator` reuse fixed `id="agy-gemini-g"` and `id="agy-orch-g"` across multiple DOM instances (causes broken gradient fill if the first instance is hidden). `csg_family_icon_for_model()` misses OpenAI `o1`/`o3`/`o4` and defaults unknown families (Llama, Qwen, local models) to Gemini.

- **P2-3 [Snow Edge Cases] `csg_snow` puff drop cap, unguarded `max_life` division, missing drift packer**:
  - Locations: `src/snow/csg_snow.c:150-156`, `282`, `src/snow/csg_snow.h:86-87`.
  - Detail: `csg_snow_puff()` drops bursts once `puff_count == 64` (no ring overwrite); `csg_snow_pack_puffs()` divides by `max_life` without guarding `<= 0.0f`; no `csg_snow_pack_drift()` helper exists for GPU/Canvas2D ridge upload.

- **P2-4 [Snow Geometry] Redundant ternary in `update_ridge_offsets()` and hardcoded `corner_radius_px`**:
  - Locations: `src/snow/csg_snow.c:66-71`, `83`.
  - Detail: `update_ridge_offsets()` computes `-8.0f` and `-97.0f` in both branches of `s->has_agy_theme ? ... : ...`; `corner_radius_px` is hardcoded to `26.0f` instead of `21.0f + (has_agy_theme ? 5.0f : 0.0f)`.

- **P2-5 [Theming] `csg_theme` missing Christmas/Threads preset and frosted-glass alpha tokens**:
  - Locations: `src/ui/csg_theme.h:13-37`, `src/ui/csg_theme.c:3-76`.
  - Detail: No `CSG_THEME_CHRISTMAS` preset matching `boot_snapshot.json` and live Antigravity; all surface backgrounds use `0xFF` alpha with no glass/blur token support for the Threads WebGL wallpaper.

---

## 4. Concrete Fix and Integration Specs

### Spec 1: Instant Desktop Boot Host and Hardened `boot_snapshot.json` (Fixes P0-1, P0-2, P0-3, P1-1, P2-1)
1. **Desktop entrypoint (`src/app/csg_desktop_main.c`)**:
   - Add a CMake executable target `cantseegravity-desktop` linking `csg_boot_snapshot`, `csg_ide`, and the native webview/window host.
   - On launch: call `csg_boot_prepare_first_frame()` synchronously (<50ms target), pass injected HTML to initial webview load, then kick off async state refresh and post-first-paint loading of `CSG_DEFER_STOMP | CSG_DEFER_QR_WASM | CSG_DEFER_SECONDARY_SETTINGS`.
   - On clean shutdown: call `csg_boot_flush_async_writes()`.
2. **Thread safety & coalescing**:
   - Remove `static char s_scrubbed` and `static char s_snap_buf`; either allocate per-call from a mutex-guarded scratch slot or take caller-provided scratch buffers.
   - Add a 1-deep `pending_job` slot under `g_async_mu` so writes arriving while `g_async_busy` overwrite `pending_job` and the worker loops until no pending write remains.
3. **File security**:
   - In `csg_boot_load_snapshot_sync()`: open with `O_RDONLY | O_CLOEXEC | O_NOFOLLOW`, `fstat()` to require `S_ISREG(st.st_mode)` and `(size_t)st.st_size < out_cap` (reject truncated/oversized files).
   - In `csg_boot_save_snapshot_atomic()`: create temp file via `mkstemp()` or `open(..., O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600)` with `<path>.tmp.<pid>.<counter>`, drop post-rename `chmod()`, and `fsync()` the parent directory fd after `rename()`.
4. **Scrubber & JSON/HTML safety**:
   - Always run `csg_boot_scrub_secrets()` inside `csg_boot_prepare_first_frame()` before HTML injection.
   - Remove the `len > 128u` early return in `key_is_sensitive()` (scan via sliding window or lowercase streaming match).
   - Scan full string values (not only prefix index 0) for secret patterns and private filesystem path prefixes (`/home/`, `/Users/`, `C:\\Users\\`), plus redact keys matching `path`, `cwd`, `root_dir`, `home`, `session`, `jwt`, `credential`.
   - Replace `is_valid_json_object()` with a strict recursive/stack JSON syntax validator (zero allocs, depth limit 32).
   - Bound `</head>` / `</body>` search to `html_in_len` (no `strstr` over-read) and escape `<!--` as `<\!--` alongside `</` as `<\/`.

### Spec 2: Native Windowing, GPU Presentation, and Text Rasterization (Fixes P0-5, P0-6, P1-5, P1-6)
1. **CMake & GLFW/GLAD integration**:
   - Add CMake options `CSG_WITH_KRUNK_GL` and `CSG_WITH_LEXBOR` with `find_package`/vendored targets so the native frontend builds and is tested in CI.
   - In `csg_krunk_frontend_init()`: validate shader compile/link status, enable `glfwSwapInterval(1)`, allocate the GL texture once (`glTexImage2D` with `NULL`), and register GLFW callbacks for framebuffer resize, content scale (HiDPI), key, char (UTF-8), mouse button, cursor pos, and scroll forwarding into `csg_ide_on_input()`.
   - Track active window count so `glfwTerminate()` runs only when the last window closes.
2. **Painter & Render List**:
   - Add `csg_render_clip_push(r, x, y, w, h)` and `csg_render_clip_pop(r)` plus a clip stack (depth 16) in `csg_paint_software()`.
   - Add a zero-alloc bitmap/SDF glyph atlas (or stb_truetype/FreeType native hook) for `CSG_CMD_TEXT` with `font_px` and `weight` fields on `csg_render_cmd_t`, and increase `CSG_RENDER_MAX_CMDS` (or support chunked flush).
   - Scissor software rasterization to `list->dirty_x/y/w/h`, upload only the dirty sub-rect via `glTexSubImage2D` with `GL_UNPACK_ROW_LENGTH = src->stride_bytes / 4`, and preserve destination alpha in `blend_pixel()` so frosted-glass surfaces composite over the GPU/WebGL Threads wallpaper pass.

### Spec 3: Responsive IDE Core, Mobile Safe Areas, Snow, and Theme/Settings Parity (Fixes P0-4, P1-2, P1-3, P1-4, P1-7, P1-8, P2-2..P2-5)
1. **Arena (`src/ide/csg_arena.c`)**:
   - Validate power-of-two `align` (round up or return `NULL`), guard `n + align - 1u` overflow, align absolute pointer `(uintptr_t)a->base + a->offset`, and decrement `a->budget->current_bytes` on `reset`/`rewind`.
2. **Responsive IDE & Mobile (`src/ide/csg_ide.c`, `src/ide/csg_geometry.c`)**:
   - Apply all 4 `safe_area` insets (`top`, `right`, `bottom`, `left`) to shell chrome and composer layout.
   - Auto-collapse `sidebar_open` and `overview_open` into modal drawers when `viewport_w < 768.0f`.
   - Remove hardcoded `"Darcy Reed"` / `"Ultra"` defaults from `csg_ide.c` and `csg_settings.c`; populate profile fields only when `signed_in == true`. Replace non-ASCII middle dot in `src/ui/csg_settings.c:90` with plain ASCII (`" - "` or separate fields).
   - Reconcile `tab_strip_h` (`34.0f` vs `40.0f`) to one source of truth in `csg_geometry.h`.
   - Wire `csg_settings_state_t` into `csg_ide_t` and persist via `ide->storage`.
3. **Snow (`src/snow/csg_snow.c`, `src/ide/csg_ide.c`)**:
   - Render `ide->snow.active_flakes` (not `flake_count`), render puffs and drift ridge polygon, add `csg_snow_pack_drift()`, fix `update_ridge_offsets()` non-theme branch (`-3.0f` / `-92.0f`), make puff buffer a 64-slot ring, guard `max_life > 0.0f`, and sync `ide->snow.enabled` inside `csg_ide_set_theme()`.
4. **Multi-monitor (`src/ide/csg_multimonitor.c`)**:
   - Add `csg_mm_unpin_conversation()`, reject `panes == NULL && count > 0`, return `false` when `move` overflows `CSG_MM_MAX_PANES`, compute tiled `(x, y, w, h)` using `gap_px` and `max_panes_per_monitor`, and bind OS display rects from GLFW/native monitors.
5. **Themes & Family Icons (`src/ui/csg_theme.c`, `src/ide/csg_family_icons.c`)**:
   - Add `CSG_THEME_CHRISTMAS` with translucent frosted-glass surface tokens (`bg_sidebar`, `bg_composer` alpha < `0xFF`).
   - Replace duplicate SVG `<linearGradient id="...">` attributes with CSS/unique-per-mount IDs or solid fallback fills, and add OpenAI `o1`/`o3`/`o4` plus a neutral default icon.
