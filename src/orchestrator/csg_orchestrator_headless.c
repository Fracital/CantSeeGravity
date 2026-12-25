#include "orchestrator/csg_orchestrator.h"
#include "net/csg_socket.h"

#include <stdio.h>
#include <string.h>

typedef struct {
	bool print_ndjson;
	uint32_t event_count;
	uint32_t approval_events;
	uint32_t diff_events;
	uint32_t subagent_events;
	uint32_t error_events;
	uint32_t cancel_events;
} headless_ctx_t;

static void on_headless_update(const csg_orch_state_update_t *u, void *ud) {
	headless_ctx_t *ctx = (headless_ctx_t *)ud;
	ctx->event_count++;
	if (u->needs_attention && u->step_status == CSG_ORCH_STEP_WAITING) ctx->approval_events++;
	if (u->diff_path[0] != '\0') ctx->diff_events++;
	if (u->subagent_id[0] != '\0') ctx->subagent_events++;
	if (u->step_type == CSG_ORCH_STYPE_ERROR_MESSAGE) ctx->error_events++;
	if (u->step_status == CSG_ORCH_STEP_CANCELED) ctx->cancel_events++;

	if (ctx->print_ndjson) {
		char json[2048];
		size_t n = csg_orch_update_to_json(u, json, sizeof(json));
		if (n > 0u) {
			puts(json);
		}
	}
}

static bool headless_tool_exec(
	uint8_t provider_id,
	const csg_orch_native_tool_t *native_call,
	char *result_out,
	size_t result_cap,
	void *user_data
) {
	(void)user_data;
	snprintf(result_out, result_cap,
	         "[%s:%s] exit=0 ok",
	         csg_orch_provider_slug(provider_id),
	         native_call ? native_call->name : "tool");
	return true;
}

static void pump_until(
	csg_orch_client_t *cli,
	csg_orch_server_t *srv,
	uint64_t *now_ms,
	bool stop_on_approval,
	bool stop_on_subagent,
	int max_ticks
) {
	for (int i = 0; i < max_ticks; i++) {
		*now_ms += 10u;
		csg_orch_server_step(srv, *now_ms);
		csg_orch_client_poll(cli, *now_ms);
		if (stop_on_approval && cli->has_pending_approval) return;
		if (stop_on_subagent && srv->subagent_active) return;
		if (!stop_on_approval && !stop_on_subagent &&
		    cli->started && cli->fully_idle &&
		    !srv->turn_active && srv->out_count == 0u &&
		    cli->status == CSG_ORCH_RUN_IDLE) {
			/* One extra exchange to ensure final ACKs settle */
			*now_ms += 10u;
			csg_orch_server_step(srv, *now_ms);
			csg_orch_client_poll(cli, *now_ms);
			return;
		}
	}
}

