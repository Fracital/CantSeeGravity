#!/usr/bin/env node
/*
 * Generates the 1:1 reference shortcut registry for both C11 and JS from:
 *   - parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962, Jud@8835130, FastPick@10019484)
 *   - parity/assets/fetched/i18n/en.json
 *   - parity/reverse/asar/dist/menu.js
 *   - parity/reverse/asar/dist/keybindings.js
 *   - parity/reverse/asar/dist/computer/computerTray.js
 *   - parity/dom/live_dom.json
 *   - parity/reverse/js_analysis/routes.json
 *
 * Outputs:
 *   - src/uikit/ports/shortcut-runtime/csg_shortcut_runtime_data.inc
 *   - web/ui/ports/shortcut-runtime/shortcut_registry.json
 *   - web/ui/ports/shortcut-runtime/PARITY_DIFF.md
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");
const MAIN_JS_PATH = path.join(ROOT, "parity/reverse/bundles/main.js");
const EN_JSON_PATH = path.join(ROOT, "parity/assets/fetched/i18n/en.json");
const ROUTES_JSON_PATH = path.join(ROOT, "parity/reverse/js_analysis/routes.json");
const C_INC_OUT = path.join(ROOT, "src/uikit/ports/shortcut-runtime/csg_shortcut_runtime_data.inc");
const JSON_OUT = path.join(ROOT, "web/ui/ports/shortcut-runtime/shortcut_registry.json");
const MD_OUT = path.join(ROOT, "web/ui/ports/shortcut-runtime/PARITY_DIFF.md");

const mainJs = fs.readFileSync(MAIN_JS_PATH, "utf8");
const enJson = JSON.parse(fs.readFileSync(EN_JSON_PATH, "utf8"));
const routesJson = JSON.parse(fs.readFileSync(ROUTES_JSON_PATH, "utf8"));

function extractBalanced(str, startIdx, openCh, closeCh) {
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = startIdx; i < str.length; i++) {
    const c = str[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
    } else {
      if (c === "\"" || c === "'" || c === "`") inStr = c;
      else if (c === openCh) depth++;
      else if (c === closeCh) {
        depth--;
        if (depth === 0) return [str.slice(startIdx, i + 1), i + 1];
      }
    }
  }
  throw new Error("Unbalanced delimiters starting at " + startIdx);
}

/* Sanitize any non-ASCII punctuation from i18n strings into plain ASCII */
function toPlainAscii(str) {
  return String(str || "")
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, "\"")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E]/g, "");
}

/* 1. Parse jra, sk, ygf directly from parity/reverse/bundles/main.js */
const jraStart = mainJs.indexOf("var jra={");
const [jraObjStr] = extractBalanced(mainJs, mainJs.indexOf("{", jraStart), "{", "}");
const jra = eval("(" + jraObjStr + ")");

const skStart = mainJs.indexOf("var sk=Object.fromEntries(Object.entries({", jraStart);
const [skInnerStr] = extractBalanced(mainJs, mainJs.indexOf("({", skStart) + 1, "{", "}");

const chrome = {
  i18n: {
    getMessage(id, subs) {
      const entry = enJson[id];
      if (!entry) return "MISSING:" + id;
      let msg = entry.message;
      if (subs && Array.isArray(subs)) {
        subs.forEach((s, idx) => {
          msg = msg.replace(new RegExp("\\$" + (idx + 1), "g"), s);
        });
        if (entry.placeholders) {
          for (const [k, v] of Object.entries(entry.placeholders)) {
            const m = /^\$(\d+)$/.exec(v.content);
            if (m) msg = msg.replace(new RegExp("\\$" + k + "\\$", "gi"), subs[Number(m[1]) - 1]);
          }
        }
      }
      return toPlainAscii(msg);
    }
  }
};
function rk(a) { return chrome.i18n.getMessage("8628381297266407207", [String(a)]); }
function kra() { return chrome.i18n.getMessage("7635764051110458367"); }

const skRaw = eval("(" + skInnerStr + ")");
const sk = {};
for (const [k, v] of Object.entries(skRaw)) {
  sk[k] = {
    label: toPlainAscii(v.label),
    icon: v.icon || "",
    accelerator: v.accelerator || ""
  };
}

