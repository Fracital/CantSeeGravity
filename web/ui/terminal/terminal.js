/*
 * CantSeeGravity Terminal Surface controller + CSG1 binary wire protocol client.
 * Zero npm packages, zero bundlers, hand-written ANSI SGR + 1000-line scrollback.
 *
 * Wire protocol: docs/protocol/wire-protocol.md (magic 0x43534731 "CSG1", 28-byte header, IEEE CRC-32)
 * Terminal payload framing: src/uikit/terminal/csg_uikit_terminal.h (magic 0x5452 "TR", 8-byte header)
 */

import { installTerminalHostBridges } from "./terminal_shell_env.js";

const CSG_MAGIC = 0x43534731;
const CSG_VERSION = 1;
const CSG_HEADER_SIZE = 28;
const CSG_PKT_HELLO = 0x01;
const CSG_PKT_HELLO_ACK = 0x02;
const CSG_PKT_DATA = 0x03;
const CSG_PKT_PING = 0x05;
const CSG_PKT_PONG = 0x06;
const CSG_FLAG_RELIABLE = 0x01;
const CSG_FLAG_ORDERED = 0x02;
const CSG_CHAN_RELIABLE_ORDERED = 2;

const TERM_WIRE_MAGIC = 0x5452;
const TERM_OP_CREATE = 0x01;
const TERM_OP_CLOSE = 0x03;
const TERM_OP_INPUT = 0x04;
const TERM_OP_OUTPUT = 0x05;
const TERM_OP_TITLE = 0x06;
const TERM_OP_CWD = 0x07;
const TERM_OP_EXIT = 0x08;
const TERM_OP_RESIZE = 0x09;
const TERM_OP_SPLIT = 0x0A;
const TERM_OP_CLEAR = 0x0B;

const SCROLLBACK_LIMIT = 1000; /* parity/reverse/bundles/main.js Z8 @14924074 */
const PANEL_MIN_H = 160;       /* ZBe @11746427 */
const PANEL_DEFAULT_H = 320;   /* SCe @11793000 */

const J2W_TERM_NODE = Object.freeze({
  commandSubmit: 501,
  tabSwitch: 502,
  tabCreate: 503,
  clear: 504
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_SUBMIT = 1 << 3;

function dispatchTermJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

/* 1:1 action registry matching src/uikit/terminal/csg_uikit_terminal.c k_terminal_events[] */
export const CSG_TERM_ACTIONS = Object.freeze({
  NEW: "terminal.new",
  SPLIT: "terminal.split",
  KILL: "terminal.kill",
  CLOSE_PANEL: "terminal.close_panel",
  SELECT_PROCESS: "terminal.select_process",
  COMMAND_INPUT: "terminal.command_input",
  COMMAND_SUBMIT: "terminal.command_submit",
  COMMAND_KEYDOWN: "terminal.command_keydown",
  COPY_COMMAND: "terminal.copy_command",
  QUOTE_SELECTION: "terminal.send_selection_to_agent",
  SIDE_QUESTION: "terminal.side_question_selection",
  RESIZE_PANEL: "terminal.resize_panel",
  ALLOW_NON_CORP_PW: "terminal.allow_non_corp_password",
  DISMISS_PW_WARN: "terminal.dismiss_password_warning"
});

/* Password prompt regex verbatim from main.js JCe @11776900 */
export const PASSWORD_PROMPT_RE = /^\s*(?:(?:\$\s+)?\[[^\]]+\]\s*|(?:[a-z/-]+\s+)*)(?:password|passphrase)(?:\s+for\b.+|\s+again)?(?:\s*\([^)]*\))?:\s*$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

/* --- IEEE 802.3 CRC-32 matching src/net/csg_proto.h --- */
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(bytes, init = 0) {
  let c = (~init) >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (~c) >>> 0;
}

export function encodeCsgPacket({ type, flags = 0, channel = CSG_CHAN_RELIABLE_ORDERED, sessionId = 0, seq = 0, ack = 0, ackBits = 0, windowSize = 32, payload = new Uint8Array(0) }) {
  const pkt = new Uint8Array(CSG_HEADER_SIZE + payload.length);
  const dv = new DataView(pkt.buffer);
  dv.setUint32(0, CSG_MAGIC, false);
  pkt[4] = CSG_VERSION;
  pkt[5] = type;
  pkt[6] = flags;
  pkt[7] = channel;
  dv.setUint32(8, sessionId >>> 0, false);
  dv.setUint16(12, seq & 0xFFFF, false);
  dv.setUint16(14, ack & 0xFFFF, false);
  dv.setUint32(16, ackBits >>> 0, false);
  dv.setUint16(20, windowSize & 0xFFFF, false);
  dv.setUint16(22, payload.length & 0xFFFF, false);
  pkt.set(payload, CSG_HEADER_SIZE);
  let sum = crc32(pkt.subarray(0, 24), 0);
  if (payload.length > 0) sum = crc32(payload, sum);
  dv.setUint32(24, sum, false);
  return pkt;
}

export function decodeCsgPacket(bytes) {
  if (!bytes || bytes.byteLength < CSG_HEADER_SIZE) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, false) !== CSG_MAGIC || bytes[4] !== CSG_VERSION) return null;
  const payloadLen = dv.getUint16(22, false);
  if (bytes.byteLength < CSG_HEADER_SIZE + payloadLen) return null;
  const payload = bytes.subarray(CSG_HEADER_SIZE, CSG_HEADER_SIZE + payloadLen);
  let sum = crc32(bytes.subarray(0, 24), 0);
  if (payloadLen > 0) sum = crc32(payload, sum);
  if (sum !== dv.getUint32(24, false)) return null;
  return {
    type: bytes[5],
    flags: bytes[6],
    channel: bytes[7],
    sessionId: dv.getUint32(8, false),
    seq: dv.getUint16(12, false),
    ack: dv.getUint16(14, false),
    payload
  };
}

export function encodeTermWire(op, termId, dataBytes = new Uint8Array(0), flags = 0) {
  const buf = new Uint8Array(8 + dataBytes.length);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, TERM_WIRE_MAGIC, false);
  buf[2] = op;
  buf[3] = flags;
  dv.setUint16(4, termId & 0xFFFF, false);
  dv.setUint16(6, dataBytes.length & 0xFFFF, false);
  buf.set(dataBytes, 8);
  return buf;
}

export function decodeTermWire(bytes) {
  if (!bytes || bytes.byteLength < 8) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint16(0, false) !== TERM_WIRE_MAGIC) return null;
  const len = dv.getUint16(6, false);
  if (bytes.byteLength < 8 + len) return null;
  return {
    op: bytes[2],
    flags: bytes[3],
    termId: dv.getUint16(4, false),
    data: bytes.subarray(8, 8 + len)
  };
}

/* --- CSG1 transport client (WebTransport datagrams or binary WebSocket) --- */
class CsgTerminalTransport {
  constructor(onMessage, onStatus) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.sessionId = 0;
    this.seq = 1;
    this.remoteSeq = 0;
    this.connected = false;
    this.ws = null;
    this.wtWriter = null;
  }

  async connect(url) {
    if (!url) {
      this.onStatus("bash");
      return;
    }
    try {
      if (typeof WebTransport !== "undefined" && url.startsWith("https://")) {
        const wt = new WebTransport(url);
        await wt.ready;
        this.wtWriter = wt.datagrams.writable.getWriter();
        this.sendHello();
        const reader = wt.datagrams.readable.getReader();
        (async () => {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            this.handlePacket(value);
          }
          this.connected = false;
          this.onStatus("CSG1: disconnected");
        })();
      } else if (typeof WebSocket !== "undefined") {
        const ws = new WebSocket(url);
        ws.binaryType = "arraybuffer";
        this.ws = ws;
        ws.addEventListener("open", () => this.sendHello());
        ws.addEventListener("message", (ev) => this.handlePacket(new Uint8Array(ev.data)));
        ws.addEventListener("close", () => {
          this.connected = false;
          this.onStatus("CSG1: disconnected");
        });
      }
    } catch {
      this.onStatus("Dusk WASM shell");
    }
  }

  sendRaw(pkt) {
    if (this.wtWriter) {
      this.wtWriter.write(pkt).catch(() => {});
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(pkt);
    }
  }

  sendHello() {
    const nonce = new Uint8Array(8);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(nonce);
    this.sendRaw(encodeCsgPacket({ type: CSG_PKT_HELLO, seq: this.seq++, payload: nonce }));
    this.onStatus("CSG1: connecting...");
  }

  sendTerm(op, termId, payloadBytes = new Uint8Array(0)) {
    if (!this.connected) return false;
    const body = encodeTermWire(op, termId, payloadBytes);
    const pkt = encodeCsgPacket({
      type: CSG_PKT_DATA,
      flags: CSG_FLAG_RELIABLE | CSG_FLAG_ORDERED,
      channel: CSG_CHAN_RELIABLE_ORDERED,
      sessionId: this.sessionId,
      seq: this.seq++,
      ack: this.remoteSeq,
      payload: body
    });
    this.sendRaw(pkt);
    return true;
  }

  handlePacket(bytes) {
    const pkt = decodeCsgPacket(bytes);
    if (!pkt) return;
    this.remoteSeq = pkt.seq;
    if (pkt.type === CSG_PKT_HELLO_ACK) {
      this.sessionId = pkt.sessionId;
      this.connected = true;
      this.onStatus(`CSG1: connected (sid=${this.sessionId})`);
    } else if (pkt.type === CSG_PKT_PING) {
      this.sendRaw(encodeCsgPacket({ type: CSG_PKT_PONG, sessionId: this.sessionId, seq: this.seq++, ack: this.remoteSeq, payload: pkt.payload }));
    } else if (pkt.type === CSG_PKT_DATA) {
      const msg = decodeTermWire(pkt.payload);
      if (msg) this.onMessage(msg);
    }
  }
}

