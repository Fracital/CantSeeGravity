#ifndef CSG_VDOM_H
#define CSG_VDOM_H

#include "csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_VDOM_MAX_NODES     128u
#define CSG_VDOM_MAX_ATTRS     8u
#define CSG_VDOM_MAX_STYLES    8u
#define CSG_VDOM_TAG_MAX       16u
#define CSG_VDOM_KEY_MAX       24u
#define CSG_VDOM_VAL_MAX       96u
#define CSG_VDOM_TEXT_MAX      160u
#define CSG_VDOM_PATCH_CAP     16384u

typedef enum {
	CSG_PATCH_CREATE_ELEM = 0x01,
	CSG_PATCH_SET_TEXT    = 0x02,
	CSG_PATCH_SET_ATTR    = 0x03,
	CSG_PATCH_REMOVE_ATTR = 0x04,
	CSG_PATCH_SET_STYLE   = 0x05,
	CSG_PATCH_REMOVE_NODE      = 0x06,
	CSG_PATCH_CLEAR_ROOT       = 0x07,
	CSG_PATCH_SET_SVG          = 0x08,
	CSG_PATCH_REPLACE_CHILDREN = 0x09
} csg_patch_op_t;

typedef enum {
	CSG_EV_CLICK   = 1,
	CSG_EV_INPUT   = 2,
	CSG_EV_SUBMIT  = 3,
	CSG_EV_KEYDOWN = 4
} csg_dom_event_type_t;

typedef struct {
	char key[CSG_VDOM_KEY_MAX];
	char val[CSG_VDOM_VAL_MAX];
} csg_vdom_kv_t;

typedef struct {
	bool          in_use;
	uint16_t      id;
	uint16_t      parent_id;
	char          tag[CSG_VDOM_TAG_MAX];
	char          text[CSG_VDOM_TEXT_MAX];
	uint8_t       attr_count;
	csg_vdom_kv_t attrs[CSG_VDOM_MAX_ATTRS];
	uint8_t       style_count;
	csg_vdom_kv_t styles[CSG_VDOM_MAX_STYLES];
	uint16_t      handler_id;
	uint8_t       event_mask;
} csg_vdom_node_t;

typedef struct {
	csg_vdom_node_t nodes[CSG_VDOM_MAX_NODES];
	uint16_t        count;
} csg_vdom_tree_t;

typedef void (*csg_vdom_event_fn)(void *user, uint16_t node_id, uint16_t handler_id,
                                  csg_dom_event_type_t type, const char *payload, size_t len);

typedef struct {
	csg_vdom_tree_t   trees[2];
	uint8_t           front_idx;
	bool              dirty;
	uint8_t           patch_buf[CSG_VDOM_PATCH_CAP];
	uint32_t          patch_len;
	uint32_t          patch_op_count;
	uint64_t          alloc_count; /* Tracked for no-alloc idle invariant */
	uint64_t          commit_count;
	uint64_t          idle_ticks;
	csg_vdom_event_fn on_event;
	void             *event_user;
} csg_vdom_t;

void     csg_vdom_init(csg_vdom_t *v, csg_vdom_event_fn on_event, void *user);
void     csg_vdom_mark_dirty(csg_vdom_t *v);

/* Build next frame into back buffer (zero heap allocations) */
void     csg_vdom_begin_frame(csg_vdom_t *v);
uint16_t csg_vdom_elem(csg_vdom_t *v, uint16_t id, uint16_t parent_id, const char *tag);
void     csg_vdom_text(csg_vdom_t *v, uint16_t id, const char *text);
void     csg_vdom_attr(csg_vdom_t *v, uint16_t id, const char *key, const char *val);
void     csg_vdom_style(csg_vdom_t *v, uint16_t id, const char *prop, const char *val);
void     csg_vdom_on(csg_vdom_t *v, uint16_t id, csg_dom_event_type_t ev, uint16_t handler_id);
void     csg_vdom_mount_surface(csg_vdom_t *v, const csg_uikit_surface_t *surface);

/* Static zero-alloc surface registry shared by ported UIKit surfaces, @hmr and @cjs-identity */
bool                       csg_vdom_register_surface(csg_uikit_surface_id_t id,
                                                     const csg_uikit_surface_t *surface);
const csg_uikit_surface_t *csg_vdom_get_surface(csg_uikit_surface_id_t id);
bool                       csg_vdom_mount_registered(csg_vdom_t *v, csg_uikit_surface_id_t id);

/* Emit a standalone full-mount patch stream into out_buf without mutating any vdom trees. */
uint32_t csg_vdom_emit_surface_isolated(const csg_uikit_surface_t *surface,
                                        uint8_t *out_buf, uint32_t out_cap);

/* Diff back against front, emit compact binary patches, swap buffers */
uint32_t csg_vdom_commit(csg_vdom_t *v);

/* No-alloc idle path: returns 0 without touching trees when !dirty */
uint32_t csg_vdom_idle_tick(csg_vdom_t *v);

/* Route a DOM event back to C handler */
bool     csg_vdom_dispatch_event(csg_vdom_t *v, uint16_t node_id, csg_dom_event_type_t type,
                                 const char *payload, size_t len);

/* Read-only accessors */
const csg_vdom_tree_t *csg_vdom_front(const csg_vdom_t *v);

#ifdef __cplusplus
}
#endif

#endif /* CSG_VDOM_H */
