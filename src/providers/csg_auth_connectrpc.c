#define _POSIX_C_SOURCE 200809L

#include "providers/csg_auth_connectrpc.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#if defined(__linux__)
#include <sys/random.h>
#endif

static bool auth_csprng_bytes(uint8_t *buf, size_t len) {
    if (!buf || len == 0u) return false;
    size_t got = 0u;
#if defined(__linux__)
    while (got < len) {
        ssize_t n = getrandom(buf + got, len - got, 0);
        if (n < 0) {
            if (errno == EINTR) continue;
            break;
        }
        got += (size_t)n;
    }
    if (got == len) return true;
#endif
    int fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0) return false;
    while (got < len) {
        ssize_t n = read(fd, buf + got, len - got);
        if (n < 0) {
            if (errno == EINTR) continue;
            close(fd);
            return false;
        }
        if (n == 0) {
            close(fd);
            return false;
        }
        got += (size_t)n;
    }
    close(fd);
    return true;
}

static bool auth_csprng_b64url(char *out, size_t out_cap, size_t raw_bytes) {
    static const char k_b64[] =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    uint8_t rnd[48];
    if (!out || raw_bytes == 0u || raw_bytes > sizeof(rnd)) return false;
    size_t need = ((raw_bytes * 4u) + 2u) / 3u;
    if (out_cap <= need) return false;
    if (!auth_csprng_bytes(rnd, raw_bytes)) return false;
    size_t o = 0u;
    for (size_t i = 0u; i < raw_bytes; i += 3u) {
        uint32_t v = ((uint32_t)rnd[i]) << 16u;
        if (i + 1u < raw_bytes) v |= ((uint32_t)rnd[i + 1u]) << 8u;
        if (i + 2u < raw_bytes) v |= (uint32_t)rnd[i + 2u];
        out[o++] = k_b64[(v >> 18u) & 0x3fu];
        out[o++] = k_b64[(v >> 12u) & 0x3fu];
        if (i + 1u < raw_bytes) out[o++] = k_b64[(v >> 6u) & 0x3fu];
        if (i + 2u < raw_bytes) out[o++] = k_b64[v & 0x3fu];
    }
    out[o] = '\0';
    memset(rnd, 0, sizeof(rnd));
    return true;
}

static bool pb_write_varint_field(csg_pb_writer_t *w, uint32_t field_num, uint64_t v) {
    if (v == 0u) return true;
    return csg_pb_write_tag(w, field_num, CSG_PB_WIRE_VARINT) && csg_pb_write_varint(w, v);
}

static bool pb_write_bytes(csg_pb_writer_t *w, uint32_t field_num, const uint8_t *data, size_t len) {
    if (len == 0u) return true;
    if (!csg_pb_write_tag(w, field_num, CSG_PB_WIRE_LEN)) return false;
    if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
    if (w->pos + len > w->cap) {
        w->overflow = true;
        return false;
    }
    memcpy(w->buf + w->pos, data, len);
    w->pos += len;
    return true;
}

static bool pb_skip_field(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
    uint64_t v = 0;
    const uint8_t *p = NULL;
    size_t n = 0;
    switch (wt) {
        case CSG_PB_WIRE_VARINT: return csg_pb_read_varint(r, &v);
        case CSG_PB_WIRE_I64:
            if (r->len - r->pos < 8u) return false;
            r->pos += 8u;
            return true;
        case CSG_PB_WIRE_LEN: return csg_pb_read_bytes(r, &p, &n);
        case CSG_PB_WIRE_I32:
            if (r->len - r->pos < 4u) return false;
            r->pos += 4u;
            return true;
        default: return false;
    }
}

