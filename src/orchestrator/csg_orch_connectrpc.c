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

static bool push_state_update_event(csg_orch_rpc_ctx_t *ctx, const csg_orch_state_update_t *u) {
	if (!ctx || !u) return false;
	csg_orch_stream_event_t ev;
	memset(&ev, 0, sizeof(ev));
	pb_copy_str(ev.conversation_id, sizeof(ev.conversation_id),
	            (const uint8_t *)u->conversation_id, strlen(u->conversation_id));
	pb_copy_str(ev.trajectory_id, sizeof(ev.trajectory_id),
	            (const uint8_t *)u->trajectory_id, strlen(u->trajectory_id));
	ev.status = u->status;
	ev.step_index = u->step_index;
	ev.step_type = u->step_type;
	ev.step_status = u->step_status;
	pb_copy_str(ev.tool_name, sizeof(ev.tool_name),
	            (const uint8_t *)u->tool_name, strlen(u->tool_name));
	pb_copy_str(ev.tool_call_id, sizeof(ev.tool_call_id),
	            (const uint8_t *)u->tool_call_id, strlen(u->tool_call_id));
	pb_copy_str(ev.thought_signature, sizeof(ev.thought_signature),
	            (const uint8_t *)u->thought_signature, strlen(u->thought_signature));
	if (u->text[0] != '\0') {
		pb_copy_str(ev.text, sizeof(ev.text), (const uint8_t *)u->text, strlen(u->text));
	} else if (u->thinking[0] != '\0') {
		pb_copy_str(ev.text, sizeof(ev.text), (const uint8_t *)u->thinking, strlen(u->thinking));
	}
	ev.is_terminal = (u->step_type == CSG_ORCH_STYPE_FINISH ||
	                  (u->status == CSG_ORCH_RUN_IDLE && u->fully_idle != 0u));
	return csg_orch_rpc_stream_push(ctx, &ev);
}

typedef struct stream_hook_ctx {
	csg_orch_rpc_ctx_t   *rpc;
	csg_orch_update_cb_t  prev_cb;
	void                 *prev_ud;
	uint32_t              pushed;
} stream_hook_ctx_t;

static void stream_hook_on_update(const csg_orch_state_update_t *u, void *ud) {
	stream_hook_ctx_t *h = (stream_hook_ctx_t *)ud;
	if (h->rpc && u) {
		if (push_state_update_event(h->rpc, u)) {
			h->pushed++;
		}
	}
	if (h->prev_cb) {
		h->prev_cb(u, h->prev_ud);
	}
}

static uint32_t pump_pair(csg_orch_rpc_ctx_t *ctx, int ticks) {
	stream_hook_ctx_t hook;
	memset(&hook, 0, sizeof(hook));
	hook.rpc = ctx;
	if (ctx->client) {
		hook.prev_cb = ctx->client->on_update;
		hook.prev_ud = ctx->client->on_update_ud;
		ctx->client->on_update = stream_hook_on_update;
		ctx->client->on_update_ud = &hook;
	}
	for (int i = 0; i < ticks; i++) {
		ctx->now_ms += 10u;
		if (ctx->server) csg_orch_server_step(ctx->server, ctx->now_ms);
		if (ctx->client) csg_orch_client_poll(ctx->client, ctx->now_ms);
	}
	if (ctx->client) {
		ctx->client->on_update = hook.prev_cb;
		ctx->client->on_update_ud = hook.prev_ud;
	}
	return hook.pushed;
}

static const char *connect_error_code(csg_connect_status_t st) {
	switch (st) {
	case CSG_CONNECT_INVALID_ARG:       return "invalid_argument";
	case CSG_CONNECT_NOT_FOUND:         return "not_found";
	case CSG_CONNECT_UNSUPPORTED_MEDIA: return "unimplemented";
	case CSG_CONNECT_UNIMPLEMENTED:     return "unimplemented";
	default:                            return "internal";
	}
}

static size_t format_json_error(
	char *out,
	size_t out_cap,
	csg_connect_status_t st,
	const char *msg,
	bool wrap_stream_error
) {
	if (!out || out_cap == 0u) return 0u;
	const char *code = connect_error_code(st);
	const char *safe_msg = (msg && msg[0] != '\0') ? msg : "request failed";
	char esc[192];
	size_t ep = 0u;
	for (size_t i = 0u; safe_msg[i] != '\0' && ep + 2u < sizeof(esc); i++) {
		char ch = safe_msg[i];
		if (ch == '"' || ch == '\\') {
			esc[ep++] = '\\';
			esc[ep++] = ch;
		} else if ((unsigned char)ch >= 0x20u) {
			esc[ep++] = ch;
		} else {
			esc[ep++] = ' ';
		}
	}
	esc[ep] = '\0';
	int n = wrap_stream_error
		? snprintf(out, out_cap, "{\"error\":{\"code\":\"%s\",\"message\":\"%s\"}}", code, esc)
		: snprintf(out, out_cap, "{\"code\":\"%s\",\"message\":\"%s\"}", code, esc);
	if (n <= 0) {
		out[0] = '\0';
		return 0u;
	}
	return (size_t)n < out_cap ? (size_t)n : (out_cap - 1u);
}

