#include "uikit/onboarding/csg_uikit_onboarding.h"

#include <stdio.h>
#include <string.h>

/*
 * Static-const onboarding, account setup, auto-updater, provisioning splash,
 * telemetry opt-in, and usage/banked-reset surface descriptor.
 * Zero heap allocation, zero idle timers, static const data only.
 */

static void copy_cstr(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) {
		return;
	}
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t i = 0u;
	while (src[i] != '\0' && i + 1u < cap) {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

static const csg_onboarding_step_t k_onboarding_steps[] = {
	{
		2u, "welcome-signin", "Sign In",
		"Welcome to Antigravity!",
		"Sign in with your Google account or enterprise SSO to get started.",
		"onboarding-unified-sign-in",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10854520; en.json 6866807950042985882",
		48.0f, 144.0f, 260.0f, 36.0f
	},
	{
		1u, "theme-picker", "Theme",
		"Choose your theme",
		"Pick Stock Dark, Stock Light, or follow your system preference.",
		"onboarding-theme-picker",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10887590; parity/css/custom_properties.json",
		0.0f, 0.0f, 0.0f, 0.0f
	},
	{
		9u, "interface-layout", "Interface Layout",
		"Interface Layout",
		"Configure your interface layout, chat input, application behavior, and workspace defaults.",
		"onboarding-interface-layout",
		CSG_ONB_PROVENANCE_CAPTURED,
		"parity/dom/menus/diffs/08_settings_modal.json (radiogroup Interface Layout)",
		715.0f, 227.0f, 624.0f, 112.0f
	},
	{
		7u, "terms-telemetry", "Terms & Telemetry",
		"Terms of Service & Data Use",
		"When toggled on, Antigravity collects usage data to help Google enhance performance and features.",
		"post-onboarding-terms-body",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10201300 (A5d); en.json 1275456133117002870",
		715.0f, 368.0f, 624.0f, 152.0f
	},
	{
		8u, "starter-plugins", "Starter Plugins",
		"Build with Google",
		"Select starter plugins to install for your workspace.",
		"onboarding-starter-plugins",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10888322 (z===8 fie)",
		0.0f, 0.0f, 0.0f, 0.0f
	},
	{
		10u, "persona", "Role",
		"How will you use Antigravity?",
		"Select a role to tailor workspace suggestions.",
		"onboarding-persona-picker",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10887421 (z===10 jie)",
		0.0f, 0.0f, 0.0f, 0.0f
	},
	{
		4u, "complete", "Done",
		"You're all set",
		"Hands off to @ui-shell Home surface (CSG_DEST_HOME).",
		"onboarding-complete-btn",
		CSG_ONB_PROVENANCE_DESIGN,
		"parity/reverse/bundles/main.js@10882542 (Ub===4 -> CSG_DEST_HOME)",
		48.0f, 348.0f, 200.0f, 32.0f
	}
};

/* 8 preference keys grounded in parity/reverse/bundles/main.js (updater-onboarding-0001..0008) */
static const csg_onb_pref_spec_t k_onb_pref_specs[CSG_ONB_PREF_COUNT] = {
	{ CSG_ONB_PREF_AGY_ONBOARDING,            "agy.onboarding",                               "false",    "parity/reverse/bundles/main.js:L20036" },
	{ CSG_ONB_PREF_LAST_LOGIN_IS_GCP_TOS,     "agy.onboarding.lastLoginIsGcpTos",             "false",    "parity/reverse/bundles/main.js:L20037" },
	{ CSG_ONB_PREF_LAST_LOGIN_STRATEGY,       "agy.onboarding.lastLoginStrategy",             "consumer", "parity/reverse/bundles/main.js:L20036" },
	{ CSG_ONB_PREF_LAST_LOGIN_USERNAME,       "agy.onboarding.lastLoginUsername",             "",         "parity/reverse/bundles/main.js:L20037" },
	{ CSG_ONB_PREF_LAST_WIF_PROVIDER,         "agy.onboarding.lastWifProvider",               "",         "parity/reverse/bundles/main.js:L21270" },
	{ CSG_ONB_PREF_WELCOME_MODAL_SEEN,        "agy.onboarding.welcomeModalSeen",              "false",    "parity/reverse/bundles/main.js:L20055" },
	{ CSG_ONB_PREF_JETSKI_ONBOARDING,         "jetski.onboarding",                            "false",    "parity/reverse/bundles/main.js:L15681" },
	{ CSG_ONB_PREF_CLOUD_RESOURCE_DISCLOSURE, "jetski.onboarding.cloudResourceDisclosureSeen","false",    "parity/reverse/bundles/main.js:L15681" }
};

/* 5 updater:* IPC channels grounded in parity/reverse/asar/dist/preload.js (updater-onboarding-0009..0014) */
static const csg_updater_ipc_spec_t k_updater_ipc_specs[] = {
	{ "updater:apply",             "applyUpdate",     "renderer->main" },
	{ "updater:check-for-updates", "checkForUpdates", "renderer->main" },
	{ "updater:get-state",         "getState",        "renderer->main" },
	{ "updater:quit-and-install",  "quitAndInstall",  "renderer->main" },
	{ "updater:state-changed",     "onStateChanged",  "main->renderer" }
};

/* 2 AnalyticsService RPCs (updater-onboarding-0039..0040) */
static const csg_analytics_rpc_spec_t k_analytics_rpcs[] = {
	{ "/exa.analytics_pb.AnalyticsService/RecordCommandUsage",     "exa.analytics_pb.AnalyticsService", "RecordCommandUsage" },
	{ "/exa.analytics_pb.AnalyticsService/RecordCortexTrajectory", "exa.analytics_pb.AnalyticsService", "RecordCortexTrajectory" }
};

static const csg_uikit_node_t k_onboarding_nodes[] = {
	{
		CSG_ONB_NODE_ROOT, 0, "div", "csg-onboarding-root",
		"h-full w-full bg-background text-foreground", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_ONB_NODE_SHELL, CSG_ONB_NODE_ROOT, "div", "onboarding-shell",
		"onboarding-shell flex flex-col items-center", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* Step 2: Welcome & Account Sign-In */
	{
		CSG_ONB_NODE_ENTRANCE_TITLE, CSG_ONB_NODE_SHELL, "h1", "entrance-title",
		"entrance-title text-3xl font-normal text-center",
		"Welcome to Antigravity!",
		48.0f, 56.0f, 332.0f, 36.0f, 0, 0
	},
	{
		CSG_ONB_NODE_ENTRANCE_SUBTITLE, CSG_ONB_NODE_SHELL, "div", "onboarding-welcome-subtitle",
		"entrance-body mt-2 text-sm text-muted-foreground text-center",
		"Sign in with your Google account or enterprise SSO to get started.",
		48.0f, 98.0f, 332.0f, 36.0f, 0, 0
	},
	{
		CSG_ONB_NODE_AUTH_PANEL, CSG_ONB_NODE_SHELL, "div", "entrance-auth-panel",
		"entrance-auth-panel w-full flex flex-col items-center gap-2", "",
		48.0f, 144.0f, 332.0f, 236.0f, 0, 0
	},
	{
		CSG_ONB_NODE_BTN_GOOGLE_SIGNIN, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-unified-sign-in",
		"pl-3 pr-4 h-9 flex items-center gap-1.5 rounded-lg bg-muted hover:bg-secondary font-medium text-foreground",
		"Continue with Google",
		48.0f, 144.0f, 260.0f, 36.0f, CSG_ONB_EV_GOOGLE_SIGNIN, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BTN_SSO_TOGGLE, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-enterprise-sso-toggle",
		"text-sm text-muted-foreground hover:text-foreground",
		"Use Google Cloud project instead",
		48.0f, 188.0f, 260.0f, 36.0f, CSG_ONB_EV_TOGGLE_SSO, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_INPUT_SSO_URL, CSG_ONB_NODE_AUTH_PANEL, "input", "onboarding-sso-input",
		"w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground",
		"",
		48.0f, 232.0f, 260.0f, 36.0f, CSG_ONB_EV_SSO_URL_INPUT, CSG_ONB_EVMASK_INPUT
	},
	{
		CSG_ONB_NODE_BTN_SSO_SUBMIT, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-sso-submit",
		"w-full rounded-lg font-medium bg-foreground text-background",
		"Sign In with SSO",
		48.0f, 276.0f, 260.0f, 36.0f, CSG_ONB_EV_SSO_SUBMIT, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BTN_COPY_SIGNIN_LINK, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-copy-sign-in-link",
		"text-sm text-secondary-foreground hover:text-foreground underline",
		"Copy sign-in link",
		48.0f, 320.0f, 140.0f, 20.0f, CSG_ONB_EV_COPY_SIGNIN_LINK, CSG_ONB_EVMASK_CLICK
	},
	/* Step 9: Interface Layout (CAPTURED, parity/dom/menus/diffs/08_settings_modal.json) */
	{
		CSG_ONB_NODE_LAYOUT_GROUP, CSG_ONB_NODE_SHELL, "div", "interface-layout-group",
		"csg-layout-radiogroup", "",
		715.0f, 227.0f, 624.0f, 112.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_KNOWLEDGE, CSG_ONB_NODE_LAYOUT_GROUP, "button", "layout-knowledge-work",
		"csg-layout-card", "",
		715.0f, 227.0f, 306.0f, 112.0f, CSG_ONB_EV_SELECT_LAYOUT_KNOWLEDGE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_LAYOUT_KNOWLEDGE_LBL, CSG_ONB_NODE_LAYOUT_KNOWLEDGE, "span", "layout-knowledge-work-label",
		"font-semibold text-foreground", "Knowledge Work",
		730.0f, 269.0f, 110.0f, 18.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_KNOWLEDGE_DESC, CSG_ONB_NODE_LAYOUT_KNOWLEDGE, "div", "layout-knowledge-work-desc",
		"text-xs text-muted-foreground",
		"Simplified interface for research, writing, and everyday tasks.",
		730.0f, 291.0f, 276.0f, 33.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_SWE, CSG_ONB_NODE_LAYOUT_GROUP, "button", "layout-software-engineering",
		"csg-layout-card", "",
		1033.0f, 227.0f, 306.0f, 112.0f, CSG_ONB_EV_SELECT_LAYOUT_SWE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_LAYOUT_SWE_LBL, CSG_ONB_NODE_LAYOUT_SWE, "span", "layout-software-engineering-label",
		"font-semibold text-foreground", "Software Engineering",
		1048.0f, 269.0f, 139.0f, 18.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_SWE_DESC, CSG_ONB_NODE_LAYOUT_SWE, "div", "layout-software-engineering-desc",
		"text-xs text-muted-foreground",
		"Full interface for coding, developer tools, and managing agents.",
		1048.0f, 291.0f, 276.0f, 33.0f, 0, 0
	},
	/* Step 7: Terms & Telemetry Opt-In */
	{
		CSG_ONB_NODE_TERMS_BODY, CSG_ONB_NODE_SHELL, "div", "post-onboarding-terms-body",
		"flex-1 min-h-0 overflow-y-auto", "Terms of Service & Data Use",
		715.0f, 368.0f, 624.0f, 152.0f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_ROW, CSG_ONB_NODE_TERMS_BODY, "div", "account-telemetry",
		"csg-setting-row", "Enable telemetry",
		715.0f, 404.0f, 624.0f, 52.0f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_SWITCH, CSG_ONB_NODE_TELEMETRY_ROW, "button", "account-telemetry-switch",
		"csg-switch", "",
		1289.0f, 420.0f, 36.0f, 20.0f, CSG_ONB_EV_TOGGLE_TELEMETRY, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_MARKETING_ROW, CSG_ONB_NODE_TERMS_BODY, "div", "account-marketing-emails",
		"csg-setting-row", "Marketing emails",
		715.0f, 464.0f, 624.0f, 52.0f, 0, 0
	},
	{
		CSG_ONB_NODE_MARKETING_SWITCH, CSG_ONB_NODE_MARKETING_ROW, "button", "account-marketing-switch",
		"csg-switch", "",
		1289.0f, 480.0f, 36.0f, 20.0f, CSG_ONB_EV_TOGGLE_MARKETING, CSG_ONB_EVMASK_CLICK
	},
	/* Holiday Reset Gift Banner (CAPTURED, parity/dom/geometry.json[803..816]) */
	{
		CSG_ONB_NODE_HOLIDAY_REGION, CSG_ONB_NODE_ROOT, "div", "holiday-reset-gift-region",
		"relative overflow-hidden", "",
		669.0f, 833.0f, 740.0f, 104.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_CARD, CSG_ONB_NODE_HOLIDAY_REGION, "div", "holiday-reset-gift-card",
		"rounded-t-2xl border border-border border-b-0 bg-card text-foreground", "",
		669.0f, 833.0f, 740.0f, 104.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_TITLE, CSG_ONB_NODE_HOLIDAY_CARD, "div", "holiday-reset-gift-title",
		"text-sm font-medium text-foreground", "A holiday reset, on us",
		726.0f, 848.0f, 634.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_SUBTITLE, CSG_ONB_NODE_HOLIDAY_CARD, "div", "holiday-reset-gift-subtitle",
		"mt-0.5 text-xs text-muted-foreground", "Your Gemini usage limits have been reset!",
		726.0f, 866.0f, 634.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_DISMISS, CSG_ONB_NODE_HOLIDAY_CARD, "button", "holiday-reset-gift-dismiss",
		"agy-button agy-button-icon-sm bg-transparent text-muted-foreground", "",
		1372.0f, 848.0f, 20.0f, 20.0f, CSG_ONB_EV_DISMISS_HOLIDAY, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_HOLIDAY_GOT_IT, CSG_ONB_NODE_HOLIDAY_CARD, "button", "holiday-reset-gift-got-it",
		"agy-button agy-button-xs bg-primary text-primary-foreground rounded-md", "Got it",
		726.0f, 894.0f, 52.3f, 24.0f, CSG_ONB_EV_CLAIM_BANKED_RESET, CSG_ONB_EVMASK_CLICK
	},
	/* Account Card & Usage Triggers (CAPTURED, 08_settings_modal.json & 05_model_picker.json) */
	{
		CSG_ONB_NODE_ACCOUNT_CARD, CSG_ONB_NODE_ROOT, "button", "settings-account-card",
		"csg-account-card", "",
		412.0f, 828.0f, 208.0f, 48.0f, CSG_ONB_EV_SWITCH_PRIMARY_ACCOUNT, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_ACCOUNT_NAME, CSG_ONB_NODE_ACCOUNT_CARD, "span", "settings-account-name",
		"text-sm font-medium text-foreground", "Tickle Tipson",
		456.0f, 834.0f, 156.0f, 20.0f, 0, 0
	},
	{
		CSG_ONB_NODE_ACCOUNT_EMAIL, CSG_ONB_NODE_ACCOUNT_CARD, "span", "settings-account-email",
		"text-xs text-muted-foreground", "tickletickets@outlook.com",
		456.0f, 854.0f, 156.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_USAGE_MENU_TRIGGER, CSG_ONB_NODE_ROOT, "div", "model-picker-view-usage",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border",
		"View Usage",
		690.0f, 716.0f, 354.0f, 196.0f, CSG_ONB_EV_OPEN_VIEW_USAGE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_USAGE_REFRESH_BTN, CSG_ONB_NODE_USAGE_MENU_TRIGGER, "button", "settings-account-refresh-button",
		"agy-button bg-secondary text-secondary-foreground rounded-md",
		"Refresh plan and quota",
		1004.0f, 728.0f, 28.0f, 28.0f, CSG_ONB_EV_REFRESH_PLAN_QUOTA, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BANKED_RESETS_CARD, CSG_ONB_NODE_ROOT, "div", "banked-resets-section",
		"banked-vault-card", "Banked Resets",
		1440.0f, 227.0f, 340.0f, 96.0f, CSG_ONB_EV_CLAIM_BANKED_RESET, CSG_ONB_EVMASK_CLICK
	},
	/* Update Nudge & Changelog */
	{
		CSG_ONB_NODE_UPDATE_NUDGE_BTN, CSG_ONB_NODE_ROOT, "button", "manual-update-button",
		"csg-update-pill bg-primary text-primary-foreground rounded-full",
		"Update Available",
		1440.0f, 340.0f, 150.0f, 24.0f, CSG_ONB_EV_TRIGGER_UPDATE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_CHANGELOG_LINK, CSG_ONB_NODE_ROOT, "a", "onboarding-changelog-link",
		"text-link hover:underline",
		"Open Changelog",
		1440.0f, 376.0f, 140.0f, 20.0f, CSG_ONB_EV_OPEN_CHANGELOG, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_COMPLETE_BTN, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-complete-btn",
		"csg-btn-primary",
		"Open Antigravity Home",
		48.0f, 348.0f, 200.0f, 32.0f, CSG_ONB_EV_COMPLETE_TO_HOME, CSG_ONB_EVMASK_CLICK
	},
	/* Stock onboarding brand/auth-code/telemetry/update-modal/splash anchors (0015..0038, 0042) */
	{
		CSG_ONB_NODE_BRAND_SHELL, CSG_ONB_NODE_SHELL, "div", "onboarding-brand-shell",
		"flex flex-col items-center", "",
		48.0f, 12.0f, 332.0f, 40.0f, 0, 0
	},
	{
		CSG_ONB_NODE_BRAND_GLOW, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-brand-glow",
		"pointer-events-none", "",
		48.0f, 12.0f, 332.0f, 40.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LOGO, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-logo",
		"flex items-center justify-center", "Antigravity",
		48.0f, 14.0f, 120.0f, 20.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LOGO_CAPTION, CSG_ONB_NODE_BRAND_SHELL, "span", "onboarding-logo-caption",
		"text-xs text-muted-foreground", "Google Antigravity",
		176.0f, 16.0f, 140.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LAST_USED_BADGE, CSG_ONB_NODE_AUTH_PANEL, "span", "onboarding-last-used-badge",
		"px-1.5 py-0.5 rounded-full bg-background border border-border text-[10px]", "Last used",
		314.0f, 152.0f, 64.0f, 18.0f, 0, 0
	},
	{
		CSG_ONB_NODE_OTHER_OPTIONS_TOGGLE, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-other-options-toggle",
		"text-sm text-muted-foreground hover:text-foreground", "Other sign-in options",
		48.0f, 392.0f, 200.0f, 24.0f, CSG_ONB_EV_OTHER_OPTIONS_TOGGLE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_SWITCH_AUTH_CODE, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-switch-to-auth-code",
		"text-sm text-muted-foreground hover:text-foreground underline", "Enter auth code",
		48.0f, 424.0f, 140.0f, 20.0f, CSG_ONB_EV_SWITCH_AUTH_CODE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_AUTH_CODE_PANEL, CSG_ONB_NODE_SHELL, "div", "onboarding-auth-code-panel",
		"flex flex-col gap-2", "",
		48.0f, 456.0f, 332.0f, 112.0f, 0, 0
	},
	{
		CSG_ONB_NODE_AUTH_CODE_INPUT, CSG_ONB_NODE_AUTH_CODE_PANEL, "input", "onboarding-auth-code-input",
		"w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground", "",
		48.0f, 456.0f, 260.0f, 36.0f, CSG_ONB_EV_AUTH_CODE_INPUT, CSG_ONB_EVMASK_INPUT
	},
	{
		CSG_ONB_NODE_AUTH_CODE_ERROR, CSG_ONB_NODE_AUTH_CODE_PANEL, "div", "onboarding-auth-code-error",
		"text-xs text-error", "",
		48.0f, 496.0f, 260.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_AUTH_CODE_SUBMIT, CSG_ONB_NODE_AUTH_CODE_PANEL, "button", "onboarding-auth-code-submit",
		"csg-btn-primary", "Submit code",
		48.0f, 516.0f, 140.0f, 32.0f, CSG_ONB_EV_AUTH_CODE_SUBMIT, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_CANCEL_SIGN_IN, CSG_ONB_NODE_AUTH_PANEL, "button", "onboarding-cancel-sign-in",
		"text-sm text-muted-foreground", "Cancel sign-in",
		48.0f, 576.0f, 120.0f, 24.0f, CSG_ONB_EV_CANCEL_SIGN_IN, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BACK, CSG_ONB_NODE_SHELL, "button", "onboarding-back",
		"csg-btn-secondary", "Back",
		176.0f, 576.0f, 80.0f, 24.0f, CSG_ONB_EV_BACK, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, CSG_ONB_NODE_TERMS_BODY, "div", "telemetry-setting-row",
		"csg-setting-row", "Enable telemetry",
		715.0f, 532.0f, 624.0f, 48.0f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_SW_ANCHOR, CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, "button", "telemetry-switch",
		"csg-switch", "",
		1289.0f, 546.0f, 36.0f, 20.0f, CSG_ONB_EV_TELEMETRY_SWITCH_ANCHOR, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_TELEMETRY_TOOLTIP, CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, "span", "telemetry-switch-tooltip-anchor",
		"text-xs text-muted-foreground", "Telemetry preference",
		1120.0f, 548.0f, 156.0f, 16.0f, 0, 0
	},
	{
		CSG_ONB_NODE_UPDATE_MODAL_CANCEL, CSG_ONB_NODE_ROOT, "button", "update-confirm-modal-cancel",
		"csg-btn-secondary", "Cancel",
		1440.0f, 408.0f, 96.0f, 32.0f, CSG_ONB_EV_UPDATE_CONFIRM_CANCEL, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_UPDATE_MODAL_CONFIRM, CSG_ONB_NODE_ROOT, "button", "update-confirm-modal-confirm",
		"csg-btn-primary", "Restart to Update",
		1548.0f, 408.0f, 148.0f, 32.0f, CSG_ONB_EV_UPDATE_CONFIRM_APPLY, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_PROVISION_SPLASH, CSG_ONB_NODE_ROOT, "div", "provision-splash-overlay",
		"csg-provision-splash", "Setting up WSL: Ubuntu",
		1420.0f, 464.0f, 380.0f, 150.0f, 0, 0
	},
	{
		CSG_ONB_NODE_PROVISION_STATUS, CSG_ONB_NODE_PROVISION_SPLASH, "div", "provision-splash-status",
		"text-xs text-muted-foreground", "Ready",
		1440.0f, 554.0f, 340.0f, 20.0f, 0, 0
	}
};

/* Resolved dark-mode tokens from parity/css/custom_properties.json */
static const csg_uikit_token_t k_onboarding_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--card",                 "#131317" },
	{ "--card-border",          "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",              "#111114" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--glass",                "#131317" },
	{ "--glass-border",         "rgb(255 255 255 / 0.085)" },
	{ "--link",                 "#6a9fcb" },
	{ "--success",              "#7aae66" },
	{ "--warning",              "#f3c949" },
	{ "--error",                "#de5555" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",       "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--nux-radius-md",        "12px" }
};

static const csg_uikit_event_binding_t k_onboarding_events[] = {
	{ CSG_ONB_EV_GOOGLE_SIGNIN,           "click", "onboarding.signin.google" },
	{ CSG_ONB_EV_TOGGLE_SSO,              "click", "onboarding.signin.sso_toggle" },
	{ CSG_ONB_EV_SSO_URL_INPUT,           "input", "onboarding.signin.sso_url" },
	{ CSG_ONB_EV_SSO_SUBMIT,              "click", "onboarding.signin.sso_submit" },
	{ CSG_ONB_EV_COPY_SIGNIN_LINK,        "click", "onboarding.signin.copy_link" },
	{ CSG_ONB_EV_SELECT_LAYOUT_KNOWLEDGE, "click", "onboarding.layout.knowledge_work" },
	{ CSG_ONB_EV_SELECT_LAYOUT_SWE,       "click", "onboarding.layout.software_engineering" },
	{ CSG_ONB_EV_TOGGLE_TELEMETRY,        "click", "telemetry.toggle_enabled" },
	{ CSG_ONB_EV_TOGGLE_MARKETING,        "click", "account.toggle_marketing_emails" },
	{ CSG_ONB_EV_COMPLETE_TO_HOME,        "click", "onboarding.complete_to_home" },
	{ CSG_ONB_EV_DISMISS_HOLIDAY,         "click", "usage.dismiss_holiday_gift" },
	{ CSG_ONB_EV_CLAIM_BANKED_RESET,      "click", "accounts.claim_banked_reset" },
	{ CSG_ONB_EV_SWITCH_PRIMARY_ACCOUNT,  "click", "accounts.set_primary" },
	{ CSG_ONB_EV_OPEN_VIEW_USAGE,         "click", "usage.open_view" },
	{ CSG_ONB_EV_REFRESH_PLAN_QUOTA,      "click", "usage.refresh_plan_and_quota" },
	{ CSG_ONB_EV_TRIGGER_UPDATE,          "click", "updates.trigger_manual_update" },
	{ CSG_ONB_EV_OPEN_CHANGELOG,          "click", "updates.open_changelog" },
	{ CSG_ONB_EV_OTHER_OPTIONS_TOGGLE,    "click", "onboarding.signin.other_options" },
	{ CSG_ONB_EV_SWITCH_AUTH_CODE,        "click", "onboarding.signin.switch_auth_code" },
	{ CSG_ONB_EV_AUTH_CODE_INPUT,         "input", "onboarding.signin.auth_code_input" },
	{ CSG_ONB_EV_AUTH_CODE_SUBMIT,        "click", "onboarding.signin.auth_code_submit" },
	{ CSG_ONB_EV_CANCEL_SIGN_IN,          "click", "onboarding.signin.cancel" },
	{ CSG_ONB_EV_BACK,                    "click", "onboarding.nav.back" },
	{ CSG_ONB_EV_TELEMETRY_SWITCH_ANCHOR, "click", "telemetry.switch_anchor" },
	{ CSG_ONB_EV_UPDATE_CONFIRM_CANCEL,   "click", "updates.confirm_cancel" },
	{ CSG_ONB_EV_UPDATE_CONFIRM_APPLY,    "click", "updates.confirm_apply" }
};

static const csg_uikit_surface_t k_onboarding_surface = {
	"onboarding",
	k_onboarding_nodes,
	sizeof(k_onboarding_nodes) / sizeof(k_onboarding_nodes[0]),
	k_onboarding_tokens,
	sizeof(k_onboarding_tokens) / sizeof(k_onboarding_tokens[0]),
	k_onboarding_events,
	sizeof(k_onboarding_events) / sizeof(k_onboarding_events[0])
};

const csg_uikit_surface_t *csg_uikit_onboarding_surface(void) {
	return &k_onboarding_surface;
}

const csg_uikit_node_t *csg_uikit_onboarding_find_node(uint16_t id) {
	for (size_t i = 0; i < k_onboarding_surface.node_count; i++) {
		if (k_onboarding_nodes[i].id == id) {
			return &k_onboarding_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_onboarding_find_token(const char *css_var) {
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0; i < k_onboarding_surface.token_count; i++) {
		if (strcmp(k_onboarding_tokens[i].css_var, css_var) == 0) {
			return k_onboarding_tokens[i].value;
		}
	}
	return NULL;
}

const csg_onboarding_step_t *csg_uikit_onboarding_steps(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_onboarding_steps) / sizeof(k_onboarding_steps[0]);
	}
	return k_onboarding_steps;
}

const csg_onb_pref_spec_t *csg_uikit_onboarding_pref_specs(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_ONB_PREF_COUNT;
	}
	return k_onb_pref_specs;
}

const csg_updater_ipc_spec_t *csg_uikit_onboarding_updater_ipc_specs(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_updater_ipc_specs) / sizeof(k_updater_ipc_specs[0]);
	}
	return k_updater_ipc_specs;
}

