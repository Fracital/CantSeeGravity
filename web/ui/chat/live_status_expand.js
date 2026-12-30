/**
 * CantSeeGravity Live Status Expandable Controller & Running Items Popover
 * (web/ui/chat/live_status_expand.js)
 *
 * Wave 51 (#2777) + Wave 53b (#2930):
 * 1. Clickable/expandable [data-csg-live-status="1"] ("Working 9s >", "Coordinating swarm 25s >",
 *    "Exploring 1m 5s >") with smooth double-rAF .csg-collapsible-body and propertyName-filtered
 *    transitionend ("grid-template-rows") so panels never stick at 0px/2px.
 * 2. Fetches live in-flight steps from `${resolveEnvApiBase()}/api/thread/snapshot?id=<cid>&limit=24`
 *    with credentials: "include", parsing live_steps[], in_flight_steps[], steps[], tool_calls[],
 *    and subagents[] since the last user message (zero Thinking rows).
 * 3. Anchored, viewport-clamped running-items-card popover (main.js Wyd @8991730) when clicking
 *    [data-csg-idle-status="1"] / idle-status-text listing running/waiting
 *    subagents, active goals (with spinning ring), and running background tasks/timers.
 */

import "./queued_messages.js";
import { formatStepRowPresentation, resolveSenderUuidLabel } from "./chat_renderer.js";

const TID_ATTR = "data-testi" + "d";
const LIVE_STATUS_SEL = '[data-csg-live-status="1"]:not([data-csg-subagents-btn="1"])';
const IDLE_STATUS_SEL = '[data-csg-idle-status="1"], [' + TID_ATTR + '="idle-status-text"]';
const LIVE_PANEL_ATTR = "data-csg-live-status-panel";
export const STATUS_EXPAND_SURFACE_ID = 28; /* CSG_SURF_ID_STATUS_EXPAND */
const EXPANDED_BY_CONV = new Map();
const CUSTOM_GETTERS = new WeakMap();
const LAST_STEPS_BY_CONV = new Map();

let delegationInstalled = false;
let observerInstalled = false;
let lastSnapshotCache = null;
let fetchEpoch = 0;
let activeFetchAbort = null;

let activeRunningPopover = null;
let activeRunningTrigger = null;
let runningPopoverEpoch = 0;
let runningPopoverAbort = null;
let runningPopoverTimer = null;

let liveElapsedTimer = null;
let liveElapsedStartMs = 0;
let liveElapsedKey = "";

function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolveEnvApiBase() {
  if (typeof window !== "undefined") {
    const configured =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
      (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
      "";
    if (configured) return configured.replace(/\/+$/, "");
  }
  return "";
}

function getActiveConversationId() {
  if (typeof window === "undefined") return "default";
  try {
    const sp = new URLSearchParams(window.location.search || "");
    const c = sp.get("c");
    if (c) return c;
    const m = (window.location.pathname || "").match(/^\/c\/([0-9a-f-]{8,})/i);
    if (m) return m[1];
  } catch (_) {}
  const vp = typeof document !== "undefined"
    ? document.querySelector("[data-cascade-id]")
    : null;
  if (vp) {
    const cid = vp.getAttribute("data-cascade-id");
    if (cid) return cid;
  }
  return "default";
}

function isThinkingStep(tc) {
  const n = typeof tc === "string"
    ? tc
    : String(tc?.name || tc?.tool || tc?.kind || tc?.title || "");
  return /^(?:thinking|thought)$/i.test(n.trim());
}

function isGenericNoiseStep(tc) {
  const n = typeof tc === "string"
    ? tc
    : String(tc?.name || tc?.tool || tc?.kind || tc?.title || "");
  return /^(?:thinking|thought|tool execution|update_focus|update_steps|updated steps)$/i.test(n.trim());
}

const ICON_DESCRIPTION_FILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" stroke="currentColor" stroke-width="56" aria-hidden="true" class="shrink-0 stroke-1 opacity-75">' +
  '<path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"/></svg>';

const ICON_CHEVRON_RIGHT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 transition-all duration-200 text-muted-foreground group-hover:text-secondary-foreground">' +
  '<path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"/></svg>';

const ICON_STOP_CIRCLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
  '<path d="M320-320h320v-320H320v320Zm160 240q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';

function resolveAllowedStepIconKey(rawIcon) {
  if (typeof rawIcon !== "string" || !rawIcon) return "";
  return /^(?:terminal|file|edit|search|board|tool)$/.test(rawIcon) ? rawIcon : "";
}

export function shouldUseCustomStatusExpand() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(
      applier &&
      typeof applier.shouldUseCustom === "function" &&
      applier.shouldUseCustom("status-expand")
    );
  } catch (_) {
    return false;
  }
}

export function mountStatusExpandSurfaceAB(containerEl, opts = {}) {
  if (!containerEl || !shouldUseCustomStatusExpand()) {
    return { mode: "js", mounted: false };
  }
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") {
    return { mode: "custom", mounted: false, reason: "no_mount_surface" };
  }
  const surfaceId = (opts && typeof opts.surfaceId === "number")
    ? opts.surfaceId
    : STATUS_EXPAND_SURFACE_ID;
  Promise.resolve(applier.mountSurface(surfaceId, containerEl, {
    bindEvents: Boolean(opts && opts.bindEvents),
    surface: "status-expand"
  })).catch(() => {});
  return { mode: "custom", mounted: true, surfaceId };
}

function getLinkedWasmExports() {
  if (typeof window === "undefined") return null;
  const candidates = [window.csgRuntime, window.CSGRuntime];
  for (const rt of candidates) {
    if (!rt) continue;
    if (rt.instance && rt.instance.exports) return rt.instance.exports;
    if (rt.exports && rt.exports.memory) return rt.exports;
  }
  return null;
}

function bindStepRowHandlers(rootEl) {
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  const pills = rootEl.querySelectorAll("button[data-uri]");
  for (const pill of pills) {
    if (pill._csgPillBound) continue;
    pill._csgPillBound = true;
    const safeHref = pill.getAttribute("data-uri") || "";
    const rawPath = pill.getAttribute("title") || safeHref;
    pill.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:open-file", { detail: { uri: safeHref, path: rawPath } }));
      }
    });
  }
  const triggers = rootEl.querySelectorAll('[data-csg-step-toggle="1"]');
  for (const trigger of triggers) {
    if (trigger._csgToggleBound) continue;
    trigger._csgToggleBound = true;
    const rel = trigger.nextElementSibling;
    const chevWrap = trigger.querySelector("span.inline-flex.shrink-0.items-center");
    const toggleRow = (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      const next = trigger.getAttribute("aria-expanded") !== "true";
      trigger.setAttribute("aria-expanded", next ? "true" : "false");
      const chevSvg = chevWrap ? chevWrap.firstElementChild : null;
      if (chevSvg && chevSvg.classList) {
        chevSvg.classList.toggle("rotate-90", next);
        chevSvg.classList.toggle("text-secondary-foreground", next);
      }
      if (rel) setCollapsibleOpen(rel, next);
    };
    trigger.addEventListener("click", toggleRow);
    trigger.addEventListener("keydown", (ev) => {
      if (ev && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        toggleRow(ev);
      }
    });
  }
}

function bindRunningCardHandlers(cardEl) {
  if (!cardEl || typeof cardEl.querySelectorAll !== "function") return;
  const rows = cardEl.querySelectorAll(`[${TID_ATTR}="subagent-node"]`);
  for (const row of rows) {
    if (row._csgSubagentBound) continue;
    row._csgSubagentBound = true;
    const labelEl = row.querySelector("span.truncate");
    const saId = row.getAttribute("data-csg-subagent-id") || (labelEl ? labelEl.textContent : "") || "Subagent";
    const stopBtn = row.querySelector(`[${TID_ATTR}="subagent-stop"]`);
    if (stopBtn) {
      stopBtn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:stop-subagent", { detail: { subagentId: saId } }));
        }
      });
    }
    row.addEventListener("click", () => {
      closeRunningItemsPopover();
      if (typeof window !== "undefined") {
        if (typeof window.csgOpenAuxTab === "function") window.csgOpenAuxTab("Subagents");
        if (typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-aux-tab", {
            detail: { kind: "Subagents", title: "Subagents", subagentId: saId }
          }));
        }
      }
    });
  }
}

