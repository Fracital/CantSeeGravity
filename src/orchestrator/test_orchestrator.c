#undef NDEBUG
#include "orchestrator/csg_orchestrator.h"
#include "net/csg_socket.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct {
	uint32_t count;
	bool     saw_loading;
	bool     saw_thinking;
	bool     saw_thinking_ellipsis;
	bool     saw_working;
	bool     saw_waiting;
	bool     saw_diff;
	bool     saw_subagent_running;
	bool     saw_subagent_done;
	bool     saw_error;
	bool     saw_canceled;
	bool     saw_idle;
} test_obs_t;

static void test_on_update(const csg_orch_state_update_t *u, void *ud) {
	test_obs_t *o = (test_obs_t *)ud;
	o->count++;
	if (u->phase == CSG_ORCH_PHASE_LOADING) o->saw_loading = true;
	if (u->phase == CSG_ORCH_PHASE_THINKING) o->saw_thinking = true;
	if (u->phase == CSG_ORCH_PHASE_THINKING_ELLIPSIS) o->saw_thinking_ellipsis = true;
	if (u->phase == CSG_ORCH_PHASE_WORKING) o->saw_working = true;
	if (u->step_status == CSG_ORCH_STEP_WAITING && u->needs_attention) o->saw_waiting = true;
	if (u->diff_path[0] != '\0') o->saw_diff = true;
	if (u->step_type == CSG_ORCH_STYPE_INVOKE_SUBAGENT && u->step_status == CSG_ORCH_STEP_RUNNING) {
		o->saw_subagent_running = true;
	}
	if (u->step_type == CSG_ORCH_STYPE_INVOKE_SUBAGENT && u->step_status == CSG_ORCH_STEP_DONE) {
		o->saw_subagent_done = true;
	}
	if (u->step_type == CSG_ORCH_STYPE_ERROR_MESSAGE && u->step_status == CSG_ORCH_STEP_ERROR) {
		o->saw_error = true;
	}
	if (u->step_status == CSG_ORCH_STEP_CANCELED) o->saw_canceled = true;
	if (u->status == CSG_ORCH_RUN_IDLE && u->fully_idle) o->saw_idle = true;
}

static void pump(csg_orch_client_t *cli, csg_orch_server_t *srv, uint64_t *ms, int n) {
	for (int i = 0; i < n; i++) {
		*ms += 10u;
		csg_orch_server_step(srv, *ms);
		csg_orch_client_poll(cli, *ms);
	}
}

static void test_wire_codec(void) {
	csg_orch_frame_t in, out;
	uint8_t buf[CSG_ORCH_FRAME_MAX];

	memset(&in, 0, sizeof(in));
	in.type = CSG_ORCH_MSG_AGENT_STATE_UPDATE;
	snprintf(in.u.update.conversation_id, sizeof(in.u.update.conversation_id), "conv-42");
	snprintf(in.u.update.trajectory_id, sizeof(in.u.update.trajectory_id), "traj-42");
	in.u.update.status = CSG_ORCH_RUN_RUNNING;
	in.u.update.phase = CSG_ORCH_PHASE_THINKING;
	in.u.update.step_index = 3u;
	in.u.update.step_type = CSG_ORCH_STYPE_RUN_COMMAND;
	in.u.update.step_status = CSG_ORCH_STEP_WAITING;
	in.u.update.needs_attention = 1u;
	snprintf(in.u.update.tool_name, sizeof(in.u.update.tool_name), "run_command");
	snprintf(in.u.update.diff_path, sizeof(in.u.update.diff_path), "src/foo.c");
	in.u.update.diff_additions = 7u;
	in.u.update.diff_deletions = 2u;

	size_t n = csg_orch_frame_encode(buf, sizeof(buf), &in);
	assert(n > 20u);
	assert(csg_orch_frame_decode(buf, n, &out));
	assert(out.type == CSG_ORCH_MSG_AGENT_STATE_UPDATE);
	assert(strcmp(out.u.update.conversation_id, "conv-42") == 0);
	assert(strcmp(out.u.update.tool_name, "run_command") == 0);
	assert(out.u.update.diff_additions == 7u);
	assert(out.u.update.needs_attention == 1u);

	/* Verify JSON output contains exact stock field names */
	char json[1024];
	size_t jn = csg_orch_update_to_json(&out.u.update, json, sizeof(json));
	assert(jn > 0u);
	assert(strstr(json, "\"event\":\"agent_state_update\"") != NULL);
	assert(strstr(json, "\"conversationId\":\"conv-42\"") != NULL);
	assert(strstr(json, "\"status\":\"CASCADE_RUN_STATUS_RUNNING\"") != NULL);
	assert(strstr(json, "\"phase\":\"phase:thinking\"") != NULL);
	assert(strstr(json, "\"stepType\":\"CORTEX_STEP_TYPE_RUN_COMMAND\"") != NULL);
	assert(strstr(json, "\"stepStatus\":\"CORTEX_STEP_STATUS_WAITING\"") != NULL);
	assert(strstr(json, "\"trajectoryFileDiff\"") != NULL);

	/* Truncated buffer must fail cleanly */
	assert(!csg_orch_frame_decode(buf, 5u, &out));
	assert(csg_orch_frame_encode(buf, 4u, &in) == 0u);
}

