#include "csg_mobile.h"
#include "csg_qr.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                          \
    do {                                                                     \
        if (!(cond)) {                                                       \
            fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);  \
            exit(1);                                                         \
        }                                                                    \
    } while (0)

#if defined(__linux__)
static long read_vm_rss_kib(void) {
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return -1;
    char line[256];
    long rss = -1;
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, "VmRSS:", 6) == 0) {
            if (sscanf(line + 6, "%ld", &rss) == 1) break;
        }
    }
    fclose(f);
    return rss;
}
#endif

static uint8_t g_tx_buf[2048];
static size_t g_tx_len = 0u;

static int mock_net_send(void *ctx, const uint8_t *data, size_t len) {
    (void)ctx;
    if (len > sizeof(g_tx_buf)) return -1;
    memcpy(g_tx_buf, data, len);
    g_tx_len = len;
    return (int)len;
}

static int mock_net_recv(void *ctx, uint8_t *out_buf, size_t out_cap) {
    (void)ctx;
    (void)out_buf;
    (void)out_cap;
    return 0;
}

static void test_hkdf_rfc5869_and_channel_binding(void) {
    /* RFC 5869 Test Case 1 (SHA-256) */
    uint8_t ikm[22];
    memset(ikm, 0x0bu, sizeof(ikm));
    const uint8_t salt[13] = {
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06,
        0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c
    };
    const uint8_t info[10] = {
        0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9
    };
    const uint8_t expected[42] = {
        0x3c, 0xb2, 0x5f, 0x25, 0xfa, 0xac, 0xd5, 0x7a,
        0x90, 0x43, 0x4f, 0x64, 0xd0, 0x36, 0x2f, 0x2a,
        0x2d, 0x2d, 0x0a, 0x90, 0xcf, 0x1a, 0x5a, 0x4c,
        0x5d, 0xb0, 0x2d, 0x56, 0xec, 0xc4, 0xc5, 0xbf,
        0x34, 0x00, 0x72, 0x08, 0xd5, 0xb8, 0x87, 0x18,
        0x58, 0x65
    };
    uint8_t okm[42];
    CHECK(csg_hkdf_sha256(salt, sizeof(salt), ikm, sizeof(ikm), info, sizeof(info), okm, sizeof(okm)));
    CHECK(memcmp(okm, expected, sizeof(expected)) == 0);

    uint8_t bind_a[32], bind_b[32];
    const uint8_t fp[16] = {1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16};
    const uint8_t nonce[12] = {9,8,7,6,5,4,3,2,1,0,1,2};
    CHECK(csg_mesh_build_channel_binding(fp, sizeof(fp), nonce, sizeof(nonce), bind_a));
    CHECK(csg_mesh_build_channel_binding(fp, sizeof(fp), nonce, sizeof(nonce), bind_b));
    CHECK(memcmp(bind_a, bind_b, 32u) == 0);

    /* Verify exact IDA-recovered sub_14C53D canonical sorted transcript */
    uint8_t tr_a[128], tr_b[128];
    const uint8_t challenge[] = "nonce-1";
    size_t na = csg_mesh_encode_channel_binding_transcript(
        challenge, 7u, "sha-256:BB", "sha-256:AA", tr_a, sizeof(tr_a)
    );
    size_t nb = csg_mesh_encode_channel_binding_transcript(
        challenge, 7u, "sha-256:AA", "sha-256:BB", tr_b, sizeof(tr_b)
    );
    CHECK(na == 7u + 10u + 10u + 16u);
    CHECK(na == nb);
    CHECK(memcmp(tr_a, tr_b, na) == 0);
    /* Outer length prefix for challenge == 7 (big-endian) */
    CHECK(tr_a[0] == 0u && tr_a[1] == 0u && tr_a[2] == 0u && tr_a[3] == 7u);
    /* Fingerprints block length == 10 + 10 + 8 == 28 (0x1c) */
    CHECK(tr_a[11] == 0u && tr_a[12] == 0u && tr_a[13] == 0u && tr_a[14] == 28u);
}

static void test_mesh_codec_and_auth_strip(void) {
    const char *raw_hdrs =
        "Content-Type: application/grpc+proto\r\n"
        "Authorization: Bearer secret-token\r\n"
        "X-Agy-Client: mobile\r\n"
        "Proxy-Authorization: Basic abc\r\n";
    char clean[256];
    size_t n = csg_mesh_strip_auth_headers(raw_hdrs, strlen(raw_hdrs), clean, sizeof(clean));
    CHECK(n > 0u);
    CHECK(strstr(clean, "Authorization") == NULL);
    CHECK(strstr(clean, "secret-token") == NULL);
    CHECK(strstr(clean, "X-Agy-Client: mobile") != NULL);

    uint8_t wire[128];
    const uint8_t body[] = "{\"ok\":true}";
    csg_mesh_frame_hdr_t tx = {
        CSG_MESH_FRAME_MAGIC, 42u, 1u, CSG_MESH_FLAG_FINAL,
        CSG_MESH_FRAME_REQ_CHUNK, 0u, (uint16_t)(sizeof(body) - 1u)
    };
    size_t wn = csg_mesh_encode_frame(&tx, body, wire, sizeof(wire));
    CHECK(wn == CSG_MESH_HDR_WIRE_SIZE + sizeof(body) - 1u);

    csg_mesh_frame_hdr_t rx;
    const uint8_t *rx_payload = NULL;
    CHECK(csg_mesh_decode_frame(wire, wn, &rx, &rx_payload));
    CHECK(rx.request_id == 42u);
    CHECK(rx.payload_len == sizeof(body) - 1u);
    CHECK(memcmp(rx_payload, body, rx.payload_len) == 0);
}

