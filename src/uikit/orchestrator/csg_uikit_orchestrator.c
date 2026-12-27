#include "uikit/orchestrator/csg_uikit_orchestrator.h"

#include <stddef.h>

/* Ground-truth Stock Dark tokens matching web/ui/orchestrator/index.html */
static const csg_uikit_token_t k_orch_tokens[] = {
	{ "--background",       "#101010" },
	{ "--card",             "#191919" },
	{ "--border",           "#191919" },
	{ "--foreground",       "#cccccc" },
	{ "--muted-foreground", "#6e6e6e" },
	{ "--primary",          "#007acc" },
	{ "--error",            "#de5555" },
	{ "--secondary",        "#272727" },
	{ "--muted",            "#151515" }
};

static const csg_uikit_event_binding_t k_orch_events[] = {
	{ CSG_ORCH_EV_SUBMIT_PROMPT,  "submit", "orchestrator.submit_prompt" },
	{ CSG_ORCH_EV_APPROVE_TOOL,   "click",  "orchestrator.approve_tool" },
	{ CSG_ORCH_EV_DENY_TOOL,      "click",  "orchestrator.deny_tool" },
	{ CSG_ORCH_EV_CANCEL_CASCADE, "click",  "orchestrator.cancel_cascade" }
};

static const csg_uikit_node_t k_orch_nodes[] = {
	{ CSG_ORCH_NODE_ROOT, 0, "div", "csg-orch-root", "csg-orch-shell", NULL,
	  0.0f, 0.0f, 1829.0f, 80.0f, 0u, 0u },
	{ CSG_ORCH_NODE_MAIN_PANE, CSG_ORCH_NODE_ROOT, "main", "orch-main-pane", "csg-orch-main", NULL,
	  0.0f, 0.0f, 1829.0f, 60.0f, 0u, 0u },
	{ CSG_ORCH_NODE_STATUS_BAR, CSG_ORCH_NODE_MAIN_PANE, "header", "orch-status-bar", "csg-orch-status-bar", NULL,
	  0.0f, 0.0f, 1829.0f, 40.0f, 0u, 0u },
	{ CSG_ORCH_NODE_STATUS_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-status-pill", "csg-orch-pill", "CASCADE_RUN_STATUS_IDLE",
	  0.0f, 2.0f, 202.75f, 16.0f, 0u, 0u },
	{ CSG_ORCH_NODE_PHASE_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-phase-pill", "csg-orch-pill", "idle",
	  207.2f, 2.0f, 25.28f, 16.0f, 0u, 0u },
	{ CSG_ORCH_NODE_ACCOUNT_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-account-pill", "csg-orch-pill", "primary | 100%",
	  236.94f, 2.0f, 108.44f, 16.0f, 0u, 0u },
	{ CSG_ORCH_NODE_CANCEL_BTN, CSG_ORCH_NODE_STATUS_BAR, "button", "orch-cancel-btn", "csg-orch-btn csg-orch-btn-danger", "Cancel",
	  0.0f, 20.0f, 47.44f, 20.0f, CSG_ORCH_EV_CANCEL_CASCADE, (1u << 1) },
	{ CSG_ORCH_NODE_APPROVAL_BAR, CSG_ORCH_NODE_MAIN_PANE, "section", "orch-approval-bar", "csg-orch-approval", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_APPROVAL_TOOL, CSG_ORCH_NODE_APPROVAL_BAR, "strong", "orch-approval-tool", NULL, "run_command",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_APPROVAL_SUMMARY, CSG_ORCH_NODE_APPROVAL_BAR, "span", "orch-approval-summary", NULL, NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_APPROVE_BTN, CSG_ORCH_NODE_APPROVAL_BAR, "button", "subagent-approve", "csg-orch-btn csg-orch-btn-primary", "Approve",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_ORCH_EV_APPROVE_TOOL, (1u << 1) },
	{ CSG_ORCH_NODE_DENY_BTN, CSG_ORCH_NODE_APPROVAL_BAR, "button", "subagent-deny", "csg-orch-btn", "Deny",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_ORCH_EV_DENY_TOOL, (1u << 1) },
	{ CSG_ORCH_NODE_AGENT_RESPONSE, CSG_ORCH_NODE_MAIN_PANE, "section", "agent-response", "csg-orch-stream", NULL,
	  0.0f, 40.0f, 1829.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_AGENT_INPUT_BOX, CSG_ORCH_NODE_MAIN_PANE, "form", "agent-input-box", "csg-orch-composer", NULL,
	  0.0f, 40.0f, 1829.0f, 20.0f, CSG_ORCH_EV_SUBMIT_PROMPT, (1u << 3) },
	{ CSG_ORCH_NODE_PROMPT_INPUT, CSG_ORCH_NODE_AGENT_INPUT_BOX, "input", "orch-prompt-input", "csg-orch-input", NULL,
	  0.0f, 40.0f, 174.0f, 20.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SEND_BTN, CSG_ORCH_NODE_AGENT_INPUT_BOX, "button", "orch-send-btn", "csg-orch-btn csg-orch-btn-primary", "Send",
	  178.45f, 40.0f, 35.27f, 20.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_SIDEBAR, CSG_ORCH_NODE_ROOT, "aside", "subagent-tab-sidebar", "csg-orch-aside", NULL,
	  0.0f, 60.0f, 1829.0f, 20.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_TITLE, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "h2", "subagent-tab-header-title", NULL, "Subagents & Diffs",
	  0.0f, 60.0f, 1829.0f, 20.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_CONTENT, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "div", "subagent-tab-content", NULL, NULL,
	  0.0f, 80.0f, 1829.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_DIFFS_LIST, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "div", "orch-diffs-list", NULL, NULL,
	  0.0f, 80.0f, 1829.0f, 0.0f, 0u, 0u }
};

static const csg_uikit_surface_t k_orch_surface = {
	"orchestrator",
	k_orch_nodes,
	sizeof(k_orch_nodes) / sizeof(k_orch_nodes[0]),
	k_orch_tokens,
	sizeof(k_orch_tokens) / sizeof(k_orch_tokens[0]),
	k_orch_events,
	sizeof(k_orch_events) / sizeof(k_orch_events[0])
};

const csg_uikit_surface_t *csg_uikit_orchestrator_surface(void) {
	return &k_orch_surface;
}
