#include "orchestrator/csg_orch_ls_batch1.h"

#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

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

static bool ls_write_varint_field(csg_pb_writer_t *w, uint32_t field_num, uint64_t v) {
	return csg_pb_write_tag(w, field_num, CSG_PB_WIRE_VARINT) && csg_pb_write_varint(w, v);
}

static bool ls_write_bytes(csg_pb_writer_t *w, uint32_t field_num, const uint8_t *data, size_t len) {
	if (!csg_pb_write_tag(w, field_num, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (len > 0u) {
		if (w->pos + len > w->cap) {
			w->overflow = true;
			return false;
		}
		memcpy(w->buf + w->pos, data, len);
		w->pos += len;
	}
	return true;
}

static bool ls_has_active_auth(const csg_ls_rpc_ctx_t *ctx, const csg_account_t **out_pri) {
	const csg_account_t *pri = ctx->accounts ? csg_accounts_select_for_ide(ctx->accounts) : NULL;
	if (out_pri) *out_pri = pri;
	if (!ctx->logged_in) return false;
	if (ctx->accounts) return (pri != NULL && pri->state == CSG_ACCT_ACTIVE);
	return true;
}

static bool ls_is_paid_tier(const char *plan_tier) {
	if (!plan_tier || !plan_tier[0]) return false;
	if (strcmp(plan_tier, "free") == 0 || strcmp(plan_tier, "Free") == 0) return false;
	return true;
}

static bool ls_write_mendel_flag(csg_pb_writer_t *ew, const char *key, bool enabled) {
	uint8_t entry_buf[128];
	csg_pb_writer_t kw;
	csg_pb_writer_init(&kw, entry_buf, sizeof(entry_buf));
	if (!csg_pb_write_string(&kw, 1u, key)) return false;
	if (!ls_write_varint_field(&kw, 2u, enabled ? 1u : 0u)) return false;
	return !kw.overflow && ls_write_bytes(ew, 1u, entry_buf, kw.pos);
}

static size_t ls_read_file_capped(const char *path, char *out, size_t cap) {
	if (!path || !out || cap == 0u) return 0u;
	FILE *f = fopen(path, "rb");
	if (!f) {
		out[0] = '\0';
		return 0u;
	}
	size_t n = fread(out, 1u, cap - 1u, f);
	fclose(f);
	out[n] = '\0';
	return n;
}

static void ls_trim_crlf(char *s) {
	if (!s) return;
	size_t n = strlen(s);
	while (n > 0u && (s[n - 1u] == '\n' || s[n - 1u] == '\r' || s[n - 1u] == ' ' || s[n - 1u] == '\t')) {
		s[--n] = '\0';
	}
}

static void ls_extract_frontmatter_field(
	const char *text,
	const char *key,
	char *out,
	size_t cap
) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	if (!text || !key) return;
	size_t klen = strlen(key);
	const char *p = text;
	if (strncmp(p, "---", 3u) == 0) {
		p = strchr(p, '\n');
		if (!p) return;
		p++;
		while (*p && strncmp(p, "---", 3u) != 0) {
			const char *nl = strchr(p, '\n');
			size_t llen = nl ? (size_t)(nl - p) : strlen(p);
			if (llen > klen && strncmp(p, key, klen) == 0 && p[klen] == ':') {
				const char *v = p + klen + 1u;
				while (v < p + llen && (*v == ' ' || *v == '\t' || *v == '"' || *v == '\'')) v++;
				size_t vl = (size_t)((p + llen) - v);
				if (vl >= cap) vl = cap - 1u;
				memcpy(out, v, vl);
				out[vl] = '\0';
				ls_trim_crlf(out);
				size_t ol = strlen(out);
				if (ol > 0u && (out[ol - 1u] == '"' || out[ol - 1u] == '\'')) out[ol - 1u] = '\0';
				return;
			}
			if (!nl) break;
			p = nl + 1u;
		}
	}
}

static bool ls_is_dir(const char *path) {
	struct stat st;
	return path && stat(path, &st) == 0 && S_ISDIR(st.st_mode);
}

static bool ls_is_file(const char *path) {
	struct stat st;
	return path && stat(path, &st) == 0 && S_ISREG(st.st_mode);
}

static bool ls_has_suffix(const char *name, const char *suffix) {
	if (!name || !suffix) return false;
	size_t nl = strlen(name);
	size_t sl = strlen(suffix);
	return nl >= sl && strcmp(name + (nl - sl), suffix) == 0;
}

static void ls_encode_rule_file(csg_pb_writer_t *w, const char *path, const char *scope, size_t *budget) {
	if (!path || !budget || *budget < 128u) return;
	if (!ls_is_file(path)) return;
	char raw[2048];
	size_t max_read = *budget < sizeof(raw) ? *budget : sizeof(raw);
	size_t n = ls_read_file_capped(path, raw, max_read);
	uint8_t item[2560];
	csg_pb_writer_t iw;
	csg_pb_writer_init(&iw, item, sizeof(item));
	csg_pb_write_string(&iw, 1u, path);
	if (n > 0u) csg_pb_write_string(&iw, 2u, raw);
	if (scope) csg_pb_write_string(&iw, 3u, scope);
	if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
		if (ls_write_bytes(w, 2u, item, iw.pos)) {
			*budget = (*budget > iw.pos) ? (*budget - iw.pos) : 0u;
		}
	}
}

static void ls_scan_rules_dir(csg_pb_writer_t *w, const char *dir_path, const char *scope, size_t *budget) {
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && *budget >= 256u) {
		if (ent->d_name[0] == '.') continue;
		if (!ls_has_suffix(ent->d_name, ".md")) continue;
		char full[1024];
		int flen = snprintf(full, sizeof(full), "%s/%s", dir_path, ent->d_name);
		if (flen < 0 || (size_t)flen >= sizeof(full)) continue;
		ls_encode_rule_file(w, full, scope, budget);
	}
	closedir(d);
}

static void ls_scan_skills_dir(csg_pb_writer_t *w, const char *dir_path, const char *scope) {
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL) {
		if (ent->d_name[0] == '.') continue;
		char skill_md[1024];
		int slen = snprintf(skill_md, sizeof(skill_md), "%s/%s/SKILL.md", dir_path, ent->d_name);
		if (slen < 0 || (size_t)slen >= sizeof(skill_md)) continue;
		if (!ls_is_file(skill_md)) continue;
		char fm[1024];
		ls_read_file_capped(skill_md, fm, sizeof(fm));
		char name[260];
		char desc[256];
		ls_extract_frontmatter_field(fm, "name", name, sizeof(name));
		ls_extract_frontmatter_field(fm, "description", desc, sizeof(desc));
		if (!name[0]) snprintf(name, sizeof(name), "%s", ent->d_name);

		uint8_t item[1536];
		csg_pb_writer_t iw;
		csg_pb_writer_init(&iw, item, sizeof(item));
		csg_pb_write_string(&iw, 1u, name);
		if (desc[0]) csg_pb_write_string(&iw, 2u, desc);
		csg_pb_write_string(&iw, 3u, skill_md);
		if (scope) csg_pb_write_string(&iw, 4u, scope);
		if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
			ls_write_bytes(w, 1u, item, iw.pos);
		}
	}
	closedir(d);
}

static void ls_scan_workflows_dir(csg_pb_writer_t *w, const char *dir_path, const char *scope) {
	DIR *d = opendir(dir_path);
	if (!d) return;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL) {
		if (ent->d_name[0] == '.') continue;
		if (!ls_has_suffix(ent->d_name, ".md")) continue;
		char full[1024];
		int flen = snprintf(full, sizeof(full), "%s/%s", dir_path, ent->d_name);
		if (flen < 0 || (size_t)flen >= sizeof(full)) continue;
		if (!ls_is_file(full)) continue;
		char stem[260];
		size_t sl = strlen(ent->d_name);
		if (sl > 3u) sl -= 3u;
		if (sl >= sizeof(stem)) sl = sizeof(stem) - 1u;
		memcpy(stem, ent->d_name, sl);
		stem[sl] = '\0';

		char preview[512];
		ls_read_file_capped(full, preview, sizeof(preview));
		char desc[256];
		ls_extract_frontmatter_field(preview, "description", desc, sizeof(desc));

		uint8_t item[1536];
		csg_pb_writer_t iw;
		csg_pb_writer_init(&iw, item, sizeof(item));
		csg_pb_write_string(&iw, 1u, stem);
		if (desc[0]) csg_pb_write_string(&iw, 2u, desc);
		csg_pb_write_string(&iw, 3u, full);
		if (scope) csg_pb_write_string(&iw, 4u, scope);
		if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
			ls_write_bytes(w, 2u, item, iw.pos);
		}
	}
	closedir(d);
}

static bool ls_is_agent_disabled(const csg_ls_rpc_ctx_t *ctx, const char *agent_id) {
	if (!ctx || !agent_id || !agent_id[0]) return false;
	for (uint32_t i = 0u; i < ctx->disabled_agent_count && i < CSG_LS_MAX_DISABLED_AGENTS; i++) {
		if (strcmp(ctx->disabled_agents[i], agent_id) == 0) {
			return true;
		}
	}
	return false;
}

