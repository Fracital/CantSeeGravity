import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CORE_SETTINGS_PANES,
  DEFAULT_SETTINGS_PROJECTS,
  THEME_GRID_PRESETS,
  escapeHtml,
  encodeSettingsDialogState,
  decodeSettingsDialogState,
  searchSettingsIndex,
  renderSettingsDialogHtml,
  renderSettingsSidebarHtml,
  renderSettingsSearchResultsHtml,
  renderThemeGridHtml,
  renderPermissionsPaneHtml,
  renderUsagePaneHtml,
  renderSyncQrPaneHtml,
} from "./settings_dialog.mjs";
import { inspectXssSafety, parseHtmlTree, collectElements } from "./parity_harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const refSettingsHtml = fs.readFileSync(
  path.join(repoRoot, "parity/dom/live_rip/settings.html"),
  "utf8"
);
const srcCode = fs.readFileSync(
  path.join(__dirname, "settings_dialog.mjs"),
  "utf8"
);

function extractTagAttrsByTestId(html, testId) {
  const escaped = testId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<([a-z0-9-]+)([^>]*data-testid="${escaped}"[^>]*)>`, "i");
  const m = html.match(re);
  assert.ok(m, `Expected element with data-testid="${testId}"`);
  const classMatch = m[2].match(/class="([^"]*)"/);
  return {
    tag: m[1].toLowerCase(),
    classes: classMatch ? classMatch[1].trim().split(/\s+/).filter(Boolean) : [],
    raw: m[0],
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test("zero JSON.parse/JSON.stringify and plain ASCII only in settings_dialog.mjs", () => {
  const codeOnly = srcCode.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/\bJSON\.(parse|stringify)\b/.test(codeOnly), false);
  assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(srcCode), false, "settings_dialog.mjs must contain plain ASCII only");
});

test("closed state renders empty string", () => {
  const html = renderSettingsDialogHtml({ open: false, authenticated: true });
  assert.equal(html, "");
});

test("open state matches parity/dom/live_rip/settings.html modal shell and testids", () => {
  assert.ok(refSettingsHtml.length > 0, "settings.html live rip must be non-empty");
  const html = renderSettingsDialogHtml({
    open: true,
    authenticated: true,
    activePane: "general",
    projectsExpanded: false,
    account: { name: "Darcy Reed", email: "darcy@example.com", plan: "Google AI Ultra" },
  });

  const tree = parseHtmlTree(html);
  assert.equal(tree.children.length, 1);
  const root = tree.children[0];
  assert.equal(root.tag, "div");
  assert.equal(root.attrs.role, "dialog");
  assert.equal(root.attrs["aria-label"], "Settings");
  assert.ok("data-modal-shell" in root.attrs);
  for (const cls of [
    "agy-dialog",
    "bg-background",
    "settings-modal-container",
    "animate-modalScaleIn",
    "max-w-5xl",
    "rounded-2xl",
  ]) {
    assert.ok(root.classes.includes(cls), `Root dialog missing class "${cls}"`);
    assert.ok(refSettingsHtml.includes(cls), `Reference settings.html missing class "${cls}"`);
  }

  for (const tid of [
    "settings-sidebar",
    "settings-search-input",
    "settings-search-results",
    "settings-main-scroller",
    "settings-nav-item-General",
    "settings-nav-item-Appearance",
    "settings-nav-item-Voice",
    "settings-nav-item-Shortcuts",
    "settings-nav-item-Notifications",
    "settings-nav-item-Usage",
    "settings-nav-item-Permissions",
    "settings-nav-item-Browser",
    "settings-nav-item-Conversations",
    "settings-nav-item-Provide Feedback",
    "settings-nav-item-Account",
    "mode-option-non-technical",
    "mode-option-developer",
    "seasonal-touches-setting-row",
    "theme-code-preview-toggle",
    "tool-permissions-row",
    "settings-row-badge",
    "voice-settings-mic",
    "settings-account-refresh-button",
    "telemetry-setting-row",
    "models-quota-section",
  ]) {
    const ref = extractTagAttrsByTestId(refSettingsHtml, tid);
    const got = extractTagAttrsByTestId(html, tid);
    assert.equal(got.tag, ref.tag, `Tag mismatch for data-testid="${tid}"`);
  }

  /* Verify zero invented csg-/custom-/fake-/mock- classes and zero data-csg- attrs */
  const elements = collectElements(tree);
  for (const { node } of elements) {
    for (const cls of node.classes) {
      assert.equal(/^(?:csg|custom|fake|mock)-/.test(cls), false, `Forbidden invented class: ${cls}`);
    }
    for (const attr of Object.keys(node.attrs)) {
      assert.equal(attr.startsWith("data-csg-"), false, `Forbidden invented attr: ${attr}`);
    }
  }
});

test("32-item sidebar when projectsExpanded=true and 14 items + Show All when collapsed", () => {
  assert.equal(DEFAULT_SETTINGS_PROJECTS.length, 0);
  const sampleProjects = Array.from({ length: 21 }, (_, i) => ({
    slug: `project-${i + 1}`,
    label: `project-${i + 1}`,
  }));
  const expandedHtml = renderSettingsSidebarHtml({
    authenticated: true,
    projects: sampleProjects,
    projectsExpanded: true,
    activePane: "general",
  });
  const expandedNavs = expandedHtml.match(/data-testid="settings-nav-item-[^"]+"/g) || [];
  assert.equal(expandedNavs.length, 32, `Expected 32 sidebar nav items, got ${expandedNavs.length}`);
  assert.ok(expandedHtml.includes(">Show Less<"));

  const collapsedHtml = renderSettingsSidebarHtml({
    authenticated: true,
    projects: sampleProjects,
    projectsExpanded: false,
    activePane: "general",
  });
  const collapsedNavs = collapsedHtml.match(/data-testid="settings-nav-item-[^"]+"/g) || [];
  assert.equal(collapsedNavs.length, 14, `Expected 14 collapsed sidebar nav items, got ${collapsedNavs.length}`);
  assert.ok(collapsedHtml.includes(">Show All<"));
});

test("search input and li[role=option] results with > breadcrumbs and zero nested buttons", () => {
  const hits = searchSettingsIndex("permission");
  assert.ok(hits.length >= 3);
  assert.ok(hits.every((h) => h.breadcrumb.includes(" > ")));

  const html = renderSettingsSidebarHtml({
    authenticated: true,
    searchQuery: "permission",
    searchSelectedIndex: 1,
  });
  assert.ok(html.includes('aria-expanded="true"'));
  assert.ok(html.includes('data-testid="settings-search-results"'));
  assert.equal(html.includes('data-testid="settings-search-results" hidden=""'), false);

  const tree = parseHtmlTree(html);
  const options = collectElements(tree).filter((e) => e.node.tag === "li" && e.node.attrs.role === "option");
  assert.equal(options.length, hits.length);
  assert.equal(options[1].node.attrs["aria-selected"], "true");
  for (const opt of options) {
    const nestedButtons = collectElements(opt.node).filter((c) => c.node.tag === "button");
    assert.equal(nestedButtons.length, 0, "li[role=option] must not contain nested <button>");
  }
  assert.ok(html.includes("Permissions &gt; Global Permissions"));

  const emptyHtml = renderSettingsSearchResultsHtml({ searchQuery: "zzz-no-match-999" });
  assert.ok(emptyHtml.includes('data-testid="settings-search-empty"'));
  assert.ok(emptyHtml.includes('hidden=""'));
});

test("all 11 core panes plus sync pane render and toggle visibility", () => {
  assert.equal(CORE_SETTINGS_PANES.length, 11);
  for (const pane of [...CORE_SETTINGS_PANES.map((p) => p.id), "sync"]) {
    const html = renderSettingsDialogHtml({
      open: true,
      authenticated: true,
      activePane: pane,
    });
    assert.ok(
      html.includes(`data-pane-id="${pane}" style="display: block;"`),
      `Expected active pane "${pane}" to have display: block`
    );
    const visibleCount = (html.match(/data-pane-id="[^"]+" style="display: block;"/g) || []).length;
    assert.equal(visibleCount, 1, `Only one pane should be visible for activePane="${pane}"`);
  }
});

test("4-col theme grid renders 38 preset cards with selected radio state", () => {
  assert.equal(THEME_GRID_PRESETS.length, 38);
  const gridHtml = renderThemeGridHtml({ activeThemeId: "tokyo-night" });
  assert.ok(gridHtml.includes("grid-cols-4"));
  const cards = gridHtml.match(/class="agy-theme-card /g) || [];
  assert.equal(cards.length, 38);
  assert.ok(gridHtml.includes('data-theme-id="tokyo-night"'));
  const checkedCards = gridHtml.match(/aria-checked="true"/g) || [];
  assert.equal(checkedCards.length, 1);
});

test("permissions pane renders preset, tool permissions badge, and network rules", () => {
  const html = renderPermissionsPaneHtml({ permissionPreset: "Strict" });
  assert.ok(html.includes("Global Permissions"));
  assert.ok(html.includes('id="permissions-preset"'));
  assert.ok(html.includes('data-testid="tool-permissions-row"'));
  assert.ok(html.includes('data-testid="settings-row-badge"'));
  assert.ok(html.includes(">Strict<"));
  assert.ok(html.includes('id="permissions-network-rules"'));
});

test("usage rotation pool renders active, primary, paused, disabled, and suspended accounts", () => {
  const html = renderUsagePaneHtml({
    authenticated: true,
    account: { plan: "Google AI Ultra", availableCredits: 4250 },
    aiCreditOverages: true,
    rotationPool: [
      { id: "a1", email: "primary@example.com", plan: "Ultra", state: "primary", g5h: 92, gWk: 78, c5h: 100, cWk: 85 },
      { id: "a2", email: "active2@example.com", plan: "Pro", state: "active", g5h: 45, gWk: 60, c5h: 12, cWk: 50 },
      { id: "a3", email: "paused@example.com", plan: "Pro", state: "paused", g5h: 100, gWk: 100, c5h: -1, cWk: -1 },
      { id: "a4", email: "disabled@example.com", plan: "Free", state: "disabled", g5h: 0, gWk: 0, c5h: 0, cWk: 0 },
      { id: "a5", email: "suspended@example.com", plan: "Free", state: "suspended", g5h: -1, gWk: -1, c5h: -1, cWk: -1 },
    ],
  });

  assert.ok(html.includes("Primary Account &amp; Rotation Pool (2/5 active)"));
  assert.ok(html.includes(">Primary<"));
  assert.ok(html.includes(">Active<"));
  assert.ok(html.includes(">Paused<"));
  assert.ok(html.includes(">Disabled<"));
  assert.ok(html.includes(">Suspended<"));
  assert.equal((html.match(/data-excluded="true"/g) || []).length, 3);
  assert.equal((html.match(/data-excluded="false"/g) || []).length, 2);
  assert.equal((html.match(/data-action="set-primary"/g) || []).length, 2);
  assert.ok(html.includes(">4250<"));
});

test("sync/QR pane renders controls, matrix size, devices, and leaks nothing when unauthenticated", () => {
  const authed = renderSyncQrPaneHtml({
    authenticated: true,
    syncActive: true,
    syncChainMode: "show",
    syncQrMatrixSize: 29,
    syncedDevices: [
      { name: "workstation-01", platform: "linux", lastSeen: "2026-12-28" },
      { name: "pixel-9", platform: "android", lastSeen: "2026-12-27" },
    ],
  });
  assert.ok(authed.includes("Start Sync Chain"));
  assert.ok(authed.includes("Show QR &amp; 25 Words"));
  assert.ok(authed.includes("Join Sync Chain"));
  assert.ok(authed.includes('data-matrix-size="29"'));
  assert.ok(authed.includes("Sync Chain Active"));
  assert.ok(authed.includes("workstation-01"));
  assert.ok(authed.includes("pixel-9"));

  const unauthed = renderSyncQrPaneHtml({
    authenticated: false,
    syncActive: true,
    syncedDevices: [{ name: "secret-laptop", platform: "linux", lastSeen: "2026-12-28" }],
  });
  assert.equal(unauthed.includes("secret-laptop"), false);
  assert.ok(unauthed.includes("Sign in required"));
});

test("strict XSS escaping and unauthenticated zero-leak", () => {
  const xssScript = '<script>alert("xss")</script>';
  const xssAttr = '" onclick="alert(1)" data-x="';
  const xssImg = '<img src=x onerror=alert(2)>';

  const html = renderSettingsDialogHtml({
    open: true,
    authenticated: true,
    activePane: "usage",
    projectsExpanded: true,
    searchQuery: xssScript,
    account: {
      name: xssImg,
      email: `user${xssAttr}@example.com`,
      plan: xssScript,
      avatarUrl: "javascript:alert(1)",
    },
    projects: [{ slug: "p1", label: xssScript }],
    rotationPool: [
      { id: xssAttr, email: xssImg, plan: xssScript, state: "disabled", g5h: 10 },
    ],
    syncedDevices: [{ name: xssScript, platform: xssAttr, lastSeen: xssImg }],
  });

  const issues = inspectXssSafety(html, [xssScript, xssImg, 'onclick="alert(1)"', "javascript:alert(1)"]);
  assert.deepEqual(issues, [], `XSS issues found: ${issues.join("; ")}`);
  assert.equal(escapeHtml("<>&\"'`"), "&lt;&gt;&amp;&quot;&#39;&#96;");

  const anonHtml = renderSettingsDialogHtml({
    open: true,
    authenticated: false,
    activePane: "account",
    projectsExpanded: true,
    account: { name: "Secret User", email: "secret@private.org", plan: "Ultra" },
    projects: [{ slug: "secret-repo", label: "secret-repo" }],
    rotationPool: [{ id: "p1", email: "pool@private.org", state: "active" }],
    syncedDevices: [{ name: "private-box", platform: "linux", lastSeen: "now" }],
  });
  for (const secret of ["Secret User", "secret@private.org", "secret-repo", "pool@private.org", "private-box"]) {
    assert.equal(anonHtml.includes(secret), false, `Unauthenticated HTML leaked "${secret}"`);
  }
});

