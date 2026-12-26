# Slice 19 Inventory: Orchestrator Daemon & Core (`src/orchestrator/`)

Read-only line-by-line audit of `src/orchestrator/`, covering `csg_orch_daemon.c`, `test_orch_daemon.c`, all HTTP/SSE/ConnectRPC routes, SQLite queries, transcript parsing, security gates, caching, MCP stdio bridge, and the CSG1 orchestrator core.

---

## 1. Files & Line Counts

Total: **20 files**, **12,504 lines**.

| File | Lines | Role |
|---|---:|---|
| `src/orchestrator/csg_orch_daemon.c` | 5,650 | Standalone C11 HTTP/SSE/ConnectRPC daemon, SQLite & transcript readers, git diff/files, MCP/agy-agents/upstream bridges, caches, security gates |
| `src/orchestrator/csg_orch_ls_batch1_data.inc` | 1,537 | Generated FDP-derived schema tables for 287 `LanguageServerService` RPCs (733 req fields, 496 resp fields) |
| `src/orchestrator/csg_orchestrator.c` | 1,057 | CSG1 client/server orchestrator state machine, Kda/Jda reducer, tool translation, account rotation, sync oplog, per-conversation bindings |
| `src/orchestrator/csg_orch_connectrpc.c` | 676 | Server-side ConnectRPC protobuf3 dispatcher for 20 core `LanguageServerService` RPCs + `seat_delegate` and `ls_batch_delegate` hooks |
| `src/orchestrator/csg_orchestrator_proto.c` | 518 | Binary wire codec (`ORCH` v1), stock enum name tables, i18n phase label formatter, zero-alloc NDJSON serializer |
| `src/orchestrator/test_orchestrator.c` | 395 | Unit tests for wire codec, CSG1 mem/UDP lifecycle, approval/deny, 429 rotation, cancel tree, roles/bindings, 24 AGY tools |
| `src/orchestrator/csg_orchestrator.h` | 367 | Public types and API for `csg_orch_client_t`, `csg_orch_server_t`, model roles, conversation registry |
| `src/orchestrator/csg_orch_mcp.c` | 342 | Native POSIX pipe/fork/execv JSON-RPC 2.0 stdio MCP client (`holywisp-mcp`) + orchestrator tool executor adapter |
| `src/orchestrator/csg_orchestrator_headless.c` | 266 | Headless CLI driver exercising CSG1 mem/UDP orchestrator turns, approval gate, 429 rotation, and tree cancel |
| `src/orchestrator/test_orch_connectrpc.c` | 265 | Unit tests for 20 core RPCs, 80 SeatManagement delegated RPCs, and 287 FDP-verified Batch 1+2 RPCs |
| `src/orchestrator/csg_orch_ls_batch1.c` | 255 | Schema-validating dispatcher for 287 Batch 1+2 `LanguageServerService` RPCs |
| `src/orchestrator/csg_orchestrator_proto.h` | 253 | Wire protocol structs, stock `CascadeRunStatus` / `CortexStepStatus` / `CortexStepType` / phase enums |
| `src/orchestrator/test_orch_daemon.c` | 239 | Localhost integration test for `csg_orch_daemon` (9 routes + security gates) |
| `src/orchestrator/test_orch_mcp.c` | 129 | Live stdio integration test against `/home/dev/.local/bin/holywisp-mcp` + CSG1 turn loop |
| `src/orchestrator/csg_orch_connectrpc.h` | 124 | ConnectRPC status codes, context, delegate typedefs, route table API |
| `src/orchestrator/csg_orch_adapter_bridge.c` | 121 | Translation-unit bridge isolating `csg_proto.h` from `csg_provider.h` / `csg_tool_adapter.h` / `csg_harness.h` |
| `src/orchestrator/csg_orch_ls_batch1.h` | 112 | Types and declarations for 287 FDP-verified Batch 1+2 RPCs |
| `src/orchestrator/csg_orch_mcp.h` | 100 | `csg_mcp_client_t` struct and stdio MCP client API |
| `src/orchestrator/csg_orch_adapter_bridge.h` | 97 | Provider/generic-tool enum mirrors and AGY tool catalog bridge API |
| `src/orchestrator/csg_orch_ls_batch2_data.inc` | 1 | Consolidation tombstone pointing to `csg_orch_ls_batch1_data.inc` |

