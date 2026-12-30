/*
 * Darkmatter QR Sync Enrollment & Scanner Modal
 * StandardModal (max-w-lg, 512px) on bg-card grounded in docs/sync/qr-enrollment-spec.md,
 * remoteSyncHub.js, and src/daemon/darkmatter_daemon.h.
 *
 * Renders:
 *   - 240x240px crisp inline SVG QR (from C11 core via /assets/qr_render.mjs)
 *     with >=4-module quiet zone (#ffffff bg, #0d0d11 modules) and optional
 *     Estrogen syringe center badge (/brand/svg/qr-center-badge.svg)
 *   - 5x5 numbered grid of all 25 sync chain words
 *     (click any word to copy, plus "Copy all 25 words" with copied flash)
 *   - 7 real states: generating, ready, copied, expired, scanning, scanned, failed
 *   - Scanner tab: getUserMedia + BarcodeDetector (where supported), camera permission
 *     handling, graceful fallback message, and manual paste fallback feeding
 *     POST /api/sync/qr-redeem (fallback POST /v1/trust/qr-redeem).
 *   - Enforces zero innerHTML with untrusted data (strict DOMParser SVG sanitizer)
 *     and strict URL/URI validation blocking javascript:/data:/vbscript:.
 *   - Stores enrolled bearer token ONLY in localStorage["csg.sync.token.v1"],
 *     never inside localStorage["csg.sync.sessions.v1"] (metadata only).
 *   - Supports ?ab=qrsync&mode=js|custom A/B toggle via window.CSGVdomApplier.
 */

export const QR_MODAL_STATES = Object.freeze([
  "generating",
  "ready",
  "copied",
  "expired",
  "scanning",
  "scanned",
  "failed",
]);

export const QR_SPEC_LIMITS = Object.freeze({
  WORD_COUNT: 25,
  DEFAULT_TTL_SEC: 1800,
  DAEMON_TTL_SEC: 300,
  MIN_TTL_SEC: 30,
  MAX_TTL_SEC: 3600,
  MODAL_WIDTH_PX: 512,
  QR_SIZE_PX: 240,
  QUIET_ZONE_MODULES: 4,
});

export const QR_SYNC_SURFACE_ID = 37; /* CSG_SURF_ID_QRSYNC */
export const QR_CENTER_BADGE_PATH = "/brand/svg/qr-center-badge.svg";
export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";
export const SYNC_SESSIONS_STORAGE_KEY = "csg.sync.sessions.v1";

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

const BLOCKED_URI_SCHEMES = Object.freeze([
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "filesystem:",
  "blob:",
  "about:",
]);

const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "defs",
  "clippath",
  "lineargradient",
  "radialgradient",
  "stop",
  "title",
  "image",
]);

const SENSITIVE_SESSION_KEYS = Object.freeze([
  "token",
  "enrolledToken",
  "bearer",
  "accessToken",
  "refreshToken",
  "secret",
  "chain_seed",
  "chainSeed",
  "enroll_code",
  "enrollCode",
  "code",
  "phrase",
  "words",
  "syncWords",
  "password",
  "apiKey",
]);

const FOCUSABLE_SEL =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const QR_MODAL_SHELL_STYLE_ID = "qr-modal-shell-style";

const J2W_QR_NODE = Object.freeze({
  modalOpen: 611,
  toggleWords: 612,
  clipboardCopy: 613,
  modalDismiss: 614,
});
const J2W_EV_CLICK = 1 << 1;

function dispatchQrJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    return typeof globalThis !== "undefined" && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

export function getEnrolledBearerToken(storage = null) {
  const st = resolveStorage(storage);
  if (!st || typeof st.getItem !== "function") return null;
  try {
    const val = st.getItem(SYNC_TOKEN_STORAGE_KEY);
    return typeof val === "string" && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveEnrolledBearerToken(token, storage = null) {
  const st = resolveStorage(storage);
  if (!st || typeof st.setItem !== "function") return false;
  try {
    const clean = typeof token === "string" ? token.trim() : "";
    if (!clean) {
      if (typeof st.removeItem === "function") st.removeItem(SYNC_TOKEN_STORAGE_KEY);
      return true;
    }
    st.setItem(SYNC_TOKEN_STORAGE_KEY, clean);
    return true;
  } catch {
    return false;
  }
}

function sanitizeSessionMetadata(raw) {
  if (!raw || typeof raw !== "object") return null;
  const copy = {};
  for (const key of Object.keys(raw)) {
    if (SENSITIVE_SESSION_KEYS.includes(key)) continue;
    copy[key] = raw[key];
  }
  const kind = String(copy.kind || "darkmatter-daemon").trim().toLowerCase();
  const id = String(copy.id || copy.deviceId || copy.device_id || "").trim();
  const endpointRaw = typeof copy.endpoint === "string" ? copy.endpoint.trim() : "";
  const endpointCheck = endpointRaw ? validateSyncHubUrl(endpointRaw) : null;
  const endpoint = endpointCheck && endpointCheck.ok ? endpointCheck.url : undefined;
  const host = typeof copy.host === "string" && isSafeHostValue(copy.host) ? copy.host.trim() : undefined;
  const label = String(copy.label || copy.name || id || host || kind).trim();
  const chainId = copy.chainId || copy.syncChainId
    ? String(copy.chainId || copy.syncChainId).trim()
    : undefined;
  if (!id && !endpoint && !host) return null;
  return {
    id: id || `${kind}:${endpoint || host || label}`,
    kind,
    label,
    name: String(copy.name || label).trim(),
    host,
    endpoint,
    chainId,
    isDefault: false,
    online: copy.online !== false,
    capabilities: Array.isArray(copy.capabilities)
      ? [...new Set(copy.capabilities.map(String))]
      : ["sync", "qr"],
    ts: Number.isFinite(Number(copy.ts)) ? Number(copy.ts) : Date.now(),
  };
}

export function recordEnrolledSessionMetadata(meta, storage = null) {
  const st = resolveStorage(storage);
  if (!st || typeof st.getItem !== "function" || typeof st.setItem !== "function") return false;
  const clean = sanitizeSessionMetadata(meta);
  if (!clean) return false;
  try {
    let existing = [];
    const raw = st.getItem(SYNC_SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      existing = Array.isArray(parsed) ? parsed : [];
    }
    const next = [];
    let replaced = false;
    for (const item of existing) {
      const safeItem = sanitizeSessionMetadata(item);
      if (!safeItem) continue;
      if (safeItem.id === clean.id || (clean.endpoint && safeItem.endpoint === clean.endpoint)) {
        next.push({ ...safeItem, ...clean, ts: clean.ts });
        replaced = true;
      } else {
        next.push(safeItem);
      }
    }
    if (!replaced) next.push(clean);
    st.setItem(SYNC_SESSIONS_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/*
 * Strip ASCII whitespace and control characters before scheme checks so inputs
 * like " java\tscript:alert(1)" cannot bypass URL validation.
 */
function stripSchemeObfuscation(raw) {
  const s = String(raw || "");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    out += s[i];
  }
  return out;
}

export function isBlockedUriScheme(raw) {
  if (typeof raw !== "string") return true;
  const compact = stripSchemeObfuscation(raw).toLowerCase();
  for (const scheme of BLOCKED_URI_SCHEMES) {
    if (compact.startsWith(scheme)) return true;
  }
  return false;
}

function isSafeHostValue(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 255) return false;
  if (/[\s/\\@,?#'"%\x00-\x1f\x7f]/.test(trimmed)) return false;
  if (isBlockedUriScheme(trimmed)) return false;
  if (trimmed.startsWith("[")) {
    const m = /^\[([0-9a-fA-F:]+)\](?::(\d{1,5}))?$/.exec(trimmed);
    if (!m) return false;
    if (m[2]) {
      const p = Number(m[2]);
      if (!Number.isInteger(p) || p < 1 || p > 65535) return false;
    }
    return true;
  }
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?)(?::(\d{1,5}))?$/.exec(trimmed);
  if (!m) return false;
  if (m[2]) {
    const p = Number(m[2]);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return false;
  }
  return true;
}

export function validateSyncHubUrl(raw) {
  if (typeof raw !== "string") {
    return { ok: false, blocked: true, error: "Hub URL must be a string", url: "" };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, blocked: true, error: "Hub URL must not be empty", url: "" };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed) || isBlockedUriScheme(trimmed)) {
    return { ok: false, blocked: true, error: "Blocked URI scheme", url: "" };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, blocked: true, error: "Invalid hub URL", url: "" };
  }
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "http:" && protocol !== "https:") {
    return { ok: false, blocked: true, error: `Unsupported hub protocol: ${protocol}`, url: "" };
  }
  if (parsed.username || parsed.password || !parsed.hostname) {
    return { ok: false, blocked: true, error: "Hub URL must not contain credentials", url: "" };
  }
  return {
    ok: true,
    blocked: false,
    url: parsed.origin + (parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "")),
    origin: parsed.origin,
    host: parsed.host,
    protocol,
  };
}

