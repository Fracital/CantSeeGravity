import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CTX_EDITOR_EVENTS,
  CTX_EDITOR_ICONS,
  CTX_EDITOR_MENUS,
  CTX_EDITOR_NODES,
  CTX_EDITOR_SURFACE_ID,
  CTX_EDITOR_TOKENS,
  findCtxEditorItemByEvent,
  findCtxEditorMenu
} from "./ctx_editor_registry.js";
import {
  dispatchCtxEditorAction,
  formatShortcutHint,
  installCtxEditorMenus
} from "./ctx_editor_helper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const cSourcePath = path.join(repoRoot, "src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c");
const cSource = fs.readFileSync(cSourcePath, "utf8");

/* 1. Verify surface ID and 1:1 C vs JS parity */
assert.equal(CTX_EDITOR_SURFACE_ID, 14);
assert.equal(CTX_EDITOR_MENUS.length, 9);
assert.equal(CTX_EDITOR_NODES.length, 11);
assert.equal(CTX_EDITOR_TOKENS.length, 9);

for (const menu of CTX_EDITOR_MENUS) {
  assert.ok(cSource.includes(`"${menu.id}"`), `C source missing menu ${menu.id}`);
  for (const item of menu.items) {
    assert.ok(cSource.includes(`"${item.id}"`), `C source missing item ${item.id}`);
    if (item.kind !== "separator") {
      assert.ok(item.eventId >= 2500 && item.eventId <= 2599, `Out-of-range eventId ${item.eventId}`);
      assert.ok(item.action && item.action.length > 0, `Empty action on ${item.id}`);
      assert.ok(cSource.includes(`"${item.action}"`), `C source missing action ${item.action}`);
      assert.ok(CTX_EDITOR_ICONS[item.iconId], `Missing SVG icon ${item.iconId} for ${item.id}`);
    }
  }
}

/* 2. Fire EVERY actionable item through dispatchCtxEditorAction and verify zero no-ops */
const clipboardWrites = [];
const hookActions = [];
const hooks = {
  writeClipboard: (text) => clipboardWrites.push(text),
  readClipboard: () => "pasted-content",
  onAction: (action, detail) => {
    hookActions.push({ action, detail });
    return { handled: true, action };
  }
};

const api = installCtxEditorMenus(null, hooks);
let totalItems = 0;
let actionableItems = 0;
let separators = 0;
let submenus = 0;

for (const menu of CTX_EDITOR_MENUS) {
  assert.equal(findCtxEditorMenu(menu.id), menu);
  assert.equal(api.openMenu(menu.id, 120, 140), true);
  for (const item of menu.items) {
    totalItems += 1;
    if (item.kind === "separator") {
      separators += 1;
      const bad = dispatchCtxEditorAction(0, {}, hooks);
      assert.equal(bad.ok, false);
      continue;
    }
    const lookup = findCtxEditorItemByEvent(item.eventId);
    assert.equal(lookup.item.id, item.id);
    const res = api.dispatch(item.eventId, {
      filePath: "file:///workspace/src/main.c",
      lineNumber: 42,
      selectedText: "int main(void)",
      content: "int main(void) { return 0; }"
    });
    assert.equal(res.ok, true, `Failed to dispatch ${item.id}`);
    assert.equal(res.action, item.action);
    assert.equal(res.eventId, item.eventId);
    actionableItems += 1;
    if (item.kind === "submenu") {
      submenus += 1;
      assert.ok(findCtxEditorMenu(item.submenuId));
    }
  }
}

assert.equal(actionableItems, CTX_EDITOR_EVENTS.length);
assert.ok(clipboardWrites.length >= 12, `Expected >= 12 clipboard writes, got ${clipboardWrites.length}`);
assert.ok(clipboardWrites.includes("file:///workspace/src/main.c#L42"));
assert.ok(clipboardWrites.includes("file:///workspace/src/main.c"));
assert.ok(clipboardWrites.includes("workspace/src/main.c"));
assert.ok(clipboardWrites.includes("main.c"));
assert.ok(hookActions.length >= 30, `Expected >= 30 hook actions, got ${hookActions.length}`);

const finalState = api.getState();
assert.equal(finalState.wordWrap, false);
assert.equal(finalState.rtlMode, true);
assert.equal(finalState.tabPinned, true);
assert.equal(finalState.splitDiff, true);
assert.equal(finalState.expandAllDiffs, true);
assert.equal(finalState.ignoreWhitespace, true);
assert.equal(finalState.outputWordWrap, false);
assert.equal(finalState.dispatchCount, actionableItems);
assert.equal(formatShortcutHint("Ctrl+Shift+C", true), "Cmd+Shift+C");
assert.equal(formatShortcutHint("Ctrl+Shift+C", false), "Ctrl+Shift+C");

api.destroy();

console.log(
  `PASS test_ctx_editor surface_id=${CTX_EDITOR_SURFACE_ID} menus=${CTX_EDITOR_MENUS.length} ` +
    `items=${totalItems} actionable=${actionableItems} separators=${separators} ` +
    `submenus=${submenus} clipboard_writes=${clipboardWrites.length} hook_actions=${hookActions.length}`
);
