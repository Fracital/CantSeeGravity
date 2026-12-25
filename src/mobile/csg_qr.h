#ifndef CSG_MOBILE_QR_H
#define CSG_MOBILE_QR_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Native C11 port of parity/reverse/asar/dist/qrEncoder.js (mobile-0017):
 * - Self-contained QR Code matrix encoder with [Byte, Numeric] multi-segment
 *   mode for FIDO:/<digits> URIs (Versions 1..10, EC levels L/M/Q/H).
 * - Chromium-styled SVG renderer (ModuleStyle::kCircles, LocatorStyle::kRounded,
 *   and CenterImage::kPasskey 11x11 center cutout).
 * - Pure ISO C11, zero heap allocations, zero idle timers.
 */

#define CSG_QR_MAX_VERSION   10u
#define CSG_QR_MAX_DIM       (CSG_QR_MAX_VERSION * 4u + 17u) /* 57x57 */

/* Matches QrErrorCorrectionLevel enum values in qrEncoder.js (L=1, M=0, Q=3, H=2). */
typedef enum csg_qr_ec_level {
    CSG_QR_EC_M = 0,
    CSG_QR_EC_L = 1,
    CSG_QR_EC_H = 2,
    CSG_QR_EC_Q = 3,
} csg_qr_ec_level_t;

typedef struct csg_qr_matrix {
    uint8_t version;
    uint8_t size; /* moduleCount = version * 4 + 17 */
    uint8_t modules[CSG_QR_MAX_DIM][CSG_QR_MAX_DIM]; /* 0 = light, 1 = dark */
} csg_qr_matrix_t;

typedef struct csg_qr_svg_options {
    int size;                /* default 240 */
    int quiet_zone;          /* default 0 */
    int min_version;         /* default 5 if center_passkey_icon else 1 */
    csg_qr_ec_level_t ec;    /* default CSG_QR_EC_M */
    bool center_passkey_icon;/* default true */
} csg_qr_svg_options_t;

bool csg_qr_generate_matrix(
    const char *text,
    csg_qr_ec_level_t ec,
    int min_version,
    int forced_mask, /* -1 for auto best mask 0..7 */
    csg_qr_matrix_t *out
);

/*
 * Renders Chromium-styled SVG matching qrEncoder.js renderQrSvg() verbatim.
 * Returns bytes written (excluding NUL), or 0 on error/insufficient buffer.
 */
size_t csg_qr_render_svg(
    const char *text,
    const csg_qr_svg_options_t *opts,
    char *out_buf,
    size_t out_cap
);

#endif /* CSG_MOBILE_QR_H */
