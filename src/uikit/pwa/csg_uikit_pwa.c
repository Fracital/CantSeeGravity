#include "uikit/pwa/csg_uikit_pwa.h"

#include <stddef.h>

static const csg_uikit_node_t k_pwa_nodes[] = {
	{
		CSG_PWA_NODE_ROOT, 0, "div", "csg-pwa-root",
		"csg-pwa-root", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_PWA_NODE_INSTALL_BTN, CSG_PWA_NODE_ROOT, "button", "csg-pwa-install-btn",
		"agy-tabstrip-action agy-tabstrip-install-btn", "",
		1683.0f, 3.0f, 30.0f, 30.0f, CSG_PWA_EV_INSTALL, 1u
	},
	{
		CSG_PWA_NODE_INSTALL_GLYPH, CSG_PWA_NODE_INSTALL_BTN, "svg", "csg-pwa-install-glyph",
		"csg-pwa-install-glyph", "",
		1690.0f, 10.0f, 16.0f, 16.0f, 0, 0
	},
	{
		CSG_PWA_NODE_INSTALL_TESTID, CSG_PWA_NODE_ROOT, "button", "window-control-install",
		"agy-tabstrip-action agy-tabstrip-install-btn", "",
		1683.0f, 3.0f, 30.0f, 30.0f, CSG_PWA_EV_INSTALL, 1u
	}
};

static const csg_uikit_token_t k_pwa_tokens[] = {
	{ "--agy-tabstrip-h", "36px" },
	{ "--agy-tabstrip-surface-hover", "rgba(255, 255, 255, 0.14)" }
};

static const csg_uikit_event_binding_t k_pwa_events[] = {
	{ CSG_PWA_EV_INSTALL, "click", "chrome.pwa.install" }
};

static const csg_uikit_surface_t k_pwa_surface = {
	"pwa",
	k_pwa_nodes,
	sizeof(k_pwa_nodes) / sizeof(k_pwa_nodes[0]),
	k_pwa_tokens,
	sizeof(k_pwa_tokens) / sizeof(k_pwa_tokens[0]),
	k_pwa_events,
	sizeof(k_pwa_events) / sizeof(k_pwa_events[0])
};

const csg_uikit_surface_t *csg_uikit_pwa_surface(void) {
	return &k_pwa_surface;
}

static const csg_pwa_icon_spec_t CSG_PWA_ICONS[] = {
	{ "/pwa/icons/icon-192x192.png", 192u, 192u, "image/png", "any" },
	{ "/pwa/icons/icon-512x512.png", 512u, 512u, "image/png", "any" },
	{ "/pwa/icons/icon-maskable-192x192.png", 192u, 192u, "image/png", "maskable" },
	{ "/pwa/icons/icon-maskable-512x512.png", 512u, 512u, "image/png", "maskable" }
};

static const csg_pwa_manifest_spec_t CSG_PWA_MANIFEST = {
	"Antigravity",
	"Antigravity",
	"/",
	"/",
	"standalone",
	"any",
	"#0c1f17",
	"#0c1f17",
	CSG_PWA_ICONS,
	sizeof(CSG_PWA_ICONS) / sizeof(CSG_PWA_ICONS[0])
};

static const char *const CSG_PWA_PRECACHE[] = {
	"/",
	"/index.html",
	"/shell_append.css",
	"/shell_hydrate.js",
	"/styles.css",
	"/csg_runtime.js",
	"/cantseegravity.wasm",
	"/holiday_snow.js",
	"/pwa/pwa_install.js",
	"/pwa/pwa_install.css",
	"/assets/css/first-paint.css",
	"/assets/css/jetbox.css",
	"/manifest.webmanifest",
	"/favicon.ico",
	"/apple-touch-icon.png",
	"/pwa/icons/icon-192x192.png",
	"/pwa/icons/icon-512x512.png",
	"/pwa/icons/icon-maskable-192x192.png",
	"/pwa/icons/icon-maskable-512x512.png",
	"/pwa/icons/favicon-32x32.png",
	"/pwa/icons/install-glyph.svg"
};

void csg_pwa_state_init(csg_pwa_state_t *st, bool is_secure_context, bool is_standalone) {
	if (!st) return;
	st->secure_context = is_secure_context;
	st->sw_registered = false;
	st->has_deferred_prompt = false;
	st->installed = is_standalone;
	st->prompt_invocations = 0u;
	st->last_outcome = CSG_PWA_OUTCOME_NONE;
}

bool csg_pwa_can_register_sw(const csg_pwa_state_t *st) {
	return st != NULL && st->secure_context;
}

bool csg_pwa_mark_sw_registered(csg_pwa_state_t *st) {
	if (!st || !st->secure_context) return false;
	st->sw_registered = true;
	return true;
}

void csg_pwa_on_before_install_prompt(csg_pwa_state_t *st) {
	if (!st || st->installed) return;
	st->has_deferred_prompt = true;
}

csg_pwa_outcome_t csg_pwa_trigger_install(csg_pwa_state_t *st, bool user_accepted) {
	if (!st) return CSG_PWA_OUTCOME_UNAVAILABLE;
	if (st->installed) {
		st->last_outcome = CSG_PWA_OUTCOME_ALREADY_INSTALLED;
		return st->last_outcome;
	}
	if (!st->has_deferred_prompt) {
		st->last_outcome = CSG_PWA_OUTCOME_UNAVAILABLE;
		return st->last_outcome;
	}
	st->has_deferred_prompt = false;
	st->prompt_invocations += 1u;
	if (user_accepted) {
		st->installed = true;
		st->last_outcome = CSG_PWA_OUTCOME_ACCEPTED;
	} else {
		st->last_outcome = CSG_PWA_OUTCOME_DISMISSED;
	}
	return st->last_outcome;
}

void csg_pwa_on_app_installed(csg_pwa_state_t *st) {
	if (!st) return;
	st->has_deferred_prompt = false;
	st->installed = true;
}

const csg_pwa_manifest_spec_t *csg_pwa_manifest_spec(void) {
	return &CSG_PWA_MANIFEST;
}

const char *csg_pwa_cache_name(void) {
	return "csg-pwa-v2";
}

const char *const *csg_pwa_precache_urls(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(CSG_PWA_PRECACHE) / sizeof(CSG_PWA_PRECACHE[0]);
	}
	return CSG_PWA_PRECACHE;
}

csg_pwa_button_geom_t csg_pwa_install_button_geom(void) {
	/* Matches src/uikit/chrome/csg_uikit_chrome.c CSG_CHROME_NODE_PWA_INSTALL_BTN (left of x=1733). */
	csg_pwa_button_geom_t g = {
		1697.0f,
		5.0f,
		30.0f,
		30.0f,
		15.0f,
		1718u,
		"csg-pwa-install-btn",
		"window-control-install"
	};
	return g;
}
