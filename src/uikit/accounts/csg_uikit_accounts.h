#ifndef CSG_UIKIT_ACCOUNTS_H
#define CSG_UIKIT_ACCOUNTS_H

#include "accounts/csg_accounts.h"
#include "accounts/csg_usage_ui.h"
#include "providers/csg_oauth.h"
#include "providers/csg_provider.h"
#include "uikit/brand/csg_uikit_brand.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter Account Switching,
 * Primary Account, Multi-Provider Sign-In, Quota/Reset, BeyondCorp PAC,
 * and WebAuthn/caBLEv2 surfaces.
 *
 * Grounded in:
 *   - parity/dom/geometry.json (viewport 1829x983, Settings btn 8,943 240x32)
 *   - parity/dom/menus/diffs/08_settings_modal.json (dialog 403,98 1024x786;
 *     close 1382,115 28x28; profile footer 412,828 208x48; name 456,834 156x20;
 *     email 456,854 156x16; Usage nav 442,401 170x20; header 715,123 624x28)
 *   - parity/css/custom_properties.json (exact dark-mode CSS tokens)
 *   - parity/reverse/bundles/main.js (vKc Account screen L14526-14545,
 *     $Gc settings-nav-item-Account L14302, settings-account-refresh-button L14535)
 *   - parity/reverse/asar/dist/preload.js (window.agyAccountBridge L2384-2416)
 *   - parity/reverse/asar/dist/beyondcorpPac.js (BEYONDCORP_EXTENSION_IDS,
 *     beyondcorp_bundled.pac.js)
 *   - parity/reverse/asar/dist/webauthn.js & cablev2.js (caBLEv2 FIDO:/ QR)
 *   - web/ui/settings/captures/pane_usage.png (Usage & multi-account quota rings)
 *   - src/accounts/csg_accounts.h (@infra primary vs rotation model)
 *   - src/providers/csg_provider.h & csg_oauth.h (@oauth provider specs)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

/* Captured viewport and modal geometry constants */
#define CSG_ACCT_VIEWPORT_W          1829.0f
#define CSG_ACCT_VIEWPORT_H          983.0f
#define CSG_ACCT_SETTINGS_BTN_X      8.0f
#define CSG_ACCT_SETTINGS_BTN_Y      943.0f
#define CSG_ACCT_SETTINGS_BTN_W      240.0f
#define CSG_ACCT_SETTINGS_BTN_H      32.0f
#define CSG_ACCT_DIALOG_X            403.0f
#define CSG_ACCT_DIALOG_Y            98.0f
#define CSG_ACCT_DIALOG_W            1024.0f
#define CSG_ACCT_DIALOG_H            786.0f
#define CSG_ACCT_CLOSE_X             1382.0f
#define CSG_ACCT_CLOSE_Y             115.0f
#define CSG_ACCT_CLOSE_W             28.0f
#define CSG_ACCT_CLOSE_H             28.0f
#define CSG_ACCT_PROFILE_BTN_X       412.0f
#define CSG_ACCT_PROFILE_BTN_Y       828.0f
#define CSG_ACCT_PROFILE_BTN_W       208.0f
#define CSG_ACCT_PROFILE_BTN_H       48.0f
#define CSG_ACCT_PROFILE_NAME_X      456.0f
#define CSG_ACCT_PROFILE_NAME_Y      834.0f
#define CSG_ACCT_PROFILE_NAME_W      156.0f
#define CSG_ACCT_PROFILE_NAME_H      20.0f
#define CSG_ACCT_PROFILE_EMAIL_X     456.0f
#define CSG_ACCT_PROFILE_EMAIL_Y     854.0f
#define CSG_ACCT_PROFILE_EMAIL_W     156.0f
#define CSG_ACCT_PROFILE_EMAIL_H     16.0f
#define CSG_ACCT_HEADER_X            715.0f
#define CSG_ACCT_HEADER_Y            123.0f
#define CSG_ACCT_HEADER_W            624.0f
#define CSG_ACCT_HEADER_H            28.0f
#define CSG_ACCT_SUBTITLE_X          715.0f
#define CSG_ACCT_SUBTITLE_Y          155.0f
#define CSG_ACCT_SUBTITLE_W          624.0f
#define CSG_ACCT_SUBTITLE_H          20.0f
#define CSG_ACCT_NAV_USAGE_X         411.5f
#define CSG_ACCT_NAV_USAGE_Y         214.44f
#define CSG_ACCT_NAV_USAGE_W         207.0f
#define CSG_ACCT_NAV_USAGE_H         28.0f

