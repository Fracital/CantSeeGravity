#!/usr/bin/env node
// Compiles pure hand-written WAT SIMD128 modules in wasm/*.wat to dist/web/wasm/*.wasm
// using UltraBlue's zero-dependency assembleWat assembler.
// With --test, verifies correctness across aligned/unaligned boundaries (0..8192 B)
// and prints MB/s throughput benchmarks and .wasm byte sizes.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { assembleWat } from "../../Ultraviolet2/scripts/wat2wasm.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WASM_SRC_DIR = path.join(ROOT, "wasm");
const WASM_OUT_DIR = path.join(ROOT, "dist", "web", "wasm");

const MODULES = [
  "dm_sse_simd",
  "dm_fuzzy_simd",
  "dm_ws_simd",
];

const enc = new TextEncoder();
const dec = new TextDecoder();

function writeBytes(memory, offset, bytes) {
  new Uint8Array(memory.buffer, offset, bytes.length).set(bytes);
}

function readStr(memory, offset, len) {
  return dec.decode(new Uint8Array(memory.buffer, offset, len));
}

function buildAll() {
  fs.mkdirSync(WASM_OUT_DIR, { recursive: true });
  const results = [];
  for (const name of MODULES) {
    const watPath = path.join(WASM_SRC_DIR, `${name}.wat`);
    const outPath = path.join(WASM_OUT_DIR, `${name}.wasm`);
    const source = fs.readFileSync(watPath, "utf8");
    const bytes = assembleWat([{ file: watPath, source }], {
      validate: true,
      opt: true,
    });
    fs.writeFileSync(outPath, bytes);
    results.push({ name, outPath, bytes });
    process.stdout.write(`built ${name}.wasm: ${bytes.length} bytes\n`);
  }
  return results;
}

function refScanSse(bytes) {
  const events = [];
  let evStart = 0;
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b === 10 && i + 1 < bytes.length && bytes[i + 1] === 10) {
      if (i > evStart) events.push([evStart, i]);
      i += 2;
      evStart = i;
      continue;
    }
    if (b === 13 && i + 1 < bytes.length) {
      if (bytes[i + 1] === 13) {
        if (i > evStart) events.push([evStart, i]);
        i += 2;
        evStart = i;
        continue;
      }
      if (
        bytes[i + 1] === 10 &&
        i + 3 < bytes.length &&
        bytes[i + 2] === 13 &&
        bytes[i + 3] === 10
      ) {
        if (i > evStart) events.push([evStart, i]);
        i += 4;
        evStart = i;
        continue;
      }
    }
    i++;
  }
  return events;
}

function refEscapeJson(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c === 34) out += '\\"';
    else if (c === 92) out += "\\\\";
    else if (c === 8) out += "\\b";
    else if (c === 12) out += "\\f";
    else if (c === 10) out += "\\n";
    else if (c === 13) out += "\\r";
    else if (c === 9) out += "\\t";
    else if (c < 0x20) out += "\\u" + c.toString(16).padStart(4, "0");
    else out += str[i];
  }
  return out;
}

function ensureMem(memory, needed) {
  const cur = memory.buffer.byteLength;
  if (needed > cur) {
    const pages = Math.ceil((needed - cur) / 65536);
    memory.grow(pages);
  }
}

