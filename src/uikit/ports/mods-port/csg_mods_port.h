#ifndef CSG_MODS_PORT_H
#define CSG_MODS_PORT_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * 1:1 C11 port of the 15 KNOWN_MODS, ASAR hook call sites, stock vs mod gate
 * semantics, stock auth/model restoration, seasonal parity anchors, and
 * clearly separated Kali / security tooling (OURS / DESIGN) surfaces.
 *
 * Reference authorities:
 *   - parity/reverse/asar/dist/customPatches.js
 *       L58-L75   KNOWN_MODS (15 entries)
 *       L97-L124  getPatchesGate / isPatchesDisabled / resetPatchesGateForTests
 *       L132-L185 stripPersonaCustomModels / scrubStockModelState / restoreStockAuthOnce
 *       L852-L899 buildOnboardingSuppressionPatch / syncOnboardingStorageToStore
 *       L1204-L1816 registerIpcHandlers (agy-account:*, agy-sync:*, agy-multimonitor:*)
 *       L1817-L1903 attachMainPatches
 *       L2085-L2127 extractSafeHubPath / recordLocalHubUrl / getLastLocalHubPath
 *       L2988-L3048 DEFAULT_LS_GOMEMLIMIT / DEFAULT_LS_GOGC / applyLanguageServerGoEnv /
 *                   prepareLanguageServerSpawn
 *       L3099-L3325 isPatchableHubUrl / applyLivePatch / ensureWatcher
 *       L3326-L3446 attachHubPatches
 *   - parity/reverse/asar/dist/main.js (L434, L610, L820-L823)
 *   - parity/reverse/asar/dist/languageServer.js (L253, L324)
 *   - parity/reverse/asar/dist/utils.js (L1386, L1406)
 *   - parity/reverse/asar/dist/remote/hostStores.js (L77, L172)
 *   - parity/reverse/asar/dist/remote/remoteManager.js (L823, L828, L1030, L1166, L1527)
 *   - parity/reverse/bundles/main.js (L14542 seasonal row, L20711-L20767 holiday anchors)
 *   - parity/dom/controls.json (idx 71 Holiday gift 70x54@656,818; idx 72 Hide hat 20x20@1382,858)
 *
 * Zero heap allocation, zero idle timers, strict C11.
 */

#define CSG_MP_SURFACE_ID          11u
#define CSG_MP_EVENT_BASE          2200u
#define CSG_MP_EVENT_MAX           2299u
#define CSG_MP_MOD_COUNT           15u
#define CSG_MP_ASAR_HOOK_COUNT     12u
#define CSG_MP_SEASONAL_COUNT      14u
#define CSG_MP_KALI_COUNT           4u
#define CSG_MP_DEFAULT_GOMEMLIMIT  "12GiB"
#define CSG_MP_DEFAULT_GOGC        "50"

/* Exact bitmask of DEFAULT_MODS from live.js:L19190-L19206 (all true except modelFallback) */
#define CSG_MP_DEFAULT_MODS_MASK   ((1u << CSG_MP_MOD_COUNT) - 1u - (1u << CSG_MP_MOD_MODEL_FALLBACK))

typedef enum csg_mp_mod_id {
	CSG_MP_MOD_ACCOUNT_SWITCHER            = 0,
	CSG_MP_MOD_NEON_MODEL_LOCK             = 1,
	CSG_MP_MOD_DARCY_IDENTITY              = 2,
	CSG_MP_MOD_CUSTOM_THEME                = 3,
	CSG_MP_MOD_SNOW_EFFECT                 = 4,
	CSG_MP_MOD_ONBOARDING_BYPASS           = 5,
	CSG_MP_MOD_INSTANT_SETTINGS            = 6,
	CSG_MP_MOD_MULTI_MONITOR               = 7,
	CSG_MP_MOD_BROWSER_TAB_BAR             = 8,
	CSG_MP_MOD_TAB_AUTOCOMPLETE            = 9,
	CSG_MP_MOD_PERSONA_MOD                 = 10,
	CSG_MP_MOD_MODEL_FALLBACK              = 11,
	CSG_MP_MOD_ORCHESTRATOR_QUOTA_FALLBACK = 12,
	CSG_MP_MOD_TOKENMAXXING                = 13,
	CSG_MP_MOD_VOICE_AGENT                 = 14
} csg_mp_mod_id_t;

