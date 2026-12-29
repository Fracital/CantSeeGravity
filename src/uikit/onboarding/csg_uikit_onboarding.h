#ifndef CSG_UIKIT_ONBOARDING_H
#define CSG_UIKIT_ONBOARDING_H

#include "accounts/csg_accounts.h"
#include "accounts/csg_usage_ui.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor + zero-alloc runtime contract for Darkmatter
 * Onboarding, Account Setup, Auto-Updater, Provisioning Splash, Zero-Telemetry
 * Defaults, Provider Capabilities, and Usage/Banked-Reset surfaces.
 *
 * Covers all 42 checklist rows updater-onboarding-0001..0042 in
 * docs/checklist/feature_parity.json:
 *   - 0001..0008: 8 preference keys (agy.onboarding*, jetski.onboarding*)
 *   - 0009..0014, 0041: window.electronUpdater + 5 updater:* IPC channels + state machine
 *   - 0015..0038: 24 stock data-testid UI anchors (onboarding, telemetry, update confirm modal)
 *   - 0039..0040: 2 AnalyticsService RPC endpoints (RecordCommandUsage, RecordCortexTrajectory)
 *   - 0042: First-run WSL provisioning splash (380x150, parity/reverse/asar/dist/provisionSplash.js)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

typedef enum {
	CSG_ONB_PROVENANCE_CAPTURED = 0,
	CSG_ONB_PROVENANCE_DESIGN   = 1
} csg_onb_provenance_t;

/* Data-driven onboarding step entry matching main.js step IDs (2, 1, 9, 7, 8, 10, 4) */
typedef struct csg_onboarding_step {
	uint8_t              step_id;
	const char          *key;
	const char          *label;
	const char          *title;
	const char          *subtitle;
	const char          *test_id;
	csg_onb_provenance_t provenance;
	const char          *artifact;
	float                x;
	float                y;
	float                w;
	float                h;
} csg_onboarding_step_t;

/* 8 onboarding preference keys (updater-onboarding-0001..0008) */
typedef enum {
	CSG_ONB_PREF_AGY_ONBOARDING                = 0,
	CSG_ONB_PREF_LAST_LOGIN_IS_GCP_TOS         = 1,
	CSG_ONB_PREF_LAST_LOGIN_STRATEGY           = 2,
	CSG_ONB_PREF_LAST_LOGIN_USERNAME           = 3,
	CSG_ONB_PREF_LAST_WIF_PROVIDER             = 4,
	CSG_ONB_PREF_WELCOME_MODAL_SEEN            = 5,
	CSG_ONB_PREF_JETSKI_ONBOARDING             = 6,
	CSG_ONB_PREF_CLOUD_RESOURCE_DISCLOSURE     = 7,
	CSG_ONB_PREF_COUNT                         = 8
} csg_onb_pref_id_t;

typedef struct csg_onb_pref_spec {
	csg_onb_pref_id_t id;
	const char       *key;
	const char       *default_val;
	const char       *source_loc;
} csg_onb_pref_spec_t;

typedef struct csg_onb_prefs {
	char values[CSG_ONB_PREF_COUNT][128];
} csg_onb_prefs_t;

/* Electron auto-updater state machine (updater-onboarding-0009..0014, 0041) */
typedef enum {
	CSG_UPDATER_IDLE                   = 0,
	CSG_UPDATER_CHECKING               = 1,
	CSG_UPDATER_AVAILABLE_FOR_DOWNLOAD = 2,
	CSG_UPDATER_DOWNLOADING            = 3,
	CSG_UPDATER_READY                  = 4,
	CSG_UPDATER_ERROR                  = 5
} csg_updater_state_t;

typedef struct csg_updater_ipc_spec {
	const char *channel;
	const char *js_method;
	const char *direction;
} csg_updater_ipc_spec_t;

typedef struct csg_updater_machine {
	csg_updater_state_t state;
	bool                auto_check_enabled;
	bool                is_manual_check;
	bool                installing;
	char                current_version[48];
	char                available_version[48];
	uint32_t            state_change_seq;
} csg_updater_machine_t;

/* AnalyticsService RPC descriptor (updater-onboarding-0039..0040) */
typedef struct csg_analytics_rpc_spec {
	const char *rpc_path;
	const char *service_name;
	const char *method_name;
} csg_analytics_rpc_spec_t;