/* --- Clean ANSI SGR -> DOM span renderer (zero innerHTML / XSS-safe) --- */
const ANSI_FG_COLORS = Object.freeze({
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
});

export function parseAnsiSegments(text) {
  const raw = String(text || "");
  if (!raw) return [];
  const hot = typeof globalThis !== "undefined" ? globalThis.CSGHot : null;
  if (hot && typeof hot.parseAnsiSegments === "function" && hot.isReady()) {
    const hotSegs = hot.parseAnsiSegments(raw);
    if (hotSegs !== null) return hotSegs;
  }
  const cleaned = raw
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-9;?]*[A-Za-ln-z]/g, "");
  const re = /\x1b\[([0-9;]*)m/g;
  const segments = [];
  let lastIdx = 0;
  let bold = false;
  let dim = false;
  let fg = "";
  let m;

  const pushSeg = (chunk) => {
    if (!chunk) return;
    const classes = [];
    if (bold) classes.push("csg-ansi-bold");
    if (dim) classes.push("csg-ansi-dim");
    if (fg) classes.push(fg);
    segments.push({ text: chunk, classes });
  };

  while ((m = re.exec(cleaned)) !== null) {
    pushSeg(cleaned.slice(lastIdx, m.index));
    const codes = m[1] ? m[1].split(";").map(Number) : [0];
    for (const c of codes) {
      if (c === 0 || Number.isNaN(c)) {
        bold = false;
        dim = false;
        fg = "";
      } else if (c === 1) {
        bold = true;
      } else if (c === 2) {
        dim = true;
      } else if (c === 22) {
        bold = false;
        dim = false;
      } else if (c === 39) {
        fg = "";
      } else if (ANSI_FG_COLORS[c]) {
        fg = ANSI_FG_COLORS[c];
      }
    }
    lastIdx = re.lastIndex;
  }
  pushSeg(cleaned.slice(lastIdx));
  return segments;
}

export function renderAnsiLine(text) {
  const row = document.createElement("div");
  row.className = "csg-term-line";
  const segments = parseAnsiSegments(text);
  for (const seg of segments) {
    if (seg.classes.length === 0 && !seg.fg && !seg.bg) {
      row.appendChild(document.createTextNode(seg.text));
    } else {
      const sp = document.createElement("span");
      if (seg.classes.length > 0) sp.className = seg.classes.join(" ");
      if (seg.fg && /^#[0-9a-f]{6}$/i.test(seg.fg)) sp.style.color = seg.fg;
      if (seg.bg && /^#[0-9a-f]{6}$/i.test(seg.bg)) sp.style.backgroundColor = seg.bg;
      sp.textContent = seg.text;
      row.appendChild(sp);
    }
  }
  return row;
}

/* Numeric surface ID matching CSG_SURF_ID_TERM_VIEW in src/web/csg_uikit.h */
export const TERM_VIEW_SURFACE_ID = 30;

export function shouldUseCustomTerminal() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(applier && typeof applier.shouldUseCustom === "function" && applier.shouldUseCustom("terminal"));
  } catch {
    return false;
  }
}

export function mountTerminalSurfaceAB(containerEl, opts = {}) {
  const custom = shouldUseCustomTerminal();
  if (!custom) {
    if (containerEl && containerEl.dataset) containerEl.dataset.csgRenderMode = "js";
    return { mode: "js", mounted: false };
  }
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!containerEl || !applier || typeof applier.mountSurface !== "function") {
    return { mode: "custom", mounted: false, reason: "no_mount_surface" };
  }
  const globalId = typeof window !== "undefined" && Number.isInteger(window.CSG_TERM_VIEW_SURFACE_ID)
    ? window.CSG_TERM_VIEW_SURFACE_ID
    : TERM_VIEW_SURFACE_ID;
  const surfaceId = Number.isInteger(opts.surfaceId) ? opts.surfaceId : globalId;
  let slot = typeof containerEl.querySelector === "function"
    ? containerEl.querySelector('[data-csg-vdom-slot="terminal"]')
    : null;
  if (!slot && opts.useSlot !== false && typeof document !== "undefined" && typeof document.createElement === "function") {
    slot = document.createElement("div");
    slot.id = "csg-vdom-terminal-slot";
    if (typeof slot.setAttribute === "function") {
      slot.setAttribute("data-csg-vdom-slot", "terminal");
      slot.setAttribute("aria-hidden", "true");
    }
    slot.hidden = true;
    if (typeof containerEl.appendChild === "function") containerEl.appendChild(slot);
  }
  const target = slot || containerEl;
  if (containerEl.dataset) containerEl.dataset.csgRenderMode = "custom";
  Promise.resolve(
    applier.mountSurface(surfaceId, target, {
      bindEvents: Boolean(opts.bindEvents),
      surface: "terminal"
    })
  )
    .then((res) => {
      if (target && target.dataset && res && typeof res.opsApplied === "number") {
        target.dataset.csgVdomOps = String(res.opsApplied);
        target.dataset.csgVdomIsolated = res.usedIsolatedExport ? "1" : "0";
      }
    })
    .catch(() => {
      if (target && target.dataset) target.dataset.csgVdomOps = "0";
    });
  return { mode: "custom", mounted: true, surfaceId };
}

/* --- Terminal surface state --- */
let nextTermId = 0;

let duskModulePromise = null;

function getDuskApi() {
  if (typeof window !== "undefined") {
    if (window.CSGDusk) return window.CSGDusk;
    try {
      if (window.parent && window.parent !== window && window.parent.CSGDusk) {
        return window.parent.CSGDusk;
      }
    } catch {}
  }
  return null;
}

async function loadDuskApi() {
  const existing = getDuskApi();
  if (existing) return existing;
  if (!duskModulePromise) {
    duskModulePromise = import("../dusk/dusk_runtime.js")
      .then((mod) => {
        const api = (mod && (mod.CSGDusk || mod.default)) || null;
        if (api && typeof window !== "undefined" && !window.CSGDusk) {
          window.CSGDusk = api;
        }
        return api;
      })
      .catch(() => null);
  }
  return duskModulePromise;
}

function isHostExecPreferred(pane) {
  if (pane && pane.remoteConnected === true) return true;
  if (typeof window === "undefined") return false;
  if (window.CSG_TERMINAL_HOST_EXEC === true || window.__csgRemoteConnected === true) return true;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get("mode") === "host" || q.get("remote") === "1") return true;
  } catch {}
  return false;
}

function getInitialTerminalCwd() {
  try {
    const q = new URLSearchParams(window.location.search).get("cwd");
    if (q && q.trim()) return q.trim();
  } catch {}
  const dusk = getDuskApi();
  if (dusk && typeof dusk.HOME === "string" && dusk.HOME) return dusk.HOME;
  return "/home/user";
}

function formatCwdDisplay(cwd) {
  const raw = String(cwd || getInitialTerminalCwd());
  const dusk = getDuskApi();
  if (dusk && typeof dusk.HOME === "string" && dusk.HOME) {
    const escHome = dusk.HOME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const homeRe = new RegExp(`^${escHome}(?=/|$)`);
    if (homeRe.test(raw)) return raw.replace(homeRe, "~");
  }
  return raw.replace(/^\/home\/(?:user|dev)(?=\/|$)/, "~");
}

function expandCwdForDusk(cwd) {
  const raw = String(cwd || "");
  const dusk = getDuskApi();
  const home = dusk && typeof dusk.HOME === "string" && dusk.HOME ? dusk.HOME : "/home/user";
  if (!raw || raw === "~") return home;
  if (raw.startsWith("~/")) return `${home}${raw.slice(1)}`;
  return raw;
}

function createPaneState(title = "bash", cwd = getInitialTerminalCwd()) {
  const id = nextTermId++;
  return {
    id,
    title,
    cwd: formatCwdDisplay(cwd),
    lines: [],
    history: [],
    historyIdx: -1,
    running: false,
    exitCode: null,
    duskShell: null,
    duskShellPromise: null
  };
}

const DEFAULT_BLACKLIST_PATHS = Object.freeze([
  "/etc/shadow",
  "/etc/gshadow",
  "/etc/sudoers",
  "/etc/sudoers.d",
  "/root",
  "/proc/kcore",
  "/proc/self/mem",
  "/proc/sysrq-trigger",
  "/dev/mem",
  "/dev/kmem",
  "/sys/kernel/debug"
]);

