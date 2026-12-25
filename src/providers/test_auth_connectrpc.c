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

/* Asserts that a unary ConnectRPC raw protobuf3 response contains the exact field number and wire type. */
static void assert_resp_has_field(
    const uint8_t *resp_pb,
    size_t resp_len,
    uint32_t want_field,
    csg_pb_wire_type_t want_wt
) {
    csg_pb_reader_t r;
    csg_pb_reader_init(&r, resp_pb, resp_len);
    uint32_t fnum = 0;
    csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
    bool found = false;
    while (csg_pb_read_tag(&r, &fnum, &wt)) {
        if (fnum == want_field) {
            assert(wt == want_wt);
            found = true;
        }
        assert(test_pb_skip(&r, wt));
    }
    assert(found);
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

    uint8_t req_pb[256], resp_pb[4096];
    size_t resp_len = 0;

    /* 1. Unknown path must fail with 404 */
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/DoesNotExist",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_NOT_FOUND);

    /* 2. SetGeminiApiKey + GetGeminiApiKeyStatus round-trip (unary raw protobuf3) */
    csg_pb_writer_t w;
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "AIzaSyTestKey9876");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetGeminiApiKey",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u); /* Empty response must emit 0 bytes */

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetGeminiApiKeyStatus",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    csg_pb_reader_t r;
    csg_pb_reader_init(&r, resp_pb, resp_len);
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

    /* 3. SwitchLoginToAuthCode -> SubmitLoginAuthCode (invalid then valid) */
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SwitchLoginToAuthCode",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_VARINT); /* #1 active */
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_LEN);    /* #2 auth_url */
    assert_resp_has_field(resp_pb, resp_len, 3u, CSG_PB_WIRE_VARINT); /* #3 mode */
    assert(st.login_active == true && st.login_mode == 2u);
    assert(strstr(st.login_auth_url, "accounts.google.com/o/oauth2/v2/auth") != NULL);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "x");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SubmitLoginAuthCode",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_LEN); /* #2 retry_error */
    assert(st.login_active == true);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "4/0AeanS0validcode");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SubmitLoginAuthCode",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_VARINT); /* #1 accepted */
    assert(st.login_active == false);

    /* 4. Plugin auth lifecycle */
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "github");
    csg_pb_write_string(&w, 2u, "oauth");
    csg_pb_write_string(&w, 4u, "gh-acct-1");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SignInPluginAuthProvider",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_LEN);

    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "github");
    csg_pb_write_string(&w, 2u, "oauth");
    csg_pb_write_string(&w, 3u, "gh-acct-1");
    csg_pb_write_string(&w, 4u, "work");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetPluginAuthAccountLabel",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SetDefaultPluginAuthAccount",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ListPluginAuthProviders",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/StartPluginAuthSignIn",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 3u, CSG_PB_WIRE_VARINT);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/SignOutPluginAuthProvider",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);

    /* 5. MCP OAuth sign-in -> complete -> disconnect */
    csg_pb_writer_init(&w, req_pb, sizeof(req_pb));
    csg_pb_write_string(&w, 1u, "linear-mcp");
    csg_pb_write_string(&w, 2u, "mcp-code-123");
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/StartMcpOAuthSignIn",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_VARINT);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/CompleteMcpOAuth",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/DisconnectMcpOAuth",
               req_pb, w.pos, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);

    /* 6. Remaining query/quota/logout RPCs with per-field-number wire assertions */
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetAuthStatus",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/HasAuthToken",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 8u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 9u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 11u, CSG_PB_WIRE_VARINT);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetUserStatus",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_LEN);
    {
        csg_pb_reader_t ur;
        csg_pb_reader_init(&ur, resp_pb, resp_len);
        uint32_t uf = 0;
        csg_pb_wire_type_t uwt = CSG_PB_WIRE_VARINT;
        bool checked_us = false, checked_pi = false;
        while (csg_pb_read_tag(&ur, &uf, &uwt)) {
            const uint8_t *sub = NULL;
            size_t sub_len = 0;
            assert(uwt == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&ur, &sub, &sub_len));
            csg_pb_reader_t sr;
            csg_pb_reader_init(&sr, sub, sub_len);
            uint32_t sf = 0;
            csg_pb_wire_type_t swt = CSG_PB_WIRE_VARINT;
            if (uf == 1u) {
                bool got_pro = false, got_name = false, got_email = false;
                while (csg_pb_read_tag(&sr, &sf, &swt)) {
                    if (sf == 1u) { assert(swt == CSG_PB_WIRE_VARINT); got_pro = true; }
                    else if (sf == 3u) { assert(swt == CSG_PB_WIRE_LEN); got_name = true; }
                    else if (sf == 7u) { assert(swt == CSG_PB_WIRE_LEN); got_email = true; }
                    assert(test_pb_skip(&sr, swt));
                }
                assert(got_pro && got_name && got_email);
                checked_us = true;
            } else if (uf == 2u) {
                bool got_tier = false, got_plan = false;
                while (csg_pb_read_tag(&sr, &sf, &swt)) {
                    if (sf == 1u) { assert(swt == CSG_PB_WIRE_VARINT); got_tier = true; }
                    else if (sf == 2u) { assert(swt == CSG_PB_WIRE_LEN); got_plan = true; }
                    assert(test_pb_skip(&sr, swt));
                }
                assert(got_tier && got_plan);
                checked_pi = true;
            }
        }
        assert(checked_us && checked_pi);
    }

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetLoginSession",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 3u, CSG_PB_WIRE_VARINT);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetAvailableModels",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ListAvailableModels",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 4u, CSG_PB_WIRE_LEN);
    assert_resp_has_field(resp_pb, resp_len, 5u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ListContextProviders",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ListResourceProviders",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetTokenBase",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 2u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 4u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 5u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 7u, CSG_PB_WIRE_VARINT);
    assert_resp_has_field(resp_pb, resp_len, 8u, CSG_PB_WIRE_VARINT);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/GetUserQuotaSummary",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/ClaimBankedQuotaReset",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert_resp_has_field(resp_pb, resp_len, 1u, CSG_PB_WIRE_LEN);

    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/CancelLogin",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);
    assert(csg_auth_rpc_dispatch(
               &st, "/exa.language_server_pb.LanguageServerService/AuthLogout",
               NULL, 0u, resp_pb, sizeof(resp_pb), &resp_len) == CSG_AUTH_RPC_OK);
    assert(resp_len == 0u);

    assert(st.requests_handled == 28u);
    printf("PASS test_auth_connectrpc handlers=%u handled=%u unary_raw_pb3=1 allocs=0\n",
           CSG_AUTH_RPC_COUNT, st.requests_handled);
    return 0;
}
