# Slice 20 Inventory: Net, Sync, QR, and KNWP2 Integration (`net-sync-knwp2`)

Read-only line-by-line audit of `src/net/`, `src/sync/`, `src/qr/`, and KrunkNative `knwp2.h` + `knwp2.c` (+ `knwp2_wire_test.c`) to catalog implemented capabilities, defects/gaps, and exact KNWP2 binary delta + tANS neural networking integration into CantSeeGravity.

## 1. Files & Line Counts

### CantSeeGravity (`src/net/`, `src/sync/`, `src/qr/`)

| File | Lines | Role |
|---|---:|---|
| `src/net/csg_pb.h` | 171 | Zero-alloc protobuf3 varint/wire codec + ConnectRPC 5-byte envelope |
| `src/net/csg_proto.h` | 231 | CSG1 28-byte packet header, CRC32, RFC 1982 seq math, 6-byte fragment header |
| `src/net/csg_socket.h` | 135 | Socket vtable (`UDP`, `MEM`, `WEB`), RFC 6455 WS & WebTransport framing decls |
| `src/net/csg_socket.c` | 426 | Monotonic/mock clock, in-memory ring pipe, web queues, WS/WT codecs, OS UDP |
| `src/net/csg_transport.h` | 167 | Reliable/unordered/ordered transport state, SACK, RTT/RTO, reassembly structs |
| `src/net/csg_transport.c` | 625 | Handshake/resume, congestion control, SACK/fast-retransmit, frag/reasm, poll |
| `src/qr/csg_qr_core.h` | 111 | Pure C11 ISO/IEC 18004 V1..V14 QR encoder/decoder + SVG output API |
| `src/qr/csg_qr_core.c` | 833 | GF(256) RS EC, 8-mask 4-rule penalty, SVG path/brand mark, BM+Chien+Forney RS decoder |
| `src/qr/test_qr_core.c` | 71 | Unit test: plain & brand-hole ECC-H round-trip, V1..V6 L/M/Q/H round-trip |
| `src/sync/csg_sync.h` | 95 | Core bounded ring oplog (`128` entries), LWW conflict resolution, store vtable |
| `src/sync/csg_sync.c` | 137 | `csg_sync_init`, `csg_sync_append`, `csg_sync_apply_remote`, `csg_sync_drain_pending` |
| `src/sync/csg_sync_bind.h` | 364 | holyWisp `libholywisp-sync.a` binding, per-account keyspace, `agyRemoteSyncBridge` API |
| `src/sync/csg_sync_bind.c` | 1068 | Bounded memstore, envelope codec, push/pull, checkpoint serialize/file IO, hw bridge |
| `src/sync/csg_sync_store.h` | 204 | Native server storage API (PostgreSQL + Redis + memory/file fallback) |
| `src/sync/csg_sync_store.c` | 870 | libpq schema/CRUD, optimistic concurrency, hiredis hot API cache, fallback persistence |
| `src/sync/test_sync_bind.c` | 413 | Unit test: keyspace, primary role, mock E2EE round-trip, isolation, conflict, checkpoint |
| `src/sync/test_sync_store.c` | 123 | Unit test: chain, conflict, cursor-pull, device revoke, API cache TTL, fallback persist |
| **Subtotal (CSG)** | **6,044** | **17 files** |

### KrunkNative KNWP2 Reference (`/home/dev/src/KrunkNative/shared/`)

| File | Lines | Role |
|---|---:|---|
| `/home/dev/src/KrunkNative/shared/include/knwp2.h` | 551 | Pure C11 KNWP2 v2 ABI: 5 transport profiles, S2C/C2S delta, tANS, XOR FEC, wire framing |
| `/home/dev/src/KrunkNative/shared/src/knwp2.c` | 2,159 | Zero-alloc bit-exact codec, AVX2 XOR-FEC, 4-way/2-table 10-bit tANS, adaptive FEC, `knwp2_stream_*` |
| `/home/dev/src/KrunkNative/shared/tests/knwp2_wire_test.c` | 245 | Wire test: `"K2"` cap handshake, legacy fallback, S2C/C2S/UDP round-trip & byte ratios |
| **Subtotal (KNWP2)** | **2,955** | **3 files (2,710 lines in `knwp2.h` + `knwp2.c`)** |
| **Grand Total** | **8,999** | **20 files** |

