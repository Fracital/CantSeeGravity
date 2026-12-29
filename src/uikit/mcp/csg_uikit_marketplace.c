#include "csg_uikit_marketplace.h"

#include "web/csg_vdom.h"

#include <string.h>

#define MKT_EV_MASK_CLICK ((uint8_t)(1u << (uint8_t)CSG_EV_CLICK))
#define MKT_EV_MASK_INPUT ((uint8_t)(1u << (uint8_t)CSG_EV_INPUT))

/*
 * Exact CSS tokens used by the Plugins Marketplace surface.
 * Zero heap allocation, static const only.
 */
static const csg_uikit_token_t k_mkt_tokens[] = {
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
	{ "--link",                 "#3990f9" },
	{ "--destructive",          "#de5555" },
};

static const csg_uikit_event_binding_t k_mkt_events[] = {
	{ CSG_MKT_EV_TAB_BROWSE,       "click", "switch-tab:browse" },
	{ CSG_MKT_EV_TAB_INSTALLED,    "click", "switch-tab:installed" },
	{ CSG_MKT_EV_SEARCH_INPUT,     "input", "search-input" },
	{ CSG_MKT_EV_FILTER_TOGGLE,    "click", "toggle-filter" },
	{ CSG_MKT_EV_FILTER_SELECT,    "click", "filter-select" },
	{ CSG_MKT_EV_FEATURED_SELECT,  "click", "featured-select" },
	{ CSG_MKT_EV_FEATURED_ADD,     "click", "featured-add" },
	{ CSG_MKT_EV_FEATURED_DETAILS, "click", "featured-details" },
	{ CSG_MKT_EV_CARD_INSTALL,     "click", "card-install" },
	{ CSG_MKT_EV_CARD_MORE,        "click", "card-more" },
	{ CSG_MKT_EV_OPEN_DETAIL,      "click", "open-detail" },
	{ CSG_MKT_EV_DETAIL_BACK,      "click", "detail-back" },
	{ CSG_MKT_EV_PLUGIN_TOGGLE,    "click", "plugin-toggle" },
	{ CSG_MKT_EV_PLUGIN_UNINSTALL, "click", "plugin-uninstall" },
	{ CSG_MKT_EV_ESCAPE,           "keydown", "escape" },
};