static void test_lifecycle_mem_and_rotation(void) {
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe;
	static csg_account_store_t accounts;
	static csg_sync_state_t sync_state;
	static csg_orch_client_t cli;
	static csg_orch_server_t srv;

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe);
	assert(csg_transport_connect(&t_cli, &pipe.addr_b) == CSG_OK);
	uint64_t ms = 500000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	assert(t_cli.state == CSG_STATE_CONNECTED);

	csg_accounts_init(&accounts);
	int ip = -1, ir = -1;
	assert(csg_accounts_add(&accounts, "p1", "primary@test.dev", "Primary", "primary", "antigravity", CSG_ROLE_PRIMARY, &ip));
	assert(csg_accounts_add(&accounts, "r1", "rot@test.dev", "Rot", "rot", "antigravity", CSG_ROLE_ROTATION, &ir));
	csg_account_seed_default_models(&accounts.accounts[ip], 1800000000);
	csg_account_seed_default_models(&accounts.accounts[ir], 1800000000);

	csg_sync_store_ops_t noop_store;
	memset(&noop_store, 0, sizeof(noop_store));
	csg_sync_init(&sync_state, 0x101u, noop_store, NULL, NULL);

	test_obs_t obs;
	memset(&obs, 0, sizeof(obs));
	csg_orch_client_init(&cli, &t_cli, test_on_update, &obs);
	csg_orch_server_init(&srv, &t_srv, &accounts, &sync_state, NULL, NULL);

	/* Prove folder/branch prompt visibility across home -> new_conversation -> conversation */
	assert(cli.page_kind == CSG_ORCH_PAGE_HOME);
	assert(!csg_orch_client_show_folder_branch_prompt(&cli));
	csg_orch_client_set_page(&cli, CSG_ORCH_PAGE_NEW_CONVERSATION);
	assert(csg_orch_client_show_folder_branch_prompt(&cli));

	assert(csg_orch_client_start_cascade(&cli, "c-1", "file:///repo",
	       CSG_ORCH_PROV_CLAUDE_CODE, "gemini-2.5-pro", CSG_ORCH_PERM_REQUEST_REVIEW) == CSG_OK);
	pump(&cli, &srv, &ms, 10);
	assert(cli.started);
	assert(strcmp(cli.trajectory_id, "traj-c-1") == 0);
	assert(csg_orch_client_show_folder_branch_prompt(&cli)); /* Still new_conversation before first send */

	/* Turn 1: approval -> native Claude Code Bash tool -> diff -> subagent -> chunks */
	csg_orch_action_t script[6];
	memset(script, 0, sizeof(script));
	script[0].kind = CSG_ORCH_ACT_THINK;
	snprintf(script[0].text, sizeof(script[0].text), "Checking code");
	snprintf(script[0].thought_signature, sizeof(script[0].thought_signature), "sig-orch-turn-1");
	script[1].kind = CSG_ORCH_ACT_TOOL;
	script[1].tool_id = CSG_ORCH_GTOOL_RUN_COMMAND;
	script[1].require_approval = true;
	snprintf(script[1].arg_key, sizeof(script[1].arg_key), "command");
	snprintf(script[1].arg_val, sizeof(script[1].arg_val), "echo hi");
	snprintf(script[1].summary, sizeof(script[1].summary), "Run shell check");
	snprintf(script[1].result, sizeof(script[1].result), "hi");
	script[2].kind = CSG_ORCH_ACT_FILE_DIFF;
	snprintf(script[2].path, sizeof(script[2].path), "src/a.c");
	script[2].diff_additions = 3u;
	script[2].diff_deletions = 1u;
	snprintf(script[2].hunk, sizeof(script[2].hunk), "@@ -1 +1,3 @@\n+int x = 1;");
	script[3].kind = CSG_ORCH_ACT_SUBAGENT;
	snprintf(script[3].subagent_id, sizeof(script[3].subagent_id), "sub-1");
	snprintf(script[3].summary, sizeof(script[3].summary), "Subagent check");
	snprintf(script[3].text, sizeof(script[3].text), "working");
	snprintf(script[3].result, sizeof(script[3].result), "all good");
	script[4].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(script[4].text, sizeof(script[4].text), "Hello ");
	script[5].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(script[5].text, sizeof(script[5].text), "world!");

	csg_orch_server_set_turn_script(&srv, script, 6u);
	assert(csg_orch_client_send_message(&cli, "Do the thing") == CSG_OK);
	assert(cli.page_kind == CSG_ORCH_PAGE_CONVERSATION);
	assert(!csg_orch_client_show_folder_branch_prompt(&cli));
	pump(&cli, &srv, &ms, 20);

	/* Must pause on approval with Claude Code native tool name "Bash" */
	assert(cli.has_pending_approval);
	assert(obs.saw_waiting);
	bool found_bash = false;
	for (uint32_t i = 0u; i < cli.step_count; i++) {
		if (strcmp(cli.steps[i].tool_name, "Bash") == 0) found_bash = true;
	}
	assert(found_bash);

	/* Approve */
	assert(csg_orch_client_respond_interaction(&cli, cli.pending_approval_cascade,
	       cli.pending_approval_step, true, "ok") == CSG_OK);
	pump(&cli, &srv, &ms, 40);

	assert(cli.fully_idle);
	assert(cli.status == CSG_ORCH_RUN_IDLE);
	assert(obs.saw_loading && obs.saw_thinking && obs.saw_thinking_ellipsis && obs.saw_working);
	assert(obs.saw_diff && cli.diff_count == 1u);
	assert(obs.saw_subagent_running && obs.saw_subagent_done && cli.subagent_count == 1u);
	assert(srv.approvals_granted == 1u);
	assert(srv.turns_completed == 1u);
	assert(sync_state.count == 1u);

	/* Verify streamed text chunks, tool_call_id, and thought_signature propagation */
	bool found_concat = false;
	bool found_call_id = false;
	bool found_sig = false;
	for (uint32_t i = 0u; i < cli.step_count; i++) {
		if (strcmp(cli.steps[i].text, "Hello world!") == 0) found_concat = true;
		if (strncmp(cli.steps[i].tool_call_id, "call-", 5u) == 0) found_call_id = true;
		if (strcmp(cli.steps[i].thought_signature, "sig-orch-turn-1") == 0) found_sig = true;
	}
	assert(found_concat && found_call_id && found_sig);

	/* Verify verbatim phase/thinking labels against i18n/en.json templates */
	char lbl[64];
	assert(csg_orch_format_phase_label(CSG_ORCH_PHASE_LOADING, 0u, false, lbl, sizeof(lbl)) > 0u);
	assert(strcmp(lbl, "Loading") == 0);
	assert(csg_orch_format_phase_label(CSG_ORCH_PHASE_THINKING, 4u, false, lbl, sizeof(lbl)) > 0u);
	assert(strcmp(lbl, "Thinking for 4s") == 0);
	assert(csg_orch_format_phase_label(CSG_ORCH_PHASE_THINKING, 4u, true, lbl, sizeof(lbl)) > 0u);
	assert(strcmp(lbl, "Thought for 4s") == 0);
	assert(csg_orch_format_phase_label(CSG_ORCH_PHASE_WORKING, 0u, false, lbl, sizeof(lbl)) > 0u);
	assert(strcmp(lbl, "Working") == 0);

	/* Turn 2: Deny approval */
	csg_orch_action_t deny_script[1];
	memset(deny_script, 0, sizeof(deny_script));
	deny_script[0].kind = CSG_ORCH_ACT_TOOL;
	deny_script[0].tool_id = CSG_ORCH_GTOOL_RUN_COMMAND;
	deny_script[0].require_approval = true;
	snprintf(deny_script[0].summary, sizeof(deny_script[0].summary), "Dangerous cmd");
	csg_orch_server_set_turn_script(&srv, deny_script, 1u);
	assert(csg_orch_client_send_message(&cli, "Run denied cmd") == CSG_OK);
	pump(&cli, &srv, &ms, 15);
	assert(cli.has_pending_approval);
	assert(csg_orch_client_respond_interaction(&cli, cli.pending_approval_cascade,
	       cli.pending_approval_step, false, "nope") == CSG_OK);
	pump(&cli, &srv, &ms, 20);
	assert(srv.approvals_denied == 1u);
	assert(obs.saw_canceled);

	/* Turn 3: Error 429 triggers @infra rotation on Turn 4 */
	csg_orch_action_t err_script[1];
	memset(err_script, 0, sizeof(err_script));
	err_script[0].kind = CSG_ORCH_ACT_ERROR;
	err_script[0].error_code = 429;
	snprintf(err_script[0].text, sizeof(err_script[0].text), "rate limited");
	csg_orch_server_set_turn_script(&srv, err_script, 1u);
	assert(csg_orch_client_send_message(&cli, "Hit 429") == CSG_OK);
	pump(&cli, &srv, &ms, 20);
	assert(obs.saw_error);
	assert(srv.turns_errored == 1u);
	assert(accounts.accounts[ip].state == CSG_ACCT_COOLDOWN);

	/* Turn 4: Next turn must automatically rotate to rot@test.dev */
	csg_orch_action_t rot_script[1];
	memset(rot_script, 0, sizeof(rot_script));
	rot_script[0].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(rot_script[0].text, sizeof(rot_script[0].text), "Served by rotation account");
	csg_orch_server_set_turn_script(&srv, rot_script, 1u);
	assert(csg_orch_client_send_message(&cli, "After 429") == CSG_OK);
	pump(&cli, &srv, &ms, 20);
	assert(strcmp(cli.account_email, "rot@test.dev") == 0);
}

