#!/usr/bin/env node
// Compiles pure hand-written WAT SIMD128 modules in wasm/*.wat to dist/web/wasm/*.wasm
// using UltraBlue's zero-dependency assembleWat assembler.
// With --test, verifies correctness across aligned/unaligned boundaries (0..8192 B)
// and prints MB/s throughput benchmarks and .wasm byte sizes.

import assert from "node:assert/strict";
import crypto from "node:crypto";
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
  "dm_sha256_simd",
  "dm_b64_simd",
  "dm_ansi_simd",
  "dm_md_simd",
  "dm_url_simd",
  "dm_diff_simd",
  "dm_chacha20_simd",
  "dm_varint_simd",
  "dm_lz4_simd",
  "dm_json_simd",
  "dm_crc32_simd",
  "dm_hex_simd",
  "dm_fnv_simd",
  "dm_line_simd",
  "dm_grep_simd",
  "dm_hmac_simd",
  "dm_xxh64_simd",
  "dm_utf16_simd",
  "dm_poly1305_simd",
  "dm_token_simd",
  "dm_rle_simd",
  "dm_adler32_simd",
  "dm_siphash_simd",
  "dm_binary_simd",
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
    assert.ok(WebAssembly.validate(bytes), `WebAssembly.validate failed for ${name}.wasm`);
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

async function testSha256(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, sha256, hmac_sha256, hex_encode } = instance.exports;
  ensureMem(memory, 262144);

  const runHashHex = (data, align = 0) => {
    const inPtr = 4096 + align;
    const digestPtr = 200000;
    const hexPtr = 200064;
    writeBytes(memory, inPtr, data);
    sha256(inPtr, data.length, digestPtr);
    hex_encode(digestPtr, 32, hexPtr);
    return readStr(memory, hexPtr, 64);
  };

  // NIST FIPS 180-4 SHA-256 test vectors.
  const nistVectors = [
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    [
      "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    ],
    [
      "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu",
      "cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1",
    ],
  ];
  for (let align = 0; align < 8; align++) {
    for (const [msg, expected] of nistVectors) {
      const got = runHashHex(enc.encode(msg), align);
      assert.equal(got, expected, `sha256 NIST mismatch align=${align} len=${msg.length}`);
      tests++;
    }
  }

  // Block-boundary sweep (0..192 bytes) against node:crypto.
  for (let len = 0; len <= 192; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 31 + 7) & 0xff;
    const expected = crypto.createHash("sha256").update(data).digest("hex");
    assert.equal(runHashHex(data, len & 7), expected, `sha256 sweep len=${len}`);
    tests++;
  }

  // RFC 4231 HMAC-SHA256 test vectors (cases 1, 2, 3, 6).
  const hmacVectors = [
    {
      key: new Uint8Array(20).fill(0x0b),
      msg: enc.encode("Hi There"),
      exp: "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
    },
    {
      key: enc.encode("Jefe"),
      msg: enc.encode("what do ya want for nothing?"),
      exp: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    },
    {
      key: new Uint8Array(20).fill(0xaa),
      msg: new Uint8Array(50).fill(0xdd),
      exp: "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe",
    },
    {
      key: new Uint8Array(131).fill(0xaa),
      msg: enc.encode("Test Using Larger Than Block-Size Key - Hash Key First"),
      exp: "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
    },
  ];
  for (const tc of hmacVectors) {
    const kPtr = 4096;
    const mPtr = 8192;
    const dPtr = 200000;
    const hPtr = 200064;
    writeBytes(memory, kPtr, tc.key);
    writeBytes(memory, mPtr, tc.msg);
    hmac_sha256(kPtr, tc.key.length, mPtr, tc.msg.length, dPtr);
    hex_encode(dPtr, 32, hPtr);
    assert.equal(readStr(memory, hPtr, 64), tc.exp);
    tests++;
  }

  // hex_encode SIMD + tail sweep (0..67 bytes).
  for (let len = 0; len <= 67; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 53 + 11) & 0xff;
    const src = 4096 + (len & 7);
    const dst = 65536;
    writeBytes(memory, src, data);
    hex_encode(src, len, dst);
    const expected = Buffer.from(data).toString("hex");
    assert.equal(readStr(memory, dst, len * 2), expected, `hex_encode len=${len}`);
    tests++;
  }

  // Benchmarks (MB/s).
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = i & 0xff;
  writeBytes(memory, 4096, benchBuf);
  const iters = 100;
  let t0 = performance.now();
  for (let r = 0; r < iters; r++) sha256(4096, benchLen, 200000);
  let dt = (performance.now() - t0) / 1000;
  const shaMbps = (benchLen * iters) / (1024 * 1024) / dt;

  ensureMem(memory, 524288);
  t0 = performance.now();
  for (let r = 0; r < iters; r++) hex_encode(4096, benchLen, 200000);
  dt = (performance.now() - t0) / 1000;
  const hexMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      sha256_mbs: shaMbps.toFixed(1),
      hex_encode_mbs: hexMbps.toFixed(1),
    },
  };
}

async function testB64(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, b64_encode, b64_decode } = instance.exports;
  ensureMem(memory, 524288);

  // RFC 4648 test vectors (standard + url-safe).
  const rfcVectors = [
    ["", ""],
    ["f", "Zg=="],
    ["fo", "Zm8="],
    ["foo", "Zm9v"],
    ["foob", "Zm9vYg=="],
    ["fooba", "Zm9vYmE="],
    ["foobar", "Zm9vYmFy"],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [plain, exp] of rfcVectors) {
      const pb = enc.encode(plain);
      const src = 4096 + align;
      const dst = 32768 + align;
      const decDst = 65536 + align;
      writeBytes(memory, src, pb);
      const elen = b64_encode(src, pb.length, dst, 0);
      assert.equal(readStr(memory, dst, elen), exp, `b64_encode RFC align=${align}`);
      const dlen = b64_decode(dst, elen, decDst);
      assert.equal(dlen, pb.length);
      assert.equal(readStr(memory, decDst, dlen), plain);
      tests++;
    }
  }

  // Standard vs URL-safe alphabet (+/ vs -_) and roundtrip lengths 0..300.
  for (let len = 0; len <= 300; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 97 + 0xc3) & 0xff;
    const src = 4096 + (len & 7);
    const encPtr = 32768;
    const decPtr = 65536;
    writeBytes(memory, src, data);

    const stdExp = Buffer.from(data).toString("base64");
    const stdLen = b64_encode(src, len, encPtr, 0);
    assert.equal(readStr(memory, encPtr, stdLen), stdExp, `b64 std encode len=${len}`);
    const stdDecLen = b64_decode(encPtr, stdLen, decPtr);
    assert.equal(stdDecLen, len);
    assert.deepEqual(new Uint8Array(memory.buffer, decPtr, len), data);

    const urlExp = stdExp.replace(/\+/g, "-").replace(/\//g, "_");
    const urlLen = b64_encode(src, len, encPtr, 1);
    assert.equal(readStr(memory, encPtr, urlLen), urlExp, `b64 url encode len=${len}`);
    const urlDecLen = b64_decode(encPtr, urlLen, decPtr);
    assert.equal(urlDecLen, len);
    assert.deepEqual(new Uint8Array(memory.buffer, decPtr, len), data);

    // Unpadded decode support.
    const unpadded = urlExp.replace(/=+$/, "");
    const ub = enc.encode(unpadded);
    writeBytes(memory, encPtr, ub);
    const unpadDecLen = b64_decode(encPtr, ub.length, decPtr);
    assert.equal(unpadDecLen, len, `b64 unpadded decode len=${len}`);
    assert.deepEqual(new Uint8Array(memory.buffer, decPtr, len), data);
    tests++;
  }

  // Invalid inputs must return -1.
  const badInputs = ["a", "abcde", "Z===", "a=bc", "a===", "Zm!v", "!!!!", "ab=c", "Zm9vZm9vZm9vZm!v"];
  for (const bad of badInputs) {
    const bb = enc.encode(bad);
    writeBytes(memory, 4096, bb);
    assert.equal(b64_decode(4096, bb.length, 32768), -1, `b64_decode should reject ${bad}`);
    tests++;
  }

  // Benchmarks (MB/s).
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 13) & 0xff;
  writeBytes(memory, 4096, benchBuf);
  const iters = 200;
  let t0 = performance.now();
  let encLen = 0;
  for (let r = 0; r < iters; r++) encLen = b64_encode(4096, benchLen, 160000, 0);
  let dt = (performance.now() - t0) / 1000;
  const encMbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let decLen = 0;
  for (let r = 0; r < iters; r++) decLen = b64_decode(160000, encLen, 4096);
  dt = (performance.now() - t0) / 1000;
  assert.equal(decLen, benchLen);
  const decMbps = (encLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      b64_encode_mbs: encMbps.toFixed(1),
      b64_decode_mbs: decMbps.toFixed(1),
    },
  };
}

async function testAnsi(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, ansi_strip, utf8_valid } = instance.exports;
  ensureMem(memory, 524288);

  const ansiCases = [
    ["", ""],
    ["plain text without escapes", "plain text without escapes"],
    ["\x1b[31mred\x1b[0m", "red"],
    ["prefix \x1b[1;38;2;255;0;128mbold\x1b[22;39m suffix", "prefix bold suffix"],
    ["\x1b]0;Window Title\x07hello", "hello"],
    ["\x1b]8;;https://example.com\x1b\\link\x1b]8;;\x1b\\", "link"],
    ["a\x1b(B\x1b[2J\x1b[H\x1b[?25lclean\x1b[?25h", "aclean"],
    ["x".repeat(40) + "\x1b[32m" + "y".repeat(40) + "\x1b[0m", "x".repeat(40) + "y".repeat(40)],
    ["trailing trunc \x1b[31", "trailing trunc "],
    ["trailing osc \x1b]0;unterminated", "trailing osc "],
    ["bare esc \x1b", "bare esc "],
    ["dcs \x1bP1$r0m\x1b\\ok", "dcs ok"],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [inp, exp] of ansiCases) {
      const ib = enc.encode(inp);
      const src = 4096 + align;
      const dst = 32768 + align;
      writeBytes(memory, src, ib);
      const n = ansi_strip(src, ib.length, dst);
      assert.equal(readStr(memory, dst, n), exp, `ansi_strip align=${align}`);
      tests++;
    }
  }

  // Valid UTF-8 cases (ASCII, 2/3/4-byte, boundary code points).
  const validUtf8 = [
    enc.encode(""),
    enc.encode("Hello, pure ASCII! " + "a".repeat(128)),
    enc.encode("cafe\u0301 \u00e9 \u00df \u00ff"),
    enc.encode("\u0800 \u4e2d\u6587 \ud7ff \ue000 \ufffd"),
    enc.encode("\u{10000} \u{1f600} \u{10ffff}"),
    enc.encode("a".repeat(31) + "\u00e9" + "b".repeat(64) + "\u{1f680}"),
  ];
  for (let align = 0; align < 8; align++) {
    for (const b of validUtf8) {
      const ptr = 4096 + align;
      writeBytes(memory, ptr, b);
      assert.equal(utf8_valid(ptr, b.length), 1, `utf8_valid should accept len=${b.length} align=${align}`);
      tests++;
    }
  }

  // Invalid UTF-8 cases (overlong, surrogates, > U+10FFFF, truncated, lone cont).
  const invalidUtf8 = [
    [0x80],
    [0xbf],
    [0xc0, 0xaf], // overlong 2-byte '/'
    [0xc1, 0xbf], // overlong 2-byte
    [0xc2], // truncated 2-byte
    [0xc2, 0x20], // bad continuation
    [0xe0, 0x80, 0xaf], // overlong 3-byte
    [0xe0, 0x9f, 0xbf], // overlong 3-byte
    [0xed, 0xa0, 0x80], // UTF-16 surrogate U+D800
    [0xed, 0xbf, 0xbf], // UTF-16 surrogate U+DFFF
    [0xe1, 0x80], // truncated 3-byte
    [0xf0, 0x80, 0x80, 0xaf], // overlong 4-byte
    [0xf0, 0x8f, 0xbf, 0xbf], // overlong 4-byte
    [0xf4, 0x90, 0x80, 0x80], // U+110000 (> max)
    [0xf5, 0x80, 0x80, 0x80], // invalid lead
    [0xf0, 0x90, 0x80], // truncated 4-byte
    [...new Array(40).fill(0x61), 0xff], // invalid after SIMD ASCII prefix
  ];
  for (let align = 0; align < 8; align++) {
    for (const arr of invalidUtf8) {
      const b = new Uint8Array(arr);
      const ptr = 4096 + align;
      writeBytes(memory, ptr, b);
      assert.equal(utf8_valid(ptr, b.length), 0, `utf8_valid should reject ${arr.map((x) => x.toString(16)).join(" ")}`);
      tests++;
    }
  }

  // Benchmarks (MB/s).
  const benchLen = 131072;
  const cleanBuf = enc.encode("plain log line without escape sequences 0123456789abcdef\n".repeat(2299));
  writeBytes(memory, 4096, cleanBuf);
  const iters = 300;
  let t0 = performance.now();
  let stripped = 0;
  for (let r = 0; r < iters; r++) stripped = ansi_strip(4096, cleanBuf.length, 160000);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(stripped, cleanBuf.length);
  const ansiMbps = (cleanBuf.length * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let ok = 0;
  for (let r = 0; r < iters; r++) ok = utf8_valid(4096, cleanBuf.length);
  dt = (performance.now() - t0) / 1000;
  assert.equal(ok, 1);
  const utf8Mbps = (cleanBuf.length * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      ansi_strip_mbs: ansiMbps.toFixed(1),
      utf8_valid_mbs: utf8Mbps.toFixed(1),
    },
  };
}

