#define _POSIX_C_SOURCE 200809L

#include "csg_accounts.h"

#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

static void copy_str(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0) {
        return;
    }
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) {
        n = cap - 1;
    }
    memcpy(dst, src, n);
    dst[n] = '\0';
}

static bool str_eq(const char *a, const char *b) {
    if (!a || !b) {
        return false;
    }
    return strcmp(a, b) == 0;
}

void csg_accounts_init(csg_account_store_t *store) {
    if (!store) {
        return;
    }
    memset(store, 0, sizeof(*store));
    store->primary_index = -1;
    store->quota_floor_pct = 5.0;
}

static void demote_all_to_rotation(csg_account_store_t *store) {
    for (size_t i = 0; i < store->count; i++) {
        store->accounts[i].role = CSG_ROLE_ROTATION;
    }
    store->primary_index = -1;
}

bool csg_accounts_add(
    csg_account_store_t *store,
    const char *id,
    const char *email,
    const char *display_name,
    const char *label,
    const char *provider,
    csg_account_role_t role,
    int *out_index
) {
    if (!store || !id || !id[0] || !email || !email[0]) {
        return false;
    }
    if (store->count >= CSG_MAX_ACCOUNTS) {
        return false;
    }
    if (csg_accounts_find(store, id) != NULL) {
        return false;
    }

    if (role == CSG_ROLE_PRIMARY) {
        demote_all_to_rotation(store);
    }

    size_t idx = store->count++;
    csg_account_t *a = &store->accounts[idx];
    memset(a, 0, sizeof(*a));
    copy_str(a->id, sizeof(a->id), id);
    copy_str(a->email, sizeof(a->email), email);
    copy_str(a->display_name, sizeof(a->display_name), display_name ? display_name : email);
    copy_str(a->label, sizeof(a->label), label ? label : (role == CSG_ROLE_PRIMARY ? "primary" : "rotation"));
    copy_str(a->provider, sizeof(a->provider), provider ? provider : "google");
    copy_str(a->plan_tier, sizeof(a->plan_tier), "Google AI Ultra");
    a->role = role;
    a->state = CSG_ACCT_ACTIVE;
    a->flex_credits_remaining = 0.0;

    if (role == CSG_ROLE_PRIMARY) {
        store->primary_index = (int)idx;
    }
    if (out_index) {
        *out_index = (int)idx;
    }
    return true;
}

bool csg_accounts_set_primary(csg_account_store_t *store, const char *account_id) {
    if (!store || !account_id || !account_id[0]) {
        return false;
    }
    int found = -1;
    for (size_t i = 0; i < store->count; i++) {
        if (str_eq(store->accounts[i].id, account_id) ||
            str_eq(store->accounts[i].email, account_id)) {
            found = (int)i;
            break;
        }
    }
    if (found < 0) {
        return false;
    }
    demote_all_to_rotation(store);
    store->accounts[found].role = CSG_ROLE_PRIMARY;
    store->primary_index = found;
    return true;
}

csg_account_t *csg_accounts_find(csg_account_store_t *store, const char *id_or_email) {
    if (!store || !id_or_email || !id_or_email[0]) {
        return NULL;
    }
    for (size_t i = 0; i < store->count; i++) {
        if (str_eq(store->accounts[i].id, id_or_email) ||
            str_eq(store->accounts[i].email, id_or_email)) {
            return &store->accounts[i];
        }
    }
    return NULL;
}

const csg_account_t *csg_accounts_find_const(const csg_account_store_t *store, const char *id_or_email) {
    if (!store || !id_or_email || !id_or_email[0]) {
        return NULL;
    }
    for (size_t i = 0; i < store->count; i++) {
        if (str_eq(store->accounts[i].id, id_or_email) ||
            str_eq(store->accounts[i].email, id_or_email)) {
            return &store->accounts[i];
        }
    }
    return NULL;
}

const csg_account_t *csg_accounts_select_for_ide(const csg_account_store_t *store) {
    if (!store || store->primary_index < 0 || (size_t)store->primary_index >= store->count) {
        return NULL;
    }
    const csg_account_t *p = &store->accounts[store->primary_index];
    if (p->role != CSG_ROLE_PRIMARY) {
        return NULL;
    }
    return p;
}