const csg_analytics_rpc_spec_t *csg_uikit_onboarding_analytics_rpcs(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_analytics_rpcs) / sizeof(k_analytics_rpcs[0]);
	}
	return k_analytics_rpcs;
}

const char *csg_uikit_onboarding_changelog_url(void) {
	return "https://antigravity.google/docs/changelog";
}

/* --- Onboarding Preferences (updater-onboarding-0001..0008) --- */

void csg_onb_prefs_init(csg_onb_prefs_t *prefs) {
	if (!prefs) {
		return;
	}
	for (size_t i = 0; i < CSG_ONB_PREF_COUNT; i++) {
		copy_cstr(prefs->values[i], sizeof(prefs->values[i]), k_onb_pref_specs[i].default_val);
	}
}

bool csg_onb_prefs_set(csg_onb_prefs_t *prefs, const char *key, const char *value) {
	if (!prefs || !key) {
		return false;
	}
	for (size_t i = 0; i < CSG_ONB_PREF_COUNT; i++) {
		if (strcmp(k_onb_pref_specs[i].key, key) == 0) {
			copy_cstr(prefs->values[i], sizeof(prefs->values[i]), value ? value : "");
			return true;
		}
	}
	return false;
}

const char *csg_onb_prefs_get(const csg_onb_prefs_t *prefs, const char *key) {
	if (!prefs || !key) {
		return NULL;
	}
	for (size_t i = 0; i < CSG_ONB_PREF_COUNT; i++) {
		if (strcmp(k_onb_pref_specs[i].key, key) == 0) {
			return prefs->values[i];
		}
	}
	return NULL;
}

