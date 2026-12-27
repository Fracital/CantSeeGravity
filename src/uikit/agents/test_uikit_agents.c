#include "uikit/agents/csg_uikit_agents.h"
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

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_agents_surface();
	if (!s || strcmp(s->name, "agents") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 84u || s->token_count != 28u || s->event_count != 29u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify synced rects against web/ui/agents/index.html at 1829x983 */
	const csg_uikit_node_t *orch_btn = csg_uikit_agents_find_node(CSG_AGENTS_NODE_BTN_ORCHESTRATOR_MODEL);
	if (!orch_btn ||
	    assert_f("orch_btn.h", orch_btn->h, 31.0f)) {
		return 1;
	}

	const csg_uikit_node_t *perm_btn = csg_uikit_agents_find_node(CSG_AGENTS_NODE_BTN_PERMISSIONS_PRESET);
	if (!perm_btn ||
	    assert_f("perm_btn.h", perm_btn->h, 15.0f)) {
		return 1;
	}

	const csg_uikit_node_t *perm_menu = csg_uikit_agents_find_node(CSG_AGENTS_NODE_PERM_MENU);
	if (!perm_menu ||
	    assert_f("perm_menu.x", perm_menu->x, 0.0f) ||
	    assert_f("perm_menu.y", perm_menu->y, 1498.25f) ||
	    assert_f("perm_menu.w", perm_menu->w, 1814.0f) ||
	    assert_f("perm_menu.h", perm_menu->h, 130.0f)) {
		return 1;
	}

	const csg_uikit_node_t *aux = csg_uikit_agents_find_node(CSG_AGENTS_NODE_AUX_PANEL);
	if (!aux ||
	    assert_f("aux.x", aux->x, 0.0f) ||
	    assert_f("aux.w", aux->w, 1814.0f) ||
	    assert_f("aux.h", aux->h, 897.25f)) {
		return 1;
	}

	/* Verify CSS tokens synced with web/ui/agents/agents.css */
	const char *primary = csg_uikit_agents_find_token("--primary");
	const char *success = csg_uikit_agents_find_token("--success");
	const char *warning = csg_uikit_agents_find_token("--warning");
	const char *error = csg_uikit_agents_find_token("--error");
	if (!primary || strcmp(primary, "#007acc") != 0 ||
	    !success || strcmp(success, "#7aae66") != 0 ||
	    !warning || strcmp(warning, "#e8975f") != 0 ||
	    !error   || strcmp(error, "#de5555") != 0) {
		fprintf(stderr, "FAIL status color tokens\n");
		return 1;
	}

	/* Verify DAG: every parent_id exists */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_agents_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Verify real provider native tool names from @oauth */
	const char *agy_run = csg_uikit_agents_tool_native_name(CSG_PROVIDER_ANTIGRAVITY, CSG_TOOL_RUN_COMMAND);
	const char *agy_sub = csg_uikit_agents_tool_native_name(CSG_PROVIDER_ANTIGRAVITY, CSG_TOOL_SPAWN_AGENT);
	const char *cc_run  = csg_uikit_agents_tool_native_name(CSG_PROVIDER_CLAUDE_CODE, CSG_TOOL_RUN_COMMAND);
	const char *gem_run = csg_uikit_agents_tool_native_name(CSG_PROVIDER_GEMINI_CLI, CSG_TOOL_RUN_COMMAND);
	const char *fb_run  = csg_uikit_agents_tool_native_name(CSG_PROVIDER_FREEBUFF, CSG_TOOL_RUN_COMMAND);
	if (!agy_run || strcmp(agy_run, "run_command") != 0 ||
	    !agy_sub || strcmp(agy_sub, "invoke_subagent") != 0 ||
	    !cc_run  || strcmp(cc_run, "Bash") != 0 ||
	    !gem_run || strcmp(gem_run, "run_shell_command") != 0 ||
	    !fb_run  || strcmp(fb_run, "run_terminal_command") != 0) {
		fprintf(stderr, "FAIL provider native tool names\n");
		return 1;
	}

	/* Verify approval line integrates @infra account/quota + @oauth provider/tool */
	csg_account_store_t store;
	csg_accounts_init(&store);
	int idx = -1;
	csg_accounts_add(&store, "acct-primary", "darcy@example.com", "Darcy Reed",
	                 "primary", "antigravity", CSG_ROLE_PRIMARY, &idx);
	csg_account_seed_default_models(&store.accounts[idx], 1800000000);

	char line[160];
	if (!csg_uikit_agents_format_approval_line(&store, CSG_PROVIDER_ANTIGRAVITY,
	                                           CSG_TOOL_RUN_COMMAND,
	                                           "orchestrator-gemini-neon-medium",
	                                           1700000000, line, sizeof(line))) {
		fprintf(stderr, "FAIL format_approval_line\n");
		return 1;
	}
	if (strstr(line, "antigravity: run_command") == NULL || strstr(line, "100%") == NULL) {
		fprintf(stderr, "FAIL approval line content: %s\n", line);
		return 1;
	}

	/* Verify shared geometry anchors & unified family-icon metrics (src/ide/csg_geometry.h) */
	const csg_geo_icon_metrics_t *im = csg_uikit_agents_icon_metrics();
	const csg_geo_rect_t *g_vp  = csg_geometry_find_anchor("viewport");
	const csg_geo_rect_t *g_sb  = csg_geometry_find_anchor("sidebar");
	const csg_geo_rect_t *g_aux = csg_geometry_find_anchor("aux-side-panel");
	if (!im || !g_vp || !g_sb || !g_aux ||
	    assert_f("icon.w", im->icon_box_w, 14.0f) ||
	    assert_f("icon.h", im->icon_box_h, 14.0f) ||
	    assert_f("icon.gap", im->label_gap, 4.0f) ||
	    assert_f("row.h", im->row_height, 32.0f) ||
	    assert_f("aux.match_h", g_aux->h, 983.0f)) {
		return 1;
	}

	/* Verify every model family returns a verbatim 14x14 inline SVG with .agy-model-logo */
	for (int f = 0; f < CSG_FAMILY_COUNT; f++) {
		const char *svg = csg_uikit_agents_family_svg((csg_model_family_t)f);
		if (!svg || strstr(svg, "<svg ") == NULL ||
		    strstr(svg, "width=\"14\" height=\"14\"") == NULL ||
		    strstr(svg, "agy-model-logo") == NULL) {
			fprintf(stderr, "FAIL family svg %d\n", f);
			return 1;
		}
	}
	if (csg_uikit_agents_model_family("orchestrator-gemini-neon-medium") != CSG_FAMILY_ORCHESTRATOR ||
	    csg_uikit_agents_model_family("gemini-neon-medium") != CSG_FAMILY_GEMINI ||
	    csg_uikit_agents_model_family("claude-sonnet-5-5-medium") != CSG_FAMILY_CLAUDE) {
		fprintf(stderr, "FAIL model family classification\n");
		return 1;
	}

	/* Verify zero-alloc mount into csg_vdom_t + zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	printf("PASS test_uikit_agents nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu approval=\"%s\"\n",
	       s->node_count, s->token_count, s->event_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count, line);
	return 0;
}
