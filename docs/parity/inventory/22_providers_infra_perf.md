# Slice 22 Inventory: Providers, Adapter, Import, Infra, and Perf

Audit scope: `src/providers/`, `src/adapter/`, `src/import/`, `src/infra/`, `src/perf/`
Audit type: Read-only line-by-line audit (no source modifications)
Summary: 34 files, 8969 lines total | Findings: P0=5, P1=18, P2=10

---

## 1. Files & Line Counts

| Directory | File | Lines | Role |
|---|---|---:|---|
| `src/adapter/` | `csg_tool_adapter.h` | 179 | Generic tool IDs, binding structs, custom model registry, 24-tool Antigravity spec API |
| `src/adapter/` | `csg_tool_adapter.c` | 713 | 7-provider 1:1 tool/param translation tables, custom model classifier, 24-tool Agy table |
| `src/import/` | `csg_import.h` | 109 | Antigravity on-disk install path discovery and import report types |
| `src/import/` | `csg_import.c` | 440 | Importer for `antigravity_state.pbtxt`, `app_storage.json`, `window_state.json`, SQLite `conversation_summaries.db`, and transcript stats |
| `src/infra/` | `csg_devbox_bridge.c` | 249 | Standalone HTTP server bridging `/health`, `/api/mcp/holywisp/tools`, and `/api/mcp/holywisp/call` to `holywisp-mcp` |
| `src/infra/` | `csg_device_trust.h` | 111 | Device trust store, state machine (`PENDING`/`TRUSTED`/`REVOKED`), audit log, cookie formatting |
| `src/infra/` | `csg_device_trust.c` | 305 | Device enrollment, approval, token hashing, revocation, constant-time verify, JSON persistence |
| `src/infra/` | `csg_infra_rpc.h` | 63 | ConnectRPC v1 route table and dispatcher interfaces |
| `src/infra/` | `csg_infra_rpc.c` | 197 | Binary-search route lookup, 6 local protobuf3 handlers, delegate hook, 501 fallback |
| `src/infra/` | `csg_infra_rpc_routes.inc` | 503 | Generated sorted table of 498 ConnectRPC routes across 4 services |
| `src/infra/` | `csg_infra_runtime.h` | 166 | Dev prefs, custom schemes, plugin authorities, favicons, Mendel flags, LS lifecycle, host bridge |
| `src/infra/` | `csg_infra_runtime.c` | 366 | Implementation of runtime prefs, shell quoting, scheme privileges, Mendel JSON ingest, LS/bridge state |
| `src/infra/` | `csg_infra_ssh.h` | 74 | OpenSSH config parser and 10 `ssh:*` IPC state channel APIs |
| `src/infra/` | `csg_infra_ssh.c` | 193 | OpenSSH config parsing, host list, recent-host tracking, intent handoff, JSON state serializer |
| `src/infra/` | `test_device_trust.c` | 78 | Unit tests for device enroll/approve/verify/save/reload/revoke |
| `src/infra/` | `test_infra.c` | 182 | Unit tests for prefs, node wrapper, schemes, Mendel, LS, host bridge, SSH, and 498-route RPC table |
| `src/perf/` | `csg_perf_bench.c` | 309 | Startup, VDOM mount/patch, idle tick, snow vertex/puff, CRC32, UDP loopback, and VmRSS benchmark |
| `src/perf/` | `csg_perf_daemon.c` | 114 | Headless C11 UDP daemon speaking CSG1 protocol for end-to-end perf harness |
| `src/perf/` | `csg_perf_providers.c` | 62 | Separate TU benchmark for account store init and provider request header building |
| `src/providers/` | `csg_auth_connectrpc.h` | 114 | 27-route Auth/OAuth/Plugin-Auth/Model/Quota ConnectRPC protobuf3 server API |
| `src/providers/` | `csg_auth_connectrpc.c` | 725 | Unary protobuf3 ConnectRPC handlers for all 27 auth/OAuth/model/quota methods |
| `src/providers/` | `csg_cred_store.h` | 226 | Device-bound OAuth credential store, cookie formatter, URL/log redactors, trust-gated request builder |
| `src/providers/` | `csg_cred_store.c` | 628 | Implementation of volatile zeroing, constant-time compare, device-scoped slots, redactors, trust gate |
| `src/providers/` | `csg_harness.h` | 61 | OS/arch mapping, SHA-256, MD5, deterministic UUID, MiniMax session ID, Claude billing header, UA formatter |
| `src/providers/` | `csg_harness.c` | 400 | Pure C11 SHA-256 and MD5, platform defaults, deterministic IDs, first-party User-Agent formatters |
| `src/providers/` | `csg_oauth.h` | 70 | PKCE S256, RFC 3986 URL encoding, auth URL/device form/token exchange/refresh builders, system browser launcher |
| `src/providers/` | `csg_oauth.c` | 359 | Implementation of Base64URL, PKCE S256, OAuth URL/body builders, Linux/macOS browser fork/exec |
| `src/providers/` | `csg_provider.h` | 134 | 7-provider enum, OAuth/caching/TLS-H2 specs, header list, request context structs |
| `src/providers/` | `csg_provider_table.c` | 335 | Static verified specification table for Antigravity, Gemini CLI, AI Studio, Claude Code, MiniMax, OpenCode, Freebuff |
| `src/providers/` | `csg_request_builder.h` | 85 | Request builder, account-aware IDE/inference selector, local LS `/auth/mint` and ConnectRPC builders |
| `src/providers/` | `csg_request_builder.c` | 424 | Exact ordered header generation per provider, account-role enforcement, local LS request builders |
| `src/providers/` | `test_auth_connectrpc.c` | 313 | Unit tests for all 27 auth ConnectRPC handlers with protobuf3 field/wire-type checks |
| `src/providers/` | `test_cred_store.c` | 146 | Unit tests for device binding, expiry, refresh, revoke wipe, cookie formatting, redaction, trust gate |
| `src/providers/` | `test_providers_adapter.c` | 536 | Unit tests matching 7 `.headers.spec` files, PKCE S256 RFC 7636 vector, tool adapter, account rotation, custom models |

