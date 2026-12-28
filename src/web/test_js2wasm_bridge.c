#include "web/csg_js2wasm_bridge.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct {
	int                  call_count;
	uint16_t             last_node_id;
	int32_t              last_cb_idx;
	csg_dom_event_type_t last_type;
	char                 last_payload[64];
} test_event_log_t;

static void on_test_event(void *user,
                          uint16_t node_id,
                          int32_t cb_idx,
                          csg_dom_event_type_t ev_type,
                          const char *payload,
                          size_t len) {
	test_event_log_t *log = (test_event_log_t *)user;
	log->call_count++;
	log->last_node_id = node_id;
	log->last_cb_idx  = cb_idx;
	log->last_type    = ev_type;
	size_t n = len < (sizeof(log->last_payload) - 1u) ? len : (sizeof(log->last_payload) - 1u);
	if (payload && n > 0) memcpy(log->last_payload, payload, n);
	log->last_payload[n] = '\0';
}

static void test_50_rapid_mount_unmount_cycles(void) {
	csg_j2w_bridge_t bridge;
	csg_j2w_vdom_bindings_t vdom;
	test_event_log_t log;
	memset(&log, 0, sizeof(log));

	csg_j2w_init(&bridge,
	             CSG_J2W_DEFAULT_SOFT_BUDGET_BYTES,
	             CSG_J2W_DEFAULT_HARD_BUDGET_BYTES,
	             on_test_event,
	             &log);
	csg_j2w_fill_vdom_bindings(&vdom);

	for (int cycle = 0; cycle < 50; cycle++) {
		char conv_id[48];
		snprintf(conv_id, sizeof(conv_id), "conv-cycle-%02d", cycle);

		assert(csg_j2w_mount_chat(&bridge, conv_id));
		assert(csg_j2w_is_mounted(&bridge));
		assert(csg_j2w_active_node_count(&bridge) == 1u);
		assert(csg_j2w_memory_bytes(&bridge) > 0u);

		/* 1. vdom_get_by_id("root") */
		int32_t root_id = vdom.vdom_get_by_id(&bridge, (const uint8_t *)"root", 4u);
		assert(root_id == (int32_t)CSG_J2W_ROOT_NODE_ID);

		/* 2. vdom_create_el + 3. vdom_append_child */
		int32_t msg_id = vdom.vdom_create_el(&bridge, (const uint8_t *)"div", 3u);
		assert(msg_id > root_id);
		assert(vdom.vdom_append_child(&bridge, root_id, msg_id) == msg_id);

		int32_t btn_id = vdom.vdom_create_el(&bridge, (const uint8_t *)"button", 6u);
		assert(btn_id > msg_id);
		assert(vdom.vdom_append_child(&bridge, msg_id, btn_id) == btn_id);

		/* 4. vdom_set_text + 5. vdom_get_text */
		char text_in[64];
		snprintf(text_in, sizeof(text_in), "Message turn %d", cycle);
		vdom.vdom_set_text(&bridge, msg_id, (const uint8_t *)text_in, strlen(text_in));
		uint8_t text_out[64];
		int32_t tlen = vdom.vdom_get_text(&bridge, msg_id, text_out, sizeof(text_out));
		assert(tlen == (int32_t)strlen(text_in));
		assert(memcmp(text_out, text_in, (size_t)tlen) == 0);

		/* 6. vdom_set_attr + 7. vdom_get_attr + vdom_get_by_id lookup */
		char btn_dom_id[32];
		snprintf(btn_dom_id, sizeof(btn_dom_id), "send-btn-%d", cycle);
		vdom.vdom_set_attr(&bridge,
		                   btn_id,
		                   (const uint8_t *)"id", 2u,
		                   (const uint8_t *)btn_dom_id, strlen(btn_dom_id));
		vdom.vdom_set_attr(&bridge,
		                   btn_id,
		                   (const uint8_t *)"data-role", 9u,
		                   (const uint8_t *)"submit", 6u);

		uint8_t attr_out[64];
		int32_t alen = vdom.vdom_get_attr(&bridge,
		                                  btn_id,
		                                  (const uint8_t *)"data-role", 9u,
		                                  attr_out, sizeof(attr_out));
		assert(alen == 6);
		assert(memcmp(attr_out, "submit", 6u) == 0);
		assert(vdom.vdom_get_by_id(&bridge,
		                           (const uint8_t *)btn_dom_id,
		                           strlen(btn_dom_id)) == btn_id);

		/* 8. vdom_add_listener + commit + event dispatch */
		int32_t expected_cb = 1000 + cycle;
		vdom.vdom_add_listener(&bridge,
		                       btn_id,
		                       (const uint8_t *)"click", 5u,
		                       expected_cb);

		uint32_t patch_bytes = csg_j2w_commit(&bridge);
		assert(patch_bytes > 0u);
		assert(csg_vdom_front(&bridge.vdom)->count == 3u);

		const char *payload = "send-click";
		assert(csg_j2w_dispatch_event(&bridge,
		                              (uint16_t)btn_id,
		                              CSG_EV_CLICK,
		                              payload,
		                              strlen(payload)));
		assert(log.call_count == cycle + 1);
		assert(log.last_node_id == (uint16_t)btn_id);
		assert(log.last_cb_idx == expected_cb);
		assert(log.last_type == CSG_EV_CLICK);
		assert(strcmp(log.last_payload, payload) == 0);

		/* Verify budget healthy before unmount */
		assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_OK);

		/* Unmount and verify zero leaked nodes and zero leaked heap memory */
		assert(csg_j2w_unmount_chat(&bridge));
		assert(!csg_j2w_is_mounted(&bridge));
		assert(csg_j2w_active_node_count(&bridge) == 0u);
		assert(csg_vdom_front(&bridge.vdom)->count == 0u);
		assert(csg_j2w_memory_bytes(&bridge) == 0u);
		assert(bridge.heap_live_bytes == 0u);
		assert(bridge.heap_alloc_count == bridge.heap_free_count);

		/* Stale event dispatch after unmount must be ignored */
		assert(!csg_j2w_dispatch_event(&bridge,
		                               (uint16_t)btn_id,
		                               CSG_EV_CLICK,
		                               payload,
		                               strlen(payload)));
		assert(log.call_count == cycle + 1);
	}

	assert(bridge.mount_count == 50u);
	assert(bridge.unmount_count == 50u);
	assert(bridge.heap_alloc_count == 50u);
	assert(bridge.heap_free_count == 50u);
	assert(bridge.heap_live_bytes == 0u);
}

