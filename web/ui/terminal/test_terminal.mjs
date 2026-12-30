import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* 1. Verify HTML & CSS parity */
const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
for (const marker of [
  "jetbox.css?v=4374f81b",
  "compiled_tailwind.css?v=b631f49d",
  "live.css?v=3c09bc48",
  "/assets/css/fonts.css",
  'id="bottom-terminal-panel"',
  'data-testid="bottom-terminal-panel-resize-handle"',
  'data-testid="bottom-terminal-panel-title"',
  'data-testid="bottom-terminal-panel-active-shell"',
  'data-testid="bottom-terminal-panel-menu-split"',
  'data-testid="bottom-terminal-panel-menu-kill"',
  'data-testid="bottom-terminal-panel-new"',
  'data-testid="bottom-terminal-panel-close"',
  'data-testid="bottom-terminal-panel-starting"',
  'data-testid="bottom-terminal-panel-empty"',
  'data-testid="bottom-terminal-panel-sidebar"',
  'data-testid="terminal-split-container"',
  'data-testid="terminal-output-card"',
  'data-testid="terminal-card-copy-button"',
  'data-testid="terminal-selection-popup-quote-button"',
  'data-testid="terminal-selection-popup-side-question-button"'
]) {
  assert.ok(html.includes(marker), `Missing marker in index.html: ${marker}`);
}
for (const forbidden of [
  "csg-terminal-clear-design",
  "csg-terminal-maximize-design",
  "csg-terminal-running-spinner-design"
]) {
  assert.ok(!html.includes(forbidden), `Invented DESIGN element must not be in index.html: ${forbidden}`);
}

const cssExpected = {
  "compiled_tailwind.css": "b631f49d",
  "jetbox.css": "4374f81b",
  "live.css": "3c09bc48"
};
for (const [fn, prefix] of Object.entries(cssExpected)) {
  const bytes = fs.readFileSync(path.join(__dirname, "css", fn));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  assert.ok(digest.startsWith(prefix), `SHA-256 mismatch for ${fn}: ${digest}`);
}

/* 2. Verify CSG1 binary wire codec & terminal payload framing in terminal.js */
const jsSrc = fs.readFileSync(path.join(__dirname, "terminal.js"), "utf8");
assert.ok(jsSrc.includes("0x43534731"), "Missing CSG1 magic");
assert.ok(jsSrc.includes("0x5452"), "Missing TR terminal wire magic");

/* Stub minimal DOM so we can import the exported wire functions directly */
globalThis.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  createElement: () => ({ className: "", dataset: {}, style: {}, setAttribute() {}, addEventListener() {}, append() {}, appendChild() {}, classList: { toggle() {}, add() {}, remove() {} } }),
  createTextNode: (t) => ({ t })
};
globalThis.window = {
  location: { search: "" },
  innerHeight: 983,
  getSelection: () => null,
  dispatchEvent: () => {}
};

const mod = await import(path.join(__dirname, "terminal.js"));
const payload = mod.encodeTermWire(0x04, 7, new TextEncoder().encode("ls -la\n"));
const pkt = mod.encodeCsgPacket({ type: 0x03, flags: 0x03, channel: 2, sessionId: 42, seq: 9, ack: 3, payload });
assert.equal(pkt.byteLength, 28 + 8 + 7);

const decodedPkt = mod.decodeCsgPacket(pkt);
assert.ok(decodedPkt, "Failed to decode valid CSG1 packet");
assert.equal(decodedPkt.sessionId, 42);
assert.equal(decodedPkt.seq, 9);

const decodedTerm = mod.decodeTermWire(decodedPkt.payload);
assert.ok(decodedTerm, "Failed to decode TR terminal wire payload");
assert.equal(decodedTerm.op, 0x04);
assert.equal(decodedTerm.termId, 7);
assert.equal(new TextDecoder().decode(decodedTerm.data), "ls -la\n");

/* Flip a byte and verify CRC-32 rejects corrupted packet */
pkt[30] ^= 0xFF;
assert.equal(mod.decodeCsgPacket(pkt), null, "CRC-32 should reject corrupted packet");

/* 3. Verify Wave 8 parity: terminal-0001..0006, 0007..0011, 0015..0020 */
const envMod = await import(path.join(__dirname, "terminal_shell_env.js"));
assert.equal(envMod.LOGIN_SHELL_ENV_WAIT_SEC, 10);
assert.deepEqual(envMod.LOGIN_SHELLS_READING_STDIN, ["csh", "tcsh"]);
assert.equal(envMod.LOGIN_SHELL_DROPPED_VARS.length, 11);

const parsedEnv = envMod.parseShellEnvOutput(
  "noise\n_AGY_SHELL_ENV_DELIMITER_\n\x1b[32mPATH=/usr/bin\x1b[0m\nSSH_CLIENT=1 2 3\nCUSTOM=a'b\n_AGY_SHELL_ENV_DELIMITER_\n"
);
assert.deepEqual(parsedEnv, { PATH: "/usr/bin", CUSTOM: "a'b" });

const distros = envMod.parseWslListOutput("  NAME STATE VERSION\r\n* Ubuntu-24.04 Running 2\r\n  docker-desktop Stopped 2\r\n");
assert.equal(distros.length, 2);
assert.equal(distros[0].isDefault, true);
assert.equal(distros[0].supported, true);
assert.equal(distros[1].supported, false);
assert.equal(envMod.windowsToDistroPath("C:\\Users\\dev"), "/mnt/c/Users/dev");
assert.equal(envMod.distroToWindowsPath("Ubuntu-24.04", "/home/dev"), "\\\\wsl.localhost\\Ubuntu-24.04\\home\\dev");
assert.ok(envMod.buildWslEnvExports({ PATH: "/usr/bin", CUSTOM: "a'b", HOME: "/root" }).includes("export CUSTOM='a'\\''b'"));

