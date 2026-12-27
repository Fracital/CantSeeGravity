/*
 * CantSeeGravity Dev HMR Runtime Client (web/ui/ports/hmr/hmr_client.js).
 * Injected inline ONLY by tools/hmr/dev_server.mjs in dev mode; never emitted
 * into shipped dist/web/ builds. Zero npm, zero bundler, zero idle timers.
 *
 * Aligns with src/web/csg_uikit.h (csg_uikit_surface_id_t 0..19) and
 * src/web/csg_wasm_entry.c (csg_wasm_hmr_snapshot/rehydrate/remount_surface).
 */

const CSG_SURFACE_IDS = {
  all: 0,
  shell: 1,
  composer: 2,
  chat: 3,
  menus: 4,
  settings: 5,
  sidebar: 6,
  accounts: 7,
  agents: 8,
  header: 9,
  tabstrip: 10,
  "tabstrip-port": 10,
  mods: 11,
  "mods-port": 11,
  "ctx-app": 12,
  "ctx-chat": 13,
  "ctx-editor": 14,
  "ctx-files": 15,
  shortcuts: 16,
  "shortcut-runtime": 16,
  "sidebar-port": 17,
  "chat-runtime": 18,
  hmr: 19,
};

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

function decodeVdomPatches(bytes) {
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

function createWasiImports() {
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
      random_get: noop,
    },
  };
}

class HmrVdomHost {
  constructor(instance, rootEl) {
    this.instance = instance;
    this.exports = instance.exports;
    this.memory = instance.exports.memory;
    this.rootEl = rootEl;
    this.nodes = new Map();
  }

  applyPatchBytes(bytes) {
    if (!bytes || bytes.byteLength === 0 || !this.rootEl) return 0;
    const ops = decodeVdomPatches(bytes);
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

  readPatch(len) {
    if (!len) return new Uint8Array(0);
    const ptr = this.exports.csg_hmr_wasm_patch_ptr();
    return new Uint8Array(this.memory.buffer, ptr, len).slice();
  }

  captureSnapshot() {
    if (typeof this.exports.csg_hmr_wasm_snapshot_capture !== "function") return null;
    const len = this.exports.csg_hmr_wasm_snapshot_capture();
    if (!len) return null;
    const ptr = this.exports.csg_hmr_wasm_snapshot_ptr();
    return new Uint8Array(this.memory.buffer, ptr, len).slice();
  }

  dispatchEvent(nodeId, eventType, payloadStr) {
    if (typeof this.exports.csg_hmr_wasm_dispatch_event !== "function") return 0;
    const encoded = textEncoder.encode(payloadStr || "");
    const cap = this.exports.csg_hmr_wasm_scratch_cap();
    const len = Math.min(encoded.byteLength, cap);
    if (len > 0) {
      const ptr = this.exports.csg_hmr_wasm_scratch_ptr();
      new Uint8Array(this.memory.buffer, ptr, len).set(encoded.subarray(0, len));
    }
    const patchLen = this.exports.csg_hmr_wasm_dispatch_event(nodeId, eventType, len);
    if (patchLen > 0) {
      return this.applyPatchBytes(this.readPatch(patchLen));
    }
    return 0;
  }
}

function byTestIdSel(name) {
  return "[data-" + "testid=\"" + name + "\"]";
}

function captureUiState() {
  const scrollTargets = [
    byTestIdSel("conversation-view"),
    byTestIdSel("conversation-list-sidebar"),
    byTestIdSel("aux-pane-split"),
  ];
  const scroll = {};
  for (const sel of scrollTargets) {
    const el = document.querySelector(sel);
    if (el) scroll[sel] = { top: el.scrollTop, left: el.scrollLeft };
  }

  const expandedIds = [];
  for (const el of document.querySelectorAll('[aria-expanded="true"][id]')) {
    expandedIds.push(el.id);
  }
  const openMenus = [];
  for (const el of document.querySelectorAll('[data-state="open"][id]')) {
    openMenus.push(el.id);
  }

  const modelBtn =
    document.querySelector(byTestIdSel("model-selector-trigger")) ||
    document.querySelector('button[aria-label^="Select model"]');
  const modelText = modelBtn ? modelBtn.textContent.trim() : "";
  const modelLabel = modelBtn ? (modelBtn.getAttribute("aria-label") || "") : "";

  const convList = document.querySelector(byTestIdSel("conversation-list-sidebar"));
  const activeConvEl = document.querySelector(
    byTestIdSel("conversation-list-sidebar") + " " + byTestIdSel("conversation-row-sidebar") + '[data-selected="true"]'
  );
  const activeTabEl = document.querySelector('#agy-browser-tabstrip .agy-tab[data-active="1"]');

  const promptEl = document.querySelector(byTestIdSel("agent-input-box") + ' [contenteditable="true"][role="combobox"]');
  let promptState = null;
  if (promptEl) {
    const focused = document.activeElement === promptEl;
    let selStart = null;
    let selEnd = null;
    if (focused && window.getSelection) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && promptEl.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        const preStart = document.createRange();
        preStart.selectNodeContents(promptEl);
        preStart.setEnd(range.startContainer, range.startOffset);
        selStart = preStart.toString().length;
        const preEnd = document.createRange();
        preEnd.selectNodeContents(promptEl);
        preEnd.setEnd(range.endContainer, range.endOffset);
        selEnd = preEnd.toString().length;
      }
    }
    promptState = {
      id: promptEl.id || "",
      text: promptEl.textContent || "",
      focused,
      selStart,
      selEnd,
    };
  }

  return {
    scroll,
    expandedIds,
    openMenus,
    modelText,
    modelLabel,
    activeConversation: activeConvEl ? (activeConvEl.dataset.cascadeId || "") : "",
    activeTabText: activeTabEl ? activeTabEl.textContent.trim() : "",
    conversationCount: convList
      ? convList.querySelectorAll(byTestIdSel("conversation-row-sidebar")).length
      : 0,
    agySidebarVisible: document.documentElement.dataset.agySidebarVisible || "",
    agyTheme: document.documentElement.dataset.agyTheme || "",
    prompt: promptState,
  };
}

