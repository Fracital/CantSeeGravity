#include "orchestrator/csg_orch_connectrpc.h"

#include <stdio.h>
#include <string.h>

static void pb_copy_str(char *dst, size_t dst_cap, const uint8_t *src, size_t len) {
	if (!dst || dst_cap == 0u) return;
	size_t n = len;
	if (n >= dst_cap) n = dst_cap - 1u;
	if (n > 0u && src) memcpy(dst, src, n);
	dst[n] = '\0';
}

static bool pb_skip_field(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
	uint64_t dummy = 0u;
	const uint8_t *ptr = NULL;
	size_t len = 0u;
	switch (wt) {
	case CSG_PB_WIRE_VARINT: return csg_pb_read_varint(r, &dummy);
	case CSG_PB_WIRE_I64:
		if (r->pos + 8u > r->len) return false;
		r->pos += 8u;
		return true;
	case CSG_PB_WIRE_LEN: return csg_pb_read_bytes(r, &ptr, &len);
	case CSG_PB_WIRE_I32:
		if (r->pos + 4u > r->len) return false;
		r->pos += 4u;
		return true;
	default: return false;
	}
}

static bool pb_write_submsg(csg_pb_writer_t *w, uint32_t field_num, const uint8_t *sub, size_t len) {
	if (!csg_pb_write_tag(w, field_num, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (w->pos + len > w->cap) {
		w->overflow = true;
		return false;
	}
	if (len > 0u && sub) memcpy(w->buf + w->pos, sub, len);
	w->pos += len;
	return true;
}

static void pump_pair(csg_orch_rpc_ctx_t *ctx, int ticks) {
	for (int i = 0; i < ticks; i++) {
		ctx->now_ms += 10u;
		if (ctx->server) csg_orch_server_step(ctx->server, ctx->now_ms);
		if (ctx->client) csg_orch_client_poll(ctx->client, ctx->now_ms);
	}
}

/* ConnectRPC unary response: raw protobuf3 bytes (no 5-byte envelope) */
static csg_connect_status_t write_unary_raw(
	const uint8_t *pb,
	size_t pb_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (pb_len > resp_cap) return CSG_CONNECT_INVALID_ARG;
	if (pb_len > 0u && pb) memcpy(resp_buf, pb, pb_len);
	if (resp_len_out) *resp_len_out = pb_len;
	return CSG_CONNECT_OK;
}

static bool append_stream_frame(
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *pos,
	uint8_t flags,
	const uint8_t *pb,
	size_t pb_len
) {
	if (*pos >= resp_cap) return false;
	size_t n = csg_connect_encode_envelope(resp_buf + *pos, resp_cap - *pos, flags, pb, pb_len);
	if (n == 0u) return false;
	*pos += n;
	return true;
}

/* --- 1. StartCascade --- */
static csg_connect_status_t rpc_start_cascade(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	char cascade_id[CSG_ORCH_ID_MAX] = "cascade-rpc-001";
	char workspace_uri[CSG_ORCH_PATH_MAX] = "file:///workspace";

	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
		if (fnum == 7u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
			pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
		} else if (fnum == 8u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
			pb_copy_str(workspace_uri, sizeof(workspace_uri), p, l);
		} else if (!pb_skip_field(&r, wt)) {
			return CSG_CONNECT_INVALID_ARG;
		}
	}

	if (ctx->client) {
		csg_orch_client_start_cascade(
			ctx->client, cascade_id, workspace_uri,
			CSG_ORCH_PROV_ANTIGRAVITY, "gemini-2.5-pro", CSG_ORCH_PERM_AUTO
		);
		pump_pair(ctx, 8);
	}

	/* StartCascadeResponse: #1 string cascade_id, #3 repeated string workspace_uris */
	uint8_t pb[256];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	csg_pb_write_string(&w, 1u, ctx->server ? ctx->server->cascade_id : cascade_id);
	csg_pb_write_string(&w, 3u, ctx->server ? ctx->server->workspace_uri : workspace_uri);
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 2. SendUserCascadeMessage --- */
static csg_connect_status_t rpc_send_user_message(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	char cascade_id[CSG_ORCH_ID_MAX] = "";
	char text[CSG_ORCH_TEXT_MAX] = "";

	/* #1 string cascade_id, #2 repeated message(TextOrScopeItem { #1 string text }) items */
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
		if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
			pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
		} else if (fnum == 2u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *item_p = NULL; size_t item_l = 0u;
			if (!csg_pb_read_bytes(&r, &item_p, &item_l)) return CSG_CONNECT_INVALID_ARG;
			csg_pb_reader_t ir;
			csg_pb_reader_init(&ir, item_p, item_l);
			while (ir.pos < ir.len) {
				uint32_t ifnum = 0u;
				csg_pb_wire_type_t iwt = CSG_PB_WIRE_VARINT;
				if (!csg_pb_read_tag(&ir, &ifnum, &iwt)) return CSG_CONNECT_INVALID_ARG;
				if (ifnum == 1u && iwt == CSG_PB_WIRE_LEN) {
					const uint8_t *tp = NULL; size_t tl = 0u;
					if (!csg_pb_read_bytes(&ir, &tp, &tl)) return CSG_CONNECT_INVALID_ARG;
					pb_copy_str(text, sizeof(text), tp, tl);
				} else if (!pb_skip_field(&ir, iwt)) {
					return CSG_CONNECT_INVALID_ARG;
				}
			}
		} else if (!pb_skip_field(&r, wt)) {
			return CSG_CONNECT_INVALID_ARG;
		}
	}
	if (text[0] == '\0') return CSG_CONNECT_INVALID_ARG;
	(void)cascade_id;

	if (ctx->client) {
		csg_orch_client_send_message(ctx->client, text);
		pump_pair(ctx, 24);
	}

	/* SendUserCascadeMessageResponse is empty (0 fields) */
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 3 & 4. StreamAgentStateUpdates / StreamCascadeReactiveUpdates --- */
static csg_connect_status_t rpc_stream_agent_state_updates(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req;
	(void)req_len;
	size_t pos = 0u;
	const csg_orch_client_t *c = ctx->client;
	uint32_t nsteps = c ? c->step_count : 0u;

	for (uint32_t i = 0u; i < nsteps; i++) {
		uint8_t pb[512];
		csg_pb_writer_t w;
		csg_pb_writer_init(&w, pb, sizeof(pb));
		csg_pb_write_string(&w, 1u, c->conversation_id);
		csg_pb_write_string(&w, 2u, c->trajectory_id);
		csg_pb_write_uint32(&w, 3u, (uint32_t)c->status);
		csg_pb_write_uint32(&w, 4u, c->steps[i].step_index);
		csg_pb_write_uint32(&w, 5u, (uint32_t)c->steps[i].step_type);
		csg_pb_write_uint32(&w, 6u, (uint32_t)c->steps[i].step_status);
		csg_pb_write_string(&w, 7u, c->steps[i].tool_name);
		csg_pb_write_string(&w, 8u, c->steps[i].text);
		if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_DATA, pb, w.pos)) {
			break;
		}
		ctx->streaming_frames_emitted++;
	}

	static const uint8_t eos[2] = { '{', '}' };
	if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_END_STREAM, eos, sizeof(eos))) {
		return CSG_CONNECT_INVALID_ARG;
	}
	if (out_len) *out_len = pos;
	return CSG_CONNECT_OK;
}

