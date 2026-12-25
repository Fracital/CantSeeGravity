/*
 * Headless end-to-end verification of web/ui/orchestrator/orchestrator_bridge.js
 * driven by the real C11 CSG1 headless binary (/tmp/csg_orchestrator_headless).
 * Zero browser required, zero npm required.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  OrchestratorChatBridge,
  encodeCsg1Packet,
  decodeCsg1Packet,
  encodeSendUserMessageFrame,
  CSG_ORCH_WIRE_MAGIC
} from "./orchestrator_bridge.js";

/* 1. Verify JS CSG1 + ORCH binary packet encoding & CRC32 round-trip */
const orchBytes = encodeSendUserMessageFrame({
  cascadeId: "cascade-js-01",
  modelId: "gemini-2.5-pro",
  text: "Run tests",
  turnId: 1
});
assert.equal(new DataView(orchBytes.buffer).getUint32(0, false), CSG_ORCH_WIRE_MAGIC);
const pkt = encodeCsg1Packet(orchBytes, { sessionId: 7, seq: 1 });
const dec = decodeCsg1Packet(pkt);
assert.ok(dec, "CSG1 packet CRC32 decode must succeed");
assert.equal(dec.sessionId, 7);
assert.equal(dec.payload.byteLength, orchBytes.byteLength);

/* Corrupt 1 byte -> CRC32 must reject */
const corrupted = pkt.slice();
corrupted[corrupted.length - 1] ^= 0xff;
assert.equal(decodeCsg1Packet(corrupted), null, "Corrupted CSG1 packet must fail CRC32");

/* 2. Run the real C11 headless binary over CSG1 transport and pipe NDJSON into OrchestratorChatBridge */
const bin = process.argv[2] || "/tmp/csg_orchestrator_headless";
const ndjson = execFileSync(bin, ["--udp"], { encoding: "utf8" });

const sentPackets = [];
const mockChatController = {
  data: null,
  streaming: false,
  renderCalls: 0,
  render() { this.renderCalls++; }
};

const bridge = new OrchestratorChatBridge({
  conversationId: "cascade-headless-001",
  chatController: mockChatController,
  transportSend(packet, meta) {
    sentPackets.push({ bytes: packet.byteLength, meta });
  }
});

/* Verify 3-page folder/branch prompt visibility: home=false -> new_conversation=true -> conversation=false */
assert.equal(bridge.state.pageKind, "home");
assert.equal(bridge.shouldShowFolderBranchPrompt(), false, "folder/branch prompt must NOT show on home page");
assert.equal(bridge.state.showFolderBranchPrompt, false);

bridge.openNewConversation();
assert.equal(bridge.state.pageKind, "new_conversation");
assert.equal(bridge.shouldShowFolderBranchPrompt(), true, "folder/branch prompt MUST show on new_conversation page");
assert.equal(bridge.state.showFolderBranchPrompt, true);

/* Verify outbound sendPrompt produces a valid CSG1 packet and hides folder/branch prompt */
const sendRes = bridge.sendPrompt("Hello from headless JS");
assert.ok(sendRes.packetBytes > 28);
assert.equal(sentPackets.length, 1);
assert.equal(bridge.state.pageKind, "conversation");
assert.equal(bridge.shouldShowFolderBranchPrompt(), false, "folder/branch prompt must NOT show inside conversation");
assert.equal(bridge.state.showFolderBranchPrompt, false);

/* Re-open home -> must stay hidden */
bridge.openHome();
assert.equal(bridge.shouldShowFolderBranchPrompt(), false, "folder/branch prompt must NOT leak back onto home");

/* Ingest real C11 stream from UDP CSG1 transport -> transitions to conversation & stays hidden */
const ingested = bridge.ingestNdjson(ndjson);
assert.equal(bridge.state.pageKind, "conversation");
assert.equal(bridge.shouldShowFolderBranchPrompt(), false);
assert.ok(ingested >= 20, `expected >= 20 streamed updates, got ${ingested}`);

const chatData = bridge.toChatSurfaceData();
assert.equal(chatData.chats.length, 1);
assert.ok(chatData.chats[0].turns.length >= 4, "must project user + assistant turns");
assert.equal(chatData.diffs.length, 1, "must project trajectoryFileDiff");
assert.equal(chatData.diffs[0].path, "src/orchestrator/csg_orchestrator.c");
assert.equal(chatData.files.length, 1, "must project conversation files");
assert.ok(bridge.state.subagents.size >= 2, "must project spawned subagents");
assert.equal(bridge.state.account, "rot1@cantseegravity.dev", "must reflect @infra rotation account");
assert.equal(bridge.state.fullyIdle, true, "must settle to fullyIdle=true");
assert.ok(mockChatController.renderCalls >= 20, "must drive ChatSurfaceController.render()");

/* Verify assistant turn contains streamed tool call + thinking + markdown */
const assistantTurn = chatData.chats[0].turns.find((t) => t.role === "assistant" && t.tool_calls.length > 0);
assert.ok(assistantTurn, "must have assistant turn with tool_calls");
assert.equal(assistantTurn.tool_calls[0].name, "run_command");
assert.ok(assistantTurn.content.includes("Orchestrator wired over **CSG1** transport."));
assert.ok(assistantTurn.thinking.includes("Planning build verification"));

/* Verify interactive subagent select/expand/stop + holyWisp MCP catalog & call */
const firstSubId = Array.from(bridge.state.subagents.keys())[0];
assert.equal(bridge.selectSubagent(firstSubId), true);
assert.equal(bridge.state.selectedSubagentId, firstSubId);
assert.equal(bridge.toggleSubagentExpanded(firstSubId), true);
assert.equal(bridge.toggleSubagentExpanded(firstSubId), false);
const stopRes = bridge.stopSubagent(firstSubId);
assert.ok(stopRes && stopRes.packetBytes > 28);

bridge.setMcpCatalog({ name: "holywisp-mcp", version: "2.0.0-c11", connected: true, tools: ["hw_ci", "hw_edge_status", "hw_verify"] });
assert.equal(bridge.state.mcpServer.connected, true);
assert.equal(bridge.state.mcpServer.tools.length, 3);
const mcpCallRes = bridge.callMcpTool("hw_ci", { action: "latest", repo: "cantseegravity" });
assert.ok(mcpCallRes.packetBytes > 28);

console.log(
  `PASS test_orchestrator_web csg1_crc=ok ingested=${ingested} turns=${chatData.chats[0].turns.length} ` +
  `diffs=${chatData.diffs.length} subagents=${bridge.state.subagents.size} ` +
  `mcp_tools=${bridge.state.mcpServer.tools.length} renders=${mockChatController.renderCalls} account=${bridge.state.account}`
);
