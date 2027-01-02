#include "orchestrator/csg_orchestrator.h"

#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	if (n > 0u) memcpy(dst, src, n);
	dst[n] = '\0';
}

static void append_str(char *dst, size_t cap, const char *src) {
	if (!dst || !src || cap == 0u) return;
	size_t cur = strlen(dst);
	if (cur + 1u >= cap) return;
	size_t avail = cap - cur - 1u;
	size_t n = strlen(src);
	if (n > avail) n = avail;
	if (n > 0u) memcpy(dst + cur, src, n);
	dst[cur + n] = '\0';
}

static size_t json_escape_into(char *dst, size_t cap, size_t pos, const char *src) {
	for (const char *p = src ? src : ""; *p; p++) {
		unsigned char c = (unsigned char)*p;
		const char *esc = NULL;
		char ubuf[8];
		size_t elen = 0u;
		if (c == '"') { esc = "\\\""; elen = 2u; }
		else if (c == '\\') { esc = "\\\\"; elen = 2u; }
		else if (c == '\b') { esc = "\\b"; elen = 2u; }
		else if (c == '\f') { esc = "\\f"; elen = 2u; }
		else if (c == '\n') { esc = "\\n"; elen = 2u; }
		else if (c == '\r') { esc = "\\r"; elen = 2u; }
		else if (c == '\t') { esc = "\\t"; elen = 2u; }
		else if (c < 0x20u) {
			snprintf(ubuf, sizeof(ubuf), "\\u%04x", (unsigned int)c);
			esc = ubuf;
			elen = 6u;
		} else {
			if (pos + 1u >= cap) break;
			dst[pos++] = (char)c;
			continue;
		}
		if (pos + elen >= cap) break;
		memcpy(dst + pos, esc, elen);
		pos += elen;
	}
	return pos;
}

static void format_tool_args_json(char *out, size_t cap, const char *key, const char *val) {
	size_t pos = 0u;
	if (!out || cap < 8u) return;
	out[0] = '\0';
	/* Reserve space for closing quote and brace ("\"}", 2 bytes + NUL). */
	size_t inner_cap = cap - 2u;
	out[pos++] = '{';
	out[pos++] = '"';
	pos = json_escape_into(out, inner_cap, pos, key);
	if (pos + 3u < inner_cap) {
		out[pos++] = '"';
		out[pos++] = ':';
		out[pos++] = '"';
		pos = json_escape_into(out, inner_cap, pos, val);
	}
	if (pos + 2u < cap) {
		out[pos++] = '"';
		out[pos++] = '}';
		out[pos] = '\0';
	} else {
		out[0] = '\0';
	}
}

static csg_orch_step_type_t generic_tool_to_step_type(uint8_t tool) {
	switch (tool) {
	case CSG_ORCH_GTOOL_READ_FILE:          return CSG_ORCH_STYPE_VIEW_FILE;
	case CSG_ORCH_GTOOL_WRITE_FILE:         return CSG_ORCH_STYPE_CODE_ACTION;
	case CSG_ORCH_GTOOL_EDIT_FILE:          return CSG_ORCH_STYPE_CODE_ACTION;
	case CSG_ORCH_GTOOL_RUN_COMMAND:        return CSG_ORCH_STYPE_RUN_COMMAND;
	case CSG_ORCH_GTOOL_GREP_SEARCH:        return CSG_ORCH_STYPE_GREP_SEARCH;
	case CSG_ORCH_GTOOL_GLOB_FILES:         return CSG_ORCH_STYPE_FIND;
	case CSG_ORCH_GTOOL_LIST_DIR:           return CSG_ORCH_STYPE_LIST_DIRECTORY;
	case CSG_ORCH_GTOOL_WEB_SEARCH:         return CSG_ORCH_STYPE_SEARCH_WEB;
	case CSG_ORCH_GTOOL_SPAWN_AGENT:        return CSG_ORCH_STYPE_INVOKE_SUBAGENT;
	case CSG_ORCH_GTOOL_ASK_USER:           return CSG_ORCH_STYPE_ASK_QUESTION;
	case CSG_ORCH_GTOOL_MCP_LIST_RESOURCES: return CSG_ORCH_STYPE_MCP_TOOL;
	case CSG_ORCH_GTOOL_MCP_READ_RESOURCE:  return CSG_ORCH_STYPE_MCP_TOOL;
	default:                                return CSG_ORCH_STYPE_GENERIC;
	}
}

static csg_err_t send_frame(csg_transport_t *t, csg_channel_t chan, const csg_orch_frame_t *f) {
	if (!t || !f) return CSG_ERR_INVALID;
	uint8_t wire[CSG_ORCH_FRAME_MAX];
	size_t n = csg_orch_frame_encode(wire, sizeof(wire), f);
	if (n == 0u) return CSG_ERR_TOO_LARGE;
	return csg_transport_send(t, chan, wire, n);
}

/* =========================================================================
 * Client-side Orchestrator (Kda / Jda state reducer)
 * ========================================================================= */

void csg_orch_client_init(
	csg_orch_client_t *c,
	csg_transport_t *transport,
	csg_orch_update_cb_t on_update,
	void *user_data
) {
	if (!c) return;
	memset(c, 0, sizeof(*c));
	c->transport = transport;
	c->on_update = on_update;
	c->on_update_ud = user_data;
	c->page_kind = CSG_ORCH_PAGE_HOME;
	c->status = CSG_ORCH_RUN_IDLE;
	c->phase = CSG_ORCH_PHASE_IDLE;
	c->fully_idle = true;
	c->next_turn_id = 1u;
}

csg_err_t csg_orch_client_start_cascade(
	csg_orch_client_t *c,
	const char *cascade_id,
	const char *workspace_uri,
	uint8_t provider_id,
	const char *model_id,
	csg_orch_perm_preset_t perm_preset
) {
	if (!c || !c->transport || !cascade_id || cascade_id[0] == '\0') {
		return CSG_ERR_INVALID;
	}
	copy_str(c->conversation_id, sizeof(c->conversation_id), cascade_id);
	c->provider_id = provider_id;
	c->perm_preset = perm_preset;
	copy_str(c->model_id, sizeof(c->model_id), model_id ? model_id : "gemini-4-neon-medium");

	csg_orch_frame_t f;
	memset(&f, 0, sizeof(f));
	f.type = CSG_ORCH_MSG_START_CASCADE;
	copy_str(f.u.start_req.cascade_id, sizeof(f.u.start_req.cascade_id), cascade_id);
	copy_str(f.u.start_req.workspace_uri, sizeof(f.u.start_req.workspace_uri),
	         workspace_uri ? workspace_uri : "file:///workspace");
	copy_str(f.u.start_req.model_id, sizeof(f.u.start_req.model_id), c->model_id);
	f.u.start_req.provider_id = (uint8_t)provider_id;
	f.u.start_req.perm_preset = (uint8_t)perm_preset;

	return send_frame(c->transport, CSG_CHAN_RELIABLE_ORDERED, &f);
}

csg_err_t csg_orch_client_send_message(csg_orch_client_t *c, const char *text) {
	if (!c || !c->transport || !text || text[0] == '\0') {
		return CSG_ERR_INVALID;
	}
	if (c->conversation_id[0] == '\0') {
		return CSG_ERR_STATE;
	}

	csg_orch_frame_t f;
	memset(&f, 0, sizeof(f));
	f.type = CSG_ORCH_MSG_SEND_USER_MESSAGE;
	copy_str(f.u.send_msg.cascade_id, sizeof(f.u.send_msg.cascade_id), c->conversation_id);
	copy_str(f.u.send_msg.model_id, sizeof(f.u.send_msg.model_id), c->model_id);
	copy_str(f.u.send_msg.text, sizeof(f.u.send_msg.text), text);
	f.u.send_msg.turn_id = c->next_turn_id++;
	f.u.send_msg.provider_id = (uint8_t)c->provider_id;
	f.u.send_msg.perm_preset = (uint8_t)c->perm_preset;

	/* Sending a message transitions into an active conversation pane */
	c->page_kind = CSG_ORCH_PAGE_CONVERSATION;

	return send_frame(c->transport, CSG_CHAN_RELIABLE_ORDERED, &f);
}