/* Provisioning splash state (updater-onboarding-0042, dist/provisionSplash.js) */
typedef struct csg_provision_splash {
	bool     visible;
	bool     dark_theme;
	uint16_t width;
	uint16_t height;
	char     distro[64];
	char     status[128];
} csg_provision_splash_t;

/* Node IDs (1..57) forming the onboarding/account/updater/telemetry/splash VDOM tree */
enum {
	CSG_ONB_NODE_ROOT                  = 1,
	CSG_ONB_NODE_SHELL                 = 2,
	/* Step 2: Welcome & Account Sign-In */
	CSG_ONB_NODE_ENTRANCE_TITLE        = 3,
	CSG_ONB_NODE_ENTRANCE_SUBTITLE     = 4,
	CSG_ONB_NODE_AUTH_PANEL            = 5,
	CSG_ONB_NODE_BTN_GOOGLE_SIGNIN     = 6,
	CSG_ONB_NODE_BTN_SSO_TOGGLE        = 7,
	CSG_ONB_NODE_INPUT_SSO_URL         = 8,
	CSG_ONB_NODE_BTN_SSO_SUBMIT        = 9,
	CSG_ONB_NODE_BTN_COPY_SIGNIN_LINK  = 10,
	/* Step 9: Interface Layout (CAPTURED, 08_settings_modal.json) */
	CSG_ONB_NODE_LAYOUT_GROUP          = 11,
	CSG_ONB_NODE_LAYOUT_KNOWLEDGE      = 12,
	CSG_ONB_NODE_LAYOUT_KNOWLEDGE_LBL  = 13,
	CSG_ONB_NODE_LAYOUT_KNOWLEDGE_DESC = 14,
	CSG_ONB_NODE_LAYOUT_SWE            = 15,
	CSG_ONB_NODE_LAYOUT_SWE_LBL        = 16,
	CSG_ONB_NODE_LAYOUT_SWE_DESC       = 17,
	/* Step 7: Terms & Telemetry Opt-In */
	CSG_ONB_NODE_TERMS_BODY            = 18,
	CSG_ONB_NODE_TELEMETRY_ROW         = 19,
	CSG_ONB_NODE_TELEMETRY_SWITCH      = 20,
	CSG_ONB_NODE_MARKETING_ROW         = 21,
	CSG_ONB_NODE_MARKETING_SWITCH      = 22,
	/* Holiday Reset Gift Banner (CAPTURED, parity/dom/geometry.json[803..816]) */
	CSG_ONB_NODE_HOLIDAY_REGION        = 23,
	CSG_ONB_NODE_HOLIDAY_CARD          = 24,
	CSG_ONB_NODE_HOLIDAY_TITLE         = 25,
	CSG_ONB_NODE_HOLIDAY_SUBTITLE      = 26,
	CSG_ONB_NODE_HOLIDAY_DISMISS       = 27,
	CSG_ONB_NODE_HOLIDAY_GOT_IT        = 28,
	/* Usage & Account Surface (CAPTURED triggers) */
	CSG_ONB_NODE_ACCOUNT_CARD          = 29,
	CSG_ONB_NODE_ACCOUNT_NAME          = 30,
	CSG_ONB_NODE_ACCOUNT_EMAIL         = 31,
	CSG_ONB_NODE_USAGE_MENU_TRIGGER    = 32,
	CSG_ONB_NODE_USAGE_REFRESH_BTN     = 33,
	CSG_ONB_NODE_BANKED_RESETS_CARD    = 34,
	/* Update Nudge & Changelog */
	CSG_ONB_NODE_UPDATE_NUDGE_BTN      = 35,
	CSG_ONB_NODE_CHANGELOG_LINK        = 36,
	CSG_ONB_NODE_COMPLETE_BTN          = 37,
	/* Wave 8 stock onboarding/telemetry/update/splash anchors (0015..0038, 0042) */
	CSG_ONB_NODE_BRAND_SHELL           = 38,
	CSG_ONB_NODE_BRAND_GLOW            = 39,
	CSG_ONB_NODE_LOGO                  = 40,
	CSG_ONB_NODE_LOGO_CAPTION          = 41,
	CSG_ONB_NODE_LAST_USED_BADGE       = 42,
	CSG_ONB_NODE_OTHER_OPTIONS_TOGGLE  = 43,
	CSG_ONB_NODE_SWITCH_AUTH_CODE      = 44,
	CSG_ONB_NODE_AUTH_CODE_PANEL       = 45,
	CSG_ONB_NODE_AUTH_CODE_INPUT       = 46,
	CSG_ONB_NODE_AUTH_CODE_ERROR       = 47,
	CSG_ONB_NODE_AUTH_CODE_SUBMIT      = 48,
	CSG_ONB_NODE_CANCEL_SIGN_IN        = 49,
	CSG_ONB_NODE_BACK                  = 50,
	CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR  = 51,
	CSG_ONB_NODE_TELEMETRY_SW_ANCHOR   = 52,
	CSG_ONB_NODE_TELEMETRY_TOOLTIP     = 53,
	CSG_ONB_NODE_UPDATE_MODAL_CANCEL   = 54,
	CSG_ONB_NODE_UPDATE_MODAL_CONFIRM  = 55,
	CSG_ONB_NODE_PROVISION_SPLASH      = 56,
	CSG_ONB_NODE_PROVISION_STATUS      = 57
};

