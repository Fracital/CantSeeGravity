# Accounts, Profile Switching, Multi-Provider Auth & PAC Parity Audit

This document enumerates every account, profile, provider sign-in, quota/reset,
BeyondCorp PAC, and WebAuthn/caBLEv2 surface grounded in the captured baseline
(`parity/`) and mapped to `@infra`'s C11 account model (`src/accounts/csg_accounts.h`)
and `@oauth`'s provider table (`src/providers/csg_provider.h`).

## Captured Surface & Geometry Table

| Surface / Element | Provenance | Artifact & Locator | Exact Rect (x, y, w, h) |
| --- | --- | --- | --- |
| Root Viewport | CAPTURED | `parity/dom/geometry.json[0]` | `0, 0, 1829, 983` |
| Sidebar Settings Trigger | CAPTURED | `parity/dom/geometry.json[744]` | `8, 943, 240, 32` |
| Modal Presentation Scrim | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[0]` | `0, 0, 1829, 983` |
| Settings / Accounts Dialog | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[1]` | `403, 98, 1024, 786` |
| Dialog Close Button | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[2]` | `1382, 115, 28, 28` |
| Search Settings Combobox | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[3]` | `413, 112, 206, 30` |
| Usage Nav Item | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[12]` | `442, 401, 170, 20` |
| Sidebar Profile Button (`settings-nav-item-Account`) | CAPTURED | `08_settings_modal.json` `diff.moved[0].after` & `main.js` L14302 | `412, 828, 208, 48` |
| Profile Display Name (`Tickle Tipson`) | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[21]` | `456, 834, 156, 20` |
| Profile Email (`tickletickets@outlook.com`) | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[22]` | `456, 854, 156, 16` |
| Pane Heading (`h2`) | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[23]` | `715, 123, 624, 28` |
| Account Refresh Button (`settings-account-refresh-button`) | CAPTURED | `parity/reverse/bundles/main.js` L14535 (`vKc`) | `841, 123, 28, 28` |
| Pane Subtitle | CAPTURED | `parity/dom/menus/diffs/08_settings_modal.json` `diff.added[24]` | `715, 155, 624, 20` |
| Account Plan, Email, Referral, Delete Data, ToS | CAPTURED | `parity/reverse/bundles/main.js` L14523-14545 (`vKc`, `uKc`) | `715, 195, 624, 148` |
| Usage & Multi-Account Quota Rings | CAPTURED | `web/ui/settings/captures/pane_usage.png` & `src/accounts/csg_usage_ui.c` | `715, 811, 624, 152` |
| Preload Account Bridge (`window.agyAccountBridge`) | CAPTURED | `parity/reverse/asar/dist/preload.js` L2384-2416 | N/A (IPC bridge) |
| BeyondCorp PAC Discovery (`beyondcorp_bundled.pac.js`) | CAPTURED | `parity/reverse/asar/dist/beyondcorpPac.js` L40-118 | `715, 979, 624, 64` |
| WebAuthn & caBLEv2 (`webauthn:cable-get-assertion`, `FIDO:/`) | CAPTURED | `parity/reverse/asar/dist/webauthn.js` & `cablev2.js` L55-115 | `715, 1059, 624, 108` |
| Chrome Cookie Importer (CDP / SQLite) | CAPTURED | `parity/reverse/asar/dist/chromeCookieImporter.js` | `715, 1113, 624, 54` |
| Multi-Account Switcher Pool & Provider Sign-In Grid | DESIGN | Synthesized inside captured `624px` modal content column using `custom_properties.json` tokens | `715, 359, 624, 196` / `715, 571, 624, 224` |

## Real C11 API Wiring

- **Primary switch**: `CSG_ACCT_EV_SET_PRIMARY` calls `csg_accounts_set_primary(store, account_id)` in `src/accounts/csg_accounts.c`.
- **IDE binding**: `CSG_ACCT_EV_SELECT_FOR_IDE` calls `csg_accounts_select_for_ide(store)` and always returns the single `CSG_ROLE_PRIMARY` account.
- **Inference rotation**: `CSG_ACCT_EV_SELECT_FOR_INFERENCE` calls `csg_accounts_select_for_inference(store, model_id, now_sec)`.
- **Banked reset**: `CSG_ACCT_EV_CLAIM_BANKED_RESET` calls `csg_accounts_claim_banked_reset(store, account_id, model_id, now_sec)`.
- **Provider OAuth flows**: `CSG_ACCT_EV_SIGN_IN_*` calls `csg_provider_get()` and `csg_oauth_build_auth_request()` in `src/providers/csg_oauth.c` across all 7 `@oauth` providers plus `chatgpt-web` via `agyAccountBridge.signInChatGptWeb`.
- **Usage JSON**: `CSG_ACCT_EV_REFRESH_USAGE` calls `csg_usage_render_json()` in `src/accounts/csg_usage_ui.c`.

## Checklist Coverage

- `profile-accounts-0001..0092` (92 rows: 86 PARITY, 6 DESIGN)
- `auth-oauth-0001..0010` (10 rows: 9 PARITY, 1 DESIGN)
- Account/Usage rows inside `settings-keys-*` (`settings-keys-0014`, `0023`, `0024`, `0055`, `0081`, `0105`)