csg_err_t csg_orch_client_respond_interaction(
	csg_orch_client_t *c,
	const char *cascade_id,
	uint32_t step_index,
	bool approved,
	const char *reason
) {
	if (!c || !c->transport) return CSG_ERR_INVALID;
	const char *cid = (cascade_id && cascade_id[0] != '\0') ? cascade_id : c->conversation_id;

	csg_orch_frame_t f;
	memset(&f, 0, sizeof(f));
	f.type = CSG_ORCH_MSG_USER_INTERACTION;
	copy_str(f.u.interaction.cascade_id, sizeof(f.u.interaction.cascade_id), cid);
	copy_str(f.u.interaction.trajectory_id, sizeof(f.u.interaction.trajectory_id), c->trajectory_id);
	f.u.interaction.step_index = step_index;
	f.u.interaction.approved = approved ? 1u : 0u;
	copy_str(f.u.interaction.reason, sizeof(f.u.interaction.reason), reason ? reason : "");

	c->has_pending_approval = false;
	return send_frame(c->transport, CSG_CHAN_RELIABLE_ORDERED, &f);
}

csg_err_t csg_orch_client_cancel(csg_orch_client_t *c, bool force_stop_tree) {
	if (!c || !c->transport || c->conversation_id[0] == '\0') {
		return CSG_ERR_INVALID;
	}
	csg_orch_frame_t f;
	memset(&f, 0, sizeof(f));
	f.type = CSG_ORCH_MSG_CANCEL_INVOCATION;
	copy_str(f.u.cancel.cascade_id, sizeof(f.u.cancel.cascade_id), c->conversation_id);
	f.u.cancel.force_stop_tree = force_stop_tree ? 1u : 0u;
	return send_frame(c->transport, CSG_CHAN_RELIABLE_ORDERED, &f);
}

csg_err_t csg_orch_client_revert_step(csg_orch_client_t *c, uint32_t step_index) {
	if (!c || !c->transport || c->conversation_id[0] == '\0') {
		return CSG_ERR_INVALID;
	}
	csg_orch_frame_t f;
	memset(&f, 0, sizeof(f));
	f.type = CSG_ORCH_MSG_REVERT_STEP;
	copy_str(f.u.revert.cascade_id, sizeof(f.u.revert.cascade_id), c->conversation_id);
	f.u.revert.step_index = step_index;
	return send_frame(c->transport, CSG_CHAN_RELIABLE_ORDERED, &f);
}

csg_err_t csg_orch_delete_agent_message(csg_orch_client_t *c, uint32_t step_index) {
	if (!c) return CSG_ERR_INVALID;
	if (c->step_count > CSG_ORCH_MAX_STEPS) return CSG_ERR_INVALID;
	for (uint32_t i = 0u; i < c->step_count; i++) {
		if (c->steps[i].step_index == step_index) {
			uint32_t tail = c->step_count - i - 1u;
			if (tail > 0u) {
				memmove(&c->steps[i], &c->steps[i + 1u], sizeof(csg_orch_step_t) * tail);
			}
			memset(&c->steps[c->step_count - 1u], 0, sizeof(csg_orch_step_t));
			c->step_count--;
			if (c->has_pending_approval && c->pending_approval_step == step_index) {
				c->has_pending_approval = false;
				c->pending_approval_step = 0u;
				c->pending_approval_cascade[0] = '\0';
			}
			return CSG_OK;
		}
	}
	return CSG_ERR_STATE;
}

static bool sse_extract_json_string(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap == 0u) return false;
	out[0] = '\0';
	char needle[96];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0 || (size_t)nlen >= sizeof(needle)) return false;

	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t') q++;
		if (*q == ':') {
			q++;
			while (*q == ' ' || *q == '\t') q++;
			if (*q != '"') return false;
			q++;
			size_t w = 0u;
			while (*q && *q != '"') {
				char ch = *q++;
				if (ch == '\\' && *q) {
					char esc = *q++;
					if (esc == 'n') ch = '\n';
					else if (esc == 'r') ch = '\r';
					else if (esc == 't') ch = '\t';
					else ch = esc;
				}
				if (w + 1u < cap) out[w++] = ch;
			}
			out[w] = '\0';
			return *q == '"';
		}
		p += (size_t)nlen;
	}
	return false;
}

static bool sse_extract_json_object(const char *json, const char *key, char *out, size_t cap) {
	if (!json || !key || !out || cap < 3u) return false;
	out[0] = '\0';
	char needle[96];
	int nlen = snprintf(needle, sizeof(needle), "\"%s\"", key);
	if (nlen <= 0 || (size_t)nlen >= sizeof(needle)) return false;

	const char *p = json;
	while ((p = strstr(p, needle)) != NULL) {
		const char *q = p + (size_t)nlen;
		while (*q == ' ' || *q == '\t') q++;
		if (*q == ':') {
			q++;
			while (*q == ' ' || *q == '\t') q++;
			if (*q != '{') return false;
			const char *start = q;
			int depth = 0;
			bool in_str = false;
			for (; *q; q++) {
				char ch = *q;
				if (in_str) {
					if (ch == '\\' && q[1]) { q++; continue; }
					if (ch == '"') in_str = false;
					continue;
				}
				if (ch == '"') { in_str = true; continue; }
				if (ch == '{') depth++;
				else if (ch == '}') {
					depth--;
					if (depth == 0) {
						size_t olen = (size_t)(q - start + 1);
						if (olen >= cap) olen = cap - 1u;
						memcpy(out, start, olen);
						out[olen] = '\0';
						return true;
					}
				}
			}
			return false;
		}
		p += (size_t)nlen;
	}
	return false;
}

void csg_orch_sse_parser_init(
	csg_orch_sse_parser_t *p,
	csg_orch_sse_delta_cb_t on_delta,
	void *user_data
) {
	if (!p) return;
	memset(p, 0, sizeof(*p));
	p->on_delta = on_delta;
	p->user_data = user_data;
}

