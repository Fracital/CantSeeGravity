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
	/* Root container in web/ui/brand/surfaces.html */
	{
		CSG_BRAND_NODE_ROOT, 0, "div", "root",
		"", "",
		0.00f, 0.00f, 1829.00f, 983.00f, 0, 0
	},
	/* main.js@12054538 EIe: header logo mark + chevron dropdown trigger */
	{
		CSG_BRAND_NODE_APP_LOGO_TRIGGER, CSG_BRAND_NODE_ROOT, "button", "app-logo-menu-trigger",
		"csg-app-logo-menu-trigger shrink-0 ml-1 mr-1 pl-1 pr-0.5 h-7 flex items-center rounded-lg text-secondary-foreground cursor-pointer outline-none",
		"",
		0.00f, 0.00f, 55.70f, 31.00f, CSG_BRAND_EV_OPEN_APP_LOGO_MENU, CSG_BRAND_EVMASK_CLICK
	},
	/* home-greeting container */
	{
		CSG_BRAND_NODE_HOME_GREETING, CSG_BRAND_NODE_ROOT, "div", "home-greeting",
		"flex flex-col items-center select-none", "",
		0.00f, 31.00f, 1829.00f, 174.44f, 0, 0
	},
	/* Inline SVG defs in web/ui/brand/surfaces.html */
	{ CSG_BRAND_NODE_SVG_MASK0, CSG_BRAND_NODE_ROOT, "mask", "csg0-mask0_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER0, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter0_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER1, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter1_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER2, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter2_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER3, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter3_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER4, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter4_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER5, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter5_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER6, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter6_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER7, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter7_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER8, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter8_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER9, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter9_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_FILTER10, CSG_BRAND_NODE_ROOT, "filter", "csg0-filter10_f_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_SVG_CLIP0, CSG_BRAND_NODE_ROOT, "clippath", "csg0-clip0_6153_71", "", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BRAND_NODE_STATUS, CSG_BRAND_NODE_ROOT, "div", "status", "", "", 0.00f, 3910.88f, 1829.00f, 18.00f, 0, 0 },
	{ CSG_BRAND_NODE_APP_LOGO_MENU, CSG_BRAND_NODE_ROOT, "div", "app-logo-menu", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{
		CSG_BRAND_NODE_NEW_CONVERSATION_BTN, CSG_BRAND_NODE_ROOT, "button", "app-icon-new-conversation-button",
		"csg-brand-mark-color-18", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_BRAND_EV_NEW_CONVERSATION_MARK, CSG_BRAND_EVMASK_CLICK
	},
	{ CSG_BRAND_NODE_SIDEBAR_HEADER_LOGO, CSG_BRAND_NODE_ROOT, "div", "sidebar-header-logo", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

/*
 * Captured brand CSS tokens synced with web/ui/brand/brand.css & parity/css/custom_properties.json.
 */
static const csg_uikit_token_t k_brand_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--sidebar",                 "#111114" }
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