/* Event bitmask helpers matching csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_ACCT_EVMASK_CLICK        (1u << 1)
#define CSG_ACCT_EVMASK_INPUT        (1u << 2)
#define CSG_ACCT_EVMASK_SUBMIT       (1u << 3)
#define CSG_ACCT_EVMASK_KEYDOWN      (1u << 4)

/* Static-const node IDs (1..58, well within CSG_VDOM_MAX_NODES=128) */
enum {
	CSG_ACCT_NODE_ROOT                  = 1,
	CSG_ACCT_NODE_SCRIM                 = 2,
	CSG_ACCT_NODE_DIALOG                = 3,
	CSG_ACCT_NODE_BTN_CLOSE             = 4,

	/* Left modal navigation sidebar (CAPTURED: 08_settings_modal.json) */
	CSG_ACCT_NODE_SIDEBAR               = 5,
	CSG_ACCT_NODE_SEARCH_INPUT          = 6,
	CSG_ACCT_NODE_NAV_USAGE             = 7,
	CSG_ACCT_NODE_NAV_ACCOUNT           = 8,
	CSG_ACCT_NODE_NAV_PROVIDERS         = 9,
	CSG_ACCT_NODE_NAV_SECURITY          = 10,
	CSG_ACCT_NODE_PROFILE_BTN           = 11,
	CSG_ACCT_NODE_PROFILE_AVATAR        = 12,
	CSG_ACCT_NODE_PROFILE_NAME          = 13,
	CSG_ACCT_NODE_PROFILE_EMAIL         = 14,

	/* Right content pane header (CAPTURED: 08_settings_modal.json & main.js L14535) */
	CSG_ACCT_NODE_CONTENT               = 15,
	CSG_ACCT_NODE_HEADER                = 16,
	CSG_ACCT_NODE_TITLE                 = 17,
	CSG_ACCT_NODE_REFRESH_BTN           = 18,
	CSG_ACCT_NODE_SUBTITLE              = 19,

	/* Primary Antigravity Account & Plan card (CAPTURED: main.js vKc L14536-14544) */
	CSG_ACCT_NODE_PRIMARY_SECTION       = 20,
	CSG_ACCT_NODE_PRIMARY_PLAN_ROW      = 21,
	CSG_ACCT_NODE_PRIMARY_ROLE_BADGE    = 22,
	CSG_ACCT_NODE_PRIMARY_EMAIL_ROW     = 23,
	CSG_ACCT_NODE_PRIMARY_SIGNOUT_BTN   = 24,
	CSG_ACCT_NODE_REFERRAL_ROW          = 25,
	CSG_ACCT_NODE_REFERRAL_BTN          = 26,

	/* Account Switcher & Multi-Account Pool (DESIGN + @infra csg_accounts) */
	CSG_ACCT_NODE_SWITCHER_SECTION      = 27,
	CSG_ACCT_NODE_AUTO_SWITCH_ROW       = 28,
	CSG_ACCT_NODE_AUTO_SWITCH_TOGGLE    = 29,
	CSG_ACCT_NODE_POOL_LIST             = 30,
	CSG_ACCT_NODE_POOL_ROW_PRIMARY      = 31,
	CSG_ACCT_NODE_POOL_ROW_ROTATION     = 32,
	CSG_ACCT_NODE_BTN_SET_PRIMARY       = 33,
	CSG_ACCT_NODE_BTN_CLAIM_RESET       = 34,
	CSG_ACCT_NODE_BTN_TOGGLE_DISABLE    = 35,
	CSG_ACCT_NODE_BTN_REMOVE_ACCT       = 36,