/* --- 5. HandleCascadeUserInteraction --- */
static csg_connect_status_t rpc_handle_user_interaction(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	char cascade_id[CSG_ORCH_ID_MAX] = "";
	uint32_t step_index = 0u;
	bool approved = true;

	/* #1 string cascade_id, #2 message(CascadeUserInteraction) interaction */
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
		if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
			pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
		} else if (fnum == 2u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *ip = NULL; size_t il = 0u;
			if (!csg_pb_read_bytes(&r, &ip, &il)) return CSG_CONNECT_INVALID_ARG;
			csg_pb_reader_t ir;
			csg_pb_reader_init(&ir, ip, il);
			while (ir.pos < ir.len) {
				uint32_t ifnum = 0u;
				csg_pb_wire_type_t iwt = CSG_PB_WIRE_VARINT;
				if (!csg_pb_read_tag(&ir, &ifnum, &iwt)) return CSG_CONNECT_INVALID_ARG;
				if (ifnum == 2u && iwt == CSG_PB_WIRE_VARINT) {
					uint64_t v = 0u;
					if (!csg_pb_read_varint(&ir, &v)) return CSG_CONNECT_INVALID_ARG;
					step_index = (uint32_t)v;
				} else if (ifnum == 3u && iwt == CSG_PB_WIRE_VARINT) {
					uint64_t v = 0u;
					if (!csg_pb_read_varint(&ir, &v)) return CSG_CONNECT_INVALID_ARG;
					approved = (v != 0u);
				} else if (!pb_skip_field(&ir, iwt)) {
					return CSG_CONNECT_INVALID_ARG;
				}
			}
		} else if (!pb_skip_field(&r, wt)) {
			return CSG_CONNECT_INVALID_ARG;
		}
	}

	if (ctx->client) {
		csg_orch_client_respond_interaction(ctx->client, cascade_id, step_index, approved, "connectrpc");
		pump_pair(ctx, 16);
	}
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 6. CancelCascadeInvocation --- */
static csg_connect_status_t rpc_cancel_invocation(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	if (ctx->client) {
		csg_orch_client_cancel(ctx->client, false);
		pump_pair(ctx, 12);
	}
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 7. ForceStopCascadeTree --- */
static csg_connect_status_t rpc_force_stop_tree(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	if (ctx->client) {
		csg_orch_client_cancel(ctx->client, true);
		pump_pair(ctx, 12);
	}
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 8. CancelCascadeSteps --- */
static csg_connect_status_t rpc_cancel_steps(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	if (ctx->client) {
		csg_orch_client_cancel(ctx->client, false);
		pump_pair(ctx, 8);
	}
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 9. RevertToCascadeStep --- */
static csg_connect_status_t rpc_revert_step(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	uint32_t step_index = 0u;
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
		if (fnum == 2u && wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) return CSG_CONNECT_INVALID_ARG;
			step_index = (uint32_t)v;
		} else if (!pb_skip_field(&r, wt)) {
			return CSG_CONNECT_INVALID_ARG;
		}
	}
	if (ctx->client) {
		csg_orch_client_revert_step(ctx->client, step_index);
		pump_pair(ctx, 8);
	}
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 10. DeleteCascadeTrajectory --- */
static csg_connect_status_t rpc_delete_trajectory(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	if (ctx->client) {
		ctx->client->step_count = 0u;
		ctx->client->diff_count = 0u;
		ctx->client->subagent_count = 0u;
	}
	ctx->trajectories_deleted++;
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 11. AcknowledgeCascadeCodeEdit (empty response) --- */
static csg_connect_status_t rpc_ack_code_edit(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	ctx->code_edits_acked++;
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 12. GetAllCascadeTrajectories (#1 repeated TrajectorySummariesEntry) --- */
static csg_connect_status_t rpc_get_all_trajectories(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[512];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	if (c && c->conversation_id[0] != '\0') {
		uint8_t sum_pb[192];
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, sum_pb, sizeof(sum_pb));
		csg_pb_write_string(&sw, 1u, c->conversation_id);
		csg_pb_write_uint32(&sw, 2u, c->step_count);
		csg_pb_write_uint32(&sw, 3u, (uint32_t)c->status);

		uint8_t entry_pb[256];
		csg_pb_writer_t ew;
		csg_pb_writer_init(&ew, entry_pb, sizeof(entry_pb));
		csg_pb_write_string(&ew, 1u, c->conversation_id);
		pb_write_submsg(&ew, 2u, sum_pb, sw.pos);

		pb_write_submsg(&w, 1u, entry_pb, ew.pos);
	}
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 13. GetCascadeTrajectory (#1 message(Trajectory), #2 enum status, #3 uint32 num_total_steps) --- */
static csg_connect_status_t rpc_get_cascade_trajectory(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[512];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	if (c) {
		uint8_t traj_pb[256];
		csg_pb_writer_t tw;
		csg_pb_writer_init(&tw, traj_pb, sizeof(traj_pb));
		csg_pb_write_string(&tw, 1u, c->trajectory_id);
		csg_pb_write_string(&tw, 2u, c->conversation_id);
		pb_write_submsg(&w, 1u, traj_pb, tw.pos);
		csg_pb_write_uint32(&w, 2u, (uint32_t)c->status);
		csg_pb_write_uint32(&w, 3u, c->step_count);
	}
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 14. GetCascadeTrajectorySteps (#1 repeated message(Step)) --- */
static csg_connect_status_t rpc_get_cascade_steps(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[2048];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	if (c) {
		for (uint32_t i = 0u; i < c->step_count; i++) {
			uint8_t step_pb[256];
			csg_pb_writer_t sw;
			csg_pb_writer_init(&sw, step_pb, sizeof(step_pb));
			csg_pb_write_uint32(&sw, 1u, (uint32_t)c->steps[i].step_type);
			csg_pb_write_uint32(&sw, 2u, (uint32_t)c->steps[i].step_status);
			csg_pb_write_string(&sw, 3u, c->steps[i].tool_name);
			if (!pb_write_submsg(&w, 1u, step_pb, sw.pos)) break;
		}
	}
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 15. GetTrajectoryFileDiffs (#1 repeated message(TrajectoryFileDiff), #2 rep unavailable_uris) --- */
static csg_connect_status_t rpc_get_file_diffs(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[2048];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	if (c) {
		for (uint32_t i = 0u; i < c->diff_count; i++) {
			uint8_t diff_pb[768];
			csg_pb_writer_t dw;
			csg_pb_writer_init(&dw, diff_pb, sizeof(diff_pb));
			csg_pb_write_string(&dw, 1u, c->diffs[i].path);
			csg_pb_write_uint32(&dw, 2u, c->diffs[i].additions);
			csg_pb_write_uint32(&dw, 3u, c->diffs[i].deletions);
			csg_pb_write_string(&dw, 4u, c->diffs[i].hunk);
			if (!pb_write_submsg(&w, 1u, diff_pb, dw.pos)) break;
		}
	}
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 16. GetTrajectoryTurns (#1 repeated message(TurnSummary)) --- */
static csg_connect_status_t rpc_get_trajectory_turns(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[512];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	if (c && c->step_count > 0u) {
		uint8_t turn_pb[64];
		csg_pb_writer_t tw;
		csg_pb_writer_init(&tw, turn_pb, sizeof(turn_pb));
		csg_pb_write_uint32(&tw, 1u, 1u);
		csg_pb_write_uint32(&tw, 2u, c->step_count);
		pb_write_submsg(&w, 1u, turn_pb, tw.pos);
	}
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 17. ConvertTrajectoryToMarkdown (#1 string markdown) --- */
static csg_connect_status_t rpc_convert_to_markdown(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	char md[1024];
	size_t pos = 0u;
	md[0] = '\0';
	const csg_orch_client_t *c = ctx->client;
	if (c) {
		pos += (size_t)snprintf(md + pos, sizeof(md) - pos,
		                        "# Cascade %s\n", c->conversation_id);
		for (uint32_t i = 0u; i < c->step_count && pos + 16u < sizeof(md); i++) {
			if (c->steps[i].text[0] != '\0') {
				pos += (size_t)snprintf(md + pos, sizeof(md) - pos,
				                        "- [%s] %.120s\n",
				                        csg_orch_step_type_name(c->steps[i].step_type),
				                        c->steps[i].text);
			}
		}
	}
	uint8_t pb[1100];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	csg_pb_write_string(&w, 1u, md);
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 18. InitializeCascadePanelState (empty response) --- */
static csg_connect_status_t rpc_init_panel_state(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)ctx; (void)req; (void)req_len;
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* --- 19. Heartbeat (#1 message(google.protobuf.Timestamp) last_extension_heartbeat) --- */
static csg_connect_status_t rpc_heartbeat(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	ctx->heartbeats_acked++;

	/* google.protobuf.Timestamp: #1 int64 seconds, #2 int32 nanos */
	uint8_t ts_pb[32];
	csg_pb_writer_t tsw;
	csg_pb_writer_init(&tsw, ts_pb, sizeof(ts_pb));
	uint64_t secs = ctx->now_ms / 1000u;
	uint32_t nanos = (uint32_t)((ctx->now_ms % 1000u) * 1000000u);
	csg_pb_write_tag(&tsw, 1u, CSG_PB_WIRE_VARINT);
	csg_pb_write_varint(&tsw, secs);
	csg_pb_write_uint32(&tsw, 2u, nanos);

	uint8_t pb[64];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	pb_write_submsg(&w, 1u, ts_pb, tsw.pos);
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* --- 20. RequestAgentStatePageUpdate (empty response) --- */
static csg_connect_status_t rpc_request_page_update(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)ctx; (void)req; (void)req_len;
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

/* Exact 20 RPC paths from parity/reverse/language_server/rpc_paths.json */
static const csg_orch_rpc_route_t k_routes[] = {
	{ "/exa.language_server_pb.LanguageServerService/StartCascade",                 false, rpc_start_cascade },
	{ "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",       false, rpc_send_user_message },
	{ "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",      true,  rpc_stream_agent_state_updates },
	{ "/exa.language_server_pb.LanguageServerService/StreamCascadeReactiveUpdates", true,  rpc_stream_agent_state_updates },
	{ "/exa.language_server_pb.LanguageServerService/HandleCascadeUserInteraction", false, rpc_handle_user_interaction },
	{ "/exa.language_server_pb.LanguageServerService/CancelCascadeInvocation",      false, rpc_cancel_invocation },
	{ "/exa.language_server_pb.LanguageServerService/ForceStopCascadeTree",         false, rpc_force_stop_tree },
	{ "/exa.language_server_pb.LanguageServerService/CancelCascadeSteps",           false, rpc_cancel_steps },
	{ "/exa.language_server_pb.LanguageServerService/RevertToCascadeStep",          false, rpc_revert_step },
	{ "/exa.language_server_pb.LanguageServerService/DeleteCascadeTrajectory",      false, rpc_delete_trajectory },
	{ "/exa.language_server_pb.LanguageServerService/AcknowledgeCascadeCodeEdit",   false, rpc_ack_code_edit },
	{ "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",    false, rpc_get_all_trajectories },
	{ "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory",         false, rpc_get_cascade_trajectory },
	{ "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectorySteps",    false, rpc_get_cascade_steps },
	{ "/exa.language_server_pb.LanguageServerService/GetTrajectoryFileDiffs",       false, rpc_get_file_diffs },
	{ "/exa.language_server_pb.LanguageServerService/GetTrajectoryTurns",           false, rpc_get_trajectory_turns },
	{ "/exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown",  false, rpc_convert_to_markdown },
	{ "/exa.language_server_pb.LanguageServerService/InitializeCascadePanelState",  false, rpc_init_panel_state },
	{ "/exa.language_server_pb.LanguageServerService/Heartbeat",                    false, rpc_heartbeat },
	{ "/exa.language_server_pb.LanguageServerService/RequestAgentStatePageUpdate",  false, rpc_request_page_update }
};

void csg_orch_rpc_ctx_init(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_server_t *server,
	csg_orch_client_t *client
) {
	if (!ctx) return;
	memset(ctx, 0, sizeof(*ctx));
	ctx->server = server;
	ctx->client = client;
	ctx->now_ms = 2000000u;
}

void csg_orch_rpc_set_seat_delegate(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_delegate_fn fn,
	void *delegate_ctx
) {
	if (!ctx) return;
	ctx->seat_delegate = fn;
	ctx->seat_delegate_ctx = delegate_ctx;
}

void csg_orch_rpc_set_ls_batch_delegate(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_delegate_fn fn,
	void *delegate_ctx
) {
	if (!ctx) return;
	ctx->ls_batch_delegate = fn;
	ctx->ls_batch_delegate_ctx = delegate_ctx;
}

const csg_orch_rpc_route_t *csg_orch_connectrpc_routes(size_t *count_out) {
	if (count_out) *count_out = sizeof(k_routes) / sizeof(k_routes[0]);
	return k_routes;
}

const csg_orch_rpc_route_t *csg_orch_connectrpc_find(const char *rpc_path) {
	if (!rpc_path) return NULL;
	size_t n = sizeof(k_routes) / sizeof(k_routes[0]);
	for (size_t i = 0u; i < n; i++) {
		if (strcmp(k_routes[i].rpc_path, rpc_path) == 0) {
			return &k_routes[i];
		}
	}
	return NULL;
}

csg_connect_status_t csg_orch_connectrpc_dispatch(
	csg_orch_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (!ctx || !rpc_path || !resp_buf) {
		return CSG_CONNECT_INVALID_ARG;
	}
	const csg_orch_rpc_route_t *route = csg_orch_connectrpc_find(rpc_path);
	if (!route) {
		static const char k_seat_prefix[] = "/exa.seat_management_pb.SeatManagementService/";
		static const char k_ls_prefix[] = "/exa.language_server_pb.LanguageServerService/";
		if (ctx->seat_delegate && strncmp(rpc_path, k_seat_prefix, sizeof(k_seat_prefix) - 1u) == 0) {
			ctx->requests_handled++;
			ctx->seat_delegated_handled++;
			return ctx->seat_delegate(
				ctx->seat_delegate_ctx, rpc_path, req_buf, req_len, resp_buf, resp_cap, resp_len_out
			);
		}
		if (ctx->ls_batch_delegate && strncmp(rpc_path, k_ls_prefix, sizeof(k_ls_prefix) - 1u) == 0) {
			csg_connect_status_t st = ctx->ls_batch_delegate(
				ctx->ls_batch_delegate_ctx, rpc_path, req_buf, req_len, resp_buf, resp_cap, resp_len_out
			);
			if (st != CSG_CONNECT_NOT_FOUND) {
				ctx->requests_handled++;
				ctx->ls_batch_delegated_handled++;
				return st;
			}
		}
		return CSG_CONNECT_UNIMPLEMENTED;
	}

	const uint8_t *pb_req = req_buf;
	size_t pb_req_len = req_len;

	/* Connect-Protocol-Version: 1 uses 5-byte envelopes ONLY for streaming RPCs */
	if (route->is_server_stream) {
		if (resp_cap < CSG_CONNECT_ENVELOPE_SIZE) return CSG_CONNECT_INVALID_ARG;
		uint8_t flags = 0u;
		if (!csg_connect_decode_envelope(req_buf, req_len, &flags, &pb_req, &pb_req_len)) {
			return CSG_CONNECT_INVALID_ARG;
		}
		(void)flags;
	}

	ctx->requests_handled++;
	return route->handler(ctx, pb_req, pb_req_len, resp_buf, resp_cap, resp_len_out);
}
