#include "uikit/ports/chat-runtime/csg_uikit_chat_runtime.h"

#include <stdio.h>
#include <string.h>

#define CSG_CR_EV_CLICK   (1u << CSG_EV_CLICK)
#define CSG_CR_EV_INPUT   (1u << CSG_EV_INPUT)
#define CSG_CR_EV_SUBMIT  (1u << CSG_EV_SUBMIT)
#define CSG_CR_EV_KEYDOWN (1u << CSG_EV_KEYDOWN)

static void cr_copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	memcpy(dst, src, n);
	dst[n] = '\0';
}

static void cr_append_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u || !src || src[0] == '\0') return;
	size_t cur = strlen(dst);
	if (cur + 1u >= cap) return;
	size_t rem = cap - cur - 1u;
	size_t add = strlen(src);
	if (add > rem) add = rem;
	memcpy(dst + cur, src, add);
	dst[cur + add] = '\0';
}

static void cr_record_dispatch(csg_cr_state_t *st, csg_cr_channel_id_t ch, const char *detail) {
	if (!st) return;
	uint32_t idx = st->dispatch_count;
	if (idx >= CSG_CR_MAX_DISPATCH_LOG) {
		idx = CSG_CR_MAX_DISPATCH_LOG - 1u;
	} else {
		st->dispatch_count++;
	}
	st->dispatch_seq++;
	st->dispatch_log[idx].channel = ch;
	st->dispatch_log[idx].seq = st->dispatch_seq;
	cr_copy_str(st->dispatch_log[idx].detail, sizeof(st->dispatch_log[idx].detail), detail);
}

/*
 * Static-const 36-node VDOM descriptor grounded in parity/dom/geometry.json
 * (viewport 1829x983, elements 779..911) and parity/dom/live_dom.json.
 */
