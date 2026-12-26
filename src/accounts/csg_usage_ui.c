#include "csg_usage_ui.h"

#include <ctype.h>
#include <errno.h>
#include <limits.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct str_writer {
    char *buf;
    size_t cap;
    size_t len;
} str_writer_t;

static void sw_appendf(str_writer_t *w, const char *fmt, ...) {
    if (!w || !w->buf || w->cap == 0) {
        return;
    }
    va_list ap;
    va_start(ap, fmt);
    int written = vsnprintf(
        w->len < w->cap ? w->buf + w->len : NULL,
        w->len < w->cap ? w->cap - w->len : 0,
        fmt,
        ap
    );
    va_end(ap);
    if (written > 0) {
        w->len += (size_t)written;
        if (w->len >= w->cap) {
            w->buf[w->cap - 1] = '\0';
        }
    }
}

static void sw_json_str(str_writer_t *w, const char *s) {
    sw_appendf(w, "\"");
    for (const char *p = s ? s : ""; *p; p++) {
        if (*p == '"' || *p == '\\') {
            sw_appendf(w, "\\%c", *p);
        } else if (*p == '\n') {
            sw_appendf(w, "\\n");
        } else {
            sw_appendf(w, "%c", *p);
        }
    }
    sw_appendf(w, "\"");
}

static void format_reset_countdown(int64_t reset_sec, int64_t now_sec, char *out, size_t cap) {
    if (reset_sec <= 0 || reset_sec <= now_sec) {
        snprintf(out, cap, "Ready");
        return;
    }
    int64_t diff = reset_sec - now_sec;
    int64_t hrs = diff / 3600;
    int64_t mins = (diff % 3600) / 60;
    if (hrs > 0) {
        snprintf(out, cap, "%lldh %lldm", (long long)hrs, (long long)mins);
    } else {
        snprintf(out, cap, "%lldm", (long long)mins);
    }
}

static const char *quota_bar_color(double pct) {
    if (pct >= 50.0) {
        return "#7aae66"; /* --success */
    }
    if (pct >= 15.0) {
        return "#f3c949"; /* --warning */
    }
    return "#de5555"; /* --error */
}