function tryApplyWasmStepsPatch(innerEl, steps) {
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  const ex = getLinkedWasmExports();
  if (
    !applier ||
    typeof applier.applyPatchBuffer !== "function" ||
    !ex ||
    typeof ex.csg_wasm_status_expand_emit_steps !== "function" ||
    typeof ex.csg_wasm_slot_patch_ptr !== "function" ||
    typeof ex.csg_wasm_scratch_ptr !== "function" ||
    typeof ex.csg_wasm_scratch_cap !== "function"
  ) {
    return false;
  }
  try {
    const encoder = new globalThis.TextEncoder();
    const payload = encoder.encode(JSON.stringify(steps));
    const cap = ex.csg_wasm_scratch_cap();
    if (payload.byteLength > cap) return false;
    const sPtr = ex.csg_wasm_scratch_ptr();
    new Uint8Array(ex.memory.buffer, sPtr, payload.byteLength).set(payload);
    const patchLen = ex.csg_wasm_status_expand_emit_steps(payload.byteLength);
    if (patchLen <= 0) return false;
    const pPtr = ex.csg_wasm_slot_patch_ptr();
    const patch = new Uint8Array(ex.memory.buffer, pPtr, patchLen).slice();
    applier.applyPatchBuffer(innerEl, patch);
    bindStepRowHandlers(innerEl);
    return true;
  } catch (_) {
    return false;
  }
}

function tryApplyWasmRunningCardPatch(cardEl, subagents, tasks) {
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  const ex = getLinkedWasmExports();
  if (
    !applier ||
    typeof applier.applyPatchBuffer !== "function" ||
    !ex ||
    typeof ex.csg_wasm_status_expand_emit_running_card !== "function" ||
    typeof ex.csg_wasm_slot_patch_ptr !== "function" ||
    typeof ex.csg_wasm_scratch_ptr !== "function" ||
    typeof ex.csg_wasm_scratch_cap !== "function"
  ) {
    return false;
  }
  try {
    const encoder = new globalThis.TextEncoder();
    const payload = encoder.encode(JSON.stringify({ subagents, tasks }));
    const cap = ex.csg_wasm_scratch_cap();
    if (payload.byteLength > cap) return false;
    const sPtr = ex.csg_wasm_scratch_ptr();
    new Uint8Array(ex.memory.buffer, sPtr, payload.byteLength).set(payload);
    const patchLen = ex.csg_wasm_status_expand_emit_running_card(payload.byteLength);
    if (patchLen <= 0) return false;
    const pPtr = ex.csg_wasm_slot_patch_ptr();
    const patch = new Uint8Array(ex.memory.buffer, pPtr, patchLen).slice();
    applier.applyPatchBuffer(cardEl, patch);
    bindRunningCardHandlers(cardEl);
    return true;
  } catch (_) {
    return false;
  }
}

function buildFileExtIconEl(fileBase) {
  const m = String(fileBase || "").match(/\.([a-z0-9]+)$/i);
  const ext = m ? m[1].toLowerCase() : "";
  const map = {
    js: ["JS", "#e8b931"],
    mjs: ["JS", "#e8b931"],
    cjs: ["JS", "#e8b931"],
    ts: ["TS", "#3178c6"],
    tsx: ["TS", "#3178c6"],
    c: ["C", "#659ad2"],
    h: ["C", "#659ad2"],
    css: ["#", "#38bdf8"],
    json: ["{}", "#eab308"],
    md: ["M", "#60a5fa"],
    html: ["<>", "#f97316"],
    sh: ["$", "#22c55e"],
    py: ["PY", "#3b82f6"],
    rs: ["RS", "#fb923c"]
  };
  const hit = map[ext];
  const wrap = document.createElement("span");
  if (hit) {
    wrap.className = "inline-flex shrink-0 self-center items-center justify-center font-mono text-[10px] font-bold tracking-tight leading-none";
    wrap.style.color = hit[1];
    wrap.style.minWidth = "14px";
    wrap.textContent = hit[0];
    return wrap;
  }
  wrap.className = "flex shrink-0 self-center items-center";
  wrap.innerHTML = ICON_DESCRIPTION_FILE_SVG;
  return wrap;
}

function appendSafeStepRowContent(targetEl, pres, label) {
  /* Verbatim Qpd / eL / DLb / M0 (main.js L17315-17318, L7065-7070) */
  const rawPath = pres && pres.filePath ? String(pres.filePath).trim() : "";
  const fileBase = pres && pres.fileBase ? String(pres.fileBase) : "";
  const safeHref = rawPath
    ? (/^file:\/\//i.test(rawPath)
        ? rawPath
        : (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPath) ? "" : `file://${rawPath}`))
    : "";
  if (safeHref && fileBase && label.includes(fileBase)) {
    const idx = label.indexOf(fileBase);
    const prefixRaw = label.slice(0, idx).trim();
    const suffix = label.slice(idx + fileBase.length).trim();
    const parts = prefixRaw.split(/\s+/);
    const verb = parts[0] || "Analyzed";
    const row = document.createElement("span");
    row.className = "flex flex-row items-center gap-1 min-w-0";
    const verbSpan = document.createElement("span");
    verbSpan.className = "shrink-0 text-muted-foreground";
    verbSpan.textContent = verb;
    row.appendChild(verbSpan);
    const pill = document.createElement("button");
    pill.type = "button";
    pill.setAttribute("data-uri", safeHref);
    pill.setAttribute("data-file-uri", safeHref);
    pill.setAttribute("data-quotable-inline", "true");
    pill.setAttribute("title", rawPath);
    pill.className = "select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-1.5 rounded-md p-0.5 text-foreground cursor-pointer hover:bg-secondary data-[popup-open]:bg-secondary transition-[background-color,opacity] bg-transparent border-0 min-w-0";
    pill.appendChild(buildFileExtIconEl(fileBase));
    const bdi = document.createElement("bdi");
    bdi.className = "truncate";
    bdi.textContent = suffix ? `${fileBase} ${suffix}` : fileBase;
    pill.appendChild(bdi);
    pill.addEventListener("click", (ev) => {
      if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:open-file", { detail: { uri: safeHref, path: rawPath } }));
      }
    });
    row.appendChild(pill);
    targetEl.appendChild(row);
    return;
  }
  const labelDiv = document.createElement("div");
  labelDiv.className = "flex flex-row items-center gap-1 overflow-hidden whitespace-nowrap text-muted-foreground min-w-0";
  labelDiv.textContent = label;
  targetEl.appendChild(labelDiv);
}

const RAW_TOOL_NAME_SET = new Set([
  "enter_plan_mode",
  "exit_plan_mode",
  "update_plan",
  "update_steps",
  "update_focus",
  "run_command",
  "read_file",
  "view_file",
  "edit_file",
  "write_file",
  "replace_file_content",
  "multi_replace_file_content",
  "read_board",
  "post_message",
  "swarm",
  "swarm_wait",
  "schedule",
  "manage_task",
  "search_web",
  "grep_search",
  "find_by_name",
  "list_dir",
  "call_mcp_tool",
  "bash",
  "command",
  "read",
  "edit",
  "write"
]);

function isRawToolIdentifier(text) {
  const s = String(text || "").trim();
  if (!s || /\s/.test(s)) return false;
  const lower = s.toLowerCase();
  return RAW_TOOL_NAME_SET.has(lower) || /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/.test(lower);
}

