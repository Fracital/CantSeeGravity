#include "uikit/hotbox/csg_uikit_hotbox.h"
#include "web/csg_vdom.h"

#include <string.h>

/* Event mask bit positions matching csg_dom_event_type_t in src/web/csg_vdom.h */
#define HB_EV_CLICK  (1u << (uint8_t)CSG_EV_CLICK)
#define HB_EV_INPUT  (1u << (uint8_t)CSG_EV_INPUT)
#define HB_EV_SUBMIT (1u << (uint8_t)CSG_EV_SUBMIT)

static const char *const k_hb_svg_logo =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"brand-icon\" aria-hidden=\"true\">"
	"<defs>"
	"<linearGradient id=\"hb-jb-cone\" x1=\"5\" y1=\"19\" x2=\"18\" y2=\"6\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#e5dac6\"/><stop offset=\"100%\" stop-color=\"#fbf7ee\"/></linearGradient>"
	"<linearGradient id=\"hb-jb-filter\" x1=\"3\" y1=\"21\" x2=\"7.5\" y2=\"16.5\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#b88146\"/><stop offset=\"100%\" stop-color=\"#dfb178\"/></linearGradient>"
	"<radialGradient id=\"hb-jb-ember\" cx=\"50%\" cy=\"50%\" r=\"55%\"><stop offset=\"0%\" stop-color=\"#fff4b8\"/><stop offset=\"50%\" stop-color=\"#ff8a24\"/><stop offset=\"100%\" stop-color=\"#e0311d\"/></radialGradient>"
	"</defs>"
	"<path d=\"M18.4 5.2 C18.1 3.7, 19.6 3.1, 19.2 1.7\" stroke=\"#9ca3af\" stroke-width=\"1.25\" stroke-linecap=\"round\" opacity=\"0.7\"/>"
	"<path d=\"M20.6 6.4 C21.4 5.2, 20.5 4.2, 21.3 3.1\" stroke=\"#9ca3af\" stroke-width=\"1.05\" stroke-linecap=\"round\" opacity=\"0.5\"/>"
	"<path d=\"M6.2 15.6 L15.9 5.5 L18.7 8.3 L8.6 18.0 Z\" fill=\"url(#hb-jb-cone)\" stroke=\"#a3947c\" stroke-width=\"0.9\" stroke-linejoin=\"round\"/>"
	"<path d=\"M9.6 12.1 L12.2 14.5 M12.8 8.8 L15.5 11.3\" stroke=\"#cbbda5\" stroke-width=\"0.7\" stroke-linecap=\"round\"/>"
	"<path d=\"M3.2 18.7 L6.2 15.6 L8.6 18.0 L5.5 21.0 C4.9 21.5, 4.0 21.4, 3.5 20.8 C2.9 20.2, 2.8 19.3, 3.2 18.7 Z\" fill=\"url(#hb-jb-filter)\" stroke=\"#8c5e2d\" stroke-width=\"0.9\" stroke-linejoin=\"round\"/>"
	"<path d=\"M15.6 5.8 L18.4 8.6 L19.4 7.6 L16.6 4.8 Z\" fill=\"#52525b\"/>"
	"<path d=\"M16.6 4.8 L19.4 7.6 C20.3 6.8, 20.2 5.4, 19.3 4.6 C18.5 3.8, 17.3 3.9, 16.6 4.8 Z\" fill=\"url(#hb-jb-ember)\"/>"
	"<circle cx=\"18.3\" cy=\"5.8\" r=\"0.9\" fill=\"#fff7cc\" opacity=\"0.95\"/>"
	"</svg>";

static const char *const k_hb_svg_refresh =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M13.5 8a5.5 5.5 0 1 1-1.4-3.65M13.5 2.5v2.75h-2.75\"/></svg>";

static const char *const k_hb_svg_pass =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M2.5 8h10M9.5 4.5L13 8l-3.5 3.5\"/></svg>";

static const char *const k_hb_svg_hold =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<circle cx=\"8\" cy=\"8\" r=\"5.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\"/>"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" d=\"M8 5v3.2l2 1.2\"/></svg>";

static const char *const k_hb_svg_puff =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M8.5 2.5C6.5 4.8 6 6.5 6 8.2a3.2 3.2 0 0 0 6.4 0c0-1.6-.9-3-1.8-4-.2 1-.8 1.5-1.4 1.6.2-1.1.1-2.2-.7-3.3z\"/></svg>";

static const char *const k_hb_svg_ash =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M3 12.5h10M4.5 10h7M8 3v4.5M5.8 5.5L8 7.8l2.2-2.3\"/></svg>";

static const char *const k_hb_svg_next_round =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M3 4.5l4.5 3.5L3 11.5zM9 4.5l4.5 3.5L9 11.5z\"/></svg>";

static const char *const k_hb_svg_add_seat =
	"<svg class=\"ico\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\" aria-hidden=\"true\">"
	"<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" d=\"M8 3.5v9M3.5 8h9\"/></svg>";

static const char *const k_hb_svg_close_seat =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"12\" height=\"12\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z\"></path></svg>";

static const csg_hotbox_seat_desc_t k_default_seats[CSG_HOTBOX_DEFAULT_SEAT_COUNT] = {
	{ "diogenes",  "Homeless Street Cynic",              "D" },
	{ "schizo",    "Pattern-Seer / Conspiracy Architect","Z" },
	{ "socrates",  "Philosopher / Gadfly",               "S" },
	{ "nietzsche", "Iconoclast / Will-to-Power Thinker", "N" },
	{ "epictetus", "Stoic Pragmatist",                   "E" },
	{ "dre",       "Note-Taker & Swarm Dispatcher",      "R" }
};

/*
 * Static 125-node UIKit descriptor (strictly under CSG_VDOM_MAX_NODES=128).
 */
