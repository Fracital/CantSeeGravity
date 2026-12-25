# Provider: opencode (OpenAI wire + stream)
# Account-Role: rotation
# Source: agentic-patches/patches/antigravity/toolCompat.js:1113-1139
# Endpoint: POST https://opencode.ai/inference/openai/v1/chat/completions
# Order and casing are exact.
Content-Type: application/json
Accept: text/event-stream
User-Agent: opencode/1.0
x-opencode-client: desktop
x-opencode-session: <session_id>
x-opencode-request: <request_id>
Authorization: Bearer <api_key>