function restoreUiState(state) {
  if (!state) return;
  if (state.agySidebarVisible) {
    document.documentElement.dataset.agySidebarVisible = state.agySidebarVisible;
  }
  if (state.agyTheme) {
    document.documentElement.dataset.agyTheme = state.agyTheme;
  }

  for (const [sel, pos] of Object.entries(state.scroll || {})) {
    const el = document.querySelector(sel);
    if (el) {
      el.scrollTop = pos.top;
      el.scrollLeft = pos.left;
    }
  }

  for (const id of state.expandedIds || []) {
    const el = document.getElementById(id);
    if (el) el.setAttribute("aria-expanded", "true");
  }
  for (const id of state.openMenus || []) {
    const el = document.getElementById(id);
    if (el) el.setAttribute("data-state", "open");
  }

  if (state.modelLabel) {
    const modelBtn =
      document.querySelector(byTestIdSel("model-selector-trigger")) ||
      document.querySelector('button[aria-label^="Select model"]');
    if (modelBtn && modelBtn.getAttribute("aria-label") !== state.modelLabel) {
      modelBtn.setAttribute("aria-label", state.modelLabel);
    }
  }

  if (state.prompt) {
    const promptEl =
      (state.prompt.id && document.getElementById(state.prompt.id)) ||
      document.querySelector(byTestIdSel("agent-input-box") + ' [contenteditable="true"][role="combobox"]');
    if (promptEl) {
      if (typeof state.prompt.text === "string" && promptEl.textContent !== state.prompt.text) {
        promptEl.textContent = state.prompt.text;
      }
      if (state.prompt.focused) {
        promptEl.focus();
        if (state.prompt.selStart !== null && window.getSelection) {
          const resolveOffset = (root, targetOffset) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            let remaining = targetOffset;
            let node = walker.nextNode();
            while (node) {
              const len = node.textContent.length;
              if (remaining <= len) return { node, offset: remaining };
              remaining -= len;
              node = walker.nextNode();
            }
            return { node: root, offset: root.childNodes.length };
          };
          const startPos = resolveOffset(promptEl, state.prompt.selStart);
          const endPos = resolveOffset(promptEl, state.prompt.selEnd ?? state.prompt.selStart);
          const range = document.createRange();
          range.setStart(startPos.node, startPos.offset);
          range.setEnd(endPos.node, endPos.offset);
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
      }
    }
  }
}

function normalizePath(href) {
  try {
    return new URL(href, window.location.origin).pathname;
  } catch {
    return href || "";
  }
}

