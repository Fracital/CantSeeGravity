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
	CSG_QR_NODE_ROOT               = 1,
	CSG_QR_NODE_BACKDROP           = 2,
	CSG_QR_NODE_DIALOG_TITLE       = 3,
	CSG_QR_NODE_MODAL              = 4,
	CSG_QR_NODE_QR_SECTION         = 5,
	CSG_QR_NODE_QR_HOST            = 6,
	CSG_QR_NODE_COPY_LINK_ROW      = 7,
	CSG_QR_NODE_CODE_SLOT          = 8,
	CSG_QR_NODE_CODE_EXPIRY        = 9,
	CSG_QR_NODE_CODE               = 10,
	CSG_QR_NODE_COPY_CODE_BTN      = 11,
	CSG_QR_NODE_NEW_CODE_BTN       = 12,
	CSG_QR_NODE_CODE_REPLACED_NOTE = 13,
	CSG_QR_NODE_LOADING            = 14,
	CSG_QR_NODE_INITIALIZING       = 15,
	CSG_QR_NODE_RETRY_BTN          = 16,
	CSG_QR_NODE_ONE_TIME_WARNING   = 17,
	CSG_QR_NODE_EXPIRED_BANNER     = 18,
	CSG_QR_NODE_GENERATE_NEW_BTN   = 19,
	CSG_QR_NODE_ERROR              = 20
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
