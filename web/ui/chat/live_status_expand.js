/**
 * CantSeeGravity Live Status Expandable Controller (web/ui/chat/live_status_expand.js)
 *
 * Wave 51 (#2777): Makes [data-csg-live-status="1"] ("Working 9s >", "Coordinating swarm 25s >",
 * "Exploring 1m 5s >") clickable and expandable with a smooth animated .csg-collapsible-body
 * directly beneath it showing real live in-flight tool/subagent steps, rotating its chevron
 * 0deg (>) -> 90deg (v) while preserving open state across 1s ticks and DOM updates.
 */

import "./queued_messages.js";

const LIVE_STATUS_SEL = '[data-csg-live-status="1"]:not([data-csg-subagents-btn="1"])';
const LIVE_PANEL_ATTR = "data-csg-live-status-panel";
const EXPANDED_BY_CONV = new Map();
const CUSTOM_GETTERS = new WeakMap();
const LAST_STEPS_BY_CONV = new Map();

let delegationInstalled = false;
let observerInstalled = false;
let lastSnapshotCache = null;
let fetchEpoch = 0;
let activeFetchAbort = null;

function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

function humanizeStepLabel(step) {
  if (!step) return "";
  if (typeof step === "string") return step.trim();
  if (step.label && String(step.label).trim()) return String(step.label).trim();
  if (step.title && String(step.title).trim()) return String(step.title).trim();
  const rawName = String(step.name || step.tool || "").trim();
  const args = step.args && typeof step.args === "object" ? step.args : {};
  const pathVal = String(args.Path || args.path || args.file || args.File || args.TargetFile || "").trim();
  const base = pathVal ? pathVal.split("/").pop() : "";
  const lower = rawName.toLowerCase();
  if (lower === "read_file" || lower === "view_file") return base ? `Read ${base}` : "Read file";
  if (lower === "edit_file" || lower === "replace_file_content" || lower === "write_file") {
    return base ? `Edited ${base}` : "Edited file";
  }
  if (lower === "run_command") {
    const cmd = String(args.toolSummary || args.CommandLine || args.command || "").trim();
    return cmd ? `Ran ${cmd.slice(0, 72)}` : "Ran command";
  }
  if (lower === "read_board") return "Read board";
  if (lower === "post_message") return "Posted board message";
  if (lower === "swarm" || lower === "swarm_wait") return `Swarm ${args.action || rawName}`.trim();
  if (lower === "grep_search" || lower === "find_by_name") {
    const q = String(args.Query || args.Pattern || args.query || "").trim();
    return q ? `Searched ${q.slice(0, 60)}` : "Searched workspace";
  }
  return rawName || "Step";
}