static void ls_set_agent_disabled(csg_ls_rpc_ctx_t *ctx, const char *agent_id, bool disabled) {
	if (!ctx || !agent_id || !agent_id[0]) return;
	for (uint32_t i = 0u; i < ctx->disabled_agent_count && i < CSG_LS_MAX_DISABLED_AGENTS; i++) {
		if (strcmp(ctx->disabled_agents[i], agent_id) == 0) {
			if (!disabled) {
				uint32_t last = ctx->disabled_agent_count - 1u;
				if (i != last) {
					memcpy(ctx->disabled_agents[i], ctx->disabled_agents[last], sizeof(ctx->disabled_agents[i]));
				}
				ctx->disabled_agents[last][0] = '\0';
				ctx->disabled_agent_count--;
			}
			return;
		}
	}
	if (disabled && ctx->disabled_agent_count < CSG_LS_MAX_DISABLED_AGENTS) {
		size_t n = strlen(agent_id);
		if (n >= sizeof(ctx->disabled_agents[0])) n = sizeof(ctx->disabled_agents[0]) - 1u;
		memcpy(ctx->disabled_agents[ctx->disabled_agent_count], agent_id, n);
		ctx->disabled_agents[ctx->disabled_agent_count][n] = '\0';
		ctx->disabled_agent_count++;
	}
}

static void ls_record_dismissed_nux(csg_ls_rpc_ctx_t *ctx, const char *event_id) {
	if (!ctx) return;
	ctx->nux_events_dismissed++;
	if (!event_id || !event_id[0]) return;
	size_t n = strlen(event_id);
	if (n >= sizeof(ctx->last_dismissed_nux)) n = sizeof(ctx->last_dismissed_nux) - 1u;
	memcpy(ctx->last_dismissed_nux, event_id, n);
	ctx->last_dismissed_nux[n] = '\0';
	uint32_t slot = (ctx->nux_events_dismissed - 1u) % CSG_LS_MAX_DISMISSED_NUX;
	memcpy(ctx->dismissed_nux_ids[slot], ctx->last_dismissed_nux, n + 1u);
}

static bool ls_is_safe_skill_name(const char *name) {
	if (!name || !name[0]) return false;
	if (strstr(name, "..") != NULL) return false;
	if (strchr(name, '/') != NULL || strchr(name, '\\') != NULL) return false;
	return true;
}

static bool ls_resolve_user_skill_path(const char *name, char *out, size_t cap) {
	if (!out || cap == 0u || !ls_is_safe_skill_name(name)) {
		if (out && cap > 0u) out[0] = '\0';
		return false;
	}
	int n = snprintf(out, cap, ".agent/skills/%s/SKILL.md", name);
	if (n > 0 && (size_t)n < cap && ls_is_file(out)) return true;
	const char *home = getenv("HOME");
	if (home && home[0]) {
		n = snprintf(out, cap, "%s/.gemini/skills/%s/SKILL.md", home, name);
		if (n > 0 && (size_t)n < cap && ls_is_file(out)) return true;
	}
	out[0] = '\0';
	return false;
}

static uint32_t ls_scan_scripts_dir(
	csg_pb_writer_t *w,
	const char *dir_path,
	uint32_t count,
	uint32_t max_count
) {
	if (!dir_path || count >= max_count) return count;
	DIR *d = opendir(dir_path);
	if (!d) return count;
	struct dirent *ent;
	while ((ent = readdir(d)) != NULL && count < max_count) {
		if (ent->d_name[0] == '.') continue;
		if (!ls_has_suffix(ent->d_name, ".sh") &&
		    !ls_has_suffix(ent->d_name, ".py") &&
		    !ls_has_suffix(ent->d_name, ".mjs") &&
		    !ls_has_suffix(ent->d_name, ".js") &&
		    !ls_has_suffix(ent->d_name, ".c")) {
			continue;
		}
		char full[1024];
		int flen = snprintf(full, sizeof(full), "%s/%s", dir_path, ent->d_name);
		if (flen < 0 || (size_t)flen >= sizeof(full)) continue;
		if (!ls_is_file(full)) continue;
		uint8_t item[1408];
		csg_pb_writer_t iw;
		csg_pb_writer_init(&iw, item, sizeof(item));
		csg_pb_write_string(&iw, 1u, ent->d_name);
		csg_pb_write_string(&iw, 2u, full);
		if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
			if (ls_write_bytes(w, 1u, item, iw.pos)) {
				count++;
			}
		}
	}
	closedir(d);
	return count;
}

static bool ls_check_devtools_port_file(const char *path) {
	if (!path || !path[0] || !ls_is_file(path)) return false;
	char buf[128];
	size_t n = ls_read_file_capped(path, buf, sizeof(buf));
	if (n == 0u) return false;
	char *endp = NULL;
	long port = strtol(buf, &endp, 10);
	return (endp != buf && port > 0 && port <= 65535);
}

static void ls_read_git_branch(char *out, size_t cap) {
	if (!out || cap == 0u) return;
	out[0] = '\0';
	char head[256];
	if (ls_read_file_capped(".git/HEAD", head, sizeof(head)) == 0u) return;
	ls_trim_crlf(head);
	static const char k_ref_prefix[] = "ref: refs/heads/";
	size_t plen = sizeof(k_ref_prefix) - 1u;
	if (strncmp(head, k_ref_prefix, plen) == 0) {
		ls_copy(out, cap, (const uint8_t *)(head + plen), strlen(head + plen));
	} else if (head[0]) {
		size_t n = strlen(head);
		if (n > 7u) n = 7u;
		ls_copy(out, cap, (const uint8_t *)head, n);
	}
}

static void ls_sanitize_slug(const char *src, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	size_t j = 0u;
	bool prev_dash = true;
	if (src) {
		for (size_t i = 0u; src[i] != '\0' && j + 1u < cap; i++) {
			unsigned char c = (unsigned char)src[i];
			if (c >= 'A' && c <= 'Z') c = (unsigned char)(c + ('a' - 'A'));
			if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
				out[j++] = (char)c;
				prev_dash = false;
			} else if (!prev_dash && j + 1u < cap) {
				out[j++] = '-';
				prev_dash = true;
			}
		}
	}
	while (j > 0u && out[j - 1u] == '-') j--;
	if (j == 0u) {
		snprintf(out, cap, "csg-env");
	} else {
		out[j] = '\0';
	}
}

static bool ls_is_safe_media_path(const char *name) {
	if (!name || !name[0]) return false;
	if (strstr(name, "..") != NULL) return false;
	if (strchr(name, '\\') != NULL) return false;
	if (name[0] == '/') return false;
	return true;
}

static bool ls_resolve_media_artifact_path(const char *name, char *out, size_t cap) {
	if (!out || cap == 0u || !ls_is_safe_media_path(name)) {
		if (out && cap > 0u) out[0] = '\0';
		return false;
	}
	if (ls_is_file(name)) {
		ls_copy(out, cap, (const uint8_t *)name, strlen(name));
		return true;
	}
	int n = snprintf(out, cap, ".agent/media/%s", name);
	if (n > 0 && (size_t)n < cap && ls_is_file(out)) return true;
	n = snprintf(out, cap, ".agents/media/%s", name);
	if (n > 0 && (size_t)n < cap && ls_is_file(out)) return true;
	out[0] = '\0';
	return false;
}

static void ls_json_escape_copy(const char *src, char *out, size_t cap) {
	if (!out || cap == 0u) return;
	size_t j = 0u;
	if (src) {
		for (size_t i = 0u; src[i] != '\0' && j + 2u < cap; i++) {
			unsigned char c = (unsigned char)src[i];
			if (c == '"' || c == '\\') {
				if (j + 2u >= cap) break;
				out[j++] = '\\';
				out[j++] = (char)c;
			} else if (c >= 0x20u && c < 0x7fu) {
				out[j++] = (char)c;
			}
		}
	}
	out[j] = '\0';
}

static csg_ls_remote_session_t *ls_find_remote_session(csg_ls_rpc_ctx_t *ctx, const char *id) {
	if (!ctx || ctx->remote_session_slots == 0u) return NULL;
	if (id && id[0]) {
		for (uint32_t i = 0u; i < ctx->remote_session_slots && i < CSG_LS_MAX_REMOTE_SESSIONS; i++) {
			if (strcmp(ctx->remote_sessions[i].id, id) == 0) {
				return &ctx->remote_sessions[i];
			}
		}
	}
	uint32_t last = (ctx->remote_session_slots - 1u) % CSG_LS_MAX_REMOTE_SESSIONS;
	return &ctx->remote_sessions[last];
}

static const csg_ls_remote_session_t *ls_find_remote_session_const(const csg_ls_rpc_ctx_t *ctx, const char *id) {
	if (!ctx || ctx->remote_session_slots == 0u) return NULL;
	if (id && id[0]) {
		for (uint32_t i = 0u; i < ctx->remote_session_slots && i < CSG_LS_MAX_REMOTE_SESSIONS; i++) {
			if (strcmp(ctx->remote_sessions[i].id, id) == 0) {
				return &ctx->remote_sessions[i];
			}
		}
	}
	uint32_t last = (ctx->remote_session_slots - 1u) % CSG_LS_MAX_REMOTE_SESSIONS;
	return &ctx->remote_sessions[last];
}

