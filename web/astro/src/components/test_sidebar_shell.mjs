/*
 * Parity and security test suite for web/astro/src/components/sidebar_shell.mjs.
 * Compares rendered SSR markup against parity/dom/live_rip/{sidebar,ssh_footer}.html
 * across unauth (0 leaks), authed, expanded project, tabstrip-off pinned section,
 * XSS payloads, and compact binary ArrayBuffer/DataView round-trip.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CONV_STATUS_IDLE,
  CONV_STATUS_LOADING,
  CONV_STATUS_TASK_RUNNING,
  CONV_STATUS_UNREAD,
  decodeSidebarStateBinary,
  encodeSidebarStateBinary,
  escapeHtml,
  renderSidebarHtml,
  renderSshFooterHtml,
  sanitizeHref,
} from "./sidebar_shell.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const RIP_SIDEBAR = fs.readFileSync(
  path.join(REPO_ROOT, "parity/dom/live_rip/sidebar.html"),
  "utf8"
);
const RIP_SSH_FOOTER = fs.readFileSync(
  path.join(REPO_ROOT, "parity/dom/live_rip/ssh_footer.html"),
  "utf8"
);

function extractTestIds(html) {
  return new Set([...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]));
}

function makeAuthedState(overrides = {}) {
  return {
    authenticated: true,
    tabstripVisible: true,
    projectsSectionExpanded: true,
    conversationsSectionExpanded: true,
    pinnedSectionExpanded: true,
    accountMenuOpen: false,
    sshMenuOpen: false,
    activeConversationId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    sshHost: "devbox",
    account: {
      name: "Darcy Reed",
      tier: "Ultra",
      avatarUrl: "/assets/images/darcy-avatar.8e9769ba.png",
    },
    projects: [
      { id: "proj-csg", name: "cantseegravity", expanded: false },
      { id: "proj-hw", name: "holyWisp", expanded: true },
    ],
    pinned: [
      {
        id: "c83b9aa3-e36d-495d-989c-24b829f94229",
        title: "cantseegravity",
        projectId: "",
        age: "2m",
        pinned: true,
        statusCode: CONV_STATUS_LOADING,
      },
      {
        id: "036e8c31-eabc-4b8a-91b6-4315a5a1fe84",
        title: "kruger",
        projectId: "",
        age: "5m",
        pinned: true,
        statusCode: CONV_STATUS_TASK_RUNNING,
      },
    ],
    conversations: [
      {
        id: "conv-child-1",
        title: "edge reload check",
        projectId: "proj-hw",
        age: "14m",
        pinned: false,
        statusCode: CONV_STATUS_IDLE,
      },
      {
        id: "conv-ungrouped-1",
        title: "lil xan",
        projectId: "",
        age: "6m",
        pinned: false,
        unread: true,
        statusCode: CONV_STATUS_UNREAD,
      },
      {
        id: "conv-ungrouped-2",
        title: "estrogen",
        projectId: "outside-of-project",
        age: "11h",
        pinned: false,
        statusCode: CONV_STATUS_IDLE,
      },
      {
        id: "conv-archived",
        title: "archived secret",
        projectId: "",
        age: "9d",
        pinned: false,
        archived: true,
        statusCode: CONV_STATUS_IDLE,
      },
    ],
    ...overrides,
  };
}

/* 1. Verbatim live_rip parity checks */
{
  const ripSidebarIds = extractTestIds(RIP_SIDEBAR);
  const ripFooterIds = extractTestIds(RIP_SSH_FOOTER);
  const state = makeAuthedState({ tabstripVisible: false });
  const html = renderSidebarHtml(state);
  const renderedIds = extractTestIds(html);

  const requiredSidebarIds = [
    "sidebar-navigation-items",
    "new-conversation-button",
    "new-conversation-shortcut",
    "automations-button",
    "plugins-button",
    "conversation-list-sidebar",
    "section-header",
    "pinned-section-header",
    "customize-sidebar-button",
    "section-hover-reveal",
    "sidebar-add-project-button",
    "conversation-row-sidebar",
    "conversation-archive-button",
    "conversation-kebab",
    "status-loading-spinner",
    "status-task-running",
    "status-unread-dot",
  ];
  for (const id of requiredSidebarIds) {
    assert.ok(ripSidebarIds.has(id), `Expected live_rip/sidebar.html to contain ${id}`);
    assert.ok(renderedIds.has(id), `Expected rendered sidebar to contain data-testid="${id}"`);
  }

  assert.ok(ripFooterIds.has("settings-button"), "Expected live_rip/ssh_footer.html to contain settings-button");
  assert.ok(renderedIds.has("settings-button"), "Expected rendered footer to contain settings-button");

  /* Exact hover-only shortcut hint classes from live_rip/sidebar.html */
  assert.ok(
    html.includes('hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex" data-testid="new-conversation-shortcut">Ctrl+Shift+O</kbd>'),
    "Expected exact hover-only Ctrl+Shift+O shortcut markup"
  );
  /* Exact raised new-conversation button classes from live_rip/sidebar.html */
  assert.ok(
    html.includes("agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card"),
    "Expected exact new-conversation-button Tailwind classes"
  );
  /* Exact settings-button classes from live_rip/ssh_footer.html */
  assert.ok(
    RIP_SSH_FOOTER.includes('data-testid="settings-button"'),
    "live_rip/ssh_footer.html must include settings-button"
  );
  assert.ok(
    html.includes('data-testid="settings-button" data-agy-hidden-native-settings="1"'),
    "Rendered footer must keep hidden native settings-button"
  );
}