static bool sse_process_event(csg_orch_sse_parser_t *p, const char *ev, size_t ev_len) {
	bool emitted = false;
	const char *line = ev;
	const char *end = ev + ev_len;

	while (line < end) {
		const char *nl = (const char *)memchr(line, '\n', (size_t)(end - line));
		size_t line_len = nl ? (size_t)(nl - line) : (size_t)(end - line);
		if (line_len > 0u && line[line_len - 1u] == '\r') {
			line_len--;
		}
		if (line_len >= 5u && strncmp(line, "data:", 5u) == 0) {
			const char *payload = line + 5u;
			size_t plen = line_len - 5u;
			while (plen > 0u && (*payload == ' ' || *payload == '\t')) {
				payload++;
				plen--;
			}
			if (plen == 6u && strncmp(payload, "[DONE]", 6u) == 0) {
				p->done = true;
				p->events_parsed++;
				if (p->on_delta) {
					csg_orch_sse_delta_t d;
					memset(&d, 0, sizeof(d));
					d.is_done = true;
					p->on_delta(&d, p->user_data);
				}
				emitted = true;
			} else if (plen > 0u) {
				char data_copy[CSG_ORCH_SSE_BUF_MAX];
				if (plen >= sizeof(data_copy)) plen = sizeof(data_copy) - 1u;
				memcpy(data_copy, payload, plen);
				data_copy[plen] = '\0';

				csg_orch_sse_delta_t d;
				memset(&d, 0, sizeof(d));
				if (sse_extract_json_string(data_copy, "text", d.text, sizeof(d.text))) {
					d.has_text = true;
				}
				if (sse_extract_json_string(data_copy, "thoughtSignature",
				                            d.thought_signature, sizeof(d.thought_signature))) {
					d.has_thought_signature = true;
				}
				char fc_obj[CSG_ORCH_SSE_CALL_MAX];
				if (sse_extract_json_object(data_copy, "functionCall", fc_obj, sizeof(fc_obj))) {
					d.has_function_call = true;
					sse_extract_json_string(fc_obj, "name",
					                        d.function_call_name, sizeof(d.function_call_name));
					if (!sse_extract_json_object(fc_obj, "args",
					                             d.function_call_args, sizeof(d.function_call_args))) {
						copy_str(d.function_call_args, sizeof(d.function_call_args), fc_obj);
					}
				}
				if (d.has_text || d.has_thought_signature || d.has_function_call) {
					p->events_parsed++;
					if (p->on_delta) {
						p->on_delta(&d, p->user_data);
					}
					emitted = true;
				}
			}
		}
		if (!nl) break;
		line = nl + 1;
	}
	return emitted;
}

int csg_orch_sse_feed_chunk(csg_orch_sse_parser_t *p, const char *chunk, size_t chunk_len) {
	if (!p || (chunk_len > 0u && !chunk)) return -1;
	if (chunk_len == 0u) return 0;
	if (p->len + chunk_len >= sizeof(p->buf)) return -1;

	memcpy(p->buf + p->len, chunk, chunk_len);
	p->len += chunk_len;
	p->buf[p->len] = '\0';

	int emitted = 0;
	size_t consumed = 0u;
	for (;;) {
		const char *cur = p->buf + consumed;
		size_t avail = p->len - consumed;
		const char *lf2 = NULL;
		const char *crlf2 = NULL;

		for (size_t i = 0u; i + 1u < avail; i++) {
			if (cur[i] == '\n' && cur[i + 1u] == '\n') {
				lf2 = cur + i;
				break;
			}
		}
		for (size_t i = 0u; i + 3u < avail; i++) {
			if (cur[i] == '\r' && cur[i + 1u] == '\n' &&
			    cur[i + 2u] == '\r' && cur[i + 3u] == '\n') {
				crlf2 = cur + i;
				break;
			}
		}

		const char *sep = NULL;
		size_t sep_len = 0u;
		if (lf2 && (!crlf2 || lf2 < crlf2)) {
			sep = lf2;
			sep_len = 2u;
		} else if (crlf2) {
			sep = crlf2;
			sep_len = 4u;
		} else {
			break;
		}

		size_t ev_len = (size_t)(sep - cur);
		if (sse_process_event(p, cur, ev_len)) {
			emitted++;
		}
		consumed += ev_len + sep_len;
	}

	if (consumed > 0u) {
		size_t rem = p->len - consumed;
		if (rem > 0u) {
			memmove(p->buf, p->buf + consumed, rem);
		}
		p->len = rem;
		p->buf[p->len] = '\0';
	}
	return emitted;
}

static csg_orch_step_t *client_upsert_step(csg_orch_client_t *c, uint32_t step_index) {
	for (uint32_t i = 0u; i < c->step_count; i++) {
		if (c->steps[i].step_index == step_index) {
			return &c->steps[i];
		}
	}
	if (c->step_count < CSG_ORCH_MAX_STEPS) {
		csg_orch_step_t *st = &c->steps[c->step_count++];
		memset(st, 0, sizeof(*st));
		st->step_index = step_index;
		return st;
	}
	return NULL;
}

static void client_upsert_diff(csg_orch_client_t *c, const csg_orch_state_update_t *u) {
	if (u->diff_path[0] == '\0') return;
	for (uint32_t i = 0u; i < c->diff_count; i++) {
		if (strcmp(c->diffs[i].path, u->diff_path) == 0) {
			c->diffs[i].additions = u->diff_additions;
			c->diffs[i].deletions = u->diff_deletions;
			copy_str(c->diffs[i].hunk, sizeof(c->diffs[i].hunk), u->diff_hunk);
			return;
		}
	}
	if (c->diff_count < CSG_ORCH_MAX_DIFFS) {
		csg_orch_diff_t *d = &c->diffs[c->diff_count++];
		memset(d, 0, sizeof(*d));
		copy_str(d->path, sizeof(d->path), u->diff_path);
		d->additions = u->diff_additions;
		d->deletions = u->diff_deletions;
		copy_str(d->hunk, sizeof(d->hunk), u->diff_hunk);
	}
}

static void client_upsert_subagent(csg_orch_client_t *c, const csg_orch_state_update_t *u) {
	const char *sid = u->subagent_id[0] != '\0' ? u->subagent_id :
	                  (u->parent_cascade_id[0] != '\0' ? u->conversation_id : "");
	if (sid[0] == '\0') return;

	csg_orch_subagent_t *node = NULL;
	for (uint32_t i = 0u; i < c->subagent_count; i++) {
		if (strcmp(c->subagents[i].cascade_id, sid) == 0) {
			node = &c->subagents[i];
			break;
		}
	}
	if (!node && c->subagent_count < CSG_ORCH_MAX_SUBAGENTS) {
		node = &c->subagents[c->subagent_count++];
		memset(node, 0, sizeof(*node));
		copy_str(node->cascade_id, sizeof(node->cascade_id), sid);
	}
	if (!node) return;

	if (u->parent_cascade_id[0] != '\0') {
		copy_str(node->parent_cascade_id, sizeof(node->parent_cascade_id), u->parent_cascade_id);
	}
	node->status = (csg_orch_run_status_t)u->status;
	node->needs_attention = (u->needs_attention != 0u);
	if (u->step_status == CSG_ORCH_STEP_CANCELED) {
		node->killed = true;
	}
	node->step_count++;
	if (u->tool_summary[0] != '\0') {
		copy_str(node->last_summary, sizeof(node->last_summary), u->tool_summary);
	} else if (u->text[0] != '\0') {
		copy_str(node->last_summary, sizeof(node->last_summary), u->text);
	}
}