---

## 2. Implemented & Verified Capabilities

### 2.1 `src/net/` (Protocol, Socket Abstraction, Transport)
- **Protobuf3 & ConnectRPC (`csg_pb.h`)**: Zero-alloc `csg_pb_writer_t` / `csg_pb_reader_t` for varint, tag, uint32, length-delimited string/bytes; ConnectRPC 5-byte `[flags:u8][len:u32_be]` envelope encode/decode; `StartCascadeRequest` encoder (fields `#4`, `#7`, `#8`, `#14`).
- **CSG1 Wire Framing (`csg_proto.h`)**: 28-byte big-endian header (`CSG1` magic, version, type, flags, channel, session_id, seq, ack, 32-bit `ack_bits` SACK mask, window, payload_len, CRC32 over header[0..23] + payload), 6-byte fragment header (`msg_id`, `frag_idx`, `frag_count`, `total_len`, up to 16 fragments x 1194 B = 19,104 B), RFC 1982 16-bit serial comparisons, constant-time byte comparison (`csg_ct_eq`).
- **Socket Abstraction (`csg_socket.h/.c`)**: Pluggable `csg_socket_t` vtable with three backends:
  - `CSG_SOCK_MEM`: Dual 128-slot ring pipe (`csg_mem_pipe_t`) with `drop_every_n` fault injection for deterministic testing and single-process mode.
  - `CSG_SOCK_WEB`: `rx_q`/`tx_q` ring queues for JS/WASM bridges (WebRTC DataChannel, WebTransport, WebSocket) plus RFC 6455 binary frame codec (`csg_ws_encode_binary`/`decode_frame`) and 2-byte length-prefixed WebTransport stream framing (`csg_wt_encode_frame`/`decode_frame`).
  - `CSG_SOCK_UDP`: Non-blocking POSIX/Winsock2 UDP socket (`csg_socket_open_udp`).
  - Monotonic clock (`clock_gettime` / `GetTickCount64`) with deterministic mock clock override (`csg_set_mock_clock_ms`).
- **Reliable Datagram Transport (`csg_transport.h/.c`)**:
  - Client/server handshake (`HELLO` / `HELLO_ACK` with 8B client nonce + 16B resume token) and session migration (`RESUME` / `RESUME_ACK` with token rotation).
  - Three channel modes (`UNRELIABLE`, `RELIABLE_UNORDERED`, `RELIABLE_ORDERED`), 32-slot send/reorder windows, 4-slot fragment reassembly with 5s timeout, Jacobson/Karels SRTT/RTTVAR/RTO (30ms..4000ms), AIMD congestion window (`cwnd_x16`), 3-newer-ACK fast retransmit, 2s PING/PONG keepalive, 15s idle timeout, zero heap allocations.

### 2.2 `src/qr/` (Pure C11 QR Encoder/Decoder)
- **ISO/IEC 18004 Byte-Mode Encoder (`csg_qr_core.c`)**: Versions 1..14 (21x21 to 73x73), all 4 ECC levels (`L`, `M`, `Q`, `H`), automatic minimum version selection, GF(256) poly `0x11D` Reed-Solomon EC with multi-block interleaving (up to 16 blocks), finder/separator/timing/dark-module/alignment/BCH(15,5) format/BCH(18,6) version patterns, full 8-mask x 4-rule penalty evaluation, zero heap allocations.
- **Crisp Vector Output**: Merged horizontal-run SVG `<path>` generator (`csg_qr_core_to_svg_path`) and standalone `<svg>` generator (`csg_qr_core_to_svg`) with optional centered Antigravity A-mark hole (enforces ECC H and version >= 4).
- **Pure C11 RS Round-Trip Decoder**: Berlekamp-Massey + Chien search + Forney error correction (`rs_correct_block`), verified by `test_qr_core.c` for plain and center-hole ECC-H enrollment payloads plus V1..V6 across L/M/Q/H.

