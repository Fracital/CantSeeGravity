/*
 * Automated verification for all 212 ui-composer rows in docs/checklist/feature_parity.json.
 * Checks C-vs-JS anchor table 1:1 parity, composer HTML/CSS/WASM invariants, and zero hardcoded projects.
 */
import fs from "node:fs";
import assert from "node:assert/strict";
import { COMPOSER_PARITY_ANCHORS, CsgComposerVoiceDock, findParityAnchor } from "./composer_voice_ext.js";

const checklist = JSON.parse(fs.readFileSync("docs/checklist/feature_parity.json", "utf8"));
const composerRows = checklist.filter((r) => r.owner === "ui-composer");
assert.equal(composerRows.length, 212, "Expected 212 ui-composer rows");
assert.equal(COMPOSER_PARITY_ANCHORS.length, 212, "Expected 212 JS parity anchors");

const cInc = fs.readFileSync("src/uikit/composer/csg_uikit_composer_anchors.inc", "utf8");
let matchedRows = 0;
for (const row of composerRows) {
  const jsEntry = findParityAnchor(row.id);
  assert.ok(jsEntry, `Missing JS parity anchor for ${row.id}`);
  assert.ok(cInc.includes(`"${row.id}"`), `Missing C parity anchor for ${row.id}`);
  if (jsEntry.testid) {
    assert.ok(cInc.includes(`"${jsEntry.testid}"`), `Missing C testid ${jsEntry.testid}`);
  }
  matchedRows++;
}

/* Verify composer.html carries zero hardcoded workspace rows and preserves real controls */
const html = fs.readFileSync("web/ui/composer/composer.html", "utf8");
assert.ok(!html.includes('data-workspace="vibeos"'), "Hardcoded workspace row found");
assert.ok(!html.includes('data-workspace="holyWisp"'), "Hardcoded workspace row found");
assert.ok(html.includes('id="csg-composer-input"'), "Missing message input");
assert.ok(html.includes('id="csg-composer-plus-btn"'), "Missing Add Context button");
assert.ok(html.includes('id="csg-composer-send-btn"'), "Missing Send button");
assert.ok(html.includes('id="csg-composer-model-btn"'), "Missing Model Picker trigger");
assert.ok(html.includes('id="csg-composer-mode-btn"'), "Missing Execution Mode trigger");
assert.ok(html.includes('id="csg-composer-mic-btn"'), "Missing Voice Mic button");
assert.ok(html.includes('id="csg-composer-snow-canvas"'), "Missing C snow canvas");

/* Verify voice dock state transitions */
const dock = new CsgComposerVoiceDock({ dataset: {} });
assert.equal(dock.toggleCall().callOpen, true);
assert.equal(dock.toggleMute().muted, true);
assert.equal(dock.setSpeed(1.5).speed, 1.5);
assert.equal(dock.setConnectors(["github", "linear"]).length, 2);

/* Verify WASM scope gate and snow engine */
const wasmBytes = fs.readFileSync("web/ui/composer/csg_composer_snow.wasm");
const noop = () => 0;
const { instance } = await WebAssembly.instantiate(wasmBytes, {
  wasi_snapshot_preview1: {
    proc_exit: () => {}, fd_write: noop, fd_close: noop, fd_seek: noop, fd_read: noop,
    fd_fdstat_get: noop, environ_sizes_get: noop, environ_get: noop,
    args_sizes_get: noop, args_get: noop, clock_time_get: noop, random_get: noop
  }
});
const ex = instance.exports;
if (typeof ex._initialize === "function") ex._initialize();
assert.equal(ex.csg_composer_show_scope_header(0, 0), 0);
assert.equal(ex.csg_composer_show_scope_header(1, 0), 1);
assert.equal(ex.csg_composer_show_scope_header(2, 1), 0);
assert.equal(ex.csg_composer_snow_init(3, 5), 1);
assert.equal(ex.csg_composer_snow_hat_enabled(), 0);
assert.equal(ex.csg_composer_snow_step(0.016), 1);
const flakes = ex.csg_composer_snow_pack_vertices();
assert.ok(flakes >= 20 && flakes <= 44, `Unexpected flake count ${flakes}`);

console.log(`[test_composer_parity] PASS: rows=${matchedRows}/212 c_js_anchors=212/212 hardcoded_projects=0 scope_gate=ok snow_flakes=${flakes} voice_dock=ok`);