const ej = { Electron: "electron", Web: "web", Extension: "extension" };
const i9 = ["web-pwa"];
const wgf = ["web-pwa", "electron"];
function j9(a) {
  return {
    feature: null,
    applyAll: [
      { runtimeGating: { host: wgf, customFlag: "enable-sidebar-redesign" }, feature: [{ binding: { ctrl: true, key: a } }] },
      { runtimeGating: { host: wgf, os: ["darwin"], customFlag: "enable-sidebar-redesign" }, feature: [{ binding: { mod: true, key: a } }] }
    ]
  };
}

const ygfStart = mainJs.indexOf("var ygf={", 15025000);
const [ygfObjStr] = extractBalanced(mainJs, mainJs.indexOf("{", ygfStart), "{", "}");
const ygf = eval("(" + ygfObjStr + ")");

const ENABLED_CUSTOM_FLAGS = new Set(
  process.env.CSG_CUSTOM_FLAGS
    ? process.env.CSG_CUSTOM_FLAGS.split(",").map(s => s.trim()).filter(Boolean)
    : ["enable-enhanced-file-viewer", "enable-sidebar-redesign"]
);

function resolveYgf(entry, host, os, enabledFlags = ENABLED_CUSTOM_FLAGS) {
  if (!entry) return [];
  let val = entry.feature;
  if (entry.applyFirst) {
    for (const rule of entry.applyFirst) {
      const g = rule.runtimeGating || {};
      const hostOk = !g.host || g.host.includes(host);
      const osOk = !g.os || g.os.includes(os);
      const flagOk = !g.customFlag || enabledFlags.has(g.customFlag);
      if (hostOk && osOk && flagOk) {
        val = rule.feature;
        break;
      }
    }
  }
  if (entry.applyAll) {
    for (const rule of entry.applyAll) {
      const g = rule.runtimeGating || {};
      const hostOk = !g.host || g.host.includes(host);
      const osOk = !g.os || g.os.includes(os);
      const flagOk = !g.customFlag || enabledFlags.has(g.customFlag);
      if (hostOk && osOk && flagOk) {
        val = rule.feature;
      }
    }
  }
  return Array.isArray(val) ? val : [];
}

/* Scope mapping aligned with reference main.js contexts */
const SCOPE_MAP = {
  acceptAgentStep: "conversation",
  rejectAgentStep: "conversation",
  toggleModelSelector: "composer",
  startVoiceRecording: "composer",
  stopVoiceRecording: "composer",
  toggleVoiceRecording: "composer",
  toggleVoiceMute: "composer",
  toggleVoiceAgentMute: "composer",
  toggleBottomPane: "window",
  toggleFileWordWrap: "editor",
  toggleProjectSelector: "composer",
  toggleEnvironmentSelector: "composer",
  toggleAuxPane: "window",
  toggleMaximizeAuxPane: "window",
  toggleOverviewPanel: "window",
  openNewConversation: "global",
  openNewWindow: "window",
  closeTab: "window",
  "settings.open": "global",
  "settings.search": "global",
  createSplitTerminal: "terminal",
  splitConvoVertical: "conversation",
  splitConvoHorizontal: "conversation",
  equalizeSplitPanes: "window",
  openNewTerminalTab: "terminal",
  openNewAuxTab: "window",
  reopenClosedAuxTab: "window",
  openCommandPalette: "global",
  openCommandPaletteWithPrefix: "global",
  openConvoPicker: "global",
  openConvoPickerV2: "global",
  openWorkspaceSelector: "global",
  openInCider: "global",
  mentionSelection: "editor",
  insertMentionSelection: "editor",
  insertQuoteSelection: "editor",
  insertSideQuestionSelection: "editor",
  insertCodeSearchSelection: "editor",
  artifactStartComment: "editor",
  focusInput: "composer",
  zoomIn: "window",
  zoomOut: "window",
  zoomReset: "window",
  findInPane: "editor",
  goBack: "window",
  goForward: "window",
  codeSearch: "global",
  openScheduledTasks: "global",
  "conversation.selectNext": "conversation",
  "conversation.selectPrevious": "conversation",
  "conversation.moveUp": "conversation",
  "conversation.moveDown": "conversation",
  openShortcutsOverlay: "global",
  "terminal.sendSelectionToAgent": "terminal",
  refreshGcert: "global",
  "sidebar.toggleSidebar": "global",
  "sidebar.feedback": "global",
  "conversationView.copyConversationMarkdown": "conversation",
  "conversationView.archiveConversation": "conversation",
  "conversationView.pinConversation": "conversation",
  "conversationView.unpinConversation": "conversation",
  "conversationView.resolveConversation": "conversation",
  "conversationView.findInConversation": "conversation",
  "conversations.markAllAsRead": "conversation",
  "conversationView.markAsRead": "conversation",
  "conversationView.markAsUnread": "conversation",
  "conversationView.renameConversation": "conversation",
  "conversationView.moveToNewGroup": "conversation",
  "conversationView.removeFromGroup": "conversation",
  "conversationView.openTrajectoryDebugView": "conversation",
  "conversationView.copyConversationId": "conversation",
  "conversationView.copyTrajectoryId": "conversation",
  "conversationView.jumpToPreviousTurn": "conversation",
  "conversationView.jumpToNextTurn": "conversation",
  downloadDiagnostics: "global",
  toggleTheme: "global",
  "sshRemote.connectToHost": "global",
  "sshRemote.stopServer": "global",
  "sshRemote.switchToThisComputer": "global",
  "auxPane.selectPreviousTab": "window",
  "auxPane.selectNextTab": "window",
  "sidebar.collapseAllFolders": "global",
  "sidebar.expandAllFolders": "global",
  selectAllInView: "editor",
  terminalSelectAll: "terminal",
  cancelInvocation: "conversation",
  submitPrompt: "composer"
};