static const csg_uikit_node_t k_hotbox_nodes[] = {
	{ CSG_HB_NODE_ROOT,              0u,                         "div",      "csg-hotbox-root",         "csg-hotbox-root",                 NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_APP,               CSG_HB_NODE_ROOT,           "div",      NULL,                      "hb-app",                          NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_HEADER,            CSG_HB_NODE_APP,            "header",   NULL,                      "hb-header",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_HEADER_TOP,        CSG_HB_NODE_HEADER,         "div",      NULL,                      "hb-header-top",                   NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BRAND,             CSG_HB_NODE_HEADER_TOP,     "div",      NULL,                      "brand",                           NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BRAND_ICON_WRAP,   CSG_HB_NODE_BRAND,          "div",      NULL,                      "brand-icon-wrap",                 NULL,                       0.0f, 0.0f, 30.0f, 30.0f, 0u,                     0u },
	{ CSG_HB_NODE_BRAND_TEXT,        CSG_HB_NODE_BRAND,          "div",      NULL,                      "brand-text",                      NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BRAND_TITLE_ROW,   CSG_HB_NODE_BRAND_TEXT,     "div",      NULL,                      "brand-title-row",                 NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BOOK_TITLE,        CSG_HB_NODE_BRAND_TITLE_ROW,"h1",       NULL,                      "book-title",                      "Hotbox",                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BOOK_SUBTITLE,     CSG_HB_NODE_BRAND_TITLE_ROW,"span",     NULL,                      "book-subtitle",                   "John Book",                0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_HEADER_PILLS,      CSG_HB_NODE_BRAND_TEXT,     "div",      NULL,                      "header-pills",                    NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_PILL_ACTIVITY,     CSG_HB_NODE_HEADER_PILLS,   "span",     NULL,                      "hdr-pill hdr-pill-activity is-idle", NULL,                    0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_ACTIVITY_DOT,      CSG_HB_NODE_PILL_ACTIVITY,  "span",     NULL,                      "activity-dot",                    NULL,                       0.0f, 0.0f, 6.0f, 6.0f, 0u,                       0u },
	{ CSG_HB_NODE_ACTIVITY_LABEL,    CSG_HB_NODE_PILL_ACTIVITY,  "span",     NULL,                      NULL,                              "Idle",                     0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_ACTIVITY_WORKERS,  CSG_HB_NODE_PILL_ACTIVITY,  "span",     NULL,                      "activity-workers hb-hidden",      NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_PILL_STATUS,       CSG_HB_NODE_HEADER_PILLS,   "span",     NULL,                      "hdr-pill hdr-pill-status",        "Grinding",                 0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_PILL_MODE,         CSG_HB_NODE_HEADER_PILLS,   "span",     NULL,                      "hdr-pill hdr-pill-mode",          "Hotbox",                   0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_PILL_ROUND,        CSG_HB_NODE_HEADER_PILLS,   "span",     NULL,                      "hdr-pill hdr-pill-round",         "R1",                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_HEADER_ACTIONS,    CSG_HB_NODE_HEADER_TOP,     "div",      NULL,                      "header-actions",                  NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BTN_REFRESH,       CSG_HB_NODE_HEADER_ACTIONS, "button",   NULL,                      "hb-btn btn-icon",                 NULL,                       0.0f, 0.0f, 0.0f, 28.0f, CSG_HB_EV_REFRESH,       HB_EV_CLICK },
	{ CSG_HB_NODE_BTN_REFRESH_LABEL, CSG_HB_NODE_BTN_REFRESH,    "span",     NULL,                      NULL,                              "Refresh",                  0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },

	{ CSG_HB_NODE_BLUNT_BANNER,      CSG_HB_NODE_HEADER,         "div",      NULL,                      "blunt-banner",                    NULL,                       0.0f, 0.0f, 0.0f, 36.0f, 0u,                      0u },
	{ CSG_HB_NODE_BLUNT_TAG,         CSG_HB_NODE_BLUNT_BANNER,   "span",     NULL,                      "blunt-tag",                       "IN THE BLUNT",             0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BLUNT_DISPLAY,     CSG_HB_NODE_BLUNT_BANNER,   "button",   NULL,                      "blunt-display",                   NULL,                       0.0f, 0.0f, 0.0f, 0.0f, CSG_HB_EV_BLUNT_EDIT,     HB_EV_CLICK },
	{ CSG_HB_NODE_BLUNT_TEXT,        CSG_HB_NODE_BLUNT_DISPLAY,  "span",     NULL,                      "blunt-text",                      "No active rotation yet",   0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BLUNT_EDIT_HINT,   CSG_HB_NODE_BLUNT_DISPLAY,  "span",     NULL,                      "blunt-edit-hint",                 "Edit",                     0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BLUNT_FORM,        CSG_HB_NODE_BLUNT_BANNER,   "form",     NULL,                      "blunt-form hb-hidden",            NULL,                       0.0f, 0.0f, 0.0f, 0.0f, CSG_HB_EV_BLUNT_SAVE,     HB_EV_SUBMIT },
	{ CSG_HB_NODE_BLUNT_INPUT,       CSG_HB_NODE_BLUNT_FORM,     "input",    NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 28.0f, CSG_HB_EV_BLUNT_INPUT,   HB_EV_INPUT },
	{ CSG_HB_NODE_BLUNT_SAVE_BTN,    CSG_HB_NODE_BLUNT_FORM,     "button",   NULL,                      "hb-btn btn-ember sm",             "Save",                     0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_BLUNT_SAVE,    HB_EV_CLICK },
	{ CSG_HB_NODE_BLUNT_CANCEL_BTN,  CSG_HB_NODE_BLUNT_FORM,     "button",   NULL,                      "hb-btn sm",                       "Cancel",                   0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_BLUNT_CANCEL,  HB_EV_CLICK },

	{ CSG_HB_NODE_TABS,              CSG_HB_NODE_HEADER,         "nav",      NULL,                      "hb-tabs",                         NULL,                       0.0f, 0.0f, 0.0f, 34.0f, 0u,                      0u },
	{ CSG_HB_NODE_TAB_OVERVIEW,      CSG_HB_NODE_TABS,           "button",   NULL,                      "hb-tab active",                   "Overview",                 0.0f, 0.0f, 0.0f, 34.0f, CSG_HB_EV_TAB_OVERVIEW,  HB_EV_CLICK },
	{ CSG_HB_NODE_TAB_BOARD,         CSG_HB_NODE_TABS,           "button",   NULL,                      "hb-tab",                          "Board",                    0.0f, 0.0f, 0.0f, 34.0f, CSG_HB_EV_TAB_BOARD,     HB_EV_CLICK },
	{ CSG_HB_NODE_TAB_COUNT_BOARD,   CSG_HB_NODE_TAB_BOARD,      "span",     NULL,                      "tab-count",                       "0",                        0.0f, 0.0f, 18.0f, 18.0f, 0u,                     0u },
	{ CSG_HB_NODE_TAB_NOTES,         CSG_HB_NODE_TABS,           "button",   NULL,                      "hb-tab",                          "Notes",                    0.0f, 0.0f, 0.0f, 34.0f, CSG_HB_EV_TAB_NOTES,     HB_EV_CLICK },
	{ CSG_HB_NODE_TAB_COUNT_NOTES,   CSG_HB_NODE_TAB_NOTES,      "span",     NULL,                      "tab-count",                       "0",                        0.0f, 0.0f, 18.0f, 18.0f, 0u,                     0u },

	{ CSG_HB_NODE_TOAST,             CSG_HB_NODE_APP,            "div",      NULL,                      "hb-toast hb-hidden",              NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_MAIN,              CSG_HB_NODE_APP,            "main",     NULL,                      "hb-main",                         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },

	/* Overview tab */
	{ CSG_HB_NODE_PANEL_OVERVIEW,    CSG_HB_NODE_MAIN,           "section",  NULL,                      "tab-body active",                 NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_OVERVIEW_STACK,    CSG_HB_NODE_PANEL_OVERVIEW, "div",      NULL,                      "overview-stack",                  NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_CARD,        CSG_HB_NODE_OVERVIEW_STACK, "section",  NULL,                      "hb-card graph-card",              NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_HEAD,        CSG_HB_NODE_GRAPH_CARD,     "div",      NULL,                      "card-head",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_TITLE_GRP,   CSG_HB_NODE_GRAPH_HEAD,     "div",      NULL,                      "card-title-group",                NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_TITLE,       CSG_HB_NODE_GRAPH_TITLE_GRP,"h2",       NULL,                      "card-title",                      "Rotation Graph",           0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_ROUND_BADGE, CSG_HB_NODE_GRAPH_TITLE_GRP,"span",     NULL,                      "callout-pill",                    "Round 1: diogenes holding",0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_HINT,        CSG_HB_NODE_GRAPH_HEAD,     "span",     NULL,                      "hint",                            "Click seat to pass",       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_GRAPH_STAGE,       CSG_HB_NODE_GRAPH_CARD,     "div",      NULL,                      "graph-stage",                     NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SMOKE_CANVAS,      CSG_HB_NODE_GRAPH_STAGE,    "canvas",   NULL,                      "hb-smoke-canvas",                 NULL,                       0.0f, 0.0f, 420.0f, 278.0f, 0u,                   0u },
	{ CSG_HB_NODE_GRAPH_WRAP,        CSG_HB_NODE_GRAPH_STAGE,    "div",      NULL,                      "graph-wrap",                      NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QUICK_GRID,        CSG_HB_NODE_GRAPH_CARD,     "div",      NULL,                      "quick-grid",                      NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_PASS,         CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn qbtn-primary",               NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_PASS,   HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_PASS_LBL,     CSG_HB_NODE_QBTN_PASS,      "span",     NULL,                      NULL,                              "Pass Blunt (Cycle)",       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_HOLD,         CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn",                            NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_HOLD,   HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_HOLD_LBL,     CSG_HB_NODE_QBTN_HOLD,      "span",     NULL,                      NULL,                              "Hold Context",             0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_PUFF,         CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn",                            NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_PUFF,   HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_PUFF_LBL,     CSG_HB_NODE_QBTN_PUFF,      "span",     NULL,                      NULL,                              "Take Puff",                0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_PUFF_BADGE,   CSG_HB_NODE_QBTN_PUFF,      "span",     NULL,                      "qbtn-badge hb-hidden",            NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_ASH,          CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn",                            NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_ASH,    HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_ASH_LBL,      CSG_HB_NODE_QBTN_ASH,       "span",     NULL,                      NULL,                              "Ash Context",              0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_NEXT_ROUND,   CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn",                            NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_NEXT_ROUND, HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_NEXT_LBL,     CSG_HB_NODE_QBTN_NEXT_ROUND,"span",     NULL,                      NULL,                              "Next Round",               0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_QBTN_ADD_SEAT,     CSG_HB_NODE_QUICK_GRID,     "button",   NULL,                      "qbtn",                            NULL,                       0.0f, 0.0f, 0.0f, 32.0f, CSG_HB_EV_ACTION_TOGGLE_ADD, HB_EV_CLICK },
	{ CSG_HB_NODE_QBTN_ADD_LBL,      CSG_HB_NODE_QBTN_ADD_SEAT,  "span",     NULL,                      NULL,                              "Add Seat",                 0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_ADD_SEAT_FORM,     CSG_HB_NODE_GRAPH_CARD,     "form",     NULL,                      "add-seat-form hb-hidden",         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, CSG_HB_EV_ADD_SEAT_SUBMIT, HB_EV_SUBMIT },
	{ CSG_HB_NODE_SEAT_NAME_INPUT,   CSG_HB_NODE_ADD_SEAT_FORM,  "input",    NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 30.0f, 0u,                      0u },
	{ CSG_HB_NODE_SEAT_ROLE_INPUT,   CSG_HB_NODE_ADD_SEAT_FORM,  "input",    NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 30.0f, 0u,                      0u },
	{ CSG_HB_NODE_SEAT_ICON_INPUT,   CSG_HB_NODE_ADD_SEAT_FORM,  "input",    NULL,                      "icon-input",                      NULL,                       0.0f, 0.0f, 48.0f, 30.0f, 0u,                     0u },
	{ CSG_HB_NODE_ADD_SEAT_SUBMIT,   CSG_HB_NODE_ADD_SEAT_FORM,  "button",   NULL,                      "hb-btn btn-ember sm",             "Add",                      0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_ADD_SEAT_SUBMIT, HB_EV_CLICK },
	{ CSG_HB_NODE_ADD_SEAT_CANCEL,   CSG_HB_NODE_ADD_SEAT_FORM,  "button",   NULL,                      "hb-btn sm",                       "Cancel",                   0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_ADD_SEAT_CANCEL, HB_EV_CLICK },

	{ CSG_HB_NODE_TELE_CARD,         CSG_HB_NODE_OVERVIEW_STACK, "section",  NULL,                      "hb-card telemetry-card",          NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TELE_HEAD,         CSG_HB_NODE_TELE_CARD,      "div",      NULL,                      "card-head",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TELE_TITLE,        CSG_HB_NODE_TELE_HEAD,      "h2",       NULL,                      "card-title",                      "Smoke Telemetry",          0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TELE_TAG,          CSG_HB_NODE_TELE_HEAD,      "span",     NULL,                      "hint tabular",                    "Live metrics",             0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TELE_LIST,         CSG_HB_NODE_TELE_CARD,      "div",      NULL,                      "telemetry-list",                  NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },

	{ CSG_HB_NODE_MEMBERS_CARD,      CSG_HB_NODE_OVERVIEW_STACK, "section",  NULL,                      "hb-card members-card",            NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_MEMBERS_HEAD,      CSG_HB_NODE_MEMBERS_CARD,   "div",      NULL,                      "card-head",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_MEMBERS_TITLE,     CSG_HB_NODE_MEMBERS_HEAD,   "h2",       NULL,                      "card-title",                      "Members & Rotation",       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SEATS_COUNT,       CSG_HB_NODE_MEMBERS_HEAD,   "span",     NULL,                      "hb-badge tabular",                "6",                        0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SEATS_LIST,        CSG_HB_NODE_MEMBERS_CARD,   "div",      NULL,                      "seats-list",                      NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },

	{ CSG_HB_NODE_TARGET_FOOTER,     CSG_HB_NODE_OVERVIEW_STACK, "footer",   NULL,                      "hb-card target-footer",           NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TARGET_TOP,        CSG_HB_NODE_TARGET_FOOTER,  "div",      NULL,                      "target-footer-top",               NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TARGET_INFO,       CSG_HB_NODE_TARGET_TOP,     "div",      NULL,                      "target-footer-info",              NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TARGET_KICKER,     CSG_HB_NODE_TARGET_INFO,    "span",     NULL,                      "target-kicker",                   "TARGET BAR",               0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TARGET_LABEL,      CSG_HB_NODE_TARGET_INFO,    "span",     NULL,                      "target-label",                    "Target Bar",               0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_TARGET_PILLS,      CSG_HB_NODE_TARGET_TOP,     "div",      NULL,                      "bar-pills",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BAR_SHAME,         CSG_HB_NODE_TARGET_PILLS,   "button",   NULL,                      "bar-pill",                        "Shame",                    0.0f, 0.0f, 0.0f, 24.0f, CSG_HB_EV_BAR_SHAME,     HB_EV_CLICK },
	{ CSG_HB_NODE_BAR_GRINDING,      CSG_HB_NODE_TARGET_PILLS,   "button",   NULL,                      "bar-pill active",                 "Grinding",                 0.0f, 0.0f, 0.0f, 24.0f, CSG_HB_EV_BAR_GRINDING,  HB_EV_CLICK },
	{ CSG_HB_NODE_BAR_PROUD,         CSG_HB_NODE_TARGET_PILLS,   "button",   NULL,                      "bar-pill",                        "Proud",                    0.0f, 0.0f, 0.0f, 24.0f, CSG_HB_EV_BAR_PROUD,     HB_EV_CLICK },
	{ CSG_HB_NODE_TARGET_BODY,       CSG_HB_NODE_TARGET_FOOTER,  "div",      NULL,                      "target-bar-body",                 NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SESH_STRIP,        CSG_HB_NODE_TARGET_FOOTER,  "div",      NULL,                      "sesh-strip tabular",              NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },

	/* Board tab */
	{ CSG_HB_NODE_PANEL_BOARD,       CSG_HB_NODE_MAIN,           "section",  NULL,                      "tab-body",                        NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_BOARD_TOOLBAR,     CSG_HB_NODE_PANEL_BOARD,    "div",      NULL,                      "board-toolbar",                   NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_FILTER_PILLS,      CSG_HB_NODE_BOARD_TOOLBAR,  "div",      NULL,                      "filter-pills",                    NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_FILTER_ALL,        CSG_HB_NODE_FILTER_PILLS,   "button",   NULL,                      "filter-pill active",              "All",                      0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_FILTER_ALL,    HB_EV_CLICK },
	{ CSG_HB_NODE_FILTER_JOAJ,       CSG_HB_NODE_FILTER_PILLS,   "button",   NULL,                      "filter-pill",                     "John of all Johns",        0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_FILTER_JOAJ,   HB_EV_CLICK },
	{ CSG_HB_NODE_FILTER_JOHN,       CSG_HB_NODE_FILTER_PILLS,   "button",   NULL,                      "filter-pill",                     "Johns",                    0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_FILTER_JOHN,   HB_EV_CLICK },
	{ CSG_HB_NODE_FILTER_IDEA,       CSG_HB_NODE_FILTER_PILLS,   "button",   NULL,                      "filter-pill",                     "Ideas",                    0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_FILTER_IDEA,   HB_EV_CLICK },
	{ CSG_HB_NODE_FILTER_DISPATCH,   CSG_HB_NODE_FILTER_PILLS,   "button",   NULL,                      "filter-pill",                     "Dispatches",               0.0f, 0.0f, 0.0f, 26.0f, CSG_HB_EV_FILTER_DISPATCH, HB_EV_CLICK },
	{ CSG_HB_NODE_FEED,              CSG_HB_NODE_PANEL_BOARD,    "div",      NULL,                      "hb-feed",                         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_COMPOSER,          CSG_HB_NODE_PANEL_BOARD,    "form",     NULL,                      "hb-composer",                     NULL,                       0.0f, 0.0f, 0.0f, 0.0f, CSG_HB_EV_COMPOSER_SUBMIT, HB_EV_SUBMIT },
	{ CSG_HB_NODE_COMPOSER_ROW1,     CSG_HB_NODE_COMPOSER,       "div",      NULL,                      "composer-row",                    NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_COMP_SEAT,         CSG_HB_NODE_COMPOSER_ROW1,  "select",   NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 32.0f, 0u,                      0u },
	{ CSG_HB_NODE_COMP_KIND,         CSG_HB_NODE_COMPOSER_ROW1,  "select",   NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 32.0f, 0u,                      0u },
	{ CSG_HB_NODE_COMP_TITLE,        CSG_HB_NODE_COMPOSER_ROW1,  "input",    NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 32.0f, 0u,                      0u },
	{ CSG_HB_NODE_COMPOSER_ROW2,     CSG_HB_NODE_COMPOSER,       "div",      NULL,                      "composer-row",                    NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_COMP_TEXT,         CSG_HB_NODE_COMPOSER_ROW2,  "textarea", NULL,                      NULL,                              NULL,                       0.0f, 0.0f, 0.0f, 48.0f, 0u,                      0u },
	{ CSG_HB_NODE_COMP_SUBMIT,       CSG_HB_NODE_COMPOSER_ROW2,  "button",   NULL,                      "hb-btn btn-ember",                "Post",                     0.0f, 0.0f, 0.0f, 30.0f, CSG_HB_EV_COMPOSER_SUBMIT, HB_EV_CLICK },

	/* Notes tab */
	{ CSG_HB_NODE_PANEL_NOTES,       CSG_HB_NODE_MAIN,           "section",  NULL,                      "tab-body",                        NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_NOTES_STACK,       CSG_HB_NODE_PANEL_NOTES,    "div",      NULL,                      "notes-stack",                     NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_NOTES_EMPTY,       CSG_HB_NODE_NOTES_STACK,    "p",        NULL,                      "empty-note notes-empty",          "No notes yet.",            0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPOTLIGHT_CARD,    CSG_HB_NODE_NOTES_STACK,    "section",  NULL,                      "hb-card spotlight-card",          NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPOTLIGHT_HEAD,    CSG_HB_NODE_SPOTLIGHT_CARD, "div",      NULL,                      "card-head",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPOTLIGHT_TITLE,   CSG_HB_NODE_SPOTLIGHT_HEAD, "h2",       NULL,                      "card-title",                      "John of all Johns",        0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPOTLIGHT_COUNT,   CSG_HB_NODE_SPOTLIGHT_HEAD, "span",     NULL,                      "hb-badge badge-ember tabular",    "0",                        0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPOTLIGHT_BODY,    CSG_HB_NODE_SPOTLIGHT_CARD, "div",      NULL,                      "spotlight-body",                  NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JOHNS_CARD,        CSG_HB_NODE_NOTES_STACK,    "section",  NULL,                      "hb-card",                         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JOHNS_HEAD,        CSG_HB_NODE_JOHNS_CARD,     "div",      NULL,                      "card-head",                       NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JOHNS_TITLE,       CSG_HB_NODE_JOHNS_HEAD,     "h2",       NULL,                      "card-title",                      "Whipped-Out Johns",        0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JOHNS_COUNT,       CSG_HB_NODE_JOHNS_HEAD,     "span",     NULL,                      "hb-badge tabular",                "0",                        0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JOHNS_LIST,        CSG_HB_NODE_JOHNS_CARD,     "div",      NULL,                      "compact-list",                    NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_DRE_CARD,          CSG_HB_NODE_NOTES_STACK,    "section",  NULL,                      "hb-card",                         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_SPURTS_CARD,       CSG_HB_NODE_NOTES_STACK,    "section",  NULL,                      "hb-card",                         NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JSON_DETAILS,      CSG_HB_NODE_NOTES_STACK,    "details",  NULL,                      "hb-card json-details",            NULL,                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u },
	{ CSG_HB_NODE_JSON_SUMMARY,      CSG_HB_NODE_JSON_DETAILS,   "summary",  NULL,                      "json-summary",                    NULL,                       0.0f, 0.0f, 0.0f, 38.0f, 0u,                      0u },
	{ CSG_HB_NODE_JSON_PRE,          CSG_HB_NODE_JSON_DETAILS,   "pre",      NULL,                      "json-pre",                        "{}",                       0.0f, 0.0f, 0.0f, 0.0f, 0u,                       0u }
};

static const csg_uikit_token_t k_hotbox_tokens[] = {
	{ "--hb-bg",           "var(--background, #f6f7f9)" },
	{ "--hb-surface",      "var(--card, #ffffff)" },
	{ "--hb-surface-2",    "var(--muted, #f0f2f5)" },
	{ "--hb-surface-3",    "var(--secondary, #e6e9ef)" },
	{ "--hb-fg",           "var(--foreground, #17191c)" },
	{ "--hb-fg-2",         "var(--secondary-foreground, #343b45)" },
	{ "--hb-ember",        "#f59e0b" },
	{ "--hb-ember-bright", "#fbbf24" },
	{ "--hb-rose",         "#f472b6" },
	{ "--hb-indigo",       "#818cf8" },
	{ "--hb-emerald",      "#34d399" },
	{ "--hb-danger",       "var(--error, #f87171)" }
};

static const csg_uikit_event_binding_t k_hotbox_events[] = {
	{ CSG_HB_EV_REFRESH,           "click",  "hotbox.refresh" },
	{ CSG_HB_EV_BLUNT_EDIT,        "click",  "hotbox.blunt_edit" },
	{ CSG_HB_EV_BLUNT_INPUT,       "input",  "hotbox.blunt_input" },
	{ CSG_HB_EV_BLUNT_SAVE,        "submit", "hotbox.blunt_save" },
	{ CSG_HB_EV_BLUNT_CANCEL,      "click",  "hotbox.blunt_cancel" },
	{ CSG_HB_EV_TAB_OVERVIEW,      "click",  "hotbox.tab_overview" },
	{ CSG_HB_EV_TAB_BOARD,         "click",  "hotbox.tab_board" },
	{ CSG_HB_EV_TAB_NOTES,         "click",  "hotbox.tab_notes" },
	{ CSG_HB_EV_ACTION_PASS,       "click",  "hotbox.action_pass" },
	{ CSG_HB_EV_ACTION_HOLD,       "click",  "hotbox.action_hold" },
	{ CSG_HB_EV_ACTION_PUFF,       "click",  "hotbox.action_puff" },
	{ CSG_HB_EV_ACTION_ASH,        "click",  "hotbox.action_ash" },
	{ CSG_HB_EV_ACTION_NEXT_ROUND, "click",  "hotbox.action_next_round" },
	{ CSG_HB_EV_ACTION_TOGGLE_ADD, "click",  "hotbox.action_toggle_add_seat" },
	{ CSG_HB_EV_ADD_SEAT_SUBMIT,   "submit", "hotbox.add_seat_submit" },
	{ CSG_HB_EV_ADD_SEAT_CANCEL,   "click",  "hotbox.add_seat_cancel" },
	{ CSG_HB_EV_BAR_SHAME,         "click",  "hotbox.bar_shame" },
	{ CSG_HB_EV_BAR_GRINDING,      "click",  "hotbox.bar_grinding" },
	{ CSG_HB_EV_BAR_PROUD,         "click",  "hotbox.bar_proud" },
	{ CSG_HB_EV_FILTER_ALL,        "click",  "hotbox.filter_all" },
	{ CSG_HB_EV_FILTER_JOAJ,       "click",  "hotbox.filter_john_of_all_johns" },
	{ CSG_HB_EV_FILTER_JOHN,       "click",  "hotbox.filter_john" },
	{ CSG_HB_EV_FILTER_IDEA,       "click",  "hotbox.filter_idea" },
	{ CSG_HB_EV_FILTER_DISPATCH,   "click",  "hotbox.filter_dispatch" },
	{ CSG_HB_EV_COMPOSER_SUBMIT,   "submit", "hotbox.composer_submit" },
	{ CSG_HB_EV_COPY_JSON,         "click",  "hotbox.copy_json" },
	{ CSG_HB_EV_PASS_SEAT,         "click",  "hotbox.pass_seat" },
	{ CSG_HB_EV_REMOVE_SEAT,       "click",  "hotbox.remove_seat" },
	{ CSG_HB_EV_CROWN_ENTRY,       "click",  "hotbox.crown_entry" }
};

static const csg_uikit_surface_t k_hotbox_surface = {
	"hotbox",
	k_hotbox_nodes,
	sizeof(k_hotbox_nodes) / sizeof(k_hotbox_nodes[0]),
	k_hotbox_tokens,
	sizeof(k_hotbox_tokens) / sizeof(k_hotbox_tokens[0]),
	k_hotbox_events,
	sizeof(k_hotbox_events) / sizeof(k_hotbox_events[0])
};

/* --- Static-memory binary patch writer (matches src/web/csg_vdom.c) --- */

typedef struct hb_pw {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_id;
	bool     overflow;
} hb_pw_t;

static void hb_put_u8(hb_pw_t *w, uint8_t b) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return;
	}
	w->buf[w->len++] = b;
}

