# MiniMax Agent OAuth and wire spec

## Source artifacts

- Verified implementation and tests: `/home/dev/src/agentic-patches/patches/antigravity/personaMod.js`, `toolCompat.js`, and `tests/minimaxHeaders092.test.mjs`

## OAuth 2.0 flow (RFC 8628 device code + PKCE S256)

1. Generate PKCE S256 pair (`code_verifier`, `code_challenge`).
2. `POST` form-urlencoded to the region device authorization endpoint:
   - `en`: `https://account.minimax.io/oauth2/device/code`
   - `cn`: `https://account.minimax.cn/oauth2/device/code`
   - Params: `client_id=mcode-public`, `scope=agent.default`, `audience=agent-backend`, `code_challenge=<challenge>`, `code_challenge_method=S256`.
3. Open the real browser to `verification_uri_complete` (or `verification_uri?user_code=<user_code>`).
4. Poll `POST <tokenEndpoint>` (`https://account.minimax.io/oauth2/token` or `https://account.minimax.cn/oauth2/token`) at `interval` seconds with:
   - `grant_type=urn:ietf:params:oauth:grant-type:device_code`
   - `client_id=mcode-public`
   - `device_code=<device_code>` (or `user_code=<user_code>` when account-style polling is returned)
   - `code_verifier=<code_verifier>`
5. Refresh via `grant_type=refresh_token`, `refresh_token`, `client_id=mcode-public`, `scope=agent.default`, `audience=agent-backend`.
6. Revoke via `POST <revocationEndpoint>` (`/oauth2/revoke`) with `token`, `token_type_hint=refresh_token`, `client_id=mcode-public`.

## Wire headers and region endpoints

Exact order and casing for managed OAuth mode are recorded in [minimax-code.headers.spec](minimax-code.headers.spec):
- Managed Anthropic endpoint (`en`): `https://agent.minimax.io/mavis/api/v1/llm/v1/messages`
- Managed Anthropic endpoint (`cn`): `https://agent.minimaxi.com/mavis/api/v1/llm/v1/messages`
- Direct API key endpoint (`en`): `https://api.minimax.io/v1` (`cn`: `https://api.minimaxi.com/v1`)
- Managed OAuth headers: `User-Agent: MiniMaxAgent`, `Authorization: Bearer <access_token>`, `x-api-key: sk-xxx`, `anthropic-version: 2023-06-01`, `X-Mavis-Session-Id` (16-hex MD5 of `mavis:<conversationId>`), `X-Mavis-Agent-Id: main`, `X-Mavis-Timezone-Offset` (seconds east of UTC), `X-Mavis-Turn-Id` (UUID per turn), `X-Mavis-Turn-Phase` (`initial`, `iteration`, or `compaction`).
- API key mode omits `x-api-key`, `anthropic-version`, and all `X-Mavis-*` headers.
- Schema strictness: JSON Schema Draft 2020-12 only; `TYPE_UNSPECIFIED` and tuple `items` arrays cause HTTP 400 (2013).

## Consent screen capture

![MiniMax OAuth device screen](screenshots/minimax-oauth.png)
