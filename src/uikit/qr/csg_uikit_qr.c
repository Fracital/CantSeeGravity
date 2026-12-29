#include "uikit/qr/csg_uikit_qr.h"
#include "web/csg_vdom.h"

#include <string.h>

#define QR_EV_MASK_CLICK (1u << 1)

#define QR_BTN_PRIMARY_CLS \
	"agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5"

#define QR_BTN_SECONDARY_CLS \
	"agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5"

#define QR_BTN_ICON_CLS \
	"agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 rounded-md"

#define QR_WORD_BTN_CLS \
	"flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-muted text-foreground hover:bg-secondary text-sm font-mono cursor-pointer transition-colors"

static const char k_icon_copy_svg[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z\"/></svg>";

static const char k_icon_check_svg[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z\"/></svg>";

static const char k_icon_close_svg[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\">"
	"<path d=\"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z\"></path></svg>";

/* Preserved 20-node pairing descriptor (verified by test_uikit_qr.c). */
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
	  688.5f, 685.0f, 107.73f, 28.0f, CSG_QR_EV_COPY_ALL, QR_EV_MASK_CLICK },
	{ CSG_QR_NODE_NEW_CODE_BTN, CSG_QR_NODE_CODE_SLOT, "button", "rc-pairing-new-code-button",
	  "agy-button agy-button-sm inline-flex items-center font-medium", "New code",
	  804.23f, 685.0f, 104.75f, 28.0f, CSG_QR_EV_REFRESH, QR_EV_MASK_CLICK },
	{ CSG_QR_NODE_CODE_REPLACED_NOTE, CSG_QR_NODE_CODE_SLOT, "div", "rc-pairing-code-replaced-note",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_LOADING, CSG_QR_NODE_MODAL, "div", "rc-pairing-loading",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_INITIALIZING, CSG_QR_NODE_MODAL, "div", "rc-pairing-initializing",
	  NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QR_NODE_RETRY_BTN, CSG_QR_NODE_MODAL, "button", "rc-pairing-retry-button",
	  NULL, "Retry", 0.0f, 0.0f, 0.0f, 0.0f, CSG_QR_EV_SCAN, QR_EV_MASK_CLICK },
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

/* Full QR Sync Enrollment & Scanner Modal surface descriptor. */
static const csg_uikit_event_binding_t k_qr_modal_events[] = {
	{ CSG_QR_EV_COPY_ALL,     "click", "qr.copy_all_words" },
	{ CSG_QR_EV_SCAN,         "click", "qr.start_scan" },
	{ CSG_QR_EV_REFRESH,      "click", "qr.refresh_code" },
	{ CSG_QR_EV_CLOSE,        "click", "qr.close" },
	{ CSG_QR_EV_TAB_PRESENT,  "click", "qr.tab_present" },
	{ CSG_QR_EV_TOGGLE_WORDS, "click", "qr.toggle_words" },
	{ CSG_QR_EV_CAPTURE,      "click", "qr.capture_frame" },
	{ CSG_QR_EV_SUBMIT_RAW,   "click", "qr.submit_raw" }
};

static const csg_uikit_node_t k_qr_modal_nodes[] = {
	{ CSG_QRM_NODE_ROOT, 0u, "div", "qr-sync-modal", NULL, NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ CSG_QRM_NODE_BACKDROP, CSG_QRM_NODE_ROOT, "div", "qr-sync-backdrop",
	  "fixed inset-0 animate-backdropFadeIn bg-black/50 z-[5000]", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, CSG_QR_EV_CLOSE, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_POSITIONER, CSG_QRM_NODE_ROOT, "div", "qr-sync-positioner",
	  "flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0 pointer-events-none", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ CSG_QRM_NODE_FRAME, CSG_QRM_NODE_POSITIONER, "div", "qr-sync-frame",
	  "agy-dialog relative pointer-events-auto shadow-2xl max-h-full bg-card border border-card-border rounded-2xl flex flex-col outline-none w-full p-5 max-w-lg animate-modalScaleIn", NULL,
	  658.5f, 200.0f, 512.0f, 540.0f, 0u, 0u },
	{ CSG_QRM_NODE_HEADER, CSG_QRM_NODE_FRAME, "div", "qr-sync-header",
	  "flex items-center mb-4 justify-between gap-2", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_TITLE, CSG_QRM_NODE_HEADER, "h2", "qr-sync-title",
	  "text-lg font-medium text-foreground", "Link Device with Sync Chain",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_HEADER_BTNS, CSG_QRM_NODE_HEADER, "div", NULL,
	  "flex items-center gap-1 shrink-0", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_COPY_ALL_BTN, CSG_QRM_NODE_HEADER_BTNS, "button", "qr-copy-all-words",
	  QR_BTN_ICON_CLS, NULL,
	  0.0f, 0.0f, 28.0f, 28.0f, CSG_QR_EV_COPY_ALL, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_CLOSE_BTN, CSG_QRM_NODE_HEADER_BTNS, "button", "qr-sync-close",
	  QR_BTN_ICON_CLS, NULL,
	  0.0f, 0.0f, 28.0f, 28.0f, CSG_QR_EV_CLOSE, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_BODY, CSG_QRM_NODE_FRAME, "div", NULL,
	  "overflow-y-auto flex-1 min-h-0", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_TABLIST, CSG_QRM_NODE_BODY, "div", NULL,
	  "flex items-center gap-2 mb-3", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_TAB_PRESENT, CSG_QRM_NODE_TABLIST, "button", "qr-tab-present",
	  QR_BTN_PRIMARY_CLS, "Show QR & Words",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_TAB_PRESENT, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_TAB_SCAN, CSG_QRM_NODE_TABLIST, "button", "qr-tab-scan",
	  QR_BTN_SECONDARY_CLS, "Scan / Paste Code",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_SCAN, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_STATUS_BADGE, CSG_QRM_NODE_BODY, "div", "qr-sync-status-badge",
	  "text-sm text-muted-foreground mb-3", "Generating enrollment code...",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_PANEL_PRES, CSG_QRM_NODE_BODY, "div", "qr-panel-present",
	  "flex flex-col gap-3", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_SVG_SLOT, CSG_QRM_NODE_PANEL_PRES, "div", "qr-sync-svg-slot",
	  "mx-auto flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white text-[#0d0d11] shadow-md", NULL,
	  0.0f, 0.0f, 240.0f, 240.0f, 0u, 0u },
	{ CSG_QRM_NODE_TTL, CSG_QRM_NODE_PANEL_PRES, "div", "qr-sync-ttl",
	  "text-center text-sm text-muted-foreground tabular-nums", "Expires in 05:00",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_PRES_ACTIONS, CSG_QRM_NODE_PANEL_PRES, "div", NULL,
	  "flex items-center justify-center gap-2", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_TOGGLE_WORDS, CSG_QRM_NODE_PRES_ACTIONS, "button", "qr-toggle-words",
	  QR_BTN_SECONDARY_CLS, "Can't scan?",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_TOGGLE_WORDS, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_REGENERATE, CSG_QRM_NODE_PRES_ACTIONS, "button", "qr-sync-regenerate",
	  QR_BTN_SECONDARY_CLS, "Regenerate",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_REFRESH, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_WORDS_GRID, CSG_QRM_NODE_PANEL_PRES, "div", "qr-sync-words-grid",
	  "grid grid-cols-5 gap-2 w-full", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_PANEL_SCAN, CSG_QRM_NODE_BODY, "div", "qr-panel-scan",
	  "flex flex-col gap-3", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_VIDEO, CSG_QRM_NODE_PANEL_SCAN, "video", "qr-scan-video",
	  "mx-auto h-[240px] w-[240px] rounded-xl bg-black object-cover", NULL,
	  0.0f, 0.0f, 240.0f, 240.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_STATUS, CSG_QRM_NODE_PANEL_SCAN, "div", "qr-scan-camera-status",
	  "text-center text-sm text-secondary-foreground", "Point camera at the Darkmatter enrollment QR code",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_CAP_ROW, CSG_QRM_NODE_PANEL_SCAN, "div", NULL,
	  "flex items-center justify-center", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_CAPTURE, CSG_QRM_NODE_SCAN_CAP_ROW, "button", "qr-scan-capture",
	  QR_BTN_SECONDARY_CLS, "Capture / Decode",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_CAPTURE, QR_EV_MASK_CLICK },
	{ CSG_QRM_NODE_SCAN_INPUT, CSG_QRM_NODE_PANEL_SCAN, "textarea", "qr-scan-manual-input",
	  "w-full h-24 p-3 rounded-md bg-muted text-foreground border border-border focus:outline-none focus:ring-1 resize-none font-mono text-sm", NULL,
	  0.0f, 0.0f, 0.0f, 96.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_SUB_ROW, CSG_QRM_NODE_PANEL_SCAN, "div", NULL,
	  "flex items-center justify-end gap-2", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_QRM_NODE_SCAN_SUBMIT, CSG_QRM_NODE_SCAN_SUB_ROW, "button", "qr-scan-manual-submit",
	  QR_BTN_PRIMARY_CLS, "Link Device",
	  0.0f, 0.0f, 0.0f, 28.0f, CSG_QR_EV_SUBMIT_RAW, QR_EV_MASK_CLICK }
};

static const csg_uikit_surface_t k_qr_modal_surface = {
	"qrsync",
	k_qr_modal_nodes,
	sizeof(k_qr_modal_nodes) / sizeof(k_qr_modal_nodes[0]),
	k_qr_tokens,
	sizeof(k_qr_tokens) / sizeof(k_qr_tokens[0]),
	k_qr_modal_events,
	sizeof(k_qr_modal_events) / sizeof(k_qr_modal_events[0])
};

const csg_uikit_surface_t *csg_uikit_qr_modal_surface(void) {
	return &k_qr_modal_surface;
}

/* Zero-malloc binary VDOM patch writer matching web/ui/vdom/csg_vdom_applier.js. */
typedef struct qr_patch_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	bool     overflow;
} qr_patch_writer_t;

static size_t qr_strlen(const char *s) {
	return s ? strlen(s) : 0u;
}

static bool qr_put_u8(qr_patch_writer_t *w, uint8_t x) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = x;
	return true;
}

