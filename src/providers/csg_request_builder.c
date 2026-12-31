#include "providers/csg_request_builder.h"
#include "providers/csg_harness.h"

#include <stdio.h>
#include <string.h>

static int append_header(csg_header_list_t *list, const char *name, const char *value) {
    if (!list || !name || !name[0] || !value || list->count >= CSG_MAX_HEADERS) {
        return -1;
    }
    csg_http_header_t *slot = &list->items[list->count];
    int n1 = snprintf(slot->name, sizeof(slot->name), "%s", name);
    int n2 = snprintf(slot->value, sizeof(slot->value), "%s", value);
    if (n1 < 0 || (size_t)n1 >= sizeof(slot->name) || n2 < 0 || (size_t)n2 >= sizeof(slot->value)) {
        return -1;
    }
    list->count += 1;
    return 0;
}

static bool has_nonempty(const char *s) {
    return s != NULL && s[0] != '\0';
}

static bool starts_with(const char *s, const char *prefix) {
    if (!s || !prefix) {
        return false;
    }
    size_t plen = strlen(prefix);
    return strncmp(s, prefix, plen) == 0;
}

static bool is_valid_mavis_turn_phase(const char *phase) {
    if (!has_nonempty(phase)) {
        return false;
    }
    return strcmp(phase, "initial") == 0 ||
           strcmp(phase, "iteration") == 0 ||
           strcmp(phase, "compaction") == 0;
}

static void append_optional_http_cache_headers(
    csg_header_list_t *headers,
    const csg_provider_spec_t *spec,
    const csg_request_ctx_t *ctx
) {
    if (!ctx || !spec) {
        return;
    }
    if (spec->caching.supports_if_none_match && has_nonempty(ctx->if_none_match)) {
        append_header(headers, "If-None-Match", ctx->if_none_match);
    }
    if (has_nonempty(ctx->cache_control)) {
        append_header(headers, "Cache-Control", ctx->cache_control);
    }
}

