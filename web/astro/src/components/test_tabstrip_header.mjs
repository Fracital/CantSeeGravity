import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  renderTabstripHtml,
  renderPinnedTabsHtml,
  renderHeaderHtml,
  encodeTabstripHeaderState,
  decodeTabstripHeaderState,
  escapeHtml,
  formatRelativeAge,
} from "./tabstrip_header.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const liveRipDir = path.join(repoRoot, "parity/dom/live_rip");

const refBrowserTabstripHtml = fs.readFileSync(
  path.join(liveRipDir, "browser_tabstrip.html"),
  "utf8"
);
const refHeaderHtml = fs.readFileSync(
  path.join(liveRipDir, "header.html"),
  "utf8"
);
const srcCode = fs.readFileSync(
  path.join(__dirname, "tabstrip_header.mjs"),
  "utf8"
);

function extractTagAttrs(html, testId) {
  const re = new RegExp(`<([a-z0-9-]+)([^>]*data-testid="${testId}"[^>]*)>`, "i");
  const m = html.match(re);
  assert.ok(m, `Expected element with data-testid="${testId}"`);
  const tag = m[1].toLowerCase();
  const attrText = m[2];
  const classMatch = attrText.match(/class="([^"]*)"/);
  const styleMatch = attrText.match(/style="([^"]*)"/);
  return {
    tag,
    classes: classMatch ? classMatch[1].trim().split(/\s+/).filter(Boolean) : [],
    style: styleMatch ? styleMatch[1].trim() : "",
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test("zero JSON.parse or JSON.stringify in tabstrip_header.mjs", () => {
  const codeOnly = srcCode.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/\bJSON\.(parse|stringify)\b/.test(codeOnly), false);
});

test("header parity against parity/dom/live_rip/header.html", () => {
  assert.ok(refHeaderHtml.length > 0, "header.html live rip must be non-empty");
  const rendered = renderHeaderHtml({
    authenticated: true,
    project: "cantseegravity",
    title: "Wave 163 Astro parity",
    canGoBack: true,
    canGoForward: false,
    sidebarOpen: true,
    usageOpen: false,
    overviewOpen: true,
    auxOpen: true,
  });

  for (const testId of [
    "pane-titlebar-toolbar",
    "titlebar-more-actions",
    "titlebar-extension-shortcut",
    "titlebar-service-announcement-slot",
  ]) {
    const ref = extractTagAttrs(refHeaderHtml, testId);
    const got = extractTagAttrs(rendered, testId);
    assert.equal(got.tag, ref.tag, `Tag mismatch for ${testId}`);
    for (const cls of ref.classes) {
      assert.ok(
        got.classes.includes(cls),
        `Missing verbatim class "${cls}" on ${testId}`
      );
    }
  }

  const refToolbar = extractTagAttrs(refHeaderHtml, "pane-titlebar-toolbar");
  const gotToolbar = extractTagAttrs(rendered, "pane-titlebar-toolbar");
  assert.equal(gotToolbar.style, refToolbar.style);

  assert.ok(rendered.includes('data-testid="header-nav-back"'));
  assert.ok(rendered.includes('data-testid="header-nav-forward"'));
  assert.ok(!rendered.includes('data-testid="header-nav-back" aria-label="Back" disabled'));
  assert.ok(rendered.includes('data-testid="header-nav-forward" aria-label="Forward" disabled aria-disabled="true"'));
  assert.ok(rendered.includes('data-testid="titlebar-usage-toggle"'));
  assert.ok(rendered.includes('data-testid="toggle-overview-panel"'));
  assert.ok(rendered.includes('aria-pressed="true"'));
  assert.ok(rendered.includes('data-testid="toggle-aux-sidebar"'));
  assert.ok(rendered.includes('aria-expanded="true"'));
  assert.ok(rendered.includes('data-testid="breadcrumb-segment"'));
  assert.ok(rendered.includes('href="/?project=cantseegravity"'));
  assert.ok(rendered.includes(">Wave 163 Astro parity<"));
});