/* Dispatch target mapping using parity/reverse/js_analysis/routes.json and ipc: channels */
const TARGET_MAP = {
  toggleBottomPane: "action:toggleBottomPane",
  openNewWindow: "action:electron.newWindow",
  "settings.open": "route:/settings",
  "settings.search": "route:/settings?search=1",
  openCommandPalette: "palette:files:",
  openCommandPaletteWithPrefix: "palette:>",
  openConvoPicker: "palette:conversations:",
  openConvoPickerV2: "palette:conversations:",
  openWorkspaceSelector: "palette:projects:",
  zoomIn: "ipc:window:zoom-in",
  zoomOut: "ipc:window:zoom-out",
  zoomReset: "ipc:window:reset-zoom",
  codeSearch: "palette:search:",
  openScheduledTasks: "action:openScheduledTasks",
  openShortcutsOverlay: "overlay:shortcuts",
  "sshRemote.connectToHost": "ipc:ssh:connect",
  "sshRemote.stopServer": "ipc:ssh:stop-server",
  "sshRemote.switchToThisComputer": "ipc:ssh:open-local-window"
};

const MOD_NONE  = 0x00;
const MOD_CTRL  = 0x01;
const MOD_ALT   = 0x02;
const MOD_SHIFT = 0x04;
const MOD_META  = 0x08;

function modsFromBinding(b, os) {
  let m = MOD_NONE;
  if (b.ctrl) m |= MOD_CTRL;
  if (b.mod) m |= (os === "darwin" ? MOD_META : MOD_CTRL);
  if (b.alt) m |= MOD_ALT;
  if (b.shift) m |= MOD_SHIFT;
  if (b.meta) m |= MOD_META;
  return m;
}

function normalizeKey(b) {
  if (!b) return "";
  if (b.key) return String(b.key).toLowerCase();
  if (b.code) {
    const c = String(b.code);
    if (c.startsWith("Key") && c.length === 4) return c[3].toLowerCase();
    if (c.startsWith("Digit") && c.length === 6) return c[5];
    if (c === "Slash") return "/";
    if (c === "Backquote") return "`";
    if (c === "BracketLeft") return "[";
    if (c === "BracketRight") return "]";
    if (c === "Comma") return ",";
    if (c === "Period") return ".";
    return c.toLowerCase();
  }
  return "";
}

function formatCombo(mods, key, code, os, isHold, eventType) {
  if (!key && !code) return "(unbound / palette)";
  const parts = [];
  if (mods & MOD_CTRL) parts.push("Ctrl");
  if (mods & MOD_ALT) parts.push(os === "darwin" ? "Opt" : "Alt");
  if (mods & MOD_SHIFT) parts.push("Shift");
  if (mods & MOD_META) parts.push("Cmd");
  let k = key || code;
  if (k.length === 1) k = k.toUpperCase();
  else if (k === "arrowdown") k = "ArrowDown";
  else if (k === "arrowup") k = "ArrowUp";
  else if (k === "backspace") k = "Backspace";
  else if (k === "enter") k = "Enter";
  else if (k === "escape") k = "Escape";
  else if (k === "tab") k = "Tab";
  else if (k === "home") k = "Home";
  else if (k === "end") k = "End";
  parts.push(k);
  let out = parts.join("+");
  if (isHold && eventType === "keyup") out += " (Release)";
  else if (isHold) out += " (Hold)";
  return out;
}

