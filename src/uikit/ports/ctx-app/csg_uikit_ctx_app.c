#include "uikit/ports/ctx-app/csg_uikit_ctx_app.h"

#include <string.h>

/*
 * Application-level menus, tray menu, dock menu, logo chevron menu, and
 * top-level title menu bar ported 1:1 from:
 * - parity/reverse/asar/dist/menu.js
 * - parity/reverse/asar/dist/tray.js
 * - parity/reverse/asar/dist/main.js
 * - parity/reverse/asar/dist/updater.js
 * - parity/reverse/asar/dist/debugConsole.js
 * - parity/reverse/asar/dist/hubZoom.js
 * - parity/reverse/asar/dist/customPatches.js
 * - parity/reverse/asar/dist/computer/desktopTrayController.js
 * - parity/reverse/bundles/main.js (EIe logo chevron menu, Che title menu bar)
 * - parity/dom/menus/diffs/13_header_more_menu.json
 *
 * Strict C11, zero heap allocations, zero idle timers, 1:1 with
 * web/ui/ports/ctx-app/ctx_app_menus.js.
 */

#define CSG_ARRAY_LEN(a) (sizeof(a) / sizeof((a)[0]))

/* --------------------------------------------------------------------------
 * 1. Design tokens (exact parity with parity/css/custom_properties.json)
 * -------------------------------------------------------------------------- */
static const csg_uikit_token_t k_ctx_app_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--secondary-foreground",    "#BCBDC6" },
	{ "--muted-foreground",        "#87888F" },
	{ "--card",                    "#131317" },
	{ "--card-border",             "rgb(255 255 255 / 0.08)" },
	{ "--border",                  "rgb(255 255 255 / 0.06)" },
	{ "--glass-border",            "rgb(255 255 255 / 0.085)" },
	{ "--muted",                   "rgb(255 255 255 / 0.042)" },
	{ "--sidebar-muted",           "rgb(255 255 255 / 0.048)" },
	{ "--focus-ring-color",        "rgb(0 0 0 / 0.10)" },
	{ "--focus-ring-offset-color", "rgb(0 0 0 / 0.20)" },
	{ "--font-sans",               "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--font-weight-normal",      "400" },
	{ "--font-weight-medium",      "500" },
	{ "--font-weight-semibold",    "600" },
	{ "--nux-overlay-inset",       "5px" },
	{ "--nux-radius-md",           "12px" }
};

/* --------------------------------------------------------------------------
 * 2. Per-menu item tables (static const)
 * -------------------------------------------------------------------------- */

/* Menu 0: app_logo_menu (parity/reverse/bundles/main.js:23555-23560, EIe) */
static const csg_ctx_app_item_t k_items_app_logo_menu[] = {
	{
		"logo_file", "File", "", "folder", "menuitem", "app_logo_file_submenu",
		"menu:open-submenu", "app_logo_file_submenu", "parity/reverse/bundles/main.js:23557",
		5002u, 2301u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN),
		12.0f, 74.0f, 180.0f, 27.0f
	},
	{
		"logo_zoom", "Zoom", "", "zoom_in", "menuitem", "app_logo_zoom_submenu",
		"menu:open-submenu", "app_logo_zoom_submenu", "parity/reverse/bundles/main.js:23559",
		5003u, 2302u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN),
		12.0f, 102.0f, 180.0f, 27.0f
	},
	{
		"logo_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/bundles/main.js:23559",
		5004u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		12.0f, 132.0f, 180.0f, 1.0f
	},
	{
		"logo_version", "Version 1.24.0", "", "info", "presentation", "",
		"", "", "parity/reverse/bundles/main.js:23559",
		5005u, 0u, CSG_CTX_APP_ITEM_HEADER, CSG_CTX_APP_FLAG_DISABLED,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		12.0f, 136.0f, 180.0f, 22.0f
	},
	{
		"logo_check_updates", "Check for Updates", "", "refresh", "menuitem", "",
		"updater:check-for-updates", "manual=true", "parity/reverse/bundles/main.js:23560",
		5006u, 2303u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		12.0f, 159.0f, 180.0f, 27.0f
	}
};

/* Menu 1: app_logo_file_submenu (parity/reverse/bundles/main.js:23557-23559) */
static const csg_ctx_app_item_t k_items_app_logo_file_submenu[] = {
	{
		"logo_file_new_convo", "New Conversation", "CmdOrCtrl+N", "plus", "menuitem", "",
		"command:openNewConversation", "", "parity/reverse/bundles/main.js:23557",
		5008u, 2304u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 74.0f, 240.0f, 27.0f
	},
	{
		"logo_file_create_project", "Create Project", "", "folder_plus", "menuitem", "",
		"dialog:open-workspace", "create=true", "parity/reverse/bundles/main.js:23558",
		5009u, 2305u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 102.0f, 240.0f, 27.0f
	},
	{
		"logo_file_cmd_palette", "Open Command Palette", "CmdOrCtrl+Shift+P", "slash_square", "menuitem", "",
		"command:openCommandPaletteWithPrefix", "", "parity/reverse/bundles/main.js:23558",
		5010u, 2306u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 130.0f, 240.0f, 27.0f
	}
};

/* Menu 2: app_logo_zoom_submenu (parity/reverse/bundles/main.js:23559-23560) */
static const csg_ctx_app_item_t k_items_app_logo_zoom_submenu[] = {
	{
		"logo_zoom_in", "Zoom In", "CmdOrCtrl+Plus", "zoom_in", "menuitem", "",
		"window:zoom-in", "step=0.5", "parity/reverse/bundles/main.js:23559",
		5012u, 2307u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 102.0f, 180.0f, 27.0f
	},
	{
		"logo_zoom_out", "Zoom Out", "CmdOrCtrl+-", "zoom_out", "menuitem", "",
		"window:zoom-out", "step=-0.5", "parity/reverse/bundles/main.js:23559",
		5013u, 2308u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 130.0f, 180.0f, 27.0f
	},
	{
		"logo_zoom_reset", "Reset Zoom", "CmdOrCtrl+0", "zoom_reset", "menuitem", "",
		"window:reset-zoom", "level=0", "parity/reverse/bundles/main.js:23559",
		5014u, 2309u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		196.0f, 158.0f, 180.0f, 27.0f
	}
};

/* Menu 3: title_menu_bar (parity/reverse/bundles/main.js:21165-21170, Che) */
static const csg_ctx_app_item_t k_items_title_menu_bar[] = {
	{
		"tmb_app", "Antigravity", "", "brand", "menuitem", "app_menu_antigravity",
		"menu:open-submenu", "app_menu_antigravity", "parity/reverse/bundles/main.js:21170",
		5016u, 2310u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN),
		11.0f, 4.0f, 84.0f, 28.0f
	},
	{
		"tmb_workspace", "Workspace", "", "folder", "menuitem", "app_menu_workspace",
		"menu:open-submenu", "app_menu_workspace", "parity/reverse/bundles/main.js:21170",
		5017u, 2311u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN),
		97.0f, 4.0f, 78.0f, 28.0f
	},
	{
		"tmb_view", "View", "", "zoom_in", "menuitem", "app_menu_view",
		"menu:open-submenu", "app_menu_view", "parity/reverse/bundles/main.js:21170",
		5018u, 2312u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN),
		177.0f, 4.0f, 48.0f, 28.0f
	},
	{
		"tmb_window", "Window", "", "window_new", "menuitem", "app_menu_window_help",
		"menu:open-submenu", "app_menu_window_help", "parity/reverse/bundles/main.js:21170",
		5019u, 2313u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN),
		227.0f, 4.0f, 64.0f, 28.0f
	}
};