async function testSse(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, scan_sse_events, find_json_key, escape_json_str } = instance.exports;
  ensureMem(memory, 262144);

  // 1. scan_sse_events correctness across aligned/unaligned offsets and delimiters.
  const samples = [
    "",
    "\n",
    "\n\n",
    "\r\n\r\n",
    "\r\r",
    "data: hello\n\n",
    "data: a\n\ndata: b\n\n",
    "data: a\r\n\r\ndata: b\r\n\r\n",
    "data: a\r\rdata: b\r\r",
    "event: tick\ndata: 1\n\nevent: tick\ndata: 2\n\npartial: 3",
    "data: " + "x".repeat(4000) + "\n\ndata: " + "y".repeat(4000) + "\n\n",
    "\n\n\n\ndata: only\n\n\n\n",
  ];
  for (let align = 0; align < 16; align++) {
    for (const s of samples) {
      const b = enc.encode(s);
      const ptr = 4096 + align;
      const outPtr = 32768;
      writeBytes(memory, ptr, b);
      const n = scan_sse_events(ptr, b.length, outPtr, 64);
      const exp = refScanSse(b);
      assert.equal(n, exp.length, `scan_sse_events count mismatch align=${align} len=${b.length}`);
      const dv = new DataView(memory.buffer, outPtr, n * 8);
      for (let i = 0; i < n; i++) {
        assert.equal(dv.getInt32(i * 8, true), exp[i][0]);
        assert.equal(dv.getInt32(i * 8 + 4, true), exp[i][1]);
      }
      tests++;
    }
  }

  // max_events cap test.
  {
    const b = enc.encode("data: 1\n\ndata: 2\n\ndata: 3\n\n");
    writeBytes(memory, 4096, b);
    assert.equal(scan_sse_events(4096, b.length, 32768, 2), 2);
    assert.equal(scan_sse_events(4096, b.length, 32768, 0), 0);
    tests += 2;
  }

  // 2. find_json_key correctness across alignments, escapes, whitespace, long keys.
  const jsonCases = [
    { json: '{"a":1,"b":"hello"}', key: "a", exp: 5 },
    { json: '{"a":1,"b":"hello"}', key: "b", exp: 11 },
    { json: '{"a":1,"b":"hello"}', key: "c", exp: -1 },
    { json: '{"msg":"has \\"target\\": 99","target": 42}', key: "target", exp: 38 },
    { json: '{"long_key_name_over_16_bytes"  : \t\r\n  [1,2,3]}', key: "long_key_name_over_16_bytes", exp: 39 },
    { json: '{"":null}', key: "", exp: 4 },
    { json: '{"pad":"' + "a".repeat(200) + '","delta":"ok"}', key: "delta", exp: 218 },
    { json: '{"escaped\\\\quote":1,"real":2}', key: "real", exp: 27 },
    { json: '{"trailing":', key: "trailing", exp: -1 },
  ];
  for (let align = 0; align < 16; align++) {
    for (const tc of jsonCases) {
      const jb = enc.encode(tc.json);
      const kb = enc.encode(tc.key);
      const jPtr = 4096 + align;
      const kPtr = 20000 + align;
      writeBytes(memory, jPtr, jb);
      writeBytes(memory, kPtr, kb);
      const got = find_json_key(jPtr, jb.length, kPtr, kb.length);
      assert.equal(got, tc.exp, `find_json_key align=${align} key=${tc.key}`);
      tests++;
    }
  }

  // 3. escape_json_str correctness across 0..8192 bytes, control chars, quotes, backslashes.
  const escSamples = [
    "",
    "hello world",
    'quote"here\\slash\nline\rret\ttab\bback\fform',
    "\x00\x01\x02\x1f",
    "a".repeat(15) + '"' + "b".repeat(16) + "\\" + "c".repeat(17),
    "plain ".repeat(1300),
    'mix\x07"' + "z".repeat(40) + "\\\n" + "q".repeat(800),
  ];
  for (let align = 0; align < 16; align++) {
    for (const s of escSamples) {
      const sb = enc.encode(s);
      const srcPtr = 4096 + align;
      const dstPtr = 40000 + align;
      const cap = 65536;
      writeBytes(memory, srcPtr, sb);
      const outLen = escape_json_str(srcPtr, sb.length, dstPtr, cap);
      const exp = refEscapeJson(s);
      assert.equal(outLen, exp.length, `escape_json_str len align=${align} inLen=${sb.length}`);
      assert.equal(readStr(memory, dstPtr, outLen), exp);
      tests++;
    }
  }
  // Overflow boundary check.
  {
    const sb = enc.encode('a"b');
    writeBytes(memory, 4096, sb);
    assert.equal(escape_json_str(4096, sb.length, 40000, 3), -1);
    assert.equal(escape_json_str(4096, sb.length, 40000, 4), 4);
    const ctrl = enc.encode("\x01");
    writeBytes(memory, 4096, ctrl);
    assert.equal(escape_json_str(4096, ctrl.length, 40000, 5), -1);
    assert.equal(escape_json_str(4096, ctrl.length, 40000, 6), 6);
    tests += 4;
  }

  // Benchmarks (MB/s).
  const benchSseSize = 131072;
  const chunk = enc.encode('event: message\ndata: {"id":"12345","delta":"hello world streaming token"}\n\n');
  const benchBuf = new Uint8Array(benchSseSize);
  for (let off = 0; off + chunk.length <= benchSseSize; off += chunk.length) {
    benchBuf.set(chunk, off);
  }
  writeBytes(memory, 4096, benchBuf);
  const outPtr = 160000;
  const iters = 200;
  let t0 = performance.now();
  let lastCount = 0;
  for (let r = 0; r < iters; r++) {
    lastCount = scan_sse_events(4096, benchSseSize, outPtr, 4096);
  }
  let dt = (performance.now() - t0) / 1000;
  const sseMbps = (benchSseSize * iters) / (1024 * 1024) / dt;
  assert.ok(lastCount > 1000);

  const escSrc = enc.encode("safe_ascii_payload_text_".repeat(5460)); // ~131 KB
  writeBytes(memory, 4096, escSrc);
  ensureMem(memory, 400000);
  t0 = performance.now();
  let escOut = 0;
  for (let r = 0; r < iters; r++) {
    escOut = escape_json_str(4096, escSrc.length, 180000, 200000);
  }
  dt = (performance.now() - t0) / 1000;
  const escMbps = (escSrc.length * iters) / (1024 * 1024) / dt;
  assert.equal(escOut, escSrc.length);

  return {
    tests,
    bench: {
      scan_sse_events_mbs: sseMbps.toFixed(1),
      escape_json_str_mbs: escMbps.toFixed(1),
    },
  };
}

