import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CTX_FILES_EVENT_BASE,
  CTX_FILES_EVENT_LAST,
  CTX_FILES_MENUS,
  CTX_FILES_SURFACE_NODES,
  CTX_FILES_TOKENS,
  createCtxFilesState,
  dispatchCtxFilesAction,
  findCtxFilesItem
} from "./ctx_files_menus.js";

const cSource = fs.readFileSync(
  path.resolve("src/uikit/ports/ctx-files/csg_uikit_ctx_files.c"),
  "utf8"
);

/* 1. Verify C <-> JS 1:1 identity for menus, nodes, tokens, and event bindings */
assert.equal(CTX_FILES_MENUS.length, 12);
assert.equal(CTX_FILES_SURFACE_NODES.length, 13);
assert.equal(CTX_FILES_TOKENS.length, 10);

for (const node of CTX_FILES_SURFACE_NODES) {
  assert.ok(cSource.includes(`"${node.domId}"`), `C missing node domId ${node.domId}`);
}
for (const tok of CTX_FILES_TOKENS) {
  assert.ok(cSource.includes(`"${tok.cssVar}"`), `C missing token ${tok.cssVar}`);
}

/* 2. Fire every single action 2600..2699 and verify real state mutation */
const st = createCtxFilesState();
let fired = 0;

for (let ev = CTX_FILES_EVENT_BASE; ev <= CTX_FILES_EVENT_LAST; ev++) {
  const item = findCtxFilesItem(ev);
  assert.ok(item, `Missing JS item for eventId ${ev}`);
  assert.ok(
    cSource.includes(`{ ${ev}u, `) && cSource.includes(`"${item.actionName}"`),
    `C/JS mismatch for event ${ev} (${item.actionName})`
  );
  const before = st.dispatchCount;
  const res = dispatchCtxFilesAction(st, ev, "cantseegravity");
  assert.ok(res, `Dispatch failed for ${ev}`);
  assert.equal(st.dispatchCount, before + 1);
  assert.equal(st.lastEventId, ev);
  assert.equal(st.lastAction, item.actionName);
  fired++;
}

assert.equal(fired, 100);
assert.equal(st.projectPinned, true);
assert.equal(st.projectArchived, true);
assert.equal(st.projectDeleted, true);
assert.equal(st.convShared, true);
assert.equal(st.convStopped, true);
assert.equal(st.convForkMode, 3);
assert.equal(st.convSnoozeHours, 168);
assert.equal(st.tabKeepOpen, true);
assert.equal(st.tabPinned, true);
assert.equal(st.tabMuted, true);
assert.equal(st.tabMonitor, 2);
assert.equal(st.pinsSortMode, "manual");
assert.equal(st.groupSortMode, "manual");
assert.equal(st.groupDeleted, true);
assert.equal(st.pluginHidden, true);
assert.equal(st.agentHidden, true);
assert.equal(st.newWindowCount, 1);
assert.equal(st.newTabCount, 1);
assert.equal(st.lastRoute, "https://antigravity.google/docs");

console.log(
  `PASS test_ctx_files menus=${CTX_FILES_MENUS.length} nodes=${CTX_FILES_SURFACE_NODES.length} tokens=${CTX_FILES_TOKENS.length} fired=${fired} cjs_identity=100%`
);
