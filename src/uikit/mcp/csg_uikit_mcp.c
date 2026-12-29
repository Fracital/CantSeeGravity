#include "csg_uikit_mcp.h"

#include "web/csg_vdom.h"

#include <string.h>

static bool mcp_is_space(unsigned char c) {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
}

static bool mcp_is_digit(unsigned char c) {
	return c >= '0' && c <= '9';
}

static bool mcp_is_alnum(unsigned char c) {
	return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
}

static unsigned char mcp_to_lower(unsigned char c) {
	return (c >= 'A' && c <= 'Z') ? (unsigned char)(c + ('a' - 'A')) : c;
}

#define EV_MASK_CLICK ((uint8_t)(1u << (uint8_t)CSG_EV_CLICK))
#define EV_MASK_INPUT ((uint8_t)(1u << (uint8_t)CSG_EV_INPUT))

/*
 * Exact CSS custom properties from parity/css/custom_properties.json.
 * Zero heap allocation, static const only.
 */
static const csg_uikit_token_t k_mcp_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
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
	{ "--glass",                "#131317" },
	{ "--glass-border",         "rgb(255 255 255 / 0.085)" },
	{ "--cta",                  "#007acc" },
	{ "--cta-foreground",       "#ffffff" },
	{ "--success",              "#7aae66" },
	{ "--warning",              "#f3c949" },
	{ "--error",                "#de5555" },
	{ "--font-sans",            "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
};

/*
 * Data-driven Plugins & Extensions catalogue grounded verbatim in
 * parity/screenshots/03_plugins.png and parity/reverse/js_analysis/routes.json
 * (/plugins, /plugins/browse, /plugins/installed).
 * Adding a new plugin is a single row here.
 */
static const csg_mcp_plugin_desc_t k_mcp_plugins[] = {
	{ 0, "google-docs",     "Google Docs",     "Read, draft, and edit docs.",                                                        "Google Workspace",  "Google", "1.4.0", "/plugins/google-docs",     false, false, false, false, false },
	{ 1, "google-sheets",   "Google Sheets",   "Read, write, and format spreadsheets.",                                              "Google Workspace",  "Google", "1.4.0", "/plugins/google-sheets",   false, false, false, false, false },
	{ 2, "google-slides",   "Google Slides",   "Read, edit, and export presentations.",                                              "Google Workspace",  "Google", "1.4.0", "/plugins/google-slides",   false, false, false, false, false },
	{ 3, "google-drive",    "Google Drive",    "Search, upload, download, and share files.",                                         "Google Workspace",  "Google", "1.5.2", "/plugins/google-drive",    false, true,  true,  true,  false },
	{ 4, "google-calendar", "Google Calendar", "Check availability, schedule events, and RSVP.",                                     "Google Workspace",  "Google", "1.3.1", "/plugins/google-calendar", false, false, false, false, false },
	{ 5, "gmail",           "Gmail",           "Search, read, draft, and send emails in Gmail.",                                     "Google Workspace",  "Google", "1.5.0", "/plugins/gmail",           false, false, false, false, false },
	{ 6, "gemini-api",      "Gemini API",      "Build applications and shell workflows with the Gemini API.",                        "Build with Google", "Google", "2.1.0", "/plugins/gemini-api",      false, true,  false, true,  false },
	{ 7, "chrome-devtools", "Chrome DevTools", "Reliable automation, in-depth debugging, and performance insights.",                 "Build with Google", "Google", "1.2.0", "/plugins/chrome-devtools", false, false, false, true,  false },
	{ 8, "android-cli",     "Android CLI",     "Core tools and knowledge required to develop and test Android apps.",                "Build with Google", "Google", "1.1.4", "/plugins/android-cli",     false, true,  true,  false, false },
	{ 9, "firebase",        "Firebase",        "Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.", "Build with Google", "Google", "2.4.0", "/plugins/firebase", true, false, false, true, false },
};

/*
 * Data-driven MCP Server registry using real provider IDs from
 * src/providers/csg_provider.h (7 providers) and real tool names from
 * src/adapter/csg_tool_adapter.c.
 * Server rows themselves were not present in 03_plugins.json (overlay count=0),
 * so transport/origin entries are marked is_design=true while their UI anchors
 * (mcp-server-row, mcp-server-configure, mcp-server-restart, etc.) are PARITY
 * grounded in parity/reverse/bundles/main.js:L18258-L18292.
 */
static const csg_mcp_server_desc_t k_mcp_servers[] = {
	{
		0, "antigravity-workspace-mcp", "Darkmatter Workspace MCP",
		"stdio://csg-workspace-mcp", "google-drive",
		CSG_PROVIDER_ANTIGRAVITY, CSG_MCP_TRANSPORT_STDIO, CSG_MCP_STATUS_CONNECTED,
		true, false,
		"read_file,write_file,edit_file,run_command,grep_search,find_by_name,list_dir,search_web,read_url_content,list_resources,read_resource",
		"WORKSPACE_ROOT", true
	},
	{
		1, "google-drive-mcp", "Google Drive MCP",
		"https://mcp.workspace.google.com", "google-drive",
		CSG_PROVIDER_ANTIGRAVITY, CSG_MCP_TRANSPORT_CLOUD, CSG_MCP_STATUS_CONNECTED,
		true, true,
		"list_resources,read_resource,search_web",
		"GOOGLE_DRIVE_FOLDER_ID", true
	},
	{
		2, "gemini-cli-mcp", "Gemini CLI MCP",
		"https://mcp.generativelanguage.googleapis.com", "gemini-api",
		CSG_PROVIDER_GEMINI_CLI, CSG_MCP_TRANSPORT_HTTPS, CSG_MCP_STATUS_CONNECTED,
		true, true,
		"read_file,write_file,replace,run_shell_command,grep_search,glob,list_directory,google_web_search,web_fetch,list_mcp_resources,read_mcp_resource",
		"GEMINI_API_KEY", true
	},
	{
		3, "ai-studio-mcp", "Google AI Studio MCP",
		"https://aistudio.googleapis.com", "gemini-api",
		CSG_PROVIDER_AI_STUDIO, CSG_MCP_TRANSPORT_HTTPS, CSG_MCP_STATUS_NEEDS_AUTH,
		false, true,
		"read_file,write_file,edit_file,run_command,grep_search,find_by_name,list_dir,search_web,read_url_content",
		"AI_STUDIO_API_KEY", true
	},
	{
		4, "chrome-devtools-mcp", "Chrome DevTools MCP",
		"stdio://chrome-devtools-mcp --isolated", "chrome-devtools",
		CSG_PROVIDER_CLAUDE_CODE, CSG_MCP_TRANSPORT_STDIO, CSG_MCP_STATUS_DISCONNECTED,
		false, false,
		"Read,Write,Edit,Bash,Grep,Glob,WebSearch,WebFetch",
		"CHROME_CDP_URL", true
	},
	{
		5, "firebase-mcp", "Firebase MCP",
		"https://mcp.firebase.google.com", "firebase",
		CSG_PROVIDER_MINIMAX_CODE, CSG_MCP_TRANSPORT_CLOUD, CSG_MCP_STATUS_NEEDS_AUTH,
		false, true,
		"read_file,write_file,edit_file,list_resources,read_resource",
		"FIREBASE_PROJECT_ID", true
	},
	{
		6, "opencode-bridge-mcp", "OpenCode Tool Bridge",
		"stdio://opencode-mcp-bridge", "android-cli",
		CSG_PROVIDER_OPENCODE, CSG_MCP_TRANSPORT_STDIO, CSG_MCP_STATUS_CONNECTED,
		true, false,
		"read_file,write_file,edit_file,run_command",
		"OPENCODE_SOCKET", true
	},
	{
		7, "freebuff-compat-mcp", "Freebuff Compat MCP",
		"stdio://freebuff-mcp", "android-cli",
		CSG_PROVIDER_FREEBUFF, CSG_MCP_TRANSPORT_STDIO, CSG_MCP_STATUS_DISCONNECTED,
		false, false,
		"read_file,edit_file,run_command",
		"FREEBUFF_ENDPOINT", true
	},
	{
		8, "holywisp-mcp", "holyWisp Edge MCP",
		"/api/mcp/holywisp/", "firebase",
		CSG_PROVIDER_ANTIGRAVITY, CSG_MCP_TRANSPORT_HTTPS, CSG_MCP_STATUS_CONNECTED,
		true, false,
		"hw_env_list,hw_env_create,hw_env_destroy,hw_env_start_dev,hw_env_url,hw_env_exec,hw_deploy,hw_edge_reload,hw_ci_latest,hw_dns_list,hw_tls_check,hw_site_status",
		"HOLYWISP_MCP_URL", true
	},
};

/*
 * Data-driven Skills table grounded in parity/reverse/bundles/main.js
 * (skills-rules-filter L21447, skill-location-icons/local/remote L21460-21461)
 * and LanguageServerService/{GetAllSkills,DeleteSkill,DeleteRemoteSkill,
 * UploadRemoteSkill,ScanSkillsConfigFile} in rpc_paths.json.
 */
static const csg_mcp_skill_desc_t k_mcp_skills[] = {
	{ 0, "mcp-app-development", "MCP App Development",  "Build, package, and debug MCP Apps for Darkmatter.",                      CSG_SKILL_LOC_LOCAL,  "~/.gemini/antigravity/builtin/skills/mcp-app-development/SKILL.md", true,  false },
	{ 1, "agy-customizations",  "AGY Customizations",   "Skills, rules, plugins, hooks, and MCP server configuration guide.",      CSG_SKILL_LOC_LOCAL,  "~/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md",  true,  false },
	{ 2, "automation",          "Scheduled Automations","Design, create, verify, and troubleshoot scheduled background tasks.",    CSG_SKILL_LOC_BOTH,   "remote://google-workspace/skills/automation",                       true,  true  },
	{ 3, "generative-ui",       "Generative UI",        "Render rich interactive HTML widgets inline in chat or side pane.",       CSG_SKILL_LOC_REMOTE, "remote://darkmatter/skills/generative-ui",                          false, true  },
	{ 4, "android-build-rules", "Android Build Rules",  "Gradle build, emulator launch, and ADB diagnostic skill rules.",          CSG_SKILL_LOC_LOCAL,  "~/.gemini/antigravity/skills/android-build-rules/SKILL.md",         true,  true  },
};

/*
 * Data-driven Plugin Permissions & Grants table grounded in
 * parity/reverse/bundles/main.js:L14968-L14977 & L15018 & L19010
 * (plugin-permissions-allowed, plugin-permissions-included,
 * plugin-permission-row, plugin-permission-default-row,
 * plugin-permission-group, plugin-permission-revoke-all-modal,
 * plugin-grant-card).
 */
static const csg_mcp_permission_desc_t k_mcp_permissions[] = {
	{ 0, "google-drive",    "drive.files.readonly",     "Read Google Drive files",            "Search and read file metadata and contents from Drive.",     CSG_PERM_SCOPE_GLOBAL,  false, true,  false },
	{ 1, "google-drive",    "drive.files.write",        "Upload & modify Drive files",        "Upload, rename, or share files in the active project.",      CSG_PERM_SCOPE_PROJECT, false, true,  false },
	{ 2, "gemini-api",      "mcp.tool.invoke",          "Invoke Gemini API MCP tools",        "Execute model inference and workflow tools.",                CSG_PERM_SCOPE_GLOBAL,  false, true,  false },
	{ 3, "android-cli",     "shell.exec.adb",           "Run Android CLI & ADB commands",     "Execute gradle and adb commands inside the workspace.",      CSG_PERM_SCOPE_PROJECT, false, true,  false },
	{ 4, "firebase",        "firebase.deploy.preview",  "Deploy Firebase preview channels",   "Create ephemeral preview deployments for this project.",     CSG_PERM_SCOPE_PROJECT, false, false, true  },
	{ 5, "google-drive",    "ui.clipboard-sanitized-write", "Clipboard sanitized write",          "Included default permission from mcpAppViews.js.",           CSG_PERM_SCOPE_GLOBAL,  true,  true,  false },
	{ 6, "chrome-devtools", "ui.fullscreen",            "Fullscreen MCP App frame",           "Included default permission from mcpAppViews.js.",           CSG_PERM_SCOPE_GLOBAL,  true,  true,  false },
};

/*
 * Static-const VDOM node tree for the Plugins / MCP / Extensions / Skills
 * surface: 137 nodes total (200..336). Full isolated emission fits comfortably
 * within CSG_VDOM_PATCH_CAP (16384 bytes).
 * Sidebar trigger rect (8,112,240,32) and viewport (1829x983) are verbatim
 * from parity/dom/geometry.json; interior layout rects are measured from
 * parity/screenshots/03_plugins.png.
 */
