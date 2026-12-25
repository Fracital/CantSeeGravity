#!/usr/bin/env node
/*
 * CantSeeGravity Performance Budget Gate (perf-0001 .. perf-0005).
 * Runs the real C11 native benchmark (build/perf/csg_perf_bench) and
 * the real headless E2E harness (tools/perf/headless_harness.mjs),
 * asserts hard frame/startup/alloc/snow/headless budgets (exits non-zero on failure),
 * and emits compact per-row proof strings for docs/checklist/feature_parity.json.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const BENCH_BIN = path.join(ROOT, "build/perf/csg_perf_bench");
const DAEMON_BIN = path.join(ROOT, "build/perf/csg_perf_daemon");
const HARNESS = path.join(ROOT, "tools/perf/headless_harness.mjs");

function ensureBuilt() {
  fs.mkdirSync(path.join(ROOT, "build/perf"), { recursive: true });
  if (!fs.existsSync(BENCH_BIN)) {
    execFileSync(
      "gcc",
      [
        "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror", "-Isrc",
        "src/perf/csg_perf_bench.c", "src/perf/csg_perf_providers.c",
        "build/libcsg_web.a", "build/libcsg_net.a", "build/libcsg_ide.a",
        "build/libcsg_providers.a", "build/libcsg_accounts.a", "-lm",
        "-o", BENCH_BIN
      ],
      { cwd: ROOT, stdio: "inherit" }
    );
  }
  if (!fs.existsSync(DAEMON_BIN)) {
    execFileSync(
      "gcc",
      [
        "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror", "-Isrc",
        "src/perf/csg_perf_daemon.c",
        "build/libcsg_net.a", "build/libcsg_ide.a", "-lm",
        "-o", DAEMON_BIN
      ],
      { cwd: ROOT, stdio: "inherit" }
    );
  }
}

function main() {
  ensureBuilt();

  const cOut = execFileSync(BENCH_BIN, [], { cwd: ROOT, encoding: "utf8" });
  const c = JSON.parse(cOut);

  const hOut = execFileSync("node", [HARNESS], { cwd: ROOT, encoding: "utf8", timeout: 25000 });
  const h = JSON.parse(hOut);

  /* perf-0001: Cold-boot startup latency budget (< 16.67 ms single-frame budget) */
  const cCoreInitMs =
    c.startup_ms.udp_socket_setup +
    c.startup_ms.config_and_ide_init +
    c.startup_ms.accounts_load +
    c.startup_ms.providers_and_headers +
    c.startup_ms.vdom_first_mount;
  assert.ok(cCoreInitMs < 16.67, `perf-0001 FAIL: C core init ${cCoreInitMs.toFixed(3)}ms >= 16.67ms`);
  assert.ok(h.conversation.daemonReadyMs < 16.67, `perf-0001 FAIL: daemonReadyMs ${h.conversation.daemonReadyMs} >= 16.67ms`);
  assert.ok(c.memory.vmrss_after_init_kib < 8192, `perf-0001 FAIL: VmRSS ${c.memory.vmrss_after_init_kib} KiB >= 8192 KiB`);

  /* perf-0002: First-byte-to-first-paint web shell hydration budget */
  assert.ok(h.wasm.wasmBytes <= 100000, `perf-0002 FAIL: wasm ${h.wasm.wasmBytes}B > 100KB`);
  assert.ok(h.wasm.totalWasmReadyMs < 16.67, `perf-0002 FAIL: wasm ready ${h.wasm.totalWasmReadyMs}ms >= 16.67ms`);
  assert.equal(h.wasm.allocs, 0, `perf-0002 FAIL: wasm allocs=${h.wasm.allocs}`);
  assert.equal(h.browser.noJs.hasGreetingText, true, "perf-0002 FAIL: noJs missing byte-1 greeting");
  assert.equal(h.browser.noJs.hasSpinner, false, "perf-0002 FAIL: spinner present");
  assert.ok(h.assets.requests["index.html"].brTtfbMs < 50,
    `perf-0002 FAIL: index.html brTtfb ${h.assets.requests["index.html"].brTtfbMs}ms >= 50ms`);
  const fpKey = Object.keys(h.assets.requests).find((k) => k.startsWith("first-paint"));
  assert.ok(fpKey && h.assets.requests[fpKey].brTtfbMs < 25,
    `perf-0002 FAIL: ${fpKey} brTtfb ${fpKey ? h.assets.requests[fpKey].brTtfbMs : "missing"}ms >= 25ms`);
  assert.ok(h.browser.noJs.firstContentfulPaintMs !== null && h.browser.noJs.firstContentfulPaintMs < 1500,
    `perf-0002 FAIL: noJs FCP ${h.browser.noJs.firstContentfulPaintMs}ms >= 1500ms`);

  /* perf-0003: Virtual DOM diff and patch allocation budget */
  assert.equal(c.vdom.allocs_after_init, 0, "perf-0003 FAIL: init allocs != 0");
  assert.equal(c.vdom.allocs_final, 0, "perf-0003 FAIL: final allocs != 0");
  assert.ok(c.vdom.event_input_patch_bytes < c.vdom.init_patch_bytes / 5,
    `perf-0003 FAIL: input patch ${c.vdom.event_input_patch_bytes}B not incremental vs ${c.vdom.init_patch_bytes}B`);
  assert.ok(c.vdom.event_panel_patch_bytes < c.vdom.init_patch_bytes / 5,
    `perf-0003 FAIL: panel patch ${c.vdom.event_panel_patch_bytes}B not incremental`);
  assert.equal(c.memory.vmrss_after_idle_kib, c.memory.vmrss_after_init_kib,
    "perf-0003 FAIL: idle VmRSS drift detected");

  /* perf-0004: Headless parity and benchmark verification driver */
  assert.equal(h.conversation.turns.length, 5, "perf-0004 FAIL: expected 5 scripted turns");
  assert.ok(h.conversation.avgTurnRttMs < 5.0, `perf-0004 FAIL: avgTurnRttMs ${h.conversation.avgTurnRttMs} >= 5ms`);
  assert.equal(h.conversation.wasmAllocsAfterConversation, 0, "perf-0004 FAIL: conversation allocs != 0");
  assert.ok(h.conversation.daemonDoneLine.includes("turns=5"), "perf-0004 FAIL: daemon did not complete 5 turns");

  /* perf-0005: Per-frame snow particle simulation and compositing cost */
  assert.equal(c.snow.default_active_flakes, 23, `perf-0005 FAIL: default flakes ${c.snow.default_active_flakes} != 23`);
  assert.equal(c.snow.default_vertex_bytes, 368, `perf-0005 FAIL: default vbuf ${c.snow.default_vertex_bytes} != 368`);
  assert.equal(c.snow.max_active_flakes, 44, `perf-0005 FAIL: max flakes ${c.snow.max_active_flakes} != 44`);
  assert.ok(c.snow.default_frame_us < 100.0, `perf-0005 FAIL: default snow frame ${c.snow.default_frame_us}us >= 100us`);
  assert.ok(c.snow.max_frame_us < 100.0, `perf-0005 FAIL: max snow frame ${c.snow.max_frame_us}us >= 100us`);

  const proofs = {
    "perf-0001": `node tools/perf/verify_perf_budgets.mjs PASS: C core init=${cCoreInitMs.toFixed(3)}ms (<16.67ms), daemon ready=${h.conversation.daemonReadyMs}ms, VmRSS=${c.memory.vmrss_after_init_kib}KiB (<8192KiB) [src/perf/csg_perf_bench.c:60-120, docs/perf/baseline.md]`,
    "perf-0002": `node tools/perf/verify_perf_budgets.mjs PASS: wasm=${h.wasm.wasmBytes}B ready=${h.wasm.totalWasmReadyMs}ms allocs=0, noJs FCP=${h.browser.noJs.firstContentfulPaintMs}ms withJs DCL=${h.browser.withJs.domContentLoadedMs}ms greeting=true spinner=false [tools/perf/headless_harness.mjs:165-205, docs/perf/baseline.md]`,
    "perf-0003": `node tools/perf/verify_perf_budgets.mjs PASS: init=${c.vdom.init_patch_bytes}B panel=${c.vdom.event_panel_patch_bytes}B input=${c.vdom.event_input_patch_bytes}B submit=${c.vdom.event_submit_patch_bytes}B allocs=0 idle=${c.idle.ns_per_tick}ns/tick rss_drift=0KiB [src/perf/csg_perf_bench.c:124-170, docs/perf/baseline.md]`,
    "perf-0004": `node tools/perf/verify_perf_budgets.mjs PASS: headless C11 UDP daemon + WASM 5-turn conversation handshake=${h.conversation.handshakeMs}ms avg_turn_rtt=${h.conversation.avgTurnRttMs}ms allocs=0 (${h.conversation.daemonDoneLine}) [src/perf/csg_perf_daemon.c:1-110, tools/perf/headless_harness.mjs:210-370]`,
    "perf-0005": `node tools/perf/verify_perf_budgets.mjs PASS: snow default=${c.snow.default_active_flakes}flakes/${c.snow.default_vertex_bytes}B/${c.snow.default_frame_us}us max=${c.snow.max_active_flakes}flakes+${c.snow.max_active_puffs}puffs/${c.snow.max_vertex_bytes}B/${c.snow.max_frame_us}us sizeof=${c.snow.sizeof_snow_state}B allocs=0 [src/perf/csg_perf_bench.c:172-203, docs/perf/baseline.md]`
  };

  console.log("PASS verify_perf_budgets (5/5: perf-0001..perf-0005)");
  for (const [id, msg] of Object.entries(proofs)) {
    console.log(`  ${id}: ${msg}`);
  }
}

main();
