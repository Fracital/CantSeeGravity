/*
 * svc/sync/test_sync_live_http.c - Live HTTP/1.1 end-to-end E2EE round-trip
 * against a running holyWisp 0.5.12 server loading libhw_agy_sync.so.
 *
 * Usage: csg_test_sync_live_http <base_url> [sqlite_db_path]
 */
#define _POSIX_C_SOURCE 200809L

#include "hw_sync_client.h"
#include "../../src/infra/csg_device_trust.h"
#include "../../src/sync/csg_sync_bind.h"

#include <sqlite3.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

static void hex64(const uint8_t in[32], char out[65]) {
    static const char lut[] = "0123456789abcdef";
    for (size_t i = 0; i < 32u; ++i) {
        out[i * 2u] = lut[(in[i] >> 4) & 0xFu];
        out[i * 2u + 1u] = lut[in[i] & 0xFu];
    }
    out[64] = '\0';
}

int main(int argc, char **argv) {
    const char *base_url = (argc >= 2 && argv[1][0]) ? argv[1] : "http://127.0.0.1:18792";
    const char *db_path = (argc >= 3 && argv[2][0]) ? argv[2] : NULL;
    const char *trust_path = (argc >= 4 && argv[3][0]) ? argv[3] : NULL;

    uint8_t seed[32];
    uint64_t nonce_seed = (uint64_t)time(NULL);
    for (size_t i = 0; i < 32u; ++i) {
        seed[i] = (uint8_t)((0x71u + i * 5u) ^ ((nonce_seed >> ((i % 8u) * 8u)) & 0xFFu));
    }
    uint8_t chain_id[HW_SYNC_CHAIN_ID_LEN];
    uint8_t enc_key[HW_SYNC_KEY_LEN];
    CHECK(hw_sync_derive_chain_key(seed, sizeof(seed), chain_id, enc_key) == HW_SYNC_OK);

    uint8_t dev_a[HW_SYNC_DEVICE_ID_LEN];
    uint8_t dev_b[HW_SYNC_DEVICE_ID_LEN];
    memset(dev_a, 0x1A, sizeof(dev_a));
    memset(dev_b, 0x2B, sizeof(dev_b));

    hw_sync_client cli_a;
    hw_sync_client cli_b;
    hw_sync_cursor z = {0};
    CHECK(hw_sync_client_init(&cli_a, base_url, chain_id, dev_a, enc_key, z) == HW_SYNC_OK);
    CHECK(hw_sync_client_init(&cli_b, base_url, chain_id, dev_b, enc_key, z) == HW_SYNC_OK);

    /* If unified holyWisp device-trust store is active, enroll & approve dev_a + dev_b. */
    csg_device_trust_store_t tstore;
    char dev_a_hex[65], dev_b_hex[65];
    char dev_a_id[CSG_TRUST_ID_LEN], dev_b_id[CSG_TRUST_ID_LEN];
    hex64(dev_a, dev_a_hex);
    hex64(dev_b, dev_b_hex);
    snprintf(dev_a_id, sizeof(dev_a_id), "%.63s", dev_a_hex);
    snprintf(dev_b_id, sizeof(dev_b_id), "%.63s", dev_b_hex);
    uint64_t now_sec = (uint64_t)time(NULL);
    if (trust_path) {
        csg_trust_store_init(&tstore, "cantseegravity.int.eli.gift", "/mcp", "/sandbox/");
        CHECK(csg_trust_enroll_device(&tstore, dev_a_id, "dev-a", dev_a_hex, now_sec) >= 0);
        CHECK(csg_trust_enroll_device(&tstore, dev_b_id, "dev-b", dev_b_hex, now_sec) >= 0);
        char tok_a[128] = {0}, tok_b[128] = {0};
        CHECK(csg_trust_approve_device(&tstore, dev_a_id, now_sec, 3600ULL, tok_a, sizeof(tok_a)));
        CHECK(csg_trust_approve_device(&tstore, dev_b_id, now_sec, 3600ULL, tok_b, sizeof(tok_b)));
        CHECK(csg_trust_save_file(&tstore, trust_path));

        /* Without __Host-csg_device cookie, server must reject with HW_SYNC_ERR_AUTH (401). */
        hw_sync_record tmp[2];
        size_t tmp_cnt = 0u;
        uint8_t tmp_arena[256];
        CHECK(hw_sync_pull(&cli_a, tmp, 2, &tmp_cnt, tmp_arena, sizeof(tmp_arena), NULL, NULL) == HW_SYNC_ERR_AUTH);

        /* Attach HttpOnly __Host-csg_device cookie tokens to cli_a & cli_b. */
        CHECK(hw_sync_client_set_device_cookie(&cli_a, tok_a) == HW_SYNC_OK);
        CHECK(hw_sync_client_set_device_cookie(&cli_b, tok_b) == HW_SYNC_OK);
    }

    static csg_account_store_t accts;
    csg_accounts_init(&accts);
    CHECK(csg_accounts_add(&accts, "darcy-live", "darcy@eli.gift", "Darcy", "primary", "google", CSG_ROLE_PRIMARY, NULL));

    static csg_sync_binding_t bind_a;
    static csg_sync_binding_t bind_b;
    CHECK(csg_sync_bind_init_from_accounts(
        &bind_a, &accts, base_url, chain_id, dev_a,
        csg_sync_transport_holywisp(&cli_a), NULL, NULL
    ));
    CHECK(csg_sync_bind_init_from_accounts(
        &bind_b, &accts, base_url, chain_id, dev_b,
        csg_sync_transport_holywisp(&cli_b), NULL, NULL
    ));

    const uint8_t secret_val[] = "live_e2ee_payload_SECRET_TOKEN_98765";
    CHECK(csg_sync_put_setting(&bind_a, "sync.live.proof", secret_val, (uint16_t)(sizeof(secret_val) - 1u), 9000u));

    uint64_t cv = 0u;
    CHECK(csg_sync_bind_flush(&bind_a, &cv) == CSG_HW_SYNC_OK);
    CHECK(bind_a.cursor.seq >= 1u);

    if (db_path) {
        sqlite3 *db = NULL;
        CHECK(sqlite3_open(db_path, &db) == SQLITE_OK);
        sqlite3_stmt *q = NULL;
        CHECK(sqlite3_prepare_v2(db, "SELECT ciphertext FROM sync_log;", -1, &q, NULL) == SQLITE_OK);
        int rows = 0;
        while (sqlite3_step(q) == SQLITE_ROW) {
            const char *ct = (const char *)sqlite3_column_text(q, 0);
            CHECK(ct != NULL && strlen(ct) > 32u);
            CHECK(strstr(ct, "SECRET_TOKEN_98765") == NULL);
            CHECK(strstr(ct, "live_e2ee_payload") == NULL);
            rows++;
        }
        sqlite3_finalize(q);
        sqlite3_close(db);
        CHECK(rows >= 1);
    }

    static uint8_t arena[8192];
    size_t applied = 0u;
    int has_more = 0;
    CHECK(csg_sync_bind_pull(&bind_b, arena, sizeof(arena), &applied, &has_more) == CSG_HW_SYNC_OK);
    CHECK(applied == 1u);

    csg_sync_record_t got;
    CHECK(bind_b.core.store.get_record(bind_b.core.store.ctx, "acct/darcy-live/settings/sync.live.proof", &got));
    CHECK(got.value_len == sizeof(secret_val) - 1u);
    CHECK(memcmp(got.value, secret_val, got.value_len) == 0);

    /* Revoke dev_b on sync chain (and in trust store if active); subsequent pull must return HW_SYNC_ERR_REVOKED (403). */
    CHECK(hw_sync_revoke_device(&cli_a, dev_b) == HW_SYNC_OK);
    if (trust_path) {
        CHECK(csg_trust_revoke_device(&tstore, dev_b_id, "sync_chain_revoked", now_sec + 1ULL));
        CHECK(csg_trust_save_file(&tstore, trust_path));
    }
    CHECK(csg_sync_bind_pull(&bind_b, arena, sizeof(arena), &applied, &has_more) == CSG_HW_SYNC_ERR_REVOKED);

    printf("PASS test_sync_live_http url=%s cursor=%llu applied=%zu opaque_db=%s trust_gate=%s revoke=403\n",
           base_url, (unsigned long long)bind_b.cursor.seq, applied,
           db_path ? "verified" : "remote",
           trust_path ? "enforced" : "off");
    return 0;
}