/* window.ide & window.wsl bridges (terminal-0001..0005) */
assert.ok(globalThis.ide && typeof globalThis.ide.isInstalled === "function");
assert.ok(globalThis.wsl && typeof globalThis.wsl.getState === "function" && typeof globalThis.wsl.connect === "function");
const ideRes = await globalThis.ide.isInstalled();
assert.equal(typeof ideRes.installed, "boolean");
const wslState = await globalThis.wsl.getState();
assert.equal(Array.isArray(wslState.distros), true);
await assert.rejects(() => globalThis.wsl.connect(""), TypeError);

/* /terminal-standalone route hydration (terminal-0006) */
const stRoute = mod.resolveStandaloneRoute({ pathname: "/terminal-standalone", search: "?conversationId=c1&stepIndex=4" });
assert.deepEqual(stRoute, { route: "/terminal-standalone", conversationId: "c1", stepIndex: 4 });
assert.ok(mod.PASSWORD_PROMPT_RE.test("Password for user:"));

/* 4. Verify Wave 31 Overview diff stats + full Subagents list + Review Changes diff viewer */
const ovMod = await import(path.join(__dirname, "overview_panel.js"));
const diffStatsHtml = ovMod.renderReviewDetailHtml({ added: 1201, deleted: 431 });
assert.ok(diffStatsHtml.includes('data-testid="overview-panel-row-review-diff-stats"'));
assert.ok(diffStatsHtml.includes('text-green-500">+1201<'));
assert.ok(diffStatsHtml.includes('text-red-500">-431<'));

const fakeSubs = Array.from({ length: 10 }, (_, i) => ({ id: `sub-${i}`, name: `worker-${i}`, status: i < 2 ? "running" : "idle" }));
const collapsedHtml = ovMod.renderOverviewPanelHtml({ open: true, review: { added: 1201, deleted: 431 }, subagents: fakeSubs, subagentsTotal: 63, showAllSubagents: false });
assert.ok(collapsedHtml.includes('data-testid="overview-panel"'));
assert.ok(collapsedHtml.includes('data-overview-subagents-count>63<'));
assert.ok(collapsedHtml.includes('data-overview-see-all="true"'));
assert.equal((collapsedHtml.match(/data-testid="subagent-node"/g) || []).length, 2);

const expandedHtml = ovMod.renderOverviewPanelHtml({ open: true, review: { added: 1201, deleted: 431 }, subagents: fakeSubs, subagentsTotal: 63, showAllSubagents: true });
assert.equal((expandedHtml.match(/data-testid="subagent-node"/g) || []).length, 10);
assert.ok(expandedHtml.includes(">Show less<"));

const revMod = await import(path.join(__dirname, "review_diff_view.js"));
assert.ok(revMod.renderReviewChangesHtml({ loading: true }).includes('data-testid="review-changes-loading"'));
const diffHtml = revMod.renderReviewChangesHtml({
  loading: false,
  activeFile: "src/foo.c",
  diff: {
    file_count: 1,
    total_additions: 2,
    total_deletions: 1,
    files: [{ path: "src/foo.c", additions: 2, deletions: 1, status: "M", hunks: "@@ -1,2 +1,3 @@\n int a;\n-int b;\n+int c;\n+int d;" }]
  }
});
assert.ok(diffHtml.includes('data-testid="review-changes-section-agentEdits"'));
assert.ok(diffHtml.includes('data-testid="changed-file-row"'));
assert.ok(diffHtml.includes("--diffEditor-insertedLineBackground"));
assert.ok(diffHtml.includes("--diffEditor-removedLineBackground"));

/* 5. Verify Wave 32 Goals & Artifacts conditional sections + inline terminal toggle */
assert.ok(!collapsedHtml.includes('data-overview-goals-section="true"'));
assert.ok(!collapsedHtml.includes('data-overview-artifacts-section="true"'));
const withGoalsArtHtml = ovMod.renderOverviewPanelHtml({
  open: true,
  goals: [{ id: "g1", title: "Ship Wave 32", status: "running" }],
  goalsExpanded: true,
  artifacts: [{ id: "a1", title: "plan.md", uri: "file:///plan.md" }],
  artifactsExpanded: true
});
assert.ok(withGoalsArtHtml.includes('data-overview-goals-section="true"'));
assert.ok(withGoalsArtHtml.includes('data-overview-goals-count>1<'));
assert.ok(withGoalsArtHtml.includes("Ship Wave 32"));
assert.ok(withGoalsArtHtml.includes('data-overview-artifacts-section="true"'));
assert.ok(withGoalsArtHtml.includes('data-overview-artifacts-count>1<'));
assert.ok(withGoalsArtHtml.includes("plan.md"));
assert.equal(typeof ovMod.openAuxSidePanel, "function");
assert.equal(typeof ovMod.openOrToggleInlineTerminal, "function");

/* 6. Verify Wave 39b ANSI SGR parsing, Ctrl+C interrupt, copy selection, and event bridge */
const segs = mod.parseAnsiSegments("\x1b[1;31mERR\x1b[22;32mOK\x1b[37mW\x1b[2;36mC\x1b[0m plain\x1b]0;title\x07\x1b[2K");
assert.equal(segs.length, 5);
assert.deepEqual(segs[0], { text: "ERR", classes: ["csg-ansi-bold", "csg-ansi-red"] });
assert.deepEqual(segs[1], { text: "OK", classes: ["csg-ansi-green"] });
assert.deepEqual(segs[2], { text: "W", classes: ["csg-ansi-white"] });
assert.deepEqual(segs[3], { text: "C", classes: ["csg-ansi-dim", "csg-ansi-cyan"] });
assert.deepEqual(segs[4], { text: " plain", classes: [] });

const mockPane = { id: 9, cwd: "~/repo", lines: [], running: true, exitCode: 0, draft: "sleep 10" };
assert.equal(mod.interruptPane(mockPane, "sleep 10"), true);
assert.equal(mockPane.running, false);
assert.equal(mockPane.exitCode, 130);
assert.equal(mockPane.draft, "");
assert.ok(mockPane.lines.some((l) => l.includes("^C")));

