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
  const DRAG_THRESHOLD_PX = 5;
  const SPLIT_ORTHO_PX = 56;
  const SPLIT_OUTSIDE_PX = 40;
  const LIL_XAN_ID = "cc2d7e88-3b3b-467b-84ff-d5587c44944c";

  let initialized = false;
  let splitDropOverlayEl = null;
  let lastSplitDropZone = "";
  let ptrState = null;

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
      window.localStorage.setItem("agy.tabStrip.manualOrder.v1", "1");
    } catch {}
    return ordered;
  }

  function applySavedOrder(strip) {
    if (!strip) return;
    const saved = readSavedOrder();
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

  function computeSplitDropZone(ev) {
    const main = document.querySelector("main#agy-home");
    const rect = main ? main.getBoundingClientRect() : { left: 0, width: window.innerWidth || 1280 };
    const x = Number(ev && ev.clientX);
    if (!Number.isFinite(x)) return "right";
    const rel = rect.width > 0 ? (x - rect.left) / rect.width : x / (window.innerWidth || 1280);
    return rel < 0.5 ? "left" : "right";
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
        pill.textContent = zone === "left" ? "Split Left" : "Split Right";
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

  function closeSplitPane() {
    const existing = document.getElementById("csg-split-pane");
    if (existing && existing.parentNode) {
      const wrap = existing.parentNode;
      existing.remove();
      if (wrap && wrap.id === "csg-split-stage") {
        wrap.classList.remove("flex-row-reverse");
      }
    }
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
      .replace(/"/g, "&quot;");
  }

  async function hydrateSplitStream(bodyEl, cid) {
    if (!bodyEl || !cid) return;
    const base =
      (window.CSG_ORCH_BASE && String(window.CSG_ORCH_BASE)) ||
      (window.location && window.location.origin && /cantseegravity\.int\.eli\.gift/i.test(window.location.origin)
        ? "https://cantseegravity.env.int.eli.gift"
        : window.location.origin);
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
            if (parsed && (parsed.text || parsed.role)) turns.push(parsed);
          } catch {}
        }
        if (turns.length >= 20) break;
      }
      if (turns.length === 0) {
        bodyEl.innerHTML = `<div class="p-4 text-xs text-muted-foreground">No turns loaded yet for ${escapeHtml(cid)}.</div>`;
        return;
      }
      bodyEl.innerHTML = turns
        .map((t) => {
          const isUser = String(t.role || "").toLowerCase() === "user";
          const cls = isUser
            ? "ml-auto max-w-[85%] rounded-2xl bg-secondary px-3 py-2 text-sm text-foreground"
            : "w-full text-sm leading-relaxed text-foreground";
          return `<div class="${cls}" style="white-space:pre-wrap;word-break:break-word;">${escapeHtml(t.text || "")}</div>`;
        })
        .join("");
      bodyEl.scrollTop = bodyEl.scrollHeight;
    } catch {
      bodyEl.innerHTML = `<div class="p-4 text-xs text-muted-foreground">Connected split pane (${escapeHtml(cid)}).</div>`;
    }
  }

  function openSplitPane(cid, title, zone) {
    const main = document.querySelector("main#agy-home");
    if (!main || !cid) return null;

    let stage = document.getElementById("csg-split-stage");
    if (!stage) {
      stage = document.createElement("div");
      stage.id = "csg-split-stage";
      stage.className = "flex flex-1 min-w-0 min-h-0 w-full h-full overflow-hidden";
      const primary = document.createElement("div");
      primary.id = "csg-split-primary";
      primary.className = "flex flex-col flex-1 min-w-0 min-h-0 relative";
      while (main.firstChild) {
        primary.appendChild(main.firstChild);
      }
      stage.appendChild(primary);
      main.appendChild(stage);
    }

    stage.classList.toggle("flex-row-reverse", zone === "left");

    let pane = document.getElementById("csg-split-pane");
    if (!pane) {
      pane = document.createElement("section");
      pane.id = "csg-split-pane";
      pane.className = "flex flex-col flex-1 min-w-0 min-h-0 border-l border-border overflow-hidden";
      pane.setAttribute("data-role", "split-conversation-pane");
      stage.appendChild(pane);
    }
    pane.setAttribute("data-conversation-id", cid);
    pane.setAttribute("data-split-zone", zone === "left" ? "left" : "right");

    const label = title || cid;
    pane.innerHTML =
      '<div class="flex items-center justify-between gap-2 px-3 h-10 shrink-0 border-b border-border">' +
      `<span class="truncate text-sm font-medium text-foreground" data-role="split-pane-title">${escapeHtml(label)}</span>` +
      '<button type="button" class="inline-flex items-center justify-center w-7 h-7 rounded-lg text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer" data-role="split-pane-close" aria-label="Close split view" title="Close split view">' +
      '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5"/></svg>' +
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
    window.dispatchEvent(new CustomEvent("csg:split-pane-opened", { detail: { id: cid, title: label, zone } }));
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

    const { el, strip, rootEl, active, splitZone, dropTarget, dropPos } = st;
    if (st.pointerCaptured && typeof el.releasePointerCapture === "function") {
      try {
        el.releasePointerCapture(st.pointerId);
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
      if (dropPos === "before") {
        strip.insertBefore(el, dropTarget);
      } else {
        strip.insertBefore(el, dropTarget.nextSibling);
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
