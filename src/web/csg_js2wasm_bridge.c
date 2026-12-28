#include "web/csg_js2wasm_bridge.h"

#include <stdlib.h>
#include <string.h>

static void copy_bounded(char *dst, size_t cap, const char *src, size_t len) {
	if (!dst || cap == 0) return;
	if (!src || len == 0) {
		dst[0] = '\0';
		return;
	}
	size_t n = len < (cap - 1u) ? len : (cap - 1u);
	memcpy(dst, src, n);
	dst[n] = '\0';
}

static void copy_cstr(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	copy_bounded(dst, cap, src, strlen(src));
}

static csg_vdom_tree_t *back_tree(csg_j2w_bridge_t *b) {
	return &b->vdom.trees[b->vdom.front_idx ^ 1u];
}

static const csg_vdom_tree_t *active_tree_const(const csg_j2w_bridge_t *b) {
	if (b->needs_back_sync) {
		return &b->vdom.trees[b->vdom.front_idx];
	}
	return &b->vdom.trees[b->vdom.front_idx ^ 1u];
}

/* Copy committed front tree into back buffer before incremental mutations. */
static void ensure_back_synced(csg_j2w_bridge_t *b) {
	if (!b->needs_back_sync) return;
	b->vdom.trees[b->vdom.front_idx ^ 1u] = b->vdom.trees[b->vdom.front_idx];
	b->needs_back_sync = false;
}

static csg_vdom_node_t *find_node_mut(csg_vdom_tree_t *t, uint16_t id) {
	for (uint16_t i = 0; i < t->count; i++) {
		if (t->nodes[i].in_use && t->nodes[i].id == id) return &t->nodes[i];
	}
	return NULL;
}

static const csg_vdom_node_t *find_node_const(const csg_vdom_tree_t *t, uint16_t id) {
	for (uint16_t i = 0; i < t->count; i++) {
		if (t->nodes[i].in_use && t->nodes[i].id == id) return &t->nodes[i];
	}
	return NULL;
}

static bool parse_event_type(const uint8_t *ev_ptr, size_t ev_len, csg_dom_event_type_t *out) {
	if (!ev_ptr || ev_len == 0 || !out) return false;
	if (ev_len == 5u && memcmp(ev_ptr, "click", 5u) == 0) {
		*out = CSG_EV_CLICK;
		return true;
	}
	if (ev_len == 5u && memcmp(ev_ptr, "input", 5u) == 0) {
		*out = CSG_EV_INPUT;
		return true;
	}
	if (ev_len == 6u && memcmp(ev_ptr, "submit", 6u) == 0) {
		*out = CSG_EV_SUBMIT;
		return true;
	}
	if (ev_len == 7u && memcmp(ev_ptr, "keydown", 7u) == 0) {
		*out = CSG_EV_KEYDOWN;
		return true;
	}
	return false;
}

static void bridge_vdom_event_trampoline(void *user,
                                         uint16_t node_id,
                                         uint16_t handler_id,
                                         csg_dom_event_type_t type,
                                         const char *payload,
                                         size_t len) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user;
	if (!b || !b->session || !b->on_event) return;

	int32_t cb_idx = (int32_t)handler_id;
	for (uint16_t i = 0; i < b->session->listener_count; i++) {
		const csg_j2w_listener_t *ls = &b->session->listeners[i];
		if (ls->node_id == node_id && ls->ev_type == type) {
			cb_idx = ls->cb_idx;
			break;
		}
	}
	b->on_event(b->event_user, node_id, cb_idx, type, payload, len);
}

void csg_j2w_init(csg_j2w_bridge_t *b,
                  size_t soft_budget_bytes,
                  size_t hard_budget_bytes,
                  csg_j2w_event_cb on_event,
                  void *event_user) {
	if (!b) return;
	memset(b, 0, sizeof(*b));
	csg_vdom_init(&b->vdom, bridge_vdom_event_trampoline, b);
	b->on_event   = on_event;
	b->event_user = event_user;
	csg_j2w_set_budget(b, soft_budget_bytes, hard_budget_bytes);
}

void csg_j2w_set_budget(csg_j2w_bridge_t *b,
                        size_t soft_budget_bytes,
                        size_t hard_budget_bytes) {
	if (!b) return;
	size_t hard = hard_budget_bytes > 0 ? hard_budget_bytes : CSG_J2W_DEFAULT_HARD_BUDGET_BYTES;
	size_t soft = soft_budget_bytes > 0 ? soft_budget_bytes : CSG_J2W_DEFAULT_SOFT_BUDGET_BYTES;
	if (soft > hard) soft = hard;
	b->soft_budget_bytes = soft;
	b->hard_budget_bytes = hard;
}

