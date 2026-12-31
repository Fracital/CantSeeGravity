#include "adapter/csg_tool_adapter.h"
#include "providers/csg_cred_store.h"
#include "providers/csg_harness.h"
#include "providers/csg_oauth.h"
#include "providers/csg_provider.h"
#include "providers/csg_request_builder.h"

#include <assert.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct spec_header {
    char name[CSG_MAX_HEADER_NAME];
    char value[CSG_MAX_HEADER_VALUE];
} spec_header_t;

static size_t load_header_spec(const char *path, spec_header_t *out, size_t max_out) {
    FILE *fp = fopen(path, "r");
    if (!fp) {
        fprintf(stderr, "FAIL: could not open spec file %s\n", path);
        exit(1);
    }
    char line[1024];
    size_t count = 0u;
    while (fgets(line, (int)sizeof(line), fp)) {
        size_t len = strlen(line);
        while (len > 0u && (line[len - 1u] == '\n' || line[len - 1u] == '\r')) {
            line[--len] = '\0';
        }
        if (len == 0u || line[0] == '#') {
            continue;
        }
        char *colon = strchr(line, ':');
        assert(colon != NULL);
        *colon = '\0';
        const char *val = colon + 1;
        while (*val == ' ') {
            ++val;
        }
        assert(count < max_out);
        snprintf(out[count].name, sizeof(out[count].name), "%.*s", (int)(sizeof(out[count].name) - 1u), line);
        snprintf(out[count].value, sizeof(out[count].value), "%.*s", (int)(sizeof(out[count].value) - 1u), val);
        count += 1u;
    }
    fclose(fp);
    return count;
}

static bool matches_spec_bool(
    const char *spec_path,
    const csg_header_list_t *actual
) {
    spec_header_t expected[CSG_MAX_HEADERS];
    size_t exp_count = load_header_spec(spec_path, expected, CSG_MAX_HEADERS);
    if (actual->count != exp_count) {
        return false;
    }
    for (size_t i = 0; i < exp_count; ++i) {
        if (strcmp(actual->items[i].name, expected[i].name) != 0) {
            return false;
        }
        if (strstr(expected[i].value, "<") == NULL) {
            if (strcmp(actual->items[i].value, expected[i].value) != 0) {
                return false;
            }
        } else if (actual->items[i].value[0] == '\0') {
            return false;
        }
    }
    return true;
}

static void assert_matches_spec(
    const char *spec_path,
    const csg_header_list_t *actual
) {
    spec_header_t expected[CSG_MAX_HEADERS];
    size_t exp_count = load_header_spec(spec_path, expected, CSG_MAX_HEADERS);

    if (actual->count != exp_count) {
        fprintf(
            stderr,
            "FAIL %s: header count mismatch (got %zu, want %zu)\n",
            spec_path,
            actual->count,
            exp_count
        );
        exit(1);
    }
    for (size_t i = 0; i < exp_count; ++i) {
        if (strcmp(actual->items[i].name, expected[i].name) != 0) {
            fprintf(
                stderr,
                "FAIL %s [%zu]: header name/order/casing mismatch (got '%s', want '%s')\n",
                spec_path,
                i,
                actual->items[i].name,
                expected[i].name
            );
            exit(1);
        }
        /* Literal values must match verbatim; <placeholder> entries must be non-empty. */
        if (strstr(expected[i].value, "<") == NULL) {
            if (strcmp(actual->items[i].value, expected[i].value) != 0) {
                fprintf(
                    stderr,
                    "FAIL %s [%zu] %s: value mismatch (got '%s', want '%s')\n",
                    spec_path,
                    i,
                    expected[i].name,
                    actual->items[i].value,
                    expected[i].value
                );
                exit(1);
            }
        } else {
            assert(actual->items[i].value[0] != '\0');
        }
    }
}