/* --- Auto-Updater State Machine (updater-onboarding-0009..0014, 0041) --- */

void csg_updater_init(csg_updater_machine_t *u, const char *current_version) {
	if (!u) {
		return;
	}
	memset(u, 0, sizeof(*u));
	u->state = CSG_UPDATER_IDLE;
	u->auto_check_enabled = true;
	copy_cstr(u->current_version, sizeof(u->current_version),
	          current_version ? current_version : "2026.12.18.1048586977");
}

const char *csg_updater_state_name(csg_updater_state_t state) {
	switch (state) {
		case CSG_UPDATER_IDLE:                   return "idle";
		case CSG_UPDATER_CHECKING:               return "checking";
		case CSG_UPDATER_AVAILABLE_FOR_DOWNLOAD: return "available";
		case CSG_UPDATER_DOWNLOADING:            return "downloading";
		case CSG_UPDATER_READY:                  return "ready";
		case CSG_UPDATER_ERROR:                  return "error";
		default:                                 return "idle";
	}
}

const char *csg_updater_menu_label(csg_updater_state_t state) {
	switch (state) {
		case CSG_UPDATER_CHECKING:    return "Checking for Updates...";
		case CSG_UPDATER_DOWNLOADING: return "Downloading Update...";
		case CSG_UPDATER_READY:       return "Restart to Update";
		default:                      return "Check for Updates";
	}
}

