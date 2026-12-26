#include "uikit/browser/csg_uikit_browser.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int assert_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

typedef struct {
	int      count;
	uint16_t last_node;
	uint16_t last_handler;
} ev_capture_t;

static void on_test_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)type;
	(void)payload;
	(void)len;
	ev_capture_t *cap = (ev_capture_t *)user;
	cap->count++;
	cap->last_node = node_id;
	cap->last_handler = handler_id;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_browser_surface();
	if (!s || strcmp(s->name, "browser") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 72u || s->node_count > CSG_VDOM_MAX_NODES) {
		fprintf(stderr, "FAIL node_count=%zu (max=%u)\n", s->node_count, CSG_VDOM_MAX_NODES);
		return 1;
	}
	if (s->token_count < 20u || s->event_count != 31u) {
		fprintf(stderr, "FAIL counts: tokens=%zu events=%zu\n", s->token_count, s->event_count);
		return 1;
	}

	/* Verify captured aux-panel / browser-hole geometry from parity/dom/geometry.json[884..891] */
	const csg_uikit_node_t *root = csg_uikit_browser_find_node(CSG_BROWSER_NODE_PANEL_ROOT);
	const csg_uikit_node_t *hdr  = csg_uikit_browser_find_node(CSG_BROWSER_NODE_HEADER_STRIP);
	const csg_uikit_node_t *body = csg_uikit_browser_find_node(CSG_BROWSER_NODE_BODY_STAGE);
	if (!root || !hdr || !body) {
		fprintf(stderr, "FAIL missing root/header/body nodes\n");
		return 1;
	}
	if (assert_f("root.x", root->x, 1200.2f) ||
	    assert_f("root.w", root->w, 628.8f) ||
	    assert_f("root.h", root->h, 983.0f) ||
	    assert_f("hdr.h", hdr->h, 40.0f) ||
	    assert_f("body.y", body->y, 76.0f) ||
	    assert_f("body.w", body->w, 620.8f) ||
	    assert_f("body.h", body->h, 907.0f)) {
		return 1;
	}

	/* Verify key CSS tokens from compiled_tailwind.css */
	const char *stage = csg_uikit_browser_find_token("--color-computer-live-stage");
	const char *bg    = csg_uikit_browser_find_token("--background");
	const char *err   = csg_uikit_browser_find_token("--error");
	if (!stage || strcmp(stage, "light-dark(#ECECEC, #1B1B1C)") != 0 ||
	    !bg || strcmp(bg, "#070708") != 0 ||
	    !err || strcmp(err, "#de5555") != 0) {
		fprintf(stderr, "FAIL token values: stage=%s bg=%s err=%s\n",
		        stage ? stage : "NULL", bg ? bg : "NULL", err ? err : "NULL");
		return 1;
	}

	/* Verify parent_id integrity and zero VDOM class/text/id truncation for every node */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_browser_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
		if (s->nodes[i].classes && strlen(s->nodes[i].classes) >= CSG_VDOM_VAL_MAX) {
			fprintf(stderr, "FAIL classes truncated on node=%u (%s) len=%zu max=%u\n",
			        s->nodes[i].id, s->nodes[i].dom_id, strlen(s->nodes[i].classes), CSG_VDOM_VAL_MAX - 1u);
			return 1;
		}
		if (s->nodes[i].dom_id && strlen(s->nodes[i].dom_id) >= CSG_VDOM_VAL_MAX) {
			fprintf(stderr, "FAIL dom_id truncated on node=%u len=%zu max=%u\n",
			        s->nodes[i].id, strlen(s->nodes[i].dom_id), CSG_VDOM_VAL_MAX - 1u);
			return 1;
		}
		if (s->nodes[i].text && strlen(s->nodes[i].text) >= CSG_VDOM_TEXT_MAX) {
			fprintf(stderr, "FAIL text truncated on node=%u len=%zu max=%u\n",
			        s->nodes[i].id, strlen(s->nodes[i].text), CSG_VDOM_TEXT_MAX - 1u);
			return 1;
		}
	}

	/* Verify all 283 checklist rows are accounted for across the static-const catalogs */
	size_t n_preload = 0, n_wcv = 0, n_rpc = 0, n_verbs = 0, n_testids = 0, n_sec = 0;
	const csg_browser_ipc_entry_t *preload = csg_uikit_browser_preload_channels(&n_preload);
	const csg_browser_ipc_entry_t *wcv     = csg_uikit_browser_wcv_channels(&n_wcv);
	const csg_browser_ipc_entry_t *rpcs    = csg_uikit_browser_rpc_paths(&n_rpc);
	const csg_computer_actuator_verb_t *verbs = csg_uikit_browser_actuator_verbs(&n_verbs);
	const csg_browser_testid_anchor_t *testids = csg_uikit_browser_testid_anchors(&n_testids);
	const csg_browser_security_module_t *sec = csg_uikit_browser_security_modules(&n_sec);

	size_t n_outcomes = 5u;
	size_t total_rows = n_preload + n_wcv + n_rpc + n_verbs + n_outcomes + n_testids + n_sec;
	if (!preload || !wcv || !rpcs || !verbs || !testids || !sec) {
		fprintf(stderr, "FAIL null catalog pointer\n");
		return 1;
	}
	if (n_preload != 61u || n_wcv != 26u || n_verbs != 15u ||
	    n_testids != 154u || n_rpc != 14u || n_sec != 8u || total_rows != 283u) {
		fprintf(stderr, "FAIL catalog counts: preload=%zu wcv=%zu verbs=%zu outcomes=%zu testids=%zu rpc=%zu sec=%zu total=%zu\n",
		        n_preload, n_wcv, n_verbs, n_outcomes, n_testids, n_rpc, n_sec, total_rows);
		return 1;
	}

	/* Verify actuator outcome names match computerActuatorHandler.js L5124-5132 */
	if (strcmp(csg_uikit_browser_outcome_name(CSG_ACTUATOR_OUTCOME_FOUND), "found") != 0 ||
	    strcmp(csg_uikit_browser_outcome_name(CSG_ACTUATOR_OUTCOME_DENIED), "denied") != 0 ||
	    strcmp(csg_uikit_browser_outcome_name(CSG_ACTUATOR_OUTCOME_BLOCKED_BY_USER), "blocked_by_user") != 0 ||
	    strcmp(csg_uikit_browser_outcome_name(CSG_ACTUATOR_OUTCOME_HOSTED_BY_DENIED), "hosted_by_denied") != 0 ||
	    strcmp(csg_uikit_browser_outcome_name(CSG_ACTUATOR_OUTCOME_NOT_FOUND), "not_found") != 0) {
		fprintf(stderr, "FAIL actuator outcome names\n");
		return 1;
	}

	/* Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	ev_capture_t cap = {0, 0, 0};
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_test_event, &cap);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* Dispatch an event on URL input and screenshot button */
	if (!csg_vdom_dispatch_event(&vdom, CSG_BROWSER_NODE_BAR_SCREENSHOT, CSG_EV_CLICK, NULL, 0) ||
	    cap.count != 1 || cap.last_handler != CSG_BROWSER_EV_CAPTURE_SCREENSHOT) {
		fprintf(stderr, "FAIL screenshot event dispatch\n");
		return 1;
	}
	if (!csg_vdom_dispatch_event(&vdom, CSG_BROWSER_NODE_URL_INPUT, CSG_EV_INPUT, "https://example.com", 19) ||
	    cap.count != 2 || cap.last_handler != CSG_BROWSER_EV_URL_INPUT) {
		fprintf(stderr, "FAIL url input event dispatch\n");
		return 1;
	}

	printf("PASS test_uikit_browser nodes=%zu tokens=%zu events=%zu checklist_rows=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, total_rows, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
