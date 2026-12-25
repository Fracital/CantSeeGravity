#include "uikit/ports/chat-runtime/csg_uikit_chat_runtime.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

static uint32_t g_vdom_events_fired = 0u;

static void on_test_vdom_event(void *user, uint16_t node_id, uint16_t handler_id,
                               csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)node_id;
	(void)type;
	(void)len;
	csg_cr_state_t *st = (csg_cr_state_t *)user;
	if (csg_cr_dispatch_vdom_event(st, handler_id, payload)) {
		g_vdom_events_fired++;
	}
}

int main(void) {
	const csg_uikit_surface_t *surf = csg_uikit_chat_runtime_surface();
	CHECK(surf != NULL);
	CHECK(strcmp(surf->name, "chat-runtime") == 0);
	CHECK(surf->node_count == 36u);
	CHECK(surf->token_count == 16u);
	CHECK(surf->event_count == 26u);

	/* Verify exact captured geometry rects from parity/dom/geometry.json */
	const csg_uikit_node_t *root = csg_uikit_chat_runtime_find_node(CSG_CR_NODE_ROOT);
	const csg_uikit_node_t *scroller = csg_uikit_chat_runtime_find_node(CSG_CR_NODE_SCROLLER);
	const csg_uikit_node_t *comp = csg_uikit_chat_runtime_find_node(CSG_CR_NODE_COMPOSER_ROOT);
	const csg_uikit_node_t *send_btn = csg_uikit_chat_runtime_find_node(CSG_CR_NODE_SEND_BTN);
	CHECK(root && root->x == 257.0f && root->y == 40.0f && root->w == 1564.0f && root->h == 935.0f);
	CHECK(scroller && scroller->h == 793.0f);
	CHECK(comp && comp->x == 655.0f && comp->y == 833.0f && comp->w == 768.0f && comp->h == 118.0f);
	CHECK(send_btn && send_btn->x == 1388.0f && send_btn->y == 916.0f && send_btn->w == 28.0f);

	/* Verify tokens */
	CHECK(strcmp(csg_uikit_chat_runtime_find_token("--max-conversation-width"), "48rem") == 0);
	CHECK(strcmp(csg_uikit_chat_runtime_find_token("--max-artifact-width"), "56rem") == 0);
	CHECK(strcmp(csg_uikit_chat_runtime_find_token("--background"), "#070708") == 0);

	/* Verify all 30 reference channels */
	size_t ch_count = 0u;
	const csg_cr_channel_desc_t *channels = csg_uikit_chat_runtime_channels(&ch_count);
	CHECK(channels != NULL && ch_count == CSG_CR_CH_COUNT);
	for (size_t i = 0u; i < ch_count; i++) {
		CHECK(channels[i].route_or_channel != NULL && channels[i].route_or_channel[0] != '\0');
		CHECK(channels[i].ref_anchor != NULL && channels[i].ref_anchor[0] != '\0');
	}

	/* Mount VDOM surface and verify zero heap allocations & zero idle ticks */
	static csg_cr_state_t st;
	static csg_vdom_t vdom;
	csg_cr_init(&st, "cascade-test-001", "file:///home/dev/src/cantseegravity");
	csg_vdom_init(&vdom, on_test_vdom_event, &st);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 500u);
	CHECK(csg_vdom_idle_tick(&vdom) == 0u);
	CHECK(vdom.alloc_count == 0u);

	/* Fire every chat feature end-to-end */
	CHECK(csg_cr_start_cascade(&st, "cascade-test-001", "gemini-2.5-pro"));
	CHECK(csg_cr_register_slash_cmd(&st, "status", "Workspace git status", false));
	CHECK(csg_cr_register_slash_cmd(&st, "review", "Review diff", true));

	/* Attachments */
	CHECK(csg_cr_add_attachment(&st, "Makefile", "/home/dev/src/cantseegravity/Makefile",
	                            "text/plain", 4415u, false));
	CHECK(csg_cr_add_attachment(&st, "src", "/home/dev/src/cantseegravity/src",
	                            "inode/directory", 0u, true));
	CHECK(st.attachment_count == 2u);
	CHECK(csg_cr_remove_attachment(&st, 1u));
	CHECK(st.attachment_count == 1u);

	/* Send message + stream response */
	CHECK(csg_cr_send_message(&st, "Verify chat runtime parity"));
	CHECK(st.run_status == CSG_CR_RUN_RUNNING);
	CHECK(st.attachment_count == 0u);
	CHECK(csg_cr_ingest_stream_chunk(&st, CSG_CR_PHASE_THINKING,
	                                 "Inspecting geometry and RPCs.", "", false));
	CHECK(csg_cr_ingest_stream_chunk(&st, CSG_CR_PHASE_WORKING,
	                                 "", "Streamed chunk 1. ", false));

	/* Tool call + interaction approval + MCP tool */
	CHECK(csg_cr_upsert_tool_call(&st, 1u, "run_command", "git rev-parse --short HEAD",
	                              CSG_CR_STEP_WAITING, true, ""));
	CHECK(csg_cr_respond_interaction(&st, 1u, true, "3e5545c"));
	CHECK(csg_cr_upsert_tool_call(&st, 2u, "mcp_fs_read", "Makefile",
	                              CSG_CR_STEP_DONE, false, "4415B"));

	/* Diff + artifact */
	CHECK(csg_cr_add_diff(&st, "src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c",
	                      14u, 2u, "@@ -1,2 +1,14 @@\n+chat_runtime"));
	CHECK(csg_cr_add_artifact(&st, "art-port", "Chat Runtime Port Table",
	                          "web/ui/ports/chat-runtime/PORT_TABLE.md", "text/markdown", 5120u));

	/* Model switching + permission presets + workspace + env */
	CHECK(csg_cr_switch_model(&st, "claude-sonnet-4-6"));
	CHECK(strcmp(st.model_id, "claude-sonnet-4-6") == 0);
	CHECK(csg_cr_set_perm_preset(&st, CSG_CR_PERM_AUTO));
	CHECK(csg_cr_switch_workspace(&st, "file:///home/dev/src/cantseegravity"));
	CHECK(csg_cr_switch_env(&st, true));
	CHECK(strcmp(st.env_mode, "env:cloud") == 0);
	CHECK(csg_cr_switch_env(&st, false));
	CHECK(strcmp(st.env_mode, "env:local") == 0);

	/* Slash command */
	CHECK(csg_cr_exec_slash_cmd(&st, "/status"));

	/* Subagent tree + kCa sort bucket + forceStopCascadeTree */
	CHECK(csg_cr_upsert_subagent(&st, "sub-attn", "cascade-test-001",
	                             CSG_CR_RUN_RUNNING, true, false, "needs approval"));
	CHECK(csg_cr_upsert_subagent(&st, "sub-run", "cascade-test-001",
	                             CSG_CR_RUN_RUNNING, false, false, "running"));
	CHECK(csg_cr_upsert_subagent(&st, "sub-done", "cascade-test-001",
	                             CSG_CR_RUN_IDLE, false, false, "done"));
	CHECK(csg_cr_subagent_sort_bucket(&st.subagents[0]) == CSG_CR_BUCKET_NEEDS_ATTENTION);
	CHECK(csg_cr_subagent_sort_bucket(&st.subagents[1]) == CSG_CR_BUCKET_RUNNING);
	CHECK(csg_cr_subagent_sort_bucket(&st.subagents[2]) == CSG_CR_BUCKET_DONE);
	CHECK(csg_cr_force_stop_tree(&st, "sub-run"));
	CHECK(csg_cr_subagent_sort_bucket(&st.subagents[1]) == CSG_CR_BUCKET_KILLED);

	/* Finalize stream + feedback + scroll thresholds + export + cancel/revert */
	CHECK(csg_cr_ingest_stream_chunk(&st, CSG_CR_PHASE_WORKING, "", "Done.", true));
	CHECK(st.fully_idle == true);
	CHECK(csg_cr_record_feedback(&st, 1u, 1));
	csg_cr_update_scroll(&st, 150.0f);
	CHECK(!st.sticky_auto_scroll && st.show_scroll_bottom);
	csg_cr_update_scroll(&st, 12.0f);
	CHECK(st.sticky_auto_scroll && !st.show_scroll_bottom);

	char md[1024];
	size_t md_len = 0u;
	CHECK(csg_cr_export_markdown(&st, md, sizeof(md), &md_len));
	CHECK(md_len > 20u && strstr(md, "Streamed chunk 1.") != NULL);

	/* VDOM event dispatch */
	CHECK(csg_vdom_dispatch_event(&vdom, CSG_CR_NODE_AUX_TOGGLE_BTN, CSG_EV_CLICK, "", 0u));
	CHECK(st.aux_panel_open == true);
	CHECK(g_vdom_events_fired == 1u);

	CHECK(csg_cr_cancel_turn(&st));
	CHECK(csg_cr_revert_step(&st, 1u));
	CHECK(st.alloc_count == 0u && vdom.alloc_count == 0u);

	/* Verify all 30 reference channels were dispatched */
	uint32_t seen_mask = 0u;
	for (uint32_t i = 0u; i < st.dispatch_count; i++) {
		seen_mask |= (1u << (uint32_t)st.dispatch_log[i].channel);
	}
	uint32_t all_30 = (1u << CSG_CR_CH_COUNT) - 1u;
	CHECK(seen_mask == all_30);

	printf("PASS test_uikit_chat_runtime nodes=%zu tokens=%zu events=%zu channels=%zu/%zu "
	       "dispatches=%u patch_bytes=%u allocs=%llu\n",
	       surf->node_count, surf->token_count, surf->event_count,
	       ch_count, (size_t)CSG_CR_CH_COUNT,
	       (unsigned)st.dispatch_count, (unsigned)patch_bytes,
	       (unsigned long long)(st.alloc_count + vdom.alloc_count));
	return 0;
}
