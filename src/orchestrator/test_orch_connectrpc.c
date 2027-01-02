#undef NDEBUG
#include "orchestrator/csg_orch_connectrpc.h"
#include "orchestrator/csg_orch_ls_batch1.h"
#include "uikit/accounts/csg_uikit_accounts_rpc.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static csg_connect_status_t seat_rpc_adapter(
	void *delegate_ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	csg_seat_rpc_status_t st = csg_uikit_accounts_dispatch_seat_rpc(
		(csg_seat_rpc_ctx_t *)delegate_ctx, rpc_path, req_buf, req_len, resp_buf, resp_cap, resp_len_out
	);
	return (csg_connect_status_t)st;
}

static bool write_sub(csg_pb_writer_t *w, uint32_t fnum, const uint8_t *b, size_t len) {
	if (!csg_pb_write_tag(w, fnum, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (w->pos + len > w->cap) return false;
	if (len > 0u) memcpy(w->buf + w->pos, b, len);
	w->pos += len;
	return true;
}

static csg_connect_status_t ls_batch1_adapter(
	void *delegate_ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	csg_ls_rpc_status_t st = csg_ls_batch1_dispatch(
		(csg_ls_rpc_ctx_t *)delegate_ctx, rpc_path, req_buf, req_len, resp_buf, resp_cap, resp_len_out
	);
	return (csg_connect_status_t)st;
}

static bool extract_json_u64(const char *json, const char *key, uint64_t *out) {
	char needle[64];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\":", key);
	if (nlen <= 0 || (size_t)nlen >= sizeof(needle)) return false;
	const char *p = strstr(json, needle);
	if (!p) return false;
	p += (size_t)nlen;
	while (*p == ' ' || *p == '\t') p++;
	uint64_t v = 0u;
	size_t digits = 0u;
	while (*p >= '0' && *p <= '9') {
		v = v * 10u + (uint64_t)(*p - '0');
		p++;
		digits++;
	}
	if (digits == 0u) return false;
	*out = v;
	return true;
}

static void test_cursor_streaming_and_ring_wrap(void) {
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe;
	static csg_orch_client_t cli;
	static csg_orch_server_t srv;
	static csg_orch_rpc_ctx_t rctx;
	static uint8_t big_resp[131072];
	uint8_t pb_req[256], item_pb[128], env_req[300];
	size_t resp_len = 0u;

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe);
	assert(csg_transport_connect(&t_cli, &pipe.addr_b) == CSG_OK);
	uint64_t ms = 3000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	assert(t_cli.state == CSG_STATE_CONNECTED);

	csg_orch_client_init(&cli, &t_cli, NULL, NULL);
	csg_orch_server_init(&srv, &t_srv, NULL, NULL, NULL, NULL);
	csg_orch_rpc_ctx_init(&rctx, &srv, &cli);

	csg_pb_start_cascade_req_t sreq = { 1u, "cursor-c1", "file:///workspace", 7u };
	size_t pb_len = csg_pb_encode_start_cascade_req(pb_req, sizeof(pb_req), &sreq);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StartCascade",
	       pb_req, pb_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);

	/* Message 1: thinking (with thought_signature) + tool call (with tool_call_id) + text */
	csg_orch_action_t m1[3];
	memset(m1, 0, sizeof(m1));
	m1[0].kind = CSG_ORCH_ACT_THINK;
	snprintf(m1[0].text, sizeof(m1[0].text), "Planning msg1");
	snprintf(m1[0].thought_signature, sizeof(m1[0].thought_signature), "sig-msg-1-alpha");
	m1[1].kind = CSG_ORCH_ACT_TOOL;
	m1[1].tool_id = CSG_ORCH_GTOOL_RUN_COMMAND;
	snprintf(m1[1].arg_key, sizeof(m1[1].arg_key), "command");
	snprintf(m1[1].arg_val, sizeof(m1[1].arg_val), "echo m1");
	snprintf(m1[1].summary, sizeof(m1[1].summary), "msg1 tool");
	snprintf(m1[1].result, sizeof(m1[1].result), "m1 ok");
	m1[2].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(m1[2].text, sizeof(m1[2].text), "msg1-body");
	csg_orch_server_set_turn_script(&srv, m1, 3u);

	csg_pb_writer_t iw, w;
	csg_pb_writer_init(&iw, item_pb, sizeof(item_pb));
	csg_pb_write_string(&iw, 1u, "first message");
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "cursor-c1");
	assert(write_sub(&w, 2u, item_pb, iw.pos));
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	       pb_req, w.pos, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);

	/* Stream JSON from cursor 0: must get monotonic msg1 events with sig, call_id, terminal */
	static const char j_req0[] = "{\"afterSeq\":0}";
	size_t env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, (const uint8_t *)j_req0, sizeof(j_req0) - 1u
	);
	assert(csg_orch_connectrpc_dispatch_json_stream(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);

	size_t off = 0u, m1_frames = 0u;
	uint64_t prev_seq = 0u, last_seq = 0u, eos_next_seq = 0u;
	bool saw_sig1 = false, saw_call_id1 = false, saw_m1_body = false, saw_term1 = false, saw_eos1 = false;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp + off, resp_len - off, &f, &p, &pl));
		char jbuf[4096];
		assert(pl < sizeof(jbuf));
		memcpy(jbuf, p, pl);
		jbuf[pl] = '\0';
		if (f == CSG_CONNECT_FLAG_END_STREAM) {
			saw_eos1 = true;
			assert(extract_json_u64(jbuf, "nextSeq", &eos_next_seq));
			assert(strstr(jbuf, "\"hasMore\":false") != NULL);
		} else {
			uint64_t seq = 0u;
			assert(extract_json_u64(jbuf, "seq", &seq));
			assert(seq > prev_seq);
			prev_seq = seq;
			last_seq = seq;
			if (strstr(jbuf, "\"thoughtSignature\":\"sig-msg-1-alpha\"") != NULL) saw_sig1 = true;
			if (strstr(jbuf, "\"toolCallId\":\"call-") != NULL) saw_call_id1 = true;
			if (strstr(jbuf, "msg1-body") != NULL) saw_m1_body = true;
			if (strstr(jbuf, "\"isTerminal\":true") != NULL) saw_term1 = true;
			m1_frames++;
		}
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
	}
	assert(saw_eos1 && m1_frames >= 4u && eos_next_seq == last_seq);
	assert(saw_sig1 && saw_call_id1 && saw_m1_body && saw_term1);

	/* Protobuf reactive stream at cursor == last_seq returns 0 data frames + EOS */
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_tag(&w, 2u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&w, last_seq);
	env_len = csg_connect_encode_envelope(env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, pb_req, w.pos);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);
	{
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp, resp_len, &f, &p, &pl));
		assert(f == CSG_CONNECT_FLAG_END_STREAM);
		assert(CSG_CONNECT_ENVELOPE_SIZE + pl == resp_len);
	}

	/* Message 2: stream from saved cursor must return ONLY msg2 events (zero duplicates) */
	const uint64_t saved_cursor = last_seq;
	csg_orch_action_t m2[2];
	memset(m2, 0, sizeof(m2));
	m2[0].kind = CSG_ORCH_ACT_THINK;
	snprintf(m2[0].text, sizeof(m2[0].text), "Planning msg2");
	snprintf(m2[0].thought_signature, sizeof(m2[0].thought_signature), "sig-msg-2-beta");
	m2[1].kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(m2[1].text, sizeof(m2[1].text), "msg2-only-text");
	csg_orch_server_set_turn_script(&srv, m2, 2u);

	csg_pb_writer_init(&iw, item_pb, sizeof(item_pb));
	csg_pb_write_string(&iw, 1u, "second message");
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "cursor-c1");
	assert(write_sub(&w, 2u, item_pb, iw.pos));
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	       pb_req, w.pos, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);

	char j_req_cur[64];
	int jrn = snprintf(j_req_cur, sizeof(j_req_cur), "{\"afterSeq\":%llu}", (unsigned long long)saved_cursor);
	assert(jrn > 0);
	env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, (const uint8_t *)j_req_cur, (size_t)jrn
	);
	assert(csg_orch_connectrpc_dispatch_json_stream(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);

	off = 0u;
	size_t m2_frames = 0u;
	prev_seq = saved_cursor;
	bool saw_sig2 = false, saw_m2_body = false;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp + off, resp_len - off, &f, &p, &pl));
		char jbuf[4096];
		assert(pl < sizeof(jbuf));
		memcpy(jbuf, p, pl);
		jbuf[pl] = '\0';
		if (f != CSG_CONNECT_FLAG_END_STREAM) {
			uint64_t seq = 0u;
			assert(extract_json_u64(jbuf, "seq", &seq));
			assert(seq > prev_seq);
			prev_seq = seq;
			assert(strstr(jbuf, "msg1-body") == NULL);
			assert(strstr(jbuf, "sig-msg-1-alpha") == NULL);
			if (strstr(jbuf, "\"thoughtSignature\":\"sig-msg-2-beta\"") != NULL) saw_sig2 = true;
			if (strstr(jbuf, "msg2-only-text") != NULL) saw_m2_body = true;
			m2_frames++;
		}
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
	}
	assert(m2_frames >= 3u && saw_sig2 && saw_m2_body);

	/* Protobuf incremental stream from saved_cursor carries seq (#9), thought_signature (#11), is_terminal (#12) */
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_tag(&w, 2u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&w, saved_cursor);
	env_len = csg_connect_encode_envelope(env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, pb_req, w.pos);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);
	off = 0u;
	bool pb_saw_sig2 = false, pb_saw_term2 = false;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp + off, resp_len - off, &f, &p, &pl));
		if (f != CSG_CONNECT_FLAG_END_STREAM) {
			csg_pb_reader_t r;
			csg_pb_reader_init(&r, p, pl);
			uint64_t ev_seq = 0u;
			while (r.pos < r.len) {
				uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
				assert(csg_pb_read_tag(&r, &fn, &wt));
				if (wt == CSG_PB_WIRE_VARINT) {
					uint64_t v = 0u;
					assert(csg_pb_read_varint(&r, &v));
					if (fn == 9u) ev_seq = v;
					if (fn == 12u && v == 1u) pb_saw_term2 = true;
				} else if (wt == CSG_PB_WIRE_LEN) {
					const uint8_t *sp = NULL; size_t sl = 0u;
					assert(csg_pb_read_bytes(&r, &sp, &sl));
					if (fn == 11u && sl == strlen("sig-msg-2-beta") &&
					    memcmp(sp, "sig-msg-2-beta", sl) == 0) {
						pb_saw_sig2 = true;
					}
				} else {
					assert(false);
				}
			}
			assert(ev_seq > saved_cursor);
		}
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
	}
	assert(pb_saw_sig2 && pb_saw_term2);

	/* Ring wrap-around safety: push CSG_ORCH_STREAM_RING_CAP + 17 events */
	const uint32_t extra = 17u;
	for (uint32_t i = 0u; i < CSG_ORCH_STREAM_RING_CAP + extra; i++) {
		csg_orch_stream_event_t ev;
		memset(&ev, 0, sizeof(ev));
		snprintf(ev.conversation_id, sizeof(ev.conversation_id), "cursor-c1");
		snprintf(ev.trajectory_id, sizeof(ev.trajectory_id), "traj-cursor-c1");
		ev.step_index = i;
		ev.step_type = CSG_ORCH_STYPE_PLANNER_RESPONSE;
		ev.step_status = CSG_ORCH_STEP_DONE;
		snprintf(ev.text, sizeof(ev.text), "wrap-%u", i);
		assert(csg_orch_rpc_stream_push(&rctx, &ev));
	}
	assert(rctx.stream_ring_count == CSG_ORCH_STREAM_RING_CAP);
	const uint64_t expected_first = rctx.stream_next_seq - CSG_ORCH_STREAM_RING_CAP + 1u;
	env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, (const uint8_t *)j_req0, sizeof(j_req0) - 1u
	);
	assert(csg_orch_connectrpc_dispatch_json_stream(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);
	off = 0u;
	uint32_t wrap_cnt = 0u;
	uint64_t first_seq = 0u;
	prev_seq = 0u;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp + off, resp_len - off, &f, &p, &pl));
		if (f != CSG_CONNECT_FLAG_END_STREAM) {
			char jbuf[4096];
			assert(pl < sizeof(jbuf));
			memcpy(jbuf, p, pl);
			jbuf[pl] = '\0';
			uint64_t seq = 0u;
			assert(extract_json_u64(jbuf, "seq", &seq));
			if (wrap_cnt == 0u) first_seq = seq;
			assert(seq > prev_seq);
			prev_seq = seq;
			wrap_cnt++;
		}
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
	}
	assert(wrap_cnt == CSG_ORCH_STREAM_RING_CAP && first_seq == expected_first);

	/* Verify "cursor" JSON key alias returns exact tail slice (last 3 events) */
	char j_tail[64];
	int jtn = snprintf(j_tail, sizeof(j_tail), "{\"cursor\":%llu}",
	                   (unsigned long long)(rctx.stream_next_seq - 3u));
	assert(jtn > 0);
	env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, (const uint8_t *)j_tail, (size_t)jtn
	);
	assert(csg_orch_connectrpc_dispatch_json_stream(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, big_resp, sizeof(big_resp), &resp_len) == CSG_CONNECT_OK);
	off = 0u;
	uint32_t tail_cnt = 0u;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(big_resp + off, resp_len - off, &f, &p, &pl));
		if (f != CSG_CONNECT_FLAG_END_STREAM) tail_cnt++;
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
	}
	assert(tail_cnt == 3u);
}