static csg_connect_status_t write_unary_error(
	csg_connect_status_t st,
	const char *msg,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	char json[320];
	size_t jlen = format_json_error(json, sizeof(json), st, msg, false);
	if (resp_buf && jlen > 0u && jlen <= resp_cap) {
		memcpy(resp_buf, json, jlen);
		if (resp_len_out) *resp_len_out = jlen;
	} else if (resp_len_out) {
		*resp_len_out = 0u;
	}
	return st;
}

static csg_connect_status_t write_stream_error(
	csg_connect_status_t st,
	const char *msg,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	char json[352];
	size_t jlen = format_json_error(json, sizeof(json), st, msg, true);
	size_t n = 0u;
	if (resp_buf && jlen > 0u && resp_cap >= CSG_CONNECT_ENVELOPE_SIZE + jlen) {
		n = csg_connect_encode_envelope(
			resp_buf, resp_cap, CSG_CONNECT_FLAG_END_STREAM, (const uint8_t *)json, jlen
		);
	}
	if (resp_len_out) *resp_len_out = n;
	return st;
}

static bool match_provider_slug(const char *slug, uint8_t *out_provider) {
	if (!slug || slug[0] == '\0') return false;
	for (uint8_t pid = 0u; pid <= CSG_ORCH_PROV_FREEBUFF; pid++) {
		const char *known = csg_orch_provider_slug(pid);
		if (known && strcmp(known, slug) == 0) {
			if (out_provider) *out_provider = pid;
			return true;
		}
	}
	return false;
}