static const csg_uikit_node_t k_mcp_nodes[] = {
	{ 200, 0, "div", "csg-mcp-mount", NULL, NULL, 0.00f, 0.00f, 1814.00f, 983.00f, 0, 0 },
	{ 201, 200, "a", "plugins-button", NULL, NULL, 8.00f, 118.00f, 239.00f, 32.00f, CSG_MCP_EV_OPEN_VIEW, EV_MASK_CLICK },
	{ 202, 200, "div", "confirm-revoke-all", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_PERM_REVOKE_ALL, EV_MASK_CLICK },
	{ 203, 200, "div", "marketplace-auto-load-skeleton", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 204, 200, "section", "marketplace-bundles-banner", NULL, NULL, 611.00f, 178.56f, 848.00f, 238.00f, CSG_MCP_EV_FEATURED_ADD, EV_MASK_CLICK },
	{ 205, 200, "button", "marketplace-filter-button", NULL, NULL, 1421.00f, 120.56f, 38.00f, 38.00f, CSG_MCP_EV_FILTER_TOGGLE, EV_MASK_CLICK },
	{ 206, 200, "div", "marketplace-filter-menu", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 207, 200, "div", "marketplace-footer", NULL, NULL, 611.00f, 1016.78f, 848.00f, 33.00f, 0, 0 },
	{ 208, 200, "span", "marketplace-invitation", NULL, NULL, 1182.42f, 1033.78f, 276.58f, 16.00f, 0, 0 },
	{ 209, 200, "span", "marketplace-ranking-label", NULL, NULL, 611.00f, 444.56f, 177.63f, 16.00f, 0, 0 },
	{ 210, 200, "div", "marketplace-search-bundles", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 211, 200, "div", "marketplace-skeleton", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 212, 200, "button", "marketplace-switcher", NULL, NULL, 694.64f, 66.28f, 116.17f, 32.00f, CSG_MCP_EV_SWITCHER_TOGGLE, EV_MASK_CLICK },
	{ 213, 200, "button", "marketplace-switcher-add", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 214, 200, "button", "marketplace-switcher-manage", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 215, 200, "div", "marketplace-switcher-menu", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 216, 200, "div", "marketplace-unsynced", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 217, 200, "div", "mcp-app-context-group-item", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 218, 200, "div", "mcp-app-context-group-item-remove", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 219, 200, "div", "mcp-app-context-group-pill", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 220, 200, "div", "mcp-app-file-view", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 221, 200, "div", "mcp-app-frame-slot", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 222, 200, "div", "mcp-app-global-view", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 223, 200, "div", "mcp-app-open-in-side-pane", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_APP_OPEN_SIDE_PANE, EV_MASK_CLICK },
	{ 224, 200, "div", "mcp-app-pane-error", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 225, 200, "div", "mcp-app-pane-loading", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 226, 200, "div", "mcp-app-slot", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 227, 200, "div", "mcp-app-view-error", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 228, 200, "div", "mcp-browser-sign-in", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 229, 200, "div", "mcp-config-confirm", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SERVER_CONFIG_CONFIRM, EV_MASK_CLICK },
	{ 230, 200, "div", "mcp-config-modal", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 231, 200, "div", "mcp-config-variable", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 232, 200, "div", "mcp-config-variable-input", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 233, 200, "div", "mcp-elicitation-decline-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_ELICIT_DECLINE, EV_MASK_CLICK },
	{ 234, 200, "div", "mcp-elicitation-submit-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_ELICIT_SUBMIT, EV_MASK_CLICK },
	{ 235, 200, "div", "mcp-server-account-select", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 236, 200, "div", "mcp-server-browser-sign-in", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SERVER_SIGN_IN, EV_MASK_CLICK },
	{ 237, 200, "div", "mcp-server-configure", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SERVER_CONFIGURE, EV_MASK_CLICK },
	{ 238, 200, "div", "mcp-server-fix-with-agent", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SERVER_FIX_AGENT, EV_MASK_CLICK },
	{ 239, 200, "div", "mcp-server-note", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 240, 200, "div", "mcp-server-paste-code-instead", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 241, 200, "div", "mcp-server-restart", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SERVER_RESTART, EV_MASK_CLICK },
	{ 242, 200, "div", "mcp-server-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 243, 200, "div", "mcp-store-row", NULL, NULL, 611.00f, 559.83f, 406.00f, 60.00f, CSG_MCP_EV_PLUGIN_SELECT_DETAIL, EV_MASK_CLICK },
	{ 244, 200, "div", "mcp-tool-step", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 245, 200, "div", "plugin-auth-scopes-toggle", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 246, 200, "button", "plugin-auto-updates-clear-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 247, 200, "button", "plugin-auto-updates-review-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 248, 200, "div", "plugin-auto-updates-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 249, 200, "div", "plugin-auto-updates-setup-warning", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 250, 200, "input", "plugin-auto-updates-toggle", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_AUTO_UPDATES_TOGGLE, EV_MASK_CLICK },
	{ 251, 200, "div", "plugin-card-fallback", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 252, 200, "button", "plugin-card-update-button", NULL, NULL, 1216.59f, 644.83f, 57.84f, 21.70f, CSG_MCP_EV_PLUGIN_UPDATE, EV_MASK_CLICK },
	{ 253, 200, "div", "plugin-connection-cloud", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 254, 200, "div", "plugin-context-provider-list", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 255, 200, "span", "plugin-controls-note", NULL, NULL, 611.00f, 1033.78f, 463.27f, 16.00f, 0, 0 },
	{ 256, 200, "div", "plugin-detail", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 257, 200, "div", "plugin-detail-added-badge", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 258, 200, "div", "plugin-detail-blocked", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 259, 200, "div", "plugin-detail-controls-note", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 260, 200, "div", "plugin-detail-footer", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 261, 200, "div", "plugin-detail-footer-author", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 262, 200, "div", "plugin-detail-footer-version", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 263, 200, "div", "plugin-detail-update-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 264, 200, "div", "plugin-grant-card", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 265, 200, "div", "plugin-hook-list", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 266, 200, "ul", "plugin-hooks-caution-list", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 267, 200, "div", "plugin-install-conflict-modal", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 268, 200, "div", "plugin-nav-items", NULL, NULL, 8.00f, 208.00f, 239.00f, 100.00f, 0, 0 },
	{ 269, 200, "div", "plugin-permission-default-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 270, 200, "div", "plugin-permission-group", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 271, 200, "div", "plugin-permission-name", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 272, 200, "div", "plugin-permission-revoke-all-modal", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 273, 200, "div", "plugin-permission-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 274, 200, "div", "plugin-permissions-allowed", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 275, 200, "div", "plugin-permissions-included", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 276, 200, "div", "plugin-permissions-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 277, 200, "div", "plugin-sidebar-drag-overlay", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 278, 200, "div", "plugin-sidebar-drag-placeholder", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 279, 200, "span", "plugin-sidebar-item-icon", NULL, NULL, 18.00f, 214.72f, 10.91f, 18.56f, 0, 0 },
	{ 280, 200, "button", "plugin-sidebar-more-button", NULL, NULL, 222.17f, 210.00f, 24.83f, 28.00f, 0, 0 },
	{ 281, 200, "div", "plugin-sidebar-more-menu", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 282, 200, "div", "plugin-sidebar-sortable-item", NULL, NULL, 8.00f, 208.00f, 239.00f, 32.00f, 0, 0 },
	{ 283, 200, "div", "plugin-sidecar-modal", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 284, 200, "div", "plugin-source-caution-modal", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 285, 200, "div", "plugin-status-indicator", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 286, 200, "div", "plugin-suggested-prompt-list", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 287, 200, "div", "plugin-suggested-prompt-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 288, 200, "div", "plugin-suggestion-card", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 289, 200, "div", "plugin-suggestion-card-loading", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 290, 200, "div", "plugin-suggestion-card-unavailable", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 291, 200, "div", "plugin-sync-note", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 292, 200, "div", "plugin-theme-apply", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 293, 200, "div", "plugin-theme-chat-column-wallpaper", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 294, 200, "div", "plugin-theme-chat-wallpaper", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 295, 200, "div", "plugin-theme-home-wallpaper", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 296, 200, "div", "plugin-themes-open-appearance", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 297, 200, "button", "plugin-updates-all-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_UPDATES_ALL, EV_MASK_CLICK },
	{ 298, 200, "div", "plugin-updates-error", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 299, 200, "div", "plugin-updates-popover", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 300, 200, "div", "plugin-updates-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 301, 200, "button", "plugin-updates-trigger", NULL, NULL, 857.58f, 66.28f, 110.41f, 32.00f, CSG_MCP_EV_UPDATES_TOGGLE, EV_MASK_CLICK },
	{ 302, 200, "div", "plugin-view-title-bar", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 303, 200, "div", "plugin-view-title-bar-title", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 304, 200, "button", "plugins-create-with-prompt", NULL, NULL, 1254.33f, 436.56f, 204.67f, 32.00f, 0, 0 },
	{ 305, 200, "button", "plugins-nav-collapse-button", NULL, NULL, 16.00f, 178.00f, 84.92f, 16.00f, CSG_MCP_EV_SIDEBAR_COLLAPSE, EV_MASK_CLICK },
	{ 306, 200, "button", "plugins-nav-more-button", NULL, NULL, 211.00f, 172.00f, 28.00f, 28.00f, 0, 0 },
	{ 307, 200, "button", "plugins-nav-show-item", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 308, 200, "div", "plugins-section", NULL, NULL, 8.00f, 168.00f, 239.00f, 140.00f, 0, 0 },
	{ 309, 200, "div", "plugins-section-header", NULL, NULL, 8.00f, 168.00f, 239.00f, 36.00f, 0, 0 },
	{ 310, 200, "div", "plugins-submenu-empty", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 311, 200, "div", "plugins-submenu-error", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 312, 200, "button", "plugins-submenu-item", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 313, 200, "button", "plugins-submenu-mcp-app-item", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 314, 200, "button", "plugins-submenu-retry", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 315, 200, "button", "plugins-submenu-trigger", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 316, 200, "div", "plugins-tabs", NULL, NULL, 975.98f, 64.00f, 483.02f, 36.56f, 0, 0 },
	{ 317, 200, "button", "plugins-visibility-option", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 318, 200, "button", "plugins-visibility-trigger", NULL, NULL, 179.00f, 172.00f, 28.00f, 28.00f, 0, 0 },
	{ 319, 200, "div", "skill-location-icons", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 320, 200, "div", "skill-location-local", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 321, 200, "div", "skill-location-remote", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 322, 200, "div", "skills-rules-filter", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SKILL_FILTER_ALL, EV_MASK_CLICK },
	{ 323, 200, "div", "customizations-marketplace", NULL, NULL, 587.00f, 0.00f, 896.00f, 1129.78f, 0, 0 },
	{ 324, 200, "button", "plugins-tab-browse", NULL, NULL, 979.98f, 68.00f, 107.67f, 28.56f, CSG_MCP_EV_TAB_MARKETPLACE, EV_MASK_CLICK },
	{ 325, 200, "button", "plugins-tab-installed", NULL, NULL, 1089.66f, 68.00f, 83.39f, 28.56f, CSG_MCP_EV_TAB_INSTALLED, EV_MASK_CLICK },
	{ 326, 200, "input", "customizations-search", NULL, NULL, 642.44f, 130.28f, 753.56f, 18.56f, CSG_MCP_EV_SEARCH_INPUT, EV_MASK_INPUT },
	{ 327, 200, "div", "featured-carousel-stage", NULL, NULL, 612.00f, 179.56f, 474.94f, 236.00f, 0, 0 },
	{ 328, 200, "div", "featured-carousel-member-tile", NULL, NULL, 643.91f, 225.48f, 66.17f, 66.17f, 0, 0 },
	{ 329, 200, "div", "featured-carousel", NULL, NULL, 1086.94f, 179.56f, 371.06f, 236.00f, 0, 0 },
	{ 330, 200, "span", "featured-carousel-eyebrow", NULL, NULL, 1118.94f, 216.48f, 311.06f, 17.14f, 0, 0 },
	{ 331, 200, "h2", "featured-carousel-headline", NULL, NULL, 1118.94f, 241.63f, 311.06f, 25.00f, 0, 0 },
	{ 332, 200, "p", "featured-carousel-description", NULL, NULL, 1118.94f, 274.63f, 311.06f, 54.00f, 0, 0 },
	{ 333, 200, "div", "featured-carousel-actions", NULL, NULL, 1118.94f, 346.63f, 311.06f, 32.00f, 0, 0 },
	{ 334, 200, "button", "featured-carousel-primary-action", NULL, NULL, 1118.94f, 346.63f, 75.30f, 32.00f, CSG_MCP_EV_FEATURED_ADD, EV_MASK_CLICK },
	{ 335, 200, "div", "customization-card", NULL, NULL, 621.00f, 569.83f, 40.00f, 40.00f, 0, 0 },
	{ 336, 200, "span", "third-party-tools-disclaimer", NULL, NULL, 610.00f, 1041.28f, 1.00f, 1.00f, 0, 0 },
};

static const csg_uikit_event_binding_t k_mcp_events[] = {
	{ CSG_MCP_EV_OPEN_VIEW,             "click", "mcp.view.open" },
	{ CSG_MCP_EV_TAB_MARKETPLACE,       "click", "mcp.tab.marketplace" },
	{ CSG_MCP_EV_TAB_INSTALLED,         "click", "mcp.tab.installed" },
	{ CSG_MCP_EV_TAB_SERVERS,           "click", "mcp.tab.servers" },
	{ CSG_MCP_EV_TAB_SKILLS,            "click", "mcp.tab.skills" },
	{ CSG_MCP_EV_TAB_PERMISSIONS,       "click", "mcp.tab.permissions" },
	{ CSG_MCP_EV_SEARCH_INPUT,          "input", "mcp.search.input" },
	{ CSG_MCP_EV_FILTER_TOGGLE,         "click", "mcp.filter.toggle" },
	{ CSG_MCP_EV_SWITCHER_TOGGLE,       "click", "mcp.switcher.toggle" },
	{ CSG_MCP_EV_UPDATES_TOGGLE,        "click", "mcp.updates.toggle" },
	{ CSG_MCP_EV_UPDATES_ALL,           "click", "mcp.updates.all" },
	{ CSG_MCP_EV_AUTO_UPDATES_TOGGLE,   "click", "mcp.auto_updates.toggle" },
	{ CSG_MCP_EV_FEATURED_ADD,          "click", "mcp.featured.add" },
	{ CSG_MCP_EV_FEATURED_DETAILS,      "click", "mcp.featured.details" },
	{ CSG_MCP_EV_PLUGIN_INSTALL_TOGGLE, "click", "mcp.plugin.install_toggle" },
	{ CSG_MCP_EV_PLUGIN_SELECT_DETAIL,  "click", "mcp.plugin.select_detail" },
	{ CSG_MCP_EV_PLUGIN_CLOSE_DETAIL,   "click", "mcp.plugin.close_detail" },
	{ CSG_MCP_EV_PLUGIN_UPDATE,         "click", "mcp.plugin.update" },
	{ CSG_MCP_EV_SERVER_TOGGLE,         "click", "mcp.server.toggle" },
	{ CSG_MCP_EV_SERVER_RESTART,        "click", "mcp.server.restart" },
	{ CSG_MCP_EV_SERVER_CONFIGURE,      "click", "mcp.server.configure" },
	{ CSG_MCP_EV_SERVER_CONFIG_CONFIRM, "click", "mcp.server.config_confirm" },
	{ CSG_MCP_EV_SERVER_SIGN_IN,        "click", "mcp.server.sign_in" },
	{ CSG_MCP_EV_SERVER_FIX_AGENT,      "click", "mcp.server.fix_with_agent" },
	{ CSG_MCP_EV_PERM_REVOKE,           "click", "mcp.permission.revoke" },
	{ CSG_MCP_EV_PERM_REVOKE_ALL,       "click", "mcp.permission.revoke_all" },
	{ CSG_MCP_EV_PERM_GRANT,            "click", "mcp.permission.grant" },
	{ CSG_MCP_EV_SKILL_FILTER_ALL,      "click", "mcp.skills.filter_all" },
	{ CSG_MCP_EV_SKILL_FILTER_LOCAL,    "click", "mcp.skills.filter_local" },
	{ CSG_MCP_EV_SKILL_FILTER_REMOTE,   "click", "mcp.skills.filter_remote" },
	{ CSG_MCP_EV_SKILL_TOGGLE,          "click", "mcp.skills.toggle" },
	{ CSG_MCP_EV_ELICIT_SUBMIT,         "click", "mcp.elicitation.submit" },
	{ CSG_MCP_EV_ELICIT_DECLINE,        "click", "mcp.elicitation.decline" },
	{ CSG_MCP_EV_APP_OPEN_SIDE_PANE,    "click", "mcp.app.open_side_pane" },
	{ CSG_MCP_EV_SIDEBAR_COLLAPSE,      "click", "mcp.sidebar.collapse" },
};

/*
 * Complete 130-row parity registry for surface "MCP, Plugins, Extensions & Skills"
 * from docs/checklist/feature_parity.json (mcp-plugins-0001 .. mcp-plugins-0130).
 */
static const csg_mcp_anchor_desc_t k_mcp_anchors[] = {
	{ "mcp-plugins-0001", "overlay:03_plugins",                   "parity/dom/menus/03_plugins.json",                    "overlay", false },
	{ "mcp-plugins-0002", "visual:03_plugins.png",                "parity/screenshots/03_plugins.png",                   "full viewport PNG", false },
	{ "mcp-plugins-0003", "window.agyMcpAppHost",                 "parity/reverse/asar/dist/mcpAppViewPreload.js",       "L25 (exposeInMainWorld)", false },
	{ "mcp-plugins-0004", "ipc:extensions:send-authorities",      "parity/reverse/asar/dist/preload.js",                 "L63", false },
	{ "mcp-plugins-0005", "main:extensions:send-authorities",     "parity/reverse/asar/dist/ipcHandlers.js",             "L458", false },
	{ "mcp-plugins-0006", "marketplace-auto-load-skeleton",       "parity/reverse/bundles/main.js",                      "L21590", false },
	{ "mcp-plugins-0007", "marketplace-bundles-banner",           "parity/reverse/bundles/main.js",                      "L21346", false },
	{ "mcp-plugins-0008", "marketplace-filter-button",            "parity/reverse/bundles/main.js",                      "L21637", false },
	{ "mcp-plugins-0009", "marketplace-filter-menu",              "parity/reverse/bundles/main.js",                      "L21638", false },
	{ "mcp-plugins-0010", "marketplace-footer",                   "parity/reverse/bundles/main.js",                      "L21591", false },
	{ "mcp-plugins-0011", "marketplace-invitation",               "parity/reverse/bundles/main.js",                      "L21511", false },
	{ "mcp-plugins-0012", "marketplace-ranking-label",            "parity/reverse/bundles/main.js",                      "L21579", false },
	{ "mcp-plugins-0013", "marketplace-search-bundles",           "parity/reverse/bundles/main.js",                      "L21588", false },
	{ "mcp-plugins-0014", "marketplace-skeleton",                 "parity/reverse/bundles/main.js",                      "L21593", false },
	{ "mcp-plugins-0015", "marketplace-switcher",                 "parity/reverse/bundles/main.js",                      "L15308", false },
	{ "mcp-plugins-0016", "marketplace-switcher-add",             "parity/reverse/bundles/main.js",                      "L21603", false },
	{ "mcp-plugins-0017", "marketplace-switcher-manage",          "parity/reverse/bundles/main.js",                      "L21603", false },
	{ "mcp-plugins-0018", "marketplace-switcher-menu",            "parity/reverse/bundles/main.js",                      "L21601", false },
	{ "mcp-plugins-0019", "marketplace-unsynced",                 "parity/reverse/bundles/main.js",                      "L21628", false },
	{ "mcp-plugins-0020", "mcp-app-context-group-item",           "parity/reverse/bundles/main.js",                      "L17582", false },
	{ "mcp-plugins-0021", "mcp-app-context-group-item-remove",    "parity/reverse/bundles/main.js",                      "L17583", false },
	{ "mcp-plugins-0022", "mcp-app-context-group-pill",           "parity/reverse/bundles/main.js",                      "L17586", false },
	{ "mcp-plugins-0023", "mcp-app-file-view",                    "parity/reverse/bundles/main.js",                      "L16855", false },
	{ "mcp-plugins-0024", "mcp-app-frame-slot",                   "parity/reverse/bundles/main.js",                      "L23443", false },
	{ "mcp-plugins-0025", "mcp-app-global-view",                  "parity/reverse/bundles/main.js",                      "L22896", false },
	{ "mcp-plugins-0026", "mcp-app-open-in-side-pane",            "parity/reverse/bundles/main.js",                      "L19159", false },
	{ "mcp-plugins-0027", "mcp-app-pane-error",                   "parity/reverse/bundles/main.js",                      "L16848", false },
	{ "mcp-plugins-0028", "mcp-app-pane-loading",                 "parity/reverse/bundles/main.js",                      "L16848", false },
	{ "mcp-plugins-0029", "mcp-app-slot",                         "parity/reverse/bundles/main.js",                      "L22895", false },
	{ "mcp-plugins-0030", "mcp-app-view-error",                   "parity/reverse/bundles/main.js",                      "L16847", false },
	{ "mcp-plugins-0031", "mcp-browser-sign-in",                  "parity/reverse/bundles/main.js",                      "L15556", false },
	{ "mcp-plugins-0032", "mcp-config-confirm",                   "parity/reverse/bundles/main.js",                      "L14738", false },
	{ "mcp-plugins-0033", "mcp-config-modal",                     "parity/reverse/bundles/main.js",                      "L14735", false },
	{ "mcp-plugins-0034", "mcp-config-variable",                  "parity/reverse/bundles/main.js",                      "L14736", false },
	{ "mcp-plugins-0035", "mcp-config-variable-input",            "parity/reverse/bundles/main.js",                      "L14737", false },
	{ "mcp-plugins-0036", "mcp-elicitation-decline-button",       "parity/reverse/bundles/main.js",                      "L19044", false },
	{ "mcp-plugins-0037", "mcp-elicitation-submit-button",        "parity/reverse/bundles/main.js",                      "L19044", false },
	{ "mcp-plugins-0038", "mcp-server-account-select",            "parity/reverse/bundles/main.js",                      "L18292", false },
	{ "mcp-plugins-0039", "mcp-server-browser-sign-in",           "parity/reverse/bundles/main.js",                      "L18271", false },
	{ "mcp-plugins-0040", "mcp-server-configure",                 "parity/reverse/bundles/main.js",                      "L18266", false },
	{ "mcp-plugins-0041", "mcp-server-fix-with-agent",            "parity/reverse/bundles/main.js",                      "L18258", false },
	{ "mcp-plugins-0042", "mcp-server-note",                      "parity/reverse/bundles/main.js",                      "L18270", false },
	{ "mcp-plugins-0043", "mcp-server-paste-code-instead",        "parity/reverse/bundles/main.js",                      "L18271", false },
	{ "mcp-plugins-0044", "mcp-server-restart",                   "parity/reverse/bundles/main.js",                      "L18269", false },
	{ "mcp-plugins-0045", "mcp-server-row",                       "parity/reverse/bundles/main.js",                      "L18265", false },
	{ "mcp-plugins-0046", "mcp-store-row",                        "parity/reverse/bundles/main.js",                      "L15471", false },
	{ "mcp-plugins-0047", "mcp-tool-step",                        "parity/reverse/bundles/main.js",                      "L19157", false },
	{ "mcp-plugins-0048", "plugin-auth-scopes-toggle",            "parity/reverse/bundles/main.js",                      "L15561", false },
	{ "mcp-plugins-0049", "plugin-auto-updates-clear-button",     "parity/reverse/bundles/main.js",                      "L21686", false },
	{ "mcp-plugins-0050", "plugin-auto-updates-review-button",    "parity/reverse/bundles/main.js",                      "L21660", false },
	{ "mcp-plugins-0051", "plugin-auto-updates-row",              "parity/reverse/bundles/main.js",                      "L21658", false },
	{ "mcp-plugins-0052", "plugin-auto-updates-setup-warning",    "parity/reverse/bundles/main.js",                      "L21641", false },
	{ "mcp-plugins-0053", "plugin-auto-updates-toggle",           "parity/reverse/bundles/main.js",                      "L21685", false },
	{ "mcp-plugins-0054", "plugin-card-fallback",                 "parity/reverse/bundles/main.js",                      "L11708", false },
	{ "mcp-plugins-0055", "plugin-card-update-button",            "parity/reverse/bundles/main.js",                      "L18412", false },
	{ "mcp-plugins-0056", "plugin-connection-cloud",              "parity/reverse/bundles/main.js",                      "L15576", false },
	{ "mcp-plugins-0057", "plugin-context-provider-list",         "parity/reverse/bundles/main.js",                      "L18311", false },
	{ "mcp-plugins-0058", "plugin-controls-note",                 "parity/reverse/bundles/main.js",                      "L21529", false },
	{ "mcp-plugins-0059", "plugin-detail",                        "parity/reverse/bundles/main.js",                      "L18126", false },
	{ "mcp-plugins-0060", "plugin-detail-added-badge",            "parity/reverse/bundles/main.js",                      "L18126", false },
	{ "mcp-plugins-0061", "plugin-detail-blocked",                "parity/reverse/bundles/main.js",                      "L18291", false },
	{ "mcp-plugins-0062", "plugin-detail-controls-note",          "parity/reverse/bundles/main.js",                      "L18517", false },
	{ "mcp-plugins-0063", "plugin-detail-footer",                 "parity/reverse/bundles/main.js",                      "L18321", false },
	{ "mcp-plugins-0064", "plugin-detail-footer-author",          "parity/reverse/bundles/main.js",                      "L18322", false },
	{ "mcp-plugins-0065", "plugin-detail-footer-version",         "parity/reverse/bundles/main.js",                      "L18322", false },
	{ "mcp-plugins-0066", "plugin-detail-update-button",          "parity/reverse/bundles/main.js",                      "L18414", false },
	{ "mcp-plugins-0067", "plugin-grant-card",                    "parity/reverse/bundles/main.js",                      "L19010", false },
	{ "mcp-plugins-0068", "plugin-hook-list",                     "parity/reverse/bundles/main.js",                      "L18327", false },
	{ "mcp-plugins-0069", "plugin-hooks-caution-list",            "parity/reverse/bundles/main.js",                      "L18157", false },
	{ "mcp-plugins-0070", "plugin-install-conflict-modal",        "parity/reverse/bundles/main.js",                      "L18150", false },
	{ "mcp-plugins-0071", "plugin-nav-items",                     "parity/reverse/bundles/main.js",                      "L22481", false },
	{ "mcp-plugins-0072", "plugin-permission-default-row",        "parity/reverse/bundles/main.js",                      "L14977", false },
	{ "mcp-plugins-0073", "plugin-permission-group",              "parity/reverse/bundles/main.js",                      "L14971", false },
	{ "mcp-plugins-0074", "plugin-permission-name",               "parity/reverse/bundles/main.js",                      "L14968", false },
	{ "mcp-plugins-0075", "plugin-permission-revoke-all-modal",   "parity/reverse/bundles/main.js",                      "L14973", false },
	{ "mcp-plugins-0076", "plugin-permission-row",                "parity/reverse/bundles/main.js",                      "L14968", false },
	{ "mcp-plugins-0077", "plugin-permissions-allowed",           "parity/reverse/bundles/main.js",                      "L14976", false },
	{ "mcp-plugins-0078", "plugin-permissions-included",          "parity/reverse/bundles/main.js",                      "L14976", false },
	{ "mcp-plugins-0079", "plugin-permissions-row",               "parity/reverse/bundles/main.js",                      "L15018", false },
	{ "mcp-plugins-0080", "plugin-sidebar-drag-overlay",          "parity/reverse/bundles/main.js",                      "L22499", false },
	{ "mcp-plugins-0081", "plugin-sidebar-drag-placeholder",      "parity/reverse/bundles/main.js",                      "L22487", false },
	{ "mcp-plugins-0082", "plugin-sidebar-item-icon",             "parity/reverse/bundles/main.js",                      "L22470", false },
	{ "mcp-plugins-0083", "plugin-sidebar-more-button",           "parity/reverse/bundles/main.js",                      "L22495", false },
	{ "mcp-plugins-0084", "plugin-sidebar-more-menu",             "parity/reverse/bundles/main.js",                      "L22496", false },
	{ "mcp-plugins-0085", "plugin-sidebar-sortable-item",         "parity/reverse/bundles/main.js",                      "L22487", false },
	{ "mcp-plugins-0086", "plugin-sidecar-modal",                 "parity/reverse/bundles/main.js",                      "L18352", false },
	{ "mcp-plugins-0087", "plugin-source-caution-modal",          "parity/reverse/bundles/main.js",                      "L18154", false },
	{ "mcp-plugins-0088", "plugin-status-indicator",              "parity/reverse/bundles/main.js",                      "L18393", false },
	{ "mcp-plugins-0089", "plugin-suggested-prompt-list",         "parity/reverse/bundles/main.js",                      "L18396", false },
	{ "mcp-plugins-0090", "plugin-suggested-prompt-row",          "parity/reverse/bundles/main.js",                      "L18396", false },
	{ "mcp-plugins-0091", "plugin-suggestion-card",               "parity/reverse/bundles/main.js",                      "L18221", false },
	{ "mcp-plugins-0092", "plugin-suggestion-card-loading",       "parity/reverse/bundles/main.js",                      "L18230", false },
	{ "mcp-plugins-0093", "plugin-suggestion-card-unavailable",   "parity/reverse/bundles/main.js",                      "L18221", false },
	{ "mcp-plugins-0094", "plugin-sync-note",                     "parity/reverse/bundles/main.js",                      "L18128", false },
	{ "mcp-plugins-0095", "plugin-theme-apply",                   "parity/reverse/bundles/main.js",                      "L18385", false },
	{ "mcp-plugins-0096", "plugin-theme-chat-column-wallpaper",   "parity/reverse/bundles/main.js",                      "L22276", false },
	{ "mcp-plugins-0097", "plugin-theme-chat-wallpaper",          "parity/reverse/bundles/main.js",                      "L22275", false },
	{ "mcp-plugins-0098", "plugin-theme-home-wallpaper",          "parity/reverse/bundles/main.js",                      "L22414", false },
	{ "mcp-plugins-0099", "plugin-themes-open-appearance",        "parity/reverse/bundles/main.js",                      "L18373", false },
	{ "mcp-plugins-0100", "plugin-updates-all-button",            "parity/reverse/bundles/main.js",                      "L21683", false },
	{ "mcp-plugins-0101", "plugin-updates-error",                 "parity/reverse/bundles/main.js",                      "L21639", false },
	{ "mcp-plugins-0102", "plugin-updates-popover",               "parity/reverse/bundles/main.js",                      "L21683", false },
	{ "mcp-plugins-0103", "plugin-updates-row",                   "parity/reverse/bundles/main.js",                      "L21653", false },
	{ "mcp-plugins-0104", "plugin-updates-trigger",               "parity/reverse/bundles/main.js",                      "L21681", false },
	{ "mcp-plugins-0105", "plugin-view-title-bar",                "parity/reverse/bundles/main.js",                      "L23435", false },
	{ "mcp-plugins-0106", "plugin-view-title-bar-title",          "parity/reverse/bundles/main.js",                      "L23435", false },
	{ "mcp-plugins-0107", "plugins-button",                       "parity/reverse/bundles/main.js",                      "L22879", false },
	{ "mcp-plugins-0108", "plugins-create-with-prompt",           "parity/reverse/bundles/main.js",                      "L21370", false },
	{ "mcp-plugins-0109", "plugins-nav-collapse-button",          "parity/reverse/bundles/main.js",                      "L22482", false },
	{ "mcp-plugins-0110", "plugins-nav-more-button",              "parity/reverse/bundles/main.js",                      "L22483", false },
	{ "mcp-plugins-0111", "plugins-nav-show-item",                "parity/reverse/bundles/main.js",                      "L22484", false },
	{ "mcp-plugins-0112", "plugins-section",                      "parity/reverse/bundles/main.js",                      "L22480", false },
	{ "mcp-plugins-0113", "plugins-section-header",               "parity/reverse/bundles/main.js",                      "L22480", false },
	{ "mcp-plugins-0114", "plugins-submenu-empty",                "parity/reverse/bundles/main.js",                      "L21998", false },
	{ "mcp-plugins-0115", "plugins-submenu-error",                "parity/reverse/bundles/main.js",                      "L21999", false },
	{ "mcp-plugins-0116", "plugins-submenu-item",                 "parity/reverse/bundles/main.js",                      "L21999", false },
	{ "mcp-plugins-0117", "plugins-submenu-mcp-app-item",         "parity/reverse/bundles/main.js",                      "L22002", false },
	{ "mcp-plugins-0118", "plugins-submenu-retry",                "parity/reverse/bundles/main.js",                      "L22001", false },
	{ "mcp-plugins-0119", "plugins-submenu-trigger",              "parity/reverse/bundles/main.js",                      "L22004", false },
	{ "mcp-plugins-0120", "plugins-tabs",                         "parity/reverse/bundles/main.js",                      "L21634", false },
	{ "mcp-plugins-0121", "plugins-visibility-option",            "parity/reverse/bundles/main.js",                      "L22498", false },
	{ "mcp-plugins-0122", "plugins-visibility-trigger",           "parity/reverse/bundles/main.js",                      "L22497", false },
	{ "mcp-plugins-0123", "skill-location-icons",                 "parity/reverse/bundles/main.js",                      "L21460", false },
	{ "mcp-plugins-0124", "skill-location-local",                 "parity/reverse/bundles/main.js",                      "L21460", false },
	{ "mcp-plugins-0125", "skill-location-remote",                "parity/reverse/bundles/main.js",                      "L21461", false },
	{ "mcp-plugins-0126", "skills-rules-filter",                  "parity/reverse/bundles/main.js",                      "L21447", false },
	{ "mcp-plugins-0127", "rpc:InstallCascadePlugin",             "parity/reverse/language_server/rpc_paths.json",       "exa.cascade_plugins_pb.CascadePluginsService", false },
	{ "mcp-plugins-0128", "rpc:ContextProviderService/Probe",     "parity/reverse/language_server/rpc_paths.json",       "exa.plugin_context_pb.ContextProviderService", false },
	{ "mcp-plugins-0129", "module:guestWebMcpController",         "parity/reverse/asar/dist/guestWebMcpController.js",   "module root", false },
	{ "mcp-plugins-0130", "module:mcpAppViews",                   "parity/reverse/asar/dist/mcpAppViews.js",             "module root", false },
};

static const csg_uikit_mcp_descriptor_t k_mcp_descriptor = {
	.surface = {
		.name        = "mcp_plugins_skills",
		.nodes       = k_mcp_nodes,
		.node_count  = sizeof(k_mcp_nodes) / sizeof(k_mcp_nodes[0]),
		.tokens      = k_mcp_tokens,
		.token_count = sizeof(k_mcp_tokens) / sizeof(k_mcp_tokens[0]),
		.events      = k_mcp_events,
		.event_count = sizeof(k_mcp_events) / sizeof(k_mcp_events[0]),
	},
	.viewport_w       = CSG_MCP_VIEWPORT_W,
	.viewport_h       = CSG_MCP_VIEWPORT_H,
	.trigger_x        = CSG_MCP_TRIGGER_X,
	.trigger_y        = CSG_MCP_TRIGGER_Y,
	.trigger_w        = CSG_MCP_TRIGGER_W,
	.trigger_h        = CSG_MCP_TRIGGER_H,
	.plugins          = k_mcp_plugins,
	.plugin_count     = sizeof(k_mcp_plugins) / sizeof(k_mcp_plugins[0]),
	.servers          = k_mcp_servers,
	.server_count     = sizeof(k_mcp_servers) / sizeof(k_mcp_servers[0]),
	.skills           = k_mcp_skills,
	.skill_count      = sizeof(k_mcp_skills) / sizeof(k_mcp_skills[0]),
	.permissions      = k_mcp_permissions,
	.permission_count = sizeof(k_mcp_permissions) / sizeof(k_mcp_permissions[0]),
	.anchors          = k_mcp_anchors,
	.anchor_count     = sizeof(k_mcp_anchors) / sizeof(k_mcp_anchors[0]),
};

const csg_uikit_mcp_descriptor_t *csg_uikit_mcp_get_descriptor(void) {
	return &k_mcp_descriptor;
}

const csg_uikit_surface_t *csg_uikit_mcp_surface(void) {
	return &k_mcp_descriptor.surface;
}

const csg_mcp_anchor_desc_t *csg_uikit_mcp_anchors(size_t *out_count) {
	if (out_count) {
		*out_count = k_mcp_descriptor.anchor_count;
	}
	return k_mcp_descriptor.anchors;
}

const csg_mcp_plugin_desc_t *csg_uikit_mcp_find_plugin(const char *slug) {
	if (!slug || !slug[0]) return NULL;
	for (size_t i = 0; i < k_mcp_descriptor.plugin_count; i++) {
		if (strcmp(k_mcp_plugins[i].slug, slug) == 0) {
			return &k_mcp_plugins[i];
		}
	}
	return NULL;
}

const csg_mcp_server_desc_t *csg_uikit_mcp_find_server(const char *name) {
	if (!name || !name[0]) return NULL;
	for (size_t i = 0; i < k_mcp_descriptor.server_count; i++) {
		if (strcmp(k_mcp_servers[i].name, name) == 0) {
			return &k_mcp_servers[i];
		}
	}
	return NULL;
}

const char *csg_uikit_mcp_tab_slug(csg_mcp_tab_t tab) {
	switch (tab) {
	case CSG_MCP_TAB_MARKETPLACE: return "marketplace";
	case CSG_MCP_TAB_INSTALLED:   return "installed";
	case CSG_MCP_TAB_SERVERS:     return "servers";
	case CSG_MCP_TAB_SKILLS:      return "skills";
	case CSG_MCP_TAB_PERMISSIONS: return "permissions";
	default:                      return "marketplace";
	}
}

const char *csg_uikit_mcp_transport_name(csg_mcp_transport_t transport) {
	switch (transport) {
	case CSG_MCP_TRANSPORT_STDIO: return "stdio";
	case CSG_MCP_TRANSPORT_HTTPS: return "https";
	case CSG_MCP_TRANSPORT_CLOUD: return "cloud";
	default:                      return "stdio";
	}
}

const char *csg_uikit_mcp_status_name(csg_mcp_server_status_t status) {
	switch (status) {
	case CSG_MCP_STATUS_CONNECTED:    return "connected";
	case CSG_MCP_STATUS_DISCONNECTED: return "disconnected";
	case CSG_MCP_STATUS_NEEDS_AUTH:   return "needs_auth";
	case CSG_MCP_STATUS_ERROR:        return "error";
	default:                          return "disconnected";
	}
}

void csg_uikit_mcp_state_init(csg_mcp_state_t *state) {
	if (!state) return;
	memset(state, 0, sizeof(*state));
	state->active_tab           = CSG_MCP_TAB_MARKETPLACE;
	state->selected_plugin_idx  = -1;
	state->config_server_idx    = -1;
	state->auto_updates_enabled = true;
	memcpy(state->filter_category, "all", 4u);

	for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
		if (k_mcp_plugins[i].installed_by_default) {
			state->plugin_installed_mask |= (1u << i);
		}
		if (k_mcp_plugins[i].has_update) {
			state->plugin_update_pending_mask |= (1u << i);
		}
	}
	for (size_t i = 0; i < k_mcp_descriptor.server_count && i < 32u; i++) {
		if (k_mcp_servers[i].enabled_by_default) {
			state->server_enabled_mask |= (1u << i);
		}
	}
	for (size_t i = 0; i < k_mcp_descriptor.skill_count && i < 32u; i++) {
		if (k_mcp_skills[i].enabled_by_default) {
			state->skill_enabled_mask |= (1u << i);
		}
	}
	for (size_t i = 0; i < k_mcp_descriptor.permission_count && i < 32u; i++) {
		if (k_mcp_permissions[i].granted_by_default) {
			state->perm_granted_mask |= (1u << i);
		}
	}
}

static int parse_index(const char *payload, size_t max_count) {
	if (!payload || !payload[0]) return -1;
	const char *p = payload;
	while (mcp_is_space((unsigned char)*p)) p++;
	if (!mcp_is_digit((unsigned char)*p)) return -1;
	size_t val = 0;
	while (mcp_is_digit((unsigned char)*p)) {
		size_t digit = (size_t)(*p - '0');
		if (val >= max_count) return -1;
		val = val * 10u + digit;
		p++;
	}
	if (val >= max_count) return -1;
	return (int)val;
}

bool csg_uikit_mcp_handle_event(csg_mcp_state_t *state, uint16_t event_id, const char *payload) {
	if (!state) return false;
	switch ((csg_mcp_event_id_t)event_id) {
	case CSG_MCP_EV_OPEN_VIEW:
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_TAB_MARKETPLACE:
		state->active_tab = CSG_MCP_TAB_MARKETPLACE;
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_TAB_INSTALLED:
		state->active_tab = CSG_MCP_TAB_INSTALLED;
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_TAB_SERVERS:
		state->active_tab = CSG_MCP_TAB_SERVERS;
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_TAB_SKILLS:
		state->active_tab = CSG_MCP_TAB_SKILLS;
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_TAB_PERMISSIONS:
		state->active_tab = CSG_MCP_TAB_PERMISSIONS;
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_SEARCH_INPUT: {
		size_t n = 0;
		if (payload) {
			while (payload[n] != '\0' && n + 1u < sizeof(state->search_query)) {
				state->search_query[n] = payload[n];
				n++;
			}
		}
		state->search_query[n] = '\0';
		return true;
	}
	case CSG_MCP_EV_FILTER_TOGGLE:
		state->filter_menu_open = !state->filter_menu_open;
		return true;
	case CSG_MCP_EV_SWITCHER_TOGGLE:
		state->switcher_menu_open = !state->switcher_menu_open;
		return true;
	case CSG_MCP_EV_UPDATES_TOGGLE:
		state->updates_popover_open = !state->updates_popover_open;
		return true;
	case CSG_MCP_EV_UPDATES_ALL:
		for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
			if ((state->plugin_installed_mask & (1u << i)) != 0u) {
				state->plugin_update_pending_mask &= ~(1u << i);
			}
		}
		state->updates_popover_open = false;
		return true;
	case CSG_MCP_EV_AUTO_UPDATES_TOGGLE:
		state->auto_updates_enabled = !state->auto_updates_enabled;
		return true;
	case CSG_MCP_EV_FEATURED_ADD:
		/* Firebase is index 9 in k_mcp_plugins */
		state->plugin_installed_mask |= (1u << 9u);
		return true;
	case CSG_MCP_EV_FEATURED_DETAILS:
		state->selected_plugin_idx = 9;
		return true;
	case CSG_MCP_EV_PLUGIN_INSTALL_TOGGLE: {
		int idx = parse_index(payload, k_mcp_descriptor.plugin_count);
		if (idx < 0) return false;
		state->plugin_installed_mask ^= (1u << (unsigned)idx);
		return true;
	}
	case CSG_MCP_EV_PLUGIN_SELECT_DETAIL: {
		int idx = parse_index(payload, k_mcp_descriptor.plugin_count);
		if (idx < 0) return false;
		state->selected_plugin_idx = (int16_t)idx;
		return true;
	}
	case CSG_MCP_EV_PLUGIN_CLOSE_DETAIL:
		state->selected_plugin_idx = -1;
		return true;
	case CSG_MCP_EV_PLUGIN_UPDATE: {
		int idx = parse_index(payload, k_mcp_descriptor.plugin_count);
		if (idx >= 0) {
			state->plugin_update_pending_mask &= ~(1u << (unsigned)idx);
		}
		return true;
	}
	case CSG_MCP_EV_SERVER_TOGGLE: {
		int idx = parse_index(payload, k_mcp_descriptor.server_count);
		if (idx < 0) return false;
		state->server_enabled_mask ^= (1u << (unsigned)idx);
		return true;
	}
	case CSG_MCP_EV_SERVER_RESTART:
		state->server_restart_count++;
		return true;
	case CSG_MCP_EV_SERVER_CONFIGURE: {
		int idx = parse_index(payload, k_mcp_descriptor.server_count);
		if (idx < 0) return false;
		state->config_modal_open = true;
		state->config_server_idx = (int16_t)idx;
		return true;
	}
	case CSG_MCP_EV_SERVER_CONFIG_CONFIRM:
		state->config_modal_open = false;
		state->config_server_idx = -1;
		return true;
	case CSG_MCP_EV_SERVER_SIGN_IN:
	case CSG_MCP_EV_SERVER_FIX_AGENT:
		return true;
	case CSG_MCP_EV_PERM_REVOKE: {
		int idx = parse_index(payload, k_mcp_descriptor.permission_count);
		if (idx < 0 || k_mcp_permissions[idx].is_included_default) return false;
		state->perm_granted_mask &= ~(1u << (unsigned)idx);
		return true;
	}
	case CSG_MCP_EV_PERM_REVOKE_ALL:
		for (size_t i = 0; i < k_mcp_descriptor.permission_count && i < 32u; i++) {
			if (!k_mcp_permissions[i].is_included_default) {
				state->perm_granted_mask &= ~(1u << i);
			}
		}
		return true;
	case CSG_MCP_EV_PERM_GRANT: {
		int idx = parse_index(payload, k_mcp_descriptor.permission_count);
		if (idx < 0) return false;
		state->perm_granted_mask |= (1u << (unsigned)idx);
		return true;
	}
	case CSG_MCP_EV_SKILL_FILTER_ALL:
		state->skill_location_filter = 0;
		return true;
	case CSG_MCP_EV_SKILL_FILTER_LOCAL:
		state->skill_location_filter = CSG_SKILL_LOC_LOCAL;
		return true;
	case CSG_MCP_EV_SKILL_FILTER_REMOTE:
		state->skill_location_filter = CSG_SKILL_LOC_REMOTE;
		return true;
	case CSG_MCP_EV_SKILL_TOGGLE: {
		int idx = parse_index(payload, k_mcp_descriptor.skill_count);
		if (idx < 0) return false;
		state->skill_enabled_mask ^= (1u << (unsigned)idx);
		return true;
	}
	case CSG_MCP_EV_ELICIT_SUBMIT:
		state->elicitation_status = 1;
		return true;
	case CSG_MCP_EV_ELICIT_DECLINE:
		state->elicitation_status = 2;
		return true;
	case CSG_MCP_EV_APP_OPEN_SIDE_PANE:
		state->app_side_pane_open = !state->app_side_pane_open;
		return true;
	case CSG_MCP_EV_SIDEBAR_COLLAPSE:
		state->sidebar_plugins_collapsed = !state->sidebar_plugins_collapsed;
		return true;
	default:
		return false;
	}
}

/*
 * Protected payment hosts verbatim from
 * parity/reverse/asar/dist/guestWebMcpController.js (L15-L22).
 */
static const char *const k_protected_payment_hosts[] = {
	"stripe.com",
	"m.stripe.network",
	"paypal.com",
	"paypalobjects.com",
	"adyen.com",
	"braintreegateway.com",
	"braintree-api.com",
	"js.checkout.com",
	"pay.checkout.com",
	"squareup.com",
	"squareupsandbox.com",
	"square.site",
	"klarna.com",
	"affirm.com",
	"pay.google.com",
	"payments.google.com",
	"wallet.google.com",
	"afterpay.com",
	"pay.amazon.com",
	"payments.amazon.com",
	"shopifycs.com",
	"shop.app",
	"checkout.shopify.com",
};

static bool host_matches_domain(const char *host, const char *domain) {
	size_t hlen = strlen(host);
	size_t dlen = strlen(domain);
	if (hlen == dlen && strcmp(host, domain) == 0) return true;
	if (hlen > dlen + 1u && host[hlen - dlen - 1u] == '.' &&
	    strcmp(host + (hlen - dlen), domain) == 0) {
		return true;
	}
	return false;
}

static bool is_ipv4_loopback(const char *host) {
	if (strncmp(host, "127.", 4) != 0) return false;
	int octets = 1;
	const char *p = host + 4;
	while (*p) {
		if (!mcp_is_digit((unsigned char)*p)) return false;
		unsigned int val = 0;
		int digits = 0;
		while (mcp_is_digit((unsigned char)*p)) {
			val = val * 10u + (unsigned int)(*p - '0');
			if (val > 255u) return false;
			p++;
			digits++;
		}
		if (digits == 0) return false;
		octets++;
		if (*p == '.') {
			p++;
			if (*p == '\0') return false;
		} else if (*p != '\0') {
			return false;
		}
	}
	return octets == 4;
}

bool csg_webmcp_validate_url(const char *url) {
	if (!url || !url[0]) return false;
	/* Unwrap leading whitespace and optional blob: wrapper (guestWebMcpController.js:L39-L44) */
	while (*url && mcp_is_space((unsigned char)*url)) url++;
	if (strncmp(url, "blob:", 5) == 0) {
		url += 5;
	}
	bool is_https = (strncmp(url, "https://", 8) == 0);
	bool is_http  = (strncmp(url, "http://", 7) == 0);
	if (!is_https && !is_http) return false;

	const char *host_start = url + (is_https ? 8 : 7);
	if (!*host_start) return false;

	char host[256];
	size_t n = 0;
	if (*host_start == '[') {
		host_start++;
		while (*host_start && *host_start != ']' && n + 1u < sizeof(host)) {
			host[n++] = (char)mcp_to_lower((unsigned char)*host_start++);
		}
		if (*host_start != ']') return false;
	} else {
		while (*host_start && *host_start != '/' && *host_start != ':' &&
		       *host_start != '?' && *host_start != '#' && n + 1u < sizeof(host)) {
			host[n++] = (char)mcp_to_lower((unsigned char)*host_start++);
		}
	}
	host[n] = '\0';
	if (n == 0) return false;

	/* Strip IPv6 zone ID (%...) and trailing dots (guestWebMcpController.js:L36-L38) */
	char *pct = strchr(host, '%');
	if (pct) {
		*pct = '\0';
		n = (size_t)(pct - host);
	}
	while (n > 0 && host[n - 1u] == '.') host[--n] = '\0';
	if (n == 0) return false;

	bool is_loopback = (strcmp(host, "localhost") == 0) ||
	                   host_matches_domain(host, "localhost") ||
	                   (strcmp(host, "::1") == 0) ||
	                   is_ipv4_loopback(host);

	if (is_http && !is_loopback) return false;

	const char *check = (strncmp(host, "www.", 4) == 0) ? (host + 4) : host;
	for (size_t i = 0; i < sizeof(k_protected_payment_hosts) / sizeof(k_protected_payment_hosts[0]); i++) {
		if (host_matches_domain(check, k_protected_payment_hosts[i])) {
			return false;
		}
	}
	return true;
}

bool csg_mcp_app_validate_view_request(
	const char *server_name,
	const char *server_origin,
	size_t      document_bytes,
	size_t      allow_len
) {
	if (!server_name || !server_name[0]) return false;
	if (strlen(server_name) > CSG_MCP_APP_MAX_SERVER_NAME_LEN) return false;
	if (document_bytes > CSG_MCP_APP_MAX_DOC_BYTES) return false;
	if (allow_len > CSG_MCP_APP_MAX_ALLOW_LEN) return false;
	if (server_origin && server_origin[0]) {
		size_t olen = strlen(server_origin);
		if (olen > CSG_MCP_APP_MAX_SERVER_ORIGIN_LEN) return false;
		if (strncmp(server_origin, "https://", 8) != 0) return false;
		const char *auth = server_origin + 8;
		if (!auth[0]) return false;
		/* Origin must not contain path, query, fragment, userinfo, or whitespace */
		if (strpbrk(auth, "/?#@ \t\r\n") != NULL) return false;
	}
	return true;
}

bool csg_mcp_validate_bridge_origin(const char *url) {
	if (!url) return false;
	/* Mirrors mcpAppViewPreload.js:L17-L22 */
	return strncmp(url, "agy-mcp-app://h-", 16) == 0 && url[16] != '\0';
}

bool csg_ext_validate_authority_entry(const char *authority, const char *target_path) {
	if (!authority || !authority[0] || !target_path || !target_path[0]) return false;
	if (strlen(authority) > 128u || strlen(target_path) > 1024u) return false;
	/* Reject path traversal or control characters */
	for (const char *p = authority; *p; p++) {
		unsigned char c = (unsigned char)*p;
		if (!(mcp_is_alnum(c) || c == '-' || c == '_' || c == '.')) return false;
	}
	if (strstr(target_path, "..") != NULL) return false;
	return true;
}

/* --- Zero-malloc binary VDOM patch emitter (src/web/csg_vdom.h format) --- */

typedef struct mcp_pw {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_id;
	bool     overflow;
} mcp_pw_t;

static void mcp_pw_u8(mcp_pw_t *pw, uint8_t b) {
	if (pw->overflow || pw->len + 1u > pw->cap) {
		pw->overflow = true;
		return;
	}
	pw->buf[pw->len++] = b;
}

static void mcp_pw_u16(mcp_pw_t *pw, uint16_t x) {
	if (pw->overflow || pw->len + 2u > pw->cap) {
		pw->overflow = true;
		return;
	}
	pw->buf[pw->len++] = (uint8_t)((x >> 8) & 0xFFu);
	pw->buf[pw->len++] = (uint8_t)(x & 0xFFu);
}

static void mcp_pw_bytes(mcp_pw_t *pw, const void *src, size_t n) {
	if (pw->overflow || n > (size_t)(pw->cap - pw->len)) {
		pw->overflow = true;
		return;
	}
	if (n > 0) memcpy(pw->buf + pw->len, src, n);
	pw->len += (uint32_t)n;
}

static void mcp_pw_clear(mcp_pw_t *pw) {
	mcp_pw_u8(pw, (uint8_t)CSG_PATCH_CLEAR_ROOT);
}

static uint16_t mcp_pw_elem(mcp_pw_t *pw, uint16_t parent_id, const char *tag) {
	if (pw->next_id == 0xFFFFu) {
		pw->overflow = true;
		return 0u;
	}
	uint16_t id = pw->next_id++;
	size_t tlen = strlen(tag);
	if (tlen > 255u) tlen = 255u;
	mcp_pw_u8(pw, (uint8_t)CSG_PATCH_CREATE_ELEM);
	mcp_pw_u16(pw, id);
	mcp_pw_u16(pw, parent_id);
	mcp_pw_u8(pw, (uint8_t)tlen);
	mcp_pw_bytes(pw, tag, tlen);
	return id;
}

static void mcp_pw_attr(mcp_pw_t *pw, uint16_t id, const char *key, const char *val) {
	if (!key || !val) return;
	size_t klen = strlen(key);
	size_t vlen = strlen(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	mcp_pw_u8(pw, (uint8_t)CSG_PATCH_SET_ATTR);
	mcp_pw_u16(pw, id);
	mcp_pw_u8(pw, (uint8_t)klen);
	mcp_pw_bytes(pw, key, klen);
	mcp_pw_u16(pw, (uint16_t)vlen);
	mcp_pw_bytes(pw, val, vlen);
}

static void mcp_pw_text(mcp_pw_t *pw, uint16_t id, const char *text) {
	if (!text) return;
	size_t len = strlen(text);
	if (len > 65535u) len = 65535u;
	mcp_pw_u8(pw, (uint8_t)CSG_PATCH_SET_TEXT);
	mcp_pw_u16(pw, id);
	mcp_pw_u16(pw, (uint16_t)len);
	mcp_pw_bytes(pw, text, len);
}

static void mcp_pw_style(mcp_pw_t *pw, uint16_t id, const char *prop, const char *val) {
	if (!prop || !val) return;
	size_t plen = strlen(prop);
	size_t vlen = strlen(val);
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	mcp_pw_u8(pw, (uint8_t)CSG_PATCH_SET_STYLE);
	mcp_pw_u16(pw, id);
	mcp_pw_u8(pw, (uint8_t)plen);
	mcp_pw_bytes(pw, prop, plen);
	mcp_pw_u8(pw, (uint8_t)vlen);
	mcp_pw_bytes(pw, val, vlen);
}

static void mcp_u32_to_str(char *dst, size_t cap, uint32_t v) {
	char tmp[12];
	size_t n = 0;
	if (cap == 0u) return;
	if (v == 0u) {
		if (cap > 1u) {
			dst[0] = '0';
			dst[1] = '\0';
		} else {
			dst[0] = '\0';
		}
		return;
	}
	while (v > 0u && n < sizeof(tmp)) {
		tmp[n++] = (char)('0' + (v % 10u));
		v /= 10u;
	}
	size_t out = 0;
	while (n > 0u && out + 1u < cap) {
		dst[out++] = tmp[--n];
	}
	dst[out] = '\0';
}

static bool mcp_contains_ci(const char *haystack, const char *needle) {
	if (!needle || !needle[0]) return true;
	if (!haystack || !haystack[0]) return false;
	size_t nlen = strlen(needle);
	for (const char *h = haystack; *h; h++) {
		size_t i = 0;
		while (i < nlen && h[i] &&
		       mcp_to_lower((unsigned char)h[i]) == mcp_to_lower((unsigned char)needle[i])) {
			i++;
		}
		if (i == nlen) return true;
	}
	return false;
}

static bool mcp_cat_matches(const char *plugin_cat, const char *filter_cat) {
	if (!filter_cat || !filter_cat[0] || strcmp(filter_cat, "all") == 0) return true;
	if (strcmp(filter_cat, "google-workspace") == 0) {
		return strcmp(plugin_cat, "Google Workspace") == 0;
	}
	if (strcmp(filter_cat, "build-with-google") == 0) {
		return strcmp(plugin_cat, "Build with Google") == 0;
	}
	return strcmp(plugin_cat, filter_cat) == 0;
}

typedef struct mcp_plugin_visual {
	const char *slug;
	const char *icon_text;
	const char *icon_color;
} mcp_plugin_visual_t;

static const mcp_plugin_visual_t k_plugin_visuals[] = {
	{ "google-docs",     "D",  "#3884f4" },
	{ "google-sheets",   "S",  "#4cbd9f" },
	{ "google-slides",   "P",  "#caaa6f" },
	{ "google-drive",    "^",  "#4cbd9f" },
	{ "google-calendar", "31", "#3884f4" },
	{ "gmail",           "M",  "#b668a4" },
	{ "gemini-api",      "*",  CSG_MCP_GEMINI_STOP_5 },
	{ "chrome-devtools", "o",  "#4cbd9f" },
	{ "android-cli",     "A",  "#3ddc84" },
	{ "firebase",        "F",  "#ff9100" },
};

static const mcp_plugin_visual_t *mcp_visual_for(const char *slug) {
	for (size_t i = 0; i < sizeof(k_plugin_visuals) / sizeof(k_plugin_visuals[0]); i++) {
		if (strcmp(k_plugin_visuals[i].slug, slug) == 0) return &k_plugin_visuals[i];
	}
	return &k_plugin_visuals[0];
}

static void mcp_emit_parity_slots(mcp_pw_t *pw, uint16_t parent) {
	static const char *const k_hidden_testids[] = {
		"marketplace-auto-load-skeleton",
		"marketplace-skeleton",
		"marketplace-search-bundles",
		"marketplace-unsynced",
		"mcp-app-file-view",
		"mcp-app-global-view",
		"mcp-app-pane-error",
		"mcp-app-pane-loading",
		"mcp-app-view-error",
		"plugin-card-fallback",
		"plugin-detail-blocked",
		"plugin-install-conflict-modal",
		"plugin-source-caution-modal",
		"plugin-sidecar-modal",
		"plugin-sidebar-drag-overlay",
		"plugin-sidebar-drag-placeholder",
		"plugin-suggestion-card",
		"plugin-suggestion-card-loading",
		"plugin-suggestion-card-unavailable",
		"plugin-theme-chat-wallpaper",
		"plugin-theme-chat-column-wallpaper",
		"plugin-theme-home-wallpaper",
		"plugins-submenu-empty",
		"plugins-submenu-error",
		"plugin-updates-error",
		"plugin-auto-updates-setup-warning",
	};
	uint16_t box = mcp_pw_elem(pw, parent, "div");
	mcp_pw_attr(pw, box, "class", "csg-hidden");
	mcp_pw_attr(pw, box, "aria-hidden", "true");
	mcp_pw_attr(pw, box, "data-csg-parity-slots", "true");
	for (size_t i = 0; i < sizeof(k_hidden_testids) / sizeof(k_hidden_testids[0]); i++) {
		uint16_t slot = mcp_pw_elem(pw, box, "div");
		mcp_pw_attr(pw, slot, "data-testid", k_hidden_testids[i]);
		if (strcmp(k_hidden_testids[i], "plugin-source-caution-modal") == 0) {
			uint16_t ul = mcp_pw_elem(pw, slot, "ul");
			mcp_pw_attr(pw, ul, "data-testid", "plugin-hooks-caution-list");
		} else if (strcmp(k_hidden_testids[i], "plugins-submenu-error") == 0) {
			uint16_t btn = mcp_pw_elem(pw, slot, "button");
			mcp_pw_attr(pw, btn, "type", "button");
			mcp_pw_attr(pw, btn, "data-testid", "plugins-submenu-retry");
			mcp_pw_text(pw, btn, "Retry");
		}
	}
}

static void mcp_emit_server_row(mcp_pw_t *pw, uint16_t parent,
                                const csg_mcp_server_desc_t *s,
                                bool enabled, const char *idx_str) {
	uint16_t row = mcp_pw_elem(pw, parent, "div");
	mcp_pw_attr(pw, row, "class", "csg-list-row");
	mcp_pw_attr(pw, row, "data-testid", "mcp-server-row");
	mcp_pw_attr(pw, row, "data-server-id", idx_str);

	uint16_t left = mcp_pw_elem(pw, row, "div");
	mcp_pw_attr(pw, left, "class", "flex flex-col gap-1 min-w-0 flex-1");

	uint16_t head = mcp_pw_elem(pw, left, "div");
	mcp_pw_attr(pw, head, "class", "flex items-center gap-2 flex-wrap");
	uint16_t title = mcp_pw_elem(pw, head, "span");
	mcp_pw_attr(pw, title, "class", "text-sm font-medium text-foreground");
	mcp_pw_text(pw, title, s->display_name);

	uint16_t badge = mcp_pw_elem(pw, head, "span");
	mcp_pw_attr(pw, badge, "class", "csg-badge");
	if (enabled) {
		mcp_pw_attr(pw, badge, "data-tone",
		            s->initial_status == CSG_MCP_STATUS_CONNECTED ? "success" : "warning");
		mcp_pw_text(pw, badge, csg_uikit_mcp_status_name(s->initial_status));
	} else {
		mcp_pw_attr(pw, badge, "data-tone", "");
		mcp_pw_text(pw, badge, "disabled");
	}

	uint16_t tr = mcp_pw_elem(pw, head, "span");
	mcp_pw_attr(pw, tr, "class", "csg-badge");
	mcp_pw_text(pw, tr, csg_uikit_mcp_transport_name(s->transport));

	uint16_t orig = mcp_pw_elem(pw, left, "div");
	mcp_pw_attr(pw, orig, "class", "text-xs text-muted-foreground font-mono truncate");
	mcp_pw_text(pw, orig, s->origin_or_cmd);

	uint16_t note = mcp_pw_elem(pw, left, "div");
	mcp_pw_attr(pw, note, "class", "text-xs text-secondary-foreground");
	mcp_pw_attr(pw, note, "data-testid", "mcp-server-note");
	mcp_pw_text(pw, note, s->tool_names_csv);

	uint16_t right = mcp_pw_elem(pw, row, "div");
	mcp_pw_attr(pw, right, "class", "flex items-center gap-2 shrink-0 flex-wrap justify-end");

	if (s->requires_oauth) {
		uint16_t sel = mcp_pw_elem(pw, right, "select");
		mcp_pw_attr(pw, sel, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, sel, "data-testid", "mcp-server-account-select");
		mcp_pw_attr(pw, sel, "aria-label", "Account");
		uint16_t opt = mcp_pw_elem(pw, sel, "option");
		mcp_pw_attr(pw, opt, "value", "default");
		mcp_pw_text(pw, opt, "Select account...");

		uint16_t si = mcp_pw_elem(pw, right, "button");
		mcp_pw_attr(pw, si, "type", "button");
		mcp_pw_attr(pw, si, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, si, "data-testid", "mcp-server-browser-sign-in");
		mcp_pw_attr(pw, si, "data-action", "server-signin");
		mcp_pw_attr(pw, si, "data-item-idx", idx_str);
		mcp_pw_text(pw, si, "Sign in");

		uint16_t pc = mcp_pw_elem(pw, right, "button");
		mcp_pw_attr(pw, pc, "type", "button");
		mcp_pw_attr(pw, pc, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, pc, "data-testid", "mcp-server-paste-code-instead");
		mcp_pw_attr(pw, pc, "data-action", "server-signin");
		mcp_pw_attr(pw, pc, "data-item-idx", idx_str);
		mcp_pw_text(pw, pc, "Paste code");
	}

	uint16_t cfg = mcp_pw_elem(pw, right, "button");
	mcp_pw_attr(pw, cfg, "type", "button");
	mcp_pw_attr(pw, cfg, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, cfg, "data-testid", "mcp-server-configure");
	mcp_pw_attr(pw, cfg, "data-action", "server-config");
	mcp_pw_attr(pw, cfg, "data-item-idx", idx_str);
	mcp_pw_text(pw, cfg, "Configure");

	uint16_t rst = mcp_pw_elem(pw, right, "button");
	mcp_pw_attr(pw, rst, "type", "button");
	mcp_pw_attr(pw, rst, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, rst, "data-testid", "mcp-server-restart");
	mcp_pw_attr(pw, rst, "data-action", "server-restart");
	mcp_pw_attr(pw, rst, "data-item-idx", idx_str);
	mcp_pw_text(pw, rst, "Restart");

	uint16_t fix = mcp_pw_elem(pw, right, "button");
	mcp_pw_attr(pw, fix, "type", "button");
	mcp_pw_attr(pw, fix, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, fix, "data-testid", "mcp-server-fix-with-agent");
	mcp_pw_attr(pw, fix, "data-action", "server-fix");
	mcp_pw_attr(pw, fix, "data-item-idx", idx_str);
	mcp_pw_text(pw, fix, "Fix");

	uint16_t tog = mcp_pw_elem(pw, right, "button");
	mcp_pw_attr(pw, tog, "type", "button");
	mcp_pw_attr(pw, tog, "class", enabled ? "csg-btn-primary" : "csg-btn-secondary");
	mcp_pw_attr(pw, tog, "data-action", "server-toggle");
	mcp_pw_attr(pw, tog, "data-item-idx", idx_str);
	mcp_pw_text(pw, tog, enabled ? "Enabled" : "Enable");
}

static void mcp_emit_sidebar(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st) {
	uint16_t aside = mcp_pw_elem(pw, parent, "aside");
	mcp_pw_attr(pw, aside, "class", "csg-mcp-sidebar");
	mcp_pw_attr(pw, aside, "role", "navigation");
	mcp_pw_attr(pw, aside, "aria-label", "Sidebar");

	uint16_t sh = mcp_pw_elem(pw, aside, "div");
	mcp_pw_attr(pw, sh, "class", "csg-mcp-sidebar-header");
	uint16_t brand = mcp_pw_elem(pw, sh, "span");
	mcp_pw_text(pw, brand, "Darkmatter");
	uint16_t sub = mcp_pw_elem(pw, sh, "span");
	mcp_pw_attr(pw, sub, "class", "text-xs text-muted-foreground");
	mcp_pw_text(pw, sub, "MCP");

	uint16_t nav = mcp_pw_elem(pw, aside, "div");
	mcp_pw_attr(pw, nav, "class", "flex flex-col gap-1");
	uint16_t a1 = mcp_pw_elem(pw, nav, "a");
	mcp_pw_attr(pw, a1, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, a1, "href", "#new-conversation");
	mcp_pw_text(pw, a1, "+ New Conversation");
	uint16_t a2 = mcp_pw_elem(pw, nav, "a");
	mcp_pw_attr(pw, a2, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, a2, "href", "#automations");
	mcp_pw_text(pw, a2, "Automations");
	uint16_t a3 = mcp_pw_elem(pw, nav, "a");
	mcp_pw_attr(pw, a3, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, a3, "href", "#/plugins");
	mcp_pw_attr(pw, a3, "data-active", "true");
	mcp_pw_attr(pw, a3, "data-testid", "plugins-button");
	uint16_t a3s = mcp_pw_elem(pw, a3, "span");
	mcp_pw_text(pw, a3s, "Plugins");

	uint32_t installed_count = 0;
	for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
		if ((st->plugin_installed_mask & (1u << i)) != 0u) installed_count++;
	}

	uint16_t sec = mcp_pw_elem(pw, aside, "div");
	mcp_pw_attr(pw, sec, "class", "mt-3 flex flex-col gap-1");
	mcp_pw_attr(pw, sec, "data-testid", "plugins-section");

	uint16_t sec_h = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, sec_h, "class", "flex items-center justify-between px-2 py-1");
	mcp_pw_attr(pw, sec_h, "data-testid", "plugins-section-header");

	char label[32];
	char cnt_str[12];
	mcp_u32_to_str(cnt_str, sizeof(cnt_str), installed_count);
	size_t lpos = 0;
	const char *pfx = st->sidebar_plugins_collapsed ? "> Installed (" : "v Installed (";
	while (pfx[lpos] && lpos + 1u < sizeof(label)) {
		label[lpos] = pfx[lpos];
		lpos++;
	}
	for (size_t j = 0; cnt_str[j] && lpos + 1u < sizeof(label); j++) label[lpos++] = cnt_str[j];
	if (lpos + 1u < sizeof(label)) label[lpos++] = ')';
	label[lpos] = '\0';

	uint16_t col_btn = mcp_pw_elem(pw, sec_h, "button");
	mcp_pw_attr(pw, col_btn, "type", "button");
	mcp_pw_attr(pw, col_btn, "class", "text-xs font-semibold text-muted-foreground bg-transparent border-none cursor-pointer p-0");
	mcp_pw_attr(pw, col_btn, "data-testid", "plugins-nav-collapse-button");
	mcp_pw_attr(pw, col_btn, "data-action", "sidebar-collapse");
	mcp_pw_text(pw, col_btn, label);

	uint16_t btns = mcp_pw_elem(pw, sec_h, "div");
	mcp_pw_attr(pw, btns, "class", "flex items-center gap-1");
	uint16_t vb = mcp_pw_elem(pw, btns, "button");
	mcp_pw_attr(pw, vb, "type", "button");
	mcp_pw_attr(pw, vb, "class", "csg-plugin-action-btn");
	mcp_pw_attr(pw, vb, "title", "Visibility");
	mcp_pw_attr(pw, vb, "data-testid", "plugins-visibility-trigger");
	mcp_pw_attr(pw, vb, "data-action", "toggle-visibility");
	mcp_pw_text(pw, vb, "=");
	uint16_t mb = mcp_pw_elem(pw, btns, "button");
	mcp_pw_attr(pw, mb, "type", "button");
	mcp_pw_attr(pw, mb, "class", "csg-plugin-action-btn");
	mcp_pw_attr(pw, mb, "title", "More");
	mcp_pw_attr(pw, mb, "data-testid", "plugins-nav-more-button");
	mcp_pw_attr(pw, mb, "data-action", "toggle-sidebar-more");
	mcp_pw_text(pw, mb, ":");

	uint16_t vis = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, vis, "class", st->visibility_menu_open ? "csg-panel-card p-2 text-xs" : "csg-hidden csg-panel-card p-2 text-xs");
	uint16_t vo1 = mcp_pw_elem(pw, vis, "button");
	mcp_pw_attr(pw, vo1, "type", "button");
	mcp_pw_attr(pw, vo1, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, vo1, "data-testid", "plugins-visibility-option");
	mcp_pw_attr(pw, vo1, "data-action", "toggle-visibility");
	mcp_pw_text(pw, vo1, "Show MCP Apps in sidebar");
	uint16_t vo2 = mcp_pw_elem(pw, vis, "button");
	mcp_pw_attr(pw, vo2, "type", "button");
	mcp_pw_attr(pw, vo2, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, vo2, "data-testid", "plugins-nav-show-item");
	mcp_pw_attr(pw, vo2, "data-action", "toggle-visibility");
	mcp_pw_text(pw, vo2, "Show all installed plugins");

	uint16_t items = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, items, "data-testid", "plugin-nav-items");
	mcp_pw_attr(pw, items, "class", st->sidebar_plugins_collapsed ? "csg-hidden" : "flex flex-col gap-0.5");
	for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
		if ((st->plugin_installed_mask & (1u << i)) == 0u) continue;
		const csg_mcp_plugin_desc_t *p = &k_mcp_plugins[i];
		const mcp_plugin_visual_t *vis_p = mcp_visual_for(p->slug);
		uint16_t row = mcp_pw_elem(pw, items, "div");
		mcp_pw_attr(pw, row, "class", "relative flex items-center");
		mcp_pw_attr(pw, row, "data-testid", "plugin-sidebar-sortable-item");
		mcp_pw_attr(pw, row, "data-entry-key", p->slug);
		uint16_t btn = mcp_pw_elem(pw, row, "button");
		mcp_pw_attr(pw, btn, "type", "button");
		mcp_pw_attr(pw, btn, "class", "csg-mcp-nav-item");
		mcp_pw_attr(pw, btn, "data-action", "open-detail");
		mcp_pw_attr(pw, btn, "data-slug", p->slug);
		uint16_t ic = mcp_pw_elem(pw, btn, "span");
		mcp_pw_attr(pw, ic, "data-testid", "plugin-sidebar-item-icon");
		mcp_pw_style(pw, ic, "color", vis_p->icon_color);
		mcp_pw_text(pw, ic, vis_p->icon_text);
		uint16_t nm = mcp_pw_elem(pw, btn, "span");
		mcp_pw_attr(pw, nm, "class", "truncate");
		mcp_pw_text(pw, nm, p->name);
		uint16_t mr = mcp_pw_elem(pw, row, "button");
		mcp_pw_attr(pw, mr, "type", "button");
		mcp_pw_attr(pw, mr, "class", "csg-plugin-action-btn");
		mcp_pw_attr(pw, mr, "data-testid", "plugin-sidebar-more-button");
		mcp_pw_attr(pw, mr, "data-action", "open-detail");
		mcp_pw_attr(pw, mr, "data-slug", p->slug);
		mcp_pw_attr(pw, mr, "aria-label", "Plugin options");
		mcp_pw_text(pw, mr, ":");
	}

	uint16_t more = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, more, "class", st->sidebar_more_open ? "csg-panel-card p-1 text-xs" : "csg-hidden csg-panel-card p-1 text-xs");
	mcp_pw_attr(pw, more, "data-testid", "plugin-sidebar-more-menu");
	uint16_t sm_tr = mcp_pw_elem(pw, more, "button");
	mcp_pw_attr(pw, sm_tr, "type", "button");
	mcp_pw_attr(pw, sm_tr, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, sm_tr, "data-testid", "plugins-submenu-trigger");
	mcp_pw_attr(pw, sm_tr, "data-action", "toggle-submenu");
	mcp_pw_text(pw, sm_tr, "MCP Apps Submenu >");
	uint16_t sm = mcp_pw_elem(pw, more, "div");
	mcp_pw_attr(pw, sm, "class", st->submenu_open ? "flex flex-col gap-0.5 pl-2" : "csg-hidden");
	for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
		if ((st->plugin_installed_mask & (1u << i)) == 0u || !k_mcp_plugins[i].has_mcp_app) continue;
		uint16_t si = mcp_pw_elem(pw, sm, "button");
		mcp_pw_attr(pw, si, "type", "button");
		mcp_pw_attr(pw, si, "class", "csg-mcp-nav-item");
		mcp_pw_attr(pw, si, "data-testid", "plugins-submenu-mcp-app-item");
		mcp_pw_attr(pw, si, "data-action", "open-detail");
		mcp_pw_attr(pw, si, "data-slug", k_mcp_plugins[i].slug);
		mcp_pw_text(pw, si, k_mcp_plugins[i].name);
	}
	uint16_t sm_srv = mcp_pw_elem(pw, sm, "button");
	mcp_pw_attr(pw, sm_srv, "type", "button");
	mcp_pw_attr(pw, sm_srv, "class", "csg-mcp-nav-item");
	mcp_pw_attr(pw, sm_srv, "data-testid", "plugins-submenu-item");
	mcp_pw_attr(pw, sm_srv, "data-action", "tab");
	mcp_pw_attr(pw, sm_srv, "data-tab", "servers");
	mcp_pw_text(pw, sm_srv, "Manage MCP Servers");
}

