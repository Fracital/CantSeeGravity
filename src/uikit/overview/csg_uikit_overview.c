#include "uikit/overview/csg_uikit_overview.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <string.h>

/* Event mask bit positions matching csg_dom_event_type_t in src/web/csg_vdom.h */
#define OV_EV_MASK_CLICK   (1u << 1)
#define OV_EV_MASK_KEYDOWN (1u << 4)

#define OV_ROW_CLASS \
	"flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground has-[:focus-visible]:bg-secondary has-[:focus-visible]:text-foreground cursor-pointer"
#define OV_SECTION_BTN_CLASS \
	"flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5 group cursor-pointer"
#define OV_SECTION_CHEVRON_CLASS \
	"shrink-0 text-muted-foreground group-hover:text-secondary-foreground transition-[color,opacity,transform] duration-150 can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity"
#define OV_SECTION_CHEVRON_OPEN_CLASS \
	OV_SECTION_CHEVRON_CLASS " rotate-90"
#define OV_SEE_ALL_CLASS \
	"inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2"
#define OV_BADGE_CLASS \
	"text-[10px] font-medium opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity"
#define OV_LABEL_CLASS \
	"agy-hover-label text-sm opacity-50 font-medium select-none group-hover:opacity-100 transition-opacity"
#define OV_COLLAPSE_TRANSITION \
	"grid-template-rows 200ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), opacity 180ms ease"
#define OV_ITEM_BTN_CLASS \
	"flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1 min-h-[calc(1lh+0.5rem)] group relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer text-sm"
#define OV_MENU_ITEM_CLASS \
	"flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left transition-colors"
#define OV_CUST_ITEM_CLASS \
	"flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left"

#define OV_SVG_CHEVRON_PATH \
	"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"

static const char *const k_overview_testids[CSG_OVERVIEW_TESTID_COUNT] = {
	"toggle-overview-panel",
	"overview-panel-host",
	"overview-panel-host-gutter",
	"overview-panel",
	"overview-panel-settled-sentinel",
	"overview-panel-customize-trigger",
	"overview-panel-row-review",
	"overview-panel-row-review-detail",
	"overview-panel-row-review-diff-stats",
	"overview-panel-row-files",
	"overview-panel-row-terminal",
	"overview-panel-row-plugins",
	"subagent-node",
	"status-loading-spinner",
	"subagent-stop"
};

static const csg_overview_section_desc_t k_overview_sections[CSG_OVERVIEW_SECTION_COUNT] = {
	{ "review",          "Review" },
	{ "files",           "Files" },
	{ "terminal",        "Terminal" },
	{ "plugins",         "Plugins" },
	{ "subagents",       "Subagents" },
	{ "backgroundTasks", "Background Tasks" },
	{ "goals",           "Goals" },
	{ "artifacts",       "Artifacts" }
};

static const csg_overview_default_plugin_desc_t k_default_plugins[CSG_OVERVIEW_DEFAULT_PLUGIN_COUNT] = {
	{ "android-compose-preview", "Android Compose Preview", "" },
	{ "android-device-hub",      "Android Device Hub",      "" },
	{ "hotbox",                  "Hotbox",                  "Hotbox" },
	{ "swarm",                   "Swarm",                   "Swarm" }
};

/* Verbatim Material Symbols SVGs matching web/ui/terminal/overview_panel.js */
static const csg_overview_icon_desc_t k_overview_icons[CSG_OVERVIEW_ICON_COUNT] = {
	{
		CSG_OV_ICON_MORE, "more_vert", 14u, 14u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"outline-none\"><path d=\"M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_USAGE_REFRESH, "refresh", 12u, 12u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"12\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_REVIEW, "review", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0\"><path d=\"M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_FILES, "files", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0\"><path d=\"M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_TERMINAL, "terminal", 16u, 16u,
		"<svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" class=\"shrink-0\"><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z\" fill=\"currentColor\"></path><path d=\"M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z\" fill=\"currentColor\"></path><path d=\"M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z\" fill=\"currentColor\"></path></svg>"
	},
	{
		CSG_OV_ICON_PLUGINS, "plugins", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0\"><path d=\"M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_CHEVRON_RIGHT, "chevron_right", 14u, 14u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0\"><path d=\"" OV_SVG_CHEVRON_PATH "\"></path></svg>"
	},
	{
		CSG_OV_ICON_CHECK_SM, "check_sm", 14u, 14u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0\"><path d=\"M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_GOAL_RING, "progress_activity", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 animate-spin opacity-50\"><path d=\"M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_DESCRIPTION, "description", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 opacity-75\"><path d=\"M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z\"></path></svg>"
	},
	{
		CSG_OV_ICON_STOP, "stop_circle", 16u, 16u,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z\"></path></svg>"
	}
};

