#include "uikit/browser/csg_browser_connectrpc.h"

#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src, size_t len) {
	if (!dst || cap == 0) return;
	if (!src) { dst[0] = '\0'; return; }
	size_t n = len < (cap - 1u) ? len : (cap - 1u);
	if (n > 0) memcpy(dst, src, n);
	dst[n] = '\0';
}

static bool write_bool(csg_pb_writer_t *w, uint32_t f, bool v) {
	if (!v) return true;
	return csg_pb_write_tag(w, f, CSG_PB_WIRE_VARINT) && csg_pb_write_varint(w, 1u);
}

static bool write_int64(csg_pb_writer_t *w, uint32_t f, int64_t v) {
	if (v == 0) return true;
	return csg_pb_write_tag(w, f, CSG_PB_WIRE_VARINT) && csg_pb_write_varint(w, (uint64_t)v);
}

static bool write_bytes_field(csg_pb_writer_t *w, uint32_t f, const uint8_t *data, size_t len) {
	if (len == 0) return true;
	if (!csg_pb_write_tag(w, f, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (w->pos + len > w->cap) { w->overflow = true; return false; }
	memcpy(w->buf + w->pos, data, len);
	w->pos += len;
	return true;
}

static bool write_submsg(csg_pb_writer_t *w, uint32_t f, const uint8_t *sub, size_t len) {
	if (!csg_pb_write_tag(w, f, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)len)) return false;
	if (w->pos + len > w->cap) { w->overflow = true; return false; }
	if (len > 0) memcpy(w->buf + w->pos, sub, len);
	w->pos += len;
	return true;
}

static bool skip_field(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
	uint64_t v = 0;
	const uint8_t *p = NULL;
	size_t n = 0;
	switch (wt) {
		case CSG_PB_WIRE_VARINT: return csg_pb_read_varint(r, &v);
		case CSG_PB_WIRE_I64:    if (r->pos + 8u > r->len) return false; r->pos += 8u; return true;
		case CSG_PB_WIRE_LEN:    return csg_pb_read_bytes(r, &p, &n);
		case CSG_PB_WIRE_I32:    if (r->pos + 4u > r->len) return false; r->pos += 4u; return true;
		default:                 return false;
	}
}

static bool encode_tab_info(const csg_bv_tab_t *t, uint8_t *buf, size_t cap, size_t *len_out) {
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, buf, cap);
	/* BrowserTabInfo fields 1..9 from browser_viewer.proto */
	if (!csg_pb_write_string(&w, 1, t->tab_id)) return false;
	if (!csg_pb_write_string(&w, 2, t->root_conversation_id)) return false;
	if (!csg_pb_write_string(&w, 3, t->url)) return false;
	if (!csg_pb_write_string(&w, 4, t->title)) return false;
	if (!write_bool(&w, 5, t->active)) return false;
	if (!write_bool(&w, 6, t->loading)) return false;
	if (!write_bool(&w, 7, t->agent_owned)) return false;
	if (!csg_pb_write_uint32(&w, 8, t->width_px)) return false;
	if (!csg_pb_write_uint32(&w, 9, t->height_px)) return false;
	if (len_out) *len_out = w.pos;
	return !w.overflow;
}

static csg_bv_tab_t *find_tab(csg_bv_rpc_state_t *st, const char *tab_id) {
	if (!tab_id || tab_id[0] == '\0') {
		for (size_t i = 0; i < CSG_BV_MAX_TABS; i++) {
			if (st->tabs[i].in_use) return &st->tabs[i];
		}
		return NULL;
	}
	for (size_t i = 0; i < CSG_BV_MAX_TABS; i++) {
		if (st->tabs[i].in_use && strcmp(st->tabs[i].tab_id, tab_id) == 0) {
			return &st->tabs[i];
		}
	}
	return NULL;
}

static csg_bv_session_t *find_or_alloc_session(csg_bv_rpc_state_t *st, const char *sid, bool is_computer) {
	if (!sid || sid[0] == '\0') return NULL;
	for (size_t i = 0; i < CSG_BV_MAX_SESSIONS; i++) {
		if (st->sessions[i].in_use && strcmp(st->sessions[i].session_id, sid) == 0) {
			return &st->sessions[i];
		}
	}
	for (size_t i = 0; i < CSG_BV_MAX_SESSIONS; i++) {
		if (!st->sessions[i].in_use) {
			memset(&st->sessions[i], 0, sizeof(st->sessions[i]));
			st->sessions[i].in_use = true;
			st->sessions[i].is_computer = is_computer;
			copy_str(st->sessions[i].session_id, CSG_BV_STR_MAX, sid, strlen(sid));
			return &st->sessions[i];
		}
	}
	return NULL;
}

