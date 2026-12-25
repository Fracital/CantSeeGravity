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

## 5. Wave 20+21 (`5fc3d63`) & Standalone Devbox Verification (`2026-12-25 11:25 UTC`)

Verified over strict HTTPS (NO `-k`) with all `ANTIGRAVITY_*` environment variables unset (`env -u ANTIGRAVITY_API_URL -u ANTIGRAVITY_TOKEN -u ANTIGRAVITY_LS_PORT -u ANTIGRAVITY_LS_CSRF_TOKEN`) and zero Antigravity runtime dependencies:

### Wave 20+21 (`5fc3d63`) Live Wire (`Accept-Encoding: br`, `Alt-Svc: clear`)
- `/`: `HTTP/1.1 200 OK`, `Content-Length: 11044`, `Content-Encoding: br`, `ETag: W/"2b24-6b2e5097"`, `HMR_COUNT=0`, `GREETING_COUNT=1` (`Welcome back, Darcy.`)
- `/csg_runtime.js`: `HTTP/1.1 200 OK`, `Content-Length: 6837`, `br`, `ETag: W/"1ab5-6b2e509a"`
- `/shell_append.css`: `HTTP/1.1 200 OK`, `Content-Length: 5327`, `br`, `ETag: W/"14cf-6b2e509b"`
- `/shell_hydrate.js`: `HTTP/1.1 200 OK`, `Content-Length: 22786`, `br`, `ETag: W/"5902-6b2e509c"`
- `/cantseegravity.wasm`: `HTTP/1.1 200 OK`, `Content-Length: 33537`, `br`, `ETag: W/"8301-6b2e5099"`
- `/stomp/holywisp.mjs`: `HTTP/1.1 200 OK`, `Content-Length: 38002`, `ETag: W/"9472-6b2e5091"`
- `/ui/sidebar/sidebar.js`: `HTTP/1.1 200 OK`, `Content-Length: 67491`, `ETag: W/"107a3-6b2e5093"`
- `/ui/chat/chat_renderer.js`: `HTTP/1.1 200 OK`, `Content-Length: 75808`, `ETag: W/"12820-6b2e5092"`
- `/ui/agents/agents.js`: `HTTP/1.1 200 OK`, `Content-Length: 63907`, `ETag: W/"f9a3-6b2e5092"`
- `/ui/automations/automations.js`: `HTTP/1.1 200 OK`, `Content-Length: 60016`, `ETag: W/"ea70-6b2e5092"`
- `/manifest.webmanifest`: `HTTP/1.1 200 OK`, `Content-Length: 227`, `br`, `ETag: W/"e3-6b2e509b"`
- `/sw.js`: `HTTP/1.1 200 OK`, `Content-Length: 1418`, `br`, `ETag: W/"58a-6b2e509d"`, `CSG_CACHE_NAME = "csg-pwa-085ed1417d33"`
- `/sandbox/`: `HTTP/1.1 200 OK`, `Content-Length: 13169`, `ETag: W/"3371-6b2d9bfd"`

### Standalone Devbox Endpoints (Gaps A, B, C + QR + Wave 20+21 APIs -- ALL CLOSED `2026-12-25 11:25 UTC`)
- **Gap A (`https://cantseegravity.int.eli.gift/api/mcp/holywisp/*`, `__Host-csg_device` gate ENGAGED on edge via `holyWisp` `conn.c` pre-auth ordering + `libhw_agy_sync.so` `f7c31d35...`)**:
  - `GET /api/mcp/holywisp/tools` (no cookie / forged `__Host-csg_device` cookie / `?token=leak`) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"untrusted device"}`
  - `POST /api/mcp/holywisp/call` (no cookie) -> `HTTP/1.1 401 Unauthorized`, `{"ok":false,"error":"untrusted device"}`
  - Allow + revoke lifecycle verified live on edge (`#1463`, `#1500`): `POST /v1/trust/qr-code` (`200`, 30-min TTL) -> `POST /v1/trust/qr-redeem` (`200 trusted`, single-use, replay `401`, `Set-Cookie: __Host-csg_device=<redacted>; HttpOnly; Secure; SameSite=Strict`) -> `GET /api/mcp/holywisp/tools` (`200`, `count: 120`) -> `POST /v1/trust/revoke` (`200 revoked`) -> `GET /api/mcp/holywisp/tools` with revoked cookie (`401 untrusted device`); zero probe devices remain trusted.
- **Gap B (`https://cantseegravity.int.eli.gift/v1/sync/*` and `/v1/trust/*`)**:
  - `GET /v1/sync/health` -> `HTTP/1.1 200 OK`, `Alt-Svc: clear`, `{"ok":true,"service":"agy_sync","e2ee":true,"pushes":0,"pulls":0,"conflicts":0,"revoked":0}`
  - `POST /v1/trust/qr-code` (no auth / `?token=leak`), `POST /v1/trust/qr-redeem` (bad code), `POST /v1/trust/revoke` (no auth / `?token=bad`), `GET /v1/sync/pull` (no cookie) -> `HTTP/1.1 401 Unauthorized`
- **Gap C (`https://cantseegravity.env.int.eli.gift/`, backed by `csg_orch_daemon --port 3000`)**:
  - `GET /api/projects` (`200`, `3978 B`), `GET /api/pinned` (`200`, `5481 B`), `GET /api/tools` (`200`, `17515 B`), `GET /api/subagents` (`200`, `106 B`), `GET /api/goals` (`200`, `32 B`), `GET /api/schedules` (`200`, `36 B`), `GET /api/browser/status` (`200`, `233 B`)
  - `GET /api/goals?token=leak` -> `HTTP/1.1 401 Unauthorized` (`43 B`, `query_token_rejected`)
