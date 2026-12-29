#include "uikit/accounts/csg_uikit_accounts.h"

#include <stdio.h>
#include <string.h>

/*
 * Static-const DOM node table for the Antigravity Account Switching,
 * Primary Account, Multi-Provider Sign-In, Quota/Reset, BeyondCorp PAC,
 * and WebAuthn/caBLEv2 surfaces.
 *
 * Provenance legend:
 *   CAPTURED: rect and/or classes grounded directly in parity/dom/geometry.json,
 *             parity/dom/menus/diffs/08_settings_modal.json,
 *             parity/reverse/bundles/main.js, or parity/reverse/asar/dist/.
 *   DESIGN:   rect synthesized from Antigravity layout tokens inside the
 *             captured 1024x786 settings modal content column (x=715, w=624).
 */
static const csg_uikit_node_t k_accounts_nodes[] = {
	/* 1: Root viewport (CAPTURED: geometry.json[0]) */
	{
		CSG_ACCT_NODE_ROOT, 0, "div", "agy-accounts-root",
		"relative w-screen h-[100dvh] bg-background text-foreground",
		NULL, 0.00f, 0.00f, 1829.00f, 983.00f, 0, 0
	},
	/* 2: Modal presentation scrim (CAPTURED: 08_settings_modal.json diff.added[0]) */
	{
		CSG_ACCT_NODE_SCRIM, CSG_ACCT_NODE_ROOT, "div", "agy-accounts-scrim",
		"fixed inset-0 bg-scrim flex items-center justify-center",
		NULL, 0.00f, 0.00f, 1829.00f, 983.00f, 0, 0
	},
	/* 3: Settings/Accounts dialog container (CAPTURED: 08_settings_modal.json diff.added[1]) */
	{
		CSG_ACCT_NODE_DIALOG, CSG_ACCT_NODE_SCRIM, "div", "agy-accounts-dialog",
		"agy-dialog relative flex rounded-2xl border border-card-border bg-card overflow-hidden",
		NULL, 402.50f, 98.50f, 1024.00f, 786.00f, 0, 0
	},
	/* 4: Dialog close button (CAPTURED: 08_settings_modal.json diff.added[2]) */
	{
		CSG_ACCT_NODE_BTN_CLOSE, CSG_ACCT_NODE_DIALOG, "button", "agy-accounts-close",
		"agy-button agy-button-icon-sm absolute rounded-md text-muted-foreground hover:text-foreground",
		"Close", 1381.50f, 115.50f, 28.00f, 28.00f,
		CSG_ACCT_EV_CLOSE, CSG_ACCT_EVMASK_CLICK
	},

	/* 5: Left sidebar inside modal (CAPTURED: 08_settings_modal.json inside 1px dialog border) */
	{
		CSG_ACCT_NODE_SIDEBAR, CSG_ACCT_NODE_DIALOG, "aside", "agy-accounts-sidebar",
		"flex flex-col bg-sidebar border-r border-border",
		NULL, 403.50f, 99.50f, 224.00f, 784.00f, 0, 0
	},
	/* 6: Search settings combobox (CAPTURED: 08_settings_modal.json diff.added[3]) */
	{
		CSG_ACCT_NODE_SEARCH_INPUT, CSG_ACCT_NODE_SIDEBAR, "input", "agy-accounts-search",
		"rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-placeholder",
		NULL, 412.50f, 112.50f, 206.00f, 32.00f,
		CSG_ACCT_EV_SEARCH_INPUT, CSG_ACCT_EVMASK_INPUT
	},
	/* 7: Usage nav item (CAPTURED: 08_settings_modal.json diff.added[12]) */
	{
		CSG_ACCT_NODE_NAV_USAGE, CSG_ACCT_NODE_SIDEBAR, "button", "settings-nav-item-Usage",
		"flex items-center gap-2 mx-2 px-2 py-1.5 rounded-lg text-sm text-secondary-foreground hover:bg-sidebar-muted",
		"Usage", 411.50f, 220.44f, 207.00f, 28.00f,
		CSG_ACCT_EV_TAB_USAGE, CSG_ACCT_EVMASK_CLICK
	},
	/* 8: Account nav item (DESIGN slot inside sidebar, CAPTURED testid main.js L14302) */
	{
		CSG_ACCT_NODE_NAV_ACCOUNT, CSG_ACCT_NODE_SIDEBAR, "button", "settings-nav-item-Account-tab",
		"flex items-center gap-2 mx-2 px-2 py-1.5 rounded-lg text-sm bg-sidebar-secondary text-foreground",
		"Accounts", 411.50f, 188.44f, 207.00f, 28.00f,
		CSG_ACCT_EV_TAB_ACCOUNT, CSG_ACCT_EVMASK_CLICK
	},
	/* 9: Providers sign-in nav item (DESIGN slot inside sidebar) */
	{
		CSG_ACCT_NODE_NAV_PROVIDERS, CSG_ACCT_NODE_SIDEBAR, "button", "settings-nav-item-Providers",
		"flex items-center gap-2 mx-2 px-2 py-1.5 rounded-lg text-sm text-secondary-foreground hover:bg-sidebar-muted",
		"Providers", 411.50f, 252.44f, 207.00f, 28.00f,
		CSG_ACCT_EV_TAB_PROVIDERS, CSG_ACCT_EVMASK_CLICK
	},
	/* 10: Security, BeyondCorp PAC & WebAuthn nav item (DESIGN slot inside sidebar) */
	{
		CSG_ACCT_NODE_NAV_SECURITY, CSG_ACCT_NODE_SIDEBAR, "button", "settings-nav-item-Security",
		"flex items-center gap-2 mx-2 px-2 py-1.5 rounded-lg text-sm text-secondary-foreground hover:bg-sidebar-muted",
		"Security & PAC", 411.50f, 284.44f, 207.00f, 28.00f,
		CSG_ACCT_EV_TAB_SECURITY, CSG_ACCT_EVMASK_CLICK
	},
	/* 11: Sidebar footer profile button (CAPTURED: 08_settings_modal.json diff.moved[0].after & main.js L14302) */
	{
		CSG_ACCT_NODE_PROFILE_BTN, CSG_ACCT_NODE_SIDEBAR, "button", "settings-nav-item-Account",
		"flex items-center gap-2 group mx-2 px-2 py-1.5 rounded-lg cursor-pointer border-none text-left bg-sidebar-secondary",
		NULL, 411.50f, 828.50f, 208.00f, 48.00f,
		CSG_ACCT_EV_TAB_ACCOUNT, CSG_ACCT_EVMASK_CLICK
	},
	/* 12: Profile 28x28 avatar (CAPTURED: main.js $Gc size:28) */
	{
		CSG_ACCT_NODE_PROFILE_AVATAR, CSG_ACCT_NODE_PROFILE_BTN, "div", "agy-profile-avatar",
		"flex-none flex items-center justify-center rounded-full bg-sidebar-secondary text-secondary-foreground",
		"TT", 419.50f, 838.50f, 28.00f, 28.00f, 0, 0
	},
	/* 13: Profile display name (CAPTURED: 08_settings_modal.json diff.added[21]) */
	{
		CSG_ACCT_NODE_PROFILE_NAME, CSG_ACCT_NODE_PROFILE_BTN, "span", "agy-profile-name",
		"text-foreground truncate select-none",
		"Tickle Tipson", 455.50f, 834.50f, 156.00f, 20.00f, 0, 0
	},
	/* 14: Profile email (CAPTURED: 08_settings_modal.json diff.added[22]) */
	{
		CSG_ACCT_NODE_PROFILE_EMAIL, CSG_ACCT_NODE_PROFILE_BTN, "span", "agy-profile-email",
		"text-sm text-muted-foreground truncate select-none",
		"tickletickets@outlook.com", 455.50f, 854.50f, 156.00f, 16.00f, 0, 0
	},

	/* 15: Main scrollable content pane (CAPTURED: 08_settings_modal.json inside 1px dialog border) */
	{
		CSG_ACCT_NODE_CONTENT, CSG_ACCT_NODE_DIALOG, "main", "agy-accounts-content",
		"flex-1 h-full overflow-y-auto p-6 flex flex-col gap-6",
		NULL, 627.50f, 99.50f, 798.00f, 784.00f, 0, 0
	},
	/* 16: Pane header container (CAPTURED: 08_settings_modal.json diff.added[23]) */
	{
		CSG_ACCT_NODE_HEADER, CSG_ACCT_NODE_CONTENT, "header", "agy-accounts-header",
		"flex flex-col gap-1 w-full",
		NULL, 707.00f, 124.50f, 624.00f, 72.00f, 0, 0
	},
	/* 17: Pane heading (CAPTURED: 08_settings_modal.json diff.added[23]) */
	{
		CSG_ACCT_NODE_TITLE, CSG_ACCT_NODE_HEADER, "h2", "agy-accounts-title",
		"text-2xl m-0 font-medium truncate text-foreground",
		"Account", 707.00f, 124.50f, 88.83f, 28.00f, 0, 0
	},
	/* 18: Refresh button (CAPTURED: main.js L14535 settings-account-refresh-button) */
	{
		CSG_ACCT_NODE_REFRESH_BTN, CSG_ACCT_NODE_HEADER, "button", "settings-account-refresh-button",
		"agy-button agy-button-icon-lg rounded-md text-muted-foreground hover:text-foreground",
		"Refresh", 803.83f, 124.50f, 28.00f, 28.00f,
		CSG_ACCT_EV_REFRESH_USAGE, CSG_ACCT_EVMASK_CLICK
	},
	/* 19: Pane subtitle (CAPTURED: 08_settings_modal.json diff.added[24]) */
	{
		CSG_ACCT_NODE_SUBTITLE, CSG_ACCT_NODE_HEADER, "div", "agy-accounts-subtitle",
		"text-muted-foreground text-sm",
		"Manage your primary Darkmatter account, rotation pool, provider sign-ins, and quota.",
		707.00f, 156.50f, 624.00f, 40.00f, 0, 0
	},

	/* 20: Primary Antigravity Account & Plan card (CAPTURED: main.js vKc #account-plan & #account-email) */
	{
		CSG_ACCT_NODE_PRIMARY_SECTION, CSG_ACCT_NODE_CONTENT, "section", "account-plan",
		"rounded-xl border border-card-border bg-card flex flex-col divide-y divide-border",
		NULL, 707.00f, 255.34f, 624.00f, 208.09f, 0, 0
	},
	/* 21: Plan row */
	{
		CSG_ACCT_NODE_PRIMARY_PLAN_ROW, CSG_ACCT_NODE_PRIMARY_SECTION, "div", "account-plan-row",
		"flex items-center justify-between px-4 py-3",
		"Your plan: Google AI Ultra", 708.00f, 256.34f, 622.00f, 80.63f, 0, 0
	},
	/* 22: Primary role indicator badge (@infra CSG_ROLE_PRIMARY) */
	{
		CSG_ACCT_NODE_PRIMARY_ROLE_BADGE, CSG_ACCT_NODE_PRIMARY_PLAN_ROW, "span", "account-primary-badge",
		"inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-primary text-primary-foreground",
		"IDE PRIMARY", 1217.09f, 286.19f, 96.91f, 19.94f,
		CSG_ACCT_EV_SELECT_FOR_IDE, CSG_ACCT_EVMASK_CLICK
	},
	/* 23: Primary email & sign-out row (CAPTURED: main.js vKc #account-email) */
	{
		CSG_ACCT_NODE_PRIMARY_EMAIL_ROW, CSG_ACCT_NODE_PRIMARY_SECTION, "div", "account-email",
		"flex items-center justify-between px-4 py-3",
		"tickletickets@outlook.com", 708.00f, 336.97f, 622.00f, 63.23f, 0, 0
	},
	/* 24: Sign out button */
	{
		CSG_ACCT_NODE_PRIMARY_SIGNOUT_BTN, CSG_ACCT_NODE_PRIMARY_EMAIL_ROW, "button", "account-signout-button",
		"agy-button rounded px-3 py-1 text-sm bg-secondary text-foreground hover:bg-muted",
		"Sign out", 1245.95f, 354.08f, 68.05f, 28.00f,
		CSG_ACCT_EV_SIGN_OUT, CSG_ACCT_EVMASK_CLICK
	},
	/* 25: Referral row (CAPTURED: main.js vKc #account-referral) */
	{
		CSG_ACCT_NODE_REFERRAL_ROW, CSG_ACCT_NODE_PRIMARY_SECTION, "div", "account-referral",
		"flex items-center justify-between px-4 py-3",
		"Invite colleagues to Google AI Ultra", 708.00f, 400.20f, 622.00f, 62.23f, 0, 0
	},
	/* 26: Referral button (CAPTURED: main.js L14537 g1-referral-invite-button) */
	{
		CSG_ACCT_NODE_REFERRAL_BTN, CSG_ACCT_NODE_REFERRAL_ROW, "button", "g1-referral-invite-button",
		"agy-button rounded px-3 py-1 text-sm bg-secondary text-foreground",
		"Invite", 1261.31f, 417.31f, 52.69f, 28.00f, 0, 0
	},

	/* 27: Account Switcher & Rotation Pool (DESIGN inside captured 624px content column) */
	{
		CSG_ACCT_NODE_SWITCHER_SECTION, CSG_ACCT_NODE_CONTENT, "section", "agy-account-switcher",
		"rounded-xl border border-card-border bg-card flex flex-col gap-2 p-4",
		NULL, 707.00f, 516.28f, 624.00f, 106.63f, 0, 0
	},
	/* 28: Auto-switch toggle row (CAPTURED bridge: agyAccountBridge.setAutoSwitch) */
	{
		CSG_ACCT_NODE_AUTO_SWITCH_ROW, CSG_ACCT_NODE_SWITCHER_SECTION, "div", "agy-auto-switch-row",
		"flex items-center justify-between",
		"Auto-rotate inference quota below floor (5%)", 708.00f, 517.28f, 622.00f, 80.63f, 0, 0
	},
	/* 29: Auto-switch toggle button */
	{
		CSG_ACCT_NODE_AUTO_SWITCH_TOGGLE, CSG_ACCT_NODE_AUTO_SWITCH_ROW, "button", "agy-auto-switch-toggle",
		"agy-switch rounded-full bg-primary",
		"On", 1276.00f, 546.09f, 38.00f, 22.00f,
		CSG_ACCT_EV_TOGGLE_AUTO_SWITCH, CSG_ACCT_EVMASK_CLICK
	},
	/* 30: Data-driven account pool list */
	{
		CSG_ACCT_NODE_POOL_LIST, CSG_ACCT_NODE_SWITCHER_SECTION, "div", "agy-account-pool-list",
		"flex flex-col gap-2",
		NULL, 708.00f, 597.91f, 622.00f, 24.00f, 0, 0
	},
	/* 31: Primary account pool row */
	{
		CSG_ACCT_NODE_POOL_ROW_PRIMARY, CSG_ACCT_NODE_POOL_LIST, "div", "agy-pool-row-primary",
		"flex items-center justify-between rounded-lg border border-primary bg-muted px-3 py-2",
		"tickletickets@outlook.com [PRIMARY | active]", 724.0f, 609.91f, 590.0f, 88.27f, 0, 0
	},
	/* 32: Rotation account pool row */
	{
		CSG_ACCT_NODE_POOL_ROW_ROTATION, CSG_ACCT_NODE_POOL_LIST, "div", "agy-pool-row-rotation",
		"flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2",
		"rotation@gmail.com [ROTATION | active]", 724.0f, 706.17f, 590.0f, 130.5f, 0, 0
	},
	/* 33: Promote to Primary button (calls csg_accounts_set_primary) */
	{
		CSG_ACCT_NODE_BTN_SET_PRIMARY, CSG_ACCT_NODE_POOL_ROW_ROTATION, "button", "agy-btn-set-primary",
		"agy-button rounded px-2.5 py-1 text-xs bg-primary text-primary-foreground",
		"Set Primary", 968.23f, 757.42f, 86.69f, 28.0f,
		CSG_ACCT_EV_SET_PRIMARY, CSG_ACCT_EVMASK_CLICK
	},
	/* 34: Claim Banked Reset button (calls csg_accounts_claim_banked_reset) */
	{
		CSG_ACCT_NODE_BTN_CLAIM_RESET, CSG_ACCT_NODE_POOL_ROW_ROTATION, "button", "agy-btn-claim-reset",
		"agy-button rounded px-2.5 py-1 text-xs bg-secondary text-foreground",
		"Claim Reset", 1062.92f, 757.42f, 89.36f, 28.0f,
		CSG_ACCT_EV_CLAIM_BANKED_RESET, CSG_ACCT_EVMASK_CLICK
	},
	/* 35: Disable/enable account button (agyAccountBridge.disableProfile / enableProfile) */
	{
		CSG_ACCT_NODE_BTN_TOGGLE_DISABLE, CSG_ACCT_NODE_POOL_ROW_ROTATION, "button", "agy-btn-toggle-disable",
		"agy-button rounded px-2 py-1 text-xs bg-secondary text-secondary-foreground",
		"Disable", 1160.28f, 757.42f, 64.03f, 28.0f,
		CSG_ACCT_EV_TOGGLE_DISABLE, CSG_ACCT_EVMASK_CLICK
	},
	/* 36: Remove account button (agyAccountBridge.removeProfile) */
	{
		CSG_ACCT_NODE_BTN_REMOVE_ACCT, CSG_ACCT_NODE_POOL_ROW_ROTATION, "button", "agy-btn-remove-account",
		"agy-button rounded px-2 py-1 text-xs text-error",
		"Remove", 1232.31f, 757.42f, 68.69f, 28.0f,
		CSG_ACCT_EV_REMOVE_ACCOUNT, CSG_ACCT_EVMASK_CLICK
	},

	/* 37..56: Hidden-tab panels on initial load (Providers, Usage, BeyondCorp PAC, WebAuthn) -> 0,0,0,0 until tab selected */
	{
		CSG_ACCT_NODE_PROVIDERS_SECTION, CSG_ACCT_NODE_CONTENT, "section", "agy-providers-grid",
		"grid grid-cols-2 gap-3 w-full",
		NULL, 707.00f, 1523.92f, 624.00f, 550.92f, 0, 0
	},
	/* 38: Google Antigravity OAuth sign-in */
	{
		CSG_ACCT_NODE_PROV_ANTIGRAVITY, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-antigravity",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"Google OAuth (Loopback PKCE S256)", 707.00f, 1523.92f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY, CSG_ACCT_EVMASK_CLICK
	},
	/* 39: Gemini CLI OAuth sign-in */
	{
		CSG_ACCT_NODE_PROV_GEMINI_CLI, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-gemini-cli",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"Gemini CLI (Loopback PKCE S256)", 1025.00f, 1523.92f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_GEMINI_CLI, CSG_ACCT_EVMASK_CLICK
	},
	/* 40: Google AI Studio sign-in / web session capture */
	{
		CSG_ACCT_NODE_PROV_AI_STUDIO, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-ai-studio",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"Google AI Studio (API Key / Web Session)", 707.00f, 1669.00f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_AI_STUDIO, CSG_ACCT_EVMASK_CLICK
	},
	/* 41: Claude Code / Desktop OAuth sign-in */
	{
		CSG_ACCT_NODE_PROV_CLAUDE, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-claude-code",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"Claude Code & Desktop (Code-Copy PKCE)", 1025.00f, 1669.00f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_CLAUDE, CSG_ACCT_EVMASK_CLICK
	},
	/* 42: ChatGPT Web sign-in (preload.js signInChatGptWeb) */
	{
		CSG_ACCT_NODE_PROV_CHATGPT, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-chatgpt-web",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"ChatGPT Web (Browser Session Capture)", 707.00f, 1814.08f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_CHATGPT, CSG_ACCT_EVMASK_CLICK
	},
	/* 43: MiniMax Agent device-code PKCE sign-in */
	{
		CSG_ACCT_NODE_PROV_MINIMAX, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-minimax-code",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"MiniMax Agent (Device Code PKCE)", 1025.00f, 1814.08f, 306.00f, 133.08f,
		CSG_ACCT_EV_SIGN_IN_MINIMAX, CSG_ACCT_EVMASK_CLICK
	},
	/* 44: OpenCode sign-in */
	{
		CSG_ACCT_NODE_PROV_OPENCODE, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-opencode",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"OpenCode (API Key / Bearer)", 707.00f, 1959.16f, 306.00f, 115.69f,
		CSG_ACCT_EV_SIGN_IN_OPENCODE, CSG_ACCT_EVMASK_CLICK
	},
	/* 45: Freebuff sign-in */
	{
		CSG_ACCT_NODE_PROV_FREEBUFF, CSG_ACCT_NODE_PROVIDERS_SECTION, "button", "provider-signin-freebuff",
		"agy-provider-card rounded-xl border border-card-border bg-card p-3 text-left",
		"Freebuff (API Key / Bearer)", 1025.00f, 1959.16f, 306.00f, 115.69f,
		CSG_ACCT_EV_SIGN_IN_FREEBUFF, CSG_ACCT_EVMASK_CLICK
	},

	/* 46: Usage & Model Quota section (CAPTURED: pane_usage.png; hidden until Usage tab active) */
	{
		CSG_ACCT_NODE_QUOTA_SECTION, CSG_ACCT_NODE_CONTENT, "section", "agy-quota-section",
		"rounded-xl border border-card-border bg-card flex flex-col divide-y divide-border",
		NULL, 707.00f, 1081.77f, 624.00f, 134.63f, 0, 0
	},
	/* 47: AI credit overages toggle (CAPTURED: pane_usage.png) */
	{
		CSG_ACCT_NODE_QUOTA_OVERAGES_TOGGLE, CSG_ACCT_NODE_QUOTA_SECTION, "button", "agy-quota-overages-toggle",
		"flex items-center justify-between px-4 py-3 text-left",
		"Enable AI credit overages", 1276.00f, 1111.58f, 38.00f, 22.00f,
		CSG_ACCT_EV_TOGGLE_OVERAGES, CSG_ACCT_EVMASK_CLICK
	},
	/* 48: Gemini Models weekly/5h quota row (CAPTURED: pane_usage.png) */
	{
		CSG_ACCT_NODE_QUOTA_GEMINI_ROW, CSG_ACCT_NODE_QUOTA_SECTION, "div", "agy-quota-gemini-row",
		"flex items-center justify-between px-4 py-3",
		"Gemini Models: Weekly Limit Remaining 100%", 708.00f, 1270.23f, 622.00f, 47.00f,
		CSG_ACCT_EV_SELECT_FOR_INFERENCE, CSG_ACCT_EVMASK_CLICK
	},
	/* 49: Claude & GPT models weekly/5h quota row (CAPTURED: pane_usage.png) */
	{
		CSG_ACCT_NODE_QUOTA_CLAUDE_ROW, CSG_ACCT_NODE_QUOTA_SECTION, "div", "agy-quota-claude-row",
		"flex items-center justify-between px-4 py-3",
		"Claude and GPT models: Weekly Limit Remaining 100%", 708.00f, 1418.08f, 622.00f, 46.00f,
		CSG_ACCT_EV_SELECT_FOR_INFERENCE, CSG_ACCT_EVMASK_CLICK
	},

	/* 50: BeyondCorp PAC proxy auto-config section (CAPTURED: beyondcorpPac.js; hidden until Security tab active) */
	{
		CSG_ACCT_NODE_PAC_SECTION, CSG_ACCT_NODE_CONTENT, "section", "agy-beyondcorp-pac",
		"rounded-xl border border-card-border bg-card p-4 flex items-center justify-between",
		NULL, 707.00f, 2133.69f, 624.00f, 116.41f, 0, 0
	},
	/* 51: BeyondCorp PAC status readout */
	{
		CSG_ACCT_NODE_PAC_STATUS_ROW, CSG_ACCT_NODE_PAC_SECTION, "div", "agy-beyondcorp-pac-status",
		"flex flex-col gap-0.5 text-sm",
		"BeyondCorp PAC: beyondcorp_bundled.pac.js (persist:hub-browser-anonymous)",
		708.00f, 2134.69f, 622.00f, 114.41f, 0, 0
	},
	/* 52: BeyondCorp PAC rescan button */
	{
		CSG_ACCT_NODE_PAC_RELOAD_BTN, CSG_ACCT_NODE_PAC_SECTION, "button", "agy-beyondcorp-pac-reload",
		"agy-button rounded px-3 py-1 text-sm bg-secondary text-foreground",
		"Rescan PAC", 1222.19f, 2177.89f, 91.81f, 28.00f,
		CSG_ACCT_EV_PAC_RELOAD, CSG_ACCT_EVMASK_CLICK
	},

	/* 53: WebAuthn, Passkey, caBLEv2 & Chrome Cookie Import (CAPTURED: webauthn.js, cablev2.js) */
	{
		CSG_ACCT_NODE_WEBAUTHN_SECTION, CSG_ACCT_NODE_CONTENT, "section", "agy-webauthn-section",
		"rounded-xl border border-card-border bg-card flex flex-col divide-y divide-border",
		NULL, 707.00f, 2302.94f, 624.00f, 225.48f, 0, 0
	},
	/* 54: caBLEv2 Hybrid Transport row */
	{
		CSG_ACCT_NODE_WEBAUTHN_CABLE_ROW, CSG_ACCT_NODE_WEBAUTHN_SECTION, "div", "agy-webauthn-cable-row",
		"flex items-center justify-between px-4 py-3",
		"WebAuthn Passkey (caBLEv2 FIDO:/ Hybrid Transport)",
		708.00f, 2303.94f, 622.00f, 80.63f, 0, 0
	},
	/* 55: Show caBLEv2 QR modal button */
	{
		CSG_ACCT_NODE_WEBAUTHN_QR_BTN, CSG_ACCT_NODE_WEBAUTHN_CABLE_ROW, "button", "agy-webauthn-qr-btn",
		"agy-button rounded px-3 py-1 text-sm bg-secondary text-foreground",
		"Show Passkey QR", 1189.95f, 2329.75f, 124.05f, 28.00f,
		CSG_ACCT_EV_WEBAUTHN_CABLE_QR, CSG_ACCT_EVMASK_CLICK
	},
	/* 56: Chrome Cookie Import row (CAPTURED: chromeCookieImporter.js) */
	{
		CSG_ACCT_NODE_COOKIE_IMPORT_ROW, CSG_ACCT_NODE_WEBAUTHN_SECTION, "div", "agy-cookie-import-row",
		"flex items-center justify-between px-4 py-3 text-sm text-secondary-foreground",
		"Chrome Cookie Import (CDP / SQLite decryptor)",
		708.00f, 2447.80f, 622.00f, 79.63f, 0, 0
	},

	/* 57: Account Privacy & Delete Data (CAPTURED: main.js L14523-14545) */
	{
		CSG_ACCT_NODE_PRIVACY_SECTION, CSG_ACCT_NODE_CONTENT, "section", "account-delete-data",
		"rounded-xl border border-card-border bg-card p-4 flex items-center justify-between",
		"Delete all user data", 708.00f, 803.22f, 622.00f, 62.23f, 0, 0
	},
	/* 58: Delete all user data button (CAPTURED: main.js L14523 delete-all-user-data-button) */
	{
		CSG_ACCT_NODE_DELETE_DATA_BTN, CSG_ACCT_NODE_PRIVACY_SECTION, "button", "delete-all-user-data-button",
		"agy-button rounded px-3 py-1 text-sm bg-error text-primary-foreground",
		"Delete Data", 1226.63f, 820.33f, 87.38f, 28.00f,
		CSG_ACCT_EV_DELETE_ALL_DATA, CSG_ACCT_EVMASK_CLICK
	},

	/* 59: Main sidebar footer account row (CAPTURED: live.css:3969-4090 #agy-sidebar-profile-bar, 240x36) */
	{
		CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW, CSG_ACCT_NODE_ROOT, "button", "sidebar-account-footer-button",
		"agy-sidebar-account-btn flex items-center gap-2 rounded-lg px-2.5 py-1.5 w-full bg-transparent text-foreground hover:bg-sidebar-muted",
		NULL, 8.0f, 939.0f, 240.0f, 36.0f,
		CSG_ACCT_EV_OPEN_PROFILE_MENU, CSG_ACCT_EVMASK_CLICK
	},
	/* 60: Round 24x24 real avatar image (avatar.png, 128x128, 10256 B, sha256 8e9769ba...) */
	{
		CSG_ACCT_NODE_SIDEBAR_FOOTER_AVATAR, CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW, "img", "sidebar-account-avatar",
		"agy-sidebar-account-avatar shrink-0 rounded-full object-cover",
		NULL, 18.0f, 945.0f, 24.0f, 24.0f, 0, 0
	},
	/* 61: Primary display name (live.css:4049 font-size 13px, font-weight 400, line-height 1.25) */
	{
		CSG_ACCT_NODE_SIDEBAR_FOOTER_NAME, CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW, "span", "sidebar-account-name",
		"agy-sidebar-profile-name text-foreground truncate",
		"Darcy Reed", 50.0f, 949.0f, 76.0f, 16.0f, 0, 0
	},
	/* 62: Short plan tier suffix (live.css:4060 margin-left 5px) */
	{
		CSG_ACCT_NODE_SIDEBAR_FOOTER_TIER, CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW, "span", "sidebar-account-tier",
		"agy-sidebar-profile-plan text-muted-foreground shrink-0",
		" \xc2\xb7 Ultra", 131.0f, 949.0f, 48.0f, 16.0f, 0, 0
	},
	/* 63: Right-aligned downward chevron (live.css:4070 12x12, margin-left 4px) */
	{
		CSG_ACCT_NODE_SIDEBAR_FOOTER_CHEVRON, CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW, "span", "sidebar-account-chevron",
		"agy-sidebar-profile-chevron ml-auto text-muted-foreground shrink-0",
		NULL, 226.0f, 951.0f, 12.0f, 12.0f, 0, 0
	},
	/* 64: Profile dropdown popup menu (CAPTURED: live.css:4144 #agy-account-menu, hidden until PFP clicked) */
	{
		CSG_ACCT_NODE_ACCOUNT_MENU, CSG_ACCT_NODE_ROOT, "div", "agy-account-menu",
		"agy-account-menu rounded-xl border border-card-border bg-card",
		NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* 65: Sidebar footer Settings button sibling (CAPTURED: parity/dom/geometry.json[744] via sidebar_footer.html) */
	{
		CSG_ACCT_NODE_SETTINGS_BTN, CSG_ACCT_NODE_ROOT, "button", "settings-button",
		"agy-button agy-button-custom inline-flex items-center rounded-lg py-1.5 w-full bg-transparent text-foreground hover:bg-sidebar-muted",
		"Settings", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* 66: Account dropdown Settings action row (Wave 26c: verbatim live_rip/profile_dropdown.html) */
	{
		CSG_ACCT_NODE_ACCOUNT_MENU_SETTINGS, CSG_ACCT_NODE_ACCOUNT_MENU, "button", "account-menu-settings-button",
		"agy-menu-item",
		"Settings", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* 67: Account dropdown View Usage action row */
	{
		CSG_ACCT_NODE_ACCOUNT_MENU_USAGE, CSG_ACCT_NODE_ACCOUNT_MENU, "button", "account-menu-usage-button",
		"agy-menu-item",
		"View Usage", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* 68: Account dropdown Sync action row (opens QR Sync modal via csgOpenQrSync) */
	{
		CSG_ACCT_NODE_ACCOUNT_MENU_SYNC_BTN, CSG_ACCT_NODE_ACCOUNT_MENU, "button", "account-menu-sync-button",
		"agy-menu-item",
		"Sync", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* 69..73: Gemini CLI SVG gradient defs in web/ui/accounts/index.html */
	{
		CSG_ACCT_NODE_GCLI_BASE, CSG_ACCT_NODE_PROV_GEMINI_CLI, "lineargradient", "agy-gcli-base",
		"", NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		CSG_ACCT_NODE_GCLI_R, CSG_ACCT_NODE_PROV_GEMINI_CLI, "radialgradient", "agy-gcli-r",
		"", NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		CSG_ACCT_NODE_GCLI_Y, CSG_ACCT_NODE_PROV_GEMINI_CLI, "radialgradient", "agy-gcli-y",
		"", NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		CSG_ACCT_NODE_GCLI_G, CSG_ACCT_NODE_PROV_GEMINI_CLI, "radialgradient", "agy-gcli-g",
		"", NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		CSG_ACCT_NODE_GCLI_B, CSG_ACCT_NODE_PROV_GEMINI_CLI, "radialgradient", "agy-gcli-b",
		"", NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	/* 74: Settings slot target referenced by web/ui/accounts/profile_dropdown.js */
	{
		CSG_ACCT_NODE_SLOT_SETTINGS, CSG_ACCT_NODE_ROOT, "div", "csg-slot-settings",
		"", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	}
};

/* Exact resolved dark-mode CSS tokens from parity/css/custom_properties.json */
static const csg_uikit_token_t k_accounts_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--error",                "#de5555" },
	{ "--warning",              "#f3c949" },
	{ "--link",                 "#6a9fcb" },
	{ "--success",              "#7aae66" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--placeholder",          "#636470" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--card",                 "#131317" },
	{ "--card-border",          "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",              "#111114" },
	{ "--sidebar-secondary",    "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",        "rgb(255 255 255 / 0.048)" },
	{ "--scrim",                "rgb(0 0 0 / 0.64)" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",       "cubic-bezier(0.23, 1, 0.32, 1)" }
};

/* Static-const event bindings table */
static const csg_uikit_event_binding_t k_accounts_events[] = {
	{ CSG_ACCT_EV_CLOSE,                "click", "accounts.close" },
	{ CSG_ACCT_EV_SEARCH_INPUT,         "input", "accounts.search" },
	{ CSG_ACCT_EV_TAB_ACCOUNT,          "click", "accounts.tab.account" },
	{ CSG_ACCT_EV_TAB_USAGE,            "click", "accounts.tab.usage" },
	{ CSG_ACCT_EV_TAB_PROVIDERS,        "click", "accounts.tab.providers" },
	{ CSG_ACCT_EV_TAB_SECURITY,         "click", "accounts.tab.security" },
	{ CSG_ACCT_EV_REFRESH_USAGE,        "click", "accounts.usage.refresh" },
	{ CSG_ACCT_EV_SET_PRIMARY,          "click", "accounts.set_primary" },
	{ CSG_ACCT_EV_SELECT_FOR_IDE,       "click", "accounts.select_for_ide" },
	{ CSG_ACCT_EV_SELECT_FOR_INFERENCE, "click", "accounts.select_for_inference" },
	{ CSG_ACCT_EV_CLAIM_BANKED_RESET,   "click", "accounts.claim_banked_reset" },
	{ CSG_ACCT_EV_TOGGLE_AUTO_SWITCH,   "click", "accounts.set_auto_switch" },
	{ CSG_ACCT_EV_TOGGLE_DISABLE,       "click", "accounts.toggle_disable" },
	{ CSG_ACCT_EV_REMOVE_ACCOUNT,       "click", "accounts.remove" },
	{ CSG_ACCT_EV_SIGN_OUT,             "click", "accounts.sign_out" },
	{ CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY,  "click", "accounts.signin.antigravity" },
	{ CSG_ACCT_EV_SIGN_IN_GEMINI_CLI,   "click", "accounts.signin.gemini_cli" },
	{ CSG_ACCT_EV_SIGN_IN_AI_STUDIO,    "click", "accounts.signin.ai_studio" },
	{ CSG_ACCT_EV_SIGN_IN_CLAUDE,       "click", "accounts.signin.claude" },
	{ CSG_ACCT_EV_SIGN_IN_CHATGPT,      "click", "accounts.signin.chatgpt" },
	{ CSG_ACCT_EV_SIGN_IN_MINIMAX,      "click", "accounts.signin.minimax" },
	{ CSG_ACCT_EV_SIGN_IN_OPENCODE,     "click", "accounts.signin.opencode" },
	{ CSG_ACCT_EV_SIGN_IN_FREEBUFF,     "click", "accounts.signin.freebuff" },
	{ CSG_ACCT_EV_TOGGLE_OVERAGES,      "click", "accounts.usage.overages" },
	{ CSG_ACCT_EV_PAC_RELOAD,           "click", "accounts.pac.reload" },
	{ CSG_ACCT_EV_WEBAUTHN_CABLE_QR,    "click", "accounts.webauthn.cable_qr" },
	{ CSG_ACCT_EV_DELETE_ALL_DATA,      "click", "accounts.delete_all_data" },
	{ CSG_ACCT_EV_OPEN_PROFILE_MENU,    "click", "accounts.open_profile_menu" }
};

static const csg_uikit_surface_t k_accounts_surface = {
	.name        = "accounts",
	.nodes       = k_accounts_nodes,
	.node_count  = sizeof(k_accounts_nodes) / sizeof(k_accounts_nodes[0]),
	.tokens      = k_accounts_tokens,
	.token_count = sizeof(k_accounts_tokens) / sizeof(k_accounts_tokens[0]),
	.events      = k_accounts_events,
	.event_count = sizeof(k_accounts_events) / sizeof(k_accounts_events[0])
};

/*
 * Data-driven provider catalog: every @oauth provider in src/providers/csg_provider_table.c
 * plus ChatGPT Web from parity/reverse/asar/dist/preload.js (agyAccountBridge.signInChatGptWeb).
 * Every provider carries a verbatim untruncated inline SVG glyph from parity/reverse/bundles/main.js
 * rendered in the uniform 16x16 box with 8px gap.
 */
static const csg_uikit_account_provider_t k_account_providers[] = {
	{
		"antigravity", "Google OAuth", "signInAntigravityGoogle",
		"Loopback PKCE S256",
		"DarkmatterSyringeIcon", "0 0 400 400",
		"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z",
		(int)CSG_PROVIDER_ANTIGRAVITY, true,
		CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY
	},
	{
		"gemini-cli", "Gemini CLI", "signInAntigravityGoogle",
		"Loopback PKCE S256",
		"SparkIcon", "0 -960 960 960",
		"M480-100q-5.62,0-10.23-3.81t-6.62-9.81q-16.62-63.54-48.88-119.65T335.69-335.69T233.27-414.27T113.23-463.15q-5.62-2-9.42-6.62T100-480t3.81-10.23t9.42-6.62q63.92-16.62 120.04-48.88t102.42-78.58t78.58-102.42t48.88-120.04q2-5.62 6.42-9.42T480-860t10.12,3.81t6.12,9.42q17.23,63.92 49.5,120.04t78.58,102.42t102.42,78.58t120.04,48.88q5.62,2 9.42,6.62T860-480t-3.81,10.23t-9.42,6.62q-63.92,16.62-120.04,48.88T624.31-335.69T545.73-233.27T496.85-113.62q-2,6-6.62,9.81T480-100Z",
		(int)CSG_PROVIDER_GEMINI_CLI, true,
		CSG_ACCT_EV_SIGN_IN_GEMINI_CLI
	},
	{
		"ai-studio", "Google AI Studio", "signInAiStudioWeb",
		"API Key / Web Session",
		"AutoAwesomeIcon", "0 -960 960 960",
		"M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z",
		(int)CSG_PROVIDER_AI_STUDIO, false,
		CSG_ACCT_EV_SIGN_IN_AI_STUDIO
	},
	{
		"claude-code", "Claude Code & Desktop", "saveClaudeDesktopProfile",
		"Code-Copy PKCE S256",
		"SmartToyIcon", "0 -960 960 960",
		"M180-380q-41.92,0-70.96-29.04T80-480t29.04-70.96T180-580v-87.69q0-29.83 21.24-51.07T252.31-740H380q0-41.92 29.04-70.96T480-840t70.96,29.04T580-740H707.69q29.83,0 51.07,21.24T780-667.69V-580q41.92,0 70.96,29.04T880-480t-29.04,70.96T780-380v167.69q0,29.83-21.24,51.07T707.69-140H252.31q-29.83,0-51.07-21.24T180-212.31V-380Zm215.38-84.57Q410-479.14 410-499.95t-14.57-35.43T360.05-550t-35.43,14.57T310-500.05t14.57,35.43T359.95-450t35.43-14.57Zm240,0Q650-479.14 650-499.95t-14.57-35.43T600.05-550t-35.43,14.57T550-500.05t14.57,35.43T599.95-450t35.43-14.57ZM330-290H630v-60H330v60Zm-77.69,90H707.69q5.39,0 8.85-3.46t3.46-8.85V-667.69q0-5.39-3.46-8.85T707.69-680H252.31q-5.39,0-8.85,3.46T240-667.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM480-440Z",
		(int)CSG_PROVIDER_CLAUDE_CODE, false,
		CSG_ACCT_EV_SIGN_IN_CLAUDE
	},
	{
		"chatgpt-web", "ChatGPT Web", "signInChatGptWeb",
		"Browser Session Capture",
		"ChatIcon", "0 -960 960 960",
		"M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
		-1, false,
		CSG_ACCT_EV_SIGN_IN_CHATGPT
	},
	{
		"minimax-code", "MiniMax Agent", "signInMiniMaxDevice",
		"Device Code PKCE S256",
		"BoltIcon", "0 -960 960 960",
		"M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z",
		(int)CSG_PROVIDER_MINIMAX_CODE, false,
		CSG_ACCT_EV_SIGN_IN_MINIMAX
	},
	{
		"opencode", "OpenCode", "saveApiKeyProfile",
		"API Key / Bearer",
		"TerminalIcon", "0 -960 960 960",
		"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z",
		(int)CSG_PROVIDER_OPENCODE, false,
		CSG_ACCT_EV_SIGN_IN_OPENCODE
	},
	{
		"freebuff", "Freebuff", "saveApiKeyProfile",
		"API Key / Bearer",
		"CloudIcon", "0 -960 960 960",
		"M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z",
		(int)CSG_PROVIDER_FREEBUFF, false,
		CSG_ACCT_EV_SIGN_IN_FREEBUFF
	}
};

static const char *k_pac_extension_ids[2] = {
	"aihpiglmnhnhijdnjghpfnlledckkhja",
	"mnhjodcoklifmaholfognbdkgohlcbmg"
};

const csg_uikit_surface_t *csg_uikit_accounts_surface(void) {
	return &k_accounts_surface;
}

const csg_uikit_account_provider_t *csg_uikit_accounts_providers(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_account_providers) / sizeof(k_account_providers[0]);
	}
	return k_account_providers;
}

const csg_uikit_account_provider_t *csg_uikit_accounts_find_provider(const char *slug) {
	if (!slug || !slug[0]) {
		return NULL;
	}
	size_t n = sizeof(k_account_providers) / sizeof(k_account_providers[0]);
	for (size_t i = 0; i < n; ++i) {
		if (strcmp(k_account_providers[i].slug, slug) == 0) {
			return &k_account_providers[i];
		}
	}
	return NULL;
}

const char *csg_uikit_accounts_pac_extension_id(size_t index) {
	if (index >= 2) {
		return NULL;
	}
	return k_pac_extension_ids[index];
}

const char *csg_uikit_accounts_pac_filename(void) {
	return "beyondcorp_bundled.pac.js";
}

const char *csg_uikit_accounts_cable_qr_prefix(void) {
	return "FIDO:/";
}

bool csg_uikit_accounts_format_footer_label(
	const csg_account_store_t *store,
	char *out_name,
	size_t name_cap,
	char *out_tier,
	size_t tier_cap
) {
	if (!out_name || name_cap == 0 || !out_tier || tier_cap == 0) {
		return false;
	}
#ifndef CSG_WASM
	const csg_account_t *primary = store ? csg_accounts_select_for_ide(store) : NULL;
	if (!primary) {
		snprintf(out_name, name_cap, "%s", CSG_ACCT_DEFAULT_GUEST_NAME);
		snprintf(out_tier, tier_cap, "%s", CSG_ACCT_DEFAULT_GUEST_TIER);
		return false;
	}
	const char *name = primary->display_name[0] ? primary->display_name : primary->email;
	snprintf(out_name, name_cap, "%s", name);

	const char *short_tier = "Free";
	if (strstr(primary->plan_tier, "Ultra") != NULL) {
		short_tier = "Ultra";
	} else if (strstr(primary->plan_tier, "Pro") != NULL) {
		short_tier = "Pro";
	} else if (strstr(primary->plan_tier, "Plus") != NULL) {
		short_tier = "Plus";
	} else if (strstr(primary->plan_tier, "Enterprise") != NULL) {
		short_tier = "Enterprise";
	} else if (strstr(primary->plan_tier, "Puter") != NULL) {
		short_tier = "Puter";
	} else if (primary->plan_tier[0]) {
		short_tier = primary->plan_tier;
	}
	snprintf(out_tier, tier_cap, "%s", short_tier);
	return true;
#else
	(void)store;
	snprintf(out_name, name_cap, "%s", CSG_ACCT_DEFAULT_GUEST_NAME);
	snprintf(out_tier, tier_cap, "%s", CSG_ACCT_DEFAULT_GUEST_TIER);
	return false;
#endif
}

static bool build_provider_signin(
	csg_provider_id_t pid,
	const char *region,
	csg_uikit_accounts_action_result_t *out
) {
#ifndef CSG_WASM
	const csg_provider_spec_t *spec = csg_provider_get(pid);
	if (!spec) {
		snprintf(out->summary, sizeof(out->summary), "unknown provider id %d", (int)pid);
		return false;
	}
	if (spec->oauth.flow_kind == CSG_OAUTH_API_KEY_OR_BEARER) {
		snprintf(out->summary, sizeof(out->summary),
		         "%s uses API key / web session auth (%s)",
		         spec->display_name, spec->default_base_url);
		return true;
	}
	int rc = csg_oauth_build_auth_request(
		pid,
		43177u,
		"csg-uikit-state-01",
		"csg-uikit-pkce-verifier-0123456789abcdefghijklmnopqrstuvwxyz",
		region ? region : "",
		&out->oauth_req
	);
	if (rc != 0) {
		snprintf(out->summary, sizeof(out->summary),
		         "oauth build failed for %s (rc=%d)", spec->slug, rc);
		return false;
	}
	out->has_oauth_req = true;
	snprintf(out->summary, sizeof(out->summary),
	         "oauth ready for %.48s (%.110s)", spec->display_name,
	         out->oauth_req.auth_url[0] ? out->oauth_req.auth_url : spec->oauth.auth_url);
	return true;
#else
	(void)pid;
	(void)region;
	snprintf(out->summary, sizeof(out->summary), "oauth sign-in handled by host");
	return false;
#endif
}

bool csg_uikit_accounts_dispatch_event(
	csg_account_store_t *store,
	csg_accounts_event_id_t event_id,
	const char *payload,
	int64_t now_sec,
	csg_uikit_accounts_action_result_t *out
) {
	if (!out) {
		return false;
	}
	memset(out, 0, sizeof(*out));
	out->event_id = event_id;

	switch (event_id) {
	case CSG_ACCT_EV_SET_PRIMARY: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store || !payload || !payload[0]) {
			snprintf(out->summary, sizeof(out->summary), "set_primary: missing store or account_id");
			return false;
		}
		out->ok = csg_accounts_set_primary(store, payload);
		if (out->ok) {
			const csg_account_t *p = csg_accounts_select_for_ide(store);
			snprintf(out->summary, sizeof(out->summary),
			         "primary=%s role=%s",
			         p ? p->email : payload,
			         p ? csg_account_role_name(p->role) : "primary");
		} else {
			snprintf(out->summary, sizeof(out->summary), "set_primary: not found (%s)", payload);
		}
		return out->ok;
#else
		(void)store;
		snprintf(out->summary, sizeof(out->summary), "set_primary: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_SELECT_FOR_IDE: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store) {
			return false;
		}
		const csg_account_t *ide = csg_accounts_select_for_ide(store);
		out->selection.account = ide;
		out->selection.index = store->primary_index;
		out->selection.used_rotation = false;
		out->ok = (ide != NULL);
		snprintf(out->summary, sizeof(out->summary),
		         ide ? "ide_primary=%s" : "ide_primary=none",
		         ide ? ide->email : "");
		return out->ok;
#else
		(void)store;
		snprintf(out->summary, sizeof(out->summary), "select_for_ide: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_SELECT_FOR_INFERENCE: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store) {
			return false;
		}
		const char *model_id = (payload && payload[0]) ? payload : "gemini-neon-medium";
		out->selection = csg_accounts_select_for_inference(store, model_id, now_sec);
		out->ok = (out->selection.account != NULL);
		snprintf(out->summary, sizeof(out->summary),
		         "inference=%.64s rotated=%s reason=%.64s",
		         out->selection.account ? out->selection.account->email : "none",
		         out->selection.used_rotation ? "true" : "false",
		         out->selection.reason);
		return out->ok;
#else
		(void)store;
		(void)now_sec;
		snprintf(out->summary, sizeof(out->summary), "select_for_inference: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_CLAIM_BANKED_RESET: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store || !payload || !payload[0]) {
			snprintf(out->summary, sizeof(out->summary), "claim_banked_reset: missing payload");
			return false;
		}
		char acct_id[CSG_ACCT_ID_LEN];
		char model_id[CSG_MODEL_ID_LEN];
		const char *sep = strchr(payload, '|');
		if (!sep) {
			snprintf(acct_id, sizeof(acct_id), "%s", payload);
			snprintf(model_id, sizeof(model_id), "%s", "gemini-neon-medium");
		} else {
			size_t alen = (size_t)(sep - payload);
			if (alen >= sizeof(acct_id)) {
				alen = sizeof(acct_id) - 1;
			}
			memcpy(acct_id, payload, alen);
			acct_id[alen] = '\0';
			snprintf(model_id, sizeof(model_id), "%s", sep + 1);
		}
		out->ok = csg_accounts_claim_banked_reset(store, acct_id, model_id, now_sec);
		snprintf(out->summary, sizeof(out->summary),
		         "claim_banked_reset(%.48s, %.64s)=%s",
		         acct_id, model_id, out->ok ? "claimed" : "unavailable");
		return out->ok;
#else
		(void)store;
		(void)now_sec;
		snprintf(out->summary, sizeof(out->summary), "claim_banked_reset: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_TOGGLE_DISABLE: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store || !payload || !payload[0]) {
			return false;
		}
		csg_account_t *a = csg_accounts_find(store, payload);
		if (!a) {
			snprintf(out->summary, sizeof(out->summary), "toggle_disable: not found (%s)", payload);
			return false;
		}
		a->state = (a->state == CSG_ACCT_DISABLED) ? CSG_ACCT_ACTIVE : CSG_ACCT_DISABLED;
		out->ok = true;
		snprintf(out->summary, sizeof(out->summary),
		         "%s state=%s", a->email, csg_account_state_name(a->state));
		return true;
#else
		(void)store;
		snprintf(out->summary, sizeof(out->summary), "toggle_disable: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_REFRESH_USAGE: {
		out->handled = true;
#ifndef CSG_WASM
		if (!store) {
			return false;
		}
		char json_buf[512];
		size_t n = csg_usage_render_json(store, now_sec, json_buf, sizeof(json_buf));
		out->ok = (n > 0);
		snprintf(out->summary, sizeof(out->summary), "usage_json_bytes=%zu", n);
		return out->ok;
#else
		(void)store;
		(void)now_sec;
		snprintf(out->summary, sizeof(out->summary), "usage_refresh: handled by host");
		return false;
#endif
	}
	case CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_ANTIGRAVITY, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_GEMINI_CLI:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_GEMINI_CLI, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_AI_STUDIO:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_AI_STUDIO, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_CLAUDE:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_CLAUDE_CODE, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_CHATGPT:
		out->handled = true;
		out->ok = true;
		snprintf(out->summary, sizeof(out->summary),
		         "chatgpt-web sign-in routed via agyAccountBridge.signInChatGptWeb");
		return true;
	case CSG_ACCT_EV_SIGN_IN_MINIMAX:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_MINIMAX_CODE, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_OPENCODE:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_OPENCODE, payload, out);
		return out->ok;
	case CSG_ACCT_EV_SIGN_IN_FREEBUFF:
		out->handled = true;
		out->ok = build_provider_signin(CSG_PROVIDER_FREEBUFF, payload, out);
		return out->ok;
	case CSG_ACCT_EV_PAC_RELOAD:
		out->handled = true;
		out->ok = true;
		snprintf(out->summary, sizeof(out->summary),
		         "pac_rescan=%s ext=%s",
		         csg_uikit_accounts_pac_filename(),
		         csg_uikit_accounts_pac_extension_id(0));
		return true;
	case CSG_ACCT_EV_WEBAUTHN_CABLE_QR:
		out->handled = true;
		out->ok = true;
		snprintf(out->summary, sizeof(out->summary),
		         "webauthn_cable_qr prefix=%s channel=webauthn:cable-get-assertion",
		         csg_uikit_accounts_cable_qr_prefix());
		return true;
	case CSG_ACCT_EV_OPEN_PROFILE_MENU: {
		out->handled = true;
#ifndef CSG_WASM
		const csg_account_t *p = store ? csg_accounts_select_for_ide(store) : NULL;
		out->selection.account = p;
		out->selection.index = store ? store->primary_index : -1;
		out->ok = (p != NULL);
		snprintf(out->summary, sizeof(out->summary),
		         "profile_menu primary=%.64s",
		         p ? p->display_name : "none");
		return out->ok;
#else
		(void)store;
		snprintf(out->summary, sizeof(out->summary), "profile_menu: handled by host");
		return false;
#endif
	}
	default:
		return false;
	}
}