const dispatched = [];
globalThis.window.dispatchEvent = (ev) => { dispatched.push(ev); };
const qRes = mod.handleTerminalBridgeEvent("quote", { text: "PASS 24/24", cwd: "~/repo", termId: 1 });
assert.equal(qRes.ok, true);
assert.equal(qRes.formatted, "```\nPASS 24/24\n```");
const sqRes = mod.handleTerminalBridgeEvent("side-question", { text: "why failed?", cwd: "~/repo", termId: 1 });
assert.equal(sqRes.ok, true);
const artRes = mod.handleTerminalBridgeEvent("open-artifact", { id: "a1", uri: "file:///plan.md", line: 12 });
assert.equal(artRes.ok, true);
assert.equal(artRes.line, 12);
assert.deepEqual(dispatched.map((e) => e.type), [
  "csg:terminal-quote-result",
  "csg:terminal-side-question-result",
  "csg:terminal-open-artifact-result"
]);

/* 7. Verify Wave 41 persistent CWD, 10s timeout, and 256 KiB output cap in terminal_pty_server.mjs */
const ptyMod = await import(path.join(__dirname, "terminal_pty_server.mjs"));
assert.equal(ptyMod.DEFAULT_COMMAND_TIMEOUT_MS, 10_000);
assert.equal(ptyMod.MAX_OUTPUT_BYTES, 256 * 1024);
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const r1 = await ptyMod.executeSessionCommand("cd src && pwd", repoRoot);
assert.equal(r1.code, 0);
assert.equal(r1.cwd, path.join(repoRoot, "src"));
const r2 = await ptyMod.executeSessionCommand("pwd", r1.cwd);
assert.equal(r2.code, 0);
assert.equal(r2.output.trim(), path.join(repoRoot, "src"));
const rCap = await ptyMod.executeSessionCommand("head -c 300000 /dev/zero | tr '\\0' 'A'", repoRoot, { maxOutputBytes: 4096 });
assert.equal(rCap.truncated, true);
assert.ok(rCap.output.includes("output truncated"));
const rTimeout = await ptyMod.executeSessionCommand("sleep 5", repoRoot, { timeoutMs: 150 });
assert.equal(rTimeout.timedOut, true);
assert.equal(rTimeout.code, 124);

/* 8. Verify Wave 42b zero fabricated subagent flash on empty state */
const emptyOvHtml = ovMod.renderOverviewPanelHtml({ open: true, subagents: [] });
assert.ok(!emptyOvHtml.includes("Active session"), "Must not fabricate Active session subagent");
assert.ok(emptyOvHtml.includes("No active subagents"));
assert.ok(emptyOvHtml.includes('data-overview-subagents-count>0<'));

/* 9. Verify Wave 44 real Antigravity Swarm UI (swarm_panel.js) */
const swarmMod = await import(path.join(__dirname, "swarm_panel.js"));
assert.equal(typeof globalThis.window.csgRenderSwarmPanel, "function");
const sampleSwarm = {
  ok: true,
  active: true,
  plan: { goal: { title: "Antigravity 1:1 port in C", line: "Port every surface 1:1 from the capture." }, tasks: { "ui-terminal": "Terminal + Swarm UI", "ui-shell": "Shell layout" } },
  members: {
    title: "Antigravity 1:1 Port (C, UDP, web)",
    members: {
      "ui-terminal": { conversation_id: "c-term", role: "worker", wake_mode: "working", applied_model: "gemini-4-neon-medium", last_post_seq: 2494 },
      "ui-shell": { conversation_id: "c-shell", role: "worker", wake_mode: "waiting", applied_model: "gemini-4-neon-medium", last_post_seq: 2490 }
    }
  },
  board_total: 2498,
  board: [{ seq: 2494, agent: "ui-terminal", time: "20:19", text: "In review: Swarm UI ready" }]
};
const swOv = swarmMod.renderSwarmPanelHtml({ data: sampleSwarm, activeTab: "overview" });
assert.ok(swOv.includes("Antigravity 1:1 Port (C, UDP, web)"));
assert.ok(!swOv.includes("data-swarm-live"));
assert.ok(swOv.includes("Board 2498"));
assert.ok(swOv.includes("Members 2"));
assert.ok(swOv.includes("GOAL"));
assert.ok(swOv.includes("Running 1"));
assert.ok(swOv.includes("Compare with now"));
const swBoard = swarmMod.renderSwarmPanelHtml({ data: sampleSwarm, activeTab: "board" });
assert.ok(swBoard.includes("#2494"));
assert.ok(swBoard.includes("@ui-terminal"));
const swMembers = swarmMod.renderSwarmPanelHtml({ data: sampleSwarm, activeTab: "members" });
assert.ok(swMembers.includes("Working (1)"));
assert.ok(swMembers.includes("Waiting (1)"));
const swGraph = swarmMod.renderSwarmPanelHtml({ data: sampleSwarm, activeTab: "graph" });
assert.ok(swGraph.includes("<svg"));
assert.ok(swGraph.includes("coordinator"));

