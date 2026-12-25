/*
 * CantSeeGravity WebAssembly DOM + Web Transport runtime.
 * Applies binary VDOM patches emitted by C11 (src/web/csg_vdom.c),
 * routes DOM events back to WASM, and bridges C transport frames over
 * WebTransport, WebRTC DataChannel, or WebSocket binary frames.
 */

const OP_CREATE_ELEM = 0x01;
const OP_SET_TEXT    = 0x02;
const OP_SET_ATTR    = 0x03;
const OP_REMOVE_ATTR = 0x04;
const OP_SET_STYLE   = 0x05;
const OP_REMOVE_NODE = 0x06;
const OP_CLEAR_ROOT  = 0x07;

const EV_CLICK  = 1;
const EV_INPUT  = 2;
const EV_SUBMIT = 3;

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export function decodePatchStream(bytes) {
  const ops = [];
  let off = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (off < bytes.byteLength) {
    const op = bytes[off++];
    if (op === OP_CREATE_ELEM) {
      const id = view.getUint16(off); off += 2;
      const parentId = view.getUint16(off); off += 2;
      const tagLen = bytes[off++];
      const tag = textDecoder.decode(bytes.subarray(off, off + tagLen));
      off += tagLen;
      ops.push({ op, id, parentId, tag });
    } else if (op === OP_SET_TEXT) {
      const id = view.getUint16(off); off += 2;
      const len = view.getUint16(off); off += 2;
      const text = textDecoder.decode(bytes.subarray(off, off + len));
      off += len;
      ops.push({ op, id, text });
    } else if (op === OP_SET_ATTR) {
      const id = view.getUint16(off); off += 2;
      const klen = bytes[off++];
      const key = textDecoder.decode(bytes.subarray(off, off + klen));
      off += klen;
      const vlen = view.getUint16(off); off += 2;
      const val = textDecoder.decode(bytes.subarray(off, off + vlen));
      off += vlen;
      ops.push({ op, id, key, val });
    } else if (op === OP_REMOVE_ATTR) {
      const id = view.getUint16(off); off += 2;
      const klen = bytes[off++];
      const key = textDecoder.decode(bytes.subarray(off, off + klen));
      off += klen;
      ops.push({ op, id, key });
    } else if (op === OP_SET_STYLE) {
      const id = view.getUint16(off); off += 2;
      const plen = bytes[off++];
      const prop = textDecoder.decode(bytes.subarray(off, off + plen));
      off += plen;
      const vlen = bytes[off++];
      const val = textDecoder.decode(bytes.subarray(off, off + vlen));
      off += vlen;
      ops.push({ op, id, prop, val });
    } else if (op === OP_REMOVE_NODE) {
      const id = view.getUint16(off); off += 2;
      ops.push({ op, id });
    } else if (op === OP_CLEAR_ROOT) {
      ops.push({ op });
    } else {
      throw new Error(`Unknown VDOM patch opcode: 0x${op.toString(16)}`);
    }
  }
  return ops;
}

export class CsgWebRuntime {
  constructor(instance, rootEl) {
    this.exports = instance.exports;
    this.memory = instance.exports.memory;
    this.rootEl = rootEl;
    this.nodes = new Map();
    this.transport = null;
  }

  getPatchBytes(len) {
    if (!len) return new Uint8Array(0);
    const ptr = this.exports.csg_wasm_patch_ptr();
    return new Uint8Array(this.memory.buffer, ptr, len).slice();
  }

