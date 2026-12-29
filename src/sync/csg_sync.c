#include "csg_sync.h"

#include <string.h>

static csg_sync_resolution_t default_lww(
    const csg_sync_record_t *local_rec,
    const csg_sync_record_t *remote_rec
) {
    if (remote_rec->lamport != local_rec->lamport) {
        return remote_rec->lamport > local_rec->lamport
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    if (remote_rec->hlc_ms != local_rec->hlc_ms) {
        return remote_rec->hlc_ms > local_rec->hlc_ms
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    return remote_rec->device_id >= local_rec->device_id
        ? CSG_SYNC_TAKE_REMOTE
        : CSG_SYNC_KEEP_LOCAL;
}

void csg_sync_init(
    csg_sync_state_t *s,
    uint32_t device_id,
    csg_sync_store_ops_t store,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
) {
    if (!s) {
        return;
    }
    memset(s, 0, sizeof(*s));
    s->device_id = device_id;
    s->store = store;
    s->conflict_cb = conflict_cb;
    s->conflict_ctx = conflict_ctx;
}

bool csg_sync_append(
    csg_sync_state_t *s,
    csg_sync_op_kind_t op,
    const char *key,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    if (!s || !key || key[0] == '\0' || value_len > CSG_SYNC_VALUE_MAX ||
        (value_len > 0u && !value)) {
        return false;
    }
    size_t klen = strlen(key);
    if (klen >= CSG_SYNC_KEY_MAX) {
        return false;
    }
    if (s->count >= CSG_SYNC_OPLOG_CAP) {
        /* Drop oldest entry to stay strictly bounded in memory. */
        s->head = (s->head + 1u) % CSG_SYNC_OPLOG_CAP;
        s->count--;
    }

    uint32_t slot = (s->head + s->count) % CSG_SYNC_OPLOG_CAP;
    csg_sync_record_t *rec = &s->oplog[slot];
    memset(rec, 0, sizeof(*rec));
    s->lamport++;
    rec->hlc_ms = now_ms;
    rec->lamport = s->lamport;
    rec->device_id = s->device_id;
    rec->op = (uint8_t)op;

    memcpy(rec->key, key, klen);
    rec->key[klen] = '\0';

    if (value && value_len > 0) {
        memcpy(rec->value, value, value_len);
        rec->value_len = value_len;
    }
    s->count++;

    if (op == CSG_SYNC_OP_PUT && s->store.put_record) {
        s->store.put_record(s->store.ctx, rec);
    } else if (op == CSG_SYNC_OP_DELETE && s->store.del_record) {
        s->store.del_record(s->store.ctx, rec->key);
    }
    return true;
}

bool csg_sync_apply_remote(csg_sync_state_t *s, const csg_sync_record_t *remote) {
    if (!s || !remote || remote->key[0] == '\0') {
        return false;
    }
    if (remote->lamport > s->lamport) {
        s->lamport = remote->lamport;
    }

    csg_sync_record_t local_rec;
    bool has_local = s->store.get_record &&
                     s->store.get_record(s->store.ctx, remote->key, &local_rec);

    csg_sync_resolution_t decision = CSG_SYNC_TAKE_REMOTE;
    if (has_local) {
        s->conflicts_resolved++;
        if (s->conflict_cb) {
            decision = s->conflict_cb(s->conflict_ctx, &local_rec, remote);
        } else {
            decision = default_lww(&local_rec, remote);
        }
    }

    if (decision == CSG_SYNC_TAKE_REMOTE) {
        if (remote->op == CSG_SYNC_OP_PUT && s->store.put_record) {
            s->store.put_record(s->store.ctx, remote);
        } else if (remote->op == CSG_SYNC_OP_DELETE && s->store.del_record) {
            s->store.del_record(s->store.ctx, remote->key);
        }
        s->applied_remote++;
        return true;
    }
    return false;
}

uint32_t csg_sync_drain_pending(
    csg_sync_state_t *s,
    csg_sync_record_t *out_records,
    uint32_t max_out
) {
    if (!s || !out_records || max_out == 0) {
        return 0;
    }
    uint32_t n = s->count < max_out ? s->count : max_out;
    for (uint32_t i = 0; i < n; ++i) {
        out_records[i] = s->oplog[s->head];
        s->head = (s->head + 1u) % CSG_SYNC_OPLOG_CAP;
        s->count--;
    }
    return n;
}
