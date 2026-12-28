import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertParity, inspectXssSafety } from "./parity_harness.mjs";
import {
  MENUS_STATE_MAGIC,
  MENUS_STATE_VERSION,
  MENU_SURFACE,
  escapeHtml,
  normalizeMenusState,
  renderProfileTriggerHtml,
  renderProfileDropdownHtml,
  renderAppLogoMenuHtml,
  renderTitlebarMoreMenuHtml,
  renderModelPickerHtml,
  renderPermissionsMenuHtml,
  renderAddContextMenuHtml,
  renderSlashMenuHtml,
  renderSortByDropdownHtml,
  renderConversationContextMenuHtml,
  renderTabContextMenuHtml,
  renderProjectContextMenuHtml,
  renderAssistantContextMenuHtml,
  renderUserContextMenuHtml,
  renderMenuOverlayHtml,
  encodeMenusState,
  decodeMenusState,
} from "./menus_dropdowns.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const liveRipDir = path.join(repoRoot, "parity/dom/live_rip");

const refProfileHtml = fs.readFileSync(path.join(liveRipDir, "profile_dropdown.html"), "utf8");
const refContextHtml = fs.readFileSync(path.join(liveRipDir, "context_menus.html"), "utf8");
const refTitlebarMoreHtml = fs.readFileSync(path.join(liveRipDir, "titlebar_more_menu.html"), "utf8");
const refDropdownsHtml = fs.readFileSync(path.join(liveRipDir, "dropdowns.html"), "utf8");
const refSlashHtml = fs.readFileSync(path.join(liveRipDir, "slash_menu.html"), "utf8");
const refLogoHtml = fs.readFileSync(path.join(liveRipDir, "logo_dropdown.html"), "utf8");
const srcCode = fs.readFileSync(path.join(__dirname, "menus_dropdowns.mjs"), "utf8");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test("source hygiene: zero JSON.parse/stringify and pure ASCII bytes", () => {
  const codeOnly = srcCode.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/\bJSON\.(parse|stringify)\b/.test(codeOnly), false);
  for (let i = 0; i < srcCode.length; i++) {
    assert.ok(srcCode.charCodeAt(i) <= 0x7f, `Non-ASCII char at index ${i}`);
  }
});

test("profile dropdown and trigger match parity/dom/live_rip/profile_dropdown.html", () => {
  const triggerHtml = renderProfileTriggerHtml({
    open: true,
    authenticated: true,
    userName: "Darcy Reed",
    planLabel: "Ultra",
  });
  const menuHtml = renderProfileDropdownHtml({
    open: true,
    authenticated: true,
    userName: "Darcy Reed",
    planLabel: "Ultra",
    tabPositionLabel: "Top",
  });

  assert.ok(refProfileHtml.includes(triggerHtml), "Trigger HTML must match live_rip/profile_dropdown.html verbatim");
  assert.ok(refProfileHtml.includes(menuHtml), "Profile dropdown HTML must match live_rip/profile_dropdown.html verbatim");

  assertParity("profile_dropdown", menuHtml, {
    surface: "profile_dropdown",
    expectedRootTag: "div",
  });

  assert.equal(renderProfileDropdownHtml({ open: false }), "");

  const nestedHtml = renderProfileDropdownHtml({
    open: true,
    authenticated: true,
    activeSubmenu: "Tabs & Sidebar",
  });
  assert.ok(nestedHtml.includes('data-submenu-key="Tabs &amp; Sidebar" data-open="1"'));
  assert.ok(nestedHtml.includes('aria-expanded="true"'));
  assert.ok(nestedHtml.includes("Left Sidebar"));

  const anonHtml = renderProfileDropdownHtml({
    open: true,
    authenticated: false,
    userName: "Private User",
    planLabel: "Ultra",
  });
  assert.equal(anonHtml.includes("Private User"), false);
  assert.ok(anonHtml.includes("Sign in"));
});

