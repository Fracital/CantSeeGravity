#include "csg_remote_surface.h"

#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1u;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

static const char *conn_state_str(csg_remote_conn_state_t st) {
    switch (st) {
        case CSG_REMOTE_CONNECTING: return "connecting";
        case CSG_REMOTE_CONNECTED:  return "connected";
        case CSG_REMOTE_REVOKED:    return "revoked";
        case CSG_REMOTE_DISCONNECTED:
        default:                    return "disconnected";
    }
}

static const char *trust_state_str(csg_device_trust_state_t st) {
    switch (st) {
        case CSG_TRUST_TRUSTED: return "trusted";
        case CSG_TRUST_REVOKED: return "revoked";
        case CSG_TRUST_PENDING:
        default:                return "pending";
    }
}

static const char *tool_state_str(csg_mcp_tool_state_t st) {
    switch (st) {
        case CSG_MCP_TOOL_RUNNING: return "running";
        case CSG_MCP_TOOL_OK:      return "ok";
        case CSG_MCP_TOOL_ERROR:   return "error";
        case CSG_MCP_TOOL_READY:
        default:                   return "ready";
    }
}

void csg_remote_surface_init(csg_remote_surface_t *s) {
    if (!s) return;
    memset(s, 0, sizeof(*s));

    s->host_count = 2u;
    copy_str(s->hosts[0].alias, sizeof(s->hosts[0].alias), "This Computer");
    copy_str(s->hosts[0].endpoint, sizeof(s->hosts[0].endpoint), "local");
    s->hosts[0].trusted_only = false;
    s->hosts[0].state = CSG_REMOTE_CONNECTED;

    copy_str(s->hosts[1].alias, sizeof(s->hosts[1].alias), "devbox");
    copy_str(s->hosts[1].endpoint, sizeof(s->hosts[1].endpoint), "https://cantseegravity.int.eli.gift/api/remote/devbox");
    s->hosts[1].trusted_only = true;
    s->hosts[1].state = CSG_REMOTE_DISCONNECTED;

    s->device_count = 1u;
    copy_str(s->devices[0].device_id, sizeof(s->devices[0].device_id), "dev-web-current");
    copy_str(s->devices[0].label, sizeof(s->devices[0].label), "Current Web Session");
    s->devices[0].trust = CSG_TRUST_PENDING;
    s->devices[0].expires_epoch_s = 0u;

    static const char *const k_tools[] = {
        "hw_list", "hw_stats", "hw_edge_status", "hw_verify",
        "hw_deploy", "hw_logs", "hw_config_read", "hw_ci"
    };
    s->tool_count = (uint32_t)(sizeof(k_tools) / sizeof(k_tools[0]));
    for (uint32_t i = 0; i < s->tool_count; ++i) {
        copy_str(s->tools[i].name, sizeof(s->tools[i].name), k_tools[i]);
        copy_str(s->tools[i].server, sizeof(s->tools[i].server), "holywisp-mcp");
        s->tools[i].state = CSG_MCP_TOOL_READY;
        s->tools[i].last_status_code = 0;
    }

    s->sync.chain_joined = false;
    s->sync.holywisp_auth_bound = true;
    copy_str(s->sync.identity, sizeof(s->sync.identity), "holywisp-unified");
    copy_str(s->sync.chain_prefix, sizeof(s->sync.chain_prefix), "unpaired");
    s->sync.cursor_seq = 0u;
    s->sync.domains_mask = 0x0Fu;
}

bool csg_remote_surface_connect_host(csg_remote_surface_t *s, const char *alias) {
    if (!s || !alias || !alias[0]) return false;
    for (uint32_t i = 0; i < s->host_count; ++i) {
        if (strcmp(s->hosts[i].alias, alias) == 0) {
            if (s->hosts[i].trusted_only &&
                (s->device_count == 0u || s->devices[0].trust != CSG_TRUST_TRUSTED)) {
                s->trust_prompt_open = true;
                s->hosts[i].state = CSG_REMOTE_REVOKED;
                return false;
            }
            s->active_host_idx = i;
            s->hosts[i].state = CSG_REMOTE_CONNECTED;
            s->trust_prompt_open = false;
            return true;
        }
    }
    return false;
}