async function testMd(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, md_scan_blocks, md_find_fence } = instance.exports;
  ensureMem(memory, 524288);

  const readBlocks = (srcStr, maxBlocks = 64, align = 0) => {
    const b = enc.encode(srcStr);
    const ptr = 4096 + align;
    const outPtr = 200000;
    writeBytes(memory, ptr, b);
    const n = md_scan_blocks(ptr, b.length, outPtr, maxBlocks);
    const dv = new DataView(memory.buffer, outPtr, n * 16);
    const blocks = [];
    for (let i = 0; i < n; i++) {
      const start = dv.getInt32(i * 16, true);
      const end = dv.getInt32(i * 16 + 4, true);
      const kind = dv.getInt32(i * 16 + 8, true);
      const level = dv.getInt32(i * 16 + 12, true);
      blocks.push({ start, end, kind, level, text: srcStr.slice(start, end) });
    }
    return blocks;
  };

  // Full Markdown document block scan.
  const doc = [
    "# Title One",
    "",
    "Paragraph line one",
    "Paragraph line two",
    "",
    "## Subheading",
    "",
    "```js",
    "const x = 1;",
    "```",
    "",
    "> quote line 1",
    "> quote line 2",
    "",
    "- item a",
    "* item b",
    "1. ordered",
    "",
    "---",
  ].join("\n");

  for (let align = 0; align < 8; align++) {
    const blocks = readBlocks(doc, 32, align);
    assert.equal(blocks.length, 9, `md_scan_blocks count align=${align}`);
    assert.deepEqual(
      blocks.map((b) => [b.kind, b.level]),
      [
        [1, 1], // # Title One
        [0, 0], // Paragraph
        [1, 2], // ## Subheading
        [2, 3], // ```js ... ```
        [3, 1], // > quote
        [4, 1], // - item a
        [4, 1], // * item b
        [4, 1], // 1. ordered
        [5, 0], // ---
      ],
    );
    tests++;
  }

  // CRLF and max_blocks cap.
  const crlfDoc = "### H3\r\n\r\n~~~\r\ncode\r\n~~~\r\n";
  const crlfBlocks = readBlocks(crlfDoc, 16);
  assert.equal(crlfBlocks.length, 2);
  assert.equal(crlfBlocks[0].kind, 1);
  assert.equal(crlfBlocks[0].level, 3);
  assert.equal(crlfBlocks[0].text, "### H3");
  assert.equal(crlfBlocks[1].kind, 2);
  assert.equal(crlfBlocks[1].level, 3);
  assert.equal(readBlocks(crlfDoc, 1).length, 1);
  assert.equal(readBlocks("", 10).length, 0);
  tests += 4;

  // md_find_fence tests.
  const fenceDoc = "intro text here\nno fence yet `inline`\n   ```rust\nfn main() {}\n```\n~~~py\npass\n~~~\n";
  const fb = enc.encode(fenceDoc);
  for (let align = 0; align < 8; align++) {
    const ptr = 4096 + align;
    writeBytes(memory, ptr, fb);
    const f1 = md_find_fence(ptr, fb.length, 0);
    assert.equal(f1, fenceDoc.indexOf("```rust"), `md_find_fence f1 align=${align}`);
    const f2 = md_find_fence(ptr, fb.length, f1 + 3);
    assert.equal(f2, fenceDoc.indexOf("```\n~~~"), `md_find_fence f2 align=${align}`);
    const f3 = md_find_fence(ptr, fb.length, f2 + 3);
    assert.equal(f3, fenceDoc.indexOf("~~~py"), `md_find_fence f3 align=${align}`);
    const f4 = md_find_fence(ptr, fb.length, f3 + 3);
    assert.equal(f4, fenceDoc.lastIndexOf("~~~"), `md_find_fence f4 align=${align}`);
    assert.equal(md_find_fence(ptr, fb.length, f4 + 3), -1);
    tests++;
  }
  // 4 leading spaces is NOT a fenced code block (indented code).
  const indentDoc = "    ```not a fence\n";
  writeBytes(memory, 4096, enc.encode(indentDoc));
  assert.equal(md_find_fence(4096, indentDoc.length, 0), -1);
  tests++;

  // Benchmark md_scan_blocks and md_find_fence (MB/s).
  const chunk = enc.encode("# Heading\n\nSome markdown paragraph line with words.\n\n- bullet item\n\n```c\nint x = 0;\n```\n\n");
  const benchBuf = new Uint8Array(131072);
  let pos = 0;
  while (pos + chunk.length <= benchBuf.length) {
    benchBuf.set(chunk, pos);
    pos += chunk.length;
  }
  writeBytes(memory, 4096, benchBuf);
  const iters = 200;
  let t0 = performance.now();
  let blkCount = 0;
  for (let r = 0; r < iters; r++) blkCount = md_scan_blocks(4096, pos, 200000, 16384);
  let dt = (performance.now() - t0) / 1000;
  assert.ok(blkCount > 1000);
  const scanMbps = (pos * iters) / (1024 * 1024) / dt;

  const fenceBenchBuf = new Uint8Array(pos);
  fenceBenchBuf.fill(0x61); // 'a'
  fenceBenchBuf[pos - 10] = 0x0a;
  fenceBenchBuf[pos - 9] = 0x60;
  fenceBenchBuf[pos - 8] = 0x60;
  fenceBenchBuf[pos - 7] = 0x60;
  fenceBenchBuf[pos - 6] = 0x0a;
  writeBytes(memory, 4096, fenceBenchBuf);
  t0 = performance.now();
  let foff = -1;
  for (let r = 0; r < iters; r++) foff = md_find_fence(4096, pos, 0);
  dt = (performance.now() - t0) / 1000;
  assert.equal(foff, pos - 9);
  const fenceMbps = (pos * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      md_scan_blocks_mbs: scanMbps.toFixed(1),
      md_find_fence_mbs: fenceMbps.toFixed(1),
    },
  };
}

async function testUrl(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, url_find_query, path_is_safe } = instance.exports;
  ensureMem(memory, 262144);

  const refFindQuery = (s) => {
    const q = s.indexOf("?");
    const h = s.indexOf("#");
    if (q === -1) return -1;
    if (h !== -1 && h < q) return -1;
    return q;
  };

  const urlCases = [
    "",
    "/",
    "https://example.com/path",
    "https://example.com/path?a=1",
    "https://example.com/path?a=1#frag",
    "https://example.com/path#frag?notquery",
    "?",
    "#",
    "?#",
    "#?",
    "a".repeat(15) + "?x=1",
    "a".repeat(16) + "?x=1",
    "a".repeat(15) + "#h?x=1",
    "a".repeat(16) + "#h?x=1",
    "https://example.com/" + "seg/".repeat(200) + "?k=v#end",
    "https://example.com/" + "seg/".repeat(200) + "#end?k=v",
    "https://example.com/" + "x".repeat(4096),
  ];
  for (let align = 0; align < 16; align++) {
    for (const s of urlCases) {
      const b = enc.encode(s);
      const ptr = 4096 + align;
      writeBytes(memory, ptr, b);
      assert.equal(url_find_query(ptr, b.length), refFindQuery(s), `url_find_query align=${align} len=${b.length}`);
      tests++;
    }
  }
  assert.equal(url_find_query(4096, -5), -1);
  tests++;

  const pathCases = [
    ["", 0],
    ["/", 1],
    ["index.html", 1],
    ["/api/v1/chat", 1],
    ["dir/sub/.hidden", 1],
    ["dir/./file", 1],
    ["dir/a..b/file", 1],
    ["dir/b../file", 1],
    ["dir/.../file", 1],
    ["..", 0],
    ["../secret", 0],
    ["a/..", 0],
    ["a/../b", 0],
    ["a\\b", 0],
    ["\\", 0],
    ["a\x00b", 0],
    ["a\nb", 0],
    ["a\rb", 0],
    ["a\tb", 0],
    ["a\x1fb", 0],
    ["a".repeat(15) + "/../x", 0],
    ["a".repeat(14) + "/../x", 0],
    ["a".repeat(16) + "/../x", 0],
    ["a".repeat(14) + "/..", 0],
    ["a".repeat(15) + "/..", 0],
    ["a".repeat(15) + "/ok.txt", 1],
    ["a".repeat(15) + "\\bad", 0],
    ["a".repeat(15) + "\x01bad", 0],
    ["/safe/" + "segment/".repeat(250) + "file.wasm", 1],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [p, exp] of pathCases) {
      const b = enc.encode(p);
      const ptr = 4096 + align;
      writeBytes(memory, ptr, b);
      assert.equal(path_is_safe(ptr, b.length), exp, `path_is_safe align=${align} path=${JSON.stringify(p)}`);
      tests++;
    }
  }
  assert.equal(path_is_safe(4096, -1), 0);
  tests++;

  // Benchmarks (MB/s).
  const benchLen = 131072;
  const urlBench = new Uint8Array(benchLen);
  urlBench.fill(0x61); // 'a'
  urlBench[benchLen - 8] = 0x3f; // '?'
  writeBytes(memory, 4096, urlBench);
  const iters = 400;
  let t0 = performance.now();
  let qoff = -1;
  for (let r = 0; r < iters; r++) qoff = url_find_query(4096, benchLen);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(qoff, benchLen - 8);
  const urlMbps = (benchLen * iters) / (1024 * 1024) / dt;

  const pathBench = enc.encode("/assets/ui/components/file.js/".repeat(4369));
  writeBytes(memory, 4096, pathBench);
  t0 = performance.now();
  let safe = 0;
  for (let r = 0; r < iters; r++) safe = path_is_safe(4096, pathBench.length);
  dt = (performance.now() - t0) / 1000;
  assert.equal(safe, 1);
  const pathMbps = (pathBench.length * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      url_find_query_mbs: urlMbps.toFixed(1),
      path_is_safe_mbs: pathMbps.toFixed(1),
    },
  };
}

function refFnv1a32(bytes, start, end) {
  let h = 0x811c9dc5;
  for (let i = start; i < end; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function refHashLines(bytes) {
  const out = [];
  let start = 0;
  while (start < bytes.length) {
    let end = bytes.indexOf(10, start);
    if (end === -1) end = bytes.length;
    out.push(refFnv1a32(bytes, start, end));
    start = end < bytes.length ? end + 1 : bytes.length;
  }
  return out;
}

async function testDiff(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, common_prefix, common_suffix, hash_lines } = instance.exports;
  ensureMem(memory, 524288);

  const pairCases = [
    ["", ""],
    ["", "abc"],
    ["abc", ""],
    ["a", "a"],
    ["a", "b"],
    ["abcdef", "abcxyz"],
    ["xyzabc", "123abc"],
    ["same", "same"],
    ["short", "shorter"],
    ["prefix_match_" + "x".repeat(120) + "_A", "prefix_match_" + "x".repeat(120) + "_B"],
    ["A_" + "y".repeat(120) + "_suffix_match", "B_" + "y".repeat(120) + "_suffix_match"],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [sa, sb] of pairCases) {
      const ba = enc.encode(sa);
      const bb = enc.encode(sb);
      const pa = 4096 + align;
      const pb = 16384 + (align & 7);
      writeBytes(memory, pa, ba);
      writeBytes(memory, pb, bb);
      let expPre = 0;
      while (expPre < ba.length && expPre < bb.length && ba[expPre] === bb[expPre]) expPre++;
      let expSuf = 0;
      while (
        expSuf < ba.length &&
        expSuf < bb.length &&
        ba[ba.length - 1 - expSuf] === bb[bb.length - 1 - expSuf]
      ) {
        expSuf++;
      }
      assert.equal(common_prefix(pa, ba.length, pb, bb.length), expPre, `common_prefix align=${align}`);
      assert.equal(common_suffix(pa, ba.length, pb, bb.length), expSuf, `common_suffix align=${align}`);
      tests++;
    }
  }

  // Exact mismatch position sweep inside and across 16-byte SIMD lanes.
  for (const len of [1, 15, 16, 17, 31, 32, 33, 64]) {
    const ba = new Uint8Array(len).fill(0x5a);
    const bb = new Uint8Array(len).fill(0x5a);
    for (const pos of [0, Math.min(len - 1, 7), Math.min(len - 1, 15), Math.min(len - 1, 16), len - 1]) {
      bb.set(ba);
      bb[pos] ^= 1;
      writeBytes(memory, 4096, ba);
      writeBytes(memory, 8192, bb);
      assert.equal(common_prefix(4096, len, 8192, len), pos, `prefix sweep len=${len} pos=${pos}`);
      assert.equal(common_suffix(4096, len, 8192, len), len - 1 - pos, `suffix sweep len=${len} pos=${pos}`);
      tests++;
    }
  }

  // hash_lines correctness tests.
  const lineDocs = [
    "",
    "\n",
    "single",
    "single\n",
    "a\nb\nc",
    "a\nb\nc\n",
    "a\n\nb\n",
    "line_15_bytes__\nline_16_bytes___\nline_17_bytes____\n",
    "alpha\nbeta\ngamma\n".repeat(40),
  ];
  for (let align = 0; align < 16; align++) {
    for (const doc of lineDocs) {
      const b = enc.encode(doc);
      const ptr = 4096 + align;
      const outPtr = 200000;
      writeBytes(memory, ptr, b);
      const exp = refHashLines(b);
      const n = hash_lines(ptr, b.length, outPtr, 512);
      assert.equal(n, exp.length, `hash_lines count align=${align} len=${b.length}`);
      const dv = new DataView(memory.buffer, outPtr, n * 4);
      for (let i = 0; i < n; i++) {
        assert.equal(dv.getUint32(i * 4, true), exp[i], `hash_lines[${i}] align=${align}`);
      }
      tests++;
    }
  }
  // max_lines cap.
  {
    const b = enc.encode("one\ntwo\nthree\nfour\n");
    writeBytes(memory, 4096, b);
    assert.equal(hash_lines(4096, b.length, 200000, 2), 2);
    assert.equal(hash_lines(4096, b.length, 200000, 0), 0);
    tests += 2;
  }

  // Benchmarks (MB/s).
  const benchLen = 131072;
  const ba = new Uint8Array(benchLen).fill(0x41);
  const bb = new Uint8Array(benchLen).fill(0x41);
  bb[benchLen - 1] = 0x42;
  writeBytes(memory, 4096, ba);
  writeBytes(memory, 140000, bb);
  const iters = 400;
  let t0 = performance.now();
  let cp = 0;
  for (let r = 0; r < iters; r++) cp = common_prefix(4096, benchLen, 140000, benchLen);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(cp, benchLen - 1);
  const preMbps = (benchLen * iters) / (1024 * 1024) / dt;

  bb[benchLen - 1] = 0x41;
  bb[0] = 0x42;
  writeBytes(memory, 140000, bb);
  t0 = performance.now();
  let cs = 0;
  for (let r = 0; r < iters; r++) cs = common_suffix(4096, benchLen, 140000, benchLen);
  dt = (performance.now() - t0) / 1000;
  assert.equal(cs, benchLen - 1);
  const sufMbps = (benchLen * iters) / (1024 * 1024) / dt;

  const lineChunk = enc.encode("const line = 'sample diff payload for line hashing';\n");
  const lineBuf = new Uint8Array(benchLen);
  let lpos = 0;
  while (lpos + lineChunk.length <= benchLen) {
    lineBuf.set(lineChunk, lpos);
    lpos += lineChunk.length;
  }
  writeBytes(memory, 4096, lineBuf);
  t0 = performance.now();
  let lc = 0;
  for (let r = 0; r < 200; r++) lc = hash_lines(4096, lpos, 300000, 16384);
  dt = (performance.now() - t0) / 1000;
  assert.ok(lc > 2000);
  const hashMbps = (lpos * 200) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      common_prefix_mbs: preMbps.toFixed(1),
      common_suffix_mbs: sufMbps.toFixed(1),
      hash_lines_mbs: hashMbps.toFixed(1),
    },
  };
}