static const char k_plus_svg_16[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"-mr-1\">"
	"<path d=\"M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710"
	"q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63"
	"T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62"
	"T450-250V-450Z\"></path></svg>";

static const char k_plus_svg_22[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710"
	"q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63"
	"T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62"
	"T450-250V-450Z\"></path></svg>";

static const char k_more_vert_svg_22[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23"
	"t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62"
	"T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Z"
	"M480-650.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62"
	"T540-710.77t-17.62,42.37T480-650.77Z\"></path></svg>";

static const char k_search_svg_16[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" "
	"class=\"absolute left-2 text-muted-foreground\">"
	"<path d=\"M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54"
	"t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85"
	"L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158"
	"L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65"
	"T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580"
	"t53.65,130.96t130.96,53.65Z\"></path></svg>";

static const char k_filter_svg_16[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320"
	"h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Z"
	"m-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46"
	"q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15Z"
	"M170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700h620"
	"q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z\"></path></svg>";

static const char k_fallback_icon_svg[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M160-520v-280h280v280H160Zm0 360v-280h280v280H160Z"
	"m360-360v-280h280v280H520Zm0 360v-280h280v280H520Z\"></path></svg>";

static const char k_progress_ring_svg[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\" "
	"class=\"agy-spotlight-ring-svg pointer-events-none overflow-visible\" "
	"style=\"position:absolute;inset:0px;width:100%;height:100%;opacity:1;\">"
	"<rect x=\"0\" y=\"0\" width=\"100%\" height=\"100%\" rx=\"18\" ry=\"18\" "
	"fill=\"none\" stroke-width=\"2.5\" style=\"stroke:var(--primary);stroke-opacity:0.24;\"></rect>"
	"<rect x=\"0\" y=\"0\" width=\"100%\" height=\"100%\" rx=\"18\" ry=\"18\" "
	"fill=\"none\" stroke-width=\"2.5\" stroke-linecap=\"round\" pathLength=\"100\" "
	"stroke-dasharray=\"100\" class=\"agy-spotlight-progress-ring agy-spotlight-progress-running\" "
	"style=\"stroke:var(--primary);\"></rect></svg>";

static const csg_mkt_icon_spec_t k_mkt_icons[] = {
	{ "plus-16",       "0 -960 960 960", 16, 16, k_plus_svg_16 },
	{ "plus-22",       "0 -960 960 960", 22, 22, k_plus_svg_22 },
	{ "more-vert-22",  "0 -960 960 960", 22, 22, k_more_vert_svg_22 },
	{ "search-16",     "0 -960 960 960", 16, 16, k_search_svg_16 },
	{ "filter-16",     "0 -960 960 960", 16, 16, k_filter_svg_16 },
	{ "fallback-24",   "0 -960 960 960", 24, 24, k_fallback_icon_svg },
	{ "progress-ring", "",               0,  0,  k_progress_ring_svg },
};

static const char k_spotlight_css[] =
	"@keyframes agy-spotlight-sway { from { transform: translateY(-3px) rotate(-2deg); } to { transform: translateY(3px) rotate(2deg); } } "
	"@keyframes agy-spotlight-progress { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } } "
	"@keyframes agy-spotlight-ring-in { from { opacity: 0; } to { opacity: 1; } } "
	".agy-spotlight-host { container: agy-spotlight / inline-size; width: 100%; } "
	".agy-spotlight-progress-ring { stroke-dashoffset: 100; animation: agy-spotlight-progress 4000ms linear forwards; } "
	".agy-spotlight-host:hover .agy-spotlight-progress-running, .agy-spotlight-host:focus-within .agy-spotlight-progress-running { animation-play-state: paused; } "
	".agy-spotlight-card { display: flex; flex-direction: column; height: auto; border-radius: 24px; } "
	".agy-spotlight-stage { position: relative; display: block; width: 100%; height: 176px; flex: none; overflow: hidden; isolation: isolate; } "
	".agy-spotlight-panel { display: flex; flex-direction: column; justify-content: center; width: 100%; padding: 18px 24px 20px; flex-shrink: 0; min-width: 0; position: relative; z-index: 2; color: var(--foreground, #f5f5f7); opacity: 1; visibility: visible; background: var(--card, color(srgb 0.0784314 0.0784314 0.0941176 / 0.84)); } "
	".agy-spotlight-panel > .agy-spotlight-panel-grid { display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; align-items: center; } "
	".agy-spotlight-panel-grid > .agy-spotlight-panel-item { grid-area: 1 / 1 / 2 / 2; min-width: 0; flex-direction: column; } "
	".agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden=\"false\"] { display: flex; opacity: 1; visibility: visible; pointer-events: auto; position: relative; z-index: 2; } "
	".agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden=\"true\"] { display: none; opacity: 0; visibility: hidden; pointer-events: none; } "
	".agy-spotlight-tile { width: clamp(46px, 11.5cqw, 58px); height: clamp(46px, 11.5cqw, 58px); border: 0; padding: 0; background: transparent; } "
	".agy-spotlight-tile:focus-visible .agy-spotlight-progress-ring { animation: none; stroke-dashoffset: 0; } "
	"@container agy-spotlight (min-width: 580px) { "
	".agy-spotlight-card { flex-direction: row; height: 248px; } "
	".agy-spotlight-stage { width: auto; height: 100%; flex: 1 1 0%; } "
	".agy-spotlight-panel { width: clamp(268px, 42.1cqw, 350px); padding: 0 clamp(20px, 3.85cqw, 32px); } "
	".agy-spotlight-tile { width: clamp(50px, 7.7cqw, 64px); height: clamp(50px, 7.7cqw, 64px); } "
	"} "
	".csg-mkt-card { background: color(srgb 0.0784314 0.0784314 0.0941176 / 0.66); border: 1px solid var(--border, rgba(255,255,255,0.06)); border-radius: 12px; padding: 16px 18px; } "
	".csg-mkt-card:hover { background: color(srgb 0.101961 0.101961 0.121569 / 0.78); } "
	".csg-mkt-card-desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; font-weight: 350; line-height: 18px; } "
	".agy-spotlight-host [data-testid=\"marketplace-filter-menu\"][hidden], .agy-spotlight-host [data-testid=\"marketplace-filter-menu\"].hidden, [data-testid=\"marketplace-filter-menu\"][hidden], [data-testid=\"marketplace-filter-menu\"].hidden { display: none; } "
	"@media (prefers-reduced-motion: reduce) { .agy-spotlight-host .agy-spotlight-sway-shell, .agy-spotlight-host .agy-spotlight-ring-svg, .agy-spotlight-host .agy-spotlight-progress-ring { animation: none; } .agy-spotlight-host .agy-spotlight-progress-ring { stroke-dashoffset: 0; } }";

static const csg_mkt_shelf_desc_t k_mkt_shelves[CSG_MKT_SHELF_COUNT] = {
	{ "google-workspace",                "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail." },
	{ "build-with-google",               "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud." },
	{ "design-creative-media",           "Design, creative, and media tools." },
	{ "robotics-hardware-engineering",   "Robot simulation, planning and control, human-robot interaction, and hardware engineering." },
	{ "science",                         "Agent skills, databases, and interactive viewers for scientific research." },
	{ "productivity-project-management", "Plan work, track issues, sign documents, and manage your notes and files." },
	{ "cloud-hosting-deployment",        "Deploy and host your apps, sites, and their backends." },
	{ "developer-tools",                 "APIs, services, and tools to build, test, secure, and run your apps." },
	{ "business",                        "Payments, CRM, accounting, data, identity, customer support, marketing, and workflow automation." },
	{ "more-plugins",                    "Explore other marketplace plugins" },
};

static const csg_mkt_featured_desc_t k_mkt_featured[CSG_MKT_FEATURED_COUNT] = {
	{
		0, "firebase", "Firebase", "Featured",
		"Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.",
		"/assets/plugins/firebase-4e2c1dfed0.svg", "F",
		"12%", "35%", "0deg", "7.2s", "-1.3s"
	},
	{
		1, "notion", "Notion", "Featured",
		"Search, read, create, and update Notion pages and databases directly from your workspace.",
		"/assets/plugins/google-docs-1776a343a2.svg", "N",
		"27%", "66%", "3deg", "8.6s", "-4.1s"
	},
	{
		2, "context7", "Context7", "Featured",
		"Pull up-to-date library documentation and code examples directly into your agent context.",
		"/assets/plugins/chrome-devtools-436fb1eb56.svg", "C7",
		"42%", "32%", "-2deg", "6.4s", "-2.6s"
	},
	{
		3, "linear", "Linear", "Featured",
		"Plan sprints, triage issues, and update project milestones in Linear without leaving your editor.",
		"/assets/plugins/blender-e6a50bce44.svg", "L",
		"58%", "64%", "2deg", "7.8s", "-0.8s"
	},
	{
		4, "dynatrace", "Dynatrace", "Featured",
		"Investigate production issues with real Dynatrace data: problems and root causes, logs, metrics, traces, and vulnerabilities, via skills and the MCP server.",
		"/assets/plugins/google-drive-54781dd911.svg", "D",
		"73%", "34%", "-3deg", "8.2s", "-3.4s"
	},
	{
		5, "stripe", "Stripe", "Featured",
		"Accept payments and grow your business. Stripe's official MCP server enables AI agents to manage customers, products, prices, payment links, invoices, subscriptions, and refunds, as well as search Stripe documentation.",
		"/assets/plugins/stripe-f9bdc72d25.svg", "S",
		"88%", "63%", "3deg", "6.9s", "-1.9s"
	},
};

static const csg_mkt_filter_item_t k_mkt_filters[CSG_MKT_FILTER_COUNT] = {
	{ CSG_MKT_CAT_ALL,               "all",                      "All categories" },
	{ CSG_MKT_CAT_GOOGLE_WORKSPACE,  "google-workspace",         "Google Workspace" },
	{ CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google",        "Build with Google" },
	{ CSG_MKT_CAT_DEVELOPER_TOOLS,   "developer-tools",          "Developer Tools" },
	{ CSG_MKT_CAT_CLOUD_HOSTING,     "cloud-hosting-deployment", "Cloud Hosting & Deployment" },
	{ CSG_MKT_CAT_BUSINESS,          "business",                 "Business" },
};

static const csg_mkt_plugin_desc_t k_mkt_plugins[CSG_MKT_DEFAULT_PLUGINS] = {
	{
		0, "google-docs", "Google Docs",
		"Read, draft, and edit docs.",
		"/assets/plugins/google-docs-1776a343a2.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		1, "google-sheets", "Google Sheets",
		"Read, write, and format spreadsheets.",
		"/assets/plugins/google-sheets-b8bb9ebe4a.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		2, "google-slides", "Google Slides",
		"Read, edit, and export presentations.",
		"/assets/plugins/google-slides-70dda24bb9.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		3, "google-drive", "Google Drive",
		"Search, upload, download, and share files.",
		"/assets/plugins/google-drive-54781dd911.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		4, "google-calendar", "Google Calendar",
		"Check availability, schedule events, and RSVP.",
		"/assets/plugins/google-calendar-ed077fc37f.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		5, "gmail", "Gmail",
		"Search, read, draft, and send emails in Gmail.",
		"/assets/plugins/gmail-6d1c562e58.svg",
		CSG_MKT_CAT_GOOGLE_WORKSPACE, "google-workspace", "Google Workspace"
	},
	{
		6, "gemini-api", "Gemini API",
		"Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Embeddings and File Search RAG, Genie 4 interactive worlds, and Gemini API CLI.",
		"/assets/plugins/gemini-api-b3be9f0dee.png",
		CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google"
	},
	{
		7, "chrome-devtools", "Chrome DevTools",
		"Reliable automation, in-depth debugging, and performance analysis in Chrome using Chrome DevTools and Puppeteer",
		"/assets/plugins/chrome-devtools-436fb1eb56.svg",
		CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google"
	},
	{
		8, "android-cli", "Android CLI",
		"Core tools and knowledge required to develop for Android.",
		"/assets/plugins/android-cli-18f80fdfd1.png",
		CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google"
	},
	{
		9, "firebase", "Firebase",
		"Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.",
		"/assets/plugins/firebase-4e2c1dfed0.svg",
		CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google"
	},
	{
		10, "google-developer-knowledge", "Google Developer Knowledge",
		"Search and retrieve official documentation across Google Cloud, Gemini, Android, Firebase, Flutter, and Web.",
		"/assets/plugins/google-developer-knowledge-d5c2169284.svg",
		CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google"
	},
};

/*
 * Static-const csg_uikit_node_t tree (<= 128 nodes) consumed by
 * csg_vdom_mount_surface() and csg_vdom_emit_surface_isolated().
 */
static const csg_uikit_node_t k_mkt_nodes[] = {
	{ 1,  0,  "div",     "csg-mkt-root",           "flex-1 min-h-0 min-w-0 overflow-y-auto custom-scrollbar flex flex-col bg-background", NULL, 0, 0, 0, 0, 0, 0 },
	{ 2,  1,  "div",     "csg-mkt-sticky-header",  "sticky top-0 z-20 bg-background", NULL, 0, 0, 0, 0, 0, 0 },
	{ 3,  2,  "div",     "csg-mkt-header-inner",   "w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4", NULL, 0, 0, 0, 0, 0, 0 },
	{ 4,  3,  "div",     "csg-mkt-title-row",      "flex flex-wrap items-center justify-between gap-2 sm:gap-4", NULL, 0, 0, 0, 0, 0, 0 },
	{ 5,  4,  "h1",      "csg-mkt-title",          "text-xl font-medium text-foreground select-none sm:px-3 m-0", "Plugins", 0, 0, 0, 0, 0, 0 },
	{ 6,  4,  "nav",     "plugins-tabs",           "agy-pill inline-flex items-center h-8 rounded-full border border-border bg-secondary/20 p-0.5 gap-0.5 select-none", NULL, 0, 0, 0, 0, 0, 0 },
	{ 7,  6,  "a",       "plugins-tab-browse",     "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active", "Marketplace", 0, 0, 0, 0, CSG_MKT_EV_TAB_BROWSE, MKT_EV_MASK_CLICK },
	{ 8,  6,  "a",       "plugins-tab-installed",  "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground", "Installed", 0, 0, 0, 0, CSG_MKT_EV_TAB_INSTALLED, MKT_EV_MASK_CLICK },
	{ 9,  3,  "div",     "csg-mkt-search-row",     "relative flex items-center gap-2", NULL, 0, 0, 0, 0, 0, 0 },
	{ 10, 9,  "div",     "csg-mkt-search-wrap",    "agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors", NULL, 0, 0, 0, 0, 0, 0 },
	{ 11, 10, "input",   "customizations-search",  "w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text", NULL, 0, 0, 0, 0, CSG_MKT_EV_SEARCH_INPUT, MKT_EV_MASK_INPUT },
	{ 12, 9,  "button",  "marketplace-filter-btn", "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-full", NULL, 0, 0, 32, 32, CSG_MKT_EV_FILTER_TOGGLE, MKT_EV_MASK_CLICK },

	{ 13, 1,  "div",     "csg-mkt-body",           "w-full max-w-4xl mx-auto px-4 sm:px-8 pb-20 flex flex-col gap-6", NULL, 0, 0, 0, 0, 0, 0 },
	{ 14, 13, "section", "featured-carousel",      "agy-spotlight-host", NULL, 0, 0, 0, 0, 0, 0 },
	{ 15, 14, "div",     "csg-mkt-spot-card",      "agy-spotlight-card relative border border-border bg-card overflow-hidden", NULL, 0, 0, 0, 0, 0, 0 },
	{ 16, 15, "div",     "featured-stage",         "agy-spotlight-stage", NULL, 0, 0, 0, 0, 0, 0 },
	{ 17, 15, "div",     "featured-panel",         "agy-spotlight-panel", NULL, 0, 0, 0, 0, 0, 0 },
	{ 18, 17, "span",    "featured-eyebrow",       "text-sm font-medium text-muted-foreground truncate", "Featured", 0, 0, 0, 0, 0, 0 },
	{ 19, 17, "h3",      "featured-headline",      "mt-1 text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate", "Firebase", 0, 0, 0, 0, 0, 0 },
	{ 20, 17, "p",       "featured-description",   "mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3", "Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.", 0, 0, 0, 0, 0, 0 },
	{ 21, 17, "div",     "featured-actions",       "mt-4 flex items-center gap-2", NULL, 0, 0, 0, 0, 0, 0 },
	{ 22, 21, "button",  "featured-add",           "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2 pr-3", "Add", 0, 0, 0, 0, CSG_MKT_EV_FEATURED_ADD, MKT_EV_MASK_CLICK },
	{ 23, 21, "a",       "featured-details",       "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 no-underline", "Details", 0, 0, 0, 0, CSG_MKT_EV_FEATURED_DETAILS, MKT_EV_MASK_CLICK },

	{ 24, 13, "section", "shelf-google-workspace", "flex flex-col gap-3", NULL, 0, 0, 0, 0, 0, 0 },
	{ 25, 24, "h2",      "shelf-gw-title",         "m-0 text-base font-medium text-foreground", "Google Workspace", 0, 0, 0, 0, 0, 0 },
	{ 26, 24, "p",       "shelf-gw-desc",          "m-0 text-xs text-muted-foreground", "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.", 0, 0, 0, 0, 0, 0 },
	{ 27, 24, "div",     "shelf-gw-grid",          "grid grid-cols-1 sm:grid-cols-2 gap-3", NULL, 0, 0, 0, 0, 0, 0 },
	{ 28, 27, "div",     "card-google-docs",       "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Docs", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 29, 27, "div",     "card-google-sheets",     "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Sheets", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 30, 27, "div",     "card-google-slides",     "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Slides", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 31, 27, "div",     "card-google-drive",      "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Drive", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 32, 27, "div",     "card-google-calendar",   "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Calendar", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 33, 27, "div",     "card-gmail",             "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Gmail", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },

	{ 34, 13, "section", "shelf-build-google",     "flex flex-col gap-3", NULL, 0, 0, 0, 0, 0, 0 },
	{ 35, 34, "h2",      "shelf-bg-title",         "m-0 text-base font-medium text-foreground", "Build with Google", 0, 0, 0, 0, 0, 0 },
	{ 36, 34, "p",       "shelf-bg-desc",          "m-0 text-xs text-muted-foreground", "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud.", 0, 0, 0, 0, 0, 0 },
	{ 37, 34, "div",     "shelf-bg-grid",          "grid grid-cols-1 sm:grid-cols-2 gap-3", NULL, 0, 0, 0, 0, 0, 0 },
	{ 38, 37, "div",     "card-gemini-api",        "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Gemini API", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 39, 37, "div",     "card-chrome-devtools",   "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Chrome DevTools", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 40, 37, "div",     "card-android-cli",       "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Android CLI", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 41, 37, "div",     "card-firebase",          "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Firebase", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },
	{ 42, 37, "div",     "card-dev-knowledge",     "agy-card csg-mkt-card relative isolate rounded-xl transition-colors", "Google Developer Knowledge", 0, 0, 0, 0, CSG_MKT_EV_OPEN_DETAIL, MKT_EV_MASK_CLICK },

	{ 43, 13, "footer",  "marketplace-footer",     "mt-4 border-t border-border/60 pt-5 px-3", NULL, 0, 0, 0, 0, 0, 0 },
	{ 44, 43, "p",       "third-party-disclaimer", "m-0 text-sm text-muted-foreground leading-relaxed", "Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Darkmatter instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy.", 0, 0, 0, 0, 0, 0 },
};

static const csg_uikit_surface_t k_mkt_surface = {
	"marketplace",
	k_mkt_nodes,
	sizeof(k_mkt_nodes) / sizeof(k_mkt_nodes[0]),
	k_mkt_tokens,
	sizeof(k_mkt_tokens) / sizeof(k_mkt_tokens[0]),
	k_mkt_events,
	sizeof(k_mkt_events) / sizeof(k_mkt_events[0]),
};

/* ---------- Small pure-C11 string & binary patch helpers ---------- */

static size_t mkt_slen(const char *s) {
	return s ? strlen(s) : 0u;
}

static bool mkt_streq(const char *a, const char *b) {
	if (!a || !b) return false;
	return strcmp(a, b) == 0;
}

static char mkt_tolower(char c) {
	if (c >= 'A' && c <= 'Z') return (char)(c + ('a' - 'A'));
	return c;
}

static bool mkt_contains_ci(const char *hay, const char *needle) {
	if (!needle || needle[0] == '\0') return true;
	if (!hay) return false;
	for (size_t i = 0u; hay[i] != '\0'; i++) {
		size_t j = 0u;
		while (needle[j] != '\0' && hay[i + j] != '\0' &&
		       mkt_tolower(hay[i + j]) == mkt_tolower(needle[j])) {
			j++;
		}
		if (needle[j] == '\0') return true;
	}
	return false;
}

static void mkt_copy_bounded(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	if (n > 0u) memcpy(dst, src, n);
	dst[n] = '\0';
}

static bool mkt_append(char *dst, size_t cap, size_t *pos, const char *src) {
	if (!dst || !pos || !src) return false;
	size_t n = strlen(src);
	if (*pos >= cap || n >= cap - *pos) return false;
	memcpy(dst + *pos, src, n);
	*pos += n;
	dst[*pos] = '\0';
	return true;
}

static bool mkt_append_u8(char *dst, size_t cap, size_t *pos, uint8_t v) {
	char tmp[4];
	size_t n = 0u;
	if (v >= 100u) {
		tmp[n++] = (char)('0' + (v / 100u));
		tmp[n++] = (char)('0' + ((v / 10u) % 10u));
		tmp[n++] = (char)('0' + (v % 10u));
	} else if (v >= 10u) {
		tmp[n++] = (char)('0' + (v / 10u));
		tmp[n++] = (char)('0' + (v % 10u));
	} else {
		tmp[n++] = (char)('0' + v);
	}
	tmp[n] = '\0';
	return mkt_append(dst, cap, pos, tmp);
}

static int16_t mkt_find_plugin_idx(const char *id) {
	if (!id || id[0] == '\0') return -1;
	for (uint8_t i = 0u; i < CSG_MKT_DEFAULT_PLUGINS; i++) {
		if (mkt_streq(k_mkt_plugins[i].id, id)) return (int16_t)i;
	}
	return -1;
}

static int16_t mkt_find_featured_idx(const char *id) {
	if (!id || id[0] == '\0') return -1;
	for (uint8_t i = 0u; i < CSG_MKT_FEATURED_COUNT; i++) {
		if (mkt_streq(k_mkt_featured[i].id, id)) return (int16_t)i;
	}
	return -1;
}

typedef struct mkt_patch_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_id;
	bool     overflow;
} mkt_patch_writer_t;

static bool pw_u8(mkt_patch_writer_t *w, uint8_t v) {
	if (w->overflow || w->len >= w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = v;
	return true;
}

static bool pw_u16(mkt_patch_writer_t *w, uint16_t v) {
	if (w->overflow || (size_t)(w->cap - w->len) < 2u) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((v >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(v & 0xFFu);
	return true;
}

static bool pw_bytes(mkt_patch_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void pw_clear(mkt_patch_writer_t *w) {
	(void)pw_u8(w, (uint8_t)CSG_PATCH_CLEAR_ROOT);
}

static uint16_t pw_elem(mkt_patch_writer_t *w, uint16_t parent_id, const char *tag) {
	uint16_t id = w->next_id++;
	size_t tlen = mkt_slen(tag);
	if (tlen == 0u || tlen > 255u) {
		w->overflow = true;
		return 0u;
	}
	if (!pw_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM)) return 0u;
	(void)pw_u16(w, id);
	(void)pw_u16(w, parent_id);
	(void)pw_u8(w, (uint8_t)tlen);
	(void)pw_bytes(w, tag, tlen);
	return w->overflow ? 0u : id;
}

static void pw_text(mkt_patch_writer_t *w, uint16_t id, const char *text) {
	if (!text || text[0] == '\0') return;
	size_t len = strlen(text);
	if (len > 65535u) len = 65535u;
	if (!pw_u8(w, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	(void)pw_u16(w, id);
	(void)pw_u16(w, (uint16_t)len);
	(void)pw_bytes(w, text, len);
}

static void pw_attr(mkt_patch_writer_t *w, uint16_t id, const char *key, const char *val) {
	if (!key || !val) return;
	size_t klen = strlen(key);
	size_t vlen = strlen(val);
	if (klen == 0u || klen > 255u || vlen > 65535u) {
		w->overflow = true;
		return;
	}
	if (!pw_u8(w, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	(void)pw_u16(w, id);
	(void)pw_u8(w, (uint8_t)klen);
	(void)pw_bytes(w, key, klen);
	(void)pw_u16(w, (uint16_t)vlen);
	(void)pw_bytes(w, val, vlen);
}

static void pw_style(mkt_patch_writer_t *w, uint16_t id, const char *prop, const char *val) {
	if (!prop || !val) return;
	size_t plen = strlen(prop);
	size_t vlen = strlen(val);
	/* OP_SET_STYLE uses uint8_t length for both prop and val in csg_vdom_applier.js */
	if (plen == 0u || plen > 255u || vlen > 255u) {
		w->overflow = true;
		return;
	}
	if (!pw_u8(w, (uint8_t)CSG_PATCH_SET_STYLE)) return;
	(void)pw_u16(w, id);
	(void)pw_u8(w, (uint8_t)plen);
	(void)pw_bytes(w, prop, plen);
	(void)pw_u8(w, (uint8_t)vlen);
	(void)pw_bytes(w, val, vlen);
}

static void pw_svg(mkt_patch_writer_t *w, uint16_t id, const char *svg_markup) {
	if (!svg_markup || svg_markup[0] == '\0') return;
	size_t len = strlen(svg_markup);
	if (len > 65535u) {
		w->overflow = true;
		return;
	}
	if (!pw_u8(w, (uint8_t)CSG_PATCH_SET_SVG)) return;
	(void)pw_u16(w, id);
	(void)pw_u16(w, (uint16_t)len);
	(void)pw_bytes(w, svg_markup, len);
}

static void pw_aria_label_prefix(mkt_patch_writer_t *w, uint16_t id,
                                 const char *prefix, const char *name) {
	char buf[160];
	size_t pos = 0u;
	buf[0] = '\0';
	if (!mkt_append(buf, sizeof(buf), &pos, prefix)) return;
	(void)mkt_append(buf, sizeof(buf), &pos, name);
	pw_attr(w, id, "aria-label", buf);
}

static void pw_title_prefix(mkt_patch_writer_t *w, uint16_t id,
                            const char *prefix, const char *name) {
	char buf[160];
	size_t pos = 0u;
	buf[0] = '\0';
	if (!mkt_append(buf, sizeof(buf), &pos, prefix)) return;
	(void)mkt_append(buf, sizeof(buf), &pos, name);
	pw_attr(w, id, "title", buf);
}

static void pw_href_plugin(mkt_patch_writer_t *w, uint16_t id, const char *slug) {
	char buf[96];
	size_t pos = 0u;
	buf[0] = '\0';
	if (!mkt_append(buf, sizeof(buf), &pos, "#plugins/")) return;
	(void)mkt_append(buf, sizeof(buf), &pos, slug);
	pw_attr(w, id, "href", buf);
}

/* ---------- Public static-const accessors ---------- */

const csg_uikit_surface_t *csg_uikit_marketplace_surface(void) {
	return &k_mkt_surface;
}

const csg_mkt_shelf_desc_t *csg_uikit_marketplace_shelves(size_t *out_count) {
	if (out_count) *out_count = CSG_MKT_SHELF_COUNT;
	return k_mkt_shelves;
}

const csg_mkt_featured_desc_t *csg_uikit_marketplace_featured(size_t *out_count) {
	if (out_count) *out_count = CSG_MKT_FEATURED_COUNT;
	return k_mkt_featured;
}

const csg_mkt_filter_item_t *csg_uikit_marketplace_filters(size_t *out_count) {
	if (out_count) *out_count = CSG_MKT_FILTER_COUNT;
	return k_mkt_filters;
}

const csg_mkt_plugin_desc_t *csg_uikit_marketplace_plugins(size_t *out_count) {
	if (out_count) *out_count = CSG_MKT_DEFAULT_PLUGINS;
	return k_mkt_plugins;
}

const csg_mkt_icon_spec_t *csg_uikit_marketplace_icons(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_mkt_icons) / sizeof(k_mkt_icons[0]);
	return k_mkt_icons;
}

const char *csg_uikit_marketplace_spotlight_css(void) {
	return k_spotlight_css;
}

const char *csg_uikit_marketplace_shelf_desc(const char *slug) {
	if (!slug) return "";
	for (size_t i = 0u; i < CSG_MKT_SHELF_COUNT; i++) {
		if (mkt_streq(k_mkt_shelves[i].slug, slug)) {
			return k_mkt_shelves[i].description;
		}
	}
	return "";
}

const csg_mkt_plugin_desc_t *csg_uikit_marketplace_find_plugin(const char *id) {
	int16_t idx = mkt_find_plugin_idx(id);
	return idx >= 0 ? &k_mkt_plugins[idx] : NULL;
}

const csg_mkt_featured_desc_t *csg_uikit_marketplace_find_featured(const char *id) {
	int16_t idx = mkt_find_featured_idx(id);
	return idx >= 0 ? &k_mkt_featured[idx] : NULL;
}

/* ---------- Pure zero-malloc state machine ---------- */

void csg_uikit_marketplace_state_init(csg_mkt_state_t *state) {
	if (!state) return;
	memset(state, 0, sizeof(*state));
	state->active_tab          = CSG_MKT_TAB_BROWSE;
	state->filter_category     = CSG_MKT_CAT_ALL;
	state->filter_open         = false;
	state->active_featured_idx = 0u;
	state->installed_mask      = 0u;
	state->enabled_mask        = 0u;
	state->featured_installed_mask = 0u;
	state->open_card_menu_idx  = -1;
}

bool csg_uikit_marketplace_handle_event(
	csg_mkt_state_t *state,
	uint16_t         event_id,
	const char      *payload
) {
	if (!state) return false;
	switch (event_id) {
	case CSG_MKT_EV_TAB_BROWSE:
		state->active_tab            = CSG_MKT_TAB_BROWSE;
		state->selected_plugin_id[0] = '\0';
		state->open_card_menu_idx    = -1;
		state->notice[0]             = '\0';
		return true;

	case CSG_MKT_EV_TAB_INSTALLED:
		state->active_tab            = CSG_MKT_TAB_INSTALLED;
		state->selected_plugin_id[0] = '\0';
		state->open_card_menu_idx    = -1;
		state->notice[0]             = '\0';
		return true;

	case CSG_MKT_EV_SEARCH_INPUT:
		mkt_copy_bounded(state->query, sizeof(state->query), payload ? payload : "");
		state->open_card_menu_idx = -1;
		return true;

	case CSG_MKT_EV_FILTER_TOGGLE:
		state->filter_open = !state->filter_open;
		return true;

	case CSG_MKT_EV_FILTER_SELECT:
		if (payload) {
			for (size_t i = 0u; i < CSG_MKT_FILTER_COUNT; i++) {
				if (mkt_streq(k_mkt_filters[i].id, payload)) {
					state->filter_category = k_mkt_filters[i].category;
					break;
				}
			}
		}
		state->filter_open        = false;
		state->open_card_menu_idx = -1;
		return true;

	case CSG_MKT_EV_FEATURED_SELECT:
		if (payload && payload[0] >= '0' && payload[0] <= '9') {
			uint8_t idx = (uint8_t)(payload[0] - '0');
			state->active_featured_idx = (uint8_t)(idx % CSG_MKT_FEATURED_COUNT);
		} else {
			state->active_featured_idx = (uint8_t)((state->active_featured_idx + 1u) % CSG_MKT_FEATURED_COUNT);
		}
		return true;

	case CSG_MKT_EV_FEATURED_ADD: {
		int16_t fidx = mkt_find_featured_idx(payload);
		if (fidx < 0) fidx = (int16_t)state->active_featured_idx;
		state->featured_installed_mask |= (uint32_t)(1u << (uint32_t)fidx);
		int16_t pidx = mkt_find_plugin_idx(k_mkt_featured[fidx].id);
		if (pidx >= 0) {
			uint32_t bit = (uint32_t)(1u << (uint32_t)pidx);
			state->installed_mask |= bit;
			state->enabled_mask   |= bit;
		}
		state->notice[0] = '\0';
		return true;
	}

	case CSG_MKT_EV_CARD_INSTALL: {
		int16_t pidx = mkt_find_plugin_idx(payload);
		if (pidx < 0) return false;
		uint32_t bit = (uint32_t)(1u << (uint32_t)pidx);
		state->installed_mask |= bit;
		state->enabled_mask   |= bit;
		int16_t fidx = mkt_find_featured_idx(payload);
		if (fidx >= 0) state->featured_installed_mask |= (uint32_t)(1u << (uint32_t)fidx);
		state->notice[0] = '\0';
		return true;
	}

	case CSG_MKT_EV_CARD_MORE: {
		int16_t pidx = mkt_find_plugin_idx(payload);
		if (pidx < 0) return false;
		state->open_card_menu_idx = (state->open_card_menu_idx == pidx) ? (int16_t)-1 : pidx;
		return true;
	}

	case CSG_MKT_EV_OPEN_DETAIL:
	case CSG_MKT_EV_FEATURED_DETAILS:
		if (!payload || payload[0] == '\0') return false;
		mkt_copy_bounded(state->selected_plugin_id, sizeof(state->selected_plugin_id), payload);
		state->open_card_menu_idx = -1;
		return true;

	case CSG_MKT_EV_DETAIL_BACK:
		state->selected_plugin_id[0] = '\0';
		return true;

	case CSG_MKT_EV_PLUGIN_TOGGLE: {
		int16_t pidx = mkt_find_plugin_idx(payload);
		if (pidx < 0) return false;
		uint32_t bit = (uint32_t)(1u << (uint32_t)pidx);
		state->enabled_mask      ^= bit;
		state->open_card_menu_idx = -1;
		state->notice[0]          = '\0';
		return true;
	}

	case CSG_MKT_EV_PLUGIN_UNINSTALL: {
		int16_t pidx = mkt_find_plugin_idx(payload);
		if (pidx < 0) return false;
		uint32_t bit = (uint32_t)(1u << (uint32_t)pidx);
		state->installed_mask    &= ~bit;
		state->enabled_mask      &= ~bit;
		int16_t fidx = mkt_find_featured_idx(payload);
		if (fidx >= 0) state->featured_installed_mask &= ~(uint32_t)(1u << (uint32_t)fidx);
		state->open_card_menu_idx = -1;
		state->notice[0]          = '\0';
		return true;
	}

	case CSG_MKT_EV_ESCAPE:
		state->filter_open        = false;
		state->open_card_menu_idx = -1;
		return true;

	default:
		return false;
	}
}

/* ---------- Binary VDOM Patch Emitter ---------- */

static void emit_header(mkt_patch_writer_t *w, uint16_t root_id, const csg_mkt_state_t *s) {
	uint16_t sticky = pw_elem(w, root_id, "div");
	pw_attr(w, sticky, "class", "sticky top-0 z-20 bg-background");

	uint16_t inner = pw_elem(w, sticky, "div");
	pw_attr(w, inner, "class", "w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4");

	uint16_t title_row = pw_elem(w, inner, "div");
	pw_attr(w, title_row, "class", "flex flex-wrap items-center justify-between gap-2 sm:gap-4");

	uint16_t h1 = pw_elem(w, title_row, "h1");
	pw_attr(w, h1, "class", "text-xl font-medium text-foreground select-none sm:px-3 m-0");
	pw_style(w, h1, "font-size", "18px");
	pw_style(w, h1, "font-weight", "450");
	pw_style(w, h1, "line-height", "28px");
	pw_text(w, h1, "Plugins");

	uint16_t tabs_wrap = pw_elem(w, title_row, "div");
	pw_attr(w, tabs_wrap, "class", "flex items-center gap-2.5");

	uint16_t nav = pw_elem(w, tabs_wrap, "nav");
	pw_attr(w, nav, "aria-label", "Plugins views");
	pw_attr(w, nav, "data-testid", "plugins-tabs");
	pw_attr(w, nav, "class", "agy-pill inline-flex items-center h-8 rounded-full border border-border bg-secondary/20 p-0.5 gap-0.5 select-none");
	pw_style(w, nav, "border-radius", "9999px");

	bool is_browse = (s->active_tab == CSG_MKT_TAB_BROWSE);
	static const char k_tab_active[] =
		"agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active";
	static const char k_tab_idle[] =
		"agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground";

	uint16_t tab_b = pw_elem(w, nav, "a");
	if (is_browse) {
		pw_attr(w, tab_b, "aria-current", "page");
		pw_attr(w, tab_b, "data-status", "active");
	}
	pw_attr(w, tab_b, "data-testid", "plugins-tab-browse");
	pw_attr(w, tab_b, "data-mkt-action", "switch-tab");
	pw_attr(w, tab_b, "data-tab", "browse");
	pw_attr(w, tab_b, "href", "/plugins");
	pw_attr(w, tab_b, "class", is_browse ? k_tab_active : k_tab_idle);
	pw_style(w, tab_b, "border-radius", "9999px");
	pw_style(w, tab_b, "font-size", "14px");
	pw_style(w, tab_b, "font-weight", "350");
	pw_style(w, tab_b, "line-height", "20px");
	pw_text(w, tab_b, "Marketplace");

	uint16_t tab_i = pw_elem(w, nav, "a");
	if (!is_browse) {
		pw_attr(w, tab_i, "aria-current", "page");
		pw_attr(w, tab_i, "data-status", "active");
	}
	pw_attr(w, tab_i, "data-testid", "plugins-tab-installed");
	pw_attr(w, tab_i, "data-mkt-action", "switch-tab");
	pw_attr(w, tab_i, "data-tab", "installed");
	pw_attr(w, tab_i, "href", "/plugins/installed");
	pw_attr(w, tab_i, "class", !is_browse ? k_tab_active : k_tab_idle);
	pw_style(w, tab_i, "border-radius", "9999px");
	pw_style(w, tab_i, "font-size", "14px");
	pw_style(w, tab_i, "font-weight", "350");
	pw_style(w, tab_i, "line-height", "20px");
	pw_text(w, tab_i, "Installed");

	/* Search + filter row */
	uint16_t srow = pw_elem(w, inner, "div");
	pw_attr(w, srow, "class", "relative flex items-center gap-2");

	uint16_t sgrow = pw_elem(w, srow, "div");
	pw_attr(w, sgrow, "class", "min-w-0 flex-1");

	uint16_t sflex = pw_elem(w, sgrow, "div");
	pw_attr(w, sflex, "class", "flex items-center");

	uint16_t field = pw_elem(w, sflex, "div");
	pw_attr(w, field, "class", "agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors");
	pw_style(w, field, "background-color", "rgba(255,255,255,0.043)");
	pw_style(w, field, "border", "1px solid rgba(255,255,255,0.14)");

	uint16_t sicon = pw_elem(w, field, "svg");
	pw_svg(w, sicon, k_search_svg_16);

	uint16_t input = pw_elem(w, field, "input");
	pw_attr(w, input, "type", "text");
	pw_attr(w, input, "placeholder", "Search plugins...");
	pw_attr(w, input, "data-testid", "customizations-search");
	pw_attr(w, input, "class", "w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text");
	pw_style(w, input, "height", "30px");
	pw_style(w, input, "font-size", "14px");
	pw_style(w, input, "font-weight", "350");
	pw_attr(w, input, "value", s->query);

	uint16_t fbtn = pw_elem(w, srow, "button");
	pw_attr(w, fbtn, "type", "button");
	pw_attr(w, fbtn, "class", "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-full");
	pw_style(w, fbtn, "border-radius", "9999px");
	pw_style(w, fbtn, "width", "32px");
	pw_style(w, fbtn, "height", "32px");
	pw_style(w, fbtn, "background-color", "rgba(255,255,255,0.043)");
	pw_attr(w, fbtn, "aria-label", "Filter plugins");
	pw_attr(w, fbtn, "aria-haspopup", "menu");
	pw_attr(w, fbtn, "aria-expanded", s->filter_open ? "true" : "false");
	pw_attr(w, fbtn, "data-testid", "marketplace-filter-button");
	pw_attr(w, fbtn, "data-mkt-action", "toggle-filter");
	uint16_t ficon = pw_elem(w, fbtn, "svg");
	pw_svg(w, ficon, k_filter_svg_16);

	uint16_t fmenu = pw_elem(w, srow, "div");
	pw_attr(w, fmenu, "data-testid", "marketplace-filter-menu");
	pw_attr(w, fmenu, "role", "menu");
	pw_attr(w, fmenu, "data-open", s->filter_open ? "true" : "false");
	if (!s->filter_open) pw_attr(w, fmenu, "hidden", "");
	pw_style(w, fmenu, "display", s->filter_open ? "flex" : "none");
	pw_style(w, fmenu, "flex-direction", "column");
	pw_style(w, fmenu, "position", "absolute");
	pw_style(w, fmenu, "right", "0");
	pw_style(w, fmenu, "top", "calc(100% + 6px)");
	pw_style(w, fmenu, "z-index", "30");
	pw_attr(w, fmenu, "class", s->filter_open
		? "absolute right-0 top-10 z-30 min-w-[210px] rounded-xl border border-border bg-card p-1.5 shadow-xl"
		: "hidden absolute right-0 top-10 z-30 min-w-[210px] rounded-xl border border-border bg-card p-1.5 shadow-xl");

	for (size_t i = 0u; i < CSG_MKT_FILTER_COUNT; i++) {
		bool sel = (k_mkt_filters[i].category == s->filter_category);
		uint16_t fi = pw_elem(w, fmenu, "button");
		pw_attr(w, fi, "type", "button");
		pw_attr(w, fi, "role", "menuitemradio");
		pw_attr(w, fi, "aria-checked", sel ? "true" : "false");
		pw_attr(w, fi, "data-mkt-action", "filter-select");
		pw_attr(w, fi, "data-filter-id", k_mkt_filters[i].id);
		pw_attr(w, fi, "class", sel
			? "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none cursor-pointer transition-colors bg-secondary text-foreground font-medium"
			: "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none cursor-pointer transition-colors bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground");
		pw_text(w, fi, k_mkt_filters[i].label);
	}
}

static void emit_featured_carousel(mkt_patch_writer_t *w, uint16_t parent_id,
                                   const csg_mkt_state_t *s) {
	uint8_t active_idx = (uint8_t)(s->active_featured_idx % CSG_MKT_FEATURED_COUNT);
	char idx_str[4];
	size_t idx_pos = 0u;
	idx_str[0] = '\0';
	(void)mkt_append_u8(idx_str, sizeof(idx_str), &idx_pos, active_idx);

	uint16_t sec = pw_elem(w, parent_id, "section");
	pw_attr(w, sec, "aria-label", "Featured");
	pw_attr(w, sec, "data-testid", "featured-carousel");
	pw_attr(w, sec, "data-picked", "false");
	pw_attr(w, sec, "data-active-index", idx_str);
	pw_attr(w, sec, "class", "agy-spotlight-host");

	uint16_t style_el = pw_elem(w, sec, "style");
	pw_text(w, style_el, k_spotlight_css);

	uint16_t card = pw_elem(w, sec, "div");
	pw_attr(w, card, "class", "agy-spotlight-card relative border border-border bg-card overflow-hidden");

	uint16_t stage = pw_elem(w, card, "div");
	pw_attr(w, stage, "role", "tablist");
	pw_attr(w, stage, "aria-label", "Plugins in Featured");
	pw_attr(w, stage, "data-testid", "featured-carousel-stage");
	pw_attr(w, stage, "class", "agy-spotlight-stage");

	uint16_t bg = pw_elem(w, stage, "div");
	pw_attr(w, bg, "aria-hidden", "true");
	pw_attr(w, bg, "class", "absolute inset-0 -z-10");
	pw_style(w, bg, "background",
		"radial-gradient(60% 75% at 15% 40%, rgba(91, 140, 255, 0.5), rgba(91, 140, 255, 0) 70%), "
		"radial-gradient(55% 65% at 90% 90%, rgba(47, 75, 230, 0.5), rgba(47, 75, 230, 0) 70%), "
		"rgb(17, 22, 40)");

	for (uint8_t i = 0u; i < CSG_MKT_FEATURED_COUNT; i++) {
		const csg_mkt_featured_desc_t *m = &k_mkt_featured[i];
		bool active = (i == active_idx);
		char mi[4];
		size_t mp = 0u;
		mi[0] = '\0';
		(void)mkt_append_u8(mi, sizeof(mi), &mp, i);

		char transform[96];
		size_t tp = 0u;
		transform[0] = '\0';
		(void)mkt_append(transform, sizeof(transform), &tp, "translate(-50%,-50%) rotate(");
		(void)mkt_append(transform, sizeof(transform), &tp, active ? "0deg" : m->rotate);
		(void)mkt_append(transform, sizeof(transform), &tp, active ? ") scale(1.12)" : ") scale(1)");

		char anim[128];
		size_t ap = 0u;
		anim[0] = '\0';
		(void)mkt_append(anim, sizeof(anim), &ap, m->sway_dur);
		(void)mkt_append(anim, sizeof(anim), &ap, " cubic-bezier(0.37, 0, 0.63, 1) ");
		(void)mkt_append(anim, sizeof(anim), &ap, m->sway_delay);
		(void)mkt_append(anim, sizeof(anim), &ap, " infinite alternate none running agy-spotlight-sway");

		uint16_t tile = pw_elem(w, stage, "button");
		pw_attr(w, tile, "type", "button");
		pw_attr(w, tile, "role", "tab");
		pw_attr(w, tile, "data-testid", "featured-carousel-member-tile");
		pw_attr(w, tile, "data-member-index", mi);
		pw_attr(w, tile, "data-member-id", m->id);
		pw_attr(w, tile, "data-member-name", m->name);
		pw_attr(w, tile, "aria-selected", active ? "true" : "false");
		pw_attr(w, tile, "aria-label", m->name);
		pw_attr(w, tile, "title", m->name);
		pw_attr(w, tile, "tabindex", active ? "0" : "-1");
		pw_attr(w, tile, "class", active
			? "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer transition-[transform,opacity] duration-300 ease-out z-10 opacity-100"
			: "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer transition-[transform,opacity] duration-300 ease-out opacity-80 hover:opacity-100");
		pw_style(w, tile, "left", m->left);
		pw_style(w, tile, "top", m->top);
		pw_style(w, tile, "transform", transform);

		uint16_t shell = pw_elem(w, tile, "span");
		pw_attr(w, shell, "class", active
			? "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
			: "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card ring-1 ring-border shadow-[0_12px_26px_rgba(0,0,0,0.40)]");
		pw_style(w, shell, "animation", anim);

		uint16_t box = pw_elem(w, shell, "div");
		pw_attr(w, box, "class", "flex items-center justify-center flex-shrink-0 overflow-hidden w-[64%] h-[64%] rounded-[10px]");
		pw_style(w, box, "width", "64%");
		pw_style(w, box, "height", "64%");

		uint16_t img = pw_elem(w, box, "img");
		pw_attr(w, img, "src", m->icon);
		pw_attr(w, img, "alt", "");
		pw_attr(w, img, "class", "w-full h-full rounded-[inherit] object-contain");
		pw_style(w, img, "width", "100%");
		pw_style(w, img, "height", "100%");
		pw_style(w, img, "display", "block");
		pw_style(w, img, "object-fit", "contain");
		pw_attr(w, img, "decoding", "sync");
		pw_attr(w, img, "loading", "eager");
		pw_attr(w, img, "referrerpolicy", "no-referrer");

		if (active) {
			uint16_t ring = pw_elem(w, shell, "svg");
			pw_svg(w, ring, k_progress_ring_svg);
		}
	}

	uint16_t panel = pw_elem(w, card, "div");
	pw_attr(w, panel, "class", "agy-spotlight-panel");

	uint16_t pgrid = pw_elem(w, panel, "div");
	pw_attr(w, pgrid, "class", "agy-spotlight-panel-grid grid");

	for (uint8_t i = 0u; i < CSG_MKT_FEATURED_COUNT; i++) {
		const csg_mkt_featured_desc_t *m = &k_mkt_featured[i];
		bool active = (i == active_idx);
		bool inst = ((s->featured_installed_mask & (uint32_t)(1u << (uint32_t)i)) != 0u);
		char mi[4];
		size_t mp = 0u;
		mi[0] = '\0';
		(void)mkt_append_u8(mi, sizeof(mi), &mp, i);

		uint16_t item = pw_elem(w, pgrid, "div");
		pw_attr(w, item, "role", "tabpanel");
		pw_attr(w, item, "data-member-panel", mi);
		pw_attr(w, item, "aria-hidden", active ? "false" : "true");
		pw_attr(w, item, "class", "agy-spotlight-panel-item col-start-1 row-start-1 min-w-0 flex flex-col");

		uint16_t eye = pw_elem(w, item, "span");
		if (active) pw_attr(w, eye, "data-testid", "featured-carousel-eyebrow");
		pw_attr(w, eye, "class", "text-sm font-medium text-muted-foreground truncate");
		pw_text(w, eye, m->eyebrow);

		uint16_t h3 = pw_elem(w, item, "h3");
		if (active) pw_attr(w, h3, "data-testid", "featured-carousel-headline");
		pw_attr(w, h3, "class", "mt-1 text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate");
		pw_style(w, h3, "font-size", "20px");
		pw_style(w, h3, "font-weight", "550");
		pw_style(w, h3, "line-height", "25px");
		pw_text(w, h3, m->name);

		uint16_t p = pw_elem(w, item, "p");
		if (active) pw_attr(w, p, "data-testid", "featured-carousel-description");
		pw_attr(w, p, "class", "mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3");
		pw_style(w, p, "font-size", "12px");
		pw_style(w, p, "font-weight", "350");
		pw_style(w, p, "line-height", "19.5px");
		pw_attr(w, p, "title", m->description);
		pw_text(w, p, m->description);

		uint16_t acts = pw_elem(w, item, "div");
		if (active) pw_attr(w, acts, "data-testid", "featured-carousel-actions");
		pw_attr(w, acts, "class", "mt-4 flex items-center gap-2");

		uint16_t pwrap = pw_elem(w, acts, "span");
		if (active) pw_attr(w, pwrap, "data-testid", "featured-carousel-primary-action");
		pw_attr(w, pwrap, "class", "inline-flex items-center min-h-7");

		uint16_t add_btn = pw_elem(w, pwrap, "button");
		pw_attr(w, add_btn, "type", "button");
		pw_attr(w, add_btn, "class", inst
			? "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-foreground border-none h-7 text-base rounded-md gap-1.5 px-3"
			: "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2 pr-3");
		pw_attr(w, add_btn, "data-mkt-action", "featured-add");
		pw_attr(w, add_btn, "data-plugin-id", m->id);
		pw_attr(w, add_btn, "data-plugin-name", m->name);
		pw_aria_label_prefix(w, add_btn, "Add ", m->name);
		pw_attr(w, add_btn, "tabindex", active ? "0" : "-1");
		if (!inst) {
			uint16_t plus_wrap = pw_elem(w, add_btn, "span");
			pw_attr(w, plus_wrap, "class", "shrink-0 flex items-center");
			uint16_t plus_svg = pw_elem(w, plus_wrap, "svg");
			pw_svg(w, plus_svg, k_plus_svg_16);
		}
		pw_text(w, add_btn, inst ? "Added" : "Add");

		uint16_t det = pw_elem(w, acts, "a");
		pw_href_plugin(w, det, m->id);
		pw_attr(w, det, "data-mkt-action", "featured-details");
		pw_attr(w, det, "data-plugin-id", m->id);
		pw_attr(w, det, "data-plugin-name", m->name);
		pw_aria_label_prefix(w, det, "Details for ", m->name);
		pw_attr(w, det, "tabindex", active ? "0" : "-1");
		pw_attr(w, det, "class", "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 no-underline");
		pw_text(w, det, "Details");
	}
}

static void emit_plugin_card(mkt_patch_writer_t *w, uint16_t parent_id,
                             const csg_mkt_plugin_desc_t *p,
                             bool installed, bool enabled, bool menu_open) {
	uint16_t card = pw_elem(w, parent_id, "div");
	pw_attr(w, card, "class", "agy-card csg-mkt-card relative isolate rounded-xl transition-colors");
	pw_attr(w, card, "data-testid", "customization-card");
	pw_attr(w, card, "data-card-name", p->name);
	pw_attr(w, card, "data-plugin-id", p->id);

	uint16_t row = pw_elem(w, card, "div");
	pw_attr(w, row, "class", "flex items-center gap-3 min-h-[72px]");

	uint16_t icon_box = pw_elem(w, row, "div");
	pw_attr(w, icon_box, "class", "flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl");
	pw_style(w, icon_box, "width", "48px");
	pw_style(w, icon_box, "height", "48px");

	if (p->icon && p->icon[0] == '/') {
		uint16_t img = pw_elem(w, icon_box, "img");
		pw_attr(w, img, "src", p->icon);
		pw_attr(w, img, "alt", "");
		pw_attr(w, img, "class", "w-full h-full rounded-[inherit] object-contain");
		pw_style(w, img, "width", "48px");
		pw_style(w, img, "height", "48px");
		pw_style(w, img, "display", "block");
		pw_style(w, img, "object-fit", "contain");
		pw_attr(w, img, "width", "48");
		pw_attr(w, img, "height", "48");
		pw_attr(w, img, "decoding", "sync");
		pw_attr(w, img, "loading", "eager");
		pw_attr(w, img, "referrerpolicy", "no-referrer");
	} else {
		uint16_t fsvg = pw_elem(w, icon_box, "svg");
		pw_svg(w, fsvg, k_fallback_icon_svg);
	}

	uint16_t info = pw_elem(w, row, "div");
	pw_attr(w, info, "class", "flex-1 min-w-0 flex flex-col gap-0.5 pr-2");

	uint16_t trow = pw_elem(w, info, "div");
	pw_attr(w, trow, "class", "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0");

	uint16_t tbox = pw_elem(w, trow, "div");
	pw_attr(w, tbox, "title", p->name);
	pw_attr(w, tbox, "class", "font-medium text-foreground truncate min-w-0 max-w-full");

	uint16_t link = pw_elem(w, tbox, "a");
	pw_href_plugin(w, link, p->id);
	pw_attr(w, link, "data-mkt-action", "open-detail");
	pw_attr(w, link, "data-plugin-id", p->id);
	pw_attr(w, link, "data-plugin-name", p->name);
	pw_attr(w, link, "class", "rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left text-foreground no-underline");
	pw_text(w, link, p->name);

	uint16_t desc = pw_elem(w, info, "div");
	pw_attr(w, desc, "class", "csg-mkt-card-desc text-muted-foreground");
	pw_attr(w, desc, "title", p->description);
	pw_text(w, desc, p->description);

	uint16_t act_col = pw_elem(w, row, "div");
	pw_attr(w, act_col, "class", "relative z-10 flex-shrink-0 flex items-center");

	uint16_t btn = pw_elem(w, act_col, "button");
	pw_attr(w, btn, "type", "button");
	pw_attr(w, btn, "class", "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 w-6 shrink-0 rounded-md disabled:opacity-100");
	pw_attr(w, btn, "data-mkt-action", installed ? "card-more" : "card-install");
	pw_attr(w, btn, "data-plugin-id", p->id);
	pw_attr(w, btn, "data-plugin-name", p->name);
	pw_aria_label_prefix(w, btn, installed ? "More actions for " : "Install ", p->name);
	if (installed) pw_attr(w, btn, "aria-haspopup", "menu");
	pw_title_prefix(w, btn, installed ? "More actions for " : "Install ", p->name);
	uint16_t bsvg = pw_elem(w, btn, "svg");
	pw_svg(w, bsvg, installed ? k_more_vert_svg_22 : k_plus_svg_22);

	if (installed && menu_open) {
		uint16_t menu = pw_elem(w, act_col, "div");
		pw_attr(w, menu, "role", "menu");
		pw_attr(w, menu, "data-mkt-role", "card-menu");
		pw_attr(w, menu, "class", "absolute right-0 top-8 z-30 min-w-[168px] rounded-xl border border-border bg-card p-1.5 shadow-xl flex flex-col gap-0.5");

		uint16_t md = pw_elem(w, menu, "button");
		pw_attr(w, md, "type", "button");
		pw_attr(w, md, "role", "menuitem");
		pw_attr(w, md, "data-mkt-action", "open-detail");
		pw_attr(w, md, "data-plugin-id", p->id);
		pw_attr(w, md, "data-plugin-name", p->name);
		pw_attr(w, md, "class", "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors");
		pw_text(w, md, "Details");

		uint16_t mt = pw_elem(w, menu, "button");
		pw_attr(w, mt, "type", "button");
		pw_attr(w, mt, "role", "menuitem");
		pw_attr(w, mt, "data-mkt-action", "plugin-toggle");
		pw_attr(w, mt, "data-plugin-id", p->id);
		pw_attr(w, mt, "data-plugin-name", p->name);
		pw_attr(w, mt, "class", "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors");
		pw_text(w, mt, enabled ? "Disable" : "Enable");

		uint16_t mu = pw_elem(w, menu, "button");
		pw_attr(w, mu, "type", "button");
		pw_attr(w, mu, "role", "menuitem");
		pw_attr(w, mu, "data-mkt-action", "plugin-uninstall");
		pw_attr(w, mu, "data-plugin-id", p->id);
		pw_attr(w, mu, "data-plugin-name", p->name);
		pw_attr(w, mu, "class", "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-destructive hover:bg-secondary/60 cursor-pointer transition-colors");
		pw_text(w, mu, "Uninstall");
	}
}

static void emit_footer(mkt_patch_writer_t *w, uint16_t parent_id) {
	uint16_t ft = pw_elem(w, parent_id, "footer");
	pw_attr(w, ft, "aria-label", "Marketplace notice");
	pw_attr(w, ft, "data-testid", "marketplace-footer");
	pw_attr(w, ft, "class", "mt-4 border-t border-border/60 pt-5 px-3");

	uint16_t p = pw_elem(w, ft, "p");
	pw_attr(w, p, "data-testid", "third-party-tools-disclaimer");
	pw_attr(w, p, "class", "m-0 text-sm text-muted-foreground leading-relaxed");
	pw_text(w, p,
		"Google does not control the availability or functionality of third party developer tools. "
		"Your data from third party developer tools connected to your Darkmatter instance may be shared with Google. "
		"Google will protect any such data in accordance with the Google Privacy Policy, found here: ");

	uint16_t sp = pw_elem(w, p, "span");
	pw_attr(w, sp, "class", "inline");

	uint16_t link = pw_elem(w, sp, "a");
	pw_attr(w, link, "href", "https://policies.google.com/privacy");
	pw_attr(w, link, "target", "_blank");
	pw_attr(w, link, "rel", "noopener noreferrer");
	pw_attr(w, link, "class", "text-link hover:underline");
	pw_text(w, link, "https://policies.google.com/privacy");
}

static void emit_detail_view(mkt_patch_writer_t *w, uint16_t parent_id,
                             const csg_mkt_state_t *s) {
	int16_t pidx = mkt_find_plugin_idx(s->selected_plugin_id);
	const char *id = s->selected_plugin_id;
	const char *name = s->selected_plugin_id;
	const char *desc = "Darkmatter plugin integration.";
	const char *icon = "";
	const char *section = "Marketplace";
	bool inst = false;
	bool en = false;

	if (pidx >= 0) {
		const csg_mkt_plugin_desc_t *p = &k_mkt_plugins[pidx];
		id = p->id;
		name = p->name;
		desc = p->description;
		icon = p->icon;
		section = p->section_title;
		uint32_t bit = (uint32_t)(1u << (uint32_t)pidx);
		inst = ((s->installed_mask & bit) != 0u);
		en   = ((s->enabled_mask & bit) != 0u);
	} else {
		int16_t fidx = mkt_find_featured_idx(s->selected_plugin_id);
		if (fidx >= 0) {
			const csg_mkt_featured_desc_t *f = &k_mkt_featured[fidx];
			id = f->id;
			name = f->name;
			desc = f->description;
			icon = f->icon;
			section = "Featured";
			inst = ((s->featured_installed_mask & (uint32_t)(1u << (uint32_t)fidx)) != 0u);
			en = inst;
		}
	}

	uint16_t wrap = pw_elem(w, parent_id, "div");
	pw_attr(w, wrap, "class", "flex flex-col gap-5");

	uint16_t brow = pw_elem(w, wrap, "div");
	uint16_t back = pw_elem(w, brow, "button");
	pw_attr(w, back, "type", "button");
	pw_attr(w, back, "data-mkt-action", "detail-back");
	pw_attr(w, back, "class", "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md px-2.5");
	pw_text(w, back, s->active_tab == CSG_MKT_TAB_INSTALLED
		? "<- Back to Installed"
		: "<- Back to Marketplace");

	uint16_t card = pw_elem(w, wrap, "div");
	pw_attr(w, card, "class", "agy-card csg-mkt-card rounded-2xl p-6 flex flex-col gap-4");

	uint16_t head = pw_elem(w, card, "div");
	pw_attr(w, head, "class", "flex flex-wrap items-start justify-between gap-4");

	uint16_t left = pw_elem(w, head, "div");
	pw_attr(w, left, "class", "flex items-center gap-4 min-w-0");

	uint16_t ibox = pw_elem(w, left, "div");
	pw_attr(w, ibox, "class", "flex items-center justify-center flex-shrink-0 overflow-hidden w-14 h-14 rounded-2xl bg-card border border-border");
	if (icon && icon[0] == '/') {
		uint16_t img = pw_elem(w, ibox, "img");
		pw_attr(w, img, "src", icon);
		pw_attr(w, img, "alt", "");
		pw_attr(w, img, "class", "w-full h-full rounded-[inherit] object-contain");
		pw_attr(w, img, "decoding", "async");
		pw_attr(w, img, "referrerpolicy", "no-referrer");
	} else {
		uint16_t fsvg = pw_elem(w, ibox, "svg");
		pw_svg(w, fsvg, k_fallback_icon_svg);
	}

	uint16_t meta = pw_elem(w, left, "div");
	pw_attr(w, meta, "class", "min-w-0 flex flex-col gap-1");
	uint16_t h2 = pw_elem(w, meta, "h2");
	pw_attr(w, h2, "class", "m-0 text-xl font-medium text-foreground truncate");
	pw_text(w, h2, name);

	uint16_t tags = pw_elem(w, meta, "div");
	pw_attr(w, tags, "class", "flex flex-wrap items-center gap-2 text-xs text-muted-foreground");
	uint16_t tsec = pw_elem(w, tags, "span");
	pw_text(w, tsec, section);
	uint16_t tst = pw_elem(w, tags, "span");
	pw_text(w, tst, inst ? (en ? "Installed - Enabled" : "Installed - Disabled") : "Available");

	uint16_t acts = pw_elem(w, head, "div");
	pw_attr(w, acts, "class", "flex items-center gap-2");
	if (inst) {
		uint16_t tb = pw_elem(w, acts, "button");
		pw_attr(w, tb, "type", "button");
		pw_attr(w, tb, "data-mkt-action", "plugin-toggle");
		pw_attr(w, tb, "data-plugin-id", id);
		pw_attr(w, tb, "data-plugin-name", name);
		pw_attr(w, tb, "class", "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-foreground hover:opacity-90 border-none h-8 text-base rounded-lg px-3");
		pw_text(w, tb, en ? "Disable" : "Enable");

		uint16_t ub = pw_elem(w, acts, "button");
		pw_attr(w, ub, "type", "button");
		pw_attr(w, ub, "data-mkt-action", "plugin-uninstall");
		pw_attr(w, ub, "data-plugin-id", id);
		pw_attr(w, ub, "data-plugin-name", name);
		pw_attr(w, ub, "class", "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg px-3");
		pw_text(w, ub, "Uninstall");
	} else {
		uint16_t ib = pw_elem(w, acts, "button");
		pw_attr(w, ib, "type", "button");
		pw_attr(w, ib, "data-mkt-action", "card-install");
		pw_attr(w, ib, "data-plugin-id", id);
		pw_attr(w, ib, "data-plugin-name", name);
		pw_attr(w, ib, "class", "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3.5");
		uint16_t iw = pw_elem(w, ib, "span");
		pw_attr(w, iw, "class", "shrink-0 flex items-center");
		uint16_t isvg = pw_elem(w, iw, "svg");
		pw_svg(w, isvg, k_plus_svg_16);
		pw_text(w, ib, "Install");
	}

	uint16_t dp = pw_elem(w, card, "p");
	pw_attr(w, dp, "class", "m-0 text-sm text-muted-foreground leading-relaxed");
	pw_text(w, dp, desc);
}

static void emit_installed_view(mkt_patch_writer_t *w, uint16_t parent_id,
                                const csg_mkt_state_t *s) {
	uint8_t matches[CSG_MKT_DEFAULT_PLUGINS];
	uint8_t match_count = 0u;
	bool has_q = (s->query[0] != '\0');

	for (uint8_t i = 0u; i < CSG_MKT_DEFAULT_PLUGINS; i++) {
		uint32_t bit = (uint32_t)(1u << (uint32_t)i);
		if ((s->installed_mask & bit) == 0u) continue;
		const csg_mkt_plugin_desc_t *p = &k_mkt_plugins[i];
		if (has_q && !mkt_contains_ci(p->name, s->query) &&
		    !mkt_contains_ci(p->description, s->query) &&
		    !mkt_contains_ci(p->id, s->query)) {
			continue;
		}
		matches[match_count++] = i;
	}

	if (match_count == 0u) {
		uint16_t empty = pw_elem(w, parent_id, "div");
		pw_attr(w, empty, "class", "px-3 py-12 flex flex-col items-start gap-2");

		uint16_t t = pw_elem(w, empty, "p");
		pw_attr(w, t, "class", "m-0 text-base font-medium text-foreground");
		pw_text(w, t, has_q ? "No matching installed plugins" : "No plugins installed yet");

		uint16_t d = pw_elem(w, empty, "p");
		pw_attr(w, d, "class", "m-0 text-sm text-muted-foreground");
		pw_text(w, d, has_q
			? "Try a different search query or browse the Marketplace."
			: "Install plugins from the Marketplace to connect tools and MCP servers.");

		uint16_t cta = pw_elem(w, empty, "button");
		pw_attr(w, cta, "type", "button");
		pw_attr(w, cta, "data-mkt-action", "switch-tab");
		pw_attr(w, cta, "data-tab", "browse");
		pw_attr(w, cta, "class", "mt-2 agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-foreground border-none h-7 text-sm rounded-md px-3");
		pw_text(w, cta, "Browse Marketplace");
		return;
	}

	uint16_t sec = pw_elem(w, parent_id, "section");
	pw_attr(w, sec, "aria-label", "Installed plugins");
	pw_attr(w, sec, "class", "flex flex-col gap-3");

	uint16_t hrow = pw_elem(w, sec, "div");
	pw_attr(w, hrow, "class", "px-3 flex items-center justify-between");
	char heading[32];
	size_t hp = 0u;
	heading[0] = '\0';
	(void)mkt_append(heading, sizeof(heading), &hp, "Installed (");
	(void)mkt_append_u8(heading, sizeof(heading), &hp, match_count);
	(void)mkt_append(heading, sizeof(heading), &hp, ")");
	uint16_t h2 = pw_elem(w, hrow, "h2");
	pw_attr(w, h2, "class", "m-0 text-base font-medium text-foreground");
	pw_text(w, h2, heading);

	uint16_t grid = pw_elem(w, sec, "div");
	pw_attr(w, grid, "class", "grid grid-cols-1 gap-3");

	for (uint8_t k = 0u; k < match_count; k++) {
		uint8_t i = matches[k];
		const csg_mkt_plugin_desc_t *p = &k_mkt_plugins[i];
		bool en = ((s->enabled_mask & (uint32_t)(1u << (uint32_t)i)) != 0u);

		uint16_t card = pw_elem(w, grid, "div");
		pw_attr(w, card, "class", "agy-card csg-mkt-card relative isolate rounded-xl transition-colors");
		pw_attr(w, card, "data-testid", "customization-card");
		pw_attr(w, card, "data-card-name", p->name);
		pw_attr(w, card, "data-plugin-id", p->id);

		uint16_t row = pw_elem(w, card, "div");
		pw_attr(w, row, "class", "flex items-center gap-3 min-h-[72px]");

		uint16_t ibox = pw_elem(w, row, "div");
		pw_attr(w, ibox, "class", "flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl");
		if (p->icon && p->icon[0] == '/') {
			uint16_t img = pw_elem(w, ibox, "img");
			pw_attr(w, img, "src", p->icon);
			pw_attr(w, img, "alt", "");
			pw_attr(w, img, "class", "w-full h-full rounded-[inherit] object-contain");
			pw_attr(w, img, "decoding", "sync");
			pw_attr(w, img, "referrerpolicy", "no-referrer");
		} else {
			uint16_t fsvg = pw_elem(w, ibox, "svg");
			pw_svg(w, fsvg, k_fallback_icon_svg);
		}

		uint16_t info = pw_elem(w, row, "div");
		pw_attr(w, info, "class", "flex-1 min-w-0 flex flex-col gap-0.5 pr-2");
		uint16_t top = pw_elem(w, info, "div");
		pw_attr(w, top, "class", "flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0");
		uint16_t lnk = pw_elem(w, top, "a");
		pw_href_plugin(w, lnk, p->id);
		pw_attr(w, lnk, "data-mkt-action", "open-detail");
		pw_attr(w, lnk, "data-plugin-id", p->id);
		pw_attr(w, lnk, "data-plugin-name", p->name);
		pw_attr(w, lnk, "class", "font-medium text-foreground truncate no-underline hover:underline");
		pw_text(w, lnk, p->name);

		uint16_t badge = pw_elem(w, top, "span");
		pw_attr(w, badge, "class", "text-xs text-muted-foreground");
		pw_text(w, badge, en ? "Enabled" : "Disabled");

		uint16_t desc = pw_elem(w, info, "div");
		pw_attr(w, desc, "class", "csg-mkt-card-desc text-muted-foreground");
		pw_attr(w, desc, "title", p->description);
		pw_text(w, desc, p->description);

		uint16_t acts = pw_elem(w, row, "div");
		pw_attr(w, acts, "class", "relative z-10 flex-shrink-0 flex items-center gap-1.5");

		uint16_t tb = pw_elem(w, acts, "button");
		pw_attr(w, tb, "type", "button");
		pw_attr(w, tb, "data-mkt-action", "plugin-toggle");
		pw_attr(w, tb, "data-plugin-id", p->id);
		pw_attr(w, tb, "data-plugin-name", p->name);
		pw_attr(w, tb, "class", en
			? "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-secondary text-foreground hover:opacity-90 border-none h-7 text-xs rounded-md px-2.5"
			: "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 border-none h-7 text-xs rounded-md px-2.5");
		pw_text(w, tb, en ? "Disable" : "Enable");

		uint16_t ub = pw_elem(w, acts, "button");
		pw_attr(w, ub, "type", "button");
		pw_attr(w, ub, "data-mkt-action", "plugin-uninstall");
		pw_attr(w, ub, "data-plugin-id", p->id);
		pw_attr(w, ub, "data-plugin-name", p->name);
		pw_attr(w, ub, "class", "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none h-7 text-xs rounded-md px-2");
		pw_text(w, ub, "Uninstall");
	}
}

static void emit_browse_view(mkt_patch_writer_t *w, uint16_t parent_id,
                             const csg_mkt_state_t *s) {
	bool has_q = (s->query[0] != '\0');
	if (!has_q && s->filter_category == CSG_MKT_CAT_ALL) {
		emit_featured_carousel(w, parent_id, s);
	}

	static const struct {
		csg_mkt_category_t cat;
		const char        *slug;
		const char        *title;
	} k_secs[CSG_MKT_DEFAULT_SECS] = {
		{ CSG_MKT_CAT_GOOGLE_WORKSPACE,  "google-workspace",  "Google Workspace" },
		{ CSG_MKT_CAT_BUILD_WITH_GOOGLE, "build-with-google", "Build with Google" },
	};

	uint8_t total_cards = 0u;
	for (size_t si = 0u; si < CSG_MKT_DEFAULT_SECS; si++) {
		if (s->filter_category != CSG_MKT_CAT_ALL && s->filter_category != k_secs[si].cat) {
			continue;
		}
		uint8_t ids[CSG_MKT_DEFAULT_PLUGINS];
		uint8_t count = 0u;
		for (uint8_t pi = 0u; pi < CSG_MKT_DEFAULT_PLUGINS; pi++) {
			const csg_mkt_plugin_desc_t *p = &k_mkt_plugins[pi];
			if (p->category != k_secs[si].cat) continue;
			if (has_q && !mkt_contains_ci(p->name, s->query) &&
			    !mkt_contains_ci(p->description, s->query) &&
			    !mkt_contains_ci(p->id, s->query)) {
				continue;
			}
			ids[count++] = pi;
		}
		if (count == 0u) continue;
		total_cards = (uint8_t)(total_cards + count);

		uint16_t sec = pw_elem(w, parent_id, "section");
		pw_attr(w, sec, "aria-label", k_secs[si].title);
		pw_attr(w, sec, "class", "flex flex-col gap-3");

		uint16_t hdr = pw_elem(w, sec, "div");
		pw_attr(w, hdr, "class", "px-3 flex flex-col gap-0.5");
		uint16_t h2 = pw_elem(w, hdr, "h2");
		pw_attr(w, h2, "class", "m-0 text-base font-medium text-foreground");
		pw_text(w, h2, k_secs[si].title);

		const char *sdesc = csg_uikit_marketplace_shelf_desc(k_secs[si].slug);
		if (sdesc[0] != '\0') {
			uint16_t sp = pw_elem(w, hdr, "p");
			pw_attr(w, sp, "class", "m-0 text-xs text-muted-foreground");
			pw_text(w, sp, sdesc);
		}

		/* Mobile 1-column, >= sm 2-column responsive grid */
		uint16_t grid = pw_elem(w, sec, "div");
		pw_attr(w, grid, "class", "grid grid-cols-1 sm:grid-cols-2 gap-3");

		for (uint8_t ci = 0u; ci < count; ci++) {
			uint8_t pi = ids[ci];
			uint32_t bit = (uint32_t)(1u << (uint32_t)pi);
			bool inst = ((s->installed_mask & bit) != 0u);
			bool en   = ((s->enabled_mask & bit) != 0u);
			bool menu = (s->open_card_menu_idx == (int16_t)pi);
			emit_plugin_card(w, grid, &k_mkt_plugins[pi], inst, en, menu);
		}
	}

	if (total_cards == 0u) {
		uint16_t empty = pw_elem(w, parent_id, "div");
		pw_attr(w, empty, "class", "px-3 py-12");
		uint16_t p1 = pw_elem(w, empty, "p");
		pw_attr(w, p1, "class", "m-0 text-base text-foreground");
		pw_text(w, p1, "No plugins found");
		uint16_t p2 = pw_elem(w, empty, "p");
		pw_attr(w, p2, "class", "m-0 mt-1 text-sm text-muted-foreground");
		pw_text(w, p2, "Try clearing your search or category filter.");
	}

	emit_footer(w, parent_id);
}

uint32_t csg_uikit_marketplace_emit_patch(
	const csg_mkt_state_t *state,
	uint8_t               *out_buf,
	uint32_t               out_cap
) {
	if (!state || !out_buf || out_cap == 0u) return 0u;

	mkt_patch_writer_t w;
	w.buf      = out_buf;
	w.cap      = out_cap;
	w.len      = 0u;
	w.next_id  = 1u;
	w.overflow = false;

	pw_clear(&w);

	uint16_t root = pw_elem(&w, 0u, "div");
	pw_attr(&w, root, "class", "flex-1 min-h-0 min-w-0 overflow-y-auto custom-scrollbar flex flex-col bg-background");

	emit_header(&w, root, state);

	uint16_t body = pw_elem(&w, root, "div");
	pw_attr(&w, body, "class", "w-full max-w-4xl mx-auto px-4 sm:px-8 pb-20 flex flex-col gap-6");

	if (state->notice[0] != '\0') {
		uint16_t notice = pw_elem(&w, body, "div");
		pw_attr(&w, notice, "role", "status");
		pw_attr(&w, notice, "class", "px-3 py-2 rounded-lg bg-secondary/70 border border-border text-xs text-foreground");
		pw_text(&w, notice, state->notice);
	}

	if (state->selected_plugin_id[0] != '\0') {
		emit_detail_view(&w, body, state);
	} else if (state->active_tab == CSG_MKT_TAB_INSTALLED) {
		emit_installed_view(&w, body, state);
	} else {
		emit_browse_view(&w, body, state);
	}

	return w.overflow ? 0u : w.len;
}

uint32_t csg_uikit_marketplace_emit_default(uint8_t *out_buf, uint32_t out_cap) {
	csg_mkt_state_t st;
	csg_uikit_marketplace_state_init(&st);
	return csg_uikit_marketplace_emit_patch(&st, out_buf, out_cap);
}