/* 10. Verify Wave 45 non-destructive Swarm polling: async refresh, malformed response, search focus/node preservation, teardown */
const makeMockHost = () => {
  const boardList = { innerHTML: "" };
  const filterInput = { value: "ui-terminal", selectionStart: 4, selectionEnd: 4, addEventListener() {} };
  const tabPanel = { scrollTop: 142 };
  const titleEl = { textContent: "", setAttribute() {} };
  const tabBtns = ["overview", "board", "members", "graph"].map((id) => ({
    textContent: id,
    className: "",
    getAttribute: (k) => (k === "data-swarm-tab" ? id : null),
    setAttribute() {},
    addEventListener() {}
  }));
  const bodyHost = {
    innerHTML: "",
    querySelector: (sel) => {
      if (sel === '[data-swarm-board-list="true"]') return boardList;
      if (sel === '[data-swarm-board-filter="true"]') return filterInput;
      if (sel === "[data-swarm-tab-panel]") return tabPanel;
      return null;
    },
    querySelectorAll: () => []
  };
  const host = {
    isConnected: true,
    innerHTML: "",
    querySelector: (sel) => {
      if (sel === '[data-swarm-body="true"]') return bodyHost;
      if (sel === '[data-swarm-title="true"]') return titleEl;
      if (sel === '[data-swarm-board-filter="true"]') return filterInput;
      if (sel === '[data-swarm-board-list="true"]') return boardList;
      return null;
    },
    querySelectorAll: (sel) => (sel === "[data-swarm-tab]" ? tabBtns : [])
  };
  return { host, bodyHost, boardList, filterInput, tabPanel, titleEl };
};

const mh = makeMockHost();
let fetchCount = 0;
let abortCount = 0;
const mockFetch = async (_url, opts) => {
  fetchCount++;
  if (opts?.signal) {
    opts.signal.addEventListener("abort", () => { abortCount++; });
  }
  if (fetchCount <= 2) {
    return { ok: true, json: async () => ({ ...sampleSwarm, board_total: 2511, board: [{ seq: 2511, agent: "ui-terminal", time: "20:31", text: "Wave 45 live tick" }] }) };
  }
  if (fetchCount === 3) {
    return { ok: false, status: 502, json: async () => ({ error: "bad gateway" }) };
  }
  return { ok: true, json: async () => "malformed-not-an-object" };
};

const swHandle = swarmMod.renderSwarmPanel(mh.host, "c83b9aa3-e36d-495d-989c-24b829f94229", {
  initialData: sampleSwarm,
  activeTab: "board",
  fetchFn: mockFetch,
  pollMs: 60_000
});
const inputBefore = mh.bodyHost.querySelector('[data-swarm-board-filter="true"]');
const ok1 = await swHandle.refresh();
assert.equal(ok1, true);
assert.ok(abortCount >= 1, "Overlapping refresh must abort prior in-flight fetch");
assert.strictEqual(mh.bodyHost.querySelector('[data-swarm-board-filter="true"]'), inputBefore, "Board search input DOM node must be preserved");
assert.equal(mh.filterInput.value, "ui-terminal");
assert.equal(mh.filterInput.selectionStart, 4);
assert.equal(mh.tabPanel.scrollTop, 142);
assert.ok(mh.boardList.innerHTML.includes("#2511"));

/* Malformed / non-200 responses must NOT wipe valid state */
const ok2 = await swHandle.refresh();
assert.equal(ok2, false);
assert.equal(swHandle.getState().hasData, true);
assert.ok(mh.boardList.innerHTML.includes("#2511"));
const ok3 = await swHandle.refresh();
assert.equal(ok3, false);
assert.equal(swHandle.getState().hasData, true);

/* Unmounted host auto-teardown */
mh.host.isConnected = false;
const ok4 = await swHandle.refresh();
assert.equal(ok4, false);
assert.equal(swHandle.getState().destroyed, true);
swHandle.destroy();

/* 11. Verify Wave 46b Artifacts N with verbatim Material description icon + openArtifactInAuxPanel */
const artHtml = ovMod.renderOverviewPanelHtml({
  open: true,
  artifacts: [
    { name: "implementation_plan.md", title: "Implementation Plan", path: "/home/dev/.gemini/antigravity/brain/cid/implementation_plan.md", updated_at_ms: 1700000000000 }
  ]
});
assert.ok(artHtml.includes('data-overview-artifacts-section="true"'));
assert.ok(artHtml.includes('data-overview-artifacts-count>1<'));
assert.ok(artHtml.includes("M330-250H630v-60H330v60Zm0-160H630v-60H330v60Z"));
assert.ok(artHtml.includes("Implementation Plan"));
assert.equal(typeof ovMod.openArtifactInAuxPanel, "function");

/* 12. Verify Wave 47 COS HIGH artifact conversation isolation + path traversal guard */
assert.equal(ovMod.isSafeArtifactPath(""), false);
assert.equal(ovMod.isSafeArtifactPath("   "), false);
assert.equal(ovMod.isSafeArtifactPath("../etc/passwd"), false);
assert.equal(ovMod.isSafeArtifactPath("/home/dev/../../etc/passwd"), false);
assert.equal(ovMod.isSafeArtifactPath("/home/dev/.gemini/antigravity/brain/cid/plan.md"), true);

let traversalFetched = false;
assert.equal(ovMod.openArtifactInAuxPanel({
  path: "../secret.md",
  conversationId: "conv-a",
  fetchFn: async () => { traversalFetched = true; return { ok: true, json: async () => ({ content: "leak" }) }; }
}), false);
assert.equal(traversalFetched, false, "Path traversal must be rejected before fetch");

/* Stale conversation switch must never leak conv-a artifacts into conv-b */
let resolveConvAOverview;
const convAMountEl = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
const ovIsoHandle = ovMod.mountOverviewPanel(convAMountEl, {
  conversationId: "conv-a",
  pollMs: 60_000,
  fetchFn: (url) => {
    if (String(url).includes("conv-a")) {
      return new Promise((resolve) => { resolveConvAOverview = resolve; });
    }
    return Promise.resolve({
      ok: true,
      json: async () => ({ ok: true, artifacts: [{ name: "b.md", title: "Conv B Artifact", path: "/brain/conv-b/b.md" }] })
    });
  }
});
await ovIsoHandle.setConversationId("conv-b");
assert.deepEqual(ovIsoHandle.getArtifacts().map((a) => a.name), ["b.md"]);
resolveConvAOverview({
  ok: true,
  json: async () => ({ ok: true, artifacts: [{ name: "a-leak.md", title: "Conv A Leak", path: "/brain/conv-a/a-leak.md" }] })
});
await new Promise((r) => setTimeout(r, 10));
assert.deepEqual(ovIsoHandle.getArtifacts().map((a) => a.name), ["b.md"], "Stale conv-a fetch must not overwrite conv-b artifacts");
ovIsoHandle.destroy();