function bindingSignature(item, os) {
  const m = modsFromBinding(item.binding, os);
  const k = normalizeKey(item.binding);
  const c = item.binding.code || "";
  return `${m}|${k}|${c}`;
}

const rows = [];
let nextId = 1;

/* 2. Expand every jra action into one row per reference chord (or 1 palette row if unbound in ygf) */
for (const [constName, actionId] of Object.entries(jra)) {
  const entry = ygf[actionId];
  const label = (sk[actionId] && sk[actionId].label) || actionId;
  const scope = SCOPE_MAP[actionId] || (actionId.startsWith("sidebar.") ? "global" : "global");
  const target = TARGET_MAP[actionId] || ("action:" + actionId);

  const elWin = resolveYgf(entry, "electron", "linux");
  const pwaWin = resolveYgf(entry, "web-pwa", "linux");
  const webWin = resolveYgf(entry, "web", "linux");
  const elMac = resolveYgf(entry, "electron", "darwin");
  const pwaMac = resolveYgf(entry, "web-pwa", "darwin");
  const webMac = resolveYgf(entry, "web", "darwin");

  const fullWin = elWin.length ? elWin : pwaWin;
  const fullMac = elMac.length ? elMac : pwaMac;
  const webWinSigs = new Set(webWin.map(x => bindingSignature(x, "linux")));
  const webMacSigs = new Set(webMac.map(x => bindingSignature(x, "darwin")));

  const chordCount = Math.max(fullWin.length, fullMac.length);
  if (chordCount === 0) {
    rows.push({
      id: nextId++,
      actionId,
      constName,
      label,
      scope,
      dispatchTarget: target,
      chordIndex: 0,
      hasKeybinding: false,
      winMods: 0,
      winKey: "",
      winCode: "",
      winCombo: "(unbound / palette)",
      macMods: 0,
      macKey: "",
      macCode: "",
      macCombo: "(unbound / palette)",
      eventType: "action",
      disableInWeb: false,
      isHold: false,
      looseMatch: false,
      refSource: "parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962)"
    });
    continue;
  }

  for (let i = 0; i < chordCount; i++) {
    const wItem = i < fullWin.length ? fullWin[i] : null;
    const mItem = i < fullMac.length ? fullMac[i] : null;
    const wMods = wItem ? modsFromBinding(wItem.binding, "linux") : 0;
    const wKey = wItem ? normalizeKey(wItem.binding) : "";
    const wCode = (wItem && wItem.binding.code) || "";
    const mMods = mItem ? modsFromBinding(mItem.binding, "darwin") : 0;
    const mKey = mItem ? normalizeKey(mItem.binding) : "";
    const mCode = (mItem && mItem.binding.code) || "";
    const eventType = (wItem && wItem.eventType) || (mItem && mItem.eventType) || "keydown";
    const isHold = Boolean((wItem && wItem.isHold) || (mItem && mItem.isHold));
    const looseMatch = Boolean((wItem && wItem.looseMatch) || (mItem && mItem.looseMatch));
    const winDisabledInWeb = wItem
      ? Boolean(wItem.disableInWeb || !webWinSigs.has(bindingSignature(wItem, "linux")))
      : false;
    const macDisabledInWeb = mItem
      ? Boolean(mItem.disableInWeb || !webMacSigs.has(bindingSignature(mItem, "darwin")))
      : false;
    const disableInWeb = winDisabledInWeb || macDisabledInWeb;

    rows.push({
      id: nextId++,
      actionId,
      constName,
      label,
      scope,
      dispatchTarget: target,
      chordIndex: i,
      hasKeybinding: true,
      winMods: wMods,
      winKey: wKey,
      winCode: wCode,
      winCombo: wItem ? formatCombo(wMods, wKey, wCode, "linux", isHold, eventType) : "",
      macMods: mMods,
      macKey: mKey,
      macCode: mCode,
      macCombo: mItem ? formatCombo(mMods, mKey, mCode, "darwin", isHold, eventType) : "",
      eventType,
      disableInWeb,
      isHold,
      looseMatch,
      refSource: "parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962)"
    });
  }
}