static void ls_set_mcp_oauth_connected(csg_ls_rpc_ctx_t *ctx, const char *provider, bool connected) {
	if (!ctx) return;
	const char *p = (provider && provider[0]) ? provider : "default";
	for (uint32_t i = 0u; i < ctx->mcp_oauth_connected_count && i < CSG_LS_MAX_MCP_OAUTH; i++) {
		if (strcmp(ctx->mcp_oauth_connected[i], p) == 0) {
			if (!connected) {
				uint32_t last = ctx->mcp_oauth_connected_count - 1u;
				if (i != last) {
					memcpy(ctx->mcp_oauth_connected[i], ctx->mcp_oauth_connected[last], sizeof(ctx->mcp_oauth_connected[i]));
				}
				ctx->mcp_oauth_connected[last][0] = '\0';
				ctx->mcp_oauth_connected_count--;
			}
			return;
		}
	}
	if (connected && ctx->mcp_oauth_connected_count < CSG_LS_MAX_MCP_OAUTH) {
		ls_copy(ctx->mcp_oauth_connected[ctx->mcp_oauth_connected_count],
		        sizeof(ctx->mcp_oauth_connected[0]),
		        (const uint8_t *)p, strlen(p));
		ctx->mcp_oauth_connected_count++;
	}
}

static bool ls_resolve_plugin_dir(const char *name, char *out, size_t cap) {
	if (!out || cap == 0u || !ls_is_safe_skill_name(name)) {
		if (out && cap > 0u) out[0] = '\0';
		return false;
	}
	const char *home = getenv("HOME");
	if (home && home[0]) {
		int n = snprintf(out, cap, "%s/.gemini/config/plugins/%s", home, name);
		if (n > 0 && (size_t)n < cap && ls_is_dir(out)) return true;
	}
	out[0] = '\0';
	return false;
}

static bool ls_delete_worktree_in_memory(csg_ls_rpc_ctx_t *ctx, const char *key, char *out_name, size_t out_cap) {
	if (!ctx) return false;
	if (key && key[0]) {
		for (uint32_t i = 0u; i < ctx->worktree_slots && i < CSG_LS_MAX_WORKTREES; i++) {
			csg_ls_worktree_t *wt = &ctx->worktrees[i];
			if (!wt->active) continue;
			if (strcmp(wt->id, key) == 0 || strcmp(wt->path, key) == 0) {
				wt->active = false;
				if (ctx->worktrees_count > 0u) ctx->worktrees_count--;
				if (out_name && out_cap > 0u) {
					ls_copy(out_name, out_cap, (const uint8_t *)wt->id, strlen(wt->id));
				}
				return true;
			}
		}
	}
	if (ctx->worktrees_count > 0u) {
		ctx->worktrees_count--;
		if (out_name && out_cap > 0u) {
			const char *label = (key && key[0]) ? key : "worktree";
			ls_copy(out_name, out_cap, (const uint8_t *)label, strlen(label));
		}
		return true;
	}
	if (out_name && out_cap > 0u) {
		ls_copy(out_name, out_cap, (const uint8_t *)"Worktree not found", 18u);
	}
	return false;
}

static uint32_t ls_encode_migration_probe(
	csg_pb_writer_t *w,
	uint32_t field_num,
	const char *name,
	const char *home,
	const char *rel_dir
) {
	char full[512];
	bool detected = false;
	if (home && home[0]) {
		int n = snprintf(full, sizeof(full), "%s/%s", home, rel_dir);
		if (n > 0 && (size_t)n < sizeof(full)) {
			detected = ls_is_dir(full);
		} else {
			full[0] = '\0';
		}
	} else {
		snprintf(full, sizeof(full), "~/%s", rel_dir);
	}
	uint8_t msg[640];
	csg_pb_writer_t mw;
	csg_pb_writer_init(&mw, msg, sizeof(msg));
	csg_pb_write_string(&mw, 1u, name);
	if (full[0]) csg_pb_write_string(&mw, 2u, full);
	ls_write_varint_field(&mw, 3u, detected ? 1u : 0u);
	if (!mw.overflow) ls_write_bytes(w, field_num, msg, mw.pos);
	return detected ? 1u : 0u;
}

/*
 * Real FDP-verified protobuf3 encoders for P0 LS RPCs:
 *   - GetAuthStatusResponse:                 #1 AuthResult (LEN)
 *   - HasAuthTokenResponse:                  #1..#11 scalar flags and session_generation
 *   - GetUserStatusResponse:                 #1 UserStatus (LEN), #2 PlanInfo (LEN)
 *   - GetMendelFlagsResponse:                #1 ExperimentConfig (LEN), #2 webrtc_mesh_ready (VARINT)
 *   - GetAllRulesResponse:                   #2 repeated rule entry (LEN), capped at 24KB
 *   - GetAllSkillsResponse:                  #1 repeated skill entry (LEN)
 *   - GetAllWorkflowsResponse:               #2 repeated workflow entry (LEN)
 *   - GetAvailableModelsResponse:            #1 repeated model descriptor (LEN)
 *   - GetAvailableCascadePluginsResponse:    #1 repeated plugin descriptor (LEN)
 *   - GetCascadeNuxesResponse:               #1 repeated nux entry (LEN, empty)
 *   - GetChatskiNotificationCountResponse:   #1 int32 count, #2 bool has_unread, #3 bool muted
 *   - CancelAgentTurnResponse:               #1 bool cancelled, #2 int32 count, #3 bool still_running
 *   - ForkConversationResponse:              #1 string new_id, #2 string src_id, #4 int32 fork_count
 *   - EnableAgentResponse:                   #1 Agent state message (LEN)
 *   - DisableAgentResponse:                  #1 Agent state message (LEN)
 *   - GetAgentResponse:                      #1 Agent msg (LEN), #2 status enum (VARINT), #3 stats msg (LEN)
 *   - GetAgentScriptsResponse:               #1 repeated script msg (LEN), #2 metadata msg (LEN)
 *   - DeleteSkillResponse:                   #1 bool deleted (VARINT), #2 string message/path (LEN)
 *   - DismissNuxEventResponse:               empty (0 bytes, state recorded in ctx)
 *   - GenerateEnvironmentNameResponse:       #1 string env_name (LEN)
 *   - GenerateCommitMessageResponse:         #2 commit message wrapper (LEN)
 *   - GetCodeActionDiffResponse:             #1 diff msg (LEN)
 *   - GetInputCompletionResponse:            #1 text (LEN), #2 start (VARINT), #3 end (VARINT), #4 source (LEN)
 *   - CheckDevToolsActivePortResponse:       #1 bool active (VARINT)
 *   - GetCascadeTrajectoryGeneratorMetadata: #1 metadata msg (LEN)
 *   - CreateAgentRemoteSessionResponse:      #1 session (LEN), #2 meta (LEN), #3 enum (VARINT), #4 id, #5 url
 *   - GetAgentRemoteSessionResponse:         #1 session (LEN)
 *   - AppendAgentRemoteSessionMessageResp:   #1 msg (LEN), #2 enum (VARINT), #3 msg_id, #4 session_id
 *   - CancelAgentRemoteSessionMessageResp:   empty (0 bytes, state recorded in ctx)
 *   - CreateRemoteAgentResponse:             #1 agent (LEN), #2 agent_id (LEN)
 *   - CallMcpAppToolResponse:                #1 JSON result string (LEN)
 *   - CompleteMcpOAuthResponse:              empty (0 bytes, state recorded in ctx)
 *   - DisconnectMcpOAuthResponse:            empty (0 bytes, state recorded in ctx)
 *   - CreateTrajectoryShareResponse:         #1 share URL/id (LEN)
 *   - DeleteMediaArtifactResponse:           #1 bool deleted (VARINT), #2 path/reason (LEN)
 *   - GetBattleWorktreeDiffResponse:         #1 diff msg (LEN)
 *   - DetectExternalAgentMigrationsResponse: #1 claude (LEN), #2 codex (LEN), #3 summary, #4 cursor, #5 gemini
 *   - ApplyUpdateResponse:                   #1 bool applied (VARINT)
 *   - ClaimBankedQuotaResetResponse:         #1 reset result msg (LEN)
 *   - AuthLogoutResponse:                    empty (0 bytes, logged_in cleared in ctx)
 */
