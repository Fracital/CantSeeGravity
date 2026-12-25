# Google Antigravity OAuth and wire spec

## Source artifacts

- Installed binary: `/home/dev/.local/bin/agy`
- Extracted app.asar: `parity/reverse/asar/dist/authBootstrap.js`
- Verified local proxy reference: `/home/dev/src/agentic-patches/patches/antigravity/accountProxy.js` and `realBrowserAuth.js`

## OAuth 2.0 flow (loopback + PKCE S256)

1. Generate 16-byte hex `state` and 32-byte base64url `code_verifier`, then compute `code_challenge = BASE64URL(SHA256(code_verifier))`.
2. Bind an ephemeral loopback HTTP listener on `127.0.0.1:<port>` handling `GET /oauth2callback`.
3. Open the real system browser to:
   - Auth URL: `https://accounts.google.com/o/oauth2/v2/auth`
   - `client_id`: `1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com`
   - `redirect_uri`: `http://127.0.0.1:<port>/oauth2callback`
   - `response_type`: `code`
   - `scope`: `openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/cclog https://www.googleapis.com/auth/experimentsandconfigs`
   - `access_type`: `offline`
   - `prompt`: `select_account consent`
   - `code_challenge_method`: `S256`
4. Exchange the returned `code` via `POST https://oauth2.googleapis.com/token` (`application/x-www-form-urlencoded`) with `grant_type=authorization_code`, `client_id`, `client_secret`, `code`, `redirect_uri`, and `code_verifier`.
5. Resolve account identity via `GET https://www.googleapis.com/oauth2/v2/userinfo` with `Authorization: Bearer <access_token>` (or decode `email` from `id_token`).
6. Refresh via `POST https://oauth2.googleapis.com/token` with `grant_type=refresh_token`.

## Local language server UI bootstrap auth

Extracted from `parity/reverse/asar/dist/authBootstrap.js`:
- `POST https://127.0.0.1:<lsPort>/auth/mint` with body `{}` and headers `Content-Type: application/json`, `Content-Length: 2`, `x-codeium-csrf-token: <csrfToken>`.
- Must omit `Origin` header (unexpected `Origin` returns HTTP 403).
- Returns a single-use 60s-TTL `bootstrapToken` passed in the Hub URL fragment `#t=<bootstrapToken>`.

## Wire headers and fingerprinting

Exact order and casing are recorded in [antigravity.headers.spec](antigravity.headers.spec):
- `User-Agent` must begin with `antigravity/` (`antigravity/hub/2.42.0 (aidev_client; os_type=linux; arch=amd64)`). `daily-cloudcode-pa.googleapis.com` returns HTTP 403 without a valid `antigravity/*` user agent.
- TLS/HTTP2: Go `net/http` client over TLS 1.3 with ALPN `h2,http/1.1` and standard pseudo-header order `:method,:authority,:scheme,:path`.
- Caching: supports HTTP `ETag` and `If-None-Match` on metadata/model catalog endpoints; prompt caching is implicit server-side.

## Consent screen capture

![Antigravity OAuth consent screen](screenshots/antigravity-oauth.png)