bool csg_updater_check_for_updates(csg_updater_machine_t *u, bool manual, const char *available_version) {
	if (!u || u->installing) {
		return false;
	}
	u->is_manual_check = manual;
	u->state = CSG_UPDATER_CHECKING;
	u->state_change_seq++;
	if (available_version && available_version[0] != '\0' &&
	    strcmp(available_version, u->current_version) != 0) {
		copy_cstr(u->available_version, sizeof(u->available_version), available_version);
		u->state = CSG_UPDATER_AVAILABLE_FOR_DOWNLOAD;
		u->state_change_seq++;
		return true;
	}
	u->state = CSG_UPDATER_IDLE;
	u->state_change_seq++;
	return false;
}

bool csg_updater_apply(csg_updater_machine_t *u) {
	if (!u || u->state != CSG_UPDATER_AVAILABLE_FOR_DOWNLOAD) {
		return false;
	}
	u->state = CSG_UPDATER_DOWNLOADING;
	u->state_change_seq++;
	u->state = CSG_UPDATER_READY;
	u->state_change_seq++;
	return true;
}

bool csg_updater_quit_and_install(csg_updater_machine_t *u) {
	if (!u || u->state != CSG_UPDATER_READY) {
		return false;
	}
	u->installing = true;
	copy_cstr(u->current_version, sizeof(u->current_version), u->available_version);
	u->available_version[0] = '\0';
	u->state = CSG_UPDATER_IDLE;
	u->state_change_seq++;
	return true;
}

