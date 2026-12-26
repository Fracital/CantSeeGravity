# Slice 10: Accounts & Usage Parity Inventory

Audit date: 2026-12-26
Scope: `web/ui/accounts/`, `src/accounts/`, `src/uikit/accounts/`
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/profile_dropdown.{html,json}`, `parity/dom/live_rip/usage.{html,json}`, `parity/engine/snapshots/ref/{profile_dropdown,settings_usage}.json`, `parity/css/stylesheets/live.css`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`).

Summary counts:
- Files audited: 22 (21 text files + 1 binary PNG `web/ui/accounts/avatar.png`)
- Total lines: 7,069 (`wc -l` across all 22 files; 7,010 text lines excluding `avatar.png`)
- Discrepancies: P0 = 4, P1 = 8, P2 = 6 (18 total)

---

## 1. Files & Line Counts

| Directory | File | Lines (`wc -l`) | Role |
| --- | --- | ---: | --- |
| `web/ui/accounts/` | `accounts.js` | 911 | Standalone 4-tab Accounts/Usage/Providers/Security controller + `renderSidebarAccountFooter` (not loaded in live shell) |
| `web/ui/accounts/` | `profile_dropdown.js` | 787 | Live sidebar `#agy-account-menu` popover, hover `View Usage` submenu, titlebar usage clock popover, `window.csgAccountsApi` fallback |
| `web/ui/accounts/` | `accounts.css` | 694 | Hand-written CSS for standalone Accounts/Usage modal (fixed desktop coords) |
| `web/ui/accounts/` | `seat_management_rpc.js` | 457 | 1:1 JS twin of 80 `SeatManagementService` RPCs, 6 cookie import stages, Google Drive spec (unused in live shell) |
| `web/ui/accounts/` | `index.html` | 392 | Standalone 4-tab Accounts/Usage/Providers/Security modal HTML (not mounted in live shell) |
| `web/ui/accounts/` | `test_profile_dropdown_cdp.mjs` | 198 | Headless CDP integration test for `sidebar_footer.html` + `profile_dropdown.js` |
| `web/ui/accounts/` | `sidebar_footer.html` | 47 | Drop-in sidebar footer fragment (hidden `#settings-button` + `#sidebar-account-footer-button`) |
| `web/ui/accounts/` | `PARITY_AUDIT.md` | 46 | Geometry and checklist provenance table for accounts slice |
| `web/ui/accounts/` | `avatar.png` | 59 (binary, 10,256 B) | 128x128 Darcy Reed avatar PNG (`sha256: 8e9769ba...`) |
| `src/accounts/` | `csg_accounts.c` | 504 | C11 account store, single-primary invariant, inference rotation, 429 cooldown, banked reset, `0600` JSON save |
| `src/accounts/` | `csg_usage_ui.c` | 242 | C11 `csg_usage_render_json()` and `csg_usage_render_html()` View Usage renderer |
| `src/accounts/` | `csg_accounts.h` | 177 | Public C11 types/API for `csg_account_store_t`, `csg_account_t`, `csg_model_quota_t` |
| `src/accounts/` | `test_accounts_import.c` | 151 | Unit + live Antigravity import test for `csg_accounts` and `csg_usage_ui` |
| `src/accounts/` | `csg_account_dispatch.c` | 106 | C11 IDE primary-bound vs inference-rotating OAuth request builder adapter |
| `src/accounts/` | `test_primary_dispatch.c` | 100 | Unit test verifying IDE stays on `CSG_ROLE_PRIMARY` while inference rotates on 429 |
| `src/accounts/` | `csg_account_dispatch.h` | 50 | Public C11 dispatch header |
| `src/accounts/` | `csg_usage_ui.h` | 31 | Public C11 usage UI renderer header |
| `src/uikit/accounts/` | `csg_uikit_accounts.c` | 908 | Static-const 68-node VDOM surface, 22 dark tokens, 28 events, 8 providers, event dispatcher |
| `src/uikit/accounts/` | `csg_uikit_accounts_rpc.c` | 453 | Static-const 80 `SeatManagementService` ConnectRPC + Protobuf3 dispatcher, 6 cookie stages, Google Drive spec |
| `src/uikit/accounts/` | `test_uikit_accounts.c` | 334 | Unit test for VDOM zero-alloc mount, geometry, tokens, store dispatch, OAuth requests, 80 RPCs |
| `src/uikit/accounts/` | `csg_uikit_accounts.h` | 315 | Static-const node IDs (1..68), event IDs (8001..8028), PAC/WebAuthn enums, provider struct |
| `src/uikit/accounts/` | `csg_uikit_accounts_rpc.h` | 107 | Public ConnectRPC dispatcher header (`csg_seat_rpc_ctx_t`, `csg_seat_rpc_status_t`) |
| **Totals** | **22 files** | **7,069** (7,010 text) | `web/ui/accounts/`: 3,591; `src/accounts/`: 1,361; `src/uikit/accounts/`: 2,117 |