static void client_apply_update(csg_orch_client_t *c, const csg_orch_state_update_t *u) {
	c->updates_received++;

	bool is_child = (u->parent_cascade_id[0] != '\0' &&
	                 strcmp(u->conversation_id, c->conversation_id) != 0);

	if (!is_child) {
		if (u->conversation_id[0] != '\0') {
			copy_str(c->conversation_id, sizeof(c->conversation_id), u->conversation_id);
		}
		if (u->trajectory_id[0] != '\0') {
			copy_str(c->trajectory_id, sizeof(c->trajectory_id), u->trajectory_id);
		}
		c->status = (csg_orch_run_status_t)u->status;
		c->phase = (csg_orch_phase_t)u->phase;
		c->fully_idle = (u->fully_idle != 0u);
		if (u->account_email[0] != '\0') {
			copy_str(c->account_email, sizeof(c->account_email), u->account_email);
		}

		if (u->step_type != CSG_ORCH_STYPE_UNSPECIFIED) {
			csg_orch_step_t *st = client_upsert_step(c, u->step_index);
			if (st) {
				st->turn_id = u->turn_id;
				st->step_type = (csg_orch_step_type_t)u->step_type;
				st->step_status = (csg_orch_step_status_t)u->step_status;
				st->generic_tool_id = u->generic_tool_id;
				st->needs_attention = (u->needs_attention != 0u);
				if (u->tool_name[0] != '\0') {
					copy_str(st->tool_name, sizeof(st->tool_name), u->tool_name);
				}
				if (u->tool_call_id[0] != '\0') {
					copy_str(st->tool_call_id, sizeof(st->tool_call_id), u->tool_call_id);
				}
				if (u->tool_summary[0] != '\0') {
					copy_str(st->tool_summary, sizeof(st->tool_summary), u->tool_summary);
				}
				if (u->tool_args[0] != '\0') {
					copy_str(st->tool_args, sizeof(st->tool_args), u->tool_args);
				}
				if (u->tool_result[0] != '\0') {
					copy_str(st->tool_result, sizeof(st->tool_result), u->tool_result);
				}
				if (u->thinking[0] != '\0') {
					if (u->is_delta) append_str(st->thinking, sizeof(st->thinking), u->thinking);
					else copy_str(st->thinking, sizeof(st->thinking), u->thinking);
				}
				if (u->thought_signature[0] != '\0') {
					copy_str(st->thought_signature, sizeof(st->thought_signature), u->thought_signature);
				}
				if (u->text[0] != '\0') {
					if (u->is_delta) append_str(st->text, sizeof(st->text), u->text);
					else copy_str(st->text, sizeof(st->text), u->text);
				}
				if (u->subagent_id[0] != '\0') {
					copy_str(st->subagent_id, sizeof(st->subagent_id), u->subagent_id);
				}
				if (u->error_message[0] != '\0') {
					copy_str(st->error_message, sizeof(st->error_message), u->error_message);
				}
			}
		}

		client_upsert_diff(c, u);
	}

	if (u->subagent_id[0] != '\0' || is_child) {
		client_upsert_subagent(c, u);
	}

	if (u->needs_attention != 0u && u->step_status == CSG_ORCH_STEP_WAITING) {
		c->has_pending_approval = true;
		c->pending_approval_step = u->step_index;
		copy_str(c->pending_approval_cascade, sizeof(c->pending_approval_cascade),
		         u->conversation_id);
	} else if (c->has_pending_approval &&
	           c->pending_approval_step == u->step_index &&
	           u->step_status != CSG_ORCH_STEP_WAITING) {
		c->has_pending_approval = false;
	}

	if (c->on_update) {
		c->on_update(u, c->on_update_ud);
	}
}

void csg_orch_client_set_page(csg_orch_client_t *c, csg_orch_page_kind_t page) {
	if (!c) return;
	c->page_kind = page;
}

bool csg_orch_client_show_folder_branch_prompt(const csg_orch_client_t *c) {
	if (!c) return false;
	return (c->page_kind == CSG_ORCH_PAGE_NEW_CONVERSATION) && (c->step_count == 0u);
}

int csg_orch_client_poll(csg_orch_client_t *c, uint64_t now_ms) {
	if (!c || !c->transport) return 0;
	csg_transport_poll(c->transport, now_ms);

	int handled = 0;
	uint8_t buf[CSG_ORCH_FRAME_MAX];
	csg_channel_t chan = CSG_CHAN_RELIABLE_ORDERED;

	for (;;) {
		int n = csg_transport_recv(c->transport, buf, sizeof(buf), &chan);
		if (n <= 0) break;

		csg_orch_frame_t frame;
		if (!csg_orch_frame_decode(buf, (size_t)n, &frame)) {
			continue;
		}
		handled++;

		if (frame.type == CSG_ORCH_MSG_START_CASCADE_ACK) {
			if (frame.u.start_ack.ok) {
				c->started = true;
				copy_str(c->conversation_id, sizeof(c->conversation_id),
				         frame.u.start_ack.cascade_id);
				copy_str(c->trajectory_id, sizeof(c->trajectory_id),
				         frame.u.start_ack.trajectory_id);
				c->status = (csg_orch_run_status_t)frame.u.start_ack.status;
			}
		} else if (frame.type == CSG_ORCH_MSG_AGENT_STATE_UPDATE) {
			client_apply_update(c, &frame.u.update);
		}
	}

	return handled;
}

/* =========================================================================
 * Server-side Orchestrator Runtime
 * ========================================================================= */

static bool server_enqueue(csg_orch_server_t *s, const csg_orch_frame_t *f) {
	if (s->out_count >= CSG_ORCH_MAX_QUEUE) return false;
	s->out_queue[s->out_tail] = *f;
	s->out_tail = (s->out_tail + 1u) % CSG_ORCH_MAX_QUEUE;
	s->out_count++;
	return true;
}

static void server_flush_queue(csg_orch_server_t *s) {
	while (s->out_count > 0u) {
		const csg_orch_frame_t *f = &s->out_queue[s->out_head];
		csg_err_t err = send_frame(s->transport, CSG_CHAN_RELIABLE_ORDERED, f);
		if (err == CSG_ERR_WOULD_BLOCK) {
			break;
		}
		s->out_head = (s->out_head + 1u) % CSG_ORCH_MAX_QUEUE;
		s->out_count--;
	}
}

static void server_init_update(
	csg_orch_server_t *s,
	csg_orch_frame_t *f,
	csg_orch_step_type_t stype,
	csg_orch_step_status_t sstatus,
	uint32_t step_index
) {
	memset(f, 0, sizeof(*f));
	f->type = CSG_ORCH_MSG_AGENT_STATE_UPDATE;
	csg_orch_state_update_t *u = &f->u.update;
	copy_str(u->conversation_id, sizeof(u->conversation_id), s->cascade_id);
	copy_str(u->trajectory_id, sizeof(u->trajectory_id), s->trajectory_id);
	copy_str(u->model_id, sizeof(u->model_id), s->model_id);
	copy_str(u->account_email, sizeof(u->account_email), s->active_account_email);
	u->status = (uint8_t)s->status;
	u->phase = (uint8_t)s->phase;
	u->fully_idle = s->fully_idle ? 1u : 0u;
	u->provider_id = (uint8_t)s->provider_id;
	u->account_role = s->active_account_role;
	u->quota_pct = s->active_quota_pct;
	u->turn_id = s->active_turn_id;
	u->seq = ++s->update_seq;
	u->step_index = step_index;
	u->step_type = (uint16_t)stype;
	u->step_status = (uint8_t)sstatus;
}

static void server_record_sync(csg_orch_server_t *s, const char *status_tag, uint64_t now_ms) {
	if (!s->sync) return;
	char key[CSG_SYNC_KEY_MAX];
	char val[CSG_SYNC_VALUE_MAX];
	snprintf(key, sizeof(key), "cascade:%s:turn:%u", s->cascade_id, s->active_turn_id);
	snprintf(val, sizeof(val),
	         "{\"cascadeId\":\"%s\",\"turnId\":%u,\"status\":\"%s\",\"steps\":%u}",
	         s->cascade_id, s->active_turn_id, status_tag, s->next_step_index);
	csg_sync_append(s->sync, CSG_SYNC_OP_PUT, key,
	                (const uint8_t *)val, (uint16_t)strlen(val), now_ms);
}