static void hb_put_u16(hb_pw_t *w, uint16_t x) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
}

static void hb_put_bytes(hb_pw_t *w, const char *s, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return;
	}
	if (n > 0u) memcpy(w->buf + w->len, s, n);
	w->len += (uint32_t)n;
}

static void hb_clear_root(hb_pw_t *w) {
	hb_put_u8(w, (uint8_t)CSG_PATCH_CLEAR_ROOT);
}

static uint16_t hb_elem_id(hb_pw_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = strlen(tag);
	if (tlen > 255u) tlen = 255u;
	hb_put_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM);
	hb_put_u16(w, id);
	hb_put_u16(w, parent_id);
	hb_put_u8(w, (uint8_t)tlen);
	hb_put_bytes(w, tag, tlen);
	return id;
}

static uint16_t hb_elem(hb_pw_t *w, uint16_t parent_id, const char *tag) {
	uint16_t id = w->next_id++;
	return hb_elem_id(w, id, parent_id, tag);
}

static void hb_text(hb_pw_t *w, uint16_t id, const char *text) {
	size_t len = text ? strlen(text) : 0u;
	if (len > 65535u) len = 65535u;
	hb_put_u8(w, (uint8_t)CSG_PATCH_SET_TEXT);
	hb_put_u16(w, id);
	hb_put_u16(w, (uint16_t)len);
	if (len > 0u) hb_put_bytes(w, text, len);
}

static void hb_attr(hb_pw_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = strlen(key);
	size_t vlen = val ? strlen(val) : 0u;
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	hb_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR);
	hb_put_u16(w, id);
	hb_put_u8(w, (uint8_t)klen);
	hb_put_bytes(w, key, klen);
	hb_put_u16(w, (uint16_t)vlen);
	if (vlen > 0u) hb_put_bytes(w, val, vlen);
}

static void hb_style(hb_pw_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = strlen(prop);
	size_t vlen = val ? strlen(val) : 0u;
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	hb_put_u8(w, (uint8_t)CSG_PATCH_SET_STYLE);
	hb_put_u16(w, id);
	hb_put_u8(w, (uint8_t)plen);
	hb_put_bytes(w, prop, plen);
	hb_put_u8(w, (uint8_t)vlen);
	if (vlen > 0u) hb_put_bytes(w, val, vlen);
}

static void hb_svg(hb_pw_t *w, uint16_t id, const char *markup) {
	size_t len = markup ? strlen(markup) : 0u;
	if (len > 65535u) len = 65535u;
	hb_put_u8(w, (uint8_t)CSG_PATCH_SET_SVG);
	hb_put_u16(w, id);
	hb_put_u16(w, (uint16_t)len);
	if (len > 0u) hb_put_bytes(w, markup, len);
}

static size_t hb_u32_to_str(uint32_t v, char *dst, size_t cap) {
	char tmp[16];
	size_t n = 0u;
	size_t i = 0u;
	if (!dst || cap == 0u) return 0u;
	if (v == 0u) {
		if (cap > 1u) {
			dst[0] = '0';
			dst[1] = '\0';
			return 1u;
		}
		dst[0] = '\0';
		return 0u;
	}
	while (v > 0u && n < sizeof(tmp)) {
		tmp[n++] = (char)('0' + (v % 10u));
		v /= 10u;
	}
	while (n > 0u && i + 1u < cap) {
		dst[i++] = tmp[--n];
	}
	dst[i] = '\0';
	return i;
}

static void hb_append_str(char *dst, size_t cap, size_t *pos, const char *s) {
	size_t n;
	if (!dst || cap == 0u || !s) return;
	n = strlen(s);
	if (*pos + n >= cap) {
		if (*pos + 1u < cap) n = cap - 1u - *pos;
		else n = 0u;
	}
	if (n > 0u) {
		memcpy(dst + *pos, s, n);
		*pos += n;
	}
	dst[*pos] = '\0';
}

static void hb_emit_svg_holder(hb_pw_t *w, uint16_t parent_id, const char *markup) {
	uint16_t slot = hb_elem(w, parent_id, "svg");
	hb_svg(w, slot, markup);
}

static void hb_emit_telemetry_row(hb_pw_t *w, uint16_t list_id,
                                  const char *label, const char *value,
                                  const char *sub, uint32_t pct,
                                  const char *fill_cls) {
	char pct_str[16];
	char width_css[24];
	size_t p = 0u;
	uint16_t row;
	uint16_t head;
	uint16_t lbl;
	uint16_t val;
	uint16_t track;
	uint16_t fill;

	if (pct > 100u) pct = 100u;
	hb_u32_to_str(pct, pct_str, sizeof(pct_str));
	width_css[0] = '\0';
	hb_append_str(width_css, sizeof(width_css), &p, pct_str);
	hb_append_str(width_css, sizeof(width_css), &p, "%");

	row = hb_elem(w, list_id, "div");
	hb_attr(w, row, "class", "tele-row");

	head = hb_elem(w, row, "div");
	hb_attr(w, head, "class", "tele-head");

	lbl = hb_elem(w, head, "span");
	hb_attr(w, lbl, "class", "tele-label");
	hb_text(w, lbl, label);

	val = hb_elem(w, head, "span");
	hb_attr(w, val, "class", "tele-value");
	hb_text(w, val, value);
	if (sub && sub[0]) {
		char sub_buf[48];
		size_t sp = 0u;
		uint16_t sub_el = hb_elem(w, val, "span");
		sub_buf[0] = '\0';
		hb_append_str(sub_buf, sizeof(sub_buf), &sp, "(");
		hb_append_str(sub_buf, sizeof(sub_buf), &sp, sub);
		hb_append_str(sub_buf, sizeof(sub_buf), &sp, ")");
		hb_attr(w, sub_el, "class", "tele-sub");
		hb_text(w, sub_el, sub_buf);
	}

	track = hb_elem(w, row, "div");
	hb_attr(w, track, "class", "tele-track");
	hb_attr(w, track, "role", "progressbar");
	hb_attr(w, track, "aria-valuenow", pct_str);
	hb_attr(w, track, "aria-valuemin", "0");
	hb_attr(w, track, "aria-valuemax", "100");
	hb_attr(w, track, "aria-label", label);

	fill = hb_elem(w, track, "div");
	{
		char cls_buf[48];
		size_t cp = 0u;
		cls_buf[0] = '\0';
		hb_append_str(cls_buf, sizeof(cls_buf), &cp, "tele-fill ");
		hb_append_str(cls_buf, sizeof(cls_buf), &cp, fill_cls);
		hb_attr(w, fill, "class", cls_buf);
	}
	hb_style(w, fill, "width", width_css);
}