typedef enum csg_mp_gate_reason {
	CSG_MP_GATE_ENABLED = 0,
	CSG_MP_GATE_DISABLED_ENV = 1,
	CSG_MP_GATE_DISABLED_CONFIG_FLAG = 2,
	CSG_MP_GATE_DISABLED_ALL_MODS_OFF = 3
} csg_mp_gate_reason_t;

typedef struct csg_mp_mod_desc {
	csg_mp_mod_id_t id;
	const char     *key;
	const char     *title;
	const char     *description;
	uint32_t        custom_patches_line;
	uint32_t        live_js_line;
	const char     *patch_target;
	const char     *stock_symbol_override;
	const char     *ipc_or_endpoint;
	bool            default_enabled;
	bool            requires_restart;
} csg_mp_mod_desc_t;

typedef struct csg_mp_asar_hook_site {
	const char *asar_file;
	uint32_t    line;
	const char *hook_marker;
	const char *exported_symbol;
	const char *stock_context;
} csg_mp_asar_hook_site_t;

typedef struct csg_mp_seasonal_anchor {
	const char *test_id;
	const char *ref_file;
	uint32_t    ref_line;
	float       x;
	float       y;
	float       w;
	float       h;
	const char *behavior;
} csg_mp_seasonal_anchor_t;

typedef struct csg_mp_kali_surface {
	const char *checklist_id;
	const char *title;
	const char *origin_tag; /* Always "OURS (DESIGN)" - never stock */
	const char *artifact;
	const char *summary;
	bool        is_stock;   /* Always false */
} csg_mp_kali_surface_t;

typedef struct csg_mp_gate_input {
	const char *env_agy_patches_disabled; /* NULL, "", "0", or "1" */
	bool        has_config;
	bool        patches_enabled;          /* false when config.patchesEnabled === false */
	bool        has_mods_object;
	uint32_t    explicit_false_mask;      /* bit i = 1 iff cfg.mods[KNOWN_MODS[i]] === false */
} csg_mp_gate_input_t;

typedef struct csg_mp_gate_result {
	bool                 disabled;
	csg_mp_gate_reason_t reason_code;
	const char          *reason;
} csg_mp_gate_result_t;

typedef struct csg_mp_stock_restore_state {
	bool     restored;
	bool     pbtxt_scrubbed;
	bool     session_token_restored;
	uint32_t call_count;
} csg_mp_stock_restore_state_t;

typedef struct csg_mp_go_env {
	char gomemlimit[64];
	char gogc[32];
} csg_mp_go_env_t;

typedef struct csg_mp_onboarding_patch {
	const char *welcome_modal_seen;
	const char *cloud_resource_disclosure_seen;
	const char *workflows_deprecation_dismissed;
	const char *ide_install_wizard_shown;
	const char *last_login_is_gcp_tos;
	const char *run_in_background;       /* NULL if already set in store */
	const char *last_login_username;     /* NULL if active_email empty */
} csg_mp_onboarding_patch_t;