test("conversation context menu matches parity/dom/live_rip/context_menus.html", () => {
  const closed = renderConversationContextMenuHtml({ open: false });
  assert.equal(closed, "");

  const html = renderConversationContextMenuHtml({
    open: true,
    pinned: true,
    unread: false,
  });

  assert.ok(refContextHtml.includes('data-testid="context-menu-popup"'));
  assertParity("context_menus", html, {
    surface: "context_menus",
    expectedRootTag: "div",
    referenceTestids: [
      "context-menu-popup",
      "conversation-rename-menu-item",
      "conversation-pin-menu-item",
      "conversation-mark-read-menu-item",
      "conversation-open-in-new-tab-menu-item",
      "conversation-copy-submenu",
      "context-menu-submenu-popup",
      "conversation-copy-conversation-name",
      "conversation-copy-conversation-id",
      "conversation-copy-project-name",
      "conversation-fork-fork-in-current-folder",
      "conversation-split-submenu",
      "conversation-split-split-right",
      "conversation-split-split-down",
      "conversation-stop-menu-item",
      "conversation-archive-menu-item",
      "conversation-delete-menu-item",
    ],
  });

  const copyOpen = renderConversationContextMenuHtml({
    open: true,
    pinned: false,
    unread: true,
    activeSubmenu: "copy",
  });
  assert.ok(copyOpen.includes('data-testid="conversation-copy-submenu"'));
  assert.ok(copyOpen.includes('aria-expanded="true"'));
  assert.ok(copyOpen.includes(">Pin<"));
  assert.ok(copyOpen.includes(">Mark Read<"));

  const archived = renderConversationContextMenuHtml({ open: true, archived: true });
  assert.ok(archived.includes('data-testid="conversation-restore-menu-item"'));
  assert.ok(archived.includes("Delete Permanently"));
});

test("titlebar more menu matches parity/dom/live_rip/titlebar_more_menu.html", () => {
  assert.equal(renderTitlebarMoreMenuHtml({ open: false }), "");
  const html = renderTitlebarMoreMenuHtml({
    open: true,
    pinned: true,
    unread: false,
    highlightedIndex: 0,
  });
  assertParity("titlebar_more_menu", html, {
    surface: "titlebar_more_menu",
    extraSurfaces: ["context_menus"],
    expectedRootTag: "div",
    referenceTestids: [
      "titlebar-mark-read-menu-item",
      "plugins-submenu-trigger",
    ],
  });

  const pluginsOpen = renderTitlebarMoreMenuHtml({
    open: true,
    activeSubmenu: "plugins",
  });
  assert.ok(pluginsOpen.includes('data-testid="plugins-submenu-trigger"'));
  assert.ok(pluginsOpen.includes('aria-expanded="true"'));
  assert.ok(pluginsOpen.includes('data-testid="titlebar-plugins-submenu-popup"'));
});

test("sort-by dropdown matches parity/dom/live_rip/dropdowns.html", () => {
  assert.equal(renderSortByDropdownHtml({ open: false }), "");
  const html = renderSortByDropdownHtml({
    open: true,
    sortMode: "manual",
    highlightedIndex: 0,
  });
  assert.ok(refDropdownsHtml.includes(html), "Sort By dropdown must match live_rip/dropdowns.html verbatim");
  assertParity("dropdowns", html, {
    surface: "dropdowns",
    expectedRootTag: "div",
  });
});

test("slash menu matches parity/dom/live_rip/slash_menu.html across closed, / and @ states", () => {
  const closed = renderSlashMenuHtml({ open: false });
  assert.ok(refSlashHtml.includes(closed), "Closed slash menu must match live_rip/slash_menu.html verbatim");

  const openSlash = renderSlashMenuHtml({
    open: true,
    slashTrigger: "/",
    slashQuery: "plan",
    highlightedIndex: 0,
  });
  assert.ok(openSlash.includes('role="listbox"'));
  assert.ok(openSlash.includes('aria-label="Typeahead menu"'));
  assert.ok(openSlash.includes('role="option"'));
  assert.ok(openSlash.includes("/plan"));
  assert.equal(openSlash.includes("/btw"), false);

  const openMention = renderSlashMenuHtml({
    open: true,
    slashTrigger: "@",
    slashQuery: "nope-not-found",
    slashItems: [{ name: "@src/main.c", description: "Entry point" }],
  });
  assert.ok(openMention.includes("No matching mentions"));
});

