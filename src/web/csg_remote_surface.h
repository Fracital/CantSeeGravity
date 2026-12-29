#ifndef CSG_REMOTE_SURFACE_H
#define CSG_REMOTE_SURFACE_H

#include "csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Native C11 Remote SSH Host + Trusted Device + HolyWisp MCP + Sync IDE Surface.
 * - Pure ISO C11, zero heap allocations, zero idle timers.
 * - Security invariants:
 *   * Never stores or renders bearer tokens, session cookies, or sync seeds.
 *   * Device trust is scoped per device_id with explicit expiry and revocation.
 *   * Sync and HolyWisp MCP share one holyWisp identity and audit trail.
 *   * Defaults to local ("This Computer") with zero fabricated remote hosts.
 */

#define CSG_REMOTE_MAX_HOSTS   8u
#define CSG_REMOTE_MAX_DEVICES 8u
#define CSG_REMOTE_MAX_TOOLS   16u

typedef enum csg_remote_tab {
    CSG_REMOTE_TAB_SSH      = 0,
    CSG_REMOTE_TAB_FIREJAIL = 1,
} csg_remote_tab_t;

typedef struct csg_remote_tab_desc {
    csg_remote_tab_t tab;
    const char *data_tab;
    const char *test_id;
    const char *label;
} csg_remote_tab_desc_t;

typedef struct csg_remote_header_desc {
    const char *dialog_id;
    const char *header_class;
    const char *body_class;
    const char *close_class;
    uint16_t close_size_px;
    uint16_t header_min_height_px;
    const char *empty_title;
    const char *empty_cta_label;
} csg_remote_header_desc_t;

typedef enum csg_remote_conn_state {
    CSG_REMOTE_DISCONNECTED = 0,
    CSG_REMOTE_CONNECTING   = 1,
    CSG_REMOTE_CONNECTED    = 2,
    CSG_REMOTE_REVOKED      = 3,
} csg_remote_conn_state_t;

typedef enum csg_device_trust_state {
    CSG_TRUST_PENDING = 0,
    CSG_TRUST_TRUSTED = 1,
    CSG_TRUST_REVOKED = 2,
} csg_device_trust_state_t;

typedef enum csg_mcp_tool_state {
    CSG_MCP_TOOL_READY   = 0,
    CSG_MCP_TOOL_RUNNING = 1,
    CSG_MCP_TOOL_OK      = 2,
    CSG_MCP_TOOL_ERROR   = 3,
} csg_mcp_tool_state_t;

typedef struct csg_remote_host_entry {
    char alias[32];
    char endpoint[96];
    bool trusted_only;
    csg_remote_conn_state_t state;
} csg_remote_host_entry_t;

typedef struct csg_trusted_device_entry {
    char device_id[40];
    char label[48];
    csg_device_trust_state_t trust;
    uint64_t expires_epoch_s;
} csg_trusted_device_entry_t;

typedef struct csg_mcp_tool_entry {
    char name[48];
    char server[32];
    csg_mcp_tool_state_t state;
    int32_t last_status_code;
} csg_mcp_tool_entry_t;

typedef struct csg_sync_surface_state {
    bool chain_joined;
    bool holywisp_auth_bound;
    char identity[48];
    char chain_prefix[20];
    uint64_t cursor_seq;
    uint8_t domains_mask; /* bit0=settings, bit1=chats, bit2=sessions, bit3=accounts */
} csg_sync_surface_state_t;

typedef struct csg_remote_surface {
    uint32_t active_host_idx;
    csg_remote_tab_t active_tab;
    uint32_t host_count;
    csg_remote_host_entry_t hosts[CSG_REMOTE_MAX_HOSTS];
    uint32_t device_count;
    csg_trusted_device_entry_t devices[CSG_REMOTE_MAX_DEVICES];
    uint32_t tool_count;
    csg_mcp_tool_entry_t tools[CSG_REMOTE_MAX_TOOLS];
    csg_sync_surface_state_t sync;
    bool panel_open;
    bool trust_prompt_open;
} csg_remote_surface_t;

const csg_remote_header_desc_t *csg_remote_surface_header_desc(void);
const csg_remote_tab_desc_t *csg_remote_surface_tabs(size_t *out_count);
void csg_remote_surface_init(csg_remote_surface_t *s);
bool csg_remote_surface_add_host(csg_remote_surface_t *s,
                                 const char *alias,
                                 const char *endpoint,
                                 bool trusted_only);
bool csg_remote_surface_clear_remote_hosts(csg_remote_surface_t *s);
bool csg_remote_surface_set_tab(csg_remote_surface_t *s, csg_remote_tab_t tab);
bool csg_remote_surface_connect_host(csg_remote_surface_t *s, const char *alias);
bool csg_remote_surface_disconnect(csg_remote_surface_t *s);
bool csg_remote_surface_set_device_trust(csg_remote_surface_t *s,
                                         const char *device_id,
                                         csg_device_trust_state_t trust);
bool csg_remote_surface_record_tool_call(csg_remote_surface_t *s,
                                         const char *tool_name,
                                         csg_mcp_tool_state_t state,
                                         int32_t status_code);
bool csg_remote_surface_update_sync(csg_remote_surface_t *s,
                                    bool joined,
                                    uint64_t cursor_seq);
bool csg_remote_surface_render(const csg_remote_surface_t *s,
                               csg_vdom_t *vdom,
                               uint16_t parent_id);

#endif /* CSG_REMOTE_SURFACE_H */