static const csg_uikit_node_t k_cr_nodes[] = {
	{ CSG_CR_NODE_ROOT, 0, "main", "csg-chat-runtime-root",
	  "csg-chat-runtime flex flex-col relative h-full w-full", "",
	  257.0f, 40.0f, 1564.0f, 935.0f, 0, 0 },
	{ CSG_CR_NODE_SCROLLER, CSG_CR_NODE_ROOT, "div", "csg-chat-scroller",
	  "csg-chat-scroller overflow-y-auto overscroll-none flex-1", "",
	  257.0f, 40.0f, 1564.0f, 793.0f, 0, 0 },
	{ CSG_CR_NODE_EMPTY_GREETING, CSG_CR_NODE_SCROLLER, "div", "csg-chat-empty-greeting",
	  "csg-empty-greeting flex flex-col items-center justify-center",
	  "Hey Tickle, what should we build today?",
	  835.1f, 312.5f, 407.9f, 168.0f, 0, 0 },
	{ CSG_CR_NODE_GREETING_MARK, CSG_CR_NODE_EMPTY_GREETING, "svg", "csg-greeting-mark",
	  "home-greeting-mark text-foreground transition-all", "",
	  983.0f, 312.5f, 112.0f, 112.0f, 0, 0 },
	{ CSG_CR_NODE_MESSAGE_LIST, CSG_CR_NODE_SCROLLER, "div", "csg-chat-messages",
	  "csg-message-list mx-auto w-full max-w-[48rem] flex flex-col gap-4", "",
	  655.0f, 56.0f, 768.0f, 760.0f, 0, 0 },
	{ CSG_CR_NODE_USER_TURN, CSG_CR_NODE_MESSAGE_LIST, "article", "csg-user-turn",
	  "csg-turn csg-turn-user rounded-xl px-4 py-3", "",
	  655.0f, 56.0f, 768.0f, 52.0f, CSG_CR_EV_COPY_MESSAGE, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_ASSISTANT_TURN, CSG_CR_NODE_MESSAGE_LIST, "article", "csg-assistant-turn",
	  "csg-turn csg-turn-assistant flex flex-col gap-2", "",
	  655.0f, 120.0f, 768.0f, 160.0f, 0, 0 },
	{ CSG_CR_NODE_THINKING_DISCLOSURE, CSG_CR_NODE_ASSISTANT_TURN, "details", "csg-thinking-block",
	  "csg-thinking-disclosure text-muted-foreground text-xs", "Thought Process",
	  655.0f, 120.0f, 768.0f, 28.0f, CSG_CR_EV_TOGGLE_THINKING, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_PHASE_STATUS, CSG_CR_NODE_ASSISTANT_TURN, "div", "csg-phase-status",
	  "csg-phase-status inline-flex items-center gap-2 text-xs", "phase:idle",
	  655.0f, 152.0f, 240.0f, 20.0f, 0, 0 },
	{ CSG_CR_NODE_TOOL_CARD, CSG_CR_NODE_ASSISTANT_TURN, "section", "csg-tool-card",
	  "csg-tool-card rounded-lg border border-border p-3", "Tool Call",
	  655.0f, 178.0f, 768.0f, 84.0f, 0, 0 },
	{ CSG_CR_NODE_APPROVAL_BAR, CSG_CR_NODE_TOOL_CARD, "div", "csg-approval-bar",
	  "csg-approval-bar flex items-center justify-between gap-2 pt-2", "Permission required",
	  667.0f, 224.0f, 744.0f, 32.0f, 0, 0 },
	{ CSG_CR_NODE_APPROVE_BTN, CSG_CR_NODE_APPROVAL_BAR, "button", "csg-btn-approve",
	  "agy-button csg-btn-approve px-3 py-1 rounded", "Approve",
	  1240.0f, 226.0f, 80.0f, 28.0f, CSG_CR_EV_APPROVE_TOOL, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_DENY_BTN, CSG_CR_NODE_APPROVAL_BAR, "button", "csg-btn-deny",
	  "agy-button csg-btn-deny px-3 py-1 rounded", "Deny",
	  1328.0f, 226.0f, 72.0f, 28.0f, CSG_CR_EV_DENY_TOOL, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_DIFF_PANEL, CSG_CR_NODE_ASSISTANT_TURN, "section", "csg-diff-panel",
	  "csg-diff-panel rounded-lg border border-border", "Turn Diff",
	  655.0f, 270.0f, 768.0f, 120.0f, CSG_CR_EV_OPEN_DIFF, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_ARTIFACT_CARD, CSG_CR_NODE_ASSISTANT_TURN, "section", "csg-artifact-card",
	  "csg-artifact-card rounded-lg border border-border", "Artifact",
	  655.0f, 398.0f, 896.0f, 64.0f, CSG_CR_EV_OPEN_ARTIFACT, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_SUBAGENT_TREE, CSG_CR_NODE_ASSISTANT_TURN, "section", "csg-subagent-tree",
	  "csg-subagent-tree rounded-lg border border-border", "Subagents",
	  655.0f, 470.0f, 768.0f, 88.0f, CSG_CR_EV_SELECT_SUBAGENT, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_SUBAGENT_STOP_BTN, CSG_CR_NODE_SUBAGENT_TREE, "button", "csg-subagent-stop",
	  "agy-button csg-btn-stop-tree px-2 py-1 rounded text-xs", "Stop Tree",
	  1330.0f, 478.0f, 80.0f, 24.0f, CSG_CR_EV_STOP_SUBAGENT_TREE, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_SCROLL_BOTTOM_BTN, CSG_CR_NODE_SCROLLER, "button", "csg-scroll-bottom",
	  "agy-button csg-scroll-bottom rounded-full shadow", "Scroll to bottom",
	  1020.0f, 792.0f, 36.0f, 36.0f, CSG_CR_EV_SCROLL_BOTTOM, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_TURN_ACTIONS, CSG_CR_NODE_ASSISTANT_TURN, "div", "csg-turn-actions",
	  "csg-turn-actions flex items-center gap-1", "Copy Revert Export",
	  655.0f, 566.0f, 240.0f, 24.0f, CSG_CR_EV_REVERT_STEP, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_COMPOSER_DOCK, CSG_CR_NODE_ROOT, "div", "csg-composer-dock",
	  "csg-composer-dock w-full shrink-0", "",
	  257.0f, 833.0f, 1564.0f, 142.0f, 0, 0 },
	{ CSG_CR_NODE_COMPOSER_ROOT, CSG_CR_NODE_COMPOSER_DOCK, "div", "antigravity.agentSidePanelInputBox",
	  "surface-composer relative mx-auto w-full max-w-[48rem]", "",
	  655.0f, 833.0f, 768.0f, 118.0f, 0, 0 },
	{ CSG_CR_NODE_HEADER_BAR, CSG_CR_NODE_COMPOSER_ROOT, "div", "csg-composer-header-bar",
	  "csg-composer-header flex items-center justify-between px-2", "",
	  656.0f, 834.0f, 766.0f, 36.0f, 0, 0 },
	{ CSG_CR_NODE_WORKSPACE_BTN, CSG_CR_NODE_HEADER_BAR, "button", "csg-workspace-btn",
	  "agy-button csg-workspace-picker inline-flex items-center", "cantseegravity",
	  660.0f, 838.0f, 143.7f, 28.0f, CSG_CR_EV_SWITCH_WORKSPACE, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_ENV_BTN, CSG_CR_NODE_HEADER_BAR, "button", "csg-env-btn",
	  "agy-button csg-env-picker inline-flex items-center", "Local Checkout",
	  805.7f, 838.0f, 138.5f, 28.0f, CSG_CR_EV_SWITCH_ENV, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_COMPOSER_CARD, CSG_CR_NODE_COMPOSER_ROOT, "div", "csg-composer-card",
	  "surface-composer-card flex flex-col", "",
	  656.0f, 870.0f, 766.0f, 80.0f, 0, 0 },
	{ CSG_CR_NODE_ATTACHMENTS_BAR, CSG_CR_NODE_COMPOSER_CARD, "div", "chat-composer-attachments",
	  "flex flex-wrap items-center gap-1 border-b border-border p-1", "",
	  660.0f, 870.0f, 758.0f, 24.0f, CSG_CR_EV_REMOVE_ATTACHMENT, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_INPUT_COMBOBOX, CSG_CR_NODE_COMPOSER_CARD, "textarea", "csg-composer-input",
	  "csg-composer-combobox w-full resize-none bg-transparent",
	  "Ask anything, @ to mention, / for actions",
	  660.0f, 874.0f, 758.0f, 40.0f, CSG_CR_EV_INPUT_CHANGE,
	  CSG_CR_EV_INPUT | CSG_CR_EV_KEYDOWN | CSG_CR_EV_SUBMIT },
	{ CSG_CR_NODE_SLASH_POPOVER, CSG_CR_NODE_COMPOSER_CARD, "div", "csg-slash-popover",
	  "csg-slash-popover rounded-lg border border-border shadow-lg", "/commands",
	  660.0f, 670.0f, 360.0f, 196.0f, CSG_CR_EV_EXEC_SLASH, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_COMPOSER_FOOTER, CSG_CR_NODE_COMPOSER_CARD, "div", "csg-composer-footer",
	  "agy-composer-footer flex items-center justify-between px-1", "",
	  660.0f, 914.0f, 758.0f, 32.0f, 0, 0 },
	{ CSG_CR_NODE_ADD_CONTEXT_BTN, CSG_CR_NODE_COMPOSER_FOOTER, "button", "csg-add-context-btn",
	  "agy-button agy-button-icon inline-flex items-center justify-center", "+",
	  662.0f, 916.0f, 28.0f, 28.0f, CSG_CR_EV_ADD_ATTACHMENT, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_MODEL_BTN, CSG_CR_NODE_COMPOSER_FOOTER, "button", "csg-model-picker-btn",
	  "agy-button csg-model-chip inline-flex items-center gap-1.5", "Orchestrator Gemini Neon Medium",
	  690.0f, 916.0f, 227.7f, 28.0f, CSG_CR_EV_SWITCH_MODEL, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_MODE_BTN, CSG_CR_NODE_COMPOSER_FOOTER, "button", "csg-mode-picker-btn",
	  "agy-button csg-mode-chip inline-flex items-center gap-1", "Turbo",
	  1307.3f, 916.0f, 78.7f, 28.0f, CSG_CR_EV_SWITCH_PERM_MODE, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_SEND_BTN, CSG_CR_NODE_COMPOSER_FOOTER, "button", "csg-send-btn",
	  "agy-button csg-send-btn inline-flex items-center justify-center", "Send",
	  1388.0f, 916.0f, 28.0f, 28.0f, CSG_CR_EV_SEND_MESSAGE, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_CANCEL_BTN, CSG_CR_NODE_COMPOSER_FOOTER, "button", "csg-cancel-btn",
	  "agy-button csg-cancel-btn inline-flex items-center justify-center", "Stop",
	  1388.0f, 916.0f, 28.0f, 28.0f, CSG_CR_EV_CANCEL_TURN, CSG_CR_EV_CLICK },
	{ CSG_CR_NODE_AUX_PANEL, CSG_CR_NODE_ROOT, "aside", "csg-overview-panel",
	  "overview-panel flex flex-col border-l border-border", "Overview",
	  1829.0f, 0.0f, 628.8f, 983.0f, 0, 0 },
	{ CSG_CR_NODE_AUX_TOGGLE_BTN, CSG_CR_NODE_ROOT, "button", "csg-aux-toggle-btn",
	  "agy-button agy-button-icon inline-flex items-center justify-center", "Toggle Overview",
	  1793.0f, 6.0f, 28.0f, 28.0f, CSG_CR_EV_TOGGLE_AUX_PANEL, CSG_CR_EV_CLICK }
};