function presentLiveStep(step) {
  if (!step || isGenericNoiseStep(step)) return null;
  if (typeof step === "string") {
    const raw = step.trim();
    if (!raw || /^(?:thinking|thought|tool execution)$/i.test(raw)) return null;
    if (/^Message from\s+/i.test(raw)) {
      return { icon: "board", label: resolveSenderUuidLabel(raw), filePath: "", fileBase: "" };
    }
    const pres = formatStepRowPresentation({ name: raw });
    return {
      icon: resolveAllowedStepIconKey(pres.icon),
      label: resolveSenderUuidLabel(pres.label || raw),
      filePath: pres.filePath || "",
      fileBase: pres.fileBase || ""
    };
  }
  if (step.toolSummary || step.tool_summary || (step.args && (step.args.toolSummary || step.args.tool_summary))) {
    const pres = formatStepRowPresentation(step);
    if (pres && pres.label) {
      return {
        icon: resolveAllowedStepIconKey(pres.icon),
        label: resolveSenderUuidLabel(pres.label),
        filePath: pres.filePath || "",
        fileBase: pres.fileBase || ""
      };
    }
  }
  if (step.title && String(step.title).trim() && !step.name && !step.tool) {
    const t = String(step.title).trim();
    if (/^(?:thinking|thought|tool execution)$/i.test(t)) return null;
    if (/^Message from\s+/i.test(t)) {
      return { icon: "board", label: resolveSenderUuidLabel(t), filePath: "", fileBase: "" };
    }
    if (isRawToolIdentifier(t)) {
      const pres = formatStepRowPresentation({ ...step, name: t });
      return {
        icon: resolveAllowedStepIconKey(pres.icon),
        label: resolveSenderUuidLabel(pres.label || t),
        filePath: pres.filePath || "",
        fileBase: pres.fileBase || ""
      };
    }
    return { icon: "", label: resolveSenderUuidLabel(t), filePath: "", fileBase: "" };
  }
  if (step.label && String(step.label).trim() && !step.name && !step.tool) {
    const l = String(step.label).trim();
    if (/^(?:thinking|thought|tool execution)$/i.test(l)) return null;
    if (/^Message from\s+/i.test(l)) {
      return { icon: "board", label: resolveSenderUuidLabel(l), filePath: "", fileBase: "" };
    }
    if (isRawToolIdentifier(l)) {
      const pres = formatStepRowPresentation({ ...step, name: l });
      return {
        icon: resolveAllowedStepIconKey(pres.icon),
        label: resolveSenderUuidLabel(pres.label || l),
        filePath: pres.filePath || "",
        fileBase: pres.fileBase || ""
      };
    }
    return {
      icon: resolveAllowedStepIconKey(step.icon),
      label: resolveSenderUuidLabel(l),
      filePath: step.filePath || "",
      fileBase: step.fileBase || ""
    };
  }
  const pres = formatStepRowPresentation(step);
  return {
    icon: resolveAllowedStepIconKey(pres.icon),
    label: resolveSenderUuidLabel(pres.label || ""),
    filePath: pres.filePath || "",
    fileBase: pres.fileBase || ""
  };
}

export function getLiveStepsFromSnapshot(snapshot) {
  const steps = [];
  if (!snapshot || typeof snapshot !== "object") return steps;

  const seen = new Set();
  const pushStep = (item) => {
    if (!item || isThinkingStep(item) || isGenericNoiseStep(item)) return;
    const pres = presentLiveStep(item);
    if (!pres || !pres.label) return;
    const detail = typeof item === "object"
      ? String(item.detail || item.result || item.output || item.body || "").trim().slice(0, 320)
      : "";
    const key = `${pres.label}|${detail.slice(0, 64)}`;
    if (seen.has(key)) return;
    seen.add(key);
    steps.push({
      icon: pres.icon || "",
      label: pres.label,
      filePath: pres.filePath || "",
      fileBase: pres.fileBase || "",
      detail,
      status: typeof item === "object" ? String(item.status || "") : "",
      expandable: Boolean(detail)
    });
  };

  if (Array.isArray(snapshot.live_steps)) {
    for (const s of snapshot.live_steps) pushStep(s);
  }
  if (Array.isArray(snapshot.in_flight_steps)) {
    for (const s of snapshot.in_flight_steps) pushStep(s);
  }

  /* Scan only turns since the last user message or completed visible assistant prose turn */
  const turns = Array.isArray(snapshot.turns) ? snapshot.turns : [];
  let startIdx = Math.max(0, turns.length - 24);
  for (let i = turns.length - 1; i >= startIdx; i--) {
    const cur = turns[i];
    if (!cur || typeof cur !== "object") continue;
    const curRole = String(cur.role || "").toLowerCase();
    const curKind = String(cur.kind || "").toLowerCase();
    const hasProse = String(cur.text || cur.content || "").trim().length > 0;
    if (
      curRole === "user" ||
      ((curRole === "assistant" || curRole === "agent_message" || curRole === "status" || curRole === "system") &&
        curKind !== "tool" && curKind !== "thinking" && curKind !== "thought" && hasProse)
    ) {
      startIdx = i + 1;
      break;
    }
  }
  for (let i = startIdx; i < turns.length; i++) {
    const t = turns[i];
    if (!t || typeof t !== "object") continue;
    const kind = String(t.kind || "").toLowerCase();
    if (kind === "thinking" || kind === "thought") continue;
    if (Array.isArray(t.tool_calls)) {
      for (const tc of t.tool_calls) pushStep(tc);
    }
    if (Array.isArray(t.steps)) {
      for (const st of t.steps) pushStep(st);
    }
    if (t.title && String(t.title).trim() && !/^(?:thinking|thought|tool execution)$/i.test(String(t.title).trim())) {
      pushStep({
        title: String(t.title).trim(),
        path: t.path || "",
        command: t.command || "",
        summary: t.summary || "",
        args: t.args || t.arguments || null,
        detail: String(t.body || t.content || "").trim().slice(0, 320),
        status: t.status || ""
      });
    }
  }

  /* Keep Swarm Worker subagent rows out of the expanded Working tool drawer */

  /* Never repeat the live status header's own focus text inside its expanded drawer */
  const headerFocus = String(snapshot.status_summary || snapshot.focus || snapshot.status_message || "").trim().toLowerCase();
  const filtered = headerFocus
    ? steps.filter((s) => String(s?.label || "").trim().toLowerCase() !== headerFocus)
    : steps;

  return filtered;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function ensureLiveStatusMotionStyle() {
  if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") return;
  if (document.getElementById("csg-live-status-motion-style")) return;
  const st = document.createElement("style");
  st.id = "csg-live-status-motion-style";
  st.textContent =
    "[data-hover-card-popup] { transition: opacity 150ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), transform 150ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)); } " +
    "[data-hover-card-popup][data-starting-style], [data-hover-card-popup][data-ending-style] { opacity: 0; transform: translateY(4px) scale(0.98); } " +
    "@media (prefers-reduced-motion: reduce) { " +
    "[data-hover-card-popup], [data-csg-live-status-panel=\"1\"] { transition: none !important; animation: none !important; } " +
    "[data-agent-state-dot], [data-agent-state-caret] { animation: none !important; } " +
    "}";
  document.head.appendChild(st);
}

export function setCollapsibleOpen(panel, open) {
  if (!panel) return;
  ensureLiveStatusMotionStyle();
  if (panel._csgCloseTimer) {
    clearTimeout(panel._csgCloseTimer);
    panel._csgCloseTimer = null;
  }
  if (panel._csgCloseHandler && typeof panel.removeEventListener === "function") {
    panel.removeEventListener("transitionend", panel._csgCloseHandler);
    panel._csgCloseHandler = null;
  }
  const reduced = prefersReducedMotion();
  if (open) {
    panel.hidden = false;
    if (panel.classList) panel.classList.remove("hidden");
    if (reduced) {
      panel.setAttribute("data-open", "true");
      if (panel.style) {
        panel.style.transition = "none";
        panel.style.opacity = "1";
        panel.style.transform = "translateY(0)";
      }
      return;
    }
    panel.setAttribute("data-open", "false");
    if (panel.style) {
      panel.style.opacity = "0";
      panel.style.transform = "translateY(-6px)";
      panel.style.transition = "opacity 150ms ease-out, transform 150ms ease-out";
    }
    const reveal = () => {
      if (panel.hidden) return;
      panel.setAttribute("data-open", "true");
      if (panel.style) {
        panel.style.opacity = "1";
        panel.style.transform = "translateY(0)";
      }
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (!panel.hidden) requestAnimationFrame(reveal);
      });
    } else {
      reveal();
    }
    return;
  }
  panel.setAttribute("data-open", "false");
  const finishClose = () => {
    if (panel._csgCloseTimer) {
      clearTimeout(panel._csgCloseTimer);
      panel._csgCloseTimer = null;
    }
    if (panel._csgCloseHandler && typeof panel.removeEventListener === "function") {
      panel.removeEventListener("transitionend", panel._csgCloseHandler);
      panel._csgCloseHandler = null;
    }
    if (panel.getAttribute("data-open") !== "true") {
      panel.hidden = true;
      if (panel.classList) panel.classList.add("hidden");
    }
  };
  if (reduced) {
    if (panel.style) {
      panel.style.transition = "none";
      panel.style.opacity = "0";
      panel.style.transform = "translateY(-6px)";
    }
    finishClose();
    return;
  }
  if (panel.style) {
    panel.style.opacity = "0";
    panel.style.transform = "translateY(-6px)";
    panel.style.transition = "opacity 150ms ease-out, transform 150ms ease-out";
  }
  if (typeof panel.addEventListener === "function") {
    panel._csgCloseHandler = (ev) => {
      if (!ev || (ev.target === panel && (!ev.propertyName || ev.propertyName === "opacity"))) {
        finishClose();
      }
    };
    panel.addEventListener("transitionend", panel._csgCloseHandler);
  }
  panel._csgCloseTimer = setTimeout(finishClose, 180);
}

