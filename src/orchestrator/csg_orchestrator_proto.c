#include "orchestrator/csg_orchestrator_proto.h"

#include <stdio.h>
#include <string.h>

/* --- Exact stock enum name tables from parity/reverse/bundles/main.js --- */

const char *csg_orch_run_status_name(csg_orch_run_status_t status) {
	switch (status) {
	case CSG_ORCH_RUN_UNSPECIFIED: return "CASCADE_RUN_STATUS_UNSPECIFIED";
	case CSG_ORCH_RUN_IDLE:        return "CASCADE_RUN_STATUS_IDLE";
	case CSG_ORCH_RUN_RUNNING:     return "CASCADE_RUN_STATUS_RUNNING";
	case CSG_ORCH_RUN_CANCELING:   return "CASCADE_RUN_STATUS_CANCELING";
	case CSG_ORCH_RUN_BUSY:        return "CASCADE_RUN_STATUS_BUSY";
	default:                       return "CASCADE_RUN_STATUS_UNSPECIFIED";
	}
}

const char *csg_orch_step_status_name(csg_orch_step_status_t status) {
	switch (status) {
	case CSG_ORCH_STEP_UNSPECIFIED: return "CORTEX_STEP_STATUS_UNSPECIFIED";
	case CSG_ORCH_STEP_PENDING:     return "CORTEX_STEP_STATUS_PENDING";
	case CSG_ORCH_STEP_RUNNING:     return "CORTEX_STEP_STATUS_RUNNING";
	case CSG_ORCH_STEP_DONE:        return "CORTEX_STEP_STATUS_DONE";
	case CSG_ORCH_STEP_INVALID:     return "CORTEX_STEP_STATUS_INVALID";
	case CSG_ORCH_STEP_CLEARED:     return "CORTEX_STEP_STATUS_CLEARED";
	case CSG_ORCH_STEP_CANCELED:    return "CORTEX_STEP_STATUS_CANCELED";
	case CSG_ORCH_STEP_ERROR:       return "CORTEX_STEP_STATUS_ERROR";
	case CSG_ORCH_STEP_GENERATING:  return "CORTEX_STEP_STATUS_GENERATING";
	case CSG_ORCH_STEP_WAITING:     return "CORTEX_STEP_STATUS_WAITING";
	case CSG_ORCH_STEP_QUEUED:      return "CORTEX_STEP_STATUS_QUEUED";
	case CSG_ORCH_STEP_INTERRUPTED: return "CORTEX_STEP_STATUS_INTERRUPTED";
	default:                        return "CORTEX_STEP_STATUS_UNSPECIFIED";
	}
}