/* Resolved design tokens from parity/css/custom_properties.json */
static const csg_uikit_token_t k_cr_tokens[] = {
	{ "--background",              "#070708"                   },
	{ "--foreground",              "#FFFFFF"                   },
	{ "--card",                    "#131317"                   },
	{ "--border",                  "rgb(255 255 255 / 0.06)"   },
	{ "--muted",                   "rgb(255 255 255 / 0.042)"  },
	{ "--muted-foreground",        "#87888F"                   },
	{ "--primary",                 "#2F71E3"                   },
	{ "--secondary",               "rgb(255 255 255 / 0.075)"  },
	{ "--accent",                  "#244235"                   },
	{ "--error",                   "#de5555"                   },
	{ "--success",                 "#7aae66"                   },
	{ "--warning",                 "#f3c949"                   },
	{ "--max-conversation-width",  "48rem"                     },
	{ "--max-artifact-width",      "56rem"                     },
	{ "--composer-outer-radius",   "21px"                      },
	{ "--composer-inner-radius",   "20px"                      }
};

/* Event bindings mirrored 1:1 in web/ui/ports/chat-runtime/chat_runtime.js */
static const csg_uikit_event_binding_t k_cr_events[] = {
	{ CSG_CR_EV_SEND_MESSAGE,      "click",   "chat.sendUserCascadeMessage" },
	{ CSG_CR_EV_CANCEL_TURN,       "click",   "chat.cancelCascadeInvocation" },
	{ CSG_CR_EV_APPROVE_TOOL,      "click",   "chat.handleCascadeUserInteraction.approve" },
	{ CSG_CR_EV_DENY_TOOL,         "click",   "chat.handleCascadeUserInteraction.deny" },
	{ CSG_CR_EV_OPEN_DIFF,         "click",   "chat.getTurnDiff" },
	{ CSG_CR_EV_OPEN_ARTIFACT,     "click",   "chat.getArtifactSnapshots" },
	{ CSG_CR_EV_ADD_ATTACHMENT,    "click",   "chat.addAttachment" },
	{ CSG_CR_EV_REMOVE_ATTACHMENT, "click",   "chat.removeAttachment" },
	{ CSG_CR_EV_SWITCH_MODEL,      "click",   "chat.setSelectedModel" },
	{ CSG_CR_EV_SWITCH_PERM_MODE,  "click",   "chat.setPermissionPreset" },
	{ CSG_CR_EV_TRIGGER_SLASH,     "input",   "chat.getSlashCommands" },
	{ CSG_CR_EV_EXEC_SLASH,        "click",   "chat.execSlashCommand" },
	{ CSG_CR_EV_STOP_SUBAGENT_TREE,"click",   "chat.forceStopCascadeTree" },
	{ CSG_CR_EV_SELECT_SUBAGENT,   "click",   "chat.selectSubagent" },
	{ CSG_CR_EV_REVERT_STEP,       "click",   "chat.revertToCascadeStep" },
	{ CSG_CR_EV_FEEDBACK_UP,       "click",   "chat.recordChatFeedback.up" },
	{ CSG_CR_EV_FEEDBACK_DOWN,     "click",   "chat.recordChatFeedback.down" },
	{ CSG_CR_EV_COPY_MESSAGE,      "click",   "chat.copyMessage" },
	{ CSG_CR_EV_TOGGLE_THINKING,   "click",   "chat.toggleThinking" },
	{ CSG_CR_EV_SCROLL_BOTTOM,     "click",   "chat.scrollToBottom" },
	{ CSG_CR_EV_SWITCH_WORKSPACE,  "click",   "chat.switchWorkspace" },
	{ CSG_CR_EV_SWITCH_ENV,        "click",   "chat.switchEnvironment" },
	{ CSG_CR_EV_TOGGLE_AUX_PANEL,  "click",   "chat.toggleOverviewPanel" },
	{ CSG_CR_EV_EXPORT_MARKDOWN,   "click",   "chat.convertTrajectoryToMarkdown" },
	{ CSG_CR_EV_INPUT_CHANGE,      "input",   "chat.inputChange" },
	{ CSG_CR_EV_NEW_CONVERSATION,  "click",   "chat.startCascade" }
};

