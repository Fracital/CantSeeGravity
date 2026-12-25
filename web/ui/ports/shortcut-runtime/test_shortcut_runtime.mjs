#!/usr/bin/env node
/*
 * Exhaustive runtime dispatch test for web/ui/ports/shortcut-runtime/shortcut_runtime.js.
 * Fires EVERY SINGLE reference binding row (all 127 rows: 104 key-bound rows on both
 * Win/Linux and macOS + 23 palette-only/user-bindable actions), verifies surfaceId=16,
 * eventId in 2700..2899, zero missing, zero wrong key, zero wrong target.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const CSGShortcutRuntime = require("./shortcut_runtime.js");
const registry = JSON.parse(fs.readFileSync(path.join(__dirname, "shortcut_registry.json"), "utf8"));

const MOD_CTRL = CSGShortcutRuntime.MOD_CTRL;
const MOD_ALT = CSGShortcutRuntime.MOD_ALT;
const MOD_SHIFT = CSGShortcutRuntime.MOD_SHIFT;
const MOD_META = CSGShortcutRuntime.MOD_META;

function makeKeyEvent(type, mods, key, code) {
  let prevented = false;
  let stopped = false;
  return {
    type,
    ctrlKey: Boolean(mods & MOD_CTRL),
    altKey: Boolean(mods & MOD_ALT),
    shiftKey: Boolean(mods & MOD_SHIFT),
    metaKey: Boolean(mods & MOD_META),
    key: key || "",
    code: code || "",
    preventDefault() { prevented = true; },
    stopImmediatePropagation() { stopped = true; },
    get prevented() { return prevented; },
    get stopped() { return stopped; }
  };
}

let routeDispatches = 0;
let ipcDispatches = 0;
let paletteDispatches = 0;
let overlayDispatches = 0;
let actionDispatches = 0;
const uniqueRoutes = new Set();
const uniqueIpc = new Set();

const rt = CSGShortcutRuntime.createShortcutRuntime(registry, {
  bindWebDisabled: true,
  onRoute(r) { routeDispatches++; uniqueRoutes.add(r); },
  onIpc(ch) { ipcDispatches++; uniqueIpc.add(ch); },
  onPalette() { paletteDispatches++; },
  onOverlay() { overlayDispatches++; },
  onAction() { actionDispatches++; }
});

if (rt.surfaceId !== 16) {
  console.error("FAIL: surfaceId expected 16, got", rt.surfaceId);
  process.exit(1);
}

/* 1. Critical regression checks (why shortcuts differed before) */
{
  const evNewWin = makeKeyEvent("keydown", MOD_CTRL | MOD_SHIFT, "N", "KeyN");
  const resNewWin = rt.dispatchEvent(evNewWin, { isMacOS: false, scope: "window" });
  if (!resNewWin || resNewWin.dispatchTarget !== "ipc:menu:new-window" || !evNewWin.prevented || !evNewWin.stopped) {
    console.error("FAIL: Ctrl+Shift+N did not dispatch ipc:menu:new-window", resNewWin);
    process.exit(1);
  }

  const evNewConvo = makeKeyEvent("keydown", MOD_CTRL, "n", "KeyN");
  const resNewConvo = rt.dispatchEvent(evNewConvo, { isMacOS: false, scope: "global" });
  if (!resNewConvo || resNewConvo.actionId !== "openNewConversation") {
    console.error("FAIL: Ctrl+N did not dispatch openNewConversation", resNewConvo);
    process.exit(1);
  }

  const evSplitTerm = makeKeyEvent("keydown", MOD_CTRL | MOD_SHIFT, "%", "Digit5");
  const resSplitTerm = rt.dispatchEvent(evSplitTerm, { isMacOS: false, scope: "terminal" });
  if (!resSplitTerm || resSplitTerm.actionId !== "createSplitTerminal") {
    console.error("FAIL: Ctrl+Shift+Digit5 did not dispatch createSplitTerminal", resSplitTerm);
    process.exit(1);
  }

  const evMention = makeKeyEvent("keydown", MOD_CTRL, "l", "KeyL");
  const resMention = rt.dispatchEvent(evMention, { isMacOS: false, scope: "editor" });
  if (!resMention || resMention.actionId !== "mentionSelection") {
    console.error("FAIL: Ctrl+L in editor did not dispatch mentionSelection", resMention);
    process.exit(1);
  }

  /* Wave 9 #1024: Ctrl+Shift+O and Shift+Cmd+O must NOT match or preventDefault */
  const evCtrlShiftO = makeKeyEvent("keydown", MOD_CTRL | MOD_SHIFT, "O", "KeyO");
  const resCtrlShiftO = rt.dispatchEvent(evCtrlShiftO, { isMacOS: false, scope: "global" });
  if (resCtrlShiftO !== null || evCtrlShiftO.prevented) {
    console.error("FAIL: Ctrl+Shift+O must be unbound", resCtrlShiftO);
    process.exit(1);
  }
  const evCmdShiftO = makeKeyEvent("keydown", MOD_META | MOD_SHIFT, "O", "KeyO");
  const resCmdShiftO = rt.dispatchEvent(evCmdShiftO, { isMacOS: true, scope: "global" });
  if (resCmdShiftO !== null || evCmdShiftO.prevented) {
    console.error("FAIL: Shift+Cmd+O must be unbound", resCmdShiftO);
    process.exit(1);
  }

  /* Wave 10 #1350: Zoom shortcuts (Ctrl+=, Ctrl++, Ctrl+-, Ctrl+0) + persistence */
  const memStore = new Map();
  globalThis.localStorage = {
    getItem(k) { return memStore.has(k) ? memStore.get(k) : null; },
    setItem(k, v) { memStore.set(k, String(v)); }
  };
  const evZoomIn1 = makeKeyEvent("keydown", MOD_CTRL, "=", "Equal");
  const resZ1 = rt.dispatchEvent(evZoomIn1, { isMacOS: false, scope: "window" });
  if (!resZ1 || resZ1.dispatchTarget !== "ipc:menu:hub-zoom-in" || !resZ1.zoom || resZ1.zoom.zoomLevel !== 0.5) {
    console.error("FAIL: Ctrl+= did not zoom in to +0.5", resZ1);
    process.exit(1);
  }
  const evZoomIn2 = makeKeyEvent("keydown", MOD_CTRL | MOD_SHIFT, "+", "Equal");
  const resZ2 = rt.dispatchEvent(evZoomIn2, { isMacOS: false, scope: "window" });
  if (!resZ2 || resZ2.dispatchTarget !== "ipc:menu:hub-zoom-in" || !resZ2.zoom || resZ2.zoom.zoomLevel !== 1.0) {
    console.error("FAIL: Ctrl+Shift++ did not zoom in to +1.0", resZ2);
    process.exit(1);
  }
  const evZoomOut = makeKeyEvent("keydown", MOD_CTRL, "-", "Minus");
  const resZ3 = rt.dispatchEvent(evZoomOut, { isMacOS: false, scope: "window" });
  if (!resZ3 || resZ3.dispatchTarget !== "ipc:menu:hub-zoom-out" || !resZ3.zoom || resZ3.zoom.zoomLevel !== 0.5) {
    console.error("FAIL: Ctrl+- did not zoom out to +0.5", resZ3);
    process.exit(1);
  }
  const evZoomReset = makeKeyEvent("keydown", MOD_CTRL, "0", "Digit0");
  const resZ4 = rt.dispatchEvent(evZoomReset, { isMacOS: false, scope: "window" });
  if (!resZ4 || resZ4.dispatchTarget !== "ipc:menu:hub-reset-zoom" || !resZ4.zoom || resZ4.zoom.zoomLevel !== 0) {
    console.error("FAIL: Ctrl+0 did not reset zoom to 0", resZ4);
    process.exit(1);
  }
  delete globalThis.localStorage;

  /* Wave 10 #1351: Ctrl+, must fire csg:open-settings on window */
  const prevWin = globalThis.window;
  const prevCE = globalThis.CustomEvent;
  let openSettingsEvents = 0;
  globalThis.CustomEvent = function (type, init) { this.type = type; this.detail = init && init.detail; };
  globalThis.window = {
    history: { pushState() {} },
    dispatchEvent(ev) { if (ev && ev.type === "csg:open-settings") openSettingsEvents++; }
  };
  const evSettings = makeKeyEvent("keydown", MOD_CTRL, ",", "Comma");
  const resSettings = rt.dispatchEvent(evSettings, { isMacOS: false, scope: "global" });
  /* Also test CDP keydown without text (key="" / code="Comma") */
  const evSettingsNoText = makeKeyEvent("keydown", MOD_CTRL, "", "Comma");
  const resSettingsNoText = rt.dispatchEvent(evSettingsNoText, { isMacOS: false, scope: "global" });
  globalThis.window = prevWin;
  globalThis.CustomEvent = prevCE;
  if (!resSettings || resSettings.actionId !== "settings.open" ||
      !resSettingsNoText || resSettingsNoText.actionId !== "settings.open" ||
      openSettingsEvents !== 2) {
    console.error("FAIL: Ctrl+, did not emit csg:open-settings (with & without text)", {
      resSettings, resSettingsNoText, openSettingsEvents
    });
    process.exit(1);
  }

  const evStopVoice = makeKeyEvent("keyup", 0, "m", "KeyM");
  const resStopVoice = rt.dispatchEvent(evStopVoice, { isMacOS: false, scope: "composer", isHold: true });
  if (!resStopVoice || resStopVoice.actionId !== "stopVoiceRecording") {
    console.error("FAIL: keyup M did not dispatch stopVoiceRecording", resStopVoice);
    process.exit(1);
  }
}

