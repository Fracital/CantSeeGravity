# Brave Sync v2 protocol specification

## Upstream sources and license

Search of `/home/dev/src/` found no existing Brave checkouts (`brave-core`, `brave-browser`, or `go-sync`). Upstream sources were checked out into `/home/dev/src/cantseegravity/reverse/brave/` and recorded in `reverse/brave/SOURCE` prior to inspection:

- `brave/go-sync` (`https://github.com/brave/go-sync.git`), commit `76745a639255f81c5a4a3d5093d6a3f0fa53f50e` (2026-11-06), license Mozilla Public License Version 2.0 (`MPL-2.0`).
- `brave/brave-core` (`https://github.com/brave/brave-core.git`, sparse checkout `LICENSE`, `components/brave_sync/`), commit `77d2124e5363818d17644eab25a524cacb8a4d17` (2026-12-25), license Mozilla Public License Version 2.0 (`MPL-2.0`).

MPL-2.0 is a file-level copyleft license requiring MPL-2.0 notices and source disclosure on copied files. CantSeeGravity does not copy Go or C++ source from Brave; it implements against the public protocol in pure C11 and binds to holyWisp's `libholywisp-sync.a`.

## Sync chain architecture

Brave Sync v2 connects devices in a peer group (sync chain) through an untrusted relay store (`device -> server -> device`) without user accounts or server-side passwords.

1. **Root seed**: A 32-byte random seed (`DEFAULT_SEED_SIZE = 32` in `components/brave_sync/crypto/crypto.h`) generated on the first device.
2. **Passphrase encoding**: Encoded into 24 BIP39 mnemonic words via `PassphraseFromBytes32` (`bip39_mnemonic_from_bytes`) plus a 25th time-limited word (`TimeLimitedWords::GenerateForNow` in `components/brave_sync/time_limited_words.h`) that encodes an expiration date relative to `words_v2_epoch_` so stale join codes fail with `kExpired` or `kValidForTooLong`.
3. **Identity keypair derivation**: `DeriveSigningKeysFromSeed` runs `HKDF-SHA512` (RFC 5869) over the 32-byte seed with salt and info to produce a 32-byte Ed25519 seed, then derives `(ed25519_public_key[32], ed25519_private_key[64])`. The hex-encoded Ed25519 public key is the server-visible `clientID` (chain identifier).
4. **Content encryption**: Sync entity payloads are encrypted client-side before upload. In Chromium/Brave Sync v2, each encrypted entity stores `EntitySpecifics.encrypted` (`EncryptedData { key_name, blob }`), derived from the chain passphrase via Nigori. `brave_sync::crypto` also provides NaCl `crypto_secretbox` (XSalsa20-Poly1305) with a 24-byte nonce (`counter[2] || random[20] || padding[2]`). The server never holds the seed or content encryption key.

## Transport and authentication

From `go-sync/controller/controller.go` and `go-sync/auth/auth.go`:

- **Endpoint**: `POST /command/`
- **Request compression**: Optional `Content-Encoding: gzip`; decompressed body capped at `payloadLimit10MB` (10,485,760 bytes).
- **Content framing**: Binary Protocol Buffers (`sync_pb.ClientToServerMessage` request, `sync_pb.ClientToServerResponse` response).
- **Authorization header**:
  ```
  Authorization: Bearer base64url(timestamp_hex|signed_timestamp_hex|public_key_hex)
  ```
  - `timestamp_hex`: Hex-encoded ASCII decimal Unix timestamp in milliseconds.
  - `signed_timestamp_hex`: Hex-encoded 64-byte Ed25519 signature over the raw ASCII timestamp bytes.
  - `public_key_hex`: Hex-encoded 32-byte Ed25519 public key (becomes `clientID` in request context).