static const char *model_for_requested_enum(uint32_t v, uint8_t *provider_out) {
	switch (v) {
	case 1u:
		if (provider_out) *provider_out = CSG_ORCH_PROV_ANTIGRAVITY;
		return "gemini-4-neon-medium";
	case 2u:
		if (provider_out) *provider_out = CSG_ORCH_PROV_GEMINI_CLI;
		return "gemini-4-helium-medium";
	case 3u:
		if (provider_out) *provider_out = CSG_ORCH_PROV_CLAUDE_CODE;
		return "claude-sonnet-5-5";
	default:
		return NULL;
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
	if (pb_len > resp_cap) {
		return write_unary_error(
			CSG_CONNECT_INVALID_ARG, "response buffer too small", resp_buf, resp_cap, resp_len_out
		);
	}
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
	char model_id[CSG_ORCH_MODEL_MAX] = "gemini-4-neon-medium";
	uint8_t provider_id = CSG_ORCH_PROV_ANTIGRAVITY;
	bool has_model = false;
	bool has_provider = false;
	uint32_t requested_model_enum = 0u;

	if (ctx->server && ctx->server->model_id[0] != '\0') {
		pb_copy_str(model_id, sizeof(model_id), (const uint8_t *)ctx->server->model_id,
		            strlen(ctx->server->model_id));
		provider_id = ctx->server->provider_id;
	} else if (ctx->client && ctx->client->model_id[0] != '\0') {
		pb_copy_str(model_id, sizeof(model_id), (const uint8_t *)ctx->client->model_id,
		            strlen(ctx->client->model_id));
		provider_id = ctx->client->provider_id;
	} else if (ctx->server && ctx->server->roles.orchestrator_model[0] != '\0') {
		pb_copy_str(model_id, sizeof(model_id),
		            (const uint8_t *)ctx->server->roles.orchestrator_model,
		            strlen(ctx->server->roles.orchestrator_model));
		provider_id = ctx->server->roles.coordinator_provider;
	}

	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) {
			return write_unary_error(
				CSG_CONNECT_INVALID_ARG, "malformed StartCascadeRequest tag", resp, cap, out_len
			);
		}
		if (fnum == 7u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid cascade_id", resp, cap, out_len
				);
			}
			pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
		} else if (fnum == 8u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid workspace_uri", resp, cap, out_len
				);
			}
			pb_copy_str(workspace_uri, sizeof(workspace_uri), p, l);
		} else if (fnum == 14u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid requested_model string", resp, cap, out_len
				);
			}
			if (l > 0u) {
				pb_copy_str(model_id, sizeof(model_id), p, l);
				has_model = true;
			}
		} else if (fnum == 14u && wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid requested_model enum", resp, cap, out_len
				);
			}
			requested_model_enum = (uint32_t)v;
		} else if (fnum == 15u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL; size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid provider slug", resp, cap, out_len
				);
			}
			char pslug[32];
			pb_copy_str(pslug, sizeof(pslug), p, l);
			if (match_provider_slug(pslug, &provider_id)) {
				has_provider = true;
			}
		} else if (fnum == 15u && wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) {
				return write_unary_error(
					CSG_CONNECT_INVALID_ARG, "invalid provider id", resp, cap, out_len
				);
			}
			if (v <= CSG_ORCH_PROV_FREEBUFF) {
				provider_id = (uint8_t)v;
				has_provider = true;
			}
		} else if (!pb_skip_field(&r, wt)) {
			return write_unary_error(
				CSG_CONNECT_INVALID_ARG, "malformed StartCascadeRequest field", resp, cap, out_len
			);
		}
	}

	if (!has_model && requested_model_enum != 0u) {
		uint8_t mapped_provider = provider_id;
		const char *mapped_model = model_for_requested_enum(requested_model_enum, &mapped_provider);
		if (mapped_model) {
			pb_copy_str(model_id, sizeof(model_id), (const uint8_t *)mapped_model, strlen(mapped_model));
			if (!has_provider) provider_id = mapped_provider;
		}
	}

	if (ctx->client) {
		csg_orch_client_start_cascade(
			ctx->client, cascade_id, workspace_uri,
			provider_id, model_id, CSG_ORCH_PERM_AUTO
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
	if (text[0] == '\0') {
		return write_unary_error(
			CSG_CONNECT_INVALID_ARG, "message text is required", resp, cap, out_len
		);
	}

	if (ctx->client) {
		if (cascade_id[0] != '\0') {
			pb_copy_str(ctx->client->conversation_id, sizeof(ctx->client->conversation_id),
			            (const uint8_t *)cascade_id, strlen(cascade_id));
		}
		if (ctx->client->conversation_id[0] == '\0') {
			return write_unary_error(
				CSG_CONNECT_INVALID_ARG, "cascade_id is required", resp, cap, out_len
			);
		}
		const char *eff_cid = cascade_id[0] != '\0' ? cascade_id : ctx->client->conversation_id;
		bool handled_upstream = false;
		if (ctx->upstream_turn) {
			handled_upstream = ctx->upstream_turn(ctx->upstream_turn_user, ctx, eff_cid, text);
		}
		if (!handled_upstream) {
			csg_orch_client_send_message(ctx->client, text);
			pump_pair(ctx, 24);
		}
	} else if (ctx->upstream_turn && cascade_id[0] != '\0') {
		(void)ctx->upstream_turn(ctx->upstream_turn_user, ctx, cascade_id, text);
	}

	/* SendUserCascadeMessageResponse is empty (0 fields) */
	return write_unary_raw(NULL, 0u, resp, cap, out_len);
}

static size_t json_escape_cstr(char *dst, size_t dst_cap, const char *src) {
	if (!dst || dst_cap == 0u) return 0u;
	if (!src) {
		dst[0] = '\0';
		return 0u;
	}
	size_t p = 0u;
	for (size_t i = 0u; src[i] != '\0' && p + 2u < dst_cap; i++) {
		unsigned char ch = (unsigned char)src[i];
		if (ch == '"' || ch == '\\') {
			dst[p++] = '\\';
			dst[p++] = (char)ch;
		} else if (ch == '\n') {
			dst[p++] = '\\';
			dst[p++] = 'n';
		} else if (ch == '\r') {
			dst[p++] = '\\';
			dst[p++] = 'r';
		} else if (ch == '\t') {
			dst[p++] = '\\';
			dst[p++] = 't';
		} else if (ch >= 0x20u) {
			dst[p++] = (char)ch;
		} else {
			dst[p++] = ' ';
		}
	}
	dst[p] = '\0';
	return p;
}

static bool parse_json_u64_key(const char *json, size_t len, const char *key, uint64_t *out) {
	if (!json || len == 0u || !key || !out) return false;
	size_t klen = strlen(key);
	if (klen == 0u) return false;
	for (size_t i = 0u; i + klen + 2u < len; i++) {
		if (json[i] == '"' && memcmp(json + i + 1u, key, klen) == 0 && json[i + 1u + klen] == '"') {
			size_t p = i + 2u + klen;
			while (p < len && (json[p] == ' ' || json[p] == '\t' || json[p] == '\r' || json[p] == '\n')) p++;
			if (p >= len || json[p] != ':') continue;
			p++;
			while (p < len && (json[p] == ' ' || json[p] == '\t' || json[p] == '\r' || json[p] == '\n')) p++;
			if (p >= len) return false;
			bool quoted = false;
			if (json[p] == '"') {
				quoted = true;
				p++;
			}
			uint64_t val = 0u;
			size_t digits = 0u;
			while (p < len && json[p] >= '0' && json[p] <= '9') {
				val = val * 10u + (uint64_t)(json[p] - '0');
				p++;
				digits++;
			}
			if (digits == 0u) return false;
			if (quoted && (p >= len || json[p] != '"')) return false;
			*out = val;
			return true;
		}
	}
	return false;
}

static bool parse_json_str_key(
	const char *json, size_t len, const char *key,
	char *out, size_t out_cap
) {
	if (!json || len == 0u || !key || !out || out_cap == 0u) return false;
	out[0] = '\0';
	size_t klen = strlen(key);
	if (klen == 0u) return false;
	for (size_t i = 0u; i + klen + 2u < len; i++) {
		if (json[i] == '"' && memcmp(json + i + 1u, key, klen) == 0 && json[i + 1u + klen] == '"') {
			size_t p = i + 2u + klen;
			while (p < len && (json[p] == ' ' || json[p] == '\t' || json[p] == '\r' || json[p] == '\n')) p++;
			if (p >= len || json[p] != ':') continue;
			p++;
			while (p < len && (json[p] == ' ' || json[p] == '\t' || json[p] == '\r' || json[p] == '\n')) p++;
			if (p >= len || json[p] != '"') return false;
			p++;
			size_t o = 0u;
			while (p < len && json[p] != '"') {
				char ch = json[p++];
				if (ch == '\\' && p < len) {
					ch = json[p++];
				}
				if (o + 1u < out_cap) out[o++] = ch;
			}
			if (p >= len || json[p] != '"') return false;
			out[o] = '\0';
			return o > 0u;
		}
	}
	return false;
}

static void parse_stream_filter_pb(
	const uint8_t *req, size_t req_len,
	char *cid_out, size_t cid_cap,
	uint64_t *after_seq_out
) {
	if (cid_out && cid_cap > 0u) cid_out[0] = '\0';
	if (after_seq_out) *after_seq_out = 0u;
	if (!req || req_len == 0u) return;
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, req, req_len);
	while (r.pos < r.len) {
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fnum, &wt)) break;
		if (fnum == 1u && wt == CSG_PB_WIRE_LEN && cid_out && cid_cap > 0u) {
			const uint8_t *p = NULL;
			size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) break;
			pb_copy_str(cid_out, cid_cap, p, l);
		} else if (fnum == 2u && wt == CSG_PB_WIRE_VARINT && after_seq_out) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) break;
			*after_seq_out = v;
		} else if (!pb_skip_field(&r, wt)) {
			break;
		}
	}
}