### 2.3 `src/sync/` (Sync Chain, holyWisp Binding, Server Store)
- **Core Oplog & Conflict Resolution (`csg_sync.h/.c`)**: Pure C11 zero-alloc 128-entry ring oplog (`csg_sync_state_t`), Lamport + HLC (`hlc_ms`) + `device_id` deterministic LWW conflict resolution with optional custom `conflict_cb`, pluggable local store vtable.
- **IDE Domain Binding (`csg_sync_bind.h/.c`)**:
  - Per-account keyspace `acct/<account_id>/<domain>/<item_id>` (`settings`, `chats`, `sessions`, `accounts`) with path-traversal (`..`, `/`, control char) rejection and foreign-record filtering on pull.
  - Primary-account invariant enforced via `csg_accounts_select_for_ide` (`CSG_ROLE_PRIMARY` only; `csg_sync_bind_refresh_role` demotes stale bindings).
  - 22-byte binary envelope (`"CS"` magic, `key_version`, Lamport, HLC, `device_id`, `value_len`) with raw-payload fallback.
  - Bounded 256-slot local memstore (`csg_sync_memstore_t`), `window.agyRemoteSyncBridge` parity API (`get_state`, `update_draft`, `push_storage`), checkpoint binary serialization (`CSGSYNC1` + FNV-1a-64) + atomic `.tmp` rename file persistence, and compile-time `CSG_HAVE_HOLYWISP_SYNC` bridge to `libholywisp-sync.a`.
- **Native Server Store (`csg_sync_store.h/.c`)**:
  - PostgreSQL (`libpq`) schema DDL (`csg_sync_chains`, `csg_sync_records`, `csg_trusted_devices`, `csg_api_snapshots`), parameterized `PQexecParams` queries, cursor pagination (`seq > $2 LIMIT $3`), device revocation clearing `token_hash`.
  - Redis (`hiredis`) hot cache for trust state (`csg:trust:<chain>:<dev>`) and API snapshots (`csg:api:<chain>:<endpoint>` with `EX ttl`).
  - Clean in-memory + atomic file fallback when `CSG_PG_URI`/`CSG_REDIS_URI` are unset.

### 2.4 KrunkNative KNWP2 (`knwp2.h`, `knwp2.c`)
- **Zero-Alloc Binary Delta + Predictor Core**: Bit-exact S2C/C2S fixed-point delta codec with causal velocity/acceleration/gravity/EMA predictors, ZigZag varints, kill-pair compression, `ZERO_TICK` / `KIN_ONLY` fast paths, and `V2_EXT` delta-encoded extension tail.
- **L1-Resident 10-bit 4-Way Interleaved tANS (FSE)**: 4 KB decode table per context (`KNWP2_TANS_TABLE_SIZE = 1024`), single-table (`knwp2_tans_encode4`/`decode4`) and Wave-2 context-switched 2-table (`knwp2_tans_encode2_4`/`decode2_4`) entropy coding.
- **Adaptive XOR FEC**: AVX2-accelerated (`_mm256_xor_si256`) + scalar fallback parity accumulator (`knwp2_fec_feed`/`recover`, max 2048 B) driven by EMA loss controller (`knwp2_afec_observe`: `<0.5%` -> OFF, `0.5-3.5%` -> K=8, `>=3.5%` -> K=4).
- **5 holyWisp Transport Profiles & `"K2"` Negotiation**: `WEBRTC_DC`, `WEBTRANSPORT` (dual-channel reliable/datagram split), `WEBSOCKET`, `PLAIN_UDP` (4B header + 32-frame ack-baseline ring), `PLAIN_TCP` (4 KB multi-tick coalescing); 6-byte `"K2"` capability negotiation (`CAP`/`CAP_ACK`) preserving backward compatibility with legacy framing.