static csg_bv_session_t *find_session(csg_bv_rpc_state_t *st, const char *sid) {
	if (!sid || sid[0] == '\0') return NULL;
	for (size_t i = 0; i < CSG_BV_MAX_SESSIONS; i++) {
		if (st->sessions[i].in_use && strcmp(st->sessions[i].session_id, sid) == 0) {
			return &st->sessions[i];
		}
	}
	return NULL;
}

typedef struct {
	char     s[7][CSG_BV_STR_MAX]; /* string fields by field number 1..6 */
	uint64_t u[7];                 /* varint fields by field number 1..6 */
} parsed_req_t;

static bool parse_req_fields(const uint8_t *buf, size_t len, parsed_req_t *out) {
	memset(out, 0, sizeof(*out));
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, buf, len);
	while (r.pos < r.len) {
		uint32_t fn = 0;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fn, &wt)) return false;
		if (wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL;
			size_t n = 0;
			if (!csg_pb_read_bytes(&r, &p, &n)) return false;
			if (fn >= 1u && fn <= 6u) copy_str(out->s[fn], CSG_BV_STR_MAX, (const char *)p, n);
		} else if (wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0;
			if (!csg_pb_read_varint(&r, &v)) return false;
			if (fn >= 1u && fn <= 6u) out->u[fn] = v;
		} else {
			if (!skip_field(&r, wt)) return false;
		}
	}
	return true;
}

void csg_bv_rpc_state_init(csg_bv_rpc_state_t *st, int64_t now_unix_ms) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
	st->now_unix_ms = now_unix_ms;
	st->tabs[0].in_use = true;
	copy_str(st->tabs[0].tab_id, CSG_BV_STR_MAX, "tab-1", 5);
	copy_str(st->tabs[0].root_conversation_id, CSG_BV_STR_MAX, "conv-default", 12);
	copy_str(st->tabs[0].url, CSG_BV_STR_MAX, "about:srcdoc", 12);
	copy_str(st->tabs[0].title, CSG_BV_STR_MAX, "Sandbox Preview", 15);
	st->tabs[0].active = true;
	st->tabs[0].width_px = 620u;
	st->tabs[0].height_px = 907u;
}

/* --- BrowserViewerService (9 methods, browser_viewer_service.proto) --- */

/* ListBrowserTabsResponse: #1 bool has_browser_host, #2 repeated BrowserTabInfo tabs */
static int h_list_browser_tabs(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                               uint8_t *resp, size_t cap, size_t *len_out) {
	(void)req; (void)req_len;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	if (!write_bool(&w, 1, true)) return CSG_BV_CONNECT_BAD;
	for (size_t i = 0; i < CSG_BV_MAX_TABS; i++) {
		if (!st->tabs[i].in_use) continue;
		uint8_t sub[512];
		size_t sub_len = 0;
		if (!encode_tab_info(&st->tabs[i], sub, sizeof(sub), &sub_len)) return CSG_BV_CONNECT_BAD;
		if (!write_submsg(&w, 2, sub, sub_len)) return CSG_BV_CONNECT_BAD;
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* PrepareBrowserViewResponse: #1 repeated BrowserViewerIceServer ice_servers */
static int h_prepare_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                  uint8_t *resp, size_t cap, size_t *len_out) {
	(void)st; (void)req; (void)req_len;
	/* BrowserViewerIceServer: #1 repeated string urls */
	uint8_t ice[128];
	csg_pb_writer_t iw;
	csg_pb_writer_init(&iw, ice, sizeof(ice));
	csg_pb_write_string(&iw, 1, "stun:127.0.0.1:3478");

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	write_submsg(&w, 1, ice, iw.pos);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* OpenBrowserViewResponse: #1 string session_id, #2 string answer_sdp, #3 int64 expires_unix_ms, #4 BrowserTabInfo tab, #5 string stream_id */
static int h_open_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                               uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_or_alloc_session(st, pr.s[1], false);
	if (!sess) return CSG_BV_CONNECT_BAD;
	const char *tid = pr.s[2][0] ? pr.s[2] : "tab-1";
	copy_str(sess->tab_id, CSG_BV_STR_MAX, tid, strlen(tid));
	snprintf(sess->stream_id, CSG_BV_STR_MAX, "bv-stream-%.64s", sess->session_id);
	sess->expires_unix_ms = st->now_unix_ms + 60000;

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, sess->session_id);
	csg_pb_write_string(&w, 2, "v=0\r\no=- 0 2 IN IP4 127.0.0.1\r\ns=csg-browser-view\r\n");
	write_int64(&w, 3, sess->expires_unix_ms);
	csg_bv_tab_t *tab = find_tab(st, sess->tab_id);
	if (tab) {
		uint8_t sub[512];
		size_t sub_len = 0;
		if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
			write_submsg(&w, 4, sub, sub_len);
		}
	}
	csg_pb_write_string(&w, 5, sess->stream_id);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* RenewBrowserViewResponse: #1 int64 expires_unix_ms, #2 bool control_active, #3 int64 control_expires_unix_ms */