/* Static 53-node descriptor tree (under CSG_VDOM_MAX_NODES=128) */
static const csg_uikit_node_t k_overview_nodes[] = {
	{ CSG_OV_NODE_HOST,              0u,                          "div",    "overview-panel-host",              "relative flex h-full w-full min-h-0 min-w-0 outline-none",                                                                            NULL,                  0.0f, 0.0f, 320.0f, 0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SENTINEL_WRAP,     CSG_OV_NODE_HOST,            "div",    "",                                 "pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden",                                                                   NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SENTINEL,          CSG_OV_NODE_SENTINEL_WRAP,   "div",    "overview-panel-settled-sentinel",  "agy-layout-vars invisible h-0",                                                                                                       NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GUTTER,            CSG_OV_NODE_HOST,            "div",    "overview-panel-host-gutter",       "animate-overview-panel pointer-events-auto origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden max-h-[calc(100%-1rem)] rounded-xl border border-border bg-card z-30 shadow-md", NULL, 0.0f, 8.0f, 320.0f, 0.0f, 0u, 0u },
	{ CSG_OV_NODE_PANEL,             CSG_OV_NODE_GUTTER,          "div",    "overview-panel",                   "flex flex-auto w-full min-h-0 flex-col",                                                                                              NULL,                  0.0f, 0.0f, 320.0f, 0.0f, 0u,                       0u },
	{ CSG_OV_NODE_HEADER_WRAP,       CSG_OV_NODE_PANEL,           "div",    "",                                 "flex shrink-0 flex-col px-1 pt-1 pb-px",                                                                                              NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_HEADER_ROW,        CSG_OV_NODE_HEADER_WRAP,     "div",    "",                                 "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5", NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_OV_NODE_HEADER_TITLE,      CSG_OV_NODE_HEADER_ROW,      "span",   "",                                 "agy-hover-label text-sm opacity-50 font-medium select-none",                                                                          "Overview",            0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_HEADER_ACTIONS,    CSG_OV_NODE_HEADER_ROW,      "span",   "",                                 "ml-auto flex items-center -my-1 pointer-coarse:-my-2",                                                                                NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_CUSTOMIZE_TRIGGER, CSG_OV_NODE_HEADER_ACTIONS,  "button", "overview-panel-customize-trigger", "group flex items-center justify-center border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring text-muted-foreground hover:text-foreground disabled:pointer-events-none transition-colors cursor-pointer h-5 w-5 rounded-md hover:bg-secondary pointer-coarse:h-7 pointer-coarse:w-7 pointer-coarse:-mr-0.5", NULL, 0.0f, 0.0f, 20.0f, 20.0f, CSG_OV_EV_CUSTOMIZE_TOGGLE, OV_EV_MASK_CLICK },

	/* Embedded usage collapse */
	{ CSG_OV_NODE_USAGE_SECTION,     CSG_OV_NODE_PANEL,           "div",    "agy-sidebar-usage-section",        "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_USAGE_COLLAPSE,    CSG_OV_NODE_USAGE_SECTION,   "div",    "",                                 "agy-sidebar-usage-collapse",                                                                                                          NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_USAGE_INNER,       CSG_OV_NODE_USAGE_COLLAPSE,  "div",    "",                                 "agy-sidebar-usage-inner",                                                                                                             NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_USAGE_HEAD,        CSG_OV_NODE_USAGE_INNER,     "div",    "",                                 "agy-sidebar-usage-head",                                                                                                              NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_USAGE_TOGGLE,   OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_USAGE_TITLE,       CSG_OV_NODE_USAGE_HEAD,      "span",   "",                                 "agy-sidebar-usage-title",                                                                                                             "Usage",               0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_USAGE_REFRESH,     CSG_OV_NODE_USAGE_HEAD,      "button", "",                                 "agy-sidebar-usage-refresh",                                                                                                           NULL,                  0.0f, 0.0f, 12.0f,  12.0f, CSG_OV_EV_USAGE_REFRESH, OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_USAGE_HOST,        CSG_OV_NODE_USAGE_INNER,     "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_USAGE_LOADING,     CSG_OV_NODE_USAGE_HOST,      "div",    "",                                 "agy-menu-usage-loading",                                                                                                              "Loading usage...",    0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },

	/* Scrollable body and nav rows */
	{ CSG_OV_NODE_SCROLL_BODY,       CSG_OV_NODE_PANEL,           "div",    "",                                 "flex flex-col overflow-y-auto scrollbar-none w-full outline-none flex-grow min-h-0 divide-y divide-border empty:hidden",              NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_NAV_GROUP,         CSG_OV_NODE_SCROLL_BODY,     "div",    "",                                 "flex flex-col gap-px px-1 pb-1 empty:hidden",                                                                                         NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_REVIEW,        CSG_OV_NODE_NAV_GROUP,       "button", "overview-panel-row-review",        OV_ROW_CLASS,                                                                                                                          NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_NAV_REVIEW,     OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_ROW_REVIEW_LABEL,  CSG_OV_NODE_ROW_REVIEW,      "span",   "",                                 "agy-hover-label min-w-0 flex-1 truncate",                                                                                             "Review",              0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_REVIEW_DETAIL, CSG_OV_NODE_ROW_REVIEW,      "span",   "overview-panel-row-review-detail", "empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground",                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_REVIEW_STATS,  CSG_OV_NODE_ROW_REVIEW_DETAIL, "span", "overview-panel-row-review-diff-stats", "inline-flex items-center gap-1 tabular-nums whitespace-nowrap text-sm",                                                           NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_FILES,         CSG_OV_NODE_NAV_GROUP,       "button", "overview-panel-row-files",         OV_ROW_CLASS,                                                                                                                          NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_NAV_FILES,      OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_ROW_FILES_LABEL,   CSG_OV_NODE_ROW_FILES,       "span",   "",                                 "agy-hover-label min-w-0 flex-1 truncate",                                                                                             "Files",               0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_TERM,          CSG_OV_NODE_NAV_GROUP,       "button", "overview-panel-row-terminal",      OV_ROW_CLASS,                                                                                                                          NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_NAV_TERMINAL,   OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_ROW_TERM_LABEL,    CSG_OV_NODE_ROW_TERM,        "span",   "",                                 "agy-hover-label min-w-0 flex-1 truncate",                                                                                             "Terminal",            0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_PLUGINS,       CSG_OV_NODE_NAV_GROUP,       "button", "overview-panel-row-plugins",       OV_ROW_CLASS,                                                                                                                          NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_NAV_PLUGINS,    OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_ROW_PLUGINS_LABEL, CSG_OV_NODE_ROW_PLUGINS,     "span",   "",                                 "agy-hover-label min-w-0 flex-1 truncate",                                                                                             "Plugins",             0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ROW_PLUGINS_CHEV,  CSG_OV_NODE_ROW_PLUGINS,     "div",    "",                                 "ml-auto flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-150",                           NULL,                  0.0f, 0.0f, 14.0f,  14.0f, 0u,                      0u },

	/* Subagents section */
	{ CSG_OV_NODE_SUB_SECTION,       CSG_OV_NODE_SCROLL_BODY,     "div",    "",                                 "p-1",                                                                                                                                 NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_TOGGLE,        CSG_OV_NODE_SUB_SECTION,     "button", "",                                 OV_SECTION_BTN_CLASS,                                                                                                                  NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_SUB_TOGGLE,     OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_SUB_LABEL,         CSG_OV_NODE_SUB_TOGGLE,      "span",   "",                                 OV_LABEL_CLASS,                                                                                                                        "Subagents",           0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_COUNT,         CSG_OV_NODE_SUB_TOGGLE,      "span",   "",                                 OV_BADGE_CLASS,                                                                                                                        "0",                   0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_COLLAPSE,      CSG_OV_NODE_SUB_SECTION,     "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_COLLAPSE_IN,   CSG_OV_NODE_SUB_COLLAPSE,    "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_LIST,          CSG_OV_NODE_SUB_COLLAPSE_IN, "div",    "",                                 "flex flex-col gap-px",                                                                                                                NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_SUB_EMPTY,         CSG_OV_NODE_SUB_LIST,        "div",    "",                                 "text-muted-foreground text-sm px-2",                                                                                                  "No active subagents", 0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },

	/* Background Tasks section */
	{ CSG_OV_NODE_TASK_SECTION,      CSG_OV_NODE_SCROLL_BODY,     "div",    "",                                 "p-1",                                                                                                                                 NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_TASK_TOGGLE,       CSG_OV_NODE_TASK_SECTION,    "button", "",                                 OV_SECTION_BTN_CLASS,                                                                                                                  NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_TASK_TOGGLE,    OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_TASK_LABEL,        CSG_OV_NODE_TASK_TOGGLE,     "span",   "",                                 OV_LABEL_CLASS,                                                                                                                        "Background Tasks",    0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_TASK_COUNT,        CSG_OV_NODE_TASK_TOGGLE,     "span",   "",                                 OV_BADGE_CLASS,                                                                                                                        "0",                   0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_TASK_COLLAPSE,     CSG_OV_NODE_TASK_SECTION,    "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_TASK_COLLAPSE_IN,  CSG_OV_NODE_TASK_COLLAPSE,   "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_TASK_LIST,         CSG_OV_NODE_TASK_COLLAPSE_IN,"div",    "",                                 "flex flex-col gap-px",                                                                                                                NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },

	/* Goals section */
	{ CSG_OV_NODE_GOAL_SECTION,      CSG_OV_NODE_SCROLL_BODY,     "div",    "",                                 "p-1",                                                                                                                                 NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_TOGGLE,       CSG_OV_NODE_GOAL_SECTION,    "button", "",                                 OV_SECTION_BTN_CLASS,                                                                                                                  NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_GOAL_TOGGLE,    OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_GOAL_LABEL,        CSG_OV_NODE_GOAL_TOGGLE,     "span",   "",                                 OV_LABEL_CLASS,                                                                                                                        "Goals",               0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_COUNT,        CSG_OV_NODE_GOAL_TOGGLE,     "span",   "",                                 OV_BADGE_CLASS,                                                                                                                        "0",                   0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_COLLAPSE,     CSG_OV_NODE_GOAL_SECTION,    "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_COLLAPSE_IN,  CSG_OV_NODE_GOAL_COLLAPSE,   "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_BODY,         CSG_OV_NODE_GOAL_COLLAPSE_IN,"div",    "overview-goals-body",              "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_GOAL_LIST,         CSG_OV_NODE_GOAL_BODY,       "div",    "",                                 "flex flex-col gap-px",                                                                                                                NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },

	/* Artifacts section */
	{ CSG_OV_NODE_ART_SECTION,       CSG_OV_NODE_SCROLL_BODY,     "div",    "",                                 "p-1",                                                                                                                                 NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ART_TOGGLE,        CSG_OV_NODE_ART_SECTION,     "button", "",                                 OV_SECTION_BTN_CLASS,                                                                                                                  NULL,                  0.0f, 0.0f, 0.0f,   0.0f, CSG_OV_EV_ART_TOGGLE,     OV_EV_MASK_CLICK },
	{ CSG_OV_NODE_ART_LABEL,         CSG_OV_NODE_ART_TOGGLE,      "span",   "",                                 OV_LABEL_CLASS,                                                                                                                        "Artifacts",           0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ART_COUNT,         CSG_OV_NODE_ART_TOGGLE,      "span",   "",                                 OV_BADGE_CLASS,                                                                                                                        "0",                   0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ART_COLLAPSE,      CSG_OV_NODE_ART_SECTION,     "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ART_COLLAPSE_IN,   CSG_OV_NODE_ART_COLLAPSE,    "div",    "",                                 "",                                                                                                                                    NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u },
	{ CSG_OV_NODE_ART_LIST,          CSG_OV_NODE_ART_COLLAPSE_IN, "div",    "",                                 "flex flex-col gap-px",                                                                                                                NULL,                  0.0f, 0.0f, 0.0f,   0.0f, 0u,                       0u }
};

static const csg_uikit_token_t k_overview_tokens[] = {
	{ "--card",                   "#131317" },
	{ "--border",                 "rgb(255 255 255 / 0.08)" },
	{ "--foreground",             "#ffffff" },
	{ "--secondary",              "rgb(255 255 255 / 0.06)" },
	{ "--secondary-foreground",   "rgb(255 255 255 / 0.72)" },
	{ "--muted-foreground",       "rgb(255 255 255 / 0.50)" },
	{ "--ease-expo-out",          "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--settled-content-width",  "320px" },
	{ "--usage-danger",           "#de5555" },
	{ "--usage-warning",          "#f3c949" },
	{ "--usage-ok",               "#7aae66" },
	{ "--gemini-stop-1",          CSG_OVERVIEW_GEMINI_STOP_1 },
	{ "--gemini-stop-2",          CSG_OVERVIEW_GEMINI_STOP_2 },
	{ "--gemini-stop-3",          CSG_OVERVIEW_GEMINI_STOP_3 },
	{ "--gemini-stop-4",          CSG_OVERVIEW_GEMINI_STOP_4 },
	{ "--gemini-stop-5",          CSG_OVERVIEW_GEMINI_STOP_5 },
	{ "--gemini-stop-6",          CSG_OVERVIEW_GEMINI_STOP_6 }
};

static const csg_uikit_event_binding_t k_overview_events[] = {
	{ CSG_OV_EV_CUSTOMIZE_TOGGLE, "click", "overview.customize_toggle" },
	{ CSG_OV_EV_SECTION_TOGGLE,   "click", "overview.section_toggle" },
	{ CSG_OV_EV_USAGE_TOGGLE,     "click", "overview.usage_toggle" },
	{ CSG_OV_EV_USAGE_REFRESH,    "click", "overview.usage_refresh" },
	{ CSG_OV_EV_NAV_REVIEW,       "click", "overview.nav_review" },
	{ CSG_OV_EV_NAV_FILES,        "click", "overview.nav_files" },
	{ CSG_OV_EV_NAV_TERMINAL,     "click", "overview.nav_terminal" },
	{ CSG_OV_EV_NAV_PLUGINS,      "click", "overview.nav_plugins" },
	{ CSG_OV_EV_PLUGIN_SELECT,    "click", "overview.plugin_select" },
	{ CSG_OV_EV_PLUGINS_MANAGE,   "click", "overview.plugins_manage" },
	{ CSG_OV_EV_SUB_TOGGLE,       "click", "overview.subagents_toggle" },
	{ CSG_OV_EV_SUB_SEE_ALL,      "click", "overview.subagents_see_all" },
	{ CSG_OV_EV_SUB_INSPECT,      "click", "overview.subagent_inspect" },
	{ CSG_OV_EV_SUB_STOP,         "click", "overview.subagent_stop" },
	{ CSG_OV_EV_TASK_TOGGLE,      "click", "overview.tasks_toggle" },
	{ CSG_OV_EV_TASK_SEE_ALL,     "click", "overview.tasks_see_all" },
	{ CSG_OV_EV_TASK_CLICK,       "click", "overview.task_click" },
	{ CSG_OV_EV_TASK_CANCEL,      "click", "overview.task_cancel" },
	{ CSG_OV_EV_GOAL_TOGGLE,      "click", "overview.goals_toggle" },
	{ CSG_OV_EV_GOAL_SEE_ALL,     "click", "overview.goals_see_all" },
	{ CSG_OV_EV_GOAL_CLICK,       "click", "overview.goal_click" },
	{ CSG_OV_EV_ART_TOGGLE,       "click", "overview.artifacts_toggle" },
	{ CSG_OV_EV_ART_SEE_ALL,      "click", "overview.artifacts_see_all" },
	{ CSG_OV_EV_ART_CLICK,        "click", "overview.artifact_click" }
};

static const csg_uikit_surface_t k_overview_surface = {
	"overview",
	k_overview_nodes,
	sizeof(k_overview_nodes) / sizeof(k_overview_nodes[0]),
	k_overview_tokens,
	sizeof(k_overview_tokens) / sizeof(k_overview_tokens[0]),
	k_overview_events,
	sizeof(k_overview_events) / sizeof(k_overview_events[0])
};

const csg_uikit_surface_t *csg_uikit_overview_surface(void) {
	return &k_overview_surface;
}

const csg_uikit_node_t *csg_uikit_overview_find_node(uint16_t id) {
	size_t n = sizeof(k_overview_nodes) / sizeof(k_overview_nodes[0]);
	for (size_t i = 0u; i < n; i++) {
		if (k_overview_nodes[i].id == id) {
			return &k_overview_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_overview_find_token(const char *css_var) {
	size_t n = sizeof(k_overview_tokens) / sizeof(k_overview_tokens[0]);
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0u; i < n; i++) {
		if (strcmp(k_overview_tokens[i].css_var, css_var) == 0) {
			return k_overview_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_overview_find_event(uint16_t event_id) {
	size_t n = sizeof(k_overview_events) / sizeof(k_overview_events[0]);
	for (size_t i = 0u; i < n; i++) {
		if (k_overview_events[i].event_id == event_id) {
			return &k_overview_events[i];
		}
	}
	return NULL;
}

const csg_overview_icon_desc_t *csg_uikit_overview_icon_by_id(csg_overview_icon_id_t id) {
	if ((unsigned)id >= CSG_OVERVIEW_ICON_COUNT) {
		return NULL;
	}
	return &k_overview_icons[(unsigned)id];
}

const csg_overview_section_desc_t *csg_uikit_overview_sections(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_OVERVIEW_SECTION_COUNT;
	}
	return k_overview_sections;
}

const csg_overview_default_plugin_desc_t *csg_uikit_overview_default_plugins(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_OVERVIEW_DEFAULT_PLUGIN_COUNT;
	}
	return k_default_plugins;
}

const char *csg_uikit_overview_testid(size_t index) {
	if (index >= CSG_OVERVIEW_TESTID_COUNT) {
		return NULL;
	}
	return k_overview_testids[index];
}

size_t csg_uikit_overview_testid_count(void) {
	return CSG_OVERVIEW_TESTID_COUNT;
}

static bool ov_is_lower_eq(const char *a, const char *b) {
	size_t i = 0u;
	if (!a || !b) {
		return false;
	}
	while (a[i] != '\0' && b[i] != '\0') {
		unsigned char ca = (unsigned char)a[i];
		unsigned char cb = (unsigned char)b[i];
		if (ca >= 'A' && ca <= 'Z') ca = (unsigned char)(ca + ('a' - 'A'));
		if (cb >= 'A' && cb <= 'Z') cb = (unsigned char)(cb + ('a' - 'A'));
		if (ca != cb) {
			return false;
		}
		i++;
	}
	return a[i] == b[i];
}

static bool ov_contains_ci(const char *haystack, const char *needle) {
	size_t nlen = 0u;
	if (!haystack || !needle) {
		return false;
	}
	nlen = strlen(needle);
	if (nlen == 0u) {
		return true;
	}
	for (size_t i = 0u; haystack[i] != '\0'; i++) {
		size_t j = 0u;
		while (j < nlen && haystack[i + j] != '\0') {
			unsigned char ch = (unsigned char)haystack[i + j];
			unsigned char cn = (unsigned char)needle[j];
			if (ch >= 'A' && ch <= 'Z') ch = (unsigned char)(ch + ('a' - 'A'));
			if (cn >= 'A' && cn <= 'Z') cn = (unsigned char)(cn + ('a' - 'A'));
			if (ch != cn) {
				break;
			}
			j++;
		}
		if (j == nlen) {
			return true;
		}
	}
	return false;
}

void csg_overview_state_init(csg_overview_state_t *st) {
	if (!st) {
		return;
	}
	memset(st, 0, sizeof(*st));
	st->open = true;
	st->usage_open = false;
	st->customize_open = false;
	st->plugins_open = false;
	st->visible_sections.review = true;
	st->visible_sections.files = true;
	st->visible_sections.terminal = true;
	st->visible_sections.plugins = true;
	st->visible_sections.subagents = true;
	st->visible_sections.background_tasks = true;
	st->visible_sections.goals = true;
	st->visible_sections.artifacts = true;
	st->expanded.subagents = true;
	st->expanded.background_tasks = true;
	st->expanded.goals = true;
	st->expanded.artifacts = true;
}

bool csg_overview_is_safe_artifact_path(const char *path) {
	const char *start = NULL;
	const char *end = NULL;
	const char *p = NULL;
	if (!path) {
		return false;
	}
	start = path;
	while (*start == ' ' || *start == '\t' || *start == '\r' || *start == '\n') {
		start++;
	}
	if (*start == '\0') {
		return false;
	}
	end = start + strlen(start);
	while (end > start && (end[-1] == ' ' || end[-1] == '\t' || end[-1] == '\r' || end[-1] == '\n')) {
		end--;
	}
	for (p = start; p < end; p++) {
		unsigned char c = (unsigned char)*p;
		if (c < 0x20u) {
			return false;
		}
		if (p[0] == '.' && (p + 1 < end) && p[1] == '.') {
			bool left_ok = (p == start) || (p[-1] == '/') || (p[-1] == '\\');
			bool right_ok = (p + 2 == end) || (p[2] == '/') || (p[2] == '\\');
			if (left_ok && right_ok) {
				return false;
			}
		}
	}
	return true;
}

static bool ov_is_subagent_running(const csg_overview_subagent_t *a) {
	if (!a) {
		return false;
	}
	return a->running || ov_is_lower_eq(a->state, "running") || ov_is_lower_eq(a->state, "working");
}

static bool ov_is_subagent_waiting(const csg_overview_subagent_t *a) {
	if (!a) {
		return false;
	}
	return ov_is_lower_eq(a->state, "waiting");
}

static bool ov_is_task_running(const csg_overview_task_t *t) {
	if (!t) {
		return false;
	}
	return t->running || ov_is_lower_eq(t->status, "running");
}

size_t csg_overview_format_status_summary(const csg_overview_state_t *st,
                                          char *out, size_t out_cap) {
	size_t running_subs = 0u;
	size_t waiting_subs = 0u;
	size_t active_goals = 0u;
	size_t running_tasks = 0u;
	size_t pos = 0u;
	int n = 0;

	if (!out || out_cap == 0u) {
		return 0u;
	}
	out[0] = '\0';
	if (!st) {
		return 0u;
	}

	if (st->running_subagents_count > 0u) {
		running_subs = st->running_subagents_count;
	} else {
		for (size_t i = 0u; i < st->subagent_count && i < CSG_OVERVIEW_MAX_SUBAGENTS; i++) {
			if (ov_is_subagent_running(&st->subagents[i])) {
				running_subs++;
			}
		}
	}

	if (st->waiting_subagents_count > 0u) {
		waiting_subs = st->waiting_subagents_count;
	} else {
		for (size_t i = 0u; i < st->subagent_count && i < CSG_OVERVIEW_MAX_SUBAGENTS; i++) {
			if (ov_is_subagent_waiting(&st->subagents[i])) {
				waiting_subs++;
			}
		}
	}

	if (st->active_goals_count > 0u) {
		active_goals = st->active_goals_count;
	} else {
		for (size_t i = 0u; i < st->goal_count && i < CSG_OVERVIEW_MAX_GOALS; i++) {
			if (st->goals[i].active) {
				active_goals++;
			}
		}
	}

	if (st->running_tasks_count > 0u) {
		running_tasks = st->running_tasks_count;
	} else {
		for (size_t i = 0u; i < st->task_count && i < CSG_OVERVIEW_MAX_TASKS; i++) {
			if (ov_is_task_running(&st->tasks[i])) {
				running_tasks++;
			}
		}
	}

	if (running_subs > 0u) {
		n = snprintf(out + pos, out_cap - pos, "%lu subagent%s running",
		             (unsigned long)running_subs, running_subs == 1u ? "" : "s");
		if (n > 0 && (size_t)n < out_cap - pos) pos += (size_t)n;
	} else if (waiting_subs > 0u) {
		n = snprintf(out + pos, out_cap - pos, "Waiting on %lu subagent%s",
		             (unsigned long)waiting_subs, waiting_subs == 1u ? "" : "s");
		if (n > 0 && (size_t)n < out_cap - pos) pos += (size_t)n;
	}

	if (active_goals > 0u && pos + 2u < out_cap) {
		if (pos > 0u) {
			out[pos++] = ',';
			out[pos++] = ' ';
			out[pos] = '\0';
		}
		n = snprintf(out + pos, out_cap - pos, "%lu active goal%s",
		             (unsigned long)active_goals, active_goals == 1u ? "" : "s");
		if (n > 0 && (size_t)n < out_cap - pos) pos += (size_t)n;
	}

	if (running_tasks > 0u && pos == 0u) {
		n = snprintf(out + pos, out_cap - pos, "%lu background task%s running",
		             (unsigned long)running_tasks, running_tasks == 1u ? "" : "s");
		if (n > 0 && (size_t)n < out_cap - pos) pos += (size_t)n;
	}

	return pos;
}

/* --- Zero-malloc binary VDOM patch emitter --- */

typedef struct ov_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_dyn_id;
	bool     overflow;
} ov_writer_t;

static bool ov_put_u8(ov_writer_t *w, uint8_t b) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = b;
	return true;
}

static bool ov_put_u16(ov_writer_t *w, uint16_t x) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool ov_put_bytes(ov_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) {
		memcpy(w->buf + w->len, src, n);
	}
	w->len += (uint32_t)n;
	return true;
}

static uint16_t ov_alloc_id(ov_writer_t *w) {
	uint16_t id = w->next_dyn_id++;
	if (id == 0u) {
		w->overflow = true;
	}
	return id;
}

static void ov_elem(ov_writer_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = strlen(tag);
	if (tlen > 255u) tlen = 255u;
	if (!ov_put_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM)) return;
	ov_put_u16(w, id);
	ov_put_u16(w, parent_id);
	ov_put_u8(w, (uint8_t)tlen);
	ov_put_bytes(w, tag, tlen);
}

static void ov_attr(ov_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = strlen(key);
	size_t vlen = val ? strlen(val) : 0u;
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!ov_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	ov_put_u16(w, id);
	ov_put_u8(w, (uint8_t)klen);
	ov_put_bytes(w, key, klen);
	ov_put_u16(w, (uint16_t)vlen);
	ov_put_bytes(w, val ? val : "", vlen);
}

static void ov_style(ov_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = strlen(prop);
	size_t vlen = val ? strlen(val) : 0u;
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	if (!ov_put_u8(w, (uint8_t)CSG_PATCH_SET_STYLE)) return;
	ov_put_u16(w, id);
	ov_put_u8(w, (uint8_t)plen);
	ov_put_bytes(w, prop, plen);
	ov_put_u8(w, (uint8_t)vlen);
	ov_put_bytes(w, val ? val : "", vlen);
}

static void ov_text(ov_writer_t *w, uint16_t id, const char *text) {
	size_t len = text ? strlen(text) : 0u;
	if (len > 65535u) len = 65535u;
	if (!ov_put_u8(w, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	ov_put_u16(w, id);
	ov_put_u16(w, (uint16_t)len);
	ov_put_bytes(w, text ? text : "", len);
}

static void ov_svg(ov_writer_t *w, uint16_t id, const char *markup) {
	size_t len = markup ? strlen(markup) : 0u;
	if (len > 65535u) len = 65535u;
	if (!ov_put_u8(w, (uint8_t)CSG_PATCH_SET_SVG)) return;
	ov_put_u16(w, id);
	ov_put_u16(w, (uint16_t)len);
	ov_put_bytes(w, markup ? markup : "", len);
}

static void ov_emit_icon(ov_writer_t *w, uint16_t parent_id, csg_overview_icon_id_t icon_id) {
	const csg_overview_icon_desc_t *ic = csg_uikit_overview_icon_by_id(icon_id);
	uint16_t sid = 0u;
	if (!ic) {
		return;
	}
	sid = ov_alloc_id(w);
	ov_elem(w, sid, parent_id, "svg");
	ov_svg(w, sid, ic->svg_markup);
}

static void ov_emit_section_chevron(ov_writer_t *w, uint16_t parent_id, bool expanded) {
	static const char k_chev_closed[] =
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"" OV_SECTION_CHEVRON_CLASS "\"><path d=\"" OV_SVG_CHEVRON_PATH "\"></path></svg>";
	static const char k_chev_open[] =
		"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"" OV_SECTION_CHEVRON_OPEN_CLASS "\"><path d=\"" OV_SVG_CHEVRON_PATH "\"></path></svg>";
	uint16_t sid = ov_alloc_id(w);
	ov_elem(w, sid, parent_id, "svg");
	ov_svg(w, sid, expanded ? k_chev_open : k_chev_closed);
}

static void ov_emit_collapsible_start(ov_writer_t *w, uint16_t outer_id, uint16_t inner_id,
                                      uint16_t parent_id, const char *key, bool expanded) {
	ov_elem(w, outer_id, parent_id, "div");
	ov_attr(w, outer_id, "data-overview-collapse", key);
	ov_attr(w, outer_id, "data-expanded", expanded ? "true" : "false");
	ov_attr(w, outer_id, "aria-hidden", expanded ? "false" : "true");
	ov_style(w, outer_id, "display", "grid");
	ov_style(w, outer_id, "grid-template-rows", expanded ? "1fr" : "0fr");
	ov_style(w, outer_id, "opacity", expanded ? "1" : "0");
	ov_style(w, outer_id, "transition", OV_COLLAPSE_TRANSITION);
	ov_style(w, outer_id, "overflow", "hidden");

	ov_elem(w, inner_id, outer_id, "div");
	ov_style(w, inner_id, "min-height", "0");
	ov_style(w, inner_id, "overflow", "hidden");
}

static void ov_emit_count_badge(ov_writer_t *w, uint16_t id, uint16_t parent_id,
                                const char *data_attr, size_t count) {
	char num[24];
	snprintf(num, sizeof(num), "%lu", (unsigned long)count);
	ov_elem(w, id, parent_id, "span");
	ov_attr(w, id, "class", OV_BADGE_CLASS);
	ov_attr(w, id, data_attr, "");
	ov_text(w, id, num);
}

static void ov_emit_subagent_row(ov_writer_t *w, uint16_t parent_id,
                                 const csg_overview_subagent_t *a) {
	uint16_t row = ov_alloc_id(w);
	uint16_t icon_wrap = ov_alloc_id(w);
	uint16_t label = ov_alloc_id(w);
	bool running = ov_is_subagent_running(a);
	bool waiting = !running && ov_is_subagent_waiting(a);
	const char *id = a->id[0] ? a->id : "subagent";
	const char *title = a->title[0] ? a->title : id;

	ov_elem(w, row, parent_id, "div");
	ov_attr(w, row, "data-testid", "subagent-node");
	ov_attr(w, row, "data-cascade-id", id);
	ov_attr(w, row, "role", "button");
	ov_attr(w, row, "tabindex", "0");
	ov_attr(w, row, "class", OV_ITEM_BTN_CLASS);

	ov_elem(w, icon_wrap, row, "span");
	ov_attr(w, icon_wrap, "class", "inline-flex items-center justify-center shrink-0 w-4 h-4");
	if (running) {
		ov_attr(w, icon_wrap, "data-testid", "status-loading-spinner");
		ov_emit_icon(w, icon_wrap, CSG_OV_ICON_GOAL_RING);
	} else if (waiting) {
		uint16_t grid = ov_alloc_id(w);
		ov_elem(w, grid, icon_wrap, "span");
		ov_attr(w, grid, "data-agent-state-grid", "idle");
		ov_attr(w, grid, "class", "grid grid-cols-2 gap-0.5 w-2.5 h-2.5");
		for (int d = 0; d < 4; d++) {
			uint16_t dot = ov_alloc_id(w);
			ov_elem(w, dot, grid, "span");
			ov_attr(w, dot, "class", "w-1 h-1 rounded-full bg-muted-foreground/60");
		}
	} else {
		ov_emit_icon(w, icon_wrap, CSG_OV_ICON_CHECK_SM);
	}

	ov_elem(w, label, row, "span");
	ov_attr(w, label, "class", "agy-hover-label min-w-0 flex-1 truncate");
	ov_text(w, label, title);

	if (running) {
		uint16_t stop_btn = ov_alloc_id(w);
		ov_elem(w, stop_btn, row, "button");
		ov_attr(w, stop_btn, "type", "button");
		ov_attr(w, stop_btn, "data-testid", "subagent-stop");
		ov_attr(w, stop_btn, "data-subagent-id", id);
		ov_attr(w, stop_btn, "aria-label", "Stop subagent");
		ov_attr(w, stop_btn, "class", "inline-flex items-center justify-center w-5 h-5 rounded-md text-muted-foreground hover:text-foreground hover:bg-border bg-transparent border-0 cursor-pointer shrink-0");
		ov_emit_icon(w, stop_btn, CSG_OV_ICON_STOP);
	}
}

static void ov_emit_task_row(ov_writer_t *w, uint16_t parent_id,
                             const csg_overview_task_t *t) {
	uint16_t row = ov_alloc_id(w);
	uint16_t label = ov_alloc_id(w);
	bool running = ov_is_task_running(t);
	const char *id = t->id[0] ? t->id : "task";
	const char *kind = t->kind[0] ? t->kind : "command";
	const char *lbl = t->label[0] ? t->label : id;

	ov_elem(w, row, parent_id, "div");
	ov_attr(w, row, "data-testid", "background-task-row");
	ov_attr(w, row, "data-task-id", id);
	ov_attr(w, row, "data-task-kind", kind);
	ov_attr(w, row, "role", "button");
	ov_attr(w, row, "tabindex", "0");
	ov_attr(w, row, "class", OV_ITEM_BTN_CLASS);

	ov_emit_icon(w, row, CSG_OV_ICON_TERMINAL);

	ov_elem(w, label, row, "span");
	ov_attr(w, label, "class", "agy-hover-label min-w-0 flex-1 truncate");
	ov_text(w, label, lbl);

	if (t->has_remaining_sec) {
		uint16_t rem = ov_alloc_id(w);
		char rbuf[32];
		snprintf(rbuf, sizeof(rbuf), "%lus left", (unsigned long)t->remaining_sec);
		ov_elem(w, rem, row, "span");
		ov_attr(w, rem, "data-testid", "task-deadline-remaining");
		ov_attr(w, rem, "class", "text-xs text-muted-foreground tabular-nums shrink-0");
		ov_text(w, rem, rbuf);
	} else if (t->cron_label[0]) {
		uint16_t cr = ov_alloc_id(w);
		ov_elem(w, cr, row, "span");
		ov_attr(w, cr, "class", "text-xs text-muted-foreground tabular-nums shrink-0");
		ov_text(w, cr, t->cron_label);
	}

	if (running) {
		uint16_t cancel = ov_alloc_id(w);
		ov_elem(w, cancel, row, "button");
		ov_attr(w, cancel, "type", "button");
		ov_attr(w, cancel, "data-task-cancel-id", id);
		ov_attr(w, cancel, "aria-label", "Cancel task");
		ov_attr(w, cancel, "class", "inline-flex items-center justify-center w-5 h-5 rounded-md text-muted-foreground hover:text-foreground hover:bg-border bg-transparent border-0 cursor-pointer shrink-0");
		ov_emit_icon(w, cancel, CSG_OV_ICON_STOP);
	}
}

static void ov_emit_goal_row(ov_writer_t *w, uint16_t parent_id,
                             const csg_overview_goal_t *g) {
	uint16_t btn = ov_alloc_id(w);
	uint16_t txt = ov_alloc_id(w);
	const char *id = g->id[0] ? g->id : "goal";
	const char *label = g->text[0] ? g->text : id;

	ov_elem(w, btn, parent_id, "button");
	ov_attr(w, btn, "type", "button");
	ov_attr(w, btn, "data-testid", "accumulated-item-all_goals");
	ov_attr(w, btn, "data-goal-id", id);
	ov_attr(w, btn, "class", OV_ITEM_BTN_CLASS);
	ov_emit_icon(w, btn, g->active ? CSG_OV_ICON_GOAL_RING : CSG_OV_ICON_CHECK_SM);

	ov_elem(w, txt, btn, "span");
	ov_attr(w, txt, "class", "agy-hover-label min-w-0 flex-1 truncate");
	ov_text(w, txt, label);
}

static void ov_emit_artifact_row(ov_writer_t *w, uint16_t parent_id,
                                 const csg_overview_artifact_t *art) {
	uint16_t btn = ov_alloc_id(w);
	uint16_t txt = ov_alloc_id(w);
	const char *id = art->id[0] ? art->id : (art->uri[0] ? art->uri : "artifact");
	const char *title = art->title[0] ? art->title : id;

	ov_elem(w, btn, parent_id, "button");
	ov_attr(w, btn, "type", "button");
	ov_attr(w, btn, "data-testid", "artifact-row");
	ov_attr(w, btn, "data-artifact-id", id);
	ov_attr(w, btn, "data-artifact-uri", art->uri);
	ov_attr(w, btn, "data-artifact-title", title);
	ov_attr(w, btn, "class", OV_ITEM_BTN_CLASS);
	ov_emit_icon(w, btn, CSG_OV_ICON_DESCRIPTION);

	ov_elem(w, txt, btn, "span");
	ov_attr(w, txt, "class", "agy-hover-label min-w-0 flex-1 truncate");
	ov_text(w, txt, title);
}

static bool ov_section_visible(const csg_overview_section_prefs_t *sec, const char *key) {
	if (strcmp(key, "review") == 0) return sec->review;
	if (strcmp(key, "files") == 0) return sec->files;
	if (strcmp(key, "terminal") == 0) return sec->terminal;
	if (strcmp(key, "plugins") == 0) return sec->plugins;
	if (strcmp(key, "subagents") == 0) return sec->subagents;
	if (strcmp(key, "backgroundTasks") == 0) return sec->background_tasks;
	if (strcmp(key, "goals") == 0) return sec->goals;
	if (strcmp(key, "artifacts") == 0) return sec->artifacts;
	return false;
}

static void ov_emit_see_all(ov_writer_t *w, uint16_t parent_id,
                            const char *data_attr, bool show_all) {
	uint16_t btn = ov_alloc_id(w);
	ov_elem(w, btn, parent_id, "button");
	ov_attr(w, btn, "type", "button");
	ov_attr(w, btn, data_attr, "true");
	ov_attr(w, btn, "aria-expanded", show_all ? "true" : "false");
	ov_attr(w, btn, "class", OV_SEE_ALL_CLASS);
	ov_text(w, btn, show_all ? "Show less" : "See all");
}

uint32_t csg_overview_emit_patch(const csg_overview_state_t *st,
                                 uint8_t *out_buf, uint32_t out_cap) {
	ov_writer_t w;
	size_t sub_count = 0u;
	size_t sub_total = 0u;
	size_t task_count = 0u;
	size_t task_total = 0u;
	size_t goal_count = 0u;
	size_t goal_total = 0u;
	size_t art_count = 0u;
	size_t art_total = 0u;

	if (!st || !out_buf || out_cap == 0u) {
		return 0u;
	}

	w.buf = out_buf;
	w.cap = out_cap;
	w.len = 0u;
	w.next_dyn_id = 5400u;
	w.overflow = false;

	if (!ov_put_u8(&w, (uint8_t)CSG_PATCH_CLEAR_ROOT)) {
		return 0u;
	}

	/* Root host + settled sentinel */
	ov_elem(&w, CSG_OV_NODE_HOST, 0u, "div");
	ov_attr(&w, CSG_OV_NODE_HOST, "data-testid", "overview-panel-host");
	ov_attr(&w, CSG_OV_NODE_HOST, "tabindex", "-1");
	ov_attr(&w, CSG_OV_NODE_HOST, "class", "relative flex h-full w-full min-h-0 min-w-0 outline-none");

	ov_elem(&w, CSG_OV_NODE_SENTINEL_WRAP, CSG_OV_NODE_HOST, "div");
	ov_attr(&w, CSG_OV_NODE_SENTINEL_WRAP, "aria-hidden", "true");
	ov_attr(&w, CSG_OV_NODE_SENTINEL_WRAP, "class", "pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden");

	ov_elem(&w, CSG_OV_NODE_SENTINEL, CSG_OV_NODE_SENTINEL_WRAP, "div");
	ov_attr(&w, CSG_OV_NODE_SENTINEL, "data-testid", "overview-panel-settled-sentinel");
	ov_attr(&w, CSG_OV_NODE_SENTINEL, "class", "agy-layout-vars invisible h-0");
	ov_style(&w, CSG_OV_NODE_SENTINEL, "width", "var(--settled-content-width)");

	/* Floating gutter region */
	ov_elem(&w, CSG_OV_NODE_GUTTER, CSG_OV_NODE_HOST, "div");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "data-testid", "overview-panel-host-gutter");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "role", "region");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "aria-label", "Overview");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "data-open", st->open ? "true" : "false");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "aria-hidden", st->open ? "false" : "true");
	ov_attr(&w, CSG_OV_NODE_GUTTER, "class",
		st->open
			? "animate-overview-panel pointer-events-auto origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden max-h-[calc(100%-1rem)] rounded-xl border border-border bg-card z-30 shadow-md"
			: "animate-overview-panel pointer-events-none origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden max-h-[calc(100%-1rem)] rounded-xl border border-border bg-card z-30 shadow-md");
	ov_style(&w, CSG_OV_NODE_GUTTER, "width", "320px");
	ov_style(&w, CSG_OV_NODE_GUTTER, "max-width", "calc(100% - 16px)");
	ov_style(&w, CSG_OV_NODE_GUTTER, "opacity", st->open ? "1" : "0");
	ov_style(&w, CSG_OV_NODE_GUTTER, "visibility", st->open ? "visible" : "hidden");
	ov_style(&w, CSG_OV_NODE_GUTTER, "pointer-events", st->open ? "auto" : "none");
	ov_style(&w, CSG_OV_NODE_GUTTER, "transform", st->open ? "translateY(0) scale(1)" : "translateY(-8px) scale(0.95)");

	/* Panel shell + header */
	ov_elem(&w, CSG_OV_NODE_PANEL, CSG_OV_NODE_GUTTER, "div");
	ov_attr(&w, CSG_OV_NODE_PANEL, "data-testid", "overview-panel");
	ov_attr(&w, CSG_OV_NODE_PANEL, "data-layout", "single");
	ov_attr(&w, CSG_OV_NODE_PANEL, "class", "flex flex-auto w-full min-h-0 flex-col");

	ov_elem(&w, CSG_OV_NODE_HEADER_WRAP, CSG_OV_NODE_PANEL, "div");
	ov_attr(&w, CSG_OV_NODE_HEADER_WRAP, "class", "flex shrink-0 flex-col px-1 pt-1 pb-px");
	ov_elem(&w, CSG_OV_NODE_HEADER_ROW, CSG_OV_NODE_HEADER_WRAP, "div");
	ov_attr(&w, CSG_OV_NODE_HEADER_ROW, "class", "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5");
	ov_elem(&w, CSG_OV_NODE_HEADER_TITLE, CSG_OV_NODE_HEADER_ROW, "span");
	ov_attr(&w, CSG_OV_NODE_HEADER_TITLE, "class", "agy-hover-label text-sm opacity-50 font-medium select-none");
	ov_text(&w, CSG_OV_NODE_HEADER_TITLE, "Overview");
	ov_elem(&w, CSG_OV_NODE_HEADER_ACTIONS, CSG_OV_NODE_HEADER_ROW, "span");
	ov_attr(&w, CSG_OV_NODE_HEADER_ACTIONS, "class", "ml-auto flex items-center -my-1 pointer-coarse:-my-2");
	ov_elem(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, CSG_OV_NODE_HEADER_ACTIONS, "button");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "type", "button");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "aria-label", "Customize Sections");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "title", "Customize Sections");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "data-testid", "overview-panel-customize-trigger");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "class", "group flex items-center justify-center border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring text-muted-foreground hover:text-foreground disabled:pointer-events-none transition-colors cursor-pointer h-5 w-5 rounded-md hover:bg-secondary pointer-coarse:h-7 pointer-coarse:w-7 pointer-coarse:-mr-0.5");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "tabindex", "0");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "aria-haspopup", "menu");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "data-no-drag", "");
	ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, "aria-expanded", st->customize_open ? "true" : "false");
	ov_emit_icon(&w, CSG_OV_NODE_CUSTOMIZE_TRIGGER, CSG_OV_ICON_MORE);

	/* Optional Customize Sections popover */
	if (st->customize_open) {
		ov_elem(&w, CSG_OV_NODE_CUSTOMIZE_MENU, CSG_OV_NODE_PANEL, "div");
		ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "role", "menu");
		ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "data-overview-customize-menu", "true");
		ov_attr(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "class", "agy-overlay surface-glass rounded-[10px] p-1 gap-px border border-border shadow-md flex flex-col min-w-[180px]");
		ov_style(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "position", "absolute");
		ov_style(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "top", "36px");
		ov_style(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "right", "8px");
		ov_style(&w, CSG_OV_NODE_CUSTOMIZE_MENU, "z-index", "40");
		for (size_t i = 0u; i < CSG_OVERVIEW_SECTION_COUNT; i++) {
			bool checked = ov_section_visible(&st->visible_sections, k_overview_sections[i].key);
			uint16_t item_btn = ov_alloc_id(&w);
			uint16_t item_lbl = ov_alloc_id(&w);
			uint16_t item_chk = ov_alloc_id(&w);
			ov_elem(&w, item_btn, CSG_OV_NODE_CUSTOMIZE_MENU, "button");
			ov_attr(&w, item_btn, "type", "button");
			ov_attr(&w, item_btn, "role", "menuitemcheckbox");
			ov_attr(&w, item_btn, "aria-checked", checked ? "true" : "false");
			ov_attr(&w, item_btn, "data-overview-section-toggle", k_overview_sections[i].key);
			ov_attr(&w, item_btn, "class", OV_CUST_ITEM_CLASS);
			ov_elem(&w, item_lbl, item_btn, "span");
			ov_text(&w, item_lbl, k_overview_sections[i].label);
			ov_elem(&w, item_chk, item_btn, "span");
			ov_attr(&w, item_chk, "class", "inline-flex items-center justify-center w-4 h-4 text-foreground");
			if (checked) {
				ov_emit_icon(&w, item_chk, CSG_OV_ICON_CHECK_SM);
			}
		}
	}

	/* Embedded Usage collapse */
	ov_elem(&w, CSG_OV_NODE_USAGE_SECTION, CSG_OV_NODE_PANEL, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_SECTION, "id", "agy-sidebar-usage-section");
	ov_attr(&w, CSG_OV_NODE_USAGE_SECTION, "data-agy-own", "1");
	ov_attr(&w, CSG_OV_NODE_USAGE_SECTION, "data-open", st->usage_open ? "true" : "false");

	ov_elem(&w, CSG_OV_NODE_USAGE_COLLAPSE, CSG_OV_NODE_USAGE_SECTION, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_COLLAPSE, "class", "agy-sidebar-usage-collapse");
	ov_elem(&w, CSG_OV_NODE_USAGE_INNER, CSG_OV_NODE_USAGE_COLLAPSE, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_INNER, "class", "agy-sidebar-usage-inner");
	ov_elem(&w, CSG_OV_NODE_USAGE_HEAD, CSG_OV_NODE_USAGE_INNER, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_HEAD, "class", "agy-sidebar-usage-head");
	ov_elem(&w, CSG_OV_NODE_USAGE_TITLE, CSG_OV_NODE_USAGE_HEAD, "span");
	ov_attr(&w, CSG_OV_NODE_USAGE_TITLE, "class", "agy-sidebar-usage-title");
	ov_text(&w, CSG_OV_NODE_USAGE_TITLE, "Usage");
	ov_elem(&w, CSG_OV_NODE_USAGE_REFRESH, CSG_OV_NODE_USAGE_HEAD, "button");
	ov_attr(&w, CSG_OV_NODE_USAGE_REFRESH, "type", "button");
	ov_attr(&w, CSG_OV_NODE_USAGE_REFRESH, "class", "agy-sidebar-usage-refresh");
	ov_attr(&w, CSG_OV_NODE_USAGE_REFRESH, "data-usage-refresh", "true");
	ov_attr(&w, CSG_OV_NODE_USAGE_REFRESH, "title", "Refresh usage");
	ov_attr(&w, CSG_OV_NODE_USAGE_REFRESH, "aria-label", "Refresh usage");
	ov_emit_icon(&w, CSG_OV_NODE_USAGE_REFRESH, CSG_OV_ICON_USAGE_REFRESH);
	ov_elem(&w, CSG_OV_NODE_USAGE_HOST, CSG_OV_NODE_USAGE_INNER, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_HOST, "data-agy-usage-host", "right-sidebar");
	ov_elem(&w, CSG_OV_NODE_USAGE_LOADING, CSG_OV_NODE_USAGE_HOST, "div");
	ov_attr(&w, CSG_OV_NODE_USAGE_LOADING, "class", "agy-menu-usage-loading");
	ov_text(&w, CSG_OV_NODE_USAGE_LOADING, "Loading usage...");

	/* Scrollable body */
	ov_elem(&w, CSG_OV_NODE_SCROLL_BODY, CSG_OV_NODE_PANEL, "div");
	ov_attr(&w, CSG_OV_NODE_SCROLL_BODY, "tabindex", "-1");
	ov_attr(&w, CSG_OV_NODE_SCROLL_BODY, "class", "flex flex-col overflow-y-auto scrollbar-none w-full outline-none flex-grow min-h-0 divide-y divide-border empty:hidden");
	ov_style(&w, CSG_OV_NODE_SCROLL_BODY, "scrollbar-width", "none");

	/* Nav rows group */
	ov_elem(&w, CSG_OV_NODE_NAV_GROUP, CSG_OV_NODE_SCROLL_BODY, "div");
	ov_attr(&w, CSG_OV_NODE_NAV_GROUP, "class", "flex flex-col gap-px px-1 pb-1 empty:hidden");

	if (st->visible_sections.review) {
		ov_elem(&w, CSG_OV_NODE_ROW_REVIEW, CSG_OV_NODE_NAV_GROUP, "button");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW, "data-testid", "overview-panel-row-review");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW, "data-overview-nav", "Review");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW, "class", OV_ROW_CLASS);
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW, "type", "button");
		ov_emit_icon(&w, CSG_OV_NODE_ROW_REVIEW, CSG_OV_ICON_REVIEW);
		ov_elem(&w, CSG_OV_NODE_ROW_REVIEW_LABEL, CSG_OV_NODE_ROW_REVIEW, "span");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW_LABEL, "class", "agy-hover-label min-w-0 flex-1 truncate");
		ov_text(&w, CSG_OV_NODE_ROW_REVIEW_LABEL, "Review");
		ov_elem(&w, CSG_OV_NODE_ROW_REVIEW_DETAIL, CSG_OV_NODE_ROW_REVIEW, "span");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW_DETAIL, "data-testid", "overview-panel-row-review-detail");
		ov_attr(&w, CSG_OV_NODE_ROW_REVIEW_DETAIL, "class", "empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground");
		if (st->review.present) {
			uint16_t add_el = ov_alloc_id(&w);
			uint16_t del_el = ov_alloc_id(&w);
			char abuf[24];
			char dbuf[24];
			snprintf(abuf, sizeof(abuf), "+%lu", (unsigned long)st->review.additions);
			snprintf(dbuf, sizeof(dbuf), "-%lu", (unsigned long)st->review.deletions);
			ov_elem(&w, CSG_OV_NODE_ROW_REVIEW_STATS, CSG_OV_NODE_ROW_REVIEW_DETAIL, "span");
			ov_attr(&w, CSG_OV_NODE_ROW_REVIEW_STATS, "data-testid", "overview-panel-row-review-diff-stats");
			ov_attr(&w, CSG_OV_NODE_ROW_REVIEW_STATS, "class", "inline-flex items-center gap-1 tabular-nums whitespace-nowrap text-sm");
			ov_elem(&w, add_el, CSG_OV_NODE_ROW_REVIEW_STATS, "span");
			ov_attr(&w, add_el, "class", "text-green-500");
			ov_text(&w, add_el, abuf);
			ov_elem(&w, del_el, CSG_OV_NODE_ROW_REVIEW_STATS, "span");
			ov_attr(&w, del_el, "class", "text-red-500");
			ov_text(&w, del_el, dbuf);
		} else if (st->review_detail[0]) {
			ov_text(&w, CSG_OV_NODE_ROW_REVIEW_DETAIL, st->review_detail);
		}
	}

	if (st->visible_sections.files) {
		ov_elem(&w, CSG_OV_NODE_ROW_FILES, CSG_OV_NODE_NAV_GROUP, "button");
		ov_attr(&w, CSG_OV_NODE_ROW_FILES, "data-testid", "overview-panel-row-files");
		ov_attr(&w, CSG_OV_NODE_ROW_FILES, "data-overview-nav", "Files");
		ov_attr(&w, CSG_OV_NODE_ROW_FILES, "class", OV_ROW_CLASS);
		ov_attr(&w, CSG_OV_NODE_ROW_FILES, "type", "button");
		ov_emit_icon(&w, CSG_OV_NODE_ROW_FILES, CSG_OV_ICON_FILES);
		ov_elem(&w, CSG_OV_NODE_ROW_FILES_LABEL, CSG_OV_NODE_ROW_FILES, "span");
		ov_attr(&w, CSG_OV_NODE_ROW_FILES_LABEL, "class", "agy-hover-label min-w-0 flex-1 truncate");
		ov_text(&w, CSG_OV_NODE_ROW_FILES_LABEL, "Files");
	}

	if (st->visible_sections.terminal) {
		ov_elem(&w, CSG_OV_NODE_ROW_TERM, CSG_OV_NODE_NAV_GROUP, "button");
		ov_attr(&w, CSG_OV_NODE_ROW_TERM, "data-testid", "overview-panel-row-terminal");
		ov_attr(&w, CSG_OV_NODE_ROW_TERM, "data-overview-nav", "Terminal");
		ov_attr(&w, CSG_OV_NODE_ROW_TERM, "class", OV_ROW_CLASS);
		ov_attr(&w, CSG_OV_NODE_ROW_TERM, "type", "button");
		ov_emit_icon(&w, CSG_OV_NODE_ROW_TERM, CSG_OV_ICON_TERMINAL);
		ov_elem(&w, CSG_OV_NODE_ROW_TERM_LABEL, CSG_OV_NODE_ROW_TERM, "span");
		ov_attr(&w, CSG_OV_NODE_ROW_TERM_LABEL, "class", "agy-hover-label min-w-0 flex-1 truncate");
		ov_text(&w, CSG_OV_NODE_ROW_TERM_LABEL, "Terminal");
	}

	if (st->visible_sections.plugins) {
		ov_elem(&w, CSG_OV_NODE_ROW_PLUGINS, CSG_OV_NODE_NAV_GROUP, "button");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "type", "button");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "tabindex", "0");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "aria-haspopup", "menu");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "data-no-drag", "");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "data-testid", "overview-panel-row-plugins");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "data-overview-nav", "Plugins");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "class", OV_ROW_CLASS);
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS, "aria-expanded", st->plugins_open ? "true" : "false");
		ov_emit_icon(&w, CSG_OV_NODE_ROW_PLUGINS, CSG_OV_ICON_PLUGINS);
		ov_elem(&w, CSG_OV_NODE_ROW_PLUGINS_LABEL, CSG_OV_NODE_ROW_PLUGINS, "span");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS_LABEL, "class", "agy-hover-label min-w-0 flex-1 truncate");
		ov_text(&w, CSG_OV_NODE_ROW_PLUGINS_LABEL, "Plugins");
		ov_elem(&w, CSG_OV_NODE_ROW_PLUGINS_CHEV, CSG_OV_NODE_ROW_PLUGINS, "div");
		ov_attr(&w, CSG_OV_NODE_ROW_PLUGINS_CHEV, "class",
			st->plugins_open
				? "ml-auto flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-150 rotate-90"
				: "ml-auto flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-150");
		ov_style(&w, CSG_OV_NODE_ROW_PLUGINS_CHEV, "width", "14px");
		ov_style(&w, CSG_OV_NODE_ROW_PLUGINS_CHEV, "height", "14px");
		ov_emit_icon(&w, CSG_OV_NODE_ROW_PLUGINS_CHEV, CSG_OV_ICON_CHEVRON_RIGHT);
	}

	/* Subagents section */
	sub_count = st->subagent_count < CSG_OVERVIEW_MAX_SUBAGENTS ? st->subagent_count : CSG_OVERVIEW_MAX_SUBAGENTS;
	sub_total = st->subagents_total > sub_count ? st->subagents_total : sub_count;
	if (st->visible_sections.subagents) {
		size_t emitted = 0u;
		ov_elem(&w, CSG_OV_NODE_SUB_SECTION, CSG_OV_NODE_SCROLL_BODY, "div");
		ov_attr(&w, CSG_OV_NODE_SUB_SECTION, "class", "p-1");
		ov_attr(&w, CSG_OV_NODE_SUB_SECTION, "data-overview-subagents-section", "true");
		ov_elem(&w, CSG_OV_NODE_SUB_TOGGLE, CSG_OV_NODE_SUB_SECTION, "button");
		ov_attr(&w, CSG_OV_NODE_SUB_TOGGLE, "type", "button");
		ov_attr(&w, CSG_OV_NODE_SUB_TOGGLE, "data-overview-subagents-toggle", "true");
		ov_attr(&w, CSG_OV_NODE_SUB_TOGGLE, "aria-expanded", st->expanded.subagents ? "true" : "false");
		ov_attr(&w, CSG_OV_NODE_SUB_TOGGLE, "class", OV_SECTION_BTN_CLASS);
		ov_elem(&w, CSG_OV_NODE_SUB_LABEL, CSG_OV_NODE_SUB_TOGGLE, "span");
		ov_attr(&w, CSG_OV_NODE_SUB_LABEL, "class", OV_LABEL_CLASS);
		ov_text(&w, CSG_OV_NODE_SUB_LABEL, "Subagents");
		ov_emit_count_badge(&w, CSG_OV_NODE_SUB_COUNT, CSG_OV_NODE_SUB_TOGGLE, "data-overview-subagents-count", sub_total);
		ov_emit_section_chevron(&w, CSG_OV_NODE_SUB_TOGGLE, st->expanded.subagents);

		ov_emit_collapsible_start(&w, CSG_OV_NODE_SUB_COLLAPSE, CSG_OV_NODE_SUB_COLLAPSE_IN,
		                          CSG_OV_NODE_SUB_SECTION, "subagents", st->expanded.subagents);
		ov_elem(&w, CSG_OV_NODE_SUB_LIST, CSG_OV_NODE_SUB_COLLAPSE_IN, "div");
		ov_attr(&w, CSG_OV_NODE_SUB_LIST, "class", "flex flex-col gap-px");
		ov_attr(&w, CSG_OV_NODE_SUB_LIST, "data-overview-subagents", "true");
		for (size_t i = 0u; i < sub_count; i++) {
			const csg_overview_subagent_t *a = &st->subagents[i];
			bool active = ov_is_subagent_running(a) || ov_is_subagent_waiting(a);
			bool is_self = ov_contains_ci(a->title, "(self)");
			if (st->show_all_subagents || (active && !is_self && emitted < 6u)) {
				ov_emit_subagent_row(&w, CSG_OV_NODE_SUB_LIST, a);
				emitted++;
			}
		}
		if (emitted == 0u) {
			ov_elem(&w, CSG_OV_NODE_SUB_EMPTY, CSG_OV_NODE_SUB_LIST, "div");
			ov_attr(&w, CSG_OV_NODE_SUB_EMPTY, "class", "text-muted-foreground text-sm px-2");
			ov_text(&w, CSG_OV_NODE_SUB_EMPTY, "No active subagents");
		}
		if (sub_count > emitted || sub_total > emitted) {
			ov_emit_see_all(&w, CSG_OV_NODE_SUB_COLLAPSE_IN, "data-overview-see-all", st->show_all_subagents);
		}
	}

	/* Background Tasks section */
	task_count = st->task_count < CSG_OVERVIEW_MAX_TASKS ? st->task_count : CSG_OVERVIEW_MAX_TASKS;
	task_total = st->tasks_total > task_count ? st->tasks_total : task_count;
	if (st->visible_sections.background_tasks) {
		size_t emitted = 0u;
		bool any_running = false;
		for (size_t i = 0u; i < task_count; i++) {
			if (ov_is_task_running(&st->tasks[i])) {
				any_running = true;
				break;
			}
		}
		ov_elem(&w, CSG_OV_NODE_TASK_SECTION, CSG_OV_NODE_SCROLL_BODY, "div");
		ov_attr(&w, CSG_OV_NODE_TASK_SECTION, "class", "p-1");
		ov_attr(&w, CSG_OV_NODE_TASK_SECTION, "data-overview-tasks-section", "true");
		ov_elem(&w, CSG_OV_NODE_TASK_TOGGLE, CSG_OV_NODE_TASK_SECTION, "button");
		ov_attr(&w, CSG_OV_NODE_TASK_TOGGLE, "type", "button");
		ov_attr(&w, CSG_OV_NODE_TASK_TOGGLE, "data-overview-tasks-toggle", "true");
		ov_attr(&w, CSG_OV_NODE_TASK_TOGGLE, "aria-expanded", st->expanded.background_tasks ? "true" : "false");
		ov_attr(&w, CSG_OV_NODE_TASK_TOGGLE, "class", OV_SECTION_BTN_CLASS);
		ov_elem(&w, CSG_OV_NODE_TASK_LABEL, CSG_OV_NODE_TASK_TOGGLE, "span");
		ov_attr(&w, CSG_OV_NODE_TASK_LABEL, "class", OV_LABEL_CLASS);
		ov_text(&w, CSG_OV_NODE_TASK_LABEL, "Background Tasks");
		ov_emit_count_badge(&w, CSG_OV_NODE_TASK_COUNT, CSG_OV_NODE_TASK_TOGGLE, "data-overview-tasks-count", task_total);
		ov_emit_section_chevron(&w, CSG_OV_NODE_TASK_TOGGLE, st->expanded.background_tasks);

		ov_emit_collapsible_start(&w, CSG_OV_NODE_TASK_COLLAPSE, CSG_OV_NODE_TASK_COLLAPSE_IN,
		                          CSG_OV_NODE_TASK_SECTION, "backgroundTasks", st->expanded.background_tasks);
		ov_elem(&w, CSG_OV_NODE_TASK_LIST, CSG_OV_NODE_TASK_COLLAPSE_IN, "div");
		ov_attr(&w, CSG_OV_NODE_TASK_LIST, "class", "flex flex-col gap-px");
		ov_attr(&w, CSG_OV_NODE_TASK_LIST, "data-overview-tasks-list", "true");
		for (size_t i = 0u; i < task_count; i++) {
			bool take = false;
			if (st->show_all_tasks) {
				take = true;
			} else if (any_running) {
				take = ov_is_task_running(&st->tasks[i]) && emitted < 3u;
			} else {
				take = emitted < 2u;
			}
			if (take) {
				ov_emit_task_row(&w, CSG_OV_NODE_TASK_LIST, &st->tasks[i]);
				emitted++;
			}
		}
		if (task_count > emitted || task_total > emitted) {
			ov_emit_see_all(&w, CSG_OV_NODE_TASK_COLLAPSE_IN, "data-overview-tasks-see-all", st->show_all_tasks);
		}
	}

	/* Goals section (conditional on non-empty goals or count > 0) */
	goal_count = st->goal_count < CSG_OVERVIEW_MAX_GOALS ? st->goal_count : CSG_OVERVIEW_MAX_GOALS;
	goal_total = st->goals_total > goal_count ? st->goals_total : goal_count;
	if (st->visible_sections.goals && (goal_count > 0u || goal_total > 0u)) {
		size_t limit = st->show_all_goals ? goal_count : (goal_count > 0u ? 1u : 0u);
		size_t emitted = 0u;
		ov_elem(&w, CSG_OV_NODE_GOAL_SECTION, CSG_OV_NODE_SCROLL_BODY, "div");
		ov_attr(&w, CSG_OV_NODE_GOAL_SECTION, "class", "p-1");
		ov_attr(&w, CSG_OV_NODE_GOAL_SECTION, "data-overview-goals-section", "true");
		ov_elem(&w, CSG_OV_NODE_GOAL_TOGGLE, CSG_OV_NODE_GOAL_SECTION, "button");
		ov_attr(&w, CSG_OV_NODE_GOAL_TOGGLE, "type", "button");
		ov_attr(&w, CSG_OV_NODE_GOAL_TOGGLE, "data-overview-goals-toggle", "true");
		ov_attr(&w, CSG_OV_NODE_GOAL_TOGGLE, "aria-expanded", st->expanded.goals ? "true" : "false");
		ov_attr(&w, CSG_OV_NODE_GOAL_TOGGLE, "class", OV_SECTION_BTN_CLASS);
		ov_elem(&w, CSG_OV_NODE_GOAL_LABEL, CSG_OV_NODE_GOAL_TOGGLE, "span");
		ov_attr(&w, CSG_OV_NODE_GOAL_LABEL, "class", OV_LABEL_CLASS);
		ov_text(&w, CSG_OV_NODE_GOAL_LABEL, "Goals");
		ov_emit_count_badge(&w, CSG_OV_NODE_GOAL_COUNT, CSG_OV_NODE_GOAL_TOGGLE, "data-overview-goals-count", goal_total);
		ov_emit_section_chevron(&w, CSG_OV_NODE_GOAL_TOGGLE, st->expanded.goals);

		ov_emit_collapsible_start(&w, CSG_OV_NODE_GOAL_COLLAPSE, CSG_OV_NODE_GOAL_COLLAPSE_IN,
		                          CSG_OV_NODE_GOAL_SECTION, "goals", st->expanded.goals);
		ov_elem(&w, CSG_OV_NODE_GOAL_BODY, CSG_OV_NODE_GOAL_COLLAPSE_IN, "div");
		ov_attr(&w, CSG_OV_NODE_GOAL_BODY, "data-testid", "overview-goals-body");
		ov_elem(&w, CSG_OV_NODE_GOAL_LIST, CSG_OV_NODE_GOAL_BODY, "div");
		ov_attr(&w, CSG_OV_NODE_GOAL_LIST, "class", "flex flex-col gap-px");
		ov_attr(&w, CSG_OV_NODE_GOAL_LIST, "data-overview-goals-list", "true");
		for (size_t i = 0u; i < goal_count && emitted < limit; i++) {
			if (st->goals[i].active) {
				ov_emit_goal_row(&w, CSG_OV_NODE_GOAL_LIST, &st->goals[i]);
				emitted++;
			}
		}
		for (size_t i = 0u; i < goal_count && emitted < limit; i++) {
			if (!st->goals[i].active) {
				ov_emit_goal_row(&w, CSG_OV_NODE_GOAL_LIST, &st->goals[i]);
				emitted++;
			}
		}
		if (goal_count > 1u || goal_total > emitted) {
			ov_emit_see_all(&w, CSG_OV_NODE_GOAL_BODY, "data-overview-goals-see-all", st->show_all_goals);
		}
	}

	/* Artifacts section (conditional on non-empty artifacts or count > 0) */
	art_count = st->artifact_count < CSG_OVERVIEW_MAX_ARTIFACTS ? st->artifact_count : CSG_OVERVIEW_MAX_ARTIFACTS;
	art_total = st->artifacts_total > art_count ? st->artifacts_total : art_count;
	if (st->visible_sections.artifacts && (art_count > 0u || art_total > 0u)) {
		size_t limit = st->show_all_artifacts ? art_count : (art_count < 5u ? art_count : 5u);
		ov_elem(&w, CSG_OV_NODE_ART_SECTION, CSG_OV_NODE_SCROLL_BODY, "div");
		ov_attr(&w, CSG_OV_NODE_ART_SECTION, "class", "p-1");
		ov_attr(&w, CSG_OV_NODE_ART_SECTION, "data-overview-artifacts-section", "true");
		ov_elem(&w, CSG_OV_NODE_ART_TOGGLE, CSG_OV_NODE_ART_SECTION, "button");
		ov_attr(&w, CSG_OV_NODE_ART_TOGGLE, "type", "button");
		ov_attr(&w, CSG_OV_NODE_ART_TOGGLE, "data-overview-artifacts-toggle", "true");
		ov_attr(&w, CSG_OV_NODE_ART_TOGGLE, "aria-expanded", st->expanded.artifacts ? "true" : "false");
		ov_attr(&w, CSG_OV_NODE_ART_TOGGLE, "class", OV_SECTION_BTN_CLASS);
		ov_elem(&w, CSG_OV_NODE_ART_LABEL, CSG_OV_NODE_ART_TOGGLE, "span");
		ov_attr(&w, CSG_OV_NODE_ART_LABEL, "class", OV_LABEL_CLASS);
		ov_text(&w, CSG_OV_NODE_ART_LABEL, "Artifacts");
		ov_emit_count_badge(&w, CSG_OV_NODE_ART_COUNT, CSG_OV_NODE_ART_TOGGLE, "data-overview-artifacts-count", art_total);
		ov_emit_section_chevron(&w, CSG_OV_NODE_ART_TOGGLE, st->expanded.artifacts);

		ov_emit_collapsible_start(&w, CSG_OV_NODE_ART_COLLAPSE, CSG_OV_NODE_ART_COLLAPSE_IN,
		                          CSG_OV_NODE_ART_SECTION, "artifacts", st->expanded.artifacts);
		ov_elem(&w, CSG_OV_NODE_ART_LIST, CSG_OV_NODE_ART_COLLAPSE_IN, "div");
		ov_attr(&w, CSG_OV_NODE_ART_LIST, "class", "flex flex-col gap-px");
		ov_attr(&w, CSG_OV_NODE_ART_LIST, "data-overview-artifacts-list", "true");
		for (size_t i = 0u; i < limit; i++) {
			ov_emit_artifact_row(&w, CSG_OV_NODE_ART_LIST, &st->artifacts[i]);
		}
		if (art_count > 5u || art_total > limit) {
			ov_emit_see_all(&w, CSG_OV_NODE_ART_COLLAPSE_IN, "data-overview-artifacts-see-all", st->show_all_artifacts);
		}
	}

	/* Optional Plugins submenu */
	if (st->plugins_open) {
		size_t pcount = st->plugin_count < CSG_OVERVIEW_MAX_PLUGINS ? st->plugin_count : CSG_OVERVIEW_MAX_PLUGINS;
		ov_elem(&w, CSG_OV_NODE_PLUGINS_MENU, CSG_OV_NODE_HOST, "div");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MENU, "role", "menu");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MENU, "aria-label", "Plugins");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MENU, "data-overview-plugins-menu", "true");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MENU, "class", "agy-overlay surface-glass rounded-[10px] p-1 gap-px border border-border bg-card shadow-lg flex flex-col min-w-[216px] pointer-events-auto");
		ov_style(&w, CSG_OV_NODE_PLUGINS_MENU, "position", "absolute");
		ov_style(&w, CSG_OV_NODE_PLUGINS_MENU, "top", "144px");
		ov_style(&w, CSG_OV_NODE_PLUGINS_MENU, "right", "336px");
		ov_style(&w, CSG_OV_NODE_PLUGINS_MENU, "z-index", "60");

		for (size_t i = 0u; i < CSG_OVERVIEW_DEFAULT_PLUGIN_COUNT; i++) {
			const csg_overview_default_plugin_desc_t *dp = &k_default_plugins[i];
			uint16_t btn = ov_alloc_id(&w);
			uint16_t span = ov_alloc_id(&w);
			ov_elem(&w, btn, CSG_OV_NODE_PLUGINS_MENU, "button");
			ov_attr(&w, btn, "type", "button");
			ov_attr(&w, btn, "role", "menuitem");
			ov_attr(&w, btn, "data-overview-plugin-id", dp->id);
			if (dp->aux_kind[0]) {
				ov_attr(&w, btn, "data-overview-plugin-aux", dp->aux_kind);
			}
			ov_attr(&w, btn, "class", OV_MENU_ITEM_CLASS);
			ov_elem(&w, span, btn, "span");
			ov_attr(&w, span, "class", "truncate");
			ov_text(&w, span, dp->title);
		}
		for (size_t i = 0u; i < pcount; i++) {
			const csg_overview_plugin_t *p = &st->plugins[i];
			const char *title = p->title[0] ? p->title : p->id;
			bool dup = false;
			if (!title[0]) {
				continue;
			}
			for (size_t d = 0u; d < CSG_OVERVIEW_DEFAULT_PLUGIN_COUNT; d++) {
				if (ov_is_lower_eq(title, k_default_plugins[d].title) ||
				    ov_is_lower_eq(p->id, k_default_plugins[d].id)) {
					dup = true;
					break;
				}
			}
			if (dup) {
				continue;
			}
			uint16_t btn = ov_alloc_id(&w);
			uint16_t span = ov_alloc_id(&w);
			ov_elem(&w, btn, CSG_OV_NODE_PLUGINS_MENU, "button");
			ov_attr(&w, btn, "type", "button");
			ov_attr(&w, btn, "role", "menuitem");
			ov_attr(&w, btn, "data-overview-plugin-id", p->id[0] ? p->id : title);
			if (p->aux_kind[0]) {
				ov_attr(&w, btn, "data-overview-plugin-aux", p->aux_kind);
			}
			ov_attr(&w, btn, "class", OV_MENU_ITEM_CLASS);
			ov_elem(&w, span, btn, "span");
			ov_attr(&w, span, "class", "truncate");
			ov_text(&w, span, title);
		}

		ov_elem(&w, CSG_OV_NODE_PLUGINS_SEP, CSG_OV_NODE_PLUGINS_MENU, "div");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_SEP, "role", "separator");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_SEP, "class", "my-1 h-px bg-border");

		ov_elem(&w, CSG_OV_NODE_PLUGINS_MANAGE, CSG_OV_NODE_PLUGINS_MENU, "button");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MANAGE, "type", "button");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MANAGE, "role", "menuitem");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MANAGE, "data-overview-plugins-manage", "true");
		ov_attr(&w, CSG_OV_NODE_PLUGINS_MANAGE, "class", OV_MENU_ITEM_CLASS);
		{
			uint16_t manage_span = ov_alloc_id(&w);
			ov_elem(&w, manage_span, CSG_OV_NODE_PLUGINS_MANAGE, "span");
			ov_text(&w, manage_span, "Manage Plugins");
		}
	}

	return w.overflow ? 0u : w.len;
}