static void server_select_account(csg_orch_server_t *s, int64_t now_sec) {
	s->active_account_id[0] = '\0';
	s->active_account_email[0] = '\0';
	s->active_account_role = (uint8_t)CSG_ROLE_PRIMARY;
	s->active_quota_pct = 100u;

	if (!s->accounts) return;
	csg_selection_result_t sel = csg_accounts_select_for_inference(
		s->accounts, s->model_id, now_sec
	);
	if (sel.account) {
		copy_str(s->active_account_id, sizeof(s->active_account_id), sel.account->id);
		copy_str(s->active_account_email, sizeof(s->active_account_email), sel.account->email);
		s->active_account_role = (uint8_t)sel.account->role;
		const csg_model_quota_t *q = csg_account_find_quota_const(sel.account, s->model_id);
		if (q) {
			int pct = (int)(q->remaining_pct + 0.5);
			if (pct < 0) pct = 0;
			if (pct > 100) pct = 100;
			s->active_quota_pct = (uint8_t)pct;
		}
	}
}

static void server_build_default_script(csg_orch_server_t *s, const char *prompt) {
	s->script_len = 0u;
	s->script_cursor = 0u;

	/* Step A: Thinking */
	csg_orch_action_t *a0 = &s->script[s->script_len++];
	memset(a0, 0, sizeof(*a0));
	a0->kind = CSG_ORCH_ACT_THINK;
	snprintf(a0->text, sizeof(a0->text),
	         "Inspecting workspace and selecting %s native tool binding for prompt.",
	         csg_orch_provider_slug(s->provider_id));

	/* Step B: Native tool call */
	csg_orch_action_t *a1 = &s->script[s->script_len++];
	memset(a1, 0, sizeof(*a1));
	a1->kind = CSG_ORCH_ACT_TOOL;
	a1->tool_id = CSG_ORCH_GTOOL_RUN_COMMAND;
	a1->require_approval = (s->perm_preset == CSG_ORCH_PERM_REQUEST_REVIEW);
	copy_str(a1->arg_key, sizeof(a1->arg_key), "command");
	copy_str(a1->arg_val, sizeof(a1->arg_val), "git status -s");
	copy_str(a1->summary, sizeof(a1->summary), "Check repository status");
	copy_str(a1->result, sizeof(a1->result), "exit_code=0 clean working tree");

	/* Step C: Streamed assistant markdown chunks */
	csg_orch_action_t *a2 = &s->script[s->script_len++];
	memset(a2, 0, sizeof(*a2));
	a2->kind = CSG_ORCH_ACT_TEXT_CHUNK;
	snprintf(a2->text, sizeof(a2->text), "Completed request: \"%.80s\". ", prompt ? prompt : "");

	csg_orch_action_t *a3 = &s->script[s->script_len++];
	memset(a3, 0, sizeof(*a3));
	a3->kind = CSG_ORCH_ACT_TEXT_CHUNK;
	copy_str(a3->text, sizeof(a3->text), "Verified through CSG1 transport and native tool adapter.");
}

static void server_finish_turn(csg_orch_server_t *s, uint64_t now_ms, int http_status) {
	s->status = CSG_ORCH_RUN_IDLE;
	s->phase = CSG_ORCH_PHASE_IDLE;
	s->fully_idle = true;
	s->turn_active = false;
	s->waiting_approval = false;
	s->subagent_active = false;
	s->has_custom_script = false;

	if (s->accounts && s->active_account_id[0] != '\0') {
		csg_accounts_record_result(
			s->accounts, s->active_account_id, s->model_id,
			http_status, (int64_t)(now_ms / 1000u), http_status == 429 ? 60 : 0
		);
	}

	csg_orch_frame_t f;
	server_init_update(s, &f, CSG_ORCH_STYPE_FINISH, CSG_ORCH_STEP_DONE, s->next_step_index++);
	server_enqueue(s, &f);

	if (http_status == 200) {
		s->turns_completed++;
		server_record_sync(s, "DONE", now_ms);
	} else {
		s->turns_errored++;
		server_record_sync(s, "ERROR", now_ms);
	}
}

static void server_execute_tool_action(
	csg_orch_server_t *s,
	const csg_orch_action_t *act,
	uint32_t step_idx
) {
	csg_orch_native_tool_t native_call;
	csg_orch_translate_tool_call(
		s->provider_id, act->tool_id,
		act->arg_key, act->arg_val,
		&native_call
	);

	csg_orch_step_type_t stype = generic_tool_to_step_type(act->tool_id);
	char call_id[CSG_ORCH_ID_MAX];
	snprintf(call_id, sizeof(call_id), "call-%u-%u", s->active_turn_id, step_idx);

	/* Emit RUNNING */
	s->phase = CSG_ORCH_PHASE_WORKING;
	csg_orch_frame_t f_run;
	server_init_update(s, &f_run, stype, CSG_ORCH_STEP_RUNNING, step_idx);
	f_run.u.update.generic_tool_id = act->tool_id;
	copy_str(f_run.u.update.tool_name, sizeof(f_run.u.update.tool_name), native_call.name);
	copy_str(f_run.u.update.tool_call_id, sizeof(f_run.u.update.tool_call_id), call_id);
	copy_str(f_run.u.update.tool_summary, sizeof(f_run.u.update.tool_summary), act->summary);
	if (native_call.has_param) {
		format_tool_args_json(f_run.u.update.tool_args, sizeof(f_run.u.update.tool_args),
		                      native_call.first_param_key, native_call.first_param_val);
	}
	server_enqueue(s, &f_run);

	/* Execute callback or use scripted result */
	char result_buf[CSG_ORCH_SHORT_MAX];
	bool ok = true;
	if (s->tool_exec) {
		result_buf[0] = '\0';
		ok = s->tool_exec(s->provider_id, &native_call, result_buf, sizeof(result_buf), s->tool_exec_ud);
	} else {
		copy_str(result_buf, sizeof(result_buf),
		         act->result[0] != '\0' ? act->result : "ok");
	}

	/* Emit DONE or ERROR */
	csg_orch_frame_t f_done;
	server_init_update(s, &f_done, stype, ok ? CSG_ORCH_STEP_DONE : CSG_ORCH_STEP_ERROR, step_idx);
	f_done.u.update.generic_tool_id = act->tool_id;
	copy_str(f_done.u.update.tool_name, sizeof(f_done.u.update.tool_name), native_call.name);
	copy_str(f_done.u.update.tool_call_id, sizeof(f_done.u.update.tool_call_id), call_id);
	copy_str(f_done.u.update.tool_summary, sizeof(f_done.u.update.tool_summary), act->summary);
	copy_str(f_done.u.update.tool_result, sizeof(f_done.u.update.tool_result), result_buf);
	if (!ok) {
		f_done.u.update.error_code = 1;
		copy_str(f_done.u.update.error_message, sizeof(f_done.u.update.error_message), result_buf);
	}
	server_enqueue(s, &f_done);
}