Totals by directory:
- `src/adapter/`: 2 files, 892 lines
- `src/import/`: 2 files, 549 lines
- `src/infra/`: 12 files, 2407 lines
- `src/perf/`: 3 files, 485 lines
- `src/providers/`: 15 files, 4636 lines
- **Grand Total**: **34 files, 8969 lines**

---

## 2. Implemented & Verified Capabilities

### 2.1 `src/providers/`
- **7-provider specification table** (`csg_provider_table.c`): Static zero-alloc specs for `antigravity`, `gemini-cli`, `ai-studio`, `claude-code`, `minimax-code`, `opencode`, and `freebuff` with endpoints, wire protocols, OAuth metadata, caching metadata, TLS/H2 fingerprint hints, and default account roles (`CSG_ROLE_PRIMARY` for Antigravity/Gemini CLI, `CSG_ROLE_ROTATION` for others).
- **Exact wire header builder** (`csg_request_builder.c`): Generates ordered, case-accurate HTTP headers matching `.headers.spec` fixtures for all 7 providers (verified by `test_providers_adapter.c`), including Claude Code OAuth vs API-key `anthropic-beta` sets and `x-anthropic-billing-header`, MiniMax EN/CN origins and Mavis headers, OpenCode OpenAI/Anthropic wire toggle, and local Antigravity `/auth/mint` (omitting `Origin`) and ConnectRPC headers.
- **Single-primary IDE / rotation inference policy** (`csg_build_request_for_account`): Enforces `CSG_ROLE_PRIMARY` for `CSG_REQ_PURPOSE_IDE` and delegates `CSG_REQ_PURPOSE_INFERENCE` to `csg_accounts_select_for_inference()` with 429 cooldown rotation.
- **Pure C11 crypto & deterministic harness** (`csg_harness.c`): Self-contained SHA-256 and MD5, deterministic UUIDv4-shaped session IDs, MiniMax 16-hex MD5 session IDs, OS/arch mapping (`stainless` and `go` conventions), and provider User-Agent formatters.
- **OAuth/PKCE request formatting** (`csg_oauth.c`): RFC 7636 S256 PKCE derivation (tested against RFC 7636 Appendix B vector), RFC 3986 percent-encoding, auth URL builder for loopback PKCE (Antigravity, Gemini CLI) and code-copy PKCE (Claude Code), device-code form builder (MiniMax), and token exchange/refresh body builders.
- **Device-bound credential store & sanitizers** (`csg_cred_store.c`): Zero-alloc 32-slot / 16-device store with volatile `csg_secure_zero()` wipe on revoke/overwrite, constant-time byte comparison (`csg_consttime_eq`), `__Host-` `Set-Cookie` formatter (`HttpOnly; Secure; SameSite=Strict|Lax`), URL secret detector/redactor, log-line redactor, and end-to-end trust-gated request builder (`csg_cred_build_trusted_provider_request`).
- **27 Auth/OAuth/Plugin/Model/Quota ConnectRPC handlers** (`csg_auth_connectrpc.c`): Zero-alloc unary protobuf3 dispatcher covering 27 `LanguageServerService` routes with wire-level tests in `test_auth_connectrpc.c`.

### 2.2 `src/adapter/`
- **Universal 7-provider tool adapter** (`csg_tool_adapter.c`): Maps 17 canonical generic tool IDs (`CSG_TOOL_READ_FILE` through `CSG_TOOL_END_TURN`) across all 7 providers with native tool names, parameter key renames, integer coercion/filtering, and required IDE extra param injection (e.g., Antigravity `WaitMsBeforeAsync` + `toolSummary`, Gemini CLI `expected_replacements`).
- **Custom model registry**: Zero-alloc registry (`CSG_IMPORT_MAX_MODELS = 32`) classifying imported `api_provider`/`model_name` entries into first-class `csg_provider_id_t` bindings.
- **24-tool Antigravity catalog**: Static declaration table (`k_agy_24_tools`) with tool names, categories, descriptions, and compact JSON parameter schemas.

