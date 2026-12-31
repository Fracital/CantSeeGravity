#ifndef CSG_IDE_BYOK_ADAPTER_H
#define CSG_IDE_BYOK_ADAPTER_H

/*
 * Pure-C11 zero-heap VS Code Account and Universal BYOK Provider Adapter.
 *
 * Routes user-supplied API keys, user-supplied OAuth bearer tokens, and custom
 * base URLs across OpenAI-compatible (/v1/chat/completions), Anthropic
 * (/v1/messages), and Gemini (/v1beta/models/<model>:generateContent) wire
 * formats for VS Code, Cursor BYOK, Claude Code, and OpenCode.
 *
 * Security invariants:
 * 1. Legitimate user-supplied credentials only; fails closed on missing,
 *    disabled, malformed, or expired credentials.
 * 2. Zero heap allocations; all buffers are fixed-size and caller-owned.
 * 3. Volatile wiping (csg_byok_secure_zero) clears credential bytes on remove,
 *    update, or hub wipe.
 * 4. Rejects control characters / CRLF injection in URLs, headers, keys,
 *    model names, and identifiers.
 * 5. Enforces HTTPS for remote custom base URLs; plain HTTP is permitted only
 *    for loopback hosts (127.0.0.1, localhost, [::1]) unless explicitly opted
 *    in via allow_insecure_http.
 * 6. Diagnostic summaries and hook status lines never emit raw credentials.
 */

#include "core/csg_hook_bus.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_BYOK_MAX_PROFILES        16u
#define CSG_BYOK_MAX_HEADERS         16u
#define CSG_BYOK_ID_CAP              64u
#define CSG_BYOK_NAME_CAP            64u
#define CSG_BYOK_URL_CAP             256u
#define CSG_BYOK_FULL_URL_CAP        512u
#define CSG_BYOK_CRED_CAP            256u
#define CSG_BYOK_FP_CAP              24u
#define CSG_BYOK_MODEL_CAP           96u
#define CSG_BYOK_ORG_CAP             96u
#define CSG_BYOK_HDR_NAME_CAP        64u
#define CSG_BYOK_HDR_VAL_CAP         320u
#define CSG_BYOK_BODY_CAP            4096u
#define CSG_BYOK_ANTHROPIC_VERSION   "2023-06-01"

typedef enum csg_ide_client {
	CSG_IDE_CLIENT_VSCODE      = 0,
	CSG_IDE_CLIENT_CURSOR      = 1,
	CSG_IDE_CLIENT_CLAUDE_CODE = 2,
	CSG_IDE_CLIENT_OPENCODE    = 3,
	CSG_IDE_CLIENT_COUNT       = 4
} csg_ide_client_t;

typedef enum csg_byok_wire {
	CSG_BYOK_WIRE_OPENAI_COMPAT = 0,
	CSG_BYOK_WIRE_ANTHROPIC     = 1,
	CSG_BYOK_WIRE_GEMINI        = 2,
	CSG_BYOK_WIRE_COUNT         = 3
} csg_byok_wire_t;

typedef enum csg_byok_auth_kind {
	CSG_BYOK_AUTH_API_KEY      = 0,
	CSG_BYOK_AUTH_OAUTH_BEARER = 1
} csg_byok_auth_kind_t;

typedef enum csg_byok_err {
	CSG_BYOK_OK                  = 0,
	CSG_BYOK_ERR_INVALID_ARG     = -1,
	CSG_BYOK_ERR_NOT_FOUND       = -2,
	CSG_BYOK_ERR_FULL            = -3,
	CSG_BYOK_ERR_DISABLED        = -4,
	CSG_BYOK_ERR_EXPIRED         = -5,
	CSG_BYOK_ERR_EMPTY_CRED      = -6,
	CSG_BYOK_ERR_BAD_URL         = -7,
	CSG_BYOK_ERR_INSECURE_URL    = -8,
	CSG_BYOK_ERR_HEADER_INJECT   = -9,
	CSG_BYOK_ERR_OVERFLOW        = -10
} csg_byok_err_t;

typedef struct csg_byok_header {
	char name[CSG_BYOK_HDR_NAME_CAP];
	char value[CSG_BYOK_HDR_VAL_CAP];
} csg_byok_header_t;

typedef struct csg_byok_profile_spec {
	const char          *profile_id;
	const char          *display_name;
	csg_ide_client_t     client;
	csg_byok_wire_t      wire;
	csg_byok_auth_kind_t auth_kind;
	const char          *base_url;
	const char          *credential;
	const char          *default_model;
	const char          *org_or_tenant;
	int64_t              expires_at_sec;
	int32_t              priority;
	bool                 enabled;
	bool                 is_default;
	bool                 allow_insecure_http;
} csg_byok_profile_spec_t;

typedef struct csg_byok_profile {
	bool                 in_use;
	char                 profile_id[CSG_BYOK_ID_CAP];
	char                 display_name[CSG_BYOK_NAME_CAP];
	csg_ide_client_t     client;
	csg_byok_wire_t      wire;
	csg_byok_auth_kind_t auth_kind;
	char                 base_url[CSG_BYOK_URL_CAP];
	char                 credential[CSG_BYOK_CRED_CAP];
	char                 fingerprint[CSG_BYOK_FP_CAP];
	char                 default_model[CSG_BYOK_MODEL_CAP];
	char                 org_or_tenant[CSG_BYOK_ORG_CAP];
	int64_t              expires_at_sec;
	int32_t              priority;
	bool                 enabled;
	bool                 is_default;
	bool                 allow_insecure_http;
	uint64_t             use_count;
} csg_byok_profile_t;

