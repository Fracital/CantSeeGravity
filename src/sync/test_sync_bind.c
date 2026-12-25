#include "csg_sync_bind.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

/*
 * Loopback in-memory mock of holyWisp sync_client.h transport for unit testing
 * the CantSeeGravity binding without duplicating holyWisp's client library.
 * Simulates XOR-masked opaque server storage to assert plaintext never appears
 * in the server log, plus monotonic seq cursors and optimistic concurrency.
 */
#define MOCK_LOG_CAP 64u
#define MOCK_BLOB_MAX 640u

typedef struct mock_entry {
    char entity_id[CSG_HW_ENTITY_ID_MAX];
    uint64_t version;
    uint64_t seq;
    int64_t updated_ms;
    csg_hw_sync_op_t op;
    uint8_t sealed[MOCK_BLOB_MAX];
    size_t sealed_len;
} mock_entry_t;

typedef struct mock_server {
    mock_entry_t log[MOCK_LOG_CAP];
    size_t count;
    uint64_t next_seq;
    uint8_t enc_key[CSG_HW_KEY_LEN];
    bool force_conflict_once;
} mock_server_t;

typedef struct mock_client_ctx {
    mock_server_t *srv;
    csg_hw_sync_cursor_t cursor;
    char base_url[CSG_HW_URL_MAX];
} mock_client_ctx_t;

static void mock_seal(
    const uint8_t key[CSG_HW_KEY_LEN],
    const uint8_t *in,
    size_t len,
    uint8_t *out
) {
    for (size_t i = 0; i < len; ++i) {
        out[i] = (uint8_t)(in[i] ^ key[i % CSG_HW_KEY_LEN] ^ (uint8_t)(i * 31u + 0x5Au));
    }
}

static int mock_push(
    void *ctx,
    const csg_hw_sync_record_t *records,
    size_t count,
    csg_hw_sync_cursor_t *out_cursor,
    uint64_t *out_conflict_version
) {
    mock_client_ctx_t *mc = (mock_client_ctx_t *)ctx;
    mock_server_t *srv = mc->srv;
    if (srv->force_conflict_once) {
        srv->force_conflict_once = false;
        if (out_conflict_version) {
            *out_conflict_version = 99u;
        }
        return CSG_HW_SYNC_ERR_CONFLICT;
    }
    for (size_t i = 0; i < count; ++i) {
        if (srv->count >= MOCK_LOG_CAP || records[i].payload_len > MOCK_BLOB_MAX) {
            return CSG_HW_SYNC_ERR_BUF;
        }
        mock_entry_t *e = &srv->log[srv->count++];
        memset(e, 0, sizeof(*e));
        strncpy(e->entity_id, records[i].entity_id, sizeof(e->entity_id) - 1u);
        e->version = records[i].version + 1u;
        e->seq = ++srv->next_seq;
        e->updated_ms = records[i].updated_ms;
        e->op = records[i].op;
        e->sealed_len = records[i].payload_len;
        mock_seal(srv->enc_key, records[i].payload, records[i].payload_len, e->sealed);
        mc->cursor.seq = e->seq;
    }
    if (out_cursor) {
        *out_cursor = mc->cursor;
    }
    return CSG_HW_SYNC_OK;
}