test("compact binary ArrayBuffer/DataView state codec round-trips faithfully", () => {
  const input = {
    open: true,
    authenticated: true,
    activePane: "sync",
    projectsExpanded: true,
    searchQuery: "theme",
    searchSelectedIndex: 2,
    layoutMode: "non-technical",
    queuedDelivery: "immediate",
    sendShortcut: "ctrl-enter",
    verboseSteps: true,
    themeMode: "light",
    activeThemeId: "catppuccin-mocha",
    contrast: "strong",
    fontFamily: "JetBrains Mono",
    fontSize: 16,
    seasonalTouches: false,
    micDevice: "USB Condenser Mic",
    notifEnabled: false,
    notifSound: true,
    permissionPreset: "Strict",
    browserJsPolicy: "Block",
    hideAccountInfo: true,
    telemetryEnabled: true,
    marketingEmails: true,
    aiCreditOverages: false,
    syncActive: true,
    syncChainMode: "join",
    syncQrMatrixSize: 33,
    account: {
      name: "Darcy Reed",
      email: "darcy@example.com",
      plan: "Google AI Ultra",
      avatarUrl: "https://example.com/avatar.png",
      availableCredits: 98765,
    },
    projects: Array.from({ length: 21 }, (_, i) => ({ slug: `project-${i + 1}`, label: `project-${i + 1}` })),
    rotationPool: [
      { id: "acct-1", email: "one@example.com", label: "One", plan: "Ultra", state: "primary", g5h: 95, gWk: 80, c5h: 90, cWk: 70 },
      { id: "acct-2", email: "two@example.com", label: "Two", plan: "Pro", state: "disabled", g5h: 0, gWk: 0, c5h: -1, cWk: -1 },
      { id: "acct-3", email: "three@example.com", label: "Three", plan: "Free", state: "suspended", g5h: -1, gWk: -1, c5h: -1, cWk: -1 },
    ],
    syncedDevices: [
      { name: "devbox", platform: "linux", lastSeen: "2026-12-28" },
    ],
  };

  const buf = encodeSettingsDialogState(input);
  assert.ok(buf instanceof ArrayBuffer);
  const bytes = new Uint8Array(buf);
  assert.equal(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]), "CSGS");
  assert.equal(bytes[4], 1);

  const decoded = decodeSettingsDialogState(buf);
  assert.equal(decoded.open, true);
  assert.equal(decoded.activePane, "sync");
  assert.equal(decoded.projectsExpanded, true);
  assert.equal(decoded.searchQuery, "theme");
  assert.equal(decoded.searchSelectedIndex, 2);
  assert.equal(decoded.layoutMode, "non-technical");
  assert.equal(decoded.queuedDelivery, "immediate");
  assert.equal(decoded.sendShortcut, "ctrl-enter");
  assert.equal(decoded.verboseSteps, true);
  assert.equal(decoded.themeMode, "light");
  assert.equal(decoded.activeThemeId, "catppuccin-mocha");
  assert.equal(decoded.contrast, "strong");
  assert.equal(decoded.fontFamily, "JetBrains Mono");
  assert.equal(decoded.fontSize, 16);
  assert.equal(decoded.seasonalTouches, false);
  assert.equal(decoded.micDevice, "USB Condenser Mic");
  assert.equal(decoded.notifEnabled, false);
  assert.equal(decoded.notifSound, true);
  assert.equal(decoded.permissionPreset, "Strict");
  assert.equal(decoded.browserJsPolicy, "Block");
  assert.equal(decoded.hideAccountInfo, true);
  assert.equal(decoded.telemetryEnabled, true);
  assert.equal(decoded.marketingEmails, true);
  assert.equal(decoded.aiCreditOverages, false);
  assert.equal(decoded.syncActive, true);
  assert.equal(decoded.syncChainMode, "join");
  assert.equal(decoded.syncQrMatrixSize, 33);
  assert.equal(decoded.account.availableCredits, 98765);
  assert.equal(decoded.projects.length, 21);
  assert.equal(decoded.rotationPool.length, 3);
  assert.equal(decoded.rotationPool[1].disabled, true);
  assert.equal(decoded.rotationPool[1].inPool, false);
  assert.equal(decoded.rotationPool[2].suspended, true);
  assert.equal(decoded.syncedDevices.length, 1);
  assert.equal(decoded.syncedDevices[0].name, "devbox");

  /* Direct render from ArrayBuffer and Uint8Array view matches plain object render identically */
  const htmlFromObj = renderSettingsDialogHtml(input);
  const htmlFromBuf = renderSettingsDialogHtml(buf);
  const htmlFromView = renderSettingsDialogHtml(new Uint8Array(buf));
  assert.equal(htmlFromBuf, htmlFromObj);
  assert.equal(htmlFromView, htmlFromObj);

  /* Malformed buffers throw cleanly */
  assert.throws(() => decodeSettingsDialogState(new ArrayBuffer(4)), RangeError);
  const badMagic = new Uint8Array(buf.slice(0));
  badMagic[0] = 0x00;
  assert.throws(() => decodeSettingsDialogState(badMagic), /magic header/i);
});

console.log(`ALL ${passed} SETTINGS DIALOG TESTS PASSED`);
