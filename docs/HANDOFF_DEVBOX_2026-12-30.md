# Darkmatter Devbox Handoff (2026-12-30)

This document hands off the complete current state of Darkmatter (`Fracital/Darkmatter`, local path `/home/user/src/CantSeeGravity`), the exact JS vs Antigravity divergence audit, the C11/WASM Elektron-class mission, and the actionable checklist for the new devbox (`172.16.5.217` on `swerble`).

## 1. Current state and live infrastructure (2026-12-30)

- **Repository**: `/home/user/src/CantSeeGravity` (`origin/main` = `git@github.com:Fracital/Darkmatter.git`, `HEAD` = `b040b15`).
- **Live frontend (Cloudflare Pages)**: `https://kali.best/` (deployed via `holywisp-mcp` `hw_cf_pages`, deployment `10838cc7-d367-471f-ac47-81d5cba23421`, `863` files, `first-paint.42f5b9da.css`, `bundle.418b66dd.css`).
- **Live backend API (`frvr`)**: `45.82.161.113` (`https://api.kali.best`, SSH key `~/.ssh/desktop.ssh/desktop_ed25519`), running pure-C11 `holywisp 0.5.15` + `/usr/lib/holywisp/apps/libhw_agy_sync.so` (rebuilt 2026-12-30 with `OPTIONS /api/*` and `/v1/*` CORS `204` preflight, sha256 `8b15226be16b58cbf5f770dff7c1da226c5caa6722fd4a58dc0735c19ede950e`).
- **Signed releases on `frvr`**: `/var/lib/holywisp/darkmatter/releases/` serves `9/9` Ed25519-signed artifacts (`version=0.1.0-nightly.202612310309`, `seq=1798668729`, `pubkey=3a5628800711db27a8a2c318ee90af761429836d39132a6cea51bd0c61f5179f`) plus `request-shape.json`:
  - `cantseegravity-linux-x64.tar.gz` (updated with frameless GTK3+WebKit2GTK window + JS bridge)
  - `cantseegravity-linux-arm64.tar.gz`, `cantseegravity-macos-x64.tar.gz`, `cantseegravity-macos-arm64.tar.gz`, `cantseegravity-windows-x64.zip`
  - `darkmatter-android-arm64-v8a.apk`, `darkmatter-android-universal.apk`, `darkmatter-android-ndk.tar.gz`, `darkmatter-ios-xcframework.tar.gz`
- **Local desktop binary on laptop**: `~/.cantseegravity/bin/cantseegravity` (`124872 B`), `~/.local/bin/darkmatter -> ~/.local/bin/cantseegravity` (updated by `install.sh` line 428).
- **What just landed on `origin/main`**:
  - `b040b15`: frameless desktop window controls (`-`, `[]`, `x`) with divider + drag/dblclick maximize (`src/app/csg_desktop_window.c`, `web/ui/shell/shell_hydrate.js`), fixed `Google Sans Flex` `font-style: normal;` (`web/ui/assets/css/fonts.css`), restored standard font weights `300/400/500/600/700/900` and bold sidebar labels (`web/ui/shell/shell_append.css`, `web/ui/shell/index.html`), 1:1 AG request shape auto-sync (`scripts/sync_ag_request_shape.mjs`, `config/ag_request_shape.json`, `src/providers/csg_harness.c`, `src/providers/csg_provider.h`, `src/providers/csg_provider_table.c`, `src/providers/csg_request_builder.{h,c}`, `docs/providers/antigravity.headers.spec`).
  - `79cdea9`: `darkmatter` launches a real native desktop window instead of printing readiness and exiting (`--headless` preserves CLI mode).
  - `8fc6197`: synced shipped `web/ui/assets/css/live.css` (`10489` lines, 0 em/en dashes), fixed `#agent-input-box` snow-cap overlap, fixed hover tooltips (`shell_hydrate.js`), fixed `tests/test_responsive_mobile.mjs` cwd resolution, updated `tests/test_nemotron_voice.mjs` defaults.
  - `846dad8`: 1:1 AG OAuth Add Account provider buttons (10 providers, `web/ui/settings/settings_modal.js`, `web/ui/accounts/accounts.css`), unified `.agy-usage-matrix` across all Usage surfaces, CORS guards for `api.kali.best` vs local daemon, mobile `<=480px` model picker centering/bounce/View Usage click fix, `computer` icon aligned to `M85.39-150.77`.
  - `16d9dd2` / `672f59d`: macOS `SIGTERM` `sigaction` + `poll()` fix in `src/orchestrator/csg_orch_daemon.c`, `LOCAL_PEERPID` in `src/daemon/darkmatter_ipc.c`, `_Alignas(16)` in `tests/test_ide_core.c`, `ctest --timeout 45` in `.github/workflows/build.yml`.