async function testFuzzy(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, ci_index_of, fuzzy_score } = instance.exports;
  ensureMem(memory, 262144);

  // 1. ci_index_of across alignments and lengths 0..8192.
  const ciCases = [
    ["", "", 0],
    ["hello", "", 0],
    ["", "a", -1],
    ["Hello World", "world", 6],
    ["Hello World", "WORLD", 6],
    ["Hello World", "xyz", -1],
    ["a".repeat(50) + "Needle_Long_123456" + "z".repeat(50), "needle_long_123456", 50],
    ["a".repeat(4096) + "FindMe" + "b".repeat(4000), "findme", 4096],
    ["short", "longerneedle", -1],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [hay, needle, exp] of ciCases) {
      const hb = enc.encode(hay);
      const nb = enc.encode(needle);
      const hp = 1024 + align;
      const np = 20000 + align;
      writeBytes(memory, hp, hb);
      writeBytes(memory, np, nb);
      assert.equal(ci_index_of(hp, hb.length, np, nb.length), exp, `ci_index_of align=${align} needle=${needle}`);
      tests++;
    }
  }

  // 2. fuzzy_score ordering and edge cases.
  const scoreOf = (hay, needle, align = 0) => {
    const hb = enc.encode(hay);
    const nb = enc.encode(needle);
    const hp = 1024 + align;
    const np = 20000 + align;
    writeBytes(memory, hp, hb);
    writeBytes(memory, np, nb);
    return fuzzy_score(hp, hb.length, np, nb.length);
  };
  assert.equal(scoreOf("anything", ""), 0);
  assert.equal(scoreOf("abc", "abcd"), -1);
  assert.equal(scoreOf("hello", "xyz"), -1);
  assert.ok(scoreOf("settings", "settings") > scoreOf("settings/general", "settings"));
  assert.ok(scoreOf("settings/general", "set") > scoreOf("my_offset_file", "set"));
  assert.ok(scoreOf("foo_bar_baz", "fbb") > scoreOf("fooxxxxxxxxxbarxxxxxxxxxbaz", "fbb"));
  assert.ok(scoreOf("OpenFile", "OF") > scoreOf("OpenFile", "of"));
  assert.ok(scoreOf("a".repeat(500) + "z", "z") >= 1);
  tests += 8;

  for (let align = 0; align < 16; align++) {
    const s = scoreOf("x".repeat(300) + "src/core/engine.cpp", "sce", align);
    assert.ok(s >= 1);
    tests++;
  }

  // Benchmarks (MB/s).
  const haySize = 65536;
  const hayBuf = enc.encode("abcdefghij0123456789".repeat(3276) + "NEEDLE_TARGET");
  const needleBuf = enc.encode("needle_target");
  writeBytes(memory, 1024, hayBuf);
  writeBytes(memory, 80000, needleBuf);
  const iters = 400;
  const t0 = performance.now();
  let found = -1;
  for (let r = 0; r < iters; r++) {
    found = ci_index_of(1024, hayBuf.length, 80000, needleBuf.length);
  }
  const dt = (performance.now() - t0) / 1000;
  assert.equal(found, hayBuf.length - needleBuf.length);
  const ciMbps = (hayBuf.length * iters) / (1024 * 1024) / dt;

  const t1 = performance.now();
  let sc = -1;
  for (let r = 0; r < iters; r++) {
    sc = fuzzy_score(1024, hayBuf.length, 80000, needleBuf.length);
  }
  const dt1 = (performance.now() - t1) / 1000;
  assert.ok(sc >= 1);
  const fuzzyMbps = (hayBuf.length * iters) / (1024 * 1024) / dt1;

  return {
    tests,
    bench: {
      ci_index_of_mbs: ciMbps.toFixed(1),
      fuzzy_score_mbs: fuzzyMbps.toFixed(1),
    },
  };
}

