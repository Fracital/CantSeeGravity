# QR code enrollment and sync chain word specification

## 1. Brave Sync v2 reference truth (verified from checked-out upstream)

Parity capture check: `grep -rn -iE 'qr_code|sync_code|brave-sync' parity/dom/geometry.json parity/dom/live_dom.json` returned 0 hits. The real Antigravity desktop capture has no QR sync modal, so the UI surface is grounded in Brave's upstream sync QR implementation (already checked out at `reverse/brave/brave-core`, commit `77d2124e5363818d17644eab25a524cacb8a4d17`, `MPL-2.0`, zero code copied) and our modal styling comes from Antigravity's captured dialog tokens (`parity/dom/menus/07_search_modal.json`, `live.css:2255,2273,2539`).

Exact Brave Sync v2 QR and word-list protocol from `reverse/brave/brave-core/components/brave_sync/`:

### A. Brave QR JSON payload (`qr_code_data.h:16-24`, `qr_code_data.cc:18-65`, `qr_code_validator.cc:24-84`)
```json
{
  "version": "2",
  "sync_code_hex": "<64 lowercase hex chars = 32-byte seed>",
  "not_after": "<unix epoch seconds as decimal string>"
}
```
- `kCurrentQrCodeDataVersion = 2` (`qr_code_data.h:18`)
- `kMinutesFromNowForValidCode = 30` (30-minute default TTL, `qr_code_data.h:19`)
- `kIntervalForValidForTooLong = 60 minutes` (maximum accepted future TTL, `qr_code_validator.cc:24-25`)
- `kSeedBytesCount = 32` (`qr_code_validator.cc:26`)
- `kPassphraseWordsCount = 24` pure BIP39 words (`qr_code_validator.cc:27`)
- Validation statuses (`qr_code_validator.cc:44-84`): `kValid`, `kNotWellFormed`, `kVersionDeprecated`, `kVersionNotRecognized`, `kExpired`, `kValidForTooLong`.

### B. Brave Sync chain word list (`time_limited_words.cc:29-256`, `crypto/crypto.cc:131-161`)
- **Word count**: **25 words total** (`kWordsV2Count = 25`, `time_limited_words.cc:32`):
  - **Words 1..24** (`kPureWordsCount = 24`, `time_limited_words.cc:143`): Standard English BIP39 2048-word mnemonic encoding the 32-byte (256-bit) root seed + 8-bit SHA-256 checksum (264 bits / 11 bits per word = 24 words), lowercase ASCII, space-separated, zero hyphens.
  - **Word 25** (`time_limited_words.cc:127-138`): Time-limited 25th word drawn from the same 2048-word BIP39 English wordlist at index `round((not_after - words_v2_epoch) / 86400) % 2048`, where `kWordsv2Epoch = "Tue, 10 May 2022 00:00:00 GMT"` (`time_limited_words.cc:30`).
  - Accepted clock skew on parse: `|days_actual - days_encoded| <= 1` (`time_limited_words.cc:173`), giving an effective 36-hour validity window (`k1_5dayOffset = 36h`, `time_limited_words.cc:242`).
  - **Display and copy semantics**: 25 lowercase English words in strict 1-based index order (`1..25`), rendered in a readable 5x5 grid with word numbers, individual click-to-copy and a single Copy All action emitting space-delimited words (`word1 word2 ... word25`).
  - **Seed-to-device/chain mapping**:
    1. Decode words `1..24` -> `seed[32]` (verifying 8-bit BIP39 SHA-256 checksum).
    2. Validate word `25` against `now` (`|days_actual - days_encoded| <= 1`).
    3. `hw_sync_derive_chain_key(seed, 32, chain_id[32], enc_key[32])` (`svc/sync/hw_sync_client.c:133-155`, HKDF-SHA256 with salt `"holywisp-agy-sync-v1"`, info `"chain-id-v1"` / `"enc-key-v1"`).
    4. `device_id` is generated per joining device (32 random bytes -> 63-char hex ID in `csg_device_trust_store_t`), enrolled via `POST /v1/trust/enroll`, and approved via `POST /v1/trust/approve`.

## 2. Antigravity QR enrollment payload contract (tying Brave sync chain to `agy_sync` trust store)

