#define _POSIX_C_SOURCE 200809L

#include "csg_sync_store.h"

#ifdef CSG_HAVE_LIBPQ
#include <libpq-fe.h>
#endif

#ifdef CSG_HAVE_HIREDIS
#include <hiredis/hiredis.h>
#endif

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct csg_sync_store {
    uint32_t backends;
#ifdef CSG_HAVE_LIBPQ
    PGconn *pg;
#endif
#ifdef CSG_HAVE_HIREDIS
    redisContext *redis;
#endif
    char fallback_file[256];

    csg_store_chain_t chains[CSG_STORE_MEM_CHAINS];
    size_t chain_count;

    csg_store_record_t records[CSG_STORE_MEM_RECORDS];
    size_t record_count;
    uint64_t next_seq;

    csg_store_device_t devices[CSG_STORE_MEM_DEVICES];
    size_t device_count;

    csg_store_snapshot_t snapshots[CSG_STORE_MEM_SNAPSHOTS];
    size_t snapshot_count;
};

static void copy_str(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1u;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

#ifdef CSG_HAVE_HIREDIS
static bool parse_redis_uri(
    const char *uri,
    char *out_host,
    size_t host_cap,
    int *out_port,
    char *out_pass,
    size_t pass_cap,
    int *out_db
) {
    if (!uri || strncmp(uri, "redis://", 8u) != 0) return false;
    const char *p = uri + 8u;
    *out_port = 6379;
    *out_db = 0;
    out_pass[0] = '\0';

    const char *slash = strchr(p, '/');
    const char *at = strchr(p, '@');
    if (at && (!slash || at < slash)) {
        const char *colon = strchr(p, ':');
        if (colon && colon < at) {
            size_t plen = (size_t)(at - (colon + 1));
            if (plen >= pass_cap) plen = pass_cap - 1u;
            memcpy(out_pass, colon + 1, plen);
            out_pass[plen] = '\0';
        }
        p = at + 1;
    }
    const char *host_end = slash ? slash : (p + strlen(p));
    const char *port_sep = strchr(p, ':');
    if (port_sep && port_sep < host_end) {
        size_t hlen = (size_t)(port_sep - p);
        if (hlen == 0u || hlen >= host_cap) return false;
        memcpy(out_host, p, hlen);
        out_host[hlen] = '\0';
        *out_port = atoi(port_sep + 1);
    } else {
        size_t hlen = (size_t)(host_end - p);
        if (hlen == 0u || hlen >= host_cap) return false;
        memcpy(out_host, p, hlen);
        out_host[hlen] = '\0';
    }
    if (slash && slash[1] != '\0') {
        *out_db = atoi(slash + 1);
    }
    return true;
}
#endif

static void load_fallback_file(csg_sync_store_t *st) {
    if (!st || st->fallback_file[0] == '\0') return;
    FILE *f = fopen(st->fallback_file, "rb");
    if (!f) return;
    char magic[8] = {0};
    if (fread(magic, 1u, 8u, f) != 8u || memcmp(magic, "CSGSTR01", 8u) != 0) {
        (void)fclose(f);
        return;
    }
    size_t cc = 0u, rc = 0u, dc = 0u, sc = 0u;
    uint64_t nseq = 0u;
    if (fread(&cc, sizeof(cc), 1u, f) == 1u &&
        fread(&rc, sizeof(rc), 1u, f) == 1u &&
        fread(&dc, sizeof(dc), 1u, f) == 1u &&
        fread(&sc, sizeof(sc), 1u, f) == 1u &&
        fread(&nseq, sizeof(nseq), 1u, f) == 1u &&
        cc <= CSG_STORE_MEM_CHAINS &&
        rc <= CSG_STORE_MEM_RECORDS &&
        dc <= CSG_STORE_MEM_DEVICES &&
        sc <= CSG_STORE_MEM_SNAPSHOTS) {
        if ((cc == 0u || fread(st->chains, sizeof(csg_store_chain_t), cc, f) == cc) &&
            (rc == 0u || fread(st->records, sizeof(csg_store_record_t), rc, f) == rc) &&
            (dc == 0u || fread(st->devices, sizeof(csg_store_device_t), dc, f) == dc) &&
            (sc == 0u || fread(st->snapshots, sizeof(csg_store_snapshot_t), sc, f) == sc)) {
            st->chain_count = cc;
            st->record_count = rc;
            st->device_count = dc;
            st->snapshot_count = sc;
            st->next_seq = nseq;
        }
    }
    (void)fclose(f);
}

bool csg_sync_store_flush_fallback(const csg_sync_store_t *st) {
    if (!st || st->fallback_file[0] == '\0') return false;
    char tmp[300];
    int n = snprintf(tmp, sizeof(tmp), "%s.tmp", st->fallback_file);
    if (n <= 0 || (size_t)n >= sizeof(tmp)) return false;
    FILE *f = fopen(tmp, "wb");
    if (!f) return false;
    bool ok = fwrite("CSGSTR01", 1u, 8u, f) == 8u &&
              fwrite(&st->chain_count, sizeof(st->chain_count), 1u, f) == 1u &&
              fwrite(&st->record_count, sizeof(st->record_count), 1u, f) == 1u &&
              fwrite(&st->device_count, sizeof(st->device_count), 1u, f) == 1u &&
              fwrite(&st->snapshot_count, sizeof(st->snapshot_count), 1u, f) == 1u &&
              fwrite(&st->next_seq, sizeof(st->next_seq), 1u, f) == 1u &&
              (st->chain_count == 0u || fwrite(st->chains, sizeof(csg_store_chain_t), st->chain_count, f) == st->chain_count) &&
              (st->record_count == 0u || fwrite(st->records, sizeof(csg_store_record_t), st->record_count, f) == st->record_count) &&
              (st->device_count == 0u || fwrite(st->devices, sizeof(csg_store_device_t), st->device_count, f) == st->device_count) &&
              (st->snapshot_count == 0u || fwrite(st->snapshots, sizeof(csg_store_snapshot_t), st->snapshot_count, f) == st->snapshot_count);
    int crc = fclose(f);
    if (!ok || crc != 0) {
        (void)remove(tmp);
        return false;
    }
    if (rename(tmp, st->fallback_file) != 0) {
        (void)remove(tmp);
        return false;
    }
    return true;
}

csg_sync_store_t *csg_sync_store_open(
    const char *pg_uri,
    const char *redis_uri,
    const char *fallback_file
) {
    csg_sync_store_t *st = (csg_sync_store_t *)calloc(1u, sizeof(*st));
    if (!st) return NULL;
    if (fallback_file && fallback_file[0] != '\0') {
        copy_str(st->fallback_file, sizeof(st->fallback_file), fallback_file);
        load_fallback_file(st);
    }

    const char *effective_pg = (pg_uri && pg_uri[0] != '\0') ? pg_uri : getenv("CSG_PG_URI");
    const char *effective_redis = (redis_uri && redis_uri[0] != '\0') ? redis_uri : getenv("CSG_REDIS_URI");
    (void)effective_pg;
    (void)effective_redis;

#ifdef CSG_HAVE_LIBPQ
    if (effective_pg && effective_pg[0] != '\0') {
        PGconn *conn = PQconnectdb(effective_pg);
        if (conn && PQstatus(conn) == CONNECTION_OK) {
            st->pg = conn;
            st->backends |= CSG_STORE_BACKEND_POSTGRES;
        } else if (conn) {
            PQfinish(conn);
        }
    }
#endif

#ifdef CSG_HAVE_HIREDIS
    if (effective_redis && effective_redis[0] != '\0') {
        char rhost[128] = {0};
        char rpass[128] = {0};
        int rport = 6379;
        int rdb = 0;
        if (parse_redis_uri(effective_redis, rhost, sizeof(rhost), &rport, rpass, sizeof(rpass), &rdb)) {
            struct timeval tv = {2, 0};
            redisContext *rc = redisConnectWithTimeout(rhost, rport, tv);
            if (rc && rc->err == 0) {
                bool auth_ok = true;
                if (rpass[0] != '\0') {
                    redisReply *rep = (redisReply *)redisCommand(rc, "AUTH %s", rpass);
                    if (!rep || rep->type == REDIS_REPLY_ERROR) auth_ok = false;
                    if (rep) freeReplyObject(rep);
                }
                if (auth_ok && rdb > 0) {
                    redisReply *rep = (redisReply *)redisCommand(rc, "SELECT %d", rdb);
                    if (!rep || rep->type == REDIS_REPLY_ERROR) auth_ok = false;
                    if (rep) freeReplyObject(rep);
                }
                memset(rpass, 0, sizeof(rpass));
                if (auth_ok) {
                    st->redis = rc;
                    st->backends |= CSG_STORE_BACKEND_REDIS;
                } else {
                    redisFree(rc);
                }
            } else if (rc) {
                redisFree(rc);
            }
        }
    }
#endif

    return st;
}

void csg_sync_store_close(csg_sync_store_t *st) {
    if (!st) return;
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        PQfinish(st->pg);
        st->pg = NULL;
    }
#endif
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisFree(st->redis);
        st->redis = NULL;
    }