static void server_handle_rpc(csg_orch_server_t *s, const csg_orch_frame_t *f, uint64_t now_ms) {
	switch (f->type) {
	case CSG_ORCH_MSG_START_CASCADE: {
		copy_str(s->cascade_id, sizeof(s->cascade_id), f->u.start_req.cascade_id);
		snprintf(s->trajectory_id, sizeof(s->trajectory_id), "traj-%.58s", s->cascade_id);
		copy_str(s->workspace_uri, sizeof(s->workspace_uri), f->u.start_req.workspace_uri);
		copy_str(s->model_id, sizeof(s->model_id), f->u.start_req.model_id);
		s->provider_id = f->u.start_req.provider_id;
		s->perm_preset = (csg_orch_perm_preset_t)f->u.start_req.perm_preset;
		s->status = CSG_ORCH_RUN_IDLE;
		s->phase = CSG_ORCH_PHASE_IDLE;
		s->fully_idle = true;

		csg_orch_frame_t ack;
		memset(&ack, 0, sizeof(ack));
		ack.type = CSG_ORCH_MSG_START_CASCADE_ACK;
		copy_str(ack.u.start_ack.cascade_id, sizeof(ack.u.start_ack.cascade_id), s->cascade_id);
		copy_str(ack.u.start_ack.trajectory_id, sizeof(ack.u.start_ack.trajectory_id), s->trajectory_id);
		ack.u.start_ack.status = (uint8_t)CSG_ORCH_RUN_IDLE;
		ack.u.start_ack.ok = 1u;
		server_enqueue(s, &ack);
		break;
	}

	case CSG_ORCH_MSG_SEND_USER_MESSAGE: {
		if (f->u.send_msg.cascade_id[0] != '\0') {
			copy_str(s->cascade_id, sizeof(s->cascade_id), f->u.send_msg.cascade_id);
		}
		if (s->trajectory_id[0] == '\0') {
			snprintf(s->trajectory_id, sizeof(s->trajectory_id), "traj-%.58s", s->cascade_id);
		}
		if (f->u.send_msg.model_id[0] != '\0') {
			copy_str(s->model_id, sizeof(s->model_id), f->u.send_msg.model_id);
		}
		s->provider_id = f->u.send_msg.provider_id;
		s->perm_preset = (csg_orch_perm_preset_t)f->u.send_msg.perm_preset;
		s->active_turn_id = f->u.send_msg.turn_id;

		server_select_account(s, (int64_t)(now_ms / 1000u));

		s->status = CSG_ORCH_RUN_RUNNING;
		s->phase = CSG_ORCH_PHASE_LOADING;
		s->fully_idle = false;
		s->turn_active = true;
		s->waiting_approval = false;
		s->subagent_active = false;

		if (!s->has_custom_script) {
			server_build_default_script(s, f->u.send_msg.text);
		} else {
			s->script_cursor = 0u;
		}

		/* Emit USER_INPUT step immediately */
		csg_orch_frame_t umsg;
		server_init_update(s, &umsg, CSG_ORCH_STYPE_USER_INPUT, CSG_ORCH_STEP_DONE, s->next_step_index++);
		copy_str(umsg.u.update.text, sizeof(umsg.u.update.text), f->u.send_msg.text);
		server_enqueue(s, &umsg);
		break;
	}

	case CSG_ORCH_MSG_USER_INTERACTION: {
		if (!s->waiting_approval) break;
		if (f->u.interaction.step_index != s->waiting_step_index) break;

		s->waiting_approval = false;
		const csg_orch_action_t *act = &s->script[s->script_cursor];

		if (f->u.interaction.approved) {
			s->approvals_granted++;
			server_execute_tool_action(s, act, s->waiting_step_index);
			s->script_cursor++;
		} else {
			s->approvals_denied++;
			csg_orch_frame_t f_deny;
			server_init_update(s, &f_deny, generic_tool_to_step_type(act->tool_id),
			                   CSG_ORCH_STEP_CANCELED, s->waiting_step_index);
			f_deny.u.update.generic_tool_id = act->tool_id;
			copy_str(f_deny.u.update.tool_name, sizeof(f_deny.u.update.tool_name),
			         csg_orch_native_tool_name(s->provider_id, act->tool_id));
			snprintf(f_deny.u.update.tool_call_id, sizeof(f_deny.u.update.tool_call_id),
			         "call-%u-%u", s->active_turn_id, s->waiting_step_index);
			copy_str(f_deny.u.update.tool_result, sizeof(f_deny.u.update.tool_result),
			         f->u.interaction.reason[0] != '\0' ? f->u.interaction.reason : "User denied tool call");
			server_enqueue(s, &f_deny);
			s->script_cursor++;
		}
		break;
	}

	case CSG_ORCH_MSG_CANCEL_INVOCATION: {
		if (!s->turn_active && !s->waiting_approval) break;

		/* Emit CANCELING transition */
		s->status = CSG_ORCH_RUN_CANCELING;
		s->phase = CSG_ORCH_PHASE_IDLE;
		csg_orch_frame_t f_canceling;
		server_init_update(s, &f_canceling, CSG_ORCH_STYPE_PLANNER_RESPONSE,
		                   CSG_ORCH_STEP_CANCELED, s->next_step_index++);
		copy_str(f_canceling.u.update.text, sizeof(f_canceling.u.update.text),
		         f->u.cancel.force_stop_tree ? "Cascade tree force-stopped" : "Cascade invocation canceled");
		server_enqueue(s, &f_canceling);

		/* If force_stop_tree and a subagent was running, cancel the subagent too */
		if (f->u.cancel.force_stop_tree && s->subagent_active) {
			csg_orch_frame_t f_sub;
			server_init_update(s, &f_sub, CSG_ORCH_STYPE_INVOKE_SUBAGENT,
			                   CSG_ORCH_STEP_CANCELED, s->subagent_step_index);
			copy_str(f_sub.u.update.conversation_id, sizeof(f_sub.u.update.conversation_id), s->subagent_id);
			copy_str(f_sub.u.update.parent_cascade_id, sizeof(f_sub.u.update.parent_cascade_id), s->cascade_id);
			copy_str(f_sub.u.update.subagent_id, sizeof(f_sub.u.update.subagent_id), s->subagent_id);
			f_sub.u.update.status = (uint8_t)CSG_ORCH_RUN_IDLE;
			f_sub.u.update.fully_idle = 1u;
			server_enqueue(s, &f_sub);
			s->subagent_active = false;
		}

		/* Transition to IDLE + fullyIdle=true */
		s->status = CSG_ORCH_RUN_IDLE;
		s->fully_idle = true;
		s->turn_active = false;
		s->waiting_approval = false;
		s->has_custom_script = false;
		s->turns_canceled++;

		csg_orch_frame_t f_idle;
		server_init_update(s, &f_idle, CSG_ORCH_STYPE_FINISH, CSG_ORCH_STEP_CANCELED, s->next_step_index++);
		server_enqueue(s, &f_idle);
		server_record_sync(s, "CANCELED", now_ms);
		break;
	}

	case CSG_ORCH_MSG_REVERT_STEP: {
		csg_orch_frame_t f_rev;
		server_init_update(s, &f_rev, CSG_ORCH_STYPE_CHECKPOINT, CSG_ORCH_STEP_CLEARED, f->u.revert.step_index);
		copy_str(f_rev.u.update.text, sizeof(f_rev.u.update.text), "Reverted to checkpoint");
		server_enqueue(s, &f_rev);
		break;
	}

	default:
		break;
	}
}

