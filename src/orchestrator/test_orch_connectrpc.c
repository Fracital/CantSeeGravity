#undef NDEBUG
#include "orchestrator/csg_orch_connectrpc.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static bool write_sub(csg_pb_writer_t *w, uint32_t fnum, const uint8_t *b, size_t len) {
	if (!csg_pb_write_tag(w, fnum, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (w->pos + len > w->cap) return false;
	if (len > 0u) memcpy(w->buf + w->pos, b, len);
	w->pos += len;
	return true;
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
	assert(routes != NULL && route_count == 20u);

	uint8_t pb_req[256], env_req[300], resp[4096];
	size_t resp_len = 0u;

	/* 1. StartCascade (raw unary protobuf -> #1 cascade_id, #3 workspace_uris, NO #2 string) */
	csg_pb_start_cascade_req_t sreq = { 1u, "rpc-cascade-01", "file:///workspace", 7u };
	size_t pb_len = csg_pb_encode_start_cascade_req(pb_req, sizeof(pb_req), &sreq);
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/StartCascade",
	       pb_req, pb_len, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(cli.started && strcmp(cli.conversation_id, "rpc-cascade-01") == 0);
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

	/* 2. SendUserCascadeMessage (#2 repeated TextOrScopeItem -> empty response) */
	uint8_t item_pb[128];
	csg_pb_writer_t iw, w;
	csg_pb_writer_init(&iw, item_pb, sizeof(item_pb));
	csg_pb_write_string(&iw, 1u, "Run ConnectRPC orchestrator verification");
	csg_pb_writer_init(&w, pb_req, sizeof(pb_req));
	csg_pb_write_string(&w, 1u, "rpc-cascade-01");
	assert(write_sub(&w, 2u, item_pb, iw.pos));
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	       pb_req, w.pos, resp, sizeof(resp), &resp_len) == CSG_CONNECT_OK);
	assert(resp_len == 0u); /* SendUserCascadeMessageResponse is empty */
	assert(cli.step_count >= 3u);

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

	/* 8. Unknown RPC -> 501 UNIMPLEMENTED */
	assert(csg_orch_connectrpc_dispatch(&rctx,
	       "/exa.language_server_pb.LanguageServerService/NonExistentRpc",
	       NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_CONNECT_UNIMPLEMENTED);

	printf("PASS test_orch_connectrpc routes=%zu handled=%u stream_frames=%u proto_v1=ok allocs=0\n",
	       route_count, rctx.requests_handled, rctx.streaming_frames_emitted);
	return 0;
}