### 2.3 `src/import/`
- **On-disk Antigravity discovery & import** (`csg_import.c`): Resolves `~/.gemini/antigravity/*` and `~/.config/Antigravity/*`, parses `antigravity_state.pbtxt` (onboarding, last model, custom models), `app_storage.json` (last login username, GCP TOS, hub bg, zoom, aux pane width), `window_state.json` (geometry/maximized/fullscreen), reads SQLite `conversation_summaries.db` read-only (total count + top N recent conversations), inspects `transcript.jsonl` byte/line counts, and optionally seeds the primary Google account and custom model quotas in `csg_account_store_t`.

### 2.4 `src/infra/`
- **Device trust state machine** (`csg_device_trust.c`): 32-device `PENDING -> TRUSTED -> REVOKED` lifecycle with 64-entry audit ring, `__Host-csg_device` `Set-Cookie` formatter, and JSON save/load storing hashes rather than raw tokens.
- **498-route ConnectRPC table & dispatcher** (`csg_infra_rpc.c`, `csg_infra_rpc_routes.inc`): Lexicographically sorted binary-search table covering 498 routes across `ApiServerService`, `IndexManagementService`, `LanguageServerService`, and `KnowledgeBaseService`, with 6 local protobuf3 encoders, delegate callback hook, and typed 501 responses.
- **Infra runtime primitives** (`csg_infra_runtime.c`): Developer preference storage (3 keys), insiders build detector, POSIX shell-quoting & `ELECTRON_RUN_AS_NODE=1` wrapper script generator, 4 custom URL scheme privilege descriptors, loopback plugin authority map, in-memory favicon store/handler, Mendel flag JSON ingester with developer override precedence, and LS/host-bridge state trackers with loopback + constant-time bearer auth check.
- **SSH remote state & config parser** (`csg_infra_ssh.c`): OpenSSH config parser (skips wildcard `Host *`/`?`), host listing, recent-host tracking, intent set/take, and JSON state formatting.
- **Standalone devbox MCP bridge** (`csg_devbox_bridge.c`): Single-threaded TCP HTTP server spawning `holywisp-mcp`, exposing `/health`, `/api/mcp/holywisp/tools`, and `/api/mcp/holywisp/call`, and rejecting `?token=` in request URLs.

### 2.5 `src/perf/`
- **Microbenchmark suite** (`csg_perf_bench.c`, `csg_perf_providers.c`): Measures UDP socket open, config/IDE init, accounts + provider header build, VDOM first mount and 5 incremental events, 100k idle ticks, snow layer default/max frames, CRC32 throughput, real OS UDP loopback handshake + 500x256B messages, struct sizes, and Linux `VmRSS`/`VmHWM`.
- **Headless perf UDP daemon** (`csg_perf_daemon.c`): Real OS UDP CSG1 server echoing turns with live `VmRSS` metrics and graceful `__QUIT__` / signal shutdown.

---

## 3. Exact Bugs, Missing Features, Security & Perf Gaps

### P0 (Critical Security & Functional Breakage)

- **[P0-1] Unauthenticated network-exposed MCP bridge + JSON injection**
  - Location: `src/infra/csg_devbox_bridge.c:103-172,178`
  - Detail: `main()` binds `0.0.0.0:3000` by default and serves `POST /api/mcp/holywisp/call` without any authentication or authorization check. `infra/csg_device_trust.h` is `#include`d at line 3 but never instantiated or called. Any reachable network client can invoke arbitrary `holywisp-mcp` tools (including deploy/infra tools). Also, `tool` and `mcp->server_name` are interpolated raw into JSON responses (`lines 136-143, 160-167`) without escaping, and `result_text` is spliced raw if it begins with `{` or `[`.

- **[P0-2] Predictable deterministic device-trust tokens + non-cryptographic hash**
  - Location: `src/infra/csg_device_trust.c:20-48,146-162`
  - Detail: `hash_token_hex()` uses a homemade 4x64-bit FNV/splitmix function (not SHA-256/HMAC-SHA256). Worse, `csg_trust_approve_device()` mints the secret `csgdt_*` cookie token by hashing only predictable/public values (`store->host`, `device_id`, `pubkey_hex`, `now_sec`, `challenge_nonce` starting at 1) with zero CSPRNG entropy (`getrandom`/`/dev/urandom`). Any attacker who knows `device_id`, `pubkey_hex`, and approximate approval time can forge the exact session cookie offline.

- **[P0-3] Hardcoded RFC 7636 example PKCE verifier and predictable OAuth `state`**
  - Location: `src/providers/csg_auth_connectrpc.c:631,664,704`
  - Detail: `StartMcpOAuthSignIn`, `StartPluginAuthSignIn`, and `SwitchLoginToAuthCode` all pass the static RFC 7636 Appendix B example string `"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"` as `code_verifier` and predictable strings (`srv`, `slot->account_id`, `"authcode"`) as `state`. This completely defeats PKCE interception protection and OAuth CSRF `state` validation.