- **GitHub Actions status**: `e9x` currently returns `HTTP 422: Actions has been disabled for this user.` on `Fracital/Darkmatter`. Use `holywisp ci` (`src/mcp/hw_ci.c`, 9-target Zig 0.16.0 matrix on `swerble`, plus S22 Ultra ARM64 accelerator on ports `9477`/`9478`) and `hw_cf_pages` for deploys until Actions is re-enabled.
- **Standing rules**:
  - Never invoke `npm` or `npx`. Use `node`, `cmake`, `ninja`, `ctest`, `holywisp`, and `holywisp-mcp` (`hw_*`).
  - Plain ASCII punctuation only (no em/en dashes, curly quotes, or ellipsis). Zero AI attribution. Commit as `David Reed <reedswork@proton.me>`, push as `e9x` (`github.com`).
  - Never build fake or stubbed apps. Never commit private keys, keystores, or `.env` secrets (`~/.config/darkmatter/release_ed25519.pem`, `android_release.jks`).
  - Keep heavy builds/tests off the laptop (thermally saturated i7-1265U); run them on devbox (`172.16.5.217`) or `host-bench`.

## 2. Exact divergence audit (JS/Darkmatter today vs real Antigravity & Electron)

Ground-truth measurements from `/home/user/src/CantSeeGravity` on 2026-12-30 (verified by rotation seats `#891-#893` and direct reads):

1. **Frontend JS and DOM bloat**:
   - `dist/web/` currently stages `160` files, `106` JS modules, `9,438,838` bytes (`9.44 MB`).
   - `web/ui/shell/shell_hydrate.js` alone is `17,231` lines of DOM glue, `MutationObserver` hooks (`onBodyAttrChange` at `:41-72`), and manual dialog state gates (`:79-118`).
2. **Virtual DOM bottleneck (`src/web/csg_vdom.{h,c}`, `444` lines)**:
   - Hard-capped at `CSG_VDOM_MAX_NODES 128u` and `CSG_VDOM_PATCH_CAP 16384u` (`src/web/csg_vdom.h:14-21`).
   - `find_node()` (`src/web/csg_vdom.c:45-50`) does an `O(N)` linear scan inside both loops of `csg_vdom_commit()` (`:352-415`), yielding `O(N^2)` string compares just to emit `CSG_PATCH_CREATE_ELEM` / `SET_ATTR` byte patches back into browser DOM instead of bypassing DOM.
3. **JS2WASM bridge still married to `csg_vdom` (`src/web/csg_js2wasm_bridge.c`, `561` lines)**:
   - Duplicates `O(N)` linear scans (`find_node_mut` / `find_node_const` at `:44-56`) over `csg_vdom_tree_t`.
   - Only handles 4 event types (`click`, `input`, `submit`, `keydown` at `:58-76`), and calls `csg_vdom_commit()` just to unmount (`:132-135`).