To bind a new device cleanly into both the Brave-style E2EE sync chain and our live `agy_sync` device trust gate (`HW_AGY_SYNC_TRUST_STORE`) with zero second auth path:

### A. Minting endpoint (inside `libhw_agy_sync.so`, `svc/sync/hw_sync_service.c`)
- **Route**: `POST /v1/trust/qr-code` (or client-assembled from `POST /v1/trust/enroll` + owner bearer)
- **Auth**: `Authorization: Bearer <HW_AGY_SYNC_OWNER_TOKEN>` (same `verify_owner_bearer()` as `/v1/trust/enroll` and `/v1/trust/approve`; `?token=` rejected with `401`).
- **TTL**: `1800` seconds (30 minutes, matching Brave `kMinutesFromNowForValidCode = 30`), hard cap `3600` seconds (60 minutes, matching Brave `kIntervalForValidForTooLong`).
- **Audit**: appends `trust_qr_mint` (`ok:true`) to `/var/log/holywisp/audit.jsonl`.

### B. Exact QR JSON payload (compact UTF-8, byte-mode QR)
```json
{"v":2,"host":"cantseegravity.int.eli.gift","chain_seed":"<64-hex>","enroll_code":"<32-hex-nonce>","exp":1798189200}
```
- **Byte length**: ~172 bytes (fits comfortably in **QR Version 7-H** or **Version 8-H** at ECC Level H = 30% error recovery, module matrix 45x45 or 49x49, quiet zone = 4 modules on all sides).
- **Fields**:
  - `v`: integer `2` (matches Brave QR v2).
  - `host`: target sync + MCP host (`"cantseegravity.int.eli.gift"`).
  - `chain_seed`: 64 lowercase hex chars (32-byte sync root seed; never persisted on server; also deterministically encoded as the 25 sync chain words).
  - `enroll_code`: 32 lowercase hex chars (128-bit one-time server-minted enrollment challenge stored only as SHA-256 hash in `agy_sync` memory with 30-minute TTL, consumed once on scan).
  - `exp`: Unix epoch seconds (`now + 1800`, rejected if `now > exp` or `exp - now > 3600`).
- **Security invariants**:
  - `HW_AGY_SYNC_OWNER_TOKEN` is **never** placed inside the QR code or URL.
  - Scanning the QR (or pasting the 25 words + enrollment code) calls `POST /v1/trust/enroll` + `POST /v1/trust/approve` (exchanging the single-use `enroll_code` hash for an `HttpOnly; Secure; SameSite=Strict` `__Host-csg_device` cookie) and initializes `hw_sync_client` with `hw_sync_derive_chain_key(chain_seed)`.
  - Once `enroll_code` is redeemed (or expires after 30 minutes), replays return `401`.

## 3. QR visual and geometry targets for `@ui-assets`, `@ui-dialogs`, `@ui-brand`, `@ui-motion`

- **Modal**: dead-center viewport (`position: fixed; inset: 0; display: flex; align-items: center; justify-content: center`), width `560px` (`max-width: calc(100vw - 32px)`), border-radius `12px`, `1px solid var(--glass-border)`, `backdrop-filter: blur(10px)`, `background: color-mix(in srgb, var(--glass) 88%, transparent)` (matching `remote_trust_dialog_glass` in `verify_glass_surfaces.mjs`).
- **QR code**: square `240x240px` rendered as crisp inline `<svg>` path (never canvas), **ECC Level H (30%)**, **quiet zone >= 4 modules** (`#ffffff` light background with `#0d0d11` dark modules for maximum scanner contrast), optional centered `44x44px` Antigravity watermark (`svg_icons.json[72]`, `cbc9e89e57b6`) ONLY if `@ui-assets` proves rasterized decode succeeds with the center cutout.
- **Sync words**: 25-word 5x5 grid (`1..25`), lowercase monospace (`Google Sans Code`, `12px`), per-word click-to-copy + single `Copy all 25 words` button with copied flash state + countdown timer for the 30-minute TTL.
- **States**: `generating`, `ready`, `copied`, `expired`, `scanning`, `scanned`, `failed` (plus manual paste fallback when `BarcodeDetector` or camera permission is unavailable).
