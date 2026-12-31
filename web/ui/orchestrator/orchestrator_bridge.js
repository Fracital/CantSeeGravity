/*
 * CantSeeGravity End-to-End Orchestrator & Chat Stream Bridge.
 * Zero npm, zero bundler, pure ES module.
 *
 * Wires @ui-composer (onSubmit) -> CSG1/ORCH transport -> AgentStateUpdate
 * reducer (Kda/Jda semantics from parity/reverse/bundles/main.js L1196-L1206)
 * -> @ui-chat (ChatSurfaceController conversation, diffs, files) and
 * subagent/approval controls.
 */

import {
  DEFAULT_POLICER_THRESHOLDS,
  DEFAULT_POLICER_LIMITS,
  evaluateWorker,
  runPolicerSweep
} from "./orchestrator_policer.js";

export { DEFAULT_POLICER_THRESHOLDS, DEFAULT_POLICER_LIMITS, evaluateWorker, runPolicerSweep };

export const CSG_ORCH_WIRE_MAGIC = 0x4f524348; /* "ORCH" */
export const CSG_ORCH_WIRE_VERSION = 1;

export const ORCH_MSG = Object.freeze({
  START_CASCADE: 0x01,
  START_CASCADE_ACK: 0x02,
  SEND_USER_MESSAGE: 0x03,
  AGENT_STATE_UPDATE: 0x04,
  USER_INTERACTION: 0x05,
  CANCEL_INVOCATION: 0x06,
  REVERT_STEP: 0x07
});

export const CASCADE_RUN_STATUS = Object.freeze({
  UNSPECIFIED: "CASCADE_RUN_STATUS_UNSPECIFIED",
  IDLE: "CASCADE_RUN_STATUS_IDLE",
  RUNNING: "CASCADE_RUN_STATUS_RUNNING",
  CANCELING: "CASCADE_RUN_STATUS_CANCELING",
  BUSY: "CASCADE_RUN_STATUS_BUSY"
});

export const CORTEX_STEP_STATUS = Object.freeze({
  UNSPECIFIED: "CORTEX_STEP_STATUS_UNSPECIFIED",
  PENDING: "CORTEX_STEP_STATUS_PENDING",
  RUNNING: "CORTEX_STEP_STATUS_RUNNING",
  DONE: "CORTEX_STEP_STATUS_DONE",
  INVALID: "CORTEX_STEP_STATUS_INVALID",
  CLEARED: "CORTEX_STEP_STATUS_CLEARED",
  CANCELED: "CORTEX_STEP_STATUS_CANCELED",
  ERROR: "CORTEX_STEP_STATUS_ERROR",
  GENERATING: "CORTEX_STEP_STATUS_GENERATING",
  WAITING: "CORTEX_STEP_STATUS_WAITING",
  QUEUED: "CORTEX_STEP_STATUS_QUEUED",
  INTERRUPTED: "CORTEX_STEP_STATUS_INTERRUPTED"
});

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/* --- CSG1 28-byte header CRC32 (matches src/net/csg_proto.h) --- */
export function csgCrc32(bytes, start = 0, len = bytes.length - start, seed = 0) {
  let c = (~seed) >>> 0;
  for (let i = start; i < start + len; i++) {
    c ^= bytes[i];
    for (let b = 0; b < 8; b++) {
      const mask = -(c & 1) >>> 0;
      c = ((c >>> 1) ^ (0xedb88320 & mask)) >>> 0;
    }
  }
  return (~c) >>> 0;
}

