#ifndef CSG_UIKIT_TABSTRIP_PORT_H
#define CSG_UIKIT_TABSTRIP_PORT_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Drop-in C11 1:1 port of the Antigravity top browser tab strip, its captured
 * CSS geometry, verbatim SVG glyphs, and hard-right window management controls.
 *
 * Grounded verbatim in:
 *   - parity/css/stylesheets/live.css:L4642-5725 (#agy-browser-tabstrip, .agy-tab*)
 *   - parity/dom/geometry.json (viewport 1829x983, header y=36..76)
 *   - parity/reverse/bundles/main.js:L4002 (AddIcon), L4033 (ChevronLeft/Right),
 *     L4036-4037 (CloseIcon), L4154 (ProgressActivityIcon), L19240-19245 (WindowControls)
 *   - parity/reverse/asar/dist/customWindowControls.js:L22-26
 *
 * Strict C11, zero heap allocations, zero idle timers.
 */

#define CSG_TABSTRIP_VIEWPORT_W          1829.0f
#define CSG_TABSTRIP_VIEWPORT_H          983.0f
#define CSG_TABSTRIP_BAR_X               0.0f
#define CSG_TABSTRIP_BAR_Y               0.0f
#define CSG_TABSTRIP_BAR_W               1829.0f
#define CSG_TABSTRIP_BAR_H               36.0f
#define CSG_TABSTRIP_PAD_Y               5.0f
#define CSG_TABSTRIP_PAD_X               10.0f
#define CSG_TABSTRIP_BAR_GAP             8.0f

#define CSG_TABSTRIP_TAB_H               24.0f
#define CSG_TABSTRIP_TAB_MAX_W           132.0f
#define CSG_TABSTRIP_TAB_GAP             2.0f
#define CSG_TABSTRIP_TAB_PAD_LEFT        8.0f
#define CSG_TABSTRIP_TAB_PAD_RIGHT       22.0f
#define CSG_TABSTRIP_TAB_RADIUS          6.0f
#define CSG_TABSTRIP_TAB_CLOSE_W         16.0f
#define CSG_TABSTRIP_TAB_CLOSE_H         16.0f
#define CSG_TABSTRIP_TAB_CLOSE_RIGHT     3.0f
#define CSG_TABSTRIP_ACTIVITY_DOT_D      6.0f

#define CSG_TABSTRIP_NEW_BTN_W           26.0f
#define CSG_TABSTRIP_NEW_BTN_H           26.0f
#define CSG_TABSTRIP_NEW_BTN_RADIUS      13.0f

#define CSG_TABSTRIP_WINBTN_W            28.0f
#define CSG_TABSTRIP_WINBTN_H            24.0f
#define CSG_TABSTRIP_WINBTN_GAP          2.0f
#define CSG_TABSTRIP_WINBTN_RADIUS       6.0f
#define CSG_TABSTRIP_WINCTRL_PAD_LEFT    6.0f
#define CSG_TABSTRIP_WINCTRL_MARGIN_LEFT 6.0f
#define CSG_TABSTRIP_WINCTRL_W           95.0f
#define CSG_TABSTRIP_WINCTRL_X           1724.0f
#define CSG_TABSTRIP_WINCTRL_Y           6.0f

#define CSG_TABSTRIP_HEADER_ROW_Y        36.0f
#define CSG_TABSTRIP_HEADER_ROW_H        40.0f
#define CSG_TABSTRIP_MAX_TABS            24u

enum {
	CSG_TS_NODE_BAR                = 1,
	CSG_TS_NODE_VIEWPORT           = 2,
	CSG_TS_NODE_SCROLL_LEFT        = 3,
	CSG_TS_NODE_TABS_TRACK         = 4,
	CSG_TS_NODE_SCROLL_RIGHT       = 5,
	CSG_TS_NODE_NEW_BTN            = 6,
	CSG_TS_NODE_ACTIONS            = 7,
	CSG_TS_NODE_WINCONTROLS        = 8,
	CSG_TS_NODE_WIN_MINIMIZE       = 9,
	CSG_TS_NODE_WIN_MAXIMIZE       = 10,
	CSG_TS_NODE_WIN_CLOSE          = 11,
	CSG_TS_NODE_TAB_BASE           = 20, /* 20..43 */
	CSG_TS_NODE_TAB_CLOSE_BASE     = 50  /* 50..73 */
};

/* Surface ID from src/web/csg_uikit.h:67 (CSG_SURF_ID_TABSTRIP_PORT = 10, events 2100..2199) */
#define CSG_TABSTRIP_SURFACE_ID          CSG_SURF_ID_TABSTRIP_PORT

enum {
	CSG_TS_EV_SELECT_TAB           = 2100,
	CSG_TS_EV_CLOSE_TAB            = 2101,
	CSG_TS_EV_NEW_TAB              = 2102,
	CSG_TS_EV_SCROLL_LEFT          = 2103,
	CSG_TS_EV_SCROLL_RIGHT         = 2104,
	CSG_TS_EV_WIN_MINIMIZE         = 2105,
	CSG_TS_EV_WIN_MAXIMIZE         = 2106,
	CSG_TS_EV_WIN_CLOSE            = 2107
};

#define CSG_TS_EVMASK_CLICK (1u << CSG_EV_CLICK)

typedef struct csg_tabstrip_glyph {
	const char *id;
	const char *view_box;
	const char *svg_inner;
	uint8_t     width_px;
	uint8_t     height_px;
	uint8_t     is_stroke;
	const char *source_ref;
} csg_tabstrip_glyph_t;

typedef struct csg_tabstrip_rect {
	const char *element;
	float       x;
	float       y;
	float       w;
	float       h;
	const char *source_ref;
} csg_tabstrip_rect_t;

typedef struct csg_tabstrip_tab {
	char    id[32];
	char    title[48];
	char    age[12];
	uint8_t active;
	uint8_t has_activity_dot;
	uint8_t working;
	uint8_t unread;
	uint8_t pinned;
	float   x;
	float   w;
} csg_tabstrip_tab_t;

typedef struct csg_tabstrip_port_state {
	csg_tabstrip_tab_t tabs[CSG_TABSTRIP_MAX_TABS];
	uint8_t            tab_count;
	uint8_t            active_index;
	uint8_t            maximized;
	uint8_t            minimized;
	uint8_t            close_requested;
	uint16_t           next_tab_seq;
} csg_tabstrip_port_state_t;

const csg_uikit_surface_t       *csg_uikit_tabstrip_port_surface(void);
bool                             csg_uikit_tabstrip_port_register(void);
const csg_uikit_node_t          *csg_uikit_tabstrip_port_find_node(uint16_t id);
const char                      *csg_uikit_tabstrip_port_find_token(const char *css_var);
const csg_uikit_event_binding_t *csg_uikit_tabstrip_port_find_event(uint16_t event_id);

const csg_tabstrip_glyph_t      *csg_uikit_tabstrip_port_glyphs(size_t *out_count);
const csg_tabstrip_glyph_t      *csg_uikit_tabstrip_port_find_glyph(const char *id);
const csg_tabstrip_rect_t       *csg_uikit_tabstrip_port_rects(size_t *out_count);

/* Zero-alloc runtime controller for the drop-in tabstrip port */
void    csg_tabstrip_port_init(csg_tabstrip_port_state_t *st);
bool    csg_tabstrip_port_select(csg_tabstrip_port_state_t *st, uint8_t index);
bool    csg_tabstrip_port_close_tab(csg_tabstrip_port_state_t *st, uint8_t index);
int     csg_tabstrip_port_new_tab(csg_tabstrip_port_state_t *st, const char *title, const char *age);
void    csg_tabstrip_port_win_minimize(csg_tabstrip_port_state_t *st);
void    csg_tabstrip_port_win_toggle_maximize(csg_tabstrip_port_state_t *st);
void    csg_tabstrip_port_win_close(csg_tabstrip_port_state_t *st);
void    csg_tabstrip_port_layout_rects(csg_tabstrip_port_state_t *st);
void    csg_tabstrip_port_render_vdom(const csg_tabstrip_port_state_t *st, csg_vdom_t *v);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_TABSTRIP_PORT_H */
