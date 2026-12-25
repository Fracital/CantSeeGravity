# OpenCode, Freebuff, and Google AI Studio wire specs

## OpenCode

- Source: `/home/dev/src/agentic-patches/patches/antigravity/toolCompat.js` (`getWireProfile opencode`)
- Default endpoint: `https://opencode.ai/inference/openai/v1/chat/completions` (or Anthropic wire `/inference/anthropic/v1/messages`)
- Auth: `Authorization: Bearer <token>` on OpenAI wire (default `public`), or `x-api-key: <token>` plus `anthropic-version: 2023-06-01` on Anthropic wire.
- Identity headers: `User-Agent: opencode/1.0`, `x-opencode-client: desktop`, `x-opencode-session: <session_id>`, `x-opencode-request: <request_id>`.
- Header spec: [opencode.headers.spec](opencode.headers.spec).

## Freebuff

- Source: `/home/dev/src/agentic-patches/patches/antigravity/freebuffProvider.js` and `toolCompat.js` (`FREEBUFF_TOOL_SURFACE`)
- Auth: bearer token loaded from credentials file, OS keychain, or environment (`Authorization: Bearer <token>`).
- Tool surface maps 1:1 to `read_files`, `write_file`, `str_replace`, `run_terminal_command`, `code_search`, `glob`, `list_directory`, `web_search`, `read_url`, `spawn_agents`, `ask_user`, `write_todos`, `end_turn`.
- Header spec: [freebuff.headers.spec](freebuff.headers.spec).

## Google AI Studio

- Source: `/home/dev/src/agentic-patches/patches/antigravity/toolCompat.js` (`getWireProfile ai-studio`)
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models`
- Headers: `Content-Type: application/json`, `Accept: text/event-stream` (or `application/json`), `x-goog-api-client: google-genai-sdk/1.0.0 gl-node/<nodeVersion>`, and `x-goog-api-key: <api_key>` (or `Authorization: Bearer <token>`).
- Header spec: [ai-studio.headers.spec](ai-studio.headers.spec).
