/*
 * Darkmatter C11/WASM Hot-Path Bridge (web/ui/hot/csg_hot_bridge.js).
 *
 * Dual-mode browser + Node loader for dist/web/csg_hot.wasm.
 * Exposes globalThis.CSGHot (window.CSGHot in browsers) and ESM exports.
 * All public functions return null (never throw) when WASM is unavailable or
 * when input exceeds scratch buffer capacity so callers fall back cleanly.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

export const CSG_HOT_LANG = Object.freeze({
  text: 0,
  plain: 0,
  txt: 0,
  log: 0,
  plaintext: 0,
  js: 1,
  mjs: 1,
  cjs: 1,
  jsx: 1,
  javascript: 1,
  ts: 2,
  tsx: 2,
  typescript: 2,
  c: 3,
  h: 3,
  objc: 3,
  cpp: 4,
  cc: 4,
  cxx: 4,
  hpp: 4,
  "c++": 4,
  rs: 5,
  rust: 5,
  py: 6,
  python: 6,
  go: 7,
  json: 8,
  jsonc: 8,
  css: 9,
  scss: 9,
  less: 9,
  html: 10,
  htm: 10,
  xml: 10,
  svg: 10,
  markup: 10,
  diff: 11,
  patch: 11,
  sh: 12,
  bash: 12,
  zsh: 12,
  shell: 12,
  fish: 12,
  sql: 13,
  yaml: 14,
  yml: 14,
  toml: 14,
  ini: 14,
  conf: 14,
  md: 15,
  markdown: 15
});

const DIFF_TOK_CLASSES = [
  "",
  "token comment",
  "token keyword",
  "token string",
  "token number",
  "token function",
  "token type",
  "token property",
  "token operator",
  "token punctuation",
  "token tag",
  "token variable",
  "token inserted",
  "token deleted",
  "token punctuation"
];

const ANSI_BASIC_FG_CLASS = {
  30: "csg-ansi-muted",
  31: "csg-ansi-red",
  32: "csg-ansi-green",
  33: "csg-ansi-yellow",
  34: "csg-ansi-blue",
  35: "csg-ansi-magenta",
  36: "csg-ansi-cyan",
  37: "csg-ansi-white",
  90: "csg-ansi-muted",
  91: "csg-ansi-red",
  92: "csg-ansi-green",
  93: "csg-ansi-yellow",
  94: "csg-ansi-blue",
  95: "csg-ansi-magenta",
  96: "csg-ansi-cyan",
  97: "csg-ansi-white"
};

function createWasiStubs() {
  const noop = () => 0;
  return {
    wasi_snapshot_preview1: {
      args_get: noop,
      args_sizes_get: noop,
      environ_get: noop,
      environ_sizes_get: noop,
      clock_time_get: noop,
      fd_close: noop,
      fd_fdstat_get: noop,
      fd_fdstat_set_flags: noop,
      fd_prestat_get: () => 8,
      fd_prestat_dir_name: () => 8,
      fd_read: noop,
      fd_seek: noop,
      fd_write: (fd, iovsPtr, iovsLen, nwrittenPtr) => {
        void fd; void iovsPtr; void iovsLen; void nwrittenPtr;
        return 0;
      },
      proc_exit: () => {},
      random_get: () => 0
    }
  };
}

let wasmInstance = null;
let wasmExports = null;
let inPtr = 0;
let inCap = 0;
let outPtr = 0;
let outCap = 0;
let memBuf = null;
let memU8 = null;
let memU32 = null;
let memI32 = null;
let initPromise = null;
let initError = null;

function ensureViews() {
  if (!wasmExports || !wasmExports.memory) return false;
  const buf = wasmExports.memory.buffer;
  if (buf !== memBuf) {
    memBuf = buf;
    memU8 = new Uint8Array(buf);
    memU32 = new Uint32Array(buf);
    memI32 = new Int32Array(buf);
  }
  return true;
}

function attachInstance(instance) {
  if (!instance || !instance.exports) return false;
  const ex = instance.exports;
  if (typeof ex._initialize === "function") {
    try { ex._initialize(); } catch {}
  }
  if (typeof ex.csg_hot_in_ptr !== "function" || typeof ex.csg_hot_out_ptr !== "function") {
    return false;
  }
  wasmInstance = instance;
  wasmExports = ex;
  inPtr = ex.csg_hot_in_ptr() >>> 0;
  inCap = ex.csg_hot_in_cap() >>> 0;
  outPtr = ex.csg_hot_out_ptr() >>> 0;
  outCap = ex.csg_hot_out_cap() >>> 0;
  memBuf = null;
  initError = null;
  return ensureViews();
}

export function isReady() {
  return wasmExports !== null && ensureViews();
}

export function getVersion() {
  if (!isReady() || typeof wasmExports.csg_hot_version !== "function") return 0;
  return wasmExports.csg_hot_version() >>> 0;
}

export function getInfo() {
  return {
    ready: isReady(),
    version: getVersion(),
    inCap,
    outCap,
    error: initError ? String(initError.message || initError) : null
  };
}

export function initFromBytesSync(bytes) {
  try {
    const mod = new WebAssembly.Module(bytes);
    const inst = new WebAssembly.Instance(mod, createWasiStubs());
    return attachInstance(inst);
  } catch (err) {
    initError = err;
    return false;
  }
}

let initSource = null;

export async function initHotWasm(source = "/csg_hot.wasm") {
  if (isReady()) return true;
  if (initPromise && (!source || source === initSource)) return initPromise;
  initSource = source;
  const p = (async () => {
    try {
      const imports = createWasiStubs();
      let res;
      if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
        res = await WebAssembly.instantiate(source, imports);
      } else if (typeof fetch === "function") {
        const resp = await fetch(source);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        if (typeof WebAssembly.instantiateStreaming === "function") {
          try {
            res = await WebAssembly.instantiateStreaming(resp.clone(), imports);
          } catch {
            const buf = await resp.arrayBuffer();
            res = await WebAssembly.instantiate(buf, imports);
          }
        } else {
          const buf = await resp.arrayBuffer();
          res = await WebAssembly.instantiate(buf, imports);
        }
      } else {
        throw new Error("no fetch or wasm bytes");
      }
      return attachInstance(res.instance);
    } catch (err) {
      initError = err;
      return false;
    }
  })();
  if (!initPromise) initPromise = p;
  return p;
}

export function resolveLangId(lang) {
  if (typeof lang === "number") return lang >>> 0;
  const key = String(lang || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(CSG_HOT_LANG, key) ? CSG_HOT_LANG[key] : 0;
}

function encodeIntoInBuf(str, offset = 0) {
  const len = str.length;
  const avail = inCap - offset;
  if (avail <= 0) return -1;
  if (len <= 128 && len <= avail) {
    const base = inPtr + offset;
    for (let i = 0; i < len; i++) {
      const c = str.charCodeAt(i);
      if (c >= 0x80) {
        const res = textEncoder.encodeInto(str.slice(i), memU8.subarray(base + i, inPtr + inCap));
        if (res.read < len - i) return -1;
        return i + res.written;
      }
      memU8[base + i] = c;
    }
    return len;
  }
  if (len > avail) return -1;
  const res = textEncoder.encodeInto(str, memU8.subarray(inPtr + offset, inPtr + inCap));
  if (res.read < len) return -1;
  return res.written;
}

/* --- 1. Diff lines (Myers O(ND) + FNV-1a 64-bit hash prepass) --- */

