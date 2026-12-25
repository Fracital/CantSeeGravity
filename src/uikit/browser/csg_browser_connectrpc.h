#ifndef CSG_BROWSER_CONNECTRPC_H
#define CSG_BROWSER_CONNECTRPC_H

/*
 * Real ConnectRPC + Protobuf3 server handlers for all 14 RPCs in:
 *   - exa.browser_viewer_pb.BrowserViewerService (9 methods)
 *   - exa.computer_viewer_pb.ComputerViewerService (5 methods)
 *
 * Wire field numbers grounded in:
 *   - parity/reverse/asar/dist/proto/browser_viewer_pb.js (file_browser_viewer)
 *   - parity/reverse/asar/dist/proto/computer_viewer_pb.js (file_computer_viewer)
 *   - parity/reverse/language_server/rpc_paths.json (14 proto-verified paths)
 *
 * Pure ISO C11, zero heap allocations, zero idle timers.
 * Can be registered directly into src/orchestrator/csg_orch_connectrpc.c.
 */

#include "net/csg_pb.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_BV_MAX_TABS      8u
#define CSG_BV_MAX_SESSIONS  8u
#define CSG_BV_STR_MAX       128u
#define CSG_BV_SDP_MAX       512u
#define CSG_BV_CONNECT_OK    200
#define CSG_BV_CONNECT_BAD   400
#define CSG_BV_CONNECT_404   404

typedef enum {
	CSG_BV_ACTION_UNSPECIFIED = 0,
	CSG_BV_ACTION_STOP        = 1,
	CSG_BV_ACTION_NAVIGATE    = 2,
	CSG_BV_ACTION_BACK        = 3,
	CSG_BV_ACTION_FORWARD     = 4,
	CSG_BV_ACTION_RELOAD      = 5,
	CSG_BV_ACTION_INPUT_EVENT = 6
} csg_bv_control_action_t;

typedef struct {
	bool     in_use;
	char     tab_id[CSG_BV_STR_MAX];
	char     root_conversation_id[CSG_BV_STR_MAX];
	char     url[CSG_BV_STR_MAX];
	char     title[CSG_BV_STR_MAX];
	bool     active;
	bool     loading;
	bool     agent_owned;
	uint32_t width_px;
	uint32_t height_px;
	bool     control_active;
	char     control_token[CSG_BV_STR_MAX];
	int64_t  control_expires_unix_ms;
} csg_bv_tab_t;

typedef struct {
	bool     in_use;
	bool     is_computer;
	char     session_id[CSG_BV_STR_MAX];
	char     tab_id[CSG_BV_STR_MAX];
	char     stream_id[CSG_BV_STR_MAX];
	char     desktop_label[CSG_BV_STR_MAX];
	int64_t  expires_unix_ms;
} csg_bv_session_t;

typedef struct {
	csg_bv_tab_t     tabs[CSG_BV_MAX_TABS];
	csg_bv_session_t sessions[CSG_BV_MAX_SESSIONS];
	uint32_t         requests_handled;
	uint32_t         frames_read;
	uint32_t         control_ops;
	uint32_t         watch_events_emitted;
	int64_t          now_unix_ms;
} csg_bv_rpc_state_t;

typedef int (*csg_bv_rpc_handler_fn)(
	csg_bv_rpc_state_t *st,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

typedef struct {
	const char            *checklist_id;
	const char            *rpc_path;
	bool                   is_server_stream;
	csg_bv_rpc_handler_fn  handler;
} csg_bv_rpc_route_t;

/* Initialize state with a default Sandbox Preview tab and desktop host entry */
void csg_bv_rpc_state_init(csg_bv_rpc_state_t *st, int64_t now_unix_ms);

/* Static table of all 14 ConnectRPC routes (9 BrowserViewer + 5 ComputerViewer) */
const csg_bv_rpc_route_t *csg_bv_connectrpc_routes(size_t *count_out);
const csg_bv_rpc_route_t *csg_bv_connectrpc_find(const char *rpc_path);

/* Dispatch unary (raw pb3) or server-streaming (5-byte ConnectRPC envelope) RPC */
int csg_bv_connectrpc_dispatch(
	csg_bv_rpc_state_t *st,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_BROWSER_CONNECTRPC_H */