bool csg_j2w_unmount_chat(csg_j2w_bridge_t *b) {
	if (!b || !b->session) return false;

#ifdef CSG_HAVE_JS2WASM_RUNNER
	if (b->session->runner) {
		js2wasm_session_terminate(b->session->runner);
		js2wasm_session_destroy(b->session->runner);
		b->session->runner = NULL;
	}
#endif

	/* Emit removal patches for all mounted VDOM nodes and zero both buffers. */
	csg_vdom_begin_frame(&b->vdom);
	csg_vdom_commit(&b->vdom);
	memset(&b->vdom.trees[0], 0, sizeof(b->vdom.trees[0]));
	memset(&b->vdom.trees[1], 0, sizeof(b->vdom.trees[1]));
	b->needs_back_sync = false;

	free(b->session);
	b->session = NULL;
	b->heap_free_count++;
	b->heap_live_bytes = 0;
	b->unmount_count++;
	return true;
}

bool csg_j2w_mount_chat(csg_j2w_bridge_t *b, const char *conversation_id) {
	if (!b) return false;

	/* Enforce 1-session-per-viewport invariant by unmounting any prior chat first. */
	if (b->session) {
		csg_j2w_unmount_chat(b);
	}

	size_t min_bytes = sizeof(csg_j2w_session_t) + sizeof(csg_vdom_node_t);
	if (min_bytes > b->hard_budget_bytes) {
		b->budget_reject_count++;
		return false;
	}

	csg_j2w_session_t *sess = (csg_j2w_session_t *)calloc(1u, sizeof(*sess));
	if (!sess) return false;

	b->heap_alloc_count++;
	b->heap_live_bytes = sizeof(*sess);
	b->mount_count++;

	copy_cstr(sess->conversation_id, sizeof(sess->conversation_id), conversation_id);
	sess->generation   = b->mount_count;
	sess->next_node_id = (uint16_t)(CSG_J2W_ROOT_NODE_ID + 1u);
	b->session         = sess;

	csg_vdom_init(&b->vdom, bridge_vdom_event_trampoline, b);
	csg_vdom_begin_frame(&b->vdom);
	csg_vdom_elem(&b->vdom, CSG_J2W_ROOT_NODE_ID, 0u, "div");
	csg_vdom_attr(&b->vdom, CSG_J2W_ROOT_NODE_ID, "id", "root");
	if (sess->conversation_id[0] != '\0') {
		csg_vdom_attr(&b->vdom, CSG_J2W_ROOT_NODE_ID, "data-conversation-id", sess->conversation_id);
	}
	b->needs_back_sync = false;
	csg_j2w_commit(b);

#ifdef CSG_HAVE_JS2WASM_RUNNER
	Js2wasmSession *runner = js2wasm_session_create(NULL, NULL, b);
	if (!runner) {
		csg_j2w_unmount_chat(b);
		return false;
	}
	Js2wasmHostBindings bindings;
	memset(&bindings, 0, sizeof(bindings));
	bindings.user_data         = b;
	bindings.vdom_get_by_id    = csg_j2w_vdom_get_by_id;
	bindings.vdom_create_el    = csg_j2w_vdom_create_el;
	bindings.vdom_append_child = csg_j2w_vdom_append_child;
	bindings.vdom_set_text     = csg_j2w_vdom_set_text;
	bindings.vdom_get_text     = csg_j2w_vdom_get_text;
	bindings.vdom_set_attr     = csg_j2w_vdom_set_attr;
	bindings.vdom_get_attr     = csg_j2w_vdom_get_attr;
	bindings.vdom_add_listener = csg_j2w_vdom_add_listener;
	if (js2wasm_session_set_bindings(runner, &bindings) != 0) {
		js2wasm_session_destroy(runner);
		csg_j2w_unmount_chat(b);
		return false;
	}
	sess->runner = runner;
	sess->wasm_linear_bytes = js2wasm_session_memory_bytes(runner);
	if (csg_j2w_memory_bytes(b) > b->hard_budget_bytes) {
		b->budget_reject_count++;
		csg_j2w_unmount_chat(b);
		return false;
	}
#endif

	return true;
}

uint32_t csg_j2w_commit(csg_j2w_bridge_t *b) {
	if (!b || !b->session) return 0;
	if (b->needs_back_sync) return 0;
	uint32_t len = csg_vdom_commit(&b->vdom);
	b->needs_back_sync = true;
	return len;
}

