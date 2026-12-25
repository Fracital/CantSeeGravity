#include "csg_multimonitor.h"

#include <string.h>

static const char *const k_mm_ipc_channels[CSG_MM_IPC_CHANNELS] = {
    "agy-multimonitor:apply-panes",
    "agy-multimonitor:get-state",
    "agy-multimonitor:move",
    "agy-multimonitor:pin",
    "agy-multimonitor:rebalance",
    "agy-multimonitor:report-activity",
    "agy-multimonitor:report-panes",
    "agy-multimonitor:resnap",
    "agy-multimonitor:set-enabled",
    "agy-multimonitor:state",
    "agy-multimonitor:swap",
    "agy-multimonitor:update-config",
};

static void copy_id(char dst[CSG_MM_ID_LEN], const char *src) {
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= CSG_MM_ID_LEN) n = CSG_MM_ID_LEN - 1u;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

static void emit_state(csg_mm_bridge_t *bridge) {
    bridge->state.state_version++;
    if (bridge->on_state_change) {
        bridge->on_state_change(&bridge->state, bridge->on_state_user);
    }
}

static void emit_apply_panes(csg_mm_bridge_t *bridge) {
    bridge->state.apply_panes_version++;
    if (bridge->on_apply_panes) {
        bridge->on_apply_panes(bridge->state.panes, bridge->state.pane_count, bridge->on_apply_user);
    }
}

void csg_mm_init(csg_mm_bridge_t *bridge) {
    if (!bridge) return;
    memset(bridge, 0, sizeof(*bridge));
    bridge->state.enabled = false;
    bridge->state.swapped = false;
    bridge->state.config.auto_rebalance = true;
    bridge->state.config.snap_on_focus = true;
    bridge->state.config.max_panes_per_monitor = 4u;
    bridge->state.config.gap_px = 8u;
    bridge->state.state_version = 1u;
}

const csg_mm_state_t *csg_mm_get_state(const csg_mm_bridge_t *bridge) {
    if (!bridge) return NULL;
    return &bridge->state;
}

bool csg_mm_set_enabled(csg_mm_bridge_t *bridge, bool enabled) {
    if (!bridge) return false;
    bridge->state.enabled = enabled;
    emit_state(bridge);
    return true;
}

bool csg_mm_update_config(csg_mm_bridge_t *bridge, const csg_mm_config_t *cfg) {
    if (!bridge || !cfg) return false;
    bridge->state.config = *cfg;
    if (bridge->state.config.max_panes_per_monitor == 0u) {
        bridge->state.config.max_panes_per_monitor = 1u;
    }
    emit_state(bridge);
    return true;
}

bool csg_mm_swap_monitors(csg_mm_bridge_t *bridge) {
    if (!bridge) return false;
    bridge->state.swapped = !bridge->state.swapped;
    for (uint32_t i = 0; i < bridge->state.pane_count; ++i) {
        bridge->state.panes[i].side =
            (bridge->state.panes[i].side == CSG_MM_SIDE_PRIMARY)
                ? CSG_MM_SIDE_SECONDARY
                : CSG_MM_SIDE_PRIMARY;
    }
    emit_state(bridge);
    emit_apply_panes(bridge);
    return true;
}

bool csg_mm_resnap_windows(csg_mm_bridge_t *bridge) {
    if (!bridge) return false;
    bridge->state.resnap_count++;
    emit_state(bridge);
    emit_apply_panes(bridge);
    return true;
}

bool csg_mm_report_activity(csg_mm_bridge_t *bridge, const char *conversation_id, uint64_t now_ms) {
    if (!bridge || !conversation_id || !conversation_id[0]) return false;
    copy_id(bridge->state.last_active_conversation, conversation_id);
    bridge->state.last_activity_ms = now_ms;
    return true;
}

