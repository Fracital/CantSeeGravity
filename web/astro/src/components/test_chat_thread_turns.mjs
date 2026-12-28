import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertParity,
  collectElements,
  extractTextContent,
  loadLiveRipSurface,
  parseHtmlTree,
} from "./parity_harness.mjs";
import {
  decodeBinaryChatThreadState,
  encodeBinaryChatThreadState,
  formatWorkedForLabel,
  normalizeChatThreadState,
  renderActionBarHtml,
  renderAnimatedStickerHtml,
  renderAssistantTurnHtml,
  renderChangedFilesCardHtml,
  renderChatThreadTurnsHtml,
  renderCiFirehoseNotificationHtml,
  renderInlineMarkdownHtml,
  renderProjectTrackerCardHtml,
  renderStepsChecklistHtml,
  renderTimelineNavigatorHtml,
  renderUserBubbleHtml,
  renderWorkedForRowHtml,
} from "./chat_thread_turns.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* Verbatim Antigravity Tailwind and component classes from main.js and compiled_tailwind.css */
const ANTIGRAVITY_THREAD_ALLOWED_CLASSES = [
  "agy-button",
  "agy-button-icon",
  "agy-user-bubble",
  "agy-user-bubble-frame",
  "active:bg-secondary/80",
  "align-baseline",
  "animate-shimmer-text",
  "appearance-none",
  "bg-background",
  "bg-card/40",
  "bg-foreground",
  "bg-muted",
  "bg-muted-foreground/60",
  "border-0",
  "border-l-2",
  "border-t",
  "break-all",
  "break-words",
  "context-scope-mention",
  "cursor-default",
  "duration-150",
  "duration-200",
  "duration-300",
  "files-changed-header",
  "flex-nowrap",
  "flex-row",
  "flex-wrap",
  "font-mono",
  "font-sans",
  "font-semibold",
  "gap-0.5",
  "gap-3",
  "gap-x-1",
  "gap-y-0.5",
  "group/rail",
  "group/typing",
  "group/user-input-step",
  "group-focus-within/rail:opacity-100",
  "group-hover/rail:opacity-100",
  "group-hover/user-input-step:opacity-100",
  "group-hover/user-input-step:pointer-events-auto",
  "group-hover:text-secondary-foreground",
  "grow",
  "h-1.5",
  "h-16",
  "h-2",
  "h-28",
  "h-3.5",
  "h-4",
  "h-6",
  "hover:bg-foreground",
  "hover:bg-muted",
  "hover:bg-secondary/40",
  "hover:opacity-80",
  "hover:text-blue-300",
  "hover:text-secondary-foreground",
  "inline",
  "inline-pill",
  "items-baseline",
  "items-end",
  "justify-start",
  "language-js",
  "language-text",
  "leading-relaxed",
  "leading-tight",
  "line-clamp-2",
  "line-through",
  "list-decimal",
  "list-disc",
  "m-0",
  "markdown",
  "markdown-alert",
  "markdown-alert-note",
  "markdown-alert-title",
  "max-h-[120px]",
  "max-h-[200px]",
  "max-h-48",
  "max-w-[80%]",
  "mb-1",
  "md-code-surface",
  "md-table-bleed",
  "md-table-host",
  "md-table-scroll",
  "me-1",
  "min-h-7",
  "min-h-8",
  "mt-0.5",
  "mx-auto",
  "my-1.5",
  "my-2",
  "-mx-1",
  "object-contain",
  "object-cover",
  "opacity-0",
  "opacity-55",
  "opacity-75",
  "opacity-85",
  "p-0",
  "p-0.5",
  "p-1",
  "p-2",
  "p-3",
  "pl-3",
  "pl-5",
  "pl-6",
  "prose",
  "pt-0.5",
  "pt-1",
  "pt-3",
  "pt-6",
  "px-1",
  "px-2",
  "px-2.5",
  "px-3",
  "px-3.5",
  "py-0.5",
  "py-1",
  "py-2",
  "py-2.5",
  "py-6",
  "review-button",
  "right-1",
  "rounded",
  "rounded-t",
  "rounded-[calc(theme(borderRadius.xl)-1px)]",
  "scroll-mt-4",
  "select-text",
  "self-center",
  "tabular-nums",
  "text-[0.9em]",
  "text-base",
  "text-blue-400",
  "text-code",
  "text-error",
  "text-green-500",
  "text-link",
  "text-red-500",
  "top-1",
  "transition-[background-color,opacity]",
  "transition-[background-color]",
  "transition-[opacity,background-color]",
  "transition-all",
  "transition-opacity",
  "w-1.5",
  "w-16",
  "w-2",
  "w-28",
  "w-3.5",
  "w-4",
  "w-6",
  "whitespace-pre-wrap",
  "z-[5]",
  "[&_code:not(pre>code)]:bg-muted",
  "[&_code:not(pre>code)]:text-code",
  "[&_code:not(pre>code)]:rounded",
  "[&_code:not(pre>code)]:px-1",
  "[&_code:not(pre>code)]:py-0.5",
  "[&_code:not(pre>code)]:text-[0.9em]",
];

