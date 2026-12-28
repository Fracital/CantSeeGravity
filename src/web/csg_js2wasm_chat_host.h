#ifndef CSG_JS2WASM_CHAT_HOST_H
#define CSG_JS2WASM_CHAT_HOST_H

#include "web/csg_js2wasm_bridge.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_J2W_HOST_MAX_WARM_CAP      8u
#define CSG_J2W_HOST_DEFAULT_MAX_WARM  2u
#define CSG_J2W_HOST_DEFAULT_MAX_BYTES (256u * 1024u * 1024u)

#define CSG_J2W_EV_MASK(ev)     ((uint8_t)(1u << (uint8_t)(ev)))
#define CSG_J2W_EV_MASK_CLICK   CSG_J2W_EV_MASK(CSG_EV_CLICK)
#define CSG_J2W_EV_MASK_INPUT   CSG_J2W_EV_MASK(CSG_EV_INPUT)
#define CSG_J2W_EV_MASK_SUBMIT  CSG_J2W_EV_MASK(CSG_EV_SUBMIT)
#define CSG_J2W_EV_MASK_KEYDOWN CSG_J2W_EV_MASK(CSG_EV_KEYDOWN)

typedef struct csg_j2w_host csg_j2w_host_t;

typedef void (*csg_j2w_host_event_cb)(void *user,
                                      const char *conversation_id,
                                      uint16_t node_id,
                                      int32_t cb_idx,
                                      csg_dom_event_type_t ev_type,
                                      const char *payload,
                                      size_t len);

typedef struct {
	bool              in_use;
	char              conversation_id[CSG_J2W_CONV_ID_MAX];
	uint64_t          last_used_tick;
	csg_j2w_bridge_t *bridge;
	csg_j2w_host_t   *owner;
} csg_j2w_host_slot_t;

struct csg_j2w_host {
	csg_j2w_host_slot_t   slots[CSG_J2W_HOST_MAX_WARM_CAP];
	uint32_t              max_warm;
	size_t                memory_ceiling_bytes;
	int32_t               active_slot;
	uint64_t              lru_clock;

	uint64_t              switch_count;
	uint64_t              cache_hit_count;
	uint64_t              cache_miss_count;
	uint64_t              evict_count;
	uint64_t              budget_evict_count;
	uint64_t              slot_alloc_count;
	uint64_t              slot_free_count;
	size_t                slot_live_bytes;
	size_t                last_patch_bytes;
	uint32_t              last_ops_count;
	uint64_t              eval_count;

	csg_j2w_host_event_cb on_event;
	void                 *event_user;
};

/* Lifecycle and LRU multi-chat host API */
void     csg_j2w_host_init(csg_j2w_host_t *host,
                           uint32_t max_warm,
                           size_t memory_ceiling_bytes,
                           csg_j2w_host_event_cb on_event,
                           void *event_user);
void     csg_j2w_host_shutdown(csg_j2w_host_t *host);
bool     csg_j2w_host_switch_chat(csg_j2w_host_t *host,
                                  const char *conv_id,
                                  const char *initial_js);
bool     csg_j2w_host_dispatch(csg_j2w_host_t *host,
                               uint16_t node_id,
                               uint8_t event_mask,
                               const char *payload,
                               size_t payload_len);
bool     csg_j2w_host_eval(csg_j2w_host_t *host,
                           const char *script,
                           size_t *out_patch_bytes);
uint32_t csg_j2w_host_evict_idle(csg_j2w_host_t *host);
size_t   csg_j2w_host_active_bytes(const csg_j2w_host_t *host);
uint32_t csg_j2w_host_warm_count(const csg_j2w_host_t *host);
uint16_t csg_j2w_host_active_node_count(const csg_j2w_host_t *host);
size_t   csg_j2w_host_last_patch_bytes(const csg_j2w_host_t *host);
uint32_t csg_j2w_host_last_ops_count(const csg_j2w_host_t *host);
uint64_t csg_j2w_host_eval_count(const csg_j2w_host_t *host);

/* Read-only and active-session inspection helpers */
csg_j2w_bridge_t *csg_j2w_host_active_bridge(csg_j2w_host_t *host);
const char       *csg_j2w_host_active_conv_id(const csg_j2w_host_t *host);
bool              csg_j2w_host_is_warm(const csg_j2w_host_t *host,
                                       const char *conv_id);
size_t            csg_j2w_host_last_patch_hex(const csg_j2w_host_t *host,
                                              char *out_hex,
                                              size_t out_cap);
size_t            csg_j2w_host_snapshot_nodes_json(const csg_j2w_host_t *host,
                                                   char *out_json,
                                                   size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_JS2WASM_CHAT_HOST_H */
