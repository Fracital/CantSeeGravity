/*
 * CantSeeGravity Chat Runtime Drop-In Helper (JS Twin for Surface 18).
 * Zero npm, zero bundler, pure ES module.
 *
 * Mirrored 1:1 with src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.{h,c}:
 *   - Surface ID: 18 (CHAT_RUNTIME)
 *   - Event IDs:  3000..3025 (reserved range 3000..3099)
 *   - Node IDs:   8100..8135 (36 nodes grounded in parity/dom/geometry.json)
 *   - Tokens:     16 resolved tokens from parity/css/custom_properties.json
 *   - Channels:   30 reference RPC / IPC / route targets
 *
 * Reference anchors:
 *   - parity/reverse/bundles/main.js @4950477 (C2b message bubble container)
 *   - parity/reverse/bundles/main.js @5990319, @5996746 (markdown/media wrapper -> C2b)
 *   - parity/reverse/bundles/main.js @8867686 (Lvd assistant markdown + Mpd footer)
 *   - parity/reverse/bundles/main.js @8871828 (Qvd error step renderer)
 *   - parity/reverse/bundles/main.js @8872217 (Rvd image/media step renderer)
 *   - parity/reverse/bundles/main.js @8949617-8949950 (turn step dispatcher: error/image/subagent/text)
 *   - parity/reverse/bundles/main.js @10776893 (sWb composer mount #antigravity.agentSidePanelInputBox)
 *   - parity/reverse/bundles/main.js @12009428 (focus/selection guard)
 *   - parity/reverse/bundles/main.js @10278820, @10281023, @10282828 (conversation row)
 *   - parity/reverse/bundles/main.js @10256330 (copy, fork, split submenus)
 *   - ~/.local/share/antigravity-patch/live.js:6204 (ROOT_ID = "agy-browser-tabstrip")
 */

import {
  OrchestratorChatBridge,
  encodeCsg1Packet,
  decodeCsg1Packet,
  encodeSendUserMessageFrame,
  encodeInteractionFrame,
  encodeCancelFrame
} from "../../orchestrator/orchestrator_bridge.js";

export const CSG_CR_SURFACE_ID = 18;
export const CSG_CR_EVENT_BASE = 3000;
export const CSG_CR_EVENT_MAX = 3099;
export const CSG_CR_VIEWPORT = Object.freeze({ w: 1829, h: 983 });
export const CSG_CR_AUTO_SCROLL_PX = 25;
export const CSG_CR_SCROLL_BTN_PX = 100;

const EV_CLICK = 1 << 1;
const EV_INPUT = 1 << 2;
const EV_SUBMIT = 1 << 3;
const EV_KEYDOWN = 1 << 4;

export const CSG_CR_EVENTS = Object.freeze([
  { eventId: 3000, domEvent: "click", actionName: "chat.sendUserCascadeMessage" },
  { eventId: 3001, domEvent: "click", actionName: "chat.cancelCascadeInvocation" },
  { eventId: 3002, domEvent: "click", actionName: "chat.handleCascadeUserInteraction.approve" },
  { eventId: 3003, domEvent: "click", actionName: "chat.handleCascadeUserInteraction.deny" },
  { eventId: 3004, domEvent: "click", actionName: "chat.getTurnDiff" },
  { eventId: 3005, domEvent: "click", actionName: "chat.getArtifactSnapshots" },
  { eventId: 3006, domEvent: "click", actionName: "chat.addAttachment" },
  { eventId: 3007, domEvent: "click", actionName: "chat.removeAttachment" },
  { eventId: 3008, domEvent: "click", actionName: "chat.setSelectedModel" },
  { eventId: 3009, domEvent: "click", actionName: "chat.setPermissionPreset" },
  { eventId: 3010, domEvent: "input", actionName: "chat.getSlashCommands" },
  { eventId: 3011, domEvent: "click", actionName: "chat.execSlashCommand" },
  { eventId: 3012, domEvent: "click", actionName: "chat.forceStopCascadeTree" },
  { eventId: 3013, domEvent: "click", actionName: "chat.selectSubagent" },
  { eventId: 3014, domEvent: "click", actionName: "chat.revertToCascadeStep" },
  { eventId: 3015, domEvent: "click", actionName: "chat.recordChatFeedback.up" },
  { eventId: 3016, domEvent: "click", actionName: "chat.recordChatFeedback.down" },
  { eventId: 3017, domEvent: "click", actionName: "chat.copyMessage" },
  { eventId: 3018, domEvent: "click", actionName: "chat.toggleThinking" },
  { eventId: 3019, domEvent: "click", actionName: "chat.scrollToBottom" },
  { eventId: 3020, domEvent: "click", actionName: "chat.switchWorkspace" },
  { eventId: 3021, domEvent: "click", actionName: "chat.switchEnvironment" },
  { eventId: 3022, domEvent: "click", actionName: "chat.toggleOverviewPanel" },
  { eventId: 3023, domEvent: "click", actionName: "chat.convertTrajectoryToMarkdown" },
  { eventId: 3024, domEvent: "input", actionName: "chat.inputChange" },
  { eventId: 3025, domEvent: "click", actionName: "chat.startCascade" }
]);

