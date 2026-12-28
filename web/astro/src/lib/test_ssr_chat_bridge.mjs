import assert from "node:assert/strict";
import {
  renderActiveChatHtmlBridge,
  renderComposerBridge,
  encodeChatSsrBinary,
  decodeChatSsrBinary,
} from "./ssr_chat_bridge.mjs";

function countMaxConsecutiveWorked(html) {
  const tokenRe = /data-worked-merged-count="\d+"|data-testid="(user-message|agent-response|ci-firehose-notification)"/g;
  let cur = 0;
  let max = 0;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[0].startsWith("data-worked-merged-count=")) {
      cur++;
      if (cur > max) max = cur;
    } else if (m[1] === "ci-firehose-notification") {
      cur = 0;
    } else {
      cur = 0;
    }
  }
  return max;
}

/* 1. Unauthenticated / zero-leak handling */
assert.equal(renderActiveChatHtmlBridge(null), "");
assert.equal(renderActiveChatHtmlBridge({ authenticated: false, turns: [{ role: "user", text: "secret-leak-check" }] }), "");
assert.equal(
  renderActiveChatHtmlBridge(
    { turns: [{ role: "user", text: "secret-leak-check" }] },
    null,
    "conv-1",
    { authenticated: false }
  ),
  ""
);

const anonComposer = renderComposerBridge({ authenticated: false, draftText: "PRIVATE_DRAFT", branchName: "secret-branch" });
assert.ok(anonComposer.includes('id="agent-input-box"'));
assert.ok(!anonComposer.includes("PRIVATE_DRAFT"));
assert.ok(!anonComposer.includes("secret-branch"));
assert.ok(anonComposer.includes("No Model Selected"));

/* 2. Full thread preserving all live verified features */
const convTitleMap = new Map([["11111111-2222-3333-4444-555555555555", "CI Watchdog"]]);
const sampleChat = {
  conversation_id: "c83b9aa3-e36d-495d-989c-24b829f94229",
  status: "idle",
  running_timers_count: 1,
  status_summary: "",
  turns: [
    { role: "user", step_index: 1, seq: 1, text: "Check CI and tracker <script>alert(1)</script>" },
    {
      role: "tool",
      step_index: 2,
      seq: 2,
      worked_for_sec: 4,
      tool_calls: [{ name: "read_file", path: "/repo/a.mjs" }],
      artifacts: [
        { title: "Project Tracker", summary: "Wave 168 milestones", path: "tracker.md" },
      ],
    },
    { role: "thinking", step_index: 3, seq: 3, text: "internal thought" },
    { role: "assistant", step_index: 4, seq: 4, text: "   " },
    {
      role: "tool",
      step_index: 5,
      seq: 5,
      worked_for_sec: 6,
      tool_calls: [{ name: "run_command", command: "node test.mjs", exitCode: 0, output: "ok" }],
      artifacts: [
        { title: "Project Tracker", summary: "Duplicate should be deduped", path: "tracker.md" },
      ],
    },
    {
      role: "system",
      step_index: 6,
      seq: 6,
      text: "### `Fracital/CantSeeGravity`\n| Verdict | Risk | Safe to Ship |\n| GREEN | LOW | YES |",
    },
    {
      role: "assistant",
      step_index: 7,
      seq: 7,
      text: "All done! ![Sticker 2]\nPlaceholder ![Sticker N] should disappear.\nKeep literal `![Sticker 2]` inside code.\nToken Bearer sk-ant-1234567890abcdefghijklmnop",
      diff: { file_count: 3, total_additions: 42, total_deletions: 7 },
    },
  ],
};

const html = renderActiveChatHtmlBridge(sampleChat, convTitleMap, sampleChat.conversation_id);

/* Escaping and secret redaction */
assert.ok(!html.includes("<script>alert(1)</script>"));
assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
assert.ok(!html.includes("sk-ant-1234567890abcdefghijklmnop"));

