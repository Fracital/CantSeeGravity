# Live Site & TLS Certificate Verification (`cantseegravity.int.eli.gift`)

Verified: `2026-12-25 06:09:42 UTC` (strict TLS, no `-k`)

## 1. Strict TLS Certificate Verification (`cantseegravity.int.eli.gift`)

Command:
`openssl s_client -connect cantseegravity.int.eli.gift:443 -servername cantseegravity.int.eli.gift -verify_hostname cantseegravity.int.eli.gift </dev/null`

Result:
- `Verification: OK`
- `Verify return code: 0 (ok)`
- `subject=CN=cantseegravity.int.eli.gift`
- `issuer=C=AT, O=ZeroSSL GmbH, CN=ZeroSSL ECC DV SSL CA 3`
- `notBefore=Dec 25 00:00:00 2026 GMT`
- `notAfter=Mar 25 23:59:59 2027 GMT`
- `X509v3 Subject Alternative Name: DNS:cantseegravity.int.eli.gift`
- Chain:
  - `0 s:CN=cantseegravity.int.eli.gift` / `i:C=AT, O=ZeroSSL GmbH, CN=ZeroSSL ECC DV SSL CA 3`
  - `1 s:C=AT, O=ZeroSSL GmbH, CN=ZeroSSL ECC DV SSL CA 3` / `i:C=GB, O=Sectigo Limited, CN=Sectigo Public Server Authentication Root E46`
  - `2 s:C=GB, O=Sectigo Limited, CN=Sectigo Public Server Authentication Root E46` / `i:C=US, ST=New Jersey, L=Jersey City, O=The USERTRUST Network, CN=USERTrust ECC Certification Authority`

Resolution summary: `eli.gift` had hit Let's Encrypt's 50-certs/168h sliding rate limit (92 certs issued Dec 19-25). `holyWisp` (`2411d36b`) issued a publicly trusted ZeroSSL ECC DV certificate for `cantseegravity.int.eli.gift` and published it to `edge` (`auto-ssl:cantseegravity.int.eli.gift:latest`) with zero restarts.

## 2. Live Edge Mount Verification (`3add369`, Strict HTTPS, No `-k`)

Target: `https://cantseegravity.int.eli.gift/` (`91.199.82.174`), `ETag: W/"284b-6b2e05c0"`, `Last-Modified: Fri, 25 Dec 2026 05:57:20 GMT`:

| Path | Method | Status | Content-Type | Encoding | Wire Length | Cache-Control | Cross-Origin Headers |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | `GET` | `200 OK` | `text/html; charset=utf-8` | `br` | `10315` (`49119` raw) | `no-cache, no-store, must-revalidate` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin`, `Origin-Agent-Cluster: ?1` |
| `/cantseegravity.wasm` | `HEAD` | `200 OK` | `application/wasm` | `br` | `30719` | `public, max-age=3600` | COOP/COEP/CORP set |
| `/csg_runtime.js` | `HEAD` | `200 OK` | `application/javascript; charset=utf-8` | `br` | `4017` | `public, max-age=3600` | COOP/COEP/CORP set |
| `/assets/css/first-paint.d2e315c8.css` | `HEAD` | `200 OK` | `text/css; charset=utf-8` | `br` | `75893` | `public, max-age=31536000, immutable` | COOP/COEP/CORP set |
| `/manifest.webmanifest` | `HEAD` | `200 OK` | `application/manifest+json; charset=utf-8` | `br` | `227` | `public, max-age=3600` | COOP/COEP/CORP set |
| `/sw.js` | `HEAD` | `200 OK` | `application/javascript; charset=utf-8` | `br` | `1043` | `public, max-age=3600` | COOP/COEP/CORP set |
| `/sandbox/` | `HEAD` | `200 OK` | `text/html; charset=utf-8` | raw | `13169` | `no-cache, no-store, must-revalidate` | COOP/COEP/CORP set |

Body checks on strict `curl -sS https://cantseegravity.int.eli.gift/`:
- Raw body bytes: `49119`
- First-byte greeting present (`Welcome back, Darcy.`): `1`
- Production HMR hygiene (`__hmr` count): `0`

## 3. Domain Certificate Audit Summary (51/51 Resolving Hosts VALID)

