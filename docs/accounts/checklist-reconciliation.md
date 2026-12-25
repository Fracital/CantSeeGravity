# Infra checklist reconciliation

Reconciled against `docs/checklist/feature_parity.json` (4,041 total rows; 512 assigned to `infra`, plus 6 reassigned from `oauth`).

## Reassigned account and import rows (done and verified)

- `profile-accounts-0087..0092` (6 rows misassigned to `oauth` in the checklist, owned by `infra` per path ownership):
  - Implemented and verified in `src/accounts/csg_accounts.{h,c}`, `src/accounts/csg_usage_ui.{h,c}`, `src/accounts/csg_account_dispatch.{h,c}`, `src/import/csg_import.{h,c}`, `docs/accounts/accounts-and-import.md`, and `docs/accounts/unkernel-report.md`.
  - Both `csg_test_accounts_import` (against the real Antigravity install: 16 custom models, 5,942 DB conversations, 25 imported and verified transcripts, primary Google account seeded) and `test_primary_dispatch` pass under `-std=c11 -Wall -Wextra -Werror -Wpedantic` with zero heap allocations in `src/accounts/`.

## Build, Release and Packaging Pipeline (5 rows)

- `build-packaging-0001..0003` (PARITY: custom URL protocol scheme handler, release channel metadata, packaged node wrapper entrypoint): packaging metadata and release pipeline live in holyWisp CI (`e9x/cantseegravity`, webhook active, run `6b2df307-7d7` and push run `6b2df3cd-e388` both green across 6/6 cross targets).
- `build-packaging-0004` (DESIGN: cross-platform build descriptor for mobile Android): Android NDK r27c staged and 3/3 Android targets compile clean (owned by `mobile` and `web` in `.holywisp-ci.json`).
- `build-packaging-0005` (DESIGN: ASAR package manifest baseline): captured in `parity/reverse/asar_manifest.json` (read-only baseline owned by Main Worker).

## Backend Routes, Proto Contracts and Flag Sync (507 rows)

- Quota, account, and plan RPCs (`GetUserQuotaSummary`, `RetrieveUserQuotaSummary`, `ClaimBankedQuotaReset`, `GetPlanStatus`, `GetCascadeModelConfigs`, `SetDefaultPluginAuthAccount`, `SetPluginAuthAccountLabel`): modeled 1:1 in `src/accounts/csg_accounts.{h,c}` and `src/accounts/csg_usage_ui.{h,c}`.
- Remaining backend server RPCs (`ApiServerService/*`, `SeatManagementService/*`, `KnowledgeBaseService/*`, `AnalyticsService/*`, and developer preference flags `jetski.developer.*`): upstream first-party backend endpoints consumed by the client rather than re-implemented server-side; client-side request framing is owned by `oauth` (`src/providers/`) and settings persistence by `ui-settings` (`src/uikit/settings/`).