csg_model_quota_t *csg_account_find_quota(csg_account_t *acct, const char *model_id) {
    if (!acct || !model_id || !model_id[0]) {
        return NULL;
    }
    for (size_t i = 0; i < acct->quota_count; i++) {
        if (str_eq(acct->quotas[i].model_id, model_id)) {
            return &acct->quotas[i];
        }
    }
    return NULL;
}

const csg_model_quota_t *csg_account_find_quota_const(const csg_account_t *acct, const char *model_id) {
    if (!acct || !model_id || !model_id[0]) {
        return NULL;
    }
    for (size_t i = 0; i < acct->quota_count; i++) {
        if (str_eq(acct->quotas[i].model_id, model_id)) {
            return &acct->quotas[i];
        }
    }
    return NULL;
}

bool csg_account_upsert_quota(csg_account_t *acct, const csg_model_quota_t *quota) {
    if (!acct || !quota || !quota->model_id[0]) {
        return false;
    }
    csg_model_quota_t *existing = csg_account_find_quota(acct, quota->model_id);
    if (existing) {
        *existing = *quota;
        return true;
    }
    if (acct->quota_count >= CSG_MAX_MODEL_QUOTAS) {
        return false;
    }
    acct->quotas[acct->quota_count++] = *quota;
    return true;
}

void csg_account_seed_default_models(csg_account_t *acct, int64_t reset_epoch_sec) {
    if (!acct) {
        return;
    }
    /* Matches parity/screenshots/05_model_picker.png and 05_model_picker.json */
    static const struct {
        const char *id;
        const char *name;
        const char *tier;
        bool is_new;
        bool is_orch;
    } defaults[] = {
        {"gemini-neon-medium", "Gemini Neon", "Medium", true, false},
        {"orchestrator-gemini-neon-medium", "Orchestrator Gemini Neon", "Medium", true, true},
        {"claude-sonnet-5-5-medium", "Claude Sonnet 5.5", "Medium", false, false},
        {"gemini-helium-medium", "Gemini Helium", "Medium", true, false},
        {"gemini-hydrogen-medium", "Gemini Hydrogen", "Medium", false, false},
    };
    for (size_t i = 0; i < sizeof(defaults) / sizeof(defaults[0]); i++) {
        if (csg_account_find_quota(acct, defaults[i].id) != NULL) {
            continue;
        }
        csg_model_quota_t q;
        memset(&q, 0, sizeof(q));
        copy_str(q.model_id, sizeof(q.model_id), defaults[i].id);
        copy_str(q.display_name, sizeof(q.display_name), defaults[i].name);
        copy_str(q.tier_label, sizeof(q.tier_label), defaults[i].tier);
        q.remaining_pct = 100.0;
        q.used_requests = 0;
        q.limit_requests = 1000;
        q.reset_epoch_sec = reset_epoch_sec;
        q.banked_reset_available = false;
        q.is_new = defaults[i].is_new;
        q.is_orchestrator = defaults[i].is_orch;
        csg_account_upsert_quota(acct, &q);
    }
}

static bool account_is_eligible(
    csg_account_t *acct,
    const char *model_id,
    int64_t now_sec,
    double floor_pct,
    double *out_remaining
) {
    if (!acct) {
        return false;
    }
    if (acct->state == CSG_ACCT_DISABLED || acct->state == CSG_ACCT_AUTH_EXPIRED) {
        return false;
    }
    if (acct->state == CSG_ACCT_COOLDOWN) {
        if (now_sec < acct->cooldown_until_sec) {
            return false;
        }
        acct->state = CSG_ACCT_ACTIVE;
        acct->cooldown_until_sec = 0;
    }
    if (acct->state == CSG_ACCT_QUOTA_EXHAUSTED) {
        return false;
    }
    double rem = 100.0;
    if (model_id && model_id[0]) {
        const csg_model_quota_t *q = csg_account_find_quota_const(acct, model_id);
        if (q) {
            rem = q->remaining_pct;
            if (rem < floor_pct) {
                return false;
            }
        }
    }
    if (out_remaining) {
        *out_remaining = rem;
    }
    return true;
}