const FIXED_NOW_MS = Date.UTC(2026, 11, 28, 9, 0, 0);

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

function countTestid(html, testid) {
  const tree = parseHtmlTree(html);
  return collectElements(tree).filter((e) => e.node.testid === testid).length;
}

/* 1. Verify live_rip/chat_thread.html loads cleanly and source has zero JSON on hot path */
test("live_rip chat_thread surface loads and module has zero JSON.parse/stringify", () => {
  const ref = loadLiveRipSurface("chat_thread");
  assert.ok(ref.html.length > 1000, "chat_thread.html should be non-empty");
  assert.ok(ref.testidSet.has("status-loading-spinner"), "chat_thread.html contains status-loading-spinner");
  assert.ok(ref.testidSet.has("conversation-view"), "chat_thread.html contains conversation-view");

  const src = fs.readFileSync(path.join(__dirname, "chat_thread_turns.mjs"), "utf8");
  assert.ok(!src.includes("JSON.parse"), "chat_thread_turns.mjs must not use JSON.parse");
  assert.ok(!src.includes("JSON.stringify"), "chat_thread_turns.mjs must not use JSON.stringify");
});

/* 2. Idle state: full rich chat thread parity against chat_thread.html */
test("idle state renders user bubbles, text-code inline code, pills, stickers, CI Firehose, cards, and 4-icon bar", () => {
  const state = {
    conversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    isRunning: false,
    activeTurnIndex: 2,
    turns: [
      {
        role: "user",
        stepIndex: 1,
        seq: 1,
        timestampMs: FIXED_NOW_MS - 300000,
        text: "Check `chat_thread_turns.mjs` and open the Swarm UI.",
        attachments: [
          {
            name: "preview.png",
            path: "/home/dev/.gemini/antigravity/brain/c83b9aa3/preview.png",
            mime: "image/png",
          },
          {
            name: "spec.txt",
            path: "docs/spec.txt",
            mime: "text/plain",
          },
        ],
      },
      {
        role: "system",
        kind: "system",
        stepIndex: 2,
        seq: 2,
        text: "### `Fracital/CantSeeGravity` [CI GREEN]\n| Verdict | Risk | Safe to Ship |\n|---|---|---|\n| PASS | Low | Yes |",
      },
      {
        role: "assistant",
        stepIndex: 3,
        seq: 3,
        timestampMs: FIXED_NOW_MS - 120000,
        text: [
          "Updated `renderChatThreadTurnsHtml` with inline code.",
          "Links: [Open the Swarm UI](sidecar://swarm/swarm_board/) and [Dashboard](sidecar://dashboard/main) and [Other Thread](conversation://cc2d7e88-3b3b-467b-84ff-d5587c44944c) and [AGENTS.md](file:///home/dev/src/cantseegravity/AGENTS.md#L10-L20).",
          "![Sticker 16](/home/dev/.gemini/antigravity/brain/6fb206b5-b1b3-408c-9d09-5017f10fef19/file_4486151.gif)",
          "[sticker:2]",
        ].join("\n\n"),
        diff: { fileCount: 2, additions: 42, deletions: 7 },
      },
      {
        role: "user",
        stepIndex: 4,
        seq: 4,
        timestampMs: FIXED_NOW_MS - 60000,
        text: "Second user message",
      },
      {
        role: "user",
        stepIndex: 5,
        seq: 5,
        timestampMs: FIXED_NOW_MS - 10000,
        text: "Third user message",
      },
    ],
    steps: [
      { title: "Inspect live_rip DOM", status: "done" },
      { title: "Implement SSR renderers", status: "in_progress" },
      { title: "Run verification suite", status: "pending" },
    ],
  };

  const html = renderChatThreadTurnsHtml(state, { nowMs: FIXED_NOW_MS });
  const report = assertParity("chat-thread-idle", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    requiredTestids: [
      "chat-thread-turns",
      "user-message",
      "user-input-step",
      "user-message-bubble",
      "user-message-content",
      "user-message-media-scroll",
      "user-message-document-chip",
      "user-message-actions",
      "ci-firehose-notification",
      "worked-for-collapsible",
      "agent-response",
      "remote-swarm-board-pill",
      "sidecar-dashboard-pill",
      "conversation-pill",
      "file-pill",
      "animated-sticker",
      "changed-files-card",
      "changed-files-card-header",
      "changed-files-card-review",
      "cascade-system-message-toolbar",
      "action-copy",
      "action-fork",
      "action-thumb-up",
      "action-thumb-down",
      "step-plan",
      "step-plan-item",
      "conversation-navigator",
      "conversation-navigator-dot",
    ],
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
  });

  /* Inline code theme token class check */
  assert.ok(html.includes("text-code"), "Inline code must include text-code class");
  /* Local brain sticker path must be mapped to /api/stickers/ without leaking /home/dev */
  assert.ok(html.includes('src="/api/stickers/file_4486151.gif"'), "Local brain gif maps to /api/stickers/file_4486151.gif");
  assert.ok(!html.includes("/home/dev/.gemini/antigravity/brain/"), "Private local brain path must not leak in rendered HTML");
  /* 4-icon action bar visible in idle state */
  assert.ok(!html.includes('<fieldset aria-label="Response actions" class="min-w-0 border-0 p-0 m-0" hidden>'), "Action bar is visible when idle");
  /* Changed-files +N/-N Review check */
  assert.ok(report.textContent.includes("2 files changed"));
  assert.ok(report.textContent.includes("+42"));
  assert.ok(report.textContent.includes("-7"));
  assert.ok(report.textContent.includes("Review"));
  /* CI Firehose header resolved */
  assert.ok(report.textContent.includes("Fracital/CantSeeGravity"));
  /* Timeline navigator shows 3 dots for 3 user turns */
  assert.equal(countTestid(html, "conversation-navigator"), 1);
  assert.equal(countTestid(html, "conversation-navigator-dot"), 3);
  assert.ok(html.includes('aria-current="true"'), "Active timeline dot has aria-current=true");
});