function refWsUnmask(buf, maskLe) {
  const m = [maskLe & 0xff, (maskLe >>> 8) & 0xff, (maskLe >>> 16) & 0xff, (maskLe >>> 24) & 0xff];
  for (let i = 0; i < buf.length; i++) {
    buf[i] ^= m[i & 3];
  }
}

async function testWs(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, ws_unmask, ws_parse_header } = instance.exports;
  ensureMem(memory, 262144);

  // 1. ws_unmask correctness across 0..8192 bytes and alignments 0..15.
  const sizes = [0, 1, 2, 3, 4, 5, 7, 15, 16, 17, 31, 32, 33, 63, 64, 127, 513, 2048, 8192];
  const maskLe = 0x37fa213d;
  for (let align = 0; align < 16; align++) {
    for (const sz of sizes) {
      const orig = new Uint8Array(sz);
      for (let i = 0; i < sz; i++) orig[i] = (i * 73 + align * 17) & 0xff;
      const expected = new Uint8Array(orig);
      refWsUnmask(expected, maskLe);

      const ptr = 1024 + align;
      writeBytes(memory, ptr, orig);
      ws_unmask(ptr, sz, maskLe);
      const got = new Uint8Array(memory.buffer, ptr, sz);
      assert.deepEqual(got, expected, `ws_unmask align=${align} sz=${sz}`);
      // Symmetric unmask restores original bytes.
      ws_unmask(ptr, sz, maskLe);
      assert.deepEqual(new Uint8Array(memory.buffer, ptr, sz), orig);
      tests++;
    }
  }

  // 2. ws_parse_header: 7-bit, 16-bit, 64-bit, masked/unmasked, truncated, errors.
  const outPtr = 32768;
  const parse = (bytes, align = 0) => {
    const ptr = 1024 + align;
    writeBytes(memory, ptr, new Uint8Array(bytes));
    const hdrLen = ws_parse_header(ptr, bytes.length, outPtr);
    const dv = new DataView(memory.buffer, outPtr, 24);
    return {
      hdrLen,
      flags: dv.getInt32(0, true),
      opcode: dv.getInt32(4, true),
      payloadLen: dv.getBigInt64(8, true),
      maskLe: dv.getUint32(16, true),
      outHdrLen: dv.getInt32(20, true),
    };
  };

  for (let align = 0; align < 8; align++) {
    // 7-bit unmasked text frame (FIN=1, opcode=1, len=5)
    let r = parse([0x81, 0x05], align);
    assert.equal(r.hdrLen, 2);
    assert.equal(r.flags, 0x101);
    assert.equal(r.opcode, 1);
    assert.equal(r.payloadLen, 5n);
    assert.equal(r.maskLe, 0);
    assert.equal(r.outHdrLen, 2);

    // 7-bit masked binary frame (FIN=1, opcode=2, len=12, mask=0x3d,0x21,0xfa,0x37)
    r = parse([0x82, 0x8c, 0x3d, 0x21, 0xfa, 0x37], align);
    assert.equal(r.hdrLen, 6);
    assert.equal(r.flags, 0x203);
    assert.equal(r.opcode, 2);
    assert.equal(r.payloadLen, 12n);
    assert.equal(r.maskLe, 0x37fa213d);
    assert.equal(r.outHdrLen, 6);

    // 16-bit extended length (len=300 = 0x012c), masked
    r = parse([0x82, 0xfe, 0x01, 0x2c, 0xaa, 0xbb, 0xcc, 0xdd], align);
    assert.equal(r.hdrLen, 8);
    assert.equal(r.payloadLen, 300n);
    assert.equal(r.maskLe, 0xddccbbaa);

    // 64-bit extended length (len=70000 = 0x0000000000011170), unmasked
    r = parse([0x81, 0x7f, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x11, 0x70], align);
    assert.equal(r.hdrLen, 10);
    assert.equal(r.payloadLen, 70000n);
    assert.equal(r.maskLe, 0);

    // 64-bit extended length, masked
    r = parse([0x81, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x11, 0x22, 0x33, 0x44], align);
    assert.equal(r.hdrLen, 14);
    assert.equal(r.payloadLen, 131072n);
    assert.equal(r.maskLe, 0x44332211);

    // Truncated headers -> 0 (need more).
    assert.equal(parse([0x81], align).hdrLen, 0);
    assert.equal(parse([0x81, 0xfe, 0x01], align).hdrLen, 0);
    assert.equal(parse([0x81, 0xff, 0, 0, 0, 0, 0, 0, 0, 5, 1, 2], align).hdrLen, 0);

    // Protocol errors -> -1.
    assert.equal(parse([0xc1, 0x00], align).hdrLen, -1); // RSV1 set
    assert.equal(parse([0x83, 0x00], align).hdrLen, -1); // reserved opcode 3
    assert.equal(parse([0x09, 0x00], align).hdrLen, -1); // fragmented ping
    assert.equal(parse([0x89, 0x7e, 0x00, 0x7e], align).hdrLen, -1); // control payload > 125
    assert.equal(parse([0x81, 0x7f, 0x80, 0, 0, 0, 0, 0, 0, 0], align).hdrLen, -1); // 64-bit MSB set
    tests += 13;
  }

  // Benchmark ws_unmask (MB/s).
  const benchLen = 131072;
  ensureMem(memory, 135168);
  const iters = 1000;
  const t0 = performance.now();
  for (let r = 0; r < iters; r++) {
    ws_unmask(4096, benchLen, maskLe);
  }
  const dt = (performance.now() - t0) / 1000;
  const unmaskMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      ws_unmask_mbs: unmaskMbps.toFixed(1),
    },
  };
}