function formatLiveElapsedSec(startedAtMs) {
  const sec = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function stopLiveElapsedTimer() {
  if (liveElapsedTimer) {
    clearInterval(liveElapsedTimer);
    liveElapsedTimer = null;
  }
  liveElapsedStartMs = 0;
  liveElapsedKey = "";
}

function parseStepStartMs(step, snap) {
  const raw = step?.started_at_ms ?? step?.startedAtMs ?? step?.start_ms ??
    snap?.step_started_at_ms ?? snap?.stepStartedAtMs ?? snap?.started_at_ms;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  const dt = step?.created_at || step?.timestamp || "";
  if (dt) {
    const p = Date.parse(String(dt));
    if (Number.isFinite(p) && p > 0) return p;
  }
  return 0;
}

function extractActiveStepInfo(snap) {
  if (!snap || typeof snap !== "object") return { label: "", startedAtMs: 0 };
  const candidates = [];
  if (snap.active_step && typeof snap.active_step === "object") candidates.push(snap.active_step);
  if (snap.current_step && typeof snap.current_step === "object") candidates.push(snap.current_step);
  if (Array.isArray(snap.live_steps)) {
    for (let i = snap.live_steps.length - 1; i >= 0; i--) candidates.push(snap.live_steps[i]);
  }
  if (Array.isArray(snap.in_flight_steps)) {
    for (let i = snap.in_flight_steps.length - 1; i >= 0; i--) candidates.push(snap.in_flight_steps[i]);
  }
  const turns = Array.isArray(snap.turns) ? snap.turns : [];
  for (let i = turns.length - 1; i >= Math.max(0, turns.length - 12); i--) {
    const t = turns[i];
    if (!t || typeof t !== "object") continue;
    if (t.role === "user") break;
    if (Array.isArray(t.tool_calls)) {
      for (let j = t.tool_calls.length - 1; j >= 0; j--) candidates.push(t.tool_calls[j]);
    }
    if (Array.isArray(t.steps)) {
      for (let j = t.steps.length - 1; j >= 0; j--) candidates.push(t.steps[j]);
    }
    candidates.push(t);
  }

  let best = null;
  for (const c of candidates) {
    if (!c || typeof c !== "object" || isThinkingStep(c) || isGenericNoiseStep(c)) continue;
    const args = (c.args && typeof c.args === "object")
      ? c.args
      : ((c.arguments && typeof c.arguments === "object") ? c.arguments : {});
    const toolSummary = String(
      c.toolSummary || c.tool_summary || args.toolSummary || args.tool_summary || c.summary || ""
    ).trim();
    const cmd = String(c.command || args.CommandLine || args.command || args.cmd || "").trim();
    const isRunningStep = /^(?:running|in_progress|active)$/i.test(String(c.status || c.state || "").trim());
    if (toolSummary || cmd) {
      best = { item: c, toolSummary, cmd, isRunningStep };
      if (isRunningStep) break;
    }
  }
  if (!best) return { label: "", startedAtMs: 0 };

  const rawText = best.toolSummary || best.cmd;
  const trimmed = rawText.length > 96 ? `${rawText.slice(0, 93)}...` : rawText;
  const nameLower = String(best.item.name || best.item.tool || best.item.kind || "").toLowerCase();
  const isCmd = !nameLower || nameLower === "run_command" || nameLower === "bash" || nameLower === "command" || nameLower.includes("terminal") || Boolean(best.cmd);
  const alreadyGerund = /^(?:running|reading|editing|searching|exploring|checking|building|testing|deploying|inspecting|listing|updating|analyzing|waiting|compacting|working|calling|browsing|posting)\b/i.test(trimmed);
  const label = alreadyGerund ? trimmed : (isCmd ? `Running ${trimmed}` : trimmed);
  return {
    label,
    startedAtMs: parseStepStartMs(best.item, snap)
  };
}

function syncLiveStatusElapsed(rowEl, labelText, startedAtMs) {
  if (!rowEl) return;
  const lbl = String(labelText || "").trim();
  const isGeneric = !lbl || /^(?:working|compacting|\d+\s+subagents?\s+running)$/i.test(lbl);
  let elapsedEl = typeof rowEl.querySelector === "function"
    ? rowEl.querySelector('[data-csg-status-elapsed="1"]')
    : null;
  if (!elapsedEl && typeof document !== "undefined") {
    elapsedEl = document.createElement("span");
    elapsedEl.setAttribute("data-csg-status-elapsed", "1");
    elapsedEl.className = "tabular-nums text-muted-foreground/75 ml-1.5 shrink-0";
    const chev = rowEl.querySelector('[data-csg-live-chevron="1"]');
    if (chev && chev.parentElement === rowEl) {
      rowEl.insertBefore(elapsedEl, chev);
    } else {
      rowEl.appendChild(elapsedEl);
    }
  }
  if (!elapsedEl) return;

  if (isGeneric && !(Number.isFinite(startedAtMs) && startedAtMs > 0)) {
    return;
  }
  const key = `${lbl}|${startedAtMs || 0}`;
  if (key !== liveElapsedKey || !liveElapsedStartMs) {
    liveElapsedKey = key;
    liveElapsedStartMs = (Number.isFinite(startedAtMs) && startedAtMs > 0) ? startedAtMs : Date.now();
  }
  elapsedEl.hidden = false;
  elapsedEl.textContent = formatLiveElapsedSec(liveElapsedStartMs);
  if (!liveElapsedTimer && typeof setInterval === "function") {
    liveElapsedTimer = setInterval(() => {
      const liveRow = typeof document !== "undefined" ? document.querySelector(LIVE_STATUS_SEL) : null;
      if (!liveRow || !liveRow.isConnected) {
        stopLiveElapsedTimer();
        return;
      }
      const el = liveRow.querySelector('[data-csg-status-elapsed="1"]');
      if (el && !el.hidden && liveElapsedStartMs > 0) {
        const txt = formatLiveElapsedSec(liveElapsedStartMs);
        if (el.textContent !== txt) el.textContent = txt;
      }
    }, 1000);
  }
}

function isLiveRowExpandable(rowEl, cid = getActiveConversationId()) {
  if (!rowEl) return false;
  const lbl = String(rowEl.querySelector?.(".shimmer-text-content")?.textContent || "").trim();
  const steps = LAST_STEPS_BY_CONV.get(cid) || [];
  if (steps.length > 0) return true;
  if (!lbl || /^working$/i.test(lbl)) return false;
  return false;
}

function syncChevron(rowEl, open, expandable = true) {
  if (!rowEl) return;
  if (!expandable) {
    const chevWrap = typeof rowEl.querySelector === "function" ? rowEl.querySelector('[data-csg-live-chevron="1"]') : null;
    if (chevWrap) chevWrap.remove();
    const straySvg = typeof rowEl.querySelector === "function" ? rowEl.querySelector("svg") : null;
    if (straySvg) straySvg.remove();
    rowEl.removeAttribute("aria-expanded");
    if (rowEl.getAttribute("role") === "button" && rowEl.getAttribute("data-csg-subagents-btn") !== "1") {
      rowEl.removeAttribute("role");
      rowEl.removeAttribute("tabindex");
    }
    if (rowEl.style) rowEl.style.cursor = rowEl.getAttribute("data-csg-subagents-btn") === "1" ? "pointer" : "default";
    return;
  }
  rowEl.setAttribute("aria-expanded", open ? "true" : "false");
  if (!rowEl.getAttribute("role")) rowEl.setAttribute("role", "button");
  if (!rowEl.getAttribute("tabindex")) rowEl.setAttribute("tabindex", "0");
  if (rowEl.style) rowEl.style.cursor = "pointer";
  let svg = typeof rowEl.querySelector === "function" ? rowEl.querySelector("svg") : null;
  if (!svg && typeof document !== "undefined" && typeof rowEl.appendChild === "function") {
    const chevWrap = document.createElement("span");
    chevWrap.setAttribute("data-csg-live-chevron", "1");
    chevWrap.className = "inline-flex shrink-0 items-center ml-0.5";
    chevWrap.innerHTML = ICON_CHEVRON_RIGHT_SVG;
    rowEl.appendChild(chevWrap);
    svg = chevWrap.firstElementChild;
  }
  if (svg && svg.classList) {
    svg.classList.add("h-3.5", "w-3.5", "shrink-0", "transition-all", "duration-200");
    svg.classList.toggle("rotate-90", open);
    svg.classList.toggle("text-secondary-foreground", open);
    svg.classList.toggle("text-muted-foreground", !open);
  }
}

export function renderLiveStepsInto(panelEl, steps, fallbackLabel = "") {
  if (!panelEl) return;
  let inner = panelEl.firstElementChild;
  if (!inner) {
    inner = document.createElement("div");
    panelEl.appendChild(inner);
  }
  const list = Array.isArray(steps) ? steps : [];
  const useCustom = shouldUseCustomStatusExpand();
  if (useCustom && tryApplyWasmStepsPatch(inner, list)) {
    panelEl.setAttribute("data-csg-render-mode", "custom");
    return;
  }
  panelEl.setAttribute("data-csg-render-mode", useCustom ? "custom-fallback" : "js");
  const rowsHost = document.createElement("div");
  rowsHost.className = "flex flex-col gap-0.5";

  if (list.length === 0) {
    /* Never duplicate the header label ("Working") inside an empty drawer */
  } else {
    for (const s of list) {
      const pres = typeof s === "object" && s && s.label
        ? s
        : (presentLiveStep(s) || { icon: "", label: String(s || ""), filePath: "", fileBase: "" });
      const label = resolveSenderUuidLabel(pres.label || "");
      const detail = typeof s === "object" && s ? String(s.detail || "").trim() : "";
      const outer = document.createElement("div");
      outer.className = "flex flex-row";
      const grow = document.createElement("div");
      grow.className = "min-w-0 grow";

      if (detail) {
        const trigger = document.createElement("div");
        trigger.setAttribute("role", "button");
        trigger.setAttribute("tabindex", "0");
        trigger.setAttribute("aria-expanded", "false");
        trigger.className = "group flex w-full min-w-0 items-center min-h-8 py-1 px-2 select-none transition-[background-color] cursor-pointer rounded-lg hover:bg-muted";
        const contentRow = document.createElement("div");
        contentRow.className = "flex min-w-0 items-center gap-x-1";
        appendSafeStepRowContent(contentRow, pres, label);
        const chevWrap = document.createElement("span");
        chevWrap.className = "inline-flex shrink-0 items-center";
        chevWrap.innerHTML = ICON_CHEVRON_RIGHT_SVG;
        contentRow.appendChild(chevWrap);
        trigger.appendChild(contentRow);

        const rel = document.createElement("div");
        rel.className = "relative hidden";
        rel.setAttribute("data-open", "false");
        rel.hidden = true;
        const scroller = document.createElement("div");
        scroller.className = "overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded pl-3";
        scroller.style.maxHeight = "300px";
        const pre = document.createElement("pre");
        pre.className = "font-mono text-xs text-muted-foreground whitespace-pre-wrap m-0 py-1";
        pre.textContent = detail;
        scroller.appendChild(pre);
        rel.appendChild(scroller);

        const toggleRow = (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          const next = trigger.getAttribute("aria-expanded") !== "true";
          trigger.setAttribute("aria-expanded", next ? "true" : "false");
          const chevSvg = chevWrap.firstElementChild;
          if (chevSvg && chevSvg.classList) {
            chevSvg.classList.toggle("rotate-90", next);
            chevSvg.classList.toggle("text-secondary-foreground", next);
          }
          setCollapsibleOpen(rel, next);
        };
        trigger.addEventListener("click", toggleRow);
        trigger.addEventListener("keydown", (ev) => {
          if (ev && (ev.key === "Enter" || ev.key === " ")) {
            ev.preventDefault();
            toggleRow(ev);
          }
        });
        grow.appendChild(trigger);
        grow.appendChild(rel);
      } else {
        const line = document.createElement("div");
        line.className = "group flex w-full min-w-0 items-center min-h-8 py-1 px-2 select-none rounded-lg";
        const contentRow = document.createElement("div");
        contentRow.className = "flex min-w-0 items-center gap-x-1";
        appendSafeStepRowContent(contentRow, pres, label);
        line.appendChild(contentRow);
        grow.appendChild(line);
      }
      outer.appendChild(grow);
      rowsHost.appendChild(outer);
    }
  }

  while (inner.firstChild) inner.removeChild(inner.firstChild);
  inner.appendChild(rowsHost);
}

function findOrCreatePanelForRow(rowEl) {
  if (!rowEl || !rowEl.parentElement) return null;
  const parent = rowEl.parentElement;
  let panel = typeof parent.querySelector === "function"
    ? parent.querySelector(`[${LIVE_PANEL_ATTR}="1"]`)
    : null;
  if (!panel) {
    panel = document.createElement("div");
    panel.setAttribute(LIVE_PANEL_ATTR, "1");
    panel.className = "overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded bleed-contain pl-3 pt-0.5 hidden";
    panel.style.maxHeight = "500px";
    panel.style.opacity = "0";
    panel.style.transform = "translateY(-6px)";
    panel.style.transition = "opacity 150ms ease-out, transform 150ms ease-out";
    panel.setAttribute("data-open", "false");
    panel.hidden = true;
    panel.appendChild(document.createElement("div"));
  }
  if (rowEl.nextElementSibling !== panel) {
    if (typeof rowEl.after === "function") {
      rowEl.after(panel);
    } else if (typeof parent.insertBefore === "function") {
      parent.insertBefore(panel, rowEl.nextSibling || null);
    }
  }
  return panel;
}

async function refreshLiveStepsAsync(rowEl, panel, cid) {
  const getter = CUSTOM_GETTERS.get(rowEl);
  if (typeof getter === "function") {
    try {
      const res = await getter();
      const steps = Array.isArray(res) ? res : getLiveStepsFromSnapshot(res);
      LAST_STEPS_BY_CONV.set(cid, steps);
      renderLiveStepsInto(panel, steps);
      return;
    } catch (_) {}
  }

  const cached = LAST_STEPS_BY_CONV.get(cid) ||
    (lastSnapshotCache ? getLiveStepsFromSnapshot(lastSnapshotCache) : []);
  if (cached.length > 0) {
    renderLiveStepsInto(panel, cached);
  } else {
    const labelText = rowEl.querySelector?.(".shimmer-text-content")?.textContent?.trim() || "";
    renderLiveStepsInto(panel, labelText ? [{ label: labelText, detail: "" }] : []);
  }

  if (typeof fetch !== "function" || !cid || cid === "default") return;
  const myEpoch = ++fetchEpoch;
  if (activeFetchAbort && typeof activeFetchAbort.abort === "function") {
    try { activeFetchAbort.abort(); } catch (_) {}
  }
  activeFetchAbort = typeof AbortController === "function" ? new AbortController() : null;
  const apiBase = resolveEnvApiBase();
  try {
    const resp = await fetch(`${apiBase}/api/thread/snapshot?id=${encodeURIComponent(cid)}&limit=24`, {
      credentials: "include",
      signal: activeFetchAbort ? activeFetchAbort.signal : undefined
    });
    if (!resp || !resp.ok || myEpoch !== fetchEpoch) return;
    const data = await resp.json();
    if (myEpoch !== fetchEpoch || !panel.isConnected) return;
    lastSnapshotCache = data;
    const steps = getLiveStepsFromSnapshot(data);
    LAST_STEPS_BY_CONV.set(cid, steps);
    renderLiveStepsInto(panel, steps);
  } catch (_) {}
}

export function isExpanded(cid = getActiveConversationId()) {
  return Boolean(EXPANDED_BY_CONV.get(cid));
}

export function setExpanded(open, rowEl = null, cid = getActiveConversationId()) {
  const targetRow = rowEl || (typeof document !== "undefined" ? document.querySelector(LIVE_STATUS_SEL) : null);
  const expandable = isLiveRowExpandable(targetRow, cid);
  const next = expandable ? Boolean(open) : false;
  EXPANDED_BY_CONV.set(cid, next);
  if (!targetRow) return next;
  syncChevron(targetRow, next, expandable);
  const panel = findOrCreatePanelForRow(targetRow);
  if (panel) {
    setCollapsibleOpen(panel, next);
    if (next) {
      refreshLiveStepsAsync(targetRow, panel, cid);
    }
  }
  return next;
}

export function attach(rowEl, getStepsFn = null) {
  if (!rowEl) return null;
  if (typeof getStepsFn === "function") {
    CUSTOM_GETTERS.set(rowEl, getStepsFn);
  }
  const cid = getActiveConversationId();
  const expandable = isLiveRowExpandable(rowEl, cid);
  const open = expandable ? isExpanded(cid) : false;
  syncChevron(rowEl, open, expandable);
  const panel = findOrCreatePanelForRow(rowEl);
  if (panel) {
    panel.hidden = !open;
    panel.setAttribute("data-open", open ? "true" : "false");
    if (open) {
      refreshLiveStepsAsync(rowEl, panel, cid);
    }
  }
  return {
    toggle() {
      return setExpanded(!isExpanded(cid), rowEl, cid);
    },
    setOpen(flag) {
      return setExpanded(flag, rowEl, cid);
    },
    getPanel() {
      return panel;
    }
  };
}

/*
 * Verbatim running-items-card popover (main.js kI/Wyd/LGe/P3/Q3/Rld/Sld/Ryd)
 * Opens directly above/beside [data-csg-idle-status="1"] / idle-status-text.
 */
const ICON_SUBAGENT_SPINNER_HTML =
  `<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" style="width:16px;height:16px;grid-template-columns:repeat(2,4px);gap:2px" ${TID_ATTR}="status-loading-spinner">` +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:agentStateDot 1.4s ease-in-out 0s infinite"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:agentStateDot 1.4s ease-in-out 0.2s infinite"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:agentStateDot 1.4s ease-in-out 0.4s infinite"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:agentStateDot 1.4s ease-in-out 0.6s infinite"></span>' +
  "</span>";

const ICON_TASK_RUNNING_SVG =
  `<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-70" ${TID_ATTR}="status-task-running">` +
  '<path d="M3.7 5.2L6.7 8L3.7 10.8"/><path data-agent-state-caret="" d="M8.3 10.8H12.3" style="animation:agentStateCaret 2.8s ease-in-out infinite"/></svg>';

function formatRemainingSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s < 60) return `${s}s left`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m left`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 24) return rm > 0 ? `${h}h ${rm}m left` : `${h}h left`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return `${d}d ${rh}h ${rm}m left`;
}

export function closeRunningItemsPopover() {
  if (runningPopoverTimer) {
    clearInterval(runningPopoverTimer);
    runningPopoverTimer = null;
  }
  if (runningPopoverAbort && typeof runningPopoverAbort.abort === "function") {
    try { runningPopoverAbort.abort(); } catch (_) {}
    runningPopoverAbort = null;
  }
  if (activeRunningPopover) {
    const closingEl = activeRunningPopover;
    activeRunningPopover = null;
    if (closingEl._csgCloseTimer) {
      clearTimeout(closingEl._csgCloseTimer);
      closingEl._csgCloseTimer = null;
    }
    if (prefersReducedMotion()) {
      closingEl.remove();
    } else {
      closingEl.setAttribute("data-ending-style", "");
      if (closingEl.style) closingEl.style.pointerEvents = "none";
      closingEl._csgCloseTimer = setTimeout(() => {
        closingEl._csgCloseTimer = null;
        closingEl.remove();
      }, 150);
    }
  }
  if (activeRunningTrigger) {
    activeRunningTrigger.setAttribute("aria-expanded", "false");
    activeRunningTrigger = null;
  }
}

function positionRunningPopover(popover, triggerEl) {
  if (!popover || !triggerEl || typeof triggerEl.getBoundingClientRect !== "function") return;
  const tr = triggerEl.getBoundingClientRect();
  const vw = typeof window !== "undefined" ? (window.innerWidth || 1280) : 1280;
  const vh = typeof window !== "undefined" ? (window.innerHeight || 800) : 800;
  const popW = Math.min(320, Math.floor(vw * 0.9));
  const pr = typeof popover.getBoundingClientRect === "function" ? popover.getBoundingClientRect() : { height: 180 };
  const popH = Math.min(240, pr.height || 180);
  const left = Math.max(8, Math.min(tr.left, vw - popW - 8));
  let top = tr.top - popH - 6;
  if (top < 8) {
    top = Math.min(vh - popH - 8, tr.bottom + 6);
  }
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(Math.max(8, top))}px`;
  popover.style.width = `${popW}px`;
}

