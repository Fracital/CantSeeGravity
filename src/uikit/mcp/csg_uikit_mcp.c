#include "csg_uikit_mcp.h"

#include "web/csg_vdom.h"

#include <ctype.h>
#include <stdlib.h>
#include <string.h>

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
		0, "antigravity-workspace-mcp", "Antigravity Workspace MCP",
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
	{ 0, "mcp-app-development", "MCP App Development",  "Build, package, and debug MCP Apps for Antigravity.",                     CSG_SKILL_LOC_LOCAL,  "~/.gemini/antigravity/builtin/skills/mcp-app-development/SKILL.md", true,  false },
	{ 1, "agy-customizations",  "AGY Customizations",   "Skills, rules, plugins, hooks, and MCP server configuration guide.",      CSG_SKILL_LOC_LOCAL,  "~/.gemini/antigravity/builtin/skills/agy-customizations/SKILL.md",  true,  false },
	{ 2, "automation",          "Scheduled Automations","Design, create, verify, and troubleshoot scheduled background tasks.",    CSG_SKILL_LOC_BOTH,   "remote://google-workspace/skills/automation",                       true,  true  },
	{ 3, "generative-ui",       "Generative UI",        "Render rich interactive HTML widgets inline in chat or side pane.",       CSG_SKILL_LOC_REMOTE, "remote://antigravity/skills/generative-ui",                         false, true  },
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
 * surface. Fits within CSG_VDOM_MAX_NODES (128): 123 nodes total (200..322).
 * Sidebar trigger rect (8,112,240,32) and viewport (1829x983) are verbatim
 * from parity/dom/geometry.json; interior layout rects are measured from
 * parity/screenshots/03_plugins.png.
 */