static int h_renew_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s[1]);
	if (!sess) return CSG_BV_CONNECT_404;
	sess->expires_unix_ms = pr.u[2] ? (int64_t)pr.u[2] : (st->now_unix_ms + 60000);
	csg_bv_tab_t *tab = find_tab(st, sess->tab_id);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	write_int64(&w, 1, sess->expires_unix_ms);
	if (tab && tab->control_active) {
		write_bool(&w, 2, true);
		write_int64(&w, 3, tab->control_expires_unix_ms);
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* CloseBrowserViewResponse: empty (0 fields) */
static int h_close_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s[1]);
	if (sess) sess->in_use = false;
	(void)resp; (void)cap;
	*len_out = 0;
	return CSG_BV_CONNECT_OK;
}

/* TakeBrowserControlResponse: #1 string control_token, #2 int64 control_expires_unix_ms, #3 BrowserTabInfo tab */
static int h_take_browser_control(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                  uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	const char *tid = pr.s[2][0] ? pr.s[2] : pr.s[1];
	csg_bv_tab_t *tab = find_tab(st, tid);
	if (!tab) return CSG_BV_CONNECT_404;
	tab->control_active = true;
	tab->control_expires_unix_ms = st->now_unix_ms + 30000;
	snprintf(tab->control_token, CSG_BV_STR_MAX, "ctl-%.64s-%u", tab->tab_id, st->requests_handled + 1u);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, tab->control_token);
	write_int64(&w, 2, tab->control_expires_unix_ms);
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 3, sub, sub_len);
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* ReleaseBrowserControlResponse: empty (0 fields) */
static int h_release_browser_control(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                     uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	const char *tid = pr.s[2][0] ? pr.s[2] : pr.s[1];
	csg_bv_tab_t *tab = find_tab(st, tid);
	if (!tab) return CSG_BV_CONNECT_404;
	tab->control_active = false;
	tab->control_token[0] = '\0';
	tab->control_expires_unix_ms = 0;
	(void)resp; (void)cap;
	*len_out = 0;
	return CSG_BV_CONNECT_OK;
}

/*
 * ControlBrowserTabRequest: #1 root_conversation_id, #2 tab_id, #3 enum action, #4 string url, #6 session_id
 * ControlBrowserTabResponse: #1 BrowserTabInfo tab
 */
static int h_control_browser_tab(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                 uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_bv_tab_t *tab = find_tab(st, pr.s[2]);
	if (!tab) return CSG_BV_CONNECT_404;
	switch ((csg_bv_control_action_t)pr.u[3]) {
		case CSG_BV_ACTION_NAVIGATE:
			if (pr.s[4][0] != '\0') {
				copy_str(tab->url, CSG_BV_STR_MAX, pr.s[4], strlen(pr.s[4]));
			}
			tab->loading = true;
			break;
		case CSG_BV_ACTION_STOP:
			tab->loading = false;
			break;
		case CSG_BV_ACTION_BACK:
		case CSG_BV_ACTION_FORWARD:
		case CSG_BV_ACTION_RELOAD:
			tab->loading = true;
			break;
		case CSG_BV_ACTION_INPUT_EVENT:
			break;
		case CSG_BV_ACTION_UNSPECIFIED:
		default:
			break;
	}
	st->control_ops++;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 1, sub, sub_len);
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* ReadBrowserFrameResponse: #1 bytes image_data, #2 string mime_type, #3 uint32 width_px, #4 uint32 height_px, #5 BrowserTabInfo tab */
static int h_read_browser_frame(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	/* Valid 69-byte 1x1 RGB PNG (signature + IHDR + IDAT + IEND with valid CRCs) */
	static const uint8_t k_min_png[] = {
		0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
		0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
		0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
		0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
		0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,
		0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00,
		0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xDD, 0x8D,
		0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
		0x44, 0xAE, 0x42, 0x60, 0x82
	};
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	const char *tid = pr.s[2][0] ? pr.s[2] : pr.s[1];
	csg_bv_tab_t *tab = find_tab(st, tid);
	if (!tab) return CSG_BV_CONNECT_404;
	st->frames_read++;

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	write_bytes_field(&w, 1, k_min_png, sizeof(k_min_png));
	csg_pb_write_string(&w, 2, "image/png");
	csg_pb_write_uint32(&w, 3, tab->width_px);
	csg_pb_write_uint32(&w, 4, tab->height_px);
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 5, sub, sub_len);
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* --- ComputerViewerService (5 methods, computer_viewer_service.proto) --- */