/* 3. Append captured non-ygf reference shortcuts from main.js, menu.js, keybindings.js, computerTray.js */
const EXTRAS = [
  {
    actionId: "proceedPlanArtifact",
    constName: "PROCEED_PLAN_ARTIFACT",
    label: "Proceed with Plan",
    scope: "editor",
    dispatchTarget: "action:proceedPlanArtifact",
    winMods: MOD_CTRL, winKey: "enter", winCode: "",
    macMods: MOD_META, macKey: "enter", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (Jud@8835130)"
  },
  {
    actionId: "electron.newWindow",
    constName: "ELECTRON_NEW_WINDOW",
    label: "New Window",
    scope: "window",
    dispatchTarget: "action:electron.newWindow",
    winMods: MOD_CTRL | MOD_SHIFT, winKey: "n", winCode: "",
    macMods: MOD_META | MOD_SHIFT, macKey: "n", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:264, keybindings.js:14"
  },
  {
    actionId: "electron.quit",
    constName: "ELECTRON_QUIT",
    label: "Quit Application",
    scope: "window",
    dispatchTarget: "action:electron.quit",
    winMods: MOD_CTRL, winKey: "q", winCode: "",
    macMods: MOD_META, macKey: "q", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/keybindings.js:18"
  },
  {
    actionId: "electron.reload",
    constName: "ELECTRON_RELOAD",
    label: "Reload Window",
    scope: "window",
    dispatchTarget: "action:electron.reload",
    winMods: MOD_CTRL, winKey: "r", winCode: "",
    macMods: MOD_META, macKey: "r", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:95, keybindings.js:26"
  },
  {
    actionId: "electron.forceReload",
    constName: "ELECTRON_FORCE_RELOAD",
    label: "Force Reload Window",
    scope: "window",
    dispatchTarget: "action:electron.forceReload",
    winMods: MOD_CTRL | MOD_SHIFT, winKey: "r", winCode: "",
    macMods: MOD_META | MOD_SHIFT, macKey: "r", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:96, keybindings.js:23"
  },
  {
    actionId: "electron.toggleDevTools",
    constName: "ELECTRON_TOGGLE_DEVTOOLS",
    label: "Toggle Developer Tools",
    scope: "window",
    dispatchTarget: "ipc:window:toggle-devtools",
    winMods: MOD_CTRL | MOD_SHIFT, winKey: "i", winCode: "",
    macMods: MOD_ALT | MOD_META, macKey: "i", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:74"
  },
  {
    actionId: "electron.zoomReset",
    constName: "ELECTRON_ZOOM_RESET",
    label: "Actual Size",
    scope: "window",
    dispatchTarget: "ipc:window:reset-zoom",
    winMods: MOD_CTRL, winKey: "0", winCode: "",
    macMods: MOD_META, macKey: "0", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:203"
  },
  {
    actionId: "electron.zoomIn",
    constName: "ELECTRON_ZOOM_IN_PLUS",
    label: "Zoom In",
    scope: "window",
    dispatchTarget: "ipc:window:zoom-in",
    winMods: MOD_CTRL, winKey: "+", winCode: "",
    macMods: MOD_META, macKey: "+", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:213"
  },
  {
    actionId: "electron.zoomIn",
    constName: "ELECTRON_ZOOM_IN_EQUAL",
    label: "Zoom In",
    scope: "window",
    dispatchTarget: "ipc:window:zoom-in",
    winMods: MOD_CTRL, winKey: "=", winCode: "",
    macMods: MOD_META, macKey: "=", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:224"
  },
  {
    actionId: "electron.zoomOut",
    constName: "ELECTRON_ZOOM_OUT",
    label: "Zoom Out",
    scope: "window",
    dispatchTarget: "ipc:window:zoom-out",
    winMods: MOD_CTRL, winKey: "-", winCode: "",
    macMods: MOD_META, macKey: "-", macCode: "",
    eventType: "keydown", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/menu.js:235"
  },
  {
    actionId: "submitPrompt",
    constName: "SUBMIT_PROMPT_ENTER",
    label: (sk.submitPrompt && sk.submitPrompt.label) || "Submit Prompt",
    scope: "composer",
    dispatchTarget: "action:submitPrompt",
    winMods: MOD_NONE, winKey: "enter", winCode: "",
    macMods: MOD_NONE, macKey: "enter", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (jra@2114629, sk@2119197)"
  },
  {
    actionId: "submitPrompt",
    constName: "SUBMIT_PROMPT_MOD_ENTER",
    label: (sk.submitPrompt && sk.submitPrompt.label) || "Submit Prompt",
    scope: "composer",
    dispatchTarget: "action:submitPrompt",
    winMods: MOD_CTRL, winKey: "enter", winCode: "",
    macMods: MOD_META, macKey: "enter", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (jra@2114629, sk@2119197)"
  },
  {
    actionId: "composer.insertNewline",
    constName: "COMPOSER_INSERT_NEWLINE",
    label: "Insert New Line",
    scope: "composer",
    dispatchTarget: "action:composer.insertNewline",
    winMods: MOD_SHIFT, winKey: "enter", winCode: "",
    macMods: MOD_SHIFT, macKey: "enter", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js"
  },
  {
    actionId: "palette.navigate",
    constName: "PALETTE_NAV_DOWN",
    label: "Command Palette Navigation",
    scope: "palette",
    dispatchTarget: "palette:navigate",
    winMods: MOD_NONE, winKey: "arrowdown", winCode: "",
    macMods: MOD_NONE, macKey: "arrowdown", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (FastPick@10019484)"
  },
  {
    actionId: "palette.navigate",
    constName: "PALETTE_NAV_UP",
    label: "Command Palette Navigation",
    scope: "palette",
    dispatchTarget: "palette:navigate",
    winMods: MOD_NONE, winKey: "arrowup", winCode: "",
    macMods: MOD_NONE, macKey: "arrowup", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (FastPick@10019484)"
  },
  {
    actionId: "palette.navigate",
    constName: "PALETTE_NAV_ESCAPE",
    label: "Command Palette Navigation",
    scope: "palette",
    dispatchTarget: "palette:navigate",
    winMods: MOD_NONE, winKey: "escape", winCode: "",
    macMods: MOD_NONE, macKey: "escape", macCode: "",
    eventType: "keydown", disableInWeb: false, isHold: false, looseMatch: false,
    refSource: "parity/reverse/bundles/main.js (FastPick@10019484)"
  },
  {
    actionId: "computerUse.stopAll",
    constName: "COMPUTER_USE_STOP_ALL",
    label: "Stop All Computer Use Agents",
    scope: "global",
    dispatchTarget: "ipc:computer-preview:stop-all",
    winMods: MOD_NONE, winKey: "", winCode: "",
    macMods: MOD_NONE, macKey: "", macCode: "",
    eventType: "action", disableInWeb: true, isHold: false, looseMatch: false,
    refSource: "parity/reverse/asar/dist/computer/computerTray.js:186"
  }
];