4. **TLS/H2 fingerprint fields are metadata-only today**:
   - `src/providers/csg_provider.h:77-88` and `src/providers/csg_provider_table.c:46-55` define `tls_ciphers`, `tls_curves`, `h2_settings`, `h2_window_update`, and `header_order` for `CSG_PROVIDER_ANTIGRAVITY` (matching Go `net/http`: `X25519MLKEM768:X25519:P-256:P-384`, `SETTINGS 1:4096;2:0;4:4194304;6:10485760`, `WINDOW_UPDATE 1073741824u`).
   - **Zero outbound socket code in `src/` reads those fields yet.** Non-Antigravity providers (`CSG_PROVIDER_GEMINI_CLI` at `:90-95`, `CSG_PROVIDER_AI_STUDIO` at `:129-135`) leave those 5 fields blank.
   - `src/providers/csg_harness.c` does auto-detect `lsVersion` (`2.43.1`) via `DARKMATTER_AGY_VERSION` -> `~/.config/darkmatter/request_shape.json` -> `~/.gemini/antigravity/daemon/ls_*.json`, and `src/providers/csg_request_builder.c` emits exact header order (`Content-Type, Accept, User-Agent, Authorization, Accept-Encoding: gzip`) and exact `v1internal` JSON envelope (`csg_build_ag_envelope_json`).
5. **No programmable C hook engine exists yet**:
   - `grep` for `csg_hook` across `src/` returns `0` matches.
   - `/home/user/src/agentic-patches/patches/` still holds `14` JS patch folders (`antigravity`, `claude`, `opencode`, `bridge`, `stomp-mcp`, `electron-chat-mcp`, etc.) instead of C11 ABI hooks.
6. **Pure-C Language Server exists in seed form, missing 4 Desktop contract items**:
   - `src/orchestrator/csg_orch_daemon.c` (`18,178` lines) + `src/orchestrator/csg_orch_connectrpc.c` (`676` lines) already serve `15` ConnectRPC methods under `/exa.language_server_pb.LanguageServerService/*` (`StartCascade`, `SendUserCascadeMessage`, `StreamAgentStateUpdates`, `StreamCascadeReactiveUpdates`, `HandleCascadeUserInteraction`, `CancelCascadeInvocation`, `ForceStopCascadeTree`, `CancelCascadeSteps`, `RevertToCascadeStep`, `DeleteCascadeTrajectory`, `AcknowledgeCascadeCodeEdit`, `GetAllCascadeTrajectories`, `GetCascadeTrajectory`, `GetCascadeTrajectorySteps`, `GetTrajectoryFileDiffs`).
   - Missing for 100% Antigravity Desktop + `agy-agents` drop-in over SSH without official `language_server` or any JS backend:
     1. Persistent atomic writer for `~/.gemini/antigravity/daemon/ls_14b5b8b4e06bc747.json` (`0600`, schema `{"pid","httpsPort":0,"httpPort","lspPort":0,"lsVersion":"2.43.1","csrfToken"}`) and optional `hub_<port>.json`.
     2. Server-side handler for `POST http://127.0.0.1:<httpPort>/auth/mint` (checking `x-codeium-csrf-token`, omitting `Origin`, returning `{"bootstrapToken":"<token>"}`).
     3. Missing RPCs: `SendAgentMessage`, `Heartbeat` under `LanguageServerService/*`.
     4. Full `/product.v1.ConversationService/*` (`ListConversations`, `GetConversation`, `CreateConversation`, `UpdateConversation`, `DeleteConversation`).
7. **Transport & web-bootable runtime gaps**:
   - `src/infra/csg_devbox_bridge.c:159-242` only references `holywisp`; native C11 Wisp/STOMP client transport and in-browser SSH runtime (renaming `This Computer` to `Browser` with Chrome icon and reusing SSH patterns from `~/src/vibeos` and `~/src/estrohelp`) are not unified yet.

## 3. The new mission (Elektron-class C11/WASM Darkmatter)

Build Darkmatter as a **Fracital/Elektron-class C11 app framework** with zero JS backend, minimal-to-zero shipped JS frontend, microsecond hot paths, full programmability, and 4-IDE parity:

1. **Zero-JS-shipping C11/WASM Renderer**:
   - Replace `csg_vdom.{h,c}` with a flat **immediate-mode C11 draw-command ring** (`CSG_CMD_RECT`, `CSG_CMD_GLYPH_RUN`, `CSG_CMD_CLIP`, `CSG_CMD_BLIT`) writing packed vertices/quads/glyphs into one shared linear memory buffer (`ArrayBuffer` in WebGL2/WebGPU on web, native GPU/Cairo/GTK3 on desktop).
   - Keep only a `<= 200`-line thin WASM host shim plus a single hidden `<input>` for IME/accessibility when focused.
   - Target: `<= 50 us` frame render latency, zero GC pauses, zero retained DOM widgets.
2. **100% Pure-C11 Darkmatter Language Server (Zero JS Backend)**:
   - Carve `csg_orch_daemon.c` by route table into clean C11 modules with zero Node/JS runtime dependency.
   - Satisfy every contract Antigravity Desktop and `agy-agents` expect over local loopback and SSH remote-hub (`ls_14b5b8b4e06bc747.json`, `POST /auth/mint`, `Connect-Protocol-Version: 1`, `x-antigravity-csrf-token` / `x-codeium-csrf-token`, `LanguageServerService/*`, `ConversationService/*`).
   - Run as a persistent systemd user service on devbox (`172.16.5.217`) so official `language_server` is never installed or launched.
3. **Programmable C11/WASM Hook Engine (`csg_hook_bus.{h,c}`)**:
   - Expose 6 typed synchronous C ABI hook slots: `on_rpc_in`, `on_rpc_out`, `on_wire_headers`, `on_tool_call`, `on_frame_cmd`, `on_auth_mint`.
   - Support static C registration, native `.so` hot-load plugins, and sandboxed `.wasm` plugins.
   - Enable fully programmable custom models and behaviors: prompt rewriting, thread status injection, tool routing, custom usage meters, and a complete C11 port of `/home/user/src/agentic-patches/patches/*`.
4. **1:1 Electron/Go TLS, H2, Header, and Envelope Fingerprinting (`csg_wire_dial.{h,c}`)**:
   - One outbound TLS 1.3 + HTTP/2 dialer that reads `csg_tls_h2_fingerprint_t` directly and configures real ciphers, key-share curves (`X25519MLKEM768:X25519:P-256:P-384`), ALPN, H2 `SETTINGS`, `WINDOW_UPDATE`, pseudo-header order, and exact header order on the wire.
   - Pair with `scripts/sync_ag_request_shape.mjs` auto-sync and a loopback wire-capture self-test proving live bytes match 1:1.
5. **Firejail + Wisp/STOMP OAuth + Web-Bootable Desktop IDE w/ Browser (Chrome) SSH**:
   - Wire `src/firejail/*` sandbox isolation across Linux/macOS/Windows/web.
   - Wire native Wisp/STOMP transport into all 10 OAuth providers (Gemini, Claude, AI Studio, Gemini Web, ChatGPT Web, OpenCode, Freebuff, MiniMax, Tokenmaxxing, Puter).
   - Enable booting the full desktop IDE in the browser with `Browser` (Chrome logo) as the host execution target and working SSH/remote filesystem/terminal sessions (reusing patterns from `~/src/vibeos` and `~/src/estrohelp`).
6. **4-IDE Parity Test Matrix**:
   - Prove the framework by running **Antigravity Desktop**, **Claude Desktop**, **OpenCode**, and **VS Code** end-to-end against Darkmatter's C11 Language Server, hook bus, and wire dialer.

## 4. Comprehensive checklist and inventory

