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
	/* BrowserTabInfo fields 1..9 from parity/reverse/asar/dist/proto/browser_viewer_pb.js */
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

/* Parse common request fields: field 1=session_id, field 2=tab_id/sdp, field 3=url/expires, field 5=token */
typedef struct {
	char     s1[CSG_BV_STR_MAX];
	char     s2[CSG_BV_STR_MAX];
	char     s3[CSG_BV_STR_MAX];
	char     s5[CSG_BV_STR_MAX];
	uint64_t u2;
	uint64_t u3;
	uint32_t max_w;
	uint32_t max_h;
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
			if (fn == 1) copy_str(out->s1, CSG_BV_STR_MAX, (const char *)p, n);
			else if (fn == 2) copy_str(out->s2, CSG_BV_STR_MAX, (const char *)p, n);
			else if (fn == 3) copy_str(out->s3, CSG_BV_STR_MAX, (const char *)p, n);
			else if (fn == 5) copy_str(out->s5, CSG_BV_STR_MAX, (const char *)p, n);
		} else if (wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0;
			if (!csg_pb_read_varint(&r, &v)) return false;
			if (fn == 2) { out->u2 = v; out->max_w = (uint32_t)v; }
			else if (fn == 3) { out->u3 = v; out->max_h = (uint32_t)v; }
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

/* --- BrowserViewerService (9 methods) --- */

static int h_list_browser_tabs(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                               uint8_t *resp, size_t cap, size_t *len_out) {
	(void)req; (void)req_len;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	for (size_t i = 0; i < CSG_BV_MAX_TABS; i++) {
		if (!st->tabs[i].in_use) continue;
		uint8_t sub[512];
		size_t sub_len = 0;
		if (!encode_tab_info(&st->tabs[i], sub, sizeof(sub), &sub_len)) return CSG_BV_CONNECT_BAD;
		/* BrowserViewerResult.tabs = field 5 */
		if (!write_submsg(&w, 5, sub, sub_len)) return CSG_BV_CONNECT_BAD;
	}
	*len_out = w.pos;
	return CSG_BV_CONNECT_OK;
}

static int h_prepare_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                  uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	/* BrowserViewerHello: max_sessions=1, video_codecs=2, host_label=3, supports_webrtc=4, supports_frame_read=5 */
	csg_pb_write_uint32(&w, 1, CSG_BV_MAX_SESSIONS);
	csg_pb_write_string(&w, 2, "VP8");
	csg_pb_write_string(&w, 3, "cantseegravity-sandbox");
	write_bool(&w, 4, true);
	write_bool(&w, 5, true);
	(void)st;
	if (w.overflow) return CSG_BV_CONNECT_BAD;
	*len_out = w.pos;
	return CSG_BV_CONNECT_OK;
}

static int h_open_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                               uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_or_alloc_session(st, pr.s1, false);
	if (!sess) return CSG_BV_CONNECT_BAD;
	copy_str(sess->tab_id, CSG_BV_STR_MAX, pr.s2[0] ? pr.s2 : "tab-1", strlen(pr.s2[0] ? pr.s2 : "tab-1"));
	snprintf(sess->stream_id, CSG_BV_STR_MAX, "bv-stream-%.64s", sess->session_id);
	sess->expires_unix_ms = st->now_unix_ms + 60000;

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	/* BrowserViewerResult: answer_sdp=3, stream_id=4, tab=6 */
	csg_pb_write_string(&w, 3, "v=0\r\no=- 0 2 IN IP4 127.0.0.1\r\ns=csg-browser-view\r\n");
	csg_pb_write_string(&w, 4, sess->stream_id);
	csg_bv_tab_t *tab = find_tab(st, sess->tab_id);
	if (tab) {
		uint8_t sub[512];
		size_t sub_len = 0;
		if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
			write_submsg(&w, 6, sub, sub_len);
		}
	}
	if (w.overflow) return CSG_BV_CONNECT_BAD;
	*len_out = w.pos;
	return CSG_BV_CONNECT_OK;
}

static int h_renew_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s1);
	if (!sess) return CSG_BV_CONNECT_404;
	sess->expires_unix_ms = pr.u2 ? (int64_t)pr.u2 : (st->now_unix_ms + 60000);
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 4, sess->stream_id);
	write_int64(&w, 8, sess->expires_unix_ms);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_close_browser_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s1);
	if (sess) sess->in_use = false;
	(void)resp; (void)cap;
	*len_out = 0;
	return CSG_BV_CONNECT_OK;
}

