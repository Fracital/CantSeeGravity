#ifndef CSG_UIKIT_REMOTE_H
#define CSG_UIKIT_REMOTE_H

#include "web/csg_uikit.h"
#include "web/csg_remote_surface.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef enum csg_remote_uikit_node_id {
	CSG_REMOTE_UIKIT_NODE_DIALOG      = 2900,
	CSG_REMOTE_UIKIT_NODE_TESTID      = 2901,
	CSG_REMOTE_UIKIT_NODE_TRUST_BAR   = 2902,
	CSG_REMOTE_UIKIT_NODE_SYNC_BAR    = 2903,
	CSG_REMOTE_UIKIT_NODE_MCP_TOOLS   = 2904
} csg_remote_uikit_node_id_t;

typedef enum csg_remote_uikit_event_id {
	CSG_REMOTE_UIKIT_EV_TRUST_DEVICE   = 2903,
	CSG_REMOTE_UIKIT_EV_SYNC_REFRESH   = 2905,
	CSG_REMOTE_UIKIT_EV_MCP_CALL       = 2906
} csg_remote_uikit_event_id_t;

const csg_uikit_surface_t *csg_uikit_remote_surface(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_REMOTE_H */
