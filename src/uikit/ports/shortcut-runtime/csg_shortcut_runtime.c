#include "uikit/ports/shortcut-runtime/csg_shortcut_runtime.h"

#include <ctype.h>
#include <string.h>

#include "uikit/ports/shortcut-runtime/csg_shortcut_runtime_data.inc"

#define CSG_SR_TABLE_LEN (sizeof(g_sr_bindings) / sizeof(g_sr_bindings[0]))

static csg_sr_runtime_t g_wasm_rt;

static bool str_eq_ci(const char *a, const char *b) {
	if (!a || !b) {
		return false;
	}
	while (*a != '\0' && *b != '\0') {
		if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) {
			return false;
		}
		a++;
		b++;
	}
	return *a == *b;
}

static bool binding_matches_event(const csg_sr_binding_t *b, const csg_sr_key_event_t *ev) {
	uint8_t b_mods;
	const char *b_key;
	const char *b_code;
	bool key_match = false;
	bool code_match = false;

	if (!b || !ev) {
		return false;
	}
	if ((b->flags & CSG_SR_FLAG_PALETTE_ONLY) != 0u) {
		return false;
	}
	if ((b->flags & CSG_SR_FLAG_DISABLE_IN_WEB) != 0u && !ev->bind_web_disabled) {
		return false;
	}
	if (b->event_type != ev->event_type) {
		return false;
	}
	if (((b->flags & CSG_SR_FLAG_IS_HOLD) != 0u) != ev->is_hold) {
		return false;
	}

	b_mods = ev->is_macos ? b->mac_mods : b->win_mods;
	b_key  = ev->is_macos ? b->mac_key  : b->win_key;
	b_code = ev->is_macos ? b->mac_code : b->win_code;

	if ((b->flags & CSG_SR_FLAG_LOOSE_MATCH) == 0u) {
		if (b_mods != ev->mods) {
			return false;
		}
	}

	if (b_code && b_code[0] != '\0' && ev->code && ev->code[0] != '\0') {
		if (strcmp(b_code, ev->code) == 0) {
			code_match = true;
		}
	}
	if (b_key && b_key[0] != '\0' && ev->key && ev->key[0] != '\0') {
		if (str_eq_ci(b_key, ev->key)) {
			key_match = true;
		}
	}
	return code_match || key_match;
}

static int scope_rank(csg_sr_scope_t binding_scope, csg_sr_scope_t active_scope) {
	if (binding_scope == active_scope) {
		return 3;
	}
	if (binding_scope == CSG_SR_SCOPE_WINDOW) {
		return 2;
	}
	if (binding_scope == CSG_SR_SCOPE_GLOBAL) {
		return 1;
	}
	return 0;
}

void csg_sr_init(csg_sr_runtime_t *rt, csg_sr_dispatch_fn cb, void *user_data) {
	if (!rt) {
		return;
	}
	memset(rt, 0, sizeof(*rt));
	rt->on_dispatch = cb;
	rt->user_data = user_data;
	rt->bind_web_disabled = true;
	rt->alloc_count = 0u;
	rt->idle_timer_count = 0u;
}

static const csg_uikit_node_t g_sr_nodes[] = {
	{ 2700u, 0u,    "div", "csg-shortcut-runtime", "agy-shortcut-runtime", "", 8.0f, 8.0f, 1813.0f, 0.0f, 2700u, (1u << 4) },
	{ 2701u, 2700u, "div", "fastpick",             "agy-fastpick",         "", 0.0f, 0.0f,    0.0f, 0.0f,    0u, 0u },
	{ 2702u, 2700u, "div", "agent-input-box",      "surface-composer",     "", 0.0f, 0.0f,    0.0f, 0.0f,    0u, 0u },
	{ 2703u, 2700u, "div", "conversation-view",    "csg-chat-scroller",    "", 0.0f, 0.0f,    0.0f, 0.0f,    0u, 0u }
};

static const csg_uikit_surface_t g_sr_surface = {
	"shortcut-runtime",
	g_sr_nodes,
	sizeof(g_sr_nodes) / sizeof(g_sr_nodes[0]),
	NULL,
	0u,
	g_sr_uikit_events,
	sizeof(g_sr_uikit_events) / sizeof(g_sr_uikit_events[0])
};

const csg_uikit_surface_t *csg_shortcut_runtime_surface(void) {
	return &g_sr_surface;
}

uint32_t csg_shortcut_runtime_surface_id(void) {
	return (uint32_t)CSG_SR_SURFACE_ID;
}

const csg_sr_binding_t *csg_sr_table(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_SR_TABLE_LEN;
	}
	return g_sr_bindings;
}

const csg_sr_binding_t *csg_sr_get(size_t index) {
	if (index >= CSG_SR_TABLE_LEN) {
		return NULL;
	}
	return &g_sr_bindings[index];
}

const csg_sr_binding_t *csg_sr_find_action(const char *action_id) {
	size_t i;
	if (!action_id || action_id[0] == '\0') {
		return NULL;
	}
	for (i = 0u; i < CSG_SR_TABLE_LEN; i++) {
		if (strcmp(g_sr_bindings[i].action_id, action_id) == 0) {
			return &g_sr_bindings[i];
		}
	}
	return NULL;
}

