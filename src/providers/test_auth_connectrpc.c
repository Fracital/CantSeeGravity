#include "providers/csg_auth_connectrpc.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static bool test_pb_skip(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
    uint64_t v = 0;
    const uint8_t *p = NULL;
    size_t n = 0;
    if (wt == CSG_PB_WIRE_VARINT) return csg_pb_read_varint(r, &v);
    if (wt == CSG_PB_WIRE_LEN) return csg_pb_read_bytes(r, &p, &n);
    if (wt == CSG_PB_WIRE_I64 && r->len - r->pos >= 8u) { r->pos += 8u; return true; }
    if (wt == CSG_PB_WIRE_I32 && r->len - r->pos >= 4u) { r->pos += 4u; return true; }
    return false;
}

static size_t frame_pb(uint8_t *out, size_t cap, const uint8_t *pb, size_t pb_len) {
    size_t n = csg_connect_encode_envelope(out, cap, 0x00u, pb, pb_len);
    assert(n > 0u);
    return n;
}

int main(void) {
    csg_account_store_t accounts;
    csg_accounts_init(&accounts);
    assert(csg_accounts_add(
        &accounts, "pri-1", "darcy@cantseegravity.dev", "Darcy Reed",
        "primary", "google", CSG_ROLE_PRIMARY, NULL));
    csg_account_t *pri = csg_accounts_find(&accounts, "pri-1");
    assert(pri != NULL);
    csg_account_seed_default_models(pri, 2000000000);

    csg_custom_model_registry_t models;
    csg_adapter_custom_registry_init(&models);
    csg_imported_model_t imp[2];
    memset(imp, 0, sizeof(imp));
    snprintf(imp[0].model_name, sizeof(imp[0].model_name), "MiniMax-M4");
    snprintf(imp[0].display_name, sizeof(imp[0].display_name), "MiniMax M4");
    snprintf(imp[0].api_provider, sizeof(imp[0].api_provider), "minimax");
    snprintf(imp[1].model_name, sizeof(imp[1].model_name), "claude-opus-4-6-thinking");
    snprintf(imp[1].display_name, sizeof(imp[1].display_name), "Claude Opus 4.6");
    snprintf(imp[1].api_provider, sizeof(imp[1].api_provider), "anthropic");
    assert(csg_adapter_register_imported_models(&models, imp, 2u) == 2u);

    csg_auth_rpc_state_t st;
    csg_auth_rpc_state_init(&st, &accounts, &models);
    st.now_sec = 1700000000;

    uint8_t req_pb[256], req_env[300], resp_env[4200];
    size_t resp_len = 0;

    /* 1. Unknown path must fail with 404 */
    uint8_t empty_env[16];
    size_t empty_req_len = frame_pb(empty_env, sizeof(empty_env), NULL, 0u);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/DoesNotExist",
               empty_env, empty_req_len, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_NOT_FOUND);

    /* 2. SetGeminiApiKey + GetGeminiApiKeyStatus round-trip */
    csg_pb_writer_t w;
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "AIzaSyTestKey9876");
    size_t rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetGeminiApiKey",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetGeminiApiKeyStatus",
               empty_env, empty_req_len, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    uint8_t flags = 0;
    const uint8_t *pb = NULL;
    size_t pb_len = 0;
    assert(csg_connect_decode_envelope(resp_env, resp_len, &flags, &pb, &pb_len));
    csg_pb_reader_t r;
    csg_pb_reader_init(&r, pb, pb_len);
    uint32_t fnum = 0;
    csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
    bool got_has = false, got_suffix = false;
    while (csg_pb_read_tag(&r, &fnum, &wt)) {
        if (fnum == 1u && wt == CSG_PB_WIRE_VARINT) {
            uint64_t v = 0;
            assert(csg_pb_read_varint(&r, &v));
            assert(v == 1u);
            got_has = true;
        } else if (fnum == 7u && wt == CSG_PB_WIRE_LEN) {
            const uint8_t *s = NULL;
            size_t sl = 0;
            assert(csg_pb_read_bytes(&r, &s, &sl));
            assert(sl == 4u && memcmp(s, "9876", 4u) == 0);
            got_suffix = true;
        } else {
            assert(test_pb_skip(&r, wt));
        }
    }
    assert(got_has && got_suffix);

    /* 3. SwitchLoginToAuthCode -> GetLoginSession -> SubmitLoginAuthCode (invalid then valid) */
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SwitchLoginToAuthCode",
               empty_env, empty_req_len, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(st.login_active == true && st.login_mode == 2u);
    assert(strstr(st.login_auth_url, "accounts.google.com/o/oauth2/v2/auth") != NULL);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "x"); /* too short -> accepted=false */
    rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SubmitLoginAuthCode",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(st.login_active == true);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "4/0AeanS0validcode");
    rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SubmitLoginAuthCode",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(st.login_active == false);

    /* 4. SignInPluginAuthProvider -> SetPluginAuthAccountLabel -> SetDefaultPluginAuthAccount -> ListPluginAuthProviders -> SignOut */
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "github");
    csg_pb_write_string(&w, 2u, "oauth");
    csg_pb_write_string(&w, 4u, "gh-acct-1");
    rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SignInPluginAuthProvider",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "github");
    csg_pb_write_string(&w, 2u, "oauth");
    csg_pb_write_string(&w, 3u, "gh-acct-1");
    csg_pb_write_string(&w, 4u, "work");
    rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetPluginAuthAccountLabel",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetDefaultPluginAuthAccount",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ListPluginAuthProviders",
               empty_env, empty_req_len, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/StartPluginAuthSignIn",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SignOutPluginAuthProvider",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);

    /* 5. MCP OAuth sign-in -> complete -> disconnect */
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "linear-mcp");
    csg_pb_write_string(&w, 2u, "mcp-code-123");
    rlen = frame_pb(req_env, sizeof(req_env), req_pb, w.pos);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/StartMcpOAuthSignIn",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/CompleteMcpOAuth",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/DisconnectMcpOAuth",
               req_env, rlen, resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);

    /* 6. Remaining query/quota/logout RPCs */
    const char *extra_rpcs[] = {
        "/exa.language_server_pb.LanguageServerService/GetAuthStatus",
        "/exa.language_server_pb.LanguageServerService/HasAuthToken",
        "/exa.language_server_pb.LanguageServerService/GetUserStatus",
        "/exa.language_server_pb.LanguageServerService/GetLoginSession",
        "/exa.language_server_pb.LanguageServerService/GetAvailableModels",
        "/exa.language_server_pb.LanguageServerService/ListAvailableModels",
        "/exa.language_server_pb.LanguageServerService/ListContextProviders",
        "/exa.language_server_pb.LanguageServerService/ListResourceProviders",
        "/exa.language_server_pb.LanguageServerService/GetTokenBase",
        "/exa.language_server_pb.LanguageServerService/GetUserQuotaSummary",
        "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary",
        "/exa.language_server_pb.LanguageServerService/ClaimBankedQuotaReset",
        "/exa.language_server_pb.LanguageServerService/CancelLogin",
        "/exa.language_server_pb.LanguageServerService/AuthLogout",
    };
    for (size_t i = 0; i < sizeof(extra_rpcs) / sizeof(extra_rpcs[0]); ++i) {
        assert(csg_auth_rpc_handles_path(extra_rpcs[i]));
        assert(csg_auth_rpc_dispatch(
                   &st, extra_rpcs[i], empty_env, empty_req_len,
                   resp_env, sizeof(resp_env), &resp_len) == CSG_AUTH_RPC_OK);
        assert(resp_len >= 5u);
    }

    assert(st.requests_handled == 28u);
    printf("PASS test_auth_connectrpc handlers=%u handled=%u allocs=0\n",
           CSG_AUTH_RPC_COUNT, st.requests_handled);
    return 0;
}
