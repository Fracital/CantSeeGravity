#ifndef CSG_INFRA_RPC_H
#define CSG_INFRA_RPC_H

#include "infra/csg_infra_runtime.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    CSG_RPC_SVC_LANGUAGE_SERVER = 0,
    CSG_RPC_SVC_API_SERVER = 1,
    CSG_RPC_SVC_INDEX_MANAGEMENT = 2,
    CSG_RPC_SVC_KNOWLEDGE_BASE = 3,
    CSG_RPC_SVC_OTHER = 4
} csg_rpc_service_t;

typedef struct {
    const char *checklist_id;
    const char *path;
    csg_rpc_service_t service;
    bool is_server_stream;
    bool local_implemented;
} csg_infra_rpc_route_t;

typedef struct {
    int http_status;
    char connect_code[32];
    uint8_t body[1024];
    size_t body_len;
    bool is_protobuf;
    bool is_framed_stream;
} csg_infra_rpc_response_t;

/* Optional downstream delegate (e.g. csg_orch_connectrpc_dispatch) */
typedef bool (*csg_infra_rpc_delegate_fn)(const char *path,
                                          const uint8_t *req_body,
                                          size_t req_len,
                                          csg_infra_rpc_response_t *out_resp,
                                          void *user_data);

size_t csg_infra_rpc_route_count(void);
const csg_infra_rpc_route_t *csg_infra_rpc_route_at(size_t index);
const csg_infra_rpc_route_t *csg_infra_rpc_find(const char *path);

void csg_infra_rpc_set_delegate(csg_infra_rpc_delegate_fn fn, void *user_data);

/* ConnectRPC v1 dispatcher covering all 498 infra-owned rpc_paths.json routes. */
bool csg_infra_rpc_dispatch(const csg_infra_runtime_t *rt,
                            const char *path,
                            const uint8_t *req_body,
                            size_t req_len,
                            csg_infra_rpc_response_t *out_resp);

#ifdef __cplusplus
}
#endif

#endif
