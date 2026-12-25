#include "infra/csg_infra_rpc.h"
#include "net/csg_pb.h"

#include <stdio.h>
#include <string.h>

#include "infra/csg_infra_rpc_routes.inc"

static csg_infra_rpc_delegate_fn g_rpc_delegate = NULL;
static void *g_rpc_delegate_ud = NULL;

void csg_infra_rpc_set_delegate(csg_infra_rpc_delegate_fn fn, void *user_data) {
    g_rpc_delegate = fn;
    g_rpc_delegate_ud = user_data;
}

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

static void set_error_resp(csg_infra_rpc_response_t *resp,
                           int http_status,
                           const char *code,
                           const char *body,
                           bool is_stream) {
    resp->http_status = http_status;
    resp->is_protobuf = false;
    resp->is_framed_stream = is_stream;
    snprintf(resp->connect_code, sizeof(resp->connect_code), "%s", code ? code : "error");
    int n = snprintf((char *)resp->body, sizeof(resp->body), "%s", body ? body : "{}");
    resp->body_len = (n > 0 && (size_t)n < sizeof(resp->body)) ? (size_t)n : 0u;
}

static void set_pb_resp(csg_infra_rpc_response_t *resp,
                        const uint8_t *pb,
                        size_t pb_len,
                        bool is_stream) {
    resp->http_status = 200;
    resp->is_protobuf = true;
    resp->is_framed_stream = is_stream;
    snprintf(resp->connect_code, sizeof(resp->connect_code), "ok");
    if (pb && pb_len > 0 && pb_len <= sizeof(resp->body)) {
        memcpy(resp->body, pb, pb_len);
        resp->body_len = pb_len;
    } else {
        resp->body_len = 0u;
    }
}

/*
 * Exact protobuf3 wire encoders derived from embedded DescriptorProto in
 * /home/dev/.local/bin/agy:
 * 1. GetMendelFlagsResponse (@ 0x9d058ef):
 *    #1 ExperimentConfig experiment_config (LEN)
 *    #2 bool webrtc_mesh_ready (VARINT)
 * 2. GetStatusResponse (@ 0x9cfd3a5 / 0x9ad0593):
 *    #1 Status status (LEN -> #1 uint32 level = 0, #2 string message)
 * 3. HeartbeatResponse (@ 0x9cfc660):
 *    #1 google.protobuf.Timestamp last_extension_heartbeat (LEN -> #1 int64 seconds, #2 int32 nanos)
 * 4. KnowledgeBaseSearchResponse (@ 0x9848ae7):
 *    #1 repeated KnowledgeBaseGroup knowledge_base_groups (empty = 0 bytes)
 * 5. GetIndexesResponse (@ 0x981927d):
 *    #1 repeated Index indexes (empty = 0 bytes)
 * 6. BatchRecordChatRequestRecordsResponse (@ 0x9acbd47):
 *    0 fields (empty = 0 bytes)
 */
