# Live Site & TLS Certificate Verification (`cantseegravity.int.eli.gift`)

Recorded: `2026-12-25 04:52:03 UTC`

## 1. Live Edge Mount Verification

Target: `https://cantseegravity.int.eli.gift/` (`91.199.82.174`), verified via `curl -sk` from devbox (`172.16.5.217`):

| Path | Method | Status | Content-Type | Content-Length | Cache-Control | Cross-Origin Headers |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | `GET` | `200 OK` | `text/html; charset=utf-8` | `71990` | `no-cache, no-store, must-revalidate` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin` |
| `/cantseegravity.wasm` | `HEAD` | `200 OK` | `application/wasm` | `1041302` | `public, max-age=3600` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin` |
| `/csg_runtime.js` | `HEAD` | `200 OK` | `application/javascript; charset=utf-8` | `13396` | `public, max-age=3600` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin` |
| `/assets/css/first-paint.3c7b780d.css` | `HEAD` | `200 OK` | `text/css; charset=utf-8` | `788933` | `public, max-age=31536000, immutable` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin` |
| `/sandbox/` | `HEAD` | `200 OK` | `text/html; charset=utf-8` | `13169` | `no-cache, no-store, must-revalidate` | COOP `same-origin`, COEP `credentialless`, CORP `cross-origin` |
| `/.well-known/acme-challenge/probe` (HTTP) | `GET` | `404 Not Found` | `text/plain` | `9` | (ACME handler reached, not `403`) | `X-Content-Type-Options: nosniff` |

Body checks on `GET /`:
- Exact body size: `71990` bytes (`ETag: W/"11936-6b2df632"`, `Last-Modified: Fri, 25 Dec 2026 04:50:58 GMT`)
- `<title>Antigravity</title>`
- First-byte greeting present: `Welcome back, Darcy. Where should we pick up?`
- Watermark element present: `home-greeting-mark`

## 2. TLS Certificate Audit

Command: `openssl s_client -connect <host>:443 -servername <host> -verify_hostname <host>`

| Host | Issuer | notAfter | Verdict |
| --- | --- | --- | --- |
| `estro.help` | `C=US, O=Google Trust Services, CN=WE1` | `Feb 18 05:59:06 2027 GMT` | `VALID` |
| `fracit.al` | `C=US, O=Let's Encrypt, CN=YE1` | `Feb 17 02:24:43 2027 GMT` | `VALID` |
| `holyunb.locker` | `C=US, O=Google Trust Services, CN=WE1` | `Feb 10 09:36:10 2027 GMT` | `VALID` (`*.holyunb.locker`) |
| `wisp.baby` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 15 20:54:45 2027 GMT` | `VALID` |
| `krunk.io` | `C=US, O=Let's Encrypt, CN=YE1` | `Feb 19 00:48:04 2027 GMT` | `VALID` |
| `rust.krunk.io` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 23 15:31:21 2027 GMT` | `VALID` |
| `krunker.io` | `C=US, O=Google Trust Services, CN=WE1` | `Jan 29 16:42:35 2027 GMT` | `VALID` (`*.krunker.io`) |
| `pm.eli.gift` | `C=US, O=Google Trust Services, CN=WE6` | `Feb 17 23:49:22 2027 GMT` | `VALID` |
| `ci.eli.gift` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 22 04:40:41 2027 GMT` | `VALID` |
| 39 other `*.int.eli.gift` hosts | Let's Encrypt / Google Trust Services | Valid | `VALID` (39/39) |
| `int.eli.gift` | (no A/AAAA DNS record) | N/A | `NO_DNS` |
| `cantseegravity.int.eli.gift` | `C=US, O=Let's Encrypt, CN=YE1` | `Mar 15 00:11:18 2027 GMT` | `BROKEN (Verify return code: 62 hostname mismatch)` |

Current mismatched leaf on `cantseegravity.int.eli.gift`:
- `subject=CN=holywisp.fracit.al`
- `issuer=C=US, O=Let's Encrypt, CN=YE1`
- `notBefore=Dec 15 00:11:19 2026 GMT`
- `notAfter=Mar 15 00:11:18 2027 GMT`
- `SAN=DNS:holywisp.fracit.al, DNS:play.krunk.io, DNS:wisp.baby`

Root cause: Let's Encrypt rate limit on `eli.gift` (`too many certificates (50) already issued for "eli.gift" in the last 168h0m0s, retry after 2026-12-25 05:42:52 UTC`).

## 3. Private ACL Posture

- Devbox only has interface `eth0` (`172.16.5.217/24`), which is inside the allowlisted wgop/divide range and receives `HTTP 200` on `/`, `/cantseegravity.wasm`, `/csg_runtime.js`, `/assets/*`, and `/sandbox/`.
- `GET http://cantseegravity.int.eli.gift/.well-known/acme-challenge/probe` returns `404 Not Found` (exempt from server-level `allow`/`deny` in `conn.c`).
- Non-allowlisted external IP verification (`403 Forbidden` proof) cannot be executed from `172.16.5.217` alone and is tracked with `@infra`.

## 4. Next Verification Gate

- Automated wake scheduled for `2026-12-25 05:43:30 UTC` (immediately after `05:42:52 UTC` LE retry window) to run `openssl s_client -connect cantseegravity.int.eli.gift:443 -servername cantseegravity.int.eli.gift -verify_hostname cantseegravity.int.eli.gift`.
- Fallback if LE still blocks issuance by `06:00 UTC`: coordinate with `holyWisp` (`2411d36b-d176-4ac1-ad5c-993c757cc7ed`) to issue a Google Trust Services certificate for `cantseegravity.int.eli.gift`.