- **Replay and revocation checks**:
  - Server verifies `ed25519.Verify(publicKey, timestampBytes, signedTimestamp)`.
  - Server enforces `|now_ms - timestamp| <= 86400000` (`TokenMaxDuration`, +/- 24 hours).
  - Server checks `BLOCKED_CLIENT_IDS` environment list and the `disabled_chain` datastore marker (`middleware/disabled_chain.go`).

## Wire protocol messages and fields

Exact protobuf fields from `go-sync/schema/protobuf/sync_pb/{sync.proto, sync_entity.proto, encryption.proto, data_type_progress_marker.proto, entity_specifics.proto}`:

### `ClientToServerMessage` (`sync.proto`)

| Field | Tag | Type | Meaning |
| --- | --- | --- | --- |
| `share` | 1 | `required string` | Logging identifier (may be empty) |
| `protocol_version` | 2 | `optional int32` | Default `99` |
| `message_contents` | 3 | `required Contents` | `COMMIT = 1`, `GET_UPDATES = 2`, `CLEAR_SERVER_DATA = 5` |
| `commit` | 4 | `optional CommitMessage` | Present when `message_contents == COMMIT` |
| `get_updates` | 5 | `optional GetUpdatesMessage` | Present when `message_contents == GET_UPDATES` |
| `store_birthday` | 7 | `optional string` | Server store epoch (`"1"` in `go-sync`) |
| `debug_info` | 10 | `optional DebugInfo` | Client debug telemetry |
| `bag_of_chips` | 11 | `optional ChipBag` | Opaque server state echoed by client |
| `api_key` | 12 | `optional string` | Client API key |
| `client_status` | 13 | `optional ClientStatus` | Includes `is_sync_feature_enabled` |
| `clear_server_data` | 15 | `optional ClearServerDataMessage` | Present when `message_contents == CLEAR_SERVER_DATA` |

### `CommitMessage` and `CommitResponse` (`sync.proto`)

`CommitMessage`:
- `entries` (tag 1, `repeated SyncEntity`): Entities to create (`version == 0`) or update (`version > 0`).
- `cache_guid` (tag 2, `optional string`): Committing device GUID; persisted as `originator_cache_guid` on new items.
- `config_params` (tag 4, `optional ClientConfigParams`): Enabled type IDs and single-client invalidation hints.
- `client_contexts` (tag 5, `repeated DataTypeContext`): Per-type client context.
- `padding` (tag 6, `optional string`): 256-byte random ASCII CRIME mitigation when compressed.

`CommitResponse.EntryResponse` (repeated group tag 1):
- `response_type` (tag 2, `required ResponseType`): `SUCCESS = 1`, `CONFLICT = 2`, `RETRY = 3`, `INVALID_MESSAGE = 4`, `OVER_QUOTA = 5`, `TRANSIENT_ERROR = 6`.
- `id_string` (tag 3, `optional string`): Server-assigned UUID for new items or existing entity ID.
- `version` (tag 6, `optional int64`): New server version (set to server `mtime` in milliseconds in `go-sync`).
- `error_message` (tag 9, `optional string`): Diagnostic error string.
- `mtime` (tag 10, `optional int64`, deprecated): Server modification timestamp in milliseconds.

### `GetUpdatesMessage` and `GetUpdatesResponse` (`sync.proto`, `data_type_progress_marker.proto`)

`GetUpdatesMessage`:
- `fetch_folders` (tag 3, `optional bool`, default `true`): Whether folder entities are returned.
- `from_progress_marker` (tag 6, `repeated DataTypeProgressMarker`): Per-datatype client cursor (`data_type_id` tag 1, opaque `token` tag 2; in `go-sync` this is a protobuf varint encoding the last observed `mtime` in ms).
- `streaming` (tag 7, `optional bool`, default `false`): Chunked streaming mode.
- `need_encryption_key` (tag 8, `optional bool`, default `false`): Request initial key metadata on `NEW_CLIENT`.
- `get_updates_origin` (tag 9, `optional SyncEnums.GetUpdatesOrigin`): `NEW_CLIENT`, `PERIODIC`, `GU_TRIGGER`, etc.
- `is_retry` (tag 10, `optional bool`, default `false`).