const DEFAULT_READ_ONLY_PATHS = Object.freeze([
  "/etc/passwd",
  "/etc/group",
  "/etc/hosts",
  "/etc/resolv.conf"
]);

function getAccessibleStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {}
  try {
    if (typeof window !== "undefined" && window.parent && window.parent !== window && window.parent.localStorage) {
      return window.parent.localStorage;
    }
  } catch {}
  return null;
}

function readActiveFirejailProfile() {
  const storage = getAccessibleStorage();
  if (!storage) return { jailName: "", profile: null };
  try {
    const rawSel = storage.getItem("csg.firejail.selection.v1");
    const sel = rawSel ? JSON.parse(rawSel) : null;
    const mode = sel && typeof sel.mode === "string" ? sel.mode : "";
    const jailName = sel && typeof sel.jail === "string" ? sel.jail.trim() : "";
    if (!jailName || (mode && mode !== "firejail-host" && mode !== "firejail-remote")) {
      return { jailName: "", profile: null };
    }
    const rawProfiles = storage.getItem("csg.firejail.profiles.v1");
    const list = rawProfiles ? JSON.parse(rawProfiles) : [];
    const found = Array.isArray(list)
      ? list.find((item) => item && typeof item.name === "string" && item.name.trim() === jailName)
      : null;
    return { jailName, profile: found || null };
  } catch {
    return { jailName: "", profile: null };
  }
}

export function serializeFirejailProfile(jail) {
  if (!jail || typeof jail !== "object") return "";
  const lines = [];
  const pushDirective = (directive, value) => {
    const v = String(value || "").trim();
    if (!v || /[\r\n]/.test(v)) return;
    lines.push(`${directive} ${v}`);
  };
  const pushPaths = (directive, entries) => {
    if (!entries) return;
    const list = Array.isArray(entries) ? entries : String(entries).split(/[\n,]+/);
    for (const entry of list) {
      const p = String(entry || "").trim();
      if (p && p.startsWith("/") && !/[\r\n]/.test(p)) {
        lines.push(`${directive} ${p}`);
      }
    }
  };

  if (jail.nonewprivs !== false) lines.push("nonewprivs");
  if (jail.nogroups !== false) lines.push("nogroups");
  if (jail.seccomp !== false) lines.push("seccomp");
  if (jail.capsDropAll !== false) lines.push("caps.drop all");
  if (jail.privateTmp !== false) lines.push("private-tmp");
  if (jail.net === "none" || jail.netNone === true) lines.push("net none");
  else if (typeof jail.net === "string" && jail.net.trim()) pushDirective("net", jail.net);
  if (jail.private === true || jail.privateHome === true) lines.push("private");

  for (const p of DEFAULT_BLACKLIST_PATHS) pushDirective("blacklist", p);
  for (const p of DEFAULT_READ_ONLY_PATHS) pushDirective("read-only", p);
  pushPaths("blacklist", jail.blacklist || jail.blacklistPaths);
  pushPaths("read-only", jail.readOnly || jail.read_only || jail.readOnlyPaths);
  pushPaths("whitelist", jail.whitelist || jail.whitelistPaths);
  return lines.join("\n") + "\n";
}

function syncFirejailPolicyToDusk(bridge) {
  if (!bridge || !bridge.sandbox || typeof bridge.sandbox.resetPolicy !== "function") {
    return { jailName: "", applied: false };
  }
  const { jailName, profile } = readActiveFirejailProfile();
  let applied = false;
  try {
    if (profile && typeof bridge.sandbox.loadProfile === "function") {
      const text = serializeFirejailProfile(profile);
      const rc = text ? bridge.sandbox.loadProfile(text) : -1;
      applied = rc === 0;
      if (!applied) bridge.sandbox.resetPolicy();
    } else {
      bridge.sandbox.resetPolicy();
      applied = true;
    }
  } catch {
    try { bridge.sandbox.resetPolicy(); } catch {}
  }
  if (typeof els !== "undefined" && els && els.panel && els.panel.dataset) {
    els.panel.dataset.csgJailName = jailName;
    els.panel.dataset.csgSandboxActive = applied ? "1" : "0";
  }
  if (typeof els !== "undefined" && els && els.activeShellBtn) {
    els.activeShellBtn.title = jailName && applied ? `Active shell (Firejail: ${jailName})` : "Active shell";
  }
  return { jailName, applied };
}

function syncFirejailPolicyAllPanes() {
  for (const g of state.groups) {
    for (const p of g.panes) {
      if (p && p.duskShell && p.duskShell.wasm) {
        syncFirejailPolicyToDusk(p.duskShell.wasm);
      }
    }
  }
}

function isWasmExecutionEnabled(opts = {}) {
  if (opts.useWasm === false) return false;
  if (opts.wasmSource) return true;
  if (typeof window !== "undefined" && window.CSG_DUSK_WASM_URL === false) return false;
  return true;
}

export async function resolveDuskShell(pane, opts = {}) {
  if (opts.shell && typeof opts.shell.exec === "function") {
    if (pane) pane.duskShell = opts.shell;
    return opts.shell;
  }
  if (pane && pane.duskShell && typeof pane.duskShell.exec === "function") {
    return pane.duskShell;
  }
  if (pane && pane.duskShellPromise) {
    return pane.duskShellPromise;
  }
  const dusk = opts.dusk || getDuskApi() || (opts.noDynamicImport ? null : await loadDuskApi());
  if (!dusk) return null;

  /* 1. Direct pre-initialized shell instance on window.CSGDusk.shell */
  if (dusk.shell && typeof dusk.shell.exec === "function") {
    if (pane) pane.duskShell = dusk.shell;
    return dusk.shell;
  }

  /* 2. Lazy create via Dusk WASM (/csg_dusk.wasm) first, then JS Dusk fallback */
  const initPromise = (async () => {
    const homeCwd = typeof dusk.HOME === "string" && dusk.HOME ? dusk.HOME : "/home/user";
    const requestedCwd = expandCwdForDusk(pane ? pane.cwd : getInitialTerminalCwd());
    if (isWasmExecutionEnabled(opts) && typeof dusk.loadDuskWasm === "function") {
      try {
        const customUrl = typeof window !== "undefined" && typeof window.CSG_DUSK_WASM_URL === "string"
          ? window.CSG_DUSK_WASM_URL
          : "";
        const wasmUrl = opts.wasmSource || customUrl || "/csg_dusk.wasm";
        const bridge = await dusk.loadDuskWasm(wasmUrl);
        if (requestedCwd) {
          const cwdRc = bridge.setCwd(requestedCwd);
          if (cwdRc !== 0) bridge.setCwd(homeCwd);
        }
        syncFirejailPolicyToDusk(bridge);
        const sh = {
          isWasm: true,
          engine: "wasm",
          wasm: bridge,
          exec: (cmd) => Promise.resolve(bridge.execLine(cmd)),
          getCwd: () => bridge.getCwd(),
          setCwd: (cwd) => bridge.setCwd(cwd),
          clear: () => {},
        };
        if (pane) {
          pane.duskShell = sh;
          pane.engine = "wasm";
          pane.cwd = formatCwdDisplay(sh.getCwd());
        }
        if (typeof window !== "undefined") window.CSG_TERM_ENGINE = "wasm";
        if (typeof els !== "undefined" && els && els.panel && els.panel.dataset) {
          els.panel.dataset.csgTermEngine = "wasm";
        }
        return sh;
      } catch {}
    }
    const resolveExistingCwd = async (vfs, candidate) => {
      if (!candidate || !vfs || typeof vfs.stat !== "function") return candidate || homeCwd;
      try {
        const st = await vfs.stat(candidate);
        if (st && (typeof st.isDirectory !== "function" || st.isDirectory())) return candidate;
      } catch {}
      return homeCwd;
    };
    if (typeof dusk.createDuskRuntime === "function") {
      const vfs = typeof dusk.createGuestVfs === "function" ? await dusk.createGuestVfs() : null;
      const startCwd = await resolveExistingCwd(vfs, requestedCwd);
      const rt = await dusk.createDuskRuntime(vfs ? { vfs, cwd: startCwd } : { cwd: startCwd });
      const sh = rt && rt.shell && typeof rt.shell.exec === "function" ? rt.shell : null;
      if (pane && sh) {
        pane.duskShell = sh;
        if (typeof sh.getCwd === "function") pane.cwd = formatCwdDisplay(sh.getCwd());
      }
      return sh;
    }
    if (typeof dusk.createDuskShell === "function" && typeof dusk.createGuestVfs === "function") {
      const vfs = await dusk.createGuestVfs();
      const startCwd = await resolveExistingCwd(vfs, requestedCwd);
      const stomp = typeof dusk.createStompClient === "function" ? dusk.createStompClient() : null;
      const git = typeof dusk.createGitClient === "function" ? dusk.createGitClient(vfs, stomp) : null;
      const sh = dusk.createDuskShell({ vfs, git, stomp, cwd: startCwd });
      if (pane && sh && typeof sh.exec === "function") {
        pane.duskShell = sh;
        if (typeof sh.getCwd === "function") pane.cwd = formatCwdDisplay(sh.getCwd());
      }
      return sh;
    }
    return null;
  })().catch(() => null);

  if (pane) pane.duskShellPromise = initPromise;
  const resolved = await initPromise;
  if (pane) pane.duskShellPromise = null;
  return resolved;
}