/* Menu 4: app_menu_antigravity (parity/reverse/bundles/main.js:21167-21168, menu.js:274-287) */
static const csg_ctx_app_item_t k_items_app_menu_antigravity[] = {
	{
		"ag_version", "Version 1.24.0", "", "info", "presentation", "",
		"", "", "parity/reverse/bundles/main.js:21167",
		5021u, 0u, CSG_CTX_APP_ITEM_HEADER, CSG_CTX_APP_FLAG_DISABLED,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		11.0f, 36.0f, 200.0f, 22.0f
	},
	{
		"ag_check_updates", "Check for Updates", "", "refresh", "menuitem", "",
		"updater:check-for-updates", "manual=true", "parity/reverse/asar/dist/menu.js:278",
		5022u, 2314u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 59.0f, 200.0f, 27.0f
	},
	{
		"ag_restart_update", "Restart to Update", "", "refresh", "menuitem", "",
		"updater:quit-and-install", "", "parity/reverse/asar/dist/updater.js:61",
		5023u, 2315u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 87.0f, 200.0f, 27.0f
	},
	{
		"ag_relaunch", "Relaunch", "", "refresh", "menuitem", "",
		"app:relaunch", "", "parity/reverse/asar/dist/ipcHandlers.js:631",
		5024u, 2316u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 115.0f, 200.0f, 27.0f
	},
	{
		"ag_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:285",
		5025u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		11.0f, 145.0f, 200.0f, 1.0f
	},
	{
		"ag_quit", "Quit Antigravity", "CmdOrCtrl+Q", "power", "menuitem", "",
		"app:quit", "", "parity/reverse/asar/dist/keybindings.js:18",
		5026u, 2317u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 149.0f, 200.0f, 27.0f
	}
};

/* Menu 5: app_menu_workspace (parity/reverse/bundles/main.js:21168-21169, Che Workspace) */
static const csg_ctx_app_item_t k_items_app_menu_workspace[] = {
	{
		"ws_new_convo", "New Conversation", "CmdOrCtrl+N", "plus", "menuitem", "",
		"command:openNewConversation", "", "parity/reverse/bundles/main.js:21168",
		5028u, 2318u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		97.0f, 36.0f, 240.0f, 27.0f
	},
	{
		"ws_create_project", "Create Project", "", "folder_plus", "menuitem", "",
		"dialog:open-workspace", "create=true", "parity/reverse/bundles/main.js:21168",
		5029u, 2319u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		97.0f, 64.0f, 240.0f, 27.0f
	},
	{
		"ws_stop_ssh", "Stop SSH Server...", "", "stop", "menuitem", "",
		"command:sshRemote.stopServer", "", "parity/reverse/bundles/main.js:21168",
		5030u, 2320u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		97.0f, 92.0f, 240.0f, 27.0f
	},
	{
		"ws_switch_local", "Switch to This Computer", "", "home", "menuitem", "",
		"command:sshRemote.switchToThisComputer", "", "parity/reverse/bundles/main.js:21169",
		5031u, 2321u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		97.0f, 120.0f, 240.0f, 27.0f
	},
	{
		"ws_cmd_palette", "Command Palette", "CmdOrCtrl+Shift+P", "slash_square", "menuitem", "",
		"command:openCommandPaletteWithPrefix", "", "parity/reverse/bundles/main.js:21169",
		5032u, 2322u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_ROUTE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		97.0f, 148.0f, 240.0f, 27.0f
	}
};

/* Menu 6: app_menu_file (parity/reverse/asar/dist/menu.js:256-365) */
static const csg_ctx_app_item_t k_items_app_menu_file[] = {
	{
		"file_new_window", "New Window", "CmdOrCtrl+Shift+N", "window_new", "menuitem", "",
		"window:new", "cascade=true", "parity/reverse/asar/dist/menu.js:261",
		5034u, 2323u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 36.0f, 220.0f, 27.0f
	},
	{
		"file_connect_wsl", "Connect to WSL", "", "terminal", "menuitem", "app_menu_wsl_submenu",
		"menu:open-submenu", "app_menu_wsl_submenu", "parity/reverse/asar/dist/menu.js:338",
		5035u, 2324u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN),
		11.0f, 64.0f, 220.0f, 27.0f
	},
	{
		"file_reopen_locally", "Reopen Locally", "", "home", "menuitem", "",
		"wsl:relaunch-distro", "", "parity/reverse/asar/dist/menu.js:345",
		5036u, 2325u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 92.0f, 220.0f, 27.0f
	},
	{
		"file_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:354",
		5037u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		11.0f, 122.0f, 220.0f, 1.0f
	},
	{
		"file_close_window", "Close Window", "CmdOrCtrl+W", "close", "menuitem", "",
		"window:close", "", "parity/reverse/asar/dist/ipcHandlers.js:514",
		5038u, 2326u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 126.0f, 220.0f, 27.0f
	},
	{
		"file_quit", "Quit", "CmdOrCtrl+Q", "power", "menuitem", "",
		"app:quit", "", "parity/reverse/asar/dist/keybindings.js:18",
		5039u, 2327u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		11.0f, 154.0f, 220.0f, 27.0f
	}
};

/* Menu 7: app_menu_edit (parity/reverse/asar/dist/menu.js:84-160, PAGE_COMMAND_ROLES) */
static const csg_ctx_app_item_t k_items_app_menu_edit[] = {
	{
		"edit_undo", "Undo", "CmdOrCtrl+Z", "undo", "menuitem", "",
		"page:undo", "", "parity/reverse/asar/dist/menu.js:85",
		5041u, 2328u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 36.0f, 220.0f, 27.0f
	},
	{
		"edit_redo", "Redo", "CmdOrCtrl+Shift+Z", "redo", "menuitem", "",
		"page:redo", "", "parity/reverse/asar/dist/menu.js:86",
		5042u, 2329u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 64.0f, 220.0f, 27.0f
	},
	{
		"edit_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:87",
		5043u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		65.0f, 94.0f, 220.0f, 1.0f
	},
	{
		"edit_cut", "Cut", "CmdOrCtrl+X", "cut", "menuitem", "",
		"page:cut", "", "parity/reverse/asar/dist/menu.js:87",
		5044u, 2330u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 98.0f, 220.0f, 27.0f
	},
	{
		"edit_copy", "Copy", "CmdOrCtrl+C", "copy", "menuitem", "",
		"page:copy", "", "parity/reverse/asar/dist/menu.js:88",
		5045u, 2331u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 126.0f, 220.0f, 27.0f
	},
	{
		"edit_paste", "Paste", "CmdOrCtrl+V", "paste", "menuitem", "",
		"page:paste", "", "parity/reverse/asar/dist/menu.js:89",
		5046u, 2332u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 154.0f, 220.0f, 27.0f
	},
	{
		"edit_paste_match", "Paste and Match Style", "CmdOrCtrl+Shift+V", "paste", "menuitem", "",
		"page:pasteAndMatchStyle", "", "parity/reverse/asar/dist/menu.js:90",
		5047u, 2333u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 182.0f, 220.0f, 27.0f
	},
	{
		"edit_delete", "Delete", "", "trash", "menuitem", "",
		"page:delete", "", "parity/reverse/asar/dist/menu.js:91",
		5048u, 2334u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_DESTRUCTIVE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 210.0f, 220.0f, 27.0f
	},
	{
		"edit_sep_2", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:92",
		5049u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		65.0f, 240.0f, 220.0f, 1.0f
	},
	{
		"edit_select_all", "Select All", "CmdOrCtrl+A", "select_all", "menuitem", "",
		"page:selectAll", "", "parity/reverse/asar/dist/menu.js:92",
		5050u, 2335u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		65.0f, 244.0f, 220.0f, 27.0f
	}
};

