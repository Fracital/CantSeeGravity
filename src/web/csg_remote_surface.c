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

static const csg_remote_header_desc_t k_remote_header_desc = {
    .dialog_id            = "csg-remote-trust-dialog",
    .header_class         = "csg-rh-header",
    .body_class           = "csg-rh-body",
    .close_class          = "csg-rh-close",
    .close_size_px        = 44u,
    .header_min_height_px = 56u,
    .empty_title          = "No SSH hosts connected",
    .empty_cta_label      = "Add SSH Host",
};

static const csg_remote_tab_desc_t k_remote_tabs[] = {
    { CSG_REMOTE_TAB_SSH,      "ssh",      "remote-tab-ssh",      "SSH Hosts" },
    { CSG_REMOTE_TAB_FIREJAIL, "firejail", "remote-tab-firejail", "Firejail Sandboxes" },
};

static const char *tab_state_str(csg_remote_tab_t tab) {
    return (tab == CSG_REMOTE_TAB_FIREJAIL) ? "firejail" : "ssh";
}

const csg_remote_header_desc_t *csg_remote_surface_header_desc(void) {
    return &k_remote_header_desc;
}

const csg_remote_tab_desc_t *csg_remote_surface_tabs(size_t *out_count) {
    if (out_count) {
        *out_count = sizeof(k_remote_tabs) / sizeof(k_remote_tabs[0]);
    }
    return k_remote_tabs;
}

