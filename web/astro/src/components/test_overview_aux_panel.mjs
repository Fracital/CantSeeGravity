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
  decodeBinaryOverviewAuxState,
  encodeBinaryOverviewAuxState,
  normalizeOverviewAuxState,
  renderAuxLauncherPaneHtml,
  renderAuxSidePanelShellHtml,
  renderAuxToggleButtonHtml,
  renderOverviewPanelHtml,
} from "./overview_aux_panel.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* Verbatim Antigravity 2.43.1 classes from main.js (Hqe, pGe, $Fe, Cqe) and chat_thread.html */
const OVERVIEW_ALLOWED_CLASSES = [
  "agy-hover-label",
  "agy-hover-row",
  "agy-hover-actions",
  "origin-top-right",
  "top-2",
  "right-2",
  "max-h-[calc(100%-1rem)]",
  "shadow-md",
  "flex-auto",
  "pt-1",
  "pb-px",
  "pb-1",
  "px-1",
  "px-2",
  "px-2.5",
  "pl-2",
  "pl-4",
  "pr-1.5",
  "pr-2",
  "py-1.5",
  "py-0.5",
  "my-1",
  "-my-1",
  "p-1",
  "h-5",
  "w-5",
  "h-4",
  "w-4",
  "h-0",
  "w-0",
  "h-px",
  "min-h-[calc(1lh+0.75rem)]",
  "min-h-7",
  "min-w-[180px]",
  "min-w-[200px]",
  "max-w-xl",
  "max-w-[60%]",
  "gap-0.5",
  "gap-1.5",
  "gap-2",
  "gap-4",
  "divide-y",
  "divide-border",
  "border-0",
  "border-none",
  "bg-border",
  "bg-muted",
  "bg-current",
  "hover:bg-border/50",
  "hover:bg-muted",
  "hover:text-secondary-foreground",
  "focus-visible:ring-1",
  "focus-visible:ring-ring",
  "focus-visible:bg-secondary",
  "focus-visible:text-foreground",
  "has-[:focus-visible]:bg-secondary",
  "has-[:focus-visible]:text-foreground",
  "has-[:focus-visible]:opacity-100",
  "group-hover:text-secondary-foreground",
  "group-hover:opacity-100",
  "group-focus-visible:opacity-100",
  "group-focus-within:opacity-100",
  "group-has-[:focus-visible]:opacity-100",
  "focus-within:opacity-100",
  "transition-opacity",
  "transition-transform",
  "transition-[color,opacity,transform]",
  "duration-150",
  "rotate-90",
  "opacity-45",
  "opacity-50",
  "opacity-60",
  "opacity-70",
  "opacity-0",
  "opacity-75",
  "invisible",
  "text-[10px]",
  "text-green-500",
  "text-red-500",
  "tabular-nums",
  "leading-none",
  "font-mono",
  "text-left",
  "place-content-center",
  "pointer-coarse:-my-2",
  "pointer-coarse:h-7",
  "pointer-coarse:w-7",
  "z-10",
  "z-30",
  "top-0",
  "bottom-0",
  "right-0",
  "rounded-r-lg",
  "rounded-md",
  "rounded-xl",
  "border-border",
  "bg-card",
  "overflow-y-auto",
  "text-xs",
  "text-sm",
  "placeholder:text-muted-foreground",
  "focus:border-primary",
  "py-[5px]",
  "pl-9",
  "pr-9",
  "pr-3",
  "px-3",
  "pt-2",
  "pt-3",
  "pb-5",
  "left-3",
  "right-1",
  "top-1/2",
  "-translate-y-1/2",
  "h-8",
  "w-8",
  "cursor-default",
  "basis-0",
];

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

/* 1. Verify live_rip/aux_panel.html loads cleanly and contains verbatim anchors */
test("live_rip aux_panel surface loads with verbatim split, strip, and toggle anchors", () => {
  const ref = loadLiveRipSurface("aux_panel");
  assert.ok(ref.html.length > 1000, "aux_panel.html should be non-empty");
  assert.ok(ref.testidSet.has("aux-pane-split"), "aux_panel reference includes aux-pane-split");
  assert.ok(ref.testidSet.has("side-panel-tab-strip-scroller"), "aux_panel reference includes side-panel-tab-strip-scroller");
  assert.ok(ref.testidSet.has("toggle-aux-sidebar"), "aux_panel reference includes toggle-aux-sidebar");
  assert.ok(ref.html.includes('data-aux-pane-open="false"'), "aux_panel.html has data-aux-pane-open");
  assert.ok(ref.html.includes('data-side-panel-strip="true"'), "aux_panel.html has data-side-panel-strip");
  assert.ok(ref.html.includes('data-active-tab-id="newTab__empty"'), "aux_panel.html has newTab__empty");
  assert.ok(ref.html.includes('data-side-panel-body="true"'), "aux_panel.html has data-side-panel-body");
});