int csg_build_request(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    csg_built_request_t *out
) {
    const csg_provider_spec_t *spec = csg_provider_get(provider);
    if (!spec || !out) {
        return -1;
    }

    memset(out, 0, sizeof(*out));
    out->provider = provider;

    csg_harness_env_t env;
    csg_harness_detect_defaults(&env);

    bool is_stream = ctx ? ctx->is_stream : false;
    const char *access_token = (ctx && has_nonempty(ctx->access_token)) ? ctx->access_token : "";
    const char *api_key = (ctx && has_nonempty(ctx->api_key)) ? ctx->api_key : "";
    const char *node_ver = (ctx && has_nonempty(ctx->node_version)) ? ctx->node_version : env.node_version;
    const char *node_ver_bare = (node_ver[0] == 'v') ? (node_ver + 1) : node_ver;

    char ua[256];
    char val[CSG_MAX_HEADER_VALUE];

    switch (provider) {
        case CSG_PROVIDER_ANTIGRAVITY: {
            snprintf(
                out->url,
                sizeof(out->url),
                "%s%s",
                spec->default_base_url,
                is_stream ? "/v1internal:streamGenerateContent?alt=sse" : "/v1internal:generateContent"
            );
            csg_harness_format_user_agent(provider, ctx, ua, sizeof(ua));
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "User-Agent", ua);
            if (has_nonempty(access_token)) {
                out->is_oauth = true;
                /* Unified consumer OAuth tokens on Antigravity 2.41+ require this header
                   or daily-cloudcode-pa.googleapis.com returns HTTP 403 (accountProxy.js:16275). */
                append_header(&out->headers, "X-Aicode-Account-Track", "consumer");
                snprintf(val, sizeof(val), "Bearer %s", access_token);
                append_header(&out->headers, "Authorization", val);
            }
            append_header(&out->headers, "Accept-Encoding", "gzip");
            append_optional_http_cache_headers(&out->headers, spec, ctx);
            return 0;
        }

        case CSG_PROVIDER_GEMINI_CLI: {
            snprintf(
                out->url,
                sizeof(out->url),
                "%s%s",
                spec->default_base_url,
                is_stream ? "/v1internal:streamGenerateContent?alt=sse" : "/v1internal:generateContent"
            );
            csg_harness_format_user_agent(provider, ctx, ua, sizeof(ua));
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "User-Agent", ua);
            snprintf(val, sizeof(val), "gl-node/%s", node_ver_bare);
            append_header(&out->headers, "x-goog-api-client", val);
            if (has_nonempty(access_token)) {
                out->is_oauth = true;
                snprintf(val, sizeof(val), "Bearer %s", access_token);
                append_header(&out->headers, "Authorization", val);
            } else if (has_nonempty(api_key)) {
                append_header(&out->headers, "x-goog-api-key", api_key);
            }
            append_optional_http_cache_headers(&out->headers, spec, ctx);
            return 0;
        }

        case CSG_PROVIDER_AI_STUDIO: {
            snprintf(out->url, sizeof(out->url), "%s%s", spec->default_base_url, spec->messages_path);
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            snprintf(val, sizeof(val), "google-genai-sdk/1.0.0 gl-node/%s", node_ver_bare);
            append_header(&out->headers, "x-goog-api-client", val);
            if (has_nonempty(api_key)) {
                append_header(&out->headers, "x-goog-api-key", api_key);
            } else if (has_nonempty(access_token)) {
                out->is_oauth = true;
                snprintf(val, sizeof(val), "Bearer %s", access_token);
                append_header(&out->headers, "Authorization", val);
            }
            append_optional_http_cache_headers(&out->headers, spec, ctx);
            return 0;
        }

        case CSG_PROVIDER_CLAUDE_CODE: {
            snprintf(out->url, sizeof(out->url), "%s%s", spec->default_base_url, spec->messages_path);
            const char *ver = (ctx && has_nonempty(ctx->cli_version)) ? ctx->cli_version : env.claude_version;
            bool is_oauth = false;
            if (has_nonempty(access_token)) {
                if (starts_with(access_token, "sk-ant-oat") ||
                    (ctx && ctx->auth_mode == CSG_AUTH_OAUTH)) {
                    is_oauth = true;
                }
            }
            out->is_oauth = is_oauth;

            if (ctx && has_nonempty(ctx->session_id)) {
                snprintf(out->session_id, sizeof(out->session_id), "%s", ctx->session_id);
            } else {
                char seed[256];
                snprintf(
                    seed,
                    sizeof(seed),
                    "claude-code:%s",
                    (ctx && has_nonempty(ctx->conversation_id)) ? ctx->conversation_id : "default"
                );
                csg_harness_deterministic_uuid(seed, out->session_id);
            }

            csg_harness_format_user_agent(provider, ctx, ua, sizeof(ua));
            const char *os_stainless = csg_harness_map_stainless_os(ctx ? ctx->os_name : env.os_stainless);
            const char *arch_stainless = csg_harness_map_stainless_arch(ctx ? ctx->arch_name : env.arch_node);

            /* Exact wire header order and lowercase casing matching Claude Code SDK + toolCompat.js */
            append_header(&out->headers, "accept", "application/json");
            append_header(&out->headers, "content-type", "application/json");
            append_header(&out->headers, "anthropic-version", "2023-06-01");
            append_header(&out->headers, "anthropic-dangerous-direct-browser-access", "true");
            append_header(&out->headers, "user-agent", ua);
            append_header(&out->headers, "x-app", "cli");
            append_header(&out->headers, "x-claude-code-session-id", out->session_id);
            append_header(&out->headers, "x-stainless-lang", "js");
            append_header(&out->headers, "x-stainless-package-version", "0.128.0");
            append_header(&out->headers, "x-stainless-os", os_stainless);
            append_header(&out->headers, "x-stainless-arch", arch_stainless);
            append_header(&out->headers, "x-stainless-runtime", "node");
            append_header(&out->headers, "x-stainless-runtime-version", node_ver);
            append_header(&out->headers, "x-stainless-retry-count", "0");
            append_header(&out->headers, "x-stainless-timeout", "600");
            if (is_stream) {
                append_header(&out->headers, "x-stainless-helper-method", "stream");
            }
            if (is_oauth) {
                snprintf(val, sizeof(val), "Bearer %s", access_token);
                append_header(&out->headers, "authorization", val);
                append_header(
                    &out->headers,
                    "anthropic-beta",
                    "claude-code-20250219,oauth-2025-04-20,interleaved-thinking-2025-05-14,effort-2025-11-24,prompt-caching-scope-2026-01-05"
                );
                csg_harness_format_claude_billing_header(
                    ver,
                    "cli",
                    out->billing_system_block,
                    sizeof(out->billing_system_block)
                );
            } else if (has_nonempty(api_key) || has_nonempty(access_token)) {
                append_header(&out->headers, "x-api-key", has_nonempty(api_key) ? api_key : access_token);
                append_header(
                    &out->headers,
                    "anthropic-beta",
                    "interleaved-thinking-2025-05-14,effort-2025-11-24,prompt-caching-scope-2026-01-05"
                );
            }
            return 0;
        }

        case CSG_PROVIDER_MINIMAX_CODE: {
            bool is_cn = (ctx && has_nonempty(ctx->region) &&
                          (strcmp(ctx->region, "cn") == 0 ||
                           strcmp(ctx->region, "china") == 0 ||
                           strcmp(ctx->region, "zh") == 0));
            const char *origin = is_cn ? "https://agent.minimaxi.com" : "https://agent.minimax.io";
            snprintf(out->url, sizeof(out->url), "%s%s", origin, spec->messages_path);

            if (ctx && has_nonempty(ctx->session_id) && strlen(ctx->session_id) == 16u) {
                snprintf(out->session_id, sizeof(out->session_id), "%s", ctx->session_id);
            } else {
                const char *seed = (ctx && has_nonempty(ctx->conversation_id)) ? ctx->conversation_id : "default";
                csg_harness_minimax_session_id(seed, out->session_id);
            }

            if (ctx && has_nonempty(ctx->turn_id)) {
                snprintf(out->turn_id, sizeof(out->turn_id), "%s", ctx->turn_id);
            } else {
                char tseed[128];
                snprintf(tseed, sizeof(tseed), "mavis-turn:%s", out->session_id);
                csg_harness_deterministic_uuid(tseed, out->turn_id);
            }

            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "User-Agent", "MiniMaxAgent");

            if (has_nonempty(access_token)) {
                out->is_oauth = true;
                snprintf(val, sizeof(val), "Bearer %s", access_token);
                append_header(&out->headers, "Authorization", val);
                append_header(&out->headers, "x-api-key", "sk-xxx");
                append_header(&out->headers, "anthropic-version", "2023-06-01");
                append_header(&out->headers, "X-Mavis-Session-Id", out->session_id);
                append_header(&out->headers, "X-Mavis-Agent-Id", "main");
                int32_t tz = (ctx && ctx->has_timezone_offset) ? ctx->timezone_offset_sec : 0;
                snprintf(val, sizeof(val), "%d", (int)tz);
                append_header(&out->headers, "X-Mavis-Timezone-Offset", val);
                append_header(&out->headers, "X-Mavis-Turn-Id", out->turn_id);
                if (ctx && is_valid_mavis_turn_phase(ctx->turn_phase)) {
                    append_header(&out->headers, "X-Mavis-Turn-Phase", ctx->turn_phase);
                }
            } else if (has_nonempty(api_key)) {
                snprintf(val, sizeof(val), "Bearer %s", api_key);
                append_header(&out->headers, "Authorization", val);
            }
            return 0;
        }

        case CSG_PROVIDER_OPENCODE: {
            csg_protocol_wire_t wire = (ctx && ctx->has_wire_override) ? ctx->wire_override : spec->default_wire;
            snprintf(
                out->url,
                sizeof(out->url),
                "%s%s",
                spec->default_base_url,
                (wire == CSG_WIRE_ANTHROPIC_MESSAGES) ? "/inference/anthropic/v1/messages" : spec->messages_path
            );

            if (ctx && has_nonempty(ctx->session_id)) {
                snprintf(out->session_id, sizeof(out->session_id), "%s", ctx->session_id);
            } else if (ctx && has_nonempty(ctx->conversation_id)) {
                snprintf(out->session_id, sizeof(out->session_id), "%s", ctx->conversation_id);
            } else {
                csg_harness_deterministic_uuid("opencode:default", out->session_id);
            }

            char req_id[64];
            if (ctx && has_nonempty(ctx->request_id)) {
                snprintf(req_id, sizeof(req_id), "%s", ctx->request_id);
            } else {
                char rseed[128];
                snprintf(rseed, sizeof(rseed), "opencode-req:%s", out->session_id);
                csg_harness_deterministic_uuid(rseed, req_id);
            }

            const char *token = has_nonempty(api_key) ? api_key : (has_nonempty(access_token) ? access_token : "public");
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "User-Agent", "opencode/1.0");
            append_header(&out->headers, "x-opencode-client", "desktop");
            append_header(&out->headers, "x-opencode-session", out->session_id);
            append_header(&out->headers, "x-opencode-request", req_id);
            if (wire == CSG_WIRE_ANTHROPIC_MESSAGES) {
                append_header(&out->headers, "x-api-key", token);
                append_header(&out->headers, "anthropic-version", "2023-06-01");
            } else {
                snprintf(val, sizeof(val), "Bearer %s", token);
                append_header(&out->headers, "Authorization", val);
            }
            return 0;
        }

        case CSG_PROVIDER_FREEBUFF: {
            snprintf(out->url, sizeof(out->url), "%s%s", spec->default_base_url, spec->messages_path);
            const char *token = has_nonempty(api_key) ? api_key : access_token;
            if (!has_nonempty(api_key) && has_nonempty(access_token)) {
                out->is_oauth = true;
            }
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "User-Agent", "freebuff/1.0");
            if (has_nonempty(token)) {
                snprintf(val, sizeof(val), "Bearer %s", token);
                append_header(&out->headers, "Authorization", val);
            }
            return 0;
        }

        case CSG_PROVIDER_ANTHROPIC: {
            const char *base = spec->default_base_url;
            if (ctx && has_nonempty(ctx->base_url_override)) {
                const char *ov = ctx->base_url_override;
                if (strncmp(ov, "https://", 8u) != 0 && strncmp(ov, "http://", 7u) != 0) {
                    return -1;
                }
                for (size_t i = 0u; ov[i] != '\0'; ++i) {
                    if ((unsigned char)ov[i] <= 0x20u || (unsigned char)ov[i] == 0x7fu) {
                        return -1;
                    }
                }
                base = ov;
            }
            size_t blen = strlen(base);
            while (blen > 0u && base[blen - 1u] == '/') {
                --blen;
            }
            int ulen = snprintf(out->url, sizeof(out->url), "%.*s%s", (int)blen, base, spec->messages_path);
            if (ulen <= 0 || (size_t)ulen >= sizeof(out->url)) {
                return -1;
            }
            const char *token = has_nonempty(api_key) ? api_key : access_token;
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            append_header(&out->headers, "anthropic-version", "2023-06-01");
            if (has_nonempty(token)) {
                append_header(&out->headers, "x-api-key", token);
            }
            return 0;
        }

        case CSG_PROVIDER_OPENAI:
        case CSG_PROVIDER_OPENROUTER:
        case CSG_PROVIDER_CUSTOM_OPENAI: {
            const char *base = spec->default_base_url;
            if (ctx && has_nonempty(ctx->base_url_override)) {
                const char *ov = ctx->base_url_override;
                if (strncmp(ov, "https://", 8u) != 0 && strncmp(ov, "http://", 7u) != 0) {
                    return -1;
                }
                for (size_t i = 0u; ov[i] != '\0'; ++i) {
                    if ((unsigned char)ov[i] <= 0x20u || (unsigned char)ov[i] == 0x7fu) {
                        return -1;
                    }
                }
                base = ov;
            }
            size_t blen = strlen(base);
            while (blen > 0u && base[blen - 1u] == '/') {
                --blen;
            }
            int ulen = snprintf(out->url, sizeof(out->url), "%.*s%s", (int)blen, base, spec->messages_path);
            if (ulen <= 0 || (size_t)ulen >= sizeof(out->url)) {
                return -1;
            }
            const char *token = has_nonempty(api_key) ? api_key : access_token;
            append_header(&out->headers, "Content-Type", "application/json");
            append_header(&out->headers, "Accept", is_stream ? "text/event-stream" : "application/json");
            if (provider == CSG_PROVIDER_OPENROUTER) {
                append_header(&out->headers, "HTTP-Referer", "https://cantseegravity.int.eli.gift");
                append_header(&out->headers, "X-Title", "CantSeeGravity");
            }
            if (has_nonempty(token)) {
                snprintf(val, sizeof(val), "Bearer %s", token);
                append_header(&out->headers, "Authorization", val);
            }
            return 0;
        }

        case CSG_PROVIDER_COUNT:
        default:
            return -1;
    }
}