static void server_advance_turn(csg_orch_server_t *s, uint64_t now_ms) {
	if (!s->turn_active || s->waiting_approval) return;

	if (s->script_cursor >= s->script_len) {
		server_finish_turn(s, now_ms, 200);
		return;
	}

	const csg_orch_action_t *act = &s->script[s->script_cursor];

	switch (act->kind) {
	case CSG_ORCH_ACT_THINK: {
		s->phase = CSG_ORCH_PHASE_THINKING;
		uint32_t idx = s->next_step_index++;
		csg_orch_frame_t f;
		server_init_update(s, &f, CSG_ORCH_STYPE_PLANNER_RESPONSE, CSG_ORCH_STEP_GENERATING, idx);
		copy_str(f.u.update.thinking, sizeof(f.u.update.thinking), act->text);
		if (act->thought_signature[0] != '\0') {
			copy_str(f.u.update.thought_signature, sizeof(f.u.update.thought_signature),
			         act->thought_signature);
		}
		server_enqueue(s, &f);

		s->phase = CSG_ORCH_PHASE_THINKING_ELLIPSIS;
		csg_orch_frame_t f2;
		server_init_update(s, &f2, CSG_ORCH_STYPE_PLANNER_RESPONSE, CSG_ORCH_STEP_DONE, idx);
		server_enqueue(s, &f2);
		s->script_cursor++;
		break;
	}

	case CSG_ORCH_ACT_TOOL: {
		uint32_t idx = s->next_step_index++;
		bool needs_gate = act->require_approval && (s->perm_preset == CSG_ORCH_PERM_REQUEST_REVIEW);
		if (needs_gate) {
			s->waiting_approval = true;
			s->waiting_step_index = idx;
			copy_str(s->waiting_cascade_id, sizeof(s->waiting_cascade_id), s->cascade_id);
			s->phase = CSG_ORCH_PHASE_WORKING;

			csg_orch_frame_t f_wait;
			server_init_update(s, &f_wait, generic_tool_to_step_type(act->tool_id),
			                   CSG_ORCH_STEP_WAITING, idx);
			f_wait.u.update.needs_attention = 1u;
			f_wait.u.update.generic_tool_id = act->tool_id;
			copy_str(f_wait.u.update.tool_name, sizeof(f_wait.u.update.tool_name),
			         csg_orch_native_tool_name(s->provider_id, act->tool_id));
			snprintf(f_wait.u.update.tool_call_id, sizeof(f_wait.u.update.tool_call_id),
			         "call-%u-%u", s->active_turn_id, idx);
			copy_str(f_wait.u.update.tool_summary, sizeof(f_wait.u.update.tool_summary), act->summary);
			if (act->arg_key[0] != '\0') {
				format_tool_args_json(f_wait.u.update.tool_args, sizeof(f_wait.u.update.tool_args),
				                      act->arg_key, act->arg_val);
			}
			server_enqueue(s, &f_wait);
			/* Pause until CSG_ORCH_MSG_USER_INTERACTION arrives */
			return;
		}
		server_execute_tool_action(s, act, idx);
		s->script_cursor++;
		break;
	}

	case CSG_ORCH_ACT_FILE_DIFF: {
		uint32_t idx = s->next_step_index++;
		s->phase = CSG_ORCH_PHASE_WORKING;
		csg_orch_frame_t f;
		server_init_update(s, &f, CSG_ORCH_STYPE_CODE_ACTION, CSG_ORCH_STEP_DONE, idx);
		f.u.update.generic_tool_id = CSG_ORCH_GTOOL_EDIT_FILE;
		copy_str(f.u.update.tool_name, sizeof(f.u.update.tool_name),
		         csg_orch_native_tool_name(s->provider_id, CSG_ORCH_GTOOL_EDIT_FILE));
		copy_str(f.u.update.tool_summary, sizeof(f.u.update.tool_summary), act->summary);
		copy_str(f.u.update.diff_path, sizeof(f.u.update.diff_path), act->path);
		f.u.update.diff_additions = act->diff_additions;
		f.u.update.diff_deletions = act->diff_deletions;
		copy_str(f.u.update.diff_hunk, sizeof(f.u.update.diff_hunk), act->hunk);
		server_enqueue(s, &f);
		s->script_cursor++;
		break;
	}

	case CSG_ORCH_ACT_SUBAGENT: {
		/* Two-stage subagent spawn + join so cancellation can interrupt mid-flight */
		if (!s->subagent_active) {
			s->subagent_active = true;
			s->subagent_stage = 0u;
			s->subagent_step_index = s->next_step_index++;
			copy_str(s->subagent_id, sizeof(s->subagent_id),
			         act->subagent_id[0] != '\0' ? act->subagent_id : "subagent-1");

			s->phase = CSG_ORCH_PHASE_WORKING;
			csg_orch_frame_t f_spawn;
			server_init_update(s, &f_spawn, CSG_ORCH_STYPE_INVOKE_SUBAGENT,
			                   CSG_ORCH_STEP_RUNNING, s->subagent_step_index);
			f_spawn.u.update.generic_tool_id = CSG_ORCH_GTOOL_SPAWN_AGENT;
			copy_str(f_spawn.u.update.subagent_id, sizeof(f_spawn.u.update.subagent_id), s->subagent_id);
			copy_str(f_spawn.u.update.parent_cascade_id, sizeof(f_spawn.u.update.parent_cascade_id), s->cascade_id);
			copy_str(f_spawn.u.update.tool_summary, sizeof(f_spawn.u.update.tool_summary), act->summary);
			server_enqueue(s, &f_spawn);

			/* Child trajectory running event */
			csg_orch_frame_t f_child;
			server_init_update(s, &f_child, CSG_ORCH_STYPE_PLANNER_RESPONSE,
			                   CSG_ORCH_STEP_RUNNING, 0u);
			copy_str(f_child.u.update.conversation_id, sizeof(f_child.u.update.conversation_id), s->subagent_id);
			copy_str(f_child.u.update.parent_cascade_id, sizeof(f_child.u.update.parent_cascade_id), s->cascade_id);
			copy_str(f_child.u.update.subagent_id, sizeof(f_child.u.update.subagent_id), s->subagent_id);
			copy_str(f_child.u.update.text, sizeof(f_child.u.update.text), act->text);
			server_enqueue(s, &f_child);
			s->subagent_stage = 1u;
		} else {
			/* Join subagent result back to parent INVOKE_SUBAGENT step */
			csg_orch_frame_t f_child_done;
			server_init_update(s, &f_child_done, CSG_ORCH_STYPE_FINISH,
			                   CSG_ORCH_STEP_DONE, 1u);
			copy_str(f_child_done.u.update.conversation_id, sizeof(f_child_done.u.update.conversation_id), s->subagent_id);
			copy_str(f_child_done.u.update.parent_cascade_id, sizeof(f_child_done.u.update.parent_cascade_id), s->cascade_id);
			copy_str(f_child_done.u.update.subagent_id, sizeof(f_child_done.u.update.subagent_id), s->subagent_id);
			f_child_done.u.update.status = (uint8_t)CSG_ORCH_RUN_IDLE;
			f_child_done.u.update.fully_idle = 1u;
			copy_str(f_child_done.u.update.text, sizeof(f_child_done.u.update.text), act->result);
			server_enqueue(s, &f_child_done);

			csg_orch_frame_t f_join;
			server_init_update(s, &f_join, CSG_ORCH_STYPE_INVOKE_SUBAGENT,
			                   CSG_ORCH_STEP_DONE, s->subagent_step_index);
			f_join.u.update.generic_tool_id = CSG_ORCH_GTOOL_SPAWN_AGENT;
			copy_str(f_join.u.update.subagent_id, sizeof(f_join.u.update.subagent_id), s->subagent_id);
			copy_str(f_join.u.update.parent_cascade_id, sizeof(f_join.u.update.parent_cascade_id), s->cascade_id);
			copy_str(f_join.u.update.tool_summary, sizeof(f_join.u.update.tool_summary), act->summary);
			copy_str(f_join.u.update.tool_result, sizeof(f_join.u.update.tool_result), act->result);
			server_enqueue(s, &f_join);

			s->subagent_active = false;
			s->script_cursor++;
		}
		break;
	}

	case CSG_ORCH_ACT_TEXT_CHUNK: {
		/* Stream consecutive text chunks into one PLANNER_RESPONSE step */
		uint32_t step_idx = s->next_step_index;
		bool more_chunks = (s->script_cursor + 1u < s->script_len &&
		                    s->script[s->script_cursor + 1u].kind == CSG_ORCH_ACT_TEXT_CHUNK);

		s->phase = CSG_ORCH_PHASE_WORKING;
		csg_orch_frame_t f;
		server_init_update(s, &f, CSG_ORCH_STYPE_PLANNER_RESPONSE,
		                   more_chunks ? CSG_ORCH_STEP_GENERATING : CSG_ORCH_STEP_DONE,
		                   step_idx);
		f.u.update.is_delta = 1u;
		copy_str(f.u.update.text, sizeof(f.u.update.text), act->text);
		server_enqueue(s, &f);

		s->script_cursor++;
		if (!more_chunks) {
			s->next_step_index++;
		}
		break;
	}

	case CSG_ORCH_ACT_ERROR: {
		uint32_t idx = s->next_step_index++;
		csg_orch_frame_t f;
		server_init_update(s, &f, CSG_ORCH_STYPE_ERROR_MESSAGE, CSG_ORCH_STEP_ERROR, idx);
		f.u.update.error_code = act->error_code != 0 ? act->error_code : 500;
		copy_str(f.u.update.error_message, sizeof(f.u.update.error_message),
		         act->text[0] != '\0' ? act->text : "Upstream provider error");
		server_enqueue(s, &f);
		s->script_cursor = s->script_len;
		server_finish_turn(s, now_ms, act->error_code != 0 ? act->error_code : 500);
		break;
	}

	default:
		s->script_cursor++;
		break;
	}
}

