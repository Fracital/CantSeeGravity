import assert from "node:assert/strict";
import {
  assertParity,
  extractTextContent,
  loadLiveRipSurface,
  parseHtmlTree,
} from "./parity_harness.mjs";
import {
  decodeBinaryStatusState,
  encodeBinaryStatusState,
  formatWaitingStatusText,
  renderArtifactCardHtml,
  renderWaitingStatusHtml,
} from "./chat_status_card.mjs";

/* Classes verified in Antigravity main.js Xvd/Yvd/Wyd and inline artifact cards */
const ANTIGRAVITY_STATUS_ALLOWED_CLASSES = [
  "group/typing",
  "tabular-nums",
  "active:text-foreground",
  "animate-shimmer-text",
];

const ANTIGRAVITY_ARTIFACT_ALLOWED_CLASSES = [
  "border-border",
  "bg-card/40",
  "px-3.5",
  "py-2.5",
  "hover:bg-secondary/40",
  "font-semibold",
  "line-clamp-2",
  "opacity-75",
  "h-3.5",
  "w-3.5",
];

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

/* 1. Verify live_rip/chat_thread.html & .json load cleanly via parity_harness */
test("live_rip chat_thread surface loads with reference spinner and classes", () => {
  const ref = loadLiveRipSurface("chat_thread");
  assert.ok(ref.html.length > 1000, "chat_thread.html should be non-empty");
  assert.ok(ref.testidSet.has("status-loading-spinner"), "chat_thread reference includes status-loading-spinner");
  assert.ok(ref.classSet.has("rounded-full"), "chat_thread reference includes rounded-full");
  assert.ok(ref.classSet.has("bg-current"), "chat_thread reference includes bg-current");
  assert.ok(ref.classSet.has("text-muted-foreground"), "chat_thread reference includes text-muted-foreground");
});

/* 2. Waiting and running status text parity for every Xvd/Yvd state */
test("waiting status text matches all Xvd/Yvd states verbatim", () => {
  assert.equal(formatWaitingStatusText({}), "");
  assert.equal(formatWaitingStatusText({ timersRunning: 1 }), "Waiting for timer");
  assert.equal(formatWaitingStatusText({ timersRunning: 3 }), "Waiting for 3 timers");
  assert.equal(formatWaitingStatusText({ subagentsRunning: 1 }), "1 subagent running");
  assert.equal(formatWaitingStatusText({ subagentsRunning: 4 }), "4 subagents running");
  assert.equal(formatWaitingStatusText({ tasksRunning: 1 }), "1 task running");
  assert.equal(formatWaitingStatusText({ tasksRunning: 2 }), "2 tasks running");
  assert.equal(
    formatWaitingStatusText({ subagentsRunning: 2, tasksRunning: 3 }),
    "5 subagents/tasks running"
  );
  assert.equal(formatWaitingStatusText({ activeGoals: 1 }), "1 active goal");
  assert.equal(formatWaitingStatusText({ activeGoals: 2 }), "2 active goals");
  assert.equal(formatWaitingStatusText({ blockedSubagents: 1 }), "1 subagent blocked");
  assert.equal(formatWaitingStatusText({ blockedSubagents: 3 }), "3 subagents blocked");
  assert.equal(formatWaitingStatusText({ waitingSubagents: 1 }), "Waiting on 1 subagent");
  assert.equal(formatWaitingStatusText({ waitingSubagents: 2 }), "Waiting on 2 subagents");
  assert.equal(
    formatWaitingStatusText({
      timersRunning: 1,
      subagentsRunning: 2,
      tasksRunning: 1,
      activeGoals: 1,
      blockedSubagents: 1,
    }),
    "Waiting for timer, 3 subagents/tasks running, 1 active goal, 1 subagent blocked"
  );
  assert.equal(
    formatWaitingStatusText({ isRunning: true, toolSummary: "Unit test execution", elapsed: "12s" }),
    "Running Unit test execution 12s >"
  );
  assert.equal(formatWaitingStatusText({ compacting: true }), "Compacting");
});