---

## 3. Exact Bugs, Missing Features, Security & Perf Gaps

### P0 (Critical: Security, Data Corruption, Protocol Breakage)

1. **P0-1: Non-cryptographic PRNG & unauthenticated cleartext transport (`src/net/csg_transport.c:4-18, 247, 396-403, 421-428, 623-624`, `src/net/csg_proto.h:160-166`)**
   - `xorshift64` generates `client_nonce`, `session_id`, and `resume_token` (with hardcoded fallback seed `0xCAFEBABE12345678ULL`). Wire packets carry only CRC32 (no AEAD encryption or MAC). Any observer or seed-predictor can forge `CSG_PKT_RESUME` to hijack `peer_addr`, inject data, or terminate sessions via `CSG_PKT_CLOSE`.
2. **P0-2: Ordered delivery permanently deadlocks when mixed with other channels (`src/net/csg_transport.c:155, 314, 333, 474-500`)**
   - All three channels share a single `next_send_seq`, but `CSG_CHAN_RELIABLE_ORDERED` advances `next_ordered_seq` strictly by `+1`. Any `UNRELIABLE` or `RELIABLE_UNORDERED` packet sent between ordered packets creates a permanent sequence hole that stalls `drain_ordered_queue` until `reorder_slots[32]` fills and silently drops all subsequent ordered traffic.
3. **P0-3: Sequence wraparound ACK skip & partial-fragment / fast-retransmit accounting bugs (`src/net/csg_transport.c:224-228, 371-373, 453`)**
   - Line 453: `if (hdr.ack != 0 || hdr.ack_bits != 0)` skips `process_acks` when `hdr.ack` wraps to `0` with `ack_bits == 0`, causing unnecessary RTO retransmits.
   - Line 224-228: Fast retransmit increments `s->retries++` without checking `CSG_MAX_RETRIES` or cutting `cwnd_x16`.
   - Line 371-373: Mid-fragmentation `send_one_data_packet` failure leaves earlier fragments in flight with no rollback.
4. **P0-4: PostgreSQL optimistic-concurrency TOCTOU race (`src/sync/csg_sync_store.c:267-276, 410-445`)**
   - `csg_sync_store_append_record` runs `BEGIN; SELECT COALESCE(MAX(version), 0) ...; INSERT ...; COMMIT;` at default `READ COMMITTED` with no `FOR UPDATE` lock, no advisory lock, and no `UNIQUE(sync_chain_id, entity_id, version)` index. Concurrent pushes for the same entity pass `cur_ver == base_version` and write duplicate versions.
5. **P0-5: Sync delete always conflicts (`version=0`) and same-key batch writes self-conflict (`src/sync/csg_sync_bind.c:575-577, 617-623`, `src/sync/csg_sync.c:80-82`)**
   - `csg_sync_append` calls `del_record` immediately on `CSG_SYNC_OP_DELETE`, erasing the slot and its `server_version` from `local_store`. When `csg_sync_bind_flush` later drains the delete, `csg_sync_memstore_get_version` fails and sends `version = 0`, causing permanent `CSG_HW_SYNC_ERR_CONFLICT` on any entity with server `version >= 1`.
   - Multiple mutations to the same key within one flush batch (`<= 32`) all send the same base `ver`, causing record #2 to conflict on the server.
6. **P0-6: QR center brand-mark hole erases central alignment pattern on V7..V13 (`src/qr/csg_qr_core.c:47-61, 478-489`)**
   - For V7..V13, the central alignment pattern sits at `(sz/2, sz/2)` (e.g. V7 `(22,22)` spanning `20..24`), and `hole = 7` clears `(sz-7)/2 .. (sz+7)/2 - 1` (`19..25`), completely erasing it. Mobile camera scanners (iOS Vision / Android MLKit / ZXing) fail perspective alignment on erased central alignment patterns; `csg_qr_core_decode` misses this because it assumes an ideal grid.
