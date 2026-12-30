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
    this._delegatedBound = false;
    if (this.rootEl) this._bindDelegatedEvents();
  }

  _bindDelegatedEvents() {
    if (this._delegatedBound || !this.rootEl) return;
    this._delegatedBound = true;
    const findId = (target) => {
      const el = target && typeof target.closest === "function" ? target.closest("[data-csg-id]") : null;
      if (!el || !this.rootEl.contains(el)) return 0;
      const id = Number(el.dataset.csgId);
      return Number.isFinite(id) ? id : 0;
    };
    this.rootEl.addEventListener("click", (ev) => {
      const id = findId(ev.target);
      if (id > 0) this.dispatchEvent(id, EV_CLICK, "");
    });
    this.rootEl.addEventListener("input", (ev) => {
      const id = findId(ev.target);
      if (id > 0) this.dispatchEvent(id, EV_INPUT, ev.target.value || "");
    });
    this.rootEl.addEventListener("submit", (ev) => {
      const id = findId(ev.target);
      if (id > 0) {
        ev.preventDefault();
        this.dispatchEvent(id, EV_SUBMIT, "");
      }
    });
  }

  getPatchBytes(len) {
    if (!len) return new Uint8Array(0);
    const ptr = this.exports.csg_wasm_patch_ptr();
    return new Uint8Array(this.memory.buffer, ptr, len);
  }

  applyPatches(len) {
    if (!len || !this.rootEl) return 0;
    const ops = decodePatchStream(this.getPatchBytes(len));
    let rootFrag = null;
    for (const item of ops) {
      if (item.op === OP_CREATE_ELEM) {
        const el = document.createElement(item.tag);
        el.dataset.csgId = String(item.id);
        if (item.parentId === 0) {
          if (!rootFrag) rootFrag = document.createDocumentFragment();
          rootFrag.appendChild(el);
        } else {
          const parent = this.nodes.get(item.parentId);
          if (parent) parent.appendChild(el);
        }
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
        rootFrag = null;
      }
    }
    if (rootFrag) this.rootEl.appendChild(rootFrag);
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

  encodeQr(payload, opts = {}) {
    if (typeof this.exports.csg_wasm_qr_encode !== "function") {
      throw new Error("csg_wasm_qr_encode not exported");
    }
    const bytes = typeof payload === "string"
      ? textEncoder.encode(payload)
      : new Uint8Array(payload);
    const cap = this.exports.csg_wasm_scratch_cap();
    if (bytes.length === 0 || bytes.length > cap) {
      throw new Error(`QR payload length ${bytes.length} out of range (1..${cap})`);
    }
    const scratchPtr = this.exports.csg_wasm_scratch_ptr();
    new Uint8Array(this.exports.memory.buffer, scratchPtr, bytes.length).set(bytes);
    const ecc = typeof opts.ecc === "number" ? opts.ecc : 3;
    const centerBrandHole = opts.centerBrandHole !== false ? 1 : 0;
    const size = this.exports.csg_wasm_qr_encode(bytes.length, ecc, centerBrandHole);
    if (!size) return null;
    const modPtr = this.exports.csg_wasm_qr_modules_ptr();
    const modules = new Uint8Array(size * size);
    modules.set(new Uint8Array(this.exports.memory.buffer, modPtr, size * size));
    const hasCenterHole = this.exports.csg_wasm_qr_has_mark() === 1;
    const holeSize = typeof this.exports.csg_wasm_qr_hole_size === "function"
      ? this.exports.csg_wasm_qr_hole_size()
      : (hasCenterHole ? 7 : 0);
    return {
      size,
      version: this.exports.csg_wasm_qr_version(),
      mask: this.exports.csg_wasm_qr_mask(),
      hasCenterHole,
      has_center_hole: hasCenterHole,
      hole_size: holeSize,
      modules,
    };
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
  const explicitRoot = document.getElementById("csg-root");
  const ssrRoot = document.getElementById("root");
  let rootEl = explicitRoot;
  if (!rootEl && ssrRoot) {
    let mirror = document.getElementById("csg-wasm-vdom");
    if (!mirror) {
      mirror = document.createElement("div");
      mirror.id = "csg-wasm-vdom";
      mirror.hidden = true;
      mirror.setAttribute("aria-hidden", "true");
      mirror.dataset.csgVdomMirror = "1";
      (document.body || ssrRoot).appendChild(mirror);
    }
    rootEl = mirror;
  }
  const params = new URLSearchParams(window.location.search);
  const route = resolveRoute(window.location.pathname);

  function applyRouteState(r, doReplace = false) {
    const targetPath = r.redirect || r.pathname;
    if (doReplace && r.redirect && typeof window.history?.replaceState === "function") {
      window.history.replaceState(null, "", r.redirect + window.location.search);
    }
    const resolved = r.redirect ? resolveRoute(r.redirect) : r;
    const html = document.documentElement;
    html.dataset.csgRoute = targetPath;
    html.dataset.csgRouteKind = resolved.kind;
    html.dataset.csgPanel = String(resolved.panel);
    if (ssrRoot) {
      ssrRoot.dataset.csgRoute = targetPath;
      ssrRoot.dataset.csgRouteKind = resolved.kind;
      ssrRoot.dataset.csgPanel = String(resolved.panel);
    }
    return resolved;
  }

  const hydratedRoute = applyRouteState(route, true);
  const initialTheme =
    params.get("hostTheme") ||
    document.body?.dataset?.agyTheme ||
    document.documentElement.dataset.csgTheme ||
    "christmas";
  if (params.get("hostTheme") || !ssrRoot) {
    applyHostTheme(initialTheme, hydratedRoute.kind === "standalone");
  } else {
    document.documentElement.dataset.csgTheme = initialTheme;
    if (document.body && hydratedRoute.kind === "standalone") {
      document.body.classList.add("theme-standalone");
    }
  }

  const imports = createWasiImports();
  const resp = await fetch(wasmUrl);
  let instance;
  if (typeof WebAssembly.instantiateStreaming === "function") {
    try {
      const res = await WebAssembly.instantiateStreaming(resp.clone(), imports);
      instance = res.instance;
    } catch (_) {
      const bytes = await resp.arrayBuffer();
      const res = await WebAssembly.instantiate(bytes, imports);
      instance = res.instance;
    }
  } else {
    const bytes = await resp.arrayBuffer();
    const res = await WebAssembly.instantiate(bytes, imports);
    instance = res.instance;
  }
  if (typeof instance.exports._initialize === "function") instance.exports._initialize();
  const rt = new CsgWebRuntime(instance, rootEl);
  window.CSGRuntime = rt;
  const initPatchLen = instance.exports.csg_wasm_init(window.innerWidth, window.innerHeight);

  if (rootEl) {
    rt.applyPatches(initPatchLen);
  }
  if (hydratedRoute.panel > 0) {
    rt.dispatchEvent(10 + hydratedRoute.panel, EV_CLICK, hydratedRoute.pathname);
  }
  if (ssrRoot && ssrRoot !== rootEl) {
    // Non-destructive hydration of first-byte SSR clone shell (Welcome back, Darcy.)
    ssrRoot.dataset.csgHydrated = "1";
    ssrRoot.dataset.csgRoute = hydratedRoute.pathname;
    ssrRoot.dataset.csgRouteKind = hydratedRoute.kind;
    ssrRoot.dataset.csgPanel = String(hydratedRoute.panel);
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

  // Global keybindings matching reference menu.js/hubZoom.js:
  // Cmd/Ctrl+Shift+N = New Window (ipc:menu:new-window),
  // Cmd/Ctrl+Shift+L = New Conversation (ide.new_conversation),
  // Cmd/Ctrl+=/+/-/_/0 = Hub zoom (parity/reverse/asar/dist/hubZoom.js:9-83,
  // zoomLevel in [-3.0, 3.0], step 0.5, factor = 1.2 ** zoomLevel, persisted under "zoomLevel",
  // applied via --app-font-scale so titlebar/traffic lights stay in device px).
  const ZOOM_STEP = 0.5;
  const ZOOM_MIN = Math.log(0.25) / Math.log(1.2); /* 25%, parity/reverse/asar/dist/ipcHandlers.js:621-624 */
  const ZOOM_MAX = Math.log(5.0) / Math.log(1.2);  /* 500%, parity/reverse/asar/dist/ipcHandlers.js:621-624 */
  const ZOOM_KEY = "zoomLevel";

  function readZoomLevel() {
    try {
      const raw = window.localStorage?.getItem(ZOOM_KEY);
      if (raw !== null && raw !== undefined) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) {
          return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, parsed));
        }
      }
    } catch (_) {}
    return 0;
  }

  function applyHubZoom(action) {
    if (window.CSGZoom && window.CSGZoom.__authoritative && typeof window.CSGZoom.apply === "function") {
      return window.CSGZoom.apply(action);
    }
    const cur = readZoomLevel();
    let next = 0;
    if (action === "in") next = Math.min(ZOOM_MAX, cur + ZOOM_STEP);
    else if (action === "out") next = Math.max(ZOOM_MIN, cur - ZOOM_STEP);
    else if (action === "restore") next = cur;
    else next = 0;
    const factor = Math.pow(1.2, next);
    if (action !== "restore") {
      try {
        window.localStorage?.setItem(ZOOM_KEY, String(next));
      } catch (_) {}
    }
    const root = document.documentElement;
    if (root) {
      const isDefault = Math.abs(factor - 1) < 1e-6;
      root.style.zoom = isDefault ? "" : String(factor);
      root.style.removeProperty("height");
      root.style.removeProperty("width");
      root.style.setProperty("--csg-zoom-level", String(next));
      root.style.setProperty("--csg-zoom-factor", String(factor));
      root.style.setProperty("--app-zoom-factor", String(factor));
      root.style.setProperty("--csg-zoom-vh", isDefault ? "100dvh" : `calc(100dvh / ${factor})`);
      root.style.setProperty("--app-font-scale", "1");
      root.dataset.zoomLevel = String(next);
    }
    window.dispatchEvent(new CustomEvent("csg:zoom-change", {
      detail: { action, zoomLevel: next, zoomFactor: factor }
    }));
    return { action, zoomLevel: next, zoomFactor: factor };
  }

  applyHubZoom("restore");
  if (!(window.CSGZoom && window.CSGZoom.__authoritative)) {
    window.CSGZoom = Object.freeze({
      getLevel: readZoomLevel,
      getFactor: () => Math.pow(1.2, readZoomLevel()),
      apply: applyHubZoom,
    });
  }

  window.addEventListener("keydown", (ev) => {
    const mod = ev.metaKey || ev.ctrlKey;
    if (!mod || ev.altKey) return;
    const keyLower = (ev.key || "").toLowerCase();
    const code = ev.code || "";
    if (ev.shiftKey && keyLower === "n") {
      ev.preventDefault();
      rt.dispatchEvent(10, EV_CLICK, "ipc:menu:new-window");
      window.dispatchEvent(new CustomEvent("csg:ipc", { detail: { channel: "menu:new-window" } }));
    } else if (ev.shiftKey && keyLower === "l") {
      ev.preventDefault();
      rt.dispatchEvent(10, EV_CLICK, "ide.new_conversation");
    } else if (keyLower === "=" || keyLower === "+" || code === "NumpadAdd") {
      ev.preventDefault();
      applyHubZoom("in");
    } else if (keyLower === "-" || keyLower === "_" || code === "NumpadSubtract") {
      ev.preventDefault();
      applyHubZoom("out");
    } else if (!ev.shiftKey && (keyLower === "0" || code === "Digit0" || code === "Numpad0")) {
      ev.preventDefault();
      applyHubZoom("reset");
    }
  });

  window.addEventListener("popstate", () => {
    const next = applyRouteState(resolveRoute(window.location.pathname), false);
    rt.dispatchEvent(10 + next.panel, EV_CLICK, next.pathname);
  });

  const serverUrl = params.get("server");
  if (serverUrl) await rt.connect(serverUrl);
  if (typeof window !== "undefined") {
    const regPromise = import("/ui_modules_registry.js").catch(() => null);
    // Eagerly attach composer palette + Send all on cold boot (direct import fallback if registry is unavailable).
    const loadComposerEager = () =>
      regPromise.then((reg) => {
        const loader = reg?.loadUiModule || window.CSGUiModules?.load;
        if (typeof loader === "function") {
          return Promise.resolve(loader("composer/composer")).catch(() => import("/ui/composer/composer.js"));
        }
        return import("/ui/composer/composer.js");
      }).catch(() => {});
    loadComposerEager();
    regPromise.then((reg) => {
      const loader = reg?.loadUiModule || window.CSGUiModules?.load;
      if (typeof loader !== "function") return;
      const bootDeps = Promise.allSettled([
        Promise.resolve(loader("sidebar/sidebar")),
        Promise.resolve(loader("sidebar/sidebar_projects")),
        Promise.resolve(loader("chat/chat_renderer")),
        Promise.resolve(loader("remote/remote_surface")),
      ]);
      bootDeps
        .then(() => {
          if (typeof window.csgRemoteHub?.hydrateDevboxRemote === "function") {
            const pickHost = () => {
              const ssrHost = String(window.__CSG_SSR_STATE__?.sshHost || "").trim();
              if (ssrHost && ssrHost !== "local" && ssrHost !== "browser" && ssrHost !== "edge") return ssrHost;
              try {
                const saved = String(
                  window.localStorage.getItem("csg_active_remote") ||
                  window.localStorage.getItem("csg.activeSshHost") ||
                  ""
                ).trim();
                if (saved && saved !== "local" && saved !== "browser" && saved !== "edge") return saved;
              } catch (_) {}
              return "";
            };
            const configuredHost = pickHost();
            if (configuredHost) {
              Promise.resolve(window.csgRemoteHub.hydrateDevboxRemote(configuredHost)).catch(() => {});
            }
          }
        })
        .catch(() => {});
    });
    const loadDeferredUiModules = () => {
      regPromise.then((reg) => {
        const loader = reg?.loadUiModule || window.CSGUiModules?.load;
        if (typeof loader === "function") {
          Promise.resolve(loader("menus/menus_runtime")).catch(() => {});
          Promise.resolve(loader("ports/shortcut-runtime/shortcut_runtime")).catch(() => {});
        }
      });
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(loadDeferredUiModules, { timeout: 150 });
    } else if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => setTimeout(loadDeferredUiModules, 0));
    } else {
      setTimeout(loadDeferredUiModules, 0);
    }
  }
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
    const registerSw = () => {
      swRegPromise = navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("[csg-pwa] service worker registration failed:", err);
          return null;
        });
    };
    if (document.readyState === "complete") {
      registerSw();
    } else {
      window.addEventListener("load", registerSw, { once: true });
    }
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

