# Remote devbox, vibeOS sandbox, and device trust architecture

This document records the live edge routing, TLS chains, holyWisp MCP gateway, vibeOS browser sandbox path, and C11 device trust store backing remote devbox sessions from the web IDE.

## Live endpoints and TLS chains

1. **Web IDE + vibeOS browser sandbox**: `https://cantseegravity.int.eli.gift/`
   - Edge vhost: `/etc/holywisp/sites-available/cantseegravity.conf` (enabled).
   - TLS chain: `CN=cantseegravity.int.eli.gift` -> `ZeroSSL ECC DV SSL CA 3` -> `Sectigo Public Server Authentication Root E46` -> `USERTrust ECC Certification Authority` (`notBefore=Dec 25 00:00:00 2026 GMT`, `notAfter=Mar 25 23:59:59 2027 GMT`, `Verify return code: 0 (ok)`).
   - Edge headers: `Alt-Svc: clear` (prevents Chromium QUIC/H3 subresource drops), `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: credentialless`, `Cross-Origin-Resource-Policy: cross-origin`, `Origin-Agent-Cluster: ?1`.
   - Network ACL: server-level `allow 172.16.8.0/24; allow fd4a:67bb:666b::/64; allow 172.16.5.0/24; allow fd42:172:16:5::/64; allow 127.0.0.1/8; allow ::1/128; deny all;`. Externally verified `HTTP 403 Forbidden` from `host-bench --interface enp6s0`.
   - Browser sandbox mount: `location ^~ /sandbox/` aliased to `/var/cache/holywisp/vibeos/current/` (real vibeOS runtime, `HTTP 200 OK`, `13,169 B`) + `wisp /wisp/` (`v1`, `v2`, `webtransport`, `websocket`).

2. **holyWisp + vibeOS Unified MCP Gateway**: `https://holywisp-mcp.int.eli.gift/`
   - Edge vhost: `/etc/holywisp/sites-available/holywisp-mcp.conf` -> reverse tunnel to devbox `127.0.0.1:8799` (backed by `vibe-sess` on `127.0.0.1:8798/v1`, `token_configured=true`).
   - TLS chain: `CN=holywisp-mcp.int.eli.gift` -> `Let's Encrypt YE2` (`Verify return code: 0 (ok)`).
   - Live probe: `HTTP/1.1 200 OK`, `{"ok":true,"name":"vibeos-mcp","version":"1.0.0","base_url":"http://127.0.0.1:8798/v1","token_configured":true}`.

3. **Persistent devbox environment**: `cantseegravity` (slot 3, `debian13-trixie`, `/home/dev/src/cantseegravity`)
   - Internal URL: `https://cantseegravity.env.int.eli.gift/` (`dev_port=23103`, `ssh_port=22103`, `vibeSessUrl=http://127.0.0.1:8798`).
   - Status: ZeroSSL cert requested from `holyWisp` (`2411d36b`); currently serving fallback `CN=holywisp.fracit.al` while `cantseegravity.int.eli.gift` and `holywisp-mcp.int.eli.gift` both verify `0 (ok)`.

## Device trust gate (`src/infra/csg_device_trust.{h,c}`)

- **Store**: `csg_device_trust_store_t` (`src/infra/csg_device_trust.h:47-56`), zero heap allocations, zero idle timers, persisted at mode `0600` (`csg_trust_save_file`, `src/infra/csg_device_trust.c:186-210`).
- **Lifecycle**:
  1. `csg_trust_enroll_device()` (`src/infra/csg_device_trust.c:103-122`): registers a new browser/device keypair in `CSG_DEVICE_STATE_PENDING`; unapproved devices are rejected by `csg_trust_verify_request()`.
  2. `csg_trust_approve_device()` (`src/infra/csg_device_trust.c:124-149`): transitions a pending device to `CSG_DEVICE_STATE_TRUSTED` with an explicit TTL (`expires_at`), mints an opaque device-scoped token (`csgdt_<64-hex>`), and stores ONLY the salted 256-bit hash (`token_hash`) on disk so raw tokens never appear in the trust store or logs.
  3. `csg_trust_format_set_cookie()` (`src/infra/csg_device_trust.c:175-184`): emits `Set-Cookie: __Host-csg_device=<token>; Path=/; Max-Age=<ttl>; HttpOnly; Secure; SameSite=Strict` (never placed in URL query strings, DOM, or `localStorage`).
  4. `csg_trust_verify_request()` (`src/infra/csg_device_trust.c:161-173`): constant-time hash comparison (`ct_equal`) enforcing `TRUSTED` state and non-expired TTL.
  5. `csg_trust_revoke_device()` (`src/infra/csg_device_trust.c:151-160`): immediately zeroes `token_hash`, sets `CSG_DEVICE_STATE_REVOKED`, logs an audit entry, and prevents re-approval of the revoked device ID.