static void test_header_specs_exact(void) {
    csg_built_request_t req;
    csg_request_ctx_t ctx;

    /* 1. Antigravity */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "ya29.test_antigravity_tok";
    ctx.os_name = "linux";
    ctx.arch_name = "x64";
    assert(csg_build_request(CSG_PROVIDER_ANTIGRAVITY, &ctx, &req) == 0);
    assert(strcmp(req.url, "https://daily-cloudcode-pa.googleapis.com/v1internal:streamGenerateContent?alt=sse") == 0);
    assert_matches_spec("docs/providers/antigravity.headers.spec", &req.headers);

    /* 2. Gemini CLI */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "ya29.test_gemini_tok";
    ctx.os_name = "linux";
    ctx.arch_name = "x64";
    ctx.node_version = "v22.14.0";
    ctx.model_id = "gemini-2.5-pro";
    ctx.surface = "cli";
    assert(csg_build_request(CSG_PROVIDER_GEMINI_CLI, &ctx, &req) == 0);
    assert_matches_spec("docs/providers/gemini-cli.headers.spec", &req.headers);

    /* 3. AI Studio */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.api_key = "AIzaTestKey";
    ctx.node_version = "v22.14.0";
    assert(csg_build_request(CSG_PROVIDER_AI_STUDIO, &ctx, &req) == 0);
    assert_matches_spec("docs/providers/ai-studio.headers.spec", &req.headers);

    /* 4. Claude Code OAuth + stream */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "sk-ant-oat01-test-token";
    ctx.conversation_id = "conv-claude-1";
    ctx.os_name = "linux";
    ctx.arch_name = "x64";
    ctx.node_version = "v22.14.0";
    ctx.cli_version = "2.1.333";
    assert(csg_build_request(CSG_PROVIDER_CLAUDE_CODE, &ctx, &req) == 0);
    assert(req.is_oauth == true);
    assert(strcmp(req.billing_system_block, "x-anthropic-billing-header: cc_version=2.1.333.cli; cc_entrypoint=cli;") == 0);
    assert_matches_spec("docs/providers/claude-code.headers.spec", &req.headers);

    /* Claude Code API key mode omits oauth beta and emits x-api-key */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = false;
    ctx.api_key = "sk-ant-api03-test";
    assert(csg_build_request(CSG_PROVIDER_CLAUDE_CODE, &ctx, &req) == 0);
    assert(req.is_oauth == false);
    assert(csg_header_list_find_exact(&req.headers, "x-api-key") != NULL);
    assert(csg_header_list_find_exact(&req.headers, "authorization") == NULL);
    assert(csg_header_list_find_exact(&req.headers, "x-stainless-helper-method") == NULL);
    assert(strstr(csg_header_list_find_exact(&req.headers, "anthropic-beta"), "oauth-2025-04-20") == NULL);

    /* 5. MiniMax Code OAuth EN + stream */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "tok_minimax_oauth";
    ctx.conversation_id = "conv-092-test";
    ctx.turn_id = "turn_custom_092";
    ctx.turn_phase = "iteration";
    ctx.has_timezone_offset = true;
    ctx.timezone_offset_sec = 0;
    assert(csg_build_request(CSG_PROVIDER_MINIMAX_CODE, &ctx, &req) == 0);
    assert(strcmp(req.url, "https://agent.minimax.io/mavis/api/v1/llm/v1/messages") == 0);
    assert(strlen(req.session_id) == 16u);
    assert_matches_spec("docs/providers/minimax-code.headers.spec", &req.headers);

    /* MiniMax CN endpoint and API key mode */
    memset(&ctx, 0, sizeof(ctx));
    ctx.region = "cn";
    ctx.api_key = "key_minimax_direct";
    ctx.turn_phase = "bogus";
    assert(csg_build_request(CSG_PROVIDER_MINIMAX_CODE, &ctx, &req) == 0);
    assert(strcmp(req.url, "https://agent.minimaxi.com/mavis/api/v1/llm/v1/messages") == 0);
    assert(csg_header_list_find_exact(&req.headers, "X-Mavis-Session-Id") == NULL);
    assert(csg_header_list_find_exact(&req.headers, "X-Mavis-Turn-Phase") == NULL);

    /* 6. OpenCode */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.api_key = "oc_test_key";
    ctx.session_id = "sess-oc-1";
    ctx.request_id = "req-oc-1";
    assert(csg_build_request(CSG_PROVIDER_OPENCODE, &ctx, &req) == 0);
    assert_matches_spec("docs/providers/opencode.headers.spec", &req.headers);

    /* 7. Freebuff */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.api_key = "fb_test_key";
    assert(csg_build_request(CSG_PROVIDER_FREEBUFF, &ctx, &req) == 0);
    assert_matches_spec("docs/providers/freebuff.headers.spec", &req.headers);

    printf("[PASS] test_header_specs_exact (7/7 providers matched .headers.spec verbatim)\n");
}