export function validateSyncUri(raw) {
  if (typeof raw !== "string") {
    return { ok: false, blocked: true, error: "URI must be a string", uri: "" };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, blocked: true, error: "URI must not be empty", uri: "" };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed) || isBlockedUriScheme(trimmed)) {
    return { ok: false, blocked: true, error: "Blocked URI scheme", uri: "" };
  }
  const lower = stripSchemeObfuscation(trimmed).toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) {
    const check = validateSyncHubUrl(trimmed);
    if (!check.ok) return { ok: false, blocked: true, error: check.error, uri: "" };
    return { ok: true, blocked: false, uri: trimmed, scheme: check.protocol, hub: check.url };
  }
  if (!lower.startsWith("darkmatter://sync")) {
    return { ok: false, blocked: true, error: "URI must use http(s):// or darkmatter://sync", uri: "" };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, blocked: true, error: "Malformed darkmatter://sync URI", uri: "" };
  }
  if (parsed.protocol.toLowerCase() !== "darkmatter:" || parsed.hostname.toLowerCase() !== "sync") {
    return { ok: false, blocked: true, error: "URI host must be darkmatter://sync", uri: "" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, blocked: true, error: "Sync URI must not contain credentials", uri: "" };
  }
  const codeRaw = (parsed.searchParams.get("code") || parsed.searchParams.get("enroll_code") || "").trim().toLowerCase();
  if (codeRaw && !/^[0-9a-f]{32}$/.test(codeRaw)) {
    return { ok: false, blocked: true, error: "Sync URI code must be 32 lowercase hex chars", uri: "" };
  }
  const hubParam = parsed.searchParams.get("hub");
  let hubUrl = "";
  let hubHost = "";
  if (hubParam) {
    const candidate = /^https?:\/\//i.test(hubParam) ? hubParam : `http://${hubParam}`;
    const hubCheck = validateSyncHubUrl(candidate);
    if (!hubCheck.ok) {
      return { ok: false, blocked: true, error: `Invalid hub in sync URI: ${hubCheck.error}`, uri: "" };
    }
    hubUrl = hubCheck.url;
    hubHost = hubCheck.host;
  }
  return {
    ok: true,
    blocked: false,
    uri: trimmed,
    scheme: "darkmatter:",
    code: codeRaw || undefined,
    hub: hubUrl || undefined,
    host: hubHost || undefined,
  };
}

export function parseSyncUri(raw) {
  const res = validateSyncUri(raw);
  if (!res.ok) return { ok: false, error: res.error, blocked: res.blocked };
  if (res.scheme !== "darkmatter:") {
    return { ok: false, error: "Expected darkmatter://sync URI" };
  }
  if (!res.code) {
    return { ok: false, error: "darkmatter://sync URI missing 32-hex code" };
  }
  return {
    ok: true,
    payload: {
      v: 2,
      host: res.host || "127.0.0.1",
      hub: res.hub,
      enroll_code: res.code,
      uri: res.uri,
      exp: Math.floor(Date.now() / 1000) + QR_SPEC_LIMITS.DAEMON_TTL_SEC,
    },
  };
}

export function shouldUseCustomQrSync() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(
      applier &&
      typeof applier.shouldUseCustom === "function" &&
      applier.shouldUseCustom("qrsync")
    );
  } catch {
    return false;
  }
}

export function mountQrSyncSurfaceAB(containerEl, opts = {}) {
  if (!containerEl || !shouldUseCustomQrSync()) {
    return { mode: "js", mounted: false };
  }
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") {
    return { mode: "custom", mounted: false, reason: "no_mount_surface" };
  }
  const surfaceId = typeof opts.surfaceId === "number" ? opts.surfaceId : QR_SYNC_SURFACE_ID;
  Promise.resolve(
    applier.mountSurface(surfaceId, containerEl, {
      bindEvents: Boolean(opts.bindEvents),
      surface: "qrsync",
    })
  ).catch(() => {});
  return { mode: "custom", mounted: true, surfaceId };
}

const QR_MODAL_SHELL_CSS = `
@keyframes modalFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes backdropFadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}
@keyframes modalScaleIn {
  from { opacity: 0; transform: translate3d(0, 6px, 0) scale(0.97); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes modalScaleOut {
  from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  to { opacity: 0; transform: translate3d(0, 4px, 0) scale(0.97); }
}
@keyframes qrSpinnerRotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.animate-modalFadeIn {
  animation: modalFadeIn 160ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.animate-backdropFadeIn {
  animation: modalFadeIn 160ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.animate-modalScaleIn {
  animation: modalScaleIn 160ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
#qr-sync-backdrop.is-closing,
#qr-sync-backdrop[data-closing] {
  animation: backdropFadeOut 140ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  pointer-events: none;
}
#qr-sync-frame.is-closing,
#qr-sync-frame[data-closing] {
  animation: modalScaleOut 140ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  pointer-events: none;
}
#qr-sync-modal.is-closing,
#qr-sync-modal[data-closing] {
  pointer-events: none;
}
.csg-qr-spinner {
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  border: 2px solid var(--border, rgba(255, 255, 255, 0.14));
  border-top-color: var(--foreground, #ffffff);
  animation: qrSpinnerRotate 700ms linear infinite;
}
#qr-sync-frame {
  border-radius: 16px !important;
}
#qr-sync-frame [role="tablist"] {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
#qr-sync-frame [role="tablist"] [role="tab"] {
  flex: 1 1 0;
  min-width: 0;
  min-height: 36px;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  border-radius: 8px;
}
#qr-sync-frame [role="tablist"] [role="tab"][aria-selected="true"] {
  background: var(--primary, #d6006c) !important;
  color: var(--primary-foreground, #ffffff) !important;
  border-color: transparent !important;
}
#qr-sync-frame [role="tablist"] [role="tab"][aria-selected="false"] {
  background: var(--secondary, rgba(255, 255, 255, 0.08)) !important;
  color: var(--secondary-foreground, #d1d1d9) !important;
  border-color: var(--border, rgba(255, 255, 255, 0.08)) !important;
}
#qr-sync-words-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
}
#qr-sync-svg-slot {
  max-width: 100%;
}
#qr-sync-svg-slot[data-qr-slot-fallback] {
  background: var(--muted, rgba(255, 255, 255, 0.05)) !important;
  color: var(--secondary-foreground, #bcbdc6) !important;
  border: 1px solid var(--card-border, var(--border, rgba(255, 255, 255, 0.08))) !important;
  box-shadow: none !important;
}
@media (max-width: 640px) {
  #qr-sync-positioner {
    padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)) !important;
  }
  #qr-sync-frame {
    padding: 16px !important;
    max-height: calc(100dvh - max(24px, env(safe-area-inset-top) + env(safe-area-inset-bottom))) !important;
    overflow-x: hidden;
  }
  #qr-sync-frame [role="tablist"] [role="tab"] {
    min-height: 40px;
    padding: 0 10px;
    font-size: 12.5px;
  }
  #qr-sync-words-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  #qr-sync-svg-slot {
    width: min(240px, 100%) !important;
    height: min(240px, calc(100vw - 64px)) !important;
  }
  #qr-scan-video {
    width: min(220px, 100%) !important;
    height: min(220px, calc(100vw - 80px)) !important;
  }
}
@media (max-width: 380px) {
  #qr-sync-words-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
[data-modal-shell][data-closed] {
  animation: none;
  transition: none;
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .animate-modalFadeIn,
  .animate-backdropFadeIn,
  .animate-modalScaleIn,
  #qr-sync-backdrop.is-closing,
  #qr-sync-backdrop[data-closing],
  #qr-sync-frame.is-closing,
  #qr-sync-frame[data-closing],
  .csg-qr-spinner {
    animation: none !important;
  }
}
`;

const BTN_PRIMARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_SECONDARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_ICON_CLASS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 rounded-md";

const ICON_PATHS = Object.freeze({
  copy: "M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z",
  check: "M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z",
  close: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  alert: "M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z",
});

function clearElementChildren(el) {
  if (!el) return;
  if (typeof el.replaceChildren === "function") {
    el.replaceChildren();
    return;
  }
  while (el.firstChild) el.removeChild(el.firstChild);
}

function createIconSvgElement(doc, kind) {
  const pathData = ICON_PATHS[kind];
  if (!pathData || typeof doc.createElementNS !== "function") return null;
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(SVG_NS, "path");
  path.setAttribute("d", pathData);
  svg.appendChild(path);
  return svg;
}

function setButtonIcon(btn, kind) {
  if (!btn) return;
  const doc = btn.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return;
  const svg = createIconSvgElement(doc, kind);
  clearElementChildren(btn);
  if (svg) btn.appendChild(svg);
}