/* 3. Rendered waiting status HTML parity against chat_thread.html */
test("renderWaitingStatusHtml idle state passes DOM parity against chat_thread", () => {
  assert.equal(renderWaitingStatusHtml({}), "");

  const html = renderWaitingStatusHtml({ timersRunning: 2, activeGoals: 1 });
  const report = assertParity("waiting-status-idle", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    exactTagHierarchy: ["div", "div>button", "div>button>span"],
    requiredTestids: ["live-status-row", "idle-status-text"],
    requiredClasses: [
      "flex",
      "items-center",
      "text-muted-foreground",
      "animate-shimmer-text",
      "truncate",
    ],
    allowedClasses: ANTIGRAVITY_STATUS_ALLOWED_CLASSES,
  });
  assert.equal(report.textContent, "Waiting for 2 timers, 1 active goal");
});

/* 4. Rendered running status HTML parity with verbatim status-loading-spinner from chat_thread.html */
test("renderWaitingStatusHtml running state matches chat_thread.html status-loading-spinner", () => {
  const html = renderWaitingStatusHtml({
    isRunning: true,
    toolSummary: "Package build",
    elapsed: "4s",
  });
  const report = assertParity("waiting-status-running", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    exactTagHierarchy: [
      "div",
      "div>span",
      "div>span>span",
      "div>span>span",
      "div>span>span",
      "div>span>span",
      "div>button",
      "div>button>span",
    ],
    requiredTestids: ["live-status-row", "status-loading-spinner", "idle-status-text"],
    referenceTestids: ["status-loading-spinner"],
    referenceHtmlContains: ['data-testid="status-loading-spinner"', "data-agent-state-dot"],
    requiredClasses: [
      "group/typing",
      "grid",
      "place-content-center",
      "rounded-full",
      "bg-current",
      "animate-shimmer-text",
    ],
    allowedClasses: ANTIGRAVITY_STATUS_ALLOWED_CLASSES,
  });
  assert.equal(report.textContent, "Running Package build 4s >");
});

/* 5. Inline Project Tracker artifact card parity */
test("renderArtifactCardHtml matches Antigravity inline Project Tracker card", () => {
  assert.equal(renderArtifactCardHtml(null), "");

  const html = renderArtifactCardHtml({
    title: "Project Tracker",
    summary: "Wave 163 Astro parity harness and status card tracking.",
    path: "docs/project_tracker.md",
  });
  const report = assertParity("artifact-card-project-tracker", html, {
    surface: "chat_thread",
    expectedRootTag: "div",
    exactTagHierarchy: [
      "div",
      "div>div",
      "div>div>span",
      "div>div>span>svg",
      "div>div>span>svg>path",
      "div>div>span",
      "div>div",
    ],
    requiredTestids: ["artifact-card"],
    rootRequiredClasses: [
      "rounded-xl",
      "border",
      "border-border",
      "bg-card/40",
      "px-3.5",
      "py-2.5",
      "flex",
      "flex-col",
      "gap-1",
    ],
    requiredClasses: ["font-semibold", "text-sm", "text-foreground", "text-xs", "text-muted-foreground"],
    allowedClasses: ANTIGRAVITY_ARTIFACT_ALLOWED_CLASSES,
  });
  assert.ok(report.textContent.includes("Project Tracker"));
  assert.ok(report.textContent.includes("Wave 163 Astro parity harness"));

  /* Artifact card without summary omits summary div */
  const noSummaryHtml = renderArtifactCardHtml({ title: "Implementation Plan" });
  assertParity("artifact-card-no-summary", noSummaryHtml, {
    surface: "chat_thread",
    expectedRootTag: "div",
    exactTagHierarchy: [
      "div",
      "div>div",
      "div>div>span",
      "div>div>span>svg",
      "div>div>span>svg>path",
      "div>div>span",
    ],
    requiredTestids: ["artifact-card"],
    allowedClasses: ANTIGRAVITY_ARTIFACT_ALLOWED_CLASSES,
  });
});