export function diffLinesRaw(oldArr, newArr, opts) {
  if (!isReady()) return null;
  try {
    const oldLen = oldArr.length;
    const newLen = newArr.length;
    const ignoreWs = !!(opts && opts.ignoreWhitespace);
    const hdrBytes = 12 + (oldLen + newLen) * 4;
    if (hdrBytes >= inCap) return null;

    memU32[inPtr >> 2] = oldLen;
    memU32[(inPtr >> 2) + 1] = newLen;
    memU32[(inPtr >> 2) + 2] = ignoreWs ? 1 : 0;

    let pos = hdrBytes;
    const oldLensBase = (inPtr >> 2) + 3;
    const newLensBase = oldLensBase + oldLen;

    for (let i = 0; i < oldLen; i++) {
      const s = String(oldArr[i]);
      const w = encodeIntoInBuf(s, pos);
      if (w < 0) return null;
      memU32[oldLensBase + i] = w;
      pos += w;
    }
    for (let j = 0; j < newLen; j++) {
      const s = String(newArr[j]);
      const w = encodeIntoInBuf(s, pos);
      if (w < 0) return null;
      memU32[newLensBase + j] = w;
      pos += w;
    }

    const outBytes = wasmExports.csg_hot_diff_lines(pos) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;

    const count = memU32[outPtr >> 2];
    const chunks = new Array(count);
    let oi = 0;
    let ni = 0;
    let base = (outPtr >> 2) + 1;
    for (let k = 0; k < count; k++) {
      const op = memU32[base];
      const cnt = memU32[base + 1];
      base += 2;
      if (op === 0) {
        chunks[k] = { value: newArr.slice(ni, ni + cnt), count: cnt, added: false, removed: false };
        oi += cnt;
        ni += cnt;
      } else if (op === 1) {
        chunks[k] = { value: oldArr.slice(oi, oi + cnt), count: cnt, added: false, removed: true };
        oi += cnt;
      } else {
        chunks[k] = { value: newArr.slice(ni, ni + cnt), count: cnt, added: true, removed: false };
        ni += cnt;
      }
    }
    return chunks;
  } catch {
    return null;
  }
}