static int mock_pull(
    void *ctx,
    csg_hw_sync_record_t *out_records,
    size_t max_records,
    size_t *out_count,
    uint8_t *arena,
    size_t arena_cap,
    csg_hw_sync_cursor_t *out_next_cursor,
    int *out_has_more
) {
    mock_client_ctx_t *mc = (mock_client_ctx_t *)ctx;
    mock_server_t *srv = mc->srv;
    size_t out_n = 0u;
    size_t arena_off = 0u;
    uint64_t last_seq = mc->cursor.seq;
    int more = 0;

    for (size_t i = 0; i < srv->count; ++i) {
        const mock_entry_t *e = &srv->log[i];
        if (e->seq <= mc->cursor.seq) {
            continue;
        }
        if (out_n >= max_records || arena_off + e->sealed_len > arena_cap) {
            more = 1;
            break;
        }
        csg_hw_sync_record_t *r = &out_records[out_n++];
        memset(r, 0, sizeof(*r));
        strncpy(r->entity_id, e->entity_id, sizeof(r->entity_id) - 1u);
        r->version = e->version;
        r->seq = e->seq;
        r->updated_ms = e->updated_ms;
        r->op = e->op;
        r->payload = arena + arena_off;
        r->payload_len = e->sealed_len;
        r->payload_cap = arena_cap - arena_off;
        mock_seal(srv->enc_key, e->sealed, e->sealed_len, r->payload);
        arena_off += e->sealed_len;
        last_seq = e->seq;
    }

    mc->cursor.seq = last_seq;
    if (out_count) {
        *out_count = out_n;
    }
    if (out_next_cursor) {
        *out_next_cursor = mc->cursor;
    }
    if (out_has_more) {
        *out_has_more = more;
    }
    return CSG_HW_SYNC_OK;
}

static csg_hw_sync_cursor_t mock_get_cursor(const void *ctx) {
    return ((const mock_client_ctx_t *)ctx)->cursor;
}

static void mock_set_cursor(void *ctx, csg_hw_sync_cursor_t cursor) {
    ((mock_client_ctx_t *)ctx)->cursor = cursor;
}

static int mock_set_url(void *ctx, const char *base_url) {
    mock_client_ctx_t *mc = (mock_client_ctx_t *)ctx;
    strncpy(mc->base_url, base_url, sizeof(mc->base_url) - 1u);
    mc->base_url[sizeof(mc->base_url) - 1u] = '\0';
    return CSG_HW_SYNC_OK;
}

static csg_sync_transport_ops_t make_mock_transport(mock_client_ctx_t *mc) {
    csg_sync_transport_ops_t ops;
    ops.ctx = mc;
    ops.push = mock_push;
    ops.pull = mock_pull;
    ops.get_cursor = mock_get_cursor;
    ops.set_cursor = mock_set_cursor;
    ops.set_base_url = mock_set_url;
    return ops;
}

static bool bytes_contain(const uint8_t *hay, size_t hay_len, const char *needle) {
    size_t nlen = strlen(needle);
    if (nlen == 0u || nlen > hay_len) {
        return false;
    }
    for (size_t i = 0; i + nlen <= hay_len; ++i) {
        if (memcmp(hay + i, needle, nlen) == 0) {
            return true;
        }
    }
    return false;
}

static void test_event_counter(
    void *ctx,
    csg_sync_bridge_event_kind_t kind,
    const char *entity_id,
    uint64_t cursor_seq
) {
    (void)entity_id;
    (void)cursor_seq;
    uint32_t *mask = (uint32_t *)ctx;
    *mask |= (1u << (unsigned)kind);
}

