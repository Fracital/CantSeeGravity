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
	{ CSG_QR_EV_COPY_ALL, "", "qr.copy_all_words" },
	{ CSG_QR_EV_SCAN,     "", "qr.start_scan" },
	{ CSG_QR_EV_REFRESH,  "", "qr.refresh_code" }
};

static const csg_uikit_node_t k_qr_nodes[] = {
	{ CSG_QR_NODE_ROOT, 0, "div", "root", "", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ CSG_QR_NODE_BACKDROP, CSG_QR_NODE_ROOT, "div", "modal-backdrop",
	  "fixed inset-0 animate-backdropFadeIn bg-black/25 z-[5000]", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ CSG_QR_NODE_DIALOG_TITLE, CSG_QR_NODE_ROOT, "h2", "qr-pairing-dialog-title",
	  "text-lg font-medium text-foreground", "Pair a new device",
	  675.5f, 213.0f, 136.38f, 24.0f, 0u, 0u },
	{ CSG_QR_NODE_MODAL, CSG_QR_NODE_ROOT, "div", "rc-pairing-modal",
	  "overflow-y-auto flex-1 min-h-0 flex flex-col gap-4", NULL,
	  675.5f, 253.0f, 478.0f, 517.0f, 0u, 0u },
	{ CSG_QR_NODE_QR_SECTION, CSG_QR_NODE_MODAL, "div", "rc-pairing-qr-section",
	  "flex flex-col items-center gap-3", NULL,
	  675.5f, 308.0f, 478.0f, 284.0f, 0u, 0u },
	{ CSG_QR_NODE_QR_HOST, CSG_QR_NODE_QR_SECTION, "div", "rc-pairing-qr-host",
	  "flex items-center justify-center rounded-lg border border-border bg-white p-3 w-60 aspect-square", NULL,
	  794.5f, 308.0f, 240.0f, 242.0f, 0u, 0u },
	{ CSG_QR_NODE_COPY_LINK_ROW, CSG_QR_NODE_QR_SECTION, "div", "rc-pairing-copy-link-row",
	  "w-full", NULL,
	  675.5f, 562.0f, 478.0f, 30.0f, 0u, 0u },
	{ CSG_QR_NODE_CODE_SLOT, CSG_QR_NODE_MODAL, "div", "rc-pairing-code-slot",
	  "w-full", NULL,
	  675.5f, 608.0f, 478.0f, 118.0f, 0u, 0u },
	{ CSG_QR_NODE_CODE_EXPIRY, CSG_QR_NODE_CODE_SLOT, "span", "rc-pairing-code-expiry",
	  "text-sm tabular-nums text-muted-foreground", "Expires in 5m",
	  1058.66f, 621.0f, 81.84f, 16.0f, 0u, 0u },
	{ CSG_QR_NODE_CODE, CSG_QR_NODE_CODE_SLOT, "div", "rc-pairing-code",
	  "font-mono text-3xl font-medium tracking-wider tabular-nums", "48219-73054",
	  688.5f, 645.0f, 452.0f, 32.0f, 0u, 0u },
	{ CSG_QR_NODE_COPY_CODE_BTN, CSG_QR_NODE_CODE_SLOT, "button", "rc-pairing-copy-code-button",
	  "agy-button agy-button-sm inline-flex items-center font-medium", "Copy code",
	  688.5f, 685.0f, 107.73f, 28.0f, CSG_QR_EV_COPY_ALL, (1u << 1) },
	{ CSG_QR_NODE_NEW_CODE_BTN, CSG_QR_NODE_CODE_SLOT, "button", "rc-pairing-new-code-button",
	  "agy-button agy-button-sm inline-flex items-center font-medium", "New code",
	  804.23f, 685.0f, 104.75f, 28.0f, CSG_QR_EV_REFRESH, (1u << 1) },
	{ CSG_QR_NODE_CODE_REPLACED_NOTE, CSG_QR_NODE_CODE_SLOT, "div", "rc-pairing-code-replaced-note",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_LOADING, CSG_QR_NODE_MODAL, "div", "rc-pairing-loading",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_INITIALIZING, CSG_QR_NODE_MODAL, "div", "rc-pairing-initializing",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_RETRY_BTN, CSG_QR_NODE_MODAL, "button", "rc-pairing-retry-button",
	  NULL, "Retry", 0.0f, 0.0f, 0.0f, 0.0f, CSG_QR_EV_SCAN, (1u << 1) },
	{ CSG_QR_NODE_ONE_TIME_WARNING, CSG_QR_NODE_MODAL, "div", "rc-pairing-one-time-warning",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_EXPIRED_BANNER, CSG_QR_NODE_MODAL, "div", "rc-pairing-expired-banner",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_GENERATE_NEW_BTN, CSG_QR_NODE_MODAL, "button", "rc-pairing-generate-new-code-button",
	  NULL, "Generate new code", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_ERROR, CSG_QR_NODE_MODAL, "div", "rc-pairing-error",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u }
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