export const CSG_CR_TOKENS = Object.freeze({
  "--background": "#070708",
  "--foreground": "#FFFFFF",
  "--card": "#131317",
  "--border": "rgb(255 255 255 / 0.06)",
  "--muted": "rgb(255 255 255 / 0.042)",
  "--muted-foreground": "#87888F",
  "--primary": "#2F71E3",
  "--secondary": "rgb(255 255 255 / 0.075)",
  "--accent": "#244235",
  "--error": "#de5555",
  "--success": "#7aae66",
  "--warning": "#f3c949",
  "--max-conversation-width": "48rem",
  "--max-artifact-width": "56rem",
  "--composer-outer-radius": "21px",
  "--composer-inner-radius": "20px"
});

export const CSG_CR_NODES = Object.freeze([
  { id: 8100, parentId: 0, tag: "main", domId: "csg-chat-runtime-root", classes: "csg-chat-runtime flex flex-col relative h-full w-full", text: "", x: 257, y: 40, w: 1564, h: 935, eventId: 0, eventMask: 0 },
  { id: 8101, parentId: 8100, tag: "div", domId: "csg-chat-scroller", classes: "csg-chat-scroller overflow-y-auto overscroll-none flex-1", text: "", x: 257, y: 40, w: 1564, h: 793, eventId: 0, eventMask: 0 },
  { id: 8102, parentId: 8101, tag: "div", domId: "csg-chat-empty-greeting", classes: "csg-empty-greeting flex flex-col items-center justify-center", text: "Hey Tickle, what should we build today?", x: 835.1, y: 312.5, w: 407.9, h: 168, eventId: 0, eventMask: 0 },
  { id: 8103, parentId: 8102, tag: "svg", domId: "csg-greeting-mark", classes: "home-greeting-mark text-foreground transition-all", text: "", x: 983, y: 312.5, w: 112, h: 112, eventId: 0, eventMask: 0 },
  { id: 8104, parentId: 8101, tag: "div", domId: "csg-chat-messages", classes: "csg-message-list mx-auto w-full max-w-[48rem] flex flex-col gap-4", text: "", x: 655, y: 56, w: 768, h: 760, eventId: 0, eventMask: 0 },
  { id: 8105, parentId: 8104, tag: "article", domId: "csg-user-turn", classes: "csg-turn csg-turn-user rounded-xl px-4 py-3", text: "", x: 655, y: 56, w: 768, h: 52, eventId: 3017, eventMask: EV_CLICK },
  { id: 8106, parentId: 8104, tag: "article", domId: "csg-assistant-turn", classes: "csg-turn csg-turn-assistant flex flex-col gap-2", text: "", x: 655, y: 120, w: 768, h: 160, eventId: 0, eventMask: 0 },
  { id: 8107, parentId: 8106, tag: "details", domId: "csg-thinking-block", classes: "csg-thinking-disclosure text-muted-foreground text-xs", text: "Thought process", x: 655, y: 120, w: 768, h: 28, eventId: 3018, eventMask: EV_CLICK },
  { id: 8108, parentId: 8106, tag: "div", domId: "csg-phase-status", classes: "csg-phase-status inline-flex items-center gap-2 text-xs", text: "phase:idle", x: 655, y: 152, w: 240, h: 20, eventId: 0, eventMask: 0 },
  { id: 8109, parentId: 8106, tag: "section", domId: "csg-tool-card", classes: "csg-tool-card rounded-lg border border-border p-3", text: "Tool Call", x: 655, y: 178, w: 768, h: 84, eventId: 0, eventMask: 0 },
  { id: 8110, parentId: 8109, tag: "div", domId: "csg-approval-bar", classes: "csg-approval-bar flex items-center justify-between gap-2 pt-2", text: "Permission required", x: 667, y: 224, w: 744, h: 32, eventId: 0, eventMask: 0 },
  { id: 8111, parentId: 8110, tag: "button", domId: "csg-btn-approve", classes: "agy-button csg-btn-approve px-3 py-1 rounded", text: "Approve", x: 1240, y: 226, w: 80, h: 28, eventId: 3002, eventMask: EV_CLICK },
  { id: 8112, parentId: 8110, tag: "button", domId: "csg-btn-deny", classes: "agy-button csg-btn-deny px-3 py-1 rounded", text: "Deny", x: 1328, y: 226, w: 72, h: 28, eventId: 3003, eventMask: EV_CLICK },
  { id: 8113, parentId: 8106, tag: "section", domId: "csg-diff-panel", classes: "csg-diff-panel rounded-lg border border-border", text: "Turn Diff", x: 655, y: 270, w: 768, h: 120, eventId: 3004, eventMask: EV_CLICK },
  { id: 8114, parentId: 8106, tag: "section", domId: "csg-artifact-card", classes: "csg-artifact-card rounded-lg border border-border", text: "Artifact", x: 655, y: 398, w: 896, h: 64, eventId: 3005, eventMask: EV_CLICK },
  { id: 8115, parentId: 8106, tag: "section", domId: "csg-subagent-tree", classes: "csg-subagent-tree rounded-lg border border-border", text: "Subagents", x: 655, y: 470, w: 768, h: 88, eventId: 3013, eventMask: EV_CLICK },
  { id: 8116, parentId: 8115, tag: "button", domId: "csg-subagent-stop", classes: "agy-button csg-btn-stop-tree px-2 py-1 rounded text-xs", text: "Stop Tree", x: 1330, y: 478, w: 80, h: 24, eventId: 3012, eventMask: EV_CLICK },
  { id: 8117, parentId: 8101, tag: "button", domId: "csg-scroll-bottom", classes: "agy-button csg-scroll-bottom rounded-full shadow", text: "Scroll to bottom", x: 1020, y: 792, w: 36, h: 36, eventId: 3019, eventMask: EV_CLICK },
  { id: 8118, parentId: 8106, tag: "div", domId: "csg-turn-actions", classes: "csg-turn-actions flex items-center gap-1", text: "Copy Revert Export", x: 655, y: 566, w: 240, h: 24, eventId: 3014, eventMask: EV_CLICK },
  { id: 8119, parentId: 8100, tag: "div", domId: "csg-composer-dock", classes: "csg-composer-dock w-full shrink-0", text: "", x: 257, y: 833, w: 1564, h: 142, eventId: 0, eventMask: 0 },
  { id: 8120, parentId: 8119, tag: "div", domId: "antigravity.agentSidePanelInputBox", classes: "surface-composer relative mx-auto w-full max-w-[48rem]", text: "", x: 655, y: 833, w: 768, h: 118, eventId: 0, eventMask: 0 },
  { id: 8121, parentId: 8120, tag: "div", domId: "csg-composer-header-bar", classes: "csg-composer-header flex items-center justify-between px-2", text: "", x: 656, y: 834, w: 766, h: 36, eventId: 0, eventMask: 0 },
  { id: 8122, parentId: 8121, tag: "button", domId: "csg-workspace-btn", classes: "agy-button csg-workspace-picker inline-flex items-center", text: "cantseegravity", x: 660, y: 838, w: 143.7, h: 28, eventId: 3020, eventMask: EV_CLICK },
  { id: 8123, parentId: 8121, tag: "button", domId: "csg-env-btn", classes: "agy-button csg-env-picker inline-flex items-center", text: "Local Checkout", x: 805.7, y: 838, w: 138.5, h: 28, eventId: 3021, eventMask: EV_CLICK },
  { id: 8124, parentId: 8120, tag: "div", domId: "csg-composer-card", classes: "surface-composer-card flex flex-col", text: "", x: 656, y: 870, w: 766, h: 80, eventId: 0, eventMask: 0 },
  { id: 8125, parentId: 8124, tag: "div", domId: "chat-composer-attachments", classes: "flex flex-wrap items-center gap-1 border-b border-border p-1", text: "", x: 660, y: 870, w: 758, h: 24, eventId: 3007, eventMask: EV_CLICK },
  { id: 8126, parentId: 8124, tag: "textarea", domId: "csg-composer-input", classes: "csg-composer-combobox w-full resize-none bg-transparent", text: "Ask anything, @ to mention, / for actions", x: 660, y: 874, w: 758, h: 40, eventId: 3024, eventMask: EV_INPUT | EV_KEYDOWN | EV_SUBMIT },
  { id: 8127, parentId: 8124, tag: "div", domId: "csg-slash-popover", classes: "csg-slash-popover rounded-lg border border-border shadow-lg", text: "/commands", x: 660, y: 670, w: 360, h: 196, eventId: 3011, eventMask: EV_CLICK },
  { id: 8128, parentId: 8124, tag: "div", domId: "csg-composer-footer", classes: "agy-composer-footer flex items-center justify-between px-1", text: "", x: 660, y: 914, w: 758, h: 32, eventId: 0, eventMask: 0 },
  { id: 8129, parentId: 8128, tag: "button", domId: "csg-add-context-btn", classes: "agy-button agy-button-icon inline-flex items-center justify-center", text: "+", x: 662, y: 916, w: 28, h: 28, eventId: 3006, eventMask: EV_CLICK },
  { id: 8130, parentId: 8128, tag: "button", domId: "csg-model-picker-btn", classes: "agy-button csg-model-chip inline-flex items-center gap-1.5", text: "Orchestrator Gemini Neon Medium", x: 690, y: 916, w: 227.7, h: 28, eventId: 3008, eventMask: EV_CLICK },
  { id: 8131, parentId: 8128, tag: "button", domId: "csg-mode-picker-btn", classes: "agy-button csg-mode-chip inline-flex items-center gap-1", text: "Turbo", x: 1307.3, y: 916, w: 78.7, h: 28, eventId: 3009, eventMask: EV_CLICK },
  { id: 8132, parentId: 8128, tag: "button", domId: "csg-send-btn", classes: "agy-button csg-send-btn inline-flex items-center justify-center", text: "Send", x: 1388, y: 916, w: 28, h: 28, eventId: 3000, eventMask: EV_CLICK },
  { id: 8133, parentId: 8128, tag: "button", domId: "csg-cancel-btn", classes: "agy-button csg-cancel-btn inline-flex items-center justify-center", text: "Stop", x: 1388, y: 916, w: 28, h: 28, eventId: 3001, eventMask: EV_CLICK },
  { id: 8134, parentId: 8100, tag: "aside", domId: "csg-overview-panel", classes: "overview-panel flex flex-col border-l border-border", text: "Overview", x: 1829, y: 0, w: 628.8, h: 983, eventId: 0, eventMask: 0 },
  { id: 8135, parentId: 8100, tag: "button", domId: "csg-aux-toggle-btn", classes: "agy-button agy-button-icon inline-flex items-center justify-center", text: "Toggle Overview", x: 1793, y: 6, w: 28, h: 28, eventId: 3022, eventMask: EV_CLICK }
]);