/* Exact reference RPC and IPC channel table */
static const csg_cr_channel_desc_t k_cr_channels[CSG_CR_CH_COUNT] = {
	{ CSG_CR_CH_START_CASCADE,          "CR-01",
	  "/exa.language_server_pb.LanguageServerService/StartCascade",
	  "parity/reverse/bundles/main.js:7356 @4484168" },
	{ CSG_CR_CH_SEND_USER_MESSAGE,      "CR-02",
	  "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage",
	  "parity/reverse/bundles/main.js:7353 @4482649" },
	{ CSG_CR_CH_STREAM_AGENT_UPDATES,   "CR-03",
	  "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates",
	  "parity/reverse/bundles/main.js:7404 @4508532" },
	{ CSG_CR_CH_HANDLE_INTERACTION,     "CR-04",
	  "/exa.language_server_pb.LanguageServerService/HandleCascadeUserInteraction",
	  "parity/reverse/bundles/main.js:7355 @4483387" },
	{ CSG_CR_CH_CANCEL_INVOCATION,      "CR-05",
	  "/exa.language_server_pb.LanguageServerService/CancelCascadeInvocation",
	  "parity/reverse/bundles/main.js:7353 @4482381" },
	{ CSG_CR_CH_FORCE_STOP_TREE,        "CR-06",
	  "/exa.language_server_pb.LanguageServerService/ForceStopCascadeTree",
	  "parity/reverse/bundles/main.js:7353 @4482435" },
	{ CSG_CR_CH_REVERT_STEP,            "CR-07",
	  "/exa.language_server_pb.LanguageServerService/RevertToCascadeStep",
	  "parity/reverse/bundles/main.js:7354 @4482945" },
	{ CSG_CR_CH_GET_REVERT_PREVIEW,     "CR-08",
	  "/exa.language_server_pb.LanguageServerService/GetRevertPreview",
	  "parity/reverse/bundles/main.js:7360 @4486246" },
	{ CSG_CR_CH_GET_TURN_DIFF,          "CR-09",
	  "/exa.language_server_pb.LanguageServerService/GetTurnDiff",
	  "parity/reverse/bundles/main.js:7367 @4489926" },
	{ CSG_CR_CH_GET_TRAJECTORY_DIFFS,   "CR-10",
	  "/exa.language_server_pb.LanguageServerService/GetTrajectoryFileDiffs",
	  "parity/reverse/bundles/main.js:7368 @4490047" },
	{ CSG_CR_CH_LIST_ARTIFACTS,         "CR-11",
	  "/exa.language_server_pb.LanguageServerService/ListAgentArtifacts",
	  "parity/reverse/language_server/rpc_paths.json + main.js:1172 @1376527" },
	{ CSG_CR_CH_GET_ARTIFACT_SNAPSHOTS, "CR-12",
	  "/exa.language_server_pb.LanguageServerService/GetArtifactSnapshots",
	  "parity/reverse/language_server/rpc_paths.json + main.js:17484 @8836056" },
	{ CSG_CR_CH_GET_AVAILABLE_MODELS,   "CR-13",
	  "/exa.language_server_pb.LanguageServerService/GetAvailableModels",
	  "parity/reverse/bundles/main.js:18056 @9139521" },
	{ CSG_CR_CH_GET_MODEL_CONFIGS,      "CR-14",
	  "/exa.language_server_pb.LanguageServerService/GetCascadeModelConfigData",
	  "parity/reverse/bundles/main.js:2484 @2450476" },
	{ CSG_CR_CH_GET_SLASH_COMMANDS,     "CR-15",
	  "/exa.language_server_pb.LanguageServerService/GetSlashCommands",
	  "parity/reverse/bundles/main.js:7363 @4487635" },
	{ CSG_CR_CH_GET_ALL_WORKFLOWS,      "CR-16",
	  "/exa.language_server_pb.LanguageServerService/GetAllWorkflows",
	  "parity/reverse/bundles/main.js:5260 @3536192" },
	{ CSG_CR_CH_RECORD_FEEDBACK,        "CR-17",
	  "/exa.api_server_pb.ApiServerService/RecordChatFeedback",
	  "parity/reverse/language_server/rpc_paths.json" },
	{ CSG_CR_CH_CONVERT_MARKDOWN,       "CR-18",
	  "/exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown",
	  "parity/reverse/language_server/rpc_paths.json" },
	{ CSG_CR_CH_UPDATE_ANNOTATIONS,     "CR-19",
	  "/exa.language_server_pb.LanguageServerService/UpdateConversationAnnotations",
	  "parity/reverse/bundles/main.js:7371" },
	{ CSG_CR_CH_GET_PERM_SETTINGS,      "CR-20",
	  "/exa.language_server_pb.LanguageServerService/GetPermissionSettings",
	  "parity/reverse/bundles/main.js:7373 + diffs/10_execution_mode_menu.json" },
	{ CSG_CR_CH_GET_WORKSPACE_INFOS,    "CR-21",
	  "/exa.language_server_pb.LanguageServerService/GetWorkspaceInfos",
	  "parity/reverse/language_server/rpc_paths.json + diffs/11_workspace_picker.json" },
	{ CSG_CR_CH_ADD_TRACKED_WORKSPACE,  "CR-22",
	  "/exa.language_server_pb.LanguageServerService/AddTrackedWorkspace",
	  "parity/reverse/language_server/rpc_paths.json" },
	{ CSG_CR_CH_CALL_MCP_APP_TOOL,      "CR-23",
	  "/exa.language_server_pb.LanguageServerService/CallMcpAppTool",
	  "parity/reverse/bundles/main.js:7367" },
	{ CSG_CR_CH_IPC_ENV_LOCAL,          "CR-24",
	  "env:local",
	  "parity/reverse/js_analysis/ipc_channels.json" },
	{ CSG_CR_CH_IPC_ENV_CLOUD,          "CR-25",
	  "env:cloud",
	  "parity/reverse/js_analysis/ipc_channels.json" },
	{ CSG_CR_CH_IPC_PHASE_LOADING,      "CR-26",
	  "phase:loading",
	  "parity/reverse/js_analysis/ipc_channels.json" },
	{ CSG_CR_CH_IPC_PHASE_THINKING,     "CR-27",
	  "phase:thinking",
	  "parity/reverse/js_analysis/ipc_channels.json" },
	{ CSG_CR_CH_IPC_PHASE_WORKING,      "CR-28",
	  "phase:working",
	  "parity/reverse/js_analysis/ipc_channels.json" },
	{ CSG_CR_CH_ROUTE_FILES,            "CR-29",
	  "/files",
	  "parity/reverse/js_analysis/routes.json" },
	{ CSG_CR_CH_ROUTE_SETTINGS,         "CR-30",
	  "/settings",
	  "parity/reverse/js_analysis/routes.json" }
};