#endif
    free(st);
}

uint32_t csg_sync_store_backends(const csg_sync_store_t *st) {
    return st ? st->backends : 0u;
}

csg_store_err_t csg_sync_store_ensure_schema(csg_sync_store_t *st) {
    if (!st) return CSG_STORE_ERR_ARG;
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        static const char *ddl =
            "CREATE TABLE IF NOT EXISTS csg_sync_chains ("
            "  sync_chain_id TEXT PRIMARY KEY,"
            "  account_id TEXT NOT NULL,"
            "  key_version SMALLINT NOT NULL DEFAULT 1,"
            "  created_ms BIGINT NOT NULL,"
            "  updated_ms BIGINT NOT NULL"
            ");"
            "CREATE TABLE IF NOT EXISTS csg_sync_records ("
            "  seq BIGSERIAL PRIMARY KEY,"
            "  sync_chain_id TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,"
            "  entity_id TEXT NOT NULL,"
            "  version BIGINT NOT NULL,"
            "  op SMALLINT NOT NULL,"
            "  ciphertext TEXT NOT NULL,"
            "  updated_ms BIGINT NOT NULL,"
            "  UNIQUE (sync_chain_id, entity_id, version)"
            ");"
            "CREATE INDEX IF NOT EXISTS idx_csg_sync_records_chain_seq ON csg_sync_records(sync_chain_id, seq);"
            "CREATE INDEX IF NOT EXISTS idx_csg_sync_records_chain_entity_ver ON csg_sync_records(sync_chain_id, entity_id, version DESC);"
            "CREATE TABLE IF NOT EXISTS csg_trusted_devices ("
            "  sync_chain_id TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,"
            "  device_id TEXT NOT NULL,"
            "  label TEXT NOT NULL DEFAULT '',"
            "  pubkey_hex TEXT NOT NULL,"
            "  token_hash TEXT NOT NULL DEFAULT '',"
            "  state SMALLINT NOT NULL DEFAULT 0,"
            "  last_cursor BIGINT NOT NULL DEFAULT 0,"
            "  expires_sec BIGINT NOT NULL DEFAULT 0,"
            "  revoked_sec BIGINT NOT NULL DEFAULT 0,"
            "  updated_ms BIGINT NOT NULL,"
            "  PRIMARY KEY (sync_chain_id, device_id)"
            ");"
            "CREATE TABLE IF NOT EXISTS csg_api_snapshots ("
            "  sync_chain_id TEXT NOT NULL REFERENCES csg_sync_chains(sync_chain_id) ON DELETE CASCADE,"
            "  endpoint_key TEXT NOT NULL,"
            "  payload_json TEXT NOT NULL,"
            "  etag TEXT NOT NULL DEFAULT '',"
            "  ttl_sec INTEGER NOT NULL DEFAULT 30,"
            "  updated_ms BIGINT NOT NULL,"
            "  PRIMARY KEY (sync_chain_id, endpoint_key)"
            ");";
        PGresult *res = PQexec(st->pg, ddl);
        ExecStatusType s = PQresultStatus(res);
        PQclear(res);
        if (s != PGRES_COMMAND_OK) return CSG_STORE_ERR_BACKEND;
    }
