#include "csg_vdom.h"

#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t i = 0;
	while (src[i] != '\0' && i + 1u < cap) {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

static size_t str_len(const char *s) {
	if (!s) return 0;
	size_t n = 0;
	while (s[n] != '\0') n++;
	return n;
}

static bool str_eq(const char *a, const char *b) {
	if (!a && !b) return true;
	if (!a || !b) return false;
	size_t i = 0;
	while (a[i] != '\0' && b[i] != '\0') {
		if (a[i] != b[i]) return false;
		i++;
	}
	return a[i] == b[i];
}

static csg_vdom_tree_t *back_tree(csg_vdom_t *v) {
	return &v->trees[v->front_idx ^ 1u];
}

static csg_vdom_tree_t *front_tree(csg_vdom_t *v) {
	return &v->trees[v->front_idx];
}

static csg_vdom_node_t *find_node(csg_vdom_tree_t *t, uint16_t id) {
	for (uint16_t i = 0; i < t->count; i++) {
		if (t->nodes[i].in_use && t->nodes[i].id == id) return &t->nodes[i];
	}
	return NULL;
}

/* --- Patch writer helpers --- */

static bool patch_put_u8(csg_vdom_t *v, uint8_t b) {
	if (v->patch_len + 1u > CSG_VDOM_PATCH_CAP) return false;
	v->patch_buf[v->patch_len++] = b;
	return true;
}

static bool patch_put_u16(csg_vdom_t *v, uint16_t x) {
	if (v->patch_len + 2u > CSG_VDOM_PATCH_CAP) return false;
	v->patch_buf[v->patch_len++] = (uint8_t)((x >> 8) & 0xFFu);
	v->patch_buf[v->patch_len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool patch_put_bytes(csg_vdom_t *v, const void *src, size_t n) {
	if (v->patch_len + n > CSG_VDOM_PATCH_CAP) return false;
	if (n > 0) memcpy(v->patch_buf + v->patch_len, src, n);
	v->patch_len += (uint32_t)n;
	return true;
}

static void emit_create_elem(csg_vdom_t *v, const csg_vdom_node_t *n) {
	size_t tlen = str_len(n->tag);
	if (tlen > 255u) tlen = 255u;
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_CREATE_ELEM)) return;
	patch_put_u16(v, n->id);
	patch_put_u16(v, n->parent_id);
	patch_put_u8(v, (uint8_t)tlen);
	patch_put_bytes(v, n->tag, tlen);
	v->patch_op_count++;
}

static void emit_set_text(csg_vdom_t *v, uint16_t id, const char *text) {
	size_t len = str_len(text);
	if (len > 65535u) len = 65535u;
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	patch_put_u16(v, id);
	patch_put_u16(v, (uint16_t)len);
	patch_put_bytes(v, text, len);
	v->patch_op_count++;
}

static void emit_set_attr(csg_vdom_t *v, uint16_t id, const char *k, const char *val) {
	size_t klen = str_len(k);
	size_t vlen = str_len(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	patch_put_u16(v, id);
	patch_put_u8(v, (uint8_t)klen);
	patch_put_bytes(v, k, klen);
	patch_put_u16(v, (uint16_t)vlen);
	patch_put_bytes(v, val, vlen);
	v->patch_op_count++;
}

static void emit_remove_attr(csg_vdom_t *v, uint16_t id, const char *k) {
	size_t klen = str_len(k);
	if (klen > 255u) klen = 255u;
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_REMOVE_ATTR)) return;
	patch_put_u16(v, id);
	patch_put_u8(v, (uint8_t)klen);
	patch_put_bytes(v, k, klen);
	v->patch_op_count++;
}

static void emit_set_style(csg_vdom_t *v, uint16_t id, const char *prop, const char *val) {
	size_t plen = str_len(prop);
	size_t vlen = str_len(val);
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_SET_STYLE)) return;
	patch_put_u16(v, id);
	patch_put_u8(v, (uint8_t)plen);
	patch_put_bytes(v, prop, plen);
	patch_put_u8(v, (uint8_t)vlen);
	patch_put_bytes(v, val, vlen);
	v->patch_op_count++;
}