test("app logo menu with File and Zoom nested submenus", () => {
  assert.equal(refLogoHtml.trim(), "");
  assert.equal(renderAppLogoMenuHtml({ open: false }), "");

  const fileOpen = renderAppLogoMenuHtml({
    open: true,
    activeSubmenu: "file",
    appVersion: "2.43.1",
    sshRemote: true,
  });
  assert.ok(fileOpen.includes('data-testid="app-logo-menu"'));
  assert.ok(fileOpen.includes("Version 2.43.1"));
  assert.ok(fileOpen.includes("New Conversation"));
  assert.ok(fileOpen.includes("Create Project"));
  assert.ok(fileOpen.includes("Stop SSH Server..."));
  assert.ok(fileOpen.includes("Open Command Palette"));

  const zoomOpen = renderAppLogoMenuHtml({
    open: true,
    activeSubmenu: "zoom",
  });
  assert.ok(zoomOpen.includes('data-testid="app-logo-zoom-submenu-popup"'));
  assert.ok(zoomOpen.includes("Zoom In"));
  assert.ok(zoomOpen.includes("Zoom Out"));
  assert.ok(zoomOpen.includes("Reset Zoom"));
});

test("model picker + effort & usage flyouts, permissions, and add context menus", () => {
  assert.equal(renderModelPickerHtml({ open: false }), "");
  const modelHtml = renderModelPickerHtml({
    open: true,
    activeSubmenu: "orchestrator-neon",
    effortLevel: "High",
  });
  assert.ok(modelHtml.includes('data-testid="model-selector-menu"'));
  assert.ok(modelHtml.includes('aria-label="Refresh plan and quota"'));
  assert.ok(modelHtml.includes("Gemini Neon"));
  assert.ok(modelHtml.includes("Orchestrator"));
  assert.ok(modelHtml.includes("Claude Sonnet 5.5"));
  assert.ok(modelHtml.includes('data-testid="model-effort-high" data-checked="" aria-checked="true"'));
  assert.ok(modelHtml.includes("View Usage"));

  assert.equal(renderPermissionsMenuHtml({ open: false }), "");
  const permHtml = renderPermissionsMenuHtml({ open: true, permissionMode: "auto" });
  assert.ok(permHtml.includes("Local Permissions"));
  assert.ok(permHtml.includes("Request Review"));
  assert.ok(permHtml.includes('data-testid="permission-mode-auto" data-checked="" aria-checked="true"'));
  assert.ok(permHtml.includes("From settings"));

  assert.equal(renderAddContextMenuHtml({ open: false }), "");
  const ctxHtml = renderAddContextMenuHtml({ open: true, driveLoggedIn: false });
  assert.ok(ctxHtml.includes("Add Context"));
  assert.ok(ctxHtml.includes("Files"));
  assert.ok(ctxHtml.includes("Folder"));
  assert.ok(ctxHtml.includes("Mentions"));
  assert.ok(ctxHtml.includes("Actions"));
  assert.ok(ctxHtml.includes("Browser"));
  assert.ok(ctxHtml.includes("Drive"));
  assert.ok(ctxHtml.includes("Log in"));
});

test("tab, project, assistant, and user context menus", () => {
  const tabHtml = renderTabContextMenuHtml({
    open: true,
    pinned: true,
    splitActive: true,
    activeSubmenu: "folder_groups",
    folderGroups: ["Work", "Personal"],
  });
  assert.ok(tabHtml.includes("Unsplit to Only This Tab"));
  assert.ok(tabHtml.includes("Folder Groups"));
  assert.ok(tabHtml.includes("New Folder Group"));
  assert.ok(tabHtml.includes("Work"));
  assert.ok(tabHtml.includes("Personal"));

  const projHtml = renderProjectContextMenuHtml({
    open: true,
    targetLabel: "cantseegravity",
    activeSubmenu: "sort",
    sortMode: "last_updated",
  });
  assert.ok(projHtml.includes("cantseegravity"));
  assert.ok(projHtml.includes("New Conversation"));
  assert.ok(projHtml.includes("Folder Trust Settings"));
  assert.ok(projHtml.includes("Remove Project"));
  assert.ok(projHtml.includes('data-testid="group-header-sort-last_updated-item" data-checked=""'));

  const asstHtml = renderAssistantContextMenuHtml({
    open: true,
    feedbackGood: true,
    feedbackBad: false,
  });
  assert.ok(asstHtml.includes("Fork in Current Workspace"));
  assert.ok(asstHtml.includes("Good Response"));
  assert.ok(asstHtml.includes('aria-checked="true"'));

  const userHtml = renderUserContextMenuHtml({
    open: true,
    timestampLabel: "2m ago",
  });
  assert.ok(userHtml.includes("Copy Message"));
  assert.ok(userHtml.includes('data-testid="user-message-undo-menu-item"'));
  assert.ok(userHtml.includes("2m ago"));
});

