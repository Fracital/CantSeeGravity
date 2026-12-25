# Provider OAuth flows, wire fingerprints, and tool adapter specs

Every value in this directory is extracted from an installed first-party binary, bundle, or verified local patch artifact. No request shape or header value is invented.

## Provider matrix

| Provider | Slug | OAuth flow | Upstream endpoint | Header spec | Consent screenshot |
| --- | --- | --- | --- | --- | --- |
| Google Antigravity | `antigravity` | Loopback PKCE S256 | `https://daily-cloudcode-pa.googleapis.com` | [antigravity.headers.spec](antigravity.headers.spec) | [antigravity-oauth.png](screenshots/antigravity-oauth.png) |
| Gemini CLI | `gemini-cli` | Loopback PKCE S256 | `https://cloudcode-pa.googleapis.com` | [gemini-cli.headers.spec](gemini-cli.headers.spec) | [gemini-cli-oauth.png](screenshots/gemini-cli-oauth.png) |
| Google AI Studio | `ai-studio` | API key or OAuth bearer | `https://generativelanguage.googleapis.com/v1beta/models` | [ai-studio.headers.spec](ai-studio.headers.spec) | N/A |
| Claude Code | `claude-code` | Code-copy PKCE S256 | `https://api.anthropic.com/v1/messages?beta=true` | [claude-code.headers.spec](claude-code.headers.spec) | [claude-code-oauth.png](screenshots/claude-code-oauth.png) |
| MiniMax Agent | `minimax-code` | RFC 8628 device code + PKCE S256 | `https://agent.minimax.io/mavis/api/v1/llm/v1/messages` | [minimax-code.headers.spec](minimax-code.headers.spec) | [minimax-oauth.png](screenshots/minimax-oauth.png) |
| OpenCode | `opencode` | API key / bearer | `https://opencode.ai/inference/openai/v1/chat/completions` | [opencode.headers.spec](opencode.headers.spec) | N/A |
| Freebuff | `freebuff` | Token / keychain bearer | `https://api.codebuff.com/v1/chat/completions` | [freebuff.headers.spec](freebuff.headers.spec) | N/A |

## Detailed provider docs

- [antigravity.md](antigravity.md)
- [gemini-cli.md](gemini-cli.md)
- [claude-code.md](claude-code.md)
- [minimax-code.md](minimax-code.md)
- [opencode-freebuff-aistudio.md](opencode-freebuff-aistudio.md)

## Real browser OAuth policy

All interactive OAuth flows open the real system browser (`xdg-open` / Chrome on Linux, `open` on macOS) or the live stomp browser session. Embedded popups are never used. On web builds, where vibeOS does not ship browser-runnable native compilers, OAuth redirects are handled via the host browser tab and loopback or server-side callback relay.
