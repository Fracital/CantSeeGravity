/*
 * Real Hotbox (John Book) sidecar UI ported verbatim from agentic-patches
 * plugins/john-book/sidecars/john_book/ into CantSeeGravity.
 *
 * Exports:
 *   - CSG_HOTBOX_SURFACE_ID
 *   - shouldUseCustomHotbox()
 *   - mountHotboxSurfaceAB(hostEl, options)
 *   - renderHotboxHtml(options)
 *   - mountHotboxPanel(hostEl, conversationId, options)
 *   - window.CSGHotboxPanel = { CSG_HOTBOX_SURFACE_ID, shouldUseCustomHotbox, mountHotboxSurfaceAB, mountHotboxPanel, renderHotboxHtml }
 *
 * Supports ?ab=hotbox&mode=js|custom via window.CSGVdomApplier.
 *
 * NOTE: Per user rule, the "Live" badge with the green dot is intentionally
 * omitted from the Hotbox header. All other surfaces (Refresh button, title
 * "Hotbox John Book", status pills, IN THE BLUNT banner, Overview/Board/Notes
 * tabs, ROTATION GRAPH + quick actions, SMOKE TELEMETRY, Members & Rotation,
 * Target Bar, Board feed/composer, Notes spotlight/spurts/JSON) are preserved.
 *
 * Plain ASCII only, zero npm packages, scoped styles under .csg-hotbox-root.
 */

const J2W_HOTBOX_NODE = Object.freeze({
  open: 721,
  filter: 722,
  actionSelect: 723
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_INPUT = 1 << 2;

export const CSG_HOTBOX_SURFACE_ID = 36;
const CSG_HOTBOX_SURFACE_KEY = "hotbox";

export function shouldUseCustomHotbox() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(
      applier &&
      typeof applier.shouldUseCustom === "function" &&
      applier.shouldUseCustom(CSG_HOTBOX_SURFACE_KEY)
    );
  } catch {
    return false;
  }
}

function tryEmitHotboxFromWasm(hostEl, applier, options = {}) {
  try {
    const rt = typeof window !== "undefined" ? (window.csgRuntime || window.CSGRuntime) : null;
    const ex = options.instance?.exports || rt?.instance?.exports || rt?.exports || null;
    if (
      !ex ||
      !ex.memory ||
      typeof ex.csg_wasm_hotbox_emit_tab_patch !== "function" ||
      typeof ex.csg_wasm_hotbox_patch_ptr !== "function"
    ) {
      return 0;
    }
    const tabMap = { overview: 0, board: 1, notes: 2 };
    const barMap = { shame: 0, grinding: 1, proud: 2 };
    const tabCode = tabMap[options.activeTab] ?? 0;
    const round = Math.max(1, Number(options.round || 1) || 1);
    const isDark = options.theme === "light" ? 0 : 1;
    const holdingCtx = options.holdingContext ? 1 : 0;
    const puffCount = Math.max(0, Number(options.puffCount || 0) || 0);
    const barCode = barMap[options.barStatus] ?? 1;
    const patchLen = ex.csg_wasm_hotbox_emit_tab_patch(tabCode, round, isDark, holdingCtx, puffCount, barCode);
    if (!patchLen) return 0;
    const patchPtr = ex.csg_wasm_hotbox_patch_ptr();
    const bytes = new Uint8Array(ex.memory.buffer, patchPtr, patchLen).slice();
    return applier.applyPatchBuffer(hostEl, bytes);
  } catch {
    return 0;
  }
}

export async function mountHotboxSurfaceAB(hostEl, options = {}) {
  if (!hostEl) return { mode: "js", ok: false, reason: "no-host", surfaceId: CSG_HOTBOX_SURFACE_ID };
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  const surfaceId = Number.isInteger(options.surfaceId) ? options.surfaceId : CSG_HOTBOX_SURFACE_ID;
  if (!applier) {
    return { mode: "js", ok: false, reason: "applier-unavailable", surfaceId };
  }
  if (options.patchBuffer && typeof applier.applyPatchBuffer === "function") {
    const opsApplied = applier.applyPatchBuffer(hostEl, options.patchBuffer);
    return { mode: "custom", ok: opsApplied > 0, surfaceId, opsApplied, source: "patch-buffer" };
  }
  const wasmOps = tryEmitHotboxFromWasm(hostEl, applier, options);
  if (wasmOps > 0) {
    return { mode: "custom", ok: true, surfaceId, opsApplied: wasmOps, source: "wasm-hotbox-emitter" };
  }
  if (typeof applier.mountSurface === "function") {
    try {
      const res = await applier.mountSurface(surfaceId, hostEl, options);
      return { mode: "custom", ok: Boolean(res && res.opsApplied > 0), surfaceId, source: "mount-surface", ...res };
    } catch (err) {
      return { mode: "js", ok: false, reason: String(err?.message || err || "mount-failed"), surfaceId };
    }
  }
  return { mode: "js", ok: false, reason: "mount-unavailable", surfaceId };
}

function dispatchHotboxJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

const DEFAULT_SEATS = [
  { name: "diogenes", role: "Homeless Street Cynic", icon: "D" },
  { name: "schizo", role: "Pattern-Seer / Conspiracy Architect", icon: "Z" },
  { name: "socrates", role: "Philosopher / Gadfly", icon: "S" },
  { name: "nietzsche", role: "Iconoclast / Will-to-Power Thinker", icon: "N" },
  { name: "epictetus", role: "Stoic Pragmatist", icon: "E" },
  { name: "dre", role: "Note-Taker & Swarm Dispatcher", icon: "R" }
];

const SEAT_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const VALID_KINDS = new Set(["john", "john-of-all-johns", "idea", "note", "dispatch"]);
const VALID_BAR_STATUS = new Set(["shame", "grinding", "proud"]);

const SVG_LOGO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" class="brand-icon" aria-hidden="true">' +
  "<defs>" +
  '<linearGradient id="hb-jb-cone" x1="5" y1="19" x2="18" y2="6" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#e5dac6"/><stop offset="100%" stop-color="#fbf7ee"/></linearGradient>' +
  '<linearGradient id="hb-jb-filter" x1="3" y1="21" x2="7.5" y2="16.5" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#b88146"/><stop offset="100%" stop-color="#dfb178"/></linearGradient>' +
  '<radialGradient id="hb-jb-ember" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#fff4b8"/><stop offset="50%" stop-color="#ff8a24"/><stop offset="100%" stop-color="#e0311d"/></radialGradient>' +
  "</defs>" +
  '<path d="M18.4 5.2 C18.1 3.7, 19.6 3.1, 19.2 1.7" stroke="#9ca3af" stroke-width="1.25" stroke-linecap="round" opacity="0.7"/>' +
  '<path d="M20.6 6.4 C21.4 5.2, 20.5 4.2, 21.3 3.1" stroke="#9ca3af" stroke-width="1.05" stroke-linecap="round" opacity="0.5"/>' +
  '<path d="M6.2 15.6 L15.9 5.5 L18.7 8.3 L8.6 18.0 Z" fill="url(#hb-jb-cone)" stroke="#a3947c" stroke-width="0.9" stroke-linejoin="round"/>' +
  '<path d="M9.6 12.1 L12.2 14.5 M12.8 8.8 L15.5 11.3" stroke="#cbbda5" stroke-width="0.7" stroke-linecap="round"/>' +
  '<path d="M3.2 18.7 L6.2 15.6 L8.6 18.0 L5.5 21.0 C4.9 21.5, 4.0 21.4, 3.5 20.8 C2.9 20.2, 2.8 19.3, 3.2 18.7 Z" fill="url(#hb-jb-filter)" stroke="#8c5e2d" stroke-width="0.9" stroke-linejoin="round"/>' +
  '<path d="M15.6 5.8 L18.4 8.6 L19.4 7.6 L16.6 4.8 Z" fill="#52525b"/>' +
  '<path d="M16.6 4.8 L19.4 7.6 C20.3 6.8, 20.2 5.4, 19.3 4.6 C18.5 3.8, 17.3 3.9, 16.6 4.8 Z" fill="url(#hb-jb-ember)"/>' +
  '<circle cx="18.3" cy="5.8" r="0.9" fill="#fff7cc" opacity="0.95"/>' +
  "</svg>";

