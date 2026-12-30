#ifndef CSG_TRAY_H
#define CSG_TRAY_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Cross-platform status tray state and snapshot module (pure ISO C11).
 *
 * Models Antigravity's tray menu actions, icon template paths, tooltip
 * formatting, and full UI snapshot capture/restore across hide/show cycles.
 *
 * Note on parity source:
 * In this workspace, parity/reverse/asar_manifest.json records dist/tray.js,
 * dist/computer/computerTray.js, dist/computer/desktopTrayController.js,
 * trayTemplate.png, and trayTemplate@2x.png, while the extracted
 * parity/reverse/asar/dist/ directory is absent. Tooltip strings match the
 * existing ported contract in web/ui/footer/FOOTER_INVENTORY.md and
 * src/uikit/footer/csg_uikit_footer.c.
 */

#define CSG_TRAY_ID_MAX          128u
#define CSG_TRAY_LABEL_MAX       64u
#define CSG_TRAY_TOOLTIP_MAX     160u
#define CSG_TRAY_MENU_MAX        8u

#define CSG_TRAY_APP_NAME        "Darkmatter"
#define CSG_TRAY_ICON_1X_PATH    "web/ui/brand/icons/trayTemplate.png"
#define CSG_TRAY_ICON_2X_PATH    "web/ui/brand/icons/trayTemplate@2x.png"
#define CSG_TRAY_NO_AGENTS_LABEL "No agents running"

typedef enum csg_tray_backend {
    CSG_TRAY_BACKEND_NONE                 = 0, /* Web / headless no-op */
    CSG_TRAY_BACKEND_LINUX_SNI            = 1, /* Linux StatusNotifierItem / X11 */
    CSG_TRAY_BACKEND_MACOS_NSSTATUSITEM   = 2, /* macOS NSStatusItem */
    CSG_TRAY_BACKEND_WINDOWS_SHELL_NOTIFY = 3  /* Windows Shell_NotifyIconW */
} csg_tray_backend_t;

typedef struct csg_tray_backend_spec {
    csg_tray_backend_t backend;
    const char        *name;
    const char        *api;
    const char        *icon_1x_path;
    const char        *icon_2x_path;
    bool               supports_template_icon;
    bool               supports_tooltip;
    bool               supports_click_toggle;
} csg_tray_backend_spec_t;

typedef enum csg_tray_action {
    CSG_TRAY_ACTION_NONE             = 0,
    CSG_TRAY_ACTION_TOGGLE_WINDOW    = 1, /* Hide/Show Darkmatter */
    CSG_TRAY_ACTION_NEW_CONVERSATION = 2, /* New Conversation */
    CSG_TRAY_ACTION_SETTINGS         = 3, /* Settings */
    CSG_TRAY_ACTION_QUIT             = 4  /* Quit */
} csg_tray_action_t;

typedef enum csg_tray_view {
    CSG_TRAY_VIEW_HOME        = 0,
    CSG_TRAY_VIEW_CHAT        = 1,
    CSG_TRAY_VIEW_SETTINGS    = 2,
    CSG_TRAY_VIEW_PLUGINS     = 3,
    CSG_TRAY_VIEW_MCP         = 4,
    CSG_TRAY_VIEW_AUTOMATIONS = 5
} csg_tray_view_t;

typedef struct csg_tray_menu_item {
    csg_tray_action_t action;
    char              label[CSG_TRAY_LABEL_MAX];
    bool              enabled;
    bool              is_separator;
} csg_tray_menu_item_t;

typedef struct csg_tray_snapshot {
    bool            visible;
    char            conversation_id[CSG_TRAY_ID_MAX];
    csg_tray_view_t view;
    char            settings_tab[CSG_TRAY_ID_MAX];
    char            open_menu_id[CSG_TRAY_ID_MAX];
    bool            sidebar_open;
    bool            aux_panel_open;
    char            aux_tab_id[CSG_TRAY_ID_MAX];
    double          scroll_chat_top;
    double          scroll_sidebar_top;
    double          scroll_aux_top;
    double          scroll_page_top;
    uint64_t        snapshot_seq;
} csg_tray_snapshot_t;

typedef bool (*csg_tray_capture_cb)(csg_tray_snapshot_t *out_snapshot, void *user_data);
typedef void (*csg_tray_restore_cb)(const csg_tray_snapshot_t *snapshot, void *user_data);
typedef void (*csg_tray_action_cb)(csg_tray_action_t action, void *user_data);

typedef struct csg_tray_state {
    csg_tray_backend_t  backend;
    bool                initialized;
    bool                visible;
    bool                has_snapshot;
    bool                quit_requested;
    uint32_t            running_agents;
    csg_tray_action_t   last_action;
    uint64_t            next_seq;
    char                tooltip[CSG_TRAY_TOOLTIP_MAX];
    csg_tray_snapshot_t saved_snapshot;
    csg_tray_capture_cb on_hide_capture;
    csg_tray_restore_cb on_restore;
    csg_tray_action_cb  on_action;
    void               *user_data;
} csg_tray_state_t;

csg_tray_backend_t csg_tray_default_backend(void);
const csg_tray_backend_spec_t *csg_tray_get_backend_spec(csg_tray_backend_t backend);

const char *csg_tray_view_name(csg_tray_view_t view);
csg_tray_view_t csg_tray_view_from_name(const char *name);

bool csg_tray_format_running_agents(uint32_t running_agents, char *out, size_t cap);
bool csg_tray_format_tooltip(uint32_t running_agents, char *out, size_t cap);

void csg_tray_snapshot_clear(csg_tray_snapshot_t *snap);

bool csg_tray_init(csg_tray_state_t *state, csg_tray_backend_t backend);
void csg_tray_set_callbacks(
    csg_tray_state_t *state,
    csg_tray_capture_cb on_hide_capture,
    csg_tray_restore_cb on_restore,
    csg_tray_action_cb on_action,
    void *user_data
);
bool csg_tray_set_running_agents(csg_tray_state_t *state, uint32_t count);

bool csg_tray_build_menu(
    const csg_tray_state_t *state,
    csg_tray_menu_item_t *out_items,
    size_t max_items,
    size_t *out_count
);

bool csg_tray_hide(csg_tray_state_t *state, const csg_tray_snapshot_t *snapshot);
bool csg_tray_restore(csg_tray_state_t *state, csg_tray_snapshot_t *out_snapshot);
bool csg_tray_toggle(
    csg_tray_state_t *state,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
);
bool csg_tray_on_click(
    csg_tray_state_t *state,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
);
bool csg_tray_trigger_action(
    csg_tray_state_t *state,
    csg_tray_action_t action,
    const csg_tray_snapshot_t *current_snapshot,
    csg_tray_snapshot_t *out_restored
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_TRAY_H */