static bool encode_real_ls_response(
	const csg_ls_rpc_entry_t *entry,
	const csg_ls_rpc_ctx_t *ctx,
	csg_pb_writer_t *w
) {
	const char *m = entry->method_name;
	if (strcmp(m, "GetAuthStatus") == 0) {
		const csg_account_t *pri = NULL;
		bool valid = ls_has_active_auth(ctx, &pri);
		uint8_t ar[384];
		csg_pb_writer_t aw;
		csg_pb_writer_init(&aw, ar, sizeof(ar));
		ls_write_varint_field(&aw, 1u, valid ? 1u : 0u);
		if (!valid) {
			csg_pb_write_string(&aw, 2u, "Sign in required");
		} else {
			csg_pb_write_string(&aw, 8u, "https://www.googleapis.com/auth/cloud-platform");
			csg_pb_write_string(&aw, 8u, "https://www.googleapis.com/auth/aicode");
			ls_write_varint_field(&aw, 10u, (pri && pri->is_gcp_tos) ? 1u : 0u);
			ls_write_varint_field(&aw, 18u, 1u);
		}
		ls_write_varint_field(&aw, 19u, valid ? 1u : 0u);
		if (!aw.overflow) ls_write_bytes(w, 1u, ar, aw.pos);
		return true;
	}

	if (strcmp(m, "HasAuthToken") == 0) {
		const csg_account_t *pri = NULL;
		bool has_tok = ls_has_active_auth(ctx, &pri);
		ls_write_varint_field(w, 1u, has_tok ? 1u : 0u);
		ls_write_varint_field(w, 2u, (pri && pri->is_gcp_tos) ? 1u : 0u);
		ls_write_varint_field(w, 8u, 1u);
		ls_write_varint_field(w, 9u, 1u);
		ls_write_varint_field(w, 10u, 0u);
		ls_write_varint_field(w, 11u, has_tok ? 1u : 0u);
		return true;
	}

	if (strcmp(m, "GetUserStatus") == 0) {
		const csg_account_t *pri = NULL;
		bool valid = ls_has_active_auth(ctx, &pri);
		const char *tier = (valid && pri && pri->plan_tier[0]) ? pri->plan_tier : "free";
		bool is_paid = valid && pri && ls_is_paid_tier(tier);

		uint8_t us[320];
		csg_pb_writer_t uw;
		csg_pb_writer_init(&uw, us, sizeof(us));
		ls_write_varint_field(&uw, 1u, is_paid ? 1u : 0u);
		ls_write_varint_field(&uw, 2u, 0u);
		if (valid && pri) {
			if (pri->display_name[0]) csg_pb_write_string(&uw, 3u, pri->display_name);
			if (pri->email[0]) csg_pb_write_string(&uw, 7u, pri->email);
		}
		if (!uw.overflow) ls_write_bytes(w, 1u, us, uw.pos);

		uint8_t pi[128];
		csg_pb_writer_t pw;
		csg_pb_writer_init(&pw, pi, sizeof(pi));
		ls_write_varint_field(&pw, 1u, is_paid ? 1u : 0u);
		csg_pb_write_string(&pw, 2u, tier);
		if (!pw.overflow) ls_write_bytes(w, 2u, pi, pw.pos);
		return true;
	}

	if (strcmp(m, "GetMendelFlags") == 0) {
		const csg_account_t *pri = NULL;
		bool has_auth = ls_has_active_auth(ctx, &pri);
		uint8_t exp_buf[512];
		csg_pb_writer_t ew;
		csg_pb_writer_init(&ew, exp_buf, sizeof(exp_buf));
		ls_write_mendel_flag(&ew, "csg_authenticated", has_auth);
		ls_write_mendel_flag(&ew, "csg_account_store", ctx->accounts != NULL);
		ls_write_mendel_flag(&ew, "csg_has_projects", ctx->projects_count > 0u);
		ls_write_mendel_flag(&ew, "csg_has_worktrees", ctx->worktrees_count > 0u);
		ls_write_mendel_flag(&ew, "csg_has_terminals", ctx->terminals_open > 0u);
		ls_write_mendel_flag(&ew, "csg_has_triggers", ctx->triggers_count > 0u);
		ls_write_mendel_flag(&ew, "csg_has_remote_sessions", ctx->remote_sessions_count > 0u);
		ls_write_mendel_flag(&ew, "csg_streaming_enabled", true);
		if (!ew.overflow) ls_write_bytes(w, 1u, exp_buf, ew.pos);
		ls_write_varint_field(w, 2u, ctx->remote_sessions_count > 0u ? 1u : 0u);
		return true;
	}

	if (strcmp(m, "GetAllRules") == 0) {
		/* Cap total encoded rules payload cleanly at 24KB */
		size_t budget = 24576u;
		ls_encode_rule_file(w, "AGENTS.md", "workspace", &budget);
		ls_scan_rules_dir(w, ".agent/rules", "workspace", &budget);
		ls_scan_rules_dir(w, ".agents/rules", "workspace", &budget);
		const char *home = getenv("HOME");
		if (home && home[0]) {
			char gdir[512];
			snprintf(gdir, sizeof(gdir), "%s/.gemini/rules", home);
			ls_scan_rules_dir(w, gdir, "global", &budget);
		}
		return true;
	}

	if (strcmp(m, "GetAllSkills") == 0) {
		const char *home = getenv("HOME");
		if (home && home[0]) {
			char sdir[512];
			snprintf(sdir, sizeof(sdir), "%s/.gemini/antigravity/builtin/skills", home);
			ls_scan_skills_dir(w, sdir, "builtin");

			char pdir[512];
			snprintf(pdir, sizeof(pdir), "%s/.gemini/config/plugins", home);
			DIR *pd = opendir(pdir);
			if (pd) {
				struct dirent *ent;
				while ((ent = readdir(pd)) != NULL) {
					if (ent->d_name[0] == '.') continue;
					char psdir[1024];
					int plen = snprintf(psdir, sizeof(psdir), "%s/%s/skills", pdir, ent->d_name);
					if (plen > 0 && (size_t)plen < sizeof(psdir) && ls_is_dir(psdir)) {
						ls_scan_skills_dir(w, psdir, ent->d_name);
					}
				}
				closedir(pd);
			}
		}
		return true;
	}

	if (strcmp(m, "GetAllWorkflows") == 0) {
		ls_scan_workflows_dir(w, ".agent/workflows", "workspace");
		const char *home = getenv("HOME");
		if (home && home[0]) {
			char wdir[512];
			snprintf(wdir, sizeof(wdir), "%s/.gemini/workflows", home);
			ls_scan_workflows_dir(w, wdir, "global");
		}
		return true;
	}

	if (strcmp(m, "GetAvailableModels") == 0) {
		static const struct {
			const char *id;
			const char *label;
			const char *provider;
		} k_models[] = {
			{ "gemini-4-neon-medium", "Gemini 4 Neon Medium", "antigravity" },
			{ "gemini-4-carbon", "Gemini 4 Carbon", "antigravity" },
			{ "gemini-4-helium-medium", "Gemini 4 Helium Medium", "gemini-cli" },
			{ "gemini-4-hydrogen-medium", "Gemini 4 Hydrogen Medium", "gemini-cli" },
			{ "claude-sonnet-5-5", "Claude Sonnet 5.5", "claude-code" },
			{ "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash", "Kali Catgirl (MiniMax M3.1 Flash)", "minimax" },
			{ "persona:kali-neon@minimax:MiniMax-M4", "Kali Neon (MiniMax M4)", "minimax" },
			{ "persona:kali-helium@minimax:MiniMax-M3.1-Flash", "Kali Helium (MiniMax M3.1 Flash)", "minimax" }
		};
		for (size_t i = 0u; i < sizeof(k_models) / sizeof(k_models[0]); i++) {
			uint8_t item[256];
			csg_pb_writer_t iw;
			csg_pb_writer_init(&iw, item, sizeof(item));
			csg_pb_write_string(&iw, 1u, k_models[i].id);
			csg_pb_write_string(&iw, 2u, k_models[i].label);
			csg_pb_write_string(&iw, 3u, k_models[i].provider);
			if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
				ls_write_bytes(w, 1u, item, iw.pos);
			}
		}
		return true;
	}

	if (strcmp(m, "GetAvailableCascadePlugins") == 0) {
		const char *home = getenv("HOME");
		if (home && home[0]) {
			char pdir[512];
			snprintf(pdir, sizeof(pdir), "%s/.gemini/config/plugins", home);
			DIR *pd = opendir(pdir);
			if (pd) {
				struct dirent *ent;
				while ((ent = readdir(pd)) != NULL) {
					if (ent->d_name[0] == '.') continue;
					char full[1024];
					int flen = snprintf(full, sizeof(full), "%s/%s", pdir, ent->d_name);
					if (flen < 0 || (size_t)flen >= sizeof(full)) continue;
					if (!ls_is_dir(full)) continue;
					uint8_t item[1536];
					csg_pb_writer_t iw;
					csg_pb_writer_init(&iw, item, sizeof(item));
					csg_pb_write_string(&iw, 1u, ent->d_name);
					csg_pb_write_string(&iw, 2u, ent->d_name);
					csg_pb_write_string(&iw, 3u, full);
					if (!iw.overflow && w->pos + iw.pos + 8u <= w->cap) {
						ls_write_bytes(w, 1u, item, iw.pos);
					}
				}
				closedir(pd);
			}
		}
		return true;
	}

	if (strcmp(m, "GetCascadeNuxes") == 0) {
		return true;
	}

	if (strcmp(m, "GetChatskiNotificationCount") == 0) {
		ls_write_varint_field(w, 1u, (uint64_t)ctx->notification_count);
		ls_write_varint_field(w, 2u, ctx->notification_count > 0u ? 1u : 0u);
		ls_write_varint_field(w, 3u, 0u);
		return true;
	}

	if (strcmp(m, "CancelAgentTurn") == 0) {
		ls_write_varint_field(w, 1u, 1u);
		ls_write_varint_field(w, 2u, (uint64_t)ctx->agent_turns_cancelled);
		ls_write_varint_field(w, 3u, 0u);
		return true;
	}

	if (strcmp(m, "ForkConversation") == 0) {
		char fork_id[160];
		if (ctx->last_arg[0]) {
			snprintf(fork_id, sizeof(fork_id), "%s-fork-%u", ctx->last_arg, ctx->conversations_forked);
		} else {
			snprintf(fork_id, sizeof(fork_id), "fork-%u", ctx->conversations_forked);
		}
		csg_pb_write_string(w, 1u, fork_id);
		if (ctx->last_arg[0]) {
			csg_pb_write_string(w, 2u, ctx->last_arg);
		}
		ls_write_varint_field(w, 4u, (uint64_t)ctx->conversations_forked);
		return true;
	}

	if (strcmp(m, "EnableAgent") == 0 || strcmp(m, "DisableAgent") == 0) {
		const char *agent_id = ctx->last_arg[0] ? ctx->last_arg : "default";
		bool enabled = !ls_is_agent_disabled(ctx, agent_id);
		uint8_t ag[192];
		csg_pb_writer_t aw;
		csg_pb_writer_init(&aw, ag, sizeof(ag));
		csg_pb_write_string(&aw, 1u, agent_id);
		ls_write_varint_field(&aw, 2u, enabled ? 1u : 0u);
		if (!aw.overflow) ls_write_bytes(w, 1u, ag, aw.pos);
		return true;
	}

	if (strcmp(m, "GetAgent") == 0) {
		const char *agent_id = ctx->last_arg[0] ? ctx->last_arg : "default";
		bool enabled = !ls_is_agent_disabled(ctx, agent_id);
		uint8_t ag[192];
		csg_pb_writer_t aw;
		csg_pb_writer_init(&aw, ag, sizeof(ag));
		csg_pb_write_string(&aw, 1u, agent_id);
		ls_write_varint_field(&aw, 2u, enabled ? 1u : 0u);
		if (!aw.overflow) ls_write_bytes(w, 1u, ag, aw.pos);
		ls_write_varint_field(w, 2u, enabled ? 1u : 2u);
		uint8_t st_buf[64];
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, st_buf, sizeof(st_buf));
		ls_write_varint_field(&sw, 1u, (uint64_t)ctx->requests_handled);
		ls_write_varint_field(&sw, 2u, (uint64_t)ctx->agent_turns_cancelled);
		if (!sw.overflow) ls_write_bytes(w, 3u, st_buf, sw.pos);
		return true;
	}

	if (strcmp(m, "GetAgentScripts") == 0) {
		uint32_t count = 0u;
		const char *root = "scripts";
		if (ctx->last_arg[0] && ls_is_dir(ctx->last_arg)) {
			root = ctx->last_arg;
			count = ls_scan_scripts_dir(w, ctx->last_arg, count, 16u);
		} else {
			count = ls_scan_scripts_dir(w, "scripts", count, 16u);
			count = ls_scan_scripts_dir(w, ".agent/scripts", count, 16u);
			count = ls_scan_scripts_dir(w, ".agents/scripts", count, 16u);
		}
		uint8_t meta[192];
		csg_pb_writer_t mw;
		csg_pb_writer_init(&mw, meta, sizeof(meta));
		csg_pb_write_string(&mw, 1u, root);
		ls_write_varint_field(&mw, 2u, (uint64_t)count);
		if (!mw.overflow) ls_write_bytes(w, 2u, meta, mw.pos);
		return true;
	}

	if (strcmp(m, "DeleteSkill") == 0) {
		char skill_path[512];
		bool found = ls_resolve_user_skill_path(ctx->last_arg, skill_path, sizeof(skill_path));
		ls_write_varint_field(w, 1u, found ? 1u : 0u);
		if (found) {
			csg_pb_write_string(w, 2u, skill_path);
		} else if (!ls_is_safe_skill_name(ctx->last_arg)) {
			csg_pb_write_string(w, 2u, "Invalid skill name");
		} else {
			csg_pb_write_string(w, 2u, "Skill not found");
		}
		return true;
	}

	if (strcmp(m, "GenerateEnvironmentName") == 0) {
		char slug[64];
		char env_name[96];
		ls_sanitize_slug(ctx->last_arg, slug, sizeof(slug));
		snprintf(env_name, sizeof(env_name), "%s-%u", slug, ctx->env_names_generated);
		csg_pb_write_string(w, 1u, env_name);
		return true;
	}

	if (strcmp(m, "GenerateCommitMessage") == 0) {
		char branch[64];
		char msg[256];
		ls_read_git_branch(branch, sizeof(branch));
		if (branch[0] && ctx->last_arg[0]) {
			snprintf(msg, sizeof(msg), "chore(%s): %s", branch, ctx->last_arg);
		} else if (branch[0]) {
			snprintf(msg, sizeof(msg), "chore(%s): update workspace", branch);
		} else if (ctx->last_arg[0]) {
			snprintf(msg, sizeof(msg), "chore: %s", ctx->last_arg);
		} else {
			snprintf(msg, sizeof(msg), "chore: update workspace");
		}
		uint8_t wrap[320];
		csg_pb_writer_t cw;
		csg_pb_writer_init(&cw, wrap, sizeof(wrap));
		csg_pb_write_string(&cw, 1u, msg);
		if (!cw.overflow) ls_write_bytes(w, 2u, wrap, cw.pos);
		return true;
	}

	if (strcmp(m, "GetCodeActionDiff") == 0) {
		const char *path = ctx->last_arg;
		bool exists = (path[0] && ls_is_file(path));
		char preview[1024];
		preview[0] = '\0';
		if (exists) {
			ls_read_file_capped(path, preview, sizeof(preview));
		}
		uint8_t diff[1280];
		csg_pb_writer_t dw;
		csg_pb_writer_init(&dw, diff, sizeof(diff));
		if (path[0]) csg_pb_write_string(&dw, 1u, path);
		ls_write_varint_field(&dw, 2u, exists ? 1u : 0u);
		if (preview[0]) csg_pb_write_string(&dw, 3u, preview);
		if (!dw.overflow) ls_write_bytes(w, 1u, diff, dw.pos);
		return true;
	}

	if (strcmp(m, "GetInputCompletion") == 0) {
		const char *text = ctx->last_arg;
		size_t tlen = strlen(text);
		csg_pb_write_string(w, 1u, text);
		ls_write_varint_field(w, 2u, 0u);
		ls_write_varint_field(w, 3u, (uint64_t)tlen);
		csg_pb_write_string(w, 4u, "local-state");
		return true;
	}

	if (strcmp(m, "CheckDevToolsActivePort") == 0) {
		bool active = false;
		if (ctx->last_arg[0] && ls_has_suffix(ctx->last_arg, "DevToolsActivePort")) {
			active = ls_check_devtools_port_file(ctx->last_arg);
		} else {
			active = ls_check_devtools_port_file("/tmp/DevToolsActivePort");
			if (!active) {
				const char *home = getenv("HOME");
				if (home && home[0]) {
					char p[512];
					snprintf(p, sizeof(p), "%s/.config/google-chrome/DevToolsActivePort", home);
					active = ls_check_devtools_port_file(p);
					if (!active) {
						snprintf(p, sizeof(p), "%s/.config/chromium/DevToolsActivePort", home);
						active = ls_check_devtools_port_file(p);
					}
					if (!active) {
						snprintf(p, sizeof(p), "%s/.config/BraveSoftware/Brave-Browser/DevToolsActivePort", home);
						active = ls_check_devtools_port_file(p);
					}
				}
			}
		}
		ls_write_varint_field(w, 1u, active ? 1u : 0u);
		return true;
	}

	if (strcmp(m, "GetCascadeTrajectoryGeneratorMetadata") == 0) {
		const char *traj_id = ctx->last_arg[0] ? ctx->last_arg : "default";
		uint8_t meta[256];
		csg_pb_writer_t mw;
		csg_pb_writer_init(&mw, meta, sizeof(meta));
		csg_pb_write_string(&mw, 1u, traj_id);
		csg_pb_write_string(&mw, 2u, "gemini-4-neon-medium");
		ls_write_varint_field(&mw, 3u, (uint64_t)ctx->requests_handled);
		ls_write_varint_field(&mw, 4u, (uint64_t)ctx->generator_metadata_queries);
		if (!mw.overflow) ls_write_bytes(w, 1u, meta, mw.pos);
		return true;
	}

	if (strcmp(m, "CreateAgentRemoteSession") == 0) {
		const csg_ls_remote_session_t *sess = ls_find_remote_session_const(ctx, NULL);
		const char *sid = (sess && sess->id[0]) ? sess->id : "session-0";
		const char *label = (sess && sess->label[0]) ? sess->label : sid;
		uint8_t sbuf[320];
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, sbuf, sizeof(sbuf));
		csg_pb_write_string(&sw, 1u, sid);
		csg_pb_write_string(&sw, 2u, label);
		ls_write_varint_field(&sw, 3u, (uint64_t)(sess ? sess->status : 1u));
		ls_write_varint_field(&sw, 4u, (uint64_t)(sess ? sess->created_sec : ctx->now_sec));
		ls_write_varint_field(&sw, 5u, (uint64_t)(sess ? sess->message_count : 0u));
		if (!sw.overflow) ls_write_bytes(w, 1u, sbuf, sw.pos);

		uint8_t mbuf[64];
		csg_pb_writer_t mw;
		csg_pb_writer_init(&mw, mbuf, sizeof(mbuf));
		ls_write_varint_field(&mw, 1u, (uint64_t)ctx->remote_sessions_count);
		ls_write_varint_field(&mw, 2u, (uint64_t)ctx->now_sec);
		if (!mw.overflow) ls_write_bytes(w, 2u, mbuf, mw.pos);

		ls_write_varint_field(w, 3u, 1u);
		csg_pb_write_string(w, 4u, sid);

		char url[128];
		snprintf(url, sizeof(url), "local://remote-session/%s", sid);
		csg_pb_write_string(w, 5u, url);
		return true;
	}

	if (strcmp(m, "GetAgentRemoteSession") == 0) {
		const csg_ls_remote_session_t *sess = ls_find_remote_session_const(ctx, ctx->last_arg);
		uint8_t sbuf[512];
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, sbuf, sizeof(sbuf));
		if (sess) {
			csg_pb_write_string(&sw, 1u, sess->id);
			if (sess->label[0]) csg_pb_write_string(&sw, 2u, sess->label);
			ls_write_varint_field(&sw, 3u, (uint64_t)sess->status);
			ls_write_varint_field(&sw, 4u, (uint64_t)sess->created_sec);
			ls_write_varint_field(&sw, 5u, (uint64_t)sess->message_count);
			ls_write_varint_field(&sw, 6u, (uint64_t)sess->cancelled_count);
			if (sess->last_message[0]) csg_pb_write_string(&sw, 7u, sess->last_message);
		} else {
			csg_pb_write_string(&sw, 1u, ctx->last_arg[0] ? ctx->last_arg : "");
			ls_write_varint_field(&sw, 3u, 0u);
		}
		if (!sw.overflow) ls_write_bytes(w, 1u, sbuf, sw.pos);
		return true;
	}

	if (strcmp(m, "AppendAgentRemoteSessionMessage") == 0) {
		const csg_ls_remote_session_t *sess = ls_find_remote_session_const(ctx, NULL);
		const char *sid = (sess && sess->id[0]) ? sess->id : "session-0";
		char mid[64];
		snprintf(mid, sizeof(mid), "msg-%u", ctx->remote_session_messages_appended);

		uint8_t mbuf[384];
		csg_pb_writer_t mw;
		csg_pb_writer_init(&mw, mbuf, sizeof(mbuf));
		csg_pb_write_string(&mw, 1u, mid);
		csg_pb_write_string(&mw, 2u, sid);
		if (ctx->last_arg[0]) csg_pb_write_string(&mw, 3u, ctx->last_arg);
		ls_write_varint_field(&mw, 4u, (uint64_t)ctx->now_sec);
		if (!mw.overflow) ls_write_bytes(w, 1u, mbuf, mw.pos);

		ls_write_varint_field(w, 2u, 1u);
		csg_pb_write_string(w, 3u, mid);
		csg_pb_write_string(w, 4u, sid);
		return true;
	}

	if (strcmp(m, "CreateRemoteAgent") == 0) {
		uint32_t idx = ctx->remote_agent_slots > 0u
			? ((ctx->remote_agent_slots - 1u) % CSG_LS_MAX_REMOTE_AGENTS)
			: 0u;
		const csg_ls_remote_agent_t *ag = (ctx->remote_agent_slots > 0u) ? &ctx->remote_agents[idx] : NULL;
		const char *aid = (ag && ag->id[0]) ? ag->id : "remote-agent-0";
		const char *name = (ag && ag->name[0]) ? ag->name : aid;

		uint8_t abuf[256];
		csg_pb_writer_t aw;
		csg_pb_writer_init(&aw, abuf, sizeof(aw));
		csg_pb_write_string(&aw, 1u, aid);
		csg_pb_write_string(&aw, 2u, name);
		ls_write_varint_field(&aw, 3u, (uint64_t)((ag && ag->enabled) ? 1u : 0u));
		ls_write_varint_field(&aw, 4u, (uint64_t)(ag ? ag->created_sec : ctx->now_sec));
		if (!aw.overflow) ls_write_bytes(w, 1u, abuf, aw.pos);
		csg_pb_write_string(w, 2u, aid);
		return true;
	}

	if (strcmp(m, "CallMcpAppTool") == 0) {
		char esc[160];
		char json[256];
		ls_json_escape_copy(ctx->last_mcp_tool[0] ? ctx->last_mcp_tool : "unknown", esc, sizeof(esc));
		snprintf(json, sizeof(json),
		         "{\"ok\":true,\"tool\":\"%s\",\"calls\":%u,\"status\":\"dispatched\"}",
		         esc, ctx->mcp_app_tool_calls);
		csg_pb_write_string(w, 1u, json);
		return true;
	}

	if (strcmp(m, "CreateTrajectoryShare") == 0) {
		const char *share_id = ctx->last_share_id[0] ? ctx->last_share_id : "local://share/traj-0";
		csg_pb_write_string(w, 1u, share_id);
		return true;
	}

	if (strcmp(m, "DeleteMediaArtifact") == 0) {
		char mpath[512];
		bool safe = ls_is_safe_media_path(ctx->last_arg);
		bool found = safe && ls_resolve_media_artifact_path(ctx->last_arg, mpath, sizeof(mpath));
		ls_write_varint_field(w, 1u, found ? 1u : 0u);
		if (found) {
			csg_pb_write_string(w, 2u, mpath);
		} else if (!safe) {
			csg_pb_write_string(w, 2u, "Invalid artifact path");
		} else {
			csg_pb_write_string(w, 2u, "Artifact not found");
		}
		return true;
	}

	if (strcmp(m, "GetBattleWorktreeDiff") == 0) {
		char branch[64];
		ls_read_git_branch(branch, sizeof(branch));
		bool has_file = (ctx->last_arg[0] && ls_is_file(ctx->last_arg));
		char preview[1024];
		preview[0] = '\0';
		if (has_file) {
			ls_read_file_capped(ctx->last_arg, preview, sizeof(preview));
		}
		uint8_t dbuf[1280];
		csg_pb_writer_t dw;
		csg_pb_writer_init(&dw, dbuf, sizeof(dbuf));
		if (branch[0]) csg_pb_write_string(&dw, 1u, branch);
		if (ctx->last_arg[0]) csg_pb_write_string(&dw, 2u, ctx->last_arg);
		ls_write_varint_field(&dw, 3u, has_file ? 1u : 0u);
		if (preview[0]) csg_pb_write_string(&dw, 4u, preview);
		ls_write_varint_field(&dw, 5u, (uint64_t)ctx->worktrees_count);
		if (!dw.overflow) ls_write_bytes(w, 1u, dbuf, dw.pos);
		return true;
	}

	if (strcmp(m, "DetectExternalAgentMigrations") == 0) {
		const char *home = getenv("HOME");
		uint32_t detected = 0u;
		detected += ls_encode_migration_probe(w, 1u, "claude-code", home, ".claude");
		detected += ls_encode_migration_probe(w, 2u, "codex", home, ".codex");
		char summary[64];
		snprintf(summary, sizeof(summary), "detected=%u", detected);
		csg_pb_write_string(w, 3u, summary);
		detected += ls_encode_migration_probe(w, 4u, "cursor", home, ".cursor");
		detected += ls_encode_migration_probe(w, 5u, "gemini", home, ".gemini/config");
		return true;
	}

	if (strcmp(m, "ApplyUpdate") == 0) {
		/* No in-process self-update binary is staged; report false truthfully. */
		ls_write_varint_field(w, 1u, 0u);
		return true;
	}

	if (strcmp(m, "ClaimBankedQuotaReset") == 0) {
		const char *model = ctx->last_quota_reset_model[0]
			? ctx->last_quota_reset_model
			: "gemini-2.5-pro";
		uint8_t rbuf[192];
		csg_pb_writer_t rw;
		csg_pb_writer_init(&rw, rbuf, sizeof(rbuf));
		ls_write_varint_field(&rw, 1u, ctx->last_quota_reset_ok ? 1u : 0u);
		csg_pb_write_string(&rw, 2u, model);
		ls_write_varint_field(&rw, 3u, (uint64_t)ctx->quota_resets_claimed);
		ls_write_varint_field(&rw, 4u, (uint64_t)ctx->now_sec);
		if (!rw.overflow) ls_write_bytes(w, 1u, rbuf, rw.pos);
		return true;
	}

	if (strcmp(m, "CreateScratchProjectFolder") == 0) {
		const char *name = ctx->last_scratch_folder[0] ? ctx->last_scratch_folder : "scratch-0";
		char path[160];
		snprintf(path, sizeof(path), "local://scratch/%s", name);
		csg_pb_write_string(w, 1u, path);
		ls_write_varint_field(w, 2u, 1u);
		csg_pb_write_string(w, 3u, name);
		return true;
	}

	if (strcmp(m, "CreateWorktree") == 0) {
		uint32_t idx = ctx->worktree_slots > 0u
			? ((ctx->worktree_slots - 1u) % CSG_LS_MAX_WORKTREES)
			: 0u;
		const csg_ls_worktree_t *wt = (ctx->worktree_slots > 0u) ? &ctx->worktrees[idx] : NULL;
		const char *wid = (wt && wt->id[0]) ? wt->id : "wt-0";
		const char *wpath = (wt && wt->path[0]) ? wt->path : "local://worktree/wt-0";
		csg_pb_write_string(w, 1u, wpath);
		csg_pb_write_string(w, 2u, wid);
		return true;
	}

	if (strcmp(m, "DeleteWorktree") == 0) {
		ls_write_varint_field(w, 1u, ctx->last_worktree_deleted ? 1u : 0u);
		csg_pb_write_string(w, 2u, ctx->last_deleted_worktree[0] ? ctx->last_deleted_worktree : "Worktree not found");
		return true;
	}

	if (strcmp(m, "CreateTerminal") == 0) {
		uint32_t idx = ctx->terminal_slots > 0u
			? ((ctx->terminal_slots - 1u) % CSG_LS_MAX_TERMINALS)
			: 0u;
		const csg_ls_terminal_t *tm = (ctx->terminal_slots > 0u) ? &ctx->terminals[idx] : NULL;
		const char *tid = (tm && tm->id[0]) ? tm->id : "term-0";
		const char *label = (tm && tm->label[0]) ? tm->label : tid;
		uint8_t tbuf[256];
		csg_pb_writer_t tw;
		csg_pb_writer_init(&tw, tbuf, sizeof(tbuf));
		csg_pb_write_string(&tw, 1u, tid);
		csg_pb_write_string(&tw, 2u, label);
		ls_write_varint_field(&tw, 3u, (uint64_t)((tm && tm->open) ? 1u : 0u));
		ls_write_varint_field(&tw, 4u, (uint64_t)(tm ? tm->created_sec : ctx->now_sec));
		if (!tw.overflow) ls_write_bytes(w, 1u, tbuf, tw.pos);
		return true;
	}

	if (strcmp(m, "CreateTrigger") == 0) {
		uint32_t idx = ctx->trigger_slots > 0u
			? ((ctx->trigger_slots - 1u) % CSG_LS_MAX_TRIGGERS)
			: 0u;
		const csg_ls_trigger_t *tr = (ctx->trigger_slots > 0u) ? &ctx->triggers[idx] : NULL;
		const char *trid = (tr && tr->id[0]) ? tr->id : "trigger-0";
		const char *label = (tr && tr->label[0]) ? tr->label : trid;
		uint8_t tbuf[256];
		csg_pb_writer_t tw;
		csg_pb_writer_init(&tw, tbuf, sizeof(tbuf));
		csg_pb_write_string(&tw, 1u, trid);
		csg_pb_write_string(&tw, 2u, label);
		ls_write_varint_field(&tw, 3u, (uint64_t)((tr && tr->active) ? 1u : 0u));
		ls_write_varint_field(&tw, 4u, (uint64_t)(tr ? tr->created_sec : ctx->now_sec));
		if (!tw.overflow) ls_write_bytes(w, 1u, tbuf, tw.pos);
		return true;
	}

	if (strcmp(m, "DeletePlugin") == 0) {
		ls_write_varint_field(w, 1u, ctx->last_plugin_deleted ? 1u : 0u);
		csg_pb_write_string(w, 2u, ctx->last_deleted_plugin[0] ? ctx->last_deleted_plugin : "Plugin not found");
		return true;
	}

	if (strcmp(m, "DetectBattleModeAutoTrigger") == 0) {
		bool triggered = (ctx->worktrees_count >= 2u);
		ls_write_varint_field(w, 2u, triggered ? 1u : 0u);
		csg_pb_write_string(w, 3u, triggered ? "multi_worktree_active" : "insufficient_worktrees");
		csg_pb_write_string(w, 4u, triggered ? "offer_battle_mode" : "none");
		return true;
	}

	if (strcmp(m, "CaptureConsoleLogs") == 0) {
		const char *target = ctx->last_arg[0] ? ctx->last_arg : "default";
		uint8_t cbuf[256];
		csg_pb_writer_t cw;
		csg_pb_writer_init(&cw, cbuf, sizeof(cbuf));
		csg_pb_write_string(&cw, 1u, target);
		ls_write_varint_field(&cw, 2u, 0u);
		ls_write_varint_field(&cw, 3u, (uint64_t)ctx->now_sec);
		csg_pb_write_string(&cw, 4u, "ok");
		if (!cw.overflow) ls_write_bytes(w, 1u, cbuf, cw.pos);
		return true;
	}

	if (strcmp(m, "CaptureScreenshot") == 0) {
		const char *target = ctx->last_arg[0] ? ctx->last_arg : "default";
		uint8_t mbuf[256];
		csg_pb_writer_t mw;
		csg_pb_writer_init(&mw, mbuf, sizeof(mw));
		csg_pb_write_string(&mw, 1u, target);
		ls_write_varint_field(&mw, 2u, (uint64_t)ctx->now_sec);
		csg_pb_write_string(&mw, 3u, "image/png");
		ls_write_varint_field(&mw, 4u, 0u);
		ls_write_varint_field(&mw, 5u, 0u);
		if (!mw.overflow) ls_write_bytes(w, 2u, mbuf, mw.pos);

		uint8_t sbuf[128];
		csg_pb_writer_t sw;
		csg_pb_writer_init(&sw, sbuf, sizeof(sbuf));
		ls_write_varint_field(&sw, 1u, 0u);
		csg_pb_write_string(&sw, 2u, "no_active_browser");
		if (!sw.overflow) ls_write_bytes(w, 3u, sbuf, sw.pos);
		return true;
	}

	return false;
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

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, pb_out, pb_cap);

	if (encode_real_ls_response(entry, ctx, &w)) {
		return w.overflow ? 0u : w.pos;
	}

	const csg_ls_pb_field_t *rfields = &k_ls_resp_fields[entry->resp_field_off];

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
	} else if (strcmp(m, "DeleteProject") == 0) {
		if (ctx->projects_count > 0u) ctx->projects_count--;
		ctx->projects_deleted++;
	} else if (strcmp(m, "AddEnvironmentToProject") == 0) {
		ctx->project_envs_added++;
	} else if (strcmp(m, "CreateScratchProjectFolder") == 0) {
		ctx->scratch_folders_created++;
		char slug[48];
		ls_sanitize_slug(ctx->last_arg, slug, sizeof(slug));
		snprintf(ctx->last_scratch_folder, sizeof(ctx->last_scratch_folder),
		         "scratch-%s-%u", slug, ctx->scratch_folders_created);
	} else if (strcmp(m, "CreateDirectory") == 0) {
		ctx->directories_created++;
		ls_copy(ctx->last_created_dir, sizeof(ctx->last_created_dir),
		        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
	} else if (strcmp(m, "CreateWorktree") == 0 || strcmp(m, "CreateCitcWorkspace") == 0) {
		ctx->worktrees_count++;
		uint32_t slot = ctx->worktree_slots % CSG_LS_MAX_WORKTREES;
		ctx->worktree_slots++;
		csg_ls_worktree_t *wt = &ctx->worktrees[slot];
		memset(wt, 0, sizeof(*wt));
		snprintf(wt->id, sizeof(wt->id), "wt-%u", ctx->worktree_slots);
		char slug[48];
		ls_sanitize_slug(ctx->last_arg, slug, sizeof(slug));
		snprintf(wt->path, sizeof(wt->path), "local://worktree/%s-%u", slug, ctx->worktree_slots);
		wt->created_sec = ctx->now_sec;
		wt->active = true;
	} else if (strcmp(m, "DeleteWorktree") == 0) {
		ctx->last_worktree_deleted = ls_delete_worktree_in_memory(
			ctx, ctx->last_arg, ctx->last_deleted_worktree, sizeof(ctx->last_deleted_worktree)
		);
		if (ctx->last_worktree_deleted) ctx->worktrees_deleted++;
	} else if (strcmp(m, "CreateTerminal") == 0) {
		ctx->terminals_open++;
		uint32_t slot = ctx->terminal_slots % CSG_LS_MAX_TERMINALS;
		ctx->terminal_slots++;
		csg_ls_terminal_t *tm = &ctx->terminals[slot];
		memset(tm, 0, sizeof(*tm));
		snprintf(tm->id, sizeof(tm->id), "term-%u", ctx->terminal_slots);
		if (ctx->last_arg[0]) {
			ls_copy(tm->label, sizeof(tm->label), (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
		} else {
			snprintf(tm->label, sizeof(tm->label), "term-%u", ctx->terminal_slots);
		}
		tm->created_sec = ctx->now_sec;
		tm->open = true;
	} else if (strcmp(m, "CloseTerminal") == 0) {
		if (ctx->terminals_open > 0u) ctx->terminals_open--;
		ctx->terminals_closed++;
		for (uint32_t i = 0u; i < ctx->terminal_slots && i < CSG_LS_MAX_TERMINALS; i++) {
			if (ctx->terminals[i].open &&
			    (ctx->last_arg[0] == '\0' || strcmp(ctx->terminals[i].id, ctx->last_arg) == 0)) {
				ctx->terminals[i].open = false;
				break;
			}
		}
	} else if (strcmp(m, "AuthLogout") == 0 || strcmp(m, "CancelLogin") == 0) {
		ctx->logged_in = false;
		if (strcmp(m, "AuthLogout") == 0) {
			ctx->auth_logouts++;
		} else {
			ctx->login_cancels++;
		}
	} else if (strcmp(m, "ClaimBankedQuotaReset") == 0) {
		const char *model = ctx->last_arg[0] ? ctx->last_arg : "gemini-2.5-pro";
		ctx->quota_resets_claimed++;
		ctx->last_quota_reset_ok = false;
		ls_copy(ctx->last_quota_reset_model, sizeof(ctx->last_quota_reset_model),
		        (const uint8_t *)model, strlen(model));
		if (ctx->accounts) {
			const csg_account_t *p = csg_accounts_select_for_ide(ctx->accounts);
			if (p) {
				ctx->last_quota_reset_ok = csg_accounts_claim_banked_reset(
					ctx->accounts, p->id, model, ctx->now_sec
				);
			}
		}
	} else if (strcmp(m, "CreateTrigger") == 0) {
		ctx->triggers_count++;
		uint32_t slot = ctx->trigger_slots % CSG_LS_MAX_TRIGGERS;
		ctx->trigger_slots++;
		csg_ls_trigger_t *tr = &ctx->triggers[slot];
		memset(tr, 0, sizeof(*tr));
		snprintf(tr->id, sizeof(tr->id), "trigger-%u", ctx->trigger_slots);
		if (ctx->last_arg[0]) {
			ls_copy(tr->label, sizeof(tr->label), (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
		} else {
			snprintf(tr->label, sizeof(tr->label), "trigger-%u", ctx->trigger_slots);
		}
		tr->created_sec = ctx->now_sec;
		tr->active = true;
	} else if (strcmp(m, "DeleteTrigger") == 0) {
		if (ctx->triggers_count > 0u) ctx->triggers_count--;
		ctx->triggers_deleted++;
		for (uint32_t i = 0u; i < ctx->trigger_slots && i < CSG_LS_MAX_TRIGGERS; i++) {
			if (ctx->triggers[i].active &&
			    (ctx->last_arg[0] == '\0' || strcmp(ctx->triggers[i].id, ctx->last_arg) == 0)) {
				ctx->triggers[i].active = false;
				break;
			}
		}
	} else if (strcmp(m, "DeletePlugin") == 0) {
		char pdir[512];
		bool safe = ls_is_safe_skill_name(ctx->last_arg);
		bool found = safe && ls_resolve_plugin_dir(ctx->last_arg, pdir, sizeof(pdir));
		if (!found && safe && ctx->plugins_count > 0u) {
			ctx->plugins_count--;
			found = true;
			ls_copy(ctx->last_deleted_plugin, sizeof(ctx->last_deleted_plugin),
			        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
		} else if (found) {
			ls_copy(ctx->last_deleted_plugin, sizeof(ctx->last_deleted_plugin),
			        (const uint8_t *)pdir, strlen(pdir));
		} else if (!safe) {
			ls_copy(ctx->last_deleted_plugin, sizeof(ctx->last_deleted_plugin),
			        (const uint8_t *)"Invalid plugin name", 19u);
		} else {
			ls_copy(ctx->last_deleted_plugin, sizeof(ctx->last_deleted_plugin),
			        (const uint8_t *)"Plugin not found", 16u);
		}
		ctx->last_plugin_deleted = found;
		if (found) ctx->plugins_deleted++;
	} else if (strcmp(m, "DeleteRemoteSkill") == 0) {
		ctx->remote_skills_deleted++;
		ls_copy(ctx->last_deleted_remote_skill, sizeof(ctx->last_deleted_remote_skill),
		        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
	} else if (strcmp(m, "DeleteRemoteUserCredential") == 0) {
		ctx->remote_creds_deleted++;
		ls_copy(ctx->last_deleted_remote_cred, sizeof(ctx->last_deleted_remote_cred),
		        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
	} else if (strcmp(m, "DiscardFileChanges") == 0) {
		ctx->file_changes_discarded++;
		ls_copy(ctx->last_discarded_file, sizeof(ctx->last_discarded_file),
		        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
	} else if (strcmp(m, "DetectBattleModeAutoTrigger") == 0) {
		ctx->battle_auto_trigger_checks++;
	} else if (strcmp(m, "CheckoutCommit") == 0) {
		ctx->commit_checkouts++;
		ls_copy(ctx->last_checkout_commit, sizeof(ctx->last_checkout_commit),
		        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
	} else if (strcmp(m, "CaptureConsoleLogs") == 0) {
		ctx->console_log_captures++;
	} else if (strcmp(m, "CaptureScreenshot") == 0) {
		ctx->screenshot_captures++;
	} else if (strcmp(m, "CreateAgentRemoteSession") == 0) {
		ctx->remote_sessions_count++;
		uint32_t slot = ctx->remote_session_slots % CSG_LS_MAX_REMOTE_SESSIONS;
		ctx->remote_session_slots++;
		csg_ls_remote_session_t *s = &ctx->remote_sessions[slot];
		memset(s, 0, sizeof(*s));
		snprintf(s->id, sizeof(s->id), "session-%u", ctx->remote_sessions_count);
		if (ctx->last_arg[0]) {
			ls_copy(s->label, sizeof(s->label), (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
		} else {
			snprintf(s->label, sizeof(s->label), "session-%u", ctx->remote_sessions_count);
		}
		s->created_sec = ctx->now_sec;
		s->status = 1u;
	} else if (strcmp(m, "AppendAgentRemoteSessionMessage") == 0) {
		ctx->remote_session_messages_appended++;
		csg_ls_remote_session_t *s = ls_find_remote_session(ctx, NULL);
		if (s) {
			s->message_count++;
			snprintf(s->last_message_id, sizeof(s->last_message_id), "msg-%u",
			         ctx->remote_session_messages_appended);
			if (ctx->last_arg[0]) {
				ls_copy(s->last_message, sizeof(s->last_message),
				        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
			}
		}
	} else if (strcmp(m, "CancelAgentRemoteSessionMessage") == 0) {
		ctx->remote_session_messages_cancelled++;
		csg_ls_remote_session_t *s = ls_find_remote_session(ctx, NULL);
		if (s) {
			s->cancelled_count++;
			if (ctx->last_arg[0]) {
				ls_copy(s->last_cancelled_msg_id, sizeof(s->last_cancelled_msg_id),
				        (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
			}
		}
	} else if (strcmp(m, "CreateRemoteAgent") == 0) {
		ctx->remote_sessions_count++;
		ctx->remote_agents_count++;
		uint32_t slot = ctx->remote_agent_slots % CSG_LS_MAX_REMOTE_AGENTS;
		ctx->remote_agent_slots++;
		csg_ls_remote_agent_t *ag = &ctx->remote_agents[slot];
		memset(ag, 0, sizeof(*ag));
		snprintf(ag->id, sizeof(ag->id), "remote-agent-%u", ctx->remote_agents_count);
		if (ctx->last_arg[0]) {
			ls_copy(ag->name, sizeof(ag->name), (const uint8_t *)ctx->last_arg, strlen(ctx->last_arg));
		} else {
			snprintf(ag->name, sizeof(ag->name), "remote-agent-%u", ctx->remote_agents_count);
		}
		ag->created_sec = ctx->now_sec;
		ag->enabled = true;
	} else if (strcmp(m, "CallMcpAppTool") == 0) {
		ctx->mcp_app_tool_calls++;
		ls_copy(ctx->last_mcp_tool, sizeof(ctx->last_mcp_tool),
		        (const uint8_t *)(ctx->last_arg[0] ? ctx->last_arg : "unknown"),
		        strlen(ctx->last_arg[0] ? ctx->last_arg : "unknown"));
	} else if (strcmp(m, "CompleteMcpOAuth") == 0) {
		ctx->mcp_oauth_completions++;
		ls_set_mcp_oauth_connected(ctx, ctx->last_arg, true);
	} else if (strcmp(m, "DisconnectMcpOAuth") == 0) {
		ctx->mcp_oauth_disconnects++;
		ls_set_mcp_oauth_connected(ctx, ctx->last_arg, false);
	} else if (strcmp(m, "CreateTrajectoryShare") == 0) {
		ctx->trajectory_shares_count++;
		char slug[48];
		ls_sanitize_slug(ctx->last_arg, slug, sizeof(slug));
		snprintf(ctx->last_share_id, sizeof(ctx->last_share_id),
		         "local://share/%s-%u", slug, ctx->trajectory_shares_count);
	} else if (strcmp(m, "DeleteMediaArtifact") == 0) {
		char mpath[512];
		if (ls_resolve_media_artifact_path(ctx->last_arg, mpath, sizeof(mpath))) {
			ctx->media_artifacts_deleted++;
		}
	} else if (strcmp(m, "GetBattleWorktreeDiff") == 0) {
		ctx->battle_worktree_diffs_served++;
	} else if (strcmp(m, "DetectExternalAgentMigrations") == 0) {
		ctx->external_migration_scans++;
	} else if (strcmp(m, "ApplyUpdate") == 0) {
		ctx->update_apply_attempts++;
	} else if (strcmp(m, "CogCommit") == 0 || strcmp(m, "FigCommit") == 0) {
		ctx->commits_count++;
	} else if (strcmp(m, "DeleteAgentMessage") == 0) {
		ctx->agent_messages_deleted++;
	} else if (strcmp(m, "ForkConversation") == 0) {
		ctx->conversations_forked++;
	} else if (strcmp(m, "CancelAgentTurn") == 0) {
		ctx->agent_turns_cancelled++;
	} else if (strcmp(m, "EnableAgent") == 0) {
		ls_set_agent_disabled(ctx, ctx->last_arg[0] ? ctx->last_arg : "default", false);
	} else if (strcmp(m, "DisableAgent") == 0) {
		ls_set_agent_disabled(ctx, ctx->last_arg[0] ? ctx->last_arg : "default", true);
	} else if (strcmp(m, "DismissNuxEvent") == 0) {
		ls_record_dismissed_nux(ctx, ctx->last_arg);
	} else if (strcmp(m, "DeleteSkill") == 0) {
		char skill_path[512];
		if (ls_resolve_user_skill_path(ctx->last_arg, skill_path, sizeof(skill_path))) {
			ctx->skills_deleted++;
		}
	} else if (strcmp(m, "GenerateEnvironmentName") == 0) {
		ctx->env_names_generated++;
	} else if (strcmp(m, "GenerateCommitMessage") == 0) {
		ctx->commit_messages_generated++;
	} else if (strcmp(m, "GetCodeActionDiff") == 0) {
		ctx->code_action_diffs_served++;
	} else if (strcmp(m, "GetInputCompletion") == 0) {
		ctx->input_completions_served++;
	} else if (strcmp(m, "GetCascadeTrajectoryGeneratorMetadata") == 0) {
		ctx->generator_metadata_queries++;
	}

	uint8_t pb_resp[32768];
	size_t pb_cap = sizeof(pb_resp);
	if (entry->is_server_stream) {
		if (resp_cap <= 2u * CSG_CONNECT_ENVELOPE_SIZE + 2u) return CSG_LS_RPC_INVALID_ARG;
		size_t avail = resp_cap - (2u * CSG_CONNECT_ENVELOPE_SIZE + 2u);
		if (avail < pb_cap) pb_cap = avail;
	} else if (resp_cap < pb_cap) {
		pb_cap = resp_cap;
	}
	size_t pb_resp_len = encode_schema_response(entry, ctx, pb_resp, pb_cap);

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