function hexToBytes(hex) {
  const clean = hex.replace(/\s+/g, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, "0");
  }
  return s;
}

function refVarintEncode(val) {
  let v = BigInt.asUintN(64, val);
  const out = [];
  while (true) {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v !== 0n) {
      out.push(b | 0x80);
    } else {
      out.push(b);
      break;
    }
  }
  return new Uint8Array(out);
}

async function testChacha20(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, chacha20_xor } = instance.exports;
  ensureMem(memory, 524288);

  // RFC 8439 section 2.4.2 exact test vector.
  const key = new Uint8Array(32);
  for (let i = 0; i < 32; i++) key[i] = i;
  const nonce = hexToBytes("000000000000004a00000000");
  const plaintext = enc.encode(
    "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.",
  );
  const expectedCt = hexToBytes(
    "6e2e359a2568f98041ba0728dd0d6981" +
      "e97e7aec1d4360c20a27afccfd9fae0b" +
      "f91b65c5524733ab8f593dabcd62b357" +
      "1639d624e65152ab8f530c359f0861d8" +
      "07ca0dbf500d6a6156a38e088a22b65e" +
      "52bc514d16ccf806818ce91ab7793736" +
      "5af90bbf74a35be6b40b8eedf2785e42" +
      "874d",
  );
  assert.equal(plaintext.length, expectedCt.length);

  for (let align = 0; align < 16; align++) {
    const kp = 1024 + align;
    const np = 2048 + align;
    const ip = 4096 + align;
    const op = 16384 + align;
    writeBytes(memory, kp, key);
    writeBytes(memory, np, nonce);
    writeBytes(memory, ip, plaintext);
    const n = chacha20_xor(kp, np, 1, ip, plaintext.length, op);
    assert.equal(n, plaintext.length);
    const got = new Uint8Array(memory.buffer, op, n);
    assert.equal(bytesToHex(got), bytesToHex(expectedCt), `RFC8439 encrypt align=${align}`);
    // Decrypt round-trip (in-place).
    const n2 = chacha20_xor(kp, np, 1, op, n, op);
    assert.equal(n2, plaintext.length);
    assert.deepEqual(new Uint8Array(memory.buffer, op, n2), plaintext, `RFC8439 decrypt align=${align}`);
    tests += 2;
  }

  // Length edge cases (0, 1, 15, 16, 17, 31, 32, 48, 63, 64, 65, 127, 128, 129, 513).
  const lengths = [0, 1, 15, 16, 17, 31, 32, 48, 63, 64, 65, 127, 128, 129, 513];
  writeBytes(memory, 1024, key);
  writeBytes(memory, 2048, nonce);
  for (const len of lengths) {
    const src = new Uint8Array(len);
    for (let i = 0; i < len; i++) src[i] = (i * 37 + 13) & 0xff;
    writeBytes(memory, 4096, src);
    const encLen = chacha20_xor(1024, 2048, 1, 4096, len, 16384);
    assert.equal(encLen, len);
    const ct = new Uint8Array(memory.buffer, 16384, len).slice();
    if (len > 0 && len <= expectedCt.length) {
      // Compare against Node's OpenSSL chacha20 stream for exactness.
      const iv = new Uint8Array(16);
      new DataView(iv.buffer).setUint32(0, 1, true);
      iv.set(nonce, 4);
      const cipher = crypto.createCipheriv("chacha20", key, iv);
      const nodeCt = Buffer.concat([cipher.update(src), cipher.final()]);
      assert.equal(bytesToHex(ct), bytesToHex(nodeCt), `chacha20 len=${len} vs node`);
    }
    const decLen = chacha20_xor(1024, 2048, 1, 16384, len, 32768);
    assert.equal(decLen, len);
    assert.deepEqual(new Uint8Array(memory.buffer, 32768, len), src);
    tests++;
  }

  // Benchmark (MB/s).
  const benchLen = 131072;
  const benchIn = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchIn[i] = i & 0xff;
  writeBytes(memory, 4096, benchIn);
  const iters = 100;
  const t0 = performance.now();
  let last = 0;
  for (let r = 0; r < iters; r++) {
    last = chacha20_xor(1024, 2048, 1, 4096, benchLen, 140000);
  }
  const dt = (performance.now() - t0) / 1000;
  assert.equal(last, benchLen);
  const mbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: { chacha20_xor_mbs: mbs.toFixed(1) },
  };
}

async function testVarint(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, varint_decode, varint_encode, connect_frame_peek } = instance.exports;
  ensureMem(memory, 262144);

  const values = [
    0n,
    1n,
    127n,
    128n,
    255n,
    300n,
    16383n,
    16384n,
    0x7fffffffn,
    0xffffffffn,
    0x123456789abcdef0n,
    0xffffffffffffffffn,
  ];
  // Encode/decode round-trip across both scalar (len < 16) and SIMD (len >= 16) paths.
  for (const val of values) {
    const exp = refVarintEncode(val);
    const encLen = varint_encode(val, 4096, 16);
    assert.equal(encLen, exp.length, `varint_encode len val=${val}`);
    assert.deepEqual(new Uint8Array(memory.buffer, 4096, encLen), exp, `varint_encode bytes val=${val}`);

    // Overflow cap check.
    assert.equal(varint_encode(val, 4096, encLen - 1), -1, `varint_encode cap-1 val=${val}`);

    // Decode exact length (scalar path).
    const dec1 = varint_decode(4096, encLen, 8192);
    assert.equal(dec1, encLen, `varint_decode scalar val=${val}`);
    assert.equal(new DataView(memory.buffer).getBigUint64(8192, true), val);

    // Decode padded to 24 bytes (SIMD128 path).
    new Uint8Array(memory.buffer, 4096 + encLen, 24 - encLen).fill(0xff);
    for (let align = 0; align < 16; align++) {
      const p = 12288 + align;
      writeBytes(memory, p, new Uint8Array(memory.buffer, 4096, 24));
      const dec2 = varint_decode(p, 24, 8192);
      assert.equal(dec2, encLen, `varint_decode simd align=${align} val=${val}`);
      assert.equal(new DataView(memory.buffer).getBigUint64(8192, true), val);
    }
    tests += 4 + 16;
  }

  // Truncated and overflow cases.
  {
    assert.equal(varint_decode(4096, 0, 8192), 0);
    writeBytes(memory, 4096, new Uint8Array([0x80]));
    assert.equal(varint_decode(4096, 1, 8192), 0);
    writeBytes(memory, 4096, new Uint8Array([0x80, 0x80, 0x80]));
    assert.equal(varint_decode(4096, 3, 8192), 0);
    // 10-byte overflow (10th byte = 0x02).
    const ov10 = new Uint8Array(16).fill(0x80);
    ov10[9] = 0x02;
    writeBytes(memory, 4096, ov10);
    assert.equal(varint_decode(4096, 10, 8192), -1);
    assert.equal(varint_decode(4096, 16, 8192), -1);
    // 11-byte overflow (all continuation bits).
    const ov11 = new Uint8Array(16).fill(0x80);
    ov11[10] = 0x01;
    writeBytes(memory, 4096, ov11);
    assert.equal(varint_decode(4096, 16, 8192), -1);
    tests += 6;
  }

  // connect_frame_peek tests.
  const frameCases = [
    { flags: 0, len: 0, bufLen: 5, expComplete: 1 },
    { flags: 0, len: 12, bufLen: 16, expComplete: 0 },
    { flags: 1, len: 12, bufLen: 17, expComplete: 1 },
    { flags: 2, len: 1024, bufLen: 2048, expComplete: 1 },
    { flags: 3, len: 0x01020304, bufLen: 64, expComplete: 0 },
  ];
  for (const tc of frameCases) {
    const hdr = new Uint8Array(5);
    hdr[0] = tc.flags;
    new DataView(hdr.buffer).setUint32(1, tc.len, false);
    writeBytes(memory, 4096, hdr);
    const total = connect_frame_peek(4096, tc.bufLen, 8192);
    assert.equal(total, 5 + tc.len);
    const dv = new DataView(memory.buffer, 8192, 12);
    assert.equal(dv.getInt32(0, true), tc.flags);
    assert.equal(dv.getUint32(4, true), tc.len);
    assert.equal(dv.getInt32(8, true), tc.expComplete);
    tests++;
  }
  // ConnectRPC error/need-more cases.
  {
    assert.equal(connect_frame_peek(4096, 0, 8192), 0);
    assert.equal(connect_frame_peek(4096, 4, 8192), 0);
    // Reserved flags bit set.
    writeBytes(memory, 4096, new Uint8Array([0x04, 0, 0, 0, 1]));
    assert.equal(connect_frame_peek(4096, 5, 8192), -1);
    writeBytes(memory, 4096, new Uint8Array([0x80, 0, 0, 0, 1]));
    assert.equal(connect_frame_peek(4096, 5, 8192), -1);
    // Length overflow (> 0x7ffffffa).
    writeBytes(memory, 4096, new Uint8Array([0x00, 0x7f, 0xff, 0xff, 0xfb]));
    assert.equal(connect_frame_peek(4096, 5, 8192), -1);
    tests += 5;
  }

  // Benchmark varint_decode SIMD path.
  const benchBuf = new Uint8Array(32);
  benchBuf.set(refVarintEncode(0x123456789abcdef0n), 0);
  writeBytes(memory, 4096, benchBuf);
  const iters = 200000;
  const t0 = performance.now();
  let c = 0;
  for (let r = 0; r < iters; r++) c = varint_decode(4096, 32, 8192);
  const dt = (performance.now() - t0) / 1000;
  assert.equal(c, 9);
  const mops = iters / 1e6 / dt;

  return {
    tests,
    bench: { varint_decode_mops: mops.toFixed(1) },
  };
}

async function testLz4(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, lz4_decompress, lz4_compress_fast } = instance.exports;
  ensureMem(memory, 1048576); // 1 MiB (hash table is at 0x40000..0x44000)

  const srcPtr = 4096;
  const cmpPtr = 135168; // 0x21000
  const outPtr = 327680; // 0x50000 (safely past 0x44000 hash table)

  const roundTrip = (data, label) => {
    const src = data instanceof Uint8Array ? data : enc.encode(data);
    writeBytes(memory, srcPtr, src);
    const cmpCap = src.length + Math.ceil(src.length / 255) + 64;
    const cmpLen = lz4_compress_fast(srcPtr, src.length, cmpPtr, cmpCap);
    assert.ok(cmpLen >= 0, `lz4_compress_fast failed for ${label}`);
    const decLen = lz4_decompress(cmpPtr, cmpLen, outPtr, src.length + 64);
    assert.equal(decLen, src.length, `lz4_decompress len mismatch for ${label}`);
    if (src.length > 0) {
      assert.deepEqual(new Uint8Array(memory.buffer, outPtr, decLen), src, `lz4 round-trip mismatch for ${label}`);
    }
    tests++;
    return cmpLen;
  };

  // Empty, tiny, and boundary inputs.
  roundTrip("", "empty");
  roundTrip("a", "1-byte");
  roundTrip("ab", "2-byte");
  roundTrip("abcdefghijkl", "12-byte");
  roundTrip("abcdefghijklm", "13-byte");
  roundTrip("abcdefghijklmnop", "16-byte");
  roundTrip("abcdefghijklmnopq", "17-byte");
  roundTrip("x".repeat(254), "254-rep");
  roundTrip("x".repeat(255), "255-rep");
  roundTrip("x".repeat(256), "256-rep");
  roundTrip("x".repeat(600), "600-rep");
  roundTrip("hello world! ".repeat(500), "phrase-rep");
  roundTrip("0123456789abcdef".repeat(256), "16B-pattern");
  roundTrip("0123456789abcde".repeat(256), "15B-pattern");
  roundTrip("0123456789abcdefg".repeat(256), "17B-pattern");

  // Confirm compression actually shrinks repetitive input.
  const repCmpLen = roundTrip("A".repeat(4096), "4k-rep");
  assert.ok(repCmpLen < 128, `expected high compression for 4k-rep, got ${repCmpLen}`);
  tests++;

  // Deterministic pseudo-random (incompressible) inputs across sizes.
  let seed = 0x12345678;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 24) & 0xff;
  };
  for (const sz of [1, 12, 13, 15, 16, 17, 63, 64, 255, 256, 1024, 4096, 16384]) {
    const rnd = new Uint8Array(sz);
    for (let i = 0; i < sz; i++) rnd[i] = nextRand();
    roundTrip(rnd, `rand-${sz}`);
  }

  // Malformed / truncated / overflow checks for lz4_decompress.
  {
    // Offset 0 invalid.
    writeBytes(memory, cmpPtr, new Uint8Array([0x10, 0x41, 0x00, 0x00]));
    assert.equal(lz4_decompress(cmpPtr, 4, outPtr, 64), -1);
    // Offset > dst_pos invalid.
    writeBytes(memory, cmpPtr, new Uint8Array([0x10, 0x41, 0x05, 0x00]));
    assert.equal(lz4_decompress(cmpPtr, 4, outPtr, 64), -1);
    // Truncated literal.
    writeBytes(memory, cmpPtr, new Uint8Array([0x50, 0x41, 0x42]));
    assert.equal(lz4_decompress(cmpPtr, 3, outPtr, 64), -1);
    // Output cap too small.
    writeBytes(memory, cmpPtr, new Uint8Array([0x40, 1, 2, 3, 4]));
    assert.equal(lz4_decompress(cmpPtr, 5, outPtr, 3), -1);
    // Valid overlapping RLE match (offset = 1, match_len = 20).
    writeBytes(memory, cmpPtr, new Uint8Array([0x1f, 0x5a, 0x01, 0x00, 0x01]));
    const rleLen = lz4_decompress(cmpPtr, 5, outPtr, 64);
    assert.equal(rleLen, 21);
    assert.deepEqual(new Uint8Array(memory.buffer, outPtr, rleLen), new Uint8Array(21).fill(0x5a));
    // dst_cap too small for lz4_compress_fast.
    writeBytes(memory, srcPtr, enc.encode("hello world"));
    assert.equal(lz4_compress_fast(srcPtr, 11, cmpPtr, 4), -1);
    tests += 6;
  }

  // Benchmarks (MB/s) on 64 KiB structured text.
  const benchChunk = enc.encode('{"event":"delta","seq":42,"text":"hello world streaming response payload"}\n');
  const benchData = new Uint8Array(65536);
  for (let off = 0; off + benchChunk.length <= benchData.length; off += benchChunk.length) {
    benchData.set(benchChunk, off);
  }
  writeBytes(memory, srcPtr, benchData);
  const iters = 100;
  let t0 = performance.now();
  let clen = 0;
  for (let r = 0; r < iters; r++) {
    clen = lz4_compress_fast(srcPtr, benchData.length, cmpPtr, 131072);
  }
  let dt = (performance.now() - t0) / 1000;
  assert.ok(clen > 0 && clen < benchData.length);
  const cmpMbps = (benchData.length * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let dlen = 0;
  for (let r = 0; r < iters; r++) {
    dlen = lz4_decompress(cmpPtr, clen, outPtr, 131072);
  }
  dt = (performance.now() - t0) / 1000;
  assert.equal(dlen, benchData.length);
  const decMbps = (benchData.length * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      lz4_compress_mbs: cmpMbps.toFixed(1),
      lz4_decompress_mbs: decMbps.toFixed(1),
      ratio: (benchData.length / clen).toFixed(2) + "x",
    },
  };
}

