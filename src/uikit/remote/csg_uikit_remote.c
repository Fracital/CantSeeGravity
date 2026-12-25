#include "uikit/remote/csg_uikit_remote.h"

#include <stddef.h>

static const csg_uikit_node_t k_remote_nodes[] = {
	{
		CSG_REMOTE_UIKIT_NODE_DIALOG, 0, "section", "csg-remote-hub-dialog",
		"agy-overlay csg-modal", "Remote Hosts & holyWisp Environment",
		609.5f, 266.5f, 610.0f, 450.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_TESTID, CSG_REMOTE_UIKIT_NODE_DIALOG, "section", "remote-devbox-hub",
		"agy-overlay csg-modal", "Remote Hosts & holyWisp Environment",
		609.5f, 266.5f, 610.0f, 450.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_TRUST_BAR, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "csg-device-trust-bar",
		"", "Device & Trust",
		624.5f, 632.5f, 580.0f, 69.0f, CSG_REMOTE_UIKIT_EV_TRUST_DEVICE, 1u
	},
	{
		CSG_REMOTE_UIKIT_NODE_SYNC_BAR, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "csg-sync-state-bar",
		"", "Sync (holyWisp unified auth)",
		624.5f, 577.5f, 580.0f, 43.0f, CSG_REMOTE_UIKIT_EV_SYNC_REFRESH, 1u
	},
	{
		CSG_REMOTE_UIKIT_NODE_MCP_TOOLS, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "csg-holywisp-mcp-tools",
		"", "",
		624.5f, 452.5f, 580.0f, 113.0f, CSG_REMOTE_UIKIT_EV_MCP_CALL, 1u
	}
};

static const csg_uikit_token_t k_remote_tokens[] = {
	{ "--card", "#131317" },
	{ "--card-border", "rgb(255 255 255 / 0.08)" },
	{ "--foreground", "#ffffff" }
};

static const csg_uikit_event_binding_t k_remote_events[] = {
	{ CSG_REMOTE_UIKIT_EV_TRUST_DEVICE,   "click", "remote.trust_device" },
	{ CSG_REMOTE_UIKIT_EV_SYNC_REFRESH,   "click", "remote.sync_refresh" },
	{ CSG_REMOTE_UIKIT_EV_MCP_CALL,       "click", "remote.mcp_call" }
};

static const csg_uikit_surface_t k_remote_surface = {
	"remote",
	k_remote_nodes,
	sizeof(k_remote_nodes) / sizeof(k_remote_nodes[0]),
	k_remote_tokens,
	sizeof(k_remote_tokens) / sizeof(k_remote_tokens[0]),
	k_remote_events,
	sizeof(k_remote_events) / sizeof(k_remote_events[0])
};

const csg_uikit_surface_t *csg_uikit_remote_surface(void) {
	return &k_remote_surface;
}