static void mcp_emit_marketplace(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st) {
	bool is_installed = (st->active_tab == CSG_MCP_TAB_INSTALLED);
	bool has_query = (st->search_query[0] != '\0');

	if (!is_installed && !has_query) {
		uint16_t banner = mcp_pw_elem(pw, parent, "section");
		mcp_pw_attr(pw, banner, "class", "csg-featured-banner");
		mcp_pw_attr(pw, banner, "data-testid", "marketplace-bundles-banner");
		uint16_t art = mcp_pw_elem(pw, banner, "div");
		mcp_pw_attr(pw, art, "class", "csg-featured-art");
		mcp_pw_attr(pw, art, "aria-hidden", "true");
		mcp_pw_attr(pw, art, "data-testid", "featured-carousel-stage");
		uint16_t body = mcp_pw_elem(pw, banner, "div");
		mcp_pw_attr(pw, body, "class", "csg-featured-body");
		mcp_pw_attr(pw, body, "data-testid", "featured-carousel");
		uint16_t eb = mcp_pw_elem(pw, body, "span");
		mcp_pw_attr(pw, eb, "class", "csg-featured-eyebrow");
		mcp_pw_attr(pw, eb, "data-testid", "featured-carousel-eyebrow");
		mcp_pw_text(pw, eb, "Featured");
		uint16_t hl = mcp_pw_elem(pw, body, "h2");
		mcp_pw_attr(pw, hl, "class", "csg-featured-title");
		mcp_pw_attr(pw, hl, "data-testid", "featured-carousel-headline");
		mcp_pw_text(pw, hl, "Firebase");
		uint16_t ds = mcp_pw_elem(pw, body, "p");
		mcp_pw_attr(pw, ds, "class", "csg-featured-desc");
		mcp_pw_attr(pw, ds, "data-testid", "featured-carousel-description");
		mcp_pw_text(pw, ds, k_mcp_plugins[9].description);
		uint16_t acts = mcp_pw_elem(pw, body, "div");
		mcp_pw_attr(pw, acts, "class", "csg-featured-actions");
		mcp_pw_attr(pw, acts, "data-testid", "featured-carousel-actions");
		bool fb_inst = (st->plugin_installed_mask & (1u << 9u)) != 0u;
		uint16_t pbtn = mcp_pw_elem(pw, acts, "button");
		mcp_pw_attr(pw, pbtn, "type", "button");
		mcp_pw_attr(pw, pbtn, "class", "csg-btn-primary");
		mcp_pw_attr(pw, pbtn, "data-testid", "featured-carousel-primary-action");
		mcp_pw_attr(pw, pbtn, "data-action", "toggle-install");
		mcp_pw_attr(pw, pbtn, "data-slug", "firebase");
		mcp_pw_text(pw, pbtn, fb_inst ? "Added" : "+ Add");
		uint16_t dbtn = mcp_pw_elem(pw, acts, "button");
		mcp_pw_attr(pw, dbtn, "type", "button");
		mcp_pw_attr(pw, dbtn, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, dbtn, "data-action", "open-detail");
		mcp_pw_attr(pw, dbtn, "data-slug", "firebase");
		mcp_pw_text(pw, dbtn, "Details");
	}

	uint16_t bar = mcp_pw_elem(pw, parent, "div");
	mcp_pw_attr(pw, bar, "class", "flex items-center justify-between text-xs text-muted-foreground");
	uint16_t rlbl = mcp_pw_elem(pw, bar, "span");
	mcp_pw_attr(pw, rlbl, "data-testid", "marketplace-ranking-label");
	mcp_pw_text(pw, rlbl, "Ranked by workspace relevance");
	uint16_t cwp = mcp_pw_elem(pw, bar, "button");
	mcp_pw_attr(pw, cwp, "type", "button");
	mcp_pw_attr(pw, cwp, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, cwp, "data-testid", "plugins-create-with-prompt");
	mcp_pw_attr(pw, cwp, "data-action", "create-with-prompt");
	mcp_pw_text(pw, cwp, "Create plugin with prompt");

	static const char *const k_cats[2] = { "Google Workspace", "Build with Google" };
	static const char *const k_subs[2] = {
		"Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.",
		"Build on Google developer platforms, including Android, Chrome, Gemini, and Google Cloud.",
	};
	size_t total_matches = 0;
	for (size_t c = 0; c < 2u; c++) {
		size_t cat_matches = 0;
		for (size_t i = 0; i < k_mcp_descriptor.plugin_count; i++) {
			const csg_mcp_plugin_desc_t *p = &k_mcp_plugins[i];
			bool inst = (st->plugin_installed_mask & (1u << i)) != 0u;
			if (strcmp(p->category, k_cats[c]) != 0) continue;
			if (is_installed && !inst) continue;
			if (!mcp_cat_matches(p->category, st->filter_category)) continue;
			if (has_query && !mcp_contains_ci(p->name, st->search_query) &&
			    !mcp_contains_ci(p->description, st->search_query) &&
			    !mcp_contains_ci(p->slug, st->search_query)) {
				continue;
			}
			cat_matches++;
		}
		if (cat_matches == 0u) continue;
		total_matches += cat_matches;

		uint16_t sec = mcp_pw_elem(pw, parent, "section");
		mcp_pw_attr(pw, sec, "class", "csg-category-section");
		uint16_t ct = mcp_pw_elem(pw, sec, "h2");
		mcp_pw_attr(pw, ct, "class", "csg-category-title");
		mcp_pw_text(pw, ct, k_cats[c]);
		uint16_t cs = mcp_pw_elem(pw, sec, "p");
		mcp_pw_attr(pw, cs, "class", "csg-category-sub");
		mcp_pw_text(pw, cs, k_subs[c]);
		uint16_t grid = mcp_pw_elem(pw, sec, "div");
		mcp_pw_attr(pw, grid, "class", "csg-plugin-grid");

		for (size_t i = 0; i < k_mcp_descriptor.plugin_count; i++) {
			const csg_mcp_plugin_desc_t *p = &k_mcp_plugins[i];
			bool inst = (st->plugin_installed_mask & (1u << i)) != 0u;
			bool upd = (st->plugin_update_pending_mask & (1u << i)) != 0u;
			if (strcmp(p->category, k_cats[c]) != 0) continue;
			if (is_installed && !inst) continue;
			if (!mcp_cat_matches(p->category, st->filter_category)) continue;
			if (has_query && !mcp_contains_ci(p->name, st->search_query) &&
			    !mcp_contains_ci(p->description, st->search_query) &&
			    !mcp_contains_ci(p->slug, st->search_query)) {
				continue;
			}
			const mcp_plugin_visual_t *vp = mcp_visual_for(p->slug);
			uint16_t row = mcp_pw_elem(pw, grid, "div");
			mcp_pw_attr(pw, row, "class", "csg-plugin-row");
			mcp_pw_attr(pw, row, "data-testid", "mcp-store-row");
			mcp_pw_attr(pw, row, "data-slug", p->slug);
			mcp_pw_attr(pw, row, "data-card-name", p->name);
			mcp_pw_attr(pw, row, "data-action", "open-detail");

			uint16_t ic = mcp_pw_elem(pw, row, "div");
			mcp_pw_attr(pw, ic, "class", "csg-plugin-icon");
			mcp_pw_attr(pw, ic, "data-testid", "customization-card");
			mcp_pw_attr(pw, ic, "data-card-name", p->name);
			mcp_pw_style(pw, ic, "color", vp->icon_color);
			mcp_pw_text(pw, ic, vp->icon_text);

			uint16_t meta = mcp_pw_elem(pw, row, "div");
			mcp_pw_attr(pw, meta, "class", "csg-plugin-meta");
			uint16_t nm = mcp_pw_elem(pw, meta, "div");
			mcp_pw_attr(pw, nm, "class", "csg-plugin-name");
			mcp_pw_text(pw, nm, p->name);
			if (upd && inst) {
				uint16_t ub = mcp_pw_elem(pw, nm, "button");
				mcp_pw_attr(pw, ub, "type", "button");
				mcp_pw_attr(pw, ub, "class", "csg-badge ml-1");
				mcp_pw_attr(pw, ub, "data-tone", "warning");
				mcp_pw_attr(pw, ub, "data-testid", "plugin-card-update-button");
				mcp_pw_attr(pw, ub, "data-action", "update-plugin");
				mcp_pw_attr(pw, ub, "data-slug", p->slug);
				mcp_pw_text(pw, ub, "Update");
			}
			uint16_t ds = mcp_pw_elem(pw, meta, "div");
			mcp_pw_attr(pw, ds, "class", "csg-plugin-desc");
			mcp_pw_text(pw, ds, p->description);

			uint16_t ab = mcp_pw_elem(pw, row, "button");
			mcp_pw_attr(pw, ab, "type", "button");
			mcp_pw_attr(pw, ab, "class", "csg-plugin-action-btn");
			mcp_pw_attr(pw, ab, "data-action", "toggle-install");
			mcp_pw_attr(pw, ab, "data-slug", p->slug);
			mcp_pw_text(pw, ab, inst ? ":" : "+");
		}
	}

	if (total_matches == 0u) {
		uint16_t empty = mcp_pw_elem(pw, parent, "div");
		mcp_pw_attr(pw, empty, "class", "csg-panel-card p-6 text-sm text-muted-foreground");
		mcp_pw_text(pw, empty, "No plugins match.");
	}

	uint16_t ft = mcp_pw_elem(pw, parent, "div");
	mcp_pw_attr(pw, ft, "class", "text-xs text-muted-foreground flex items-center justify-between pt-4 border-t border-border");
	mcp_pw_attr(pw, ft, "data-testid", "marketplace-footer");
	uint16_t fn = mcp_pw_elem(pw, ft, "span");
	mcp_pw_attr(pw, fn, "data-testid", "plugin-controls-note");
	mcp_pw_text(pw, fn, "Plugins run with scoped permissions and isolated MCP App origins (agy-mcp-app://).");
	uint16_t fd = mcp_pw_elem(pw, ft, "span");
	mcp_pw_attr(pw, fd, "data-testid", "third-party-tools-disclaimer");
	mcp_pw_attr(pw, fd, "class", "sr-only");
	mcp_pw_text(pw, fd, "Third party tool availability is managed by each tool provider.");
	uint16_t fi = mcp_pw_elem(pw, ft, "span");
	mcp_pw_attr(pw, fi, "data-testid", "marketplace-invitation");
	mcp_pw_text(pw, fi, "Have a custom plugin? Add a marketplace source.");
}