void csg_orch_server_init(
	csg_orch_server_t *s,
	csg_transport_t *transport,
	csg_account_store_t *accounts,
	csg_sync_state_t *sync,
	csg_orch_tool_exec_fn tool_exec,
	void *tool_exec_ud
) {
	if (!s) return;
	memset(s, 0, sizeof(*s));
	s->transport = transport;
	s->accounts = accounts;
	s->sync = sync;
	s->tool_exec = tool_exec;
	s->tool_exec_ud = tool_exec_ud;
	s->status = CSG_ORCH_RUN_IDLE;
	s->phase = CSG_ORCH_PHASE_IDLE;
	s->fully_idle = true;
	csg_orch_roles_init_default(&s->roles);
	csg_orch_conv_registry_init(&s->conv_bindings);
}

void csg_orch_roles_init_default(csg_orch_model_roles_t *roles) {
	if (!roles) return;
	memset(roles, 0, sizeof(*roles));
	copy_str(roles->orchestrator_model, sizeof(roles->orchestrator_model), "gemini-4-neon-medium");
	copy_str(roles->executor_model, sizeof(roles->executor_model), "gemini-2.5-flash");
	copy_str(roles->subagent_model, sizeof(roles->subagent_model), "gemini-2.5-flash");
	roles->coordinator_provider = CSG_ORCH_PROV_ANTIGRAVITY;
	roles->executor_provider = CSG_ORCH_PROV_ANTIGRAVITY;
	roles->subagent_provider = CSG_ORCH_PROV_ANTIGRAVITY;
}

bool csg_orch_roles_validate(const csg_orch_model_roles_t *roles) {
	if (!roles) return false;
	if (roles->orchestrator_model[0] == '\0') return false;
	if (roles->executor_model[0] == '\0') return false;
	if (roles->subagent_model[0] == '\0') return false;
	if (roles->coordinator_provider > CSG_ORCH_PROV_FREEBUFF) return false;
	if (roles->executor_provider > CSG_ORCH_PROV_FREEBUFF) return false;
	if (roles->subagent_provider > CSG_ORCH_PROV_FREEBUFF) return false;
	return true;
}

void csg_orch_conv_registry_init(csg_orch_conv_registry_t *reg) {
	if (!reg) return;
	memset(reg, 0, sizeof(*reg));
}

bool csg_orch_conv_bind(
	csg_orch_conv_registry_t *reg,
	const char *conversation_id,
	const csg_orch_model_roles_t *roles,
	csg_orch_perm_preset_t perm_preset,
	csg_orch_page_kind_t page_kind
) {
	if (!reg || !conversation_id || conversation_id[0] == '\0' || !csg_orch_roles_validate(roles)) {
		return false;
	}
	for (uint32_t i = 0u; i < CSG_ORCH_MAX_CONVS; i++) {
		if (reg->slots[i].in_use && strcmp(reg->slots[i].conversation_id, conversation_id) == 0) {
			reg->slots[i].roles = *roles;
			reg->slots[i].perm_preset = perm_preset;
			reg->slots[i].page_kind = page_kind;
			return true;
		}
	}
	for (uint32_t i = 0u; i < CSG_ORCH_MAX_CONVS; i++) {
		if (!reg->slots[i].in_use) {
			reg->slots[i].in_use = true;
			copy_str(reg->slots[i].conversation_id, sizeof(reg->slots[i].conversation_id), conversation_id);
			reg->slots[i].roles = *roles;
			reg->slots[i].perm_preset = perm_preset;
			reg->slots[i].page_kind = page_kind;
			reg->slots[i].last_turn_id = 0u;
			reg->count++;
			return true;
		}
	}
	return false;
}

const csg_orch_conv_binding_t *csg_orch_conv_restore(
	const csg_orch_conv_registry_t *reg,
	const char *conversation_id
) {
	if (!reg || !conversation_id || conversation_id[0] == '\0') return NULL;
	for (uint32_t i = 0u; i < CSG_ORCH_MAX_CONVS; i++) {
		if (reg->slots[i].in_use && strcmp(reg->slots[i].conversation_id, conversation_id) == 0) {
			return &reg->slots[i];
		}
	}
	return NULL;
}

bool csg_orch_dispatch_for_role(
	const csg_orch_model_roles_t *roles,
	const char *conversation_id,
	csg_orch_dispatch_role_t role,
	csg_orch_dispatch_target_t *out
) {
	if (!roles || !out || !csg_orch_roles_validate(roles)) return false;
	memset(out, 0, sizeof(*out));
	if (role == CSG_ORCH_ROLE_EXECUTOR) {
		out->provider_id = roles->executor_provider;
		out->model_id = roles->executor_model;
	} else if (role == CSG_ORCH_ROLE_SUBAGENT) {
		out->provider_id = roles->subagent_provider;
		out->model_id = roles->subagent_model;
	} else {
		out->provider_id = roles->coordinator_provider;
		out->model_id = roles->orchestrator_model;
	}
	return csg_orch_harness_prepare(
		out->provider_id,
		conversation_id,
		out->model_id,
		out->session_uuid,
		out->user_agent,
		sizeof(out->user_agent)
	);
}

void csg_orch_server_set_turn_script(
	csg_orch_server_t *s,
	const csg_orch_action_t *actions,
	uint32_t count
) {
	if (!s || !actions || count == 0u) return;
	if (count > CSG_ORCH_MAX_SCRIPT) count = CSG_ORCH_MAX_SCRIPT;
	memcpy(s->script, actions, sizeof(csg_orch_action_t) * count);
	s->script_len = count;
	s->script_cursor = 0u;
	s->has_custom_script = true;
}

int csg_orch_server_step(csg_orch_server_t *s, uint64_t now_ms) {
	if (!s || !s->transport) return 0;

	csg_transport_poll(s->transport, now_ms);

	int events = 0;
	uint8_t buf[CSG_ORCH_FRAME_MAX];
	csg_channel_t chan = CSG_CHAN_RELIABLE_ORDERED;

	for (;;) {
		int n = csg_transport_recv(s->transport, buf, sizeof(buf), &chan);
		if (n <= 0) break;

		csg_orch_frame_t frame;
		if (!csg_orch_frame_decode(buf, (size_t)n, &frame)) {
			continue;
		}
		server_handle_rpc(s, &frame, now_ms);
		events++;
	}

	if (s->turn_active && !s->waiting_approval) {
		server_advance_turn(s, now_ms);
		events++;
	}

	server_flush_queue(s);
	csg_transport_poll(s->transport, now_ms);
	return events;
}