- **[P0-4] Silent 255-byte truncation of tool parameters in universal tool adapter**
  - Location: `src/adapter/csg_tool_adapter.h:11-12`, `src/adapter/csg_tool_adapter.c:320-343,384-397`
  - Detail: `CSG_MAX_PARAM_VAL` is `256` bytes and `CSG_MAX_TOOL_PARAMS` is `12`. Both `csg_adapter_to_native_call()` and `csg_adapter_from_native_call()` copy parameter values via `snprintf(dst->value, sizeof(dst->value), "%s", src->value)` without checking truncation and silently `break` when `param_count >= 12`. Any real `write_file` `Content`, `edit_file` `Target`/`Replacement`, or long `run_command` `CommandLine` is silently corrupted at 255 bytes.

- **[P0-5] Non-cryptographic deterministic language server bootstrap token**
  - Location: `src/infra/csg_infra_runtime.c:285-298`
  - Detail: `csg_infra_ls_mint_bootstrap_token()` hashes `seed` with non-cryptographic FNV-1a and a multiply-by-131 loop into a 32-hex bootstrap token instead of generating CSPRNG bytes.

### P1 (High Severity Bugs, Security & Parity Gaps)

- **[P1-1] Silent 255-byte truncation of OAuth access and refresh tokens**
  - Location: `src/providers/csg_cred_store.h:36`, `src/providers/csg_cred_store.c:206-210,281-286`
  - Detail: `CSG_CRED_TOKEN_LEN` is `256u`. Real Google `ya29.*` access tokens, OIDC JWTs, and Anthropic OAuth tokens routinely exceed 255 bytes (300-2048 bytes). `csg_cred_put_token()` and `csg_cred_refresh_token()` silently truncate via `%.*s` instead of returning an error or providing a sufficient buffer (e.g., 2048-4096 bytes). Also `refresh_token` and `new_refresh_token` are not checked by `has_ctrl_or_space()`.

- **[P1-2] Split-brain device trust stores and re-trusting revoked devices**
  - Location: `src/providers/csg_cred_store.c:100-120,580-599`
  - Detail: `csg_cred_store_t` maintains its own in-memory 16-device array separate from `csg_device_trust_store_t` (32 devices, disk-persisted). `csg_cred_trust_device()` overwrites `slot->revoked = false` (line 117), allowing a revoked device to be silently re-trusted. In `csg_cred_build_trusted_provider_request()` (line 592), `(uint64_t)now_sec >= tdev->expires_at` rejects `expires_at == 0`, contradicting `csg_trust_verify_request()` (`csg_device_trust.c:191`) where `0` means no expiry. `csg_cred_store_t` also lacks encrypted/0600 persistence.

- **[P1-3] Unchecked `append_header()` failures and incomplete AI Studio URL**
  - Location: `src/providers/csg_request_builder.c:7-19,89-336`
  - Detail: `csg_build_request()` never checks the return value of `append_header()`. If an `Authorization` header (`Bearer <token>`) exceeds `CSG_MAX_HEADER_VALUE` (512 bytes) or header count hits 32, the header is silently omitted while `csg_build_request()` returns `0`. For `CSG_PROVIDER_AI_STUDIO` (line 131), `out->url` is built as `https://generativelanguage.googleapis.com/v1beta/models` without appending `/<model_id>:generateContent` or `/<model_id>:streamGenerateContent?alt=sse`.

- **[P1-4] `csg_build_request_for_account()` does not bind selected account credentials**
  - Location: `src/providers/csg_request_builder.c:344-379`
  - Detail: Selects the primary or rotated account and copies `account_id`/`account_email`/`account_role` into `out`, but forwards the caller's original `ctx` unmodified into `csg_build_request()`. Rotating to a backup account therefore does not swap the `Authorization` token to that account's token.

- **[P1-5] HTTP vs HTTPS scheme mismatch for local `language_server`**
  - Location: `src/providers/csg_request_builder.c:394,413` vs `src/infra/csg_infra_runtime.c:280`
  - Detail: `csg_build_antigravity_auth_mint_request()` and `csg_build_antigravity_connect_rpc_request()` hardcode `https://127.0.0.1:%u`, whereas `csg_infra_ls_start()` sets `rt->ls.base_url` to `http://127.0.0.1:%u`.

- **[P1-6] OAuth browser launcher zombie leak, URL bypass, and token encoding buffer limits**
  - Location: `src/providers/csg_oauth.c:100,115,213,275,334-358`
  - Detail: `csg_oauth_open_real_browser()` calls `fork()` without `waitpid()` or double-fork, leaking a zombie process on every login; Windows `ShellExecute` (promised in `csg_oauth.h:65`) returns `-1`; prefix check `http://127.0.0.1:` allows userinfo bypass (`http://127.0.0.1:@evil.com`). In `csg_oauth_build_token_exchange_body()` and `csg_oauth_build_refresh_body()`, `enc_code[256]` and `enc_refresh[384]` overflow on real URL-encoded OAuth codes/refresh tokens. `spec->oauth.audience` is not URL-encoded at line 115, and MiniMax CN region check at line 100 omits `"zh"` (handled in `csg_request_builder.c:232`).