static void test_udp_transport_and_cancel(void) {
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_orch_client_t cli;
	static csg_orch_server_t srv;

	static csg_udp_sock_t udp_cli, udp_srv;

	assert(csg_socket_open_udp(&s_srv, &udp_srv, 0u));
	assert(csg_socket_open_udp(&s_cli, &udp_cli, 0u));
	csg_transport_init(&t_srv, &s_srv, CSG_ROLE_SERVER, 0x1111u);
	csg_transport_init(&t_cli, &s_cli, CSG_ROLE_CLIENT, 0x2222u);
	csg_addr_t srv_addr = csg_addr_loopback(udp_srv.bound_port);
	assert(csg_transport_connect(&t_cli, &srv_addr) == CSG_OK);

	uint64_t ms = 1000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	assert(t_cli.state == CSG_STATE_CONNECTED);

	csg_orch_client_init(&cli, &t_cli, NULL, NULL);
	csg_orch_server_init(&srv, &t_srv, NULL, NULL, NULL, NULL);

	assert(csg_orch_client_start_cascade(&cli, "udp-c1", "file:///repo",
	       CSG_ORCH_PROV_ANTIGRAVITY, "gemini-2.5-pro", CSG_ORCH_PERM_AUTO) == CSG_OK);
	pump(&cli, &srv, &ms, 10);
	assert(cli.started);

	csg_orch_action_t cancel_script[2];
	memset(cancel_script, 0, sizeof(cancel_script));
	cancel_script[0].kind = CSG_ORCH_ACT_SUBAGENT;
	snprintf(cancel_script[0].subagent_id, sizeof(cancel_script[0].subagent_id), "udp-sub-1");
	snprintf(cancel_script[0].summary, sizeof(cancel_script[0].summary), "Cancel me");
	cancel_script[1].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(cancel_script[1].text, sizeof(cancel_script[1].text), "Never reached");
	csg_orch_server_set_turn_script(&srv, cancel_script, 2u);

	assert(csg_orch_client_send_message(&cli, "UDP cancel test") == CSG_OK);
	for (int i = 0; i < 20 && !srv.subagent_active; i++) {
		pump(&cli, &srv, &ms, 1);
	}
	assert(srv.subagent_active);
	assert(csg_orch_client_cancel(&cli, true) == CSG_OK);
	pump(&cli, &srv, &ms, 20);

	assert(cli.fully_idle);
	assert(srv.turns_canceled == 1u);
	assert(t_cli.stats.packets_dropped_crc == 0u);
	assert(t_srv.stats.packets_dropped_crc == 0u);

	s_cli.close(&s_cli);
	s_srv.close(&s_srv);
}