static const char *const k_auth_rpc_paths[CSG_AUTH_RPC_COUNT] = {
    "/exa.language_server_pb.LanguageServerService/AuthLogout",
    "/exa.language_server_pb.LanguageServerService/CancelLogin",
    "/exa.language_server_pb.LanguageServerService/ClaimBankedQuotaReset",
    "/exa.language_server_pb.LanguageServerService/CompleteMcpOAuth",
    "/exa.language_server_pb.LanguageServerService/DisconnectMcpOAuth",
    "/exa.language_server_pb.LanguageServerService/GetAuthStatus",
    "/exa.language_server_pb.LanguageServerService/GetAvailableModels",
    "/exa.language_server_pb.LanguageServerService/GetGeminiApiKeyStatus",
    "/exa.language_server_pb.LanguageServerService/GetLoginSession",
    "/exa.language_server_pb.LanguageServerService/GetTokenBase",
    "/exa.language_server_pb.LanguageServerService/GetUserQuotaSummary",
    "/exa.language_server_pb.LanguageServerService/GetUserStatus",
    "/exa.language_server_pb.LanguageServerService/HasAuthToken",
    "/exa.language_server_pb.LanguageServerService/ListAvailableModels",
    "/exa.language_server_pb.LanguageServerService/ListContextProviders",
    "/exa.language_server_pb.LanguageServerService/ListPluginAuthProviders",
    "/exa.language_server_pb.LanguageServerService/ListResourceProviders",
    "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary",
    "/exa.language_server_pb.LanguageServerService/SetDefaultPluginAuthAccount",
    "/exa.language_server_pb.LanguageServerService/SetGeminiApiKey",
    "/exa.language_server_pb.LanguageServerService/SetPluginAuthAccountLabel",
    "/exa.language_server_pb.LanguageServerService/SignInPluginAuthProvider",
    "/exa.language_server_pb.LanguageServerService/SignOutPluginAuthProvider",
    "/exa.language_server_pb.LanguageServerService/StartMcpOAuthSignIn",
    "/exa.language_server_pb.LanguageServerService/StartPluginAuthSignIn",
    "/exa.language_server_pb.LanguageServerService/SubmitLoginAuthCode",
    "/exa.language_server_pb.LanguageServerService/SwitchLoginToAuthCode",
};

void csg_auth_rpc_state_init(
    csg_auth_rpc_state_t *st,
    csg_account_store_t *accounts,
    const csg_custom_model_registry_t *custom_models
) {
    if (!st) {
        return;
    }
    memset(st, 0, sizeof(*st));
    st->accounts = accounts;
    st->custom_models = custom_models;
    st->session_generation = 1;
}

const char *csg_auth_rpc_path_at(size_t idx) {
    if (idx >= CSG_AUTH_RPC_COUNT) {
        return NULL;
    }
    return k_auth_rpc_paths[idx];
}

static int find_rpc_index(const char *rpc_path) {
    if (!rpc_path || !rpc_path[0]) {
        return -1;
    }
    for (size_t i = 0; i < CSG_AUTH_RPC_COUNT; ++i) {
        if (strcmp(k_auth_rpc_paths[i], rpc_path) == 0) {
            return (int)i;
        }
    }
    return -1;
}

bool csg_auth_rpc_handles_path(const char *rpc_path) {
    return find_rpc_index(rpc_path) >= 0;
}

static void copy_str_slice(char *dst, size_t dst_cap, const uint8_t *src, size_t src_len) {
    if (!dst || dst_cap == 0u) {
        return;
    }
    size_t n = src_len < (dst_cap - 1u) ? src_len : (dst_cap - 1u);
    if (n > 0u && src) {
        memcpy(dst, src, n);
    }
    dst[n] = '\0';
}

static csg_plugin_auth_slot_t *find_or_alloc_plugin_slot(
    csg_auth_rpc_state_t *st,
    const char *plugin,
    const char *provider,
    const char *account_id,
    bool create_if_missing
) {
    csg_plugin_auth_slot_t *free_slot = NULL;
    for (size_t i = 0; i < CSG_AUTH_MAX_PLUGIN_ACCTS; ++i) {
        csg_plugin_auth_slot_t *s = &st->plugin_accounts[i];
        if (!s->in_use) {
            if (!free_slot) {
                free_slot = s;
            }
            continue;
        }
        if (strcmp(s->plugin, plugin) == 0 &&
            strcmp(s->provider, provider) == 0 &&
            (!account_id[0] || strcmp(s->account_id, account_id) == 0)) {
            return s;
        }
    }
    if (!create_if_missing || !free_slot) {
        return NULL;
    }
    memset(free_slot, 0, sizeof(*free_slot));
    free_slot->in_use = true;
    snprintf(free_slot->plugin, sizeof(free_slot->plugin), "%s", plugin);
    snprintf(free_slot->provider, sizeof(free_slot->provider), "%s", provider);
    if (account_id[0]) {
        snprintf(free_slot->account_id, sizeof(free_slot->account_id), "%s", account_id);
    } else {
        snprintf(free_slot->account_id, sizeof(free_slot->account_id), "%s-%s-1", plugin, provider);
    }
    return free_slot;
}