/* 2. Zero JSON.parse / JSON.stringify in overview_aux_panel.mjs source */
test("overview_aux_panel.mjs contains zero JSON.parse or JSON.stringify calls", () => {
  const src = fs.readFileSync(path.join(__dirname, "overview_aux_panel.mjs"), "utf8");
  assert.ok(!/\bJSON\.parse\b/.test(src), "No JSON.parse allowed in hot path");
  assert.ok(!/\bJSON\.stringify\b/.test(src), "No JSON.stringify allowed in hot path");
});

/* 3. Verbatim Aux toggle button and empty/closed side-panel shell match aux_panel.html */
test("renderAuxToggleButtonHtml and empty renderAuxSidePanelShellHtml match aux_panel.html", () => {
  const toggleHtml = renderAuxToggleButtonHtml(false);
  assertParity("aux-toggle-button", toggleHtml, {
    surface: "aux_panel",
    expectedRootTag: "button",
    exactTagHierarchy: ["button", "button>span", "button>span>span", "button>span>span>svg", "button>span>span>svg>path"],
    requiredTestids: ["toggle-aux-sidebar"],
    referenceTestids: ["toggle-aux-sidebar"],
    referenceHtmlContains: ['data-testid="toggle-aux-sidebar"', 'aria-label="Toggle Side Panel"'],
  });
  assert.ok(toggleHtml.includes('aria-expanded="false"'));
  assert.ok(renderAuxToggleButtonHtml(true).includes('aria-expanded="true"'));

  const emptyShellHtml = renderAuxSidePanelShellHtml({ auxOpen: false, launcherMode: "home" });
  const shellReport = assertParity("aux-shell-empty", emptyShellHtml, {
    surface: "aux_panel",
    expectedRootTag: "div",
    requiredTestids: [
      "side-panel-tab-strip-scroller",
      "side-panel-new-tab-view",
      "new-tab-search-input",
      "new-tab-card-open-file",
      "new-tab-card-new-terminal",
      "new-tab-card-extensions",
    ],
    referenceTestids: ["side-panel-tab-strip-scroller"],
    referenceHtmlContains: [
      'data-side-panel-focus-scope="true"',
      'data-side-panel-strip="true"',
      'data-side-panel-body="true"',
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(emptyShellHtml.includes('data-aux-pane-open="false"'));
  assert.ok(emptyShellHtml.includes('data-active-tab-id="newTab__empty"'));
  assert.ok(shellReport.textContent.includes("Open File"));
  assert.ok(shellReport.textContent.includes("Terminal"));
  assert.ok(shellReport.textContent.includes("Plugins"));
});

/* 4. Overview pane empty state */
test("renderOverviewPanelHtml empty state renders core nav rows and empty placeholders", () => {
  const html = renderOverviewPanelHtml({ overviewOpen: true });
  const report = assertParity("overview-empty", html, {
    surface: "aux_panel",
    extraSurfaces: ["chat_thread"],
    expectedRootTag: "div",
    requiredTestids: [
      "overview-panel-host",
      "overview-panel-settled-sentinel",
      "overview-panel-host-gutter",
      "overview-panel",
      "overview-panel-customize-trigger",
      "overview-panel-row-review",
      "overview-panel-row-review-detail",
      "overview-panel-row-files",
      "overview-panel-row-terminal",
      "overview-panel-row-plugins",
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(report.textContent.includes("Overview"));
  assert.ok(report.textContent.includes("No active subagents"));
  assert.ok(report.textContent.includes("No background tasks"));
  assert.ok(!html.includes('data-overview-goals-section="true"'), "Empty goals section is omitted");
  assert.ok(!html.includes('data-overview-artifacts-section="true"'), "Empty artifacts section is omitted");
  assert.ok(!html.includes('data-testid="overview-panel-row-review-diff-stats"'), "Zero diff stats omitted");
});

/* 5. Overview pane active state (Review +N/-N, Subagents, Customize & Plugins menus) */
test("renderOverviewPanelHtml active state renders Review +N/-N, subagent spinner, and menus", () => {
  const html = renderOverviewPanelHtml({
    overviewOpen: true,
    customizeOpen: true,
    pluginsOpen: true,
    review: { additions: 128, deletions: 43 },
    plugins: [{ id: "custom-preview", title: "Preview Bridge", auxKind: "Preview" }],
    subagents: [
      { id: "sub-1", title: "astro-overview-aux", state: "running" },
      { id: "sub-2", title: "Swarm Worker (verifier)", state: "waiting" },
    ],
    subagentsTotal: 5,
    subagentsExpanded: true,
  });
  const report = assertParity("overview-active", html, {
    surface: "aux_panel",
    extraSurfaces: ["chat_thread"],
    expectedRootTag: "div",
    requiredTestids: [
      "overview-panel-row-review-diff-stats",
      "subagent-node",
      "status-loading-spinner",
      "subagent-stop",
      "plugins-submenu-item",
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(html.includes('<span aria-hidden="true" class="text-green-500">+128</span>'));
  assert.ok(html.includes('<span aria-hidden="true" class="text-red-500">-43</span>'));
  assert.ok(report.textContent.includes("Swarm Worker (astro-overview-aux)"));
  assert.ok(report.textContent.includes("Swarm Worker (verifier)"));
  assert.ok(report.textContent.includes("Preview Bridge"));
  assert.ok(report.textContent.includes("Manage Plugins"));
  assert.ok(report.textContent.includes("See all"));
});

/* 6. Overview pane cron background tasks, goals, and artifacts state */
test("renderOverviewPanelHtml renders cron background tasks, goals, and artifacts", () => {
  const html = renderOverviewPanelHtml({
    overviewOpen: true,
    tasksExpanded: true,
    showAllTasks: true,
    goalsExpanded: true,
    showAllGoals: true,
    artifactsExpanded: true,
    backgroundTasks: [
      { id: "cron-1", label: "Daily digest", kind: "cron", status: "scheduled", cronLabel: "0 9 * * *" },
      { id: "cron-2", label: "Policer watchdog", kind: "cron", status: "running", cronLabel: "*/5 * * * *", remainingSec: 45 },
      { id: "cmd-1", label: "node test_overview_aux_panel.mjs", kind: "command", status: "running", remainingSec: 12 },
    ],
    goals: [
      { id: "g-done", text: "Completed goal", active: false },
      { id: "g-active", text: "Ship Astro overview and aux pane", active: true },
    ],
    artifacts: [
      { id: "art-1", title: "Implementation Plan", uri: "docs/plan.md", summary: "Astro rewrite plan" },
      { id: "art-2", title: "Walkthrough", uri: "docs/walkthrough.md" },
    ],
  });
  const report = assertParity("overview-cron-goals-artifacts", html, {
    surface: "aux_panel",
    extraSurfaces: ["chat_thread"],
    expectedRootTag: "div",
    requiredTestids: [
      "background-task-row",
      "task-cron-label",
      "task-deadline-remaining",
      "overview-goals-body",
      "accumulated-item-all_goals",
      "artifact-row",
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(report.textContent.includes("0 9 * * *"));
  assert.ok(report.textContent.includes("*/5 * * * *"));
  assert.ok(report.textContent.includes("45s left"));
  assert.ok(report.textContent.includes("12s left"));
  assert.ok(report.textContent.includes("Ship Astro overview and aux pane"));
  assert.ok(report.textContent.includes("Implementation Plan"));
  /* Active goals are sorted before completed goals */
  const activePos = html.indexOf('data-goal-id="g-active"');
  const donePos = html.indexOf('data-goal-id="g-done"');
  assert.ok(activePos > 0 && donePos > activePos, "Active goals must sort before completed goals");
});

/* 7. Aux launcher/search pane: pill Search autofocus, Plugins with NO extra > chevron, Review & Side Question */
test("renderAuxLauncherPaneHtml renders auto-focused pill Search, Plugins without chevron, and chat actions", () => {
  /* Home mode */
  const homeHtml = renderAuxLauncherPaneHtml({ launcherMode: "home", launcherAutoFocus: true });
  assertParity("aux-launcher-home", homeHtml, {
    surface: "aux_panel",
    expectedRootTag: "div",
    requiredTestids: [
      "side-panel-new-tab-view",
      "new-tab-search-input",
      "new-tab-card-open-file",
      "new-tab-card-new-terminal",
      "new-tab-card-extensions",
    ],
    requiredClasses: ["rounded-full"],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(homeHtml.includes('autofocus=""'), "Pill search input is auto-focused");
  assert.ok(!homeHtml.includes('data-testid="new-tab-card-review"'), "Home mode omits Review card");
  assert.ok(!homeHtml.includes('data-testid="new-tab-card-side-question"'), "Home mode omits Side Question card");

  /* Verify Plugins button has NO extra > chevron (only 1 SVG icon, no chevron path) */
  const homeTree = parseHtmlTree(homeHtml);
  const homeElems = collectElements(homeTree);
  const pluginsBtnEntry = homeElems.find((e) => e.node.testid === "new-tab-card-extensions");
  assert.ok(pluginsBtnEntry, "Plugins button exists");
  const pluginsDescendants = collectElements(pluginsBtnEntry.node);
  const pluginsSvgs = pluginsDescendants.filter((e) => e.node.tag === "svg");
  assert.equal(pluginsSvgs.length, 1, "Plugins card must have exactly 1 icon SVG and NO extra > chevron");

  /* Chat mode with Review +N/-N and Side Question */
  const chatHtml = renderAuxLauncherPaneHtml({
    launcherMode: "chat",
    launcherHasSteps: false,
    review: { additions: 9, deletions: 2 },
  });
  assertParity("aux-launcher-chat", chatHtml, {
    surface: "aux_panel",
    expectedRootTag: "div",
    requiredTestids: [
      "new-tab-card-open-file",
      "new-tab-card-new-terminal",
      "new-tab-card-extensions",
      "new-tab-card-review",
      "new-tab-card-side-question",
      "overview-panel-row-review-diff-stats",
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(chatHtml.includes('data-testid="new-tab-card-side-question" data-aux-action="SideQuestion" aria-disabled="true"'));

  /* Search query mode */
  const searchHtml = renderAuxLauncherPaneHtml({
    launcherMode: "chat",
    searchQuery: "term",
    activeSearchIndex: 0,
    searchResults: [
      { key: "file__1", group: "Files", label: "terminal.js", detail: "web/ui/terminal/terminal.js" },
      { key: "file__2", group: "Files", label: "README.md", detail: "README.md" },
    ],
  });
  const searchReport = assertParity("aux-launcher-search", searchHtml, {
    surface: "aux_panel",
    expectedRootTag: "div",
    requiredTestids: [
      "new-tab-search-input",
      "new-tab-search-clear",
      "new-tab-group-Actions",
      "new-tab-result-action__new-terminal",
      "new-tab-group-Files",
      "new-tab-result-file__1",
    ],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
  assert.ok(searchReport.textContent.includes("Terminal"));
  assert.ok(searchReport.textContent.includes("terminal.js"));
  assert.ok(!searchHtml.includes("new-tab-result-file__2"), "Non-matching result is filtered out");

  /* Empty search result */
  const emptySearchHtml = renderAuxLauncherPaneHtml({
    launcherMode: "home",
    searchQuery: "zzz-no-match",
  });
  assertParity("aux-launcher-search-empty", emptySearchHtml, {
    surface: "aux_panel",
    requiredTestids: ["new-tab-search-clear", "new-tab-search-empty"],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
  });
});

/* 8. Strict XSS escaping across both Overview pane and Aux launcher/search pane */
test("XSS payloads are strictly escaped in Overview and Aux launcher HTML", () => {
  const xssScript = '<script>alert("xss")</script>';
  const xssImg = '<img src=x onerror="alert(1)">';
  const xssAttr = '" onmouseover="alert(2)';

  const xssState = {
    overviewOpen: true,
    auxOpen: true,
    pluginsOpen: true,
    tasksExpanded: true,
    goalsExpanded: true,
    artifactsExpanded: true,
    launcherMode: "chat",
    reviewDetail: xssScript,
    plugins: [{ id: `p-${xssAttr}`, title: xssImg, auxKind: xssAttr }],
    subagents: [{ id: `s-${xssAttr}`, title: xssScript, state: "running" }],
    backgroundTasks: [{ id: `t-${xssAttr}`, label: xssImg, kind: "cron", status: "scheduled", cronLabel: xssScript }],
    goals: [{ id: `g-${xssAttr}`, text: xssScript, active: true }],
    artifacts: [{ id: `a-${xssAttr}`, title: xssImg, uri: `javascript:alert(1)/${xssAttr}` }],
    searchQuery: xssScript,
    searchResults: [{ key: `k-${xssAttr}`, group: xssImg, label: xssScript, detail: xssImg }],
  };

  const overviewHtml = renderOverviewPanelHtml(xssState);
  assertParity("xss-overview", overviewHtml, {
    surface: "aux_panel",
    extraSurfaces: ["chat_thread"],
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
    xssPayloads: [xssScript, xssImg, 'onmouseover="alert(2)"', 'onerror="alert(1)"'],
  });
  const ovText = extractTextContent(parseHtmlTree(overviewHtml));
  assert.ok(ovText.includes(xssScript), "Escaped script payload preserved as literal text");

  const auxHtml = renderAuxSidePanelShellHtml(xssState);
  assertParity("xss-aux-launcher", auxHtml, {
    surface: "aux_panel",
    allowedClasses: OVERVIEW_ALLOWED_CLASSES,
    xssPayloads: [xssScript, xssImg, 'onmouseover="alert(2)"', 'onerror="alert(1)"'],
  });
});

/* 9. Compact binary ArrayBuffer/DataView state codec round-trip across all states */
test("binary overview/aux codec round-trips empty, active, cron/artifacts, and XSS states", () => {
  const cases = [
    {},
    {
      overviewOpen: true,
      auxOpen: true,
      customizeOpen: true,
      pluginsOpen: true,
      subagentsExpanded: false,
      tasksExpanded: true,
      goalsExpanded: true,
      artifactsExpanded: false,
      showAllSubagents: true,
      showAllTasks: false,
      showAllGoals: true,
      showAllArtifacts: true,
      visibleSections: {
        review: true,
        files: false,
        terminal: true,
        plugins: true,
        subagents: true,
        backgroundTasks: true,
        goals: false,
        artifacts: true,
      },
      review: { additions: 512, deletions: 89 },
      reviewDetail: "",
      activeTabId: "newTab__empty",
      launcherMode: "chat",
      launcherAutoFocus: true,
      launcherHasSteps: false,
      searchQuery: "cron",
      activeSearchIndex: 1,
      plugins: [{ id: "swarm", title: "Swarm", auxKind: "Swarm" }],
      subagents: [
        { id: "w-1", title: "astro-overview-aux", state: "running" },
        { id: "w-2", title: "verifier", state: "waiting" },
      ],
      subagentsTotal: 4,
      backgroundTasks: [
        { id: "cron-9", label: "Morning check (UTF-8: cafe)", kind: "cron", status: "scheduled", cronLabel: "0 9 * * *" },
        { id: "cmd-7", label: "node test.mjs", kind: "command", status: "running", remainingSec: 95 },
      ],
      backgroundTasksTotal: 3,
      goals: [
        { id: "goal-1", text: "Complete Astro rewrite", active: true },
        { id: "goal-2", text: "Verify parity", active: false },
      ],
      artifacts: [
        { id: "art-1", title: "Walkthrough", uri: "docs/walkthrough.md", summary: "Summary text" },
      ],
      searchResults: [
        { key: "bgtask__cron-9", group: "Background Tasks", label: "Morning check", detail: "0 9 * * *" },
      ],
    },
    {
      overviewOpen: false,
      auxOpen: true,
      launcherMode: "home",
      searchQuery: '<script>"&\'</script>',
      goals: [{ id: "g-xss", text: '<img src=x onerror="alert(1)">', active: true }],
    },
  ];

  for (const input of cases) {
    const normalized = normalizeOverviewAuxState(input);
    const buf = encodeBinaryOverviewAuxState(input);
    assert.ok(buf instanceof ArrayBuffer, "encodeBinaryOverviewAuxState returns ArrayBuffer");
    const decoded = decodeBinaryOverviewAuxState(buf);
    assert.deepEqual(decoded, normalized, "Binary round-trip matches normalized state exactly");
    assert.equal(
      renderOverviewPanelHtml(decoded),
      renderOverviewPanelHtml(normalized),
      "Overview HTML from decoded binary matches original"
    );
    assert.equal(
      renderAuxSidePanelShellHtml(decoded),
      renderAuxSidePanelShellHtml(normalized),
      "Aux shell HTML from decoded binary matches original"
    );
  }

  /* Accepts Uint8Array view */
  const buf = encodeBinaryOverviewAuxState(cases[1]);
  assert.deepEqual(decodeBinaryOverviewAuxState(new Uint8Array(buf)), normalizeOverviewAuxState(cases[1]));

  /* Rejects invalid magic, unsupported version, and truncated buffers */
  const badMagic = new Uint8Array(buf.slice(0));
  badMagic[0] = 0x00;
  assert.throws(() => decodeBinaryOverviewAuxState(badMagic), /Invalid binary overview\/aux magic/);

  const badVer = new Uint8Array(buf.slice(0));
  badVer[4] = 99;
  assert.throws(() => decodeBinaryOverviewAuxState(badVer), /Unsupported binary overview\/aux version/);

  assert.throws(() => decodeBinaryOverviewAuxState(new ArrayBuffer(10)), /too short/);
  assert.throws(() => decodeBinaryOverviewAuxState(buf.slice(0, buf.byteLength - 3)), /Truncated/);
});

console.log(`test_overview_aux_panel: ${passed}/${passed} passed`);