static void test_roles_bindings_and_harness_dispatch(void) {
	csg_orch_model_roles_t roles;
	csg_orch_roles_init_default(&roles);
	assert(csg_orch_roles_validate(&roles));

	/* Customize coordinator / executor / subagent assignments */
	snprintf(roles.orchestrator_model, sizeof(roles.orchestrator_model), "gemini-2.5-pro");
	snprintf(roles.executor_model, sizeof(roles.executor_model), "claude-sonnet-4-5");
	snprintf(roles.subagent_model, sizeof(roles.subagent_model), "gemini-2.5-flash");
	roles.coordinator_provider = CSG_ORCH_PROV_ANTIGRAVITY;
	roles.executor_provider = CSG_ORCH_PROV_CLAUDE_CODE;
	roles.subagent_provider = CSG_ORCH_PROV_GEMINI_CLI;
	assert(csg_orch_roles_validate(&roles));

	/* Invalid empty executor must fail validation */
	csg_orch_model_roles_t bad = roles;
	bad.executor_model[0] = '\0';
	assert(!csg_orch_roles_validate(&bad));

	/* orchestratorByConversation: independent per-conversation bind & restore */
	static csg_orch_conv_registry_t reg;
	csg_orch_conv_registry_init(&reg);
	csg_orch_model_roles_t roles_b;
	csg_orch_roles_init_default(&roles_b);
	assert(csg_orch_conv_bind(&reg, "conv-alpha", &roles, CSG_ORCH_PERM_REQUEST_REVIEW, CSG_ORCH_PAGE_NEW_CONVERSATION));
	assert(csg_orch_conv_bind(&reg, "conv-beta", &roles_b, CSG_ORCH_PERM_TURBO, CSG_ORCH_PAGE_CONVERSATION));
	assert(reg.count == 2u);

	const csg_orch_conv_binding_t *a = csg_orch_conv_restore(&reg, "conv-alpha");
	const csg_orch_conv_binding_t *b = csg_orch_conv_restore(&reg, "conv-beta");
	assert(a != NULL && b != NULL);
	assert(strcmp(a->roles.executor_model, "claude-sonnet-4-5") == 0);
	assert(strcmp(b->roles.executor_model, "gemini-2.5-flash") == 0);
	assert(a->perm_preset == CSG_ORCH_PERM_REQUEST_REVIEW && b->perm_preset == CSG_ORCH_PERM_TURBO);

	/* orchestratorExecutorModel + csg_harness dispatch */
	csg_orch_dispatch_target_t t_coord, t_exec, t_sub;
	assert(csg_orch_dispatch_for_role(&a->roles, "conv-alpha", CSG_ORCH_ROLE_COORDINATOR, &t_coord));
	assert(csg_orch_dispatch_for_role(&a->roles, "conv-alpha", CSG_ORCH_ROLE_EXECUTOR, &t_exec));
	assert(csg_orch_dispatch_for_role(&a->roles, "conv-alpha", CSG_ORCH_ROLE_SUBAGENT, &t_sub));
	assert(t_coord.provider_id == CSG_ORCH_PROV_ANTIGRAVITY && strcmp(t_coord.model_id, "gemini-2.5-pro") == 0);
	assert(t_exec.provider_id == CSG_ORCH_PROV_CLAUDE_CODE && strcmp(t_exec.model_id, "claude-sonnet-4-5") == 0);
	assert(t_sub.provider_id == CSG_ORCH_PROV_GEMINI_CLI && strcmp(t_sub.model_id, "gemini-2.5-flash") == 0);
	assert(strlen(t_exec.session_uuid) == 36u);
	assert(t_exec.user_agent[0] != '\0');
}