static void parse_stream_filter_json(
	const uint8_t *req, size_t req_len,
	char *cid_out, size_t cid_cap,
	uint64_t *after_seq_out
) {
	if (cid_out && cid_cap > 0u) cid_out[0] = '\0';
	if (after_seq_out) *after_seq_out = 0u;
	if (!req || req_len == 0u) return;
	if (req[0] == '{') {
		uint64_t v = 0u;
		if (after_seq_out) {
			if (parse_json_u64_key((const char *)req, req_len, "afterSeq", &v)) {
				*after_seq_out = v;
			} else if (parse_json_u64_key((const char *)req, req_len, "cursor", &v)) {
				*after_seq_out = v;
			}
		}
		if (cid_out && cid_cap > 0u) {
			if (!parse_json_str_key((const char *)req, req_len, "conversationId", cid_out, cid_cap)) {
				(void)parse_json_str_key((const char *)req, req_len, "cascadeId", cid_out, cid_cap);
			}
		}
		return;
	}
	parse_stream_filter_pb(req, req_len, cid_out, cid_cap, after_seq_out);
}

static bool stream_event_skip_for_req(
	const csg_orch_rpc_ctx_t *ctx,
	const csg_orch_stream_event_t *ev,
	const char *req_cid
) {
	if (!ev) return true;
	/* Explicit fetch by conversation_id always stays readable. */
	if (req_cid && req_cid[0] != '\0' && strcmp(req_cid, ev->conversation_id) == 0) {
		return false;
	}
	if (ev->parent_conversation_id[0] != '\0' && (ev->killed || !ev->not_fully_idle)) {
		return true;
	}
	if (ctx && ctx->is_dead_subagent && ev->conversation_id[0] != '\0' &&
	    ctx->is_dead_subagent(ctx->is_dead_subagent_user, ev->conversation_id)) {
		return true;
	}
	return false;
}

static bool conv_is_dead_subagent_for_list(
	const csg_orch_rpc_ctx_t *ctx,
	const char *conv_id
) {
	if (!ctx || !ctx->is_dead_subagent || !conv_id || conv_id[0] == '\0') return false;
	return ctx->is_dead_subagent(ctx->is_dead_subagent_user, conv_id);
}