---

## 2. Implemented & Verified 1:1

1. **C11 Primary-vs-Rotation Account Store (`src/accounts/csg_accounts.c`, `csg_accounts.h`)**:
   - Strict single-primary invariant (`CSG_ROLE_PRIMARY` vs `CSG_ROLE_ROTATION`); promoting an account via `csg_accounts_set_primary()` atomically demotes all others.
   - `csg_accounts_select_for_ide()` strictly returns `CSG_ROLE_PRIMARY` and never returns a rotation account.
   - `csg_accounts_select_for_inference()` prefers primary above `quota_floor_pct` (5.0%), automatically expires `CSG_ACCT_COOLDOWN` after `cooldown_until_sec`, and rotates across `CSG_ROLE_ROTATION` accounts by highest remaining quota with LRU tie-breaking.
   - `csg_accounts_record_result()` handles 2xx usage decrement, 429 cooldown (`retry_after_sec` or 60s default), and 401/403 `CSG_ACCT_AUTH_EXPIRED`.
   - `csg_accounts_claim_banked_reset()` restores 100% quota, clears `banked_reset_available`, advances reset epoch by 5h, and reactivates exhausted/cooled-down accounts.
   - `csg_accounts_save_json()` writes metadata only (no raw OAuth tokens) atomically via `0600` temp file + `rename()`.
2. **C11 Primary-Bound IDE vs Rotating Inference Dispatch (`src/accounts/csg_account_dispatch.c/.h`)**:
   - `csg_dispatch_build_ide_request()` binds OAuth Bearer requests strictly to `CSG_ROLE_PRIMARY`.
   - `csg_dispatch_build_inference_request()` routes inference across rotation slots without mutating primary identity. Verified by `test_primary_dispatch.c`.
3. **C11 `SeatManagementService` Protobuf3 Schema Registry (`src/uikit/accounts/csg_uikit_accounts_rpc.c/.h`) & JS Twin (`web/ui/accounts/seat_management_rpc.js`)**:
   - All 80 `/exa.seat_management_pb.SeatManagementService/*` RPC paths and response field schemas match `seat_management.proto @0x9a38f79` (`UserStatus`, `PlanInfo`, `PlanStatus`, `User`, empty responses).
   - Malformed protobuf wire input returns `CSG_SEAT_RPC_INVALID_ARG` (400); unknown paths return `CSG_SEAT_RPC_NOT_FOUND` (404). Verified by `test_uikit_accounts.c`.
4. **C11 Static-Const Zero-Alloc VDOM Surface (`src/uikit/accounts/csg_uikit_accounts.c/.h`)**:
   - 68 static-const nodes, 22 exact dark-mode CSS tokens from `parity/css/custom_properties.json`, 28 event bindings, 8 provider descriptors with untruncated SVG paths, zero heap allocations (`vdom.alloc_count == 0`, `csg_vdom_idle_tick == 0`).
