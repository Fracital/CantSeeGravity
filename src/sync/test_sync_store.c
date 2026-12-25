#include "csg_sync_store.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

int main(void) {
    const char *fb_path = "csg_sync_store_test_fb.bin";
    (void)remove(fb_path);

    /* Explicit NULL URIs + unset env -> clean in-memory/file fallback (zero live terp.db load). */
    csg_sync_store_t *st = csg_sync_store_open(NULL, NULL, fb_path);
    CHECK(st != NULL);
    CHECK(csg_sync_store_ensure_schema(st) == CSG_STORE_OK);

    /* 1. Sync chain upsert + fetch. */
    csg_store_chain_t ch;
    memset(&ch, 0, sizeof(ch));
    snprintf(ch.sync_chain_id, sizeof(ch.sync_chain_id), "chain_58e62665e2ad1394");
    snprintf(ch.account_id, sizeof(ch.account_id), "darcy-primary");
    ch.key_version = 1u;
    ch.created_ms = 1000;
    ch.updated_ms = 1000;
    CHECK(csg_sync_store_upsert_chain(st, &ch) == CSG_STORE_OK);

    csg_store_chain_t got_ch;
    CHECK(csg_sync_store_get_chain(st, "chain_58e62665e2ad1394", &got_ch) == CSG_STORE_OK);
    CHECK(strcmp(got_ch.account_id, "darcy-primary") == 0);
    CHECK(got_ch.key_version == 1u);

    /* 2. Encrypted record append, optimistic concurrency conflict, and cursor pull. */
    uint64_t seq1 = 0u, ver1 = 0u, cver = 0u;
    CHECK(csg_sync_store_append_record(
        st, "chain_58e62665e2ad1394", "acct/darcy-primary/settings/theme",
        0u, 1u, "AQIDBAUGBwgJCgsMDQ4PEA==", 2000, &seq1, &ver1, &cver
    ) == CSG_STORE_OK);
    CHECK(seq1 == 1u && ver1 == 1u);

    /* Stale base_version=0 must fail with CSG_STORE_ERR_CONFLICT and report cur=1. */
    CHECK(csg_sync_store_append_record(
        st, "chain_58e62665e2ad1394", "acct/darcy-primary/settings/theme",
        0u, 1u, "c3RhbGU=", 2001, &seq1, &ver1, &cver
    ) == CSG_STORE_ERR_CONFLICT);
    CHECK(cver == 1u);

    uint64_t seq2 = 0u, ver2 = 0u;
    CHECK(csg_sync_store_append_record(
        st, "chain_58e62665e2ad1394", "acct/darcy-primary/settings/theme",
        1u, 1u, "bmV3X2NpcGhlcnRleHQ=", 2002, &seq2, &ver2, &cver
    ) == CSG_STORE_OK);
    CHECK(seq2 == 2u && ver2 == 2u);

    csg_store_record_t pulled[4];
    size_t pcnt = 0u;
    bool has_more = false;
    CHECK(csg_sync_store_pull_records(st, "chain_58e62665e2ad1394", 0u, 1u, pulled, &pcnt, &has_more) == CSG_STORE_OK);
    CHECK(pcnt == 1u && has_more && pulled[0].seq == 1u);
    CHECK(csg_sync_store_pull_records(st, "chain_58e62665e2ad1394", 1u, 4u, pulled, &pcnt, &has_more) == CSG_STORE_OK);
    CHECK(pcnt == 1u && !has_more && pulled[0].seq == 2u && pulled[0].version == 2u);

    /* 3. Trusted device upsert + fetch + revoke. */
    csg_store_device_t dev;
    memset(&dev, 0, sizeof(dev));
    snprintf(dev.sync_chain_id, sizeof(dev.sync_chain_id), "chain_58e62665e2ad1394");
    snprintf(dev.device_id, sizeof(dev.device_id), "dev-darcy-macbook");
    snprintf(dev.label, sizeof(dev.label), "MacBook Pro");
    snprintf(dev.pubkey_hex, sizeof(dev.pubkey_hex), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    snprintf(dev.token_hash, sizeof(dev.token_hash), "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    dev.state = 1u;
    dev.last_cursor = 2u;
    dev.expires_sec = 9000000;
    dev.updated_ms = 3000;
    CHECK(csg_sync_store_upsert_device(st, &dev) == CSG_STORE_OK);

    csg_store_device_t got_dev;
    CHECK(csg_sync_store_get_device(st, "chain_58e62665e2ad1394", "dev-darcy-macbook", &got_dev) == CSG_STORE_OK);
    CHECK(got_dev.state == 1u && got_dev.last_cursor == 2u);

    CHECK(csg_sync_store_revoke_device(st, "chain_58e62665e2ad1394", "dev-darcy-macbook", 4000) == CSG_STORE_OK);
    CHECK(csg_sync_store_get_device(st, "chain_58e62665e2ad1394", "dev-darcy-macbook", &got_dev) == CSG_STORE_OK);
    CHECK(got_dev.state == 2u && got_dev.token_hash[0] == '\0');

    /* 4. Hot API snapshot cache put + hit + TTL expiry + invalidation. */
    csg_store_snapshot_t snap;
    memset(&snap, 0, sizeof(snap));
    snprintf(snap.sync_chain_id, sizeof(snap.sync_chain_id), "chain_58e62665e2ad1394");
    snprintf(snap.endpoint_key, sizeof(snap.endpoint_key), "/api/models");
    snprintf(snap.payload_json, sizeof(snap.payload_json), "{\"ok\":true,\"models\":[\"orchestrator\",\"gemini-neon\"]}");
    snprintf(snap.etag, sizeof(snap.etag), "W/\"m1\"");
    snap.ttl_sec = 30;
    snap.updated_ms = 10000;
    CHECK(csg_sync_store_cache_put(st, &snap) == CSG_STORE_OK);

    csg_store_snapshot_t got_snap;
    CHECK(csg_sync_store_cache_get(st, "chain_58e62665e2ad1394", "/api/models", 25000, &got_snap) == CSG_STORE_OK);
    CHECK(strstr(got_snap.payload_json, "orchestrator") != NULL);
    /* Past TTL (10000 + 30000 = 40000) -> cache miss. */
    CHECK(csg_sync_store_cache_get(st, "chain_58e62665e2ad1394", "/api/models", 41000, &got_snap) == CSG_STORE_ERR_NOTFOUND);

    /* 5. Atomic fallback persistence across restart. */
    CHECK(csg_sync_store_flush_fallback(st));
    csg_sync_store_close(st);

    csg_sync_store_t *st2 = csg_sync_store_open(NULL, NULL, fb_path);
    CHECK(st2 != NULL);
    CHECK(csg_sync_store_get_chain(st2, "chain_58e62665e2ad1394", &got_ch) == CSG_STORE_OK);
    CHECK(csg_sync_store_get_device(st2, "chain_58e62665e2ad1394", "dev-darcy-macbook", &got_dev) == CSG_STORE_OK);
    CHECK(got_dev.state == 2u);
    CHECK(csg_sync_store_cache_invalidate(st2, "chain_58e62665e2ad1394", "/api/models") == CSG_STORE_OK);
    CHECK(csg_sync_store_cache_get(st2, "chain_58e62665e2ad1394", "/api/models", 15000, &got_snap) == CSG_STORE_ERR_NOTFOUND);
    csg_sync_store_close(st2);
    (void)remove(fb_path);

    printf("PASS test_sync_store (chain, conflict, cursor-pull, device-revoke, api-cache-ttl, fallback-persist)\n");
    return 0;
}