`GetUpdatesResponse`:
- `entries` (tag 1, `repeated SyncEntity`): Ordered by ascending `mtime`, capped at `maxGUBatchSize = 500`.
- `changes_remaining` (tag 4, `optional int64`): `1` if more pages remain, `0` when caught up.
- `new_progress_marker` (tag 5, `repeated DataTypeProgressMarker`): Updated cursor token set to the `mtime` of the last returned entity per type.
- `encryption_keys` (tag 6, `repeated bytes`): On `NEW_CLIENT` for Nigori (`47745`), `go-sync` sends a dummy `[]byte("1234")` that the client overwrites locally because the server never holds encryption keys.

### `SyncEntity`, `EntitySpecifics`, and `EncryptedData`

`SyncEntity` (`sync_entity.proto`):
- `id_string` (tag 1): Client temporary ID on create; server UUID on response and subsequent updates.
- `parent_id_string` (tag 2): Legacy hierarchy parent ID.
- `version` (tag 4, `int64`): `0` for create; positive server version for optimistic concurrency update.
- `mtime` (tag 5, `int64`): Modification time in Unix milliseconds (server-assigned on commit).
- `ctime` (tag 6, `int64`): Creation time in Unix milliseconds.
- `name` (tag 7), `non_unique_name` (tag 8): Display names.
- `server_defined_unique_tag` (tag 10): Server-created singleton tag (for example, root folders and Nigori).
- `deleted` (tag 18, `bool`): Tombstone flag (soft delete).
- `originator_cache_guid` (tag 19) and `originator_client_item_id` (tag 20): Identify original creator for idempotent reconciliation if a commit response is lost.
- `specifics` (tag 21, `EntitySpecifics`): Contains `encrypted` (tag 1, `EncryptedData { key_name, blob }`) when encrypted, plus the empty datatype extension tag so the server can route by `DataType` without decrypting.
- `folder` (tag 22, `bool`): Folder marker.
- `client_tag_hash` (tag 23, `string`): `base64(SHA1(client_tag))` enforcing at-most-one live entity per client tag per chain.
- `unique_position` (tag 25, `UniquePosition`): Ordering for bookmarks.

### `ClientToServerResponse` (`sync.proto`)

- `commit` (tag 1), `get_updates` (tag 2), `clear_server_data` (tag 15).
- `error_code` (tag 4, `SyncEnums.ErrorType`, default `UNKNOWN`).
- `error_message` (tag 5).
- `store_birthday` (tag 6, `"1"` in `go-sync`).
- `client_command` (tag 7): `go-sync` sets `set_sync_poll_interval = 30` seconds and `max_commit_batch_size = 90` entities.
- `new_bag_of_chips` (tag 14).

## Record store, cursors, idempotency, and conflict model

From `go-sync/datastore/sync_entity.go`, `go-sync/schema/dynamodb/table.json`, and `go-sync/command/command.go`:

1. **Primary table and GSI**:
   - Primary key: `(ClientID HASH, ID RANGE)`.
   - Global Secondary Index `ClientIDDataTypeMtimeIndex`: `(ClientID HASH, DataTypeMtime RANGE)` where `DataTypeMtime = "<dataType>#<mtime_ms>"`, projecting `Folder`.
   - Unique tag enforcement: When `ClientDefinedUniqueTag` or `ServerDefinedUniqueTag` is set, `go-sync` writes a companion tag item `(ClientID, "Client#" + tag)` or `(ClientID, "Server#" + tag)` in the same `TransactWriteItems` call with `attribute_not_exists(ClientID)`. Soft-deleting an entity transactionally deletes its `Client#` tag item so the tag can be recreated later.