int csg_build_request_for_account(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    csg_request_purpose_t purpose,
    csg_account_store_t *accounts,
    int64_t now_sec,
    csg_built_request_t *out
) {
    if (!accounts || !out) {
        return -1;
    }

    const csg_account_t *selected = NULL;
    bool used_rotation = false;

    if (purpose == CSG_REQ_PURPOSE_IDE) {
        selected = csg_accounts_select_for_ide(accounts);
        if (!selected || selected->role != CSG_ROLE_PRIMARY) {
            return -1;
        }
        used_rotation = false;
    } else {
        const char *model_id = (ctx && has_nonempty(ctx->model_id)) ? ctx->model_id : "";
        csg_selection_result_t sel = csg_accounts_select_for_inference(accounts, model_id, now_sec);
        if (!sel.account) {
            return -1;
        }
        selected = sel.account;
        used_rotation = sel.used_rotation;
    }

    if (csg_build_request(provider, ctx, out) != 0) {
        return -1;
    }

    out->has_account_binding = true;
    out->account_role = selected->role;
    out->used_rotation = used_rotation;
    snprintf(out->account_id, sizeof(out->account_id), "%s", selected->id);
    snprintf(out->account_email, sizeof(out->account_email), "%s", selected->email);
    return 0;
}

int csg_build_antigravity_auth_mint_request_ex(
    uint16_t ls_port,
    const char *csrf_token,
    bool use_tls,
    csg_built_request_t *out
) {
    if (ls_port == 0u || !has_nonempty(csrf_token) || !out) {
        return -1;
    }
    memset(out, 0, sizeof(*out));
    out->provider = CSG_PROVIDER_ANTIGRAVITY;
    snprintf(
        out->url,
        sizeof(out->url),
        "%s://127.0.0.1:%u/auth/mint",
        use_tls ? "https" : "http",
        (unsigned)ls_port
    );
    /* Exact header set and order from parity/reverse/asar/dist/authBootstrap.js:158-163.
       Origin is intentionally omitted because /auth/mint rejects unexpected Origin with 403. */
    append_header(&out->headers, "Content-Type", "application/json");
    append_header(&out->headers, "Content-Length", "2");
    append_header(&out->headers, "x-codeium-csrf-token", csrf_token);
    return 0;
}

