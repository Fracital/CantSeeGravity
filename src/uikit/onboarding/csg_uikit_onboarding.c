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
		"How do you want to use Darkmatter?",
		"Customize your profile, link a running session, or pick a provider.",
		"onboarding-unified-sign-in",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/onboarding/onboarding_flow.js",
		48.0f, 144.0f, 260.0f, 36.0f
	},
	{
		1u, "theme-picker", "Theme",
		"Choose your appearance",
		"Pick T-Mobile Velvet, Stock Dark, Midnight Obsidian, or Stock Light.",
		"onboarding-theme-picker",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/settings/theme_presets.js",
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
		7u, "terms-telemetry", "Privacy",
		"Local-First Privacy",
		"Darkmatter runs without corporate telemetry or marketing opt-ins by default.",
		"post-onboarding-terms-body",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/onboarding/onboarding_flow.js",
		715.0f, 368.0f, 624.0f, 152.0f
	},
	{
		8u, "starter-plugins", "Providers",
		"Choose your providers",
		"Use free browser providers, link a desktop session, or bring an API key.",
		"onboarding-starter-plugins",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/onboarding/onboarding_flow.js",
		0.0f, 0.0f, 0.0f, 0.0f
	},
	{
		10u, "persona", "Profile",
		"How do you want to use Darkmatter?",
		"Set your display name, avatar, and appearance right on arrival.",
		"onboarding-persona-picker",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/onboarding/onboarding_flow.js",
		0.0f, 0.0f, 0.0f, 0.0f
	},
	{
		4u, "complete", "Done",
		"You're all set",
		"Hands off to @ui-shell Home surface (CSG_DEST_HOME).",
		"onboarding-complete-btn",
		CSG_ONB_PROVENANCE_DESIGN,
		"web/ui/onboarding/onboarding_flow.js",
		48.0f, 348.0f, 200.0f, 32.0f
	}
};

static const csg_onb_defaults_t k_onb_defaults = {
	"Darcy Reed",
	"/assets/images/darcy-avatar.png",
	"/brand/svg/darkmatter-logo.svg",
	"tmobile-card",
	"T-Mobile Velvet",
	"tmobile-velvet",
	"#05000a",
	"#d6006c",
	"curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh",
	"https://github.com/Fracital/Darkmatter/releases",
	true
};