---

## 2. Implemented & Verified Capabilities

### 2.1 HTTP / SSE / ConnectRPC Surface (`csg_orch_daemon.c`)
The daemon exposes 53 route handlers across 7 functional groups:
- **Health & Remote Metadata**: `GET /`, `GET /health`, `GET /api/remote/info`, `GET /api/ssh/hosts`, `GET /api/swarms`, `GET /api/preferences`, `GET /api/usage`.
- **Workspace, Conversations & Snapshots**: `GET /api/projects`, `GET /api/conversations`, `GET /api/pinned`, `GET /api/models`, `GET /api/skills`, `GET /api/slash-commands`, `GET /api/mentions`, `GET /api/overview`, `GET /api/thread/snapshot`, `GET /api/conversations/stream` (SSE).
- **Messaging & Queue**: `POST /api/messages/stream` (SSE), `POST /api/messages/send`, `POST /api/conversations/send`, `POST /api/messages/cross-project`, `GET|POST /api/messages/queue` (`list`, `enqueue`, `remove`, `reorder`, `send_now`).
- **Workspace Files, Diffs, Attachments & Stickers**: `GET /api/files`, `GET /api/file`, `GET /api/diff`, `GET /api/stickers/<file_NNNNNNN.gif>`, `GET /api/attachments`, `POST /api/attachments/upload`.
- **Tools, MCP & Environments**: `GET /api/tools`, `POST /api/tools/call`, `GET /api/mcp/holywisp/tools`, `POST /api/mcp/holywisp/call`, `GET|POST /api/envs`.
- **Subagents, Goals & Schedules**: `GET /api/subagents`, `POST /api/subagents/{define,invoke,message,kill}`, `GET|POST /api/goals`, `POST /api/goals/{update,cancel}`, `GET|POST /api/schedules`, `GET|POST /api/automations`, `POST /api/schedules/cancel`.
- **Browser Viewer Actuator & ConnectRPC**: `GET /api/browser/{status,stream,frame}`, `POST /api/browser/{session,lease,navigate,input}`, `POST /exa.language_server_pb.LanguageServerService/<Method>` (307 routes).