const HOTBOX_CSS = `
.csg-hotbox-root {
  --hb-bg: var(--background, #f6f7f9);
  --hb-surface: var(--card, #ffffff);
  --hb-surface-2: var(--muted, #f0f2f5);
  --hb-surface-3: var(--secondary, #e6e9ef);
  --hb-fg: var(--foreground, #17191c);
  --hb-fg-2: var(--secondary-foreground, #343b45);
  --hb-fg-muted: color-mix(in srgb, var(--hb-fg) 80%, var(--hb-bg));
  --hb-fg-faint: color-mix(in srgb, var(--hb-fg) 68%, var(--hb-bg));
  --hb-placeholder: color-mix(in srgb, var(--hb-fg) 72%, var(--hb-bg));
  --hb-input-bg: color-mix(in srgb, var(--hb-bg) 92%, var(--hb-fg) 4%);
  --hb-input-border: color-mix(in srgb, var(--hb-fg) 32%, var(--hb-bg));
  --hb-border: var(--border, color-mix(in srgb, var(--hb-fg) 12%, transparent));
  --hb-border-strong: var(--card-border, color-mix(in srgb, var(--hb-fg) 20%, transparent));
  --hb-ember: #b45309;
  --hb-ember-bright: #d97706;
  --hb-ember-soft: rgba(180, 83, 9, 0.12);
  --hb-rose: #d6336c;
  --hb-rose-soft: rgba(214, 51, 108, 0.11);
  --hb-indigo: #4f46e5;
  --hb-indigo-soft: rgba(79, 70, 229, 0.11);
  --hb-emerald: #0f8a5f;
  --hb-emerald-soft: rgba(15, 138, 95, 0.12);
  --hb-danger: var(--error, #cf3640);
  --hb-danger-soft: rgba(207, 54, 64, 0.12);
  --hb-hover: color-mix(in srgb, var(--hb-fg) 4.5%, transparent);
  --hb-active-bg: color-mix(in srgb, var(--hb-fg) 8%, transparent);
  --hb-field: color-mix(in srgb, var(--hb-fg) 3.5%, transparent);
  --hb-ring: color-mix(in srgb, var(--hb-ember) 85%, transparent);
  --hb-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
  --hb-shadow-md: 0 6px 20px rgba(15, 23, 42, 0.12);
  --hb-font: var(--font-family, "Inter", "Google Sans Flex", "Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
  --hb-mono: var(--editor-font-family, "JetBrains Mono", "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  --r-xs: 4px;
  --r-sm: 6px;
  --r-md: 8px;
  --r-lg: 11px;
  --ease: 150ms cubic-bezier(0.2, 0, 0, 1);
  --pad-x: 12px;
  --col: 760px;
  --inline: max(var(--pad-x), calc((100% - var(--col)) / 2));

  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--hb-bg);
  color: var(--hb-fg);
  font-family: var(--hb-font);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.csg-hotbox-root[data-hb-theme="dark"] {
  --hb-ember: #f59e0b;
  --hb-ember-bright: #fbbf24;
  --hb-ember-soft: rgba(245, 158, 11, 0.15);
  --hb-rose: #f472b6;
  --hb-rose-soft: rgba(244, 114, 182, 0.14);
  --hb-indigo: #818cf8;
  --hb-indigo-soft: rgba(129, 140, 248, 0.15);
  --hb-emerald: #34d399;
  --hb-emerald-soft: rgba(52, 211, 153, 0.14);
  --hb-danger: var(--error, #f87171);
  --hb-danger-soft: rgba(248, 113, 113, 0.14);
  --hb-hover: color-mix(in srgb, var(--hb-fg) 5.5%, transparent);
  --hb-active-bg: color-mix(in srgb, var(--hb-fg) 9%, transparent);
  --hb-field: color-mix(in srgb, var(--hb-fg) 4.5%, transparent);
  --hb-ring: color-mix(in srgb, var(--hb-ember-bright) 88%, transparent);
  --hb-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.28);
  --hb-shadow-md: 0 8px 24px rgba(0, 0, 0, 0.42);
}

.csg-hotbox-root *, .csg-hotbox-root *::before, .csg-hotbox-root *::after { box-sizing: border-box; }
.csg-hotbox-root .hb-hidden.hb-hidden.hb-hidden { display: none; }
.csg-hotbox-root .tabular { font-variant-numeric: tabular-nums; }
.csg-hotbox-root button, .csg-hotbox-root input, .csg-hotbox-root select, .csg-hotbox-root textarea {
  font: inherit;
  color: inherit;
}
.csg-hotbox-root input, .csg-hotbox-root textarea, .csg-hotbox-root select {
  color: var(--hb-fg);
  background: var(--hb-input-bg);
}
.csg-hotbox-root input::placeholder, .csg-hotbox-root textarea::placeholder {
  color: var(--hb-placeholder);
  opacity: 1;
}
.csg-hotbox-root button { cursor: pointer; }
.csg-hotbox-root :focus-visible { outline: 2px solid var(--hb-ring); outline-offset: 2px; }

.csg-hotbox-root .hb-app {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.csg-hotbox-root .hb-header {
  flex: none;
  padding: 10px var(--inline) 0;
  border-bottom: 1px solid var(--hb-border);
  background: var(--hb-bg);
}

.csg-hotbox-root .hb-header-top {
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.csg-hotbox-root .brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
}

.csg-hotbox-root .brand-icon-wrap {
  width: 30px;
  height: 30px;
  border-radius: var(--r-md);
  background: linear-gradient(145deg, var(--hb-ember-soft), var(--hb-rose-soft));
  border: 1px solid color-mix(in srgb, var(--hb-ember) 28%, var(--hb-border));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  overflow: hidden;
}

.csg-hotbox-root .brand-icon {
  width: 22px;
  height: 22px;
  display: block;
}

.csg-hotbox-root .brand-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.csg-hotbox-root .brand-title-row {
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}

.csg-hotbox-root .book-title {
  margin: 0;
  font-size: 15px;
  line-height: 1.3;
  font-weight: 650;
  letter-spacing: -0.015em;
  color: var(--hb-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.csg-hotbox-root .book-subtitle {
  flex: none;
  font-size: 12px;
  font-weight: 500;
  color: var(--hb-fg-muted);
  white-space: nowrap;
}

.csg-hotbox-root .header-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.csg-hotbox-root .hdr-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 550;
  letter-spacing: 0.005em;
  min-height: 21px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--hb-border);
  background: var(--hb-field);
  color: var(--hb-fg-muted);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.csg-hotbox-root .hdr-pill-activity {
  padding: 2px 8px 2px 7px;
  transition: background var(--ease), border-color var(--ease), color var(--ease);
}
.csg-hotbox-root .hdr-pill-activity.is-active {
  background: var(--hb-emerald-soft);
  border-color: color-mix(in srgb, var(--hb-emerald) 34%, transparent);
  color: var(--hb-emerald);
}
.csg-hotbox-root .hdr-pill-activity.is-idle {
  background: var(--hb-surface-2);
  border-color: var(--hb-border);
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .activity-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
  background: var(--hb-fg-faint);
}
.csg-hotbox-root .hdr-pill-activity.is-active .activity-dot {
  background: var(--hb-emerald);
  animation: csg-hb-dot-pulse 2s ease-out infinite;
}
.csg-hotbox-root .activity-workers {
  font-size: 11px;
  font-weight: 500;
  padding-left: 6px;
  border-left: 1px solid color-mix(in srgb, var(--hb-emerald) 28%, transparent);
  color: var(--hb-emerald);
  font-variant-numeric: tabular-nums;
  opacity: 0.95;
}

@keyframes csg-hb-dot-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--hb-emerald) 48%, transparent); }
  70% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--hb-emerald) 0%, transparent); }
  100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--hb-emerald) 0%, transparent); }
}

.csg-hotbox-root .hdr-pill-status[data-status="grinding"] {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 34%, transparent);
  color: var(--hb-ember);
}
.csg-hotbox-root .hdr-pill-status[data-status="proud"] {
  background: var(--hb-emerald-soft);
  border-color: color-mix(in srgb, var(--hb-emerald) 34%, transparent);
  color: var(--hb-emerald);
}
.csg-hotbox-root .hdr-pill-status[data-status="shame"] {
  background: var(--hb-danger-soft);
  border-color: color-mix(in srgb, var(--hb-danger) 36%, transparent);
  color: var(--hb-danger);
}
.csg-hotbox-root .hdr-pill-mode {
  background: var(--hb-rose-soft);
  border-color: color-mix(in srgb, var(--hb-rose) 28%, transparent);
  color: var(--hb-rose);
}
.csg-hotbox-root .hdr-pill-round {
  font-family: var(--hb-mono);
  font-size: 11px;
  font-weight: 600;
  background: var(--hb-indigo-soft);
  border-color: color-mix(in srgb, var(--hb-indigo) 28%, transparent);
  color: var(--hb-indigo);
}
.csg-hotbox-root .hdr-pill-tokens {
  border-color: color-mix(in srgb, var(--hb-ember) 34%, transparent);
  background: var(--hb-ember-soft);
  color: var(--hb-ember);
  font-weight: 600;
}
.csg-hotbox-root .hdr-pill-age {
  font-size: 10.5px;
  line-height: 1;
  padding: 2px 6px;
  color: var(--hb-fg-muted);
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
  min-width: 48px;
  text-align: center;
}

.csg-hotbox-root .header-actions {
  display: flex;
  align-items: center;
  flex: none;
  gap: 7px;
}

.csg-hotbox-root .blunt-banner {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 10px;
  border-radius: var(--r-md);
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--hb-ember) 9%, var(--hb-surface)),
    color-mix(in srgb, var(--hb-rose) 4%, var(--hb-surface))
  );
  border: 1px solid color-mix(in srgb, var(--hb-ember) 24%, var(--hb-border));
  min-height: 36px;
  transition: border-color var(--ease), background var(--ease);
}
.csg-hotbox-root .blunt-banner:hover {
  border-color: color-mix(in srgb, var(--hb-ember) 42%, var(--hb-border));
}
.csg-hotbox-root .blunt-tag {
  flex: none;
  font-size: 11px;
  font-weight: 700;
  font-family: var(--hb-mono);
  letter-spacing: 0.04em;
  color: var(--hb-ember);
  padding: 2px 7px;
  border-radius: var(--r-xs);
  background: var(--hb-ember-soft);
}
.csg-hotbox-root .blunt-display {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  color: var(--hb-fg);
}
.csg-hotbox-root .blunt-text {
  min-width: 0;
  font-size: 13px;
  line-height: 1.4;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-hotbox-root .blunt-edit-hint {
  flex: none;
  font-size: 11.5px;
  color: var(--hb-fg-faint);
  opacity: 0;
  transition: opacity var(--ease), color var(--ease);
}
.csg-hotbox-root .blunt-banner:hover .blunt-edit-hint,
.csg-hotbox-root .blunt-display:focus-visible .blunt-edit-hint {
  opacity: 1;
  color: var(--hb-ember);
}
.csg-hotbox-root .blunt-form {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.csg-hotbox-root .blunt-form input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 28px;
  padding: 3px 8px;
  font-size: 12.5px;
  border-radius: var(--r-xs);
  border: 1px solid color-mix(in srgb, var(--hb-ember) 45%, var(--hb-input-border));
}

.csg-hotbox-root .hb-tabs {
  display: flex;
  gap: 4px;
  margin-top: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}
.csg-hotbox-root .hb-tabs::-webkit-scrollbar { display: none; }
.csg-hotbox-root .hb-tab {
  position: relative;
  flex: none;
  white-space: nowrap;
  border: none;
  background: transparent;
  min-height: 34px;
  padding: 6px 12px 8px;
  font-size: 12.5px;
  line-height: 1.25;
  font-weight: 550;
  color: var(--hb-fg-muted);
  border-radius: var(--r-sm) var(--r-sm) 0 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--ease), background var(--ease);
}
.csg-hotbox-root .hb-tab:hover { color: var(--hb-fg); background: var(--hb-hover); }
.csg-hotbox-root .hb-tab.active { color: var(--hb-fg); }
.csg-hotbox-root .hb-tab.active::after {
  content: "";
  position: absolute;
  inset-inline: 6px;
  bottom: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: linear-gradient(90deg, var(--hb-ember), var(--hb-rose));
}
.csg-hotbox-root .tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 18px;
  min-width: 18px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--hb-fg-muted);
  background: color-mix(in srgb, var(--hb-fg) 8%, transparent);
}
.csg-hotbox-root .tab-count:empty { display: none; }

.csg-hotbox-root .hb-toast {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 40;
  padding: 7px 12px;
  border-radius: var(--r-md);
  font-size: 12.5px;
  font-weight: 500;
  background: var(--hb-surface);
  color: var(--hb-fg);
  border: 1px solid var(--hb-border-strong);
  box-shadow: var(--hb-shadow-md);
}
.csg-hotbox-root .hb-toast.error {
  border-color: color-mix(in srgb, var(--hb-danger) 50%, transparent);
  color: var(--hb-danger);
}

.csg-hotbox-root .hb-main {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}
.csg-hotbox-root .tab-body {
  display: none;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
}
.csg-hotbox-root .tab-body[data-hb-panel="board"] {
  overflow: hidden;
}
.csg-hotbox-root .tab-body.active {
  display: flex;
  flex-direction: column;
}

.csg-hotbox-root .overview-stack,
.csg-hotbox-root .notes-stack {
  padding: 12px var(--inline) 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.csg-hotbox-root .hb-card {
  min-width: 0;
  background: var(--hb-surface);
  border: 1px solid var(--hb-border);
  border-radius: var(--r-lg);
  padding: 11px 12px;
  box-shadow: var(--hb-shadow-sm);
}
.csg-hotbox-root .card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 9px;
}
.csg-hotbox-root .card-title-group {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.csg-hotbox-root .card-title {
  margin: 0;
  font-size: 11.5px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.055em;
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .callout-pill {
  font-size: 11.5px;
  font-weight: 600;
  font-family: var(--hb-mono);
  font-variant-numeric: tabular-nums;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hb-ember-soft);
  color: var(--hb-ember);
  border: 1px solid color-mix(in srgb, var(--hb-ember) 28%, transparent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 14rem;
}
.csg-hotbox-root .hint {
  font-size: 11.5px;
  color: var(--hb-fg-faint);
  white-space: nowrap;
}
.csg-hotbox-root .hb-badge {
  font-size: 11.5px;
  font-family: var(--hb-mono);
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hb-field);
  border: 1px solid var(--hb-border);
  color: var(--hb-fg-2);
}
.csg-hotbox-root .badge-ember {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 30%, transparent);
  color: var(--hb-ember);
}

.csg-hotbox-root .hb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  border: 1px solid var(--hb-border-strong);
  background: var(--hb-field);
  color: var(--hb-fg);
  border-radius: var(--r-sm);
  padding: 4px 10px;
  font-size: 12.5px;
  line-height: 1.3;
  font-weight: 500;
  transition: background var(--ease), border-color var(--ease), color var(--ease);
}
.csg-hotbox-root .hb-btn:hover { background: var(--hb-hover); border-color: color-mix(in srgb, var(--hb-fg) 22%, transparent); }
.csg-hotbox-root .hb-btn.sm { min-height: 26px; padding: 2px 8px; font-size: 11.5px; }
.csg-hotbox-root .hb-btn.btn-icon { min-height: 28px; padding: 3px 9px; font-size: 11.5px; }
.csg-hotbox-root .hb-btn.btn-ember {
  background: var(--hb-ember);
  color: #141210;
  border-color: transparent;
  font-weight: 600;
}
.csg-hotbox-root .hb-btn.btn-ember:hover { filter: brightness(1.07); }
.csg-hotbox-root .ico { flex: none; display: block; }

.csg-hotbox-root .graph-card { padding-bottom: 12px; }
.csg-hotbox-root .graph-stage {
  position: relative;
  width: 100%;
  background: radial-gradient(
    ellipse 70% 60% at 50% 48%,
    color-mix(in srgb, var(--hb-ember) 7%, transparent),
    transparent 72%
  );
  border-radius: var(--r-md);
  border: 1px solid var(--hb-border);
  overflow: hidden;
}
.csg-hotbox-root .hb-smoke-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  z-index: 0;
}
.csg-hotbox-root .graph-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  display: flex;
  justify-content: center;
  padding: 4px 2px;
}
.csg-hotbox-root .rotation-svg {
  width: 100%;
  max-width: 440px;
  height: auto;
  display: block;
}
.csg-hotbox-root .svg-arc-track {
  fill: none;
  stroke: var(--hb-border-strong);
  stroke-width: 5.5;
  stroke-linecap: round;
}
.csg-hotbox-root .svg-arc-fill {
  fill: none;
  stroke-width: 5.5;
  stroke-linecap: round;
  transition: stroke-dashoffset 260ms cubic-bezier(0.16, 1, 0.3, 1);
}
.csg-hotbox-root .svg-arc-label {
  fill: var(--hb-fg-muted);
  font-size: 10px;
  font-weight: 550;
  letter-spacing: 0.02em;
  text-anchor: middle;
  paint-order: stroke fill;
  stroke: var(--hb-surface);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.csg-hotbox-root .svg-arc-val {
  fill: var(--hb-fg);
  font-size: 11px;
  font-weight: 650;
  font-family: var(--hb-mono);
  font-variant-numeric: tabular-nums;
  text-anchor: middle;
  paint-order: stroke fill;
  stroke: var(--hb-surface);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.csg-hotbox-root .svg-edge {
  fill: none;
  stroke: color-mix(in srgb, var(--hb-fg) 22%, transparent);
  stroke-width: 1.4;
}
.csg-hotbox-root .svg-edge.next-edge {
  stroke: var(--hb-ember);
  stroke-width: 2.2;
}
.csg-hotbox-root .svg-spurt-edge {
  fill: none;
  stroke: var(--hb-indigo);
  stroke-width: 1.4;
  stroke-dasharray: 4 3;
}
.csg-hotbox-root .svg-builder-box {
  fill: var(--hb-surface-2);
  stroke: color-mix(in srgb, var(--hb-indigo) 55%, var(--hb-border));
  stroke-width: 1.1;
}
.csg-hotbox-root .svg-builder-label {
  fill: var(--hb-fg-2);
  font-size: 10px;
  font-family: var(--hb-mono);
  text-anchor: middle;
  dominant-baseline: central;
}
.csg-hotbox-root .svg-center-badge {
  fill: color-mix(in srgb, var(--hb-surface) 88%, transparent);
  stroke: var(--hb-border-strong);
  stroke-width: 1;
}
.csg-hotbox-root .svg-center-round {
  fill: var(--hb-fg);
  font-size: 11.5px;
  font-weight: 700;
  text-anchor: middle;
  font-variant-numeric: tabular-nums;
}
.csg-hotbox-root .svg-center-holder {
  fill: var(--hb-ember);
  font-size: 10px;
  font-weight: 600;
  text-anchor: middle;
}
.csg-hotbox-root .svg-center-ctx {
  fill: var(--hb-rose);
  font-size: 8.5px;
  font-weight: 700;
  font-family: var(--hb-mono);
  letter-spacing: 0.04em;
  text-anchor: middle;
}
.csg-hotbox-root .svg-seat { cursor: pointer; }
.csg-hotbox-root .svg-seat-bg {
  fill: var(--hb-surface-2);
  stroke: var(--hb-border-strong);
  stroke-width: 1.6;
  transition: stroke var(--ease), fill var(--ease);
}
.csg-hotbox-root .svg-seat:hover .svg-seat-bg { stroke: var(--hb-indigo); }
.csg-hotbox-root .svg-seat-ring {
  fill: none;
  stroke: var(--hb-border-strong);
  stroke-width: 1.75;
  pointer-events: none;
  transition: stroke var(--ease);
}
.csg-hotbox-root .svg-seat:hover .svg-seat-ring,
.csg-hotbox-root .svg-seat:focus-visible .svg-seat-ring {
  stroke: var(--hb-indigo);
  stroke-width: 2.5;
}
.csg-hotbox-root .svg-seat.active .svg-seat-ring {
  stroke: var(--hb-ember-bright);
  stroke-width: 2.5;
}
.csg-hotbox-root .svg-pulse {
  fill: none;
  stroke: var(--hb-ember);
  stroke-width: 2;
  opacity: 0.6;
  transform-box: fill-box;
  transform-origin: center;
  animation: csg-hb-ring-pulse 2.2s ease-out infinite;
  pointer-events: none;
}
@keyframes csg-hb-ring-pulse {
  0% { transform: scale(1); opacity: 0.7; }
  100% { transform: scale(1.42); opacity: 0; }
}
.csg-hotbox-root .svg-seat-monogram {
  fill: var(--hb-fg-2);
  font-size: 12px;
  font-weight: 700;
  font-family: var(--hb-mono);
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.csg-hotbox-root .svg-seat-name {
  fill: var(--hb-fg-2);
  font-size: 11px;
  font-weight: 550;
  text-anchor: middle;
  pointer-events: none;
  paint-order: stroke fill;
  stroke: var(--hb-surface);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.csg-hotbox-root .svg-seat.active .svg-seat-name {
  fill: var(--hb-ember);
  font-weight: 700;
}

.csg-hotbox-root .quick-grid {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
@media (max-width: 460px) {
  .csg-hotbox-root .quick-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.csg-hotbox-root .qbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  min-height: 32px;
  padding: 6px 7px;
  border-radius: var(--r-sm);
  border: 1px solid var(--hb-border-strong);
  background: var(--hb-surface-2);
  color: var(--hb-fg-2);
  font-size: 11.5px;
  line-height: 1.3;
  font-weight: 550;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background var(--ease), border-color var(--ease), color var(--ease);
}
.csg-hotbox-root .qbtn .ico { opacity: 0.85; }
.csg-hotbox-root .qbtn span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.csg-hotbox-root .qbtn:hover { background: var(--hb-surface-3); color: var(--hb-fg); border-color: color-mix(in srgb, var(--hb-fg) 20%, transparent); }
.csg-hotbox-root .qbtn-primary {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 38%, transparent);
  color: var(--hb-ember);
}
.csg-hotbox-root .qbtn-primary:hover {
  background: color-mix(in srgb, var(--hb-ember) 22%, transparent);
  border-color: color-mix(in srgb, var(--hb-ember) 55%, transparent);
  color: var(--hb-ember);
}
.csg-hotbox-root .qbtn.is-active {
  background: var(--hb-rose-soft);
  border-color: color-mix(in srgb, var(--hb-rose) 44%, transparent);
  color: var(--hb-rose);
}
.csg-hotbox-root .qbtn-badge {
  flex: none;
  font-size: 11px;
  font-family: var(--hb-mono);
  font-variant-numeric: tabular-nums;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--hb-ember-soft);
  color: var(--hb-ember);
}

.csg-hotbox-root .add-seat-form {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--hb-border);
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.csg-hotbox-root .add-seat-form input {
  flex: 1 1 96px;
  min-width: 0;
  min-height: 30px;
  padding: 4px 8px;
  border-radius: var(--r-sm);
  border: 1px solid var(--hb-input-border);
  font-size: 12.5px;
}
.csg-hotbox-root .add-seat-form input.icon-input {
  flex: 0 0 48px;
  text-transform: uppercase;
  text-align: center;
  font-family: var(--hb-mono);
}

.csg-hotbox-root .telemetry-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.csg-hotbox-root .tele-row { display: flex; flex-direction: column; gap: 5px; }
.csg-hotbox-root .tele-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  font-size: 12.5px;
  line-height: 1.4;
}
.csg-hotbox-root .tele-label {
  min-width: 0;
  color: var(--hb-fg-muted);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-hotbox-root .tele-value {
  flex: none;
  color: var(--hb-fg);
  font-weight: 600;
  font-family: var(--hb-mono);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.csg-hotbox-root .tele-sub { color: var(--hb-fg-muted); font-weight: 450; margin-left: 4px; }
.csg-hotbox-root .tele-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--hb-surface-3);
  overflow: hidden;
}
.csg-hotbox-root .tele-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 260ms cubic-bezier(0.2, 0, 0, 1);
}
.csg-hotbox-root .tele-fill-ember { background: linear-gradient(90deg, var(--hb-ember), var(--hb-ember-bright)); }
.csg-hotbox-root .tele-fill-indigo { background: linear-gradient(90deg, var(--hb-indigo), #a5b4fc); }
.csg-hotbox-root .tele-fill-rose { background: linear-gradient(90deg, var(--hb-rose), var(--hb-ember-bright)); }
.csg-hotbox-root .tele-fill-emerald { background: linear-gradient(90deg, var(--hb-emerald), #6ee7b7); }
.csg-hotbox-root .tele-fill-ash { background: linear-gradient(90deg, var(--hb-fg-muted), var(--hb-ember)); }

.csg-hotbox-root .avatar {
  position: relative;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--hb-surface-3);
  border: 1.5px solid var(--hb-border-strong);
  font-size: 11px;
  font-weight: 700;
  font-family: var(--hb-mono);
  color: var(--hb-fg-2);
}
.csg-hotbox-root .avatar.sm { width: 24px; height: 24px; font-size: 10px; }
.csg-hotbox-root .avatar.active { border-color: var(--hb-ember); box-shadow: 0 0 0 2px var(--hb-ember-soft); }
.csg-hotbox-root .avatar-mono { user-select: none; }

.csg-hotbox-root .seats-list { display: flex; flex-direction: column; gap: 5px; }
.csg-hotbox-root .seat-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 44px;
  padding: 7px 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--hb-border);
  background: var(--hb-field);
  overflow: hidden;
  transition: border-color var(--ease), background var(--ease);
}
@media (max-width: 420px) {
  .csg-hotbox-root .seat-row {
    flex-wrap: wrap;
    row-gap: 6px;
  }
  .csg-hotbox-root .seat-right {
    width: 100%;
    justify-content: flex-end;
  }
}
.csg-hotbox-root .seat-row:hover { border-color: var(--hb-border-strong); }
.csg-hotbox-root .seat-row.active {
  border-color: color-mix(in srgb, var(--hb-ember) 44%, transparent);
  background: color-mix(in srgb, var(--hb-ember) 7%, var(--hb-surface));
}
.csg-hotbox-root .seat-info { flex: 1 1 auto; min-width: 0; }
.csg-hotbox-root .seat-name-line { display: flex; align-items: center; gap: 5px; min-width: 0; flex-wrap: wrap; }
.csg-hotbox-root .seat-name {
  min-width: 0;
  font-weight: 600;
  font-size: 13px;
  line-height: 1.35;
  color: var(--hb-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-hotbox-root .seat-hits {
  flex: none;
  font-size: 11.5px;
  font-family: var(--hb-mono);
  font-variant-numeric: tabular-nums;
  color: var(--hb-fg-faint);
  white-space: nowrap;
}
.csg-hotbox-root .seat-role {
  font-size: 12px;
  line-height: 1.35;
  color: var(--hb-fg-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-hotbox-root .seat-right { display: flex; align-items: center; gap: 6px; flex: none; }
.csg-hotbox-root .seat-status {
  font-size: 11.5px;
  line-height: 1.3;
  font-weight: 550;
  min-height: 21px;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
  background: var(--hb-surface-2);
  color: var(--hb-fg-muted);
  border: 1px solid var(--hb-border);
}
.csg-hotbox-root .seat-status.st-holding {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 34%, transparent);
  color: var(--hb-ember);
}
.csg-hotbox-root .seat-status.st-ondeck {
  background: var(--hb-indigo-soft);
  border-color: color-mix(in srgb, var(--hb-indigo) 32%, transparent);
  color: var(--hb-indigo);
}
.csg-hotbox-root .seat-status.st-passed {
  background: var(--hb-emerald-soft);
  border-color: color-mix(in srgb, var(--hb-emerald) 30%, transparent);
  color: var(--hb-emerald);
}
.csg-hotbox-root .seat-rm {
  border: none;
  background: transparent;
  color: var(--hb-fg-faint);
  min-width: 24px;
  min-height: 24px;
  padding: 2px;
  border-radius: var(--r-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  line-height: 1;
}
.csg-hotbox-root .seat-rm:hover { color: var(--hb-danger); background: var(--hb-danger-soft); }

.csg-hotbox-root .target-footer { display: flex; flex-direction: column; gap: 8px; }
.csg-hotbox-root .target-footer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.csg-hotbox-root .target-footer-info { display: flex; align-items: baseline; gap: 7px; flex: 1 1 auto; min-width: 0; }
.csg-hotbox-root .target-kicker {
  flex: none;
  font-size: 11px;
  font-weight: 700;
  font-family: var(--hb-mono);
  letter-spacing: 0.05em;
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .target-label {
  min-width: 0;
  font-size: 13px;
  line-height: 1.35;
  font-weight: 600;
  color: var(--hb-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-hotbox-root .bar-pills { display: inline-flex; gap: 5px; }
.csg-hotbox-root .bar-pill {
  border: 1px solid var(--hb-border-strong);
  background: var(--hb-field);
  color: var(--hb-fg-muted);
  border-radius: 999px;
  min-height: 24px;
  padding: 2px 9px;
  font-size: 11.5px;
  font-weight: 550;
}
.csg-hotbox-root .bar-pill:hover { color: var(--hb-fg); }
.csg-hotbox-root .bar-pill.active[data-bar-status="shame"] {
  background: var(--hb-danger-soft);
  border-color: color-mix(in srgb, var(--hb-danger) 48%, transparent);
  color: var(--hb-danger);
}
.csg-hotbox-root .bar-pill.active[data-bar-status="grinding"] {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 48%, transparent);
  color: var(--hb-ember);
}
.csg-hotbox-root .bar-pill.active[data-bar-status="proud"] {
  background: var(--hb-emerald-soft);
  border-color: color-mix(in srgb, var(--hb-emerald) 48%, transparent);
  color: var(--hb-emerald);
}
.csg-hotbox-root .target-bar-body {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}
.csg-hotbox-root .metric-box {
  padding: 7px 9px;
  border-radius: var(--r-sm);
  background: var(--hb-field);
  border: 1px solid var(--hb-border);
}
.csg-hotbox-root .metric-k {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .metric-v {
  font-size: 12.5px;
  line-height: 1.4;
  font-family: var(--hb-mono);
  margin-top: 3px;
  color: var(--hb-fg-2);
  overflow-wrap: break-word;
}
.csg-hotbox-root .sesh-strip {
  padding-top: 8px;
  border-top: 1px solid var(--hb-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  font-family: var(--hb-mono);
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .sesh-stat strong { color: var(--hb-fg); font-weight: 600; }

.csg-hotbox-root .board-toolbar {
  flex: none;
  padding: 9px var(--inline);
  border-bottom: 1px solid var(--hb-border);
  background: var(--hb-bg);
}
.csg-hotbox-root .filter-pills { display: flex; flex-wrap: wrap; gap: 5px; }
.csg-hotbox-root .filter-pill {
  border: 1px solid var(--hb-border-strong);
  background: var(--hb-field);
  color: var(--hb-fg-muted);
  border-radius: 999px;
  min-height: 26px;
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 550;
}
.csg-hotbox-root .filter-pill:hover { color: var(--hb-fg); }
.csg-hotbox-root .filter-pill.active {
  background: var(--hb-ember-soft);
  border-color: color-mix(in srgb, var(--hb-ember) 45%, transparent);
  color: var(--hb-ember);
}

.csg-hotbox-root .hb-feed {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 11px var(--inline);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.csg-hotbox-root .entry {
  background: var(--hb-surface);
  border: 1px solid var(--hb-border);
  border-radius: var(--r-lg);
  padding: 9px 11px;
  display: flex;
  gap: 9px;
  align-items: flex-start;
  box-shadow: var(--hb-shadow-sm);
}
.csg-hotbox-root .entry.crowned {
  border-color: color-mix(in srgb, var(--hb-ember) 46%, transparent);
  background: linear-gradient(180deg, color-mix(in srgb, var(--hb-ember) 7%, var(--hb-surface)), var(--hb-surface));
}
.csg-hotbox-root .entry-body { flex: 1 1 auto; min-width: 0; }
.csg-hotbox-root .entry-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
.csg-hotbox-root .entry-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 12px; color: var(--hb-fg-muted); }
.csg-hotbox-root .entry-seat { font-weight: 650; color: var(--hb-fg); }
.csg-hotbox-root .kind-tag {
  font-size: 11px;
  font-weight: 600;
  font-family: var(--hb-mono);
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--hb-surface-2);
  color: var(--hb-fg-2);
}
.csg-hotbox-root .kind-tag.kind-john-of-all-johns { background: var(--hb-ember-soft); color: var(--hb-ember); }
.csg-hotbox-root .kind-tag.kind-john { background: var(--hb-emerald-soft); color: var(--hb-emerald); }
.csg-hotbox-root .kind-tag.kind-idea { background: var(--hb-rose-soft); color: var(--hb-rose); }
.csg-hotbox-root .kind-tag.kind-dispatch, .csg-hotbox-root .kind-tag.kind-swarm { background: var(--hb-indigo-soft); color: var(--hb-indigo); }
.csg-hotbox-root .feed-fallback-head {
  margin: 0;
  padding: 7px 10px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--hb-indigo) 26%, var(--hb-border));
  background: var(--hb-indigo-soft);
  color: var(--hb-fg-2);
  font-size: 12px;
}
.csg-hotbox-root .swarm-role { color: var(--hb-fg-faint); }
.csg-hotbox-root .entry-title { font-size: 13px; font-weight: 600; color: var(--hb-fg); margin-bottom: 3px; overflow-wrap: anywhere; }
.csg-hotbox-root .entry-text { font-size: 13px; line-height: 1.5; color: var(--hb-fg-2); white-space: pre-wrap; overflow-wrap: break-word; word-break: break-word; }
.csg-hotbox-root .crown-btn {
  flex: none;
  border: 1px solid var(--hb-border-strong);
  background: var(--hb-field);
  color: var(--hb-fg-muted);
  border-radius: var(--r-xs);
  min-height: 24px;
  padding: 2px 8px;
  font-size: 11.5px;
  font-weight: 550;
}
.csg-hotbox-root .crown-btn:hover { color: var(--hb-ember); border-color: color-mix(in srgb, var(--hb-ember) 45%, transparent); }
.csg-hotbox-root .crown-btn.active { background: var(--hb-ember-soft); border-color: color-mix(in srgb, var(--hb-ember) 48%, transparent); color: var(--hb-ember); }

.csg-hotbox-root .hb-composer {
  flex: none;
  padding: 10px var(--inline) 12px;
  border-top: 1px solid var(--hb-border);
  background: var(--hb-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.csg-hotbox-root .composer-row { display: flex; flex-wrap: wrap; gap: 7px; align-items: stretch; }
.csg-hotbox-root .hb-composer select,
.csg-hotbox-root .hb-composer input,
.csg-hotbox-root .hb-composer textarea {
  border: 1px solid var(--hb-input-border);
  border-radius: var(--r-sm);
  padding: 5px 9px;
  font-size: 12.5px;
}
.csg-hotbox-root .hb-composer select { flex: 0 1 auto; min-height: 32px; }
.csg-hotbox-root .hb-composer input { flex: 1 1 120px; min-width: 0; min-height: 32px; }
.csg-hotbox-root .hb-composer textarea { flex: 1 1 auto; min-width: 0; resize: vertical; min-height: 48px; }

.csg-hotbox-root .spotlight-card {
  border-color: color-mix(in srgb, var(--hb-ember) 36%, var(--hb-border));
  background: linear-gradient(180deg, color-mix(in srgb, var(--hb-ember) 6%, var(--hb-surface)), var(--hb-surface));
}
.csg-hotbox-root .spotlight-body, .csg-hotbox-root .compact-list { display: flex; flex-direction: column; gap: 7px; }
.csg-hotbox-root .spotlight-item, .csg-hotbox-root .compact-item {
  padding: 8px 10px;
  border-radius: var(--r-md);
  background: var(--hb-field);
  border: 1px solid var(--hb-border);
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.csg-hotbox-root .spotlight-item { border-color: color-mix(in srgb, var(--hb-ember) 24%, var(--hb-border)); }
.csg-hotbox-root .compact-item-body { flex: 1 1 auto; min-width: 0; }
.csg-hotbox-root .compact-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--hb-fg-muted);
  margin-bottom: 3px;
}
.csg-hotbox-root .table-wrap { overflow-x: auto; max-width: 100%; min-width: 0; }
.csg-hotbox-root .spurts-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.csg-hotbox-root .spurts-table th, .csg-hotbox-root .spurts-table td {
  text-align: left;
  padding: 7px 8px;
  border-bottom: 1px solid var(--hb-border);
}
.csg-hotbox-root .spurts-table th {
  font-size: 11px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.045em;
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .spurts-table tr:last-child td { border-bottom: none; }
.csg-hotbox-root .spurts-table code { font-family: var(--hb-mono); font-size: 12px; color: var(--hb-fg); background: transparent; padding: 0; }
.csg-hotbox-root .status-chip {
  font-size: 11px;
  font-family: var(--hb-mono);
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--hb-surface-2);
  color: var(--hb-fg-muted);
}
.csg-hotbox-root .status-chip.working { background: var(--hb-emerald-soft); color: var(--hb-emerald); }
.csg-hotbox-root .json-details { padding: 0; overflow: hidden; }
.csg-hotbox-root .json-summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 38px;
  padding: 8px 12px;
}
.csg-hotbox-root .json-summary::-webkit-details-marker,
.csg-hotbox-root .json-summary::marker { display: none; content: ""; }
.csg-hotbox-root .json-summary .card-title { display: inline-flex; align-items: center; gap: 7px; }
.csg-hotbox-root .json-summary .card-title::before {
  content: ">";
  display: inline-block;
  flex: none;
  font-size: 12px;
  font-family: var(--hb-mono);
  opacity: 0.65;
  transition: transform var(--ease);
}
.csg-hotbox-root .json-details[open] .json-summary .card-title::before { transform: rotate(90deg); opacity: 0.9; }
.csg-hotbox-root .json-pre {
  margin: 0;
  padding: 10px 12px;
  border-top: 1px solid var(--hb-border);
  background: var(--hb-bg);
  font-family: var(--hb-mono);
  font-size: 12px;
  line-height: 1.5;
  max-height: 20rem;
  overflow: auto;
  color: var(--hb-fg-2);
}
.csg-hotbox-root .empty-note { margin: 0; font-size: 12.5px; color: var(--hb-fg-muted); padding: 6px 2px; }
.csg-hotbox-root .notes-empty {
  padding: 8px 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--hb-border);
  background: var(--hb-surface);
}
.csg-hotbox-root .hb-age {
  font-size: 10px;
  color: var(--hb-fg-muted);
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
  margin-left: 3px;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .csg-hotbox-root .hb-smoke-canvas { display: none; }
  .csg-hotbox-root .svg-pulse,
  .csg-hotbox-root .hdr-pill-activity.is-active .activity-dot {
    animation: none !important;
  }
  .csg-hotbox-root .svg-arc-fill,
  .csg-hotbox-root .tele-fill,
  .csg-hotbox-root .svg-seat-ring,
  .csg-hotbox-root .svg-seat circle {
    transition: none !important;
  }
}
`;

function ensureHotboxStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("csg-hotbox-styles")) return;
  const style = document.createElement("style");
  style.id = "csg-hotbox-styles";
  style.textContent = HOTBOX_CSS;
  document.head.appendChild(style);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function formatStatusLabel(status) {
  const s = String(status || "grinding").trim().toLowerCase();
  if (s === "grinding") return "Grinding";
  if (s === "proud") return "Proud";
  if (s === "shame") return "Shame";
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Grinding";
}

function parseTimestampMs(v) {
  if (!v) return 0;
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : 0;
  const raw = String(v).trim();
  if (!raw) return 0;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)
    ? raw.replace(" ", "T")
    : raw;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function fmtTime(iso) {
  const ms = parseTimestampMs(iso);
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return timeStr;
  const dateStr = d.toLocaleDateString([], { month: "numeric", day: "numeric" });
  return `${dateStr} ${timeStr}`;
}

function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
  return String(Math.round(v));
}

function fmtInt(n) {
  return Math.round(Number(n) || 0).toLocaleString("en-US");
}

function fmtDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

function fmtRelativeAge(msOrIso, nowMs = Date.now()) {
  const ts = parseTimestampMs(msOrIso);
  if (!ts) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 3) return "now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function renderAgeSpan(ts) {
  const ms = parseTimestampMs(ts);
  if (!ms) return "";
  const age = fmtRelativeAge(ms);
  if (!age) return "";
  return `<span class="hb-age tabular" data-hb-ts="${ms}" title="${esc(new Date(ms).toLocaleString())}">${esc(age)}</span>`;
}

function polarToCartesian(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx, cy, r, startDeg, endDeg, sweep) {
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
}

function defaultBook(convId) {
  return {
    title: "Hotbox",
    topic: convId ? `Session ${String(convId).slice(0, 8)}` : "No active rotation yet",
    inTheBlunt: "",
    targetBar: {
      label: "Target Bar",
      current: "Baseline not set",
      target: "Set measurable target",
      status: "grinding"
    },
    round: 1,
    activeHolder: DEFAULT_SEATS[0].name,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    holdingContext: false,
    puffCount: 0,
    puffTokens: 0,
    ashAt: "",
    ashOffset: 0,
    passTimestamps: [],
    seats: DEFAULT_SEATS.map((s) => ({ ...s })),
    entries: [],
    dispatchedBuilders: []
  };
}

function normalizeMemberState(m) {
  const wake = String(m?.wake_mode || m?.state || m?.status || "").toLowerCase();
  const phase = String(m?.phase || m?.desired_state || "").toLowerCase();
  if (phase === "killed" || wake === "killed") return "killed";
  if (phase === "stopped" || wake === "stopped") return "stopped";
  if (wake === "working" || wake === "running" || phase === "working") return "working";
  return "waiting";
}

function extractSwarmMembersMap(swarmData) {
  const out = {};
  const raw = swarmData?.members?.members || swarmData?.members || {};
  if (Array.isArray(raw)) {
    for (const m of raw) {
      const name = String(m?.name || m?.id || "").trim();
      if (!name) continue;
      out[name] = {
        status: normalizeMemberState(m),
        role: String(m?.role || "worker"),
        model: String(m?.applied_model || m?.desired_model || m?.model || ""),
        conversationId: String(m?.conversation_id || m?.conversationId || "")
      };
    }
  } else if (raw && typeof raw === "object") {
    for (const [name, m] of Object.entries(raw)) {
      if (!m || typeof m !== "object") continue;
      out[name] = {
        status: normalizeMemberState(m),
        role: String(m.role || "worker"),
        model: String(m.applied_model || m.desired_model || m.model || ""),
        conversationId: String(m.conversation_id || m.conversationId || "")
      };
    }
  }
  return out;
}