function sanitizeSvgNodeTree(root) {
  if (!root || !root.nodeName) return null;
  const rootTag = root.nodeName.toLowerCase();
  if (rootTag !== "svg") return null;

  const walk = (el) => {
    const children = Array.from(el.childNodes || []);
    for (const child of children) {
      if (child.nodeType === 1) {
        const tag = String(child.nodeName || "").toLowerCase();
        if (!ALLOWED_SVG_TAGS.has(tag)) {
          el.removeChild(child);
          continue;
        }
        if (child.attributes) {
          const drop = [];
          for (let i = 0; i < child.attributes.length; i++) {
            const attr = child.attributes[i];
            const name = String(attr.name || "");
            const lower = name.toLowerCase();
            const val = String(attr.value || "").trim();
            if (lower.startsWith("on") || lower === "style") {
              drop.push(name);
              continue;
            }
            if (lower === "href" || lower === "xlink:href") {
              const safeLocalRef = val.startsWith("#") && /^[#][A-Za-z0-9._-]+$/.test(val);
              const safeBadge = tag === "image" && val === QR_CENTER_BADGE_PATH;
              if (!safeLocalRef && !safeBadge) {
                drop.push(name);
              }
              continue;
            }
            if (val.toLowerCase().includes("javascript:") || val.toLowerCase().includes("vbscript:")) {
              drop.push(name);
            }
          }
          for (const name of drop) {
            child.removeAttribute(name);
            if (name.toLowerCase() === "xlink:href" && typeof child.removeAttributeNS === "function") {
              child.removeAttributeNS(XLINK_NS, "href");
            }
          }
        }
        walk(child);
      } else if (child.nodeType !== 3) {
        el.removeChild(child);
      }
    }
  };

  if (root.attributes) {
    const dropRoot = [];
    for (let i = 0; i < root.attributes.length; i++) {
      const name = String(root.attributes[i].name || "");
      const lower = name.toLowerCase();
      if (lower.startsWith("on") || lower === "style") dropRoot.push(name);
    }
    for (const name of dropRoot) root.removeAttribute(name);
  }
  walk(root);
  return root;
}

function attachEstrogenCenterBadgeIfNeeded(svgEl, doc) {
  if (!svgEl || !doc || typeof doc.createElementNS !== "function") return;
  if (svgEl.getAttribute("data-qr-center-mark") !== "1") return;
  if (svgEl.querySelector && svgEl.querySelector(".csg-qr-center-badge")) return;
  const vb = (svgEl.getAttribute("viewBox") || "").trim().split(/\s+/).map(Number);
  if (vb.length !== 4 || !vb.every(Number.isFinite) || vb[2] <= 0 || vb[3] <= 0) return;
  const badgeSize = Math.round(vb[2] * 0.2 * 100) / 100;
  const x = Math.round(((vb[2] - badgeSize) / 2) * 100) / 100;
  const y = Math.round(((vb[3] - badgeSize) / 2) * 100) / 100;
  const img = doc.createElementNS(SVG_NS, "image");
  img.setAttribute("href", QR_CENTER_BADGE_PATH);
  img.setAttribute("x", String(x));
  img.setAttribute("y", String(y));
  img.setAttribute("width", String(badgeSize));
  img.setAttribute("height", String(badgeSize));
  img.setAttribute("class", "csg-qr-center-badge");
  img.setAttribute("aria-hidden", "true");
  svgEl.appendChild(img);
}

function mountSanitizedSvg(containerEl, svgMarkup) {
  if (!containerEl || typeof svgMarkup !== "string") return false;
  const trimmed = svgMarkup.trim();
  if (!trimmed.startsWith("<svg") || typeof DOMParser !== "function") return false;
  const doc = containerEl.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return false;
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(trimmed, "image/svg+xml");
    if (!parsed || parsed.querySelector("parsererror")) return false;
    const rawSvg = parsed.documentElement;
    if (!rawSvg || rawSvg.nodeName.toLowerCase() !== "svg") return false;
    const imported = typeof doc.importNode === "function" ? doc.importNode(rawSvg, true) : rawSvg;
    const clean = sanitizeSvgNodeTree(imported);
    if (!clean) return false;
    attachEstrogenCenterBadgeIfNeeded(clean, doc);
    if (typeof containerEl.replaceChildren === "function") {
      containerEl.replaceChildren(clean);
    } else {
      clearElementChildren(containerEl);
      containerEl.appendChild(clean);
    }
    return true;
  } catch {
    return false;
  }
}

function createEl(doc, tag, attrs = {}, text = "") {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    el.setAttribute(k, v === true ? "" : String(v));
  }
  if (text) el.textContent = text;
  return el;
}

function buildQrModalDom(doc, rootId) {
  const root = createEl(doc, "div", {
    id: rootId,
    hidden: true,
    "data-qr-state": "generating",
    "data-qr-mode": "present",
    "aria-hidden": "true",
    "data-csg-dynamic-root": "1",
  });

  const backdrop = createEl(doc, "div", {
    id: "qr-sync-backdrop",
    role: "presentation",
    "data-modal-shell": "",
    "data-closed": "",
    "data-testid": "modal-backdrop",
    hidden: true,
    class: "fixed inset-0 animate-backdropFadeIn bg-black/55 backdrop-blur-[2px] z-[5000]",
  });
  backdrop.style.userSelect = "none";
  backdrop.style.webkitUserSelect = "none";
  backdrop.style.background = "rgba(0, 0, 0, 0.55)";
  backdrop.style.backdropFilter = "blur(2px)";
  backdrop.style.webkitBackdropFilter = "blur(2px)";

  const positioner = createEl(doc, "div", {
    id: "qr-sync-positioner",
    class:
      "flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0 pointer-events-none",
  });

  const frame = createEl(doc, "div", {
    id: "qr-sync-frame",
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": "qr-sync-title",
    tabindex: "-1",
    "data-modal-shell": "",
    "data-closed": "",
    "data-base-ui-focusable": "",
    hidden: true,
    class:
      "agy-dialog relative pointer-events-auto shadow-2xl max-h-full bg-card border border-card-border rounded-2xl flex flex-col outline-none w-full p-5 max-w-lg animate-modalScaleIn",
  });

  const header = createEl(doc, "div", {
    id: "qr-sync-header",
    class: "flex items-center mb-4 justify-between gap-2",
  });
  const title = createEl(
    doc,
    "h2",
    { id: "qr-sync-title", class: "text-lg font-medium text-foreground" },
    "Link Device with Sync Chain"
  );
  const headerBtns = createEl(doc, "div", { class: "flex items-center gap-1 shrink-0" });
  const copyBtn = createEl(doc, "button", {
    id: "qr-copy-all-words",
    type: "button",
    class: BTN_ICON_CLASS,
    title: "Copy 25 sync words",
    "aria-label": "Copy 25 sync words",
  });
  setButtonIcon(copyBtn, "copy");
  const closeBtn = createEl(doc, "button", {
    id: "qr-sync-close",
    type: "button",
    class: BTN_ICON_CLASS,
    title: "Close",
    "aria-label": "Close",
  });
  setButtonIcon(closeBtn, "close");
  headerBtns.append(copyBtn, closeBtn);
  header.append(title, headerBtns);

  const body = createEl(doc, "div", { class: "overflow-y-auto flex-1 min-h-0" });
  const tablist = createEl(doc, "div", { role: "tablist", class: "flex items-center gap-2 mb-3" });
  const tabPresent = createEl(
    doc,
    "button",
    {
      id: "qr-tab-present",
      type: "button",
      class: BTN_PRIMARY_CLASS,
      role: "tab",
      "aria-selected": "true",
      "aria-controls": "qr-panel-present",
    },
    "Show QR & Words"
  );
  const tabScan = createEl(
    doc,
    "button",
    {
      id: "qr-tab-scan",
      type: "button",
      class: BTN_SECONDARY_CLASS,
      role: "tab",
      "aria-selected": "false",
      "aria-controls": "qr-panel-scan",
    },
    "Scan / Paste Code"
  );
  tablist.append(tabPresent, tabScan);

  const statusBadge = createEl(
    doc,
    "div",
    {
      id: "qr-sync-status-badge",
      class: "text-sm text-muted-foreground mb-3",
      role: "status",
      "aria-live": "polite",
    },
    "Generating enrollment code..."
  );

  const panelPresent = createEl(doc, "div", {
    id: "qr-panel-present",
    role: "tabpanel",
    "aria-labelledby": "qr-tab-present",
    class: "flex flex-col gap-3",
  });
  const svgSlot = createEl(doc, "div", {
    id: "qr-sync-svg-slot",
    class:
      "mx-auto flex h-[240px] w-[240px] flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-border bg-muted p-5 text-center text-secondary-foreground",
    "aria-label": "Enrollment QR code",
  });
  const ttlEl = createEl(
    doc,
    "div",
    { id: "qr-sync-ttl", class: "text-center text-sm text-muted-foreground tabular-nums", hidden: true },
    ""
  );
  const presActions = createEl(doc, "div", { class: "flex items-center justify-center gap-2" });
  const toggleWordsBtn = createEl(
    doc,
    "button",
    {
      id: "qr-toggle-words",
      type: "button",
      class: BTN_SECONDARY_CLASS,
      "aria-expanded": "false",
      "aria-controls": "qr-sync-words-grid",
    },
    "Can't scan?"
  );
  const regenBtn = createEl(
    doc,
    "button",
    {
      id: "qr-sync-regenerate",
      type: "button",
      class: BTN_SECONDARY_CLASS,
      hidden: true,
    },
    "Regenerate"
  );
  presActions.append(toggleWordsBtn, regenBtn);

  const wordsGrid = createEl(doc, "div", {
    id: "qr-sync-words-grid",
    class: "grid gap-1.5 w-full",
    "aria-label": "25 sync chain words",
    hidden: true,
  });
  panelPresent.append(svgSlot, ttlEl, presActions, wordsGrid);

  const panelScan = createEl(doc, "div", {
    id: "qr-panel-scan",
    role: "tabpanel",
    "aria-labelledby": "qr-tab-scan",
    class: "flex flex-col gap-3",
    hidden: true,
  });
  const video = createEl(doc, "video", {
    id: "qr-scan-video",
    class: "mx-auto h-[240px] w-[240px] rounded-xl bg-black object-cover",
    playsinline: "",
    muted: "",
  });
  const camStatus = createEl(
    doc,
    "div",
    { id: "qr-scan-camera-status", class: "text-center text-sm text-secondary-foreground" },
    "Point camera at the Darkmatter enrollment QR code"
  );
  const capRow = createEl(doc, "div", { class: "flex items-center justify-center" });
  const captureBtn = createEl(
    doc,
    "button",
    { id: "qr-scan-capture", type: "button", class: BTN_SECONDARY_CLASS, hidden: true },
    "Capture / Decode"
  );
  capRow.append(captureBtn);
  const manualInput = createEl(doc, "textarea", {
    id: "qr-scan-manual-input",
    class:
      "w-full h-24 p-3 rounded-md bg-muted text-foreground border border-border focus:outline-none focus:ring-1 resize-none font-mono text-sm",
    placeholder: "Paste QR JSON payload, darkmatter://sync URI, or 25 sync chain words...",
    "aria-label": "Manual sync code or 25 words",
  });
  const subRow = createEl(doc, "div", { class: "flex items-center justify-end gap-2" });
  const submitBtn = createEl(
    doc,
    "button",
    { id: "qr-scan-manual-submit", type: "button", class: BTN_PRIMARY_CLASS },
    "Link Device"
  );
  subRow.append(submitBtn);
  panelScan.append(video, camStatus, capRow, manualInput, subRow);

  body.append(tablist, statusBadge, panelPresent, panelScan);
  frame.append(header, body);
  positioner.append(frame);
  root.append(backdrop, positioner);
  return root;
}