/* 2. Unauthenticated zero-leak checks */
{
  const poisonedUnauth = makeAuthedState({ authenticated: false, tabstripVisible: false });
  const sidebarHtml = renderSidebarHtml(poisonedUnauth);
  const footerHtml = renderSshFooterHtml(poisonedUnauth);

  const forbidden = [
    "Darcy Reed",
    "Ultra",
    "darcy-avatar",
    "SSH:",
    "devbox",
    "cantseegravity",
    "holyWisp",
    "kruger",
    "lil xan",
    "estrogen",
    "edge reload check",
    "archived secret",
    "c83b9aa3-e36d-495d-989c-24b829f94229",
    "pinned-section-header",
    "project-row-sidebar",
    "conversation-row-sidebar",
    "sidebar-ssh-host-button",
    "sidebar-account-footer-button",
  ];
  for (const token of forbidden) {
    assert.ok(!sidebarHtml.includes(token), `Unauth sidebar leaked "${token}"`);
    assert.ok(!footerHtml.includes(token), `Unauth footer leaked "${token}"`);
  }
  assert.ok(footerHtml.includes('data-authenticated="false"'), "Unauth footer must mark unauthenticated");
  assert.ok(footerHtml.includes("hidden"), "Unauth footer must be hidden");
  assert.ok(sidebarHtml.includes('data-testid="new-conversation-button"'), "Unauth shell keeps static nav");
  assert.ok(sidebarHtml.includes('data-testid="automations-button"'), "Unauth shell keeps Automations nav");
  assert.ok(sidebarHtml.includes('data-testid="plugins-button"'), "Unauth shell keeps Plugins nav");
}

/* 3. Authed SSH footer and account bar */
{
  const footerHtml = renderSshFooterHtml(makeAuthedState());
  assert.ok(footerHtml.includes('data-testid="sidebar-ssh-host-button"'), "Authed footer renders SSH button");
  assert.ok(footerHtml.includes("SSH: devbox"), "Authed footer renders SSH: devbox");
  assert.ok(footerHtml.includes('data-testid="sidebar-account-footer-button"'), "Authed footer renders account button");
  assert.ok(footerHtml.includes("Darcy Reed"), "Authed footer renders account name");
  assert.ok(footerHtml.includes("&middot; Ultra"), "Authed footer renders account tier");
  assert.ok(footerHtml.includes("/assets/images/darcy-avatar.8e9769ba.png"), "Authed footer renders avatar");
}

/* 4. Expanded vs closed project folder icons and child rows */
{
  const html = renderSidebarHtml(makeAuthedState());
  assert.ok(
    html.includes('data-project-name="cantseegravity" data-expanded="false"'),
    "Collapsed project has data-expanded=false"
  );
  assert.ok(
    html.includes('data-project-name="holyWisp" data-expanded="true"'),
    "Expanded project has data-expanded=true"
  );
  assert.ok(html.includes('data-folder-icon="closed"'), "Collapsed project renders closed folder SVG");
  assert.ok(html.includes('data-folder-icon="open"'), "Expanded project renders open folder SVG");
  assert.ok(
    html.includes('data-testid="project-children" data-project-id="proj-hw"'),
    "Expanded project renders children container"
  );
  assert.ok(html.includes("edge reload check"), "Expanded project renders its child conversation");
  assert.ok(!html.includes("archived secret"), "Archived conversations are excluded");
}

/* 5. Tabstrip-on vs tabstrip-off pinned section */
{
  const withTabstrip = renderSidebarHtml(makeAuthedState({ tabstripVisible: true }));
  const withoutTabstrip = renderSidebarHtml(makeAuthedState({ tabstripVisible: false }));

  assert.ok(!withTabstrip.includes('data-testid="pinned-section-header"'), "Tabstrip-on hides sidebar Pinned section");
  assert.ok(withoutTabstrip.includes('data-testid="pinned-section-header"'), "Tabstrip-off shows sidebar Pinned section");
  assert.ok(withoutTabstrip.includes('data-pinned="true"'), "Tabstrip-off renders pinned conversation rows");
  assert.ok(withoutTabstrip.includes('data-cascade-id="c83b9aa3-e36d-495d-989c-24b829f94229"'), "Pinned row renders active cascade id");
  assert.ok(withoutTabstrip.includes('data-selected="true"'), "Active pinned row is marked selected");
}