#endif
    return CSG_STORE_OK;
}

/* ---- Chains ---- */

csg_store_err_t csg_sync_store_upsert_chain(
    csg_sync_store_t *st,
    const csg_store_chain_t *chain
) {
    if (!st || !chain || chain->sync_chain_id[0] == '\0' || chain->account_id[0] == '\0') {
        return CSG_STORE_ERR_ARG;
    }
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        char kver[16], cms[32], ums[32];
        snprintf(kver, sizeof(kver), "%u", (unsigned)chain->key_version);
        snprintf(cms, sizeof(cms), "%lld", (long long)chain->created_ms);
        snprintf(ums, sizeof(ums), "%lld", (long long)chain->updated_ms);
        const char *params[5] = {chain->sync_chain_id, chain->account_id, kver, cms, ums};
        PGresult *res = PQexecParams(
            st->pg,
            "INSERT INTO csg_sync_chains(sync_chain_id, account_id, key_version, created_ms, updated_ms) "
            "VALUES($1, $2, $3, $4, $5) "
            "ON CONFLICT(sync_chain_id) DO UPDATE SET account_id=EXCLUDED.account_id, "
            "key_version=EXCLUDED.key_version, updated_ms=EXCLUDED.updated_ms;",
            5, NULL, params, NULL, NULL, 0
        );
        ExecStatusType s = PQresultStatus(res);
        PQclear(res);
        return s == PGRES_COMMAND_OK ? CSG_STORE_OK : CSG_STORE_ERR_BACKEND;
    }
#endif
    for (size_t i = 0; i < st->chain_count; ++i) {
        if (strcmp(st->chains[i].sync_chain_id, chain->sync_chain_id) == 0) {
            st->chains[i] = *chain;
            return CSG_STORE_OK;
        }
    }
    if (st->chain_count >= CSG_STORE_MEM_CHAINS) return CSG_STORE_ERR_FULL;
    st->chains[st->chain_count++] = *chain;
    return CSG_STORE_OK;
}

csg_store_err_t csg_sync_store_get_chain(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    csg_store_chain_t *out_chain
) {
    if (!st || !sync_chain_id || sync_chain_id[0] == '\0' || !out_chain) {
        return CSG_STORE_ERR_ARG;
    }
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        const char *params[1] = {sync_chain_id};
        PGresult *res = PQexecParams(
            st->pg,
            "SELECT sync_chain_id, account_id, key_version, created_ms, updated_ms "
            "FROM csg_sync_chains WHERE sync_chain_id=$1;",
            1, NULL, params, NULL, NULL, 0
        );
        if (PQresultStatus(res) != PGRES_TUPLES_OK) {
            PQclear(res);
            return CSG_STORE_ERR_BACKEND;
        }
        if (PQntuples(res) == 0) {
            PQclear(res);
            return CSG_STORE_ERR_NOTFOUND;
        }
        memset(out_chain, 0, sizeof(*out_chain));
        copy_str(out_chain->sync_chain_id, sizeof(out_chain->sync_chain_id), PQgetvalue(res, 0, 0));
        copy_str(out_chain->account_id, sizeof(out_chain->account_id), PQgetvalue(res, 0, 1));
        out_chain->key_version = (uint8_t)atoi(PQgetvalue(res, 0, 2));
        out_chain->created_ms = (int64_t)strtoll(PQgetvalue(res, 0, 3), NULL, 10);
        out_chain->updated_ms = (int64_t)strtoll(PQgetvalue(res, 0, 4), NULL, 10);
        PQclear(res);
        return CSG_STORE_OK;
    }