7. **P0-7: Out-of-bounds table index and missing format-bit decode in `csg_qr_core_decode` (`src/qr/csg_qr_core.c:752-767`)**
   - `qr->ecc` is not validated (`<= CSG_QR_ECC_H`) before indexing `k_ver_ecc[qr->version - 1u][qr->ecc]`, and `qr->mask` is not validated (`<= 7`). The decoder trusts struct metadata instead of decoding BCH(15,5) format bits from the matrix.

### P1 (High: Security Hardening, Functional Gaps, Integration Blockers)

1. **P1-1: UDP socket hardcoded to loopback & no IPv6 (`src/net/csg_socket.c:393-395`, `src/net/csg_socket.h:13-17`)**
   - `csg_socket_open_udp` binds `0x7F000001` (`127.0.0.1`) unconditionally, blocking LAN/WAN UDP peers. `csg_addr_family_t` omits `CSG_ADDR_IPV6` despite `ip[16]`.
2. **P1-2: Incomplete RFC 6455 WebSocket decoder & 64 KB encode cap (`src/net/csg_socket.c:188, 218-246`)**
   - `csg_ws_decode_frame` ignores `FIN` (fragmented WS frames), `RSV1..3`, control-frame interleaving, and client-mask enforcement. `csg_ws_encode_binary` rejects payloads `> 65535` B.
3. **P1-3: Protobuf3 codec lacks `skip_field`, overlong-varint rejection, and message coverage (`src/net/csg_pb.h:65-78, 150-165`)**
   - `csg_pb_read_varint` accepts malformed 10th-byte varints (`b > 0x01`). Missing `skip_field` (needed for forward-compatible ConnectRPC decoding), `sint32`/`sint64`, `fixed32`/`fixed64`, `bytes`, and encoders/decoders beyond `StartCascadeRequest`.
4. **P1-4: Unauthenticated packets poison `last_rx_ms` and `peer_window` (`src/net/csg_transport.c:391-392, 448-450`)**
   - `handle_packet` updates `t->last_rx_ms` and `t->peer_window = hdr.window` before checking `hdr.session_id == t->session_id` or `from == peer_addr`, enabling off-path window-zeroing DoS and idle-timer reset.
5. **P1-5: Server `HELLO` hijacks active connected session (`src/net/csg_transport.c:394-410`)**
   - Server unconditionally overwrites `t->peer_addr = *from` on any 8-byte `CSG_PKT_HELLO` even when `t->state == CSG_STATE_CONNECTED`.
6. **P1-6: Owner-only (`0600`) file permissions missing, non-reentrant static IO buffer, unchecksummed raw struct dumps (`src/sync/csg_sync_bind.c:760, 871-907`, `src/sync/csg_sync_store.c:100-162`)**
   - `fopen("wb")` creates `0644` files under default umask instead of `0600`.
   - `csg_sync_bind_save_file`/`load_file` share global static `g_state_io_buf` (~85 KB, data race under concurrent calls).
   - `csg_sync_store_flush_fallback` writes raw C structs with platform-specific padding/endianness and zero integrity check; `csg_sync_bind_serialize_state` uses non-cryptographic FNV-1a-64.
7. **P1-7: PostgreSQL/Redis reconnect, silent fallback, thread safety, and Redis ETag loss (`src/sync/csg_sync_store.c:180-230, 718, 765-784`)**
   - No `PQreset` or Redis reconnect after network/server restarts; no mutex or connection pooling.
   - `csg_sync_store_open` silently falls back to 256-record volatile RAM on DB connect failure.
   - `csg_sync_store_cache_get` returns empty `etag` and `ttl_sec=0` on Redis hits because `cache_put` only stores `payload_json`.
