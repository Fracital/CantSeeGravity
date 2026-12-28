#if !defined(_WIN32) && !defined(CSG_WASM) && !defined(_POSIX_C_SOURCE) && !defined(_GNU_SOURCE)
#define _POSIX_C_SOURCE 200809L
#endif

#include "web/csg_js2wasm_chat_host.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void copy_conv_id(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t len = strlen(src);
	if (len >= cap) len = cap - 1u;
	if (len > 0u) memcpy(dst, src, len);
	dst[len] = '\0';
}

static void host_bridge_event_trampoline(void *user,
                                         uint16_t node_id,
                                         int32_t cb_idx,
                                         csg_dom_event_type_t ev_type,
                                         const char *payload,
                                         size_t len) {
	csg_j2w_host_slot_t *slot = (csg_j2w_host_slot_t *)user;
	if (!slot || !slot->in_use || !slot->owner || !slot->owner->on_event) return;
	slot->owner->on_event(slot->owner->event_user,
	                      slot->conversation_id,
	                      node_id,
	                      cb_idx,
	                      ev_type,
	                      payload,
	                      len);
}

static int32_t find_slot_by_conv_id(const csg_j2w_host_t *host, const char *conv_id) {
	if (!host || !conv_id || conv_id[0] == '\0') return -1;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (host->slots[i].in_use &&
		    strcmp(host->slots[i].conversation_id, conv_id) == 0) {
			return (int32_t)i;
		}
	}
	return -1;
}

static int32_t find_free_slot(const csg_j2w_host_t *host) {
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (!host->slots[i].in_use) return (int32_t)i;
	}
	return -1;
}

static int32_t find_lru_slot(const csg_j2w_host_t *host, bool skip_active) {
	int32_t best = -1;
	uint64_t best_tick = 0u;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (!host->slots[i].in_use) continue;
		if (skip_active && (int32_t)i == host->active_slot) continue;
		if (best < 0 || host->slots[i].last_used_tick < best_tick) {
			best = (int32_t)i;
			best_tick = host->slots[i].last_used_tick;
		}
	}
	return best;
}

static void evict_slot(csg_j2w_host_t *host, int32_t idx, bool count_evict) {
	if (!host || idx < 0 || (uint32_t)idx >= CSG_J2W_HOST_MAX_WARM_CAP) return;
	csg_j2w_host_slot_t *slot = &host->slots[idx];
	if (!slot->in_use) return;

	if (slot->bridge) {
		csg_j2w_unmount_chat(slot->bridge);
		free(slot->bridge);
		slot->bridge = NULL;
		host->slot_free_count++;
		if (host->slot_live_bytes >= sizeof(csg_j2w_bridge_t)) {
			host->slot_live_bytes -= sizeof(csg_j2w_bridge_t);
		} else {
			host->slot_live_bytes = 0u;
		}
	}

	slot->in_use = false;
	slot->conversation_id[0] = '\0';
	slot->last_used_tick = 0u;
	slot->owner = NULL;

	if (host->active_slot == idx) {
		host->active_slot = -1;
		host->last_patch_bytes = 0u;
		host->last_ops_count = 0u;
	}
	if (count_evict) {
		host->evict_count++;
	}
}

static bool enforce_memory_ceiling(csg_j2w_host_t *host) {
	if (!host || host->memory_ceiling_bytes == 0u) return true;

	while (csg_j2w_host_active_bytes(host) > host->memory_ceiling_bytes) {
		int32_t idle_lru = find_lru_slot(host, true);
		if (idle_lru >= 0) {
			evict_slot(host, idle_lru, true);
			host->budget_evict_count++;
			continue;
		}
		if (host->active_slot >= 0) {
			evict_slot(host, host->active_slot, true);
			host->budget_evict_count++;
		}
		return false;
	}
	return true;
}

void csg_j2w_host_init(csg_j2w_host_t *host,
                       uint32_t max_warm,
                       size_t memory_ceiling_bytes,
                       csg_j2w_host_event_cb on_event,
                       void *event_user) {
	if (!host) return;
	memset(host, 0, sizeof(*host));

#if !defined(_WIN32) && !defined(CSG_WASM)
	/* Cranelift JIT worker threads inside libjs2wasm_runner.a overflow Rust's 2 MiB default stack. */
	if (!getenv("RUST_MIN_STACK")) {
		setenv("RUST_MIN_STACK", "16777216", 0);
	}
#endif

	if (max_warm == 0u) {
		max_warm = CSG_J2W_HOST_DEFAULT_MAX_WARM;
	} else if (max_warm > CSG_J2W_HOST_MAX_WARM_CAP) {
		max_warm = CSG_J2W_HOST_MAX_WARM_CAP;
	}

	host->max_warm = max_warm;
	host->memory_ceiling_bytes = memory_ceiling_bytes > 0u
	                                 ? memory_ceiling_bytes
	                                 : CSG_J2W_HOST_DEFAULT_MAX_BYTES;
	host->active_slot = -1;
	host->on_event    = on_event;
	host->event_user  = event_user;
}