csg_selection_result_t csg_accounts_select_for_inference(
    csg_account_store_t *store,
    const char *model_id,
    int64_t now_sec
) {
    csg_selection_result_t res;
    memset(&res, 0, sizeof(res));
    res.index = -1;

    if (!store || store->count == 0) {
        copy_str(res.reason, sizeof(res.reason), "no accounts configured");
        return res;
    }

    /* Prefer primary account if healthy and above quota floor. */
    if (store->primary_index >= 0 && (size_t)store->primary_index < store->count) {
        double rem = 0.0;
        csg_account_t *p = &store->accounts[store->primary_index];
        if (account_is_eligible(p, model_id, now_sec, store->quota_floor_pct, &rem)) {
            p->last_used_sec = now_sec;
            res.account = p;
            res.index = store->primary_index;
            res.used_rotation = false;
            copy_str(res.reason, sizeof(res.reason), "primary account healthy above quota floor");
            return res;
        }
    }

    /* Otherwise rotate across CSG_ROLE_ROTATION accounts: highest quota, then LRU. */
    int best_idx = -1;
    double best_rem = -1.0;
    int64_t best_lru = INT64_MAX;
    for (size_t i = 0; i < store->count; i++) {
        csg_account_t *a = &store->accounts[i];
        if (a->role != CSG_ROLE_ROTATION) {
            continue;
        }
        double rem = 0.0;
        if (!account_is_eligible(a, model_id, now_sec, store->quota_floor_pct, &rem)) {
            continue;
        }
        if (best_idx < 0 || rem > best_rem ||
            (rem == best_rem && a->last_used_sec < best_lru)) {
            best_idx = (int)i;
            best_rem = rem;
            best_lru = a->last_used_sec;
        }
    }

    if (best_idx >= 0) {
        csg_account_t *chosen = &store->accounts[best_idx];
        chosen->last_used_sec = now_sec;
        store->rotation_cursor++;
        res.account = chosen;
        res.index = best_idx;
        res.used_rotation = true;
        copy_str(res.reason, sizeof(res.reason), "rotated to healthy rotation-pool account");
        return res;
    }

    copy_str(res.reason, sizeof(res.reason), "all primary and rotation accounts unavailable");
    return res;
}

bool csg_accounts_record_result(
    csg_account_store_t *store,
    const char *account_id,
    const char *model_id,
    int http_status,
    int64_t now_sec,
    int64_t retry_after_sec
) {
    csg_account_t *a = csg_accounts_find(store, account_id);
    if (!a) {
        return false;
    }
    a->last_used_sec = now_sec;
    a->request_count++;

    if (http_status >= 200 && http_status < 300) {
        csg_model_quota_t *q = csg_account_find_quota(a, model_id);
        if (q) {
            q->used_requests++;
            if (q->limit_requests > 0) {
                double used_pct = (100.0 * (double)q->used_requests) / (double)q->limit_requests;
                q->remaining_pct = used_pct >= 100.0 ? 0.0 : (100.0 - used_pct);
            }
            if (q->remaining_pct <= 0.0) {
                a->state = CSG_ACCT_QUOTA_EXHAUSTED;
            }
        }
        return true;
    }

    a->error_count++;
    if (http_status == 429) {
        a->state = CSG_ACCT_COOLDOWN;
        int64_t wait_s = retry_after_sec > 0 ? retry_after_sec : 60;
        a->cooldown_until_sec = now_sec + wait_s;
        return true;
    }
    if (http_status == 401 || http_status == 403) {
        a->state = CSG_ACCT_AUTH_EXPIRED;
        return true;
    }
    return true;
}

bool csg_accounts_claim_banked_reset(
    csg_account_store_t *store,
    const char *account_id,
    const char *model_id,
    int64_t now_sec
) {
    csg_account_t *a = csg_accounts_find(store, account_id);
    if (!a) {
        return false;
    }
    csg_model_quota_t *q = csg_account_find_quota(a, model_id);
    if (!q || !q->banked_reset_available) {
        return false;
    }
    q->banked_reset_available = false;
    q->used_requests = 0;
    q->remaining_pct = 100.0;
    q->reset_epoch_sec = now_sec + 5 * 3600;
    if (a->state == CSG_ACCT_QUOTA_EXHAUSTED || a->state == CSG_ACCT_COOLDOWN) {
        a->state = CSG_ACCT_ACTIVE;
        a->cooldown_until_sec = 0;
    }
    return true;
}

const char *csg_account_role_name(csg_account_role_t role) {
    return role == CSG_ROLE_PRIMARY ? "primary" : "rotation";
}

