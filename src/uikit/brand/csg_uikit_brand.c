#include "uikit/brand/csg_uikit_brand.h"

#include <string.h>

/*
 * Static-const brand & identity surface descriptor.
 * Every rect is grounded in parity/dom/geometry.json (viewport 1829x983) or
 * the captured Electron splash window definitions in parity/reverse/asar/dist/.
 * Zero heap allocation, zero idle timers, static const data only.
 */

#include "uikit/brand/csg_uikit_brand_data.inc"

static const csg_uikit_node_t k_brand_nodes[] = {
	/* Logical brand container */
	{
		CSG_BRAND_NODE_ROOT, 0, "div", "csg-brand-root",
		"csg-brand-root", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* main.js@12054538 EIe: header logo mark + chevron dropdown trigger (replaces "Antigravity" text wordmark) */
	{
		CSG_BRAND_NODE_APP_LOGO_TRIGGER, CSG_BRAND_NODE_ROOT, "button", "app-logo-menu-trigger",
		"csg-app-logo-menu-trigger shrink-0 ml-1 mr-1 pl-1 pr-0.5 h-7 flex items-center rounded-lg text-secondary-foreground cursor-pointer outline-none",
		"",
		12.0f, 6.0f, 42.0f, 28.0f, CSG_BRAND_EV_OPEN_APP_LOGO_MENU, CSG_BRAND_EVMASK_CLICK
	},
	/* Fz (AntigravityIcon, viewBox 0 0 180 180) size=22 inside app-logo-menu-trigger */
	{
		CSG_BRAND_NODE_APP_LOGO_MARK, CSG_BRAND_NODE_APP_LOGO_TRIGGER, "svg", "app-logo-menu-mark",
		"csg-brand-mark-header", "",
		16.0f, 9.0f, 22.0f, 22.0f, 0, 0
	},
	/* p0a (KeyboardArrowDownIcon, viewBox 0 -960 960 960) size=14 inside app-logo-menu-trigger */
	{
		CSG_BRAND_NODE_APP_LOGO_CHEVRON, CSG_BRAND_NODE_APP_LOGO_TRIGGER, "svg", "app-logo-menu-chevron",
		"csg-brand-chevron-header", "",
		38.0f, 13.0f, 14.0f, 14.0f, 0, 0
	},
	/* geom[788] home-greeting container (835.1, 312.5, 407.9x168) - coordinated with @ui-shell */
	{
		CSG_BRAND_NODE_HOME_GREETING, CSG_BRAND_NODE_ROOT, "div", "home-greeting",
		"flex flex-col items-center select-none", "",
		835.1f, 312.5f, 407.9f, 168.0f, 0, 0
	},
	/* geom[789] Antigravity watermark SVG (983, 312.5, 112x112, opacity 0.15 dark / 0.2 light, svg_icons.json[72]) */
	{
		CSG_BRAND_NODE_HOME_GREETING_MARK, CSG_BRAND_NODE_HOME_GREETING, "svg", "home-greeting-mark",
		"home-greeting-mark text-foreground transition-all", "",
		983.0f, 312.5f, 112.0f, 112.0f, 0, 0
	},
	/* main.js @11338877 full-color 18x18 titlebar mark (P$a, viewBox 0 0 96 96) */
	{
		CSG_BRAND_NODE_TITLEBAR_COLOR_MARK, CSG_BRAND_NODE_ROOT, "svg", "brand-titlebar-color-mark",
		"csg-brand-mark-color-18 !h-[18px] !w-[18px] shrink-0 mx-2", "",
		8.0f, 11.0f, 18.0f, 18.0f, CSG_BRAND_EV_NEW_CONVERSATION_MARK, CSG_BRAND_EVMASK_CLICK
	},
	/* parity/reverse/asar/dist/loadingOverlay.js full-viewport splash */
	{
		CSG_BRAND_NODE_LOADING_SPLASH, CSG_BRAND_NODE_ROOT, "div", "brand-loading-splash",
		"csg-loading-splash", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* parity/reverse/asar/dist/loadingOverlay.js centered 64x64 logo (viewBox 0 0 180 180) */
	{
		CSG_BRAND_NODE_LOADING_SPLASH_LOGO, CSG_BRAND_NODE_LOADING_SPLASH, "svg", "brand-loading-splash-logo",
		"csg-loading-splash-logo", "",
		882.5f, 459.5f, 64.0f, 64.0f, 0, 0
	},
	/* parity/reverse/asar/dist/provisionSplash.js 380x150 frameless WSL provisioning splash */
	{
		CSG_BRAND_NODE_PROVISION_SPLASH, CSG_BRAND_NODE_ROOT, "div", "brand-provision-splash",
		"csg-provision-splash", "Setting up WSL",
		0.0f, 0.0f, 380.0f, 150.0f, 0, 0
	},
	/* parity/reverse/asar/dist/provisionSplash.js 22x22 spinner */
	{
		CSG_BRAND_NODE_PROVISION_SPINNER, CSG_BRAND_NODE_PROVISION_SPLASH, "div", "brand-provision-spinner",
		"csg-provision-spinner", "",
		179.0f, 40.0f, 22.0f, 22.0f, 0, 0
	}
};

/*
 * Captured brand CSS tokens from parity/css/custom_properties.json,
 * parity/reverse/bundles/main.js @11481593, and parity/reverse/asar/dist/.
 */
static const csg_uikit_token_t k_brand_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--sidebar",                 "#111114" },
	{ "--brand-mark-opacity-dark", "0.15" },
	{ "--brand-mark-opacity-light","0.2" },
	{ "--brand-mark-mask",         "linear-gradient(rgb(0, 0, 0) 35%, transparent 100%)" },
	{ "--brand-mark-size",         "112px" },
	{ "--brand-mark-size-compact", "64px" },
	{ "--brand-splash-logo-size",  "64px" },
	{ "--csg-family-icon-size",    "14px" },
	{ "--csg-family-icon-gap",     "6px" },
	{ "--brand-provision-bg-dark", "#131313" },
	{ "--brand-provision-fg-dark", "#FAFAFA" },
	{ "--brand-provision-sub-dark","#9A9A9A" },
	{ "--brand-provision-bg-light","#FAFAFA" },
	{ "--brand-provision-fg-light","#383A42" },
	{ "--brand-provision-sub-light","#6B6E76" },
	{ "--font-sans",               "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" }
};

static const csg_uikit_event_binding_t k_brand_events[] = {
	{ CSG_BRAND_EV_NEW_CONVERSATION_MARK, "click", "brand.new_conversation" },
	{ CSG_BRAND_EV_OPEN_APP_LOGO_MENU,    "click", "brand.open_app_logo_menu" }
};

static const csg_uikit_surface_t k_brand_surface = {
	"brand",
	k_brand_nodes,
	sizeof(k_brand_nodes) / sizeof(k_brand_nodes[0]),
	k_brand_tokens,
	sizeof(k_brand_tokens) / sizeof(k_brand_tokens[0]),
	k_brand_events,
	sizeof(k_brand_events) / sizeof(k_brand_events[0])
};

static const csg_uikit_brand_desc_t k_brand_desc = {
	&k_brand_surface,
	k_brand_assets,
	sizeof(k_brand_assets) / sizeof(k_brand_assets[0]),
	"Antigravity",
	"2.43.1",
	"antigravity-app.desktop",
	"csg-brand-mark",
	"csg-icon-72"
};

const csg_uikit_surface_t *csg_uikit_brand_surface(void) {
	return &k_brand_surface;
}

const csg_uikit_brand_desc_t *csg_uikit_brand_descriptor(void) {
	return &k_brand_desc;
}

const csg_uikit_brand_asset_t *csg_uikit_brand_find_asset(const char *id_or_url) {
	if (!id_or_url) return NULL;
	for (size_t i = 0; i < k_brand_desc.asset_count; i++) {
		if (strcmp(k_brand_assets[i].id, id_or_url) == 0 ||
		    strcmp(k_brand_assets[i].url, id_or_url) == 0 ||
		    strcmp(k_brand_assets[i].sprite_id, id_or_url) == 0) {
			return &k_brand_assets[i];
		}
	}
	return NULL;
}

const csg_uikit_node_t *csg_uikit_brand_find_node(uint16_t id) {
	for (size_t i = 0; i < k_brand_surface.node_count; i++) {
		if (k_brand_nodes[i].id == id) {
			return &k_brand_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_brand_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_brand_surface.token_count; i++) {
		if (strcmp(k_brand_tokens[i].css_var, css_var) == 0) {
			return k_brand_tokens[i].value;
		}
	}
	return NULL;
}