export function getLiveStepsFromSnapshot(snapshot) {
  const steps = [];
  if (!snapshot || typeof snapshot !== "object") return steps;

  const seen = new Set();
  const pushStep = (item) => {
    if (!item || isThinkingStep(item)) return;
    const label = humanizeStepLabel(item);
    if (!label) return;
    const detail = typeof item === "object"
      ? String(item.detail || item.result || item.output || item.body || "").trim().slice(0, 320)
      : "";
    const key = `${label}|${detail.slice(0, 64)}`;
    if (seen.has(key)) return;
    seen.add(key);
    steps.push({
      label,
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

  const turns = Array.isArray(snapshot.turns) ? snapshot.turns : [];
  for (let i = turns.length - 1; i >= Math.max(0, turns.length - 4); i--) {
    const t = turns[i];
    if (!t || typeof t !== "object") continue;
    const kind = String(t.kind || "").toLowerCase();
    if (kind === "thinking" || kind === "thought") continue;
    if (t.role === "user") break;
    if (Array.isArray(t.tool_calls)) {
      for (const tc of t.tool_calls) pushStep(tc);
    }
    if (t.title && String(t.title).trim() && !/^thinking$/i.test(String(t.title).trim())) {
      pushStep({
        title: String(t.title).trim(),
        detail: String(t.body || t.content || "").trim().slice(0, 320),
        status: t.status || ""
      });
    }
  }

  if (Array.isArray(snapshot.subagents)) {
    for (const sa of snapshot.subagents) {
      if (!sa || typeof sa !== "object") continue;
      const st = String(sa.status || sa.state || "").toLowerCase();
      if (st === "running" || st === "working" || st === "active") {
        const name = String(sa.name || sa.agent || sa.id || "Subagent").trim();
        pushStep({
          label: `${name}${sa.focus ? ` - ${sa.focus}` : ""}`,
          detail: String(sa.brief || sa.summary || "").trim().slice(0, 240),
          status: st
        });
      }
    }
  }

  if (steps.length === 0) {
    const focus = String(snapshot.focus || snapshot.status_message || "").trim();
    if (focus && !/^thinking$/i.test(focus)) {
      steps.push({ label: focus, detail: "", status: "running", expandable: false });
    }
  }

  return steps;
}

function setCollapsibleOpen(panel, open) {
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
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (!panel.hidden) panel.setAttribute("data-open", "true");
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
      if (!ev || ev.target === panel) finishClose();
    };
    panel.addEventListener("transitionend", panel._csgCloseHandler);
  }
  panel._csgCloseTimer = setTimeout(finishClose, 200);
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
  rowsHost.className = "flex flex-col gap-0.5 pl-4 py-0.5";
  rowsHost.setAttribute("data-csg-live-steps-list", "1");

  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "text-xs text-muted-foreground px-1 py-0.5";
    empty.textContent = "Working...";
    rowsHost.appendChild(empty);
  } else {
    for (const s of list) {
      const label = typeof s === "string" ? s : String(s.label || humanizeStepLabel(s));
      const detail = typeof s === "object" ? String(s.detail || "").trim() : "";
      const itemWrap = document.createElement("div");
      itemWrap.className = "csg-worked-for-tool-row flex flex-col";

      if (detail) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("aria-expanded", "false");
        btn.className = "flex items-center gap-1.5 py-0.5 px-1 text-xs text-muted-foreground hover:text-secondary-foreground min-w-0 w-full text-left bg-transparent border-0 cursor-pointer";
        btn.innerHTML = `<span class="truncate min-w-0">${escapeHtml(label)}</span>`;
        const drawer = document.createElement("div");
        drawer.className = "csg-collapsible-body";
        drawer.setAttribute("data-open", "false");
        drawer.hidden = true;
        const dInner = document.createElement("div");
        dInner.className = "csg-collapsible-inner csg-worked-for-drawer flex flex-col gap-1 pl-3";
        const pre = document.createElement("pre");
        pre.className = "csg-worked-for-args font-mono text-[11px] text-muted-foreground whitespace-pre-wrap m-0";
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
        line.className = "flex items-center gap-1.5 py-0.5 px-1 text-xs text-muted-foreground min-w-0 w-full text-left";
        line.innerHTML = `<span class="truncate min-w-0">${escapeHtml(label)}</span>`;
        itemWrap.appendChild(line);
      }
      rowsHost.appendChild(itemWrap);
    }
  }

  inner.innerHTML = "";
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
  try {
    const resp = await fetch(`/api/thread/snapshot?id=${encodeURIComponent(cid)}&limit=8`, {
      credentials: "same-origin",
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
      const origin = ev && ev.target && typeof ev.target.closest === "function"
        ? ev.target.closest(LIVE_STATUS_SEL)
        : null;
      if (!origin) return;
      if (typeof ev.preventDefault === "function") ev.preventDefault();
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      const cid = getActiveConversationId();
      setExpanded(!isExpanded(cid), origin, cid);
    };
    target.addEventListener("click", handleActivate);
    target.addEventListener("keydown", (ev) => {
      if (!ev || (ev.key !== "Enter" && ev.key !== " ")) return;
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
        if (isExpanded(cid)) {
          const panel = document.querySelector(`[${LIVE_PANEL_ATTR}="1"]`);
          if (panel) renderLiveStepsInto(panel, steps);
        }
      });
      window.addEventListener("csg:new-conversation", () => {
        const panels = document.querySelectorAll(`[${LIVE_PANEL_ATTR}="1"]`);
        for (const p of panels) p.remove();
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