function refCrc32(bytes, poly, init = 0) {
  let crc = (init ^ 0xffffffff) >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? ((crc >>> 1) ^ poly) >>> 0 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function testJson(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, json_scan_safe, json_escape_len } = instance.exports;
  ensureMem(memory, 262144);

  const cases = [
    ["", 1],
    ["hello world", 1],
    ["a".repeat(15), 1],
    ["a".repeat(16), 1],
    ["a".repeat(17), 1],
    ["a".repeat(64) + "0123456789", 1],
    ['quote"here', 0],
    ["back\\slash", 0],
    ["\b", 0],
    ["\f", 0],
    ["\n", 0],
    ["\r", 0],
    ["\t", 0],
    ["\x00", 0],
    ["\x07", 0],
    ["\x1f", 0],
    [" ", 1],
    ["~", 1],
    ['a"b\\c\n\r\t\b\f\x00\x01\x1f', 0],
    ["a".repeat(15) + '"', 0],
    ["a".repeat(16) + "\\", 0],
    ["a".repeat(31) + "\x0b" + "b".repeat(100), 0],
    ["plain ".repeat(1300), 1],
    ["plain ".repeat(1300) + "\x19", 0],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [s, expSafe] of cases) {
      const b = enc.encode(s);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      assert.equal(json_scan_safe(ptr, b.length), expSafe, `json_scan_safe align=${align} len=${b.length}`);
      const expLen = refEscapeJson(s).length;
      assert.equal(json_escape_len(ptr, b.length), expLen, `json_escape_len align=${align} len=${b.length}`);
      tests += 2;
    }
  }

  // Every single byte value 0x00..0xFF checked individually.
  for (let byte = 0; byte < 256; byte++) {
    const ptr = 1024 + (byte & 15);
    new Uint8Array(memory.buffer, ptr, 1)[0] = byte;
    const isUnsafe = byte < 0x20 || byte === 0x22 || byte === 0x5c;
    assert.equal(json_scan_safe(ptr, 1), isUnsafe ? 0 : 1, `json_scan_safe byte=0x${byte.toString(16)}`);
    let expEscLen = 1;
    if (byte === 0x22 || byte === 0x5c || byte === 8 || byte === 9 || byte === 10 || byte === 12 || byte === 13) {
      expEscLen = 2;
    } else if (byte < 0x20) {
      expEscLen = 6;
    }
    assert.equal(json_escape_len(ptr, 1), expEscLen, `json_escape_len byte=0x${byte.toString(16)}`);
    tests += 2;
  }

  // Edge lengths <= 0.
  assert.equal(json_scan_safe(1024, 0), 1);
  assert.equal(json_escape_len(1024, 0), 0);
  tests += 2;

  // Benchmarks (MB/s) on 128 KiB clean payload.
  const benchLen = 131072;
  const benchSrc = enc.encode("safe_ascii_payload_text_".repeat(5461) + "01234567");
  writeBytes(memory, 1024, benchSrc);
  const iters = 400;
  let t0 = performance.now();
  let ok = 0;
  for (let r = 0; r < iters; r++) ok = json_scan_safe(1024, benchSrc.length);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(ok, 1);
  const scanMbps = (benchSrc.length * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let elen = 0;
  for (let r = 0; r < iters; r++) elen = json_escape_len(1024, benchSrc.length);
  dt = (performance.now() - t0) / 1000;
  assert.equal(elen, benchSrc.length);
  const lenMbps = (benchSrc.length * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      json_scan_safe_mbs: scanMbps.toFixed(1),
      json_escape_len_mbs: lenMbps.toFixed(1),
    },
  };
}

async function testCrc32(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, crc32_ieee, crc32c } = instance.exports;
  ensureMem(memory, 262144);

  const checkVec = enc.encode("123456789");
  for (let align = 0; align < 16; align++) {
    const ptr = 16384 + align;
    writeBytes(memory, ptr, checkVec);
    assert.equal(crc32_ieee(0, ptr, checkVec.length) >>> 0, 0xcbf43926, `crc32_ieee check vec align=${align}`);
    assert.equal(crc32c(0, ptr, checkVec.length) >>> 0, 0xe3069283, `crc32c check vec align=${align}`);
    tests += 2;
  }

  // Empty and boundary length sweep (0..128 bytes) against reference.
  for (let len = 0; len <= 128; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 41 + 19) & 0xff;
    const ptr = 16384 + (len & 15);
    writeBytes(memory, ptr, data);
    assert.equal(crc32_ieee(0, ptr, len) >>> 0, refCrc32(data, 0xedb88320, 0), `crc32_ieee len=${len}`);
    assert.equal(crc32c(0, ptr, len) >>> 0, refCrc32(data, 0x82f63b78, 0), `crc32c len=${len}`);
    tests += 2;
  }

  // Streaming equivalence check (split into 3 chunks across odd boundaries).
  {
    const full = new Uint8Array(503);
    for (let i = 0; i < full.length; i++) full[i] = (i * 73 + 5) & 0xff;
    const ptr = 16384;
    writeBytes(memory, ptr, full);
    const fullIeee = crc32_ieee(0, ptr, full.length) >>> 0;
    const fullC = crc32c(0, ptr, full.length) >>> 0;
    let sIeee = 0;
    let sC = 0;
    for (const [off, ln] of [
      [0, 17],
      [17, 199],
      [216, 287],
    ]) {
      sIeee = crc32_ieee(sIeee, ptr + off, ln) >>> 0;
      sC = crc32c(sC, ptr + off, ln) >>> 0;
    }
    assert.equal(sIeee, fullIeee, "crc32_ieee streaming mismatch");
    assert.equal(sC, fullC, "crc32c streaming mismatch");
    tests += 2;
  }

  // Benchmarks (MB/s) on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 29 + 3) & 0xff;
  writeBytes(memory, 16384, benchBuf);
  const expIeee = refCrc32(benchBuf, 0xedb88320, 0);
  const expC = refCrc32(benchBuf, 0x82f63b78, 0);
  const iters = 200;
  let t0 = performance.now();
  let gotIeee = 0;
  for (let r = 0; r < iters; r++) gotIeee = crc32_ieee(0, 16384, benchLen) >>> 0;
  let dt = (performance.now() - t0) / 1000;
  assert.equal(gotIeee, expIeee);
  const ieeeMbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let gotC = 0;
  for (let r = 0; r < iters; r++) gotC = crc32c(0, 16384, benchLen) >>> 0;
  dt = (performance.now() - t0) / 1000;
  assert.equal(gotC, expC);
  const cMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      crc32_ieee_mbs: ieeeMbps.toFixed(1),
      crc32c_mbs: cMbps.toFixed(1),
    },
  };
}

async function testHex(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, hex_encode, hex_decode } = instance.exports;
  ensureMem(memory, 524288);

  // Round-trip lengths 0..130 across alignments, plus uppercase decode.
  for (let len = 0; len <= 130; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 89 + 0x5a) & 0xff;
    const align = len & 15;
    const src = 1024 + align;
    const hexPtr = 4096 + align;
    const outPtr = 8192 + align;
    writeBytes(memory, src, data);

    const encLen = hex_encode(src, len, hexPtr);
    assert.equal(encLen, len * 2, `hex_encode return len=${len}`);
    const expHex = Buffer.from(data).toString("hex");
    assert.equal(readStr(memory, hexPtr, encLen), expHex, `hex_encode content len=${len}`);

    const decLen = hex_decode(hexPtr, encLen, outPtr);
    assert.equal(decLen, len, `hex_decode len=${len}`);
    if (len > 0) {
      assert.deepEqual(new Uint8Array(memory.buffer, outPtr, decLen), data, `hex_decode content len=${len}`);
    }

    // Uppercase / mixed-case decode.
    if (len > 0) {
      const upper = enc.encode(expHex.toUpperCase());
      writeBytes(memory, hexPtr, upper);
      const uLen = hex_decode(hexPtr, upper.length, outPtr);
      assert.equal(uLen, len, `hex_decode uppercase len=${len}`);
      assert.deepEqual(new Uint8Array(memory.buffer, outPtr, uLen), data);
    }
    tests += 3;
  }

  // Invalid / odd-length inputs must return -1.
  const badHex = ["a", "0", "012", "zz", "0g", "g0", "01 2", "0".repeat(31) + "!", "0".repeat(32) + "x", "0".repeat(33)];
  for (const s of badHex) {
    const b = enc.encode(s);
    writeBytes(memory, 1024, b);
    assert.equal(hex_decode(1024, b.length, 4096), -1, `hex_decode should reject ${JSON.stringify(s)}`);
    tests++;
  }
  assert.equal(hex_decode(1024, -2, 4096), -1);
  assert.equal(hex_encode(1024, 0, 4096), 0);
  assert.equal(hex_decode(1024, 0, 4096), 0);
  tests += 3;

  // Benchmarks (MB/s) on 64 KiB raw -> 128 KiB hex.
  const benchLen = 65536;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 17 + 3) & 0xff;
  writeBytes(memory, 1024, benchBuf);
  const iters = 300;
  let t0 = performance.now();
  let elen = 0;
  for (let r = 0; r < iters; r++) elen = hex_encode(1024, benchLen, 70000);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(elen, benchLen * 2);
  const encMbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let dlen = 0;
  for (let r = 0; r < iters; r++) dlen = hex_decode(70000, elen, 210000);
  dt = (performance.now() - t0) / 1000;
  assert.equal(dlen, benchLen);
  const decMbps = (elen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      hex_encode_mbs: encMbps.toFixed(1),
      hex_decode_mbs: decMbps.toFixed(1),
    },
  };
}

async function testFnv(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, fnv1a32, fnv1a64 } = instance.exports;
  ensureMem(memory, 262144);

  const refFnv32 = (bytes, init = 0x811c9dc5) => {
    let h = init >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      h = Math.imul(h ^ bytes[i], 0x01000193) >>> 0;
    }
    return h;
  };
  const refFnv64 = (bytes, init = 0xcbf29ce484222325n) => {
    let h = BigInt.asUintN(64, init);
    const prime = 0x00000100000001b3n;
    for (let i = 0; i < bytes.length; i++) {
      h = BigInt.asUintN(64, (h ^ BigInt(bytes[i])) * prime);
    }
    return h;
  };

  // Canonical FNV-1a vectors.
  const foobar = enc.encode("foobar");
  const foobarVecs = [
    ["", 0x811c9dc5, 0xcbf29ce484222325n],
    ["a", 0xe40c292c, 0xaf63dc4c8601ec8cn],
    ["foobar", 0xbf9cf968, 0x85944171f73967e8n],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [str, exp32, exp64] of foobarVecs) {
      const b = enc.encode(str);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      assert.equal(fnv1a32(0x811c9dc5, ptr, b.length) >>> 0, exp32, `fnv1a32 vec=${str} align=${align}`);
      assert.equal(
        BigInt.asUintN(64, fnv1a64(BigInt.asIntN(64, 0xcbf29ce484222325n), ptr, b.length)),
        exp64,
        `fnv1a64 vec=${str} align=${align}`,
      );
      tests += 2;
    }
  }

  // Boundary sweep 0..128 bytes across alignments.
  for (let len = 0; len <= 128; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 67 + 13) & 0xff;
    const ptr = 1024 + (len & 15);
    writeBytes(memory, ptr, data);
    assert.equal(fnv1a32(0x811c9dc5, ptr, len) >>> 0, refFnv32(data), `fnv1a32 len=${len}`);
    assert.equal(
      BigInt.asUintN(64, fnv1a64(BigInt.asIntN(64, 0xcbf29ce484222325n), ptr, len)),
      refFnv64(data),
      `fnv1a64 len=${len}`,
    );
    tests += 2;
  }

  // Streaming chunk equivalence.
  {
    const full = new Uint8Array(503);
    for (let i = 0; i < full.length; i++) full[i] = (i * 43 + 9) & 0xff;
    const ptr = 1024;
    writeBytes(memory, ptr, full);
    const full32 = fnv1a32(0x811c9dc5, ptr, full.length) >>> 0;
    const full64 = BigInt.asUintN(64, fnv1a64(BigInt.asIntN(64, 0xcbf29ce484222325n), ptr, full.length));
    let s32 = 0x811c9dc5;
    let s64 = BigInt.asIntN(64, 0xcbf29ce484222325n);
    for (const [off, ln] of [
      [0, 17],
      [17, 199],
      [216, 287],
    ]) {
      s32 = fnv1a32(s32, ptr + off, ln) >>> 0;
      s64 = fnv1a64(s64, ptr + off, ln);
    }
    assert.equal(s32, full32, "fnv1a32 streaming mismatch");
    assert.equal(BigInt.asUintN(64, s64), full64, "fnv1a64 streaming mismatch");
    tests += 2;
  }

  // Benchmarks (MB/s) on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 37 + 1) & 0xff;
  writeBytes(memory, 1024, benchBuf);
  const exp32 = refFnv32(benchBuf);
  const exp64 = refFnv64(benchBuf);
  const iters = 200;
  let t0 = performance.now();
  let got32 = 0;
  for (let r = 0; r < iters; r++) got32 = fnv1a32(0x811c9dc5, 1024, benchLen) >>> 0;
  let dt = (performance.now() - t0) / 1000;
  assert.equal(got32, exp32);
  const fnv32Mbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let got64 = 0n;
  const init64 = BigInt.asIntN(64, 0xcbf29ce484222325n);
  for (let r = 0; r < iters; r++) got64 = fnv1a64(init64, 1024, benchLen);
  dt = (performance.now() - t0) / 1000;
  assert.equal(BigInt.asUintN(64, got64), exp64);
  const fnv64Mbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      fnv1a32_mbs: fnv32Mbps.toFixed(1),
      fnv1a64_mbs: fnv64Mbps.toFixed(1),
    },
  };
}

