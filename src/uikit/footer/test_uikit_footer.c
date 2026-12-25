#undef NDEBUG
#include "uikit/footer/csg_uikit_footer.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct footer_ev_capture {
	uint16_t last_node;
	uint16_t last_handler;
	uint32_t count;
} footer_ev_capture_t;

static void on_footer_ev(
	void *user,
	uint16_t node_id,
	uint16_t handler_id,
	csg_dom_event_type_t type,
	const char *payload,
	size_t len
) {
	(void)type;
	(void)payload;
	(void)len;
	footer_ev_capture_t *cap = (footer_ev_capture_t *)user;
	cap->last_node = node_id;
	cap->last_handler = handler_id;
	cap->count++;
}

int main(void) {
	/* 1. Validate static const surface descriptor */
	const csg_uikit_surface_t *surf = csg_uikit_footer_surface();
	assert(surf != NULL);
	assert(strcmp(surf->name, "workbench-footer") == 0);
	assert(surf->node_count == 48);
	assert(surf->token_count == 22);
	assert(surf->event_count == 21);

	/* 2. Validate data-driven status bar items */
	size_t status_count = 0;
	const csg_footer_status_item_t *items = csg_uikit_footer_status_items(&status_count);
	assert(items != NULL);
	assert(status_count == 9);
	for (size_t i = 0; i < status_count; i++) {
		assert(items[i].id != NULL && items[i].id[0] != '\0');
		assert(items[i].testid != NULL && items[i].testid[0] != '\0');
		assert(items[i].artifact != NULL && items[i].artifact[0] != '\0');
		assert(items[i].locator != NULL && items[i].locator[0] != '\0');
	}

	/* 3. Validate complete 87-row checklist anchor registry */
	size_t anchor_count = 0;
	const csg_footer_anchor_t *anchors = csg_uikit_footer_anchors(&anchor_count);
	assert(anchors != NULL);
	assert(anchor_count == 87);
	for (size_t i = 0; i < anchor_count; i++) {
		char expected_id[32];
		snprintf(expected_id, sizeof(expected_id), "shell-footer-%04zu", i + 1);
		assert(strcmp(anchors[i].checklist_id, expected_id) == 0);
		assert(anchors[i].testid != NULL && anchors[i].testid[0] != '\0');
		assert(anchors[i].artifact != NULL && anchors[i].artifact[0] != '\0');
		assert(anchors[i].locator != NULL && anchors[i].locator[0] != '\0');
	}

	/* 4. Validate tray.js running agent label parity */
	char tray_buf[64];
	assert(csg_uikit_footer_format_tray_label(0, tray_buf, sizeof(tray_buf)) > 0);
	assert(strcmp(tray_buf, "No agents running") == 0);
	assert(csg_uikit_footer_format_tray_label(1, tray_buf, sizeof(tray_buf)) > 0);
	assert(strcmp(tray_buf, "1 agent running") == 0);
	assert(csg_uikit_footer_format_tray_label(4, tray_buf, sizeof(tray_buf)) > 0);
	assert(strcmp(tray_buf, "4 agents running") == 0);

	/* 5. Validate live @infra + @oauth bindings */
	csg_account_store_t store;
	csg_accounts_init(&store);
	int idx = -1;
	assert(csg_accounts_add(
		&store, "acct-primary", "tickle@example.com", "Tickle",
		"Primary", "antigravity", CSG_ROLE_PRIMARY, &idx
	));
	assert(idx == 0);
	int64_t now_sec = 1766600000;
	csg_account_seed_default_models(&store.accounts[0], now_sec + 5400);

	char usage_json[4096];
	size_t json_len = csg_uikit_footer_render_usage_json(
		&store, now_sec, usage_json, sizeof(usage_json)
	);
	assert(json_len > 100);
	assert(strstr(usage_json, "tickle@example.com") != NULL);
	assert(strstr(usage_json, "\"models\":[") != NULL);

	char usage_html[8192];
	size_t html_len = csg_uikit_footer_render_usage_html(
		&store, now_sec, usage_html, sizeof(usage_html)
	);
	assert(html_len > 200);
	assert(strstr(usage_html, "View Usage") != NULL || strstr(usage_html, "usage") != NULL);

	char model_status[160];
	size_t ms_len = csg_uikit_footer_format_model_status(
		CSG_PROVIDER_ANTIGRAVITY, &store,
		store.accounts[0].quotas[0].model_id,
		"Turbo", now_sec, model_status, sizeof(model_status)
	);
	assert(ms_len > 10);
	assert(strstr(model_status, "Google Antigravity") != NULL);
	assert(strstr(model_status, "Turbo") != NULL);

	/* 6. Mount into VDOM, verify zero allocs, event dispatch, and idle tick */
	csg_vdom_t vdom;
	footer_ev_capture_t cap = {0, 0, 0};
	csg_vdom_init(&vdom, on_footer_ev, &cap);
	csg_vdom_begin_frame(&vdom);
	csg_uikit_footer_mount_live(
		&vdom, &store, CSG_PROVIDER_ANTIGRAVITY,
		store.accounts[0].quotas[0].model_id,
		"Turbo", "main", 14u, 0u, 1u, 2u, now_sec
	);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	assert(patch_bytes > 0);
	assert(vdom.alloc_count == 0);
	assert(csg_vdom_idle_tick(&vdom) == 0);
	assert(vdom.alloc_count == 0);

	assert(csg_vdom_dispatch_event(
		&vdom, CSG_FOOTER_NODE_STATUS_QUOTA, CSG_EV_CLICK, NULL, 0
	));
	assert(cap.count == 1);
	assert(cap.last_node == CSG_FOOTER_NODE_STATUS_QUOTA);
	assert(cap.last_handler == CSG_FOOTER_EV_OPEN_USAGE_VIEW);

	printf(
		"PASS test_uikit_footer nodes=%zu tokens=%zu events=%zu status_items=%zu anchors=%zu patch_bytes=%u allocs=%llu usage_json=%zu usage_html=%zu\n",
		surf->node_count, surf->token_count, surf->event_count,
		status_count, anchor_count, patch_bytes,
		(unsigned long long)vdom.alloc_count, json_len, html_len
	);
	return 0;
}
