#define _POSIX_C_SOURCE 200809L

#include "csg_accounts.h"
#include "csg_usage_ui.h"
#include "../import/csg_import.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

static void test_primary_and_rotation(void) {
    csg_account_store_t store;
    csg_accounts_init(&store);

    int idx0 = -1, idx1 = -1, idx2 = -1;
    assert(csg_accounts_add(&store, "g-primary", "primary@example.com", "Primary User",
                            "primary", "google", CSG_ROLE_PRIMARY, &idx0));
    assert(csg_accounts_add(&store, "g-rot-1", "rot1@example.com", "Rot One",
                            "rot-1", "google", CSG_ROLE_ROTATION, &idx1));
    assert(csg_accounts_add(&store, "g-rot-2", "rot2@example.com", "Rot Two",
                            "rot-2", "google", CSG_ROLE_ROTATION, &idx2));
    assert(idx0 == 0 && idx1 == 1 && idx2 == 2);

    int64_t now = 1798173000;
    csg_account_seed_default_models(&store.accounts[0], now + 3600);
    csg_account_seed_default_models(&store.accounts[1], now + 3600);
    csg_account_seed_default_models(&store.accounts[2], now + 3600);

    /* IDE behavior always binds to primary account. */
    const csg_account_t *ide_acct = csg_accounts_select_for_ide(&store);
    assert(ide_acct != NULL);
    assert(strcmp(ide_acct->id, "g-primary") == 0);
    assert(ide_acct->role == CSG_ROLE_PRIMARY);

    /* Healthy primary handles inference first. */
    csg_selection_result_t sel = csg_accounts_select_for_inference(&store, "gemini-neon-medium", now);
    assert(sel.account != NULL);
    assert(strcmp(sel.account->id, "g-primary") == 0);
    assert(!sel.used_rotation);

    /* Primary hits 429 cooldown -> inference rotates, IDE still binds primary. */
    assert(csg_accounts_record_result(&store, "g-primary", "gemini-neon-medium", 429, now, 120));
    assert(store.accounts[0].state == CSG_ACCT_COOLDOWN);

    ide_acct = csg_accounts_select_for_ide(&store);
    assert(ide_acct != NULL && strcmp(ide_acct->id, "g-primary") == 0);

    sel = csg_accounts_select_for_inference(&store, "gemini-neon-medium", now + 10);
    assert(sel.account != NULL);
    assert(sel.used_rotation);
    assert(sel.account->role == CSG_ROLE_ROTATION);
    assert(strcmp(sel.account->id, "g-rot-1") == 0);

    /* Next inference rotates LRU to g-rot-2 when quotas tie. */
    sel = csg_accounts_select_for_inference(&store, "gemini-neon-medium", now + 11);
    assert(sel.account != NULL);
    assert(sel.used_rotation);
    assert(strcmp(sel.account->id, "g-rot-2") == 0);

    /* Promoting g-rot-1 to primary demotes g-primary to rotation (strict single primary). */
    assert(csg_accounts_set_primary(&store, "g-rot-1"));
    size_t primary_count = 0;
    for (size_t i = 0; i < store.count; i++) {
        if (store.accounts[i].role == CSG_ROLE_PRIMARY) {
            primary_count++;
        }
    }
    assert(primary_count == 1);
    assert(strcmp(csg_accounts_select_for_ide(&store)->id, "g-rot-1") == 0);
    assert(store.accounts[0].role == CSG_ROLE_ROTATION);

    /* Banked quota reset restores exhausted model. */
    csg_model_quota_t *q = csg_account_find_quota(&store.accounts[1], "gemini-neon-medium");
    assert(q != NULL);
    q->remaining_pct = 0.0;
    q->banked_reset_available = true;
    store.accounts[1].state = CSG_ACCT_QUOTA_EXHAUSTED;
    assert(csg_accounts_claim_banked_reset(&store, "g-rot-1", "gemini-neon-medium", now + 20));
    assert(store.accounts[1].state == CSG_ACCT_ACTIVE);
    assert(q->remaining_pct == 100.0);
    assert(!q->banked_reset_available);

    /* Render 1:1 View Usage JSON and HTML. */
    char json_buf[8192];
    char html_buf[16384];
    size_t jlen = csg_usage_render_json(&store, now + 20, json_buf, sizeof(json_buf));
    size_t hlen = csg_usage_render_html(&store, now + 20, html_buf, sizeof(html_buf));
    assert(jlen > 100 && strstr(json_buf, "\"rotationPool\"") != NULL);
    assert(strstr(json_buf, "Gemini Neon") != NULL);
    assert(hlen > 200 && strstr(html_buf, "View Usage") != NULL);
    assert(strstr(html_buf, "Primary IDE") != NULL);
    assert(strstr(html_buf, "#131317") != NULL);

    /* Save account metadata JSON to /tmp. */
    assert(csg_accounts_save_json(&store, "/tmp/csg_accounts_test.json"));
    printf("[PASS] primary account invariant, rotation engine, banked reset, and View Usage UI\n");
}

static void test_real_antigravity_import(void) {
    csg_import_paths_t paths;
    assert(csg_import_locate_default(&paths, "/home/dev"));

    FILE *probe_db = fopen(paths.summaries_db, "rb");
    FILE *probe_pb = fopen(paths.state_pbtxt, "rb");
    if (!probe_db && !probe_pb) {
        printf("[SKIP] real Antigravity profile not present at %s (portable CI runner)\n", paths.summaries_db);
        return;
    }
    if (probe_db) fclose(probe_db);
    if (probe_pb) fclose(probe_pb);

    csg_account_store_t store;
    csg_accounts_init(&store);

    csg_import_report_t report;
    bool ok = csg_import_run(&paths, 25, &store, &report);
    assert(ok);
    assert(report.found_state_pbtxt);
    assert(report.found_app_storage);
    assert(report.found_window_state);
    assert(report.found_summaries_db);
    assert(report.total_db_conversations > 0);
    assert(report.chat_count > 0);
    assert(report.settings.custom_model_count > 0);
    assert(report.settings.win_width > 0 && report.settings.win_height > 0);

    printf("[PASS] real Antigravity import:\n");
    printf("  state_pbtxt: %s (onboarding=%d, last_model=%s, custom_models=%zu)\n",
           paths.state_pbtxt,
           report.settings.onboarding_completed ? 1 : 0,
           report.settings.last_selected_model,
           report.settings.custom_model_count);
    printf("  app_storage: %s (login_present=%d, gcp_tos=%d, zoom=%.2f)\n",
           paths.app_storage_json,
           report.settings.last_login_username[0] ? 1 : 0,
           report.settings.last_login_is_gcp_tos ? 1 : 0,
           report.settings.zoom_level);
    printf("  window_state: %dx%d maximized=%d\n",
           report.settings.win_width,
           report.settings.win_height,
           report.settings.win_maximized ? 1 : 0);
    printf("  summaries_db: total=%llu imported=%zu transcripts_verified=%zu\n",
           (unsigned long long)report.total_db_conversations,
           report.chat_count,
           report.transcripts_verified);
    if (report.primary_account_seeded) {
        const csg_account_t *p = csg_accounts_select_for_ide(&store);
        assert(p != NULL);
        printf("  primary_account_seeded: role=%s quotas=%zu\n",
               csg_account_role_name(p->role),
               p->quota_count);
    }
}

int main(void) {
    test_primary_and_rotation();
    test_real_antigravity_import();
    return 0;
}