- **[P1-7] Incomplete credential handling in `csg_auth_connectrpc.c`**
  - Location: `src/providers/csg_auth_connectrpc.c:525-549,571-591,630,663,674-696`
  - Detail: `SetGeminiApiKey` leaves the raw API key on the stack (`char key[256]`) without calling `csg_secure_zero()` and discards the key instead of storing it in `csg_cred_store_t`. `SignInPluginAuthProvider` ignores protobuf field `#3` (`secret`) completely. `SubmitLoginAuthCode` accepts any string with `strlen >= 4` without performing OAuth token exchange or activating the account. `StartMcpOAuthSignIn` and `StartPluginAuthSignIn` hardcode `CSG_PROVIDER_ANTIGRAVITY` and loopback port `29413` regardless of target server/plugin.

- **[P1-8] Antigravity tool binding table drifted from 24-tool native table**
  - Location: `src/adapter/csg_tool_adapter.c:130-149,555-698`
  - Detail: `k_bindings[CSG_PROVIDER_ANTIGRAVITY]` maps `CSG_TOOL_ASK_USER` to `"notify_user"` (while `k_agy_24_tools` defines `"ask_question"`), maps `grep_search`/`find_by_name`/`list_dir`/`read_url_content` which do not exist in `k_agy_24_tools`, and leaves `CSG_TOOL_WRITE_TODOS` with `native_name = "write_file"` (`supported = false`). Meanwhile 16 tools in `k_agy_24_tools` (swarm, subagents, schedule, workflow, `manage_task`, `call_mcp_tool`, `update_focus`, `update_steps`) have no `csg_generic_tool_id_t` mapping.

- **[P1-9] `parse_state_pbtxt()` line truncation and unclosed `custom_models:` block**
  - Location: `src/import/csg_import.c:164-230`
  - Detail: Lines longer than 511 bytes are truncated (`char line[512]`). `in_custom_model` is set to `true` on `custom_models:` (line 194) and NEVER reset to `false` when a closing `}` is encountered, so any subsequent top-level fields in `antigravity_state.pbtxt` are parsed inside the last `custom_models` entry or dropped.

- **[P1-10] Transcript path traversal and unsafe SQLite URI open in importer**
  - Location: `src/import/csg_import.c:232-262,360-370`
  - Detail: `inspect_transcript()` interpolates `chat->conversation_id` from SQLite directly into `%s/%s/.system_generated/logs/transcript.jsonl` without rejecting `..`, `/`, or `\` characters. `csg_import_run()` builds `file:%s?mode=ro&immutable=1` without URI-escaping `%`, `?`, `#`, or spaces in `paths->summaries_db`, and `immutable=1` can read inconsistent pages when live Antigravity has an active WAL file.

- **[P1-11] Unused `projects.json` and structure-blind JSON extraction in importer**
  - Location: `src/import/csg_import.c:60-147,279,300-440`
  - Detail: `csg_import_locate_default()` populates `paths->projects_json` (`~/.gemini/projects.json`), but `csg_import_run()` never reads or imports projects. `extract_json_string()`, `extract_json_bool()`, and `extract_json_number()` use raw `strstr()` over the full file, which can match key names inside arbitrary string values or nested objects and does not decode `\uXXXX` escapes.

- **[P1-12] Device trust file permission TOCTOU, JSON injection, lost nonce on reload, and audit off-by-one**
  - Location: `src/infra/csg_device_trust.c:67-73,222-305`
  - Detail: `csg_trust_save_file()` uses `fopen(path, "w")` and calls `chmod(path, 0600)` only after closing (TOCTOU window with default umask, e.g., `0644`), and writes `host`, `mcp_endpoint`, `sandbox_path`, `device_id`, `label`, `pubkey_hex` without JSON escaping. `csg_trust_load_file()` does not restore `challenge_nonce` (resets to `1` -> nonce reuse), `host`/`mcp_endpoint`/`sandbox_path`, or `audit[]`. In `record_audit()` (lines 67-73), when `audit_count` increments from 63 to 64, the `if (audit_count == 64 && idx == 63)` branch triggers immediately on the 64th entry and prematurely shifts `audit[0]` out.

