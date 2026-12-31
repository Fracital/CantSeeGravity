#ifndef CSG_PROVIDER_H
#define CSG_PROVIDER_H

#include "accounts/csg_accounts.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define CSG_MAX_HEADERS 32
#define CSG_MAX_HEADER_NAME 64
#define CSG_MAX_HEADER_VALUE 512

typedef enum csg_provider_id {
    CSG_PROVIDER_ANTIGRAVITY = 0,
    CSG_PROVIDER_GEMINI_CLI,
    CSG_PROVIDER_AI_STUDIO,
    CSG_PROVIDER_CLAUDE_CODE,
    CSG_PROVIDER_MINIMAX_CODE,
    CSG_PROVIDER_OPENCODE,
    CSG_PROVIDER_FREEBUFF,
    CSG_PROVIDER_ANTHROPIC,
    CSG_PROVIDER_OPENAI,
    CSG_PROVIDER_OPENROUTER,
    CSG_PROVIDER_CUSTOM_OPENAI,
    CSG_PROVIDER_COUNT
} csg_provider_id_t;

typedef enum csg_oauth_flow_kind {
    CSG_OAUTH_LOOPBACK_PKCE = 0,
    CSG_OAUTH_CODE_COPY_PKCE,
    CSG_OAUTH_DEVICE_CODE_PKCE,
    CSG_OAUTH_API_KEY_OR_BEARER
} csg_oauth_flow_kind_t;

typedef enum csg_auth_mode {
    CSG_AUTH_AUTO = 0,
    CSG_AUTH_OAUTH,
    CSG_AUTH_API_KEY
} csg_auth_mode_t;

typedef enum csg_protocol_wire {
    CSG_WIRE_GOOGLE_CLOUD_CODE = 0,
    CSG_WIRE_GOOGLE_GENAI,
    CSG_WIRE_ANTHROPIC_MESSAGES,
    CSG_WIRE_OPENAI_CHAT
} csg_protocol_wire_t;

typedef struct csg_oauth_spec {
    csg_oauth_flow_kind_t flow_kind;
    const char *auth_url;
    const char *token_url;
    const char *revoke_url;
    const char *userinfo_url;
    const char *client_id;
    const char *redirect_uri_template;
    const char *scopes;
    const char *audience;
    const char *pkce_method;
    const char *response_type;
    const char *access_type;
    const char *prompt;
    const char *grant_type_exchange;
    const char *grant_type_refresh;
    bool browser_real_required;
} csg_oauth_spec_t;

typedef struct csg_caching_spec {
    bool supports_etag;
    bool supports_if_none_match;
    const char *default_cache_control;
    uint32_t prompt_cache_max_breakpoints;
    const char *prompt_cache_type;
    const char *client_cache_key_header;
} csg_caching_spec_t;

typedef struct csg_tls_h2_fingerprint {
    const char *alpn;
    const char *min_tls;
    const char *h2_pseudo_order;
    const char *client_runtime;
    const char *tls_ciphers;
    const char *tls_curves;
    const char *h2_settings;
    uint32_t h2_window_update;
    const char *header_order;
} csg_tls_h2_fingerprint_t;

typedef struct csg_provider_spec {
    csg_provider_id_t id;
    const char *slug;
    const char *display_name;
    const char *default_base_url;
    const char *messages_path;
    csg_protocol_wire_t default_wire;
    csg_oauth_spec_t oauth;
    csg_caching_spec_t caching;
    csg_tls_h2_fingerprint_t fingerprint;
    csg_account_role_t default_account_role;
    bool ide_primary_only;
    const char *artifact_source;
} csg_provider_spec_t;

typedef struct csg_http_header {
    char name[CSG_MAX_HEADER_NAME];
    char value[CSG_MAX_HEADER_VALUE];
} csg_http_header_t;

typedef struct csg_header_list {
    csg_http_header_t items[CSG_MAX_HEADERS];
    size_t count;
} csg_header_list_t;

typedef struct csg_request_ctx {
    const char *access_token;
    const char *api_key;
    csg_auth_mode_t auth_mode;
    csg_protocol_wire_t wire_override;
    bool has_wire_override;
    bool is_stream;
    const char *conversation_id;
    const char *session_id;
    const char *request_id;
    const char *turn_id;
    const char *turn_phase;
    const char *cli_version;
    const char *model_id;
    const char *region;
    const char *os_name;
    const char *arch_name;
    const char *node_version;
    const char *surface;
    int32_t timezone_offset_sec;
    bool has_timezone_offset;
    const char *if_none_match;
    const char *cache_control;
    const char *base_url_override;
} csg_request_ctx_t;

typedef enum csg_provider_error_kind {
    CSG_PROV_ERR_NONE = 0,
    CSG_PROV_ERR_AUTH_EXPIRED,
    CSG_PROV_ERR_SUSPENDED,
    CSG_PROV_ERR_RATE_LIMITED,
    CSG_PROV_ERR_QUOTA_EXHAUSTED,
    CSG_PROV_ERR_OTHER
} csg_provider_error_kind_t;

typedef struct csg_sse_parse_result {
    size_t text_len;
    size_t chunk_count;
    bool saw_done;
    bool truncated;
    bool has_error;
    csg_provider_error_kind_t error_kind;
    char finish_reason[32];
    char error_message[256];
} csg_sse_parse_result_t;

const csg_provider_spec_t *csg_provider_get(csg_provider_id_t id);
const csg_provider_spec_t *csg_provider_find_by_slug(const char *slug);
size_t csg_provider_count(void);
csg_provider_error_kind_t csg_classify_provider_http_error(
    csg_provider_id_t provider,
    int http_status,
    const char *body
);
const char *csg_provider_error_kind_name(csg_provider_error_kind_t kind);
int csg_parse_freebuff_json_response(
    const char *json,
    size_t json_len,
    char *out_text,
    size_t out_text_cap,
    csg_sse_parse_result_t *out_result
);
int csg_parse_freebuff_sse_response(
    const char *sse,
    size_t sse_len,
    char *out_text,
    size_t out_text_cap,
    csg_sse_parse_result_t *out_result
);

#endif
