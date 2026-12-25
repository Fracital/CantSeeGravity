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