/* ListDesktopsResponse: #1 repeated Desktop desktops (Desktop: #1 desktop_id, #2 label, #3 uint32 max_sessions) */
static int h_list_desktops(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                           uint8_t *resp, size_t cap, size_t *len_out) {
	(void)st; (void)req; (void)req_len;
	uint8_t dsub[128];
	csg_pb_writer_t dw;
	csg_pb_writer_init(&dw, dsub, sizeof(dsub));
	csg_pb_write_string(&dw, 1, "desktop-local-0");
	csg_pb_write_string(&dw, 2, "devbox-local-desktop");
	csg_pb_write_uint32(&dw, 3, CSG_BV_MAX_SESSIONS);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	write_submsg(&w, 1, dsub, dw.pos);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* OpenViewResponse: #1 string session_id, #2 string answer_sdp, #3 repeated ComputerViewerStream streams, #4 int64 expires_unix_ms */
static int h_open_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                       uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_or_alloc_session(st, pr.s[1], true);
	if (!sess) return CSG_BV_CONNECT_BAD;
	snprintf(sess->stream_id, CSG_BV_STR_MAX, "cv-stream-%.64s", sess->session_id);
	copy_str(sess->desktop_label, CSG_BV_STR_MAX, "devbox-local-desktop", 20);
	sess->expires_unix_ms = st->now_unix_ms + 60000;

	/* ComputerViewerStream: #1 stream_id, #2 bundle_id, #3 uint32 window_id */
	csg_pb_writer_t sw;
	uint8_t sbuf[256];
	csg_pb_writer_init(&sw, sbuf, sizeof(sbuf));
	csg_pb_write_string(&sw, 1, sess->stream_id);
	csg_pb_write_string(&sw, 2, "com.cantseegravity.desktop");
	csg_pb_write_uint32(&sw, 3, 1u);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, sess->session_id);
	csg_pb_write_string(&w, 2, "v=0\r\no=- 0 2 IN IP4 127.0.0.1\r\ns=csg-computer-view\r\n");
	write_submsg(&w, 3, sbuf, sw.pos);
	write_int64(&w, 4, sess->expires_unix_ms);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* RenewViewResponse: #1 int64 expires_unix_ms */
static int h_renew_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s[1]);
	if (!sess) return CSG_BV_CONNECT_404;
	sess->expires_unix_ms = pr.u[2] ? (int64_t)pr.u[2] : (st->now_unix_ms + 60000);
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	write_int64(&w, 1, sess->expires_unix_ms);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* CloseViewResponse: empty (0 fields) */
static int h_close_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s[1][0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s[1]);
	if (sess) sess->in_use = false;
	(void)resp; (void)cap;
	*len_out = 0;
	return CSG_BV_CONNECT_OK;
}

/* WatchViewResponse: #1 string closed_reason */
static int h_watch_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	st->watch_events_emitted++;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, "active");
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static const csg_bv_rpc_route_t k_bv_routes[] = {
	{ "browser-actuator-0262", "/exa.browser_viewer_pb.BrowserViewerService/CloseBrowserView",      false, h_close_browser_view },
	{ "browser-actuator-0263", "/exa.browser_viewer_pb.BrowserViewerService/ControlBrowserTab",     false, h_control_browser_tab },
	{ "browser-actuator-0264", "/exa.browser_viewer_pb.BrowserViewerService/ListBrowserTabs",       false, h_list_browser_tabs },
	{ "browser-actuator-0265", "/exa.browser_viewer_pb.BrowserViewerService/OpenBrowserView",       false, h_open_browser_view },
	{ "browser-actuator-0266", "/exa.browser_viewer_pb.BrowserViewerService/PrepareBrowserView",    false, h_prepare_browser_view },
	{ "browser-actuator-0267", "/exa.browser_viewer_pb.BrowserViewerService/ReadBrowserFrame",      false, h_read_browser_frame },
	{ "browser-actuator-0268", "/exa.browser_viewer_pb.BrowserViewerService/ReleaseBrowserControl", false, h_release_browser_control },
	{ "browser-actuator-0269", "/exa.browser_viewer_pb.BrowserViewerService/RenewBrowserView",      false, h_renew_browser_view },
	{ "browser-actuator-0270", "/exa.browser_viewer_pb.BrowserViewerService/TakeBrowserControl",    false, h_take_browser_control },
	{ "browser-actuator-0271", "/exa.computer_viewer_pb.ComputerViewerService/CloseView",           false, h_close_view },
	{ "browser-actuator-0272", "/exa.computer_viewer_pb.ComputerViewerService/ListDesktops",        false, h_list_desktops },
	{ "browser-actuator-0273", "/exa.computer_viewer_pb.ComputerViewerService/OpenView",            false, h_open_view },
	{ "browser-actuator-0274", "/exa.computer_viewer_pb.ComputerViewerService/RenewView",           false, h_renew_view },
	{ "browser-actuator-0275", "/exa.computer_viewer_pb.ComputerViewerService/WatchView",           true,  h_watch_view }
};

