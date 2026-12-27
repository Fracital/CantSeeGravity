/*
 * Unit tests and cold-boot first-frame benchmark for src/app/csg_boot_snapshot.c.
 */
#define _POSIX_C_SOURCE 200809L

#include "app/csg_boot_snapshot.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define CHECK(cond)                                                          \
    do {                                                                     \
        if (!(cond)) {                                                       \
            fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);  \
            exit(1);                                                         \
        }                                                                    \
    } while (0)

static double mono_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static char g_html_tpl[CSG_BOOT_HTML_MAX];
static char g_html_out[CSG_BOOT_HTML_MAX];
static char g_snap_payload[CSG_BOOT_SNAPSHOT_MAX];

int main(void) {
    char tmp_dir[] = "/tmp/csg-boot-test-XXXXXX";
    CHECK(mkdtemp(tmp_dir) != NULL);

    char snap_path[CSG_BOOT_PATH_MAX];
    int pn = snprintf(snap_path, sizeof(snap_path), "%s/boot_snapshot.json", tmp_dir);
    CHECK(pn > 0 && (size_t)pn < sizeof(snap_path));

    /* Load real dist/web/index.html if present, else realistic 50 KiB template. */
    size_t tpl_len = 0;
    FILE *hf = fopen("dist/web/index.html", "rb");
    if (hf) {
        tpl_len = fread(g_html_tpl, 1u, sizeof(g_html_tpl) - 1u, hf);
        fclose(hf);
        g_html_tpl[tpl_len] = '\0';
    } else {
        const char *fallback = "<!doctype html><html><head><title>CantSeeGravity</title></head><body><div id=\"root\"></div></body></html>";
        tpl_len = strlen(fallback);
        memcpy(g_html_tpl, fallback, tpl_len + 1u);
    }

    /* 1. Cold cache-miss fallback */
    csg_boot_timings_t t_miss;
    CHECK(csg_boot_prepare_first_frame(snap_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_miss));
    CHECK(!t_miss.cache_hit);
    CHECK(strstr(g_html_out, "__CSG_SSR_STATE__") != NULL);
    CHECK(t_miss.deferred_mask == (uint32_t)CSG_DEFER_ALL);
    CHECK(t_miss.first_frame_total_ms < 50.0);

    /* 2. Build realistic snapshot with embedded secrets that MUST be scrubbed */
    size_t pos = 0;
    pos += (size_t)snprintf(
        g_snap_payload + pos, sizeof(g_snap_payload) - pos,
        "{\"version\":1,\"theme\":\"christmas\",\"wallpaper\":\"threads\","
        "\"access_token\":\"ya29.secret_oauth_token_12345\","
        "\"csrf_token\":\"csrf_secret_999\","
        "\"api_key\":\"sk-ant-secret-key\","
        "\"cookie\":\"__Host-csg_session=deadbeef\","
        "\"sync_words\":[\"alpha\",\"beta\",\"gamma\"],"
        "\"credential\":\"secret-cred-val\","
        "\"folder_uri\":\"file:///home/dev/src/cantseegravity\","
        "\"workspace\":\"/Users/alice/private-repo\","
        "\"path_note\":\"see /home/dev/.ssh/id_ed25519 and /root/.env\","
        "\"note\":\"Bearer supersecretbearer\","
        "\"escapeTest\":\"</script><img src=x>\",\"pinned\":["
    );
    for (int i = 0; i < 13; i++) {
        pos += (size_t)snprintf(
            g_snap_payload + pos, sizeof(g_snap_payload) - pos,
            "%s{\"id\":\"conv-%02d\",\"title\":\"Pinned Chat %02d\",\"age\":\"%dm\"}",
            i ? "," : "", i, i, i + 1
        );
    }
    pos += (size_t)snprintf(g_snap_payload + pos, sizeof(g_snap_payload) - pos, "],\"projects\":[");
    for (int i = 0; i < 24; i++) {
        pos += (size_t)snprintf(
            g_snap_payload + pos, sizeof(g_snap_payload) - pos,
            "%s{\"id\":\"proj-%02d\",\"name\":\"project-%02d\",\"default_branch\":\"main\"}",
            i ? "," : "", i, i
        );
    }
    pos += (size_t)snprintf(g_snap_payload + pos, sizeof(g_snap_payload) - pos, "],\"conversations\":[");
    for (int i = 0; i < 40; i++) {
        pos += (size_t)snprintf(
            g_snap_payload + pos, sizeof(g_snap_payload) - pos,
            "%s{\"id\":\"c-%02d\",\"title\":\"Conversation %02d\",\"pinned\":%s}",
            i ? "," : "", i, i, i < 13 ? "true" : "false"
        );
    }
    pos += (size_t)snprintf(g_snap_payload + pos, sizeof(g_snap_payload) - pos, "],\"turns\":[");
    for (int i = 0; i < 20; i++) {
        pos += (size_t)snprintf(
            g_snap_payload + pos, sizeof(g_snap_payload) - pos,
            "%s{\"seq\":%d,\"role\":\"%s\",\"text\":\"Turn %02d snapshot content for instant first paint without network wait.\"}",
            i ? "," : "", i + 1, (i % 2 == 0) ? "user" : "assistant", i + 1
        );
    }
    pos += (size_t)snprintf(g_snap_payload + pos, sizeof(g_snap_payload) - pos, "]}");

    /* 3. Async atomic write (must not block UI thread) */
    double t_async0 = mono_ms();
    CHECK(csg_boot_save_snapshot_async(snap_path, g_snap_payload, pos));
    double async_dispatch_ms = mono_ms() - t_async0;
    csg_boot_flush_async_writes();

    struct stat st;
    CHECK(stat(snap_path, &st) == 0);
    CHECK((st.st_mode & 0777) == 0600);
    CHECK(st.st_size > 0 && (size_t)st.st_size < pos);

    /* 4. Warm instant boot: load snapshot synchronously + inject SSR state + verify escaping & zero secret leaks */
    csg_boot_timings_t t_hit;
    CHECK(csg_boot_prepare_first_frame(snap_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_hit));
    CHECK(t_hit.cache_hit);
    CHECK(t_hit.snapshot_bytes == (size_t)st.st_size);
    CHECK(t_hit.first_frame_total_ms < 50.0);
    CHECK(strstr(g_html_out, "<\\/script><img src=x>") != NULL);
    CHECK(strstr(g_html_out, "\"escapeTest\":\"</script>") == NULL);
    CHECK(strstr(g_html_out, "ya29.secret_oauth_token_12345") == NULL);
    CHECK(strstr(g_html_out, "csrf_secret_999") == NULL);
    CHECK(strstr(g_html_out, "sk-ant-secret-key") == NULL);
    CHECK(strstr(g_html_out, "__Host-csg_session=deadbeef") == NULL);
    CHECK(strstr(g_html_out, "supersecretbearer") == NULL);
    CHECK(strstr(g_html_out, "secret-cred-val") == NULL);
    CHECK(strstr(g_html_out, "/home/dev/") == NULL);
    CHECK(strstr(g_html_out, "/Users/alice/") == NULL);
    CHECK(strstr(g_html_out, "/root/.env") == NULL);
    CHECK(strstr(g_html_out, "\"sync_words\":null") != NULL);
    CHECK(strstr(g_html_out, "\"folder_uri\":null") != NULL);
    CHECK(strstr(g_html_out, "\"workspace\":null") != NULL);

    /* 5. Mode 0644 (world-readable) rejection on load */
    CHECK(chmod(snap_path, 0644) == 0);
    csg_boot_timings_t t_bad_mode;
    CHECK(csg_boot_prepare_first_frame(snap_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_bad_mode));
    CHECK(!t_bad_mode.cache_hit);
    CHECK(chmod(snap_path, 0600) == 0);

    /* 6. Load-time scrubbing defense-in-depth (dirty 0600 file on disk must never leak) */
    {
        FILE *df = fopen(snap_path, "wb");
        CHECK(df != NULL);
        fputs("{\"pinned\":[],\"access_token\":\"ya29.dirty_disk_secret\",\"bio\":\"/home/dev/private\"}", df);
        fclose(df);
        CHECK(chmod(snap_path, 0600) == 0);
        csg_boot_timings_t t_dirty;
        CHECK(csg_boot_prepare_first_frame(snap_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_dirty));
        CHECK(t_dirty.cache_hit);
        CHECK(strstr(g_html_out, "ya29.dirty_disk_secret") == NULL);
        CHECK(strstr(g_html_out, "/home/dev/private") == NULL);
    }

    /* 7. Symlink rejection on both save and load */
    {
        char target_path[CSG_BOOT_PATH_MAX];
        char link_path[CSG_BOOT_PATH_MAX];
        int tn1 = snprintf(target_path, sizeof(target_path), "%s/target.json", tmp_dir);
        int tn2 = snprintf(link_path, sizeof(link_path), "%s/link.json", tmp_dir);
        CHECK(tn1 > 0 && (size_t)tn1 < sizeof(target_path));
        CHECK(tn2 > 0 && (size_t)tn2 < sizeof(link_path));
        CHECK(csg_boot_save_snapshot_atomic(target_path, "{\"pinned\":[]}", 13));
        CHECK(symlink(target_path, link_path) == 0);
        CHECK(!csg_boot_save_snapshot_atomic(link_path, "{\"pinned\":[]}", 13));
        csg_boot_timings_t t_link;
        CHECK(csg_boot_prepare_first_frame(link_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_link));
        CHECK(!t_link.cache_hit);
        unlink(link_path);
        unlink(target_path);
    }

    /* 8. Corrupt file recovery */
    FILE *cf = fopen(snap_path, "wb");
    CHECK(cf != NULL);
    fputs("not-valid-json", cf);
    fclose(cf);
    CHECK(chmod(snap_path, 0600) == 0);
    csg_boot_timings_t t_corrupt;
    CHECK(csg_boot_prepare_first_frame(snap_path, g_html_tpl, tpl_len, g_html_out, sizeof(g_html_out), &t_corrupt));
    CHECK(!t_corrupt.cache_hit);

    unlink(snap_path);
    rmdir(tmp_dir);

    printf(
        "PASS test_boot_snapshot snap_bytes=%zu html_out=%zu "
        "miss_ms=%.3f hit_load_ms=%.3f hit_inject_ms=%.3f hit_total_ms=%.3f "
        "async_dispatch_ms=%.3f defer_mask=0x%x\n",
        t_hit.snapshot_bytes,
        t_hit.html_out_bytes,
        t_miss.first_frame_total_ms,
        t_hit.snapshot_load_ms,
        t_hit.html_inject_ms,
        t_hit.first_frame_total_ms,
        async_dispatch_ms,
        t_hit.deferred_mask
    );
    return 0;
}
