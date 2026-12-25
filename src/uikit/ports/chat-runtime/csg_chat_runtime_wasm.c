#include "uikit/ports/chat-runtime/csg_uikit_chat_runtime.h"

#include <stdint.h>

/*
 * Reactor WASM entry point for the C11 chat-runtime drop-in helper.
 * Pure static BSS storage: zero heap allocations, zero idle timers.
 */

static csg_cr_state_t g_cr_state;
static csg_vdom_t     g_cr_vdom;
static char           g_cr_scratch[1024];

static void on_wasm_vdom_event(void *user, uint16_t node_id, uint16_t handler_id,
                               csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)node_id;
	(void)type;
	(void)len;
	csg_cr_state_t *st = (csg_cr_state_t *)user;
	csg_cr_dispatch_vdom_event(st, handler_id, payload);
}

uint32_t csg_cr_wasm_init(void) {
	csg_cr_init(&g_cr_state, "cascade-wasm-001", "file:///home/dev/src/cantseegravity");
	csg_cr_register_slash_cmd(&g_cr_state, "status", "Show active workspace status", false);
	csg_cr_register_slash_cmd(&g_cr_state, "review", "Review current turn diff", true);
	csg_vdom_init(&g_cr_vdom, on_wasm_vdom_event, &g_cr_state);
	csg_vdom_begin_frame(&g_cr_vdom);
	csg_vdom_mount_surface(&g_cr_vdom, csg_uikit_chat_runtime_surface());
	return csg_vdom_commit(&g_cr_vdom);
}

uint32_t csg_cr_wasm_node_count(void) {
	return (uint32_t)csg_uikit_chat_runtime_surface()->node_count;
}

uint32_t csg_cr_wasm_event_count(void) {
	return (uint32_t)csg_uikit_chat_runtime_surface()->event_count;
}

uint32_t csg_cr_wasm_token_count(void) {
	return (uint32_t)csg_uikit_chat_runtime_surface()->token_count;
}

uint32_t csg_cr_wasm_channel_count(void) {
	size_t n = 0u;
	(void)csg_uikit_chat_runtime_channels(&n);
	return (uint32_t)n;
}

uint32_t csg_cr_wasm_alloc_count(void) {
	return (uint32_t)(g_cr_state.alloc_count + g_cr_vdom.alloc_count);
}

uint32_t csg_cr_wasm_dispatch_count(void) {
	return g_cr_state.dispatch_count;
}

uint32_t csg_cr_wasm_run_smoke(void) {
	if (!csg_cr_start_cascade(&g_cr_state, "cascade-wasm-live", "gemini-2.5-pro")) return 0u;
	if (!csg_cr_add_attachment(&g_cr_state, "README.md", "/home/dev/src/cantseegravity/README.md",
	                           "text/markdown", 2134u, false)) return 0u;
	if (!csg_cr_send_message(&g_cr_state, "Check git status and run tests")) return 0u;
	if (!csg_cr_ingest_stream_chunk(&g_cr_state, CSG_CR_PHASE_THINKING,
	                                "Checking workspace...", "", false)) return 0u;
	if (!csg_cr_upsert_tool_call(&g_cr_state, 1u, "run_command", "git status -s",
	                             CSG_CR_STEP_WAITING, true, "")) return 0u;
	if (!csg_cr_respond_interaction(&g_cr_state, 1u, true, "exit=0")) return 0u;
	if (!csg_cr_add_diff(&g_cr_state, "src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c",
	                     12u, 2u, "@@ -1,2 +1,12 @@\n+chat runtime wired")) return 0u;
	if (!csg_cr_add_artifact(&g_cr_state, "art-1", "Port Table",
	                         "web/ui/ports/chat-runtime/PORT_TABLE.md", "text/markdown", 4096u)) return 0u;
	if (!csg_cr_switch_model(&g_cr_state, "claude-sonnet-4-6")) return 0u;
	if (!csg_cr_exec_slash_cmd(&g_cr_state, "/status")) return 0u;
	if (!csg_cr_upsert_subagent(&g_cr_state, "sub-1", "cascade-wasm-live",
	                            CSG_CR_RUN_RUNNING, false, false, "verifying")) return 0u;
	if (!csg_cr_force_stop_tree(&g_cr_state, "sub-1")) return 0u;
	if (!csg_cr_ingest_stream_chunk(&g_cr_state, CSG_CR_PHASE_WORKING,
	                                "", "All checks passed.", true)) return 0u;
	size_t md_len = 0u;
	if (!csg_cr_export_markdown(&g_cr_state, g_cr_scratch, sizeof(g_cr_scratch), &md_len)) return 0u;
	return md_len > 0u ? g_cr_state.dispatch_count : 0u;
}