static void hb_emit_seat_row(hb_pw_t *w, uint16_t list_id,
                             const csg_hotbox_seat_desc_t *seat,
                             bool is_active, bool is_ondeck) {
	uint16_t row = hb_elem(w, list_id, "div");
	uint16_t av;
	uint16_t mono;
	uint16_t info;
	uint16_t name_line;
	uint16_t name_el;
	uint16_t hits_el;
	uint16_t role_el;
	uint16_t right;
	uint16_t status_el;
	uint16_t rm_btn;

	hb_attr(w, row, "class", is_active ? "seat-row active" : "seat-row");
	hb_attr(w, row, "role", "listitem");

	av = hb_elem(w, row, "span");
	hb_attr(w, av, "class", is_active ? "avatar active" : "avatar");
	hb_attr(w, av, "aria-hidden", "true");
	mono = hb_elem(w, av, "span");
	hb_attr(w, mono, "class", "avatar-mono");
	hb_text(w, mono, seat->icon);

	info = hb_elem(w, row, "div");
	hb_attr(w, info, "class", "seat-info");
	name_line = hb_elem(w, info, "div");
	hb_attr(w, name_line, "class", "seat-name-line");
	name_el = hb_elem(w, name_line, "span");
	hb_attr(w, name_el, "class", "seat-name");
	hb_text(w, name_el, seat->name);
	hits_el = hb_elem(w, name_line, "span");
	hb_attr(w, hits_el, "class", "seat-hits");
	hb_text(w, hits_el, "0 hits");
	role_el = hb_elem(w, info, "div");
	hb_attr(w, role_el, "class", "seat-role");
	hb_text(w, role_el, seat->role);

	right = hb_elem(w, row, "div");
	hb_attr(w, right, "class", "seat-right");
	status_el = hb_elem(w, right, "span");
	if (is_active) {
		hb_attr(w, status_el, "class", "seat-status st-holding");
		hb_text(w, status_el, "Holding Blunt");
	} else if (is_ondeck) {
		hb_attr(w, status_el, "class", "seat-status st-ondeck");
		hb_text(w, status_el, "On Deck");
	} else {
		hb_attr(w, status_el, "class", "seat-status");
		hb_text(w, status_el, "Waiting");
	}
	if (!is_active) {
		uint16_t pass_btn = hb_elem(w, right, "button");
		hb_attr(w, pass_btn, "type", "button");
		hb_attr(w, pass_btn, "class", "hb-btn sm");
		hb_attr(w, pass_btn, "data-pass-seat", seat->name);
		hb_text(w, pass_btn, "Pass");
	}
	rm_btn = hb_elem(w, right, "button");
	hb_attr(w, rm_btn, "type", "button");
	hb_attr(w, rm_btn, "class", "seat-rm");
	hb_attr(w, rm_btn, "data-remove-seat", seat->name);
	hb_attr(w, rm_btn, "title", "Remove seat");
	{
		char aria_buf[48];
		size_t ap = 0u;
		aria_buf[0] = '\0';
		hb_append_str(aria_buf, sizeof(aria_buf), &ap, "Remove ");
		hb_append_str(aria_buf, sizeof(aria_buf), &ap, seat->name);
		hb_attr(w, rm_btn, "aria-label", aria_buf);
	}
	hb_emit_svg_holder(w, rm_btn, k_hb_svg_close_seat);
}

static void hb_emit_select_option(hb_pw_t *w, uint16_t select_id,
                                  const char *val, const char *label,
                                  bool selected) {
	uint16_t opt = hb_elem(w, select_id, "option");
	hb_attr(w, opt, "value", val);
	if (selected) hb_attr(w, opt, "selected", "selected");
	hb_text(w, opt, label);
}

/* --- Public API --- */

const csg_uikit_surface_t *csg_uikit_hotbox_surface(void) {
	return &k_hotbox_surface;
}

const csg_hotbox_seat_desc_t *csg_uikit_hotbox_default_seats(size_t *out_count) {
	if (out_count) *out_count = CSG_HOTBOX_DEFAULT_SEAT_COUNT;
	return k_default_seats;
}

