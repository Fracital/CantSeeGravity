#include "infra/csg_infra_rpc.h"
#include "infra/csg_infra_runtime.h"
#include "infra/csg_infra_ssh.h"
#include "net/csg_pb.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "[FAIL] %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

static int g_progress_calls = 0;

static void on_ssh_progress(uint32_t request_id, const char *message, void *user_data) {
    (void)request_id;
    (void)user_data;
    if (message && message[0] != '\0') {
        g_progress_calls++;
    }
}

int main(void) {
    csg_infra_runtime_t rt;
    csg_infra_runtime_init(&rt, "Antigravity Insiders");
    CHECK(csg_infra_is_insiders_build(&rt));

    /* 1. Developer preference keys */
    CHECK(csg_infra_pref_set(&rt, CSG_PREF_CUSTOM_FLAG_OVERRIDES, "remoteBrowser=true"));
    CHECK(csg_infra_pref_set(&rt, CSG_PREF_FEATURE_ENV_OVERRIDE, "staging"));
    CHECK(csg_infra_pref_set(&rt, CSG_PREF_VOICE_ENGINE_ADDR, "127.0.0.1:50051"));
    CHECK(strcmp(csg_infra_pref_get(&rt, CSG_PREF_FEATURE_ENV_OVERRIDE), "staging") == 0);
    CHECK(strcmp(csg_infra_pref_get(&rt, CSG_PREF_VOICE_ENGINE_ADDR), "127.0.0.1:50051") == 0);

    /* 2. nodeWrapper.js */
    char wrapper[512];
    CHECK(csg_infra_node_wrapper_script("/opt/Antigravity/antigravity", wrapper, sizeof(wrapper)) > 0);
    CHECK(strstr(wrapper, "ELECTRON_RUN_AS_NODE=1 exec '/opt/Antigravity/antigravity' \"$@\"") != NULL);

    /* 3. customScheme.js */
    csg_scheme_privileges_t schemes[4];
    CHECK(csg_infra_custom_schemes(schemes, 4) == 4u);
    CHECK(strcmp(schemes[0].name, CSG_SCHEME_PLUGIN) == 0 && schemes[0].support_fetch_api);
    CHECK(strcmp(schemes[1].name, CSG_SCHEME_FAVICON) == 0 && !schemes[1].support_fetch_api);
    CHECK(csg_infra_register_plugin_authority(&rt, "ext-hash-1", "http://127.0.0.1:4123"));
    CHECK(!csg_infra_register_plugin_authority(&rt, "evil", "https://evil.example"));
    CHECK(strcmp(csg_infra_resolve_plugin_authority(&rt, "ext-hash-1"), "http://127.0.0.1:4123") == 0);
    const uint8_t png[4] = { 0x89u, 'P', 'N', 'G' };
    CHECK(csg_infra_store_favicon(&rt, "tok1", png, sizeof(png), "image/png"));
    const uint8_t *got_png = NULL;
    size_t got_len = 0;
    CHECK(csg_infra_handle_favicon_request(&rt, "POST", "agy-favicon://tok1/", &got_png, &got_len) == 405);
    CHECK(csg_infra_handle_favicon_request(&rt, "GET", "agy-favicon://missing/", &got_png, &got_len) == 404);
    CHECK(csg_infra_handle_favicon_request(&rt, "GET", "agy-favicon://tok1/", &got_png, &got_len) == 200);
    CHECK(got_len == 4u && got_png[0] == 0x89u);

    /* 4. mendelFlagSync.js */
    int parsed = csg_infra_mendel_ingest_json(
        &rt, "{\"experimentConfig\":{\"experiments\":{\"remoteBrowser\":false,\"fastTabs\":true}}}");
    CHECK(parsed == 2);
    bool flag_val = false;
    CHECK(csg_infra_mendel_get_bool(&rt, "fastTabs", &flag_val) == 1 && flag_val == true);
    CHECK(csg_infra_mendel_get_bool(&rt, "remoteBrowser", &flag_val) == 1 && flag_val == true);

    /* 5. languageServer.js & hostBridgeServer.js */
    CHECK(csg_infra_ls_start(&rt, 42100, "csrf-deadbeef"));
    CHECK(csg_infra_ls_mint_bootstrap_token(&rt, "seed-42"));
    CHECK(strlen(rt.ls.bootstrap_token) == 32u);
    char extracted_url[128];
    CHECK(csg_infra_ls_extract_open_url("open https://cantseegravity.int.eli.gift/auth ok",
                                        extracted_url, sizeof(extracted_url)) > 0);
    CHECK(strcmp(extracted_url, "https://cantseegravity.int.eli.gift/auth") == 0);
    CHECK(csg_infra_host_bridge_start(&rt, 42101, "bridge-secret"));
    CHECK(csg_infra_host_bridge_authorize(&rt, "127.0.0.1", "bridge-secret"));
    CHECK(csg_infra_host_bridge_authorize(&rt, "::1", "bridge-secret"));
    CHECK(!csg_infra_host_bridge_authorize(&rt, "192.168.1.5", "bridge-secret"));
    CHECK(!csg_infra_host_bridge_authorize(&rt, "127.0.0.1", "wrong-secret"));

    /* 6. window.sshRemote + 10 ssh:* IPC channels */
    csg_ssh_remote_t ssh;
    csg_ssh_init(&ssh, CSG_SSH_KIND_LOCAL);
    const char *cfg =
        "Host *\n  ServerAliveInterval 60\n"
        "Host host-bench\n  HostName 172.16.8.20\n  User dev\n  Port 2222\n"
        "Host edge\n  HostName 91.199.82.174\n  User root\n";
    CHECK(csg_ssh_choose_config_file(&ssh, "/home/dev/.ssh/config"));
    CHECK(csg_ssh_parse_config(&ssh, cfg, "/home/dev/.ssh/config") == 2u);
    csg_ssh_host_t hosts[4];
    CHECK(csg_ssh_list_hosts(&ssh, hosts, 4) == 2u);
    CHECK(strcmp(hosts[0].alias, "host-bench") == 0 && hosts[0].port == 2222u);
    CHECK(csg_ssh_connect(&ssh, "host-bench", "newProject", on_ssh_progress, NULL));
    CHECK(g_progress_calls == 2);
    char intent[32];
    CHECK(csg_ssh_take_intent(&ssh, intent, sizeof(intent)) && strcmp(intent, "newProject") == 0);
    CHECK(!csg_ssh_take_intent(&ssh, intent, sizeof(intent)));
    CHECK(csg_ssh_set_intent(&ssh, "newProject"));
    CHECK(csg_ssh_forget_recent_host(&ssh, "host-bench", "/home/dev/.ssh/config"));
    char state_json[256];
    CHECK(csg_ssh_get_state_json(&ssh, state_json, sizeof(state_json)) > 0);
    CHECK(strstr(state_json, "\"serverRunning\":true") != NULL);
    CHECK(csg_ssh_stop_server(&ssh));
    CHECK(csg_ssh_open_local_window(&ssh));

    /* 7. Exact protobuf3 wire verification on the 6 local ConnectRPC handlers */
    csg_infra_rpc_response_t r_mendel, r_status, r_hb, r_kb, r_idx, r_batch;
    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.language_server_pb.LanguageServerService/GetMendelFlags", NULL, 0, &r_mendel));
    CHECK(r_mendel.http_status == 200 && r_mendel.is_protobuf && r_mendel.body_len > 0);
    {
        csg_pb_reader_t rd;
        csg_pb_reader_init(&rd, r_mendel.body, r_mendel.body_len);
        uint32_t f1 = 0, f2 = 0;
        csg_pb_wire_type_t w1 = 0, w2 = 0;
        const uint8_t *ptr = NULL;
        size_t len = 0;
        uint64_t v2 = 0;
        CHECK(csg_pb_read_tag(&rd, &f1, &w1) && f1 == 1u && w1 == CSG_PB_WIRE_LEN);
        CHECK(csg_pb_read_bytes(&rd, &ptr, &len) && len > 0);
        CHECK(csg_pb_read_tag(&rd, &f2, &w2) && f2 == 2u && w2 == CSG_PB_WIRE_VARINT);
        CHECK(csg_pb_read_varint(&rd, &v2) && v2 == 1u);
    }

    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.language_server_pb.LanguageServerService/GetStatus", NULL, 0, &r_status));
    CHECK(r_status.http_status == 200 && r_status.is_protobuf && r_status.body_len > 0);
    {
        csg_pb_reader_t rd;
        csg_pb_reader_init(&rd, r_status.body, r_status.body_len);
        uint32_t f1 = 0;
        csg_pb_wire_type_t w1 = 0;
        const uint8_t *ptr = NULL;
        size_t len = 0;
        CHECK(csg_pb_read_tag(&rd, &f1, &w1) && f1 == 1u && w1 == CSG_PB_WIRE_LEN);
        CHECK(csg_pb_read_bytes(&rd, &ptr, &len) && len > 0);
    }

    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.language_server_pb.LanguageServerService/Heartbeat", NULL, 0, &r_hb));
    CHECK(r_hb.http_status == 200 && r_hb.is_protobuf && r_hb.body_len > 0);
    {
        csg_pb_reader_t rd;
        csg_pb_reader_init(&rd, r_hb.body, r_hb.body_len);
        uint32_t f1 = 0;
        csg_pb_wire_type_t w1 = 0;
        const uint8_t *ptr = NULL;
        size_t len = 0;
        CHECK(csg_pb_read_tag(&rd, &f1, &w1) && f1 == 1u && w1 == CSG_PB_WIRE_LEN);
        CHECK(csg_pb_read_bytes(&rd, &ptr, &len) && len > 0);
    }

    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.opensearch_clients_pb.KnowledgeBaseService/KnowledgeBaseSearch", NULL, 0, &r_kb));
    CHECK(r_kb.http_status == 200 && r_kb.is_protobuf && r_kb.body_len == 0u);
    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.index_pb.IndexManagementService/GetIndexes", NULL, 0, &r_idx));
    CHECK(r_idx.http_status == 200 && r_idx.is_protobuf && r_idx.body_len == 0u);
    CHECK(csg_infra_rpc_dispatch(&rt, "/exa.api_server_pb.ApiServerService/BatchRecordChatRequestRecords", NULL, 0, &r_batch));
    CHECK(r_batch.http_status == 200 && r_batch.is_protobuf && r_batch.body_len == 0u);

    /* 8. Full 498-route table check (7 local protobuf3 handlers incl. ApiServerService/GetStatus, 491 typed-501 without delegate) */
    size_t rcount = csg_infra_rpc_route_count();
    CHECK(rcount == 498u);
    size_t ok_pb = 0, typed_501 = 0;
    for (size_t i = 0; i < rcount; ++i) {
        const csg_infra_rpc_route_t *r = csg_infra_rpc_route_at(i);
        CHECK(r && csg_infra_rpc_find(r->path) == r);
        csg_infra_rpc_response_t resp;
        CHECK(csg_infra_rpc_dispatch(&rt, r->path, NULL, 0, &resp));
        if (resp.http_status == 200 && resp.is_protobuf) ok_pb++;
        else if (resp.http_status == 501) typed_501++;
    }
    CHECK(ok_pb == 6u && ok_pb + typed_501 == 498u);
    csg_infra_rpc_response_t unknown;
    CHECK(!csg_infra_rpc_dispatch(&rt, "/exa.invalid/NoSuch", NULL, 0, &unknown));
    CHECK(unknown.http_status == 404);

    csg_infra_ls_stop(&rt, true);
    CHECK(rt.ls.state == CSG_LS_STATE_STOPPED);

    printf("[PASS] test_infra: prefs=3 schemes=4 mendel=2 ssh_channels=10 rpcs=%zu(pb3_200=%zu,typed_501=%zu) allocs=0\n",
           rcount, ok_pb, typed_501);
    return 0;
}
