import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CTX_APP_ABI_VERSION,
  CTX_APP_SURFACE_ID,
  CTX_APP_EVENT_MIN,
  CTX_APP_EVENT_MAX,
  CTX_APP_TOKENS,
  CTX_APP_MENUS,
  getCtxAppMenu,
  getCtxAppItemByEvent,
  dispatchCtxAppAction,
  matchCtxAppAccelerator
} from "./ctx_app_menus.js";

const cSource = fs.readFileSync(
  path.resolve("src/uikit/ports/ctx-app/csg_uikit_ctx_app.c"),
  "utf8"
);

/* 1. Verify surface ID, ABI version, token count, and menu count */
assert.equal(CTX_APP_ABI_VERSION, 1);
assert.equal(CTX_APP_SURFACE_ID, 12);
assert.equal(CTX_APP_TOKENS.length, 18);
assert.equal(CTX_APP_MENUS.length, 13);

/* 2. Mechanically verify every token in JS exists identically in C */
for (const tok of CTX_APP_TOKENS) {
  assert.ok(cSource.includes(`"${tok.cssVar}"`), `Missing token ${tok.cssVar} in C`);
}

/* 3. Verify every menu and fire every interactive item (zero no-ops) */
const fired = [];
let totalItems = 0;
let interactiveItems = 0;
let submenuLinks = 0;

for (const menu of CTX_APP_MENUS) {
  assert.equal(getCtxAppMenu(menu.id), menu);
  assert.ok(cSource.includes(`"${menu.id}"`), `Missing menu ${menu.id} in C`);
  assert.ok(
    menu.triggerEventId >= CTX_APP_EVENT_MIN && menu.triggerEventId <= CTX_APP_EVENT_MAX,
    `Trigger event ${menu.triggerEventId} out of range 2300..2399`
  );

  for (const item of menu.items) {
    totalItems++;
    assert.ok(cSource.includes(`"${item.id}"`), `Missing item ${item.id} in C`);
    assert.ok(cSource.includes(`${item.nodeId}u`), `Missing nodeId ${item.nodeId} in C`);

    if (item.kind === "separator" || item.kind === "header") {
      assert.equal(item.dispatchKind, "none");
      continue;
    }

    interactiveItems++;
    assert.ok(
      item.eventId >= CTX_APP_EVENT_MIN && item.eventId <= CTX_APP_EVENT_MAX,
      `Item event ${item.eventId} out of range 2300..2399`
    );
    assert.ok(cSource.includes(`${item.eventId}u`), `Missing eventId ${item.eventId} in C`);
    assert.ok(cSource.includes(`"${item.channel}"`), `Missing channel ${item.channel} in C`);
    assert.equal(getCtxAppItemByEvent(item.eventId).item, item);

    if (item.submenuId) {
      submenuLinks++;
      if (item.submenuId !== "plugins_submenu") {
        assert.ok(getCtxAppMenu(item.submenuId), `Broken submenu link ${item.submenuId}`);
      }
    }

    const res = dispatchCtxAppAction(item.eventId, { dryRun: true });
    assert.equal(res.ok, true, `Failed to dispatch ${item.id}`);
    assert.equal(res.dispatched, true);
    assert.equal(res.channel, item.channel);
    fired.push(`${menu.id}.${item.id}->${res.channel}`);
  }
}

assert.equal(totalItems, 72);
assert.equal(interactiveItems, 59);
assert.equal(fired.length, 59);
assert.equal(submenuLinks, 9);

/* 4. Verify Electron accelerators including hidden CmdOrCtrl+= alias */
const accChecks = [
  ["CmdOrCtrl+Shift+N", "window:new"],
  ["CmdOrCtrl+N", "command:openNewConversation"],
  ["CmdOrCtrl+Shift+P", "command:openCommandPaletteWithPrefix"],
  ["CmdOrCtrl+=", "window:zoom-in"],
  ["CmdOrCtrl+Plus", "window:zoom-in"],
  ["CmdOrCtrl+-", "window:zoom-out"],
  ["CmdOrCtrl+0", "window:reset-zoom"],
  ["Ctrl+Shift+I", "window:toggle-devtools"],
  ["CmdOrCtrl+R", "page:reload"],
  ["CmdOrCtrl+Shift+R", "page:reloadIgnoringCache"],
  ["CmdOrCtrl+M", "window:minimize"],
  ["CmdOrCtrl+W", "window:close"],
  ["CmdOrCtrl+Q", "app:quit"],
  ["F11", "window:toggle-fullscreen"]
];
for (const [acc, expectedChannel] of accChecks) {
  const m = matchCtxAppAccelerator(acc);
  assert.ok(m, `Missing accelerator ${acc}`);
  assert.equal(m.item.channel, expectedChannel, `Wrong channel for ${acc}`);
}

console.log(
  `PASS test_ctx_app_menus surface_id=${CTX_APP_SURFACE_ID} menus=${CTX_APP_MENUS.length} ` +
  `items=${totalItems} dispatched=${fired.length} submenus=${submenuLinks} ` +
  `accelerators=${accChecks.length} tokens=${CTX_APP_TOKENS.length} c_js_diff=0`
);