const csg_sr_binding_t *csg_sr_match(const csg_sr_key_event_t *ev) {
	size_t i;
	const csg_sr_binding_t *best = NULL;
	int best_rank = 0;

	if (!ev) {
		return NULL;
	}
	for (i = 0u; i < CSG_SR_TABLE_LEN; i++) {
		const csg_sr_binding_t *b = &g_sr_bindings[i];
		int rank;
		if (!binding_matches_event(b, ev)) {
			continue;
		}
		rank = scope_rank(b->scope, ev->scope);
		if (rank > best_rank) {
			best = b;
			best_rank = rank;
			if (best_rank == 3) {
				break;
			}
		}
	}
	return best;
}

size_t csg_sr_match_all(const csg_sr_key_event_t *ev,
                        const csg_sr_binding_t **out_matches,
                        size_t max_matches) {
	size_t i;
	size_t count = 0u;
	if (!ev) {
		return 0u;
	}
	for (i = 0u; i < CSG_SR_TABLE_LEN; i++) {
		const csg_sr_binding_t *b = &g_sr_bindings[i];
		if (!binding_matches_event(b, ev)) {
			continue;
		}
		if (scope_rank(b->scope, ev->scope) == 0) {
			continue;
		}
		if (out_matches && count < max_matches) {
			out_matches[count] = b;
		}
		count++;
	}
	return count;
}

static const csg_sr_binding_t *record_and_fire(csg_sr_runtime_t *rt, size_t index) {
	const csg_sr_binding_t *b;
	if (!rt || index >= CSG_SR_TABLE_LEN) {
		return NULL;
	}
	b = &g_sr_bindings[index];
	if (index < CSG_SR_MAX_BINDINGS) {
		rt->fired_per_index[index]++;
	}
	rt->total_dispatches++;
	if (rt->on_dispatch) {
		rt->on_dispatch(b, rt->user_data);
	}
	return b;
}

const csg_sr_binding_t *csg_sr_dispatch_index(csg_sr_runtime_t *rt, size_t index) {
	return record_and_fire(rt, index);
}

const csg_sr_binding_t *csg_sr_dispatch_event(csg_sr_runtime_t *rt,
                                              const csg_sr_key_event_t *ev) {
	csg_sr_key_event_t local_ev;
	const csg_sr_binding_t *hit;
	size_t idx;

	if (!rt || !ev) {
		return NULL;
	}
	local_ev = *ev;
	if (rt->bind_web_disabled) {
		local_ev.bind_web_disabled = true;
	}
	hit = csg_sr_match(&local_ev);
	if (!hit) {
		return NULL;
	}
	idx = (size_t)(hit - g_sr_bindings);
	return record_and_fire(rt, idx);
}

const csg_sr_binding_t *csg_sr_dispatch_action(csg_sr_runtime_t *rt, const char *action_id) {
	const csg_sr_binding_t *hit;
	size_t idx;
	if (!rt || !action_id) {
		return NULL;
	}
	hit = csg_sr_find_action(action_id);
	if (!hit) {
		return NULL;
	}
	idx = (size_t)(hit - g_sr_bindings);
	return record_and_fire(rt, idx);
}

uint32_t csg_sr_fired_for_index(const csg_sr_runtime_t *rt, size_t index) {
	if (!rt || index >= CSG_SR_TABLE_LEN || index >= CSG_SR_MAX_BINDINGS) {
		return 0u;
	}
	return rt->fired_per_index[index];
}

uint32_t csg_sr_unique_rows_fired(const csg_sr_runtime_t *rt) {
	size_t i;
	uint32_t count = 0u;
	if (!rt) {
		return 0u;
	}
	for (i = 0u; i < CSG_SR_TABLE_LEN && i < CSG_SR_MAX_BINDINGS; i++) {
		if (rt->fired_per_index[i] > 0u) {
			count++;
		}
	}
	return count;
}

void csg_sr_wasm_init(void) {
	csg_sr_init(&g_wasm_rt, NULL, NULL);
}

uint32_t csg_sr_wasm_count(void) {
	return (uint32_t)CSG_SR_TABLE_LEN;
}

int32_t csg_sr_wasm_match_index(uint32_t mods, uint32_t key_char,
                                uint32_t is_macos, uint32_t scope,
                                uint32_t event_type, uint32_t is_hold) {
	char key_buf[2];
	csg_sr_key_event_t ev;
	const csg_sr_binding_t *hit;

	key_buf[0] = (char)(key_char & 0x7Fu);
	key_buf[1] = '\0';

	ev.mods = (uint8_t)(mods & 0x0Fu);
	ev.key = key_buf;
	ev.code = "";
	ev.event_type = (csg_sr_event_type_t)event_type;
	ev.scope = (csg_sr_scope_t)scope;
	ev.is_macos = is_macos != 0u;
	ev.is_hold = is_hold != 0u;
	ev.bind_web_disabled = true;

	hit = csg_sr_match(&ev);
	if (!hit) {
		return -1;
	}
	return (int32_t)(hit - g_sr_bindings);
}

int32_t csg_sr_wasm_dispatch_index(uint32_t index) {
	const csg_sr_binding_t *b = csg_sr_dispatch_index(&g_wasm_rt, (size_t)index);
	return b ? (int32_t)b->id : -1;
}

uint32_t csg_sr_wasm_fired_count(void) {
	return g_wasm_rt.total_dispatches;
}

uint32_t csg_sr_wasm_unique_fired(void) {
	return csg_sr_unique_rows_fired(&g_wasm_rt);
}

uint32_t csg_sr_wasm_alloc_count(void) {
	return g_wasm_rt.alloc_count;
}

uint32_t csg_sr_wasm_idle_timers(void) {
	return g_wasm_rt.idle_timer_count;
}
