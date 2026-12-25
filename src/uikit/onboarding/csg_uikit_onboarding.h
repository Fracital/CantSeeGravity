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
 * Static-const C11 descriptor for Antigravity Onboarding, Account Setup,
 * Update/Changelog, Telemetry Opt-In, and Usage/Banked-Reset surfaces.
 *
 * Grounded in:
 *   - parity/dom/geometry.json (el[803..816] Holiday reset gift banner, 740x104)
 *   - parity/dom/menus/05_model_picker.json (View Usage & Refresh plan/quota)
 *   - parity/dom/menus/diffs/08_settings_modal.json (Interface Layout 624x112, Account card 208x48)
 *   - parity/css/custom_properties.json (Stock Dark resolved tokens)
 *   - parity/css/stylesheets/compiled_tailwind.css (.onboarding-shell, .banked-vault-card)
 *   - parity/reverse/bundles/main.js (onboarding step flow 2->1->9->7->8->10->4,
 *     entrance-auth-panel, A5d terms/telemetry, manual-update-button, changelog URL)
 *   - parity/assets/fetched/i18n/en.json (exact UI strings)
 *
 * Boundary with @ui-shell:
 *   - Event IDs 1400..1449 (zero overlap with shell 1001..1010).
 *   - Step 4 completion hands off to CSG_DEST_HOME (body[data-csg-destination="Home"]).
 *
 * Binding with @infra:
 *   - Usage rendering delegates to csg_usage_render_html / csg_usage_render_json.
 *   - Primary IDE account selection delegates to csg_accounts_select_for_ide / csg_accounts_set_primary.
 *   - Banked reset redemption delegates to csg_accounts_claim_banked_reset.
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

/* Node IDs (1..36) forming the onboarding/account/update/telemetry/usage VDOM tree */
enum {
	CSG_ONB_NODE_ROOT                  = 1,
	CSG_ONB_NODE_SHELL                 = 2,
	/* Step 2: Welcome & Account Sign-In (DESIGN, main.js@10854520) */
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
	/* Step 7: Terms & Telemetry Opt-In (DESIGN, main.js@10201300 & @7121123) */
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
	/* Usage & Account Surface (CAPTURED triggers: 05_model_picker.json, 08_settings_modal.json) */
	CSG_ONB_NODE_ACCOUNT_CARD          = 29,
	CSG_ONB_NODE_ACCOUNT_NAME          = 30,
	CSG_ONB_NODE_ACCOUNT_EMAIL         = 31,
	CSG_ONB_NODE_USAGE_MENU_TRIGGER    = 32,
	CSG_ONB_NODE_USAGE_REFRESH_BTN     = 33,
	CSG_ONB_NODE_BANKED_RESETS_CARD    = 34,
	/* Update & Changelog Surface (DESIGN, main.js@11292293 & @14060918) */
	CSG_ONB_NODE_UPDATE_NUDGE_BTN      = 35,
	CSG_ONB_NODE_CHANGELOG_LINK        = 36,
	CSG_ONB_NODE_COMPLETE_BTN          = 37
};

/* Event handler IDs (1400..1449 reserved for onboarding/account/update/telemetry/usage) */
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
	CSG_ONB_EV_OPEN_CHANGELOG          = 1417
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_ONB_EVMASK_CLICK (1u << 1)
#define CSG_ONB_EVMASK_INPUT (1u << 2)

/* Static-const surface and lookup accessors */
const csg_uikit_surface_t   *csg_uikit_onboarding_surface(void);
const csg_uikit_node_t      *csg_uikit_onboarding_find_node(uint16_t id);
const char                  *csg_uikit_onboarding_find_token(const char *css_var);
const csg_onboarding_step_t *csg_uikit_onboarding_steps(size_t *out_count);
const char                  *csg_uikit_onboarding_changelog_url(void);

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
