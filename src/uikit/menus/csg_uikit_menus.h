#ifndef CSG_UIKIT_MENUS_H
#define CSG_UIKIT_MENUS_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_UIKIT_MENUS_ABI_VERSION 1u
#define CSG_MENU_Z_INDEX            2147482000

/* Event mask bits: low bits align with (1u << csg_dom_event_type_t) in csg_vdom.h */
#define CSG_MENU_EV_CLICK   ((uint8_t)(1u << CSG_EV_CLICK))   /* 0x02 */
#define CSG_MENU_EV_INPUT   ((uint8_t)(1u << CSG_EV_INPUT))   /* 0x04 */
#define CSG_MENU_EV_SUBMIT  ((uint8_t)(1u << CSG_EV_SUBMIT))  /* 0x08 */
#define CSG_MENU_EV_KEYDOWN ((uint8_t)(1u << CSG_EV_KEYDOWN)) /* 0x10 */
#define CSG_MENU_EV_HOVER   ((uint8_t)0x20u)                  /* pointerenter / highlighted */
#define CSG_MENU_EV_OPEN    ((uint8_t)0x40u)                  /* menu / submenu open state */

typedef enum csg_menu_item_kind {
	CSG_MENU_ITEM_ACTION    = 0, /* role="menuitem" */
	CSG_MENU_ITEM_HEADER    = 1, /* role="presentation" section header */
	CSG_MENU_ITEM_SEPARATOR = 2, /* role="separator" horizontal divider */
	CSG_MENU_ITEM_SEARCH    = 3, /* <input> filter inside menu/dialog */
	CSG_MENU_ITEM_RADIO     = 4, /* role="menuitemradio" */
	CSG_MENU_ITEM_CHECKBOX  = 5, /* role="menuitemcheckbox" toggle */
	CSG_MENU_ITEM_BUTTON    = 6  /* <button> utility control inside panel */
} csg_menu_item_kind_t;

typedef enum csg_menu_item_flags {
	CSG_MENU_FLAG_NONE         = 0x00u,
	CSG_MENU_FLAG_CHECKED      = 0x01u,
	CSG_MENU_FLAG_DISABLED     = 0x02u,
	CSG_MENU_FLAG_HAS_SUBMENU  = 0x04u,
	CSG_MENU_FLAG_ACCENT_BADGE = 0x08u,
	CSG_MENU_FLAG_INFO_ICON    = 0x10u,
	CSG_MENU_FLAG_DESTRUCTIVE  = 0x20u,
	CSG_MENU_FLAG_DANGER       = 0x20u, /* alias for CSG_MENU_FLAG_DESTRUCTIVE */
	CSG_MENU_FLAG_SUBMENU_OPEN = 0x40u,
	CSG_MENU_FLAG_HIGHLIGHTED  = 0x80u
} csg_menu_item_flags_t;

typedef enum csg_menu_anchor_side {
	CSG_MENU_SIDE_TOP    = 0,
	CSG_MENU_SIDE_BOTTOM = 1,
	CSG_MENU_SIDE_LEFT   = 2,
	CSG_MENU_SIDE_RIGHT  = 3,
	CSG_MENU_SIDE_CENTER = 4
} csg_menu_anchor_side_t;

typedef enum csg_menu_anchor_align {
	CSG_MENU_ALIGN_START  = 0,
	CSG_MENU_ALIGN_CENTER = 1,
	CSG_MENU_ALIGN_END    = 2
} csg_menu_anchor_align_t;

typedef struct csg_menu_item {
	const char *id;
	const char *label;
	const char *sublabel;
	const char *badge;
	const char *shortcut;
	const char *icon_id;
	const char *aria_label;
	const char *role;
	const char *submenu_id;
	uint16_t    node_id;
	uint16_t    event_id;
	uint8_t     kind;
	uint8_t     flags;
	uint8_t     event_mask;
	float       x;
	float       y;
	float       w;
	float       h;
} csg_menu_item_t;

typedef struct csg_menu_def {
	const char            *id;
	const char            *title;
	const char            *role;
	const char            *cls;
	const char            *anchor_dom_id;
	const char            *capture_source;
	uint16_t               root_node_id;
	uint16_t               trigger_event_id;
	float                  trigger_x;
	float                  trigger_y;
	float                  trigger_w;
	float                  trigger_h;
	float                  panel_x;
	float                  panel_y;
	float                  panel_w;
	float                  panel_h;
	int32_t                z_index;
	uint8_t                anchor_side;
	uint8_t                anchor_align;
	uint16_t               item_count;
	const csg_menu_item_t *items;
} csg_menu_def_t;