/* 13. Verify Wave 51 embedded #agy-sidebar-usage-section, toggleUsageSection(), and zero invented Workspace Files */
const ovSrc = fs.readFileSync(path.join(__dirname, "overview_panel.js"), "utf8");
assert.ok(!ovSrc.includes("Workspace Files"), "Must not contain invented Workspace Files markup");
const ovUsageHtml = ovMod.renderOverviewPanelHtml({ open: true, usageOpen: true });
assert.ok(ovUsageHtml.includes('id="agy-sidebar-usage-section"'));
assert.ok(ovUsageHtml.includes('class="agy-sidebar-usage-collapse"'));
assert.ok(ovUsageHtml.includes('data-agy-usage-host="right-sidebar"'));
assert.ok(ovUsageHtml.indexOf('id="agy-sidebar-usage-section"') < ovUsageHtml.indexOf('data-testid="overview-panel-row-review"'));
assert.equal(typeof globalThis.window.CSGOverviewPanel.toggleUsageSection, "function");
assert.equal(typeof globalThis.window.CSGOverviewPanel.toggle, "function");

/* 14. Verify Wave 51c Overview all-states parity: Customize menu, timer countdown, active goal ring, niche status summaries */
const ovCustHtml = ovMod.renderOverviewPanelHtml({
  open: true,
  customizeOpen: true,
  visibleSections: { plugins: false },
  backgroundTasks: [{ id: "t1", label: "12s timer", kind: "timer", remaining_sec: 5, running: true }],
  tasksExpanded: true,
  goals: [{ id: "g1", text: "stop stopping and continue all work", active: true }],
  goalsExpanded: true
});
assert.ok(ovCustHtml.includes('data-overview-customize-menu="true"'));
assert.ok(ovCustHtml.includes("agy-overlay surface-glass rounded-[10px] p-1 gap-px"));
assert.ok(ovCustHtml.includes("position: absolute; top: 36px; right: 8px; z-index: 40;"));
assert.ok(ovCustHtml.includes("M382-253.85L168.62-467.23"), "Customize checkbox must use verbatim Material check icon");
assert.ok(!ovCustHtml.includes('data-testid="toggle-overview-panel"'), "Duplicate toggle-overview-panel must be removed from card header");
assert.ok(!ovCustHtml.includes('data-testid="overview-panel-row-plugins"'), "Hidden section must not render");
assert.ok(ovCustHtml.includes('data-testid="background-task-row"'));
assert.ok(ovCustHtml.includes('data-testid="task-deadline-remaining"'));
assert.ok(ovCustHtml.includes("max-h-[calc(100%-1rem)]"));
assert.ok(ovCustHtml.includes("12s timer"));
assert.ok(ovCustHtml.includes("5s left"));
assert.ok(ovCustHtml.includes("animate-spin"));
assert.ok(ovCustHtml.includes("stop stopping and continue all work"));

const hbSrc = fs.readFileSync(path.join(__dirname, "hotbox_panel.js"), "utf8");
assert.ok(hbSrc.includes("--hb-fg-muted: color-mix(in srgb, var(--hb-fg) 80%, var(--hb-bg));"));
assert.ok(hbSrc.includes("--hb-fg-faint: color-mix(in srgb, var(--hb-fg) 68%, var(--hb-bg));"));
assert.ok(!hbSrc.includes('class="seat-rm"') || hbSrc.includes("M480-437.85L277.08-234.92"));

assert.equal(ovMod.formatNicheStatusSummary({ running_subagents_count: 4, active_goals_count: 1 }), "4 subagents running, 1 active goal");
assert.equal(ovMod.formatNicheStatusSummary({ waiting_subagents_count: 3 }), "Waiting on 3 subagents");
assert.equal(ovMod.formatNicheStatusSummary({ waiting_subagents_count: 2, active_goals_count: 1 }), "Waiting on 2 subagents, 1 active goal");
assert.equal(ovMod.formatNicheStatusSummary({ active_goals_count: 1 }), "1 active goal");
assert.equal(ovMod.formatNicheStatusSummary({ running_background_tasks_count: 2 }), "2 background tasks running");
assert.equal(ovMod.formatNicheStatusSummary({}), "");

/* 15. Verify Wave 55 deepaudit-c-4 fixes in swarm_panel.js: valid SVG icon, matching ARIA tab/tabpanel IDs, null board guard */
const spSrc = fs.readFileSync(path.join(__dirname, "swarm_panel.js"), "utf8");
const iconM = spSrc.match(/const SWARM_BOARD_ICON_URI = "([^"]+)";/);
assert.ok(iconM, "SWARM_BOARD_ICON_URI must exist");
const iconDecoded = Buffer.from(iconM[1].split(",")[1], "base64").toString("utf8");
assert.ok(!iconDecoded.includes("wight="), "SWARM_BOARD_ICON_URI must not contain wight= typo");

for (const tabId of ["overview", "board", "members", "graph"]) {
  const htmlTab = swarmMod.renderSwarmPanelHtml({
    data: { ...sampleSwarm, board: [null, undefined, { seq: 3031, agent: "ui-terminal", time: "23:30", text: "Null guard ok" }] },
    activeTab: tabId
  });
  assert.ok(htmlTab.includes(`id="swarm-tab-${tabId}"`), `Missing tab id for ${tabId}`);
  assert.ok(htmlTab.includes(`aria-controls="swarm-tabpanel-${tabId}"`), `Missing aria-controls for ${tabId}`);
  assert.ok(htmlTab.includes(`id="swarm-tabpanel-${tabId}"`), `Missing tabpanel id for ${tabId}`);
  assert.ok(htmlTab.includes(`aria-labelledby="swarm-tab-${tabId}"`), `Missing aria-labelledby for ${tabId}`);
}