const char *csg_orch_step_type_name(csg_orch_step_type_t type) {
	switch (type) {
	case CSG_ORCH_STYPE_UNSPECIFIED:       return "CORTEX_STEP_TYPE_UNSPECIFIED";
	case CSG_ORCH_STYPE_DUMMY:             return "CORTEX_STEP_TYPE_DUMMY";
	case CSG_ORCH_STYPE_FINISH:            return "CORTEX_STEP_TYPE_FINISH";
	case CSG_ORCH_STYPE_PLAN_INPUT:        return "CORTEX_STEP_TYPE_PLAN_INPUT";
	case CSG_ORCH_STYPE_CODE_ACTION:       return "CORTEX_STEP_TYPE_CODE_ACTION";
	case CSG_ORCH_STYPE_GREP_SEARCH:       return "CORTEX_STEP_TYPE_GREP_SEARCH";
	case CSG_ORCH_STYPE_VIEW_FILE:         return "CORTEX_STEP_TYPE_VIEW_FILE";
	case CSG_ORCH_STYPE_LIST_DIRECTORY:    return "CORTEX_STEP_TYPE_LIST_DIRECTORY";
	case CSG_ORCH_STYPE_USER_INPUT:        return "CORTEX_STEP_TYPE_USER_INPUT";
	case CSG_ORCH_STYPE_PLANNER_RESPONSE:  return "CORTEX_STEP_TYPE_PLANNER_RESPONSE";
	case CSG_ORCH_STYPE_ERROR_MESSAGE:     return "CORTEX_STEP_TYPE_ERROR_MESSAGE";
	case CSG_ORCH_STYPE_RUN_COMMAND:       return "CORTEX_STEP_TYPE_RUN_COMMAND";
	case CSG_ORCH_STYPE_CHECKPOINT:        return "CORTEX_STEP_TYPE_CHECKPOINT";
	case CSG_ORCH_STYPE_FIND:              return "CORTEX_STEP_TYPE_FIND";
	case CSG_ORCH_STYPE_SEARCH_WEB:        return "CORTEX_STEP_TYPE_SEARCH_WEB";
	case CSG_ORCH_STYPE_MCP_TOOL:          return "CORTEX_STEP_TYPE_MCP_TOOL";
	case CSG_ORCH_STYPE_FILE_CHANGE:       return "CORTEX_STEP_TYPE_FILE_CHANGE";
	case CSG_ORCH_STYPE_EPHEMERAL_MESSAGE: return "CORTEX_STEP_TYPE_EPHEMERAL_MESSAGE";
	case CSG_ORCH_STYPE_SYSTEM_MESSAGE:    return "CORTEX_STEP_TYPE_SYSTEM_MESSAGE";
	case CSG_ORCH_STYPE_INVOKE_SUBAGENT:   return "CORTEX_STEP_TYPE_INVOKE_SUBAGENT";
	case CSG_ORCH_STYPE_GENERIC:           return "CORTEX_STEP_TYPE_GENERIC";
	case CSG_ORCH_STYPE_ASK_QUESTION:      return "CORTEX_STEP_TYPE_ASK_QUESTION";
	default:                               return "CORTEX_STEP_TYPE_GENERIC";
	}
}

const char *csg_orch_phase_name(csg_orch_phase_t phase) {
	switch (phase) {
	case CSG_ORCH_PHASE_IDLE:              return "idle";
	case CSG_ORCH_PHASE_LOADING:           return "phase:loading";
	case CSG_ORCH_PHASE_THINKING:          return "phase:thinking";
	case CSG_ORCH_PHASE_THINKING_ELLIPSIS: return "phase:thinking-ellipsis";
	case CSG_ORCH_PHASE_WORKING:           return "phase:working";
	default:                               return "idle";
	}
}

const char *csg_orch_perm_preset_name(csg_orch_perm_preset_t preset) {
	switch (preset) {
	case CSG_ORCH_PERM_REQUEST_REVIEW: return "Request Review";
	case CSG_ORCH_PERM_AUTO:           return "Auto";
	case CSG_ORCH_PERM_TURBO:          return "Turbo";
	default:                           return "Request Review";
	}
}

size_t csg_orch_format_phase_label(
	csg_orch_phase_t phase,
	uint32_t elapsed_sec,
	bool completed_thinking,
	char *out,
	size_t cap
) {
	if (!out || cap == 0u) return 0u;
	int n = 0;
	if (completed_thinking) {
		/* i18n/en.json 184321626656491481: "Thought for $SECONDS$s" */
		n = snprintf(out, cap, "Thought for %us", elapsed_sec);
	} else {
		switch (phase) {
		case CSG_ORCH_PHASE_LOADING:
			/* i18n/en.json 1804094464324927487 */
			n = snprintf(out, cap, "Loading");
			break;
		case CSG_ORCH_PHASE_THINKING:
			/* i18n/en.json 5961430860466365337: "Thinking for $SECONDS$s" */
			n = (elapsed_sec > 0u)
				? snprintf(out, cap, "Thinking for %us", elapsed_sec)
				: snprintf(out, cap, "Thinking");
			break;
		case CSG_ORCH_PHASE_THINKING_ELLIPSIS:
			/* i18n/en.json 5123229996955610747 / 6224976672584039310 */
			n = (elapsed_sec >= 10u)
				? snprintf(out, cap, "Thinking (%us)...", elapsed_sec)
				: snprintf(out, cap, "Thinking...");
			break;
		case CSG_ORCH_PHASE_WORKING:
			/* i18n/en.json 1510378428836716751 */
			n = snprintf(out, cap, "Working");
			break;
		default:
			out[0] = '\0';
			return 0u;
		}
	}
	if (n < 0) return 0u;
	return ((size_t)n >= cap) ? (cap - 1u) : (size_t)n;
}

