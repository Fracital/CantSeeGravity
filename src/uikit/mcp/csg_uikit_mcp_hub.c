#include "csg_uikit_mcp_hub.h"

#include "web/csg_vdom.h"

#include <string.h>

#define MH_EV_MASK_CLICK ((uint8_t)(1u << (uint8_t)CSG_EV_CLICK))
#define MH_EV_MASK_INPUT ((uint8_t)(1u << (uint8_t)CSG_EV_INPUT))

/* T-Mobile Velvet palette tokens. Static const, zero heap allocation. */
static const csg_uikit_token_t k_mh_tokens[] = {
	{ "--dm-mh-bg",      CSG_MH_COLOR_BG },
	{ "--dm-mh-surface", CSG_MH_COLOR_SURFACE },
	{ "--dm-mh-card",    CSG_MH_COLOR_CARD },
	{ "--dm-mh-accent",  CSG_MH_COLOR_ACCENT },
	{ "--dm-mh-text",    CSG_MH_COLOR_TEXT },
	{ "--dm-mh-muted",   CSG_MH_COLOR_MUTED },
	{ "--dm-mh-ok",      CSG_MH_COLOR_OK },
};

static const csg_uikit_event_binding_t k_mh_events[] = {
	{ CSG_MH_EV_SEARCH_INPUT,    "input",   "search-input" },
	{ CSG_MH_EV_FILTER_SELECT,   "click",   "filter-select" },
	{ CSG_MH_EV_CARD_CONNECT,    "click",   "card-connect" },
	{ CSG_MH_EV_CARD_DISCONNECT, "click",   "card-disconnect" },
	{ CSG_MH_EV_CARD_MANAGE,     "click",   "card-manage" },
	{ CSG_MH_EV_DRAWER_CLOSE,    "click",   "drawer-close" },
	{ CSG_MH_EV_DRAWER_TAB,      "click",   "drawer-tab" },
	{ CSG_MH_EV_OS_SELECT,       "click",   "os-select" },
	{ CSG_MH_EV_REFRESH_ALL,     "click",   "refresh-all" },
	{ CSG_MH_EV_MODAL_OPEN,      "click",   "modal-open" },
	{ CSG_MH_EV_MODAL_CLOSE,     "click",   "modal-close" },
	{ CSG_MH_EV_MODAL_TAB,       "click",   "modal-tab" },
	{ CSG_MH_EV_ESCAPE,          "keydown", "escape" },
};

static const csg_uikit_node_t k_mh_nodes[] = {
	{ 1u,  0u, "section", "csg-mcp-hub-root",     "csg-mh-root",          NULL,                        0.0f, 0.0f, 1120.0f, 760.0f, 0u,                    0u },
	{ 2u,  1u, "div",     NULL,                   "csg-mh-container",     NULL,                        0.0f, 0.0f, 1120.0f, 760.0f, 0u,                    0u },
	{ 3u,  2u, "header",  NULL,                   "csg-mh-header",        NULL,                        0.0f, 0.0f, 1072.0f, 96.0f,  0u,                    0u },
	{ 4u,  3u, "h1",      "csg-mh-title",         "csg-mh-title",         "MCP Hub",                   0.0f, 0.0f, 240.0f,  32.0f,  0u,                    0u },
	{ 5u,  3u, "input",   "csg-mh-search",        "csg-mh-search-input",  NULL,                        0.0f, 0.0f, 480.0f,  40.0f,  CSG_MH_EV_SEARCH_INPUT, MH_EV_MASK_INPUT },
	{ 6u,  2u, "div",     "csg-mh-status-bar",    "csg-mh-status-bar",    NULL,                        0.0f, 0.0f, 1072.0f, 56.0f,  0u,                    0u },
	{ 7u,  6u, "button",  "csg-mh-refresh-btn",   "csg-mh-btn",           "Refresh All",               0.0f, 0.0f, 120.0f,  36.0f,  CSG_MH_EV_REFRESH_ALL,  MH_EV_MASK_CLICK },
	{ 8u,  6u, "button",  "csg-mh-add-btn",       "csg-mh-btn-primary",   "Add Custom MCP",            0.0f, 0.0f, 148.0f,  36.0f,  CSG_MH_EV_MODAL_OPEN,   MH_EV_MASK_CLICK },
	{ 9u,  2u, "div",     "csg-mh-featured-grid", "csg-mh-featured-grid", NULL,                        0.0f, 0.0f, 1072.0f, 212.0f, 0u,                    0u },
	{ 10u, 2u, "div",     "csg-mh-eco-grid",      "csg-mh-eco-grid",      NULL,                        0.0f, 0.0f, 1072.0f, 200.0f, 0u,                    0u },
};

static const csg_uikit_surface_t k_mh_surface = {
	"mcp-hub",
	k_mh_nodes,
	sizeof(k_mh_nodes) / sizeof(k_mh_nodes[0]),
	k_mh_tokens,
	sizeof(k_mh_tokens) / sizeof(k_mh_tokens[0]),
	k_mh_events,
	sizeof(k_mh_events) / sizeof(k_mh_events[0]),
};