bool csg_j2w_dispatch_event(csg_j2w_bridge_t *b,
                            uint16_t node_id,
                            csg_dom_event_type_t type,
                            const char *payload,
                            size_t len) {
	if (!b || !b->session) return false;
	if (!b->needs_back_sync) {
		csg_j2w_commit(b);
	}
	return csg_vdom_dispatch_event(&b->vdom, node_id, type, payload, len);
}

void csg_j2w_report_linear_memory(csg_j2w_bridge_t *b, size_t linear_bytes) {
	if (!b || !b->session) return;
	b->session->wasm_linear_bytes = linear_bytes;
}

uint16_t csg_j2w_active_node_count(const csg_j2w_bridge_t *b) {
	if (!b || !b->session) return 0;
	return active_tree_const(b)->count;
}

bool csg_j2w_is_mounted(const csg_j2w_bridge_t *b) {
	return b != NULL && b->session != NULL;
}

size_t csg_j2w_memory_bytes(const csg_j2w_bridge_t *b) {
	if (!b || !b->session) return 0;
	size_t nodes_bytes = (size_t)csg_j2w_active_node_count(b) * sizeof(csg_vdom_node_t);
	size_t linear_bytes = b->session->wasm_linear_bytes;
#ifdef CSG_HAVE_JS2WASM_RUNNER
	if (b->session->runner) {
		size_t live_bytes = js2wasm_session_memory_bytes(b->session->runner);
		if (live_bytes > linear_bytes) linear_bytes = live_bytes;
	}
#endif
	return b->heap_live_bytes + nodes_bytes + linear_bytes;
}

#ifdef CSG_HAVE_JS2WASM_RUNNER
int32_t csg_j2w_eval(csg_j2w_bridge_t *b,
                     const char *src,
                     size_t src_len,
                     const char *url) {
	if (!b || !b->session || !b->session->runner || !src) return -1;
	const char *script_url = (url && url[0] != '\0') ? url : "inline.js";
	int32_t rc = js2wasm_session_eval(b->session->runner,
	                                  (const uint8_t *)src,
	                                  src_len,
	                                  (const uint8_t *)script_url,
	                                  strlen(script_url));
	b->session->wasm_linear_bytes = js2wasm_session_memory_bytes(b->session->runner);
	return rc;
}

int32_t csg_j2w_call_global(csg_j2w_bridge_t *b,
                            const char *name,
                            const char *args_json,
                            char *out_buf,
                            size_t out_cap,
                            size_t *out_len) {
	if (out_len) *out_len = 0;
	if (out_buf && out_cap > 0) out_buf[0] = '\0';
	if (!b || !b->session || !b->session->runner || !name || name[0] == '\0') {
		return -1;
	}
	const char *args = args_json ? args_json : "[]";
	uint8_t *raw_out = NULL;
	size_t raw_len = 0;
	int32_t rc = js2wasm_session_call_global(b->session->runner,
	                                         (const uint8_t *)name,
	                                         strlen(name),
	                                         (const uint8_t *)args,
	                                         strlen(args),
	                                         &raw_out,
	                                         &raw_len);
	if (raw_out) {
		if (out_buf && out_cap > 0) {
			copy_bounded(out_buf, out_cap, (const char *)raw_out, raw_len);
		}
		if (out_len) *out_len = raw_len;
		js2wasm_session_free(raw_out, raw_len);
	}
	b->session->wasm_linear_bytes = js2wasm_session_memory_bytes(b->session->runner);
	return rc;
}

void csg_j2w_terminate(csg_j2w_bridge_t *b) {
	if (!b || !b->session || !b->session->runner) return;
	js2wasm_session_terminate(b->session->runner);
}

size_t csg_j2w_refresh_memory_bytes(csg_j2w_bridge_t *b) {
	if (!b || !b->session) return 0;
	if (b->session->runner) {
		b->session->wasm_linear_bytes = js2wasm_session_memory_bytes(b->session->runner);
	}
	return csg_j2w_memory_bytes(b);
}

bool csg_j2w_take_error(csg_j2w_bridge_t *b, char *out_buf, size_t out_cap) {
	if (out_buf && out_cap > 0) out_buf[0] = '\0';
	if (!b || !b->session || !b->session->runner) return false;
	uint8_t *raw = NULL;
	size_t len = 0;
	if (js2wasm_session_take_error(b->session->runner, &raw, &len) != 0) {
		return false;
	}
	bool has_err = (raw != NULL && len > 0);
	if (raw) {
		if (out_buf && out_cap > 0) {
			copy_bounded(out_buf, out_cap, (const char *)raw, len);
		}
		js2wasm_session_free(raw, len);
	}
	return has_err;
}
#endif /* CSG_HAVE_JS2WASM_RUNNER */