5. **Live Profile Dropdown Shell & Usage Hydration (`web/ui/accounts/profile_dropdown.js`)**:
   - `#agy-account-menu` renders the compact Material 3 popover structure (`.agy-menu-compact-head`, 2 `.agy-m3-divider` rules, 2 `.agy-menu-compact-list` groups, 36px `.agy-menu-item` rows, `248px` width, `10px` radius, `6px` padding).
   - Hover/focus on `View Usage` opens `.agy-menu-submenu.agy-menu-usage-submenu` (`data-agy-usage-host="sidebar-menu"`) and hydrates live quota bars from `/api/usage` with 15s cache.
   - Titlebar clock button (`#titlebar-history-button`) binds `[data-agy-usage-popover="1"]` with live `/api/usage` hydration, resize repositioning, Escape/outside-click dismissal.

---

## 3. Exact Visual/Layout/CSS/DOM Discrepancies

### P0 (Critical / Blocking)

1. **P0 -- Hardcoded fixed pixel coordinates on modal and nav item**
   - Location: `web/ui/accounts/accounts.css:76-89`, `web/ui/accounts/accounts.css:178-186`
   - Selector: `.agy-accounts-dialog`, `#settings-nav-item-Usage`
   - Ref vs Live: Antigravity 2.43.1 (`parity/dom/live_rip/usage.html`) uses responsive centered flex layout for the Settings dialog and flow-positioned nav items inside the sidebar. Live `accounts.css` hardcodes `position: fixed; left: 403px; top: 98px; width: 1024px; height: 786px;` on `.agy-accounts-dialog` and `position: fixed; left: 442px; top: 401px; width: 170px; height: 20px;` on `#settings-nav-item-Usage`. Breaks layout on every viewport != 1829x983 and violates repo responsive flex rules.

2. **P0 -- Extra `Sync` item in `#agy-account-menu` that is broken in live shell**
   - Location: `web/ui/accounts/profile_dropdown.js:659-663`, `web/ui/accounts/profile_dropdown.js:750-771`
   - Selector: `#agy-account-menu button[data-testid="account-menu-sync-button"]`
   - Ref vs Live: Antigravity 2.43.1 (`parity/dom/live_rip/profile_dropdown.html`, `profile_dropdown.json`) has 7 menu items (`Accounts`, `View Usage`, `Multi-Monitor`, `Tabs & Sidebar` | `Appearance`, `Settings`, `SSH / Remote`) and height `325.55px`. Live `profile_dropdown.js` appends an 8th `Sync` item (`~363px` tall), and clicking it is a no-op/broken in live shell because `web/ui/dialogs/qr_sync_modal.js` is not loaded (`docs/parity/interactive-wiring-inventory.md:34,201`) and dynamic `import("/ui/dialogs/qr_sync_modal.js")` fails on live routes.

3. **P0 -- Standalone Accounts/Usage/Providers/Security surface completely unmounted in live shell**
   - Location: `web/ui/accounts/accounts.js:1-911`, `web/ui/accounts/index.html:1-392`
   - Selector: `#agy-accounts-dialog`, `#agy-account-switcher`, `#agy-providers-grid`, `#agy-beyondcorp-pac`, `#agy-webauthn-section`
   - Ref vs Live: `web/ui/shell/build_shell.mjs` only loads `sidebar_footer.html` and `profile_dropdown.js`. `accounts.js` and `index.html` are never loaded or mounted (`docs/parity/interactive-wiring-inventory.md:22,56,202-207`), leaving multi-account switching, rotation pool controls, banked reset claiming, 8-provider sign-in, PAC rescan, and caBLEv2 QR unreachable in production.

4. **P0 -- Duplicate `data-role` attribute and misspelled `data-testdata-role` attribute**
   - Location: `web/ui/accounts/index.html:125`, `web/ui/accounts/index.html:131`
   - Selector: `div[data-role="account-telemetry"]`, `button[data-testdata-role="telemetry-switch"]`
   - Ref vs Live: Antigravity 2.43.1 (`parity/dom/live_rip/usage.html`) uses `<div id="account-telemetry"><div data-testid="telemetry-setting-row">...`. Live `index.html:125` writes `data-role="account-telemetry" data-role="telemetry-setting-row"` (browser drops the second `data-role` attribute) and `index.html:131` writes `data-testdata-role="telemetry-switch"` instead of `data-testid`, breaking testid parity and DOM selectors.

### P1 (Major Visual / Functional Parity Gaps)