export function encodeCsg1Packet(payload, opts = {}) {
  const hdrSize = 28;
  const out = new Uint8Array(hdrSize + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x43534731, false); /* "CSG1" */
  out[4] = 1;
  out[5] = opts.type ?? 0x03; /* CSG_PKT_DATA */
  out[6] = opts.flags ?? 0x03; /* RELIABLE | ORDERED */
  out[7] = opts.channel ?? 2; /* CSG_CHAN_RELIABLE_ORDERED */
  view.setUint32(8, opts.sessionId ?? 1, false);
  view.setUint16(12, opts.seq ?? 1, false);
  view.setUint16(14, opts.ack ?? 0, false);
  view.setUint32(16, opts.ackBits ?? 0, false);
  view.setUint16(20, opts.window ?? 32, false);
  view.setUint16(22, payload.byteLength, false);
  out.set(payload, hdrSize);
  let crc = csgCrc32(out, 0, 24, 0);
  if (payload.byteLength > 0) crc = csgCrc32(out, hdrSize, payload.byteLength, crc);
  view.setUint32(24, crc, false);
  return out;
}

export function decodeCsg1Packet(bytes) {
  if (!bytes || bytes.byteLength < 28) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, false) !== 0x43534731) return null;
  if (bytes[4] !== 1) return null;
  const plen = view.getUint16(22, false);
  if (bytes.byteLength < 28 + plen) return null;
  const expectedCrc = view.getUint32(24, false);
  let actualCrc = csgCrc32(bytes, 0, 24, 0);
  if (plen > 0) actualCrc = csgCrc32(bytes, 28, plen, actualCrc);
  if (actualCrc !== expectedCrc) return null;
  return {
    type: bytes[5],
    flags: bytes[6],
    channel: bytes[7],
    sessionId: view.getUint32(8, false),
    seq: view.getUint16(12, false),
    payload: bytes.subarray(28, 28 + plen)
  };
}

/* --- ORCH wire frame encoder for client RPCs --- */
function writeStr(parts, s) {
  const b = textEncoder.encode(s || "");
  const hdr = new Uint8Array(2);
  new DataView(hdr.buffer).setUint16(0, b.byteLength, false);
  parts.push(hdr, b);
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

export function encodeSendUserMessageFrame({ cascadeId, modelId, text, turnId, providerId = 0, permPreset = 0 }) {
  const head = new Uint8Array(6);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, CSG_ORCH_WIRE_MAGIC, false);
  head[4] = CSG_ORCH_WIRE_VERSION;
  head[5] = ORCH_MSG.SEND_USER_MESSAGE;
  const tail = new Uint8Array(6);
  const tv = new DataView(tail.buffer);
  tv.setUint32(0, turnId >>> 0, false);
  tail[4] = providerId & 0xff;
  tail[5] = permPreset & 0xff;
  const parts = [head];
  writeStr(parts, cascadeId);
  writeStr(parts, modelId);
  writeStr(parts, text);
  parts.push(tail);
  return concatBytes(parts);
}

export function encodeInteractionFrame({ cascadeId, trajectoryId, stepIndex, approved, reason = "" }) {
  const head = new Uint8Array(6);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, CSG_ORCH_WIRE_MAGIC, false);
  head[4] = CSG_ORCH_WIRE_VERSION;
  head[5] = ORCH_MSG.USER_INTERACTION;
  const mid = new Uint8Array(5);
  const mv = new DataView(mid.buffer);
  mv.setUint32(0, stepIndex >>> 0, false);
  mid[4] = approved ? 1 : 0;
  const parts = [head];
  writeStr(parts, cascadeId);
  writeStr(parts, trajectoryId);
  parts.push(mid);
  writeStr(parts, reason);
  return concatBytes(parts);
}

export function encodeCancelFrame({ cascadeId, forceStopTree = true }) {
  const head = new Uint8Array(6);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, CSG_ORCH_WIRE_MAGIC, false);
  head[4] = CSG_ORCH_WIRE_VERSION;
  head[5] = ORCH_MSG.CANCEL_INVOCATION;
  const parts = [head];
  writeStr(parts, cascadeId);
  parts.push(new Uint8Array([forceStopTree ? 1 : 0]));
  return concatBytes(parts);
}

/*
 * OrchestratorChatBridge:
 * Projects live AgentStateUpdate events directly into the @ui-chat
 * ChatSurfaceController model (turns, diffs, files) and subagent/approval state.
 */