static const csg_uikit_surface_t k_cr_surface = {
	"chat-runtime",
	k_cr_nodes,
	sizeof(k_cr_nodes) / sizeof(k_cr_nodes[0]),
	k_cr_tokens,
	sizeof(k_cr_tokens) / sizeof(k_cr_tokens[0]),
	k_cr_events,
	sizeof(k_cr_events) / sizeof(k_cr_events[0])
};

const csg_uikit_surface_t *csg_uikit_chat_runtime_surface(void) {
	return &k_cr_surface;
}

const csg_uikit_node_t *csg_uikit_chat_runtime_find_node(uint16_t id) {
	for (size_t i = 0u; i < k_cr_surface.node_count; i++) {
		if (k_cr_nodes[i].id == id) return &k_cr_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_chat_runtime_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0u; i < k_cr_surface.token_count; i++) {
		if (strcmp(k_cr_tokens[i].css_var, css_var) == 0) return k_cr_tokens[i].value;
	}
	return NULL;
}

const csg_cr_channel_desc_t *csg_uikit_chat_runtime_channels(size_t *out_count) {
	if (out_count) *out_count = CSG_CR_CH_COUNT;
	return k_cr_channels;
}

const csg_cr_channel_desc_t *csg_uikit_chat_runtime_channel(csg_cr_channel_id_t id) {
	if ((size_t)id >= CSG_CR_CH_COUNT) return NULL;
	return &k_cr_channels[id];
}

void csg_cr_init(csg_cr_state_t *st, const char *conversation_id, const char *workspace_uri) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
	cr_copy_str(st->conversation_id, sizeof(st->conversation_id),
	            conversation_id ? conversation_id : "cascade-001");
	cr_copy_str(st->workspace_uri, sizeof(st->workspace_uri),
	            workspace_uri ? workspace_uri : "file:///home/dev/src/cantseegravity");
	cr_copy_str(st->model_id, sizeof(st->model_id), "gemini-2.5-pro");
	cr_copy_str(st->env_mode, sizeof(st->env_mode), "env:local");
	st->perm_preset = CSG_CR_PERM_TURBO;
	st->run_status = CSG_CR_RUN_IDLE;
	st->phase = CSG_CR_PHASE_IDLE;
	st->fully_idle = true;
	st->sticky_auto_scroll = true;
	st->next_turn_id = 1u;
	st->alloc_count = 0u;
}

bool csg_cr_start_cascade(csg_cr_state_t *st, const char *cascade_id, const char *model_id) {
	if (!st || !cascade_id || cascade_id[0] == '\0') return false;
	cr_copy_str(st->conversation_id, sizeof(st->conversation_id), cascade_id);
	snprintf(st->trajectory_id, sizeof(st->trajectory_id), "traj-%.58s", st->conversation_id);
	if (model_id && model_id[0] != '\0') {
		cr_copy_str(st->model_id, sizeof(st->model_id), model_id);
	}
	st->run_status = CSG_CR_RUN_IDLE;
	st->fully_idle = true;
	cr_record_dispatch(st, CSG_CR_CH_START_CASCADE, st->conversation_id);
	cr_record_dispatch(st, CSG_CR_CH_STREAM_AGENT_UPDATES, st->conversation_id);
	return true;
}

bool csg_cr_add_attachment(csg_cr_state_t *st, const char *name, const char *path,
                           const char *mime, uint32_t size_bytes, bool is_folder) {
	if (!st || !name || name[0] == '\0') return false;
	if (st->attachment_count >= CSG_CR_MAX_ATTACHMENTS) return false;
	csg_cr_attachment_t *a = &st->attachments[st->attachment_count++];
	memset(a, 0, sizeof(*a));
	cr_copy_str(a->name, sizeof(a->name), name);
	cr_copy_str(a->path, sizeof(a->path), path ? path : name);
	cr_copy_str(a->mime, sizeof(a->mime), mime ? mime : "application/octet-stream");
	a->size_bytes = size_bytes;
	a->is_folder = is_folder;
	cr_record_dispatch(st, CSG_CR_CH_ROUTE_FILES, a->path);
	return true;
}

bool csg_cr_remove_attachment(csg_cr_state_t *st, uint32_t index) {
	if (!st || index >= st->attachment_count) return false;
	for (uint32_t i = index; i + 1u < st->attachment_count; i++) {
		st->attachments[i] = st->attachments[i + 1u];
	}
	st->attachment_count--;
	memset(&st->attachments[st->attachment_count], 0, sizeof(st->attachments[0]));
	return true;
}