export const CSG_CR_CHANNELS = Object.freeze([
  { id: 0, featureId: "CR-01", route: "/exa.language_server_pb.LanguageServerService/StartCascade", anchor: "parity/reverse/bundles/main.js:7356 @4484168" },
  { id: 1, featureId: "CR-02", route: "/exa.language_server_pb.LanguageServerService/SendUserCascadeMessage", anchor: "parity/reverse/bundles/main.js:7353 @4482649" },
  { id: 2, featureId: "CR-03", route: "/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates", anchor: "parity/reverse/bundles/main.js:7404 @4508532" },
  { id: 3, featureId: "CR-04", route: "/exa.language_server_pb.LanguageServerService/HandleCascadeUserInteraction", anchor: "parity/reverse/bundles/main.js:7355 @4483387" },
  { id: 4, featureId: "CR-05", route: "/exa.language_server_pb.LanguageServerService/CancelCascadeInvocation", anchor: "parity/reverse/bundles/main.js:7353 @4482381" },
  { id: 5, featureId: "CR-06", route: "/exa.language_server_pb.LanguageServerService/ForceStopCascadeTree", anchor: "parity/reverse/bundles/main.js:7353 @4482435" },
  { id: 6, featureId: "CR-07", route: "/exa.language_server_pb.LanguageServerService/RevertToCascadeStep", anchor: "parity/reverse/bundles/main.js:7354 @4482945" },
  { id: 7, featureId: "CR-08", route: "/exa.language_server_pb.LanguageServerService/GetRevertPreview", anchor: "parity/reverse/bundles/main.js:7360 @4486246" },
  { id: 8, featureId: "CR-09", route: "/exa.language_server_pb.LanguageServerService/GetTurnDiff", anchor: "parity/reverse/bundles/main.js:7367 @4489926" },
  { id: 9, featureId: "CR-10", route: "/exa.language_server_pb.LanguageServerService/GetTrajectoryFileDiffs", anchor: "parity/reverse/bundles/main.js:7368 @4490047" },
  { id: 10, featureId: "CR-11", route: "/exa.language_server_pb.LanguageServerService/ListAgentArtifacts", anchor: "parity/reverse/language_server/rpc_paths.json + main.js:1172 @1376527" },
  { id: 11, featureId: "CR-12", route: "/exa.language_server_pb.LanguageServerService/GetArtifactSnapshots", anchor: "parity/reverse/language_server/rpc_paths.json + main.js:17484 @8836056" },
  { id: 12, featureId: "CR-13", route: "/exa.language_server_pb.LanguageServerService/GetAvailableModels", anchor: "parity/reverse/bundles/main.js:18056 @9139521" },
  { id: 13, featureId: "CR-14", route: "/exa.language_server_pb.LanguageServerService/GetCascadeModelConfigData", anchor: "parity/reverse/bundles/main.js:2484 @2450476" },
  { id: 14, featureId: "CR-15", route: "/exa.language_server_pb.LanguageServerService/GetSlashCommands", anchor: "parity/reverse/bundles/main.js:7363 @4487635" },
  { id: 15, featureId: "CR-16", route: "/exa.language_server_pb.LanguageServerService/GetAllWorkflows", anchor: "parity/reverse/bundles/main.js:5260 @3536192" },
  { id: 16, featureId: "CR-17", route: "/exa.api_server_pb.ApiServerService/RecordChatFeedback", anchor: "parity/reverse/language_server/rpc_paths.json" },
  { id: 17, featureId: "CR-18", route: "/exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown", anchor: "parity/reverse/language_server/rpc_paths.json" },
  { id: 18, featureId: "CR-19", route: "/exa.language_server_pb.LanguageServerService/UpdateConversationAnnotations", anchor: "parity/reverse/bundles/main.js:7371" },
  { id: 19, featureId: "CR-20", route: "/exa.language_server_pb.LanguageServerService/GetPermissionSettings", anchor: "parity/reverse/bundles/main.js:7373 + diffs/10_execution_mode_menu.json" },
  { id: 20, featureId: "CR-21", route: "/exa.language_server_pb.LanguageServerService/GetWorkspaceInfos", anchor: "parity/reverse/language_server/rpc_paths.json + diffs/11_workspace_picker.json" },
  { id: 21, featureId: "CR-22", route: "/exa.language_server_pb.LanguageServerService/AddTrackedWorkspace", anchor: "parity/reverse/language_server/rpc_paths.json" },
  { id: 22, featureId: "CR-23", route: "/exa.language_server_pb.LanguageServerService/CallMcpAppTool", anchor: "parity/reverse/bundles/main.js:7367" },
  { id: 23, featureId: "CR-24", route: "env:local", anchor: "parity/reverse/js_analysis/ipc_channels.json" },
  { id: 24, featureId: "CR-25", route: "env:cloud", anchor: "parity/reverse/js_analysis/ipc_channels.json" },
  { id: 25, featureId: "CR-26", route: "phase:loading", anchor: "parity/reverse/js_analysis/ipc_channels.json" },
  { id: 26, featureId: "CR-27", route: "phase:thinking", anchor: "parity/reverse/js_analysis/ipc_channels.json" },
  { id: 27, featureId: "CR-28", route: "phase:working", anchor: "parity/reverse/js_analysis/ipc_channels.json" },
  { id: 28, featureId: "CR-29", route: "/files", anchor: "parity/reverse/js_analysis/routes.json" },
  { id: 29, featureId: "CR-30", route: "/settings", anchor: "parity/reverse/js_analysis/routes.json" }
]);

