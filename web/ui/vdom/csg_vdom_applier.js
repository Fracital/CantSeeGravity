/*
 * Thin binary VDOM patch applier for CantSeeGravity / Darkmatter.
 * Zero rendering logic lives here: it only decodes C11/WASM patch buffers
 * (src/web/csg_vdom.c) and applies minimal mutations to a target DOM slot,
 * plus A/B render mode resolution (?ab=<comp>&mode=js|custom and
 * window.CSG_RENDER_MODE).
 *
 * Dual-mode: safe to import in both browsers and Node ESM unit tests.
 */

export const OP_CREATE_ELEM = 0x01;
export const OP_SET_TEXT = 0x02;
export const OP_SET_ATTR = 0x03;
export const OP_REMOVE_ATTR = 0x04;
export const OP_SET_STYLE = 0x05;
export const OP_REMOVE_NODE = 0x06;
export const OP_CLEAR_ROOT = 0x07;
export const OP_SET_SVG = 0x08;
export const OP_REPLACE_CHILDREN = 0x09;

export const EV_CLICK = 1;
export const EV_INPUT = 2;
export const EV_SUBMIT = 3;
export const EV_KEYDOWN = 4;

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

const EVENT_NAME_TO_CODE = {
  click: EV_CLICK,
  input: EV_INPUT,
  submit: EV_SUBMIT,
  keydown: EV_KEYDOWN,
};

const _textDecoder = new globalThis.TextDecoder();
const _textEncoder = new globalThis.TextEncoder();

const _containerNodes = new WeakMap();
const _delegatedBound = new WeakSet();

let _defaultMode = "js";
let _wasmInstance = null;
let _wasmPromise = null;
let _wasmInitializedByApplier = false;
let _lastActiveContainer = null;

function normalizeMode(value) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "custom" || v === "js") return v;
  return null;
}

function normalizeComponentKey(name) {
  if (typeof name !== "string") return "";
  return name.trim().toLowerCase().replace(/_/g, "-");
}

function readQueryMode(componentName) {
  if (typeof window === "undefined" || !window.location || !window.location.search) {
    return null;
  }
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch (_) {
    return null;
  }
  const abRaw = params.get("ab");
  const modeRaw = normalizeMode(params.get("mode"));
  if (!abRaw) return null;

  const targetKey = normalizeComponentKey(componentName);
  const parts = abRaw.split(",").map((s) => s.trim()).filter(Boolean);

  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx !== -1) {
      const partComp = normalizeComponentKey(part.slice(0, colonIdx));
      const partMode = normalizeMode(part.slice(colonIdx + 1));
      if (partMode && (partComp === "all" || partComp === "*" || partComp === targetKey)) {
        return partMode;
      }
      continue;
    }
    const partComp = normalizeComponentKey(part);
    if (modeRaw && (partComp === "all" || partComp === "*" || partComp === targetKey)) {
      return modeRaw;
    }
  }
  return null;
}

function readGlobalMode(componentName) {
  if (typeof window === "undefined") return null;
  const cfg = window.CSG_RENDER_MODE;
  if (cfg == null) return null;
  if (typeof cfg === "string") return normalizeMode(cfg);
  if (typeof cfg === "object") {
    const rawKey = typeof componentName === "string" ? componentName.trim() : "";
    const normKey = normalizeComponentKey(rawKey);
    const underscoreKey = normKey.replace(/-/g, "_");
    if (rawKey && Object.prototype.hasOwnProperty.call(cfg, rawKey)) {
      const m = normalizeMode(cfg[rawKey]);
      if (m) return m;
    }
    if (normKey && Object.prototype.hasOwnProperty.call(cfg, normKey)) {
      const m = normalizeMode(cfg[normKey]);
      if (m) return m;
    }
    if (underscoreKey && Object.prototype.hasOwnProperty.call(cfg, underscoreKey)) {
      const m = normalizeMode(cfg[underscoreKey]);
      if (m) return m;
    }
    if (Object.prototype.hasOwnProperty.call(cfg, "*")) {
      const m = normalizeMode(cfg["*"]);
      if (m) return m;
    }
    if (Object.prototype.hasOwnProperty.call(cfg, "default")) {
      const m = normalizeMode(cfg.default);
      if (m) return m;
    }
  }
  return null;
}