const csg_bv_rpc_route_t *csg_bv_connectrpc_routes(size_t *count_out) {
	if (count_out) *count_out = sizeof(k_bv_routes) / sizeof(k_bv_routes[0]);
	return k_bv_routes;
}

const csg_bv_rpc_route_t *csg_bv_connectrpc_find(const char *rpc_path) {
	if (!rpc_path) return NULL;
	for (size_t i = 0; i < sizeof(k_bv_routes) / sizeof(k_bv_routes[0]); i++) {
		if (strcmp(k_bv_routes[i].rpc_path, rpc_path) == 0) return &k_bv_routes[i];
	}
	return NULL;
}

static size_t write_connect_envelope(uint8_t *dst, size_t cap, uint8_t flags, const uint8_t *payload, size_t len) {
	if (cap < 5u + len) return 0;
	dst[0] = flags;
	dst[1] = (uint8_t)((len >> 24) & 0xFFu);
	dst[2] = (uint8_t)((len >> 16) & 0xFFu);
	dst[3] = (uint8_t)((len >> 8) & 0xFFu);
	dst[4] = (uint8_t)(len & 0xFFu);
	if (len > 0) memcpy(dst + 5u, payload, len);
	return 5u + len;
}

int csg_bv_connectrpc_dispatch(csg_bv_rpc_state_t *st, const char *rpc_path,
                               const uint8_t *req_buf, size_t req_len,
                               uint8_t *resp_buf, size_t resp_cap, size_t *resp_len_out) {
	if (!st || !rpc_path || !resp_len_out) return CSG_BV_CONNECT_BAD;
	*resp_len_out = 0;
	const csg_bv_rpc_route_t *route = csg_bv_connectrpc_find(rpc_path);
	if (!route) return CSG_BV_CONNECT_404;

	const uint8_t *pb_req = req_buf;
	size_t pb_req_len = req_len;
	if (route->is_server_stream) {
		if (!req_buf || req_len < 5u) return CSG_BV_CONNECT_BAD;
		uint32_t flen = ((uint32_t)req_buf[1] << 24) | ((uint32_t)req_buf[2] << 16) |
		                ((uint32_t)req_buf[3] << 8) | (uint32_t)req_buf[4];
		if ((size_t)flen + 5u > req_len) return CSG_BV_CONNECT_BAD;
		pb_req = req_buf + 5u;
		pb_req_len = (size_t)flen;
	}

	uint8_t raw_resp[1024];
	size_t raw_len = 0;
	int status = route->handler(st, pb_req, pb_req_len, raw_resp, sizeof(raw_resp), &raw_len);
	if (status != CSG_BV_CONNECT_OK) return status;
	st->requests_handled++;

	if (!route->is_server_stream) {
		if (raw_len > resp_cap) return CSG_BV_CONNECT_BAD;
		if (raw_len > 0) memcpy(resp_buf, raw_resp, raw_len);
		*resp_len_out = raw_len;
		return CSG_BV_CONNECT_OK;
	}

	/* Server-streaming: data envelope (0x00) + end-of-stream envelope (0x02, "{}") */
	size_t n1 = write_connect_envelope(resp_buf, resp_cap, 0x00u, raw_resp, raw_len);
	if (n1 == 0) return CSG_BV_CONNECT_BAD;
	const uint8_t eos[] = { '{', '}' };
	size_t n2 = write_connect_envelope(resp_buf + n1, resp_cap - n1, 0x02u, eos, sizeof(eos));
	if (n2 == 0) return CSG_BV_CONNECT_BAD;
	*resp_len_out = n1 + n2;
	return CSG_BV_CONNECT_OK;
}