/* 3. Running state: verbatim status-loading-spinner and hidden final action bar */
test("running state renders verbatim status-loading-spinner and suppresses final action bar", () => {
  const html = renderChatThreadTurnsHtml(
    {
      conversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
      isRunning: true,
      runningSummary: "Unit test execution",
      runningElapsed: "6s",
      turns: [
        { role: "user", stepIndex: 1, seq: 1, text: "Run tests" },
        { role: "assistant", stepIndex: 2, seq: 2, text: "Running suite now..." },
      ],
    },
    { nowMs: FIXED_NOW_MS }
  );

  const report = assertParity("chat-thread-running", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    requiredTestids: ["chat-thread-turns", "live-status-row", "status-loading-spinner", "idle-status-text"],
    referenceTestids: ["status-loading-spinner"],
    referenceHtmlContains: ['data-testid="status-loading-spinner"', "data-agent-state-dot"],
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
  });

  assert.ok(report.textContent.includes("Running Unit test execution 6s >"));
  assert.ok(
    html.includes('<fieldset aria-label="Response actions" class="min-w-0 border-0 p-0 m-0" hidden>'),
    "Final assistant action bar is hidden while streaming"
  );
});

/* 4. Artifacts state: inline Project Tracker artifact card parity */
test("artifacts state renders inline Project Tracker artifact cards per-turn and thread-level", () => {
  const html = renderChatThreadTurnsHtml(
    {
      turns: [
        {
          role: "assistant",
          stepIndex: 1,
          seq: 1,
          text: "Updated the tracker.",
          artifacts: [
            {
              title: "Project Tracker",
              summary: "Wave 164 chat thread parity milestone.",
              path: "docs/project_tracker.md",
            },
          ],
        },
      ],
      artifacts: [
        {
          title: "Implementation Plan",
          summary: "Pure SSR + binary ArrayBuffer codec.",
          path: "docs/implementation_plan.md",
        },
      ],
    },
    { nowMs: FIXED_NOW_MS }
  );

  const report = assertParity("chat-thread-artifacts", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    requiredTestids: ["chat-thread-turns", "turn-cards-container", "artifact-card"],
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
  });

  assert.equal(countTestid(html, "artifact-card"), 2);
  assert.ok(report.textContent.includes("Project Tracker"));
  assert.ok(report.textContent.includes("Implementation Plan"));
  assert.ok(html.includes('data-artifact-path="docs/project_tracker.md"'));
});