void csg_j2w_host_shutdown(csg_j2w_host_t *host) {
	if (!host) return;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (host->slots[i].in_use) {
			evict_slot(host, (int32_t)i, false);
		}
	}
	host->active_slot = -1;
	host->last_patch_bytes = 0u;
	host->last_ops_count = 0u;
}

bool csg_j2w_host_switch_chat(csg_j2w_host_t *host,
                              const char *conv_id,
                              const char *initial_js) {
	if (!host || !conv_id || conv_id[0] == '\0') return false;

	int32_t existing = find_slot_by_conv_id(host, conv_id);
	if (existing >= 0) {
		host->slots[existing].last_used_tick = ++host->lru_clock;
		host->active_slot = existing;
		host->last_patch_bytes = host->slots[existing].bridge
		                             ? (size_t)host->slots[existing].bridge->vdom.patch_len
		                             : 0u;
		host->last_ops_count = host->slots[existing].bridge
		                           ? host->slots[existing].bridge->vdom.patch_op_count
		                           : 0u;
		host->switch_count++;
		host->cache_hit_count++;
		return enforce_memory_ceiling(host);
	}

	/* Evict least-recently-used sessions before mounting a new chat. */
	while (csg_j2w_host_warm_count(host) >= host->max_warm) {
		int32_t victim = find_lru_slot(host, false);
		if (victim < 0) break;
		evict_slot(host, victim, true);
	}

	int32_t slot_idx = find_free_slot(host);
	if (slot_idx < 0) return false;

	csg_j2w_bridge_t *bridge = (csg_j2w_bridge_t *)calloc(1u, sizeof(*bridge));
	if (!bridge) return false;

	host->slot_alloc_count++;
	host->slot_live_bytes += sizeof(*bridge);

	csg_j2w_host_slot_t *slot = &host->slots[slot_idx];
	slot->in_use = true;
	copy_conv_id(slot->conversation_id, sizeof(slot->conversation_id), conv_id);
	slot->bridge = bridge;
	slot->owner  = host;

	size_t soft_budget = host->memory_ceiling_bytes / 2u;
	if (soft_budget == 0u) soft_budget = host->memory_ceiling_bytes;
	csg_j2w_init(bridge,
	             soft_budget,
	             host->memory_ceiling_bytes,
	             host_bridge_event_trampoline,
	             slot);

	if (!csg_j2w_mount_chat(bridge, slot->conversation_id)) {
		evict_slot(host, slot_idx, false);
		return false;
	}

	size_t patch_bytes = (size_t)bridge->vdom.patch_len;
	uint32_t ops_count = bridge->vdom.patch_op_count;

	if (initial_js && initial_js[0] != '\0') {
#ifdef CSG_HAVE_JS2WASM_RUNNER
		int32_t rc = csg_j2w_eval(bridge,
		                          initial_js,
		                          strlen(initial_js),
		                          slot->conversation_id);
		if (rc != 0) {
			evict_slot(host, slot_idx, false);
			return false;
		}
		host->eval_count++;
		uint32_t committed = csg_j2w_commit(bridge);
		patch_bytes = committed > 0u ? (size_t)committed : (size_t)bridge->vdom.patch_len;
		ops_count = bridge->vdom.patch_op_count;
#else
		(void)initial_js;
#endif
	}

	slot->last_used_tick = ++host->lru_clock;
	host->active_slot = slot_idx;
	host->last_patch_bytes = patch_bytes;
	host->last_ops_count = ops_count;
	host->switch_count++;
	host->cache_miss_count++;

	return enforce_memory_ceiling(host);
}

bool csg_j2w_host_dispatch(csg_j2w_host_t *host,
                           uint16_t node_id,
                           uint8_t event_mask,
                           const char *payload,
                           size_t payload_len) {
	if (!host || host->active_slot < 0 || event_mask == 0u) return false;
	csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return false;

	static const csg_dom_event_type_t kEventTypes[4] = {
		CSG_EV_CLICK,
		CSG_EV_INPUT,
		CSG_EV_SUBMIT,
		CSG_EV_KEYDOWN
	};

	bool dispatched = false;
	for (size_t i = 0u; i < 4u; i++) {
		csg_dom_event_type_t ev = kEventTypes[i];
		if ((event_mask & CSG_J2W_EV_MASK(ev)) != 0u) {
			if (csg_j2w_dispatch_event(slot->bridge, node_id, ev, payload, payload_len)) {
				dispatched = true;
			}
		}
	}
	uint32_t committed = csg_j2w_commit(slot->bridge);
	host->last_patch_bytes = committed > 0u
	                             ? (size_t)committed
	                             : (size_t)slot->bridge->vdom.patch_len;
	host->last_ops_count = slot->bridge->vdom.patch_op_count;
	return dispatched;
}