#endif
    for (size_t i = 0; i < st->chain_count; ++i) {
        if (strcmp(st->chains[i].sync_chain_id, sync_chain_id) == 0) {
            *out_chain = st->chains[i];
            return CSG_STORE_OK;
        }
    }
    return CSG_STORE_ERR_NOTFOUND;
}

/* ---- Encrypted Records ---- */

csg_store_err_t csg_sync_store_append_record(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *entity_id,
    uint64_t base_version,
    uint8_t op,
    const char *ciphertext_b64,
    int64_t updated_ms,
    uint64_t *out_seq,
    uint64_t *out_new_version,
    uint64_t *out_conflict_version
) {
    if (!st || !sync_chain_id || !sync_chain_id[0] || !entity_id || !entity_id[0] || !ciphertext_b64) {
        return CSG_STORE_ERR_ARG;
    }
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        PGresult *bg = PQexec(st->pg, "BEGIN ISOLATION LEVEL SERIALIZABLE;");
        if (PQresultStatus(bg) != PGRES_COMMAND_OK) {
            PQclear(bg);
            return CSG_STORE_ERR_BACKEND;
        }
        PQclear(bg);

        /* Serialize concurrent writers for the same (sync_chain_id, entity_id) pair
         * via transaction-scoped advisory lock so MAX(version) + INSERT is atomic. */
        const char *qparams[2] = {sync_chain_id, entity_id};
        PGresult *lk = PQexecParams(
            st->pg,
            "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2));",
            2, NULL, qparams, NULL, NULL, 0
        );
        if (PQresultStatus(lk) != PGRES_TUPLES_OK) {
            PQclear(lk);
            PQclear(PQexec(st->pg, "ROLLBACK;"));
            return CSG_STORE_ERR_BACKEND;
        }
        PQclear(lk);

        PGresult *qr = PQexecParams(
            st->pg,
            "SELECT COALESCE(MAX(version), 0) FROM csg_sync_records WHERE sync_chain_id=$1 AND entity_id=$2;",
            2, NULL, qparams, NULL, NULL, 0
        );
        if (PQresultStatus(qr) != PGRES_TUPLES_OK) {
            PQclear(qr);
            PQclear(PQexec(st->pg, "ROLLBACK;"));
            return CSG_STORE_ERR_BACKEND;
        }
        uint64_t cur_ver = strtoull(PQgetvalue(qr, 0, 0), NULL, 10);
        PQclear(qr);
        if (cur_ver != base_version) {
            PQclear(PQexec(st->pg, "ROLLBACK;"));
            if (out_conflict_version) *out_conflict_version = cur_ver;
            return CSG_STORE_ERR_CONFLICT;
        }
        char nver[32], op_s[16], ums[32];
        snprintf(nver, sizeof(nver), "%llu", (unsigned long long)(cur_ver + 1u));
        snprintf(op_s, sizeof(op_s), "%u", (unsigned)op);
        snprintf(ums, sizeof(ums), "%lld", (long long)updated_ms);
        const char *iparams[6] = {sync_chain_id, entity_id, nver, op_s, ciphertext_b64, ums};
        PGresult *ir = PQexecParams(
            st->pg,
            "INSERT INTO csg_sync_records(sync_chain_id, entity_id, version, op, ciphertext, updated_ms) "
            "VALUES($1, $2, $3, $4, $5, $6) ON CONFLICT (sync_chain_id, entity_id, version) DO NOTHING RETURNING seq;",
            6, NULL, iparams, NULL, NULL, 0
        );
        if (PQresultStatus(ir) != PGRES_TUPLES_OK) {
            const char *sqlstate = PQresultErrorField(ir, PG_DIAG_SQLSTATE);
            int is_conflict = sqlstate && (strcmp(sqlstate, "23505") == 0 || strcmp(sqlstate, "40001") == 0);
            PQclear(ir);
            PQclear(PQexec(st->pg, "ROLLBACK;"));
            if (is_conflict) {
                if (out_conflict_version) *out_conflict_version = cur_ver + 1u;
                return CSG_STORE_ERR_CONFLICT;
            }
            return CSG_STORE_ERR_BACKEND;
        }
        if (PQntuples(ir) == 0) {
            PQclear(ir);
            PQclear(PQexec(st->pg, "ROLLBACK;"));
            if (out_conflict_version) *out_conflict_version = cur_ver + 1u;
            return CSG_STORE_ERR_CONFLICT;
        }
        uint64_t seq = strtoull(PQgetvalue(ir, 0, 0), NULL, 10);
        PQclear(ir);
        PGresult *cm = PQexec(st->pg, "COMMIT;");
        ExecStatusType cms = PQresultStatus(cm);
        const char *cm_state = PQresultErrorField(cm, PG_DIAG_SQLSTATE);
        int cm_conflict = cm_state && strcmp(cm_state, "40001") == 0;
        PQclear(cm);
        if (cms != PGRES_COMMAND_OK) {
            if (cm_conflict) {
                if (out_conflict_version) *out_conflict_version = cur_ver + 1u;
                return CSG_STORE_ERR_CONFLICT;
            }
            return CSG_STORE_ERR_BACKEND;
        }
        if (out_seq) *out_seq = seq;
        if (out_new_version) *out_new_version = cur_ver + 1u;
        return CSG_STORE_OK;
    }