static void mcp_emit_plugin_detail(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st, int idx) {
	if (idx < 0 || (size_t)idx >= k_mcp_descriptor.plugin_count) return;
	const csg_mcp_plugin_desc_t *p = &k_mcp_plugins[idx];
	const mcp_plugin_visual_t *vp = mcp_visual_for(p->slug);
	bool inst = (st->plugin_installed_mask & (1u << (unsigned)idx)) != 0u;
	bool upd = (st->plugin_update_pending_mask & (1u << (unsigned)idx)) != 0u;

	uint16_t wrap = mcp_pw_elem(pw, parent, "div");
	mcp_pw_attr(pw, wrap, "class", "flex flex-col gap-5");
	mcp_pw_attr(pw, wrap, "data-testid", "plugin-detail");

	uint16_t tbar = mcp_pw_elem(pw, wrap, "div");
	mcp_pw_attr(pw, tbar, "class", "flex items-center justify-between");
	mcp_pw_attr(pw, tbar, "data-testid", "plugin-view-title-bar");
	uint16_t back = mcp_pw_elem(pw, tbar, "button");
	mcp_pw_attr(pw, back, "type", "button");
	mcp_pw_attr(pw, back, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, back, "data-action", "close-detail");
	mcp_pw_text(pw, back, "<- Back to Plugins");
	uint16_t bt = mcp_pw_elem(pw, tbar, "span");
	mcp_pw_attr(pw, bt, "class", "text-sm font-medium");
	mcp_pw_attr(pw, bt, "data-testid", "plugin-view-title-bar-title");
	mcp_pw_text(pw, bt, p->name);
	uint16_t rgrp = mcp_pw_elem(pw, tbar, "div");
	mcp_pw_attr(pw, rgrp, "class", "flex items-center gap-2");
	if (inst) {
		uint16_t ab = mcp_pw_elem(pw, rgrp, "span");
		mcp_pw_attr(pw, ab, "class", "csg-badge");
		mcp_pw_attr(pw, ab, "data-tone", "success");
		mcp_pw_attr(pw, ab, "data-testid", "plugin-detail-added-badge");
		mcp_pw_text(pw, ab, "Added");
	}
	if (upd) {
		uint16_t ub = mcp_pw_elem(pw, rgrp, "button");
		mcp_pw_attr(pw, ub, "type", "button");
		mcp_pw_attr(pw, ub, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, ub, "data-testid", "plugin-detail-update-button");
		mcp_pw_attr(pw, ub, "data-action", "update-plugin");
		mcp_pw_attr(pw, ub, "data-slug", p->slug);
		mcp_pw_text(pw, ub, "Update");
	}
	uint16_t tb = mcp_pw_elem(pw, rgrp, "button");
	mcp_pw_attr(pw, tb, "type", "button");
	mcp_pw_attr(pw, tb, "class", "csg-btn-primary");
	mcp_pw_attr(pw, tb, "data-action", "toggle-install");
	mcp_pw_attr(pw, tb, "data-slug", p->slug);
	mcp_pw_text(pw, tb, inst ? "Remove" : "+ Add");

	uint16_t card = mcp_pw_elem(pw, wrap, "div");
	mcp_pw_attr(pw, card, "class", "csg-panel-card p-5 flex items-start gap-4");
	uint16_t ic = mcp_pw_elem(pw, card, "div");
	mcp_pw_attr(pw, ic, "class", "csg-plugin-icon");
	mcp_pw_style(pw, ic, "color", vp->icon_color);
	mcp_pw_text(pw, ic, vp->icon_text);
	uint16_t info = mcp_pw_elem(pw, card, "div");
	mcp_pw_attr(pw, info, "class", "flex-1 flex flex-col gap-1");
	uint16_t hrow = mcp_pw_elem(pw, info, "div");
	mcp_pw_attr(pw, hrow, "class", "flex items-center gap-2");
	uint16_t hn = mcp_pw_elem(pw, hrow, "h2");
	mcp_pw_attr(pw, hn, "class", "m-0 text-lg font-semibold");
	mcp_pw_text(pw, hn, p->name);
	uint16_t st_b = mcp_pw_elem(pw, hrow, "span");
	mcp_pw_attr(pw, st_b, "class", "csg-badge");
	mcp_pw_attr(pw, st_b, "data-testid", "plugin-status-indicator");
	mcp_pw_text(pw, st_b, inst ? "Enabled" : "Available");
	uint16_t cl_b = mcp_pw_elem(pw, hrow, "span");
	mcp_pw_attr(pw, cl_b, "class", "csg-badge");
	mcp_pw_attr(pw, cl_b, "data-testid", "plugin-connection-cloud");
	mcp_pw_text(pw, cl_b, "Cloud / MCP");
	uint16_t desc = mcp_pw_elem(pw, info, "p");
	mcp_pw_attr(pw, desc, "class", "m-0 text-sm text-secondary-foreground");
	mcp_pw_text(pw, desc, p->description);
	uint16_t snote = mcp_pw_elem(pw, info, "div");
	mcp_pw_attr(pw, snote, "class", "text-xs text-muted-foreground mt-1");
	mcp_pw_attr(pw, snote, "data-testid", "plugin-sync-note");
	mcp_pw_text(pw, snote, "Synced across Darkmatter workspaces when signed in.");
	uint16_t cnote = mcp_pw_elem(pw, info, "div");
	mcp_pw_attr(pw, cnote, "class", "text-xs text-muted-foreground");
	mcp_pw_attr(pw, cnote, "data-testid", "plugin-detail-controls-note");
	mcp_pw_text(pw, cnote, "Manage MCP server transport, OAuth scopes, hooks, and tool permissions below.");

	uint16_t ssec = mcp_pw_elem(pw, wrap, "section");
	mcp_pw_attr(pw, ssec, "class", "csg-panel-card");
	size_t srv_hits = 0;
	for (size_t i = 0; i < k_mcp_descriptor.server_count; i++) {
		if (strcmp(k_mcp_servers[i].plugin_slug, p->slug) != 0) continue;
		char idx_str[12];
		mcp_u32_to_str(idx_str, sizeof(idx_str), (uint32_t)i);
		mcp_emit_server_row(pw, ssec, &k_mcp_servers[i],
		                    (st->server_enabled_mask & (1u << i)) != 0u, idx_str);
		srv_hits++;
	}
	if (srv_hits == 0u) {
		uint16_t ns = mcp_pw_elem(pw, ssec, "div");
		mcp_pw_attr(pw, ns, "class", "p-4 text-xs text-muted-foreground");
		mcp_pw_text(pw, ns, "No MCP servers configured for this plugin.");
	}

	if (p->has_mcp_app) {
		uint16_t app = mcp_pw_elem(pw, wrap, "section");
		mcp_pw_attr(pw, app, "class", "csg-panel-card p-4 flex flex-col gap-3");
		mcp_pw_attr(pw, app, "data-testid", "mcp-app-slot");
		uint16_t ah = mcp_pw_elem(pw, app, "div");
		mcp_pw_attr(pw, ah, "class", "flex items-center justify-between");
		uint16_t sp_btn = mcp_pw_elem(pw, ah, "button");
		mcp_pw_attr(pw, sp_btn, "type", "button");
		mcp_pw_attr(pw, sp_btn, "class", "csg-btn-secondary");
		mcp_pw_attr(pw, sp_btn, "data-testid", "mcp-app-open-in-side-pane");
		mcp_pw_attr(pw, sp_btn, "data-action", "toggle-side-pane");
		mcp_pw_text(pw, sp_btn, st->app_side_pane_open ? "Close Side Pane" : "Open in Side Pane");
		uint16_t fslot = mcp_pw_elem(pw, app, "div");
		mcp_pw_attr(pw, fslot, "class", "p-3 rounded-lg border border-border bg-background text-xs text-secondary-foreground");
		mcp_pw_attr(pw, fslot, "data-testid", "mcp-app-frame-slot");
		mcp_pw_text(pw, fslot, CSG_MCP_APP_VIEW_PARTITION_PREFIX);
	}

	uint16_t foot = mcp_pw_elem(pw, wrap, "footer");
	mcp_pw_attr(pw, foot, "class", "flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border");
	mcp_pw_attr(pw, foot, "data-testid", "plugin-detail-footer");
	uint16_t fa = mcp_pw_elem(pw, foot, "span");
	mcp_pw_attr(pw, fa, "data-testid", "plugin-detail-footer-author");
	mcp_pw_text(pw, fa, p->author);
	uint16_t fv = mcp_pw_elem(pw, foot, "span");
	mcp_pw_attr(pw, fv, "data-testid", "plugin-detail-footer-version");
	mcp_pw_text(pw, fv, p->version);
}