int csg_build_antigravity_auth_mint_request(
    uint16_t ls_port,
    const char *csrf_token,
    csg_built_request_t *out
) {
    return csg_build_antigravity_auth_mint_request_ex(ls_port, csrf_token, true, out);
}

int csg_build_antigravity_connect_rpc_request_ex(
    uint16_t ls_port,
    const char *rpc_path,
    const char *csrf_token,
    bool use_protobuf,
    bool is_stream,
    bool use_tls,
    csg_built_request_t *out
) {
    if (ls_port == 0u || !has_nonempty(rpc_path) || rpc_path[0] != '/' ||
        !has_nonempty(csrf_token) || !out) {
        return -1;
    }
    const char *content_type = use_protobuf
        ? (is_stream ? "application/connect+proto" : "application/proto")
        : (is_stream ? "application/connect+json" : "application/json");
    memset(out, 0, sizeof(*out));
    out->provider = CSG_PROVIDER_ANTIGRAVITY;
    snprintf(
        out->url,
        sizeof(out->url),
        "%s://127.0.0.1:%u%s",
        use_tls ? "https" : "http",
        (unsigned)ls_port,
        rpc_path
    );
    append_header(&out->headers, "Content-Type", content_type);
    append_header(&out->headers, "Connect-Protocol-Version", "1");
    append_header(&out->headers, "x-codeium-csrf-token", csrf_token);
    return 0;
}

int csg_build_antigravity_connect_rpc_request(
    uint16_t ls_port,
    const char *rpc_path,
    const char *csrf_token,
    bool use_protobuf,
    csg_built_request_t *out
) {
    return csg_build_antigravity_connect_rpc_request_ex(
        ls_port,
        rpc_path,
        csrf_token,
        use_protobuf,
        false,
        true,
        out
    );
}

