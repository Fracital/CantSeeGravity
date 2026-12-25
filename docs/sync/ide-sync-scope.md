# CantSeeGravity IDE sync scope and client integration

## Ownership and architecture

`src/sync/` is a thin, pure C11 binding layer over holyWisp's `libholywisp-sync.a` (`include/holywisp/sync_client.h`). It does not reimplement HTTP, TLS, or AEAD transport.

- **Server module**: Built and deployed by holyWisp as `libhw_agy_sync.so` (`hw_app_module_v1`, Postgres-backed `sync_chains`, `sync_devices`, `sync_log`).
- **Transport client**: `libholywisp-sync.a` (`hw_sync_client` caller-owned 1024-byte opaque state, zero internal `malloc`).
- **IDE binding (`src/sync/`)**: Maps IDE domain entities onto `hw_sync_record`, enforces per-account isolation and the primary-account invariant, resolves conflicts deterministically, and persists the local change log and cursor across restarts.

## Synced IDE domains and keyspace

Every synced entity ID fits within `HW_SYNC_ENTITY_ID_MAX` (128 bytes) and is strictly scoped by account ID so accounts on the same machine cannot bleed state into each other:

```
acct/<account_id>/settings/<setting_key>
acct/<account_id>/chats/<chat_id>
acct/<account_id>/sessions/<session_id>
acct/<account_id>/accounts/state
acct/<account_id>/accounts/provider/<provider_id>
```

| Domain | Prefix | Payload contents (encrypted client-side) | Conflict policy |
| --- | --- | --- | --- |
| Settings | `acct/<id>/settings/<key>` | Theme ID, snow toggle, keybindings, editor/UI preferences, active model | Deterministic Lamport + HLC LWW (`csg_sync_apply_remote`) |
| Chats and history | `acct/<id>/chats/<chat_id>` | Conversation metadata, workspace binding, message digest/chunks | Append/merge by message timestamp; tombstone wins on explicit delete |
| Sessions | `acct/<id>/sessions/<session_id>` | Active workspace path, open panel ID, execution mode, cursor/scroll state | LWW by `(lamport, hlc_ms, device_id)` |
| Account and provider state | `acct/<id>/accounts/...` | Account role (`CSG_ROLE_PRIMARY` vs `CSG_ROLE_ROTATION`), state, label, plan tier, `token_fingerprint`, quota summary, provider preferences | Primary-account invariant enforced on apply (see below) |

Raw OAuth access tokens, refresh tokens, and client secrets are never placed in synced payloads. Only the redacted `token_fingerprint` from `src/accounts/csg_accounts.h` is synced.

## Per-account isolation and primary-account invariant

Aligned with `src/accounts/csg_accounts.h` (`@infra`):

1. **Per-account isolation**: Each signed-in Google account has its own namespace prefix `acct/<account_id>/...` and its own sync chain binding. A client operating on account A rejects any incoming record whose `entity_id` does not match `acct/<account_A>/`.
2. **Primary account vs rotation-only accounts**:
   - Exactly one account in `csg_account_store_t` is marked `CSG_ROLE_PRIMARY`.
   - Only the primary account drives IDE behaviors (remote sessions, settings sync, chat history sync, active workspace state).
   - Accounts marked `CSG_ROLE_ROTATION` participate only in inference quota rotation. Their metadata (`role`, `state`, `label`, `provider`, `token_fingerprint`, cooldown/quota snapshots) may be recorded under the primary account's `acct/<primary_id>/accounts/state` manifest so other devices in the chain know the rotation pool, while never promoting a rotation account to drive IDE settings or sessions.
   - When a remote `accounts/state` record promotes a new primary account with a higher `(lamport, hlc_ms)`, the local binding demotes the previous primary to `CSG_ROLE_ROTATION` so the single-primary invariant holds across all devices.

## Local change log, cursor persistence, and key versioning

- **Zero per-frame allocation and idle budget**: All runtime state (`csg_sync_state_t`, `csg_sync_binding_t`, `hw_sync_client`, bounded 128-entry oplog ring, caller-supplied pull arena) lives in caller-owned static or arena memory. No `malloc` runs on the UI tick path, and no idle timers are registered.
- **Cursor and oplog persistence**: A compact binary checkpoint file (`CSG_SYNC_STATE_MAGIC = "CSGSYNC1"`, mode `0600`) stores:
  - Header: magic, format version (`1`), `key_version` (`uint8_t`, reserved for holyWisp's key-version byte and rotation protocol), `chain_id[32]`, `device_id[32]`, `account_id[64]`, `base_url[256]`, `cursor.seq` (`uint64_t`), `lamport` (`uint32_t`), `pending_count` (`uint32_t`), and CRC32/integrity check.
  - Body: serialized pending `csg_sync_record_t` entries not yet acknowledged by `hw_sync_push`.
  - Written atomically via write-to-temp + `rename()` so a crash or restart resumes from the exact last committed cursor without losing queued local mutations.

## How the IDE core calls `src/sync/`

`src/ide/` interacts only with public functions in `src/sync/csg_sync.h` and `src/sync/csg_sync_bind.h`:

1. **Startup**: Call `csg_sync_bind_init(...)` with the primary account ID from `csg_accounts_select_for_ide()`, the sync service URL, and the derived chain keys (or load persisted state via `csg_sync_bind_load_state(bind, path)`).
2. **Local edits (non-blocking, UI thread safe)**: Call `csg_sync_put_setting`, `csg_sync_put_chat`, `csg_sync_put_session`, or `csg_sync_put_account_state`. These validate the account prefix, format the record, and append to the bounded ring oplog with zero heap allocation and zero network I/O.
3. **Sync cycle (background worker or explicit user trigger)**: Call `csg_sync_bind_flush(bind, &out_conflict)` to drain pending records through `hw_sync_push`, and `csg_sync_bind_pull(bind, arena, arena_cap, &out_applied)` to pull remote changes through `hw_sync_pull`, validate per-account isolation, apply via `csg_sync_apply_remote`, and persist the updated cursor.
4. **Endpoint repointing and key rotation**: Call `csg_sync_bind_set_url(bind, new_url)` (forwarding to holyWisp's base URL repoint call) and `csg_sync_bind_set_key_version(bind, key_ver)` without changing any IDE call sites.