async function testLine(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, count_byte, find_nth_line } = instance.exports;
  ensureMem(memory, 262144);

  // count_byte across lengths 0..130 and alignments.
  for (let len = 0; len <= 130; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = i % 7 === 0 ? 10 : (i * 19 + 33) & 0xff;
    const align = len & 15;
    const ptr = 1024 + align;
    writeBytes(memory, ptr, data);
    let expNl = 0;
    for (let i = 0; i < len; i++) if (data[i] === 10) expNl++;
    assert.equal(count_byte(ptr, len, 10), expNl, `count_byte '\\n' len=${len}`);
    assert.equal(count_byte(ptr, len, 0x10a), expNl, `count_byte masked len=${len}`);
    tests += 2;
  }
  assert.equal(count_byte(1024, -5, 10), 0);
  tests += 1;

  // find_nth_line edge cases across alignments.
  const lineCases = [
    ["", [0, -1, -1]],
    ["hello", [0, -1]],
    ["\n", [0, -1, -1]],
    ["\n\n", [0, 1, -1]],
    ["a\nb\nc", [0, 2, 4, -1]],
    ["a\nb\n", [0, 2, -1]],
    ["x".repeat(31) + "\n" + "y".repeat(16) + "\n" + "z".repeat(40), [0, 32, 49, -1]],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [text, expected] of lineCases) {
      const b = enc.encode(text);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      assert.equal(find_nth_line(ptr, b.length, -1), -1);
      for (let n = 0; n < expected.length; n++) {
        assert.equal(
          find_nth_line(ptr, b.length, n),
          expected[n],
          `find_nth_line align=${align} textLen=${b.length} n=${n}`,
        );
      }
      tests += expected.length + 1;
    }
  }
  assert.equal(find_nth_line(1024, -1, 0), -1);
  tests += 1;

  // Benchmarks (MB/s) on 128 KiB buffer.
  const benchLen = 131072;
  const lineChunk = enc.encode("2027-01-02T05:00:00Z INFO daemon: processed frame 1234567890 ok\n");
  const benchBuf = new Uint8Array(benchLen);
  for (let off = 0; off + lineChunk.length <= benchLen; off += lineChunk.length) {
    benchBuf.set(lineChunk, off);
  }
  writeBytes(memory, 1024, benchBuf);
  const expCount = count_byte(1024, benchLen, 10);
  const iters = 400;
  let t0 = performance.now();
  let c = 0;
  for (let r = 0; r < iters; r++) c = count_byte(1024, benchLen, 10);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(c, expCount);
  const countMbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let off = 0;
  for (let r = 0; r < iters; r++) off = find_nth_line(1024, benchLen, expCount - 1);
  dt = (performance.now() - t0) / 1000;
  assert.ok(off > 100000 && off < benchLen);
  const nthMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      count_byte_mbs: countMbps.toFixed(1),
      find_nth_line_mbs: nthMbps.toFixed(1),
    },
  };
}

async function testGrep(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, memmem_exact, count_matches } = instance.exports;
  ensureMem(memory, 262144);

  const cases = [
    ["", "", 0, 0],
    ["hello", "", 0, 0],
    ["", "a", -1, 0],
    ["hello world", "h", 0, 1],
    ["hello world", "d", 10, 1],
    ["hello world", "l", 2, 3],
    ["hello world", "world", 6, 1],
    ["hello world", "World", -1, 0],
    ["hello world", "lo", 3, 1],
    ["hello world", "hello world!", -1, 0],
    ["aaaaaa", "aa", 0, 3], // non-overlapping
    ["abababa", "aba", 0, 2], // non-overlapping
    ["a".repeat(31) + "MATCH_1234567890_END" + "b".repeat(40), "MATCH_1234567890_END", 31, 1],
    ["xyz ".repeat(100) + "NEEDLE" + " xyz ".repeat(100) + "NEEDLE", "NEEDLE", 400, 2],
    ["a".repeat(16) + "ab" + "a".repeat(16) + "ab", "ab", 16, 2],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [hay, needle, expOff, expCnt] of cases) {
      const hb = enc.encode(hay);
      const nb = enc.encode(needle);
      const hp = 1024 + align;
      const np = 32768 + align;
      writeBytes(memory, hp, hb);
      writeBytes(memory, np, nb);
      assert.equal(memmem_exact(hp, hb.length, np, nb.length), expOff, `memmem_exact align=${align} needle=${needle}`);
      assert.equal(count_matches(hp, hb.length, np, nb.length), expCnt, `count_matches align=${align} needle=${needle}`);
      tests += 2;
    }
  }
  // Negative lengths.
  assert.equal(memmem_exact(1024, -1, 32768, 1), -1);
  assert.equal(count_matches(1024, -1, 32768, 1), 0);
  tests += 2;

  // Benchmarks (MB/s) on 128 KiB buffer.
  const benchLen = 131072;
  const hayChunk = enc.encode("abcdefghij0123456789klmnopqrstuv");
  const benchBuf = new Uint8Array(benchLen);
  for (let off = 0; off + hayChunk.length <= benchLen; off += hayChunk.length) {
    benchBuf.set(hayChunk, off);
  }
  const needle = enc.encode("TARGET_PATTERN_XYZ");
  benchBuf.set(needle, benchLen - needle.length - 17);
  writeBytes(memory, 1024, benchBuf);
  writeBytes(memory, 140000, needle);
  const iters = 400;
  let t0 = performance.now();
  let found = -1;
  for (let r = 0; r < iters; r++) found = memmem_exact(1024, benchLen, 140000, needle.length);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(found, benchLen - needle.length - 17);
  const memmemMbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let cnt = 0;
  for (let r = 0; r < iters; r++) cnt = count_matches(1024, benchLen, 140000, needle.length);
  dt = (performance.now() - t0) / 1000;
  assert.equal(cnt, 1);
  const countMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      memmem_exact_mbs: memmemMbps.toFixed(1),
      count_matches_mbs: countMbps.toFixed(1),
    },
  };
}

async function testHmac(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, hmac_sha256 } = instance.exports;
  ensureMem(memory, 262144);

  const hexOf = (ptr, len) => Buffer.from(new Uint8Array(memory.buffer, ptr, len)).toString("hex");
  const cases = [
    {
      name: "rfc4231-tc1",
      key: new Uint8Array(20).fill(0x0b),
      msg: enc.encode("Hi There"),
      exp: "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
    },
    {
      name: "rfc4231-tc2",
      key: enc.encode("Jefe"),
      msg: enc.encode("what do ya want for nothing?"),
      exp: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    },
    {
      name: "rfc4231-tc3",
      key: new Uint8Array(20).fill(0xaa),
      msg: new Uint8Array(50).fill(0xdd),
      exp: "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe",
    },
    {
      name: "rfc4231-tc6-longkey",
      key: new Uint8Array(131).fill(0xaa),
      msg: enc.encode("Test Using Larger Than Block-Size Key - Hash Key First"),
      exp: "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
    },
    {
      name: "key-64-exact",
      key: new Uint8Array(64).fill(0x5a),
      msg: enc.encode("exact block size key"),
      exp: crypto.createHmac("sha256", new Uint8Array(64).fill(0x5a)).update("exact block size key").digest("hex"),
    },
    {
      name: "empty-key-and-msg",
      key: new Uint8Array(0),
      msg: new Uint8Array(0),
      exp: crypto.createHmac("sha256", new Uint8Array(0)).update(new Uint8Array(0)).digest("hex"),
    },
  ];

  // Caller buffers strictly at offset >= 1024 (scratch occupies 0..1023).
  for (let align = 0; align < 16; align++) {
    for (const tc of cases) {
      const kPtr = 1024 + align;
      const mPtr = 2048 + align;
      const oPtr = 4096 + align;
      writeBytes(memory, kPtr, tc.key);
      writeBytes(memory, mPtr, tc.msg);
      const ret = hmac_sha256(kPtr, tc.key.length, mPtr, tc.msg.length, oPtr);
      assert.equal(ret, 32, `${tc.name} return code align=${align}`);
      assert.equal(hexOf(oPtr, 32), tc.exp, `${tc.name} digest align=${align}`);
      tests++;
    }
  }

  // Negative lengths return -1.
  assert.equal(hmac_sha256(1024, -1, 2048, 0, 4096), -1);
  assert.equal(hmac_sha256(1024, 0, 2048, -1, 4096), -1);
  tests += 2;

  // Verify caller buffer right at 1024 does not collide with scratch.
  {
    const key = new Uint8Array(16).fill(0x42);
    const msg = new Uint8Array(1024);
    for (let i = 0; i < msg.length; i++) msg[i] = (i * 31 + 7) & 0xff;
    const exp = crypto.createHmac("sha256", key).update(msg).digest("hex");
    writeBytes(memory, 1024, key);
    writeBytes(memory, 1040, msg);
    const ret = hmac_sha256(1024, key.length, 1040, msg.length, 2064);
    assert.equal(ret, 32);
    assert.equal(hexOf(2064, 32), exp);
    tests++;
  }

  // Benchmark (MB/s) on 64 KiB message.
  const benchLen = 65536;
  const benchKey = new Uint8Array(32).fill(0x3c);
  const benchMsg = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchMsg[i] = (i * 17 + 5) & 0xff;
  writeBytes(memory, 1024, benchKey);
  writeBytes(memory, 2048, benchMsg);
  const benchExp = crypto.createHmac("sha256", benchKey).update(benchMsg).digest("hex");
  const iters = 100;
  const t0 = performance.now();
  let lastRet = 0;
  for (let r = 0; r < iters; r++) lastRet = hmac_sha256(1024, benchKey.length, 2048, benchLen, 1024 + 64);
  const dt = (performance.now() - t0) / 1000;
  assert.equal(lastRet, 32);
  assert.equal(hexOf(1024 + 64, 32), benchExp);
  const mbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: { hmac_sha256_mbs: mbs.toFixed(1) },
  };
}

async function testXxh64(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, xxh64 } = instance.exports;
  ensureMem(memory, 262144);

  const P1 = 0x9e3779b185ebca87n;
  const P2 = 0xc2b2ae3d27d4eb4fn;
  const P3 = 0x165667b19e3779f9n;
  const P4 = 0x85ebca77c2b2ae63n;
  const P5 = 0x27d4eb2f165667c5n;
  const U64 = (x) => BigInt.asUintN(64, x);
  const rotl64 = (x, r) => U64((x << BigInt(r)) | (x >> BigInt(64 - r)));
  const round = (acc, input) => U64(rotl64(U64(acc + U64(input * P2)), 31) * P1);
  const mergeRound = (acc, val) => U64(U64((acc ^ round(0n, val)) * P1) + P4);
  const readU64LE = (buf, off) => {
    let v = 0n;
    for (let k = 7; k >= 0; k--) v = (v << 8n) | BigInt(buf[off + k]);
    return v;
  };
  const readU32LE = (buf, off) =>
    BigInt((buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0);
  const refXxh64 = (bytes, seed = 0n) => {
    const s = U64(seed);
    let h;
    let i = 0;
    if (bytes.length >= 32) {
      let v1 = U64(s + P1 + P2);
      let v2 = U64(s + P2);
      let v3 = s;
      let v4 = U64(s - P1);
      while (i <= bytes.length - 32) {
        v1 = round(v1, readU64LE(bytes, i));
        v2 = round(v2, readU64LE(bytes, i + 8));
        v3 = round(v3, readU64LE(bytes, i + 16));
        v4 = round(v4, readU64LE(bytes, i + 24));
        i += 32;
      }
      h = U64(rotl64(v1, 1) + rotl64(v2, 7) + rotl64(v3, 12) + rotl64(v4, 18));
      h = mergeRound(h, v1);
      h = mergeRound(h, v2);
      h = mergeRound(h, v3);
      h = mergeRound(h, v4);
    } else {
      h = U64(s + P5);
    }
    h = U64(h + BigInt(bytes.length));
    while (i + 8 <= bytes.length) {
      h = U64(U64(rotl64(U64(h ^ round(0n, readU64LE(bytes, i))), 27) * P1) + P4);
      i += 8;
    }
    if (i + 4 <= bytes.length) {
      h = U64(U64(rotl64(U64(h ^ U64(readU32LE(bytes, i) * P1)), 23) * P2) + P3);
      i += 4;
    }
    while (i < bytes.length) {
      h = U64(rotl64(U64(h ^ U64(BigInt(bytes[i]) * P5)), 11) * P1);
      i++;
    }
    h = U64(h ^ (h >> 33n));
    h = U64(h * P2);
    h = U64(h ^ (h >> 29n));
    h = U64(h * P3);
    return U64(h ^ (h >> 32n));
  };

  // Canonical XXH64 vectors.
  const vecs = [
    ["", 0n, 0xef46db3751d8e999n],
    ["abc", 0n, 0x44bc2cf5ad770999n],
    ["", 0x9e3779b185ebca87n, refXxh64(new Uint8Array(0), 0x9e3779b185ebca87n)],
    ["The quick brown fox jumps over the lazy dog", 0n, refXxh64(enc.encode("The quick brown fox jumps over the lazy dog"), 0n)],
  ];
  for (let align = 0; align < 16; align++) {
    for (const [str, seed, exp] of vecs) {
      const b = enc.encode(str);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      const got = U64(xxh64(BigInt.asIntN(64, seed), ptr, b.length));
      assert.equal(got, exp, `xxh64 vec="${str}" seed=${seed.toString(16)} align=${align}`);
      tests++;
    }
  }

  // Boundary sweep 0..130 bytes (covers <32B, exact 32B, >32B stripes, 8B, 4B, 1B tails).
  for (let len = 0; len <= 130; len++) {
    const data = new Uint8Array(len);
    for (let i = 0; i < len; i++) data[i] = (i * 73 + 19) & 0xff;
    const ptr = 1024 + (len & 15);
    writeBytes(memory, ptr, data);
    assert.equal(U64(xxh64(0n, ptr, len)), refXxh64(data, 0n), `xxh64 len=${len} seed=0`);
    assert.equal(
      U64(xxh64(BigInt.asIntN(64, 0x123456789abcdef0n), ptr, len)),
      refXxh64(data, 0x123456789abcdef0n),
      `xxh64 len=${len} seed=0x123456789abcdef0`,
    );
    tests += 2;
  }

  // Benchmark (MB/s) on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 29 + 11) & 0xff;
  writeBytes(memory, 1024, benchBuf);
  const expBench = refXxh64(benchBuf, 0n);
  const iters = 400;
  const t0 = performance.now();
  let gotBench = 0n;
  for (let r = 0; r < iters; r++) gotBench = xxh64(0n, 1024, benchLen);
  const dt = (performance.now() - t0) / 1000;
  assert.equal(U64(gotBench), expBench);
  const mbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: { xxh64_mbs: mbs.toFixed(1) },
  };
}

