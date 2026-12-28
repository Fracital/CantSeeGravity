import assert from "node:assert/strict";
import { encodeBinaryStatusState, decodeBinaryStatusState } from "./chat_status_card.mjs";
import { encodeBinaryChatThreadState, decodeBinaryChatThreadState } from "./chat_thread_turns.mjs";

const ENVELOPE_MAGIC = "CSGB";
const ENVELOPE_VERSION = 1;
const ENVELOPE_HEADER_BYTES = 14;

export function decodeBinarySnapshotEnvelope(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }
  assert.ok(
    bytes.byteLength >= ENVELOPE_HEADER_BYTES,
    `Envelope too short: ${bytes.byteLength} < ${ENVELOPE_HEADER_BYTES}`
  );
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  assert.equal(magic, ENVELOPE_MAGIC, `Unexpected envelope magic: ${magic}`);
  const version = view.getUint8(4);
  assert.equal(version, ENVELOPE_VERSION, `Unexpected envelope version: ${version}`);
  const flags = view.getUint8(5);
  const statusLen = view.getUint32(6, false);
  const threadLen = view.getUint32(10, false);
  assert.equal(
    bytes.byteLength,
    ENVELOPE_HEADER_BYTES + statusLen + threadLen,
    `Envelope length mismatch: got ${bytes.byteLength}, expected ${ENVELOPE_HEADER_BYTES + statusLen + threadLen}`
  );
  const statusBytes = bytes.subarray(ENVELOPE_HEADER_BYTES, ENVELOPE_HEADER_BYTES + statusLen);
  const threadBytes = bytes.subarray(ENVELOPE_HEADER_BYTES + statusLen, ENVELOPE_HEADER_BYTES + statusLen + threadLen);
  return {
    magic,
    version,
    flags,
    statusLen,
    threadLen,
    status: decodeBinaryStatusState(statusBytes),
    thread: decodeBinaryChatThreadState(threadBytes),
  };
}

function testSyntheticRoundTrip() {
  const statusBuf = new Uint8Array(
    encodeBinaryStatusState({
      isRunning: true,
      compacting: false,
      timersRunning: 1,
      subagentsRunning: 2,
      tasksRunning: 3,
      activeGoals: 1,
      blockedSubagents: 0,
      waitingSubagents: 1,
      toolSummary: "Compiling daemon",
      elapsed: "4s",
      statusSummary: "2 subagents running",
    })
  );
  const threadBuf = new Uint8Array(
    encodeBinaryChatThreadState({
      conversationId: "cc2d7e88-3b3b-467b-84ff-d5587c44944c",
      isRunning: true,
      runningSummary: "Compiling daemon",
      runningElapsed: "4s",
      activeTurnIndex: 0,
      steps: [{ title: "Inspect layouts", status: "done" }],
      artifacts: [{ title: "notes.md", summary: "Summary", path: "brain/x/notes.md" }],
      diff: { fileCount: 2, additions: 50, deletions: 4 },
      turns: [
        {
          role: "user",
          kind: "",
          collapsible: false,
          stepIndex: 1,
          seq: 100,
          workedForSec: 0,
          timestampMs: 1735375800000,
          title: "",
          text: "Wire snapshot.bin",
          toolCalls: [],
          attachments: [],
          artifacts: [],
        },
      ],
    })
  );
  const framed = new Uint8Array(ENVELOPE_HEADER_BYTES + statusBuf.byteLength + threadBuf.byteLength);
  const dv = new DataView(framed.buffer);
  dv.setUint8(0, 0x43);
  dv.setUint8(1, 0x53);
  dv.setUint8(2, 0x47);
  dv.setUint8(3, 0x42);
  dv.setUint8(4, 1);
  dv.setUint8(5, 0);
  dv.setUint32(6, statusBuf.byteLength, false);
  dv.setUint32(10, threadBuf.byteLength, false);
  framed.set(statusBuf, ENVELOPE_HEADER_BYTES);
  framed.set(threadBuf, ENVELOPE_HEADER_BYTES + statusBuf.byteLength);

  const decoded = decodeBinarySnapshotEnvelope(framed);
  assert.equal(decoded.status.isRunning, true);
  assert.equal(decoded.status.subagentsRunning, 2);
  assert.equal(decoded.status.toolSummary, "Compiling daemon");
  assert.equal(decoded.thread.conversationId, "cc2d7e88-3b3b-467b-84ff-d5587c44944c");
  assert.equal(decoded.thread.turns.length, 1);
  assert.equal(decoded.thread.turns[0].text, "Wire snapshot.bin");
  assert.equal(decoded.thread.diff.fileCount, 2);
  console.log("PASS synthetic CSGB/CSGS/CSGT round-trip:", {
    totalBytes: framed.byteLength,
    statusBytes: statusBuf.byteLength,
    threadBytes: threadBuf.byteLength,
  });
}

async function testLiveUrl(url) {
  const res = await fetch(url, { headers: { Accept: "application/octet-stream" } });
  assert.equal(res.status, 200, `Expected HTTP 200, got ${res.status}`);
  const ct = res.headers.get("content-type") || "";
  assert.ok(ct.includes("application/octet-stream"), `Expected application/octet-stream, got ${ct}`);
  const cc = res.headers.get("cache-control") || "";
  assert.ok(cc.includes("private") && cc.includes("no-store"), `Expected private no-store cache-control, got ${cc}`);
  const ab = await res.arrayBuffer();
  const decoded = decodeBinarySnapshotEnvelope(ab);
  assert.ok(decoded.thread.conversationId.length > 0, "Expected non-empty conversationId");
  assert.ok(Array.isArray(decoded.thread.turns), "Expected turns array");
  console.log("PASS live snapshot.bin decode:", {
    url,
    httpStatus: res.status,
    contentType: ct,
    cacheControl: cc,
    totalBytes: ab.byteLength,
    statusLen: decoded.statusLen,
    threadLen: decoded.threadLen,
    conversationId: decoded.thread.conversationId,
    isRunning: decoded.status.isRunning,
    subagentsRunning: decoded.status.subagentsRunning,
    tasksRunning: decoded.status.tasksRunning,
    turnsCount: decoded.thread.turns.length,
    stepsCount: decoded.thread.steps.length,
    artifactsCount: decoded.thread.artifacts.length,
    hasDiff: Boolean(decoded.thread.diff),
  });
}

async function main() {
  testSyntheticRoundTrip();
  const args = process.argv.slice(2);
  const urlIdx = args.indexOf("--url");
  if (urlIdx >= 0 && args[urlIdx + 1]) {
    await testLiveUrl(args[urlIdx + 1]);
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