bool csg_j2w_host_eval(csg_j2w_host_t *host,
                       const char *script,
                       size_t *out_patch_bytes) {
	if (out_patch_bytes) *out_patch_bytes = 0u;
	if (!host || host->active_slot < 0 || !script || script[0] == '\0') {
		return false;
	}
	csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return false;

#ifdef CSG_HAVE_JS2WASM_RUNNER
	int32_t rc = csg_j2w_eval(slot->bridge,
	                          script,
	                          strlen(script),
	                          slot->conversation_id);
	if (rc != 0) return false;
	host->eval_count++;
	uint32_t committed = csg_j2w_commit(slot->bridge);
	size_t patch_bytes = (size_t)committed;
	host->last_patch_bytes = patch_bytes;
	host->last_ops_count = committed > 0u ? slot->bridge->vdom.patch_op_count : 0u;
	if (out_patch_bytes) *out_patch_bytes = patch_bytes;
	return enforce_memory_ceiling(host);
#else
	(void)slot;
	return false;
#endif
}

uint32_t csg_j2w_host_evict_idle(csg_j2w_host_t *host) {
	if (!host) return 0u;
	uint32_t evicted = 0u;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (!host->slots[i].in_use) continue;
		if ((int32_t)i == host->active_slot) continue;
		evict_slot(host, (int32_t)i, true);
		evicted++;
	}
	return evicted;
}

size_t csg_j2w_host_active_bytes(const csg_j2w_host_t *host) {
	if (!host) return 0u;
	size_t total = 0u;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (!host->slots[i].in_use || !host->slots[i].bridge) continue;
		total += sizeof(csg_j2w_bridge_t) + csg_j2w_memory_bytes(host->slots[i].bridge);
	}
	return total;
}

uint32_t csg_j2w_host_warm_count(const csg_j2w_host_t *host) {
	if (!host) return 0u;
	uint32_t count = 0u;
	for (uint32_t i = 0u; i < CSG_J2W_HOST_MAX_WARM_CAP; i++) {
		if (host->slots[i].in_use) count++;
	}
	return count;
}

uint16_t csg_j2w_host_active_node_count(const csg_j2w_host_t *host) {
	if (!host || host->active_slot < 0) return 0u;
	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return 0u;
	return csg_j2w_active_node_count(slot->bridge);
}

size_t csg_j2w_host_last_patch_bytes(const csg_j2w_host_t *host) {
	if (!host || host->active_slot < 0) return 0u;
	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return 0u;
	return host->last_patch_bytes;
}

uint32_t csg_j2w_host_last_ops_count(const csg_j2w_host_t *host) {
	if (!host || host->active_slot < 0) return 0u;
	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return 0u;
	return host->last_ops_count;
}

uint64_t csg_j2w_host_eval_count(const csg_j2w_host_t *host) {
	if (!host) return 0u;
	return host->eval_count;
}

csg_j2w_bridge_t *csg_j2w_host_active_bridge(csg_j2w_host_t *host) {
	if (!host || host->active_slot < 0) return NULL;
	csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use) return NULL;
	return slot->bridge;
}

const char *csg_j2w_host_active_conv_id(const csg_j2w_host_t *host) {
	if (!host || host->active_slot < 0) return NULL;
	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use) return NULL;
	return slot->conversation_id;
}

bool csg_j2w_host_is_warm(const csg_j2w_host_t *host, const char *conv_id) {
	return find_slot_by_conv_id(host, conv_id) >= 0;
}

static size_t bounded_strlen(const char *s, size_t max_len) {
	if (!s) return 0u;
	size_t n = 0u;
	while (n < max_len && s[n] != '\0') {
		n++;
	}
	return n;
}

static size_t escape_json_str(char *dst,
                              size_t dst_cap,
                              const char *src,
                              size_t src_len) {
	if (!dst || dst_cap == 0u) return 0u;
	size_t pos = 0u;
	static const char kHexDigits[] = "0123456789abcdef";

	for (size_t i = 0u; i < src_len; i++) {
		unsigned char c = (unsigned char)src[i];
		if (c == '"' || c == '\\') {
			if (pos + 2u >= dst_cap) break;
			dst[pos++] = '\\';
			dst[pos++] = (char)c;
		} else if (c < 0x20u) {
			if (pos + 6u >= dst_cap) break;
			dst[pos++] = '\\';
			dst[pos++] = 'u';
			dst[pos++] = '0';
			dst[pos++] = '0';
			dst[pos++] = kHexDigits[(c >> 4u) & 0x0Fu];
			dst[pos++] = kHexDigits[c & 0x0Fu];
		} else {
			if (pos + 1u >= dst_cap) break;
			dst[pos++] = (char)c;
		}
	}
	dst[pos] = '\0';
	return pos;
}