/* Exact kCa sort bucket order from parity/reverse/bundles/main.js:2528 @2470269 */
export function subagentSortBucket(sa) {
  if (!sa) return 2;
  if (sa.killed) return 3;
  if (sa.needsAttention) return 0;
  if (sa.status === "CASCADE_RUN_STATUS_RUNNING" || sa.status === "CASCADE_RUN_STATUS_BUSY") return 1;
  return 2;
}

/*
 * Chat turn step dispatcher matching parity/reverse/bundles/main.js @8949617-8949950:
 *   qa.kind === "error"    -> Qvd (@8871828)
 *   qa.kind === "image"    -> Rvd (@8872217)
 *   qa.kind === "subagent" -> N0  (@19233)
 *   default text/markdown  -> Lvd (@8867686 + Mpd footer)
 */
export function dispatchStepRenderer(step) {
  if (!step) return { renderer: "Lvd", kind: "text", bubble: "C2b" };
  if (step.kind === "error" || step.stepType === "CORTEX_STEP_TYPE_ERROR_MESSAGE") {
    return { renderer: "Qvd", kind: "error", bubble: "C2b", error: step.errorMessage || "" };
  }
  if (step.kind === "image" || step.mime?.startsWith("image/")) {
    return { renderer: "Rvd", kind: "image", bubble: "C2b", media: step.media || step.path || "" };
  }
  if (step.kind === "subagent" || step.stepType === "CORTEX_STEP_TYPE_INVOKE_SUBAGENT" || step.subagentId) {
    return { renderer: "N0", kind: "subagent", bubble: "C2b", subagentId: step.subagentId || "" };
  }
  return { renderer: "Lvd", kind: "text", bubble: "C2b", footer: "Mpd", text: step.text || "" };
}