static void test_oauth_and_pkce(void) {
    /* RFC 7636 Appendix B exact PKCE S256 test vector */
    char challenge[64];
    assert(csg_oauth_pkce_derive_s256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", challenge) == 0);
    assert(strcmp(challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM") == 0);

    csg_oauth_auth_request_t auth;
    assert(csg_oauth_build_auth_request(
               CSG_PROVIDER_ANTIGRAVITY,
               29413u,
               "state123",
               "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
               NULL,
               &auth) == 0);
    assert(strstr(auth.auth_url, "https://accounts.google.com/o/oauth2/v2/auth?") == auth.auth_url);
    assert(strstr(auth.auth_url, "1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com") != NULL);
    assert(strcmp(auth.redirect_uri, "http://127.0.0.1:29413/auth/callback") == 0);
    assert(strstr(auth.auth_url, "auth%2Faicode") != NULL);
    assert(strstr(auth.auth_url, "openid") == NULL);
    assert(strstr(auth.auth_url, "&prompt=consent&") != NULL);
    assert(strstr(auth.auth_url, "code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM") != NULL);
    assert(strstr(auth.auth_url, "code_challenge_method=S256") != NULL);

    /* Verify Antigravity local language_server /auth/mint and ConnectRPC builders */
    csg_built_request_t mint_req;
    assert(csg_build_antigravity_auth_mint_request(54321u, "csrf_secret_tok", &mint_req) == 0);
    assert(strcmp(mint_req.url, "https://127.0.0.1:54321/auth/mint") == 0);
    assert(mint_req.headers.count == 3u);
    assert(strcmp(mint_req.headers.items[0].name, "Content-Type") == 0);
    assert(strcmp(mint_req.headers.items[1].name, "Content-Length") == 0);
    assert(strcmp(mint_req.headers.items[1].value, "2") == 0);
    assert(strcmp(mint_req.headers.items[2].name, "x-codeium-csrf-token") == 0);
    assert(strcmp(mint_req.headers.items[2].value, "csrf_secret_tok") == 0);
    assert(csg_header_list_find_exact(&mint_req.headers, "Origin") == NULL);

    csg_built_request_t rpc_req;
    assert(csg_build_antigravity_connect_rpc_request(
               54321u,
               "/exa.language_server_pb.LanguageServerService/GetUserStatus",
               "csrf_secret_tok",
               true,
               &rpc_req) == 0);
    assert(strcmp(rpc_req.url, "https://127.0.0.1:54321/exa.language_server_pb.LanguageServerService/GetUserStatus") == 0);
    assert(rpc_req.headers.count == 3u);
    assert(strcmp(rpc_req.headers.items[0].value, "application/proto") == 0);
    assert(strcmp(rpc_req.headers.items[1].name, "Connect-Protocol-Version") == 0);
    assert(strcmp(rpc_req.headers.items[1].value, "1") == 0);
    assert(strcmp(rpc_req.headers.items[2].name, "x-codeium-csrf-token") == 0);

    /* Loopback http:// discovery mode (httpsPort == 0, httpPort > 0) for /auth/mint */
    assert(csg_build_antigravity_auth_mint_request_ex(3000u, "csrf_http_tok", false, &mint_req) == 0);
    assert(strcmp(mint_req.url, "http://127.0.0.1:3000/auth/mint") == 0);
    assert(mint_req.headers.count == 3u);
    assert(strcmp(mint_req.headers.items[2].value, "csrf_http_tok") == 0);
    assert(csg_header_list_find_exact(&mint_req.headers, "Origin") == NULL);

    /* Streaming ConnectRPC over http:// (proto) */
    assert(csg_build_antigravity_connect_rpc_request_ex(
               3000u,
               "/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates",
               "csrf_http_tok",
               true,
               true,
               false,
               &rpc_req) == 0);
    assert(strcmp(rpc_req.url, "http://127.0.0.1:3000/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates") == 0);
    assert(rpc_req.headers.count == 3u);
    assert(strcmp(rpc_req.headers.items[0].name, "Content-Type") == 0);
    assert(strcmp(rpc_req.headers.items[0].value, "application/connect+proto") == 0);
    assert(strcmp(rpc_req.headers.items[1].name, "Connect-Protocol-Version") == 0);
    assert(strcmp(rpc_req.headers.items[1].value, "1") == 0);
    assert(strcmp(rpc_req.headers.items[2].name, "x-codeium-csrf-token") == 0);
    assert(strcmp(rpc_req.headers.items[2].value, "csrf_http_tok") == 0);

    /* Streaming ConnectRPC over https:// (json) */
    assert(csg_build_antigravity_connect_rpc_request_ex(
               54321u,
               "/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates",
               "csrf_secret_tok",
               false,
               true,
               true,
               &rpc_req) == 0);
    assert(strcmp(rpc_req.url, "https://127.0.0.1:54321/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates") == 0);
    assert(strcmp(rpc_req.headers.items[0].value, "application/connect+json") == 0);

    /* Unary ConnectRPC over http:// (json) */
    assert(csg_build_antigravity_connect_rpc_request_ex(
               3000u,
               "/exa.language_server_pb.LanguageServerService/GetUserStatus",
               "csrf_http_tok",
               false,
               false,
               false,
               &rpc_req) == 0);
    assert(strcmp(rpc_req.url, "http://127.0.0.1:3000/exa.language_server_pb.LanguageServerService/GetUserStatus") == 0);
    assert(strcmp(rpc_req.headers.items[0].value, "application/json") == 0);

    assert(csg_oauth_build_auth_request(
               CSG_PROVIDER_CLAUDE_CODE,
               0u,
               "state456",
               "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
               NULL,
               &auth) == 0);
    assert(strstr(auth.auth_url, "https://claude.com/cai/oauth/authorize?") == auth.auth_url);
    assert(strstr(auth.auth_url, "9d1c250a-e61b-44d9-88ed-5944d1962f5e") != NULL);

    assert(csg_oauth_build_auth_request(
               CSG_PROVIDER_MINIMAX_CODE,
               0u,
               "",
               "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
               "en",
               &auth) == 0);
    assert(strcmp(auth.auth_url, "https://account.minimax.io/oauth2/device/code") == 0);
    assert(strstr(auth.device_form_body, "client_id=mcode-public") != NULL);
    assert(strstr(auth.device_form_body, "audience=agent-backend") != NULL);

    char body[512];
    assert(csg_oauth_build_token_exchange_body(
               CSG_PROVIDER_MINIMAX_CODE,
               "dev_code_abc",
               NULL,
               "verifier_xyz",
               NULL,
               body,
               sizeof(body)) > 0);
    assert(strstr(body, "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code") != NULL);

    assert(csg_oauth_build_refresh_body(
               CSG_PROVIDER_MINIMAX_CODE,
               "ref_tok_123",
               NULL,
               body,
               sizeof(body)) > 0);
    assert(strstr(body, "grant_type=refresh_token") != NULL);
    assert(strstr(body, "audience=agent-backend") != NULL);

    printf("[PASS] test_oauth_and_pkce (RFC 7636 S256 + Antigravity/Claude/MiniMax flows)\n");
}

static void test_universal_tool_adapter(void) {
    /* 1. Antigravity run_command injects required WaitMsBeforeAsync + toolSummary */
    csg_param_kv_t run_in[2] = {
        { "command", "git status", false, false },
        { "timeout_sec", "not_a_number", true, false },
    };
    csg_tool_call_t native;
    assert(csg_adapter_to_native_call(CSG_PROVIDER_ANTIGRAVITY, CSG_TOOL_RUN_COMMAND, run_in, 2u, &native) == 0);
    assert(strcmp(native.name, "run_command") == 0);
    /* Invalid integer param timeout_sec must be dropped; WaitMsBeforeAsync + toolSummary injected. */
    assert(native.param_count == 3u);
    assert(strcmp(native.params[0].key, "CommandLine") == 0);
    assert(strcmp(native.params[1].key, "WaitMsBeforeAsync") == 0);
    assert(strcmp(native.params[1].value, "5000") == 0);
    assert(native.params[1].is_integer == true);
    assert(strcmp(native.params[2].key, "toolSummary") == 0);

    /* 2. Claude Code maps generic edit_file -> Edit (file_path, old_string, new_string) */
    csg_param_kv_t edit_in[3] = {
        { "path", "/tmp/a.c", false, false },
        { "old_text", "foo", false, false },
        { "new_text", "bar", false, false },
    };
    assert(csg_adapter_to_native_call(CSG_PROVIDER_CLAUDE_CODE, CSG_TOOL_EDIT_FILE, edit_in, 3u, &native) == 0);
    assert(strcmp(native.name, "Edit") == 0);
    assert(strcmp(native.params[0].key, "file_path") == 0);
    assert(strcmp(native.params[1].key, "old_string") == 0);
    assert(strcmp(native.params[2].key, "new_string") == 0);

    /* Round-trip back to canonical generic */
    csg_generic_tool_id_t gid;
    csg_tool_call_t generic_out;
    assert(csg_adapter_from_native_call(CSG_PROVIDER_CLAUDE_CODE, &native, &gid, &generic_out) == 0);
    assert(gid == CSG_TOOL_EDIT_FILE);
    assert(strcmp(generic_out.params[0].key, "path") == 0);
    assert(strcmp(generic_out.params[1].key, "old_text") == 0);
    assert(strcmp(generic_out.params[2].key, "new_text") == 0);

    /* 3. Gemini CLI maps edit_file -> replace + injects expected_replacements=1 */
    assert(csg_adapter_to_native_call(CSG_PROVIDER_GEMINI_CLI, CSG_TOOL_EDIT_FILE, edit_in, 3u, &native) == 0);
    assert(strcmp(native.name, "replace") == 0);
    assert(native.param_count == 4u);
    assert(strcmp(native.params[3].key, "expected_replacements") == 0);
    assert(strcmp(native.params[3].value, "1") == 0);
    assert(native.params[3].is_integer == true);

    /* 4. Freebuff maps run_command -> run_terminal_command, grep_search -> code_search */
    const char *fb_tools[CSG_TOOL_COUNT];
    size_t fb_count = csg_adapter_list_provider_tools(CSG_PROVIDER_FREEBUFF, fb_tools, CSG_TOOL_COUNT);
    assert(fb_count == 13u);
    assert(csg_adapter_resolve_native_name(CSG_PROVIDER_FREEBUFF, "run_terminal_command", &gid));
    assert(gid == CSG_TOOL_RUN_COMMAND);
    assert(csg_adapter_resolve_native_name(CSG_PROVIDER_FREEBUFF, "str_replace", &gid));
    assert(gid == CSG_TOOL_EDIT_FILE);

    printf("[PASS] test_universal_tool_adapter (1:1 tool lists, param renames, IDE extras, round-trip)\n");
}

static void test_primary_account_and_rotation(void) {
    csg_account_store_t store;
    csg_accounts_init(&store);

    /* Rotation-only store must NEVER be selected for IDE behaviors. */
    assert(csg_accounts_add(&store, "rot-1", "rot1@example.com", "Rot 1", "overflow", "google", CSG_ROLE_ROTATION, NULL));
    csg_account_t *rot = csg_accounts_find(&store, "rot-1");
    assert(rot != NULL);
    csg_account_seed_default_models(rot, 2000000000);

    csg_request_ctx_t ctx;
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "ya29.test";
    ctx.model_id = "gemini-3-pro";

    csg_built_request_t req;
    assert(csg_build_request_for_account(
               CSG_PROVIDER_ANTIGRAVITY, &ctx, CSG_REQ_PURPOSE_IDE, &store, 1000, &req) == -1);

    /* Add single CSG_ROLE_PRIMARY Google account. */
    assert(csg_accounts_add(&store, "pri-1", "primary@example.com", "Primary", "main", "google", CSG_ROLE_PRIMARY, NULL));
    csg_account_t *pri = csg_accounts_find(&store, "pri-1");
    assert(pri != NULL);
    csg_account_seed_default_models(pri, 2000000000);

    /* IDE request strictly binds to CSG_ROLE_PRIMARY and never rotates. */
    assert(csg_build_request_for_account(
               CSG_PROVIDER_ANTIGRAVITY, &ctx, CSG_REQ_PURPOSE_IDE, &store, 1000, &req) == 0);
    assert(req.has_account_binding == true);
    assert(req.account_role == CSG_ROLE_PRIMARY);
    assert(req.used_rotation == false);
    assert(strcmp(req.account_id, "pri-1") == 0);
    assert(strcmp(req.account_email, "primary@example.com") == 0);

    /* Cool down primary on 429: IDE still binds to primary, inference rotates to rot-1. */
    assert(csg_accounts_record_result(&store, "pri-1", "gemini-3-pro", 429, 1000, 60));
    assert(csg_build_request_for_account(
               CSG_PROVIDER_ANTIGRAVITY, &ctx, CSG_REQ_PURPOSE_IDE, &store, 1010, &req) == 0);
    assert(req.account_role == CSG_ROLE_PRIMARY);
    assert(req.used_rotation == false);

    assert(csg_build_request_for_account(
               CSG_PROVIDER_ANTIGRAVITY, &ctx, CSG_REQ_PURPOSE_INFERENCE, &store, 1010, &req) == 0);
    assert(req.account_role == CSG_ROLE_ROTATION);
    assert(req.used_rotation == true);
    assert(strcmp(req.account_id, "rot-1") == 0);

    printf("[PASS] test_primary_account_and_rotation (single-primary IDE invariant + 429 inference rotation)\n");
}

static void test_custom_models_adapter_table(void) {
    csg_custom_model_registry_t reg;
    csg_adapter_custom_registry_init(&reg);

    csg_imported_model_t imported[4];
    memset(imported, 0, sizeof(imported));

    snprintf(imported[0].model_name, sizeof(imported[0].model_name), "MiniMax-M4");
    snprintf(imported[0].display_name, sizeof(imported[0].display_name), "MiniMax M4");
    snprintf(imported[0].api_provider, sizeof(imported[0].api_provider), "minimax");
    imported[0].max_tokens = 200000;
    imported[0].supports_tool_calls = true;

    snprintf(imported[1].model_name, sizeof(imported[1].model_name), "claude-opus-4-6-thinking");
    snprintf(imported[1].display_name, sizeof(imported[1].display_name), "Claude Opus 4.6");
    snprintf(imported[1].api_provider, sizeof(imported[1].api_provider), "anthropic");
    imported[1].max_tokens = 200000;
    imported[1].supports_tool_calls = true;

    snprintf(imported[2].model_name, sizeof(imported[2].model_name), "gemini-3-flash");
    snprintf(imported[2].display_name, sizeof(imported[2].display_name), "Gemini 3 Flash");
    snprintf(imported[2].api_provider, sizeof(imported[2].api_provider), "google");
    imported[2].max_tokens = 1000000;
    imported[2].supports_tool_calls = true;

    snprintf(imported[3].model_name, sizeof(imported[3].model_name), "freebuff-sonnet");
    snprintf(imported[3].display_name, sizeof(imported[3].display_name), "Freebuff Sonnet");
    snprintf(imported[3].api_provider, sizeof(imported[3].api_provider), "freebuff");
    imported[3].max_tokens = 200000;
    imported[3].supports_tool_calls = true;

    assert(csg_adapter_register_imported_models(&reg, imported, 4u) == 4u);
    assert(csg_adapter_find_custom_model(&reg, "MiniMax-M4")->provider_id == CSG_PROVIDER_MINIMAX_CODE);
    assert(csg_adapter_find_custom_model(&reg, "MiniMax-M4")->account_role == CSG_ROLE_ROTATION);
    assert(csg_adapter_find_custom_model(&reg, "claude-opus-4-6-thinking")->provider_id == CSG_PROVIDER_CLAUDE_CODE);
    assert(csg_adapter_find_custom_model(&reg, "gemini-3-flash")->provider_id == CSG_PROVIDER_ANTIGRAVITY);
    assert(csg_adapter_find_custom_model(&reg, "gemini-3-flash")->account_role == CSG_ROLE_PRIMARY);

    csg_param_kv_t edit_in[3] = {
        { "path", "/tmp/x.c", false, false },
        { "old_text", "a", false, false },
        { "new_text", "b", false, false },
    };
    csg_tool_call_t native;
    assert(csg_adapter_to_native_call_for_model(&reg, "claude-opus-4-6-thinking", CSG_TOOL_EDIT_FILE, edit_in, 3u, &native) == 0);
    assert(strcmp(native.name, "Edit") == 0);
    assert(csg_adapter_to_native_call_for_model(&reg, "freebuff-sonnet", CSG_TOOL_EDIT_FILE, edit_in, 3u, &native) == 0);
    assert(strcmp(native.name, "str_replace") == 0);
    assert(csg_adapter_to_native_call_for_model(&reg, "MiniMax-M4", CSG_TOOL_EDIT_FILE, edit_in, 3u, &native) == 0);
    assert(strcmp(native.name, "edit_file") == 0);

    printf("[PASS] test_custom_models_adapter_table (imported custom models -> first-class provider tool bindings)\n");
}

static void test_caching_and_harness_drift(void) {
    /* 1. Caching headers on ETag/If-None-Match capable providers */
    csg_request_ctx_t ctx;
    csg_built_request_t req;
    memset(&ctx, 0, sizeof(ctx));
    ctx.access_token = "ya29.cache_test";
    ctx.if_none_match = "W/\"model-catalog-v42\"";
    ctx.cache_control = "no-cache";
    assert(csg_build_request(CSG_PROVIDER_ANTIGRAVITY, &ctx, &req) == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "If-None-Match"), "W/\"model-catalog-v42\"") == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "Cache-Control"), "no-cache") == 0);

    /* Prompt caching metadata checks */
    const csg_provider_spec_t *claude = csg_provider_get(CSG_PROVIDER_CLAUDE_CODE);
    assert(claude->caching.prompt_cache_max_breakpoints == 4u);
    assert(strcmp(claude->caching.prompt_cache_type, "ephemeral") == 0);
    assert(strcmp(claude->caching.client_cache_key_header, "x-claude-code-session-id") == 0);
    const csg_provider_spec_t *minimax = csg_provider_get(CSG_PROVIDER_MINIMAX_CODE);
    assert(strcmp(minimax->caching.client_cache_key_header, "X-Mavis-Session-Id") == 0);

    /* 2. Negative harness-drift checks: version drift or header order swap MUST fail spec match. */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.access_token = "sk-ant-oat01-test-token";
    ctx.os_name = "linux";
    ctx.arch_name = "x64";
    ctx.node_version = "v22.14.0";
    ctx.cli_version = "9.9.9-drifted";
    assert(csg_build_request(CSG_PROVIDER_CLAUDE_CODE, &ctx, &req) == 0);
    assert(matches_spec_bool("docs/providers/claude-code.headers.spec", &req.headers) == false);

    /* Valid Claude request, then swap two headers -> order check MUST reject it. */
    ctx.cli_version = "2.1.333";
    assert(csg_build_request(CSG_PROVIDER_CLAUDE_CODE, &ctx, &req) == 0);
    assert(matches_spec_bool("docs/providers/claude-code.headers.spec", &req.headers) == true);
    csg_http_header_t tmp = req.headers.items[0];
    req.headers.items[0] = req.headers.items[1];
    req.headers.items[1] = tmp;
    assert(matches_spec_bool("docs/providers/claude-code.headers.spec", &req.headers) == false);

    printf("[PASS] test_caching_and_harness_drift (caching headers + negative order/version drift checks)\n");
}