static csg_mobile_app_t g_app;

static void test_mobile_lifecycle_nav_and_budget(void) {
    CHECK(csg_mobile_init(&g_app, 412.0f, 915.0f));
    csg_platform_ops_t pops = {0};
    csg_storage_ops_t sops = {0};
    csg_net_ops_t nops = {NULL, mock_net_send, mock_net_recv};
    csg_mobile_bind_platform(&g_app, pops, sops, nops);

    csg_sync_store_ops_t sync_ops = {0};
    csg_mobile_bind_sync(&g_app, 1001u, sync_ops, NULL, NULL);
    CHECK(csg_sync_append(&g_app.sync, CSG_SYNC_OP_PUT, "mobile.theme", (const uint8_t *)"dark", 4u, 1700000000000ull));

    /* Exercise all 8 SavedDestination screens */
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_HOME);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.new_run", "ws-1"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_NEW_RUN);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.conversation", "conv-42"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_CONVERSATION);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.files", "conv-42"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_CONVERSATION_FILES);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.turn_diff", "turn-3"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_TURN_DIFF);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.subagent", "sub-1"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_SUBAGENT);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.workspace_file", "src/main.c"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_WORKSPACE_FILE);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "nav.sandbox", "https://preview.local"));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_SANDBOX_PREVIEW);
    CHECK(csg_mobile_pop_dest(&g_app));
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_WORKSPACE_FILE);

    /* Mesh channel binding: must fail before DTLS verified (peer+241 == 0) */
    const uint8_t nonce[8] = {5, 6, 7, 8, 9, 10, 11, 12};
    CHECK(!csg_mobile_connect_mesh(&g_app, nonce, sizeof(nonce)));
    CHECK(!g_app.channel_bound);
    CHECK(g_app.max_message_size == CSG_MOBILE_DEFAULT_MAX_MSG);

    /* After DTLS verified with local + remote fingerprints, encodes canonical sorted transcript */
    CHECK(csg_mobile_set_dtls_state(&g_app, true, "sha-256:BB", "sha-256:AA"));
    CHECK(csg_mobile_connect_mesh(&g_app, nonce, sizeof(nonce)));
    CHECK(g_app.channel_bound);
    CHECK(g_app.channel_binding_len == sizeof(nonce) + 10u + 10u + 16u);
    CHECK(g_app.channel_binding[3] == 8u);
    uint32_t rid = csg_mobile_host_rpc_begin(&g_app, "/v1internal:StreamCascade", (const uint8_t *)"hi", 2u);
    CHECK(rid == 1u);
    CHECK(g_tx_len == CSG_MESH_HDR_WIRE_SIZE + 2u);

    /* Simulate response frame over WebRTC DataChannel */
    uint8_t resp_wire[64];
    csg_mesh_frame_hdr_t rh = {
        CSG_MESH_FRAME_MAGIC, rid, 1u, CSG_MESH_FLAG_FINAL,
        CSG_MESH_FRAME_RESP_CHUNK, 0u, 0u
    };
    size_t rn = csg_mesh_encode_frame(&rh, NULL, resp_wire, sizeof(resp_wire));
    CHECK(csg_mobile_on_webrtc_message(&g_app, resp_wire, rn));

    /* Conversations, cards, comments, safe area, back-nav, and escaped JSON snapshot */
    CHECK(csg_mobile_set_safe_area(&g_app, 44.0f, 0.0f, 34.0f, 0.0f));
    CHECK(g_app.safe_area.top == 44.0f && g_app.safe_area.bottom == 34.0f);
    CHECK(csg_mobile_upsert_conversation(&g_app, "conv-42", "Port \"mobile\"\n<script>", "/home/dev/src/cantseegravity", "gemini-2.5-pro", 1700000001000ull, false));
    CHECK(csg_mobile_upsert_conversation(&g_app, "conv-unpinned", "Unpinned chat", "/home/dev/src/cantseegravity", "gemini-2.5-pro", 1700000002000ull, false));
    CHECK(csg_mobile_set_conversation_pinned(&g_app, "conv-42", true));
    uint32_t cid = csg_mobile_add_card(&g_app, "conv-42", "APPROVAL", "Run make test", "Execute C11 unit tests");
    CHECK(cid == 1u);
    CHECK(csg_mobile_dispatch_ui_action(&g_app, "card.approve", "1"));
    CHECK(csg_mobile_add_comment(&g_app, "src/mobile/csg_mobile.c", "Check safe-area inset", true) == 1u);

    char snap[4096];
    size_t req = 0u;
    size_t sn = csg_mobile_snapshot_json_ex(&g_app, snap, sizeof(snap), &req);
    CHECK(sn > 0u && req == sn + 1u);
    CHECK(strstr(snap, "\"package\":\"com.google.android.apps.antigravity\"") != NULL);
    CHECK(strstr(snap, "\"channelBound\":true") != NULL);
    CHECK(strstr(snap, "\"conversations\":[{") != NULL);
    CHECK(strstr(snap, "\"pinned\":[{\"id\":\"conv-42\"") != NULL);
    const char *pinned_sec = strstr(snap, "\"pinned\":[");
    CHECK(pinned_sec != NULL && strstr(pinned_sec, "conv-unpinned") == NULL);

    /* Fail-closed truncation check: undersized buffer returns 0 + required length, never partial JSON */
    char tiny[64];
    size_t tiny_req = 0u;
    CHECK(csg_mobile_snapshot_json_ex(&g_app, tiny, sizeof(tiny), &tiny_req) == 0u);
    CHECK(tiny[0] == '\0');
    CHECK(tiny_req == req);
    CHECK(strstr(snap, "\"projects\":[\"/home/dev/src/cantseegravity\"]") != NULL);
    CHECK(strstr(snap, "Port \\\"mobile\\\"\\n\\u003cscript\\u003e") != NULL);
    CHECK(strstr(snap, "<script>") == NULL);

    /* Back-navigation pops down to Home then returns false at root */
    while (g_app.nav_depth > 1u) {
        CHECK(csg_mobile_handle_back(&g_app));
    }
    CHECK(csg_mobile_current_dest(&g_app) == CSG_DEST_HOME);
    CHECK(!csg_mobile_handle_back(&g_app));

    /* Background lifecycle: 1000 idle ticks must emit 0 frames and 0 allocs */
    csg_input_event_t bg = {0};
    bg.kind = CSG_INPUT_LIFECYCLE;
    bg.lifecycle = CSG_LIFE_BACKGROUND;
    csg_mobile_on_input(&g_app, &bg);
    size_t arena_before = g_app.ide.arena.offset;
    uint32_t emitted = 0u;
    for (int i = 0; i < 1000; ++i) {
        if (csg_mobile_tick(&g_app, 0.016f)) emitted++;
    }
    CHECK(emitted == 0u);
    CHECK(g_app.ide.arena.offset == arena_before);
    CHECK(g_app.ide.arena.offset < CSG_IDE_IDLE_BUDGET_BYTES);

    csg_mobile_destroy(&g_app);
}