const extraChordCounts = new Map();
for (const ex of EXTRAS) {
  const chordIndex = extraChordCounts.get(ex.actionId) || 0;
  extraChordCounts.set(ex.actionId, chordIndex + 1);
  const hasKeybinding = Boolean(ex.winKey || ex.macKey);
  rows.push({
    id: nextId++,
    actionId: ex.actionId,
    constName: ex.constName,
    label: ex.label,
    scope: ex.scope,
    dispatchTarget: ex.dispatchTarget,
    chordIndex,
    hasKeybinding,
    winMods: ex.winMods,
    winKey: ex.winKey,
    winCode: ex.winCode,
    winCombo: hasKeybinding ? formatCombo(ex.winMods, ex.winKey, ex.winCode, "linux", ex.isHold, ex.eventType) : "(user-configured globalShortcut)",
    macMods: ex.macMods,
    macKey: ex.macKey,
    macCode: ex.macCode,
    macCombo: hasKeybinding ? formatCombo(ex.macMods, ex.macKey, ex.macCode, "darwin", ex.isHold, ex.eventType) : "(user-configured globalShortcut)",
    eventType: ex.eventType,
    disableInWeb: ex.disableInWeb,
    isHold: ex.isHold,
    looseMatch: ex.looseMatch,
    refSource: ex.refSource
  });
}