static int h_take_browser_control(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                  uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_bv_tab_t *tab = find_tab(st, pr.s1);
	if (!tab) return CSG_BV_CONNECT_404;
	tab->control_active = true;
	tab->control_expires_unix_ms = st->now_unix_ms + 30000;
	snprintf(tab->control_token, CSG_BV_STR_MAX, "ctl-%.64s-%u", tab->tab_id, st->requests_handled + 1u);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	/* BrowserViewerResult: control_token=7, control_expires_unix_ms=8, control_active=9 */
	csg_pb_write_string(&w, 7, tab->control_token);
	write_int64(&w, 8, tab->control_expires_unix_ms);
	write_bool(&w, 9, true);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_release_browser_control(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                     uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_bv_tab_t *tab = find_tab(st, pr.s1);
	if (!tab) return CSG_BV_CONNECT_404;
	tab->control_active = false;
	tab->control_token[0] = '\0';
	tab->control_expires_unix_ms = 0;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	/* control_active=false omitted in proto3, return tab info at field 6 */
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 6, sub, sub_len);
	}
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_control_browser_tab(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                 uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_bv_tab_t *tab = find_tab(st, pr.s1);
	if (!tab) return CSG_BV_CONNECT_404;
	if (pr.u2 == (uint64_t)CSG_BV_ACTION_NAVIGATE && pr.s3[0] != '\0') {
		copy_str(tab->url, CSG_BV_STR_MAX, pr.s3, strlen(pr.s3));
	}
	st->control_ops++;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 6, sub, sub_len);
	}
	write_bool(&w, 9, tab->control_active);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_read_browser_frame(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                                uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	csg_bv_tab_t *tab = find_tab(st, pr.s1);
	if (!tab) return CSG_BV_CONNECT_404;
	st->frames_read++;
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	uint8_t sub[512];
	size_t sub_len = 0;
	if (encode_tab_info(tab, sub, sizeof(sub), &sub_len)) {
		write_submsg(&w, 6, sub, sub_len);
	}
	csg_pb_write_string(&w, 4, "frame-pull-png");
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

/* --- ComputerViewerService (5 methods) --- */

static int h_list_desktops(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                           uint8_t *resp, size_t cap, size_t *len_out) {
	(void)st; (void)req; (void)req_len;
	/* ComputerViewerHello: max_sessions=1, video_codecs=2, desktop_label=3 */
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_uint32(&w, 1, CSG_BV_MAX_SESSIONS);
	csg_pb_write_string(&w, 2, "H264");
	csg_pb_write_string(&w, 3, "devbox-local-desktop");
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_open_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                       uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_or_alloc_session(st, pr.s1, true);
	if (!sess) return CSG_BV_CONNECT_BAD;
	snprintf(sess->stream_id, CSG_BV_STR_MAX, "cv-stream-%.64s", sess->session_id);
	copy_str(sess->desktop_label, CSG_BV_STR_MAX, "devbox-local-desktop", 20);
	sess->expires_unix_ms = st->now_unix_ms + 60000;

	/* ComputerViewerResult: answer_sdp=1, streams=2 (ComputerViewerStream: stream_id=1, bundle_id=2, window_id=3) */
	csg_pb_writer_t sw;
	uint8_t sbuf[256];
	csg_pb_writer_init(&sw, sbuf, sizeof(sbuf));
	csg_pb_write_string(&sw, 1, sess->stream_id);
	csg_pb_write_string(&sw, 2, "com.cantseegravity.desktop");
	csg_pb_write_uint32(&sw, 3, 1u);

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, "v=0\r\no=- 0 2 IN IP4 127.0.0.1\r\ns=csg-computer-view\r\n");
	write_submsg(&w, 2, sbuf, sw.pos);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_renew_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s1);
	if (!sess) return CSG_BV_CONNECT_404;
	sess->expires_unix_ms = pr.u2 ? (int64_t)pr.u2 : (st->now_unix_ms + 60000);
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, sess->stream_id);
	*len_out = w.pos;
	return w.overflow ? CSG_BV_CONNECT_BAD : CSG_BV_CONNECT_OK;
}

static int h_close_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr) || pr.s1[0] == '\0') return CSG_BV_CONNECT_BAD;
	csg_bv_session_t *sess = find_session(st, pr.s1);
	if (sess) sess->in_use = false;
	(void)resp; (void)cap;
	*len_out = 0;
	return CSG_BV_CONNECT_OK;
}

static int h_watch_view(csg_bv_rpc_state_t *st, const uint8_t *req, size_t req_len,
                        uint8_t *resp, size_t cap, size_t *len_out) {
	parsed_req_t pr;
	if (!parse_req_fields(req, req_len, &pr)) return CSG_BV_CONNECT_BAD;
	st->watch_events_emitted++;
	/* Emit one ComputerViewerStream frame payload */
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp, cap);
	csg_pb_write_string(&w, 1, pr.s1[0] ? pr.s1 : "cv-stream-default");
	csg_pb_write_string(&w, 2, "com.cantseegravity.desktop");
	csg_pb_write_uint32(&w, 3, 1u);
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