bool csg_mm_report_window_panes(csg_mm_bridge_t *bridge, const csg_mm_pane_t *panes, uint32_t count) {
    if (!bridge) return false;
    if (count > CSG_MM_MAX_PANES) count = CSG_MM_MAX_PANES;
    bridge->state.pane_count = count;
    if (panes && count > 0u) {
        memcpy(bridge->state.panes, panes, (size_t)count * sizeof(csg_mm_pane_t));
    }
    emit_state(bridge);
    return true;
}

bool csg_mm_pin_conversation(csg_mm_bridge_t *bridge, const char *conversation_id, csg_mm_side_t side) {
    if (!bridge || !conversation_id || !conversation_id[0]) return false;
    for (uint32_t i = 0; i < bridge->state.pin_count; ++i) {
        if (strcmp(bridge->state.pins[i].conversation_id, conversation_id) == 0) {
            bridge->state.pins[i].side = side;
            bridge->state.pins[i].active = true;
            emit_state(bridge);
            return true;
        }
    }
    if (bridge->state.pin_count >= CSG_MM_MAX_PINS) return false;
    csg_mm_pin_t *slot = &bridge->state.pins[bridge->state.pin_count++];
    copy_id(slot->conversation_id, conversation_id);
    slot->side = side;
    slot->active = true;
    emit_state(bridge);
    return true;
}

bool csg_mm_move_conversation(csg_mm_bridge_t *bridge, const char *conversation_id, csg_mm_side_t target_side) {
    if (!bridge || !conversation_id || !conversation_id[0]) return false;
    bool moved = false;
    for (uint32_t i = 0; i < bridge->state.pane_count; ++i) {
        if (strcmp(bridge->state.panes[i].conversation_id, conversation_id) == 0) {
            bridge->state.panes[i].side = target_side;
            moved = true;
        }
    }
    if (!moved && bridge->state.pane_count < CSG_MM_MAX_PANES) {
        csg_mm_pane_t *p = &bridge->state.panes[bridge->state.pane_count++];
        memset(p, 0, sizeof(*p));
        copy_id(p->conversation_id, conversation_id);
        p->side = target_side;
    }
    emit_state(bridge);
    emit_apply_panes(bridge);
    return true;
}

bool csg_mm_rebalance_now(csg_mm_bridge_t *bridge) {
    if (!bridge) return false;
    bridge->state.rebalance_count++;
    for (uint32_t i = 0; i < bridge->state.pane_count; ++i) {
        bool pinned = false;
        for (uint32_t j = 0; j < bridge->state.pin_count; ++j) {
            if (bridge->state.pins[j].active &&
                strcmp(bridge->state.pins[j].conversation_id, bridge->state.panes[i].conversation_id) == 0) {
                bridge->state.panes[i].side = bridge->state.pins[j].side;
                pinned = true;
                break;
            }
        }
        if (!pinned) {
            bridge->state.panes[i].side = (i % 2u == 0u) ? CSG_MM_SIDE_PRIMARY : CSG_MM_SIDE_SECONDARY;
        }
    }
    emit_state(bridge);
    emit_apply_panes(bridge);
    return true;
}

void csg_mm_set_on_state_change(csg_mm_bridge_t *bridge, csg_mm_state_cb_t cb, void *user) {
    if (!bridge) return;
    bridge->on_state_change = cb;
    bridge->on_state_user = user;
}

void csg_mm_set_on_apply_panes(csg_mm_bridge_t *bridge, csg_mm_apply_panes_cb_t cb, void *user) {
    if (!bridge) return;
    bridge->on_apply_panes = cb;
    bridge->on_apply_user = user;
}

const char *const *csg_mm_ipc_channels(size_t *out_count) {
    if (out_count) *out_count = CSG_MM_IPC_CHANNELS;
    return k_mm_ipc_channels;
}

bool csg_mm_has_ipc_channel(const char *channel_name) {
    if (!channel_name) return false;
    for (size_t i = 0; i < CSG_MM_IPC_CHANNELS; ++i) {
        if (strcmp(k_mm_ipc_channels[i], channel_name) == 0) return true;
    }
    return false;
}