/* --- Zero-alloc bounded JSON/HTML escape & append helpers --- */

static size_t csg_buf_append_lit(char *out_buf, size_t out_cap, size_t pos, const char *lit) {
	if (!out_buf || out_cap == 0u || pos >= out_cap - 1u || !lit) {
		return pos;
	}
	while (*lit != '\0' && pos < out_cap - 1u) {
		out_buf[pos++] = *lit++;
	}
	out_buf[pos] = '\0';
	return pos;
}

static size_t csg_buf_append_json_escaped(char *out_buf, size_t out_cap, size_t pos, const char *src) {
	if (!out_buf || out_cap == 0u || pos >= out_cap - 1u) {
		return pos;
	}
	if (!src) {
		out_buf[pos] = '\0';
		return pos;
	}
	for (const unsigned char *p = (const unsigned char *)src; *p != '\0' && pos < out_cap - 1u; p++) {
		unsigned char c = *p;
		const char *esc = NULL;
		char hex_buf[7];
		if (c == '"') {
			esc = "\\\"";
		} else if (c == '\\') {
			esc = "\\\\";
		} else if (c == '\b') {
			esc = "\\b";
		} else if (c == '\f') {
			esc = "\\f";
		} else if (c == '\n') {
			esc = "\\n";
		} else if (c == '\r') {
			esc = "\\r";
		} else if (c == '\t') {
			esc = "\\t";
		} else if (c < 0x20u) {
			int hn = snprintf(hex_buf, sizeof(hex_buf), "\\u%04x", (unsigned)c);
			if (hn > 0 && (size_t)hn < sizeof(hex_buf)) {
				esc = hex_buf;
			}
		}
		if (esc) {
			size_t elen = strlen(esc);
			if (pos + elen >= out_cap) {
				break;
			}
			memcpy(out_buf + pos, esc, elen);
			pos += elen;
		} else {
			out_buf[pos++] = (char)c;
		}
	}
	out_buf[pos] = '\0';
	return pos;
}