8. **P1-8: Unemitted bridge events & lost memstore versions across checkpoint restore (`src/sync/csg_sync_bind.c:601-701, 770-820`)**
   - `CSG_SYNC_EVT_FLUSH_OK`, `CSG_SYNC_EVT_PULL_APPLIED`, `CSG_SYNC_EVT_CONFLICT`, `CSG_SYNC_EVT_ROLE_CHANGED` are never emitted.
   - `csg_sync_bind_deserialize_state` does not persist/restore `local_store` records or `server_version`s, so restored pending updates flush with `version=0` and conflict.
9. **P1-9: Unvalidated SVG color attribute interpolation (`src/qr/csg_qr_core.c:538-577`)**
   - `fg_color` and `bg_color` are `snprintf`-interpolated into XML attributes without hex-color validation (XSS vector if caller supplies untrusted theme input).
10. **P1-10: Zero KNWP2 integration in CantSeeGravity (`Makefile`, `src/net/`, `src/sync/`)**
    - Neither `src/net/` nor `src/sync/` uses KNWP2 binary delta, tANS entropy coding, adaptive XOR FEC, or `"K2"` capability negotiation. All transport/sync payloads currently ship uncompressed.

### P2 (Medium/Low: Performance, Edge Cases, Maintainability)

1. **P2-1 (`src/net/csg_proto.h:122-131`)**: Bit-by-bit CRC32 loop (8 iterations/byte) instead of 256-entry LUT or CRC32C intrinsic.
2. **P2-2 (`src/net/csg_transport.h:134-142`, `csg_transport.c:144-162, 210-239, 307-313`)**: `csg_transport_t` embeds ~229 KB inline (`rx_msgs[8]` + `reasm_slots[4]` x 19.1 KB) and performs O(N) scans over `send_slots[32]`/`reorder_slots[32]`.
3. **P2-3 (`src/net/csg_transport.c:526, 545, 563, 568-571`)**: Unsigned `now_ms - prev_ms` underflows if `now_ms < prev_ms` (clock skew or mock-clock reset).
4. **P2-4 (`src/sync/csg_sync.c:48-55`)**: Full `oplog` (128 entries) silently evicts oldest unsynced entry with no drop counter and no per-key coalescing.
5. **P2-5 (`src/sync/csg_sync_bind.c:103-173`)**: `csg_sync_memstore_t` linear-scans 256 slots; 256-key ceiling is too small for multi-hundred-chat IDE workspaces.
6. **P2-6 (`src/sync/csg_sync_bind.c:540-550`)**: `requeue_records` appends failed batch to ring tail instead of ring head, inverting mutation order when >32 records are queued.
7. **P2-7 (`src/sync/csg_sync_store.c:55-96`)**: `parse_redis_uri` lacks `rediss://` TLS, IPv6 host brackets, and percent-decoded credentials.
8. **P2-8 (`src/qr/csg_qr_core.h:5, 11, 50`, `src/qr/csg_qr_core.c:74-100`)**: Bit-loop `gf_mul`/`gf_pow`/`gf_inv` instead of 512B exp/log LUTs; stale header comments say "V1..V10" while code implements V1..V14.
9. **P2-9 (`src/net/csg_socket.c:78-84, 112-123`)**: `mem_send_dgram` ignores `to` address; `csg_mem_pipe_init` hardcodes loopback ports `10001`/`10002`.
10. **P2-10 (`KrunkNative/shared/src/knwp2.c:1428-1444, 1559-1575`)**: `knwp2_tans_encode4` / `encode2_4` read out of bounds on `tbl->state_table` if any input byte has `freqs[sym] == 0`.
11. **P2-11 (`KrunkNative/shared/src/knwp2.c:1710-1730`)**: `knwp2_stream_send_s2c` truncates FEC `len_parity` to 8 bits (`uint8_t`), breaking XOR-FEC recovery for packets `> 255` B.

---

## 4. Concrete Fix & Integration Specs