  applyPatches(len) {
    if (!len || !this.rootEl) return 0;
    const ops = decodePatchStream(this.getPatchBytes(len));
    for (const item of ops) {
      if (item.op === OP_CREATE_ELEM) {
        const el = document.createElement(item.tag);
        el.dataset.csgId = String(item.id);
        el.addEventListener("click", () => this.dispatchEvent(item.id, EV_CLICK, ""));
        el.addEventListener("input", (ev) => this.dispatchEvent(item.id, EV_INPUT, ev.target.value || ""));
        el.addEventListener("submit", (ev) => {
          ev.preventDefault();
          this.dispatchEvent(item.id, EV_SUBMIT, "");
        });
        const parent = item.parentId === 0 ? this.rootEl : this.nodes.get(item.parentId);
        if (parent) parent.appendChild(el);
        this.nodes.set(item.id, el);
      } else if (item.op === OP_SET_TEXT) {
        const el = this.nodes.get(item.id);
        if (el) el.textContent = item.text;
      } else if (item.op === OP_SET_ATTR) {
        const el = this.nodes.get(item.id);
        if (el) {
          if (item.key === "value" && "value" in el) el.value = item.val;
          else el.setAttribute(item.key, item.val);
        }
      } else if (item.op === OP_REMOVE_ATTR) {
        const el = this.nodes.get(item.id);
        if (el) el.removeAttribute(item.key);
      } else if (item.op === OP_SET_STYLE) {
        const el = this.nodes.get(item.id);
        if (el) el.style.setProperty(item.prop, item.val);
      } else if (item.op === OP_REMOVE_NODE) {
        const el = this.nodes.get(item.id);
        if (el && el.parentNode) el.parentNode.removeChild(el);
        this.nodes.delete(item.id);
      } else if (item.op === OP_CLEAR_ROOT) {
        this.rootEl.textContent = "";
        this.nodes.clear();
      }
    }
    return ops.length;
  }

  dispatchEvent(nodeId, eventType, payloadStr) {
    const encoded = textEncoder.encode(payloadStr || "");
    const cap = this.exports.csg_wasm_scratch_cap();
    const len = Math.min(encoded.byteLength, cap);
    if (len > 0) {
      const ptr = this.exports.csg_wasm_scratch_ptr();
      new Uint8Array(this.memory.buffer, ptr, len).set(encoded.subarray(0, len));
    }
    const patchLen = this.exports.csg_wasm_dispatch_event(nodeId, eventType, len);
    this.applyPatches(patchLen);
    this.flushOutboundPackets();
  }

  pushInboundPacket(u8) {
    const cap = this.exports.csg_wasm_scratch_cap();
    if (u8.byteLength === 0 || u8.byteLength > cap) return;
    const ptr = this.exports.csg_wasm_scratch_ptr();
    new Uint8Array(this.memory.buffer, ptr, u8.byteLength).set(u8);
    this.exports.csg_wasm_net_rx(u8.byteLength);
  }

  flushOutboundPackets() {
    if (!this.transport) return;
    for (;;) {
      const len = this.exports.csg_wasm_net_tx_poll();
      if (!len) break;
      const ptr = this.exports.csg_wasm_scratch_ptr();
      const pkt = new Uint8Array(this.memory.buffer, ptr, len).slice();
      this.transport.send(pkt);
    }
  }

  async connect(url) {
    if (!url) return;
    if (typeof WebTransport !== "undefined" && url.startsWith("https://")) {
      const wt = new WebTransport(url);
      await wt.ready;
      const writer = wt.datagrams.writable.getWriter();
      this.transport = { send: (pkt) => writer.write(pkt) };
      const reader = wt.datagrams.readable.getReader();
      (async () => {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          this.pushInboundPacket(value);
          this.tick();
        }
      })();
    } else if (typeof WebSocket !== "undefined") {
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      this.transport = {
        send: (pkt) => {
          if (ws.readyState === WebSocket.OPEN) ws.send(pkt);
        }
      };
      ws.addEventListener("open", () => {
        this.exports.csg_wasm_net_connect(1);
        this.flushOutboundPackets();
      });
      ws.addEventListener("message", (ev) => {
        this.pushInboundPacket(new Uint8Array(ev.data));
        this.tick();
      });
    }
  }

  tick() {
    const now = Math.floor(performance.now());
    const patchLen = this.exports.csg_wasm_tick(now, 0.016);
    if (patchLen > 0) this.applyPatches(patchLen);
    this.flushOutboundPackets();
  }
}

export function createWasiImports() {
  const noop = () => 0;
  return {
    wasi_snapshot_preview1: {
      proc_exit: (code) => { throw new Error(`wasi proc_exit(${code})`); },
      fd_write: noop,
      fd_close: noop,
      fd_seek: noop,
      fd_read: noop,
      fd_fdstat_get: noop,
      environ_sizes_get: noop,
      environ_get: noop,
      args_sizes_get: noop,
      args_get: noop,
      clock_time_get: noop,
      random_get: noop
    }
  };
}