static const csg_mh_filter_desc_t k_mh_filters[CSG_MH_FILTER_COUNT] = {
	{ CSG_MH_FILTER_ALL,                 "all",                 "All" },
	{ CSG_MH_FILTER_CONNECTED,           "connected",           "Connected" },
	{ CSG_MH_FILTER_REVERSE_ENGINEERING, "reverse-engineering", "Reverse Engineering" },
	{ CSG_MH_FILTER_GAME_DEV,            "game-dev",            "Game Dev" },
	{ CSG_MH_FILTER_INFRA_OPS,           "infra-ops",           "Infra & Ops" },
	{ CSG_MH_FILTER_DATABASES,           "databases",           "Databases" },
	{ CSG_MH_FILTER_BROWSER_WEB,         "browser-web",         "Browser & Web" },
	{ CSG_MH_FILTER_LOCAL,               "local",               "Local" },
};

static const char k_icon_ida[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path d=\"M12 2L20.5 7v10L12 22 3.5 17V7L12 2z\" fill=\"#f97316\" fill-opacity=\"0.16\" stroke=\"#f97316\" stroke-width=\"1.6\"></path>"
	"<path d=\"M12 6.2L16.8 9v6L12 17.8 7.2 15V9L12 6.2z\" fill=\"#f97316\" fill-opacity=\"0.24\" stroke=\"#fb923c\" stroke-width=\"1.2\"></path>"
	"<path d=\"M9 10.5h6M9 13.5h4\" stroke=\"#fff7ed\" stroke-width=\"1.5\" stroke-linecap=\"round\"></path></svg>";

static const char k_icon_roblox[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path d=\"M6.4 3.4l14.2 3.7-3.7 14.2-14.2-3.7L6.4 3.4z\" fill=\"#ff2d92\" fill-opacity=\"0.18\" stroke=\"#ff2d92\" stroke-width=\"1.6\" stroke-linejoin=\"round\"></path>"
	"<path d=\"M10.7 10.1l3.1.8-.8 3.1-3.1-.8.8-3.1z\" fill=\"#f7f4f8\"></path></svg>";

static const char k_icon_holywisp[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path d=\"M12 2.4l7.6 9.6L12 21.6 4.4 12 12 2.4z\" fill=\"#10b981\" fill-opacity=\"0.16\" stroke=\"#34d399\" stroke-width=\"1.6\" stroke-linejoin=\"round\"></path>"
	"<path d=\"M12 7.5c2.2 2.4 2.4 4.4 0 7.2-2.4-2.8-2.2-4.8 0-7.2z\" fill=\"#34d399\"></path></svg>";

static const char k_icon_github[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path fill=\"#f7f4f8\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" "
	"d=\"M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 "
	"0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-"
	".908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647."
	"35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-"
	"1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 "
	"1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 "
	"0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 "
	"0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z\"></path></svg>";

static const char k_icon_cloudflare[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path d=\"M16.5 17.5H6.2a3.7 3.7 0 01-.3-7.4 5.2 5.2 0 019.9-1.6 3.5 3.5 0 012.7 3.4 2.8 2.8 0 01-2 5.6z\" fill=\"#f38020\"></path>"
	"<path d=\"M18.6 12.2a2.8 2.8 0 00-1.6-.6 3.5 3.5 0 012.4 2.2 2.3 2.3 0 01-.8 3.7h1.6a2.3 2.3 0 00.2-4.6 2.8 2.8 0 00-1.8-.7z\" fill=\"#faae40\"></path></svg>";

static const char k_icon_chrome[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"#34a853\"></circle>"
	"<path d=\"M12 3a9 9 0 018.1 5H12a4 4 0 00-3.5 2L4.9 6.3A9 9 0 0112 3z\" fill=\"#ea4335\"></path>"
	"<path d=\"M20.1 8A9 9 0 0112 21l3.6-6.2A4 4 0 0016 12a4 4 0 00-.4-1.7L20.1 8z\" fill=\"#fbbc05\"></path>"
	"<circle cx=\"12\" cy=\"12\" r=\"4\" fill=\"#ffffff\"></circle>"
	"<circle cx=\"12\" cy=\"12\" r=\"3\" fill=\"#4285f4\"></circle></svg>";

static const char k_icon_postgres[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\">"
	"<path d=\"M16.5 6.5c-1.4-1.4-3.7-2-6.1-1.3-2 .6-3.7 2.2-4.1 4.4-.5 2.7.9 5.5 2.7 6.3.6.3 1.1.3 1.3-.3l.6-1.8c.2-.6.6-.7 1.1-.5.6.3 1 .8 1 1.6v3.1c0 .8.6 1.4 1.4 1.4.9 0 1.6-.7 1.7-1.6l.3-3.1c1.3-.6 2.6-2.3 2.8-4.3.2-1.6-.4-3.1-1.7-3.9z\" fill=\"#336791\" stroke=\"#93c5fd\" stroke-width=\"1.2\" stroke-linejoin=\"round\"></path>"
	"<circle cx=\"11.2\" cy=\"9.8\" r=\"0.9\" fill=\"#f7f4f8\"></circle>"
	"<path d=\"M15.8 11.5c1.1 0 2 .6 2.2 1.6\" stroke=\"#dbeafe\" stroke-width=\"1.1\" stroke-linecap=\"round\"></path></svg>";

static const csg_mh_connector_desc_t k_mh_connectors[CSG_MH_CONNECTOR_COUNT] = {
	{
		0u, "ida-pro", "IDA Pro", "Reverse Engineering",
		CSG_MH_FILTER_REVERSE_ENGINEERING, true, true, "stdio",
		"Decompile, rename symbols, inspect xrefs, and script headless IDB analysis.",
		"Win / Linux / macOS", 8u, k_icon_ida,
		"%APPDATA%\\Hex-Rays\\IDA Pro\\plugins",
		"~/.idapro/plugins",
		"~/Library/Application Support/Hex-Rays/IDA Pro/plugins"
	},
	{
		1u, "roblox-studio", "Roblox Studio", "Game Dev",
		CSG_MH_FILTER_GAME_DEV, true, true, "stdio",
		"Inspect DataModel trees, edit Luau scripts, and drive Studio playtests.",
		"Win / Linux / macOS", 7u, k_icon_roblox,
		"%LOCALAPPDATA%\\Roblox\\Plugins",
		"$XDG_DATA_HOME/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins",
		"~/Documents/Roblox/Plugins"
	},
	{
		2u, "holywisp", "holyWisp", "Infra & Ops",
		CSG_MH_FILTER_INFRA_OPS, true, true, "Same-origin",
		"Manage edge sandboxes, run remote exec, check DNS/TLS, and deploy sites.",
		"Win / Linux / macOS", 12u, k_icon_holywisp,
		"%LOCALAPPDATA%\\holyWisp\\bin\\holywisp-mcp.exe",
		"~/.local/bin/holywisp-mcp",
		"~/.local/bin/holywisp-mcp"
	},
	{
		3u, "github", "GitHub", "Infra & Ops",
		CSG_MH_FILTER_INFRA_OPS, false, false, "HTTP",
		"Read repos, diff pull requests, triage issues, and inspect Actions runs.",
		"Cloud HTTP", 6u, k_icon_github,
		"%APPDATA%\\Darkmatter\\mcp_config.json",
		"~/.config/darkmatter/mcp_config.json",
		"~/Library/Application Support/Darkmatter/mcp_config.json"
	},
	{
		4u, "cloudflare", "Cloudflare", "Infra & Ops",
		CSG_MH_FILTER_INFRA_OPS, false, false, "HTTP",
		"Query DNS zones, inspect Workers logs, manage KV, and purge edge cache.",
		"Cloud HTTP", 5u, k_icon_cloudflare,
		"%APPDATA%\\Darkmatter\\mcp_config.json",
		"~/.config/darkmatter/mcp_config.json",
		"~/Library/Application Support/Darkmatter/mcp_config.json"
	},
	{
		5u, "chrome-devtools", "Chrome DevTools", "Browser & Web",
		CSG_MH_FILTER_BROWSER_WEB, false, true, "stdio",
		"Capture traces, inspect DOM/CSS, monitor network, and evaluate console state.",
		"Win / Linux / macOS", 6u, k_icon_chrome,
		"%APPDATA%\\Darkmatter\\mcp_config.json",
		"~/.config/darkmatter/mcp_config.json",
		"~/Library/Application Support/Darkmatter/mcp_config.json"
	},
	{
		6u, "postgres", "Postgres", "Databases",
		CSG_MH_FILTER_DATABASES, false, true, "stdio",
		"Inspect schemas, run read-only SQL queries, explain plans, and check table stats.",
		"Win / Linux / macOS", 5u, k_icon_postgres,
		"%APPDATA%\\Darkmatter\\mcp_config.json",
		"~/.config/darkmatter/mcp_config.json",
		"~/Library/Application Support/Darkmatter/mcp_config.json"
	},
};

static const char *const k_drawer_tab_labels[CSG_MH_DRAWER_TAB_COUNT] = {
	"Overview",
	"Tools",
	"Auth & Env",
	"Setup",
	"Logs",
	"Permissions",
};

static const char *const k_os_labels[CSG_MH_OS_COUNT] = {
	"Windows",
	"Linux",
	"macOS",
};

/* ---------- Pure helpers (zero malloc) ---------- */

static size_t mh_slen(const char *s) {
	return s ? strlen(s) : 0u;
}

static bool mh_streq(const char *a, const char *b) {
	if (!a || !b) return false;
	return strcmp(a, b) == 0;
}

static char mh_lower_ascii(char c) {
	if (c >= 'A' && c <= 'Z') return (char)(c + ('a' - 'A'));
	return c;
}

static bool mh_contains_ci(const char *hay, const char *needle) {
	if (!needle || needle[0] == '\0') return true;
	if (!hay) return false;
	size_t nlen = strlen(needle);
	for (size_t i = 0u; hay[i] != '\0'; i++) {
		size_t j = 0u;
		while (j < nlen && hay[i + j] != '\0' &&
		       mh_lower_ascii(hay[i + j]) == mh_lower_ascii(needle[j])) {
			j++;
		}
		if (j == nlen) return true;
	}
	return false;
}

static void mh_copy_bounded(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t i = 0u;
	while (i + 1u < cap && src[i] != '\0') {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

static bool mh_append(char *dst, size_t cap, size_t *pos, const char *src) {
	if (!dst || !pos || !src) return false;
	size_t len = strlen(src);
	if (*pos + len + 1u > cap) return false;
	memcpy(dst + *pos, src, len);
	*pos += len;
	dst[*pos] = '\0';
	return true;
}

static bool mh_append_u32(char *dst, size_t cap, size_t *pos, uint32_t v) {
	char tmp[16];
	size_t n = 0u;
	if (v == 0u) {
		tmp[n++] = '0';
	} else {
		while (v > 0u && n < sizeof(tmp)) {
			tmp[n++] = (char)('0' + (v % 10u));
			v /= 10u;
		}
	}
	if (*pos + n + 1u > cap) return false;
	while (n > 0u) {
		dst[(*pos)++] = tmp[--n];
	}
	dst[*pos] = '\0';
	return true;
}

static int16_t mh_find_idx(const char *slug) {
	if (!slug || slug[0] == '\0') return -1;
	for (uint8_t i = 0u; i < CSG_MH_CONNECTOR_COUNT; i++) {
		if (mh_streq(k_mh_connectors[i].slug, slug)) {
			return (int16_t)i;
		}
	}
	return -1;
}

/* ---------- Binary patch writer ---------- */

typedef struct mh_pw {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_id;
	bool     overflow;
} mh_pw_t;

static bool pw_u8(mh_pw_t *w, uint8_t v) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = v;
	return true;
}

static bool pw_u16(mh_pw_t *w, uint16_t v) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((v >> 8) & 0xffu);
	w->buf[w->len++] = (uint8_t)(v & 0xffu);
	return true;
}

static bool pw_bytes(mh_pw_t *w, const char *s, size_t n) {
	if (w->overflow || w->len + (uint32_t)n > w->cap) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, s, n);
	w->len += (uint32_t)n;
	return true;
}

static uint16_t pw_elem(mh_pw_t *w, uint16_t parent_id, const char *tag) {
	uint16_t id = w->next_id++;
	size_t tlen = mh_slen(tag);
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

static void pw_text(mh_pw_t *w, uint16_t id, const char *text) {
	if (!text || text[0] == '\0') return;
	size_t len = strlen(text);
	if (len > 65535u) len = 65535u;
	if (!pw_u8(w, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	(void)pw_u16(w, id);
	(void)pw_u16(w, (uint16_t)len);
	(void)pw_bytes(w, text, len);
}

static void pw_attr(mh_pw_t *w, uint16_t id, const char *key, const char *val) {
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

static void pw_style(mh_pw_t *w, uint16_t id, const char *prop, const char *val) {
	if (!prop || !val) return;
	size_t plen = strlen(prop);
	size_t vlen = strlen(val);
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

static void pw_svg(mh_pw_t *w, uint16_t id, const char *svg_markup) {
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

/* ---------- Public accessors ---------- */

const csg_uikit_surface_t *csg_uikit_mcp_hub_surface(void) {
	return &k_mh_surface;
}

const csg_mh_filter_desc_t *csg_uikit_mcp_hub_filters(size_t *out_count) {
	if (out_count) *out_count = CSG_MH_FILTER_COUNT;
	return k_mh_filters;
}

const csg_mh_connector_desc_t *csg_uikit_mcp_hub_connectors(size_t *out_count) {
	if (out_count) *out_count = CSG_MH_CONNECTOR_COUNT;
	return k_mh_connectors;
}

const csg_mh_connector_desc_t *csg_uikit_mcp_hub_find_connector(const char *slug) {
	int16_t idx = mh_find_idx(slug);
	return idx >= 0 ? &k_mh_connectors[idx] : NULL;
}

/* ---------- State machine ---------- */

void csg_uikit_mcp_hub_state_init(csg_mh_state_t *state) {
	if (!state) return;
	memset(state, 0, sizeof(*state));
	state->active_filter  = CSG_MH_FILTER_ALL;
	state->drawer_tab     = CSG_MH_TAB_OVERVIEW;
	state->active_os      = CSG_MH_OS_LINUX;
	state->connected_mask = 0u;
	state->drawer_open    = false;
	state->modal_open     = false;
	state->modal_tab      = 0u;
	state->latency_ms     = 0u;
}

bool csg_uikit_mcp_hub_handle_event(
	csg_mh_state_t *state,
	uint16_t        event_id,
	const char     *payload
) {
	if (!state) return false;
	switch (event_id) {
	case CSG_MH_EV_SEARCH_INPUT:
		mh_copy_bounded(state->query, sizeof(state->query), payload ? payload : "");
		return true;

	case CSG_MH_EV_FILTER_SELECT:
		if (!payload) return false;
		for (size_t i = 0u; i < CSG_MH_FILTER_COUNT; i++) {
			if (mh_streq(k_mh_filters[i].slug, payload)) {
				state->active_filter = k_mh_filters[i].id;
				return true;
			}
		}
		return false;

	case CSG_MH_EV_CARD_CONNECT: {
		int16_t idx = mh_find_idx(payload);
		if (idx < 0) return false;
		state->connected_mask |= (uint32_t)(1u << (uint32_t)idx);
		return true;
	}

	case CSG_MH_EV_CARD_DISCONNECT: {
		int16_t idx = mh_find_idx(payload);
		if (idx < 0) return false;
		state->connected_mask &= ~(uint32_t)(1u << (uint32_t)idx);
		return true;
	}

	case CSG_MH_EV_CARD_MANAGE: {
		int16_t idx = mh_find_idx(payload);
		if (idx < 0) return false;
		mh_copy_bounded(state->selected_slug, sizeof(state->selected_slug), payload);
		state->drawer_open = true;
		state->drawer_tab  = CSG_MH_TAB_OVERVIEW;
		return true;
	}

	case CSG_MH_EV_DRAWER_CLOSE:
		state->drawer_open = false;
		return true;

	case CSG_MH_EV_DRAWER_TAB:
		if (!payload || payload[0] < '0' || payload[0] > '5') return false;
		state->drawer_tab = (csg_mh_drawer_tab_t)(payload[0] - '0');
		return true;

	case CSG_MH_EV_OS_SELECT:
		if (mh_streq(payload, "windows")) {
			state->active_os = CSG_MH_OS_WINDOWS;
			return true;
		}
		if (mh_streq(payload, "linux")) {
			state->active_os = CSG_MH_OS_LINUX;
			return true;
		}
		if (mh_streq(payload, "macos")) {
			state->active_os = CSG_MH_OS_MACOS;
			return true;
		}
		return false;

	case CSG_MH_EV_REFRESH_ALL:
		return true;

	case CSG_MH_EV_MODAL_OPEN:
		state->modal_open = true;
		if (payload && payload[0] >= '0' && payload[0] <= '3') {
			state->modal_tab = (uint8_t)(payload[0] - '0');
		}
		return true;

	case CSG_MH_EV_MODAL_CLOSE:
		state->modal_open = false;
		return true;

	case CSG_MH_EV_MODAL_TAB:
		if (!payload || payload[0] < '0' || payload[0] > '3') return false;
		state->modal_tab = (uint8_t)(payload[0] - '0');
		return true;

	case CSG_MH_EV_ESCAPE:
		if (state->modal_open) {
			state->modal_open = false;
			return true;
		}
		if (state->drawer_open) {
			state->drawer_open = false;
			return true;
		}
		return false;

	default:
		return false;
	}
}

/* ---------- Patch emitter helpers ---------- */

static bool connector_matches(const csg_mh_state_t *s, const csg_mh_connector_desc_t *c) {
	bool is_conn = ((s->connected_mask & (uint32_t)(1u << (uint32_t)c->index)) != 0u);
	switch (s->active_filter) {
	case CSG_MH_FILTER_ALL:
		break;
	case CSG_MH_FILTER_CONNECTED:
		if (!is_conn) return false;
		break;
	case CSG_MH_FILTER_LOCAL:
		if (!c->is_local) return false;
		break;
	default:
		if (c->filter_cat != s->active_filter) return false;
		break;
	}
	if (s->query[0] != '\0') {
		if (!mh_contains_ci(c->name, s->query) &&
		    !mh_contains_ci(c->slug, s->query) &&
		    !mh_contains_ci(c->category_label, s->query) &&
		    !mh_contains_ci(c->description, s->query) &&
		    !mh_contains_ci(c->transport, s->query)) {
			return false;
		}
	}
	return true;
}

static void emit_connector_card(
	mh_pw_t                       *w,
	uint16_t                       parent_id,
	const csg_mh_state_t          *s,
	const csg_mh_connector_desc_t *c
) {
	bool is_conn = ((s->connected_mask & (uint32_t)(1u << (uint32_t)c->index)) != 0u);
	uint16_t card = pw_elem(w, parent_id, "article");
	pw_attr(w, card, "class", c->flagship ? "csg-mh-card csg-mh-card-flagship" : "csg-mh-card");
	pw_attr(w, card, "data-connector-id", c->slug);
	pw_attr(w, card, "data-connector-status", is_conn ? "connected" : "disconnected");
	pw_attr(w, card, "data-testid", c->flagship ? "mcp-hub-flagship-card" : "mcp-hub-eco-card");

	uint16_t top = pw_elem(w, card, "div");
	pw_attr(w, top, "class", "csg-mh-card-top");

	uint16_t ident = pw_elem(w, top, "div");
	pw_attr(w, ident, "class", "csg-mh-card-identity");

	uint16_t icon_box = pw_elem(w, ident, "div");
	pw_attr(w, icon_box, "class", c->flagship ? "csg-mh-icon-box" : "csg-mh-icon-box csg-mh-icon-box-sm");
	uint16_t svg = pw_elem(w, icon_box, "svg");
	pw_svg(w, svg, c->svg_icon);

	uint16_t titles = pw_elem(w, ident, "div");
	pw_attr(w, titles, "class", "csg-mh-card-titles");
	uint16_t name = pw_elem(w, titles, "h3");
	pw_attr(w, name, "class", "csg-mh-card-name");
	pw_text(w, name, c->name);
	uint16_t cat = pw_elem(w, titles, "span");
	pw_attr(w, cat, "class", "csg-mh-card-cat");
	pw_text(w, cat, c->category_label);

	uint16_t sp = pw_elem(w, top, "span");
	pw_attr(w, sp, "class", "csg-mh-status-pill");
	pw_attr(w, sp, "data-status", is_conn ? "connected" : "disconnected");
	uint16_t dot = pw_elem(w, sp, "span");
	pw_attr(w, dot, "class", is_conn ? "csg-mh-dot csg-mh-dot-connected" : "csg-mh-dot");
	uint16_t st = pw_elem(w, sp, "span");
	pw_text(w, st, is_conn ? "Connected" : "Ready");

	uint16_t desc = pw_elem(w, card, "p");
	pw_attr(w, desc, "class", "csg-mh-card-desc");
	pw_text(w, desc, c->description);

	uint16_t foot = pw_elem(w, card, "div");
	pw_attr(w, foot, "class", "csg-mh-card-foot");

	uint16_t badges = pw_elem(w, foot, "div");
	pw_attr(w, badges, "class", "csg-mh-badges");
	uint16_t osb = pw_elem(w, badges, "span");
	pw_attr(w, osb, "class", "csg-mh-os-badge");
	pw_text(w, osb, c->os_badges);
	uint16_t trb = pw_elem(w, badges, "span");
	pw_attr(w, trb, "class", "csg-mh-meta-badge");
	pw_text(w, trb, c->transport);

	char tbuf[24];
	size_t tpos = 0u;
	tbuf[0] = '\0';
	(void)mh_append_u32(tbuf, sizeof(tbuf), &tpos, (uint32_t)c->tool_count);
	(void)mh_append(tbuf, sizeof(tbuf), &tpos, " tools");
	uint16_t tb = pw_elem(w, badges, "span");
	pw_attr(w, tb, "class", "csg-mh-meta-badge csg-mh-meta-badge-accent");
	pw_text(w, tb, tbuf);

	uint16_t btn = pw_elem(w, foot, "button");
	pw_attr(w, btn, "type", "button");
	pw_attr(w, btn, "class", is_conn ? "csg-mh-btn csg-mh-btn-sm" : "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm");
	pw_attr(w, btn, "data-mh-action", is_conn ? "manage" : "connect");
	pw_attr(w, btn, "data-connector-id", c->slug);
	pw_text(w, btn, is_conn ? "Manage" : "Connect");
}

static void emit_drawer(mh_pw_t *w, uint16_t root_id, const csg_mh_state_t *s) {
	if (!s->drawer_open) return;
	const csg_mh_connector_desc_t *c = csg_uikit_mcp_hub_find_connector(s->selected_slug);
	if (!c) return;

	uint16_t bd = pw_elem(w, root_id, "div");
	pw_attr(w, bd, "class", "csg-mh-backdrop");
	pw_attr(w, bd, "data-testid", "mcp-hub-drawer-backdrop");

	uint16_t dr = pw_elem(w, bd, "aside");
	pw_attr(w, dr, "class", "csg-mh-drawer");
	pw_attr(w, dr, "role", "dialog");
	pw_attr(w, dr, "aria-label", c->name);
	pw_attr(w, dr, "data-testid", "mcp-hub-drawer");

	uint16_t hd = pw_elem(w, dr, "div");
	pw_attr(w, hd, "class", "csg-mh-drawer-head");
	uint16_t ti = pw_elem(w, hd, "h2");
	pw_attr(w, ti, "class", "csg-mh-drawer-title");
	pw_text(w, ti, c->name);
	uint16_t cl = pw_elem(w, hd, "button");
	pw_attr(w, cl, "type", "button");
	pw_attr(w, cl, "class", "csg-mh-icon-btn csg-mh-drawer-close");
	pw_attr(w, cl, "aria-label", "Close inspector");
	pw_attr(w, cl, "data-mh-action", "drawer-close");
	pw_text(w, cl, "X");

	uint16_t tabs = pw_elem(w, dr, "div");
	pw_attr(w, tabs, "class", "csg-mh-drawer-tabs");
	pw_attr(w, tabs, "role", "tablist");
	for (uint8_t i = 0u; i < CSG_MH_DRAWER_TAB_COUNT; i++) {
		bool active = ((uint8_t)s->drawer_tab == i);
		char idx_s[4];
		size_t ip = 0u;
		idx_s[0] = '\0';
		(void)mh_append_u32(idx_s, sizeof(idx_s), &ip, (uint32_t)i);
		uint16_t tb = pw_elem(w, tabs, "button");
		pw_attr(w, tb, "type", "button");
		pw_attr(w, tb, "role", "tab");
		pw_attr(w, tb, "aria-selected", active ? "true" : "false");
		pw_attr(w, tb, "class", active ? "csg-mh-tab is-active" : "csg-mh-tab");
		pw_attr(w, tb, "data-mh-action", "drawer-tab");
		pw_attr(w, tb, "data-tab-index", idx_s);
		pw_text(w, tb, k_drawer_tab_labels[i]);
	}

	uint16_t body = pw_elem(w, dr, "div");
	pw_attr(w, body, "class", "csg-mh-drawer-body");
	uint16_t panel = pw_elem(w, body, "div");
	pw_attr(w, panel, "class", "csg-mh-panel");
	uint16_t pt = pw_elem(w, panel, "h3");
	pw_attr(w, pt, "class", "csg-mh-panel-title");
	pw_text(w, pt, k_drawer_tab_labels[(uint8_t)s->drawer_tab % CSG_MH_DRAWER_TAB_COUNT]);

	if (s->drawer_tab == CSG_MH_TAB_SETUP) {
		uint16_t seg = pw_elem(w, panel, "div");
		pw_attr(w, seg, "class", "csg-mh-seg");
		for (uint8_t i = 0u; i < CSG_MH_OS_COUNT; i++) {
			bool act = ((uint8_t)s->active_os == i);
			uint16_t ob = pw_elem(w, seg, "button");
			pw_attr(w, ob, "type", "button");
			pw_attr(w, ob, "aria-pressed", act ? "true" : "false");
			pw_attr(w, ob, "class", act ? "csg-mh-seg-btn is-active" : "csg-mh-seg-btn");
			pw_text(w, ob, k_os_labels[i]);
		}
		const char *path = (s->active_os == CSG_MH_OS_WINDOWS) ? c->path_windows
		                 : (s->active_os == CSG_MH_OS_MACOS)   ? c->path_macos
		                                                       : c->path_linux;
		uint16_t pre = pw_elem(w, panel, "pre");
		pw_attr(w, pre, "class", "csg-mh-code");
		pw_text(w, pre, path);
	} else {
		uint16_t desc = pw_elem(w, panel, "p");
		pw_attr(w, desc, "class", "csg-mh-card-desc");
		pw_text(w, desc, c->description);
	}
}

uint32_t csg_uikit_mcp_hub_emit_patch(
	const csg_mh_state_t *state,
	uint8_t              *out_buf,
	uint32_t              out_cap
) {
	if (!state || !out_buf || out_cap < 16u) return 0u;

	mh_pw_t w;
	w.buf      = out_buf;
	w.cap      = out_cap;
	w.len      = 0u;
	w.next_id  = 1u;
	w.overflow = false;

	if (!pw_u8(&w, (uint8_t)CSG_PATCH_CLEAR_ROOT)) return 0u;

	uint32_t connected_count = 0u;
	uint32_t total_tools = 0u;
	for (uint8_t i = 0u; i < CSG_MH_CONNECTOR_COUNT; i++) {
		total_tools += (uint32_t)k_mh_connectors[i].tool_count;
		if ((state->connected_mask & (uint32_t)(1u << (uint32_t)i)) != 0u) {
			connected_count++;
		}
	}

	uint16_t root = pw_elem(&w, 0u, "section");
	pw_attr(&w, root, "class", "csg-mh-root");
	pw_attr(&w, root, "data-testid", "mcp-hub-root");
	pw_attr(&w, root, "data-surface-id", "38");
	pw_style(&w, root, "background-color", CSG_MH_COLOR_BG);
	pw_style(&w, root, "color", CSG_MH_COLOR_TEXT);

	uint16_t cont = pw_elem(&w, root, "div");
	pw_attr(&w, cont, "class", "csg-mh-container");

	/* Header */
	uint16_t hdr = pw_elem(&w, cont, "header");
	pw_attr(&w, hdr, "class", "csg-mh-header");
	uint16_t trow = pw_elem(&w, hdr, "div");
	pw_attr(&w, trow, "class", "csg-mh-title-row");
	uint16_t hgroup = pw_elem(&w, trow, "div");
	pw_attr(&w, hgroup, "class", "csg-mh-heading-group");
	uint16_t eye = pw_elem(&w, hgroup, "span");
	pw_attr(&w, eye, "class", "csg-mh-eyebrow");
	pw_text(&w, eye, "Darkmatter Connectors");
	uint16_t h1 = pw_elem(&w, hgroup, "h1");
	pw_attr(&w, h1, "class", "csg-mh-title");
	pw_text(&w, h1, "MCP Hub");
	uint16_t sub = pw_elem(&w, hgroup, "p");
	pw_attr(&w, sub, "class", "csg-mh-subtitle");
	pw_text(&w, sub, "Connect local tools, remote APIs, and edge sandboxes to Darkmatter.");

	/* Live status bar */
	uint16_t bar = pw_elem(&w, cont, "div");
	pw_attr(&w, bar, "class", "csg-mh-status-bar");
	pw_attr(&w, bar, "data-testid", "mcp-hub-status-bar");
	uint16_t metrics = pw_elem(&w, bar, "div");
	pw_attr(&w, metrics, "class", "csg-mh-metrics");

	char cbuf[32];
	size_t cpos = 0u;
	cbuf[0] = '\0';
	(void)mh_append_u32(cbuf, sizeof(cbuf), &cpos, connected_count);
	(void)mh_append(cbuf, sizeof(cbuf), &cpos, " connected");
	uint16_t m1 = pw_elem(&w, metrics, "span");
	pw_attr(&w, m1, "class", "csg-mh-metric");
	uint16_t v1 = pw_elem(&w, m1, "span");
	pw_attr(&w, v1, "class", "csg-mh-metric-val");
	pw_attr(&w, v1, "data-testid", "mcp-metric-connected");
	pw_text(&w, v1, cbuf);

	char toolbuf[16];
	size_t tlpos = 0u;
	toolbuf[0] = '\0';
	(void)mh_append_u32(toolbuf, sizeof(toolbuf), &tlpos, total_tools);
	uint16_t m2 = pw_elem(&w, metrics, "span");
	pw_attr(&w, m2, "class", "csg-mh-metric");
	uint16_t v2 = pw_elem(&w, m2, "span");
	pw_attr(&w, v2, "class", "csg-mh-metric-val");
	pw_attr(&w, v2, "data-testid", "mcp-metric-tools");
	pw_text(&w, v2, toolbuf);
	uint16_t l2 = pw_elem(&w, m2, "span");
	pw_text(&w, l2, "tools");

	char latbuf[24];
	size_t lpos = 0u;
	latbuf[0] = '\0';
	if (connected_count > 0u && state->latency_ms > 0u) {
		(void)mh_append_u32(latbuf, sizeof(latbuf), &lpos, (uint32_t)state->latency_ms);
		(void)mh_append(latbuf, sizeof(latbuf), &lpos, " ms");
	} else {
		(void)mh_append(latbuf, sizeof(latbuf), &lpos, "--");
	}
	uint16_t m3 = pw_elem(&w, metrics, "span");
	pw_attr(&w, m3, "class", "csg-mh-metric");
	uint16_t v3 = pw_elem(&w, m3, "span");
	pw_attr(&w, v3, "class", "csg-mh-metric-val");
	pw_attr(&w, v3, "data-testid", "mcp-metric-latency");
	pw_text(&w, v3, latbuf);
	uint16_t l3 = pw_elem(&w, m3, "span");
	pw_text(&w, l3, "latency");

	uint16_t sact = pw_elem(&w, bar, "div");
	pw_attr(&w, sact, "class", "csg-mh-status-actions");
	uint16_t b_ref = pw_elem(&w, sact, "button");
	pw_attr(&w, b_ref, "type", "button");
	pw_attr(&w, b_ref, "class", "csg-mh-btn csg-mh-btn-sm");
	pw_attr(&w, b_ref, "data-mh-action", "refresh-all");
	pw_text(&w, b_ref, "Refresh All");
	uint16_t b_add = pw_elem(&w, sact, "button");
	pw_attr(&w, b_add, "type", "button");
	pw_attr(&w, b_add, "class", "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm");
	pw_attr(&w, b_add, "data-mh-action", "modal-open");
	pw_text(&w, b_add, "Add Custom Server");

	/* Search + Filter pills */
	uint16_t ctrl = pw_elem(&w, cont, "div");
	pw_attr(&w, ctrl, "class", "csg-mh-controls");
	uint16_t sw = pw_elem(&w, ctrl, "div");
	pw_attr(&w, sw, "class", "csg-mh-search-wrap");
	uint16_t inp = pw_elem(&w, sw, "input");
	pw_attr(&w, inp, "type", "search");
	pw_attr(&w, inp, "class", "csg-mh-search-input");
	pw_attr(&w, inp, "placeholder", "Search connectors, tools, or transports...");
	pw_attr(&w, inp, "value", state->query);
	pw_attr(&w, inp, "data-testid", "mcp-hub-search-input");

	uint16_t pills = pw_elem(&w, ctrl, "div");
	pw_attr(&w, pills, "class", "csg-mh-pills");
	for (size_t i = 0u; i < CSG_MH_FILTER_COUNT; i++) {
		bool active = (state->active_filter == k_mh_filters[i].id);
		uint16_t pill = pw_elem(&w, pills, "button");
		pw_attr(&w, pill, "type", "button");
		pw_attr(&w, pill, "aria-pressed", active ? "true" : "false");
		pw_attr(&w, pill, "class", active ? "csg-mh-pill is-active" : "csg-mh-pill");
		pw_attr(&w, pill, "data-filter-slug", k_mh_filters[i].slug);
		pw_attr(&w, pill, "data-mh-action", "filter-select");
		pw_text(&w, pill, k_mh_filters[i].label);
	}

	/* Flagship section */
	uint16_t fsec = pw_elem(&w, cont, "section");
	pw_attr(&w, fsec, "class", "csg-mh-section");
	uint16_t fhead = pw_elem(&w, fsec, "div");
	pw_attr(&w, fhead, "class", "csg-mh-section-head");
	uint16_t ft = pw_elem(&w, fhead, "h2");
	pw_attr(&w, ft, "class", "csg-mh-section-title");
	pw_text(&w, ft, "Flagship Connectors");
	uint16_t fgrid = pw_elem(&w, fsec, "div");
	pw_attr(&w, fgrid, "class", "csg-mh-featured-grid");
	uint32_t flag_shown = 0u;
	for (uint8_t i = 0u; i < CSG_MH_CONNECTOR_COUNT; i++) {
		if (k_mh_connectors[i].flagship && connector_matches(state, &k_mh_connectors[i])) {
			emit_connector_card(&w, fgrid, state, &k_mh_connectors[i]);
			flag_shown++;
		}
	}
	if (flag_shown == 0u) {
		uint16_t em = pw_elem(&w, fgrid, "div");
		pw_attr(&w, em, "class", "csg-mh-empty");
		pw_text(&w, em, "No flagship connectors match the current filter.");
	}

	/* Ecosystem section */
	uint16_t esec = pw_elem(&w, cont, "section");
	pw_attr(&w, esec, "class", "csg-mh-section");
	uint16_t ehead = pw_elem(&w, esec, "div");
	pw_attr(&w, ehead, "class", "csg-mh-section-head");
	uint16_t et = pw_elem(&w, ehead, "h2");
	pw_attr(&w, et, "class", "csg-mh-section-title");
	pw_text(&w, et, "Ecosystem");
	uint16_t egrid = pw_elem(&w, esec, "div");
	pw_attr(&w, egrid, "class", "csg-mh-eco-grid");
	uint32_t eco_shown = 0u;
	for (uint8_t i = 0u; i < CSG_MH_CONNECTOR_COUNT; i++) {
		if (!k_mh_connectors[i].flagship && connector_matches(state, &k_mh_connectors[i])) {
			emit_connector_card(&w, egrid, state, &k_mh_connectors[i]);
			eco_shown++;
		}
	}
	if (eco_shown == 0u) {
		uint16_t em = pw_elem(&w, egrid, "div");
		pw_attr(&w, em, "class", "csg-mh-empty");
		pw_text(&w, em, "No ecosystem connectors match the current filter.");
	}

	emit_drawer(&w, root, state);

	return w.overflow ? 0u : w.len;
}

uint32_t csg_uikit_mcp_hub_emit_default(uint8_t *out_buf, uint32_t out_cap) {
	csg_mh_state_t s;
	csg_uikit_mcp_hub_state_init(&s);
	return csg_uikit_mcp_hub_emit_patch(&s, out_buf, out_cap);
}
