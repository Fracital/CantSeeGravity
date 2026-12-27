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
	{ "--focus-ring-color",        "rgb(255 255 255 / 0.10)" },
	{ "--focus-ring-offset-color", "rgb(255 255 255 / 0.25)" },
	{ "--font-sans",               "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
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
	/* title_menu_bar + triggers matching mountCtxAppSurface() in ctx_app_menus.js */
	{ 5015u, 0u,    "div",    "title-menu-bar",        "flex items-center gap-0.5 pl-[11px] pr-1.5 h-full w-full", "Title Menu Bar", 0.0f,  0.0f, 1829.0f, 84.0f, 2360u, CSG_CTX_APP_EV_OPEN },
	{ 5016u, 5015u, "button", "tmb_app",               CTX_CLS_ITEM, "Antigravity", 0.0f,  0.0f, 78.23f, 21.0f, 2310u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5017u, 5015u, "button", "tmb_workspace",         CTX_CLS_ITEM, "Workspace",   0.0f, 21.0f, 82.42f, 21.0f, 2311u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5018u, 5015u, "button", "tmb_view",              CTX_CLS_ITEM, "View",        0.0f, 42.0f, 44.66f, 21.0f, 2312u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5019u, 5015u, "button", "tmb_window",            CTX_CLS_ITEM, "Window",      0.0f, 63.0f, 63.41f, 21.0f, 2313u, (uint8_t)(CSG_CTX_APP_EV_CLICK | CSG_CTX_APP_EV_OPEN) },
	{ 5020u, 5015u, "button", "title-menu-bar-item",   CTX_CLS_ITEM, "",            0.0f,  0.0f, 78.23f, 21.0f,    0u, 0u },
	{ 5021u, 5015u, "button", "title-menu-bar-option", CTX_CLS_ITEM, "",            0.0f,  0.0f,  0.0f,  0.0f,    0u, 0u },
	{ 5022u, 5015u, "button", "titlebar-more-actions", CTX_CLS_ITEM, "",            0.0f,  0.0f,  0.0f,  0.0f, 2364u, CSG_CTX_APP_EV_OPEN }
};

/* --------------------------------------------------------------------------
 * 5. Event binding table (65 bindings, 1:1 with JS dispatcher)
 * -------------------------------------------------------------------------- */
static const csg_uikit_event_binding_t k_ctx_app_events[] = {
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
	{ 2317u, "click",   "app:quit" },
	{ 2318u, "click",   "command:openNewConversation" },
	{ 2319u, "click",   "dialog:open-workspace" },
	{ 2320u, "click",   "command:sshRemote.stopServer" },
	{ 2321u, "click",   "command:sshRemote.switchToThisComputer" },
	{ 2322u, "click",   "command:openCommandPaletteWithPrefix" },
	{ 2323u, "click",   "window:new" },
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
	{ 2353u, "click",   "wsl:relaunch-distro" },
	{ 2354u, "click",   "tray:toggle-window" },
	{ 2355u, "click",   "app:quit" },
	{ 2356u, "click",   "wsl:relaunch-distro" },
	{ 2357u, "click",   "wsl:relaunch-distro" },
	{ 2358u, "click",   "wsl:relaunch-distro" },
	{ 2360u, "click",   "menu:open:title_menu_bar" },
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
