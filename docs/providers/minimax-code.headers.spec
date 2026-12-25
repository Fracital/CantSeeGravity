# Provider: minimax-code (OAuth managed mode + stream)
# Account-Role: rotation
# Source: agentic-patches/patches/antigravity/toolCompat.js:1160-1196; tests/minimaxHeaders092.test.mjs
# Endpoint: POST https://agent.minimax.io/mavis/api/v1/llm/v1/messages (cn: https://agent.minimaxi.com/mavis/api/v1/llm/v1/messages)
# Order and casing are exact.
Content-Type: application/json
Accept: text/event-stream
User-Agent: MiniMaxAgent
Authorization: Bearer <access_token>
x-api-key: sk-xxx
anthropic-version: 2023-06-01
X-Mavis-Session-Id: <mavis_session_hex16>
X-Mavis-Agent-Id: main
X-Mavis-Timezone-Offset: 0
X-Mavis-Turn-Id: <turn_id>
X-Mavis-Turn-Phase: iteration