const csg_uikit_node_t *csg_uikit_hotbox_find_node(uint16_t node_id) {
	size_t i;
	size_t count = sizeof(k_hotbox_nodes) / sizeof(k_hotbox_nodes[0]);
	for (i = 0u; i < count; ++i) {
		if (k_hotbox_nodes[i].id == node_id) return &k_hotbox_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_hotbox_bar_status_key(csg_hotbox_bar_status_t st) {
	if (st == CSG_HB_BAR_SHAME) return "shame";
	if (st == CSG_HB_BAR_PROUD) return "proud";
	return "grinding";
}

const char *csg_uikit_hotbox_bar_status_label(csg_hotbox_bar_status_t st) {
	if (st == CSG_HB_BAR_SHAME) return "Shame";
	if (st == CSG_HB_BAR_PROUD) return "Proud";
	return "Grinding";
}

const char *csg_uikit_hotbox_brand_svg(void) {
	return k_hb_svg_logo;
}

void csg_uikit_hotbox_state_init(csg_hotbox_state_t *st) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
	st->theme          = CSG_HB_THEME_DARK;
	st->active_tab     = CSG_HB_TAB_OVERVIEW;
	st->bar_status     = CSG_HB_BAR_GRINDING;
	st->round          = 1u;
	st->active_holder  = k_default_seats[0].name;
	st->in_the_blunt   = "No active rotation yet";
	st->target_label   = "Target Bar";
	st->target_current = "Baseline not set";
	st->target_target  = "Set measurable target";
	st->filter         = "all";
}

uint32_t csg_uikit_hotbox_emit_patch(
	const csg_hotbox_state_t *st,
	uint8_t                  *out_buf,
	uint32_t                  out_cap
) {
	csg_hotbox_state_t def;
	const csg_hotbox_state_t *s = st;
	hb_pw_t w;
	char num_buf[24];
	char tmp[128];
	size_t p;
	const char *holder;
	const char *blunt;
	const char *bar_key;
	const char *bar_lbl;
	bool is_active;
	uint32_t round_num;
	size_t i;

	if (!out_buf || out_cap == 0u) return 0u;
	if (!s) {
		csg_uikit_hotbox_state_init(&def);
		s = &def;
	}

	holder    = (s->active_holder && s->active_holder[0]) ? s->active_holder : k_default_seats[0].name;
	blunt     = (s->in_the_blunt && s->in_the_blunt[0]) ? s->in_the_blunt : "No active rotation yet";
	bar_key   = csg_uikit_hotbox_bar_status_key(s->bar_status);
	bar_lbl   = csg_uikit_hotbox_bar_status_label(s->bar_status);
	is_active = (s->active_workers > 0u);
	round_num = s->round > 0u ? s->round : 1u;

	memset(&w, 0, sizeof(w));
	w.buf     = out_buf;
	w.cap     = out_cap;
	w.next_id = 200u;

	hb_clear_root(&w);

	/* Root + app shell */
	hb_elem_id(&w, CSG_HB_NODE_ROOT, 0u, "div");
	hb_attr(&w, CSG_HB_NODE_ROOT, "class", "csg-hotbox-root");
	hb_attr(&w, CSG_HB_NODE_ROOT, "data-hotbox-panel", "true");
	hb_attr(&w, CSG_HB_NODE_ROOT, "data-hb-theme", s->theme == CSG_HB_THEME_LIGHT ? "light" : "dark");

	hb_elem_id(&w, CSG_HB_NODE_APP, CSG_HB_NODE_ROOT, "div");
	hb_attr(&w, CSG_HB_NODE_APP, "class", "hb-app");
	hb_attr(&w, CSG_HB_NODE_APP, "data-hb-el", "app");

	/* Header (Live badge intentionally omitted) */
	hb_elem_id(&w, CSG_HB_NODE_HEADER, CSG_HB_NODE_APP, "header");
	hb_attr(&w, CSG_HB_NODE_HEADER, "class", "hb-header");

	hb_elem_id(&w, CSG_HB_NODE_HEADER_TOP, CSG_HB_NODE_HEADER, "div");
	hb_attr(&w, CSG_HB_NODE_HEADER_TOP, "class", "hb-header-top");

	hb_elem_id(&w, CSG_HB_NODE_BRAND, CSG_HB_NODE_HEADER_TOP, "div");
	hb_attr(&w, CSG_HB_NODE_BRAND, "class", "brand");

	hb_elem_id(&w, CSG_HB_NODE_BRAND_ICON_WRAP, CSG_HB_NODE_BRAND, "div");
	hb_attr(&w, CSG_HB_NODE_BRAND_ICON_WRAP, "class", "brand-icon-wrap");
	hb_emit_svg_holder(&w, CSG_HB_NODE_BRAND_ICON_WRAP, k_hb_svg_logo);

	hb_elem_id(&w, CSG_HB_NODE_BRAND_TEXT, CSG_HB_NODE_BRAND, "div");
	hb_attr(&w, CSG_HB_NODE_BRAND_TEXT, "class", "brand-text");

	hb_elem_id(&w, CSG_HB_NODE_BRAND_TITLE_ROW, CSG_HB_NODE_BRAND_TEXT, "div");
	hb_attr(&w, CSG_HB_NODE_BRAND_TITLE_ROW, "class", "brand-title-row");

	hb_elem_id(&w, CSG_HB_NODE_BOOK_TITLE, CSG_HB_NODE_BRAND_TITLE_ROW, "h1");
	hb_attr(&w, CSG_HB_NODE_BOOK_TITLE, "class", "book-title");
	hb_attr(&w, CSG_HB_NODE_BOOK_TITLE, "data-hb-el", "book-title");
	hb_text(&w, CSG_HB_NODE_BOOK_TITLE, "Hotbox");

	hb_elem_id(&w, CSG_HB_NODE_BOOK_SUBTITLE, CSG_HB_NODE_BRAND_TITLE_ROW, "span");
	hb_attr(&w, CSG_HB_NODE_BOOK_SUBTITLE, "class", "book-subtitle");
	hb_text(&w, CSG_HB_NODE_BOOK_SUBTITLE, "John Book");

	hb_elem_id(&w, CSG_HB_NODE_HEADER_PILLS, CSG_HB_NODE_BRAND_TEXT, "div");
	hb_attr(&w, CSG_HB_NODE_HEADER_PILLS, "class", "header-pills");
	hb_attr(&w, CSG_HB_NODE_HEADER_PILLS, "data-hb-el", "header-pills");

	hb_elem_id(&w, CSG_HB_NODE_PILL_ACTIVITY, CSG_HB_NODE_HEADER_PILLS, "span");
	hb_attr(&w, CSG_HB_NODE_PILL_ACTIVITY, "class",
	        is_active ? "hdr-pill hdr-pill-activity is-active" : "hdr-pill hdr-pill-activity is-idle");
	hb_attr(&w, CSG_HB_NODE_PILL_ACTIVITY, "data-hb-el", "activity-pill");
	hb_attr(&w, CSG_HB_NODE_PILL_ACTIVITY, "role", "status");
	hb_attr(&w, CSG_HB_NODE_PILL_ACTIVITY, "aria-live", "polite");

	hb_elem_id(&w, CSG_HB_NODE_ACTIVITY_DOT, CSG_HB_NODE_PILL_ACTIVITY, "span");
	hb_attr(&w, CSG_HB_NODE_ACTIVITY_DOT, "class", "activity-dot");
	hb_attr(&w, CSG_HB_NODE_ACTIVITY_DOT, "aria-hidden", "true");

	hb_elem_id(&w, CSG_HB_NODE_ACTIVITY_LABEL, CSG_HB_NODE_PILL_ACTIVITY, "span");
	hb_attr(&w, CSG_HB_NODE_ACTIVITY_LABEL, "data-hb-el", "activity-label");
	hb_text(&w, CSG_HB_NODE_ACTIVITY_LABEL, is_active ? "Active" : "Idle");

	hb_elem_id(&w, CSG_HB_NODE_ACTIVITY_WORKERS, CSG_HB_NODE_PILL_ACTIVITY, "span");
	hb_attr(&w, CSG_HB_NODE_ACTIVITY_WORKERS, "class",
	        s->active_workers > 0u ? "activity-workers" : "activity-workers hb-hidden");
	hb_attr(&w, CSG_HB_NODE_ACTIVITY_WORKERS, "data-hb-el", "activity-workers");
	if (s->active_workers > 0u) {
		p = 0u;
		hb_u32_to_str(s->active_workers, num_buf, sizeof(num_buf));
		hb_append_str(tmp, sizeof(tmp), &p, num_buf);
		hb_append_str(tmp, sizeof(tmp), &p, " working");
		hb_text(&w, CSG_HB_NODE_ACTIVITY_WORKERS, tmp);
	}

	hb_elem_id(&w, CSG_HB_NODE_PILL_STATUS, CSG_HB_NODE_HEADER_PILLS, "span");
	hb_attr(&w, CSG_HB_NODE_PILL_STATUS, "class", "hdr-pill hdr-pill-status");
	hb_attr(&w, CSG_HB_NODE_PILL_STATUS, "data-hb-el", "status-pill");
	hb_attr(&w, CSG_HB_NODE_PILL_STATUS, "data-status", bar_key);
	hb_text(&w, CSG_HB_NODE_PILL_STATUS, bar_lbl);

	hb_elem_id(&w, CSG_HB_NODE_PILL_MODE, CSG_HB_NODE_HEADER_PILLS, "span");
	hb_attr(&w, CSG_HB_NODE_PILL_MODE, "class", "hdr-pill hdr-pill-mode");
	hb_attr(&w, CSG_HB_NODE_PILL_MODE, "data-hb-el", "mode-pill");
	hb_text(&w, CSG_HB_NODE_PILL_MODE, s->holding_context ? "Holding Context" : "Hotbox");

	hb_elem_id(&w, CSG_HB_NODE_PILL_ROUND, CSG_HB_NODE_HEADER_PILLS, "span");
	hb_attr(&w, CSG_HB_NODE_PILL_ROUND, "class", "hdr-pill hdr-pill-round");
	hb_attr(&w, CSG_HB_NODE_PILL_ROUND, "data-hb-el", "round-pill");
	p = 0u;
	hb_u32_to_str(round_num, num_buf, sizeof(num_buf));
	hb_append_str(tmp, sizeof(tmp), &p, "R");
	hb_append_str(tmp, sizeof(tmp), &p, num_buf);
	hb_text(&w, CSG_HB_NODE_PILL_ROUND, tmp);

	hb_elem_id(&w, CSG_HB_NODE_HEADER_ACTIONS, CSG_HB_NODE_HEADER_TOP, "div");
	hb_attr(&w, CSG_HB_NODE_HEADER_ACTIONS, "class", "header-actions");

	hb_elem_id(&w, CSG_HB_NODE_BTN_REFRESH, CSG_HB_NODE_HEADER_ACTIONS, "button");
	hb_attr(&w, CSG_HB_NODE_BTN_REFRESH, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BTN_REFRESH, "class", "hb-btn btn-icon");
	hb_attr(&w, CSG_HB_NODE_BTN_REFRESH, "data-hb-el", "btn-refresh");
	hb_attr(&w, CSG_HB_NODE_BTN_REFRESH, "title", "Refresh now");
	hb_attr(&w, CSG_HB_NODE_BTN_REFRESH, "aria-label", "Refresh");
	hb_emit_svg_holder(&w, CSG_HB_NODE_BTN_REFRESH, k_hb_svg_refresh);
	hb_elem_id(&w, CSG_HB_NODE_BTN_REFRESH_LABEL, CSG_HB_NODE_BTN_REFRESH, "span");
	hb_text(&w, CSG_HB_NODE_BTN_REFRESH_LABEL, "Refresh");

	/* IN THE BLUNT banner */
	hb_elem_id(&w, CSG_HB_NODE_BLUNT_BANNER, CSG_HB_NODE_HEADER, "div");
	hb_attr(&w, CSG_HB_NODE_BLUNT_BANNER, "class", "blunt-banner");
	hb_attr(&w, CSG_HB_NODE_BLUNT_BANNER, "data-hb-el", "blunt-banner");
	hb_attr(&w, CSG_HB_NODE_BLUNT_BANNER, "role", "region");
	hb_attr(&w, CSG_HB_NODE_BLUNT_BANNER, "aria-label", "In the Blunt");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_TAG, CSG_HB_NODE_BLUNT_BANNER, "span");
	hb_attr(&w, CSG_HB_NODE_BLUNT_TAG, "class", "blunt-tag");
	hb_text(&w, CSG_HB_NODE_BLUNT_TAG, "IN THE BLUNT");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_DISPLAY, CSG_HB_NODE_BLUNT_BANNER, "button");
	hb_attr(&w, CSG_HB_NODE_BLUNT_DISPLAY, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BLUNT_DISPLAY, "class", "blunt-display");
	hb_attr(&w, CSG_HB_NODE_BLUNT_DISPLAY, "data-hb-el", "blunt-display");
	hb_attr(&w, CSG_HB_NODE_BLUNT_DISPLAY, "title", "Click to edit what is currently in the blunt");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_TEXT, CSG_HB_NODE_BLUNT_DISPLAY, "span");
	hb_attr(&w, CSG_HB_NODE_BLUNT_TEXT, "class", "blunt-text");
	hb_attr(&w, CSG_HB_NODE_BLUNT_TEXT, "data-hb-el", "blunt-text");
	hb_text(&w, CSG_HB_NODE_BLUNT_TEXT, blunt);

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_EDIT_HINT, CSG_HB_NODE_BLUNT_DISPLAY, "span");
	hb_attr(&w, CSG_HB_NODE_BLUNT_EDIT_HINT, "class", "blunt-edit-hint");
	hb_text(&w, CSG_HB_NODE_BLUNT_EDIT_HINT, "Edit");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_FORM, CSG_HB_NODE_BLUNT_BANNER, "form");
	hb_attr(&w, CSG_HB_NODE_BLUNT_FORM, "class", "blunt-form hb-hidden");
	hb_attr(&w, CSG_HB_NODE_BLUNT_FORM, "data-hb-el", "blunt-form");
	hb_attr(&w, CSG_HB_NODE_BLUNT_FORM, "autocomplete", "off");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_INPUT, CSG_HB_NODE_BLUNT_FORM, "input");
	hb_attr(&w, CSG_HB_NODE_BLUNT_INPUT, "type", "text");
	hb_attr(&w, CSG_HB_NODE_BLUNT_INPUT, "maxlength", "240");
	hb_attr(&w, CSG_HB_NODE_BLUNT_INPUT, "data-hb-el", "blunt-input");
	hb_attr(&w, CSG_HB_NODE_BLUNT_INPUT, "placeholder", "What is currently in the blunt?");
	hb_attr(&w, CSG_HB_NODE_BLUNT_INPUT, "aria-label", "In the Blunt");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_SAVE_BTN, CSG_HB_NODE_BLUNT_FORM, "button");
	hb_attr(&w, CSG_HB_NODE_BLUNT_SAVE_BTN, "type", "submit");
	hb_attr(&w, CSG_HB_NODE_BLUNT_SAVE_BTN, "class", "hb-btn btn-ember sm");
	hb_text(&w, CSG_HB_NODE_BLUNT_SAVE_BTN, "Save");

	hb_elem_id(&w, CSG_HB_NODE_BLUNT_CANCEL_BTN, CSG_HB_NODE_BLUNT_FORM, "button");
	hb_attr(&w, CSG_HB_NODE_BLUNT_CANCEL_BTN, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BLUNT_CANCEL_BTN, "class", "hb-btn sm");
	hb_attr(&w, CSG_HB_NODE_BLUNT_CANCEL_BTN, "data-hb-el", "blunt-cancel");
	hb_text(&w, CSG_HB_NODE_BLUNT_CANCEL_BTN, "Cancel");

	/* Tabs */
	hb_elem_id(&w, CSG_HB_NODE_TABS, CSG_HB_NODE_HEADER, "nav");
	hb_attr(&w, CSG_HB_NODE_TABS, "class", "hb-tabs");
	hb_attr(&w, CSG_HB_NODE_TABS, "role", "tablist");
	hb_attr(&w, CSG_HB_NODE_TABS, "aria-label", "Hotbox views");

	hb_elem_id(&w, CSG_HB_NODE_TAB_OVERVIEW, CSG_HB_NODE_TABS, "button");
	hb_attr(&w, CSG_HB_NODE_TAB_OVERVIEW, "type", "button");
	hb_attr(&w, CSG_HB_NODE_TAB_OVERVIEW, "role", "tab");
	hb_attr(&w, CSG_HB_NODE_TAB_OVERVIEW, "aria-selected", s->active_tab == CSG_HB_TAB_OVERVIEW ? "true" : "false");
	hb_attr(&w, CSG_HB_NODE_TAB_OVERVIEW, "data-hb-tab", "overview");
	hb_attr(&w, CSG_HB_NODE_TAB_OVERVIEW, "class", s->active_tab == CSG_HB_TAB_OVERVIEW ? "hb-tab active" : "hb-tab");
	hb_text(&w, CSG_HB_NODE_TAB_OVERVIEW, "Overview");

	hb_elem_id(&w, CSG_HB_NODE_TAB_BOARD, CSG_HB_NODE_TABS, "button");
	hb_attr(&w, CSG_HB_NODE_TAB_BOARD, "type", "button");
	hb_attr(&w, CSG_HB_NODE_TAB_BOARD, "role", "tab");
	hb_attr(&w, CSG_HB_NODE_TAB_BOARD, "aria-selected", s->active_tab == CSG_HB_TAB_BOARD ? "true" : "false");
	hb_attr(&w, CSG_HB_NODE_TAB_BOARD, "data-hb-tab", "board");
	hb_attr(&w, CSG_HB_NODE_TAB_BOARD, "class", s->active_tab == CSG_HB_TAB_BOARD ? "hb-tab active" : "hb-tab");
	hb_text(&w, CSG_HB_NODE_TAB_BOARD, "Board");
	hb_elem_id(&w, CSG_HB_NODE_TAB_COUNT_BOARD, CSG_HB_NODE_TAB_BOARD, "span");
	hb_attr(&w, CSG_HB_NODE_TAB_COUNT_BOARD, "class", "tab-count");
	hb_attr(&w, CSG_HB_NODE_TAB_COUNT_BOARD, "data-hb-el", "tab-count-board");
	hb_u32_to_str(s->board_count, num_buf, sizeof(num_buf));
	hb_text(&w, CSG_HB_NODE_TAB_COUNT_BOARD, num_buf);

	hb_elem_id(&w, CSG_HB_NODE_TAB_NOTES, CSG_HB_NODE_TABS, "button");
	hb_attr(&w, CSG_HB_NODE_TAB_NOTES, "type", "button");
	hb_attr(&w, CSG_HB_NODE_TAB_NOTES, "role", "tab");
	hb_attr(&w, CSG_HB_NODE_TAB_NOTES, "aria-selected", s->active_tab == CSG_HB_TAB_NOTES ? "true" : "false");
	hb_attr(&w, CSG_HB_NODE_TAB_NOTES, "data-hb-tab", "notes");
	hb_attr(&w, CSG_HB_NODE_TAB_NOTES, "class", s->active_tab == CSG_HB_TAB_NOTES ? "hb-tab active" : "hb-tab");
	hb_text(&w, CSG_HB_NODE_TAB_NOTES, "Notes");
	hb_elem_id(&w, CSG_HB_NODE_TAB_COUNT_NOTES, CSG_HB_NODE_TAB_NOTES, "span");
	hb_attr(&w, CSG_HB_NODE_TAB_COUNT_NOTES, "class", "tab-count");
	hb_attr(&w, CSG_HB_NODE_TAB_COUNT_NOTES, "data-hb-el", "tab-count-notes");
	hb_u32_to_str(s->notes_count, num_buf, sizeof(num_buf));
	hb_text(&w, CSG_HB_NODE_TAB_COUNT_NOTES, num_buf);

	/* Toast + main */
	hb_elem_id(&w, CSG_HB_NODE_TOAST, CSG_HB_NODE_APP, "div");
	hb_attr(&w, CSG_HB_NODE_TOAST, "class", "hb-toast hb-hidden");
	hb_attr(&w, CSG_HB_NODE_TOAST, "data-hb-el", "toast");
	hb_attr(&w, CSG_HB_NODE_TOAST, "role", "status");
	hb_attr(&w, CSG_HB_NODE_TOAST, "aria-live", "polite");

	hb_elem_id(&w, CSG_HB_NODE_MAIN, CSG_HB_NODE_APP, "main");
	hb_attr(&w, CSG_HB_NODE_MAIN, "class", "hb-main");

	/* Overview panel */
	hb_elem_id(&w, CSG_HB_NODE_PANEL_OVERVIEW, CSG_HB_NODE_MAIN, "section");
	hb_attr(&w, CSG_HB_NODE_PANEL_OVERVIEW, "class", s->active_tab == CSG_HB_TAB_OVERVIEW ? "tab-body active" : "tab-body");
	hb_attr(&w, CSG_HB_NODE_PANEL_OVERVIEW, "data-hb-panel", "overview");
	hb_attr(&w, CSG_HB_NODE_PANEL_OVERVIEW, "role", "tabpanel");

	hb_elem_id(&w, CSG_HB_NODE_OVERVIEW_STACK, CSG_HB_NODE_PANEL_OVERVIEW, "div");
	hb_attr(&w, CSG_HB_NODE_OVERVIEW_STACK, "class", "overview-stack");

	/* Rotation Graph card */
	hb_elem_id(&w, CSG_HB_NODE_GRAPH_CARD, CSG_HB_NODE_OVERVIEW_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_GRAPH_CARD, "class", "hb-card graph-card");
	hb_attr(&w, CSG_HB_NODE_GRAPH_CARD, "aria-label", "Hotbox Rotation Graph");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_HEAD, CSG_HB_NODE_GRAPH_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_GRAPH_HEAD, "class", "card-head");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_TITLE_GRP, CSG_HB_NODE_GRAPH_HEAD, "div");
	hb_attr(&w, CSG_HB_NODE_GRAPH_TITLE_GRP, "class", "card-title-group");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_TITLE, CSG_HB_NODE_GRAPH_TITLE_GRP, "h2");
	hb_attr(&w, CSG_HB_NODE_GRAPH_TITLE, "class", "card-title");
	hb_text(&w, CSG_HB_NODE_GRAPH_TITLE, "Rotation Graph");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_ROUND_BADGE, CSG_HB_NODE_GRAPH_TITLE_GRP, "span");
	hb_attr(&w, CSG_HB_NODE_GRAPH_ROUND_BADGE, "class", "callout-pill");
	hb_attr(&w, CSG_HB_NODE_GRAPH_ROUND_BADGE, "data-hb-el", "graph-round-badge");
	p = 0u;
	hb_u32_to_str(round_num, num_buf, sizeof(num_buf));
	hb_append_str(tmp, sizeof(tmp), &p, "Round ");
	hb_append_str(tmp, sizeof(tmp), &p, num_buf);
	hb_append_str(tmp, sizeof(tmp), &p, ": ");
	hb_append_str(tmp, sizeof(tmp), &p, holder);
	hb_append_str(tmp, sizeof(tmp), &p, " holding");
	hb_text(&w, CSG_HB_NODE_GRAPH_ROUND_BADGE, tmp);

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_HINT, CSG_HB_NODE_GRAPH_HEAD, "span");
	hb_attr(&w, CSG_HB_NODE_GRAPH_HINT, "class", "hint");
	hb_text(&w, CSG_HB_NODE_GRAPH_HINT, "Click seat to pass");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_STAGE, CSG_HB_NODE_GRAPH_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_GRAPH_STAGE, "class", "graph-stage");

	hb_elem_id(&w, CSG_HB_NODE_SMOKE_CANVAS, CSG_HB_NODE_GRAPH_STAGE, "canvas");
	hb_attr(&w, CSG_HB_NODE_SMOKE_CANVAS, "class", "hb-smoke-canvas");
	hb_attr(&w, CSG_HB_NODE_SMOKE_CANVAS, "data-hb-el", "smoke-canvas");
	hb_attr(&w, CSG_HB_NODE_SMOKE_CANVAS, "aria-hidden", "true");

	hb_elem_id(&w, CSG_HB_NODE_GRAPH_WRAP, CSG_HB_NODE_GRAPH_STAGE, "div");
	hb_attr(&w, CSG_HB_NODE_GRAPH_WRAP, "class", "graph-wrap");
	hb_attr(&w, CSG_HB_NODE_GRAPH_WRAP, "data-hb-el", "graph-wrap");

	/* Quick actions grid */
	hb_elem_id(&w, CSG_HB_NODE_QUICK_GRID, CSG_HB_NODE_GRAPH_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_QUICK_GRID, "class", "quick-grid");
	hb_attr(&w, CSG_HB_NODE_QUICK_GRID, "role", "group");
	hb_attr(&w, CSG_HB_NODE_QUICK_GRID, "aria-label", "Quick Actions");

	hb_elem_id(&w, CSG_HB_NODE_QBTN_PASS, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_PASS, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_PASS, "class", "qbtn qbtn-primary");
	hb_attr(&w, CSG_HB_NODE_QBTN_PASS, "data-hb-action", "pass");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_PASS, k_hb_svg_pass);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_PASS_LBL, CSG_HB_NODE_QBTN_PASS, "span");
	hb_text(&w, CSG_HB_NODE_QBTN_PASS_LBL, "Pass Blunt (Cycle)");

	hb_elem_id(&w, CSG_HB_NODE_QBTN_HOLD, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_HOLD, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_HOLD, "class", s->holding_context ? "qbtn is-active" : "qbtn");
	hb_attr(&w, CSG_HB_NODE_QBTN_HOLD, "data-hb-action", "hold");
	hb_attr(&w, CSG_HB_NODE_QBTN_HOLD, "aria-pressed", s->holding_context ? "true" : "false");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_HOLD, k_hb_svg_hold);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_HOLD_LBL, CSG_HB_NODE_QBTN_HOLD, "span");
	hb_attr(&w, CSG_HB_NODE_QBTN_HOLD_LBL, "data-hb-el", "hold-label");
	hb_text(&w, CSG_HB_NODE_QBTN_HOLD_LBL, s->holding_context ? "Holding Ctx" : "Hold Context");

	hb_elem_id(&w, CSG_HB_NODE_QBTN_PUFF, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_PUFF, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_PUFF, "class", "qbtn");
	hb_attr(&w, CSG_HB_NODE_QBTN_PUFF, "data-hb-action", "puff");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_PUFF, k_hb_svg_puff);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_PUFF_LBL, CSG_HB_NODE_QBTN_PUFF, "span");
	hb_text(&w, CSG_HB_NODE_QBTN_PUFF_LBL, "Take Puff");
	hb_elem_id(&w, CSG_HB_NODE_QBTN_PUFF_BADGE, CSG_HB_NODE_QBTN_PUFF, "span");
	hb_attr(&w, CSG_HB_NODE_QBTN_PUFF_BADGE, "class", s->puff_count > 0u ? "qbtn-badge" : "qbtn-badge hb-hidden");
	hb_attr(&w, CSG_HB_NODE_QBTN_PUFF_BADGE, "data-hb-el", "puff-badge");
	if (s->puff_count > 0u) {
		hb_u32_to_str(s->puff_count, num_buf, sizeof(num_buf));
		hb_text(&w, CSG_HB_NODE_QBTN_PUFF_BADGE, num_buf);
	}

	hb_elem_id(&w, CSG_HB_NODE_QBTN_ASH, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_ASH, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_ASH, "class", "qbtn");
	hb_attr(&w, CSG_HB_NODE_QBTN_ASH, "data-hb-action", "ash");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_ASH, k_hb_svg_ash);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_ASH_LBL, CSG_HB_NODE_QBTN_ASH, "span");
	hb_text(&w, CSG_HB_NODE_QBTN_ASH_LBL, "Ash Context");

	hb_elem_id(&w, CSG_HB_NODE_QBTN_NEXT_ROUND, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_NEXT_ROUND, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_NEXT_ROUND, "class", "qbtn");
	hb_attr(&w, CSG_HB_NODE_QBTN_NEXT_ROUND, "data-hb-action", "nextRound");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_NEXT_ROUND, k_hb_svg_next_round);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_NEXT_LBL, CSG_HB_NODE_QBTN_NEXT_ROUND, "span");
	hb_text(&w, CSG_HB_NODE_QBTN_NEXT_LBL, "Next Round");

	hb_elem_id(&w, CSG_HB_NODE_QBTN_ADD_SEAT, CSG_HB_NODE_QUICK_GRID, "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_ADD_SEAT, "type", "button");
	hb_attr(&w, CSG_HB_NODE_QBTN_ADD_SEAT, "class", "qbtn");
	hb_attr(&w, CSG_HB_NODE_QBTN_ADD_SEAT, "data-hb-action", "toggleAddSeat");
	hb_attr(&w, CSG_HB_NODE_QBTN_ADD_SEAT, "aria-expanded", "false");
	hb_emit_svg_holder(&w, CSG_HB_NODE_QBTN_ADD_SEAT, k_hb_svg_add_seat);
	hb_elem_id(&w, CSG_HB_NODE_QBTN_ADD_LBL, CSG_HB_NODE_QBTN_ADD_SEAT, "span");
	hb_text(&w, CSG_HB_NODE_QBTN_ADD_LBL, "Add Seat");

	/* Add seat form */
	hb_elem_id(&w, CSG_HB_NODE_ADD_SEAT_FORM, CSG_HB_NODE_GRAPH_CARD, "form");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_FORM, "class", "add-seat-form hb-hidden");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_FORM, "data-hb-el", "add-seat-form");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_FORM, "autocomplete", "off");

	hb_elem_id(&w, CSG_HB_NODE_SEAT_NAME_INPUT, CSG_HB_NODE_ADD_SEAT_FORM, "input");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "type", "text");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "data-hb-el", "seat-name");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "placeholder", "seat-name");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "aria-label", "Seat name");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "required", "required");
	hb_attr(&w, CSG_HB_NODE_SEAT_NAME_INPUT, "maxlength", "32");

	hb_elem_id(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, CSG_HB_NODE_ADD_SEAT_FORM, "input");
	hb_attr(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, "type", "text");
	hb_attr(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, "data-hb-el", "seat-role");
	hb_attr(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, "placeholder", "Role / persona");
	hb_attr(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, "aria-label", "Seat role");
	hb_attr(&w, CSG_HB_NODE_SEAT_ROLE_INPUT, "maxlength", "64");

	hb_elem_id(&w, CSG_HB_NODE_SEAT_ICON_INPUT, CSG_HB_NODE_ADD_SEAT_FORM, "input");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "type", "text");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "data-hb-el", "seat-icon");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "placeholder", "IC");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "aria-label", "Seat icon");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "maxlength", "2");
	hb_attr(&w, CSG_HB_NODE_SEAT_ICON_INPUT, "class", "icon-input");

	hb_elem_id(&w, CSG_HB_NODE_ADD_SEAT_SUBMIT, CSG_HB_NODE_ADD_SEAT_FORM, "button");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_SUBMIT, "type", "submit");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_SUBMIT, "class", "hb-btn btn-ember sm");
	hb_text(&w, CSG_HB_NODE_ADD_SEAT_SUBMIT, "Add");

	hb_elem_id(&w, CSG_HB_NODE_ADD_SEAT_CANCEL, CSG_HB_NODE_ADD_SEAT_FORM, "button");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_CANCEL, "type", "button");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_CANCEL, "class", "hb-btn sm");
	hb_attr(&w, CSG_HB_NODE_ADD_SEAT_CANCEL, "data-hb-el", "btn-cancel-add-seat");
	hb_text(&w, CSG_HB_NODE_ADD_SEAT_CANCEL, "Cancel");

	/* Smoke Telemetry card */
	hb_elem_id(&w, CSG_HB_NODE_TELE_CARD, CSG_HB_NODE_OVERVIEW_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_TELE_CARD, "class", "hb-card telemetry-card");
	hb_attr(&w, CSG_HB_NODE_TELE_CARD, "aria-label", "Smoke Telemetry");

	hb_elem_id(&w, CSG_HB_NODE_TELE_HEAD, CSG_HB_NODE_TELE_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_TELE_HEAD, "class", "card-head");
	hb_elem_id(&w, CSG_HB_NODE_TELE_TITLE, CSG_HB_NODE_TELE_HEAD, "h2");
	hb_attr(&w, CSG_HB_NODE_TELE_TITLE, "class", "card-title");
	hb_text(&w, CSG_HB_NODE_TELE_TITLE, "Smoke Telemetry");
	hb_elem_id(&w, CSG_HB_NODE_TELE_TAG, CSG_HB_NODE_TELE_HEAD, "span");
	hb_attr(&w, CSG_HB_NODE_TELE_TAG, "class", "hint tabular");
	hb_attr(&w, CSG_HB_NODE_TELE_TAG, "data-hb-el", "telemetry-tag");
	hb_text(&w, CSG_HB_NODE_TELE_TAG, "Live metrics");

	hb_elem_id(&w, CSG_HB_NODE_TELE_LIST, CSG_HB_NODE_TELE_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_TELE_LIST, "class", "telemetry-list");
	hb_attr(&w, CSG_HB_NODE_TELE_LIST, "data-hb-el", "telemetry-body");

	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Tokens Crunched", "0", "0% density", s->smoke_density_pct, "tele-fill-ember");
	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Cache Read Tokens", "0", "", 0u, "tele-fill-indigo");
	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Puff Rate", "0 tok/s", "", 0u, "tele-fill-rose");
	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Rotation Frequency", "0.00 passes/min", "", 0u, "tele-fill-indigo");
	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Collective Conscious", "0%", "Idle", s->cc_pct, "tele-fill-emerald");
	hb_emit_telemetry_row(&w, CSG_HB_NODE_TELE_LIST, "Collected Ash Level", "0%", "Fresh", s->ash_pct, "tele-fill-ash");

	/* Members & Rotation card */
	hb_elem_id(&w, CSG_HB_NODE_MEMBERS_CARD, CSG_HB_NODE_OVERVIEW_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_MEMBERS_CARD, "class", "hb-card members-card");
	hb_attr(&w, CSG_HB_NODE_MEMBERS_CARD, "aria-label", "Members and Rotation");

	hb_elem_id(&w, CSG_HB_NODE_MEMBERS_HEAD, CSG_HB_NODE_MEMBERS_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_MEMBERS_HEAD, "class", "card-head");
	hb_elem_id(&w, CSG_HB_NODE_MEMBERS_TITLE, CSG_HB_NODE_MEMBERS_HEAD, "h2");
	hb_attr(&w, CSG_HB_NODE_MEMBERS_TITLE, "class", "card-title");
	hb_text(&w, CSG_HB_NODE_MEMBERS_TITLE, "Members & Rotation");
	hb_elem_id(&w, CSG_HB_NODE_SEATS_COUNT, CSG_HB_NODE_MEMBERS_HEAD, "span");
	hb_attr(&w, CSG_HB_NODE_SEATS_COUNT, "class", "hb-badge tabular");
	hb_attr(&w, CSG_HB_NODE_SEATS_COUNT, "data-hb-el", "seats-count");
	hb_text(&w, CSG_HB_NODE_SEATS_COUNT, "6");

	hb_elem_id(&w, CSG_HB_NODE_SEATS_LIST, CSG_HB_NODE_MEMBERS_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_SEATS_LIST, "class", "seats-list");
	hb_attr(&w, CSG_HB_NODE_SEATS_LIST, "data-hb-el", "seats-list");
	hb_attr(&w, CSG_HB_NODE_SEATS_LIST, "role", "list");
	for (i = 0u; i < CSG_HOTBOX_DEFAULT_SEAT_COUNT; ++i) {
		hb_emit_seat_row(&w, CSG_HB_NODE_SEATS_LIST, &k_default_seats[i], i == 0u, i == 1u);
	}

	/* Target Bar footer */
	hb_elem_id(&w, CSG_HB_NODE_TARGET_FOOTER, CSG_HB_NODE_OVERVIEW_STACK, "footer");
	hb_attr(&w, CSG_HB_NODE_TARGET_FOOTER, "class", "hb-card target-footer");
	hb_attr(&w, CSG_HB_NODE_TARGET_FOOTER, "aria-label", "Target Bar");

	hb_elem_id(&w, CSG_HB_NODE_TARGET_TOP, CSG_HB_NODE_TARGET_FOOTER, "div");
	hb_attr(&w, CSG_HB_NODE_TARGET_TOP, "class", "target-footer-top");
	hb_elem_id(&w, CSG_HB_NODE_TARGET_INFO, CSG_HB_NODE_TARGET_TOP, "div");
	hb_attr(&w, CSG_HB_NODE_TARGET_INFO, "class", "target-footer-info");
	hb_elem_id(&w, CSG_HB_NODE_TARGET_KICKER, CSG_HB_NODE_TARGET_INFO, "span");
	hb_attr(&w, CSG_HB_NODE_TARGET_KICKER, "class", "target-kicker");
	hb_text(&w, CSG_HB_NODE_TARGET_KICKER, "TARGET BAR");
	hb_elem_id(&w, CSG_HB_NODE_TARGET_LABEL, CSG_HB_NODE_TARGET_INFO, "span");
	hb_attr(&w, CSG_HB_NODE_TARGET_LABEL, "class", "target-label");
	hb_attr(&w, CSG_HB_NODE_TARGET_LABEL, "data-hb-el", "target-label");
	hb_text(&w, CSG_HB_NODE_TARGET_LABEL, (s->target_label && s->target_label[0]) ? s->target_label : "Target Bar");

	hb_elem_id(&w, CSG_HB_NODE_TARGET_PILLS, CSG_HB_NODE_TARGET_TOP, "div");
	hb_attr(&w, CSG_HB_NODE_TARGET_PILLS, "class", "bar-pills");
	hb_attr(&w, CSG_HB_NODE_TARGET_PILLS, "data-hb-el", "target-pills");
	hb_attr(&w, CSG_HB_NODE_TARGET_PILLS, "role", "group");
	hb_attr(&w, CSG_HB_NODE_TARGET_PILLS, "aria-label", "Target Bar status");

	hb_elem_id(&w, CSG_HB_NODE_BAR_SHAME, CSG_HB_NODE_TARGET_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_BAR_SHAME, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BAR_SHAME, "class", s->bar_status == CSG_HB_BAR_SHAME ? "bar-pill active" : "bar-pill");
	hb_attr(&w, CSG_HB_NODE_BAR_SHAME, "data-bar-status", "shame");
	hb_text(&w, CSG_HB_NODE_BAR_SHAME, "Shame");

	hb_elem_id(&w, CSG_HB_NODE_BAR_GRINDING, CSG_HB_NODE_TARGET_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_BAR_GRINDING, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BAR_GRINDING, "class", s->bar_status == CSG_HB_BAR_GRINDING ? "bar-pill active" : "bar-pill");
	hb_attr(&w, CSG_HB_NODE_BAR_GRINDING, "data-bar-status", "grinding");
	hb_text(&w, CSG_HB_NODE_BAR_GRINDING, "Grinding");

	hb_elem_id(&w, CSG_HB_NODE_BAR_PROUD, CSG_HB_NODE_TARGET_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_BAR_PROUD, "type", "button");
	hb_attr(&w, CSG_HB_NODE_BAR_PROUD, "class", s->bar_status == CSG_HB_BAR_PROUD ? "bar-pill active" : "bar-pill");
	hb_attr(&w, CSG_HB_NODE_BAR_PROUD, "data-bar-status", "proud");
	hb_text(&w, CSG_HB_NODE_BAR_PROUD, "Proud");

	hb_elem_id(&w, CSG_HB_NODE_TARGET_BODY, CSG_HB_NODE_TARGET_FOOTER, "div");
	hb_attr(&w, CSG_HB_NODE_TARGET_BODY, "class", "target-bar-body");
	hb_attr(&w, CSG_HB_NODE_TARGET_BODY, "data-hb-el", "target-bar-body");
	{
		uint16_t b1 = hb_elem(&w, CSG_HB_NODE_TARGET_BODY, "div");
		uint16_t k1 = hb_elem(&w, b1, "div");
		uint16_t v1 = hb_elem(&w, b1, "div");
		uint16_t b2 = hb_elem(&w, CSG_HB_NODE_TARGET_BODY, "div");
		uint16_t k2 = hb_elem(&w, b2, "div");
		uint16_t v2 = hb_elem(&w, b2, "div");
		hb_attr(&w, b1, "class", "metric-box");
		hb_attr(&w, k1, "class", "metric-k");
		hb_text(&w, k1, "Current");
		hb_attr(&w, v1, "class", "metric-v");
		hb_text(&w, v1, (s->target_current && s->target_current[0]) ? s->target_current : "-");
		hb_attr(&w, b2, "class", "metric-box");
		hb_attr(&w, k2, "class", "metric-k");
		hb_text(&w, k2, "Target");
		hb_attr(&w, v2, "class", "metric-v");
		hb_text(&w, v2, (s->target_target && s->target_target[0]) ? s->target_target : "-");
	}

	hb_elem_id(&w, CSG_HB_NODE_SESH_STRIP, CSG_HB_NODE_TARGET_FOOTER, "div");
	hb_attr(&w, CSG_HB_NODE_SESH_STRIP, "class", "sesh-strip tabular");
	hb_attr(&w, CSG_HB_NODE_SESH_STRIP, "data-hb-el", "sesh-strip");
	{
		uint16_t st1 = hb_elem(&w, CSG_HB_NODE_SESH_STRIP, "span");
		uint16_t sd  = hb_elem(&w, st1, "strong");
		uint16_t st2 = hb_elem(&w, CSG_HB_NODE_SESH_STRIP, "span");
		uint16_t jc  = hb_elem(&w, st2, "strong");
		uint16_t st3 = hb_elem(&w, CSG_HB_NODE_SESH_STRIP, "span");
		uint16_t ec  = hb_elem(&w, st3, "strong");
		hb_attr(&w, st1, "class", "sesh-stat");
		hb_text(&w, st1, "Sesh: ");
		hb_attr(&w, sd, "data-hb-el", "sesh-duration");
		hb_text(&w, sd, "0s");
		hb_attr(&w, st2, "class", "sesh-stat");
		hb_text(&w, st2, "Johns: ");
		hb_text(&w, jc, "0");
		hb_attr(&w, st3, "class", "sesh-stat");
		hb_text(&w, st3, "Entries: ");
		hb_u32_to_str(s->entry_count, num_buf, sizeof(num_buf));
		hb_text(&w, ec, num_buf);
	}

	/* Board tab */
	hb_elem_id(&w, CSG_HB_NODE_PANEL_BOARD, CSG_HB_NODE_MAIN, "section");
	hb_attr(&w, CSG_HB_NODE_PANEL_BOARD, "class", s->active_tab == CSG_HB_TAB_BOARD ? "tab-body active" : "tab-body");
	hb_attr(&w, CSG_HB_NODE_PANEL_BOARD, "data-hb-panel", "board");
	hb_attr(&w, CSG_HB_NODE_PANEL_BOARD, "role", "tabpanel");

	hb_elem_id(&w, CSG_HB_NODE_BOARD_TOOLBAR, CSG_HB_NODE_PANEL_BOARD, "div");
	hb_attr(&w, CSG_HB_NODE_BOARD_TOOLBAR, "class", "board-toolbar");
	hb_elem_id(&w, CSG_HB_NODE_FILTER_PILLS, CSG_HB_NODE_BOARD_TOOLBAR, "div");
	hb_attr(&w, CSG_HB_NODE_FILTER_PILLS, "class", "filter-pills");
	hb_attr(&w, CSG_HB_NODE_FILTER_PILLS, "data-hb-el", "filter-pills");
	hb_attr(&w, CSG_HB_NODE_FILTER_PILLS, "role", "group");
	hb_attr(&w, CSG_HB_NODE_FILTER_PILLS, "aria-label", "Filter entries");

	hb_elem_id(&w, CSG_HB_NODE_FILTER_ALL, CSG_HB_NODE_FILTER_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_ALL, "type", "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_ALL, "class", "filter-pill active");
	hb_attr(&w, CSG_HB_NODE_FILTER_ALL, "data-filter", "all");
	hb_text(&w, CSG_HB_NODE_FILTER_ALL, "All");

	hb_elem_id(&w, CSG_HB_NODE_FILTER_JOAJ, CSG_HB_NODE_FILTER_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOAJ, "type", "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOAJ, "class", "filter-pill");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOAJ, "data-filter", "john-of-all-johns");
	hb_text(&w, CSG_HB_NODE_FILTER_JOAJ, "John of all Johns");

	hb_elem_id(&w, CSG_HB_NODE_FILTER_JOHN, CSG_HB_NODE_FILTER_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOHN, "type", "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOHN, "class", "filter-pill");
	hb_attr(&w, CSG_HB_NODE_FILTER_JOHN, "data-filter", "john");
	hb_text(&w, CSG_HB_NODE_FILTER_JOHN, "Johns");

	hb_elem_id(&w, CSG_HB_NODE_FILTER_IDEA, CSG_HB_NODE_FILTER_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_IDEA, "type", "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_IDEA, "class", "filter-pill");
	hb_attr(&w, CSG_HB_NODE_FILTER_IDEA, "data-filter", "idea");
	hb_text(&w, CSG_HB_NODE_FILTER_IDEA, "Ideas");

	hb_elem_id(&w, CSG_HB_NODE_FILTER_DISPATCH, CSG_HB_NODE_FILTER_PILLS, "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_DISPATCH, "type", "button");
	hb_attr(&w, CSG_HB_NODE_FILTER_DISPATCH, "class", "filter-pill");
	hb_attr(&w, CSG_HB_NODE_FILTER_DISPATCH, "data-filter", "dispatch");
	hb_text(&w, CSG_HB_NODE_FILTER_DISPATCH, "Dispatches");

	hb_elem_id(&w, CSG_HB_NODE_FEED, CSG_HB_NODE_PANEL_BOARD, "div");
	hb_attr(&w, CSG_HB_NODE_FEED, "class", "hb-feed");
	hb_attr(&w, CSG_HB_NODE_FEED, "data-hb-el", "feed");
	hb_attr(&w, CSG_HB_NODE_FEED, "aria-live", "polite");
	{
		uint16_t empty_p = hb_elem(&w, CSG_HB_NODE_FEED, "p");
		hb_attr(&w, empty_p, "class", "empty-note");
		hb_text(&w, empty_p, "No board entries or swarm messages yet.");
	}

	hb_elem_id(&w, CSG_HB_NODE_COMPOSER, CSG_HB_NODE_PANEL_BOARD, "form");
	hb_attr(&w, CSG_HB_NODE_COMPOSER, "class", "hb-composer");
	hb_attr(&w, CSG_HB_NODE_COMPOSER, "data-hb-el", "composer");
	hb_attr(&w, CSG_HB_NODE_COMPOSER, "autocomplete", "off");

	hb_elem_id(&w, CSG_HB_NODE_COMPOSER_ROW1, CSG_HB_NODE_COMPOSER, "div");
	hb_attr(&w, CSG_HB_NODE_COMPOSER_ROW1, "class", "composer-row");

	hb_elem_id(&w, CSG_HB_NODE_COMP_SEAT, CSG_HB_NODE_COMPOSER_ROW1, "select");
	hb_attr(&w, CSG_HB_NODE_COMP_SEAT, "data-hb-el", "comp-seat");
	hb_attr(&w, CSG_HB_NODE_COMP_SEAT, "aria-label", "Seat");
	for (i = 0u; i < CSG_HOTBOX_DEFAULT_SEAT_COUNT; ++i) {
		hb_emit_select_option(&w, CSG_HB_NODE_COMP_SEAT,
		                      k_default_seats[i].name, k_default_seats[i].name,
		                      strcmp(k_default_seats[i].name, holder) == 0);
	}

	hb_elem_id(&w, CSG_HB_NODE_COMP_KIND, CSG_HB_NODE_COMPOSER_ROW1, "select");
	hb_attr(&w, CSG_HB_NODE_COMP_KIND, "data-hb-el", "comp-kind");
	hb_attr(&w, CSG_HB_NODE_COMP_KIND, "aria-label", "Entry kind");
	hb_emit_select_option(&w, CSG_HB_NODE_COMP_KIND, "idea", "idea", true);
	hb_emit_select_option(&w, CSG_HB_NODE_COMP_KIND, "john", "john", false);
	hb_emit_select_option(&w, CSG_HB_NODE_COMP_KIND, "john-of-all-johns", "john-of-all-johns", false);
	hb_emit_select_option(&w, CSG_HB_NODE_COMP_KIND, "note", "note", false);
	hb_emit_select_option(&w, CSG_HB_NODE_COMP_KIND, "dispatch", "dispatch", false);

	hb_elem_id(&w, CSG_HB_NODE_COMP_TITLE, CSG_HB_NODE_COMPOSER_ROW1, "input");
	hb_attr(&w, CSG_HB_NODE_COMP_TITLE, "type", "text");
	hb_attr(&w, CSG_HB_NODE_COMP_TITLE, "data-hb-el", "comp-title");
	hb_attr(&w, CSG_HB_NODE_COMP_TITLE, "placeholder", "Headline (optional)");
	hb_attr(&w, CSG_HB_NODE_COMP_TITLE, "aria-label", "Entry headline");
	hb_attr(&w, CSG_HB_NODE_COMP_TITLE, "maxlength", "120");

	hb_elem_id(&w, CSG_HB_NODE_COMPOSER_ROW2, CSG_HB_NODE_COMPOSER, "div");
	hb_attr(&w, CSG_HB_NODE_COMPOSER_ROW2, "class", "composer-row");
	hb_elem_id(&w, CSG_HB_NODE_COMP_TEXT, CSG_HB_NODE_COMPOSER_ROW2, "textarea");
	hb_attr(&w, CSG_HB_NODE_COMP_TEXT, "rows", "2");
	hb_attr(&w, CSG_HB_NODE_COMP_TEXT, "data-hb-el", "comp-text");
	hb_attr(&w, CSG_HB_NODE_COMP_TEXT, "placeholder", "Drop a john, idea, note, or dispatch...");
	hb_attr(&w, CSG_HB_NODE_COMP_TEXT, "aria-label", "Entry text");
	hb_attr(&w, CSG_HB_NODE_COMP_TEXT, "required", "required");
	hb_elem_id(&w, CSG_HB_NODE_COMP_SUBMIT, CSG_HB_NODE_COMPOSER_ROW2, "button");
	hb_attr(&w, CSG_HB_NODE_COMP_SUBMIT, "type", "submit");
	hb_attr(&w, CSG_HB_NODE_COMP_SUBMIT, "class", "hb-btn btn-ember");
	hb_text(&w, CSG_HB_NODE_COMP_SUBMIT, "Post");

	/* Notes tab */
	hb_elem_id(&w, CSG_HB_NODE_PANEL_NOTES, CSG_HB_NODE_MAIN, "section");
	hb_attr(&w, CSG_HB_NODE_PANEL_NOTES, "class", s->active_tab == CSG_HB_TAB_NOTES ? "tab-body active" : "tab-body");
	hb_attr(&w, CSG_HB_NODE_PANEL_NOTES, "data-hb-panel", "notes");
	hb_attr(&w, CSG_HB_NODE_PANEL_NOTES, "role", "tabpanel");

	hb_elem_id(&w, CSG_HB_NODE_NOTES_STACK, CSG_HB_NODE_PANEL_NOTES, "div");
	hb_attr(&w, CSG_HB_NODE_NOTES_STACK, "class", "notes-stack");

	hb_elem_id(&w, CSG_HB_NODE_NOTES_EMPTY, CSG_HB_NODE_NOTES_STACK, "p");
	hb_attr(&w, CSG_HB_NODE_NOTES_EMPTY, "class", "empty-note notes-empty");
	hb_attr(&w, CSG_HB_NODE_NOTES_EMPTY, "data-hb-el", "notes-empty");
	hb_text(&w, CSG_HB_NODE_NOTES_EMPTY, "No notes yet.");

	hb_elem_id(&w, CSG_HB_NODE_SPOTLIGHT_CARD, CSG_HB_NODE_NOTES_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_CARD, "class", "hb-card spotlight-card");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_CARD, "aria-label", "John of all Johns Spotlight");
	hb_elem_id(&w, CSG_HB_NODE_SPOTLIGHT_HEAD, CSG_HB_NODE_SPOTLIGHT_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_HEAD, "class", "card-head");
	hb_elem_id(&w, CSG_HB_NODE_SPOTLIGHT_TITLE, CSG_HB_NODE_SPOTLIGHT_HEAD, "h2");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_TITLE, "class", "card-title");
	hb_text(&w, CSG_HB_NODE_SPOTLIGHT_TITLE, "John of all Johns");
	hb_elem_id(&w, CSG_HB_NODE_SPOTLIGHT_COUNT, CSG_HB_NODE_SPOTLIGHT_HEAD, "span");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_COUNT, "class", "hb-badge badge-ember tabular");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_COUNT, "data-hb-el", "spotlight-count");
	hb_text(&w, CSG_HB_NODE_SPOTLIGHT_COUNT, "0");
	hb_elem_id(&w, CSG_HB_NODE_SPOTLIGHT_BODY, CSG_HB_NODE_SPOTLIGHT_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_BODY, "class", "spotlight-body");
	hb_attr(&w, CSG_HB_NODE_SPOTLIGHT_BODY, "data-hb-el", "spotlight-body");
	{
		uint16_t sp_empty = hb_elem(&w, CSG_HB_NODE_SPOTLIGHT_BODY, "p");
		hb_attr(&w, sp_empty, "class", "empty-note");
		hb_text(&w, sp_empty, "No John of all Johns crowned yet. Crown a breakthrough on the Board tab.");
	}

	hb_elem_id(&w, CSG_HB_NODE_JOHNS_CARD, CSG_HB_NODE_NOTES_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_JOHNS_CARD, "class", "hb-card");
	hb_attr(&w, CSG_HB_NODE_JOHNS_CARD, "aria-label", "Whipped-Out Johns");
	hb_elem_id(&w, CSG_HB_NODE_JOHNS_HEAD, CSG_HB_NODE_JOHNS_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_JOHNS_HEAD, "class", "card-head");
	hb_elem_id(&w, CSG_HB_NODE_JOHNS_TITLE, CSG_HB_NODE_JOHNS_HEAD, "h2");
	hb_attr(&w, CSG_HB_NODE_JOHNS_TITLE, "class", "card-title");
	hb_text(&w, CSG_HB_NODE_JOHNS_TITLE, "Whipped-Out Johns");
	hb_elem_id(&w, CSG_HB_NODE_JOHNS_COUNT, CSG_HB_NODE_JOHNS_HEAD, "span");
	hb_attr(&w, CSG_HB_NODE_JOHNS_COUNT, "class", "hb-badge tabular");
	hb_attr(&w, CSG_HB_NODE_JOHNS_COUNT, "data-hb-el", "johns-count");
	hb_text(&w, CSG_HB_NODE_JOHNS_COUNT, "0");
	hb_elem_id(&w, CSG_HB_NODE_JOHNS_LIST, CSG_HB_NODE_JOHNS_CARD, "div");
	hb_attr(&w, CSG_HB_NODE_JOHNS_LIST, "class", "compact-list");
	hb_attr(&w, CSG_HB_NODE_JOHNS_LIST, "data-hb-el", "johns-list");
	{
		uint16_t jl_empty = hb_elem(&w, CSG_HB_NODE_JOHNS_LIST, "p");
		hb_attr(&w, jl_empty, "class", "empty-note");
		hb_text(&w, jl_empty, "No johns whipped out yet.");
	}

	hb_elem_id(&w, CSG_HB_NODE_DRE_CARD, CSG_HB_NODE_NOTES_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_DRE_CARD, "class", "hb-card");
	hb_attr(&w, CSG_HB_NODE_DRE_CARD, "aria-label", "dre Structured Notes");
	{
		uint16_t dh = hb_elem(&w, CSG_HB_NODE_DRE_CARD, "div");
		uint16_t dt = hb_elem(&w, dh, "h2");
		uint16_t dc = hb_elem(&w, dh, "span");
		uint16_t dl = hb_elem(&w, CSG_HB_NODE_DRE_CARD, "div");
		uint16_t de = hb_elem(&w, dl, "p");
		hb_attr(&w, dh, "class", "card-head");
		hb_attr(&w, dt, "class", "card-title");
		hb_text(&w, dt, "dre's Structured Notes");
		hb_attr(&w, dc, "class", "hb-badge tabular");
		hb_attr(&w, dc, "data-hb-el", "dre-notes-count");
		hb_text(&w, dc, "0");
		hb_attr(&w, dl, "class", "compact-list");
		hb_attr(&w, dl, "data-hb-el", "dre-notes-list");
		hb_attr(&w, de, "class", "empty-note");
		hb_text(&w, de, "No structured notes from dre yet.");
	}

	hb_elem_id(&w, CSG_HB_NODE_SPURTS_CARD, CSG_HB_NODE_NOTES_STACK, "section");
	hb_attr(&w, CSG_HB_NODE_SPURTS_CARD, "class", "hb-card");
	hb_attr(&w, CSG_HB_NODE_SPURTS_CARD, "aria-label", "Swarm Spurts");
	{
		uint16_t sh = hb_elem(&w, CSG_HB_NODE_SPURTS_CARD, "div");
		uint16_t st_title = hb_elem(&w, sh, "h2");
		uint16_t sc = hb_elem(&w, sh, "span");
		uint16_t sw = hb_elem(&w, CSG_HB_NODE_SPURTS_CARD, "div");
		uint16_t se = hb_elem(&w, sw, "p");
		hb_attr(&w, sh, "class", "card-head");
		hb_attr(&w, st_title, "class", "card-title");
		hb_text(&w, st_title, "Swarm Spurts");
		hb_attr(&w, sc, "class", "hb-badge tabular");
		hb_attr(&w, sc, "data-hb-el", "spurts-count");
		hb_text(&w, sc, "0");
		hb_attr(&w, sw, "class", "table-wrap");
		hb_attr(&w, sw, "data-hb-el", "spurts-wrap");
		hb_attr(&w, se, "class", "empty-note");
		hb_text(&w, se, "No Swarm Spurts dispatched yet.");
	}

	hb_elem_id(&w, CSG_HB_NODE_JSON_DETAILS, CSG_HB_NODE_NOTES_STACK, "details");
	hb_attr(&w, CSG_HB_NODE_JSON_DETAILS, "class", "hb-card json-details");
	hb_attr(&w, CSG_HB_NODE_JSON_DETAILS, "data-hb-el", "json-details");
	hb_elem_id(&w, CSG_HB_NODE_JSON_SUMMARY, CSG_HB_NODE_JSON_DETAILS, "summary");
	hb_attr(&w, CSG_HB_NODE_JSON_SUMMARY, "class", "json-summary");
	{
		uint16_t jt = hb_elem(&w, CSG_HB_NODE_JSON_SUMMARY, "span");
		uint16_t jb = hb_elem(&w, CSG_HB_NODE_JSON_SUMMARY, "button");
		hb_attr(&w, jt, "class", "card-title");
		hb_text(&w, jt, "JSON Internals");
		hb_attr(&w, jb, "type", "button");
		hb_attr(&w, jb, "class", "hb-btn sm");
		hb_attr(&w, jb, "data-hb-el", "btn-copy-json");
		hb_text(&w, jb, "Copy JSON");
	}
	hb_elem_id(&w, CSG_HB_NODE_JSON_PRE, CSG_HB_NODE_JSON_DETAILS, "pre");
	hb_attr(&w, CSG_HB_NODE_JSON_PRE, "class", "json-pre");
	hb_attr(&w, CSG_HB_NODE_JSON_PRE, "data-hb-el", "json-pre");
	{
		uint16_t jc = hb_elem(&w, CSG_HB_NODE_JSON_PRE, "code");
		hb_text(&w, jc, "{}");
	}

	return w.overflow ? 0u : w.len;
}

