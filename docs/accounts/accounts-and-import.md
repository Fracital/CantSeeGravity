# Accounts model, View Usage UI, and Antigravity importer

## Primary Google account model

`src/accounts/csg_accounts.h` and `src/accounts/csg_accounts.c` implement a strict single-primary account model in C11:

- **Primary account (`CSG_ROLE_PRIMARY`)**: at most one signed-in Google account is marked primary. Calling `csg_accounts_add(..., CSG_ROLE_PRIMARY, ...)` or `csg_accounts_set_primary(store, id)` atomically demotes any previous primary to `CSG_ROLE_ROTATION`.
- **IDE behavior binding**: `csg_accounts_select_for_ide(store)` returns only the `CSG_ROLE_PRIMARY` account. Remote sessions, harness identity, request attribution, default model access, and settings sync always use this account and never silently switch to a rotation account.
- **Rotation pool (`CSG_ROLE_ROTATION`)**: every non-primary account is rotation-only. `csg_accounts_select_for_inference(store, model_id, now_sec)` prefers the primary account while it is active and above `quota_floor_pct` (default `5.0%`), then rotates across eligible `CSG_ROLE_ROTATION` accounts ordered by highest remaining quota for `model_id` with least-recently-used tie breaking.
- **Status tracking**: `csg_accounts_record_result()` tracks HTTP `200` usage, `429` cooldown windows (`retry_after_sec`), quota exhaustion, and `401`/`403` auth expiry. `csg_accounts_claim_banked_reset()` implements `ClaimBankedQuotaReset` semantics.
- **Persistence**: `csg_accounts_save_json()` writes account metadata atomically via temp file plus `rename()` with `0600` permissions and never logs or writes raw OAuth tokens.

## View Usage UI parity

`src/accounts/csg_usage_ui.h` and `src/accounts/csg_usage_ui.c` mirror the captured Antigravity model picker and View Usage surface (`parity/screenshots/05_model_picker.png`, `parity/dom/menus/05_model_picker.json`, `parity/css/custom_properties.json`):

- Exact dark palette tokens: `#070708` background, `#131317` card surface, `#2F71E3` primary badge, `#7aae66` healthy quota bar, `#f3c949` warning, `#de5555` critical, `#87888F` muted text.
- Seeded default model buckets: `Gemini Neon (Medium)`, `Orchestrator Gemini Neon (Medium)`, `Claude Sonnet 5.5 (Medium)`, `Gemini Helium (Medium)`, and `Gemini Hydrogen (Medium)`.
- Emits both structured JSON (`csg_usage_render_json`) for C/HTML bindings and a ready-to-mount HTML fragment (`csg_usage_render_html`) with the `Refresh plan and quota` control, `Primary IDE` badge, per-model reset countdowns, and rotation pool summary.

## Real Antigravity settings and chat importer

`src/import/csg_import.h` and `src/import/csg_import.c` read directly from a live Antigravity installation on disk (zero mocked fixtures):

- `$HOME/.gemini/antigravity/antigravity_state.pbtxt`: onboarding completion, `last_selected_agent_model`, and all `custom_models_config` definitions.
- `$HOME/.config/Antigravity/app_storage.json`: `agy.onboarding.lastLoginUsername`, `agy.onboarding.lastLoginIsGcpTos`, `hubSurfaceBackgroundColor`, `zoomLevel`, and `auxPaneWidth`.
- `$HOME/.config/Antigravity/window_state.json`: window bounds and maximized/fullscreen flags.
- `$HOME/.gemini/antigravity/conversation_summaries.db`: opened read-only via SQLite3 URI (`mode=ro&immutable=1`) so it never locks a live Antigravity instance; imports conversation metadata ordered by `last_modified_time DESC`.
- `$HOME/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl`: verifies transcript presence, byte size, and line count per imported conversation.
- Automatically seeds the `CSG_ROLE_PRIMARY` Google account in `csg_account_store_t` from `agy.onboarding.lastLoginUsername` and attaches imported custom models.