2. **Per-device cursors**:
   - Each device persists its own `DataTypeProgressMarker.token` per datatype.
   - `GetUpdatesForType` queries `DataTypeMtime` strictly after `token` (`<dataType>#<token+1>` to `<dataType+1>#0`), sorted by ascending `mtime`.
   - Redis caches `(clientID#dataType -> latest_mtime)` to short-circuit `PERIODIC` polls with zero DB reads when unchanged.
3. **Commit and optimistic concurrency**:
   - Create (`version == 0`): Server assigns a UUID `ID` (or `client_tag_hash` for `HistoryTypeID = 963985`), sets `Version = Mtime = now_ms`, and rejects duplicate tags with `CommitResponse_CONFLICT`.
   - Update (`version > 0`): Conditional write requires `attribute_exists(ClientID) AND Version == oldVersion` (except `HistoryTypeID`). If another device committed first, the conditional write fails and returns `CommitResponse_CONFLICT`. The client must pull (`GetUpdates`), merge locally, and retry with the latest server version.
   - Tombstones: Deletes set `Deleted = true` with a new `Version` and `Mtime` so other devices observe the deletion on their next pull.
4. **Quotas and limits**:
   - Maximum 50 active devices per chain (`deviceInfoTypeID = 154522`, returns `SyncEnums_THROTTLED`).
   - Maximum 50,000 non-deleted normal objects (`maxClientObjectQuota`) and 30,000 history objects (`maxClientHistoryObjectQuota`), with 14-day TTL on history entities (`HistoryExpirationIntervalSecs = 14 * 86400`).
5. **Chain reset**:
   - `CLEAR_SERVER_DATA` writes `(ClientID, "disabled_chain")` first, then batch-deletes all entities for `ClientID` in 100-item pages and purges Redis type mtime keys.
6. **Self-hosted object storage note**:
   - `brave/go-sync` stores `Specifics` inline in DynamoDB (subject to the 400 KiB DynamoDB item limit and 10 MiB HTTP payload limit) and does not bundle S3 blob offloading. For large IDE artifacts (long chat transcripts or workspace snapshots), CantSeeGravity chunks or references external object storage if payloads exceed the per-record cap.

## Mapping to holyWisp `libhw_agy_sync.so` and `libholywisp-sync.a`

CantSeeGravity runs its sync service as a pure C11 holyWisp module (`libhw_agy_sync.so`) backed by Postgres/app_pools (`sync_chains`, `sync_devices`, `sync_log`) and links the client side against `include/holywisp/sync_client.h` (`libholywisp-sync.a`):

| Brave Sync v2 concept | holyWisp `sync_client.h` / `libhw_agy_sync.so` equivalent |
| --- | --- |
| 32-byte BIP39 seed -> HKDF -> Ed25519 pubkey + content key | `hw_sync_derive_chain_key(seed, seed_len, out_chain_id[32], out_enc_key[32])` |
| `ClientID` + device `cache_guid` | `chain_id[32]` + `device_id[32]` in `hw_sync_client` |
| `SyncEntity` (`id_string`, `version`, `mtime`, `deleted`, `specifics.encrypted`) | `hw_sync_record { entity_id[128], version, seq, updated_ms, op (PUT/DEL), payload, payload_len, payload_cap }` |
| `EncryptedData { key_name, blob }` | `hw_sync_seal_record` / `hw_sync_open_record` (AEAD with key version byte reserved for key rotation) |
| `DataTypeProgressMarker.token` | Monotonic `hw_sync_cursor { uint64_t seq }` via `hw_sync_get_cursor` / `hw_sync_set_cursor` |
| `CommitMessage` + `CONFLICT` | `hw_sync_push(c, records, count, out_cursor, out_conflict_version)` returning `HW_SYNC_ERR_CONFLICT (-4)` |
| `GetUpdatesMessage` + `changes_remaining` | `hw_sync_pull(c, out_records, max_records, out_count, arena, arena_cap, out_next_cursor, out_has_more)` |
| `disabled_chain` / device revocation | `HW_SYNC_ERR_REVOKED (-8)` |