/* 6. XSS escaping checks on both waiting status and artifact card */
test("XSS payloads are strictly escaped in waiting status and artifact card", () => {
  const xssTitle = '<img src=x onerror="alert(1)"> & "Tracker" \'v2\'';
  const xssSummary = "<script>alert('xss')</script> javascript:void(0)";
  const xssPath = 'a" onmouseover="alert(2)';

  const artHtml = renderArtifactCardHtml({
    title: xssTitle,
    summary: xssSummary,
    path: xssPath,
  });
  assertParity("xss-artifact-card", artHtml, {
    surface: "chat_thread",
    allowedClasses: ANTIGRAVITY_ARTIFACT_ALLOWED_CLASSES,
    xssPayloads: ["<script>", "<img ", 'onerror="alert(1)"', 'onmouseover="alert(2)"'],
  });
  const artText = extractTextContent(parseHtmlTree(artHtml));
  assert.ok(artText.includes(xssTitle), "Decoded text content preserves escaped title literally");
  assert.ok(artText.includes(xssSummary), "Decoded text content preserves escaped summary literally");

  const runHtml = renderWaitingStatusHtml({
    isRunning: true,
    toolSummary: '<script>evil()</script>"&\'',
    elapsed: "<b>9s</b>",
  });
  assertParity("xss-running-status", runHtml, {
    surface: "chat_thread",
    allowedClasses: ANTIGRAVITY_STATUS_ALLOWED_CLASSES,
    xssPayloads: ["<script>evil()</script>", "<b>9s</b>"],
  });
});

/* 7. Parity harness rejects invented classes and XSS */
test("assertParity rejects invented classes and raw script injection", () => {
  assert.throws(
    () =>
      assertParity("bad-invented-class", '<div class="csg-fake-pill">bad</div>', {
        surface: "chat_thread",
      }),
    /Invented class "csg-fake-pill" is forbidden/
  );

  assert.throws(
    () =>
      assertParity("bad-xss", '<div class="flex"><script>alert(1)</script></div>', {
        surface: "chat_thread",
      }),
    /Forbidden active tag <script>/
  );
});

/* 8. Compact binary ArrayBuffer encode/decode round-trip (zero JSON) */
test("binary status state encode/decode round-trips with exact field equality", () => {
  const cases = [
    {
      isRunning: false,
      compacting: false,
      timersRunning: 0,
      subagentsRunning: 0,
      tasksRunning: 0,
      activeGoals: 0,
      blockedSubagents: 0,
      waitingSubagents: 0,
      toolSummary: "",
      elapsed: "",
      statusSummary: "",
    },
    {
      isRunning: true,
      compacting: false,
      timersRunning: 2,
      subagentsRunning: 5,
      tasksRunning: 12,
      activeGoals: 3,
      blockedSubagents: 1,
      waitingSubagents: 4,
      toolSummary: "Running cargo test --workspace (UTF-8: cafe)",
      elapsed: "1m 24s",
      statusSummary: "Custom status summary",
    },
    {
      isRunning: false,
      compacting: true,
      timersRunning: 65535,
      subagentsRunning: 1024,
      tasksRunning: 2048,
      activeGoals: 7,
      blockedSubagents: 9,
      waitingSubagents: 11,
      toolSummary: "Inspecting <script>&\"' edge chars",
      elapsed: "0s",
      statusSummary: "",
    },
  ];

  for (const original of cases) {
    const buf = encodeBinaryStatusState(original);
    assert.ok(buf instanceof ArrayBuffer, "encodeBinaryStatusState returns ArrayBuffer");
    const decoded = decodeBinaryStatusState(buf);
    assert.deepEqual(decoded, original, "Round-tripped binary state matches exact fields");
    assert.equal(
      renderWaitingStatusHtml(decoded),
      renderWaitingStatusHtml(original),
      "Rendered HTML from decoded binary state matches original"
    );
  }

  /* Also accepts Uint8Array slice view */
  const buf = encodeBinaryStatusState(cases[1]);
  const view = new Uint8Array(buf);
  assert.deepEqual(decodeBinaryStatusState(view), cases[1]);

  /* Corrupt magic or truncated buffer throws */
  const badMagic = new Uint8Array(buf.slice(0));
  badMagic[0] = 0x00;
  assert.throws(() => decodeBinaryStatusState(badMagic), /Invalid binary status magic/);
  assert.throws(() => decodeBinaryStatusState(new ArrayBuffer(8)), /too short/);
});

console.log(`test_chat_status_card: ${passed}/${passed} passed`);
