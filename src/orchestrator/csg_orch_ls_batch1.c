#include "orchestrator/csg_orch_ls_batch1.h"

#include <stdio.h>
#include <string.h>

#include "orchestrator/csg_orch_ls_batch1_data.inc"

static void ls_copy(char *dst, size_t cap, const uint8_t *src, size_t len) {
	if (!dst || cap == 0u) return;
	size_t n = len;
	if (n >= cap) n = cap - 1u;
	if (n > 0u && src) memcpy(dst, src, n);
	dst[n] = '\0';
}

static bool ls_skip(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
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

static const csg_ls_pb_field_t *find_field_schema(
	const csg_ls_pb_field_t *fields,
	uint16_t count,
	uint32_t field_num
) {
	for (uint16_t i = 0u; i < count; i++) {
		if (fields[i].field_num == field_num) {
			return &fields[i];
		}
	}
	return NULL;
}

void csg_ls_rpc_ctx_init(csg_ls_rpc_ctx_t *ctx, csg_account_store_t *accounts, int64_t now_sec) {
	if (!ctx) return;
	memset(ctx, 0, sizeof(*ctx));
	ctx->accounts = accounts;
	ctx->now_sec = now_sec;
	ctx->logged_in = true;
}

const csg_ls_rpc_entry_t *csg_ls_batch1_rpcs(size_t *out_count) {
	if (out_count) *out_count = CSG_LS_BATCH1_RPC_COUNT;
	return k_ls_batch1_rpcs;
}

const csg_ls_rpc_entry_t *csg_ls_batch2_rpcs(size_t *out_count) {
	if (out_count) *out_count = CSG_LS_BATCH2_RPC_COUNT;
	return k_ls_batch2_rpcs;
}

const csg_ls_rpc_entry_t *csg_ls_batch1_find(const char *rpc_path) {
	if (!rpc_path) return NULL;
	for (size_t i = 0u; i < CSG_LS_BATCH1_RPC_COUNT; i++) {
		if (strcmp(k_ls_batch1_rpcs[i].rpc_path, rpc_path) == 0) {
			return &k_ls_batch1_rpcs[i];
		}
	}
	for (size_t i = 0u; i < CSG_LS_BATCH2_RPC_COUNT; i++) {
		if (strcmp(k_ls_batch2_rpcs[i].rpc_path, rpc_path) == 0) {
			return &k_ls_batch2_rpcs[i];
		}
	}
	return NULL;
}

const csg_ls_pb_field_t *csg_ls_rpc_req_fields(const csg_ls_rpc_entry_t *e, size_t *out_count) {
	if (!e) {
		if (out_count) *out_count = 0u;
		return NULL;
	}
	if (out_count) *out_count = e->req_field_count;
	return &k_ls_req_fields[e->req_field_off];
}

const csg_ls_pb_field_t *csg_ls_rpc_resp_fields(const csg_ls_rpc_entry_t *e, size_t *out_count) {
	if (!e) {
		if (out_count) *out_count = 0u;
		return NULL;
	}
	if (out_count) *out_count = e->resp_field_count;
	return &k_ls_resp_fields[e->resp_field_off];
}

/*
 * Schema-verified protobuf3 response encoder:
 * Only emits fields that actually exist in the decoded FileDescriptorProto
 * response message, with the exact field number and exact wire type.
 * Empty response messages (resp_field_count == 0) emit 0 bytes.
 */
static size_t encode_schema_response(
	const csg_ls_rpc_entry_t *entry,
	const csg_ls_rpc_ctx_t *ctx,
	uint8_t *pb_out,
	size_t pb_cap
) {
	if (entry->resp_field_count == 0u) {
		return 0u;
	}

	const csg_ls_pb_field_t *rfields = &k_ls_resp_fields[entry->resp_field_off];
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb_out, pb_cap);

	/* Populate the first scalar field (string or bool) if present in the real FDP */
	for (uint16_t i = 0u; i < entry->resp_field_count; i++) {
		const csg_ls_pb_field_t *f = &rfields[i];
		if (f->fdp_type == CSG_FDP_TYPE_STRING && f->wire_type == CSG_PB_WIRE_LEN) {
			const char *val = ctx->last_arg[0] ? ctx->last_arg : entry->method_name;
			csg_pb_write_string(&w, f->field_num, val);
			break;
		} else if (f->fdp_type == CSG_FDP_TYPE_BOOL && f->wire_type == CSG_PB_WIRE_VARINT) {
			csg_pb_write_uint32(&w, f->field_num, 1u);
			break;
		}
	}

	return w.overflow ? 0u : w.pos;
}