/* Event handler IDs (1401..1426 reserved for onboarding/updater/telemetry/usage) */
enum {
	CSG_ONB_EV_GOOGLE_SIGNIN           = 1401,
	CSG_ONB_EV_TOGGLE_SSO              = 1402,
	CSG_ONB_EV_SSO_URL_INPUT           = 1403,
	CSG_ONB_EV_SSO_SUBMIT              = 1404,
	CSG_ONB_EV_COPY_SIGNIN_LINK        = 1405,
	CSG_ONB_EV_SELECT_LAYOUT_KNOWLEDGE = 1406,
	CSG_ONB_EV_SELECT_LAYOUT_SWE       = 1407,
	CSG_ONB_EV_TOGGLE_TELEMETRY        = 1408,
	CSG_ONB_EV_TOGGLE_MARKETING        = 1409,
	CSG_ONB_EV_COMPLETE_TO_HOME        = 1410,
	CSG_ONB_EV_DISMISS_HOLIDAY         = 1411,
	CSG_ONB_EV_CLAIM_BANKED_RESET      = 1412,
	CSG_ONB_EV_SWITCH_PRIMARY_ACCOUNT  = 1413,
	CSG_ONB_EV_OPEN_VIEW_USAGE         = 1414,
	CSG_ONB_EV_REFRESH_PLAN_QUOTA      = 1415,
	CSG_ONB_EV_TRIGGER_UPDATE          = 1416,
	CSG_ONB_EV_OPEN_CHANGELOG          = 1417,
	CSG_ONB_EV_OTHER_OPTIONS_TOGGLE    = 1418,
	CSG_ONB_EV_SWITCH_AUTH_CODE        = 1419,
	CSG_ONB_EV_AUTH_CODE_INPUT         = 1420,
	CSG_ONB_EV_AUTH_CODE_SUBMIT        = 1421,
	CSG_ONB_EV_CANCEL_SIGN_IN          = 1422,
	CSG_ONB_EV_BACK                    = 1423,
	CSG_ONB_EV_TELEMETRY_SWITCH_ANCHOR = 1424,
	CSG_ONB_EV_UPDATE_CONFIRM_CANCEL   = 1425,
	CSG_ONB_EV_UPDATE_CONFIRM_APPLY    = 1426
};

#define CSG_ONB_EVMASK_CLICK (1u << 1)
#define CSG_ONB_EVMASK_INPUT (1u << 2)

/* Darkmatter onboarding provider capability flags */
#define CSG_ONB_CAP_PUTER            (1u << 0)
#define CSG_ONB_CAP_WEB_OAUTH        (1u << 1)
#define CSG_ONB_CAP_DESKTOP_REQUIRED (1u << 2)
#define CSG_ONB_CAP_API_KEY          (1u << 3)
#define CSG_ONB_CAP_GUEST            (1u << 4)
#define CSG_ONB_CAP_QR_SCAN          (1u << 5)

/* Static-const provider capability descriptor (zero heap allocation) */
typedef struct csg_onb_provider_spec {
	const char *id;
	const char *label;
	const char *subtitle;
	const char *badge;
	uint32_t    capabilities;
	bool        requires_desktop;
	bool        web_ready;
} csg_onb_provider_spec_t;

