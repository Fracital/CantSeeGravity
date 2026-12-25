#include "csg_usage_ui.h"

#include <stdarg.h>
#include <stdio.h>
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

    sw_appendf(&w, "{\"primary\":");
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