async function testUtf16(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, utf8_to_utf16_len, count_codepoints } = instance.exports;
  ensureMem(memory, 262144);

  const validCases = [
    "",
    "a",
    "hello world",
    "a".repeat(16),
    "a".repeat(17),
    "a".repeat(15) + "é" + "b".repeat(16),
    "café naïve",
    "€100 中文",
    "😀",
    "🚀🎉🔥",
    "a".repeat(16) + "😀" + "z".repeat(15) + "𝄞",
    "mix: é € 😀 𝄞 end",
  ];
  for (let align = 0; align < 16; align++) {
    for (const s of validCases) {
      const b = enc.encode(s);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      assert.equal(utf8_to_utf16_len(ptr, b.length), s.length, `utf8_to_utf16_len align=${align} str=${s}`);
      assert.equal(count_codepoints(ptr, b.length), [...s].length, `count_codepoints align=${align} str=${s}`);
      tests += 2;
    }
  }

  // Negative lengths.
  assert.equal(utf8_to_utf16_len(1024, -1), -1);
  assert.equal(count_codepoints(1024, -1), 0);
  tests += 2;

  // Invalid UTF-8 sequences must return -1 from utf8_to_utf16_len.
  const invalidCases = [
    [0x80], // stray continuation
    [0xbf], // stray continuation
    [0xc0, 0xaf], // overlong 2-byte
    [0xc1, 0xbf], // overlong 2-byte
    [0xc2], // truncated 2-byte
    [0xe0, 0x80, 0xaf], // overlong 3-byte
    [0xe0, 0x9f, 0xbf], // overlong 3-byte
    [0xe2, 0x82], // truncated 3-byte
    [0xed, 0xa0, 0x80], // UTF-16 high surrogate U+D800
    [0xed, 0xbf, 0xbf], // UTF-16 low surrogate U+DFFF
    [0xf0, 0x80, 0x80, 0xaf], // overlong 4-byte
    [0xf0, 0x9f, 0x98], // truncated 4-byte
    [0xf4, 0x90, 0x80, 0x80], // > U+10FFFF
    [0xf5, 0x80, 0x80, 0x80], // invalid lead
    [0xff], // invalid lead
    [...new Array(16).fill(0x61), 0xed, 0xa0, 0x80], // invalid after SIMD ASCII chunk
  ];
  for (let i = 0; i < invalidCases.length; i++) {
    const b = new Uint8Array(invalidCases[i]);
    const ptr = 1024 + (i & 15);
    writeBytes(memory, ptr, b);
    assert.equal(utf8_to_utf16_len(ptr, b.length), -1, `invalid utf8 case ${i}`);
    tests++;
  }

  // Benchmarks (MB/s) on 128 KiB buffer (pure ASCII + mixed UTF-8).
  const benchLen = 131072;
  const asciiBuf = new Uint8Array(benchLen).fill(0x61);
  writeBytes(memory, 1024, asciiBuf);
  const iters = 400;
  let t0 = performance.now();
  let gotLen = 0;
  for (let r = 0; r < iters; r++) gotLen = utf8_to_utf16_len(1024, benchLen);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(gotLen, benchLen);
  const u16Mbps = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let gotCp = 0;
  for (let r = 0; r < iters; r++) gotCp = count_codepoints(1024, benchLen);
  dt = (performance.now() - t0) / 1000;
  assert.equal(gotCp, benchLen);
  const cpMbps = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      utf8_to_utf16_len_mbs: u16Mbps.toFixed(1),
      count_codepoints_mbs: cpMbps.toFixed(1),
    },
  };
}

function refPoly1305(msg, key) {
  const P = (1n << 130n) - 5n;
  const rBytes = new Uint8Array(key.subarray(0, 16));
  rBytes[3] &= 15;
  rBytes[7] &= 15;
  rBytes[11] &= 15;
  rBytes[15] &= 15;
  rBytes[4] &= 252;
  rBytes[8] &= 252;
  rBytes[12] &= 252;
  let r = 0n;
  for (let i = 15; i >= 0; i--) r = (r << 8n) | BigInt(rBytes[i]);
  let s = 0n;
  for (let i = 31; i >= 16; i--) s = (s << 8n) | BigInt(key[i]);
  let a = 0n;
  for (let off = 0; off < msg.length; off += 16) {
    const end = Math.min(off + 16, msg.length);
    let n = 1n;
    for (let i = end - 1; i >= off; i--) n = (n << 8n) | BigInt(msg[i]);
    a = ((a + n) * r) % P;
  }
  a = (a + s) & ((1n << 128n) - 1n);
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    out[i] = Number((a >> BigInt(i * 8)) & 0xffn);
  }
  return out;
}

async function testPoly1305(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, poly1305_mac } = instance.exports;
  ensureMem(memory, 327680);

  // RFC 8439 section 2.5.2 exact test vector.
  const rfcKey = Buffer.from(
    "85d6be7857556d337f4452fe42d506a80103808afb0db2fd4abff6af4149f51b",
    "hex",
  );
  const rfcMsg = enc.encode("Cryptographic Forum Research Group");
  const rfcExp = "a8061dc1305136c6c22b8baf0c0127a9";

  for (let align = 0; align < 16; align++) {
    const mPtr = 1024 + align;
    const kPtr = 8192 + align;
    const oPtr = 16384 + align;
    writeBytes(memory, mPtr, rfcMsg);
    writeBytes(memory, kPtr, rfcKey);
    const ret = poly1305_mac(mPtr, rfcMsg.length, kPtr, oPtr);
    assert.equal(ret, 16, `poly1305_mac return value align=${align}`);
    const got = Buffer.from(new Uint8Array(memory.buffer, oPtr, 16)).toString("hex");
    assert.equal(got, rfcExp, `poly1305 RFC 8439 2.5.2 mismatch align=${align}`);
    tests++;
  }

  // Negative length returns -1.
  assert.equal(poly1305_mac(1024, -1, 8192, 16384), -1);
  tests++;

  // Boundary sweep 0..192 bytes against BigInt RFC reference.
  for (let len = 0; len <= 192; len++) {
    const msg = new Uint8Array(len);
    for (let i = 0; i < len; i++) msg[i] = (i * 37 + 13) & 0xff;
    const key = new Uint8Array(32);
    for (let i = 0; i < 32; i++) key[i] = (i * 53 + len + 7) & 0xff;
    const exp = Buffer.from(refPoly1305(msg, key)).toString("hex");
    const mPtr = 1024 + (len & 15);
    const kPtr = 8192 + (len & 7);
    const oPtr = 16384 + (len & 7);
    writeBytes(memory, mPtr, msg);
    writeBytes(memory, kPtr, key);
    assert.equal(poly1305_mac(mPtr, len, kPtr, oPtr), 16);
    const got = Buffer.from(new Uint8Array(memory.buffer, oPtr, 16)).toString("hex");
    assert.equal(got, exp, `poly1305 sweep len=${len}`);
    tests++;
  }

  // Throughput benchmark on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 19 + 5) & 0xff;
  writeBytes(memory, 1024, benchBuf);
  writeBytes(memory, 140000, rfcKey);
  const iters = 200;
  const t0 = performance.now();
  let lastRet = 0;
  for (let r = 0; r < iters; r++) {
    lastRet = poly1305_mac(1024, benchLen, 140000, 140100);
  }
  const dt = (performance.now() - t0) / 1000;
  assert.equal(lastRet, 16);
  const mbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: { poly1305_mac_mbs: mbs.toFixed(1) },
  };
}

function refCountTokensFast(bytes) {
  let count = 0;
  let prevWord = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b <= 0x20) {
      prevWord = 0;
      continue;
    }
    const lc = b | 0x20;
    const isWord =
      (lc >= 97 && lc <= 122) || (b >= 48 && b <= 57) || b === 95 || b > 0x7f;
    if (isWord) {
      if (!prevWord) count++;
      prevWord = 1;
    } else {
      count++;
      prevWord = 0;
    }
  }
  return count;
}

function refFindDelim4(bytes, c0, c1, c2, c3) {
  const b0 = c0 & 0xff;
  const b1 = c1 & 0xff;
  const b2 = c2 & 0xff;
  const b3 = c3 & 0xff;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === b0 || b === b1 || b === b2 || b === b3) return i;
  }
  return -1;
}

async function testToken(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, count_tokens_fast, find_delim4 } = instance.exports;
  ensureMem(memory, 262144);

  const samples = [
    "",
    "   \t\r\n  ",
    "hello",
    "hello world",
    "foo(a, b);",
    "a+b=c-d*e/f",
    "const x_1 = [1, 2, 3];\n",
    "a".repeat(15) + " " + "b".repeat(16) + "!" + "c".repeat(17),
    "word16characters" + "continued_same_word",
    "café naïve 🚀 end",
    "a".repeat(31) + "," + "z".repeat(64) + ";",
  ];
  for (let align = 0; align < 16; align++) {
    for (const s of samples) {
      const b = enc.encode(s);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      assert.equal(count_tokens_fast(ptr, b.length), refCountTokensFast(b), `count_tokens_fast align=${align} s=${JSON.stringify(s)}`);
      tests++;
    }
  }

  // Negative/zero length.
  assert.equal(count_tokens_fast(1024, -1), 0);
  assert.equal(count_tokens_fast(1024, 0), 0);
  assert.equal(find_delim4(1024, -1, 10, 13, 34, 92), -1);
  assert.equal(find_delim4(1024, 0, 10, 13, 34, 92), -1);
  tests += 4;

  // find_delim4 sweep across alignments and delimiter positions.
  const delimCases = [
    { s: "no delimiters here at all", d: [10, 13, 34, 92] },
    { s: "first\nsecond", d: [10, 13, 34, 92] },
    { s: "a".repeat(15) + "\r" + "b".repeat(16), d: [10, 13, 34, 92] },
    { s: "a".repeat(16) + '"' + "b".repeat(16), d: [10, 13, 34, 92] },
    { s: "a".repeat(33) + "\\" + "z".repeat(10), d: [10, 13, 34, 92] },
    { s: "x".repeat(50) + ":", d: [44, 59, 58, 61] },
    { s: "x".repeat(50) + ";", d: [44, 59, 58, 61] },
    { s: "x".repeat(50) + ",", d: [44, 59, 58, 61] },
    { s: "x".repeat(50) + "=", d: [44, 59, 58, 61] },
  ];
  for (let align = 0; align < 16; align++) {
    for (const tc of delimCases) {
      const b = enc.encode(tc.s);
      const ptr = 1024 + align;
      writeBytes(memory, ptr, b);
      const got = find_delim4(ptr, b.length, tc.d[0], tc.d[1], tc.d[2], tc.d[3]);
      const exp = refFindDelim4(b, tc.d[0], tc.d[1], tc.d[2], tc.d[3]);
      assert.equal(got, exp, `find_delim4 align=${align}`);
      tests++;
    }
  }

  // Benchmarks on 128 KiB buffer.
  const benchLen = 131072;
  const benchStr = "fn compute(alpha, beta) { return alpha + beta * 2; }\n";
  const benchBuf = new Uint8Array(benchLen);
  const chunk = enc.encode(benchStr);
  for (let off = 0; off + chunk.length <= benchLen; off += chunk.length) {
    benchBuf.set(chunk, off);
  }
  writeBytes(memory, 1024, benchBuf);
  const iters = 400;
  let t0 = performance.now();
  let tokSum = 0;
  for (let r = 0; r < iters; r++) tokSum += count_tokens_fast(1024, benchLen);
  let dt = (performance.now() - t0) / 1000;
  assert.ok(tokSum > 0);
  const tokMbs = (benchLen * iters) / (1024 * 1024) / dt;

  // Put delimiter at the very end for full-buffer scan throughput.
  const scanBuf = new Uint8Array(benchLen).fill(0x61);
  scanBuf[benchLen - 1] = 0x0a;
  writeBytes(memory, 1024, scanBuf);
  t0 = performance.now();
  let pos = -1;
  for (let r = 0; r < iters; r++) pos = find_delim4(1024, benchLen, 10, 13, 34, 92);
  dt = (performance.now() - t0) / 1000;
  assert.equal(pos, benchLen - 1);
  const delimMbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      count_tokens_fast_mbs: tokMbs.toFixed(1),
      find_delim4_mbs: delimMbs.toFixed(1),
    },
  };
}