/* 5. Consecutive worked-only collapse: NEVER stacked */
test("consecutive tool-only turns collapse into a single merged Worked for row", () => {
  const html = renderChatThreadTurnsHtml(
    {
      turns: [
        { role: "user", stepIndex: 1, seq: 1, text: "Inspect and fix" },
        {
          role: "tool",
          kind: "tool",
          stepIndex: 2,
          seq: 2,
          workedForSec: 4,
          toolCalls: [{ name: "read_file", path: "/home/dev/src/cantseegravity/AGENTS.md", startLine: 1, endLine: 40 }],
        },
        { role: "thinking", kind: "thinking", stepIndex: 3, seq: 3, text: "Internal reasoning" },
        {
          role: "tool",
          kind: "tool",
          stepIndex: 4,
          seq: 4,
          workedForSec: 7,
          toolCalls: [
            {
              name: "run_command",
              summary: "Unit test execution",
              command: "node --check web/astro/src/components/chat_thread_turns.mjs",
              cwd: "/home/dev/src/cantseegravity",
              output: "OK",
              exitCode: 0,
            },
          ],
        },
        {
          role: "tool",
          kind: "tool",
          stepIndex: 5,
          seq: 5,
          workedForSec: 3,
          toolCalls: [{ name: "edit_file", path: "web/astro/src/components/chat_thread_turns.mjs" }],
        },
        { role: "assistant", stepIndex: 6, seq: 6, text: "All done." },
      ],
    },
    { nowMs: FIXED_NOW_MS }
  );

  const report = assertParity("chat-thread-worked-collapse", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    requiredTestids: ["chat-thread-turns", "worked-for-collapsible", "run-command-step", "run-command-card"],
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
  });

  assert.equal(countTestid(html, "worked-for-collapsible"), 1, "Consecutive tool-only turns must merge into 1 Worked for row");
  assert.ok(html.includes('data-worked-merged-count="3"'), "Merged count records all 3 collapsed tool turns");
  assert.ok(report.textContent.includes("Worked for 14s"), "Merged duration sums 4 + 7 + 3 = 14s");
  assert.ok(report.textContent.includes("Analyzed"));
  assert.ok(report.textContent.includes("Ran"));
  assert.ok(report.textContent.includes("Edited"));
  assert.ok(!report.textContent.includes("Internal reasoning"), "Thinking turns are omitted");
});

/* 6. Short-thread timeline navigator dots hidden when <3 user turns */
test("timeline navigator is hidden when fewer than 3 user turns and visible at 3+", () => {
  for (const count of [0, 1, 2]) {
    const turns = [];
    for (let i = 0; i < count; i++) {
      turns.push({ role: "user", stepIndex: i * 2 + 1, seq: i * 2 + 1, text: `Turn ${i + 1}` });
      turns.push({ role: "assistant", stepIndex: i * 2 + 2, seq: i * 2 + 2, text: `Reply ${i + 1}` });
    }
    assert.equal(renderTimelineNavigatorHtml(turns), "", `Navigator returns empty string for ${count} user turns`);
    const threadHtml = renderChatThreadTurnsHtml({ turns }, { nowMs: FIXED_NOW_MS });
    assert.equal(countTestid(threadHtml, "conversation-navigator"), 0, `No navigator in thread for ${count} user turns`);
    assert.equal(countTestid(threadHtml, "conversation-navigator-dot"), 0, `No dots in thread for ${count} user turns`);
  }

  const threeUserTurns = [
    { role: "user", stepIndex: 1, seq: 1, text: "First" },
    { role: "assistant", stepIndex: 2, seq: 2, text: "A1" },
    { role: "user", stepIndex: 3, seq: 3, text: "Second" },
    { role: "assistant", stepIndex: 4, seq: 4, text: "A2" },
    { role: "user", stepIndex: 5, seq: 5, text: "Third" },
  ];
  const navHtml = renderTimelineNavigatorHtml(threeUserTurns, 1);
  assertParity("timeline-nav-3-turns", navHtml, {
    surface: "chat_thread",
    expectedRootTag: "nav",
    requiredTestids: ["conversation-navigator", "conversation-navigator-dot"],
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
  });
  assert.equal(countTestid(navHtml, "conversation-navigator-dot"), 3);

  /* Steps checklist hidden when all steps are done */
  assert.equal(
    renderStepsChecklistHtml([
      { title: "Step A", status: "done" },
      { title: "Step B", status: "skipped" },
    ]),
    ""
  );
});