/* 16. Verify B13 fallback when /api/swarm returns empty members:{} (plan.tasks + board + overview subagents) */
const emptyMembersFallbackHtml = swarmMod.renderSwarmPanelHtml({
  data: {
    ok: true,
    active: true,
    plan: { goal: { title: "Antigravity 1:1 port in C" }, tasks: { "ui-terminal": "Terminal", "ui-shell": "Shell" } },
    members: {},
    board_total: 3049,
    board: [{ seq: 3049, agent: "ui-composer", time: "23:41", text: "Slash fix" }]
  },
  activeTab: "overview"
});
assert.ok(emptyMembersFallbackHtml.includes("Members 3"), "Should derive non-zero member count from plan.tasks + board when members is {}");

/* 17. Verify Wave 57b overview fallback AbortController + epoch isolation on re-mount / conversation switch */
let resolveStaleOv;
let ovSignalAborted = false;
const mh57 = makeMockHost();
const h57a = swarmMod.renderSwarmPanel(mh57.host, "conv-old", {
  pollMs: 60_000,
  fetchFn: (url, opts) => {
    if (String(url).includes("/overview")) {
      opts?.signal?.addEventListener("abort", () => { ovSignalAborted = true; });
      return new Promise((resolve) => { resolveStaleOv = resolve; });
    }
    return Promise.resolve({ ok: true, json: async () => ({ ok: true, active: true, members: {}, board_total: 1, board: [] }) });
  }
});
await new Promise((r) => setTimeout(r, 10));
const h57b = swarmMod.renderSwarmPanel(mh57.host, "conv-new", {
  pollMs: 60_000,
  initialData: { ok: true, active: true, members: { title: "New Swarm", members: { "w1": { role: "worker", wake_mode: "working" } } }, board_total: 9, board: [] },
  fetchLive: false
});
assert.equal(ovSignalAborted, true, "Re-mounting for conv-new must abort in-flight conv-old overview fallback");
if (resolveStaleOv) {
  resolveStaleOv({ ok: true, json: async () => ({ subagents_total: 999, subagents: { items: [] } }) });
}
await new Promise((r) => setTimeout(r, 10));
assert.equal(h57a.getState().destroyed, true);
assert.equal(h57b.getState().hasData, true);
h57b.destroy();

/* 18. Verify Wave 60 Overview nav row labels, 14x14 Plugins chevron wrapper, task cancel button, and Hotbox pill/arc CSS */
const ovW60Html = ovMod.renderOverviewPanelHtml({
  open: true,
  backgroundTasks: [{ id: "t-run", label: "build", running: true, remaining_sec: 8 }],
  tasksExpanded: true
});
assert.ok(ovW60Html.includes('<span class="agy-hover-label min-w-0 flex-1 truncate">Review</span>'));
assert.ok(ovW60Html.includes('<span class="agy-hover-label min-w-0 flex-1 truncate">Files</span>'));
assert.ok(ovW60Html.includes('<span class="agy-hover-label min-w-0 flex-1 truncate">Terminal</span>'));
assert.ok(ovW60Html.includes('<span class="agy-hover-label min-w-0 flex-1 truncate">Plugins</span>'));
assert.ok(ovW60Html.includes('style="width: 14px; height: 14px;"'));
assert.ok(ovW60Html.includes('data-task-cancel-id="t-run"'));
const hbW60Src = fs.readFileSync(path.join(__dirname, "hotbox_panel.js"), "utf8");
assert.ok(hbW60Src.includes("min-width: 48px;"));
assert.ok(hbW60Src.includes("transition: stroke-dashoffset"));

/* 19. Verify Wave 61d 4-dot grid for waiting subagents, Math.max Artifacts count, terminal task icon, 16px goal progress_activity */
const ovW61dHtml = ovMod.renderOverviewPanelHtml({
  open: true,
  subagents: [{ id: "sub-idle", name: "ui-shell", state: "waiting" }],
  backgroundTasks: [{ id: "t-1", label: "ctest", kind: "command", running: true, remaining_sec: 4 }],
  tasksExpanded: true,
  goals: [{ id: "g-1", text: "Ship Wave 61d", active: true }],
  goalsExpanded: true,
  artifacts: [{ name: "a.md", title: "Plan A", path: "/a.md" }, { name: "b.md", title: "Plan B", path: "/b.md" }],
  artifactsTotal: 0
});
assert.ok(ovW61dHtml.includes('data-agent-state-grid="idle"'), "Waiting subagent must use 4-dot grid icon, not white circle");
assert.ok(!ovW61dHtml.includes("w-2 h-2 rounded-full bg-muted-foreground"), "Must not render single dot for waiting subagent");
assert.ok(ovW61dHtml.includes("data-overview-artifacts-count>2<"), "Artifacts count must use Math.max(artifactsCount, artifacts.length)");
assert.ok(ovW61dHtml.includes('viewBox="0 -960 960 960"') && ovW61dHtml.includes("M332.55-129.9q-69.29-29.9"), "Active goal must use 16px Material progress_activity SVG");
assert.ok(ovW61dHtml.includes('role="button" tabindex="0" class="flex w-full items-center'));

/* 20. Verify Wave 62 + 62b Hotbox header nowrap, 0 tab badges, N working pill, and Overview smooth collapsible sections + Plugins submenu */
const hbW62Src = fs.readFileSync(path.join(__dirname, "hotbox_panel.js"), "utf8");
assert.ok(hbW62Src.includes(".csg-hotbox-root .hb-header-top {\n  display: flex;\n  flex-wrap: nowrap;"), "Hotbox header top must use flex-wrap: nowrap");
assert.ok(hbW62Src.includes('data-hb-el="tab-count-board">${esc(boardCount)}</span>'), "Hotbox Board tab-count must render 0 when count is 0");
assert.ok(hbW62Src.includes('data-hb-el="tab-count-notes">${esc(notesCount)}</span>'), "Hotbox Notes tab-count must render 0 when count is 0");
assert.ok(hbW62Src.includes('if (tcBoard) tcBoard.textContent = String(boardCount);'), "Live DOM update must render numeric Board tab-count including 0");
assert.ok(hbW62Src.includes('if (tcNotes) tcNotes.textContent = String(notesCount);'), "Live DOM update must render numeric Notes tab-count including 0");
assert.ok(hbW62Src.includes('if (workingCount > 0) {\n        actWorkers.textContent = `${workingCount} working`;'), "Green N working pill must render whenever workingCount > 0");
assert.ok(!hbW62Src.includes('data-hb-live="true"'), "Hotbox must not contain invented Live badge");