export async function executeDuskCommand(pane, rawCmd, opts = {}) {
  const shell = await resolveDuskShell(pane, opts);
  if (!shell || typeof shell.exec !== "function") return null;
  const result = await shell.exec(rawCmd);
  const code = Number.isFinite(Number(result && result.code)) ? Number(result.code) : 0;
  const stdout = String((result && result.stdout) ?? "");
  const stderr = String((result && result.stderr) ?? "");
  const nextCwd = typeof shell.getCwd === "function" ? formatCwdDisplay(shell.getCwd()) : (pane ? pane.cwd : "~");
  return { code, stdout, stderr, cwd: nextCwd, shell };
}

const state = {
  groups: [],
  activeGroupId: null,
  activePaneId: null,
  panelHeight: PANEL_DEFAULT_H,
  initializing: false
};

const qRole = (r) => (typeof document.querySelector === "function" ? document.querySelector(`[data-csg-role="${r}"]`) : null);

const els = {
  panel: document.getElementById("bottom-terminal-panel"),
  resizeHandle: document.getElementById("bottom-terminal-panel-resize-handle"),
  splitContainer: document.getElementById("terminal-split-container"),
  sidebar: document.getElementById("bottom-terminal-panel-sidebar"),
  sidebarList: qRole("sidebar-list"),
  emptyState: qRole("empty-state"),
  activeShellDropdown: qRole("active-shell-dropdown"),
  activeShellBtn: document.getElementById("bottom-terminal-panel-active-shell"),
  activeShellLabel: qRole("active-shell-label"),
  activeShellMenu: qRole("active-shell-menu"),
  menuSplitBtn: qRole("menu-split-btn"),
  menuKillBtn: qRole("menu-kill-btn"),
  btnNew: document.getElementById("bottom-terminal-panel-new"),
  btnClose: document.getElementById("bottom-terminal-panel-close"),
  btnEmptyNew: qRole("empty-new-btn"),
  panelCwdPill: document.getElementById("terminal-cwd-breadcrumb"),
  panelStarting: document.getElementById("bottom-terminal-panel-starting"),
  panelExitBadge: document.getElementById("terminal-exit-code"),
  transportPill: qRole("transport-status"),
  cardCwd: qRole("card-cwd"),
  cardCommand: qRole("card-command"),
  cardCopyBtn: document.getElementById("terminal-card-copy-button"),
  cardSpinner: qRole("card-spinner"),
  cardExitBadge: qRole("card-exit-badge"),
  cardOutputBody: qRole("card-output-body"),
  selPopup: qRole("selection-popup"),
  btnSelQuote: document.getElementById("terminal-selection-popup-quote-button"),
  btnSelSideQ: document.getElementById("terminal-selection-popup-side-question-button"),
  standaloneView: document.getElementById("standalone-terminal-view"),
  tabConnecting: document.getElementById("terminal-tab-connecting"),
  pwWarningNote: document.getElementById("terminal-password-warning")
};

const transport = new CsgTerminalTransport(handleRemoteTermMsg, (status) => {
  if (els.transportPill) els.transportPill.textContent = status;
});

function getActiveGroup() {
  return state.groups.find((g) => g.anchorId === state.activeGroupId) || state.groups[0] || null;
}

function getPaneById(id) {
  for (const g of state.groups) {
    const p = g.panes.find((x) => x.id === id);
    if (p) return p;
  }
  return null;
}

function clampHeight(h) {
  const maxH = Math.max(Math.floor(window.innerHeight * 0.7), PANEL_MIN_H);
  return Math.min(Math.max(h, PANEL_MIN_H), maxH);
}

function appendLine(pane, line) {
  pane.lines.push(line);
  if (pane.lines.length > SCROLLBACK_LIMIT) {
    pane.lines.splice(0, pane.lines.length - SCROLLBACK_LIMIT);
  }
}

function handleRemoteTermMsg(msg) {
  const pane = getPaneById(msg.termId) || getActiveGroup()?.panes[0];
  if (!pane) return;
  if (msg.op === TERM_OP_OUTPUT) {
    const text = textDecoder.decode(msg.data);
    for (const ln of text.replace(/\r\n/g, "\n").split("\n")) {
      appendLine(pane, ln);
    }
    pane.running = false;
  } else if (msg.op === TERM_OP_CWD) {
    pane.cwd = textDecoder.decode(msg.data);
  } else if (msg.op === TERM_OP_TITLE) {
    pane.title = textDecoder.decode(msg.data) || "bash";
  } else if (msg.op === TERM_OP_EXIT && msg.data.byteLength >= 4) {
    const code = new DataView(msg.data.buffer, msg.data.byteOffset, 4).getInt32(0, false);
    pane.exitCode = code;
    pane.running = false;
    /* Verbatim exit message from main.js kob @3653500 */
    appendLine(pane, code === 0 ? `\x1b[2mProcess exited with code ${code}.\x1b[0m` : `\x1b[31mProcess exited with code ${code}.\x1b[0m`);
  }
  render();
}

function updateOutputCard(pane, cmd, outputText, exitCode) {
  if (!els.cardCommand) return;
  els.cardCwd.textContent = pane.cwd;
  els.cardCwd.title = `Working directory: ${pane.cwd}`;
  els.cardCommand.textContent = cmd;
  els.cardOutputBody.textContent = "";
  for (const ln of String(outputText || "").replace(/\r\n/g, "\n").split("\n")) {
    els.cardOutputBody.appendChild(renderAnsiLine(ln));
  }
  els.cardExitBadge.textContent = `exit ${exitCode}`;
  els.cardExitBadge.className = exitCode === 0
    ? "inline-flex items-center px-1.5 h-6 rounded font-mono text-xs text-muted-foreground"
    : "inline-flex items-center px-1.5 h-6 rounded font-mono text-xs text-error";
}

export function interruptPane(pane, currentInput = "") {
  if (!pane) return false;
  const hadRunning = !!pane.running;
  transport.sendTerm(TERM_OP_INPUT, pane.id, new Uint8Array([0x03]));
  appendLine(pane, `\x1b[90m${pane.cwd} $\x1b[0m ${currentInput}\x1b[31m^C\x1b[0m`);
  pane.draft = "";
  pane.running = false;
  pane.exitCode = 130;
  if (hadRunning) {
    appendLine(pane, "\x1b[2mCommand interrupted (SIGINT).\x1b[0m");
  }
  return true;
}

export function copyTerminalSelection(fallbackText = "") {
  const sel = typeof window !== "undefined" && typeof window.getSelection === "function"
    ? (window.getSelection()?.toString() || "")
    : "";
  const text = sel || fallbackText || "";
  if (!text) return "";
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  return text;
}