/* 7. Strict XSS escaping across every surface */
test("XSS payloads are strictly escaped across user, assistant, tools, artifacts, CI Firehose, and steps", () => {
  const xssScript = "<script>alert('xss')</script>";
  const xssImg = '<img src=x onerror="alert(1)">';
  const xssJsLink = "[click me](javascript:alert(2))";
  const xssAttr = 'foo" onmouseover="alert(3)';

  const html = renderChatThreadTurnsHtml(
    {
      conversationId: xssAttr,
      isRunning: true,
      runningSummary: xssScript,
      runningElapsed: xssImg,
      turns: [
        {
          role: "user",
          stepIndex: 1,
          seq: 1,
          text: `${xssScript} ${xssImg} ${xssJsLink}`,
          attachments: [{ name: xssImg, path: xssAttr, url: "javascript:alert(4)", mime: "image/png" }],
        },
        {
          role: "tool",
          kind: "tool",
          stepIndex: 2,
          seq: 2,
          workedForSec: 2,
          toolCalls: [
            {
              name: "run_command",
              summary: xssScript,
              command: `echo ${xssImg}`,
              cwd: `/tmp/${xssAttr}`,
              output: xssScript,
              exitCode: 1,
            },
          ],
        },
        {
          role: "system",
          kind: "system",
          stepIndex: 3,
          seq: 3,
          title: xssImg,
          text: `### \`Fracital/Test\` ${xssScript}`,
        },
        {
          role: "assistant",
          stepIndex: 4,
          seq: 4,
          text: `Safe code \`${xssScript}\` and ${xssJsLink} and ${xssImg}`,
          artifacts: [{ title: xssScript, summary: xssImg, path: xssAttr }],
        },
      ],
      steps: [{ title: `${xssScript} ${xssImg}`, status: "in_progress" }],
    },
    { nowMs: FIXED_NOW_MS }
  );

  assertParity("chat-thread-xss", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    allowedClasses: ANTIGRAVITY_THREAD_ALLOWED_CLASSES,
    xssPayloads: [xssScript, xssImg, 'onmouseover="alert(3)"', "javascript:alert("],
  });

  const decodedText = extractTextContent(parseHtmlTree(html));
  assert.ok(decodedText.includes(xssScript), "Escaped script payload stays readable as literal text");
});