static void emit_remove_node(csg_vdom_t *v, uint16_t id) {
	if (!patch_put_u8(v, (uint8_t)CSG_PATCH_REMOVE_NODE)) return;
	patch_put_u16(v, id);
	v->patch_op_count++;
}

void csg_vdom_init(csg_vdom_t *v, csg_vdom_event_fn on_event, void *user) {
	memset(v, 0, sizeof(*v));
	v->dirty      = true;
	v->on_event   = on_event;
	v->event_user = user;
}

void csg_vdom_mark_dirty(csg_vdom_t *v) {
	if (v) v->dirty = true;
}

void csg_vdom_begin_frame(csg_vdom_t *v) {
	csg_vdom_tree_t *bt = back_tree(v);
	bt->count = 0;
}

uint16_t csg_vdom_elem(csg_vdom_t *v, uint16_t id, uint16_t parent_id, const char *tag) {
	csg_vdom_tree_t *bt = back_tree(v);
	if (bt->count >= CSG_VDOM_MAX_NODES) return 0;
	csg_vdom_node_t *n = &bt->nodes[bt->count++];
	memset(n, 0, sizeof(*n));
	n->in_use    = true;
	n->id        = id;
	n->parent_id = parent_id;
	copy_str(n->tag, sizeof(n->tag), tag);
	return id;
}

void csg_vdom_text(csg_vdom_t *v, uint16_t id, const char *text) {
	csg_vdom_node_t *n = find_node(back_tree(v), id);
	if (!n) return;
	copy_str(n->text, sizeof(n->text), text);
}

void csg_vdom_attr(csg_vdom_t *v, uint16_t id, const char *key, const char *val) {
	csg_vdom_node_t *n = find_node(back_tree(v), id);
	if (!n || !key) return;
	for (uint8_t i = 0; i < n->attr_count; i++) {
		if (str_eq(n->attrs[i].key, key)) {
			copy_str(n->attrs[i].val, sizeof(n->attrs[i].val), val);
			return;
		}
	}
	if (n->attr_count >= CSG_VDOM_MAX_ATTRS) return;
	csg_vdom_kv_t *kv = &n->attrs[n->attr_count++];
	copy_str(kv->key, sizeof(kv->key), key);
	copy_str(kv->val, sizeof(kv->val), val);
}

void csg_vdom_style(csg_vdom_t *v, uint16_t id, const char *prop, const char *val) {
	csg_vdom_node_t *n = find_node(back_tree(v), id);
	if (!n || !prop) return;
	for (uint8_t i = 0; i < n->style_count; i++) {
		if (str_eq(n->styles[i].key, prop)) {
			copy_str(n->styles[i].val, sizeof(n->styles[i].val), val);
			return;
		}
	}
	if (n->style_count >= CSG_VDOM_MAX_STYLES) return;
	csg_vdom_kv_t *kv = &n->styles[n->style_count++];
	copy_str(kv->key, sizeof(kv->key), prop);
	copy_str(kv->val, sizeof(kv->val), val);
}

void csg_vdom_on(csg_vdom_t *v, uint16_t id, csg_dom_event_type_t ev, uint16_t handler_id) {
	csg_vdom_node_t *n = find_node(back_tree(v), id);
	if (!n) return;
	n->handler_id = handler_id;
	n->event_mask |= (uint8_t)(1u << (uint8_t)ev);
}

static const csg_uikit_surface_t *g_registered_surfaces[CSG_SURF_ID_COUNT];

bool csg_vdom_register_surface(csg_uikit_surface_id_t id, const csg_uikit_surface_t *surface) {
	if ((unsigned)id >= (unsigned)CSG_SURF_ID_COUNT || !surface) return false;
	g_registered_surfaces[(unsigned)id] = surface;
	return true;
}

const csg_uikit_surface_t *csg_vdom_get_surface(csg_uikit_surface_id_t id) {
	if ((unsigned)id >= (unsigned)CSG_SURF_ID_COUNT) return NULL;
	return g_registered_surfaces[(unsigned)id];
}