export function setDefaultMode(mode) {
  const m = normalizeMode(mode);
  if (!m) throw new Error(`Invalid render mode: ${String(mode)}`);
  _defaultMode = m;
  return _defaultMode;
}

export function getMode(componentName) {
  const queryMode = readQueryMode(componentName);
  if (queryMode) return queryMode;
  const globalMode = readGlobalMode(componentName);
  if (globalMode) return globalMode;
  return _defaultMode;
}

export function shouldUseCustom(componentName) {
  return getMode(componentName) === "custom";
}

function ensureBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  throw new TypeError("Patch buffer must be a Uint8Array, ArrayBufferView, or ArrayBuffer");
}

function assertRange(bytes, off, need, label) {
  if (off + need > bytes.byteLength) {
    throw new RangeError(
      `Truncated VDOM patch stream while reading ${label} (offset=${off}, need=${need}, len=${bytes.byteLength})`
    );
  }
}

export function decodePatchBuffer(input) {
  const bytes = ensureBytes(input);
  const ops = [];
  let off = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (off < bytes.byteLength) {
    const op = bytes[off++];
    if (op === OP_CREATE_ELEM) {
      assertRange(bytes, off, 5, "CREATE_ELEM header");
      const id = view.getUint16(off, false); off += 2;
      const parentId = view.getUint16(off, false); off += 2;
      const tagLen = bytes[off++];
      assertRange(bytes, off, tagLen, "CREATE_ELEM tag");
      const tag = _textDecoder.decode(bytes.subarray(off, off + tagLen));
      off += tagLen;
      ops.push({ op, id, parentId, tag });
    } else if (op === OP_SET_TEXT) {
      assertRange(bytes, off, 4, "SET_TEXT header");
      const id = view.getUint16(off, false); off += 2;
      const len = view.getUint16(off, false); off += 2;
      assertRange(bytes, off, len, "SET_TEXT body");
      const text = _textDecoder.decode(bytes.subarray(off, off + len));
      off += len;
      ops.push({ op, id, text });
    } else if (op === OP_SET_ATTR) {
      assertRange(bytes, off, 3, "SET_ATTR keyLen");
      const id = view.getUint16(off, false); off += 2;
      const klen = bytes[off++];
      assertRange(bytes, off, klen + 2, "SET_ATTR key+valLen");
      const key = _textDecoder.decode(bytes.subarray(off, off + klen));
      off += klen;
      const vlen = view.getUint16(off, false); off += 2;
      assertRange(bytes, off, vlen, "SET_ATTR val");
      const val = _textDecoder.decode(bytes.subarray(off, off + vlen));
      off += vlen;
      ops.push({ op, id, key, val });
    } else if (op === OP_REMOVE_ATTR) {
      assertRange(bytes, off, 3, "REMOVE_ATTR keyLen");
      const id = view.getUint16(off, false); off += 2;
      const klen = bytes[off++];
      assertRange(bytes, off, klen, "REMOVE_ATTR key");
      const key = _textDecoder.decode(bytes.subarray(off, off + klen));
      off += klen;
      ops.push({ op, id, key });
    } else if (op === OP_SET_STYLE) {
      assertRange(bytes, off, 3, "SET_STYLE propLen");
      const id = view.getUint16(off, false); off += 2;
      const plen = bytes[off++];
      assertRange(bytes, off, plen + 1, "SET_STYLE prop+valLen");
      const prop = _textDecoder.decode(bytes.subarray(off, off + plen));
      off += plen;
      const vlen = bytes[off++];
      assertRange(bytes, off, vlen, "SET_STYLE val");
      const val = _textDecoder.decode(bytes.subarray(off, off + vlen));
      off += vlen;
      ops.push({ op, id, prop, val });
    } else if (op === OP_REMOVE_NODE) {
      assertRange(bytes, off, 2, "REMOVE_NODE id");
      const id = view.getUint16(off, false); off += 2;
      ops.push({ op, id });
    } else if (op === OP_CLEAR_ROOT) {
      ops.push({ op });
    } else if (op === OP_SET_SVG) {
      assertRange(bytes, off, 4, "SET_SVG header");
      const id = view.getUint16(off, false); off += 2;
      const len = view.getUint16(off, false); off += 2;
      assertRange(bytes, off, len, "SET_SVG markup");
      const svg = _textDecoder.decode(bytes.subarray(off, off + len));
      off += len;
      ops.push({ op, id, svg });
    } else if (op === OP_REPLACE_CHILDREN) {
      assertRange(bytes, off, 4, "REPLACE_CHILDREN header");
      const parentId = view.getUint16(off, false); off += 2;
      const childCount = view.getUint16(off, false); off += 2;
      assertRange(bytes, off, childCount * 2, "REPLACE_CHILDREN ids");
      const childIds = new Array(childCount);
      for (let i = 0; i < childCount; i++) {
        childIds[i] = view.getUint16(off, false);
        off += 2;
      }
      ops.push({ op, parentId, childIds });
    } else {
      throw new Error(`Unknown VDOM patch opcode: 0x${op.toString(16)} at offset ${off - 1}`);
    }
  }
  return ops;
}