/* Node IDs (1..30) and Event IDs (2200..2211, reserved 2200-2299 for surface 11) mirrored 1:1 in web/ui/ports/mods-port/mods_port.js */
enum {
	CSG_MP_NODE_ROOT            = 1,
	CSG_MP_NODE_HEADER          = 2,
	CSG_MP_NODE_TITLE           = 3,
	CSG_MP_NODE_GATE_BADGE      = 4,
	CSG_MP_NODE_GATE_TOGGLE_BTN = 5,
	CSG_MP_NODE_RESET_STOCK_BTN = 6,
	CSG_MP_NODE_TABS            = 7,
	CSG_MP_NODE_TAB_MODS        = 8,
	CSG_MP_NODE_TAB_HOOKS       = 9,
	CSG_MP_NODE_TAB_SEASONAL    = 10,
	CSG_MP_NODE_TAB_KALI        = 11,
	CSG_MP_NODE_MODS_LIST       = 12,
	CSG_MP_NODE_HOOKS_TABLE     = 13,
	CSG_MP_NODE_SEASONAL_ROW    = 14,
	CSG_MP_NODE_HOLIDAY_HAT_BTN = 15,
	CSG_MP_NODE_HOLIDAY_CLOSE   = 16,
	CSG_MP_NODE_HOLIDAY_WRAPPER = 17,
	CSG_MP_NODE_HOLIDAY_CARD    = 18,
	CSG_MP_NODE_HOLIDAY_TITLE   = 19,
	CSG_MP_NODE_HOLIDAY_SUB     = 20,
	CSG_MP_NODE_HOLIDAY_CELEB   = 21,
	CSG_MP_NODE_HOLIDAY_BLOG    = 22,
	CSG_MP_NODE_HOLIDAY_BURST   = 23,
	CSG_MP_NODE_HOLIDAY_SNOW    = 24,
	CSG_MP_NODE_HOLIDAY_RIDGE   = 25,
	CSG_MP_NODE_HOLIDAY_FROST   = 26,
	CSG_MP_NODE_KALI_SECTION    = 27,
	CSG_MP_NODE_KALI_BADGE      = 28,
	CSG_MP_NODE_KALI_SCOPE_BTN  = 29,
	CSG_MP_NODE_STOCK_RESTORE   = 30
};

enum {
	CSG_MP_EV_TOGGLE_GATE       = 2200,
	CSG_MP_EV_TOGGLE_MOD        = 2201,
	CSG_MP_EV_RESET_TO_STOCK    = 2202,
	CSG_MP_EV_RESTORE_AUTH      = 2203,
	CSG_MP_EV_TAB_MODS          = 2204,
	CSG_MP_EV_TAB_HOOKS         = 2205,
	CSG_MP_EV_TAB_SEASONAL      = 2206,
	CSG_MP_EV_TAB_KALI          = 2207,
	CSG_MP_EV_SEASONAL_TOGGLE   = 2208,
	CSG_MP_EV_HOLIDAY_GIFT      = 2209,
	CSG_MP_EV_HOLIDAY_HIDE      = 2210,
	CSG_MP_EV_KALI_VERIFY_SCOPE = 2211
};

typedef struct csg_mp_runtime {
	bool                         patches_enabled;
	uint32_t                     mods_mask; /* bit i = 1 means mod i enabled */
	csg_mp_stock_restore_state_t stock_restore;
	bool                         seasonal_touches_enabled; /* default true per EKc */
	bool                         holiday_hat_dismissed;
	bool                         holiday_frost_dismissed;
	uint8_t                      active_tab; /* 0=mods, 1=hooks, 2=seasonal, 3=kali */
	bool                         kali_scope_verified;
	uint32_t                     reset_count;
} csg_mp_runtime_t;

/* Static-const descriptors & VDOM surface */
const csg_uikit_surface_t       *csg_mods_port_surface(void);
const csg_mp_mod_desc_t         *csg_mods_port_known_mods(size_t *out_count);
const csg_mp_mod_desc_t         *csg_mods_port_find_mod(const char *key);
const csg_mp_asar_hook_site_t   *csg_mods_port_asar_hooks(size_t *out_count);
const csg_mp_seasonal_anchor_t  *csg_mods_port_seasonal_anchors(size_t *out_count);
const csg_mp_kali_surface_t     *csg_mods_port_kali_surfaces(size_t *out_count);

