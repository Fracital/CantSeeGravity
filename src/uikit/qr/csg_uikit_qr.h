#ifndef CSG_UIKIT_QR_H
#define CSG_UIKIT_QR_H

#include "qr/csg_qr_core.h"
#include "web/csg_uikit.h"

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 UIKit surface descriptor for the QR Sync & Device Trust
 * enrollment surface (zero heap allocations, zero idle timers).
 */

enum {
	CSG_QR_NODE_ROOT         = 1,
	CSG_QR_NODE_FRAME        = 2,
	CSG_QR_NODE_SVG_HOST     = 3,
	CSG_QR_NODE_STATUS_BADGE = 4,
	CSG_QR_NODE_WORD_GRID    = 5,
	CSG_QR_NODE_COPY_ALL_BTN = 6,
	CSG_QR_NODE_SCAN_BTN     = 7,
	CSG_QR_NODE_REFRESH_BTN  = 8
};

enum {
	CSG_QR_EV_COPY_ALL = 9101,
	CSG_QR_EV_SCAN     = 9102,
	CSG_QR_EV_REFRESH  = 9103
};

const csg_uikit_surface_t *csg_uikit_qr_surface(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_QR_H */