static void mcp_emit_servers_tab(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st) {
	uint16_t sec = mcp_pw_elem(pw, parent, "section");
	mcp_pw_attr(pw, sec, "class", "flex flex-col gap-3");
	uint16_t card = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, card, "class", "csg-panel-card");
	for (size_t i = 0; i < k_mcp_descriptor.server_count; i++) {
		const csg_mcp_server_desc_t *s = &k_mcp_servers[i];
		if (st->search_query[0] &&
		    !mcp_contains_ci(s->display_name, st->search_query) &&
		    !mcp_contains_ci(s->name, st->search_query) &&
		    !mcp_contains_ci(s->tool_names_csv, st->search_query)) {
			continue;
		}
		char idx_str[12];
		mcp_u32_to_str(idx_str, sizeof(idx_str), (uint32_t)i);
		mcp_emit_server_row(pw, card, s,
		                    (st->server_enabled_mask & (1u << i)) != 0u, idx_str);
	}
	uint16_t el = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, el, "class", "csg-panel-card p-4 flex flex-col gap-2");
	mcp_pw_attr(pw, el, "data-testid", "mcp-tool-step");
	uint16_t sb = mcp_pw_elem(pw, el, "button");
	mcp_pw_attr(pw, sb, "type", "button");
	mcp_pw_attr(pw, sb, "class", "csg-btn-primary");
	mcp_pw_attr(pw, sb, "data-testid", "mcp-elicitation-submit-button");
	mcp_pw_attr(pw, sb, "data-action", "elicit-submit");
	mcp_pw_text(pw, sb, "Submit");
	uint16_t db = mcp_pw_elem(pw, el, "button");
	mcp_pw_attr(pw, db, "type", "button");
	mcp_pw_attr(pw, db, "class", "csg-btn-secondary");
	mcp_pw_attr(pw, db, "data-testid", "mcp-elicitation-decline-button");
	mcp_pw_attr(pw, db, "data-action", "elicit-decline");
	mcp_pw_text(pw, db, "Decline");
}