5. **P1 -- `#agy-account-menu` surface background, border opacity, and shadow mismatch**
   - Location: `web/ui/accounts/profile_dropdown.js:103-112`
   - Selector: `#agy-account-menu`
   - Ref vs Live: Ref (`parity/dom/live_rip/profile_dropdown.json`) computes `backgroundColor: rgb(14, 14, 17)`, `border: 1px solid rgba(255, 255, 255, 0.14)`, `boxShadow: rgba(0, 0, 0, 0.36) 0px 12px 32px 0px`. Live `profile_dropdown.js` sets `background: var(--card, ... #131317)` (`rgb(19, 19, 23)`), `border: 1px solid var(--border, rgba(255,255,255,0.06))`, and `box-shadow: 0 12px 36px rgba(0,0,0,0.34), 0 2px 8px rgba(0,0,0,0.2)`.

6. **P1 -- Sidebar profile trigger markup, ID, avatar, and chevron diverge across 3 implementations**
   - Location: `web/ui/accounts/sidebar_footer.html:18-47`, `web/ui/accounts/profile_dropdown.js:70-100`, `web/ui/accounts/accounts.js:823-895`
   - Selector: `#sidebar-account-footer-button` vs `#agy-sidebar-profile-bar`
   - Ref vs Live: Ref (`parity/dom/live_rip/profile_dropdown.html`) uses `id="agy-sidebar-profile-bar"`, NO avatar `<img>` inside the button, and a `14x14` `<polyline points="6 9 12 15 18 9">` chevron. `sidebar_footer.html` uses `id="sidebar-account-footer-button"`, adds a `24x24` `<img>` (`darcy-avatar.8e9769ba.png`), and uses a `12x12` `<path>` chevron. `accounts.js:833` (`renderSidebarAccountFooter`) introduces a third incompatible variant (`height: 32px`, `padding: 6px 8px`, `font-weight: 500`, `14x14` chevron).

7. **P1 -- Empty `Multi-Monitor` and `Tabs & Sidebar` submenus in `#agy-account-menu`**
   - Location: `web/ui/accounts/profile_dropdown.js:615-635`
   - Selector: `.agy-menu-item-wrap[data-submenu-key="Multi-Monitor"] > .agy-menu-submenu`, `.agy-menu-item-wrap[data-submenu-key="Tabs & Sidebar"] > .agy-menu-submenu`
   - Ref vs Live: Both submenu rows render `aria-haspopup="menu"` and right chevrons (`>`), but pass `buildSubmenu = null`, leaving empty `.agy-menu-submenu` divs suppressed by `.agy-menu-submenu:empty{display:none!important}`. Hovering shows no flyout controls.

8. **P1 -- Hardcoded `"Top"` right-meta text on `Tabs & Sidebar` menu row**
   - Location: `web/ui/accounts/profile_dropdown.js:625`
   - Selector: `.agy-menu-item-wrap[data-submenu-key="Tabs & Sidebar"] .agy-menu-item-right`
   - Ref vs Live: Hardcodes static string `"Top"` instead of reading live tabstrip/sidebar layout state.

9. **P1 -- Usage and Account pane DOM structure, labels, and links diverge from `live_rip/usage.html`**
   - Location: `web/ui/accounts/index.html:92`, `127-134`, `185-200`; `web/ui/accounts/accounts.js:630-790`
   - Selector: `#account-signout-button`, `[data-role="telemetry-switch"]`, `[data-role="agy-btn-see-activity"]`, `[data-role="agy-btn-get-credits"]`, `#agy-quota-gemini-row`, `#agy-quota-claude-row`
   - Ref vs Live:
     - Ref (`live_rip/usage.html`) renders `See Activity` and `Get More AI Credits` as external `<a target="_blank" rel="noopener noreferrer">` links (`antigravity.google/g1-activity`, `antigravity.google/g1-credits`). Live `index.html:185-186` renders `<button>` elements with ZERO click handlers in `accounts.js`.
     - Ref renders `#models-quota` (`data-testid="models-quota-section"`) under `<h3>Model Quota</h3>`; live `index.html:191-200` lacks `data-testid="models-quota-section"` and hardcodes two static cards (`Gemini Models`, `Claude and GPT models`).
     - Ref telemetry row says `"Enable telemetry"` / `"When toggled on, Antigravity collects usage data..."`; live says `"Usage telemetry"` / `"Disabled for enterprise and Google Cloud plans."` and `[data-role="telemetry-switch"]` has no click handler in `accounts.js`.
     - Ref sign-out button text is `"Sign Out"`; live `index.html:92` is `"Sign out"`.

