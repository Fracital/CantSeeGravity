#include "uikit/menus/csg_uikit_menus.h"

#include <string.h>

/*
 * Static-const menu registry grounded 1:1 in captured Antigravity baselines:
 *   - parity/dom/menus/diffs/08_settings_modal.json      (46 added, 3 moved)
 *   - parity/dom/menus/diffs/09_composer_plus_menu.json  (12 added)
 *   - parity/dom/menus/diffs/10_execution_mode_menu.json (11 added, 1 moved)
 *   - parity/dom/menus/diffs/11_workspace_picker.json    (30 added)
 *   - parity/dom/menus/diffs/13_header_more_menu.json    (4 added, 1 moved)
 *   - parity/dom/menus/05_model_picker.json              (model menu + View Usage)
 *   - parity/dom/menus/07_search_modal.json              (search dialog + listbox)
 *   - web/ui/menus/captures/14_customize_sidebar.json    (live capture)
 *   - web/ui/menus/captures/15_pinned_actions.json       (live capture)
 *   - web/ui/menus/captures/16_conversation_more.json    (live capture)
 *
 * Absent / not invented:
 *   - 12_checkout_picker: returned not_found in both parity/dom/menus/diffs/summary.json
 *     and web/ui/menus/captures/summary.json; intentionally omitted.
 *
 * Zero heap allocation, zero idle timers, pure static const tables.
 */

#define CSG_CLS_OVERLAY_BASE \
	"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border " \
	"shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col " \
	"animate-slideIn p-1 gap-px"

#define CSG_CLS_MENU_ITEM \
	"agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer " \
	"outline-none no-focus-ring transition-colors select-none flex items-center " \
	"rounded-md py-1 gap-1.5 text-secondary-foreground"

#define CSG_CLS_MENU_HEADER \
	"text-sm px-2 pb-1 text-muted-foreground font-medium select-none"

#define CSG_CLS_MENU_SEP \
	"h-px bg-border my-1 -mx-1"

#define CSG_EV_ITEM_INTERACT \
	((uint8_t)(CSG_MENU_EV_CLICK | CSG_MENU_EV_KEYDOWN | CSG_MENU_EV_HOVER))

#define CSG_EV_SUBMENU_INTERACT \
	((uint8_t)(CSG_MENU_EV_CLICK | CSG_MENU_EV_KEYDOWN | CSG_MENU_EV_HOVER | CSG_MENU_EV_OPEN))

/* --------------------------------------------------------------------------
 * 1. CSS custom properties (exact values from parity/css/custom_properties.json)
 * -------------------------------------------------------------------------- */