int csg_build_ag_envelope_json(
    const char *project,
    const char *request_id,
    const char *model,
    const char *request_body_json,
    char *out_buf,
    size_t out_cap
) {
    if (!has_nonempty(project) || !has_nonempty(request_id) ||
        !has_nonempty(model) || !has_nonempty(request_body_json) ||
        !out_buf || out_cap < 64u) {
        return -1;
    }
    int n = snprintf(
        out_buf,
        out_cap,
        "{\"project\":\"%s\",\"requestId\":\"%s\",\"model\":\"%s\","
        "\"userAgent\":\"antigravity\",\"requestType\":\"agent\",\"request\":%s}",
        project,
        request_id,
        model,
        request_body_json
    );
    return (n > 0 && (size_t)n < out_cap) ? n : -1;
}

const char *csg_header_list_find_exact(const csg_header_list_t *list, const char *name) {
    if (!list || !name) {
        return NULL;
    }
    for (size_t i = 0; i < list->count; ++i) {
        if (strcmp(list->items[i].name, name) == 0) {
            return list->items[i].value;
        }
    }
    return NULL;
}

static bool str_contains_icase(const char *haystack, const char *needle) {
    if (!haystack || !needle || !*needle) {
        return false;
    }
    size_t nlen = strlen(needle);
    for (const char *p = haystack; *p != '\0'; ++p) {
        size_t i = 0u;
        while (i < nlen && p[i] != '\0') {
            unsigned char ca = (unsigned char)p[i];
            unsigned char cb = (unsigned char)needle[i];
            if (ca >= 'A' && ca <= 'Z') ca = (unsigned char)(ca - 'A' + 'a');
            if (cb >= 'A' && cb <= 'Z') cb = (unsigned char)(cb - 'A' + 'a');
            if (ca != cb) break;
            ++i;
        }
        if (i == nlen) {
            return true;
        }
    }
    return false;
}

static bool is_suspended_error_body(const char *body) {
    return str_contains_icase(body, "account_suspended") ||
           str_contains_icase(body, "account has been suspended") ||
           str_contains_icase(body, "suspended") ||
           str_contains_icase(body, "banned");
}

static bool is_quota_error_body(const char *body) {
    return str_contains_icase(body, "insufficient_quota") ||
           str_contains_icase(body, "quota") ||
           str_contains_icase(body, "credit") ||
           str_contains_icase(body, "limit_reached") ||
           str_contains_icase(body, "usage_limit") ||
           str_contains_icase(body, "billing");
}

csg_provider_error_kind_t csg_classify_provider_http_error(
    csg_provider_id_t provider,
    int http_status,
    const char *body
) {
    (void)provider;
    if (http_status >= 200 && http_status < 300) {
        return CSG_PROV_ERR_NONE;
    }
    if (http_status == 401) {
        return CSG_PROV_ERR_AUTH_EXPIRED;
    }
    if (http_status == 402) {
        return CSG_PROV_ERR_QUOTA_EXHAUSTED;
    }
    if (http_status == 403) {
        /* Matches freebuffProvider.js:1100-1148: only explicit suspension/ban
           markers classify as suspended; other 403s mean authExpired. */
        if (is_suspended_error_body(body)) {
            return CSG_PROV_ERR_SUSPENDED;
        }
        return CSG_PROV_ERR_AUTH_EXPIRED;
    }
    if (http_status == 429) {
        if (is_quota_error_body(body)) {
            return CSG_PROV_ERR_QUOTA_EXHAUSTED;
        }
        return CSG_PROV_ERR_RATE_LIMITED;
    }
    return CSG_PROV_ERR_OTHER;
}

const char *csg_provider_error_kind_name(csg_provider_error_kind_t kind) {
    switch (kind) {
        case CSG_PROV_ERR_NONE: return "none";
        case CSG_PROV_ERR_AUTH_EXPIRED: return "authExpired";
        case CSG_PROV_ERR_SUSPENDED: return "suspended";
        case CSG_PROV_ERR_RATE_LIMITED: return "rateLimited";
        case CSG_PROV_ERR_QUOTA_EXHAUSTED: return "quotaExhausted";
        case CSG_PROV_ERR_OTHER: return "other";
    }
    return "other";
}

static bool json_is_ws(char c) {
    return c == ' ' || c == '\t' || c == '\r' || c == '\n';
}

static const char *json_skip_ws(const char *p, const char *end) {
    while (p < end && json_is_ws(*p)) {
        ++p;
    }
    return p;
}

static int hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static void append_char_capped(
    char *dst,
    size_t dst_cap,
    size_t *dst_len,
    bool *truncated,
    char c
) {
    if (!dst || dst_cap == 0u || !dst_len) {
        return;
    }
    if (*dst_len + 1u < dst_cap) {
        dst[*dst_len] = c;
        *dst_len += 1u;
        dst[*dst_len] = '\0';
    } else if (truncated) {
        *truncated = true;
    }
}

static void append_utf8_capped(
    char *dst,
    size_t dst_cap,
    size_t *dst_len,
    bool *truncated,
    uint32_t cp
) {
    if (cp <= 0x7fu) {
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)cp);
    } else if (cp <= 0x7ffu) {
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)(0xc0u | (cp >> 6)));
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)(0x80u | (cp & 0x3fu)));
    } else if (cp <= 0xffffu) {
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)(0xe0u | (cp >> 12)));
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)(0x80u | ((cp >> 6) & 0x3fu)));
        append_char_capped(dst, dst_cap, dst_len, truncated, (char)(0x80u | (cp & 0x3fu)));
    }
}

