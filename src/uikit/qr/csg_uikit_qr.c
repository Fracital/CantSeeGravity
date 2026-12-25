#include "uikit/qr/csg_uikit_qr.h"

static const csg_uikit_token_t k_qr_tokens[] = {
	{ "--background",       "#070708" },
	{ "--card",             "#131317" },
	{ "--border",           "rgb(255 255 255 / 0.06)" },
	{ "--foreground",       "#FFFFFF" },
	{ "--muted-foreground", "#87888F" },
	{ "--primary",          "#2F71E3" }
};

static const csg_uikit_event_binding_t k_qr_events[] = {
	{ CSG_QR_EV_COPY_ALL, "click", "qr.copy_all_words" },
	{ CSG_QR_EV_SCAN,     "click", "qr.start_scan" },
	{ CSG_QR_EV_REFRESH,  "click", "qr.refresh_code" }
};

static const csg_uikit_node_t k_qr_nodes[] = {
	{ CSG_QR_NODE_ROOT, 0, "div", "csg-qr-surface-root", "csg-qr-root", NULL,
	  674.0f, 191.0f, 480.0f, 600.0f, 0u, 0u },
	{ CSG_QR_NODE_FRAME, CSG_QR_NODE_ROOT, "div", "csg-qr-frame", "csg-qr-frame", NULL,
	  794.0f, 255.0f, 240.0f, 240.0f, 0u, 0u },
	{ CSG_QR_NODE_SVG_HOST, CSG_QR_NODE_FRAME, "div", "csg-qr-svg-host", "csg-qr-svg-host", NULL,
	  806.0f, 267.0f, 216.0f, 216.0f, 0u, 0u },
	{ CSG_QR_NODE_STATUS_BADGE, CSG_QR_NODE_ROOT, "span", "csg-qr-status-badge", "csg-qr-status", "ready",
	  698.0f, 215.0f, 96.0f, 24.0f, 0u, 0u },
	{ CSG_QR_NODE_WORD_GRID, CSG_QR_NODE_ROOT, "div", "csg-qr-word-grid", "csg-qr-words", NULL,
	  698.0f, 515.0f, 432.0f, 180.0f, 0u, 0u },
	{ CSG_QR_NODE_COPY_ALL_BTN, CSG_QR_NODE_ROOT, "button", "csg-qr-copy-all", "csg-qr-btn", "Copy all",
	  698.0f, 715.0f, 136.0f, 36.0f, CSG_QR_EV_COPY_ALL, (1u << 1) },
	{ CSG_QR_NODE_SCAN_BTN, CSG_QR_NODE_ROOT, "button", "csg-qr-scan-btn", "csg-qr-btn", "Scan QR",
	  846.0f, 715.0f, 136.0f, 36.0f, CSG_QR_EV_SCAN, (1u << 1) },
	{ CSG_QR_NODE_REFRESH_BTN, CSG_QR_NODE_ROOT, "button", "csg-qr-refresh-btn", "csg-qr-btn", "Refresh",
	  994.0f, 715.0f, 136.0f, 36.0f, CSG_QR_EV_REFRESH, (1u << 1) }
};

static const csg_uikit_surface_t k_qr_surface = {
	"qr",
	k_qr_nodes,
	sizeof(k_qr_nodes) / sizeof(k_qr_nodes[0]),
	k_qr_tokens,
	sizeof(k_qr_tokens) / sizeof(k_qr_tokens[0]),
	k_qr_events,
	sizeof(k_qr_events) / sizeof(k_qr_events[0])
};

const csg_uikit_surface_t *csg_uikit_qr_surface(void) {
	return &k_qr_surface;
}