/* --- Zero-allocation binary cursor helpers --- */

typedef struct {
	uint8_t *buf;
	size_t   cap;
	size_t   pos;
	bool     err;
} orch_writer_t;

typedef struct {
	const uint8_t *buf;
	size_t         len;
	size_t         pos;
	bool           err;
} orch_reader_t;

static void w_u8(orch_writer_t *w, uint8_t v) {
	if (w->err || w->pos + 1u > w->cap) { w->err = true; return; }
	w->buf[w->pos++] = v;
}

static void w_u16(orch_writer_t *w, uint16_t v) {
	if (w->err || w->pos + 2u > w->cap) { w->err = true; return; }
	csg_put_u16(w->buf + w->pos, v);
	w->pos += 2u;
}

static void w_u32(orch_writer_t *w, uint32_t v) {
	if (w->err || w->pos + 4u > w->cap) { w->err = true; return; }
	csg_put_u32(w->buf + w->pos, v);
	w->pos += 4u;
}

static void w_str(orch_writer_t *w, const char *s) {
	size_t n = s ? strlen(s) : 0u;
	if (n > 0xFFFFu) n = 0xFFFFu;
	w_u16(w, (uint16_t)n);
	if (w->err || w->pos + n > w->cap) { w->err = true; return; }
	if (n > 0u) {
		memcpy(w->buf + w->pos, s, n);
		w->pos += n;
	}
}

static uint8_t r_u8(orch_reader_t *r) {
	if (r->err || r->pos + 1u > r->len) { r->err = true; return 0u; }
	return r->buf[r->pos++];
}

static uint16_t r_u16(orch_reader_t *r) {
	if (r->err || r->pos + 2u > r->len) { r->err = true; return 0u; }
	uint16_t v = csg_get_u16(r->buf + r->pos);
	r->pos += 2u;
	return v;
}

static uint32_t r_u32(orch_reader_t *r) {
	if (r->err || r->pos + 4u > r->len) { r->err = true; return 0u; }
	uint32_t v = csg_get_u32(r->buf + r->pos);
	r->pos += 4u;
	return v;
}

static void r_str(orch_reader_t *r, char *dst, size_t dst_cap) {
	uint16_t n = r_u16(r);
	if (r->err || r->pos + (size_t)n > r->len) {
		r->err = true;
		if (dst && dst_cap > 0u) dst[0] = '\0';
		return;
	}
	if (dst && dst_cap > 0u) {
		size_t copy = (size_t)n;
		if (copy >= dst_cap) copy = dst_cap - 1u;
		if (copy > 0u) memcpy(dst, r->buf + r->pos, copy);
		dst[copy] = '\0';
	}
	r->pos += (size_t)n;
}

