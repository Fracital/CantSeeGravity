#ifndef CSG_ORCH_CONNECTRPC_H
#define CSG_ORCH_CONNECTRPC_H

/*
 * Server-side ConnectRPC + Protobuf3 handler dispatcher for the 21 core
 * /exa.language_server_pb.LanguageServerService/<Method> orchestrator RPCs.
 *
 * Pure ISO C11, zero heap allocations, zero idle timers.
 * Wire framing uses src/net/csg_pb.h (protobuf3 + 5-byte ConnectRPC envelope)
 * and drives the real csg_orch_server_t + csg_orch_client_t state machine
 * over CSG1 transport.
 */

#include "net/csg_pb.h"
#include "orchestrator/csg_orchestrator.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_CONNECT_FLAG_DATA       0x00u
#define CSG_CONNECT_FLAG_COMPRESSED 0x01u
#define CSG_CONNECT_FLAG_END_STREAM 0x02u

#define CSG_ORCH_STREAM_RING_CAP    64u

typedef struct csg_orch_stream_event {
	uint64_t seq;
	char     conversation_id[CSG_ORCH_ID_MAX];
	char     trajectory_id[CSG_ORCH_ID_MAX];
	uint8_t  status;
	uint32_t step_index;
	uint16_t step_type;
	uint8_t  step_status;
	char     tool_name[CSG_ORCH_TOOL_NAME_MAX];
	char     tool_call_id[CSG_ORCH_ID_MAX];
	char     thought_signature[CSG_ORCH_SHORT_MAX];
	char     text[CSG_ORCH_TEXT_MAX];
	char     parent_conversation_id[CSG_ORCH_ID_MAX];
	bool     killed;
	bool     not_fully_idle;
	bool     is_terminal;
} csg_orch_stream_event_t;

typedef enum csg_connect_status {
	CSG_CONNECT_OK                = 200,
	CSG_CONNECT_INVALID_ARG       = 400,
	CSG_CONNECT_NOT_FOUND         = 404,
	CSG_CONNECT_UNSUPPORTED_MEDIA = 415,
	CSG_CONNECT_UNIMPLEMENTED     = 501
} csg_connect_status_t;

typedef csg_connect_status_t (*csg_orch_delegate_fn)(
	void *delegate_ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

typedef bool (*csg_orch_trajectory_loader_fn)(
	void *user,
	const char *cascade_id,
	uint8_t *resp,
	size_t cap,
	size_t *out_len
);

typedef bool (*csg_orch_steps_loader_fn)(
	void *user,
	const char *cascade_id,
	uint32_t offset,
	uint32_t limit,
	uint8_t *resp,
	size_t cap,
	size_t *out_len
);

typedef struct csg_orch_rpc_ctx csg_orch_rpc_ctx_t;

typedef bool (*csg_orch_upstream_turn_fn)(
	void *user,
	csg_orch_rpc_ctx_t *ctx,
	const char *cascade_id,
	const char *user_text
);

typedef bool (*csg_orch_is_dead_subagent_fn)(
	void *user,
	const char *conversation_id
);

struct csg_orch_rpc_ctx {
	csg_orch_server_t            *server;
	csg_orch_client_t            *client;
	csg_orch_delegate_fn          seat_delegate;
	void                         *seat_delegate_ctx;
	csg_orch_delegate_fn          ls_batch_delegate;
	void                         *ls_batch_delegate_ctx;
	csg_orch_trajectory_loader_fn trajectory_loader;
	csg_orch_steps_loader_fn      steps_loader;
	void                         *loader_user;
	csg_orch_upstream_turn_fn     upstream_turn;
	void                         *upstream_turn_user;
	csg_orch_is_dead_subagent_fn  is_dead_subagent;
	void                         *is_dead_subagent_user;
	uint64_t             now_ms;
	uint32_t             requests_handled;
	uint32_t             seat_delegated_handled;
	uint32_t             ls_batch_delegated_handled;
	uint32_t             streaming_frames_emitted;
	uint32_t                heartbeats_acked;
	uint32_t                code_edits_acked;
	uint32_t                trajectories_deleted;
	csg_orch_stream_event_t stream_ring[CSG_ORCH_STREAM_RING_CAP];
	uint32_t                stream_ring_head;
	uint32_t                stream_ring_count;
	uint64_t                stream_next_seq;
};

typedef csg_connect_status_t (*csg_orch_rpc_handler_fn)(
	csg_orch_rpc_ctx_t *ctx,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

typedef struct csg_orch_rpc_route {
	const char             *rpc_path;
	bool                    is_server_stream;
	csg_orch_rpc_handler_fn handler;
} csg_orch_rpc_route_t;

void csg_orch_rpc_ctx_init(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_server_t *server,
	csg_orch_client_t *client
);

/* Push an incremental event into the fixed-size cursor ring (assigns monotonic seq). */
bool csg_orch_rpc_stream_push(
	csg_orch_rpc_ctx_t *ctx,
	const csg_orch_stream_event_t *ev
);

/* Optional: register /exa.seat_management_pb.SeatManagementService/ delegate */
void csg_orch_rpc_set_seat_delegate(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_delegate_fn fn,
	void *delegate_ctx
);

/* Optional: register extended /exa.language_server_pb.LanguageServerService/ batch delegate */
void csg_orch_rpc_set_ls_batch_delegate(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_delegate_fn fn,
	void *delegate_ctx
);

/* Optional: register SQLite-backed trajectory and steps loaders */
void csg_orch_rpc_set_trajectory_loaders(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_trajectory_loader_fn traj_fn,
	csg_orch_steps_loader_fn steps_fn,
	void *user
);

/* Optional: register real upstream SSE turn handler for SendUserCascadeMessage */
void csg_orch_rpc_set_upstream_turn(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_upstream_turn_fn fn,
	void *user
);

/* Optional: filter dead/killed/finished subagents from list and stream broadcasts */
void csg_orch_rpc_set_dead_subagent_filter(
	csg_orch_rpc_ctx_t *ctx,
	csg_orch_is_dead_subagent_fn fn,
	void *user
);

/* Returns the static table of registered server-side ConnectRPC handlers */
const csg_orch_rpc_route_t *csg_orch_connectrpc_routes(size_t *count_out);

/* Look up a handler by exact /exa.language_server_pb.LanguageServerService/<Method> path */
const csg_orch_rpc_route_t *csg_orch_connectrpc_find(const char *rpc_path);

/*
 * Dispatch a ConnectRPC request (Connect-Protocol-Version: 1):
 *   - Unary RPCs (!is_server_stream): raw protobuf3 bytes in req_buf -> raw
 *     protobuf3 bytes in resp_buf.
 *   - Streaming RPCs (is_server_stream): 5-byte ConnectRPC envelope in req_buf
 *     -> N data envelopes (flags=0x00) + end-of-stream envelope (flags=0x02).
 */
csg_connect_status_t csg_orch_connectrpc_dispatch(
	csg_orch_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

/*
 * Dispatch a server-streaming ConnectRPC request with application/connect+json
 * framing: 5-byte ConnectRPC envelope in req_buf -> N JSON data envelopes
 * (flags=0x00) + JSON end-of-stream envelope (flags=0x02).
 */
csg_connect_status_t csg_orch_connectrpc_dispatch_json_stream(
	csg_orch_rpc_ctx_t *ctx,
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

#endif /* CSG_ORCH_CONNECTRPC_H */