/* Menu 8: app_menu_view (parity/reverse/asar/dist/menu.js:48-83,161-251) */
static const csg_ctx_app_item_t k_items_app_menu_view[] = {
	{
		"view_reload", "Reload", "CmdOrCtrl+R", "refresh", "menuitem", "",
		"page:reload", "", "parity/reverse/asar/dist/menu.js:93",
		5052u, 2336u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 36.0f, 230.0f, 27.0f
	},
	{
		"view_force_reload", "Force Reload", "CmdOrCtrl+Shift+R", "refresh", "menuitem", "",
		"page:reloadIgnoringCache", "", "parity/reverse/asar/dist/menu.js:94",
		5053u, 2337u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_PAGE, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 64.0f, 230.0f, 27.0f
	},
	{
		"view_toggle_devtools", "Toggle Developer Tools", "Ctrl+Shift+I", "code", "menuitem", "",
		"window:toggle-devtools", "", "parity/reverse/asar/dist/menu.js:68",
		5054u, 2338u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 92.0f, 230.0f, 27.0f
	},
	{
		"view_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:186",
		5055u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		177.0f, 122.0f, 230.0f, 1.0f
	},
	{
		"hub-reset-zoom", "Actual Size", "CmdOrCtrl+0", "zoom_reset", "menuitem", "",
		"window:reset-zoom", "level=0", "parity/reverse/asar/dist/menu.js:187",
		5056u, 2339u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 126.0f, 230.0f, 27.0f
	},
	{
		"hub-zoom-in", "Zoom In", "CmdOrCtrl+Plus", "zoom_in", "menuitem", "",
		"window:zoom-in", "step=0.5", "parity/reverse/asar/dist/menu.js:198",
		5057u, 2340u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 154.0f, 230.0f, 27.0f
	},
	{
		"hub-zoom-in-equal", "Zoom In", "CmdOrCtrl+=", "zoom_in", "menuitem", "",
		"window:zoom-in", "step=0.5", "parity/reverse/asar/dist/menu.js:209",
		5058u, 2341u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_HIDDEN_ACCEL,
		CSG_CTX_APP_DISPATCH_IPC, CSG_CTX_APP_EV_KEYDOWN,
		177.0f, 154.0f, 0.0f, 0.0f
	},
	{
		"hub-zoom-out", "Zoom Out", "CmdOrCtrl+-", "zoom_out", "menuitem", "",
		"window:zoom-out", "step=-0.5", "parity/reverse/asar/dist/menu.js:221",
		5059u, 2342u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 182.0f, 230.0f, 27.0f
	},
	{
		"view_sep_2", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:239",
		5060u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		177.0f, 212.0f, 230.0f, 1.0f
	},
	{
		"view_toggle_fullscreen", "Toggle Full Screen", "F11", "maximize", "menuitem", "",
		"window:toggle-fullscreen", "", "parity/reverse/asar/dist/customWindowControls.js:107",
		5061u, 2343u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		177.0f, 216.0f, 230.0f, 27.0f
	}
};

/* Menu 9: app_menu_window_help (menu.js:290-296, main.js:795-809, Che Window) */
static const csg_ctx_app_item_t k_items_app_menu_window_help[] = {
	{
		"win_minimize", "Minimize", "CmdOrCtrl+M", "minimize", "menuitem", "",
		"window:minimize", "", "parity/reverse/asar/dist/ipcHandlers.js:492",
		5063u, 2344u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		227.0f, 36.0f, 200.0f, 27.0f
	},
	{
		"win_maximize", "Maximize", "", "maximize", "menuitem", "",
		"window:maximize", "", "parity/reverse/asar/dist/ipcHandlers.js:498",
		5064u, 2345u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		227.0f, 64.0f, 200.0f, 27.0f
	},
	{
		"win_close", "Close", "CmdOrCtrl+W", "close", "menuitem", "",
		"window:close", "", "parity/reverse/asar/dist/ipcHandlers.js:514",
		5065u, 2346u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		227.0f, 92.0f, 200.0f, 27.0f
	},
	{
		"win_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/menu.js:290",
		5066u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		227.0f, 122.0f, 200.0f, 1.0f
	},
	{
		"help_docs", "Docs", "", "globe", "menuitem", "",
		"shell:open-external", "https://antigravity.google/docs", "parity/reverse/asar/dist/menu.js:291",
		5067u, 2347u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		227.0f, 126.0f, 200.0f, 27.0f
	},
	{
		"dock_new_window", "Dock: New Window", "", "window_new", "menuitem", "",
		"window:new", "cascade=true", "parity/reverse/asar/dist/main.js:797",
		5068u, 2348u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		227.0f, 154.0f, 200.0f, 27.0f
	}
};