static const csg_uikit_node_t k_mcp_nodes[] = {
	{ 200, 0, "div", "csg-mcp-mount", NULL, NULL, 0.00f, 0.00f, 1814.00f, 983.00f, 0, 0 },
	{ 201, 200, "a", "plugins-button", NULL, NULL, 8.00f, 118.00f, 239.00f, 32.00f, CSG_MCP_EV_OPEN_VIEW, EV_MASK_CLICK },
	{ 202, 200, "div", "confirm-revoke-all", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_PERM_REVOKE_ALL, EV_MASK_CLICK },
	{ 203, 200, "div", "marketplace-auto-load-skeleton", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 204, 200, "section", "marketplace-bundles-banner", NULL, NULL, 639.00f, 226.56f, 792.00f, 238.00f, CSG_MCP_EV_FEATURED_ADD, EV_MASK_CLICK },
	{ 205, 200, "button", "marketplace-filter-button", NULL, NULL, 1393.00f, 168.56f, 38.00f, 38.00f, CSG_MCP_EV_FILTER_TOGGLE, EV_MASK_CLICK },
	{ 206, 200, "div", "marketplace-filter-menu", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 207, 200, "div", "marketplace-footer", NULL, NULL, 639.00f, 1064.78f, 792.00f, 33.00f, 0, 0 },
	{ 208, 200, "span", "marketplace-invitation", NULL, NULL, 1154.42f, 1081.78f, 276.58f, 16.00f, 0, 0 },
	{ 209, 200, "span", "marketplace-ranking-label", NULL, NULL, 639.00f, 492.56f, 177.63f, 16.00f, 0, 0 },
	{ 210, 200, "div", "marketplace-search-bundles", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 211, 200, "div", "marketplace-skeleton", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 212, 200, "button", "marketplace-switcher", NULL, NULL, 722.64f, 64.00f, 116.17f, 32.00f, CSG_MCP_EV_SWITCHER_TOGGLE, EV_MASK_CLICK },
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
	{ 243, 200, "div", "mcp-store-row", NULL, NULL, 639.00f, 607.83f, 378.00f, 60.00f, CSG_MCP_EV_PLUGIN_SELECT_DETAIL, EV_MASK_CLICK },
	{ 244, 200, "div", "mcp-tool-step", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 245, 200, "div", "plugin-auth-scopes-toggle", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 246, 200, "button", "plugin-auto-updates-clear-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 247, 200, "button", "plugin-auto-updates-review-button", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 248, 200, "div", "plugin-auto-updates-row", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 249, 200, "div", "plugin-auto-updates-setup-warning", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 250, 200, "input", "plugin-auto-updates-toggle", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_AUTO_UPDATES_TOGGLE, EV_MASK_CLICK },
	{ 251, 200, "div", "plugin-card-fallback", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 252, 200, "button", "plugin-card-update-button", NULL, NULL, 1216.59f, 692.83f, 57.84f, 21.70f, CSG_MCP_EV_PLUGIN_UPDATE, EV_MASK_CLICK },
	{ 253, 200, "div", "plugin-connection-cloud", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 254, 200, "div", "plugin-context-provider-list", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 255, 200, "span", "plugin-controls-note", NULL, NULL, 639.00f, 1081.78f, 463.27f, 16.00f, 0, 0 },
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
	{ 301, 200, "button", "plugin-updates-trigger", NULL, NULL, 639.00f, 114.28f, 110.41f, 32.00f, CSG_MCP_EV_UPDATES_TOGGLE, EV_MASK_CLICK },
	{ 302, 200, "div", "plugin-view-title-bar", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 303, 200, "div", "plugin-view-title-bar-title", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 304, 200, "button", "plugins-create-with-prompt", NULL, NULL, 1226.33f, 484.56f, 204.67f, 32.00f, 0, 0 },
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
	{ 316, 200, "div", "plugins-tabs", NULL, NULL, 757.41f, 112.00f, 483.02f, 36.56f, 0, 0 },
	{ 317, 200, "button", "plugins-visibility-option", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 318, 200, "button", "plugins-visibility-trigger", NULL, NULL, 179.00f, 172.00f, 28.00f, 28.00f, 0, 0 },
	{ 319, 200, "div", "skill-location-icons", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 320, 200, "div", "skill-location-local", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 321, 200, "div", "skill-location-remote", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 322, 200, "div", "skills-rules-filter", NULL, NULL, 0.00f, 0.00f, 0.00f, 0.00f, CSG_MCP_EV_SKILL_FILTER_ALL, EV_MASK_CLICK },
	{ 323, 200, "div", "customizations-marketplace", NULL, NULL, 615.00f, 0.00f, 840.00f, 1177.78f, 0, 0 },
	{ 324, 200, "button", "plugins-tab-browse", NULL, NULL, 761.41f, 116.00f, 107.67f, 28.56f, CSG_MCP_EV_TAB_MARKETPLACE, EV_MASK_CLICK },
	{ 325, 200, "button", "plugins-tab-installed", NULL, NULL, 871.08f, 116.00f, 83.39f, 28.56f, CSG_MCP_EV_TAB_INSTALLED, EV_MASK_CLICK },
	{ 326, 200, "input", "customizations-search", NULL, NULL, 670.44f, 178.28f, 697.56f, 18.56f, CSG_MCP_EV_SEARCH_INPUT, EV_MASK_INPUT },
	{ 327, 200, "div", "featured-carousel-stage", NULL, NULL, 640.00f, 227.56f, 443.50f, 236.00f, 0, 0 },
	{ 328, 200, "div", "featured-carousel-member-tile", NULL, NULL, 671.91f, 273.48f, 66.17f, 66.17f, 0, 0 },
	{ 329, 200, "div", "featured-carousel", NULL, NULL, 1083.50f, 227.56f, 346.50f, 236.00f, 0, 0 },
	{ 330, 200, "span", "featured-carousel-eyebrow", NULL, NULL, 1115.50f, 264.48f, 286.50f, 17.14f, 0, 0 },
	{ 331, 200, "h2", "featured-carousel-headline", NULL, NULL, 1115.50f, 289.63f, 286.50f, 25.00f, 0, 0 },
	{ 332, 200, "p", "featured-carousel-description", NULL, NULL, 1115.50f, 322.63f, 286.50f, 54.00f, 0, 0 },
	{ 333, 200, "div", "featured-carousel-actions", NULL, NULL, 1115.50f, 394.63f, 286.50f, 32.00f, 0, 0 },
	{ 334, 200, "button", "featured-carousel-primary-action", NULL, NULL, 1115.50f, 394.63f, 75.30f, 32.00f, CSG_MCP_EV_FEATURED_ADD, EV_MASK_CLICK },
	{ 335, 200, "div", "customization-card", NULL, NULL, 649.00f, 617.83f, 40.00f, 40.00f, 0, 0 },
	{ 336, 200, "span", "third-party-tools-disclaimer", NULL, NULL, 638.00f, 1089.28f, 1.00f, 1.00f, 0, 0 },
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

void csg_uikit_mcp_state_init(csg_mcp_state_t *state) {
	if (!state) return;
	memset(state, 0, sizeof(*state));
	state->active_tab           = CSG_MCP_TAB_MARKETPLACE;
	state->selected_plugin_idx  = -1;
	state->config_server_idx    = -1;
	state->auto_updates_enabled = true;

	for (size_t i = 0; i < k_mcp_descriptor.plugin_count && i < 32u; i++) {
		if (k_mcp_plugins[i].installed_by_default) {
			state->plugin_installed_mask |= (1u << i);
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
	char *end = NULL;
	long val = strtol(payload, &end, 10);
	if (end == payload || val < 0 || (size_t)val >= max_count) return -1;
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
	case CSG_MCP_EV_PLUGIN_UPDATE:
		return true;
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
		if (!isdigit((unsigned char)*p)) return false;
		unsigned int val = 0;
		int digits = 0;
		while (isdigit((unsigned char)*p)) {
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
	while (*url && isspace((unsigned char)*url)) url++;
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
			host[n++] = (char)tolower((unsigned char)*host_start++);
		}
		if (*host_start != ']') return false;
	} else {
		while (*host_start && *host_start != '/' && *host_start != ':' &&
		       *host_start != '?' && *host_start != '#' && n + 1u < sizeof(host)) {
			host[n++] = (char)tolower((unsigned char)*host_start++);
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
		if (!(isalnum(c) || c == '-' || c == '_' || c == '.')) return false;
	}
	if (strstr(target_path, "..") != NULL) return false;
	return true;
}