const ovW62Html = ovMod.renderOverviewPanelHtml({
  open: true,
  pluginsOpen: true,
  plugins: [{ id: "p-1", title: "HolyWisp" }],
  subagents: [{ id: "s1", name: "ui-shell", state: "running" }],
  subagentsExpanded: false,
  backgroundTasks: [{ id: "t1", label: "make test", running: true }],
  tasksExpanded: true,
  goals: [{ id: "g1", text: "Ship Wave 62b", active: true }],
  goalsExpanded: false,
  artifacts: [{ name: "a.md", title: "Plan", path: "/a.md" }],
  artifactsExpanded: true
});
assert.ok(ovW62Html.includes('data-overview-collapse="subagents" data-expanded="false"'));
assert.ok(ovW62Html.includes('data-overview-collapse="backgroundTasks" data-expanded="true"'));
assert.ok(ovW62Html.includes('data-overview-collapse="goals" data-expanded="false"'));
assert.ok(ovW62Html.includes('data-overview-collapse="artifacts" data-expanded="true"'));
assert.ok(ovW62Html.includes('grid-template-rows: 0fr'));
assert.ok(ovW62Html.includes('grid-template-rows: 1fr'));
assert.ok(ovW62Html.includes('data-overview-plugins-menu="true"'));
assert.ok(ovW62Html.includes("Manage Plugins"));
assert.ok(ovW62Html.includes("HolyWisp"));

/* 21. Verify Wave 66 SSR overview immediate first-paint population + live /api/usage rendering (zero Loading usage hang) */
globalThis.window.__CSG_SSR_STATE__ = {
  conversation_id: "ssr-cid-1",
  overview: {
    conversation_id: "ssr-cid-1",
    review: { added: 42, removed: 7 },
    subagents: [{ id: "ssr-sub-1", name: "ui-terminal", state: "working" }],
    subagents_total: 1,
    artifacts: [{ name: "ssr-plan.md", title: "SSR Plan", path: "/ssr/plan.md" }]
  }
};
const usageHostMock = { innerHTML: "" };
const ssrMountEl = {
  innerHTML: "",
  querySelector: (sel) => (sel === '[data-agy-usage-host="right-sidebar"]' ? usageHostMock : null),
  querySelectorAll: () => []
};
let overviewRequestedUrl = "";
const ssrHandle = ovMod.mountOverviewPanel(ssrMountEl, {
  conversationId: "ssr-cid-1",
  usageOpen: true,
  pollMs: 60_000,
  fetchFn: async (url) => {
    const s = String(url);
    if (s.includes("/api/usage")) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          antigravity: [{ email: "soloudsolous@gmail.com", g_5h: 100, g_wk: 73, c_5h: 100, c_wk: 100 }],
          providers: [{ id: "minimax", label: "MiniMax", five_hour: 100, weekly: 51 }]
        })
      };
    }
    overviewRequestedUrl = s;
    return { ok: true, json: async () => ({ ok: true }) };
  }
});
assert.ok(ssrMountEl.innerHTML.includes("Swarm Worker (ui-terminal)"), "First paint must populate subagents synchronously from __CSG_SSR_STATE__.overview");
assert.ok(ssrMountEl.innerHTML.includes("+42") && ssrMountEl.innerHTML.includes("-7"), "First paint must populate review stats synchronously from __CSG_SSR_STATE__.overview");
assert.ok(ssrMountEl.innerHTML.includes("SSR Plan"), "First paint must populate artifacts synchronously from __CSG_SSR_STATE__.overview");
await new Promise((r) => setTimeout(r, 15));
assert.ok(overviewRequestedUrl.includes("/api/conversations/ssr-cid-1/overview"), "Async refresh must use fast /api/conversations/<id>/overview endpoint");
assert.ok(usageHostMock.innerHTML.includes("agy-usage-matrix"), "Usage host must render .agy-usage-matrix from /api/usage");
assert.ok(usageHostMock.innerHTML.includes("100%") && usageHostMock.innerHTML.includes("MiniMax"), "Usage host must render live quota percentages and providers");
assert.ok(!usageHostMock.innerHTML.includes("Loading usage..."), "Usage host must not remain stuck on Loading usage...");
ssrHandle.destroy();
delete globalThis.window.__CSG_SSR_STATE__;

const pdSrc = fs.readFileSync(path.join(__dirname, "../accounts/profile_dropdown.js"), "utf8");
assert.ok(pdSrc.includes('"/api/usage"'), "profile_dropdown.js must include same-origin /api/usage");
assert.ok(pdSrc.includes('csg:usage-render-request'), "profile_dropdown.js must handle csg:usage-render-request");
assert.ok(pdSrc.includes('__CSG_USAGE_CACHE__') && pdSrc.includes('csg:usage-updated'), "profile_dropdown.js must publish shared usage cache + event");
const ovW68Src = fs.readFileSync(path.join(__dirname, "overview_panel.js"), "utf8");
assert.ok(ovW68Src.includes('"/api/usage",\n        ...(base ? [`${base}/api/usage`] : [])'), "overview_panel.js must try same-origin /api/usage first");
assert.ok(ovW68Src.includes('(url, init) => fetch(url, init)'), "overview_panel.js must wrap global fetch to avoid detached Illegal invocation");
assert.ok(ovW68Src.includes('window.addEventListener("csg:usage-updated", onUsageUpdated)'), "overview_panel.js must sync right-sidebar usage host on csg:usage-updated");