/* --- 3 & 4. StreamAgentStateUpdates / StreamCascadeReactiveUpdates --- */
static csg_connect_status_t rpc_stream_agent_state_updates_json(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	size_t pos = 0u;
	char req_cid[CSG_ORCH_ID_MAX];
	uint64_t after_seq = 0u;
	parse_stream_filter_json(req, req_len, req_cid, sizeof(req_cid), &after_seq);
	uint64_t next_seq = ctx->stream_next_seq;

	if (ctx->stream_ring_count > 0u) {
		for (uint32_t i = 0u; i < ctx->stream_ring_count; i++) {
			uint32_t idx = (ctx->stream_ring_head + i) % CSG_ORCH_STREAM_RING_CAP;
			const csg_orch_stream_event_t *ev = &ctx->stream_ring[idx];
			if (ev->seq <= after_seq) continue;
			if (stream_event_skip_for_req(ctx, ev, req_cid)) continue;
			char esc_cid[256];
			char esc_tid[256];
			char esc_tool[256];
			char esc_call_id[256];
			char esc_sig[512];
			char esc_text[1024];
			json_escape_cstr(esc_cid, sizeof(esc_cid), ev->conversation_id);
			json_escape_cstr(esc_tid, sizeof(esc_tid), ev->trajectory_id);
			json_escape_cstr(esc_tool, sizeof(esc_tool), ev->tool_name);
			json_escape_cstr(esc_call_id, sizeof(esc_call_id), ev->tool_call_id);
			json_escape_cstr(esc_sig, sizeof(esc_sig), ev->thought_signature);
			json_escape_cstr(esc_text, sizeof(esc_text), ev->text);
			char jbuf[3072];
			int jn = snprintf(
				jbuf, sizeof(jbuf),
				"{\"seq\":%llu,\"conversationId\":\"%s\",\"trajectoryId\":\"%s\","
				"\"status\":%u,\"stepIndex\":%u,\"stepType\":%u,"
				"\"stepStatus\":%u,\"toolName\":\"%s\",\"toolCallId\":\"%s\","
				"\"thoughtSignature\":\"%s\",\"text\":\"%s\",\"isTerminal\":%s}",
				(unsigned long long)ev->seq,
				esc_cid, esc_tid,
				(unsigned)ev->status, (unsigned)ev->step_index,
				(unsigned)ev->step_type, (unsigned)ev->step_status,
				esc_tool, esc_call_id, esc_sig, esc_text,
				ev->is_terminal ? "true" : "false"
			);
			if (jn <= 0 || (size_t)jn >= sizeof(jbuf)) break;
			if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_DATA, (const uint8_t *)jbuf, (size_t)jn)) {
				break;
			}
			ctx->streaming_frames_emitted++;
		}
	} else {
		const csg_orch_client_t *c = ctx->client;
		bool skip_client = (c && c->conversation_id[0] != '\0' &&
		                    !(req_cid[0] != '\0' && strcmp(req_cid, c->conversation_id) == 0) &&
		                    conv_is_dead_subagent_for_list(ctx, c->conversation_id));
		uint32_t nsteps = (c && !skip_client) ? c->step_count : 0u;
		for (uint32_t i = 0u; i < nsteps; i++) {
			uint64_t synthetic_seq = (uint64_t)i + 1u;
			if (synthetic_seq <= after_seq) continue;
			char esc_cid[256];
			char esc_tid[256];
			char esc_tool[256];
			char esc_call_id[256];
			char esc_sig[512];
			char esc_text[1024];
			json_escape_cstr(esc_cid, sizeof(esc_cid), c->conversation_id);
			json_escape_cstr(esc_tid, sizeof(esc_tid), c->trajectory_id);
			json_escape_cstr(esc_tool, sizeof(esc_tool), c->steps[i].tool_name);
			json_escape_cstr(esc_call_id, sizeof(esc_call_id), c->steps[i].tool_call_id);
			json_escape_cstr(esc_sig, sizeof(esc_sig), c->steps[i].thought_signature);
			json_escape_cstr(esc_text, sizeof(esc_text), c->steps[i].text);
			bool is_term = (c->steps[i].step_type == CSG_ORCH_STYPE_FINISH);
			char jbuf[3072];
			int jn = snprintf(
				jbuf, sizeof(jbuf),
				"{\"seq\":%llu,\"conversationId\":\"%s\",\"trajectoryId\":\"%s\","
				"\"status\":%u,\"stepIndex\":%u,\"stepType\":%u,"
				"\"stepStatus\":%u,\"toolName\":\"%s\",\"toolCallId\":\"%s\","
				"\"thoughtSignature\":\"%s\",\"text\":\"%s\",\"isTerminal\":%s}",
				(unsigned long long)synthetic_seq,
				esc_cid, esc_tid,
				(unsigned)c->status, (unsigned)c->steps[i].step_index,
				(unsigned)c->steps[i].step_type, (unsigned)c->steps[i].step_status,
				esc_tool, esc_call_id, esc_sig, esc_text,
				is_term ? "true" : "false"
			);
			if (jn <= 0 || (size_t)jn >= sizeof(jbuf)) break;
			if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_DATA, (const uint8_t *)jbuf, (size_t)jn)) {
				break;
			}
			ctx->streaming_frames_emitted++;
		}
		if (next_seq < (uint64_t)nsteps) next_seq = (uint64_t)nsteps;
	}

	char eos[96];
	int eos_n = snprintf(eos, sizeof(eos), "{\"nextSeq\":%llu,\"hasMore\":false}", (unsigned long long)next_seq);
	if (eos_n <= 0 || (size_t)eos_n >= sizeof(eos) ||
	    !append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_END_STREAM, (const uint8_t *)eos, (size_t)eos_n)) {
		return write_stream_error(
			CSG_CONNECT_INVALID_ARG, "response buffer too small for end-of-stream frame",
			resp, cap, out_len
		);
	}
	if (out_len) *out_len = pos;
	return CSG_CONNECT_OK;
}