#endif
    uint64_t cur_ver = 0u;
    for (size_t i = 0; i < st->record_count; ++i) {
        if (strcmp(st->records[i].sync_chain_id, sync_chain_id) == 0 &&
            strcmp(st->records[i].entity_id, entity_id) == 0 &&
            st->records[i].version > cur_ver) {
            cur_ver = st->records[i].version;
        }
    }
    if (cur_ver != base_version) {
        if (out_conflict_version) *out_conflict_version = cur_ver;
        return CSG_STORE_ERR_CONFLICT;
    }
    if (st->record_count >= CSG_STORE_MEM_RECORDS) return CSG_STORE_ERR_FULL;
    csg_store_record_t *r = &st->records[st->record_count++];
    memset(r, 0, sizeof(*r));
    r->seq = ++st->next_seq;
    copy_str(r->sync_chain_id, sizeof(r->sync_chain_id), sync_chain_id);
    copy_str(r->entity_id, sizeof(r->entity_id), entity_id);
    r->version = cur_ver + 1u;
    r->op = op;
    copy_str(r->ciphertext, sizeof(r->ciphertext), ciphertext_b64);
    r->updated_ms = updated_ms;
    if (out_seq) *out_seq = r->seq;
    if (out_new_version) *out_new_version = r->version;
    return CSG_STORE_OK;
}

csg_store_err_t csg_sync_store_pull_records(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    uint64_t after_seq,
    size_t max_records,
    csg_store_record_t *out_records,
    size_t *out_count,
    bool *out_has_more
) {
    if (!st || !sync_chain_id || !sync_chain_id[0] || !out_records || !out_count || max_records == 0u) {
        return CSG_STORE_ERR_ARG;
    }
    *out_count = 0u;
    if (out_has_more) *out_has_more = false;
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        char aseq[32], lim[32];
        snprintf(aseq, sizeof(aseq), "%llu", (unsigned long long)after_seq);
        snprintf(lim, sizeof(lim), "%zu", max_records + 1u);
        const char *params[3] = {sync_chain_id, aseq, lim};
        PGresult *res = PQexecParams(
            st->pg,
            "SELECT seq, sync_chain_id, entity_id, version, op, ciphertext, updated_ms "
            "FROM csg_sync_records WHERE sync_chain_id=$1 AND seq>$2 ORDER BY seq ASC LIMIT $3;",
            3, NULL, params, NULL, NULL, 0
        );
        if (PQresultStatus(res) != PGRES_TUPLES_OK) {
            PQclear(res);
            return CSG_STORE_ERR_BACKEND;
        }
        int rows = PQntuples(res);
        size_t take = (size_t)rows;
        if (take > max_records) {
            take = max_records;
            if (out_has_more) *out_has_more = true;
        }
        for (size_t i = 0; i < take; ++i) {
            csg_store_record_t *r = &out_records[i];
            memset(r, 0, sizeof(*r));
            r->seq = strtoull(PQgetvalue(res, (int)i, 0), NULL, 10);
            copy_str(r->sync_chain_id, sizeof(r->sync_chain_id), PQgetvalue(res, (int)i, 1));
            copy_str(r->entity_id, sizeof(r->entity_id), PQgetvalue(res, (int)i, 2));
            r->version = strtoull(PQgetvalue(res, (int)i, 3), NULL, 10);
            r->op = (uint8_t)atoi(PQgetvalue(res, (int)i, 4));
            copy_str(r->ciphertext, sizeof(r->ciphertext), PQgetvalue(res, (int)i, 5));
            r->updated_ms = (int64_t)strtoll(PQgetvalue(res, (int)i, 6), NULL, 10);
        }
        *out_count = take;
        PQclear(res);
        return CSG_STORE_OK;
    }
#endif
    size_t n = 0u;
    for (size_t i = 0; i < st->record_count; ++i) {
        if (strcmp(st->records[i].sync_chain_id, sync_chain_id) == 0 &&
            st->records[i].seq > after_seq) {
            if (n >= max_records) {
                if (out_has_more) *out_has_more = true;
                break;
            }
            out_records[n++] = st->records[i];
        }
    }
    *out_count = n;
    return CSG_STORE_OK;
}

/* ---- Trusted Devices ---- */