export class OrchestratorChatBridge {
  constructor(opts = {}) {
    this.conversationId = opts.conversationId || "cascade-live-001";
    this.modelId = opts.modelId || "gemini-2.5-pro";
    this.providerId = opts.providerId ?? 0;
    this.permPreset = opts.permPreset ?? 0;
    this.chatController = opts.chatController || null;
    this.onStateChange = opts.onStateChange || null;
    this.transportSend = opts.transportSend || null;
    this.seq = 0;
    this.turnCounter = 0;

    this.state = {
      pageKind: opts.pageKind || "home", /* "home" | "new_conversation" | "conversation" (main.js L1689, L4809) */
      showFolderBranchPrompt: opts.pageKind === "new_conversation",
      conversationId: this.conversationId,
      trajectoryId: "",
      status: CASCADE_RUN_STATUS.IDLE,
      phase: "idle",
      fullyIdle: true,
      account: "",
      accountRole: "primary",
      quotaPct: 100,
      pendingApproval: null,
      subagents: new Map(),
      selectedSubagentId: null,
      expandedSubagents: new Set(),
      mcpServer: { name: "holywisp-mcp", version: "", connected: false, tools: [] },
      turns: [],
      diffs: [],
      files: [],
      events: []
    };
    this._assistantTurnByTurnId = new Map();
  }

  /* Real page state transitions: folder/branch prompt ONLY on new_conversation with 0 turns */
  setPage(pageKind) {
    if (pageKind !== "home" && pageKind !== "new_conversation" && pageKind !== "conversation") {
      return;
    }
    this.state.pageKind = pageKind;
    this.state.showFolderBranchPrompt = this.shouldShowFolderBranchPrompt();
    this._syncChatSurface();
  }

  openHome() {
    this.setPage("home");
  }

  openNewConversation() {
    this.state.turns = [];
    this.state.diffs = [];
    this.state.files = [];
    this._assistantTurnByTurnId.clear();
    this.setPage("new_conversation");
  }

  shouldShowFolderBranchPrompt() {
    return this.state.pageKind === "new_conversation" && this.state.turns.length === 0;
  }

  /* Send a user prompt through the CSG1 wire transport */
  sendPrompt(text) {
    const clean = String(text || "").trim();
    if (!clean) return null;
    this.state.pageKind = "conversation";
    this.state.showFolderBranchPrompt = false;
    const turnId = ++this.turnCounter;
    const orchFrame = encodeSendUserMessageFrame({
      cascadeId: this.conversationId,
      modelId: this.modelId,
      text: clean,
      turnId,
      providerId: this.providerId,
      permPreset: this.permPreset
    });
    const pkt = encodeCsg1Packet(orchFrame, { seq: ++this.seq });
    if (typeof this.transportSend === "function") {
      this.transportSend(pkt, {
        rpc: "sendUserCascadeMessage",
        cascadeId: this.conversationId,
        turnId,
        text: clean
      });
    }
    return { turnId, packetBytes: pkt.byteLength };
  }

  respondApproval(approved, reason = "") {
    const p = this.state.pendingApproval;
    if (!p) return null;
    const orchFrame = encodeInteractionFrame({
      cascadeId: p.conversationId,
      trajectoryId: this.state.trajectoryId,
      stepIndex: p.stepIndex,
      approved: Boolean(approved),
      reason
    });
    const pkt = encodeCsg1Packet(orchFrame, { seq: ++this.seq });
    this.state.pendingApproval = null;
    if (typeof this.transportSend === "function") {
      this.transportSend(pkt, {
        rpc: "handleCascadeUserInteraction",
        cascadeId: p.conversationId,
        stepIndex: p.stepIndex,
        approved: Boolean(approved)
      });
    }
    this._syncChatSurface();
    return { packetBytes: pkt.byteLength };
  }