static bool hb_is_ascii_space(unsigned char c) {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n';
}

static unsigned char hb_ascii_lower(unsigned char c) {
	if (c >= 'A' && c <= 'Z') return (unsigned char)(c + ('a' - 'A'));
	return c;
}

static void hb_trim_bounds(const char *s, const char **out_start, size_t *out_len) {
	size_t start = 0u;
	size_t end;
	if (!s) {
		*out_start = "";
		*out_len = 0u;
		return;
	}
	end = strlen(s);
	while (start < end && hb_is_ascii_space((unsigned char)s[start])) start++;
	while (end > start && hb_is_ascii_space((unsigned char)s[end - 1u])) end--;
	*out_start = s + start;
	*out_len = end - start;
}

static bool hb_str_eq_ci_slice(const char *a, size_t a_len, const char *b, size_t b_len) {
	size_t i;
	if (a_len != b_len) return false;
	for (i = 0u; i < a_len; ++i) {
		if (hb_ascii_lower((unsigned char)a[i]) != hb_ascii_lower((unsigned char)b[i])) {
			return false;
		}
	}
	return true;
}

static bool hb_is_seat_allowed_ci(
	const csg_hotbox_seat_desc_t *seats,
	size_t                        seat_count,
	const char                   *name,
	size_t                        name_len
) {
	size_t i;
	if (!seats || seat_count == 0u || !name || name_len == 0u) return false;
	for (i = 0u; i < seat_count; ++i) {
		const char *s_start;
		size_t s_len;
		hb_trim_bounds(seats[i].name, &s_start, &s_len);
		if (s_len > 0u && hb_str_eq_ci_slice(s_start, s_len, name, name_len)) {
			return true;
		}
	}
	return false;
}