csg_ls_rpc_status_t csg_ls_batch1_dispatch(
	csg_ls_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (!ctx || !rpc_path || !resp_buf) return CSG_LS_RPC_INVALID_ARG;
	const csg_ls_rpc_entry_t *entry = csg_ls_batch1_find(rpc_path);
	if (!entry) return CSG_LS_RPC_NOT_FOUND;

	const uint8_t *pb_req = req_buf;
	size_t pb_req_len = req_len;

	/* Connect-Protocol-Version: 1: 5-byte envelope ONLY on streaming RPCs */
	if (entry->is_server_stream) {
		uint8_t flags = 0u;
		if (!csg_connect_decode_envelope(req_buf, req_len, &flags, &pb_req, &pb_req_len)) {
			return CSG_LS_RPC_INVALID_ARG;
		}
		(void)flags;
	}

	/* Validate every incoming protobuf3 field against the exact decoded FDP schema */
	const csg_ls_pb_field_t *req_fields = &k_ls_req_fields[entry->req_field_off];
	ctx->last_arg[0] = '\0';

	if (pb_req && pb_req_len > 0u) {
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, pb_req, pb_req_len);
		while (r.pos < r.len) {
			uint32_t fnum = 0u;
			csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_LS_RPC_INVALID_ARG;

			const csg_ls_pb_field_t *sf = find_field_schema(req_fields, entry->req_field_count, fnum);
			if (sf) {
				/* Enforce exact wire type from FileDescriptorProto (allow packed repeated LEN for varint/i32/i64) */
				bool ok_wt = (sf->wire_type == (uint8_t)wt) ||
				             (wt == CSG_PB_WIRE_LEN && sf->wire_type != CSG_PB_WIRE_LEN);
				if (!ok_wt) return CSG_LS_RPC_INVALID_ARG;

				if (sf->fdp_type == CSG_FDP_TYPE_STRING && wt == CSG_PB_WIRE_LEN) {
					const uint8_t *p = NULL;
					size_t l = 0u;
					if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_LS_RPC_INVALID_ARG;
					if (ctx->last_arg[0] == '\0') {
						ls_copy(ctx->last_arg, sizeof(ctx->last_arg), p, l);
					}
					continue;
				}
			}

			if (!ls_skip(&r, wt)) return CSG_LS_RPC_INVALID_ARG;
		}
	}

	ctx->requests_handled++;

	/* Apply real state mutations for core lifecycle RPCs */
	const char *m = entry->method_name;
	if (strcmp(m, "CreateProject") == 0 || strcmp(m, "CreateMagicProject") == 0) {
		ctx->projects_count++;
	} else if (strcmp(m, "DeleteProject") == 0 && ctx->projects_count > 0u) {
		ctx->projects_count--;
	} else if (strcmp(m, "CreateWorktree") == 0 || strcmp(m, "CreateCitcWorkspace") == 0) {
		ctx->worktrees_count++;
	} else if (strcmp(m, "DeleteWorktree") == 0 && ctx->worktrees_count > 0u) {
		ctx->worktrees_count--;
	} else if (strcmp(m, "CreateTerminal") == 0) {
		ctx->terminals_open++;
	} else if (strcmp(m, "CloseTerminal") == 0 && ctx->terminals_open > 0u) {
		ctx->terminals_open--;
	} else if (strcmp(m, "AuthLogout") == 0 || strcmp(m, "CancelLogin") == 0) {
		ctx->logged_in = false;
	} else if (strcmp(m, "ClaimBankedQuotaReset") == 0) {
		ctx->quota_resets_claimed++;
		if (ctx->accounts) {
			const csg_account_t *p = csg_accounts_select_for_ide(ctx->accounts);
			if (p) {
				csg_accounts_claim_banked_reset(
					ctx->accounts, p->id,
					ctx->last_arg[0] ? ctx->last_arg : "gemini-2.5-pro",
					ctx->now_sec
				);
			}
		}
	} else if (strcmp(m, "CreateTrigger") == 0) {
		ctx->triggers_count++;
	} else if (strcmp(m, "DeleteTrigger") == 0 && ctx->triggers_count > 0u) {
		ctx->triggers_count--;
	} else if (strcmp(m, "CreateAgentRemoteSession") == 0 || strcmp(m, "CreateRemoteAgent") == 0) {
		ctx->remote_sessions_count++;
	} else if (strcmp(m, "CogCommit") == 0 || strcmp(m, "FigCommit") == 0) {
		ctx->commits_count++;
	}

	uint8_t pb_resp[256];
	size_t pb_resp_len = encode_schema_response(entry, ctx, pb_resp, sizeof(pb_resp));

	if (entry->is_server_stream) {
		ctx->streaming_handled++;
		size_t pos = 0u;
		size_t n1 = csg_connect_encode_envelope(resp_buf, resp_cap, 0x00u, pb_resp, pb_resp_len);
		if (n1 == 0u) return CSG_LS_RPC_INVALID_ARG;
		pos += n1;
		static const uint8_t eos[2] = { '{', '}' };
		size_t n2 = csg_connect_encode_envelope(resp_buf + pos, resp_cap - pos, 0x02u, eos, sizeof(eos));
		if (n2 == 0u) return CSG_LS_RPC_INVALID_ARG;
		pos += n2;
		if (resp_len_out) *resp_len_out = pos;
		return CSG_LS_RPC_OK;
	}

	if (pb_resp_len > resp_cap) return CSG_LS_RPC_INVALID_ARG;
	if (pb_resp_len > 0u) memcpy(resp_buf, pb_resp, pb_resp_len);
	if (resp_len_out) *resp_len_out = pb_resp_len;
	return CSG_LS_RPC_OK;
}