/* Exact getPatchesGate / isPatchesDisabled / resetPatchesGateForTests port */
csg_mp_gate_result_t csg_mods_gate_eval(const csg_mp_gate_input_t *in);
csg_mp_gate_result_t csg_mods_gate_get(const csg_mp_gate_input_t *in);
bool                 csg_mods_is_patches_disabled(const csg_mp_gate_input_t *in);
void                 csg_mods_gate_reset(void);

/*
 * Exact stripPersonaCustomModels(pbtxt) port (customPatches.js:L132-L156).
 * Returns true if a persona/minimax custom_models_config block was stripped and
 * writes the resulting NUL-terminated text into out_buf (sets *out_len).
 * Returns false (unchanged, matching JS null) if no matching block exists or
 * braces are unbalanced or out_buf is too small.
 */
bool csg_mods_strip_persona_custom_models(
	const char *pbtxt,
	char       *out_buf,
	size_t      out_cap,
	size_t     *out_len
);

/*
 * Exact restoreStockAuthOnce() port (customPatches.js:L174-L185).
 * Idempotent: executes scrub + session restore callback at most once until
 * state is reset.
 */
typedef bool (*csg_mp_restore_token_fn)(void *ctx);

bool csg_mods_restore_stock_auth_once(
	csg_mp_stock_restore_state_t *st,
	const char                   *pbtxt_in,
	char                         *pbtxt_out,
	size_t                        pbtxt_cap,
	size_t                       *pbtxt_out_len,
	csg_mp_restore_token_fn       restore_token_cb,
	void                         *cb_ctx
);

/* Exact applyLanguageServerGoEnv() port (customPatches.js:L2998-L3016) */
void csg_mods_apply_ls_go_env(
	csg_mp_go_env_t *env_io,
	const char      *fallback_gomemlimit,
	const char      *fallback_gogc
);

/* Exact buildOnboardingSuppressionPatch() port (customPatches.js:L852-L888) */
void csg_mods_build_onboarding_patch(
	csg_mp_onboarding_patch_t *out,
	const char                *active_email,
	bool                       existing_is_gcp_tos_true,
	bool                       existing_has_run_in_bg
);

/* Exact extractSafeHubPath() and isPatchableHubUrl() ports (L2085, L3099) */
bool csg_mods_extract_safe_hub_path(const char *raw_url, char *out_buf, size_t out_cap);
bool csg_mods_is_patchable_hub_url(const char *raw_url);

/* Stock seasonal date window (main.js:L14542 zKc / AKc / DKc) */
bool csg_mods_seasonal_date_active(int year, int month_zero_based, int day);
bool csg_mods_seasonal_feature_active(bool feature_enabled, bool ignore_date, int year, int month_zero_based, int day);
bool csg_mods_decode_seasonal_touches(const char *stored_val);

/* Fail-closed Kali scope validator (OURS / DESIGN, kali-security-0002) */
bool csg_mods_kali_scope_validate(const char *target_host, const char *authorized_scope);

/* Runtime state machine (zero heap allocation, zero idle timers) */
void csg_mods_runtime_init(csg_mp_runtime_t *rt);
bool csg_mods_runtime_is_mod_enabled(const csg_mp_runtime_t *rt, csg_mp_mod_id_t id);
bool csg_mods_runtime_set_mod(csg_mp_runtime_t *rt, csg_mp_mod_id_t id, bool enabled);
bool csg_mods_runtime_is_stock_mode(const csg_mp_runtime_t *rt, const char *env_flag);
void csg_mods_runtime_reset_to_stock(csg_mp_runtime_t *rt);
bool csg_mods_runtime_handle_event(csg_mp_runtime_t *rt, uint16_t event_id, uint8_t arg);

#ifdef __cplusplus
}
#endif

#endif /* CSG_MODS_PORT_H */