csg_store_err_t csg_sync_store_upsert_device(
    csg_sync_store_t *st,
    const csg_store_device_t *dev
) {
    if (!st || !dev || dev->sync_chain_id[0] == '\0' || dev->device_id[0] == '\0') {
        return CSG_STORE_ERR_ARG;
    }
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        char st_s[16], cur_s[32], exp_s[32], rev_s[32], ums[32];
        snprintf(st_s, sizeof(st_s), "%u", (unsigned)dev->state);
        snprintf(cur_s, sizeof(cur_s), "%llu", (unsigned long long)dev->last_cursor);
        snprintf(exp_s, sizeof(exp_s), "%lld", (long long)dev->expires_sec);
        snprintf(rev_s, sizeof(rev_s), "%lld", (long long)dev->revoked_sec);
        snprintf(ums, sizeof(ums), "%lld", (long long)dev->updated_ms);
        const char *params[10] = {
            dev->sync_chain_id, dev->device_id, dev->label, dev->pubkey_hex,
            dev->token_hash, st_s, cur_s, exp_s, rev_s, ums
        };
        PGresult *res = PQexecParams(
            st->pg,
            "INSERT INTO csg_trusted_devices(sync_chain_id, device_id, label, pubkey_hex, token_hash, "
            "state, last_cursor, expires_sec, revoked_sec, updated_ms) "
            "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) "
            "ON CONFLICT(sync_chain_id, device_id) DO UPDATE SET label=EXCLUDED.label, "
            "pubkey_hex=EXCLUDED.pubkey_hex, token_hash=EXCLUDED.token_hash, state=EXCLUDED.state, "
            "last_cursor=EXCLUDED.last_cursor, expires_sec=EXCLUDED.expires_sec, "
            "revoked_sec=EXCLUDED.revoked_sec, updated_ms=EXCLUDED.updated_ms;",
            10, NULL, params, NULL, NULL, 0
        );
        ExecStatusType s = PQresultStatus(res);
        PQclear(res);
        if (s != PGRES_COMMAND_OK) return CSG_STORE_ERR_BACKEND;
    }
#endif
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisReply *rep = (redisReply *)redisCommand(
            st->redis, "SET csg:trust:%s:%s %u EX 3600",
            dev->sync_chain_id, dev->device_id, (unsigned)dev->state
        );
        if (rep) freeReplyObject(rep);
    }
#endif
    if (st->backends & CSG_STORE_BACKEND_POSTGRES) return CSG_STORE_OK;
    for (size_t i = 0; i < st->device_count; ++i) {
        if (strcmp(st->devices[i].sync_chain_id, dev->sync_chain_id) == 0 &&
            strcmp(st->devices[i].device_id, dev->device_id) == 0) {
            st->devices[i] = *dev;
            return CSG_STORE_OK;
        }
    }
    if (st->device_count >= CSG_STORE_MEM_DEVICES) return CSG_STORE_ERR_FULL;
    st->devices[st->device_count++] = *dev;
    return CSG_STORE_OK;
}

csg_store_err_t csg_sync_store_get_device(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *device_id,
    csg_store_device_t *out_dev
) {
    if (!st || !sync_chain_id || !device_id || !out_dev) return CSG_STORE_ERR_ARG;
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        const char *params[2] = {sync_chain_id, device_id};
        PGresult *res = PQexecParams(
            st->pg,
            "SELECT sync_chain_id, device_id, label, pubkey_hex, token_hash, state, "
            "last_cursor, expires_sec, revoked_sec, updated_ms "
            "FROM csg_trusted_devices WHERE sync_chain_id=$1 AND device_id=$2;",
            2, NULL, params, NULL, NULL, 0
        );
        if (PQresultStatus(res) != PGRES_TUPLES_OK) {
            PQclear(res);
            return CSG_STORE_ERR_BACKEND;
        }
        if (PQntuples(res) == 0) {
            PQclear(res);
            return CSG_STORE_ERR_NOTFOUND;
        }
        memset(out_dev, 0, sizeof(*out_dev));
        copy_str(out_dev->sync_chain_id, sizeof(out_dev->sync_chain_id), PQgetvalue(res, 0, 0));
        copy_str(out_dev->device_id, sizeof(out_dev->device_id), PQgetvalue(res, 0, 1));
        copy_str(out_dev->label, sizeof(out_dev->label), PQgetvalue(res, 0, 2));
        copy_str(out_dev->pubkey_hex, sizeof(out_dev->pubkey_hex), PQgetvalue(res, 0, 3));
        copy_str(out_dev->token_hash, sizeof(out_dev->token_hash), PQgetvalue(res, 0, 4));
        out_dev->state = (uint8_t)atoi(PQgetvalue(res, 0, 5));
        out_dev->last_cursor = strtoull(PQgetvalue(res, 0, 6), NULL, 10);
        out_dev->expires_sec = (int64_t)strtoll(PQgetvalue(res, 0, 7), NULL, 10);
        out_dev->revoked_sec = (int64_t)strtoll(PQgetvalue(res, 0, 8), NULL, 10);
        out_dev->updated_ms = (int64_t)strtoll(PQgetvalue(res, 0, 9), NULL, 10);
        PQclear(res);
        return CSG_STORE_OK;
    }