function runCommand(pane, rawCmd) {
  const cmd = rawCmd.trim();
  if (!cmd) {
    appendLine(pane, `\x1b[90m${pane.cwd} $\x1b[0m ${rawCmd}`);
    render();
    return;
  }
  pane.history.push(rawCmd);
  pane.historyIdx = pane.history.length;
  dispatchTermJs2Wasm(J2W_TERM_NODE.commandSubmit, J2W_EV_SUBMIT, {
    termId: pane.id,
    cwd: pane.cwd,
    length: cmd.length
  });

  /* 1. Try real CSG1 transport first */
  if (transport.sendTerm(TERM_OP_INPUT, pane.id, textEncoder.encode(rawCmd + "\n"))) {
    appendLine(pane, `\x1b[90m${pane.cwd} $\x1b[0m ${rawCmd}`);
    pane.running = true;
    render();
    return;
  }

  /* 2. Local screen clear */
  if (cmd === "clear") {
    pane.lines = [];
    if (pane.duskShell && typeof pane.duskShell.clear === "function") {
      pane.duskShell.clear();
    }
    pane.exitCode = 0;
    dispatchTermJs2Wasm(J2W_TERM_NODE.clear, J2W_EV_CLICK, {
      termId: pane.id,
      source: "command"
    });
    render();
    return;
  }

  /* 3. Serialize async commands per pane so prompt + output never interleave */
  const runHostExecFallback = () =>
    fetch("/api/terminal/exec", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: rawCmd, cwd: pane.cwd })
    })
      .then(async (resp) => {
        const data = await resp.json().catch(() => null);
        pane.running = false;
        if (!resp.ok || !data || data.ok === false) {
          const msg = (data && data.error) ? String(data.error) : `HTTP ${resp.status}`;
          appendLine(pane, `\x1b[31merror: ${msg}\x1b[0m`);
          pane.exitCode = 1;
          updateOutputCard(pane, cmd, `error: ${msg}`, 1);
          render();
          return;
        }
        if (data.cwd) {
          pane.cwd = formatCwdDisplay(data.cwd);
        }
        const out = String(data.output ?? "").replace(/\n$/, "");
        if (out.length > 0) {
          for (const ln of out.split("\n")) {
            appendLine(pane, ln);
          }
        }
        const code = Number.isFinite(Number(data.exit_code)) ? Number(data.exit_code) : 0;
        if (data.timed_out) {
          appendLine(pane, "\x1b[31m[command timed out after 10s]\x1b[0m");
        }
        pane.exitCode = code;
        updateOutputCard(pane, cmd, out, code);
        render();
      })
      .catch((err) => {
        pane.running = false;
        const msg = err && err.message ? err.message : "network_error";
        appendLine(pane, `\x1b[31merror: ${msg}\x1b[0m`);
        pane.exitCode = 1;
        updateOutputCard(pane, cmd, `error: ${msg}`, 1);
        render();
      });

  const executeOne = async () => {
    appendLine(pane, `\x1b[90m${pane.cwd} $\x1b[0m ${rawCmd}`);
    pane.running = true;
    render();
    if (isHostExecPreferred(pane)) {
      await runHostExecFallback();
      return;
    }
    try {
      const res = await executeDuskCommand(pane, rawCmd);
      if (!res) {
        await runHostExecFallback();
        return;
      }
      pane.running = false;
      if (res.cwd) pane.cwd = res.cwd;
      const outText = res.stdout.replace(/\n$/, "");
      const errText = res.stderr.replace(/\n$/, "");
      if (outText.length > 0) {
        for (const ln of outText.split("\n")) {
          appendLine(pane, ln);
        }
      }
      if (errText.length > 0) {
        for (const ln of errText.split("\n")) {
          appendLine(pane, `\x1b[31m${ln}\x1b[0m`);
        }
      }
      const combined = errText
        ? (outText ? `${outText}\n${errText}` : errText)
        : outText;
      pane.exitCode = res.code;
      updateOutputCard(pane, cmd, combined, res.code);
      render();
    } catch (err) {
      pane.running = false;
      const msg = err && err.message ? err.message : "dusk_shell_error";
      appendLine(pane, `\x1b[31merror: ${msg}\x1b[0m`);
      pane.exitCode = 1;
      updateOutputCard(pane, cmd, `error: ${msg}`, 1);
      render();
    }
  };

  pane.cmdChain = (pane.cmdChain || Promise.resolve()).then(executeOne, executeOne);
}

function addNewGroup(opts = {}) {
  const pane = createPaneState("bash");
  const group = { anchorId: pane.id, title: pane.title, panes: [pane] };
  state.groups.push(group);
  state.activeGroupId = group.anchorId;
  state.activePaneId = pane.id;
  transport.sendTerm(TERM_OP_CREATE, pane.id);
  if (!opts.silent) {
    dispatchTermJs2Wasm(J2W_TERM_NODE.tabCreate, J2W_EV_CLICK, {
      groupId: group.anchorId,
      paneId: pane.id
    });
  }
  render();
  if (!opts.skipEagerDusk && !isHostExecPreferred(pane)) {
    resolveDuskShell(pane)
      .then((sh) => {
        if (!sh || typeof sh.getCwd !== "function") return;
        const resolvedCwd = formatCwdDisplay(sh.getCwd());
        if (pane.cwd !== resolvedCwd) {
          pane.cwd = resolvedCwd;
          render();
        }
      })
      .catch(() => {});
  }
}

function splitGroup(group) {
  if (!group) return;
  const pane = createPaneState("bash", group.panes[0]?.cwd || getInitialTerminalCwd());
  group.panes.push(pane);
  state.activeGroupId = group.anchorId;
  state.activePaneId = pane.id;
  transport.sendTerm(TERM_OP_SPLIT, pane.id);
  dispatchTermJs2Wasm(J2W_TERM_NODE.tabCreate, J2W_EV_CLICK, {
    groupId: group.anchorId,
    paneId: pane.id,
    split: true
  });
  render();
  if (!isHostExecPreferred(pane)) {
    resolveDuskShell(pane).catch(() => {});
  }
}

function killGroup(group) {
  if (!group) return;
  for (const p of group.panes) transport.sendTerm(TERM_OP_CLOSE, p.id);
  state.groups = state.groups.filter((g) => g.anchorId !== group.anchorId);
  const next = state.groups[0] || null;
  state.activeGroupId = next ? next.anchorId : null;
  state.activePaneId = next ? next.panes[0].id : null;
  render();
}

function renderSidebar() {
  const showSidebar = state.groups.length >= 2; /* Verbatim SCe v=x.length>=2 */
  els.sidebar.classList.toggle("csg-term-hidden", !showSidebar);
  els.activeShellDropdown.classList.toggle("csg-term-hidden", showSidebar || state.groups.length === 0);

  els.sidebarList.textContent = "";
  for (const g of state.groups) {
    const active = g.anchorId === state.activeGroupId;
    const row = document.createElement("div");
    row.id = `bottom-terminal-panel-row-${g.anchorId}`;
    row.dataset.testid = `bottom-terminal-panel-row-${g.anchorId}`;
    row.className = `group flex items-center gap-1.5 mx-1.5 px-2 h-7 shrink-0 rounded-md select-none ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`;

    const labelBtn = document.createElement("button");
    labelBtn.type = "button";
    labelBtn.className = "flex-1 min-w-0 flex items-center gap-1.5 text-left truncate cursor-pointer bg-transparent border-0 p-0 text-inherit font-inherit focus:outline-none text-sm";
    labelBtn.textContent = g.panes.length > 1 ? `${g.title} (${g.panes.length})` : g.title;
    labelBtn.addEventListener("click", () => {
      state.activeGroupId = g.anchorId;
      state.activePaneId = g.panes[0].id;
      dispatchTermJs2Wasm(J2W_TERM_NODE.tabSwitch, J2W_EV_CLICK, {
        groupId: g.anchorId,
        paneId: g.panes[0].id
      });
      render();
    });

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0";

    const splitBtn = document.createElement("button");
    splitBtn.type = "button";
    splitBtn.title = "Split Terminal";
    splitBtn.setAttribute("aria-label", "Split Terminal");
    splitBtn.dataset.testid = `bottom-terminal-panel-split-${g.anchorId}`;
    splitBtn.className = "flex items-center justify-center w-5 h-5 rounded shrink-0 border-none bg-transparent cursor-pointer text-muted-foreground hover:text-foreground";
    splitBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg>';
    splitBtn.addEventListener("click", (ev) => { ev.stopPropagation(); splitGroup(g); });

    const killBtn = document.createElement("button");
    killBtn.type = "button";
    killBtn.title = "Kill Terminal";
    killBtn.setAttribute("aria-label", "Kill Terminal");
    killBtn.dataset.testid = `bottom-terminal-panel-kill-${g.anchorId}`;
    killBtn.className = "flex items-center justify-center w-5 h-5 rounded shrink-0 border-none bg-transparent cursor-pointer text-muted-foreground hover:text-foreground";
    killBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';
    killBtn.addEventListener("click", (ev) => { ev.stopPropagation(); killGroup(g); });

    actionsWrap.append(splitBtn, killBtn);
    row.append(labelBtn, actionsWrap);
    els.sidebarList.appendChild(row);
  }
}

