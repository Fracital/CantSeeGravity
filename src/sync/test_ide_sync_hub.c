#include "csg_ide_sync_hub.h"

#include <stdio.h>
#include <string.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

static csg_ide_sync_hub_t g_hub;
static csg_ide_peer_t g_peers[CSG_IDE_COUNT];
static csg_ide_peer_t g_rogue;

static void fill_bytes(uint8_t *out, size_t len, uint8_t seed) {
    for (size_t i = 0; i < len; ++i) {
        out[i] = (uint8_t)(seed + i * 13u);
    }
}

static bool buf_contains(const uint8_t *hay, size_t hlen, const char *needle) {
    size_t nlen = strlen(needle);
    if (nlen == 0u || nlen > hlen) {
        return false;
    }
    for (size_t i = 0; i + nlen <= hlen; ++i) {
        if (memcmp(hay + i, needle, nlen) == 0) {
            return true;
        }
    }
    return false;
}

static int test_six_ide_convergence_and_categories(void) {
    uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN];
    fill_bytes(chain_id, sizeof(chain_id), 0x11u);
    fill_bytes(chain_key, sizeof(chain_key), 0x5au);

    CHECK(csg_ide_hub_init(&g_hub, 9000u, chain_id, chain_key, 1u) == CSG_IDE_SYNC_OK);

    for (uint32_t i = 0; i < CSG_IDE_COUNT; ++i) {
        uint32_t pid = 100u + i;
        CHECK(csg_ide_peer_init(
            &g_peers[i], (csg_ide_kind_t)i, pid, chain_id, chain_key, 1u) == CSG_IDE_SYNC_OK);
        CHECK(csg_ide_hub_register_peer(
            &g_hub, (csg_ide_kind_t)i, pid, 1000u + i) == CSG_IDE_SYNC_OK);
    }
    CHECK(csg_ide_hub_connected_count(&g_hub) == CSG_IDE_COUNT);

    /* Each IDE writes a distinct category into the shared sync chain. */
    CHECK(csg_ide_peer_put_hook_rule(
        &g_peers[CSG_IDE_ANTIGRAVITY], "pre_commit_lint",
        "on=pre-commit;cmd=check-ascii", 1010u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[CSG_IDE_VSCODE], "openai_compat",
        "https://api.example.invalid/v1", 1020u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[CSG_IDE_CLAUDE_CODE], "local_ollama",
        "http://127.0.0.1:11434/v1", 1025u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_model_alias(
        &g_peers[CSG_IDE_CLAUDE_DESKTOP], "fast",
        "claude-haiku-custom", 1030u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_workspace_meta(
        &g_peers[CSG_IDE_CURSOR], "csg_main",
        "{\"root\":\"/src/CantSeeGravity\"}", 1040u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_account_meta(
        &g_peers[CSG_IDE_OPENCODE], "primary",
        "{\"tier\":\"byok\",\"sync\":\"on\"}", 1050u) == CSG_IDE_SYNC_OK);

    uint32_t pushed = 0u;
    uint32_t applied = 0u;
    CHECK(csg_ide_hub_sync_all(
        &g_hub, g_peers, CSG_IDE_COUNT, 1100u, &pushed, &applied) == CSG_IDE_SYNC_OK);
    CHECK(pushed == 6u);
    CHECK(applied == 30u); /* Each of 6 peers receives the 5 foreign records. */

    uint64_t hub_digest = csg_ide_kv_digest(&g_hub.kv);
    CHECK(csg_ide_kv_live_count(&g_hub.kv) == 6u);

    char val[CSG_SYNC_VALUE_MAX + 1u];
    for (uint32_t i = 0; i < CSG_IDE_COUNT; ++i) {
        CHECK(csg_ide_kv_live_count(&g_peers[i].kv) == 6u);
        CHECK(csg_ide_kv_digest(&g_peers[i].kv) == hub_digest);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_HOOK_RULE,
            "pre_commit_lint", val, sizeof(val)));
        CHECK(strcmp(val, "on=pre-commit;cmd=check-ascii") == 0);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_BYOK_ENDPOINT,
            "openai_compat", val, sizeof(val)));
        CHECK(strcmp(val, "https://api.example.invalid/v1") == 0);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_BYOK_ENDPOINT,
            "local_ollama", val, sizeof(val)));
        CHECK(strcmp(val, "http://127.0.0.1:11434/v1") == 0);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_MODEL_ALIAS,
            "fast", val, sizeof(val)));
        CHECK(strcmp(val, "claude-haiku-custom") == 0);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_WORKSPACE,
            "csg_main", val, sizeof(val)));
        CHECK(strcmp(val, "{\"root\":\"/src/CantSeeGravity\"}") == 0);

        CHECK(csg_ide_peer_get(&g_peers[i], CSG_IDE_CAT_ACCOUNT,
            "primary", val, sizeof(val)));
        CHECK(strcmp(val, "{\"tier\":\"byok\",\"sync\":\"on\"}") == 0);
    }

    /* Plaintext must never appear in sealed hub envelopes. */
    csg_ide_envelope_t envs[16];
    uint32_t env_n = csg_ide_hub_export_since(&g_hub, 0u, envs, 16u);
    CHECK(env_n == 6u);
    for (uint32_t i = 0; i < env_n; ++i) {
        CHECK(!buf_contains(envs[i].ciphertext, envs[i].ciphertext_len, "api.example.invalid"));
        CHECK(!buf_contains(envs[i].ciphertext, envs[i].ciphertext_len, "check-ascii"));
        CHECK(!buf_contains(envs[i].ciphertext, envs[i].ciphertext_len, "claude-haiku-custom"));
    }

    return 0;
}