export function diffLinesOps(oldArr, newArr, opts) {
  if (!isReady()) return null;
  try {
    const oldLen = oldArr.length;
    const newLen = newArr.length;
    const ignoreWs = !!(opts && opts.ignoreWhitespace);
    const hdrBytes = 12 + (oldLen + newLen) * 4;
    if (hdrBytes >= inCap) return null;

    memU32[inPtr >> 2] = oldLen;
    memU32[(inPtr >> 2) + 1] = newLen;
    memU32[(inPtr >> 2) + 2] = ignoreWs ? 1 : 0;

    let pos = hdrBytes;
    const oldLensBase = (inPtr >> 2) + 3;
    const newLensBase = oldLensBase + oldLen;

    for (let i = 0; i < oldLen; i++) {
      const s = String(oldArr[i]);
      const w = encodeIntoInBuf(s, pos);
      if (w < 0) return null;
      memU32[oldLensBase + i] = w;
      pos += w;
    }
    for (let j = 0; j < newLen; j++) {
      const s = String(newArr[j]);
      const w = encodeIntoInBuf(s, pos);
      if (w < 0) return null;
      memU32[newLensBase + j] = w;
      pos += w;
    }

    const outBytes = wasmExports.csg_hot_diff_lines(pos) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;

    const count = memU32[outPtr >> 2];
    const ops = new Array(count);
    let base = (outPtr >> 2) + 1;
    for (let k = 0; k < count; k++) {
      ops[k] = { op: memU32[base], count: memU32[base + 1] };
      base += 2;
    }
    return ops;
  } catch {
    return null;
  }
}

/* --- 2. Syntax line tokenizer --- */

export function tokenizeLine(line, lang) {
  if (!isReady()) return null;
  try {
    const s = String(line || "");
    if (s.length === 0) return [{ type: "", text: "" }];
    const written = encodeIntoInBuf(s, 0);
    if (written < 0) return null;
    const langId = resolveLangId(lang);
    const outBytes = wasmExports.csg_hot_tokenize_line(written, langId) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;
    const count = memU32[outPtr >> 2];
    const tokens = new Array(count);
    let base = (outPtr >> 2) + 1;
    for (let i = 0; i < count; i++) {
      const start = memU32[base];
      const len = memU32[base + 1];
      const kind = memU32[base + 2];
      base += 3;
      tokens[i] = {
        type: DIFF_TOK_CLASSES[kind] || "",
        text: s.slice(start, start + len)
      };
    }
    return tokens;
  } catch {
    return null;
  }
}

/* --- 3. Markdown + syntax highlight --- */

export function highlightCode(lang, codeText) {
  if (!isReady()) return null;
  try {
    const s = String(codeText || "");
    if (s.length === 0) return "";
    const written = encodeIntoInBuf(s, 0);
    if (written < 0) return null;
    const langId = resolveLangId(lang);
    const outBytes = wasmExports.csg_hot_highlight_code(written, langId) >>> 0;
    if (outBytes === 0 || outBytes > outCap) return null;
    return textDecoder.decode(memU8.subarray(outPtr, outPtr + outBytes));
  } catch {
    return null;
  }
}