test("0 pinned tabs renders zero placeholder tabs (matches empty browser_tabstrip.html)", () => {
  assert.equal(refBrowserTabstripHtml.trim(), "");
  const html = renderTabstripHtml({
    authenticated: true,
    activeConversationId: "",
    pinned: [],
  });
  assert.ok(html.includes('id="agy-browser-tabstrip"'));
  assert.ok(html.includes('class="agy-tabstrip-tabs"'));
  assert.equal((html.match(/class="agy-tab"/g) || []).length, 0);
  assert.equal(html.includes("New Conversation"), false);
});

test("unauthenticated state leaks zero pinned tabs and zero breadcrumbs", () => {
  const state = {
    authenticated: false,
    activeConversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    project: "secret-repo",
    title: "Private chat title",
    pinned: [
      { id: "c83b9aa3-e36d-495d-989c-24b829f94229", title: "Private tab", updatedAtMs: 1700000000000 },
    ],
  };
  const tabHtml = renderTabstripHtml(state);
  const hdrHtml = renderHeaderHtml(state);
  assert.equal((tabHtml.match(/class="agy-tab"/g) || []).length, 0);
  assert.equal(tabHtml.includes("Private tab"), false);
  assert.equal(hdrHtml.includes("secret-repo"), false);
  assert.equal(hdrHtml.includes("Private chat title"), false);
});

test("14 pinned tabs with lil xan first, active tab, running pulse, relative age, inline close", () => {
  const nowMs = 1770000000000;
  const pinned = [];
  for (let i = 0; i < 13; i++) {
    pinned.push({
      id: `conv-${String(i).padStart(2, "0")}`,
      title: `Conversation ${i}`,
      updatedAtMs: nowMs - (i + 1) * 300_000,
      isRunning: i === 2,
    });
  }
  pinned.push({
    id: "cc2d7e88-3b3b-467b-84ff-d5587c44944c",
    title: "lil xan",
    updatedAtMs: nowMs - 86_400_000,
    isRunning: false,
  });

  const html = renderTabstripHtml({
    authenticated: true,
    activeConversationId: "conv-02",
    nowMs,
    pinned,
  });

  const tabs = html.match(/<div id="pinned-tab-[^"]+" class="agy-tab"[^>]*>/g) || [];
  assert.equal(tabs.length, 14);
  assert.ok(tabs[0].includes("pinned-tab-cc2d7e88-3b3b-467b-84ff-d5587c44944c"), "lil xan must sort first");

  assert.equal((html.match(/data-active="1"/g) || []).length, 1);
  assert.ok(html.includes('id="pinned-tab-conv-02"'));
  assert.ok(html.includes('data-conversation-id="conv-02" data-conv-id="conv-02" data-running="1" data-active="1" aria-selected="true"'));
  assert.equal((html.match(/agy-tab-status--working/g) || []).length, 1);
  assert.equal((html.match(/class="agy-tab-close"/g) || []).length, 14);
  assert.equal((html.match(/class="agy-tab-age"/g) || []).length, 13);
  assert.ok(html.includes(">1d<"));
  assert.ok(html.includes(">5m<"));
});