static bool hb_is_mention_char(unsigned char c) {
	return (c >= 'a' && c <= 'z') ||
	       (c >= 'A' && c <= 'Z') ||
	       (c >= '0' && c <= '9') ||
	       c == '_' || c == '-';
}

bool csg_uikit_hotbox_message_allowed(
	const csg_hotbox_seat_desc_t *seats,
	size_t                        seat_count,
	const char                   *author,
	const char                   *text
) {
	const char *a_start;
	size_t a_len;
	if (!seats || seat_count == 0u) return false;
	hb_trim_bounds(author, &a_start, &a_len);
	if (a_len == 0u) return false;
	if (!hb_is_seat_allowed_ci(seats, seat_count, a_start, a_len)) return false;
	if (hb_str_eq_ci_slice(a_start, a_len, "coordinator", 11u)) {
		const char *t_start;
		size_t t_len;
		hb_trim_bounds(text, &t_start, &t_len);
		if (t_len > 1u && t_start[0] == '@' && hb_is_mention_char((unsigned char)t_start[1])) {
			size_t m_len = 1u;
			while (m_len < t_len && hb_is_mention_char((unsigned char)t_start[m_len])) {
				m_len++;
			}
			if (!hb_is_seat_allowed_ci(seats, seat_count, t_start + 1u, m_len - 1u)) {
				return false;
			}
		}
	}
	return true;
}

