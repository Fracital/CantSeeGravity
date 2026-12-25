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

console.log(
  `PASS test_shortcuts_dispatch total=${fired.length} routes=${routesHit} ipc=${ipcHit} palette=${paletteHit} overlay=${overlayHit} actions=${actionHit} unique_routes=${[...new Set(routed)].join(",")}`
);
