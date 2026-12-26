#include "uikit/mcp/csg_uikit_mcp.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                            \
	do {                                                                   \
		if (!(cond)) {                                                 \
			fprintf(stderr, "CHECK failed at %s:%d: %s\n",         \
			        __FILE__, __LINE__, #cond);                    \
			exit(1);                                               \
		}                                                              \
	} while (0)

static int g_event_hits = 0;
static uint16_t g_last_handler = 0;

static void on_vdom_event(
	void *user,
	uint16_t node_id,
	uint16_t handler_id,
	csg_dom_event_type_t type,
	const char *payload,
	size_t len
) {
	(void)user;
	(void)node_id;
	(void)type;
	(void)payload;
	(void)len;
	g_event_hits++;
	g_last_handler = handler_id;
}

int main(void) {
	/* 1. Descriptor & 130-row parity anchor coverage */
	const csg_uikit_mcp_descriptor_t *desc = csg_uikit_mcp_get_descriptor();
	CHECK(desc != NULL);
	CHECK(desc->viewport_w == 1829.0f && desc->viewport_h == 983.0f);
	CHECK(desc->trigger_x == 8.0f && desc->trigger_y == 112.0f);
	CHECK(desc->trigger_w == 240.0f && desc->trigger_h == 32.0f);

	size_t anchor_count = 0;
	const csg_mcp_anchor_desc_t *anchors = csg_uikit_mcp_anchors(&anchor_count);
	CHECK(anchors != NULL);
	CHECK(anchor_count == 130u);
	CHECK(strcmp(anchors[0].checklist_id, "mcp-plugins-0001") == 0);
	CHECK(strcmp(anchors[129].checklist_id, "mcp-plugins-0130") == 0);

	/* 2. Data-driven tables & lookups */
	CHECK(desc->plugin_count == 10u);
	CHECK(csg_uikit_mcp_find_plugin("firebase") != NULL);
	CHECK(csg_uikit_mcp_find_plugin("google-drive")->installed_by_default == true);
	CHECK(csg_uikit_mcp_find_plugin("nonexistent") == NULL);

	CHECK(desc->server_count == 9u);
	CHECK(csg_uikit_mcp_find_server("gemini-cli-mcp")->provider_id == CSG_PROVIDER_GEMINI_CLI);
	CHECK(csg_uikit_mcp_find_server("chrome-devtools-mcp")->provider_id == CSG_PROVIDER_CLAUDE_CODE);
	CHECK(csg_uikit_mcp_find_server("holywisp-mcp")->provider_id == CSG_PROVIDER_ANTIGRAVITY);
	CHECK(desc->skill_count == 5u);
	CHECK(desc->permission_count == 7u);

	/* 3. Mount static-const surface into csg_vdom_t with zero heap allocs */
	const csg_uikit_surface_t *surf = csg_uikit_mcp_surface();
	CHECK(surf != NULL);
	CHECK(surf->node_count == 137u);
	CHECK(surf->token_count >= 20u);
	CHECK(surf->event_count >= 30u);

	csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_vdom_event, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t ops = csg_vdom_commit(&vdom);
	CHECK(ops > 0u);
	CHECK(vdom.alloc_count == 0u);
	uint16_t expected_mounted = (uint16_t)(surf->node_count < CSG_VDOM_MAX_NODES
	                                       ? surf->node_count
	                                       : CSG_VDOM_MAX_NODES);
	CHECK(csg_vdom_front(&vdom)->count == expected_mounted);

	/* Idle path must perform zero allocations and emit zero ops */
	uint32_t idle_ops = csg_vdom_idle_tick(&vdom);
	CHECK(idle_ops == 0u);
	CHECK(vdom.alloc_count == 0u);

	/* Dispatch click on Plugins nav button (node 201 -> CSG_MCP_EV_OPEN_VIEW) */
	CHECK(csg_vdom_dispatch_event(&vdom, 201u, CSG_EV_CLICK, NULL, 0u) == true);
	CHECK(g_event_hits == 1 && g_last_handler == CSG_MCP_EV_OPEN_VIEW);

	/* 4. Pure state machine transitions */
	csg_mcp_state_t st;
	csg_uikit_mcp_state_init(&st);
	CHECK(st.active_tab == CSG_MCP_TAB_MARKETPLACE);
	CHECK((st.plugin_installed_mask & (1u << 3u)) != 0u); /* google-drive */
	CHECK((st.plugin_installed_mask & (1u << 9u)) == 0u); /* firebase */

	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_FEATURED_ADD, NULL) == true);
	CHECK((st.plugin_installed_mask & (1u << 9u)) != 0u);

	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_SERVER_TOGGLE, "0") == true);
	CHECK((st.server_enabled_mask & 1u) == 0u);

	/* Revoke non-default permission succeeds; default included permission cannot be revoked */
	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_PERM_REVOKE, "0") == true);
	CHECK((st.perm_granted_mask & 1u) == 0u);
	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_PERM_REVOKE, "5") == false);
	CHECK((st.perm_granted_mask & (1u << 5u)) != 0u);

	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_PERM_REVOKE_ALL, NULL) == true);
	CHECK((st.perm_granted_mask & (1u << 1u)) == 0u);
	CHECK((st.perm_granted_mask & (1u << 5u)) != 0u); /* included default stays */

	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_SKILL_FILTER_LOCAL, NULL) == true);
	CHECK(st.skill_location_filter == CSG_SKILL_LOC_LOCAL);

	CHECK(csg_uikit_mcp_handle_event(&st, CSG_MCP_EV_ELICIT_SUBMIT, NULL) == true);
	CHECK(st.elicitation_status == 1u);

	/* 5. Native security boundary validators (ASAR parity) */
	CHECK(csg_webmcp_validate_url("https://example.com/app") == true);
	CHECK(csg_webmcp_validate_url("http://127.0.0.1:8080/mcp") == true);
	CHECK(csg_webmcp_validate_url("http://localhost:3000/") == true);
	CHECK(csg_webmcp_validate_url("http://[::1]:9000/") == true);
	CHECK(csg_webmcp_validate_url("http://[::1%25lo]:9000/") == true);
	CHECK(csg_webmcp_validate_url("blob:https://example.com/uuid") == true);
	CHECK(csg_webmcp_validate_url("blob:http://example.com/uuid") == false);
	CHECK(csg_webmcp_validate_url("blob:https://checkout.stripe.com/uuid") == false);
	CHECK(csg_webmcp_validate_url("http://example.com/insecure") == false);
	CHECK(csg_webmcp_validate_url("about:blank") == false);
	CHECK(csg_webmcp_validate_url("https://checkout.stripe.com/pay") == false);
	CHECK(csg_webmcp_validate_url("https://pay.google.com/checkout") == false);
	CHECK(csg_webmcp_validate_url("https://www.paypal.com/signin") == false);

	CHECK(csg_mcp_app_validate_view_request("google-drive-mcp", "https://mcp.workspace.google.com", 4096u, 64u) == true);
	CHECK(csg_mcp_app_validate_view_request("", "https://mcp.workspace.google.com", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "http://insecure.example.com", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "https://mcp.example.com/path", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "https://mcp.example.com?q=1", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "https://mcp.example.com#frag", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "https://user@mcp.example.com", 100u, 0u) == false);
	CHECK(csg_mcp_app_validate_view_request("srv", "", CSG_MCP_APP_MAX_DOC_BYTES + 1u, 0u) == false);

	CHECK(csg_mcp_validate_bridge_origin("agy-mcp-app://h-0123456789abcdef/v/1234/") == true);
	CHECK(csg_mcp_validate_bridge_origin("agy-mcp-app://a-0123456789abcdef/v/1234/") == false);
	CHECK(csg_mcp_validate_bridge_origin("https://127.0.0.1:443/") == false);

	CHECK(csg_ext_validate_authority_entry("google.drive-sidecar", "/opt/plugins/drive") == true);
	CHECK(csg_ext_validate_authority_entry("bad/auth", "/opt/plugins/drive") == false);
	CHECK(csg_ext_validate_authority_entry("good-auth", "/opt/../etc/passwd") == false);

	printf("test_uikit_mcp: ALL PASSED (nodes=%zu, tokens=%zu, events=%zu, anchors=%zu, vdom_ops=%u)\n",
	       surf->node_count, surf->token_count, surf->event_count, anchor_count, ops);
	return 0;
}