export const CSG_ROUTES = {
  "/auth": { panel: 7, kind: "auth" },
  "/files": { panel: 4, kind: "panel" },
  "/oauth-callback": { panel: 7, kind: "oauth-callback" },
  "/plugins": { panel: 2, kind: "panel", redirect: "/customizations" },
  "/plugins/": { panel: 2, kind: "panel", redirect: "/customizations" },
  "/plugins/browse": { panel: 2, kind: "panel", redirect: "/customizations" },
  "/plugins/installed": { panel: 2, kind: "panel", redirect: "/customizations/installed" },
  "/customizations": { panel: 2, kind: "panel" },
  "/customizations/installed": { panel: 2, kind: "panel" },
  "/settings": { panel: 7, kind: "modal" },
  "/settings-standalone": { panel: 7, kind: "standalone" },
  "/terminal-standalone": { panel: 5, kind: "standalone" }
};

export function resolveRoute(pathname) {
  const clean = pathname || "/";
  if (Object.prototype.hasOwnProperty.call(CSG_ROUTES, clean)) {
    return { pathname: clean, ...CSG_ROUTES[clean] };
  }
  if (clean.startsWith("/plugins/")) {
    return { pathname: clean, panel: 2, kind: "panel", redirect: clean.replace(/^\/plugins/, "/customizations") };
  }
  return { pathname: clean, panel: 0, kind: "home" };
}

export function applyHostTheme(themeName, standalone = false) {
  const name = themeName || "darcy-pink";
  const isLight = name === "stock-light" || name === "light";
  const root = document.documentElement;
  root.dataset.csgTheme = name;
  root.style.colorScheme = isLight ? "light" : "dark";
  root.classList.toggle("dark", !isLight);
  if (document.body) {
    document.body.dataset.agyTheme = name;
    document.body.classList.toggle("dark", !isLight);
    document.body.classList.toggle("dark-theme", !isLight);
    document.body.classList.toggle("theme-dark", !isLight);
    document.body.classList.toggle("theme-light", isLight);
    document.body.classList.toggle("theme-standalone", Boolean(standalone));
  }
}

export async function bootBrowser(wasmUrl = "/cantseegravity.wasm") {
  const rootEl = document.getElementById("csg-root");
  const ssrRoot = document.getElementById("root");
  const params = new URLSearchParams(window.location.search);
  const route = resolveRoute(window.location.pathname);

  if (route.redirect && typeof window.history?.replaceState === "function") {
    window.history.replaceState(null, "", route.redirect + window.location.search);
  }
  const initialTheme = params.get("hostTheme") || document.documentElement.dataset.csgTheme || "darcy-pink";
  applyHostTheme(initialTheme, route.kind === "standalone");

  const resp = await fetch(wasmUrl);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, createWasiImports());
  if (typeof instance.exports._initialize === "function") instance.exports._initialize();
  const rt = new CsgWebRuntime(instance, rootEl);
  const initPatchLen = instance.exports.csg_wasm_init(window.innerWidth, window.innerHeight);

  if (route.panel > 0) {
    rt.dispatchEvent(10 + route.panel, EV_CLICK, route.pathname);
  }

  if (rootEl) {
    rt.applyPatches(initPatchLen);
  } else if (ssrRoot) {
    // Non-destructive hydration of first-byte SSR clone shell (Welcome back, Darcy.)
    ssrRoot.dataset.csgHydrated = "1";
    ssrRoot.dataset.csgRoute = route.pathname;
    for (const btn of ssrRoot.querySelectorAll("[data-csg-theme-pick]")) {
      btn.addEventListener("click", () => {
        applyHostTheme(btn.dataset.csgThemePick || "darcy-pink", route.kind === "standalone");
        rt.dispatchEvent(7, EV_CLICK, "");
      });
    }
    const actionPanelMap = {
      "ide.new_conversation": { node: 10, path: "/" },
      "ide.open_automations": { node: 11, path: "/automations" },
      "ide.open_plugins": { node: 12, path: "/customizations" },
      "ide.open_settings": { node: 17, path: "/settings" }
    };
    for (const btn of ssrRoot.querySelectorAll("[data-csg-action]")) {
      btn.addEventListener("click", () => {
        const entry = actionPanelMap[btn.dataset.csgAction] || { node: 10, path: "/" };
        if (typeof window.history?.pushState === "function") {
          window.history.pushState(null, "", entry.path);
        }
        rt.dispatchEvent(entry.node, EV_CLICK, btn.dataset.csgAction || "");
      });
    }
  }

  // Global keybindings matching reference menu.js/ygf:
  // Cmd/Ctrl+Shift+N = New Window (ipc:menu:new-window),
  // Cmd/Ctrl+Shift+O / Cmd/Ctrl+Shift+L = New Conversation (ide.new_conversation),
  // Cmd/Ctrl+=/0/- = zoom step 0.5
  let zoomLevel = 1.0;
  window.addEventListener("keydown", (ev) => {
    const mod = ev.metaKey || ev.ctrlKey;
    if (!mod) return;
    if (ev.shiftKey && (ev.key === "N" || ev.key === "n")) {
      ev.preventDefault();
      rt.dispatchEvent(10, EV_CLICK, "ipc:menu:new-window");
      window.dispatchEvent(new CustomEvent("csg:ipc", { detail: { channel: "menu:new-window" } }));
    } else if (ev.shiftKey && (ev.key === "O" || ev.key === "o" || ev.key === "L" || ev.key === "l")) {
      ev.preventDefault();
      rt.dispatchEvent(10, EV_CLICK, "ide.new_conversation");
    } else if (ev.key === "=" || ev.key === "+") {
      ev.preventDefault();
      zoomLevel = Math.min(3.0, zoomLevel + 0.5);
      document.documentElement.style.zoom = String(zoomLevel);
    } else if (ev.key === "-") {
      ev.preventDefault();
      zoomLevel = Math.max(0.5, zoomLevel - 0.5);
      document.documentElement.style.zoom = String(zoomLevel);
    } else if (ev.key === "0") {
      ev.preventDefault();
      zoomLevel = 1.0;
      document.documentElement.style.zoom = "1";
    }
  });

  window.addEventListener("popstate", () => {
    const next = resolveRoute(window.location.pathname);
    rt.dispatchEvent(10 + next.panel, EV_CLICK, next.pathname);
  });

  const serverUrl = params.get("server");
  if (serverUrl) await rt.connect(serverUrl);
  return rt;
}