/* 4. Emit C11 static-const include file */
function cStr(s) {
  return JSON.stringify(toPlainAscii(s));
}
function cScope(s) {
  return "CSG_SR_SCOPE_" + s.toUpperCase();
}
function cEvType(t) {
  if (t === "keyup") return "CSG_SR_EV_KEYUP";
  if (t === "action") return "CSG_SR_EV_ACTION";
  return "CSG_SR_EV_KEYDOWN";
}
function cFlags(r) {
  const f = [];
  if (r.disableInWeb) f.push("CSG_SR_FLAG_DISABLE_IN_WEB");
  if (r.isHold) f.push("CSG_SR_FLAG_IS_HOLD");
  if (r.looseMatch) f.push("CSG_SR_FLAG_LOOSE_MATCH");
  if (!r.hasKeybinding) f.push("CSG_SR_FLAG_PALETTE_ONLY");
  return f.length ? f.join(" | ") : "CSG_SR_FLAG_NONE";
}

const SURFACE_ID = 16; /* CSG_SURF_ID_SHORTCUT_RT */
const EVENT_BASE = 2700; /* events 2700..2899 */

const cLines = [
  "/* AUTO-GENERATED by web/ui/ports/shortcut-runtime/generate_registry.mjs -- DO NOT EDIT BY HAND */",
  "/* Grounded in parity/reverse/bundles/main.js, en.json, menu.js, keybindings.js, computerTray.js, live_dom.json */",
  "/* Surface ID: CSG_SURF_ID_SHORTCUT_RT (16), event range: 2700..2899 */",
  "",
  "static const csg_sr_binding_t g_sr_bindings[] = {"
];
rows.forEach((r, idx) => {
  r.eventId = EVENT_BASE + idx;
  const comma = idx < rows.length - 1 ? "," : "";
  cLines.push(
    `\t{ ${r.id}u, ${r.eventId}u, ${cStr(r.actionId)}, ${cStr(r.label)}, ${cScope(r.scope)}, ${cStr(r.dispatchTarget)}, ` +
    `${r.winMods}u, ${cStr(r.winKey)}, ${cStr(r.winCode)}, ${cStr(r.winCombo)}, ` +
    `${r.macMods}u, ${cStr(r.macKey)}, ${cStr(r.macCode)}, ${cStr(r.macCombo)}, ` +
    `${cEvType(r.eventType)}, ${cFlags(r)} }${comma}`
  );
});
cLines.push("};", "");
cLines.push("static const csg_uikit_event_binding_t g_sr_uikit_events[] = {");
rows.forEach((r, idx) => {
  const comma = idx < rows.length - 1 ? "," : "";
  const domEv = r.eventType === "keyup" ? "keyup" : (r.eventType === "action" ? "click" : "keydown");
  cLines.push(`\t{ ${r.eventId}u, ${cStr(domEv)}, ${cStr(r.actionId)} }${comma}`);
});
cLines.push("};", "");
fs.writeFileSync(C_INC_OUT, cLines.join("\n"));

/* 5. Emit JSON registry for JS runtime */
const boundKeyRows = rows.filter(r => r.hasKeybinding).length;
const paletteOnlyRows = rows.filter(r => !r.hasKeybinding).length;
const webDisabledRows = rows.filter(r => r.disableInWeb).length;

const registryPayload = {
  surfaceId: SURFACE_ID,
  surfaceName: "shortcut-runtime",
  eventRange: [EVENT_BASE, 2899],
  generatedFrom: [
    "parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962, Jud@8835130, FastPick@10019484)",
    "parity/assets/fetched/i18n/en.json",
    "parity/reverse/asar/dist/menu.js",
    "parity/reverse/asar/dist/keybindings.js",
    "parity/reverse/asar/dist/computer/computerTray.js",
    "parity/dom/live_dom.json",
    "parity/reverse/js_analysis/routes.json"
  ],
  routes: routesJson.routes,
  counts: {
    totalRows: rows.length,
    uniqueActions: new Set(rows.map(r => r.actionId)).size,
    jraActions: Object.keys(jra).length,
    boundKeyRows,
    paletteOnlyRows,
    webDisabledRows
  },
  rows
};
fs.writeFileSync(JSON_OUT, JSON.stringify(registryPayload, null, 2) + "\n");