#endif
    for (size_t i = 0; i < st->device_count; ++i) {
        if (strcmp(st->devices[i].sync_chain_id, sync_chain_id) == 0 &&
            strcmp(st->devices[i].device_id, device_id) == 0) {
            *out_dev = st->devices[i];
            return CSG_STORE_OK;
        }
    }
    return CSG_STORE_ERR_NOTFOUND;
}

csg_store_err_t csg_sync_store_revoke_device(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *device_id,
    int64_t revoked_sec
) {
    if (!st || !sync_chain_id || !device_id) return CSG_STORE_ERR_ARG;
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisReply *rep = (redisReply *)redisCommand(
            st->redis, "SET csg:trust:%s:%s 2 EX 3600", sync_chain_id, device_id
        );
        if (rep) freeReplyObject(rep);
    }
#endif
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        char rsec[32], ums[32];
        snprintf(rsec, sizeof(rsec), "%lld", (long long)revoked_sec);
        snprintf(ums, sizeof(ums), "%lld", (long long)(revoked_sec * 1000LL));
        const char *params[4] = {rsec, ums, sync_chain_id, device_id};
        PGresult *res = PQexecParams(
            st->pg,
            "UPDATE csg_trusted_devices SET state=2, token_hash='', revoked_sec=$1, updated_ms=$2 "
            "WHERE sync_chain_id=$3 AND device_id=$4;",
            4, NULL, params, NULL, NULL, 0
        );
        ExecStatusType s = PQresultStatus(res);
        const char *nt = PQcmdTuples(res);
        int affected = nt ? atoi(nt) : 0;
        PQclear(res);
        if (s != PGRES_COMMAND_OK) return CSG_STORE_ERR_BACKEND;
        return affected > 0 ? CSG_STORE_OK : CSG_STORE_ERR_NOTFOUND;
    }
#endif
    for (size_t i = 0; i < st->device_count; ++i) {
        if (strcmp(st->devices[i].sync_chain_id, sync_chain_id) == 0 &&
            strcmp(st->devices[i].device_id, device_id) == 0) {
            st->devices[i].state = 2u;
            st->devices[i].token_hash[0] = '\0';
            st->devices[i].revoked_sec = revoked_sec;
            st->devices[i].updated_ms = revoked_sec * 1000LL;
            return CSG_STORE_OK;
        }
    }
    return CSG_STORE_ERR_NOTFOUND;
}

/* ---- Hot API Snapshot Cache (Redis + Postgres / memory fallback) ---- */

csg_store_err_t csg_sync_store_cache_put(
    csg_sync_store_t *st,
    const csg_store_snapshot_t *snap
) {
    if (!st || !snap || snap->sync_chain_id[0] == '\0' || snap->endpoint_key[0] == '\0') {
        return CSG_STORE_ERR_ARG;
    }
    int32_t ttl = snap->ttl_sec > 0 ? snap->ttl_sec : 30;
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisReply *rep = (redisReply *)redisCommand(
            st->redis, "SET csg:api:%s:%s %s EX %d",
            snap->sync_chain_id, snap->endpoint_key, snap->payload_json, (int)ttl
        );
        if (rep) freeReplyObject(rep);
    }
#endif
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        char ttl_s[16], ums[32];
        snprintf(ttl_s, sizeof(ttl_s), "%d", (int)ttl);
        snprintf(ums, sizeof(ums), "%lld", (long long)snap->updated_ms);
        const char *params[6] = {
            snap->sync_chain_id, snap->endpoint_key, snap->payload_json, snap->etag, ttl_s, ums
        };
        PGresult *res = PQexecParams(
            st->pg,
            "INSERT INTO csg_api_snapshots(sync_chain_id, endpoint_key, payload_json, etag, ttl_sec, updated_ms) "
            "VALUES($1,$2,$3,$4,$5,$6) "
            "ON CONFLICT(sync_chain_id, endpoint_key) DO UPDATE SET payload_json=EXCLUDED.payload_json, "
            "etag=EXCLUDED.etag, ttl_sec=EXCLUDED.ttl_sec, updated_ms=EXCLUDED.updated_ms;",
            6, NULL, params, NULL, NULL, 0
        );
        ExecStatusType s = PQresultStatus(res);
        PQclear(res);
        return s == PGRES_COMMAND_OK ? CSG_STORE_OK : CSG_STORE_ERR_BACKEND;
    }
#endif
    for (size_t i = 0; i < st->snapshot_count; ++i) {
        if (strcmp(st->snapshots[i].sync_chain_id, snap->sync_chain_id) == 0 &&
            strcmp(st->snapshots[i].endpoint_key, snap->endpoint_key) == 0) {
            st->snapshots[i] = *snap;
            st->snapshots[i].ttl_sec = ttl;
            return CSG_STORE_OK;
        }
    }
    if (st->snapshot_count >= CSG_STORE_MEM_SNAPSHOTS) return CSG_STORE_ERR_FULL;
    st->snapshots[st->snapshot_count] = *snap;
    st->snapshots[st->snapshot_count].ttl_sec = ttl;
    st->snapshot_count++;
    return CSG_STORE_OK;
}