bool csg_remote_surface_disconnect(csg_remote_surface_t *s) {
    if (!s || s->active_host_idx >= s->host_count) return false;
    s->hosts[s->active_host_idx].state = CSG_REMOTE_DISCONNECTED;
    s->active_host_idx = 0u;
    return true;
}

bool csg_remote_surface_set_device_trust(csg_remote_surface_t *s,
                                         const char *device_id,
                                         csg_device_trust_state_t trust) {
    if (!s || !device_id || !device_id[0]) return false;
    for (uint32_t i = 0; i < s->device_count; ++i) {
        if (strcmp(s->devices[i].device_id, device_id) == 0) {
            s->devices[i].trust = trust;
            if (trust == CSG_TRUST_REVOKED) {
                for (uint32_t h = 0; h < s->host_count; ++h) {
                    if (s->hosts[h].trusted_only) {
                        s->hosts[h].state = CSG_REMOTE_REVOKED;
                    }
                }
            }
            return true;
        }
    }
    return false;
}

bool csg_remote_surface_record_tool_call(csg_remote_surface_t *s,
                                         const char *tool_name,
                                         csg_mcp_tool_state_t state,
                                         int32_t status_code) {
    if (!s || !tool_name || !tool_name[0]) return false;
    for (uint32_t i = 0; i < s->tool_count; ++i) {
        if (strcmp(s->tools[i].name, tool_name) == 0) {
            s->tools[i].state = state;
            s->tools[i].last_status_code = status_code;
            return true;
        }
    }
    return false;
}

bool csg_remote_surface_update_sync(csg_remote_surface_t *s,
                                    bool joined,
                                    uint64_t cursor_seq) {
    if (!s) return false;
    s->sync.chain_joined = joined;
    s->sync.cursor_seq = cursor_seq;
    if (joined && strcmp(s->sync.chain_prefix, "unpaired") == 0) {
        copy_str(s->sync.chain_prefix, sizeof(s->sync.chain_prefix), "hw-sync-active");
    } else if (!joined) {
        copy_str(s->sync.chain_prefix, sizeof(s->sync.chain_prefix), "unpaired");
    }
    return true;
}

bool csg_remote_surface_render(const csg_remote_surface_t *s,
                               csg_vdom_t *vdom,
                               uint16_t parent_id) {
    if (!s || !vdom) return false;
    const uint16_t root = 900u;
    if (!csg_vdom_elem(vdom, root, parent_id, "section")) return false;
    csg_vdom_attr(vdom, root, "id", "csg-remote-hub");
    csg_vdom_attr(vdom, root, "data-testid", "remote-devbox-hub");
    csg_vdom_attr(vdom, root, "data-conn-state",
                  conn_state_str(s->hosts[s->active_host_idx].state));

    const uint16_t trust_node = 901u;
    if (!csg_vdom_elem(vdom, trust_node, root, "div")) return false;
    csg_vdom_attr(vdom, trust_node, "id", "csg-device-trust-bar");
    csg_vdom_attr(vdom, trust_node, "data-trust-state",
                  s->device_count > 0u ? trust_state_str(s->devices[0].trust) : "pending");

    const uint16_t sync_node = 902u;
    if (!csg_vdom_elem(vdom, sync_node, root, "div")) return false;
    csg_vdom_attr(vdom, sync_node, "id", "csg-sync-state-bar");
    csg_vdom_attr(vdom, sync_node, "data-sync-joined", s->sync.chain_joined ? "1" : "0");
    csg_vdom_attr(vdom, sync_node, "data-holywisp-auth",
                  s->sync.holywisp_auth_bound ? "1" : "0");

    const uint16_t mcp_list = 903u;
    if (!csg_vdom_elem(vdom, mcp_list, root, "div")) return false;
    csg_vdom_attr(vdom, mcp_list, "id", "csg-holywisp-mcp-tools");
    for (uint32_t i = 0; i < s->tool_count && i < 8u; ++i) {
        uint16_t tid = (uint16_t)(910u + i);
        if (!csg_vdom_elem(vdom, tid, mcp_list, "button")) return false;
        csg_vdom_attr(vdom, tid, "data-mcp-tool", s->tools[i].name);
        csg_vdom_attr(vdom, tid, "data-tool-state", tool_state_str(s->tools[i].state));
        csg_vdom_text(vdom, tid, s->tools[i].name);
    }
    return true;
}