async function testRle(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, rle_encode, rle_decode } = instance.exports;
  ensureMem(memory, 262144);

  const roundTrip = (data, align = 0, label = "") => {
    const src = 1024 + align;
    const encPtr = 65536 + align;
    const decPtr = 163840 + align;
    writeBytes(memory, src, data);
    const encCap = data.length + Math.ceil(data.length / 128) + 16;
    const encLen = rle_encode(src, data.length, encPtr, encCap);
    assert.ok(encLen >= 0, `rle_encode failed ${label} align=${align} len=${data.length}`);
    const decLen = rle_decode(encPtr, encLen, decPtr, data.length);
    assert.equal(decLen, data.length, `rle_decode len mismatch ${label} align=${align}`);
    if (data.length > 0) {
      assert.deepEqual(new Uint8Array(memory.buffer, decPtr, data.length), data, `rle roundtrip mismatch ${label} align=${align}`);
    }
    return encLen;
  };

  // Empty, repetitive, mixed, random, and run-boundary inputs.
  const cases = [
    ["empty", new Uint8Array(0)],
    ["1byte", new Uint8Array([0x41])],
    ["2same", new Uint8Array([0x41, 0x41])],
    ["3same", new Uint8Array([0x41, 0x41, 0x41])],
    ["16same", new Uint8Array(16).fill(0x5a)],
    ["128same", new Uint8Array(128).fill(0x7e)],
    ["130same", new Uint8Array(130).fill(0x33)],
    ["131same", new Uint8Array(131).fill(0x33)],
    ["500same", new Uint8Array(500).fill(0xaa)],
    ["128lit", Uint8Array.from({ length: 128 }, (_, i) => i)],
    ["129lit", Uint8Array.from({ length: 129 }, (_, i) => i)],
    ["300lit", Uint8Array.from({ length: 300 }, (_, i) => (i * 7 + 3) & 0xff)],
    [
      "mixed_runs",
      new Uint8Array([
        ...new Array(40).fill(0x00),
        1, 2, 3, 4, 5,
        ...new Array(17).fill(0xff),
        9, 8,
        ...new Array(133).fill(0x42),
        10, 11, 12,
      ]),
    ],
    [
      "pseudo_random_4k",
      (() => {
        const b = new Uint8Array(4096);
        let x = 0x12345678;
        for (let i = 0; i < b.length; i++) {
          x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
          b[i] = (x >>> 24) & 0xff;
        }
        return b;
      })(),
    ],
  ];

  for (let align = 0; align < 16; align++) {
    for (const [label, data] of cases) {
      const encLen = roundTrip(data, align, label);
      if (label === "500same") assert.ok(encLen <= 10, `expected high compression on 500same, got ${encLen}`);
      tests++;
    }
  }

  // Error and boundary checks.
  assert.equal(rle_encode(1024, -1, 65536, 100), -1);
  assert.equal(rle_encode(1024, 10, 65536, -1), -1);
  assert.equal(rle_decode(1024, -1, 65536, 100), -1);
  assert.equal(rle_decode(1024, 10, 65536, -1), -1);
  assert.equal(rle_encode(1024, 0, 65536, 0), 0);
  assert.equal(rle_decode(1024, 0, 65536, 0), 0);
  // Output cap too small on encode and decode.
  writeBytes(memory, 1024, new Uint8Array(16).fill(0x41));
  assert.equal(rle_encode(1024, 16, 65536, 1), -1);
  assert.equal(rle_encode(1024, 16, 65536, 2), 2);
  writeBytes(memory, 65536, new Uint8Array([0x80 | 13, 0x41]));
  assert.equal(rle_decode(65536, 2, 163840, 15), -1);
  assert.equal(rle_decode(65536, 2, 163840, 16), 16);
  // Truncated run header and truncated literal header.
  writeBytes(memory, 65536, new Uint8Array([0x85]));
  assert.equal(rle_decode(65536, 1, 163840, 64), -1);
  writeBytes(memory, 65536, new Uint8Array([0x05, 1, 2, 3]));
  assert.equal(rle_decode(65536, 4, 163840, 64), -1);
  tests += 12;

  // Benchmark on 64 KiB repetitive/mixed payload.
  const benchLen = 65536;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) {
    benchBuf[i] = (i & 63) < 48 ? 0x41 + ((i >> 6) & 15) : (i * 13) & 0xff;
  }
  writeBytes(memory, 1024, benchBuf);
  const iters = 300;
  let t0 = performance.now();
  let encLen = 0;
  for (let r = 0; r < iters; r++) encLen = rle_encode(1024, benchLen, 70000, 75000);
  let dt = (performance.now() - t0) / 1000;
  assert.ok(encLen > 0 && encLen < benchLen);
  const encMbs = (benchLen * iters) / (1024 * 1024) / dt;

  t0 = performance.now();
  let decLen = 0;
  for (let r = 0; r < iters; r++) decLen = rle_decode(70000, encLen, 140000, 70000);
  dt = (performance.now() - t0) / 1000;
  assert.equal(decLen, benchLen);
  const decMbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      rle_encode_mbs: encMbs.toFixed(1),
      rle_decode_mbs: decMbs.toFixed(1),
      ratio: `${(benchLen / encLen).toFixed(2)}x`,
    },
  };
}

function refAdler32(init, data) {
  let s1 = init & 0xffff;
  let s2 = (init >>> 16) & 0xffff;
  for (let i = 0; i < data.length; i++) {
    s1 = (s1 + data[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

async function testAdler32(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, adler32 } = instance.exports;
  ensureMem(memory, 262144);

  // RFC 1950 known vector: "Wikipedia" with init=1 -> 0x11e60398.
  const wiki = enc.encode("Wikipedia");
  for (let align = 0; align < 16; align++) {
    const ptr = 1024 + align;
    writeBytes(memory, ptr, wiki);
    assert.equal(adler32(1, ptr, wiki.length) >>> 0, 0x11e60398, `adler32 Wikipedia align=${align}`);
    assert.equal(adler32(1, ptr, 0) >>> 0, 1, `adler32 empty init=1 align=${align}`);
    assert.equal(adler32(0x12345678, ptr, 0) >>> 0, 0x12345678, `adler32 empty custom init align=${align}`);
    assert.equal(adler32(0x11e60398, ptr, -5) >>> 0, 0x11e60398, `adler32 neg len align=${align}`);
    tests += 4;
  }

  // Offset 0 preservation check (internal scratch slot at 0..15 must restore caller bytes).
  {
    const buf = new Uint8Array(32);
    for (let i = 0; i < buf.length; i++) buf[i] = (i * 19 + 0x55) & 0xff;
    writeBytes(memory, 0, buf);
    const got = adler32(1, 0, buf.length) >>> 0;
    assert.equal(got, refAdler32(1, buf));
    assert.deepEqual(new Uint8Array(memory.buffer, 0, buf.length), buf, "adler32 must preserve bytes at offset 0");
    tests += 2;
  }

  // Length & multi-chunk boundary sweep (including around 5552-byte NMAX).
  const lens = [0, 1, 7, 15, 16, 17, 31, 32, 63, 64, 255, 1024, 5551, 5552, 5553, 5568, 11104, 16384];
  for (let align = 0; align < 8; align++) {
    for (const len of lens) {
      const data = new Uint8Array(len);
      for (let i = 0; i < len; i++) data[i] = (i * 37 + align * 13 + 3) & 0xff;
      const ptr = 1024 + align;
      writeBytes(memory, ptr, data);
      assert.equal(adler32(1, ptr, len) >>> 0, refAdler32(1, data), `adler32 len=${len} align=${align}`);
      tests++;
    }
  }

  // Streaming check (split into two chunks).
  {
    const data = new Uint8Array(7000);
    for (let i = 0; i < data.length; i++) data[i] = 0xff;
    writeBytes(memory, 1024, data);
    const whole = adler32(1, 1024, data.length) >>> 0;
    const part1 = adler32(1, 1024, 3333) >>> 0;
    const part2 = adler32(part1, 1024 + 3333, data.length - 3333) >>> 0;
    assert.equal(part2, whole);
    assert.equal(whole, refAdler32(1, data));
    tests += 2;
  }

  // Benchmark on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 29 + 7) & 0xff;
  writeBytes(memory, 1024, benchBuf);
  const iters = 300;
  const t0 = performance.now();
  let sum = 0;
  for (let r = 0; r < iters; r++) sum = adler32(1, 1024, benchLen) >>> 0;
  const dt = (performance.now() - t0) / 1000;
  assert.equal(sum, refAdler32(1, benchBuf));
  const adlerMbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      adler32_mbs: adlerMbs.toFixed(1),
    },
  };
}

function refSipHash24(key, msg) {
  const M = 0xffffffffffffffffn;
  const rotl = (x, b) => ((x << b) | (x >> (64n - b))) & M;
  const readLe64 = (buf, off) => {
    let v = 0n;
    for (let i = 0; i < 8; i++) v |= BigInt(buf[off + i]) << BigInt(i * 8);
    return v;
  };
  const k0 = readLe64(key, 0);
  const k1 = readLe64(key, 8);
  let v0 = k0 ^ 0x736f6d6570736575n;
  let v1 = k1 ^ 0x646f72616e646f6dn;
  let v2 = k0 ^ 0x6c7967656e657261n;
  let v3 = k1 ^ 0x7465646279746573n;
  const sipRound = () => {
    v0 = (v0 + v1) & M;
    v1 = rotl(v1, 13n);
    v1 ^= v0;
    v0 = rotl(v0, 32n);
    v2 = (v2 + v3) & M;
    v3 = rotl(v3, 16n);
    v3 ^= v2;
    v0 = (v0 + v3) & M;
    v3 = rotl(v3, 21n);
    v3 ^= v0;
    v2 = (v2 + v1) & M;
    v1 = rotl(v1, 17n);
    v1 ^= v2;
    v2 = rotl(v2, 32n);
  };
  const blocks = msg.length >> 3;
  for (let i = 0; i < blocks; i++) {
    const m = readLe64(msg, i * 8);
    v3 ^= m;
    sipRound();
    sipRound();
    v0 ^= m;
  }
  let b = BigInt(msg.length & 0xff) << 56n;
  const off = blocks * 8;
  const left = msg.length & 7;
  for (let i = 0; i < left; i++) {
    b |= BigInt(msg[off + i]) << BigInt(i * 8);
  }
  v3 ^= b;
  sipRound();
  sipRound();
  v0 ^= b;
  v2 ^= 0xffn;
  for (let i = 0; i < 4; i++) sipRound();
  return (v0 ^ v1 ^ v2 ^ v3) & M;
}

async function testSiphash(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, siphash24 } = instance.exports;
  ensureMem(memory, 262144);

  // Official SipHash-2-4 test vectors (key = 0x00..0x0f, msg = 0..len-1, len = 0..63).
  const officialVectors = [
    0x726fdb47dd0e0e31n, 0x74f839c593dc67fdn, 0x0d6c8009d9a94f5an, 0x85676696d7fb7e2dn,
    0xcf2794e0277187b7n, 0x18765564cd99a68dn, 0xcbc9466e58fee3cen, 0xab0200f58b01d137n,
    0x93f5f5799a932462n, 0x9e0082df0ba9e4b0n, 0x7a5dbbc594ddb9f3n, 0xf4b32f46226bada7n,
    0x751e8fbc860ee5fbn, 0x14ea5627c0843d90n, 0xf723ca908e7af2een, 0xa129ca6149be45e5n,
    0x3f2acc7f57c29bdbn, 0x699ae9f52cbe4794n, 0x4bc1b3f0968dd39cn, 0xbb6dc91da77961bdn,
    0xbed65cf21aa2ee98n, 0xd0f2cbb02e3b67c7n, 0x93536795e3a33e88n, 0xa80c038ccd5ccec8n,
    0xb8ad50c6f649af94n, 0xbce192de8a85b8ean, 0x17d835b85bbb15f3n, 0x2f2e6163076bcfadn,
    0xde4daaaca71dc9a5n, 0xa6a2506687956571n, 0xad87a3535c49ef28n, 0x32d892fad841c342n,
    0x7127512f72f27ccen, 0xa7f32346f95978e3n, 0x12e0b01abb051238n, 0x15e034d40fa197aen,
    0x314dffbe0815a3b4n, 0x027990f029623981n, 0xcadcd4e59ef40c4dn, 0x9abfd8766a33735cn,
    0x0e3ea96b5304a7d0n, 0xad0c42d6fc585992n, 0x187306c89bc215a9n, 0xd4a60abcf3792b95n,
    0xf935451de4f21df2n, 0xa9538f0419755787n, 0xdb9acddff56ca510n, 0xd06c98cd5c0975ebn,
    0xe612a3cb9ecba951n, 0xc766e62cfcadaf96n, 0xee64435a9752fe72n, 0xa192d576b245165an,
    0x0a8787bf8ecb74b2n, 0x81b3e73d20b49b6fn, 0x7fa8220ba3b2ecean, 0x245731c13ca42499n,
    0xb78dbfaf3a8d83bdn, 0xea1ad565322a1a0bn, 0x60e61c23a3795013n, 0x6606d7e446282b93n,
    0x6ca4ecb15c5f91e1n, 0x9f626da15c9625f3n, 0xe51b38608ef25f57n, 0x958a324ceb064572n,
  ];
  const key = Uint8Array.from({ length: 16 }, (_, i) => i);
  const msgFull = Uint8Array.from({ length: 64 }, (_, i) => i);
  for (let len = 0; len < 64; len++) {
    const msg = msgFull.subarray(0, len);
    const exp = officialVectors[len];
    assert.equal(refSipHash24(key, msg), exp, `refSipHash24 sanity len=${len}`);
    for (let align = 0; align < 8; align++) {
      const kPtr = 1024 + align;
      const mPtr = 2048 + align;
      writeBytes(memory, kPtr, key);
      writeBytes(memory, mPtr, msg);
      const got = BigInt.asUintN(64, siphash24(kPtr, mPtr, len));
      assert.equal(got, exp, `siphash24 mismatch len=${len} align=${align}`);
      tests++;
    }
  }

  // Negative length treated as 0.
  {
    writeBytes(memory, 1024, key);
    const got = BigInt.asUintN(64, siphash24(1024, 2048, -3));
    assert.equal(got, 0x726fdb47dd0e0e31n);
    tests++;
  }

  // Benchmark on 64 KiB message.
  const benchLen = 65536;
  const benchBuf = new Uint8Array(benchLen);
  for (let i = 0; i < benchLen; i++) benchBuf[i] = (i * 43 + 11) & 0xff;
  writeBytes(memory, 1024, key);
  writeBytes(memory, 4096, benchBuf);
  const expBench = refSipHash24(key, benchBuf);
  const iters = 200;
  const t0 = performance.now();
  let gotBench = 0n;
  for (let r = 0; r < iters; r++) gotBench = BigInt.asUintN(64, siphash24(1024, 4096, benchLen));
  const dt = (performance.now() - t0) / 1000;
  assert.equal(gotBench, expBench);
  const sipMbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      siphash24_mbs: sipMbs.toFixed(1),
    },
  };
}