typedef struct csg_menu_metrics {
	float panel_border_px;    /* 1.0px (compiled_tailwind.css:14969 --glass-border) */
	float panel_padding_px;   /* 4.0px (p-1, captures/09_composer_plus_menu.json) */
	float panel_gap_px;       /* 1.0px (gap-px) */
	float panel_radius_px;    /* 12.0px (compiled_tailwind.css:15000 --nux-radius-md) */
	float overlay_inset_px;   /* 5.0px (compiled_tailwind.css:15109 --nux-overlay-inset) */
	float item_radius_px;     /* 7.0px (calc(12px - 5px), compiled_tailwind.css:15113) */
	float item_row_h_px;      /* 26.5625px single-line row (captures/09_composer_plus_menu.json) */
	float item_two_line_h_px; /* 46.5625px two-line row (captures/10_execution_mode_menu.json) */
	float item_pad_y_px;      /* 4.0px */
	float item_pad_r_px;      /* 8.0px */
	float item_pad_l_icon_px; /* 6.0px ([&:has(>svg:first-child)]:pl-1.5) */
	float item_gap_px;        /* 6.0px (gap-1.5) */
	float icon_btn_radius_px; /* 9999.0px (compiled_tailwind.css:15004 --nux-radius-pill, 74/74 computed_styles.json) */
} csg_menu_metrics_t;

typedef struct csg_menu_item_desc {
	const char *id;
	const char *label;
	const char *description;
	const char *badge;
	const char *shortcut;
	const char *icon_id;
	const char *aria_label;
	const char *role;
	const char *submenu_id;
	uint16_t    event_id;
	uint8_t     kind;
	uint8_t     has_submenu;
	uint8_t     danger;
	uint8_t     checked;
	uint8_t     disabled;
	uint8_t     accent_badge;
	uint8_t     info_icon;
} csg_menu_item_desc_t;

typedef struct csg_menu_submenu_desc {
	const char                 *id;
	const char                 *title;
	const char                 *parent_menu_id;
	const char                 *parent_item_id;
	float                       default_w;
	float                       default_h;
	uint8_t                     preferred_side; /* csg_menu_anchor_side_t */
	uint8_t                     scrollable;
	uint16_t                    item_count;
	const csg_menu_item_desc_t *items;
} csg_menu_submenu_desc_t;

typedef struct csg_menu_rect {
	float x;
	float y;
	float w;
	float h;
} csg_menu_rect_t;

typedef struct csg_menu_placement {
	float   x;
	float   y;
	float   max_w;
	float   max_h;
	uint8_t side;       /* resolved csg_menu_anchor_side_t */
	uint8_t align;      /* resolved csg_menu_anchor_align_t */
	uint8_t flipped_x;
	uint8_t flipped_y;
	uint8_t scrollable;
} csg_menu_placement_t;

typedef struct csg_uikit_menus_desc {
	uint32_t                   abi_version;
	float                      viewport_w;
	float                      viewport_h;
	const csg_uikit_surface_t *surface;
	uint16_t                   menu_count;
	const csg_menu_def_t      *menus;
	const csg_menu_metrics_t  *metrics;
} csg_uikit_menus_desc_t;

/* Shared VDOM surface descriptor consumed directly by csg_vdom_mount_surface() */
const csg_uikit_surface_t *csg_uikit_menus_surface(void);

/* Menu-specific registry descriptor and lookups (zero heap allocs, static const) */
const csg_uikit_menus_desc_t *csg_uikit_menus_descriptor(void);
const csg_menu_def_t         *csg_uikit_menu_find(const char *id);
const csg_menu_item_t        *csg_uikit_menu_item_find(const csg_menu_def_t *menu,
                                                       const char *item_id);
const csg_uikit_node_t       *csg_uikit_menus_node_find(uint16_t node_id);

/* Submenu descriptor table lookups (zero heap allocs, static const) */
uint16_t                        csg_uikit_menu_submenu_count(void);
const csg_menu_submenu_desc_t  *csg_uikit_menu_submenu_get(uint16_t index);
const csg_menu_submenu_desc_t  *csg_uikit_menu_submenu_find(const char *submenu_id);

/* Projects a csg_menu_item_t into explicit descriptor flags (zero alloc) */
csg_menu_item_desc_t csg_uikit_menu_item_to_desc(const csg_menu_item_t *item);

/* Collision-aware viewport flip/clamp helpers (zero heap allocs) */
csg_menu_placement_t csg_uikit_menu_place_root(csg_menu_rect_t trigger,
                                               float panel_w,
                                               float panel_h,
                                               float viewport_w,
                                               float viewport_h,
                                               uint8_t preferred_side,
                                               uint8_t preferred_align,
                                               float gap_px,
                                               float margin_px);

csg_menu_placement_t csg_uikit_menu_place_submenu(csg_menu_rect_t parent_panel,
                                                  csg_menu_rect_t trigger_row,
                                                  float sub_w,
                                                  float sub_h,
                                                  float viewport_w,
                                                  float viewport_h,
                                                  uint8_t preferred_side,
                                                  float gap_px,
                                                  float margin_px);

/* Safe diagonal pointer triangle check for hover-intent submenu navigation */
int csg_uikit_menu_point_in_triangle(float px, float py,
                                     float ax, float ay,
                                     float bx, float by,
                                     float cx, float cy);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MENUS_H */
