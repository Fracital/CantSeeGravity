#include "uikit/orchestrator/csg_uikit_orchestrator.h"

#include <stddef.h>

/* Ground-truth Stock Dark tokens from parity/css/custom_properties.json */
static const csg_uikit_token_t k_orch_tokens[] = {
	{ "--background",       "#070708" },
	{ "--card",             "#131317" },
	{ "--border",           "rgb(255 255 255 / 0.06)" },
	{ "--foreground",       "#FFFFFF" },
	{ "--muted-foreground", "#87888F" },
	{ "--primary",          "#2F71E3" },
	{ "--error",            "#de5555" },
	{ "--secondary",        "rgb(255 255 255 / 0.075)" },
	{ "--muted",            "rgb(255 255 255 / 0.042)" }
};

static const csg_uikit_event_binding_t k_orch_events[] = {
	{ CSG_ORCH_EV_SUBMIT_PROMPT,  "submit", "orchestrator.submit_prompt" },
	{ CSG_ORCH_EV_APPROVE_TOOL,   "click",  "orchestrator.approve_tool" },
	{ CSG_ORCH_EV_DENY_TOOL,      "click",  "orchestrator.deny_tool" },
	{ CSG_ORCH_EV_CANCEL_CASCADE, "click",  "orchestrator.cancel_cascade" }
};

static const csg_uikit_node_t k_orch_nodes[] = {
	{ CSG_ORCH_NODE_ROOT, 0, "div", "csg-orch-root", "csg-orch-shell", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },
	{ CSG_ORCH_NODE_MAIN_PANE, CSG_ORCH_NODE_ROOT, "main", "orch-main-pane", "csg-orch-main", NULL,
	  12.0f, 12.0f, 1473.0f, 959.0f, 0u, 0u },
	{ CSG_ORCH_NODE_STATUS_BAR, CSG_ORCH_NODE_MAIN_PANE, "header", "orch-status-bar", "csg-orch-status-bar", NULL,
	  12.0f, 12.0f, 1473.0f, 46.0f, 0u, 0u },
	{ CSG_ORCH_NODE_STATUS_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-status-pill", "csg-orch-pill", "CASCADE_RUN_STATUS_IDLE",
	  25.0f, 26.0f, 182.17f, 18.0f, 0u, 0u },
	{ CSG_ORCH_NODE_PHASE_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-phase-pill", "csg-orch-pill", "idle",
	  211.0f, 26.0f, 44.91f, 18.0f, 0u, 0u },
	{ CSG_ORCH_NODE_ACCOUNT_PILL, CSG_ORCH_NODE_STATUS_BAR, "span", "orch-account-pill", "csg-orch-pill", "primary | 100%",
	  259.73f, 26.0f, 117.16f, 18.0f, 0u, 0u },
	{ CSG_ORCH_NODE_CANCEL_BTN, CSG_ORCH_NODE_STATUS_BAR, "button", "orch-cancel-btn", "csg-orch-btn csg-orch-btn-danger", "Cancel",
	  1408.0f, 21.0f, 64.0f, 28.0f, CSG_ORCH_EV_CANCEL_CASCADE, (1u << 1) },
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
	  12.0f, 68.0f, 1473.0f, 855.0f, 0u, 0u },
	{ CSG_ORCH_NODE_AGENT_INPUT_BOX, CSG_ORCH_NODE_MAIN_PANE, "form", "agent-input-box", "csg-orch-composer", NULL,
	  12.0f, 933.0f, 1473.0f, 38.0f, CSG_ORCH_EV_SUBMIT_PROMPT, (1u << 3) },
	{ CSG_ORCH_NODE_PROMPT_INPUT, CSG_ORCH_NODE_AGENT_INPUT_BOX, "input", "orch-prompt-input", "csg-orch-input", NULL,
	  12.0f, 933.0f, 1410.97f, 38.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SEND_BTN, CSG_ORCH_NODE_AGENT_INPUT_BOX, "button", "orch-send-btn", "csg-orch-btn csg-orch-btn-primary", "Send",
	  1430.97f, 933.0f, 54.03f, 38.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_SIDEBAR, CSG_ORCH_NODE_ROOT, "aside", "subagent-tab-sidebar", "csg-orch-aside", NULL,
	  1497.0f, 12.0f, 320.0f, 959.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_TITLE, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "h2", "subagent-tab-header-title", NULL, "Subagents & Diffs",
	  1510.0f, 44.91f, 294.0f, 28.0f, 0u, 0u },
	{ CSG_ORCH_NODE_SUBAGENT_CONTENT, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "div", "subagent-tab-content", NULL, NULL,
	  1510.0f, 102.81f, 294.0f, 0.0f, 0u, 0u },
	{ CSG_ORCH_NODE_DIFFS_LIST, CSG_ORCH_NODE_SUBAGENT_SIDEBAR, "div", "orch-diffs-list", NULL, NULL,
	  1510.0f, 112.81f, 294.0f, 0.0f, 0u, 0u }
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