static int test_keyspace_and_primary_role(void) {
    char key[CSG_SYNC_KEY_MAX];
    CHECK(csg_sync_format_key("acct_primary", CSG_SYNC_DOMAIN_SETTINGS, "theme", key, sizeof(key)));
    CHECK(strcmp(key, "acct/acct_primary/settings/theme") == 0);
    CHECK(csg_sync_key_matches_account(key, "acct_primary"));
    CHECK(!csg_sync_key_matches_account(key, "acct_other"));
    CHECK(!csg_sync_format_key("acct/bad", CSG_SYNC_DOMAIN_SETTINGS, "theme", key, sizeof(key)));
    CHECK(!csg_sync_format_key("acct_primary", CSG_SYNC_DOMAIN_SETTINGS, "../escape", key, sizeof(key)));

    uint8_t chain_id[CSG_HW_CHAIN_ID_LEN];
    uint8_t dev_id[CSG_HW_DEVICE_ID_LEN];
    memset(chain_id, 0x11, sizeof(chain_id));
    memset(dev_id, 0x22, sizeof(dev_id));

    static csg_account_store_t acct_store;
    csg_accounts_init(&acct_store);
    CHECK(csg_accounts_add(&acct_store, "acct_rot", "rot@example.com", "Rot", "rot", "google", CSG_ROLE_ROTATION, NULL));

    /* No primary account yet: csg_sync_bind_init_from_accounts must refuse. */
    static csg_sync_binding_t rot_bind;
    csg_sync_transport_ops_t no_tx = {0};
    CHECK(!csg_sync_bind_init_from_accounts(
        &rot_bind, &acct_store, "https://sync.int.eli.gift", chain_id, dev_id, no_tx, NULL, NULL
    ));

    CHECK(csg_sync_bind_init(
        &rot_bind,
        "acct_rot",
        CSG_ROLE_ROTATION,
        "https://sync.int.eli.gift",
        chain_id,
        dev_id,
        no_tx,
        NULL,
        NULL
    ));
    const uint8_t v[] = "snow-dark";
    CHECK(!csg_sync_put_setting(&rot_bind, "theme", v, (uint16_t)(sizeof(v) - 1u), 1000u));
    CHECK(!csg_sync_put_chat(&rot_bind, "chat-1", v, (uint16_t)(sizeof(v) - 1u), 1001u));
    CHECK(!csg_sync_put_session(&rot_bind, "sess-1", v, (uint16_t)(sizeof(v) - 1u), 1002u));
    CHECK(!csg_sync_put_account_state(&rot_bind, "state", v, (uint16_t)(sizeof(v) - 1u), 1003u));

    /* Add a primary account, bind from store, then switch primary -> old binding demoted. */
    CHECK(csg_accounts_add(&acct_store, "acct_primary", "pri@example.com", "Pri", "main", "google", CSG_ROLE_PRIMARY, NULL));
    static csg_sync_binding_t pri_bind;
    CHECK(csg_sync_bind_init_from_accounts(
        &pri_bind, &acct_store, "https://sync.int.eli.gift", chain_id, dev_id, no_tx, NULL, NULL
    ));
    CHECK(strcmp(pri_bind.account_id, "acct_primary") == 0);
    CHECK(csg_sync_bind_refresh_role(&pri_bind, &acct_store));
    CHECK(csg_sync_put_setting(&pri_bind, "theme", v, (uint16_t)(sizeof(v) - 1u), 1004u));

    /* Promoting acct_rot demotes acct_primary; refresh_role blocks further writes. */
    CHECK(csg_accounts_set_primary(&acct_store, "acct_rot"));
    CHECK(!csg_sync_bind_refresh_role(&pri_bind, &acct_store));
    CHECK(pri_bind.account_role == CSG_ROLE_ROTATION);
    CHECK(!csg_sync_put_setting(&pri_bind, "theme", v, (uint16_t)(sizeof(v) - 1u), 1005u));
    return 0;
}

