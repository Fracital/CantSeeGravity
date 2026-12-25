# OAuth track reconciliation against feature_parity.json

Reconciled against `docs/checklist/feature_parity.json` (4,041 total rows; 102 assigned to `oauth`: 10 in `Auth, OAuth, WebAuthn & caBLEv2` and 92 in `Profile, Account Switching & BeyondCorp PAC`).

## Implemented and verified

- `auth-oauth-0010` (`DESIGN`, `src/providers/csg_oauth.c`): implemented and passing 6/6 strict C11 suites in `src/providers/test_providers_adapter.c` (plus `csg_provider_table.c`, `csg_harness.c`, `csg_request_builder.c`, `src/adapter/csg_tool_adapter.c`, 7 `.headers.spec` files, and 4 real OAuth consent screenshots).
- `auth-oauth-0003` (`PARITY`, `parity/reverse/asar/dist/authBootstrap.js`): `POST /auth/mint` (`x-codeium-csrf-token`, omitted `Origin`) and `#t=<bootstrapToken>` flow documented in `docs/providers/antigravity.md`.

## Checklist owner mismatches (checklist should reassign)

- `profile-accounts-0087` to `profile-accounts-0092` (6 rows pointing at `docs/accounts/`, `src/accounts/`, `src/import/`): owned and already delivered by `@infra`.
- `profile-accounts-0001` to `profile-accounts-0004` (Profile menu overlay `parity/dom/menus/06_profile_menu.json`, `06_profile_menu.png`, Settings Account and Google Drive tabs): owned by `@ui-menus` and `@ui-settings`.

## Remaining parity gaps (not yet ported to C)

- `auth-oauth-0001`, `auth-oauth-0002`: caBLEv2 transport (`parity/reverse/asar/dist/cablev2.js`) and WebAuthn platform bridge (`parity/reverse/asar/dist/webauthn.js`).
- `auth-oauth-0004` to `auth-oauth-0009`: Chrome cookie import pipeline (`chromeCookie{Cdp,Decrypt,ImportIpc,Importer,Sqlite,Writer}.js`).
- `profile-accounts-0005`: preload bridge `window.agyAccountBridge` (`parity/reverse/asar/dist/preload.js:L2384`).
- `profile-accounts-0006` to `profile-accounts-0085` (80 rows): `exa.seat_management_pb.SeatManagementService/*` RPC client stubs.
- `profile-accounts-0086`: BeyondCorp PAC proxy auto-config (`parity/reverse/asar/dist/beyondcorpPac.js`).