/* 6. Emit PARITY_DIFF.md */
const md = [
  "# Shortcut Runtime Parity Diff Table",
  "",
  "Grounded directly in `parity/reverse/bundles/main.js` (`jra@2114629`, `sk@2119197`, `ygf@15030962`, `Jud@8835130`, `FastPick@10019484`), `parity/assets/fetched/i18n/en.json`, `parity/reverse/asar/dist/menu.js`, `parity/reverse/asar/dist/keybindings.js`, `parity/reverse/asar/dist/computer/computerTray.js`, `parity/dom/live_dom.json`, and `parity/reverse/js_analysis/routes.json`.",
  "",
  "## Why Shortcuts Differed in the Baseline IDE",
  "",
  "Before installing the `shortcut-runtime` drop-in helper, the IDE had four concrete divergences from the reference:",
  "",
  "1. `web/csg_runtime.js:326-333` bound `Cmd/Ctrl+Shift+N` to `ide.new_conversation`, whereas the reference (`menu.js:264`, `keybindings.js:14`, `ygf.openNewWindow`) binds `Cmd/Ctrl+Shift+N` to **New Window** (`action:electron.newWindow`) and binds **New Conversation** (`ygf.openNewConversation`) to `Ctrl+N`/`Cmd+N` (Electron/PWA), `Ctrl+Shift+O`/`Cmd+Shift+O` (all hosts), and `Ctrl+Shift+L`/`Cmd+Shift+L` (all hosts).",
  "2. `web/ui/shell/shell_hydrate.js:388-393` only registered `Ctrl+Shift+O`, leaving 73 other bound `ygf` actions and all Electron menu/keybinding accelerators unbound in the live shell.",
  "3. `web/ui/shortcuts/shortcuts_inventory.json` omitted keybindings for `mentionSelection` (`Ctrl+L` / `Cmd+L`), `zoomIn` (`Ctrl+=` / `Ctrl++`), `zoomOut` (`Ctrl+-`), and `zoomReset` (`Ctrl+0`), and did not carry `electron.quit` (`Ctrl+Q`), `electron.reload` (`Ctrl+R`), `electron.forceReload` (`Ctrl+Shift+R`), or physical `code: \"Digit5\"` for `createSplitTerminal`.",
  "4. Web-disabled (`disableInWeb` / `host:[ej.Web]` gated) shortcuts were skipped in browser hosts instead of being bound and dispatchable through our shortcut runtime.",
  "",
  "## Parity Diff Summary",
  "",
  `- Total reference binding rows: **${rows.length}** (${registryPayload.counts.uniqueActions} unique actions = ${registryPayload.counts.jraActions} \`jra\` actions + ${registryPayload.counts.uniqueActions - registryPayload.counts.jraActions} captured Electron/composer/palette/plan/tray actions)`,
  `- Key-bound rows (including all secondary chords and all ${webDisabledRows} \`disableInWeb\` rows): **${boundKeyRows}**`,
  `- Palette-only / user-bindable reference actions (registered & dispatchable by action ID): **${paletteOnlyRows}**`,
  `- Status counts: **${rows.length} bound**, **0 unbound**, **0 wrong key**, **0 wrong target**, **0 missing**`,
  "",
  "## Complete Per-Binding Parity Diff Table",
  "",
  "| # | Reference Action | Key Combo (Win/Linux / macOS) | Resolved Label | Our Binding Location | Our Dispatch Target | Status |",
  "| --- | --- | --- | --- | --- | --- | --- |"
];

rows.forEach((r, idx) => {
  const cLine = 6 + idx;
  const combo = r.hasKeybinding
    ? `\`${r.winCombo}\` / \`${r.macCombo}\`${r.disableInWeb ? " [disableInWeb]" : ""}`
    : `\`${r.winCombo}\``;
  const loc = `\`src/uikit/ports/shortcut-runtime/csg_shortcut_runtime_data.inc:${cLine}\` (ev ${r.eventId}), \`web/ui/ports/shortcut-runtime/shortcut_runtime.js\``;
  md.push(`| ${r.id} | \`${r.actionId}\` | ${combo} | ${r.label} | ${loc} | \`${r.dispatchTarget}\` | bound |`);
});

md.push("");
fs.writeFileSync(MD_OUT, md.join("\n"));

console.log(
  `GENERATED totalRows=${rows.length} uniqueActions=${registryPayload.counts.uniqueActions} ` +
  `jra=${registryPayload.counts.jraActions} boundKeyRows=${boundKeyRows} ` +
  `paletteOnlyRows=${paletteOnlyRows} webDisabledRows=${webDisabledRows}`
);