- **[P1-13] Devbox bridge HTTP framing, missing zero-leak cache headers, and lost tool output**
  - Location: `src/infra/csg_devbox_bridge.c:72-100,159-167`
  - Detail: `handle_client()` performs a single `read()` (fails when HTTP headers and POST body arrive in separate TCP segments). `send_http()` ignores partial `write()` returns, does not guard `hlen >= sizeof(hdr)`, and omits required zero-leak headers (`Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `Vary: Cookie, Authorization`, `Surrogate-Control: no-store`, `CDN-Cache-Control: no-store`). In `/api/mcp/holywisp/call` (lines 163-167), any non-JSON `result_text` is silently discarded and replaced with `"result":"ok"`.

- **[P1-14] Protobuf wire corruption on buffer overflow and hardcoded Heartbeat timestamp**
  - Location: `src/infra/csg_infra_rpc.c:115-171`
  - Detail: In `GetMendelFlags`, `GetStatus`, and `Heartbeat`, `csg_pb_write_tag()` and `csg_pb_write_varint()` write the length-delimited header BEFORE checking `ew.pos + kw.pos <= ew.cap` or `w.pos + ew.pos <= w.cap`. On overflow, the payload bytes are skipped while the declared length remains in the wire stream, producing a malformed protobuf frame. `Heartbeat` (line 161) hardcodes timestamp `1798176000ULL` instead of `time(NULL)`.

- **[P1-15] ConnectRPC route implementation mismatch and unreachable `ApiServerService/GetStatus`**
  - Location: `src/infra/csg_infra_rpc.c:90-196`, `src/infra/csg_infra_rpc_routes.inc`
  - Detail: `csg_infra_rpc_routes.inc` flags 18+ routes with `local_implemented = true` (including `StartCascade`, `SendUserCascadeMessage`, `GetAllCascadeTrajectories`, `GetUserStatus`, `GetModelStatuses`, `RecordEvent`), but `csg_infra_rpc_dispatch()` only handles 6 routes locally and returns HTTP 501 unless a delegate is registered. Furthermore, `/exa.api_server_pb.ApiServerService/GetStatus` is handled at `csg_infra_rpc.c:137` but is missing from `k_infra_rpc_routes`, so `csg_infra_rpc_find()` returns `NULL` and 404s before reaching line 137.

- **[P1-16] Plugin authority SSRF bypass and Mendel override substring collision**
  - Location: `src/infra/csg_infra_runtime.c:125-128,247-262`
  - Detail: `csg_infra_register_plugin_authority()` validates `target_url` only by prefix `http://127.0.0.1:` or `http://localhost:`, which is bypassed by userinfo URLs such as `http://localhost:80@attacker.example/`. `csg_infra_mendel_get_bool()` searches `custom_flag_overrides` with `strstr(ov, flag_key)` without checking a leading delimiter (start-of-string or `,`), so `"disable_remoteBrowser=false"` falsely matches `"remoteBrowser"`.

- **[P1-17] OpenSSH multi-alias parsing bug and unescaped SSH state JSON**
  - Location: `src/infra/csg_infra_ssh.c:68-81,180-192`
  - Detail: `csg_ssh_parse_config()` treats `Host foo bar` as a single alias `"foo bar"` instead of splitting whitespace-separated aliases, and ignores `Include` directives. `csg_ssh_get_state_json()` writes `active_host` and `config_file` directly into JSON without escaping `"` or `\`.

- **[P1-18] Gaps in log-line secret redactor and URL safety validator**
  - Location: `src/providers/csg_cred_store.c:410-427,515-558`
  - Detail: `csg_cred_redact_log_line()` does not redact `csgdt_`, `__Host-csg_device=`, `x-goog-api-key:`, `Basic `, `ghp_`, or `gho_` tokens. `csg_cred_url_is_safe()` does not detect percent-encoded sensitive query keys (e.g., `%61ccess_token=`) or credentials embedded in URL userinfo (`https://user:pass@host/`).

### P2 (Medium/Low Bugs, Stubs, Perf & Hygiene Gaps)

- **[P2-1] Stale default Antigravity version and MiniMax seed truncation**
  - Location: `src/providers/csg_harness.c:216,287`
  - Detail: `csg_harness_detect_defaults()` hardcodes `agy_version = "2.42.0"` instead of current live `2.43.1`. `csg_harness_minimax_session_id()` silently truncates `seed` beyond 249 bytes in `char prefixed[256]`.

- **[P2-2] Undeclared framed API, hardcoded stubs, and unchecked varint reads in `csg_auth_connectrpc.c`**
  - Location: `src/providers/csg_auth_connectrpc.h:95`, `src/providers/csg_auth_connectrpc.c:382-485,622,655`
  - Detail: Header comment references `csg_auth_rpc_dispatch_framed()` which does not exist. `GetTokenBase`, `ListResourceProviders`, `ListAvailableModels` default IDs, and `GetUserStatus` (`pro=1`, `teams_tier=1`) return hardcoded constants. `csg_pb_read_varint()` return values are ignored at lines 622 and 655.

- **[P2-3] Missing CSPRNG PKCE/state generator and native OAuth HTTP client**
  - Location: `src/providers/csg_oauth.h`, `src/providers/csg_oauth.c`
  - Detail: Only URL/form builders exist; there is no C11 CSPRNG generator for `code_verifier`/`state`, no loopback callback listener, and no TLS HTTP client to execute token exchange/refresh.

- **[P2-4] Small fixed 1024-byte ConnectRPC response buffer**
  - Location: `src/infra/csg_infra_rpc.h:33`
  - Detail: `csg_infra_rpc_response_t.body[1024]` cannot hold real trajectory, model list, or file diff ConnectRPC payloads.

- **[P2-5] 256-byte favicon limit and in-memory-only LS/host-bridge stubs**
  - Location: `src/infra/csg_infra_runtime.c:152-163,273-350`
  - Detail: `csg_infra_store_favicon()` rejects favicons larger than 256 bytes (most real PNG/ICO icons are 512B-16KB) and appends duplicate tokens instead of upserting. `csg_infra_ls_start()` and `csg_infra_host_bridge_start()` only mutate struct fields without spawning a process or binding a socket.

- **[P2-6] SSH connect/stop are in-memory state mocks**
  - Location: `src/infra/csg_infra_ssh.c:127-155`
  - Detail: `csg_ssh_connect()` and `csg_ssh_stop_server()` emit synthetic progress callbacks and toggle booleans without spawning `ssh` or managing a remote server tunnel.

- **[P2-7] `csg_perf_daemon.c` defensive socket/snprintf checks and unused IDE state**
  - Location: `src/perf/csg_perf_daemon.c:49,54,75,91-97`
  - Detail: `select()` lacks an `fd < FD_SETSIZE` guard, `atoi(argv[1])` lacks port validation, `snprintf()` return value is not clamped to `sizeof(reply_buf) - 1` before `csg_transport_send()`, and `g_ide` is initialized but never ticked.

- **[P2-8] `csg_perf_bench.c` brittle node IDs, Linux-only RSS, and unchecked delivery count**
  - Location: `src/perf/csg_perf_bench.c:30-42,105-128,195-217`
  - Detail: Dispatches events to hardcoded VDOM node IDs (`13, 6, 7, 26, 27`); `read_vm_status_kib()` only reads `/proc/self/status`; UDP loopback test returns exit code `0` even if `delivered < msg_count`.

- **[P2-9] Stale header collision comment in `csg_perf_providers.c`**
  - Location: `src/perf/csg_perf_providers.c:1-3`
  - Detail: Comment claims `csg_header_t` collides between `net/csg_proto.h` and `providers/csg_provider.h`, though `csg_provider.h` already renamed its struct to `csg_http_header_t`.

- **[P2-10] Test temp file leak in `test_device_trust.c`**
  - Location: `src/infra/test_device_trust.c:47`
  - Detail: Writes `/tmp/csg_device_trust_test.json` and never unlinks it at exit.

---

## 4. Concrete Fix & Integration Specs

### 4.1 Cryptographic CSPRNG & Device Trust Hardening (Fixes P0-1, P0-2, P0-3, P0-5, P1-2, P1-12)
1. **Add shared CSPRNG helper** (`csg_random_bytes(uint8_t *out, size_t len)` using `getrandom()` on Linux, `arc4random_buf()` on macOS/BSD, `BCryptGenRandom()` on Windows; fail closed if unavailable).
2. **Fix `csg_device_trust.c`**:
   - Replace `hash_token_hex()` with SHA-256 (`csg_sha256` with domain separator + `device_id` salt) or HMAC-SHA256.
   - Generate `csgdt_<64-hex>` tokens in `csg_trust_approve_device()` from 32 CSPRNG bytes.
   - Save trust store atomically using `open(tmp_path, O_WRONLY | O_CREAT | O_TRUNC, 0600)` + `fsync()` + `rename()`, with proper JSON string escaping for all string fields, and persist `challenge_nonce`, `host`, `mcp_endpoint`, and `sandbox_path`.
   - Fix `record_audit()` off-by-one: check `if (store->audit_count >= CSG_TRUST_MAX_AUDIT)` BEFORE shifting and writing to `CSG_TRUST_MAX_AUDIT - 1u`.
3. **Fix `csg_devbox_bridge.c`**:
   - Default `bind_ip` to `127.0.0.1` (require explicit flag/env for non-loopback).
   - Wire `csg_device_trust_store_t` into `handle_client()`: require valid `__Host-csg_device` cookie (verified via `csg_trust_verify_request()`) on all `/api/mcp/*` routes; return `401` on failure.
   - Loop `read()` until `\r\n\r\n` + `Content-Length` bytes are received (with max body limit), loop `write()` for full transmission, emit all 6 required zero-leak cache headers, JSON-escape all output strings, and return non-JSON `result_text` as an escaped JSON string instead of `"ok"`.
4. **Fix `csg_infra_ls_mint_bootstrap_token()`**: Generate 16-32 CSPRNG bytes hex-encoded instead of hashing `seed`.
5. **Fix `csg_auth_connectrpc.c` PKCE/state**: Generate 32-byte CSPRNG Base64URL `code_verifier` and 16-byte CSPRNG hex `state` per login/MCP/plugin OAuth attempt; store `code_verifier` and `state` in the session slot for verification on callback/exchange.

### 4.2 Credential Store, OAuth & Request Builder Integration (Fixes P1-1, P1-3, P1-4, P1-5, P1-6, P1-7, P1-18, P2-1, P2-2, P2-3)
1. **Expand token buffers & unify trust**:
   - Increase `CSG_CRED_TOKEN_LEN` to `4096u` and `CSG_MAX_HEADER_VALUE` to `4096u`; return `CSG_CRED_ERR_INVALID_ARG` on overflow instead of truncating, and validate `refresh_token`/`new_refresh_token` with `has_ctrl_or_space()`.
   - Remove the duplicate `devices[]` array in `csg_cred_store_t` or make `csg_cred_store_t` reference `csg_device_trust_store_t` directly, disallow re-trusting `REVOKED` devices, and align `expires_at == 0` semantics.
   - Extend `csg_cred_redact_log_line()` with `csgdt_`, `__Host-csg_device=`, `x-goog-api-key:`, `Basic `, `ghp_`, `gho_`, and decode `%XX` + check URL userinfo in `csg_cred_url_is_safe()`.
2. **Fix `csg_request_builder.c`**:
   - Check every `append_header()` return value and fail `csg_build_request()` with `-1` if any header fails.
   - For `CSG_PROVIDER_AI_STUDIO`, build `%s/v1beta/models/%s:%s` using `ctx->model_id` and `is_stream ? "streamGenerateContent?alt=sse" : "generateContent"`.
   - Extend `csg_build_request_for_account()` to accept a `csg_cred_store_t *` + `device_id` (or token-lookup callback) so the rotated account's active token is bound into `Authorization` before calling `csg_build_request()`.
   - Make local `language_server` scheme configurable (`bool use_tls`) across both `csg_request_builder.c` and `csg_infra_runtime.c`.
   - Update `agy_version` in `csg_harness.c` to `"2.43.1"`.
3. **Fix `csg_oauth.c`**:
   - Double-fork (or install `SIGCHLD` reaper / `posix_spawn`) in `csg_oauth_open_real_browser()` to prevent zombie processes; validate URL host strictly (reject `@` userinfo and control chars); add Windows `ShellExecuteA` branch.
   - Increase `enc_code`/`enc_refresh` buffers to `2048`/`4096`, URL-encode `audience`, and accept `"zh"` for MiniMax CN region.
4. **Fix `csg_auth_connectrpc.c`**:
   - Call `csg_secure_zero(key, sizeof(key))` in `SetGeminiApiKey` and persist the key into `csg_cred_store_t` (same for `#3 secret` in `SignInPluginAuthProvider`).
   - Check `csg_pb_read_varint()` return values in `StartMcpOAuthSignIn` and `StartPluginAuthSignIn`, and route provider selection by plugin/MCP config rather than hardcoding `CSG_PROVIDER_ANTIGRAVITY`.

### 4.3 Universal Tool Adapter & Importer Fixes (Fixes P0-4, P1-8, P1-9, P1-10, P1-11)
1. **Fix `csg_tool_adapter.h/.c`**:
   - Replace fixed `char value[256]` with either a caller-owned arena/string-slice (`const char *value; size_t value_len;`) or a dedicated large payload arena buffer, and return an error code (`-2` overflow) instead of silently truncating values or dropping parameters beyond `CSG_MAX_TOOL_PARAMS`.
   - Reconcile `k_bindings[CSG_PROVIDER_ANTIGRAVITY]` with `k_agy_24_tools` (`CSG_TOOL_ASK_USER` -> `ask_question`, clear unsupported `write_todos` native name, and add generic IDs or pass-through bindings for swarm/subagent/schedule/workflow/UI tools).
2. **Fix `csg_import.c`**:
   - Track brace nesting depth in `parse_state_pbtxt()` so `}` closes `in_custom_model`, and stream lines dynamically instead of truncating at 511 bytes.
   - Validate `conversation_id` in `inspect_transcript()` (allow only `[A-Za-z0-9_-]`) to block path traversal.
   - Open `conversation_summaries.db` with `SQLITE_OPEN_READONLY` (without `immutable=1`, using `sqlite3_busy_timeout(db, 2000)`) so live WAL-mode reads stay consistent and arbitrary filesystem paths work without URI-escaping bugs.
   - Parse `paths->projects_json` into `csg_import_report_t` and replace `strstr()` JSON helpers with a proper tokenizing JSON parser.

### 4.4 Infra Runtime, RPC, SSH & Perf Fixes (Fixes P1-14, P1-15, P1-16, P1-17, P2-4..P2-10)
1. **Fix `csg_infra_rpc.c` & `csg_infra_rpc.h`**:
   - Check remaining capacity BEFORE writing protobuf tag/length headers (or use a helper `pb_write_submsg()` that checks `w->pos + tag_len + varint_len + payload_len <= w->cap`).
   - Use `time(NULL)` for `Heartbeat` timestamp.
   - Add `/exa.api_server_pb.ApiServerService/GetStatus` to `k_infra_rpc_routes` (preserving sorted order) or remove the dead branch; reconcile `local_implemented` flags with actual local vs delegated handlers; expand `csg_infra_rpc_response_t` to support caller-provided response buffers (>1024B).
2. **Fix `csg_infra_runtime.c` & `csg_infra_ssh.c`**:
   - Parse `target_url` host/port strictly in `csg_infra_register_plugin_authority()` (reject `@`, validate numeric port after `127.0.0.1:`/`localhost:`).
   - Tokenize `custom_flag_overrides` by `,` in `csg_infra_mendel_get_bool()` to require exact key matches.
   - Increase favicon capacity (e.g., 16KB or arena-backed) and upsert by token.
   - Split multi-alias `Host a b` lines in `csg_ssh_parse_config()` and JSON-escape `csg_ssh_get_state_json()`.
3. **Fix `src/perf/` & tests**:
   - In `csg_perf_daemon.c`: guard `fd < FD_SETSIZE` (or use `poll()`), validate port `0..65535`, clamp `rlen` to `sizeof(reply_buf) - 1`, and tick `g_ide`.
   - In `csg_perf_bench.c`: fail non-zero if `delivered < msg_count`, and add `#ifdef __APPLE__` `mach_task_basic_info` fallback for RSS.
   - Unlink `/tmp/csg_device_trust_test.json` at the end of `test_device_trust.c`.