static csg_connect_status_t rpc_stream_agent_state_updates(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	size_t pos = 0u;
	char req_cid[CSG_ORCH_ID_MAX];
	uint64_t after_seq = 0u;
	parse_stream_filter_pb(req, req_len, req_cid, sizeof(req_cid), &after_seq);
	uint64_t next_seq = ctx->stream_next_seq;

	if (ctx->stream_ring_count > 0u) {
		for (uint32_t i = 0u; i < ctx->stream_ring_count; i++) {
			uint32_t idx = (ctx->stream_ring_head + i) % CSG_ORCH_STREAM_RING_CAP;
			const csg_orch_stream_event_t *ev = &ctx->stream_ring[idx];
			if (ev->seq <= after_seq) continue;
			if (stream_event_skip_for_req(ctx, ev, req_cid)) continue;
			uint8_t pb[1536];
			csg_pb_writer_t w;
			csg_pb_writer_init(&w, pb, sizeof(pb));
			csg_pb_write_string(&w, 1u, ev->conversation_id);
			csg_pb_write_string(&w, 2u, ev->trajectory_id);
			csg_pb_write_uint32(&w, 3u, (uint32_t)ev->status);
			csg_pb_write_uint32(&w, 4u, ev->step_index);
			csg_pb_write_uint32(&w, 5u, (uint32_t)ev->step_type);
			csg_pb_write_uint32(&w, 6u, (uint32_t)ev->step_status);
			csg_pb_write_string(&w, 7u, ev->tool_name);
			csg_pb_write_string(&w, 8u, ev->text);
			csg_pb_write_tag(&w, 9u, CSG_PB_WIRE_VARINT);
			csg_pb_write_varint(&w, ev->seq);
			if (ev->tool_call_id[0] != '\0') csg_pb_write_string(&w, 10u, ev->tool_call_id);
			if (ev->thought_signature[0] != '\0') csg_pb_write_string(&w, 11u, ev->thought_signature);
			if (ev->is_terminal) csg_pb_write_uint32(&w, 12u, 1u);
			if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_DATA, pb, w.pos)) {
				break;
			}
			ctx->streaming_frames_emitted++;
		}
	} else {
		const csg_orch_client_t *c = ctx->client;
		bool skip_client = (c && c->conversation_id[0] != '\0' &&
		                    !(req_cid[0] != '\0' && strcmp(req_cid, c->conversation_id) == 0) &&
		                    conv_is_dead_subagent_for_list(ctx, c->conversation_id));
		uint32_t nsteps = (c && !skip_client) ? c->step_count : 0u;
		for (uint32_t i = 0u; i < nsteps; i++) {
			uint64_t synthetic_seq = (uint64_t)i + 1u;
			if (synthetic_seq <= after_seq) continue;
			uint8_t pb[1536];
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
			csg_pb_write_tag(&w, 9u, CSG_PB_WIRE_VARINT);
			csg_pb_write_varint(&w, synthetic_seq);
			if (c->steps[i].tool_call_id[0] != '\0') csg_pb_write_string(&w, 10u, c->steps[i].tool_call_id);
			if (c->steps[i].thought_signature[0] != '\0') csg_pb_write_string(&w, 11u, c->steps[i].thought_signature);
			if (c->steps[i].step_type == CSG_ORCH_STYPE_FINISH) csg_pb_write_uint32(&w, 12u, 1u);
			if (!append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_DATA, pb, w.pos)) {
				break;
			}
			ctx->streaming_frames_emitted++;
		}
		if (next_seq < (uint64_t)nsteps) next_seq = (uint64_t)nsteps;
	}

	char eos[96];
	int eos_n = snprintf(eos, sizeof(eos), "{\"nextSeq\":%llu,\"hasMore\":false}", (unsigned long long)next_seq);
	if (eos_n <= 0 || (size_t)eos_n >= sizeof(eos) ||
	    !append_stream_frame(resp, cap, &pos, CSG_CONNECT_FLAG_END_STREAM, (const uint8_t *)eos, (size_t)eos_n)) {
		return write_stream_error(
			CSG_CONNECT_INVALID_ARG, "response buffer too small for end-of-stream frame",
			resp, cap, out_len
		);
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
	if (c && c->conversation_id[0] != '\0' &&
	    !conv_is_dead_subagent_for_list(ctx, c->conversation_id)) {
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
	char cascade_id[CSG_ORCH_ID_MAX];
	cascade_id[0] = '\0';
	if (req && req_len > 0u) {
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, req, req_len);
		while (r.pos < r.len) {
			uint32_t fnum = 0u;
			csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
			if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL;
				size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
				pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
			} else if (!pb_skip_field(&r, wt)) {
				return CSG_CONNECT_INVALID_ARG;
			}
		}
	}
	if (ctx->trajectory_loader && cascade_id[0] != '\0') {
		size_t loaded_len = 0u;
		if (ctx->trajectory_loader(ctx->loader_user, cascade_id, resp, cap, &loaded_len)) {
			if (out_len) *out_len = loaded_len;
			return CSG_CONNECT_OK;
		}
	}
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[4096];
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
	char cascade_id[CSG_ORCH_ID_MAX];
	uint32_t step_offset = 0u;
	uint32_t limit = 0u;
	cascade_id[0] = '\0';
	if (req && req_len > 0u) {
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, req, req_len);
		while (r.pos < r.len) {
			uint32_t fnum = 0u;
			csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_CONNECT_INVALID_ARG;
			if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL;
				size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_CONNECT_INVALID_ARG;
				pb_copy_str(cascade_id, sizeof(cascade_id), p, l);
			} else if (fnum == 2u && wt == CSG_PB_WIRE_VARINT) {
				uint64_t v = 0u;
				if (!csg_pb_read_varint(&r, &v)) return CSG_CONNECT_INVALID_ARG;
				step_offset = (uint32_t)v;
			} else if (fnum == 3u && wt == CSG_PB_WIRE_VARINT) {
				uint64_t v = 0u;
				if (!csg_pb_read_varint(&r, &v)) return CSG_CONNECT_INVALID_ARG;
				limit = (uint32_t)v;
			} else if (!pb_skip_field(&r, wt)) {
				return CSG_CONNECT_INVALID_ARG;
			}
		}
	}
	if (ctx->steps_loader && cascade_id[0] != '\0') {
		size_t loaded_len = 0u;
		if (ctx->steps_loader(ctx->loader_user, cascade_id, step_offset, limit, resp, cap, &loaded_len)) {
			if (out_len) *out_len = loaded_len;
			return CSG_CONNECT_OK;
		}
	}
	const csg_orch_client_t *c = ctx->client;
	uint8_t pb[8192];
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

typedef struct model_cfg_entry {
	char    model_id[CSG_ORCH_MODEL_MAX];
	uint8_t provider_id;
	bool    is_default;
} model_cfg_entry_t;

