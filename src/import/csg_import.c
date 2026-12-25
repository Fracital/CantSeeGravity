#define _POSIX_C_SOURCE 200809L

#include "csg_import.h"

#include <ctype.h>
#include <sqlite3.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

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

static char *read_entire_file(const char *path, size_t max_bytes, size_t *out_len) {
    FILE *fp = fopen(path, "rb");
    if (!fp) {
        return NULL;
    }
    if (fseek(fp, 0, SEEK_END) != 0) {
        fclose(fp);
        return NULL;
    }
    long sz = ftell(fp);
    if (sz < 0) {
        fclose(fp);
        return NULL;
    }
    if ((size_t)sz > max_bytes) {
        sz = (long)max_bytes;
    }
    rewind(fp);
    char *buf = (char *)malloc((size_t)sz + 1);
    if (!buf) {
        fclose(fp);
        return NULL;
    }
    size_t rd = fread(buf, 1, (size_t)sz, fp);
    buf[rd] = '\0';
    fclose(fp);
    if (out_len) {
        *out_len = rd;
    }
    return buf;
}

static bool extract_json_string(const char *json, const char *key, char *out, size_t cap) {
    char pat[160];
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) {
        return false;
    }
    p += strlen(pat);
    while (*p && (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r' || *p == ':')) {
        p++;
    }
    if (*p != '"') {
        return false;
    }
    p++;
    size_t o = 0;
    while (*p && *p != '"' && o + 1 < cap) {
        if (*p == '\\' && p[1]) {
            p++;
            if (*p == 'n') {
                out[o++] = '\n';
            } else if (*p == 't') {
                out[o++] = '\t';
            } else {
                out[o++] = *p;
            }
        } else {
            out[o++] = *p;
        }
        p++;
    }
    out[o] = '\0';
    return true;
}

static bool extract_json_bool(const char *json, const char *key, bool *out) {
    char pat[160];
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) {
        return false;
    }
    p += strlen(pat);
    while (*p && (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r' || *p == ':')) {
        p++;
    }
    if (strncmp(p, "true", 4) == 0) {
        *out = true;
        return true;
    }
    if (strncmp(p, "false", 5) == 0) {
        *out = false;
        return true;
    }
    if (*p == '"') {
        p++;
        if (strncmp(p, "true", 4) == 0) {
            *out = true;
            return true;
        }
        if (strncmp(p, "false", 5) == 0) {
            *out = false;
            return true;
        }
    }
    return false;
}