static csg_mcp_oauth_slot_t *find_or_alloc_mcp_slot(
    csg_auth_rpc_state_t *st,
    const char *server_name,
    bool create_if_missing
) {
    csg_mcp_oauth_slot_t *free_slot = NULL;
    for (size_t i = 0; i < CSG_AUTH_MAX_MCP_SESSIONS; ++i) {
        csg_mcp_oauth_slot_t *s = &st->mcp_sessions[i];
        if (!s->in_use) {
            if (!free_slot) {
                free_slot = s;
            }
            continue;
        }
        if (strcmp(s->server_name, server_name) == 0) {
            return s;
        }
    }
    if (!create_if_missing || !free_slot) {
        return NULL;
    }
    memset(free_slot, 0, sizeof(*free_slot));
    free_slot->in_use = true;
    snprintf(free_slot->server_name, sizeof(free_slot->server_name), "%s", server_name);
    return free_slot;
}

static void encode_quota_summary_inner(const csg_account_t *pri, csg_pb_writer_t *w) {
    /* google.internal.cloud.code.v1internal.RetrieveUserQuotaSummaryResponse:
       encode remaining quota buckets as repeated submessages on field #1. */
    if (!pri) {
        return;
    }
    for (size_t i = 0; i < pri->quota_count && i < CSG_MAX_MODEL_QUOTAS; ++i) {
        uint8_t grp[256];
        csg_pb_writer_t gw;
        csg_pb_writer_init(&gw, grp, sizeof(grp));
        csg_pb_write_string(&gw, 1u, pri->quotas[i].model_id);
        pb_write_varint_field(&gw, 2u, (uint64_t)pri->quotas[i].remaining_pct);
        pb_write_varint_field(&gw, 3u, pri->quotas[i].banked_reset_available ? 1u : 0u);
        if (!gw.overflow) {
            pb_write_bytes(&(*w), 1u, grp, gw.pos);
        }
    }
}

