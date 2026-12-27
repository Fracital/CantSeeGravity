#include "uikit/remote/csg_uikit_remote.h"

#include <stddef.h>

static const csg_uikit_node_t k_remote_nodes[] = {
	{
		CSG_REMOTE_UIKIT_NODE_BACKDROP, 0, "div", "modal-backdrop",
		"fixed inset-0 animate-backdropFadeIn bg-black/25 z-[5000]", NULL,
		0.0f, 19.91f, 1829.0f, 0.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_DIALOG, CSG_REMOTE_UIKIT_NODE_BACKDROP, "div", "ssh-connect-dialog",
		"flex flex-col gap-3", NULL,
		0.0f, 108.81f, 1829.0f, 161.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_HOST_INPUT, CSG_REMOTE_UIKIT_NODE_DIALOG, "input", "ssh-connect-host-input",
		"flex-1 min-w-0 rounded-md border border-border bg-background", NULL,
		0.0f, 143.81f, 185.0f, 21.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_CONNECT_BTN, CSG_REMOTE_UIKIT_NODE_DIALOG, "button", "ssh-connect-button",
		"agy-button agy-button-md inline-flex items-center justify-center", "Connect",
		185.0f, 143.81f, 65.66f, 21.0f, CSG_REMOTE_UIKIT_EV_TRUST_DEVICE, 1u
	},
	{
		CSG_REMOTE_UIKIT_NODE_CONFIG_FILE, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "ssh-config-file",
		"flex items-center gap-1 min-w-0 text-sm text-muted-foreground", NULL,
		0.0f, 164.81f, 1829.0f, 19.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_CONFIG_FILE_NAME, CSG_REMOTE_UIKIT_NODE_CONFIG_FILE, "span", "ssh-config-file-name",
		"min-w-0 truncate text-foreground", "~/.ssh/config",
		61.81f, 164.81f, 105.05f, 19.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_HOST_GROUP_LABEL, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "ssh-connect-host-group-label",
		"px-2 pb-1 text-sm font-medium text-muted-foreground", "Configured Hosts",
		0.0f, 183.81f, 1829.0f, 19.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_HOST_OPTION, CSG_REMOTE_UIKIT_NODE_DIALOG, "button", "ssh-connect-host-option",
		"agy-button agy-button-sm inline-flex items-center font-medium", "devbox",
		0.0f, 202.81f, 74.98f, 25.0f, CSG_REMOTE_UIKIT_EV_SYNC_REFRESH, 1u
	},
	{
		CSG_REMOTE_UIKIT_NODE_SWITCHER_STATUS, CSG_REMOTE_UIKIT_NODE_DIALOG, "div", "ssh-machine-switcher-status",
		"flex items-center gap-1.5 px-2 py-1 text-sm text-muted-foreground", NULL,
		0.0f, 227.81f, 1829.0f, 19.0f, 0, 0
	},
	{
		CSG_REMOTE_UIKIT_NODE_THIS_COMPUTER, CSG_REMOTE_UIKIT_NODE_DIALOG, "button", "ssh-machine-switcher-this-computer",
		"agy-button agy-button-sm inline-flex items-center font-medium", "This Computer",
		0.0f, 246.81f, 117.41f, 23.0f, CSG_REMOTE_UIKIT_EV_MCP_CALL, 1u
	},
	{
		CSG_REMOTE_UIKIT_NODE_HOST_LABEL, CSG_REMOTE_UIKIT_NODE_DIALOG, "span", "ssh-host-label",
		NULL, NULL,
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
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