static void append_model_cfg(
	model_cfg_entry_t *entries,
	size_t max_entries,
	size_t *count,
	const char *model_id,
	uint8_t provider_id,
	bool is_default
) {
	if (!model_id || model_id[0] == '\0' || *count >= max_entries) return;
	for (size_t i = 0u; i < *count; i++) {
		if (entries[i].provider_id == provider_id && strcmp(entries[i].model_id, model_id) == 0) {
			if (is_default) entries[i].is_default = true;
			return;
		}
	}
	pb_copy_str(entries[*count].model_id, sizeof(entries[*count].model_id),
	            (const uint8_t *)model_id, strlen(model_id));
	entries[*count].provider_id = provider_id;
	entries[*count].is_default = is_default;
	(*count)++;
}

/* --- 21. GetCascadeModelConfigData (#1 repeated ClientModelConfig, #2 string default_model_id) --- */
static csg_connect_status_t rpc_get_cascade_model_config_data(
	csg_orch_rpc_ctx_t *ctx, const uint8_t *req, size_t req_len,
	uint8_t *resp, size_t cap, size_t *out_len
) {
	(void)req; (void)req_len;
	model_cfg_entry_t entries[16];
	const size_t max_entries = sizeof(entries) / sizeof(entries[0]);
	size_t count = 0u;
	const char *default_model = "gemini-4-neon-medium";
	uint8_t default_provider = CSG_ORCH_PROV_ANTIGRAVITY;

	if (ctx->server && ctx->server->model_id[0] != '\0') {
		default_model = ctx->server->model_id;
		default_provider = ctx->server->provider_id;
	} else if (ctx->client && ctx->client->model_id[0] != '\0') {
		default_model = ctx->client->model_id;
		default_provider = ctx->client->provider_id;
	} else if (ctx->server && ctx->server->roles.orchestrator_model[0] != '\0') {
		default_model = ctx->server->roles.orchestrator_model;
		default_provider = ctx->server->roles.coordinator_provider;
	}

	append_model_cfg(entries, max_entries, &count, default_model, default_provider, true);
	if (ctx->client && ctx->client->model_id[0] != '\0') {
		append_model_cfg(entries, max_entries, &count, ctx->client->model_id, ctx->client->provider_id, false);
	}
	if (ctx->server) {
		append_model_cfg(entries, max_entries, &count, ctx->server->roles.orchestrator_model,
		                 ctx->server->roles.coordinator_provider, false);
		append_model_cfg(entries, max_entries, &count, ctx->server->roles.executor_model,
		                 ctx->server->roles.executor_provider, false);
		append_model_cfg(entries, max_entries, &count, ctx->server->roles.subagent_model,
		                 ctx->server->roles.subagent_provider, false);
	}
	append_model_cfg(entries, max_entries, &count, "gemini-4-neon-medium", CSG_ORCH_PROV_ANTIGRAVITY, false);
	append_model_cfg(entries, max_entries, &count, "gemini-4-carbon", CSG_ORCH_PROV_ANTIGRAVITY, false);
	append_model_cfg(entries, max_entries, &count, "gemini-4-helium-medium", CSG_ORCH_PROV_ANTIGRAVITY, false);
	append_model_cfg(entries, max_entries, &count, "gemini-4-hydrogen-medium", CSG_ORCH_PROV_ANTIGRAVITY, false);
	append_model_cfg(entries, max_entries, &count, "claude-sonnet-5-5", CSG_ORCH_PROV_CLAUDE_CODE, false);
	append_model_cfg(entries, max_entries, &count, "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash", CSG_ORCH_PROV_MINIMAX_CODE, false);
	append_model_cfg(entries, max_entries, &count, "persona:kali-neon@minimax:MiniMax-M4", CSG_ORCH_PROV_MINIMAX_CODE, false);
	append_model_cfg(entries, max_entries, &count, "persona:kali-helium@minimax:MiniMax-M3.1-Flash", CSG_ORCH_PROV_MINIMAX_CODE, false);

	uint8_t pb[4096];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb, sizeof(pb));
	for (size_t i = 0u; i < count; i++) {
		const char *pslug = csg_orch_provider_slug(entries[i].provider_id);
		if (!pslug || pslug[0] == '\0') pslug = "antigravity";
		char label[160];
		snprintf(label, sizeof(label), "%.96s (%.32s)", entries[i].model_id, pslug);

		uint8_t cfg_pb[320];
		csg_pb_writer_t cw;
		csg_pb_writer_init(&cw, cfg_pb, sizeof(cfg_pb));
		csg_pb_write_string(&cw, 1u, label);
		csg_pb_write_string(&cw, 2u, entries[i].model_id);
		csg_pb_write_string(&cw, 3u, pslug);
		csg_pb_write_uint32(&cw, 4u, (uint32_t)entries[i].provider_id);
		if (entries[i].is_default) csg_pb_write_uint32(&cw, 5u, 1u);
		if (!pb_write_submsg(&w, 1u, cfg_pb, cw.pos)) break;
	}
	csg_pb_write_string(&w, 2u, default_model);
	return write_unary_raw(pb, w.pos, resp, cap, out_len);
}

/* Exact 21 core RPC paths */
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
	{ "/exa.language_server_pb.LanguageServerService/RequestAgentStatePageUpdate",  false, rpc_request_page_update },
	{ "/exa.language_server_pb.LanguageServerService/GetCascadeModelConfigData",    false, rpc_get_cascade_model_config_data }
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