test("long titles and XSS payloads are strictly escaped", () => {
  const longTitle = "A".repeat(400) + ' <script>alert("xss")</script> \' & `backtick`';
  const xssId = 'id" onclick="alert(1)"><img src=x onerror=alert(2)>';
  const xssProj = 'proj"><svg/onload=alert(3)>';

  const tabHtml = renderTabstripHtml({
    authenticated: true,
    activeConversationId: xssId,
    pinned: [
      { id: xssId, title: longTitle, age: "<b>1m</b>", isRunning: false },
    ],
  });
  const hdrHtml = renderHeaderHtml({
    authenticated: true,
    project: xssProj,
    title: longTitle,
  });

  for (const out of [tabHtml, hdrHtml]) {
    assert.equal(out.includes("<script>"), false);
    assert.equal(out.includes("<img "), false);
    assert.equal(out.includes("<svg/onload"), false);
    assert.equal(out.includes('onclick="alert(1)"'), false);
    assert.equal(out.includes("<b>1m</b>"), false);
  }
  assert.ok(tabHtml.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
  assert.ok(tabHtml.includes("&#39; &amp; &#96;backtick&#96;"));
  assert.ok(hdrHtml.includes("&lt;svg/onload=alert(3)&gt;"));
  assert.equal(escapeHtml(`<&>"'\``), "&lt;&amp;&gt;&quot;&#39;&#96;");
});

test("binary ArrayBuffer/DataView state round-trip matches JS state rendering byte-for-byte", () => {
  const nowMs = 1770000000000;
  const state = {
    authenticated: true,
    activeConversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    project: "cantseegravity",
    title: "UTF-8 test: cafe / alpha-1",
    canGoBack: true,
    canGoForward: true,
    sidebarOpen: false,
    usageOpen: true,
    overviewOpen: false,
    auxOpen: true,
    nowMs,
    pinned: Array.from({ length: 14 }, (_, i) => ({
      id: i === 0 ? "cc2d7e88-3b3b-467b-84ff-d5587c44944c" : `tab-${i}`,
      title: i === 0 ? "lil xan" : `Tab #${i} <safe> & "quoted"`,
      age: "",
      updatedAtMs: nowMs - i * 120_000,
      isRunning: i === 3,
      isActive: i === 1,
    })),
  };

  const buf = encodeTabstripHeaderState(state);
  assert.ok(buf instanceof ArrayBuffer);
  assert.ok(buf.byteLength > 24);

  const decoded = decodeTabstripHeaderState(buf);
  assert.equal(decoded.authenticated, true);
  assert.equal(decoded.activeConversationId, state.activeConversationId);
  assert.equal(decoded.project, state.project);
  assert.equal(decoded.title, state.title);
  assert.equal(decoded.canGoBack, true);
  assert.equal(decoded.canGoForward, true);
  assert.equal(decoded.sidebarOpen, false);
  assert.equal(decoded.usageOpen, true);
  assert.equal(decoded.overviewOpen, false);
  assert.equal(decoded.auxOpen, true);
  assert.equal(decoded.nowMs, nowMs);
  assert.equal(decoded.pinned.length, 14);
  assert.equal(decoded.pinned[3].isRunning, true);
  assert.equal(decoded.pinned[1].isActive, true);

  assert.equal(renderTabstripHtml(buf), renderTabstripHtml(state));
  assert.equal(renderHeaderHtml(buf), renderHeaderHtml(state));

  /* Also verify Uint8Array slice with non-zero byteOffset */
  const padded = new Uint8Array(buf.byteLength + 16);
  padded.set(new Uint8Array(buf), 8);
  const slice = padded.subarray(8, 8 + buf.byteLength);
  assert.equal(renderTabstripHtml(slice), renderTabstripHtml(state));
  assert.equal(renderHeaderHtml(slice), renderHeaderHtml(state));

  /* Verify corrupt/truncated buffers throw RangeError */
  assert.throws(() => decodeTabstripHeaderState(new ArrayBuffer(8)), RangeError);
  const badMagic = new Uint8Array(buf.slice(0));
  badMagic[0] = 0x00;
  assert.throws(() => decodeTabstripHeaderState(badMagic), RangeError);
  assert.throws(() => decodeTabstripHeaderState(buf.slice(0, buf.byteLength - 5)), RangeError);
});

test("formatRelativeAge and renderPinnedTabsHtml edge cases", () => {
  const now = 1770000000000;
  assert.equal(formatRelativeAge(now - 10_000, now), "now");
  assert.equal(formatRelativeAge(now - 5 * 60_000, now), "5m");
  assert.equal(formatRelativeAge(now - 3 * 3600_000, now), "3h");
  assert.equal(formatRelativeAge(now - 2 * 86400_000, now), "2d");
  assert.equal(formatRelativeAge(now - 14 * 86400_000, now), "2w");
  assert.equal(renderPinnedTabsHtml([], ""), "");
});

console.log(`ALL ${passed} TESTS PASSED`);