bool csg_infra_rpc_dispatch(const csg_infra_runtime_t *rt,
                            const char *path,
                            const uint8_t *req_body,
                            size_t req_len,
                            csg_infra_rpc_response_t *out_resp) {
    if (!out_resp) return false;
    memset(out_resp, 0, sizeof(*out_resp));

    const csg_infra_rpc_route_t *route = csg_infra_rpc_find(path);
    if (!route) {
        set_error_resp(out_resp, 404, "unimplemented",
                       "{\"code\":\"unimplemented\",\"message\":\"unknown rpc route\"}",
                       false);
        return false;
    }

    uint8_t pb_buf[512];
    csg_pb_writer_t w;
    csg_pb_writer_init(&w, pb_buf, sizeof(pb_buf));

    if (strcmp(path, "/exa.language_server_pb.LanguageServerService/GetMendelFlags") == 0) {
        uint8_t exp_buf[256];
        csg_pb_writer_t ew;
        csg_pb_writer_init(&ew, exp_buf, sizeof(exp_buf));
        if (rt) {
            for (size_t i = 0; i < rt->mendel.count; ++i) {
                if (!rt->mendel.flags[i].present) continue;
                /* ExperimentConfig entry: #1 string key, #2 bool value */
                uint8_t entry_buf[128];
                csg_pb_writer_t kw;
                csg_pb_writer_init(&kw, entry_buf, sizeof(entry_buf));
                csg_pb_write_string(&kw, 1u, rt->mendel.flags[i].key);
                csg_pb_write_uint32(&kw, 2u, rt->mendel.flags[i].value ? 1u : 0u);
                csg_pb_write_tag(&ew, 1u, CSG_PB_WIRE_LEN);
                csg_pb_write_varint(&ew, (uint64_t)kw.pos);
                if (ew.pos + kw.pos <= ew.cap) {
                    memcpy(ew.buf + ew.pos, entry_buf, kw.pos);
                    ew.pos += kw.pos;
                }
            }
        }
        /* #1 experiment_config (LEN) */
        csg_pb_write_tag(&w, 1u, CSG_PB_WIRE_LEN);
        csg_pb_write_varint(&w, (uint64_t)ew.pos);
        if (w.pos + ew.pos <= w.cap && ew.pos > 0) {
            memcpy(w.buf + w.pos, exp_buf, ew.pos);
            w.pos += ew.pos;
        }
        /* #2 webrtc_mesh_ready (bool) */
        csg_pb_write_uint32(&w, 2u, (rt && rt->ls.port > 0) ? 1u : 0u);
        set_pb_resp(out_resp, pb_buf, w.pos, false);
        return true;
    }

    if (strcmp(path, "/exa.language_server_pb.LanguageServerService/GetStatus") == 0 ||
        strcmp(path, "/exa.api_server_pb.ApiServerService/GetStatus") == 0) {
        uint8_t st_buf[64];
        csg_pb_writer_t sw;
        csg_pb_writer_init(&sw, st_buf, sizeof(st_buf));
        csg_pb_write_string(&sw, 2u, (rt && rt->ls.port > 0) ? "ok" : "idle");
        /* #1 Status status (LEN) */
        csg_pb_write_tag(&w, 1u, CSG_PB_WIRE_LEN);
        csg_pb_write_varint(&w, (uint64_t)sw.pos);
        if (w.pos + sw.pos <= w.cap && sw.pos > 0) {
            memcpy(w.buf + w.pos, st_buf, sw.pos);
            w.pos += sw.pos;
        }
        set_pb_resp(out_resp, pb_buf, w.pos, false);
        return true;
    }

    if (strcmp(path, "/exa.language_server_pb.LanguageServerService/Heartbeat") == 0) {
        uint8_t ts_buf[32];
        csg_pb_writer_t tw;
        csg_pb_writer_init(&tw, ts_buf, sizeof(ts_buf));
        /* google.protobuf.Timestamp: #1 int64 seconds, #2 int32 nanos */
        csg_pb_write_tag(&tw, 1u, CSG_PB_WIRE_VARINT);
        csg_pb_write_varint(&tw, 1798176000ULL);
        /* #1 Timestamp last_extension_heartbeat (LEN) */
        csg_pb_write_tag(&w, 1u, CSG_PB_WIRE_LEN);
        csg_pb_write_varint(&w, (uint64_t)tw.pos);
        if (w.pos + tw.pos <= w.cap) {
            memcpy(w.buf + w.pos, ts_buf, tw.pos);
            w.pos += tw.pos;
        }
        set_pb_resp(out_resp, pb_buf, w.pos, false);
        return true;
    }

    if (strcmp(path, "/exa.opensearch_clients_pb.KnowledgeBaseService/KnowledgeBaseSearch") == 0 ||
        strcmp(path, "/exa.index_pb.IndexManagementService/GetIndexes") == 0 ||
        strcmp(path, "/exa.api_server_pb.ApiServerService/BatchRecordChatRequestRecords") == 0) {
        /* Empty protobuf3 response (repeated #1 empty / 0 fields) */
        set_pb_resp(out_resp, NULL, 0u, false);
        return true;
    }

    if (g_rpc_delegate && g_rpc_delegate(path, req_body, req_len, out_resp, g_rpc_delegate_ud)) {
        return true;
    }

    /* Typed ConnectRPC v1 unimplemented response for non-delegated cloud-only RPCs */
    char buf[256];
    snprintf(buf, sizeof(buf),
             "{\"code\":\"unimplemented\",\"route\":\"%s\",\"service\":%d}",
             route->path, (int)route->service);
    set_error_resp(out_resp, 501, "unimplemented", buf, route->is_server_stream);
    return true;
}
