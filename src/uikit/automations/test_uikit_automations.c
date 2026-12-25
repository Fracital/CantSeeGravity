#include "uikit/automations/csg_uikit_automations.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

#define CHECK(cond, msg)                                                 \
	do {                                                             \
		if (!(cond)) {                                           \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__,    \
			        __LINE__, (msg));                        \
			return 1;                                        \
		}                                                        \
	} while (0)

static int check_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n",
		        name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_automations_surface();
	CHECK(s != NULL, "surface non-null");
	CHECK(strcmp(s->name, "automations") == 0, "surface name");
	CHECK(s->node_count == 77u, "node_count == 77");
	CHECK(s->token_count == 20u, "token_count == 20");
	CHECK(s->event_count == 22u, "event_count == 22");

	/* Verify captured rects from parity/dom/geometry.json */
	const csg_uikit_node_t *nav_btn = csg_uikit_automations_find_node(CSG_AUTO_NODE_NAV_BUTTON);
	CHECK(nav_btn != NULL, "nav_btn exists");
	if (check_f("nav_btn.x", nav_btn->x, 8.0f) ||
	    check_f("nav_btn.y", nav_btn->y, 76.0f) ||
	    check_f("nav_btn.w", nav_btn->w, 240.0f) ||
	    check_f("nav_btn.h", nav_btn->h, 32.0f)) {
		return 1;
	}

	const csg_uikit_node_t *view = csg_uikit_automations_find_node(CSG_AUTO_NODE_VIEW);
	CHECK(view != NULL, "view exists");
	if (check_f("view.x", view->x, 257.0f) ||
	    check_f("view.y", view->y, 40.0f) ||
	    check_f("view.w", view->w, 1564.0f) ||
	    check_f("view.h", view->h, 935.0f)) {
		return 1;
	}

	/* Verify exact captured CSS tokens */
	const char *bg = csg_uikit_automations_find_token("--background");
	const char *sb = csg_uikit_automations_find_token("--sidebar");
	const char *pr = csg_uikit_automations_find_token("--primary");
	const char *er = csg_uikit_automations_find_token("--error");
	const char *wr = csg_uikit_automations_find_token("--warning");
	const char *su = csg_uikit_automations_find_token("--success");
	CHECK(bg && strcmp(bg, "#070708") == 0, "--background");
	CHECK(sb && strcmp(sb, "#111114") == 0, "--sidebar");
	CHECK(pr && strcmp(pr, "#2F71E3") == 0, "--primary");
	CHECK(er && strcmp(er, "#de5555") == 0, "--error");
	CHECK(wr && strcmp(wr, "#f3c949") == 0, "--warning");
	CHECK(su && strcmp(su, "#7aae66") == 0, "--success");

	/* Verify DAG: every parent_id exists */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		CHECK(pid == 0 || csg_uikit_automations_find_node(pid) != NULL,
		      "parent_id exists");
		if (s->nodes[i].event_id != 0) {
			CHECK(csg_uikit_automations_find_event(s->nodes[i].event_id) != NULL,
			      "event_id bound");
		}
	}

	/* Verify enum string mappings match main.js contracts */
	CHECK(strcmp(csg_automation_kind_name(CSG_AUTO_KIND_LOCAL), "local") == 0, "kind local");
	CHECK(strcmp(csg_automation_kind_name(CSG_AUTO_KIND_CLOUD), "cloud") == 0, "kind cloud");
	CHECK(strcmp(csg_automation_trigger_name(CSG_AUTO_TRIG_CRON), "cron") == 0, "trigger cron");
	CHECK(strcmp(csg_automation_repeat_name(CSG_AUTO_REPEAT_WEEKDAYS), "weekdays") == 0, "repeat weekdays");
	CHECK(strcmp(csg_automation_group_name(CSG_AUTO_GROUP_SCHEDULED), "scheduled") == 0, "group scheduled");
	CHECK(strcmp(csg_automation_sidecar_status_name(CSG_AUTO_SIDECAR_BACKOFF), "BACKOFF") == 0, "status BACKOFF");
	CHECK(strcmp(csg_automation_run_outcome_name(CSG_AUTO_RUN_NEEDS_INPUT), "needsInput") == 0, "outcome needsInput");

	/* Verify zero-heap cron formatter (matches main.js C4 / QCd) */
	char cron[96];
	CHECK(csg_automation_format_cron(CSG_AUTO_REPEAT_WEEKDAYS, 9, 0, 2, 1, 1,
	                                 "America/Los_Angeles", cron, sizeof(cron)),
	      "format weekdays cron");
	CHECK(strcmp(cron, "CRON_TZ=America/Los_Angeles 0 9 * * 1-5") == 0,
	      "weekdays cron string");

	CHECK(csg_automation_format_cron(CSG_AUTO_REPEAT_HOURS, 0, 15, 4, 1, 1,
	                                 NULL, cron, sizeof(cron)),
	      "format hours cron");
	CHECK(strcmp(cron, "15 */4 * * *") == 0, "hours cron string");

	/* Mount into csg_vdom and verify zero heap allocations */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_len = csg_vdom_commit(&vdom);

	CHECK(csg_vdom_front(&vdom)->count == s->node_count, "mounted node count");
	CHECK(patch_len > 0u, "patch generated");
	CHECK(csg_vdom_idle_tick(&vdom) == 0u, "idle tick no-op");
	CHECK(vdom.alloc_count == 0u, "zero heap allocations");

	printf("csg_test_uikit_automations PASS: nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, patch_len,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
