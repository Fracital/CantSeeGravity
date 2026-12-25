#ifndef CSG_UIKIT_ORCHESTRATOR_H
#define CSG_UIKIT_ORCHESTRATOR_H

#include "web/csg_uikit.h"

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 UIKit surface descriptor for the live orchestrator chat
 * harness (paired 1:1 with web/ui/orchestrator/index.html & orchestrator.css).
 * Zero heap allocations, zero idle timers, static const data only.
 */

enum {
	CSG_ORCH_NODE_ROOT               = 1,
	CSG_ORCH_NODE_MAIN_PANE          = 2,
	CSG_ORCH_NODE_STATUS_BAR         = 3,
	CSG_ORCH_NODE_STATUS_PILL        = 4,
	CSG_ORCH_NODE_PHASE_PILL         = 5,
	CSG_ORCH_NODE_ACCOUNT_PILL       = 6,
	CSG_ORCH_NODE_CANCEL_BTN         = 7,
	CSG_ORCH_NODE_APPROVAL_BAR       = 8,
	CSG_ORCH_NODE_APPROVAL_TOOL      = 9,
	CSG_ORCH_NODE_APPROVAL_SUMMARY   = 10,
	CSG_ORCH_NODE_APPROVE_BTN        = 11,
	CSG_ORCH_NODE_DENY_BTN           = 12,
	CSG_ORCH_NODE_AGENT_RESPONSE     = 13,
	CSG_ORCH_NODE_AGENT_INPUT_BOX    = 14,
	CSG_ORCH_NODE_PROMPT_INPUT       = 15,
	CSG_ORCH_NODE_SEND_BTN           = 16,
	CSG_ORCH_NODE_SUBAGENT_SIDEBAR   = 17,
	CSG_ORCH_NODE_SUBAGENT_TITLE     = 18,
	CSG_ORCH_NODE_SUBAGENT_CONTENT   = 19,
	CSG_ORCH_NODE_DIFFS_LIST         = 20
};

/* Event handler IDs (9001..9004 reserved for orchestrator surface) */
enum {
	CSG_ORCH_EV_SUBMIT_PROMPT  = 9001,
	CSG_ORCH_EV_APPROVE_TOOL   = 9002,
	CSG_ORCH_EV_DENY_TOOL      = 9003,
	CSG_ORCH_EV_CANCEL_CASCADE = 9004
};

const csg_uikit_surface_t *csg_uikit_orchestrator_surface(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_ORCHESTRATOR_H */