bool csg_orch_rpc_stream_push(
	csg_orch_rpc_ctx_t *ctx,
	const csg_orch_stream_event_t *ev
) {
	if (!ctx || !ev) return false;
	uint64_t seq = ++ctx->stream_next_seq;
	uint32_t write_idx = 0u;
	if (ctx->stream_ring_count < CSG_ORCH_STREAM_RING_CAP) {
		write_idx = (ctx->stream_ring_head + ctx->stream_ring_count) % CSG_ORCH_STREAM_RING_CAP;
		ctx->stream_ring_count++;
	} else {
		write_idx = ctx->stream_ring_head;
		ctx->stream_ring_head = (ctx->stream_ring_head + 1u) % CSG_ORCH_STREAM_RING_CAP;
	}
	ctx->stream_ring[write_idx] = *ev;
	ctx->stream_ring[write_idx].seq = seq;
	return true;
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

void csg_orch_rpc_set_trajectory_loaders(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_trajectory_loader_fn traj_fn,
	csg_orch_steps_loader_fn steps_fn,
	void *user
) {
	if (!ctx) return;
	ctx->trajectory_loader = traj_fn;
	ctx->steps_loader = steps_fn;
	ctx->loader_user = user;
}

void csg_orch_rpc_set_upstream_turn(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_upstream_turn_fn fn,
	void *user
) {
	if (!ctx) return;
	ctx->upstream_turn = fn;
	ctx->upstream_turn_user = user;
}

void csg_orch_rpc_set_dead_subagent_filter(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_is_dead_subagent_fn fn,
	void *user
) {
	if (!ctx) return;
	ctx->is_dead_subagent = fn;
	ctx->is_dead_subagent_user = user;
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
		if (resp_len_out) *resp_len_out = 0u;
		return CSG_CONNECT_INVALID_ARG;
	}
	if (resp_len_out) *resp_len_out = 0u;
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
		return write_unary_error(
			CSG_CONNECT_UNIMPLEMENTED, "unimplemented rpc", resp_buf, resp_cap, resp_len_out
		);
	}

	const uint8_t *pb_req = req_buf;
	size_t pb_req_len = req_len;

	/* Connect-Protocol-Version: 1 uses 5-byte envelopes ONLY for streaming RPCs */
	if (route->is_server_stream) {
		if (resp_cap < CSG_CONNECT_ENVELOPE_SIZE) {
			return CSG_CONNECT_INVALID_ARG;
		}
		uint8_t flags = 0u;
		if (!csg_connect_decode_envelope(req_buf, req_len, &flags, &pb_req, &pb_req_len)) {
			return write_stream_error(
				CSG_CONNECT_INVALID_ARG, "invalid connect streaming envelope",
				resp_buf, resp_cap, resp_len_out
			);
		}
		if ((flags & CSG_CONNECT_FLAG_COMPRESSED) != 0u) {
			return write_stream_error(
				CSG_CONNECT_UNSUPPORTED_MEDIA, "compressed stream frames are not supported",
				resp_buf, resp_cap, resp_len_out
			);
		}
	}

	ctx->requests_handled++;
	csg_connect_status_t st = route->handler(ctx, pb_req, pb_req_len, resp_buf, resp_cap, resp_len_out);
	if (st != CSG_CONNECT_OK && (!resp_len_out || *resp_len_out == 0u)) {
		if (route->is_server_stream) {
			return write_stream_error(st, "stream error", resp_buf, resp_cap, resp_len_out);
		}
		return write_unary_error(st, "request failed", resp_buf, resp_cap, resp_len_out);
	}
	return st;
}

csg_connect_status_t csg_orch_connectrpc_dispatch_json_stream(
	csg_orch_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (!ctx || !rpc_path || !resp_buf) {
		if (resp_len_out) *resp_len_out = 0u;
		return CSG_CONNECT_INVALID_ARG;
	}
	if (resp_len_out) *resp_len_out = 0u;
	const csg_orch_rpc_route_t *route = csg_orch_connectrpc_find(rpc_path);
	if (!route || !route->is_server_stream) {
		return write_stream_error(
			CSG_CONNECT_UNIMPLEMENTED, "unimplemented streaming rpc",
			resp_buf, resp_cap, resp_len_out
		);
	}
	if (resp_cap < CSG_CONNECT_ENVELOPE_SIZE) {
		return CSG_CONNECT_INVALID_ARG;
	}
	const uint8_t *payload = req_buf;
	size_t payload_len = req_len;
	if (req_buf && req_len > 0u && req_buf[0] != '{') {
		uint8_t flags = 0u;
		if (!csg_connect_decode_envelope(req_buf, req_len, &flags, &payload, &payload_len)) {
			return write_stream_error(
				CSG_CONNECT_INVALID_ARG, "invalid connect streaming envelope",
				resp_buf, resp_cap, resp_len_out
			);
		}
		if ((flags & CSG_CONNECT_FLAG_COMPRESSED) != 0u) {
			return write_stream_error(
				CSG_CONNECT_UNSUPPORTED_MEDIA, "compressed stream frames are not supported",
				resp_buf, resp_cap, resp_len_out
			);
		}
	}
	ctx->requests_handled++;
	return rpc_stream_agent_state_updates_json(ctx, payload, payload_len, resp_buf, resp_cap, resp_len_out);
}