async function testBinary(wasmBytes) {
  let tests = 0;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { memory, is_binary, find_line_end } = instance.exports;
  ensureMem(memory, 262144);

  // is_binary across alignments 0..15 and NUL positions spanning SIMD/tail boundaries.
  const testLens = [0, 1, 15, 16, 17, 63, 64, 65, 129, 4096];
  for (let align = 0; align < 16; align++) {
    const ptr = 1024 + align;
    for (const len of testLens) {
      const buf = new Uint8Array(len).fill(0x61);
      writeBytes(memory, ptr, buf);
      assert.equal(is_binary(ptr, len), 0, `is_binary text len=${len} align=${align}`);
      if (len > 0) {
        for (const pos of new Set([0, Math.min(15, len - 1), Math.min(16, len - 1), len - 1])) {
          buf[pos] = 0;
          writeBytes(memory, ptr, buf);
          assert.equal(is_binary(ptr, len), 1, `is_binary nul pos=${pos} len=${len} align=${align}`);
          buf[pos] = 0x61;
        }
      }
      tests++;
    }
    assert.equal(is_binary(ptr, -1), 0);
    tests++;
  }

  // find_line_end across alignments 0..15 for '\n', '\r', '\r\n', and no-match.
  for (let align = 0; align < 16; align++) {
    const ptr = 1024 + align;
    assert.equal(find_line_end(ptr, 0), 0);
    assert.equal(find_line_end(ptr, -4), 0);
    for (const len of [1, 15, 16, 17, 32, 65]) {
      const buf = new Uint8Array(len).fill(0x41);
      writeBytes(memory, ptr, buf);
      assert.equal(find_line_end(ptr, len), len, `find_line_end none len=${len} align=${align}`);

      for (const pos of new Set([0, Math.min(15, len - 1), Math.min(16, len - 1), len - 1])) {
        buf[pos] = 10; // '\n'
        writeBytes(memory, ptr, buf);
        assert.equal(find_line_end(ptr, len), pos, `find_line_end LF pos=${pos} len=${len} align=${align}`);

        buf[pos] = 13; // '\r'
        writeBytes(memory, ptr, buf);
        assert.equal(find_line_end(ptr, len), pos, `find_line_end CR pos=${pos} len=${len} align=${align}`);
        buf[pos] = 0x41;
      }
      tests++;
    }
  }

  // Benchmarks on 128 KiB buffer.
  const benchLen = 131072;
  const benchBuf = new Uint8Array(benchLen).fill(0x61);
  writeBytes(memory, 1024, benchBuf);
  const iters = 400;
  let t0 = performance.now();
  let binRes = 0;
  for (let r = 0; r < iters; r++) binRes |= is_binary(1024, benchLen);
  let dt = (performance.now() - t0) / 1000;
  assert.equal(binRes, 0);
  const isBinMbs = (benchLen * iters) / (1024 * 1024) / dt;

  benchBuf[benchLen - 1] = 10;
  writeBytes(memory, 1024, benchBuf);
  t0 = performance.now();
  let eolRes = 0;
  for (let r = 0; r < iters; r++) eolRes = find_line_end(1024, benchLen);
  dt = (performance.now() - t0) / 1000;
  assert.equal(eolRes, benchLen - 1);
  const eolMbs = (benchLen * iters) / (1024 * 1024) / dt;

  return {
    tests,
    bench: {
      is_binary_mbs: isBinMbs.toFixed(1),
      find_line_end_mbs: eolMbs.toFixed(1),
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
  const sha = await testSha256(byName.get("dm_sha256_simd"));
  const b64 = await testB64(byName.get("dm_b64_simd"));
  const ansi = await testAnsi(byName.get("dm_ansi_simd"));
  const md = await testMd(byName.get("dm_md_simd"));
  const url = await testUrl(byName.get("dm_url_simd"));
  const diff = await testDiff(byName.get("dm_diff_simd"));
  const chacha = await testChacha20(byName.get("dm_chacha20_simd"));
  const varint = await testVarint(byName.get("dm_varint_simd"));
  const lz4 = await testLz4(byName.get("dm_lz4_simd"));
  const json = await testJson(byName.get("dm_json_simd"));
  const crc = await testCrc32(byName.get("dm_crc32_simd"));
  const hex = await testHex(byName.get("dm_hex_simd"));
  const fnv = await testFnv(byName.get("dm_fnv_simd"));
  const line = await testLine(byName.get("dm_line_simd"));
  const grep = await testGrep(byName.get("dm_grep_simd"));
  const hmac = await testHmac(byName.get("dm_hmac_simd"));
  const xxh = await testXxh64(byName.get("dm_xxh64_simd"));
  const utf16 = await testUtf16(byName.get("dm_utf16_simd"));
  const poly = await testPoly1305(byName.get("dm_poly1305_simd"));
  const tok = await testToken(byName.get("dm_token_simd"));
  const rle = await testRle(byName.get("dm_rle_simd"));
  const adler = await testAdler32(byName.get("dm_adler32_simd"));
  const sip = await testSiphash(byName.get("dm_siphash_simd"));
  const bin = await testBinary(byName.get("dm_binary_simd"));

  const totalTests =
    sse.tests +
    fuzzy.tests +
    ws.tests +
    sha.tests +
    b64.tests +
    ansi.tests +
    md.tests +
    url.tests +
    diff.tests +
    chacha.tests +
    varint.tests +
    lz4.tests +
    json.tests +
    crc.tests +
    hex.tests +
    fnv.tests +
    line.tests +
    grep.tests +
    hmac.tests +
    xxh.tests +
    utf16.tests +
    poly.tests +
    tok.tests +
    rle.tests +
    adler.tests +
    sip.tests +
    bin.tests;
  process.stdout.write("\n--- Test & Benchmark Summary ---\n");
  process.stdout.write(
    `dm_sse_simd.wasm      ${String(byName.get("dm_sse_simd").length).padStart(5)} B | tests: ${String(sse.tests).padStart(3)} | scan_sse_events: ${sse.bench.scan_sse_events_mbs} MB/s | escape_json_str: ${sse.bench.escape_json_str_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_fuzzy_simd.wasm    ${String(byName.get("dm_fuzzy_simd").length).padStart(5)} B | tests: ${String(fuzzy.tests).padStart(3)} | ci_index_of: ${fuzzy.bench.ci_index_of_mbs} MB/s | fuzzy_score: ${fuzzy.bench.fuzzy_score_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_ws_simd.wasm       ${String(byName.get("dm_ws_simd").length).padStart(5)} B | tests: ${String(ws.tests).padStart(3)} | ws_unmask: ${ws.bench.ws_unmask_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_sha256_simd.wasm   ${String(byName.get("dm_sha256_simd").length).padStart(5)} B | tests: ${String(sha.tests).padStart(3)} | sha256: ${sha.bench.sha256_mbs} MB/s | hex_encode: ${sha.bench.hex_encode_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_b64_simd.wasm      ${String(byName.get("dm_b64_simd").length).padStart(5)} B | tests: ${String(b64.tests).padStart(3)} | b64_encode: ${b64.bench.b64_encode_mbs} MB/s | b64_decode: ${b64.bench.b64_decode_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_ansi_simd.wasm     ${String(byName.get("dm_ansi_simd").length).padStart(5)} B | tests: ${String(ansi.tests).padStart(3)} | ansi_strip: ${ansi.bench.ansi_strip_mbs} MB/s | utf8_valid: ${ansi.bench.utf8_valid_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_md_simd.wasm       ${String(byName.get("dm_md_simd").length).padStart(5)} B | tests: ${String(md.tests).padStart(3)} | md_scan_blocks: ${md.bench.md_scan_blocks_mbs} MB/s | md_find_fence: ${md.bench.md_find_fence_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_url_simd.wasm      ${String(byName.get("dm_url_simd").length).padStart(5)} B | tests: ${String(url.tests).padStart(3)} | url_find_query: ${url.bench.url_find_query_mbs} MB/s | path_is_safe: ${url.bench.path_is_safe_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_diff_simd.wasm     ${String(byName.get("dm_diff_simd").length).padStart(5)} B | tests: ${String(diff.tests).padStart(3)} | common_prefix: ${diff.bench.common_prefix_mbs} MB/s | common_suffix: ${diff.bench.common_suffix_mbs} MB/s | hash_lines: ${diff.bench.hash_lines_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_chacha20_simd.wasm ${String(byName.get("dm_chacha20_simd").length).padStart(5)} B | tests: ${String(chacha.tests).padStart(3)} | chacha20_xor: ${chacha.bench.chacha20_xor_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_varint_simd.wasm   ${String(byName.get("dm_varint_simd").length).padStart(5)} B | tests: ${String(varint.tests).padStart(3)} | varint_decode: ${varint.bench.varint_decode_mops} M/s\n`,
  );
  process.stdout.write(
    `dm_lz4_simd.wasm      ${String(byName.get("dm_lz4_simd").length).padStart(5)} B | tests: ${String(lz4.tests).padStart(3)} | compress: ${lz4.bench.lz4_compress_mbs} MB/s (${lz4.bench.ratio}) | decompress: ${lz4.bench.lz4_decompress_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_json_simd.wasm     ${String(byName.get("dm_json_simd").length).padStart(5)} B | tests: ${String(json.tests).padStart(3)} | json_scan_safe: ${json.bench.json_scan_safe_mbs} MB/s | json_escape_len: ${json.bench.json_escape_len_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_crc32_simd.wasm    ${String(byName.get("dm_crc32_simd").length).padStart(5)} B | tests: ${String(crc.tests).padStart(3)} | crc32_ieee: ${crc.bench.crc32_ieee_mbs} MB/s | crc32c: ${crc.bench.crc32c_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_hex_simd.wasm      ${String(byName.get("dm_hex_simd").length).padStart(5)} B | tests: ${String(hex.tests).padStart(3)} | hex_encode: ${hex.bench.hex_encode_mbs} MB/s | hex_decode: ${hex.bench.hex_decode_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_fnv_simd.wasm      ${String(byName.get("dm_fnv_simd").length).padStart(5)} B | tests: ${String(fnv.tests).padStart(3)} | fnv1a32: ${fnv.bench.fnv1a32_mbs} MB/s | fnv1a64: ${fnv.bench.fnv1a64_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_line_simd.wasm     ${String(byName.get("dm_line_simd").length).padStart(5)} B | tests: ${String(line.tests).padStart(3)} | count_byte: ${line.bench.count_byte_mbs} MB/s | find_nth_line: ${line.bench.find_nth_line_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_grep_simd.wasm     ${String(byName.get("dm_grep_simd").length).padStart(5)} B | tests: ${String(grep.tests).padStart(3)} | memmem_exact: ${grep.bench.memmem_exact_mbs} MB/s | count_matches: ${grep.bench.count_matches_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_hmac_simd.wasm     ${String(byName.get("dm_hmac_simd").length).padStart(5)} B | tests: ${String(hmac.tests).padStart(3)} | hmac_sha256: ${hmac.bench.hmac_sha256_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_xxh64_simd.wasm    ${String(byName.get("dm_xxh64_simd").length).padStart(5)} B | tests: ${String(xxh.tests).padStart(3)} | xxh64: ${xxh.bench.xxh64_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_utf16_simd.wasm    ${String(byName.get("dm_utf16_simd").length).padStart(5)} B | tests: ${String(utf16.tests).padStart(3)} | utf8_to_utf16_len: ${utf16.bench.utf8_to_utf16_len_mbs} MB/s | count_codepoints: ${utf16.bench.count_codepoints_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_poly1305_simd.wasm ${String(byName.get("dm_poly1305_simd").length).padStart(5)} B | tests: ${String(poly.tests).padStart(3)} | poly1305_mac: ${poly.bench.poly1305_mac_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_token_simd.wasm    ${String(byName.get("dm_token_simd").length).padStart(5)} B | tests: ${String(tok.tests).padStart(3)} | count_tokens_fast: ${tok.bench.count_tokens_fast_mbs} MB/s | find_delim4: ${tok.bench.find_delim4_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_rle_simd.wasm      ${String(byName.get("dm_rle_simd").length).padStart(5)} B | tests: ${String(rle.tests).padStart(3)} | rle_encode: ${rle.bench.rle_encode_mbs} MB/s (${rle.bench.ratio}) | rle_decode: ${rle.bench.rle_decode_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_adler32_simd.wasm  ${String(byName.get("dm_adler32_simd").length).padStart(5)} B | tests: ${String(adler.tests).padStart(3)} | adler32: ${adler.bench.adler32_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_siphash_simd.wasm  ${String(byName.get("dm_siphash_simd").length).padStart(5)} B | tests: ${String(sip.tests).padStart(3)} | siphash24: ${sip.bench.siphash24_mbs} MB/s\n`,
  );
  process.stdout.write(
    `dm_binary_simd.wasm   ${String(byName.get("dm_binary_simd").length).padStart(5)} B | tests: ${String(bin.tests).padStart(3)} | is_binary: ${bin.bench.is_binary_mbs} MB/s | find_line_end: ${bin.bench.find_line_end_mbs} MB/s\n`,
  );
  process.stdout.write(`total passed: ${totalTests}\n`);
}

main().catch((err) => {
  process.stderr.write(`${err.stack || err.message}\n`);
  process.exit(1);
});