static void test_qr_encoder_fido_uri(void) {
    const char *uri = "FIDO:/0123456789012345678901234567890123456789";
    csg_qr_matrix_t mat;
    CHECK(csg_qr_generate_matrix(uri, CSG_QR_EC_M, 5, -1, &mat));
    CHECK(mat.version == 5u);
    CHECK(mat.size == 37u);

    csg_qr_svg_options_t opts = {240, 0, 5, CSG_QR_EC_M, true};
    char svg[65536];
    size_t n = csg_qr_render_svg(uri, &opts, svg, sizeof(svg));
    CHECK(n > 1000u);
    CHECK(strstr(svg, "viewBox=\"0 0 37 37\"") != NULL);
    CHECK(strstr(svg, "role=\"img\" aria-label=\"Passkey QR code\"") != NULL);
    CHECK(strstr(svg, "rx=\"1\" ry=\"1\"") != NULL);
    CHECK(strstr(svg, "scale(0.416667)") != NULL);

    /* Center passkey icon must reject EC level L (matches qrEncoder.js security boundary) */
    csg_qr_svg_options_t bad = {240, 0, 5, CSG_QR_EC_L, true};
    CHECK(csg_qr_render_svg(uri, &bad, svg, sizeof(svg)) == 0u);
}

int main(void) {
    test_hkdf_rfc5869_and_channel_binding();
    test_mesh_codec_and_auth_strip();
    test_mobile_lifecycle_nav_and_budget();
    test_qr_encoder_fido_uri();
#if defined(__linux__)
    long rss_kib = read_vm_rss_kib();
    printf("csg_mobile tests passed (idle VmRSS=%ld KiB, sizeof(csg_mobile_app_t)=%zu bytes)\n",
           rss_kib, sizeof(csg_mobile_app_t));
    CHECK(rss_kib > 0 && rss_kib < 8192);
#else
    printf("csg_mobile tests passed (sizeof(csg_mobile_app_t)=%zu bytes)\n",
           sizeof(csg_mobile_app_t));
#endif
    return 0;
}