function initPwa() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.CSGPwa && window.CSGPwa._initialized) return;

  let deferredPrompt = null;
  let installed = Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator?.standalone === true
  );
  let swRegPromise = null;

  function emitState() {
    const detail = {
      canInstall: Boolean(deferredPrompt) && !installed,
      installed,
    };
    window.dispatchEvent(new CustomEvent("csg:pwa-state", { detail }));
    const btns = document.querySelectorAll(
      '[data-csg-action="pwa.install"], [data-testid="pwa-install-btn"], [data-testid="window-control-install"], #csg-pwa-install-btn'
    );
    for (const btn of btns) {
      btn.dataset.pwaCanInstall = detail.canInstall ? "1" : "0";
      btn.dataset.pwaInstalled = detail.installed ? "1" : "0";
    }
  }

  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
    emitState();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    emitState();
  });

  const canRegisterSw =
    "serviceWorker" in navigator &&
    (window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");
  if (canRegisterSw) {
    swRegPromise = navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => {
        console.warn("[csg-pwa] service worker registration failed:", err);
        return null;
      });
  }

  async function install() {
    if (deferredPrompt) {
      const promptEv = deferredPrompt;
      deferredPrompt = null;
      await promptEv.prompt();
      const choice = await promptEv.userChoice;
      if (choice?.outcome === "accepted") installed = true;
      emitState();
      return choice || { outcome: "accepted" };
    }
    window.dispatchEvent(
      new CustomEvent("csg:pwa-install-fallback", {
        detail: { installed, canInstall: false },
      })
    );
    return { outcome: installed ? "installed" : "unsupported" };
  }

  window.CSGPwa = {
    _initialized: true,
    canInstall: () => Boolean(deferredPrompt) && !installed,
    isInstalled: () => installed,
    getRegistration: () => swRegPromise,
    install,
    promptInstall: install,
  };

  document.addEventListener("click", (ev) => {
    const target = ev.target?.closest?.(
      '[data-csg-action="pwa.install"], [data-testid="pwa-install-btn"], [data-testid="window-control-install"], #csg-pwa-install-btn'
    );
    if (!target) return;
    ev.preventDefault();
    window.CSGPwa.install().catch((err) =>
      console.warn("[csg-pwa] install prompt failed:", err)
    );
  });

  emitState();
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  initPwa();
  window.addEventListener("DOMContentLoaded", () => {
    bootBrowser().catch((err) => console.error("[csg-web]", err));
  });
}