bool csg_cr_send_message(csg_cr_state_t *st, const char *text) {
	if (!st || !text || text[0] == '\0') return false;
	if (text[0] == '/') {
		if (csg_cr_exec_slash_cmd(st, text)) return true;
	}
	if (st->message_count + 2u > CSG_CR_MAX_MESSAGES) return false;

	uint32_t tid = st->next_turn_id++;
	csg_cr_message_t *um = &st->messages[st->message_count++];
	memset(um, 0, sizeof(*um));
	um->turn_id = tid;
	um->role = 0u;
	cr_copy_str(um->text, sizeof(um->text), text);

	csg_cr_message_t *am = &st->messages[st->message_count++];
	memset(am, 0, sizeof(*am));
	am->turn_id = tid;
	am->role = 1u;
	am->streaming = true;

	st->run_status = CSG_CR_RUN_RUNNING;
	st->phase = CSG_CR_PHASE_LOADING;
	st->fully_idle = false;
	st->attachment_count = 0u;

	cr_record_dispatch(st, CSG_CR_CH_SEND_USER_MESSAGE, text);
	cr_record_dispatch(st, CSG_CR_CH_IPC_PHASE_LOADING, "phase:loading");
	return true;
}

bool csg_cr_ingest_stream_chunk(csg_cr_state_t *st, csg_cr_phase_t phase,
                                const char *thinking_delta, const char *text_delta,
                                bool is_final) {
	if (!st || st->message_count == 0u) return false;
	csg_cr_message_t *am = &st->messages[st->message_count - 1u];
	if (am->role != 1u) return false;

	st->phase = phase;
	if (phase == CSG_CR_PHASE_THINKING || phase == CSG_CR_PHASE_THINKING_ELLIPSIS) {
		cr_record_dispatch(st, CSG_CR_CH_IPC_PHASE_THINKING, "phase:thinking");
	} else if (phase == CSG_CR_PHASE_WORKING) {
		cr_record_dispatch(st, CSG_CR_CH_IPC_PHASE_WORKING, "phase:working");
	}
	if (thinking_delta && thinking_delta[0] != '\0') {
		cr_append_str(am->thinking, sizeof(am->thinking), thinking_delta);
	}
	if (text_delta && text_delta[0] != '\0') {
		cr_append_str(am->text, sizeof(am->text), text_delta);
	}
	if (is_final) {
		am->streaming = false;
		st->run_status = CSG_CR_RUN_IDLE;
		st->phase = CSG_CR_PHASE_IDLE;
		st->fully_idle = true;
	}
	return true;
}

bool csg_cr_upsert_tool_call(csg_cr_state_t *st, uint32_t step_index, const char *name,
                             const char *args, csg_cr_step_status_t status,
                             bool needs_attention, const char *result) {
	if (!st || !name || name[0] == '\0') return false;
	csg_cr_tool_call_t *tc = NULL;
	for (uint32_t i = 0u; i < st->tool_count; i++) {
		if (st->tools[i].step_index == step_index) {
			tc = &st->tools[i];
			break;
		}
	}
	if (!tc) {
		if (st->tool_count >= CSG_CR_MAX_TOOLS) return false;
		tc = &st->tools[st->tool_count++];
		memset(tc, 0, sizeof(*tc));
		tc->step_index = step_index;
	}
	cr_copy_str(tc->name, sizeof(tc->name), name);
	if (args) cr_copy_str(tc->args, sizeof(tc->args), args);
	if (result) cr_copy_str(tc->result, sizeof(tc->result), result);
	tc->status = status;
	tc->needs_attention = needs_attention;
	if (strncmp(name, "mcp_", 4u) == 0) {
		cr_record_dispatch(st, CSG_CR_CH_CALL_MCP_APP_TOOL, name);
	}
	return true;
}

bool csg_cr_respond_interaction(csg_cr_state_t *st, uint32_t step_index, bool approved,
                                const char *reason) {
	if (!st) return false;
	for (uint32_t i = 0u; i < st->tool_count; i++) {
		if (st->tools[i].step_index == step_index) {
			st->tools[i].needs_attention = false;
			st->tools[i].approved = approved;
			st->tools[i].status = approved ? CSG_CR_STEP_RUNNING : CSG_CR_STEP_CANCELED;
			if (reason && reason[0] != '\0') {
				cr_copy_str(st->tools[i].result, sizeof(st->tools[i].result), reason);
			}
			cr_record_dispatch(st, CSG_CR_CH_HANDLE_INTERACTION,
			                   approved ? "approved" : "denied");
			return true;
		}
	}
	return false;
}

bool csg_cr_add_diff(csg_cr_state_t *st, const char *path, uint32_t additions,
                     uint32_t deletions, const char *hunk) {
	if (!st || !path || path[0] == '\0') return false;
	if (st->diff_count >= CSG_CR_MAX_DIFFS) return false;
	csg_cr_diff_t *d = &st->diffs[st->diff_count++];
	memset(d, 0, sizeof(*d));
	cr_copy_str(d->path, sizeof(d->path), path);
	d->additions = additions;
	d->deletions = deletions;
	cr_copy_str(d->hunk, sizeof(d->hunk), hunk ? hunk : "");
	cr_record_dispatch(st, CSG_CR_CH_GET_TURN_DIFF, d->path);
	cr_record_dispatch(st, CSG_CR_CH_GET_TRAJECTORY_DIFFS, d->path);
	return true;
}

bool csg_cr_add_artifact(csg_cr_state_t *st, const char *id, const char *title,
                         const char *path, const char *mime, uint32_t size_bytes) {
	if (!st || !id || id[0] == '\0') return false;
	if (st->artifact_count >= CSG_CR_MAX_ARTIFACTS) return false;
	csg_cr_artifact_t *a = &st->artifacts[st->artifact_count++];
	memset(a, 0, sizeof(*a));
	cr_copy_str(a->id, sizeof(a->id), id);
	cr_copy_str(a->title, sizeof(a->title), title ? title : id);
	cr_copy_str(a->path, sizeof(a->path), path ? path : "");
	cr_copy_str(a->mime, sizeof(a->mime), mime ? mime : "text/markdown");
	a->size_bytes = size_bytes;
	cr_record_dispatch(st, CSG_CR_CH_LIST_ARTIFACTS, a->id);
	cr_record_dispatch(st, CSG_CR_CH_GET_ARTIFACT_SNAPSHOTS, a->path);
	return true;
}