function ensureQrModalShellStyle() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(QR_MODAL_SHELL_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = QR_MODAL_SHELL_STYLE_ID;
  style.textContent = QR_MODAL_SHELL_CSS;
  document.head.appendChild(style);
}

export function ensureQrModalRoot(rootId = "qr-sync-modal") {
  if (typeof document === "undefined") return null;
  let root = document.getElementById(rootId);
  if (root) return root;
  ensureQrModalShellStyle();
  if (!document.body) return null;
  root = buildQrModalDom(document, rootId);
  if (root) {
    document.body.appendChild(root);
  }
  return root;
}

export function validateQrPayload(raw) {
  let obj = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (isBlockedUriScheme(trimmed)) {
      return { ok: false, error: "Blocked URI scheme in QR payload" };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: "Payload is not valid JSON" };
    }
  }
  if (!obj || typeof obj !== "object") {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  if (obj.v !== 2) {
    return { ok: false, error: `Unsupported QR version: ${String(obj.v)}` };
  }

  let hubUrl = "";
  let hostStr = typeof obj.host === "string" ? obj.host.trim() : "";
  if (obj.hub !== undefined && obj.hub !== null && obj.hub !== "") {
    const hubCheck = validateSyncHubUrl(String(obj.hub));
    if (!hubCheck.ok) {
      return { ok: false, error: hubCheck.error };
    }
    hubUrl = hubCheck.url;
    if (!hostStr) hostStr = hubCheck.host;
  }
  if (!isSafeHostValue(hostStr)) {
    return { ok: false, error: "Missing or invalid host" };
  }

  let uriStr = "";
  if (obj.uri !== undefined && obj.uri !== null && obj.uri !== "") {
    const uriCheck = validateSyncUri(String(obj.uri));
    if (!uriCheck.ok) {
      return { ok: false, error: uriCheck.error };
    }
    uriStr = uriCheck.uri;
  }

  const enrollCode = String(obj.enroll_code || obj.code || "").trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(enrollCode)) {
    return { ok: false, error: "enroll_code must be 32 lowercase hex chars" };
  }

  const hasSeed = obj.chain_seed !== undefined && obj.chain_seed !== null && obj.chain_seed !== "";
  if (hasSeed) {
    if (typeof obj.chain_seed !== "string" || !/^[0-9a-f]{64}$/.test(obj.chain_seed)) {
      return { ok: false, error: "chain_seed must be 64 lowercase hex chars" };
    }
  } else if (!hubUrl && !uriStr) {
    return { ok: false, error: "chain_seed must be 64 lowercase hex chars" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(obj.exp);
  if (!Number.isFinite(exp) || exp <= 0) {
    return { ok: false, error: "Missing or invalid exp timestamp" };
  }
  if (nowSec > exp) {
    return { ok: false, error: "Enrollment QR code has expired", expired: true };
  }
  if (exp - nowSec > QR_SPEC_LIMITS.MAX_TTL_SEC) {
    return { ok: false, error: "Enrollment QR TTL exceeds 3600s cap" };
  }

  const normalized = {
    ...obj,
    v: 2,
    host: hostStr,
    enroll_code: enrollCode,
    exp,
  };
  if (hubUrl) normalized.hub = hubUrl;
  if (uriStr) normalized.uri = uriStr;
  return { ok: true, payload: normalized };
}

export function parseSyncWordsInput(raw) {
  const words = String(raw || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length !== QR_SPEC_LIMITS.WORD_COUNT) {
    return {
      ok: false,
      error: `Expected ${QR_SPEC_LIMITS.WORD_COUNT} sync chain words, got ${words.length}`,
    };
  }
  for (let i = 0; i < words.length; i++) {
    if (!/^[a-z]+$/.test(words[i])) {
      return { ok: false, error: `Word #${i + 1} must be lowercase ASCII letters` };
    }
  }
  return { ok: true, words };
}

export class QrSyncModalController {
  constructor(opts = {}) {
    this.rootId = opts.rootId || "qr-sync-modal";
    this.state = "generating";
    this._presentState = "generating";
    this._presentError = "";
    this.mode = "present"; // "present" | "scan"
    this.payload = null;
    this.words = [];
    this.uri = "";
    this.expiresAt = 0;
    this.errorMessage = "";
    this.cameraStatus = "idle"; // "idle" | "requesting" | "active" | "denied" | "unsupported"
    this.mediaStream = null;
    this.scanRaf = 0;
    this._scanCanvas = null;
    this.wordsVisible = false;
    this.countdownTimer = 0;
    this.copiedTimer = 0;
    this._closeTimer = 0;
    this.returnFocusEl = null;
    this._root = null;
    this._isOpen = false;
    this._abMountResult = null;

    this.onMintEnrollment = opts.onMintEnrollment || null;
    this.onRenderQrSvg = opts.onRenderQrSvg || null;
    this.onApprovePayload = opts.onApprovePayload || null;
    this.onDecodeFrame = opts.onDecodeFrame || null;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onBackdropClick = this._onBackdropClick.bind(this);
    this._onPositionerClick = this._onPositionerClick.bind(this);
  }

  getRoot() {
    if (typeof document === "undefined") return null;
    const inDoc = document.getElementById(this.rootId);
    if (inDoc) {
      this._root = inDoc;
      return inDoc;
    }
    if (this._root) return this._root;
    const created = ensureQrModalRoot(this.rootId);
    if (created) this._root = created;
    return created;
  }

  isOpen() {
    if (!this._isOpen) return false;
    const root = typeof document !== "undefined" ? document.getElementById(this.rootId) : this._root;
    if (!root || !root.isConnected) return false;
    if (root.hidden || root.hasAttribute("data-closed") || root.getAttribute("aria-hidden") === "true") {
      return false;
    }
    if (root.style && root.style.display === "none") return false;
    return true;
  }

  setState(nextState, detail = "") {
    if (!QR_MODAL_STATES.includes(nextState)) {
      throw new Error(`Invalid QR modal state: ${nextState}`);
    }
    this.state = nextState;
    if (nextState === "failed") {
      this.errorMessage = detail || "Enrollment failed";
    } else if (nextState !== "copied") {
      this.errorMessage = "";
    }
    if (this.mode === "present" && (nextState === "generating" || nextState === "ready" || nextState === "expired" || nextState === "failed")) {
      this._presentState = nextState;
      this._presentError = nextState === "failed" ? this.errorMessage : "";
    }
    this._syncDomState();
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("csg:qr-modal-state", {
          detail: { state: this.state, mode: this.mode, error: this.errorMessage },
        })
      );
    }
  }

  async open(openerEl = null, initialMode = "present") {
    const root = this.getRoot();
    if (!root) return false;
    if (!root.isConnected && typeof document !== "undefined" && document.body) {
      document.body.appendChild(root);
    }
    if (shouldUseCustomQrSync() && !this._abMountResult) {
      const slot = document.getElementById("csg-qrsync-ab-slot") || document.createElement("div");
      if (!slot.id) {
        slot.id = "csg-qrsync-ab-slot";
        slot.setAttribute("hidden", "");
        slot.setAttribute("data-ab-surface", "qrsync");
        root.appendChild(slot);
      }
      this._abMountResult = mountQrSyncSurfaceAB(slot, { bindEvents: false });
    }
    const alreadyOpen = this.isOpen();
    if (!alreadyOpen || !this.returnFocusEl) {
      const candidate =
        openerEl instanceof HTMLElement
          ? openerEl
          : typeof document !== "undefined" && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      if (candidate && !root.contains(candidate)) {
        this.returnFocusEl = candidate;
      }
    }

    if (typeof window !== "undefined" && window.CSGOverlayCoordinator) {
      if (typeof window.CSGOverlayCoordinator.claim === "function") {
        window.CSGOverlayCoordinator.claim("qr-sync-modal", () => this.close());
      }
      if (typeof window.CSGOverlayCoordinator.push === "function") {
        window.CSGOverlayCoordinator.push("qr-sync-modal", () => this.close());
      }
    }
    this._isOpen = true;
    if (this._closeTimer) {
      clearTimeout(this._closeTimer);
      this._closeTimer = 0;
    }
    const backdrop = root.querySelector("#qr-sync-backdrop");
    const positioner = root.querySelector("#qr-sync-positioner");
    const dialog = root.querySelector("#qr-sync-frame");
    root.classList.remove("is-closing");
    root.removeAttribute("data-closing");
    root.hidden = false;
    root.removeAttribute("hidden");
    root.style.removeProperty("display");
    root.style.position = "fixed";
    root.style.inset = "0";
    root.style.zIndex = "2147482200";
    root.removeAttribute("data-closed");
    root.setAttribute("data-open", "");
    root.setAttribute("aria-hidden", "false");
    for (const el of [backdrop, positioner, dialog]) {
      if (!el) continue;
      el.classList.remove("is-closing");
      el.removeAttribute("data-closing");
      el.hidden = false;
      el.removeAttribute("hidden");
      el.style.removeProperty("display");
      el.removeAttribute("data-closed");
      el.setAttribute("data-open", "");
    }
    if (backdrop) backdrop.style.zIndex = "2147482200";
    if (positioner) positioner.style.zIndex = "2147482201";

    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeyDown, true);
      window.addEventListener("keydown", this._onKeyDown, true);
    } else if (typeof document !== "undefined") {
      document.removeEventListener("keydown", this._onKeyDown, true);
      document.addEventListener("keydown", this._onKeyDown, true);
    }
    backdrop?.removeEventListener("click", this._onBackdropClick);
    backdrop?.addEventListener("click", this._onBackdropClick);
    positioner?.removeEventListener("click", this._onPositionerClick);
    positioner?.addEventListener("click", this._onPositionerClick);

    this.toggleWords(false, { silent: true });
    const startScan = initialMode === "scan" || initialMode === "join";
    this.switchMode(startScan ? "scan" : "present");
    dispatchQrJs2Wasm(J2W_QR_NODE.modalOpen, J2W_EV_CLICK, {
      mode: startScan ? "scan" : "present",
    });
    const firstFocusable = root.querySelector('[data-autofocus="true"]') || dialog || root.querySelector(FOCUSABLE_SEL);
    if (firstFocusable instanceof HTMLElement) firstFocusable.focus({ preventScroll: true });

    if (startScan) {
      return this.startScanner();
    }

    if (this.onMintEnrollment) {
      await this.generate();
    } else {
      this.setState("generating");
    }
    return true;
  }

  close() {
    this._isOpen = false;
    if (this._closeTimer) {
      clearTimeout(this._closeTimer);
      this._closeTimer = 0;
    }
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
      window.CSGOverlayCoordinator.release("qr-sync-modal");
    }
    const root = typeof document !== "undefined" ? (document.getElementById(this.rootId) || this._root) : this._root;
    this.stopScanner();
    this._clearTimers();
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeyDown, true);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("keydown", this._onKeyDown, true);
    }
    if (root) {
      const backdrop = root.querySelector("#qr-sync-backdrop");
      const positioner = root.querySelector("#qr-sync-positioner");
      const dialog = root.querySelector("#qr-sync-frame");
      backdrop?.removeEventListener("click", this._onBackdropClick);
      positioner?.removeEventListener("click", this._onPositionerClick);
      root.removeAttribute("data-open");
      root.setAttribute("aria-hidden", "true");

      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const isVisible = !root.hidden && root.style.display !== "none" && root.isConnected;

      const finishHide = () => {
        this._closeTimer = 0;
        for (const el of [backdrop, positioner, dialog]) {
          if (!el) continue;
          el.classList.remove("is-closing");
          el.removeAttribute("data-closing");
          el.setAttribute("data-closed", "");
          el.removeAttribute("data-open");
          el.hidden = true;
          el.setAttribute("hidden", "");
          el.style.setProperty("display", "none", "important");
        }
        root.classList.remove("is-closing");
        root.removeAttribute("data-closing");
        root.setAttribute("data-closed", "");
        root.hidden = true;
        root.setAttribute("hidden", "");
        root.style.setProperty("display", "none", "important");
        if (root.dataset && root.dataset.csgDynamicRoot === "1" && root.parentNode) {
          this._root = root;
          root.parentNode.removeChild(root);
        }
      };

      if (!reduceMotion && isVisible) {
        for (const el of [backdrop, dialog, root]) {
          if (!el) continue;
          el.removeAttribute("data-open");
          el.classList.add("is-closing");
          el.setAttribute("data-closing", "");
        }
        this._closeTimer = setTimeout(finishHide, 140);
      } else {
        finishHide();
      }
    }
    if (this.returnFocusEl && this.returnFocusEl.isConnected) {
      this.returnFocusEl.focus({ preventScroll: true });
    }
    this.returnFocusEl = null;
    dispatchQrJs2Wasm(J2W_QR_NODE.modalDismiss, J2W_EV_CLICK, {
      mode: this.mode,
      state: this.state,
    });
    return true;
  }

  toggleWords(force, opts = {}) {
    const hasWords = Array.isArray(this.words) && this.words.length === QR_SPEC_LIMITS.WORD_COUNT;
    const next = hasWords ? (typeof force === "boolean" ? force : !this.wordsVisible) : false;
    this.wordsVisible = next;
    const root = this.getRoot();
    if (!root) return next;
    const grid = root.querySelector("#qr-sync-words-grid");
    const btn = root.querySelector("#qr-toggle-words");
    if (grid) grid.hidden = !next;
    if (btn) {
      btn.textContent = next ? "Hide 25 words" : "Can't scan?";
      btn.setAttribute("aria-expanded", next ? "true" : "false");
    }
    if (!opts || !opts.silent) {
      dispatchQrJs2Wasm(J2W_QR_NODE.toggleWords, J2W_EV_CLICK, {
        visible: next,
      });
    }
    return next;
  }

  switchMode(mode) {
    this.mode = mode === "scan" || mode === "join" ? "scan" : "present";
    if (this.mode !== "scan") {
      this.stopScanner();
    }
    const root = this.getRoot();
    if (!root) return;
    root.setAttribute("data-qr-mode", this.mode);
    const isPresent = this.mode === "present";
    const presentTab = root.querySelector("#qr-tab-present");
    const scanTab = root.querySelector("#qr-tab-scan");
    if (presentTab) {
      presentTab.setAttribute("aria-selected", isPresent ? "true" : "false");
      presentTab.className = isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS;
    }
    if (scanTab) {
      scanTab.setAttribute("aria-selected", !isPresent ? "true" : "false");
      scanTab.className = !isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS;
    }
    const presentPanel = root.querySelector("#qr-panel-present");
    const scanPanel = root.querySelector("#qr-panel-scan");
    if (presentPanel) presentPanel.hidden = !isPresent;
    if (scanPanel) scanPanel.hidden = isPresent;
    if (isPresent) {
      const nowSec = Math.floor(Date.now() / 1000);
      const hasValid = Boolean(this.payload && this.words.length === QR_SPEC_LIMITS.WORD_COUNT);
      if (hasValid) {
        const nextSt = this.expiresAt > 0 && nowSec >= this.expiresAt ? "expired" : "ready";
        this.state = nextSt;
        this.errorMessage = "";
        this._presentState = nextSt;
        this._syncDomState();
      } else if (this._presentState === "failed" || this._presentState === "expired") {
        this.state = this._presentState;
        this.errorMessage = this._presentState === "failed" ? (this._presentError || "Enrollment failed") : "";
        this._syncDomState();
      } else {
        this.state = "generating";
        this.errorMessage = "";
        this._syncDomState();
        if (this.onMintEnrollment && this.isOpen() && !this._mintInFlight) {
          void this.generate();
        }
      }
    } else {
      const showRegen = this.state === "expired" || this.state === "failed";
      const regenBtn = root.querySelector("#qr-sync-regenerate");
      if (regenBtn) regenBtn.hidden = !isPresent || !showRegen;
    }
  }

  async generate() {
    if (this._mintInFlight) return false;
    this._mintInFlight = true;
    this.setState("generating");
    if (!this.onMintEnrollment) {
      this._mintInFlight = false;
      this.setState("failed", "Enrollment route handler not wired");
      return false;
    }
    try {
      const minted = await this.onMintEnrollment();
      return this.presentEnrollment(minted);
    } catch (err) {
      this.setState("failed", err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      this._mintInFlight = false;
    }
  }

  presentEnrollment({ payload, words, uri = "", svgMarkup = null }) {
    const check = validateQrPayload(payload);
    if (!check.ok) {
      this.setState(check.expired ? "expired" : "failed", check.error);
      return false;
    }
    if (!Array.isArray(words) || words.length !== QR_SPEC_LIMITS.WORD_COUNT) {
      this.setState("failed", `Expected ${QR_SPEC_LIMITS.WORD_COUNT} sync words`);
      return false;
    }
    let safeUri = "";
    if (uri) {
      const uriCheck = validateSyncUri(uri);
      if (!uriCheck.ok) {
        this.setState("failed", uriCheck.error);
        return false;
      }
      safeUri = uriCheck.uri;
    }
    this.payload = check.payload;
    this.words = words.slice();
    this.uri = safeUri || check.payload.uri || "";
    this.expiresAt = check.payload.exp;

    this._renderQrSurface(svgMarkup);
    this._renderWordsGrid();
    this._startCountdown();
    this.setState("ready");
    return true;
  }

  _renderQrSurface(svgMarkup) {
    const root = this.getRoot();
    const box = root?.querySelector("#qr-sync-svg-slot");
    if (!box) return;
    if (typeof svgMarkup === "string" && mountSanitizedSvg(box, svgMarkup)) {
      return;
    }
    const payloadJson = this.payload ? JSON.stringify(this.payload) : "";
    if (this.onRenderQrSvg && payloadJson) {
      const rendered = this.onRenderQrSvg(payloadJson);
      if (typeof rendered === "string" && mountSanitizedSvg(box, rendered)) {
        return;
      }
    }
    if (payloadJson && typeof window !== "undefined") {
      import("/assets/qr_render.mjs")
        .then(async (renderMod) => {
          if (!renderMod || !this.payload) return;
          if (window.CSGRuntime && window.CSGRuntime.ready && typeof window.CSGRuntime.ready.then === "function") {
            await window.CSGRuntime.ready.catch(() => {});
          }
          let fn = null;
          if (
            typeof renderMod.createC11QrSvgRenderer === "function" &&
            window.CSGRuntime &&
            typeof window.CSGRuntime.encodeQr === "function"
          ) {
            fn = renderMod.createC11QrSvgRenderer(
              (pj) => window.CSGRuntime.encodeQr(pj, { ecc: 3, centerBrandHole: true }),
              { centerMarkVerified: true }
            );
          }
          if (fn) {
            this.onRenderQrSvg = fn;
            const svg = fn(JSON.stringify(this.payload));
            const target = this.getRoot()?.querySelector("#qr-sync-svg-slot");
            if (target && typeof svg === "string") {
              mountSanitizedSvg(target, svg);
            }
          }
        })
        .catch(() => {});
    }
    box.textContent = "Awaiting C11 QR SVG renderer";
  }

  _renderWordsGrid() {
    const root = this.getRoot();
    const grid = root?.querySelector("#qr-sync-words-grid");
    if (!grid) return;
    clearElementChildren(grid);
    this.words.forEach((word, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-muted text-foreground hover:bg-secondary text-sm font-mono cursor-pointer transition-colors";
      btn.setAttribute("data-word-index", String(idx + 1));
      btn.setAttribute("data-word-value", word);
      btn.setAttribute("aria-label", `Copy word ${idx + 1}: ${word}`);
      const num = document.createElement("span");
      num.className = "text-xs text-muted-foreground tabular-nums";
      num.textContent = String(idx + 1);
      const txt = document.createElement("span");
      txt.className = "truncate";
      txt.textContent = word;
      btn.append(num, txt);
      btn.addEventListener("click", () => this.copyWord(idx, btn));
      grid.append(btn);
    });
  }

  async copyWord(index, cellEl = null) {
    const word = this.words[index];
    if (!word) return false;
    const ok = await this._writeClipboard(word);
    if (cellEl) {
      cellEl.setAttribute("data-copied", "true");
      setTimeout(() => cellEl.removeAttribute("data-copied"), 1200);
    }
    this._flashCopiedState(`Copied word #${index + 1}`);
    dispatchQrJs2Wasm(J2W_QR_NODE.clipboardCopy, J2W_EV_CLICK, {
      scope: "word",
      index: index + 1,
      ok: Boolean(ok),
    });
    return ok;
  }

  async copyAllWords() {
    if (this.words.length !== QR_SPEC_LIMITS.WORD_COUNT) return false;
    const text = this.words.join(" ");
    const ok = await this._writeClipboard(text);
    this._flashCopiedState("Copied all 25 sync chain words");
    dispatchQrJs2Wasm(J2W_QR_NODE.clipboardCopy, J2W_EV_CLICK, {
      scope: "all",
      count: this.words.length,
      ok: Boolean(ok),
    });
    return ok;
  }

  _flashCopiedState(msg) {
    const prev = this.state;
    this.setState("copied", msg);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => {
      if (this.state === "copied") {
        this.setState(prev === "expired" ? "expired" : "ready");
      }
    }, 1800);
  }

  async _writeClipboard(text) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    return false;
  }

  _startCountdown() {
    clearInterval(this.countdownTimer);
    const tick = () => {
      const root = this.getRoot();
      const ttlEl = root?.querySelector("#qr-sync-ttl");
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = Math.max(0, this.expiresAt - nowSec);
      const mm = String(Math.floor(rem / 60)).padStart(2, "0");
      const ss = String(rem % 60).padStart(2, "0");
      if (ttlEl) ttlEl.textContent = rem > 0 ? `Expires in ${mm}:${ss}` : "Code expired";
      if (rem === 0 && this.state !== "expired" && this.state !== "scanned") {
        clearInterval(this.countdownTimer);
        this.setState("expired");
      }
    };
    tick();
    this.countdownTimer = setInterval(tick, 1000);
  }

  _tryDecodeCanvasFrame(videoEl) {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    if (typeof document === "undefined") return null;
    if (!this._scanCanvas) {
      this._scanCanvas = document.createElement("canvas");
    }
    const canvas = this._scanCanvas;
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (typeof this.onDecodeFrame === "function") {
      const res = this.onDecodeFrame(imgData, canvas);
      if (typeof res === "string" && res.trim()) return res.trim();
    }
    if (typeof window !== "undefined") {
      if (window.CSGRuntime && typeof window.CSGRuntime.decodeQr === "function") {
        const res = window.CSGRuntime.decodeQr(imgData.data, canvas.width, canvas.height);
        if (typeof res === "string" && res.trim()) return res.trim();
      }
      if (typeof window.jsQR === "function") {
        const res = window.jsQR(imgData.data, canvas.width, canvas.height);
        if (res && typeof res.data === "string" && res.data.trim()) return res.data.trim();
      }
    }
    return null;
  }

  async captureFrame() {
    const root = this.getRoot();
    const videoEl = root?.querySelector("#qr-scan-video");
    const statusEl = root?.querySelector("#qr-scan-camera-status");
    const manualInput = root?.querySelector("#qr-scan-manual-input");
    if (!videoEl || !this.mediaStream) {
      return false;
    }
    try {
      if (typeof window !== "undefined" && "BarcodeDetector" in window) {
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const codes = await detector.detect(videoEl);
        if (codes && codes.length > 0 && codes[0].rawValue) {
          this.stopScanner();
          await this.submitScannedRaw(codes[0].rawValue);
          return true;
        }
      }
      const decoded = this._tryDecodeCanvasFrame(videoEl);
      if (decoded) {
        this.stopScanner();
        await this.submitScannedRaw(decoded);
        return true;
      }
    } catch {}
    if (statusEl) {
      statusEl.textContent = "Frame captured - no QR detected yet. Align QR or paste code below.";
    }
    if (manualInput instanceof HTMLElement) {
      manualInput.focus({ preventScroll: true });
    }
    return false;
  }

  async startScanner() {
    this.switchMode("scan");
    this.setState("scanning");
    const root = this.getRoot();
    const statusEl = root?.querySelector("#qr-scan-camera-status");
    const videoEl = root?.querySelector("#qr-scan-video");
    const captureBtn = root?.querySelector("#qr-scan-capture");

    const hasCamera = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

    if (!hasCamera) {
      this.cameraStatus = "unsupported";
      if (videoEl) videoEl.hidden = true;
      if (captureBtn) captureBtn.hidden = true;
      if (statusEl) {
        statusEl.textContent =
          "Paste the QR JSON, darkmatter://sync URI, or 25 sync chain words below.";
      }
      const badge = root?.querySelector("#qr-sync-status-badge");
      if (badge) badge.textContent = "Camera unavailable in this context";
      return false;
    }

    this.cameraStatus = "requesting";
    if (videoEl) videoEl.hidden = false;
    if (statusEl) statusEl.textContent = "Requesting camera permission...";
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      this.cameraStatus = "active";
      if (videoEl) {
        videoEl.hidden = false;
        videoEl.srcObject = this.mediaStream;
        await videoEl.play();
      }
      if (hasDetector) {
        if (captureBtn) captureBtn.hidden = true;
        if (statusEl) statusEl.textContent = "Point camera at the Darkmatter enrollment QR code";
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        let lastDetectMs = 0;
        const loop = async (ts) => {
          if (this.state !== "scanning" || !this.mediaStream) return;
          if (typeof document !== "undefined" && document.hidden) {
            this.scanRaf = requestAnimationFrame(loop);
            return;
          }
          const now = typeof ts === "number" ? ts : (typeof performance !== "undefined" ? performance.now() : Date.now());
          if (!lastDetectMs || now - lastDetectMs >= 150) {
            lastDetectMs = now;
            try {
              const codes = videoEl ? await detector.detect(videoEl) : [];
              if (codes && codes.length > 0 && codes[0].rawValue) {
                this.stopScanner();
                await this.submitScannedRaw(codes[0].rawValue);
                return;
              }
            } catch {}
          }
          this.scanRaf = requestAnimationFrame(loop);
        };
        this.scanRaf = requestAnimationFrame(loop);
      } else {
        if (captureBtn) captureBtn.hidden = false;
        if (statusEl) statusEl.textContent = "Camera active - scan QR or paste code below";
        let lastCaptureMs = 0;
        const canvasLoop = async (ts) => {
          if (this.state !== "scanning" || !this.mediaStream) return;
          if (!lastCaptureMs || ts - lastCaptureMs >= 250) {
            lastCaptureMs = ts;
            try {
              const decoded = this._tryDecodeCanvasFrame(videoEl);
              if (decoded) {
                this.stopScanner();
                await this.submitScannedRaw(decoded);
                return;
              }
            } catch {}
          }
          this.scanRaf = requestAnimationFrame(canvasLoop);
        };
        this.scanRaf = requestAnimationFrame(canvasLoop);
      }
      return true;
    } catch (err) {
      this.cameraStatus = "denied";
      if (videoEl) videoEl.hidden = true;
      if (captureBtn) captureBtn.hidden = true;
      const shortErr =
        err && err.name === "NotAllowedError"
          ? "Camera permission denied"
          : "Camera unavailable";
      if (statusEl) {
        statusEl.textContent = "Paste the QR JSON, darkmatter://sync URI, or 25 sync chain words below.";
      }
      this.setState("failed", shortErr);
      return false;
    }
  }

  stopScanner() {
    if (this.scanRaf) {
      cancelAnimationFrame(this.scanRaf);
      this.scanRaf = 0;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) track.stop();
      this.mediaStream = null;
    }
    const root = this.getRoot();
    const videoEl = root?.querySelector("#qr-scan-video");
    if (videoEl) videoEl.srcObject = null;
    const captureBtn = root?.querySelector("#qr-scan-capture");
    if (captureBtn) captureBtn.hidden = true;
  }

  async submitScannedRaw(rawText) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      this.setState("failed", "Paste a QR payload JSON, darkmatter://sync URI, or 25 sync chain words");
      return false;
    }
    if (isBlockedUriScheme(trimmed)) {
      this.setState("failed", "Blocked URI scheme in scanned input");
      return false;
    }
    let validated;
    if (trimmed.startsWith("{")) {
      validated = validateQrPayload(trimmed);
      if (!validated.ok) {
        this.setState(validated.expired ? "expired" : "failed", validated.error);
        return false;
      }
    } else if (/^darkmatter:\/\//i.test(trimmed)) {
      validated = parseSyncUri(trimmed);
      if (!validated.ok) {
        this.setState("failed", validated.error);
        return false;
      }
    } else if (/^https?:\/\//i.test(trimmed)) {
      this.setState("failed", "HTTP(S) links cannot redeem directly; paste darkmatter://sync URI, JSON payload, or 25 words");
      return false;
    } else {
      const wordsRes = parseSyncWordsInput(trimmed);
      if (!wordsRes.ok) {
        this.setState("failed", wordsRes.error);
        return false;
      }
      validated = { ok: true, words: wordsRes.words };
    }

    this.setState("scanned");
    if (this.onApprovePayload) {
      try {
        await this.onApprovePayload(validated.payload || { words: validated.words });
      } catch (err) {
        this.setState("failed", err instanceof Error ? err.message : String(err));
        return false;
      }
    }
    return true;
  }

  _syncDomState() {
    const root = this.getRoot();
    if (!root) return;
    root.setAttribute("data-qr-state", this.state);
    const badge = root.querySelector("#qr-sync-status-badge");
    if (badge) {
      const labels = {
        generating: "Generating enrollment code...",
        ready: "Ready to scan",
        copied: "Copied to clipboard",
        expired: "Code expired",
        scanning: "Scanning for QR code",
        scanned: "Device approved",
        failed: this.errorMessage || "Enrollment failed",
      };
      badge.textContent = labels[this.state] || this.state;
    }
    const copyBtn = root.querySelector("#qr-copy-all-words");
    const hasWords = this.words.length === QR_SPEC_LIMITS.WORD_COUNT;
    if (copyBtn) {
      const isCopied = this.state === "copied";
      setButtonIcon(copyBtn, isCopied ? "check" : "copy");
      copyBtn.disabled = !hasWords;
      copyBtn.setAttribute("title", isCopied ? "Copied 25 sync words" : "Copy 25 sync words");
      copyBtn.setAttribute("aria-label", isCopied ? "Copied 25 sync words" : "Copy 25 sync words");
      if (isCopied) {
        copyBtn.setAttribute("data-copied", "true");
      } else {
        copyBtn.removeAttribute("data-copied");
      }
    }
    const toggleWordsBtn = root.querySelector("#qr-toggle-words");
    if (toggleWordsBtn) {
      toggleWordsBtn.hidden = !hasWords;
    }
    const ttlEl = root.querySelector("#qr-sync-ttl");
    if (ttlEl) {
      if (this.state === "ready" || this.state === "copied") {
        ttlEl.hidden = false;
      } else if (this.state === "expired") {
        ttlEl.hidden = false;
        ttlEl.textContent = "Code expired";
      } else {
        ttlEl.hidden = true;
      }
    }
    const slot = root.querySelector("#qr-sync-svg-slot");
    if (slot) {
      const doc = slot.ownerDocument || (typeof document !== "undefined" ? document : null);
      if (this.state === "ready" || this.state === "copied") {
        slot.className =
          "mx-auto flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white text-[#0d0d11] shadow-md";
        slot.removeAttribute("data-qr-slot-fallback");
        if (slot.style) {
          slot.style.removeProperty("background");
          slot.style.removeProperty("color");
          slot.style.removeProperty("border");
        }
      } else if (this.state === "failed" && doc) {
        slot.className =
          "mx-auto flex h-[240px] w-[240px] flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-border bg-muted p-5 text-center text-secondary-foreground";
        slot.setAttribute("data-qr-slot-fallback", "failed");
        if (slot.style) {
          slot.style.background = "var(--muted, rgba(255, 255, 255, 0.05))";
          slot.style.color = "var(--secondary-foreground, #bcbdc6)";
          slot.style.border = "1px solid var(--card-border, var(--border, rgba(255, 255, 255, 0.08)))";
        }
        clearElementChildren(slot);
        const iconWrap = createEl(doc, "div", { class: "text-error opacity-90 mb-0.5" });
        const alertSvg = createIconSvgElement(doc, "alert");
        if (alertSvg) {
          alertSvg.setAttribute("width", "28");
          alertSvg.setAttribute("height", "28");
          iconWrap.appendChild(alertSvg);
        }
        const heading = createEl(
          doc,
          "div",
          { class: "text-sm font-medium text-foreground" },
          "QR code unavailable"
        );
        const detail = createEl(
          doc,
          "div",
          { class: "text-xs text-muted-foreground leading-relaxed" },
          this.errorMessage || "Unable to reach Sync Hub"
        );
        const hint = createEl(
          doc,
          "div",
          { class: "text-xs text-muted-foreground/80 mt-1" },
          "Retry below or switch to Scan / Paste Code"
        );
        slot.append(iconWrap, heading, detail, hint);
      } else if (this.state === "generating" && doc) {
        slot.className =
          "mx-auto flex h-[240px] w-[240px] flex-col items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-border bg-muted p-5 text-center text-muted-foreground";
        slot.setAttribute("data-qr-slot-fallback", "generating");
        clearElementChildren(slot);
        const spinner = createEl(doc, "div", { class: "csg-qr-spinner", "aria-hidden": "true" });
        const label = createEl(doc, "div", { class: "text-xs text-muted-foreground" }, "Generating QR code...");
        slot.append(spinner, label);
      } else if (this.state === "expired" && doc) {
        slot.className =
          "mx-auto flex h-[240px] w-[240px] flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-border bg-muted p-5 text-center text-secondary-foreground";
        slot.setAttribute("data-qr-slot-fallback", "expired");
        clearElementChildren(slot);
        const heading = createEl(
          doc,
          "div",
          { class: "text-sm font-medium text-foreground" },
          "Enrollment code expired"
        );
        const hint = createEl(
          doc,
          "div",
          { class: "text-xs text-muted-foreground leading-relaxed" },
          "Click Regenerate to mint a fresh QR code"
        );
        slot.append(heading, hint);
      }
    }
    const regenBtn = root.querySelector("#qr-sync-regenerate");
    if (regenBtn) {
      const showRegen = this.mode === "present" && (this.state === "expired" || this.state === "failed");
      regenBtn.hidden = !showRegen;
      regenBtn.textContent = this.state === "failed" ? "Retry" : "Regenerate";
      regenBtn.className = showRegen ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS;
    }
  }

  _clearTimers() {
    clearInterval(this.countdownTimer);
    clearTimeout(this.copiedTimer);
    this.countdownTimer = 0;
    this.copiedTimer = 0;
  }

  _onBackdropClick() {
    this.close();
  }

  _onPositionerClick(ev) {
    if (ev && ev.target === ev.currentTarget) {
      this.close();
    }
  }

  _onKeyDown(ev) {
    const isEsc = ev.key === "Escape" || ev.key === "Esc" || ev.code === "Escape" || ev.keyCode === 27;
    if (isEsc) {
      if (!this.isOpen()) return;
      const topId = typeof window !== "undefined" && window.CSGOverlayCoordinator?.peek?.();
      if (topId && topId !== "qr-sync-modal") return;
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === "function") {
        ev.stopImmediatePropagation();
      }
      this.close();
      return;
    }
    if (ev.key === "Tab") {
      const root = this.getRoot();
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll(FOCUSABLE_SEL)).filter(
        (n) =>
          n.getClientRects().length > 0 &&
          !n.closest("[hidden]") &&
          (typeof getComputedStyle !== "function" ||
            (getComputedStyle(n).visibility !== "hidden" && getComputedStyle(n).display !== "none"))
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }
}