function computeTelemetry(book, swarmMembers, swarmBoard, convData, startedAtMs) {
  const nowMs = Date.now();
  const memberEntries = Object.entries(swarmMembers || {});
  const activeWorkersCount = memberEntries.filter(([, m]) => m && m.status === "working").length;
  const isActive = activeWorkersCount > 0;

  let boardChars = 0;
  const seatTokens = {};
  let earliestMs = 0;
  let latestMs = parseTimestampMs(book.updatedAt);

  for (const m of swarmBoard || []) {
    const len = String(m?.text || "").length;
    boardChars += len;
    const agent = String(m?.agent || "").toLowerCase();
    if (agent) seatTokens[agent] = (seatTokens[agent] || 0) + Math.round(len / 3.6);
    const ts = parseTimestampMs(m?.time);
    if (ts > 0) {
      if (!earliestMs || ts < earliestMs) earliestMs = ts;
      if (ts > latestMs) latestMs = ts;
    }
  }

  let convChars = 0;
  const turns = Array.isArray(convData?.turns)
    ? convData.turns
    : Array.isArray(convData?.messages)
      ? convData.messages
      : [];
  for (const t of turns) {
    const txt = String(t?.text || t?.content || t?.user_text || t?.assistant_text || "");
    convChars += txt.length;
    const ts = parseTimestampMs(t?.timestamp || t?.created_at || t?.updated_at);
    if (ts > 0) {
      if (!earliestMs || ts < earliestMs) earliestMs = ts;
      if (ts > latestMs) latestMs = ts;
    }
  }

  for (const e of book.entries || []) {
    const len = String(e?.text || "").length + String(e?.title || "").length;
    const seat = String(e?.seat || "").toLowerCase();
    if (seat) seatTokens[seat] = (seatTokens[seat] || 0) + Math.round(len / 3.6);
    const ts = parseTimestampMs(e?.timestamp);
    if (ts > 0 && ts > latestMs) latestMs = ts;
  }

  const estimatedBaseTokens = Math.round((boardChars + convChars) / 3.6);
  const tokensCrunched = estimatedBaseTokens + (Number(book.puffTokens) || 0);
  const cacheReadTokens = Math.round(tokensCrunched * 0.62);
  const smokeDensityPct = clamp(Math.round((tokensCrunched / 250000) * 100), 0, 100);

  const fiveMinAgo = nowMs - 5 * 60 * 1000;
  const recentPasses = (book.passTimestamps || []).filter((ts) => ts >= fiveMinAgo).length;
  const recentBoardMsgs = (swarmBoard || []).filter((m) => parseTimestampMs(m?.time) >= fiveMinAgo).length;
  const rotationFrequency = Number(((recentPasses + recentBoardMsgs * 0.35) / 5).toFixed(2));

  const puffRate = Math.round(
    (isActive ? 1400 + activeWorkersCount * 420 : 0) +
    recentBoardMsgs * 180 +
    (Number(book.puffCount) || 0) * 120
  );

  const totalSeats = Math.max(1, (book.seats || []).length);
  const activeSeatCount = Math.min(
    totalSeats,
    activeWorkersCount + Object.keys(seatTokens).length
  );
  const ccPct = clamp(Math.round((activeSeatCount / totalSeats) * 100), 0, 100);
  const ccLabel = ccPct >= 75 ? "Locked In" : ccPct >= 40 ? "Syncing" : ccPct > 0 ? "Warming" : "Idle";

  const ashBase = Math.max(0, (book.entries || []).length + (swarmBoard || []).length - (Number(book.ashOffset) || 0));
  const ashPct = clamp(Math.round((ashBase / 40) * 100), 0, 100);
  const ashLabel = ashPct >= 75 ? "Ash Soon" : ashPct >= 35 ? "Building" : "Fresh";

  const seshDurationMs = earliestMs > 0 ? Math.max(0, nowMs - earliestMs) : Math.max(0, nowMs - startedAtMs);
  const inTheBlunt =
    String(book.inTheBlunt || book.topic || book.targetBar?.label || "Waiting to spark").trim() ||
    "Waiting to spark";

  return {
    inTheBlunt,
    tokensCrunched,
    cacheReadTokens,
    smokeDensityPct,
    rotationFrequency,
    puffRate,
    collectiveConscious: { pct: ccPct, label: ccLabel },
    collectedAshLevel: { pct: ashPct, label: ashLabel },
    seshDurationMs,
    holdingContext: Boolean(book.holdingContext),
    puffCount: Number(book.puffCount) || 0,
    isActive,
    activeWorkersCount,
    seatTokens,
    lastActivityAt: latestMs || nowMs
  };
}

function renderAvatarHtml(seatName, icon, opts = {}) {
  const clean = String(seatName || "").trim().toLowerCase();
  const mono = icon || clean.slice(0, 1).toUpperCase() || "?";
  const cls = `avatar${opts.sm ? " sm" : ""}${opts.active ? " active" : ""}`;
  return `<span class="${cls}" aria-hidden="true"><span class="avatar-mono">${esc(mono)}</span></span>`;
}

function getSeatIcon(book, seatName) {
  const found = (book?.seats || []).find((s) => s.name === seatName);
  if (found && found.icon) return found.icon;
  return String(seatName || "?").slice(0, 1).toUpperCase() || "?";
}

function countNotesTabItems(book) {
  const entries = book?.entries || [];
  const crowned = entries.filter((e) => e.kind === "john-of-all-johns").length;
  const johns = entries.filter((e) => e.kind === "john").length;
  const dreNotes = entries.filter((e) => e.kind === "note" || e.seat === "dre").length;
  return crowned + johns + dreNotes + (book?.dispatchedBuilders || []).length;
}

function sortNewestFirst(list, getTs) {
  return list
    .map((item, idx) => ({ item, idx, ms: parseTimestampMs(getTs(item)) }))
    .sort((a, b) => (b.ms !== a.ms ? b.ms - a.ms : b.idx - a.idx))
    .map((x) => x.item);
}