function render() {
  const group = getActiveGroup();
  const showStarting = !group && state.initializing;
  if (els.panelStarting) els.panelStarting.classList.toggle("csg-term-hidden", !showStarting);
  els.emptyState.classList.toggle("csg-term-hidden", !!group || showStarting);
  renderSidebar();
  els.splitContainer.textContent = "";

  if (!group) {
    els.panelCwdPill.textContent = "";
    els.panelExitBadge.textContent = "";
    return;
  }

  els.activeShellLabel.textContent = group.panes.length > 1 ? `${group.title} (${group.panes.length})` : group.title;
  const activePane = group.panes.find((p) => p.id === state.activePaneId) || group.panes[0];
  els.panelCwdPill.textContent = activePane.cwd;
  els.panelCwdPill.title = `Working directory: ${activePane.cwd}`;
  if (els.panelStarting) els.panelStarting.classList.toggle("csg-term-hidden", true);
  if (activePane.exitCode === null) {
    els.panelExitBadge.textContent = "";
  } else {
    els.panelExitBadge.textContent = `exit ${activePane.exitCode}`;
    els.panelExitBadge.className = activePane.exitCode === 0
      ? "ml-2 shrink-0 whitespace-nowrap text-xs font-mono text-muted-foreground"
      : "ml-2 shrink-0 whitespace-nowrap text-xs font-mono text-error";
  }

  const isSplit = group.panes.length > 1;
  if (els.splitContainer.dataset) els.splitContainer.dataset.split = isSplit ? "true" : "false";
  group.panes.forEach((pane, idx) => {
    if (idx > 0) {
      const divider = document.createElement("div");
      divider.id = `terminal-split-divider-${idx - 1}`;
      divider.dataset.testid = `terminal-split-divider-${idx - 1}`;
      divider.setAttribute("role", "separator");
      divider.setAttribute("aria-orientation", "vertical");
      divider.setAttribute("aria-label", "Resize split terminal");
      divider.className = "csg-term-split-divider relative w-px shrink-0 cursor-col-resize bg-border hover:bg-primary/60 active:bg-primary transition-colors";
      divider.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        const leftPane = divider.previousElementSibling;
        const rightPane = divider.nextElementSibling;
        if (!leftPane || !rightPane) return;
        ev.preventDefault();
        try { divider.setPointerCapture(ev.pointerId); } catch {}
        const startX = ev.clientX;
        const leftStart = leftPane.getBoundingClientRect().width;
        const rightStart = rightPane.getBoundingClientRect().width;
        const total = Math.max(240, leftStart + rightStart);
        const minPane = 120;
        const onMove = (m) => {
          const dx = m.clientX - startX;
          const nextLeft = Math.max(minPane, Math.min(total - minPane, leftStart + dx));
          const pct = (nextLeft / total) * 100;
          leftPane.style.flex = `0 0 ${pct}%`;
          rightPane.style.flex = `1 1 0%`;
        };
        const onUp = () => {
          divider.removeEventListener("pointermove", onMove);
          divider.removeEventListener("pointerup", onUp);
          divider.removeEventListener("pointercancel", onUp);
        };
        divider.addEventListener("pointermove", onMove);
        divider.addEventListener("pointerup", onUp);
        divider.addEventListener("pointercancel", onUp);
      });
      els.splitContainer.appendChild(divider);
    }

    const isFocused = pane.id === activePane.id;
    const paneEl = document.createElement("div");
    paneEl.id = `terminal-pane-${pane.id}`;
    paneEl.dataset.testid = `terminal-pane-${pane.id}`;
    paneEl.dataset.termId = String(pane.id);
    paneEl.dataset.active = isFocused ? "true" : "false";
    paneEl.className = "relative min-w-0 h-full overflow-hidden flex-1 xterm";

    const viewport = document.createElement("div");
    if (idx === 0) {
      viewport.id = "terminal-scrollback-viewport";
      viewport.dataset.testid = "terminal-scrollback-viewport";
    }
    viewport.className = "xterm-viewport";
    const screen = document.createElement("div");
    screen.className = "xterm-screen";

    for (const ln of pane.lines) {
      screen.appendChild(renderAnsiLine(ln));
    }

    const promptForm = document.createElement("form");
    promptForm.className = "csg-term-prompt-row";
    const cwdSpan = document.createElement("span");
    if (idx === 0) {
      cwdSpan.id = "terminal-prompt";
      cwdSpan.dataset.testid = "terminal-prompt";
    }
    cwdSpan.className = "csg-term-prompt shrink-0 text-muted-foreground";
    cwdSpan.textContent = `${pane.cwd} $`;

    const input = document.createElement("input");
    if (idx === 0) {
      input.id = "terminal-command-input";
      input.dataset.testid = "terminal-command-input";
    }
    input.type = "text";
    input.className = "csg-term-input";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.value = pane.draft || "";
    input.setAttribute("aria-label", `Terminal command input (${pane.title})`);
    input.addEventListener("focus", () => {
      if (state.activePaneId !== pane.id) {
        state.activePaneId = pane.id;
        els.panelCwdPill.textContent = pane.cwd;
        els.panelCwdPill.title = `Working directory: ${pane.cwd}`;
        if (pane.exitCode === null) {
          els.panelExitBadge.textContent = "";
        } else {
          els.panelExitBadge.textContent = `exit ${pane.exitCode}`;
          els.panelExitBadge.className = pane.exitCode === 0
            ? "ml-2 shrink-0 whitespace-nowrap text-xs font-mono text-muted-foreground"
            : "ml-2 shrink-0 whitespace-nowrap text-xs font-mono text-error";
        }
        for (const el of els.splitContainer.querySelectorAll(".xterm[data-term-id]")) {
          el.dataset.active = el.dataset.termId === String(pane.id) ? "true" : "false";
        }
        dispatchTermJs2Wasm(J2W_TERM_NODE.tabSwitch, J2W_EV_CLICK, {
          groupId: group.anchorId,
          paneId: pane.id
        });
      }
    });
    input.addEventListener("paste", (ev) => {
      const text = ev.clipboardData?.getData("text/plain");
      if (!text || !/[\r\n]/.test(text)) return;
      ev.preventDefault();
      const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      const lines = normalized.split("\n");
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const firstLine = input.value.slice(0, start) + lines[0];
      const tail = input.value.slice(end);
      const lastIdx = lines.length - 1;
      for (let i = 0; i < lastIdx; i++) {
        const lineCmd = i === 0 ? firstLine : lines[i];
        if (lineCmd.trim()) runCommand(pane, lineCmd);
      }
      const nextVal = lines[lastIdx] + tail;
      input.value = nextVal;
      pane.draft = nextVal;
    });
    input.addEventListener("input", () => {
      pane.draft = input.value;
    });
    promptForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = input.value;
      input.value = "";
      pane.draft = "";
      runCommand(pane, v);
    });
    input.addEventListener("keydown", (ev) => {
      const keyLower = String(ev.key || "").toLowerCase();
      if (ev.key === "Enter") {
        ev.preventDefault();
        const v = input.value;
        input.value = "";
        pane.draft = "";
        runCommand(pane, v);
      } else if (ev.ctrlKey && !ev.shiftKey && keyLower === "l") {
        ev.preventDefault();
        pane.lines = [];
        transport.sendTerm(TERM_OP_CLEAR, pane.id);
        dispatchTermJs2Wasm(J2W_TERM_NODE.clear, J2W_EV_CLICK, {
          termId: pane.id,
          source: "shortcut"
        });
        render();
      } else if (ev.ctrlKey && !ev.shiftKey && keyLower === "c") {
        const selected = window.getSelection()?.toString() || "";
        if (selected) {
          copyTerminalSelection(selected);
          return;
        }
        ev.preventDefault();
        const cur = input.value;
        input.value = "";
        interruptPane(pane, cur);
        render();
      } else if (ev.ctrlKey && ev.shiftKey && keyLower === "c") {
        const copied = copyTerminalSelection();
        if (copied) ev.preventDefault();
      } else if (ev.ctrlKey && ev.shiftKey && keyLower === "v") {
        if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
          ev.preventDefault();
          navigator.clipboard.readText().then((txt) => {
            if (!txt) return;
            const start = input.selectionStart ?? input.value.length;
            const end = input.selectionEnd ?? input.value.length;
            const clean = txt.replace(/\r?\n/g, " ");
            input.value = input.value.slice(0, start) + clean + input.value.slice(end);
            pane.draft = input.value;
          }).catch(() => {});
        }
      } else if (ev.key === "Tab" && pane.duskShell && typeof pane.duskShell.complete === "function") {
        ev.preventDefault();
        const cur = input.value;
        Promise.resolve(pane.duskShell.complete(cur))
          .then((comp) => {
            if (!comp || !Array.isArray(comp.matches) || comp.matches.length === 0) return;
            if (comp.matches.length === 1) {
              const replacement = comp.matches[0].value;
              input.value = cur.slice(0, comp.start) + replacement;
              pane.draft = input.value;
            } else {
              appendLine(pane, `\x1b[90m${pane.cwd} $\x1b[0m ${cur}`);
              appendLine(pane, comp.matches.map((m) => m.value).join("  "));
              pane.draft = cur;
              render();
            }
          })
          .catch(() => {});
      } else if (ev.key === "ArrowUp" && pane.history.length > 0) {
        ev.preventDefault();
        pane.historyIdx = Math.max(0, pane.historyIdx - 1);
        input.value = pane.history[pane.historyIdx] || "";
        pane.draft = input.value;
      } else if (ev.key === "ArrowDown" && pane.history.length > 0) {
        ev.preventDefault();
        pane.historyIdx = Math.min(pane.history.length, pane.historyIdx + 1);
        input.value = pane.history[pane.historyIdx] || "";
        pane.draft = input.value;
      }
    });

    promptForm.append(cwdSpan, input);
    screen.appendChild(promptForm);
    viewport.appendChild(screen);

    if (idx === 0) {
      const activeWrap = document.createElement("div");
      activeWrap.id = "terminal-active";
      activeWrap.dataset.testid = "terminal-active";
      activeWrap.className = "w-full h-full relative";

      const pwAlert = document.createElement("div");
      pwAlert.id = "terminal-password-prompt-blocked";
      pwAlert.dataset.testid = "terminal-password-prompt-blocked";
      pwAlert.setAttribute("role", "alert");
      pwAlert.className = `absolute inset-x-3 top-2 z-20 rounded-lg border border-amber-500/40 bg-card p-3 shadow-lg flex flex-col gap-2 text-sm text-foreground ${pane.passwordBlocked ? "" : "csg-term-hidden"}`;
      pwAlert.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          ev.stopPropagation();
          pane.passwordBlocked = false;
          render();
        }
      });

      const pwHeader = document.createElement("div");
      pwHeader.className = "flex items-start gap-2";

      const pwIcon = document.createElement("span");
      pwIcon.className = "text-amber-500 shrink-0 mt-0.5 font-semibold";
      pwIcon.setAttribute("aria-hidden", "true");
      pwIcon.textContent = "!";

      const pwTextCol = document.createElement("div");
      pwTextCol.className = "flex-1 min-w-0 flex flex-col gap-1";

      const pwTitle = document.createElement("div");
      pwTitle.className = "font-semibold text-foreground";
      pwTitle.textContent = "Password Prompt Blocked";

      const pwBody = document.createElement("p");
      pwBody.className = "text-muted-foreground leading-relaxed m-0";
      pwBody.textContent = "Entering your corp password in the web terminal triggers a Chrome Password Alert (Watchword) forced password reset, so this prompt was automatically cancelled.";

      pwTextCol.append(pwTitle, pwBody);
      pwHeader.append(pwIcon, pwTextCol);
      pwAlert.appendChild(pwHeader);

      const pwBtnRow = document.createElement("div");
      pwBtnRow.className = "flex flex-wrap items-center gap-2";

      const allowBtn = document.createElement("button");
      allowBtn.type = "button";
      allowBtn.id = "terminal-allow-non-corp-password";
      allowBtn.dataset.testid = "terminal-allow-non-corp-password";
      allowBtn.className = "px-2.5 py-1 rounded-md bg-secondary text-foreground text-sm cursor-pointer border-0";
      allowBtn.textContent = "Allow Next Non-Corp Prompt";
      allowBtn.addEventListener("click", () => {
        pane.allowNextPasswordPrompt = true;
        pane.passwordBlocked = false;
        render();
      });

      const dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.id = "terminal-dismiss-password-warning";
      dismissBtn.dataset.testid = "terminal-dismiss-password-warning";
      dismissBtn.className = "px-2.5 py-1 rounded-md text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-0 bg-transparent";
      dismissBtn.textContent = "Dismiss";
      dismissBtn.addEventListener("click", () => {
        pane.passwordBlocked = false;
        render();
      });

      pwBtnRow.append(allowBtn, dismissBtn);
      pwAlert.appendChild(pwBtnRow);
      activeWrap.append(viewport, pwAlert);
      paneEl.appendChild(activeWrap);
    } else {
      paneEl.appendChild(viewport);
    }

    paneEl.addEventListener("click", () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) input.focus();
    });

    els.splitContainer.appendChild(paneEl);
    viewport.scrollTop = viewport.scrollHeight;
    if (isFocused) setTimeout(() => input.focus(), 0);
  });

  /* Keep hidden secondary split divider + pane placeholder in DOM only when not split, so C/JS node sets match 1:1 */
  if (!isSplit) {
    const hiddenDiv = document.createElement("div");
    hiddenDiv.id = "terminal-split-divider-0";
    hiddenDiv.dataset.testid = "terminal-split-divider-0";
    hiddenDiv.className = "csg-term-hidden";
    const hiddenPane = document.createElement("div");
    hiddenPane.id = "terminal-pane-1";
    hiddenPane.dataset.testid = "terminal-pane-1";
    hiddenPane.className = "csg-term-hidden";
    els.splitContainer.append(hiddenDiv, hiddenPane);
  }
}