static bool extract_json_number(const char *json, const char *key, double *out) {
    char pat[160];
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    const char *p = strstr(json, pat);
    if (!p) {
        return false;
    }
    p += strlen(pat);
    while (*p && (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r' || *p == ':' || *p == '"')) {
        p++;
    }
    char *end = NULL;
    double val = strtod(p, &end);
    if (end == p) {
        return false;
    }
    *out = val;
    return true;
}

static void parse_quoted_value(const char *line, char *out, size_t cap) {
    const char *q1 = strchr(line, '"');
    if (!q1) {
        return;
    }
    q1++;
    size_t o = 0;
    while (*q1 && *q1 != '"' && o + 1 < cap) {
        if (*q1 == '\\' && q1[1]) {
            q1++;
        }
        out[o++] = *q1++;
    }
    out[o] = '\0';
}

static void parse_state_pbtxt(const char *text, csg_imported_settings_t *settings) {
    csg_imported_model_t cur;
    memset(&cur, 0, sizeof(cur));
    bool in_custom_model = false;

    const char *p = text;
    while (*p) {
        const char *nl = strchr(p, '\n');
        size_t len = nl ? (size_t)(nl - p) : strlen(p);
        char line[512];
        if (len >= sizeof(line)) {
            len = sizeof(line) - 1;
        }
        memcpy(line, p, len);
        line[len] = '\0';

        char *s = line;
        while (*s && isspace((unsigned char)*s)) {
            s++;
        }

        if (strstr(s, "AGENT_ONBOARDING_STATE_COMPLETED") != NULL) {
            settings->onboarding_completed = true;
        } else if (strncmp(s, "last_selected_agent_model:", 26) == 0) {
            const char *v = s + 26;
            while (*v && isspace((unsigned char)*v)) {
                v++;
            }
            copy_str(settings->last_selected_model, sizeof(settings->last_selected_model), v);
        } else if (strncmp(s, "custom_models:", 14) == 0) {
            if (in_custom_model && cur.model_name[0] &&
                settings->custom_model_count < CSG_IMPORT_MAX_MODELS) {
                settings->custom_models[settings->custom_model_count++] = cur;
            }
            memset(&cur, 0, sizeof(cur));
            in_custom_model = true;
        } else if (in_custom_model) {
            if (strncmp(s, "model_name:", 11) == 0) {
                parse_quoted_value(s + 11, cur.model_name, sizeof(cur.model_name));
            } else if (strncmp(s, "display_name:", 13) == 0) {
                parse_quoted_value(s + 13, cur.display_name, sizeof(cur.display_name));
            } else if (strncmp(s, "api_provider:", 13) == 0) {
                const char *v = s + 13;
                while (*v && isspace((unsigned char)*v)) {
                    v++;
                }
                copy_str(cur.api_provider, sizeof(cur.api_provider), v);
            } else if (strncmp(s, "max_tokens:", 11) == 0) {
                cur.max_tokens = (uint32_t)strtoul(s + 11, NULL, 10);
            } else if (strncmp(s, "max_output_tokens:", 18) == 0) {
                cur.max_output_tokens = (uint32_t)strtoul(s + 18, NULL, 10);
            } else if (strncmp(s, "supports_images:", 16) == 0) {
                cur.supports_images = strstr(s, "true") != NULL;
            } else if (strncmp(s, "supports_tool_calls:", 20) == 0) {
                cur.supports_tool_calls = strstr(s, "true") != NULL;
            } else if (strncmp(s, "supports_thinking:", 18) == 0) {
                cur.supports_thinking = strstr(s, "true") != NULL;
            }
        }

        if (!nl) {
            break;
        }
        p = nl + 1;
    }

    if (in_custom_model && cur.model_name[0] &&
        settings->custom_model_count < CSG_IMPORT_MAX_MODELS) {
        settings->custom_models[settings->custom_model_count++] = cur;
    }
}

static void inspect_transcript(const char *brain_dir, csg_imported_chat_t *chat) {
    char tpath[768];
    int n = snprintf(tpath, sizeof(tpath), "%s/%s/.system_generated/logs/transcript.jsonl",
                     brain_dir, chat->conversation_id);
    if (n < 0 || (size_t)n >= sizeof(tpath)) {
        return;
    }
    struct stat st;
    if (stat(tpath, &st) != 0 || !S_ISREG(st.st_mode)) {
        return;
    }
    chat->has_transcript = true;
    chat->transcript_bytes = (uint64_t)st.st_size;

    FILE *fp = fopen(tpath, "rb");
    if (!fp) {
        return;
    }
    char buf[4096];
    uint32_t lines = 0;
    size_t rd = 0;
    while ((rd = fread(buf, 1, sizeof(buf), fp)) > 0) {
        for (size_t i = 0; i < rd; i++) {
            if (buf[i] == '\n') {
                lines++;
            }
        }
    }
    fclose(fp);
    chat->transcript_lines = lines;
}

bool csg_import_locate_default(csg_import_paths_t *paths, const char *home_dir) {
    if (!paths) {
        return false;
    }
    memset(paths, 0, sizeof(*paths));
    const char *home = (home_dir && home_dir[0]) ? home_dir : getenv("HOME");
    if (!home || !home[0]) {
        return false;
    }
    snprintf(paths->gemini_dir, sizeof(paths->gemini_dir), "%s/.gemini", home);
    snprintf(paths->antigravity_dir, sizeof(paths->antigravity_dir), "%s/.gemini/antigravity", home);
    snprintf(paths->config_dir, sizeof(paths->config_dir), "%s/.config/Antigravity", home);
    snprintf(paths->state_pbtxt, sizeof(paths->state_pbtxt), "%s/.gemini/antigravity/antigravity_state.pbtxt", home);
    snprintf(paths->summaries_db, sizeof(paths->summaries_db), "%s/.gemini/antigravity/conversation_summaries.db", home);
    snprintf(paths->app_storage_json, sizeof(paths->app_storage_json), "%s/.config/Antigravity/app_storage.json", home);
    snprintf(paths->window_state_json, sizeof(paths->window_state_json), "%s/.config/Antigravity/window_state.json", home);
    snprintf(paths->projects_json, sizeof(paths->projects_json), "%s/.gemini/projects.json", home);
    snprintf(paths->brain_dir, sizeof(paths->brain_dir), "%s/.gemini/antigravity/brain", home);
    return true;
}

bool csg_import_run(
    const csg_import_paths_t *paths,
    size_t max_chats,
    csg_account_store_t *account_store,
    csg_import_report_t *out_report
) {
    if (!paths || !out_report) {
        return false;
    }
    memset(out_report, 0, sizeof(*out_report));
    out_report->paths = *paths;

    if (max_chats == 0 || max_chats > CSG_IMPORT_MAX_CHATS) {
        max_chats = CSG_IMPORT_MAX_CHATS;
    }

    /* 1. antigravity_state.pbtxt */
    char *pbtxt = read_entire_file(paths->state_pbtxt, 2u * 1024u * 1024u, NULL);
    if (pbtxt) {
        out_report->found_state_pbtxt = true;
        parse_state_pbtxt(pbtxt, &out_report->settings);
        free(pbtxt);
    }

    /* 2. app_storage.json */
    char *app_json = read_entire_file(paths->app_storage_json, 4u * 1024u * 1024u, NULL);
    if (app_json) {
        out_report->found_app_storage = true;
        extract_json_string(app_json, "agy.onboarding.lastLoginUsername",
                            out_report->settings.last_login_username,
                            sizeof(out_report->settings.last_login_username));
        extract_json_bool(app_json, "agy.onboarding.lastLoginIsGcpTos",
                          &out_report->settings.last_login_is_gcp_tos);
        extract_json_string(app_json, "hubSurfaceBackgroundColor",
                            out_report->settings.hub_surface_bg,
                            sizeof(out_report->settings.hub_surface_bg));
        extract_json_number(app_json, "zoomLevel", &out_report->settings.zoom_level);
        double aux_w = 0.0;
        if (extract_json_number(app_json, "auxPaneWidth", &aux_w)) {
            out_report->settings.aux_pane_width = (int)aux_w;
        }
        free(app_json);
    }

    /* 3. window_state.json */
    char *win_json = read_entire_file(paths->window_state_json, 64u * 1024u, NULL);
    if (win_json) {
        out_report->found_window_state = true;
        double v = 0.0;
        if (extract_json_number(win_json, "x", &v)) out_report->settings.win_x = (int)v;
        if (extract_json_number(win_json, "y", &v)) out_report->settings.win_y = (int)v;
        if (extract_json_number(win_json, "width", &v)) out_report->settings.win_width = (int)v;
        if (extract_json_number(win_json, "height", &v)) out_report->settings.win_height = (int)v;
        extract_json_bool(win_json, "isMaximized", &out_report->settings.win_maximized);
        extract_json_bool(win_json, "isFullScreen", &out_report->settings.win_fullscreen);
        free(win_json);
    }

    /* 4. conversation_summaries.db (SQLite3 read-only) */
    struct stat db_st;
    if (stat(paths->summaries_db, &db_st) == 0 && S_ISREG(db_st.st_mode)) {
        char uri[640];
        snprintf(uri, sizeof(uri), "file:%s?mode=ro&immutable=1", paths->summaries_db);
        sqlite3 *db = NULL;
        int rc = sqlite3_open_v2(uri, &db, SQLITE_OPEN_READONLY | SQLITE_OPEN_URI, NULL);
        if (rc != SQLITE_OK) {
            if (db) {
                sqlite3_close(db);
                db = NULL;
            }
            rc = sqlite3_open_v2(paths->summaries_db, &db, SQLITE_OPEN_READONLY, NULL);
        }
        if (rc == SQLITE_OK && db) {
            out_report->found_summaries_db = true;
            sqlite3_stmt *cnt_stmt = NULL;
            if (sqlite3_prepare_v2(db, "SELECT count(*) FROM conversation_summaries;", -1, &cnt_stmt, NULL) == SQLITE_OK) {
                if (sqlite3_step(cnt_stmt) == SQLITE_ROW) {
                    out_report->total_db_conversations = (uint64_t)sqlite3_column_int64(cnt_stmt, 0);
                }
                sqlite3_finalize(cnt_stmt);
            }

            const char *sql =
                "SELECT conversation_id, title, preview, step_count, last_modified_time, "
                "workspace_uris, status "
                "FROM conversation_summaries "
                "ORDER BY last_modified_time DESC LIMIT ?;";
            sqlite3_stmt *stmt = NULL;
            if (sqlite3_prepare_v2(db, sql, -1, &stmt, NULL) == SQLITE_OK) {
                sqlite3_bind_int(stmt, 1, (int)max_chats);
                while (sqlite3_step(stmt) == SQLITE_ROW && out_report->chat_count < max_chats) {
                    csg_imported_chat_t *c = &out_report->chats[out_report->chat_count++];
                    memset(c, 0, sizeof(*c));
                    copy_str(c->conversation_id, sizeof(c->conversation_id),
                             (const char *)sqlite3_column_text(stmt, 0));
                    copy_str(c->title, sizeof(c->title),
                             (const char *)sqlite3_column_text(stmt, 1));
                    copy_str(c->preview, sizeof(c->preview),
                             (const char *)sqlite3_column_text(stmt, 2));
                    c->step_count = sqlite3_column_int(stmt, 3);
                    copy_str(c->last_modified_time, sizeof(c->last_modified_time),
                             (const char *)sqlite3_column_text(stmt, 4));
                    copy_str(c->workspace_uris, sizeof(c->workspace_uris),
                             (const char *)sqlite3_column_text(stmt, 5));
                    copy_str(c->status, sizeof(c->status),
                             (const char *)sqlite3_column_text(stmt, 6));

                    inspect_transcript(paths->brain_dir, c);
                    if (c->has_transcript) {
                        out_report->transcripts_verified++;
                    }
                }
                sqlite3_finalize(stmt);
            }
            sqlite3_close(db);
        }
    }

    /* 5. Seed primary Google account in account_store if requested. */
    if (account_store && out_report->settings.last_login_username[0]) {
        const char *email = out_report->settings.last_login_username;
        int idx = -1;
        csg_account_t *acct = csg_accounts_find(account_store, email);
        if (!acct) {
            if (csg_accounts_add(account_store, "google-primary-imported", email, email,
                                 "primary", "google", CSG_ROLE_PRIMARY, &idx)) {
                acct = &account_store->accounts[idx];
            }
        } else {
            csg_accounts_set_primary(account_store, acct->id);
        }
        if (acct) {
            acct->is_gcp_tos = out_report->settings.last_login_is_gcp_tos;
            csg_account_seed_default_models(acct, 0);
            for (size_t i = 0; i < out_report->settings.custom_model_count; i++) {
                const csg_imported_model_t *m = &out_report->settings.custom_models[i];
                csg_model_quota_t q;
                memset(&q, 0, sizeof(q));
                copy_str(q.model_id, sizeof(q.model_id), m->model_name);
                copy_str(q.display_name, sizeof(q.display_name),
                         m->display_name[0] ? m->display_name : m->model_name);
                copy_str(q.tier_label, sizeof(q.tier_label), "Custom");
                q.remaining_pct = 100.0;
                q.limit_requests = 1000;
                csg_account_upsert_quota(acct, &q);
            }
            out_report->primary_account_seeded = true;
        }
    }

    return out_report->found_state_pbtxt || out_report->found_app_storage || out_report->found_summaries_db;
}