  cancel(forceStopTree = true) {
    const orchFrame = encodeCancelFrame({
      cascadeId: this.conversationId,
      forceStopTree
    });
    const pkt = encodeCsg1Packet(orchFrame, { seq: ++this.seq });
    if (typeof this.transportSend === "function") {
      this.transportSend(pkt, {
        rpc: forceStopTree ? "forceStopCascadeTree" : "cancelCascadeInvocation",
        cascadeId: this.conversationId
      });
    }
    return { packetBytes: pkt.byteLength };
  }

  /* Subagent view interactions (select, expand/collapse, stop individual subagent) */
  selectSubagent(cascadeId) {
    if (!this.state.subagents.has(cascadeId)) return false;
    this.state.selectedSubagentId = cascadeId;
    this._syncChatSurface();
    return true;
  }

  toggleSubagentExpanded(cascadeId) {
    if (!this.state.subagents.has(cascadeId)) return false;
    if (this.state.expandedSubagents.has(cascadeId)) {
      this.state.expandedSubagents.delete(cascadeId);
    } else {
      this.state.expandedSubagents.add(cascadeId);
    }
    this._syncChatSurface();
    return this.state.expandedSubagents.has(cascadeId);
  }

  stopSubagent(cascadeId) {
    if (!this.state.subagents.has(cascadeId)) return null;
    const orchFrame = encodeCancelFrame({ cascadeId, forceStopTree: true });
    const pkt = encodeCsg1Packet(orchFrame, { seq: ++this.seq });
    if (typeof this.transportSend === "function") {
      this.transportSend(pkt, { rpc: "forceStopCascadeTree", cascadeId });
    }
    const sub = this.state.subagents.get(cascadeId);
    if (sub) sub.status = CASCADE_RUN_STATUS.IDLE;
    this._syncChatSurface();
    return { cascadeId, packetBytes: pkt.byteLength };
  }

  /* Live holyWisp MCP tool catalog & invocation state */
  setMcpCatalog({ name = "holywisp-mcp", version = "2.0.0-c11", connected = true, tools = [] } = {}) {
    this.state.mcpServer = {
      name,
      version,
      connected: Boolean(connected),
      tools: Array.isArray(tools) ? tools.slice() : []
    };
    this._syncChatSurface();
  }

  callMcpTool(toolName, argsObj = {}) {
    const argsJson = typeof argsObj === "string" ? argsObj : JSON.stringify(argsObj || {});
    const turnId = ++this.turnCounter;
    const orchFrame = encodeSendUserMessageFrame({
      cascadeId: this.conversationId,
      modelId: this.modelId,
      text: `mcp:${toolName} ${argsJson}`,
      turnId,
      providerId: this.providerId,
      permPreset: this.permPreset
    });
    const pkt = encodeCsg1Packet(orchFrame, { seq: ++this.seq });
    if (typeof this.transportSend === "function") {
      this.transportSend(pkt, {
        rpc: "CallMcpAppTool",
        serverName: this.state.mcpServer.name,
        toolName,
        argumentsJson: argsJson,
        cascadeId: this.conversationId
      });
    }
    return { turnId, toolName, packetBytes: pkt.byteLength };
  }

  _ensureAssistantTurn(ev) {
    const key = ev.turnId || 1;
    let turn = this._assistantTurnByTurnId.get(key);
    if (!turn) {
      turn = {
        role: "assistant",
        model: ev.model || this.modelId,
        thinking: "",
        tool_calls: [],
        content: "",
        created_at: Date.now()
      };
      this._assistantTurnByTurnId.set(key, turn);
      this.state.turns.push(turn);
    }
    return turn;
  }