static size_t csg_buf_append_html_escaped(char *out_buf, size_t out_cap, size_t pos, const char *src) {
	if (!out_buf || out_cap == 0u || pos >= out_cap - 1u) {
		return pos;
	}
	if (!src) {
		out_buf[pos] = '\0';
		return pos;
	}
	for (const char *p = src; *p != '\0' && pos < out_cap - 1u; p++) {
		const char *ent = NULL;
		if (*p == '&') {
			ent = "&amp;";
		} else if (*p == '<') {
			ent = "&lt;";
		} else if (*p == '>') {
			ent = "&gt;";
		} else if (*p == '"') {
			ent = "&quot;";
		} else if (*p == '\'') {
			ent = "&#39;";
		}
		if (ent) {
			size_t elen = strlen(ent);
			if (pos + elen >= out_cap) {
				break;
			}
			memcpy(out_buf + pos, ent, elen);
			pos += elen;
		} else {
			out_buf[pos++] = *p;
		}
	}
	out_buf[pos] = '\0';
	return pos;
}

static size_t csg_buf_append_uint(char *out_buf, size_t out_cap, size_t pos, uint32_t val) {
	if (!out_buf || out_cap == 0u || pos >= out_cap - 1u) {
		return pos;
	}
	size_t rem = out_cap - pos;
	int n = snprintf(out_buf + pos, rem, "%u", (unsigned)val);
	if (n > 0) {
		pos += ((size_t)n >= rem) ? (rem - 1u) : (size_t)n;
	}
	out_buf[pos] = '\0';
	return pos;
}