test("XSS payloads strictly escaped and zero invented csg- classes across all surfaces", () => {
  const xss = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
  const payloads = ['<script>alert("xss")</script>', "<img src=x onerror=alert(1)>"];
  const base = {
    open: true,
    authenticated: true,
    userName: xss,
    planLabel: xss,
    tabPositionLabel: xss,
    appVersion: xss,
    targetLabel: xss,
    timestampLabel: xss,
    slashQuery: "",
    models: [{ id: "m1", label: xss, family: "gemini", inlineSub: xss, isNew: true, hasInfo: true, selected: true }],
    slashItems: [{ name: xss, description: xss }],
    folderGroups: [xss],
  };

  for (const surface of [
    "profile_dropdown",
    "app_logo",
    "titlebar_more",
    "model_picker",
    "permissions",
    "add_context",
    "slash_menu",
    "sort_by",
    "ctx_tab",
    "ctx_project",
    "ctx_conversation",
    "ctx_assistant",
    "ctx_user",
  ]) {
    const html = renderMenuOverlayHtml({ ...base, surface });
    assert.ok(html.length > 0, `Empty render for surface ${surface}`);
    const issues = inspectXssSafety(html, payloads);
    assert.deepEqual(issues, [], `XSS issues on ${surface}: ${issues.join("; ")}`);
    assert.equal(/\bcsg-/.test(html), false, `Invented csg- class on ${surface}`);
    assert.equal(/data-csg-/.test(html), false, `Invented data-csg- attr on ${surface}`);
  }
  assert.equal(escapeHtml(`<&>"'\``), "&lt;&amp;&gt;&quot;&#39;&#96;");
});

test("compact binary ArrayBuffer/DataView state codec round-trip and validation", () => {
  const original = normalizeMenusState({
    surface: "model_picker",
    open: true,
    authenticated: true,
    x: 690,
    y: 716,
    highlightedIndex: 2,
    activeSubmenu: "orchestrator-neon",
    targetId: "c83b9aa3-e36d-495d-989c-24b829f94229",
    targetLabel: "cantseegravity",
    userName: "Darcy Reed",
    planLabel: "Ultra",
    tabPositionLabel: "Bottom",
    appVersion: "2.43.1",
    permissionMode: "request-review",
    sortMode: "last_prompt",
    effortLevel: "Max",
    slashTrigger: "@",
    slashQuery: "menus",
    timestampLabel: "5m ago",
    pinned: true,
    unread: true,
    running: true,
    archived: false,
    splitActive: true,
    feedbackGood: true,
    feedbackBad: false,
    sshRemote: true,
    driveLoggedIn: true,
    models: [
      { id: "m-neon", label: "Gemini Neon", family: "gemini", inlineSub: "Max", isNew: true, hasInfo: true, selected: true },
      { id: "m-claude", label: "Claude Sonnet 5.5", family: "claude", inlineSub: "High", isNew: false, hasInfo: false, selected: false },
    ],
    slashItems: [
      { name: "/btw", description: "Side question" },
      { name: "/plan", description: "Draft plan" },
    ],
    folderGroups: ["Core", "Parity"],
  });

  const buf = encodeMenusState(original);
  assert.ok(buf instanceof ArrayBuffer);
  const dv = new DataView(buf);
  assert.equal(dv.getUint32(0, true), MENUS_STATE_MAGIC);
  assert.equal(dv.getUint8(4), MENUS_STATE_VERSION);
  assert.equal(dv.getUint8(5), MENU_SURFACE.MODEL_PICKER);

  const decoded = decodeMenusState(buf);
  assert.deepEqual(decoded, original);

  const fromView = decodeMenusState(new Uint8Array(buf));
  assert.deepEqual(fromView, original);

  assert.equal(renderMenuOverlayHtml(decoded), renderMenuOverlayHtml(original));

  assert.throws(() => decodeMenusState(new ArrayBuffer(8)), RangeError);
  const badMagic = new ArrayBuffer(16);
  new DataView(badMagic).setUint32(0, 0xdeadbeef, true);
  assert.throws(() => decodeMenusState(badMagic), /Invalid menus state magic/);
});

console.log(`ALL ${passed} TESTS PASSED`);