static void test_budget_ceiling_enforcement(void) {
	csg_j2w_bridge_t bridge;
	csg_j2w_vdom_bindings_t vdom;
	csg_j2w_fill_vdom_bindings(&vdom);

	/* Allow session + 3 nodes hard cap, soft warn at session + 2 nodes */
	size_t soft_cap = sizeof(csg_j2w_session_t) + 2u * sizeof(csg_vdom_node_t);
	size_t hard_cap = sizeof(csg_j2w_session_t) + 3u * sizeof(csg_vdom_node_t);

	csg_j2w_init(&bridge, soft_cap, hard_cap, NULL, NULL);
	assert(csg_j2w_mount_chat(&bridge, "conv-budget"));
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_OK);

	/* 2nd node hits soft warning threshold */
	int32_t n2 = vdom.vdom_create_el(&bridge, (const uint8_t *)"div", 3u);
	assert(n2 > 0);
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_SOFT_WARN);

	/* 3rd node still fits within hard cap */
	int32_t n3 = vdom.vdom_create_el(&bridge, (const uint8_t *)"span", 4u);
	assert(n3 > 0);
	assert(csg_j2w_memory_bytes(&bridge) == hard_cap);
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_SOFT_WARN);

	/* 4th node must be rejected to preserve hard cap */
	int32_t n4 = vdom.vdom_create_el(&bridge, (const uint8_t *)"p", 1u);
	assert(n4 == 0);
	assert(bridge.budget_reject_count == 1u);

	/* Exceeding hard cap via linear memory triggers deterministic eviction */
	csg_j2w_report_linear_memory(&bridge, 1024u);
	assert(csg_j2w_memory_bytes(&bridge) > hard_cap);
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_EVICTED);
	assert(!csg_j2w_is_mounted(&bridge));
	assert(csg_j2w_memory_bytes(&bridge) == 0u);
	assert(csg_j2w_active_node_count(&bridge) == 0u);
	assert(bridge.budget_evict_count == 1u);
	assert(bridge.heap_alloc_count == bridge.heap_free_count);
	assert(bridge.heap_live_bytes == 0u);

	/* Mounting when hard cap is smaller than base session must be rejected cleanly */
	csg_j2w_set_budget(&bridge, 64u, 64u);
	assert(!csg_j2w_mount_chat(&bridge, "conv-too-small"));
	assert(!csg_j2w_is_mounted(&bridge));
	assert(bridge.budget_reject_count == 2u);
	assert(bridge.heap_alloc_count == bridge.heap_free_count);
}

int main(void) {
	test_50_rapid_mount_unmount_cycles();
	test_budget_ceiling_enforcement();
	printf("csg_test_js2wasm_bridge: PASS (50 rapid mount/unmount cycles + budget enforcement)\n");
	return 0;
}
