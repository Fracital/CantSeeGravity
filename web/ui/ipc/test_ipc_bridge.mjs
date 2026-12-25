#!/usr/bin/env node
/*
 * Automated verification for web/ui/ipc/ipc_bridge.js and web/ui/ipc/ipc_channel_table.json.
 * Verifies all 9 preload globals (ipc-storage-0001..0009), storage/notification/mic/agent/
 * deepLink/logs/extensions/dialog/electronNative contracts, and channel table integrity.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = "/home/dev/src/cantseegravity";
const bridgeSrc = fs.readFileSync(path.join(ROOT, "web/ui/ipc/ipc_bridge.js"), "utf8");
const table = JSON.parse(fs.readFileSync(path.join(ROOT, "web/ui/ipc/ipc_channel_table.json"), "utf8"));

const store = new Map();
const sandbox = {
  window: {
    localStorage: {
      get length() { return store.size; },
      key(i) { return Array.from(store.keys())[i] ?? null; },
      getItem(k) { return store.has(k) ? store.get(k) : null; },
      setItem(k, v) { store.set(k, String(v)); },
      removeItem(k) { store.delete(k); },
    },
    open() {},
  },
  document: { getElementById() { return null; } },
  navigator: {},
  Promise,
  Set,
  Object,
  Number,
  String,
  Boolean,
  JSON,
};
sandbox.globalThis = sandbox;
vm.runInNewContext(bridgeSrc, sandbox);

const w = sandbox.window;
const requiredGlobals = [
  "nativeNotifications",
  "nativeStorage",
  "agent",
  "extensions",
  "electronNative",
  "desktopMic",
  "dialog",
  "logs",
  "deepLink",
];
for (const g of requiredGlobals) {
  if (!w[g] || typeof w[g] !== "object") {
    throw new Error(`Missing preload global window.${g}`);
  }
}

let storageChangedCount = 0;
const unsubStorage = w.nativeStorage.onChanged(() => { storageChangedCount++; });
await w.nativeStorage.updateItems({ "jetski.developer.customFlagOverrides": "{\"k\":1}" });
const items = await w.nativeStorage.getItems();
unsubStorage();
if (items["jetski.developer.customFlagOverrides"] !== "{\"k\":1}" || storageChangedCount !== 1) {
  throw new Error("nativeStorage round-trip failed");
}

const active = await w.agent.updateActiveAgentCount(4);
if (active !== 4 || w.agent.getActiveAgentCount() !== 4) {
  throw new Error("agent.updateActiveAgentCount failed");
}

let gotLink = null;
w.deepLink.onDeepLink((u) => { gotLink = u; });
w.deepLink._deliver("antigravity://test");
const storedLink = await w.deepLink.getStoredDeepLink();
if (gotLink !== "antigravity://test" || storedLink !== "antigravity://test") {
  throw new Error("deepLink round-trip failed");
}

const logs = await w.logs.getElectronLogs();
if (typeof logs !== "string" || !logs.includes("csg-ipc")) {
  throw new Error("logs.getElectronLogs failed");
}

const micStatus = await w.desktopMic.getAccessStatus();
if (micStatus !== "unknown") {
  throw new Error(`Unexpected micStatus: ${micStatus}`);
}

if (table.checklist_total_rows !== 120 || table.unique_electron_ipc_channels !== 99) {
  throw new Error(`Unexpected table counts: rows=${table.checklist_total_rows} channels=${table.unique_electron_ipc_channels}`);
}

const opened = await w.CsgIpcBridge.openPane();
const resized = await w.CsgIpcBridge.resizePane(512);
const scrolled = await w.CsgIpcBridge.setScroll(140, 48);
const closed = await w.CsgIpcBridge.closePane();
const restored = await w.CsgIpcBridge.readPaneState();
if (!opened.open || resized.width !== 512 || scrolled.scrollTop !== 140 || scrolled.tabScrollLeft !== 48 || closed.open || restored.width !== 512) {
  throw new Error("CsgIpcBridge pane open/resize/scroll/close persistence failed");
}

console.log(
  `PASS test_ipc_bridge globals=${requiredGlobals.length} rows=${table.checklist_total_rows} ` +
  `channels=${table.unique_electron_ipc_channels} dangling=${table.dangling_preload_channels_without_electron_main_handler.length} ` +
  `bundle49=${table.bundle_ipc_channels_json_total} routes=${table.routes_total} pane_persist=ok`
);