uint32_t csg_uikit_hotbox_emit_default_patch(uint8_t *out_buf, uint32_t out_cap) {
	csg_hotbox_state_t st;
	csg_uikit_hotbox_state_init(&st);
	return csg_uikit_hotbox_emit_patch(&st, out_buf, out_cap);
}

#ifdef CSG_WASM
static uint8_t g_hb_wasm_patch_buf[CSG_HOTBOX_PATCH_BUF_CAP];

__attribute__((export_name("csg_wasm_hotbox_patch_ptr")))
const uint8_t *csg_wasm_hotbox_patch_ptr(void) {
	return g_hb_wasm_patch_buf;
}

__attribute__((export_name("csg_wasm_hotbox_patch_cap")))
uint32_t csg_wasm_hotbox_patch_cap(void) {
	return (uint32_t)sizeof(g_hb_wasm_patch_buf);
}

__attribute__((export_name("csg_wasm_hotbox_emit_default_patch")))
uint32_t csg_wasm_hotbox_emit_default_patch(void) {
	return csg_uikit_hotbox_emit_default_patch(
		g_hb_wasm_patch_buf, (uint32_t)sizeof(g_hb_wasm_patch_buf)
	);
}

__attribute__((export_name("csg_wasm_hotbox_emit_tab_patch")))
uint32_t csg_wasm_hotbox_emit_tab_patch(
	uint32_t tab_code,
	uint32_t round,
	uint32_t is_dark,
	uint32_t holding_ctx,
	uint32_t puff_count,
	uint32_t bar_status
) {
	csg_hotbox_state_t st;
	csg_uikit_hotbox_state_init(&st);
	if (tab_code == 1u) st.active_tab = CSG_HB_TAB_BOARD;
	else if (tab_code == 2u) st.active_tab = CSG_HB_TAB_NOTES;
	else st.active_tab = CSG_HB_TAB_OVERVIEW;
	st.round           = round > 0u ? round : 1u;
	st.theme           = is_dark ? CSG_HB_THEME_DARK : CSG_HB_THEME_LIGHT;
	st.holding_context = (holding_ctx != 0u);
	st.puff_count      = puff_count;
	if (bar_status == 0u) st.bar_status = CSG_HB_BAR_SHAME;
	else if (bar_status == 2u) st.bar_status = CSG_HB_BAR_PROUD;
	else st.bar_status = CSG_HB_BAR_GRINDING;
	return csg_uikit_hotbox_emit_patch(
		&st, g_hb_wasm_patch_buf, (uint32_t)sizeof(g_hb_wasm_patch_buf)
	);
}
#endif