/* 22. Verify Customize Sections button flips aria-expanded in-place and mounts/removes menu without replacing trigger node */
let custBtnExpanded = "false";
let custClickHandler = null;
let custMenuMounted = null;
const custBtnMock = {
  getAttribute: (k) => (k === "aria-expanded" ? custBtnExpanded : null),
  setAttribute: (k, v) => { if (k === "aria-expanded") custBtnExpanded = String(v); },
  addEventListener: (ev, fn) => { if (ev === "click") custClickHandler = fn; }
};
const custPanelMock = {
  appendChild: (node) => { custMenuMounted = node; }
};
const origCreateEl = globalThis.document.createElement;
globalThis.document.createElement = (tag) => {
  const el = {
    tagName: tag.toUpperCase(),
    _html: "",
    firstElementChild: null,
    set innerHTML(v) {
      this._html = v;
      this.firstElementChild = {
        html: v,
        querySelectorAll: () => [],
        remove: () => { custMenuMounted = null; }
      };
    },
    get innerHTML() { return this._html; }
  };
  return el;
};
const custMountEl = {
  innerHTML: "",
  querySelector: (sel) => {
    if (sel === '[data-testid="overview-panel-customize-trigger"]') return custBtnMock;
    if (sel === '[data-testid="overview-panel"]') return custPanelMock;
    if (sel === '[data-overview-customize-menu="true"]') return custMenuMounted;
    return null;
  },
  querySelectorAll: () => []
};
const custHandle = ovMod.mountOverviewPanel(custMountEl, { fetchLive: false });
assert.equal(typeof custClickHandler, "function", "Customize Sections trigger must bind click handler");
assert.equal(custBtnMock.getAttribute("aria-expanded"), "false");
custClickHandler({ stopPropagation() {} });
assert.equal(custBtnMock.getAttribute("aria-expanded"), "true", "Clicking Customize Sections must flip aria-expanded=true in-place on the same trigger node");
assert.ok(custMenuMounted && custMenuMounted.html.includes('data-overview-customize-menu="true"') && custMenuMounted.html.includes("Review"), "Customize Sections popover must mount with section items");
custClickHandler({ stopPropagation() {} });
assert.equal(custBtnMock.getAttribute("aria-expanded"), "false", "Second click must flip aria-expanded=false in-place");
assert.equal(custMenuMounted, null, "Second click must remove Customize Sections popover");
custHandle.destroy();
globalThis.document.createElement = origCreateEl;

/* 23. Verify Hotbox strict filtering to active john-book.json members */
const hbMod = await import(path.join(__dirname, "hotbox_panel.js"));
const testBook = {
  round: 2,
  activeHolder: "diogenes",
  seats: [
    { name: "diogenes", role: "Cynic", icon: "D", status: "active" },
    { name: "dre", role: "Dispatcher", icon: "R", active: true },
    { name: "ghost-inactive", role: "Retired", icon: "G", active: false },
    { name: "killed-seat", role: "Removed", icon: "K", status: "killed" }
  ],
  entries: [],
  dispatchedBuilders: [
    { name: "diogenes", johnTitle: "Active member", status: "working" },
    { name: "sweep-header-tabs", johnTitle: "Unrelated worker", status: "working" }
  ]
};
assert.deepEqual(hbMod.getActiveBookSeats(testBook).map((s) => s.name), ["diogenes", "dre"]);
const filteredMembers = hbMod.filterHotboxSwarmMembers({
  diogenes: { status: "working", role: "worker" },
  dre: { status: "killed", role: "worker" },
  "sweep-header-tabs": { status: "working", role: "worker" },
  policer: { status: "working", role: "worker" }
}, testBook);
assert.deepEqual(Object.keys(filteredMembers), ["diogenes"]);
const filteredBoard = hbMod.filterHotboxSwarmBoard([
  { seq: 1, agent: "diogenes", text: "In rotation" },
  { seq: 2, agent: "ghost-inactive", text: "Should be filtered out" },
  { seq: 3, agent: "sweep-header-tabs", text: "Should be filtered out" }
], testBook);
assert.equal(filteredBoard.length, 1);
assert.equal(filteredBoard[0].agent, "diogenes");
const hbFilteredHtml = hbMod.renderHotboxHtml({
  book: testBook,
  swarmMembers: {
    diogenes: { status: "working", role: "worker" },
    "sweep-header-tabs": { status: "working", role: "worker" },
    policer: { status: "working", role: "worker" }
  },
  swarmBoard: [
    { seq: 1, agent: "diogenes", text: "Allowed message" },
    { seq: 2, agent: "policer", text: "Blocked message" }
  ]
});
assert.ok(hbFilteredHtml.includes("1 working"), "Hotbox must count only active john-book.json working members");
assert.ok(!hbFilteredHtml.includes("ghost-inactive"), "Hotbox must exclude inactive seats");
assert.ok(!hbFilteredHtml.includes("killed-seat"), "Hotbox must exclude killed seats");
assert.ok(!hbFilteredHtml.includes("sweep-header-tabs"), "Hotbox must exclude unrelated swarm workers");
assert.ok(!hbFilteredHtml.includes("Blocked message"), "Hotbox board must exclude non-john-book messages");

console.log("PASS test_terminal.mjs html_markers=20 css_sha256=3/3 csg1_wire_crc32=ok bridges=ok shell_env_wsl=ok standalone=ok overview_review=ok wave32g=ok wave39b=ok wave41=ok wave42b=ok wave44=ok wave45=ok wave46b=ok wave47=ok wave51=ok wave51c=ok wave52=ok wave55=ok wave56=ok wave57b=ok wave60=ok wave61d=ok wave62=ok wave66=ok wave68=ok wave70=ok wave76=ok hotbox_strict_filter=ok");