export function renderMarkdown(mdText) {
  if (!isReady()) return null;
  try {
    const s = String(mdText || "");
    if (s.length === 0) return "";
    const written = encodeIntoInBuf(s, 0);
    if (written < 0) return null;
    const outBytes = wasmExports.csg_hot_render_markdown(written) >>> 0;
    if (outBytes === 0 || outBytes > outCap) return null;
    return textDecoder.decode(memU8.subarray(outPtr, outPtr + outBytes));
  } catch {
    return null;
  }
}

/* --- 4. ANSI/VT100 SGR parser --- */

function rgbaToHex(rgba) {
  const rgb = (rgba >>> 8) & 0xFFFFFF;
  return "#" + rgb.toString(16).padStart(6, "0");
}

export function parseAnsiSegments(text) {
  if (!isReady()) return null;
  try {
    const s = String(text || "");
    if (s.length === 0) return [];
    const written = encodeIntoInBuf(s, 0);
    if (written < 0) return null;
    const outBytes = wasmExports.csg_hot_parse_ansi(written) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;
    const count = memU32[outPtr >> 2];
    const segs = new Array(count);
    let base = (outPtr >> 2) + 1;
    for (let i = 0; i < count; i++) {
      const start = memU32[base];
      const len = memU32[base + 1];
      const fgRgba = memU32[base + 2];
      const bgRgba = memU32[base + 3];
      const flags = memU32[base + 4];
      base += 5;

      const classes = [];
      if (flags & 1) classes.push("csg-ansi-bold");
      if (flags & 2) classes.push("csg-ansi-dim");
      if (flags & 4) classes.push("csg-ansi-italic");
      if (flags & 8) classes.push("csg-ansi-underline");
      if (flags & 16) classes.push("csg-ansi-inverse");
      if (flags & 32) classes.push("csg-ansi-strike");
      const fgBasic = (flags >>> 8) & 0xFF;
      if (fgBasic && ANSI_BASIC_FG_CLASS[fgBasic]) {
        classes.push(ANSI_BASIC_FG_CLASS[fgBasic]);
      }

      const seg = {
        text: s.slice(start, start + len),
        classes
      };
      if ((flags & 64) && !fgBasic) {
        seg.fg = rgbaToHex(fgRgba);
      }
      if (flags & 128) {
        seg.bg = rgbaToHex(bgRgba);
      }
      segs[i] = seg;
    }
    return segs;
  } catch {
    return null;
  }
}

export function parseAnsiRaw(text) {
  if (!isReady()) return null;
  try {
    const s = String(text || "");
    if (s.length === 0) return [];
    const written = encodeIntoInBuf(s, 0);
    if (written < 0) return null;
    const outBytes = wasmExports.csg_hot_parse_ansi(written) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;
    const count = memU32[outPtr >> 2];
    const segs = new Array(count);
    let base = (outPtr >> 2) + 1;
    for (let i = 0; i < count; i++) {
      segs[i] = {
        start: memU32[base],
        len: memU32[base + 1],
        fgRgba: memU32[base + 2] >>> 0,
        bgRgba: memU32[base + 3] >>> 0,
        flags: memU32[base + 4] >>> 0
      };
      base += 5;
    }
    return segs;
  } catch {
    return null;
  }
}

/* --- 5. Batch fuzzy scorer --- */