  /* Apply one AgentStateUpdate JSON object (from C headless stream or WebSocket) */
  applyUpdate(ev) {
    if (!ev || ev.event !== "agent_state_update") return;
    this.state.events.push(ev);

    const isChild = Boolean(ev.parentCascadeId && ev.conversationId !== this.state.conversationId);

    if (!isChild) {
      this.state.conversationId = ev.conversationId || this.state.conversationId;
      this.state.trajectoryId = ev.trajectoryId || this.state.trajectoryId;
      this.state.status = ev.status || this.state.status;
      this.state.phase = ev.phase || this.state.phase;
      this.state.fullyIdle = Boolean(ev.fullyIdle);
      if (ev.account) {
        this.state.account = ev.account;
        this.state.accountRole = ev.accountRole || "primary";
        this.state.quotaPct = ev.quotaPct ?? 100;
      }

      if (ev.stepType === "CORTEX_STEP_TYPE_USER_INPUT" && ev.text) {
        this.state.pageKind = "conversation";
        this.state.showFolderBranchPrompt = false;
        this.state.turns.push({
          role: "user",
          content: ev.text,
          created_at: Date.now()
        });
      } else if (ev.stepType === "CORTEX_STEP_TYPE_PLANNER_RESPONSE") {
        const turn = this._ensureAssistantTurn(ev);
        if (ev.thinking) {
          turn.thinking = turn.thinking ? `${turn.thinking}\n${ev.thinking}` : ev.thinking;
        }
        if (ev.text) {
          turn.content = ev.isDelta ? (turn.content + ev.text) : ev.text;
        }
      } else if (ev.stepType === "CORTEX_STEP_TYPE_ERROR_MESSAGE") {
        const turn = this._ensureAssistantTurn(ev);
        const msg = `Error (${ev.errorCode || 500}): ${ev.errorMessage || "Upstream error"}`;
        turn.content = turn.content ? `${turn.content}\n\n${msg}` : msg;
      } else if (ev.toolName) {
        const turn = this._ensureAssistantTurn(ev);
        const existing = turn.tool_calls.find((t) => t.stepIndex === ev.stepIndex);
        if (existing) {
          existing.status = ev.stepStatus;
          if (ev.toolResult) existing.result = ev.toolResult;
          if (ev.toolSummary) existing.summary = ev.toolSummary;
        } else {
          turn.tool_calls.push({
            stepIndex: ev.stepIndex,
            name: ev.toolName,
            summary: ev.toolSummary || ev.toolArgs || "",
            status: ev.stepStatus,
            result: ev.toolResult || ""
          });
        }
      }

      if (ev.trajectoryFileDiff && ev.trajectoryFileDiff.path) {
        const d = ev.trajectoryFileDiff;
        const idx = this.state.diffs.findIndex((x) => x.path === d.path);
        if (idx >= 0) this.state.diffs[idx] = d;
        else this.state.diffs.push(d);

        const fidx = this.state.files.findIndex((x) => x.path === d.path);
        const frow = { path: d.path, kind: "modified", additions: d.additions, deletions: d.deletions };
        if (fidx >= 0) this.state.files[fidx] = frow;
        else this.state.files.push(frow);
      }
    }

    if (ev.subagentId || isChild) {
      const sid = ev.subagentId || ev.conversationId;
      const nowMs = Number.isFinite(Number(ev.timestampMs)) ? Number(ev.timestampMs) : Date.now();
      const prev = this.state.subagents.get(sid) || {
        cascadeId: sid,
        conversationId: sid,
        name: ev.subagentName || sid,
        role: ev.subagentRole || "worker",
        parentCascadeId: ev.parentCascadeId || this.state.conversationId,
        status: ev.status,
        needsAttention: false,
        steps: 0,
        summary: "",
        startedAtMs: nowMs,
        lastProgressAtMs: nowMs,
        toolCallCount: 0,
        retryCount: 0,
        recentActions: [],
        finished: false,
        postedResult: false
      };
      prev.status = ev.status || prev.status;
      prev.needsAttention = Boolean(ev.needsAttention);
      prev.steps += 1;
      prev.lastProgressAtMs = nowMs;
      if (ev.toolName) {
        prev.toolCallCount += 1;
        prev.recentActions.push({
          tool: ev.toolName,
          target: ev.toolSummary || ev.toolArgs || "",
          ok: ev.stepStatus !== CORTEX_STEP_STATUS.ERROR,
          error: ev.errorMessage || ""
        });
        if (prev.recentActions.length > 16) prev.recentActions.shift();
      }
      if (ev.toolSummary || ev.toolResult || ev.text) {
        prev.summary = ev.toolResult || ev.toolSummary || ev.text;
      }
      if (ev.status === CASCADE_RUN_STATUS.IDLE && ev.fullyIdle) {
        prev.finished = true;
      }
      this.state.subagents.set(sid, prev);
    }

    if (ev.needsAttention && ev.stepStatus === CORTEX_STEP_STATUS.WAITING) {
      this.state.pendingApproval = {
        conversationId: ev.conversationId,
        stepIndex: ev.stepIndex,
        toolName: ev.toolName || "run_command",
        toolSummary: ev.toolSummary || "",
        toolArgs: ev.toolArgs || ""
      };
    } else if (
      this.state.pendingApproval &&
      this.state.pendingApproval.stepIndex === ev.stepIndex &&
      ev.stepStatus !== CORTEX_STEP_STATUS.WAITING
    ) {
      this.state.pendingApproval = null;
    }

    this._syncChatSurface();
  }