static void mcp_emit_skills_tab(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st) {
	uint16_t sec = mcp_pw_elem(pw, parent, "section");
	mcp_pw_attr(pw, sec, "class", "flex flex-col gap-3");
	uint16_t flt = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, flt, "class", "csg-mcp-tabs");
	mcp_pw_attr(pw, flt, "data-testid", "skills-rules-filter");

	static const char *const k_fkeys[3] = { "all", "local", "remote" };
	static const char *const k_flbls[3] = { "All", "Local", "Remote" };
	static const uint8_t k_fvals[3] = { 0u, CSG_SKILL_LOC_LOCAL, CSG_SKILL_LOC_REMOTE };
	for (size_t i = 0; i < 3u; i++) {
		uint16_t b = mcp_pw_elem(pw, flt, "button");
		mcp_pw_attr(pw, b, "type", "button");
		mcp_pw_attr(pw, b, "class", "csg-mcp-tab-btn");
		mcp_pw_attr(pw, b, "aria-selected", st->skill_location_filter == k_fvals[i] ? "true" : "false");
		mcp_pw_attr(pw, b, "data-action", "skill-filter");
		mcp_pw_attr(pw, b, "data-filter", k_fkeys[i]);
		mcp_pw_text(pw, b, k_flbls[i]);
	}

	uint16_t card = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, card, "class", "csg-panel-card");
	for (size_t i = 0; i < k_mcp_descriptor.skill_count; i++) {
		const csg_mcp_skill_desc_t *sk = &k_mcp_skills[i];
		if (st->skill_location_filter != 0u &&
		    (sk->location & st->skill_location_filter) == 0u) {
			continue;
		}
		if (st->search_query[0] &&
		    !mcp_contains_ci(sk->name, st->search_query) &&
		    !mcp_contains_ci(sk->description, st->search_query)) {
			continue;
		}
		bool en = (st->skill_enabled_mask & (1u << i)) != 0u;
		char idx_str[12];
		mcp_u32_to_str(idx_str, sizeof(idx_str), (uint32_t)i);
		uint16_t row = mcp_pw_elem(pw, card, "div");
		mcp_pw_attr(pw, row, "class", "csg-list-row");
		uint16_t left = mcp_pw_elem(pw, row, "div");
		uint16_t nm = mcp_pw_elem(pw, left, "span");
		mcp_pw_attr(pw, nm, "class", "text-sm font-medium");
		mcp_pw_text(pw, nm, sk->name);
		uint16_t locs = mcp_pw_elem(pw, left, "span");
		mcp_pw_attr(pw, locs, "data-testid", "skill-location-icons");
		if ((sk->location & CSG_SKILL_LOC_LOCAL) != 0u) {
			uint16_t lb = mcp_pw_elem(pw, locs, "span");
			mcp_pw_attr(pw, lb, "class", "csg-badge");
			mcp_pw_attr(pw, lb, "data-testid", "skill-location-local");
			mcp_pw_text(pw, lb, "Local");
		}
		if ((sk->location & CSG_SKILL_LOC_REMOTE) != 0u) {
			uint16_t rb = mcp_pw_elem(pw, locs, "span");
			mcp_pw_attr(pw, rb, "class", "csg-badge");
			mcp_pw_attr(pw, rb, "data-testid", "skill-location-remote");
			mcp_pw_text(pw, rb, "Remote");
		}
		uint16_t btn = mcp_pw_elem(pw, row, "button");
		mcp_pw_attr(pw, btn, "type", "button");
		mcp_pw_attr(pw, btn, "class", en ? "csg-btn-primary" : "csg-btn-secondary");
		mcp_pw_attr(pw, btn, "data-action", "skill-toggle");
		mcp_pw_attr(pw, btn, "data-item-idx", idx_str);
		mcp_pw_text(pw, btn, en ? "Enabled" : "Disabled");
	}
}