csg_store_err_t csg_sync_store_cache_get(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *endpoint_key,
    int64_t now_ms,
    csg_store_snapshot_t *out_snap
) {
    if (!st || !sync_chain_id || !endpoint_key || !out_snap) return CSG_STORE_ERR_ARG;
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisReply *rep = (redisReply *)redisCommand(
            st->redis, "GET csg:api:%s:%s", sync_chain_id, endpoint_key
        );
        if (rep) {
            if (rep->type == REDIS_REPLY_STRING && rep->str) {
                memset(out_snap, 0, sizeof(*out_snap));
                copy_str(out_snap->sync_chain_id, sizeof(out_snap->sync_chain_id), sync_chain_id);
                copy_str(out_snap->endpoint_key, sizeof(out_snap->endpoint_key), endpoint_key);
                copy_str(out_snap->payload_json, sizeof(out_snap->payload_json), rep->str);
                out_snap->updated_ms = now_ms;
                freeReplyObject(rep);
                return CSG_STORE_OK;
            }
            freeReplyObject(rep);
        }
    }
#endif
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        const char *params[2] = {sync_chain_id, endpoint_key};
        PGresult *res = PQexecParams(
            st->pg,
            "SELECT payload_json, etag, ttl_sec, updated_ms FROM csg_api_snapshots "
            "WHERE sync_chain_id=$1 AND endpoint_key=$2;",
            2, NULL, params, NULL, NULL, 0
        );
        if (PQresultStatus(res) != PGRES_TUPLES_OK) {
            PQclear(res);
            return CSG_STORE_ERR_BACKEND;
        }
        if (PQntuples(res) == 0) {
            PQclear(res);
            return CSG_STORE_ERR_NOTFOUND;
        }
        int32_t ttl = (int32_t)atoi(PQgetvalue(res, 0, 2));
        int64_t ums = (int64_t)strtoll(PQgetvalue(res, 0, 3), NULL, 10);
        if (ttl > 0 && now_ms > ums + (int64_t)ttl * 1000LL) {
            PQclear(res);
            return CSG_STORE_ERR_NOTFOUND;
        }
        memset(out_snap, 0, sizeof(*out_snap));
        copy_str(out_snap->sync_chain_id, sizeof(out_snap->sync_chain_id), sync_chain_id);
        copy_str(out_snap->endpoint_key, sizeof(out_snap->endpoint_key), endpoint_key);
        copy_str(out_snap->payload_json, sizeof(out_snap->payload_json), PQgetvalue(res, 0, 0));
        copy_str(out_snap->etag, sizeof(out_snap->etag), PQgetvalue(res, 0, 1));
        out_snap->ttl_sec = ttl;
        out_snap->updated_ms = ums;
        PQclear(res);
        return CSG_STORE_OK;
    }
#endif
    for (size_t i = 0; i < st->snapshot_count; ++i) {
        if (strcmp(st->snapshots[i].sync_chain_id, sync_chain_id) == 0 &&
            strcmp(st->snapshots[i].endpoint_key, endpoint_key) == 0) {
            int64_t exp_ms = st->snapshots[i].updated_ms + (int64_t)st->snapshots[i].ttl_sec * 1000LL;
            if (st->snapshots[i].ttl_sec > 0 && now_ms > exp_ms) {
                return CSG_STORE_ERR_NOTFOUND;
            }
            *out_snap = st->snapshots[i];
            return CSG_STORE_OK;
        }
    }
    return CSG_STORE_ERR_NOTFOUND;
}

csg_store_err_t csg_sync_store_cache_invalidate(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *endpoint_key
) {
    if (!st || !sync_chain_id || !endpoint_key) return CSG_STORE_ERR_ARG;
#ifdef CSG_HAVE_HIREDIS
    if (st->redis) {
        redisReply *rep = (redisReply *)redisCommand(
            st->redis, "DEL csg:api:%s:%s", sync_chain_id, endpoint_key
        );
        if (rep) freeReplyObject(rep);
    }
#endif
#ifdef CSG_HAVE_LIBPQ
    if (st->pg) {
        const char *params[2] = {sync_chain_id, endpoint_key};
        PGresult *res = PQexecParams(
            st->pg,
            "DELETE FROM csg_api_snapshots WHERE sync_chain_id=$1 AND endpoint_key=$2;",
            2, NULL, params, NULL, NULL, 0
        );
        PQclear(res);
        return CSG_STORE_OK;
    }
#endif
    for (size_t i = 0; i < st->snapshot_count; ++i) {
        if (strcmp(st->snapshots[i].sync_chain_id, sync_chain_id) == 0 &&
            strcmp(st->snapshots[i].endpoint_key, endpoint_key) == 0) {
            st->snapshots[i] = st->snapshots[st->snapshot_count - 1u];
            st->snapshot_count--;
            return CSG_STORE_OK;
        }
    }
    return CSG_STORE_OK;
}
