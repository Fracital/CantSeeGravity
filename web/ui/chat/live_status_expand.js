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
    if (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) {
      return window.__CSG_API_BASE__.trim().replace(/\/+$/, "");
    }
    const host = window.location && window.location.hostname ? window.location.hostname : "";
    if (host === "cantseegravity.int.eli.gift") {
      return "https://cantseegravity.env.int.eli.gift";
    }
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

const SVG_NS = "http://www.w3.org/2000/svg";

const SAFE_STEP_ICON_PATHS = Object.freeze({
  terminal: "M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Zm140-40-56-56 103-104-104-104 57-56 160 160-160 160Zm180 0v-80h240v80H480Z",
  file: "M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z",
  edit: "M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Z",
  search: "M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Z",
  board: "M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Z",
  tool: "M756-120 537-339l84-84 219 219-84 84Zm-552 0-84-84 276-276-68-68-28 28-51-51v82l-28 28-121-121 28-28h82l-50-50 142-142q20-20 43-29t47-9q24 0 47 9t43 29l-92 92 50 50-28 28 68 68 90-90q-4-11-6.5-23t-2.5-24q0-59 40.5-99.5T701-841q15 0 28.5 3t27.5 9l-99 99 72 72 99-99q7 14 9.5 27.5T841-701q0 59-40.5 99.5T701-561q-12 0-24-2t-23-7L204-120Z"
});

const SAFE_STEP_ICON_SVG_TO_KEY = new Map(
  Object.entries(SAFE_STEP_ICON_PATHS).map(([key, d]) => [
    `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="${d}"/></svg>`,
    key
  ])
);

function resolveAllowedStepIconKey(rawIcon) {
  if (typeof rawIcon !== "string" || !rawIcon) return "";
  if (Object.prototype.hasOwnProperty.call(SAFE_STEP_ICON_PATHS, rawIcon)) {
    return rawIcon;
  }
  return SAFE_STEP_ICON_SVG_TO_KEY.get(rawIcon) || "";
}

function createSafeStepIconEl(rawIcon) {
  const key = resolveAllowedStepIconKey(rawIcon);
  if (!key || typeof document === "undefined" || typeof document.createElementNS !== "function") {
    return null;
  }
  const wrap = document.createElement("span");
  wrap.className = "inline-flex shrink-0 items-center opacity-75";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "h-3.5 w-3.5 shrink-0 opacity-75");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", SAFE_STEP_ICON_PATHS[key]);
  svg.appendChild(path);
  wrap.appendChild(svg);
  return wrap;
}

function createExtBadgeEl(ext) {
  const e = String(ext || "").trim().toUpperCase();
  if (!e) return null;
  const colorMap = {
    JS: "#f7df1e",
    MJS: "#f7df1e",
    CJS: "#f7df1e",
    TS: "#3178c6",
    TSX: "#3178c6",
    CSS: "#38bdf8",
    HTML: "#f97316",
    JSON: "#f59e0b",
    C: "#60a5fa",
    H: "#60a5fa",
    RS: "#fb923c",
    PY: "#60a5fa",
    SH: "#4ade80",
    MD: "#a1a1aa",
  };
  const badge = document.createElement("span");
  badge.className = "inline-flex items-center justify-center shrink-0 font-mono font-semibold select-none";
  badge.style.cssText = `font-size:10px;line-height:1;letter-spacing:-0.02em;color:${colorMap[e] || "#a1a1aa"};min-width:14px;`;
  badge.textContent = e === "JSON" ? "{}" : e;
  return badge;
}