static bool qr_put_u16(qr_patch_writer_t *w, uint16_t x) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool qr_put_bytes(qr_patch_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) {
		memcpy(w->buf + w->len, src, n);
	}
	w->len += (uint32_t)n;
	return true;
}

static void qr_emit_elem(qr_patch_writer_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = qr_strlen(tag);
	if (tlen > 255u) tlen = 255u;
	if (!qr_put_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM)) return;
	(void)qr_put_u16(w, id);
	(void)qr_put_u16(w, parent_id);
	(void)qr_put_u8(w, (uint8_t)tlen);
	(void)qr_put_bytes(w, tag, tlen);
}

static void qr_emit_text(qr_patch_writer_t *w, uint16_t id, const char *text) {
	size_t len = qr_strlen(text);
	if (len > 65535u) len = 65535u;
	if (!qr_put_u8(w, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	(void)qr_put_u16(w, id);
	(void)qr_put_u16(w, (uint16_t)len);
	(void)qr_put_bytes(w, text, len);
}

static void qr_emit_attr(qr_patch_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = qr_strlen(key);
	size_t vlen = qr_strlen(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!qr_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	(void)qr_put_u16(w, id);
	(void)qr_put_u8(w, (uint8_t)klen);
	(void)qr_put_bytes(w, key, klen);
	(void)qr_put_u16(w, (uint16_t)vlen);
	(void)qr_put_bytes(w, val, vlen);
}

static void qr_emit_style(qr_patch_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = qr_strlen(prop);
	size_t vlen = qr_strlen(val);
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	if (!qr_put_u8(w, (uint8_t)CSG_PATCH_SET_STYLE)) return;
	(void)qr_put_u16(w, id);
	(void)qr_put_u8(w, (uint8_t)plen);
	(void)qr_put_bytes(w, prop, plen);
	(void)qr_put_u8(w, (uint8_t)vlen);
	(void)qr_put_bytes(w, val, vlen);
}

static void qr_emit_svg(qr_patch_writer_t *w, uint16_t id, const char *svg) {
	size_t len = qr_strlen(svg);
	if (len == 0u || len > 65535u) return;
	if (!qr_put_u8(w, (uint8_t)CSG_PATCH_SET_SVG)) return;
	(void)qr_put_u16(w, id);
	(void)qr_put_u16(w, (uint16_t)len);
	(void)qr_put_bytes(w, svg, len);
}

static const char *qr_state_name(csg_qr_modal_state_t st) {
	switch (st) {
	case CSG_QR_STATE_GENERATING: return "generating";
	case CSG_QR_STATE_READY:      return "ready";
	case CSG_QR_STATE_COPIED:     return "copied";
	case CSG_QR_STATE_EXPIRED:    return "expired";
	case CSG_QR_STATE_SCANNING:   return "scanning";
	case CSG_QR_STATE_SCANNED:    return "scanned";
	case CSG_QR_STATE_FAILED:     return "failed";
	default:                      return "generating";
	}
}

static const char *qr_state_label(const csg_qr_modal_view_t *view) {
	switch (view->state) {
	case CSG_QR_STATE_GENERATING: return "Generating enrollment code...";
	case CSG_QR_STATE_READY:      return "Ready to scan";
	case CSG_QR_STATE_COPIED:     return "Copied to clipboard";
	case CSG_QR_STATE_EXPIRED:    return "Code expired";
	case CSG_QR_STATE_SCANNING:   return "Scanning for QR code";
	case CSG_QR_STATE_SCANNED:    return "Device approved";
	case CSG_QR_STATE_FAILED:
		return (view->error_text && view->error_text[0]) ? view->error_text : "Enrollment failed";
	default:
		return "Generating enrollment code...";
	}
}

static void qr_format_ttl(uint32_t sec, char out[24]) {
	if (sec == 0u) {
		memcpy(out, "Code expired", 13u);
		return;
	}
	uint32_t mins = sec / 60u;
	uint32_t rem  = sec % 60u;
	if (mins > 99u) mins = 99u;
	memcpy(out, "Expires in ", 11u);
	out[11] = (char)('0' + (mins / 10u));
	out[12] = (char)('0' + (mins % 10u));
	out[13] = ':';
	out[14] = (char)('0' + (rem / 10u));
	out[15] = (char)('0' + (rem % 10u));
	out[16] = '\0';
}

static void qr_format_u32(uint32_t val, char out[12]) {
	char tmp[12];
	size_t n = 0u;
	if (val == 0u) {
		out[0] = '0';
		out[1] = '\0';
		return;
	}
	while (val > 0u && n < sizeof(tmp)) {
		tmp[n++] = (char)('0' + (val % 10u));
		val /= 10u;
	}
	for (size_t i = 0u; i < n; i++) {
		out[i] = tmp[n - 1u - i];
	}
	out[n] = '\0';
}

static char qr_ascii_lower(char c) {
	if (c >= 'A' && c <= 'Z') return (char)(c + ('a' - 'A'));
	return c;
}

static bool qr_starts_with_ci(const char *s, size_t len, const char *prefix) {
	size_t plen = strlen(prefix);
	if (len < plen) return false;
	for (size_t i = 0u; i < plen; i++) {
		if (qr_ascii_lower(s[i]) != prefix[i]) return false;
	}
	return true;
}

bool csg_uikit_qr_is_safe_uri(const char *uri) {
	if (!uri || !uri[0]) return false;

	char compact[512];
	size_t clen = 0u;
	for (size_t i = 0u; uri[i] != '\0'; i++) {
		unsigned char ch = (unsigned char)uri[i];
		if (ch <= 0x20u || ch == 0x7fu) continue;
		if (clen + 1u >= sizeof(compact)) return false;
		compact[clen++] = (char)ch;
	}
	compact[clen] = '\0';
	if (clen == 0u) return false;

	/* Block dangerous schemes before checking allowed prefixes. */
	if (qr_starts_with_ci(compact, clen, "javascript:") ||
	    qr_starts_with_ci(compact, clen, "data:") ||
	    qr_starts_with_ci(compact, clen, "vbscript:") ||
	    qr_starts_with_ci(compact, clen, "file:") ||
	    qr_starts_with_ci(compact, clen, "filesystem:") ||
	    qr_starts_with_ci(compact, clen, "blob:") ||
	    qr_starts_with_ci(compact, clen, "about:")) {
		return false;
	}

	if (qr_starts_with_ci(compact, clen, "https://") && clen > 8u) return true;
	if (qr_starts_with_ci(compact, clen, "http://") && clen > 7u) return true;
	if (qr_starts_with_ci(compact, clen, "darkmatter://sync")) {
		if (clen == 17u) return true;
		char next = compact[17];
		return (next == '?' || next == '/' || next == '#');
	}
	return false;
}

static bool qr_is_valid_ascii_word(const char *w) {
	if (!w || !w[0]) return false;
	for (size_t i = 0u; w[i] != '\0'; i++) {
		char c = w[i];
		if (c < 'a' || c > 'z') return false;
	}
	return true;
}

uint32_t csg_uikit_qr_emit_modal(const csg_qr_modal_view_t *view,
                                 uint8_t *out_buf,
                                 uint32_t out_cap) {
	if (!view || !out_buf || out_cap == 0u) return 0u;

	const bool is_present = (view->mode == CSG_QR_MODE_PRESENT);
	const bool is_copied  = (view->state == CSG_QR_STATE_COPIED);
	const bool show_regen = is_present &&
		(view->state == CSG_QR_STATE_EXPIRED || view->state == CSG_QR_STATE_FAILED);
	char ttl_text[24];
	qr_format_ttl(view->ttl_remaining_sec, ttl_text);

	qr_patch_writer_t w;
	w.buf      = out_buf;
	w.cap      = out_cap;
	w.len      = 0u;
	w.overflow = false;

	if (!qr_put_u8(&w, (uint8_t)CSG_PATCH_CLEAR_ROOT)) return 0u;

	/* Root */
	qr_emit_elem(&w, CSG_QRM_NODE_ROOT, 0u, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "id", "qr-sync-modal");
	qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "data-qr-state", qr_state_name(view->state));
	qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "data-qr-mode", is_present ? "present" : "scan");
	qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "aria-hidden", view->is_open ? "false" : "true");
	if (view->is_open) {
		qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "data-open", "");
	} else {
		qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "hidden", "");
		qr_emit_attr(&w, CSG_QRM_NODE_ROOT, "data-closed", "");
	}

	/* Backdrop */
	qr_emit_elem(&w, CSG_QRM_NODE_BACKDROP, CSG_QRM_NODE_ROOT, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "id", "qr-sync-backdrop");
	qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "role", "presentation");
	qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "data-modal-shell", "");
	qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "data-testid", "modal-backdrop");
	qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "class", "fixed inset-0 animate-backdropFadeIn bg-black/50 z-[5000]");
	qr_emit_style(&w, CSG_QRM_NODE_BACKDROP, "user-select", "none");
	if (view->is_open) {
		qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "data-open", "");
	} else {
		qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "hidden", "");
		qr_emit_attr(&w, CSG_QRM_NODE_BACKDROP, "data-closed", "");
	}

	/* Positioner */
	qr_emit_elem(&w, CSG_QRM_NODE_POSITIONER, CSG_QRM_NODE_ROOT, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_POSITIONER, "id", "qr-sync-positioner");
	qr_emit_attr(&w, CSG_QRM_NODE_POSITIONER, "class", "flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0 pointer-events-none");
	if (view->is_open) {
		qr_emit_attr(&w, CSG_QRM_NODE_POSITIONER, "data-open", "");
	} else {
		qr_emit_attr(&w, CSG_QRM_NODE_POSITIONER, "hidden", "");
		qr_emit_attr(&w, CSG_QRM_NODE_POSITIONER, "data-closed", "");
	}

	/* Dialog frame */
	qr_emit_elem(&w, CSG_QRM_NODE_FRAME, CSG_QRM_NODE_POSITIONER, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "id", "qr-sync-frame");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "role", "dialog");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "aria-modal", "true");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "aria-labelledby", "qr-sync-title");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "tabindex", "-1");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "data-modal-shell", "");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "data-base-ui-focusable", "");
	qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "class", "agy-dialog relative pointer-events-auto shadow-2xl max-h-full bg-card border border-card-border rounded-2xl flex flex-col outline-none w-full p-5 max-w-lg animate-modalScaleIn");
	if (view->is_open) {
		qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "data-open", "");
	} else {
		qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "hidden", "");
		qr_emit_attr(&w, CSG_QRM_NODE_FRAME, "data-closed", "");
	}

	/* Header */
	qr_emit_elem(&w, CSG_QRM_NODE_HEADER, CSG_QRM_NODE_FRAME, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_HEADER, "id", "qr-sync-header");
	qr_emit_attr(&w, CSG_QRM_NODE_HEADER, "class", "flex items-center mb-4 justify-between gap-2");

	qr_emit_elem(&w, CSG_QRM_NODE_TITLE, CSG_QRM_NODE_HEADER, "h2");
	qr_emit_attr(&w, CSG_QRM_NODE_TITLE, "id", "qr-sync-title");
	qr_emit_attr(&w, CSG_QRM_NODE_TITLE, "class", "text-lg font-medium text-foreground");
	qr_emit_text(&w, CSG_QRM_NODE_TITLE, "Link Device with Sync Chain");

	qr_emit_elem(&w, CSG_QRM_NODE_HEADER_BTNS, CSG_QRM_NODE_HEADER, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_HEADER_BTNS, "class", "flex items-center gap-1 shrink-0");

	qr_emit_elem(&w, CSG_QRM_NODE_COPY_ALL_BTN, CSG_QRM_NODE_HEADER_BTNS, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "id", "qr-copy-all-words");
	qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "class", QR_BTN_ICON_CLS);
	qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "title", is_copied ? "Copied 25 sync words" : "Copy 25 sync words");
	qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "aria-label", is_copied ? "Copied 25 sync words" : "Copy 25 sync words");
	if (is_copied) qr_emit_attr(&w, CSG_QRM_NODE_COPY_ALL_BTN, "data-copied", "true");
	qr_emit_svg(&w, CSG_QRM_NODE_COPY_ALL_BTN, is_copied ? k_icon_check_svg : k_icon_copy_svg);

	qr_emit_elem(&w, CSG_QRM_NODE_CLOSE_BTN, CSG_QRM_NODE_HEADER_BTNS, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "id", "qr-sync-close");
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "data-autofocus", "true");
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "class", QR_BTN_ICON_CLS);
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "title", "Close");
	qr_emit_attr(&w, CSG_QRM_NODE_CLOSE_BTN, "aria-label", "Close");
	qr_emit_svg(&w, CSG_QRM_NODE_CLOSE_BTN, k_icon_close_svg);

	/* Body */
	qr_emit_elem(&w, CSG_QRM_NODE_BODY, CSG_QRM_NODE_FRAME, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_BODY, "class", "overflow-y-auto flex-1 min-h-0");

	/* Tablist */
	qr_emit_elem(&w, CSG_QRM_NODE_TABLIST, CSG_QRM_NODE_BODY, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_TABLIST, "role", "tablist");
	qr_emit_attr(&w, CSG_QRM_NODE_TABLIST, "class", "flex items-center gap-2 mb-3");

	qr_emit_elem(&w, CSG_QRM_NODE_TAB_PRESENT, CSG_QRM_NODE_TABLIST, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "id", "qr-tab-present");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "role", "tab");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "aria-selected", is_present ? "true" : "false");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "aria-controls", "qr-panel-present");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_PRESENT, "class", is_present ? QR_BTN_PRIMARY_CLS : QR_BTN_SECONDARY_CLS);
	qr_emit_text(&w, CSG_QRM_NODE_TAB_PRESENT, "Show QR & Words");

	qr_emit_elem(&w, CSG_QRM_NODE_TAB_SCAN, CSG_QRM_NODE_TABLIST, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "id", "qr-tab-scan");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "role", "tab");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "aria-selected", is_present ? "false" : "true");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "aria-controls", "qr-panel-scan");
	qr_emit_attr(&w, CSG_QRM_NODE_TAB_SCAN, "class", is_present ? QR_BTN_SECONDARY_CLS : QR_BTN_PRIMARY_CLS);
	qr_emit_text(&w, CSG_QRM_NODE_TAB_SCAN, "Scan / Paste Code");

	/* Status badge */
	qr_emit_elem(&w, CSG_QRM_NODE_STATUS_BADGE, CSG_QRM_NODE_BODY, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_STATUS_BADGE, "id", "qr-sync-status-badge");
	qr_emit_attr(&w, CSG_QRM_NODE_STATUS_BADGE, "class", "text-sm text-muted-foreground mb-3");
	qr_emit_attr(&w, CSG_QRM_NODE_STATUS_BADGE, "role", "status");
	qr_emit_attr(&w, CSG_QRM_NODE_STATUS_BADGE, "aria-live", "polite");
	qr_emit_text(&w, CSG_QRM_NODE_STATUS_BADGE, qr_state_label(view));

	/* Present panel */
	qr_emit_elem(&w, CSG_QRM_NODE_PANEL_PRES, CSG_QRM_NODE_BODY, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_PRES, "id", "qr-panel-present");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_PRES, "role", "tabpanel");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_PRES, "aria-labelledby", "qr-tab-present");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_PRES, "class", "flex flex-col gap-3");
	if (!is_present) qr_emit_attr(&w, CSG_QRM_NODE_PANEL_PRES, "hidden", "");

	qr_emit_elem(&w, CSG_QRM_NODE_SVG_SLOT, CSG_QRM_NODE_PANEL_PRES, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_SVG_SLOT, "id", "qr-sync-svg-slot");
	qr_emit_attr(&w, CSG_QRM_NODE_SVG_SLOT, "class", "mx-auto flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white text-[#0d0d11] shadow-md");
	qr_emit_attr(&w, CSG_QRM_NODE_SVG_SLOT, "aria-label", "Enrollment QR code");
	if (view->qr_svg && strncmp(view->qr_svg, "<svg", 4u) == 0) {
		qr_emit_svg(&w, CSG_QRM_NODE_SVG_SLOT, view->qr_svg);
	}

	qr_emit_elem(&w, CSG_QRM_NODE_TTL, CSG_QRM_NODE_PANEL_PRES, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_TTL, "id", "qr-sync-ttl");
	qr_emit_attr(&w, CSG_QRM_NODE_TTL, "class", "text-center text-sm text-muted-foreground tabular-nums");
	qr_emit_text(&w, CSG_QRM_NODE_TTL, ttl_text);

	qr_emit_elem(&w, CSG_QRM_NODE_PRES_ACTIONS, CSG_QRM_NODE_PANEL_PRES, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_PRES_ACTIONS, "class", "flex items-center justify-center gap-2");

	qr_emit_elem(&w, CSG_QRM_NODE_TOGGLE_WORDS, CSG_QRM_NODE_PRES_ACTIONS, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TOGGLE_WORDS, "id", "qr-toggle-words");
	qr_emit_attr(&w, CSG_QRM_NODE_TOGGLE_WORDS, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_TOGGLE_WORDS, "class", QR_BTN_SECONDARY_CLS);
	qr_emit_attr(&w, CSG_QRM_NODE_TOGGLE_WORDS, "aria-expanded", view->words_visible ? "true" : "false");
	qr_emit_attr(&w, CSG_QRM_NODE_TOGGLE_WORDS, "aria-controls", "qr-sync-words-grid");
	qr_emit_text(&w, CSG_QRM_NODE_TOGGLE_WORDS, view->words_visible ? "Hide 25 words" : "Can't scan?");

	qr_emit_elem(&w, CSG_QRM_NODE_REGENERATE, CSG_QRM_NODE_PRES_ACTIONS, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_REGENERATE, "id", "qr-sync-regenerate");
	qr_emit_attr(&w, CSG_QRM_NODE_REGENERATE, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_REGENERATE, "class", QR_BTN_SECONDARY_CLS);
	if (!show_regen) qr_emit_attr(&w, CSG_QRM_NODE_REGENERATE, "hidden", "");
	qr_emit_text(&w, CSG_QRM_NODE_REGENERATE, "Regenerate");

	/* 25-word 5x5 grid */
	qr_emit_elem(&w, CSG_QRM_NODE_WORDS_GRID, CSG_QRM_NODE_PANEL_PRES, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_WORDS_GRID, "id", "qr-sync-words-grid");
	qr_emit_attr(&w, CSG_QRM_NODE_WORDS_GRID, "class", "grid grid-cols-5 gap-2 w-full");
	qr_emit_style(&w, CSG_QRM_NODE_WORDS_GRID, "grid-template-columns", "repeat(5,minmax(0,1fr))");
	qr_emit_style(&w, CSG_QRM_NODE_WORDS_GRID, "gap", "6px");
	qr_emit_style(&w, CSG_QRM_NODE_WORDS_GRID, "max-height", "240px");
	qr_emit_style(&w, CSG_QRM_NODE_WORDS_GRID, "overflow-y", "auto");
	qr_emit_attr(&w, CSG_QRM_NODE_WORDS_GRID, "aria-label", "25 sync chain words");
	if (!view->words_visible) qr_emit_attr(&w, CSG_QRM_NODE_WORDS_GRID, "hidden", "");

	size_t nwords = view->word_count;
	if (nwords > CSG_QR_SYNC_WORD_COUNT) nwords = CSG_QR_SYNC_WORD_COUNT;
	for (size_t i = 0u; i < nwords; i++) {
		const char *word = view->words[i];
		if (!qr_is_valid_ascii_word(word)) continue;
		uint16_t bid = (uint16_t)(CSG_QRM_NODE_WORD_BASE + (uint16_t)(i * 3u));
		uint16_t nid = (uint16_t)(bid + 1u);
		uint16_t tid = (uint16_t)(bid + 2u);
		char idx_str[12];
		char aria_buf[96];
		size_t apos = 0u;
		qr_format_u32((uint32_t)(i + 1u), idx_str);
		{
			static const char pfx[] = "Copy word ";
			size_t pfx_len = sizeof(pfx) - 1u;
			size_t ilen = strlen(idx_str);
			size_t wlen = strlen(word);
			if (pfx_len + ilen + 2u + wlen + 1u <= sizeof(aria_buf)) {
				memcpy(aria_buf + apos, pfx, pfx_len);
				apos += pfx_len;
				memcpy(aria_buf + apos, idx_str, ilen);
				apos += ilen;
				aria_buf[apos++] = ':';
				aria_buf[apos++] = ' ';
				memcpy(aria_buf + apos, word, wlen);
				apos += wlen;
				aria_buf[apos] = '\0';
			} else {
				aria_buf[0] = '\0';
			}
		}

		qr_emit_elem(&w, bid, CSG_QRM_NODE_WORDS_GRID, "button");
		qr_emit_attr(&w, bid, "type", "button");
		qr_emit_attr(&w, bid, "class", QR_WORD_BTN_CLS);
		qr_emit_attr(&w, bid, "data-word-index", idx_str);
		if (aria_buf[0]) qr_emit_attr(&w, bid, "aria-label", aria_buf);

		qr_emit_elem(&w, nid, bid, "span");
		qr_emit_attr(&w, nid, "class", "text-xs text-muted-foreground tabular-nums");
		qr_emit_text(&w, nid, idx_str);

		qr_emit_elem(&w, tid, bid, "span");
		qr_emit_attr(&w, tid, "class", "truncate");
		qr_emit_text(&w, tid, word);
	}

	/* Scan panel */
	qr_emit_elem(&w, CSG_QRM_NODE_PANEL_SCAN, CSG_QRM_NODE_BODY, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_SCAN, "id", "qr-panel-scan");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_SCAN, "role", "tabpanel");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_SCAN, "aria-labelledby", "qr-tab-scan");
	qr_emit_attr(&w, CSG_QRM_NODE_PANEL_SCAN, "class", "flex flex-col gap-3");
	if (is_present) qr_emit_attr(&w, CSG_QRM_NODE_PANEL_SCAN, "hidden", "");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_VIDEO, CSG_QRM_NODE_PANEL_SCAN, "video");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_VIDEO, "id", "qr-scan-video");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_VIDEO, "class", "mx-auto h-[240px] w-[240px] rounded-xl bg-black object-cover");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_VIDEO, "playsinline", "");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_VIDEO, "muted", "");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_STATUS, CSG_QRM_NODE_PANEL_SCAN, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_STATUS, "id", "qr-scan-camera-status");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_STATUS, "class", "text-center text-sm text-secondary-foreground");
	qr_emit_text(&w, CSG_QRM_NODE_SCAN_STATUS,
	             (view->camera_status && view->camera_status[0])
	                 ? view->camera_status
	                 : "Point camera at the Darkmatter enrollment QR code");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_CAP_ROW, CSG_QRM_NODE_PANEL_SCAN, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_CAP_ROW, "class", "flex items-center justify-center");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_CAPTURE, CSG_QRM_NODE_SCAN_CAP_ROW, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_CAPTURE, "id", "qr-scan-capture");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_CAPTURE, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_CAPTURE, "class", QR_BTN_SECONDARY_CLS);
	if (!view->capture_visible) qr_emit_attr(&w, CSG_QRM_NODE_SCAN_CAPTURE, "hidden", "");
	qr_emit_text(&w, CSG_QRM_NODE_SCAN_CAPTURE, "Capture / Decode");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_INPUT, CSG_QRM_NODE_PANEL_SCAN, "textarea");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_INPUT, "id", "qr-scan-manual-input");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_INPUT, "class", "w-full h-24 p-3 rounded-md bg-muted text-foreground border border-border focus:outline-none focus:ring-1 resize-none font-mono text-sm");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_INPUT, "placeholder", "Paste QR JSON payload, darkmatter://sync URI, or 25 sync chain words...");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_INPUT, "aria-label", "Manual sync code or 25 words");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_SUB_ROW, CSG_QRM_NODE_PANEL_SCAN, "div");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_SUB_ROW, "class", "flex items-center justify-end gap-2");

	qr_emit_elem(&w, CSG_QRM_NODE_SCAN_SUBMIT, CSG_QRM_NODE_SCAN_SUB_ROW, "button");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_SUBMIT, "id", "qr-scan-manual-submit");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_SUBMIT, "type", "button");
	qr_emit_attr(&w, CSG_QRM_NODE_SCAN_SUBMIT, "class", QR_BTN_PRIMARY_CLS);
	qr_emit_text(&w, CSG_QRM_NODE_SCAN_SUBMIT, "Link Device");

	return w.overflow ? 0u : w.len;
}