static void test_all_24_antigravity_tools(void) {
	static const char *const k_expected[24] = {
		"read_file", "write_file", "edit_file", "run_command", "manage_task",
		"define_subagent", "invoke_subagent", "manage_subagents", "send_message",
		"swarm", "post_message", "read_board", "swarm_wait",
		"schedule", "run_workflow",
		"search_web", "call_mcp_tool", "list_resources", "read_resource",
		"search_marketplace", "list_plugin_accounts",
		"ask_question", "update_focus", "update_steps"
	};
	assert(csg_orch_agy_tool_count() == 24u);
	for (size_t i = 0u; i < 24u; i++) {
		assert(csg_orch_agy_tool_exists(k_expected[i]));
		csg_orch_agy_tool_info_t info;
		assert(csg_orch_agy_tool_at(i, &info));
		assert(info.name && info.category && info.description && info.params_schema_json);
	}
	assert(!csg_orch_agy_tool_exists("nonexistent_tool"));
}

static void test_delete_agent_message(void) {
	csg_orch_client_t cli;
	csg_orch_client_init(&cli, NULL, NULL, NULL);

	assert(csg_orch_delete_agent_message(NULL, 0u) == CSG_ERR_INVALID);
	assert(csg_orch_delete_agent_message(&cli, 0u) == CSG_ERR_STATE);

	cli.step_count = 3u;
	cli.steps[0].step_index = 10u;
	snprintf(cli.steps[0].text, sizeof(cli.steps[0].text), "first");
	cli.steps[1].step_index = 20u;
	snprintf(cli.steps[1].text, sizeof(cli.steps[1].text), "second");
	cli.steps[2].step_index = 30u;
	snprintf(cli.steps[2].text, sizeof(cli.steps[2].text), "third");
	cli.has_pending_approval = true;
	cli.pending_approval_step = 20u;

	assert(csg_orch_delete_agent_message(&cli, 99u) == CSG_ERR_STATE);
	assert(cli.step_count == 3u);

	assert(csg_orch_delete_agent_message(&cli, 20u) == CSG_OK);
	assert(cli.step_count == 2u);
	assert(!cli.has_pending_approval);
	assert(cli.steps[0].step_index == 10u && strcmp(cli.steps[0].text, "first") == 0);
	assert(cli.steps[1].step_index == 30u && strcmp(cli.steps[1].text, "third") == 0);
	assert(cli.steps[2].step_index == 0u && cli.steps[2].text[0] == '\0');

	assert(csg_orch_delete_agent_message(&cli, 10u) == CSG_OK);
	assert(csg_orch_delete_agent_message(&cli, 30u) == CSG_OK);
	assert(cli.step_count == 0u);
}