/* --- Controls wiring --- */
function setActiveShellMenuOpen(open) {
  if (!els.activeShellMenu) return;
  els.activeShellMenu.classList.toggle("open", Boolean(open));
  if (els.activeShellBtn) {
    els.activeShellBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
}

els.activeShellBtn?.addEventListener("click", () => {
  const nextOpen = !els.activeShellMenu.classList.contains("open");
  setActiveShellMenuOpen(nextOpen);
});
document.addEventListener("click", (ev) => {
  if (els.activeShellDropdown && !els.activeShellDropdown.contains(ev.target)) {
    setActiveShellMenuOpen(false);
  }
  if (els.selPopup && !els.selPopup.classList.contains("csg-term-hidden") && !els.selPopup.contains(ev.target)) {
    const sel = window.getSelection?.()?.toString().trim() || "";
    if (!sel) els.selPopup.classList.add("csg-term-hidden");
  }
});
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  if (els.activeShellMenu && els.activeShellMenu.classList.contains("open")) {
    setActiveShellMenuOpen(false);
    els.activeShellBtn?.focus?.();
  }
  if (els.selPopup && !els.selPopup.classList.contains("csg-term-hidden")) {
    els.selPopup.classList.add("csg-term-hidden");
  }
});
els.menuSplitBtn?.addEventListener("click", () => {
  setActiveShellMenuOpen(false);
  splitGroup(getActiveGroup());
});
els.menuKillBtn?.addEventListener("click", () => {
  setActiveShellMenuOpen(false);
  killGroup(getActiveGroup());
});
els.btnNew?.addEventListener("click", () => addNewGroup());
els.btnEmptyNew?.addEventListener("click", () => addNewGroup());
els.btnClose?.addEventListener("click", () => {
  setActiveShellMenuOpen(false);
  els.selPopup?.classList.add("csg-term-hidden");
  els.panel.classList.add("csg-term-hidden");
  relayResultToShell("csg:terminal-close-panel", { action: "close_panel" });
});

/* Verbatim BId/RQd copy button feedback (1000ms check state) */
els.cardCopyBtn?.addEventListener("click", () => {
  const cmd = els.cardCommand.textContent || "";
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(cmd).catch(() => {});
  els.cardCopyBtn.title = "Copied!";
  setTimeout(() => { els.cardCopyBtn.title = "Copy Command"; }, 1000);
});

/* Verbatim $Be vertical resize drag (clamped [160px, 70vh]) */
els.resizeHandle?.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 0) return;
  ev.preventDefault();
  els.resizeHandle.setPointerCapture(ev.pointerId);
  const startY = ev.clientY;
  const startH = els.panel.getBoundingClientRect().height;
  const onMove = (m) => {
    state.panelHeight = clampHeight(startH + startY - m.clientY);
    els.panel.style.height = `${state.panelHeight}px`;
  };
  const onUp = () => {
    els.resizeHandle.removeEventListener("pointermove", onMove);
    els.resizeHandle.removeEventListener("pointerup", onUp);
    els.resizeHandle.removeEventListener("pointercancel", onUp);
  };
  els.resizeHandle.addEventListener("pointermove", onMove);
  els.resizeHandle.addEventListener("pointerup", onUp);
  els.resizeHandle.addEventListener("pointercancel", onUp);
});

/* Verbatim jCe @11750562 selection popup: Quote and Side Question only (Copy via Ctrl+Shift+C / Ctrl+C) */
els.splitContainer?.addEventListener("mouseup", (ev) => {
  const sel = window.getSelection();
  const txt = sel ? sel.toString().trim() : "";
  if (!txt) {
    els.selPopup.classList.add("csg-term-hidden");
    return;
  }
  const anchorEl = els.selPopup.offsetParent || els.panel;
  const rect = anchorEl.getBoundingClientRect();
  els.selPopup.classList.remove("csg-term-hidden");
  const popW = els.selPopup.offsetWidth || 220;
  const popH = els.selPopup.offsetHeight || 30;
  const maxLeft = Math.max(8, rect.width - popW - 8);
  const maxTop = Math.max(8, rect.height - popH - 8);
  els.selPopup.style.left = `${Math.max(8, Math.min(ev.clientX - rect.left, maxLeft))}px`;
  els.selPopup.style.top = `${Math.max(8, Math.min(ev.clientY - rect.top - popH - 6, maxTop))}px`;
});

/* Preserve text selection when clicking Quote / Side Question buttons */
els.selPopup?.addEventListener("mousedown", (ev) => {
  ev.preventDefault();
});

els.btnSelQuote?.addEventListener("click", () => {
  const pane = getPaneById(state.activePaneId);
  const txt = window.getSelection()?.toString() || "";
  window.dispatchEvent(new CustomEvent("csg:terminal-quote", {
    detail: { text: txt, cwd: pane?.cwd || "", termId: pane?.id ?? 0 }
  }));
  els.selPopup.classList.add("csg-term-hidden");
});

els.btnSelSideQ?.addEventListener("click", () => {
  const pane = getPaneById(state.activePaneId);
  const txt = window.getSelection()?.toString() || "";
  window.dispatchEvent(new CustomEvent("csg:terminal-side-question", {
    detail: { text: txt, cwd: pane?.cwd || "", termId: pane?.id ?? 0 }
  }));
  els.selPopup.classList.add("csg-term-hidden");
});

/* Shell CustomEvent bridge: listen for quote, side-question, and open-artifact events */
function relayResultToShell(resultEvent, payload) {
  if (typeof window === "undefined") return;
  if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent(resultEvent, { detail: payload }));
  }
  if (window.parent && window.parent !== window && typeof window.parent.postMessage === "function") {
    try {
      window.parent.postMessage({ type: resultEvent, detail: payload }, "*");
    } catch {}
  }
}