static void test_freebuff_request_and_error_classification(void) {
    csg_request_ctx_t ctx;
    csg_built_request_t req;

    /* Non-stream with access_token fallback sets is_oauth */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = false;
    ctx.access_token = "fb_oauth_tok";
    assert(csg_build_request(CSG_PROVIDER_FREEBUFF, &ctx, &req) == 0);
    assert(req.is_oauth == true);
    assert(strcmp(req.url, "https://api.codebuff.com/v1/chat/completions") == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "Accept"), "application/json") == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "User-Agent"), "freebuff/1.0") == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "Authorization"), "Bearer fb_oauth_tok") == 0);

    /* Explicit api_key takes precedence and is_oauth stays false */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    ctx.api_key = "fb_api_key";
    ctx.access_token = "fb_oauth_tok";
    assert(csg_build_request(CSG_PROVIDER_FREEBUFF, &ctx, &req) == 0);
    assert(req.is_oauth == false);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "Accept"), "text/event-stream") == 0);
    assert(strcmp(csg_header_list_find_exact(&req.headers, "Authorization"), "Bearer fb_api_key") == 0);

    /* Without credentials, Authorization header is omitted */
    memset(&ctx, 0, sizeof(ctx));
    ctx.is_stream = true;
    assert(csg_build_request(CSG_PROVIDER_FREEBUFF, &ctx, &req) == 0);
    assert(req.is_oauth == false);
    assert(csg_header_list_find_exact(&req.headers, "Authorization") == NULL);

    /* HTTP status / quota / suspension classification */
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 200, "{}") == CSG_PROV_ERR_NONE);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 200, "{\"content\":\"quota suspended\"}") == CSG_PROV_ERR_NONE);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 401, "{\"error\":\"unauthorized\"}") == CSG_PROV_ERR_AUTH_EXPIRED);
    assert(strcmp(csg_provider_error_kind_name(CSG_PROV_ERR_AUTH_EXPIRED), "authExpired") == 0);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 402, "{\"error\":\"payment required\"}") == CSG_PROV_ERR_QUOTA_EXHAUSTED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, "{\"error\":\"account suspended\"}") == CSG_PROV_ERR_SUSPENDED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, "{\"status\":\"banned\"}") == CSG_PROV_ERR_SUSPENDED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, "{\"error\":\"account_suspended\"}") == CSG_PROV_ERR_SUSPENDED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, "{\"error\":\"forbidden\"}") == CSG_PROV_ERR_AUTH_EXPIRED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, "{}") == CSG_PROV_ERR_AUTH_EXPIRED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 403, NULL) == CSG_PROV_ERR_AUTH_EXPIRED);
    assert(strcmp(csg_provider_error_kind_name(CSG_PROV_ERR_SUSPENDED), "suspended") == 0);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 429, "{\"error\":\"too many requests\"}") == CSG_PROV_ERR_RATE_LIMITED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 429, NULL) == CSG_PROV_ERR_RATE_LIMITED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 429, "{\"error\":\"insufficient_quota\"}") == CSG_PROV_ERR_QUOTA_EXHAUSTED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 429, "{\"message\":\"usage_limit reached\"}") == CSG_PROV_ERR_QUOTA_EXHAUSTED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 429, "{\"message\":\"out of credit\"}") == CSG_PROV_ERR_QUOTA_EXHAUSTED);
    assert(csg_classify_provider_http_error(CSG_PROVIDER_FREEBUFF, 500, "{}") == CSG_PROV_ERR_OTHER);
    printf("[PASS] test_freebuff_request_and_error_classification\n");
}