10. **P1 -- Stale `"Tickle Tipson"` identity mixed with `"Darcy Reed"`**
    - Location: `web/ui/accounts/index.html:53-55`, `web/ui/accounts/accounts.js:141`, `src/uikit/accounts/csg_uikit_accounts.c:94`
    - Selector: `#agy-profile-name`, `#agy-profile-avatar img`
    - Ref vs Live: `live_rip/profile_dropdown.html` and `sidebar_footer.html:38` show `"Darcy Reed"`. `index.html:53-55` sets `alt="Darcy Reed"` on the avatar directly beside `"Tickle Tipson"` in `#agy-profile-name`, and `accounts.js:141` seeds `displayName: "Tickle Tipson"`.

11. **P1 -- `csg_usage_ui.c` HTML and JSON schemas mismatch Antigravity & `profile_dropdown.js`**
    - Location: `src/accounts/csg_usage_ui.c:72-155`, `src/accounts/csg_usage_ui.c:157-241`
    - Selector: `.csg-usage-panel`, `.csg-primary-account`, `.csg-quota-row`
    - Ref vs Live: `csg_usage_render_html()` emits custom `.csg-*` classes and inline styles (`font-family:Inter`, `Primary IDE` badge) instead of Antigravity's `.agy-usage-card` / `.agy-card` markup. `csg_usage_render_json()` outputs `{ primary: { models: [...] }, rotationPool: {...} }`, which is incompatible with `profile_dropdown.js:179,190` (`{ ok: true, plan: "...", quotas: [{ label, remaining_pct, reset_in_seconds }] }`), forcing `src/orchestrator/csg_orch_daemon.c:4445` to maintain a separate `render_usage_json()`.

12. **P1 -- Double-firing click handler on provider sign-in buttons**
    - Location: `web/ui/accounts/accounts.js:554`, `595`, `663-676`
    - Selector: `.agy-provider-card`, `.agy-provider-card button.agy-btn.primary`
    - Ref vs Live: `renderProvidersGrid()` binds `apiSignInProvider(prov.slug)` on both `.agy-provider-card` (line 554) and its child `<button>` (line 595) without `ev.stopPropagation()`. Clicking the button bubbles to the card and invokes `apiSignInProvider()` twice.

### P2 (Minor / Polish / Hygiene)

13. **P2 -- Duplicate inline SVG gradient IDs in same DOM**
    - Location: `web/ui/accounts/index.html:208,220`, `web/ui/accounts/accounts.js:19`
    - Selector: `#agy-gem-base`, `#agy-gem-r`, `#agy-gem-y`, `#agy-gem-g`, `#agy-gem-b`
    - Ref vs Live: Both `provider-signin-antigravity` and `provider-signin-gemini-cli` inline identical gradient IDs in the same document.

14. **P2 -- Missing null guards in `accounts.js` tab/footer renderers**
    - Location: `web/ui/accounts/accounts.js:354-377`, `615-617`
    - Selector: `#agy-accounts-title`, `#agy-accounts-subtitle`, `#agy-profile-name`, `#agy-profile-email`
    - Ref vs Live: Direct `.textContent` writes without null checks throw `TypeError` when mounted against partial DOM.

15. **P2 -- Status-banner-only stub handlers in `accounts.js`**
    - Location: `web/ui/accounts/accounts.js:633-638`, `656-661`, `726-750`
    - Selector: `#agy-accounts-close`, `#g1-referral-invite-button` (unbound), `#delete-all-user-data-button`, `#agy-beyondcorp-pac-reload`, `#agy-webauthn-qr-btn`
    - Ref vs Live: Clicking close, delete data, PAC rescan (hardcodes `EXTENSION_FOUND`), or Passkey QR (hardcodes dummy `FIDO:/0194827165493028174650912837465`) only updates `#agy-status-banner` without invoking real backend/IPC operations; `#g1-referral-invite-button` has no listener at all.