function normalizeMintResponse(data, renderQrSvg) {
  if (!data || typeof data !== "object" || data.ok === false) {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const words = Array.isArray(data.words)
    ? data.words
    : typeof data.phrase === "string"
      ? data.phrase.trim().split(/\s+/).filter(Boolean)
      : [];

  let safeUri = "";
  if (typeof data.uri === "string" && data.uri.trim()) {
    const uriCheck = validateSyncUri(data.uri);
    if (!uriCheck.ok) {
      throw new Error(`Rejected unsafe QR URI: ${uriCheck.error}`);
    }
    safeUri = uriCheck.uri;
  }

  let safeHub = "";
  let hubHost = "";
  if (typeof data.hub === "string" && data.hub.trim()) {
    const hubCheck = validateSyncHubUrl(data.hub);
    if (!hubCheck.ok) {
      throw new Error(`Rejected unsafe hub URL: ${hubCheck.error}`);
    }
    safeHub = hubCheck.url;
    hubHost = hubCheck.host;
  }

  let payload = null;
  if (data.payload) {
    payload = typeof data.payload === "string" ? JSON.parse(data.payload) : { ...data.payload };
    if (safeHub && !payload.hub) payload.hub = safeHub;
    if (safeUri && !payload.uri) payload.uri = safeUri;
  } else {
    const code = String(data.enroll_code || data.code || "").trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(code)) {
      return null;
    }
    const exp = Number.isFinite(Number(data.exp)) && Number(data.exp) > 0
      ? Number(data.exp)
      : Number.isFinite(Number(data.expiresAt)) && Number(data.expiresAt) > 0
        ? Math.floor(Number(data.expiresAt) / 1000)
        : nowSec + QR_SPEC_LIMITS.DAEMON_TTL_SEC;
    payload = {
      v: 2,
      host: hubHost || "127.0.0.1",
      hub: safeHub || undefined,
      uri: safeUri || undefined,
      enroll_code: code,
      exp,
    };
  }

  let svgMarkup = null;
  if (typeof renderQrSvg === "function") {
    try {
      svgMarkup = renderQrSvg(JSON.stringify(payload));
    } catch {
      svgMarkup = null;
    }
  }

  return {
    payload,
    words,
    uri: safeUri,
    chainId: data.syncChainId || data.chainId || undefined,
    hub: safeHub || undefined,
    svgMarkup,
  };
}

