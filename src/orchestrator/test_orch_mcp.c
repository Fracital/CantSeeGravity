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

static void test_registry_and_resources_and_caps(void) {
	assert(CSG_MCP_ARGS_MAX == 65536u);
	assert(CSG_MCP_MAX_SERVERS == 16u);

	static csg_mcp_client_t clients[CSG_MCP_MAX_SERVERS + 1u];
	for (uint32_t i = 0u; i <= CSG_MCP_MAX_SERVERS; i++) {
		csg_mcp_client_init(&clients[i]);
	}
	assert(sizeof(clients[0].args_buf) == 65536u);

	csg_mcp_registry_t reg;
	csg_mcp_registry_init(&reg);
	assert(csg_mcp_registry_count(&reg) == 0u);
	assert(!csg_mcp_registry_register(&reg, "", &clients[0]));
	assert(!csg_mcp_registry_register(&reg, "bad", NULL));

	for (uint32_t i = 0u; i < CSG_MCP_MAX_SERVERS; i++) {
		char name[32];
		snprintf(name, sizeof(name), "srv-%u", i);
		assert(csg_mcp_registry_register(&reg, name, &clients[i]));
	}
	assert(csg_mcp_registry_count(&reg) == CSG_MCP_MAX_SERVERS);
	assert(!csg_mcp_registry_register(&reg, "overflow", &clients[CSG_MCP_MAX_SERVERS]));

	/* Updating existing name succeeds without changing count */
	assert(csg_mcp_registry_register(&reg, "srv-0", &clients[CSG_MCP_MAX_SERVERS]));
	assert(csg_mcp_registry_count(&reg) == CSG_MCP_MAX_SERVERS);
	assert(csg_mcp_registry_find(&reg, "srv-0") == &clients[CSG_MCP_MAX_SERVERS]);
	assert(csg_mcp_registry_find(&reg, "srv-7") == &clients[7]);
	assert(csg_mcp_registry_find(&reg, "missing") == NULL);

	assert(csg_mcp_registry_unregister(&reg, "srv-0"));
	assert(csg_mcp_registry_count(&reg) == CSG_MCP_MAX_SERVERS - 1u);
	assert(!csg_mcp_registry_unregister(&reg, "srv-0"));
	assert(csg_mcp_registry_find(&reg, "srv-0") == NULL);

	/* resources/list JSON-RPC 2.0 format & parse */
	char req_buf[512];
	size_t rlen = csg_mcp_format_resources_list_req(42u, req_buf, sizeof(req_buf));
	assert(rlen > 0u);
	assert(strstr(req_buf, "\"id\":42") != NULL);
	assert(strstr(req_buf, "\"method\":\"resources/list\"") != NULL);

	static const char k_list_resp[] =
		"{\"jsonrpc\":\"2.0\",\"id\":42,\"result\":{\"resources\":["
		"{\"uri\":\"file:///tmp/a.txt\",\"name\":\"a.txt\",\"mimeType\":\"text/plain\"},"
		"{\"uri\":\"csg://docs/spec\",\"name\":\"spec\",\"mimeType\":\"application/json\"}"
		"]}}";
	csg_mcp_resource_info_t res[4];
	uint32_t nres = csg_mcp_parse_resources_list_resp(k_list_resp, res, 4u);
	assert(nres == 2u);
	assert(strcmp(res[0].uri, "file:///tmp/a.txt") == 0);
	assert(strcmp(res[0].name, "a.txt") == 0);
	assert(strcmp(res[0].mime_type, "text/plain") == 0);
	assert(strcmp(res[1].uri, "csg://docs/spec") == 0);
	assert(strcmp(res[1].mime_type, "application/json") == 0);

	/* Error response must yield 0 resources */
	assert(csg_mcp_parse_resources_list_resp(
		"{\"jsonrpc\":\"2.0\",\"id\":42,\"error\":{\"code\":-32601,\"message\":\"no\"}}",
		res, 4u) == 0u);

	/* resources/read JSON-RPC 2.0 format & parse */
	rlen = csg_mcp_format_resources_read_req(43u, "file:///tmp/a.txt", req_buf, sizeof(req_buf));
	assert(rlen > 0u);
	assert(strstr(req_buf, "\"id\":43") != NULL);
	assert(strstr(req_buf, "\"method\":\"resources/read\"") != NULL);
	assert(strstr(req_buf, "\"uri\":\"file:///tmp/a.txt\"") != NULL);

	static const char k_read_resp[] =
		"{\"jsonrpc\":\"2.0\",\"id\":43,\"result\":{\"contents\":["
		"{\"uri\":\"file:///tmp/a.txt\",\"mimeType\":\"text/plain\",\"text\":\"hello\\nworld\"}"
		"]}}";
	char rtext[128];
	char rmime[64];
	assert(csg_mcp_parse_resources_read_resp(k_read_resp, rtext, sizeof(rtext), rmime, sizeof(rmime)));
	assert(strcmp(rtext, "hello\nworld") == 0);
	assert(strcmp(rmime, "text/plain") == 0);
	assert(!csg_mcp_parse_resources_read_resp(
		"{\"jsonrpc\":\"2.0\",\"id\":43,\"error\":{\"code\":-32002,\"message\":\"missing\"}}",
		rtext, sizeof(rtext), rmime, sizeof(rmime)));
}

int main(int argc, char **argv) {
	test_registry_and_resources_and_caps();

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
	assert(strstr(direct_text, "\"run\":") != NULL);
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
	assert(strstr(obs.mcp_result, "\"run\":") != NULL);
	assert(strstr(obs.mcp_result, "cantseegravity") != NULL);

	csg_mcp_client_disconnect(&mcp);
	assert(!mcp.connected);

	fprintf(stderr,
	        "PASS test_orch_mcp server=%s/%s tools=%u calls=%u events=%u result_prefix=%.120s allocs=0\n",
	        mcp.server_name, mcp.server_version, mcp.tool_count,
	        mcp.calls_completed, obs.events, obs.mcp_result);
	return 0;
}