const char *csg_account_state_name(csg_account_state_t state) {
    switch (state) {
        case CSG_ACCT_ACTIVE: return "active";
        case CSG_ACCT_COOLDOWN: return "cooldown";
        case CSG_ACCT_QUOTA_EXHAUSTED: return "quota_exhausted";
        case CSG_ACCT_AUTH_EXPIRED: return "auth_expired";
        case CSG_ACCT_DISABLED: return "disabled";
    }
    return "unknown";
}

static void write_json_escaped(FILE *fp, const char *s) {
    fputc('"', fp);
    for (const char *p = s ? s : ""; *p; p++) {
        if (*p == '"' || *p == '\\') {
            fputc('\\', fp);
            fputc(*p, fp);
        } else if (*p == '\n') {
            fputs("\\n", fp);
        } else if (*p == '\r') {
            fputs("\\r", fp);
        } else if (*p == '\t') {
            fputs("\\t", fp);
        } else {
            fputc(*p, fp);
        }
    }
    fputc('"', fp);
}

bool csg_accounts_save_json(const csg_account_store_t *store, const char *path) {
    if (!store || !path || !path[0]) {
        return false;
    }
    char tmp_path[512];
    int n = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp", path);
    if (n < 0 || (size_t)n >= sizeof(tmp_path)) {
        return false;
    }
    int fd = open(tmp_path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
    if (fd < 0) {
        return false;
    }
    FILE *fp = fdopen(fd, "w");
    if (!fp) {
        close(fd);
        unlink(tmp_path);
        return false;
    }

    fprintf(fp, "{\n  \"primaryIndex\": %d,\n  \"quotaFloorPct\": %.2f,\n  \"accounts\": [\n",
            store->primary_index, store->quota_floor_pct);
    for (size_t i = 0; i < store->count; i++) {
        const csg_account_t *a = &store->accounts[i];
        fprintf(fp, "    {\n");
        fprintf(fp, "      \"id\": "); write_json_escaped(fp, a->id); fprintf(fp, ",\n");
        fprintf(fp, "      \"email\": "); write_json_escaped(fp, a->email); fprintf(fp, ",\n");
        fprintf(fp, "      \"displayName\": "); write_json_escaped(fp, a->display_name); fprintf(fp, ",\n");
        fprintf(fp, "      \"label\": "); write_json_escaped(fp, a->label); fprintf(fp, ",\n");
        fprintf(fp, "      \"provider\": "); write_json_escaped(fp, a->provider); fprintf(fp, ",\n");
        fprintf(fp, "      \"planTier\": "); write_json_escaped(fp, a->plan_tier); fprintf(fp, ",\n");
        fprintf(fp, "      \"role\": "); write_json_escaped(fp, csg_account_role_name(a->role)); fprintf(fp, ",\n");
        fprintf(fp, "      \"state\": "); write_json_escaped(fp, csg_account_state_name(a->state)); fprintf(fp, ",\n");
        fprintf(fp, "      \"isGcpTos\": %s,\n", a->is_gcp_tos ? "true" : "false");
        fprintf(fp, "      \"flexCreditsRemaining\": %.2f,\n", a->flex_credits_remaining);
        fprintf(fp, "      \"requestCount\": %llu,\n", (unsigned long long)a->request_count);
        fprintf(fp, "      \"errorCount\": %llu,\n", (unsigned long long)a->error_count);
        fprintf(fp, "      \"quotas\": [\n");
        for (size_t j = 0; j < a->quota_count; j++) {
            const csg_model_quota_t *q = &a->quotas[j];
            fprintf(fp, "        {\"modelId\": ");
            write_json_escaped(fp, q->model_id);
            fprintf(fp, ", \"displayName\": ");
            write_json_escaped(fp, q->display_name);
            fprintf(fp, ", \"tier\": ");
            write_json_escaped(fp, q->tier_label);
            fprintf(fp, ", \"remainingPct\": %.1f, \"used\": %u, \"limit\": %u, \"bankedReset\": %s}%s\n",
                    q->remaining_pct, q->used_requests, q->limit_requests,
                    q->banked_reset_available ? "true" : "false",
                    (j + 1 < a->quota_count) ? "," : "");
        }
        fprintf(fp, "      ]\n");
        fprintf(fp, "    }%s\n", (i + 1 < store->count) ? "," : "");
    }
    fprintf(fp, "  ]\n}\n");

    if (fclose(fp) != 0) {
        unlink(tmp_path);
        return false;
    }
    if (rename(tmp_path, path) != 0) {
        unlink(tmp_path);
        return false;
    }
    return true;
}
