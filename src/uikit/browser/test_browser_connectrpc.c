#include "uikit/browser/csg_browser_connectrpc.h"

#include <stdio.h>
#include <string.h>

#define CHECK(cond, msg) do { if (!(cond)) { fprintf(stderr, "FAIL: %s\n", msg); return 1; } } while (0)

int main(void) {
	size_t count = 0;
	const csg_bv_rpc_route_t *routes = csg_bv_connectrpc_routes(&count);
	CHECK(routes != NULL && count == 14u, "expected 14 routes");

	csg_bv_rpc_state_t st;
	csg_bv_rpc_state_init(&st, 1700000000000LL);

	uint8_t req[256], resp[1024];
	size_t resp_len = 0;

	/* 1. Unknown path must return 404 */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/NoSuchMethod",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_404, "unknown path 404");

	/* 2. ListBrowserTabs */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ListBrowserTabs",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ListBrowserTabs");
	CHECK(resp_len > 10u, "ListBrowserTabs non-empty");

	/* 3. PrepareBrowserView */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/PrepareBrowserView",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "PrepareBrowserView");
	CHECK(resp_len > 10u, "PrepareBrowserView non-empty");

	/* 4. OpenBrowserView (session_id="sess-1", tab_id="tab-1") */
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "sess-1");
	csg_pb_write_string(&w, 2, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/OpenBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "OpenBrowserView");
	CHECK(resp_len > 20u, "OpenBrowserView answer_sdp + stream_id");

	/* 5. RenewBrowserView */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/RenewBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "RenewBrowserView");
	CHECK(resp_len > 0u, "RenewBrowserView non-empty");

	/* 6. TakeBrowserControl */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/TakeBrowserControl",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "TakeBrowserControl");
	CHECK(st.tabs[0].control_active && st.tabs[0].control_token[0] != '\0', "control token issued");

	/* 7. ControlBrowserTab (NAVIGATE to https://example.com) */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "tab-1");
	csg_pb_write_uint32(&w, 2, CSG_BV_ACTION_NAVIGATE);
	csg_pb_write_string(&w, 3, "https://example.com");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ControlBrowserTab",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ControlBrowserTab");
	CHECK(strcmp(st.tabs[0].url, "https://example.com") == 0, "tab URL updated");

	/* 8. ReadBrowserFrame */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "tab-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ReadBrowserFrame",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ReadBrowserFrame");
	CHECK(st.frames_read == 1u, "frames_read incremented");

	/* 9. ReleaseBrowserControl */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/ReleaseBrowserControl",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ReleaseBrowserControl");
	CHECK(!st.tabs[0].control_active, "control released");

	/* 10. CloseBrowserView */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "sess-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.browser_viewer_pb.BrowserViewerService/CloseBrowserView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "CloseBrowserView");

	/* 11. ListDesktops */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/ListDesktops",
	      NULL, 0, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "ListDesktops");
	CHECK(resp_len > 10u, "ListDesktops non-empty");

	/* 12. OpenView */
	csg_pb_writer_init(&w, req, sizeof(req));
	csg_pb_write_string(&w, 1, "cv-sess-1");
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/OpenView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "OpenView");
	CHECK(resp_len > 20u, "OpenView answer_sdp + stream");

	/* 13. RenewView */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/RenewView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "RenewView");

	/* 14. WatchView (server-streaming ConnectRPC envelope) */
	uint8_t sreq[64];
	sreq[0] = 0x00u; sreq[1] = 0; sreq[2] = 0; sreq[3] = 0; sreq[4] = (uint8_t)w.pos;
	memcpy(sreq + 5, req, w.pos);
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/WatchView",
	      sreq, 5u + w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "WatchView");
	CHECK(resp_len > 12u && resp[0] == 0x00u && st.watch_events_emitted == 1u, "WatchView stream envelope");

	/* 15. CloseView */
	CHECK(csg_bv_connectrpc_dispatch(&st, "/exa.computer_viewer_pb.ComputerViewerService/CloseView",
	      req, w.pos, resp, sizeof(resp), &resp_len) == CSG_BV_CONNECT_OK, "CloseView");

	CHECK(st.requests_handled == 14u, "all 14 RPCs handled");
	printf("PASS test_browser_connectrpc routes=%zu handled=%u frames=%u watch=%u\n",
	       count, st.requests_handled, st.frames_read, st.watch_events_emitted);
	return 0;
}