function buildRedeemRequestBody(payloadOrWords, opts = {}) {
  const out = {};
  if (payloadOrWords && Array.isArray(payloadOrWords.words)) {
    const words = payloadOrWords.words.map((w) => String(w || "").trim().toLowerCase()).filter(Boolean);
    out.words = words;
    out.phrase = words.join(" ");
  } else if (payloadOrWords && typeof payloadOrWords === "object") {
    const code = String(payloadOrWords.enroll_code || payloadOrWords.code || "").trim().toLowerCase();
    if (code) {
      out.enroll_code = code;
      out.code = code;
    }
    if (typeof payloadOrWords.phrase === "string" && payloadOrWords.phrase.trim()) {
      out.phrase = payloadOrWords.phrase.trim();
    }
  }
  const devId = opts.deviceId || opts.device_id || "";
  if (typeof devId === "string" && devId.trim()) {
    out.device_id = devId.trim();
    out.deviceLabel = devId.trim();
  }
  return out;
}

export function createEdgeQrHandlers({
  baseUrl = "",
  apiBase = "",
  getOwnerBearer = null,
  renderQrSvg = null,
  storage = null,
  ttlSec = QR_SPEC_LIMITS.DAEMON_TTL_SEC,
  deviceId = "",
  fetchImpl = null,
} = {}) {
  const rawBase = String(
    baseUrl ||
      apiBase ||
      (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" ? window.__CSG_API_BASE__ : "") ||
      ""
  ).trim();
  let effectiveBase = "";
  if (rawBase) {
    const check = validateSyncHubUrl(rawBase);
    if (!check.ok) {
      throw new Error(`Invalid Sync Hub baseUrl: ${check.error}`);
    }
    effectiveBase = check.url;
  }
  const doFetch = typeof fetchImpl === "function" ? fetchImpl : (...args) => fetch(...args);
  const clampedTtl = Math.min(
    QR_SPEC_LIMITS.DAEMON_TTL_SEC,
    Math.max(QR_SPEC_LIMITS.MIN_TTL_SEC, Math.floor(Number(ttlSec) || QR_SPEC_LIMITS.DAEMON_TTL_SEC))
  );

  return {
    async onMintEnrollment() {
      const headers = {
        "Content-Type": "application/json",
        "X-CSG-CSRF": "1",
      };
      const ownerBearer = typeof getOwnerBearer === "function" ? await getOwnerBearer() : null;
      const bearer = ownerBearer || getEnrolledBearerToken(storage);
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const body = JSON.stringify({ ttl_sec: clampedTtl });
      let res = await doFetch(`${effectiveBase}/api/sync/qr-code`, {
        method: "POST",
        credentials: "omit",
        headers,
        body,
      });
      if (!res.ok && (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503)) {
        res = await doFetch(`${effectiveBase}/v1/sync/qr-code`, {
          method: "POST",
          credentials: "omit",
          headers,
          body,
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `POST /api/sync/qr-code failed (${res.status})`);
      }
      const normalized = normalizeMintResponse(data, renderQrSvg);
      if (!normalized) {
        throw new Error(data.error || "Sync Hub returned invalid QR enrollment payload");
      }
      return normalized;
    },
    onRenderQrSvg: renderQrSvg,
    async onApprovePayload(payloadOrWords) {
      const reqObj = buildRedeemRequestBody(payloadOrWords, { deviceId });
      const body = JSON.stringify(reqObj);
      const headers = {
        "Content-Type": "application/json",
        "X-CSG-CSRF": "1",
      };
      let res = await doFetch(`${effectiveBase}/api/sync/qr-redeem`, {
        method: "POST",
        credentials: "omit",
        headers,
        body,
      });
      if (!res.ok && (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503)) {
        res = await doFetch(`${effectiveBase}/v1/trust/qr-redeem`, {
          method: "POST",
          credentials: "omit",
          headers,
          body,
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `POST /api/sync/qr-redeem failed (${res.status})`);
      }

      const enrolledToken = typeof data.token === "string" ? data.token.trim() : "";
      if (enrolledToken) {
        saveEnrolledBearerToken(enrolledToken, storage);
      }

      const resolvedHub = typeof data.hub === "string" && validateSyncHubUrl(data.hub).ok
        ? validateSyncHubUrl(data.hub).url
        : effectiveBase || undefined;
      const resolvedHost = payloadOrWords && typeof payloadOrWords.host === "string" && isSafeHostValue(payloadOrWords.host)
        ? payloadOrWords.host.trim()
        : undefined;
      const resolvedDeviceId = data.deviceId || data.device_id || deviceId || undefined;
      const resolvedChainId = data.syncChainId || data.chainId || undefined;

      recordEnrolledSessionMetadata(
        {
          id: resolvedDeviceId || resolvedHub || resolvedHost || "darkmatter-sync",
          kind: "darkmatter-daemon",
          label: resolvedDeviceId || resolvedHost || "Synced Device",
          host: resolvedHost,
          endpoint: resolvedHub,
          chainId: resolvedChainId,
          online: true,
          capabilities: ["sync", "qr"],
          ts: Date.now(),
        },
        storage
      );

      if (typeof window !== "undefined") {
        const metaDetail = {
          deviceId: resolvedDeviceId,
          chainId: resolvedChainId,
          hub: resolvedHub,
          endpoint: resolvedHub,
          persistent: data.persistent !== false,
          hasToken: Boolean(enrolledToken),
        };
        window.dispatchEvent(new CustomEvent("csg:sync-enrolled", { detail: metaDetail }));
        window.dispatchEvent(new CustomEvent("csg:sync-session-linked", { detail: metaDetail }));
      }
      return data;
    },
  };
}

export function wireQrSyncModal(opts = {}) {
  const merged =
    opts.onMintEnrollment || opts.onApprovePayload
      ? opts
      : { ...createEdgeQrHandlers(opts), ...opts };
  const ctrl = new QrSyncModalController(merged);
  const root = ctrl.getRoot();
  if (root) {
    root._csgQrCtrl = ctrl;
  }
  if (root && root.getAttribute("data-qr-wired") !== "1") {
    root.setAttribute("data-qr-wired", "1");
    const active = () => root._csgQrCtrl || ctrl;
    root.querySelector("#qr-sync-close")?.addEventListener("click", () => active().close());
    root.querySelector("#qr-tab-present")?.addEventListener("click", () => active().switchMode("present"));
    root.querySelector("#qr-tab-scan")?.addEventListener("click", () => active().startScanner());
    root.querySelector("#qr-copy-all-words")?.addEventListener("click", () => active().copyAllWords());
    root.querySelector("#qr-toggle-words")?.addEventListener("click", () => active().toggleWords());
    root.querySelector("#qr-sync-regenerate")?.addEventListener("click", () => active().generate());
    root.querySelector("#qr-scan-capture")?.addEventListener("click", () => active().captureFrame());
    root.querySelector("#qr-scan-manual-submit")?.addEventListener("click", () => {
      const input = root.querySelector("#qr-scan-manual-input");
      active().submitScannedRaw(input?.value || "");
    });
  }
  if (typeof window !== "undefined") {
    window.csgQrSyncModal = ctrl;
  }
  return ctrl;
}

export async function openQrSyncModal(opts = {}) {
  const existing = typeof window !== "undefined" ? window.csgQrSyncModal : null;
  const ctrl = existing && typeof existing.open === "function" ? existing : wireQrSyncModal(opts);
  const opener = opts && opts.openerEl ? opts.openerEl : null;
  const mode = opts && (opts.mode === "scan" || opts.mode === "join") ? "scan" : "present";
  await ctrl.open(opener, mode);
  return ctrl;
}

if (typeof window !== "undefined") {
  window.csgOpenQrSync = (openerEl = null, opts = {}) => {
    const isPlainOpts =
      openerEl &&
      typeof openerEl === "object" &&
      !(typeof HTMLElement !== "undefined" && openerEl instanceof HTMLElement);
    const merged = isPlainOpts
      ? { ...openerEl, ...(opts && typeof opts === "object" ? opts : {}) }
      : { ...(opts && typeof opts === "object" ? opts : {}) };
    if (!isPlainOpts && openerEl && !merged.openerEl) merged.openerEl = openerEl;
    return openQrSyncModal(merged);
  };
  if (!window.__csgQrSyncEventBound) {
    window.__csgQrSyncEventBound = true;
    window.addEventListener("csg:open-qr-sync", (ev) => {
      const detail = ev && ev.detail && typeof ev.detail === "object" ? ev.detail : {};
      openQrSyncModal(detail);
    });
  }
}