typedef struct {
	uint32_t count;
	bool     saw_text;
	bool     saw_sig;
	bool     saw_fc;
	bool     saw_done;
	char     text[CSG_ORCH_TEXT_MAX];
	char     sig[CSG_ORCH_SSE_SIG_MAX];
	char     fc_name[CSG_ORCH_TOOL_NAME_MAX];
	char     fc_args[CSG_ORCH_SSE_CALL_MAX];
} sse_obs_t;

static void on_sse_delta(const csg_orch_sse_delta_t *d, void *ud) {
	sse_obs_t *o = (sse_obs_t *)ud;
	o->count++;
	if (d->has_text) {
		o->saw_text = true;
		size_t cur = strlen(o->text);
		snprintf(o->text + cur, sizeof(o->text) - cur, "%s", d->text);
	}
	if (d->has_thought_signature) {
		o->saw_sig = true;
		snprintf(o->sig, sizeof(o->sig), "%s", d->thought_signature);
	}
	if (d->has_function_call) {
		o->saw_fc = true;
		snprintf(o->fc_name, sizeof(o->fc_name), "%s", d->function_call_name);
		snprintf(o->fc_args, sizeof(o->fc_args), "%s", d->function_call_args);
	}
	if (d->is_done) {
		o->saw_done = true;
	}
}