  runPolicerSweep(opts = {}) {
    const workers = [];
    for (const sub of this.state.subagents.values()) {
      const st = String(sub.status || "").toUpperCase();
      const normalizedState =
        st === CASCADE_RUN_STATUS.RUNNING || st === CASCADE_RUN_STATUS.BUSY
          ? "working"
          : st === CASCADE_RUN_STATUS.IDLE
            ? "idle"
            : "unknown";
      workers.push({
        conversationId: sub.conversationId || sub.cascadeId,
        name: sub.name || sub.cascadeId,
        role: sub.role || "worker",
        state: normalizedState,
        finished: Boolean(sub.finished),
        postedResult: Boolean(sub.postedResult),
        startedAtMs: sub.startedAtMs,
        lastProgressAtMs: sub.lastProgressAtMs,
        toolCallCount: sub.toolCallCount,
        retryCount: sub.retryCount,
        recentActions: sub.recentActions
      });
    }
    return runPolicerSweep(
      {
        nowMs: opts.nowMs ?? Date.now(),
        workers,
        thresholds: opts.thresholds,
        limits: opts.limits,
        workspaceRoot: opts.workspaceRoot,
        replacementCountsByTask: opts.replacementCountsByTask,
        protectedIds: opts.protectedIds
      },
      opts
    );
  }

  /* Consume NDJSON stream lines directly from csg_orchestrator_headless */
  ingestNdjson(ndjsonText) {
    let count = 0;
    for (const raw of String(ndjsonText || "").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || !line.startsWith("{")) continue;
      const ev = JSON.parse(line);
      this.applyUpdate(ev);
      count++;
    }
    return count;
  }

  toChatSurfaceData() {
    return {
      chats: [
        {
          id: this.state.conversationId,
          title: this.state.turns[0]?.content?.slice(0, 64) || "Live Orchestrator Session",
          status: this.state.status,
          turns: this.state.turns
        }
      ],
      diffs: this.state.diffs,
      files: this.state.files
    };
  }

  _syncChatSurface() {
    this.state.showFolderBranchPrompt = this.shouldShowFolderBranchPrompt();
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:orchestrator:page-state", {
        detail: {
          pageKind: this.state.pageKind,
          showFolderBranchPrompt: this.state.showFolderBranchPrompt,
          conversationId: this.state.conversationId
        }
      }));
    }
    if (this.chatController) {
      this.chatController.data = this.toChatSurfaceData();
      this.chatController.streaming = !this.state.fullyIdle;
      if (typeof this.chatController.render === "function") {
        this.chatController.render();
      }
    }
    if (typeof this.onStateChange === "function") {
      this.onStateChange(this.state);
    }
  }
}