16. **P2 -- Hardcoded devbox fallback URL in `profile_dropdown.js`**
    - Location: `web/ui/accounts/profile_dropdown.js:174`
    - Selector: N/A (`fetchLiveUsage`)
    - Ref vs Live: Hardcodes `"https://cantseegravity.env.int.eli.gift/api/usage"` as a fallback fetch target, leaking internal host naming and causing cross-origin credentialed fetches on other origins.

17. **P2 -- Stale comments and icon-size documentation drift in `csg_uikit_accounts`**
    - Location: `src/uikit/accounts/csg_uikit_accounts.h:81`, `src/uikit/accounts/csg_uikit_accounts.c:605`
    - Selector: N/A
    - Ref vs Live: Header comment says `1..58` (actual enum has 68 nodes); C comment says `16x16 box with 8px gap` while code uses `14x14` with `6px` gap.

18. **P2 -- Static hardcoded OAuth `state` and PKCE `verifier` in `csg_uikit_accounts.c`**
    - Location: `src/uikit/accounts/csg_uikit_accounts.c:738-745`
    - Selector: N/A (`build_provider_signin`)
    - Ref vs Live: Uses constant strings `"csg-uikit-state-01"` and `"csg-uikit-pkce-verifier-0123456789abcdefghijklmnopqrstuvwxyz"` instead of CSPRNG-generated per-flow values.

---

## 4. Broken/Unwired/Partial Features & Missing Antigravity Systems

### Broken / Unwired in `web/ui/accounts/`
- **`Sync` menu item (`profile_dropdown.js:659-663`)**: Fails in live shell because `qr_sync_modal.js` is not loaded (`interactive-wiring-inventory.md:34,201`).
- **`accounts.js` + `index.html` + `accounts.css`**: Completely unmounted in live shell; all 4 tabs (`Account`, `Usage`, `Providers`, `Security & PAC`) are unreachable.
- **`seat_management_rpc.js`**: Never imported or invoked anywhere in `web/`.
- **Static `DEFAULT_ACCOUNTS` in `profile_dropdown.js:29-55`**: Account list is hardcoded (`Darcy Reed`, `Ding Allen`); never synced from a live `/api/accounts` endpoint.
- **Unbound buttons in `index.html`**: `g1-referral-invite-button`, `telemetry-switch`, `agy-btn-see-activity`, `agy-btn-get-credits` have no event listeners.
- **No Sign Out action in `#agy-account-menu`**: Live dropdown has no sign-out flow (only unmounted `accounts.js` / Settings pane).

### Partial / Missing in `src/accounts/` & `src/uikit/accounts/`
- **No JSON loader (`csg_accounts.c`)**: `csg_accounts_save_json()` writes `~/.config/...` metadata, but there is NO `csg_accounts_load_json()` to reload persisted accounts on startup.
- **No account removal API (`csg_accounts.c`)**: No `csg_accounts_remove()` exists; UI `Remove` action has no C11 backing function.
- **Per-account vs per-model exhaustion bug (`csg_accounts.c:356-358`)**: When a single model's `remaining_pct` reaches `0.0`, `csg_accounts_record_result()` marks the entire account `CSG_ACCT_QUOTA_EXHAUSTED`, blocking inference for all other models on that account that still have remaining quota.
- **Unhandled UIKit events (`csg_uikit_accounts.c:760-907`)**: 11 of 28 defined `csg_accounts_event_id_t` events (`CLOSE`, `SEARCH_INPUT`, `TAB_ACCOUNT`, `TAB_USAGE`, `TAB_PROVIDERS`, `TAB_SECURITY`, `TOGGLE_AUTO_SWITCH`, `REMOVE_ACCOUNT`, `SIGN_OUT`, `TOGGLE_OVERAGES`, `DELETE_ALL_DATA`) fall through to `default: return false`.
- **67 of 80 `SeatManagementService` RPCs are schema stubs (`csg_uikit_accounts_rpc.c`)**: Only 13 RPCs mutate real state; critical RPCs (`LogOutUser`, `DeleteUser`, `RegisterUser`, `GetPlanStatus`, `GetUserSubscription`, `SetUserApiProviderKey`, `DeleteApiKey`, `GetOneTimeAuthToken`, `UpdateProfile`, etc.) return static placeholders or empty submessages, and the dispatcher is not mounted in `csg_orch_daemon.c`.

