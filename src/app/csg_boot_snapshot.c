#define _POSIX_C_SOURCE 200809L

#include "csg_boot_snapshot.h"

#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

static const char k_empty_snapshot[] =
    "{\"pinned\":[],\"projects\":[],\"conversations\":[],\"models\":[],\"theme\":\"christmas\"}";

static double mono_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static bool mkdir_p_parent(const char *file_path) {
    char tmp[CSG_BOOT_PATH_MAX];
    size_t n = strlen(file_path);
    if (n == 0 || n >= sizeof(tmp)) return false;
    memcpy(tmp, file_path, n + 1u);

    char *last_slash = strrchr(tmp, '/');
    if (!last_slash || last_slash == tmp) return true;
    *last_slash = '\0';

    for (char *p = tmp + 1; *p; p++) {
        if (*p == '/') {
            *p = '\0';
            if (mkdir(tmp, 0700) != 0 && errno != EEXIST) return false;
            *p = '/';
        }
    }
    if (mkdir(tmp, 0700) != 0 && errno != EEXIST) return false;
    return true;
}

static bool is_valid_json_object(const char *buf, size_t len) {
    if (!buf || len < 2u) return false;
    size_t i = 0;
    while (i < len && (buf[i] == ' ' || buf[i] == '\t' || buf[i] == '\r' || buf[i] == '\n')) i++;
    if (i >= len || buf[i] != '{') return false;
    size_t j = len;
    while (j > i && (buf[j - 1u] == ' ' || buf[j - 1u] == '\t' || buf[j - 1u] == '\r' || buf[j - 1u] == '\n')) j--;
    if (j <= i + 1u || buf[j - 1u] != '}') return false;
    return true;
}

bool csg_boot_default_snapshot_path(char *out_path, size_t cap) {
    if (!out_path || cap < 64u) return false;
    const char *xdg = getenv("XDG_CACHE_HOME");
    int written = 0;
    if (xdg && xdg[0] != '\0') {
        written = snprintf(out_path, cap, "%s/cantseegravity/boot_snapshot.json", xdg);
    } else {
        const char *home = getenv("HOME");
        if (!home || home[0] == '\0') return false;
        written = snprintf(out_path, cap, "%s/.cache/cantseegravity/boot_snapshot.json", home);
    }
    return written > 0 && (size_t)written < cap;
}

bool csg_boot_load_snapshot_sync(
    const char *snapshot_path,
    char *out_json,
    size_t out_cap,
    size_t *out_len
) {
    if (!out_json || out_cap < sizeof(k_empty_snapshot)) return false;

    char resolved[CSG_BOOT_PATH_MAX];
    const char *path = snapshot_path;
    if (!path || path[0] == '\0') {
        if (!csg_boot_default_snapshot_path(resolved, sizeof(resolved))) {
            memcpy(out_json, k_empty_snapshot, sizeof(k_empty_snapshot));
            if (out_len) *out_len = sizeof(k_empty_snapshot) - 1u;
            return false;
        }
        path = resolved;
    }

    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd < 0) {
        memcpy(out_json, k_empty_snapshot, sizeof(k_empty_snapshot));
        if (out_len) *out_len = sizeof(k_empty_snapshot) - 1u;
        return false;
    }
    struct stat st;
    if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode)) {
        close(fd);
        memcpy(out_json, k_empty_snapshot, sizeof(k_empty_snapshot));
        if (out_len) *out_len = sizeof(k_empty_snapshot) - 1u;
        return false;
    }

    size_t total = 0;
    while (total + 1u < out_cap) {
        ssize_t n = read(fd, out_json + total, out_cap - 1u - total);
        if (n < 0) {
            if (errno == EINTR) continue;
            total = 0;
            break;
        }
        if (n == 0) break;
        total += (size_t)n;
    }
    close(fd);
    out_json[total] = '\0';

    if (!is_valid_json_object(out_json, total)) {
        memcpy(out_json, k_empty_snapshot, sizeof(k_empty_snapshot));
        if (out_len) *out_len = sizeof(k_empty_snapshot) - 1u;
        return false;
    }

    if (out_len) *out_len = total;
    return true;
}

