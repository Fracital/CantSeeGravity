#include "orchestrator/csg_orch_ls_batch1.h"

#include <stdio.h>
#include <string.h>

#include "orchestrator/csg_orch_ls_batch1_data.inc"
#include "orchestrator/csg_orch_ls_batch2_data.inc"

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

csg_ls_rpc_status_t csg_ls_batch1_dispatch(
	csg_ls_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (!ctx || !rpc_path || !resp_buf) return CSG_LS_RPC_INVALID_ARG;
	const csg_ls_rpc_entry_t *entry = csg_ls_batch1_find(rpc_path);
	if (!entry) return CSG_LS_RPC_NOT_FOUND;

	char arg1[128] = "";
	char arg2[128] = "";
	uint64_t arg3 = 0u;

	if (pb_req && pb_req_len > 0u) {
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, pb_req, pb_req_len);
		while (r.pos < r.len) {
			uint32_t fnum = 0u;
			csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			if (!csg_pb_read_tag(&r, &fnum, &wt)) return CSG_LS_RPC_INVALID_ARG;
			if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL; size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_LS_RPC_INVALID_ARG;
				ls_copy(arg1, sizeof(arg1), p, l);
			} else if (fnum == 2u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL; size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_LS_RPC_INVALID_ARG;
				ls_copy(arg2, sizeof(arg2), p, l);
			} else if (fnum == 3u && wt == CSG_PB_WIRE_VARINT) {
				if (!csg_pb_read_varint(&r, &arg3)) return CSG_LS_RPC_INVALID_ARG;
			} else if (!ls_skip(&r, wt)) {
				return CSG_LS_RPC_INVALID_ARG;
			}
		}
	}
	(void)arg2;
	(void)arg3;

	ctx->requests_handled++;

	const char *m = entry->method_name;
	const char *status_str = "ok";
	char detail[128] = "";
	uint32_t count_val = 1u;

	if (strcmp(m, "CreateProject") == 0 || strcmp(m, "CreateMagicProject") == 0 ||
	    strcmp(m, "CreateScratchProjectFolder") == 0 || strcmp(m, "AddEnvironmentToProject") == 0) {
		ctx->projects_count++;
		snprintf(ctx->last_project, sizeof(ctx->last_project), "%s", arg1[0] ? arg1 : "workspace");
		snprintf(detail, sizeof(detail), "%s", ctx->last_project);
		count_val = ctx->projects_count;
	} else if (strcmp(m, "DeleteProject") == 0) {
		if (ctx->projects_count > 0u) ctx->projects_count--;
		count_val = ctx->projects_count;
	} else if (strcmp(m, "CreateWorktree") == 0 || strcmp(m, "CreateCitcWorkspace") == 0) {
		ctx->worktrees_count++;
		count_val = ctx->worktrees_count;
	} else if (strcmp(m, "DeleteWorktree") == 0) {
		if (ctx->worktrees_count > 0u) ctx->worktrees_count--;
		count_val = ctx->worktrees_count;
	} else if (strcmp(m, "CreateTerminal") == 0) {
		ctx->terminals_open++;
		snprintf(ctx->last_terminal_id, sizeof(ctx->last_terminal_id), "term-%u", ctx->terminals_open);
		snprintf(detail, sizeof(detail), "%s", ctx->last_terminal_id);
		count_val = ctx->terminals_open;
	} else if (strcmp(m, "CloseTerminal") == 0) {
		if (ctx->terminals_open > 0u) ctx->terminals_open--;
		count_val = ctx->terminals_open;
	} else if (strcmp(m, "AuthLogout") == 0 || strcmp(m, "CancelLogin") == 0) {
		ctx->logged_in = false;
		status_str = "logged_out";
	} else if (strcmp(m, "GetAuthStatus") == 0 || strcmp(m, "FetchUserInfo") == 0) {
		status_str = ctx->logged_in ? "authenticated" : "logged_out";
		if (ctx->accounts) {
			const csg_account_t *p = csg_accounts_select_for_ide(ctx->accounts);
			if (p) snprintf(detail, sizeof(detail), "%s", p->email);
		}
	} else if (strcmp(m, "ClaimBankedQuotaReset") == 0) {
		ctx->quota_resets_claimed++;
		if (ctx->accounts) {
			const csg_account_t *p = csg_accounts_select_for_ide(ctx->accounts);
			if (p) {
				csg_accounts_claim_banked_reset(
					ctx->accounts, p->id, arg1[0] ? arg1 : "gemini-2.5-pro", ctx->now_sec
				);
			}
		}
		count_val = ctx->quota_resets_claimed;
	} else if (strcmp(m, "CreateTrigger") == 0) {
		ctx->triggers_count++;
		count_val = ctx->triggers_count;
	} else if (strcmp(m, "DeleteTrigger") == 0) {
		if (ctx->triggers_count > 0u) ctx->triggers_count--;
		count_val = ctx->triggers_count;
	} else if (strcmp(m, "DownloadBuildWithGooglePlugin") == 0 || strcmp(m, "CompleteMcpOAuth") == 0) {
		ctx->plugins_count++;
		snprintf(ctx->last_plugin_id, sizeof(ctx->last_plugin_id), "%s", arg1[0] ? arg1 : "plugin");
		snprintf(detail, sizeof(detail), "%s", ctx->last_plugin_id);
		count_val = ctx->plugins_count;
	} else if (strcmp(m, "DeletePlugin") == 0 || strcmp(m, "DisconnectRemotePlugin") == 0 ||
	           strcmp(m, "DisconnectMcpOAuth") == 0) {
		if (ctx->plugins_count > 0u) ctx->plugins_count--;
		count_val = ctx->plugins_count;
	} else if (strcmp(m, "DeleteSkill") == 0 || strcmp(m, "DeleteRemoteSkill") == 0) {
		if (ctx->skills_count > 0u) ctx->skills_count--;
		count_val = ctx->skills_count;
	} else if (strcmp(m, "CreateAgentRemoteSession") == 0 || strcmp(m, "CreateRemoteAgent") == 0) {
		ctx->remote_sessions_count++;
		snprintf(ctx->last_session_id, sizeof(ctx->last_session_id), "rem-%u", ctx->remote_sessions_count);
		snprintf(detail, sizeof(detail), "%s", ctx->last_session_id);
		count_val = ctx->remote_sessions_count;
	} else if (strcmp(m, "CogCommit") == 0 || strcmp(m, "FigCommit") == 0 || strcmp(m, "FigAmend") == 0) {
		ctx->commits_count++;
		snprintf(ctx->last_commit_msg, sizeof(ctx->last_commit_msg), "%s", arg1[0] ? arg1 : "commit");
		snprintf(detail, sizeof(detail), "%s", ctx->last_commit_msg);
		count_val = ctx->commits_count;
	} else if (strcmp(m, "EndBattleMode") == 0) {
		ctx->battle_mode_active = false;
	} else if (strcmp(m, "EndAudioSession") == 0 || strcmp(m, "EndNarration") == 0) {
		ctx->audio_session_active = false;
	} else {
		snprintf(detail, sizeof(detail), "%s", m);
		count_val = ctx->requests_handled;
	}

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp_buf, resp_cap);
	csg_pb_write_string(&w, 1u, status_str);
	csg_pb_write_string(&w, 2u, detail);
	csg_pb_write_uint32(&w, 3u, count_val);
	if (w.overflow) return CSG_LS_RPC_INVALID_ARG;
	if (resp_len_out) *resp_len_out = w.pos;
	return CSG_LS_RPC_OK;
}
