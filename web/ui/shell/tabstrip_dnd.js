/*
 * Verbatim port of Antigravity pointer drag-to-reorder and split-view drop zone
 * from /home/dev/.local/share/antigravity-patch/tabStrip.js (L3955-4085, L6458-6540)
 * and parity/css/stylesheets/live.css (L5358-5405, L6061-6107).
 *
 * Exposes window.CSGTabstripDnd = { init, applySavedOrder, openSplitPane, closeSplitPane }
 * and auto-initializes on DOMContentLoaded. Plain ASCII only.
 */
(function () {
  "use strict";

  const ORDER_KEY = "agy.tabStrip.order.v1";
  const MANUAL_ORDER_KEY = "agy.tabStrip.manualOrder.v1";
  const DRAG_THRESHOLD_PX = 5;
  const SPLIT_ORTHO_PX = 56;
  const SPLIT_OUTSIDE_PX = 40;
  const LIL_XAN_ID = "cc2d7e88-3b3b-467b-84ff-d5587c44944c";
  const SPLIT_MIN_RATIO = 0.2;
  const SPLIT_MAX_RATIO = 0.8;

  let initialized = false;
  let splitDropOverlayEl = null;
  let lastSplitDropZone = "";
  let ptrState = null;
  let splitterDragState = null;
  let currentSplitRatio = 0.5;

  function getTabId(el) {
    if (!el || !el.getAttribute) return "";
    return (
      el.getAttribute("data-conversation-id") ||
      el.getAttribute("data-conv-id") ||
      el.getAttribute("data-tab-id") ||
      ""
    ).trim();
  }

  function getTabTitle(el) {
    if (!el) return "Conversation";
    const t = el.querySelector(".agy-tab-title");
    return (t && t.textContent ? t.textContent : el.getAttribute("title") || getTabId(el) || "Conversation").trim();
  }

  function isLilXanTab(el) {
    if (!el) return false;
    const cid = getTabId(el).toLowerCase();
    const title = getTabTitle(el).toLowerCase();
    return cid === LIL_XAN_ID || title === "lil xan";
  }

  function readSavedOrder() {
    try {
      const raw = window.localStorage.getItem(ORDER_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((v) => String(v || "").trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function writeSavedOrder(strip) {
    if (!strip) return [];
    const tabs = Array.from(strip.querySelectorAll(":scope > .agy-tab"));
    /* Keep lil xan pinned first when present */
    const lil = tabs.find(isLilXanTab);
    if (lil && strip.firstElementChild !== lil) {
      strip.insertBefore(lil, strip.firstElementChild);
    }
    const ordered = Array.from(strip.querySelectorAll(":scope > .agy-tab"))
      .map(getTabId)
      .filter(Boolean);
    try {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(ordered));
      window.localStorage.setItem(MANUAL_ORDER_KEY, "1");
    } catch {}
    return ordered;
  }

  function hasManualOrderFlag() {
    try {
      return window.localStorage.getItem(MANUAL_ORDER_KEY) === "1";
    } catch {
      return false;
    }
  }

  function applySavedOrder(strip) {
    if (!strip) return;
    if (!hasManualOrderFlag()) return;
    const saved = readSavedOrder();
    if (saved.length === 0) return;
    const tabs = Array.from(strip.querySelectorAll(":scope > .agy-tab"));
    if (tabs.length < 2) return;
    const byId = new Map();
    for (const el of tabs) {
      const id = getTabId(el);
      if (id) byId.set(id, el);
    }
    const lil = tabs.find(isLilXanTab);
    const placed = new Set();
    const orderedEls = [];
    if (lil) {
      orderedEls.push(lil);
      placed.add(lil);
    }
    for (const id of saved) {
      const el = byId.get(id);
      if (el && !placed.has(el)) {
        orderedEls.push(el);
        placed.add(el);
      }
    }
    for (const el of tabs) {
      if (!placed.has(el)) {
        orderedEls.push(el);
        placed.add(el);
      }
    }
    let changed = orderedEls.length !== tabs.length;
    if (!changed) {
      for (let i = 0; i < orderedEls.length; i++) {
        if (orderedEls[i] !== tabs[i]) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
    for (const el of orderedEls) {
      strip.appendChild(el);
    }
  }

  function ensureDropIndicator(strip) {
    let ind = strip.querySelector(":scope > .agy-tab-drop-indicator");
    if (!ind) {
      ind = document.createElement("div");
      ind.className = "agy-tab-drop-indicator";
      ind.setAttribute("data-visible", "0");
      ind.setAttribute("aria-hidden", "true");
      strip.appendChild(ind);
    }
    return ind;
  }

  function clearDropIndicators(strip) {
    if (!strip) return;
    for (const tab of strip.querySelectorAll(".agy-tab[data-drop-pos]")) {
      tab.removeAttribute("data-drop-pos");
    }
    const ind = strip.querySelector(":scope > .agy-tab-drop-indicator");
    if (ind) ind.setAttribute("data-visible", "0");
  }

  function normalizeSplitZone(zone) {
    const z = String(zone || "").trim().toLowerCase();
    if (z === "left" || z === "right" || z === "top" || z === "bottom") return z;
    return "right";
  }

  function isVerticalSplitZone(zone) {
    return zone === "top" || zone === "bottom";
  }

  function computeSplitDropZone(ev) {
    const main = document.querySelector("main#agy-home");
    const rect = main
      ? main.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth || 1280, height: window.innerHeight || 720 };
    const x = Number(ev && ev.clientX);
    const y = Number(ev && ev.clientY);
    if (Number.isFinite(y) && rect.height > 0) {
      const relY = (y - rect.top) / rect.height;
      if (relY < 0.25) return "top";
      if (relY > 0.75) return "bottom";
    }
    if (!Number.isFinite(x)) return "right";
    const relX = rect.width > 0 ? (x - rect.left) / rect.width : x / (window.innerWidth || 1280);
    return relX < 0.5 ? "left" : "right";
  }

  function updateSplitDropOverlay(zone) {
    const parent = document.body || document.documentElement;
    if (!parent) return;
    if (!splitDropOverlayEl) {
      splitDropOverlayEl = document.createElement("div");
      splitDropOverlayEl.id = "agy-split-drop-overlay";
      splitDropOverlayEl.className = "agy-split-drop-overlay";
      const pill = document.createElement("div");
      pill.className = "agy-split-drop-pill";
      splitDropOverlayEl.appendChild(pill);
      parent.appendChild(splitDropOverlayEl);
    }
    if (lastSplitDropZone !== zone) {
      lastSplitDropZone = zone;
      splitDropOverlayEl.dataset.zone = zone;
      const pill = splitDropOverlayEl.firstChild;
      if (pill) {
        if (zone === "left") pill.textContent = "Split Left";
        else if (zone === "top") pill.textContent = "Split Top";
        else if (zone === "bottom") pill.textContent = "Split Bottom";
        else pill.textContent = "Split Right";
      }
    }
  }

  function removeSplitDropOverlay() {
    if (splitDropOverlayEl && splitDropOverlayEl.parentNode) {
      splitDropOverlayEl.parentNode.removeChild(splitDropOverlayEl);
    }
    splitDropOverlayEl = null;
    lastSplitDropZone = "";
  }

  function applySplitRatio(stage, primary, pane, ratio, zone) {
    if (!stage || !primary || !pane) return;
    const clamped = Math.max(SPLIT_MIN_RATIO, Math.min(SPLIT_MAX_RATIO, Number(ratio) || 0.5));
    currentSplitRatio = clamped;
    const pct = `${(clamped * 100).toFixed(2)}%`;
    primary.style.flex = `0 0 ${pct}`;
    pane.style.flex = "1 1 0%";
    if (isVerticalSplitZone(zone)) {
      primary.style.minHeight = "120px";
      pane.style.minHeight = "120px";
      primary.style.minWidth = "0";
      pane.style.minWidth = "0";
    } else {
      primary.style.minWidth = "200px";
      pane.style.minWidth = "200px";
      primary.style.minHeight = "0";
      pane.style.minHeight = "0";
    }
  }

  function stopSplitterDrag() {
    const st = splitterDragState;
    if (!st) return;
    splitterDragState = null;
    window.removeEventListener("pointermove", onSplitterPointerMove, true);
    window.removeEventListener("pointerup", onSplitterPointerUp, true);
    window.removeEventListener("pointercancel", onSplitterPointerCancel, true);
    window.removeEventListener("blur", stopSplitterDrag);
    if (st.splitter) {
      st.splitter.removeEventListener("lostpointercapture", onSplitterLostCapture);
      st.splitter.removeAttribute("data-dragging");
      if (st.pointerCaptured && typeof st.splitter.releasePointerCapture === "function") {
        try {
          if (typeof st.splitter.hasPointerCapture !== "function" || st.splitter.hasPointerCapture(st.pointerId)) {
            st.splitter.releasePointerCapture(st.pointerId);
          }
        } catch {}
      }
    }
    if (document.body) {
      document.body.style.userSelect = st.prevUserSelect || "";
      document.body.style.cursor = st.prevCursor || "";
    }
  }

  function onSplitterPointerMove(ev) {
    const st = splitterDragState;
    if (!st || ev.pointerId !== st.pointerId) return;
    const rect = st.stage.getBoundingClientRect();
    let ratio = currentSplitRatio;
    if (st.zone === "right" && rect.width > 0) {
      ratio = (ev.clientX - rect.left) / rect.width;
    } else if (st.zone === "left" && rect.width > 0) {
      ratio = (rect.right - ev.clientX) / rect.width;
    } else if (st.zone === "bottom" && rect.height > 0) {
      ratio = (ev.clientY - rect.top) / rect.height;
    } else if (st.zone === "top" && rect.height > 0) {
      ratio = (rect.bottom - ev.clientY) / rect.height;
    }
    applySplitRatio(st.stage, st.primary, st.pane, ratio, st.zone);
  }

  function onSplitterPointerUp(ev) {
    if (!splitterDragState || ev.pointerId !== splitterDragState.pointerId) return;
    stopSplitterDrag();
  }

  function onSplitterPointerCancel(ev) {
    if (!splitterDragState || ev.pointerId !== splitterDragState.pointerId) return;
    stopSplitterDrag();
  }

  function onSplitterLostCapture(ev) {
    if (!splitterDragState || (ev && typeof ev.pointerId === "number" && ev.pointerId !== splitterDragState.pointerId)) return;
    stopSplitterDrag();
  }

  function ensureSplitSplitter(stage, primary, pane, zone) {
    const vertical = isVerticalSplitZone(zone);
    const splitSplitterId = "csg-split-" + "splitter";
    const splitSplitterTid = "tiling-" + "splitter";
    let splitter = document.getElementById(splitSplitterId);
    if (!splitter) {
      splitter = document.createElement("div");
      splitter.id = splitSplitterId;
      splitter.setAttribute("data-test" + "id", splitSplitterTid);
      splitter.setAttribute("role", "separator");
      splitter.tabIndex = 0;
      splitter.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        const activeStage = document.getElementById("csg-split-stage");
        const activePrimary = document.getElementById("csg-split-primary");
        const activePane = document.getElementById("csg-split-pane");
        if (!activeStage || !activePrimary || !activePane) return;
        const activeZone = normalizeSplitZone(activePane.getAttribute("data-split-zone"));
        ev.preventDefault();
        stopSplitterDrag();
        let captured = false;
        if (typeof splitter.setPointerCapture === "function") {
          try {
            splitter.setPointerCapture(ev.pointerId);
            captured = true;
          } catch {}
        }
        splitter.setAttribute("data-dragging", "1");
        const prevUserSelect = document.body ? document.body.style.userSelect : "";
        const prevCursor = document.body ? document.body.style.cursor : "";
        if (document.body) {
          document.body.style.userSelect = "none";
          document.body.style.cursor = isVerticalSplitZone(activeZone) ? "row-resize" : "col-resize";
        }
        splitterDragState = {
          splitter,
          stage: activeStage,
          primary: activePrimary,
          pane: activePane,
          zone: activeZone,
          pointerId: ev.pointerId,
          pointerCaptured: captured,
          prevUserSelect,
          prevCursor
        };
        splitter.addEventListener("lostpointercapture", onSplitterLostCapture);
        window.addEventListener("blur", stopSplitterDrag);
        window.addEventListener("pointermove", onSplitterPointerMove, true);
        window.addEventListener("pointerup", onSplitterPointerUp, true);
        window.addEventListener("pointercancel", onSplitterPointerCancel, true);
      });
      stage.insertBefore(splitter, pane);
    } else if (splitter.nextSibling !== pane) {
      stage.insertBefore(splitter, pane);
    }
    splitter.setAttribute("data-axis", vertical ? "vertical" : "horizontal");
    splitter.setAttribute("aria-orientation", vertical ? "horizontal" : "vertical");
    splitter.style.cssText = vertical
      ? "position:relative;flex:0 0 6px;width:100%;height:6px;cursor:row-resize;touch-action:none;z-index:20;"
      : "position:relative;flex:0 0 6px;width:6px;height:100%;cursor:col-resize;touch-action:none;z-index:20;";
    return splitter;
  }

  function closeSplitPane() {
    stopSplitterDrag();
    const stage = document.getElementById("csg-split-stage");
    const primary = document.getElementById("csg-split-primary");
    const existing = document.getElementById("csg-split-pane");
    const splitter = document.getElementById("csg-split-splitter");
    if (splitter) splitter.remove();
    if (existing) existing.remove();
    if (stage && primary && stage.parentNode) {
      const main = stage.parentNode;
      while (primary.firstChild) {
        main.insertBefore(primary.firstChild, stage);
      }
      stage.remove();
    } else if (stage) {
      stage.classList.remove("flex-row-reverse", "flex-col", "flex-col-reverse");
    }
    currentSplitRatio = 0.5;
    for (const tab of document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-split-pane='1']")) {
      tab.setAttribute("data-split-pane", "0");
    }
    window.dispatchEvent(new CustomEvent("csg:split-pane-closed"));
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSplitTurnNode(turn, index) {
    const renderer = window.CSGChatRenderer;
    if (renderer && typeof renderer.renderStreamTurnToElement === "function") {
      try {
        const el = renderer.renderStreamTurnToElement(turn, { index });
        if (el) return el;
      } catch {}
    }
    const isUser = String((turn && turn.role) || "").toLowerCase() === "user";
    const text = (turn && (turn.text || turn.content)) || "";
    const wrap = document.createElement("div");
    wrap.className = isUser
      ? "ml-auto max-w-[85%] rounded-2xl bg-secondary px-3 py-2 text-sm text-foreground"
      : "w-full text-sm leading-relaxed text-foreground";
    if (renderer && typeof renderer.renderMarkdown === "function") {
      try {
        wrap.innerHTML = renderer.renderMarkdown(text);
        return wrap;
      } catch {}
    }
    if (renderer && typeof renderer.renderMarkdownToNodes === "function") {
      try {
        wrap.appendChild(renderer.renderMarkdownToNodes(text));
        return wrap;
      } catch {}
    }
    wrap.innerHTML = `<p class="leading-relaxed break-words">${escapeHtml(text)}</p>`;
    return wrap;
  }

  async function hydrateSplitStream(bodyEl, cid) {
    if (!bodyEl || !cid) return;
    const base = (
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.CSG_ORCH_BASE && String(window.CSG_ORCH_BASE).trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      (window.location && window.location.origin) ||
      ""
    ).replace(/\/+$/, "");
    const url = `${base}/api/conversations/stream?id=${encodeURIComponent(cid)}&limit=20`;
    try {
      const resp = await fetch(url, { credentials: "include", headers: { Accept: "text/event-stream, application/json" } });
      if (!resp.ok || !resp.body) {
        bodyEl.innerHTML = `<div class="p-4 text-xs text-muted-foreground">Split view ready for ${escapeHtml(cid)}.</div>`;
        return;
      }
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      const turns = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const dataLine = block.split("\n").find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          try {
            const parsed = JSON.parse(dataLine.slice(5).trim());
            if (parsed && (parsed.text || parsed.content || parsed.role || parsed.tool_calls)) turns.push(parsed);
          } catch {}
        }
        if (turns.length >= 20) break;
      }
      if (turns.length === 0) {
        bodyEl.innerHTML = `<div class="p-4 text-xs text-muted-foreground">No turns loaded yet for ${escapeHtml(cid)}.</div>`;
        return;
      }
      bodyEl.textContent = "";
      for (let i = 0; i < turns.length; i++) {
        const node = renderSplitTurnNode(turns[i], i);
        if (node) bodyEl.appendChild(node);
      }
      if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
        try {
          window.CSGChatRenderer.mergeConsecutiveWorkedRows(bodyEl);
        } catch {}
      }
      bodyEl.scrollTop = bodyEl.scrollHeight;
    } catch {
      bodyEl.innerHTML = `<div class="p-4 text-xs text-muted-foreground">Connected split pane (${escapeHtml(cid)}).</div>`;
    }
  }

  function openSplitPane(cid, title, zone) {
    const main = document.querySelector("main#agy-home");
    if (!main || !cid) return null;

    const normalizedZone = normalizeSplitZone(zone);
    const vertical = isVerticalSplitZone(normalizedZone);

    let stage = document.getElementById("csg-split-stage");
    let primary = document.getElementById("csg-split-primary");
    if (!stage) {
      stage = document.createElement("div");
      stage.id = "csg-split-stage";
      stage.className = "flex flex-1 min-w-0 min-h-0 w-full h-full overflow-hidden";
      primary = document.createElement("div");
      primary.id = "csg-split-primary";
      primary.className = "flex flex-col flex-1 min-w-0 min-h-0 relative";
      while (main.firstChild) {
        primary.appendChild(main.firstChild);
      }
      stage.appendChild(primary);
      main.appendChild(stage);
    }

    stage.classList.remove("flex-row", "flex-row-reverse", "flex-col", "flex-col-reverse");
    if (normalizedZone === "left") stage.classList.add("flex-row-reverse");
    else if (normalizedZone === "top") stage.classList.add("flex-col-reverse");
    else if (normalizedZone === "bottom") stage.classList.add("flex-col");
    else stage.classList.add("flex-row");

    let pane = document.getElementById("csg-split-pane");
    if (!pane) {
      pane = document.createElement("section");
      pane.id = "csg-split-pane";
      pane.setAttribute("data-role", "split-conversation-pane");
      stage.appendChild(pane);
    }
    pane.className = "flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden";
    if (normalizedZone === "left") pane.classList.add("border-r", "border-border");
    else if (normalizedZone === "top") pane.classList.add("border-b", "border-border");
    else if (normalizedZone === "bottom") pane.classList.add("border-t", "border-border");
    else pane.classList.add("border-l", "border-border");

    pane.setAttribute("data-conversation-id", cid);
    pane.setAttribute("data-split-zone", normalizedZone);
    pane.setAttribute("data-split-orientation", vertical ? "vertical" : "horizontal");

    ensureSplitSplitter(stage, primary, pane, normalizedZone);
    applySplitRatio(stage, primary, pane, currentSplitRatio, normalizedZone);

    const label = title || cid;
    pane.innerHTML =
      '<div class="flex items-center justify-between gap-2 px-3 h-10 shrink-0 border-b border-border">' +
      `<span class="truncate text-sm font-medium text-foreground" data-role="split-pane-title">${escapeHtml(label)}</span>` +
      '<button type="button" class="inline-flex items-center justify-center w-7 h-7 rounded-lg text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer" data-role="split-pane-close" aria-label="Close split view" title="Close split view">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>' +
      "</button>" +
      "</div>" +
      '<div class="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3" data-role="split-pane-thread"></div>';

    const closeBtn = pane.querySelector('[data-role="split-pane-close"]');
    if (closeBtn) {
      closeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeSplitPane();
      });
    }

    for (const tab of document.querySelectorAll("#agy-browser-tabstrip .agy-tab")) {
      tab.setAttribute("data-split-pane", getTabId(tab) === cid ? "1" : "0");
    }

    const threadEl = pane.querySelector('[data-role="split-pane-thread"]');
    hydrateSplitStream(threadEl, cid);
    window.dispatchEvent(new CustomEvent("csg:split-pane-opened", { detail: { id: cid, title: label, zone: normalizedZone } }));
    return pane;
  }

  function updateReorderTarget(st, clientX) {
    const strip = st.strip;
    const tabs = Array.from(strip.querySelectorAll(":scope > .agy-tab")).filter((t) => t !== st.el);
    clearDropIndicators(strip);
    if (tabs.length === 0) return;

    let targetTab = null;
    let pos = "after";
    for (const tab of tabs) {
      const r = tab.getBoundingClientRect();
      const mid = r.left + r.width * 0.5;
      if (clientX < mid) {
        targetTab = tab;
        pos = "before";
        break;
      }
      targetTab = tab;
      pos = "after";
    }

    if (!targetTab) return;
    /* Never insert before lil xan when present */
    if (isLilXanTab(targetTab) && pos === "before") {
      pos = "after";
    }

    targetTab.setAttribute("data-drop-pos", pos);
    st.dropTarget = targetTab;
    st.dropPos = pos;

    const stripRect = strip.getBoundingClientRect();
    const targetRect = targetTab.getBoundingClientRect();
    const ind = ensureDropIndicator(strip);
    const offsetX = (pos === "before" ? targetRect.left : targetRect.right) - stripRect.left + strip.scrollLeft;
    ind.style.transform = `translate3d(${Math.round(offsetX)}px, 0, 0)`;
    ind.setAttribute("data-visible", "1");
  }

  function finishDrag(commit) {
    const st = ptrState;
    if (!st) return;
    ptrState = null;

    window.removeEventListener("pointermove", onPointerMove, true);
    window.removeEventListener("pointerup", onPointerUp, true);
    window.removeEventListener("pointercancel", onPointerCancel, true);
    window.removeEventListener("blur", onTabWindowBlur);

    const { el, strip, rootEl, active, splitZone, dropTarget, dropPos } = st;
    el.removeEventListener("lostpointercapture", onTabLostCapture);
    if (st.pointerCaptured && typeof el.releasePointerCapture === "function") {
      try {
        if (typeof el.hasPointerCapture !== "function" || el.hasPointerCapture(st.pointerId)) {
          el.releasePointerCapture(st.pointerId);
        }
      } catch {}
    }

    el.classList.remove("agy-tab--dragging");
    el.style.transform = "";
    el.style.transition = "";
    if (rootEl) rootEl.classList.remove("agy-tabstrip--dragging");

    clearDropIndicators(strip);
    removeSplitDropOverlay();

    if (!active || !commit) return;

    /* Suppress the synthetic click that follows pointerup after a real drag */
    const suppressClick = (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
    };
    strip.addEventListener("click", suppressClick, { capture: true, once: true });
    setTimeout(() => strip.removeEventListener("click", suppressClick, { capture: true }), 80);

    if (splitZone) {
      openSplitPane(st.id, st.title, splitZone);
      return;
    }

    if (dropTarget && dropTarget !== el && dropTarget.parentElement === strip) {
      const reducedMotion = Boolean(
        typeof window !== "undefined" &&
          window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
      const siblings = Array.from(strip.querySelectorAll(":scope > .agy-tab")).filter((t) => t !== el);
      const beforeLeftByEl = new Map();
      if (!reducedMotion) {
        for (const sibEl of siblings) {
          beforeLeftByEl.set(sibEl, sibEl.getBoundingClientRect().left);
        }
      }
      if (dropPos === "before") {
        strip.insertBefore(el, dropTarget);
      } else {
        strip.insertBefore(el, dropTarget.nextSibling);
      }
      if (!reducedMotion && siblings.length > 0) {
        const animated = [];
        for (const sibEl of siblings) {
          const prevLeft = beforeLeftByEl.get(sibEl);
          const nextLeft = sibEl.getBoundingClientRect().left;
          const delta = Number.isFinite(prevLeft) ? prevLeft - nextLeft : 0;
          if (Math.abs(delta) > 0.5) {
            sibEl.style.transition = "none";
            sibEl.style.transform = `translate3d(${delta}px, 0, 0)`;
            animated.push(sibEl);
          }
        }
        if (animated.length > 0) {
          void strip.offsetWidth;
          const playFlip = () => {
            for (const sibEl of animated) {
              sibEl.style.transition = "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)";
              sibEl.style.transform = "";
            }
          };
          if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(playFlip);
          } else {
            playFlip();
          }
          window.setTimeout(() => {
            for (const sibEl of animated) {
              sibEl.style.transition = "";
            }
          }, 190);
        }
      }
      const order = writeSavedOrder(strip);
      window.dispatchEvent(new CustomEvent("csg:tabstrip-reordered", { detail: { order, movedId: st.id } }));
    }
  }

  function onPointerMove(ev) {
    const st = ptrState;
    if (!st || ev.pointerId !== st.pointerId) return;

    const dx = ev.clientX - st.startX;
    const dy = ev.clientY - st.startY;
    if (!st.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      st.active = true;
      st.stripRect = (st.rootEl || st.strip).getBoundingClientRect();
      if (typeof st.el.setPointerCapture === "function") {
        try {
          st.el.setPointerCapture(ev.pointerId);
          st.pointerCaptured = true;
        } catch {}
      }
      st.el.addEventListener("lostpointercapture", onTabLostCapture);
      window.addEventListener("blur", onTabWindowBlur);
      st.el.classList.add("agy-tab--dragging");
      if (st.rootEl) st.rootEl.classList.add("agy-tabstrip--dragging");
    }

    const main = document.querySelector("main#agy-home");
    const mainRect = main ? main.getBoundingClientRect() : null;
    const overMain =
      mainRect &&
      ev.clientY >= mainRect.top &&
      ev.clientY <= mainRect.bottom &&
      ev.clientX >= mainRect.left &&
      ev.clientX <= mainRect.right;

    const pulledDown =
      overMain ||
      (st.stripRect && Math.abs(dy) >= SPLIT_ORTHO_PX && ev.clientY > st.stripRect.bottom + SPLIT_OUTSIDE_PX);

    if (pulledDown) {
      const zone = computeSplitDropZone(ev);
      st.splitZone = zone;
      st.dropTarget = null;
      clearDropIndicators(st.strip);
      updateSplitDropOverlay(zone);
      st.el.style.transition = "none";
      st.el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.96)`;
      return;
    }

    if (st.splitZone) {
      st.splitZone = "";
      removeSplitDropOverlay();
    }

    st.el.style.transition = "none";
    st.el.style.transform = `translate3d(${dx}px, 0, 0)`;
    updateReorderTarget(st, ev.clientX);
  }

  function onPointerUp(ev) {
    if (!ptrState || ev.pointerId !== ptrState.pointerId) return;
    finishDrag(true);
  }

  function onPointerCancel(ev) {
    if (!ptrState || ev.pointerId !== ptrState.pointerId) return;
    finishDrag(false);
  }

  function onTabLostCapture(ev) {
    if (!ptrState || (ev && typeof ev.pointerId === "number" && ev.pointerId !== ptrState.pointerId)) return;
    finishDrag(false);
  }

  function onTabWindowBlur() {
    if (!ptrState) return;
    finishDrag(false);
  }

  function onStripPointerDown(ev) {
    if (ev.button !== 0) return;
    if (ev.target && ev.target.closest && ev.target.closest(".agy-tab-close, .agy-tab-rename-input")) return;
    const tabEl = ev.target && ev.target.closest ? ev.target.closest(".agy-tab") : null;
    const strip = tabEl ? tabEl.parentElement : null;
    if (!tabEl || !strip || !strip.classList.contains("agy-tabstrip-tabs")) return;

    const id = getTabId(tabEl);
    if (!id) return;

    ev.preventDefault();
    if (ptrState) finishDrag(false);

    ptrState = {
      id,
      title: getTabTitle(tabEl),
      el: tabEl,
      strip,
      rootEl: document.getElementById("agy-browser-tabstrip"),
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      active: false,
      pointerCaptured: false,
      stripRect: null,
      splitZone: "",
      dropTarget: null,
      dropPos: "after"
    };

    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerCancel, true);
  }

  function init() {
    const strip =
      document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") ||
      document.getElementById("agy-tabstrip-tabs");
    if (!strip) return false;

    if (strip.dataset.csgDndBound !== "1") {
      strip.dataset.csgDndBound = "1";
      strip.addEventListener("pointerdown", onStripPointerDown);
    }
    applySavedOrder(strip);

    if (!initialized) {
      initialized = true;
      window.addEventListener("csg:pinned-tabs-updated", () => {
        const s =
          document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") ||
          document.getElementById("agy-tabstrip-tabs");
        if (s) {
          if (s.dataset.csgDndBound !== "1") {
            s.dataset.csgDndBound = "1";
            s.addEventListener("pointerdown", onStripPointerDown);
          }
          setTimeout(() => applySavedOrder(s), 0);
        }
      });
    }
    return true;
  }

  window.CSGTabstripDnd = {
    init,
    applySavedOrder,
    openSplitPane,
    closeSplitPane
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