/* Menu 10: tray_menu (tray.js:78-186, main.js:823-856, customPatches.js:1986-1991, desktopTrayController.js:132-162) */
static const csg_ctx_app_item_t k_items_tray_menu[] = {
	{
		"computer-stop-all", "Stop all desktop agents", "", "stop", "menuitem", "",
		"computer:stop-all", "reason=tray", "parity/reverse/asar/dist/computer/desktopTrayController.js:141",
		5070u, 2349u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_DESTRUCTIVE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 40.0f, 240.0f, 27.0f
	},
	{
		"tray_review_in_hub", "Review in Hub", "", "window_focus", "menuitem", "",
		"computer:review-in-hub", "", "parity/reverse/asar/dist/computer/desktopTrayController.js:126",
		5071u, 2350u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 68.0f, 240.0f, 27.0f
	},
	{
		"tray_deny_stop", "Deny & Stop", "", "stop", "menuitem", "",
		"computer:stop-agent", "", "parity/reverse/asar/dist/computer/desktopTrayController.js:129",
		5072u, 2351u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_DESTRUCTIVE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 96.0f, 240.0f, 27.0f
	},
	{
		"tray_sep_computer", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/tray.js:162",
		5073u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		1580.0f, 126.0f, 240.0f, 1.0f
	},
	{
		"running-agents", "No agents running", "", "info", "presentation", "",
		"", "", "parity/reverse/asar/dist/main.js:825",
		5074u, 0u, CSG_CTX_APP_ITEM_HEADER, CSG_CTX_APP_FLAG_DISABLED,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		1580.0f, 130.0f, 240.0f, 22.0f
	},
	{
		"tray_sep_1", "", "", "", "separator", "",
		"", "", "parity/reverse/asar/dist/main.js:829",
		5075u, 0u, CSG_CTX_APP_ITEM_SEPARATOR, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_NONE, 0u,
		1580.0f, 155.0f, 240.0f, 1.0f
	},
	{
		"tray_connect_wsl", "Connect to WSL", "", "terminal", "menuitem", "app_menu_wsl_submenu",
		"menu:open-submenu", "app_menu_wsl_submenu", "parity/reverse/asar/dist/main.js:850",
		5076u, 2352u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN),
		1580.0f, 159.0f, 240.0f, 27.0f
	},
	{
		"tray_reopen_locally", "Reopen Locally", "", "home", "menuitem", "",
		"wsl:relaunch-distro", "", "parity/reverse/asar/dist/main.js:853",
		5077u, 2353u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 187.0f, 240.0f, 27.0f
	},
	{
		"tray_toggle_app", "Toggle Antigravity", "", "window_focus", "menuitem", "",
		"tray:toggle-window", "", "parity/reverse/asar/dist/main.js:831",
		5078u, 2354u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 215.0f, 240.0f, 27.0f
	},
	{
		"tray_quit", "Quit", "CmdOrCtrl+Q", "power", "menuitem", "",
		"app:quit", "", "parity/reverse/asar/dist/main.js:835",
		5079u, 2355u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		1580.0f, 243.0f, 240.0f, 27.0f
	}
};

/* Menu 11: app_menu_wsl_submenu (parity/reverse/asar/dist/menu.js:318-346) */
static const csg_ctx_app_item_t k_items_app_menu_wsl_submenu[] = {
	{
		"wsl_distro_ubuntu", "Ubuntu", "", "terminal", "menuitemcheckbox", "",
		"wsl:relaunch-distro", "Ubuntu", "parity/reverse/asar/dist/menu.js:332",
		5081u, 2356u, CSG_CTX_APP_ITEM_CHECKBOX, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		235.0f, 64.0f, 180.0f, 27.0f
	},
	{
		"wsl_distro_debian", "Debian", "", "terminal", "menuitemcheckbox", "",
		"wsl:relaunch-distro", "Debian", "parity/reverse/asar/dist/menu.js:332",
		5082u, 2357u, CSG_CTX_APP_ITEM_CHECKBOX, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		235.0f, 92.0f, 180.0f, 27.0f
	},
	{
		"wsl_reopen_local", "Reopen Locally", "", "home", "menuitem", "",
		"wsl:relaunch-distro", "", "parity/reverse/asar/dist/menu.js:345",
		5083u, 2358u, CSG_CTX_APP_ITEM_ACTION, CSG_CTX_APP_FLAG_NONE,
		CSG_CTX_APP_DISPATCH_IPC, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER),
		235.0f, 120.0f, 180.0f, 27.0f
	}
};

/* Menu 12: header_more_menu (parity/dom/menus/diffs/13_header_more_menu.json) */
static const csg_ctx_app_item_t k_items_header_more_menu[] = {
	{
		"hdr_more_plugins", "Plugins", "", "plugins", "menuitem", "plugins_submenu",
		"menu:open-submenu", "plugins_submenu", "parity/dom/menus/diffs/13_header_more_menu.json:35",
		5085u, 2359u, CSG_CTX_APP_ITEM_SUBMENU, CSG_CTX_APP_FLAG_HAS_SUBMENU,
		CSG_CTX_APP_DISPATCH_SUBMENU, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN),
		1582.0f, 43.0f, 170.0f, 27.0f
	}
};

/* --------------------------------------------------------------------------
 * 3. Menu registry table (12 menus)
 * -------------------------------------------------------------------------- */
static const csg_ctx_app_menu_t k_ctx_app_menus[] = {
	{
		"app_logo_menu", "Application Menu", "menu", "app-logo-menu-trigger",
		"parity/reverse/bundles/main.js:23555",
		5001u, 2300u,
		8.0f, 42.0f, 44.0f, 28.0f,
		8.0f, 70.0f, 192.0f, 122.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_logo_menu), k_items_app_logo_menu
	},
	{
		"app_logo_file_submenu", "File", "menu", "app-logo-menu-file-trigger",
		"parity/reverse/bundles/main.js:23557",
		5007u, 2301u,
		12.0f, 74.0f, 180.0f, 27.0f,
		192.0f, 70.0f, 248.0f, 92.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_logo_file_submenu), k_items_app_logo_file_submenu
	},
	{
		"app_logo_zoom_submenu", "Zoom", "menu", "app-logo-menu-zoom-trigger",
		"parity/reverse/bundles/main.js:23559",
		5011u, 2302u,
		12.0f, 102.0f, 180.0f, 27.0f,
		192.0f, 98.0f, 188.0f, 92.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_logo_zoom_submenu), k_items_app_logo_zoom_submenu
	},
	{
		"title_menu_bar", "Title Menu Bar", "menubar", "title-menu-bar",
		"parity/reverse/bundles/main.js:21165",
		5015u, 2360u,
		0.0f, 0.0f, 300.0f, 36.0f,
		0.0f, 0.0f, 300.0f, 36.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_title_menu_bar), k_items_title_menu_bar
	},
	{
		"app_menu_antigravity", "Antigravity", "menu", "tmb-app-trigger",
		"parity/reverse/bundles/main.js:21167",
		5020u, 2310u,
		11.0f, 4.0f, 84.0f, 28.0f,
		11.0f, 32.0f, 208.0f, 150.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_antigravity), k_items_app_menu_antigravity
	},
	{
		"app_menu_workspace", "Workspace", "menu", "tmb-workspace-trigger",
		"parity/reverse/bundles/main.js:21168",
		5027u, 2311u,
		97.0f, 4.0f, 78.0f, 28.0f,
		97.0f, 32.0f, 248.0f, 150.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_workspace), k_items_app_menu_workspace
	},
	{
		"app_menu_file", "File", "menu", "app-menu-file-trigger",
		"parity/reverse/asar/dist/menu.js:256",
		5033u, 2361u,
		11.0f, 4.0f, 50.0f, 28.0f,
		11.0f, 32.0f, 228.0f, 156.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_file), k_items_app_menu_file
	},
	{
		"app_menu_edit", "Edit", "menu", "app-menu-edit-trigger",
		"parity/reverse/asar/dist/menu.js:144",
		5040u, 2362u,
		65.0f, 4.0f, 50.0f, 28.0f,
		65.0f, 32.0f, 228.0f, 246.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_edit), k_items_app_menu_edit
	},
	{
		"app_menu_view", "View", "menu", "tmb-view-trigger",
		"parity/reverse/asar/dist/menu.js:161",
		5051u, 2312u,
		177.0f, 4.0f, 48.0f, 28.0f,
		177.0f, 32.0f, 238.0f, 220.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_view), k_items_app_menu_view
	},
	{
		"app_menu_window_help", "Window", "menu", "tmb-window-trigger",
		"parity/reverse/asar/dist/menu.js:290",
		5062u, 2313u,
		227.0f, 4.0f, 64.0f, 28.0f,
		227.0f, 32.0f, 208.0f, 156.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_window_help), k_items_app_menu_window_help
	},
	{
		"tray_menu", "System Tray", "menu", "csg-tray-trigger",
		"parity/reverse/asar/dist/tray.js:78",
		5069u, 2363u,
		1790.0f, 4.0f, 28.0f, 28.0f,
		1576.0f, 36.0f, 248.0f, 240.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_tray_menu), k_items_tray_menu
	},
	{
		"app_menu_wsl_submenu", "Connect to WSL", "menu", "file-connect-wsl-trigger",
		"parity/reverse/asar/dist/menu.js:318",
		5080u, 2324u,
		11.0f, 64.0f, 220.0f, 27.0f,
		231.0f, 60.0f, 188.0f, 92.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_app_menu_wsl_submenu), k_items_app_menu_wsl_submenu
	},
	{
		"header_more_menu", "More actions", "menu", "csg-header-more-btn",
		"parity/dom/menus/diffs/13_header_more_menu.json:1",
		5084u, 2364u,
		1743.0f, 20.0f, 28.0f, 28.0f,
		1577.0f, 38.0f, 180.0f, 37.0f,
		CSG_CTX_APP_Z_INDEX,
		(uint16_t)CSG_ARRAY_LEN(k_items_header_more_menu), k_items_header_more_menu
	}
};