static int test_byok_policy_no_auth_bypass(void) {
    uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN];
    fill_bytes(chain_id, sizeof(chain_id), 0x22u);
    fill_bytes(chain_key, sizeof(chain_key), 0x77u);

    CHECK(csg_ide_peer_init(
        &g_peers[0], CSG_IDE_CURSOR, 201u, chain_id, chain_key, 1u) == CSG_IDE_SYNC_OK);

    /* Reject userinfo credential syntax, non-loopback HTTP, unsafe schemes, control chars. */
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "bad1", "https://user:pass@api.example.invalid/v1", 10u)
        == CSG_IDE_SYNC_ERR_POLICY);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "bad2", "http://api.example.invalid/v1", 10u)
        == CSG_IDE_SYNC_ERR_POLICY);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "bad3", "file:///etc/passwd", 10u)
        == CSG_IDE_SYNC_ERR_POLICY);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "bad4", "https://api.example.invalid/\r\nX-Inject: 1", 10u)
        == CSG_IDE_SYNC_ERR_POLICY);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "bad5", "", 10u) == CSG_IDE_SYNC_ERR_POLICY);

    /* Accept HTTPS and loopback HTTP. */
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "ok_https", "https://llm.example.invalid/v1", 10u)
        == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "ok_local", "http://localhost:8080/v1", 10u)
        == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_byok_endpoint(
        &g_peers[0], "ok_v6", "http://[::1]:8080/v1", 10u)
        == CSG_IDE_SYNC_OK);

    return 0;
}