size_t csg_usage_render_json(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
) {
    if (!store || !out_buf || out_cap == 0) {
        return 0;
    }
    out_buf[0] = '\0';
    str_writer_t w = {out_buf, out_cap, 0};

    const csg_account_t *primary = csg_accounts_select_for_ide(store);
    size_t rot_active = 0;
    size_t rot_total = 0;
    for (size_t i = 0; i < store->count; i++) {
        if (store->accounts[i].role == CSG_ROLE_ROTATION) {
            rot_total++;
            if (store->accounts[i].state == CSG_ACCT_ACTIVE) {
                rot_active++;
            }
        }
    }

    int64_t primary_reset_epoch = 0;
    int64_t primary_reset_in = 0;
    if (primary && primary->quota_count > 0 && primary->quotas[0].reset_epoch_sec > 0) {
        primary_reset_epoch = primary->quotas[0].reset_epoch_sec;
        if (primary_reset_epoch > now_sec) {
            primary_reset_in = primary_reset_epoch - now_sec;
        }
    }

    sw_appendf(&w, "{\"ok\":true,\"account\":");
    sw_json_str(&w, primary ? primary->email : "");
    sw_appendf(&w, ",\"plan\":");
    sw_json_str(&w, primary ? primary->plan_tier : "");
    sw_appendf(&w, ",\"reset_at_epoch\":%lld,\"reset_in_seconds\":%lld,\"quotas\":[",
               (long long)primary_reset_epoch,
               (long long)primary_reset_in);
    if (primary) {
        for (size_t i = 0; i < primary->quota_count; i++) {
            const csg_model_quota_t *q = &primary->quotas[i];
            int64_t q_reset_in = (q->reset_epoch_sec > now_sec) ? (q->reset_epoch_sec - now_sec) : 0;
            double used_pct = 100.0 - q->remaining_pct;
            if (used_pct < 0.0) used_pct = 0.0;
            if (used_pct > 100.0) used_pct = 100.0;
            sw_appendf(&w, "%s{\"id\":", i ? "," : "");
            sw_json_str(&w, q->model_id);
            sw_appendf(&w, ",\"label\":");
            sw_json_str(&w, q->display_name);
            sw_appendf(&w, ",\"remaining_pct\":%.1f,\"used_pct\":%.1f,\"reset_in_seconds\":%lld}",
                       q->remaining_pct, used_pct, (long long)q_reset_in);
        }
    }
    sw_appendf(&w, "],\"primary\":");
    if (primary) {
        sw_appendf(&w, "{\"id\":");
        sw_json_str(&w, primary->id);
        sw_appendf(&w, ",\"email\":");
        sw_json_str(&w, primary->email);
        sw_appendf(&w, ",\"displayName\":");
        sw_json_str(&w, primary->display_name);
        sw_appendf(&w, ",\"planTier\":");
        sw_json_str(&w, primary->plan_tier);
        sw_appendf(&w, ",\"state\":");
        sw_json_str(&w, csg_account_state_name(primary->state));
        sw_appendf(&w, ",\"flexCredits\":%.2f,\"models\":[", primary->flex_credits_remaining);
        for (size_t i = 0; i < primary->quota_count; i++) {
            const csg_model_quota_t *q = &primary->quotas[i];
            char cd[32];
            format_reset_countdown(q->reset_epoch_sec, now_sec, cd, sizeof(cd));
            sw_appendf(&w, "%s{\"modelId\":", i ? "," : "");
            sw_json_str(&w, q->model_id);
            sw_appendf(&w, ",\"displayName\":");
            sw_json_str(&w, q->display_name);
            sw_appendf(&w, ",\"tier\":");
            sw_json_str(&w, q->tier_label);
            sw_appendf(&w, ",\"remainingPct\":%.1f,\"used\":%u,\"limit\":%u,\"resetIn\":",
                       q->remaining_pct, q->used_requests, q->limit_requests);
            sw_json_str(&w, cd);
            sw_appendf(&w, ",\"bankedReset\":%s,\"isNew\":%s,\"isOrchestrator\":%s}",
                       q->banked_reset_available ? "true" : "false",
                       q->is_new ? "true" : "false",
                       q->is_orchestrator ? "true" : "false");
        }
        sw_appendf(&w, "]}");
    } else {
        sw_appendf(&w, "null");
    }

    sw_appendf(&w, ",\"rotationPool\":{\"total\":%zu,\"active\":%zu,\"accounts\":[",
               rot_total, rot_active);
    bool first_rot = true;
    for (size_t i = 0; i < store->count; i++) {
        const csg_account_t *a = &store->accounts[i];
        if (a->role != CSG_ROLE_ROTATION) {
            continue;
        }
        sw_appendf(&w, "%s{\"id\":", first_rot ? "" : ",");
        first_rot = false;
        sw_json_str(&w, a->id);
        sw_appendf(&w, ",\"email\":");
        sw_json_str(&w, a->email);
        sw_appendf(&w, ",\"label\":");
        sw_json_str(&w, a->label);
        sw_appendf(&w, ",\"state\":");
        sw_json_str(&w, csg_account_state_name(a->state));
        sw_appendf(&w, ",\"requests\":%llu,\"errors\":%llu}",
                   (unsigned long long)a->request_count,
                   (unsigned long long)a->error_count);
    }
    sw_appendf(&w, "]}}");
    return w.len;
}