export function fuzzyBatch(query, items, opts) {
  if (!isReady()) return null;
  try {
    const q = String(query || "");
    const n = items.length;
    const topK = opts && opts.topK ? (opts.topK >>> 0) : 0;
    const caseSensitive = !!(opts && opts.caseSensitive);

    let pos = 16;
    const qWritten = encodeIntoInBuf(q, pos);
    if (qWritten < 0) return null;
    pos += qWritten;
    const lensByteOff = pos;
    if (lensByteOff + n * 4 >= inCap) return null;
    /* Align lens array writes via DataView if pointer + offset is not 4-byte aligned. */
    const aligned = ((inPtr + lensByteOff) & 3) === 0;
    const dv = aligned ? null : new DataView(memBuf);
    const lensBase = aligned ? (inPtr + lensByteOff) >> 2 : 0;
    pos = lensByteOff + n * 4;

    for (let i = 0; i < n; i++) {
      const s = String(items[i]);
      const w = encodeIntoInBuf(s, pos);
      if (w < 0) return null;
      if (aligned) memU32[lensBase + i] = w;
      else dv.setUint32(inPtr + lensByteOff + i * 4, w, true);
      pos += w;
    }

    memU32[inPtr >> 2] = qWritten;
    memU32[(inPtr >> 2) + 1] = n;
    memU32[(inPtr >> 2) + 2] = topK;
    memU32[(inPtr >> 2) + 3] = caseSensitive ? 1 : 0;

    const outBytes = wasmExports.csg_hot_fuzzy_batch(pos) >>> 0;
    if (outBytes < 4 || outBytes > outCap) return null;

    const count = memU32[outPtr >> 2];
    const results = new Array(count);
    let base = (outPtr >> 2) + 1;
    for (let i = 0; i < count; i++) {
      results[i] = { index: memU32[base], score: memI32[base + 1] };
      base += 2;
    }
    return results;
  } catch {
    return null;
  }
}

const ACCT_RING_LEVELS = ["unknown", "ok", "warn", "low"];
const ACCT_PLAN_KEYS = ["unknown", "free", "standard", "teams", "pro", "enterprise", "max", "ultra"];
const ACCT_PLAN_LABELS = ["", "Free", "Standard", "Teams", "Pro", "Enterprise", "Max", "Ultra"];

export function evalAccountRing(remainingFrac, disabledGated = false, radius = 8) {
  if (!isReady() || typeof wasmExports?.csg_hot_accounts_eval_ring !== "function") return null;
  try {
    ensureViews();
    const dv = new DataView(memBuf);
    const f = typeof remainingFrac === "number" && Number.isFinite(remainingFrac) ? remainingFrac : -1;
    dv.setFloat64(inPtr, f, true);
    dv.setUint32(inPtr + 8, disabledGated ? 1 : 0, true);
    dv.setFloat32(inPtr + 12, radius > 0 ? radius : 8, true);
    const outBytes = wasmExports.csg_hot_accounts_eval_ring(16) >>> 0;
    if (outBytes < 32 || outBytes > outCap) return null;
    const known = dv.getUint32(outPtr, true) !== 0;
    const levelIdx = dv.getUint32(outPtr + 4, true);
    const pct = dv.getInt32(outPtr + 8, true);
    const dash = dv.getFloat64(outPtr + 16, true);
    const circumference = dv.getFloat64(outPtr + 24, true);
    return {
      known,
      level: ACCT_RING_LEVELS[levelIdx] || "unknown",
      pct: known ? pct : null,
      dash,
      circumference
    };
  } catch {
    return null;
  }
}