static void test_freebuff_json_and_sse_parsing(void) {
    char out[256];
    csg_sse_parse_result_t res;

    /* 1. Standard JSON completion with escapes + unrelated nested content */
    const char *json_ok =
        "{\"id\":\"cmpl-1\",\"choices\":[{\"index\":0,\"message\":{\"role\":\"assistant\","
        "\"tool_calls\":[{\"content\":\"ignored\"}],\"content\":\"Hi \\\"A\\\"\\n\\u0042\\\\!\"},"
        "\"finish_reason\":\"stop\"}],\"usage\":{\"content\":\"also_ignored\"}}";
    assert(csg_parse_freebuff_json_response(json_ok, strlen(json_ok), out, sizeof(out), &res) == 0);
    assert(!res.has_error);
    assert(!res.truncated);
    assert(res.chunk_count == 1u);
    assert(strcmp(out, "Hi \"A\"\nB\\!") == 0);
    assert(strcmp(res.finish_reason, "stop") == 0);

    /* 2. JSON error object and flat error string */
    const char *json_quota = "{\"error\":{\"message\":\"No quota left\",\"code\":\"insufficient_quota\"}}";
    assert(csg_parse_freebuff_json_response(json_quota, strlen(json_quota), out, sizeof(out), &res) == 0);
    assert(res.has_error);
    assert(res.error_kind == CSG_PROV_ERR_QUOTA_EXHAUSTED);
    assert(strcmp(res.error_message, "No quota left") == 0);

    const char *json_susp = "{\"error\":\"account_suspended\"}";
    assert(csg_parse_freebuff_json_response(json_susp, strlen(json_susp), out, sizeof(out), &res) == 0);
    assert(res.has_error);
    assert(res.error_kind == CSG_PROV_ERR_SUSPENDED);
    assert(strcmp(res.error_message, "account_suspended") == 0);

    /* 3. Truncation and malformed JSON fail closed */
    char tiny[5];
    assert(csg_parse_freebuff_json_response(json_ok, strlen(json_ok), tiny, sizeof(tiny), &res) == 0);
    assert(res.truncated);
    assert(strcmp(tiny, "Hi \"") == 0);
    const char *bad_json = "{\"choices\":[";
    assert(csg_parse_freebuff_json_response(bad_json, strlen(bad_json), out, sizeof(out), &res) == -1);

    /* 4. Multi-chunk SSE stream with comments, CRLF, no-space data:, and [DONE] */
    const char *sse_ok =
        ": keepalive\r\n"
        "event: message\r\n"
        "data: {\"choices\":[{\"index\":0,\"delta\":{\"role\":\"assistant\",\"content\":\"Hel\"},\"finish_reason\":null}]}\r\n"
        "\r\n"
        "data:{\"choices\":[{\"index\":0,\"delta\":{\"content\":\"lo!\"},\"finish_reason\":\"stop\"}]}\n"
        "\n"
        "data: [DONE]\n";
    assert(csg_parse_freebuff_sse_response(sse_ok, strlen(sse_ok), out, sizeof(out), &res) == 0);
    assert(!res.has_error);
    assert(res.saw_done);
    assert(res.chunk_count == 2u);
    assert(strcmp(out, "Hello!") == 0);
    assert(strcmp(res.finish_reason, "stop") == 0);

    /* 5. Embedded error chunk inside SSE stream */
    const char *sse_err =
        "data: {\"choices\":[{\"delta\":{\"content\":\"partial\"}}]}\n"
        "data: {\"error\":{\"message\":\"rate_limit exceeded\"}}\n"
        "data: [DONE]\n";
    assert(csg_parse_freebuff_sse_response(sse_err, strlen(sse_err), out, sizeof(out), &res) == 0);
    assert(res.has_error);
    assert(res.error_kind == CSG_PROV_ERR_RATE_LIMITED);
    assert(!res.saw_done);
    assert(strcmp(out, "partial") == 0);

    /* 6. Corrupt SSE JSON chunk returns -1 */
    const char *sse_bad = "data: {not-json}\n";
    assert(csg_parse_freebuff_sse_response(sse_bad, strlen(sse_bad), out, sizeof(out), &res) == -1);

    printf("[PASS] test_freebuff_json_and_sse_parsing\n");
}