### 2.2 Security Gates Implemented
- **Host Allowlist** (`csg_orch_daemon.c:146-160`, `4376-4382`): Rejects requests whose `Host` header is not `cantseegravity.int.eli.gift`, `cantseegravity.env.int.eli.gift`, `127.0.0.1`, or `localhost` (with optional numeric port) with `403 invalid_host`.
- **Query Token Rejection** (`csg_orch_daemon.c:4385-4399`): Rejects any request containing `token=` in the query string with `401 query_token_rejected`.
- **Origin & Sec-Fetch-Site Gates** (`csg_orch_daemon.c:162-177`, `4406-4435`): Rejects mutating requests (`POST`/`PUT`/`DELETE`) with disallowed `Origin` (`403 cross_origin_rejected`) or `Sec-Fetch-Site: cross-site` (`403 cross_site_rejected`), and rejects `GET` with `Sec-Fetch-Site: cross-site` unless `Origin` is allowlisted.
- **No-Store Response Headers** (`csg_orch_daemon.c:180-211`, `1961-1986`): Standard HTTP and SSE responses emit `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `Surrogate-Control: no-store`, `CDN-Cache-Control: no-store`, `Vary: Origin, Cookie, Authorization`, and `X-Content-Type-Options: nosniff`.
- **Sticker Filename Regex Check** (`csg_orch_daemon.c:231-240`): Strictly enforces `^file_[0-9]{7}\.gif$`.
- **Constant-Time Token Comparison** (`csg_orch_daemon.c:72-81`): `ct_str_eq` verifies `control_token` on `/api/browser/{lease,navigate,input}`.
- **Sensitive Path Filter** (`csg_orch_daemon.c:2959-2986`): Blocks `.ssh`, `.gnupg`, `.env*`, `id_*`, `*.pem`, `*secret*`, `*token*`, `*key*` on `/api/files` and `/api/file`.

### 2.3 SQLite, Transcript & Caching
- Read-only SQLite access (`SQLITE_OPEN_READONLY`) to `conversation_summaries.db` with `sqlite3_busy_timeout` on most queries (`lookup_conv_live_info`, `render_conversations_json`, `render_pinned_json`, `render_usage_json`, `resolve_conv_workspace_dir`, `render_overview_json`, `handle_thread_snapshot`).
- Reverse tail-scanning of `transcript.jsonl` (64KB window for live status/focus, 256KB for SSE stream, 512KB for thread snapshot) with `<USER_REQUEST>` XML stripping, user attachment extraction, and `tool_calls` name extraction.
- 3-second TTL static in-memory caches (`CSG_CACHE_TTL_MS = 3000`) for `pinned`, `conversations`, `projects`, `models`, `overview`, `diff`, and `thread/snapshot` (also keyed by transcript `st_mtime` and `st_size`), invalidated on any mutating HTTP request.

### 2.4 Core CSG1 Orchestrator, ConnectRPC & MCP
- Zero-heap-allocation CSG1 client/server orchestrator (`csg_orchestrator.c`), binary wire codec (`csg_orchestrator_proto.c`), and `csg_orch_adapter_bridge.c` bridging 24 Antigravity tools and provider-native tool translation.
- 20 core ConnectRPC handlers (`csg_orch_connectrpc.c`) + 287 FDP-schema-validated `LanguageServerService` handlers (`csg_orch_ls_batch1.c`), verified by `test_orch_connectrpc.c`.
- Native POSIX stdio JSON-RPC 2.0 MCP client (`csg_orch_mcp.c`), verified against live `holywisp-mcp` by `test_orch_mcp.c`.

---

## 3. Exact Bugs, Missing Features, Security & Perf Gaps

Summary counts: **P0 = 7**, **P1 = 9**, **P2 = 6** (22 total findings).

### P0 (Critical Security, Memory Safety, DoS)

1. **[P0-1] Zero authentication or session validation on all HTTP/SSE/ConnectRPC routes**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:4376-5642`
   - **Detail**: The daemon never validates session cookies, bearer tokens, or `X-CSG-CSRF` (despite advertising `X-CSG-CSRF` in `Access-Control-Allow-Headers` at L192/216). Any caller that supplies an allowed `Host` header (and omits `Origin`/`Sec-Fetch-Site`, or spoofs `Origin` from a non-browser client) can read all conversations/transcripts/files, upload files, inject prompts via `agy-agents`, or invoke privileged `holywisp-mcp` tools (`hw_deploy`, `hw_env_create`, etc.). Violates the zero-leak unauthenticated isolation requirement whenever `--bind` is non-loopback or a reverse proxy forwards unauthenticated requests.

2. **[P0-2] JSON-RPC stdio injection in `csg_mcp_client_call_tool` + URL/JSON injection and API key argv leak in `run_upstream_ai_completion`**
   - **Location**: `src/orchestrator/csg_orch_mcp.c:242-250`; `src/orchestrator/csg_orch_daemon.c:1915-1938`
   - **Detail**:
     - `csg_mcp_client_call_tool` formats `tool_name` and `arguments_json` directly into `"name":"%s","arguments":%s\n` without escaping `tool_name` or rejecting embedded `\n`/`\r`. A crafted `tool_name` or `arguments_json` from `POST /api/mcp/holywisp/call` or `POST /api/tools/call` can inject arbitrary JSON-RPC frames on the stdio pipe to `holywisp-mcp`.
     - `run_upstream_ai_completion` interpolates untrusted `model` directly into the Gemini URL `.../models/%s:generateContent` (only checking `strncmp(model, "gemini", 6) == 0`, allowing path/query/fragment injection) and into OpenAI JSON `"model":"%s"` without `json_escape_into` (only checking `strncmp(model, "gpt", 3) == 0`).
     - `run_upstream_ai_completion` passes `GEMINI_API_KEY` / `OPENAI_API_KEY` on `/usr/bin/curl` `argv` (`-H`, `hdr_auth`), exposing secrets in `/proc/<pid>/cmdline`.