export function processAccountsPool(entries, opts = {}) {
  if (!isReady() || typeof wasmExports?.csg_hot_accounts_process !== "function") return null;
  if (!Array.isArray(entries)) return null;
  const count = Math.min(entries.length, 256);
  try {
    ensureViews();
    const dv = new DataView(memBuf);
    const activeKey = String(opts.activeKey || "");
    const hidePii = Boolean(opts.hidePii);
    const fallbackInPool = opts.fallbackFirstInPool !== false;
    const batchFlags = (hidePii ? 1 : 0) | (fallbackInPool ? 2 : 0);

    let pos = 16;
    const akeyLen = activeKey ? encodeIntoInBuf(activeKey, pos) : 0;
    if (akeyLen < 0) return null;
    pos += akeyLen;

    dv.setUint32(inPtr + 0, count, true);
    dv.setUint32(inPtr + 4, batchFlags, true);
    dv.setUint32(inPtr + 8, akeyLen, true);
    dv.setUint32(inPtr + 12, 0, true);

    for (let i = 0; i < count; i++) {
      const e = entries[i] || {};
      if (pos + 32 >= inCap) return null;
      const recStart = pos;
      memU8[inPtr + recStart + 0] = Number(e.providerCode || 0) & 0xff;
      memU8[inPtr + recStart + 1] = Number(e.ringDisabledMask || 0) & 0xff;
      dv.setUint16(inPtr + recStart + 2, 0, true);
      dv.setUint32(inPtr + recStart + 4, Number(e.flags || 0) >>> 0, true);
      const rings = Array.isArray(e.ringFracs) ? e.ringFracs : [];
      for (let c = 0; c < 4; c++) {
        const v = rings[c];
        dv.setFloat32(inPtr + recStart + 8 + c * 4, typeof v === "number" && Number.isFinite(v) ? v : -1, true);
      }
      pos = recStart + 32;
      const kLen = encodeIntoInBuf(String(e.key || ""), pos);
      if (kLen < 0) return null;
      pos += kLen;
      const emLen = encodeIntoInBuf(String(e.email || ""), pos);
      if (emLen < 0) return null;
      pos += emLen;
      const nkLen = encodeIntoInBuf(String(e.nickname || ""), pos);
      if (nkLen < 0) return null;
      pos += nkLen;
      const plLen = encodeIntoInBuf(String(e.plan || ""), pos);
      if (plLen < 0) return null;
      pos += plLen;

      dv.setUint16(inPtr + recStart + 24, kLen, true);
      dv.setUint16(inPtr + recStart + 26, emLen, true);
      dv.setUint16(inPtr + recStart + 28, nkLen, true);
      dv.setUint16(inPtr + recStart + 30, plLen, true);
    }

    const outBytes = wasmExports.csg_hot_accounts_process(pos) >>> 0;
    const expected = 16 + count * 4 + count * 24;
    if (outBytes < expected || outBytes > outCap) return null;

    const outCount = dv.getUint32(outPtr + 0, true);
    const activeIndex = dv.getInt32(outPtr + 4, true);
    const sortedIndices = new Array(outCount);
    let op = outPtr + 16;
    for (let i = 0; i < outCount; i++) {
      sortedIndices[i] = dv.getUint32(op, true);
      op += 4;
    }

    const rows = new Array(outCount);
    for (let i = 0; i < outCount; i++) {
      const lo = dv.getUint32(op + 0, true);
      const hi = dv.getUint32(op + 4, true);
      const badges = dv.getUint32(op + 8, true);
      const planKind = memU8[op + 12];
      const planRank = memU8[op + 13];
      const ringLevels = [
        ACCT_RING_LEVELS[memU8[op + 14]] || "unknown",
        ACCT_RING_LEVELS[memU8[op + 15]] || "unknown",
        ACCT_RING_LEVELS[memU8[op + 16]] || "unknown",
        ACCT_RING_LEVELS[memU8[op + 17]] || "unknown"
      ];
      const ringPcts = [
        dv.getInt8(op + 18),
        dv.getInt8(op + 19),
        dv.getInt8(op + 20),
        dv.getInt8(op + 21)
      ];
      rows[i] = {
        sig: `${hi.toString(16)}_${lo.toString(16)}`,
        badges,
        planKey: ACCT_PLAN_KEYS[planKind] || "unknown",
        planLabel: ACCT_PLAN_LABELS[planKind] || "",
        planRank,
        ringLevels,
        ringPcts
      };
      op += 24;
    }
    return { activeIndex, sortedIndices, rows };
  } catch {
    return null;
  }
}

export { initHotWasm as init, diffLinesRaw as diffLines };

export const CSGHot = Object.freeze({
  LANG: CSG_HOT_LANG,
  isReady,
  getVersion,
  getInfo,
  init: initHotWasm,
  initFromBytesSync,
  resolveLangId,
  diffLines: diffLinesRaw,
  diffLinesOps,
  tokenizeLine,
  highlightCode,
  renderMarkdown,
  parseAnsiSegments,
  parseAnsiRaw,
  fuzzyBatch,
  evalAccountRing,
  processAccountsPool
});

if (typeof globalThis !== "undefined") {
  globalThis.CSGHot = CSGHot;
}
if (typeof window !== "undefined") {
  window.CSGHot = CSGHot;
  /* Eager non-blocking load in browser environments. */
  if (typeof fetch === "function" && !window.__CSG_HOT_NO_AUTOLOAD__) {
    initHotWasm("/csg_hot.wasm").catch(() => {});
  }
}