/* Default profile, theme, and install metadata for Darkmatter onboarding */
typedef struct csg_onb_defaults {
	const char *display_name;
	const char *avatar_url;
	const char *logo_url;
	const char *theme_id;
	const char *theme_label;
	const char *wallpaper_id;
	const char *bg_hex;
	const char *accent_hex;
	const char *install_cmd;
	const char *releases_url;
	bool        festive_december_default;
} csg_onb_defaults_t;

/* Static-const surface and lookup accessors */
const csg_uikit_surface_t      *csg_uikit_onboarding_surface(void);
const csg_uikit_node_t         *csg_uikit_onboarding_find_node(uint16_t id);
const char                     *csg_uikit_onboarding_find_token(const char *css_var);
const csg_onboarding_step_t    *csg_uikit_onboarding_steps(size_t *out_count);
const csg_onb_pref_spec_t      *csg_uikit_onboarding_pref_specs(size_t *out_count);
const csg_updater_ipc_spec_t   *csg_uikit_onboarding_updater_ipc_specs(size_t *out_count);
const csg_analytics_rpc_spec_t *csg_uikit_onboarding_analytics_rpcs(size_t *out_count);
const char                     *csg_uikit_onboarding_changelog_url(void);

/* Provider capability and profile/theme default accessors (zero malloc) */
const csg_onb_provider_spec_t  *csg_uikit_onboarding_providers(size_t *out_count);
const csg_onb_provider_spec_t  *csg_uikit_onboarding_find_provider(const char *id);
const csg_onb_defaults_t       *csg_uikit_onboarding_defaults(void);
bool csg_uikit_onboarding_provider_is_available(
	const csg_onb_provider_spec_t *provider,
	bool is_desktop
);

/* Zero-alloc onboarding preference store (updater-onboarding-0001..0008) */
void        csg_onb_prefs_init(csg_onb_prefs_t *prefs);
bool        csg_onb_prefs_set(csg_onb_prefs_t *prefs, const char *key, const char *value);
const char *csg_onb_prefs_get(const csg_onb_prefs_t *prefs, const char *key);

/* Zero-alloc auto-updater state machine (updater-onboarding-0009..0014, 0041) */
void        csg_updater_init(csg_updater_machine_t *u, const char *current_version);
const char *csg_updater_state_name(csg_updater_state_t state);
const char *csg_updater_menu_label(csg_updater_state_t state);
bool        csg_updater_check_for_updates(csg_updater_machine_t *u, bool manual, const char *available_version);
bool        csg_updater_apply(csg_updater_machine_t *u);
bool        csg_updater_quit_and_install(csg_updater_machine_t *u);

/* Zero-alloc AnalyticsService JSON payload encoders (updater-onboarding-0039..0040) */
size_t csg_analytics_encode_command_usage(
	const char *command_name,
	uint32_t count,
	char *out_buf,
	size_t out_cap
);

size_t csg_analytics_encode_cortex_trajectory(
	const char *trajectory_id,
	uint32_t step_count,
	bool completed,
	char *out_buf,
	size_t out_cap
);

/* Zero-alloc WSL provisioning splash controller (updater-onboarding-0042) */
void   csg_provision_splash_init(csg_provision_splash_t *s, const char *distro, bool dark_theme);
void   csg_provision_splash_set_status(csg_provision_splash_t *s, const char *status);
void   csg_provision_splash_close(csg_provision_splash_t *s);
size_t csg_provision_splash_render_html(const csg_provision_splash_t *s, char *out_buf, size_t out_cap);

/* Zero-alloc bindings to @infra src/accounts/ (csg_accounts.h & csg_usage_ui.h) */
size_t csg_uikit_onboarding_render_usage_html(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

size_t csg_uikit_onboarding_render_usage_json(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

bool csg_uikit_onboarding_switch_primary_account(
	csg_account_store_t *store,
	const char *account_id
);

const csg_account_t *csg_uikit_onboarding_active_ide_account(
	const csg_account_store_t *store
);

bool csg_uikit_onboarding_claim_banked_reset(
	csg_account_store_t *store,
	const char *account_id,
	const char *model_id,
	int64_t now_sec
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_ONBOARDING_H */