/* --- AnalyticsService RPC Encoders (updater-onboarding-0039..0040) --- */

size_t csg_analytics_encode_command_usage(
	const char *command_name,
	uint32_t count,
	char *out_buf,
	size_t out_cap
) {
	if (!out_buf || out_cap == 0u) {
		return 0u;
	}
	out_buf[0] = '\0';
	size_t pos = 0u;
	pos = csg_buf_append_lit(out_buf, out_cap, pos,
	                         "{\"rpc\":\"/exa.analytics_pb.AnalyticsService/RecordCommandUsage\",\"command\":\"");
	pos = csg_buf_append_json_escaped(out_buf, out_cap, pos, command_name ? command_name : "");
	pos = csg_buf_append_lit(out_buf, out_cap, pos, "\",\"count\":");
	pos = csg_buf_append_uint(out_buf, out_cap, pos, count);
	pos = csg_buf_append_lit(out_buf, out_cap, pos, "}");
	return pos;
}

size_t csg_analytics_encode_cortex_trajectory(
	const char *trajectory_id,
	uint32_t step_count,
	bool completed,
	char *out_buf,
	size_t out_cap
) {
	if (!out_buf || out_cap == 0u) {
		return 0u;
	}
	out_buf[0] = '\0';
	size_t pos = 0u;
	pos = csg_buf_append_lit(out_buf, out_cap, pos,
	                         "{\"rpc\":\"/exa.analytics_pb.AnalyticsService/RecordCortexTrajectory\",\"trajectoryId\":\"");
	pos = csg_buf_append_json_escaped(out_buf, out_cap, pos, trajectory_id ? trajectory_id : "");
	pos = csg_buf_append_lit(out_buf, out_cap, pos, "\",\"steps\":");
	pos = csg_buf_append_uint(out_buf, out_cap, pos, step_count);
	pos = csg_buf_append_lit(out_buf, out_cap, pos, ",\"completed\":");
	pos = csg_buf_append_lit(out_buf, out_cap, pos, completed ? "true" : "false");
	pos = csg_buf_append_lit(out_buf, out_cap, pos, "}");
	return pos;
}