	/* Provider Sign-In Grid (data-driven: Antigravity, Gemini CLI, AI Studio,
	 * Claude, ChatGPT, MiniMax, OpenCode, Freebuff) */
	CSG_ACCT_NODE_PROVIDERS_SECTION     = 37,
	CSG_ACCT_NODE_PROV_ANTIGRAVITY      = 38,
	CSG_ACCT_NODE_PROV_GEMINI_CLI       = 39,
	CSG_ACCT_NODE_PROV_AI_STUDIO        = 40,
	CSG_ACCT_NODE_PROV_CLAUDE           = 41,
	CSG_ACCT_NODE_PROV_CHATGPT          = 42,
	CSG_ACCT_NODE_PROV_MINIMAX          = 43,
	CSG_ACCT_NODE_PROV_OPENCODE         = 44,
	CSG_ACCT_NODE_PROV_FREEBUFF         = 45,

	/* Quota & Banked Reset card (CAPTURED: pane_usage.png + @infra csg_usage_ui) */
	CSG_ACCT_NODE_QUOTA_SECTION         = 46,
	CSG_ACCT_NODE_QUOTA_OVERAGES_TOGGLE = 47,
	CSG_ACCT_NODE_QUOTA_GEMINI_ROW      = 48,
	CSG_ACCT_NODE_QUOTA_CLAUDE_ROW      = 49,

	/* BeyondCorp PAC state card (CAPTURED: beyondcorpPac.js) */
	CSG_ACCT_NODE_PAC_SECTION           = 50,
	CSG_ACCT_NODE_PAC_STATUS_ROW        = 51,
	CSG_ACCT_NODE_PAC_RELOAD_BTN        = 52,

	/* WebAuthn / Passkey / caBLEv2 & Chrome Cookie Import (CAPTURED: webauthn.js, cablev2.js) */
	CSG_ACCT_NODE_WEBAUTHN_SECTION      = 53,
	CSG_ACCT_NODE_WEBAUTHN_CABLE_ROW    = 54,
	CSG_ACCT_NODE_WEBAUTHN_QR_BTN       = 55,
	CSG_ACCT_NODE_COOKIE_IMPORT_ROW     = 56,

	/* Privacy, Delete All User Data & Terms of Service (CAPTURED: main.js vKc L14523-14545) */
	CSG_ACCT_NODE_PRIVACY_SECTION       = 57,
	CSG_ACCT_NODE_DELETE_DATA_BTN       = 58,

	/* Main Sidebar Footer Account Row (CAPTURED: real Antigravity screenshot, rect 8,943 240x32)
	 * Replaces old Settings gear row with round avatar + "Darcy Reed - Ultra" + chevron */
	CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW    = 59,
	CSG_ACCT_NODE_SIDEBAR_FOOTER_AVATAR = 60,
	CSG_ACCT_NODE_SIDEBAR_FOOTER_NAME   = 61,
	CSG_ACCT_NODE_SIDEBAR_FOOTER_TIER   = 62,
	CSG_ACCT_NODE_SIDEBAR_FOOTER_CHEVRON = 63,
	/* Profile dropdown popup menu (#agy-account-menu, live.css:4144, hidden until PFP clicked) */
	CSG_ACCT_NODE_ACCOUNT_MENU          = 64,
	/* Sidebar footer Settings button sibling (#settings-button, parity/dom/geometry.json[744]) */
	CSG_ACCT_NODE_SETTINGS_BTN          = 65,
	/* Account dropdown compact action rows (Wave 26c: verbatim live_rip/profile_dropdown.html) */
	CSG_ACCT_NODE_ACCOUNT_MENU_SETTINGS = 66,
	CSG_ACCT_NODE_ACCOUNT_MENU_USAGE    = 67,
	CSG_ACCT_NODE_ACCOUNT_MENU_SYNC_BTN = 68,
	/* Inline SVG gradient defs & profile dropdown settings slot (C-vs-JS identity sync) */
	CSG_ACCT_NODE_GCLI_BASE             = 69,
	CSG_ACCT_NODE_GCLI_R                = 70,
	CSG_ACCT_NODE_GCLI_Y                = 71,
	CSG_ACCT_NODE_GCLI_G                = 72,
	CSG_ACCT_NODE_GCLI_B                = 73,
	CSG_ACCT_NODE_SLOT_SETTINGS         = 74
};