### 4.1 Immediate Security & Correctness Fixes (CSG `src/net/`, `src/sync/`, `src/qr/`)
1. **Transport Auth, CSPRNG & Per-Channel Seq (`src/net/csg_transport.c`, `csg_proto.h`)**:
   - Replace `xorshift64` with OS CSPRNG (`getrandom` / `BCryptGenRandom` / WASM `crypto.getRandomValues` import) for `client_nonce`, `session_id`, and `resume_token`; keep `seed` only for deterministic unit-test mode.
   - Add AEAD framing (ChaCha20-Poly1305 or AES-256-GCM via holyWisp crypto) or enforce transport-level TLS/DTLS/QUIC before accepting `RESUME`/`DATA`; validate `hdr.session_id == t->session_id` and `csg_addr_eq(from, &t->peer_addr)` before touching `last_rx_ms` or `peer_window`; reject `HELLO` when `t->state == CSG_STATE_CONNECTED`.
   - Give `CSG_CHAN_RELIABLE_ORDERED` its own 16-bit sequence space (`ordered_seq`) or encode per-channel seq in the header so unreliable/unordered traffic never stalls `next_ordered_seq`.
   - Remove the `if (hdr.ack != 0 || hdr.ack_bits != 0)` guard (gate on `t->has_remote_ack` or always call `process_acks` when `in_flight > 0`), and enforce `CSG_MAX_RETRIES` + `cwnd_x16 /= 2` on fast retransmit.
   - Guard all `now_ms - prev_ms` checks with `now_ms >= prev_ms`.
   - Replace bit-loop CRC32 with 256-entry LUT; allow configurable bind IP in `csg_socket_open_udp` and add `CSG_ADDR_IPV6`.
2. **Sync Correctness, Persistence & Store Concurrency (`src/sync/`)**:
   - In `csg_sync_memstore_t`, mark deleted keys as tombstones (`tombstone = 1`) preserving `server_version` until `csg_sync_bind_flush` succeeds, and coalesce/track in-batch version increments (`ver + batch_inc[key]`) so deletes and repeated puts never self-conflict.
   - Requeue failed flush batches to ring HEAD (not tail); emit `CSG_SYNC_EVT_FLUSH_OK`, `CSG_SYNC_EVT_PULL_APPLIED`, `CSG_SYNC_EVT_CONFLICT`, `CSG_SYNC_EVT_ROLE_CHANGED`; serialize `server_version` map in `CSGSYNC2` checkpoints; eliminate global `g_state_io_buf` (pass caller buffer or stack/context buffer); write files with `open(..., O_CREAT|O_WRONLY|O_TRUNC, 0600)` + `fsync` + atomic `rename`.
   - In `csg_sync_store.c`, add `UNIQUE(sync_chain_id, entity_id, version)` to `csg_sync_records`, use `SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))` inside the `BEGIN` block before `MAX(version)`, add `PQstatus`/`PQreset` and Redis reconnect with mutex guard, and store `{etag, updated_ms, ttl_sec, payload_json}` envelope in Redis so `cache_get` preserves `etag`.
3. **QR Alignment Safety & Decoder Hardening (`src/qr/csg_qr_core.c`)**:
   - In `csg_qr_core_encode`, when `center_brand_hole == true` and `version >= 7`, either: (a) skip clearing modules marked `is_func[idx] != 0` (preserving alignment patterns), or (b) cap `hole` / bump to V14 (`ap={6,26,46,66}`, which has NO central alignment pattern at `(36,36)`) so the center 7x7/9x9 hole never overlaps any alignment pattern.
   - In `csg_qr_core_decode`, bounds-check `qr->ecc <= CSG_QR_ECC_H` and `qr->mask <= 7`, and decode BCH(15,5) format bits directly from the matrix with Hamming-distance error tolerance (`<= 3` bit errors).
   - Validate `fg_color` / `bg_color` in `csg_qr_core_to_svg` against strict `#RGB`/`#RRGGBB`/`#RRGGBBAA` hex regex before emitting SVG.

### 4.2 Exact KNWP2 Binary Delta + tANS Neural Networking Integration Plan for CantSeeGravity

KNWP2 (`knwp2.h` + `knwp2.c`) cleanly separates **domain-specific Krunker kinematics** (`knwp2_s2c_frame_t`, `knwp2_c2s_frame_t`) from **domain-agnostic neural/adaptive transport primitives** that map 1-to-1 onto CantSeeGravity:

| KNWP2 Primitive (`knwp2.h/.c`) | CantSeeGravity Target | Integration Spec |
|---|---|---|
| `"K2"` wire negotiation (`knwp2_wire_cap_encode` / `cap_ack_encode` / `sniff_kind`) | `src/net/csg_proto.h` + `csg_transport.c` | Add `CSG_FLAG_KNWP2 = 0x20` and negotiate `KNWP2_CAP_TANS \| KNWP2_CAP_UDP_ACK \| KNWP2_CAP_WT_SPLIT` inside `HELLO`/`HELLO_ACK` (or `"K2"` prefix on WS/WebTransport streams) with zero-break fallback to legacy JSON/CSG1. |
| 10-bit 4-way tANS (`knwp2_tans_build`, `encode4`/`decode4`, `encode2_4`/`decode2_4`) | New `src/net/csg_knwp2_codec.h/.c` (vendored core from `knwp2.c`) | Train static 2-table context-switched tANS tables (`tbl_lo`/`tbl_hi`) on CantSeeGravity ConnectRPC protobufs + chat markdown tokens + JSON sync payloads; enforce `freq[s] >= 1` for all 256 byte symbols (fixes P2-10). Compress payloads `>= 64` B when `tans_len < raw_len`; prepend 2-byte `raw_len` header (`[0x4B, 0x32, CSG_K2_TANS, raw_len_le16]`). |
| Structural binary delta + ZigZag varints (`bw_svar32`, bitmask + changed-fields) | `src/sync/csg_sync_bind.c` + IDE chat/UI state streaming | Define `csg_k2_delta_frame_t` for CantSeeGravity hot streams: (a) **Chat token/turn stream** (delta `turn_idx`, `step_idx`, append-only UTF-8 token slice + tANS); (b) **Sync batch delta** (dictionary-coded `acct/<id>/<domain>/` prefix ID + ZigZag `lamport`/`hlc_ms` deltas + tANS payload); (c) **UI/cursor presence** (1-byte bitmask + ZigZag `scroll_y`/`caret`/`active_tab` deltas). |
| Adaptive XOR FEC (`knwp2_fec_*`, `knwp2_afec_*`) | `src/net/csg_transport.c` (`CSG_SOCK_UDP` / `CSG_WEB_BACKEND_WEBRTC`) | Feed `knwp2_afec_observe(&t->afec, lost)` from `process_acks` / RTO events. Fix `len_parity` wire header to `uint16_t` LE (fixes P2-11) and emit `CSG_PKT_FEC_PARITY = 0x0A` every `K` packets (`K=8` at 0.5-3.5% loss, `K=4` at >=3.5% loss) to recover single-packet drops without waiting 1 RTT for retransmit. |
| 5 holyWisp transport profiles (`knwp2_transport_profile_t`) | `src/net/csg_socket.h/.c` | Map `CSG_SOCK_UDP` -> `PLAIN_UDP`, `CSG_WEB_BACKEND_WEBRTC` -> `WEBRTC_DC`, `CSG_WEB_BACKEND_WEBTRANSPORT` -> `WEBTRANSPORT` (reliable stream for sync/control/keyframes, unreliable datagram for live presence/token previews), `CSG_WEB_BACKEND_WEBSOCKET` -> `WEBSOCKET` (continuous-context tANS). |
| Build & WASM parity (`Makefile`) | `Makefile` (native + `emcc` WASM) | Compile `src/net/csg_knwp2_codec.c` into both native (`libcsg` / desktop / server) and WASM (`web/astro/` worker) with `-O2`, guarding AVX2 (`__AVX2__`) automatically to scalar on WASM32/ARM64. Add `test_knwp2_csg.c` verifying bit-exact round-trip, `freq>=1` safety, >255B FEC recovery, and compression ratio on real ConnectRPC + sync fixtures. |