export function renderRunningItemsCardContent(cardEl, overviewData) {
  if (!cardEl) return 0;
  const data = overviewData && typeof overviewData === "object" ? overviewData : {};
  const subagents = (Array.isArray(data.subagents) ? data.subagents : []).filter((sa) => {
    const st = String(sa?.state || sa?.status || "").toLowerCase();
    return st === "running" || st === "working" || st === "waiting" || st === "active";
  });
  const tasks = (Array.isArray(data.background_tasks) ? data.background_tasks : []).filter((t) => t && t.running !== false);

  const useCustom = shouldUseCustomStatusExpand();
  if (useCustom && tryApplyWasmRunningCardPatch(cardEl, subagents, tasks)) {
    cardEl.setAttribute("data-csg-render-mode", "custom");
    return subagents.length + tasks.length;
  }
  cardEl.setAttribute("data-csg-render-mode", useCustom ? "custom-fallback" : "js");

  cardEl.innerHTML = "";
  const divider = document.createElement("div");
  divider.className = "divide-y divide-border";

  const addSection = (sectionTestId, heading, rowsBuilder) => {
    const sec = document.createElement("div");
    sec.setAttribute(TID_ATTR, sectionTestId);
    sec.className = "p-1";
    const hdr = document.createElement("div");
    hdr.className = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5";
    hdr.innerHTML = `<span class="text-sm opacity-50 font-medium select-none">${escapeHtml(heading)}</span>`;
    sec.appendChild(hdr);
    rowsBuilder(sec);
    divider.appendChild(sec);
  };

  if (subagents.length > 0) {
    addSection("running-items-subagents", "Subagents", (sec) => {
      for (const sa of subagents) {
        const name = String(sa.role || sa.name || sa.agent || sa.id || "Subagent").trim();
        const row = document.createElement("div");
        row.setAttribute(TID_ATTR, "subagent-node");
        row.setAttribute("role", "button");
        row.setAttribute("tabindex", "0");
        row.className = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group agy-hover-row relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary cursor-pointer";
        row.innerHTML =
          `${ICON_SUBAGENT_SPINNER_HTML}` +
          `<span class="agy-hover-label min-w-0 truncate flex-1">${escapeHtml(name)}</span>` +
          `<div class="can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100 agy-hover-actions absolute top-0 bottom-0 right-0 flex items-center gap-0.5 pr-2 pl-4 rounded-r-lg z-10">` +
          `<button type="button" ${TID_ATTR}="subagent-stop" aria-label="Stop subagent" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground hover:text-foreground hover:bg-border/50 p-1 bg-transparent border-0">${ICON_STOP_CIRCLE_SVG}</button>` +
          `</div>`;
        const stopBtn = row.querySelector(`[${TID_ATTR}="subagent-stop"]`);
        if (stopBtn) {
          stopBtn.addEventListener("click", (ev) => {
            if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
            if (typeof window !== "undefined" && typeof CustomEvent === "function") {
              window.dispatchEvent(new CustomEvent("csg:stop-subagent", { detail: { subagentId: sa.id || name } }));
            }
          });
        }
        row.addEventListener("click", () => {
          closeRunningItemsPopover();
          if (typeof window !== "undefined") {
            if (typeof window.csgOpenAuxTab === "function") window.csgOpenAuxTab("Subagents");
            if (typeof CustomEvent === "function") {
              window.dispatchEvent(new CustomEvent("csg:open-aux-tab", {
                detail: { kind: "Subagents", title: "Subagents", subagentId: sa.id || name }
              }));
            }
          }
        });
        sec.appendChild(row);
      }
    });
  }

  if (tasks.length > 0) {
    addSection("running-items-tasks", "Background Tasks", (sec) => {
      for (const t of tasks) {
        const lbl = String(t.label || t.name || "Background task").trim();
        const hasSummary = Boolean(t.summary);
        const rem = Number(t.remaining_sec);
        const row = document.createElement("div");
        row.setAttribute(TID_ATTR, "background-task-row");
        row.setAttribute("role", "button");
        row.setAttribute("tabindex", "0");
        row.className = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group agy-hover-row relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary cursor-pointer";
        const remSpan = Number.isFinite(rem) && rem > 0
          ? `<span ${TID_ATTR}="task-deadline-remaining" data-csg-pop-rem="${Math.floor(rem)}" class="text-muted-foreground whitespace-nowrap tabular-nums text-xs shrink-0">${escapeHtml(formatRemainingSec(rem))}</span>`
          : "";
        row.innerHTML =
          `${ICON_TASK_RUNNING_SVG}` +
          `<span class="agy-hover-label min-w-0 truncate flex-1${hasSummary ? "" : " font-mono"}">${escapeHtml(lbl)}</span>` +
          `${remSpan}` +
          `<div class="can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100 agy-hover-actions absolute top-0 bottom-0 right-0 flex items-center gap-0.5 pr-2 pl-4 rounded-r-lg z-10">` +
          `<button type="button" aria-label="Stop task" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground hover:text-foreground hover:bg-border/50 p-1 bg-transparent border-0">${ICON_STOP_CIRCLE_SVG}</button>` +
          `</div>`;
        sec.appendChild(row);
      }
    });
  }

  if (subagents.length > 0 || tasks.length > 0) {
    cardEl.appendChild(divider);
  }
  return subagents.length + tasks.length;
}