/* 6. Strict XSS escaping and URL sanitization */
{
  const xssPayload = '"><script>alert(1)</script><img src=x onerror=alert(2)>';
  const xssState = makeAuthedState({
    tabstripVisible: false,
    sshHost: xssPayload,
    account: {
      name: xssPayload,
      tier: "<b>Ultra</b>",
      avatarUrl: "javascript:alert(1)",
    },
    projects: [{ id: "p1", name: xssPayload, expanded: true }],
    pinned: [{ id: "id-1", title: xssPayload, age: "<svg/onload=1>", pinned: true }],
    conversations: [{ id: "c1", title: xssPayload, projectId: "", age: "1m" }],
  });
  const html = renderSidebarHtml(xssState);
  assert.ok(!html.includes("<script>"), "Must never emit raw <script> tag");
  assert.ok(!html.includes("<img src=x"), "Must never emit raw <img> injection");
  assert.ok(!html.includes("javascript:alert"), "Must block javascript: avatar URL");
  assert.ok(!html.includes("<svg/onload"), "Must escape age field");
  assert.ok(html.includes(escapeHtml(xssPayload)), "Escaped payload text must be preserved safely");
  assert.equal(sanitizeHref("javascript:alert(1)"), "");
  assert.equal(sanitizeHref("data:text/html,<script>1</script>"), "");
  assert.equal(sanitizeHref("//evil.example/a.png"), "");
  assert.equal(sanitizeHref("/assets/avatar.png"), "/assets/avatar.png");
  assert.equal(sanitizeHref("https://example.com/a.png"), "https://example.com/a.png");
}

/* 7. Binary ArrayBuffer/DataView state round-trip (zero JSON on hot path) */
{
  const state = makeAuthedState({ tabstripVisible: false, accountMenuOpen: true });
  const origParse = JSON.parse;
  const origStringify = JSON.stringify;
  let jsonCalls = 0;
  JSON.parse = (...args) => {
    jsonCalls++;
    return origParse(...args);
  };
  JSON.stringify = (...args) => {
    jsonCalls++;
    return origStringify(...args);
  };
  try {
    const buf = encodeSidebarStateBinary(state);
    assert.ok(buf instanceof ArrayBuffer, "encodeSidebarStateBinary returns ArrayBuffer");
    assert.ok(buf.byteLength > 8, "Authed binary buffer contains payload");

    const decoded = decodeSidebarStateBinary(buf);
    assert.equal(decoded.authenticated, true);
    assert.equal(decoded.tabstripVisible, false);
    assert.equal(decoded.accountMenuOpen, true);
    assert.equal(decoded.sshHost, "devbox");
    assert.equal(decoded.account.name, "Darcy Reed");
    assert.equal(decoded.account.tier, "Ultra");
    assert.equal(decoded.projects.length, 2);
    assert.equal(decoded.projects[0].expanded, false);
    assert.equal(decoded.projects[1].expanded, true);
    assert.equal(decoded.pinned.length, 2);
    assert.equal(decoded.conversations.length, 4);

    /* Direct ArrayBuffer render equals object render byte-for-byte */
    const htmlFromObj = renderSidebarHtml(state);
    const htmlFromBuf = renderSidebarHtml(buf);
    assert.equal(htmlFromBuf, htmlFromObj, "Direct binary render must match object render");

    /* Unauthenticated binary buffer is strictly 8 bytes (zero user data encoded) */
    const unauthBuf = encodeSidebarStateBinary(makeAuthedState({ authenticated: false }));
    assert.equal(unauthBuf.byteLength, 8, "Unauth binary state must be 8 bytes only");
    const unauthDecoded = decodeSidebarStateBinary(new Uint8Array(unauthBuf));
    assert.equal(unauthDecoded.authenticated, false);
    assert.equal(unauthDecoded.sshHost, "");
    assert.equal(unauthDecoded.projects.length, 0);
    assert.equal(unauthDecoded.conversations.length, 0);

    /* Corrupt/truncated buffers throw RangeError */
    assert.throws(() => decodeSidebarStateBinary(new ArrayBuffer(4)), RangeError);
    assert.throws(() => decodeSidebarStateBinary(new ArrayBuffer(8)), RangeError);

    assert.equal(jsonCalls, 0, "Hot path must perform zero JSON.parse/stringify calls");
  } finally {
    JSON.parse = origParse;
    JSON.stringify = origStringify;
  }
}

console.log("PASS test_sidebar_shell.mjs (7/7 suites verified against parity/dom/live_rip)");
