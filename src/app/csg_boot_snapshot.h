#ifndef CSG_BOOT_SNAPSHOT_H
#define CSG_BOOT_SNAPSHOT_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * CantSeeGravity Instant Desktop Boot Snapshot (pure ISO C11).
 *
 * Synchronously loads ~/.cache/cantseegravity/boot_snapshot.json into the
 * initial HTML (<script id="__CSG_SSR_STATE__" type="application/json">) for
 * sub-50ms first frame, writes updated snapshots atomically (tmp + fsync +
 * rename) off the UI thread, and tracks deferred secondary module readiness
 * (STOMP, QR WASM, secondary settings panes) until after first paint.
 */

#define CSG_BOOT_PATH_MAX        512u
#define CSG_BOOT_SNAPSHOT_MAX    (256u * 1024u)
#define CSG_BOOT_HTML_MAX        (512u * 1024u)
#define CSG_BOOT_SSR_SCRIPT_ID   "__CSG_SSR_STATE__"

typedef enum csg_boot_deferred_mask {
    CSG_DEFER_NONE               = 0u,
    CSG_DEFER_STOMP              = 1u << 0,
    CSG_DEFER_QR_WASM            = 1u << 1,
    CSG_DEFER_SECONDARY_SETTINGS = 1u << 2,
    CSG_DEFER_ALL                = (1u << 0) | (1u << 1) | (1u << 2)
} csg_boot_deferred_mask_t;

typedef struct csg_boot_timings {
    double snapshot_load_ms;
    double html_inject_ms;
    double first_frame_total_ms;
    size_t snapshot_bytes;
    size_t html_out_bytes;
    bool   cache_hit;
    uint32_t deferred_mask;
} csg_boot_timings_t;

/*
 * Resolve default snapshot path:
 * $XDG_CACHE_HOME/cantseegravity/boot_snapshot.json or
 * $HOME/.cache/cantseegravity/boot_snapshot.json.
 */
bool csg_boot_default_snapshot_path(char *out_path, size_t cap);

/*
 * Synchronously read boot_snapshot.json into caller buffer (zero heap allocs).
 * Returns true if a valid JSON object ('{...}') was loaded; sets *out_len.
 * On cache miss or corrupt/non-object file, writes minimal fallback JSON
 * ("{\"pinned\":[],\"projects\":[],\"conversations\":[],\"models\":[]}")
 * and returns false.
 */
bool csg_boot_load_snapshot_sync(
    const char *snapshot_path,
    char *out_json,
    size_t out_cap,
    size_t *out_len
);

/*
 * Inject snapshot JSON into HTML template right before </head> (or </body>)
 * as <script id="__CSG_SSR_STATE__" type="application/json">...</script>,
 * escaping "</" sequences to "<\/" so script breakout is impossible.
 * Also sets data-csg-deferred-mask="<mask>" attribute for post-first-paint
 * loading of STOMP, QR WASM, and secondary settings panes.
 */
bool csg_boot_inject_ssr_state(
    const char *html_in,
    size_t html_in_len,
    const char *snapshot_json,
    size_t snapshot_len,
    uint32_t deferred_mask,
    char *html_out,
    size_t html_out_cap,
    size_t *html_out_len
);

/*
 * Scrub any credential/secret fields (access_token, refresh_token, id_token,
 * token, api_key, csrf, cookie, authorization, sync_words, mnemonic,
 * client_secret, oauth_secret, password, bearer) from snapshot JSON before
 * writing to disk or injecting into HTML. Returns true on success.
 */
bool csg_boot_scrub_secrets(
    const char *json_in,
    size_t json_in_len,
    char *json_out,
    size_t json_out_cap,
    size_t *json_out_len,
    size_t *out_redacted_count
);

/*
 * Atomic synchronous write helper: creates parent directories (mode 0700),
 * scrubs all credentials/secrets, writes to <path>.tmp.<pid> (mode 0600 +
 * fchmod/chmod 0600), flushes, and atomically rename()s over <path>.
 * Strictly local desktop disk only (never served over HTTP).
 */
bool csg_boot_save_snapshot_atomic(
    const char *snapshot_path,
    const char *json,
    size_t json_len
);

/*
 * Asynchronous background snapshot writer: detaches a POSIX worker thread
 * (copies path + payload once) so the UI thread never blocks on disk I/O.
 * Call csg_boot_flush_async_writes() before clean process exit in tests.
 */
bool csg_boot_save_snapshot_async(
    const char *snapshot_path,
    const char *json,
    size_t json_len
);

void csg_boot_flush_async_writes(void);

/*
 * Run the full instant-boot first-frame sequence:
 * 1. Synchronously load boot_snapshot.json
 * 2. Inject __CSG_SSR_STATE__ + defer STOMP/QR WASM/secondary settings
 * 3. Record monotonic timings in out_timings
 */
bool csg_boot_prepare_first_frame(
    const char *snapshot_path,
    const char *html_template,
    size_t html_template_len,
    char *html_out,
    size_t html_out_cap,
    csg_boot_timings_t *out_timings
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_BOOT_SNAPSHOT_H */
