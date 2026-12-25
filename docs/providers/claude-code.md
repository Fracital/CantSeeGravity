# Claude Code OAuth and wire spec

## Source artifacts

- Installed binary: `/home/dev/.local/share/claude/versions/2.1.333` (git SHA `33658db2733e999325ea930e35305517bd435b9f`)
- Verified wire profile: `/home/dev/src/agentic-patches/patches/antigravity/toolCompat.js`

## OAuth 2.0 flow (PKCE S256 + code callback)

Extracted verbatim from `/home/dev/.local/share/claude/versions/2.1.333`:
- `BASE_API_URL`: `https://api.anthropic.com`
- `CLAUDE_AI_AUTHORIZE_URL`: `https://claude.com/cai/oauth/authorize`
- `CONSOLE_AUTHORIZE_URL`: `https://platform.claude.com/oauth/authorize`
- `TOKEN_URL`: `https://platform.claude.com/v1/oauth/token`
- `MANUAL_REDIRECT_URL`: `https://platform.claude.com/oauth/code/callback`
- `ROLES_URL`: `https://api.anthropic.com/api/oauth/claude_cli/roles`
- `API_KEY_URL`: `https://api.anthropic.com/api/oauth/claude_cli/create_api_key`
- `CLIENT_ID`: `9d1c250a-e61b-44d9-88ed-5944d1962f5e`
- Default scopes: `user:profile user:inference user:sessions:claude_code user:mcp_servers user:file_upload user:plugins` (console flow also includes `org:create_api_key`)
- PKCE: `code_challenge_method=S256`
- OAuth access tokens carry prefix `sk-ant-oat`.

## Wire headers, harness detection, and caching

Exact order and lowercase casing are recorded in [claude-code.headers.spec](claude-code.headers.spec):
- `user-agent`: `claude-cli/2.1.333 (external, cli)`
- `x-app`: `cli`
- `x-claude-code-session-id`: deterministic UUIDv4 per conversation (also acts as the client-side session/cache key)
- `x-stainless-*` family: `x-stainless-lang: js`, `x-stainless-package-version: 0.128.0`, `x-stainless-os: Linux|MacOS|Windows`, `x-stainless-arch: x64|arm64`, `x-stainless-runtime: node`, `x-stainless-runtime-version: v22.14.0`, `x-stainless-retry-count: 0`, `x-stainless-timeout: 600`, plus `x-stainless-helper-method: stream` when streaming.
- OAuth mode emits `authorization: Bearer <token>` and `anthropic-beta: claude-code-20250219,oauth-2025-04-20,interleaved-thinking-2025-05-14,effort-2025-11-24,prompt-caching-scope-2026-01-05`.
- API key mode emits `x-api-key: <key>` and omits `claude-code-20250219` and `oauth-2025-04-20` from `anthropic-beta`.
- Harness attribution system block (required on OAuth): first system text block contains `x-anthropic-billing-header: cc_version=2.1.333.cli; cc_entrypoint=cli;`.
- Prompt caching: up to 4 `cache_control: {"type": "ephemeral"}` breakpoints across system blocks, the final tool definition, and the penultimate message content block (plus an anchor on histories with 6+ messages).

## Consent screen capture

![Claude Code OAuth authorize screen](screenshots/claude-code-oauth.png)