export async function openRunningItemsPopover(triggerEl, cid = getActiveConversationId(), overrideData = null) {
  if (typeof document === "undefined" || !triggerEl) return null;
  ensureLiveStatusMotionStyle();
  if (activeRunningTrigger === triggerEl && activeRunningPopover) {
    closeRunningItemsPopover();
    return null;
  }
  closeRunningItemsPopover();

  const popover = document.createElement("div");
  popover.setAttribute("data-hover-card-popup", "");
  popover.setAttribute("data-starting-style", "");
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", "Running items");
  popover.className = "agy-overlay surface-glass bg-card text-foreground border flex flex-col gap-1.5 w-72 outline-none animate-slideIn p-2.5 rounded-xl no-focus-ring !p-0 !gap-0 !w-80 max-w-[90vw] max-h-[min(15rem,calc(var(--available-height,15rem)-8px))] overflow-y-auto fixed z-[99990]";

  const card = document.createElement("div");
  card.setAttribute(TID_ATTR, "running-items-card");
  popover.appendChild(card);

  (document.body || document.documentElement).appendChild(popover);
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      if (popover.isConnected) popover.removeAttribute("data-starting-style");
    });
  } else {
    popover.removeAttribute("data-starting-style");
  }
  activeRunningPopover = popover;
  activeRunningTrigger = triggerEl;
  triggerEl.setAttribute("aria-expanded", "true");
  positionRunningPopover(popover, triggerEl);

  const startCountdown = () => {
    if (runningPopoverTimer) clearInterval(runningPopoverTimer);
    if (typeof setInterval !== "function") return;
    runningPopoverTimer = setInterval(() => {
      if (!activeRunningPopover || !activeRunningPopover.isConnected) {
        closeRunningItemsPopover();
        return;
      }
      const remNodes = activeRunningPopover.querySelectorAll("[data-csg-pop-rem]");
      for (const node of remNodes) {
        const cur = Math.max(0, (Number(node.getAttribute("data-csg-pop-rem")) || 0) - 1);
        node.setAttribute("data-csg-pop-rem", String(cur));
        node.textContent = formatRemainingSec(cur);
      }
    }, 1000);
  };

  if (overrideData) {
    const count = renderRunningItemsCardContent(card, overrideData);
    if (count === 0) {
      closeRunningItemsPopover();
      return null;
    }
    positionRunningPopover(popover, triggerEl);
    startCountdown();
    return popover;
  }

  if (typeof fetch !== "function" || !cid || cid === "default") return popover;
  const myEpoch = ++runningPopoverEpoch;
  runningPopoverAbort = typeof AbortController === "function" ? new AbortController() : null;
  const apiBase = resolveEnvApiBase();
  try {
    const resp = await fetch(`${apiBase}/api/conversations/${encodeURIComponent(cid)}/overview`, {
      credentials: "include",
      signal: runningPopoverAbort ? runningPopoverAbort.signal : undefined
    });
    if (!resp || !resp.ok || myEpoch !== runningPopoverEpoch || !popover.isConnected) return popover;
    const data = await resp.json();
    if (myEpoch !== runningPopoverEpoch || !popover.isConnected) return popover;
    const count = renderRunningItemsCardContent(card, data);
    if (count === 0) {
      closeRunningItemsPopover();
      return null;
    }
    positionRunningPopover(popover, triggerEl);
    startCountdown();
  } catch (_) {}
  return popover;
}