function createSmokeEngine(canvasEl) {
  const ctx = canvasEl && typeof canvasEl.getContext === "function" ? canvasEl.getContext("2d") : null;
  if (!ctx) return null;

  const MAX_PARTICLES = 80;
  const SPRITE_SIZE = 84;
  const SPRITE_VARIANTS = 4;

  let width = 420;
  let height = 278;
  let dpr = 1;
  let isDark = true;
  let isActive = false;
  let paused = false;
  let running = false;
  let rafId = null;
  let lastTime = 0;
  let elapsed = 0;
  let spawnCarry = 0;
  let burstEnergy = 0;
  let originX = 0.5;
  let originY = 0.45;
  let targetX = 0.5;
  let targetY = 0.45;

  let coolSprites = [];
  let warmSprites = [];
  const particles = [];

  const hash2 = (ix, iy) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const valueNoise2D = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(x - ix);
    const fy = smoothstep(y - iy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * fx + (c + (d - c) * fx - (a + (b - a) * fx)) * fy;
  };
  const fbm2D = (x, y) => valueNoise2D(x, y) * 0.65 + valueNoise2D(x * 2.03 + 17.1, y * 2.03 - 9.4) * 0.35;
  const curlNoise2D = (x, y) => {
    const eps = 0.04;
    return {
      x: (fbm2D(x, y + eps) - fbm2D(x, y - eps)) / (2 * eps),
      y: -(fbm2D(x + eps, y) - fbm2D(x - eps, y)) / (2 * eps)
    };
  };

  function makeSprite(rgb, variant) {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = SPRITE_SIZE;
    c.height = SPRITE_SIZE;
    const g = c.getContext("2d");
    if (!g) return null;
    const half = SPRITE_SIZE * 0.5;
    for (let i = 0; i < 4; i += 1) {
      const ang = (variant * 1.37 + i * 1.57) % (Math.PI * 2);
      const dist = half * (0.1 + (i % 2) * 0.12);
      const lx = half + Math.cos(ang) * dist;
      const ly = half + Math.sin(ang) * dist;
      const lr = half * (0.58 + ((variant + i) % 3) * 0.11);
      const grad = g.createRadialGradient(lx, ly, lr * 0.04, lx, ly, lr);
      grad.addColorStop(0, `rgba(${rgb}, 0.32)`);
      grad.addColorStop(0.38, `rgba(${rgb}, 0.16)`);
      grad.addColorStop(0.72, `rgba(${rgb}, 0.05)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(lx, ly, lr, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  function rebuildSprites() {
    const coolRgb = isDark ? "226, 232, 242" : "82, 92, 108";
    const warmRgb = isDark ? "251, 191, 36" : "217, 119, 6";
    coolSprites = [];
    warmSprites = [];
    for (let i = 0; i < SPRITE_VARIANTS; i += 1) {
      const c = makeSprite(coolRgb, i);
      const w = makeSprite(warmRgb, i + 2);
      if (c) coolSprites.push(c);
      if (w) warmSprites.push(w);
    }
  }

  function applySize() {
    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    const safeDpr = Math.max(1, Math.min(2, Number(dpr) || 1));
    canvasEl.width = Math.round(safeW * safeDpr);
    canvasEl.height = Math.round(safeH * safeDpr);
    ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  }

  function spawnParticle(isEmberWisp, burstBoost = 0) {
    if (particles.length >= MAX_PARTICLES) return;
    const ox = originX * width;
    const oy = originY * height;
    const spread = isEmberWisp ? 5 + burstBoost * 5 : 9 + burstBoost * 10;
    const isIdleWisp = burstBoost <= 0.05;
    particles.push({
      x: ox + (Math.random() - 0.5) * spread * 2,
      y: oy + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * (10 + burstBoost * 18),
      vy: -(14 + Math.random() * 16 + burstBoost * 20 + (isActive ? 4 : 0)),
      radius: isIdleWisp ? 5 + Math.random() * 4 : isEmberWisp ? 8 + Math.random() * 6 : 11 + Math.random() * 10,
      expand: isEmberWisp ? 1.6 + Math.random() * 0.8 : 2.3 + Math.random() * 1.5,
      age: 0,
      life: isEmberWisp ? 1.4 + Math.random() * 1.1 : 2.6 + Math.random() * 2.2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.55,
      alphaPeak: isIdleWisp ? 0.06 + Math.random() * 0.04 : (isDark ? 0.2 : 0.14) + Math.random() * 0.08,
      variant: Math.floor(Math.random() * SPRITE_VARIANTS),
      warm: isEmberWisp,
      seed: Math.random() * 100
    });
  }

  function step(now) {
    if (!running || paused) return;
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    const follow = 1 - Math.exp(-6.5 * dt);
    originX += (targetX - originX) * follow;
    originY += (targetY - originY) * follow;

    burstEnergy *= Math.exp(-dt * 0.65);
    if (burstEnergy < 0.01) burstEnergy = 0;
    const idleRate = isActive ? 0.45 : 0.15;
    const burstRate = burstEnergy > 0.08 ? burstEnergy * 9.5 : 0;
    spawnCarry += (idleRate + burstRate) * dt;
    while (spawnCarry >= 1) {
      spawnCarry -= 1;
      spawnParticle(Math.random() < (burstEnergy > 0.08 ? 0.28 : 0.35), burstEnergy);
    }

    ctx.clearRect(0, 0, width, height);
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      const curl = curlNoise2D(p.x * 0.012 + elapsed * 0.14 + p.seed * 0.05, p.y * 0.012 - elapsed * 0.22);
      const turb = (18 + t * 30) * dt;
      p.vx += curl.x * turb;
      p.vy += curl.y * turb * 0.45 - 6.5 * dt;
      const drag = Math.exp(-1.15 * dt);
      p.vx *= drag;
      p.vy = Math.max(-52, Math.min(-6, p.vy));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;

      const fadeIn = Math.min(1, t / 0.16);
      const fadeOut = Math.pow(1 - t, 1.55);
      const alpha = p.alphaPeak * smoothstep(fadeIn) * fadeOut;
      if (alpha <= 0.004) continue;

      const r = p.radius * (1 + Math.pow(t, 0.82) * p.expand);
      const spriteList = p.warm && t < 0.45 ? warmSprites : coolSprites;
      const sprite = spriteList[p.variant % spriteList.length];
      if (!sprite) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
      ctx.restore();
    }

    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(step);
    }
  }

  function cancelLoop() {
    if (rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  return {
    init(opts = {}) {
      width = Number(opts.width) || 420;
      height = Number(opts.height) || 278;
      dpr = Number(opts.dpr) || 1;
      isDark = opts.isDark !== false;
      if (Number.isFinite(opts.originX)) { originX = opts.originX; targetX = opts.originX; }
      if (Number.isFinite(opts.originY)) { originY = opts.originY; targetY = opts.originY; }
      if (typeof opts.isActive === "boolean") isActive = opts.isActive;
      paused = Boolean(opts.paused);
      rebuildSprites();
      applySize();
      running = true;
      lastTime = 0;
      if (!paused && typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        rafId = window.requestAnimationFrame(step);
      }
    },
    resize(w, h, nextDpr) {
      width = Number(w) || width;
      height = Number(h) || height;
      dpr = Number(nextDpr) || dpr;
      applySize();
    },
    setOrigin(x, y, immediate) {
      if (Number.isFinite(x)) targetX = x;
      if (Number.isFinite(y)) targetY = y;
      if (immediate) { originX = targetX; originY = targetY; }
    },
    setTheme(nextDark) {
      const d = Boolean(nextDark);
      if (d !== isDark) { isDark = d; rebuildSprites(); }
    },
    setActive(nextActive) {
      isActive = Boolean(nextActive);
    },
    puff(intensity = 1) {
      if (paused || !running) return;
      const safe = Math.max(0.2, Math.min(1.5, Number(intensity) || 1));
      burstEnergy = Math.min(1.5, burstEnergy + safe);
      const count = Math.round(8 + safe * 8);
      for (let i = 0; i < count; i += 1) {
        spawnParticle(i < Math.max(2, Math.round(count * 0.28)), safe);
      }
    },
    setPaused(nextPaused, clear) {
      paused = Boolean(nextPaused);
      if (paused) {
        cancelLoop();
        lastTime = 0;
        if (clear) {
          particles.length = 0;
          ctx.clearRect(0, 0, width, height);
        }
      } else if (running && rafId === null && typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        lastTime = 0;
        rafId = window.requestAnimationFrame(step);
      }
    },
    stop() {
      running = false;
      cancelLoop();
      particles.length = 0;
      ctx.clearRect(0, 0, width, height);
    }
  };
}

function renderGraphSvgHtml(book, tele, swarmMembers) {
  const seats = getActiveBookSeats(book);
  const allowed = buildAllowedHotboxSeats(book);
  const builders = (book.dispatchedBuilders || []).filter((b) => {
    const name = String(b?.name || "").trim().toLowerCase();
    return Boolean(name && allowed.has(name));
  });
  if (!seats.length) {
    return { svg: '<p class="empty-note">No rotation seats configured yet.</p>', origin: null };
  }

  const velPct = clamp(Math.round((tele.puffRate / 10000) * 100), 0, 100);
  const width = 420;
  const baseHeight = 278;
  const spurtRows = builders.length ? Math.ceil(builders.length / 2) : 0;
  const height = baseHeight + (spurtRows ? 18 + spurtRows * 34 : 0);
  const cx = 210;
  const cy = 138;
  const orbitR = 82;
  const nodeR = 21;
  const arcR = 126;

  const positions = seats.map((seat, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, seats.length);
    return {
      seat,
      angle,
      x: cx + orbitR * Math.cos(angle),
      y: cy + orbitR * Math.sin(angle)
    };
  });

  const activeIdx = seats.findIndex((s) => s.name === book.activeHolder);

  const leftTrack = arcPath(cx, cy, arcR, 232, 308, 1);
  const leftFillPct = tele.smokeDensityPct > 0 ? Math.max(4, tele.smokeDensityPct) : 0;
  const leftFill = leftFillPct > 0 ? arcPath(cx, cy, arcR, 232, 232 + (76 * leftFillPct) / 100, 1) : "";

  const rightTrack = arcPath(cx, cy, arcR, 128, 52, 0);
  const rightFillPct = tele.puffRate > 0 ? Math.max(5, velPct) : 0;
  const rightFill = rightFillPct > 0 ? arcPath(cx, cy, arcR, 128, 128 - (76 * rightFillPct) / 100, 0) : "";

  const edgeSvg = [];
  if (positions.length > 1) {
    const step = (2 * Math.PI) / positions.length;
    for (let i = 0; i < positions.length; i += 1) {
      const a = positions[i];
      const b = positions[(i + 1) % positions.length];
      const midAngle = a.angle + step / 2;
      const ctrlR = orbitR * 1.13;
      const ctrlX = cx + ctrlR * Math.cos(midAngle);
      const ctrlY = cy + ctrlR * Math.sin(midAngle);

      const d1x = ctrlX - a.x;
      const d1y = ctrlY - a.y;
      const d1 = Math.hypot(d1x, d1y) || 1;
      const sx = a.x + (d1x / d1) * (nodeR + 4);
      const sy = a.y + (d1y / d1) * (nodeR + 4);

      const d2x = ctrlX - b.x;
      const d2y = ctrlY - b.y;
      const d2 = Math.hypot(d2x, d2y) || 1;
      const ex = b.x + (d2x / d2) * (nodeR + 8);
      const ey = b.y + (d2y / d2) * (nodeR + 8);

      const isNext = i === activeIdx;
      edgeSvg.push(
        `<path class="svg-edge${isNext ? " next-edge" : ""}" d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" marker-end="url(#${isNext ? "hb-arrow-active" : "hb-arrow"})" />`
      );
    }
  }

  const spurtSvg = [];
  const builderNodesSvg = [];
  if (builders.length > 0) {
    const drePos = positions.find((p) => p.seat.name === "dre") || positions[positions.length - 1] || { x: cx, y: cy };
    builders.forEach((b, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2;
      const isLastSingle = idx === builders.length - 1 && builders.length % 2 === 1;
      const bx = isLastSingle ? cx : col === 0 ? 122 : 298;
      const by = baseHeight + 16 + row * 34;
      const ctrlX = (drePos.x + bx) / 2;
      const ctrlY = Math.max(drePos.y, by - 26);
      spurtSvg.push(
        `<path class="svg-spurt-edge" d="M ${drePos.x.toFixed(1)} ${(drePos.y + nodeR).toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${bx.toFixed(1)} ${(by - 14).toFixed(1)}" marker-end="url(#hb-arrow-spurt)" />`
      );
      const liveStatus = swarmMembers?.[b.name]?.status || b.status || "working";
      const label = b.name.length > 18 ? `${b.name.slice(0, 17)}..` : b.name;
      builderNodesSvg.push(
        `<g><title>${esc(`${b.name} (${liveStatus}) - ${b.johnTitle || ""}`)}</title>` +
        `<rect class="svg-builder-box" x="${(bx - 74).toFixed(1)}" y="${(by - 13).toFixed(1)}" width="148" height="26" rx="6" />` +
        `<text class="svg-builder-label" x="${bx.toFixed(1)}" y="${by.toFixed(1)}">${esc(label)}</text></g>`
      );
    });
  }

  const nodesSvg = positions
    .map(({ seat, angle, x, y }) => {
      const isActive = seat.name === book.activeHolder;
      const swarmStatus = swarmMembers?.[seat.name]?.status;
      const tooltip = swarmStatus
        ? `${seat.name} - ${seat.role} (swarm: ${swarmStatus}). Click to pass.`
        : `${seat.name} - ${seat.role}. Click to pass.`;
      const mono = seat.icon || seat.name.slice(0, 1).toUpperCase();
      const labelY = Math.sin(angle) < -0.75 ? y - nodeR - 8 : y + nodeR + 13;
      const emberAura = isActive
        ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${nodeR + 13}" fill="url(#hb-ember-glow)" pointer-events="none" />` +
          `<circle class="svg-pulse" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${nodeR}" />`
        : "";
      return (
        `<g class="svg-seat${isActive ? " active" : ""}" data-seat="${esc(seat.name)}" role="button" tabindex="0">` +
        `<title>${esc(tooltip)}</title>` +
        emberAura +
        `<circle class="svg-seat-bg" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${nodeR}" />` +
        `<text class="svg-seat-monogram" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${esc(mono)}</text>` +
        `<circle class="svg-seat-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${nodeR}" />` +
        `<text class="svg-seat-name" x="${x.toFixed(1)}" y="${labelY.toFixed(1)}">${esc(seat.name)}</text>` +
        "</g>"
      );
    })
    .join("");

  const holderLabel = book.activeHolder ? `${book.activeHolder} holding` : "idle";
  const centerBadgeH = tele.holdingContext ? 48 : 38;
  const centerBadgeY = cy - centerBadgeH / 2;

  const svg =
    `<svg class="rotation-svg" viewBox="0 0 ${width} ${height}" aria-label="Hotbox rotation graph">` +
    "<defs>" +
    '<radialGradient id="hb-ember-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#f59e0b" stop-opacity="0.48" /><stop offset="60%" stop-color="#f59e0b" stop-opacity="0.16" /><stop offset="100%" stop-color="#f59e0b" stop-opacity="0" /></radialGradient>' +
    '<linearGradient id="hb-arc-left" x1="0%" y1="100%" x2="0%" y2="0%"><stop offset="0%" stop-color="#f472b6" /><stop offset="100%" stop-color="#f59e0b" /></linearGradient>' +
    '<linearGradient id="hb-arc-right" x1="0%" y1="100%" x2="0%" y2="0%"><stop offset="0%" stop-color="#818cf8" /><stop offset="100%" stop-color="#f59e0b" /></linearGradient>' +
    '<marker id="hb-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--hb-fg-faint)" /></marker>' +
    '<marker id="hb-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--hb-ember)" /></marker>' +
    '<marker id="hb-arrow-spurt" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--hb-indigo)" /></marker>' +
    "</defs>" +
    `<path class="svg-arc-track" d="${leftTrack}" />` +
    (leftFill ? `<path class="svg-arc-fill" stroke="url(#hb-arc-left)" d="${leftFill}" />` : "") +
    `<text class="svg-arc-label" x="40" y="${cy - 4}">Puff Depth</text>` +
    `<text class="svg-arc-val" x="40" y="${cy + 11}">${esc(tele.smokeDensityPct)}%</text>` +
    `<path class="svg-arc-track" d="${rightTrack}" />` +
    (rightFill ? `<path class="svg-arc-fill" stroke="url(#hb-arc-right)" d="${rightFill}" />` : "") +
    `<text class="svg-arc-label" x="380" y="${cy - 4}">Token Vel</text>` +
    `<text class="svg-arc-val" x="380" y="${cy + 11}">${esc(fmtTokens(tele.puffRate))}/s</text>` +
    edgeSvg.join("") +
    spurtSvg.join("") +
    "<g>" +
    `<rect class="svg-center-badge" x="${cx - 56}" y="${centerBadgeY.toFixed(1)}" width="112" height="${centerBadgeH}" rx="8" />` +
    `<text class="svg-center-round" x="${cx}" y="${(centerBadgeY + 15).toFixed(1)}">Round ${esc(book.round || 1)}</text>` +
    `<text class="svg-center-holder" x="${cx}" y="${(centerBadgeY + 29).toFixed(1)}">${esc(holderLabel)}</text>` +
    (tele.holdingContext ? `<text class="svg-center-ctx" x="${cx}" y="${(centerBadgeY + 41).toFixed(1)}">HOLDING CTX</text>` : "") +
    "</g>" +
    nodesSvg +
    builderNodesSvg.join("") +
    "</svg>";

  const emberPos = activeIdx >= 0 ? positions[activeIdx] : { x: cx, y: cy };
  return {
    svg,
    origin: { x: emberPos.x, y: emberPos.y - nodeR * 0.72, w: width, h: height }
  };
}

function renderTelemetryRowsHtml(tele) {
  const rotPct = clamp(Math.round((tele.rotationFrequency / 3) * 100), 0, 100);
  const velPct = clamp(Math.round((tele.puffRate / 10000) * 100), 0, 100);
  const totalWithCache = tele.tokensCrunched + tele.cacheReadTokens;
  const cacheSharePct = totalWithCache > 0 ? clamp(Math.round((tele.cacheReadTokens / totalWithCache) * 100), 0, 100) : 0;

  const rows = [
    { label: "Tokens Crunched", value: fmtTokens(tele.tokensCrunched), sub: `${tele.smokeDensityPct}% density`, pct: tele.smokeDensityPct, cls: "tele-fill-ember" },
    { label: "Cache Read Tokens", value: fmtTokens(tele.cacheReadTokens), sub: totalWithCache > 0 ? `${cacheSharePct}% of total` : "", pct: cacheSharePct, cls: "tele-fill-indigo" },
    { label: "Puff Rate", value: `${fmtInt(tele.puffRate)} tok/s`, sub: "", pct: velPct, cls: "tele-fill-rose" },
    { label: "Rotation Frequency", value: `${tele.rotationFrequency.toFixed(2)} passes/min`, sub: "", pct: rotPct, cls: "tele-fill-indigo" },
    { label: "Collective Conscious", value: `${tele.collectiveConscious.pct}%`, sub: tele.collectiveConscious.label, pct: tele.collectiveConscious.pct, cls: "tele-fill-emerald" },
    { label: "Collected Ash Level", value: `${tele.collectedAshLevel.pct}%`, sub: tele.collectedAshLevel.label, pct: tele.collectedAshLevel.pct, cls: "tele-fill-ash" }
  ];

  return rows
    .map(
      (r) =>
        '<div class="tele-row">' +
        '<div class="tele-head">' +
        `<span class="tele-label">${esc(r.label)}</span>` +
        `<span class="tele-value">${esc(r.value)}${r.sub ? `<span class="tele-sub">(${esc(r.sub)})</span>` : ""}</span>` +
        "</div>" +
        `<div class="tele-track" role="progressbar" aria-valuenow="${esc(r.pct)}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(r.label)}">` +
        `<div class="tele-fill ${esc(r.cls)}" style="width: ${esc(r.pct)}%"></div>` +
        "</div></div>"
    )
    .join("");
}

function renderSeatsListHtml(book, tele, swarmBoard) {
  const seats = getActiveBookSeats(book);
  if (!seats.length) return '<p class="empty-note">No seats configured yet.</p>';

  const activeIdx = seats.findIndex((s) => s.name === book.activeHolder);
  const onDeckIdx = seats.length > 1 && activeIdx >= 0 ? (activeIdx + 1) % seats.length : -1;
  const hitCounts = {};
  const postedThisRound = new Set();
  for (const e of book.entries || []) {
    const seat = String(e.seat || "").toLowerCase();
    hitCounts[seat] = (hitCounts[seat] || 0) + 1;
    if (Number(e.round) === Number(book.round)) postedThisRound.add(seat);
  }

  const lastSeenBySeat = {};
  const bump = (name, ts) => {
    const k = String(name || "").toLowerCase();
    if (!k) return;
    const ms = parseTimestampMs(ts);
    if (ms > (lastSeenBySeat[k] || 0)) lastSeenBySeat[k] = ms;
  };
  for (const e of book.entries || []) bump(e?.seat, e?.timestamp);
  for (const m of swarmBoard || []) bump(m?.agent, m?.time);

  const seatTokens = tele?.seatTokens || {};
  const canRemove = seats.length > 1;

  return seats
    .map((s, idx) => {
      const isActive = s.name === book.activeHolder;
      const isOnDeck = idx === onDeckIdx;
      const isPassed = !isActive && !isOnDeck && (postedThisRound.has(s.name) || (activeIdx > 0 && idx < activeIdx));
      const hits = hitCounts[s.name] || 0;
      const seatTok = Number(s.tokens ?? seatTokens[s.name] ?? 0) || 0;

      let statusText = "Waiting";
      let statusCls = "";
      if (isActive) { statusText = "Holding Blunt"; statusCls = " st-holding"; }
      else if (isOnDeck) { statusText = "On Deck"; statusCls = " st-ondeck"; }
      else if (isPassed) { statusText = "Passed"; statusCls = " st-passed"; }

      return (
        `<div class="seat-row${isActive ? " active" : ""}" role="listitem">` +
        renderAvatarHtml(s.name, s.icon, { active: isActive }) +
        '<div class="seat-info">' +
        '<div class="seat-name-line">' +
        `<span class="seat-name">${esc(s.name)}</span>` +
        `<span class="seat-hits">${esc(hits)} ${hits === 1 ? "hit" : "hits"}</span>` +
        (seatTok > 0 ? `<span class="seat-hits tabular">${esc(fmtTokens(seatTok))} tok</span>` : "") +
        (lastSeenBySeat[s.name] ? `<span class="seat-hits tabular">${esc(fmtTime(lastSeenBySeat[s.name]))}</span> ${renderAgeSpan(lastSeenBySeat[s.name])}` : "") +
        "</div>" +
        `<div class="seat-role">${esc(s.role)}</div>` +
        "</div>" +
        '<div class="seat-right">' +
        `<span class="seat-status${statusCls}">${esc(statusText)}</span>` +
        (isActive ? "" : `<button type="button" class="hb-btn sm" data-pass-seat="${esc(s.name)}">Pass</button>`) +
        (canRemove ? `<button type="button" class="seat-rm" data-remove-seat="${esc(s.name)}" title="Remove seat" aria-label="Remove ${esc(s.name)}"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg></button>` : "") +
        "</div></div>"
      );
    })
    .join("");
}

const INACTIVE_SEAT_STATES = new Set(["killed", "stopped", "inactive", "removed", "archived"]);

export function isSeatActive(seat) {
  if (!seat) return false;
  if (typeof seat === "string") return seat.trim().length > 0;
  if (typeof seat !== "object") return false;
  const name = String(seat.name || "").trim();
  if (!name) return false;
  if (seat.active === false || seat.removed === true) return false;
  const st = String(seat.status || seat.state || "").trim().toLowerCase();
  if (st && INACTIVE_SEAT_STATES.has(st)) return false;
  return true;
}

export function getActiveBookSeats(book) {
  const seats = book && Array.isArray(book.seats) ? book.seats : [];
  return seats.filter(isSeatActive);
}

function buildAllowedHotboxSeats(book) {
  const allowed = new Set();
  for (const s of getActiveBookSeats(book)) {
    const name = String(typeof s === "object" ? s.name : s || "")
      .trim()
      .toLowerCase();
    if (name) allowed.add(name);
  }
  return allowed;
}

export function filterHotboxSwarmMembers(swarmMembers, book) {
  const out = {};
  if (!swarmMembers || typeof swarmMembers !== "object") return out;
  const allowed = buildAllowedHotboxSeats(book);
  if (!allowed.size) return out;
  for (const [name, member] of Object.entries(swarmMembers)) {
    const key = String(name || "").trim().toLowerCase();
    if (!key || !allowed.has(key)) continue;
    const st = normalizeMemberState(member);
    if (st === "killed" || st === "stopped") continue;
    out[key] = { ...member, status: st };
  }
  return out;
}

export function filterHotboxSwarmBoard(swarmBoard, book, rawSwarmMembers = null) {
  if (!Array.isArray(swarmBoard) || !swarmBoard.length) return [];
  const allowed = buildAllowedHotboxSeats(book);
  if (!allowed.size) return [];
  const inactiveFromSwarm = new Set();
  if (rawSwarmMembers && typeof rawSwarmMembers === "object") {
    for (const [name, member] of Object.entries(rawSwarmMembers)) {
      const key = String(name || "").trim().toLowerCase();
      if (!key) continue;
      const st = normalizeMemberState(member);
      if (st === "killed" || st === "stopped") inactiveFromSwarm.add(key);
    }
  }
  return swarmBoard.filter((m) => {
    const author = String(m?.agent || m?.sender || m?.author || "")
      .trim()
      .toLowerCase();
    if (!author || !allowed.has(author) || inactiveFromSwarm.has(author)) return false;
    if (author === "coordinator") {
      const text = String(m?.text || "").trim();
      const mention = /^@([a-z0-9][a-z0-9_-]*)/i.exec(text);
      if (mention && (!allowed.has(mention[1].toLowerCase()) || inactiveFromSwarm.has(mention[1].toLowerCase()))) {
        return false;
      }
    }
    return true;
  });
}

function renderFeedHtml(book, swarmBoard, swarmMembers, filter) {
  const entries = book.entries || [];
  const board = filterHotboxSwarmBoard(swarmBoard, book);
  const hasEntries = entries.length > 0;
  const usingSwarmFallback = !hasEntries && board.length > 0;
  const filtered = hasEntries ? entries.filter((e) => filter === "all" || e.kind === filter) : [];

  const renderSwarmCard = (m) => {
    const author = m.agent || "unknown";
    const memberRole = swarmMembers?.[author]?.role || "";
    const icon = String(author).slice(0, 1).toUpperCase() || "?";
    return (
      '<article class="entry swarm-entry">' +
      renderAvatarHtml(author, icon, { sm: true }) +
      '<div class="entry-body"><div class="entry-head"><div class="entry-meta">' +
      `<span class="entry-seat">${esc(author)}</span>` +
      (m.kind ? `<span class="kind-tag kind-swarm">${esc(m.kind)}</span>` : "") +
      (m.seq ? `<span class="tabular">#${esc(m.seq)}</span>` : "") +
      (m.time ? `<span class="tabular">${esc(fmtTime(m.time))}</span> ${renderAgeSpan(m.time)}` : "") +
      (memberRole ? `<span class="swarm-role">${esc(memberRole)}</span>` : "") +
      "</div></div>" +
      `<div class="entry-text">${esc(m.text)}</div>` +
      "</div></article>"
    );
  };

  const renderBookCard = (e) => {
    const isCrowned = e.kind === "john-of-all-johns";
    const icon = getSeatIcon(book, e.seat);
    return (
      `<article class="entry${isCrowned ? " crowned" : ""}">` +
      renderAvatarHtml(e.seat, icon, { sm: true, active: isCrowned }) +
      '<div class="entry-body"><div class="entry-head"><div class="entry-meta">' +
      `<span class="entry-seat">${esc(e.seat)}</span>` +
      `<span class="kind-tag kind-${esc(e.kind)}">${esc(e.kind)}</span>` +
      `<span class="tabular">R${esc(e.round)}</span>` +
      `<span class="tabular">${esc(e.id)}</span>` +
      (e.timestamp ? `<span class="tabular">${esc(fmtTime(e.timestamp))}</span> ${renderAgeSpan(e.timestamp)}` : "") +
      "</div>" +
      `<button type="button" class="crown-btn${isCrowned ? " active" : ""}" data-crown-id="${esc(e.id)}" data-uncrown="${isCrowned ? "1" : "0"}">${isCrowned ? "Crowned" : "Crown"}</button>` +
      "</div>" +
      (e.title ? `<div class="entry-title">${esc(e.title)}</div>` : "") +
      `<div class="entry-text">${esc(e.text)}</div>` +
      "</div></article>"
    );
  };

  if (!hasEntries) {
    if (usingSwarmFallback && filter === "all") {
      return (
        '<p class="feed-fallback-head">Showing swarm board messages because this conversation has no John Book entries yet.</p>' +
        sortNewestFirst(board, (m) => m?.time).map(renderSwarmCard).join("")
      );
    }
    if (usingSwarmFallback) {
      return '<p class="empty-note">No John Book entries match this filter yet. Select All to view swarm board messages.</p>';
    }
    return '<p class="empty-note">No board entries or swarm messages yet.</p>';
  }

  if (!filtered.length) return '<p class="empty-note">No entries match this filter yet.</p>';

  let latestEntryMs = 0;
  for (const e of entries) {
    const ms = parseTimestampMs(e?.timestamp);
    if (ms > latestEntryMs) latestEntryMs = ms;
  }
  const newerSwarm =
    filter === "all" && board.length > 0
      ? board.filter((m) => {
          const ms = parseTimestampMs(m?.time);
          return ms > 0 && ms > latestEntryMs;
        })
      : [];

  const liveSwarmHtml = newerSwarm.length
    ? '<p class="feed-fallback-head">Live swarm board activity newer than the latest John Book entry.</p>' +
      sortNewestFirst(newerSwarm, (m) => m?.time).map(renderSwarmCard).join("")
    : "";
  const bookHtml = sortNewestFirst(filtered, (e) => e?.timestamp).map(renderBookCard).join("");
  return liveSwarmHtml + bookHtml;
}

export function renderHotboxHtml(options = {}) {
  const book = options.book || defaultBook(options.conversationId || "");
  const swarmMembers = filterHotboxSwarmMembers(options.swarmMembers, book);
  const swarmBoard = filterHotboxSwarmBoard(options.swarmBoard, book, options.swarmMembers);
  const tele = options.telemetry || computeTelemetry(book, swarmMembers, swarmBoard, null, Date.now());
  const activeTab = options.activeTab || "overview";
  const bar = book.targetBar || { label: "Target Bar", current: "", target: "", status: "grinding" };
  const barStatus = bar.status || "grinding";
  const boardCount = Math.max(0, Number((book.entries || []).length || swarmBoard.length) || 0);
  const notesCount = Math.max(0, Number(countNotesTabItems(book)) || 0);
  const workingCount = Math.max(0, Number(tele.activeWorkersCount) || 0);
  const isActive = Boolean(tele.isActive || workingCount > 0);
  const graphRes = renderGraphSvgHtml(book, tele, swarmMembers);
  const theme = options.theme || "dark";

  const activeSeats = getActiveBookSeats(book);
  const seatOptions = activeSeats
    .map((s) => `<option value="${esc(s.name)}"${s.name === book.activeHolder ? " selected" : ""}>${esc(s.name)}</option>`)
    .join("");

  return (
    `<div class="csg-hotbox-root" data-hotbox-panel="true" data-hb-theme="${esc(theme)}">` +
    '<div class="hb-app" data-hb-el="app">' +
    '<header class="hb-header">' +
    '<div class="hb-header-top">' +
    '<div class="brand">' +
    `<div class="brand-icon-wrap">${SVG_LOGO}</div>` +
    '<div class="brand-text">' +
    '<div class="brand-title-row">' +
    '<h1 class="book-title" data-hb-el="book-title">Hotbox</h1>' +
    '<span class="book-subtitle">John Book</span>' +
    "</div>" +
    '<div class="header-pills" data-hb-el="header-pills">' +
    `<span class="hdr-pill hdr-pill-activity ${isActive ? "is-active" : "is-idle"}" data-hb-el="activity-pill" role="status" aria-live="polite">` +
    '<span class="activity-dot" aria-hidden="true"></span>' +
    `<span data-hb-el="activity-label">${isActive ? "Active" : "Idle"}</span>` +
    `<span class="activity-workers${workingCount > 0 ? "" : " hb-hidden"}" data-hb-el="activity-workers">${workingCount > 0 ? `${workingCount} working` : ""}</span>` +
    "</span>" +
    `<span class="hdr-pill hdr-pill-status" data-hb-el="status-pill" data-status="${esc(barStatus)}">${esc(formatStatusLabel(barStatus))}</span>` +
    `<span class="hdr-pill hdr-pill-mode" data-hb-el="mode-pill">${tele.holdingContext ? "Holding Context" : "Hotbox"}</span>` +
    `<span class="hdr-pill hdr-pill-round" data-hb-el="round-pill">R${esc(book.round || 1)}</span>` +
    "</div></div></div>" +
    '<div class="header-actions">' +
    '<button type="button" class="hb-btn btn-icon" data-hb-el="btn-refresh" title="Refresh now" aria-label="Refresh">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M13.5 8a5.5 5.5 0 1 1-1.4-3.65M13.5 2.5v2.75h-2.75"/></svg>' +
    "<span>Refresh</span>" +
    "</button>" +
    "</div></div>" +

    '<div class="blunt-banner" data-hb-el="blunt-banner" role="region" aria-label="In the Blunt">' +
    '<span class="blunt-tag">IN THE BLUNT</span>' +
    '<button type="button" class="blunt-display" data-hb-el="blunt-display" title="Click to edit what is currently in the blunt">' +
    `<span class="blunt-text" data-hb-el="blunt-text">${esc(tele.inTheBlunt)}</span>` +
    '<span class="blunt-edit-hint">Edit</span>' +
    "</button>" +
    '<form class="blunt-form hb-hidden" data-hb-el="blunt-form" autocomplete="off">' +
    '<input type="text" maxlength="240" data-hb-el="blunt-input" placeholder="What is currently in the blunt?" aria-label="In the Blunt">' +
    '<button type="submit" class="hb-btn btn-ember sm">Save</button>' +
    '<button type="button" class="hb-btn sm" data-hb-el="blunt-cancel">Cancel</button>' +
    "</form></div>" +

    '<nav class="hb-tabs" role="tablist" aria-label="Hotbox views">' +
    `<button type="button" role="tab" aria-selected="${activeTab === "overview" ? "true" : "false"}" data-hb-tab="overview" class="hb-tab${activeTab === "overview" ? " active" : ""}">Overview</button>` +
    `<button type="button" role="tab" aria-selected="${activeTab === "board" ? "true" : "false"}" data-hb-tab="board" class="hb-tab${activeTab === "board" ? " active" : ""}">Board<span class="tab-count" data-hb-el="tab-count-board">${esc(boardCount)}</span></button>` +
    `<button type="button" role="tab" aria-selected="${activeTab === "notes" ? "true" : "false"}" data-hb-tab="notes" class="hb-tab${activeTab === "notes" ? " active" : ""}">Notes<span class="tab-count" data-hb-el="tab-count-notes">${esc(notesCount)}</span></button>` +
    "</nav></header>" +

    '<div class="hb-toast hb-hidden" data-hb-el="toast" role="status" aria-live="polite"></div>' +

    '<main class="hb-main">' +
    `<section class="tab-body${activeTab === "overview" ? " active" : ""}" data-hb-panel="overview" role="tabpanel">` +
    '<div class="overview-stack">' +

    '<section class="hb-card graph-card" aria-label="Hotbox Rotation Graph">' +
    '<div class="card-head">' +
    '<div class="card-title-group">' +
    '<h2 class="card-title">Rotation Graph</h2>' +
    `<span class="callout-pill" data-hb-el="graph-round-badge">Round ${esc(book.round || 1)}: ${esc(book.activeHolder || "-")} holding</span>` +
    "</div>" +
    '<span class="hint">Click seat to pass</span>' +
    "</div>" +
    '<div class="graph-stage">' +
    '<canvas class="hb-smoke-canvas" data-hb-el="smoke-canvas" aria-hidden="true"></canvas>' +
    `<div class="graph-wrap" data-hb-el="graph-wrap">${graphRes.svg}</div>` +
    "</div>" +
    '<div class="quick-grid" role="group" aria-label="Quick Actions">' +
    '<button type="button" class="qbtn qbtn-primary" data-hb-action="pass">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M2.5 8h10M9.5 4.5L13 8l-3.5 3.5"/></svg>' +
    "<span>Pass Blunt (Cycle)</span></button>" +
    `<button type="button" class="qbtn${tele.holdingContext ? " is-active" : ""}" data-hb-action="hold" aria-pressed="${tele.holdingContext ? "true" : "false"}">` +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M8 5v3.2l2 1.2"/></svg>' +
    `<span data-hb-el="hold-label">${tele.holdingContext ? "Holding Ctx" : "Hold Context"}</span></button>` +
    '<button type="button" class="qbtn" data-hb-action="puff">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M8.5 2.5C6.5 4.8 6 6.5 6 8.2a3.2 3.2 0 0 0 6.4 0c0-1.6-.9-3-1.8-4-.2 1-.8 1.5-1.4 1.6.2-1.1.1-2.2-.7-3.3z"/></svg>' +
    "<span>Take Puff</span>" +
    `<span class="qbtn-badge${tele.puffCount > 0 ? "" : " hb-hidden"}" data-hb-el="puff-badge">${tele.puffCount > 0 ? esc(tele.puffCount) : ""}</span></button>` +
    '<button type="button" class="qbtn" data-hb-action="ash">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M3 12.5h10M4.5 10h7M8 3v4.5M5.8 5.5L8 7.8l2.2-2.3"/></svg>' +
    "<span>Ash Context</span></button>" +
    '<button type="button" class="qbtn" data-hb-action="nextRound">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M3 4.5l4.5 3.5L3 11.5zM9 4.5l4.5 3.5L9 11.5z"/></svg>' +
    "<span>Next Round</span></button>" +
    '<button type="button" class="qbtn" data-hb-action="toggleAddSeat" aria-expanded="false">' +
    '<svg class="ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M8 3.5v9M3.5 8h9"/></svg>' +
    "<span>Add Seat</span></button>" +
    "</div>" +
    '<form class="add-seat-form hb-hidden" data-hb-el="add-seat-form" autocomplete="off">' +
    '<input type="text" data-hb-el="seat-name" placeholder="seat-name" aria-label="Seat name" required maxlength="32">' +
    '<input type="text" data-hb-el="seat-role" placeholder="Role / persona" aria-label="Seat role" maxlength="64">' +
    '<input type="text" data-hb-el="seat-icon" placeholder="IC" aria-label="Seat icon" maxlength="2" class="icon-input">' +
    '<button type="submit" class="hb-btn btn-ember sm">Add</button>' +
    '<button type="button" class="hb-btn sm" data-hb-el="btn-cancel-add-seat">Cancel</button>' +
    "</form></section>" +

    '<section class="hb-card telemetry-card" aria-label="Smoke Telemetry">' +
    '<div class="card-head">' +
    '<h2 class="card-title">Smoke Telemetry</h2>' +
    '<span class="hint tabular" data-hb-el="telemetry-tag">Live metrics</span>' +
    "</div>" +
    `<div class="telemetry-list" data-hb-el="telemetry-body">${renderTelemetryRowsHtml(tele)}</div>` +
    "</section>" +

    '<section class="hb-card members-card" aria-label="Members and Rotation">' +
    '<div class="card-head">' +
    '<h2 class="card-title">Members &amp; Rotation</h2>' +
    `<span class="hb-badge tabular" data-hb-el="seats-count">${esc(activeSeats.length)}</span>` +
    "</div>" +
    `<div class="seats-list" data-hb-el="seats-list" role="list">${renderSeatsListHtml(book, tele, swarmBoard)}</div>` +
    "</section>" +

    '<footer class="hb-card target-footer" aria-label="Target Bar">' +
    '<div class="target-footer-top">' +
    '<div class="target-footer-info">' +
    '<span class="target-kicker">TARGET BAR</span>' +
    `<span class="target-label" data-hb-el="target-label">${esc(bar.label || "Target Bar")}</span>` +
    "</div>" +
    '<div class="bar-pills" data-hb-el="target-pills" role="group" aria-label="Target Bar status">' +
    `<button type="button" class="bar-pill${barStatus === "shame" ? " active" : ""}" data-bar-status="shame">Shame</button>` +
    `<button type="button" class="bar-pill${barStatus === "grinding" ? " active" : ""}" data-bar-status="grinding">Grinding</button>` +
    `<button type="button" class="bar-pill${barStatus === "proud" ? " active" : ""}" data-bar-status="proud">Proud</button>` +
    "</div></div>" +
    '<div class="target-bar-body" data-hb-el="target-bar-body">' +
    `<div class="metric-box"><div class="metric-k">Current</div><div class="metric-v">${esc(bar.current || "-")}</div></div>` +
    `<div class="metric-box"><div class="metric-k">Target</div><div class="metric-v">${esc(bar.target || "-")}</div></div>` +
    "</div>" +
    '<div class="sesh-strip tabular" data-hb-el="sesh-strip">' +
    `<span class="sesh-stat">Sesh: <strong data-hb-el="sesh-duration">${esc(fmtDuration(tele.seshDurationMs))}</strong></span>` +
    '<span class="sesh-stat">Johns: <strong>0</strong> (0 crowned)</span>' +
    `<span class="sesh-stat">Entries: <strong>${esc((book.entries || []).length)}</strong></span>` +
    "</div></footer>" +
    "</div></section>" +

    `<section class="tab-body${activeTab === "board" ? " active" : ""}" data-hb-panel="board" role="tabpanel">` +
    '<div class="board-toolbar">' +
    '<div class="filter-pills" data-hb-el="filter-pills" role="group" aria-label="Filter entries">' +
    '<button type="button" class="filter-pill active" data-filter="all">All</button>' +
    '<button type="button" class="filter-pill" data-filter="john-of-all-johns">John of all Johns</button>' +
    '<button type="button" class="filter-pill" data-filter="john">Johns</button>' +
    '<button type="button" class="filter-pill" data-filter="idea">Ideas</button>' +
    '<button type="button" class="filter-pill" data-filter="dispatch">Dispatches</button>' +
    "</div></div>" +
    `<div class="hb-feed" data-hb-el="feed" aria-live="polite">${renderFeedHtml(book, swarmBoard, swarmMembers, "all")}</div>` +
    '<form class="hb-composer" data-hb-el="composer" autocomplete="off">' +
    '<div class="composer-row">' +
    `<select data-hb-el="comp-seat" aria-label="Seat">${seatOptions}</select>` +
    '<select data-hb-el="comp-kind" aria-label="Entry kind">' +
    '<option value="idea">idea</option><option value="john">john</option><option value="john-of-all-johns">john-of-all-johns</option><option value="note">note</option><option value="dispatch">dispatch</option>' +
    "</select>" +
    '<input type="text" data-hb-el="comp-title" placeholder="Headline (optional)" aria-label="Entry headline" maxlength="120">' +
    "</div>" +
    '<div class="composer-row">' +
    '<textarea rows="2" data-hb-el="comp-text" placeholder="Drop a john, idea, note, or dispatch..." aria-label="Entry text" required></textarea>' +
    '<button type="submit" class="hb-btn btn-ember">Post</button>' +
    "</div></form></section>" +

    `<section class="tab-body${activeTab === "notes" ? " active" : ""}" data-hb-panel="notes" role="tabpanel">` +
    '<div class="notes-stack">' +
    '<p class="empty-note notes-empty" data-hb-el="notes-empty">No notes yet.</p>' +
    '<section class="hb-card spotlight-card" aria-label="John of all Johns Spotlight">' +
    '<div class="card-head"><h2 class="card-title">John of all Johns</h2><span class="hb-badge badge-ember tabular" data-hb-el="spotlight-count">0</span></div>' +
    '<div class="spotlight-body" data-hb-el="spotlight-body"><p class="empty-note">No John of all Johns crowned yet. Crown a breakthrough on the Board tab.</p></div>' +
    "</section>" +
    '<section class="hb-card" aria-label="Whipped-Out Johns">' +
    '<div class="card-head"><h2 class="card-title">Whipped-Out Johns</h2><span class="hb-badge tabular" data-hb-el="johns-count">0</span></div>' +
    '<div class="compact-list" data-hb-el="johns-list"><p class="empty-note">No johns whipped out yet.</p></div>' +
    "</section>" +
    '<section class="hb-card" aria-label="dre Structured Notes">' +
    '<div class="card-head"><h2 class="card-title">dre\'s Structured Notes</h2><span class="hb-badge tabular" data-hb-el="dre-notes-count">0</span></div>' +
    '<div class="compact-list" data-hb-el="dre-notes-list"><p class="empty-note">No structured notes from dre yet.</p></div>' +
    "</section>" +
    '<section class="hb-card" aria-label="Swarm Spurts">' +
    '<div class="card-head"><h2 class="card-title">Swarm Spurts</h2><span class="hb-badge tabular" data-hb-el="spurts-count">0</span></div>' +
    '<div class="table-wrap" data-hb-el="spurts-wrap"><p class="empty-note">No Swarm Spurts dispatched yet.</p></div>' +
    "</section>" +
    '<details class="hb-card json-details" data-hb-el="json-details">' +
    '<summary class="json-summary"><span class="card-title">JSON Internals</span><button type="button" class="hb-btn sm" data-hb-el="btn-copy-json">Copy JSON</button></summary>' +
    '<pre class="json-pre" data-hb-el="json-pre"><code>{}</code></pre>' +
    "</details>" +
    "</div></section>" +
    "</main></div></div>"
  );
}

const hostHandles = new WeakMap();

function detectTheme() {
  if (typeof document === "undefined") return "dark";
  const root = document.documentElement;
  if (root.classList.contains("dark") || root.dataset.theme === "dark") return "dark";
  if (root.classList.contains("light") || root.dataset.theme === "light") return "light";
  const bg = typeof getComputedStyle === "function"
    ? getComputedStyle(root).getPropertyValue("--background").trim()
    : "";
  if (bg) {
    const nums = (bg.match(/[\d.]+/g) || []).map(Number);
    if (nums.length >= 3) {
      const lum = (0.2126 * nums[0] + 0.7152 * nums[1] + 0.0722 * nums[2]) / 255;
      return lum < 0.5 ? "dark" : "light";
    }
  }
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function mountHotboxPanel(hostEl, conversationId = "", options = {}) {
  if (!hostEl) return null;
  if (conversationId && typeof conversationId === "object") {
    options = conversationId;
    conversationId = options.conversationId || "";
  }
  const prev = hostHandles.get(hostEl);
  if (prev && typeof prev.destroy === "function") prev.destroy();

  ensureHotboxStyles();

  const cid = String(conversationId || "").trim();
  const remoteBase = String(options.remoteBase || "").replace(/\/+$/, "");
  const boardLimit = Number(options.boardLimit || 50);
  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? fetch : null);

  const startedAtMs = Date.now();
  const state = {
    cid,
    book: defaultBook(cid),
    swarmMembers: {},
    swarmBoard: [],
    swarmHead: 0,
    convData: null,
    tab: options.activeTab || "overview",
    filter: "all",
    editingBlunt: false,
    userEditedBlunt: false,
    userEditedSeats: false,
    lastUpdateMs: startedAtMs,
    seshBaseMs: 0,
    seshSyncedAt: startedAtMs
  };

  let destroyed = false;
  let pollTimer = null;
  let tickTimer = null;
  let toastTimer = null;
  let fetchEpoch = 0;
  let activeAbort = null;
  let resizeObserver = null;
  let smokeEngine = null;
  let lastGraphOrigin = null;

  const isDetached = () => hostEl.isConnected === false;
  const q = (name) => hostEl.querySelector(`[data-hb-el="${name}"]`);

  const useCustom = options.forceJs !== true && shouldUseCustomHotbox();
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  let renderMode = "js";
  let mountedFromCustom = false;

  if (useCustom && applier) {
    const abOpts = {
      activeTab: state.tab,
      round: state.book.round || 1,
      theme: detectTheme(),
      holdingContext: Boolean(state.book.holdingContext),
      puffCount: Number(state.book.puffCount) || 0,
      barStatus: state.book.targetBar?.status || "grinding",
      patchBuffer: options.patchBuffer,
      instance: options.instance
    };
    if (options.patchBuffer && typeof applier.applyPatchBuffer === "function") {
      try {
        if (applier.applyPatchBuffer(hostEl, options.patchBuffer) > 0 && q("app")) {
          renderMode = "custom";
          mountedFromCustom = true;
        }
      } catch {}
    } else if (typeof applier.applyPatchBuffer === "function") {
      if (tryEmitHotboxFromWasm(hostEl, applier, abOpts) > 0 && q("app")) {
        renderMode = "custom";
        mountedFromCustom = true;
      }
    }
  }

  if (!mountedFromCustom) {
    hostEl.innerHTML = renderHotboxHtml({
      conversationId: cid,
      book: state.book,
      swarmMembers: state.swarmMembers,
      swarmBoard: state.swarmBoard,
      activeTab: state.tab,
      theme: detectTheme()
    });
  }

  let rootEl = hostEl.querySelector(".csg-hotbox-root");

  function showToast(msg, isError = false) {
    const el = q("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("error", Boolean(isError));
    el.classList.remove("hb-hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hb-hidden"), 2400);
  }

  function syncSmokeOrigin(immediate = false) {
    if (!smokeEngine || !lastGraphOrigin) return;
    const canvas = q("smoke-canvas");
    const svg = q("graph-wrap")?.querySelector(".rotation-svg");
    if (!canvas || !svg) return;
    const cRect = canvas.getBoundingClientRect();
    const sRect = svg.getBoundingClientRect();
    if (cRect.width < 2 || cRect.height < 2 || sRect.width < 2 || sRect.height < 2) return;
    const px = sRect.left - cRect.left + (lastGraphOrigin.x / lastGraphOrigin.w) * sRect.width;
    const py = sRect.top - cRect.top + (lastGraphOrigin.y / lastGraphOrigin.h) * sRect.height;
    smokeEngine.setOrigin(clamp(px / cRect.width, 0.05, 0.95), clamp(py / cRect.height, 0.08, 0.92), immediate);
  }

  function initSmoke() {
    const canvas = q("smoke-canvas");
    if (!canvas) return;
    const reduced = typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
    if (reduced) return;
    smokeEngine = createSmokeEngine(canvas);
    if (!smokeEngine) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width >= 2 ? Math.round(rect.width) : 420;
    const h = rect.height >= 2 ? Math.round(rect.height) : 278;
    const dpr = Math.min(2, (typeof window !== "undefined" ? window.devicePixelRatio : 1) || 1);
    smokeEngine.init({
      width: w,
      height: h,
      dpr,
      isDark: detectTheme() === "dark",
      isActive: false,
      paused: state.tab !== "overview"
    });
    if (typeof ResizeObserver === "function" && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => {
        if (destroyed || !smokeEngine) return;
        const r = canvas.getBoundingClientRect();
        if (r.width >= 2 && r.height >= 2) {
          smokeEngine.resize(Math.round(r.width), Math.round(r.height), Math.min(2, window.devicePixelRatio || 1));
          syncSmokeOrigin(true);
        }
      });
      resizeObserver.observe(canvas.parentElement);
    }
  }

  function setTab(nextTab) {
    if (!["overview", "board", "notes"].includes(nextTab)) return;
    state.tab = nextTab;
    dispatchHotboxJs2Wasm(J2W_HOTBOX_NODE.open, J2W_EV_CLICK, { action: "tab", tab: nextTab });
    for (const btn of hostEl.querySelectorAll("[data-hb-tab]")) {
      const on = btn.getAttribute("data-hb-tab") === nextTab;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    }
    for (const panel of hostEl.querySelectorAll("[data-hb-panel]")) {
      panel.classList.toggle("active", panel.getAttribute("data-hb-panel") === nextTab);
    }
    if (smokeEngine) {
      smokeEngine.setPaused(nextTab !== "overview" || (typeof document !== "undefined" && document.hidden), false);
    }
  }

  function renderAll() {
    if (destroyed) return;
    if (isDetached()) { destroy(); return; }

    if (rootEl) rootEl.setAttribute("data-hb-theme", detectTheme());

    const book = state.book;
    const tele = computeTelemetry(book, state.swarmMembers, state.swarmBoard, state.convData, startedAtMs);
    state.seshBaseMs = tele.seshDurationMs;
    state.seshSyncedAt = Date.now();
    state.lastUpdateMs = tele.lastActivityAt || Date.now();

    const workingCount = Math.max(0, Number(tele.activeWorkersCount) || 0);
    const isActive = Boolean(tele.isActive || workingCount > 0);
    const actPill = q("activity-pill");
    if (actPill) {
      actPill.classList.toggle("is-active", isActive);
      actPill.classList.toggle("is-idle", !isActive);
    }
    const actLbl = q("activity-label");
    if (actLbl) actLbl.textContent = isActive ? "Active" : "Idle";
    const actWorkers = q("activity-workers");
    if (actWorkers) {
      if (workingCount > 0) {
        actWorkers.textContent = `${workingCount} working`;
        actWorkers.classList.remove("hb-hidden");
      } else {
        actWorkers.textContent = "";
        actWorkers.classList.add("hb-hidden");
      }
    }

    const barStatus = book.targetBar?.status || "grinding";
    const statusPill = q("status-pill");
    if (statusPill) {
      statusPill.setAttribute("data-status", barStatus);
      statusPill.textContent = formatStatusLabel(barStatus);
    }
    const modePill = q("mode-pill");
    if (modePill) modePill.textContent = tele.holdingContext ? "Holding Context" : "Hotbox";
    const roundPill = q("round-pill");
    if (roundPill) roundPill.textContent = `R${book.round || 1}`;

    const filteredBoard = filterHotboxSwarmBoard(state.swarmBoard, book);
    const boardCount = Math.max(0, Number((book.entries || []).length || filteredBoard.length) || 0);
    const notesCount = Math.max(0, Number(countNotesTabItems(book)) || 0);
    const tcBoard = q("tab-count-board");
    if (tcBoard) tcBoard.textContent = String(boardCount);
    const tcNotes = q("tab-count-notes");
    if (tcNotes) tcNotes.textContent = String(notesCount);

    if (!state.editingBlunt) {
      const bluntText = q("blunt-text");
      if (bluntText) bluntText.textContent = tele.inTheBlunt;
    }

    const roundBadge = q("graph-round-badge");
    if (roundBadge) roundBadge.textContent = `Round ${book.round || 1}: ${book.activeHolder || "-"} holding`;

    const graphWrap = q("graph-wrap");
    if (graphWrap) {
      const res = renderGraphSvgHtml(book, tele, state.swarmMembers);
      graphWrap.innerHTML = res.svg;
      lastGraphOrigin = res.origin;
      if (smokeEngine) {
        smokeEngine.setTheme(detectTheme() === "dark");
        smokeEngine.setActive(tele.isActive);
        syncSmokeOrigin(false);
      }
    }

    const holdBtn = hostEl.querySelector('[data-hb-action="hold"]');
    if (holdBtn) {
      holdBtn.classList.toggle("is-active", tele.holdingContext);
      holdBtn.setAttribute("aria-pressed", tele.holdingContext ? "true" : "false");
    }
    const holdLbl = q("hold-label");
    if (holdLbl) holdLbl.textContent = tele.holdingContext ? "Holding Ctx" : "Hold Context";
    const puffBadge = q("puff-badge");
    if (puffBadge) {
      if (tele.puffCount > 0) {
        puffBadge.textContent = String(tele.puffCount);
        puffBadge.classList.remove("hb-hidden");
      } else {
        puffBadge.classList.add("hb-hidden");
      }
    }

    const teleTag = q("telemetry-tag");
    if (teleTag) {
      const base = state.swarmHead > 0 ? `Swarm #${state.swarmHead}` : "Live metrics";
      teleTag.innerHTML = `${esc(base)} - ${esc(fmtTime(state.lastUpdateMs))} ${renderAgeSpan(state.lastUpdateMs)}`;
    }
    const teleBody = q("telemetry-body");
    if (teleBody) teleBody.innerHTML = renderTelemetryRowsHtml(tele);

    const seatsCount = q("seats-count");
    const activeSeats = getActiveBookSeats(book);
    if (seatsCount) seatsCount.textContent = String(activeSeats.length);
    const seatsList = q("seats-list");
    if (seatsList) seatsList.innerHTML = renderSeatsListHtml(book, tele, state.swarmBoard);

    const compSeat = q("comp-seat");
    if (compSeat) {
      const prevVal = compSeat.value;
      compSeat.innerHTML = activeSeats
        .map((s) => `<option value="${esc(s.name)}">${esc(s.name)}</option>`)
        .join("");
      if (prevVal && activeSeats.some((s) => s.name === prevVal)) compSeat.value = prevVal;
      else if (book.activeHolder) compSeat.value = book.activeHolder;
    }

    const bar = book.targetBar || { label: "Target Bar", current: "", target: "", status: "grinding" };
    const targetLbl = q("target-label");
    if (targetLbl) targetLbl.textContent = bar.label || "Target Bar";
    for (const pill of hostEl.querySelectorAll("[data-bar-status]")) {
      pill.classList.toggle("active", pill.getAttribute("data-bar-status") === bar.status);
    }
    const targetBody = q("target-bar-body");
    if (targetBody) {
      targetBody.innerHTML =
        `<div class="metric-box"><div class="metric-k">Current</div><div class="metric-v">${esc(bar.current || "-")}</div></div>` +
        `<div class="metric-box"><div class="metric-k">Target</div><div class="metric-v">${esc(bar.target || "-")}</div></div>`;
    }
    const johnCount = (book.entries || []).filter((e) => e.kind === "john" || e.kind === "john-of-all-johns").length;
    const crownedCount = (book.entries || []).filter((e) => e.kind === "john-of-all-johns").length;
    const seshStrip = q("sesh-strip");
    if (seshStrip) {
      seshStrip.innerHTML =
        `<span class="sesh-stat">Sesh: <strong data-hb-el="sesh-duration">${esc(fmtDuration(tele.seshDurationMs))}</strong></span>` +
        `<span class="sesh-stat">Johns: <strong>${esc(johnCount)}</strong> (${esc(crownedCount)} crowned)</span>` +
        `<span class="sesh-stat">Entries: <strong>${esc((book.entries || []).length)}</strong></span>`;
    }

    for (const pill of hostEl.querySelectorAll("[data-filter]")) {
      pill.classList.toggle("active", pill.getAttribute("data-filter") === state.filter);
    }
    const feedEl = q("feed");
    if (feedEl) feedEl.innerHTML = renderFeedHtml(book, state.swarmBoard, state.swarmMembers, state.filter);

    const entries = book.entries || [];
    const crowned = entries.filter((e) => e.kind === "john-of-all-johns");
    const johns = entries.filter((e) => e.kind === "john" || e.kind === "john-of-all-johns");
    const dreNotes = entries.filter((e) => e.kind === "note" || e.seat === "dre");
    const allowedSeats = buildAllowedHotboxSeats(book);
    const spurts = (book.dispatchedBuilders || []).filter((b) => {
      const name = String(b?.name || "").trim().toLowerCase();
      return Boolean(name && allowedSeats.has(name));
    });

    const notesEmpty = q("notes-empty");
    if (notesEmpty) notesEmpty.classList.toggle("hb-hidden", crowned.length + johns.length + dreNotes.length + spurts.length > 0);
    const spCount = q("spotlight-count");
    if (spCount) spCount.textContent = String(crowned.length);
    const spBody = q("spotlight-body");
    if (spBody) {
      spBody.innerHTML = crowned.length
        ? crowned.slice().reverse().map((e) =>
            '<article class="spotlight-item">' +
            renderAvatarHtml(e.seat, getSeatIcon(book, e.seat), { sm: true, active: true }) +
            '<div class="compact-item-body"><div class="compact-item-head">' +
            `<span><strong>${esc(e.seat)}</strong> | R${esc(e.round)} | ${esc(e.id)}</span>` +
            `<span class="tabular">${esc(fmtTime(e.timestamp))}</span> ${renderAgeSpan(e.timestamp)}` +
            "</div>" +
            (e.title ? `<div class="entry-title">${esc(e.title)}</div>` : "") +
            `<div class="entry-text">${esc(e.text)}</div></div></article>`
          ).join("")
        : '<p class="empty-note">No John of all Johns crowned yet. Crown a breakthrough on the Board tab.</p>';
    }
    const jCount = q("johns-count");
    if (jCount) jCount.textContent = String(johns.length);
    const jList = q("johns-list");
    if (jList) {
      jList.innerHTML = johns.length
        ? johns.map((e) =>
            '<div class="compact-item">' +
            renderAvatarHtml(e.seat, getSeatIcon(book, e.seat), { sm: true }) +
            '<div class="compact-item-body"><div class="compact-item-head">' +
            `<span><strong>${esc(e.seat)}</strong> | <span class="kind-tag kind-${esc(e.kind)}">${esc(e.kind)}</span> | R${esc(e.round)}</span>` +
            `<span class="tabular">${esc(e.id)}${e.timestamp ? ` - ${esc(fmtTime(e.timestamp))}` : ""} ${renderAgeSpan(e.timestamp)}</span>` +
            "</div>" +
            (e.title ? `<div class="entry-title">${esc(e.title)}</div>` : "") +
            `<div class="entry-text">${esc(e.text)}</div></div></div>`
          ).join("")
        : '<p class="empty-note">No johns whipped out yet.</p>';
    }
    const dCount = q("dre-notes-count");
    if (dCount) dCount.textContent = String(dreNotes.length);
    const dList = q("dre-notes-list");
    if (dList) {
      dList.innerHTML = dreNotes.length
        ? dreNotes.map((e) =>
            '<div class="compact-item">' +
            renderAvatarHtml(e.seat, getSeatIcon(book, e.seat), { sm: true }) +
            '<div class="compact-item-body"><div class="compact-item-head">' +
            `<span><strong>${esc(e.seat)}</strong> | ${esc(e.kind)} | R${esc(e.round)}</span>` +
            `<span class="tabular">${esc(fmtTime(e.timestamp))}</span> ${renderAgeSpan(e.timestamp)}` +
            "</div>" +
            (e.title ? `<div class="entry-title">${esc(e.title)}</div>` : "") +
            `<div class="entry-text">${esc(e.text)}</div></div></div>`
          ).join("")
        : '<p class="empty-note">No structured notes from dre yet.</p>';
    }
    const spurtCount = q("spurts-count");
    if (spurtCount) spurtCount.textContent = String(spurts.length);
    const spurtWrap = q("spurts-wrap");
    if (spurtWrap) {
      spurtWrap.innerHTML = spurts.length
        ? '<table class="spurts-table"><thead><tr><th>Builder</th><th>John</th><th>Status</th><th>Model</th><th>Time</th></tr></thead><tbody>' +
          spurts.map((b) => {
            const st = state.swarmMembers[b.name]?.status || b.status || "working";
            return `<tr><td><code>${esc(b.name)}</code></td><td>${esc(b.johnTitle || "-")}</td><td><span class="status-chip${st === "working" ? " working" : ""}">${esc(st)}</span></td><td><code>${esc(b.model || "default")}</code></td><td class="tabular">${esc(fmtTime(b.timestamp))} ${renderAgeSpan(b.timestamp)}</td></tr>`;
          }).join("") +
          "</tbody></table>"
        : '<p class="empty-note">No Swarm Spurts dispatched yet.</p>';
    }
    const jsonPre = q("json-pre");
    if (jsonPre) {
      jsonPre.innerHTML = `<code>${esc(JSON.stringify({ book, telemetry: tele }, null, 2))}</code>`;
    }
  }

  function applyAction(action, payload = {}) {
    const book = state.book;
    const nowIso = new Date().toISOString();
    book.updatedAt = nowIso;

    if (action === "pass") {
      const seats = book.seats || [];
      if (!seats.length) return;
      const target = String(payload.to || "").trim().toLowerCase();
      if (target && seats.some((s) => s.name === target)) {
        book.activeHolder = target;
      } else {
        const idx = seats.findIndex((s) => s.name === book.activeHolder);
        const nextIdx = (idx + 1) % seats.length;
        book.activeHolder = seats[nextIdx].name;
        if (nextIdx === 0 && idx >= 0) book.round = (book.round || 1) + 1;
      }
      book.passTimestamps = [...(book.passTimestamps || []), Date.now()].slice(-200);
      if (smokeEngine) smokeEngine.puff(0.85);
      showToast(`Passed blunt to ${book.activeHolder}`);
    } else if (action === "hold") {
      book.holdingContext = !book.holdingContext;
      showToast(book.holdingContext ? "Holding context" : "Released context hold");
    } else if (action === "puff") {
      book.puffCount = (book.puffCount || 0) + 1;
      book.puffTokens = (book.puffTokens || 0) + 1850;
      if (smokeEngine) smokeEngine.puff(1.15);
      showToast("Took a puff");
    } else if (action === "ash") {
      book.ashAt = nowIso;
      book.ashOffset = (book.entries || []).length + state.swarmBoard.length;
      showToast("Ashed context");
    } else if (action === "nextRound") {
      book.round = (book.round || 1) + 1;
      if (book.seats?.length) book.activeHolder = book.seats[0].name;
      if (smokeEngine) smokeEngine.puff(1.35);
      showToast(`Started Round ${book.round}`);
    } else if (action === "addSeat") {
      const name = String(payload.name || "").trim().toLowerCase();
      if (!SEAT_NAME_RE.test(name)) {
        showToast("Seat name must be lowercase alphanumeric", true);
        return false;
      }
      if (book.seats.some((s) => s.name === name)) {
        showToast(`Seat ${name} already exists`, true);
        return false;
      }
      book.seats.push({
        name,
        role: String(payload.role || "").trim() || "Custom Seat",
        icon: (String(payload.icon || "").trim() || name.slice(0, 1)).slice(0, 2).toUpperCase()
      });
      state.userEditedSeats = true;
      showToast(`Added seat ${name}`);
    } else if (action === "removeSeat") {
      const name = String(payload.name || "").trim().toLowerCase();
      if (book.seats.length <= 1) return false;
      book.seats = book.seats.filter((s) => s.name !== name);
      if (book.activeHolder === name && book.seats.length) book.activeHolder = book.seats[0].name;
      state.userEditedSeats = true;
      showToast(`Removed seat ${name}`);
    } else if (action === "setInTheBlunt") {
      const text = String(payload.text || "").trim();
      if (!text) return false;
      book.inTheBlunt = text;
      state.userEditedBlunt = true;
      showToast("Updated In the Blunt");
    } else if (action === "setTargetBar") {
      const st = String(payload.status || "").trim().toLowerCase();
      if (!VALID_BAR_STATUS.has(st)) return false;
      book.targetBar = { ...(book.targetBar || {}), status: st };
      showToast(`Target bar: ${formatStatusLabel(st)}`);
    } else if (action === "append") {
      const text = String(payload.text || "").trim();
      if (!text) return false;
      const kind = VALID_KINDS.has(payload.kind) ? payload.kind : "note";
      const id = `e-${String((book.entries || []).length + 1).padStart(3, "0")}`;
      book.entries.push({
        id,
        round: book.round || 1,
        seat: String(payload.seat || book.activeHolder || "dre"),
        kind,
        title: String(payload.title || "").trim(),
        text,
        timestamp: nowIso
      });
      if (smokeEngine) smokeEngine.puff(kind === "john-of-all-johns" ? 1.4 : 0.9);
      showToast(`Posted ${kind}`);
    } else if (action === "crown") {
      const target = (book.entries || []).find((e) => e.id === payload.id);
      if (!target) return false;
      target.kind = payload.uncrown ? "john" : "john-of-all-johns";
      if (!payload.uncrown && smokeEngine) smokeEngine.puff(1.4);
      showToast(payload.uncrown ? "Uncrowned entry" : "Crowned John of all Johns");
    }

    dispatchHotboxJs2Wasm(J2W_HOTBOX_NODE.actionSelect, J2W_EV_CLICK, {
      action,
      round: book.round || 1
    });
    renderAll();
    return true;
  }

  async function fetchLiveData(showFeedback = false) {
    if (destroyed || options.fetchLive === false || !fetchImpl) return false;
    if (isDetached()) { destroy(); return false; }

    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = controller;
    const myEpoch = ++fetchEpoch;
    const fetchOpts = controller
      ? { credentials: "include", signal: controller.signal }
      : { credentials: "include" };

    const qs = new URLSearchParams();
    if (state.cid) qs.set("id", state.cid);
    qs.set("board_limit", String(boardLimit));

    const swarmUrl = `${remoteBase}/api/swarm?${qs.toString()}`;
    const convUrl = state.cid ? `${remoteBase}/api/conversations/${encodeURIComponent(state.cid)}` : "";

    try {
      const [swarmRes, convRes] = await Promise.all([
        fetchImpl(swarmUrl, fetchOpts).then((r) => (r && r.ok ? r.json().catch(() => null) : null)).catch(() => null),
        convUrl
          ? fetchImpl(convUrl, fetchOpts).then((r) => (r && r.ok ? r.json().catch(() => null) : null)).catch(() => null)
          : Promise.resolve(null)
      ]);

      if (destroyed || myEpoch !== fetchEpoch || isDetached()) {
        if (isDetached()) destroy();
        return false;
      }
      if (activeAbort === controller) activeAbort = null;

      if (convRes && typeof convRes === "object") {
        state.convData = convRes;
        const convTitle = String(convRes.title || convRes.name || "").trim();
        if (convTitle && !state.userEditedBlunt && !state.book.inTheBlunt) {
          state.book.topic = convTitle;
          if (state.book.targetBar && state.book.targetBar.label === "Target Bar") {
            state.book.targetBar.label = convTitle;
          }
        }
      }

      if (swarmRes && typeof swarmRes === "object" && swarmRes.active !== false) {
        const rawMembersMap = extractSwarmMembersMap(swarmRes);
        const membersMap = filterHotboxSwarmMembers(rawMembersMap, state.book);
        state.swarmMembers = membersMap;
        state.swarmBoard = filterHotboxSwarmBoard(
          Array.isArray(swarmRes.board) ? swarmRes.board : [],
          state.book,
          rawMembersMap
        );
        state.swarmHead = state.swarmBoard.length;

        const goalTitle = String(swarmRes?.plan?.goal?.title || swarmRes?.members?.title || "").trim();
        if (goalTitle && !state.userEditedBlunt) {
          state.book.inTheBlunt = goalTitle;
          state.book.targetBar = {
            ...(state.book.targetBar || {}),
            label: goalTitle,
            current: `${Object.values(membersMap).filter((m) => m.status === "working").length} working`,
            target: String(swarmRes?.plan?.goal?.line || "All swarm tasks complete")
          };
        }

        state.book.dispatchedBuilders = Object.entries(membersMap)
          .filter(([name, m]) => name !== "coordinator" && m.status === "working")
          .slice(0, 6)
          .map(([name, m]) => ({
            name,
            johnTitle: swarmRes?.plan?.tasks?.[name] || m.role || "Active worker",
            status: m.status,
            model: m.model || "default",
            timestamp: new Date().toISOString()
          }));
      }

      renderAll();
      if (showFeedback) showToast("Refreshed Hotbox");
      return true;
    } catch {
      if (activeAbort === controller) activeAbort = null;
      if (showFeedback) showToast("Refresh failed", true);
      return false;
    }
  }

  /* Event bindings */
  function bindEvents() {
    for (const btn of hostEl.querySelectorAll("[data-hb-tab]")) {
      btn.addEventListener("click", () => setTab(btn.getAttribute("data-hb-tab")));
    }

    const refreshBtn = q("btn-refresh");
    if (refreshBtn) refreshBtn.addEventListener("click", () => fetchLiveData(true));

    const bluntDisplay = q("blunt-display");
    const bluntForm = q("blunt-form");
    const bluntInput = q("blunt-input");
    const bluntCancel = q("blunt-cancel");
    const openBluntEditor = () => {
      state.editingBlunt = true;
      if (bluntDisplay) bluntDisplay.classList.add("hb-hidden");
      if (bluntForm) bluntForm.classList.remove("hb-hidden");
      if (bluntInput) {
        bluntInput.value = q("blunt-text")?.textContent || "";
        bluntInput.focus();
        bluntInput.select();
      }
    };
    const closeBluntEditor = () => {
      state.editingBlunt = false;
      if (bluntForm) bluntForm.classList.add("hb-hidden");
      if (bluntDisplay) bluntDisplay.classList.remove("hb-hidden");
    };
    if (bluntDisplay) bluntDisplay.addEventListener("click", openBluntEditor);
    if (bluntCancel) bluntCancel.addEventListener("click", closeBluntEditor);
    if (bluntInput) {
      bluntInput.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); closeBluntEditor(); }
      });
    }
    if (bluntForm) {
      bluntForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = bluntInput?.value.trim() || "";
        if (text) applyAction("setInTheBlunt", { text });
        closeBluntEditor();
      });
    }

    const graphWrap = q("graph-wrap");
    if (graphWrap) {
      graphWrap.addEventListener("click", (e) => {
        const node = e.target.closest?.(".svg-seat[data-seat]");
        if (node) applyAction("pass", { to: node.getAttribute("data-seat") });
      });
      graphWrap.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const node = e.target.closest?.(".svg-seat[data-seat]");
        if (!node) return;
        e.preventDefault();
        applyAction("pass", { to: node.getAttribute("data-seat") });
      });
    }

    const addSeatForm = q("add-seat-form");
    const toggleAddSeatBtn = hostEl.querySelector('[data-hb-action="toggleAddSeat"]');
    const setAddSeatOpen = (open) => {
      if (addSeatForm) addSeatForm.classList.toggle("hb-hidden", !open);
      if (toggleAddSeatBtn) {
        toggleAddSeatBtn.setAttribute("aria-expanded", open ? "true" : "false");
        toggleAddSeatBtn.classList.toggle("is-active", open);
      }
      if (open) q("seat-name")?.focus();
    };

    for (const btn of hostEl.querySelectorAll("[data-hb-action]")) {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-hb-action");
        if (act === "toggleAddSeat") {
          const nextOpen = Boolean(addSeatForm?.classList.contains("hb-hidden"));
          setAddSeatOpen(nextOpen);
          dispatchHotboxJs2Wasm(J2W_HOTBOX_NODE.actionSelect, J2W_EV_CLICK, {
            action: "toggleAddSeat",
            open: nextOpen
          });
        } else {
          applyAction(act);
        }
      });
    }

    const cancelAddBtn = q("btn-cancel-add-seat");
    if (cancelAddBtn) cancelAddBtn.addEventListener("click", () => setAddSeatOpen(false));
    if (addSeatForm) {
      addSeatForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const nameEl = q("seat-name");
        const roleEl = q("seat-role");
        const iconEl = q("seat-icon");
        if (applyAction("addSeat", { name: nameEl?.value, role: roleEl?.value, icon: iconEl?.value })) {
          if (nameEl) nameEl.value = "";
          if (roleEl) roleEl.value = "";
          if (iconEl) iconEl.value = "";
          setAddSeatOpen(false);
        }
      });
    }

    const seatsList = q("seats-list");
    if (seatsList) {
      seatsList.addEventListener("click", (e) => {
        const passBtn = e.target.closest?.("[data-pass-seat]");
        if (passBtn) { applyAction("pass", { to: passBtn.getAttribute("data-pass-seat") }); return; }
        const rmBtn = e.target.closest?.("[data-remove-seat]");
        if (rmBtn) applyAction("removeSeat", { name: rmBtn.getAttribute("data-remove-seat") });
      });
    }

    const targetPills = q("target-pills");
    if (targetPills) {
      targetPills.addEventListener("click", (e) => {
        const btn = e.target.closest?.("[data-bar-status]");
        if (btn) applyAction("setTargetBar", { status: btn.getAttribute("data-bar-status") });
      });
    }

    const filterPills = q("filter-pills");
    if (filterPills) {
      filterPills.addEventListener("click", (e) => {
        const pill = e.target.closest?.("[data-filter]");
        if (!pill) return;
        state.filter = pill.getAttribute("data-filter") || "all";
        dispatchHotboxJs2Wasm(J2W_HOTBOX_NODE.filter, J2W_EV_INPUT, { filter: state.filter });
        renderAll();
      });
    }

    const feedEl = q("feed");
    if (feedEl) {
      feedEl.addEventListener("click", (e) => {
        const btn = e.target.closest?.(".crown-btn[data-crown-id]");
        if (!btn) return;
        applyAction("crown", {
          id: btn.getAttribute("data-crown-id"),
          uncrown: btn.getAttribute("data-uncrown") === "1"
        });
      });
    }

    const composerForm = q("composer");
    if (composerForm) {
      composerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const seat = q("comp-seat")?.value;
        const kind = q("comp-kind")?.value;
        const titleEl = q("comp-title");
        const textEl = q("comp-text");
        if (applyAction("append", { seat, kind, title: titleEl?.value, text: textEl?.value })) {
          if (titleEl) titleEl.value = "";
          if (textEl) textEl.value = "";
        }
      });
    }

    const copyJsonBtn = q("btn-copy-json");
    if (copyJsonBtn) {
      copyJsonBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = q("json-pre")?.textContent || "{}";
        try {
          await navigator.clipboard.writeText(text);
          showToast("Copied JSON to clipboard");
        } catch {
          showToast("Clipboard copy failed", true);
        }
      });
    }
  }

  function destroy() {
    destroyed = true;
    fetchEpoch += 1;
    if (activeAbort) { try { activeAbort.abort(); } catch {} activeAbort = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
    if (smokeEngine) { smokeEngine.stop(); smokeEngine = null; }
  }

  bindEvents();
  initSmoke();
  renderAll();
  dispatchHotboxJs2Wasm(J2W_HOTBOX_NODE.open, J2W_EV_CLICK, { action: "open", tab: state.tab });
  fetchLiveData(false);

  if (useCustom && !mountedFromCustom && applier && typeof applier.mountSurface === "function") {
    mountHotboxSurfaceAB(hostEl, {
      surfaceId: options.surfaceId,
      activeTab: state.tab,
      round: state.book.round || 1,
      theme: detectTheme(),
      holdingContext: Boolean(state.book.holdingContext),
      puffCount: Number(state.book.puffCount) || 0,
      barStatus: state.book.targetBar?.status || "grinding",
      instance: options.instance,
      wasmUrl: options.wasmUrl
    })
      .then((res) => {
        if (destroyed || isDetached() || !res || !res.ok) return;
        renderMode = "custom";
        if (!q("app")) {
          // Bare descriptor mount lacks data-hb-* attributes; restore interactive DOM.
          hostEl.innerHTML = renderHotboxHtml({
            conversationId: cid,
            book: state.book,
            swarmMembers: state.swarmMembers,
            swarmBoard: state.swarmBoard,
            activeTab: state.tab,
            theme: detectTheme()
          });
        }
        rootEl = hostEl.querySelector(".csg-hotbox-root");
        bindEvents();
        if (smokeEngine) {
          smokeEngine.stop();
          smokeEngine = null;
        }
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        initSmoke();
        renderAll();
      })
      .catch(() => {});
  }

  if (options.fetchLive !== false) {
    pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchLiveData(false);
    }, options.pollMs || 5000);
  }

  tickTimer = setInterval(() => {
    if (destroyed || isDetached()) { destroy(); return; }
    if (typeof document !== "undefined" && document.hidden) return;
    const nowMs = Date.now();
    const seshEl = q("sesh-duration");
    if (seshEl) {
      const elapsed = state.seshBaseMs + Math.max(0, nowMs - state.seshSyncedAt);
      seshEl.textContent = fmtDuration(elapsed);
    }
    for (const el of hostEl.querySelectorAll("[data-hb-ts]")) {
      const ts = Number(el.getAttribute("data-hb-ts"));
      if (Number.isFinite(ts) && ts > 0) el.textContent = fmtRelativeAge(ts, nowMs);
    }
  }, 1000);

  const handle = {
    refresh: () => fetchLiveData(true),
    setTab,
    getState: () => ({
      cid: state.cid,
      tab: state.tab,
      filter: state.filter,
      round: state.book.round,
      activeHolder: state.book.activeHolder,
      seatCount: (state.book.seats || []).length,
      renderMode,
      surfaceId: CSG_HOTBOX_SURFACE_ID,
      destroyed
    }),
    destroy
  };
  hostHandles.set(hostEl, handle);
  return handle;
}

if (typeof window !== "undefined") {
  window.csgMountHotboxPanel = mountHotboxPanel;
  window.CSGHotboxPanel = Object.freeze({
    CSG_HOTBOX_SURFACE_ID,
    shouldUseCustomHotbox,
    mountHotboxSurfaceAB,
    mountHotboxPanel,
    renderHotboxHtml
  });
}