bool csg_cr_switch_model(csg_cr_state_t *st, const char *model_id) {
	if (!st || !model_id || model_id[0] == '\0') return false;
	cr_copy_str(st->model_id, sizeof(st->model_id), model_id);
	cr_record_dispatch(st, CSG_CR_CH_GET_AVAILABLE_MODELS, st->model_id);
	cr_record_dispatch(st, CSG_CR_CH_GET_MODEL_CONFIGS, st->model_id);
	return true;
}

bool csg_cr_set_perm_preset(csg_cr_state_t *st, csg_cr_perm_preset_t preset) {
	if (!st) return false;
	st->perm_preset = preset;
	const char *label = (preset == CSG_CR_PERM_TURBO) ? "Turbo" :
	                    (preset == CSG_CR_PERM_AUTO) ? "Auto" : "Request Review";
	cr_record_dispatch(st, CSG_CR_CH_GET_PERM_SETTINGS, label);
	return true;
}

bool csg_cr_register_slash_cmd(csg_cr_state_t *st, const char *name,
                               const char *description, bool is_skill) {
	if (!st || !name || name[0] == '\0') return false;
	if (st->slash_cmd_count >= CSG_CR_MAX_SLASH_CMDS) return false;
	csg_cr_slash_cmd_t *c = &st->slash_cmds[st->slash_cmd_count++];
	memset(c, 0, sizeof(*c));
	cr_copy_str(c->name, sizeof(c->name), name);
	cr_copy_str(c->description, sizeof(c->description), description ? description : "");
	c->is_skill = is_skill;
	return true;
}

bool csg_cr_exec_slash_cmd(csg_cr_state_t *st, const char *input_text) {
	if (!st || !input_text || input_text[0] != '/') return false;
	const char *cmd = input_text + 1;
	size_t cmd_len = 0u;
	while (cmd[cmd_len] != '\0' && cmd[cmd_len] != ' ') cmd_len++;
	for (uint32_t i = 0u; i < st->slash_cmd_count; i++) {
		if (strlen(st->slash_cmds[i].name) == cmd_len &&
		    strncmp(st->slash_cmds[i].name, cmd, cmd_len) == 0) {
			st->slash_popover_open = false;
			cr_record_dispatch(st, CSG_CR_CH_GET_SLASH_COMMANDS, st->slash_cmds[i].name);
			cr_record_dispatch(st, CSG_CR_CH_GET_ALL_WORKFLOWS, st->slash_cmds[i].name);
			return true;
		}
	}
	return false;
}

bool csg_cr_upsert_subagent(csg_cr_state_t *st, const char *cascade_id,
                            const char *parent_id, csg_cr_run_status_t status,
                            bool needs_attention, bool killed, const char *summary) {
	if (!st || !cascade_id || cascade_id[0] == '\0') return false;
	csg_cr_subagent_t *sa = NULL;
	for (uint32_t i = 0u; i < st->subagent_count; i++) {
		if (strcmp(st->subagents[i].cascade_id, cascade_id) == 0) {
			sa = &st->subagents[i];
			break;
		}
	}
	if (!sa) {
		if (st->subagent_count >= CSG_CR_MAX_SUBAGENTS) return false;
		sa = &st->subagents[st->subagent_count++];
		memset(sa, 0, sizeof(*sa));
		cr_copy_str(sa->cascade_id, sizeof(sa->cascade_id), cascade_id);
	}
	if (parent_id) cr_copy_str(sa->parent_id, sizeof(sa->parent_id), parent_id);
	sa->status = status;
	sa->needs_attention = needs_attention;
	sa->killed = killed;
	sa->step_count++;
	if (summary) cr_copy_str(sa->summary, sizeof(sa->summary), summary);
	return true;
}

/* Exact kCa sort bucket order from parity/reverse/bundles/main.js:2528 @2470269 */
csg_cr_subagent_bucket_t csg_cr_subagent_sort_bucket(const csg_cr_subagent_t *sa) {
	if (!sa) return CSG_CR_BUCKET_DONE;
	if (sa->killed) return CSG_CR_BUCKET_KILLED;
	if (sa->needs_attention) return CSG_CR_BUCKET_NEEDS_ATTENTION;
	if (sa->status == CSG_CR_RUN_RUNNING || sa->status == CSG_CR_RUN_BUSY) {
		return CSG_CR_BUCKET_RUNNING;
	}
	return CSG_CR_BUCKET_DONE;
}

bool csg_cr_force_stop_tree(csg_cr_state_t *st, const char *cascade_id) {
	if (!st || !cascade_id) return false;
	for (uint32_t i = 0u; i < st->subagent_count; i++) {
		if (strcmp(st->subagents[i].cascade_id, cascade_id) == 0 ||
		    strcmp(st->subagents[i].parent_id, cascade_id) == 0) {
			st->subagents[i].killed = true;
			st->subagents[i].status = CSG_CR_RUN_IDLE;
			st->subagents[i].needs_attention = false;
		}
	}
	cr_record_dispatch(st, CSG_CR_CH_FORCE_STOP_TREE, cascade_id);
	return true;
}

bool csg_cr_cancel_turn(csg_cr_state_t *st) {
	if (!st) return false;
	st->run_status = CSG_CR_RUN_IDLE;
	st->phase = CSG_CR_PHASE_IDLE;
	st->fully_idle = true;
	if (st->message_count > 0u && st->messages[st->message_count - 1u].role == 1u) {
		st->messages[st->message_count - 1u].streaming = false;
	}
	cr_record_dispatch(st, CSG_CR_CH_CANCEL_INVOCATION, st->conversation_id);
	return true;
}

bool csg_cr_revert_step(csg_cr_state_t *st, uint32_t step_index) {
	if (!st) return false;
	char buf[32];
	snprintf(buf, sizeof(buf), "step=%u", (unsigned)step_index);
	cr_record_dispatch(st, CSG_CR_CH_GET_REVERT_PREVIEW, buf);
	cr_record_dispatch(st, CSG_CR_CH_REVERT_STEP, buf);
	if (st->message_count >= 2u) {
		st->message_count -= 2u;
	}
	return true;
}