function createHmrClient() {
  const navToken = `hmr-nav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const state = {
    connected: false,
    navToken,
    appliedCount: 0,
    history: [],
    lastFallbackReason: "",
    loadedModules: new Map(),
    wasmSurfaceHost: null,
    wasmSurfaceUrl: "/__hmr/csg_hmr_surface.wasm",
    source: null,
  };

  function record(entry) {
    state.appliedCount += 1;
    state.history.push(entry);
    if (state.history.length > 50) state.history.shift();
    window.dispatchEvent(new CustomEvent("csg:hmr-applied", { detail: entry }));
  }

  function applyCssPatch(patch) {
    const t0 = performance.now();
    const targetPath = normalizePath(patch.href || patch.url || "");
    const targetBase = targetPath.split("/").pop() || "";
    const moduleId = patch.moduleId || targetPath;

    // Insert new <style> BEFORE removing previous <link>/<style> to prevent FOUC.
    const nextStyle = document.createElement("style");
    nextStyle.dataset.hmrId = moduleId;
    nextStyle.dataset.hmrHash = patch.hash || "";
    nextStyle.textContent = patch.cssText || "";

    const existingStyle = document.querySelector(`style[data-hmr-id="${CSS.escape(moduleId)}"]`);
    let existingLink = null;
    if (!existingStyle) {
      for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
        const lp = normalizePath(link.getAttribute("href") || "");
        if (lp === targetPath || (targetBase && lp.endsWith("/" + targetBase))) {
          existingLink = link;
          break;
        }
      }
    }

    const anchor = existingStyle || existingLink;
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(nextStyle, anchor.nextSibling);
      // Force style sheet registration before removing old node so computed style never flashes.
      void nextStyle.sheet;
      anchor.remove();
    } else {
      document.head.appendChild(nextStyle);
    }

    const entry = {
      type: "css",
      moduleId,
      hash: patch.hash,
      mode: "in-place",
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
    record(entry);
    return entry;
  }

  async function applyJsPatch(patch) {
    const t0 = performance.now();
    const uiSnap = captureUiState();
    const moduleId = patch.moduleId || patch.url;
    const prev = state.loadedModules.get(moduleId);
    if (prev && typeof prev.__hmrDispose === "function") {
      try {
        prev.__hmrDispose();
      } catch (err) {
        console.warn("[csg-hmr] dispose error for", moduleId, err);
      }
    }

    const importUrl = `${patch.url}${patch.url.includes("?") ? "&" : "?"}hmr=${encodeURIComponent(patch.hash || Date.now())}`;
    const mod = await import(importUrl);
    state.loadedModules.set(moduleId, mod);

    const surfaceName = (patch.surface || "all").toLowerCase();
    const surfaceId = Object.prototype.hasOwnProperty.call(CSG_SURFACE_IDS, surfaceName)
      ? CSG_SURFACE_IDS[surfaceName]
      : CSG_SURFACE_IDS.all;

    // 1. Re-mount via WASM VDOM seam if active (csg_wasm_hmr_remount_surface -> csg_vdom_mount_surface).
    let vdomPatchLen = 0;
    const rt = window.csgRuntime;
    if (rt && rt.exports && typeof rt.exports.csg_wasm_hmr_remount_surface === "function") {
      vdomPatchLen = rt.exports.csg_wasm_hmr_remount_surface(surfaceId);
      if (vdomPatchLen > 0 && typeof rt.applyPatches === "function") {
        rt.applyPatches(vdomPatchLen);
      }
    }

    // 2. Invoke module's own hot-apply / mount / hydrate hook.
    if (typeof mod.__hmrApply === "function") {
      await mod.__hmrApply({ state: uiSnap, surfaceId, hash: patch.hash });
    } else if (typeof mod.mount === "function") {
      await mod.mount({ state: uiSnap, surfaceId, hash: patch.hash });
    } else if (typeof mod.hydrateShell === "function") {
      mod.hydrateShell();
    } else if (typeof mod.render === "function") {
      mod.render();
    }

    // 3. Re-dispatch surface lifecycle events so listeners stay wired.
    window.dispatchEvent(
      new CustomEvent("csg:surface-remount", {
        detail: { moduleId, surface: surfaceName, surfaceId, hash: patch.hash, vdomPatchLen },
      })
    );

    restoreUiState(uiSnap);

    const entry = {
      type: "js",
      moduleId,
      surface: surfaceName,
      surfaceId,
      hash: patch.hash,
      vdomPatchLen,
      mode: "hot-module",
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
    record(entry);
    return entry;
  }

  function applyHtmlPatch(patch) {
    const t0 = performance.now();
    const uiSnap = captureUiState();
    const parser = new DOMParser();
    const nextDoc = parser.parseFromString(patch.html || "", "text/html");

    const nextThemeStyle = nextDoc.getElementById("agy-theme-style");
    const curThemeStyle = document.getElementById("agy-theme-style");
    if (nextThemeStyle && curThemeStyle && curThemeStyle.textContent !== nextThemeStyle.textContent) {
      curThemeStyle.textContent = nextThemeStyle.textContent;
    }

    const nextHeading = nextDoc.querySelector(".home-greeting-title");
    const curHeading = document.querySelector(".home-greeting-title");
    if (nextHeading && curHeading && curHeading.textContent !== nextHeading.textContent) {
      curHeading.textContent = nextHeading.textContent;
    }

    if (nextDoc.title && document.title !== nextDoc.title) {
      document.title = nextDoc.title;
    }

    restoreUiState(uiSnap);

    const entry = {
      type: "html",
      moduleId: patch.moduleId || window.location.pathname || "/",
      hash: patch.hash,
      mode: "dom-morph",
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
    record(entry);
    return entry;
  }

  async function mountWasmSurface(wasmUrl, containerEl, overrideSnapshot = null) {
    const url = wasmUrl || state.wasmSurfaceUrl;
    const hostEl = containerEl || document.querySelector('[data-hmr-role="surface-host"]');
    if (!hostEl) return { mode: "skipped", reason: "no container" };

    const uiSnap = captureUiState();
    const prevHost = state.wasmSurfaceHost;
    const snapshot = overrideSnapshot !== null ? overrideSnapshot : (prevHost ? prevHost.captureSnapshot() : null);

    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) throw new Error(`Failed to fetch ${url}: HTTP ${resp.status}`);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, createWasiImports());
    if (typeof instance.exports._initialize === "function") instance.exports._initialize();

    const nextHost = new HmrVdomHost(instance, hostEl);
    let mode = "init";
    let fallbackReason = "";
    let patchLen = 0;

    if (snapshot && snapshot.byteLength > 0 && typeof nextHost.exports.csg_hmr_wasm_rehydrate === "function") {
      const cap = nextHost.exports.csg_hmr_wasm_scratch_cap();
      const copyLen = Math.min(snapshot.byteLength, cap);
      const ptr = nextHost.exports.csg_hmr_wasm_scratch_ptr();
      new Uint8Array(nextHost.memory.buffer, ptr, copyLen).set(snapshot.subarray(0, copyLen));
      patchLen = nextHost.exports.csg_hmr_wasm_rehydrate(copyLen);
      if (patchLen > 0) {
        mode = "rehydrated";
      } else {
        const rPtr = nextHost.exports.csg_hmr_wasm_fallback_reason_ptr();
        const rLen = nextHost.exports.csg_hmr_wasm_fallback_reason_len();
        fallbackReason = rLen > 0
          ? textDecoder.decode(new Uint8Array(nextHost.memory.buffer, rPtr, rLen))
          : "rehydrate returned 0";
        state.lastFallbackReason = fallbackReason;
        console.warn("[csg-hmr] wasm rehydrate fallback (hmr):", fallbackReason);
        patchLen = nextHost.exports.csg_hmr_wasm_init();
        mode = "wasm-reload-fallback";
      }
    } else {
      patchLen = nextHost.exports.csg_hmr_wasm_init();
      mode = prevHost ? "wasm-reload-fallback" : "init";
    }

    hostEl.textContent = "";
    nextHost.nodes.clear();
    const opsApplied = nextHost.applyPatchBytes(nextHost.readPatch(patchLen));
    state.wasmSurfaceHost = nextHost;
    restoreUiState(uiSnap);

    return {
      mode,
      fallbackReason,
      patchLen,
      opsApplied,
      allocs: typeof nextHost.exports.csg_hmr_wasm_alloc_count === "function"
        ? nextHost.exports.csg_hmr_wasm_alloc_count()
        : 0,
      generation: typeof nextHost.exports.csg_hmr_wasm_generation === "function"
        ? nextHost.exports.csg_hmr_wasm_generation()
        : 0,
      pings: typeof nextHost.exports.csg_hmr_wasm_ping_count === "function"
        ? nextHost.exports.csg_hmr_wasm_ping_count()
        : 0,
    };
  }

  async function applyMainWasmPatch(patch) {
    const rt = window.csgRuntime;
    const url = `${patch.url || "/cantseegravity.wasm"}?hmr=${encodeURIComponent(patch.hash || Date.now())}`;
    const uiSnap = captureUiState();

    let snapshot = null;
    if (rt && rt.exports && typeof rt.exports.csg_wasm_hmr_snapshot === "function") {
      const snapLen = rt.exports.csg_wasm_hmr_snapshot();
      if (snapLen > 0) {
        const ptr = rt.exports.csg_wasm_scratch_ptr();
        snapshot = new Uint8Array(rt.memory.buffer, ptr, snapLen).slice();
      }
    }

    const resp = await fetch(url, { cache: "no-store" });
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, createWasiImports());
    if (typeof instance.exports._initialize === "function") instance.exports._initialize();

    let mode = "init";
    let fallbackReason = "";
    let patchLen = instance.exports.csg_wasm_init(window.innerWidth, window.innerHeight);

    if (snapshot && typeof instance.exports.csg_wasm_hmr_rehydrate === "function") {
      const cap = instance.exports.csg_wasm_scratch_cap();
      const copyLen = Math.min(snapshot.byteLength, cap);
      const ptr = instance.exports.csg_wasm_scratch_ptr();
      new Uint8Array(instance.exports.memory.buffer, ptr, copyLen).set(snapshot.subarray(0, copyLen));
      const rehydLen = instance.exports.csg_wasm_hmr_rehydrate(copyLen);
      if (rehydLen > 0) {
        patchLen = rehydLen;
        mode = "rehydrated";
      } else {
        fallbackReason = "csg_wasm_hmr_rehydrate returned 0 (magic/version/length mismatch)";
        state.lastFallbackReason = fallbackReason;
        console.warn("[csg-hmr] wasm rehydrate fallback (main):", fallbackReason);
        patchLen = instance.exports.csg_wasm_init(window.innerWidth, window.innerHeight);
        mode = "wasm-reload-fallback";
      }
    }

    if (rt) {
      rt.exports = instance.exports;
      rt.memory = instance.exports.memory;
      if (rt.rootEl && patchLen > 0) {
        rt.rootEl.textContent = "";
        rt.nodes.clear();
        rt.applyPatches(patchLen);
      }
    }

    restoreUiState(uiSnap);
    return { mode, fallbackReason, patchLen };
  }

  async function applyWasmPatch(patch) {
    const t0 = performance.now();
    const target = patch.target || "hmr-surface";
    const url = `${patch.url}${patch.url.includes("?") ? "&" : "?"}hmr=${encodeURIComponent(patch.hash || Date.now())}`;
    let detail;
    if (target === "main") {
      detail = await applyMainWasmPatch(patch);
    } else {
      detail = await mountWasmSurface(url, document.querySelector('[data-hmr-role="surface-host"]'));
    }
    const entry = {
      type: "wasm",
      target,
      moduleId: patch.moduleId,
      surface: patch.surface || target,
      hash: patch.hash,
      ...detail,
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
    record(entry);
    return entry;
  }

  async function handlePatch(patch) {
    try {
      if (patch.type === "css") {
        applyCssPatch(patch);
      } else if (patch.type === "js") {
        await applyJsPatch(patch);
      } else if (patch.type === "html") {
        applyHtmlPatch(patch);
      } else if (patch.type === "wasm") {
        await applyWasmPatch(patch);
      }
    } catch (err) {
      console.error("[csg-hmr] patch apply failed:", patch, err);
    }
  }

  function connect() {
    if (typeof EventSource === "undefined") return;
    const es = new EventSource("/__hmr/events");
    state.source = es;
    es.addEventListener("hmr:hello", (ev) => {
      state.connected = true;
      document.documentElement.dataset.csgHmr = "connected";
      window.dispatchEvent(new CustomEvent("csg:hmr-connected", { detail: JSON.parse(ev.data || "{}") }));
    });
    es.addEventListener("hmr:patch", (ev) => {
      const patch = JSON.parse(ev.data || "{}");
      handlePatch(patch);
    });
    es.addEventListener("error", () => {
      state.connected = false;
      document.documentElement.dataset.csgHmr = "reconnecting";
    });
  }

  const api = {
    get connected() { return state.connected; },
    get navToken() { return state.navToken; },
    get appliedCount() { return state.appliedCount; },
    get history() { return state.history; },
    get lastFallbackReason() { return state.lastFallbackReason; },
    get wasmSurfaceHost() { return state.wasmSurfaceHost; },
    SURFACE_IDS: CSG_SURFACE_IDS,
    captureState: captureUiState,
    restoreState: restoreUiState,
    applyPatch: handlePatch,
    mountWasmSurface,
    registerModule(moduleId, mod) {
      state.loadedModules.set(moduleId, mod);
    },
    async testFallbackRehydrate() {
      const badSnap = new Uint8Array(32);
      badSnap[0] = 0x43; badSnap[1] = 0x53; badSnap[2] = 0x47; badSnap[3] = 0x48;
      badSnap[7] = 99;
      return mountWasmSurface(state.wasmSurfaceUrl, document.querySelector('[data-hmr-role="surface-host"]'), badSnap);
    },
  };

  window.__csgHmr = api;
  connect();
  return api;
}

if (typeof window !== "undefined" && !window.__csgHmr) {
  createHmrClient();
}
