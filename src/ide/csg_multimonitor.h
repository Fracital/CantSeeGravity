#ifndef CSG_MULTIMONITOR_H
#define CSG_MULTIMONITOR_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Native C11 Multi-Monitor Bridge & IPC state machine.
 * Grounded verbatim in parity/reverse/asar/dist/preload.js:2454-2486
 * (window.agyMultiMonitorBridge + 12 agy-multimonitor:* IPC channels).
 * Zero heap allocations, safe for native x86_64/arm64 and wasm32.
 */

#define CSG_MM_MAX_PINS        32u
#define CSG_MM_MAX_PANES       16u
#define CSG_MM_ID_LEN          64u
#define CSG_MM_IPC_CHANNELS    12u

typedef enum csg_mm_side {
    CSG_MM_SIDE_PRIMARY   = 0,
    CSG_MM_SIDE_SECONDARY = 1,
} csg_mm_side_t;

typedef struct csg_mm_config {
    bool auto_rebalance;
    bool snap_on_focus;
    uint16_t max_panes_per_monitor;
    uint16_t gap_px;
} csg_mm_config_t;

typedef struct csg_mm_pin {
    char conversation_id[CSG_MM_ID_LEN];
    csg_mm_side_t side;
    bool active;
} csg_mm_pin_t;

typedef struct csg_mm_pane {
    char conversation_id[CSG_MM_ID_LEN];
    csg_mm_side_t side;
    int32_t x;
    int32_t y;
    int32_t w;
    int32_t h;
} csg_mm_pane_t;

typedef struct csg_mm_state {
    bool enabled;
    bool swapped;
    csg_mm_config_t config;
    uint32_t resnap_count;
    uint32_t rebalance_count;
    uint32_t state_version;
    uint32_t apply_panes_version;
    uint64_t last_activity_ms;
    char last_active_conversation[CSG_MM_ID_LEN];
    uint32_t pin_count;
    csg_mm_pin_t pins[CSG_MM_MAX_PINS];
    uint32_t pane_count;
    csg_mm_pane_t panes[CSG_MM_MAX_PANES];
} csg_mm_state_t;

typedef void (*csg_mm_state_cb_t)(const csg_mm_state_t *state, void *user);
typedef void (*csg_mm_apply_panes_cb_t)(const csg_mm_pane_t *panes, uint32_t count, void *user);

typedef struct csg_mm_bridge {
    csg_mm_state_t state;
    csg_mm_state_cb_t on_state_change;
    void *on_state_user;
    csg_mm_apply_panes_cb_t on_apply_panes;
    void *on_apply_user;
} csg_mm_bridge_t;

void csg_mm_init(csg_mm_bridge_t *bridge);
const csg_mm_state_t *csg_mm_get_state(const csg_mm_bridge_t *bridge);
bool csg_mm_set_enabled(csg_mm_bridge_t *bridge, bool enabled);
bool csg_mm_update_config(csg_mm_bridge_t *bridge, const csg_mm_config_t *cfg);
bool csg_mm_swap_monitors(csg_mm_bridge_t *bridge);
bool csg_mm_resnap_windows(csg_mm_bridge_t *bridge);
bool csg_mm_report_activity(csg_mm_bridge_t *bridge, const char *conversation_id, uint64_t now_ms);
bool csg_mm_report_window_panes(csg_mm_bridge_t *bridge, const csg_mm_pane_t *panes, uint32_t count);
bool csg_mm_pin_conversation(csg_mm_bridge_t *bridge, const char *conversation_id, csg_mm_side_t side);
bool csg_mm_move_conversation(csg_mm_bridge_t *bridge, const char *conversation_id, csg_mm_side_t target_side);
bool csg_mm_rebalance_now(csg_mm_bridge_t *bridge);
void csg_mm_set_on_state_change(csg_mm_bridge_t *bridge, csg_mm_state_cb_t cb, void *user);
void csg_mm_set_on_apply_panes(csg_mm_bridge_t *bridge, csg_mm_apply_panes_cb_t cb, void *user);

const char *const *csg_mm_ipc_channels(size_t *out_count);
bool csg_mm_has_ipc_channel(const char *channel_name);

#endif /* CSG_MULTIMONITOR_H */