static void test_freebuff_token_expiry_bounds(void) {
    csg_cred_store_t store;
    csg_cred_store_init(&store);
    uint8_t pk[32];
    memset(pk, 0x42, sizeof(pk));
    assert(csg_cred_trust_device(&store, "dev-1", "laptop", pk, 1000) == CSG_CRED_OK);

    /* Reject negative now_sec, TTL overflow, and control/space in refresh_token */
    assert(csg_cred_put_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok", "fb_ref", "", -1, 60) == CSG_CRED_ERR_INVALID_ARG);
    assert(csg_cred_put_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok", "fb_ref", "", 1000, INT64_MAX) == CSG_CRED_ERR_INVALID_ARG);
    assert(csg_cred_put_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok", "bad ref", "", 1000, 60) == CSG_CRED_ERR_INVALID_ARG);

    /* Valid put -> active before expiry -> expired at exact boundary */
    char tok[128];
    assert(csg_cred_put_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok_1", "fb_ref_1", "", 1000, 60) == CSG_CRED_OK);
    assert(csg_cred_get_active_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", -1, tok, sizeof(tok)) == CSG_CRED_ERR_INVALID_ARG);
    assert(csg_cred_get_active_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", 1059, tok, sizeof(tok)) == CSG_CRED_OK);
    assert(strcmp(tok, "fb_tok_1") == 0);
    assert(csg_cred_get_active_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", 1060, tok, sizeof(tok)) == CSG_CRED_ERR_TOKEN_EXPIRED);

    /* Refresh guards overflow and invalid refresh_token, then restores active token */
    assert(csg_cred_refresh_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok_2", "fb_ref_2", 1060, INT64_MAX) == CSG_CRED_ERR_INVALID_ARG);
    assert(csg_cred_refresh_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok_2", "bad\nref", 1060, 120) == CSG_CRED_ERR_INVALID_ARG);
    assert(csg_cred_refresh_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", "fb_tok_2", "fb_ref_2", 1060, 120) == CSG_CRED_OK);
    assert(csg_cred_get_active_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", 1179, tok, sizeof(tok)) == CSG_CRED_OK);
    assert(strcmp(tok, "fb_tok_2") == 0);
    assert(csg_cred_get_active_token(&store, CSG_PROVIDER_FREEBUFF, "acct-1", "dev-1", 1180, tok, sizeof(tok)) == CSG_CRED_ERR_TOKEN_EXPIRED);

    csg_cred_store_wipe(&store);
    printf("[PASS] test_freebuff_token_expiry_bounds\n");
}

int main(void) {
    assert(csg_provider_count() == 11u);
    assert(csg_provider_count() == (size_t)CSG_PROVIDER_COUNT);
    assert(csg_provider_find_by_slug("claude-code")->id == CSG_PROVIDER_CLAUDE_CODE);
    assert(csg_provider_find_by_slug("minimax-code")->id == CSG_PROVIDER_MINIMAX_CODE);
    assert(csg_provider_find_by_slug("anthropic")->id == CSG_PROVIDER_ANTHROPIC);
    assert(csg_provider_find_by_slug("openai")->id == CSG_PROVIDER_OPENAI);
    assert(csg_provider_find_by_slug("openrouter")->id == CSG_PROVIDER_OPENROUTER);
    assert(csg_provider_find_by_slug("custom-openai")->id == CSG_PROVIDER_CUSTOM_OPENAI);

    /* Verify request builder for the 4 Wave 65 providers */
    {
        csg_request_ctx_t w65;
        csg_built_request_t req;
        memset(&w65, 0, sizeof(w65));
        w65.is_stream = true;
        w65.api_key = "sk-ant-test-key";
        assert(csg_build_request(CSG_PROVIDER_ANTHROPIC, &w65, &req) == 0);
        assert(strcmp(req.url, "https://api.anthropic.com/v1/messages") == 0);
        assert(strcmp(csg_header_list_find_exact(&req.headers, "x-api-key"), "sk-ant-test-key") == 0);
        assert(strcmp(csg_header_list_find_exact(&req.headers, "anthropic-version"), "2023-06-01") == 0);

        w65.api_key = "sk-openai-test";
        assert(csg_build_request(CSG_PROVIDER_OPENAI, &w65, &req) == 0);
        assert(strcmp(req.url, "https://api.openai.com/v1/chat/completions") == 0);
        assert(strcmp(csg_header_list_find_exact(&req.headers, "Authorization"), "Bearer sk-openai-test") == 0);

        w65.api_key = "sk-or-test";
        assert(csg_build_request(CSG_PROVIDER_OPENROUTER, &w65, &req) == 0);
        assert(strcmp(req.url, "https://openrouter.ai/api/v1/chat/completions") == 0);
        assert(strcmp(csg_header_list_find_exact(&req.headers, "X-Title"), "CantSeeGravity") == 0);

        w65.api_key = "sk-estro-test";
        w65.base_url_override = "https://estro.local:8443/";
        assert(csg_build_request(CSG_PROVIDER_CUSTOM_OPENAI, &w65, &req) == 0);
        assert(strcmp(req.url, "https://estro.local:8443/v1/chat/completions") == 0);
        assert(strcmp(csg_header_list_find_exact(&req.headers, "Authorization"), "Bearer sk-estro-test") == 0);
    }

    test_header_specs_exact();
    test_oauth_and_pkce();
    test_universal_tool_adapter();
    test_primary_account_and_rotation();
    test_custom_models_adapter_table();
    test_caching_and_harness_drift();
    test_freebuff_request_and_error_classification();
    test_freebuff_json_and_sse_parsing();
    test_freebuff_token_expiry_bounds();
    printf("ALL PROVIDER & ADAPTER TESTS PASSED\n");
    return 0;
}