static const char *json_parse_string_append(
    const char *p,
    const char *end,
    char *dst,
    size_t dst_cap,
    size_t *dst_len,
    bool *truncated
) {
    if (!p || p >= end || *p != '"') {
        return NULL;
    }
    ++p;
    while (p < end) {
        unsigned char c = (unsigned char)*p++;
        if (c == '"') {
            return p;
        }
        if (c < 0x20u) {
            return NULL;
        }
        if (c == '\\') {
            if (p >= end) {
                return NULL;
            }
            char esc = *p++;
            switch (esc) {
                case '"':  append_char_capped(dst, dst_cap, dst_len, truncated, '"'); break;
                case '\\': append_char_capped(dst, dst_cap, dst_len, truncated, '\\'); break;
                case '/':  append_char_capped(dst, dst_cap, dst_len, truncated, '/'); break;
                case 'b':  append_char_capped(dst, dst_cap, dst_len, truncated, '\b'); break;
                case 'f':  append_char_capped(dst, dst_cap, dst_len, truncated, '\f'); break;
                case 'n':  append_char_capped(dst, dst_cap, dst_len, truncated, '\n'); break;
                case 'r':  append_char_capped(dst, dst_cap, dst_len, truncated, '\r'); break;
                case 't':  append_char_capped(dst, dst_cap, dst_len, truncated, '\t'); break;
                case 'u': {
                    if ((size_t)(end - p) < 4u) {
                        return NULL;
                    }
                    int h0 = hex_val(p[0]);
                    int h1 = hex_val(p[1]);
                    int h2 = hex_val(p[2]);
                    int h3 = hex_val(p[3]);
                    if (h0 < 0 || h1 < 0 || h2 < 0 || h3 < 0) {
                        return NULL;
                    }
                    uint32_t cp = (uint32_t)((h0 << 12) | (h1 << 8) | (h2 << 4) | h3);
                    p += 4;
                    append_utf8_capped(dst, dst_cap, dst_len, truncated, cp);
                    break;
                }
                default:
                    return NULL;
            }
        } else {
            append_char_capped(dst, dst_cap, dst_len, truncated, (char)c);
        }
    }
    return NULL;
}

static const char *json_skip_value(const char *p, const char *end, int depth) {
    if (depth > 64) {
        return NULL;
    }
    p = json_skip_ws(p, end);
    if (p >= end) {
        return NULL;
    }
    if (*p == '"') {
        return json_parse_string_append(p, end, NULL, 0u, NULL, NULL);
    }
    if (*p == '{') {
        ++p;
        p = json_skip_ws(p, end);
        if (p < end && *p == '}') {
            return p + 1;
        }
        while (p < end) {
            p = json_skip_ws(p, end);
            p = json_parse_string_append(p, end, NULL, 0u, NULL, NULL);
            if (!p) return NULL;
            p = json_skip_ws(p, end);
            if (p >= end || *p != ':') return NULL;
            ++p;
            p = json_skip_value(p, end, depth + 1);
            if (!p) return NULL;
            p = json_skip_ws(p, end);
            if (p >= end) return NULL;
            if (*p == '}') return p + 1;
            if (*p != ',') return NULL;
            ++p;
        }
        return NULL;
    }
    if (*p == '[') {
        ++p;
        p = json_skip_ws(p, end);
        if (p < end && *p == ']') {
            return p + 1;
        }
        while (p < end) {
            p = json_skip_value(p, end, depth + 1);
            if (!p) return NULL;
            p = json_skip_ws(p, end);
            if (p >= end) return NULL;
            if (*p == ']') return p + 1;
            if (*p != ',') return NULL;
            ++p;
        }
        return NULL;
    }
    if ((size_t)(end - p) >= 4u && strncmp(p, "true", 4u) == 0) return p + 4;
    if ((size_t)(end - p) >= 5u && strncmp(p, "false", 5u) == 0) return p + 5;
    if ((size_t)(end - p) >= 4u && strncmp(p, "null", 4u) == 0) return p + 4;
    if (*p == '-' || (*p >= '0' && *p <= '9')) {
        if (*p == '-') ++p;
        if (p >= end || *p < '0' || *p > '9') return NULL;
        while (p < end && *p >= '0' && *p <= '9') ++p;
        if (p < end && *p == '.') {
            ++p;
            if (p >= end || *p < '0' || *p > '9') return NULL;
            while (p < end && *p >= '0' && *p <= '9') ++p;
        }
        if (p < end && (*p == 'e' || *p == 'E')) {
            ++p;
            if (p < end && (*p == '+' || *p == '-')) ++p;
            if (p >= end || *p < '0' || *p > '9') return NULL;
            while (p < end && *p >= '0' && *p <= '9') ++p;
        }
        return p;
    }
    return NULL;
}

static bool str_contains_icase_n(const char *haystack, size_t hlen, const char *needle) {
    if (!haystack || !needle || !*needle) {
        return false;
    }
    size_t nlen = strlen(needle);
    if (nlen > hlen) {
        return false;
    }
    for (size_t off = 0u; off + nlen <= hlen; ++off) {
        size_t i = 0u;
        while (i < nlen) {
            unsigned char ca = (unsigned char)haystack[off + i];
            unsigned char cb = (unsigned char)needle[i];
            if (ca >= 'A' && ca <= 'Z') ca = (unsigned char)(ca - 'A' + 'a');
            if (cb >= 'A' && cb <= 'Z') cb = (unsigned char)(cb - 'A' + 'a');
            if (ca != cb) break;
            ++i;
        }
        if (i == nlen) {
            return true;
        }
    }
    return false;
}