/* --- First-Run Provisioning Splash (updater-onboarding-0042, dist/provisionSplash.js) --- */

void csg_provision_splash_init(csg_provision_splash_t *s, const char *distro, bool dark_theme) {
	if (!s) {
		return;
	}
	memset(s, 0, sizeof(*s));
	s->visible = true;
	s->dark_theme = dark_theme;
	s->width = 380u;
	s->height = 150u;
	copy_cstr(s->distro, sizeof(s->distro), distro ? distro : "Ubuntu");
	copy_cstr(s->status, sizeof(s->status), "Preparing language server...");
}

void csg_provision_splash_set_status(csg_provision_splash_t *s, const char *status) {
	if (!s || !s->visible) {
		return;
	}
	copy_cstr(s->status, sizeof(s->status), status ? status : "");
}

void csg_provision_splash_close(csg_provision_splash_t *s) {
	if (!s) {
		return;
	}
	s->visible = false;
}

size_t csg_provision_splash_render_html(const csg_provision_splash_t *s, char *out_buf, size_t out_cap) {
	if (!s || !out_buf || out_cap == 0u) {
		return 0u;
	}
	out_buf[0] = '\0';
	const char *bg  = s->dark_theme ? "#131313" : "#FAFAFA";
	const char *fg  = s->dark_theme ? "#FAFAFA" : "#383A42";
	const char *sub = s->dark_theme ? "#9A9A9A" : "#6B6E76";
	size_t pos = 0u;
	size_t rem = out_cap - pos;
	int n = snprintf(out_buf + pos, rem,
	                 "<div id=\"provision-splash-overlay\" style=\"width:%upx;height:%upx;background:%s;color:%s;\">"
	                 "<div>Setting up WSL: ",
	                 (unsigned)s->width, (unsigned)s->height, bg, fg);
	if (n > 0) {
		pos += ((size_t)n >= rem) ? (rem - 1u) : (size_t)n;
	}
	pos = csg_buf_append_html_escaped(out_buf, out_cap, pos, s->distro);
	if (pos < out_cap - 1u) {
		rem = out_cap - pos;
		n = snprintf(out_buf + pos, rem, "</div><div id=\"provision-splash-status\" style=\"color:%s;\">", sub);
		if (n > 0) {
			pos += ((size_t)n >= rem) ? (rem - 1u) : (size_t)n;
		}
	}
	pos = csg_buf_append_html_escaped(out_buf, out_cap, pos, s->status);
	pos = csg_buf_append_lit(out_buf, out_cap, pos, "</div></div>");
	return pos;
}

/* --- Thin zero-alloc bindings to @infra src/accounts/ --- */

size_t csg_uikit_onboarding_render_usage_html(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	return csg_usage_render_html(store, now_sec, out_buf, out_cap);
}

size_t csg_uikit_onboarding_render_usage_json(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	return csg_usage_render_json(store, now_sec, out_buf, out_cap);
}

bool csg_uikit_onboarding_switch_primary_account(
	csg_account_store_t *store,
	const char *account_id
) {
	return csg_accounts_set_primary(store, account_id);
}

const csg_account_t *csg_uikit_onboarding_active_ide_account(
	const csg_account_store_t *store
) {
	return csg_accounts_select_for_ide(store);
}

bool csg_uikit_onboarding_claim_banked_reset(
	csg_account_store_t *store,
	const char *account_id,
	const char *model_id,
	int64_t now_sec
) {
	return csg_accounts_claim_banked_reset(store, account_id, model_id, now_sec);
}