export function initMultiMonitorBridge() {
  if (typeof window === "undefined") return null;
  if (window.agyMultiMonitorBridge && window.agyMultiMonitorBridge._csgNative) {
    return window.agyMultiMonitorBridge;
  }

  const state = {
    enabled: false,
    swapped: false,
    config: { autoRebalance: true, snapOnFocus: true, maxPanesPerMonitor: 4, gapPx: 8 },
    resnapCount: 0,
    rebalanceCount: 0,
    lastActivity: null,
    pins: {},
    panes: [],
  };
  const stateListeners = new Set();
  const applyListeners = new Set();

  const snapshot = () => ({
    enabled: state.enabled,
    swapped: state.swapped,
    config: { ...state.config },
    resnapCount: state.resnapCount,
    rebalanceCount: state.rebalanceCount,
    lastActivity: state.lastActivity,
    pins: { ...state.pins },
    panes: state.panes.map((p) => ({ ...p })),
  });

  const emitState = () => {
    const snap = snapshot();
    for (const cb of stateListeners) {
      try { cb(snap); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("agy-multimonitor:state", { detail: snap }));
    return snap;
  };

  const emitApplyPanes = () => {
    const copy = state.panes.map((p) => ({ ...p }));
    for (const cb of applyListeners) {
      try { cb(copy); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("agy-multimonitor:apply-panes", { detail: copy }));
    return copy;
  };

  const bridge = {
    _csgNative: true,
    _channels: [
      "agy-multimonitor:apply-panes",
      "agy-multimonitor:get-state",
      "agy-multimonitor:move",
      "agy-multimonitor:pin",
      "agy-multimonitor:rebalance",
      "agy-multimonitor:report-activity",
      "agy-multimonitor:report-panes",
      "agy-multimonitor:resnap",
      "agy-multimonitor:set-enabled",
      "agy-multimonitor:state",
      "agy-multimonitor:swap",
      "agy-multimonitor:update-config",
    ],
    getState: async () => snapshot(),
    setEnabled: async (enabled) => {
      state.enabled = Boolean(enabled);
      return emitState();
    },
    updateConfig: async (partial) => {
      if (partial && typeof partial === "object") {
        Object.assign(state.config, partial);
      }
      return emitState();
    },
    swapMonitors: async () => {
      state.swapped = !state.swapped;
      state.panes = state.panes.map((p) => ({
        ...p,
        side: p.side === "secondary" ? "primary" : "secondary",
      }));
      emitState();
      emitApplyPanes();
      return snapshot();
    },
    resnapWindows: async () => {
      state.resnapCount += 1;
      emitState();
      emitApplyPanes();
      return snapshot();
    },
    reportActivity: async (payload) => {
      state.lastActivity = payload || null;
      return { ok: true };
    },
    reportWindowPanes: async (payload) => {
      state.panes = Array.isArray(payload) ? payload.map((p) => ({ ...p })) : [];
      return emitState();
    },
    pinConversation: async (conversationId, side) => {
      if (conversationId) state.pins[String(conversationId)] = side || "primary";
      return emitState();
    },
    moveConversation: async (conversationId, targetSide) => {
      if (conversationId) {
        let found = false;
        state.panes = state.panes.map((p) => {
          if (p.conversationId === conversationId) {
            found = true;
            return { ...p, side: targetSide || "primary" };
          }
          return p;
        });
        if (!found) state.panes.push({ conversationId: String(conversationId), side: targetSide || "primary" });
      }
      emitState();
      emitApplyPanes();
      return snapshot();
    },
    rebalanceNow: async () => {
      state.rebalanceCount += 1;
      state.panes = state.panes.map((p, idx) => ({
        ...p,
        side: state.pins[p.conversationId] || (idx % 2 === 0 ? "primary" : "secondary"),
      }));
      emitState();
      emitApplyPanes();
      return snapshot();
    },
    onStateChange: (callback) => {
      if (typeof callback !== "function") return () => {};
      stateListeners.add(callback);
      return () => { stateListeners.delete(callback); };
    },
    onApplyPanes: (callback) => {
      if (typeof callback !== "function") return () => {};
      applyListeners.add(callback);
      return () => { applyListeners.delete(callback); };
    },
  };

  window.agyMultiMonitorBridge = bridge;
  return bridge;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  initMultiMonitorBridge();
  initPwa();
  const runBoot = () => {
    bootBrowser().catch((err) => console.error("[csg-web]", err));
  };
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", runBoot, { once: true });
  } else {
    runBoot();
  }
}