/* Event handler IDs (8001..8024 reserved for accounts surface) */
typedef enum csg_accounts_event_id {
	CSG_ACCT_EV_CLOSE                  = 8001,
	CSG_ACCT_EV_SEARCH_INPUT           = 8002,
	CSG_ACCT_EV_TAB_ACCOUNT            = 8003,
	CSG_ACCT_EV_TAB_USAGE              = 8004,
	CSG_ACCT_EV_TAB_PROVIDERS          = 8005,
	CSG_ACCT_EV_TAB_SECURITY           = 8006,
	CSG_ACCT_EV_REFRESH_USAGE          = 8007,
	CSG_ACCT_EV_SET_PRIMARY            = 8008,
	CSG_ACCT_EV_SELECT_FOR_IDE         = 8009,
	CSG_ACCT_EV_SELECT_FOR_INFERENCE   = 8010,
	CSG_ACCT_EV_CLAIM_BANKED_RESET     = 8011,
	CSG_ACCT_EV_TOGGLE_AUTO_SWITCH     = 8012,
	CSG_ACCT_EV_TOGGLE_DISABLE         = 8013,
	CSG_ACCT_EV_REMOVE_ACCOUNT         = 8014,
	CSG_ACCT_EV_SIGN_OUT               = 8015,
	CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY    = 8016,
	CSG_ACCT_EV_SIGN_IN_GEMINI_CLI     = 8017,
	CSG_ACCT_EV_SIGN_IN_AI_STUDIO      = 8018,
	CSG_ACCT_EV_SIGN_IN_CLAUDE         = 8019,
	CSG_ACCT_EV_SIGN_IN_CHATGPT        = 8020,
	CSG_ACCT_EV_SIGN_IN_MINIMAX        = 8021,
	CSG_ACCT_EV_SIGN_IN_OPENCODE       = 8022,
	CSG_ACCT_EV_SIGN_IN_FREEBUFF       = 8023,
	CSG_ACCT_EV_TOGGLE_OVERAGES        = 8024,
	CSG_ACCT_EV_PAC_RELOAD             = 8025,
	CSG_ACCT_EV_WEBAUTHN_CABLE_QR      = 8026,
	CSG_ACCT_EV_DELETE_ALL_DATA        = 8027,
	CSG_ACCT_EV_OPEN_PROFILE_MENU      = 8028
} csg_accounts_event_id_t;

/* BeyondCorp PAC discovery states grounded in parity/reverse/asar/dist/beyondcorpPac.js */
typedef enum csg_pac_state {
	CSG_PAC_UNCONFIGURED = 0,
	CSG_PAC_EXTENSION_FOUND = 1,
	CSG_PAC_ACTIVE_XUP = 2,
	CSG_PAC_MDM_POLICY = 3
} csg_pac_state_t;

/* WebAuthn / caBLEv2 transport state grounded in webauthn.js & cablev2.js */
typedef enum csg_webauthn_state {
	CSG_WEBAUTHN_IDLE = 0,
	CSG_WEBAUTHN_CABLE_READY = 1,
	CSG_WEBAUTHN_QR_ACTIVE = 2,
	CSG_WEBAUTHN_ASSERTED = 3
} csg_webauthn_state_t;

/* Calm signed-out Guest defaults and shared profile storage key */
#define CSG_ACCT_DEFAULT_GUEST_NAME  "Darcy Reed"
#define CSG_ACCT_DEFAULT_GUEST_TIER  "Guest"
#define CSG_ACCT_PROFILE_STORAGE_KEY "csg.profile.v1"