size_t csg_orch_frame_encode(uint8_t *out, size_t cap, const csg_orch_frame_t *frame) {
	if (!out || !frame || cap < 6u) return 0u;

	orch_writer_t w = { out, cap, 0u, false };
	w_u32(&w, CSG_ORCH_WIRE_MAGIC);
	w_u8(&w, (uint8_t)CSG_ORCH_WIRE_VERSION);
	w_u8(&w, (uint8_t)frame->type);

	switch (frame->type) {
	case CSG_ORCH_MSG_START_CASCADE:
		w_str(&w, frame->u.start_req.cascade_id);
		w_str(&w, frame->u.start_req.parent_cascade_id);
		w_str(&w, frame->u.start_req.workspace_uri);
		w_str(&w, frame->u.start_req.model_id);
		w_u8(&w, frame->u.start_req.provider_id);
		w_u8(&w, frame->u.start_req.perm_preset);
		break;

	case CSG_ORCH_MSG_START_CASCADE_ACK:
		w_str(&w, frame->u.start_ack.cascade_id);
		w_str(&w, frame->u.start_ack.trajectory_id);
		w_u8(&w, frame->u.start_ack.status);
		w_u8(&w, frame->u.start_ack.ok);
		break;

	case CSG_ORCH_MSG_SEND_USER_MESSAGE:
		w_str(&w, frame->u.send_msg.cascade_id);
		w_str(&w, frame->u.send_msg.model_id);
		w_str(&w, frame->u.send_msg.text);
		w_u32(&w, frame->u.send_msg.turn_id);
		w_u8(&w, frame->u.send_msg.provider_id);
		w_u8(&w, frame->u.send_msg.perm_preset);
		break;

	case CSG_ORCH_MSG_AGENT_STATE_UPDATE: {
		const csg_orch_state_update_t *u = &frame->u.update;
		w_str(&w, u->conversation_id);
		w_str(&w, u->trajectory_id);
		w_str(&w, u->parent_cascade_id);
		w_str(&w, u->subagent_id);
		w_u8(&w, u->status);
		w_u8(&w, u->phase);
		w_u8(&w, u->fully_idle);
		w_u8(&w, u->needs_attention);
		w_u8(&w, u->is_delta);
		w_u8(&w, u->provider_id);
		w_u8(&w, u->account_role);
		w_u8(&w, u->quota_pct);
		w_u32(&w, u->turn_id);
		w_u32(&w, u->seq);
		w_u32(&w, u->step_index);
		w_u16(&w, u->step_type);
		w_u8(&w, u->step_status);
		w_u8(&w, u->generic_tool_id);
		w_u32(&w, (uint32_t)u->error_code);
		w_u32(&w, u->diff_additions);
		w_u32(&w, u->diff_deletions);
		w_str(&w, u->model_id);
		w_str(&w, u->account_email);
		w_str(&w, u->tool_name);
		w_str(&w, u->tool_call_id);
		w_str(&w, u->tool_summary);
		w_str(&w, u->tool_args);
		w_str(&w, u->tool_result);
		w_str(&w, u->text);
		w_str(&w, u->thinking);
		w_str(&w, u->thought_signature);
		w_str(&w, u->diff_path);
		w_str(&w, u->diff_hunk);
		w_str(&w, u->error_message);
		break;
	}

	case CSG_ORCH_MSG_USER_INTERACTION:
		w_str(&w, frame->u.interaction.cascade_id);
		w_str(&w, frame->u.interaction.trajectory_id);
		w_u32(&w, frame->u.interaction.step_index);
		w_u8(&w, frame->u.interaction.approved);
		w_str(&w, frame->u.interaction.reason);
		break;

	case CSG_ORCH_MSG_CANCEL_INVOCATION:
		w_str(&w, frame->u.cancel.cascade_id);
		w_u8(&w, frame->u.cancel.force_stop_tree);
		break;

	case CSG_ORCH_MSG_REVERT_STEP:
		w_str(&w, frame->u.revert.cascade_id);
		w_u32(&w, frame->u.revert.step_index);
		break;

	default:
		return 0u;
	}

	return w.err ? 0u : w.pos;
}

