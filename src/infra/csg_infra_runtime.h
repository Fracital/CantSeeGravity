#ifndef CSG_INFRA_RUNTIME_H
#define CSG_INFRA_RUNTIME_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Developer preference keys (parity/reverse/bundles/main.js L1802, L1811, L4933) */
#define CSG_PREF_CUSTOM_FLAG_OVERRIDES        "jetski.developer.customFlagOverrides"
#define CSG_PREF_FEATURE_ENV_OVERRIDE         "jetski.developer.featureEnvironmentOverride"
#define CSG_PREF_VOICE_ENGINE_ADDR            "jetski.developer.voiceEngineAddr"

/* Custom URL schemes (parity/reverse/asar/dist/customScheme.js) */
#define CSG_SCHEME_PLUGIN                     "plugin"
#define CSG_SCHEME_FAVICON                    "agy-favicon"
#define CSG_SCHEME_BROWSER_STREAM             "agy-browser-stream"
#define CSG_SCHEME_MCP_APP_VIEW               "agy-mcp-app-view"

/* Mendel flag sync timing constants (parity/reverse/asar/dist/mendelFlagSync.js) */
#define CSG_MENDEL_POLL_TIMEOUT_MS            15000u
#define CSG_MENDEL_POLL_INTERVAL_MS           60000u
#define CSG_MENDEL_EMPTY_RETRY_DELAY_MS        3500u
#define CSG_MENDEL_MAX_FLAGS                     32u

#define CSG_SCHEME_MAX_AUTHORITIES               16u
#define CSG_FAVICON_MAX_ENTRIES                  16u

typedef struct {
    char custom_flag_overrides[512];
    char feature_environment_override[128];
    char voice_engine_addr[256];
} csg_dev_prefs_t;

typedef struct {
    char name[64];
    bool standard;
    bool secure;
    bool support_fetch_api;
    bool cors_enabled;
    bool allow_service_workers;
    bool code_cache;
    bool default_session_only;
} csg_scheme_privileges_t;

typedef struct {
    char authority[64];
    char target_url[256];
} csg_plugin_authority_t;

typedef struct {
    char token[64];
    uint8_t bytes[256];
    size_t len;
    char mime[64];
} csg_favicon_entry_t;

typedef struct {
    char key[96];
    bool value;
    bool present;
} csg_mendel_flag_t;

typedef struct {
    csg_mendel_flag_t flags[CSG_MENDEL_MAX_FLAGS];
    size_t count;
    uint32_t poll_timeout_ms;
    uint32_t poll_interval_ms;
    uint32_t empty_retry_delay_ms;
    bool has_non_empty_snapshot;
} csg_mendel_sync_t;

typedef enum {
    CSG_LS_STATE_STOPPED = 0,
    CSG_LS_STATE_STARTING = 1,
    CSG_LS_STATE_RUNNING = 2,
    CSG_LS_STATE_CRASHED = 3
} csg_ls_state_t;

typedef struct {
    csg_ls_state_t state;
    uint16_t port;
    char csrf_token[65];
    char bootstrap_token[65];
    char base_url[128];
    bool intentional_termination;
    uint32_t restart_count;
} csg_ls_lifecycle_t;

typedef struct {
    char bind_host[32];
    uint16_t port;
    char auth_token[65];
    bool listening;
} csg_host_bridge_t;

typedef struct {
    csg_dev_prefs_t prefs;
    csg_plugin_authority_t authorities[CSG_SCHEME_MAX_AUTHORITIES];
    size_t authority_count;
    csg_favicon_entry_t favicons[CSG_FAVICON_MAX_ENTRIES];
    size_t favicon_count;
    csg_mendel_sync_t mendel;
    csg_ls_lifecycle_t ls;
    csg_host_bridge_t host_bridge;
    char app_name[64];
} csg_infra_runtime_t;

void csg_infra_runtime_init(csg_infra_runtime_t *rt, const char *app_name);

/* Preference keys */
bool csg_infra_pref_set(csg_infra_runtime_t *rt, const char *key, const char *value);
const char *csg_infra_pref_get(const csg_infra_runtime_t *rt, const char *key);

/* appChannel.js */
bool csg_infra_is_insiders_build(const csg_infra_runtime_t *rt);

/* nodeWrapper.js */
int csg_infra_shell_quote(const char *arg, char *out, size_t out_cap);
int csg_infra_node_wrapper_script(const char *electron_bin, char *out, size_t out_cap);

/* customScheme.js */
size_t csg_infra_custom_schemes(csg_scheme_privileges_t *out, size_t cap);
bool csg_infra_register_plugin_authority(csg_infra_runtime_t *rt,
                                         const char *authority,
                                         const char *target_url);
const char *csg_infra_resolve_plugin_authority(const csg_infra_runtime_t *rt,
                                               const char *authority);
bool csg_infra_store_favicon(csg_infra_runtime_t *rt,
                             const char *token,
                             const uint8_t *bytes,
                             size_t len,
                             const char *mime);
int csg_infra_handle_favicon_request(const csg_infra_runtime_t *rt,
                                     const char *method,
                                     const char *url,
                                     const uint8_t **out_bytes,
                                     size_t *out_len);

/* mendelFlagSync.js */
int csg_infra_mendel_ingest_json(csg_infra_runtime_t *rt, const char *json);
int csg_infra_mendel_get_bool(const csg_infra_runtime_t *rt,
                              const char *flag_key,
                              bool *out_val);

/* languageServer.js */
bool csg_infra_ls_start(csg_infra_runtime_t *rt, uint16_t port, const char *csrf_token);
bool csg_infra_ls_mint_bootstrap_token(csg_infra_runtime_t *rt, const char *seed);
void csg_infra_ls_stop(csg_infra_runtime_t *rt, bool intentional);
int csg_infra_ls_extract_open_url(const char *line, char *out, size_t out_cap);

/* hostBridgeServer.js */
bool csg_infra_host_bridge_start(csg_infra_runtime_t *rt, uint16_t port, const char *token);
bool csg_infra_host_bridge_is_loopback(const char *remote_addr);
bool csg_infra_host_bridge_authorize(const csg_infra_runtime_t *rt,
                                     const char *remote_addr,
                                     const char *bearer_token);

#ifdef __cplusplus
}
#endif

#endif