bool csg_boot_inject_ssr_state(
    const char *html_in,
    size_t html_in_len,
    const char *snapshot_json,
    size_t snapshot_len,
    uint32_t deferred_mask,
    char *html_out,
    size_t html_out_cap,
    size_t *html_out_len
) {
    if (!html_in || !snapshot_json || !html_out || html_out_cap == 0) return false;

    /* Find </head> or </body> insertion anchor. */
    const char *anchor = strstr(html_in, "</head>");
    if (!anchor) anchor = strstr(html_in, "</body>");
    size_t prefix_len = anchor ? (size_t)(anchor - html_in) : html_in_len;
    size_t suffix_len = html_in_len - prefix_len;

    char open_tag[192];
    int open_n = snprintf(
        open_tag, sizeof(open_tag),
        "<script id=\"%s\" type=\"application/json\" data-csg-deferred-mask=\"%u\">",
        CSG_BOOT_SSR_SCRIPT_ID, (unsigned)deferred_mask
    );
    const char close_tag[] = "</script>\n";
    size_t close_n = sizeof(close_tag) - 1u;
    if (open_n <= 0 || (size_t)open_n >= sizeof(open_tag)) return false;

    /* Worst-case escaped JSON length is 2x if every byte were "</", so check dynamically. */
    if (prefix_len + (size_t)open_n + snapshot_len + close_n + suffix_len + 1u > html_out_cap) {
        return false;
    }

    size_t pos = 0;
    memcpy(html_out + pos, html_in, prefix_len);
    pos += prefix_len;

    memcpy(html_out + pos, open_tag, (size_t)open_n);
    pos += (size_t)open_n;

    for (size_t i = 0; i < snapshot_len; i++) {
        if (snapshot_json[i] == '<' && i + 1u < snapshot_len && snapshot_json[i + 1u] == '/') {
            if (pos + 3u + close_n + suffix_len >= html_out_cap) return false;
            html_out[pos++] = '<';
            html_out[pos++] = '\\';
            html_out[pos++] = '/';
            i++;
        } else {
            if (pos + 1u + close_n + suffix_len >= html_out_cap) return false;
            html_out[pos++] = snapshot_json[i];
        }
    }

    memcpy(html_out + pos, close_tag, close_n);
    pos += close_n;

    memcpy(html_out + pos, html_in + prefix_len, suffix_len);
    pos += suffix_len;
    html_out[pos] = '\0';

    if (html_out_len) *html_out_len = pos;
    return true;
}

static int ascii_tolower(int c) {
    return (c >= 'A' && c <= 'Z') ? (c + ('a' - 'A')) : c;
}

static bool key_is_sensitive(const char *key, size_t len) {
    static const char *const k_banned[] = {
        "token", "cookie", "api_key", "apikey", "csrf", "sync_word", "syncword",
        "mnemonic", "secret", "oauth", "authorization", "password", "passwd",
        "bearer", "session_id", "private_key"
    };
    if (!key || len == 0 || len > 128u) return false;
    char lower[129];
    for (size_t i = 0; i < len; i++) lower[i] = (char)ascii_tolower((unsigned char)key[i]);
    lower[len] = '\0';
    for (size_t i = 0; i < sizeof(k_banned) / sizeof(k_banned[0]); i++) {
        if (strstr(lower, k_banned[i]) != NULL) return true;
    }
    return false;
}

static bool value_has_secret_prefix(const char *val, size_t len) {
    static const char *const k_prefixes[] = {
        "Bearer ", "bearer ", "ya29.", "AIza", "sk-ant-", "sk-", "ghp_", "gho_", "csgdt_", "__Host-"
    };
    if (!val || len == 0) return false;
    for (size_t i = 0; i < sizeof(k_prefixes) / sizeof(k_prefixes[0]); i++) {
        size_t plen = strlen(k_prefixes[i]);
        if (len >= plen && memcmp(val, k_prefixes[i], plen) == 0) return true;
    }
    return false;
}

static size_t scan_json_string_end(const char *s, size_t len, size_t start_quote) {
    size_t i = start_quote + 1u;
    while (i < len) {
        if (s[i] == '\\' && i + 1u < len) {
            i += 2u;
            continue;
        }
        if (s[i] == '"') return i;
        i++;
    }
    return len;
}