static const char *skip_ws(const char *p) {
    while (p && *p && (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n')) {
        p++;
    }
    return p;
}

static bool extract_json_string_in_range(
    const char *start,
    const char *end,
    const char *key,
    char *out,
    size_t cap
) {
    if (!start || !end || !key || !out || cap == 0) {
        return false;
    }
    size_t klen = strlen(key);
    for (const char *p = start; p + klen + 2 < end; p++) {
        if (*p == '"' && strncmp(p + 1, key, klen) == 0 && p[1 + klen] == '"') {
            const char *q = skip_ws(p + 2 + klen);
            if (q >= end || *q != ':') {
                continue;
            }
            q = skip_ws(q + 1);
            if (q >= end || *q != '"') {
                return false;
            }
            q++;
            size_t n = 0;
            while (q < end && *q && *q != '"') {
                if (*q == '\\' && q + 1 < end) {
                    q++;
                }
                if (n + 1 < cap) {
                    out[n++] = *q;
                }
                q++;
            }
            out[n] = '\0';
            return true;
        }
    }
    return false;
}

/* Returns: 1 = found valid number, 0 = key not present, -1 = key present but malformed */
static int extract_json_number_strict(
    const char *start,
    const char *end,
    const char *key,
    double *out
) {
    if (!start || !end || !key || !out) {
        return -1;
    }
    size_t klen = strlen(key);
    bool in_str = false;
    int depth = 0;
    for (const char *p = start; p < end; p++) {
        if (*p == '"' && (p == start || p[-1] != '\\')) {
            if (!in_str && depth <= 1 && p + klen + 2 < end &&
                strncmp(p + 1, key, klen) == 0 && p[1 + klen] == '"') {
                const char *q = skip_ws(p + 2 + klen);
                if (q < end && *q == ':') {
                    q = skip_ws(q + 1);
                    if (q >= end) {
                        return -1;
                    }
                    const char *num_start = q;
                    while (q < end && *q != ',' && *q != '}' && *q != ']' &&
                           *q != ' ' && *q != '\t' && *q != '\r' && *q != '\n') {
                        q++;
                    }
                    size_t n = (size_t)(q - num_start);
                    if (n == 0 || n >= 48) {
                        return -1;
                    }
                    /* Reject leading non-JSON-number characters (e.g. NaN, Infinity, +1, 0x) */
                    if (!(isdigit((unsigned char)num_start[0]) || num_start[0] == '-')) {
                        return -1;
                    }
                    char numbuf[48];
                    memcpy(numbuf, num_start, n);
                    numbuf[n] = '\0';
                    errno = 0;
                    char *endp = NULL;
                    double v = strtod(numbuf, &endp);
                    if (endp != numbuf + n || errno == ERANGE || !isfinite(v)) {
                        return -1;
                    }
                    *out = v;
                    return 1;
                }
            }
            in_str = !in_str;
        } else if (!in_str) {
            if (*p == '{' || *p == '[') depth++;
            else if (*p == '}' || *p == ']') depth--;
        }
    }
    return 0;
}

static const char *find_array_for_key(const char *json, const char *key) {
    if (!json || !key) {
        return NULL;
    }
    size_t klen = strlen(key);
    for (const char *p = json; *p; p++) {
        if (*p == '"' && strncmp(p + 1, key, klen) == 0 && p[1 + klen] == '"') {
            const char *q = skip_ws(p + 2 + klen);
            if (*q == ':') {
                q = skip_ws(q + 1);
                if (*q == '[') {
                    return q;
                }
            }
        }
    }
    return NULL;
}

int csg_usage_parse_json(
    const char *json,
    csg_account_store_t *store,
    int64_t now_sec
) {
    if (!json || !store) {
        return -1;
    }
    const char *p0 = skip_ws(json);
    if (*p0 != '{') {
        return -1;
    }
    const char *jend = json + strlen(json);
    const char *tail = jend;
    while (tail > p0 && (tail[-1] == ' ' || tail[-1] == '\t' || tail[-1] == '\r' || tail[-1] == '\n')) {
        tail--;
    }
    if (tail <= p0 || tail[-1] != '}') {
        return -1;
    }

    /* Stage all mutations into a temporary account struct; commit only on full validation. */
    csg_account_t *existing_primary = NULL;
    for (size_t i = 0; i < store->count; i++) {
        if (store->accounts[i].role == CSG_ROLE_PRIMARY) {
            existing_primary = &store->accounts[i];
            break;
        }
    }

    csg_account_t staged;
    char new_acct_email[CSG_ACCT_EMAIL_LEN] = "";
    if (existing_primary) {
        staged = *existing_primary;
    } else {
        memset(&staged, 0, sizeof(staged));
        if (!extract_json_string_in_range(json, jend, "account", new_acct_email, sizeof(new_acct_email))) {
            extract_json_string_in_range(json, jend, "email", new_acct_email, sizeof(new_acct_email));
        }
        staged.role = CSG_ROLE_PRIMARY;
    }

    char plan_buf[sizeof(staged.plan_tier)] = "";
    if (extract_json_string_in_range(json, jend, "plan", plan_buf, sizeof(plan_buf)) ||
        extract_json_string_in_range(json, jend, "planTier", plan_buf, sizeof(plan_buf))) {
        if (plan_buf[0]) {
            snprintf(staged.plan_tier, sizeof(staged.plan_tier), "%s", plan_buf);
        }
    }

    double top_reset_in = 0.0;
    int top_reset_rc = extract_json_number_strict(json, jend, "reset_in_seconds", &top_reset_in);
    if (top_reset_rc < 0 || (top_reset_rc > 0 && (top_reset_in < 0.0 || top_reset_in > 315360000.0))) {
        return -1;
    }
    bool has_top_reset = (top_reset_rc > 0);

    /* Prefer live /api/usage quotas[], fall back to legacy models[]. */
    const char *arr = find_array_for_key(json, "quotas");
    if (!arr) {
        arr = find_array_for_key(json, "models");
    }
    if (!arr || *arr != '[') {
        return -1;
    }

    int parsed = 0;
    bool closed_array = false;
    const char *p = arr + 1;
    while (*p) {
        p = skip_ws(p);
        if (*p == ']') {
            closed_array = true;
            break;
        }
        if (*p == ',') {
            if (parsed == 0) {
                return -1;
            }
            p++;
            continue;
        }
        if (*p != '{') {
            return -1;
        }
        const char *obj_start = p;
        int depth = 0;
        bool in_str = false;
        bool closed_obj = false;
        while (*p) {
            if (*p == '"' && (p == obj_start || p[-1] != '\\')) {
                in_str = !in_str;
            } else if (!in_str) {
                if (*p == '{') {
                    depth++;
                } else if (*p == '}') {
                    depth--;
                    if (depth == 0) {
                        p++;
                        closed_obj = true;
                        break;
                    }
                }
            }
            p++;
        }
        if (!closed_obj || in_str) {
            return -1;
        }
        const char *obj_end = p;

        char mid[64] = "";
        char label[64] = "";
        if (!extract_json_string_in_range(obj_start, obj_end, "id", mid, sizeof(mid))) {
            extract_json_string_in_range(obj_start, obj_end, "modelId", mid, sizeof(mid));
        }
        if (!extract_json_string_in_range(obj_start, obj_end, "label", label, sizeof(label))) {
            extract_json_string_in_range(obj_start, obj_end, "displayName", label, sizeof(label));
        }
        if (!mid[0]) {
            return -1;
        }

        double rem_pct = 100.0;
        int rc_rem = extract_json_number_strict(obj_start, obj_end, "remaining_pct", &rem_pct);
        if (rc_rem < 0) return -1;
        if (rc_rem == 0) {
            rc_rem = extract_json_number_strict(obj_start, obj_end, "remainingPct", &rem_pct);
            if (rc_rem < 0) return -1;
        }
        if (rc_rem == 0) {
            double used_pct = 0.0;
            int rc_used = extract_json_number_strict(obj_start, obj_end, "used_pct", &used_pct);
            if (rc_used < 0) return -1;
            if (rc_used > 0) {
                if (used_pct < 0.0 || used_pct > 100.0) return -1;
                rem_pct = 100.0 - used_pct;
            }
        }
        if (rem_pct < 0.0 || rem_pct > 100.0) {
            return -1;
        }

        double reset_in = has_top_reset ? top_reset_in : 0.0;
        int rc_rst = extract_json_number_strict(obj_start, obj_end, "reset_in_seconds", &reset_in);
        if (rc_rst < 0) return -1;
        if (reset_in < 0.0 || reset_in > 315360000.0) {
            return -1;
        }

        double used_req = 0.0, lim_req = 0.0;
        int rc_ureq = extract_json_number_strict(obj_start, obj_end, "used", &used_req);
        if (rc_ureq < 0 || (rc_ureq > 0 && (used_req < 0.0 || used_req > (double)UINT32_MAX))) {
            return -1;
        }
        int rc_lreq = extract_json_number_strict(obj_start, obj_end, "limit", &lim_req);
        if (rc_lreq < 0 || (rc_lreq > 0 && (lim_req < 0.0 || lim_req > (double)UINT32_MAX))) {
            return -1;
        }

        csg_model_quota_t *q = csg_account_find_quota(&staged, mid);
        if (!q) {
            if (staged.quota_count >= CSG_MAX_MODEL_QUOTAS) {
                return -1;
            }
            q = &staged.quotas[staged.quota_count++];
            memset(q, 0, sizeof(*q));
            snprintf(q->model_id, sizeof(q->model_id), "%s", mid);
        }
        if (label[0]) {
            snprintf(q->display_name, sizeof(q->display_name), "%s", label);
        }
        q->remaining_pct = rem_pct;
        if (reset_in > 0.0) {
            q->reset_epoch_sec = now_sec + (int64_t)reset_in;
        }
        if (rc_ureq > 0) {
            q->used_requests = (uint32_t)used_req;
        }
        if (rc_lreq > 0) {
            q->limit_requests = (uint32_t)lim_req;
        }
        parsed++;
    }
    if (!closed_array) {
        return -1;
    }

    /* Full validation succeeded: commit staged state atomically into store. */
    if (!existing_primary) {
        int idx = -1;
        if (!csg_accounts_add(store, "acct-usage-primary",
                              new_acct_email[0] ? new_acct_email : "user@local",
                              new_acct_email[0] ? new_acct_email : "Primary",
                              "primary", "google", CSG_ROLE_PRIMARY, &idx) || idx < 0) {
            return -1;
        }
        existing_primary = &store->accounts[idx];
        if (staged.plan_tier[0]) {
            snprintf(existing_primary->plan_tier, sizeof(existing_primary->plan_tier), "%s", staged.plan_tier);
        }
        existing_primary->quota_count = staged.quota_count;
        memcpy(existing_primary->quotas, staged.quotas, sizeof(staged.quotas));
    } else {
        *existing_primary = staged;
    }
    return parsed;
}

size_t csg_usage_render_html(
    const csg_account_store_t *store,
    int64_t now_sec,
    char *out_buf,
    size_t out_cap
) {
    if (!store || !out_buf || out_cap == 0) {
        return 0;
    }
    out_buf[0] = '\0';
    str_writer_t w = {out_buf, out_cap, 0};

    const csg_account_t *primary = csg_accounts_select_for_ide(store);

    sw_appendf(&w,
        "<section class=\"csg-usage-panel\" style=\"background:#131317;color:#FFFFFF;"
        "border:1px solid rgb(255 255 255 / 0.08);border-radius:10px;padding:14px;"
        "font-family:Inter,system-ui,sans-serif;font-size:13px;\">\n"
        "  <header style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;\">\n"
        "    <span style=\"font-weight:600;\">View Usage</span>\n"
        "    <button type=\"button\" aria-label=\"Refresh plan and quota\" "
        "style=\"background:rgb(255 255 255 / 0.075);color:#BCBDC6;border:0;border-radius:6px;padding:4px 8px;\">Refresh</button>\n"
        "  </header>\n"
    );

    if (primary) {
        sw_appendf(&w,
            "  <div class=\"csg-primary-account\" style=\"padding:10px;border-radius:8px;"
            "background:rgb(255 255 255 / 0.042);margin-bottom:12px;\">\n"
            "    <div style=\"display:flex;justify-content:space-between;align-items:center;\">\n"
            "      <strong>%s</strong>\n"
            "      <span style=\"background:#2F71E3;color:#FFFFFF;border-radius:4px;padding:2px 6px;font-size:11px;\">Primary IDE</span>\n"
            "    </div>\n"
            "    <div style=\"color:#87888F;font-size:12px;margin-top:2px;\">%s (%s)</div>\n"
            "  </div>\n"
            "  <div class=\"csg-model-quotas\">\n",
            primary->display_name,
            primary->email,
            primary->plan_tier
        );

        for (size_t i = 0; i < primary->quota_count; i++) {
            const csg_model_quota_t *q = &primary->quotas[i];
            char cd[32];
            format_reset_countdown(q->reset_epoch_sec, now_sec, cd, sizeof(cd));
            sw_appendf(&w,
                "    <div class=\"csg-quota-row\" style=\"margin-bottom:10px;\">\n"
                "      <div style=\"display:flex;justify-content:space-between;margin-bottom:4px;\">\n"
                "        <span>%s <span style=\"color:#87888F;\">%s</span>%s</span>\n"
                "        <span style=\"color:#BCBDC6;\">%.0f%% (%s)</span>\n"
                "      </div>\n"
                "      <div style=\"height:5px;border-radius:3px;background:rgb(255 255 255 / 0.075);overflow:hidden;\">\n"
                "        <div style=\"height:100%%;width:%.1f%%;background:%s;\"></div>\n"
                "      </div>\n"
                "    </div>\n",
                q->display_name,
                q->tier_label,
                q->is_new ? " <em style=\"color:#6a9fcb;font-style:normal;font-size:11px;\">New</em>" : "",
                q->remaining_pct,
                cd,
                q->remaining_pct,
                quota_bar_color(q->remaining_pct)
            );
        }
        sw_appendf(&w, "  </div>\n");
    } else {
        sw_appendf(&w, "  <div style=\"color:#87888F;\">No primary Google account selected.</div>\n");
    }

    size_t rot_count = 0;
    for (size_t i = 0; i < store->count; i++) {
        if (store->accounts[i].role == CSG_ROLE_ROTATION) {
            rot_count++;
        }
    }
    sw_appendf(&w,
        "  <footer style=\"border-top:1px solid rgb(255 255 255 / 0.06);padding-top:10px;margin-top:10px;color:#87888F;font-size:12px;\">\n"
        "    Rotation pool: %zu account(s) (inference overflow only)\n"
        "  </footer>\n"
        "</section>\n",
        rot_count
    );

    return w.len;
}