bool csg_cr_record_feedback(csg_cr_state_t *st, uint32_t turn_id, int8_t vote) {
	if (!st) return false;
	for (uint32_t i = 0u; i < st->message_count; i++) {
		if (st->messages[i].turn_id == turn_id && st->messages[i].role == 1u) {
			st->messages[i].feedback = vote;
			cr_record_dispatch(st, CSG_CR_CH_RECORD_FEEDBACK, vote > 0 ? "up" : "down");
			return true;
		}
	}
	return false;
}

/* Exact sticky auto-scroll @25px and scroll-to-bottom button @100px (main.js:8447 @5062502) */
void csg_cr_update_scroll(csg_cr_state_t *st, float distance_from_bottom_px) {
	if (!st) return;
	if (distance_from_bottom_px < 0.0f) distance_from_bottom_px = 0.0f;
	st->distance_from_bottom_px = distance_from_bottom_px;
	st->sticky_auto_scroll = (distance_from_bottom_px <= CSG_CR_AUTO_SCROLL_PX);
	st->show_scroll_bottom = (distance_from_bottom_px > CSG_CR_SCROLL_BTN_PX);
}

bool csg_cr_switch_workspace(csg_cr_state_t *st, const char *workspace_uri) {
	if (!st || !workspace_uri || workspace_uri[0] == '\0') return false;
	cr_copy_str(st->workspace_uri, sizeof(st->workspace_uri), workspace_uri);
	cr_record_dispatch(st, CSG_CR_CH_GET_WORKSPACE_INFOS, st->workspace_uri);
	cr_record_dispatch(st, CSG_CR_CH_ADD_TRACKED_WORKSPACE, st->workspace_uri);
	return true;
}

bool csg_cr_switch_env(csg_cr_state_t *st, bool is_cloud) {
	if (!st) return false;
	cr_copy_str(st->env_mode, sizeof(st->env_mode), is_cloud ? "env:cloud" : "env:local");
	cr_record_dispatch(st, is_cloud ? CSG_CR_CH_IPC_ENV_CLOUD : CSG_CR_CH_IPC_ENV_LOCAL,
	                   st->env_mode);
	return true;
}

bool csg_cr_export_markdown(csg_cr_state_t *st, char *out_buf, size_t out_cap, size_t *out_len) {
	if (!st || !out_buf || out_cap == 0u) return false;
	out_buf[0] = '\0';
	cr_append_str(out_buf, out_cap, "# Conversation ");
	cr_append_str(out_buf, out_cap, st->conversation_id);
	cr_append_str(out_buf, out_cap, "\n");
	for (uint32_t i = 0u; i < st->message_count; i++) {
		cr_append_str(out_buf, out_cap, st->messages[i].role == 0u ? "## User\n" : "## Assistant\n");
		cr_append_str(out_buf, out_cap, st->messages[i].text);
		cr_append_str(out_buf, out_cap, "\n");
	}
	if (out_len) *out_len = strlen(out_buf);
	cr_record_dispatch(st, CSG_CR_CH_CONVERT_MARKDOWN, st->conversation_id);
	cr_record_dispatch(st, CSG_CR_CH_UPDATE_ANNOTATIONS, st->conversation_id);
	return true;
}

bool csg_cr_dispatch_vdom_event(csg_cr_state_t *st, uint16_t event_id, const char *payload) {
	if (!st) return false;
	switch (event_id) {
	case CSG_CR_EV_SEND_MESSAGE:
		return csg_cr_send_message(st, payload ? payload : "ping");
	case CSG_CR_EV_CANCEL_TURN:
		return csg_cr_cancel_turn(st);
	case CSG_CR_EV_APPROVE_TOOL:
		return st->tool_count > 0u ?
		       csg_cr_respond_interaction(st, st->tools[st->tool_count - 1u].step_index, true, "ok") :
		       false;
	case CSG_CR_EV_DENY_TOOL:
		return st->tool_count > 0u ?
		       csg_cr_respond_interaction(st, st->tools[st->tool_count - 1u].step_index, false, "denied") :
		       false;
	case CSG_CR_EV_SWITCH_MODEL:
		return csg_cr_switch_model(st, payload ? payload : "claude-sonnet-4-6");
	case CSG_CR_EV_SWITCH_PERM_MODE:
		return csg_cr_set_perm_preset(st, (csg_cr_perm_preset_t)((st->perm_preset + 1u) % 3u));
	case CSG_CR_EV_TRIGGER_SLASH:
		st->slash_popover_open = true;
		cr_record_dispatch(st, CSG_CR_CH_GET_SLASH_COMMANDS, payload ? payload : "/");
		return true;
	case CSG_CR_EV_EXEC_SLASH:
		return csg_cr_exec_slash_cmd(st, payload ? payload : "/status");
	case CSG_CR_EV_STOP_SUBAGENT_TREE:
		return csg_cr_force_stop_tree(st, payload ? payload : st->conversation_id);
	case CSG_CR_EV_SCROLL_BOTTOM:
		csg_cr_update_scroll(st, 0.0f);
		return true;
	case CSG_CR_EV_SWITCH_WORKSPACE:
		return csg_cr_switch_workspace(st, payload ? payload : "file:///home/dev/src/cantseegravity");
	case CSG_CR_EV_SWITCH_ENV:
		return csg_cr_switch_env(st, strcmp(st->env_mode, "env:local") == 0);
	case CSG_CR_EV_TOGGLE_AUX_PANEL:
		st->aux_panel_open = !st->aux_panel_open;
		cr_record_dispatch(st, CSG_CR_CH_ROUTE_SETTINGS, st->aux_panel_open ? "open" : "closed");
		return true;
	case CSG_CR_EV_NEW_CONVERSATION:
		return csg_cr_start_cascade(st, payload ? payload : "cascade-new", st->model_id);
	default:
		return false;
	}
}