void csg_remote_surface_init(csg_remote_surface_t *s) {
    if (!s) return;
    memset(s, 0, sizeof(*s));

    s->active_host_idx = 0u;
    s->active_tab = CSG_REMOTE_TAB_SSH;
    s->host_count = 1u;
    copy_str(s->hosts[0].alias, sizeof(s->hosts[0].alias), "This Computer");
    copy_str(s->hosts[0].endpoint, sizeof(s->hosts[0].endpoint), "local");
    s->hosts[0].trusted_only = false;
    s->hosts[0].state = CSG_REMOTE_CONNECTED;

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

bool csg_remote_surface_add_host(csg_remote_surface_t *s,
                                 const char *alias,
                                 const char *endpoint,
                                 bool trusted_only) {
    if (!s || !alias || !alias[0]) return false;
    for (uint32_t i = 0; i < s->host_count; ++i) {
        if (strcmp(s->hosts[i].alias, alias) == 0) {
            if (endpoint && endpoint[0]) {
                copy_str(s->hosts[i].endpoint, sizeof(s->hosts[i].endpoint), endpoint);
            }
            s->hosts[i].trusted_only = trusted_only;
            return true;
        }
    }
    if (s->host_count >= CSG_REMOTE_MAX_HOSTS) return false;
    csg_remote_host_entry_t *entry = &s->hosts[s->host_count++];
    memset(entry, 0, sizeof(*entry));
    copy_str(entry->alias, sizeof(entry->alias), alias);
    copy_str(entry->endpoint, sizeof(entry->endpoint),
             (endpoint && endpoint[0]) ? endpoint : alias);
    entry->trusted_only = trusted_only;
    entry->state = CSG_REMOTE_DISCONNECTED;
    return true;
}

bool csg_remote_surface_clear_remote_hosts(csg_remote_surface_t *s) {
    if (!s) return false;
    if (s->host_count > 1u) {
        memset(&s->hosts[1], 0, (CSG_REMOTE_MAX_HOSTS - 1u) * sizeof(s->hosts[0]));
        s->host_count = 1u;
    }
    s->active_host_idx = 0u;
    return true;
}

bool csg_remote_surface_set_tab(csg_remote_surface_t *s, csg_remote_tab_t tab) {
    if (!s) return false;
    if (tab != CSG_REMOTE_TAB_SSH && tab != CSG_REMOTE_TAB_FIREJAIL) return false;
    s->active_tab = tab;
    return true;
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
    const csg_remote_conn_state_t conn =
        (s->active_host_idx < s->host_count)
            ? s->hosts[s->active_host_idx].state
            : CSG_REMOTE_DISCONNECTED;
    const char *active_endpoint =
        (s->active_host_idx < s->host_count)
            ? s->hosts[s->active_host_idx].endpoint
            : "local";

    if (!csg_vdom_elem(vdom, root, parent_id, "section")) return false;
    csg_vdom_attr(vdom, root, "id", "csg-remote-hub");
    csg_vdom_attr(vdom, root, "data-testid", "remote-ssh-hub");
    csg_vdom_attr(vdom, root, "data-conn-state", conn_state_str(conn));
    csg_vdom_attr(vdom, root, "data-active-host", active_endpoint);
    csg_vdom_attr(vdom, root, "data-active-tab", tab_state_str(s->active_tab));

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

    const uint16_t dlg_node = 920u;
    if (!csg_vdom_elem(vdom, dlg_node, root, "div")) return false;
    csg_vdom_attr(vdom, dlg_node, "id", k_remote_header_desc.dialog_id);
    csg_vdom_attr(vdom, dlg_node, "role", "dialog");
    csg_vdom_attr(vdom, dlg_node, "aria-modal", "true");

    const uint16_t header_node = 921u;
    if (!csg_vdom_elem(vdom, header_node, dlg_node, "div")) return false;
    csg_vdom_attr(vdom, header_node, "class", k_remote_header_desc.header_class);

    const uint16_t tablist_node = 922u;
    if (!csg_vdom_elem(vdom, tablist_node, header_node, "div")) return false;
    csg_vdom_attr(vdom, tablist_node, "role", "tablist");
    csg_vdom_attr(vdom, tablist_node, "aria-label", "Remote and sandbox views");

    size_t tab_count = sizeof(k_remote_tabs) / sizeof(k_remote_tabs[0]);
    for (size_t i = 0; i < tab_count; ++i) {
        uint16_t tab_id = (uint16_t)(923u + i);
        if (!csg_vdom_elem(vdom, tab_id, tablist_node, "button")) return false;
        csg_vdom_attr(vdom, tab_id, "role", "tab");
        csg_vdom_attr(vdom, tab_id, "data-remote-tab", k_remote_tabs[i].data_tab);
        csg_vdom_attr(vdom, tab_id, "data-testid", k_remote_tabs[i].test_id);
        csg_vdom_attr(vdom, tab_id, "aria-selected",
                      s->active_tab == k_remote_tabs[i].tab ? "true" : "false");
        csg_vdom_text(vdom, tab_id, k_remote_tabs[i].label);
    }

    const uint16_t close_node = 925u;
    if (!csg_vdom_elem(vdom, close_node, header_node, "button")) return false;
    csg_vdom_attr(vdom, close_node, "class", k_remote_header_desc.close_class);
    csg_vdom_attr(vdom, close_node, "data-close-remote", "1");
    csg_vdom_attr(vdom, close_node, "aria-label", "Close");

    const uint16_t body_node = 926u;
    if (!csg_vdom_elem(vdom, body_node, dlg_node, "div")) return false;
    csg_vdom_attr(vdom, body_node, "class", k_remote_header_desc.body_class);

    if (s->host_count <= 1u) {
        const uint16_t empty_node = 927u;
        if (!csg_vdom_elem(vdom, empty_node, body_node, "div")) return false;
        csg_vdom_attr(vdom, empty_node, "data-testid", "ssh-hosts-empty-state");
        csg_vdom_text(vdom, empty_node, k_remote_header_desc.empty_title);

        const uint16_t add_btn = 928u;
        if (!csg_vdom_elem(vdom, add_btn, empty_node, "button")) return false;
        csg_vdom_attr(vdom, add_btn, "data-testid", "ssh-add-host-button");
        csg_vdom_text(vdom, add_btn, k_remote_header_desc.empty_cta_label);
    }
    return true;
}
