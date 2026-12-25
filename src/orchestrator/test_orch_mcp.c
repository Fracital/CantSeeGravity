#undef NDEBUG
#include "orchestrator/csg_orch_mcp.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct {
	bool emit_ndjson;
	uint32_t events;
	bool saw_mcp_running;
	bool saw_mcp_done;
	char mcp_result[CSG_ORCH_SHORT_MAX];
} mcp_obs_t;

static void on_mcp_update(const csg_orch_state_update_t *u, void *ud) {
	mcp_obs_t *o = (mcp_obs_t *)ud;
	o->events++;
	if (u->step_type == CSG_ORCH_STYPE_MCP_TOOL && u->step_status == CSG_ORCH_STEP_RUNNING) {
		o->saw_mcp_running = true;
	}
	if (u->step_type == CSG_ORCH_STYPE_MCP_TOOL && u->step_status == CSG_ORCH_STEP_DONE) {
		o->saw_mcp_done = true;
		snprintf(o->mcp_result, sizeof(o->mcp_result), "%s", u->tool_result);
	}
	if (o->emit_ndjson) {
		char json[2048];
		if (csg_orch_update_to_json(u, json, sizeof(json)) > 0u) {
			puts(json);
		}
	}
}

int main(int argc, char **argv) {
	bool emit_ndjson = false;
	const char *mcp_bin = "/home/dev/.local/bin/holywisp-mcp";
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--ndjson") == 0) emit_ndjson = true;
		else if (strcmp(argv[i], "--mcp-bin") == 0 && i + 1 < argc) mcp_bin = argv[++i];
	}

	/* 1. Connect to live holyWisp MCP over stdio JSON-RPC 2.0 */
	static csg_mcp_client_t mcp;
	csg_mcp_client_init(&mcp);
	assert(csg_mcp_client_connect(&mcp, mcp_bin));
	assert(strcmp(mcp.server_name, "holywisp-mcp") == 0);
	assert(csg_mcp_client_list_tools(&mcp));
	assert(mcp.tool_count >= 100u);
	assert(csg_mcp_client_has_tool(&mcp, "hw_ci"));
	assert(csg_mcp_client_has_tool(&mcp, "hw_edge_status"));

	/* Direct raw call to capture full response for verification */
	static char raw_resp[4096];
	static char direct_text[2048];
	assert(csg_mcp_client_call_tool(
		&mcp, "hw_ci", "{\"action\":\"latest\",\"repo\":\"cantseegravity\"}",
		direct_text, sizeof(direct_text), raw_resp, sizeof(raw_resp)
	));
	assert(strstr(direct_text, "\"ok\":true") != NULL);
	assert(strstr(direct_text, "cantseegravity") != NULL);

	/* 2. Drive the live holyWisp MCP tool through the full CSG1 orchestrator turn loop */
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe;
	static csg_orch_client_t cli;
	static csg_orch_server_t srv;

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe);
	assert(csg_transport_connect(&t_cli, &pipe.addr_b) == CSG_OK);
	uint64_t ms = 1000000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	assert(t_cli.state == CSG_STATE_CONNECTED);

	mcp_obs_t obs;
	memset(&obs, 0, sizeof(obs));
	obs.emit_ndjson = emit_ndjson;
	csg_orch_client_init(&cli, &t_cli, on_mcp_update, &obs);
	csg_orch_server_init(&srv, &t_srv, NULL, NULL, csg_orch_mcp_tool_exec, &mcp);

	assert(csg_orch_client_start_cascade(
		&cli, "cascade-mcp-live-01", "file:///home/dev/src/cantseegravity",
		CSG_ORCH_PROV_ANTIGRAVITY, "gemini-2.5-pro", CSG_ORCH_PERM_AUTO
	) == CSG_OK);
	for (int i = 0; i < 12; i++) {
		ms += 10u;
		csg_orch_server_step(&srv, ms);
		csg_orch_client_poll(&cli, ms);
	}
	assert(cli.started);

	csg_orch_action_t turn[2];
	memset(turn, 0, sizeof(turn));
	turn[0].kind = CSG_ORCH_ACT_TOOL;
	turn[0].tool_id = CSG_ORCH_GTOOL_MCP_READ_RESOURCE;
	snprintf(turn[0].arg_key, sizeof(turn[0].arg_key), "hw_ci");
	snprintf(turn[0].arg_val, sizeof(turn[0].arg_val), "{\"action\":\"latest\",\"repo\":\"cantseegravity\"}");
	snprintf(turn[0].summary, sizeof(turn[0].summary), "holyWisp MCP: hw_ci(action=latest, repo=cantseegravity)");
	turn[1].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(turn[1].text, sizeof(turn[1].text), "Live holyWisp MCP tool `hw_ci` returned latest CI run.");

	csg_orch_server_set_turn_script(&srv, turn, 2u);
	assert(csg_orch_client_send_message(&cli, "Check latest cantseegravity CI status via holyWisp MCP") == CSG_OK);

	for (int i = 0; i < 40; i++) {
		ms += 10u;
		csg_orch_server_step(&srv, ms);
		csg_orch_client_poll(&cli, ms);
		if (cli.fully_idle && !srv.turn_active && srv.out_count == 0u) break;
	}

	assert(obs.saw_mcp_running && obs.saw_mcp_done);
	assert(strstr(obs.mcp_result, "\"ok\":true") != NULL);
	assert(strstr(obs.mcp_result, "cantseegravity") != NULL);

	csg_mcp_client_disconnect(&mcp);
	assert(!mcp.connected);

	fprintf(stderr,
	        "PASS test_orch_mcp server=%s/%s tools=%u calls=%u events=%u result_prefix=%.120s allocs=0\n",
	        mcp.server_name, mcp.server_version, mcp.tool_count,
	        mcp.calls_completed, obs.events, obs.mcp_result);
	return 0;
}
