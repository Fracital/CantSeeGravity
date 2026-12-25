import fs from "node:fs";
import vm from "node:vm";

const src = fs.readFileSync(new URL("./shortcuts_dispatcher.js", import.meta.url), "utf8");
const inv = JSON.parse(fs.readFileSync(new URL("./shortcuts_inventory.json", import.meta.url), "utf8"));

const routed = [];
const ipcs = [];
const bridgeActions = [];
const fired = [];

const sandbox = {
  console,
  Date,
  Math,
  Number,
  String,
  Array,
  Object,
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

console.log(
  `PASS test_shortcuts_dispatch total=${fired.length} anchors=14 ctrl_shift_o_unbound=ok zoom_seq=0->0.5->1->0.5->0 sort_filter_delete=ok routes=${routesHit} ipc=${ipcHit} palette=${paletteHit} overlay=${overlayHit} actions=${actionHit} unique_routes=${[...new Set(routed)].join(",")}`
);