static csg_provider_error_kind_t classify_embedded_error(const char *raw, size_t raw_len) {
    if (str_contains_icase_n(raw, raw_len, "account_suspended") ||
        str_contains_icase_n(raw, raw_len, "account has been suspended") ||
        str_contains_icase_n(raw, raw_len, "suspended") ||
        str_contains_icase_n(raw, raw_len, "banned")) {
        return CSG_PROV_ERR_SUSPENDED;
    }
    if (str_contains_icase_n(raw, raw_len, "insufficient_quota") ||
        str_contains_icase_n(raw, raw_len, "quota") ||
        str_contains_icase_n(raw, raw_len, "credit") ||
        str_contains_icase_n(raw, raw_len, "limit_reached") ||
        str_contains_icase_n(raw, raw_len, "usage_limit") ||
        str_contains_icase_n(raw, raw_len, "billing")) {
        return CSG_PROV_ERR_QUOTA_EXHAUSTED;
    }
    if (str_contains_icase_n(raw, raw_len, "rate_limit") ||
        str_contains_icase_n(raw, raw_len, "too many requests")) {
        return CSG_PROV_ERR_RATE_LIMITED;
    }
    if (str_contains_icase_n(raw, raw_len, "unauthorized") ||
        str_contains_icase_n(raw, raw_len, "invalid_token") ||
        str_contains_icase_n(raw, raw_len, "token expired") ||
        str_contains_icase_n(raw, raw_len, "auth_expired")) {
        return CSG_PROV_ERR_AUTH_EXPIRED;
    }
    return CSG_PROV_ERR_OTHER;
}

static int parse_freebuff_json_chunk(
    const char *json,
    size_t json_len,
    char *out_text,
    size_t out_text_cap,
    csg_sse_parse_result_t *out_result
) {
    if (!json || json_len == 0u || !out_result) {
        return -1;
    }
    const char *p = json_skip_ws(json, json + json_len);
    const char *end = json + json_len;
    if (p >= end || *p != '{') {
        return -1;
    }
    ++p;
    p = json_skip_ws(p, end);
    if (p < end && *p == '}') {
        p = json_skip_ws(p + 1, end);
        return (p == end) ? 0 : -1;
    }
    while (p < end) {
        char key[64];
        size_t klen = 0u;
        key[0] = '\0';
        p = json_skip_ws(p, end);
        p = json_parse_string_append(p, end, key, sizeof(key), &klen, NULL);
        if (!p) return -1;
        p = json_skip_ws(p, end);
        if (p >= end || *p != ':') return -1;
        p = json_skip_ws(p + 1, end);
        if (p >= end) return -1;

        if (strcmp(key, "error") == 0) {
            out_result->has_error = true;
            const char *val_start = p;
            if (*p == '"') {
                size_t mlen = 0u;
                out_result->error_message[0] = '\0';
                p = json_parse_string_append(
                    p, end, out_result->error_message, sizeof(out_result->error_message), &mlen, NULL);
                if (!p) return -1;
                out_result->error_kind = classify_embedded_error(val_start, (size_t)(p - val_start));
            } else if (*p == '{') {
                const char *obj_start = p;
                ++p;
                p = json_skip_ws(p, end);
                if (p < end && *p == '}') {
                    ++p;
                } else {
                    bool have_msg = false;
                    while (p < end) {
                        char ekey[64];
                        size_t eklen = 0u;
                        ekey[0] = '\0';
                        p = json_skip_ws(p, end);
                        p = json_parse_string_append(p, end, ekey, sizeof(ekey), &eklen, NULL);
                        if (!p) return -1;
                        p = json_skip_ws(p, end);
                        if (p >= end || *p != ':') return -1;
                        p = json_skip_ws(p + 1, end);
                        if (p >= end) return -1;
                        if ((strcmp(ekey, "message") == 0 || (!have_msg && strcmp(ekey, "code") == 0)) && *p == '"') {
                            size_t mlen = 0u;
                            out_result->error_message[0] = '\0';
                            p = json_parse_string_append(
                                p, end, out_result->error_message, sizeof(out_result->error_message), &mlen, NULL);
                            if (!p) return -1;
                            if (strcmp(ekey, "message") == 0) have_msg = true;
                        } else {
                            p = json_skip_value(p, end, 2);
                            if (!p) return -1;
                        }
                        p = json_skip_ws(p, end);
                        if (p >= end) return -1;
                        if (*p == '}') {
                            ++p;
                            break;
                        }
                        if (*p != ',') return -1;
                        ++p;
                    }
                }
                out_result->error_kind = classify_embedded_error(obj_start, (size_t)(p - obj_start));
            } else {
                p = json_skip_value(p, end, 1);
                if (!p) return -1;
                out_result->error_kind = classify_embedded_error(val_start, (size_t)(p - val_start));
            }
        } else if (strcmp(key, "choices") == 0 && *p == '[') {
            ++p;
            p = json_skip_ws(p, end);
            size_t idx = 0u;
            if (p < end && *p == ']') {
                ++p;
            } else {
                while (p < end) {
                    p = json_skip_ws(p, end);
                    if (idx == 0u && *p == '{') {
                        ++p;
                        p = json_skip_ws(p, end);
                        if (p < end && *p == '}') {
                            ++p;
                        } else {
                            while (p < end) {
                                char ckey[64];
                                size_t cklen = 0u;
                                ckey[0] = '\0';
                                p = json_skip_ws(p, end);
                                p = json_parse_string_append(p, end, ckey, sizeof(ckey), &cklen, NULL);
                                if (!p) return -1;
                                p = json_skip_ws(p, end);
                                if (p >= end || *p != ':') return -1;
                                p = json_skip_ws(p + 1, end);
                                if (p >= end) return -1;
                                if (strcmp(ckey, "finish_reason") == 0 && *p == '"') {
                                    size_t flen = 0u;
                                    out_result->finish_reason[0] = '\0';
                                    p = json_parse_string_append(
                                        p, end, out_result->finish_reason, sizeof(out_result->finish_reason), &flen, NULL);
                                    if (!p) return -1;
                                } else if ((strcmp(ckey, "delta") == 0 || strcmp(ckey, "message") == 0) && *p == '{') {
                                    ++p;
                                    p = json_skip_ws(p, end);
                                    if (p < end && *p == '}') {
                                        ++p;
                                    } else {
                                        while (p < end) {
                                            char mkey[64];
                                            size_t mklen = 0u;
                                            mkey[0] = '\0';
                                            p = json_skip_ws(p, end);
                                            p = json_parse_string_append(p, end, mkey, sizeof(mkey), &mklen, NULL);
                                            if (!p) return -1;
                                            p = json_skip_ws(p, end);
                                            if (p >= end || *p != ':') return -1;
                                            p = json_skip_ws(p + 1, end);
                                            if (p >= end) return -1;
                                            if (strcmp(mkey, "content") == 0 && *p == '"') {
                                                p = json_parse_string_append(
                                                    p, end, out_text, out_text_cap, &out_result->text_len, &out_result->truncated);
                                                if (!p) return -1;
                                            } else {
                                                p = json_skip_value(p, end, 4);
                                                if (!p) return -1;
                                            }
                                            p = json_skip_ws(p, end);
                                            if (p >= end) return -1;
                                            if (*p == '}') {
                                                ++p;
                                                break;
                                            }
                                            if (*p != ',') return -1;
                                            ++p;
                                        }
                                    }
                                } else {
                                    p = json_skip_value(p, end, 3);
                                    if (!p) return -1;
                                }
                                p = json_skip_ws(p, end);
                                if (p >= end) return -1;
                                if (*p == '}') {
                                    ++p;
                                    break;
                                }
                                if (*p != ',') return -1;
                                ++p;
                            }
                        }
                    } else {
                        p = json_skip_value(p, end, 2);
                        if (!p) return -1;
                    }
                    ++idx;
                    p = json_skip_ws(p, end);
                    if (p >= end) return -1;
                    if (*p == ']') {
                        ++p;
                        break;
                    }
                    if (*p != ',') return -1;
                    ++p;
                }
            }
        } else {
            p = json_skip_value(p, end, 1);
            if (!p) return -1;
        }

        p = json_skip_ws(p, end);
        if (p >= end) return -1;
        if (*p == '}') {
            p = json_skip_ws(p + 1, end);
            return (p == end) ? 0 : -1;
        }
        if (*p != ',') return -1;
        ++p;
    }
    return -1;
}