/* 8. Compact binary ArrayBuffer/DataView encode/decode round-trip */
test("binary ArrayBuffer/DataView codec round-trips full chat thread state with exact equality", () => {
  const original = normalizeChatThreadState({
    conversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    isRunning: true,
    runningSummary: "Checking UTF-8 cafe & <script>",
    runningElapsed: "1m 12s",
    activeTurnIndex: 2,
    diff: { fileCount: 3, additions: 120, deletions: 18 },
    steps: [
      { title: "Step 1: parse", status: "done" },
      { title: "Step 2: render", status: "in_progress" },
      { title: "Step 3: verify", status: "pending" },
      { title: "Step 4: skip", status: "skipped" },
      { title: "Step 5: err", status: "failed" },
    ],
    artifacts: [
      {
        title: "Project Tracker",
        summary: "Tracks Astro SSR rewrite progress.",
        path: "docs/project_tracker.md",
      },
    ],
    turns: [
      {
        role: "user",
        stepIndex: 1,
        seq: 1,
        timestampMs: FIXED_NOW_MS - 600000,
        text: "Hello `world`",
        attachments: [{ name: "img.png", path: "brain/abc/img.png", url: "/api/attachments?path=brain%2Fabc%2Fimg.png", mime: "image/png" }],
      },
      {
        role: "tool",
        kind: "tool",
        stepIndex: 2,
        seq: 2,
        workedForSec: 9,
        timestampMs: FIXED_NOW_MS - 500000,
        toolCalls: [
          {
            name: "run_command",
            summary: "Run tests",
            command: "node test.mjs",
            path: "",
            cwd: "/home/dev/src/cantseegravity",
            output: "all passed",
            exitCode: 0,
            startLine: 0,
            endLine: 0,
          },
          {
            name: "read_file",
            summary: "",
            command: "",
            path: "/home/dev/src/cantseegravity/AGENTS.md",
            cwd: "",
            output: "",
            exitCode: null,
            startLine: 10,
            endLine: 45,
          },
        ],
      },
      {
        role: "system",
        kind: "system",
        collapsible: true,
        stepIndex: 3,
        seq: 3,
        title: "Fracital/CantSeeGravity",
        text: "[CI GREEN] All checks passed",
      },
      {
        role: "assistant",
        stepIndex: 4,
        seq: 4,
        timestampMs: FIXED_NOW_MS - 100000,
        text: "Done! [Open the Swarm UI](sidecar://swarm/swarm_board/) [sticker:16]",
        artifacts: [{ title: "Diff Summary", summary: "2 files", path: "docs/diff.md" }],
        diff: { fileCount: 2, additions: 15, deletions: 4 },
      },
      { role: "user", stepIndex: 5, seq: 5, timestampMs: FIXED_NOW_MS - 50000, text: "Turn 2" },
      { role: "user", stepIndex: 6, seq: 6, timestampMs: FIXED_NOW_MS - 10000, text: "Turn 3" },
    ],
  });

  const buf = encodeBinaryChatThreadState(original);
  assert.ok(buf instanceof ArrayBuffer, "encodeBinaryChatThreadState returns ArrayBuffer");

  const decoded = decodeBinaryChatThreadState(buf);
  assert.deepEqual(decoded, original, "Decoded binary state matches original field-for-field");
  assert.equal(
    renderChatThreadTurnsHtml(decoded, { nowMs: FIXED_NOW_MS }),
    renderChatThreadTurnsHtml(original, { nowMs: FIXED_NOW_MS }),
    "Rendered HTML from binary-decoded state is identical to original"
  );

  /* Also accepts Uint8Array slice view with non-zero byteOffset */
  const padded = new Uint8Array(buf.byteLength + 16);
  padded.set(new Uint8Array(buf), 8);
  const sub = new Uint8Array(padded.buffer, 8, buf.byteLength);
  assert.deepEqual(decodeBinaryChatThreadState(sub), original);

  /* Corrupt magic or truncated buffer throws */
  const badMagic = new Uint8Array(buf.slice(0));
  badMagic[0] = 0x00;
  assert.throws(() => decodeBinaryChatThreadState(badMagic), /Invalid binary chat thread magic/);
  assert.throws(() => decodeBinaryChatThreadState(new ArrayBuffer(4)), /too short/);
});

/* 9. Direct unit assertions on individual exported renderers */
test("individual exported renderers handle edge cases cleanly", () => {
  assert.equal(renderAnimatedStickerHtml("16").includes("/api/stickers/file_4486151.gif"), true);
  assert.equal(renderAnimatedStickerHtml("placeholder_n"), renderAnimatedStickerHtml("placeholder_n"));
  assert.equal(renderAnimatedStickerHtml("n"), "");
  assert.equal(renderChangedFilesCardHtml(null), "");
  assert.equal(renderProjectTrackerCardHtml(null), "");
  assert.equal(renderUserBubbleHtml(null), "");
  assert.equal(renderAssistantTurnHtml(null), "");
  assert.equal(renderWorkedForRowHtml([]), "");
  assert.equal(renderCiFirehoseNotificationHtml({ role: "assistant", text: "Normal reply" }), "");
  assert.equal(formatWorkedForLabel([{ workedForSec: 125 }]), "Worked for 2m 5s");
  assert.ok(renderActionBarHtml(FIXED_NOW_MS - 300000, { nowMs: FIXED_NOW_MS }).includes("5m ago"));
  assert.ok(renderInlineMarkdownHtml("`foo`").includes("text-code"));
  const nestedOlHtml = renderAssistantTurnHtml({
    role: "assistant",
    stepIndex: 99,
    text: "1. Heading\n  - Sub A\n  - Sub B",
  });
  assert.ok(
    nestedOlHtml.includes('<ol class="list-decimal pl-5">') &&
      nestedOlHtml.includes('<ul class="list-disc pl-5 mt-1 space-y-1"><li>Sub A</li><li>Sub B</li></ul>'),
    `expected nested UL inside OL, got: ${nestedOlHtml}`
  );
});

console.log(`test_chat_thread_turns: ${passed}/${passed} passed`);