static size_t skip_json_value(const char *s, size_t len, size_t pos) {
    while (pos < len && (s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\r' || s[pos] == '\n')) pos++;
    if (pos >= len) return len;
    if (s[pos] == '"') {
        size_t endq = scan_json_string_end(s, len, pos);
        return endq < len ? endq + 1u : len;
    }
    if (s[pos] == '{' || s[pos] == '[') {
        char open_c = s[pos];
        char close_c = (open_c == '{') ? '}' : ']';
        int depth = 1;
        pos++;
        while (pos < len && depth > 0) {
            if (s[pos] == '"') {
                size_t endq = scan_json_string_end(s, len, pos);
                pos = endq < len ? endq + 1u : len;
                continue;
            }
            if (s[pos] == open_c) depth++;
            else if (s[pos] == close_c) depth--;
            pos++;
        }
        return pos;
    }
    while (pos < len && s[pos] != ',' && s[pos] != '}' && s[pos] != ']' &&
           s[pos] != ' ' && s[pos] != '\t' && s[pos] != '\r' && s[pos] != '\n') {
        pos++;
    }
    return pos;
}

bool csg_boot_scrub_secrets(
    const char *json_in,
    size_t json_in_len,
    char *json_out,
    size_t json_out_cap,
    size_t *json_out_len,
    size_t *out_redacted_count
) {
    if (!json_in || !json_out || json_out_cap == 0) return false;
    size_t i = 0;
    size_t out = 0;
    size_t redacted = 0;

    while (i < json_in_len) {
        if (json_in[i] == '"') {
            size_t endq = scan_json_string_end(json_in, json_in_len, i);
            size_t key_start = i + 1u;
            size_t key_len = (endq > key_start) ? (endq - key_start) : 0u;

            /* Check if this quoted token is an object key followed by ':' */
            size_t after = (endq < json_in_len) ? (endq + 1u) : json_in_len;
            while (after < json_in_len && (json_in[after] == ' ' || json_in[after] == '\t' ||
                                           json_in[after] == '\r' || json_in[after] == '\n')) {
                after++;
            }

            if (after < json_in_len && json_in[after] == ':' && key_is_sensitive(json_in + key_start, key_len)) {
                size_t val_end = skip_json_value(json_in, json_in_len, after + 1u);
                /* Emit key with empty redacted value ("<key>":null) to preserve valid JSON syntax. */
                size_t key_tok_len = (endq < json_in_len) ? (endq - i + 1u) : (json_in_len - i);
                if (out + key_tok_len + 5u >= json_out_cap) return false;
                memcpy(json_out + out, json_in + i, key_tok_len);
                out += key_tok_len;
                memcpy(json_out + out, ":null", 5u);
                out += 5u;
                i = val_end;
                redacted++;
                continue;
            }

            /* Also scrub standalone string values carrying secret token prefixes. */
            if (value_has_secret_prefix(json_in + key_start, key_len)) {
                if (out + 2u >= json_out_cap) return false;
                json_out[out++] = '"';
                json_out[out++] = '"';
                i = (endq < json_in_len) ? (endq + 1u) : json_in_len;
                redacted++;
                continue;
            }

            size_t tok_len = (endq < json_in_len) ? (endq - i + 1u) : (json_in_len - i);
            if (out + tok_len >= json_out_cap) return false;
            memcpy(json_out + out, json_in + i, tok_len);
            out += tok_len;
            i += tok_len;
            continue;
        }

        if (out + 1u >= json_out_cap) return false;
        json_out[out++] = json_in[i++];
    }

    json_out[out] = '\0';
    if (json_out_len) *json_out_len = out;
    if (out_redacted_count) *out_redacted_count = redacted;
    return true;
}

bool csg_boot_save_snapshot_atomic(
    const char *snapshot_path,
    const char *json,
    size_t json_len
) {
    static char s_scrubbed[CSG_BOOT_SNAPSHOT_MAX];
    if (!json || json_len == 0 || json_len >= CSG_BOOT_SNAPSHOT_MAX) return false;
    if (!is_valid_json_object(json, json_len)) return false;

    size_t clean_len = 0;
    if (!csg_boot_scrub_secrets(json, json_len, s_scrubbed, sizeof(s_scrubbed), &clean_len, NULL)) {
        return false;
    }

    char resolved[CSG_BOOT_PATH_MAX];
    const char *path = snapshot_path;
    if (!path || path[0] == '\0') {
        if (!csg_boot_default_snapshot_path(resolved, sizeof(resolved))) return false;
        path = resolved;
    }
    if (!mkdir_p_parent(path)) return false;

    /* Reject symlink destination before atomic rename to eliminate symlink TOCTOU. */
    struct stat dst_st;
    if (lstat(path, &dst_st) == 0 && S_ISLNK(dst_st.st_mode)) {
        return false;
    }

    char tmp_path[CSG_BOOT_PATH_MAX];
    int tn = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp.%ld", path, (long)getpid());
    if (tn <= 0 || (size_t)tn >= sizeof(tmp_path)) return false;

    (void)unlink(tmp_path);
    int fd = open(tmp_path, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (fd < 0) return false;
    if (fchmod(fd, 0600) != 0) {
        close(fd);
        unlink(tmp_path);
        return false;
    }

    size_t written = 0;
    while (written < clean_len) {
        ssize_t n = write(fd, s_scrubbed + written, clean_len - written);
        if (n < 0) {
            if (errno == EINTR) continue;
            close(fd);
            unlink(tmp_path);
            return false;
        }
        written += (size_t)n;
    }
    (void)fsync(fd);
    if (close(fd) != 0) {
        unlink(tmp_path);
        return false;
    }
    if (rename(tmp_path, path) != 0) {
        unlink(tmp_path);
        return false;
    }
    return true;
}

/* Single bounded background writer slot so the UI thread never blocks on disk I/O. */
static pthread_mutex_t g_async_mu = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t  g_async_cv = PTHREAD_COND_INITIALIZER;
static int             g_async_inflight = 0;

typedef struct {
    char   path[CSG_BOOT_PATH_MAX];
    size_t len;
    char   data[CSG_BOOT_SNAPSHOT_MAX];
} csg_async_write_job_t;

static csg_async_write_job_t g_async_job;
static bool                  g_async_busy = false;

static void *async_writer_main(void *arg) {
    (void)arg;
    csg_boot_save_snapshot_atomic(g_async_job.path, g_async_job.data, g_async_job.len);
    pthread_mutex_lock(&g_async_mu);
    g_async_busy = false;
    g_async_inflight--;
    pthread_cond_broadcast(&g_async_cv);
    pthread_mutex_unlock(&g_async_mu);
    return NULL;
}

bool csg_boot_save_snapshot_async(
    const char *snapshot_path,
    const char *json,
    size_t json_len
) {
    if (!json || json_len == 0 || json_len >= CSG_BOOT_SNAPSHOT_MAX) return false;
    if (!is_valid_json_object(json, json_len)) return false;

    char resolved[CSG_BOOT_PATH_MAX];
    const char *path = snapshot_path;
    if (!path || path[0] == '\0') {
        if (!csg_boot_default_snapshot_path(resolved, sizeof(resolved))) return false;
        path = resolved;
    }
    size_t plen = strlen(path);
    if (plen == 0 || plen >= sizeof(g_async_job.path)) return false;

    pthread_mutex_lock(&g_async_mu);
    if (g_async_busy) {
        pthread_mutex_unlock(&g_async_mu);
        return false;
    }
    g_async_busy = true;
    g_async_inflight++;
    memcpy(g_async_job.path, path, plen + 1u);
    memcpy(g_async_job.data, json, json_len);
    g_async_job.len = json_len;
    pthread_mutex_unlock(&g_async_mu);

    pthread_t tid;
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
    if (pthread_create(&tid, &attr, async_writer_main, NULL) != 0) {
        pthread_attr_destroy(&attr);
        pthread_mutex_lock(&g_async_mu);
        g_async_busy = false;
        g_async_inflight--;
        pthread_cond_broadcast(&g_async_cv);
        pthread_mutex_unlock(&g_async_mu);
        return false;
    }
    pthread_attr_destroy(&attr);
    return true;
}

void csg_boot_flush_async_writes(void) {
    pthread_mutex_lock(&g_async_mu);
    while (g_async_inflight > 0) {
        pthread_cond_wait(&g_async_cv, &g_async_mu);
    }
    pthread_mutex_unlock(&g_async_mu);
}

bool csg_boot_prepare_first_frame(
    const char *snapshot_path,
    const char *html_template,
    size_t html_template_len,
    char *html_out,
    size_t html_out_cap,
    csg_boot_timings_t *out_timings
) {
    static char s_snap_buf[CSG_BOOT_SNAPSHOT_MAX];
    if (!html_template || !html_out) return false;

    double t0 = mono_ms();
    size_t snap_len = 0;
    bool hit = csg_boot_load_snapshot_sync(snapshot_path, s_snap_buf, sizeof(s_snap_buf), &snap_len);
    double t1 = mono_ms();

    size_t out_len = 0;
    bool ok = csg_boot_inject_ssr_state(
        html_template, html_template_len,
        s_snap_buf, snap_len,
        (uint32_t)CSG_DEFER_ALL,
        html_out, html_out_cap, &out_len
    );
    double t2 = mono_ms();

    if (out_timings) {
        out_timings->snapshot_load_ms = t1 - t0;
        out_timings->html_inject_ms = t2 - t1;
        out_timings->first_frame_total_ms = t2 - t0;
        out_timings->snapshot_bytes = snap_len;
        out_timings->html_out_bytes = out_len;
        out_timings->cache_hit = hit;
        out_timings->deferred_mask = (uint32_t)CSG_DEFER_ALL;
    }
    return ok;
}