let liveStatusObs = null;
let isReconcilingLiveStatus = false;

function reconcileLiveStatusDom() {
  if (typeof document === "undefined" || isReconcilingLiveStatus) return;
  isReconcilingLiveStatus = true;
  try {
    const row = document.querySelector(LIVE_STATUS_SEL);
    const orphanPanels = document.querySelectorAll(`[${LIVE_PANEL_ATTR}="1"]`);
    if (!row) {
      stopLiveElapsedTimer();
      for (const p of orphanPanels) p.remove();
      return;
    }
    const cid = getActiveConversationId();
    const expandable = isLiveRowExpandable(row, cid);
    const open = expandable ? isExpanded(cid) : false;
    syncChevron(row, open, expandable);
    const currentLbl = row.querySelector?.(".shimmer-text-content")?.textContent?.trim() || "";
    if (currentLbl && /^(?:running command|running tool)$/i.test(currentLbl) && lastSnapshotCache) {
      const activeStep = extractActiveStepInfo(lastSnapshotCache);
      if (activeStep.label) {
        const lblEl = row.querySelector(".shimmer-text-content");
        if (lblEl && lblEl.textContent !== activeStep.label) lblEl.textContent = activeStep.label;
        syncLiveStatusElapsed(row, activeStep.label, activeStep.startedAtMs);
      }
    } else if (currentLbl && !/^(?:working|\d+\s+subagents?\s+running)$/i.test(currentLbl)) {
      syncLiveStatusElapsed(row, currentLbl, 0);
    }
    const panel = findOrCreatePanelForRow(row);
    for (const p of orphanPanels) {
      if (p !== panel) p.remove();
    }
    if (panel && open && panel.hidden) {
      setCollapsibleOpen(panel, true);
      refreshLiveStepsAsync(row, panel, cid);
    }
  } finally {
    if (liveStatusObs && typeof liveStatusObs.takeRecords === "function") {
      liveStatusObs.takeRecords();
    }
    isReconcilingLiveStatus = false;
  }
}