### Phase 0: Kill list (`[KILL]`)
- [ ] `[KILL]` Stop optimizing `src/web/csg_vdom.{h,c}` as a DOM patcher (`CSG_VDOM_MAX_NODES 128u`, `O(N^2)` linear scan).
- [ ] `[KILL]` Stop adding new feature logic to `web/ui/shell/shell_hydrate.js` (`17,231` lines). Freeze it as legacy reference until replaced by the C11/WASM command ring.
- [ ] `[KILL]` Stop treating `csg_provider_table.c` TLS/H2 fields as real fingerprinting before `csg_wire_dial` actually reads them.
- [ ] `[KILL]` Never install or fall back to official Antigravity `language_server` on devbox (`172.16.5.217`).
- [ ] `[KILL]` Remove `csg_js2wasm_bridge.c`'s dependency on `csg_vdom_tree_t`.

### Phase 1: Pure-C11 Darkmatter Language Server on devbox (`[BUILD-NOW]`, `[VERIFY-FIRST]`)
- [ ] `[VERIFY-FIRST]` Audit exact outbound HTTP/TLS library linked by `src/orchestrator/csg_orch_daemon.c` (OpenSSL / nghttp2 / curl / subprocess) before adding `csg_wire_dial`.
- [ ] `[BUILD-NOW]` Add atomic `0600` writer for `~/.gemini/antigravity/daemon/ls_14b5b8b4e06bc747.json` and `hub_<port>.json` using the live `httpPort`, `pid`, `lsVersion` (from `detect_live_agy_version()`), and `csrfToken`.
- [ ] `[BUILD-NOW]` Implement server-side `POST /auth/mint` in `csg_orch_daemon.c` validating `x-codeium-csrf-token` and rejecting unexpected `Origin` with `403`, returning `{"bootstrapToken":"<token>"}`.
- [ ] `[BUILD-NOW]` Add `SendAgentMessage` and `Heartbeat` handlers to `src/orchestrator/csg_orch_connectrpc.c` dispatch table (`:555+`).
- [ ] `[BUILD-NOW]` Implement `/product.v1.ConversationService/{ListConversations,GetConversation,CreateConversation,UpdateConversation,DeleteConversation}` in pure C11 inside `src/orchestrator/`.
- [ ] `[BUILD-NOW]` Add a systemd user unit on devbox running `csg_orch_daemon` persistently, and test connecting both real Antigravity Desktop and `agy-agents` over SSH.

### Phase 2: Real TLS/H2 Wire Dialer + Programmable C Hook Bus (`[BUILD-NOW]`)
- [ ] `[BUILD-NOW]` Create `src/providers/csg_wire_dial.{h,c}` reading all fields of `csg_tls_h2_fingerprint_t` (`tls_ciphers`, `tls_curves`, `alpn`, `h2_settings`, `h2_window_update`, `h2_pseudo_order`, `header_order`).
- [ ] `[BUILD-NOW]` Populate non-empty exact wire profiles for all providers in `src/providers/csg_provider_table.c` (Gemini CLI, AI Studio, Claude Code, MiniMax, OpenCode, Freebuff, ChatGPT).
- [ ] `[BUILD-NOW]` Add a loopback TLS/H2 frame-capture self-test proving live wire bytes match `config/ag_request_shape.json` byte-for-byte.
- [ ] `[BUILD-NOW]` Wire `scripts/sync_ag_request_shape.mjs --check` into `holywisp ci` and add automatic refresh on `darkmatter update`.
- [ ] `[BUILD-NOW]` Create `src/hooks/csg_hook_bus.{h,c}` with 6 synchronous C ABI slots (`on_rpc_in`, `on_rpc_out`, `on_wire_headers`, `on_tool_call`, `on_frame_cmd`, `on_auth_mint`), static + `.so` + `.wasm` plugin loading, and example plugins for prompt rewriting and thread status injection.
- [ ] `[BUILD-NOW]` Port all 14 folders in `/home/user/src/agentic-patches/patches/` into modular C11 hook plugins on `csg_hook_bus`.

