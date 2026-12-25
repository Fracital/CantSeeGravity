#include "uikit/browser/csg_browser_connectrpc.h"

#include <stdio.h>
#include <string.h>

#define CHECK(cond, msg) do { if (!(cond)) { fprintf(stderr, "FAIL: %s\n", msg); return 1; } } while (0)

/* Helper: verify a protobuf3 buffer contains expected field number + wire type */
static bool pb_has_field(const uint8_t *buf, size_t len, uint32_t want_fn, csg_pb_wire_type_t want_wt) {
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, buf, len);
	while (r.pos < r.len) {
		uint32_t fn = 0;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fn, &wt)) return false;
		if (fn == want_fn && wt == want_wt) return true;
		if (wt == CSG_PB_WIRE_VARINT) { uint64_t v = 0; if (!csg_pb_read_varint(&r, &v)) return false; }
		else if (wt == CSG_PB_WIRE_LEN) { const uint8_t *p = NULL; size_t n = 0; if (!csg_pb_read_bytes(&r, &p, &n)) return false; }
		else if (wt == CSG_PB_WIRE_I64) { if (r.pos + 8u > r.len) return false; r.pos += 8u; }
		else if (wt == CSG_PB_WIRE_I32) { if (r.pos + 4u > r.len) return false; r.pos += 4u; }
		else return false;
	}
	return false;
}

int main(void) {
	size_t count = 0;
	const csg_bv_rpc_route_t *routes = csg_bv_connectrpc_routes(&count);
	CHECK(routes != NULL && count == 14u, "expected 14 routes");

	csg_bv_rpc_state_t st;
	csg_bv_rpc_state_init(&st, 1700000000000LL);

	uint8_t req[256], resp[1024];
	size_t resp_len = 0;

	/* Unknown path -> 404 */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/NoSuchMethod",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_404, "unknown path 404");

	/* 1. ListBrowserTabs: #1 bool has_browser_host, #2 repeated BrowserTabInfo tabs */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ListBrowserTabs",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ListBrowserTabs");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_VARINT) && pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_LEN),
	      "ListBrowserTabsResponse fields #1/#2");

	/* 2. PrepareBrowserView: #1 repeated BrowserViewerIceServer ice_servers */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/PrepareBrowserView",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "PrepareBrowserView");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN), "PrepareBrowserViewResponse #1 ice_servers");

	/* 3. OpenBrowserView: #1 session_id, #2 answer_sdp, #3 expires_unix_ms, #4 tab, #5 stream_id */
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "sess-1");
	csg_pb_write_string(&w, 2, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/OpenBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "OpenBrowserView");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 3, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 4, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 5, CSG_PB_WIRE_LEN), "OpenBrowserViewResponse #1..#5");

	/* 4. TakeBrowserControl: #1 control_token, #2 control_expires_unix_ms, #3 tab */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "conv-default");
	csg_pb_write_string(&w, 2, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/TakeBrowserControl",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "TakeBrowserControl");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 3, CSG_PB_WIRE_LEN), "TakeBrowserControlResponse #1..#3");

	/* 5. RenewBrowserView: #1 expires_unix_ms, #2 control_active, #3 control_expires_unix_ms */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "sess-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/RenewBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "RenewBrowserView");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 3, CSG_PB_WIRE_VARINT), "RenewBrowserViewResponse #1..#3");

	/* 6. ControlBrowserTab: req #1 conv, #2 tab_id, #3 action, #4 url; resp #1 tab */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "conv-default");
	csg_pb_write_string(&w, 2, "tab-1");
	csg_pb_write_uint32(&w, 3, CSG_BV_ACTION_NAVIGATE);
	csg_pb_write_string(&w, 4, "https://example.com");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ControlBrowserTab",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ControlBrowserTab");
	CHECK(strcmp(st.tabs[0].url, "https://example.com") == 0, "tab URL updated");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN), "ControlBrowserTabResponse #1 tab");

	/* 7. ReadBrowserFrame: #1 bytes image_data, #2 mime_type, #3 width_px, #4 height_px, #5 tab */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 2, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ReadBrowserFrame",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ReadBrowserFrame");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 3, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 4, CSG_PB_WIRE_VARINT) &&
	      pb_has_field(resp, resp_len, 5, CSG_PB_WIRE_LEN), "ReadBrowserFrameResponse #1..#5");

	/* 8. ReleaseBrowserControl: empty response (0 bytes) */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ReleaseBrowserControl",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ReleaseBrowserControl");
	CHECK(!st.tabs[0].control_active && resp_len == 0u, "ReleaseBrowserControlResponse empty");

	/* 9. CloseBrowserView: empty response (0 bytes) */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "sess-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/CloseBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK && resp_len == 0u, "CloseBrowserView");

	/* 10. ListDesktops: #1 repeated Desktop desktops */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/ListDesktops",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ListDesktops");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN), "ListDesktopsResponse #1 desktops");

	/* 11. OpenView: #1 session_id, #2 answer_sdp, #3 repeated streams, #4 expires_unix_ms */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "cv-sess-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/OpenView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "OpenView");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 2, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 3, CSG_PB_WIRE_LEN) &&
	      pb_has_field(resp, resp_len, 4, CSG_PB_WIRE_VARINT), "OpenViewResponse #1..#4");

	/* 12. RenewView: #1 int64 expires_unix_ms (varint) */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/RenewView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "RenewView");
	CHECK(pb_has_field(resp, resp_len, 1, CSG_PB_WIRE_VARINT), "RenewViewResponse #1 varint");

	/* 13. WatchView: server-streaming envelope carrying #1 string closed_reason */
	uint8_t sreq[64];
	sreq[0] = 0x00u; sreq[1] = 0; sreq[2] = 0; sreq[3] = 0; sreq[4] = (uint8_t)w.pos;
	memcpy(sreq + 5, req, w.pos);
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/WatchView",
	      sreq, 5u + w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "WatchView");
	uint32_t dlen = ((uint32_t)resp[1] << 24) | ((uint32_t)resp[2] << 16) | ((uint32_t)resp[3] << 8) | resp[4];
	CHECK(resp[0] == 0x00u && pb_has_field(resp + 5, dlen, 1, CSG_PB_WIRE_LEN), "WatchViewResponse #1 closed_reason");

	/* 14. CloseView: empty response (0 bytes) */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/CloseView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK && resp_len == 0u, "CloseView");

	CHECK(st.requests_handled == 14u, "all 14 RPCs handled");
	printf("PASS test_browser_connectrpc routes=%zu handled=%u frames=%u watch=%u wire_fields=verified\n",
	       count, st.requests_handled, st.frames_read, st.watch_events_emitted);
	return 0;
}