bool csg_vdom_mount_registered(csg_vdom_t *v, csg_uikit_surface_id_t id) {
	const csg_uikit_surface_t *s = csg_vdom_get_surface(id);
	if (!v || !s) return false;
	csg_vdom_mount_surface(v, s);
	return true;
}

typedef struct {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	bool     overflow;
} csg_raw_patch_writer_t;

static bool raw_put_u8(csg_raw_patch_writer_t *w, uint8_t b) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = b;
	return true;
}

static bool raw_put_u16(csg_raw_patch_writer_t *w, uint16_t x) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool raw_put_bytes(csg_raw_patch_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void raw_emit_set_attr(csg_raw_patch_writer_t *w, uint16_t id,
                              const char *k, const char *val) {
	size_t klen = str_len(k);
	size_t vlen = str_len(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!raw_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	raw_put_u16(w, id);
	raw_put_u8(w, (uint8_t)klen);
	raw_put_bytes(w, k, klen);
	raw_put_u16(w, (uint16_t)vlen);
	raw_put_bytes(w, val, vlen);
}

uint32_t csg_vdom_emit_surface_isolated(const csg_uikit_surface_t *surface,
                                        uint8_t *out_buf, uint32_t out_cap) {
	if (!surface || !out_buf || out_cap == 0u) return 0u;
	if (surface->node_count > 0u && !surface->nodes) return 0u;

	csg_raw_patch_writer_t w;
	w.buf      = out_buf;
	w.cap      = out_cap;
	w.len      = 0u;
	w.overflow = false;

	if (!raw_put_u8(&w, (uint8_t)CSG_PATCH_CLEAR_ROOT)) return 0u;

	for (size_t i = 0; i < surface->node_count; i++) {
		const csg_uikit_node_t *sn = &surface->nodes[i];
		const char *tag = (sn->tag && sn->tag[0]) ? sn->tag : "div";
		size_t tlen = str_len(tag);
		if (tlen > 255u) tlen = 255u;
		if (!raw_put_u8(&w, (uint8_t)CSG_PATCH_CREATE_ELEM)) return 0u;
		raw_put_u16(&w, sn->id);
		raw_put_u16(&w, sn->parent_id);
		raw_put_u8(&w, (uint8_t)tlen);
		raw_put_bytes(&w, tag, tlen);

		if (sn->dom_id && sn->dom_id[0]) {
			raw_emit_set_attr(&w, sn->id, "id", sn->dom_id);
		}
		if (sn->classes && sn->classes[0]) {
			raw_emit_set_attr(&w, sn->id, "class", sn->classes);
		}
		if (sn->text && sn->text[0]) {
			size_t len = str_len(sn->text);
			if (len > 65535u) len = 65535u;
			if (!raw_put_u8(&w, (uint8_t)CSG_PATCH_SET_TEXT)) return 0u;
			raw_put_u16(&w, sn->id);
			raw_put_u16(&w, (uint16_t)len);
			raw_put_bytes(&w, sn->text, len);
		}
		if (w.overflow) return 0u;
	}
	return w.overflow ? 0u : w.len;
}

void csg_vdom_mount_surface(csg_vdom_t *v, const csg_uikit_surface_t *surface) {
	if (!v || !surface || !surface->nodes) return;
	for (size_t i = 0; i < surface->node_count; i++) {
		const csg_uikit_node_t *sn = &surface->nodes[i];
		uint16_t nid = csg_vdom_elem(v, sn->id, sn->parent_id, sn->tag ? sn->tag : "div");
		if (nid == 0) break;
		if (sn->dom_id && sn->dom_id[0]) csg_vdom_attr(v, nid, "id", sn->dom_id);
		if (sn->classes && sn->classes[0]) csg_vdom_attr(v, nid, "class", sn->classes);
		if (sn->text && sn->text[0]) csg_vdom_text(v, nid, sn->text);
		if (sn->event_id != 0 && sn->event_mask != 0) {
			csg_vdom_node_t *dn = find_node(back_tree(v), nid);
			if (dn) {
				dn->handler_id = sn->event_id;
				dn->event_mask = sn->event_mask;
			}
		}
	}
}

static const char *find_kv(const csg_vdom_kv_t *arr, uint8_t count, const char *key) {
	for (uint8_t i = 0; i < count; i++) {
		if (str_eq(arr[i].key, key)) return arr[i].val;
	}
	return NULL;
}

uint32_t csg_vdom_commit(csg_vdom_t *v) {
	v->patch_len = 0;
	v->patch_op_count = 0;

	csg_vdom_tree_t *old_t = front_tree(v);
	csg_vdom_tree_t *new_t = back_tree(v);

	/* 1. Remove nodes that no longer exist in new_t */
	for (uint16_t i = 0; i < old_t->count; i++) {
		const csg_vdom_node_t *on = &old_t->nodes[i];
		if (!on->in_use) continue;
		if (!find_node(new_t, on->id)) {
			emit_remove_node(v, on->id);
		}
	}

	/* 2. Create new nodes or diff existing nodes */
	for (uint16_t i = 0; i < new_t->count; i++) {
		const csg_vdom_node_t *nn = &new_t->nodes[i];
		if (!nn->in_use) continue;
		const csg_vdom_node_t *on = find_node(old_t, nn->id);

		if (!on || !str_eq(on->tag, nn->tag) || on->parent_id != nn->parent_id) {
			if (on) emit_remove_node(v, on->id);
			emit_create_elem(v, nn);
			if (nn->text[0] != '\0') {
				emit_set_text(v, nn->id, nn->text);
			}
			for (uint8_t a = 0; a < nn->attr_count; a++) {
				emit_set_attr(v, nn->id, nn->attrs[a].key, nn->attrs[a].val);
			}
			for (uint8_t s = 0; s < nn->style_count; s++) {
				emit_set_style(v, nn->id, nn->styles[s].key, nn->styles[s].val);
			}
			continue;
		}

		/* Diff text */
		if (!str_eq(on->text, nn->text)) {
			emit_set_text(v, nn->id, nn->text);
		}

		/* Diff attributes */
		for (uint8_t a = 0; a < on->attr_count; a++) {
			if (!find_kv(nn->attrs, nn->attr_count, on->attrs[a].key)) {
				emit_remove_attr(v, nn->id, on->attrs[a].key);
			}
		}
		for (uint8_t a = 0; a < nn->attr_count; a++) {
			const char *prev = find_kv(on->attrs, on->attr_count, nn->attrs[a].key);
			if (!prev || !str_eq(prev, nn->attrs[a].val)) {
				emit_set_attr(v, nn->id, nn->attrs[a].key, nn->attrs[a].val);
			}
		}

		/* Diff inline styles */
		for (uint8_t s = 0; s < on->style_count; s++) {
			if (!find_kv(nn->styles, nn->style_count, on->styles[s].key)) {
				emit_set_style(v, nn->id, on->styles[s].key, "");
			}
		}
		for (uint8_t s = 0; s < nn->style_count; s++) {
			const char *prev = find_kv(on->styles, on->style_count, nn->styles[s].key);
			if (!prev || !str_eq(prev, nn->styles[s].val)) {
				emit_set_style(v, nn->id, nn->styles[s].key, nn->styles[s].val);
			}
		}
	}

	v->front_idx ^= 1u;
	v->dirty = false;
	v->commit_count++;
	return v->patch_len;
}

uint32_t csg_vdom_idle_tick(csg_vdom_t *v) {
	if (!v || v->dirty) return 0;
	v->patch_len = 0;
	v->patch_op_count = 0;
	v->idle_ticks++;
	return 0;
}

bool csg_vdom_dispatch_event(csg_vdom_t *v, uint16_t node_id, csg_dom_event_type_t type,
                             const char *payload, size_t len) {
	if (!v || !v->on_event) return false;
	const csg_vdom_node_t *n = find_node(front_tree(v), node_id);
	if (!n) return false;
	if ((n->event_mask & (uint8_t)(1u << (uint8_t)type)) == 0) return false;
	v->on_event(v->event_user, node_id, n->handler_id, type, payload, len);
	return true;
}

const csg_vdom_tree_t *csg_vdom_front(const csg_vdom_t *v) {
	return &v->trees[v->front_idx];
}