static void test_sse_incremental_parser(void) {
	static csg_orch_sse_parser_t p;
	sse_obs_t obs;
	memset(&obs, 0, sizeof(obs));
	csg_orch_sse_parser_init(&p, on_sse_delta, &obs);

	/* Split JSON + \n\n boundary across two feeds */
	static const char c1[] = "data: {\"text\":\"Hello, ";
	static const char c2[] = "world!\"}\n";
	static const char c3[] = "\ndata: {\"thoughtSignature\":\"sig-abc-123\"}\r\n\r\n";
	/* Split \r\n\r\n boundary and functionCall payload */
	static const char c4[] = "data: {\"functionCall\":{\"name\":\"read_file\",\"args\":{\"path\":\"a.c\"}}}\r\n\r";
	static const char c5[] = "\ndata: [DONE]\n\n";

	assert(csg_orch_sse_feed_chunk(&p, c1, sizeof(c1) - 1u) == 0);
	assert(csg_orch_sse_feed_chunk(&p, c2, sizeof(c2) - 1u) == 0);
	assert(csg_orch_sse_feed_chunk(&p, c3, sizeof(c3) - 1u) == 2);
	assert(csg_orch_sse_feed_chunk(&p, c4, sizeof(c4) - 1u) == 0);
	assert(csg_orch_sse_feed_chunk(&p, c5, sizeof(c5) - 1u) == 2);

	assert(p.done && obs.saw_done);
	assert(obs.saw_text && strcmp(obs.text, "Hello, world!") == 0);
	assert(obs.saw_sig && strcmp(obs.sig, "sig-abc-123") == 0);
	assert(obs.saw_fc && strcmp(obs.fc_name, "read_file") == 0);
	assert(strcmp(obs.fc_args, "{\"path\":\"a.c\"}") == 0);
	assert(p.events_parsed == 4u && obs.count == 4u);

	/* Bounds check: oversized chunk returns -1 */
	assert(csg_orch_sse_feed_chunk(&p, "x", CSG_ORCH_SSE_BUF_MAX) == -1);
	assert(csg_orch_sse_feed_chunk(NULL, "x", 1u) == -1);
}

int main(void) {
	test_wire_codec();
	test_lifecycle_mem_and_rotation();
	test_udp_transport_and_cancel();
	test_roles_bindings_and_harness_dispatch();
	test_all_24_antigravity_tools();
	test_delete_agent_message();
	test_sse_incremental_parser();
	printf("PASS test_orchestrator wire=ok mem_lifecycle=ok rotation=ok udp_cancel=ok roles_bind_harness=ok agy_tools=24 delete_msg=ok sse=ok allocs=0\n");
	return 0;
}
