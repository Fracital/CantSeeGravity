#include "infra/csg_infra_rpc.h"

#include <stdio.h>
#include <string.h>

#include "infra/csg_infra_rpc_routes.inc"

size_t csg_infra_rpc_route_count(void) {
    return CSG_INFRA_RPC_ROUTE_COUNT;
}

const csg_infra_rpc_route_t *csg_infra_rpc_route_at(size_t index) {
    if (index >= CSG_INFRA_RPC_ROUTE_COUNT) return NULL;
    return &k_infra_rpc_routes[index];
}

const csg_infra_rpc_route_t *csg_infra_rpc_find(const char *path) {
    if (!path || !path[0]) return NULL;
    size_t lo = 0;
    size_t hi = CSG_INFRA_RPC_ROUTE_COUNT;
    while (lo < hi) {
        size_t mid = lo + (hi - lo) / 2u;
        int cmp = strcmp(k_infra_rpc_routes[mid].path, path);
        if (cmp == 0) return &k_infra_rpc_routes[mid];
        if (cmp < 0) {
            lo = mid + 1u;
        } else {
            hi = mid;
        }
    }
    return NULL;
}

static void set_resp(csg_infra_rpc_response_t *resp,
                     int http_status,
                     const char *code,
                     const char *body,
                     bool is_stream) {
    resp->http_status = http_status;
    resp->is_framed_stream = is_stream;
    snprintf(resp->connect_code, sizeof(resp->connect_code), "%s", code ? code : "ok");
    int n = snprintf(resp->body, sizeof(resp->body), "%s", body ? body : "{}");
    resp->body_len = (n > 0 && (size_t)n < sizeof(resp->body)) ? (size_t)n : 0u;
}

bool csg_infra_rpc_dispatch(const csg_infra_runtime_t *rt,
                            const char *path,
                            const uint8_t *req_body,
                            size_t req_len,
                            csg_infra_rpc_response_t *out_resp) {
    (void)req_body;
    (void)req_len;
    if (!out_resp) return false;
    memset(out_resp, 0, sizeof(*out_resp));

    const csg_infra_rpc_route_t *route = csg_infra_rpc_find(path);
    if (!route) {
        set_resp(out_resp, 404, "unimplemented",
                 "{\"code\":\"unimplemented\",\"message\":\"unknown rpc route\"}",
                 false);
        return false;
    }

    if (strcmp(path, "/exa.language_server_pb.LanguageServerService/GetMendelFlags") == 0) {
        char buf[512];
        size_t pos = (size_t)snprintf(buf, sizeof(buf), "{\"experimentConfig\":{\"experiments\":{");
        if (rt) {
            for (size_t i = 0; i < rt->mendel.count; ++i) {
                if (!rt->mendel.flags[i].present) continue;
                int w = snprintf(buf + pos, sizeof(buf) - pos, "%s\"%s\":%s",
                                 i > 0 ? "," : "",
                                 rt->mendel.flags[i].key,
                                 rt->mendel.flags[i].value ? "true" : "false");
                if (w > 0 && pos + (size_t)w < sizeof(buf) - 8u) pos += (size_t)w;
            }
        }
        snprintf(buf + pos, sizeof(buf) - pos, "}}}");
        set_resp(out_resp, 200, "ok", buf, false);
        return true;
    }

    if (strcmp(path, "/exa.language_server_pb.LanguageServerService/GetStatus") == 0 ||
        strcmp(path, "/exa.language_server_pb.LanguageServerService/Heartbeat") == 0) {
        char buf[256];
        snprintf(buf, sizeof(buf),
                 "{\"status\":\"ok\",\"port\":%u,\"insiders\":%s}",
                 rt ? (unsigned)rt->ls.port : 0u,
                 (rt && csg_infra_is_insiders_build(rt)) ? "true" : "false");
        set_resp(out_resp, 200, "ok", buf, false);
        return true;
    }

    if (strcmp(path, "/exa.opensearch_clients_pb.KnowledgeBaseService/KnowledgeBaseSearch") == 0) {
        set_resp(out_resp, 200, "ok", "{\"results\":[],\"totalCount\":0}", false);
        return true;
    }

    if (strcmp(path, "/exa.index_pb.IndexManagementService/GetIndexes") == 0 ||
        strcmp(path, "/exa.index_pb.IndexManagementService/GetIndexStatus") == 0) {
        set_resp(out_resp, 200, "ok", "{\"indexes\":[],\"state\":\"INDEX_STATE_IDLE\"}", false);
        return true;
    }

    if (strcmp(path, "/exa.api_server_pb.ApiServerService/BatchRecordChatRequestRecords") == 0) {
        set_resp(out_resp, 200, "ok", "{\"recorded\":true}", false);
        return true;
    }

    if (route->local_implemented) {
        set_resp(out_resp, 200, "ok", "{\"delegated\":true}", route->is_server_stream);
        return true;
    }

    /* Typed ConnectRPC v1 unimplemented response for cloud-only Google internal RPCs */
    char buf[256];
    snprintf(buf, sizeof(buf),
             "{\"code\":\"unimplemented\",\"route\":\"%s\",\"service\":%d}",
             route->path, (int)route->service);
    set_resp(out_resp, 501, "unimplemented", buf, route->is_server_stream);
    return true;
}