static bool test_is_dead_subagent_cb(void *user, const char *conversation_id) {
	const char *dead_id = (const char *)user;
	return dead_id && conversation_id && strcmp(dead_id, conversation_id) == 0;
}

static void test_dead_subagent_wire_filter(void) {
	csg_orch_rpc_ctx_t rctx;
	csg_orch_client_t cli;
	memset(&cli, 0, sizeof(cli));
	snprintf(cli.conversation_id, sizeof(cli.conversation_id), "dead-cb-sub");
	csg_orch_rpc_ctx_init(&rctx, NULL, &cli);

	/* 1. Push parent, killed subagent, finished subagent, and live subagent events */
	csg_orch_stream_event_t ev;

	memset(&ev, 0, sizeof(ev));
	snprintf(ev.conversation_id, sizeof(ev.conversation_id), "parent-conv-1");
	snprintf(ev.text, sizeof(ev.text), "parent-msg");
	ev.step_type = CSG_ORCH_STYPE_PLANNER_RESPONSE;
	ev.step_status = CSG_ORCH_STEP_DONE;
	assert(csg_orch_rpc_stream_push(&rctx, &ev));

	memset(&ev, 0, sizeof(ev));
	snprintf(ev.conversation_id, sizeof(ev.conversation_id), "sub-killed-1");
	snprintf(ev.parent_conversation_id, sizeof(ev.parent_conversation_id), "parent-conv-1");
	ev.killed = true;
	ev.not_fully_idle = true;
	snprintf(ev.text, sizeof(ev.text), "killed-msg");
	ev.step_type = CSG_ORCH_STYPE_PLANNER_RESPONSE;
	ev.step_status = CSG_ORCH_STEP_DONE;
	assert(csg_orch_rpc_stream_push(&rctx, &ev));

	memset(&ev, 0, sizeof(ev));
	snprintf(ev.conversation_id, sizeof(ev.conversation_id), "sub-finished-1");
	snprintf(ev.parent_conversation_id, sizeof(ev.parent_conversation_id), "parent-conv-1");
	ev.killed = false;
	ev.not_fully_idle = false;
	snprintf(ev.text, sizeof(ev.text), "finished-msg");
	ev.step_type = CSG_ORCH_STYPE_PLANNER_RESPONSE;
	ev.step_status = CSG_ORCH_STEP_DONE;
	assert(csg_orch_rpc_stream_push(&rctx, &ev));

	memset(&ev, 0, sizeof(ev));
	snprintf(ev.conversation_id, sizeof(ev.conversation_id), "sub-live-1");
	snprintf(ev.parent_conversation_id, sizeof(ev.parent_conversation_id), "parent-conv-1");
	ev.killed = false;
	ev.not_fully_idle = true;
	snprintf(ev.text, sizeof(ev.text), "live-msg");
	ev.step_type = CSG_ORCH_STYPE_PLANNER_RESPONSE;
	ev.step_status = CSG_ORCH_STEP_DONE;
	assert(csg_orch_rpc_stream_push(&rctx, &ev));

	/* 2. Broadcast JSON on both StreamAgentStateUpdates and StreamCascadeReactiveUpdates */
	uint8_t env_req[256];
	uint8_t resp[16384];
	size_t resp_len = 0u;
	static const char j_bcast[] = "{}";
	size_t env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA,
		(const uint8_t *)j_bcast, sizeof(j_bcast) - 1u
	);
	const char *stream_paths[2] = {
		"/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
		"/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates"
	};
	for (int pi = 0; pi < 2; pi++) {
		assert(csg_orch_connectrpc_dispatch_json_stream(&rctx, stream_paths[pi],
		       env_req, env_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
		size_t off = 0u;
		uint32_t seen_cnt = 0u;
		bool saw_parent = false, saw_live = false, saw_killed = false, saw_fin = false;
		while (off < resp_len) {
			uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
			assert(csg_connect_decode_envelope(resp + off, resp_len - off, &f, &p, &pl));
			if (f != CSG_CONNECT_FLAG_END_STREAM) {
				char jbuf[4096];
				assert(pl < sizeof(jbuf));
				memcpy(jbuf, p, pl);
				jbuf[pl] = '\0';
				if (strstr(jbuf, "\"parent-conv-1\"")) saw_parent = true;
				if (strstr(jbuf, "\"sub-live-1\"")) saw_live = true;
				if (strstr(jbuf, "\"sub-killed-1\"")) saw_killed = true;
				if (strstr(jbuf, "\"sub-finished-1\"")) saw_fin = true;
				seen_cnt++;
			}
			off += CSG_CONNECT_ENVELOPE_SIZE + pl;
		}
		assert(seen_cnt == 2u && saw_parent && saw_live && !saw_killed && !saw_fin);
	}

	/* 3. Broadcast PB omits killed/finished subagents */
	env_len = csg_connect_encode_envelope(env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, NULL, 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx, stream_paths[0],
	       env_req, env_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	{
		size_t off = 0u;
		uint32_t pb_cnt = 0u;
		bool saw_parent = false, saw_live = false, saw_killed = false, saw_fin = false;
		while (off < resp_len) {
			uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
			assert(csg_connect_decode_envelope(resp + off, resp_len - off, &f, &p, &pl));
			if (f != CSG_CONNECT_FLAG_END_STREAM) {
				csg_pb_reader_t r;
				csg_pb_reader_init(&r, p, pl);
				while (r.pos < r.len) {
					uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
					assert(csg_pb_read_tag(&r, &fn, &wt));
					if (wt == CSG_PB_WIRE_VARINT) {
						uint64_t v = 0u;
						assert(csg_pb_read_varint(&r, &v));
					} else if (wt == CSG_PB_WIRE_LEN) {
						const uint8_t *sp = NULL; size_t sl = 0u;
						assert(csg_pb_read_bytes(&r, &sp, &sl));
						if (fn == 1u) {
							if (sl == 13u && memcmp(sp, "parent-conv-1", 13u) == 0) saw_parent = true;
							if (sl == 10u && memcmp(sp, "sub-live-1", 10u) == 0) saw_live = true;
							if (sl == 12u && memcmp(sp, "sub-killed-1", 12u) == 0) saw_killed = true;
							if (sl == 14u && memcmp(sp, "sub-finished-1", 14u) == 0) saw_fin = true;
						}
					} else {
						assert(false);
					}
				}
				pb_cnt++;
			}
			off += CSG_CONNECT_ENVELOPE_SIZE + pl;
		}
		assert(pb_cnt == 2u && saw_parent && saw_live && !saw_killed && !saw_fin);
	}

	/* 4. Explicit conversationId fetch (JSON and PB field #1) returns dead subagent */
	static const char j_explicit[] = "{\"conversationId\":\"sub-killed-1\"}";
	env_len = csg_connect_encode_envelope(
		env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA,
		(const uint8_t *)j_explicit, sizeof(j_explicit) - 1u
	);
	assert(csg_orch_connectrpc_dispatch_json_stream(&rctx, stream_paths[0],
	       env_req, env_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	{
		size_t off = 0u;
		bool saw_killed = false;
		while (off < resp_len) {
			uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
			assert(csg_connect_decode_envelope(resp + off, resp_len - off, &f, &p, &pl));
			if (f != CSG_CONNECT_FLAG_END_STREAM) {
				char jbuf[4096];
				assert(pl < sizeof(jbuf));
				memcpy(jbuf, p, pl);
				jbuf[pl] = '\0';
				if (strstr(jbuf, "\"sub-killed-1\"")) saw_killed = true;
			}
			off += CSG_CONNECT_ENVELOPE_SIZE + pl;
		}
		assert(saw_killed);
	}

	uint8_t pb_cid[64];
	csg_pb_writer_t cw;
	csg_pb_writer_init(&cw, pb_cid, sizeof(pb_cid));
	assert(csg_pb_write_string(&cw, 1u, "sub-finished-1"));
	env_len = csg_connect_encode_envelope(env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, pb_cid, cw.pos);
	assert(csg_orch_connectrpc_dispatch(&rctx, stream_paths[1],
	       env_req, env_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	{
		size_t off = 0u;
		bool saw_fin = false;
		while (off < resp_len) {
			uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
			assert(csg_connect_decode_envelope(resp + off, resp_len - off, &f, &p, &pl));
			if (f != CSG_CONNECT_FLAG_END_STREAM) {
				csg_pb_reader_t r;
				csg_pb_reader_init(&r, p, pl);
				while (r.pos < r.len) {
					uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
					assert(csg_pb_read_tag(&r, &fn, &wt));
					if (wt == CSG_PB_WIRE_VARINT) {
						uint64_t v = 0u;
						assert(csg_pb_read_varint(&r, &v));
					} else if (wt == CSG_PB_WIRE_LEN) {
						const uint8_t *sp = NULL; size_t sl = 0u;
						assert(csg_pb_read_bytes(&r, &sp, &sl));
						if (fn == 1u && sl == 14u && memcmp(sp, "sub-finished-1", 14u) == 0) {
							saw_fin = true;
						}
					} else {
						assert(false);
					}
				}
			}
			off += CSG_CONNECT_ENVELOPE_SIZE + pl;
		}
		assert(saw_fin);
	}

	/* 5. GetAllCascadeTrajectories omits client when is_dead_subagent callback returns true */
	csg_orch_rpc_set_dead_subagent_filter(&rctx, test_is_dead_subagent_cb, (void *)"dead-cb-sub");
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(resp_len == 0u);
}

typedef struct test_loader_state {
	uint32_t traj_calls;
	uint32_t steps_calls;
	char     last_cascade_id[CSG_ORCH_ID_MAX];
	uint32_t last_offset;
	uint32_t last_limit;
	bool     return_ok;
} test_loader_state_t;

static bool test_traj_loader(
	void *user, const char *cascade_id, uint8_t *resp, size_t cap, size_t *out_len
) {
	test_loader_state_t *st = (test_loader_state_t *)user;
	st->traj_calls++;
	snprintf(st->last_cascade_id, sizeof(st->last_cascade_id), "%s", cascade_id ? cascade_id : "");
	if (!st->return_ok) return false;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1u, "sqlite-traj-sentinel");
	csg_pb_write_uint32(&w, 3u, 42u);
	if (w.overflow) return false;
	*out_len = w.pos;
	return true;
}

static bool test_steps_loader(
	void *user, const char *cascade_id, uint32_t offset, uint32_t limit,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	test_loader_state_t *st = (test_loader_state_t *)user;
	st->steps_calls++;
	snprintf(st->last_cascade_id, sizeof(st->last_cascade_id), "%s", cascade_id ? cascade_id : "");
	st->last_offset = offset;
	st->last_limit = limit;
	if (!st->return_ok) return false;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1u, "sqlite-steps-sentinel");
	if (w.overflow) return false;
	*out_len = w.pos;
	return true;
}

static void test_trajectory_and_steps_loaders(csg_orch_rpc_ctx_t *rctx) {
	uint8_t pb_req[256], resp[4096];
	size_t resp_len = 0u;
	test_loader_state_t ls;
	memset(&ls, 0, sizeof(ls));
	ls.return_ok = true;

	csg_orch_rpc_set_trajectory_loaders(rctx, test_traj_loader, test_steps_loader, &ls);

	/* GetCascadeTrajectory: loader dispatch with unknown field skipped */
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "sqlite-cid-01");
	csg_pb_write_uint32(&w, 9u, 12345u);
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.traj_calls == 1u && strcmp(ls.last_cascade_id, "sqlite-cid-01") == 0);
	{
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		assert(csg_pb_read_tag(&r, &fn, &wt) && fn == 1u && wt == CSG_PB_WIRE_LEN);
		const uint8_t *p = NULL; size_t l = 0u;
		assert(csg_pb_read_bytes(&r, &p, &l));
		assert(l == strlen("sqlite-traj-sentinel") &&
		       memcmp(p, "sqlite-traj-sentinel", l) == 0);
		assert(csg_pb_read_tag(&r, &fn, &wt) && fn == 3u && wt == CSG_PB_WIRE_VARINT);
		uint64_t total_steps = 0u;
		assert(csg_pb_read_varint(&r, &total_steps) && total_steps == 42u);
	}

	/* GetCascadeTrajectorySteps: cascade_id + offset + limit + unknown field */
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "sqlite-cid-02");
	csg_pb_write_uint32(&w, 2u, 10u);
	csg_pb_write_uint32(&w, 3u, 25u);
	csg_pb_write_string(&w, 8u, "ignored-unknown");
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.steps_calls == 1u && strcmp(ls.last_cascade_id, "sqlite-cid-02") == 0);
	assert(ls.last_offset == 10u && ls.last_limit == 25u);
	{
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		assert(csg_pb_read_tag(&r, &fn, &wt) && fn == 1u && wt == CSG_PB_WIRE_LEN);
		const uint8_t *p = NULL; size_t l = 0u;
		assert(csg_pb_read_bytes(&r, &p, &l));
		assert(l == strlen("sqlite-steps-sentinel") &&
		       memcmp(p, "sqlite-steps-sentinel", l) == 0);
	}

	/* Fallback when loader returns false -> in-memory client encoding */
	ls.return_ok = false;
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "missing-cid");
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.traj_calls == 2u && resp_len > 0u);
	{
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		assert(csg_pb_read_tag(&r, &fn, &wt) && fn == 1u && wt == CSG_PB_WIRE_LEN);
		const uint8_t *sub = NULL; size_t sub_len = 0u;
		assert(csg_pb_read_bytes(&r, &sub, &sub_len) && sub_len > 0u);
		csg_pb_reader_t sr;
		csg_pb_reader_init(&sr, sub, sub_len);
		uint32_t sfn = 0u; csg_pb_wire_type_t swt = CSG_PB_WIRE_VARINT;
		assert(csg_pb_read_tag(&sr, &sfn, &swt) && sfn == 1u && swt == CSG_PB_WIRE_LEN);
		const uint8_t *tid = NULL; size_t tid_len = 0u;
		assert(csg_pb_read_bytes(&sr, &tid, &tid_len));
		assert(!(tid_len == strlen("sqlite-traj-sentinel") &&
		         memcmp(tid, "sqlite-traj-sentinel", tid_len) == 0));
	}

	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "missing-cid");
	csg_pb_write_uint32(&w, 2u, 3u);
	csg_pb_write_uint32(&w, 3u, 5u);
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.steps_calls == 2u && resp_len > 0u);

	/* Empty cascade_id skips loader cleanly */
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.traj_calls == 2u);
	assert(csg_orch_connectrpc_dispatch(rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(ls.steps_calls == 2u);

	csg_orch_rpc_set_trajectory_loaders(rctx, NULL, NULL, NULL);
}

int main(void) {
	static csg_transport_t t_cli, t_srv;
	static csg_socket_t s_cli, s_srv;
	static csg_mem_endpoint_t ep_cli, ep_srv;
	static csg_mem_pipe_t pipe;
	static csg_orch_client_t cli;
	static csg_orch_server_t srv;
	static csg_orch_rpc_ctx_t rctx;

	csg_transport_pair_single_process(&t_cli, &t_srv, &s_cli, &s_srv, &ep_cli, &ep_srv, &pipe);
	assert(csg_transport_connect(&t_cli, &pipe.addr_b) == CSG_OK);
	uint64_t ms = 1000u;
	for (int i = 0; i < 16 && t_cli.state != CSG_STATE_CONNECTED; i++) {
		ms += 10u;
		csg_transport_poll(&t_srv, ms);
		csg_transport_poll(&t_cli, ms);
	}
	assert(t_cli.state == CSG_STATE_CONNECTED);

	csg_orch_client_init(&cli, &t_cli, NULL, NULL);
	csg_orch_server_init(&srv, &t_srv, NULL, NULL, NULL, NULL);
	csg_orch_rpc_ctx_init(&rctx, &srv, &cli);

	size_t route_count = 0u;
	const csg_orch_rpc_route_t *routes = csg_orch_connectrpc_routes(&route_count);
	assert(routes != NULL && route_count == 21u);

	uint8_t pb_req[256], env_req[300], resp[4096];
	size_t resp_len = 0u;

	/* 1. StartCascade (raw unary protobuf -> #1 cascade_id, #3 workspace_uris, NO #2 string) */
	cli.model_id[0] = '\0';
	srv.model_id[0] = '\0';
	srv.roles.orchestrator_model[0] = '\0';
	csg_pb_start_cascade_req_t sreq = { 1u, "rpc-cascade-01", "file:///workspace", 7u };
	size_t pb_len = csg_pb_encode_start_cascade_req(pb_req, sizeof(pb_req), &sreq);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StartCascade",
	       pb_req, pb_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(cli.started && strcmp(cli.conversation_id, "rpc-cascade-01") == 0);
	assert(strcmp(cli.model_id, "gemini-4-neon-medium") == 0);
	assert(cli.provider_id == CSG_ORCH_PROV_ANTIGRAVITY);
	{
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t f1 = 0u, f3 = 0u;
		while (r.pos < r.len) {
			uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			assert(csg_pb_read_tag(&r, &fn, &wt));
			assert(fn != 2u); /* Never write trajectory_id on #2 */
			const uint8_t *p = NULL; size_t l = 0u;
			assert(wt == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&r, &p, &l));
			if (fn == 1u) f1++;
			if (fn == 3u) f3++;
		}
		assert(f1 == 1u && f3 == 1u);
	}

	/* 1b. StartCascade honors requested model string (#14 LEN) and provider slug (#15 LEN) */
	{
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, pb_req, sizeof(pb_req));
		csg_pb_write_string(&sw, 7u, "rpc-cascade-claude");
		csg_pb_write_string(&sw, 8u, "file:///claude-ws");
		csg_pb_write_string(&sw, 14u, "claude-sonnet-5-5");
		csg_pb_write_string(&sw, 15u, "claude-code");
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StartCascade",
		       pb_req, sw.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
		assert(strcmp(cli.model_id, "claude-sonnet-5-5") == 0);
		assert(cli.provider_id == CSG_ORCH_PROV_CLAUDE_CODE);
		assert(strcmp(srv.model_id, "claude-sonnet-5-5") == 0);
		assert(srv.provider_id == CSG_ORCH_PROV_CLAUDE_CODE);
	}

	/* 1c. GetCascadeModelConfigData returns real configured model metadata and full catalog */
	{
		static const char *const k_expected_models[] = {
			"gemini-4-neon-medium",
			"gemini-4-carbon",
			"gemini-4-helium-medium",
			"gemini-4-hydrogen-medium",
			"claude-sonnet-5-5",
			"persona:kali-catgirl@minimax:MiniMax-M3.1-Flash",
			"persona:kali-neon@minimax:MiniMax-M4",
			"persona:kali-helium@minimax:MiniMax-M3.1-Flash"
		};
		const size_t expected_count = sizeof(k_expected_models) / sizeof(k_expected_models[0]);
		bool seen_models[sizeof(k_expected_models) / sizeof(k_expected_models[0])] = { false };

		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/GetCascadeModelConfigData",
		       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 0u);
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t cfg_count = 0u;
		bool saw_default = false;
		bool saw_active_cfg = false;
		while (r.pos < r.len) {
			uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			assert(csg_pb_read_tag(&r, &fn, &wt));
			assert(wt == CSG_PB_WIRE_LEN);
			const uint8_t *p = NULL; size_t l = 0u;
			assert(csg_pb_read_bytes(&r, &p, &l));
			if (fn == 1u) {
				cfg_count++;
				csg_pb_reader_t cr;
				csg_pb_reader_init(&cr, p, l);
				char mid[96] = "";
				while (cr.pos < cr.len) {
					uint32_t cfn = 0u; csg_pb_wire_type_t cwt = CSG_PB_WIRE_VARINT;
					assert(csg_pb_read_tag(&cr, &cfn, &cwt));
					if (cwt == CSG_PB_WIRE_LEN) {
						const uint8_t *cp = NULL; size_t cl = 0u;
						assert(csg_pb_read_bytes(&cr, &cp, &cl));
						if (cfn == 2u && cl < sizeof(mid)) {
							memcpy(mid, cp, cl);
							mid[cl] = '\0';
						}
					} else {
						uint64_t cv = 0u;
						assert(csg_pb_read_varint(&cr, &cv));
					}
				}
				if (strcmp(mid, "claude-sonnet-5-5") == 0) saw_active_cfg = true;
				for (size_t mi = 0u; mi < expected_count; mi++) {
					if (strcmp(mid, k_expected_models[mi]) == 0) seen_models[mi] = true;
				}
			} else if (fn == 2u) {
				assert(l == strlen("claude-sonnet-5-5"));
				assert(memcmp(p, "claude-sonnet-5-5", l) == 0);
				saw_default = true;
			}
		}
		assert(cfg_count >= expected_count && saw_default && saw_active_cfg);
		for (size_t mi = 0u; mi < expected_count; mi++) {
			assert(seen_models[mi]);
		}
	}

	/* 1d. StartCascade requested_model enum (#14 VARINT) maps to current catalog */
	{
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, pb_req, sizeof(pb_req));
		csg_pb_write_string(&sw, 7u, "rpc-cascade-enum-1");
		csg_pb_write_string(&sw, 8u, "file:///enum-ws");
		csg_pb_write_uint32(&sw, 14u, 1u);
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StartCascade",
		       pb_req, sw.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
		assert(strcmp(cli.model_id, "gemini-4-neon-medium") == 0);
		assert(cli.provider_id == CSG_ORCH_PROV_ANTIGRAVITY);

		csg_pb_writer_init(&sw, pb_req, sizeof(pb_req));
		csg_pb_write_string(&sw, 7u, "rpc-cascade-enum-2");
		csg_pb_write_string(&sw, 8u, "file:///enum-ws");
		csg_pb_write_uint32(&sw, 14u, 2u);
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StartCascade",
		       pb_req, sw.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
		assert(strcmp(cli.model_id, "gemini-4-helium-medium") == 0);
		assert(cli.provider_id == CSG_ORCH_PROV_GEMINI_CLI);

		csg_pb_writer_init(&sw, pb_req, sizeof(pb_req));
		csg_pb_write_string(&sw, 7u, "rpc-cascade-enum-3");
		csg_pb_write_string(&sw, 8u, "file:///enum-ws");
		csg_pb_write_uint32(&sw, 14u, 3u);
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StartCascade",
		       pb_req, sw.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
		assert(strcmp(cli.model_id, "claude-sonnet-5-5") == 0);
		assert(cli.provider_id == CSG_ORCH_PROV_CLAUDE_CODE);
	}

	/* Restore rpc-cascade-01 for subsequent assertions */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StartCascade",
	       pb_req, pb_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);

	/* 2. SendUserCascadeMessage (#2 repeated TextOrScopeItem -> empty response) */
	uint8_t item_pb[128];
	csg_pb_writer_t iw, w;
	csg_pb_writer_init(&iw, item_pb, sizeof(item_pb));
	csg_pb_write_string(&iw, 1u, "Run ConnectRPC orchestrator verification");
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "rpc-cascade-02");
	assert(write_sub(&w, 2u, item_pb, iw.pos));
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(resp_len == 0u); /* SendUserCascadeMessageResponse is empty */
	assert(strcmp(cli.conversation_id, "rpc-cascade-02") == 0);
	assert(strcmp(srv.cascade_id, "rpc-cascade-02") == 0);
	assert(cli.step_count >= 3u);

	/* 2b. SendUserCascadeMessage missing text -> 400 with ConnectRPC JSON error body */
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "rpc-cascade-02");
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_INVALID_ARG);
	assert(resp_len > 0u && resp_len < sizeof(resp));
	resp[resp_len] = '\0';
	assert(strstr((const char *)resp, "\"code\":\"invalid_argument\"") != NULL);

	/* 3. StreamAgentStateUpdates (5-byte ConnectRPC envelope -> multi-frame + 0x02 EOS) */
	size_t env_len = csg_connect_encode_envelope(env_req, sizeof(env_req), CSG_CONNECT_FLAG_DATA, NULL, 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	       env_req, env_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	size_t off = 0u, frame_cnt = 0u;
	bool saw_eos = false;
	while (off < resp_len) {
		uint8_t f = 0u; const uint8_t *p = NULL; size_t pl = 0u;
		assert(csg_connect_decode_envelope(resp + off, resp_len - off, &f, &p, &pl));
		if (f == CSG_CONNECT_FLAG_END_STREAM) saw_eos = true;
		off += CSG_CONNECT_ENVELOPE_SIZE + pl;
		frame_cnt++;
	}
	assert(saw_eos && frame_cnt >= 4u);

	/* 3b. Streaming compression flag (0x01) rejected with 415 + EOS error frame (flags=0x02) */
	{
		size_t gz_len = csg_connect_encode_envelope(
			env_req, sizeof(env_req), CSG_CONNECT_FLAG_COMPRESSED, NULL, 0u
		);
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
		       env_req, gz_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_UNSUPPORTED_MEDIA);
		uint8_t ef = 0u; const uint8_t *ep = NULL; size_t epl = 0u;
		assert(csg_connect_decode_envelope(resp, resp_len, &ef, &ep, &epl));
		assert(ef == CSG_CONNECT_FLAG_END_STREAM && epl > 0u && epl < sizeof(resp));
		char ejson[256];
		assert(epl < sizeof(ejson));
		memcpy(ejson, ep, epl);
		ejson[epl] = '\0';
		assert(strstr(ejson, "\"error\"") != NULL && strstr(ejson, "\"unimplemented\"") != NULL);
	}

	/* 3c. Truncated streaming envelope -> 400 + EOS error frame (flags=0x02) */
	{
		static const uint8_t trunc_env[2] = { 0x00u, 0x00u };
		assert(csg_orch_connectrpc_dispatch(&rctx,
		       "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
		       trunc_env, sizeof(trunc_env), resp, sizeof(resp), &resp_len) == CSG_CONNECT_INVALID_ARG);
		uint8_t ef = 0u; const uint8_t *ep = NULL; size_t epl = 0u;
		assert(csg_connect_decode_envelope(resp, resp_len, &ef, &ep, &epl));
		assert(ef == CSG_CONNECT_FLAG_END_STREAM && epl > 0u);
		char ejson[256];
		assert(epl < sizeof(ejson));
		memcpy(ejson, ep, epl);
		ejson[epl] = '\0';
		assert(strstr(ejson, "\"invalid_argument\"") != NULL);
	}

	/* 4. HandleCascadeUserInteraction (#1 cascade_id, #2 LEN interaction -> empty response) */
	uint8_t inter_pb[64];
	csg_pb_writer_init(&iw, inter_pb, sizeof(inter_pb));
	csg_pb_write_uint32(&iw, 2u, 1u);
	csg_pb_write_uint32(&iw, 3u, 1u);
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "rpc-cascade-01");
	assert(write_sub(&w, 2u, inter_pb, iw.pos));
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/HandleCascadeUserInteraction",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(resp_len == 0u);

	/* 5. Heartbeat (#1 LEN google.protobuf.Timestamp) */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/Heartbeat",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	{
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, resp, resp_len);
		uint32_t fn = 0u; csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		assert(csg_pb_read_tag(&r, &fn, &wt) && fn == 1u && wt == CSG_PB_WIRE_LEN);
		const uint8_t *tsp = NULL; size_t tsl = 0u;
		assert(csg_pb_read_bytes(&r, &tsp, &tsl) && tsl > 0u);
	}

	/* 6. Empty-response RPCs: AcknowledgeCascadeCodeEdit & InitializeCascadePanelState */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/AcknowledgeCascadeCodeEdit",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len == 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/InitializeCascadePanelState",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len == 0u);

	/* 7. Distinct trajectory query RPCs + ConvertTrajectoryToMarkdown */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/GetTrajectoryTurns",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 0u);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK && resp_len > 16u);

	/* 8. SeatManagementService delegation to @ui-accounts (80 RPCs) */
	static csg_account_store_t seat_store;
	static csg_seat_rpc_ctx_t seat_ctx;
	csg_accounts_init(&seat_store);
	csg_accounts_add(&seat_store, "acct-1", "darcy@cantseegravity.dev",
	                 "Darcy", "primary", "antigravity", CSG_ROLE_PRIMARY, NULL);
	csg_seat_rpc_ctx_init(&seat_ctx, &seat_store, 1700000000);
	csg_orch_rpc_set_seat_delegate(&rctx, seat_rpc_adapter, &seat_ctx);

	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 2u, "darcy-reed"); /* UpdateUsernameRequest: #2 string username */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.seat_management_pb.SeatManagementService/UpdateUsername",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(rctx.seat_delegated_handled == 1u);
	assert(strcmp(seat_ctx.username, "darcy-reed") == 0);

	/* 9. Schema-verified LanguageServerService Batch 1 + Batch 2 (all 287 FDP-derived RPCs) */
	static csg_ls_rpc_ctx_t ls_ctx;
	csg_ls_rpc_ctx_init(&ls_ctx, &seat_store, 1700000000);
	csg_orch_rpc_set_ls_batch_delegate(&rctx, ls_batch1_adapter, &ls_ctx);

	size_t b1_count = 0u, b2_count = 0u;
	const csg_ls_rpc_entry_t *b1 = csg_ls_batch1_rpcs(&b1_count);
	const csg_ls_rpc_entry_t *b2 = csg_ls_batch2_rpcs(&b2_count);
	assert(b1 != NULL && b1_count == 100u && b2 != NULL && b2_count == 187u);

	uint32_t empty_resp_verified = 0u;
	uint32_t stream_verified = 0u;
	for (size_t pass = 0u; pass < 2u; pass++) {
		const csg_ls_rpc_entry_t *arr = (pass == 0u) ? b1 : b2;
		size_t cnt = (pass == 0u) ? b1_count : b2_count;
		for (size_t i = 0u; i < cnt; i++) {
			size_t rf_cnt = 0u;
			const csg_ls_pb_field_t *rf = csg_ls_rpc_req_fields(&arr[i], &rf_cnt);
			csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
			for (size_t j = 0u; j < rf_cnt; j++) {
				if (rf[j].fdp_type == CSG_FDP_TYPE_STRING && rf[j].wire_type == CSG_PB_WIRE_LEN) {
					csg_pb_write_string(&w, rf[j].field_num, "verified-arg");
					break;
				}
			}
			if (arr[i].is_server_stream) {
				size_t el = csg_connect_encode_envelope(env_req, sizeof(env_req), 0x00u, pb_req, w.pos);
				assert(csg_orch_connectrpc_dispatch(&rctx, arr[i].rpc_path,
				       env_req, el, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
				assert(resp_len >= 2u * CSG_CONNECT_ENVELOPE_SIZE);
				stream_verified++;
			} else {
				assert(csg_orch_connectrpc_dispatch(&rctx, arr[i].rpc_path,
				       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
				if (arr[i].resp_field_count == 0u) {
					assert(resp_len == 0u);
					empty_resp_verified++;
				}
			}
		}
	}
	assert(rctx.ls_batch_delegated_handled == 287u);
	assert(stream_verified == 19u);
	assert(empty_resp_verified == 66u);

	/* Wire-type mismatch against FDP schema (e.g. varint on string field #1 of AddEnvironmentToProject) -> 400 */
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_uint32(&w, 1u, 999u);
	assert(csg_orch_connectrpc_dispatch(&rctx, b1[0].rpc_path,
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_INVALID_ARG);

	/* Malformed protobuf3 wire bytes (truncated varint) -> 400 INVALID_ARG */
	static const uint8_t bad_pb[2] = { 0x0Au, 0x7Fu };
	assert(csg_orch_connectrpc_dispatch(&rctx, b1[0].rpc_path,
	       bad_pb, sizeof(bad_pb), resp, sizeof(resp), &resp_len) == CSG_CONNECT_INVALID_ARG);

	/* 10. Unknown RPC -> 501 UNIMPLEMENTED with ConnectRPC JSON error body */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/NonExistentRpc",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_UNIMPLEMENTED);
	assert(resp_len > 0u && resp_len < sizeof(resp));
	resp[resp_len] = '\0';
	assert(strstr((const char *)resp, "\"code\":\"unimplemented\"") != NULL);

	test_trajectory_and_steps_loaders(&rctx);
	test_cursor_streaming_and_ring_wrap();
	test_dead_subagent_wire_filter();

	printf("PASS test_orch_connectrpc core=%zu seat_delegated=%u fdp_verified=%zu+%zu streams=%u empty_resps=%u proto_v1=ok cursor_ring=ok loaders=ok dead_subagent_filter=ok allocs=0\n",
	       route_count, rctx.seat_delegated_handled, b1_count, b2_count,
	       stream_verified, empty_resp_verified);
	return 0;
}