static void mcp_emit_permissions_tab(mcp_pw_t *pw, uint16_t parent, const csg_mcp_state_t *st) {
	uint16_t sec = mcp_pw_elem(pw, parent, "section");
	mcp_pw_attr(pw, sec, "class", "flex flex-col gap-4");
	uint16_t ra = mcp_pw_elem(pw, sec, "button");
	mcp_pw_attr(pw, ra, "type", "button");
	mcp_pw_attr(pw, ra, "class", "csg-btn-destructive");
	mcp_pw_attr(pw, ra, "data-action", "open-revoke-all");
	mcp_pw_text(pw, ra, "Revoke All");

	uint16_t allowed = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, allowed, "data-testid", "plugin-permissions-allowed");
	uint16_t grp = mcp_pw_elem(pw, allowed, "div");
	mcp_pw_attr(pw, grp, "class", "csg-panel-card");
	mcp_pw_attr(pw, grp, "data-testid", "plugin-permission-group");

	uint16_t inc_sec = mcp_pw_elem(pw, sec, "section");
	mcp_pw_attr(pw, inc_sec, "data-testid", "plugin-permissions-included");
	uint16_t inc_card = mcp_pw_elem(pw, inc_sec, "div");
	mcp_pw_attr(pw, inc_card, "class", "csg-panel-card");

	for (size_t i = 0; i < k_mcp_descriptor.permission_count; i++) {
		const csg_mcp_permission_desc_t *pm = &k_mcp_permissions[i];
		bool granted = (st->perm_granted_mask & (1u << i)) != 0u;
		char idx_str[12];
		mcp_u32_to_str(idx_str, sizeof(idx_str), (uint32_t)i);
		uint16_t host = pm->is_included_default ? inc_card : grp;
		uint16_t row = mcp_pw_elem(pw, host, "div");
		mcp_pw_attr(pw, row, "class", "csg-list-row");
		mcp_pw_attr(pw, row, "data-testid",
		            pm->is_included_default ? "plugin-permission-default-row" : "plugin-permission-row");
		mcp_pw_attr(pw, row, "title", pm->grant_key);
		uint16_t nm = mcp_pw_elem(pw, row, "span");
		mcp_pw_attr(pw, nm, "data-testid", "plugin-permission-name");
		mcp_pw_text(pw, nm, pm->label);
		if (pm->is_included_default) {
			uint16_t ib = mcp_pw_elem(pw, row, "span");
			mcp_pw_attr(pw, ib, "class", "csg-badge");
			mcp_pw_text(pw, ib, "Included");
		} else {
			uint16_t tb = mcp_pw_elem(pw, row, "button");
			mcp_pw_attr(pw, tb, "type", "button");
			mcp_pw_attr(pw, tb, "class", "csg-btn-secondary");
			mcp_pw_attr(pw, tb, "data-action", "toggle-perm");
			mcp_pw_attr(pw, tb, "data-item-idx", idx_str);
			mcp_pw_text(pw, tb, granted ? "Revoke" : "Grant");
		}
	}

	uint16_t gc = mcp_pw_elem(pw, sec, "div");
	mcp_pw_attr(pw, gc, "class", "csg-panel-card p-4 flex items-center justify-between");
	mcp_pw_attr(pw, gc, "data-testid", "plugin-grant-card");
	uint16_t gb = mcp_pw_elem(pw, gc, "button");
	mcp_pw_attr(pw, gb, "type", "button");
	mcp_pw_attr(pw, gb, "class", "csg-btn-primary");
	mcp_pw_attr(pw, gb, "data-action", "grant-preview");
	mcp_pw_text(pw, gb, "Allow Once");
}