### Missing Antigravity 2.43.1 Systems
- **Native/IPC Account Bridge (`window.agyAccountBridge`)**: `web/ui/ipc/ipc_channel_table.json` marks 9 account IPC channels as `"IPC wire binding pending"`.
- **Real BeyondCorp PAC discovery & proxy application**: Only extension IDs and filename constants exist (`beyondcorp_bundled.pac.js`); no filesystem scanner or proxy hook.
- **Real WebAuthn / caBLEv2 hybrid transport**: Only `"FIDO:/"` prefix constant exists; no Noise handshake or WebSocket tunnel to `cable.ua5v.com` / `cable.auth.com`.
- **Real Chrome Cookie Importer**: Only a 6-row metadata table exists (`csg_uikit_accounts_rpc.c`); no CDP or SQLite cookie decryption implementation.
- **Real Google Drive account integration**: Only a 4-field static descriptor `k_gdrive_spec`; no OAuth flow or Drive v3 client.
- **Live `/api/accounts` HTTP endpoints**: No REST/ConnectRPC endpoints for web clients to list accounts, switch primary, claim banked reset, toggle auto-switch, or sign out.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

1. **Zero Mobile Integration (`src/mobile/`)**:
   - None of `src/mobile/csg_mobile.c`, `src/mobile/csg_mobile_jni.c`, Android, or iOS code references `csg_accounts.h`, `csg_usage_ui.h`, `csg_account_dispatch.h`, or `csg_uikit_accounts.h`.
   - Mobile builds have no account switcher, no quota/usage screen, no multi-account rotation, and no provider sign-in/sign-out flow.
2. **Zero Native Desktop & Boot Snapshot Wiring (`src/app/`, `src/ui/`, `Makefile`)**:
   - `src/app/csg_boot_snapshot.c` does not persist or restore `csg_account_store_t` or quota snapshots for instant <50ms desktop first frame.
   - `src/ui/csg_settings.c:90` hardcodes `"Darcy Reed . Ultra"` (with middle dot) at static rect `412, 828, 208x48` instead of calling `csg_uikit_accounts_format_footer_label()`.
   - `Makefile` does not link `src/accounts/*.c` or `src/uikit/accounts/*.c` into the main desktop or WASM targets (only `web/ui/accounts/profile_dropdown.js` is copied to `dist/web/` at `Makefile:88`).
3. **WASM-to-JS Bridge Missing (`window.csgAccountsApi`)**:
   - Both `accounts.js` and `profile_dropdown.js` expect `window.csgAccountsApi` (`setPrimary`, `claimBankedReset`, `selectForIde`, `selectForInference`), but no WASM export wrapper binds `src/accounts/csg_accounts.c` into the browser runtime. Live web always falls back to `profile_dropdown.js`'s `_isProfileDropdownFallback` with hardcoded accounts.
4. **SSR / Zero-Leak Isolation Risk (`sidebar_footer.html`)**:
   - `web/ui/accounts/sidebar_footer.html` hardcodes `Darcy Reed`, `tickletickets@outlook.com`, and `darcy-avatar.8e9769ba.png` directly in static HTML. Unauthenticated SSR responses must never emit real user identity or account metadata.
5. **Mobile Viewport & Touch Usability**:
   - `web/ui/accounts/accounts.css` hardcodes desktop-only fixed pixel geometry (`left: 403px; width: 1024px`, `#settings-nav-item-Usage` at `left: 442px; top: 401px`), making the accounts modal unusable on mobile viewports (`< 1024px`).
   - `#agy-account-menu` relies on CSS `:hover > .agy-menu-submenu` for the `View Usage` flyout with no tap-to-toggle or stacked mobile sheet fallback.