csg_auth_rpc_status_t csg_auth_rpc_dispatch(
    csg_auth_rpc_state_t *st,
    const char *rpc_path,
    const uint8_t *req_pb,
    size_t req_pb_len,
    uint8_t *resp_pb,
    size_t resp_pb_cap,
    size_t *out_resp_pb_len
) {
    if (!st || !rpc_path || (!req_pb && req_pb_len > 0u) || !resp_pb || !out_resp_pb_len) {
        return CSG_AUTH_RPC_INVALID_ARG;
    }
    int idx = find_rpc_index(rpc_path);
    if (idx < 0) {
        return CSG_AUTH_RPC_NOT_FOUND;
    }

    /* All 27 RPCs are unary (server_streaming=false): raw protobuf3 bytes on the wire. */
    csg_pb_reader_t r;
    csg_pb_reader_init(&r, req_pb, req_pb_len);

    csg_pb_writer_t w;
    csg_pb_writer_init(&w, resp_pb, resp_pb_cap);

    const csg_account_t *pri = st->accounts ? csg_accounts_select_for_ide(st->accounts) : NULL;
    uint32_t fnum = 0;
    csg_pb_wire_type_t wtype = CSG_PB_WIRE_VARINT;

    switch (idx) {
        case 0: /* AuthLogout */
            st->login_active = false;
            st->login_auth_url[0] = '\0';
            st->session_generation += 1;
            if (st->accounts && st->accounts->primary_index >= 0) {
                st->accounts->accounts[st->accounts->primary_index].state = CSG_ACCT_AUTH_EXPIRED;
            }
            break;

        case 1: /* CancelLogin */
            st->login_active = false;
            st->login_auth_url[0] = '\0';
            break;

        case 2: { /* ClaimBankedQuotaReset: req #1 reset_id, #2 request_id -> resp #1 response */
            char reset_id[96] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(reset_id, sizeof(reset_id), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (st->accounts && pri && reset_id[0]) {
                csg_accounts_claim_banked_reset(st->accounts, pri->id, reset_id, st->now_sec);
            }
            uint8_t inner[1024];
            csg_pb_writer_t iw;
            csg_pb_writer_init(&iw, inner, sizeof(inner));
            encode_quota_summary_inner(pri, &iw);
            pb_write_bytes(&w, 1u, inner, iw.pos);
            break;
        }

        case 3: { /* CompleteMcpOAuth: req #1 server_name, #2 authorization_code */
            char srv[64] = {0};
            char code[128] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(srv, sizeof(srv), s, slen);
                } else if (fnum == 2u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(code, sizeof(code), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!srv[0] || !code[0]) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_mcp_oauth_slot_t *slot = find_or_alloc_mcp_slot(st, srv, true);
            if (slot) {
                slot->connected = true;
            }
            break;
        }

        case 4: { /* DisconnectMcpOAuth: req #1 server_name, #2 account */
            char srv[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(srv, sizeof(srv), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!srv[0]) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_mcp_oauth_slot_t *slot = find_or_alloc_mcp_slot(st, srv, false);
            if (slot) {
                slot->connected = false;
            }
            break;
        }

        case 5: { /* GetAuthStatus: resp #1 auth_result (AuthResult) */
            uint8_t ar[512];
            csg_pb_writer_t aw;
            csg_pb_writer_init(&aw, ar, sizeof(ar));
            bool valid = (pri != NULL && pri->state == CSG_ACCT_ACTIVE);
            pb_write_varint_field(&aw, 1u, valid ? 1u : 0u);          /* #1 has_valid_auth */
            csg_pb_write_string(&aw, 2u, valid ? "" : "Sign in required"); /* #2 ui_message */
            if (valid) {
                csg_pb_write_string(&aw, 8u, "https://www.googleapis.com/auth/cloud-platform");
                csg_pb_write_string(&aw, 8u, "https://www.googleapis.com/auth/aicode");
                pb_write_varint_field(&aw, 10u, pri->is_gcp_tos ? 1u : 0u); /* #10 is_gcp_tos */
                if (st->project_id[0]) csg_pb_write_string(&aw, 11u, st->project_id);
                if (st->location[0]) csg_pb_write_string(&aw, 12u, st->location);
                if (st->organization_name[0]) csg_pb_write_string(&aw, 17u, st->organization_name);
                pb_write_varint_field(&aw, 18u, 1u); /* #18 unified */
            }
            pb_write_varint_field(&aw, 19u, (uint64_t)st->session_generation); /* #19 session_generation */
            pb_write_bytes(&w, 1u, ar, aw.pos);
            break;
        }

        case 6: { /* GetAvailableModels: req #1 force_refresh -> resp #1 response */
            uint8_t inner[2048];
            csg_pb_writer_t iw;
            csg_pb_writer_init(&iw, inner, sizeof(inner));
            if (st->custom_models) {
                for (size_t i = 0; i < st->custom_models->count; ++i) {
                    csg_pb_write_string(&iw, 1u, st->custom_models->entries[i].model_name);
                }
            }
            pb_write_bytes(&w, 1u, inner, iw.pos);
            break;
        }

        case 7: /* GetGeminiApiKeyStatus: resp #1..#7 */
            pb_write_varint_field(&w, 1u, st->has_gemini_api_key ? 1u : 0u); /* #1 has_saved_key */
            pb_write_varint_field(&w, 2u, 1u);                               /* #2 supported */
            pb_write_varint_field(&w, 4u, st->has_gemini_api_key ? 1u : 0u); /* #4 active */
            pb_write_varint_field(&w, 6u, (uint64_t)st->gemini_api_key_len); /* #6 saved_key_length */
            if (st->gemini_api_key_suffix[0]) {
                csg_pb_write_string(&w, 7u, st->gemini_api_key_suffix);          /* #7 saved_key_suffix */
            }
            break;

        case 8: /* GetLoginSession: resp #1 active, #2 auth_url, #3 mode */
            pb_write_varint_field(&w, 1u, st->login_active ? 1u : 0u);
            if (st->login_auth_url[0]) {
                csg_pb_write_string(&w, 2u, st->login_auth_url);
            }
            pb_write_varint_field(&w, 3u, st->login_mode);
            break;

        case 9: /* GetTokenBase: resp #2 max_token_base, #4 remaining_budget, #5 customization_budget, #7 rules_budget, #8 remaining_rules_budget */
            pb_write_varint_field(&w, 2u, 200000u);
            pb_write_varint_field(&w, 4u, 180000u);
            pb_write_varint_field(&w, 5u, 20000u);
            pb_write_varint_field(&w, 7u, 16000u);
            pb_write_varint_field(&w, 8u, 16000u);
            break;

        case 10: { /* GetUserQuotaSummary: resp #1 summary (exa.language_server_pb.RetrieveUserQuotaSummaryResponse) */
            uint8_t inner[1024];
            csg_pb_writer_t iw;
            csg_pb_writer_init(&iw, inner, sizeof(inner));
            encode_quota_summary_inner(pri, &iw);
            pb_write_bytes(&w, 1u, inner, iw.pos);
            break;
        }

        case 11: { /* GetUserStatus: resp #1 user_status (codeium_common.proto @0x9c1d71f), #2 plan_info */
            uint8_t us[256];
            csg_pb_writer_t uw;
            csg_pb_writer_init(&uw, us, sizeof(us));
            if (pri) {
                /* UserStatus: #1 bool pro (varint), #2 bool disable_telemetry (varint),
                   #3 string name (LEN), #7 string email (LEN) */
                pb_write_varint_field(&uw, 1u, 1u);                /* #1 pro */
                pb_write_varint_field(&uw, 2u, 0u);                /* #2 disable_telemetry */
                csg_pb_write_string(&uw, 3u, pri->display_name);   /* #3 name */
                csg_pb_write_string(&uw, 7u, pri->email);          /* #7 email */
            }
            pb_write_bytes(&w, 1u, us, uw.pos);
            uint8_t pi[128];
            csg_pb_writer_t pw;
            csg_pb_writer_init(&pw, pi, sizeof(pi));
            /* PlanInfo: #1 enum teams_tier (varint), #2 string plan_name (LEN) */
            pb_write_varint_field(&pw, 1u, 1u);                    /* #1 teams_tier */
            csg_pb_write_string(&pw, 2u, pri ? pri->plan_tier : "free"); /* #2 plan_name */
            pb_write_bytes(&w, 2u, pi, pw.pos);
            break;
        }

        case 12: { /* HasAuthToken: resp #1..#11 */
            bool has_tok = (pri != NULL && pri->state == CSG_ACCT_ACTIVE);
            pb_write_varint_field(&w, 1u, has_tok ? 1u : 0u);                /* #1 has_token */
            pb_write_varint_field(&w, 2u, (pri && pri->is_gcp_tos) ? 1u : 0u); /* #2 is_gcp_tos */
            if (st->project_id[0]) csg_pb_write_string(&w, 3u, st->project_id);  /* #3 project_id */
            if (st->location[0]) csg_pb_write_string(&w, 4u, st->location);      /* #4 location */
            if (st->organization_name[0]) csg_pb_write_string(&w, 7u, st->organization_name); /* #7 organization_name */
            pb_write_varint_field(&w, 8u, 1u);                               /* #8 unified */
            pb_write_varint_field(&w, 9u, 1u);                               /* #9 supports_unified_login */
            pb_write_varint_field(&w, 10u, 0u);                              /* #10 has_uncommitted_candidate */
            pb_write_varint_field(&w, 11u, (uint64_t)st->session_generation); /* #11 session_generation */
            break;
        }

        case 13: { /* ListAvailableModels: resp #1 models (RemoteModelOption), #4 default_agent_model_id, #5 default_thread_model_id */
            if (st->custom_models) {
                for (size_t i = 0; i < st->custom_models->count; ++i) {
                    uint8_t opt[256];
                    csg_pb_writer_t ow;
                    csg_pb_writer_init(&ow, opt, sizeof(opt));
                    csg_pb_write_string(&ow, 2u, st->custom_models->entries[i].display_name); /* #2 display_name */
                    pb_write_varint_field(&ow, 4u, i == 0u ? 1u : 0u);                    /* #4 is_default */
                    csg_pb_write_string(&ow, 6u, st->custom_models->entries[i].model_name);   /* #6 model_id */
                    if (!ow.overflow) {
                        pb_write_bytes(&w, 1u, opt, ow.pos);
                    }
                }
            }
            csg_pb_write_string(&w, 4u, "gemini-3-pro");
            csg_pb_write_string(&w, 5u, "gemini-3-flash");
            break;
        }

        case 14: { /* ListContextProviders: resp #1 providers (ContextProvider) */
            for (size_t i = 0; i < csg_provider_count(); ++i) {
                const csg_provider_spec_t *ps = csg_provider_get((csg_provider_id_t)i);
                if (!ps) continue;
                uint8_t cp[256];
                csg_pb_writer_t cw;
                csg_pb_writer_init(&cw, cp, sizeof(cp));
                csg_pb_write_string(&cw, 1u, ps->slug);         /* #1 id */
                csg_pb_write_string(&cw, 3u, ps->display_name); /* #3 label */
                pb_write_bytes(&w, 1u, cp, cw.pos);
            }
            break;
        }

        case 15: { /* ListPluginAuthProviders: req #1 plugin, #2 sync_remote_sign_ins -> resp #1 providers */
            char filter_plugin[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(filter_plugin, sizeof(filter_plugin), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            for (size_t i = 0; i < CSG_AUTH_MAX_PLUGIN_ACCTS; ++i) {
                const csg_plugin_auth_slot_t *s = &st->plugin_accounts[i];
                if (!s->in_use) continue;
                if (filter_plugin[0] && strcmp(s->plugin, filter_plugin) != 0) continue;
                uint8_t pap[256];
                csg_pb_writer_t pw;
                csg_pb_writer_init(&pw, pap, sizeof(pap));
                csg_pb_write_string(&pw, 1u, s->plugin);
                csg_pb_write_string(&pw, 2u, s->provider);
                pb_write_varint_field(&pw, 7u, s->connected ? 1u : 0u);
                if (s->identity[0]) csg_pb_write_string(&pw, 8u, s->identity);
                pb_write_varint_field(&pw, 12u, s->sign_in_pending ? 1u : 0u);
                pb_write_bytes(&w, 1u, pap, pw.pos);
            }
            break;
        }

        case 16: { /* ListResourceProviders: resp #1 providers */
            uint8_t rp[128];
            csg_pb_writer_t rw;
            csg_pb_writer_init(&rw, rp, sizeof(rp));
            csg_pb_write_string(&rw, 1u, "antigravity");
            pb_write_bytes(&w, 1u, rp, rw.pos);
            break;
        }

        case 17: { /* RetrieveUserQuotaSummary: resp #1 response, #2 overage_info, #3 from_business_ai_code */
            uint8_t inner[1024];
            csg_pb_writer_t iw;
            csg_pb_writer_init(&iw, inner, sizeof(inner));
            encode_quota_summary_inner(pri, &iw);
            pb_write_bytes(&w, 1u, inner, iw.pos);
            uint8_t ov[16];
            csg_pb_writer_t ow;
            csg_pb_writer_init(&ow, ov, sizeof(ov));
            pb_write_varint_field(&ow, 1u, 0u); /* QuotaOverageInfo.enabled = false */
            pb_write_bytes(&w, 2u, ov, ow.pos);
            pb_write_varint_field(&w, 3u, 0u);
            break;
        }

        case 18: { /* SetDefaultPluginAuthAccount: req #1 plugin, #2 provider, #3 account_id */
            char plugin[64] = {0}, prov[64] = {0}, aid[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    if (fnum == 1u) copy_str_slice(plugin, sizeof(plugin), s, slen);
                    else if (fnum == 2u) copy_str_slice(prov, sizeof(prov), s, slen);
                    else if (fnum == 3u) copy_str_slice(aid, sizeof(aid), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!plugin[0] || !prov[0] || !aid[0]) return CSG_AUTH_RPC_INVALID_ARG;
            for (size_t i = 0; i < CSG_AUTH_MAX_PLUGIN_ACCTS; ++i) {
                csg_plugin_auth_slot_t *s = &st->plugin_accounts[i];
                if (s->in_use && strcmp(s->plugin, plugin) == 0 && strcmp(s->provider, prov) == 0) {
                    s->is_default = (strcmp(s->account_id, aid) == 0);
                }
            }
            break;
        }

        case 19: { /* SetGeminiApiKey: req #1 api_key */
            char key[256] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(key, sizeof(key), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            size_t klen = strlen(key);
            if (klen == 0u) {
                st->has_gemini_api_key = false;
                st->gemini_api_key_len = 0;
                st->gemini_api_key_suffix[0] = '\0';
            } else {
                st->has_gemini_api_key = true;
                st->gemini_api_key_len = (int32_t)klen;
                const char *tail = klen > 4u ? (key + klen - 4u) : key;
                snprintf(st->gemini_api_key_suffix, sizeof(st->gemini_api_key_suffix), "%.7s", tail);
            }
            break;
        }

        case 20: { /* SetPluginAuthAccountLabel: req #1 plugin, #2 provider, #3 account_id, #4 label */
            char plugin[64] = {0}, prov[64] = {0}, aid[64] = {0}, label[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    if (fnum == 1u) copy_str_slice(plugin, sizeof(plugin), s, slen);
                    else if (fnum == 2u) copy_str_slice(prov, sizeof(prov), s, slen);
                    else if (fnum == 3u) copy_str_slice(aid, sizeof(aid), s, slen);
                    else if (fnum == 4u) copy_str_slice(label, sizeof(label), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            csg_plugin_auth_slot_t *slot = find_or_alloc_plugin_slot(st, plugin, prov, aid, false);
            if (!slot) return CSG_AUTH_RPC_NOT_FOUND;
            snprintf(slot->label, sizeof(slot->label), "%s", label);
            break;
        }

        case 21: { /* SignInPluginAuthProvider: req #1 plugin, #2 provider, #3 secret, #4 account_id -> resp #1 connected, #2 account_id */
            char plugin[64] = {0}, prov[64] = {0}, aid[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    if (fnum == 1u) copy_str_slice(plugin, sizeof(plugin), s, slen);
                    else if (fnum == 2u) copy_str_slice(prov, sizeof(prov), s, slen);
                    else if (fnum == 4u) copy_str_slice(aid, sizeof(aid), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!plugin[0] || !prov[0]) return CSG_AUTH_RPC_INVALID_ARG;
            csg_plugin_auth_slot_t *slot = find_or_alloc_plugin_slot(st, plugin, prov, aid, true);
            if (!slot) return CSG_AUTH_RPC_INVALID_ARG;
            slot->connected = true;
            slot->sign_in_pending = false;
            pb_write_varint_field(&w, 1u, 1u);
            csg_pb_write_string(&w, 2u, slot->account_id);
            break;
        }

        case 22: { /* SignOutPluginAuthProvider: req #1 plugin, #2 provider, #3 account_id */
            char plugin[64] = {0}, prov[64] = {0}, aid[64] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    if (fnum == 1u) copy_str_slice(plugin, sizeof(plugin), s, slen);
                    else if (fnum == 2u) copy_str_slice(prov, sizeof(prov), s, slen);
                    else if (fnum == 3u) copy_str_slice(aid, sizeof(aid), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            csg_plugin_auth_slot_t *slot = find_or_alloc_plugin_slot(st, plugin, prov, aid, false);
            if (slot) {
                slot->connected = false;
            }
            break;
        }

        case 23: { /* StartMcpOAuthSignIn: req #1 server_name, #2 mode -> resp #1 auth_url, #2 mode */
            char srv[64] = {0};
            uint64_t mode = 1u;
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(srv, sizeof(srv), s, slen);
                } else if (fnum == 2u && wtype == CSG_PB_WIRE_VARINT) {
                    csg_pb_read_varint(&r, &mode);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!srv[0]) return CSG_AUTH_RPC_INVALID_ARG;
            char pkce_verifier[64];
            char oauth_state[48];
            if (!auth_csprng_b64url(pkce_verifier, sizeof(pkce_verifier), 32u) ||
                !auth_csprng_b64url(oauth_state, sizeof(oauth_state), 24u)) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_oauth_auth_request_t oreq;
            int rc = csg_oauth_build_auth_request(
                CSG_PROVIDER_ANTIGRAVITY, 29413u, oauth_state,
                pkce_verifier, NULL, &oreq);
            memset(pkce_verifier, 0, sizeof(pkce_verifier));
            memset(oauth_state, 0, sizeof(oauth_state));
            if (rc != 0) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_mcp_oauth_slot_t *slot = find_or_alloc_mcp_slot(st, srv, true);
            if (slot) {
                snprintf(slot->auth_url, sizeof(slot->auth_url), "%.*s", (int)(sizeof(slot->auth_url) - 1u), oreq.auth_url);
                slot->mode = (uint32_t)mode;
            }
            csg_pb_write_string(&w, 1u, oreq.auth_url);
            pb_write_varint_field(&w, 2u, mode);
            break;
        }

        case 24: { /* StartPluginAuthSignIn: req #1 plugin, #2 provider, #3 account_id, #5 mode -> resp #1 auth_url, #2 account_id, #3 mode */
            char plugin[64] = {0}, prov[64] = {0}, aid[64] = {0};
            uint64_t mode = 1u;
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    if (fnum == 1u) copy_str_slice(plugin, sizeof(plugin), s, slen);
                    else if (fnum == 2u) copy_str_slice(prov, sizeof(prov), s, slen);
                    else if (fnum == 3u) copy_str_slice(aid, sizeof(aid), s, slen);
                } else if (fnum == 5u && wtype == CSG_PB_WIRE_VARINT) {
                    csg_pb_read_varint(&r, &mode);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            if (!plugin[0] || !prov[0]) return CSG_AUTH_RPC_INVALID_ARG;
            csg_plugin_auth_slot_t *slot = find_or_alloc_plugin_slot(st, plugin, prov, aid, true);
            if (!slot) return CSG_AUTH_RPC_INVALID_ARG;
            slot->sign_in_pending = true;
            char pkce_verifier[64];
            char oauth_state[48];
            if (!auth_csprng_b64url(pkce_verifier, sizeof(pkce_verifier), 32u) ||
                !auth_csprng_b64url(oauth_state, sizeof(oauth_state), 24u)) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_oauth_auth_request_t oreq;
            int rc = csg_oauth_build_auth_request(
                CSG_PROVIDER_ANTIGRAVITY, 29413u, oauth_state,
                pkce_verifier, NULL, &oreq);
            memset(pkce_verifier, 0, sizeof(pkce_verifier));
            memset(oauth_state, 0, sizeof(oauth_state));
            if (rc != 0) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_pb_write_string(&w, 1u, oreq.auth_url);
            csg_pb_write_string(&w, 2u, slot->account_id);
            pb_write_varint_field(&w, 3u, mode);
            break;
        }

        case 25: { /* SubmitLoginAuthCode: req #1 code -> resp #1 accepted, #2 retry_error */
            char code[128] = {0};
            while (csg_pb_read_tag(&r, &fnum, &wtype)) {
                const uint8_t *s = NULL;
                size_t slen = 0;
                if (fnum == 1u && wtype == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &s, &slen)) {
                    copy_str_slice(code, sizeof(code), s, slen);
                } else {
                    if (!pb_skip_field(&r, wtype)) return CSG_AUTH_RPC_INVALID_ARG;
                }
            }
            bool ok = (strlen(code) >= 4u);
            if (ok) {
                snprintf(st->last_auth_code, sizeof(st->last_auth_code), "%s", code);
                st->login_active = false;
                st->session_generation += 1;
            }
            pb_write_varint_field(&w, 1u, ok ? 1u : 0u);
            if (!ok) {
                csg_pb_write_string(&w, 2u, "Invalid authorization code");
            }
            break;
        }

        case 26: { /* SwitchLoginToAuthCode: req #1 open_browser -> resp #1 active, #2 auth_url, #3 mode */
            char pkce_verifier[64];
            char oauth_state[48];
            if (!auth_csprng_b64url(pkce_verifier, sizeof(pkce_verifier), 32u) ||
                !auth_csprng_b64url(oauth_state, sizeof(oauth_state), 24u)) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            csg_oauth_auth_request_t oreq;
            int rc = csg_oauth_build_auth_request(
                CSG_PROVIDER_ANTIGRAVITY, 29413u, oauth_state,
                pkce_verifier, NULL, &oreq);
            memset(pkce_verifier, 0, sizeof(pkce_verifier));
            memset(oauth_state, 0, sizeof(oauth_state));
            if (rc != 0) {
                return CSG_AUTH_RPC_INVALID_ARG;
            }
            st->login_active = true;
            st->login_mode = 2u; /* auth-code mode */
            snprintf(st->login_auth_url, sizeof(st->login_auth_url), "%s", oreq.auth_url);
            pb_write_varint_field(&w, 1u, 1u);
            csg_pb_write_string(&w, 2u, st->login_auth_url);
            pb_write_varint_field(&w, 3u, st->login_mode);
            break;
        }

        default:
            return CSG_AUTH_RPC_UNIMPLEMENTED;
    }

    if (w.overflow) {
        return CSG_AUTH_RPC_INVALID_ARG;
    }
    st->requests_handled += 1u;
    *out_resp_pb_len = w.pos;
    return CSG_AUTH_RPC_OK;
}