function appendSafeStepRowContent(targetEl, pres, label) {
  /* Real Antigravity tool rows: plain verb + compact colored ext badge + plain filename (no red link pills or Material icons) */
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
    const ext = parts.length > 1 ? parts[parts.length - 1] : (fileBase.includes(".") ? fileBase.split(".").pop() : "");
    const verbSpan = document.createElement("span");
    verbSpan.className = "shrink-0 text-muted-foreground";
    verbSpan.textContent = verb;
    targetEl.appendChild(verbSpan);
    const badge = createExtBadgeEl(ext);
    if (badge) targetEl.appendChild(badge);
    const link = document.createElement("a");
    link.setAttribute("href", safeHref);
    link.setAttribute("data-file-uri", safeHref);
    link.className = "csg-file-link inline-flex items-center gap-1 text-foreground/85 hover:text-foreground no-underline truncate min-w-0";
    link.style.textDecoration = "none";
    link.setAttribute("title", rawPath);
    const bdi = document.createElement("bdi");
    bdi.className = "truncate";
    bdi.textContent = suffix ? `${fileBase} ${suffix}` : fileBase;
    link.appendChild(bdi);
    targetEl.appendChild(link);
    return;
  }
  const labelSpan = document.createElement("span");
  labelSpan.className = "truncate min-w-0 text-muted-foreground";
  labelSpan.textContent = label;
  targetEl.appendChild(labelSpan);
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

  /* Scan all turns since the last user message (up to 24 tail turns) */
  const turns = Array.isArray(snapshot.turns) ? snapshot.turns : [];
  let startIdx = Math.max(0, turns.length - 24);
  for (let i = turns.length - 1; i >= startIdx; i--) {
    if (turns[i] && turns[i].role === "user") {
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

  /* Real Antigravity does not mix Swarm Worker subagent rows into the expanded Working tool drawer */

  /* Never repeat the live status header's own focus text inside its expanded drawer */
  const headerFocus = String(snapshot.status_summary || snapshot.focus || snapshot.status_message || "").trim().toLowerCase();
  const filtered = headerFocus
    ? steps.filter((s) => String(s?.label || "").trim().toLowerCase() !== headerFocus)
    : steps;

  return filtered;
}

export function setCollapsibleOpen(panel, open) {
  if (!panel) return;
  if (panel._csgCloseTimer) {
    clearTimeout(panel._csgCloseTimer);
    panel._csgCloseTimer = null;
  }
  if (panel._csgCloseHandler && typeof panel.removeEventListener === "function") {
    panel.removeEventListener("transitionend", panel._csgCloseHandler);
    panel._csgCloseHandler = null;
  }
  if (open) {
    panel.hidden = false;
    panel.setAttribute("data-open", "false");
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (panel.hidden) return;
        requestAnimationFrame(() => {
          if (!panel.hidden) panel.setAttribute("data-open", "true");
        });
      });
    } else {
      panel.setAttribute("data-open", "true");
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
    }
  };
  if (typeof panel.addEventListener === "function") {
    panel._csgCloseHandler = (ev) => {
      if (!ev || (ev.target === panel && (!ev.propertyName || ev.propertyName === "grid-template-rows"))) {
        finishClose();
      }
    };
    panel.addEventListener("transitionend", panel._csgCloseHandler);
  }
  panel._csgCloseTimer = setTimeout(finishClose, 220);
}

function syncChevron(rowEl, open) {
  if (!rowEl) return;
  rowEl.setAttribute("aria-expanded", open ? "true" : "false");
  if (!rowEl.getAttribute("role")) rowEl.setAttribute("role", "button");
  if (!rowEl.getAttribute("tabindex")) rowEl.setAttribute("tabindex", "0");
  if (rowEl.style) rowEl.style.cursor = "pointer";
  const svg = typeof rowEl.querySelector === "function" ? rowEl.querySelector("svg") : null;
  if (svg) {
    if (svg.classList) {
      svg.classList.add("csg-wf-chevron");
      svg.classList.toggle("rotate-90", open);
      svg.classList.toggle("text-secondary-foreground", open);
    }
    if (svg.style) {
      svg.style.transform = "none";
      svg.style.rotate = open ? "90deg" : "0deg";
      svg.style.transition = "rotate 200ms cubic-bezier(0.16, 1, 0.3, 1), color 150ms ease";
    }
  }
}