int csg_parse_freebuff_json_response(
    const char *json,
    size_t json_len,
    char *out_text,
    size_t out_text_cap,
    csg_sse_parse_result_t *out_result
) {
    if (!json || !out_result) {
        return -1;
    }
    memset(out_result, 0, sizeof(*out_result));
    if (out_text && out_text_cap > 0u) {
        out_text[0] = '\0';
    }
    if (parse_freebuff_json_chunk(json, json_len, out_text, out_text_cap, out_result) != 0) {
        return -1;
    }
    out_result->chunk_count = 1u;
    return 0;
}

int csg_parse_freebuff_sse_response(
    const char *sse,
    size_t sse_len,
    char *out_text,
    size_t out_text_cap,
    csg_sse_parse_result_t *out_result
) {
    if (!sse || !out_result) {
        return -1;
    }
    memset(out_result, 0, sizeof(*out_result));
    if (out_text && out_text_cap > 0u) {
        out_text[0] = '\0';
    }

    size_t pos = 0u;
    while (pos < sse_len) {
        size_t line_end = pos;
        while (line_end < sse_len && sse[line_end] != '\n' && sse[line_end] != '\r') {
            ++line_end;
        }
        const char *line = sse + pos;
        size_t line_len = line_end - pos;

        pos = line_end;
        if (pos < sse_len && sse[pos] == '\r') ++pos;
        if (pos < sse_len && sse[pos] == '\n') ++pos;

        if (line_len == 0u || line[0] == ':') {
            continue;
        }
        if (line_len >= 5u && strncmp(line, "data:", 5u) == 0) {
            const char *payload = line + 5u;
            size_t plen = line_len - 5u;
            if (plen > 0u && *payload == ' ') {
                ++payload;
                --plen;
            }
            while (plen > 0u && (payload[plen - 1u] == ' ' || payload[plen - 1u] == '\t')) {
                --plen;
            }
            if (plen == 0u) {
                continue;
            }
            if (plen == 6u && strncmp(payload, "[DONE]", 6u) == 0) {
                out_result->saw_done = true;
                break;
            }
            if (parse_freebuff_json_chunk(payload, plen, out_text, out_text_cap, out_result) != 0) {
                return -1;
            }
            out_result->chunk_count += 1u;
            if (out_result->has_error) {
                break;
            }
        }
    }
    return 0;
}