/* Consecutive tool turns collapsed (maxConsecutiveWorked <= 1) */
assert.equal(countMaxConsecutiveWorked(html), 1);
assert.ok(html.includes('data-worked-merged-count="2"'));

/* Inline Project Tracker artifact card placed inside turn-cards-container after the closed worked row and deduped */
assert.ok(html.includes('data-testid="turn-cards-container"'));
assert.ok(html.includes('data-testid="artifact-card"'));
assert.equal((html.match(/Project Tracker/g) || []).length, 1);
assert.ok(
  html.indexOf("data-worked-merged-count=\"2\"") < html.indexOf("Project Tracker") &&
  html.indexOf("Project Tracker") < html.indexOf('data-testid="ci-firehose-notification"')
);
assert.ok(
  html.indexOf('data-testid="turn-cards-container"') > html.indexOf("node test.mjs")
);

/* CI Firehose notification row */
assert.ok(html.includes('data-testid="ci-firehose-notification"'));
assert.ok(html.includes("Fracital/CantSeeGravity"));

/* N files changed +X -Y card */
assert.ok(html.includes('data-testid="changed-files-card"'));
assert.ok(html.includes("3 files changed"));
assert.ok(html.includes("+42"));
assert.ok(html.includes("-7"));

/* Animated NekoWaifu stickers (zero literal ![Sticker N] outside code) */
assert.ok(html.includes('data-testid="animated-sticker"'));
assert.ok(html.includes('data-sticker-index="2"'));
assert.ok(!html.includes("![Sticker N]"));
assert.ok(html.includes("<code"));

/* Waiting for timer idle status */
assert.ok(html.includes('data-testid="live-status-row"'));
assert.ok(html.includes("Waiting for timer"));

/* 3. Authenticated composer bridge */
const composerHtml = renderComposerBridge({
  modelLabel: "Gemini 2.5 Pro",
  branchName: "main",
  draftText: "hello <world>",
});
assert.ok(composerHtml.includes("Gemini 2.5 Pro"));
assert.ok(composerHtml.includes("main"));
assert.ok(composerHtml.includes("hello &lt;world&gt;"));
assert.ok(!composerHtml.includes("hello <world>"));

/* 4. Binary encode/decode round-trip (CSGB) */
const encoded = encodeChatSsrBinary(
  sampleChat,
  { running_timers_count: 2, status_summary: "" },
  { modelLabel: "Gemini 2.5 Pro", branchName: "main", draftText: "hi" }
);
assert.equal(encoded.authenticated, true);
assert.ok(encoded.bundleBuffer instanceof ArrayBuffer);
assert.ok(encoded.chatBuffer.byteLength > 0);
assert.ok(encoded.statusBuffer.byteLength > 0);
assert.ok(encoded.composerBuffer.byteLength > 0);

const decoded = decodeChatSsrBinary(encoded.bundleBuffer);
assert.equal(decoded.authenticated, true);
assert.equal(decoded.chat.conversationId, "c83b9aa3-e36d-495d-989c-24b829f94229");
assert.equal(decoded.status.timersRunning, 2);
assert.equal(decoded.composer.modelLabel, "Gemini 2.5 Pro");
assert.equal(decoded.composer.branchName, "main");
assert.equal(decoded.composer.draftText, "hi");

/* 5. Unauthenticated binary bundle leaks zero data */
const anonEncoded = encodeChatSsrBinary(
  { authenticated: false, turns: [{ role: "user", text: "TOP_SECRET" }] },
  { status_summary: "PRIVATE_STATUS" },
  { draftText: "PRIVATE_DRAFT", branchName: "private-branch" }
);
const anonDecoded = decodeChatSsrBinary(anonEncoded.bundleBuffer);
assert.equal(anonDecoded.authenticated, false);
assert.equal(anonDecoded.chat.turns.length, 0);
assert.equal(anonDecoded.status.statusSummary, "");
assert.equal(anonDecoded.composer.draftText, "");
assert.equal(anonDecoded.composer.branchName, "");

console.log("test_ssr_chat_bridge: PASS");