bool csg_orch_frame_decode(const uint8_t *buf, size_t len, csg_orch_frame_t *out) {
	if (!buf || !out || len < 6u) return false;
	memset(out, 0, sizeof(*out));

	orch_reader_t r = { buf, len, 0u, false };
	uint32_t magic = r_u32(&r);
	uint8_t ver = r_u8(&r);
	uint8_t mtype = r_u8(&r);
	if (r.err || magic != CSG_ORCH_WIRE_MAGIC || ver != CSG_ORCH_WIRE_VERSION) {
		return false;
	}
	out->type = (csg_orch_msg_type_t)mtype;

	switch (out->type) {
	case CSG_ORCH_MSG_START_CASCADE:
		r_str(&r, out->u.start_req.cascade_id, sizeof(out->u.start_req.cascade_id));
		r_str(&r, out->u.start_req.parent_cascade_id, sizeof(out->u.start_req.parent_cascade_id));
		r_str(&r, out->u.start_req.workspace_uri, sizeof(out->u.start_req.workspace_uri));
		r_str(&r, out->u.start_req.model_id, sizeof(out->u.start_req.model_id));
		out->u.start_req.provider_id = r_u8(&r);
		out->u.start_req.perm_preset = r_u8(&r);
		break;

	case CSG_ORCH_MSG_START_CASCADE_ACK:
		r_str(&r, out->u.start_ack.cascade_id, sizeof(out->u.start_ack.cascade_id));
		r_str(&r, out->u.start_ack.trajectory_id, sizeof(out->u.start_ack.trajectory_id));
		out->u.start_ack.status = r_u8(&r);
		out->u.start_ack.ok = r_u8(&r);
		break;

	case CSG_ORCH_MSG_SEND_USER_MESSAGE:
		r_str(&r, out->u.send_msg.cascade_id, sizeof(out->u.send_msg.cascade_id));
		r_str(&r, out->u.send_msg.model_id, sizeof(out->u.send_msg.model_id));
		r_str(&r, out->u.send_msg.text, sizeof(out->u.send_msg.text));
		out->u.send_msg.turn_id = r_u32(&r);
		out->u.send_msg.provider_id = r_u8(&r);
		out->u.send_msg.perm_preset = r_u8(&r);
		break;

	case CSG_ORCH_MSG_AGENT_STATE_UPDATE: {
		csg_orch_state_update_t *u = &out->u.update;
		r_str(&r, u->conversation_id, sizeof(u->conversation_id));
		r_str(&r, u->trajectory_id, sizeof(u->trajectory_id));
		r_str(&r, u->parent_cascade_id, sizeof(u->parent_cascade_id));
		r_str(&r, u->subagent_id, sizeof(u->subagent_id));
		u->status = r_u8(&r);
		u->phase = r_u8(&r);
		u->fully_idle = r_u8(&r);
		u->needs_attention = r_u8(&r);
		u->is_delta = r_u8(&r);
		u->provider_id = r_u8(&r);
		u->account_role = r_u8(&r);
		u->quota_pct = r_u8(&r);
		u->turn_id = r_u32(&r);
		u->seq = r_u32(&r);
		u->step_index = r_u32(&r);
		u->step_type = r_u16(&r);
		u->step_status = r_u8(&r);
		u->generic_tool_id = r_u8(&r);
		u->error_code = (int32_t)r_u32(&r);
		u->diff_additions = r_u32(&r);
		u->diff_deletions = r_u32(&r);
		r_str(&r, u->model_id, sizeof(u->model_id));
		r_str(&r, u->account_email, sizeof(u->account_email));
		r_str(&r, u->tool_name, sizeof(u->tool_name));
		r_str(&r, u->tool_call_id, sizeof(u->tool_call_id));
		r_str(&r, u->tool_summary, sizeof(u->tool_summary));
		r_str(&r, u->tool_args, sizeof(u->tool_args));
		r_str(&r, u->tool_result, sizeof(u->tool_result));
		r_str(&r, u->text, sizeof(u->text));
		r_str(&r, u->thinking, sizeof(u->thinking));
		r_str(&r, u->thought_signature, sizeof(u->thought_signature));
		r_str(&r, u->diff_path, sizeof(u->diff_path));
		r_str(&r, u->diff_hunk, sizeof(u->diff_hunk));
		r_str(&r, u->error_message, sizeof(u->error_message));
		break;
	}

	case CSG_ORCH_MSG_USER_INTERACTION:
		r_str(&r, out->u.interaction.cascade_id, sizeof(out->u.interaction.cascade_id));
		r_str(&r, out->u.interaction.trajectory_id, sizeof(out->u.interaction.trajectory_id));
		out->u.interaction.step_index = r_u32(&r);
		out->u.interaction.approved = r_u8(&r);
		r_str(&r, out->u.interaction.reason, sizeof(out->u.interaction.reason));
		break;

	case CSG_ORCH_MSG_CANCEL_INVOCATION:
		r_str(&r, out->u.cancel.cascade_id, sizeof(out->u.cancel.cascade_id));
		out->u.cancel.force_stop_tree = r_u8(&r);
		break;

	case CSG_ORCH_MSG_REVERT_STEP:
		r_str(&r, out->u.revert.cascade_id, sizeof(out->u.revert.cascade_id));
		out->u.revert.step_index = r_u32(&r);
		break;

	default:
		return false;
	}

	return !r.err;
}