function getNodeMap(containerEl) {
  let map = _containerNodes.get(containerEl);
  if (!map) {
    map = new Map();
    _containerNodes.set(containerEl, map);
  }
  return map;
}

const BLOCKED_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "animate",
  "set",
  "animatetransform",
  "animatemotion",
  "use",
  "style",
  "iframe",
  "object",
  "embed",
]);

const BLOCKED_DOM_TAGS = new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "base",
  "meta",
  "link",
]);

const URL_ATTRS = new Set([
  "href",
  "src",
  "action",
  "formaction",
  "xlink:href",
  "poster",
]);

function normalizeUriForCheck(rawVal) {
  if (typeof rawVal !== "string") return "";
  return rawVal.replace(/[\u0000-\u001f\u007f]+/g, "").trim();
}

function isUnsafeStyleValue(rawVal) {
  if (typeof rawVal !== "string") return false;
  const cleaned = rawVal
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .replace(/\\/g, "")
    .toLowerCase();
  if (/expression\s*\(/.test(cleaned)) return true;
  if (/url\s*\(\s*['"]?\s*(?:javascript|vbscript|data)\s*:/.test(cleaned)) return true;
  return false;
}

function isSafeSvgHref(rawVal) {
  const clean = normalizeUriForCheck(rawVal);
  if (!clean) return false;
  const compact = clean.replace(/\s+/g, "").toLowerCase();
  if (compact.startsWith("//") || compact.startsWith("/\\")) return false;
  if (compact.startsWith("javascript:") || compact.startsWith("vbscript:") || compact.startsWith("data:")) {
    return false;
  }
  if (clean.startsWith("#")) return true;
  if (clean.startsWith("/brand/svg/")) {
    if (clean.includes("\\")) return false;
    const pathPart = clean.split(/[?#]/, 1)[0];
    if (pathPart.includes("//")) return false;
    let decoded;
    try {
      decoded = decodeURIComponent(pathPart);
    } catch (_) {
      return false;
    }
    if (decoded.includes("\\") || decoded.includes("//")) return false;
    const segments = decoded.split("/");
    if (segments.some((seg) => seg === "..")) return false;
    if (!decoded.startsWith("/brand/svg/")) return false;
    return /^\/brand\/svg\/[A-Za-z0-9._\-/]+$/.test(pathPart);
  }
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "https:";
  } catch (_) {
    return false;
  }
}

function isSafeAttrUrl(rawVal) {
  const clean = normalizeUriForCheck(rawVal);
  if (!clean) return true;
  const compact = clean.replace(/\s+/g, "").toLowerCase();
  if (compact.startsWith("//") || compact.startsWith("/\\")) return false;
  if (compact.startsWith("javascript:") || compact.startsWith("vbscript:")) return false;
  if (
    compact.startsWith("data:text/html") ||
    compact.startsWith("data:image/svg+xml") ||
    compact.startsWith("data:application/xhtml+xml") ||
    compact.startsWith("data:text/javascript") ||
    compact.startsWith("data:application/javascript")
  ) {
    return false;
  }
  return true;
}

function getElementTagLower(el) {
  if (!el) return "";
  return String(el.localName || el.tagName || el.nodeName || "").toLowerCase();
}

function isBlockedSvgTag(el) {
  return BLOCKED_SVG_TAGS.has(getElementTagLower(el));
}

function isBlockedDomTag(tag, parentEl) {
  const lower = String(tag || "").trim().toLowerCase();
  if (!lower || BLOCKED_DOM_TAGS.has(lower)) return true;
  const parentNs = parentEl && parentEl.namespaceURI;
  const parentTag = getElementTagLower(parentEl);
  if ((parentNs === SVG_NS && parentTag !== "foreignobject") && BLOCKED_SVG_TAGS.has(lower)) {
    return true;
  }
  return false;
}

function isSafeDomAttr(attrKey, attrVal) {
  const lowerKey = String(attrKey || "").trim().toLowerCase();
  if (!lowerKey) return false;
  if (/^on/.test(lowerKey)) return false;
  if (lowerKey === "style" && isUnsafeStyleValue(attrVal)) return false;
  if (URL_ATTRS.has(lowerKey) || lowerKey.endsWith(":href")) {
    return isSafeAttrUrl(attrVal);
  }
  return true;
}

function sanitizeSvgTree(root) {
  if (!root || typeof root.querySelectorAll !== "function") return root;
  if (isBlockedSvgTag(root)) return null;
  const descendants = Array.from(root.querySelectorAll("*"));
  for (const el of descendants) {
    if (isBlockedSvgTag(el) && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  const all = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of all) {
    if (!el.attributes) continue;
    const toRemove = [];
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i];
      const attrName = attr.name;
      const lowerName = String(attrName || "").toLowerCase();
      const attrVal = attr.value;
      if (/^on/i.test(lowerName)) {
        toRemove.push({ name: attrName, ns: attr.namespaceURI, local: attr.localName });
      } else if (lowerName === "style" && isUnsafeStyleValue(attrVal)) {
        toRemove.push({ name: attrName, ns: attr.namespaceURI, local: attr.localName });
      } else if (lowerName === "href" || lowerName === "xlink:href" || lowerName.endsWith(":href")) {
        if (!isSafeSvgHref(attrVal)) {
          toRemove.push({ name: attrName, ns: attr.namespaceURI, local: attr.localName });
        }
      }
    }
    for (const item of toRemove) {
      if (item.ns && item.local && typeof el.removeAttributeNS === "function") {
        el.removeAttributeNS(item.ns, item.local);
      }
      if (typeof el.removeAttribute === "function") {
        el.removeAttribute(item.name);
      }
    }
  }
  return root;
}

function parseSvgMarkup(markup, doc) {
  const trimmed = String(markup || "").trim();
  if (!trimmed) return null;
  if (typeof DOMParser !== "function") return null;
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(trimmed, "image/svg+xml");
    const parseErr = parsed.querySelector("parsererror");
    const svgEl = parsed.documentElement;
    if (!parseErr && svgEl && getElementTagLower(svgEl) === "svg") {
      const imported = typeof doc.importNode === "function" ? doc.importNode(svgEl, true) : svgEl;
      return sanitizeSvgTree(imported);
    }
  } catch (_) {}
  return null;
}

function replaceElementChildren(parent, children) {
  if (typeof parent.replaceChildren === "function") {
    parent.replaceChildren(...children);
    return;
  }
  while (parent.firstChild) parent.removeChild(parent.firstChild);
  for (const child of children) parent.appendChild(child);
}

function createElementForParent(doc, tag, parentEl) {
  const lower = String(tag || "div").toLowerCase();
  const parentNs = parentEl && parentEl.namespaceURI;
  const parentTag = parentEl && parentEl.tagName ? parentEl.tagName.toLowerCase() : "";
  const inSvg = lower === "svg" || (parentNs === SVG_NS && parentTag !== "foreignobject");
  if (inSvg && typeof doc.createElementNS === "function") {
    return doc.createElementNS(SVG_NS, tag);
  }
  return doc.createElement(tag);
}

export function applyPatchBuffer(containerEl, uint8Array) {
  if (!containerEl) return 0;
  const bytes = ensureBytes(uint8Array);
  if (bytes.byteLength === 0) return 0;

  const doc = containerEl.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) {
    throw new Error("No Document available for applyPatchBuffer");
  }

  const nodes = getNodeMap(containerEl);
  const ops = decodePatchBuffer(bytes);
  let rootFrag = null;

  for (const item of ops) {
    if (item.op === OP_CREATE_ELEM) {
      const parentEl = item.parentId === 0 ? containerEl : nodes.get(item.parentId) || null;
      if (isBlockedDomTag(item.tag, parentEl)) {
        nodes.delete(item.id);
        continue;
      }
      const el = createElementForParent(doc, item.tag, parentEl);
      if (el.dataset) {
        el.dataset.csgId = String(item.id);
      } else if (typeof el.setAttribute === "function") {
        el.setAttribute("data-csg-id", String(item.id));
      }
      if (item.parentId === 0) {
        if (!rootFrag && typeof doc.createDocumentFragment === "function") {
          rootFrag = doc.createDocumentFragment();
        }
        (rootFrag || containerEl).appendChild(el);
      } else if (parentEl) {
        parentEl.appendChild(el);
      }
      nodes.set(item.id, el);
    } else if (item.op === OP_SET_TEXT) {
      const el = nodes.get(item.id);
      if (el) el.textContent = item.text;
    } else if (item.op === OP_SET_ATTR) {
      const el = nodes.get(item.id);
      if (el) {
        const lowerKey = String(item.key || "").trim().toLowerCase();
        if (!isSafeDomAttr(item.key, item.val)) {
          continue;
        }
        if (lowerKey === "value" && "value" in el) {
          el.value = item.val;
        } else if (lowerKey === "xlink:href" && typeof el.setAttributeNS === "function") {
          el.setAttributeNS(XLINK_NS, "xlink:href", item.val);
        } else {
          el.setAttribute(item.key, item.val);
        }
      }
    } else if (item.op === OP_REMOVE_ATTR) {
      const el = nodes.get(item.id);
      if (el) el.removeAttribute(item.key);
    } else if (item.op === OP_SET_STYLE) {
      const el = nodes.get(item.id);
      if (el && el.style) {
        if (item.val === "") {
          if (typeof el.style.removeProperty === "function") el.style.removeProperty(item.prop);
          else el.style.setProperty(item.prop, "");
        } else if (!isUnsafeStyleValue(item.val)) {
          el.style.setProperty(item.prop, item.val);
        }
      }
    } else if (item.op === OP_REMOVE_NODE) {
      const el = nodes.get(item.id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
      nodes.delete(item.id);
    } else if (item.op === OP_CLEAR_ROOT) {
      replaceElementChildren(containerEl, []);
      nodes.clear();
      rootFrag = null;
    } else if (item.op === OP_SET_SVG) {
      const el = nodes.get(item.id);
      if (el) {
        const parsedSvg = parseSvgMarkup(item.svg, doc);
        if (parsedSvg) {
          const isTargetSvg = el.tagName && el.tagName.toLowerCase() === "svg";
          if (isTargetSvg) {
            if (parsedSvg.attributes) {
              for (let i = 0; i < parsedSvg.attributes.length; i++) {
                const a = parsedSvg.attributes[i];
                const lowerName = String(a.name || "").toLowerCase();
                if (lowerName === "data-csg-id") continue;
                if (!isSafeDomAttr(a.name, a.value)) continue;
                if ((lowerName === "href" || lowerName === "xlink:href" || lowerName.endsWith(":href")) && !isSafeSvgHref(a.value)) {
                  continue;
                }
                el.setAttribute(a.name, a.value);
              }
            }
            const kids = [];
            while (parsedSvg.firstChild) {
              kids.push(parsedSvg.removeChild(parsedSvg.firstChild));
            }
            replaceElementChildren(el, kids);
          } else {
            replaceElementChildren(el, [parsedSvg]);
          }
        }
      }
    } else if (item.op === OP_REPLACE_CHILDREN) {
      const parentEl = item.parentId === 0 ? containerEl : nodes.get(item.parentId);
      if (parentEl) {
        const kids = [];
        for (const cid of item.childIds) {
          const child = nodes.get(cid);
          if (child) kids.push(child);
        }
        replaceElementChildren(parentEl, kids);
        if (item.parentId === 0) rootFrag = null;
      }
    }
  }

  if (rootFrag) containerEl.appendChild(rootFrag);
  _lastActiveContainer = containerEl;
  return ops.length;
}

function createWasiImports() {
  const noop = () => 0;
  return {
    wasi_snapshot_preview1: {
      proc_exit: (code) => {
        throw new Error(`wasi proc_exit(${code})`);
      },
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

function findExistingWasm() {
  if (_wasmInstance && _wasmInstance.exports) return _wasmInstance;
  if (typeof window === "undefined") return null;

  const candidates = [window.csgRuntime, window.CSGRuntime];
  for (const rt of candidates) {
    if (!rt) continue;
    if (rt.instance && rt.instance.exports) {
      _wasmInstance = rt.instance;
      return _wasmInstance;
    }
    if (rt.exports && rt.exports.memory) {
      _wasmInstance = { exports: rt.exports };
      return _wasmInstance;
    }
  }
  return null;
}

export async function ensureWasmInstance(wasmUrl = "/cantseegravity.wasm") {
  const existing = findExistingWasm();
  if (existing) return existing;
  if (_wasmPromise) return _wasmPromise;

  _wasmPromise = (async () => {
    const imports = createWasiImports();
    const resp = await fetch(wasmUrl);
    if (!resp.ok) {
      throw new Error(`Failed to fetch WASM module from ${wasmUrl}: HTTP ${resp.status}`);
    }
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
    if (typeof instance.exports._initialize === "function") {
      instance.exports._initialize();
    }
    _wasmInstance = instance;
    return instance;
  })();

  try {
    return await _wasmPromise;
  } catch (err) {
    _wasmPromise = null;
    throw err;
  }
}

function ensureWasmInitialized(instance) {
  const ex = instance.exports;
  if (_wasmInitializedByApplier) return;
  if (typeof window !== "undefined" && (window.csgRuntime || window.CSGRuntime)) {
    return;
  }
  if (typeof ex.csg_wasm_init === "function") {
    const w = typeof window !== "undefined" ? window.innerWidth || 1280 : 1280;
    const h = typeof window !== "undefined" ? window.innerHeight || 720 : 720;
    ex.csg_wasm_init(w, h);
    _wasmInitializedByApplier = true;
  }
}

function resolveEventCode(eventType) {
  if (typeof eventType === "number" && Number.isInteger(eventType)) return eventType;
  if (typeof eventType === "string") {
    const code = EVENT_NAME_TO_CODE[eventType.trim().toLowerCase()];
    if (code) return code;
  }
  throw new Error(`Unsupported VDOM event type: ${String(eventType)}`);
}

function bindDelegatedEvents(containerEl) {
  if (!containerEl || _delegatedBound.has(containerEl)) return;
  if (typeof containerEl.addEventListener !== "function") return;
  _delegatedBound.add(containerEl);

  const findId = (target) => {
    const el = target && typeof target.closest === "function" ? target.closest("[data-csg-id]") : null;
    if (!el || (typeof containerEl.contains === "function" && !containerEl.contains(el))) return 0;
    const raw = el.dataset ? el.dataset.csgId : el.getAttribute("data-csg-id");
    const id = Number(raw);
    return Number.isFinite(id) ? id : 0;
  };

  containerEl.addEventListener("click", (ev) => {
    const id = findId(ev.target);
    if (id > 0) dispatchEvent(id, EV_CLICK, "", containerEl);
  });
  containerEl.addEventListener("input", (ev) => {
    const id = findId(ev.target);
    if (id > 0) dispatchEvent(id, EV_INPUT, ev.target && ev.target.value ? ev.target.value : "", containerEl);
  });
  containerEl.addEventListener("submit", (ev) => {
    const id = findId(ev.target);
    if (id > 0) {
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      dispatchEvent(id, EV_SUBMIT, "", containerEl);
    }
  });
  containerEl.addEventListener("keydown", (ev) => {
    const id = findId(ev.target);
    if (id > 0) dispatchEvent(id, EV_KEYDOWN, ev.key || "", containerEl);
  });
}

export async function mountSurface(surfaceId, containerEl, options = {}) {
  if (!containerEl) {
    throw new Error("mountSurface requires a target containerEl");
  }
  const instance = options.instance || (await ensureWasmInstance(options.wasmUrl || "/cantseegravity.wasm"));
  const ex = instance.exports;
  let patchLen = 0;
  let patchPtr = 0;
  let usedIsolatedExport = false;

  if (
    typeof ex.csg_wasm_mount_surface_slot === "function" &&
    typeof ex.csg_wasm_slot_patch_ptr === "function" &&
    typeof ex.csg_wasm_slot_patch_len === "function"
  ) {
    patchLen = ex.csg_wasm_mount_surface_slot(surfaceId);
    patchPtr = ex.csg_wasm_slot_patch_ptr();
    usedIsolatedExport = true;
  } else if (
    typeof ex.csg_wasm_mount_port === "function" &&
    typeof ex.csg_wasm_patch_ptr === "function"
  ) {
    ensureWasmInitialized(instance);
    patchLen = ex.csg_wasm_mount_port(surfaceId);
    patchPtr = ex.csg_wasm_patch_ptr();
  } else {
    throw new Error("WASM instance does not export csg_wasm_mount_surface_slot or csg_wasm_mount_port");
  }

  let opsApplied = 0;
  if (patchLen > 0) {
    const bytes = new Uint8Array(ex.memory.buffer, patchPtr, patchLen).slice();
    opsApplied = applyPatchBuffer(containerEl, bytes);
  }
  if (options.bindEvents !== false) {
    bindDelegatedEvents(containerEl);
  }
  _lastActiveContainer = containerEl;
  return { surfaceId, patchLen, opsApplied, usedIsolatedExport, instance };
}

export function dispatchEvent(nodeId, eventType, payload = "", containerEl = null) {
  const instance = findExistingWasm();
  if (!instance || !instance.exports) {
    return { patchLen: 0, opsApplied: 0 };
  }
  const ex = instance.exports;
  if (typeof ex.csg_wasm_dispatch_event !== "function") {
    return { patchLen: 0, opsApplied: 0 };
  }
  ensureWasmInitialized(instance);
  const evCode = resolveEventCode(eventType);
  const encoded = typeof payload === "string"
    ? _textEncoder.encode(payload)
    : ensureBytes(payload);
  const cap = typeof ex.csg_wasm_scratch_cap === "function" ? ex.csg_wasm_scratch_cap() : 0;
  const len = Math.min(encoded.byteLength, cap);
  if (len > 0 && typeof ex.csg_wasm_scratch_ptr === "function") {
    const ptr = ex.csg_wasm_scratch_ptr();
    new Uint8Array(ex.memory.buffer, ptr, len).set(encoded.subarray(0, len));
  }
  const patchLen = ex.csg_wasm_dispatch_event(nodeId, evCode, len);
  let opsApplied = 0;
  const target =
    containerEl ||
    _lastActiveContainer ||
    (typeof window !== "undefined" && window.CSGRuntime && window.CSGRuntime.rootEl) ||
    null;
  if (patchLen > 0 && target && typeof ex.csg_wasm_patch_ptr === "function") {
    const ptr = ex.csg_wasm_patch_ptr();
    const bytes = new Uint8Array(ex.memory.buffer, ptr, patchLen).slice();
    opsApplied = applyPatchBuffer(target, bytes);
  }
  return { patchLen, opsApplied };
}

const api = {
  OP_CREATE_ELEM,
  OP_SET_TEXT,
  OP_SET_ATTR,
  OP_REMOVE_ATTR,
  OP_SET_STYLE,
  OP_REMOVE_NODE,
  OP_CLEAR_ROOT,
  OP_SET_SVG,
  OP_REPLACE_CHILDREN,
  EV_CLICK,
  EV_INPUT,
  EV_SUBMIT,
  EV_KEYDOWN,
  getMode,
  shouldUseCustom,
  setDefaultMode,
  decodePatchBuffer,
  applyPatchBuffer,
  ensureWasmInstance,
  mountSurface,
  dispatchEvent,
};

if (typeof window !== "undefined") {
  window.CSGVdomApplier = api;
}

export default api;