csg_j2w_budget_status_t csg_j2w_enforce_budget(csg_j2w_bridge_t *b) {
	if (!b || !b->session) return CSG_J2W_BUDGET_OK;
	size_t used = csg_j2w_memory_bytes(b);
	if (used > b->hard_budget_bytes) {
		csg_j2w_unmount_chat(b);
		b->budget_evict_count++;
		return CSG_J2W_BUDGET_EVICTED;
	}
	if (used >= b->soft_budget_bytes) {
		return CSG_J2W_BUDGET_SOFT_WARN;
	}
	return CSG_J2W_BUDGET_OK;
}

void csg_j2w_fill_vdom_bindings(csg_j2w_vdom_bindings_t *out) {
	if (!out) return;
	out->vdom_get_by_id    = csg_j2w_vdom_get_by_id;
	out->vdom_create_el    = csg_j2w_vdom_create_el;
	out->vdom_append_child = csg_j2w_vdom_append_child;
	out->vdom_set_text     = csg_j2w_vdom_set_text;
	out->vdom_get_text     = csg_j2w_vdom_get_text;
	out->vdom_set_attr     = csg_j2w_vdom_set_attr;
	out->vdom_get_attr     = csg_j2w_vdom_get_attr;
	out->vdom_add_listener = csg_j2w_vdom_add_listener;
}

/* --- 8 env::vdom_* host bindings backed directly by csg_vdom_t --- */

int32_t csg_j2w_vdom_get_by_id(void *user_data, const uint8_t *ptr, size_t len) {
	const csg_j2w_bridge_t *b = (const csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || !ptr || len == 0) return 0;

	const csg_vdom_tree_t *t = active_tree_const(b);
	for (uint16_t i = 0; i < t->count; i++) {
		const csg_vdom_node_t *n = &t->nodes[i];
		if (!n->in_use) continue;
		for (uint8_t a = 0; a < n->attr_count; a++) {
			if (strcmp(n->attrs[a].key, "id") == 0 &&
			    strlen(n->attrs[a].val) == len &&
			    memcmp(n->attrs[a].val, ptr, len) == 0) {
				return (int32_t)n->id;
			}
		}
	}
	return 0;
}

int32_t csg_j2w_vdom_create_el(void *user_data, const uint8_t *ptr, size_t len) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user_data;
	if (!b || !b->session) return 0;

	if (csg_j2w_memory_bytes(b) + sizeof(csg_vdom_node_t) > b->hard_budget_bytes) {
		b->budget_reject_count++;
		return 0;
	}
	if (b->session->next_node_id == 0u || b->session->next_node_id == 0xFFFFu) {
		return 0;
	}

	ensure_back_synced(b);
	char tag_buf[CSG_VDOM_TAG_MAX];
	if (ptr && len > 0) {
		copy_bounded(tag_buf, sizeof(tag_buf), (const char *)ptr, len);
	} else {
		copy_cstr(tag_buf, sizeof(tag_buf), "div");
	}

	uint16_t nid = b->session->next_node_id;
	uint16_t created = csg_vdom_elem(&b->vdom, nid, 0u, tag_buf);
	if (created == 0u) return 0;

	b->session->next_node_id++;
	csg_vdom_mark_dirty(&b->vdom);
	return (int32_t)created;
}

int32_t csg_j2w_vdom_append_child(void *user_data, int32_t parent_id, int32_t child_id) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user_data;
	if (!b || !b->session) return 0;
	if (parent_id <= 0 || parent_id > 0xFFFF || child_id <= 0 || child_id > 0xFFFF) {
		return 0;
	}
	if (parent_id == child_id) return 0;

	ensure_back_synced(b);
	csg_vdom_tree_t *bt = back_tree(b);
	csg_vdom_node_t *parent = find_node_mut(bt, (uint16_t)parent_id);
	csg_vdom_node_t *child  = find_node_mut(bt, (uint16_t)child_id);
	if (!parent || !child) return 0;

	child->parent_id = (uint16_t)parent_id;
	csg_vdom_mark_dirty(&b->vdom);
	return child_id;
}

void csg_j2w_vdom_set_text(void *user_data,
                           int32_t node_id,
                           const uint8_t *ptr,
                           size_t len) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || node_id <= 0 || node_id > 0xFFFF) return;

	ensure_back_synced(b);
	char text_buf[CSG_VDOM_TEXT_MAX];
	copy_bounded(text_buf, sizeof(text_buf), (const char *)ptr, len);
	csg_vdom_text(&b->vdom, (uint16_t)node_id, text_buf);
	csg_vdom_mark_dirty(&b->vdom);
}