/* Uniform family icon measurement from single @ui-brand canonical source (#370: 14x14, 6px gap) */
#define CSG_ACCT_FAMILY_ICON_SIZE    CSG_BRAND_FAMILY_ICON_SIZE_F
#define CSG_ACCT_FAMILY_ICON_GAP     CSG_BRAND_FAMILY_ICON_GAP_F
#define CSG_ACCT_AVATAR_ASSET_PATH   "web/ui/accounts/avatar.png"
#define CSG_ACCT_AVATAR_ASSET_BYTES  10256u
#define CSG_ACCT_AVATAR_ASSET_SHA256 "8e9769ba334120be8307370fe36d0fce84b458534779d2f4e1636f287e21d3bf"

/* Data-driven provider entry exposed to UI and C dispatch */
typedef struct csg_uikit_account_provider {
	const char *slug;
	const char *display_name;
	const char *bridge_method;
	const char *flow_label;
	const char *icon_name;    /* Verbatim component name in parity/reverse/bundles/main.js */
	const char *icon_viewbox; /* Verbatim SVG viewBox */
	const char *icon_path;    /* Verbatim untruncated SVG path d attribute */
	int         provider_id;  /* csg_provider_id_t, or -1 for web-session bridge (chatgpt-web) */
	bool        can_be_ide_primary;
	uint16_t    sign_in_event_id;
} csg_uikit_account_provider_t;

/* Result of dispatching an account UI event against the real C account store */
typedef struct csg_uikit_accounts_action_result {
	bool                     handled;
	bool                     ok;
	csg_accounts_event_id_t  event_id;
	csg_selection_result_t   selection;
	csg_oauth_auth_request_t oauth_req;
	bool                     has_oauth_req;
	char                     summary[192];
} csg_uikit_accounts_action_result_t;

/* Static-const surface descriptor for csg_vdom_mount_surface() */
const csg_uikit_surface_t *csg_uikit_accounts_surface(void);

/* Data-driven provider catalog (all 7 @oauth providers + ChatGPT Web bridge) */
const csg_uikit_account_provider_t *csg_uikit_accounts_providers(size_t *out_count);
const csg_uikit_account_provider_t *csg_uikit_accounts_find_provider(const char *slug);

/* BeyondCorp PAC and WebAuthn/caBLEv2 constants from captured baseline */
const char *csg_uikit_accounts_pac_extension_id(size_t index);
const char *csg_uikit_accounts_pac_filename(void);
const char *csg_uikit_accounts_cable_qr_prefix(void);

/*
 * Format the sidebar footer display name and short tier ("Darcy Reed", "Ultra")
 * from the real CSG_ROLE_PRIMARY account via csg_accounts_select_for_ide().
 * Zero heap allocation.
 */
bool csg_uikit_accounts_format_footer_label(
	const csg_account_store_t *store,
	char *out_name,
	size_t name_cap,
	char *out_tier,
	size_t tier_cap
);

/*
 * Dispatch a UI event against the real @infra csg_account_store_t and
 * @oauth csg_oauth_build_auth_request(). Never fakes account state.
 *
 * Payload formats:
 *   - CSG_ACCT_EV_SET_PRIMARY:        "<account_id_or_email>"
 *   - CSG_ACCT_EV_CLAIM_BANKED_RESET: "<account_id>|<model_id>"
 *   - CSG_ACCT_EV_SELECT_FOR_IDE:     NULL or ""
 *   - CSG_ACCT_EV_SELECT_FOR_INFERENCE: "<model_id>"
 *   - CSG_ACCT_EV_TOGGLE_DISABLE:     "<account_id_or_email>"
 *   - CSG_ACCT_EV_SIGN_IN_*:          optional region string (or NULL)
 */
bool csg_uikit_accounts_dispatch_event(
	csg_account_store_t *store,
	csg_accounts_event_id_t event_id,
	const char *payload,
	int64_t now_sec,
	csg_uikit_accounts_action_result_t *out
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_ACCOUNTS_H */