typedef struct csg_byok_hub {
	csg_byok_profile_t profiles[CSG_BYOK_MAX_PROFILES];
	size_t             count;
	uint64_t           routed_count;
	uint64_t           blocked_count;
	bool               initialized;
} csg_byok_hub_t;

typedef struct csg_byok_request_in {
	const char      *profile_id;      /* optional; auto-selects by client if NULL/empty */
	csg_ide_client_t client;
	csg_byok_wire_t  wire_filter;     /* used only when has_wire_filter is true */
	bool             has_wire_filter;
	const char      *model_override;  /* optional; falls back to profile default_model */
	const char      *system_prompt;   /* optional */
	const char      *user_prompt;     /* optional; if non-NULL, builds JSON body */
	uint32_t         max_tokens;      /* 0 defaults to 4096 for Anthropic */
	bool             is_stream;
} csg_byok_request_in_t;

typedef struct csg_byok_built_request {
	char              profile_id[CSG_BYOK_ID_CAP];
	csg_ide_client_t  client;
	csg_byok_wire_t   wire;
	csg_byok_auth_kind_t auth_kind;
	char              url[CSG_BYOK_FULL_URL_CAP];
	char              model[CSG_BYOK_MODEL_CAP];
	csg_byok_header_t headers[CSG_BYOK_MAX_HEADERS];
	size_t            header_count;
	char              body[CSG_BYOK_BODY_CAP];
	size_t            body_len;
	char              fingerprint[CSG_BYOK_FP_CAP];
	bool              is_stream;
} csg_byok_built_request_t;

typedef struct csg_byok_hook_binding {
	csg_byok_hub_t *hub;
	int64_t         now_sec;
	uint32_t        wire_hook_id;
	uint32_t        rpc_hook_id;
} csg_byok_hook_binding_t;

/* Constant-time volatile memory wipe that the compiler cannot optimize away. */
void csg_byok_secure_zero(void *ptr, size_t len);

/* Human-readable names and parsers. */
const char *csg_ide_client_name(csg_ide_client_t client);
bool csg_ide_client_parse(const char *name, csg_ide_client_t *out);
const char *csg_byok_wire_name(csg_byok_wire_t wire);
bool csg_byok_wire_parse(const char *name, csg_byok_wire_t *out);

/* Validates a custom base URL. Enforces https:// unless loopback or opted in. */
csg_byok_err_t csg_byok_validate_base_url(
	const char *base_url,
	bool allow_insecure_http
);

/* Hub lifecycle. */
void csg_byok_hub_init(csg_byok_hub_t *hub);
void csg_byok_hub_wipe(csg_byok_hub_t *hub);
size_t csg_byok_profile_count(const csg_byok_hub_t *hub);

/* Profile management. */
csg_byok_err_t csg_byok_profile_upsert(
	csg_byok_hub_t *hub,
	const csg_byok_profile_spec_t *spec
);
csg_byok_err_t csg_byok_profile_remove(
	csg_byok_hub_t *hub,
	const char *profile_id
);
csg_byok_err_t csg_byok_profile_set_enabled(
	csg_byok_hub_t *hub,
	const char *profile_id,
	bool enabled
);
csg_byok_err_t csg_byok_profile_set_default(
	csg_byok_hub_t *hub,
	const char *profile_id
);
const csg_byok_profile_t *csg_byok_profile_find(
	const csg_byok_hub_t *hub,
	const char *profile_id
);

/* Selects the default or highest-priority active profile matching criteria. */
csg_byok_err_t csg_byok_profile_select(
	const csg_byok_hub_t *hub,
	csg_ide_client_t client,
	csg_byok_wire_t wire_filter,
	bool has_wire_filter,
	int64_t now_sec,
	const csg_byok_profile_t **out_profile
);

/* Formats a redacted single-line summary containing no raw credential bytes. */
csg_byok_err_t csg_byok_format_profile_summary(
	const csg_byok_profile_t *profile,
	char *out_buf,
	size_t out_cap
);

/* JSON string escaping and wire-specific request body builder (zero heap). */
csg_byok_err_t csg_byok_escape_json_string(
	const char *src,
	size_t src_len,
	char *out_buf,
	size_t out_cap,
	size_t *out_len
);

csg_byok_err_t csg_byok_build_body(
	csg_byok_wire_t wire,
	const char *model,
	const char *system_prompt,
	const char *user_prompt,
	bool is_stream,
	uint32_t max_tokens,
	char *out_buf,
	size_t out_cap,
	size_t *out_len
);

/* Builds endpoint URL, ordered HTTP headers, and optional JSON payload. */
csg_byok_err_t csg_byok_build_request(
	csg_byok_hub_t *hub,
	const csg_byok_request_in_t *req_in,
	int64_t now_sec,
	csg_byok_built_request_t *out_req
);

/* Case-sensitive header lookup on a built request. */
const char *csg_byok_header_find(
	const csg_byok_built_request_t *req,
	const char *name
);

/*
 * Integrates the BYOK hub with csg_hook_bus_t.
 * Registers handlers on CSG_HOOK_WIRE_HEADERS and CSG_HOOK_RPC_OUT.
 * Caller keeps `binding` alive until csg_byok_unregister_hooks() is called.
 */
int csg_byok_register_hooks(
	csg_byok_hook_binding_t *binding,
	csg_hook_bus_t *bus,
	int32_t priority
);

int csg_byok_unregister_hooks(
	csg_byok_hook_binding_t *binding,
	csg_hook_bus_t *bus
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_IDE_BYOK_ADAPTER_H */