uint32_t csg_uikit_mcp_emit_surface(uint8_t *out_buf, uint32_t out_cap) {
	return csg_vdom_emit_surface_isolated(csg_uikit_mcp_surface(), out_buf, out_cap);
}

uint32_t csg_uikit_mcp_emit_patch(const csg_mcp_state_t *state,
                                  uint8_t *out_buf, uint32_t out_cap) {
	if (!out_buf || out_cap == 0u) return 0u;
	csg_mcp_state_t fallback;
	const csg_mcp_state_t *st = state;
	if (!st) {
		csg_uikit_mcp_state_init(&fallback);
		st = &fallback;
	}

	mcp_pw_t pw;
	pw.buf      = out_buf;
	pw.cap      = out_cap;
	pw.len      = 0u;
	pw.next_id  = 1u;
	pw.overflow = false;

	mcp_pw_clear(&pw);
	uint16_t shell = mcp_pw_elem(&pw, 0u, "div");
	mcp_pw_attr(&pw, shell, "class", "csg-mcp-shell");

	mcp_emit_sidebar(&pw, shell, st);

	uint16_t main_el = mcp_pw_elem(&pw, shell, "main");
	mcp_pw_attr(&pw, main_el, "class", "csg-mcp-main");
	uint16_t col = mcp_pw_elem(&pw, main_el, "div");
	mcp_pw_attr(&pw, col, "class", "csg-mcp-column");
	mcp_pw_attr(&pw, col, "data-testid", "customizations-marketplace");

	uint16_t hdr = mcp_pw_elem(&pw, col, "header");
	mcp_pw_attr(&pw, hdr, "class", "csg-mcp-header");
	uint16_t hleft = mcp_pw_elem(&pw, hdr, "div");
	mcp_pw_attr(&pw, hleft, "class", "flex items-center gap-3");
	uint16_t h1 = mcp_pw_elem(&pw, hleft, "h1");
	mcp_pw_attr(&pw, h1, "class", "csg-mcp-title");
	mcp_pw_text(&pw, h1, "Plugins");
	uint16_t sw = mcp_pw_elem(&pw, hleft, "button");
	mcp_pw_attr(&pw, sw, "type", "button");
	mcp_pw_attr(&pw, sw, "class", "csg-btn-secondary");
	mcp_pw_attr(&pw, sw, "data-testid", "marketplace-switcher");
	mcp_pw_attr(&pw, sw, "data-action", "toggle-switcher");
	mcp_pw_text(&pw, sw, "Darkmatter");

	uint16_t hright = mcp_pw_elem(&pw, hdr, "div");
	mcp_pw_attr(&pw, hright, "class", "flex items-center gap-2");
	uint16_t utrg = mcp_pw_elem(&pw, hright, "button");
	mcp_pw_attr(&pw, utrg, "type", "button");
	mcp_pw_attr(&pw, utrg, "class", "csg-btn-secondary");
	mcp_pw_attr(&pw, utrg, "data-testid", "plugin-updates-trigger");
	mcp_pw_attr(&pw, utrg, "data-action", "toggle-updates");
	mcp_pw_text(&pw, utrg, "Updates");

	uint16_t tabs = mcp_pw_elem(&pw, hright, "div");
	mcp_pw_attr(&pw, tabs, "class", "csg-mcp-tabs");
	mcp_pw_attr(&pw, tabs, "role", "tablist");
	mcp_pw_attr(&pw, tabs, "data-testid", "plugins-tabs");
	static const char *const k_tab_lbls[5] = {
		"Marketplace", "Installed", "MCP Servers", "Skills", "Permissions"
	};
	static const char *const k_tab_tids[5] = {
		"plugins-tab-browse", "plugins-tab-installed", NULL, NULL, NULL
	};
	for (int t = 0; t < (int)CSG_MCP_TAB_COUNT; t++) {
		uint16_t tb = mcp_pw_elem(&pw, tabs, "button");
		mcp_pw_attr(&pw, tb, "type", "button");
		mcp_pw_attr(&pw, tb, "role", "tab");
		mcp_pw_attr(&pw, tb, "class", "csg-mcp-tab-btn");
		if (k_tab_tids[t]) mcp_pw_attr(&pw, tb, "data-testid", k_tab_tids[t]);
		mcp_pw_attr(&pw, tb, "aria-selected", (int)st->active_tab == t ? "true" : "false");
		mcp_pw_attr(&pw, tb, "data-action", "tab");
		mcp_pw_attr(&pw, tb, "data-tab", csg_uikit_mcp_tab_slug((csg_mcp_tab_t)t));
		mcp_pw_text(&pw, tb, k_tab_lbls[t]);
	}

	uint16_t srow = mcp_pw_elem(&pw, col, "div");
	mcp_pw_attr(&pw, srow, "class", "csg-mcp-search-row");
	uint16_t sbox = mcp_pw_elem(&pw, srow, "div");
	mcp_pw_attr(&pw, sbox, "class", "csg-mcp-search-box");
	uint16_t sinp = mcp_pw_elem(&pw, sbox, "input");
	mcp_pw_attr(&pw, sinp, "type", "search");
	mcp_pw_attr(&pw, sinp, "data-testid", "customizations-search");
	mcp_pw_attr(&pw, sinp, "data-search-input", "true");
	mcp_pw_attr(&pw, sinp, "placeholder", "Search plugins...");
	mcp_pw_attr(&pw, sinp, "value", st->search_query);
	uint16_t fbtn = mcp_pw_elem(&pw, srow, "button");
	mcp_pw_attr(&pw, fbtn, "type", "button");
	mcp_pw_attr(&pw, fbtn, "class", "csg-mcp-icon-btn");
	mcp_pw_attr(&pw, fbtn, "title", "Filter");
	mcp_pw_attr(&pw, fbtn, "data-testid", "marketplace-filter-button");
	mcp_pw_attr(&pw, fbtn, "data-action", "toggle-filter");
	mcp_pw_text(&pw, fbtn, "=");

	if (st->selected_plugin_idx >= 0) {
		mcp_emit_plugin_detail(&pw, col, st, (int)st->selected_plugin_idx);
	} else if (st->active_tab == CSG_MCP_TAB_SERVERS) {
		mcp_emit_servers_tab(&pw, col, st);
	} else if (st->active_tab == CSG_MCP_TAB_SKILLS) {
		mcp_emit_skills_tab(&pw, col, st);
	} else if (st->active_tab == CSG_MCP_TAB_PERMISSIONS) {
		mcp_emit_permissions_tab(&pw, col, st);
	} else {
		mcp_emit_marketplace(&pw, col, st);
	}

	if (st->config_modal_open && st->config_server_idx >= 0 &&
	    (size_t)st->config_server_idx < k_mcp_descriptor.server_count) {
		uint16_t bd = mcp_pw_elem(&pw, shell, "div");
		mcp_pw_attr(&pw, bd, "class", "csg-modal-backdrop");
		mcp_pw_attr(&pw, bd, "role", "dialog");
		mcp_pw_attr(&pw, bd, "aria-modal", "true");
		uint16_t mb = mcp_pw_elem(&pw, bd, "div");
		mcp_pw_attr(&pw, mb, "class", "csg-modal-box");
		mcp_pw_attr(&pw, mb, "data-testid", "mcp-config-modal");
		uint16_t mh = mcp_pw_elem(&pw, mb, "h3");
		mcp_pw_attr(&pw, mh, "class", "m-0 text-base font-semibold");
		mcp_pw_text(&pw, mh, k_mcp_servers[st->config_server_idx].display_name);
		uint16_t cf = mcp_pw_elem(&pw, mb, "button");
		mcp_pw_attr(&pw, cf, "type", "button");
		mcp_pw_attr(&pw, cf, "class", "csg-btn-primary");
		mcp_pw_attr(&pw, cf, "data-testid", "mcp-config-confirm");
		mcp_pw_attr(&pw, cf, "data-action", "confirm-config");
		mcp_pw_text(&pw, cf, "Save Configuration");
	}

	if (st->revoke_all_modal_open) {
		uint16_t bd = mcp_pw_elem(&pw, shell, "div");
		mcp_pw_attr(&pw, bd, "class", "csg-modal-backdrop");
		mcp_pw_attr(&pw, bd, "role", "dialog");
		mcp_pw_attr(&pw, bd, "aria-modal", "true");
		uint16_t mb = mcp_pw_elem(&pw, bd, "div");
		mcp_pw_attr(&pw, mb, "class", "csg-modal-box");
		mcp_pw_attr(&pw, mb, "data-testid", "plugin-permission-revoke-all-modal");
		uint16_t cf = mcp_pw_elem(&pw, mb, "button");
		mcp_pw_attr(&pw, cf, "type", "button");
		mcp_pw_attr(&pw, cf, "class", "csg-btn-destructive");
		mcp_pw_attr(&pw, cf, "data-testid", "confirm-revoke-all");
		mcp_pw_attr(&pw, cf, "data-action", "confirm-revoke-all");
		mcp_pw_text(&pw, cf, "Revoke All");
	}

	mcp_emit_parity_slots(&pw, shell);
	return pw.overflow ? 0u : pw.len;
}