/* --------------------------------------------------------------------------
 * 4. Flat VDOM node table (1:1 with menus + items above, 85 nodes)
 * -------------------------------------------------------------------------- */
#define CTX_CLS_OVERLAY "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] flex flex-col p-1 gap-px"
#define CTX_CLS_ITEM    "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer outline-none flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground"
#define CTX_CLS_SEP     "h-px my-1 bg-border"
#define CTX_CLS_HDR     "px-2 py-1 text-xs text-muted-foreground select-none"

static const csg_uikit_node_t k_ctx_app_nodes[] = {
	{ 5000u, 0u, "div", "csg-ctx-app-root", "fixed inset-0 pointer-events-none", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },

	/* app_logo_menu */
	{ 5001u, 5000u, "div", "app-logo-menu", CTX_CLS_OVERLAY, "Application Menu", 8.0f, 70.0f, 192.0f, 122.0f, 2300u, CSG_CTX_APP_EV_OPEN },
	{ 5002u, 5001u, "div", "logo_file", CTX_CLS_ITEM, "File", 12.0f, 74.0f, 180.0f, 27.0f, 2301u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN) },
	{ 5003u, 5001u, "div", "logo_zoom", CTX_CLS_ITEM, "Zoom", 12.0f, 102.0f, 180.0f, 27.0f, 2302u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN) },
	{ 5004u, 5001u, "div", "logo_sep_1", CTX_CLS_SEP, "", 12.0f, 132.0f, 180.0f, 1.0f, 0u, 0u },
	{ 5005u, 5001u, "div", "logo_version", CTX_CLS_HDR, "Version 1.24.0", 12.0f, 136.0f, 180.0f, 22.0f, 0u, 0u },
	{ 5006u, 5001u, "div", "logo_check_updates", CTX_CLS_ITEM, "Check for Updates", 12.0f, 159.0f, 180.0f, 27.0f, 2303u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_logo_file_submenu */
	{ 5007u, 5000u, "div", "app-logo-menu-file-submenu", CTX_CLS_OVERLAY, "File", 192.0f, 70.0f, 248.0f, 92.0f, 2301u, CSG_CTX_APP_EV_OPEN },
	{ 5008u, 5007u, "div", "logo_file_new_convo", CTX_CLS_ITEM, "New Conversation", 196.0f, 74.0f, 240.0f, 27.0f, 2304u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5009u, 5007u, "div", "logo_file_create_project", CTX_CLS_ITEM, "Create Project", 196.0f, 102.0f, 240.0f, 27.0f, 2305u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5010u, 5007u, "div", "logo_file_cmd_palette", CTX_CLS_ITEM, "Open Command Palette", 196.0f, 130.0f, 240.0f, 27.0f, 2306u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_logo_zoom_submenu */
	{ 5011u, 5000u, "div", "app-logo-menu-zoom-submenu", CTX_CLS_OVERLAY, "Zoom", 192.0f, 98.0f, 188.0f, 92.0f, 2302u, CSG_CTX_APP_EV_OPEN },
	{ 5012u, 5011u, "div", "logo_zoom_in", CTX_CLS_ITEM, "Zoom In", 196.0f, 102.0f, 180.0f, 27.0f, 2307u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5013u, 5011u, "div", "logo_zoom_out", CTX_CLS_ITEM, "Zoom Out", 196.0f, 130.0f, 180.0f, 27.0f, 2308u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5014u, 5011u, "div", "logo_zoom_reset", CTX_CLS_ITEM, "Reset Zoom", 196.0f, 158.0f, 180.0f, 27.0f, 2309u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* title_menu_bar */
	{ 5015u, 5000u, "div", "title-menu-bar", "flex items-center gap-0.5 pl-[11px] pr-1.5 h-full w-full", "Title Menu Bar", 0.0f, 0.0f, 300.0f, 36.0f, 2360u, CSG_CTX_APP_EV_OPEN },
	{ 5016u, 5015u, "button", "tmb_app", CTX_CLS_ITEM, "Antigravity", 11.0f, 4.0f, 84.0f, 28.0f, 2310u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5017u, 5015u, "button", "tmb_workspace", CTX_CLS_ITEM, "Workspace", 97.0f, 4.0f, 78.0f, 28.0f, 2311u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5018u, 5015u, "button", "tmb_view", CTX_CLS_ITEM, "View", 177.0f, 4.0f, 48.0f, 28.0f, 2312u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5019u, 5015u, "button", "tmb_window", CTX_CLS_ITEM, "Window", 227.0f, 4.0f, 64.0f, 28.0f, 2313u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },

	/* app_menu_antigravity */
	{ 5020u, 5000u, "div", "app-menu-antigravity", CTX_CLS_OVERLAY, "Antigravity", 11.0f, 32.0f, 208.0f, 150.0f, 2310u, CSG_CTX_APP_EV_OPEN },
	{ 5021u, 5020u, "div", "ag_version", CTX_CLS_HDR, "Version 1.24.0", 11.0f, 36.0f, 200.0f, 22.0f, 0u, 0u },
	{ 5022u, 5020u, "div", "ag_check_updates", CTX_CLS_ITEM, "Check for Updates", 11.0f, 59.0f, 200.0f, 27.0f, 2314u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5023u, 5020u, "div", "ag_restart_update", CTX_CLS_ITEM, "Restart to Update", 11.0f, 87.0f, 200.0f, 27.0f, 2315u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5024u, 5020u, "div", "ag_relaunch", CTX_CLS_ITEM, "Relaunch", 11.0f, 115.0f, 200.0f, 27.0f, 2316u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5025u, 5020u, "div", "ag_sep_1", CTX_CLS_SEP, "", 11.0f, 145.0f, 200.0f, 1.0f, 0u, 0u },
	{ 5026u, 5020u, "div", "ag_quit", CTX_CLS_ITEM, "Quit Antigravity", 11.0f, 149.0f, 200.0f, 27.0f, 2317u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_workspace */
	{ 5027u, 5000u, "div", "app-menu-workspace", CTX_CLS_OVERLAY, "Workspace", 97.0f, 32.0f, 248.0f, 150.0f, 2311u, CSG_CTX_APP_EV_OPEN },
	{ 5028u, 5027u, "div", "ws_new_convo", CTX_CLS_ITEM, "New Conversation", 97.0f, 36.0f, 240.0f, 27.0f, 2318u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5029u, 5027u, "div", "ws_create_project", CTX_CLS_ITEM, "Create Project", 97.0f, 64.0f, 240.0f, 27.0f, 2319u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5030u, 5027u, "div", "ws_stop_ssh", CTX_CLS_ITEM, "Stop SSH Server...", 97.0f, 92.0f, 240.0f, 27.0f, 2320u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5031u, 5027u, "div", "ws_switch_local", CTX_CLS_ITEM, "Switch to This Computer", 97.0f, 120.0f, 240.0f, 27.0f, 2321u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5032u, 5027u, "div", "ws_cmd_palette", CTX_CLS_ITEM, "Command Palette", 97.0f, 148.0f, 240.0f, 27.0f, 2322u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_file */
	{ 5033u, 5000u, "div", "app-menu-file", CTX_CLS_OVERLAY, "File", 11.0f, 32.0f, 228.0f, 156.0f, 2361u, CSG_CTX_APP_EV_OPEN },
	{ 5034u, 5033u, "div", "file_new_window", CTX_CLS_ITEM, "New Window", 11.0f, 36.0f, 220.0f, 27.0f, 2323u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5035u, 5033u, "div", "file_connect_wsl", CTX_CLS_ITEM, "Connect to WSL", 11.0f, 64.0f, 220.0f, 27.0f, 2324u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN) },
	{ 5036u, 5033u, "div", "file_reopen_locally", CTX_CLS_ITEM, "Reopen Locally", 11.0f, 92.0f, 220.0f, 27.0f, 2325u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5037u, 5033u, "div", "file_sep_1", CTX_CLS_SEP, "", 11.0f, 122.0f, 220.0f, 1.0f, 0u, 0u },
	{ 5038u, 5033u, "div", "file_close_window", CTX_CLS_ITEM, "Close Window", 11.0f, 126.0f, 220.0f, 27.0f, 2326u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5039u, 5033u, "div", "file_quit", CTX_CLS_ITEM, "Quit", 11.0f, 154.0f, 220.0f, 27.0f, 2327u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_edit */
	{ 5040u, 5000u, "div", "app-menu-edit", CTX_CLS_OVERLAY, "Edit", 65.0f, 32.0f, 228.0f, 246.0f, 2362u, CSG_CTX_APP_EV_OPEN },
	{ 5041u, 5040u, "div", "edit_undo", CTX_CLS_ITEM, "Undo", 65.0f, 36.0f, 220.0f, 27.0f, 2328u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5042u, 5040u, "div", "edit_redo", CTX_CLS_ITEM, "Redo", 65.0f, 64.0f, 220.0f, 27.0f, 2329u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5043u, 5040u, "div", "edit_sep_1", CTX_CLS_SEP, "", 65.0f, 94.0f, 220.0f, 1.0f, 0u, 0u },
	{ 5044u, 5040u, "div", "edit_cut", CTX_CLS_ITEM, "Cut", 65.0f, 98.0f, 220.0f, 27.0f, 2330u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5045u, 5040u, "div", "edit_copy", CTX_CLS_ITEM, "Copy", 65.0f, 126.0f, 220.0f, 27.0f, 2331u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5046u, 5040u, "div", "edit_paste", CTX_CLS_ITEM, "Paste", 65.0f, 154.0f, 220.0f, 27.0f, 2332u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5047u, 5040u, "div", "edit_paste_match", CTX_CLS_ITEM, "Paste and Match Style", 65.0f, 182.0f, 220.0f, 27.0f, 2333u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5048u, 5040u, "div", "edit_delete", CTX_CLS_ITEM, "Delete", 65.0f, 210.0f, 220.0f, 27.0f, 2334u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5049u, 5040u, "div", "edit_sep_2", CTX_CLS_SEP, "", 65.0f, 240.0f, 220.0f, 1.0f, 0u, 0u },
	{ 5050u, 5040u, "div", "edit_select_all", CTX_CLS_ITEM, "Select All", 65.0f, 244.0f, 220.0f, 27.0f, 2335u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_view */
	{ 5051u, 5000u, "div", "app-menu-view", CTX_CLS_OVERLAY, "View", 177.0f, 32.0f, 238.0f, 220.0f, 2312u, CSG_CTX_APP_EV_OPEN },
	{ 5052u, 5051u, "div", "view_reload", CTX_CLS_ITEM, "Reload", 177.0f, 36.0f, 230.0f, 27.0f, 2336u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5053u, 5051u, "div", "view_force_reload", CTX_CLS_ITEM, "Force Reload", 177.0f, 64.0f, 230.0f, 27.0f, 2337u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5054u, 5051u, "div", "view_toggle_devtools", CTX_CLS_ITEM, "Toggle Developer Tools", 177.0f, 92.0f, 230.0f, 27.0f, 2338u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5055u, 5051u, "div", "view_sep_1", CTX_CLS_SEP, "", 177.0f, 122.0f, 230.0f, 1.0f, 0u, 0u },
	{ 5056u, 5051u, "div", "hub-reset-zoom", CTX_CLS_ITEM, "Actual Size", 177.0f, 126.0f, 230.0f, 27.0f, 2339u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5057u, 5051u, "div", "hub-zoom-in", CTX_CLS_ITEM, "Zoom In", 177.0f, 154.0f, 230.0f, 27.0f, 2340u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5058u, 5051u, "div", "hub-zoom-in-equal", "hidden", "Zoom In", 177.0f, 154.0f, 0.0f, 0.0f, 2341u, CSG_CTX_APP_EV_KEYDOWN },
	{ 5059u, 5051u, "div", "hub-zoom-out", CTX_CLS_ITEM, "Zoom Out", 177.0f, 182.0f, 230.0f, 27.0f, 2342u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5060u, 5051u, "div", "view_sep_2", CTX_CLS_SEP, "", 177.0f, 212.0f, 230.0f, 1.0f, 0u, 0u },
	{ 5061u, 5051u, "div", "view_toggle_fullscreen", CTX_CLS_ITEM, "Toggle Full Screen", 177.0f, 216.0f, 230.0f, 27.0f, 2343u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_window_help */
	{ 5062u, 5000u, "div", "app-menu-window-help", CTX_CLS_OVERLAY, "Window", 227.0f, 32.0f, 208.0f, 156.0f, 2313u, CSG_CTX_APP_EV_OPEN },
	{ 5063u, 5062u, "div", "win_minimize", CTX_CLS_ITEM, "Minimize", 227.0f, 36.0f, 200.0f, 27.0f, 2344u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5064u, 5062u, "div", "win_maximize", CTX_CLS_ITEM, "Maximize", 227.0f, 64.0f, 200.0f, 27.0f, 2345u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5065u, 5062u, "div", "win_close", CTX_CLS_ITEM, "Close", 227.0f, 92.0f, 200.0f, 27.0f, 2346u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5066u, 5062u, "div", "win_sep_1", CTX_CLS_SEP, "", 227.0f, 122.0f, 200.0f, 1.0f, 0u, 0u },
	{ 5067u, 5062u, "div", "help_docs", CTX_CLS_ITEM, "Docs", 227.0f, 126.0f, 200.0f, 27.0f, 2347u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5068u, 5062u, "div", "dock_new_window", CTX_CLS_ITEM, "Dock: New Window", 227.0f, 154.0f, 200.0f, 27.0f, 2348u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* tray_menu */
	{ 5069u, 5000u, "div", "csg-tray-menu", CTX_CLS_OVERLAY, "System Tray", 1576.0f, 36.0f, 248.0f, 240.0f, 2363u, CSG_CTX_APP_EV_OPEN },
	{ 5070u, 5069u, "div", "computer-stop-all", CTX_CLS_ITEM, "Stop all desktop agents", 1580.0f, 40.0f, 240.0f, 27.0f, 2349u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5071u, 5069u, "div", "tray_review_in_hub", CTX_CLS_ITEM, "Review in Hub", 1580.0f, 68.0f, 240.0f, 27.0f, 2350u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5072u, 5069u, "div", "tray_deny_stop", CTX_CLS_ITEM, "Deny & Stop", 1580.0f, 96.0f, 240.0f, 27.0f, 2351u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5073u, 5069u, "div", "tray_sep_computer", CTX_CLS_SEP, "", 1580.0f, 126.0f, 240.0f, 1.0f, 0u, 0u },
	{ 5074u, 5069u, "div", "running-agents", CTX_CLS_HDR, "No agents running", 1580.0f, 130.0f, 240.0f, 22.0f, 0u, 0u },
	{ 5075u, 5069u, "div", "tray_sep_1", CTX_CLS_SEP, "", 1580.0f, 155.0f, 240.0f, 1.0f, 0u, 0u },
	{ 5076u, 5069u, "div", "tray_connect_wsl", CTX_CLS_ITEM, "Connect to WSL", 1580.0f, 159.0f, 240.0f, 27.0f, 2352u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN) },
	{ 5077u, 5069u, "div", "tray_reopen_locally", CTX_CLS_ITEM, "Reopen Locally", 1580.0f, 187.0f, 240.0f, 27.0f, 2353u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5078u, 5069u, "div", "tray_toggle_app", CTX_CLS_ITEM, "Toggle Antigravity", 1580.0f, 215.0f, 240.0f, 27.0f, 2354u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5079u, 5069u, "div", "tray_quit", CTX_CLS_ITEM, "Quit", 1580.0f, 243.0f, 240.0f, 27.0f, 2355u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* app_menu_wsl_submenu */
	{ 5080u, 5000u, "div", "app-menu-wsl-submenu", CTX_CLS_OVERLAY, "Connect to WSL", 231.0f, 60.0f, 188.0f, 92.0f, 2324u, CSG_CTX_APP_EV_OPEN },
	{ 5081u, 5080u, "div", "wsl_distro_ubuntu", CTX_CLS_ITEM, "Ubuntu", 235.0f, 64.0f, 180.0f, 27.0f, 2356u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5082u, 5080u, "div", "wsl_distro_debian", CTX_CLS_ITEM, "Debian", 235.0f, 92.0f, 180.0f, 27.0f, 2357u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },
	{ 5083u, 5080u, "div", "wsl_reopen_local", CTX_CLS_ITEM, "Reopen Locally", 235.0f, 120.0f, 180.0f, 27.0f, 2358u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER) },

	/* header_more_menu */
	{ 5084u, 5000u, "div", "header-more-menu", CTX_CLS_OVERLAY, "More actions", 1577.0f, 38.0f, 180.0f, 37.0f, 2364u, CSG_CTX_APP_EV_OPEN },
	{ 5085u, 5084u, "div", "hdr_more_plugins", CTX_CLS_ITEM, "Plugins", 1582.0f, 43.0f, 170.0f, 27.0f, 2359u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_HOVER | CSG_CTX_APP_EV_OPEN) }
};

/* --------------------------------------------------------------------------
 * 5. Event binding table (65 bindings, 1:1 with JS dispatcher)
 * -------------------------------------------------------------------------- */
static const csg_uikit_event_binding_t k_ctx_app_events[] = {
	{ 2300u, "click",   "menu:open:app_logo_menu" },
	{ 2301u, "click",   "menu:open-submenu:app_logo_file_submenu" },
	{ 2302u, "click",   "menu:open-submenu:app_logo_zoom_submenu" },
	{ 2303u, "click",   "updater:check-for-updates" },
	{ 2304u, "click",   "command:openNewConversation" },
	{ 2305u, "click",   "dialog:open-workspace" },
	{ 2306u, "click",   "command:openCommandPaletteWithPrefix" },
	{ 2307u, "click",   "window:zoom-in" },
	{ 2308u, "click",   "window:zoom-out" },
	{ 2309u, "click",   "window:reset-zoom" },
	{ 2310u, "click",   "menu:open-submenu:app_menu_antigravity" },
	{ 2311u, "click",   "menu:open-submenu:app_menu_workspace" },
	{ 2312u, "click",   "menu:open-submenu:app_menu_view" },
	{ 2313u, "click",   "menu:open-submenu:app_menu_window_help" },
	{ 2314u, "click",   "updater:check-for-updates" },
	{ 2315u, "click",   "updater:quit-and-install" },
	{ 2316u, "click",   "app:relaunch" },
	{ 2317u, "click",   "app:quit" },
	{ 2318u, "click",   "command:openNewConversation" },
	{ 2319u, "click",   "dialog:open-workspace" },
	{ 2320u, "click",   "command:sshRemote.stopServer" },
	{ 2321u, "click",   "command:sshRemote.switchToThisComputer" },
	{ 2322u, "click",   "command:openCommandPaletteWithPrefix" },
	{ 2323u, "click",   "window:new" },
	{ 2324u, "click",   "menu:open-submenu:app_menu_wsl_submenu" },
	{ 2325u, "click",   "wsl:relaunch-distro" },
	{ 2326u, "click",   "window:close" },
	{ 2327u, "click",   "app:quit" },
	{ 2328u, "click",   "page:undo" },
	{ 2329u, "click",   "page:redo" },
	{ 2330u, "click",   "page:cut" },
	{ 2331u, "click",   "page:copy" },
	{ 2332u, "click",   "page:paste" },
	{ 2333u, "click",   "page:pasteAndMatchStyle" },
	{ 2334u, "click",   "page:delete" },
	{ 2335u, "click",   "page:selectAll" },
	{ 2336u, "click",   "page:reload" },
	{ 2337u, "click",   "page:reloadIgnoringCache" },
	{ 2338u, "click",   "window:toggle-devtools" },
	{ 2339u, "click",   "window:reset-zoom" },
	{ 2340u, "click",   "window:zoom-in" },
	{ 2341u, "keydown", "window:zoom-in" },
	{ 2342u, "click",   "window:zoom-out" },
	{ 2343u, "click",   "window:toggle-fullscreen" },
	{ 2344u, "click",   "window:minimize" },
	{ 2345u, "click",   "window:maximize" },
	{ 2346u, "click",   "window:close" },
	{ 2347u, "click",   "shell:open-external" },
	{ 2348u, "click",   "window:new" },
	{ 2349u, "click",   "computer:stop-all" },
	{ 2350u, "click",   "computer:review-in-hub" },
	{ 2351u, "click",   "computer:stop-agent" },
	{ 2352u, "click",   "menu:open-submenu:app_menu_wsl_submenu" },
	{ 2353u, "click",   "wsl:relaunch-distro" },
	{ 2354u, "click",   "tray:toggle-window" },
	{ 2355u, "click",   "app:quit" },
	{ 2356u, "click",   "wsl:relaunch-distro" },
	{ 2357u, "click",   "wsl:relaunch-distro" },
	{ 2358u, "click",   "wsl:relaunch-distro" },
	{ 2359u, "click",   "menu:open-submenu:plugins_submenu" },
	{ 2360u, "click",   "menu:open:title_menu_bar" },
	{ 2361u, "click",   "menu:open:app_menu_file" },
	{ 2362u, "click",   "menu:open:app_menu_edit" },
	{ 2363u, "click",   "menu:open:tray_menu" },
	{ 2364u, "click",   "menu:open:header_more_menu" }
};

static const csg_uikit_surface_t k_ctx_app_surface = {
	"ctx-app",
	k_ctx_app_nodes,
	CSG_ARRAY_LEN(k_ctx_app_nodes),
	k_ctx_app_tokens,
	CSG_ARRAY_LEN(k_ctx_app_tokens),
	k_ctx_app_events,
	CSG_ARRAY_LEN(k_ctx_app_events)
};

static const csg_ctx_app_desc_t k_ctx_app_desc = {
	CSG_CTX_APP_ABI_VERSION,
	CSG_CTX_APP_SURFACE_ID,
	1829.0f,
	983.0f,
	&k_ctx_app_surface,
	(uint16_t)CSG_ARRAY_LEN(k_ctx_app_menus),
	k_ctx_app_menus
};

/* --------------------------------------------------------------------------
 * 6. Public API (zero heap allocs, pure static lookups & dispatch)
 * -------------------------------------------------------------------------- */
const csg_uikit_surface_t *csg_uikit_ctx_app_surface(void) {
	return &k_ctx_app_surface;
}

const csg_ctx_app_desc_t *csg_uikit_ctx_app_descriptor(void) {
	return &k_ctx_app_desc;
}

const csg_ctx_app_menu_t *csg_ctx_app_menu_find(const char *menu_id) {
	if (!menu_id) {
		return NULL;
	}
	for (size_t i = 0; i < CSG_ARRAY_LEN(k_ctx_app_menus); ++i) {
		if (strcmp(k_ctx_app_menus[i].id, menu_id) == 0) {
			return &k_ctx_app_menus[i];
		}
	}
	return NULL;
}

const csg_ctx_app_item_t *csg_ctx_app_item_find(const csg_ctx_app_menu_t *menu,
                                                const char *item_id) {
	if (!menu || !item_id) {
		return NULL;
	}
	for (uint16_t i = 0; i < menu->item_count; ++i) {
		if (strcmp(menu->items[i].id, item_id) == 0) {
			return &menu->items[i];
		}
	}
	return NULL;
}

const csg_ctx_app_item_t *csg_ctx_app_item_by_event(uint16_t event_id,
                                                    const csg_ctx_app_menu_t **out_menu) {
	if (event_id == 0u) {
		return NULL;
	}
	for (size_t m = 0; m < CSG_ARRAY_LEN(k_ctx_app_menus); ++m) {
		const csg_ctx_app_menu_t *menu = &k_ctx_app_menus[m];
		for (uint16_t i = 0; i < menu->item_count; ++i) {
			if (menu->items[i].event_id == event_id) {
				if (out_menu) {
					*out_menu = menu;
				}
				return &menu->items[i];
			}
		}
	}
	return NULL;
}

int csg_ctx_app_dispatch(uint16_t event_id,
                         csg_ctx_app_dispatch_cb cb,
                         void *user,
                         csg_ctx_app_dispatch_result_t *out_res) {
	const csg_ctx_app_menu_t *menu = NULL;
	const csg_ctx_app_item_t *item = csg_ctx_app_item_by_event(event_id, &menu);
	if (!item || item->dispatch_kind == CSG_CTX_APP_DISPATCH_NONE ||
	    !item->channel || item->channel[0] == '\0') {
		if (out_res) {
			out_res->menu = menu;
			out_res->item = item;
			out_res->dispatch_kind = CSG_CTX_APP_DISPATCH_NONE;
			out_res->channel = "";
			out_res->payload = "";
			out_res->ok = 0;
		}
		return 0;
	}
	csg_ctx_app_dispatch_result_t res;
	res.menu = menu;
	res.item = item;
	res.dispatch_kind = item->dispatch_kind;
	res.channel = item->channel;
	res.payload = item->payload ? item->payload : "";
	res.ok = 1;
	if (out_res) {
		*out_res = res;
	}
	if (cb) {
		cb(user, &res);
	}
	return 1;
}

const csg_ctx_app_item_t *csg_ctx_app_match_accelerator(const char *accelerator,
                                                        const csg_ctx_app_menu_t **out_menu) {
	if (!accelerator || accelerator[0] == '\0') {
		return NULL;
	}
	for (size_t m = 0; m < CSG_ARRAY_LEN(k_ctx_app_menus); ++m) {
		const csg_ctx_app_menu_t *menu = &k_ctx_app_menus[m];
		for (uint16_t i = 0; i < menu->item_count; ++i) {
			const csg_ctx_app_item_t *it = &menu->items[i];
			if (it->accelerator && it->accelerator[0] != '\0' &&
			    strcmp(it->accelerator, accelerator) == 0) {
				if (out_menu) {
					*out_menu = menu;
				}
				return it;
			}
		}
	}
	return NULL;
}