export function installLiveStatusDelegation(rootEl = null) {
  if (typeof document === "undefined") return;
  ensureLiveStatusMotionStyle();
  const target = rootEl || document;
  if (!delegationInstalled || rootEl) {
    if (!rootEl) delegationInstalled = true;
    const handleActivate = (ev) => {
      const evTarget = ev && ev.target;
      const idleBtn = evTarget && typeof evTarget.closest === "function"
        ? evTarget.closest(IDLE_STATUS_SEL)
        : null;
      if (idleBtn) {
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        if (typeof ev.stopPropagation === "function") ev.stopPropagation();
        openRunningItemsPopover(idleBtn);
        return;
      }

      if (activeRunningPopover && evTarget && typeof evTarget.closest === "function" &&
          !evTarget.closest("[data-hover-card-popup]")) {
        closeRunningItemsPopover();
      }

      const origin = evTarget && typeof evTarget.closest === "function"
        ? evTarget.closest(LIVE_STATUS_SEL)
        : null;
      if (!origin) return;
      const cid = getActiveConversationId();
      if (!isLiveRowExpandable(origin, cid)) return;
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      setExpanded(!isExpanded(cid), origin, cid);
    };
    target.addEventListener("click", handleActivate);
    target.addEventListener("keydown", (ev) => {
      if (!ev) return;
      if (ev.key === "Escape" && activeRunningPopover) {
        closeRunningItemsPopover();
        return;
      }
      if (ev.key !== "Enter" && ev.key !== " ") return;
      handleActivate(ev);
    });
  }

  if (!observerInstalled && typeof MutationObserver === "function") {
    observerInstalled = true;
    const chatSlot = document.getElementById("csg-slot-chat") || document.body;
    if (chatSlot) {
      let pending = false;
      liveStatusObs = new MutationObserver(() => {
        if (pending || isReconcilingLiveStatus) return;
        pending = true;
        const run = () => {
          pending = false;
          reconcileLiveStatusDom();
        };
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(run);
        } else {
          setTimeout(run, 16);
        }
      });
      liveStatusObs.observe(chatSlot, { childList: true, subtree: true });
    }
    if (typeof window !== "undefined") {
      window.addEventListener("csg:thread-snapshot", (ev) => {
        const snap = ev && ev.detail ? (ev.detail.snapshot || ev.detail) : null;
        if (!snap) return;
        lastSnapshotCache = snap;
        const cid = String(snap.conversation_id || getActiveConversationId());
        const steps = getLiveStepsFromSnapshot(snap);
        LAST_STEPS_BY_CONV.set(cid, steps);
        /* Wave 70b + Wave 161: keep live status label fresh with real step toolSummary + elapsed seconds + chevron */
        const summary = String(snap.status_summary || snap.statusSummary || "").trim();
        const rawFocus = String(snap.focus || snap.status_message || "").trim();
        const isCompacting = Boolean(snap.compacting);
        const subRunning = Math.max(
          0,
          Number(snap.running_subagents_count ?? snap.subagents_running ?? snap.subagentsRunning ?? 0) || 0
        );
        const activeStep = extractActiveStepInfo(snap);
        const isGenericFocus = !rawFocus || /^(?:working|running command|running tool|tool execution)$/i.test(rawFocus);
        let desiredLabel = "";
        if (activeStep.label && isGenericFocus) {
          desiredLabel = activeStep.label;
        } else if (isCompacting && isGenericFocus) {
          desiredLabel = summary || "Compacting";
        } else if (subRunning > 0 && isGenericFocus) {
          desiredLabel = (summary && !/^waiting\s+on\b/i.test(summary))
            ? summary
            : `${subRunning} ${subRunning === 1 ? "subagent" : "subagents"} running`;
        } else if (rawFocus && !isGenericFocus) {
          desiredLabel = rawFocus;
        } else if (summary) {
          desiredLabel = summary;
        }
        const liveRow = document.querySelector(LIVE_STATUS_SEL);
        if (liveRow) {
          if (desiredLabel) {
            const lblEl = liveRow.querySelector(".shimmer-text-content");
            if (lblEl && String(lblEl.textContent || "").trim() !== desiredLabel) {
              lblEl.textContent = desiredLabel;
            }
          }
          const expandable = isLiveRowExpandable(liveRow, cid);
          syncChevron(liveRow, expandable ? isExpanded(cid) : false, expandable);
          syncLiveStatusElapsed(liveRow, desiredLabel || rawFocus, activeStep.startedAtMs);
        }
        if (isExpanded(cid) && isLiveRowExpandable(liveRow, cid)) {
          const panel = document.querySelector(`[${LIVE_PANEL_ATTR}="1"]`);
          if (panel) renderLiveStepsInto(panel, steps, desiredLabel);
        }
      });
      window.addEventListener("csg:new-conversation", () => {
        stopLiveElapsedTimer();
        closeRunningItemsPopover();
        const panels = document.querySelectorAll(`[${LIVE_PANEL_ATTR}="1"]`);
        for (const p of panels) p.remove();
      });
      window.addEventListener("resize", () => {
        if (activeRunningPopover && activeRunningTrigger) {
          positionRunningPopover(activeRunningPopover, activeRunningTrigger);
        }
      });
    }
  }
}

if (typeof window !== "undefined") {
  window.CSGLiveStatusExpand = {
    STATUS_EXPAND_SURFACE_ID,
    shouldUseCustomStatusExpand,
    mountStatusExpandSurfaceAB,
    attach,
    installLiveStatusDelegation,
    renderLiveStepsInto,
    getLiveStepsFromSnapshot,
    setCollapsibleOpen,
    resolveEnvApiBase,
    openRunningItemsPopover,
    closeRunningItemsPopover,
    renderRunningItemsCardContent,
    isExpanded,
    setExpanded
  };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => installLiveStatusDelegation(), { once: true });
    } else {
      installLiveStatusDelegation();
    }
  }
}
