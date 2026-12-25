# Gemini CLI OAuth and wire spec

## Source artifacts

- Installed package: `/home/dev/.local/opt/node/lib/node_modules/@google/gemini-cli` (version `0.74.1`)
- Bundle files: `bundle/chunk-PUVFVWF3.js` and `bundle/oauth2-provider-PVNEZWVT.js`

## OAuth 2.0 flow (loopback + PKCE S256)

1. Generate PKCE S256 pair and random `state`.
2. Start local loopback callback server at `http://127.0.0.1:<port>/oauth2callback`.
3. Open the real system browser to `https://accounts.google.com/o/oauth2/v2/auth` with:
   - `client_id`: `681255809395-oo8ft2oprdrnp9e3aqf6av3hmdib135j.apps.googleusercontent.com`
   - `redirect_uri`: `http://127.0.0.1:<port>/oauth2callback`
   - `response_type`: `code`
   - `scope`: `https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile`
   - `access_type`: `offline`
   - `prompt`: `select_account consent`
   - `code_challenge_method`: `S256`
4. Exchange code at `https://oauth2.googleapis.com/token` with `grant_type=authorization_code` and `code_verifier`.
5. Refresh expired tokens via `grant_type=refresh_token`. On HTTP 401/403, `OAuth2AuthProvider.shouldRetryWithHeaders` clears cached credentials and re-runs auth up to `MAX_AUTH_RETRIES`.

## Wire headers and fingerprinting

Exact order and casing are recorded in [gemini-cli.headers.spec](gemini-cli.headers.spec):
- `User-Agent`: `GeminiCLI/<version>/<model> (<platform>; <arch>; <surface>)` (for example `GeminiCLI/0.74.1/gemini-2.5-pro (linux; x64; cli)`).
- `x-goog-api-client`: `gl-node/<nodeVersion>` (set by `DEFAULT_REQUEST_INTERCEPTOR`).
- Auth header: `Authorization: Bearer <access_token>` for OAuth, or `x-goog-api-key: <api_key>` when `GEMINI_API_KEY_AUTH_MECHANISM=x-goog-api-key`.
- Caching: supports `ETag`, `If-None-Match`, and `Cache-Control`.

## Built-in tool surface (extracted from chunk-PUVFVWF3.js)

`read_file`, `write_file`, `replace`, `run_shell_command`, `glob`, `grep_search`, `list_directory`, `google_web_search`, `web_fetch`, `read_many_files`, `write_todos`, `get_internal_docs`, `activate_skill`, `ask_user`, `enter_plan_mode`, `exit_plan_mode`, `update_topic`, `complete_task`, `list_mcp_resources`, `read_mcp_resource`, `invoke_agent`, `take_snapshot`.

## Consent screen capture

![Gemini CLI OAuth consent screen](screenshots/gemini-cli-oauth.png)