export function renderLiveStepsInto(panelEl, steps) {
  if (!panelEl) return;
  let inner = typeof panelEl.querySelector === "function"
    ? panelEl.querySelector(".csg-collapsible-inner")
    : null;
  if (!inner) {
    inner = document.createElement("div");
    inner.className = "csg-collapsible-inner";
    panelEl.appendChild(inner);
  }
  const list = Array.isArray(steps) ? steps : [];
  const rowsHost = document.createElement("div");
  rowsHost.className = "flex flex-col gap-0.5 pl-3 py-1";
  rowsHost.setAttribute("data-csg-live-steps-list", "1");

  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "text-[13px] leading-5 text-muted-foreground px-1 py-0.5";
    empty.textContent = "Working...";
    rowsHost.appendChild(empty);
  } else {
    for (const s of list) {
      const pres = typeof s === "object" && s && s.label
        ? s
        : (presentLiveStep(s) || { icon: "", label: String(s || ""), filePath: "", fileBase: "" });
      const label = resolveSenderUuidLabel(pres.label || "");
      const detail = typeof s === "object" && s ? String(s.detail || "").trim() : "";
      const itemWrap = document.createElement("div");
      itemWrap.className = "csg-worked-for-tool-row flex flex-col";

      if (detail) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("aria-expanded", "false");
        btn.className = "csg-worked-for-tool-head flex items-center gap-1.5 py-0.5 px-1 text-[13px] leading-5 text-muted-foreground hover:text-foreground min-w-0 w-full text-left bg-transparent border-0 cursor-pointer";
        appendSafeStepRowContent(btn, pres, label);
        const drawer = document.createElement("div");
        drawer.className = "csg-collapsible-body";
        drawer.setAttribute("data-open", "false");
        drawer.hidden = true;
        const dInner = document.createElement("div");
        dInner.className = "csg-collapsible-inner csg-worked-for-drawer flex flex-col gap-1 pl-3";
        const pre = document.createElement("pre");
        pre.className = "csg-worked-for-args font-mono text-xs text-muted-foreground whitespace-pre-wrap m-0";
        pre.textContent = detail;
        dInner.appendChild(pre);
        drawer.appendChild(dInner);
        btn.addEventListener("click", (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          const next = btn.getAttribute("aria-expanded") !== "true";
          btn.setAttribute("aria-expanded", next ? "true" : "false");
          setCollapsibleOpen(drawer, next);
        });
        itemWrap.appendChild(btn);
        itemWrap.appendChild(drawer);
      } else {
        const line = document.createElement("div");
        line.className = "csg-worked-for-tool-head flex items-center gap-1.5 py-0.5 px-1 text-[13px] leading-5 text-muted-foreground min-w-0 w-full text-left";
        appendSafeStepRowContent(line, pres, label);
        itemWrap.appendChild(line);
      }
      rowsHost.appendChild(itemWrap);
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
    panel.className = "csg-collapsible-body csg-worked-for-panel";
    panel.setAttribute("data-open", "false");
    panel.hidden = true;
    const inner = document.createElement("div");
    inner.className = "csg-collapsible-inner";
    panel.appendChild(inner);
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
  const next = Boolean(open);
  EXPANDED_BY_CONV.set(cid, next);
  const targetRow = rowEl || (typeof document !== "undefined" ? document.querySelector(LIVE_STATUS_SEL) : null);
  if (!targetRow) return next;
  syncChevron(targetRow, next);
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
  const open = isExpanded(cid);
  syncChevron(rowEl, open);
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
 * Wave 53b (#2930): Anchored running-items-card popover (main.js Wyd @8991730)
 * Opens directly above/beside [data-csg-idle-status="1"] / idle-status-text.
 */
const ICON_GOAL_RING_SVG =
  '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" class="shrink-0 animate-spin" style="animation-duration:2.4s;">' +
  '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.75"/>' +
  '<path d="M8 2a6 6 0 0 1 6 6" stroke="var(--primary,#e23a3a)" stroke-width="1.75" stroke-linecap="round"/></svg>';

const ICON_SUBAGENT_DOTS_SVG =
  '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground">' +
  '<circle cx="5" cy="5" r="1.5"/><circle cx="11" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/><circle cx="11" cy="11" r="1.5"/></svg>';

const ICON_TIMER_SVG =
  '<svg width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground">' +
  '<path d="M360-840v-80h240v80H360Zm80 440h80v-240h-80v240Zm40 320q-74 0-139.5-28.5T226-186q-49-49-77.5-114.5T120-440q0-74 28.5-139.5T226-694q49-49 114.5-77.5T480-800q62 0 119 20t107 58l56-56 56 56-56 56q38 50 58 107t20 119q0 74-28.5 139.5T734-186q-49 49-114.5 77.5T480-80Zm0-80q116 0 198-82t82-198q0-116-82-198t-198-82q-116 0-198 82t-82 198q0 116 82 198t198 82Z"/></svg>';

function formatRemainingSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s < 60) return `${s}s left`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m}m ${r}s left` : `${m}m left`;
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
    activeRunningPopover.remove();
    activeRunningPopover = null;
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
  if (!cardEl) return;
  const data = overviewData && typeof overviewData === "object" ? overviewData : {};
  const subagents = (Array.isArray(data.subagents) ? data.subagents : []).filter((sa) => {
    const st = String(sa?.state || sa?.status || "").toLowerCase();
    return st === "running" || st === "working" || st === "waiting" || st === "active";
  });
  const goals = (Array.isArray(data.goals) ? data.goals : []).filter((g) => g && g.active !== false && !g.done);
  const tasks = (Array.isArray(data.background_tasks) ? data.background_tasks : []).filter((t) => t && t.running !== false);

  cardEl.innerHTML = "";

  const addSection = (heading, count, rowsBuilder) => {
    const sec = document.createElement("div");
    sec.className = "flex flex-col border-b border-border/50 last:border-b-0 py-1.5";
    const hdr = document.createElement("div");
    hdr.className = "px-2.5 py-1 text-[11px] font-medium text-muted-foreground flex items-center justify-between";
    hdr.innerHTML = `<span>${escapeHtml(heading)}</span><span class="tabular-nums">${count}</span>`;
    sec.appendChild(hdr);
    rowsBuilder(sec);
    cardEl.appendChild(sec);
  };

  if (subagents.length > 0) {
    addSection("Subagents", subagents.length, (sec) => {
      for (const sa of subagents) {
        const name = String(sa.role || sa.name || sa.agent || sa.id || "Subagent").trim();
        const st = String(sa.state || sa.status || "running").toLowerCase();
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "flex items-center gap-2 w-full px-2.5 py-1.5 text-xs text-foreground hover:bg-secondary/60 text-left bg-transparent border-0 cursor-pointer";
        btn.innerHTML =
          `${ICON_SUBAGENT_DOTS_SVG}` +
          `<span class="truncate flex-1 min-w-0">${escapeHtml(name)}</span>` +
          `<span class="text-[11px] text-muted-foreground shrink-0">${escapeHtml(st)}</span>`;
        btn.addEventListener("click", () => {
          closeRunningItemsPopover();
          if (typeof window !== "undefined") {
            if (typeof window.csgOpenAuxTab === "function") {
              window.csgOpenAuxTab("Subagents");
            }
            if (typeof CustomEvent === "function") {
              window.dispatchEvent(new CustomEvent("csg:open-aux-tab", {
                detail: { kind: "Subagents", title: "Subagents", subagentId: sa.id || name }
              }));
            }
          }
        });
        sec.appendChild(btn);
      }
    });
  }

  if (goals.length > 0) {
    addSection("Active Goals", goals.length, (sec) => {
      for (const g of goals) {
        const txt = String(g.text || g.title || "Active goal").trim();
        const row = document.createElement("div");
        row.className = "flex items-center gap-2 px-2.5 py-1.5 text-xs text-foreground";
        row.innerHTML = `${ICON_GOAL_RING_SVG}<span class="truncate flex-1 min-w-0">${escapeHtml(txt)}</span>`;
        sec.appendChild(row);
      }
    });
  }

  if (tasks.length > 0) {
    addSection("Background Tasks", tasks.length, (sec) => {
      for (const t of tasks) {
        const lbl = String(t.label || t.name || "Background task").trim();
        const rem = Number(t.remaining_sec);
        const row = document.createElement("div");
        row.className = "flex items-center gap-2 px-2.5 py-1.5 text-xs text-foreground";
        const remSpan = Number.isFinite(rem) && rem > 0
          ? `<span data-csg-pop-rem="${Math.floor(rem)}" class="text-[11px] tabular-nums text-muted-foreground shrink-0">${escapeHtml(formatRemainingSec(rem))}</span>`
          : "";
        row.innerHTML = `${ICON_TIMER_SVG}<span class="truncate flex-1 min-w-0">${escapeHtml(lbl)}</span>${remSpan}`;
        sec.appendChild(row);
      }
    });
  }

  if (subagents.length === 0 && goals.length === 0 && tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "px-3 py-2.5 text-xs text-muted-foreground";
    empty.textContent = String(data.status_summary || "No active items");
    cardEl.appendChild(empty);
  }
}

export async function openRunningItemsPopover(triggerEl, cid = getActiveConversationId(), overrideData = null) {
  if (typeof document === "undefined" || !triggerEl) return null;
  if (activeRunningTrigger === triggerEl && activeRunningPopover) {
    closeRunningItemsPopover();
    return null;
  }
  closeRunningItemsPopover();

  const popover = document.createElement("div");
  popover.setAttribute("data-csg-running-popover", "1");
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", "Running items");
  popover.className = "agy-overlay surface-glass rounded-xl border border-border shadow-lg overflow-y-auto";
  popover.style.cssText =
    "position:fixed;z-index:99990;width:320px;max-width:90vw;max-height:min(15rem,calc(100vh - 16px));" +
    "background:color-mix(in srgb, var(--agy-theme-card, #111f19) 92%, transparent);" +
    "backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);" +
    "border:1px solid rgba(255,255,255,0.10);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,0.45);";

  const card = document.createElement("div");
  card.setAttribute(TID_ATTR, "running-items-card");
  card.innerHTML = '<div class="px-3 py-2.5 text-xs text-muted-foreground">Loading...</div>';
  popover.appendChild(card);

  (document.body || document.documentElement).appendChild(popover);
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
    renderRunningItemsCardContent(card, overrideData);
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
    renderRunningItemsCardContent(card, data);
    positionRunningPopover(popover, triggerEl);
    startCountdown();
  } catch (_) {}
  return popover;
}

function reconcileLiveStatusDom() {
  if (typeof document === "undefined") return;
  const row = document.querySelector(LIVE_STATUS_SEL);
  const orphanPanels = document.querySelectorAll(`[${LIVE_PANEL_ATTR}="1"]`);
  if (!row) {
    for (const p of orphanPanels) p.remove();
    return;
  }
  const cid = getActiveConversationId();
  const open = isExpanded(cid);
  syncChevron(row, open);
  const panel = findOrCreatePanelForRow(row);
  for (const p of orphanPanels) {
    if (p !== panel) p.remove();
  }
  if (panel && open && panel.hidden) {
    setCollapsibleOpen(panel, true);
    refreshLiveStepsAsync(row, panel, cid);
  }
}

export function installLiveStatusDelegation(rootEl = null) {
  if (typeof document === "undefined") return;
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
          !evTarget.closest('[data-csg-running-popover="1"]')) {
        closeRunningItemsPopover();
      }

      const origin = evTarget && typeof evTarget.closest === "function"
        ? evTarget.closest(LIVE_STATUS_SEL)
        : null;
      if (!origin) return;
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      const cid = getActiveConversationId();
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
      const obs = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        Promise.resolve().then(() => {
          pending = false;
          reconcileLiveStatusDom();
        });
      });
      obs.observe(chatSlot, { childList: true, subtree: true });
    }
    if (typeof window !== "undefined") {
      window.addEventListener("csg:thread-snapshot", (ev) => {
        const snap = ev && ev.detail ? (ev.detail.snapshot || ev.detail) : null;
        if (!snap) return;
        lastSnapshotCache = snap;
        const cid = String(snap.conversation_id || getActiveConversationId());
        const steps = getLiveStepsFromSnapshot(snap);
        LAST_STEPS_BY_CONV.set(cid, steps);
        /* Wave 70b: replace generic "Working" label with real status_summary when waiting on subagents */
        const summary = String(snap.status_summary || "").trim();
        const rawFocus = String(snap.focus || snap.status_message || "").trim();
        if (summary && (!rawFocus || /^working$/i.test(rawFocus))) {
          const liveRow = document.querySelector(LIVE_STATUS_SEL);
          const lblEl = liveRow && liveRow.querySelector(".shimmer-text-content");
          if (lblEl && /^working$/i.test(String(lblEl.textContent || "").trim())) {
            lblEl.textContent = summary;
          }
        }
        if (isExpanded(cid)) {
          const panel = document.querySelector(`[${LIVE_PANEL_ATTR}="1"]`);
          if (panel) renderLiveStepsInto(panel, steps);
        }
      });
      window.addEventListener("csg:new-conversation", () => {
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