export class ChatRuntimeController {
  constructor(opts = {}) {
    this.endpoint = opts.endpoint || "";
    this.fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    this.conversationId = opts.conversationId || "cascade-live-001";
    this.workspaceUri = opts.workspaceUri || "file:///home/dev/src/cantseegravity";
    this.modelId = opts.modelId || "gemini-2.5-pro";
    this.permPreset = opts.permPreset ?? 2; /* Turbo */
    this.envMode = opts.envMode || "env:local";
    this.chatController = opts.chatController || null;
    this.onDispatch = opts.onDispatch || null;
    this.onRender = opts.onRender || null;

    this.attachments = [];
    this.artifacts = [];
    this.slashCommands = [];
    this.availableModels = [];
    this.dispatchLog = [];
    this.renderedSteps = [];
    this.stickyAutoScroll = true;
    this.showScrollBottom = false;
    this.auxPanelOpen = false;
    this.seq = 0;

    this.bridge = opts.orchestratorBridge || new OrchestratorChatBridge({
      conversationId: this.conversationId,
      modelId: this.modelId,
      permPreset: this.permPreset,
      chatController: this.chatController,
      transportSend: opts.transportSend || ((pkt, meta) => {
        const dec = decodeCsg1Packet(pkt);
        if (!dec) throw new Error("CSG1 CRC32 verification failed on outbound packet");
        this._recordDispatch(meta?.kind === "cancel" ? 4 : meta?.kind === "interaction" ? 3 : 1, {
          transport: "CSG1",
          bytes: pkt.byteLength,
          seq: dec.seq
        });
      })
    });
  }