| Host | Issuer | notAfter | Verdict |
| --- | --- | --- | --- |
| `cantseegravity.int.eli.gift` | `C=AT, O=ZeroSSL GmbH, CN=ZeroSSL ECC DV SSL CA 3` | `Mar 25 23:59:59 2027 GMT` | `VALID` (`Verify return code: 0 (ok)`) |
| `estro.help` | `C=US, O=Google Trust Services, CN=WE1` | `Feb 18 05:59:06 2027 GMT` | `VALID` |
| `fracit.al` | `C=US, O=Let's Encrypt, CN=YE1` | `Feb 17 02:24:43 2027 GMT` | `VALID` |
| `holyunb.locker` | `C=US, O=Google Trust Services, CN=WE1` | `Feb 10 09:36:10 2027 GMT` | `VALID` (`*.holyunb.locker`) |
| `wisp.baby` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 15 20:54:45 2027 GMT` | `VALID` |
| `krunk.io` | `C=US, O=Let's Encrypt, CN=YE1` | `Feb 19 00:48:04 2027 GMT` | `VALID` |
| `rust.krunk.io` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 23 15:31:21 2027 GMT` | `VALID` |
| `krunker.io` | `C=US, O=Google Trust Services, CN=WE1` | `Jan 29 16:42:35 2027 GMT` | `VALID` (`*.krunker.io`) |
| `pm.eli.gift` | `C=US, O=Google Trust Services, CN=WE6` | `Feb 17 23:49:22 2027 GMT` | `VALID` |
| `ci.eli.gift` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 22 04:40:41 2027 GMT` | `VALID` |
| All other `*.int.eli.gift` hosts | Let's Encrypt / Google Trust Services | Valid | `VALID` |

## 4. Private ACL, MCP Gateway, and Devbox Env Posture (`2026-12-25 07:42 UTC`)

- `cantseegravity.int.eli.gift`: `CN=cantseegravity.int.eli.gift`, `ZeroSSL ECC DV SSL CA 3`, `Dec 25 2026 - Mar 25 2027`, `Verify return code: 0 (ok)`, `Alt-Svc: clear`, wgop/divide/loopback ACL enforced (`403` externally, `200 OK` from `172.16.5.217/24`), `sw.js` build-stamped (`csg-pwa-609969d9f3ca`).
- `holywisp-mcp.int.eli.gift`: `CN=holywisp-mcp.int.eli.gift`, `Let's Encrypt CN=YE2`, `Dec 23 2026 - Mar 23 2027`, `Verify return code: 0 (ok)`, `HTTP/1.1 200 OK`, `Alt-Svc: clear`, wgop/divide/loopback ACL applied (`/etc/holywisp/sites-available/holywisp-mcp.conf`).
  - `/home/dev/src/agentic-patches/patches/vibeos-mcp/server.mjs:2496-2500,2734-2742`: `?token=` query parameter rejected with `401 Unauthorized`; `Authorization: Bearer` header accepted (`200 OK`).
  - `/home/dev/src/agentic-patches/patches/vibeos-mcp/server.mjs:2707-2727`: refresh token rotated on every use (`200 OK` with new `refresh_token`), replay rejected (`400 invalid_grant`).
- `cantseegravity.env.int.eli.gift`: `CN=cantseegravity.env.int.eli.gift`, `ZeroSSL ECC DV SSL CA 3`, `Dec 25 2026 - Mar 25 2027`, `Verify return code: 0 (ok)`, `Alt-Svc: clear`.
- `/.well-known/acme-challenge/` remains exempt from server-level `allow`/`deny` (`404 Not Found` from ACME handler).

## 5. Wave 18 (`ad5cecb`, QR Sync) & Standalone Devbox Verification (`2026-12-25 09:00 UTC`)

Verified over strict HTTPS (NO `-k`) with all `ANTIGRAVITY_*` environment variables unset (`env -u ANTIGRAVITY_API_URL -u ANTIGRAVITY_TOKEN -u ANTIGRAVITY_LS_PORT -u ANTIGRAVITY_LS_CSRF_TOKEN`) and zero Antigravity runtime dependencies:

### Wave 18 (`ad5cecb`) Live Wire (`Accept-Encoding: br`, `Alt-Svc: clear`)
- `/`: `HTTP/1.1 200 OK`, `Content-Length: 11261`, `Content-Encoding: br`, `ETag: W/"2bfd-6b2e300e"`, `Last-Modified: Fri, 25 Dec 2026 08:57:50 GMT`, `HMR_COUNT=0`, `GREETING_COUNT=1` (`Welcome back, Darcy.`)
- `/assets/qr_render.mjs`: `HTTP/1.1 200 OK`, `Content-Length: 16249`, `ETag: W/"3f79-6b2e300d"`
- `/ui/dialogs/qr_sync_modal.js`: `HTTP/1.1 200 OK`, `Content-Length: 23450`, `ETag: W/"5b9a-6b2e300d"`
- `/ui/remote/remote_surface.js`: `HTTP/1.1 200 OK`, `Content-Length: 14550`, `ETag: W/"38d6-6b2e300d"`
- `/cantseegravity.wasm`: `HTTP/1.1 200 OK`, `Content-Length: 33537`, `br`, `ETag: W/"8301-6b2e300e"`
- `/csg_runtime.js`: `HTTP/1.1 200 OK`, `Content-Length: 6254`, `br`, `ETag: W/"186e-6b2e300e"`
- `/manifest.webmanifest`: `HTTP/1.1 200 OK`, `Content-Length: 227`, `br`, `ETag: W/"e3-6b2e300e"`
- `/sw.js`: `HTTP/1.1 200 OK`, `Content-Length: 1417`, `br`, `ETag: W/"589-6b2e300e"`, `CSG_CACHE_NAME = "csg-pwa-d6f80b367fcb"`
- `/profile_dropdown.js`: `HTTP/1.1 200 OK`, `Content-Length: 4587`, `br`, `ETag: W/"11eb-6b2e300e"`
- `/sandbox/`: `HTTP/1.1 200 OK`, `Content-Length: 13169`, `ETag: W/"3371-6b2d9bfd"`

### Standalone Devbox Endpoints (Gaps A, B, C + QR Routes -- ALL CLOSED `2026-12-25 09:00 UTC`)
- **Gap A (`https://cantseegravity.int.eli.gift/api/mcp/holywisp/*`, `__Host-csg_device` gate ENGAGED on edge via `holyWisp` `conn.c` pre-auth ordering + `libhw_agy_sync.so` `f7c31d35...`)**:
  - `GET /api/mcp/holywisp/tools` (no cookie / forged `__Host-csg_device` cookie / `?token=leak`) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"untrusted device"}`
  - `POST /api/mcp/holywisp/call` (no cookie) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"untrusted device"}`
  - Allow + revoke lifecycle verified live on edge (`#1463`, `#1500`): `POST /v1/trust/qr-code` (`200`, 30-min TTL) -> `POST /v1/trust/qr-redeem` (`200 trusted`, single-use, replay `401`, `Set-Cookie: __Host-csg_device=<redacted>; HttpOnly; Secure; SameSite=Strict`) -> `GET /api/mcp/holywisp/tools` (`200`, `count: 120`) -> `POST /v1/trust/revoke` (`200 revoked`) -> `GET /api/mcp/holywisp/tools` with revoked cookie (`401 untrusted device`); zero probe devices remain trusted.
  - Audit trail (`holywisp audit --action trust_qr`, `--action trust`, `--action mcp_gate`): records 10-field JSONL rows for `trust_qr_mint`, `trust_qr_redeem`, `trust_enroll`, `trust_approve`, `mcp_gate_allow` (`ok:true`), `trust_revoke` (`ok:true`), and `mcp_gate_deny` (`ok:false`).
- **Gap B (`https://cantseegravity.int.eli.gift/v1/sync/*` and `/v1/trust/*`)**:
  - `GET /v1/sync/health` -> `HTTP/1.1 200 OK`, `Alt-Svc: clear`, `{"ok":true,"service":"agy_sync","e2ee":true,"pushes":0,"pulls":0,"conflicts":0,"revoked":0}`
  - `POST /v1/trust/qr-code` (no auth / `?token=leak`) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"unauthorized"}`
  - `POST /v1/trust/qr-redeem` (bad code) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"invalid or expired enroll_code"}`
  - `GET /v1/sync/pull` (no `__Host-csg_device` cookie) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"unauthorized"}`
  - `POST /v1/trust/enroll` (no auth / `?token=bad`), `POST /v1/trust/approve` (no auth), `POST /v1/trust/revoke` (no auth / `?token=bad`) -> `HTTP/1.1 401 Unauthorized`
- **Gap C (`https://cantseegravity.env.int.eli.gift/`, backed by `csg_orch_daemon --port 3000`)**:
  - `GET https://cantseegravity.env.int.eli.gift/api/mcp/holywisp/tools` -> `HTTP/1.1 200 OK`, `{"ok":true,"server":"holywisp-mcp","version":"2.0.0-c11","count":120,...}`
  - `GET https://cantseegravity.env.int.eli.gift/api/mcp/holywisp/tools?token=leak` -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"query_token_rejected"}`
  - `GET https://cantseegravity.env.int.eli.gift/health` -> `HTTP/1.1 200 OK`, `{"status":"ok"}`