static const csg_onb_provider_spec_t k_onb_providers[] = {
	{
		"puter", "Puter",
		"Instant multi-model AI right in your browser, no key required.",
		"Free in browser",
		CSG_ONB_CAP_PUTER | CSG_ONB_CAP_WEB_OAUTH,
		false, true
	},
	{
		"gemini", "Google / Gemini",
		"Sign in for Gemini models with browser OAuth.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH | CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"aistudio", "AI Studio",
		"Connect Google AI Studio projects and Gemini API access.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH | CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"openai", "OpenAI / ChatGPT",
		"Use GPT and o-series models in the browser or with a key.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH | CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"minimax", "MiniMax",
		"Fast MiniMax reasoning and coding models.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH | CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"opencode", "OpenCode",
		"Connect OpenCode workspaces and models.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH | CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"freebuff", "Freebuff",
		"Free community inference endpoints ready to go.",
		"Web ready",
		CSG_ONB_CAP_WEB_OAUTH,
		false, true
	},
	{
		"claude-cli", "Claude Code CLI",
		"Local Claude Code runtime bridged from your desktop.",
		"Desktop app required",
		CSG_ONB_CAP_DESKTOP_REQUIRED | CSG_ONB_CAP_API_KEY,
		true, false
	},
	{
		"gemini-cli", "Gemini CLI",
		"Local Gemini CLI tooling running on your workstation.",
		"Desktop app required",
		CSG_ONB_CAP_DESKTOP_REQUIRED,
		true, false
	},
	{
		"local-firejail", "Local Host / Firejail Agent",
		"Sandboxed local shell, git, and Firejail agent execution.",
		"Desktop app required",
		CSG_ONB_CAP_DESKTOP_REQUIRED | CSG_ONB_CAP_QR_SCAN,
		true, false
	},
	{
		"qr-sync", "Scan QR / Link Session",
		"Pair with a running daemon or desktop session using QR or sync code.",
		"Zero-nag sync",
		CSG_ONB_CAP_QR_SCAN,
		false, true
	},
	{
		"api-key", "Use an API Key",
		"Bring your own Gemini, Anthropic, OpenAI, OpenRouter, or custom URL.",
		"Local storage",
		CSG_ONB_CAP_API_KEY,
		false, true
	},
	{
		"guest", "Continue as Guest",
		"Explore the browser workspace immediately with zero sign-in.",
		"Instant",
		CSG_ONB_CAP_GUEST,
		false, true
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
	/* Brand shell & logo */
	{
		CSG_ONB_NODE_BRAND_SHELL, CSG_ONB_NODE_ROOT, "div", "onboarding-brand-shell",
		"flex flex-col items-center", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_ONB_NODE_BRAND_GLOW, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-brand-glow",
		"pointer-events-none", "",
		0.0f, 0.0f, 1814.0f, 983.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LOGO, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-logo",
		"flex items-center justify-center", "Darkmatter",
		886.0f, 28.0f, 42.0f, 42.0f, 0, 0
	},
	{
		CSG_ONB_NODE_LOGO_CAPTION, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-logo-caption",
		"text-xs text-muted-foreground", "Darkmatter",
		886.0f, 80.5f, 42.0f, 21.0f, 0, 0
	},
	/* Step 2: Welcome & Account Sign-In */
	{
		CSG_ONB_NODE_ENTRANCE_SUBTITLE, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-welcome-subtitle",
		"entrance-body mt-2 text-sm text-muted-foreground text-center",
		"Sign in with your Google account or enterprise SSO to get started.",
		718.59f, 171.5f, 376.81f, 17.5f, 0, 0
	},
	{
		CSG_ONB_NODE_BACK, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-back",
		"csg-btn-secondary", "Back",
		685.5f, 239.0f, 21.0f, 21.0f, CSG_ONB_EV_BACK, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BTN_GOOGLE_SIGNIN, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-unified-sign-in",
		"pl-3 pr-4 h-9 flex items-center gap-1.5 rounded-lg bg-muted hover:bg-secondary font-medium text-foreground",
		"Continue with Google",
		689.0f, 239.0f, 421.0f, 31.5f, CSG_ONB_EV_GOOGLE_SIGNIN, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_LAST_USED_BADGE, CSG_ONB_NODE_BRAND_SHELL, "span", "onboarding-last-used-badge",
		"px-1.5 py-0.5 rounded-full bg-background border border-border text-[10px]", "Last used",
		1056.44f, 232.0f, 60.56f, 15.5f, 0, 0
	},
	{
		CSG_ONB_NODE_BTN_SSO_TOGGLE, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-enterprise-sso-toggle",
		"text-sm text-muted-foreground hover:text-foreground",
		"Use Google Cloud project instead",
		689.0f, 295.0f, 421.0f, 27.0f, CSG_ONB_EV_TOGGLE_SSO, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_INPUT_SSO_URL, CSG_ONB_NODE_BRAND_SHELL, "input", "onboarding-sso-input",
		"w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground",
		"",
		689.0f, 330.75f, 421.0f, 31.5f, CSG_ONB_EV_SSO_URL_INPUT, CSG_ONB_EVMASK_INPUT
	},
	{
		CSG_ONB_NODE_BTN_SSO_SUBMIT, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-sso-submit",
		"w-full rounded-lg font-medium bg-foreground text-background",
		"Sign In with SSO",
		689.0f, 383.25f, 421.0f, 31.5f, CSG_ONB_EV_SSO_SUBMIT, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_OTHER_OPTIONS_TOGGLE, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-other-options-toggle",
		"text-sm text-muted-foreground hover:text-foreground", "Other sign-in options",
		818.64f, 428.75f, 161.72f, 21.0f, CSG_ONB_EV_OTHER_OPTIONS_TOGGLE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_BTN_COPY_SIGNIN_LINK, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-copy-sign-in-link",
		"text-sm text-secondary-foreground hover:text-foreground underline",
		"Copy sign-in link",
		856.02f, 467.25f, 86.95f, 14.0f, CSG_ONB_EV_COPY_SIGNIN_LINK, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_SWITCH_AUTH_CODE, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-switch-to-auth-code",
		"text-sm text-muted-foreground hover:text-foreground underline", "Enter auth code",
		784.02f, 495.25f, 230.95f, 14.0f, CSG_ONB_EV_SWITCH_AUTH_CODE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_AUTH_CODE_PANEL, CSG_ONB_NODE_BRAND_SHELL, "div", "onboarding-auth-code-panel",
		"flex flex-col gap-2", "",
		719.5f, 526.75f, 360.0f, 130.38f, 0, 0
	},
	{
		CSG_ONB_NODE_AUTH_CODE_INPUT, CSG_ONB_NODE_AUTH_CODE_PANEL, "input", "onboarding-auth-code-input",
		"w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground", "",
		719.5f, 587.13f, 360.0f, 31.5f, CSG_ONB_EV_AUTH_CODE_INPUT, CSG_ONB_EVMASK_INPUT
	},
	{
		CSG_ONB_NODE_AUTH_CODE_ERROR, CSG_ONB_NODE_AUTH_CODE_PANEL, "div", "onboarding-auth-code-error",
		"text-xs text-error", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		CSG_ONB_NODE_AUTH_CODE_SUBMIT, CSG_ONB_NODE_AUTH_CODE_PANEL, "button", "onboarding-auth-code-submit",
		"csg-btn-primary", "Submit code",
		719.5f, 625.63f, 360.0f, 31.5f, CSG_ONB_EV_AUTH_CODE_SUBMIT, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_CANCEL_SIGN_IN, CSG_ONB_NODE_BRAND_SHELL, "button", "onboarding-cancel-sign-in",
		"text-sm text-muted-foreground", "Cancel sign-in",
		881.7f, 671.13f, 35.58f, 14.0f, CSG_ONB_EV_CANCEL_SIGN_IN, CSG_ONB_EVMASK_CLICK
	},
	/* Step 9: Interface Layout */
	{
		CSG_ONB_NODE_LAYOUT_GROUP, CSG_ONB_NODE_BRAND_SHELL, "div", "general-interface-layout",
		"csg-layout-radiogroup", "",
		14.0f, 685.0f, 1786.0f, 88.69f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_KNOWLEDGE, CSG_ONB_NODE_LAYOUT_GROUP, "div", "project4kMode",
		"csg-layout-card", "",
		14.0f, 685.0f, 1786.0f, 88.69f, 0, 0
	},
	{
		CSG_ONB_NODE_LAYOUT_KNOWLEDGE_LBL, CSG_ONB_NODE_LAYOUT_KNOWLEDGE, "span", "mode-option-non-technical",
		"font-semibold text-foreground", "Knowledge Work",
		14.0f, 685.0f, 887.75f, 88.69f, CSG_ONB_EV_SELECT_LAYOUT_KNOWLEDGE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_LAYOUT_SWE_LBL, CSG_ONB_NODE_LAYOUT_KNOWLEDGE, "span", "mode-option-developer",
		"font-semibold text-foreground", "Software Engineering",
		912.25f, 685.0f, 887.75f, 88.69f, CSG_ONB_EV_SELECT_LAYOUT_SWE, CSG_ONB_EVMASK_CLICK
	},
	/* Step 7: Terms & Telemetry Opt-In */
	{
		CSG_ONB_NODE_TERMS_BODY, CSG_ONB_NODE_BRAND_SHELL, "div", "post-onboarding-terms-body",
		"flex-1 min-h-0 overflow-y-auto", "Terms of Service & Data Use",
		14.0f, 794.69f, 1786.0f, 14.0f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_ROW, CSG_ONB_NODE_TERMS_BODY, "div", "account-telemetry",
		"csg-setting-row", "Enable telemetry",
		33.0f, 846.69f, 1748.0f, 50.75f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, CSG_ONB_NODE_TELEMETRY_ROW, "div", "telemetry-setting-row",
		"csg-setting-row", "Enable telemetry",
		33.0f, 846.69f, 1748.0f, 49.75f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_TOOLTIP, CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, "span", "telemetry-switch-tooltip-anchor",
		"text-xs text-muted-foreground", "Telemetry preference",
		1732.0f, 861.06f, 38.5f, 21.0f, 0, 0
	},
	{
		CSG_ONB_NODE_TELEMETRY_SW_ANCHOR, CSG_ONB_NODE_TELEMETRY_ROW_ANCHOR, "button", "telemetry-switch",
		"csg-switch", "",
		1732.0f, 861.06f, 38.5f, 21.0f, CSG_ONB_EV_TELEMETRY_SWITCH_ANCHOR, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_MARKETING_ROW, CSG_ONB_NODE_TERMS_BODY, "div", "account-marketing-emails",
		"csg-setting-row", "Marketing emails",
		33.0f, 909.44f, 1748.0f, 49.75f, 0, 0
	},
	/* Holiday Hat Card */
	{
		CSG_ONB_NODE_HOLIDAY_REGION, CSG_ONB_NODE_ROOT, "div", "holiday-hat-card-wrapper",
		"relative overflow-hidden", "",
		28.0f, 997.19f, 1758.0f, 95.25f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_CARD, CSG_ONB_NODE_HOLIDAY_REGION, "div", "holiday-hat-card",
		"rounded-t-2xl border border-border border-b-0 bg-card text-foreground", "",
		28.0f, 997.19f, 1758.0f, 95.25f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_TITLE, CSG_ONB_NODE_HOLIDAY_CARD, "div", "holiday-hat-title",
		"text-sm font-medium text-foreground", "A holiday reset, on us",
		80.0f, 1012.19f, 1661.0f, 14.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_SUBTITLE, CSG_ONB_NODE_HOLIDAY_CARD, "div", "holiday-hat-subtitle",
		"mt-0.5 text-xs text-muted-foreground", "Your Gemini usage limits have been reset!",
		80.0f, 1027.94f, 1661.0f, 14.0f, 0, 0
	},
	{
		CSG_ONB_NODE_HOLIDAY_DISMISS, CSG_ONB_NODE_HOLIDAY_CARD, "button", "holiday-hat-close-button",
		"agy-button agy-button-icon-sm bg-transparent text-muted-foreground", "",
		1751.5f, 1012.19f, 17.5f, 17.5f, CSG_ONB_EV_DISMISS_HOLIDAY, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_HOLIDAY_GOT_IT, CSG_ONB_NODE_HOLIDAY_CARD, "button", "holiday-hat-celebrate-button",
		"agy-button agy-button-xs bg-primary text-primary-foreground rounded-md", "Got it",
		80.0f, 1052.44f, 46.56f, 21.0f, CSG_ONB_EV_CLAIM_BANKED_RESET, CSG_ONB_EVMASK_CLICK
	},
	/* Banked Resets & Usage */
	{
		CSG_ONB_NODE_BANKED_RESETS_CARD, CSG_ONB_NODE_ROOT, "div", "banked-resets-section",
		"banked-vault-card", "Banked Resets",
		14.0f, 1113.44f, 1786.0f, 133.75f, CSG_ONB_EV_CLAIM_BANKED_RESET, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_ACCOUNT_NAME, CSG_ONB_NODE_BANKED_RESETS_CARD, "div", "banked-resets-count",
		"text-sm font-medium text-foreground", "0",
		41.75f, 1139.19f, 77.27f, 45.5f, 0, 0
	},
	{
		CSG_ONB_NODE_ACCOUNT_EMAIL, CSG_ONB_NODE_BANKED_RESETS_CARD, "button", "banked-resets-use-button",
		"agy-button bg-secondary text-secondary-foreground rounded-md", "Use reset",
		41.75f, 1196.94f, 75.31f, 24.5f, CSG_ONB_EV_CLAIM_BANKED_RESET, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_USAGE_REFRESH_BTN, CSG_ONB_NODE_BANKED_RESETS_CARD, "button", "settings-account-refresh-button",
		"agy-button bg-secondary text-secondary-foreground rounded-md",
		"Refresh plan and quota",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_ONB_EV_REFRESH_PLAN_QUOTA, CSG_ONB_EVMASK_CLICK
	},
	/* Update Nudge & Confirm Modal */
	{
		CSG_ONB_NODE_UPDATE_NUDGE_BTN, CSG_ONB_NODE_ROOT, "div", "manual-update-button",
		"csg-update-pill bg-primary text-primary-foreground rounded-full",
		"Update Available",
		14.0f, 1271.69f, 150.0f, 21.0f, CSG_ONB_EV_TRIGGER_UPDATE, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_UPDATE_MODAL_CANCEL, CSG_ONB_NODE_ROOT, "button", "update-confirm-modal-cancel",
		"csg-btn-secondary", "Cancel",
		272.59f, 1268.19f, 62.5f, 28.0f, CSG_ONB_EV_UPDATE_CONFIRM_CANCEL, CSG_ONB_EVMASK_CLICK
	},
	{
		CSG_ONB_NODE_UPDATE_MODAL_CONFIRM, CSG_ONB_NODE_ROOT, "button", "update-confirm-modal-confirm",
		"csg-btn-primary", "Restart to Update",
		345.59f, 1268.19f, 129.48f, 28.0f, CSG_ONB_EV_UPDATE_CONFIRM_APPLY, CSG_ONB_EVMASK_CLICK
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
	return "https://github.com/Fracital/Darkmatter/releases";
}

const csg_onb_provider_spec_t *csg_uikit_onboarding_providers(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_onb_providers) / sizeof(k_onb_providers[0]);
	}
	return k_onb_providers;
}

const csg_onb_provider_spec_t *csg_uikit_onboarding_find_provider(const char *id) {
	if (!id || id[0] == '\0') {
		return NULL;
	}
	size_t count = sizeof(k_onb_providers) / sizeof(k_onb_providers[0]);
	for (size_t i = 0; i < count; i++) {
		if (strcmp(k_onb_providers[i].id, id) == 0) {
			return &k_onb_providers[i];
		}
	}
	return NULL;
}

const csg_onb_defaults_t *csg_uikit_onboarding_defaults(void) {
	return &k_onb_defaults;
}

bool csg_uikit_onboarding_provider_is_available(
	const csg_onb_provider_spec_t *provider,
	bool is_desktop
) {
	if (!provider) {
		return false;
	}
	if (is_desktop) {
		return true;
	}
	return !provider->requires_desktop && provider->web_ready;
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