int32_t csg_j2w_vdom_get_text(void *user_data,
                              int32_t node_id,
                              uint8_t *out_ptr,
                              size_t max_len) {
	const csg_j2w_bridge_t *b = (const csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || node_id <= 0 || node_id > 0xFFFF) {
		return 0;
	}

	const csg_vdom_node_t *n = find_node_const(active_tree_const(b), (uint16_t)node_id);
	if (!n) return 0;

	size_t tlen = strlen(n->text);
	/* js2wasm queries length first with max_len == 0, then copies into linear memory. */
	if (out_ptr && max_len > 0) {
		size_t c = tlen < max_len ? tlen : max_len;
		if (c > 0) memcpy(out_ptr, n->text, c);
		return (int32_t)c;
	}
	return (int32_t)tlen;
}

void csg_j2w_vdom_set_attr(void *user_data,
                           int32_t node_id,
                           const uint8_t *k_ptr,
                           size_t k_len,
                           const uint8_t *v_ptr,
                           size_t v_len) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || node_id <= 0 || node_id > 0xFFFF || !k_ptr || k_len == 0) {
		return;
	}

	ensure_back_synced(b);
	char kbuf[CSG_VDOM_KEY_MAX];
	char vbuf[CSG_VDOM_VAL_MAX];
	copy_bounded(kbuf, sizeof(kbuf), (const char *)k_ptr, k_len);
	copy_bounded(vbuf, sizeof(vbuf), (const char *)v_ptr, v_len);
	csg_vdom_attr(&b->vdom, (uint16_t)node_id, kbuf, vbuf);
	csg_vdom_mark_dirty(&b->vdom);
}

int32_t csg_j2w_vdom_get_attr(void *user_data,
                              int32_t node_id,
                              const uint8_t *k_ptr,
                              size_t k_len,
                              uint8_t *out_ptr,
                              size_t max_len) {
	const csg_j2w_bridge_t *b = (const csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || node_id <= 0 || node_id > 0xFFFF ||
	    !k_ptr || k_len == 0) {
		return 0;
	}

	const csg_vdom_node_t *n = find_node_const(active_tree_const(b), (uint16_t)node_id);
	if (!n) return 0;

	for (uint8_t a = 0; a < n->attr_count; a++) {
		if (strlen(n->attrs[a].key) == k_len &&
		    memcmp(n->attrs[a].key, k_ptr, k_len) == 0) {
			size_t vlen = strlen(n->attrs[a].val);
			/* js2wasm queries length first with max_len == 0, then copies into linear memory. */
			if (out_ptr && max_len > 0) {
				size_t c = vlen < max_len ? vlen : max_len;
				if (c > 0) memcpy(out_ptr, n->attrs[a].val, c);
				return (int32_t)c;
			}
			return (int32_t)vlen;
		}
	}
	return 0;
}

void csg_j2w_vdom_add_listener(void *user_data,
                               int32_t node_id,
                               const uint8_t *ev_ptr,
                               size_t ev_len,
                               int32_t cb_idx) {
	csg_j2w_bridge_t *b = (csg_j2w_bridge_t *)user_data;
	if (!b || !b->session || node_id <= 0 || node_id > 0xFFFF) return;

	csg_dom_event_type_t ev_type;
	if (!parse_event_type(ev_ptr, ev_len, &ev_type)) return;

	ensure_back_synced(b);
	if (!find_node_mut(back_tree(b), (uint16_t)node_id)) return;

	bool updated = false;
	for (uint16_t i = 0; i < b->session->listener_count; i++) {
		csg_j2w_listener_t *ls = &b->session->listeners[i];
		if (ls->node_id == (uint16_t)node_id && ls->ev_type == ev_type) {
			ls->cb_idx = cb_idx;
			updated = true;
			break;
		}
	}
	if (!updated) {
		if (b->session->listener_count >= CSG_J2W_MAX_LISTENERS) return;
		csg_j2w_listener_t *ls = &b->session->listeners[b->session->listener_count++];
		ls->node_id = (uint16_t)node_id;
		ls->ev_type = ev_type;
		ls->cb_idx  = cb_idx;
	}

	csg_vdom_on(&b->vdom, (uint16_t)node_id, ev_type, (uint16_t)(cb_idx & 0xFFFF));
	csg_vdom_mark_dirty(&b->vdom);
}