### Phase 3: Elektron C11/WASM Draw-Command Ring (`[BUILD-NOW]`)
- [ ] `[BUILD-NOW]` Replace `src/web/csg_vdom.{h,c}` with a flat immediate-mode command buffer (`CSG_CMD_RECT`, `CSG_CMD_GLYPH_RUN`, `CSG_CMD_CLIP`, `CSG_CMD_BLIT`) writing into one shared linear memory buffer.
- [ ] `[BUILD-NOW]` Rebind `src/web/csg_js2wasm_bridge.c` directly to the command ring with full pointer/keyboard/IME/wheel/resize event dispatch (replacing the 4-event limit).
- [ ] `[BUILD-NOW]` Write the `<= 200`-line thin WebGL2/WebGPU WASM host shim + single hidden `<input>` for IME/a11y, and benchmark frame time to confirm `<= 50 us`.
- [ ] `[BUILD-NOW]` Share the same C11 layout/draw-list engine between web WASM and native desktop (`src/app/csg_desktop_window.c`).
- [ ] `[VERIFY-FIRST]` Track staged `dist/web/` JS size down from `9.44 MB` (`106` modules) toward `< 25 KB` thin WASM host shim only.

### Phase 4: Firejail, Wisp/STOMP OAuth, and Web-Bootable Browser SSH (`[BUILD-NOW]`)
- [ ] `[BUILD-NOW]` Wire native C11 Wisp/STOMP client transport (reusing `holyWisp` / `stomp` libraries) into `src/providers/csg_oauth.c` and `src/infra/csg_devbox_bridge.c` so all 10 OAuth providers run without a local JS proxy.
- [ ] `[BUILD-NOW]` Unify `src/firejail/*` sandboxing across desktop and web WASM (Dusk VFS + coreutils).
- [ ] `[BUILD-NOW]` Wire live browser SSH/terminal/filesystem target (`Browser` with Chrome logo) reusing proven patterns from `~/src/vibeos` and `~/src/estrohelp`.
- [ ] `[BUILD-NOW]` Verify web-bootable desktop IDE flows end-to-end on `https://kali.best/` and native `darkmatter` binary.

### Phase 5: 4-IDE Parity Test Matrix (`[VERIFY-FIRST]`)
- [ ] `[VERIFY-FIRST]` **Antigravity Desktop**: connects over local and SSH remote-hub to pure-C `csg_orch_daemon`, zero official `language_server`, full chat/cascade/tool/diff/hook parity.
- [ ] `[VERIFY-FIRST]` **Claude Desktop**: connects through `csg_hook_bus` + `csg_wire_dial` with exact Anthropic headers/TLS profile and MCP tool parity.
- [ ] `[VERIFY-FIRST]` **OpenCode**: runs via Darkmatter hook engine and Wisp/STOMP OAuth with matching tool schemas and live streaming.
- [ ] `[VERIFY-FIRST]` **VS Code**: connects to Darkmatter LS/MCP bridge and remote SSH/Firejail workspace cleanly.

## 5. Devbox quick-start commands

```sh
cd ~/src/CantSeeGravity && git pull origin main
node scripts/sync_ag_request_shape.mjs
node scripts/sync_ag_request_shape.mjs --check
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure --timeout 45
node web/ui/modelpop/test_modelpop.mjs
node web/astro/src/components/test_usage_dialogs.mjs
node web/ui/menus/verify_menu_glyphs.mjs
node web/ui/assets/verify_glass_tokens.mjs
node tests/test_darkmatter_brand.mjs
node tests/test_ui_parity_invariants.mjs
node tests/test_popover_exclusivity.mjs
node tests/test_darkmatter_api_client.mjs
node tests/test_responsive_mobile.mjs
```

To deploy frontend updates to `https://kali.best/` while GitHub Actions on `e9x` is disabled:

```sh
node scripts/stage_ui_modules.mjs
holywisp cf pages --project darkmatter --dir dist/web --branch main
```