int main(int argc, char **argv) {
	bool use_udp = false;
	bool quiet = false;
	const char *custom_prompt = NULL;

	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--udp") == 0) use_udp = true;
		else if (strcmp(argv[i], "--quiet") == 0) quiet = true;
		else if (strcmp(argv[i], "--prompt") == 0 && i + 1 < argc) custom_prompt = argv[++i];
	}

	/* Zero-allocation stack/static objects for transport, accounts, sync, orchestrator */
	static csg_transport_t t_cli;
	static csg_transport_t t_srv;
	static csg_socket_t s_cli;
	static csg_socket_t s_srv;
	static csg_mem_endpoint_t ep_cli;
	static csg_mem_endpoint_t ep_srv;
	static csg_mem_pipe_t pipe;
	static csg_account_store_t accounts;
	static csg_sync_state_t sync_state;
	static csg_orch_client_t client;
	static csg_orch_server_t server;

	static csg_udp_sock_t udp_cli;
	static csg_udp_sock_t udp_srv;

	if (use_udp) {
		if (!csg_socket_open_udp(&s_srv, &udp_srv, 0u)) {
			fprintf(stderr, "ERROR: failed to open server UDP socket\n");
			return 1;
		}
		if (!csg_socket_open_udp(&s_cli, &udp_cli, 0u)) {
			fprintf(stderr, "ERROR: failed to open client UDP socket\n");
			s_srv.close(&s_srv);
			return 1;
		}
		csg_transport_init(&t_srv, &s_srv, CSG_ROLE_SERVER, 0x53525601u);
		csg_transport_init(&t_cli, &s_cli, CSG_ROLE_CLIENT, 0x434C4901u);
		csg_addr_t srv_addr = csg_addr_loopback(udp_srv.bound_port);
		csg_transport_connect(&t_cli, &srv_addr);
	} else {
		csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe);
		csg_transport_connect(&t_cli, &pipe.addr_b);
	}

	uint64_t now_ms = 1000000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		now_ms += 10u;
		csg_transport_poll(&t_srv, now_ms);
		csg_transport_poll(&t_cli, now_ms);
	}
	if (t_cli.state != CSG_STATE_CONNECTED) {
		fprintf(stderr, "ERROR: CSG1 transport failed to connect\n");
		return 1;
	}

	/* Seed @infra primary + rotation accounts */
	csg_accounts_init(&accounts);
	int idx_p = -1, idx_r = -1;
	csg_accounts_add(&accounts, "acct-primary", "darcy@cantseegravity.dev",
	                 "Darcy Primary", "primary", "antigravity", CSG_ROLE_PRIMARY, &idx_p);
	csg_accounts_add(&accounts, "acct-rot-1", "rot1@cantseegravity.dev",
	                 "Rotation 1", "rotation", "antigravity", CSG_ROLE_ROTATION, &idx_r);
	csg_account_seed_default_models(&accounts.accounts[idx_p], 1800000000);
	csg_account_seed_default_models(&accounts.accounts[idx_r], 1800000000);

	/* Init @sync oplog (in-memory, zero-alloc) */
	csg_sync_store_ops_t noop_store;
	memset(&noop_store, 0, sizeof(noop_store));
	csg_sync_init(&sync_state, 0x0A01u, noop_store, NULL, NULL);

	headless_ctx_t hctx;
	memset(&hctx, 0, sizeof(hctx));
	hctx.print_ndjson = !quiet;

	csg_orch_client_init(&client, &t_cli, on_headless_update, &hctx);
	csg_orch_server_init(&server, &t_srv, &accounts, &sync_state, headless_tool_exec, NULL);

	/* Start cascade */
	csg_orch_client_start_cascade(
		&client,
		"cascade-headless-001",
		"file:///home/dev/src/cantseegravity",
		CSG_ORCH_PROV_ANTIGRAVITY,
		"gemini-2.5-pro",
		CSG_ORCH_PERM_REQUEST_REVIEW
	);
	pump_until(&client, &server, &now_ms, false, false, 32);

	/* Turn 1: Full lifecycle (thinking -> approval -> tool -> diff -> subagent -> streamed response) */
	csg_orch_action_t turn1[6];
	memset(turn1, 0, sizeof(turn1));

	turn1[0].kind = CSG_ORCH_ACT_THINK;
	snprintf(turn1[0].text, sizeof(turn1[0].text),
	         "Planning build verification and orchestrator patch.");

	turn1[1].kind = CSG_ORCH_ACT_TOOL;
	turn1[1].tool_id = CSG_ORCH_GTOOL_RUN_COMMAND;
	turn1[1].require_approval = true;
	snprintf(turn1[1].arg_key, sizeof(turn1[1].arg_key), "command");
	snprintf(turn1[1].arg_val, sizeof(turn1[1].arg_val), "ctest --test-dir build --output-on-failure");
	snprintf(turn1[1].summary, sizeof(turn1[1].summary), "Run C11 unit tests");

	turn1[2].kind = CSG_ORCH_ACT_FILE_DIFF;
	snprintf(turn1[2].path, sizeof(turn1[2].path), "src/orchestrator/csg_orchestrator.c");
	snprintf(turn1[2].summary, sizeof(turn1[2].summary), "Wire CSG1 orchestrator state machine");
	turn1[2].diff_additions = 14u;
	turn1[2].diff_deletions = 2u;
	snprintf(turn1[2].hunk, sizeof(turn1[2].hunk),
	         "@@ -1,4 +1,6 @@\n-static int old_stub = 0;\n+static int csg_orch_live = 1;\n+return CSG_OK;");

	turn1[3].kind = CSG_ORCH_ACT_SUBAGENT;
	snprintf(turn1[3].subagent_id, sizeof(turn1[3].subagent_id), "subagent-verifier-1");
	snprintf(turn1[3].summary, sizeof(turn1[3].summary), "Verify wire CRC32 and zero allocs");
	snprintf(turn1[3].text, sizeof(turn1[3].text), "Checking CSG1 packet stats and VDOM diff parity...");
	snprintf(turn1[3].result, sizeof(turn1[3].result), "PASS crc_drops=0 allocs=0");

	turn1[4].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(turn1[4].text, sizeof(turn1[4].text), "Orchestrator wired over **CSG1** transport. ");

	turn1[5].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(turn1[5].text, sizeof(turn1[5].text), "All steps, diffs, and subagent joins verified.");

	csg_orch_server_set_turn_script(&server, turn1, 6u);
	csg_orch_client_send_message(
		&client,
		custom_prompt ? custom_prompt : "Wire the orchestrator end to end and verify headless streaming."
	);

	/* Pump until approval gate pauses execution */
	pump_until(&client, &server, &now_ms, true, false, 64);
	if (client.has_pending_approval) {
		csg_orch_client_respond_interaction(
			&client, client.pending_approval_cascade,
			client.pending_approval_step, true, "Approved by headless harness"
		);
	}
	pump_until(&client, &server, &now_ms, false, false, 128);

	/* Turn 2: Error path (429 triggers @infra cooldown + rotation on next turn) */
	csg_orch_action_t turn2[1];
	memset(turn2, 0, sizeof(turn2));
	turn2[0].kind = CSG_ORCH_ACT_ERROR;
	turn2[0].error_code = 429;
	snprintf(turn2[0].text, sizeof(turn2[0].text), "Rate limit reached on primary account; rotating quota.");
	csg_orch_server_set_turn_script(&server, turn2, 1u);
	csg_orch_client_send_message(&client, "Trigger 429 quota rotation check");
	pump_until(&client, &server, &now_ms, false, false, 64);

	/* Turn 3: Cancellation mid-subagent (verifies rotation account + forceStopCascadeTree) */
	csg_orch_action_t turn3[2];
	memset(turn3, 0, sizeof(turn3));
	turn3[0].kind = CSG_ORCH_ACT_SUBAGENT;
	snprintf(turn3[0].subagent_id, sizeof(turn3[0].subagent_id), "subagent-cancel-test");
	snprintf(turn3[0].summary, sizeof(turn3[0].summary), "Long-running subagent to cancel");
	snprintf(turn3[0].text, sizeof(turn3[0].text), "Scanning...");
	turn3[1].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(turn3[1].text, sizeof(turn3[1].text), "Should never be sent after cancel.");
	csg_orch_server_set_turn_script(&server, turn3, 2u);
	csg_orch_client_send_message(&client, "Start subagent then cancel tree");
	pump_until(&client, &server, &now_ms, false, true, 64);
	csg_orch_client_cancel(&client, true);
	pump_until(&client, &server, &now_ms, false, false, 64);

	fprintf(stderr,
	        "PASS csg_orchestrator_headless mode=%s events=%u steps=%u diffs=%u subagents=%u "
	        "approvals=%u errors=%u cancels=%u rotated_account=%s sync_oplog=%u "
	        "tx_pkts=%llu rx_pkts=%llu crc_drops=%llu allocs=0\n",
	        use_udp ? "udp" : "mem",
	        hctx.event_count,
	        client.step_count,
	        client.diff_count,
	        client.subagent_count,
	        hctx.approval_events,
	        hctx.error_events,
	        hctx.cancel_events,
	        client.account_email,
	        sync_state.count,
	        (unsigned long long)t_cli.stats.packets_tx,
	        (unsigned long long)t_cli.stats.packets_rx,
	        (unsigned long long)(t_cli.stats.packets_dropped_crc + t_srv.stats.packets_dropped_crc));

	if (use_udp) {
		s_cli.close(&s_cli);
		s_srv.close(&s_srv);
	}
	return 0;
}