size_t csg_j2w_host_last_patch_hex(const csg_j2w_host_t *host,
                                   char *out_hex,
                                   size_t out_cap) {
	if (!out_hex || out_cap == 0u) return 0u;
	out_hex[0] = '\0';

	if (!host || host->active_slot < 0 ||
	    (uint32_t)host->active_slot >= CSG_J2W_HOST_MAX_WARM_CAP) {
		return 0u;
	}
	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge) return 0u;

	size_t patch_len = host->last_patch_bytes;
	if (patch_len > (size_t)slot->bridge->vdom.patch_len) {
		patch_len = (size_t)slot->bridge->vdom.patch_len;
	}
	if (patch_len > CSG_VDOM_PATCH_CAP) {
		patch_len = CSG_VDOM_PATCH_CAP;
	}
	if (patch_len == 0u || out_cap < 3u) return 0u;

	size_t max_bytes = (out_cap - 1u) / 2u;
	if (patch_len > max_bytes) {
		patch_len = max_bytes;
	}

	static const char kHexDigits[] = "0123456789abcdef";
	const uint8_t *patch = slot->bridge->vdom.patch_buf;
	for (size_t i = 0u; i < patch_len; i++) {
		uint8_t byte = patch[i];
		out_hex[i * 2u]      = kHexDigits[(byte >> 4u) & 0x0Fu];
		out_hex[i * 2u + 1u] = kHexDigits[byte & 0x0Fu];
	}
	size_t written = patch_len * 2u;
	out_hex[written] = '\0';
	return written;
}

size_t csg_j2w_host_snapshot_nodes_json(const csg_j2w_host_t *host,
                                        char *out_json,
                                        size_t out_cap) {
	if (!out_json || out_cap == 0u) return 0u;
	out_json[0] = '\0';
	if (!host || out_cap < 3u) return 0u;

	if (host->active_slot < 0 ||
	    (uint32_t)host->active_slot >= CSG_J2W_HOST_MAX_WARM_CAP) {
		out_json[0] = '[';
		out_json[1] = ']';
		out_json[2] = '\0';
		return 2u;
	}

	const csg_j2w_host_slot_t *slot = &host->slots[host->active_slot];
	if (!slot->in_use || !slot->bridge || !slot->bridge->session) {
		out_json[0] = '[';
		out_json[1] = ']';
		out_json[2] = '\0';
		return 2u;
	}

	const csg_j2w_bridge_t *bridge = slot->bridge;
	const csg_vdom_tree_t *tree = bridge->needs_back_sync
	                                  ? &bridge->vdom.trees[bridge->vdom.front_idx]
	                                  : &bridge->vdom.trees[bridge->vdom.front_idx ^ 1u];

	size_t pos = 0u;
	out_json[pos++] = '[';
	uint16_t count = tree->count;
	if (count > CSG_VDOM_MAX_NODES) count = CSG_VDOM_MAX_NODES;

	size_t emitted = 0u;
	for (uint16_t i = 0u; i < count; i++) {
		const csg_vdom_node_t *node = &tree->nodes[i];
		if (!node->in_use) continue;

		char escaped_tag[CSG_VDOM_TAG_MAX * 6u + 1u];
		size_t tag_len = bounded_strlen(node->tag, sizeof(node->tag));
		escape_json_str(escaped_tag, sizeof(escaped_tag), node->tag, tag_len);

		size_t text_len = bounded_strlen(node->text, sizeof(node->text));

		char item[256];
		int n = snprintf(item,
		                 sizeof(item),
		                 "{\"id\":%u,\"parent_id\":%u,\"tag\":\"%s\",\"text_len\":%zu}",
		                 (unsigned)node->id,
		                 (unsigned)node->parent_id,
		                 escaped_tag,
		                 text_len);
		if (n <= 0 || (size_t)n >= sizeof(item)) continue;

		size_t item_len = (size_t)n;
		size_t sep_len = (emitted > 0u) ? 1u : 0u;
		/* Reserve 2 bytes for the closing ']' and NUL terminator. */
		if (pos + sep_len + item_len + 2u > out_cap) {
			break;
		}
		if (sep_len > 0u) {
			out_json[pos++] = ',';
		}
		memcpy(out_json + pos, item, item_len);
		pos += item_len;
		emitted++;
	}

	out_json[pos++] = ']';
	out_json[pos] = '\0';
	return pos;
}