/* --- Zero-allocation JSON emitter --- */

typedef struct {
	char  *buf;
	size_t cap;
	size_t pos;
} json_buf_t;

static void jb_ch(json_buf_t *j, char c) {
	if (j->pos + 1u < j->cap) {
		j->buf[j->pos++] = c;
		j->buf[j->pos] = '\0';
	}
}

static void jb_raw(json_buf_t *j, const char *s) {
	while (s && *s && j->pos + 1u < j->cap) {
		j->buf[j->pos++] = *s++;
	}
	if (j->cap > 0u) j->buf[j->pos] = '\0';
}

static void jb_esc(json_buf_t *j, const char *s) {
	jb_ch(j, '"');
	for (const char *p = s ? s : ""; *p; p++) {
		unsigned char c = (unsigned char)*p;
		if (c == '"') jb_raw(j, "\\\"");
		else if (c == '\\') jb_raw(j, "\\\\");
		else if (c == '\b') jb_raw(j, "\\b");
		else if (c == '\f') jb_raw(j, "\\f");
		else if (c == '\n') jb_raw(j, "\\n");
		else if (c == '\r') jb_raw(j, "\\r");
		else if (c == '\t') jb_raw(j, "\\t");
		else if (c < 0x20u) {
			char esc[8];
			snprintf(esc, sizeof(esc), "\\u%04x", (unsigned int)c);
			if (j->pos + 6u < j->cap) {
				jb_raw(j, esc);
			}
		} else {
			jb_ch(j, (char)c);
		}
	}
	jb_ch(j, '"');
}

static void jb_u32(json_buf_t *j, uint32_t v) {
	char tmp[16];
	snprintf(tmp, sizeof(tmp), "%u", v);
	jb_raw(j, tmp);
}

static void jb_i32(json_buf_t *j, int32_t v) {
	char tmp[16];
	snprintf(tmp, sizeof(tmp), "%d", v);
	jb_raw(j, tmp);
}