3. **[P0-3] CLI option injection in `run_agy_agents_send`**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:1857-1879`
   - **Detail**: `run_agy_agents_send` passes `recipient` and `text` as positional arguments to `agy-agents send --json` without a `--` option separator. Inputs starting with `-` (e.g., `--from`, `--all`) are parsed as CLI flags by `agy-agents`.

4. **[P0-4] Unescaped tool names and raw unvalidated JSON array injection (`steps`) corrupting shared state**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:3554-3576`, `5138-5152`, `5252-5270`, `5388-5440`, `5619-5625`
   - **Detail**:
     - `mt` and `tname` are formatted directly into JSON `"%s"` without `json_escape_into` at L5253, L5268, and L5621.
     - `extract_json_array_str` (L3554-3576) counts `[` and `]` without tracking string quotes or escapes, and stores the raw untrusted slice into `g_orch_steps_json` / `g->steps_json`. It is then emitted verbatim as `"steps":%s` in `/api/subagents`, `/api/goals`, and `/api/thread/snapshot`, allowing any caller to permanently corrupt JSON output across all clients.

5. **[P0-5] Single-threaded blocking `accept()` loop with no socket timeouts (trivial Slowloris / head-of-line DoS)**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:4320-4368`, `1846-1950`, `2814-2854`
   - **Detail**: `cfd` has no `SO_RCVTIMEO` or `SO_SNDTIMEO`. A single client sending partial headers or a partial `Content-Length` body (up to 12 MB) blocks the entire daemon indefinitely. Furthermore, synchronous `fork()`/`waitpid()` calls (`git diff`, `git ls-files`, `agy-agents send`, `curl --max-time 20`, and 10s MCP stdio reads) stall all concurrent requests.

6. **[P0-6] Overly broad file read scope on `/api/file`, symlink/sensitive-file bypass on `/api/tools/call` `read_file`, and unrestricted `brain/` read on `/api/attachments`**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:3120-3142`, `3507-3511`, `5095-5118`, `5521-5546`
   - **Detail**:
     - `handle_api_file` allows reading any file under `/home/dev/` (not restricted to the conversation's workspace `repo_dir` or `/home/dev/src/`), exposing dotfiles like `.bash_history`, `.gitconfig`, `conversation_summaries.db`, and `antigravity_state.pbtxt`.
     - `POST /api/tools/call` `read_file` uses `safe_read_path_allowed()` which does NOT call `realpath()` (symlinks in `/tmp/` or `/home/dev/src/` escape to `/etc/` or `~/.ssh/`) and does NOT call `is_sensitive_file_path()` (`.env` and `*secret*` files in `/home/dev/src/` are readable).
     - `GET /api/attachments` serves any regular file under `/home/dev/.gemini/antigravity/brain/`, including raw `transcript_full.jsonl` of any conversation.

7. **[P0-7] Unchecked `snprintf` return accumulation (`pos += snprintf(...)`) causing buffer overflow / `size_t` underflow**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:3338-3355` (`render_diff_json`), `4045-4062` (`handle_thread_snapshot`), and ~25 other JSON renderers (`render_projects_json`, `render_conversations_json`, `render_pinned_json`, `render_models_json`, `render_skills_json`, `render_slash_commands_json`, `render_mentions_json`, `render_queue_json`, `render_files_json`, `render_overview_json`, `render_subagents_json`, `render_goals_json`, `render_schedules_json`).
   - **Detail**: `snprintf` returns the number of bytes that *would* have been written, not bytes written. In `render_diff_json` (L3338), the loop guard is `pos + 512u < cap`, yet `ehunks` can be up to 24,576 bytes. When `snprintf` truncates, `pos` advances past `cap`, causing `cap - pos` to underflow to near `SIZE_MAX` on the next call and overflow the static BSS buffer.

### P1 (High-Impact Bugs, Missing Features, Security & Cache Gaps)

8. **[P1-1] Naive `strstr`-based JSON parsing (`extract_json_str`) corrupts Unicode, mismatches nested keys, and drops transcript lines > 64KB**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:254-279`, `2454-2510`, `3912-4000`
   - **Detail**: `extract_json_str` uses `strstr(json, "\"key\"")`, which matches keys inside string values or nested objects (e.g., `"type"` or `"content"` inside `tool_calls`). It does not decode `\uXXXX` escapes (leaving literal `uXXXX`). Transcript lines longer than `raw_line` (64KB) are truncated mid-string, causing `*p == '"'` to fail and silently dropping the entire turn from both SSE and `/api/thread/snapshot`.

9. **[P1-2] Hardcoded user/account/paths/URLs and mock quota percentages**
   - **Location**: `src/orchestrator/csg_orch_daemon.c:529`, `571`, `912`, `1199`, `1281-1299`, `1340`, `1361-1384`, `2264`, `2612-2629`, `5585`
   - **Detail**:
     - `/home/dev/...` is hardcoded in ~20 places instead of deriving from `$HOME` or CLI flags.
     - Attachment URLs hardcode `https://cantseegravity.env.int.eli.gift/api/attachments?path=...` (L2264, L5585) instead of relative `/api/attachments?path=...`.
     - `render_usage_json` hardcodes `"account":"tickletickets@outlook.com"`, `"plan":"Ultra"`, and static fake quotas (`100, 100, 100, 94, 98`).
     - `render_pinned_json` hardcodes special-case sorting for `cc2d7e88-3b3b-467b-84ff-d5587c44944c` ("lil xan").
     - `render_preferences_json` hardcodes Christmas/Threads theme settings; `render_models_json` hardcodes 8 stock models.

10. **[P1-3] Messaging truncation (512B text, 125B protobuf), non-streaming `/api/messages/send` parity gap, and non-streaming upstream completion**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:1807-1829`, `4463-4560`, `4590-4636`
    - **Detail**:
      - User prompt `text` is capped at 512 bytes in both `/api/messages/stream` and `/api/messages/send`, silently truncating longer prompts.
      - `encode_pb_string_field` truncates every string to **125 bytes** before calling ConnectRPC `SendUserCascadeMessage` / `SendAgentMessage`.
      - `POST /api/messages/send` never invokes `agy-agents send` (unlike `/api/messages/stream`), so non-streaming sends never reach live Antigravity conversations.
      - `POST /api/messages/stream` does not handle bare `/goal` cancel, ignores attachments, caps upstream `curl` output at 4KB (`tool_res[4096]`), and emits the entire completion in one `delta` event instead of streaming chunks.

11. **[P1-4] One-shot SSE (`GET /api/conversations/stream`), 256KB tail gap, and missing `sqlite3_busy_timeout`**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:2338-2590`
    - **Detail**: `stream_conversation_sse` closes the connection immediately after one snapshot (`send_sse_end`) rather than holding a live tailing SSE stream. If `since_seq` falls > 256KB behind `fsize`, turns in the gap are silently skipped. The SQLite fallback at L2351 and L2531 omits `sqlite3_busy_timeout`, risking `SQLITE_BUSY` under concurrent writes.

12. **[P1-5] Permanent slot exhaustion in Goals/Schedules/Subagents + stubbed Schedules, Browser Viewer, and 18/24 AGY tools**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:484-498`, `2633-2675`, `3513-3550`, `4937-5087`, `5255-5262`, `5315-5505`
    - **Detail**:
      - Canceling goals (`g_goals`), canceling schedules (`g_schedules`), or killing subagents (`g_subagents`) never frees or compacts slots (`g_goals_len`, `g_schedules_len`, `g_subagent_len` monotonically increment to 32, after which every create permanently returns `429`).
      - All registries are volatile in-memory arrays (lost on restart); `g_schedules` never executes any timer/cron.
      - Browser Viewer (`/api/browser/*`) is metadata-only with no real CDP/screencast transport; `GET /api/browser/frame` and `GET /api/browser/stream` do not check `control_token`, and `GET /api/browser/stream` without `session_id` leaks the first active session to any caller.
      - `POST /api/tools/call` returns fake `{"ok":true,"dispatched":true}` stubs for 18 of the 24 Antigravity tools.

13. **[P1-6] Single-slot cache thrashing and snapshot cache staleness**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:3640-3775`, `3927-3940`
    - **Detail**: `g_cache_overview`, `g_cache_diff`, and `g_cache_snapshot` hold only 1 `conv_id` at a time, causing 100% cache misses when 2 tabs/conversations alternate. `g_cache_snapshot` only checks transcript `st_mtime`/`st_size` and ignores changes to SQLite, `annotations/`, `goals`, or `git diff` within the 3s TTL, and aliases `snap_out` as both scratch and cache buffer.

14. **[P1-7] Stored XSS vector via `image/svg+xml` upload + silent 12MB body truncation**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:2182`, `4342-4360`, `5521-5596`
    - **Detail**: `POST /api/attachments/upload` accepts arbitrary extensions including `.svg`, and `GET /api/attachments` serves `.svg` as `image/svg+xml` without `Content-Disposition: attachment` or `Content-Security-Policy: sandbox` (stored XSS if navigated directly). Requests with `Content-Length > 12MB` are silently truncated instead of returning `413 Payload Too Large`.

15. **[P1-8] ConnectRPC daemon integration gaps (`SeatManagementService` unwired, wrong streaming Content-Type, in-memory-only state)**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:4301-4303`, `5629-5640`; `src/orchestrator/csg_orch_connectrpc.c`; `src/orchestrator/csg_orch_ls_batch1.c`
    - **Detail**:
      - Daemon never registers `seat_delegate` and 404s on `/exa.seat_management_pb.SeatManagementService/*` (80 RPCs).
      - Daemon responds with `Content-Type: application/proto` even for server-streaming ConnectRPC methods (which require `application/connect+proto`).
      - `csg_ls_rpc_ctx_init(&ls_ctx, NULL, 0)` passes `NULL` accounts and `now_sec = 0`.
      - ConnectRPC handlers only query the single in-memory `orch_cli` instance rather than real SQLite/brain conversations, and the 287 Batch 1+2 handlers in `csg_orch_ls_batch1.c` are schema-validating counter stubs.

16. **[P1-9] Origin/Host allowlist mismatch and unenforced `X-CSG-CSRF` header**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:146-177`, `4406-4435`
    - **Detail**: `is_allowed_origin` omits `https://cantseegravity.env.int.eli.gift` (which `is_allowed_host` allows), while allowing any port on `http://127.0.0.1:<port>` / `http://localhost:<port>`. `X-CSG-CSRF` is advertised in CORS headers but never verified on mutating endpoints, leaving same-site simple `POST` requests without `Origin` unguarded.

### P2 (Performance, Robustness, Resource Footprint, Test Coverage)

17. **[P2-1] `gen_hex_token` ignores `/dev/urandom` short reads and has weak LCG fallback**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:83-102`
    - **Detail**: `(void)r;` discards the return value of `read()` on `/dev/urandom`, risking uninitialized stack bytes if a short read or error occurs. Fallback LCG uses `now_epoch_ms() ^ getpid()`.

18. **[P2-2] `parse_annotation_pbtxt` naive `strstr` matching and 4KB cap**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:519-568`
    - **Detail**: Matches `pinned:`, `title:`, `last_user_view_time:` anywhere in the first 4096 bytes (including inside quoted titles), and misses fields beyond byte 4096.

19. **[P2-3] `csg_orch_mcp.c` 1-byte `read()` loop, no auto-reconnect, 1KB request cap, no JSON-RPC ID matching**
    - **Location**: `src/orchestrator/csg_orch_mcp.c:34-58`, `241-278`
    - **Detail**: `read_line_timeout` performs `poll()` + 1-byte `read()` per character (~200,000 syscalls for a 100KB `tools/list`). No automatic restart if `holywisp-mcp` exits. `req[1024]` rejects tool calls with arguments > ~900 bytes. Responses do not match JSON-RPC `id`, so async notifications desync the stream.

20. **[P2-4] SQLite handle churn and N+1 filesystem scans in `render_conversations_json` and `render_pinned_json`**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:908-1125`, `1185-1335`
    - **Detail**: Opens/closes `conversation_summaries.db` on every cache miss (and up to 3 times per SSE request), runs correlated subqueries per row, opens up to 200 `.pbtxt` + 200 `transcript.jsonl` files synchronously per refresh, and `render_pinned_json` scans and reads every file in `annotations/` every 3 seconds.

21. **[P2-5] ~26 MB idle static BSS footprint and missing `TCP_NODELAY` on SSE sockets**
    - **Location**: `src/orchestrator/csg_orch_daemon.c:1989-1998`, `3910-3920`, `4290-4328`
    - **Detail**: Static buffers (`req_buf` 12MB, `att_bin` 8MB, `snap_out` 1.5MB, `turns` 2.2MB, `clean_turn_t` 1.8MB, etc.) consume ~26 MB BSS even when idle. `send_sse_chunk` makes 3 separate `send_all` calls per chunk without `TCP_NODELAY`, triggering Nagle/delayed-ACK stalls on SSE delivery.

22. **[P2-6] Narrow daemon test coverage and silent queue drop in `csg_orchestrator.c`**
    - **Location**: `src/orchestrator/test_orch_daemon.c:1-239`; `src/orchestrator/csg_orchestrator.c:612-625`, `1022-1028`
    - **Detail**: `test_orch_daemon.c` exercises only 9 of 53 routes (missing `/api/messages/*`, `/api/browser/*`, `/api/subagents/*`, `/api/schedules/*`, `/api/attachments/*`, `/api/stickers/*`, `/api/diff`, `/api/overview`, `/api/tools/*`, `/api/envs`, `/api/usage`, ConnectRPC over HTTP). `server_flush_queue` in `csg_orchestrator.c:612-625` silently drops frames on non-`WOULD_BLOCK` errors without incrementing a drop counter.

---

## 4. Concrete Fix & Integration Specs

### Spec 1: Auth, CSRF, and Input/Path Hardening (Fixes P0-1, P0-2, P0-3, P0-4, P0-6, P1-7, P1-9)
1. **Daemon Auth Gate**: Require a shared-secret HMAC or session token header (`X-CSG-Internal-Auth` from the Astro SSR/proxy tier, or validated `HttpOnly` session cookie) on every `/api/*` and ConnectRPC route except `/health` and `/api/stickers/*`. Return `401 Unauthorized` with `no-store` headers on failure.
2. **CSRF Verification**: Enforce `X-CSG-CSRF` double-submit or `Sec-Fetch-Site: same-origin` (and reject missing `Origin` + `Sec-Fetch-Site` on browser-facing mutating endpoints). Add `https://cantseegravity.env.int.eli.gift` to `is_allowed_origin`.
3. **MCP & Upstream Escaping**:
   - In `csg_orch_mcp.c:csg_mcp_client_call_tool`: validate `tool_name` against `^[A-Za-z0-9_.:-]+$`, validate `arguments_json` is single-line balanced JSON (reject `\r`, `\n`), and increase `req` buffer to 16KB.
   - In `run_upstream_ai_completion`: validate `model` against `^[A-Za-z0-9._-]+$`, JSON-escape `model`, and pass `curl` auth headers via a pipe (`-K -` or `--config /dev/fd/N`) instead of `argv`.
   - In `run_agy_agents_send`: insert `"--"` before `recipient` and `text`.
4. **File Read & Attachment Sandboxing**:
   - In `handle_api_file`: restrict `realpath` prefix to `repo_dir` (or `/home/dev/src/`), never `/home/dev/`.
   - In `POST /api/tools/call` `read_file`: call `realpath()` and `is_sensitive_file_path()` on the resolved path before `fopen()`.
   - In `GET /api/attachments`: restrict paths to `brain/<conv_id>/.user_uploaded/` or `brain/<conv_id>/*.{png,jpg,jpeg,webp,gif,pdf}`, and emit `Content-Disposition: attachment` + `Content-Security-Policy: sandbox` for `.svg` and unknown types.
   - Reject `Content-Length > sizeof(req_buf) - 1` with `413 Payload Too Large` before reading body.
5. **Safe JSON Builder & Validated `steps`**:
   - Replace all `pos += (size_t)snprintf(out + pos, cap - pos, ...)` with a checked `csg_strbuf_appendf(&sb, ...)` helper that clamps `pos` to `cap - 1` and sets an `overflow` flag (Fixes P0-7).
   - Validate `steps_raw` with a proper quote-aware JSON array parser before storing in `g_orch_steps_json` / `g->steps_json`, and `json_escape_into` every `tname`/`mt` output.

### Spec 2: Concurrency, Socket Timeouts & Live SSE (Fixes P0-5, P1-4, P2-5)
1. **Socket Timeouts & `TCP_NODELAY`**: Set `SO_RCVTIMEO = 5s`, `SO_SNDTIMEO = 10s`, and `TCP_NODELAY = 1` on every accepted `cfd`, and increase `listen()` backlog to 128.
2. **Non-Blocking / Worker Pool Concurrency**: Replace the single-threaded blocking `accept()` loop with a bounded `poll()` / worker-thread pool (e.g., 4-8 worker threads with per-thread scratch buffers or `pthread_mutex_t` around shared caches/registries, removing global `g_cors_origin`), so slow `git`/`curl`/`agy-agents`/MCP calls or slow clients cannot stall other requests.
3. **Persistent Live-Tailing SSE**: On `GET /api/conversations/stream?follow=1`, keep the socket open with `inotify` (or 250ms `stat` check on `transcript.jsonl`) and emit `event: turn` deltas + `: keepalive\n\n` heartbeats every 15s until client disconnect.

### Spec 3: Real JSON Parser, Transcript Integrity & Messaging Parity (Fixes P1-1, P1-3, P2-2)
1. **Tokenizing JSON Field Extractor**: Replace `strstr`-based `extract_json_str` with a single-pass top-level JSON scanner that respects object depth, string escapes, and `\uXXXX` -> UTF-8 decoding.
2. **Unbounded Transcript Line Handling**: Stream-parse `transcript.jsonl` lines up to 512KB (or skip/truncate only the oversized `tool_result` field rather than dropping the entire turn when a line exceeds 64KB).
3. **Messaging Parity**: Increase prompt `text` buffer to 32KB (matching `CSG_ORCH_TEXT_MAX` or larger), fix `encode_pb_string_field` to use protobuf varint length encoding (removing the 125-byte cap), wire `agy-agents send` into `POST /api/messages/send`, and handle bare `/goal` in `POST /api/messages/stream`.

### Spec 4: Persistent Registries, LRU Caching, Real Quotas & ConnectRPC Completion (Fixes P1-2, P1-5, P1-6, P1-8, P2-1, P2-3, P2-4, P2-6)
1. **Slot Reuse & Persistence**: Compact or reuse inactive slots in `g_goals`, `g_schedules`, and `g_subagents` (fixing permanent `429` exhaustion), and persist goals/schedules/queue to SQLite (`~/.cache/cantseegravity/orch_state.db`, mode `0600`).
2. **Multi-Slot LRU Cache & Persistent SQLite Handle**: Replace single-slot `g_cache_{overview,diff,snapshot}` with a 4-8 entry LRU cache; keep a single read-only `sqlite3 *` handle with `sqlite3_busy_timeout(db, 100)` and prepared statements; maintain an mtime-indexed cache for `annotations/*.pbtxt`.
3. **Remove Hardcoded Paths/URLs/Quotas**: Resolve `$HOME` at startup (overridable via `--home`), emit relative `/api/attachments?path=...` URLs, and back `/api/usage` with real `csg_account_store_t` data instead of hardcoded `tickletickets@outlook.com` / fake quotas.
4. **ConnectRPC & MCP Completion**:
   - Wire `csg_orch_rpc_set_seat_delegate` and route `/exa.seat_management_pb.SeatManagementService/*` in `csg_orch_daemon.c`.
   - Emit `Content-Type: application/connect+proto` for streaming ConnectRPC methods.
   - Buffer reads in `csg_orch_mcp.c` (4KB `read()` chunks instead of 1-byte `read()`), match JSON-RPC `id`, and auto-reconnect on child EOF/SIGPIPE.
   - Use `getrandom(2)` (or looped `/dev/urandom` read) in `gen_hex_token` and fail closed on entropy error.
5. **Expand `test_orch_daemon.c`**: Add automated tests covering auth/CSRF, `/api/messages/*`, `/api/diff`, `/api/overview`, `/api/attachments/*` (including `.svg` XSS check), `/api/goals` slot reuse, `/api/browser/*` token checks, ConnectRPC over HTTP, and `snprintf` truncation safety.
