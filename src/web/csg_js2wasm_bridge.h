#ifndef CSG_JS2WASM_BRIDGE_H
#define CSG_JS2WASM_BRIDGE_H

#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_J2W_CONV_ID_MAX               96u
#define CSG_J2W_MAX_LISTENERS             64u
#define CSG_J2W_ROOT_NODE_ID              1u
#define CSG_J2W_DEFAULT_SOFT_BUDGET_BYTES (128u * 1024u * 1024u)
#define CSG_J2W_DEFAULT_HARD_BUDGET_BYTES (256u * 1024u * 1024u)

typedef enum {
	CSG_J2W_BUDGET_OK        = 0,
	CSG_J2W_BUDGET_SOFT_WARN = 1,
	CSG_J2W_BUDGET_EVICTED   = 2
} csg_j2w_budget_status_t;

typedef int32_t (*csg_j2w_vdom_str_to_i32_fn)(void *user_data,
                                              const uint8_t *ptr,
                                              size_t len);
typedef int32_t (*csg_j2w_vdom_two_i32_to_i32_fn)(void *user_data,
                                                  int32_t parent_id,
                                                  int32_t child_id);
typedef void (*csg_j2w_vdom_set_text_fn)(void *user_data,
                                         int32_t node_id,
                                         const uint8_t *ptr,
                                         size_t len);
typedef int32_t (*csg_j2w_vdom_get_text_fn)(void *user_data,
                                            int32_t node_id,
                                            uint8_t *out_ptr,
                                            size_t max_len);
typedef void (*csg_j2w_vdom_set_attr_fn)(void *user_data,
                                         int32_t node_id,
                                         const uint8_t *k_ptr,
                                         size_t k_len,
                                         const uint8_t *v_ptr,
                                         size_t v_len);
typedef int32_t (*csg_j2w_vdom_get_attr_fn)(void *user_data,
                                            int32_t node_id,
                                            const uint8_t *k_ptr,
                                            size_t k_len,
                                            uint8_t *out_ptr,
                                            size_t max_len);
typedef void (*csg_j2w_vdom_add_listener_fn)(void *user_data,
                                             int32_t node_id,
                                             const uint8_t *ev_ptr,
                                             size_t ev_len,
                                             int32_t cb_idx);

/* ABI-compatible host vtable for powerMouse env::vdom_* imports (8 functions). */
typedef struct {
	csg_j2w_vdom_str_to_i32_fn     vdom_get_by_id;
	csg_j2w_vdom_str_to_i32_fn     vdom_create_el;
	csg_j2w_vdom_two_i32_to_i32_fn vdom_append_child;
	csg_j2w_vdom_set_text_fn       vdom_set_text;
	csg_j2w_vdom_get_text_fn       vdom_get_text;
	csg_j2w_vdom_set_attr_fn       vdom_set_attr;
	csg_j2w_vdom_get_attr_fn       vdom_get_attr;
	csg_j2w_vdom_add_listener_fn   vdom_add_listener;
} csg_j2w_vdom_bindings_t;

typedef void (*csg_j2w_event_cb)(void *user,
                                 uint16_t node_id,
                                 int32_t cb_idx,
                                 csg_dom_event_type_t ev_type,
                                 const char *payload,
                                 size_t len);

typedef struct {
	uint16_t             node_id;
	csg_dom_event_type_t ev_type;
	int32_t              cb_idx;
} csg_j2w_listener_t;

typedef struct {
	char               conversation_id[CSG_J2W_CONV_ID_MAX];
	uint64_t           generation;
	uint16_t           next_node_id;
	uint16_t           listener_count;
	csg_j2w_listener_t listeners[CSG_J2W_MAX_LISTENERS];
	size_t             wasm_linear_bytes;
} csg_j2w_session_t;

typedef struct {
	csg_vdom_t         vdom;
	csg_j2w_session_t *session;
	bool               needs_back_sync;

	size_t             soft_budget_bytes;
	size_t             hard_budget_bytes;

	uint64_t           mount_count;
	uint64_t           unmount_count;
	uint64_t           heap_alloc_count;
	uint64_t           heap_free_count;
	size_t             heap_live_bytes;
	uint64_t           budget_reject_count;
	uint64_t           budget_evict_count;

	csg_j2w_event_cb   on_event;
	void              *event_user;
} csg_j2w_bridge_t;

/* Lifecycle and memory budget API */
void csg_j2w_init(csg_j2w_bridge_t *b,
                  size_t soft_budget_bytes,
                  size_t hard_budget_bytes,
                  csg_j2w_event_cb on_event,
                  void *event_user);
void csg_j2w_set_budget(csg_j2w_bridge_t *b,
                        size_t soft_budget_bytes,
                        size_t hard_budget_bytes);
bool csg_j2w_mount_chat(csg_j2w_bridge_t *b, const char *conversation_id);
bool csg_j2w_unmount_chat(csg_j2w_bridge_t *b);
uint32_t csg_j2w_commit(csg_j2w_bridge_t *b);
bool csg_j2w_dispatch_event(csg_j2w_bridge_t *b,
                            uint16_t node_id,
                            csg_dom_event_type_t type,
                            const char *payload,
                            size_t len);
void csg_j2w_report_linear_memory(csg_j2w_bridge_t *b, size_t linear_bytes);
size_t csg_j2w_memory_bytes(const csg_j2w_bridge_t *b);
csg_j2w_budget_status_t csg_j2w_enforce_budget(csg_j2w_bridge_t *b);
uint16_t csg_j2w_active_node_count(const csg_j2w_bridge_t *b);
bool csg_j2w_is_mounted(const csg_j2w_bridge_t *b);

/* Fill ABI vtable with the 8 C11 csg_vdom_t-backed host bindings */
void csg_j2w_fill_vdom_bindings(csg_j2w_vdom_bindings_t *out);

/* 8 env::vdom_* host bindings backed directly by csg_vdom_t */
int32_t csg_j2w_vdom_get_by_id(void *user_data, const uint8_t *ptr, size_t len);
int32_t csg_j2w_vdom_create_el(void *user_data, const uint8_t *ptr, size_t len);
int32_t csg_j2w_vdom_append_child(void *user_data, int32_t parent_id, int32_t child_id);
void    csg_j2w_vdom_set_text(void *user_data,
                              int32_t node_id,
                              const uint8_t *ptr,
                              size_t len);
int32_t csg_j2w_vdom_get_text(void *user_data,
                              int32_t node_id,
                              uint8_t *out_ptr,
                              size_t max_len);
void    csg_j2w_vdom_set_attr(void *user_data,
                              int32_t node_id,
                              const uint8_t *k_ptr,
                              size_t k_len,
                              const uint8_t *v_ptr,
                              size_t v_len);
int32_t csg_j2w_vdom_get_attr(void *user_data,
                              int32_t node_id,
                              const uint8_t *k_ptr,
                              size_t k_len,
                              uint8_t *out_ptr,
                              size_t max_len);
void    csg_j2w_vdom_add_listener(void *user_data,
                                  int32_t node_id,
                                  const uint8_t *ev_ptr,
                                  size_t ev_len,
                                  int32_t cb_idx);

#ifdef __cplusplus
}
#endif

#endif /* CSG_JS2WASM_BRIDGE_H */
