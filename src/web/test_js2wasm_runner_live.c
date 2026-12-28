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
} live_event_log_t;

static void on_live_event(void *user,
                          uint16_t node_id,
                          int32_t cb_idx,
                          csg_dom_event_type_t ev_type,
                          const char *payload,
                          size_t len) {
	live_event_log_t *log = (live_event_log_t *)user;
	log->call_count++;
	log->last_node_id = node_id;
	log->last_cb_idx  = cb_idx;
	log->last_type    = ev_type;
	size_t n = len < (sizeof(log->last_payload) - 1u) ? len : (sizeof(log->last_payload) - 1u);
	if (payload && n > 0) memcpy(log->last_payload, payload, n);
	log->last_payload[n] = '\0';
}

/*
 * Run real JS inside libjs2wasm_runner.a that invokes all 8 env::vdom_*
 * bindings backed by csg_vdom_t, commits patches, dispatches events,
 * calls a JS global, checks js2wasm_session_memory_bytes, and repeats
 * across 20 rapid chat mount/unmount cycles with zero leaks.
 */
static void test_20_live_js2wasm_mount_unmount_cycles(void) {
	csg_j2w_bridge_t bridge;
	live_event_log_t log;
	memset(&log, 0, sizeof(log));

	csg_j2w_init(&bridge,
	             CSG_J2W_DEFAULT_SOFT_BUDGET_BYTES,
	             CSG_J2W_DEFAULT_HARD_BUDGET_BYTES,
	             on_live_event,
	             &log);

	static const char kChatMountScript[] =
	    "const root = document.getElementById(\"root\");\n"
	    "const msg = document.createElement(\"div\");\n"
	    "msg.setAttribute(\"id\", \"msg-row\");\n"
	    "msg.setAttribute(\"data-role\", \"assistant\");\n"
	    "msg.textContent = \"hello from js2wasm\";\n"
	    "root.appendChild(msg);\n"
	    "const btn = document.createElement(\"button\");\n"
	    "btn.setAttribute(\"id\", \"send-btn\");\n"
	    "btn.setAttribute(\"data-action\", \"send\");\n"
	    "btn.textContent = \"Send\";\n"
	    "btn.addEventListener(\"click\", function() { return 42; });\n"
	    "msg.appendChild(btn);\n"
	    "globalThis.__verifyVdom = function(tag) {\n"
	    "  const m = document.getElementById(\"msg-row\");\n"
	    "  const b = document.getElementById(\"send-btn\");\n"
	    "  return tag + \"|\" + m.getAttribute(\"data-role\") + \"|\" + m.textContent + \"|\" + b.getAttribute(\"data-action\");\n"
	    "};\n";

	size_t max_linear_bytes = 0;

	for (int cycle = 0; cycle < 20; cycle++) {
		char conv_id[48];
		snprintf(conv_id, sizeof(conv_id), "live-chat-%02d", cycle);

		assert(csg_j2w_mount_chat(&bridge, conv_id));
		assert(csg_j2w_is_mounted(&bridge));
		assert(bridge.session != NULL && bridge.session->runner != NULL);
		assert(csg_j2w_active_node_count(&bridge) == 1u);

		int32_t rc = csg_j2w_eval(&bridge,
		                          kChatMountScript,
		                          sizeof(kChatMountScript) - 1u,
		                          "chat_mount.js");
		if (rc != 0) {
			char err_buf[256];
			csg_j2w_take_error(&bridge, err_buf, sizeof(err_buf));
			fprintf(stderr, "cycle %d eval failed rc=%d err=%s\n", cycle, rc, err_buf);
		}
		assert(rc == 0);

		/* Verify JS can read back attributes and text via env::vdom_get_attr/get_text. */
		char call_out[256];
		size_t call_len = 0;
		rc = csg_j2w_call_global(&bridge,
		                         "__verifyVdom",
		                         "[\"ok\"]",
		                         call_out,
		                         sizeof(call_out),
		                         &call_len);
		if (rc != 0) {
			char err_buf[256];
			csg_j2w_take_error(&bridge, err_buf, sizeof(err_buf));
			fprintf(stderr, "cycle %d call_global failed rc=%d err=%s\n", cycle, rc, err_buf);
		}
		assert(rc == 0);
		assert(call_len > 0u);
		assert(strstr(call_out, "ok|assistant|hello from js2wasm|send") != NULL);

		/* Commit VDOM patches and verify node count in committed front tree. */
		uint32_t patch_bytes = csg_j2w_commit(&bridge);
		assert(patch_bytes > 0u);
		assert(csg_vdom_front(&bridge.vdom)->count == 3u);

		/* Dispatch click event to button registered by JS addEventListener. */
		int32_t btn_id = csg_j2w_vdom_get_by_id(&bridge,
		                                        (const uint8_t *)"send-btn",
		                                        8u);
		assert(btn_id > (int32_t)CSG_J2W_ROOT_NODE_ID);
		const char *payload = "live-click";
		assert(csg_j2w_dispatch_event(&bridge,
		                              (uint16_t)btn_id,
		                              CSG_EV_CLICK,
		                              payload,
		                              strlen(payload)));
		assert(log.call_count == cycle + 1);
		assert(log.last_node_id == (uint16_t)btn_id);
		assert(log.last_type == CSG_EV_CLICK);
		assert(strcmp(log.last_payload, payload) == 0);

		/* Read real WASM linear memory from libjs2wasm_runner.a and check budget. */
		size_t linear_bytes = js2wasm_session_memory_bytes(bridge.session->runner);
		assert(linear_bytes > 0u);
		if (linear_bytes > max_linear_bytes) max_linear_bytes = linear_bytes;

		size_t total_bytes = csg_j2w_refresh_memory_bytes(&bridge);
		assert(total_bytes >= linear_bytes);
		assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_OK);

		/* Unmount destroys Js2wasmSession and clears VDOM with zero leaks. */
		assert(csg_j2w_unmount_chat(&bridge));
		assert(!csg_j2w_is_mounted(&bridge));
		assert(csg_j2w_active_node_count(&bridge) == 0u);
		assert(csg_vdom_front(&bridge.vdom)->count == 0u);
		assert(csg_j2w_memory_bytes(&bridge) == 0u);
		assert(bridge.heap_live_bytes == 0u);
		assert(bridge.heap_alloc_count == bridge.heap_free_count);
	}

	assert(bridge.mount_count == 20u);
	assert(bridge.unmount_count == 20u);
	assert(bridge.heap_alloc_count == 20u);
	assert(bridge.heap_free_count == 20u);
	assert(bridge.heap_live_bytes == 0u);
	assert(max_linear_bytes > 0u);
}