static const csg_uikit_token_t k_menu_tokens[] = {
	{ "--background",        "#070708" },
	{ "--foreground",        "#FFFFFF" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted-foreground",  "#87888F" },
	{ "--card",              "#131317" },
	{ "--card-border",       "rgb(255 255 255 / 0.08)" },
	{ "--border",            "rgb(255 255 255 / 0.06)" },
	{ "--glass-border",      "rgb(255 255 255 / 0.085)" },
	{ "--muted",             "rgb(255 255 255 / 0.042)" },
	{ "--sidebar-muted",     "rgb(255 255 255 / 0.048)" },
	{ "--focus-ring-color",  "rgb(255 255 255 / 0.10)" },
	{ "--focus-ring-offset-color", "rgb(255 255 255 / 0.25)" },
	{ "--font-sans",         "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--font-weight-normal","350" },
	{ "--font-weight-medium","450" },
	{ "--font-weight-semibold", "550" },
	{ "--nux-overlay-inset", "5px" },
	{ "--nux-radius-md",     "12px" }
};

/* --------------------------------------------------------------------------
 * 2. Per-menu item tables (static const)
 * -------------------------------------------------------------------------- */

/* 09_composer_plus_menu (parity/dom/menus/diffs/09_composer_plus_menu.json) */
static const csg_menu_item_t k_items_composer_plus[] = {
	{ "ctx_header",   "Add Context", NULL, NULL,     NULL, NULL,           "Add Context", "presentation", NULL, 302u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE,         0u,                  667.0f, 722.0f, 150.0f, 20.0f },
	{ "ctx_files",    "Files",       NULL, NULL,     NULL, "paperclip",    "Files",       "menuitem",     NULL, 303u, 1301u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,         CSG_EV_ITEM_INTERACT, 693.0f, 747.0f, 27.0f,  19.0f },
	{ "ctx_folder",   "Folder",      NULL, NULL,     NULL, "folder",       "Folder",      "menuitem",     NULL, 304u, 1302u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,         CSG_EV_ITEM_INTERACT, 693.0f, 775.0f, 38.0f,  19.0f },
	{ "ctx_mentions", "Mentions",    NULL, NULL,     "@",  "at_sign",      "Mentions",    "menuitem",     NULL, 305u, 1303u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,         CSG_EV_ITEM_INTERACT, 693.0f, 802.0f, 56.0f,  19.0f },
	{ "ctx_actions",  "Actions",     NULL, NULL,     "/",  "slash_square", "Actions",     "menuitem",     NULL, 306u, 1304u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,         CSG_EV_ITEM_INTERACT, 693.0f, 830.0f, 45.0f,  19.0f },
	{ "ctx_browser",  "Browser",     NULL, NULL,     NULL, "globe",        "Browser",     "menuitem",     NULL, 307u, 1305u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,         CSG_EV_ITEM_INTERACT, 693.0f, 857.0f, 49.0f,  19.0f },
	{ "ctx_drive",    "Drive",       NULL, "Log in", NULL, "drive",        "Drive",       "menuitem",     NULL, 308u, 1306u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_ACCENT_BADGE, CSG_EV_ITEM_INTERACT, 667.0f, 881.0f, 150.0f, 27.0f }
};

/* 10_execution_mode_menu (parity/dom/menus/diffs/10_execution_mode_menu.json) */
static const csg_menu_item_t k_items_execution_mode[] = {
	{ "perm_header", "Local Permissions", NULL, NULL, NULL, NULL, "Local Permissions", "presentation", NULL, 310u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE, 0u, 993.0f, 742.0f, 102.0f, 16.0f },
	{ "perm_review", "Request Review", "Run commands in sandbox; ask before sensitive operations.", NULL, NULL, "shield_lock", "Request Review", "menuitem", NULL, 311u, 1310u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 1017.0f, 769.0f, 334.0f, 19.0f },
	{ "perm_auto",   "Auto",           "Automatically decide if commands run.", NULL, NULL, "shield_auto", "Auto", "menuitem", NULL, 312u, 1311u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 1017.0f, 817.0f, 219.0f, 19.0f },
	{ "perm_turbo",  "Turbo",          "Run all commands without restrictions.", "From settings", NULL, "shield_turbo", "Turbo", "menuitem", NULL, 313u, 1312u, CSG_MENU_ITEM_ACTION, (uint8_t)(CSG_MENU_FLAG_CHECKED | CSG_MENU_FLAG_INFO_ICON), CSG_EV_ITEM_INTERACT, 985.0f, 858.0f, 396.0f, 47.0f }
};

/* 11_workspace_picker (parity/dom/menus/diffs/11_workspace_picker.json, all 21 projects) */
static const csg_menu_item_t k_items_workspace_picker[] = {
	{ "ws_search",         "Search Projects", NULL, NULL, NULL, "search",         "Search Projects",  "searchbox", "search", 315u, 1320u, CSG_MENU_ITEM_SEARCH,    CSG_MENU_FLAG_NONE,    (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN), 695.0f, 463.0f, 202.0f, 23.0f },
	{ "ws_cantseegravity", "cantseegravity",  NULL, NULL, NULL, "folder_project", "cantseegravity",   "menuitem",  NULL,     316u, 1321u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_CHECKED, CSG_EV_ITEM_INTERACT, 667.0f, 498.0f, 238.0f, 27.0f },
	{ "ws_vibeos",         "vibeos",          NULL, NULL, NULL, "folder_project", "vibeos",           "menuitem",  NULL,     317u, 1322u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 525.0f, 238.0f, 27.0f },
	{ "ws_holywisp",       "holyWisp",        NULL, NULL, NULL, "folder_project", "holyWisp",         "menuitem",  NULL,     318u, 1323u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 553.0f, 238.0f, 27.0f },
	{ "ws_krunknative",    "KrunkNative",     NULL, NULL, NULL, "folder_project", "KrunkNative",      "menuitem",  NULL,     319u, 1324u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 580.0f, 238.0f, 27.0f },
	{ "ws_powermouse",     "powerMouse",      NULL, NULL, NULL, "folder_project", "powerMouse",       "menuitem",  NULL,     320u, 1325u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 608.0f, 238.0f, 27.0f },
	{ "ws_infra",          "infra",           NULL, NULL, NULL, "folder_project", "infra",            "menuitem",  NULL,     321u, 1326u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 635.0f, 238.0f, 27.0f },
	{ "ws_holt",           "holt",            NULL, NULL, NULL, "folder_project", "holt",             "menuitem",  NULL,     322u, 1327u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 663.0f, 238.0f, 27.0f },
	{ "ws_fracital",       "fracital",        NULL, NULL, NULL, "folder_project", "fracital",         "menuitem",  NULL,     323u, 1328u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 691.0f, 238.0f, 27.0f },
	{ "ws_kewl",           "kewl",            NULL, NULL, NULL, "folder_project", "kewl",             "menuitem",  NULL,     324u, 1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 718.0f, 238.0f, 27.0f },
	{ "ws_poppytroppy",    "poppytroppy",     NULL, NULL, NULL, "folder_project", "poppytroppy",      "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 746.0f, 238.0f, 27.0f },
	{ "ws_estrogen",       "estrogen",        NULL, NULL, NULL, "folder_project", "estrogen",         "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 773.0f, 238.0f, 27.0f },
	{ "ws_wisp_baby",      "wisp.baby",       NULL, NULL, NULL, "folder_project", "wisp.baby",        "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 801.0f, 238.0f, 27.0f },
	{ "ws_flyinggorilla",  "FlyingGorilla",   NULL, NULL, NULL, "folder_project", "FlyingGorilla",    "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 828.0f, 238.0f, 27.0f },
	{ "ws_abstractv2",     "abstractv2",      NULL, NULL, NULL, "folder_project", "abstractv2",       "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 856.0f, 238.0f, 27.0f },
	{ "ws_website2",       "website2",        NULL, NULL, NULL, "folder_project", "website2",         "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 883.0f, 238.0f, 27.0f },
	{ "ws_systemya",       "SystemYA",        NULL, NULL, NULL, "folder_project", "SystemYA",         "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 911.0f, 238.0f, 27.0f },
	{ "ws_home",           "home",            NULL, NULL, NULL, "folder_project", "home",             "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 939.0f, 238.0f, 27.0f },
	{ "ws_stompv1",        "stompV1",         NULL, NULL, NULL, "folder_project", "stompV1",          "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 966.0f, 238.0f, 27.0f },
	{ "ws_cloaks",         "cloaks-fracital", NULL, NULL, NULL, "folder_project", "cloaks-fracital",  "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 994.0f, 238.0f, 27.0f },
	{ "ws_specifications", "specifications",  NULL, NULL, NULL, "folder_project", "specifications",   "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 1021.0f, 238.0f, 27.0f },
	{ "ws_cli_project",    "CLI Project",     NULL, NULL, NULL, "folder_project", "CLI Project",      "menuitem",  NULL,     0u,   1329u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 1049.0f, 238.0f, 27.0f },
	{ "ws_sep_1",          NULL,              NULL, NULL, NULL, NULL,             NULL,               "separator", NULL,     325u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE,    0u,                   663.0f, 759.0f, 246.0f, 1.0f },
	{ "ws_new_project",    "New Project",     NULL, NULL, NULL, "folder_plus",    "Select a folder.", "menuitem",  NULL,     326u, 1330u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 765.0f, 238.0f, 27.0f },
	{ "ws_sep_2",          NULL,              NULL, NULL, NULL, NULL,             NULL,               "separator", NULL,     327u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE,    0u,                   663.0f, 796.0f, 246.0f, 1.0f },
	{ "ws_no_project",     "No Project",      NULL, NULL, NULL, "folder_off",     "No Project",       "menuitem",  NULL,     328u, 1331u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 667.0f, 802.0f, 238.0f, 27.0f }
};

/* 13_header_more_menu (parity/dom/menus/diffs/13_header_more_menu.json) */
static const csg_menu_item_t k_items_header_more[] = {
	{ "more_plugins", "Plugins", NULL, NULL, NULL, "plugins", "Plugins", "menuitem", "plugins_submenu", 330u, 1340u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 1582.0f, 43.0f, 170.0f, 27.0f }
};

/* 05_model_picker (parity/dom/menus/05_model_picker.json + 05_model_picker.png) */
static const csg_menu_item_t k_items_model_picker[] = {
	{ "model_header",       "Model",             NULL,                 NULL,  NULL, NULL,      "Model",                  "presentation", NULL,                   332u, 0u,    CSG_MENU_ITEM_HEADER,    CSG_MENU_FLAG_NONE, 0u, 695.0f, 721.0f, 320.0f, 20.0f },
	{ "model_refresh",      NULL,                NULL,                 NULL,  NULL, "refresh", "Refresh plan and quota", "button",       NULL,                   333u, 1350u, CSG_MENU_ITEM_BUTTON,    CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 1018.0f, 721.0f, 20.0f, 20.0f },
	{ "model_gemini_neon",  "Gemini Neon",       "Medium",             "New", NULL, "sparkle", "Gemini Neon Medium",     "menuitem",     "model_effort_submenu", 334u, 1351u, CSG_MENU_ITEM_ACTION,    (uint8_t)(CSG_MENU_FLAG_HAS_SUBMENU | CSG_MENU_FLAG_ACCENT_BADGE | CSG_MENU_FLAG_INFO_ICON), CSG_EV_SUBMENU_INTERACT, 695.0f, 743.0f, 344.0f, 26.0f },
	{ "model_orchestrator", "Orchestrator",      "Gemini Neon Medium", "New", NULL, NULL,      "Orchestrator Gemini Neon Medium", "menuitem", "model_effort_submenu", 335u, 1352u, CSG_MENU_ITEM_ACTION, (uint8_t)(CSG_MENU_FLAG_CHECKED | CSG_MENU_FLAG_HAS_SUBMENU | CSG_MENU_FLAG_ACCENT_BADGE | CSG_MENU_FLAG_INFO_ICON), CSG_EV_SUBMENU_INTERACT, 695.0f, 770.0f, 344.0f, 26.0f },
	{ "model_claude_55",    "Claude Sonnet 5.5", "Medium",             NULL,  NULL, "sparkle", "Claude Sonnet 5.5",      "menuitem",     "model_effort_submenu", 336u, 1353u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 695.0f, 797.0f, 344.0f, 26.0f },
	{ "model_helium",       "Gemini Helium",     "Medium",             "New", NULL, "sparkle", "Gemini Helium Medium",   "menuitem",     "model_effort_submenu", 337u, 1354u, CSG_MENU_ITEM_ACTION,    (uint8_t)(CSG_MENU_FLAG_HAS_SUBMENU | CSG_MENU_FLAG_ACCENT_BADGE | CSG_MENU_FLAG_INFO_ICON), CSG_EV_SUBMENU_INTERACT, 695.0f, 824.0f, 344.0f, 26.0f },
	{ "model_hydrogen",     "Gemini Hydrogen",   "Medium",             NULL,  NULL, "sparkle", "Gemini Hydrogen Medium", "menuitem",     "model_effort_submenu", 338u, 1355u, CSG_MENU_ITEM_ACTION,    (uint8_t)(CSG_MENU_FLAG_HAS_SUBMENU | CSG_MENU_FLAG_INFO_ICON), CSG_EV_SUBMENU_INTERACT, 695.0f, 851.0f, 344.0f, 26.0f },
	{ "model_sep_1",        NULL,                NULL,                 NULL,  NULL, NULL,      NULL,                     "separator",    NULL,                   339u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE, 0u, 691.0f, 881.0f, 352.0f, 1.0f },
	{ "model_view_usage",   "View Usage",        NULL,                 NULL,  NULL, "usage",   "View Usage",             "menuitem",     "usage_submenu",        340u, 1356u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 695.0f, 886.0f, 344.0f, 24.0f }
};

/* 07_search_modal (parity/dom/menus/07_search_modal.json + 07_search_modal.png) */
static const csg_menu_item_t k_items_search_modal[] = {
	{ "search_scope",  "Conversations",             NULL,           NULL,  NULL, NULL,    "Conversations",                "button",    NULL, 342u, 1360u, CSG_MENU_ITEM_BUTTON, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 601.0f, 252.0f, 118.0f, 26.0f },
	{ "search_input",  "Search for conversations...", NULL,         NULL,  NULL, "search","Search for conversations...",  "searchbox", NULL, 343u, 1361u, CSG_MENU_ITEM_SEARCH, CSG_MENU_FLAG_NONE, (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN), 725.0f, 252.0f, 470.0f, 26.0f },
	{ "search_filter", NULL,                        NULL,           NULL,  NULL, NULL,    "Sort and filter conversations","button",    NULL, 344u, 1362u, CSG_MENU_ITEM_BUTTON, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 1201.0f, 252.0f, 26.0f, 26.0f },
	{ "search_row_0",  "cantseegravity",            "cantseegravity","3m", NULL, NULL,    "cantseegravity",               "option",    NULL, 345u, 1363u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_CHECKED, CSG_EV_ITEM_INTERACT, 600.0f, 288.0f, 630.0f, 34.0f },
	{ "search_row_1",  "kruger",                    "KrunkNative",  "7m",  NULL, NULL,    "kruger",                       "option",    NULL, 346u, 1364u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 600.0f, 326.0f, 630.0f, 34.0f },
	{ "search_row_2",  "holyWisp",                  "holyWisp",     "8m",  NULL, NULL,    "holyWisp",                     "option",    NULL, 347u, 1365u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 600.0f, 364.0f, 630.0f, 34.0f },
	{ "search_row_3",  "vibeOS",                    "vibeos",       "12m", NULL, NULL,    "vibeOS",                       "option",    NULL, 348u, 1366u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 600.0f, 402.0f, 630.0f, 34.0f },
	{ "search_row_4",  "powerMouse",                "powerMouse",   "1h",  NULL, NULL,    "powerMouse",                   "option",    NULL, 349u, 1367u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 600.0f, 440.0f, 630.0f, 34.0f },
	{ "search_more",   "Show 95 more...",           NULL,           NULL,  NULL, NULL,    "Show 95 more...",              "option",    NULL, 350u, 1368u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE, CSG_EV_ITEM_INTERACT, 600.0f, 738.0f, 630.0f, 34.0f }
};

/* 08_settings_modal nav menu (parity/dom/menus/diffs/08_settings_modal.json) */
static const csg_menu_item_t k_items_settings_modal[] = {
	{ "set_close",       NULL,                 NULL, NULL, NULL, NULL,     "Close",           "button",       NULL, 353u, 1370u, CSG_MENU_ITEM_BUTTON, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 1382.0f, 115.0f, 28.0f, 28.0f },
	{ "set_search",      "Search settings",    NULL, NULL, NULL, "search", "Search settings", "combobox",     NULL, 354u, 1371u, CSG_MENU_ITEM_SEARCH, CSG_MENU_FLAG_NONE,    (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN), 413.0f, 112.0f, 206.0f, 30.0f },
	{ "set_hdr_prefs",   "Preferences",        NULL, NULL, NULL, NULL,     "Preferences",     "presentation", NULL, 355u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE,    0u,                   420.0f, 155.0f, 192.0f, 16.0f },
	{ "set_general",     "General",            NULL, NULL, NULL, NULL,     "General",         "menuitem",     NULL, 356u, 1372u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_CHECKED, CSG_EV_ITEM_INTERACT, 442.0f, 181.0f, 170.0f, 20.0f },
	{ "set_appearance",  "Appearance",         NULL, NULL, NULL, NULL,     "Appearance",      "menuitem",     NULL, 357u, 1373u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 211.0f, 170.0f, 20.0f },
	{ "set_voice",       "Voice",              NULL, NULL, NULL, NULL,     "Voice",           "menuitem",     NULL, 358u, 1374u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 241.0f, 170.0f, 20.0f },
	{ "set_shortcuts",   "Keyboard Shortcuts", NULL, NULL, NULL, NULL,     "Keyboard Shortcuts","menuitem",   NULL, 359u, 1375u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 271.0f, 170.0f, 20.0f },
	{ "set_notifs",      "Notifications",      NULL, NULL, NULL, NULL,     "Notifications",   "menuitem",     NULL, 360u, 1376u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 301.0f, 170.0f, 20.0f },
	{ "set_hdr_agent",   "Agent",              NULL, NULL, NULL, NULL,     "Agent",           "presentation", NULL, 361u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE,    0u,                   420.0f, 345.0f, 192.0f, 16.0f },
	{ "set_models",      "Models",             NULL, NULL, NULL, NULL,     "Models",          "menuitem",     NULL, 362u, 1377u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 371.0f, 170.0f, 20.0f },
	{ "set_usage",       "Usage",              NULL, NULL, NULL, NULL,     "Usage",           "menuitem",     NULL, 363u, 1378u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 401.0f, 170.0f, 20.0f },
	{ "set_permissions", "Permissions",        NULL, NULL, NULL, NULL,     "Permissions",     "menuitem",     NULL, 364u, 1379u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 431.0f, 170.0f, 20.0f },
	{ "set_browser",     "Browser",            NULL, NULL, NULL, NULL,     "Browser",         "menuitem",     NULL, 365u, 1380u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 461.0f, 170.0f, 20.0f },
	{ "set_hdr_proj",    "Projects",           NULL, NULL, NULL, NULL,     "Projects",        "presentation", NULL, 366u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE,    0u,                   420.0f, 505.0f, 192.0f, 16.0f },
	{ "set_feedback",    "Give Feedback",      NULL, NULL, NULL, NULL,     "Give Feedback",   "menuitem",     NULL, 367u, 1381u, CSG_MENU_ITEM_ACTION, CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 442.0f, 783.0f, 170.0f, 20.0f }
};

/* 14_customize_sidebar (web/ui/menus/captures/14_customize_sidebar.json) */
static const csg_menu_item_t k_items_customize_sidebar[] = {
	{ "sb_group_by",  "Group By",      "Status",       NULL, NULL, NULL, "Group By",      "menuitem",         "sidebar_group_submenu", 369u, 1382u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 229.0f, 200.0f, 230.0f, 27.0f },
	{ "sb_sort_by",   "Sort By",       "Last Updated", NULL, NULL, NULL, "Sort By",       "menuitem",         "sidebar_sort_submenu",  370u, 1383u, CSG_MENU_ITEM_ACTION,    (uint8_t)(CSG_MENU_FLAG_HAS_SUBMENU | CSG_MENU_FLAG_DISABLED), CSG_MENU_EV_HOVER, 229.0f, 228.0f, 230.0f, 27.0f },
	{ "sb_filters",   "Filters",       NULL,           NULL, NULL, NULL, "Filters",       "menuitem",         "sidebar_filter_submenu",371u, 1384u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 229.0f, 255.0f, 230.0f, 27.0f },
	{ "sb_archived",  "Archived Only", NULL,           NULL, NULL, NULL, "Archived Only", "menuitemcheckbox", NULL,                    372u, 1385u, CSG_MENU_ITEM_CHECKBOX,  CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    229.0f, 283.0f, 230.0f, 27.0f },
	{ "sb_sep_1",     NULL,            NULL,           NULL, NULL, NULL, NULL,            "separator",        NULL,                    373u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE,        0u,                      225.0f, 314.0f, 238.0f, 1.0f },
	{ "sb_advanced",  "Advanced",      NULL,           NULL, NULL, "advanced", "Advanced","menuitem",         NULL,                    374u, 1386u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    229.0f, 320.0f, 230.0f, 27.0f }
};

/* 15_pinned_actions (web/ui/menus/captures/15_pinned_actions.json) */
static const csg_menu_item_t k_items_pinned_actions[] = {
	{ "pin_header",       "Sort By",      NULL, NULL, NULL, NULL, "Sort By",      "presentation",  NULL, 376u, 0u,    CSG_MENU_ITEM_HEADER, CSG_MENU_FLAG_NONE,    0u,                  205.0f, 200.0f, 214.0f, 20.0f },
	{ "pin_last_updated", "Last Updated", NULL, NULL, NULL, NULL, "Last Updated", "menuitemradio", NULL, 377u, 1387u, CSG_MENU_ITEM_RADIO,  CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 205.0f, 221.0f, 214.0f, 27.0f },
	{ "pin_last_prompt",  "Last Prompt",  NULL, NULL, NULL, NULL, "Last Prompt",  "menuitemradio", NULL, 378u, 1388u, CSG_MENU_ITEM_RADIO,  CSG_MENU_FLAG_NONE,    CSG_EV_ITEM_INTERACT, 205.0f, 249.0f, 214.0f, 27.0f },
	{ "pin_manual_order", "Manual Order", NULL, NULL, NULL, NULL, "Manual Order", "menuitemradio", NULL, 379u, 1389u, CSG_MENU_ITEM_RADIO,  CSG_MENU_FLAG_CHECKED, CSG_EV_ITEM_INTERACT, 205.0f, 276.0f, 214.0f, 27.0f }
};

/* 16_conversation_more (web/ui/menus/captures/16_conversation_more.json) */
static const csg_menu_item_t k_items_conversation_more[] = {
	{ "conv_rename",      "Rename",          NULL, NULL, NULL, "pencil",       "Rename",          "menuitem",  NULL,                 381u, 1390u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    225.0f, 230.0f, 170.0f, 27.0f },
	{ "conv_unpin",       "Unpin",           NULL, NULL, NULL, "unpin",        "Unpin",           "menuitem",  NULL,                 382u, 1391u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    225.0f, 258.0f, 170.0f, 27.0f },
	{ "conv_mark_unread", "Mark Unread",     NULL, NULL, NULL, "mark_unread",  "Mark Unread",     "menuitem",  NULL,                 383u, 1392u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    225.0f, 285.0f, 170.0f, 27.0f },
	{ "conv_sep_1",       NULL,              NULL, NULL, NULL, NULL,           NULL,              "separator", NULL,                 384u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE,        0u,                      221.0f, 317.0f, 178.0f, 1.0f },
	{ "conv_new_tab",     "Open in New Tab", NULL, NULL, NULL, "open_new_tab", "Open in New Tab", "menuitem",  NULL,                 385u, 1393u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    225.0f, 323.0f, 170.0f, 27.0f },
	{ "conv_copy",        "Copy",            NULL, NULL, NULL, "copy",         "Copy",            "menuitem",  "conv_copy_submenu",  386u, 1394u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 225.0f, 350.0f, 170.0f, 27.0f },
	{ "conv_fork",        "Fork",            NULL, NULL, NULL, "git_fork",     "Fork",            "menuitem",  "conv_fork_submenu",  387u, 1395u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 225.0f, 378.0f, 170.0f, 27.0f },
	{ "conv_split",       "Split",           NULL, NULL, NULL, "split_pane",   "Split",           "menuitem",  "conv_split_submenu", 388u, 1396u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_HAS_SUBMENU, CSG_EV_SUBMENU_INTERACT, 225.0f, 405.0f, 170.0f, 27.0f },
	{ "conv_sep_2",       NULL,              NULL, NULL, NULL, NULL,           NULL,              "separator", NULL,                 389u, 0u,    CSG_MENU_ITEM_SEPARATOR, CSG_MENU_FLAG_NONE,        0u,                      221.0f, 437.0f, 178.0f, 1.0f },
	{ "conv_archive",     "Archive",         NULL, NULL, NULL, "archive",      "Archive",         "menuitem",  NULL,                 390u, 1397u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_NONE,        CSG_EV_ITEM_INTERACT,    225.0f, 443.0f, 170.0f, 27.0f },
	{ "conv_delete",      "Delete",          NULL, NULL, NULL, "trash",        "Delete",          "menuitem",  NULL,                 391u, 1398u, CSG_MENU_ITEM_ACTION,    CSG_MENU_FLAG_DESTRUCTIVE, CSG_EV_ITEM_INTERACT,    225.0f, 471.0f, 170.0f, 27.0f }
};

/* --------------------------------------------------------------------------
 * 3. Master static-const menu registry table (10 captured menus)
 * -------------------------------------------------------------------------- */
static const csg_menu_def_t k_menus[] = {
	{
		"composer_plus_menu", "Add Context", "menu",
		CSG_CLS_OVERLAY_BASE " w-max",
		"csg-composer-plus-btn",
		"parity/dom/menus/diffs/09_composer_plus_menu.json",
		301u, 1205u,
		676.0f, 930.0f, 28.0f, 28.0f,
		662.0f, 717.0f, 160.0f, 195.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_TOP, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_composer_plus) / sizeof(k_items_composer_plus[0])),
		k_items_composer_plus
	},
	{
		"execution_mode_menu", "Local Permissions", "menu",
		CSG_CLS_OVERLAY_BASE " max-w-[calc(100vw-16px)]",
		"csg-composer-mode-btn",
		"parity/dom/menus/diffs/10_execution_mode_menu.json",
		309u, 1207u,
		1347.0f, 930.0f, 79.0f, 28.0f,
		980.0f, 737.0f, 406.0f, 173.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_TOP, CSG_MENU_ALIGN_END,
		(uint16_t)(sizeof(k_items_execution_mode) / sizeof(k_items_execution_mode[0])),
		k_items_execution_mode
	},
	{
		"workspace_picker", "Search Projects", "menu",
		CSG_CLS_OVERLAY_BASE " w-[248px] max-w-[80vw] translate-x-0.5",
		"csg-composer-workspace-btn",
		"parity/dom/menus/diffs/11_workspace_picker.json",
		314u, 1201u,
		732.0f, 852.0f, 144.0f, 28.0f,
		662.0f, 456.0f, 248.0f, 378.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_TOP, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_workspace_picker) / sizeof(k_items_workspace_picker[0])),
		k_items_workspace_picker
	},
	{
		"header_more_menu", "More actions", "menu",
		CSG_CLS_OVERLAY_BASE " min-w-[180px]",
		"csg-header-more-btn",
		"parity/dom/menus/diffs/13_header_more_menu.json",
		329u, 1341u,
		1743.0f, 20.0f, 28.0f, 28.0f,
		1577.0f, 38.0f, 180.0f, 37.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_BOTTOM, CSG_MENU_ALIGN_END,
		(uint16_t)(sizeof(k_items_header_more) / sizeof(k_items_header_more[0])),
		k_items_header_more
	},
	{
		"model_picker", "Model", "menu",
		CSG_CLS_OVERLAY_BASE " min-w-64 !w-max",
		"csg-composer-model-btn",
		"parity/dom/menus/05_model_picker.json",
		331u, 1206u,
		804.0f, 930.0f, 228.0f, 28.0f,
		690.0f, 716.0f, 354.0f, 196.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_TOP, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_model_picker) / sizeof(k_items_model_picker[0])),
		k_items_model_picker
	},
	{
		"search_modal", "Search Conversations", "dialog",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none",
		"csg-header-search-btn",
		"parity/dom/menus/07_search_modal.json",
		341u, 1369u,
		146.0f, 20.0f, 28.0f, 28.0f,
		595.0f, 246.0f, 640.0f, 531.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_CENTER, CSG_MENU_ALIGN_CENTER,
		(uint16_t)(sizeof(k_items_search_modal) / sizeof(k_items_search_modal[0])),
		k_items_search_modal
	},
	{
		"settings_modal", "Settings", "dialog",
		"agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none",
		"csg-sidebar-settings-btn",
		"parity/dom/menus/diffs/08_settings_modal.json",
		352u, 1370u,
		128.0f, 959.0f, 240.0f, 32.0f,
		403.0f, 98.0f, 1024.0f, 786.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_CENTER, CSG_MENU_ALIGN_CENTER,
		(uint16_t)(sizeof(k_items_settings_modal) / sizeof(k_items_settings_modal[0])),
		k_items_settings_modal
	},
	{
		"customize_sidebar", "Customize Sidebar", "menu",
		CSG_CLS_OVERLAY_BASE " !w-60",
		"csg-sidebar-customize-btn",
		"web/ui/menus/captures/14_customize_sidebar.json",
		368u, 1382u,
		234.0f, 181.0f, 20.0f, 20.0f,
		224.0f, 195.0f, 240.0f, 157.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_BOTTOM, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_customize_sidebar) / sizeof(k_items_customize_sidebar[0])),
		k_items_customize_sidebar
	},
	{
		"pinned_actions", "Pinned Actions", "menu",
		CSG_CLS_OVERLAY_BASE " !w-56 origin-top-left",
		"csg-sidebar-pinned-actions-btn",
		"web/ui/menus/captures/15_pinned_actions.json",
		375u, 1387u,
		210.0f, 181.0f, 20.0f, 20.0f,
		200.0f, 195.0f, 224.0f, 113.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_BOTTOM, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_pinned_actions) / sizeof(k_items_pinned_actions[0])),
		k_items_pinned_actions
	},
	{
		"conversation_more", "More options", "menu",
		CSG_CLS_OVERLAY_BASE " min-w-[180px]",
		"csg-sidebar-conv-more-btn",
		"web/ui/menus/captures/16_conversation_more.json",
		380u, 1390u,
		232.0f, 209.0f, 24.0f, 24.0f,
		220.0f, 225.0f, 180.0f, 277.0f,
		CSG_MENU_Z_INDEX, CSG_MENU_SIDE_BOTTOM, CSG_MENU_ALIGN_START,
		(uint16_t)(sizeof(k_items_conversation_more) / sizeof(k_items_conversation_more[0])),
		k_items_conversation_more
	}
};

/* --------------------------------------------------------------------------
 * 4. Shared VDOM node table (csg_uikit_node_t, <= 128 nodes for csg_vdom_t)
 *    Every node carries exact captured float x, y, w, h geometry.
 * -------------------------------------------------------------------------- */
static const csg_uikit_node_t k_menu_nodes[] = {
	/* Root overlay portal layer */
	{ 300u, 0u,   "div", "csg-menus-root", "csg-menus-portal", NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },

	/* 09_composer_plus_menu (8 nodes: 301..308, exact rects from parity/dom/menus/diffs/09_composer_plus_menu.json) */
	{ 301u, 300u, "div", "csg-menu-composer-plus", CSG_CLS_OVERLAY_BASE " w-max", NULL, 662.0f, 717.0f, 160.0f, 195.0f, 1205u, CSG_MENU_EV_OPEN },
	{ 302u, 301u, "div", "csg-mi-ctx-header",   CSG_CLS_MENU_HEADER, "Add Context", 667.0f, 722.0f, 150.0f, 20.0f, 0u,    0u },
	{ 303u, 301u, "div", "csg-mi-ctx-files",    CSG_CLS_MENU_ITEM,   "Files",       693.0f, 747.0f, 27.0f,  19.0f, 1301u, CSG_EV_ITEM_INTERACT },
	{ 304u, 301u, "div", "csg-mi-ctx-folder",   CSG_CLS_MENU_ITEM,   "Folder",      693.0f, 775.0f, 38.0f,  19.0f, 1302u, CSG_EV_ITEM_INTERACT },
	{ 305u, 301u, "div", "csg-mi-ctx-mentions", CSG_CLS_MENU_ITEM,   "Mentions",    693.0f, 802.0f, 56.0f,  19.0f, 1303u, CSG_EV_ITEM_INTERACT },
	{ 306u, 301u, "div", "csg-mi-ctx-actions",  CSG_CLS_MENU_ITEM,   "Actions",     693.0f, 830.0f, 45.0f,  19.0f, 1304u, CSG_EV_ITEM_INTERACT },
	{ 307u, 301u, "div", "csg-mi-ctx-browser",  CSG_CLS_MENU_ITEM,   "Browser",     693.0f, 857.0f, 49.0f,  19.0f, 1305u, CSG_EV_ITEM_INTERACT },
	{ 308u, 301u, "div", "csg-mi-ctx-drive",    CSG_CLS_MENU_ITEM,   "Drive",       667.0f, 881.0f, 150.0f, 27.0f, 1306u, CSG_EV_ITEM_INTERACT },

	/* 10_execution_mode_menu (5 nodes: 309..313, exact rects from parity/dom/menus/diffs/10_execution_mode_menu.json) */
	{ 309u, 300u, "div", "csg-menu-execution-mode", CSG_CLS_OVERLAY_BASE, NULL, 980.0f, 737.0f, 406.0f, 173.0f, 1207u, CSG_MENU_EV_OPEN },
	{ 310u, 309u, "div", "csg-mi-perm-header", CSG_CLS_MENU_HEADER, "Local Permissions", 993.0f, 742.0f, 102.0f, 16.0f, 0u,    0u },
	{ 311u, 309u, "div", "csg-mi-perm-review", CSG_CLS_MENU_ITEM,   "Request Review",   1017.0f, 769.0f, 334.0f, 19.0f, 1310u, CSG_EV_ITEM_INTERACT },
	{ 312u, 309u, "div", "csg-mi-perm-auto",   CSG_CLS_MENU_ITEM,   "Auto",             1017.0f, 817.0f, 219.0f, 19.0f, 1311u, CSG_EV_ITEM_INTERACT },
	{ 313u, 309u, "div", "csg-mi-perm-turbo",  CSG_CLS_MENU_ITEM,   "Turbo",             985.0f, 858.0f, 396.0f, 47.0f, 1312u, CSG_EV_ITEM_INTERACT },

	/* 11_workspace_picker (15 nodes: 314..328, exact rects from parity/dom/menus/diffs/11_workspace_picker.json & captures/11_workspace_picker.json) */
	{ 314u, 300u, "div",   "csg-menu-workspace-picker", CSG_CLS_OVERLAY_BASE " w-[248px]", NULL, 662.0f, 456.0f, 248.0f, 378.0f, 1201u, CSG_MENU_EV_OPEN },
	{ 315u, 314u, "input", "csg-mi-ws-search",          "csg-menu-search-input", "Search Projects", 695.0f, 463.0f, 202.0f, 23.0f, 1320u, (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN) },
	{ 316u, 314u, "div",   "csg-mi-ws-cantseegravity",  CSG_CLS_MENU_ITEM, "cantseegravity", 667.0f, 498.0f, 238.0f, 27.0f, 1321u, CSG_EV_ITEM_INTERACT },
	{ 317u, 314u, "div",   "csg-mi-ws-vibeos",          CSG_CLS_MENU_ITEM, "vibeos",         697.0f, 529.0f, 180.0f, 19.0f, 1322u, CSG_EV_ITEM_INTERACT },
	{ 318u, 314u, "div",   "csg-mi-ws-holywisp",        CSG_CLS_MENU_ITEM, "holyWisp",       697.0f, 557.0f, 180.0f, 19.0f, 1323u, CSG_EV_ITEM_INTERACT },
	{ 319u, 314u, "div",   "csg-mi-ws-krunknative",     CSG_CLS_MENU_ITEM, "KrunkNative",    697.0f, 584.0f, 180.0f, 19.0f, 1324u, CSG_EV_ITEM_INTERACT },
	{ 320u, 314u, "div",   "csg-mi-ws-powermouse",      CSG_CLS_MENU_ITEM, "powerMouse",     697.0f, 612.0f, 180.0f, 19.0f, 1325u, CSG_EV_ITEM_INTERACT },
	{ 321u, 314u, "div",   "csg-mi-ws-infra",           CSG_CLS_MENU_ITEM, "infra",          697.0f, 639.0f, 180.0f, 19.0f, 1326u, CSG_EV_ITEM_INTERACT },
	{ 322u, 314u, "div",   "csg-mi-ws-holt",            CSG_CLS_MENU_ITEM, "holt",           697.0f, 667.0f, 180.0f, 19.0f, 1327u, CSG_EV_ITEM_INTERACT },
	{ 323u, 314u, "div",   "csg-mi-ws-fracital",        CSG_CLS_MENU_ITEM, "fracital",       667.0f, 691.0f, 238.0f, 27.0f, 1328u, CSG_EV_ITEM_INTERACT },
	{ 324u, 314u, "div",   "csg-mi-ws-kewl",            CSG_CLS_MENU_ITEM, "kewl",           697.0f, 722.0f, 180.0f, 19.0f, 1329u, CSG_EV_ITEM_INTERACT },
	{ 325u, 314u, "div",   "csg-mi-ws-sep-1",           CSG_CLS_MENU_SEP,  NULL,             663.0f, 622.0f, 246.0f, 1.0f,  0u,    0u },
	{ 326u, 314u, "div",   "csg-mi-ws-new-project",     CSG_CLS_MENU_ITEM, "New Project",    695.0f, 769.0f, 72.0f,  19.0f, 1330u, CSG_EV_ITEM_INTERACT },
	{ 327u, 314u, "div",   "csg-mi-ws-sep-2",           CSG_CLS_MENU_SEP,  NULL,             663.0f, 796.0f, 246.0f, 1.0f,  0u,    0u },
	{ 328u, 314u, "div",   "csg-mi-ws-no-project",      CSG_CLS_MENU_ITEM, "No Project",     667.0f, 802.0f, 238.0f, 27.0f, 1331u, CSG_EV_ITEM_INTERACT },

	/* 13_header_more_menu (2 nodes: 329..330) */
	{ 329u, 300u, "div", "csg-menu-header-more",  CSG_CLS_OVERLAY_BASE " min-w-[180px]", NULL, 1577.0f, 38.0f, 180.0f, 37.0f, 1341u, CSG_MENU_EV_OPEN },
	{ 330u, 329u, "div", "csg-mi-more-plugins",   CSG_CLS_MENU_ITEM, "Plugins", 1582.0f, 43.0f, 170.0f, 27.0f, 1340u, CSG_EV_SUBMENU_INTERACT },

	/* 05_model_picker (10 nodes: 331..340, exact rects from parity/dom/menus/05_model_picker.json & captures/05_model_picker_submenu.json) */
	{ 331u, 300u, "div",    "csg-menu-model-picker", CSG_CLS_OVERLAY_BASE " min-w-64 !w-max", NULL, 690.0f, 716.0f, 354.0f, 196.0f, 1206u, CSG_MENU_EV_OPEN },
	{ 332u, 331u, "div",    "csg-mi-model-header",   CSG_CLS_MENU_HEADER, "Model",            703.0f, 697.0f, 36.0f,  16.0f,  0u,    0u },
	{ 333u, 331u, "button", "csg-mi-model-refresh",  "csg-menu-icon-btn", NULL,              1011.0f, 695.0f, 20.0f,  20.0f,  1350u, CSG_EV_ITEM_INTERACT },
	{ 334u, 331u, "div",    "csg-mi-model-neon",     CSG_CLS_MENU_ITEM,   "Gemini Neon",      695.0f, 720.0f, 344.0f, 24.0f,  1351u, CSG_EV_SUBMENU_INTERACT },
	{ 335u, 331u, "div",    "csg-mi-model-orch",     CSG_CLS_MENU_ITEM,   "Orchestrator",     695.0f, 745.0f, 344.0f, 24.0f,  1352u, CSG_EV_SUBMENU_INTERACT },
	{ 336u, 331u, "div",    "csg-mi-model-claude",   CSG_CLS_MENU_ITEM,   "Claude Sonnet 5.5",695.0f, 770.0f, 344.0f, 24.0f,  1353u, CSG_EV_SUBMENU_INTERACT },
	{ 337u, 331u, "div",    "csg-mi-model-helium",   CSG_CLS_MENU_ITEM,   "Gemini Helium",    695.0f, 795.0f, 344.0f, 24.0f,  1354u, CSG_EV_SUBMENU_INTERACT },
	{ 338u, 331u, "div",    "csg-mi-model-hydrogen", CSG_CLS_MENU_ITEM,   "Gemini Hydrogen",  695.0f, 820.0f, 344.0f, 24.0f,  1355u, CSG_EV_SUBMENU_INTERACT },
	{ 339u, 331u, "div",    "csg-mi-model-sep-1",    CSG_CLS_MENU_SEP,    NULL,               691.0f, 852.0f, 352.0f, 1.0f,   0u,    0u },
	{ 340u, 331u, "div",    "csg-mi-model-usage",    CSG_CLS_MENU_ITEM,   "View Usage",       695.0f, 857.0f, 344.0f, 24.0f,  1356u, CSG_EV_SUBMENU_INTERACT },

	/* 07_search_modal (10 nodes: 341..350, exact rects from parity/dom/menus/07_search_modal.json & captures/07_search_modal.json) */
	{ 341u, 300u, "div",    "csg-menu-search-modal",  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none", NULL, 595.0f, 246.0f, 640.0f, 531.0f, 1369u, CSG_MENU_EV_OPEN },
	{ 342u, 341u, "button", "csg-mi-search-scope",    "csg-menu-scope-btn",  "Conversations", 600.0f, 251.0f, 133.0f, 28.0f, 1360u, CSG_EV_ITEM_INTERACT },
	{ 343u, 341u, "input",  "csg-mi-search-input",    "csg-menu-search-input","Search for conversations...", 732.0f, 255.0f, 473.0f, 20.0f, 1361u, (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN) },
	{ 344u, 341u, "button", "csg-mi-search-filter",   "csg-menu-icon-btn",   NULL, 1206.0f, 253.0f, 24.0f, 24.0f, 1362u, CSG_EV_ITEM_INTERACT },
	{ 345u, 341u, "div",    "csg-mi-search-row-0",    CSG_CLS_MENU_ITEM,     "cantseegravity",  600.0f, 288.0f, 630.0f, 32.0f, 1363u, CSG_EV_ITEM_INTERACT },
	{ 346u, 341u, "div",    "csg-mi-search-row-1",    CSG_CLS_MENU_ITEM,     "kruger",          600.0f, 322.0f, 630.0f, 32.0f, 1364u, CSG_EV_ITEM_INTERACT },
	{ 347u, 341u, "div",    "csg-mi-search-row-2",    CSG_CLS_MENU_ITEM,     "holyWisp",        600.0f, 356.0f, 630.0f, 32.0f, 1365u, CSG_EV_ITEM_INTERACT },
	{ 348u, 341u, "div",    "csg-mi-search-row-3",    CSG_CLS_MENU_ITEM,     "vibeOS",          600.0f, 390.0f, 630.0f, 32.0f, 1366u, CSG_EV_ITEM_INTERACT },
	{ 349u, 341u, "div",    "csg-mi-search-row-4",    CSG_CLS_MENU_ITEM,     "powerMouse",      600.0f, 424.0f, 630.0f, 32.0f, 1367u, CSG_EV_ITEM_INTERACT },
	{ 350u, 341u, "div",    "csg-mi-search-more",     CSG_CLS_MENU_ITEM,     "Show 96 more...", 600.0f, 1308.0f, 630.0f, 32.0f, 1368u, CSG_EV_ITEM_INTERACT },

	/* 08_settings_modal shell + nav (17 nodes: 351..367) */
	{ 351u, 300u, "div",    "csg-menu-settings-backdrop", "csg-modal-backdrop", NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 1370u, CSG_MENU_EV_CLICK },
	{ 352u, 351u, "div",    "csg-menu-settings-dialog",   "agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none", NULL, 403.0f, 98.0f, 1024.0f, 786.0f, 1370u, CSG_MENU_EV_OPEN },
	{ 353u, 352u, "button", "csg-mi-set-close",           "csg-menu-icon-btn", NULL, 1382.0f, 115.0f, 28.0f, 28.0f, 1370u, CSG_EV_ITEM_INTERACT },
	{ 354u, 352u, "input",  "csg-mi-set-search",          "csg-menu-search-input", "Search settings", 413.0f, 112.0f, 206.0f, 30.0f, 1371u, (uint8_t)(CSG_MENU_EV_INPUT | CSG_MENU_EV_KEYDOWN) },
	{ 355u, 352u, "h2",     "csg-mi-set-hdr-prefs",       CSG_CLS_MENU_HEADER, "Preferences",        420.0f, 155.0f, 192.0f, 16.0f, 0u,    0u },
	{ 356u, 352u, "div",    "csg-mi-set-general",         CSG_CLS_MENU_ITEM,   "General",            442.0f, 181.0f, 170.0f, 20.0f, 1372u, CSG_EV_ITEM_INTERACT },
	{ 357u, 352u, "div",    "csg-mi-set-appearance",      CSG_CLS_MENU_ITEM,   "Appearance",         442.0f, 211.0f, 170.0f, 20.0f, 1373u, CSG_EV_ITEM_INTERACT },
	{ 358u, 352u, "div",    "csg-mi-set-voice",           CSG_CLS_MENU_ITEM,   "Voice",              442.0f, 241.0f, 170.0f, 20.0f, 1374u, CSG_EV_ITEM_INTERACT },
	{ 359u, 352u, "div",    "csg-mi-set-shortcuts",       CSG_CLS_MENU_ITEM,   "Keyboard Shortcuts", 442.0f, 271.0f, 170.0f, 20.0f, 1375u, CSG_EV_ITEM_INTERACT },
	{ 360u, 352u, "div",    "csg-mi-set-notifs",          CSG_CLS_MENU_ITEM,   "Notifications",      442.0f, 301.0f, 170.0f, 20.0f, 1376u, CSG_EV_ITEM_INTERACT },
	{ 361u, 352u, "h2",     "csg-mi-set-hdr-agent",       CSG_CLS_MENU_HEADER, "Agent",              420.0f, 345.0f, 192.0f, 16.0f, 0u,    0u },
	{ 362u, 352u, "div",    "csg-mi-set-models",          CSG_CLS_MENU_ITEM,   "Models",             442.0f, 371.0f, 170.0f, 20.0f, 1377u, CSG_EV_ITEM_INTERACT },
	{ 363u, 352u, "div",    "csg-mi-set-usage",           CSG_CLS_MENU_ITEM,   "Usage",              442.0f, 401.0f, 170.0f, 20.0f, 1378u, CSG_EV_ITEM_INTERACT },
	{ 364u, 352u, "div",    "csg-mi-set-permissions",     CSG_CLS_MENU_ITEM,   "Permissions",        442.0f, 431.0f, 170.0f, 20.0f, 1379u, CSG_EV_ITEM_INTERACT },
	{ 365u, 352u, "div",    "csg-mi-set-browser",         CSG_CLS_MENU_ITEM,   "Browser",            442.0f, 461.0f, 170.0f, 20.0f, 1380u, CSG_EV_ITEM_INTERACT },
	{ 366u, 352u, "h2",     "csg-mi-set-hdr-proj",        CSG_CLS_MENU_HEADER, "Projects",           420.0f, 505.0f, 192.0f, 16.0f, 0u,    0u },
	{ 367u, 352u, "div",    "csg-mi-set-feedback",        CSG_CLS_MENU_ITEM,   "Give Feedback",      442.0f, 783.0f, 170.0f, 20.0f, 1381u, CSG_EV_ITEM_INTERACT },

	/* 14_customize_sidebar (7 nodes: 368..374) */
	{ 368u, 300u, "div", "csg-menu-customize-sidebar", CSG_CLS_OVERLAY_BASE " !w-60", NULL, 224.0f, 195.0f, 240.0f, 157.0f, 1382u, CSG_MENU_EV_OPEN },
	{ 369u, 368u, "div", "csg-mi-sb-group-by",  CSG_CLS_MENU_ITEM, "Group By",      229.0f, 200.0f, 230.0f, 27.0f, 1382u, CSG_EV_SUBMENU_INTERACT },
	{ 370u, 368u, "div", "csg-mi-sb-sort-by",   CSG_CLS_MENU_ITEM, "Sort By",       229.0f, 228.0f, 230.0f, 27.0f, 1383u, CSG_MENU_EV_HOVER },
	{ 371u, 368u, "div", "csg-mi-sb-filters",   CSG_CLS_MENU_ITEM, "Filters",       229.0f, 255.0f, 230.0f, 27.0f, 1384u, CSG_EV_SUBMENU_INTERACT },
	{ 372u, 368u, "div", "csg-mi-sb-archived",  CSG_CLS_MENU_ITEM, "Archived Only", 229.0f, 283.0f, 230.0f, 27.0f, 1385u, CSG_EV_ITEM_INTERACT },
	{ 373u, 368u, "div", "csg-mi-sb-sep-1",     CSG_CLS_MENU_SEP,  NULL,            225.0f, 314.0f, 238.0f, 1.0f,  0u,    0u },
	{ 374u, 368u, "div", "csg-mi-sb-advanced",  CSG_CLS_MENU_ITEM, "Advanced",      229.0f, 320.0f, 230.0f, 27.0f, 1386u, CSG_EV_ITEM_INTERACT },

	/* 15_pinned_actions (5 nodes: 375..379) */
	{ 375u, 300u, "div", "csg-menu-pinned-actions", CSG_CLS_OVERLAY_BASE " !w-56", NULL, 200.0f, 195.0f, 224.0f, 113.0f, 1387u, CSG_MENU_EV_OPEN },
	{ 376u, 375u, "div", "csg-mi-pin-header",       CSG_CLS_MENU_HEADER, "Sort By",      205.0f, 200.0f, 214.0f, 20.0f, 0u,    0u },
	{ 377u, 375u, "div", "csg-mi-pin-last-updated", CSG_CLS_MENU_ITEM,   "Last Updated", 205.0f, 221.0f, 214.0f, 27.0f, 1387u, CSG_EV_ITEM_INTERACT },
	{ 378u, 375u, "div", "csg-mi-pin-last-prompt",  CSG_CLS_MENU_ITEM,   "Last Prompt",  205.0f, 249.0f, 214.0f, 27.0f, 1388u, CSG_EV_ITEM_INTERACT },
	{ 379u, 375u, "div", "csg-mi-pin-manual-order", CSG_CLS_MENU_ITEM,   "Manual Order", 205.0f, 276.0f, 214.0f, 27.0f, 1389u, CSG_EV_ITEM_INTERACT },

	/* 16_conversation_more (12 nodes: 380..391, exact rects from web/ui/menus/captures/16_conversation_more.json) */
	{ 380u, 300u, "div", "csg-menu-conversation-more", CSG_CLS_OVERLAY_BASE " min-w-[180px]", NULL, 220.0f, 225.0f, 180.0f, 277.0f, 1390u, CSG_MENU_EV_OPEN },
	{ 381u, 380u, "div", "csg-mi-conv-rename",      CSG_CLS_MENU_ITEM, "Rename",          225.0f, 230.0f, 170.0f, 27.0f, 1390u, CSG_EV_ITEM_INTERACT },
	{ 382u, 380u, "div", "csg-mi-conv-unpin",       CSG_CLS_MENU_ITEM, "Unpin",           225.0f, 258.0f, 170.0f, 27.0f, 1391u, CSG_EV_ITEM_INTERACT },
	{ 383u, 380u, "div", "csg-mi-conv-mark-unread", CSG_CLS_MENU_ITEM, "Mark Unread",     225.0f, 285.0f, 170.0f, 27.0f, 1392u, CSG_EV_ITEM_INTERACT },
	{ 384u, 380u, "div", "csg-mi-conv-sep-1",       CSG_CLS_MENU_SEP,  NULL,              221.0f, 317.0f, 178.0f, 1.0f,  0u,    0u },
	{ 385u, 380u, "div", "csg-mi-conv-new-tab",     CSG_CLS_MENU_ITEM, "Open in New Tab", 225.0f, 323.0f, 170.0f, 27.0f, 1393u, CSG_EV_ITEM_INTERACT },
	{ 386u, 380u, "div", "csg-mi-conv-copy",        CSG_CLS_MENU_ITEM, "Copy",            225.0f, 350.0f, 170.0f, 27.0f, 1394u, CSG_EV_SUBMENU_INTERACT },
	{ 387u, 380u, "div", "csg-mi-conv-fork",        CSG_CLS_MENU_ITEM, "Fork",            225.0f, 378.0f, 170.0f, 27.0f, 1395u, CSG_EV_SUBMENU_INTERACT },
	{ 388u, 380u, "div", "csg-mi-conv-split",       CSG_CLS_MENU_ITEM, "Split",           225.0f, 405.0f, 170.0f, 27.0f, 1396u, CSG_EV_SUBMENU_INTERACT },
	{ 389u, 380u, "div", "csg-mi-conv-sep-2",       CSG_CLS_MENU_SEP,  NULL,              221.0f, 437.0f, 178.0f, 1.0f,  0u,    0u },
	{ 390u, 380u, "div", "csg-mi-conv-archive",     CSG_CLS_MENU_ITEM, "Archive",         225.0f, 443.0f, 170.0f, 27.0f, 1397u, CSG_EV_ITEM_INTERACT },
	{ 391u, 380u, "div", "csg-mi-conv-delete",      CSG_CLS_MENU_ITEM, "Delete",          225.0f, 471.0f, 170.0f, 27.0f, 1398u, CSG_EV_ITEM_INTERACT },

	/* 36 model-selector-* UI anchors (ui-menus-0012..ui-menus-0047, 392..427, total=128 == CSG_VDOM_MAX_NODES) */
	{ 392u, 331u, "div",    "model-selector-add-custom-model",   CSG_CLS_MENU_ITEM,   "Add Custom Model",      695.0f, 820.0f, 344.0f, 24.0f, 1351u, CSG_EV_ITEM_INTERACT },
	{ 393u, 331u, "div",    "model-selector-api-key-note",       CSG_CLS_MENU_HEADER, "Bring your own API key",695.0f, 820.0f, 344.0f, 16.0f, 0u,    0u },
	{ 394u, 331u, "div",    "model-selector-custom-item",        CSG_CLS_MENU_ITEM,   "Custom Model",          695.0f, 820.0f, 344.0f, 24.0f, 1351u, CSG_EV_ITEM_INTERACT },
	{ 395u, 331u, "button", "model-selector-edit-custom-model",  "csg-menu-icon-btn", "Edit",                  1011.0f, 820.0f, 20.0f, 20.0f, 1350u, CSG_EV_ITEM_INTERACT },
	{ 396u, 331u, "div",    "model-selector-effort-group",       "flex flex-col",     NULL,                    695.0f, 720.0f, 344.0f, 24.0f, 0u,    0u },
	{ 397u, 331u, "div",    "model-selector-effort-group-row",   CSG_CLS_MENU_ITEM,   "Gemini Neon",           695.0f, 720.0f, 344.0f, 24.0f, 1351u, CSG_EV_SUBMENU_INTERACT },
	{ 398u, 331u, "div",    "model-selector-effort-header",      CSG_CLS_MENU_HEADER, "Reasoning Effort",      703.0f, 697.0f, 120.0f, 16.0f, 0u,    0u },
	{ 399u, 331u, "span",   "model-selector-effort-info",        "csg-menu-item-sub", "Medium",                820.0f, 720.0f, 48.0f,  16.0f, 0u,    0u },
	{ 400u, 331u, "div",    "model-selector-effort-option",      CSG_CLS_MENU_ITEM,   "Medium",                695.0f, 720.0f, 160.0f, 24.0f, 1351u, CSG_EV_ITEM_INTERACT },
	{ 401u, 331u, "div",    "model-selector-empty",              CSG_CLS_MENU_HEADER, "No models available",   695.0f, 720.0f, 344.0f, 24.0f, 0u,    0u },
	{ 402u, 331u, "div",    "model-selector-header",             CSG_CLS_MENU_HEADER, "Model",                 703.0f, 697.0f, 36.0f,  16.0f, 0u,    0u },
	{ 403u, 331u, "button", "model-selector-header-refresh",     "csg-menu-icon-btn", NULL,                    1011.0f, 695.0f, 20.0f, 20.0f, 1350u, CSG_EV_ITEM_INTERACT },
	{ 404u, 331u, "span",   "model-selector-icon",               "inline-flex",       NULL,                    701.0f, 724.0f, 16.0f,  16.0f, 0u,    0u },
	{ 405u, 331u, "div",    "model-selector-item",               CSG_CLS_MENU_ITEM,   "Claude Sonnet 5.5",     695.0f, 770.0f, 344.0f, 24.0f, 1353u, CSG_EV_SUBMENU_INTERACT },
	{ 406u, 331u, "div",    "model-selector-loading",            CSG_CLS_MENU_HEADER, "Loading models...",     695.0f, 708.0f, 176.0f, 140.0f,0u,    0u },
	{ 407u, 331u, "button", "model-selector-manage-api-key",     "csg-menu-icon-btn", "Manage API Key",        695.0f, 820.0f, 120.0f, 24.0f, 1350u, CSG_EV_ITEM_INTERACT },
	{ 408u, 331u, "button", "model-selector-mode-back",          "csg-menu-icon-btn", "Back",                  695.0f, 695.0f, 48.0f,  20.0f, 1350u, CSG_EV_ITEM_INTERACT },
	{ 409u, 331u, "span",   "model-selector-mode-pill",          "csg-menu-badge-pill","Standard",             760.0f, 745.0f, 64.0f,  16.0f, 0u,    0u },
	{ 410u, 331u, "div",    "model-selector-mode-row",           CSG_CLS_MENU_ITEM,   "Standard",              695.0f, 745.0f, 344.0f, 24.0f, 1352u, CSG_EV_ITEM_INTERACT },
	{ 411u, 331u, "span",   "model-selector-new-dot",            "csg-menu-badge-pill","New",                  850.0f, 724.0f, 28.0f,  15.0f, 0u,    0u },
	{ 412u, 331u, "div",    "model-selector-orchestrator",       CSG_CLS_MENU_ITEM,   "Orchestrator",          695.0f, 745.0f, 344.0f, 24.0f, 1352u, CSG_EV_SUBMENU_INTERACT },
	{ 413u, 331u, "span",   "model-selector-orchestrator-model", "csg-menu-item-sub", "Gemini Neon Medium",    780.0f, 745.0f, 140.0f, 16.0f, 0u,    0u },
	{ 414u, 331u, "div",    "model-selector-panel",              CSG_CLS_OVERLAY_BASE, NULL,                   690.0f, 716.0f, 354.0f, 196.0f,1206u, CSG_MENU_EV_OPEN },
	{ 415u, 331u, "div",    "model-selector-picker-effort-box",  "flex flex-col",     NULL,                    695.0f, 720.0f, 176.0f, 64.0f, 0u,    0u },
	{ 416u, 331u, "span",   "model-selector-picker-quota",       "csg-menu-item-sub", "Quota",                 960.0f, 861.0f, 48.0f,  16.0f, 0u,    0u },
	{ 417u, 331u, "div",    "model-selector-picker-row",         CSG_CLS_MENU_ITEM,   "Gemini Helium",         695.0f, 795.0f, 344.0f, 24.0f, 1354u, CSG_EV_SUBMENU_INTERACT },
	{ 418u, 331u, "div",    "model-selector-plan-locked-group",  "flex flex-col",     NULL,                    695.0f, 820.0f, 344.0f, 48.0f, 0u,    0u },
	{ 419u, 331u, "div",    "model-selector-plan-locked-header", CSG_CLS_MENU_HEADER, "Upgrade Plan",          695.0f, 820.0f, 344.0f, 20.0f, 0u,    0u },
	{ 420u, 331u, "div",    "model-selector-plan-locked-item",   CSG_CLS_MENU_ITEM,   "Ultra Models",          695.0f, 840.0f, 344.0f, 24.0f, 0u,    0u },
	{ 421u, 331u, "button", "model-selector-refresh",            "csg-menu-icon-btn", "Refresh",               745.0f, 792.0f, 76.0f,  24.0f, 1350u, CSG_EV_ITEM_INTERACT },
	{ 422u, 331u, "span",   "model-selector-row-label",          "truncate",          "Gemini Neon",           723.0f, 720.0f, 116.0f, 16.0f, 0u,    0u },
	{ 423u, 331u, "span",   "model-selector-row-label-text",     "truncate",          "Gemini Neon",           723.0f, 720.0f, 80.0f,  16.0f, 0u,    0u },
	{ 424u, 331u, "div",    "model-selector-scroll-container",   "csg-menu-scroll-list", NULL,                 695.0f, 720.0f, 344.0f, 130.0f,0u,    0u },
	{ 425u, 331u, "div",    "model-selector-scroll-fade",        "pointer-events-none", NULL,                  695.0f, 840.0f, 344.0f, 12.0f, 0u,    0u },
	{ 426u, 331u, "span",   "model-selector-trigger-label",      "truncate",          "Orchestrator Gemini Neon Medium", 690.0f, 916.0f, 228.0f, 28.0f, 1206u, CSG_EV_ITEM_INTERACT },
	{ 427u, 331u, "div",    "model-selector-view-usage",         CSG_CLS_MENU_ITEM,   "View Usage",            695.0f, 857.0f, 344.0f, 24.0f, 1356u, CSG_EV_SUBMENU_INTERACT },
	{ 428u, 380u, "button", "conversation-kebab",                "csg-menu-icon-btn", NULL,                    0.0f,   0.0f,   0.0f,   0.0f,  0u,    0u }
};

/* --------------------------------------------------------------------------
 * 5. Event binding table (click, input, keydown, pointerenter/hover, open)
 * -------------------------------------------------------------------------- */
static const csg_uikit_event_binding_t k_menu_events[] = {
	{ 1201u, "click|open",         "menus.workspace_picker.toggle" },
	{ 1205u, "click|open",         "menus.composer_plus.toggle" },
	{ 1206u, "click|open",         "menus.model_picker.toggle" },
	{ 1207u, "click|open",         "menus.execution_mode.toggle" },
	{ 1301u, "click|pointerenter", "menus.context.files" },
	{ 1302u, "click|pointerenter", "menus.context.folder" },
	{ 1303u, "click|pointerenter", "menus.context.mentions" },
	{ 1304u, "click|pointerenter", "menus.context.actions" },
	{ 1305u, "click|pointerenter", "menus.context.browser" },
	{ 1306u, "click|pointerenter", "menus.context.drive_login" },
	{ 1310u, "click|pointerenter", "menus.permissions.request_review" },
	{ 1311u, "click|pointerenter", "menus.permissions.auto" },
	{ 1312u, "click|pointerenter", "menus.permissions.turbo" },
	{ 1320u, "input|keydown",      "menus.workspace.search" },
	{ 1321u, "click|pointerenter", "menus.workspace.select" },
	{ 1330u, "click|pointerenter", "menus.workspace.new_project" },
	{ 1331u, "click|pointerenter", "menus.workspace.no_project" },
	{ 1340u, "click|pointerenter|open", "menus.header_more.plugins_submenu" },
	{ 1341u, "click|open",         "menus.header_more.toggle" },
	{ 1350u, "click",              "menus.model.refresh_quota" },
	{ 1351u, "click|pointerenter|open", "menus.model.select_neon" },
	{ 1352u, "click|pointerenter|open", "menus.model.select_orchestrator" },
	{ 1353u, "click|pointerenter|open", "menus.model.select_claude_55" },
	{ 1354u, "click|pointerenter|open", "menus.model.select_helium" },
	{ 1355u, "click|pointerenter|open", "menus.model.select_hydrogen" },
	{ 1356u, "click|pointerenter|open", "menus.model.view_usage" },
	{ 1360u, "click",              "menus.search.scope" },
	{ 1361u, "input|keydown",      "menus.search.query" },
	{ 1362u, "click",              "menus.search.filter" },
	{ 1363u, "click|pointerenter", "menus.search.open_conversation" },
	{ 1368u, "click",              "menus.search.show_more" },
	{ 1369u, "click|open",         "menus.search_modal.toggle" },
	{ 1370u, "click|open",         "menus.settings_modal.toggle" },
	{ 1371u, "input|keydown",      "menus.settings.search" },
	{ 1372u, "click|pointerenter", "menus.settings.select_tab" },
	{ 1381u, "click|pointerenter", "menus.settings.give_feedback" },
	{ 1382u, "click|pointerenter|open", "menus.sidebar.group_by" },
	{ 1384u, "click|pointerenter|open", "menus.sidebar.filters" },
	{ 1385u, "click|pointerenter", "menus.sidebar.archived_only_toggle" },
	{ 1386u, "click|pointerenter", "menus.sidebar.advanced" },
	{ 1387u, "click|pointerenter", "menus.pinned.sort_last_updated" },
	{ 1388u, "click|pointerenter", "menus.pinned.sort_last_prompt" },
	{ 1389u, "click|pointerenter", "menus.pinned.sort_manual_order" },
	{ 1390u, "click|pointerenter", "menus.conversation.rename" },
	{ 1391u, "click|pointerenter", "menus.conversation.unpin" },
	{ 1392u, "click|pointerenter", "menus.conversation.mark_unread" },
	{ 1393u, "click|pointerenter", "menus.conversation.open_new_tab" },
	{ 1394u, "click|pointerenter|open", "menus.conversation.copy_submenu" },
	{ 1395u, "click|pointerenter|open", "menus.conversation.fork_submenu" },
	{ 1396u, "click|pointerenter|open", "menus.conversation.split_submenu" },
	{ 1397u, "click|pointerenter", "menus.conversation.archive" },
	{ 1398u, "click|pointerenter", "menus.conversation.delete" }
};

static const csg_uikit_surface_t k_menus_surface = {
	"menus",
	k_menu_nodes,
	sizeof(k_menu_nodes) / sizeof(k_menu_nodes[0]),
	k_menu_tokens,
	sizeof(k_menu_tokens) / sizeof(k_menu_tokens[0]),
	k_menu_events,
	sizeof(k_menu_events) / sizeof(k_menu_events[0])
};

static const csg_menu_metrics_t k_menu_metrics = {
	1.0f,       /* panel_border_px */
	4.0f,       /* panel_padding_px */
	1.0f,       /* panel_gap_px */
	12.0f,      /* panel_radius_px */
	5.0f,       /* overlay_inset_px */
	7.0f,       /* item_radius_px */
	26.5625f,   /* item_row_h_px */
	46.5625f,   /* item_two_line_h_px */
	4.0f,       /* item_pad_y_px */
	8.0f,       /* item_pad_r_px */
	6.0f,       /* item_pad_l_icon_px */
	6.0f,       /* item_gap_px */
	9999.0f     /* icon_btn_radius_px */
};

static const csg_uikit_menus_desc_t k_menus_desc = {
	CSG_UIKIT_MENUS_ABI_VERSION,
	1829.0f,
	983.0f,
	&k_menus_surface,
	(uint16_t)(sizeof(k_menus) / sizeof(k_menus[0])),
	k_menus,
	&k_menu_metrics
};

const csg_uikit_surface_t *csg_uikit_menus_surface(void) {
	return &k_menus_surface;
}

const csg_uikit_menus_desc_t *csg_uikit_menus_descriptor(void) {
	return &k_menus_desc;
}

const csg_menu_def_t *csg_uikit_menu_find(const char *id) {
	if (!id) return NULL;
	for (uint16_t i = 0; i < k_menus_desc.menu_count; i++) {
		if (strcmp(k_menus_desc.menus[i].id, id) == 0) {
			return &k_menus_desc.menus[i];
		}
	}
	return NULL;
}

const csg_menu_item_t *csg_uikit_menu_item_find(const csg_menu_def_t *menu,
                                                const char *item_id) {
	if (!menu || !item_id) return NULL;
	for (uint16_t i = 0; i < menu->item_count; i++) {
		if (menu->items[i].id && strcmp(menu->items[i].id, item_id) == 0) {
			return &menu->items[i];
		}
	}
	return NULL;
}

const csg_uikit_node_t *csg_uikit_menus_node_find(uint16_t node_id) {
	for (size_t i = 0; i < k_menus_surface.node_count; i++) {
		if (k_menus_surface.nodes[i].id == node_id) {
			return &k_menus_surface.nodes[i];
		}
	}
	return NULL;
}

/* --------------------------------------------------------------------------
 * 6. Static-const submenu descriptors mirroring JS registries 1:1
 * -------------------------------------------------------------------------- */
static const csg_menu_item_desc_t k_sub_plugins[] = {
	{ "plug_manage", "Manage Plugins",     NULL, NULL, NULL, "plugins", "Manage Plugins",     "menuitem", NULL, 1570u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "plug_browse", "Browse Marketplace", NULL, NULL, NULL, "search",  "Browse Marketplace", "menuitem", NULL, 1571u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_sidebar_group[] = {
	{ "sg_status",  "Status",       NULL, NULL, NULL, NULL, "Status",       "menuitemradio", NULL, 1382u, CSG_MENU_ITEM_RADIO, 0u, 0u, 1u, 0u, 0u, 0u },
	{ "sg_project", "Project",      NULL, NULL, NULL, NULL, "Project",      "menuitemradio", NULL, 1382u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "sg_date",    "Last Updated", NULL, NULL, NULL, NULL, "Last Updated", "menuitemradio", NULL, 1382u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "sg_none",    "None",         NULL, NULL, NULL, NULL, "None",         "menuitemradio", NULL, 1382u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_sidebar_sort[] = {
	{ "ss_updated", "Last Updated", NULL, NULL, NULL, NULL, "Last Updated", "menuitemradio", NULL, 1383u, CSG_MENU_ITEM_RADIO, 0u, 0u, 1u, 0u, 0u, 0u },
	{ "ss_prompt",  "Last Prompt",  NULL, NULL, NULL, NULL, "Last Prompt",  "menuitemradio", NULL, 1383u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "ss_manual",  "Manual Order", NULL, NULL, NULL, NULL, "Manual Order", "menuitemradio", NULL, 1383u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_sidebar_filter[] = {
	{ "sf_pinned",  "Pinned Only",  NULL, NULL, NULL, NULL, "Pinned Only",  "menuitemcheckbox", NULL, 1384u, CSG_MENU_ITEM_CHECKBOX, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "sf_unread",  "Unread Only",  NULL, NULL, NULL, NULL, "Unread Only",  "menuitemcheckbox", NULL, 1384u, CSG_MENU_ITEM_CHECKBOX, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "sf_running", "Running Only", NULL, NULL, NULL, NULL, "Running Only", "menuitemcheckbox", NULL, 1384u, CSG_MENU_ITEM_CHECKBOX, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_conv_copy[] = {
	{ "ccopy_name",    "Conversation Name", NULL, NULL, NULL, NULL, "Conversation Name", "menuitem", NULL, 1475u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "ccopy_id",      "Conversation ID",   NULL, NULL, NULL, NULL, "Conversation ID",   "menuitem", NULL, 1476u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "ccopy_project", "Project Name",      NULL, NULL, NULL, NULL, "Project Name",      "menuitem", NULL, 1477u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_conv_fork[] = {
	{ "cfork_current", "Fork in Current Folder", NULL, NULL, NULL, NULL, "Fork in Current Folder", "menuitem", NULL, 1480u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_conv_split[] = {
	{ "csplit_right", "Split Right", NULL, NULL, NULL, NULL, "Split Right", "menuitem", NULL, 1485u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "csplit_down",  "Split Down",  NULL, NULL, NULL, NULL, "Split Down",  "menuitem", NULL, 1487u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_app_logo_file[] = {
	{ "app_new_conv",    "New Conversation", NULL, NULL, "Ctrl+Shift+O", NULL, "New Conversation", "menuitem", NULL, 1401u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "app_new_window",  "New Window",       NULL, NULL, "Ctrl+Shift+N", NULL, "New Window",       "menuitem", NULL, 1402u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "app_open_folder", "Open Folder...",   NULL, NULL, "Ctrl+O",       NULL, "Open Folder...",   "menuitem", NULL, 1403u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "app_settings",    "Settings",         NULL, NULL, "Ctrl+,",       NULL, "Settings",         "menuitem", NULL, 1404u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_app_logo_zoom[] = {
	{ "app_zoom_in",    "Zoom In",     NULL, NULL, "Ctrl+=", NULL, "Zoom In",     "menuitem", NULL, 1412u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "app_zoom_out",   "Zoom Out",    NULL, NULL, "Ctrl+-", NULL, "Zoom Out",    "menuitem", NULL, 1413u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "app_reset_zoom", "Actual Size", NULL, NULL, "Ctrl+0", NULL, "Actual Size", "menuitem", NULL, 1414u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_model_effort[] = {
	{ "eff_low",    "Low",    "Fast responses for simple tasks.",         NULL, NULL, NULL, "Low",    "menuitemradio", NULL, 1351u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "eff_medium", "Medium", "Balanced reasoning depth and speed.",      NULL, NULL, NULL, "Medium", "menuitemradio", NULL, 1351u, CSG_MENU_ITEM_RADIO, 0u, 0u, 1u, 0u, 0u, 0u },
	{ "eff_high",   "High",   "Deeper reasoning for complex problems.",   NULL, NULL, NULL, "High",   "menuitemradio", NULL, 1351u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "eff_max",    "Max",    "Maximum thinking budget before answering.",NULL, NULL, NULL, "Max",    "menuitemradio", NULL, 1351u, CSG_MENU_ITEM_RADIO, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_tabstrip_groups[] = {
	{ "tab_new_folder_group", "New Folder Group...", NULL, NULL, NULL, "folder_plus", "New Folder Group...", "menuitem", NULL, 1559u, CSG_MENU_ITEM_ACTION, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_prev_worktrees[] = {
	{ "wt_prev_empty", "No previous worktrees", NULL, NULL, NULL, NULL, "No previous worktrees", "presentation", NULL, 0u, CSG_MENU_ITEM_HEADER, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_wsl_distros[] = {
	{ "wsl_empty", "No WSL distributions", NULL, NULL, NULL, NULL, "No WSL distributions", "presentation", NULL, 0u, CSG_MENU_ITEM_HEADER, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_account_usage[] = {
	{ "acct_usage_loading", "Loading usage...", NULL, NULL, NULL, NULL, "Loading usage...", "presentation", NULL, 0u, CSG_MENU_ITEM_HEADER, 0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_account_mm[] = {
	{ "acct_mm_bridge",   "Multi-Monitor Bridge",   NULL, NULL, NULL, NULL, "Multi-Monitor Bridge",   "menuitemcheckbox", NULL, 1596u, CSG_MENU_ITEM_CHECKBOX, 0u, 0u, 0u, 0u, 0u, 0u },
	{ "acct_mm_settings", "Multi-Monitor Settings", NULL, NULL, NULL, NULL, "Multi-Monitor Settings", "menuitem",         NULL, 1597u, CSG_MENU_ITEM_ACTION,   0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_item_desc_t k_sub_account_tabs[] = {
	{ "acct_tabs_pinned",   "Browser Tabs (Pinned)", NULL, NULL, NULL, NULL, "Browser Tabs (Pinned)", "menuitemcheckbox", NULL, 1590u, CSG_MENU_ITEM_CHECKBOX, 0u, 0u, 1u, 0u, 0u, 0u },
	{ "acct_tabs_top",      "Tabs on Top",           NULL, NULL, NULL, NULL, "Tabs on Top",           "menuitemradio",    NULL, 1591u, CSG_MENU_ITEM_RADIO,    0u, 0u, 1u, 0u, 0u, 0u },
	{ "acct_tabs_bottom",   "Tabs on Bottom",        NULL, NULL, NULL, NULL, "Tabs on Bottom",        "menuitemradio",    NULL, 1592u, CSG_MENU_ITEM_RADIO,    0u, 0u, 0u, 0u, 0u, 0u },
	{ "acct_sidebar_left",  "Sidebar Left",          NULL, NULL, NULL, NULL, "Sidebar Left",          "menuitemradio",    NULL, 1594u, CSG_MENU_ITEM_RADIO,    0u, 0u, 1u, 0u, 0u, 0u },
	{ "acct_sidebar_right", "Sidebar Right",         NULL, NULL, NULL, NULL, "Sidebar Right",         "menuitemradio",    NULL, 1595u, CSG_MENU_ITEM_RADIO,    0u, 0u, 0u, 0u, 0u, 0u }
};

static const csg_menu_submenu_desc_t k_submenus[] = {
	{ "plugins_submenu",              "Plugins",            "header_more_menu",       "more_plugins",   180.0f,  63.0f, CSG_MENU_SIDE_RIGHT, 1u, (uint16_t)(sizeof(k_sub_plugins) / sizeof(k_sub_plugins[0])),                   k_sub_plugins },
	{ "sidebar_group_submenu",        "Group By",           "customize_sidebar",      "sb_group_by",    176.0f, 116.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_sidebar_group) / sizeof(k_sub_sidebar_group[0])),       k_sub_sidebar_group },
	{ "sidebar_sort_submenu",         "Sort By",            "customize_sidebar",      "sb_sort_by",     176.0f,  90.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_sidebar_sort) / sizeof(k_sub_sidebar_sort[0])),         k_sub_sidebar_sort },
	{ "sidebar_filter_submenu",       "Filters",            "customize_sidebar",      "sb_filters",     176.0f,  90.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_sidebar_filter) / sizeof(k_sub_sidebar_filter[0])),     k_sub_sidebar_filter },
	{ "conv_copy_submenu",            "Copy",               "conversation_more",      "conv_copy",      160.0f,  90.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_conv_copy) / sizeof(k_sub_conv_copy[0])),               k_sub_conv_copy },
	{ "conv_fork_submenu",            "Fork",               "conversation_more",      "conv_fork",      180.0f,  36.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_conv_fork) / sizeof(k_sub_conv_fork[0])),               k_sub_conv_fork },
	{ "conv_split_submenu",           "Split",              "conversation_more",      "conv_split",     160.0f,  63.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_conv_split) / sizeof(k_sub_conv_split[0])),             k_sub_conv_split },
	{ "app_logo_file_submenu",        "File",               "app_logo_menu",          "app_file",       210.0f, 120.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_app_logo_file) / sizeof(k_sub_app_logo_file[0])),       k_sub_app_logo_file },
	{ "app_logo_zoom_submenu",        "Zoom",               "app_logo_menu",          "app_zoom",       180.0f,  92.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_app_logo_zoom) / sizeof(k_sub_app_logo_zoom[0])),       k_sub_app_logo_zoom },
	{ "model_effort_submenu",         "Reasoning Effort",   "model_picker",           "model_gemini_neon", 240.0f, 196.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_model_effort) / sizeof(k_sub_model_effort[0])),       k_sub_model_effort },
	{ "tabstrip_folder_groups_submenu", "Folder Groups",    "tabstrip_context_menu",  "tab_folder_groups", 196.0f, 36.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_tabstrip_groups) / sizeof(k_sub_tabstrip_groups[0])), k_sub_tabstrip_groups },
	{ "jj_previous_worktrees_menu",   "Previous Worktrees", "jj_worktree_menu",       "wt_previous",    320.0f,  36.0f, CSG_MENU_SIDE_RIGHT, 1u, (uint16_t)(sizeof(k_sub_prev_worktrees) / sizeof(k_sub_prev_worktrees[0])),     k_sub_prev_worktrees },
	{ "wsl_distros_submenu",          "Connect to WSL",     "tray_context_menu",      "tray_wsl",       204.0f,  36.0f, CSG_MENU_SIDE_RIGHT, 1u, (uint16_t)(sizeof(k_sub_wsl_distros) / sizeof(k_sub_wsl_distros[0])),           k_sub_wsl_distros },
	{ "account_usage_submenu",        "View Usage",         "account_menu",           "acct_usage",     260.0f, 160.0f, CSG_MENU_SIDE_RIGHT, 1u, (uint16_t)(sizeof(k_sub_account_usage) / sizeof(k_sub_account_usage[0])),       k_sub_account_usage },
	{ "account_multimonitor_submenu", "Multi-Monitor",      "account_menu",           "acct_mm",        216.0f,  84.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_account_mm) / sizeof(k_sub_account_mm[0])),             k_sub_account_mm },
	{ "account_tabs_sidebar_submenu", "Tabs & Sidebar",     "account_menu",           "acct_tabs",      224.0f, 168.0f, CSG_MENU_SIDE_RIGHT, 0u, (uint16_t)(sizeof(k_sub_account_tabs) / sizeof(k_sub_account_tabs[0])),         k_sub_account_tabs }
};

uint16_t csg_uikit_menu_submenu_count(void) {
	return (uint16_t)(sizeof(k_submenus) / sizeof(k_submenus[0]));
}

const csg_menu_submenu_desc_t *csg_uikit_menu_submenu_get(uint16_t index) {
	if (index >= csg_uikit_menu_submenu_count()) return NULL;
	return &k_submenus[index];
}

const csg_menu_submenu_desc_t *csg_uikit_menu_submenu_find(const char *submenu_id) {
	if (!submenu_id) return NULL;
	for (uint16_t i = 0; i < csg_uikit_menu_submenu_count(); i++) {
		if (strcmp(k_submenus[i].id, submenu_id) == 0) {
			return &k_submenus[i];
		}
	}
	return NULL;
}

csg_menu_item_desc_t csg_uikit_menu_item_to_desc(const csg_menu_item_t *item) {
	csg_menu_item_desc_t out;
	memset(&out, 0, sizeof(out));
	if (!item) return out;
	out.id = item->id;
	out.label = item->label;
	out.description = item->sublabel;
	out.badge = item->badge;
	out.shortcut = item->shortcut;
	out.icon_id = item->icon_id;
	out.aria_label = item->aria_label;
	out.role = item->role;
	out.submenu_id = item->submenu_id;
	out.event_id = item->event_id;
	out.kind = item->kind;
	out.has_submenu = (uint8_t)((item->flags & CSG_MENU_FLAG_HAS_SUBMENU) != 0u);
	out.danger = (uint8_t)((item->flags & CSG_MENU_FLAG_DANGER) != 0u);
	out.checked = (uint8_t)((item->flags & CSG_MENU_FLAG_CHECKED) != 0u);
	out.disabled = (uint8_t)((item->flags & CSG_MENU_FLAG_DISABLED) != 0u);
	out.accent_badge = (uint8_t)((item->flags & CSG_MENU_FLAG_ACCENT_BADGE) != 0u);
	out.info_icon = (uint8_t)((item->flags & CSG_MENU_FLAG_INFO_ICON) != 0u);
	return out;
}

static float csg_menu_clampf(float v, float lo, float hi) {
	if (hi < lo) return lo;
	if (v < lo) return lo;
	if (v > hi) return hi;
	return v;
}

csg_menu_placement_t csg_uikit_menu_place_root(csg_menu_rect_t trigger,
                                               float panel_w,
                                               float panel_h,
                                               float viewport_w,
                                               float viewport_h,
                                               uint8_t preferred_side,
                                               uint8_t preferred_align,
                                               float gap_px,
                                               float margin_px) {
	csg_menu_placement_t out;
	memset(&out, 0, sizeof(out));
	float vw = viewport_w > 0.0f ? viewport_w : 1440.0f;
	float vh = viewport_h > 0.0f ? viewport_h : 900.0f;
	float margin = margin_px >= 0.0f ? margin_px : 8.0f;
	float gap = gap_px >= 0.0f ? gap_px : 4.0f;

	float max_w = vw - (margin * 2.0f);
	float max_h = vh - (margin * 2.0f);
	if (max_w < 120.0f) max_w = vw > 0.0f ? vw : 120.0f;
	if (max_h < 80.0f) max_h = vh > 0.0f ? vh : 80.0f;

	float eff_w = panel_w < max_w ? panel_w : max_w;
	float eff_h = panel_h < max_h ? panel_h : max_h;
	if (eff_w < 0.0f) eff_w = 0.0f;
	if (eff_h < 0.0f) eff_h = 0.0f;

	uint8_t side = preferred_side;
	uint8_t align = preferred_align;
	float x = trigger.x;
	float y = trigger.y + trigger.h + gap;

	if (side == CSG_MENU_SIDE_CENTER) {
		x = (vw - eff_w) * 0.5f;
		y = (vh - eff_h) * 0.5f;
	} else {
		float space_below = vh - (trigger.y + trigger.h + gap) - margin;
		float space_above = (trigger.y - gap) - margin;
		if (side == CSG_MENU_SIDE_BOTTOM) {
			if (eff_h > space_below && space_above > space_below) {
				side = CSG_MENU_SIDE_TOP;
				out.flipped_y = 1u;
			}
		} else if (side == CSG_MENU_SIDE_TOP) {
			if (eff_h > space_above && space_below > space_above) {
				side = CSG_MENU_SIDE_BOTTOM;
				out.flipped_y = 1u;
			}
		}

		if (side == CSG_MENU_SIDE_TOP) {
			y = trigger.y - eff_h - gap;
		} else {
			y = trigger.y + trigger.h + gap;
		}

		if (align == CSG_MENU_ALIGN_END) {
			x = (trigger.x + trigger.w) - eff_w;
		} else if (align == CSG_MENU_ALIGN_CENTER) {
			x = trigger.x + (trigger.w - eff_w) * 0.5f;
		} else {
			x = trigger.x;
		}

		if (x + eff_w > vw - margin && align == CSG_MENU_ALIGN_START) {
			float alt_x = (trigger.x + trigger.w) - eff_w;
			if (alt_x >= margin) {
				x = alt_x;
				align = CSG_MENU_ALIGN_END;
				out.flipped_x = 1u;
			}
		} else if (x < margin && align == CSG_MENU_ALIGN_END) {
			float alt_x = trigger.x;
			if (alt_x + eff_w <= vw - margin) {
				x = alt_x;
				align = CSG_MENU_ALIGN_START;
				out.flipped_x = 1u;
			}
		}
	}

	out.x = csg_menu_clampf(x, margin, vw - eff_w - margin);
	out.y = csg_menu_clampf(y, margin, vh - eff_h - margin);
	out.max_w = max_w;
	out.max_h = max_h;
	out.side = side;
	out.align = align;
	out.scrollable = (uint8_t)(panel_h > max_h);
	return out;
}

csg_menu_placement_t csg_uikit_menu_place_submenu(csg_menu_rect_t parent_panel,
                                                  csg_menu_rect_t trigger_row,
                                                  float sub_w,
                                                  float sub_h,
                                                  float viewport_w,
                                                  float viewport_h,
                                                  uint8_t preferred_side,
                                                  float gap_px,
                                                  float margin_px) {
	csg_menu_placement_t out;
	memset(&out, 0, sizeof(out));
	float vw = viewport_w > 0.0f ? viewport_w : 1440.0f;
	float vh = viewport_h > 0.0f ? viewport_h : 900.0f;
	float margin = margin_px >= 0.0f ? margin_px : 8.0f;
	float gap = gap_px >= 0.0f ? gap_px : 2.0f;

	float max_w = vw - (margin * 2.0f);
	float max_h = vh - (margin * 2.0f);
	if (max_w < 120.0f) max_w = vw > 0.0f ? vw : 120.0f;
	if (max_h < 80.0f) max_h = vh > 0.0f ? vh : 80.0f;

	float eff_w = sub_w < max_w ? sub_w : max_w;
	float eff_h = sub_h < max_h ? sub_h : max_h;
	if (eff_w < 0.0f) eff_w = 0.0f;
	if (eff_h < 0.0f) eff_h = 0.0f;

	uint8_t side = (preferred_side == CSG_MENU_SIDE_LEFT) ? CSG_MENU_SIDE_LEFT : CSG_MENU_SIDE_RIGHT;
	float space_right = vw - (parent_panel.x + parent_panel.w + gap) - margin;
	float space_left = (parent_panel.x - gap) - margin;

	float x = 0.0f;
	if (side == CSG_MENU_SIDE_RIGHT) {
		if (eff_w > space_right && space_left > space_right) {
			side = CSG_MENU_SIDE_LEFT;
			out.flipped_x = 1u;
		}
	} else {
		if (eff_w > space_left && space_right > space_left) {
			side = CSG_MENU_SIDE_RIGHT;
			out.flipped_x = 1u;
		}
	}

	if (side == CSG_MENU_SIDE_LEFT) {
		x = parent_panel.x - eff_w - gap;
	} else {
		x = parent_panel.x + parent_panel.w + gap;
	}

	float y = trigger_row.y - 4.0f;
	if (y + eff_h > vh - margin) {
		float flipped_y = (trigger_row.y + trigger_row.h + 4.0f) - eff_h;
		if (flipped_y >= margin) {
			y = flipped_y;
			out.flipped_y = 1u;
		} else {
			y = vh - eff_h - margin;
		}
	}

	out.x = csg_menu_clampf(x, margin, vw - eff_w - margin);
	out.y = csg_menu_clampf(y, margin, vh - eff_h - margin);
	out.max_w = max_w;
	out.max_h = max_h;
	out.side = side;
	out.align = CSG_MENU_ALIGN_START;
	out.scrollable = (uint8_t)(sub_h > max_h);
	return out;
}

int csg_uikit_menu_point_in_triangle(float px, float py,
                                     float ax, float ay,
                                     float bx, float by,
                                     float cx, float cy) {
	float d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
	float d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
	float d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
	int has_neg = (d1 < 0.0f) || (d2 < 0.0f) || (d3 < 0.0f);
	int has_pos = (d1 > 0.0f) || (d2 > 0.0f) || (d3 > 0.0f);
	return !(has_neg && has_pos);
}