  _recordDispatch(channelId, detail) {
    const ch = CSG_CR_CHANNELS[channelId];
    const entry = {
      seq: ++this.seq,
      channelId,
      featureId: ch ? ch.featureId : "CR-00",
      route: ch ? ch.route : "",
      detail
    };
    this.dispatchLog.push(entry);
    if (this.onDispatch) this.onDispatch(entry);
    return entry;
  }

  async _rpc(channelId, body) {
    const ch = CSG_CR_CHANNELS[channelId];
    if (!ch) throw new Error(`Unknown channel ${channelId}`);
    this._recordDispatch(channelId, body);
    if (!this.endpoint || !this.fetchImpl || !ch.route.startsWith("/")) {
      return { ok: true, route: ch.route, local: true };
    }
    const resp = await this.fetchImpl(`${this.endpoint}${ch.route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {})
    });
    if (!resp.ok) {
      throw new Error(`RPC ${ch.route} failed with HTTP ${resp.status}`);
    }
    const ct = resp.headers.get("content-type") || "";
    if (ct.includes("application/x-ndjson")) {
      return resp.text();
    }
    return resp.json();
  }

  async startCascade(cascadeId = this.conversationId, modelId = this.modelId) {
    this.conversationId = cascadeId;
    this.modelId = modelId;
    const res = await this._rpc(0, {
      cascadeId,
      workspaceUri: this.workspaceUri,
      modelId,
      permPreset: this.permPreset
    });
    return res;
  }

  addAttachment(att) {
    if (!att || !att.name) return false;
    const item = {
      name: String(att.name),
      path: String(att.path || att.name),
      mime: String(att.mime || "application/octet-stream"),
      sizeBytes: Number(att.sizeBytes || 0),
      isFolder: Boolean(att.isFolder)
    };
    this.attachments.push(item);
    this._recordDispatch(28, { action: "attach", path: item.path, isFolder: item.isFolder });
    return true;
  }

  removeAttachment(index) {
    if (index < 0 || index >= this.attachments.length) return false;
    this.attachments.splice(index, 1);
    return true;
  }

  async sendMessage(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("/")) {
      return this.executeSlashCommand(trimmed);
    }

    const media = this.attachments.slice();
    const packet = encodeCsg1Packet(
      encodeSendUserMessageFrame({
        cascadeId: this.conversationId,
        modelId: this.modelId,
        text: trimmed,
        turnId: this.bridge.turnCounter + 1,
        permPreset: this.permPreset
      }),
      { sessionId: 1, seq: ++this.seq }
    );
    if (!decodeCsg1Packet(packet)) {
      throw new Error("CSG1 packet verification failed");
    }

    this._recordDispatch(25, { phase: "phase:loading" });
    const sendRes = await this._rpc(1, {
      cascadeId: this.conversationId,
      modelId: this.modelId,
      items: [{ chunk: { case: "text", value: trimmed } }],
      media,
      cascadeConfig: { modelId: this.modelId, permPreset: this.permPreset }
    });
    this.attachments = [];

    const streamNdjson = await this._rpc(2, {
      conversationId: this.conversationId,
      subscriberId: `sub-${this.seq}`
    });

    let ingested = 0;
    if (typeof streamNdjson === "string" && streamNdjson.trim().length > 0) {
      ingested = this.ingestStreamNdjson(streamNdjson);
    }

    return { sendRes, ingested, packetBytes: packet.byteLength };
  }

  ingestStreamNdjson(ndjsonText) {
    const count = this.bridge.ingestNdjson(ndjsonText);
    this._recordDispatch(26, { phase: "phase:thinking" });
    this._recordDispatch(27, { phase: "phase:working" });
    const data = this.bridge.toChatSurfaceData();
    const turns = data.chats[0]?.turns || [];
    this.renderedSteps = [];
    for (const t of turns) {
      if (t.role === "assistant") {
        this.renderedSteps.push(dispatchStepRenderer({ kind: "text", text: t.content }));
        for (const tc of t.tool_calls || []) {
          if (tc.name === "invoke_subagent") {
            this.renderedSteps.push(dispatchStepRenderer({ kind: "subagent", subagentId: tc.id }));
          }
        }
        if (t.error) {
          this.renderedSteps.push(dispatchStepRenderer({ kind: "error", errorMessage: t.error }));
        }
      }
    }
    if (this.onRender) this.onRender(data, this.renderedSteps);
    return count;
  }

  async respondInteraction(stepIndex, approved, reason = "") {
    const frame = encodeInteractionFrame({
      cascadeId: this.conversationId,
      trajectoryId: this.bridge.state.trajectoryId || `traj-${this.conversationId}`,
      stepIndex,
      approved,
      reason
    });
    const pkt = encodeCsg1Packet(frame, { sessionId: 1, seq: ++this.seq });
    if (!decodeCsg1Packet(pkt)) throw new Error("CSG1 interaction CRC32 failed");
    return this._rpc(3, {
      cascadeId: this.conversationId,
      interaction: { stepIndex, approved: Boolean(approved), reason }
    });
  }

  async callMcpTool(toolName, args = {}) {
    return this._rpc(22, { cascadeId: this.conversationId, toolName, args });
  }

  async fetchTurnDiff(stepIndex = 0) {
    const turnDiff = await this._rpc(8, {
      conversationId: this.conversationId,
      stepIndex,
      statsOnly: false
    });
    const trajDiffs = await this._rpc(9, {
      conversationId: this.conversationId
    });
    return { turnDiff, trajDiffs };
  }

  async fetchArtifacts() {
    const list = await this._rpc(10, { conversationId: this.conversationId });
    const snaps = await this._rpc(11, { conversationId: this.conversationId });
    if (Array.isArray(list?.artifacts)) {
      this.artifacts = list.artifacts;
    }
    return { list, snaps };
  }

  async switchModel(modelId) {
    const avail = await this._rpc(12, { workspaceUri: this.workspaceUri });
    const cfg = await this._rpc(13, { modelId });
    if (Array.isArray(avail?.models)) {
      this.availableModels = avail.models;
    }
    this.modelId = modelId;
    this.bridge.modelId = modelId;
    return { modelId, avail, cfg };
  }

  async setPermissionPreset(preset) {
    this.permPreset = preset;
    this.bridge.permPreset = preset;
    return this._rpc(19, { workspaceUri: this.workspaceUri, preset });
  }

  async loadSlashCommands() {
    const cmds = await this._rpc(14, {
      cascadeId: this.conversationId,
      workspaceUri: this.workspaceUri
    });
    const workflows = await this._rpc(15, { workspaceUri: this.workspaceUri });
    this.slashCommands = [
      ...(cmds?.commands || []),
      ...(workflows?.workflows || [])
    ];
    return this.slashCommands;
  }

  async executeSlashCommand(inputText) {
    if (this.slashCommands.length === 0) {
      await this.loadSlashCommands();
    } else {
      await this._rpc(14, { cascadeId: this.conversationId, query: inputText });
      await this._rpc(15, { workspaceUri: this.workspaceUri, query: inputText });
    }
    const name = inputText.slice(1).split(/\s+/)[0];
    const match = this.slashCommands.find((c) => c.name === name);
    return { executed: true, command: name, matched: Boolean(match), item: match || null };
  }

  async forceStopSubagentTree(cascadeId = this.conversationId) {
    const frame = encodeCancelFrame({ cascadeId, forceStopTree: true });
    const pkt = encodeCsg1Packet(frame, { sessionId: 1, seq: ++this.seq });
    if (!decodeCsg1Packet(pkt)) throw new Error("CSG1 cancel CRC32 failed");
    return this._rpc(5, { conversationId: cascadeId, cascadeId });
  }

  async cancelTurn() {
    const frame = encodeCancelFrame({ cascadeId: this.conversationId, forceStopTree: false });
    const pkt = encodeCsg1Packet(frame, { sessionId: 1, seq: ++this.seq });
    if (!decodeCsg1Packet(pkt)) throw new Error("CSG1 cancel CRC32 failed");
    return this._rpc(4, { cascadeId: this.conversationId, killBackgroundTasks: true });
  }

  async revertStep(stepIndex) {
    const preview = await this._rpc(7, { cascadeId: this.conversationId, stepIndex });
    const reverted = await this._rpc(6, { cascadeId: this.conversationId, stepIndex, conversationOnly: false });
    return { preview, reverted };
  }

  async recordFeedback(turnId, vote) {
    return this._rpc(16, { conversationId: this.conversationId, turnId, vote });
  }

  async exportMarkdown() {
    const md = await this._rpc(17, { conversationId: this.conversationId });
    const ann = await this._rpc(18, { conversationId: this.conversationId, exported: true });
    return { md, ann };
  }

  async switchWorkspace(workspaceUri) {
    this.workspaceUri = workspaceUri;
    const infos = await this._rpc(20, { workspaceUri });
    const tracked = await this._rpc(21, { workspaceUri });
    return { infos, tracked };
  }

  switchEnvironment(isCloud) {
    this.envMode = isCloud ? "env:cloud" : "env:local";
    this._recordDispatch(isCloud ? 24 : 23, { env: this.envMode });
    return this.envMode;
  }

  toggleOverviewPanel() {
    this.auxPanelOpen = !this.auxPanelOpen;
    this._recordDispatch(29, { panel: "overview", open: this.auxPanelOpen });
    return this.auxPanelOpen;
  }

  updateScroll(distanceFromBottomPx) {
    const d = Math.max(0, Number(distanceFromBottomPx || 0));
    this.stickyAutoScroll = d <= CSG_CR_AUTO_SCROLL_PX;
    this.showScrollBottom = d > CSG_CR_SCROLL_BTN_PX;
    return { stickyAutoScroll: this.stickyAutoScroll, showScrollBottom: this.showScrollBottom };
  }

  getSortedSubagents() {
    return Array.from(this.bridge.state.subagents.values()).sort(
      (a, b) => subagentSortBucket(a) - subagentSortBucket(b)
    );
  }
}

/* Drop-in helper to wire existing IDE chat/composer/orchestrator without editing their files */
export function attachChatRuntime(opts = {}) {
  const controller = new ChatRuntimeController(opts);
  if (opts.composerController && typeof opts.composerController === "object") {
    opts.composerController.onSubmit = (text) => controller.sendMessage(text);
  }
  return controller;
}