/* 2. Exhaustive fire of EVERY SINGLE row (all 127 rows) */
const rtAll = CSGShortcutRuntime.createShortcutRuntime(registry, {
  bindWebDisabled: true,
  onRoute(r) { routeDispatches++; uniqueRoutes.add(r); },
  onIpc(ch) { ipcDispatches++; uniqueIpc.add(ch); },
  onPalette() { paletteDispatches++; },
  onOverlay() { overlayDispatches++; },
  onAction() { actionDispatches++; }
});

let winFired = 0;
let macFired = 0;
let paletteActionFired = 0;
let webDisabledFired = 0;
let missing = 0;
let wrongKey = 0;
let wrongTarget = 0;

for (const row of registry.rows) {
  if (row.eventId < 2700 || row.eventId > 2899) {
    console.error("FAIL: eventId out of range 2700..2899:", row.eventId, row.actionId);
    process.exit(1);
  }
  if (!row.actionId || !row.label || !row.dispatchTarget) {
    missing++;
    continue;
  }

  if (!row.hasKeybinding) {
    const res = rtAll.dispatchAction(row.actionId);
    if (!res) {
      missing++;
    } else if (res.dispatchTarget !== row.dispatchTarget) {
      wrongTarget++;
    } else {
      paletteActionFired++;
      if (row.disableInWeb) webDisabledFired++;
    }
    continue;
  }

  const winEv = makeKeyEvent(row.eventType, row.winMods, row.winKey, row.winCode);
  const winMatches = rtAll.matchAll(winEv, { isMacOS: false, scope: row.scope, isHold: row.isHold });
  const winHit = winMatches.find(m => m.id === row.id);

  const macEv = makeKeyEvent(row.eventType, row.macMods, row.macKey, row.macCode);
  const macMatches = rtAll.matchAll(macEv, { isMacOS: true, scope: row.scope, isHold: row.isHold });
  const macHit = macMatches.find(m => m.id === row.id);

  if (!winHit || !macHit) {
    wrongKey++;
    console.error("FAIL: row mismatch", row.id, row.actionId, { winHit: Boolean(winHit), macHit: Boolean(macHit) });
    continue;
  }

  const fired = rtAll.dispatchRowById(row.id, winEv);
  if (!fired) {
    missing++;
  } else if (fired.dispatchTarget !== row.dispatchTarget) {
    wrongTarget++;
  } else {
    winFired++;
    macFired++;
    if (row.disableInWeb) webDisabledFired++;
  }
}

const stats = rtAll.getStats();
if (missing !== 0 || wrongKey !== 0 || wrongTarget !== 0 || stats.uniqueRowsFired !== registry.rows.length) {
  console.error("FAIL test_shortcut_runtime", {
    totalRows: registry.rows.length,
    uniqueRowsFired: stats.uniqueRowsFired,
    missing,
    wrongKey,
    wrongTarget
  });
  process.exit(1);
}

console.log(
  `PASS test_shortcut_runtime_js surfaceId=${stats.surfaceId} eventRange=${stats.eventRange.join("..")} ` +
  `total=${registry.rows.length} rows_fired=${stats.uniqueRowsFired}/${registry.rows.length} ` +
  `win_fired=${winFired} mac_fired=${macFired} palette_actions=${paletteActionFired} web_disabled=${webDisabledFired} ` +
  `routes=${uniqueRoutes.size} ipc_channels=${uniqueIpc.size} missing=${missing} wrong_key=${wrongKey} wrong_target=${wrongTarget}`
);
