import fs from "node:fs";
import vm from "node:vm";

const src = fs.readFileSync(new URL("./shortcuts_dispatcher.js", import.meta.url), "utf8");
const inv = JSON.parse(fs.readFileSync(new URL("./shortcuts_inventory.json", import.meta.url), "utf8"));

const routed = [];
const ipcs = [];
const bridgeActions = [];
const fired = [];
const csgShortcutEvents = [];
const csgPaletteEvents = [];

class FakeCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

const sandbox = {
  console,
  Date,
  Math,
  Number,
  String,
  Array,
  Object,
  CustomEvent: FakeCustomEvent,
  dispatchEvent(ev) {
    if (ev && ev.type === "csg:shortcut") csgShortcutEvents.push(ev.detail);
    if (ev && ev.type === "csg:open-command-palette") csgPaletteEvents.push(ev.detail);
  },
  navigator: { platform: "Linux x86_64", userAgent: "Linux" },
  location: { hash: "" },
  csgRouter: { navigate(r) { routed.push(r); } },
  csgBridge: {
    invoke(ch, p) { ipcs.push({ ch, p }); },
    dispatchAction(a, p) { bridgeActions.push({ a, p }); }
  },
  performance: { now: () => 1000 }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.runInNewContext(src, sandbox);

const ctrl = new sandbox.CsgShortcutsController({
  onAction(detail) {
    fired.push(detail);
  }
});

if (sandbox.CSG_DEFAULT_SHORTCUTS.length !== inv.entries.length) {
  throw new Error(`Count mismatch: JS=${sandbox.CSG_DEFAULT_SHORTCUTS.length} inv=${inv.entries.length}`);
}

let routesHit = 0;
let ipcHit = 0;
let paletteHit = 0;
let overlayHit = 0;
let actionHit = 0;

for (const entry of inv.entries) {
  const detail = ctrl.dispatchAction(entry.actionId, { test: true });
  if (!detail || detail.target !== entry.dispatchTarget) {
    throw new Error(`Target mismatch for ${entry.actionId}: got=${detail && detail.target} want=${entry.dispatchTarget}`);
  }
  if (detail.target.startsWith("route:")) routesHit++;
  else if (detail.target.startsWith("ipc:")) ipcHit++;
  else if (detail.target.startsWith("palette:")) paletteHit++;
  else if (detail.target.startsWith("overlay:")) overlayHit++;
  else actionHit++;
}

if (fired.length !== 105) {
  throw new Error(`Expected 105 fired actions, got ${fired.length}`);
}
if (routed.length !== routesHit) {
  throw new Error(`Expected ${routesHit} router navigations, got ${routed.length}`);
}
if (ipcs.length !== ipcHit) {
  throw new Error(`Expected ${ipcHit} IPC invocations, got ${ipcs.length}`);
}

/* Verify all 14 stock DOM anchor specs & palette sort/filter/delete semantics */
const expectedAnchors = [
  "ask-question-shortcut-badge",
  "ask-question-writein-shortcut-badge",
  "breadcrumb-collapsible-label",
  "breadcrumb-name-skeleton",
  "breadcrumb-segment",
  "empty-file-open-shortcut",
  "palette-conversation-icon",
  "palette-delete-button",
  "palette-filter-archived",
  "palette-filter-scheduled",
  "palette-filter-unread",
  "palette-sort-last_updated",
  "palette-sort-last_user_prompt",
  "sidebar-row-shortcut-badge"
];
if (!Array.isArray(sandbox.CSG_SHORTCUT_ANCHOR_SPECS) || sandbox.CSG_SHORTCUT_ANCHOR_SPECS.length !== 14) {
  throw new Error(`Expected 14 CSG_SHORTCUT_ANCHOR_SPECS, got ${sandbox.CSG_SHORTCUT_ANCHOR_SPECS && sandbox.CSG_SHORTCUT_ANCHOR_SPECS.length}`);
}
for (const tid of expectedAnchors) {
  const spec = sandbox.CSG_SHORTCUT_ANCHOR_SPECS.find((a) => a.testId === tid);
  if (!spec || !spec.checklistId || !spec.cls) {
    throw new Error(`Missing anchor spec for ${tid}`);
  }
}

/* Verify palette sort (last_updated vs last_user_prompt), filter (unread/archived/scheduled), and delete */
ctrl.setMode("Conversations");
const beforeSortFirst = ctrl.buildGroups()[0].items[0].id;
if (!ctrl.setSortBy("last_user_prompt")) throw new Error("setSortBy(last_user_prompt) failed");
const afterSortFirst = ctrl.buildGroups()[0].items[0].id;
if (beforeSortFirst === afterSortFirst) throw new Error(`Sort order did not change: ${beforeSortFirst} vs ${afterSortFirst}`);
ctrl.setSortBy("last_updated");

if (!ctrl.toggleFilter("unread")) throw new Error("toggleFilter(unread) failed");
const unreadCount = ctrl.buildGroups()[0].items.length;
if (unreadCount === 0 || unreadCount >= 13) throw new Error(`Unexpected unread filtered count: ${unreadCount}`);
ctrl.toggleFilter("unread");

if (!ctrl.toggleFilter("archived")) throw new Error("toggleFilter(archived) failed");
if (ctrl.buildGroups().length !== 0) throw new Error("Expected 0 archived conversations initially");
ctrl.toggleFilter("archived");

if (!ctrl.toggleFilter("scheduled")) throw new Error("toggleFilter(scheduled) failed");
if (ctrl.buildGroups().length !== 0) throw new Error("Expected 0 scheduled conversations initially");
ctrl.toggleFilter("scheduled");

const delRes = ctrl.dispatchAction("palette.deleteConversation", { id: "conv:kewl" });
if (!delRes || !delRes.payload || !delRes.payload.removed) {
  throw new Error("palette.deleteConversation did not remove conv:kewl");
}

/* Regression check: Ctrl+Shift+O / Shift+Cmd+O must NOT be bound anywhere in DEFAULT_SHORTCUTS */
for (const entry of sandbox.CSG_DEFAULT_SHORTCUTS) {
  if ((entry.winLinux || []).some((c) => c.toLowerCase() === "ctrl+shift+o") ||
      (entry.macOS || []).some((c) => c.includes("⇧⌘O") || c.toLowerCase() === "shift+cmd+o")) {
    throw new Error(`Stale Ctrl+Shift+O binding found on ${entry.actionId}`);
  }
}

/* Verify zoomIn / zoomOut / zoomReset state transitions (hubZoom.js: ZOOM_STEP=0.5) */
const zReset0 = ctrl.dispatchAction("zoomReset");
const zIn1 = ctrl.dispatchAction("zoomIn");
const zIn2 = ctrl.dispatchAction("zoomIn");
const zOut1 = ctrl.dispatchAction("zoomOut");
const zResetEnd = ctrl.dispatchAction("zoomReset");
if (zReset0.payload.zoomLevel !== 0 ||
    zIn1.payload.zoomLevel !== 0.5 ||
    zIn2.payload.zoomLevel !== 1 ||
    zOut1.payload.zoomLevel !== 0.5 ||
    zResetEnd.payload.zoomLevel !== 0) {
  throw new Error(`Unexpected zoom sequence: ${JSON.stringify([zReset0.payload, zIn1.payload, zIn2.payload, zOut1.payload, zResetEnd.payload])}`);
}

/* Wave 34d: Verify all required sidebar/aux/navigation combos fire csg:shortcut with { actionId, shortcut } */
let keydownHandler = null;
sandbox.document = {
  documentElement: { setAttribute() {}, removeAttribute() {} },
  addEventListener(ev, fn) { if (ev === "keydown") keydownHandler = fn; },
  dispatchEvent() {}
};
sandbox.addEventListener = () => {};
ctrl.mount({ querySelector() { return null; } });

function fireKey(opts) {
  let prevented = false;
  const ev = {
    ctrlKey: Boolean(opts.ctrl),
    shiftKey: Boolean(opts.shift),
    altKey: Boolean(opts.alt),
    metaKey: Boolean(opts.meta),
    key: opts.key,
    code: opts.code || "",
    target: null,
    preventDefault() { prevented = true; },
    stopPropagation() {}
  };
  const before = csgShortcutEvents.length;
  keydownHandler(ev);
  const emitted = csgShortcutEvents.slice(before);
  return { prevented, emitted };
}

const wave34dChecks = [
  { label: "Ctrl+W",       ev: { ctrl: true, key: "w" },             action: "closeTab" },
  { label: "Ctrl+T",       ev: { ctrl: true, key: "t" },             action: "openNewAuxTab" },
  { label: "Ctrl+Shift+T", ev: { ctrl: true, shift: true, key: "T" }, action: "reopenClosedAuxTab" },
  { label: "Ctrl+B",       ev: { ctrl: true, key: "b" },             action: "sidebar.toggleSidebar" },
  { label: "Ctrl+Shift+B", ev: { ctrl: true, shift: true, key: "B" }, action: "toggleAuxPane" },
  { label: "Ctrl+Alt+B",   ev: { ctrl: true, alt: true, key: "b" },  action: "toggleAuxPane" },
  { label: "Ctrl+Shift+M", ev: { ctrl: true, shift: true, key: "M" }, action: "toggleMaximizeAuxPane" },
  { label: "Ctrl+Alt+O",   ev: { ctrl: true, alt: true, key: "o" },  action: "toggleOverviewPanel" },
  { label: "Ctrl+N",       ev: { ctrl: true, key: "n" },             action: "openNewConversation" },
  { label: "Ctrl+,",       ev: { ctrl: true, key: "," },             action: "settings.open" },
  { label: "Ctrl+P",       ev: { ctrl: true, key: "p" },             action: "openCommandPalette" },
  { label: "Ctrl+Shift+P", ev: { ctrl: true, shift: true, key: "P" }, action: "openCommandPaletteWithPrefix" },
  { label: "Ctrl+J",       ev: { ctrl: true, key: "j" },             action: "toggleBottomPane" },
  { label: "Ctrl+`",       ev: { ctrl: true, key: "`" },             action: "toggleBottomPane" },
  { label: "Ctrl+Shift+`", ev: { ctrl: true, shift: true, key: "~" }, action: "openNewTerminalTab" },
  { label: "Ctrl+D",       ev: { ctrl: true, key: "d" },             action: "splitConvoHorizontal" },
  { label: "Ctrl+Shift+D", ev: { ctrl: true, shift: true, key: "D" }, action: "splitConvoVertical" },
  { label: "Ctrl+/",       ev: { ctrl: true, key: "/" },             action: "toggleModelSelector" },
  { label: "Ctrl+;",       ev: { ctrl: true, key: ";" },             action: "toggleProjectSelector" },
  { label: "Ctrl+.",       ev: { ctrl: true, key: "." },             action: "toggleEnvironmentSelector" },
  { label: "Alt+Left",     ev: { alt: true, key: "ArrowLeft" },      action: "goBack" },
  { label: "Alt+Right",    ev: { alt: true, key: "ArrowRight" },     action: "goForward" }
];
for (let d = 1; d <= 9; d++) {
  wave34dChecks.push({ label: `Ctrl+${d}`, ev: { ctrl: true, key: String(d) }, action: `sidebar.selectItem${d}` });
}

for (const chk of wave34dChecks) {
  const res = fireKey(chk.ev);
  if (!res.prevented || res.emitted.length === 0 || res.emitted[0].actionId !== chk.action || !res.emitted[0].shortcut) {
    throw new Error(`Wave 34d check failed for ${chk.label}: ${JSON.stringify(res)}`);
  }
}

/* Wave 34d: Browser-reserved reload & DevTools shortcuts must NEVER be intercepted in web mode */
const browserReserved = [
  { label: "Ctrl+R",       ev: { ctrl: true, key: "r", code: "KeyR" } },
  { label: "Ctrl+Shift+R", ev: { ctrl: true, shift: true, key: "R", code: "KeyR" } },
  { label: "Meta+R",       ev: { meta: true, key: "r", code: "KeyR" } },
  { label: "F5",           ev: { key: "F5", code: "F5" } },
  { label: "F12",          ev: { key: "F12", code: "F12" } },
  { label: "Ctrl+Shift+I", ev: { ctrl: true, shift: true, key: "I", code: "KeyI" } }
];
for (const br of browserReserved) {
  const res = fireKey(br.ev);
  if (res.prevented || res.emitted.length > 0) {
    throw new Error(`Browser-reserved ${br.label} was intercepted: ${JSON.stringify(res)}`);
  }
}

/* Wave 38e: Verify Ctrl+Shift+P and Ctrl+K both emit csg:open-command-palette */
const palBefore = csgPaletteEvents.length;
const resCmdPal = fireKey({ ctrl: true, shift: true, key: "P" });
const resConvoPal = fireKey({ ctrl: true, key: "k" });
const palEmitted = csgPaletteEvents.slice(palBefore);
if (!resCmdPal.prevented || !resConvoPal.prevented || palEmitted.length < 2 ||
    palEmitted[0].mode !== "Commands" || palEmitted[1].mode !== "Conversations") {
  throw new Error(`Wave 38e palette dispatch failed: ${JSON.stringify({ resCmdPal, resConvoPal, palEmitted })}`);
}

console.log(
  `PASS test_shortcuts_dispatch total=${fired.length} wave34d_combos=${wave34dChecks.length} wave38e_palette_events=${palEmitted.length} browser_reserved_clean=${browserReserved.length} anchors=14 ctrl_shift_o_unbound=ok zoom_seq=0->0.5->1->0.5->0 sort_filter_delete=ok routes=${routesHit} ipc=${ipcHit} palette=${paletteHit} overlay=${overlayHit} actions=${actionHit} unique_routes=${[...new Set(routed)].join(",")}`
);