export function handleTerminalBridgeEvent(kind, detail = {}) {
  const pane = getPaneById(state.activePaneId) || getActiveGroup()?.panes[0] || null;
  const cwd = detail.cwd || pane?.cwd || getInitialTerminalCwd();
  const termId = detail.termId ?? pane?.id ?? 0;

  if (kind === "quote") {
    const rawText = String(detail.text || copyTerminalSelection() || "").trim();
    const formatted = rawText ? `\`\`\`\n${rawText}\n\`\`\`` : "";
    const payload = { ok: Boolean(rawText), action: "quote", text: rawText, formatted, cwd, termId };
    relayResultToShell("csg:terminal-quote-result", payload);
    return payload;
  }
  if (kind === "side-question") {
    const rawText = String(detail.text || copyTerminalSelection() || "").trim();
    const payload = { ok: Boolean(rawText), action: "side-question", text: rawText, cwd, termId };
    relayResultToShell("csg:terminal-side-question-result", payload);
    return payload;
  }
  if (kind === "open-artifact") {
    const uri = String(detail.uri || detail.path || detail.id || "").trim();
    const line = Number.isFinite(Number(detail.line)) ? Number(detail.line) : null;
    const payload = { ok: Boolean(uri), action: "open-artifact", id: detail.id || uri, uri, line, cwd, termId };
    relayResultToShell("csg:terminal-open-artifact-result", payload);
    return payload;
  }
  return { ok: false, action: kind };
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function" && !window.__csgTermBridgeBound) {
  window.__csgTermBridgeBound = true;
  window.addEventListener("csg:terminal-quote", (ev) => {
    handleTerminalBridgeEvent("quote", ev?.detail || {});
  });
  window.addEventListener("csg:terminal-side-question", (ev) => {
    handleTerminalBridgeEvent("side-question", ev?.detail || {});
  });
  window.addEventListener("csg:terminal-open-artifact", (ev) => {
    handleTerminalBridgeEvent("open-artifact", ev?.detail || {});
  });
}

/* /terminal-standalone route hydration (terminal-0006, main.js rLe @12212831) */
export function resolveStandaloneRoute(locationLike = window.location) {
  const pathname = String(locationLike?.pathname || "");
  const params = new URLSearchParams(locationLike?.search || "");
  const isStandalone = pathname.endsWith("/terminal-standalone") || params.get("route") === "/terminal-standalone";
  if (!isStandalone) return null;
  const conversationId = params.get("conversationId") || "";
  const stepIndex = Number(params.get("stepIndex"));
  if (!conversationId) return { error: "conversationId is required" };
  if (Number.isNaN(stepIndex)) return { error: "stepIndex is required" };
  return { route: "/terminal-standalone", conversationId, stepIndex };
}

function syncThemeFromParent() {
  try {
    if (typeof window === "undefined" || !window.parent || window.parent === window) return;
    const pDoc = window.parent.document;
    if (!pDoc || !pDoc.documentElement) return;
    const tokens = [
      "--background",
      "--foreground",
      "--primary",
      "--primary-foreground",
      "--secondary",
      "--secondary-foreground",
      "--muted",
      "--muted-foreground",
      "--border",
      "--card",
      "--card-border",
      "--sidebar",
      "--shell",
      "--shell-canvas",
      "--link",
      "--error",
      "--success",
      "--warning"
    ];
    const apply = () => {
      try {
        const pRootCs = window.parent.getComputedStyle(pDoc.documentElement);
        const pBodyCs = pDoc.body ? window.parent.getComputedStyle(pDoc.body) : null;
        const isNonOpaqueColor = (v) => {
          if (!v) return true;
          const s = v.toLowerCase().trim();
          if (s === "transparent") return true;
          const rgbaM = s.match(/rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/);
          if (rgbaM && parseFloat(rgbaM[1]) < 0.99) return true;
          const slashM = s.match(/\/\s*([\d.]+)(%?)\s*\)/);
          if (slashM) {
            const a = parseFloat(slashM[1]);
            if (slashM[2] === "%" ? a < 99 : a < 0.99) return true;
          }
          return false;
        };
        for (const tok of tokens) {
          const val = (pBodyCs?.getPropertyValue(tok) || pRootCs?.getPropertyValue(tok) || "").trim();
          if (!val) continue;
          if (tok === "--background" && isNonOpaqueColor(val)) {
            const canvasVal = (pBodyCs?.getPropertyValue("--shell-canvas") || pRootCs?.getPropertyValue("--shell-canvas") || "").trim();
            const cardVal = (pBodyCs?.getPropertyValue("--card") || pRootCs?.getPropertyValue("--card") || "").trim();
            const opaqueBg = !isNonOpaqueColor(canvasVal)
              ? canvasVal
              : !isNonOpaqueColor(cardVal)
                ? cardVal
                : "#0b0b0f";
            document.documentElement.style.setProperty("--background", opaqueBg);
            continue;
          }
          document.documentElement.style.setProperty(tok, val);
        }
        const themeName =
          pDoc.body?.getAttribute("data-agy-theme") ||
          pDoc.documentElement.getAttribute("data-agy-theme") ||
          "";
        if (themeName) {
          document.documentElement.setAttribute("data-agy-theme", themeName);
          if (document.body) document.body.setAttribute("data-agy-theme", themeName);
        }
        const colorScheme = (pBodyCs?.colorScheme || pRootCs?.colorScheme || "").trim();
        if (colorScheme) {
          document.documentElement.style.colorScheme = colorScheme;
          if (document.body) document.body.style.colorScheme = colorScheme;
        }
      } catch {}
    };
    apply();
    if (typeof MutationObserver !== "undefined" && !window.__csgTermThemeObs) {
      const obs = new MutationObserver(apply);
      obs.observe(pDoc.documentElement, { attributes: true, attributeFilter: ["data-agy-theme", "class", "style"] });
      if (pDoc.body) {
        obs.observe(pDoc.body, { attributes: true, attributeFilter: ["data-agy-theme", "class", "style"] });
      }
      window.__csgTermThemeObs = obs;
    }
  } catch {}
}

/* Boot: install window.ide / window.wsl bridges, resolve /terminal-standalone, and mount shell */
installTerminalHostBridges(globalThis);
if (els.panel && els.splitContainer) {
  syncThemeFromParent();
  const standalone = resolveStandaloneRoute(window.location);
  if (standalone && els.standaloneView) {
    els.standaloneView.classList.remove("csg-term-hidden");
    els.standaloneView.dataset.conversationId = standalone.conversationId || "";
    els.standaloneView.dataset.stepIndex = standalone.stepIndex !== undefined ? String(standalone.stepIndex) : "";
  }
  if (els.panel) mountTerminalSurfaceAB(els.panel);
  addNewGroup({ silent: true });
  const initialPane = getActiveGroup()?.panes[0];
  if (initialPane && !isHostExecPreferred(initialPane)) {
    resolveDuskShell(initialPane)
      .then((sh) => {
        if (!sh || typeof sh.getCwd !== "function") return;
        const resolvedCwd = formatCwdDisplay(sh.getCwd());
        if (initialPane.cwd !== resolvedCwd) {
          initialPane.cwd = resolvedCwd;
          render();
        }
      })
      .catch(() => {});
  }
  els.splitContainer.addEventListener("click", (ev) => {
    const sel = window.getSelection?.()?.toString() || "";
    if (sel) return;
    const t = ev.target;
    if (t && typeof t.closest === "function" && t.closest("button, a, input, textarea, [role='alert']")) return;
    const paneEl = t && typeof t.closest === "function" ? t.closest("[data-term-id], .xterm, .csg-term-pane") : null;
    const input = paneEl?.querySelector?.(".csg-term-input") || els.splitContainer.querySelector(".csg-term-input");
    input?.focus?.();
  });
  els.splitContainer.querySelector(".csg-term-input")?.focus?.();
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", (ev) => {
      if (!ev || ev.key === "csg.firejail.selection.v1" || ev.key === "csg.firejail.profiles.v1" || ev.key === null) {
        syncFirejailPolicyAllPanes();
      }
    });
    window.addEventListener("csg:firejail-changed", syncFirejailPolicyAllPanes);
    try {
      if (window.parent && window.parent !== window && typeof window.parent.addEventListener === "function") {
        window.parent.addEventListener("csg:firejail-changed", syncFirejailPolicyAllPanes);
      }
    } catch {}
  }
  if (typeof ResizeObserver !== "undefined" && els.splitContainer) {
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        const viewports = els.splitContainer.querySelectorAll(".xterm-viewport");
        for (const vp of viewports) {
          const nearBottom = vp.scrollHeight - vp.scrollTop - vp.clientHeight <= 48;
          if (nearBottom) vp.scrollTop = vp.scrollHeight;
        }
      });
    });
    ro.observe(els.splitContainer);
  }
  const serverUrl = new URLSearchParams(window.location.search).get("server");
  transport.connect(serverUrl);
}
