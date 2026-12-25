#ifndef CSG_IDE_H
#define CSG_IDE_H

#include "csg_arena.h"
#include "csg_platform.h"
#include "../render/csg_render.h"
#include "../snow/csg_snow.h"
#include "../ui/csg_theme.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * CantSeeGravity C11 IDE Core.
 * - Compiles cleanly to native x86_64/arm64 and wasm32.
 * - Single-process (CSG_MODE_SINGLE) or split local-UI / remote-server
 *   (CSG_MODE_CLIENT / CSG_MODE_SERVER) with zero socket assumptions here.
 * - Lazy arena DOM: panels and submenus allocate into the arena only when
 *   opened, and idle frames run zero timers and zero allocations.
 */

#define CSG_IDE_DEFAULT_ARENA_BYTES (2u * 1024u * 1024u)
#define CSG_IDE_IDLE_BUDGET_BYTES   (8u * 1024u * 1024u)
#define CSG_IDE_MAX_DOM_NODES       256

typedef enum csg_run_mode {
    CSG_MODE_SINGLE = 0,
    CSG_MODE_CLIENT = 1,
    CSG_MODE_SERVER = 2,
} csg_run_mode_t;

typedef enum csg_panel_id {
    CSG_PANEL_CHAT = 0,
    CSG_PANEL_AUTOMATIONS = 1,
    CSG_PANEL_PLUGINS = 2,
    CSG_PANEL_REVIEW = 3,
    CSG_PANEL_FILES = 4,
    CSG_PANEL_TERMINAL = 5,
    CSG_PANEL_BROWSER = 6,
    CSG_PANEL_SETTINGS = 7,
} csg_panel_id_t;

typedef struct csg_dom_node {
    uint16_t id;
    uint16_t parent_id;
    uint8_t visible;
    uint8_t dirty;
    const char *tag;
    const char *label;
    float x;
    float y;
    float w;
    float h;
} csg_dom_node_t;

typedef struct csg_ide {
    csg_run_mode_t mode;
    csg_arena_t arena;
    csg_mem_budget_t budget;
    csg_theme_id_t theme;
    csg_panel_id_t active_panel;
    bool sidebar_open;
    bool overview_open;
    bool window_focused;
    bool signed_in;
    char profile_name[64];
    char profile_tier[32];
    char active_workspace[128];
    char active_model[64];
    char execution_mode[32];
    float viewport_w;
    float viewport_h;
    csg_safe_area_t safe_area;
    csg_platform_ops_t platform;
    csg_storage_ops_t storage;
    csg_net_ops_t net;
    uint32_t dom_count;
    csg_dom_node_t *dom_nodes;
    csg_snow_state_t snow;
    csg_render_list_t render;
    uint64_t frame_count;
} csg_ide_t;

bool csg_ide_init(csg_ide_t *ide, csg_run_mode_t mode, float viewport_w, float viewport_h);
bool csg_ide_init_buffer(
    csg_ide_t *ide,
    csg_run_mode_t mode,
    void *arena_buf,
    size_t arena_cap,
    float viewport_w,
    float viewport_h
);
void csg_ide_destroy(csg_ide_t *ide);
void csg_ide_resize(csg_ide_t *ide, float viewport_w, float viewport_h);
void csg_ide_set_focus(csg_ide_t *ide, bool focused);
void csg_ide_set_theme(csg_ide_t *ide, csg_theme_id_t theme);
void csg_ide_select_panel(csg_ide_t *ide, csg_panel_id_t panel);
void csg_ide_bind_platform(
    csg_ide_t *ide,
    csg_platform_ops_t platform,
    csg_storage_ops_t storage,
    csg_net_ops_t net
);
bool csg_ide_on_input(csg_ide_t *ide, const csg_input_event_t *ev);

/*
 * Event-driven step: returns true if a frame was emitted into ide->render.
 * When unfocused/idle and nothing is dirty, returns false with 0 draw calls
 * and 0 allocations.
 */
bool csg_ide_tick(csg_ide_t *ide, float dt_sec);

#endif /* CSG_IDE_H */