size_t csg_orch_update_to_json(const csg_orch_state_update_t *u, char *out, size_t cap) {
	if (!u || !out || cap < 4u) return 0u;
	out[0] = '\0';
	json_buf_t j = { out, cap, 0u };

	jb_raw(&j, "{\"event\":\"agent_state_update\"");
	jb_raw(&j, ",\"seq\":"); jb_u32(&j, u->seq);
	jb_raw(&j, ",\"turnId\":"); jb_u32(&j, u->turn_id);
	jb_raw(&j, ",\"conversationId\":"); jb_esc(&j, u->conversation_id);
	jb_raw(&j, ",\"trajectoryId\":"); jb_esc(&j, u->trajectory_id);
	jb_raw(&j, ",\"status\":"); jb_esc(&j, csg_orch_run_status_name((csg_orch_run_status_t)u->status));
	jb_raw(&j, ",\"phase\":"); jb_esc(&j, csg_orch_phase_name((csg_orch_phase_t)u->phase));
	jb_raw(&j, ",\"fullyIdle\":"); jb_raw(&j, u->fully_idle ? "true" : "false");
	jb_raw(&j, ",\"needsAttention\":"); jb_raw(&j, u->needs_attention ? "true" : "false");
	jb_raw(&j, ",\"stepIndex\":"); jb_u32(&j, u->step_index);
	jb_raw(&j, ",\"stepType\":"); jb_esc(&j, csg_orch_step_type_name((csg_orch_step_type_t)u->step_type));
	jb_raw(&j, ",\"stepStatus\":"); jb_esc(&j, csg_orch_step_status_name((csg_orch_step_status_t)u->step_status));

	if (u->model_id[0] != '\0') {
		jb_raw(&j, ",\"model\":"); jb_esc(&j, u->model_id);
	}
	if (u->account_email[0] != '\0') {
		jb_raw(&j, ",\"account\":"); jb_esc(&j, u->account_email);
		jb_raw(&j, ",\"accountRole\":"); jb_esc(&j, u->account_role ? "primary" : "rotation");
		jb_raw(&j, ",\"quotaPct\":"); jb_u32(&j, u->quota_pct);
	}
	if (u->tool_name[0] != '\0') {
		jb_raw(&j, ",\"toolName\":"); jb_esc(&j, u->tool_name);
	}
	if (u->tool_call_id[0] != '\0') {
		jb_raw(&j, ",\"toolCallId\":"); jb_esc(&j, u->tool_call_id);
	}
	if (u->tool_summary[0] != '\0') {
		jb_raw(&j, ",\"toolSummary\":"); jb_esc(&j, u->tool_summary);
	}
	if (u->tool_args[0] != '\0') {
		jb_raw(&j, ",\"toolArgs\":"); jb_esc(&j, u->tool_args);
	}
	if (u->tool_result[0] != '\0') {
		jb_raw(&j, ",\"toolResult\":"); jb_esc(&j, u->tool_result);
	}
	if (u->thinking[0] != '\0') {
		jb_raw(&j, ",\"thinking\":"); jb_esc(&j, u->thinking);
	}
	if (u->thought_signature[0] != '\0') {
		jb_raw(&j, ",\"thoughtSignature\":"); jb_esc(&j, u->thought_signature);
	}
	if (u->text[0] != '\0') {
		jb_raw(&j, ",\"text\":"); jb_esc(&j, u->text);
		jb_raw(&j, ",\"isDelta\":"); jb_raw(&j, u->is_delta ? "true" : "false");
	}
	if (u->diff_path[0] != '\0') {
		jb_raw(&j, ",\"trajectoryFileDiff\":{\"path\":"); jb_esc(&j, u->diff_path);
		jb_raw(&j, ",\"additions\":"); jb_u32(&j, u->diff_additions);
		jb_raw(&j, ",\"deletions\":"); jb_u32(&j, u->diff_deletions);
		jb_raw(&j, ",\"hunk\":"); jb_esc(&j, u->diff_hunk);
		jb_ch(&j, '}');
	}
	if (u->subagent_id[0] != '\0') {
		jb_raw(&j, ",\"subagentId\":"); jb_esc(&j, u->subagent_id);
	}
	if (u->parent_cascade_id[0] != '\0') {
		jb_raw(&j, ",\"parentCascadeId\":"); jb_esc(&j, u->parent_cascade_id);
	}
	if (u->error_code != 0 || u->error_message[0] != '\0') {
		jb_raw(&j, ",\"errorCode\":"); jb_i32(&j, u->error_code);
		jb_raw(&j, ",\"errorMessage\":"); jb_esc(&j, u->error_message);
	}

	jb_ch(&j, '}');
	return j.pos;
}