static int test_lww_tiebreak_idempotence_and_tombstone(void) {
    uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN];
    fill_bytes(chain_id, sizeof(chain_id), 0x33u);
    fill_bytes(chain_key, sizeof(chain_key), 0x99u);

    CHECK(csg_ide_hub_init(&g_hub, 9001u, chain_id, chain_key, 2u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_init(
        &g_peers[0], CSG_IDE_VSCODE, 10u, chain_id, chain_key, 2u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_init(
        &g_peers[1], CSG_IDE_CURSOR, 20u, chain_id, chain_key, 2u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_register_peer(&g_hub, CSG_IDE_VSCODE, 10u, 100u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_register_peer(&g_hub, CSG_IDE_CURSOR, 20u, 100u) == CSG_IDE_SYNC_OK);

    /* Same lamport (1) and same hlc_ms (500): higher peer_id (20 > 10) must win. */
    CHECK(csg_ide_peer_put_model_alias(&g_peers[0], "default", "model-from-10", 500u)
        == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_put_model_alias(&g_peers[1], "default", "model-from-20", 500u)
        == CSG_IDE_SYNC_OK);

    uint32_t pushed = 0u;
    uint32_t applied = 0u;
    CHECK(csg_ide_hub_sync_all(&g_hub, g_peers, 2u, 600u, &pushed, &applied)
        == CSG_IDE_SYNC_OK);

    char val[CSG_SYNC_VALUE_MAX + 1u];
    CHECK(csg_ide_peer_get(&g_peers[0], CSG_IDE_CAT_MODEL_ALIAS, "default", val, sizeof(val)));
    CHECK(strcmp(val, "model-from-20") == 0);
    CHECK(csg_ide_peer_get(&g_peers[1], CSG_IDE_CAT_MODEL_ALIAS, "default", val, sizeof(val)));
    CHECK(strcmp(val, "model-from-20") == 0);
    CHECK(csg_ide_kv_digest(&g_peers[0].kv) == csg_ide_kv_digest(&g_peers[1].kv));

    /* Replay exact same envelope into hub: must be idempotent (no new log entry). */
    csg_ide_envelope_t envs[8];
    uint32_t before_count = g_hub.log_count;
    uint64_t before_skips = g_hub.idempotent_skips;
    uint32_t got = csg_ide_hub_export_since(&g_hub, 0u, envs, 8u);
    CHECK(got == 2u);
    /* Re-ingest winning envelope (seq=2) directly. */
    CHECK(csg_ide_hub_ingest_envelope(&g_hub, &envs[1], 650u) == CSG_IDE_SYNC_OK);
    CHECK(g_hub.log_count == before_count);
    CHECK(g_hub.idempotent_skips == before_skips + 1u);

    /* Delete on peer 0 (lamport advances to 2) must win and block stale PUT resurrection. */
    CHECK(csg_ide_peer_delete(&g_peers[0], CSG_IDE_CAT_MODEL_ALIAS, "default", 700u)
        == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_sync_all(&g_hub, g_peers, 2u, 710u, &pushed, &applied)
        == CSG_IDE_SYNC_OK);
    CHECK(!csg_ide_peer_get(&g_peers[0], CSG_IDE_CAT_MODEL_ALIAS, "default", val, sizeof(val)));
    CHECK(!csg_ide_peer_get(&g_peers[1], CSG_IDE_CAT_MODEL_ALIAS, "default", val, sizeof(val)));

    /* Verify tombstone carries the delete's lamport=2 stamp on hub. */
    CHECK(g_hub.kv.slots[0].occupied &&
          g_hub.kv.slots[0].rec.op == (uint8_t)CSG_SYNC_OP_DELETE &&
          g_hub.kv.slots[0].rec.lamport == 2u &&
          g_hub.kv.slots[0].rec.hlc_ms == 700u);

    /* Re-ingest stale PUT envelope (lamport=1) after tombstone (lamport=2). */
    before_count = g_hub.log_count;
    CHECK(csg_ide_hub_ingest_envelope(&g_hub, &envs[1], 800u) == CSG_IDE_SYNC_OK);
    CHECK(g_hub.log_count == before_count);
    CHECK(csg_ide_kv_live_count(&g_hub.kv) == 0u);

    return 0;
}

static int test_auth_tamper_and_wrong_key_rejected(void) {
    uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN];
    uint8_t bad_key[CSG_IDE_CHAIN_KEY_LEN];
    fill_bytes(chain_id, sizeof(chain_id), 0x44u);
    fill_bytes(chain_key, sizeof(chain_key), 0xa5u);
    fill_bytes(bad_key, sizeof(bad_key), 0xa6u);

    CHECK(csg_ide_hub_init(&g_hub, 9002u, chain_id, chain_key, 3u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_init(
        &g_peers[0], CSG_IDE_ANTIGRAVITY, 30u, chain_id, chain_key, 3u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_peer_init(
        &g_rogue, CSG_IDE_OPENCODE, 31u, chain_id, bad_key, 3u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_register_peer(&g_hub, CSG_IDE_ANTIGRAVITY, 30u, 100u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_register_peer(&g_hub, CSG_IDE_OPENCODE, 31u, 100u) == CSG_IDE_SYNC_OK);

    /* Rogue peer with wrong chain_key cannot push into hub. */
    CHECK(csg_ide_peer_put_hook_rule(&g_rogue, "evil", "cmd=bad", 110u) == CSG_IDE_SYNC_OK);
    uint32_t pushed = 0u;
    CHECK(csg_ide_hub_push_from_peer(&g_hub, &g_rogue, 120u, &pushed) == CSG_IDE_SYNC_ERR_AUTH);
    CHECK(g_hub.auth_failures == 1u);
    CHECK(csg_ide_kv_live_count(&g_hub.kv) == 0u);

    /* Valid push, then flip 1 bit in exported envelope ciphertext. */
    CHECK(csg_ide_peer_put_hook_rule(&g_peers[0], "good", "cmd=ok", 130u) == CSG_IDE_SYNC_OK);
    CHECK(csg_ide_hub_push_from_peer(&g_hub, &g_peers[0], 140u, &pushed) == CSG_IDE_SYNC_OK);
    CHECK(pushed == 1u);

    csg_ide_envelope_t env;
    CHECK(csg_ide_hub_export_since(&g_hub, 0u, &env, 1u) == 1u);
    env.ciphertext[0] ^= 0x01u;
    CHECK(csg_ide_hub_ingest_envelope(&g_hub, &env, 150u) == CSG_IDE_SYNC_ERR_AUTH);
    CHECK(g_hub.auth_failures == 2u);

    /* Key version mismatch must also be rejected. */
    csg_ide_envelope_t env2;
    CHECK(csg_ide_hub_export_since(&g_hub, 0u, &env2, 1u) == 1u);
    env2.key_version = 4u;
    CHECK(csg_ide_hub_ingest_envelope(&g_hub, &env2, 160u) == CSG_IDE_SYNC_ERR_AUTH);

    return 0;
}

int main(void) {
    if (test_six_ide_convergence_and_categories() != 0) return 1;
    if (test_byok_policy_no_auth_bypass() != 0) return 1;
    if (test_lww_tiebreak_idempotence_and_tombstone() != 0) return 1;
    if (test_auth_tamper_and_wrong_key_rejected() != 0) return 1;
    printf("PASS test_ide_sync_hub (4/4 suites, %d IDEs)\n", CSG_IDE_COUNT);
    return 0;
}