async function main() {
  const runTests = process.argv.includes("--test");
  const built = buildAll();
  if (!runTests) return;

  const byName = new Map(built.map((r) => [r.name, r.bytes]));
  const sse = await testSse(byName.get("dm_sse_simd"));
  const fuzzy = await testFuzzy(byName.get("dm_fuzzy_simd"));
  const ws = await testWs(byName.get("dm_ws_simd"));

  const totalTests = sse.tests + fuzzy.tests + ws.tests;
  process.stdout.write("\n--- Test & Benchmark Summary ---\n");
  process.stdout.write(
    `dm_sse_simd.wasm   ${String(byName.get("dm_sse_simd").length).padStart(5)} B | tests: ${sse.tests} | scan_sse_events: ${sse.bench.scan_sse_events_mbs} MB/s | escape_json_str: ${sse.bench.escape_json_str_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_fuzzy_simd.wasm ${String(byName.get("dm_fuzzy_simd").length).padStart(5)} B | tests: ${fuzzy.tests} | ci_index_of: ${fuzzy.bench.ci_index_of_mbs} MB/s | fuzzy_score: ${fuzzy.bench.fuzzy_score_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_ws_simd.wasm    ${String(byName.get("dm_ws_simd").length).padStart(5)} B | tests: ${ws.tests} | ws_unmask: ${ws.bench.ws_unmask_mbs} MB/s\n`,
  );
  process.stdout.write(`total passed: ${totalTests}\n`);
}

main().catch((err) => {
  process.stderr.write(`${err.stack || err.message}\n`);
  process.exit(1);
});
