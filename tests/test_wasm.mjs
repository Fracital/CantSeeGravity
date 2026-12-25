import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CSG_ROUTES, createWasiImports, decodePatchStream, resolveRoute } from "../web/csg_runtime.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, "../dist/web/cantseegravity.wasm");
const entrySrcPath = path.resolve(__dirname, "../src/web/csg_wasm_entry.c");

const entrySrc = fs.readFileSync(entrySrcPath, "utf8");
const expectedExports = [
  ...new Set(
    [...entrySrc.matchAll(/\b(csg_wasm_[a-z0-9_]+)\s*\(/g)].map((m) => m[1])
  ),
];
assert.ok(expectedExports.length >= 15, `expected >=15 exports in src/web/csg_wasm_entry.c, got ${expectedExports.length}`);

const bytes = fs.readFileSync(wasmPath);
const { instance } = await WebAssembly.instantiate(bytes, createWasiImports());
if (typeof instance.exports._initialize === "function") instance.exports._initialize();
const ex = instance.exports;
for (const name of expectedExports) {
  assert.equal(typeof ex[name], "function", `missing WASM export ${name} declared in src/web/csg_wasm_entry.c`);
}
const mem = ex.memory;

const initPatchLen = ex.csg_wasm_init(1280, 720);
assert.ok(initPatchLen > 100, `expected initial VDOM patch > 100 bytes, got ${initPatchLen}`);
assert.equal(ex.csg_wasm_alloc_count(), 0, "expected 0 heap allocations on init");

const initPtr = ex.csg_wasm_patch_ptr();
const initOps = decodePatchStream(new Uint8Array(mem.buffer, initPtr, initPatchLen));
const createdTags = new Set(initOps.filter((o) => o.op === 0x01).map((o) => o.tag));
for (const tag of ["div", "header", "aside", "main", "button", "input", "footer"]) {
  assert.ok(createdTags.has(tag), `expected tag <${tag}> in WASM VDOM output`);
}
const styleOps = initOps.filter((o) => o.op === 0x05);
assert.ok(styleOps.some((o) => o.prop === "background"), "expected CSS background binding");

// Event routing: click Review panel (node 10 + 3 = 13)
const clickPatchLen = ex.csg_wasm_dispatch_event(13, 1, 0);
assert.ok(clickPatchLen > 0 && clickPatchLen < initPatchLen, "expected incremental diff patch");
assert.equal(ex.csg_wasm_active_panel(), 3, "expected active panel to switch to Review (3)");

// Verify network TX bridge emits a real CSG1 HELLO datagram (magic 0x43534731)
assert.equal(ex.csg_wasm_net_connect(1), 1);
const txLen = ex.csg_wasm_net_tx_poll();
assert.equal(txLen, 36, `expected 36-byte HELLO packet (28B header + 8B nonce), got ${txLen}`);
const scratchPtr = ex.csg_wasm_scratch_ptr();
const pkt = new Uint8Array(mem.buffer, scratchPtr, txLen);
const magic = ((pkt[0] << 24) | (pkt[1] << 16) | (pkt[2] << 8) | pkt[3]) >>> 0;
assert.equal(magic, 0x43534731, "expected CSG1 protocol magic");
assert.equal(pkt[5], 0x01, "expected CSG_PKT_HELLO (0x01)");

// Verify 10/10 routes from parity/reverse/js_analysis/routes.json
for (const p of [
  "/auth", "/files", "/oauth-callback", "/plugins", "/plugins/",
  "/plugins/browse", "/plugins/installed", "/settings",
  "/settings-standalone", "/terminal-standalone"
]) {
  assert.ok(Object.prototype.hasOwnProperty.call(CSG_ROUTES, p), `missing route ${p}`);
}
assert.equal(resolveRoute("/plugins/browse").redirect, "/customizations");
assert.equal(resolveRoute("/settings-standalone").kind, "standalone");

// Verify HMR snapshot -> re-init -> rehydrate -> remount round-trip with 0 allocs
const snapLen = ex.csg_wasm_hmr_snapshot();
assert.ok(snapLen > 64, `expected HMR snapshot > 64 bytes, got ${snapLen}`);
const snapCopy = new Uint8Array(mem.buffer, ex.csg_wasm_scratch_ptr(), snapLen).slice();
ex.csg_wasm_init(1280, 720);
assert.equal(ex.csg_wasm_active_panel(), 0, "fresh init resets active panel to 0");
new Uint8Array(mem.buffer, ex.csg_wasm_scratch_ptr(), snapLen).set(snapCopy);
const rehydratePatch = ex.csg_wasm_hmr_rehydrate(snapLen);
assert.ok(rehydratePatch > 0, "expected HMR rehydrate patch > 0");
assert.equal(ex.csg_wasm_active_panel(), 3, "HMR rehydrate restored Review panel (3)");
const remountPatch = ex.csg_wasm_hmr_remount_surface(4);
assert.ok(remountPatch >= 0, "HMR remount surface succeeded");
assert.equal(ex.csg_wasm_alloc_count(), 0, "expected 0 heap allocations after HMR");

// Verify all 10 ported surfaces (10..19) are registered and mountable in WASM
assert.equal(ex.csg_wasm_registered_port_count(), 10, "expected 10/10 ported surfaces registered");
for (let sid = 10; sid <= 19; sid++) {
  const portPatch = ex.csg_wasm_mount_port(sid);
  assert.ok(portPatch > 0, `expected port surface ${sid} mount patch > 0`);
}
assert.equal(ex.csg_wasm_alloc_count(), 0, "expected 0 heap allocations after mounting all 10 ports");

console.log(
  `[PASS] test_wasm.mjs (wasm=${bytes.byteLength}B init_ops=${initOps.length} ` +
  `nodes=${ex.csg_wasm_dom_node_count()} allocs=${ex.csg_wasm_alloc_count()} hello=${txLen}B hmr=${snapLen}B ports=10/10 routes=10/10)`
);