static void test_live_budget_enforcement(void) {
	csg_j2w_bridge_t bridge;
	csg_j2w_init(&bridge,
	             CSG_J2W_DEFAULT_SOFT_BUDGET_BYTES,
	             CSG_J2W_DEFAULT_HARD_BUDGET_BYTES,
	             NULL,
	             NULL);

	assert(csg_j2w_mount_chat(&bridge, "live-budget-chat"));
	static const char kInitScript[] =
	    "const r = document.getElementById(\"root\");\n"
	    "const n = document.createElement(\"span\");\n"
	    "n.textContent = \"budget check\";\n"
	    "r.appendChild(n);\n";
	assert(csg_j2w_eval(&bridge, kInitScript, sizeof(kInitScript) - 1u, "budget.js") == 0);
	assert(csg_j2w_commit(&bridge) > 0u);

	size_t used = csg_j2w_refresh_memory_bytes(&bridge);
	assert(used > 0u);

	/* Lower soft budget below current usage to verify soft warning. */
	csg_j2w_set_budget(&bridge, used / 2u, used + 65536u);
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_SOFT_WARN);
	assert(csg_j2w_is_mounted(&bridge));

	/* Lower hard budget below current usage to verify deterministic eviction. */
	csg_j2w_set_budget(&bridge, used / 4u, used / 2u);
	assert(csg_j2w_enforce_budget(&bridge) == CSG_J2W_BUDGET_EVICTED);
	assert(!csg_j2w_is_mounted(&bridge));
	assert(csg_j2w_memory_bytes(&bridge) == 0u);
	assert(csg_j2w_active_node_count(&bridge) == 0u);
	assert(bridge.budget_evict_count == 1u);
	assert(bridge.heap_alloc_count == bridge.heap_free_count);
	assert(bridge.heap_live_bytes == 0u);
}

int main(void) {
	test_20_live_js2wasm_mount_unmount_cycles();
	test_live_budget_enforcement();
	printf("csg_test_js2wasm_runner_live: PASS (20 live js2wasm mount/unmount cycles + budget enforcement)\n");
	return 0;
}