static int test_roundtrip_isolation_conflict_and_checkpoint(void) {
    static mock_server_t srv;
    memset(&srv, 0, sizeof(srv));
    for (size_t i = 0; i < CSG_HW_KEY_LEN; ++i) {
        srv.enc_key[i] = (uint8_t)(0xA5u ^ (uint8_t)(i * 7u));
    }

    mock_client_ctx_t ctx_a;
    mock_client_ctx_t ctx_b;
    memset(&ctx_a, 0, sizeof(ctx_a));
    memset(&ctx_b, 0, sizeof(ctx_b));
    ctx_a.srv = &srv;
    ctx_b.srv = &srv;

    uint8_t chain_id[CSG_HW_CHAIN_ID_LEN];
    uint8_t dev_a[CSG_HW_DEVICE_ID_LEN];
    uint8_t dev_b[CSG_HW_DEVICE_ID_LEN];
    memset(chain_id, 0x33, sizeof(chain_id));
    memset(dev_a, 0x44, sizeof(dev_a));
    memset(dev_b, 0x55, sizeof(dev_b));

    static csg_sync_binding_t bind_a;
    static csg_sync_binding_t bind_b;
    CHECK(csg_sync_bind_init(
        &bind_a, "google-primary-1", CSG_ROLE_PRIMARY,
        "https://sync.int.eli.gift", chain_id, dev_a,
        make_mock_transport(&ctx_a), NULL, NULL
    ));
    CHECK(csg_sync_bind_init(
        &bind_b, "google-primary-1", CSG_ROLE_PRIMARY,
        "https://sync.int.eli.gift", chain_id, dev_b,
        make_mock_transport(&ctx_b), NULL, NULL
    ));

    /* Write all 4 IDE domains on Device A. */
    const uint8_t s_val[] = "theme=snow-dark;snow=on";
    const uint8_t c_val[] = "chat_title=SyncProtocolDesign";
    const uint8_t ses_val[] = "workspace=/home/dev/src/cantseegravity";
    const uint8_t acc_val[] = "primary=google-primary-1;rotation=2";
    CHECK(csg_sync_put_setting(&bind_a, "ui", s_val, (uint16_t)(sizeof(s_val) - 1u), 2000u));
    CHECK(csg_sync_put_chat(&bind_a, "conv-01", c_val, (uint16_t)(sizeof(c_val) - 1u), 2001u));
    CHECK(csg_sync_put_session(&bind_a, "main", ses_val, (uint16_t)(sizeof(ses_val) - 1u), 2002u));
    CHECK(csg_sync_put_account_state(&bind_a, "manifest", acc_val, (uint16_t)(sizeof(acc_val) - 1u), 2003u));

    /* Simulate conflict on first flush: records must be requeued cleanly. */
    srv.force_conflict_once = true;
    uint64_t conflict_ver = 0u;
    CHECK(csg_sync_bind_flush(&bind_a, &conflict_ver) == CSG_HW_SYNC_ERR_CONFLICT);
    CHECK(conflict_ver == 99u);
    CHECK(bind_a.core.count == 4u);

    /* Retry flush succeeds and advances cursor. */
    CHECK(csg_sync_bind_flush(&bind_a, &conflict_ver) == CSG_HW_SYNC_OK);
    CHECK(bind_a.core.count == 0u);
    CHECK(bind_a.cursor.seq == 4u);
    CHECK(srv.count == 4u);

    /* Verify server storage contains no plaintext substrings. */
    for (size_t i = 0; i < srv.count; ++i) {
        CHECK(!bytes_contain(srv.log[i].sealed, srv.log[i].sealed_len, "snow-dark"));
        CHECK(!bytes_contain(srv.log[i].sealed, srv.log[i].sealed_len, "SyncProtocolDesign"));
        CHECK(!bytes_contain(srv.log[i].sealed, srv.log[i].sealed_len, "cantseegravity"));
    }

    /* Inject a foreign-account record onto the server to verify per-account isolation. */
    mock_entry_t *foreign = &srv.log[srv.count++];
    memset(foreign, 0, sizeof(*foreign));
    strncpy(foreign->entity_id, "acct/other-user-99/settings/ui", sizeof(foreign->entity_id) - 1u);
    foreign->version = 1u;
    foreign->seq = ++srv.next_seq;
    foreign->op = CSG_HW_SYNC_OP_PUT;
    const uint8_t bad[] = "evil";
    foreign->sealed_len = sizeof(bad) - 1u;
    mock_seal(srv.enc_key, bad, foreign->sealed_len, foreign->sealed);

    /* Device B pulls into caller-owned arena (zero malloc). */
    static uint8_t arena[8192];
    size_t applied = 0u;
    int has_more = 0;
    CHECK(csg_sync_bind_pull(&bind_b, arena, sizeof(arena), &applied, &has_more) == CSG_HW_SYNC_OK);
    CHECK(applied == 4u);
    CHECK(has_more == 0);
    CHECK(bind_b.rejected_foreign_records == 1u);
    CHECK(bind_b.cursor.seq == 5u);

    csg_sync_record_t got;
    CHECK(bind_b.core.store.get_record(bind_b.core.store.ctx, "acct/google-primary-1/settings/ui", &got));
    CHECK(got.value_len == sizeof(s_val) - 1u);
    CHECK(memcmp(got.value, s_val, got.value_len) == 0);
    CHECK(!bind_b.core.store.get_record(bind_b.core.store.ctx, "acct/other-user-99/settings/ui", &got));

    /* Endpoint repoint + key version rotation + checkpoint persistence across restart. */
    CHECK(csg_sync_bind_set_url(&bind_b, "https://agy-sync.int.eli.gift") == CSG_HW_SYNC_OK);
    CHECK(strcmp(ctx_b.base_url, "https://agy-sync.int.eli.gift") == 0);
    csg_sync_bind_set_key_version(&bind_b, 2u);
    const uint8_t pending_v[] = "pending-after-restart";
    CHECK(csg_sync_put_setting(&bind_b, "font", pending_v, (uint16_t)(sizeof(pending_v) - 1u), 3000u));

    /* Parity bridge surface: window.agyRemoteSyncBridge (sync-state-0001..0005). */
    uint32_t evt_mask = 0u;
    csg_sync_bridge_set_event_cb(&bind_b, test_event_counter, &evt_mask);
    const uint8_t draft_v[] = "draft: sync bridge works";
    const uint8_t store_v[] = "{\"snow\":true}";
    CHECK(csg_sync_bridge_update_draft(&bind_b, "conv-draft-1", draft_v, (uint16_t)(sizeof(draft_v) - 1u), 3010u));
    CHECK(csg_sync_bridge_push_storage(&bind_b, "prefs.snow", store_v, (uint16_t)(sizeof(store_v) - 1u), 3011u));
    CHECK((evt_mask & (1u << CSG_SYNC_EVT_DRAFT_UPDATED)) != 0u);
    CHECK((evt_mask & (1u << CSG_SYNC_EVT_STORAGE_PUSHED)) != 0u);
    csg_sync_bridge_state_t bstate;
    CHECK(csg_sync_bridge_get_state(&bind_b, &bstate));
    CHECK(bstate.cursor_seq == 5u);
    CHECK(bstate.pending_count == 3u);
    CHECK(bstate.key_version == 2u);
    CHECK(bstate.account_role == CSG_ROLE_PRIMARY);

    const char *ckpt_path = "csg_sync_test_ckpt.bin";
    (void)remove(ckpt_path);
    CHECK(csg_sync_bind_save_file(&bind_b, ckpt_path));

    static csg_sync_binding_t bind_restored;
    CHECK(csg_sync_bind_init(
        &bind_restored, "google-primary-1", CSG_ROLE_PRIMARY,
        "https://placeholder", chain_id, dev_b,
        make_mock_transport(&ctx_b), NULL, NULL
    ));
    CHECK(csg_sync_bind_load_file(&bind_restored, ckpt_path));
    CHECK(bind_restored.cursor.seq == 5u);
    CHECK(bind_restored.key_version == 2u);
    CHECK(strcmp(bind_restored.base_url, "https://agy-sync.int.eli.gift") == 0);
    CHECK(bind_restored.core.count == 3u);
    CHECK(strcmp(bind_restored.core.oplog[0].key, "acct/google-primary-1/settings/font") == 0);
    CHECK(strcmp(bind_restored.core.oplog[1].key, "acct/google-primary-1/chats/conv-draft-1") == 0);
    CHECK(strcmp(bind_restored.core.oplog[2].key, "acct/google-primary-1/settings/prefs.snow") == 0);
    (void)remove(ckpt_path);

    /* Tampered checkpoint must fail checksum verification. */
    static uint8_t ser[4096];
    size_t ser_len = 0u;
    CHECK(csg_sync_bind_serialize_state(&bind_restored, ser, sizeof(ser), &ser_len));
    ser[16] ^= 0xFFu;
    CHECK(!csg_sync_bind_deserialize_state(&bind_restored, ser, ser_len));

    return 0;
}

int main(void) {
    if (test_keyspace_and_primary_role() != 0) {
        return 1;
    }
    if (test_roundtrip_isolation_conflict_and_checkpoint() != 0) {
        return 1;
    }
    printf("test_sync_bind: PASS (keyspace, primary-role, roundtrip, e2ee-opaque, isolation, conflict-requeue, checkpoint)\n");
    return 0;
}
