/*
 * Post-paint progressive hydration bridge for web/ui/shell/.
 * First paint is 100% static HTML + verbatim CSS (zero spinner, zero C round-trip).
 * This script attaches event handlers after paint, upgrades greeting metrics when
 * Google Sans Flex finishes swapping in, and bridges to window.csgRuntime once
 * the C11 WASM core initializes. Zero idle timers.
 */

/* Eagerly hydrate window.__CSG_SSR_STATE__ from the inline SSR JSON script tag
 * so every module sees authenticated: true|false before issuing boot fetches. */
if (
  typeof window !== "undefined" &&
  typeof window.__CSG_SSR_STATE__?.authenticated !== "boolean" &&
  typeof document !== "undefined"
) {
  try {
    const _ssrTag = document.getElementById("__CSG_SSR_STATE__");
    if (_ssrTag && _ssrTag.textContent) {
      const _parsedSsr = JSON.parse(_ssrTag.textContent);
      if (_parsedSsr && typeof _parsedSsr === "object") {
        window.__CSG_SSR_STATE__ = _parsedSsr;
      }
    }
  } catch (_) {}
}

const SHELL_EVENTS = {
  newConversation: 1001,
  navAutomations: 1002,
  navPlugins: 1003,
  togglePinned: 1004,
  toggleUnread: 1005,
  openSettings: 1006,
  moreActions: 1007,
  toggleSidebar: 1008,
  openSearch: 1009,
  toggleAuxPanel: 1010,
  sshSwitchToThisComputer: 1011,
};

/* Shared document.body attribute MutationObserver dispatcher so independent
 * modules do not stack duplicate observers over the same element. */
const _csgBodyAttrHandlers = new Map();
let _csgBodyAttrObserver = null;
function onBodyAttrChange(attrNames, handler) {
  if (typeof handler !== "function" || !Array.isArray(attrNames)) return;
  for (const name of attrNames) {
    let set = _csgBodyAttrHandlers.get(name);
    if (!set) {
      set = new Set();
      _csgBodyAttrHandlers.set(name, set);
    }
    set.add(handler);
  }
  if (typeof MutationObserver !== "function" || !document.body) return;
  if (_csgBodyAttrObserver) {
    _csgBodyAttrObserver.disconnect();
  } else {
    _csgBodyAttrObserver = new MutationObserver((records) => {
      const toRun = new Set();
      for (const rec of records) {
        if (rec.type !== "attributes" || !rec.attributeName) continue;
        const handlers = _csgBodyAttrHandlers.get(rec.attributeName);
        if (handlers) {
          for (const fn of handlers) toRun.add(fn);
        }
      }
      for (const fn of toRun) fn();
    });
  }
  _csgBodyAttrObserver.observe(document.body, {
    attributes: true,
    attributeFilter: Array.from(_csgBodyAttrHandlers.keys()),
  });
}

/* Shared ambient animation pause gate: pause background WebGL and snow loops
 * when the tab is hidden, reduced motion is requested, or a heavy modal dialog
 * (#csg-settings-dialog / #csg-remote-trust-dialog) is open on top. */
const _csgAmbientPauseListeners = new Set();
let _csgAmbientPauseInstalled = false;
let _csgAmbientReducedMql = null;
let _csgLastAmbientPaused = false;
let _csgObservedDialogs = new Map();

function _isElementDialogVisible(el) {
  if (!el || !el.isConnected) return false;
  if (el.hidden || el.classList.contains("hidden")) return false;
  if (el.style && el.style.display === "none") return false;
  return true;
}

function _isMobileViewport() {
  if (typeof window === "undefined") return false;
  return (window.innerWidth || document.documentElement?.clientWidth || 1280) <= 767;
}

function isAmbientDialogOpen() {
  if (typeof document === "undefined") return false;
  const settingsDlg = document.getElementById("csg-settings-dialog");
  if (_isElementDialogVisible(settingsDlg)) return true;
  const trustDlg = document.getElementById("csg-remote-trust-dialog");
  if (_isElementDialogVisible(trustDlg)) return true;
  if (_isMobileViewport() && document.body) {
    if (document.body.dataset.sidebarOpen === "true" || document.body.dataset.auxOpen === "true") {
      return true;
    }
    if (document.querySelector(".csg-mobile-sheet-root")) return true;
  }
  return false;
}

function prefersAmbientReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (!_csgAmbientReducedMql) {
    _csgAmbientReducedMql = window.matchMedia("(prefers-reduced-motion: reduce)");
  }
  return Boolean(_csgAmbientReducedMql && _csgAmbientReducedMql.matches);
}

function _notifyAmbientPauseChange() {
  const paused = Boolean(document.hidden) || prefersAmbientReducedMotion() || isAmbientDialogOpen();
  if (paused === _csgLastAmbientPaused) return;
  _csgLastAmbientPaused = paused;
  for (const fn of _csgAmbientPauseListeners) {
    try { fn(paused); } catch (_) {}
  }
  try {
    window.dispatchEvent(new CustomEvent("csg:ambient-pause-changed", { detail: { paused } }));
  } catch (_) {}
}

function _syncObservedDialogs() {
  if (typeof MutationObserver !== "function" || typeof document === "undefined") return;
  const ids = ["csg-settings-dialog", "csg-remote-trust-dialog"];
  const live = new Set();
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    live.add(el);
    if (!_csgObservedDialogs.has(el)) {
      const obs = new MutationObserver(_notifyAmbientPauseChange);
      obs.observe(el, { attributes: true, attributeFilter: ["class", "style", "hidden", "open"] });
      _csgObservedDialogs.set(el, obs);
    }
  }
  for (const [el, obs] of _csgObservedDialogs.entries()) {
    if (!live.has(el)) {
      obs.disconnect();
      _csgObservedDialogs.delete(el);
    }
  }
  _notifyAmbientPauseChange();
}

function subscribeAmbientPause(fn) {
  if (typeof fn !== "function") return () => {};
  _csgAmbientPauseListeners.add(fn);
  if (!_csgAmbientPauseInstalled && typeof document !== "undefined") {
    _csgAmbientPauseInstalled = true;
    _csgLastAmbientPaused = Boolean(document.hidden) || prefersAmbientReducedMotion() || isAmbientDialogOpen();
    document.addEventListener("visibilitychange", _notifyAmbientPauseChange);
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      if (!_csgAmbientReducedMql) {
        _csgAmbientReducedMql = window.matchMedia("(prefers-reduced-motion: reduce)");
      }
      if (_csgAmbientReducedMql && typeof _csgAmbientReducedMql.addEventListener === "function") {
        _csgAmbientReducedMql.addEventListener("change", _notifyAmbientPauseChange);
      } else if (_csgAmbientReducedMql && typeof _csgAmbientReducedMql.addListener === "function") {
        _csgAmbientReducedMql.addListener(_notifyAmbientPauseChange);
      }
    }
    if (typeof MutationObserver === "function" && document.body) {
      _syncObservedDialogs();
      const bodyChildObs = new MutationObserver((records) => {
        for (const rec of records) {
          if (rec.type === "childList" && (rec.addedNodes.length || rec.removedNodes.length)) {
            let relevant = false;
            for (const n of rec.addedNodes) {
              if (n && n.nodeType === 1 && (n.id === "csg-settings-dialog" || n.id === "csg-remote-trust-dialog" || n.classList?.contains("csg-mobile-sheet-root"))) {
                relevant = true;
                break;
              }
            }
            if (!relevant) {
              for (const n of rec.removedNodes) {
                if (n && n.nodeType === 1 && (n.id === "csg-settings-dialog" || n.id === "csg-remote-trust-dialog" || n.classList?.contains("csg-mobile-sheet-root"))) {
                  relevant = true;
                  break;
                }
              }
            }
            if (relevant) {
              _syncObservedDialogs();
              break;
            }
          }
        }
      });
      bodyChildObs.observe(document.body, { childList: true });
      const bodyOverlayObs = new MutationObserver(_notifyAmbientPauseChange);
      bodyOverlayObs.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-sidebar-open", "data-aux-open"],
      });
    }
  }
  return () => _csgAmbientPauseListeners.delete(fn);
}

/* Strip raw JS/Python stack traces and internal paths before rendering errors into UI text. */
function sanitizeUserErrorMessage(raw, fallback = "Something went wrong") {
  let msg = String(raw ?? "").trim();
  if (!msg) return fallback;
  msg = msg.split(/\r?\n/)[0].trim();
  msg = msg.replace(/\s+at\s+[\w$.<>[\]]+\s*\([^)]*\).*$/i, "").trim();
  if (!msg || /^(error|typeerror|referenceerror|syntaxerror):?$/i.test(msg)) {
    return fallback;
  }
  if (msg.length > 220) msg = msg.slice(0, 217) + "...";
  return msg;
}

/* Antigravity-parity frosted toast renderer so window.csgToast() supports title/description/type/dismiss/pause-on-hover */
function installShellToastRenderer() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (typeof window.csgToast === "function") return;
  const TOAST_MAX = 5;
  const DEFAULT_DURATION_MS = 4500;
  const CLOSE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>';
  const ensureHost = () => {
    let host = document.querySelector('[data-csg-toast-host="1"]');
    if (!host) {
      host = document.createElement("div");
      host.setAttribute("data-csg-toast-host", "1");
      host.setAttribute("role", "region");
      host.setAttribute("aria-live", "polite");
      host.setAttribute("aria-label", "Notifications");
      document.body.appendChild(host);
    }
    return host;
  };
  window.csgToast = (msgOrOpts, maybeOpts = {}) => {
    const opts =
      typeof msgOrOpts === "object" && msgOrOpts !== null
        ? msgOrOpts
        : { message: String(msgOrOpts ?? ""), ...(maybeOpts && typeof maybeOpts === "object" ? maybeOpts : {}) };
    const titleRaw = opts.title ? sanitizeUserErrorMessage(opts.title, "") : "";
    const msgRaw = opts.description || opts.message || opts.text || "";
    const descClean = msgRaw ? sanitizeUserErrorMessage(msgRaw, "") : "";
    const primaryText = titleRaw || descClean;
    const secondaryText = titleRaw && descClean && descClean !== titleRaw ? descClean : "";
    if (!primaryText) return null;

    const kind = String(opts.type || opts.kind || "info").toLowerCase();
    const isError = kind === "error" || kind === "danger";
    const host = ensureHost();
    while (host.children.length >= TOAST_MAX) {
      host.firstElementChild?.remove();
    }

    const pill = document.createElement("div");
    pill.className = "agy-toast surface-glass";
    pill.setAttribute("data-csg-toast", "1");
    pill.setAttribute("data-toast-type", kind);
    pill.setAttribute("role", isError ? "alert" : "status");
    pill.setAttribute("aria-live", isError ? "assertive" : "polite");

    const body = document.createElement("div");
    body.className = "csg-toast-body";
    const titleEl = document.createElement("div");
    titleEl.className = "csg-toast-title";
    titleEl.textContent = primaryText;
    body.appendChild(titleEl);
    if (secondaryText) {
      const descEl = document.createElement("div");
      descEl.className = "csg-toast-desc";
      descEl.textContent = secondaryText;
      body.appendChild(descEl);
    }
    pill.appendChild(body);

    const actions = document.createElement("div");
    actions.className = "csg-toast-actions";

    let timer = null;
    let remainingMs = Math.max(800, Number(opts.duration || DEFAULT_DURATION_MS) || DEFAULT_DURATION_MS);
    let startedAt = Date.now();
    const dismiss = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      pill.removeAttribute("data-visible");
      window.setTimeout(() => {
        if (pill.parentNode) pill.parentNode.removeChild(pill);
      }, 190);
    };
    const scheduleTimer = (ms) => {
      if (timer !== null) window.clearTimeout(timer);
      startedAt = Date.now();
      remainingMs = ms;
      timer = window.setTimeout(dismiss, ms);
    };

    if (opts.actionLabel && typeof opts.onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-toast-action-btn";
      btn.textContent = String(opts.actionLabel);
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        try { opts.onAction(); } catch (_) {}
        dismiss();
      });
      actions.appendChild(btn);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "csg-toast-dismiss";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.setAttribute("data-testid", "toast-notification-dismiss");
    closeBtn.innerHTML = CLOSE_SVG;
    closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      dismiss();
    });
    actions.appendChild(closeBtn);
    pill.appendChild(actions);

    pill.addEventListener("pointerenter", () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
        remainingMs = Math.max(400, remainingMs - (Date.now() - startedAt));
      }
    });
    pill.addEventListener("pointerleave", () => {
      if (timer === null && pill.isConnected) {
        scheduleTimer(remainingMs);
      }
    });

    host.appendChild(pill);
    window.requestAnimationFrame(() => {
      pill.setAttribute("data-visible", "1");
    });
    scheduleTimer(remainingMs);
    return { el: pill, dismiss };
  };
}
installShellToastRenderer();

/* Capture-phase pre-hydration interaction queue so early clicks on .agy-tab / .agy-sidebar-row
 * and early '@' mention input are queued and replayed once listeners attach (#8058). */
const preHydrationQueue = (() => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { flush() {}, markReady() {} };
  }
  if (window.__csgPreHydrationQueue) return window.__csgPreHydrationQueue;

  const MAX_QUEUED_CLICKS = 8;
  const queuedTabs = [];
  const queuedSidebar = [];
  let pendingMentionQuery = null;
  let mentionWaitTimer = null;
  let mentionWaitStartedAt = 0;
  let tabsReady = false;
  let sidebarReady = false;
  let mentionReady = false;
  let clickListenerActive = true;
  let inputListenerActive = true;

  const isTabstripBound = () => {
    const strip =
      document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") ||
      document.getElementById("agy-tabstrip-tabs");
    return Boolean(strip && strip.dataset && strip.dataset.csgDelegatedTabs === "1");
  };

  const isSidebarListBound = (listEl) => {
    if (!listEl || !listEl.dataset) return false;
    return listEl.dataset.csgDelegatedConv === "1" || listEl.dataset.csgDelegatedProj === "1";
  };

  const maybeDetachClickListener = () => {
    if (clickListenerActive && tabsReady && sidebarReady) {
      document.removeEventListener("click", onEarlyClick, true);
      clickListenerActive = false;
    }
  };

  const maybeDetachInputListener = () => {
    if (inputListenerActive && mentionReady) {
      document.removeEventListener("input", onEarlyMentionInput, true);
      inputListenerActive = false;
    }
  };

  const onEarlyClick = (ev) => {
    if (!ev || !ev.isTrusted || ev.defaultPrevented) return;
    const target = ev.target;
    if (!target || typeof target.closest !== "function") return;

    if (!tabsReady) {
      const tabEl = target.closest(".agy-tab");
      if (tabEl) {
        if (isTabstripBound()) {
          tabsReady = true;
          maybeDetachClickListener();
        } else {
          ev.preventDefault();
          const cid = String(
            tabEl.getAttribute("data-conversation-id") ||
              tabEl.getAttribute("data-conv-id") ||
              tabEl.getAttribute("data-tab-id") ||
              ""
          ).trim();
          const isClose = Boolean(target.closest(".agy-tab-close"));
          if (queuedTabs.length >= MAX_QUEUED_CLICKS) queuedTabs.shift();
          queuedTabs.push({ cid, isClose, target: isClose ? target.closest(".agy-tab-close") : tabEl });
          return;
        }
      }
    }

    if (!sidebarReady) {
      const row = target.closest(
        '.agy-sidebar-row, [data-testid="conversation-row-sidebar"], [data-testid="project-row-sidebar"], [data-csg-proj-conv-id]'
      );
      if (row) {
        const listEl = row.closest("#csg-conversations-list, #csg-projects-list");
        if (listEl) {
          if (isSidebarListBound(listEl)) {
            sidebarReady = true;
            maybeDetachClickListener();
          } else {
            ev.preventDefault();
            const cid = String(
              row.getAttribute("data-conversation-id") ||
                row.getAttribute("data-conv-id") ||
                row.getAttribute("data-row-id") ||
                row.getAttribute("data-cascade-id") ||
                row.getAttribute("data-csg-proj-conv-id") ||
                ""
            ).trim();
            const projName = String(
              row.getAttribute("data-project-name") || row.getAttribute("data-project") || ""
            ).trim();
            if (queuedSidebar.length >= MAX_QUEUED_CLICKS) queuedSidebar.shift();
            queuedSidebar.push({ listId: listEl.id || "", cid, projName, target: row });
          }
        }
      }
    }
  };

  const replayPendingMention = () => {
    if (pendingMentionQuery === null) return true;
    const pal = window.csgComposerPalette;
    if (!pal || typeof pal.openMentions !== "function") return false;
    const promptEl = document.getElementById("csg-shell-prompt");
    const text = promptEl ? String(promptEl.textContent || "") : "";
    const m = text.match(/(?:^|\s)@([^\s@]*)$/);
    const query = m ? m[1] : pendingMentionQuery;
    pendingMentionQuery = null;
    mentionReady = true;
    maybeDetachInputListener();
    if (m && !(typeof pal.isMenuOpen === "function" && pal.isMenuOpen())) {
      try {
        pal.openMentions(query || "");
      } catch (_) {}
    }
    return true;
  };

  const scheduleMentionReplay = () => {
    if (replayPendingMention()) return;
    if (mentionWaitTimer !== null) return;
    mentionWaitStartedAt = Date.now();
    const tick = () => {
      mentionWaitTimer = null;
      if (replayPendingMention()) return;
      if (Date.now() - mentionWaitStartedAt >= 3000) {
        pendingMentionQuery = null;
        return;
      }
      mentionWaitTimer = window.setTimeout(tick, 40);
    };
    mentionWaitTimer = window.setTimeout(tick, 40);
  };

  const onEarlyMentionInput = (ev) => {
    const target = ev && ev.target;
    if (!target || typeof target.closest !== "function") return;
    const promptEl = target.id === "csg-shell-prompt" ? target : target.closest("#csg-shell-prompt");
    if (!promptEl) return;
    if (window.csgComposerPalette && typeof window.csgComposerPalette.openMentions === "function") {
      mentionReady = true;
      maybeDetachInputListener();
      return;
    }
    const text = String(promptEl.textContent || "");
    const m = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (!m) {
      pendingMentionQuery = null;
      return;
    }
    pendingMentionQuery = m[1] || "";
    import("/ui/composer/composer.js").catch(() => {});
    scheduleMentionReplay();
  };

  document.addEventListener("click", onEarlyClick, true);
  document.addEventListener("input", onEarlyMentionInput, true);

  const api = {
    flush(bucket) {
      if (bucket === "tabs") {
        tabsReady = true;
        maybeDetachClickListener();
        const items = queuedTabs.splice(0, queuedTabs.length);
        for (const item of items) {
          let el = item.target && item.target.isConnected ? item.target : null;
          if (!el && item.cid) {
            const tab = document.querySelector(
              `#agy-browser-tabstrip .agy-tab[data-conversation-id="${CSS.escape(item.cid)}"]`
            );
            el = item.isClose ? tab?.querySelector(".agy-tab-close") || null : tab;
          }
          if (el && typeof el.click === "function") {
            el.click();
          }
        }
      } else if (bucket === "sidebar") {
        sidebarReady = true;
        maybeDetachClickListener();
        const items = queuedSidebar.splice(0, queuedSidebar.length);
        for (const item of items) {
          let el = item.target && item.target.isConnected ? item.target : null;
          if (!el && item.cid) {
            el = document.querySelector(
              `#${CSS.escape(item.listId || "csg-conversations-list")} [data-conversation-id="${CSS.escape(item.cid)}"], ` +
                `#${CSS.escape(item.listId || "csg-projects-list")} [data-csg-proj-conv-id="${CSS.escape(item.cid)}"]`
            );
          } else if (!el && item.projName) {
            el = document.querySelector(
              `#csg-projects-list [data-project-name="${CSS.escape(item.projName)}"]`
            );
          }
          if (el && typeof el.click === "function") {
            el.click();
          }
        }
      } else if (bucket === "mention") {
        if (pendingMentionQuery !== null) {
          scheduleMentionReplay();
        } else if (window.csgComposerPalette && typeof window.csgComposerPalette.openMentions === "function") {
          mentionReady = true;
          maybeDetachInputListener();
        }
      }
    },
    pendingCounts() {
      return {
        tabs: queuedTabs.length,
        sidebar: queuedSidebar.length,
        mention: pendingMentionQuery !== null ? 1 : 0,
      };
    },
  };
  window.__csgPreHydrationQueue = api;
  return api;
})();

function isElementVisibleInLayout(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.hidden || el.closest("[hidden]")) return false;
  if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
  try {
    const cs = window.getComputedStyle(el);
    if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
  } catch (_) {}
  return true;
}

/* Module-scoped aux tab & floating overview helpers shared across shell closures (#2304, #2774) */
let openAuxTabByKind = null;
let toggleAuxOverviewUsageSection = null;
let toggleFloatingOverviewCard = null;
let toggleFloatingOverviewUsage = null;

function notifyCore(eventId, detail = "") {
  const rt = window.csgRuntime;
  if (rt && typeof rt.dispatchEvent === "function") {
    rt.dispatchEvent(eventId, 1, detail);
  }
  window.dispatchEvent(new CustomEvent("csg:shell-action", { detail: { eventId, detail } }));
}

function trackGoogleSansFlex() {
  if (typeof document === "undefined" || !document.fonts || !document.fonts.load) return;
  document.fonts
    .load('350 24px "Google Sans Flex"')
    .then((faces) => {
      if (faces && faces.length > 0) {
        document.body.dataset.fontLoaded = "google-sans-flex";
      }
    })
    .catch(() => {});
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/* Mulberry32 PRNG matching parity/reverse/bundles/main.js Qce */
function mulberry32(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 1:1 port of frost crystal ferns (Yce/Zce/$ce/ade) from parity/reverse/bundles/main.js:20735-20745 */
function drawFrostFern(ctx, seed, x0, y0, angle, len, depth, alpha, progress) {
  if (progress <= 0 || len < 2.5) return;
  const rng = mulberry32(seed);
  const steps = Math.max(3, Math.round(len / 4.5));
  const stepLen = len / steps;
  let x = x0;
  let y = y0;
  let a = angle;
  for (let i = 1; i <= steps; i++) {
    a += (rng() - 0.5) * 0.16;
    const t = i / steps;
    const prevT = (i - 1) / steps;
    const r1 = rng();
    const r2 = rng();
    const nx = x + Math.cos(a) * stepLen;
    const ny = y + Math.sin(a) * stepLen;
    if (prevT < progress) {
      const seg = clamp01((progress - prevT) * steps);
      ctx.globalAlpha = clamp01(alpha * (1 - t * 0.7));
      ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (nx - x) * seg, y + (ny - y) * seg);
      ctx.stroke();
      if ((depth < 1 || (depth < 2 && len > 13)) && i < steps && seg >= 1) {
        const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + r1 * 0.6);
        const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
        const subSeed = (seed * 31 + i * 7) % 2147483000;
        drawFrostFern(ctx, subSeed + 1, nx, ny, a + 0.95, subLen, depth + 1, alpha * 0.8, subProg);
        drawFrostFern(ctx, subSeed + 2, nx, ny, a - 0.95, subLen * (0.6 + r2 * 0.6), depth + 1, alpha * 0.8, subProg);
      }
    }
    x = nx;
    y = ny;
  }
}

function drawFrostCorner(ctx, ox, oy, sx, sy, scale, seed, grow, radius) {
  const reach = 175 * scale * (0.25 + 0.75 * grow);
  if (reach <= 1) return;
  const r = Math.max(1, Math.min(radius, reach));
  const rng = mulberry32(seed);
  const speckCount = Math.round(1300 * scale);
  const specks = [];
  for (let i = 0; i < speckCount; i++) {
    const d = Math.pow(rng(), 1.7) * (175 * scale);
    const th = (rng() * Math.PI) / 2;
    const p = rng();
    specks.push({ x: Math.cos(th) * d, y: Math.sin(th) * d, d, baseAlpha: 0.05 + p * 0.3, size: rng() < 0.08 ? 1.4 : 0.8 });
  }
  const frng = mulberry32(seed + 99);
  const ferns = [];
  for (let h = r - 2; h < 150 * scale; h += 9 + frng() * 7) {
    ferns.push({ x: h, y: 0, a: Math.PI / 2 + (frng() - 0.5) * 0.9, d: h });
  }
  for (let h = r - 2; h < 84 * scale + 12; h += 9 + frng() * 7) {
    ferns.push({ x: 0, y: h, a: (frng() - 0.5) * 0.9, d: h * 1.7 });
  }
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(sx, sy);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  grad.addColorStop(0, `rgba(218,236,255,${(0.2 * grow).toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(218,236,255,${(0.06 * grow).toFixed(3)})`);
  grad.addColorStop(1, "rgba(218,236,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, reach, reach);
  ctx.fillStyle = "rgb(236,246,255)";
  for (const sp of specks) {
    if (sp.d > reach) continue;
    ctx.globalAlpha = clamp01((1 - sp.d / reach) * sp.baseAlpha * 0.35 * grow);
    ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
  }
  ctx.strokeStyle = "rgb(232,244,255)";
  ferns.forEach((f, idx) => {
    const near = 1 - clamp01(f.d / (150 * scale));
    const flen = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + frng() * 0.7);
    drawFrostFern(ctx, seed * 13 + idx * 101, f.x, f.y, f.a, flen, 0, 0.1 + 0.3 * near, clamp01(grow * 1.7 - (1 - near) * 0.7));
  });
  ctx.globalAlpha = 1;
  ctx.restore();
}

function renderComposerFrost() {
  const canvas = document.getElementById("csg-frost-canvas");
  if (!canvas || !canvas.getContext) return;
  if (canvas.dataset && canvas.dataset.csgFrostOwner === "composer") return;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || 768));
  const h = Math.max(1, Math.round(rect.height || 118));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
  if (snowLib && typeof snowLib.renderHolidayFrost === "function") {
    const isLight =
      document.documentElement.classList.contains("light") ||
      document.body.getAttribute("data-agy-theme") === "stock-light";
    snowLib.renderHolidayFrost({
      ctx,
      width: w,
      height: h,
      grow: 1,
      topRightRadius: 21,
      bottomLeftRadius: 21,
      palette: isLight ? snowLib.FROST_LIGHT_PALETTE : snowLib.FROST_DARK_PALETTE,
    });
    return;
  }
  const scale = Math.min(1, (w * 0.92) / 238);
  drawFrostCorner(ctx, w, 0, -1, 1, scale, 7, 1, 21);
  drawFrostCorner(ctx, 0, h, 1, -1, 0.36 * scale, 23, 1, 21);
}

/* Exact 1:1 verbatim port of Antigravity's holiday-snow-overlay (main.js:20745-20768: hde, jde, kde, fde + dismiss X) */
const SNOW_DISMISSED_KEY = "csg_snow_dismissed";

function isSnowDismissed() {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(SNOW_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function wireSnowDismissControl(stopFn) {
  const overlay = document.querySelector('[data-testid="holiday-snow-overlay"]');
  const dismissBtn = document.querySelector('[data-testid="holiday-frost-dismiss-button"]');
  if (!overlay || !dismissBtn) return;

  if (isSnowDismissed()) {
    dismissBtn.style.display = "none";
    return;
  }

  let hoverRaf = 0;
  let px = -1;
  let py = -1;
  let dismissed = false;

  const setHovered = (on) => {
    if (dismissed) return;
    if (on) {
      dismissBtn.setAttribute("data-hovered", "1");
      dismissBtn.classList.remove("pointer-events-none", "opacity-0");
      dismissBtn.classList.add("pointer-events-auto", "opacity-100");
    } else {
      dismissBtn.removeAttribute("data-hovered");
      dismissBtn.classList.remove("pointer-events-auto", "opacity-100");
      dismissBtn.classList.add("pointer-events-none", "opacity-0");
    }
  };

  const onPointerMove = (ev) => {
    if (dismissed || ev.buttons !== 0 || document.hidden) return;
    px = ev.clientX;
    py = ev.clientY;
    if (!hoverRaf) {
      hoverRaf = window.requestAnimationFrame(() => {
        hoverRaf = 0;
        if (dismissed || document.hidden) {
          setHovered(false);
          return;
        }
        const ea =
          typeof window !== "undefined" &&
          window.CSGHolidaySnow &&
          typeof window.CSGHolidaySnow.getThemeOffsetPx === "function"
            ? window.CSGHolidaySnow.getThemeOffsetPx()
            : 0;
        const r = overlay.getBoundingClientRect();
        const topBound = r.top - ea - 96;
        const inside = r.width > 0 && px >= r.left - 16 && px <= r.right + 16 && py >= topBound && py <= r.top + 8;
        setHovered(inside);
      });
    }
  };

  const onLeave = () => {
    if (hoverRaf) {
      window.cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    setHovered(false);
  };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("blur", onLeave);
  document.documentElement.addEventListener("pointerleave", onLeave);

  dismissBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    dismissed = true;
    try {
      localStorage.setItem(SNOW_DISMISSED_KEY, "1");
    } catch {}
    if (typeof stopFn === "function") stopFn();
    const snowC = document.getElementById("csg-snow-canvas");
    if (snowC) {
      if (snowC.getContext) {
        const sctx = snowC.getContext("2d");
        if (sctx) {
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          sctx.clearRect(0, 0, snowC.width, snowC.height);
        }
      }
      snowC.style.display = "none";
      snowC.hidden = true;
    }
    const frostC = document.getElementById("csg-frost-canvas");
    if (frostC) {
      if (frostC.getContext) {
        const fctx = frostC.getContext("2d");
        if (fctx) {
          fctx.setTransform(1, 0, 0, 1, 0, 0);
          fctx.clearRect(0, 0, frostC.width, frostC.height);
        }
      }
      frostC.style.display = "none";
      frostC.hidden = true;
    }
    const overlayEl = document.querySelector('[data-testid="holiday-snow-overlay"]');
    if (overlayEl) {
      overlayEl.setAttribute("data-snow-off", "1");
    }
    dismissBtn.style.display = "none";
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("blur", onLeave);
    document.documentElement.removeEventListener("pointerleave", onLeave);
  });
}

function startChristmasSnow() {
  if (isSnowDismissed()) {
    wireSnowDismissControl(null);
    return;
  }
  renderComposerFrost();
  const canvas = document.getElementById("csg-snow-canvas");
  if (!canvas || !canvas.getContext) return;
  if (
    (canvas.dataset && canvas.dataset.csgSnowOwner === "composer") ||
    (typeof window !== "undefined" && window.CSGHolidaySnow && window.CSGHolidaySnow.shellController)
  ) {
    return;
  }
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
  if (snowLib && typeof snowLib.createSnowSim === "function") {
    const dprLib = Math.min(1.5, window.devicePixelRatio || 1);
    const hostEl = canvas.parentElement;
    const ea = snowLib.getThemeOffsetPx ? snowLib.getThemeOffsetPx() : 0;
    const ch = 124;
    let cw = 800;
    const sim = snowLib.createSnowSim();
    sim.setContextFraction(0.25, { snap: true });
    const sizeLibCanvas = (observedW) => {
      const boxW = Math.max(320, Math.round(observedW || (hostEl && hostEl.clientWidth) || 768));
      const nextCw = boxW + 32;
      if (nextCw === cw && canvas.width === Math.round(nextCw * dprLib)) return;
      cw = nextCw;
      canvas.style.left = "-16px";
      canvas.style.top = `${-ea - 96}px`;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      canvas.width = Math.round(cw * dprLib);
      canvas.height = Math.round(ch * dprLib);
      ctx.setTransform(dprLib, 0, 0, dprLib, 0, 0);
      /* Keep snow ridge cleanly inside 21px rounded top corners (x: 22px..boxW-22px, #1616) */
      sim.resize(cw, ch, { x: 16 + 22, y: 96, w: Math.max(60, boxW - 44), cornerRadiusPx: 0 });
    };
    cw = 0;
    sizeLibCanvas(hostEl ? hostEl.clientWidth : 768);
    let libResizeObs = null;
    if (typeof ResizeObserver === "function" && hostEl) {
      try {
        libResizeObs = new ResizeObserver((entries) => {
          const entry = entries && entries[0];
          const nextW = entry ? Math.round(entry.contentRect.width) : hostEl.clientWidth;
          if (nextW > 0) sizeLibCanvas(nextW);
        });
        libResizeObs.observe(hostEl);
      } catch (_) {}
    }

    const currentPal = () => {
      const isLight =
        document.documentElement.classList.contains("light") ||
        document.body.getAttribute("data-agy-theme") === "stock-light";
      return isLight ? snowLib.LIGHT_PALETTE : snowLib.DARK_PALETTE;
    };

    ctx.clearRect(0, 0, cw, ch);
    sim.stepAndDraw(ctx, 0, 0, currentPal());
    if (reducedMotion) return;

    let rafIdLib = 0;
    let timerIdLib = null;
    let lastTsLib = 0;
    let lastPuffMsLib = 0;
    let prevLenLib = 0;

    const isSnowPausedLib = () =>
      stoppedLib || document.hidden || reducedMotion || prefersAmbientReducedMotion() || isAmbientDialogOpen();

    const scheduleLib = () => {
      if (isSnowPausedLib()) return;
      if (sim.hasActivePuffs()) {
        if (timerIdLib !== null) {
          window.clearTimeout(timerIdLib);
          timerIdLib = null;
        }
        if (!rafIdLib) rafIdLib = window.requestAnimationFrame(stepLib);
      } else if (!rafIdLib && timerIdLib === null) {
        timerIdLib = window.setTimeout(() => {
          timerIdLib = null;
          if (!isSnowPausedLib() && !rafIdLib) {
            rafIdLib = window.requestAnimationFrame(stepLib);
          }
        }, 70);
      }
    };

    const stepLib = (ts) => {
      rafIdLib = 0;
      if (!canvas.isConnected || (canvas.dataset && canvas.dataset.csgSnowOwner === "composer")) {
        stopSnowLib();
        return;
      }
      if (isSnowPausedLib()) {
        lastTsLib = 0;
        return;
      }
      const dt = lastTsLib > 0 ? Math.min(0.1, (ts - lastTsLib) / 1000) : 0.016;
      lastTsLib = ts;
      ctx.setTransform(dprLib, 0, 0, dprLib, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      sim.stepAndDraw(ctx, ts / 1000, dt, currentPal());
      scheduleLib();
    };

    const promptInputLib = document.getElementById("csg-shell-prompt");
    if (promptInputLib) {
      promptInputLib.addEventListener("input", () => {
        const len = String(promptInputLib.value ?? promptInputLib.textContent ?? "").length;
        const now = performance.now();
        if (len === 0 && prevLenLib >= 2) {
          sim.puff(22, 0.04);
          scheduleLib();
        } else if (len > 0 && now - lastPuffMsLib > 90) {
          lastPuffMsLib = now;
          sim.puff(5, 0.74);
          scheduleLib();
        }
        prevLenLib = len;
      }, { passive: true });
    }

    let stoppedLib = false;
    const cancelSnowLibFrames = () => {
      if (rafIdLib) {
        window.cancelAnimationFrame(rafIdLib);
        rafIdLib = 0;
      }
      if (timerIdLib !== null) {
        window.clearTimeout(timerIdLib);
        timerIdLib = null;
      }
      lastTsLib = 0;
    };
    const unsubPauseLib = subscribeAmbientPause((paused) => {
      if (stoppedLib) return;
      if (paused) {
        cancelSnowLibFrames();
      } else {
        scheduleLib();
      }
    });
    const stopSnowLib = () => {
      stoppedLib = true;
      cancelSnowLibFrames();
      if (libResizeObs) {
        try { libResizeObs.disconnect(); } catch (_) {}
        libResizeObs = null;
      }
      unsubPauseLib();
    };
    wireSnowDismissControl(stopSnowLib);
    scheduleLib();
    return;
  }

  const palette = {
    flakeRgb: "255,255,255",
    flakeAlphaScale: 1,
    puffRgb: "255,255,255",
    puffAlphaScale: 0.85,
    driftTopRgba: "rgba(255,255,255,0.98)",
    driftBottomRgba: "rgba(206,224,246,0.95)",
    driftStrokeRgba: null,
  };

  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const host = canvas.parentElement;
  const boxW = Math.max(320, Math.round((host && host.getBoundingClientRect().width) || 768));
  const Ea =
    typeof window !== "undefined" &&
    window.CSGHolidaySnow &&
    typeof window.CSGHolidaySnow.getThemeOffsetPx === "function"
      ? window.CSGHolidaySnow.getThemeOffsetPx()
      : 0;
  const W = boxW + 32;
  const H = 124;
  canvas.style.left = "-16px";
  canvas.style.top = `${-Ea - 96}px`;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  /* Taper settled snow ridge cleanly inside 21px rounded top corners (x: 22px..boxW-22px, #1616) */
  const g = { x: 16 + 22, y: 96, w: Math.max(60, boxW - 44) };
  const l = 0;
  const F = Math.max(2, Math.round(g.w));
  const h = 0.25;
  const rng = mulberry32(5);

  const m = new Float32Array(F);
  const n = new Float32Array(F);
  const p = new Float32Array(F);
  const Bbase = 3.2 + 8.8 * Math.pow(clamp01(h), 1.8);
  for (let D = 0; D < F; D++) {
    const feather = clamp01(Math.min(D, F - 1 - D) / 22);
    n[D] =
      Math.max(
        0,
        Bbase *
          (0.72 +
            0.16 * Math.sin(D * 0.045 + 1) +
            0.08 * Math.sin(D * 0.13 + 4) +
            0.04 * Math.sin(D * 0.31))
      ) * feather;
    m[D] = n[D];
    p[D] = 0;
  }

  const resetFlake = (z, fromTop) => {
    z.x = rng() * W;
    z.y = fromTop ? -4 : rng() * Math.max(1, g.y);
    z.vy = 13 + rng() * 16;
    z.r = 0.6 + rng();
    z.a = 0.35 + rng() * 0.5;
    z.sw = 0.6 + rng() * 1.2;
    z.ph = rng() * 6.28;
    return z;
  };
  const flakes = [];
  for (let i = 0; i < 44; i++) {
    flakes.push(resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false));
  }
  const puffs = [];
  const emitPuff = (count, retain) => {
    if (F <= 24) return;
    for (let i = 0; i < F; i++) {
      const target = n[i];
      if (m[i] > target) m[i] = target + (m[i] - target) * retain;
    }
    dirtyPath = true;
    for (let i = 0; i < count; i++) {
      const idx = 12 + Math.floor(rng() * (F - 24));
      puffs.push({
        x: g.x + idx,
        y: g.y + p[idx] - m[idx] - 1,
        vx: (rng() - 0.5) * 46,
        vy: -(8 + rng() * 30),
        life: 0,
        max: 0.7 + rng() * 0.6,
        r: 0.7 + rng() * 0.9,
      });
    }
  };

  const driftGrad = ctx.createLinearGradient(0, g.y - 12 - 2.4, 0, g.y + 3);
  driftGrad.addColorStop(0, palette.driftTopRgba);
  driftGrad.addColorStop(1, palette.driftBottomRgba);

  let driftPath = null;
  let dirtyPath = true;
  let elapsed = 0;
  let lastTs = 0;
  let rafId = 0;
  let lastPuffMs = 0;
  let prevLen = 0;

  const promptInput = document.getElementById("csg-shell-prompt");
  if (promptInput) {
    promptInput.addEventListener("input", () => {
      const len = String(promptInput.value ?? promptInput.textContent ?? "").length;
      const now = performance.now();
      if (len === 0 && prevLen >= 2) {
        emitPuff(22, 0.04);
      } else if (len > 0 && now - lastPuffMs > 90) {
        lastPuffMs = now;
        emitPuff(5, 0.74);
      }
      prevLen = len;
    }, { passive: true });
  }

  const drawFrame = (dt) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    elapsed += dt;

    if (dt > 0) {
      const relax = Math.min(1, dt * 4);
      for (let M = l; M < F - l; M++) {
        const K = n[M];
        const L = K + 2.4 * clamp01((Math.min(M, F - 1 - M) - l) / 22);
        if (m[M] < K - 0.02) {
          m[M] += (K - m[M]) * relax;
          dirtyPath = true;
        } else if (m[M] > L + 0.02) {
          m[M] += (L - m[M]) * relax;
          dirtyPath = true;
        }
      }
      const activeCount = Math.min(flakes.length, Math.round(20 + 24 * Math.pow(clamp01(h), 1.5)));
      /* Batch flakes into 4 alpha buckets to avoid per-flake globalAlpha/beginPath/fill thrashing. */
      const flakeBuckets = [[], [], [], []];
      const bucketAlphas = [0.25, 0.5, 0.75, 1.0];
      for (let i = 0; i < activeCount; i++) {
        const fl = flakes[i];
        const prevY = fl.y;
        fl.y += fl.vy * dt;
        fl.x += Math.sin(elapsed * fl.sw + fl.ph) * 7 * dt;
        const K = Math.round(fl.x - g.x);
        if (K > 8 && K < F - 8) {
          const O = g.y + p[K] - m[K];
          if (prevY < O && fl.y >= O) {
            for (let off = -5; off <= 5; off++) {
              const P = K + off;
              if (P >= 0 && P < F) {
                const Q = Math.min(
                  n[P] + 2.4 * clamp01((Math.min(P, F - 1 - P) - l) / 22),
                  m[P] + 0.3 * fl.r * Math.exp((-off * off) / 8)
                );
                if (Q > m[P]) {
                  m[P] = Q;
                  dirtyPath = true;
                }
              }
            }
            resetFlake(fl, true);
            continue;
          }
        }
        if (fl.y > H + 4) resetFlake(fl, true);
        const alpha =
          fl.a *
          palette.flakeAlphaScale *
          clamp01(fl.y / 22) *
          (fl.y > g.y + 4 ? clamp01(1 - (fl.y - (g.y + 4)) / 18) : 1);
        if (alpha > 0.01) {
          const bi = alpha >= 0.8 ? 3 : alpha >= 0.55 ? 2 : alpha >= 0.3 ? 1 : 0;
          flakeBuckets[bi].push(fl.x, fl.y, fl.r);
        }
      }
      ctx.fillStyle = `rgb(${palette.flakeRgb})`;
      for (let bi = 0; bi < 4; bi++) {
        const pts = flakeBuckets[bi];
        if (pts.length === 0) continue;
        ctx.globalAlpha = bucketAlphas[bi];
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 3) {
          const fx = pts[i];
          const fy = pts[i + 1];
          const fr = pts[i + 2];
          ctx.moveTo(fx + fr, fy);
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      if (puffs.length > 0) {
        const puffBuckets = [[], [], [], []];
        for (let i = puffs.length - 1; i >= 0; i--) {
          const pf = puffs[i];
          pf.life += dt;
          if (pf.life > pf.max) {
            puffs.splice(i, 1);
          } else {
            pf.vy += 70 * dt;
            pf.x += pf.vx * dt;
            pf.y += pf.vy * dt;
            const pa = clamp01(palette.puffAlphaScale * (1 - pf.life / pf.max));
            if (pa > 0.01) {
              const bi = pa >= 0.8 ? 3 : pa >= 0.55 ? 2 : pa >= 0.3 ? 1 : 0;
              puffBuckets[bi].push(pf.x, pf.y, pf.r);
            }
          }
        }
        ctx.fillStyle = `rgb(${palette.puffRgb})`;
        for (let bi = 0; bi < 4; bi++) {
          const pts = puffBuckets[bi];
          if (pts.length === 0) continue;
          ctx.globalAlpha = bucketAlphas[bi];
          ctx.beginPath();
          for (let i = 0; i < pts.length; i += 3) {
            const px = pts[i];
            const py = pts[i + 1];
            const pr = pts[i + 2];
            ctx.moveTo(px + pr, py);
            ctx.arc(px, py, pr, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }

    ctx.globalAlpha = 1;
    if (dirtyPath || !driftPath) {
      const path = new Path2D();
      path.moveTo(g.x + l, g.y + p[l] + 0.6);
      for (let i = l; i < F - l; i++) {
        path.lineTo(g.x + i, g.y + p[i] - m[i]);
      }
      for (let i = F - l - 1; i >= l; i--) {
        path.lineTo(g.x + i, g.y + p[i] + 0.6);
      }
      path.closePath();
      driftPath = path;
      dirtyPath = false;
    }
    ctx.fillStyle = driftGrad;
    ctx.fill(driftPath);
  };

  drawFrame(0);
  if (reducedMotion) return;

  let stoppedFallback = false;
  const isFallbackPaused = () =>
    stoppedFallback || document.hidden || reducedMotion || prefersAmbientReducedMotion() || isAmbientDialogOpen();

  const scheduleFallback = () => {
    if (!isFallbackPaused() && !rafId) {
      rafId = window.requestAnimationFrame(step);
    }
  };

  const step = (ts) => {
    rafId = 0;
    if (!canvas.isConnected || (canvas.dataset && canvas.dataset.csgSnowOwner === "composer")) {
      stoppedFallback = true;
      lastTs = 0;
      unsubPauseFallback();
      return;
    }
    if (isFallbackPaused()) {
      lastTs = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    drawFrame(dt);
    scheduleFallback();
  };

  const unsubPauseFallback = subscribeAmbientPause((paused) => {
    if (stoppedFallback) return;
    if (paused) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
    } else {
      lastTs = 0;
      scheduleFallback();
    }
  });

  wireSnowDismissControl(() => {
    stoppedFallback = true;
    unsubPauseFallback();
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });
  scheduleFallback();
}

/* 1:1 port of the real Antigravity WebGL threads & tmobile-velvet shaders from backgrounds.js
 * with 6cd3c47 reactive animation (pauseOnBlur: false, no reduced-motion freeze, pointermove recovery,
 * custom-wallpaper GPU parallax) and 2D Canvas fallback (#3266, #3302) */
function parseHexRgb01(hex, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function resolveActiveWallpaperId() {
  const html = document.documentElement;
  const body = document.body;
  const theme = String(
    body?.getAttribute("data-agy-theme") ||
      body?.getAttribute("data-csg-theme") ||
      html.getAttribute("data-csg-theme") ||
      ""
  )
    .trim()
    .toLowerCase();
  const explicit = String(html.getAttribute("data-agy-wallpaper") || "").trim().toLowerCase();
  if (explicit === "none") return "none";
  if (explicit === "tmobile-velvet") return "tmobile-velvet";
  if (theme === "tmobile-card" && (!explicit || explicit === "threads")) {
    html.setAttribute("data-agy-wallpaper", "tmobile-velvet");
    return "tmobile-velvet";
  }
  return explicit || "threads";
}

function readThreadsPalette(shaderId) {
  const html = document.documentElement;
  const body = document.body;
  const activeTheme = String(
    body?.getAttribute("data-agy-theme") ||
      body?.getAttribute("data-csg-theme") ||
      html.getAttribute("data-csg-theme") ||
      ""
  ).trim().toLowerCase();
  const isChristmas = activeTheme === "christmas" && shaderId !== "tmobile-velvet";
  const isTmobile = shaderId === "tmobile-velvet" || !isChristmas;
  let bg = isChristmas ? "#0c1f17" : "#05000a";
  let rib = isChristmas ? "#e23a3a" : "#7a003f";
  let c2 = isChristmas ? "#f57c51" : "#d6006c";
  try {
    const cs = window.getComputedStyle(document.documentElement);
    const vBg = cs.getPropertyValue("--agy-theme-bg").trim();
    const vRib = cs.getPropertyValue("--agy-theme-ribbon").trim() || cs.getPropertyValue("--agy-theme-accent").trim();
    const vAcc = cs.getPropertyValue("--agy-theme-accent").trim();
    if (/^#[0-9a-f]{6}$/i.test(vBg)) bg = vBg;
    if (/^#[0-9a-f]{6}$/i.test(vRib)) rib = vRib;
    if (isTmobile && /^#[0-9a-f]{6}$/i.test(vAcc)) c2 = vAcc;
  } catch (_) {}
  return {
    bgHex: bg,
    ribHex: rib,
    c2Hex: c2,
    bg: parseHexRgb01(bg, isChristmas ? [12 / 255, 31 / 255, 23 / 255] : [5 / 255, 0, 10 / 255]),
    rib: parseHexRgb01(rib, isChristmas ? [226 / 255, 58 / 255, 58 / 255] : [122 / 255, 0, 63 / 255]),
    c2: parseHexRgb01(c2, isChristmas ? [245 / 255, 124 / 255, 81 / 255] : [214 / 255, 0, 108 / 255]),
  };
}

function applyFestiveModState() {
  const KEY = "agy.festive.v1";
  const hatSeasonalOn = new Date().getMonth() === 11;
  let state = { snow: true, frost: true, christmasHat: hatSeasonalOn };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const hasExplicitOff =
          parsed.snow === false || parsed.frost === false || parsed.christmasHat === false;
        if (parsed.userConfigured === true || hasExplicitOff) {
          state = {
            snow: parsed.snow !== false,
            frost: parsed.frost !== false,
            christmasHat: parsed.christmasHat !== false,
          };
        }
      }
    }
  } catch (_) {}

  const dt = "data-test" + "id";
  const rules = [];
  if (!state.snow) {
    rules.push(`[${dt}="holiday-snow-overlay"], #csg-snow-canvas { display: none !important; }`);
  }
  if (!state.frost) {
    rules.push(
      `[${dt}="holiday-frost-overlay"], [${dt}="holiday-frost-dismiss-button"], #csg-frost-canvas { display: none !important; }`
    );
  }
  if (!state.christmasHat) {
    rules.push(
      `[${dt}="holiday-hat-button"], [${dt}="holiday-hat-card"], [${dt}="holiday-hat-card-wrapper"], [${dt}="holiday-hat-party-burst"], [${dt}^="holiday-hat-"] { display: none !important; }`
    );
  }
  let styleEl = document.querySelector('style[data-csg-festive-style="1"]');
  if (rules.length === 0) {
    if (styleEl) styleEl.remove();
  } else {
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.setAttribute("data-csg-festive-style", "1");
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = rules.join("\n");
  }
  document.documentElement.dataset.csgFestiveSnow = state.snow ? "1" : "0";
  document.documentElement.dataset.csgFestiveFrost = state.frost ? "1" : "0";
  document.documentElement.dataset.csgFestiveHat = state.christmasHat ? "1" : "0";
  return state;
}

function setupFestiveToggles() {
  applyFestiveModState();
  window.addEventListener("storage", (ev) => {
    if (!ev || !ev.key || ev.key === "agy.festive.v1") applyFestiveModState();
  });
  window.addEventListener("csg:festive-changed", () => applyFestiveModState());
  window.addEventListener("csg:preferences-synced", () => applyFestiveModState());
  window.CSGFestive = Object.freeze({
    getState: applyFestiveModState,
    apply: applyFestiveModState,
  });
}

/* Render full-screen background shaders at 0.4x-0.45x scale, capped at 960x540
 * physical px, and let the GPU bilinearly upscale via CSS width/height: 100%. */
function computeBgRenderSize(cssW, cssH) {
  const safeW = Math.max(1, Number(cssW) || 1);
  const safeH = Math.max(1, Number(cssH) || 1);
  const scale = _isMobileViewport() ? 0.4 : 0.45;
  let w = Math.max(1, Math.round(safeW * scale));
  let h = Math.max(1, Math.round(safeH * scale));
  const maxW = 960;
  const maxH = 540;
  if (w > maxW || h > maxH) {
    const clamp = Math.min(maxW / w, maxH / h);
    w = Math.max(1, Math.round(w * clamp));
    h = Math.max(1, Math.round(h * clamp));
  }
  return { w, h };
}

function startThreads2DFallback(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  canvas.dataset.csgThreadsMode = "2d";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  let mx = 0.5;
  let my = 0.5;
  let windowFocused = true;
  let windowVisible = !document.hidden;
  const pauseOnBlur = false;

  const isPaused = () =>
    !windowVisible ||
    document.hidden ||
    prefersAmbientReducedMotion() ||
    isAmbientDialogOpen() ||
    (pauseOnBlur && !windowFocused);

  let w = 1;
  let h = 1;
  let cachedCssW = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
  let cachedCssH = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
  let resizeRaf = 0;
  const resize = (observedW, observedH) => {
    const cssW = Math.max(1, observedW || window.innerWidth || document.documentElement.clientWidth || cachedCssW);
    const cssH = Math.max(1, observedH || window.innerHeight || document.documentElement.clientHeight || cachedCssH);
    cachedCssW = cssW;
    cachedCssH = cssH;
    const sz = computeBgRenderSize(cssW, cssH);
    w = sz.w;
    h = sz.h;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  resize(cachedCssW, cachedCssH);
  const scheduleCanvasResize = (observedW, observedH) => {
    if (observedW > 0) cachedCssW = observedW;
    if (observedH > 0) cachedCssH = observedH;
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      resize(cachedCssW, cachedCssH);
      if (isPaused()) drawFrame(performance.now());
    });
  };
  const onWinResize = () => scheduleCanvasResize(window.innerWidth || 0, window.innerHeight || 0);
  window.addEventListener("resize", onWinResize, { passive: true });
  window.addEventListener("csg:zoom-change", onWinResize);
  window.addEventListener("csg:zoom-viewport-synced", onWinResize);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", onWinResize, { passive: true });
  }
  if (typeof ResizeObserver === "function") {
    try {
      const ro = new ResizeObserver((entries) => {
        const entry = entries && entries[0];
        if (entry && entry.contentRect) {
          scheduleCanvasResize(entry.contentRect.width, entry.contentRect.height);
        } else {
          onWinResize();
        }
      });
      ro.observe(canvas);
    } catch (_) {}
  }

  const startMs = performance.now();
  let last2dFrameMs = startMs;
  let shaderMod = null;
  let shaderModPromise = null;
  let engine2d = null;
  let rafId = 0;
  const ensureShaderMod = () => {
    if (shaderMod) return Promise.resolve(shaderMod);
    if (!shaderModPromise) {
      shaderModPromise = import("/ui/motion/wallpaper_shaders.js")
        .then((mod) => {
          shaderMod = mod || null;
          if (shaderMod && typeof shaderMod.createCanvas2DEngine === "function") {
            engine2d = shaderMod.createCanvas2DEngine();
          }
          drawFrame(performance.now());
          schedule();
          return shaderMod;
        })
        .catch(() => null);
    }
    return shaderModPromise;
  };
  const stop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  const schedule = () => {
    if (!isPaused() && !rafId) rafId = window.requestAnimationFrame(draw);
  };
  window.addEventListener("pointermove", (ev) => {
    mx = ev.clientX / Math.max(1, window.innerWidth);
    my = ev.clientY / Math.max(1, window.innerHeight);
    if (!document.hidden) {
      windowFocused = true;
      windowVisible = true;
      schedule();
    }
  }, { passive: true });

  const drawFrame = (now) => {
    const shaderId = resolveActiveWallpaperId();
    const t = (now - startMs) * 0.00055;
    const pal = readThreadsPalette(shaderId);
    if (shaderId === "none" || shaderId === "custom-wallpaper") {
      ctx.clearRect(0, 0, w, h);
      return;
    }
    if (shaderId !== "threads" && shaderId !== "tmobile-velvet") {
      if (!shaderMod) {
        ensureShaderMod();
      } else {
        const preset = shaderMod.resolveWallpaperPreset(shaderId);
        if (shaderMod.is2DPhysicsShader(preset.shader) && engine2d) {
          const dt = Math.min(0.05, Math.max(0.001, (now - last2dFrameMs) * 0.001));
          last2dFrameMs = now;
          const isLight = document.documentElement.classList.contains("agy-theme-light");
          const fullPal = shaderMod.computeShaderPalette(pal.c2Hex, isLight, pal.bgHex, pal.ribHex);
          engine2d.init(preset.id, preset.shader);
          engine2d.render(ctx, w, h, dt, (now - startMs) * 0.001, preset.id, preset.shader, mx, my, 0.35, fullPal);
          return;
        }
      }
    }
    ctx.fillStyle = pal.bgHex;
    ctx.fillRect(0, 0, w, h);

    if (shaderId === "tmobile-velvet") {
      /* Soft multi-stop radial/elliptical gradients matching the WebGL tmobile-velvet shader */
      const shiftX = (mx - 0.5) * 0.08;
      const shiftY = (my - 0.5) * 0.06;
      const breathe = 0.88 + 0.12 * Math.sin(t * 0.75);

      /* Deep plum top-right and top-left ambient glows */
      const trX = w * (0.96 - shiftX);
      const trY = h * (0.04 + shiftY);
      const trGlow = ctx.createRadialGradient(trX, trY, 0, trX, trY, Math.hypot(w, h) * 0.65);
      trGlow.addColorStop(0, `rgba(110, 0, 68, ${(0.34 * breathe).toFixed(3)})`);
      trGlow.addColorStop(0.45, `rgba(52, 0, 34, ${(0.18 * breathe).toFixed(3)})`);
      trGlow.addColorStop(1, "rgba(5, 0, 10, 0)");
      ctx.fillStyle = trGlow;
      ctx.fillRect(0, 0, w, h);

      const tlX = w * (0.06 + shiftX * 0.75);
      const tlY = h * (0.08 + shiftY * 0.85);
      const tlGlow = ctx.createRadialGradient(tlX, tlY, 0, tlX, tlY, Math.hypot(w, h) * 0.55);
      tlGlow.addColorStop(0, `rgba(88, 0, 56, ${(0.24 * breathe).toFixed(3)})`);
      tlGlow.addColorStop(0.5, `rgba(42, 0, 28, ${(0.11 * breathe).toFixed(3)})`);
      tlGlow.addColorStop(1, "rgba(5, 0, 10, 0)");
      ctx.fillStyle = tlGlow;
      ctx.fillRect(0, 0, w, h);

      /* Soft Gaussian-falloff magenta velvet ribbon bands (0 -> peak -> 0 stops, no hard stroke edges) */
      const cx = w * (0.95 - (mx - 0.5) * 0.06);
      const cy = h * (0.06 + (my - 0.5) * 0.05);
      const baseR = Math.hypot(w, h) * 0.62;
      const bands = [
        { scale: 0.43, width: 0.24, rgb: "126, 0, 66", peak: 0.26 * breathe, phase: 0.0 },
        { scale: 0.88, width: 0.17, rgb: "184, 0, 94", peak: 0.44 + 0.10 * Math.sin(t * 1.15), phase: 1.2 },
        { scale: 1.07, width: 0.09, rgb: "152, 0, 78", peak: 0.28 + 0.07 * Math.cos(t * 1.05), phase: 2.5 },
      ];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.0, 0.80);
      for (let k = 0; k < bands.length; k++) {
        const b = bands[k];
        const centerR = baseR * b.scale + Math.sin(t * 1.1 + b.phase) * h * 0.015;
        const halfW = baseR * b.width;
        const rIn = Math.max(0, centerR - halfW);
        const rOut = Math.max(rIn + 1, centerR + halfW);
        const rg = ctx.createRadialGradient(0, 0, rIn, 0, 0, rOut);
        rg.addColorStop(0.0, `rgba(${b.rgb}, 0)`);
        rg.addColorStop(0.24, `rgba(${b.rgb}, ${(b.peak * 0.28).toFixed(3)})`);
        rg.addColorStop(0.46, `rgba(${b.rgb}, ${(b.peak * 0.90).toFixed(3)})`);
        rg.addColorStop(0.50, `rgba(${b.rgb}, ${b.peak.toFixed(3)})`);
        rg.addColorStop(0.54, `rgba(${b.rgb}, ${(b.peak * 0.90).toFixed(3)})`);
        rg.addColorStop(0.76, `rgba(${b.rgb}, ${(b.peak * 0.28).toFixed(3)})`);
        rg.addColorStop(1.0, `rgba(${b.rgb}, 0)`);
        ctx.fillStyle = rg;
        ctx.fillRect(-rOut, -rOut, rOut * 2, rOut * 2);
      }
      ctx.restore();

      /* Subtle diagonal platinum sheen */
      const sheenPos = 0.5 + 0.42 * Math.sin(t * 0.55) + (mx - 0.5) * 0.25;
      const sx0 = w * (sheenPos - 0.22);
      const sx1 = w * (sheenPos + 0.22);
      const sheen = ctx.createLinearGradient(sx0, 0, sx1, h);
      sheen.addColorStop(0, "rgba(230, 214, 227, 0)");
      sheen.addColorStop(0.5, "rgba(230, 214, 227, 0.065)");
      sheen.addColorStop(1, "rgba(230, 214, 227, 0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);

      /* Soft vignette */
      const vigR = Math.hypot(w, h) * 0.62;
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, vigR * 0.28, w * 0.5, h * 0.45, vigR);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(3, 0, 6, 0.42)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.42);
    const span = Math.hypot(w, h) * 1.15;
    const steps = 48;
    const count = 32;
    const r0 = Math.round(pal.rib[0] * 255);
    const g0 = Math.round(pal.rib[1] * 255);
    const b0 = Math.round(pal.rib[2] * 255);
    const r1 = Math.round(pal.c2[0] * 255);
    const g1 = Math.round(pal.c2[1] * 255);
    const b1 = Math.round(pal.c2[2] * 255);

    for (let i = 0; i < count; i++) {
      const perc = i / count;
      const yBase = (perc - 0.5) * h * 0.44;
      const taper = 1.0 - Math.pow(Math.max(perc, 0.0001), 0.35) * 0.72;
      const alpha = Math.max(0.06, Math.min(0.85, taper * 0.62));
      const mix = perc * 0.35;
      const cr = Math.round(r0 + (r1 - r0) * mix);
      const cg = Math.round(g0 + (g1 - g0) * mix);
      const cb = Math.round(b0 + (b1 - b0) * mix);
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, (2.8 - perc * 1.6) * (w / 1440));
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = (u - 0.5) * span;
        const amp = Math.min(1, Math.max(0, (u - 0.04 - perc * 0.4) / 0.5)) * h * 0.22;
        const wave =
          Math.sin(u * 4.2 + t * 1.7 + perc * 5.2 + (mx - 0.5) * 0.8) * 0.62 +
          Math.sin(u * 7.8 - t * 1.1 + perc * 3.1 + (my - 0.5) * 0.6) * 0.38;
        const y = yBase + wave * amp;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  let last2dDrawMs = 0;
  const draw = (now) => {
    rafId = 0;
    if (isPaused()) return;
    if (_isMobileViewport() && last2dDrawMs > 0 && now - last2dDrawMs < 32) {
      schedule();
      return;
    }
    last2dDrawMs = now;
    drawFrame(now);
    schedule();
  };
  subscribeAmbientPause((paused) => {
    windowVisible = !document.hidden;
    if (paused) stop();
    else schedule();
  });
  window.CSGWallpaper = Object.freeze({
    getWallpaper: () => resolveActiveWallpaperId(),
    setWallpaper: (id) => {
      if (id) document.documentElement.setAttribute("data-agy-wallpaper", String(id));
      drawFrame(performance.now());
      schedule();
    },
    setPauseOnBlur: () => {
      schedule();
    },
    syncPalette: () => {
      drawFrame(performance.now());
      schedule();
    },
  });
  drawFrame(startMs);
  schedule();
}

function startThreadsWallpaper() {
  const canvas = document.getElementById("agy-bg-canvas");
  if (!canvas || canvas.dataset.csgThreadsStarted === "1") return;
  canvas.dataset.csgThreadsStarted = "1";
  document.documentElement.classList.add("agy-bg-active", "agy-bg-glass");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.right = "auto";
  canvas.style.bottom = "auto";
  canvas.style.zIndex = "0";
  canvas.style.opacity = "1";
  canvas.style.display = "block";
  canvas.style.visibility = "visible";

  /* Reactive state (6cd3c47): pauseOnBlur=false, never freeze on reduced motion, recover on pointermove */
  let pauseOnBlur = false;
  let windowFocused = true;
  let windowVisible = !document.hidden;
  let mx = 0.5;
  let my = 0.5;
  let targetMx = 0.5;
  let targetMy = 0.5;

  let lastParallaxDx = "";
  let lastParallaxDy = "";
  let cachedCustomMedia = null;
  let customMediaChecked = false;
  const updateCustomWallpaperParallax = () => {
    if (!cachedCustomMedia || !cachedCustomMedia.isConnected) {
      if (customMediaChecked) return;
      cachedCustomMedia = document.querySelector(".csg-custom-wallpaper-media, [data-csg-custom-wallpaper='1']");
      customMediaChecked = true;
      if (!cachedCustomMedia) return;
    }
    const dx = ((mx - 0.5) * -18).toFixed(2);
    const dy = ((my - 0.5) * -14).toFixed(2);
    if (dx === lastParallaxDx && dy === lastParallaxDy) return;
    lastParallaxDx = dx;
    lastParallaxDy = dy;
    cachedCustomMedia.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.04)`;
  };

  canvas.style.width = "100%";
  canvas.style.height = "100%";
  /* Avoid preserveDrawingBuffer (stalls GPU swapchain); alpha:true keeps layered overlays clean. */
  const glOpts = { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "default" };
  const gl = canvas.getContext("webgl", glOpts) || canvas.getContext("experimental-webgl", glOpts);
  if (!gl) {
    startThreads2DFallback(canvas);
    return;
  }

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const threadsFragSrc = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_pointer_strength;
    uniform vec3 u_c2;
    uniform vec3 u_bg;
    uniform vec3 u_ribbon;
    uniform vec3 u_param;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float Perlin2D(vec2 P) {
      vec2 Pi = floor(P);
      vec4 Pf_Pfmin1 = P.xyxy - vec4(Pi, Pi + 1.0);
      vec4 Pt = vec4(Pi.xy, Pi.xy + 1.0);
      Pt = Pt - floor(Pt * (1.0 / 71.0)) * 71.0;
      Pt += vec2(26.0, 161.0).xyxy;
      Pt *= Pt;
      Pt = Pt.xzxz * Pt.yyww;
      vec4 hash_x = fract(Pt * (1.0 / 951.135664));
      vec4 hash_y = fract(Pt * (1.0 / 642.949883));
      vec4 grad_x = hash_x - 0.49999;
      vec4 grad_y = hash_y - 0.49999;
      vec4 grad_results = inversesqrt(grad_x * grad_x + grad_y * grad_y) * (grad_x * Pf_Pfmin1.xzxz + grad_y * Pf_Pfmin1.yyww);
      grad_results *= 1.4142135623730950;
      vec2 blend = Pf_Pfmin1.xy * Pf_Pfmin1.xy * Pf_Pfmin1.xy * (Pf_Pfmin1.xy * (Pf_Pfmin1.xy * 6.0 - 15.0) + 10.0);
      vec4 blend2 = vec4(blend, vec2(1.0 - blend));
      return dot(grad_results, blend2.zxzx * blend2.wwyy);
    }

    void main() {
      float aspect = u_res.x / max(u_res.y, 1.0);
      float invAspect = 1.0 / max(aspect, 1.0);
      vec2 centered = (v_uv - 0.5) * vec2(aspect, 1.0);
      const float cA = 0.90630779;
      const float sA = 0.42261826;
      vec2 rot = vec2(centered.x * cA + centered.y * sA, -centered.x * sA + centered.y * cA);
      vec2 uv = vec2(rot.x * invAspect + 0.5, rot.y + 0.5);

      vec2 mCent = (u_mouse - 0.5) * vec2(aspect, 1.0);
      vec2 mRot = vec2(mCent.x * cA + mCent.y * sA, -mCent.x * sA + mCent.y * cA);
      vec2 mUv = vec2(mRot.x * invAspect + 0.5, mRot.y + 0.5);

      float waves = max(0.5, u_param.x);
      float speed = u_param.y;
      float timeScaled = u_time * speed * 0.1 + (u_mouse.x - 0.5) * (0.45 * u_pointer_strength);
      float mouseAmp = 1.0 + (u_mouse.y - 0.5) * (0.25 * u_pointer_strength);

      float uvxWaves = uv.x * waves;
      float t25 = timeScaled * 2.5;
      float mixW = clamp(uv.x, 0.0, 1.0) * 0.3;
      float n2 = Perlin2D(vec2(timeScaled * 3.5, (uvxWaves + timeScaled) * 3.5)) * 0.6666667;
      float dxM = uv.x - mUv.x;
      float dxM2 = dxM * dxM;
      bool nearMouse = (u_pointer_strength > 0.01) && (dxM2 < 0.14);
      float mousePad = nearMouse ? (0.18 * u_pointer_strength) : 0.0;

      vec3 accum = vec3(0.0);
      float alphaSum = 0.0;
      const float INV_COUNT = 1.0 / 32.0;

      for (int i = 0; i < 32; i++) {
        float perc = float(i) * INV_COUNT;
        float splitPoint = 0.04 + perc * 0.5;
        float ampNorm = smoothstep(splitPoint, max(0.7, splitPoint + 0.2), uv.x);
        float finalAmp = ampNorm * 0.42 * mouseAmp;
        float yBase = 0.5 + (perc - 0.5) * 0.38;

        float maxReach = finalAmp * 0.72 + mousePad + 0.02;
        if (abs(uv.y - yBase) > maxReach) continue;

        float n1 = Perlin2D(vec2(t25, (uvxWaves + perc) * 2.5));
        float xnoise = mix(n1, n2, mixW);
        float y = yBase + xnoise * 0.5 * finalAmp;
        if (nearMouse) {
          float dyM = y - mUv.y;
          float d2 = dxM2 + dyM * dyM;
          if (d2 < 0.14) {
            float pull = exp(-d2 * 40.0);
            y += dyM * pull * 0.16 * u_pointer_strength;
          }
        }
        float blur = smoothstep(splitPoint, splitPoint + 0.05, uv.x) * perc;
        float thickness = mix(0.0052, 0.0018, perc) + 0.009 * blur;
        float d = abs(uv.y - y);
        if (d >= thickness) continue;

        float lineCov = 1.0 - smoothstep(0.0, thickness, d);
        float taper = 1.0 - smoothstep(0.0, 1.0, pow(max(perc, 0.0001), 0.3)) * 0.74;
        float cov = lineCov * taper * 0.78 * u_param.z;
        vec3 lineCol = mix(u_ribbon, u_c2, perc * 0.35);
        float w = cov * (1.0 - alphaSum);
        accum += lineCol * w;
        alphaSum = min(1.0, alphaSum + w);
        if (alphaSum > 0.995) break;
      }

      vec2 starGrid = v_uv * vec2(aspect * 38.0, 38.0);
      vec2 sid = floor(starGrid);
      vec2 sf = fract(starGrid) - 0.5;
      float sr = hash21(sid + 17.3);
      float dust = 0.0;
      if (sr > 0.945) {
        float tw = 0.45 + 0.55 * sin(u_time * (0.9 + sr * 2.0) + sr * 40.0);
        dust = smoothstep(0.14, 0.0, length(sf)) * tw * 0.28;
      }

      vec3 col = u_bg * (1.0 - alphaSum) + accum;
      col = mix(col, mix(u_ribbon, u_c2, 0.35), clamp(dust, 0.0, 1.0));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  /* Verbatim tmobile-velvet shader from agentic-patches/patches/antigravity/backgrounds.js:521-590 */
  const tmobileVelvetFragSrc = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_pointer_strength;
    uniform vec3 u_c2;
    uniform vec3 u_bg;
    uniform vec3 u_ribbon;
    uniform vec3 u_param;

    void main() {
      vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
      float t = u_time * (0.45 + 0.85 * u_param.y);
      vec2 m = (u_mouse - 0.5) * u_pointer_strength;

      float grain = sin(uv.y * 540.0 + sin(uv.x * 16.0 + t * 0.2) * 1.3) * 0.5 + 0.5;
      float grain2 = sin(uv.y * 1120.0 - uv.x * 9.0) * 0.5 + 0.5;
      float metal = (grain * 0.65 + grain2 * 0.35 - 0.5) * 0.014;
      vec3 base = max(u_bg, vec3(0.014, 0.0, 0.022)) + vec3(metal * 0.85, metal * 0.3, metal * 0.65);

      vec2 trCenter = vec2(0.96, 0.04) + m * vec2(-0.08, 0.06);
      vec2 tlCenter = vec2(0.06, 0.08) + m * vec2(0.06, 0.05);
      float trGlow = exp(-dot((uv - trCenter) * vec2(1.05, 1.45), (uv - trCenter) * vec2(1.05, 1.45)) * 2.6);
      float tlGlow = exp(-dot((uv - tlCenter) * vec2(1.15, 1.5), (uv - tlCenter) * vec2(1.15, 1.5)) * 3.4);
      float breathe = 0.88 + 0.12 * sin(t * 0.75);
      vec3 plumDeep = mix(vec3(0.086, 0.0, 0.063), u_ribbon * 0.22, 0.28);
      vec3 plumMid = mix(vec3(0.176, 0.0, 0.098), u_ribbon * 0.36, 0.36);
      vec3 col = base + plumDeep * (trGlow * 0.58 + tlGlow * 0.42) * breathe;

      vec2 arcOrigin = vec2(0.95, 0.06) + m * vec2(-0.06, 0.05);
      vec2 d = (uv - arcOrigin) * vec2(0.86, 1.12);
      float r = length(d);
      float ang = atan(d.y, d.x);
      float wave = 0.016 * sin(ang * 3.2 - t * 1.15) + 0.008 * cos(ang * 5.0 + t * 0.72);
      float rw = r + wave;

      float pDist = rw - 0.88;
      float pt1 = (pDist - 0.085) / 0.095;
      float pt2 = (pDist + 0.115) / 0.095;
      float pTrough = exp(-(pt1 * pt1)) * 0.82 + exp(-(pt2 * pt2)) * 0.85;
      float pf1 = pDist / 0.105;
      float pFlank = exp(-(pf1 * pf1));
      float pc1 = (pDist - 0.005) / 0.046;
      float pCore = exp(-(pc1 * pc1));
      float pg0 = 0.5 + 0.5 * sin(ang * 2.4 - t * 1.35 + m.x * 2.4);
      float pGlint = pg0 * pg0 * pg0;

      float sDist = rw - 1.07;
      float sf1 = sDist / 0.052;
      float sFlank = exp(-(sf1 * sf1));
      float sc1 = sDist / 0.022;
      float sCore = exp(-(sc1 * sc1));
      float sg0 = 0.5 + 0.5 * sin(ang * 3.0 + t * 1.05 - m.y * 2.0);
      float sGlint = sg0 * sg0 * sg0;

      float uDist = rw - 0.43;
      float uf1 = uDist / 0.16;
      float uFold = exp(-(uf1 * uf1)) * smoothstep(-0.3, 0.8, uv.x - uv.y * 0.45);
      float uc1 = (uDist - 0.015) / 0.06;
      float uCrest = exp(-(uc1 * uc1)) * smoothstep(0.1, 0.9, uv.x);

      col = mix(col, vec3(0.0, 0.0, 0.006), clamp(pTrough, 0.0, 0.92));
      vec3 magentaBody = mix(vec3(0.43, 0.0, 0.22), u_ribbon * 0.48, 0.45);
      vec3 magentaBright = mix(vec3(0.62, 0.0, 0.32), mix(u_ribbon, u_c2, 0.25) * 0.65, 0.42);

      col += plumMid * (uFold * 0.26 * breathe) + magentaBody * (uCrest * 0.12 * (0.75 + 0.25 * sin(t * 0.9 + ang * 2.0)));
      col += plumMid * (pFlank * 0.40) + magentaBody * (pCore * (0.48 + 0.22 * pGlint));
      col += magentaBright * ((pCore * pCore) * (0.14 + 0.20 * pGlint));
      col += plumMid * (sFlank * 0.26) + magentaBody * (sCore * (0.32 + 0.18 * sGlint));

      float sweepPos = 0.5 + 0.58 * sin(t * 0.55) + m.x * 0.35;
      float diag = uv.x * 0.72 + uv.y * 0.45;
      float sh1 = (diag - sweepPos) / 0.16;
      float sheenBand = exp(-(sh1 * sh1));
      vec3 platinum = vec3(0.90, 0.84, 0.89);
      float sheenMask = 0.04 + 0.48 * (pCore + sCore * 0.6 + uCrest * 0.45);
      col += platinum * (sheenBand * sheenMask * 0.14);

      float vig = 1.0 - smoothstep(0.22, 1.05, length((uv - vec2(0.5, 0.45)) * vec2(1.05, 1.15)));
      col *= 0.82 + 0.16 * vig;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const buildProgram = (fragSrc) => {
    const vsh = compile(gl.VERTEX_SHADER, vertSrc);
    const fsh = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vsh || !fsh) {
      if (vsh) gl.deleteShader(vsh);
      if (fsh) gl.deleteShader(fsh);
      return null;
    }
    const p = gl.createProgram();
    gl.attachShader(p, vsh);
    gl.attachShader(p, fsh);
    gl.linkProgram(p);
    gl.deleteShader(vsh);
    gl.deleteShader(fsh);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl.deleteProgram(p);
      return null;
    }
    return {
      prog: p,
      locPos: gl.getAttribLocation(p, "a_pos"),
      uRes: gl.getUniformLocation(p, "u_res"),
      uTime: gl.getUniformLocation(p, "u_time"),
      uMouse: gl.getUniformLocation(p, "u_mouse"),
      uPtr: gl.getUniformLocation(p, "u_pointer_strength"),
      uC1: gl.getUniformLocation(p, "u_c1"),
      uC2: gl.getUniformLocation(p, "u_c2"),
      uC3: gl.getUniformLocation(p, "u_c3"),
      uBg: gl.getUniformLocation(p, "u_bg"),
      uRib: gl.getUniformLocation(p, "u_ribbon"),
      uParam: gl.getUniformLocation(p, "u_param"),
    };
  };

  /* Compile only the active shader on boot; load extra shaders & 2D physics lazily. */
  const shaderSources = {
    threads: threadsFragSrc,
    "tmobile-velvet": tmobileVelvetFragSrc,
  };
  const programs = Object.create(null);
  let shaderMod = null;
  let shaderModPromise = null;
  let engine2d = null;
  let canvas2d = document.getElementById("agy-bg-canvas-2d");
  let ctx2d = canvas2d ? canvas2d.getContext("2d", { alpha: false }) : null;
  let activeMode = "webgl";
  let activePresetId = "";
  let activeParam = [1.05, 0.6, 1.0];
  let lastPalette = null;

  const ensureCanvas2D = () => {
    if (!canvas2d) {
      canvas2d = document.createElement("canvas");
      canvas2d.id = "agy-bg-canvas-2d";
      canvas2d.setAttribute("aria-hidden", "true");
      canvas2d.style.cssText =
        "position:fixed;top:0;left:0;right:auto;bottom:auto;width:100%;height:100%;z-index:0;pointer-events:none;display:none;opacity:0;";
      if (canvas.parentNode) {
        canvas.parentNode.insertBefore(canvas2d, canvas.nextSibling);
      } else {
        document.body.appendChild(canvas2d);
      }
    }
    if (!ctx2d) {
      ctx2d = canvas2d.getContext("2d", { alpha: false });
    }
    return ctx2d;
  };

  const ensureShaderMod = () => {
    if (shaderMod) return Promise.resolve(shaderMod);
    if (!shaderModPromise) {
      shaderModPromise = import("/ui/motion/wallpaper_shaders.js")
        .then((mod) => {
          shaderMod = mod || null;
          if (shaderMod && shaderMod.WALLPAPER_SHADERS) {
            for (const key of Object.keys(shaderMod.WALLPAPER_SHADERS)) {
              if (!shaderSources[key]) shaderSources[key] = shaderMod.WALLPAPER_SHADERS[key];
            }
          }
          if (shaderMod && typeof shaderMod.createCanvas2DEngine === "function") {
            engine2d = shaderMod.createCanvas2DEngine();
          }
          const curId = resolveActiveWallpaperId();
          if (curId && curId !== "threads" && curId !== "tmobile-velvet" && curId !== "none") {
            activateShader(curId);
            if (activeShaderId !== "none" && !gl.isContextLost()) {
              drawFrame(performance.now());
            }
            schedule();
          }
          return shaderMod;
        })
        .catch(() => null);
    }
    return shaderModPromise;
  };

  const getProgram = (id) => {
    const key = shaderSources[id] ? id : "threads";
    if (programs[key] === undefined) {
      programs[key] = buildProgram(shaderSources[key]);
    }
    return programs[key] || (key !== "threads" ? getProgram("threads") : null);
  };

  const isCoreBuiltin = (id) =>
    id === "none" || id === "custom-wallpaper" || id === "threads" || id === "tmobile-velvet";

  let activeShaderId = resolveActiveWallpaperId();
  if (!isCoreBuiltin(activeShaderId)) {
    ensureShaderMod();
  }
  let activeProg =
    activeShaderId === "none" || activeShaderId === "custom-wallpaper"
      ? null
      : getProgram(isCoreBuiltin(activeShaderId) ? activeShaderId : "threads");
  if (activeShaderId !== "none" && activeShaderId !== "custom-wallpaper" && !activeProg) {
    startThreads2DFallback(canvas);
    return;
  }
  canvas.dataset.csgThreadsMode = "webgl";

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const readFullPalette = (id) => {
    const pal = readThreadsPalette(id);
    if (shaderMod && typeof shaderMod.computeShaderPalette === "function") {
      const isLight = document.documentElement.classList.contains("agy-theme-light");
      return shaderMod.computeShaderPalette(pal.c2Hex, isLight, pal.bgHex, pal.ribHex);
    }
    return {
      main: pal.rib,
      warm: pal.c2,
      cool: pal.rib,
      bg: pal.bg,
      ribbon: pal.rib,
    };
  };

  const applyUniformPalette = (prog, pal) => {
    if (!prog || !pal) return;
    if (prog.uBg) gl.uniform3f(prog.uBg, pal.bg[0], pal.bg[1], pal.bg[2]);
    if (prog.uRib) gl.uniform3f(prog.uRib, pal.ribbon[0], pal.ribbon[1], pal.ribbon[2]);
    if (prog.uC1) gl.uniform3f(prog.uC1, pal.main[0], pal.main[1], pal.main[2]);
    if (prog.uC2) gl.uniform3f(prog.uC2, pal.warm[0], pal.warm[1], pal.warm[2]);
    if (prog.uC3) gl.uniform3f(prog.uC3, pal.cool[0], pal.cool[1], pal.cool[2]);
  };

  let boundProg = null;
  const activateShader = (nextId) => {
    const id = String(nextId || resolveActiveWallpaperId()).trim().toLowerCase();
    activePresetId = id;
    if (id === "none" || id === "custom-wallpaper") {
      activeShaderId = id;
      activeMode = "none";
      canvas.style.opacity = "0";
      if (canvas2d) {
        canvas2d.style.opacity = "0";
        canvas2d.style.display = "none";
      }
      return;
    }

    if (!isCoreBuiltin(id) && !shaderMod) {
      ensureShaderMod();
      activeShaderId = id;
      return;
    }

    const preset = shaderMod ? shaderMod.resolveWallpaperPreset(id) : { id, shader: id, p: id === "tmobile-velvet" ? [1.0, 0.42, 1.0] : [1.05, 0.6, 1.0] };
    const resolvedShader = preset.shader;
    activeParam = Array.isArray(preset.p) ? preset.p : [1.0, 0.24, 1.0];
    activeShaderId = resolvedShader;
    lastPalette = readFullPalette(id);

    if (resolvedShader === "none" || resolvedShader === "wallpaper") {
      activeMode = "none";
      canvas.style.opacity = "0";
      if (canvas2d) {
        canvas2d.style.opacity = "0";
        canvas2d.style.display = "none";
      }
      return;
    }

    if (shaderMod && shaderMod.is2DPhysicsShader(resolvedShader)) {
      const c2 = ensureCanvas2D();
      if (c2 && engine2d) {
        activeMode = "2d";
        engine2d.init(preset.id, resolvedShader);
        canvas.style.opacity = "0";
        canvas2d.style.display = "block";
        canvas2d.style.opacity = "1";
        canvas.dataset.csgThreadsMode = "2d-physics";
        document.documentElement.classList.add("agy-bg-active", "agy-bg-glass");
        if (canvas2d.width !== canvas.width || canvas2d.height !== canvas.height) {
          canvas2d.width = canvas.width || 1;
          canvas2d.height = canvas.height || 1;
        }
        return;
      }
    }

    activeMode = "webgl";
    if (canvas2d) {
      canvas2d.style.opacity = "0";
      canvas2d.style.display = "none";
    }
    const nextProg = getProgram(resolvedShader);
    if (!nextProg) {
      canvas.style.opacity = "0";
      return;
    }
    canvas.dataset.csgThreadsMode = "webgl";
    canvas.style.opacity = "1";
    document.documentElement.classList.add("agy-bg-active", "agy-bg-glass");
    activeProg = nextProg;
    if (boundProg !== activeProg.prog) {
      gl.useProgram(activeProg.prog);
      boundProg = activeProg.prog;
    }
    gl.enableVertexAttribArray(activeProg.locPos);
    gl.vertexAttribPointer(activeProg.locPos, 2, gl.FLOAT, false, 0, 0);
    if (resolvedShader === "threads" || resolvedShader === "tmobile-velvet") {
      const pal = readThreadsPalette(resolvedShader);
      gl.uniform3f(activeProg.uBg, pal.bg[0], pal.bg[1], pal.bg[2]);
      gl.uniform3f(activeProg.uRib, pal.rib[0], pal.rib[1], pal.rib[2]);
      gl.uniform3f(activeProg.uC2, pal.c2[0], pal.c2[1], pal.c2[2]);
    } else {
      applyUniformPalette(activeProg, lastPalette);
    }
    if (activeProg.uParam) {
      gl.uniform3f(activeProg.uParam, activeParam[0], activeParam[1], activeParam[2]);
    }
    if (activeProg.uPtr) {
      gl.uniform1f(activeProg.uPtr, 0.35);
    }
    if (activeProg.uRes) {
      gl.uniform2f(activeProg.uRes, canvas.width || 1, canvas.height || 1);
    }
  };

  let cachedCssW = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
  let cachedCssH = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
  let resizeRaf = 0;
  const resize = (observedW, observedH) => {
    const cssW = Math.max(1, observedW || window.innerWidth || document.documentElement.clientWidth || cachedCssW);
    const cssH = Math.max(1, observedH || window.innerHeight || document.documentElement.clientHeight || cachedCssH);
    cachedCssW = cssW;
    cachedCssH = cssH;
    const { w, h } = computeBgRenderSize(cssW, cssH);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    if (canvas2d && (canvas2d.width !== w || canvas2d.height !== h)) {
      canvas2d.width = w;
      canvas2d.height = h;
    }
    if (activeMode === "webgl" && activeProg && activeProg.uRes) {
      if (boundProg !== activeProg.prog) {
        gl.useProgram(activeProg.prog);
        boundProg = activeProg.prog;
      }
      gl.uniform2f(activeProg.uRes, w, h);
    }
  };
  resize(cachedCssW, cachedCssH);
  activateShader(activeShaderId);
  const scheduleCanvasResize = (observedW, observedH) => {
    if (observedW > 0) cachedCssW = observedW;
    if (observedH > 0) cachedCssH = observedH;
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      resize(cachedCssW, cachedCssH);
      if (isPaused() && activeMode !== "none" && !gl.isContextLost()) {
        drawFrame(performance.now());
      }
    });
  };
  const onWinResize = () => scheduleCanvasResize(window.innerWidth || 0, window.innerHeight || 0);
  window.addEventListener("resize", onWinResize, { passive: true });
  window.addEventListener("csg:zoom-change", onWinResize);
  window.addEventListener("csg:zoom-viewport-synced", onWinResize);
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", onWinResize, { passive: true });
  }
  if (typeof ResizeObserver === "function") {
    try {
      const ro = new ResizeObserver((entries) => {
        const entry = entries && entries[0];
        if (entry && entry.contentRect) {
          scheduleCanvasResize(entry.contentRect.width, entry.contentRect.height);
        } else {
          onWinResize();
        }
      });
      ro.observe(canvas);
    } catch (_) {}
  }

  const isPaused = () =>
    activeMode === "none" ||
    activeShaderId === "none" ||
    activeShaderId === "custom-wallpaper" ||
    !windowVisible ||
    document.hidden ||
    prefersAmbientReducedMotion() ||
    isAmbientDialogOpen() ||
    (pauseOnBlur && !windowFocused) ||
    (activeMode === "webgl" && gl.isContextLost());

  const startMs = performance.now();
  let lastDrawFrameMs = startMs;
  let rafId = 0;
  const stop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  const schedule = () => {
    if (!isPaused() && !rafId) rafId = window.requestAnimationFrame(draw);
  };
  const drawFrame = (now) => {
    mx += (targetMx - mx) * 0.14;
    my += (targetMy - my) * 0.14;
    updateCustomWallpaperParallax();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastDrawFrameMs) * 0.001));
    lastDrawFrameMs = now;
    if (activeMode === "2d") {
      if (!ctx2d || !engine2d || !canvas2d || !lastPalette) return;
      engine2d.render(
        ctx2d,
        canvas2d.width,
        canvas2d.height,
        dt,
        (now - startMs) * 0.001,
        activePresetId,
        activeShaderId,
        mx,
        1.0 - my,
        0.35,
        lastPalette
      );
      return;
    }
    if (activeMode !== "webgl" || !activeProg) return;
    if (boundProg !== activeProg.prog) {
      gl.useProgram(activeProg.prog);
      boundProg = activeProg.prog;
    }
    gl.uniform1f(activeProg.uTime, (now - startMs) * 0.001);
    gl.uniform2f(activeProg.uMouse, mx, my);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  let lastGlDrawMs = 0;
  const draw = (now) => {
    rafId = 0;
    if (isPaused()) return;
    if (_isMobileViewport() && lastGlDrawMs > 0 && now - lastGlDrawMs < 32) {
      schedule();
      return;
    }
    lastGlDrawMs = now;
    drawFrame(now);
    schedule();
  };

  window.addEventListener("pointermove", (ev) => {
    targetMx = ev.clientX / Math.max(1, window.innerWidth);
    targetMy = 1.0 - ev.clientY / Math.max(1, window.innerHeight);
    if (!document.hidden) {
      windowFocused = true;
      windowVisible = true;
      schedule();
    }
  }, { passive: true });

  window.addEventListener("focus", () => {
    windowFocused = true;
    windowVisible = !document.hidden;
    schedule();
  });
  window.addEventListener("blur", () => {
    windowFocused = false;
    if (pauseOnBlur) stop();
  });
  subscribeAmbientPause((paused) => {
    windowVisible = !document.hidden;
    if (paused) stop();
    else schedule();
  });

  const syncFromThemeOrAttr = () => {
    cachedCustomMedia = null;
    activateShader(resolveActiveWallpaperId());
    if (activeShaderId !== "none" && !gl.isContextLost()) {
      drawFrame(performance.now());
    }
    schedule();
  };
  window.addEventListener("csg:preferences-synced", syncFromThemeOrAttr);
  window.addEventListener("csg:theme-changed", syncFromThemeOrAttr);
  window.addEventListener("csg:wallpaper-changed", (ev) => {
    const wid = String(ev?.detail?.wallpaper || ev?.detail?.id || "").trim();
    if (wid) document.documentElement.setAttribute("data-agy-wallpaper", wid);
    syncFromThemeOrAttr();
  });
  if (typeof MutationObserver === "function") {
    const attrObs = new MutationObserver(syncFromThemeOrAttr);
    attrObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-agy-wallpaper", "data-csg-theme"] });
    onBodyAttrChange(["data-agy-theme", "data-csg-theme"], syncFromThemeOrAttr);
  }

  canvas.addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    delete canvas.dataset.csgThreadsStarted;
    startThreadsWallpaper();
  });

  window.CSGWallpaper = Object.freeze({
    getWallpaper: () => activeShaderId,
    setWallpaper: (id) => {
      if (id) document.documentElement.setAttribute("data-agy-wallpaper", String(id));
      syncFromThemeOrAttr();
    },
    setPauseOnBlur: (v) => {
      pauseOnBlur = v === true;
      schedule();
    },
    syncPalette: syncFromThemeOrAttr,
  });

  draw(startMs);
}

function setupPwaInstall() {
  if (typeof window === "undefined") return;
  /* Delegate SW registration and beforeinstallprompt strictly to window.CSGPwa (/pwa/pwa_install.js). */
  if (window.CSGPwa && typeof window.CSGPwa.getRegistration === "function") {
    window.CSGPwa.getRegistration();
  }
  const isElectronOrWco =
    Boolean(window.electron) ||
    Boolean(window.matchMedia && window.matchMedia("(display-mode: window-controls-overlay)").matches);
  if (!isElectronOrWco && document.body) {
    document.body.setAttribute("data-csg-browser-mode", "1");
  }

  const isPwaPromptable = () => {
    const pwa = window.CSGPwa;
    if (!pwa) return false;
    if (typeof pwa.canPrompt === "function") return Boolean(pwa.canPrompt());
    if (typeof pwa.canInstall === "function") return Boolean(pwa.canInstall());
    return false;
  };

  const triggerPwaInstall = (onFallback) => {
    if (isPwaPromptable() && typeof window.CSGPwa.promptInstall === "function") {
      return window.CSGPwa.promptInstall();
    }
    if (typeof onFallback === "function") onFallback();
    window.dispatchEvent(new CustomEvent("csg:pwa-install-request"));
    return Promise.resolve({
      prompted: false,
      outcome:
        window.CSGPwa && typeof window.CSGPwa.isStandalone === "function" && window.CSGPwa.isStandalone()
          ? "installed"
          : "unavailable",
    });
  };

  const INSTALL_CMD = "curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh";
  const INSTALL_REPO = "https://github.com/Fracital/Darkmatter";
  const INSTALL_MODAL_ID = "csg-install-" + "modal";

  const openInstallModal = () => {
    const existing = document.getElementById(INSTALL_MODAL_ID);
    if (existing) {
      if (typeof existing._csgCloseModal === "function") existing._csgCloseModal();
      else existing.remove();
      return;
    }
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const backdrop = document.createElement("div");
    backdrop.id = INSTALL_MODAL_ID;
    backdrop.className = "csg-modal-backdrop";
    backdrop.setAttribute("data-testid", "modal-backdrop");
    backdrop.style.cssText =
      "position:fixed;inset:0;z-index:2147482200;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);padding:16px;";

    const card = document.createElement("div");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Install Darkmatter");
    card.tabIndex = -1;
    card.className = "agy-dialog csg-modal rounded-2xl border border-card-border shadow-2xl";
    card.style.cssText =
      "position:relative;width:min(540px,92vw);border-radius:16px;border:1px solid var(--card-border,rgba(255,255,255,0.08));color:var(--foreground,#f3f4f6);padding:22px;display:flex;flex-direction:column;gap:16px;background:var(--popover,var(--card,#131317));backdrop-filter:none;-webkit-backdrop-filter:none;";

    const COPY_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31Z"></path>' +
      "</svg>";
    const CHECK_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path>' +
      "</svg>";
    const CLOSE_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
      "</svg>";

    card.innerHTML =
      `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">` +
      `<div style="display:flex;flex-direction:column;gap:4px;">` +
      `<h2 style="margin:0;font-size:16px;font-weight:600;line-height:22px;letter-spacing:-0.01em;">Install Darkmatter</h2>` +
      `<span style="font-size:12.5px;line-height:18px;color:var(--muted-foreground,#87888f);">Run as a standalone Web App (PWA) or install the native CLI and desktop shell.</span>` +
      `</div>` +
      `<button type="button" data-install-close="1" aria-label="Close Install Modal" class="agy-button agy-button-icon h-9 w-9 rounded-full border border-border bg-muted/60 hover:bg-secondary flex items-center justify-center shrink-0 cursor-pointer transition-colors" style="color:inherit;">${CLOSE_ICON_SVG}</button>` +
      `</div>` +
      `<section class="rounded-xl border border-border bg-muted/30" style="display:flex;flex-direction:column;gap:8px;padding:14px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">` +
      `<div style="display:flex;flex-direction:column;gap:2px;"><span style="font-size:13.5px;font-weight:500;line-height:19px;">1. Install as Web App (PWA)</span><span style="font-size:12px;line-height:17px;color:var(--muted-foreground,#87888f);">Instant offline-capable app window directly from your browser.</span></div>` +
      `<button type="button" data-install-pwa="1" class="agy-button agy-button-md rounded-full shrink-0 cursor-pointer transition-colors" style="height:34px;padding:0 14px;border:0;background:var(--primary,#d6006c);color:var(--primary-foreground,#ffffff);font-size:13px;font-weight:500;">Install PWA</button>` +
      `</div>` +
      `<div data-install-pwa-hint="1" style="display:none;font-size:12px;line-height:17px;color:var(--muted-foreground,#87888f);padding-top:4px;">Use your browser address bar or menu -&gt; "Install Darkmatter" / "Add to Home Screen".</div>` +
      `</section>` +
      `<section class="rounded-xl border border-border bg-muted/30" style="display:flex;flex-direction:column;gap:10px;padding:14px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">` +
      `<span style="font-size:13.5px;font-weight:500;line-height:19px;">2. Install Native CLI &amp; Desktop (.sh)</span>` +
      `<a href="${INSTALL_REPO}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--link,#6a9fcb);text-decoration:none;">GitHub Repo</a>` +
      `</div>` +
      `<div class="relative rounded-lg border border-border" style="position:relative;padding:10px 12px;background:rgba(0,0,0,0.34);overflow:hidden;">` +
      `<code style="display:block;white-space:pre-wrap;word-break:break-all;padding-right:40px;font-family:var(--font-mono,monospace);font-size:12px;line-height:1.5;color:var(--foreground,#fbf3e4);">${INSTALL_CMD}</code>` +
      `<button type="button" data-install-copy="1" aria-label="Copy install command" title="Copy command" class="agy-button agy-button-icon absolute top-2 right-2 h-7 w-7 rounded-md border border-border bg-muted/60 hover:bg-secondary flex items-center justify-center cursor-pointer transition-colors" style="color:inherit;">${COPY_ICON_SVG}</button>` +
      `</div>` +
      `</section>`;

    const pwaBtn = card.querySelector('[data-install-pwa="1"]');
    const syncModalPwaAttr = (ev) => {
      if (!pwaBtn) return;
      const promptable =
        ev && ev.detail && typeof ev.detail.canPrompt === "boolean"
          ? ev.detail.canPrompt || isPwaPromptable()
          : isPwaPromptable();
      if (promptable) pwaBtn.setAttribute("data-pwa-installable", "1");
      else pwaBtn.removeAttribute("data-pwa-installable");
    };
    syncModalPwaAttr();

    const closeModal = () => {
      document.removeEventListener("keydown", onEsc, true);
      window.removeEventListener("csg:pwa-installable", syncModalPwaAttr);
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const finish = () => {
        backdrop.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
        }
      };
      if (!reduceMotion && backdrop.isConnected) {
        backdrop.classList.add("is-closing");
        card.classList.add("is-closing");
        window.setTimeout(finish, 140);
      } else {
        finish();
      }
    };
    backdrop._csgCloseModal = closeModal;
    const trapModalTab = (container, ev) => {
      const focusables = Array.from(
        container.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => {
        if (!el || el.hidden || el.getAttribute("aria-hidden") === "true") return false;
        const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
        return Boolean(r && r.width > 0 && r.height > 0);
      });
      if (!focusables.length) {
        ev.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (ev.shiftKey) {
        if (active === first || !container.contains(active)) {
          ev.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        ev.preventDefault();
        first.focus();
      }
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
      } else if (ev.key === "Tab") {
        trapModalTab(card, ev);
      }
    };
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    card.querySelector('[data-install-close="1"]')?.addEventListener("click", closeModal);
    pwaBtn?.addEventListener("click", () => {
      const showHint = () => {
        const hint = card.querySelector('[data-install-pwa-hint="1"]');
        if (hint) hint.style.display = "block";
      };
      if (isPwaPromptable() && typeof window.CSGPwa.promptInstall === "function") {
        Promise.resolve(window.CSGPwa.promptInstall())
          .then((res) => {
            if (res && (res.prompted || res.outcome === "accepted")) closeModal();
            else showHint();
          })
          .catch(showHint);
        return;
      }
      triggerPwaInstall(showHint);
    });
    const copyBtn = card.querySelector('[data-install-copy="1"]');
    copyBtn?.addEventListener("click", () => {
      const done = () => {
        copyBtn.innerHTML = CHECK_ICON_SVG;
        copyBtn.setAttribute("aria-label", "Copied install command");
        copyBtn.setAttribute("title", "Copied");
        copyBtn.dataset.copied = "1";
        window.setTimeout(() => {
          copyBtn.innerHTML = COPY_ICON_SVG;
          copyBtn.setAttribute("aria-label", "Copy install command");
          copyBtn.setAttribute("title", "Copy command");
          delete copyBtn.dataset.copied;
        }, 1600);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(INSTALL_CMD).then(done).catch(done);
      } else {
        done();
      }
    });

    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    document.addEventListener("keydown", onEsc, true);
    window.addEventListener("csg:pwa-installable", syncModalPwaAttr);
    const firstFocus = card.querySelector('[data-install-pwa="1"], [data-install-close="1"]') || card;
    if (firstFocus && typeof firstFocus.focus === "function") {
      try { firstFocus.focus({ preventScroll: true }); } catch (_) { firstFocus.focus(); }
    }
  };

  window.csgTriggerPwaInstall = triggerPwaInstall;
  window.csgOpenInstallModal = openInstallModal;

  const installBtn = document.querySelector('#csg-pwa-install-btn, [data-testid="window-control-install"]');
  if (installBtn) {
    installBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      triggerPwaInstall(openInstallModal);
    });
  }
}

export function hydrateShell() {
  if (typeof window !== "undefined") {
    if (window.__csgShellHydrated) return;
    window.__csgShellHydrated = true;
  }
  try {
  const body = document.body;
  setupWorkbenchZoom();
  trackGoogleSansFlex();
  setupPwaInstall();
  setupFestiveToggles();
  const deferFx = () => {
    startThreadsWallpaper();
    startChristmasSnow();
  };
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(deferFx);
  } else {
    window.setTimeout(deferFx, 0);
  }

  const mobileSidebarMedia =
    typeof window.matchMedia === "function" ? window.matchMedia("(max-width: 767px)") : null;
  const drawerSidebarMedia =
    typeof window.matchMedia === "function" ? window.matchMedia("(max-width: 1023px)") : null;
  const isDrawerViewport = () => {
    if (drawerSidebarMedia) return Boolean(drawerSidebarMedia.matches);
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    return vw <= 1023;
  };
  let desktopSidebarCollapsed = (() => {
    try {
      const sc = window.localStorage.getItem("csg.sidebar.collapsed");
      if (sc === "1" || sc === "true") return true;
      if (sc === "0" || sc === "false") return false;
      const sv = window.localStorage.getItem("csg.sidebar.visible");
      if (sv === "0") return true;
      if (sv === "1") return false;
    } catch (_) {}
    return body.dataset.sidebarCollapsed === "true" || document.documentElement.getAttribute("data-sidebar-collapsed") === "true";
  })();
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const applySidebarCollapsedState = (collapsed, opts = {}) => {
    const isCollapsed = Boolean(collapsed);
    const drawer = isDrawerViewport();
    const persist = opts.persist !== false;
    const notify = opts.notify !== false;
    const docEl = document.documentElement;
    if (drawer) {
      body.dataset.sidebarOpen = isCollapsed ? "false" : "true";
      body.dataset.sidebarCollapsed = isCollapsed ? "true" : "false";
    } else {
      delete body.dataset.sidebarOpen;
      desktopSidebarCollapsed = isCollapsed;
      body.dataset.sidebarCollapsed = isCollapsed ? "true" : "false";
      if (persist) {
        try {
          window.localStorage.setItem("csg.sidebar.collapsed", isCollapsed ? "1" : "0");
          window.localStorage.setItem("csg.sidebar.visible", isCollapsed ? "0" : "1");
        } catch (_) {}
      }
    }
    if (docEl) {
      docEl.setAttribute("data-sidebar-collapsed", isCollapsed ? "true" : "false");
      docEl.setAttribute("data-agy-sidebar-visible", isCollapsed ? "0" : "1");
    }
    const btn = document.getElementById("sidebar-toggle");
    if (btn) btn.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
    if (notify) {
      notifyCore(SHELL_EVENTS.toggleSidebar, isCollapsed ? "true" : "false");
    }
    window.dispatchEvent(new CustomEvent("csg:mobile-sidebar-change", { detail: { open: !isCollapsed } }));
    return isCollapsed;
  };
  const toggleSidebarAuthoritative = () => {
    const currentlyCollapsed = isDrawerViewport()
      ? (body.dataset.sidebarOpen !== "true" && body.dataset.sidebarCollapsed === "true")
      : (body.dataset.sidebarCollapsed === "true");
    return applySidebarCollapsedState(!currentlyCollapsed, {
      persist: !isDrawerViewport(),
      notify: true,
    });
  };
  window.CSGSidebarController = Object.freeze({
    isCollapsed: () => body.dataset.sidebarCollapsed === "true",
    isDrawer: isDrawerViewport,
    setCollapsed: (collapsed, opts) => applySidebarCollapsedState(collapsed, opts),
    toggle: () => toggleSidebarAuthoritative(),
  });
  const syncResponsiveSidebar = () => {
    if (isDrawerViewport()) {
      if (body.dataset.sidebarOpen !== "true") {
        applySidebarCollapsedState(true, { persist: false, notify: false });
      } else {
        applySidebarCollapsedState(false, { persist: false, notify: false });
      }
    } else {
      applySidebarCollapsedState(desktopSidebarCollapsed, { persist: false, notify: false });
    }
  };
  if (drawerSidebarMedia) {
    if (typeof drawerSidebarMedia.addEventListener === "function") {
      drawerSidebarMedia.addEventListener("change", syncResponsiveSidebar);
    } else if (typeof drawerSidebarMedia.addListener === "function") {
      drawerSidebarMedia.addListener(syncResponsiveSidebar);
    }
  } else if (mobileSidebarMedia) {
    if (typeof mobileSidebarMedia.addEventListener === "function") {
      mobileSidebarMedia.addEventListener("change", syncResponsiveSidebar);
    } else if (typeof mobileSidebarMedia.addListener === "function") {
      mobileSidebarMedia.addListener(syncResponsiveSidebar);
    }
  }
  window.addEventListener("resize", syncResponsiveSidebar, { passive: true });
  syncResponsiveSidebar();
  if (sidebarToggle && !sidebarToggle.dataset.csgSidebarToggleBound) {
    sidebarToggle.dataset.csgSidebarToggleBound = "1";
    sidebarToggle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleSidebarAuthoritative();
    });
  }

  const fullscreenToggle = document.getElementById("toggle-fullscreen-btn");
  if (fullscreenToggle && !fullscreenToggle.dataset.csgFullscreenBound) {
    fullscreenToggle.dataset.csgFullscreenBound = "1";
    const syncFullscreenAria = () => {
      const active = Boolean(document.fullscreenElement);
      fullscreenToggle.setAttribute("aria-pressed", active ? "true" : "false");
      fullscreenToggle.setAttribute("aria-label", active ? "Exit Fullscreen" : "Toggle Fullscreen");
    };
    document.addEventListener("fullscreenchange", syncFullscreenAria);
    syncFullscreenAria();
    fullscreenToggle.addEventListener("click", () => {
      try {
        const res = document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen();
        if (res && typeof res.catch === "function") res.catch(() => {});
      } catch (_) {}
    });
  }

  const auxToggle = document.getElementById("toggle-aux-sidebar");
  if (auxToggle) {
    auxToggle.addEventListener("click", () => {
      const open = body.dataset.auxOpen === "true";
      body.dataset.auxOpen = open ? "false" : "true";
      auxToggle.setAttribute("aria-expanded", open ? "false" : "true");
      notifyCore(SHELL_EVENTS.toggleAuxPanel, body.dataset.auxOpen);
    });
  }

  /* Inline split side-pane Terminal shortcut handler (never redirects to /terminal-standalone, #2006 item 1, #2153 item 4) */
  const toggleInlineTerminalPane = (forceOpen = false) => {
    const isOpen = body.dataset.auxOpen === "true";
    const hasVisibleTerm = Boolean(document.querySelector('[data-testid="aux-pane-terminal"]'));
    if (!forceOpen && isOpen && hasVisibleTerm) {
      body.dataset.auxOpen = "false";
      if (auxToggle) auxToggle.setAttribute("aria-expanded", "false");
      notifyCore(SHELL_EVENTS.toggleAuxPanel, "false");
      return;
    }
    if (typeof openAuxTabByKind === "function") {
      openAuxTabByKind("Terminal", "Terminal");
    } else {
      body.dataset.auxOpen = "true";
      if (auxToggle) auxToggle.setAttribute("aria-expanded", "true");
    }
    notifyCore(SHELL_EVENTS.toggleAuxPanel, "true");
  };
  window.addEventListener("csg:toggle-terminal-pane", (ev) => {
    const act = String(ev?.detail?.action || "");
    toggleInlineTerminalPane(act === "openNewTerminalTab" || act === "createSplitTerminal" || ev?.detail?.forceOpen === true);
  });
  document.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === "`" || ev.code === "Backquote" || (!ev.shiftKey && (ev.key === "j" || ev.key === "J")))) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      toggleInlineTerminalPane(ev.shiftKey);
    }
  }, true);

  const newConvBtn = document.getElementById("new-conversation-button");
  if (newConvBtn) {
    newConvBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      body.dataset.csgDestination = "NewRun";
      const homeScroll = document.getElementById("home-scroll");
      const homeGreeting = document.getElementById("home-greeting");
      const chatSlot = document.getElementById("csg-slot-chat");
      if (homeScroll) {
        homeScroll.hidden = false;
        homeScroll.removeAttribute("hidden");
        homeScroll.classList.remove("hidden");
        homeScroll.style.display = "";
      }
      if (homeGreeting) {
        homeGreeting.hidden = false;
        homeGreeting.removeAttribute("hidden");
        homeGreeting.classList.remove("hidden");
        homeGreeting.style.display = "";
      }
      if (chatSlot) {
        chatSlot.classList.add("hidden");
        chatSlot.style.display = "none";
        chatSlot.innerHTML = "";
      }
      window.dispatchEvent(new CustomEvent("csg:new-conversation"));
      const input = document.getElementById("csg-shell-prompt");
      if (input) input.focus({ preventScroll: true });
      notifyCore(SHELL_EVENTS.newConversation, "NewRun");
    });
  }
  window.addEventListener("csg:new-conversation", () => {
    const chatSlot = document.getElementById("csg-slot-chat");
    if (chatSlot) {
      chatSlot.classList.add("hidden");
      chatSlot.style.display = "none";
      chatSlot.innerHTML = "";
    }
  });
  try {
    const bootUrl = new URL(window.location.href);
    if (bootUrl.searchParams.get("new") === "1") {
      body.dataset.csgDestination = "NewRun";
      const homeScroll = document.getElementById("home-scroll");
      const homeGreeting = document.getElementById("home-greeting");
      const chatSlot = document.getElementById("csg-slot-chat");
      if (homeScroll) {
        homeScroll.hidden = false;
        homeScroll.removeAttribute("hidden");
        homeScroll.classList.remove("hidden");
        homeScroll.style.display = "";
      }
      if (homeGreeting) {
        homeGreeting.hidden = false;
        homeGreeting.removeAttribute("hidden");
        homeGreeting.classList.remove("hidden");
        homeGreeting.style.display = "";
      }
      if (chatSlot) {
        chatSlot.classList.add("hidden");
        chatSlot.style.display = "none";
        chatSlot.innerHTML = "";
      }
    }
  } catch (_) {}

  const tabstripNewTab = document.getElementById("tabstrip-new-tab");
  if (tabstripNewTab) {
    tabstripNewTab.addEventListener("click", (ev) => {
      ev.preventDefault();
      const homeScroll = document.getElementById("home-scroll");
      const chatSlot = document.getElementById("csg-slot-chat");
      const alreadyOnNewRun =
        body.dataset.csgDestination === "NewRun" &&
        Boolean(homeScroll) &&
        !homeScroll.hidden &&
        !homeScroll.classList.contains("hidden") &&
        (!chatSlot || chatSlot.classList.contains("hidden"));
      if (alreadyOnNewRun) {
        const input = document.getElementById("csg-shell-prompt");
        if (input) input.focus({ preventScroll: true });
        return;
      }
      document.getElementById("new-conversation-button")?.click();
    });
  }

  const bindClick = (id, eventId, label) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("click", (ev) => {
        if (el.tagName === "A") ev.preventDefault();
        notifyCore(eventId, label);
      });
    }
  };

  bindClick("automations-button", SHELL_EVENTS.navAutomations, "Automations");
  bindClick("plugins-button", SHELL_EVENTS.navPlugins, "Plugins");
  bindClick("projects-section-header", SHELL_EVENTS.togglePinned, "Projects");
  bindClick("conversations-section-header", SHELL_EVENTS.toggleUnread, "Conversations");
  bindClick("settings-button", SHELL_EVENTS.openSettings, "Settings");
  bindClick("sidebar-search-button", SHELL_EVENTS.openSearch, "Search");
  bindClick("titlebar-more-actions", SHELL_EVENTS.moreActions, "MoreActions");
  bindClick("ssh-machine-switcher-this-computer", SHELL_EVENTS.sshSwitchToThisComputer, "sshRemote.switchToThisComputer");

  setupShellDropdownsAndProjects();

  body.dataset.csgShellHydrated = "true";
  } catch (err) {
    if (typeof window !== "undefined") window.__csgShellHydrated = false;
    throw err;
  }
}

/* Interactive dropdowns, Create New Project, Settings sheet, and prompt submit (zero hardcoded fake rows) */
function setupShellDropdownsAndProjects() {
  let activePopover = null;
  let activeTrigger = null;
  let activeRepositionCleanup = null;

  const cleanupPopoverReposition = () => {
    if (typeof activeRepositionCleanup === "function") {
      try { activeRepositionCleanup(); } catch (_) {}
    }
    activeRepositionCleanup = null;
  };

  const closePopover = (opts = {}) => {
    cleanupPopoverReposition();
    const prevTrigger = activeTrigger;
    if (activePopover && activePopover.parentNode) {
      activePopover.parentNode.removeChild(activePopover);
    }
    try { window.CSGProfileDropdown?.close?.(); } catch {}
    const acctMenu = document.getElementById("agy-account-menu");
    if (acctMenu) {
      if (acctMenu.dataset.owner === "ui-accounts") acctMenu.hidden = true;
      else acctMenu.remove();
    }
    const acctBtn = document.getElementById("sidebar-account-footer-button");
    if (acctBtn) acctBtn.setAttribute("aria-expanded", "false");
    try { window.CSGMenus?.closeAll?.(); } catch {}
    const moreMenu = document.getElementById("titlebar-more-menu");
    if (moreMenu && moreMenu.parentNode) {
      moreMenu.parentNode.removeChild(moreMenu);
    }
    const moreBtnEl = document.getElementById("titlebar-more-actions");
    if (moreBtnEl) moreBtnEl.setAttribute("aria-expanded", "false");
    if (prevTrigger) prevTrigger.setAttribute("aria-expanded", "false");
    activePopover = null;
    activeTrigger = null;
    try { window.CSGOverlayCoordinator?.release?.("shell-popover"); } catch (_) {}
    if (opts && opts.restoreFocus && prevTrigger && prevTrigger.isConnected && typeof prevTrigger.focus === "function") {
      try { prevTrigger.focus({ preventScroll: true }); } catch (_) { prevTrigger.focus(); }
    }
  };

  window.addEventListener("csg:close-all-popovers", (ev) => {
    if (ev?.detail?.except !== "shell-popover" && activePopover) {
      closePopover();
    }
  });

  const POPOVER_CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="margin-left:auto;flex-shrink:0;"><path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path></svg>';

  const openPopover = (trigger, menuId, items, opts = {}) => {
    if (activeTrigger === trigger && activePopover) {
      closePopover();
      return null;
    }
    closePopover();
    try { window.CSGOverlayCoordinator?.claim?.("shell-popover", closePopover); } catch (_) {}
    const pop = document.createElement("div");
    pop.className = "csg-popover-menu";
    pop.setAttribute("role", opts.role || "menu");
    if (opts.ariaLabel) pop.setAttribute("aria-label", opts.ariaLabel);
    if (opts.ariaModal) pop.setAttribute("aria-modal", "true");
    pop.setAttribute("data-csg-popover", menuId);
    if (opts.renderCustom) {
      opts.renderCustom(pop, closePopover);
    } else {
      for (const it of items) {
        if (it.separator) {
          const sep = document.createElement("div");
          sep.setAttribute("role", "separator");
          sep.style.cssText = "height:1px;background:var(--border,rgba(255,255,255,0.1));margin:4px -4px;";
          pop.appendChild(sep);
          continue;
        }
        if (it.disabled) {
          const emptyRow = document.createElement("div");
          emptyRow.setAttribute("role", "presentation");
          emptyRow.style.cssText = "padding:6px 10px;font-size:12px;color:var(--muted-foreground,#87888f);user-select:none;";
          emptyRow.textContent = it.label;
          pop.appendChild(emptyRow);
          continue;
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "csg-popover-item";
        btn.setAttribute("role", "menuitem");
        btn.tabIndex = -1;
        if (it.active) btn.setAttribute("data-active", "1");
        if (it.iconHtml) {
          const holder = document.createElement("span");
          holder.style.display = "inline-flex";
          holder.style.alignItems = "center";
          holder.style.flexShrink = "0";
          holder.innerHTML = it.iconHtml;
          btn.appendChild(holder);
        } else if (it.icon) {
          const ico = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          ico.setAttribute("width", "16");
          ico.setAttribute("height", "16");
          ico.setAttribute("fill", "currentColor");
          ico.setAttribute("aria-hidden", "true");
          ico.style.flexShrink = "0";
          const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
          use.setAttribute("href", "#" + it.icon);
          ico.appendChild(use);
          btn.appendChild(ico);
        }
        if (it.desc) {
          const wrap = document.createElement("span");
          wrap.style.display = "flex";
          wrap.style.flexDirection = "column";
          wrap.style.alignItems = "flex-start";
          wrap.style.flex = "1 1 auto";
          wrap.style.minWidth = "0";
          btn.style.minHeight = "46.5625px";
          btn.style.padding = "6px 8px";
          const title = document.createElement("span");
          title.textContent = it.label;
          const desc = document.createElement("span");
          desc.className = "csg-popover-item-desc";
          desc.textContent = it.desc;
          wrap.appendChild(title);
          wrap.appendChild(desc);
          btn.appendChild(wrap);
        } else {
          const lbl = document.createElement("span");
          lbl.style.flex = "1 1 auto";
          lbl.style.minWidth = "0";
          lbl.style.textAlign = "left";
          lbl.textContent = it.label;
          btn.appendChild(lbl);
        }
        if (it.active) {
          const chk = document.createElement("span");
          chk.style.display = "inline-flex";
          chk.style.alignItems = "center";
          chk.style.marginLeft = "auto";
          chk.style.flexShrink = "0";
          chk.innerHTML = POPOVER_CHECK_SVG;
          btn.appendChild(chk);
        }
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          closePopover();
          if (typeof it.onSelect === "function") it.onSelect(it);
        });
        pop.appendChild(btn);
      }
    }
    pop.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closePopover();
        if (trigger && typeof trigger.focus === "function") trigger.focus();
        return;
      }
      const menuItems = Array.from(pop.querySelectorAll('[role="menuitem"]:not([disabled])'));
      if (!menuItems.length) return;
      const curIdx = menuItems.indexOf(document.activeElement);
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        ev.stopPropagation();
        menuItems[(curIdx + 1 + menuItems.length) % menuItems.length].focus();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        ev.stopPropagation();
        menuItems[(curIdx - 1 + menuItems.length) % menuItems.length].focus();
      } else if (ev.key === "Home") {
        ev.preventDefault();
        ev.stopPropagation();
        menuItems[0].focus();
      } else if (ev.key === "End") {
        ev.preventDefault();
        ev.stopPropagation();
        menuItems[menuItems.length - 1].focus();
      } else if (ev.key === "Tab") {
        ev.preventDefault();
        ev.stopPropagation();
        const delta = ev.shiftKey ? -1 : 1;
        menuItems[(curIdx + delta + menuItems.length) % menuItems.length].focus();
      }
    });
    /* Animation handled by shell_append.css (.csg-popover-menu[data-csg-side]) */
    document.body.appendChild(pop);
    const positionPopover = () => {
      if (!pop.isConnected || !trigger || !trigger.isConnected) return;
      const tr = trigger.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      const anchorTop = opts.anchorTopEl && opts.anchorTopEl.isConnected
        ? opts.anchorTopEl.getBoundingClientRect().top
        : tr.top;
      const gap = 6;
      const placeAbove = opts.above || tr.bottom + pr.height + gap > window.innerHeight;
      const left = Math.max(8, Math.min(window.innerWidth - pr.width - 8, opts.alignRight ? tr.right - pr.width : tr.left));
      const top = placeAbove
        ? Math.max(40, Math.min(tr.top, anchorTop) - pr.height - gap)
        : Math.max(8, Math.min(window.innerHeight - pr.height - 8, tr.bottom + gap));
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
      pop.style.transformOrigin = `${placeAbove ? "bottom" : "top"} ${opts.alignRight ? "right" : "left"}`;
      pop.setAttribute("data-csg-side", placeAbove ? "top" : "bottom");
    };
    positionPopover();
    let repositionRaf = 0;
    const scheduleReposition = () => {
      if (repositionRaf) return;
      repositionRaf = requestAnimationFrame(() => {
        repositionRaf = 0;
        positionPopover();
      });
    };
    window.addEventListener("resize", scheduleReposition, { passive: true });
    let layoutObserver = null;
    if (typeof ResizeObserver === "function") {
      layoutObserver = new ResizeObserver(scheduleReposition);
      const mainSheet = document.getElementById("main-sheet");
      const sidebarWrap = document.getElementById("sidebar-pane-wrap");
      if (mainSheet) layoutObserver.observe(mainSheet);
      if (sidebarWrap) layoutObserver.observe(sidebarWrap);
      layoutObserver.observe(pop);
    }
    activeRepositionCleanup = () => {
      if (repositionRaf) {
        cancelAnimationFrame(repositionRaf);
        repositionRaf = 0;
      }
      window.removeEventListener("resize", scheduleReposition);
      if (layoutObserver) {
        layoutObserver.disconnect();
        layoutObserver = null;
      }
    };
    trigger.setAttribute("aria-expanded", "true");
    activePopover = pop;
    activeTrigger = trigger;
    const firstFocus = opts.initialFocusSelector
      ? pop.querySelector(opts.initialFocusSelector)
      : (pop.querySelector('[role="menuitem"][data-active="1"]') || pop.querySelector('[role="menuitem"]'));
    if (firstFocus && typeof firstFocus.focus === "function") {
      try { firstFocus.focus({ preventScroll: true }); } catch (_) { firstFocus.focus(); }
    }
    return pop;
  };

  document.addEventListener("click", (ev) => {
    if (activePopover && !activePopover.contains(ev.target) && (!activeTrigger || !activeTrigger.contains(ev.target))) {
      closePopover();
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !ev.defaultPrevented) {
      if (document.getElementById("csg-search-dialog")) return;
      if (document.getElementById("csg-settings-dialog")?.getAttribute("data-open") !== null && document.getElementById("csg-settings-dialog")?.offsetParent) {
        if (!activePopover && !document.getElementById("titlebar-more-menu")) return;
      }
      if (activePopover || document.getElementById("titlebar-more-menu")) {
        const prevTrigger = activeTrigger;
        ev.preventDefault();
        ev.stopPropagation();
        closePopover();
        if (prevTrigger && typeof prevTrigger.focus === "function" && document.contains(prevTrigger)) {
          try { prevTrigger.focus({ preventScroll: true }); } catch (_) { prevTrigger.focus(); }
        }
      }
    }
  }, true);

  /* 1. Projects list state (persisted in localStorage, empty by default) */
  const PROJECTS_KEY = "csg_user_projects_v1";
  const loadProjects = () => {
    try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const saveProjects = (list) => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
    } catch {}
  };
  /* Delegated clicks on #csg-conversations-list and #csg-projects-list (SSR + hydrated rows, #2032 item 1) */
  const setupDelegatedSidebarLists = () => {
    const convList = document.getElementById("csg-conversations-list");
    if (convList && convList.dataset.csgDelegatedConv !== "1") {
      convList.dataset.csgDelegatedConv = "1";
      convList.addEventListener("click", (ev) => {
        const row = ev.target && ev.target.closest
          ? ev.target.closest('[data-testid="conversation-row-sidebar"], .agy-sidebar-row, [data-conversation-id], [data-conv-id], [data-row-id], [data-cascade-id]')
          : null;
        if (!row || !convList.contains(row)) return;
        const cid =
          row.getAttribute("data-conversation-id") ||
          row.getAttribute("data-conv-id") ||
          row.getAttribute("data-row-id") ||
          row.getAttribute("data-cascade-id") ||
          "";
        if (!cid) return;
        ev.preventDefault();
        for (const el of convList.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row')) {
          el.removeAttribute("data-selected");
        }
        row.setAttribute("data-selected", "true");
        const title =
          row.getAttribute("data-title") ||
          row.querySelector(".truncate")?.textContent?.trim() ||
          row.textContent?.trim() ||
          "Conversation";
        const project = row.getAttribute("data-project") || row.getAttribute("data-workspace") || "";
        if (typeof openDevboxConversation === "function") openDevboxConversation(cid, title, project);
      });
    }

    const projList = document.getElementById("csg-projects-list");
    if (projList && projList.dataset.csgDelegatedProj !== "1") {
      projList.dataset.csgDelegatedProj = "1";
      projList.addEventListener("click", (ev) => {
        const convRow = ev.target && ev.target.closest ? ev.target.closest("[data-csg-proj-conv-id]") : null;
        if (convRow && projList.contains(convRow)) {
          ev.preventDefault();
          const cid = convRow.getAttribute("data-csg-proj-conv-id") || "";
          const title = convRow.getAttribute("data-title") || convRow.textContent?.trim() || "Conversation";
          const proj = convRow.getAttribute("data-project") || "";
          if (cid && typeof openDevboxConversation === "function") openDevboxConversation(cid, title, proj);
          return;
        }

        const projRow = ev.target && ev.target.closest ? ev.target.closest('[data-testid="project-row-sidebar"]') : null;
        if (!projRow || !projList.contains(projRow)) return;
        ev.preventDefault();
        const projName =
          projRow.getAttribute("data-project-name") ||
          projRow.getAttribute("data-project") ||
          projRow.querySelector(".truncate")?.textContent?.trim() ||
          projRow.textContent?.trim() ||
          "";
        for (const el of projList.querySelectorAll('[data-testid="project-row-sidebar"]')) {
          el.removeAttribute("data-selected");
        }
        projRow.setAttribute("data-selected", "true");
        const wsLabel = document.getElementById("csg-workspace-label");
        if (wsLabel && projName) wsLabel.textContent = projName;
        window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: { name: projName, id: projRow.getAttribute("data-project-id") || projName } }));

        const existing = projRow.nextElementSibling;
        if (existing && existing.getAttribute("data-csg-proj-children") === "1") {
          existing.remove();
          projRow.setAttribute("aria-expanded", "false");
          return;
        }
        projRow.setAttribute("aria-expanded", "true");
        const box = document.createElement("div");
        box.setAttribute("data-csg-proj-children", "1");
        box.className = "flex flex-col gap-0.5 pl-4 py-0.5";

        const populate = (convs) => {
          const norm = projName.toLowerCase();
          const projMatches = (c) => {
            const p = String(c?.project || c?.project_name || c?.workspace || c?.repo || c?.project_id || "").toLowerCase();
            return norm && p && (p === norm || p.endsWith("/" + norm));
          };
          const byId = new Map();
          const merged = [];
          const addConv = (c, forcePinned) => {
            if (!c || typeof c !== "object") return;
            const cid = String(c.id || c.conversation_id || c.cascade_id || "");
            if (cid && byId.has(cid)) {
              if (forcePinned || c.pinned) byId.get(cid).pinned = true;
              return;
            }
            const entry = forcePinned ? { ...c, pinned: true } : { ...c };
            if (cid) byId.set(cid, entry);
            merged.push(entry);
          };
          for (const c of (convs || [])) addConv(c, false);
          const ssrPinned = window.__CSG_SSR_STATE__ && Array.isArray(window.__CSG_SSR_STATE__.pinned)
            ? window.__CSG_SSR_STATE__.pinned
            : [];
          for (const c of ssrPinned) addConv(c, true);
          const tabStrip = document.getElementById("agy-browser-tabstrip");
          if (tabStrip) {
            for (const tab of tabStrip.querySelectorAll(".agy-tab")) {
              const tid = String(tab.getAttribute("data-conversation-id") || tab.getAttribute("data-id") || "").trim();
              const tproj = String(tab.getAttribute("data-project") || tab.getAttribute("data-workspace") || "").trim();
              if (!tid || !tproj) continue;
              addConv({ id: tid, project: tproj, pinned: true }, true);
            }
          }
          const matched = merged.filter(projMatches);
          const pinnedCount = matched.filter((c) => Boolean(c.pinned)).length;
          const unpinned = matched.filter((c) => !c.pinned);
          box.innerHTML = "";
          if (!unpinned.length) {
            const emptyLabel = pinnedCount === 1
              ? "1 pinned conversation"
              : pinnedCount > 1
                ? `${pinnedCount} pinned conversations`
                : "No conversations";
            box.innerHTML = `<div class="px-2 py-1 text-xs text-muted-foreground select-none">${emptyLabel}</div>`;
            return;
          }
          const renderSlice = (showAll) => {
            box.innerHTML = "";
            const limit = showAll ? unpinned.length : Math.min(5, unpinned.length);
            for (const c of unpinned.slice(0, limit)) {
              const cid = String(c.id || c.conversation_id || c.cascade_id || "");
              if (!cid) continue;
              const title = String(c.title || c.summary || cid.slice(0, 8));
              const ts = parseTimestampMs(c.updated_at || c.last_modified_time || c.timestamp);
              const age = ts ? formatTabAge(ts) : "";
              const item = document.createElement("button");
              item.type = "button";
              item.className = "agy-sidebar-row flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs text-sidebar-foreground/85 hover:bg-sidebar-muted hover:text-sidebar-foreground cursor-pointer border-0 bg-transparent";
              item.setAttribute("data-csg-proj-conv-id", cid);
              item.setAttribute("data-title", title);
              item.setAttribute("data-project", projName);
              item.innerHTML = `<span class="truncate">${escapeChatHtml(title)}</span>` + (age ? `<span class="shrink-0 text-[11px] text-muted-foreground tabular-nums">${escapeChatHtml(age)}</span>` : "");
              box.appendChild(item);
            }
            if (!showAll && unpinned.length > 5) {
              const moreBtn = document.createElement("button");
              moreBtn.type = "button";
              moreBtn.className = "flex w-full items-center rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground hover:bg-sidebar-muted cursor-pointer border-0 bg-transparent";
              moreBtn.textContent = `Show ${unpinned.length - 5} more`;
              moreBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                renderSlice(true);
              });
              box.appendChild(moreBtn);
            }
          };
          renderSlice(false);
        };

        box.innerHTML = `<div class="px-2 py-1 text-xs text-muted-foreground select-none">Loading...</div>`;
        fetch(`${ENV_API_BASE}/api/conversations?limit=60`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            const list = Array.isArray(data?.conversations) ? data.conversations : Array.isArray(data) ? data : [];
            if (list.length) {
              rememberConvMeta(list);
              populate(list);
            } else {
              const cached = [];
              if (typeof convMetaCache !== "undefined" && convMetaCache) {
                for (const [id, meta] of convMetaCache.entries()) cached.push({ id, title: meta.title, project: meta.project, pinned: meta.pinned, updated_at: meta.updated_at });
              }
              populate(cached);
            }
          })
          .catch(() => {
            const cached = [];
            if (typeof convMetaCache !== "undefined" && convMetaCache) {
              for (const [id, meta] of convMetaCache.entries()) cached.push({ id, title: meta.title, project: meta.project, pinned: meta.pinned, updated_at: meta.updated_at });
            }
            populate(cached);
          });
        projRow.insertAdjacentElement("afterend", box);
      });
    }
  };
  setupDelegatedSidebarLists();
  preHydrationQueue.flush("sidebar");

  const loadAllSavedProjects = () => {
    const out = [];
    const seen = new Set();
    const pushItem = (p) => {
      if (!p) return;
      const name = String(typeof p === "string" ? p : (p.name || p.label || p.id || "")).trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (key === "no project" || key === "select project" || key === "project" || seen.has(key)) return;
      seen.add(key);
      out.push(typeof p === "string" ? { id: `proj-${key}`, name } : { ...p, name });
    };
    const synced = Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : [];
    const ssrList = Array.isArray(window.__CSG_SSR_STATE__?.projects) ? window.__CSG_SSR_STATE__.projects : [];
    for (const p of synced) pushItem(p);
    for (const p of ssrList) pushItem(p);
    for (const p of loadProjects()) pushItem(p);
    try {
      const sbRaw = localStorage.getItem("csg_sidebar_projects");
      const sbList = sbRaw ? JSON.parse(sbRaw) : [];
      if (Array.isArray(sbList)) {
        for (const p of sbList) pushItem(p);
      }
    } catch {}
    return out;
  };

  const renderProjects = () => {
    const listEl = document.getElementById("csg-projects-list");
    if (!listEl) return;
    const projects = loadAllSavedProjects();
    if (!projects.length) {
      if (listEl.querySelector('[data-testid="project-row-sidebar"], .agy-sidebar-row, [data-project-name]')) return;
      listEl.innerHTML =
        '<div data-empty-section="projects" class="flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-muted-foreground select-none">' +
        '<span>No projects yet</span>' +
        '<button type="button" data-action="empty-add-project" class="csg-mobile-only-add-project px-1.5 py-0.5 rounded text-xs text-foreground hover:bg-sidebar-muted cursor-pointer border-0 bg-transparent">Add Project</button>' +
        '</div>';
      const emptyAddBtn = listEl.querySelector('[data-action="empty-add-project"]');
      if (emptyAddBtn) {
        emptyAddBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          document.querySelector('[data-testid="sidebar-add-project-button"]')?.click();
        });
      }
      return;
    }
    if (listEl.querySelector('[data-testid="project-row-sidebar"], .agy-sidebar-row, [data-project-name]')) return;
    listEl.innerHTML = "";
    for (const proj of projects) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "csg-conv-row w-full text-left";
      row.setAttribute("data-testid", "project-row-sidebar");
      row.setAttribute("data-project-name", proj.name);
      row.textContent = proj.name;
      listEl.appendChild(row);
    }
  };
  renderProjects();

  const addProjBtn = document.querySelector('[data-testid="sidebar-add-project-button"]');
  if (addProjBtn) {
    addProjBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(addProjBtn, "create-project", [], {
        role: "dialog",
        ariaLabel: "Create New Project",
        renderCustom: (pop, close) => {
          pop.style.padding = "8px";
          pop.style.gap = "6px";
          const title = document.createElement("div");
          title.textContent = "Create New Project";
          title.style.fontSize = "12px";
          title.style.fontWeight = "500";
          const input = document.createElement("input");
          input.type = "text";
          input.className = "csg-popover-input";
          input.placeholder = "Project name (e.g. my-app)";
          input.setAttribute("aria-label", "Project name");
          const submitBtn = document.createElement("button");
          submitBtn.type = "button";
          submitBtn.className = "csg-popover-item";
          submitBtn.setAttribute("data-active", "1");
          submitBtn.style.justifyContent = "center";
          submitBtn.textContent = "Create Project";
          const commit = () => {
            const name = input.value.trim();
            if (!name) return;
            const list = loadProjects();
            const proj = { id: "proj-" + Date.now(), name };
            list.unshift(proj);
            saveProjects(list);
            try {
              const sbRaw = localStorage.getItem("csg_sidebar_projects");
              const sbList = sbRaw ? JSON.parse(sbRaw) : [];
              const mergedSb = Array.isArray(sbList) ? sbList.filter((p) => p && String(p.name || "").toLowerCase() !== name.toLowerCase()) : [];
              mergedSb.unshift(proj);
              localStorage.setItem("csg_sidebar_projects", JSON.stringify(mergedSb));
            } catch (_) {}
            const listEl = document.getElementById("csg-projects-list");
            if (listEl && listEl.querySelector('[data-empty-section="projects"]')) {
              listEl.innerHTML = "";
            }
            renderProjects();
            const wsLabel = document.getElementById("csg-workspace-label");
            if (wsLabel) wsLabel.textContent = name;
            try { localStorage.setItem("csg_active_project", name); } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:project-created", { detail: { project: proj, ...proj } }));
            window.dispatchEvent(new CustomEvent("csg:projects-updated", { detail: loadAllSavedProjects() }));
            window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: { name } }));
            close();
          };
          submitBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            commit();
          });
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          });
          pop.appendChild(title);
          pop.appendChild(input);
          pop.appendChild(submitBtn);
          window.setTimeout(() => input.focus(), 0);
        },
      });
    });
  }

  /* 2. Add Context (+) dropdown */
  const addCtxBtn = document.querySelector('button[aria-label="Add Context"]');
  if (addCtxBtn) {
    addCtxBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const prompt = document.getElementById("csg-shell-prompt");
      const insertToken = (tok) => {
        if (!prompt) return;
        const cur = String(prompt.value ?? prompt.textContent ?? "");
        const next = (cur ? cur + " " : "") + tok + " ";
        if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = next;
        else prompt.textContent = next;
        prompt.focus();
      };
      openPopover(
        addCtxBtn,
        "add-context",
        [
          { label: "Attach Image / File", icon: "csg-icon-00", onSelect: () => window.dispatchEvent(new CustomEvent("csg:open-file-picker")) },
          { label: "Files & Folders", icon: "csg-icon-76", onSelect: () => insertToken("@file:") },
          { label: "Code Selection", icon: "csg-icon-00", onSelect: () => insertToken("@code:") },
          { label: "Terminal Output", icon: "csg-icon-87", onSelect: () => insertToken("@terminal") },
          { label: "Web URL", icon: "csg-icon-86", onSelect: () => insertToken("@url:") },
          { label: "MCP Resources", icon: "csg-icon-02", onSelect: () => insertToken("@mcp:") },
        ],
        { above: true }
      );
    });
  }

  /* 3. Model selector dropdown */
  const modelBtn = document.querySelector('#csg-model-selector-trigger, [data-testid="model-selector-trigger"], button[aria-label^="Select model"]');
  if (modelBtn) {
    let models = [
      { family: "Orchestrator", variant: "Gemini Neon Medium" },
      { family: "Orchestrator", variant: "Gemini Neon High" },
      { family: "Gemini", variant: "Carbon Flash" },
      { family: "Claude", variant: "Sonnet 5.5" },
      { family: "OpenAI", variant: "GPT-5.2 Codex" },
    ];
    const DEFAULT_ORCHESTRATOR_VARIANT = "Gemini Neon Medium";
    const ORCHESTRATOR_EXACT_RE = /^(?:model[_-])?orchestrator$/i;
    const ORCHESTRATOR_PREFIX_RE = /^(?:model[_-])?orchestrator(?:[-_\s]+)(.+)$/i;
    let currentModel = `Orchestrator ${DEFAULT_ORCHESTRATOR_VARIANT}`;
    const cleanModelPrefix = (s) => String(s || "").replace(/\s+/g, " ").trim().replace(/^antigravity\s+/i, "");
    const formatOrchVariant = (raw) => {
      let s = cleanModelPrefix(raw);
      if (!s) return "";
      const prefixed = s.match(ORCHESTRATOR_PREFIX_RE);
      if (prefixed) s = prefixed[1].trim();
      if (!s || ORCHESTRATOR_EXACT_RE.test(s)) return "";
      if (!/\s/.test(s) && /[-_]/.test(s)) {
        return s
          .split(/[-_]+/)
          .filter(Boolean)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
          .join(" ");
      }
      return s;
    };
    const isPlaceholderModel = (txt) => {
      const s = String(txt || "").replace(/\s+/g, " ").trim();
      return !s || /^(?:select model|no model selected)$/i.test(s);
    };
    const isBareOrchestratorModel = (txt) => {
      const s = cleanModelPrefix(txt);
      return ORCHESTRATOR_EXACT_RE.test(s);
    };
    const normalizeModelPillParts = (fullStr, explicitSub = "") => {
      const cleaned = cleanModelPrefix(fullStr);
      if (!cleaned || isPlaceholderModel(cleaned)) return null;
      const isOrchExact = ORCHESTRATOR_EXACT_RE.test(cleaned);
      const orchMatch = cleaned.match(ORCHESTRATOR_PREFIX_RE);
      if (isOrchExact || orchMatch) {
        const sub =
          (orchMatch ? formatOrchVariant(orchMatch[1]) : "") ||
          formatOrchVariant(explicitSub) ||
          DEFAULT_ORCHESTRATOR_VARIANT;
        return { primary: "Orchestrator", sub, full: `Orchestrator ${sub}` };
      }
      const cleanSub = cleanModelPrefix(explicitSub);
      if (cleanSub && !cleaned.toLowerCase().endsWith(cleanSub.toLowerCase())) {
        return { primary: cleaned, sub: cleanSub, full: `${cleaned} ${cleanSub}` };
      }
      const parts = cleaned.split(" ");
      if (parts.length > 1) {
        return { primary: parts[0], sub: parts.slice(1).join(" "), full: cleaned };
      }
      return { primary: cleaned, sub: "", full: cleaned };
    };
    const applyModelLabelToBtn = (fullStr, explicitSub = "") => {
      const parts = normalizeModelPillParts(fullStr, explicitSub);
      if (!parts) return;
      currentModel = parts.full;
      const nestedLabel = modelBtn.querySelector("#csg-composer-model-label");
      if (nestedLabel) {
        nestedLabel.textContent = parts.sub ? `${parts.primary} ` : parts.primary;
        if (parts.sub) {
          const subSpan = document.createElement("span");
          subSpan.id = "csg-composer-model-sublabel";
          subSpan.className = "opacity-70";
          subSpan.textContent = parts.sub;
          nestedLabel.appendChild(subSpan);
        }
      } else {
        const primarySpan =
          modelBtn.querySelector('[data-testid="model-selector-trigger-label"], [data-role="model-selector-trigger-label"]') ||
          modelBtn.querySelector("span");
        const allSpans = Array.from(modelBtn.querySelectorAll("span"));
        let subSpan =
          modelBtn.querySelector("#csg-composer-model-sublabel") ||
          allSpans.find((sp) => sp !== primarySpan && (!primarySpan || !primarySpan.contains(sp)) && sp.classList.contains("opacity-70")) ||
          allSpans.find((sp) => sp !== primarySpan && (!primarySpan || !primarySpan.contains(sp)));
        if (primarySpan && subSpan && primarySpan.contains(subSpan)) {
          primarySpan.textContent = parts.sub ? `${parts.primary} ` : parts.primary;
          if (parts.sub) {
            subSpan.className = "opacity-70";
            subSpan.textContent = parts.sub;
            primarySpan.appendChild(subSpan);
          }
        } else if (primarySpan) {
          primarySpan.textContent = parts.primary;
          if (subSpan) {
            subSpan.textContent = parts.sub || "";
          } else if (parts.sub) {
            subSpan = document.createElement("span");
            subSpan.className = "opacity-70";
            subSpan.textContent = parts.sub;
            primarySpan.insertAdjacentElement("afterend", subSpan);
          }
        }
      }
      modelBtn.setAttribute("aria-label", `Select model, current: ${parts.full}`);
      modelBtn.setAttribute("data-model-selected", "true");
      modelBtn.setAttribute("data-model-label", parts.full);
    };
    try {
      const savedModel = cleanModelPrefix(window.localStorage.getItem("csg_active_model"));
      if (savedModel) {
        applyModelLabelToBtn(savedModel);
      } else {
        const ssrEl = document.getElementById("__CSG_SSR_STATE__");
        const ssrData = ssrEl ? JSON.parse(ssrEl.textContent || "{}") : null;
        const convHint = cleanModelPrefix(
          ssrData?.active_chat?.model_label ||
          ssrData?.active_chat?.model ||
          ssrData?.active_chat?.active_model ||
          ssrData?.active_model ||
          ""
        );
        if (convHint) {
          applyModelLabelToBtn(convHint);
        } else if (ssrData?.authenticated && (isPlaceholderModel(modelBtn.textContent) || isBareOrchestratorModel(modelBtn.textContent))) {
          applyModelLabelToBtn(currentModel);
        }
      }
    } catch (_) {}
    const syncModelsFromList = (list) => {
      if (!Array.isArray(list) || !list.length) return;
      const mapped = list.map((m) => {
        if (typeof m === "string") {
          const norm = normalizeModelPillParts(m);
          return norm ? { family: norm.primary, variant: norm.sub || norm.primary } : { family: "Model", variant: m };
        }
        const label = m.label || m.name || m.id || "";
        const family = m.family || m.provider || (/^orchestrator\b/i.test(label) ? "Orchestrator" : "Model");
        const rawVariant = m.variant || m.sub || m.sublabel || (label.startsWith(family + " ") ? label.slice(family.length + 1) : label);
        const norm = normalizeModelPillParts(
          family === "Orchestrator" && !/^orchestrator\b/i.test(label) ? `Orchestrator ${rawVariant}` : label,
          rawVariant
        );
        if (norm && norm.primary === "Orchestrator") {
          return { family: "Orchestrator", variant: norm.sub, id: m.id || norm.full, isDefault: Boolean(m.default || m.selected || m.active) };
        }
        return { family, variant: rawVariant, id: m.id || label, isDefault: Boolean(m.default || m.selected || m.active) };
      }).filter((m) => m.variant);
      if (mapped.length) {
        models = mapped;
        if (isPlaceholderModel(modelBtn.textContent) || isBareOrchestratorModel(modelBtn.textContent)) {
          const def =
            mapped.find((m) => m.isDefault) ||
            mapped.find((m) => /orchestrator|neon/i.test(`${m.family} ${m.variant}`)) ||
            mapped[0];
          if (def) {
            const full = def.family && def.variant && def.family !== def.variant && def.family !== "Model"
              ? `${def.family} ${def.variant}`
              : (def.variant || def.family);
            applyModelLabelToBtn(full);
          }
        }
      }
    };
    if (Array.isArray(window.csgSyncedModels) && window.csgSyncedModels.length) {
      syncModelsFromList(window.csgSyncedModels);
    }
    window.addEventListener("csg:models-updated", (ev) => {
      const list = ev?.detail?.models || ev?.detail || window.csgSyncedModels;
      syncModelsFromList(list);
    });
    let gemIconSeq = 0;
    const getModelFamilyIconSvg = (family, label) => {
      const key = `${family || ""} ${label || ""}`.toLowerCase();
      if (key.includes("claude") || key.includes("anthropic")) {
        return '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo" style="display:block;width:14px;height:14px;color:#d97757;"><path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"/></svg>';
      }
      if (key.includes("openai") || key.includes("chatgpt") || key.includes("gpt-") || key.includes("codex") || key.includes("o3") || key.includes("o4")) {
        return '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="chatgpt" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#10a37f" class="shrink-0 select-none agy-openai-logo" style="display:block;width:14px;height:14px;color:#10a37f;"><path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="#10a37f"/></svg>';
      }
      if (key.includes("kali") || key.includes("minimax")) {
        return '<img src="/brand/svg/darkmatter-logo.svg" width="14" height="14" alt="" aria-hidden="true" style="display:block;width:14px;height:14px;flex-shrink:0;" />';
      }
      if (key.includes("gemini") || key.includes("orchestrator") || key.includes("neon") || key.includes("carbon") || key.includes("hydrogen")) {
        const gid = `csg-sh-gem-${++gemIconSeq}-`;
        return `<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo" style="display:block;width:14px;height:14px;"><defs><linearGradient id="${gid}base" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#EA4335"/><stop offset="35%" stop-color="#FBBC04"/><stop offset="68%" stop-color="#34A853"/><stop offset="100%" stop-color="#4285F4"/></linearGradient><radialGradient id="${gid}r" cx="50%" cy="6%" r="46%"><stop offset="0%" stop-color="#EA4335"/><stop offset="45%" stop-color="#EA4335" stop-opacity="0.85"/><stop offset="100%" stop-color="#EA4335" stop-opacity="0"/></radialGradient><radialGradient id="${gid}y" cx="6%" cy="50%" r="46%"><stop offset="0%" stop-color="#FBBC04"/><stop offset="45%" stop-color="#FBBC04" stop-opacity="0.85"/><stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/></radialGradient><radialGradient id="${gid}g" cx="50%" cy="94%" r="46%"><stop offset="0%" stop-color="#34A853"/><stop offset="45%" stop-color="#34A853" stop-opacity="0.85"/><stop offset="100%" stop-color="#34A853" stop-opacity="0"/></radialGradient><radialGradient id="${gid}b" cx="94%" cy="50%" r="46%"><stop offset="0%" stop-color="#4285F4"/><stop offset="45%" stop-color="#4285F4" stop-opacity="0.85"/><stop offset="100%" stop-color="#4285F4" stop-opacity="0"/></radialGradient></defs><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${gid}base)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${gid}r)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${gid}y)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${gid}g)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${gid}b)"/></svg>`;
      }
      return '<img src="/brand/svg/darkmatter-logo.svg" width="14" height="14" alt="" aria-hidden="true" style="display:block;width:14px;height:14px;flex-shrink:0;" />';
    };

    const openFallbackModelPopover = () => {
      if (Array.isArray(window.csgSyncedModels) && window.csgSyncedModels.length) {
        syncModelsFromList(window.csgSyncedModels);
      }
      openPopover(
        modelBtn,
        "model-picker",
        models.map((m) => {
          const full = m.family && m.variant && m.family !== m.variant ? `${m.family} ${m.variant}` : (m.variant || m.family);
          const famIcon = getModelFamilyIconSvg(m.family, full);
          return {
            label: full,
            iconHtml: famIcon,
            active: full === currentModel,
            onSelect: () => {
              const leadingSvg = modelBtn.querySelector("svg, img");
              if (leadingSvg) {
                const tmp = document.createElement("span");
                tmp.innerHTML = famIcon;
                if (tmp.firstElementChild) leadingSvg.replaceWith(tmp.firstElementChild);
              }
              applyModelLabelToBtn(full, m.variant);
              try {
                window.localStorage.setItem("csg_active_model", currentModel);
              } catch (_) {}
              window.dispatchEvent(new CustomEvent("csg:model-selected", { detail: { ...m, full: currentModel } }));
            },
          };
        }).concat([
          {
            label: "View Usage",
            icon: "csg-icon-01",
            onSelect: () => {
              if (typeof toggleFloatingOverviewUsage === "function") toggleFloatingOverviewUsage();
              else window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
            },
          },
        ]),
        { above: true }
      );
    };

    const syncModelBtnIcon = (family, label) => {
      const leadingSvg = modelBtn.querySelector("svg");
      if (!leadingSvg) return;
      const tmp = document.createElement("span");
      tmp.innerHTML = getModelFamilyIconSvg(family, label);
      if (tmp.firstElementChild) leadingSvg.replaceWith(tmp.firstElementChild);
    };
    if (!modelBtn.querySelector('svg[data-agy-model-logo="gemini"]')) {
      syncModelBtnIcon(currentModel, currentModel);
    }
    window.addEventListener("csg:model-selected", (ev) => {
      const d = ev?.detail || {};
      const fam = String(d.family || d.provider || "").trim();
      const label = String(d.full || d.label || d.name || d.variant || d.id || currentModel).trim();
      const sub = String(
        d.sub ||
        d.sublabel ||
        d.subtitle ||
        (d.variant && d.variant !== label ? d.variant : "") ||
        (ORCHESTRATOR_EXACT_RE.test(cleanModelPrefix(label)) ? (d.id || "") : "")
      ).trim();
      if (label) {
        const raw = fam && !label.toLowerCase().startsWith(fam.toLowerCase()) ? `${fam} ${label}` : label;
        applyModelLabelToBtn(raw, sub);
        syncModelBtnIcon(fam || currentModel, currentModel);
      }
    });

    if (!modelBtn.hasAttribute("aria-haspopup")) modelBtn.setAttribute("aria-haspopup", "menu");
    if (!modelBtn.hasAttribute("aria-expanded")) modelBtn.setAttribute("aria-expanded", "false");

    let modelPopPreloadPromise = null;
    const ensureModelPopCss = (applyNow) => {
      if (!applyNow) return;
      let link = document.querySelector('link[data-csg-modelpop-css="1"], link[href*="modelpop_append.css"]');
      if (!link) {
        link = document.createElement("link");
        link.dataset.csgModelpopCss = "1";
        link.href = "/ui/modelpop/modelpop_append.css";
        link.rel = "stylesheet";
        document.head.appendChild(link);
      } else if (link.rel !== "stylesheet") {
        link.rel = "stylesheet";
      }
    };
    const ensureModelPopPreloaded = (applyStyles) => {
      ensureModelPopCss(Boolean(applyStyles));
      if (!modelPopPreloadPromise) {
        modelPopPreloadPromise = import("/ui/modelpop/modelpop.js")
          .then((mod) => {
            if (mod && typeof mod.openLivePicker === "function" && !window.CSGModelPop) {
              window.CSGModelPop = mod;
            }
            return mod;
          })
          .catch(() => {
            modelPopPreloadPromise = null;
            return null;
          });
      }
      return modelPopPreloadPromise;
    };
    modelBtn.addEventListener("pointerenter", () => { ensureModelPopPreloaded(false); }, { once: true, passive: true });
    modelBtn.addEventListener("focus", () => { ensureModelPopPreloaded(false); }, { once: true, passive: true });

    modelBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ensureModelPopCss(true);
      if (window.CSGModelPop && typeof window.CSGModelPop.openLivePicker === "function") {
        window.CSGModelPop.openLivePicker(modelBtn);
        return;
      }
      ensureModelPopPreloaded(true)
        .then((mod) => {
          const fn =
            (window.CSGModelPop && typeof window.CSGModelPop.openLivePicker === "function"
              ? window.CSGModelPop.openLivePicker
              : null) || (mod && typeof mod.openLivePicker === "function" ? mod.openLivePicker : null);
          if (fn) {
            fn(modelBtn);
          } else {
            openFallbackModelPopover();
          }
        })
        .catch(() => openFallbackModelPopover());
    });
  }

  /* 4. Agent permissions preset (Turbo) dropdown: delegate to composer.js verbatim Local Permissions menuitemradio menu (#3511) */
  const modeBtn = document.querySelector('button[aria-label^="Agent permissions"]');
  if (modeBtn) {
    modeBtn.addEventListener("click", (ev) => {
      /* If CsgPermissionModeController in composer.js is already attached, its capture handler owns this click */
      if (window.csgPermissionController && window.csgPermissionController._bound) return;
      ev.stopPropagation();
      import("/ui/composer/composer.js")
        .then((mod) => {
          const ctrl = window.csgPermissionController || (mod && typeof mod.CsgPermissionModeController === "function" ? new mod.CsgPermissionModeController({ apiBase: ENV_API_BASE }) : null);
          if (ctrl && typeof ctrl.openMenu === "function") {
            if (!window.csgPermissionController) {
              window.csgPermissionController = ctrl;
              if (typeof ctrl.attach === "function") ctrl.attach();
            }
            ctrl.openMenu(modeBtn);
          }
        })
        .catch(() => {});
    });
  }

  /* 5. Exact 3-item A v App logo dropdown (File >, Zoom >, divider, Version 2.43.1, #2112 item 1) */
  const logoBtn = document.getElementById("app-logo-menu-trigger");
  if (logoBtn) {
    const runAppZoom = (action) => {
      if (window.CSGZoom && typeof window.CSGZoom.apply === "function") {
        window.CSGZoom.apply(action);
        return;
      }
      const cur = parseFloat(document.documentElement.dataset.csgZoomLevel || "0") || 0;
      const next = action === "in" ? cur + 0.5 : action === "out" ? cur - 0.5 : 0;
      window.dispatchEvent(new CustomEvent("csg:zoom-change", { detail: { zoomLevel: next } }));
    };
    const buildSubmenuRow = (label, shortcut, onRun, closeAll) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flex items-center justify-between gap-4 w-full px-2.5 py-1.5 rounded-md text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left whitespace-nowrap";
      btn.innerHTML = `<span>${escapeChatHtml(label)}</span>` + (shortcut ? `<span class="text-[11px] text-muted-foreground tabular-nums">${escapeChatHtml(shortcut)}</span>` : "");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeAll();
        onRun();
      });
      return btn;
    };
    logoBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (activePopover && activeTrigger === logoBtn) {
        closePopover();
        return;
      }
      closePopover();
      const rect = logoBtn.getBoundingClientRect();
      const menu = document.createElement("div");
      menu.id = "app-logo-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", "Application Menu");
      menu.setAttribute("data-side", "bottom");
      menu.setAttribute("data-align", "start");
      menu.setAttribute("data-open", "");
      menu.style.setProperty("--transform-origin", "top left");
      menu.className = "agy-overlay surface-glass bg-popover border border-border rounded-xl shadow-lg p-1 text-sm select-none";
      menu.style.cssText = `position:fixed;left:${Math.round(rect.left)}px;top:${Math.round(rect.bottom + 6)}px;min-width:180px;z-index:2147483000;--transform-origin:top left;overflow:visible !important;`;
      const chevronSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-60"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"/></svg>';
      const fileMenuIconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-75"><path d="M180-160q-24.75,0-42.37-17.63T120-220V-740q0-24.75 17.63-42.37T180-800H400l60,60H780q24.75,0 42.37,17.63T840-680v460q0,24.75-17.63,42.37T780-160H180Zm0-60H780V-680H435.38l-60-60H180v520Z"/></svg>';
      const zoomMenuIconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-75"><path d="M784-120L532-372q-30,24-69,38t-83,14q-109,0-184.5-75.5T120-580t75.5-184.5T380-840t184.5,75.5T640-580q0,44-14,83t-38,69L840-176l-56,56ZM380-400q75,0 127.5-52.5T560-580t-52.5-127.5T380-760t-127.5,52.5T200-580t52.5,127.5T380-400Zm-30-80v-70h-70v-60h70v-70h60v70h70v60h-70v70h-60Z"/></svg>';
      const addSubmenuParent = (title, iconSvg, items) => {
        const wrap = document.createElement("div");
        wrap.className = "relative";
        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "flex items-center justify-between gap-2 w-full px-2.5 py-1.5 rounded-md text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left";
        trigger.innerHTML = `<span class="flex items-center gap-2">${iconSvg}<span>${escapeChatHtml(title)}</span></span>${chevronSvg}`;
        const sub = document.createElement("div");
        sub.setAttribute("role", "menu");
        sub.setAttribute("data-side", "right");
        sub.setAttribute("data-logo-sub", "1");
        sub.className = "agy-overlay surface-glass csg-menu-submenu-panel hidden bg-popover border border-border rounded-xl shadow-lg p-1";
        sub.style.cssText = "display:none;position:absolute;left:100%;top:-4px;margin-left:4px;min-width:204px;z-index:2147483010;--transform-origin:left top;";
        for (const it of items) sub.appendChild(buildSubmenuRow(it.label, it.shortcut, it.onRun, closePopover));
        wrap.addEventListener("mouseenter", () => {
          menu.querySelectorAll('[data-logo-sub="1"]').forEach((s) => {
            if (s === sub) return;
            s.removeAttribute("data-open");
            s.classList.add("hidden");
            s.style.display = "none";
          });
          if (!sub.hasAttribute("data-open")) {
            sub.classList.remove("hidden");
            sub.style.display = "block";
            sub.setAttribute("data-open", "");
          }
        });
        wrap.addEventListener("mouseleave", () => {
          sub.removeAttribute("data-open");
          sub.classList.add("hidden");
          sub.style.display = "none";
        });
        wrap.appendChild(trigger);
        wrap.appendChild(sub);
        menu.appendChild(wrap);
      };
      addSubmenuParent("File", fileMenuIconSvg, [
        { label: "New Conversation", shortcut: "Ctrl+Shift+O", onRun: () => document.getElementById("new-conversation-button")?.click() },
        { label: "New Window", shortcut: "Ctrl+Shift+N", onRun: () => window.open(window.location.href, "_blank", "noopener") },
        { label: "Open Folder...", shortcut: "Ctrl+O", onRun: () => document.querySelector('[data-testid="sidebar-add-project-button"]')?.click() },
        { label: "Settings", shortcut: "Ctrl+,", onRun: () => document.getElementById("settings-button")?.click() },
      ]);
      addSubmenuParent("Zoom", zoomMenuIconSvg, [
        { label: "Zoom In", shortcut: "Ctrl+=", onRun: () => runAppZoom("in") },
        { label: "Zoom Out", shortcut: "Ctrl+-", onRun: () => runAppZoom("out") },
        { label: "Actual Size", shortcut: "Ctrl+0", onRun: () => runAppZoom("reset") },
      ]);
      const runtimeAppVersion = String(
        (window.__APP_CONFIG__ && window.__APP_CONFIG__.appVersion) ||
        window.__CSG_VERSION__ ||
        (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.appVersion) ||
        document.querySelector('meta[name="csg-app-version"]')?.getAttribute("content") ||
        ""
      ).trim();
      if (runtimeAppVersion) {
        const sep = document.createElement("div");
        sep.className = "h-px bg-border my-1 -mx-1";
        menu.appendChild(sep);
        const ver = document.createElement("div");
        ver.className = "px-2.5 py-1 text-xs font-semibold text-foreground select-none";
        ver.textContent = `Version ${runtimeAppVersion}`;
        menu.appendChild(ver);
      }
      document.body.appendChild(menu);
      logoBtn.setAttribute("aria-expanded", "true");
      activePopover = menu;
      activeTrigger = logoBtn;
      try { window.CSGOverlayCoordinator?.claim?.("shell-popover", () => closePopover()); } catch (_) {}
      const topTriggers = Array.from(menu.querySelectorAll(":scope > div > button"));
      for (const b of topTriggers) {
        b.setAttribute("role", "menuitem");
      }
      menu.addEventListener("keydown", (kev) => {
        const items = Array.from(menu.querySelectorAll("button")).filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement);
        if (kev.key === "ArrowDown") {
          kev.preventDefault();
          kev.stopPropagation();
          items[(idx + 1 + items.length) % items.length].focus({ preventScroll: true });
        } else if (kev.key === "ArrowUp") {
          kev.preventDefault();
          kev.stopPropagation();
          items[(idx - 1 + items.length) % items.length].focus({ preventScroll: true });
        } else if (kev.key === "Home") {
          kev.preventDefault();
          kev.stopPropagation();
          items[0].focus({ preventScroll: true });
        } else if (kev.key === "End") {
          kev.preventDefault();
          kev.stopPropagation();
          items[items.length - 1].focus({ preventScroll: true });
        } else if (kev.key === "Escape") {
          kev.preventDefault();
          kev.stopPropagation();
          closePopover({ restoreFocus: true });
        }
      });
      if (topTriggers[0] && typeof topTriggers[0].focus === "function") {
        try { topTriggers[0].focus({ preventScroll: true }); } catch (_) { topTriggers[0].focus(); }
      }
    }, true);
  }

  /* Verbatim Antigravity 2.43.1 top-right three-dots menu (parity/dom/live_rip/titlebar_more_menu.html, #1845 item 1) */
  const moreBtn = document.getElementById("titlebar-more-actions");
  if (moreBtn) {
    const CHEV_RIGHT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>';
    const MORE_MENU_ICONS = {
      rename: "M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z",
      unpin: "M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z",
      unread: "M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z",
      archive: "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
      split: "M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z",
      copy: "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
      fork: "M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z",
      plugins: "M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z",
    };
    const itemCls = "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center rounded-md py-1 gap-1.5 hover:bg-secondary hover:text-foreground focus:bg-secondary focus:text-foreground text-secondary-foreground";
    const renderMoreItem = (action, label, iconKey, opts = {}) => {
      const tid = opts.testid ? ` data-testid="${opts.testid}"` : "";
      const subAttrs = opts.submenu ? ' aria-haspopup="menu" aria-expanded="false"' : "";
      const extraCls = opts.submenu ? " justify-between" : "";
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="${MORE_MENU_ICONS[iconKey]}"></path></svg>`;
      if (opts.submenu) {
        return `<div role="menuitem" tabindex="-1"${tid}${subAttrs} data-more-action="${action}" class="${itemCls}${extraCls}"><span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${svg}<span>${label}</span></span><span class="flex shrink-0 pl-1 opacity-50">${CHEV_RIGHT_SVG}</span></div>`;
      }
      return `<div role="menuitem" tabindex="-1"${tid} data-more-action="${action}" class="${itemCls}">${svg}<span>${label}</span></div>`;
    };
    const sepHtml = '<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="h-px bg-border my-1 -mx-1"></div>';

    moreBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const prev = document.getElementById("titlebar-more-menu");
      if (prev) {
        closePopover();
        return;
      }
      closePopover();
      const menu = document.createElement("div");
      menu.id = "titlebar-more-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-orientation", "vertical");
      menu.setAttribute("data-side", "bottom");
      menu.setAttribute("data-align", "end");
      menu.setAttribute("data-open", "");
      menu.style.setProperty("--transform-origin", "top right");
      menu.className = "agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none no-focus-ring min-w-[180px] scrollbar-none flex flex-col origin-[var(--transform-origin)] p-1 gap-px";
      const isPinned = Boolean(document.querySelector('#agy-browser-tabstrip .agy-tab[data-active="1"]'));
      menu.innerHTML =
        `<div role="group" class="flex flex-col gap-px">` +
        renderMoreItem("rename", "Rename", "rename") +
        renderMoreItem("pin", isPinned ? "Unpin" : "Pin", "unpin") +
        renderMoreItem("unread", "Mark Unread", "unread", { testid: "titlebar-mark-read-menu-item" }) +
        renderMoreItem("archive", "Archive", "archive") +
        `</div>` +
        sepHtml +
        `<div role="group" class="flex flex-col gap-px">` +
        renderMoreItem("split", "Split", "split", { submenu: true }) +
        `</div>` +
        sepHtml +
        `<div role="group" class="flex flex-col gap-px">` +
        renderMoreItem("copy", "Copy", "copy", { submenu: true }) +
        renderMoreItem("fork", "Fork", "fork", { submenu: true }) +
        `</div>` +
        sepHtml +
        `<div role="group" class="flex flex-col gap-px">` +
        renderMoreItem("plugins", "Plugins", "plugins", { testid: "plugins-submenu-trigger", submenu: true }) +
        `</div>`;

      const rect = moreBtn.getBoundingClientRect();
      menu.style.position = "fixed";
      menu.style.zIndex = "2147482600";
      menu.style.top = `${Math.round(rect.bottom + 6)}px`;
      menu.style.right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;

      menu.addEventListener("click", (mev) => {
        const item = mev.target && mev.target.closest("[data-more-action]");
        if (!item) return;
        const act = item.getAttribute("data-more-action");
        closePopover();
        if (act === "plugins") document.getElementById("plugins-button")?.click();
        else if (act === "split") document.getElementById("toggle-aux-sidebar")?.click();
        else if (act === "copy") {
          const text = document.querySelector("#csg-slot-chat .csg-live-chat-thread")?.innerText || window.location.href;
          navigator.clipboard?.writeText?.(text).catch(() => {});
        } else {
          window.dispatchEvent(new CustomEvent("csg:conversation-action", { detail: { action: act } }));
        }
      });

      document.body.appendChild(menu);
      moreBtn.setAttribute("aria-expanded", "true");
      activePopover = menu;
      activeTrigger = moreBtn;
      try { window.CSGOverlayCoordinator?.claim?.("shell-popover", () => closePopover()); } catch (_) {}
      const moreItems = Array.from(menu.querySelectorAll('[role="menuitem"]'));
      menu.addEventListener("keydown", (kev) => {
        const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement);
        if (kev.key === "ArrowDown") {
          kev.preventDefault();
          kev.stopPropagation();
          items[(idx + 1 + items.length) % items.length].focus({ preventScroll: true });
        } else if (kev.key === "ArrowUp") {
          kev.preventDefault();
          kev.stopPropagation();
          items[(idx - 1 + items.length) % items.length].focus({ preventScroll: true });
        } else if (kev.key === "Home") {
          kev.preventDefault();
          kev.stopPropagation();
          items[0].focus({ preventScroll: true });
        } else if (kev.key === "End") {
          kev.preventDefault();
          kev.stopPropagation();
          items[items.length - 1].focus({ preventScroll: true });
        } else if (kev.key === "Escape") {
          kev.preventDefault();
          kev.stopPropagation();
          closePopover({ restoreFocus: true });
        }
      });
      if (moreItems[0] && typeof moreItems[0].focus === "function") {
        try { moreItems[0].focus({ preventScroll: true }); } catch (_) { moreItems[0].focus(); }
      }
    });
  }

  /* Wave 40 (#2345 item 2 & 4): Wire csg:conversation-action, csg:turn-revert, csg:turn-feedback */
  window.addEventListener("csg:conversation-action", (ev) => {
    const d = ev?.detail || {};
    const act = String(d.action || "").trim().toLowerCase();
    const cid = String(d.id || d.conversation_id || activeConversationId || "").trim();
    if (!act) return;
    const notify = (msg) => {
      if (typeof window.csgToast === "function") {
        try { window.csgToast({ message: msg }); } catch (_) {}
      }
    };
    const activeTabTitle =
      document.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"] .agy-tab-title`)?.textContent?.trim() ||
      document.querySelector('.agy-tab[data-active="1"] .agy-tab-title')?.textContent?.trim() ||
      cid;
    if (act === "copy_id") {
      if (cid) navigator.clipboard?.writeText?.(cid).catch(() => {});
      notify("Copied conversation ID");
      return;
    }
    if (act === "copy_name") {
      if (activeTabTitle) navigator.clipboard?.writeText?.(activeTabTitle).catch(() => {});
      notify("Copied conversation title");
      return;
    }
    if (!cid) return;
    if (act === "rename") {
      const nextTitle = typeof window.prompt === "function" ? window.prompt("Rename conversation:", activeTabTitle) : null;
      const trimmed = String(nextTitle || "").trim();
      if (!trimmed || trimmed === activeTabTitle) return;
      fetch(`${ENV_API_BASE}/api/conversations/rename`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, title: trimmed }),
      }).catch(() => null);
      const tabTitleEl = document.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"] .agy-tab-title`);
      if (tabTitleEl) tabTitleEl.textContent = trimmed;
      notify("Conversation renamed");
      return;
    }
    if (act === "pin" || act === "unpin") {
      const pinned = act === "pin";
      if (pinned) locallyUnpinnedTabIds.delete(cid);
      else locallyUnpinnedTabIds.add(cid);
      fetch(`${ENV_API_BASE}/api/conversations/pin`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, pinned }),
      }).catch(() => null);
      if (!pinned) {
        document.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`)?.remove();
      }
      notify(pinned ? "Conversation pinned" : "Conversation unpinned");
      return;
    }
    if (act === "archive") {
      locallyUnpinnedTabIds.add(cid);
      fetch(`${ENV_API_BASE}/api/conversations/archive`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, archived: true }),
      }).catch(() => null);
      document.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`)?.remove();
      tabDomCache.delete(cid);
      if (cid === activeConversationId) document.getElementById("new-conversation-button")?.click();
      notify("Conversation archived");
      return;
    }
    if (act === "delete") {
      const confirmPromise = typeof window.csgConfirm === "function"
        ? Promise.resolve(window.csgConfirm({ title: "Delete conversation?", message: "This permanently removes the conversation." }))
        : Promise.resolve(typeof window.confirm === "function" ? window.confirm("Delete this conversation?") : true);
      confirmPromise.then((ok) => {
        if (!ok) return;
        locallyUnpinnedTabIds.add(cid);
        fetch(`${ENV_API_BASE}/api/conversations/delete`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: cid }),
        }).catch(() => null);
        document.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`)?.remove();
        tabDomCache.delete(cid);
        if (cid === activeConversationId) document.getElementById("new-conversation-button")?.click();
        notify("Conversation deleted");
      }).catch(() => {});
    }
  });

  window.addEventListener("csg:turn-revert", (ev) => {
    const d = ev?.detail || {};
    const cid = String(d.conversationId || d.id || activeConversationId || "").trim();
    const turnIndex = Number.isFinite(Number(d.turnIndex)) ? Number(d.turnIndex) : -1;
    /* Wave 44: collect inter-agent ("Message from ..."), subscribed/status ("Edge Uptime"), and posted messages
       attached to or following the rewound turn so rewind preserves them in included_messages */
    const includedMessages = [];
    const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    if (thread) {
      for (const child of Array.from(thread.children)) {
        if (!child || child.nodeType !== 1) continue;
        const stepIdx = Number(child.dataset?.stepIndex ?? -1);
        if (turnIndex >= 0 && stepIdx >= 0 && stepIdx < turnIndex) continue;
        if (child.getAttribute("data-csg-status-row") === "1") {
          includedMessages.push({
            step_index: stepIdx,
            kind: child.getAttribute("data-csg-status-kind") || "status",
            title: child.getAttribute("data-csg-status-title") || "",
            body: child.getAttribute("data-csg-status-body") || ""
          });
        }
      }
    }
    if (cid) {
      fetch(`${ENV_API_BASE}/api/conversations/revert`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, turn_index: turnIndex, included_messages: includedMessages }),
      }).catch(() => null);
    }
    if (typeof window.csgToast === "function") {
      try {
        const suffix = includedMessages.length > 0 ? ` (${includedMessages.length} preserved)` : "";
        window.csgToast({ message: `Turn revert requested${suffix}` });
      } catch (_) {}
    }
  });

  window.addEventListener("csg:turn-feedback", (ev) => {
    const d = ev?.detail || {};
    const cid = String(d.conversationId || d.id || activeConversationId || "").trim();
    const turnIndex = Number.isFinite(Number(d.turnIndex)) ? Number(d.turnIndex) : -1;
    const rating = String(d.rating || "up").trim();
    if (cid) {
      fetch(`${ENV_API_BASE}/api/conversations/feedback`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, turn_index: turnIndex, rating }),
      }).catch(() => null);
    }
    if (typeof window.csgToast === "function") {
      try { window.csgToast({ message: rating === "down" ? "Feedback noted" : "Thanks for the feedback" }); } catch (_) {}
    }
  });

  const editTitleBtn = document.getElementById("titlebar-edit-button");
  if (editTitleBtn) {
    editTitleBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof openAuxTabByKind === "function") {
        openAuxTabByKind("Hotbox", "Hotbox");
      }
    });
  }

  const USAGE_POPOVER_SEL = '[data-agy-usage-popover="1"]';
  const closeAnchoredUsagePopover = () => {
    const existing = document.querySelector(USAGE_POPOVER_SEL);
    if (existing) existing.remove();
    const btn = document.getElementById("agy-sidebar-usage-toggle-btn") || document.querySelector('[data-testid="titlebar-usage-toggle"]');
    if (btn) btn.setAttribute("aria-pressed", "false");
    window.dispatchEvent(new CustomEvent("csg:usage-toggle", { detail: { open: false } }));
    try { window.CSGOverlayCoordinator?.release?.("usage-popover"); } catch (_) {}
  };

  window.addEventListener("csg:close-all-popovers", (ev) => {
    if (ev?.detail?.except !== "usage-popover" && document.querySelector(USAGE_POPOVER_SEL)) {
      closeAnchoredUsagePopover();
    }
  });

  const SIDEBAR_USAGE_STORAGE_KEY = "agy-sidebar-usage-open";
  const readSidebarUsageOpen = () => {
    try {
      return window.localStorage.getItem(SIDEBAR_USAGE_STORAGE_KEY) === "1";
    } catch (_) {
      return false;
    }
  };
  const writeSidebarUsageOpen = (open) => {
    try {
      window.localStorage.setItem(SIDEBAR_USAGE_STORAGE_KEY, open ? "1" : "0");
    } catch (_) {}
  };
  const syncUsageToggleButtonsAria = (open) => {
    const val = open ? "true" : "false";
    const btns = [];
    const addBtn = (el) => { if (el && !btns.includes(el)) btns.push(el); };
    addBtn(document.getElementById("agy-sidebar-usage-toggle-btn"));
    addBtn(document.getElementById("csg-mobile-aux-usage-btn"));
    for (const el of document.querySelectorAll('[data-testid="titlebar-usage-toggle"], [data-m-aux-usage="1"]')) addBtn(el);
    addBtn(document.getElementById("titlebar-history-button"));
    for (const b of btns) {
      b.setAttribute("aria-pressed", val);
      b.setAttribute("aria-expanded", val);
      if (b.hasAttribute("data-m-aux-usage")) b.setAttribute("data-active", open ? "1" : "0");
    }
  };

  window.csgToggleUsagePopover = (_anchorEl, forceOpen) => {
    if (document.querySelector(USAGE_POPOVER_SEL)) {
      closeAnchoredUsagePopover();
    }
    let nextOpen = false;
    if (typeof toggleAuxOverviewUsageSection === "function") {
      nextOpen = Boolean(toggleAuxOverviewUsageSection(forceOpen));
    } else if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
      nextOpen = Boolean(window.CSGOverviewPanel.toggleUsageSection(forceOpen));
    } else {
      nextOpen = typeof forceOpen === "boolean" ? forceOpen : !readSidebarUsageOpen();
      writeSidebarUsageOpen(nextOpen);
    }
    syncUsageToggleButtonsAria(nextOpen);
    window.dispatchEvent(new CustomEvent("csg:usage-toggle", { detail: { open: nextOpen } }));
    return nextOpen;
  };

  const bindUsageClockBtn = (el) => {
    if (!el || el.dataset.csgUsageBound === "1") return;
    el.dataset.csgUsageBound = "1";
    el.addEventListener("click", (ev) => {
      if (ev && ev.__csgUsageHandled) return;
      if (ev) ev.__csgUsageHandled = true;
      ev.preventDefault();
      ev.stopPropagation();
      window.csgToggleUsagePopover(el);
    });
  };
  bindUsageClockBtn(document.getElementById("titlebar-history-button"));
  bindUsageClockBtn(document.getElementById("agy-sidebar-usage-toggle-btn"));
  for (const uEl of document.querySelectorAll('[data-testid="titlebar-usage-toggle"]')) {
    bindUsageClockBtn(uEl);
  }

  /* 5b. Settings modal & Sidebar search dialog */
  const openModalDialog = (id, title, bodyHtml) => {
    const backdropId = `${id}-backdrop`;
    const existingBackdrop = document.getElementById(backdropId);
    const existing = document.getElementById(id);
    if (existingBackdrop || existing) {
      if (existingBackdrop) existingBackdrop.remove();
      if (existing) existing.remove();
      return;
    }
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const backdrop = document.createElement("div");
    backdrop.id = backdropId;
    backdrop.className = "csg-modal-backdrop";
    backdrop.style.cssText =
      "position:fixed;inset:0;z-index:2147482099;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);";
    const dlg = document.createElement("div");
    dlg.id = id;
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", title);
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:relative;z-index:2147482100;width:min(520px,90vw);max-height:85vh;overflow-y:auto;padding:16px;border-radius:16px;border:1px solid var(--card-border,rgba(255,255,255,0.086));background:var(--popover,var(--card,#131317));backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);";
    const modalCloseSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
      "</svg>";
    dlg.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px 10px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<span style="font-size:14px;font-weight:500;">${title}</span>` +
      `<button type="button" data-close-modal="1" aria-label="Close ${title}" class="agy-button agy-button-icon hover:bg-secondary text-muted-foreground hover:text-foreground" style="border:0;background:transparent;cursor:pointer;width:28px;height:28px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;">${modalCloseSvg}</button>` +
      `</div><div style="padding:10px 2px 2px;">${bodyHtml}</div>`;
    const closeDlg = () => {
      document.removeEventListener("keydown", onEsc, true);
      const innerDlg = backdrop.querySelector('[role="dialog"]');
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const finish = () => {
        backdrop.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
        }
      };
      if (!reduceMotion && backdrop.isConnected) {
        backdrop.classList.add("is-closing");
        if (innerDlg) innerDlg.classList.add("is-closing");
        window.setTimeout(finish, 140);
      } else {
        finish();
      }
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeDlg();
      } else if (ev.key === "Tab") {
        const focusables = Array.from(
          dlg.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter((el) => el && !el.hidden && el.getBoundingClientRect().width > 0);
        if (!focusables.length) {
          ev.preventDefault();
          dlg.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey) {
          if (document.activeElement === first || !dlg.contains(document.activeElement)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dlg.contains(document.activeElement)) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeDlg();
    });
    dlg.querySelector('[data-close-modal="1"]')?.addEventListener("click", closeDlg);
    dlg.tabIndex = -1;
    backdrop.appendChild(dlg);
    (document.getElementById("csg-slot-settings") || document.body).appendChild(backdrop);
    document.addEventListener("keydown", onEsc, true);
    const inp = dlg.querySelector("input") || dlg.querySelector('[data-close-modal="1"]') || dlg;
    if (inp && typeof inp.focus === "function") inp.focus();
  };

  let settingsCtrl = null;
  let settingsLoading = null;
  let settingsModulePromise = null;
  const ensureSettingsStylesheet = () => {
    if (!document.querySelector('link[data-csg-settings-css="1"]')) {
      const link = document.createElement("link");
      link.dataset.csgSettingsCss = "1";
      link.rel = "stylesheet";
      link.href = "/ui/settings/settings_append.css?v=56";
      document.head.appendChild(link);
    }
  };
  const preloadSettingsModule = () => {
    if (!settingsModulePromise) {
      settingsModulePromise = import("/ui/settings/settings_modal.js").catch(() => {
        settingsModulePromise = null;
        return null;
      });
    }
    return settingsModulePromise;
  };
  /* Preload settings JS on hover/focus intent (CSS stays deferred until modal opens) */
  for (const trigId of ["sidebar-account-footer-button", "app-logo-menu-trigger"]) {
    const trigEl = document.getElementById(trigId);
    if (trigEl) {
      trigEl.addEventListener("pointerenter", preloadSettingsModule, { once: true, passive: true });
      trigEl.addEventListener("focus", preloadSettingsModule, { once: true, passive: true });
    }
  }
  const openRealSettingsModal = async () => {
    const slot = document.getElementById("csg-slot-settings");
    if (!slot) return;
    ensureSettingsStylesheet();
    if (settingsCtrl && document.getElementById("csg-settings-dialog")) {
      settingsCtrl.open();
      return;
    }
    if (settingsCtrl && !document.getElementById("csg-settings-dialog")) {
      if (typeof settingsCtrl.destroy === "function") {
        try { settingsCtrl.destroy(); } catch (_) {}
      }
      settingsCtrl = null;
      settingsLoading = null;
    }
    if (!settingsLoading) {
      settingsLoading = preloadSettingsModule()
        .then((mod) => {
          if (!mod || typeof mod.mountSettingsModal !== "function") {
            settingsLoading = null;
            return null;
          }
          settingsCtrl = mod.mountSettingsModal(slot, { open: true });
          return settingsCtrl;
        })
        .catch(() => {
          settingsLoading = null;
          return null;
        });
    }
    const ctrl = await settingsLoading;
    if (ctrl && typeof ctrl.open === "function") ctrl.open();
  };

  const settingsBtn = document.getElementById("settings-button");
  if (settingsBtn) {
    settingsBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openRealSettingsModal();
    });
  }

  const handleOpenSettingsKeydown = (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && (ev.key === "," || ev.code === "Comma" || ev.keyCode === 188)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openRealSettingsModal();
    }
  };
  window.addEventListener("keydown", handleOpenSettingsKeydown, true);
  document.addEventListener("keydown", handleOpenSettingsKeydown, true);

  window.addEventListener("csg:open-settings", (ev) => {
    const tab = ev?.detail?.tab || ev?.detail?.pane || null;
    openRealSettingsModal().then(() => {
      if (tab && settingsCtrl && typeof settingsCtrl.setTab === "function") {
        settingsCtrl.setTab(tab);
      }
    });
  });

  window.addEventListener("csg:accounts:open-settings", (ev) => {
    const tab = ev?.detail?.tab || "general";
    openRealSettingsModal().then(() => {
      if (settingsCtrl && typeof settingsCtrl.setTab === "function") {
        settingsCtrl.setTab(tab);
      }
    });
  });

  let remoteHubCtrl = null;
  const openRemoteHub = async () => {
    if (!remoteHubCtrl) {
      const mod = await import("/ui/remote/remote_surface.js").catch(() => null);
      if (mod && typeof mod.createRemoteHubController === "function") {
        remoteHubCtrl = mod.createRemoteHubController({ remoteEnvBase: ENV_API_BASE });
      }
    }
    if (remoteHubCtrl) remoteHubCtrl.openPanel();
  };
  window.csgOpenRemoteHub = openRemoteHub;
  window.addEventListener("csg:open-remote-hub", openRemoteHub);

  /* 1:1 Search / Conversations palette (scope switcher + borderless input + filter + scrollable list, #2163 item 2, #2345 item 3, #3081) */
  const openSearchConversationsPalette = (initialScope = "Conversations") => {
    const existing = document.getElementById("csg-search-dialog");
    if (existing) {
      const existingInput = existing.querySelector('input[type="text"]');
      if (existingInput) {
        existingInput.value = "";
        existingInput.dispatchEvent(new Event("input", { bubbles: true }));
        existingInput.focus();
      }
      return;
    }
    const openerRef = document.activeElement;
    const overlay = document.createElement("div");
    overlay.setAttribute("data-csg-search-backdrop", "1");
    overlay.setAttribute("data-modal-shell", "");
    overlay.className = "csg-modal-backdrop fixed inset-0 z-[2147482400] flex items-start justify-center px-4 bg-black/55 backdrop-blur-[2px]";
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.zIndex = "2147482400";
    overlay.style.paddingTop = "min(246px, 25vh)";
    overlay.style.background = "rgba(0, 0, 0, 0.55)";
    overlay.style.backdropFilter = "blur(2px)";
    overlay.style.webkitBackdropFilter = "blur(2px)";

    const card = document.createElement("div");
    card.id = "csg-search-dialog";
    card.setAttribute("data-modal-shell", "");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Search Conversations");
    card.className = "csg-modal w-full max-w-[640px] rounded-2xl border border-border bg-card/95 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col";

    const normScope = String(initialScope || "Conversations");
    let scope = (normScope === "Commands" || normScope === "Projects" || normScope === "Conversations") ? normScope : "Conversations";
    let pinnedOnly = false;
    let allItems = [];
    let allProjects = [];
    let highlightedIdx = 0;

    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      document.removeEventListener("keydown", onSearchDocKeydown, true);
      try { window.CSGOverlayCoordinator?.release?.("search-palette"); } catch (_) {}
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const finish = () => {
        overlay.remove();
        if (openerRef && typeof openerRef.focus === "function" && document.contains(openerRef)) {
          try { openerRef.focus({ preventScroll: true }); } catch (_) { openerRef.focus(); }
        }
      };
      if (!reduceMotion && overlay.isConnected) {
        overlay.classList.add("is-closing");
        card.classList.add("is-closing");
        window.setTimeout(finish, 140);
      } else {
        finish();
      }
    };
    const onSearchDocKeydown = (e) => {
      if (e.key === "Escape" && overlay.isConnected) {
        const topId = window.CSGOverlayCoordinator?.peek?.();
        if (topId && topId !== "search-palette") return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      }
    };
    document.addEventListener("keydown", onSearchDocKeydown, true);
    try {
      window.dispatchEvent(new CustomEvent("csg:close-all-popovers", { detail: { except: "search-palette" } }));
      window.CSGOverlayCoordinator?.push?.("search-palette", close);
    } catch (_) {}
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || !card.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    });

    const topBar = document.createElement("div");
    topBar.className = "h-11 px-3 border-b border-border/60 flex items-center gap-2 shrink-0";

    const scopeBtn = document.createElement("button");
    scopeBtn.type = "button";
    scopeBtn.setAttribute("aria-label", "Switch search scope");
    scopeBtn.setAttribute("aria-haspopup", "listbox");
    scopeBtn.className = "inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent shrink-0";
    const syncScopeBtn = () => {
      scopeBtn.innerHTML = `<span>${escapeChatHtml(scope)}</span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="opacity-60"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"/></svg>`;
    };
    syncScopeBtn();

    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("aria-label", "Search for conversations");
    input.placeholder = scope === "Commands" ? "Type a command..." : scope === "Projects" ? "Search for projects..." : "Search for conversations...";
    input.className = "flex-1 min-w-0 h-full bg-transparent border-0 outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder";

    const filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.setAttribute("aria-label", "Filter pinned");
    filterBtn.setAttribute("aria-pressed", "false");
    filterBtn.className = "inline-flex items-center justify-center h-7 w-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent shrink-0";
    filterBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M400-240v-80h160v80H400ZM240-440v-80h480v80H240ZM120-640v-80h720v80H120Z"/></svg>';

    const listEl = document.createElement("div");
    listEl.setAttribute("role", "listbox");
    listEl.className = "max-h-[460px] overflow-y-auto py-1.5 px-1.5 flex flex-col gap-0.5";

    const CHAT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Z"/></svg>';
    const FOLDER_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-60"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"/></svg>';
    const PIN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground/70"><path d="m640-480 80 80v80H520v240l-40 40-40-40v-240H240v-80l80-80v-280h-40v-80h400v80h-40v280Z"/></svg>';

    const COMMANDS = [
      { label: "Settings", keywords: "open settings preferences config", shortcut: "Ctrl+,", run: () => window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general", pane: "general" } })) },
      { label: "Appearance", keywords: "theme colors font wallpaper glass", shortcut: "", run: () => window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "appearance", pane: "appearance" } })) },
      { label: "New Conversation", keywords: "new chat thread start", shortcut: "Ctrl+N", run: () => document.getElementById("new-conversation-button")?.click() },
      { label: "Automations", keywords: "cron schedule jobs", shortcut: "", run: () => document.getElementById("automations-button")?.click() },
      { label: "Plugins", keywords: "plugins marketplace extensions", shortcut: "", run: () => document.getElementById("plugins-button")?.click() },
      { label: "MCP Hub", keywords: "mcp servers connectors tools ida roblox holywisp", shortcut: "", run: () => document.getElementById("mcp-button")?.click() },
      { label: "Toggle Sidebar", keywords: "sidebar hide show navigation", shortcut: "Ctrl+B", run: () => { const b = document.getElementById("sidebar-toggle"); if (b) b.click(); else window.dispatchEvent(new CustomEvent("csg:shortcut", { detail: { actionId: "toggleSidebar" } })); } },
      { label: "Toggle Overview", keywords: "overview aux panel editor", shortcut: "", run: () => { const b = document.getElementById("titlebar-open-editor"); if (b) b.click(); else window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Overview" } })); } },
      { label: "Toggle Terminal", keywords: "terminal shell console", shortcut: "Ctrl+`", run: () => window.dispatchEvent(new CustomEvent("csg:toggle-terminal-pane", { detail: { forceOpen: false } })) },
      { label: "Sync", keywords: "qr sync pair device", shortcut: "", run: () => { if (typeof window.csgOpenQrSync === "function") window.csgOpenQrSync(null, { baseUrl: "" }); else window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { baseUrl: "" } })); } },
      { label: "Accounts", keywords: "account profile login auth", shortcut: "", run: () => window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "account", pane: "account" } })) },
      { label: "Review Changes", keywords: "diff git review", shortcut: "Ctrl+D", run: () => window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Review" } })) },
      { label: "Open File", keywords: "files explorer", shortcut: "Ctrl+P", run: () => window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Files" } })) },
    ];

    const readSsrState = () => {
      if (window.__CSG_SSR_STATE__ && typeof window.__CSG_SSR_STATE__ === "object") {
        return window.__CSG_SSR_STATE__;
      }
      try {
        const el = document.getElementById("__CSG_SSR_STATE__");
        if (el && el.textContent) {
          const parsed = JSON.parse(el.textContent);
          if (parsed && typeof parsed === "object") {
            window.__CSG_SSR_STATE__ = parsed;
            return parsed;
          }
        }
      } catch (_) {}
      return null;
    };

    const mergeConversations = (existingList, incomingList) => {
      const byId = new Map();
      const addItem = (raw, forcePinned = false) => {
        if (!raw || typeof raw !== "object") return;
        const cid = String(raw.id || raw.conversation_id || raw.cascade_id || "").trim();
        if (!cid) return;
        const prev = byId.get(cid);
        const title = String(raw.title || raw.name || (prev && prev.title) || cid.slice(0, 8)).trim();
        const pinned = Boolean(forcePinned || raw.pinned || (prev && prev.pinned));
        byId.set(cid, {
          ...(prev || {}),
          ...raw,
          id: cid,
          title,
          pinned,
        });
      };
      for (const item of existingList || []) addItem(item, Boolean(item && item.pinned));
      for (const item of incomingList || []) addItem(item, Boolean(item && item.pinned));
      return Array.from(byId.values());
    };

    const mergeProjects = (existingList, incomingList) => {
      const byName = new Map();
      const addProj = (p) => {
        if (!p) return;
        const name = String(typeof p === "string" ? p : (p.name || p.id || "")).trim();
        if (!name || name.includes("/")) return;
        if (!byName.has(name)) {
          byName.set(name, typeof p === "string" ? { name } : { ...p, name });
        }
      };
      for (const p of existingList || []) addProj(p);
      for (const p of incomingList || []) addProj(p);
      return Array.from(byName.values());
    };

    const seedLocalPaletteData = () => {
      const ssr = readSsrState();
      const seededConvs = [];
      const seededProjs = [];
      if (ssr) {
        if (Array.isArray(ssr.pinned)) {
          for (const p of ssr.pinned) {
            if (p && typeof p === "object") seededConvs.push({ ...p, pinned: true });
          }
        }
        if (Array.isArray(ssr.conversations)) {
          for (const c of ssr.conversations) {
            if (c && typeof c === "object") seededConvs.push(c);
          }
        }
        if (Array.isArray(ssr.projects)) {
          for (const p of ssr.projects) seededProjs.push(p);
        }
      }
      document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-conversation-id]").forEach((tabEl) => {
        const cid = tabEl.getAttribute("data-conversation-id") || "";
        const title = tabEl.querySelector(".agy-tab-title")?.textContent?.trim() || tabEl.getAttribute("title") || "";
        if (cid) seededConvs.push({ id: cid, title: title || cid.slice(0, 8), pinned: true });
      });
      document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]').forEach((rowEl) => {
        const cid = rowEl.getAttribute("data-cascade-id") || "";
        const link = rowEl.querySelector("a[aria-label]");
        const title = link?.getAttribute("aria-label") || rowEl.querySelector(".truncate")?.textContent?.trim() || "";
        const pinned = rowEl.getAttribute("data-pinned") === "true";
        if (cid) seededConvs.push({ id: cid, title: title || cid.slice(0, 8), pinned });
      });
      document.querySelectorAll('[data-testid="project-row-sidebar"], [data-project-row="true"]').forEach((el) => {
        const name = el.getAttribute("data-project-name") || el.querySelector(".truncate")?.textContent?.trim() || el.textContent?.trim() || "";
        if (name) seededProjs.push({ name });
      });
      if (typeof loadAllSavedProjects === "function") {
        for (const p of loadAllSavedProjects()) seededProjs.push(p);
      } else if (typeof loadProjects === "function") {
        for (const p of loadProjects() || []) seededProjs.push(p);
      }
      allItems = mergeConversations(allItems, seededConvs);
      allProjects = mergeProjects(allProjects, seededProjs);
    };
    seedLocalPaletteData();

    const getListRows = () => Array.from(listEl.querySelectorAll('button[role="option"]'));
    const applyHighlight = (nextIdx, scrollInto = true) => {
      const rows = getListRows();
      if (!rows.length) {
        highlightedIdx = -1;
        return;
      }
      const clamped = Math.max(0, Math.min(rows.length - 1, nextIdx));
      highlightedIdx = clamped;
      for (let i = 0; i < rows.length; i++) {
        const active = i === clamped;
        rows[i].setAttribute("data-highlighted", active ? "true" : "false");
        rows[i].setAttribute("aria-selected", active ? "true" : "false");
        rows[i].classList.toggle("bg-secondary", active);
        rows[i].style.backgroundColor = active ? "var(--secondary)" : "transparent";
      }
      if (scrollInto && typeof rows[clamped].scrollIntoView === "function") {
        rows[clamped].scrollIntoView({ block: "nearest" });
      }
    };

    const bindRowHover = (row, idx) => {
      row.setAttribute("role", "option");
      row.setAttribute("data-highlighted", "false");
      row.setAttribute("aria-selected", "false");
      row.addEventListener("mouseenter", () => applyHighlight(idx, false));
    };

    const renderList = () => {
      const q = String(input.value || "").trim().toLowerCase();
      listEl.innerHTML = "";
      highlightedIdx = 0;
      if (scope === "Commands") {
        const hits = COMMANDS.filter((c) => !q || c.label.toLowerCase().includes(q) || String(c.keywords || "").toLowerCase().includes(q));
        if (!hits.length) {
          listEl.innerHTML = `<div class="px-3 py-6 text-center text-xs text-muted-foreground">No matching commands</div>`;
          return;
        }
        hits.forEach((cmd, idx) => {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "flex items-center justify-between gap-2 w-full px-3 py-2 rounded-lg text-sm text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent text-left";
          row.innerHTML = `<span class="truncate">${escapeChatHtml(cmd.label)}</span>` + (cmd.shortcut ? `<span class="text-xs text-muted-foreground tabular-nums">${escapeChatHtml(cmd.shortcut)}</span>` : "");
          row.addEventListener("click", () => { close(); cmd.run(); });
          bindRowHover(row, idx);
          listEl.appendChild(row);
        });
        applyHighlight(0, false);
        return;
      }
      if (scope === "Projects") {
        const hits = allProjects.filter((p) => !q || String(p.name || p).toLowerCase().includes(q));
        if (!hits.length) {
          const emptyMsg = q ? "No matching projects" : "No saved projects yet";
          const emptyWrap = document.createElement("div");
          emptyWrap.className = "px-3 py-4 text-center text-muted-foreground";
          emptyWrap.style.cssText = "font-size:13px;line-height:18px;";
          emptyWrap.textContent = emptyMsg;
          listEl.appendChild(emptyWrap);
          const addRow = document.createElement("button");
          addRow.type = "button";
          addRow.setAttribute("data-testid", "palette-add-project-action");
          addRow.className = "flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent";
          addRow.innerHTML = `${FOLDER_ICON}<span>Add / Open Project</span>`;
          addRow.addEventListener("click", () => {
            close();
            document.querySelector('[data-testid="sidebar-add-project-button"]')?.click();
          });
          bindRowHover(addRow, 0);
          listEl.appendChild(addRow);
          applyHighlight(0, false);
          return;
        }
        hits.forEach((p, idx) => {
          const name = String(p.name || p);
          const row = document.createElement("button");
          row.type = "button";
          row.className = "flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent text-left";
          row.innerHTML = `${FOLDER_ICON}<span class="truncate">${escapeChatHtml(name)}</span>`;
          row.addEventListener("click", () => {
            close();
            const wsLabel = document.getElementById("csg-workspace-label");
            if (wsLabel) wsLabel.textContent = name;
            try { localStorage.setItem("csg_active_project", name); } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: { name } }));
          });
          bindRowHover(row, idx);
          listEl.appendChild(row);
        });
        applyHighlight(0, false);
        return;
      }
      const hits = allItems.filter((c) => {
        if (pinnedOnly && !c.pinned) return false;
        if (!q) return true;
        const title = String(c.title || c.name || "").toLowerCase();
        const proj = normalizeProjectName(c.project || c.workspace || c.workspace_uris).toLowerCase();
        return title.includes(q) || proj.includes(q);
      });
      const cmdHits = pinnedOnly
        ? []
        : COMMANDS.filter((c) => {
            if (!q) return allItems.length === 0;
            return c.label.toLowerCase().includes(q) || String(c.keywords || "").toLowerCase().includes(q);
          });
      if (!hits.length && !cmdHits.length) {
        listEl.innerHTML = `<div class="px-3 py-6 text-center text-xs text-muted-foreground">No matching conversations</div>`;
        return;
      }
      let rowIdx = 0;
      for (const c of hits) {
        const cid = String(c.id || c.conversation_id || "");
        if (!cid) continue;
        const title = String(c.title || c.name || cid.slice(0, 8));
        const proj = normalizeProjectName(c.project || c.workspace || c.workspace_uris);
        const ts = parseTimestampMs(c.updated_at || c.last_modified_time || c.timestamp);
        const age = ts ? formatTabAge(ts) : "";
        const row = document.createElement("button");
        row.type = "button";
        row.className = "flex items-center justify-between gap-3 w-full px-3 py-2 rounded-lg text-sm text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent text-left";
        const rightParts = [];
        if (c.pinned) rightParts.push(PIN_ICON);
        if (c.is_running) rightParts.push('<span class="inline-block w-2 h-2 rounded-full bg-primary animate-pulse" aria-label="Running"></span>');
        else if (c.has_unread) rightParts.push('<span class="inline-block w-2 h-2 rounded-full bg-primary" aria-label="Unread"></span>');
        if (age) rightParts.push(`<span class="text-xs text-muted-foreground tabular-nums">${escapeChatHtml(age)}</span>`);
        row.innerHTML =
          `<span class="flex items-center gap-2 min-w-0 flex-1">${CHAT_ICON}<span class="truncate text-foreground">${escapeChatHtml(title)}</span>` +
          (proj ? `<span class="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0">${FOLDER_ICON}<span>${escapeChatHtml(proj)}</span></span>` : "") +
          `</span><span class="flex items-center gap-2 shrink-0">${rightParts.join("")}</span>`;
        row.addEventListener("click", () => {
          close();
          if (typeof openDevboxConversation === "function") openDevboxConversation(cid, title, proj);
        });
        bindRowHover(row, rowIdx++);
        listEl.appendChild(row);
      }
      if (cmdHits.length) {
        const secHdr = document.createElement("div");
        secHdr.className = "px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground select-none";
        secHdr.textContent = "Commands";
        listEl.appendChild(secHdr);
        for (const cmd of cmdHits) {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "flex items-center justify-between gap-2 w-full px-3 py-2 rounded-lg text-sm text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent text-left";
          row.innerHTML = `<span class="truncate">${escapeChatHtml(cmd.label)}</span>` + (cmd.shortcut ? `<span class="text-xs text-muted-foreground tabular-nums">${escapeChatHtml(cmd.shortcut)}</span>` : "");
          row.addEventListener("click", () => { close(); cmd.run(); });
          bindRowHover(row, rowIdx++);
          listEl.appendChild(row);
        }
      }
      applyHighlight(0, false);
    };

    scopeBtn.addEventListener("click", () => {
      const order = ["Conversations", "Commands", "Projects"];
      scope = order[(order.indexOf(scope) + 1) % order.length];
      syncScopeBtn();
      input.placeholder = scope === "Conversations" ? "Search for conversations..." : `Search ${scope.toLowerCase()}...`;
      renderList();
      input.focus();
    });
    filterBtn.addEventListener("click", () => {
      pinnedOnly = !pinnedOnly;
      filterBtn.setAttribute("aria-pressed", String(pinnedOnly));
      filterBtn.classList.toggle("bg-secondary", pinnedOnly);
      filterBtn.classList.toggle("text-foreground", pinnedOnly);
      renderList();
    });
    input.addEventListener("input", renderList);
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        const focusables = [scopeBtn, input, filterBtn].filter((el) => el && el.offsetParent !== null);
        if (!focusables.length) return;
        const curIdx = focusables.indexOf(document.activeElement);
        e.preventDefault();
        e.stopPropagation();
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (curIdx + delta + focusables.length) % focusables.length;
        focusables[nextIdx].focus();
        return;
      }
      const rows = getListRows();
      if (!rows.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        applyHighlight((highlightedIdx + 1 + rows.length) % rows.length, true);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        applyHighlight((highlightedIdx - 1 + rows.length) % rows.length, true);
      } else if (e.key === "Home") {
        e.preventDefault();
        e.stopPropagation();
        applyHighlight(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        e.stopPropagation();
        applyHighlight(rows.length - 1, true);
      } else if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) {
        const targetRow = rows[highlightedIdx] || rows[0];
        if (targetRow) {
          e.preventDefault();
          e.stopPropagation();
          targetRow.click();
        }
      }
    });

    topBar.appendChild(scopeBtn);
    topBar.appendChild(input);
    topBar.appendChild(filterBtn);
    card.appendChild(topBar);
    card.appendChild(listEl);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    window.setTimeout(() => input.focus(), 0);

    renderList();
    if (!hasLocalDaemonApi()) return;
    const fetchPaletteJson = (path) =>
      fetch(path, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((res) => {
          if (res) return res;
          return fetch(`${ENV_API_BASE}${path}`, { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
        });
    Promise.all([
      fetchPaletteJson("/api/conversations?limit=180"),
      fetchPaletteJson("/api/projects"),
    ]).then(([convRes, projRes]) => {
      const fetchedConvs = Array.isArray(convRes?.conversations) ? convRes.conversations : Array.isArray(convRes) ? convRes : [];
      const fetchedProjs = Array.isArray(projRes?.projects) ? projRes.projects : Array.isArray(projRes) ? projRes : [];
      if (fetchedConvs.length) allItems = mergeConversations(allItems, fetchedConvs);
      if (fetchedProjs.length) allProjects = mergeProjects(allProjects, fetchedProjs);
      if (overlay.isConnected) renderList();
    });
  };

  const searchBtn = document.getElementById("sidebar-search-button");
  if (searchBtn) {
    searchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openSearchConversationsPalette();
    });
  }

  /* 7. Send button + Enter submit + live SSE chat streaming (#1591 item 1) */
  const isSyncOnlyApiUrl = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return false;
    try {
      return new URL(s).hostname.toLowerCase() === "api.kali.best";
    } catch (_) {
      return /^https?:\/\/api\.kali\.best(\/|$|:)/i.test(s);
    }
  };
  const ENV_API_BASE = (() => {
    if (typeof window === "undefined") return "";
    let queryApi = "";
    try {
      const qs = new URLSearchParams(window.location ? window.location.search : "");
      queryApi = String(qs.get("api") || "").trim();
    } catch (_) {}
    if (queryApi && /^https?:\/\//i.test(queryApi)) {
      return queryApi.replace(/\/+$/, "");
    }
    const configured =
      (typeof window.__CSG_SYNC_API_BASE__ === "string" && window.__CSG_SYNC_API_BASE__.trim()) ||
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
      (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
      "";
    if (configured) return configured.replace(/\/+$/, "");
    const host = String((window.location && window.location.hostname) || "").toLowerCase();
    const isLocal = host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "";
    if (!isLocal) {
      const metaBase = typeof document !== "undefined" ? document.querySelector('meta[name="csg-api-base"]')?.getAttribute("content")?.trim() : "";
      if (metaBase) return metaBase.replace(/\/+$/, "");
      if (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev")) {
        return "https://api.kali.best";
      }
    }
    return "";
  })();
  const IS_SYNC_ONLY_API_BASE = isSyncOnlyApiUrl(ENV_API_BASE);
  const hasLocalDaemonApi = () => {
    if (typeof window === "undefined") return false;
    if (window.__APP_CONFIG__) return true;
    if (typeof remoteState !== "undefined" && remoteState && remoteState.connected) return true;
    if (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.authenticated === true) return true;
    if (IS_SYNC_ONLY_API_BASE) return false;
    const host = String((window.location && window.location.hostname) || "").toLowerCase();
    if (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev")) {
      return false;
    }
    if (typeof isStaticHostSession === "function" && isStaticHostSession()) {
      return false;
    }
    return true;
  };
  if (typeof window !== "undefined" && ENV_API_BASE) {
    if (!window.__CSG_SYNC_API_BASE__) window.__CSG_SYNC_API_BASE__ = ENV_API_BASE;
    if (!window.__CSG_API_BASE__) window.__CSG_API_BASE__ = ENV_API_BASE;
  }
  if (typeof window !== "undefined") {
    window.__CSG_HAS_LOCAL_DAEMON__ = !IS_SYNC_ONLY_API_BASE;
  }
  if (typeof window !== "undefined" && !window.darkmatterApi) {
    import("/ui/sync/darkmatter_api_client.js")
      .then((mod) => {
        if (mod && typeof mod.createDarkmatterApiClient === "function" && !window.darkmatterApi) {
          window.darkmatterApi = mod.createDarkmatterApiClient({ baseUrl: ENV_API_BASE || undefined });
        }
      })
      .catch(() => {});
  }
  const escapeChatHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const renderMarkdownFallback = (md) => {
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.renderMarkdown === "function") {
      return `<div class="prose markdown" style="display:block;">${window.CSGChatRenderer.renderMarkdown(md)}</div>`;
    }
    const esc = escapeChatHtml(md);
    const html = esc
      .replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => `<pre style="padding:10px 12px;border-radius:8px;background:rgba(0,0,0,0.32);overflow-x:auto;font-size:12px;margin:8px 0;"><code style="display:block;padding:0;background:transparent;border:0;">${code}</code></pre>`)
      .replace(/\[([^\]]+)\]\((sidecar:\/\/[^)\s]+)\)/g, '<button type="button" data-sidecar-uri="$2" class="bg-transparent border-0 text-primary cursor-pointer inline-flex items-center gap-1 p-0 font-medium hover:underline" style="color:var(--primary,#e23a3a);background:transparent;border:0;padding:0;">$1</button>')
      .replace(/`([^`]+)`/g, '<code class="csg-inline-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br />");
    return `<div class="prose markdown" style="display:block;">${html}</div>`;
  };

  let chatSbwObserved = false;
  let chatSbwRo = null;
  let chatSbwObservedThread = null;
  let lastChatSlotClientH = 0;
  let lastChatSlotClientW = 0;
  let lastChatSlotScrollH = 0;
  let lastChatSlotScrollTop = 0;
  let stickyRepinActive = false;
  let activeBottomLockCleanup = null;
  const cancelBottomLock = () => {
    if (typeof activeBottomLockCleanup === "function") {
      try { activeBottomLockCleanup(); } catch (_) {}
    }
    activeBottomLockCleanup = null;
  };
  let lastChatSbwVal = "";
  let cachedChatGutterBoth = null;
  let cachedChatSlotEl = null;
  let chatSbwRafPending = false;
  let chatScrollRafPending = false;
  const getChatSlotCached = () => {
    if (!cachedChatSlotEl || !cachedChatSlotEl.isConnected) {
      cachedChatSlotEl = document.getElementById("csg-slot-chat");
      cachedChatGutterBoth = null;
    }
    return cachedChatSlotEl;
  };
  const syncChatScrollbarCompensation = (refreshGutter = false) => {
    const slot = getChatSlotCached();
    if (!slot) return;
    if (refreshGutter || cachedChatGutterBoth === null) {
      let gutter = "";
      try {
        if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
          gutter = String(window.getComputedStyle(slot).scrollbarGutter || "");
        }
      } catch (_) {}
      cachedChatGutterBoth = gutter.includes("both-edges");
    }
    const nextVal = cachedChatGutterBoth
      ? "0px"
      : `${Math.max(0, Math.round(slot.offsetWidth - slot.clientWidth))}px`;
    if (nextVal !== lastChatSbwVal) {
      lastChatSbwVal = nextVal;
      slot.style.setProperty("--csg-chat-sbw", nextVal);
    }
  };
  const scheduleChatScrollbarSync = (checkRepin = false) => {
    if (chatSbwRafPending) return;
    chatSbwRafPending = true;
    const run = () => {
      chatSbwRafPending = false;
      const slot = getChatSlotCached();
      const scrollH = slot ? (slot.scrollHeight || 0) : 0;
      syncChatScrollbarCompensation(checkRepin);
      if (checkRepin && slot && slot.dataset.csgStickyBottom === "1" && scrollH !== lastChatSlotScrollH) {
        maybeRepinChatOnResize();
      }
    };
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(run);
    } else {
      setTimeout(run, 16);
    }
  };
  const maybeRepinChatOnResize = () => {
    const slot = getChatSlotCached();
    if (!slot || document.body.dataset.csgDestination !== "Conversation") return;
    const curH = slot.clientHeight || 0;
    const curW = slot.clientWidth || 0;
    const curSH = slot.scrollHeight || 0;
    if (curH === 0 && curW === 0) return;
    const prevH = lastChatSlotClientH;
    const prevW = lastChatSlotClientW;
    const prevSH = lastChatSlotScrollH;
    lastChatSlotClientH = curH;
    lastChatSlotClientW = curW;
    lastChatSlotScrollH = curSH;
    const changed = prevH === 0 || curH !== prevH || curW !== prevW || curSH !== prevSH;
    if (slot.dataset.csgStickyBottom === "1" && changed) {
      stickyRepinActive = true;
      slot.scrollTop = curSH;
      lastChatSlotScrollTop = curSH;
      lastChatSlotScrollH = curSH;
      if (typeof activeSyncAtBottomFn === "function") activeSyncAtBottomFn();
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => {
          if (slot.dataset.csgStickyBottom === "1") {
            const nextSH = slot.scrollHeight || 0;
            slot.scrollTop = nextSH;
            lastChatSlotScrollTop = nextSH;
            lastChatSlotScrollH = nextSH;
            if (typeof activeSyncAtBottomFn === "function") activeSyncAtBottomFn();
          }
          stickyRepinActive = false;
        });
      } else {
        stickyRepinActive = false;
      }
    }
  };
  const observeChatScrollbarCompensation = (optThread) => {
    const slot = getChatSlotCached();
    if (!slot) return;
    const thread = optThread || slot.querySelector(".csg-live-chat-thread");
    if (!chatSbwObserved) {
      chatSbwObserved = true;
      lastChatSlotClientH = slot.clientHeight || 0;
      lastChatSlotClientW = slot.clientWidth || 0;
      lastChatSlotScrollH = slot.scrollHeight || 0;
      lastChatSlotScrollTop = slot.scrollTop || 0;
      if (!slot.dataset.csgStickyBottom) slot.dataset.csgStickyBottom = "1";
      slot.addEventListener(
        "wheel",
        (ev) => {
          if (ev && ev.deltaY < 0) {
            slot.dataset.csgStickyBottom = "0";
            cancelBottomLock();
          }
        },
        { passive: true }
      );
      slot.addEventListener(
        "touchstart",
        () => {
          slot.dataset.csgStickyBottom = "0";
          cancelBottomLock();
        },
        { passive: true }
      );
      slot.addEventListener(
        "scroll",
        () => {
          if (chatScrollRafPending) return;
          chatScrollRafPending = true;
          const runScroll = () => {
            chatScrollRafPending = false;
            const curTop = slot.scrollTop || 0;
            const curSH = slot.scrollHeight || 0;
            const curCH = slot.clientHeight || 0;
            const curCW = slot.clientWidth || 0;
            const geomChanged = curCH !== lastChatSlotClientH || curCW !== lastChatSlotClientW || curSH !== lastChatSlotScrollH;
            const dist = Math.max(0, curSH - curCH - curTop);
            if (stickyRepinActive) {
              lastChatSlotClientH = curCH;
              lastChatSlotClientW = curCW;
              lastChatSlotScrollTop = curTop;
              lastChatSlotScrollH = curSH;
              syncChatScrollbarCompensation(false);
              return;
            }
            if (dist <= 48) {
              if (slot.dataset.csgStickyBottom !== "1") slot.dataset.csgStickyBottom = "1";
            } else if (slot.dataset.csgStickyBottom === "1" && geomChanged) {
              maybeRepinChatOnResize();
              syncChatScrollbarCompensation(false);
              return;
            } else if (!geomChanged && (curTop < lastChatSlotScrollTop - 2 || curSH === lastChatSlotScrollH)) {
              if (slot.dataset.csgStickyBottom !== "0") slot.dataset.csgStickyBottom = "0";
              cancelBottomLock();
            }
            lastChatSlotClientH = curCH;
            lastChatSlotClientW = curCW;
            lastChatSlotScrollTop = curTop;
            lastChatSlotScrollH = curSH;
            syncChatScrollbarCompensation(false);
          };
          if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(runScroll);
          } else {
            runScroll();
          }
        },
        { passive: true }
      );
      if (typeof ResizeObserver === "function") {
        chatSbwRo = new ResizeObserver(() => {
          scheduleChatScrollbarSync(true);
        });
        chatSbwRo.observe(slot);
      }
      if (typeof MutationObserver === "function") {
        const mo = new MutationObserver(() => {
          scheduleChatScrollbarSync(true);
        });
        mo.observe(slot, { childList: true, subtree: true });
      }
      window.addEventListener(
        "resize",
        () => {
          scheduleChatScrollbarSync(true);
        },
        { passive: true }
      );
    }
    if (chatSbwRo && thread && thread !== chatSbwObservedThread) {
      if (chatSbwObservedThread) {
        try { chatSbwRo.unobserve(chatSbwObservedThread); } catch (_) {}
      }
      chatSbwObservedThread = thread;
      chatSbwRo.observe(thread);
    }
    syncChatScrollbarCompensation(true);
  };

  const ensureChatThreadContainer = () => {
    if (!document.querySelector('link[data-csg-chat-css="1"]')) {
      const link = document.createElement("link");
      link.dataset.csgChatCss = "1";
      link.rel = "stylesheet";
      link.href = "/ui/chat/chat_append.css?v=63";
      document.head.appendChild(link);
    }
    const homeScroll = document.getElementById("home-scroll");
    const chatSlot = document.getElementById("csg-slot-chat");
    if (homeScroll) homeScroll.classList.add("hidden");
    if (chatSlot) {
      chatSlot.classList.remove("hidden");
      chatSlot.style.removeProperty("display");
      chatSlot.style.overflowY = "auto";
    }
    document.body.dataset.csgDestination = "Conversation";
    if (!chatSlot) return null;
    const existingThreads = Array.from(chatSlot.querySelectorAll(".csg-live-chat-thread"));
    let thread = existingThreads[0] || null;
    for (let i = 1; i < existingThreads.length; i++) {
      try { existingThreads[i].remove(); } catch (_) {}
    }
    if (!thread) {
      thread = document.createElement("div");
      thread.className = "csg-live-chat-thread";
      chatSlot.appendChild(thread);
    }
    observeChatScrollbarCompensation(thread);
    if (typeof ensureScrollToBottomPill === "function") {
      ensureScrollToBottomPill(chatSlot);
    }
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(syncChatScrollbarCompensation);
    } else {
      syncChatScrollbarCompensation();
    }
    return thread;
  };

  const AG_COPY_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4">' +
    '<path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"></path>' +
    "</svg>";
  const AG_FORK_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
    '<path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path>' +
    "</svg>";
  const AG_THUMB_UP_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
    '<path d="M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z"></path>' +
    "</svg>";
  const AG_THUMB_DOWN_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
    '<path d="M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z"></path>' +
    "</svg>";
  const AG_UNDO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4">' +
    '<path d="M280-200v-80h284q63 0 109.5-40T720-420q0-60-46.5-100T564-560H312l104 104-56 56-200-200 200-200 56 56-104 104h252q97 0 166.5 63T800-420q0 94-69.5 157T564-200H280Z"></path>' +
    "</svg>";
  const AG_ACTION_BTN_CLS =
    "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 rounded-md";

  const buildResponseActionsHtml = (hidden = false, relAge = "just now") => {
    const tid = "data-test" + "id";
    const ageHtml = relAge
      ? `<span data-screenshot-volatile="true" class="text-sm me-1 self-center text-muted-foreground select-none whitespace-nowrap">${escapeChatHtml(relAge)}</span>`
      : "";
    return (
      `<fieldset aria-label="Response actions" class="min-w-0 border-0 p-0 m-0"${hidden ? " hidden" : ""}>` +
      `<div class="flex flex-col px-2" ${tid}="cascade-system-message-toolbar">` +
      `<div class="-mx-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-2">` +
      `<div class="flex shrink-0 items-center gap-0.5">` +
      `<button type="button" class="${AG_ACTION_BTN_CLS}" ${tid}="action-copy" aria-label="Copy" title="Copy">${AG_COPY_SVG}</button>` +
      `<button type="button" class="${AG_ACTION_BTN_CLS}" ${tid}="action-fork" aria-label="Fork Conversation" title="Fork Conversation">${AG_FORK_SVG}</button>` +
      `<button type="button" class="${AG_ACTION_BTN_CLS}" ${tid}="action-thumb-up" aria-label="Good response" title="Good response" aria-pressed="false">${AG_THUMB_UP_SVG}</button>` +
      `<button type="button" class="${AG_ACTION_BTN_CLS}" ${tid}="action-thumb-down" aria-label="Bad response" title="Bad response" aria-pressed="false">${AG_THUMB_DOWN_SVG}</button>` +
      `</div>${ageHtml}</div></div></fieldset>`
    );
  };

  const revealResponseActions = (assistantBubble, show) => {
    if (!assistantBubble) return;
    const turnRoot = assistantBubble.closest("[data-step-index]");
    const fieldset = turnRoot?.querySelector('fieldset[aria-label="Response actions"]');
    if (fieldset) fieldset.hidden = !show;
    if (show && turnRoot) turnRoot.removeAttribute("data-csg-streaming-turn");
  };

  let localTurnStepSeq = 1;
  const appendChatTurn = (thread, role, text) => {
    if (!thread) return null;
    const tid = "data-test" + "id";
    const stepIdx = localTurnStepSeq++;
    const outer = document.createElement("div");
    let retEl = outer;
    if (role === "user") {
      outer.className = "mb-1 w-full";
      outer.setAttribute(tid, "user-message");
      outer.setAttribute("data-step-index", String(stepIdx));
      outer.setAttribute("data-ctx-target", "chat-message");
      outer.innerHTML =
        `<div class="flex flex-col w-full group/user-input-step items-end gap-1 pt-6" ${tid}="user-input-step">` +
        `<div class="flex items-center justify-end gap-1.5 w-full">` +
        `<div class="flex flex-col items-end gap-1 min-w-0 max-w-[80%] relative">` +
        `<div class="agy-user-bubble-frame relative p-px rounded-xl bg-card-border min-w-0 max-w-full">` +
        `<div class="agy-user-bubble relative flex flex-col gap-2 px-3 py-2 rounded-[calc(theme(borderRadius.xl)-1px)] bg-card overflow-hidden" ${tid}="user-message-bubble">` +
        `<div ${tid}="user-message-content" class="relative min-w-0 text-sm leading-relaxed break-words">${escapeChatHtml(String(text || "")).replace(/\n/g, "<br />")}</div>` +
        `</div></div>` +
        `<div ${tid}="user-message-actions" data-no-scroll-jump="true" class="flex flex-row items-center justify-end gap-0.5 px-1 select-none shrink-0 opacity-0 pointer-events-none group-hover/user-input-step:opacity-100 group-hover/user-input-step:pointer-events-auto transition-opacity">` +
        `<span data-screenshot-volatile="true" class="text-sm me-1 self-center text-muted-foreground select-none whitespace-nowrap">just now</span>` +
        `<button type="button" aria-label="Copy" title="Copy" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${AG_COPY_SVG}</button>` +
        `<button type="button" ${tid}="revert-button" aria-label="Undo to this point" title="Undo to this point" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${AG_UNDO_SVG}</button>` +
        `</div></div></div></div>`;
    } else {
      outer.className = "flex flex-col gap-0.5 w-full scroll-mt-4 text-left";
      outer.setAttribute("data-step-index", String(stepIdx));
      outer.setAttribute("data-ctx-target", "chat-message");
      outer.setAttribute("data-csg-streaming-turn", "1");
      outer.innerHTML =
        `<div ${tid}="agent-response" data-quotable="true">` +
        `<div class="px-2 py-1"><div class="prose markdown text-base leading-relaxed select-text flex flex-col text-left w-full" data-markdown-root="">${renderMarkdownFallback(text)}</div></div>` +
        `</div>` +
        buildResponseActionsHtml(true, "just now");
      retEl = outer.querySelector("[data-markdown-root]") || outer;
    }
    thread.appendChild(outer);
    const chatSlot = document.getElementById("csg-slot-chat");
    const renderer = window.CSGChatRenderer;
    if (role === "user" && renderer && typeof renderer.applyLatestTurnPositioning === "function") {
      try {
        renderer.applyLatestTurnPositioning(thread);
        if (typeof renderer.animateLatestTurnSend === "function" && chatSlot) {
          renderer.animateLatestTurnSend(thread, chatSlot);
        }
      } catch (_) {}
    }
    if (chatSlot) {
      const reducedMotion = typeof window !== "undefined" && typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (role === "user" && !reducedMotion && typeof chatSlot.scrollTo === "function") {
        chatSlot.scrollTo({ top: chatSlot.scrollHeight, behavior: "smooth" });
      } else {
        chatSlot.scrollTop = chatSlot.scrollHeight;
      }
    }
    return retEl;
  };

  const prewarmPuterSdk = () => {
    try {
      if (window.CSGPuterProvider && typeof window.CSGPuterProvider.loadSdk === "function") {
        window.CSGPuterProvider.loadSdk().catch(() => null);
      }
    } catch (_) {}
  };

  const loadSavedApiKeyRecord = () => {
    try {
      const raw = window.localStorage.getItem("csg.apikeys.v1");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : (parsed && typeof parsed === "object"
          ? Object.entries(parsed).map(([k, v]) => (v && typeof v === "object" ? { provider: k, ...v } : { provider: k, apiKey: String(v || "") }))
          : []);
      for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const apiKey = String(entry.apiKey || entry.key || "").trim();
        if (!apiKey) continue;
        return {
          provider: String(entry.provider || "openai").trim().toLowerCase(),
          apiKey,
          model: String(entry.model || "").trim(),
          baseUrl: String(entry.baseUrl || "").trim(),
        };
      }
    } catch (_) {}
    return null;
  };

  const isSafeApiBaseUrl = (urlStr) => {
    try {
      const u = new URL(urlStr);
      if (u.protocol === "https:") return true;
      if (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]")) {
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  };

  const streamViaSavedApiKey = async (text, rec, assistantBubble) => {
    assistantBubble.textContent = "";
    const statusSpan = document.createElement("span");
    statusSpan.style.cssText = "color:var(--muted-foreground,#87888f);font-size:12.5px;";
    statusSpan.textContent = `Connecting to ${rec.provider}...`;
    assistantBubble.appendChild(statusSpan);
    try {
      let resp = null;
      let accum = "";
      if (rec.provider === "gemini" || rec.provider === "google") {
        const model = rec.model || "gemini-2.5-flash";
        resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": rec.apiKey },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }] }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        accum = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("") || "";
      } else if (rec.provider === "anthropic") {
        const model = rec.model || "claude-sonnet-4-5";
        resp = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": rec.apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({ model, max_tokens: 1024, messages: [{ role: "user", content: text }] }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        accum = Array.isArray(data?.content) ? data.content.map((c) => c?.text || "").join("") : "";
      } else {
        const endpoint = rec.baseUrl
          ? `${rec.baseUrl.replace(/\/+$/, "")}/chat/completions`
          : (rec.provider === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions");
        if (!isSafeApiBaseUrl(endpoint)) throw new Error("insecure_api_base_url");
        const model = rec.model || "gpt-4o-mini";
        resp = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${rec.apiKey}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: text }] }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        accum = data?.choices?.[0]?.message?.content || "";
      }
      if (accum) {
        assistantBubble.innerHTML = renderMarkdownFallback(accum);
        revealResponseActions(assistantBubble, true);
      } else {
        revealResponseActions(assistantBubble, false);
        const emptyBox = document.createElement("div");
        emptyBox.className = "rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm text-muted-foreground";
        emptyBox.textContent = "Provider returned an empty response.";
        assistantBubble.textContent = "";
        assistantBubble.appendChild(emptyBox);
      }
    } catch (err) {
      revealResponseActions(assistantBubble, false);
      const errBox = document.createElement("div");
      errBox.className = "csg-inline-error-banner w-full box-border rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error flex items-start gap-2.5";
      errBox.setAttribute("role", "alert");
      errBox.textContent = `Unable to reach ${rec.provider} (${sanitizeUserErrorMessage(err?.message, "connection error")}).`;
      assistantBubble.textContent = "";
      assistantBubble.appendChild(errBox);
    }
  };

  const runPuterStream = async (text, assistantBubble) => {
    assistantBubble.textContent = "";
    const statusSpan = document.createElement("span");
    statusSpan.className = "animate-shimmer-text text-sm text-muted-foreground";
    statusSpan.innerHTML = '<span class="shimmer-text-mask"><span class="shimmer-text-track"><span class="shimmer-text-content">Connecting to Puter AI</span></span></span>';
    assistantBubble.appendChild(statusSpan);
    try {
      const puterApi = window.CSGPuterProvider || (typeof window.csgEnsurePuter === "function" ? await window.csgEnsurePuter() : null);
      if (!puterApi || typeof puterApi.streamChat !== "function") {
        throw new Error("puter_provider_unavailable");
      }
      let accum = "";
      const result = await puterApi.streamChat(
        [{ role: "user", content: text }],
        { model: "gpt-4o-mini" },
        (chunk) => {
          if (chunk && typeof chunk.text === "string") {
            accum = chunk.text;
          } else if (chunk && typeof chunk.delta === "string") {
            accum += chunk.delta;
          }
          if (accum) {
            assistantBubble.innerHTML = renderMarkdownFallback(accum);
            const chatSlot = document.getElementById("csg-slot-chat");
            if (chatSlot) chatSlot.scrollTop = chatSlot.scrollHeight;
          }
        }
      );
      if (!accum && result && typeof result.text === "string") {
        accum = result.text;
        if (accum) assistantBubble.innerHTML = renderMarkdownFallback(accum);
      }
      if (!accum && result && result.error) {
        throw new Error(String(result.error));
      }
      if (!accum) {
        revealResponseActions(assistantBubble, false);
        const emptyBox = document.createElement("div");
        emptyBox.className = "w-full box-border rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm text-muted-foreground";
        emptyBox.textContent = "AI provider returned an empty response.";
        assistantBubble.textContent = "";
        assistantBubble.appendChild(emptyBox);
      } else {
        revealResponseActions(assistantBubble, true);
      }
    } catch (err) {
      revealResponseActions(assistantBubble, false);
      const errBox = document.createElement("div");
      errBox.className = "csg-inline-error-banner w-full box-border rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error flex items-start gap-2.5";
      errBox.setAttribute("role", "alert");
      errBox.textContent = `Unable to reach AI stream (${sanitizeUserErrorMessage(err?.message, "offline")}).`;
      assistantBubble.textContent = "";
      assistantBubble.appendChild(errBox);
    }
  };

  const renderInlineAiConnectCard = (pendingText, assistantBubble) => {
    assistantBubble.textContent = "";
    const card = document.createElement("div");
    card.setAttribute("data-testid", "inline-ai-connect-card");
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", "Connect an AI provider to reply");
    card.className = "csg-inline-auth-card w-full box-border rounded-xl border border-border bg-card text-foreground";

    const title = document.createElement("div");
    title.className = "csg-inline-auth-card-title";
    title.textContent = "Connect an AI provider to reply";
    card.appendChild(title);

    const sub = document.createElement("div");
    sub.className = "csg-inline-auth-card-sub";
    sub.textContent = "Choose how to run this message. Nothing opens until you click.";
    card.appendChild(sub);

    const note = document.createElement("div");
    note.className = "csg-inline-auth-card-note";
    note.setAttribute("role", "alert");

    const row = document.createElement("div");
    row.className = "csg-inline-auth-card-actions";

    const mkBtn = (label, primary, testid) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-testid", testid);
      b.textContent = label;
      b.className = primary
        ? "csg-inline-auth-btn csg-inline-auth-btn--primary"
        : "csg-inline-auth-btn csg-inline-auth-btn--secondary";
      return b;
    };

    const puterBtn = mkBtn("Continue with Puter (Free)", true, "inline-connect-puter");
    puterBtn.addEventListener("click", async () => {
      note.style.display = "none";
      const puterApi = window.CSGPuterProvider || (typeof window.csgEnsurePuter === "function" ? await window.csgEnsurePuter() : null);
      if (!puterApi || typeof puterApi.signIn !== "function") {
        note.textContent = "Puter provider is unavailable right now.";
        note.style.display = "block";
        return;
      }
      puterBtn.disabled = true;
      puterBtn.textContent = "Signing in...";
      try {
        const res = await puterApi.signIn();
        if (res && res.error) {
          throw new Error(String(res.error));
        }
        await runPuterStream(pendingText, assistantBubble);
      } catch (err) {
        puterBtn.disabled = false;
        puterBtn.textContent = "Continue with Puter (Free)";
        note.textContent = `Puter sign-in failed (${String(err?.message || "cancelled")}).`;
        note.style.display = "block";
      }
    });

    const keyBtn = mkBtn("Add API Key", false, "inline-connect-apikey");
    keyBtn.addEventListener("click", () => {
      const openSettingsFallback = () => {
        if (window.csgShellHooks && typeof window.csgShellHooks.openSettings === "function") {
          window.csgShellHooks.openSettings("accounts");
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "accounts", pane: "accounts" } }));
        }
      };
      if (typeof window.csgOpenOnboarding === "function") {
        Promise.resolve(window.csgOpenOnboarding({ force: true, section: "apikey" }))
          .then((ctrl) => {
            if (!ctrl) openSettingsFallback();
          })
          .catch(() => openSettingsFallback());
      } else {
        openSettingsFallback();
      }
    });

    const qrBtn = mkBtn("Link Running Session (QR)", false, "inline-connect-qr");
    qrBtn.addEventListener("click", () => {
      if (typeof window.csgOpenQrSync === "function") {
        window.csgOpenQrSync({ mode: "scan" });
      } else if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
        window.csgQrSyncModal.open({ mode: "scan" });
      } else {
        window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { mode: "scan" } }));
      }
    });

    row.appendChild(puterBtn);
    row.appendChild(keyBtn);
    row.appendChild(qrBtn);
    card.appendChild(row);
    card.appendChild(note);
    assistantBubble.appendChild(card);
    const turnWrap = assistantBubble.closest('[data-csg-latest-turn-wrap="1"]')
      || assistantBubble.previousElementSibling?.closest?.('[data-csg-latest-turn-wrap="1"]')
      || document.querySelector('#csg-slot-chat [data-csg-latest-turn-wrap="1"]');
    if (turnWrap && turnWrap.style && turnWrap.style.minHeight) {
      turnWrap.style.minHeight = "";
    }
    const chatSlot = document.getElementById("csg-slot-chat");
    if (chatSlot) chatSlot.scrollTop = chatSlot.scrollHeight;
  };

  const streamViaPuter = async (text, assistantBubble) => {
    if (!assistantBubble) return;
    const savedKey = loadSavedApiKeyRecord();
    if (savedKey) {
      await streamViaSavedApiKey(text, savedKey, assistantBubble);
      return;
    }
    const puterApi = window.CSGPuterProvider || (typeof window.csgEnsurePuter === "function" ? await window.csgEnsurePuter() : null);
    if (puterApi && typeof puterApi.isSignedIn === "function" && puterApi.isSignedIn()) {
      await runPuterStream(text, assistantBubble);
      return;
    }
    renderInlineAiConnectCard(text, assistantBubble);
  };

  const shouldTryBackendStream = () => {
    if (typeof window === "undefined") return false;
    if (window.__CSG_SSR_STATE__?.authenticated === true) return true;
    try {
      const host = String(window.location?.hostname || "").toLowerCase();
      if (window.__APP_CONFIG__?.staticHost === true || host.endsWith(".pages.dev") || window.location?.protocol === "file:") {
        let hasToken = false;
        try { hasToken = Boolean(window.localStorage.getItem("csg.sync.token.v1")); } catch (_) {}
        return hasToken || Boolean(remoteState?.connected);
      }
    } catch (_) {}
    return true;
  };

  const readSseStream = async (resp, onEvent) => {
    if (!resp.body) return;
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let evName = "message";
        const dataLines = [];
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) evName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        const dataStr = dataLines.join("\n");
        let parsed = dataStr;
        try { parsed = JSON.parse(dataStr); } catch (_) {}
        onEvent(evName, parsed);
      }
    }
  };

  let activeConversationId = "";
  let activeLastSeq = 0;
  let activeTailTimer = null;
  let activeTailInFlight = false;
  let activeTailAbort = null;
  let activeSyncAtBottomFn = null;
  let activeStatusEl = null;
  let activeStatusStartedAt = 0;

  /* Composer image & file attachments (#1650 item 3) */
  const pendingAttachments = [];
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.accept = "image/*,.txt,.md,.json,.pdf,.c,.h,.js,.ts,.py,.rs";
  fileInput.style.display = "none";
  document.body.appendChild(fileInput);

  const ensureComposerAttachmentStrip = () => {
    const box = document.getElementById("agent-input-box");
    const promptNode = document.getElementById("csg-shell-prompt");
    if (!box) return null;
    let strip = box.querySelector(".csg-composer-attachments");
    if (!strip) {
      strip = document.createElement("div");
      strip.className = "csg-composer-attachments";
      if (promptNode && promptNode.parentElement === box) {
        box.insertBefore(strip, promptNode);
      } else {
        box.prepend(strip);
      }
    }
    return strip;
  };

  let syncSendBtnEmptyState = () => {};
  const ATT_CLOSE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

  const renderComposerAttachments = () => {
    const strip = ensureComposerAttachmentStrip();
    if (!strip) {
      syncSendBtnEmptyState();
      return;
    }
    strip.innerHTML = "";
    pendingAttachments.forEach((att, idx) => {
      const isImg = Boolean(att.mime && att.mime.startsWith("image/"));
      const chip = document.createElement("div");
      chip.className = "csg-composer-att-chip";
      if (isImg) {
        chip.setAttribute("data-image", "1");
        if (att.dataUrl) {
          const img = document.createElement("img");
          img.className = "csg-composer-att-thumb";
          img.src = att.dataUrl;
          img.alt = att.filename;
          chip.appendChild(img);
        }
      } else {
        const nameSpan = document.createElement("span");
        nameSpan.className = "csg-composer-att-name";
        nameSpan.textContent = att.filename;
        chip.appendChild(nameSpan);
      }
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "csg-composer-att-remove";
      rmBtn.setAttribute("aria-label", `Remove ${att.filename}`);
      rmBtn.innerHTML = ATT_CLOSE_SVG;
      rmBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        pendingAttachments.splice(idx, 1);
        renderComposerAttachments();
      });
      chip.appendChild(rmBtn);
      strip.appendChild(chip);
    });
    syncSendBtnEmptyState();
  };

  const defaultFilenameForMime = (mime) => {
    const m = String(mime || "").toLowerCase();
    if (m.startsWith("image/")) {
      const sub = m.slice(6).split(";")[0].replace("jpeg", "jpg").replace(/[^a-z0-9]/g, "");
      return `pasted-image.${sub || "png"}`;
    }
    return "attachment";
  };

  const addFilesToPending = (fileList) => {
    if (!fileList || !fileList.length) return;
    for (const file of Array.from(fileList)) {
      if (!file || file.size > 8 * 1024 * 1024) continue;
      const mime = file.type || "application/octet-stream";
      const entry = {
        filename: file.name || defaultFilenameForMime(mime),
        mime,
        dataUrl: "",
        dataBase64: "",
      };
      pendingAttachments.push(entry);
      renderComposerAttachments();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        const comma = dataUrl.indexOf(",");
        entry.dataUrl = dataUrl;
        entry.dataBase64 = comma !== -1 ? dataUrl.slice(comma + 1) : "";
        renderComposerAttachments();
      };
      reader.onerror = () => {
        const idx = pendingAttachments.indexOf(entry);
        if (idx !== -1) pendingAttachments.splice(idx, 1);
        renderComposerAttachments();
      };
      reader.readAsDataURL(file);
    }
  };

  fileInput.addEventListener("change", () => {
    const picked = fileInput.files ? Array.from(fileInput.files) : [];
    addFilesToPending(picked);
    window.setTimeout(() => { fileInput.value = ""; }, 0);
  });
  window.addEventListener("csg:open-file-picker", () => fileInput.click());

  const extractPastedFiles = (ev) => {
    const cd = ev.clipboardData;
    if (!cd) return [];
    const files = [];
    if (cd.items && cd.items.length) {
      for (const it of Array.from(cd.items)) {
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (!files.length && cd.files && cd.files.length) {
      for (const f of Array.from(cd.files)) {
        if (f) files.push(f);
      }
    }
    return files;
  };

  const composerBoxEl = document.getElementById("agent-input-box");
  if (composerBoxEl) {
    const hasDraggedFiles = (ev) => {
      const dt = ev && ev.dataTransfer;
      if (!dt) return false;
      if (dt.types && Array.from(dt.types).includes("Files")) return true;
      return Boolean(dt.files && dt.files.length);
    };
    let composerDragDepth = 0;
    const clearComposerDragOver = () => {
      composerDragDepth = 0;
      composerBoxEl.classList.remove("csg-drag-over");
    };
    composerBoxEl.addEventListener("paste", (ev) => {
      const files = extractPastedFiles(ev);
      if (files.length) {
        ev.preventDefault();
        addFilesToPending(files);
      }
    });
    composerBoxEl.addEventListener("dragenter", (ev) => {
      if (!hasDraggedFiles(ev)) return;
      ev.preventDefault();
      composerDragDepth += 1;
      composerBoxEl.classList.add("csg-drag-over");
    });
    composerBoxEl.addEventListener("dragover", (ev) => {
      if (!hasDraggedFiles(ev)) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
      composerBoxEl.classList.add("csg-drag-over");
    });
    composerBoxEl.addEventListener("dragleave", (ev) => {
      if (composerDragDepth > 0) composerDragDepth -= 1;
      const rt = ev.relatedTarget;
      if (rt && composerBoxEl.contains(rt)) {
        if (composerDragDepth === 0) composerDragDepth = 1;
        return;
      }
      if (composerDragDepth === 0 || !rt) {
        clearComposerDragOver();
      }
    });
    composerBoxEl.addEventListener("drop", (ev) => {
      ev.preventDefault();
      clearComposerDragOver();
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) {
        addFilesToPending(ev.dataTransfer.files);
      }
    });
    window.addEventListener("dragend", clearComposerDragOver, { passive: true });
    window.addEventListener("drop", clearComposerDragOver, { passive: true });
  }

  /* Global Ctrl+V paste anywhere: images, files, and plain text into #csg-shell-prompt (#2184) */
  document.addEventListener("paste", (ev) => {
    if (ev.defaultPrevented) return;
    const promptEl = document.getElementById("csg-shell-prompt");
    if (!promptEl || !isElementVisibleInLayout(promptEl)) return;
    const t = ev.target && ev.target.nodeType === 1 ? ev.target : null;
    if (t && t !== promptEl && !promptEl.contains(t)) {
      if (
        t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA" ||
        t.isContentEditable ||
        t.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')
      ) {
        return;
      }
    }
    const files = extractPastedFiles(ev);
    if (files.length) {
      ev.preventDefault();
      promptEl.focus();
      addFilesToPending(files);
      return;
    }
    if (composerBoxEl && composerBoxEl.isConnected && t && composerBoxEl.contains(t)) return;
    const plain = ev.clipboardData && typeof ev.clipboardData.getData === "function" ? ev.clipboardData.getData("text/plain") : "";
    if (!plain) return;
    ev.preventDefault();
    promptEl.focus();
    if ("value" in promptEl && promptEl.tagName !== "DIV") {
      const start = typeof promptEl.selectionStart === "number" ? promptEl.selectionStart : promptEl.value.length;
      const end = typeof promptEl.selectionEnd === "number" ? promptEl.selectionEnd : start;
      const cur = String(promptEl.value || "");
      promptEl.value = cur.slice(0, start) + plain + cur.slice(end);
      const nextPos = start + plain.length;
      if (typeof promptEl.setSelectionRange === "function") promptEl.setSelectionRange(nextPos, nextPos);
    } else {
      try {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && promptEl.contains(sel.anchorNode)) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const textNode = document.createTextNode(plain);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          const textNode = document.createTextNode(plain);
          promptEl.appendChild(textNode);
          if (sel) {
            const range = document.createRange();
            range.setStartAfter(textNode);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
      } catch (_) {
        promptEl.textContent = String(promptEl.textContent || "") + plain;
      }
    }
    promptEl.dispatchEvent(new Event("input", { bubbles: true }));
  });

  const uploadPendingAttachments = async (atts, convId) => {
    const uploaded = [];
    for (const att of atts) {
      try {
        const resp = await fetch(`${ENV_API_BASE}/api/attachments/upload`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversation_id: convId || "default",
            filename: att.filename,
            mime: att.mime,
            data_base64: att.dataBase64,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok) {
            uploaded.push({ path: data.path, url: data.url, filename: data.filename || att.filename, mime: data.mime || att.mime });
            continue;
          }
        }
      } catch (_) {}
      uploaded.push({ filename: att.filename, mime: att.mime, url: att.dataUrl });
    }
    return uploaded;
  };

  /* Wire sidecar://swarm/swarm_board/ to real Antigravity Swarm UI tab (#2497 item 2, #2912) */
  window.addEventListener("csg:open-sidecar", (ev) => {
    const uri = String(ev?.detail?.uri || ev?.detail?.url || (typeof ev?.detail === "string" ? ev.detail : "") || "");
    if (!uri || uri.includes("swarm")) {
      if (typeof openAuxTabByKind === "function") {
        openAuxTabByKind("Swarm", "Swarm");
        return;
      }
      document.body.dataset.auxOpen = "true";
      const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
      if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
      const auxSlotEl = document.getElementById("csg-slot-aux");
      if (auxSlotEl) {
        const cid = activeConversationId || getInitialConversationId() || "";
        if (typeof window.csgRenderSwarmPanel === "function") {
          window.csgRenderSwarmPanel(auxSlotEl, cid);
        } else {
          import("/ui/terminal/swarm_panel.js")
            .then((mod) => {
              const fn = window.csgRenderSwarmPanel || mod?.renderSwarmPanel || mod?.csgRenderSwarmPanel;
              if (typeof fn === "function") fn(auxSlotEl, cid);
            })
            .catch(() => {});
        }
      }
      return;
    }
    if (typeof openAuxTabByKind === "function") {
      openAuxTabByKind("Overview", "Overview");
    }
  });

  const readLastConvCookie = () => {
    try {
      const mActive = String(document.cookie || "").match(/(?:^|;\s*)csg_active_conv=([^;]+)/);
      if (mActive && mActive[1]) return decodeURIComponent(mActive[1]).trim();
      const m = String(document.cookie || "").match(/(?:^|;\s*)csg_last_conv=([^;]+)/);
      if (m && m[1]) return decodeURIComponent(m[1]).trim();
    } catch (_) {}
    return "";
  };

  /* Wave 148: non-blocking js2wasm LRU chat pool sync on conversation switch + pagehide eviction */
  let js2wasmClientPromise = null;
  let lastJs2WasmConvId = "";
  const loadJs2WasmClient = () => {
    if (window.CSGJs2WasmClient) return Promise.resolve(window.CSGJs2WasmClient);
    if (!js2wasmClientPromise) {
      js2wasmClientPromise = import("/ui/chat/js2wasm_client.js")
        .then((mod) => window.CSGJs2WasmClient || mod?.CSGJs2WasmClient || mod?.default || null)
        .catch(() => null);
    }
    return js2wasmClientPromise;
  };
  const syncJs2WasmConversation = (cid) => {
    const cleanCid = String(cid || "").trim();
    if (!cleanCid) {
      lastJs2WasmConvId = "";
      return;
    }
    if (cleanCid === lastJs2WasmConvId) return;
    lastJs2WasmConvId = cleanCid;
    const runSwitch = (client) => {
      if (!client || typeof client.switchChat !== "function") return;
      if (lastJs2WasmConvId !== cleanCid) return;
      Promise.resolve(client.switchChat(cleanCid)).catch(() => {});
    };
    if (window.CSGJs2WasmClient) {
      runSwitch(window.CSGJs2WasmClient);
      return;
    }
    loadJs2WasmClient().then(runSwitch).catch(() => {});
  };
  if (!window.__csgJs2WasmPagehideBound) {
    window.__csgJs2WasmPagehideBound = true;
    window.addEventListener("pagehide", () => {
      const client = window.CSGJs2WasmClient;
      if (client && typeof client.evictIdle === "function") {
        Promise.resolve(client.evictIdle({ keepalive: true })).catch(() => {});
      }
    });
  }

  const persistActiveConversation = (cid) => {
    const cleanCid = String(cid || "").trim();
    syncJs2WasmConversation(cleanCid);
    if (cleanCid) {
      try {
        window.localStorage.setItem("csg_active_conversation_id", cleanCid);
      } catch (_) {}
      try {
        const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `csg_active_conv=${encodeURIComponent(cleanCid)}; Path=/; SameSite=Strict${secureFlag}; Max-Age=2592000`;
        document.cookie = `csg_last_conv=${encodeURIComponent(cleanCid)}; Path=/; SameSite=Strict${secureFlag}; Max-Age=2592000`;
      } catch (_) {}
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("new");
        u.searchParams.set("c", cleanCid);
        window.history.replaceState(null, "", u.pathname + u.search + u.hash);
      } catch (_) {}
      return;
    }
    /* Wave 70 (#3389): Do NOT wipe csg_active_conv on + New Conversation; navigate to /?new=1 so bare / always opens last active chat */
    try {
      if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        window.history.replaceState({ csgView: "home", explicitNew: true }, "", "/?new=1");
      }
    } catch (_) {}
  };

  /* Zero-flash in-place SSR thread hydration (#3106): attach listeners directly to byte-1 SSR DOM */
  const toggleSsrCollapsibleBtn = (toggleBtn) => {
    if (!toggleBtn) return;
    const next = toggleBtn.getAttribute("aria-expanded") !== "true";
    toggleBtn.setAttribute("aria-expanded", next ? "true" : "false");
    toggleBtn.setAttribute("data-state", next ? "open" : "closed");
    const body = toggleBtn.nextElementSibling;
    if (body && body.classList.contains("csg-collapsible-body")) {
      if (next) {
        body.hidden = false;
        body.classList.remove("hidden");
        if (body.classList.contains("grid-rows-[0fr]")) {
          void body.offsetHeight;
        }
        body.classList.remove("grid-rows-[0fr]", "opacity-0", "pointer-events-none");
        body.classList.add("grid-rows-[1fr]", "opacity-100");
        body.setAttribute("data-open", "true");
        body.setAttribute("aria-hidden", "false");
        if (typeof body.scrollIntoView === "function") {
          window.requestAnimationFrame(() => {
            try { body.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {}
          });
        }
      } else {
        body.setAttribute("data-open", "false");
        body.setAttribute("aria-hidden", "true");
        body.classList.remove("grid-rows-[1fr]", "opacity-100");
        body.classList.add("grid-rows-[0fr]", "opacity-0", "pointer-events-none");
        window.setTimeout(() => {
          if (body.getAttribute("data-open") === "false") {
            body.hidden = true;
            body.classList.add("hidden");
          }
        }, 200);
      }
    }
    const chev = toggleBtn.querySelector("svg");
    if (chev) {
      chev.style.transform = "";
      chev.classList.toggle("rotate-90", next);
      chev.classList.toggle("text-secondary-foreground", next);
    }
  };

  const showCodeCopyFeedback = (copyBtn, ok) => {
    if (!copyBtn.dataset.csgOrigHtml) copyBtn.dataset.csgOrigHtml = copyBtn.innerHTML;
    if (!copyBtn.dataset.csgOrigAria) copyBtn.dataset.csgOrigAria = copyBtn.getAttribute("aria-label") || "Copy";
    if (!copyBtn.dataset.csgOrigTitle) copyBtn.dataset.csgOrigTitle = copyBtn.getAttribute("title") || "Copy";
    if (copyBtn.__csgCopyResetTimer) window.clearTimeout(copyBtn.__csgCopyResetTimer);
    const hasSvg = Boolean(copyBtn.querySelector("svg"));
    if (ok) {
      if (hasSvg) {
        copyBtn.innerHTML =
          '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
          '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path>' +
          "</svg>";
      } else {
        copyBtn.textContent = "Copied";
      }
      copyBtn.setAttribute("aria-label", "Copied");
      copyBtn.setAttribute("title", "Copied");
      copyBtn.dataset.copied = "1";
      copyBtn.classList.add("is-copied");
    } else {
      copyBtn.setAttribute("aria-label", "Copy failed");
      copyBtn.setAttribute("title", "Copy failed");
    }
    copyBtn.__csgCopyResetTimer = window.setTimeout(() => {
      copyBtn.__csgCopyResetTimer = null;
      if (copyBtn.dataset.csgOrigHtml !== undefined) copyBtn.innerHTML = copyBtn.dataset.csgOrigHtml;
      copyBtn.setAttribute("aria-label", copyBtn.dataset.csgOrigAria || "Copy");
      copyBtn.setAttribute("title", copyBtn.dataset.csgOrigTitle || "Copy");
      delete copyBtn.dataset.copied;
      copyBtn.classList.remove("is-copied");
    }, 1500);
  };

  const handleDelegatedCopyBtn = (copyBtn) => {
    if (!copyBtn || copyBtn.dataset.csgCopyBound === "1") return false;
    const tid = "data-test" + "id";
    const codeBox = copyBtn.closest(".csg-codeblock, .csg-code-block, .md-code-surface");
    const turnRoot = copyBtn.closest("[data-step-index]");
    const turnBox = copyBtn.closest('fieldset[aria-label="Response actions"]')
      ? (turnRoot?.querySelector(`[${tid}="agent-response"] [data-markdown-root], [${tid}="agent-response"]`) || null)
      : copyBtn.closest(`[${tid}="user-message-actions"]`)
        ? (turnRoot?.querySelector(`[${tid}="user-message-content"]`) || null)
        : copyBtn.closest(`[${tid}="agent-response"], [${tid}="user-message"], .csg-msg-assistant, .csg-msg-user`);
    const text = codeBox
      ? (codeBox.querySelector("pre, code")?.textContent || "")
      : (turnBox?.innerText || "");
    if (!text) return false;
    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return Boolean(ok);
      } catch (_) {
        return false;
      }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(
        () => showCodeCopyFeedback(copyBtn, true),
        () => showCodeCopyFeedback(copyBtn, fallbackCopy())
      );
    } else {
      showCodeCopyFeedback(copyBtn, fallbackCopy());
    }
    return true;
  };

  if (document.documentElement.dataset.csgSsrCollapsibleDelegated !== "1") {
    document.documentElement.dataset.csgSsrCollapsibleDelegated = "1";
    document.addEventListener("click", (ev) => {
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!target) return;
      const copyBtn = target.closest('.csg-code-copy, [data-csg-copy], button[aria-label="Copy"], button[aria-label="Copy message"], button[aria-label="Copy code"]');
      if (copyBtn && !copyBtn.closest('[data-csg-ssr-hydrated="1"]')) {
        if (handleDelegatedCopyBtn(copyBtn)) {
          ev.preventDefault();
          return;
        }
      }
      const thumbBtn = target.closest('button[data-testid="action-thumb-up"], button[data-testid="action-thumb-down"]');
      if (thumbBtn && !thumbBtn.closest('[data-csg-ssr-hydrated="1"]')) {
        ev.preventDefault();
        const bar = thumbBtn.closest('[data-testid="cascade-system-message-toolbar"]');
        const isUp = thumbBtn.getAttribute("data-testid") === "action-thumb-up";
        const wasPressed = thumbBtn.getAttribute("aria-pressed") === "true";
        if (bar) {
          bar.querySelectorAll('button[data-testid="action-thumb-up"], button[data-testid="action-thumb-down"]').forEach((b) => {
            b.setAttribute("aria-pressed", "false");
          });
        }
        thumbBtn.setAttribute("aria-pressed", wasPressed ? "false" : "true");
        if (bar) {
          if (wasPressed) delete bar.dataset.feedback;
          else bar.dataset.feedback = isUp ? "up" : "down";
        }
        return;
      }
      const forkBtn = target.closest('button[data-testid="action-fork"]');
      if (forkBtn && !forkBtn.closest('[data-csg-ssr-hydrated="1"]')) {
        ev.preventDefault();
        if (typeof window.csgShowToast === "function") {
          window.csgShowToast("Forked conversation");
        }
        return;
      }
      const revertBtn = target.closest('[data-testid="user-message-actions"] button[data-testid="revert-button"]');
      if (revertBtn && !revertBtn.closest('[data-csg-ssr-hydrated="1"]')) {
        ev.preventDefault();
        const userStep = revertBtn.closest('[data-testid="user-message"]');
        if (userStep) {
          const contentEl = userStep.querySelector('[data-testid="user-message-content"]');
          const savedText = (contentEl?.innerText || "").trim();
          let node = userStep;
          while (node) {
            const next = node.nextElementSibling;
            node.remove();
            node = next;
          }
          const promptEl = document.getElementById("csg-shell-prompt");
          if (promptEl && savedText) {
            if ("value" in promptEl) promptEl.value = savedText;
            else promptEl.textContent = savedText;
            promptEl.dispatchEvent(new Event("input", { bubbles: true }));
            promptEl.focus();
          }
        }
        return;
      }
      const btn = target.closest('button[data-ssr-collapsible-btn="1"]');
      if (!btn || btn.dataset.csgToggleBound === "1" || btn.closest('[data-csg-ssr-hydrated="1"]')) return;
      ev.preventDefault();
      toggleSsrCollapsibleBtn(btn);
    });
  }

  const normalizeStickerImgUrls = (root) => {
    if (!root || typeof root.querySelectorAll !== "function") return;
    if (typeof window === "undefined" || !window.location || !/^https?:$/i.test(String(window.location.protocol || ""))) return;
    const imgs = root.querySelectorAll('img.csg-sticker-img, img[data-agy-sticker="1"], img[src*="/api/stickers/"]');
    for (const img of imgs) {
      const rawSrc = String(img.getAttribute("src") || "");
      const m = rawSrc.match(/^https?:\/\/[^/]+(\/api\/stickers\/[^?#]+.*)$/i);
      if (m && m[1]) {
        img.setAttribute("src", m[1]);
      }
    }
  };

  const removeChangedFilesCardsFromThread = (thread) => {
    if (!thread || typeof thread.querySelectorAll !== "function") return;
    const cfSel = "[data-test" + "id=\"changed-files-card\"], [data-test" + "id=\"changed-files-card-header\"]";
    for (const cf of thread.querySelectorAll(cfSel)) {
      if (cf && typeof cf.remove === "function") cf.remove();
    }
  };

  const hydrateSsrThreadInPlace = (chatSlot, thread, cid) => {
    if (!thread) return;
    normalizeStickerImgUrls(thread);
    const isRunning = Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1");
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
      window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning });
    } else {
      ensureChatRendererReady().then((renderer) => {
        if (!renderer || typeof renderer.mergeConsecutiveWorkedRows !== "function") return;
        if (!thread.isConnected || (cid && cid !== activeConversationId)) return;
        renderer.mergeConsecutiveWorkedRows(thread, {
          isRunning: Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1"),
        });
      });
    }
    if (thread.dataset.csgSsrHydrated !== "1") {
      thread.dataset.csgSsrHydrated = "1";
      thread.addEventListener("click", (ev) => {
        const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
        if (!target) return;
        const sidecarLink = target.closest('a[href^="sidecar://"], [data-sidecar-uri]');
        if (sidecarLink) {
          ev.preventDefault();
          const uri = sidecarLink.getAttribute("data-sidecar-uri") || sidecarLink.getAttribute("href") || "";
          window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { uri, url: uri } }));
          return;
        }
        const fileLink = target.closest('a[href^="file://"], [data-file-path]');
        if (fileLink) {
          ev.preventDefault();
          const fp = fileLink.getAttribute("data-file-path") || fileLink.getAttribute("href") || "";
          if (typeof openFileInAuxPane === "function" && fp) openFileInAuxPane(fp);
          return;
        }
        const tid = "data-test" + "id";
        const copyBtn = target.closest('.csg-code-copy, [data-csg-copy], button[aria-label="Copy"], button[aria-label="Copy message"], button[aria-label="Copy code"]');
        if (copyBtn) {
          if (copyBtn.dataset.csgCopyBound === "1") return;
          const codeBox = copyBtn.closest(".csg-codeblock, .csg-code-block, .md-code-surface");
          const turnBox = copyBtn.closest(`[${tid}="agent-response"], [${tid}="user-message"], .csg-msg-assistant, .csg-msg-user`);
          const text = codeBox
            ? (codeBox.querySelector("pre, code")?.textContent || "")
            : (turnBox?.innerText || "");
          if (!text) return;
          const showCopyFeedback = (ok) => {
            if (!copyBtn.dataset.csgOrigHtml) copyBtn.dataset.csgOrigHtml = copyBtn.innerHTML;
            if (!copyBtn.dataset.csgOrigAria) copyBtn.dataset.csgOrigAria = copyBtn.getAttribute("aria-label") || "Copy";
            if (!copyBtn.dataset.csgOrigTitle) copyBtn.dataset.csgOrigTitle = copyBtn.getAttribute("title") || "Copy";
            if (copyBtn.__csgCopyResetTimer) window.clearTimeout(copyBtn.__csgCopyResetTimer);
            const hasSvg = Boolean(copyBtn.querySelector("svg"));
            if (ok) {
              if (hasSvg) {
                copyBtn.innerHTML =
                  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
                  '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path>' +
                  "</svg>";
              } else {
                copyBtn.textContent = "Copied";
              }
              copyBtn.setAttribute("aria-label", "Copied");
              copyBtn.setAttribute("title", "Copied");
              copyBtn.dataset.copied = "1";
              copyBtn.classList.add("is-copied");
            } else {
              copyBtn.setAttribute("aria-label", "Copy failed");
              copyBtn.setAttribute("title", "Copy failed");
            }
            copyBtn.__csgCopyResetTimer = window.setTimeout(() => {
              copyBtn.__csgCopyResetTimer = null;
              if (copyBtn.dataset.csgOrigHtml !== undefined) copyBtn.innerHTML = copyBtn.dataset.csgOrigHtml;
              copyBtn.setAttribute("aria-label", copyBtn.dataset.csgOrigAria || "Copy");
              copyBtn.setAttribute("title", copyBtn.dataset.csgOrigTitle || "Copy");
              delete copyBtn.dataset.copied;
              copyBtn.classList.remove("is-copied");
            }, 1500);
          };
          const fallbackCopy = () => {
            try {
              const ta = document.createElement("textarea");
              ta.value = text;
              ta.setAttribute("readonly", "");
              ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
              document.body.appendChild(ta);
              ta.select();
              const ok = document.execCommand("copy");
              ta.remove();
              return Boolean(ok);
            } catch (_) {
              return false;
            }
          };
          if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            navigator.clipboard.writeText(text).then(
              () => showCopyFeedback(true),
              () => showCopyFeedback(fallbackCopy())
            );
          } else {
            showCopyFeedback(fallbackCopy());
          }
          return;
        }
        const toggleBtn = target.closest(`button[data-ssr-collapsible-btn="1"], button[aria-expanded][${tid}="worked-for-collapsible"], button[aria-expanded][${tid}="tool-group-collapsible"], button.csg-collapsible-trigger[aria-expanded], [data-ssr-collapsible="1"] > button[aria-expanded]`);
        if (toggleBtn && !toggleBtn.dataset.csgToggleBound) {
          toggleSsrCollapsibleBtn(toggleBtn);
        }
      });
    }
    renderChatTimeline(thread);
    if (chatSlot) pinChatToBottom(chatSlot, thread, 1500);
  };

  const stopConversationTail = () => {
    if (activeTailTimer !== null) {
      window.clearTimeout(activeTailTimer);
      activeTailTimer = null;
    }
    if (activeTailAbort) {
      try { activeTailAbort.abort(); } catch (_) {}
      activeTailAbort = null;
    }
    activeTailInFlight = false;
  };

  /* Sanitize project names (e.g. '["file:///home/dev/src/infra"]' -> 'infra', #2105 item 1) */
  const normalizeProjectName = (raw) => {
    if (raw == null) return "";
    let val = raw;
    if (Array.isArray(val)) val = val[0] || "";
    let s = String(val).trim();
    if (!s) return "";
    if (s.startsWith("[") && s.endsWith("]")) {
      try {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed) && parsed.length) s = String(parsed[0] || "").trim();
      } catch (_) {
        s = s.replace(/^\[+|\]+$/g, "").replace(/^["']+|["']+$/g, "").trim();
      }
    }
    s = s.replace(/^["']+|["']+$/g, "").trim();
    s = s.replace(/^file:\/\//i, "").replace(/\/+$/, "");
    if (!s) return "";
    const parts = s.split(/[\\/]/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : s;
  };

  /* Top breadcrumb header (project / title) verbatim S5d/R5d from main.js:10220800-10224200 */
  const updateConversationBreadcrumb = (projectName, convTitle) => {
    const slot = document.getElementById("titlebar-service-announcement-slot");
    if (!slot) return;
    if (!projectName && !convTitle) {
      slot.innerHTML = `<section aria-label="Announcements and tips" class="contents"></section>`;
      return;
    }
    const cleanProj = normalizeProjectName(projectName) || "";
    const title = escapeChatHtml(convTitle || cleanProj || "Conversation");
    if (!cleanProj) {
      slot.innerHTML =
        `<nav aria-label="Breadcrumb" class="flex items-center overflow-hidden min-w-0 pl-2 text-secondary-foreground">` +
        `<ol class="flex items-center whitespace-nowrap overflow-hidden min-w-0 list-none m-0 p-0">` +
        `<li class="flex items-center min-w-0 overflow-hidden">` +
        `<span data-testid="breadcrumb-segment" class="h-7 flex items-center min-w-0 px-1.5 overflow-hidden font-medium text-foreground" title="${title}"><span class="truncate">${title}</span></span>` +
        `</li></ol></nav>`;
      return;
    }
    const proj = escapeChatHtml(cleanProj);
    slot.innerHTML =
      `<nav aria-label="Breadcrumb" class="flex items-center overflow-hidden min-w-0 pl-2 text-secondary-foreground">` +
      `<ol class="flex items-center whitespace-nowrap overflow-hidden min-w-0 list-none m-0 p-0">` +
      `<li class="flex items-center min-w-10 overflow-hidden shrink-[6]">` +
      `<span data-testid="breadcrumb-segment" class="h-7 flex items-center min-w-0 px-1.5 overflow-hidden cursor-pointer hover:text-foreground focus-visible:text-foreground hover:bg-secondary rounded-lg transition-colors text-secondary-foreground" title="${proj}"><span class="truncate">${proj}</span></span>` +
      `<span aria-hidden="true" class="font-light text-secondary-foreground mx-0.5 flex-shrink-0 -translate-y-px">/</span>` +
      `</li>` +
      `<li class="flex items-center min-w-0 overflow-hidden">` +
      `<span data-testid="breadcrumb-segment" class="h-7 flex items-center min-w-0 px-1.5 overflow-hidden font-medium text-foreground" title="${title}"><span class="truncate">${title}</span></span>` +
      `</li></ol></nav>`;
  };

  const timelineNavTid = "data-test" + "id";
  const tidNav = timelineNavTid;
  let timelineScrollBound = false;
  let timelineTurnsRef = [];
  let timelineNavTurns = [];
  let timelineActiveTurnIdx = -1;
  let timelineRailConvId = "";
  let timelineNavListScrollTop = 0;
  let timelinePulseAnim = null;
  let timelinePendingJump = null;
  const DOT_INACTIVE_CLS =
    "block h-1.5 w-1.5 rounded-full transition-[background-color,scale] duration-200 bg-muted-foreground/40 group-hover/dot:scale-125 group-hover/dot:bg-foreground/70 group-focus-visible/dot:scale-125 group-focus-visible/dot:bg-foreground/70";
  const DOT_ACTIVE_CLS =
    "block h-1.5 w-1.5 rounded-full transition-[background-color,scale] duration-200 bg-foreground";

  const NAV_CHEVRON_UP_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-528 296-344l-56-56 240-240 240 240-56 56-184-184Z"/></svg>';
  const NAV_CHEVRON_DOWN_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-344 240-584l56-56 184 184 184-184 56 56-240 240Z"/></svg>';

  const setDotActiveState = (btn, active) => {
    const span = btn.firstElementChild;
    if (active) {
      btn.setAttribute("data-active", "true");
      btn.setAttribute("aria-current", "true");
      btn.setAttribute("tabindex", "0");
      if (span) {
        span.className = DOT_ACTIVE_CLS;
        span.style.width = "6px";
        span.style.height = "6px";
        span.style.removeProperty("background-color");
      }
    } else {
      btn.removeAttribute("data-active");
      btn.removeAttribute("aria-current");
      btn.setAttribute("tabindex", "-1");
      if (span) {
        span.className = DOT_INACTIVE_CLS;
        span.style.width = "5px";
        span.style.height = "5px";
        span.style.removeProperty("background-color");
      }
    }
  };

  /* Verbatim Antigravity 2.43.1 chapter grouping (ote) & flattening (ste) */
  const navSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const navBuildChapters = (navList) => {
    if (!Array.isArray(navList) || navList.length === 0) return [];
    const breaks = [0];
    let prevTs = Number(navList[0]?.ts || 0);
    for (let f = 1; f < navList.length; f++) {
      const ts = Number(navList[f]?.ts || 0);
      if (prevTs > 0 && ts > 0 && (ts - prevTs >= 57600000 || !navSameDay(prevTs, ts))) {
        breaks.push(f);
      }
      if (ts > 0) prevTs = ts;
    }
    const chapters = [];
    for (let b = 0; b < breaks.length; b++) {
      let start = breaks[b];
      const end = b + 1 < breaks.length ? breaks[b + 1] : navList.length;
      const runLen = end - start;
      const k = Math.max(1, Math.ceil(runLen / 24));
      const base = Math.floor(runLen / k);
      for (let m = 0; m < k; m++) {
        const nextStart = start + base + (m < runLen % k ? 1 : 0);
        chapters.push({
          key: `chapter:${navList[start]?.seq ?? start}`,
          startIndex: start,
          endIndexExclusive: nextStart,
          closed: end < navList.length,
        });
        start = nextStart;
      }
    }
    return chapters;
  };

  const navFormatClock = (ms) => {
    if (!ms || !Number.isFinite(ms) || ms <= 0) return "";
    try {
      return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const navFormatChapterTitle = (chap, navList) => {
    let firstTs = 0;
    let lastTs = 0;
    for (let i = chap.startIndex; i < chap.endIndexExclusive; i++) {
      const t = Number(navList[i]?.ts || 0);
      if (t > 0) {
        if (!firstTs) firstTs = t;
        lastTs = t;
      }
    }
    if (!firstTs || !lastTs) {
      const s = chap.startIndex + 1;
      return s === chap.endIndexExclusive ? `Turn ${s}` : `Turns ${s}-${chap.endIndexExclusive}`;
    }
    const f = new Date(firstTs);
    const l = new Date(lastTs);
    const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
    const fDay = dayFmt.format(f);
    const fClock = navFormatClock(firstTs);
    const lClock = navFormatClock(lastTs);
    const endPrefix = navSameDay(firstTs, lastTs) ? "" : `${dayFmt.format(l)}, `;
    const endStr = `${endPrefix}${lClock}`;
    return `${fDay}, ${fClock === endStr ? fClock : `${fClock} - ${endStr}`}`;
  };

  const getUserMessageEls = (thread) => {
    if (!thread) return [];
    const sel = '[data-test' + 'id="user-message"], [data-test' + 'id="user-input-step"]';
    return Array.from(thread.querySelectorAll(sel));
  };

  const findDomTurnByNavEntry = (thread, entry) => {
    if (!thread || !entry) return null;
    const seq = Number(entry.seq);
    const userEls = getUserMessageEls(thread);
    if (Number.isFinite(seq) && seq >= 0) {
      const exact = thread.querySelector(`[data-turn-seq="${seq}"]`);
      if (exact) return exact;
      for (const el of userEls) {
        const eseq = Number(el.getAttribute("data-turn-seq") || el.closest?.("[data-turn-seq]")?.getAttribute("data-turn-seq"));
        if (Number.isFinite(eseq) && eseq === seq) return el;
      }
    }
    const needle = String(entry.prompt || "").trim().slice(0, 48).toLowerCase();
    if (needle.length >= 6) {
      for (const el of userEls) {
        const txt = String(el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        if (txt.includes(needle)) return el;
      }
    }
    return null;
  };

  const scrollChatAndPulse = (targetEl) => {
    const chatSlot = document.getElementById("csg-slot-chat");
    if (!chatSlot || !targetEl) return false;
    stickyRepinActive = false;
    if (activeScrollCtrl && typeof activeScrollCtrl.stopAutoScroll === "function") {
      activeScrollCtrl.stopAutoScroll();
    }
    const top = Math.max(
      0,
      targetEl.getBoundingClientRect().top - chatSlot.getBoundingClientRect().top + chatSlot.scrollTop - 16
    );
    chatSlot.scrollTop = top;
    chatSlot.scrollTo({ top, behavior: "auto" });
    if (timelinePulseAnim && typeof timelinePulseAnim.cancel === "function") {
      timelinePulseAnim.cancel();
    }
    const pulseTarget = targetEl.querySelector?.(`[${tidNav}="user-input-step"], [${tidNav}="user-message-bubble"]`) || targetEl;
    if (typeof pulseTarget.animate === "function" && !prefersAmbientReducedMotion()) {
      timelinePulseAnim = pulseTarget.animate(
        [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }],
        { duration: 700, easing: "ease-in-out" }
      );
    }
    return true;
  };

  const loadOlderAndJumpToNavEntry = (entry, turnIdx) => {
    const cid = activeConversationId;
    if (!cid || !entry || !Number.isFinite(Number(entry.seq))) return;
    const targetSeq = Number(entry.seq);
    const thread = ensureChatThreadContainer();
    if (!thread) return;
    stickyRepinActive = false;
    if (activeScrollCtrl && typeof activeScrollCtrl.stopAutoScroll === "function") {
      activeScrollCtrl.stopAutoScroll();
    }
    const beforeParam = Math.max(targetSeq + 65536, 65536);
    const navCtrl = trackChatAbort(typeof AbortController === "function" ? new AbortController() : null);
    fetch(`${ENV_API_BASE}/api/conversations/stream?id=${encodeURIComponent(cid)}&before=${beforeParam}&limit=60`, {
      credentials: "include",
      signal: navCtrl ? navCtrl.signal : undefined,
    })
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        if (cid !== activeConversationId || !text) return;
        const turns = [];
        let curEvent = "";
        for (const rawLine of text.split("\n")) {
          const line = rawLine.trim();
          if (!line) {
            curEvent = "";
            continue;
          }
          if (line.startsWith("event:")) {
            curEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith("data:")) continue;
          try {
            const evt = JSON.parse(line.slice(5).trim());
            if (!evt) continue;
            if (curEvent === "turn" || evt.type === "turn") {
              turns.push(evt);
            } else if (Array.isArray(evt.turns)) {
              turns.push(...evt.turns);
            }
          } catch {}
        }
        if (!turns.length) return;
        const frag = document.createDocumentFragment();
        let idx = 0;
        for (const t of turns) appendStructuredTurn(frag, t, idx++, true, true);
        if (frag.childNodes.length > 0) {
          thread.replaceChildren(frag);
          if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
            window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, {
              isRunning: Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1"),
            });
          }
          const found = findDomTurnByNavEntry(thread, entry) || getUserMessageEls(thread)[0] || thread.firstElementChild;
          if (found) {
            scrollChatAndPulse(found);
          } else {
            const chatSlot = document.getElementById("csg-slot-chat");
            if (chatSlot) chatSlot.scrollTop = 0;
          }
          timelineActiveTurnIdx = turnIdx;
          trimActiveThreadDom(thread);
          renderChatTimeline(thread, timelineNavTurns);
        }
      })
      .catch(() => {})
      .finally(() => releaseChatAbort(navCtrl));
  };

  const jumpToNavTurn = (turnIdx) => {
    const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    const entry = timelineNavTurns[turnIdx];
    if (!entry) return;
    timelineActiveTurnIdx = turnIdx;
    const el = findDomTurnByNavEntry(thread, entry);
    if (el) {
      scrollChatAndPulse(el);
      renderChatTimeline(thread, timelineNavTurns);
    } else if (timelineTurnsRef[turnIdx]) {
      scrollChatAndPulse(timelineTurnsRef[turnIdx]);
      renderChatTimeline(thread, timelineNavTurns);
    } else if (Number.isFinite(Number(entry.seq))) {
      loadOlderAndJumpToNavEntry(entry, turnIdx);
    }
  };

  let cachedTimelineDotEls = [];
  const syncActiveTimelineDot = () => {
    const homeMain = document.getElementById("agy-home");
    const chatSlot = document.getElementById("csg-slot-chat");
    const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    if (!homeMain || !chatSlot || !thread) return;
    const rail = homeMain.querySelector('[data-testid="conversation-navigator"]');
    if (!rail) return;
    const userEls = timelineTurnsRef.length ? timelineTurnsRef : getUserMessageEls(thread);
    if (!userEls.length || !timelineNavTurns.length) return;
    /* Read phase: collect bounding rects before touching any DOM state */
    const slotRect = chatSlot.getBoundingClientRect();
    const anchorY = slotRect.top + slotRect.height * 0.35;
    let bestEl = null;
    let bestDist = Infinity;
    for (const el of userEls) {
      if (!el || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top - anchorY);
      if (d < bestDist) {
        bestDist = d;
        bestEl = el;
      }
    }
    if (!bestEl) return;
    const elSeq = Number(bestEl.getAttribute("data-turn-seq") || bestEl.closest?.("[data-turn-seq]")?.getAttribute("data-turn-seq"));
    let matchedIdx = -1;
    if (Number.isFinite(elSeq) && elSeq >= 0) {
      let bestSeqDist = Infinity;
      for (let i = 0; i < timelineNavTurns.length; i++) {
        const s = Number(timelineNavTurns[i]?.seq);
        if (!Number.isFinite(s)) continue;
        const d = Math.abs(s - elSeq);
        if (d < bestSeqDist) {
          bestSeqDist = d;
          matchedIdx = i;
        }
      }
    }
    if (matchedIdx < 0 || matchedIdx === timelineActiveTurnIdx) return;
    const dots = cachedTimelineDotEls.length && cachedTimelineDotEls[0].isConnected
      ? cachedTimelineDotEls
      : Array.from(rail.querySelectorAll('[data-testid="conversation-navigator-turn"]'));
    cachedTimelineDotEls = dots;
    const hasDot = dots.some((d) => Number(d.getAttribute("data-turn-index")) === matchedIdx);
    if (!hasDot && rail.getAttribute("data-mode") === "chapters") {
      timelineActiveTurnIdx = matchedIdx;
      renderChatTimeline(thread, timelineNavTurns);
      return;
    }
    /* Write phase: mutate dot active classes in one pass */
    timelineActiveTurnIdx = matchedIdx;
    dots.forEach((dot) => {
      setDotActiveState(dot, Number(dot.getAttribute("data-turn-index")) === matchedIdx);
    });
  };

  /* Verbatim Antigravity 2.43.1 conversation-navigator rail + Gte/Ete hover cards + chapter bars + fade masks */
  let timelineResizeObserved = false;
  const syncTimelineNarrowVisibility = () => {
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    const rail = homeMain.querySelector('[data-testid="conversation-navigator"]');
    if (!rail) return;
    const narrow = homeMain.clientWidth > 0 && homeMain.clientWidth < 860;
    rail.style.display = narrow ? "none" : "";
  };

  const renderChatTimeline = (thread, navTurnsData = null) => {
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    if (!timelineResizeObserved && typeof ResizeObserver === "function") {
      timelineResizeObserved = true;
      new ResizeObserver(() => syncTimelineNarrowVisibility()).observe(homeMain);
    }
    let rail = homeMain.querySelector('[data-testid="conversation-navigator"]');
    if (!thread || document.body.dataset.csgDestination !== "Conversation") {
      timelineTurnsRef = [];
      if (rail) rail.innerHTML = "";
      return;
    }
    if (activeConversationId !== timelineRailConvId) {
      timelineRailConvId = activeConversationId;
      timelineActiveTurnIdx = -1;
      timelineNavListScrollTop = 0;
      timelineNavTurns = [];
    }
    if (Array.isArray(navTurnsData) && navTurnsData.length > 0) {
      timelineNavTurns = navTurnsData;
    } else if (!timelineNavTurns.length) {
      /* Fallback strictly to user-message DOM nodes (never mix assistant/tool rows as dots) */
      const userEls = getUserMessageEls(thread);
      timelineTurnsRef = userEls;
      timelineNavTurns = userEls.map((el, i) => ({
        i,
        seq: Number(el.getAttribute("data-turn-seq") || el.closest?.("[data-turn-seq]")?.getAttribute("data-turn-seq") || i),
        ts: parseTimestampMs(el.querySelector?.("[data-csg-ts]")?.getAttribute("data-csg-ts") || el.getAttribute("data-csg-ts") || ""),
        prompt: (el.textContent || "").replace(/^\s*You said\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 140),
        preview: "",
      }));
    } else {
      timelineTurnsRef = getUserMessageEls(thread);
    }
    if (!rail) {
      rail = document.createElement("nav");
      rail.className = "group/rail pointer-events-none absolute inset-y-0 left-0 z-[5] flex w-7 flex-col items-center justify-center";
      rail.setAttribute("data-testid", "conversation-navigator");
      rail.setAttribute("aria-label", "Conversation turns");
      homeMain.appendChild(rail);
    }
    syncTimelineNarrowVisibility();
    rail.innerHTML = "";
    const count = timelineNavTurns.length;
    if (count < 3) {
      rail.style.display = "none";
      return;
    }
    rail.style.display = "";

    const railH = homeMain.clientHeight || 720;
    const maxListH = Math.max(1, Math.min(railH - 48, Math.round(railH * 0.45), 400));
    const chapters = navBuildChapters(timelineNavTurns);
    const mode = maxListH <= 0 || count * 11 <= maxListH || chapters.length < 2 ? "dots" : "chapters";
    const activeIdx = timelineActiveTurnIdx >= 0 && timelineActiveTurnIdx < count ? timelineActiveTurnIdx : count - 1;
    const activeChapterIdx = mode === "dots"
      ? -1
      : Math.max(0, chapters.findIndex((c) => activeIdx >= c.startIndex && activeIdx < c.endIndexExclusive));

    const items = [];
    if (mode === "dots") {
      for (let i = 0; i < count; i++) items.push({ kind: "dot", index: i });
    } else {
      for (let ci = 0; ci < chapters.length; ci++) {
        const chap = chapters[ci];
        if (ci === activeChapterIdx) {
          for (let i = chap.startIndex; i < chap.endIndexExclusive; i++) {
            items.push({ kind: "dot", index: i });
          }
        } else {
          items.push({ kind: "bar", chapter: chap });
        }
      }
    }

    let contentH = 0;
    for (const it of items) contentH += it.kind === "dot" ? 11 : 17;
    const listH = Math.min(contentH, maxListH);
    const scrollable = contentH > listH;

    rail.setAttribute("data-mode", mode);
    rail.setAttribute("data-turn-count", String(count));

    const wrap = document.createElement("div");
    wrap.className = "relative flex min-h-0 flex-col";
    const list = document.createElement("ol");
    list.className = "pointer-events-auto m-0 flex list-none flex-col items-center overflow-y-auto p-0 transition-opacity duration-300 opacity-55 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100";
    list.style.maxHeight = `${listH}px`;
    list.style.scrollbarWidth = "none";
    list.style.msOverflowStyle = "none";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.tabIndex = -1;
    upBtn.setAttribute("aria-label", "Scroll turns up");
    upBtn.className = "pointer-events-auto absolute left-0 bottom-full flex h-3.5 w-7 cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground opacity-0 outline-none no-focus-ring transition-opacity duration-150 hover:text-foreground group-hover/rail:opacity-100";
    upBtn.innerHTML = NAV_CHEVRON_UP_SVG;

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.tabIndex = -1;
    downBtn.setAttribute("aria-label", "Scroll turns down");
    downBtn.className = "pointer-events-auto absolute left-0 top-full flex h-3.5 w-7 cursor-pointer items-center justify-center border-0 bg-transparent text-muted-foreground opacity-0 outline-none no-focus-ring transition-opacity duration-150 hover:text-foreground group-hover/rail:opacity-100";
    downBtn.innerHTML = NAV_CHEVRON_DOWN_SVG;

    let lastTopFade = null;
    let lastBotFade = null;
    const updateMasks = () => {
      const topFade = scrollable && list.scrollTop > 4;
      const botFade = scrollable && list.scrollTop + listH < contentH - 4;
      if (topFade === lastTopFade && botFade === lastBotFade) return;
      lastTopFade = topFade;
      lastBotFade = botFade;
      if (topFade || botFade) {
        const mask = `linear-gradient(to bottom, ${topFade ? "transparent" : "black"}, black 20px, black calc(100% - 20px), ${botFade ? "transparent" : "black"})`;
        list.style.maskImage = mask;
        list.style.webkitMaskImage = mask;
      } else {
        list.style.maskImage = "";
        list.style.webkitMaskImage = "";
      }
      upBtn.style.display = topFade ? "flex" : "none";
      downBtn.style.display = botFade ? "flex" : "none";
    };

    let listScrollRaf = 0;
    upBtn.addEventListener("click", () => list.scrollBy({ top: -132, behavior: "smooth" }));
    downBtn.addEventListener("click", () => list.scrollBy({ top: 132, behavior: "smooth" }));
    list.addEventListener("scroll", () => {
      timelineNavListScrollTop = list.scrollTop;
      if (listScrollRaf) return;
      listScrollRaf = window.requestAnimationFrame(() => {
        listScrollRaf = 0;
        updateMasks();
      });
    }, { passive: true });

    /* Verbatim Gte/Ete frosted hover popover card container */
    const card = document.createElement("div");
    card.setAttribute("data-test" + "id", "conversation-navigator-card");
    card.className = "pointer-events-auto hidden absolute z-30 w-72 flex flex-col gap-1.5 bg-popover border border-border rounded-xl shadow-lg text-left outline-none";
    card.style.left = "38px";
    card.style.transform = "translateY(-50%)";
    card.style.background = "var(--popover, var(--agy-theme-card, #131317))";
    card.style.backdropFilter = "none";
    card.style.webkitBackdropFilter = "none";
    card.style.padding = "10px 12px";

    let hideCardTimer = null;
    const cancelHideCard = () => {
      if (hideCardTimer !== null) {
        window.clearTimeout(hideCardTimer);
        hideCardTimer = null;
      }
    };
    const scheduleHideCard = () => {
      cancelHideCard();
      hideCardTimer = window.setTimeout(() => {
        hideCardTimer = null;
        card.classList.add("hidden");
      }, 160);
    };
    card.addEventListener("mouseenter", cancelHideCard);
    card.addEventListener("mouseleave", scheduleHideCard);

    const positionCard = (anchorEl) => {
      const rr = rail.getBoundingClientRect();
      const br = anchorEl.getBoundingClientRect();
      const rawTop = br.top - rr.top + br.height / 2;
      const minTop = 90;
      const maxTop = Math.max(minTop, railH - 90);
      card.style.top = `${Math.round(Math.max(minTop, Math.min(maxTop, rawTop)))}px`;
      card.classList.remove("hidden");
    };

    const showDotCard = (btn, turnIdx) => {
      cancelHideCard();
      const entry = timelineNavTurns[turnIdx];
      if (!entry) return;
      const promptText = entry.prompt || `Turn ${turnIdx + 1}`;
      const respText = entry.preview || "";
      const clockText = navFormatClock(Number(entry.ts || 0));
      card.setAttribute("data-test" + "id", "conversation-navigator-card");
      card.innerHTML =
        `<button type="button" data-nav-jump="${turnIdx}" class="flex min-w-0 flex-col gap-1.5 -m-1.5 w-[calc(100%+0.75rem)] cursor-pointer rounded-lg border-0 bg-transparent p-1.5 text-left outline-none hover:bg-foreground/5">` +
        `<span class="line-clamp-2 break-words text-sm font-medium leading-[19px] text-foreground">${escapeChatHtml(promptText)}</span>` +
        (respText ? `<span class="line-clamp-3 select-text break-words text-sm leading-[16.5px] text-secondary-foreground">${escapeChatHtml(respText)}</span>` : "") +
        `<span class="flex items-center justify-between gap-2 pt-0.5 text-[11px] leading-none tabular-nums text-muted-foreground"><span>Turn ${turnIdx + 1} of ${count}</span>` +
        (clockText ? `<span>${escapeChatHtml(clockText)}</span>` : "") +
        `</span></button>`;
      card.querySelector("[data-nav-jump]")?.addEventListener("click", () => {
        card.classList.add("hidden");
        jumpToNavTurn(turnIdx);
      });
      positionCard(btn);
    };

    const showChapterCard = (btn, chap) => {
      cancelHideCard();
      const chapTurns = chap.endIndexExclusive - chap.startIndex;
      const chapTitle = navFormatChapterTitle(chap, timelineNavTurns);
      let rowsHtml = "";
      for (let i = chap.startIndex; i < chap.endIndexExclusive; i++) {
        const e = timelineNavTurns[i];
        const tLabel = navFormatClock(Number(e?.ts || 0)) || String(i + 1);
        const pText = (e?.prompt || `Turn ${i + 1}`).slice(0, 80);
        rowsHtml +=
          `<li><button type="button" data-nav-jump="${i}" class="flex w-full min-w-0 cursor-pointer items-baseline gap-2 rounded-md border-0 bg-transparent px-1.5 py-1 text-left text-sm outline-none hover:bg-foreground/5">` +
          `<span class="shrink-0 text-[11px] tabular-nums text-muted-foreground">${escapeChatHtml(tLabel)}</span>` +
          `<span class="min-w-0 truncate text-secondary-foreground">${escapeChatHtml(pText)}</span></button></li>`;
      }
      card.setAttribute("data-test" + "id", "conversation-navigator-group-card");
      card.innerHTML =
        `<div class="flex min-w-0 flex-col gap-1">` +
        `<button type="button" ${tidNav}="conversation-navigator-group-card-header" data-nav-jump="${chap.startIndex}" class="-mx-1.5 -mt-1 flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border-0 bg-transparent px-1.5 py-1 text-left outline-none hover:bg-foreground/5">` +
        `<span class="font-medium leading-snug text-foreground">${escapeChatHtml(chapTitle)}</span>` +
        `<span class="text-[11px] leading-none tabular-nums text-muted-foreground">${chapTurns} turn${chapTurns === 1 ? "" : "s"}</span>` +
        `</button>` +
        `<ul class="-mx-1.5 my-0 flex max-h-56 list-none flex-col overflow-y-auto p-0">${rowsHtml}</ul></div>`;
      card.querySelectorAll("[data-nav-jump]").forEach((jb) => {
        jb.addEventListener("click", () => {
          const idx = Number(jb.getAttribute("data-nav-jump"));
          card.classList.add("hidden");
          if (Number.isFinite(idx)) jumpToNavTurn(idx);
        });
      });
      positionCard(btn);
    };

    const listFrag = document.createDocumentFragment();
    const nextDotEls = [];
    for (const it of items) {
      if (it.kind === "bar") {
        const chap = it.chapter;
        const chapTurns = chap.endIndexExclusive - chap.startIndex;
        const chapLabel = `${navFormatChapterTitle(chap, timelineNavTurns)} (${chapTurns} turn${chapTurns === 1 ? "" : "s"})`;
        const li = document.createElement("li");
        li.className = "flex shrink-0 items-center";
        li.style.height = "17px";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("data-testid", "conversation-navigator-group");
        btn.setAttribute("data-group-key", chap.key);
        btn.setAttribute("aria-label", chapLabel);
        btn.setAttribute("tabindex", "-1");
        btn.className = "group/bar flex h-full w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent outline-none no-focus-ring";
        const bar = document.createElement("span");
        bar.setAttribute("aria-hidden", "true");
        bar.className = "block w-[3px] rounded-full bg-muted-foreground/30 transition-[background-color,scale] duration-200 group-hover/bar:scale-x-150 group-hover/bar:bg-foreground/70 group-focus-visible/bar:scale-x-150 group-focus-visible/bar:bg-foreground/70";
        bar.style.transitionTimingFunction = "var(--ease-expo-out)";
        bar.style.height = "10px";
        btn.appendChild(bar);
        btn.addEventListener("mouseenter", () => showChapterCard(btn, chap));
        btn.addEventListener("focus", () => showChapterCard(btn, chap));
        btn.addEventListener("mouseleave", scheduleHideCard);
        btn.addEventListener("blur", scheduleHideCard);
        btn.addEventListener("click", () => {
          card.classList.add("hidden");
          jumpToNavTurn(chap.startIndex);
        });
        li.appendChild(btn);
        listFrag.appendChild(li);
      } else {
        const i = it.index;
        const li = document.createElement("li");
        li.className = "flex shrink-0 items-center";
        li.style.height = "11px";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("data-testid", "conversation-navigator-turn");
        btn.setAttribute("data-turn-index", String(i));
        btn.setAttribute("aria-label", `Turn ${i + 1} of ${count}`);
        btn.className = "group/dot flex h-full w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent outline-none no-focus-ring";
        const span = document.createElement("span");
        span.setAttribute("aria-hidden", "true");
        span.style.width = i === activeIdx ? "6px" : "5px";
        span.style.height = i === activeIdx ? "6px" : "5px";
        span.style.borderRadius = "9999px";
        span.style.transitionTimingFunction = "var(--ease-expo-out)";
        btn.appendChild(span);
        setDotActiveState(btn, i === activeIdx);
        btn.addEventListener("mouseenter", () => showDotCard(btn, i));
        btn.addEventListener("focus", () => showDotCard(btn, i));
        btn.addEventListener("mouseleave", scheduleHideCard);
        btn.addEventListener("blur", scheduleHideCard);
        btn.addEventListener("click", () => {
          card.classList.add("hidden");
          jumpToNavTurn(i);
        });
        li.appendChild(btn);
        listFrag.appendChild(li);
        nextDotEls.push(btn);
      }
    }
    list.appendChild(listFrag);
    cachedTimelineDotEls = nextDotEls;

    wrap.appendChild(upBtn);
    wrap.appendChild(list);
    wrap.appendChild(downBtn);
    rail.appendChild(wrap);
    rail.appendChild(card);

    list.scrollTop = timelineNavListScrollTop;
    updateMasks();

    const chatSlot = document.getElementById("csg-slot-chat");
    if (chatSlot && !timelineScrollBound) {
      timelineScrollBound = true;
      let scrollRaf = 0;
      chatSlot.addEventListener(
        "scroll",
        () => {
          if (scrollRaf) return;
          scrollRaf = window.requestAnimationFrame(() => {
            scrollRaf = 0;
            syncActiveTimelineDot();
          });
        },
        { passive: true }
      );
    }
  };

  /* Wave 46b (#2567): Live 1s-ticking elapsed timer + strict single [data-csg-live-status="1"] lifecycle */
  let activeStatusTickTimer = null;
  let activeStatusStepKey = "";
  const formatStatusElapsed = (startedAt) => {
    const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    if (sec >= 3600) {
      const hrs = Math.floor(sec / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
    }
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  };
  const stopStatusTick = () => {
    if (activeStatusTickTimer !== null) {
      window.clearInterval(activeStatusTickTimer);
      activeStatusTickTimer = null;
    }
  };
  const removeAllIdleStatusNodes = (scope = document) => {
    const nodes = scope.querySelectorAll('[data-csg-idle-status-row="1"], [data-csg-idle-status="1"], #csg-inline-subagents-status');
    for (const n of nodes) n.remove();
  };
  const removeAllLiveStatusNodes = (keepEl = null) => {
    const nodes = document.querySelectorAll('[data-csg-live-status="1"], [data-csg-working-glimmer="1"], #csg-inline-subagents-status');
    for (const n of nodes) {
      if (n !== keepEl) n.remove();
    }
    if (keepEl) {
      removeAllIdleStatusNodes(document);
    }
  };

  const notifyStreamAutoscroll = () => {
    const chatSlot = document.getElementById("csg-slot-chat");
    if (chatSlot) {
      const dist = chatSlot.scrollHeight - chatSlot.scrollTop - chatSlot.clientHeight;
      if (chatSlot.dataset.csgStickyBottom === "1" || dist <= 160) {
        chatSlot.scrollTop = chatSlot.scrollHeight;
        lastChatSlotScrollTop = chatSlot.scrollTop;
        lastChatSlotScrollH = chatSlot.scrollHeight;
        activeSyncAtBottomFn?.();
        return;
      }
    }
    if (activeScrollCtrl && typeof activeScrollCtrl.notifyContentAppended === "function") {
      activeScrollCtrl.notifyContentAppended();
      return;
    }
    if (!chatSlot) return;
    const dist = chatSlot.scrollHeight - chatSlot.scrollTop - chatSlot.clientHeight;
    if (dist <= 60) chatSlot.scrollTop = chatSlot.scrollHeight;
  };

  let activeStatusLabelText = "Working";
  let activeSubagentsRunning = 0;
  let activeStatusSummary = "";
  let activeRunningTimersCount = 0;
  let activeCoordRunning = false;
  let lastOverviewReconcileAt = 0;
  let statusEpoch = 0;

  const isGenericLiveStatusLabel = (text) => /^(?:working|running\s+command|running)$/i.test(String(text || "").trim());
  const resolveLiveStatusLabel = (opts = {}) => {
    const focus = String(opts.focus || "").trim();
    const statusMsg = String(opts.statusMessage ?? opts.status_message ?? "").trim();
    const toolSummary = String(opts.toolSummary ?? opts.tool_summary ?? "").trim();
    if (focus && !isGenericLiveStatusLabel(focus)) return focus;
    if (statusMsg && !isGenericLiveStatusLabel(statusMsg)) return statusMsg;
    if (toolSummary) return /^running\b/i.test(toolSummary) ? toolSummary : `Running ${toolSummary}`;
    if (focus) return focus;
    if (statusMsg) return statusMsg;
    return "Working";
  };

  const applyIdleStatusSummary = (thread, info = {}) => {
    if (!thread || !info || typeof info !== "object") return;
    const ov = info.overview && typeof info.overview === "object" ? info.overview : null;
    const rawSummary = String(
      info.status_summary ?? info.statusSummary ?? ov?.status_summary ?? ov?.statusSummary ?? ""
    ).trim();
    const rawTimers =
      info.running_timers_count ??
      info.runningTimersCount ??
      info.timers_running ??
      info.timers?.running ??
      ov?.running_timers_count ??
      ov?.runningTimersCount ??
      ov?.timers_running ??
      ov?.timers?.running;
    if (rawTimers != null) {
      activeRunningTimersCount = Math.max(0, Number(rawTimers) || 0);
    }
    if (rawSummary) {
      activeStatusSummary = rawSummary;
    }
    const rawSub =
      info.running_subagents_count ??
      info.subagents_running ??
      info.subagentsRunning ??
      info.subagents?.running ??
      ov?.running_subagents_count ??
      ov?.subagents_running ??
      ov?.subagents?.running;
    if (rawSub != null) {
      activeSubagentsRunning = Math.max(0, Number(rawSub) || 0);
    }
    const timersCount = activeRunningTimersCount;
    const effSub = activeSubagentsRunning;
    const waitingSub = Math.max(
      0,
      Number(
        info.waiting_subagents_count ??
        info.waitingSubagents ??
        info.subagents?.waiting ??
        ov?.waiting_subagents_count ??
        ov?.subagents?.waiting ??
        0
      ) || 0
    );
    const activeGoals = Math.max(
      0,
      Number(
        info.active_goals_count ??
        info.activeGoals ??
        info.goals?.active ??
        ov?.active_goals_count ??
        ov?.goals?.active ??
        0
      ) || 0
    );
    const bgTasks = Math.max(
      0,
      Number(
        info.background_tasks_count ??
        info.backgroundTasks ??
        ov?.background_tasks_count ??
        0
      ) || 0
    );
    const effectiveSummary = rawSummary || activeStatusSummary || (timersCount > 0 ? "Waiting for timer" : "");
    const hasWaitingItems = effSub > 0 || bgTasks > 0 || timersCount > 0 || activeGoals > 0 || waitingSub > 0;
    if ((activeCoordRunning || thread.dataset?.csgRunning === "1") && !hasWaitingItems && !effectiveSummary) {
      removeAllIdleStatusNodes(thread);
      return;
    }
    /* Never wipe or clear a non-empty status_summary when status === "idle" and is_running === false. */
    if (!effectiveSummary && effSub <= 0 && timersCount <= 0 && waitingSub <= 0 && activeGoals <= 0 && bgTasks <= 0) {
      const existingText = thread.querySelector('[data-csg-idle-status="1"] .shimmer-text-content')?.textContent?.trim() || "";
      if (existingText) {
        activeStatusSummary = existingText;
      }
      return;
    }
    const idlePayload = {
      subagentsRunning: effSub,
      running_subagents_count: effSub,
      waitingSubagents: waitingSub,
      waiting_subagents_count: waitingSub,
      activeGoals,
      active_goals_count: activeGoals,
      backgroundTasks: bgTasks,
      background_tasks_count: bgTasks,
      runningTimersCount: timersCount,
      running_timers_count: timersCount,
      statusSummary: effectiveSummary,
      status_summary: effectiveSummary,
    };
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.updateTurnIdleStatus === "function") {
      window.CSGChatRenderer.updateTurnIdleStatus(thread, idlePayload);
    } else {
      const targetCid = activeConversationId;
      ensureChatRendererReady().then((renderer) => {
        if (!renderer || typeof renderer.updateTurnIdleStatus !== "function") return;
        if (!thread.isConnected || targetCid !== activeConversationId) return;
        if (activeCoordRunning || thread.dataset?.csgRunning === "1") return;
        renderer.updateTurnIdleStatus(thread, idlePayload);
      });
    }
  };

  const syncSendButtonRunningState = (running) => {
    const sendBtn = document.getElementById("csg-shell-send") || document.querySelector('[data-testid="send-button"]');
    if (!sendBtn) return;
    const isRun = Boolean(running);
    if (isRun) {
      sendBtn.setAttribute("data-running", "true");
      sendBtn.classList.add("is-running");
      sendBtn.setAttribute("aria-label", "Stop");
      sendBtn.removeAttribute("data-empty");
      sendBtn.disabled = false;
      sendBtn.removeAttribute("aria-disabled");
      if (sendBtn.dataset.csgStopIcon !== "1") {
        sendBtn.dataset.csgStopIcon = "1";
        sendBtn.innerHTML =
          '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-240v-480h480v480H240Z"></path></svg>';
      }
    } else {
      sendBtn.removeAttribute("data-running");
      sendBtn.classList.remove("is-running");
      sendBtn.setAttribute("aria-label", "Send message");
      if (sendBtn.dataset.csgStopIcon === "1") {
        sendBtn.dataset.csgStopIcon = "0";
        sendBtn.innerHTML = '<svg width="16" height="16" fill="currentColor" aria-hidden="true"><use href="#csg-icon-84" /></svg>';
      }
      const promptEl = document.getElementById("csg-shell-prompt");
      const hasText = Boolean(promptEl && String(promptEl.value ?? promptEl.textContent ?? "").trim()) || pendingAttachments.length > 0;
      if (!hasText) {
        sendBtn.setAttribute("data-empty", "1");
        sendBtn.disabled = true;
        sendBtn.setAttribute("aria-disabled", "true");
      } else {
        sendBtn.setAttribute("data-empty", "0");
        sendBtn.disabled = false;
        sendBtn.removeAttribute("aria-disabled");
      }
    }
  };

  const resetActiveStatusState = () => {
    statusEpoch++;
    stopStatusTick();
    removeAllLiveStatusNodes(null);
    activeStatusEl = null;
    activeStatusStartedAt = 0;
    activeStatusStepKey = "";
    activeStatusLabelText = "Working";
    activeSubagentsRunning = 0;
    activeStatusSummary = "";
    activeRunningTimersCount = 0;
    activeIdleMisses = 0;
    activeCoordRunning = false;
    lastOverviewReconcileAt = 0;
    syncSendButtonRunningState(false);
  };
  window.addEventListener("csg:new-conversation", () => resetActiveStatusState());

  const ensureLiveStatusRow = (thread) => {
    if (activeStatusEl && thread.contains(activeStatusEl)) {
      removeAllLiveStatusNodes(activeStatusEl);
      return activeStatusEl;
    }
    removeAllLiveStatusNodes(null);
    removeAllIdleStatusNodes(document);
    const row = document.createElement("div");
    row.setAttribute("data-csg-live-status", "1");
    row.setAttribute("data-csg-working-glimmer", "1");
    row.className = "flex items-center text-muted-foreground select-none";
    row.innerHTML =
      `<span class="animate-shimmer-text text-muted-foreground">` +
      `<span class="shimmer-text-mask"><span class="shimmer-text-track">` +
      `<span class="shimmer-text-content"></span>` +
      `</span></span></span>` +
      `<span data-csg-status-elapsed="1" class="tabular-nums text-muted-foreground/75" hidden></span>`;
    const onActivate = () => {
      if (row.getAttribute("data-csg-subagents-btn") === "1" && typeof openAuxTabByKind === "function") {
        openAuxTabByKind("Overview", "Overview");
      }
    };
    row.addEventListener("click", onActivate);
    row.addEventListener("keydown", (ev) => {
      if (row.getAttribute("data-csg-subagents-btn") === "1" && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        onActivate();
      }
    });
    activeStatusEl = row;
    return row;
  };

  const syncTrailingActionBarForRunningState = (thread, running) => {
    if (!thread) return;
    for (const prevHidden of thread.querySelectorAll('[data-csg-inprogress-hidden="1"]')) {
      prevHidden.hidden = false;
      prevHidden.removeAttribute("data-csg-inprogress-hidden");
    }
    if (!running) return;
    const kids = Array.from(thread.children || []);
    let trailingTb = null;
    for (let i = kids.length - 1; i >= 0; i--) {
      const k = kids[i];
      if (!k) continue;
      if (k.getAttribute?.("data-testid") === "user-message" || k.classList?.contains("csg-msg-user")) {
        break;
      }
      if (k.getAttribute?.("data-testid") === "cascade-system-message-toolbar") {
        trailingTb = k;
        break;
      }
      const nestedTb = typeof k.querySelector === "function" ? k.querySelector('[data-testid="cascade-system-message-toolbar"]') : null;
      if (nestedTb) {
        trailingTb = nestedTb;
        break;
      }
    }
    if (trailingTb) {
      const host = trailingTb.closest?.('fieldset[aria-label="Response actions"]') || trailingTb;
      host.hidden = true;
      host.setAttribute("data-csg-inprogress-hidden", "1");
    }
  };

  const updateChatStatusPill = (status, opts = {}) => {
    const prevCoordRunning = activeCoordRunning;
    const running =
      opts.isRunning === true ||
      String(status || "").toLowerCase() === "running" ||
      String(status || "").toLowerCase() === "streaming";
    activeCoordRunning = running;
    syncSendButtonRunningState(running);
    if (opts && opts.subagentsRunning != null) {
      activeSubagentsRunning = Math.max(0, Number(opts.subagentsRunning) || 0);
    }
    const subCount = activeSubagentsRunning;
    const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    if (thread) {
      thread.dataset.csgRunning = running ? "1" : "0";
      if (running) {
        removeChangedFilesCardsFromThread(thread);
        removeAllIdleStatusNodes(thread);
      }
      syncTrailingActionBarForRunningState(thread, running);
    }

    if (!running) {
      stopStatusTick();
      removeAllLiveStatusNodes(null);
      activeStatusEl = null;
      activeStatusStartedAt = 0;
      activeStatusStepKey = "";
      activeStatusLabelText = "Working";
      if (prevCoordRunning && window.CSGQueuedMessages && typeof window.CSGQueuedMessages.flushNext === "function") {
        window.CSGQueuedMessages.flushNext(activeConversationId || "default");
      }
      if (thread) {
        applyIdleStatusSummary(thread, {
          ...opts,
          subagentsRunning: subCount,
          running_subagents_count: subCount,
        });
      }
      return;
    }

    if (!thread) return;
    activeStatusSummary = "";
    activeRunningTimersCount = 0;
    let labelText = resolveLiveStatusLabel(opts);
    if (isGenericLiveStatusLabel(labelText) && activeStatusEl && activeStatusEl.isConnected && !isGenericLiveStatusLabel(activeStatusLabelText)) {
      labelText = activeStatusLabelText;
    }
    const isSubagentsLabel = /^\d+\s+subagents?\s+running$/i.test(labelText);
    const isWorkingLabel = /^working$/i.test(labelText);
    const realStepStartMs = Number(
      opts.stepStartedAtMs ?? opts.step_started_at_ms ?? opts.startedAtMs ?? opts.turn_started_at_ms ?? 0
    );
    /* Only show an elapsed timer on Compacting or a specific running command/thinking step with a real step start timestamp */
    const allowTimer = !isWorkingLabel && !isSubagentsLabel && Number.isFinite(realStepStartMs) && realStepStartMs > 0;

    activeStatusLabelText = labelText;
    const row = ensureLiveStatusRow(thread);
    const contentEl = row.querySelector(".shimmer-text-content");
    if (contentEl && contentEl.textContent !== labelText) {
      contentEl.textContent = labelText;
    }
    if (isSubagentsLabel) {
      if (row.getAttribute("data-csg-subagents-btn") !== "1") {
        row.setAttribute("data-csg-subagents-btn", "1");
        row.setAttribute("role", "button");
        row.tabIndex = 0;
        row.classList.add("cursor-pointer", "hover:text-foreground");
      }
    } else if (row.getAttribute("data-csg-subagents-btn") === "1") {
      row.removeAttribute("data-csg-subagents-btn");
      row.removeAttribute("role");
      row.removeAttribute("tabindex");
      row.classList.remove("cursor-pointer", "hover:text-foreground");
    }

    const elapsedEl = row.querySelector('[data-csg-status-elapsed="1"]');
    const isCompactingLabel = /^compacting$/i.test(labelText);
    const formatElapsedDisplay = (startedAt) => {
      const t = formatStatusElapsed(startedAt);
      return isCompactingLabel ? `\u00b7 ${t}` : t;
    };
    if (allowTimer) {
      const stepKey = `${labelText}|${realStepStartMs}`;
      if (stepKey !== activeStatusStepKey || !activeStatusStartedAt) {
        activeStatusStepKey = stepKey;
        activeStatusStartedAt = realStepStartMs;
      }
      if (elapsedEl) {
        elapsedEl.hidden = false;
        const nextElapsed = formatElapsedDisplay(activeStatusStartedAt);
        if (elapsedEl.textContent !== nextElapsed) elapsedEl.textContent = nextElapsed;
      }
      if (activeStatusTickTimer === null) {
        activeStatusTickTimer = window.setInterval(() => {
          if (!activeCoordRunning || !activeStatusEl || !activeStatusEl.isConnected) {
            stopStatusTick();
            return;
          }
          const el = activeStatusEl.querySelector('[data-csg-status-elapsed="1"]');
          if (el && !el.hidden && activeStatusStartedAt > 0) {
            const nextText = formatElapsedDisplay(activeStatusStartedAt);
            if (el.textContent !== nextText) el.textContent = nextText;
          }
        }, 1000);
      }
    } else {
      stopStatusTick();
      activeStatusStartedAt = 0;
      activeStatusStepKey = "";
      if (elapsedEl) {
        elapsedEl.hidden = true;
        if (elapsedEl.textContent) elapsedEl.textContent = "";
      }
    }

    /* Mount live status inside [data-turn-content="latest"] so latest-turn min-height does not shove it above the composer */
    const latestContent = thread.querySelector('[data-csg-latest-turn-wrap="1"] > [data-turn-content="latest"]') || thread;
    if (latestContent.lastElementChild !== row) {
      latestContent.appendChild(row);
      notifyStreamAutoscroll();
    }
  };

  let chatRendererReadyPromise = null;
  const ensureChatRendererReady = () => {
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.renderStreamTurnToElement === "function") {
      return Promise.resolve(window.CSGChatRenderer);
    }
    if (!chatRendererReadyPromise) {
      chatRendererReadyPromise = import("/ui/chat/chat_renderer.js")
        .then((mod) => {
          if (!window.CSGChatRenderer && mod) {
            window.CSGChatRenderer = mod.default || mod;
          }
          return window.CSGChatRenderer || null;
        })
        .catch(() => {
          chatRendererReadyPromise = null;
          return null;
        });
    }
    return chatRendererReadyPromise;
  };
  ensureChatRendererReady();

  const appendStructuredTurn = (thread, payload, index, batch = false, allowOlderSeq = false) => {
    if (!thread || !payload) return;
    const seq = Number(payload.seq ?? payload.step_index ?? 0);
    if (!allowOlderSeq && seq > 0 && seq <= activeLastSeq) return;
    if (seq > activeLastSeq) activeLastSeq = seq;
    if (seq > 0 && (activeOldestSeq === 0 || seq < activeOldestSeq)) activeOldestSeq = seq;
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.renderStreamTurnToElement === "function") {
      const el = window.CSGChatRenderer.renderStreamTurnToElement(payload, { index });
      if (el) {
        const isUserTurn =
          el.getAttribute?.("data-testid") === "user-message" ||
          Boolean(el.classList && el.classList.contains("csg-msg-user"));
        const latestContent = !isUserTurn
          ? thread.querySelector('[data-csg-latest-turn-wrap="1"] > [data-turn-content="latest"]')
          : null;
        if (latestContent) {
          if (activeStatusEl && activeStatusEl.parentElement === latestContent) {
            latestContent.insertBefore(el, activeStatusEl);
          } else {
            latestContent.appendChild(el);
          }
        } else {
          thread.appendChild(el);
        }
        if (!batch) {
          const payloadSt = String(payload.status || "").toLowerCase();
          const isRunning = Boolean(
            activeCoordRunning ||
            thread.dataset?.csgRunning === "1" ||
            payload.is_running === true ||
            payloadSt === "running" ||
            payloadSt === "streaming"
          );
          if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
            window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning });
          }
          renderChatTimeline(thread);
          notifyStreamAutoscroll();
        }
        return;
      }
    }
    const role = String(payload.role || "").toLowerCase();
    const kind = String(payload.kind || "").toLowerCase();
    if (role === "thinking" || kind === "thinking" || payload.title === "Thinking") return;
    const text = String(payload.text || payload.content || "").replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "").trim();
    if (!text) return;
    const tid = "data-test" + "id";
    const outer = document.createElement("div");
    if (role === "user") {
      outer.className = "mb-1 w-full";
      outer.setAttribute(tid, "user-message");
      outer.setAttribute("data-step-index", String(Number(payload.step_index) || 0));
      if (seq > 0) outer.setAttribute("data-turn-seq", String(seq));
      outer.setAttribute("data-ctx-target", "chat-message");
      outer.innerHTML =
        `<div class="flex flex-col w-full group/user-input-step items-end gap-1 pt-6" ${tid}="user-input-step">` +
        `<div class="flex items-center justify-end gap-1.5 w-full">` +
        `<div class="flex flex-col items-end gap-1 min-w-0 max-w-[80%] relative">` +
        `<div class="agy-user-bubble-frame relative p-px rounded-xl bg-card-border min-w-0 max-w-full">` +
        `<div class="agy-user-bubble relative flex flex-col gap-2 p-1.5 rounded-[calc(theme(borderRadius.xl)-1px)] bg-card overflow-hidden" ${tid}="user-message-bubble">` +
        `<div ${tid}="user-message-content" class="relative min-w-0 p-0.5">${escapeChatHtml(text).replace(/\n/g, "<br />")}</div>` +
        `</div></div>` +
        `<div ${tid}="user-message-actions" data-no-scroll-jump="true" class="flex flex-row items-center justify-end gap-0.5 px-1 select-none shrink-0 opacity-0 pointer-events-none group-hover/user-input-step:opacity-100 group-hover/user-input-step:pointer-events-auto transition-opacity">` +
        `<button type="button" data-csg-action="chat.user.copy" aria-label="Copy" title="Copy" class="text-muted-foreground p-1 hover:text-secondary-foreground cursor-pointer bg-transparent border-0">Copy</button>` +
        `<button type="button" ${tid}="revert-button" data-csg-action="chat.user.revert" aria-label="Undo to this point" title="Undo to this point" class="text-muted-foreground p-1 hover:text-secondary-foreground cursor-pointer bg-transparent border-0">Undo</button>` +
        `</div></div></div></div>`;
    } else {
      outer.className = "flex flex-col gap-0.5 w-full scroll-mt-4 text-left";
      outer.setAttribute("data-step-index", String(Number(payload.step_index) || 0));
      if (seq > 0) outer.setAttribute("data-turn-seq", String(seq));
      outer.setAttribute("data-ctx-target", "chat-message");
      outer.innerHTML =
        `<div ${tid}="agent-response" data-quotable="true">` +
        `<div class="px-2 py-1"><div class="prose markdown text-base leading-relaxed select-text flex flex-col text-left w-full" data-markdown-root="">${renderMarkdownFallback(text)}</div></div>` +
        `</div>` +
        buildResponseActionsHtml(false, "");
    }
    thread.appendChild(outer);
    if (!batch) {
      renderChatTimeline(thread);
      notifyStreamAutoscroll();
    }
  };

  const scheduleConversationTail = () => {
    stopConversationTail();
    if (!activeConversationId || document.hidden || document.body.dataset.csgDestination !== "Conversation") return;
    activeTailTimer = window.setTimeout(() => {
      activeTailTimer = null;
      pollConversationTail();
    }, 500);
  };

  let activeOpenGen = 0;
  const convMetaCache = new Map();
  const syncActiveBreadcrumbFromCache = (cid) => {
    const targetId = String(cid || activeConversationId || "").trim();
    if (!targetId || document.body.dataset.csgDestination !== "Conversation") return;
    const meta = convMetaCache.get(targetId);
    const tabTitle =
      meta?.title ||
      document.querySelector(`#agy-browser-tabstrip .agy-tab[data-conversation-id="${CSS.escape(targetId)}"] .agy-tab-title`)?.textContent?.trim() ||
      "";
    const domProj =
      document
        .querySelector(`#sidebar-pane [data-conversation-id="${CSS.escape(targetId)}"]`)
        ?.closest("[data-project-name]")
        ?.getAttribute("data-project-name") || "";
    const proj = normalizeProjectName(meta?.project || domProj) || "";
    if (proj || tabTitle) {
      updateConversationBreadcrumb(proj, tabTitle || proj || "Conversation");
    }
  };
  let activeChatTimers = new Set();
  let activeChatIntervals = new Set();
  let activeChatAborts = new Set();
  let activeChatObservers = new Set();

  const trackChatTimeout = (fn, delayMs) => {
    const id = window.setTimeout(() => {
      activeChatTimers.delete(id);
      fn();
    }, delayMs);
    activeChatTimers.add(id);
    return id;
  };
  const trackChatAbort = (ctrl) => {
    if (ctrl) activeChatAborts.add(ctrl);
    return ctrl;
  };
  const releaseChatAbort = (ctrl) => {
    if (ctrl) activeChatAborts.delete(ctrl);
  };
  const trackChatObserver = (obs) => {
    if (obs) activeChatObservers.add(obs);
    return obs;
  };
  const MAX_RENDERED_CHAT_TURNS = 160;
  const trimActiveThreadDom = (thread) => {
    if (!thread) return;
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.trimThreadTurnsToCap === "function") {
      const res = window.CSGChatRenderer.trimThreadTurnsToCap(thread, MAX_RENDERED_CHAT_TURNS, { fromEnd: false });
      if (res && res.removed > 0) {
        if (res.oldestRemainingSeq > 0) activeOldestSeq = res.oldestRemainingSeq;
        if (activeScrollCtrl && typeof activeScrollCtrl.setHasMore === "function") {
          activeScrollCtrl.setHasMore(true, activeConversationId);
        }
      }
    }
  };

  /* Explicit crash-proof teardown on every conversation switch: aborts all in-flight fetches/SSE streams,
   * clears all per-chat timers/intervals/observers, and detaches previous chat DOM subtree cleanly. */
  const teardownActiveChat = (opts = {}) => {
    const preserveDom = opts.preserveDom === true;
    const prevCid = activeConversationId;
    if (prevCid && window.CSGChatStore && typeof window.CSGChatStore.saveScrollState === "function") {
      try {
        window.CSGChatStore.saveScrollState(prevCid, document.getElementById("csg-slot-chat"));
      } catch (_) {}
    }
    stopConversationTail();
    abortActiveStream();
    cancelBottomLock();
    if (window.CSGChatStore && typeof window.CSGChatStore.abortPrewarm === "function") {
      try { window.CSGChatStore.abortPrewarm(); } catch (_) {}
    }
    for (const tid of activeChatTimers) {
      window.clearTimeout(tid);
    }
    activeChatTimers.clear();
    for (const iid of activeChatIntervals) {
      window.clearInterval(iid);
    }
    activeChatIntervals.clear();
    for (const ctrl of activeChatAborts) {
      try { ctrl.abort(); } catch (_) {}
    }
    activeChatAborts.clear();
    for (const obs of activeChatObservers) {
      try {
        if (typeof obs.disconnect === "function") obs.disconnect();
      } catch (_) {}
    }
    activeChatObservers.clear();
    if (timelinePulseAnim) {
      try { timelinePulseAnim.cancel(); } catch (_) {}
      timelinePulseAnim = null;
    }
    resetActiveStatusState();
    disposeScrollCtrl();
    if (!preserveDom) {
      const prevThread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
      if (prevThread) {
        if (window.CSGChatRenderer && typeof window.CSGChatRenderer.clearThreadSubtree === "function") {
          window.CSGChatRenderer.clearThreadSubtree(prevThread);
        } else {
          prevThread.replaceChildren();
        }
      }
    }
  };
  window.CSGTeardownActiveChat = teardownActiveChat;

  const fetchActiveConversationBreadcrumb = (cid, gen) => {
    const targetId = String(cid || "").trim();
    if (!targetId) return;
    const bcCtrl = trackChatAbort(typeof AbortController === "function" ? new AbortController() : null);
    fetch(`${ENV_API_BASE}/api/conversations/${encodeURIComponent(targetId)}`, {
      credentials: "include",
      signal: bcCtrl ? bcCtrl.signal : undefined,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || data.ok === false) return;
        if (gen != null && gen !== activeOpenGen) return;
        if (targetId !== activeConversationId) return;
        rememberConvMeta([data]);
        syncActiveBreadcrumbFromCache(targetId);
        if (typeof ensureActiveTabInStrip === "function") {
          ensureActiveTabInStrip(targetId, data.title || convMetaCache.get(targetId)?.title || "");
        }
      })
      .catch(() => {})
      .finally(() => releaseChatAbort(bcCtrl));
  };
  const rememberConvMeta = (items) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const id = String(item?.conversation_id || item?.id || "").trim();
      if (!id) continue;
      const prev = convMetaCache.get(id) || {};
      convMetaCache.set(id, {
        title: String(item.title || item.name || prev.title || "").trim(),
        project: normalizeProjectName(item.project || item.project_name || item.workspace || item.workspace_name || item.workspace_uris || item.cwd || item.repo) || prev.project || "",
        pinned: typeof item.pinned === "boolean" ? item.pinned : prev.pinned,
        updated_at: item.updated_at || item.last_modified_time || prev.updated_at || "",
      });
    }
    if (activeConversationId && convMetaCache.has(activeConversationId)) {
      syncActiveBreadcrumbFromCache(activeConversationId);
    }
  };
  window.addEventListener("csg:pinned-tabs-updated", (ev) => rememberConvMeta(ev?.detail?.tabs || ev?.detail?.pinned || ev?.detail));
  window.addEventListener("csg:remote-hydrated", (ev) => {
    rememberConvMeta(ev?.detail?.pinned || ev?.detail?.tabs);
    rememberConvMeta(ev?.detail?.conversations);
  });
  window.addEventListener("csg:conversations-status-updated", (ev) => rememberConvMeta(ev?.detail?.conversations));

  let activeIdleMisses = 0;
  const extractPayloadSubagentsRunning = (payload) => {
    if (!payload || typeof payload !== "object") return null;
    if (payload.subagents_running != null) return Math.max(0, Number(payload.subagents_running) || 0);
    if (payload.subagents && payload.subagents.running != null) return Math.max(0, Number(payload.subagents.running) || 0);
    return null;
  };
  const applyStatusWithHysteresis = (payload, isExplicitDone) => {
    if (!payload) return;
    const subRunning = extractPayloadSubagentsRunning(payload);
    if (subRunning !== null) activeSubagentsRunning = subRunning;
    const rawSummary = String(
      payload.status_summary ?? payload.statusSummary ?? payload.overview?.status_summary ?? payload.overview?.statusSummary ?? ""
    ).trim();
    const rawTimers =
      payload.running_timers_count ??
      payload.runningTimersCount ??
      payload.timers_running ??
      payload.timers?.running ??
      payload.overview?.running_timers_count ??
      payload.overview?.runningTimersCount;
    if (rawSummary) activeStatusSummary = rawSummary;
    if (rawTimers != null) activeRunningTimersCount = Math.max(0, Number(rawTimers) || 0);
    if (!payload.status && payload.is_running == null) {
      if ((subRunning !== null || rawSummary || rawTimers != null) && !activeCoordRunning) {
        updateChatStatusPill("idle", {
          isRunning: false,
          subagentsRunning: subRunning !== null ? subRunning : activeSubagentsRunning,
          status_summary: rawSummary,
          running_timers_count: rawTimers != null ? Math.max(0, Number(rawTimers) || 0) : activeRunningTimersCount,
          waiting_subagents_count: payload.waiting_subagents_count ?? payload.waitingSubagents ?? payload.subagents?.waiting,
          active_goals_count: payload.active_goals_count ?? payload.activeGoals ?? payload.goals?.active,
          background_tasks_count: payload.background_tasks_count ?? payload.backgroundTasks,
        });
      }
      return;
    }
    const st = String(payload.status || "").toLowerCase();
    const isRun = payload.is_running === true || st === "running" || st === "streaming";
    const opts = {
      isRunning: isRun,
      stepStartedAtMs: Number(payload.step_started_at_ms || 0),
      startedAtMs: Number(payload.turn_started_at_ms || payload.started_at_ms || 0),
      focus: payload.focus || "",
      statusMessage: payload.status_message || "",
      toolSummary: payload.tool_summary || payload.toolSummary || "",
      subagentsRunning: subRunning !== null ? subRunning : activeSubagentsRunning,
      status_summary: rawSummary,
      running_timers_count: rawTimers != null ? Math.max(0, Number(rawTimers) || 0) : activeRunningTimersCount,
      waiting_subagents_count: payload.waiting_subagents_count ?? payload.waitingSubagents ?? payload.subagents?.waiting,
      active_goals_count: payload.active_goals_count ?? payload.activeGoals ?? payload.goals?.active,
      background_tasks_count: payload.background_tasks_count ?? payload.backgroundTasks,
    };
    if (isRun) {
      statusEpoch++;
      activeIdleMisses = 0;
      updateChatStatusPill(payload.status || "running", opts);
    } else if (isExplicitDone && (st === "idle" || payload.is_running === false)) {
      statusEpoch++;
      activeIdleMisses = 0;
      updateChatStatusPill("idle", opts);
    } else if (activeCoordRunning && activeStatusEl) {
      activeIdleMisses++;
      if (activeIdleMisses >= 2) {
        statusEpoch++;
        activeIdleMisses = 0;
        updateChatStatusPill("idle", opts);
      }
    } else {
      statusEpoch++;
      updateChatStatusPill("idle", opts);
    }
  };

  const pollConversationTail = () => {
    if (activeTailInFlight || !activeConversationId || document.hidden || document.body.dataset.csgDestination !== "Conversation") {
      return;
    }
    const cid = activeConversationId;
    const gen = activeOpenGen;
    const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    if (!thread) return;
    if (activeTailAbort) {
      try { activeTailAbort.abort(); } catch (_) {}
      activeTailAbort = null;
    }
    const tailCtrl = typeof AbortController === "function" ? new AbortController() : null;
    activeTailAbort = tailCtrl;
    activeTailInFlight = true;
    const tailAbortTimer = tailCtrl ? window.setTimeout(() => {
      try { tailCtrl.abort(); } catch (_) {}
    }, 6000) : null;
    const clearTailAbortTimer = () => {
      if (tailAbortTimer !== null) window.clearTimeout(tailAbortTimer);
    };
    const now = Date.now();
    const syncOverviewToIdleStatus = (cid, thread, reqEpoch, gen) => {
      if (!cid || !thread) return;
      const ovCtrl = trackChatAbort(typeof AbortController === "function" ? new AbortController() : null);
      const ovSignal = ovCtrl ? ovCtrl.signal : undefined;
      fetch(`${ENV_API_BASE}/api/conversations/${encodeURIComponent(cid)}/overview`, { credentials: "include", signal: ovSignal })
        .then((r) => (r.ok ? r.json() : fetch(`${ENV_API_BASE}/api/overview?id=${encodeURIComponent(cid)}`, { credentials: "include", signal: ovSignal }).then((r2) => (r2.ok ? r2.json() : null))))
        .then((data) => {
          if (!data || reqEpoch !== statusEpoch || gen !== activeOpenGen || cid !== activeConversationId) return;
          const ovSub = Math.max(
            0,
            Number(data?.running_subagents_count ?? data?.subagents?.running ?? data?.runningSubagents ?? 0) || 0
          );
          const ovWait = Math.max(0, Number(data?.waiting_subagents_count ?? data?.subagents?.waiting ?? 0) || 0);
          const ovGoals = Math.max(0, Number(data?.active_goals_count ?? data?.goals?.active ?? 0) || 0);
          const ovBg = Math.max(0, Number(data?.background_tasks_count ?? 0) || 0);
          const ovTimers = Math.max(
            0,
            Number(data?.running_timers_count ?? data?.runningTimersCount ?? data?.timers_running ?? data?.timers?.running ?? 0) || 0
          );
          const ovSummary = String(data?.status_summary || data?.statusSummary || "").trim();
          activeSubagentsRunning = ovSub;
          const isRunningNow =
            activeCoordRunning ||
            thread.dataset?.csgRunning === "1" ||
            data?.is_running === true ||
            String(data?.status || "").toLowerCase() === "running" ||
            String(data?.status || "").toLowerCase() === "streaming" ||
            Boolean(document.querySelector('[data-csg-live-status="1"]')) ||
            Boolean(document.querySelector('#csg-shell-send[data-running="true"], #csg-shell-send.is-running, [data-testid="send-button"][data-running="true"], [data-testid="send-button"].is-running, [data-testid="send-button"][aria-label="Stop"]'));
          if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mountChangedFilesCard === "function") {
            const changedCount = Math.max(0, Number(data?.changed_files_count ?? data?.review?.files_changed ?? 0) || 0);
            if (changedCount > 0) {
              window.CSGChatRenderer.mountChangedFilesCard(thread, data);
            }
          }
          if (!isRunningNow || ovSub > 0 || ovBg > 0 || ovTimers > 0 || ovGoals > 0 || ovWait > 0) {
            applyIdleStatusSummary(thread, {
              subagentsRunning: ovSub,
              running_subagents_count: ovSub,
              waitingSubagents: ovWait,
              waiting_subagents_count: ovWait,
              activeGoals: ovGoals,
              active_goals_count: ovGoals,
              backgroundTasks: ovBg,
              background_tasks_count: ovBg,
              runningTimersCount: ovTimers,
              running_timers_count: ovTimers,
              status_summary: ovSummary,
            });
          }
        })
        .catch(() => {})
        .finally(() => releaseChatAbort(ovCtrl));
    };

    if (now - lastOverviewReconcileAt >= 3000) {
      lastOverviewReconcileAt = now;
      syncOverviewToIdleStatus(cid, thread, statusEpoch, gen);
    }
    if (activeLastSeq <= 0) {
      let recoveredSeq = 0;
      const ssrState = window.__CSG_SSR_STATE__;
      const ssrActiveChat = ssrState?.active_chat;
      const ssrCid = String(ssrActiveChat?.conversation_id || ssrActiveChat?.id || ssrState?.activeConversationId || "").trim();
      if (ssrActiveChat && (!ssrCid || ssrCid === cid)) {
        const ssrLast = Number(ssrActiveChat.last_seq || 0);
        if (ssrLast > recoveredSeq) recoveredSeq = ssrLast;
        if (Array.isArray(ssrActiveChat.turns)) {
          for (const t of ssrActiveChat.turns) {
            const s = Number(t?.seq ?? t?.step_index ?? 0);
            if (s > recoveredSeq) recoveredSeq = s;
          }
        }
      }
      for (const el of thread.querySelectorAll("[data-turn-seq], [data-step-index]")) {
        const s = Number(el.getAttribute("data-turn-seq") || el.getAttribute("data-step-index") || 0);
        if (s > recoveredSeq) recoveredSeq = s;
      }
      if (recoveredSeq > activeLastSeq) activeLastSeq = recoveredSeq;
    }
    const tailTurnSel = `[data-test` + `id="agent-response"], [data-test` + `id="user-message"], .csg-msg-assistant, .csg-msg-user`;
    if (activeLastSeq <= 0 && thread.querySelector(tailTurnSel)) {
      const snapKey = `${gen}:${cid}`;
      const backoffMap = pollConversationTail._snapWatermarkBackoff || (pollConversationTail._snapWatermarkBackoff = new Map());
      const backoff = backoffMap.get(snapKey) || { retries: 0, nextAt: 0 };
      if (pollConversationTail._snapWatermarkKey === snapKey || now < backoff.nextAt) {
        if (activeTailAbort === tailCtrl) {
          activeTailAbort = null;
          activeTailInFlight = false;
        }
        if (gen === activeOpenGen && cid === activeConversationId) scheduleConversationTail();
        return;
      }
      let snapOk = false;
      Promise.all([
        fetch(`${ENV_API_BASE}/api/thread/snapshot?id=${encodeURIComponent(cid)}&limit=60`, {
          credentials: "include",
          signal: tailCtrl ? tailCtrl.signal : undefined,
        }).then((r) => (r.ok ? r.json() : null)),
        ensureChatRendererReady(),
      ])
        .then(([snap, renderer]) => {
          if (!snap || gen !== activeOpenGen || cid !== activeConversationId) return;
          const snapTurns = Array.isArray(snap.turns) ? snap.turns : [];
          let snapSeq = Number(snap.last_seq || 0);
          for (const t of snapTurns) {
            const s = Number(t?.seq ?? t?.step_index ?? 0);
            if (s > snapSeq) snapSeq = s;
          }
          const rendererReady = Boolean(renderer && typeof renderer.renderStreamTurnToElement === "function");
          const tidWf = "data-test" + "id";
          const hadVerbatimDom = Boolean(thread.querySelector(`[${tidWf}="agent-response"], [${tidWf}="worked-for-collapsible"]`));
          if (snapTurns.length > 0 && (rendererReady || !hadVerbatimDom)) {
            const frag = document.createDocumentFragment();
            let idx = 0;
            for (const t of snapTurns) appendStructuredTurn(frag, t, idx++, true);
            if (frag.childNodes.length > 0) {
              const snapSt = String(snap.status || "").toLowerCase();
              const snapIsRunning = snap.is_running === true || snapSt === "running" || snapSt === "streaming";
              thread.replaceChildren(frag);
              if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
                window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, {
                  isRunning: Boolean(snapIsRunning || activeCoordRunning || thread.dataset?.csgRunning === "1"),
                });
              }
              renderChatTimeline(thread);
            }
          }
          if (snap.status || snap.is_running != null || snap.status_summary || snap.running_timers_count != null || snap.subagents) {
            applyStatusWithHysteresis(snap, !snap.is_running);
          }
          if (snapSeq > 0) {
            if (snapSeq > activeLastSeq) activeLastSeq = snapSeq;
            pollConversationTail._snapWatermarkKey = snapKey;
            backoffMap.delete(snapKey);
            snapOk = true;
          }
        })
        .catch(() => null)
        .finally(() => {
          if (!snapOk && gen === activeOpenGen && cid === activeConversationId) {
            const nextRetries = backoff.retries + 1;
            const delayMs = Math.min(2000, 500 * Math.pow(2, Math.min(backoff.retries, 2)));
            if (backoffMap.has(snapKey)) backoffMap.delete(snapKey);
            backoffMap.set(snapKey, { retries: nextRetries, nextAt: Date.now() + delayMs });
            while (backoffMap.size > 16) {
              const oldest = backoffMap.keys().next().value;
              if (oldest === undefined) break;
              backoffMap.delete(oldest);
            }
          }
          clearTailAbortTimer();
          if (activeTailAbort === tailCtrl) {
            activeTailAbort = null;
            activeTailInFlight = false;
          }
          if (gen === activeOpenGen && cid === activeConversationId) scheduleConversationTail();
        });
      return;
    }
    fetch(`${ENV_API_BASE}/api/conversations/stream?id=${encodeURIComponent(cid)}&limit=30&since_seq=${activeLastSeq}`, {
      credentials: "include",
      headers: { Accept: "text/event-stream" },
      signal: tailCtrl ? tailCtrl.signal : undefined,
    })
      .then((resp) => {
        if (!resp.ok || gen !== activeOpenGen || cid !== activeConversationId) return null;
        return ensureChatRendererReady().then(() => {
          if (gen !== activeOpenGen || cid !== activeConversationId) return null;
          let appendedAny = false;
          return readSseStream(resp, (evName, payload) => {
            if (gen !== activeOpenGen || cid !== activeConversationId) return;
            if (evName === "turn" && payload) {
              const turnSeq = Number(payload.seq ?? payload.step_index ?? 0);
              if (turnSeq > 0 && turnSeq <= activeLastSeq) return;
              appendStructuredTurn(thread, payload, thread.children.length);
              if (turnSeq > activeLastSeq) activeLastSeq = turnSeq;
              appendedAny = true;
              if (payload.status || payload.is_running != null || payload.focus || payload.status_message || payload.status_summary || payload.running_timers_count != null) {
                applyStatusWithHysteresis(payload, false);
              }
              notifyStreamAutoscroll();
            } else if (evName === "meta" && payload) {
              applyStatusWithHysteresis(payload, false);
            } else if (evName === "done" && payload) {
              const doneLastSeq = Number(payload.last_seq || 0);
              if (doneLastSeq > activeLastSeq) activeLastSeq = doneLastSeq;
              applyStatusWithHysteresis(payload, true);
            }
          }).then(() => {
            if (appendedAny && window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
              window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, {
                isRunning: Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1"),
              });
            }
          });
        });
      })
      .catch(() => null)
      .finally(() => {
        clearTailAbortTimer();
        if (activeTailAbort === tailCtrl) {
          activeTailAbort = null;
          activeTailInFlight = false;
        }
        if (gen === activeOpenGen && cid === activeConversationId) scheduleConversationTail();
      });
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopConversationTail();
    else if (activeConversationId && document.body.dataset.csgDestination === "Conversation") pollConversationTail();
  });
  window.addEventListener("focus", () => {
    if (!document.hidden && activeConversationId && document.body.dataset.csgDestination === "Conversation") {
      pollConversationTail();
    }
  });

  let activeScrollCtrl = null;
  let activeOldestSeq = 0;
  const ensureScrollToBottomPill = (chatSlot) => {
    if (!chatSlot) return null;
    const dt = "data-test" + "id";
    const existing = Array.from(document.querySelectorAll(`.agy-scroll-bottom, [${dt}="scroll-to-bottom-button"]`));
    let pill = existing[0] || null;
    for (let i = 1; i < existing.length; i++) {
      try { existing[i].remove(); } catch (_) {}
    }
    const composerOuter = document.getElementById("antigravity.agentSidePanelInputBox") || document.getElementById("csg-slot-composer");
    if (!pill && composerOuter) {
      pill = document.createElement("button");
      pill.type = "button";
      pill.setAttribute(dt, "scroll-to-bottom-button");
      pill.setAttribute("aria-label", "Scroll to bottom");
      pill.className = "agy-scroll-bottom agy-button agy-button-icon-md inline-flex items-center justify-center h-8 w-8 rounded-full border border-border bg-card/90 text-foreground shadow-md backdrop-blur-md hover:bg-secondary cursor-pointer transition-opacity opacity-0 pointer-events-none";
      pill.style.transform = "translate(-50%, 16px)";
      pill.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"/></svg>`;
      composerOuter.appendChild(pill);
    } else if (pill && composerOuter && pill.parentElement !== composerOuter) {
      composerOuter.appendChild(pill);
    }
    if (pill) {
      if (typeof chatSlot._csgScrollAtBottomHandler === "function") {
        chatSlot.removeEventListener("scroll", chatSlot._csgScrollAtBottomHandler);
        chatSlot._csgScrollAtBottomHandler = null;
      }
      if (activeSyncAtBottomFn) {
        chatSlot.removeEventListener("scroll", activeSyncAtBottomFn);
        activeSyncAtBottomFn = null;
      }
      let lastAtBottom = null;
      const syncAtBottom = () => {
        const sh = chatSlot.scrollHeight || 0;
        const ch = chatSlot.clientHeight || 0;
        const cw = chatSlot.clientWidth || 0;
        const st = chatSlot.scrollTop || 0;
        const dist = Math.max(0, sh - ch - st);
        const atBottom = sh <= ch + 48 || dist <= 48;
        if (atBottom && chatSlot.dataset.csgStickyBottom !== "1") {
          chatSlot.dataset.csgStickyBottom = "1";
        }
        const geomMatch = lastChatSlotClientH > 0 && ch === lastChatSlotClientH && cw === lastChatSlotClientW && sh === lastChatSlotScrollH;
        if (!stickyRepinActive && !atBottom && (geomMatch || chatSlot.dataset.csgStickyBottom === "0")) {
          if (chatSlot.dataset.csgStickyBottom !== "0") chatSlot.dataset.csgStickyBottom = "0";
          cancelBottomLock();
        }
        if (atBottom === lastAtBottom) return;
        lastAtBottom = atBottom;
        pill.setAttribute("data-at-bottom", atBottom ? "1" : "0");
        pill.setAttribute("data-visible", atBottom ? "false" : "true");
        pill.classList.toggle("opacity-0", atBottom);
        pill.classList.toggle("opacity-100", !atBottom);
        pill.classList.toggle("pointer-events-none", atBottom);
        pill.classList.toggle("pointer-events-auto", !atBottom);
        pill.style.removeProperty("display");
        pill.style.removeProperty("opacity");
        pill.style.visibility = atBottom ? "hidden" : "visible";
        pill.style.transform = atBottom ? "translate(-50%, 16px)" : "translate(-50%, 0)";
        pill.setAttribute("aria-hidden", atBottom ? "true" : "false");
        pill.tabIndex = atBottom ? -1 : 0;
      };
      let atBottomScrollRaf = 0;
      const scheduleSyncAtBottom = () => {
        if (atBottomScrollRaf) return;
        atBottomScrollRaf = window.requestAnimationFrame(() => {
          atBottomScrollRaf = 0;
          syncAtBottom();
        });
      };
      if (typeof pill._csgScrollClick === "function") {
        pill.removeEventListener("click", pill._csgScrollClick);
      }
      pill._csgScrollClick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const scroller = document.getElementById("csg-slot-chat") || chatSlot;
        if (!scroller) return;
        const sh = scroller.scrollHeight || 0;
        const targetTop = Math.max(0, sh - (scroller.clientHeight || 0));
        scroller.scrollTop = targetTop;
        scroller.dataset.csgStickyBottom = "1";
        lastChatSlotScrollTop = targetTop;
        lastChatSlotScrollH = sh;
        syncAtBottom();
      };
      pill.addEventListener("click", pill._csgScrollClick);
      activeSyncAtBottomFn = syncAtBottom;
      chatSlot._csgScrollAtBottomHandler = scheduleSyncAtBottom;
      chatSlot.addEventListener("scroll", scheduleSyncAtBottom, { passive: true });
      syncAtBottom();
    }
    return pill;
  };
  if (document.body.dataset.csgDestination === "Conversation") {
    ensureScrollToBottomPill(document.getElementById("csg-slot-chat"));
  }

  const pinChatToBottom = (chatSlot, thread, settleMs = 2500) => {
    cancelBottomLock();
    if (!chatSlot || !thread) return;
    let snapping = false;
    let lastSnapScrollTop = chatSlot.scrollTop || 0;
    let lastSnapScrollH = chatSlot.scrollHeight || 0;
    const snap = () => {
      snapping = true;
      chatSlot.scrollTop = chatSlot.scrollHeight;
      lastSnapScrollTop = chatSlot.scrollTop || 0;
      lastSnapScrollH = chatSlot.scrollHeight || 0;
      lastChatSlotScrollTop = lastSnapScrollTop;
      lastChatSlotScrollH = lastSnapScrollH;
      chatSlot.dataset.csgStickyBottom = "1";
      snapping = false;
      syncChatScrollbarCompensation();
      if (typeof activeSyncAtBottomFn === "function") {
        activeSyncAtBottomFn();
      } else {
        const pill = document.querySelector(".agy-scroll-bottom");
        if (pill) {
          const dist = Math.max(0, (chatSlot.scrollHeight || 0) - (chatSlot.clientHeight || 0) - (chatSlot.scrollTop || 0));
          const atBottom = dist <= 48;
          pill.setAttribute("data-at-bottom", atBottom ? "1" : "0");
          pill.setAttribute("data-visible", atBottom ? "false" : "true");
          pill.classList.toggle("opacity-0", atBottom);
          pill.classList.toggle("opacity-100", !atBottom);
          pill.classList.toggle("pointer-events-none", atBottom);
          pill.classList.toggle("pointer-events-auto", !atBottom);
          pill.style.display = atBottom ? "none" : "inline-flex";
          pill.style.opacity = atBottom ? "0" : "1";
        }
      }
    };
    snap();
    let cancelled = false;
    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      chatSlot.removeEventListener("wheel", onUserInteract);
      chatSlot.removeEventListener("touchstart", onUserInteract);
      chatSlot.removeEventListener("pointerdown", onUserInteract);
      chatSlot.removeEventListener("scroll", onProgrammaticScrollUp);
      chatSlot.removeEventListener("load", onMediaLoad, true);
      window.removeEventListener("load", onMediaLoad);
      if (ro) { try { ro.disconnect(); } catch (_) {} }
      if (timer) window.clearTimeout(timer);
    };
    const onUserInteract = (ev) => {
      if (ev.type === "wheel" && ev.deltaY >= 0) return;
      stop();
    };
    const onProgrammaticScrollUp = () => {
      if (snapping || cancelled) return;
      const curTop = chatSlot.scrollTop || 0;
      const curSH = chatSlot.scrollHeight || 0;
      const dist = Math.max(0, curSH - (chatSlot.clientHeight || 0) - curTop);
      if (dist > 48 && (curTop < lastSnapScrollTop - 2 || curSH === lastSnapScrollH)) {
        chatSlot.dataset.csgStickyBottom = "0";
        stop();
        if (typeof activeSyncAtBottomFn === "function") activeSyncAtBottomFn();
      }
    };
    const onMediaLoad = () => {
      if (!cancelled) snap();
    };
    chatSlot.addEventListener("wheel", onUserInteract, { passive: true });
    chatSlot.addEventListener("touchstart", onUserInteract, { passive: true });
    chatSlot.addEventListener("pointerdown", onUserInteract, { passive: true });
    chatSlot.addEventListener("scroll", onProgrammaticScrollUp, { passive: true });
    chatSlot.addEventListener("load", onMediaLoad, true);
    window.addEventListener("load", onMediaLoad, { once: true });
    let ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(() => {
        if (!cancelled) snap();
      });
      ro.observe(thread);
      ro.observe(chatSlot);
    }
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
      document.fonts.ready.then(() => {
        if (!cancelled) snap();
      }).catch(() => {});
    }
    window.requestAnimationFrame(() => {
      if (!cancelled) {
        snap();
        window.requestAnimationFrame(() => {
          if (!cancelled) snap();
        });
      }
    });
    const timer = window.setTimeout(stop, settleMs);
    activeBottomLockCleanup = stop;
  };
  const disposeScrollCtrl = () => {
    cancelBottomLock();
    if (activeScrollCtrl && typeof activeScrollCtrl.destroy === "function") {
      activeScrollCtrl.destroy();
    }
    activeScrollCtrl = null;
    activeOldestSeq = 0;
  };

  /* Eagerly load /ui/chat/chat_store.js for 0ms pre-warmed LRU cache + scroll restore (#2051) */
  let lastPrewarmKey = "";
  const maybePrewarmPinned = (ids) => {
    if (!Array.isArray(ids) || !ids.length) return;
    if (!window.CSGChatStore || typeof window.CSGChatStore.prewarmPinned !== "function") return;
    const key = ids.join(",");
    if (key === lastPrewarmKey) return;
    lastPrewarmKey = key;
    window.CSGChatStore.prewarmPinned(ids, ENV_API_BASE);
  };
  let pendingPrewarmIds = [];
  import("/ui/chat/chat_store.js")
    .then(() => {
      if (pendingPrewarmIds.length) maybePrewarmPinned(pendingPrewarmIds);
    })
    .catch(() => {});

  window.addEventListener("csg:new-conversation", () => {
    activeOpenGen++;
    teardownActiveChat({ preserveDom: false });
    activeConversationId = "";
    activeLastSeq = 0;
    persistActiveConversation("");
    updateConversationBreadcrumb("", "");
    renderChatTimeline(null);
    for (const tab of document.querySelectorAll("#agy-browser-tabstrip .agy-tab")) {
      tab.setAttribute("data-active", "0");
      tab.setAttribute("aria-selected", "false");
    }
  });

  /* In-memory LRU conversation turn cache (max 12 conversations) + AbortController (#1993 item 2, #2012) */
  const CONV_CACHE_MAX = 12;
  const convTurnCache = new Map();
  let activeStreamAbort = null;
  let activeStreamTimeout = null;
  const abortActiveStream = () => {
    if (activeStreamTimeout !== null) {
      window.clearTimeout(activeStreamTimeout);
      activeStreamTimeout = null;
    }
    if (activeStreamAbort) {
      try { activeStreamAbort.abort(); } catch (_) {}
      activeStreamAbort = null;
    }
  };
  const TAB_DOM_CACHE_MAX = 6;
  const tabDomCache = new Map();
  const prefetchInFlight = new Set();
  let hoverPrefetchTimer = null;

  const cacheSetConv = (cid, entry) => {
    if (!cid || !entry) return;
    if (window.CSGChatStore && typeof window.CSGChatStore.set === "function") {
      try { window.CSGChatStore.set(cid, Array.isArray(entry.turns) ? entry.turns : [], entry); } catch (_) {}
    }
    if (convTurnCache.has(cid)) convTurnCache.delete(cid);
    convTurnCache.set(cid, entry);
    while (convTurnCache.size > CONV_CACHE_MAX) {
      const oldestKey = convTurnCache.keys().next().value;
      if (oldestKey !== undefined) convTurnCache.delete(oldestKey);
      else break;
    }
  };
  /* Verbatim Antigravity single-arc progress_activity Material SVG spinner (#2025 item 1) */
  const LOADING_SPINNER_HTML =
    `<div data-csg-loading-spinner="1" class="flex items-center justify-center w-full py-16 text-muted-foreground">` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="animate-spin h-6 w-6 text-muted-foreground"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"/></svg>` +
    `</div>`;

  const ensureActiveTabInStrip = (cid, optTitle = "") => {
    const strip = document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") || document.getElementById("agy-tabstrip-tabs");
    const targetCid = String(cid || "").trim();
    if (!strip || !targetCid) return;
    let matched = false;
    const meta = convMetaCache.get(targetCid) || {};
    const resolvedTitle = String(optTitle || meta.title || "").trim();
    for (const tab of strip.querySelectorAll(".agy-tab")) {
      const tabCid = String(tab.getAttribute("data-conversation-id") || "").trim();
      const match = tabCid === targetCid;
      if (match) {
        matched = true;
        if (resolvedTitle && resolvedTitle !== "Conversation") {
          const titleSpan = tab.querySelector(".agy-tab-title");
          const curTxt = titleSpan ? titleSpan.textContent.trim() : "";
          if (titleSpan && (!curTxt || curTxt === "Conversation" || curTxt === targetCid.slice(0, 8))) {
            titleSpan.textContent = resolvedTitle;
            tab.title = resolvedTitle;
          }
        }
      }
      tab.setAttribute("data-active", match ? "1" : "0");
      tab.setAttribute("aria-selected", match ? "true" : "false");
    }
    /* #agy-browser-tabstrip holds pinned conversations only; never inject unpinned data-pinned="0" tabs */
  };

  const openDevboxConversation = (cid, optTitle = "", optProject = "", opts = {}) => {
    if (!cid) return;
    if (typeof setActiveMainView === "function") setActiveMainView("chat");
    const gen = ++activeOpenGen;
    const chatSlotPre = document.getElementById("csg-slot-chat");
    const isSameSsrChat = Boolean(
      chatSlotPre &&
      chatSlotPre.getAttribute("data-ssr-chat") === "1" &&
      chatSlotPre.getAttribute("data-ssr-conv-id") === cid
    );
    const prevActiveCid = activeConversationId;
    const prevLastSeq = activeLastSeq;
    const prevOldestSeq = activeOldestSeq;
    if (prevActiveCid && prevActiveCid !== cid && chatSlotPre) {
      const prevThread = chatSlotPre.querySelector(".csg-live-chat-thread");
      if (prevThread && prevThread.childNodes.length > 0 && !prevThread.querySelector('[data-csg-loading-spinner="1"]')) {
        const frag = document.createDocumentFragment();
        while (prevThread.firstChild) frag.appendChild(prevThread.firstChild);
        const prevDist = Math.max(0, (chatSlotPre.scrollHeight || 0) - (chatSlotPre.clientHeight || 0) - (chatSlotPre.scrollTop || 0));
        if (tabDomCache.has(prevActiveCid)) tabDomCache.delete(prevActiveCid);
        tabDomCache.set(prevActiveCid, {
          frag,
          scrollTop: chatSlotPre.scrollTop || 0,
          pinnedBottom: prevDist <= 40,
          lastSeq: prevLastSeq,
          oldestSeq: prevOldestSeq,
          hasMore: Boolean(activeScrollCtrl && typeof activeScrollCtrl.hasMore === "function" ? activeScrollCtrl.hasMore() : false),
          statusSummary: activeStatusSummary,
          runningTimersCount: activeRunningTimersCount,
          subagentsRunning: activeSubagentsRunning,
          savedAt: Date.now(),
        });
        while (tabDomCache.size > TAB_DOM_CACHE_MAX) {
          const oldestDomKey = tabDomCache.keys().next().value;
          if (oldestDomKey !== undefined) tabDomCache.delete(oldestDomKey);
          else break;
        }
      }
      /* Wave 179/180: strip orphaned SSR turn wrappers (including [data-testid="chat-thread-turns"]) outside .csg-live-chat-thread */
      if (!isSameSsrChat) {
        for (const ssrWrap of Array.from(chatSlotPre.querySelectorAll('[data-testid="chat-thread-turns"]'))) {
          if (!ssrWrap.closest(".csg-live-chat-thread")) {
            ssrWrap.remove();
          }
        }
        for (const orphan of Array.from(chatSlotPre.querySelectorAll('[data-testid="agent-response"], [data-testid="user-message"], [data-testid="turn-cards-container"]'))) {
          if (!orphan.closest(".csg-live-chat-thread")) {
            const wrap =
              orphan.closest("div.relative.w-full.mx-auto.py-6") ||
              orphan.closest("div.flex.flex-col.gap-0\\.5.w-full.scroll-mt-4") ||
              orphan;
            wrap.remove();
          }
        }
      }
    }
    teardownActiveChat({ preserveDom: isSameSsrChat });
    if (prevActiveCid !== cid) {
      if (pollConversationTail._snapWatermarkBackoff instanceof Map) {
        pollConversationTail._snapWatermarkBackoff.clear();
      }
      pollConversationTail._snapWatermarkKey = "";
      activeOldestSeq = 0;
    }
    activeConversationId = cid;
    activeLastSeq = 0;
    persistActiveConversation(cid);
    if (!opts.fromPopstate) {
      try {
        const curPath = window.location.pathname || "/";
        const targetUrl = "/?c=" + encodeURIComponent(cid);
        if (curPath.startsWith("/plugins") || curPath.startsWith("/automations")) {
          window.history.pushState({ csgView: "chat", cid }, "", targetUrl);
        } else {
          window.history.replaceState({ csgView: "chat", cid }, "", targetUrl);
        }
      } catch (_) {}
    }

    const meta = convMetaCache.get(cid) || {};
    const tabTitle = optTitle || meta.title || document.querySelector(`#agy-browser-tabstrip .agy-tab[data-conversation-id="${CSS.escape(cid)}"] .agy-tab-title`)?.textContent?.trim() || "Conversation";
    const domProj =
      document
        .querySelector(`#sidebar-pane [data-conversation-id="${CSS.escape(cid)}"]`)
        ?.closest("[data-project-name]")
        ?.getAttribute("data-project-name") || "";
    const activeProj = normalizeProjectName(optProject || meta.project || domProj) || "";
    updateConversationBreadcrumb(activeProj, tabTitle);
    if (!activeProj || !meta.title || tabTitle === "Conversation") {
      fetchActiveConversationBreadcrumb(cid, gen);
    }

    ensureActiveTabInStrip(cid, tabTitle);
    trackChatTimeout(() => {
      if (activeConversationId === cid && document.body.dataset.csgDestination === "Conversation" && typeof mountFloatingOverviewCard === "function") {
        mountFloatingOverviewCard(cid);
      }
    }, 0);

    const thread = ensureChatThreadContainer();
    if (!thread) return;
    const chatSlot = document.getElementById("csg-slot-chat");

    /* Wire load-older-messages-button + smart autoscroll + scroll-to-bottom pill (#1962) */
    let loadOlderBtn = thread.querySelector('[data-testid="load-older-messages-button"]');
    const ensureLoadOlderButton = () => {
      if (loadOlderBtn && thread.contains(loadOlderBtn)) return loadOlderBtn;
      loadOlderBtn = document.createElement("button");
      loadOlderBtn.type = "button";
      loadOlderBtn.setAttribute("data-test" + "id", "load-older-messages-button");
      loadOlderBtn.className = "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary mx-auto mb-3 px-3 py-1 rounded-full text-xs opacity-0 pointer-events-none";
      loadOlderBtn.textContent = "Load older messages";
      thread.insertBefore(loadOlderBtn, thread.firstChild);
      return loadOlderBtn;
    };

    const initScrollController = () => {
      if (!chatSlot || !window.CSGChatRenderer || typeof window.CSGChatRenderer.attachConversationScrollController !== "function") return;
      const btn = ensureLoadOlderButton();
      const scrollPill = ensureScrollToBottomPill(chatSlot);
      activeScrollCtrl = window.CSGChatRenderer.attachConversationScrollController(chatSlot, thread, {
        conversationId: cid,
        loadOlderBtn: btn,
        scrollToBottomBtn: scrollPill,
        showPillThreshold: 48,
        maxRenderedTurns: MAX_RENDERED_CHAT_TURNS,
        hasMore: false,
        onTurnsTrimmed: (info) => {
          if (info && info.oldestRemainingSeq > 0) {
            activeOldestSeq = info.oldestRemainingSeq;
          }
        },
        onLoadOlder: async ({ limit, prependTurns, signal }) => {
          if (!activeOldestSeq || gen !== activeOpenGen || cid !== activeConversationId) return { hasMore: false };
          const resp = await fetch(
            `${ENV_API_BASE}/api/conversations/stream?id=${encodeURIComponent(cid)}&limit=${limit || 30}&before_seq=${activeOldestSeq}`,
            { credentials: "include", headers: { Accept: "text/event-stream" }, signal }
          );
          if (!resp.ok || gen !== activeOpenGen || cid !== activeConversationId) return { hasMore: false };
          const nodes = [];
          let nextHasMore = false;
          await readSseStream(resp, (evName, payload) => {
            if (gen !== activeOpenGen || cid !== activeConversationId || !payload) return;
            if (evName === "turn") {
              const seq = Number(payload.seq ?? payload.step_index ?? 0);
              if (seq > 0 && (activeOldestSeq === 0 || seq < activeOldestSeq)) activeOldestSeq = seq;
              const el = window.CSGChatRenderer.renderStreamTurnToElement
                ? window.CSGChatRenderer.renderStreamTurnToElement(payload, { index: nodes.length })
                : null;
              if (el) nodes.push(el);
            } else if (evName === "done") {
              if (typeof payload.has_more === "boolean") nextHasMore = payload.has_more;
              const oSeq = Number(payload.oldest_seq || payload.next_before || 0);
              if (oSeq > 0 && (activeOldestSeq === 0 || oSeq < activeOldestSeq)) activeOldestSeq = oSeq;
            }
          });
          if (gen !== activeOpenGen || cid !== activeConversationId) return { hasMore: false };
          if (nodes.length) {
            prependTurns(nodes);
            renderChatTimeline(thread);
          }
          return { hasMore: nextHasMore && nodes.length > 0 };
        },
      });
      /* Relocate scroll-to-bottom button above composer and keep strictly hidden within 48px of bottom (#2440, #3340) */
      ensureScrollToBottomPill(chatSlot);
    };

    /* Zero-CLS instant 0ms paint from CSGChatStore (or fallback LRU cache) via single DocumentFragment (#1993, #2012, #2051, #2084) */
    const storeHit = gen === activeOpenGen && window.CSGChatStore && typeof window.CSGChatStore.get === "function"
      ? window.CSGChatStore.get(cid)
      : null;
    const cached = storeHit || (gen === activeOpenGen ? convTurnCache.get(cid) : null);
    const collectedTurns = [];
    let turnIdx = 0;
    let initialHasMore = false;
    activeIdleMisses = 0;
    const ssrTurnSel = `[data-test` + `id="user-message"], [data-test` + `id="agent-response"], .csg-msg-user, .csg-msg-assistant, [data-turn-index]`;
    const ssrSameConv = Boolean(
      chatSlot &&
      chatSlot.getAttribute("data-ssr-chat") === "1" &&
      chatSlot.getAttribute("data-ssr-conv-id") === cid &&
      thread.querySelector(ssrTurnSel)
    );
    if (!ssrSameConv) {
      if (chatSlot) {
        chatSlot.removeAttribute("data-ssr-chat");
        chatSlot.removeAttribute("data-ssr-conv-id");
      }
      thread.removeAttribute("data-ssr-chat");
      thread.removeAttribute("data-csg-ssr-hydrated");
      thread.removeAttribute("data-cascade-id");
    }
    const stripOrphanSsrTurns = (slot) => {
      if (!slot) return;
      for (const ssrWrap of Array.from(slot.querySelectorAll('[data-testid="chat-thread-turns"]'))) {
        if (!ssrWrap.closest(".csg-live-chat-thread")) {
          ssrWrap.remove();
        }
      }
      for (const orphan of Array.from(slot.querySelectorAll('[data-testid="agent-response"], [data-testid="user-message"], [data-testid="turn-cards-container"]'))) {
        if (!orphan.closest(".csg-live-chat-thread")) {
          const wrap =
            orphan.closest("div.relative.w-full.mx-auto.py-6") ||
            orphan.closest("div.flex.flex-col.gap-0\\.5.w-full.scroll-mt-4") ||
            orphan;
          wrap.remove();
        }
      }
    };
    thread.setAttribute("data-conversation-id", cid);
    if (ssrSameConv) {
      let maxSeqFromSsrTurns = 0;
      const ssrActiveChat = window.__CSG_SSR_STATE__?.active_chat;
      if (ssrActiveChat && Array.isArray(ssrActiveChat.turns)) {
        for (const t of ssrActiveChat.turns) {
          const s = Number(t?.seq ?? t?.step_index ?? 0);
          if (s > maxSeqFromSsrTurns) maxSeqFromSsrTurns = s;
        }
      }
      for (const el of thread.querySelectorAll("[data-turn-seq], [data-step-index]")) {
        const s = Number(el.getAttribute("data-turn-seq") || el.getAttribute("data-step-index") || 0);
        if (s > maxSeqFromSsrTurns) maxSeqFromSsrTurns = s;
      }
      activeLastSeq = Math.max(
        prevActiveCid === cid ? prevLastSeq : 0,
        Number(ssrActiveChat?.last_seq || 0),
        maxSeqFromSsrTurns
      );
      hydrateSsrThreadInPlace(chatSlot, thread, cid);
      initScrollController();
      scheduleConversationTail();
      return;
    }
    const domHit = !ssrSameConv && tabDomCache.has(cid) ? tabDomCache.get(cid) : null;
    if (domHit && domHit.frag && domHit.frag.childNodes.length > 0) {
      tabDomCache.delete(cid);
      thread.replaceChildren(domHit.frag);
      if (!ssrSameConv) stripOrphanSsrTurns(chatSlot);
      activeOldestSeq = domHit.oldestSeq || 0;
      activeLastSeq = domHit.lastSeq || 0;
      initialHasMore = Boolean(domHit.hasMore);
      if (domHit.statusSummary || domHit.runningTimersCount > 0 || domHit.subagentsRunning > 0) {
        applyIdleStatusSummary(thread, {
          status_summary: domHit.statusSummary || "",
          running_timers_count: domHit.runningTimersCount || 0,
          running_subagents_count: domHit.subagentsRunning || 0,
        });
      }
      const domIsRunning = Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1");
      if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
        window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning: domIsRunning });
      } else {
        ensureChatRendererReady().then((renderer) => {
          if (!renderer || typeof renderer.mergeConsecutiveWorkedRows !== "function") return;
          if (!thread.isConnected || cid !== activeConversationId) return;
          renderer.mergeConsecutiveWorkedRows(thread, {
            isRunning: Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1"),
          });
        });
      }
      initScrollController();
      renderChatTimeline(thread);
      syncChatScrollbarCompensation();
      if (activeScrollCtrl) activeScrollCtrl.setHasMore(initialHasMore, cid);
      if (chatSlot) {
        if (domHit.pinnedBottom) pinChatToBottom(chatSlot, thread);
        else chatSlot.scrollTop = domHit.scrollTop || 0;
      }
      scheduleConversationTail();
      return;
    }
    const validCached = cached && (!cached.cid || String(cached.cid) === String(cid)) ? cached : null;
    if (validCached && gen === activeOpenGen && Array.isArray(validCached.turns) && validCached.turns.length) {
      const paintCachedTurns = () => {
        if (gen !== activeOpenGen || cid !== activeConversationId) return;
        const frag = document.createDocumentFragment();
        collectedTurns.length = 0;
        turnIdx = 0;
        for (const payload of validCached.turns) {
          collectedTurns.push(payload);
          appendStructuredTurn(frag, payload, turnIdx++, true);
        }
        thread.replaceChildren(frag);
        if (!ssrSameConv) stripOrphanSsrTurns(chatSlot);
        if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
          window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, {
            isRunning: Boolean(activeCoordRunning || thread.dataset?.csgRunning === "1"),
          });
        }
        trimActiveThreadDom(thread);
        initScrollController();
        renderChatTimeline(thread);
        syncChatScrollbarCompensation();
        activeOldestSeq = validCached.oldestSeq || validCached.oldest_seq || activeOldestSeq;
        activeLastSeq = Math.max(activeLastSeq, Number(validCached.lastSeq || validCached.last_seq || 0));
        initialHasMore = Boolean(validCached.hasMore ?? validCached.has_more);
        if (activeScrollCtrl) {
          activeScrollCtrl.setHasMore(initialHasMore, cid);
        }
        if (chatSlot && window.CSGChatStore && typeof window.CSGChatStore.restoreScrollState === "function") {
          const restored = window.CSGChatStore.restoreScrollState(cid, chatSlot);
          const dist = Math.max(0, (chatSlot.scrollHeight || 0) - (chatSlot.clientHeight || 0) - (chatSlot.scrollTop || 0));
          if (!restored || dist <= 40) pinChatToBottom(chatSlot, thread);
        } else {
          pinChatToBottom(chatSlot, thread);
        }
      };
      if (window.CSGChatRenderer && typeof window.CSGChatRenderer.renderStreamTurnToElement === "function") {
        paintCachedTurns();
      } else {
        thread.innerHTML = LOADING_SPINNER_HTML;
        if (chatSlot) chatSlot.scrollTop = 0;
        ensureChatRendererReady().then(paintCachedTurns);
      }
    } else {
      thread.innerHTML = LOADING_SPINNER_HTML;
      if (chatSlot) chatSlot.scrollTop = 0;
    }

    const loadSnapshotFallback = async (signal) => {
      if (gen !== activeOpenGen || cid !== activeConversationId) return false;
      try {
        let snap = null;
        try {
          const binUrls = Array.from(new Set([
            ...(ENV_API_BASE ? [`${ENV_API_BASE}/api/thread/snapshot.bin?id=${encodeURIComponent(cid)}`] : []),
            `/api/thread/snapshot.bin?id=${encodeURIComponent(cid)}`
          ]));
          const binMod = window.CSGSnapshotBin || await import("/ui/extracted/snapshot_bin_client.js").catch(() => null);
          if (binMod && typeof binMod.fetchThreadSnapshotBinary === "function") {
            for (const bu of binUrls) {
              if (gen !== activeOpenGen || cid !== activeConversationId) return false;
              const decoded = await binMod.fetchThreadSnapshotBinary(bu, { credentials: "include", signal });
              if (decoded && Array.isArray(decoded.turns) && decoded.turns.length > 0) {
                snap = decoded;
                break;
              }
            }
          }
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
        }
        const snapUrls = snap ? [] : Array.from(new Set([
          `/api/thread/snapshot?id=${encodeURIComponent(cid)}&limit=60`,
          ...(ENV_API_BASE ? [`${ENV_API_BASE}/api/thread/snapshot?id=${encodeURIComponent(cid)}&limit=60`] : [])
        ]));
        for (const u of snapUrls) {
          if (gen !== activeOpenGen || cid !== activeConversationId) return false;
          try {
            const resp = await fetch(u, { credentials: "include", signal });
            if (!resp || !resp.ok) continue;
            const parsed = await resp.json().catch(() => null);
            if (parsed && typeof parsed === "object" && Array.isArray(parsed.turns) && parsed.turns.length > 0) {
              snap = parsed;
              break;
            }
          } catch (err) {
            if (err && err.name === "AbortError") throw err;
          }
        }
        if (!snap || typeof snap !== "object" || gen !== activeOpenGen || cid !== activeConversationId) return false;
        const metaProj = normalizeProjectName(snap.project || snap.project_name || snap.workspace || snap.workspace_uris);
        const metaTitle = String(snap.title || snap.name || "").trim();
        if (metaProj || metaTitle) {
          rememberConvMeta([{ id: cid, title: metaTitle || tabTitle, project: metaProj || activeProj }]);
          updateConversationBreadcrumb(metaProj || activeProj, metaTitle || tabTitle);
        }
        await ensureChatRendererReady();
        if (gen !== activeOpenGen || cid !== activeConversationId) return false;
        const snapTurns = Array.isArray(snap.turns) ? snap.turns : [];
        if (snapTurns.length === 0) return false;
        const frag = document.createDocumentFragment();
        collectedTurns.length = 0;
        turnIdx = 0;
        let snapMaxSeq = Number(snap.last_seq || 0);
        for (const t of snapTurns) {
          const s = Number(t?.seq ?? t?.step_index ?? 0);
          if (s > snapMaxSeq) snapMaxSeq = s;
          collectedTurns.push(t);
          appendStructuredTurn(frag, t, turnIdx++, true);
        }
        const snapSt = String(snap.status || "").toLowerCase();
        const snapIsRunning = snap.is_running === true || snapSt === "running" || snapSt === "streaming";
        if (snapIsRunning) {
          thread.dataset.csgRunning = "1";
          removeChangedFilesCardsFromThread(thread);
        }
        thread.replaceChildren(frag);
        if (!ssrSameConv) stripOrphanSsrTurns(chatSlot);
        if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
          window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning: Boolean(snapIsRunning || activeCoordRunning) });
        }
        trimActiveThreadDom(thread);
        initScrollController();
        renderChatTimeline(thread);
        syncChatScrollbarCompensation();
        if (snapMaxSeq > activeLastSeq) activeLastSeq = snapMaxSeq;
        const oSeq = Number(snap.oldest_seq || 0);
        if (oSeq > 0 && (activeOldestSeq === 0 || oSeq < activeOldestSeq)) activeOldestSeq = oSeq;
        initialHasMore = Boolean(snap.has_more);
        if (snap.status || snap.is_running != null || snap.status_summary || snap.running_timers_count != null || snap.subagents || snap.overview?.status_summary) {
          applyStatusWithHysteresis(snap, !snap.is_running);
        }
        cacheSetConv(cid, {
          turns: collectedTurns.slice(-60),
          oldestSeq: activeOldestSeq,
          lastSeq: activeLastSeq,
          hasMore: initialHasMore
        });
        if (activeScrollCtrl) {
          activeScrollCtrl.setHasMore(initialHasMore, cid);
          if (chatSlot && window.CSGChatStore && typeof window.CSGChatStore.restoreScrollState === "function") {
            const restored = window.CSGChatStore.restoreScrollState(cid, chatSlot);
            const dist = Math.max(0, (chatSlot.scrollHeight || 0) - (chatSlot.clientHeight || 0) - (chatSlot.scrollTop || 0));
            if (!restored || dist <= 40) pinChatToBottom(chatSlot, thread);
          } else if (chatSlot) {
            pinChatToBottom(chatSlot, thread);
          }
        } else if (chatSlot) {
          pinChatToBottom(chatSlot, thread);
        }
        scheduleConversationTail();
        return true;
      } catch (_) {
        return false;
      }
    };

    const runStreamFetch = (attempt) => {
      if (gen !== activeOpenGen || cid !== activeConversationId) return;
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      activeStreamAbort = controller;
      activeStreamTimeout = window.setTimeout(() => {
        activeStreamTimeout = null;
        if (gen !== activeOpenGen || cid !== activeConversationId) return;
        if (controller) {
          try { controller.abort(); } catch (_) {}
        }
      }, 10000);

      const hasSinceSeq = Boolean(cached && activeLastSeq > 0);
      const streamPath = hasSinceSeq
        ? `/api/conversations/stream?id=${encodeURIComponent(cid)}&limit=30&since_seq=${activeLastSeq}`
        : `/api/conversations/stream?id=${encodeURIComponent(cid)}&limit=30`;
      const streamUrls = Array.from(new Set([
        streamPath,
        ...(ENV_API_BASE ? [`${ENV_API_BASE}${streamPath}`] : [])
      ]));

      const initialFrag = !hasSinceSeq ? document.createDocumentFragment() : null;
      const streamedTurns = [];
      let pendingStatusPayload = null;
      let pendingStatusExplicitDone = false;

      const fetchStreamResp = async () => {
        let lastErr = null;
        for (const u of streamUrls) {
          try {
            const r = await fetch(u, {
              credentials: "include",
              headers: { Accept: "text/event-stream" },
              signal: controller ? controller.signal : undefined,
            });
            if (r && r.ok) return r;
            lastErr = new Error(`HTTP ${r ? r.status : 0}`);
          } catch (err) {
            if (err && err.name === "AbortError") throw err;
            lastErr = err;
          }
        }
        throw lastErr || new Error("stream_failed");
      };

      const mergeStatusPayload = (prev, next) => {
        if (!prev) return next;
        const merged = { ...prev, ...next };
        if (!next.focus && prev.focus) merged.focus = prev.focus;
        if (!next.status_message && prev.status_message) merged.status_message = prev.status_message;
        if (!next.tool_summary && prev.tool_summary) merged.tool_summary = prev.tool_summary;
        if (!next.step_started_at_ms && prev.step_started_at_ms) merged.step_started_at_ms = prev.step_started_at_ms;
        if (!next.turn_started_at_ms && prev.turn_started_at_ms) merged.turn_started_at_ms = prev.turn_started_at_ms;
        if (!next.status_summary && prev.status_summary) merged.status_summary = prev.status_summary;
        if (next.running_timers_count == null && prev.running_timers_count != null) merged.running_timers_count = prev.running_timers_count;
        return merged;
      };
      const hasStatusFields = (p) => Boolean(
        p && (p.status || p.is_running != null || p.focus || p.status_message || p.step_started_at_ms || p.status_summary || p.running_timers_count != null)
      );

      fetchStreamResp()
        .then((resp) => {
          if (!resp || !resp.ok) throw new Error(`HTTP ${resp ? resp.status : 0}`);
          if (gen !== activeOpenGen || cid !== activeConversationId) return null;
          return ensureChatRendererReady().then(() => {
            if (gen !== activeOpenGen || cid !== activeConversationId) return null;
            return readSseStream(resp, (evName, payload) => {
              if (gen !== activeOpenGen || cid !== activeConversationId) return;
              if (evName === "turn" && payload) {
                const turnSeq = Number(payload.seq ?? payload.step_index ?? 0);
                if (hasSinceSeq && turnSeq > 0 && turnSeq <= activeLastSeq) return;
                if (initialFrag) {
                  streamedTurns.push(payload);
                  appendStructuredTurn(initialFrag, payload, streamedTurns.length - 1, true);
                } else {
                  collectedTurns.push(payload);
                  appendStructuredTurn(thread, payload, turnIdx++);
                  if (!ssrSameConv) stripOrphanSsrTurns(chatSlot);
                }
                if (hasStatusFields(payload)) pendingStatusPayload = mergeStatusPayload(pendingStatusPayload, payload);
              } else if (evName === "meta" && payload) {
                if (hasStatusFields(payload)) {
                  pendingStatusPayload = mergeStatusPayload(pendingStatusPayload, payload);
                  pendingStatusExplicitDone = false;
                }
                const metaProj = normalizeProjectName(payload.project || payload.project_name || payload.workspace || payload.workspace_uris);
                const metaTitle = String(payload.title || payload.name || "").trim();
                if (metaProj || metaTitle) {
                  rememberConvMeta([{ id: cid, title: metaTitle || tabTitle, project: metaProj || activeProj }]);
                  updateConversationBreadcrumb(metaProj || activeProj, metaTitle || tabTitle);
                }
              } else if (evName === "done" && payload) {
                if (hasStatusFields(payload)) {
                  pendingStatusPayload = mergeStatusPayload(pendingStatusPayload, payload);
                  pendingStatusExplicitDone = true;
                }
                if (typeof payload.has_more === "boolean") initialHasMore = payload.has_more;
                const oSeq = Number(payload.oldest_seq || payload.next_before || 0);
                if (oSeq > 0 && (activeOldestSeq === 0 || oSeq < activeOldestSeq)) activeOldestSeq = oSeq;
              }
            });
          });
        })
        .then(() => {
          if (activeStreamAbort === controller) {
            if (activeStreamTimeout !== null) {
              window.clearTimeout(activeStreamTimeout);
              activeStreamTimeout = null;
            }
            activeStreamAbort = null;
          }
          if (gen !== activeOpenGen || cid !== activeConversationId) return;
          if (initialFrag) {
            if (initialFrag.childNodes.length > 0) {
              collectedTurns.length = 0;
              for (const t of streamedTurns) collectedTurns.push(t);
              turnIdx = streamedTurns.length;
              thread.replaceChildren(initialFrag);
              if (!ssrSameConv) stripOrphanSsrTurns(chatSlot);
              const pendingSt = String(pendingStatusPayload?.status || "").toLowerCase();
              const streamIsRunning = Boolean(
                activeCoordRunning ||
                thread.dataset?.csgRunning === "1" ||
                pendingStatusPayload?.is_running === true ||
                pendingSt === "running" ||
                pendingSt === "streaming"
              );
              if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
                window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning: streamIsRunning });
              }
              trimActiveThreadDom(thread);
              initScrollController();
              renderChatTimeline(thread);
              syncChatScrollbarCompensation();
            } else {
              return loadSnapshotFallback(controller ? controller.signal : undefined).then((loaded) => {
                if (!loaded) {
                  const spinner = thread.querySelector('[data-csg-loading-spinner="1"]');
                  if (spinner) spinner.remove();
                }
              });
            }
          } else {
            const spinner = thread.querySelector('[data-csg-loading-spinner="1"]');
            if (spinner) spinner.remove();
          }
          if (pendingStatusPayload) {
            applyStatusWithHysteresis(pendingStatusPayload, pendingStatusExplicitDone);
          }
          if (collectedTurns.length) {
            cacheSetConv(cid, {
              turns: collectedTurns.slice(-60),
              oldestSeq: activeOldestSeq,
              lastSeq: activeLastSeq,
              hasMore: initialHasMore,
            });
          }
          if (activeScrollCtrl) {
            activeScrollCtrl.setHasMore(initialHasMore, cid);
            if (!cached) {
              if (chatSlot && window.CSGChatStore && typeof window.CSGChatStore.restoreScrollState === "function") {
                const restored = window.CSGChatStore.restoreScrollState(cid, chatSlot);
                const dist = Math.max(0, (chatSlot.scrollHeight || 0) - (chatSlot.clientHeight || 0) - (chatSlot.scrollTop || 0));
                if (!restored || dist <= 40) pinChatToBottom(chatSlot, thread);
              } else {
                pinChatToBottom(chatSlot, thread);
              }
            }
          } else if (chatSlot && !cached) {
            pinChatToBottom(chatSlot, thread);
          }
          scheduleConversationTail();
        })
        .catch(() => {
          if (activeStreamAbort === controller) {
            if (activeStreamTimeout !== null) {
              window.clearTimeout(activeStreamTimeout);
              activeStreamTimeout = null;
            }
            activeStreamAbort = null;
          }
          if (gen !== activeOpenGen || cid !== activeConversationId) return;
          if (!hasSinceSeq && attempt === 0) {
            const fbCtrl = trackChatAbort(typeof AbortController === "function" ? new AbortController() : null);
            loadSnapshotFallback(fbCtrl ? fbCtrl.signal : undefined)
              .then((loaded) => {
                if (loaded || gen !== activeOpenGen || cid !== activeConversationId) return;
                trackChatTimeout(() => runStreamFetch(attempt + 1), 800);
              })
              .finally(() => releaseChatAbort(fbCtrl));
            return;
          }
          const retryDelays = [800, 2000];
          if (attempt < retryDelays.length) {
            trackChatTimeout(() => runStreamFetch(attempt + 1), retryDelays[attempt]);
            return;
          }
          const spinner = thread.querySelector('[data-csg-loading-spinner="1"]');
          if (spinner) spinner.remove();
        });
    };
    if (!cached || activeLastSeq <= 0) {
      const snapCtrl = trackChatAbort(typeof AbortController === "function" ? new AbortController() : null);
      loadSnapshotFallback(snapCtrl ? snapCtrl.signal : undefined)
        .then((loaded) => {
          if (loaded || gen !== activeOpenGen || cid !== activeConversationId) return;
          runStreamFetch(0);
        })
        .finally(() => releaseChatAbort(snapCtrl));
    } else {
      runStreamFetch(0);
    }
  };

  const sendPrompt = async () => {
    const prompt = document.getElementById("csg-shell-prompt");
    if (!prompt) return;
    const text = String(prompt.value ?? prompt.textContent ?? "").trim();
    const attsSnapshot = pendingAttachments.splice(0, pendingAttachments.length);
    renderComposerAttachments();
    if (!text && !attsSnapshot.length) {
      prompt.focus();
      return;
    }

    /* Wave 32e (#2023): bare "/goal" clears active goal; "/goal <text>" creates/updates goal live */
    if (text === "/goal" && !attsSnapshot.length) {
      if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = "";
      else prompt.textContent = "";
      prompt.dispatchEvent(new Event("input", { bubbles: true }));
      const thread = ensureChatThreadContainer();
      const note = document.createElement("div");
      note.className = "px-2 py-1.5 text-xs text-muted-foreground select-none";
      note.textContent = "Clearing goal...";
      if (thread) {
        thread.appendChild(note);
        const chatSlot = document.getElementById("csg-slot-chat");
        if (chatSlot) chatSlot.scrollTop = chatSlot.scrollHeight;
      }
      try {
        const resp = await fetch(`${ENV_API_BASE}/api/goals/cancel`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversation_id: activeConversationId || undefined }),
        });
        const data = await resp.json().catch(() => null);
        const cleared = Boolean(data && data.cleared);
        note.textContent = cleared ? "Goal cleared" : (data?.message || "No active goal");
        if (activeConversationId) mountFloatingOverviewCard(activeConversationId);
        if (window.CSGAutomations && typeof window.CSGAutomations.refreshGoalsAndSchedules === "function") {
          window.CSGAutomations.refreshGoalsAndSchedules().catch(() => {});
        }
        window.dispatchEvent(new CustomEvent("csg:goals-updated", { detail: { conversation_id: activeConversationId, cleared } }));
      } catch (_) {
        note.textContent = "No active goal";
      }
      return;
    }
    const goalMatch = text.match(/^\/goal\s+(.+)$/i);
    if (goalMatch && goalMatch[1]) {
      const goalTitle = goalMatch[1].trim();
      if (goalTitle) {
        fetch(`${ENV_API_BASE}/api/goals`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: goalTitle, conversation_id: activeConversationId || undefined }),
        })
          .then(() => {
            if (activeConversationId) mountFloatingOverviewCard(activeConversationId);
            if (window.CSGAutomations && typeof window.CSGAutomations.refreshGoalsAndSchedules === "function") {
              window.CSGAutomations.refreshGoalsAndSchedules().catch(() => {});
            }
            window.dispatchEvent(new CustomEvent("csg:goals-updated", { detail: { conversation_id: activeConversationId, title: goalTitle } }));
          })
          .catch(() => {});
      }
    }

    const sendNowToBackend = async (msgText, msgAttachments) => {
      const thread = ensureChatThreadContainer();
      const userBubble = appendChatTurn(thread, "user", msgText || "(attached files)");
      if (userBubble && msgAttachments.length) {
        const attWrap = document.createElement("div");
        attWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;";
        for (const att of msgAttachments) {
          if (att.dataUrl && att.mime.startsWith("image/")) {
            const img = document.createElement("img");
            img.src = att.dataUrl;
            img.alt = att.filename;
            img.className = "csg-att-thumb";
            img.style.cssText = "max-height:180px;border-radius:10px;display:block;";
            attWrap.appendChild(img);
          } else {
            const chip = document.createElement("span");
            chip.className = "csg-att-chip";
            chip.textContent = att.filename;
            chip.style.cssText = "padding:3px 8px;border-radius:6px;background:rgba(255,255,255,0.08);font-size:12px;";
            attWrap.appendChild(chip);
          }
        }
        userBubble.appendChild(attWrap);
      }
      const assistantBubble = appendChatTurn(thread, "assistant", "");
      if (assistantBubble) assistantBubble.style.display = "none";

      const convList = document.getElementById("csg-conversations-list");
      if (convList && !activeConversationId) {
        const emptyEl = convList.querySelector('[data-empty-section="conversations"]');
        if (emptyEl) emptyEl.remove();
        const row = document.createElement("button");
        row.type = "button";
        row.className = "csg-conv-row w-full text-left truncate";
        row.setAttribute("data-testid", "conversation-row-sidebar");
        row.setAttribute("data-selected", "true");
        for (const el of convList.querySelectorAll('[data-testid="conversation-row-sidebar"]')) {
          el.removeAttribute("data-selected");
        }
        row.addEventListener("click", () => {
          for (const el of convList.querySelectorAll('[data-testid="conversation-row-sidebar"]')) {
            el.removeAttribute("data-selected");
          }
          row.setAttribute("data-selected", "true");
        });
        row.textContent = (msgText || msgAttachments[0]?.filename || "Attachment").slice(0, 40);
        convList.prepend(row);
      }

      const uploadedAttachments = msgAttachments.length
        ? await uploadPendingAttachments(msgAttachments, activeConversationId)
        : [];
      window.dispatchEvent(new CustomEvent("csg:prompt-submit", { detail: { text: msgText, conversationId: activeConversationId, attachments: uploadedAttachments } }));

      let accum = "";
      let usedFallback = false;
      let injectedToDevbox = false;
      if (!shouldTryBackendStream()) {
        if (assistantBubble) {
          usedFallback = true;
          assistantBubble.style.display = "";
          streamViaPuter(msgText, assistantBubble);
        }
        return;
      }
      const streamUrl = `${ENV_API_BASE}/api/messages/stream`;
      const connectAbort = typeof AbortController === "function" ? new AbortController() : null;
      const connectTimer = connectAbort
        ? window.setTimeout(() => { try { connectAbort.abort(); } catch (_) {} }, 1500)
        : null;
      fetch(streamUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        signal: connectAbort ? connectAbort.signal : undefined,
        body: JSON.stringify({
          conversation_id: activeConversationId || undefined,
          text: msgText,
          attachments: uploadedAttachments.length ? uploadedAttachments : undefined,
        }),
      })
        .then((resp) => {
          if (connectTimer !== null) window.clearTimeout(connectTimer);
          const ctype = String(resp.headers?.get?.("content-type") || "").toLowerCase();
          if (!resp.ok || !ctype.includes("text/event-stream")) {
            throw new Error(`HTTP ${resp.status} non-sse`);
          }
          return readSseStream(resp, (evName, payload) => {
            if (!assistantBubble || usedFallback) return;
            if (evName === "injected") {
              injectedToDevbox = true;
              if (payload?.conversation_id) {
                activeConversationId = payload.conversation_id;
                persistActiveConversation(activeConversationId);
              }
              if (assistantBubble && !accum) assistantBubble.remove();
              updateChatStatusPill("running");
              scheduleConversationTail();
              return;
            }
            if (evName === "fallback") {
              if (injectedToDevbox) return;
              usedFallback = true;
              assistantBubble.style.display = "";
              streamViaPuter(msgText, assistantBubble);
              return;
            }
            if (evName === "thinking") {
              updateChatStatusPill("running", {
                focus: payload?.focus || "Thinking",
                statusMessage: payload?.status_message || "",
                stepStartedAtMs: Number(payload?.step_started_at_ms || 0) || Date.now(),
              });
            } else if (evName === "tool") {
              const toolSummary = String(payload?.toolSummary || payload?.tool_summary || "").trim();
              const label = resolveLiveStatusLabel({
                focus: payload?.focus || "",
                statusMessage: payload?.status_message || "",
                toolSummary: toolSummary || payload?.tool || payload?.rpc || "",
              });
              const isGeneric = /^working$/i.test(String(label).trim());
              updateChatStatusPill(
                "running",
                isGeneric
                  ? { focus: "Working" }
                  : { focus: label, stepStartedAtMs: Number(payload?.step_started_at_ms || 0) || Date.now() }
              );
            } else if (evName === "delta") {
              assistantBubble.style.display = "";
              const chunk = typeof payload === "string" ? payload : (payload?.text || payload?.delta || "");
              accum += chunk;
              assistantBubble.innerHTML = renderMarkdownFallback(accum);
            } else if (evName === "done") {
              if (payload?.conversation_id) {
                activeConversationId = payload.conversation_id;
                persistActiveConversation(activeConversationId);
              }
              if (!accum && !usedFallback && !injectedToDevbox) {
                usedFallback = true;
                assistantBubble.style.display = "";
                streamViaPuter(msgText, assistantBubble);
              }
            } else if (evName === "error") {
              assistantBubble.style.display = "";
              assistantBubble.innerHTML = `<div class="csg-inline-error-banner w-full box-border rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error flex items-start gap-2.5" role="alert">${escapeChatHtml(payload?.error || "Stream error")}</div>`;
            }
            const chatSlot = document.getElementById("csg-slot-chat");
            if (chatSlot) {
              const dist = Math.max(0, (chatSlot.scrollHeight || 0) - (chatSlot.clientHeight || 0) - (chatSlot.scrollTop || 0));
              if (dist <= 120) chatSlot.scrollTop = chatSlot.scrollHeight;
            }
          });
        })
        .catch(() => {
          if (connectTimer !== null) window.clearTimeout(connectTimer);
          if (assistantBubble && !accum && !usedFallback && !injectedToDevbox) {
            usedFallback = true;
            assistantBubble.style.display = "";
            streamViaPuter(msgText, assistantBubble);
          }
        });
    };

    if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = "";
    else prompt.textContent = "";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));

    /* Wave 51b (#2790): when agent is actively running, queue into real Queued Messages card above #agent-input-box */
    if (activeCoordRunning && window.CSGQueuedMessages && typeof window.CSGQueuedMessages.enqueue === "function") {
      window.CSGQueuedMessages.enqueue({
        conversationId: activeConversationId || "default",
        text,
        attachments: attsSnapshot,
        sendFn: (item) => sendNowToBackend(item.text, item.attachments || []),
      });
      return;
    }

    await sendNowToBackend(text, attsSnapshot);
  };

  window.addEventListener("csg:open-conversation", (ev) => {
    const cid = ev?.detail?.conversationId || ev?.detail?.id || ev?.detail?.conversation_id || "";
    const title = ev?.detail?.title || ev?.detail?.name || "";
    const project = ev?.detail?.project || ev?.detail?.project_id || "";
    if (cid) openDevboxConversation(cid, title, project);
  });

  let resumedInitialConv = false;
  const parseShellRoute = (pathname, search) => {
    const p = String(pathname || window.location.pathname || "/").replace(/\/+$/, "") || "/";
    if (p === "/plugins" || p.startsWith("/plugins/") || p === "/customizations" || p.startsWith("/customizations/")) {
      const prefix = p.startsWith("/customizations") ? "/customizations" : "/plugins";
      const rawSlug = p.length > prefix.length ? p.slice(prefix.length + 1) : "";
      let slug = rawSlug;
      try { slug = decodeURIComponent(rawSlug); } catch (_) {}
      return { view: "plugins", slug: slug === "installed" ? "" : slug.trim(), cid: "" };
    }
    if (p === "/mcp" || p.startsWith("/mcp/")) {
      const rawSlug = p.length > 4 ? p.slice(5) : "";
      let slug = rawSlug;
      try { slug = decodeURIComponent(rawSlug); } catch (_) {}
      return { view: "mcp", slug: slug.trim(), cid: "" };
    }
    if (p === "/automations" || p.startsWith("/automations/")) {
      return { view: "automations", slug: "", cid: "" };
    }
    if (p.startsWith("/c/")) {
      let cid = p.slice(3);
      try { cid = decodeURIComponent(cid); } catch (_) {}
      return { view: "chat", slug: "", cid: cid.trim() };
    }
    try {
      const qs = new URLSearchParams(search != null ? search : window.location.search);
      const explicitNew = qs.get("new") === "1";
      const cid = explicitNew ? "" : String(qs.get("c") || "").trim();
      if (cid) return { view: "chat", slug: "", cid, explicitNew: false };
      return { view: "home", slug: "", cid: "", explicitNew };
    } catch (_) {}
    return { view: "home", slug: "", cid: "", explicitNew: false };
  };

  const syncUrlForView = (view, opts = {}) => {
    if (opts && opts.fromPopstate) return;
    try {
      if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return;
      let nextUrl = opts && opts.explicitNew ? "/?new=1" : "/";
      if (view === "plugins") {
        const slug = String(opts?.slug || "").trim();
        nextUrl = slug ? `/plugins/${encodeURIComponent(slug)}` : "/plugins";
      } else if (view === "mcp") {
        const slug = String(opts?.slug || "").trim();
        nextUrl = slug ? `/mcp/${encodeURIComponent(slug)}` : "/mcp";
      } else if (view === "automations") {
        nextUrl = "/automations";
      } else if (view === "chat") {
        const cid = String(opts?.cid || activeConversationId || "").trim();
        nextUrl = cid ? `/?c=${encodeURIComponent(cid)}` : "/";
      }
      const curUrl = `${window.location.pathname}${window.location.search}`;
      if (curUrl === nextUrl) return;
      const state = { csgView: view, slug: opts?.slug || "", cid: opts?.cid || "" };
      if (opts && opts.replace) {
        window.history.replaceState(state, "", nextUrl);
      } else {
        window.history.pushState(state, "", nextUrl);
      }
    } catch (_) {}
  };

  const maybeResumeActiveConversation = () => {
    if (resumedInitialConv || activeConversationId) return;
    const route = parseShellRoute();
    const curDest = document.body.dataset.csgDestination;
    if (route.explicitNew || route.view === "plugins" || route.view === "automations" || curDest === "Plugins" || curDest === "Automations") {
      resumedInitialConv = true;
      return;
    }
    const ssr = window.__CSG_SSR_STATE__;
    let targetId = String(route.cid || "").trim();
    if (!targetId && ssr && ssr.activeConversationId) {
      targetId = String(ssr.activeConversationId).trim();
    }
    if (!targetId) targetId = readLastConvCookie();
    if (!targetId) {
      try { targetId = String(window.localStorage.getItem("csg_active_conversation_id") || "").trim(); } catch (_) {}
    }
    if (!targetId) {
      const firstSsrPinned = Array.isArray(ssr?.pinned) && ssr.pinned[0] ? (ssr.pinned[0].conversation_id || ssr.pinned[0].id || "") : "";
      const firstDomPinned = document.querySelector("#agy-browser-tabstrip .agy-tab[data-conversation-id]")?.getAttribute("data-conversation-id") || "";
      targetId = String(firstSsrPinned || firstDomPinned || "").trim();
    }
    if (!targetId && Array.isArray(window.csgSyncedConversations) && window.csgSyncedConversations[0]) {
      targetId = String(window.csgSyncedConversations[0].id || window.csgSyncedConversations[0].conversation_id || "").trim();
    }
    if (targetId) {
      resumedInitialConv = true;
      persistActiveConversation(targetId);
      openDevboxConversation(targetId);
    }
  };
  window.addEventListener("csg:remote-hydrated", () => maybeResumeActiveConversation());
  window.addEventListener("csg:pinned-tabs-updated", () => maybeResumeActiveConversation());
  window.addEventListener("csg:sidebar-set-data", () => maybeResumeActiveConversation());
  if (window.csgRemoteHub?.getState?.()?.hydrated) {
    maybeResumeActiveConversation();
  }

  const sendBtn = document.getElementById("csg-shell-send");
  if (sendBtn) sendBtn.addEventListener("click", sendPrompt);
  const promptEl = document.getElementById("csg-shell-prompt");
  syncSendBtnEmptyState = () => {
    if (!sendBtn || !promptEl) return;
    const isRunningNow =
      sendBtn.getAttribute("data-running") === "true" ||
      sendBtn.classList.contains("is-running") ||
      sendBtn.getAttribute("aria-label") === "Stop" ||
      sendBtn.getAttribute("data-testid") === "send-button-loading";
    if (typeof promptEl.value !== "string") {
      const hasChip = Boolean(promptEl.querySelector && promptEl.querySelector("[data-slash-chip], [data-mention-chip], [data-csg-chip]"));
      const rawPromptText = String(promptEl.textContent ?? "").replace(/[\u200B\r\n]/g, "");
      const brCount = promptEl.querySelectorAll ? promptEl.querySelectorAll("br").length : 0;
      if (!hasChip && rawPromptText === "" && brCount <= 1) {
        if (promptEl.innerHTML !== "") promptEl.innerHTML = "";
        promptEl.setAttribute("data-empty", "1");
      } else {
        promptEl.removeAttribute("data-empty");
      }
    }
    const hasText = String(promptEl.value ?? promptEl.textContent ?? "").trim().length > 0 || pendingAttachments.length > 0;
    if (isRunningNow) {
      sendBtn.removeAttribute("data-empty");
      sendBtn.disabled = false;
      sendBtn.removeAttribute("aria-disabled");
    } else {
      sendBtn.setAttribute("data-empty", hasText ? "0" : "1");
      sendBtn.disabled = !hasText;
      if (hasText) {
        sendBtn.removeAttribute("aria-disabled");
      } else {
        sendBtn.setAttribute("aria-disabled", "true");
      }
    }
    sendBtn.style.removeProperty("background");
    sendBtn.style.removeProperty("background-color");
    sendBtn.style.removeProperty("color");
    /* Batch auto-grow measurement inside rAF to avoid forced sync reflow per keystroke (#1735) */
    schedulePromptAutoGrow();
  };
  let promptAutoGrowRaf = 0;
  let lastPromptGrowH = "";
  const schedulePromptAutoGrow = () => {
    if (promptAutoGrowRaf || !promptEl) return;
    const run = () => {
      promptAutoGrowRaf = 0;
      if (!promptEl.isConnected) return;
      promptEl.style.height = "auto";
      const sh = promptEl.scrollHeight || 40;
      const csMax = typeof window !== "undefined" && typeof window.getComputedStyle === "function"
        ? parseFloat(window.getComputedStyle(promptEl).maxHeight)
        : NaN;
      const maxH = Number.isFinite(csMax) && csMax > 0 ? csMax : 200;
      const nextH = `${Math.min(maxH, Math.max(40, sh))}px`;
      if (nextH !== lastPromptGrowH) {
        lastPromptGrowH = nextH;
      }
      promptEl.style.height = nextH;
      promptEl.style.overflowY = sh > maxH ? "auto" : "hidden";
    };
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      promptAutoGrowRaf = window.requestAnimationFrame(run);
    } else {
      run();
    }
  };
  syncSendBtnEmptyState();
  if (composerBoxEl && promptEl) {
    composerBoxEl.addEventListener("click", (ev) => {
      if (ev.target && ev.target.closest("button, a, input, textarea, select, [tabindex], [role='button'], [role='menuitem'], [role='tab'], [role='switch'], [role='checkbox'], [role='option'], [role='menu'], [role='listbox']")) return;
      promptEl.focus();
    });
  }
  if (promptEl) {
    promptEl.addEventListener("input", syncSendBtnEmptyState, { passive: true });
    promptEl.addEventListener("keydown", (ev) => {
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === "Enter" && !ev.shiftKey) {
        const cur = String(promptEl.value ?? promptEl.textContent ?? "").trim();
        if (cur === "/goal") {
          if (window.csgComposerPalette && typeof window.csgComposerPalette.close === "function") {
            window.csgComposerPalette.close();
          }
          ev.preventDefault();
          ev.stopImmediatePropagation();
          sendPrompt();
        }
      }
    }, true);
    promptEl.addEventListener("keydown", (ev) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === "Enter" && !ev.shiftKey) {
        if (window.csgComposerPalette && typeof window.csgComposerPalette.isMenuOpen === "function" && window.csgComposerPalette.isMenuOpen()) {
          return;
        }
        ev.preventDefault();
        sendPrompt();
      }
    });

    /* Wave 32f (#2025 item 2, #3072): Type-anywhere auto-focus into #csg-shell-prompt
       Only for printable non-Space characters when focus is on body or non-interactive canvas */
    document.addEventListener("keydown", (ev) => {
      if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229 || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (!ev.key || ev.key.length !== 1 || ev.key === " ") return;
      const dest = document.body.dataset.csgDestination || "NewRun";
      if (dest !== "Conversation" && dest !== "NewRun") return;
      const t = ev.target;
      const ae = document.activeElement;
      const INTERACTIVE_SEL = 'button, a, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="option"], [role="combobox"], [role="listbox"], input, textarea, select, [tabindex], [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], summary, label';
      const isInteractiveOrAux = (el) => {
        if (!el || el.nodeType !== 1) return false;
        if (el.closest("#csg-slot-aux, #aux-side-panel")) return true;
        return Boolean(el.matches(INTERACTIVE_SEL) || el.closest(INTERACTIVE_SEL));
      };
      if (isInteractiveOrAux(t) || isInteractiveOrAux(ae)) return;
      if (ae && ae !== document.body && ae !== document.documentElement) return;
      const openOverlays = document.querySelectorAll('#csg-settings-dialog:not(.hidden), [role="dialog"]:not(.hidden), [role="menu"]:not(.hidden)');
      for (const ov of openOverlays) {
        if (isElementVisibleInLayout(ov)) return;
      }
      if (!promptEl || !isElementVisibleInLayout(promptEl)) return;
      ev.preventDefault();
      promptEl.focus();
      if ("value" in promptEl && promptEl.tagName !== "DIV") {
        const cur = String(promptEl.value || "");
        promptEl.value = cur + ev.key;
        if (typeof promptEl.setSelectionRange === "function") {
          const end = promptEl.value.length;
          promptEl.setSelectionRange(end, end);
        }
      } else {
        promptEl.textContent = String(promptEl.textContent || "") + ev.key;
        try {
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(promptEl);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        } catch (_) {}
      }
      promptEl.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  /* 8. Remote Host Picker, SSH Hosts, holyWisp Environments, Plugins & Skills, Pinned Tabs, Aux Tabs (#1535)
     Real Antigravity 16x16 Material Symbols (monitor, computer/SSH, cloud, check, shield_lock, plugins) */
  const TRUST_ICONS = {
    chrome: '<svg xmlns="http://www.w3.org/2000/svg" data-chrome-icon="/brand/svg/chrome-product-icon.svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/></svg>',
    monitor: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
    computer: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
    cloud: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M260-160q-91 0-155.5-63T40-377q0-78 47-139t123-78q25-92 100-149t170-57q117 0 198.5 81.5T760-520q69 8 114.5 59.5T920-340q0 75-52.5 127.5T740-160H260Zm0-80h480q42 0 71-29t29-71q0-42-29-71t-71-29h-60v-80q0-83-58.5-141.5T480-720q-83 0-141.5 58.5T280-520h-20q-58 0-99 41t-41 99q0 58 41 99t99 41Z"/></svg>',
    shield_lock: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>',
    plugins: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Z"></path></svg>',
    check: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path></svg>',
    chrome14: '<svg xmlns="http://www.w3.org/2000/svg" data-chrome-icon="/brand/svg/chrome-product-icon.svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/></svg>',
  };

  const isRealHostId = (val) => {
    const h = String(val || "").trim();
    return Boolean(h && h !== "local" && h !== "browser" && h !== "edge");
  };

  const shouldUseCustomFooter = () => {
    try {
      return Boolean(window.CSGVdomApplier?.shouldUseCustom?.("footer"));
    } catch (_) {
      return false;
    }
  };

  const loadOrCreateDeviceIdentity = () => {
    const idKey = "csg.device.id.v1";
    const fpKey = "csg.device.fp.v1";
    let deviceId = "";
    let fingerprintHex = "";
    try {
      deviceId = String(window.localStorage.getItem(idKey) || "").trim();
      fingerprintHex = String(window.localStorage.getItem(fpKey) || "").trim();
    } catch (_) {}
    if (!deviceId) {
      try {
        if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
          deviceId = `dev-${crypto.randomUUID().slice(0, 12)}`;
        } else if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
          const bytes = new Uint8Array(6);
          crypto.getRandomValues(bytes);
          deviceId = `dev-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
        }
      } catch (_) {}
      if (!deviceId) deviceId = `dev-${Date.now().toString(36)}`;
      try { window.localStorage.setItem(idKey, deviceId); } catch (_) {}
    }
    if (!fingerprintHex) {
      try {
        if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
          const bytes = new Uint8Array(8);
          crypto.getRandomValues(bytes);
          fingerprintHex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        }
      } catch (_) {}
      if (fingerprintHex) {
        try { window.localStorage.setItem(fpKey, fingerprintHex); } catch (_) {}
      }
    }
    return { deviceId, fingerprintHex };
  };
  const initialDeviceIdentity = loadOrCreateDeviceIdentity();

  const remoteState = {
    trustState: "UNPAIRED",
    deviceId: initialDeviceIdentity.deviceId,
    fingerprintHex: initialDeviceIdentity.fingerprintHex,
    selectedHost: "browser",
    selectedSessionId: "",
    connected: false,
    syncState: "ready",
    sshHosts: [],
    syncSessions: [],
    cloudEnvs: [],
    skills: [],
  };

  const JAIL_SHIELD_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
    '<path d="M480-80q-139-35-229.5-159.5T160-516v-244l320-120 320 120v244q0 152-90.5 276.5T480-80Zm0-84q104-33 172-132t68-220v-189l-240-90-240 90v189q0 121 68 220t172 132Z"/>' +
    "</svg>";
  const JAIL_SHIELD_OFF_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
    '<path d="M770-264 726-308q27-46 40.5-98.5T780-516v-189l-300-112-136 51-45-45 181-68 360 135v228q0 69-18.5 133.5T770-264Zm44 208L650-220q-39 38-82 65.5T480-100q-130-35-215-152.5T180-516v-154L76-774l42-42 738 738-42 42ZM480-164q36-11 68-29t60-44L240-605v89q0 121 68 220t172 132Z"/>' +
    "</svg>";
  const JAIL_SHIELD_PLUS_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
    '<path d="M480-80q-139-35-229.5-159.5T160-516v-244l320-120 320 120v244q0 152-90.5 276.5T480-80Zm0-84q104-33 172-132t68-220v-189l-240-90-240 90v189q0 121 68 220t172 132Zm-30-196h60v-110h110v-60H510v-110h-60v110H340v60h110v110Z"/>' +
    "</svg>";
  const JAIL_SEARCH_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;color:rgb(135,136,143);">' +
    '<path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/>' +
    "</svg>";
  const JAIL_SETTINGS_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;">' +
    '<path d="M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z"/>' +
    "</svg>";

  const ensureJailPickerStyles = () => {
    if (document.getElementById("csg-jail-picker-style")) return;
    const style = document.createElement("style");
    style.id = "csg-jail-picker-style";
    style.textContent =
      ".csg-jail-picker-row .csg-jail-settings-btn{opacity:0;transition:opacity 120ms ease;color:rgb(135,136,143);border:0;background:transparent;padding:0;margin:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;}" +
      ".csg-jail-picker-row:hover .csg-jail-settings-btn,.csg-jail-picker-row:focus-within .csg-jail-settings-btn,.csg-jail-picker-row:focus-visible .csg-jail-settings-btn{opacity:1;}" +
      ".csg-jail-picker-row .csg-jail-settings-btn:hover{color:rgb(255,255,255);}" +
      ".csg-jail-picker-list{scrollbar-width:none;-ms-overflow-style:none;}" +
      ".csg-jail-picker-list::-webkit-scrollbar{display:none;}" +
      '[data-testid="jail-selector-search"] input,[data-testid="jail-selector-search"] input:focus,[data-testid="jail-selector-search"] input:focus-visible{border:0 !important;outline:none !important;outline-offset:0 !important;box-shadow:none !important;background:transparent !important;}';
    document.head.appendChild(style);
  };

  const firejailState = {
    mode: "browser",
    jail: "",
    jails: [],
    fetched: false,
  };

  const getActiveHostId = () => {
    const mode = String(firejailState.mode || "browser");
    if (mode === "browser") return "browser";
    if (mode === "host" || mode === "firejail-host") return "local";
    const h = String(remoteState.selectedHost || "").trim();
    return isRealHostId(h) ? h : "browser";
  };

  const getActiveJailName = () => {
    const mode = String(firejailState.mode || "browser");
    if (mode !== "firejail-host" && mode !== "firejail-remote") return "";
    return String(firejailState.jail || "").trim();
  };

  const isDesktopAppMode = () => {
    try {
      if (document.body && document.body.dataset) {
        if (document.body.dataset.csgDesktopApp === "1") return true;
        if (document.body.dataset.csgBrowserMode === "1") return false;
      }
      const w = window;
      const ua = String((navigator && navigator.userAgent) || "");
      return Boolean(
        w.__CSG_IS_DESKTOP__ === true ||
          w.csgDesktop === true ||
          w.agyBridge ||
          w.electronAPI ||
          (w.chrome && w.chrome.webview) ||
          (w.webkit && w.webkit.messageHandlers && w.webkit.messageHandlers.csg) ||
          (typeof process !== "undefined" && process && process.versions && process.versions.electron) ||
          /Electron|DarkmatterDesktop|CantSeeGravity/i.test(ua)
      );
    } catch (_) {
      return false;
    }
  };

  const formatCombinedTargetLabel = (mode, host, jail) => {
    const m = String(mode || "browser").trim().toLowerCase();
    const h = String(host || "").trim();
    const hasReal = isRealHostId(h);
    if (m === "firejail-host") return jail ? `JAIL: ${jail}` : "JAIL: none";
    if (m === "firejail-remote") {
      if (jail) return hasReal ? `JAIL: ${jail} (${h})` : `JAIL: ${jail}`;
      return hasReal ? `SSH: ${h}` : "Browser";
    }
    if (m === "host" || h === "local") return isDesktopAppMode() ? "This Computer" : "Browser";
    if (m === "remote" && hasReal) return `SSH: ${h}`;
    return "Browser";
  };

  const normalizeSyncSessionEntry = (entry) => {
    if (!entry || typeof entry !== "object") return null;
    const id = String(entry.id || entry.sessionId || "").trim();
    if (!id || id === "browser") return null;
    const rawKind = String(entry.kind || entry.type || "sync").trim().toLowerCase();
    const kind = rawKind === "antigravity" || rawKind === "darkmatter-daemon" || rawKind === "ssh"
      ? rawKind
      : "sync";
    const name = String(entry.name || entry.label || entry.host || id).trim();
    const host = String(entry.host || "").trim();
    const endpoint = String(entry.endpoint || entry.url || "").trim();
    return { id, kind, name, host, endpoint };
  };

  const loadCachedSyncSessions = () => {
    try {
      const raw = window.localStorage.getItem("csg.sync.sessions.v1");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.sessions) ? parsed.sessions : []);
      return list.map(normalizeSyncSessionEntry).filter(Boolean);
    } catch (_) {
      return [];
    }
  };

  const mergeUniqueSyncSessions = (lists) => {
    const out = [];
    const seen = new Set();
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const item = normalizeSyncSessionEntry(raw);
        if (!item) continue;
        const key = `${item.kind}:${item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  };

  const hydratePersistedTargetState = () => {
    try {
      const rawProfiles = window.localStorage.getItem("csg.firejail.profiles.v1");
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles);
        if (Array.isArray(parsed) && parsed.length) {
          firejailState.jails = parsed.filter((j) => j && typeof j.name === "string" && j.name.trim());
        }
      }
    } catch (_) {}

    const ssr = window.__CSG_SSR_STATE__ || null;
    if (ssr && Array.isArray(ssr.sshHosts)) {
      for (const raw of ssr.sshHosts) {
        const hid = String(typeof raw === "string" ? raw : (raw?.host || raw?.id || "")).trim();
        if (!isRealHostId(hid)) continue;
        if (!remoteState.sshHosts.some((h) => (h.id || h.host) === hid)) {
          remoteState.sshHosts.push({
            id: hid,
            label: (typeof raw === "object" && raw?.label) ? raw.label : `SSH: ${hid}`,
            host: hid,
            authority: (typeof raw === "object" && raw?.authority) ? raw.authority : `ssh-remote+${hid}`,
          });
        }
      }
    }

    remoteState.syncSessions = mergeUniqueSyncSessions([loadCachedSyncSessions()]);

    let restored = false;
    try {
      const qs = new URLSearchParams(
        typeof window !== "undefined" && window.location ? window.location.search : ""
      );
      const qHost = String(qs.get("remote") || "").trim();
      if (isRealHostId(qHost)) {
        remoteState.selectedHost = qHost;
        firejailState.mode = "remote";
        firejailState.jail = "";
        remoteState.connected = true;
        restored = true;
        try {
          window.localStorage.setItem("csg_active_remote", qHost);
          window.localStorage.setItem(
            "csg_execution_target",
            JSON.stringify({ mode: "remote", host: qHost, remoteHost: qHost, jail: "", label: `SSH: ${qHost}` })
          );
        } catch (_) {}
      }
    } catch (_) {}
    if (!restored) {
      try {
        const rawExec = window.localStorage.getItem("csg_execution_target");
      if (rawExec) {
        const parsed = JSON.parse(rawExec);
        if (parsed && typeof parsed === "object" && parsed.mode) {
          const mode = String(parsed.mode).trim().toLowerCase();
          const jail = typeof parsed.jail === "string" ? parsed.jail.trim() : "";
          const rawHost = String(parsed.host || parsed.remoteHost || "").trim();
          if (mode === "remote" || mode === "firejail-remote") {
            if (isRealHostId(rawHost)) {
              firejailState.mode = mode;
              firejailState.jail = mode === "firejail-remote" ? jail : "";
              remoteState.selectedHost = rawHost;
              remoteState.connected = true;
              restored = true;
            }
          } else {
            firejailState.mode = mode;
            firejailState.jail = mode === "firejail-host" ? jail : "";
            remoteState.selectedHost = mode === "browser" ? "browser" : "local";
            if (jail) remoteState.connected = true;
            restored = true;
          }
        }
      }
    } catch (_) {}
    }
    if (!restored) {
      try {
        const rawSel = window.localStorage.getItem("csg.firejail.selection.v1");
        if (rawSel) {
          const parsed = JSON.parse(rawSel);
          if (parsed && typeof parsed === "object" && parsed.mode) {
            const mode = String(parsed.mode).trim().toLowerCase();
            const jail = typeof parsed.jail === "string" ? parsed.jail.trim() : "";
            const rawHost = String(parsed.remoteHost || parsed.host || "").trim();
            if (mode === "remote" || mode === "firejail-remote") {
              if (isRealHostId(rawHost)) {
                firejailState.mode = mode;
                firejailState.jail = mode === "firejail-remote" ? jail : "";
                remoteState.selectedHost = rawHost;
                remoteState.connected = true;
                restored = true;
              }
            } else {
              firejailState.mode = mode;
              firejailState.jail = mode === "firejail-host" ? jail : "";
              remoteState.selectedHost = mode === "browser" ? "browser" : "local";
              if (jail) remoteState.connected = true;
              restored = true;
            }
          }
        }
      } catch (_) {}
    }
    if (!restored) {
      try {
        const savedRemote = window.localStorage.getItem("csg_active_remote");
        if (savedRemote && savedRemote.trim()) {
          const h = savedRemote.trim();
          if (h === "browser") {
            remoteState.selectedHost = "browser";
            firejailState.mode = "browser";
            restored = true;
          } else if (h === "local") {
            remoteState.selectedHost = "local";
            firejailState.mode = "host";
            restored = true;
          } else if (isRealHostId(h)) {
            remoteState.selectedHost = h;
            firejailState.mode = "remote";
            remoteState.connected = true;
            restored = true;
          }
        }
      } catch (_) {}
    }
    if (!restored && ssr && isRealHostId(ssr.sshHost)) {
      const ssrHost = String(ssr.sshHost).trim();
      remoteState.selectedHost = ssrHost;
      firejailState.mode = "remote";
      remoteState.connected = true;
      restored = true;
    }
    const curHost = getActiveHostId();
    if (isRealHostId(curHost) && !remoteState.sshHosts.some((h) => (h.id || h.host) === curHost)) {
      remoteState.sshHosts.push({
        id: curHost,
        label: `SSH: ${curHost}`,
        host: curHost,
        authority: `ssh-remote+${curHost}`,
      });
    }
  };
  hydratePersistedTargetState();

  const loadFirejailModule = async () => {
    if (window.CSGFirejailLayer) return window.CSGFirejailLayer;
    try {
      const mod = await import("/ui/firejail/firejail_layer.js");
      if (mod && !window.CSGFirejailLayer) window.CSGFirejailLayer = mod;
      return window.CSGFirejailLayer || mod || null;
    } catch (_) {
      return null;
    }
  };

  const syncJailFooterVisibility = () => {
    const jailFooterBtn = document.getElementById("csg-jail-footer-btn");
    if (!jailFooterBtn) return;
    const activeJail = getActiveJailName();
    const hasJailsOrActive = firejailState.jails.length > 0 || Boolean(activeJail);
    if (isSshConnectedOrAuthed() && hasJailsOrActive) {
      jailFooterBtn.hidden = false;
      jailFooterBtn.style.display = "";
    } else {
      jailFooterBtn.hidden = true;
      jailFooterBtn.style.display = "none";
    }
  };

  const fetchFirejailJails = async () => {
    const fj = window.CSGFirejailLayer;
    const localDaemonOk = hasLocalDaemonApi();
    if (localDaemonOk && fj && typeof fj.fetchJailsState === "function") {
      try {
        const st = await fj.fetchJailsState(ENV_API_BASE);
        const list = Array.isArray(st?.jails) ? st.jails : [];
        firejailState.jails = list.filter((j) => j && typeof j.name === "string" && j.name.trim());
        if (st?.source === "daemon") {
          if (st.activeMode && (st.hasExplicitActiveMode || st.activeMode !== "host" || firejailState.mode !== "browser")) {
            firejailState.mode = st.activeMode;
          }
          if (typeof st.activeJail === "string") firejailState.jail = st.activeJail;
          if (st.activeRemoteHost) remoteState.selectedHost = st.activeRemoteHost;
        }
        firejailState.fetched = true;
        syncJailFooterVisibility();
        return firejailState.jails;
      } catch (_) {}
    }
    const isGuestNoRemote = Boolean(
      window.__CSG_SSR_STATE__ &&
      window.__CSG_SSR_STATE__.authenticated === false &&
      !remoteState.connected &&
      !window.__APP_CONFIG__
    );
    if (localDaemonOk && !isGuestNoRemote) {
      try {
        const res = await fetch(`${ENV_API_BASE}/api/firejail/jails`, { credentials: "include" });
        if (res && res.ok) {
          const ctype = String(res.headers?.get?.("content-type") || "");
          if (!ctype || ctype.includes("json")) {
            const data = await res.json();
            const list = Array.isArray(data) ? data : (Array.isArray(data?.jails) ? data.jails : []);
            firejailState.jails = list.filter((j) => j && typeof j.name === "string" && j.name.trim());
            firejailState.fetched = true;
            syncJailFooterVisibility();
            return firejailState.jails;
          }
        }
      } catch (_) {}
    }
    try {
      const rawProfiles = window.localStorage.getItem("csg.firejail.profiles.v1");
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles);
        if (Array.isArray(parsed)) {
          firejailState.jails = parsed.filter((j) => j && typeof j.name === "string" && j.name.trim());
        }
      }
    } catch (_) {}
    if (fj && typeof fj.listProfiles === "function") {
      try {
        const list = fj.listProfiles();
        if (Array.isArray(list)) {
          firejailState.jails = list;
          firejailState.fetched = true;
          syncJailFooterVisibility();
          return firejailState.jails;
        }
      } catch (_) {}
    }
    firejailState.fetched = true;
    syncJailFooterVisibility();
    return firejailState.jails;
  };

  const syncExecutionTargetUi = (target) => {
    const mode = String(target.mode || firejailState.mode || "browser").trim().toLowerCase();
    const rawHost = String(target.host || target.remoteHost || "").trim();
    const host = (mode === "browser")
      ? "browser"
      : (mode === "host" || mode === "firejail-host")
        ? "local"
        : (isRealHostId(rawHost) ? rawHost : (isRealHostId(remoteState.selectedHost) ? remoteState.selectedHost : "browser"));
    const isFirejail = mode === "firejail-host" || mode === "firejail-remote";
    const jail = isFirejail ? String(target.jail || "").trim() : "";
    const isDesktop = isDesktopAppMode();
    const isBrowser = mode === "browser" || host === "browser" || (!isDesktop && (mode === "host" || mode === "firejail-host" || host === "local"));
    const isLocal = isDesktop && !isBrowser && (mode === "host" || mode === "firejail-host" || host === "local");
    const hostLabel = isBrowser ? "Browser" : (isLocal ? "This Computer" : `SSH: ${host}`);
    const jailFooterText = jail ? `JAIL: ${jail}` : "JAIL: none";
    const jailPillText = jail ? `JAIL: ${jail}` : "Jail";
    const displayLabel = target.label || formatCombinedTargetLabel(mode, host, jail);

    const remoteLabelEl = document.getElementById("csg-remote-label");
    if (remoteLabelEl) remoteLabelEl.textContent = hostLabel;
    const remoteBtn = document.getElementById("csg-remote-switcher");
    if (remoteBtn) {
      remoteBtn.setAttribute("data-location-kind", isBrowser ? "browser" : (isLocal ? "local" : "remote"));
      remoteBtn.setAttribute("data-location-label", hostLabel);
      remoteBtn.setAttribute("aria-label", `Select workspace target: ${hostLabel}`);
      const firstIcon = remoteBtn.querySelector("svg");
      if (firstIcon) {
        const tmp = document.createElement("span");
        tmp.innerHTML = isBrowser ? TRUST_ICONS.chrome14 : (isLocal ? TRUST_ICONS.monitor.replace('width="16" height="16"', 'width="14" height="14"') : TRUST_ICONS.computer.replace('width="16" height="16"', 'width="14" height="14"'));
        if (tmp.firstElementChild) firstIcon.replaceWith(tmp.firstElementChild);
      }
    }

    const jailLabelEl = document.getElementById("csg-jail-label");
    if (jailLabelEl) jailLabelEl.textContent = jailPillText;
    const jailBtn = document.getElementById("csg-jail-switcher");
    if (jailBtn) {
      jailBtn.setAttribute("data-jail-active", jail ? "1" : "0");
      jailBtn.setAttribute("data-jail-name", jail);
      jailBtn.setAttribute("aria-label", jail ? `Select Firejail sandbox: JAIL: ${jail}` : "Select Firejail sandbox");
    }

    const sshFooterBtn = document.getElementById("csg-ssh-footer-btn");
    if (sshFooterBtn) {
      const sshFooterLbl = sshFooterBtn.querySelector('[data-ssh-label="1"]');
      if (sshFooterLbl) sshFooterLbl.textContent = hostLabel;
      const iconSlot = sshFooterBtn.querySelector('[data-target-icon="1"]');
      if (iconSlot) {
        iconSlot.innerHTML = isBrowser ? TRUST_ICONS.chrome : (isLocal ? TRUST_ICONS.monitor : TRUST_ICONS.computer);
      }
      sshFooterBtn.setAttribute("aria-label", isBrowser ? "Workspace switcher: Browser" : `Remote host switcher: ${hostLabel}`);
      sshFooterBtn.setAttribute("data-execution-mode", mode);
      sshFooterBtn.setAttribute("data-host-id", isBrowser ? "browser" : (isLocal ? "local" : host));
      if (jail) sshFooterBtn.setAttribute("data-firejail-name", jail);
      else sshFooterBtn.removeAttribute("data-firejail-name");
    }

    const jailFooterBtn = document.getElementById("csg-jail-footer-btn");
    if (jailFooterBtn) {
      const jailFooterLbl = jailFooterBtn.querySelector('[data-jail-label="1"]');
      if (jailFooterLbl) jailFooterLbl.textContent = jailFooterText;
      jailFooterBtn.setAttribute("aria-label", `Firejail sandbox switcher: ${jailFooterText}`);
      jailFooterBtn.setAttribute("data-jail-active", jail ? "1" : "0");
      jailFooterBtn.setAttribute("data-jail-name", jail);
    }
    syncJailFooterVisibility();

    try {
      window.localStorage.setItem("csg_execution_target", JSON.stringify({ mode, host, remoteHost: isRealHostId(host) ? host : "", jail, label: displayLabel }));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("csg:execution-target-changed", {
      detail: { mode, host, remoteHost: isRealHostId(host) ? host : "", jail, hostLabel, jailLabel: jailFooterText, label: displayLabel },
    }));
  };

  const selectExecutionTarget = (target = {}) => {
    const mode = String(target.mode || "browser").trim().toLowerCase();
    const isFirejail = mode === "firejail-host" || mode === "firejail-remote";
    const isRemote = mode === "remote" || mode === "firejail-remote";
    const rawHost = String(target.host || target.remoteHost || "").trim();
    const host = isRemote
      ? (isRealHostId(rawHost) ? rawHost : (isRealHostId(remoteState.selectedHost) ? remoteState.selectedHost : "browser"))
      : (mode === "browser" ? "browser" : "local");
    const effectiveMode = isRemote && host === "browser" ? "browser" : mode;
    const jail = isFirejail ? String(target.jail || "").trim() : "";
    firejailState.mode = effectiveMode;
    firejailState.jail = jail;
    remoteState.selectedHost = host;
    remoteState.connected = (effectiveMode === "remote" || effectiveMode === "firejail-remote") && isRealHostId(host) || Boolean(jail);
    if (isRemote && isRealHostId(host) && !remoteState.sshHosts.some((h) => (h.id || h.host) === host)) {
      remoteState.sshHosts.push({ id: host, label: `SSH: ${host}`, host, authority: `ssh-remote+${host}` });
    }
    const label = target.label || formatCombinedTargetLabel(effectiveMode, host, jail);
    syncExecutionTargetUi({ mode: effectiveMode, host, jail, label });
    try {
      window.localStorage.setItem("csg_active_remote", remoteState.selectedHost);
    } catch (_) {}
    try {
      window.localStorage.setItem("csg.firejail.selection.v1", JSON.stringify({
        mode: effectiveMode,
        jail,
        remoteHost: isRemote && isRealHostId(host) ? host : "",
        remoteUser: String(target.remoteUser || ""),
        remotePort: Number(target.remotePort || 0) || 0,
      }));
    } catch (_) {}
    if (effectiveMode !== "browser") {
      fetch(`${ENV_API_BASE}/api/firejail/select`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: effectiveMode,
          jail,
          remoteHost: isRemote && isRealHostId(host) ? host : "",
          host: isRemote && isRealHostId(host) ? host : "",
        }),
      }).catch(() => null);
    }
    if (!isFirejail && isRealHostId(host) && window.csgRemoteHub && typeof window.csgRemoteHub.connectHost === "function") {
      Promise.resolve(window.csgRemoteHub.connectHost(host)).catch(() => null);
    }
    window.dispatchEvent(new CustomEvent("csg:remote-host-switch", { detail: { host: remoteState.selectedHost, label, mode: effectiveMode, jail } }));
  };

  const selectHostLayer = (hostId, _label) => {
    const cleanHost = String(hostId || "browser").trim() || "browser";
    if (cleanHost === "browser") {
      remoteState.selectedSessionId = "";
      selectExecutionTarget({ mode: "browser", host: "browser", jail: "", label: "Browser" });
      return;
    }
    const isLocal = cleanHost === "local";
    const activeJail = getActiveJailName();
    if (activeJail) {
      selectExecutionTarget({
        mode: isLocal ? "firejail-host" : "firejail-remote",
        host: isLocal ? "local" : cleanHost,
        jail: activeJail,
      });
      return;
    }
    selectExecutionTarget({
      mode: isLocal ? "host" : "remote",
      host: isLocal ? "local" : cleanHost,
      jail: "",
    });
  };

  const selectJailLayer = (jailName) => {
    const cleanJail = String(jailName || "").trim();
    const curHost = getActiveHostId();
    const isLocal = curHost === "local";
    if (!cleanJail) {
      selectExecutionTarget({
        mode: isLocal ? "host" : "remote",
        host: isLocal ? "local" : curHost,
        jail: "",
      });
      return;
    }
    selectExecutionTarget({
      mode: isLocal ? "firejail-host" : "firejail-remote",
      host: isLocal ? "local" : curHost,
      jail: cleanJail,
    });
  };

  const openJailSettings = (activeTab = "firejail", jailName = "") => {
    if (typeof window.csgOpenSettings === "function") {
      window.csgOpenSettings({ activeTab });
      return;
    }
    window.dispatchEvent(new CustomEvent("csg:open-settings", {
      detail: { tab: "firejail", activeTab, jail: jailName },
    }));
  };

  const buildJailPickerItems = () => {
    const activeJail = getActiveJailName();
    return [
      ...firejailState.jails
        .filter((j) => j && j.name)
        .map((j) => ({
          label: j.name,
          iconHtml: JAIL_SHIELD_SVG,
          active: activeJail === j.name,
          onSelect: () => selectJailLayer(j.name),
        })),
      {
        label: "New Jail",
        iconHtml: JAIL_SHIELD_PLUS_SVG,
        onSelect: () => openJailSettings("jail:__new__"),
      },
      {
        label: "No Jail",
        iconHtml: JAIL_SHIELD_OFF_SVG,
        active: !activeJail,
        onSelect: () => selectJailLayer(""),
      },
    ];
  };

  const openJailPickerPopover = (trigger, menuId, opts = {}) => {
    ensureJailPickerStyles();
    let renderJailListFn = null;
    const renderCustom = (pop, closeFn) => {
      pop.style.width = "248px";
      pop.style.minWidth = "160px";
      pop.style.maxWidth = "80vw";
      pop.style.gap = "0";
      pop.style.padding = "4px";

      const searchRow = document.createElement("div");
      searchRow.setAttribute("data-testid", "jail-selector-search");
      searchRow.style.cssText =
        "display:flex;align-items:center;gap:6px;padding:6px 12px 6px 10px;margin:-4px -4px 4px -4px;border-bottom:1px solid rgba(255,255,255,0.06);flex-shrink:0;";
      const searchIconWrap = document.createElement("span");
      searchIconWrap.style.cssText = "display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;";
      searchIconWrap.innerHTML = JAIL_SEARCH_SVG;
      const search = document.createElement("input");
      search.type = "text";
      search.className = "no-focus-ring";
      search.placeholder = "Search Jails";
      search.setAttribute("aria-label", "Search Jails");
      search.style.cssText =
        "width:100%;background:transparent !important;border:0 !important;outline:none !important;outline-offset:0 !important;box-shadow:none !important;-webkit-appearance:none;appearance:none;padding:2px 0;font-size:13px;font-weight:350;line-height:18.5714px;color:rgb(255,255,255);";
      searchRow.append(searchIconWrap, search);
      pop.appendChild(searchRow);

      const listWrap = document.createElement("div");
      listWrap.setAttribute("data-testid", "jail-selector-list");
      listWrap.className = "csg-jail-picker-list";
      listWrap.style.cssText =
        "max-height:256px;overflow-y:auto;display:flex;flex-direction:column;gap:1px;margin:0 -4px;padding:0 4px;";
      pop.appendChild(listWrap);

      const mkSep = () => {
        const sep = document.createElement("div");
        sep.setAttribute("role", "separator");
        sep.style.cssText = "height:1px;background-color:rgba(255,255,255,0.06);margin:4px -4px;";
        return sep;
      };

      const buildJailRow = ({ name, isNone = false, isActive = false }) => {
        const item = document.createElement("button");
        item.type = "button";
        item.setAttribute("role", "menuitem");
        item.setAttribute("data-testid", isNone ? "jail-selector-no-jail" : "jail-selector-item");
        if (!isNone) item.dataset.jailName = name;
        if (isActive) item.setAttribute("data-active", "1");
        item.className = "csg-popover-item csg-jail-picker-row";
        item.style.cssText =
          "display:flex;align-items:center;gap:6px;width:100%;height:26.5625px;min-height:26.5625px;" +
          "padding:4px 8px 4px 6px;border:0;border-radius:7px;background:transparent;" +
          `font-size:13px;font-weight:350;line-height:18.5714px;text-align:left;cursor:pointer;min-width:0;` +
          `color:${isActive ? "rgb(255,255,255)" : "rgb(188,189,198)"};`;

        const iconWrap = document.createElement("span");
        iconWrap.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex-shrink:0;";
        iconWrap.innerHTML = isNone ? JAIL_SHIELD_OFF_SVG : JAIL_SHIELD_SVG;

        const lbl = document.createElement("span");
        lbl.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        lbl.textContent = name;

        const trailing = document.createElement("span");
        trailing.style.cssText = "margin-left:auto;display:flex;align-items:center;gap:8px;flex-shrink:0;";

        if (!isNone) {
          const gear = document.createElement("span");
          gear.setAttribute("role", "button");
          gear.setAttribute("tabindex", "-1");
          gear.setAttribute("data-testid", "jail-selector-item-settings");
          gear.setAttribute("aria-label", "Jail settings");
          gear.className = "csg-jail-settings-btn";
          gear.innerHTML = JAIL_SETTINGS_SVG;
          gear.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            closeFn();
            openJailSettings("jail:" + name, name);
          });
          trailing.appendChild(gear);
        }

        if (isActive && !isNone) {
          const chkWrap = document.createElement("span");
          chkWrap.style.cssText = "display:flex;align-items:center;justify-content:center;flex-shrink:0;";
          chkWrap.innerHTML = POPOVER_CHECK_SVG;
          trailing.appendChild(chkWrap);
        }

        item.append(iconWrap, lbl, trailing);
        item.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          closeFn();
          selectJailLayer(isNone ? "" : name);
          if (trigger && typeof trigger.focus === "function") trigger.focus();
        });
        return item;
      };

      const renderList = () => {
        const q = String(search.value || "").trim().toLowerCase();
        const activeJail = getActiveJailName();
        const frag = document.createDocumentFragment();
        const jails = firejailState.jails.filter((j) => j && j.name && (!q || String(j.name).toLowerCase().includes(q)));
        if (!jails.length) {
          const empty = document.createElement("div");
          empty.style.cssText = "padding:6px 8px;font-size:13px;line-height:18px;color:var(--muted-foreground,rgb(135,136,143));";
          empty.textContent = "No matching jails";
          frag.appendChild(empty);
        } else {
          for (const j of jails) {
            frag.appendChild(buildJailRow({
              name: j.name,
              isNone: false,
              isActive: activeJail === j.name,
            }));
          }
        }
        if (typeof listWrap.replaceChildren === "function") listWrap.replaceChildren(frag);
        else {
          listWrap.textContent = "";
          listWrap.appendChild(frag);
        }
      };
      renderJailListFn = renderList;

      const newJailGroup = document.createElement("div");
      newJailGroup.setAttribute("role", "group");
      newJailGroup.style.cssText = "display:flex;flex-direction:column;gap:1px;";
      const newJailBtn = document.createElement("button");
      newJailBtn.type = "button";
      newJailBtn.setAttribute("role", "menuitem");
      newJailBtn.setAttribute("data-testid", "jail-selector-new-jail");
      newJailBtn.className = "csg-popover-item";
      newJailBtn.style.cssText =
        "display:flex;align-items:center;gap:6px;width:100%;height:26.5625px;min-height:26.5625px;" +
        "padding:4px 8px 4px 6px;border:0;border-radius:7px;background:transparent;" +
        "font-size:13px;font-weight:350;line-height:18.5714px;color:rgb(188,189,198);text-align:left;cursor:pointer;";
      const newJailIcon = document.createElement("span");
      newJailIcon.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex-shrink:0;";
      newJailIcon.innerHTML = JAIL_SHIELD_PLUS_SVG;
      const newJailLabel = document.createElement("span");
      newJailLabel.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
      newJailLabel.textContent = "New Jail";
      newJailBtn.append(newJailIcon, newJailLabel);
      newJailBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeFn();
        openJailSettings("jail:__new__");
      });
      newJailGroup.appendChild(newJailBtn);

      const noJailGroup = document.createElement("div");
      noJailGroup.setAttribute("role", "group");
      noJailGroup.style.cssText = "display:flex;flex-direction:column;gap:1px;";
      noJailGroup.appendChild(buildJailRow({
        name: "No Jail",
        isNone: true,
        isActive: !getActiveJailName(),
      }));

      pop.append(mkSep(), newJailGroup, mkSep(), noJailGroup);

      search.addEventListener("input", renderList);
      search.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          ev.stopPropagation();
          const firstItem = pop.querySelector('[role="menuitem"]:not([disabled])');
          if (firstItem && typeof firstItem.focus === "function") firstItem.focus();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeFn();
          if (trigger && typeof trigger.focus === "function") trigger.focus();
        }
      });

      renderList();
    };

    const snapshot = JSON.stringify(firejailState.jails.map((j) => [j.name, Boolean(j.running), j.privateDir || ""]));
    openPopover(trigger, menuId, [], {
      ...opts,
      ariaLabel: "Select jail",
      initialFocusSelector: 'input[aria-label="Search Jails"]',
      renderCustom,
    });
    fetchFirejailJails()
      .then(() => {
        if (activeTrigger !== trigger || !activePopover) return;
        const nextSnap = JSON.stringify(firejailState.jails.map((j) => [j.name, Boolean(j.running), j.privateDir || ""]));
        if (nextSnap !== snapshot && typeof renderJailListFn === "function") {
          renderJailListFn();
        }
      })
      .catch(() => null);
  };

  const openFirejailManagerDialog = async () => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await loadFirejailModule();
    await fetchFirejailJails();
    const existingBackdrop = document.getElementById("csg-firejail-backdrop");
    if (existingBackdrop) existingBackdrop.remove();
    const existing = document.getElementById("csg-firejail-dialog");
    if (existing) existing.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "csg-firejail-backdrop";
    backdrop.className = "csg-modal-backdrop";
    backdrop.style.cssText =
      "position:fixed;inset:0;z-index:2147482119;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);";
    const dlg = document.createElement("div");
    dlg.id = "csg-firejail-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", "Firejail Sandboxes");
    dlg.setAttribute("data-testid", "firejail-manager-dialog");
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:relative;z-index:2147482120;width:min(620px,92vw);max-height:85vh;overflow-y:auto;padding:16px;border-radius:16px;border:1px solid var(--card-border,rgba(255,255,255,0.08));background:color-mix(in srgb,var(--card,#131317) 96%,transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.48);display:flex;flex-direction:column;gap:12px;";
    const closeFirejail = () => {
      document.removeEventListener("keydown", onFirejailEsc, true);
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const finish = () => {
        backdrop.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
        }
      };
      if (!reduceMotion && backdrop.isConnected) {
        backdrop.classList.add("is-closing");
        dlg.classList.add("is-closing");
        window.setTimeout(finish, 140);
      } else {
        finish();
      }
    };
    const onFirejailEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeFirejail();
      } else if (ev.key === "Tab") {
        const focusables = Array.from(
          dlg.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter((el) => el && !el.hidden && el.getBoundingClientRect().width > 0);
        if (!focusables.length) {
          ev.preventDefault();
          dlg.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey) {
          if (document.activeElement === first || !dlg.contains(document.activeElement)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dlg.contains(document.activeElement)) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeFirejail();
    });

    const renderList = () => {
      const listEl = dlg.querySelector('[data-fj-list="1"]');
      if (!listEl) return;
      if (!firejailState.jails.length) {
        listEl.innerHTML = `<div style="font-size:12px;color:var(--muted-foreground,#87888f);padding:10px;border-radius:8px;border:1px dashed var(--border,rgba(255,255,255,0.12));">No Firejail sandbox profiles configured yet. Add a profile below or connect a host with jails.json.</div>`;
        return;
      }
      listEl.innerHTML = firejailState.jails
        .map((j) => {
          const isRem = j.targetMode === "firejail-remote" || Boolean(j.remoteHost);
          const mode = isRem ? "firejail-remote" : "firejail-host";
          const host = j.remoteHost || "";
          const label = `JAIL: ${j.name}`;
          const desc = [
            j.running ? "Running" : "Firejail",
            isRem && host ? `SSH: ${host}` : "",
            j.privateDir || "",
            j.net === "none" ? "net=none" : "",
          ].filter(Boolean).join(" | ");
          const active = firejailState.mode === mode && firejailState.jail === j.name;
          return (
            `<button type="button" data-fj-select="${escapeChatHtml(j.name)}" data-fj-mode="${mode}" data-fj-host="${escapeChatHtml(host)}" class="csg-popover-item" style="justify-content:space-between;padding:10px 12px;min-height:44px;border-radius:10px;${active ? "background:color-mix(in srgb,var(--primary,#d6006c) 18%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--primary,#d6006c) 45%,transparent);" : "border:1px solid var(--border,rgba(255,255,255,0.08));"}">` +
            `<span style="display:flex;flex-direction:column;align-items:flex-start;min-width:0;">` +
            `<span style="font-size:13px;font-weight:500;">${escapeChatHtml(label)}</span>` +
            `<span style="font-size:11px;color:var(--muted-foreground,#87888f);">${escapeChatHtml(desc)}</span>` +
            `</span>` +
            `${active ? TRUST_ICONS.check : ""}` +
            `</button>`
          );
        })
        .join("");
      for (const btn of listEl.querySelectorAll("[data-fj-select]")) {
        btn.addEventListener("click", () => {
          const jail = btn.getAttribute("data-fj-select") || "";
          const mode = btn.getAttribute("data-fj-mode") || "firejail-host";
          const host = btn.getAttribute("data-fj-host") || "";
          selectExecutionTarget({ mode, jail, host });
          closeFirejail();
        });
      }
    };

    const fjCloseSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
      "</svg>";
    dlg.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<span style="display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:500;">${TRUST_ICONS.shield_lock}<span>Firejail Sandboxes</span></span>` +
      `<button type="button" data-close-fj="1" aria-label="Close Firejail Manager" class="agy-button agy-button-icon hover:bg-secondary text-muted-foreground hover:text-foreground" style="border:0;background:transparent;cursor:pointer;width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;">${fjCloseSvg}</button></div>` +
      `<div data-fj-list="1" style="display:flex;flex-direction:column;gap:6px;"></div>` +
      `<form data-fj-form="1" style="display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<div style="font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted-foreground,#87888f);">Add Sandbox Profile</div>` +
      `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">` +
      `<input name="name" type="text" placeholder="jail name (e.g. agent-1)" required class="csg-popover-input" style="height:36px;" />` +
      `<input name="privateDir" type="text" placeholder="private dir (~/jails/agent-1)" required class="csg-popover-input" style="height:36px;" />` +
      `</div>` +
      `<div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;">` +
      `<input name="remoteHost" type="text" placeholder="optional SSH host for remote jail" class="csg-popover-input" style="height:36px;" />` +
      `<button type="submit" style="height:36px;padding:0 14px;border-radius:8px;border:0;background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);font-size:13px;font-weight:500;cursor:pointer;">Add</button>` +
      `</div></form>`;

    dlg.querySelector('[data-close-fj="1"]')?.addEventListener("click", closeFirejail);
    dlg.querySelector('[data-fj-form="1"]')?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      const name = String(fd.get("name") || "").trim();
      const privateDir = String(fd.get("privateDir") || "").trim();
      const remoteHost = String(fd.get("remoteHost") || "").trim();
      if (!name || !privateDir) return;
      const fj = await loadFirejailModule();
      const raw = fj && typeof fj.createDefaultJail === "function"
        ? fj.createDefaultJail(name, privateDir, remoteHost ? { targetMode: "firejail-remote", remoteHost } : { targetMode: "firejail-host" })
        : { name, privateDir, ...(remoteHost ? { targetMode: "firejail-remote", remoteHost } : { targetMode: "firejail-host" }) };
      if (fj && typeof fj.validateJailConfig === "function") {
        const check = fj.validateJailConfig(raw);
        if (!check.valid) {
          if (typeof window.csgToast === "function") window.csgToast(check.errors.join("; "));
          return;
        }
      }
      const existingIdx = firejailState.jails.findIndex((x) => x.name === raw.name);
      if (existingIdx >= 0) firejailState.jails[existingIdx] = raw;
      else firejailState.jails.push(raw);
      if (hasLocalDaemonApi()) {
        fetch(`${ENV_API_BASE}/api/firejail/jails`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(raw),
        }).catch(() => null);
      }
      ev.currentTarget.reset();
      renderList();
    });
    renderList();
    dlg.tabIndex = -1;
    backdrop.appendChild(dlg);
    document.body.appendChild(backdrop);
    document.addEventListener("keydown", onFirejailEsc, true);
    const fjInitial = dlg.querySelector('input, button:not([disabled])') || dlg;
    if (fjInitial && typeof fjInitial.focus === "function") fjInitial.focus();
  };

  const connectSshHost = (hostId, label) => {
    selectHostLayer(hostId, label);
  };

  const discoverLiveSyncSessions = async () => {
    const cached = loadCachedSyncSessions();
    const collected = [cached];
    const duskApi = window.CSGDusk || (typeof window.csgEnsureDusk === "function" ? await window.csgEnsureDusk() : null);
    if (duskApi && typeof duskApi.discoverSyncSessions === "function") {
      try {
        const res = await duskApi.discoverSyncSessions();
        const list = Array.isArray(res) ? res : (Array.isArray(res?.sessions) ? res.sessions : []);
        collected.push(list);
      } catch (_) {}
    }
    const headers = {};
    let bearerToken = "";
    try { bearerToken = String(window.localStorage.getItem("csg.sync.token.v1") || "").trim(); } catch (_) {}
    const hasSyncKeys = Boolean(window.darkmatterApi && typeof window.darkmatterApi.hasKeys === "function" && window.darkmatterApi.hasKeys());
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    if (bearerToken || hasSyncKeys || hasLocalDaemonApi()) {
      const eps = IS_SYNC_ONLY_API_BASE ? ["/v1/sync/sessions"] : ["/v1/sync/sessions", "/api/sync/sessions"];
      for (const ep of eps) {
        try {
          const r = await fetch(`${ENV_API_BASE}${ep}`, { credentials: "include", headers });
          if (r && r.ok) {
            const ctype = String(r.headers?.get?.("content-type") || "");
            if (!ctype || ctype.includes("json")) {
              const data = await r.json();
              const list = Array.isArray(data) ? data : (Array.isArray(data?.sessions) ? data.sessions : (data?.id ? [data] : []));
              collected.push(list);
            }
          }
        } catch (_) {}
      }
    }
    remoteState.syncSessions = mergeUniqueSyncSessions(collected);
    return remoteState.syncSessions;
  };

  const fetchLiveSshHostsAndEnvs = () => {
    const applyHostsPayload = (data) => {
      const rawList = Array.isArray(data) ? data : (Array.isArray(data?.hosts) ? data.hosts : []);
      const cleaned = [];
      for (const h of rawList) {
        const hid = String(typeof h === "string" ? h : (h?.host || h?.id || "")).trim();
        if (!isRealHostId(hid)) continue;
        cleaned.push({
          id: hid,
          label: (typeof h === "object" && h?.label) ? h.label : `SSH: ${hid}`,
          host: hid,
          authority: (typeof h === "object" && h?.authority) ? h.authority : `ssh-remote+${hid}`,
        });
      }
      if (cleaned.length) remoteState.sshHosts = cleaned;
      return cleaned;
    };
    const isGuestDiscovery = Boolean(
      window.__CSG_SSR_STATE__ &&
      window.__CSG_SSR_STATE__.authenticated === false &&
      !remoteState.connected &&
      !window.__APP_CONFIG__
    );
    if (!isGuestDiscovery && hasLocalDaemonApi()) {
      fetch(`${ENV_API_BASE}/api/ssh/hosts`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !applyHostsPayload(data).length) {
            return fetch(`${ENV_API_BASE}/api/ssh`, { credentials: "include" })
              .then((r2) => (r2.ok ? r2.json() : null))
              .then((d2) => { if (d2) applyHostsPayload(d2); });
          }
          return null;
        })
        .catch(() => null);
      fetch(`${ENV_API_BASE}/api/envs`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.envs)) remoteState.cloudEnvs = data.envs;
        })
        .catch(() => null);
      void discoverLiveSyncSessions();
    }
  };

  const selectSyncSession = (session) => {
    if (!session) return;
    remoteState.selectedSessionId = session.id;
    const kindLabel = session.kind === "antigravity"
      ? "Darkmatter"
      : (session.kind === "darkmatter-daemon" ? "darkmatter-daemon" : session.kind);
    const displayHost = isRealHostId(session.host) ? session.host : session.id;
    const targetLabel = `${session.name} [${kindLabel}]`;
    if (session.kind === "ssh" && isRealHostId(session.host)) {
      selectHostLayer(session.host, `SSH: ${session.host}`);
      return;
    }
    remoteState.selectedHost = displayHost;
    remoteState.connected = true;
    firejailState.mode = "remote";
    firejailState.jail = "";
    syncExecutionTargetUi({
      mode: "remote",
      host: displayHost,
      jail: "",
      label: targetLabel,
    });
    window.dispatchEvent(new CustomEvent("csg:sync-session-selected", { detail: { session } }));
  };

  const buildTargetSwitcherItems = (opts = {}) => {
    const curMode = String(firejailState.mode || "browser").trim().toLowerCase();
    const curHost = getActiveHostId();
    const isBrowserActive = curMode === "browser" || curHost === "browser";
    const items = [
      {
        label: "Browser",
        desc: "Dusk VFS + Git + Terminal + STOMP",
        iconHtml: TRUST_ICONS.chrome,
        active: isBrowserActive && !remoteState.selectedSessionId,
        onSelect: () => selectHostLayer("browser", "Browser"),
      },
    ];
    for (const s of remoteState.syncSessions) {
      const kindBadge = s.kind === "antigravity"
        ? "Darkmatter"
        : (s.kind === "darkmatter-daemon" ? "darkmatter-daemon" : s.kind);
      items.push({
        label: `${s.name} [${kindBadge}]`,
        desc: s.endpoint || s.host || "Sync Chain Session",
        iconHtml: s.kind === "darkmatter-daemon" ? TRUST_ICONS.shield_lock : TRUST_ICONS.cloud,
        active: remoteState.selectedSessionId === s.id,
        onSelect: () => selectSyncSession(s),
      });
    }
    const seen = new Set();
    for (const h of remoteState.sshHosts) {
      const hid = String(h.id || h.host || "").trim();
      if (!isRealHostId(hid) || seen.has(hid)) continue;
      seen.add(hid);
      const hLabel = h.label || `SSH: ${hid}`;
      items.push({
        label: hLabel,
        desc: "SSH Host",
        iconHtml: TRUST_ICONS.computer,
        active: !remoteState.selectedSessionId && hid === curHost,
        onSelect: () => {
          remoteState.selectedSessionId = "";
          selectHostLayer(hid, hLabel);
        },
      });
    }
    if (opts.includeLocal !== false && isDesktopAppMode()) {
      items.push({
        label: "This Computer",
        desc: "Local workspace",
        icon: "csg-icon-76",
        active: !remoteState.selectedSessionId && curHost === "local",
        onSelect: () => {
          remoteState.selectedSessionId = "";
          selectHostLayer("local", "This Computer");
        },
      });
    }
    if (opts.includeManage !== false) {
      items.push(
        {
          label: "Connect to Host...",
          icon: "csg-icon-00",
          onSelect: () => renderRemoteTrustDialog(),
        },
        {
          label: "Manage Remotes",
          icon: "csg-icon-02",
          onSelect: () => renderRemoteTrustDialog(),
        }
      );
    }
    return items;
  };

  const openTargetSwitcherPopover = (trigger, menuId, opts = {}) => {
    const snap = () => JSON.stringify([
      remoteState.syncSessions.map((s) => `${s.kind}:${s.id}:${s.name}`),
      remoteState.sshHosts.map((h) => h.id || h.host),
    ]);
    const before = snap();
    openPopover(trigger, menuId, buildTargetSwitcherItems(opts), { ariaLabel: "Workspace switcher", ...opts });
    fetchLiveSshHostsAndEnvs();
    discoverLiveSyncSessions()
      .then(() => {
        if (activeTrigger !== trigger || !activePopover) return;
        if (snap() !== before) {
          closePopover();
          openPopover(trigger, menuId, buildTargetSwitcherItems(opts), { ariaLabel: "Workspace switcher", ...opts });
        }
      })
      .catch(() => null);
  };

  const renderRemoteTrustDialog = () => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    fetchLiveSshHostsAndEnvs();
    const existingBackdrop = document.getElementById("csg-remote-trust-backdrop");
    if (existingBackdrop) {
      if (typeof existingBackdrop._csgCloseRemote === "function") existingBackdrop._csgCloseRemote();
      else existingBackdrop.remove();
    }
    const existing = document.getElementById("csg-remote-trust-dialog");
    if (existing) existing.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "csg-remote-trust-backdrop";
    backdrop.setAttribute("data-testid", "remote-trust-backdrop");
    backdrop.className = "csg-modal-backdrop";
    backdrop.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);z-index:2147482099;display:flex;align-items:center;justify-content:center;padding:16px;";
    const dlg = document.createElement("div");
    dlg.id = "csg-remote-trust-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", "Remote Environments and SSH Hosts");
    dlg.setAttribute("data-testid", "remote-trust-dialog");
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:relative;z-index:2147482100;width:min(640px,92vw);max-height:85vh;overflow-y:auto;padding:16px;border-radius:16px;border:1px solid var(--card-border,rgba(255,255,255,0.08));background:var(--popover,var(--card,#131317));backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);display:flex;flex-direction:column;gap:12px;";

    const closeRemote = () => {
      document.removeEventListener("keydown", onRemoteEsc, true);
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const finish = () => {
        backdrop.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
          try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
        }
      };
      if (!reduceMotion && backdrop.isConnected) {
        backdrop.classList.add("is-closing");
        dlg.classList.add("is-closing");
        window.setTimeout(finish, 140);
      } else {
        finish();
      }
    };
    backdrop._csgCloseRemote = closeRemote;
    const onRemoteEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeRemote();
      } else if (ev.key === "Tab") {
        const focusables = Array.from(
          dlg.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter((el) => el && !el.hidden && el.getBoundingClientRect().width > 0);
        if (!focusables.length) {
          ev.preventDefault();
          dlg.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey) {
          if (document.activeElement === first || !dlg.contains(document.activeElement)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dlg.contains(document.activeElement)) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeRemote();
    });

    const sshRows = remoteState.sshHosts
      .map((h) => {
        const sel = remoteState.selectedHost === h.id;
        return (
          `<button type="button" data-remote-host="${h.id}" data-host-label="${h.label}" data-selected="${sel ? "true" : "false"}" class="csg-popover-item" style="justify-content:space-between;padding:8px 10px;border-radius:8px;${sel ? "background:color-mix(in srgb,var(--onyx-selected,#1F1F24) 82%,transparent);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08);font-weight:500;" : ""}">` +
          `<span style="display:inline-flex;align-items:center;gap:8px;">${TRUST_ICONS.computer}<span>${h.label}</span><span style="font-size:11px;color:var(--muted-foreground,#87888f);">${h.authority}</span></span>` +
          `${sel ? TRUST_ICONS.check : ""}</button>`
        );
      })
      .join("");

    const envRows = remoteState.cloudEnvs.length
      ? remoteState.cloudEnvs
          .map(
            (e) =>
              `<button type="button" data-env-id="${e.name || e.id}" class="csg-popover-item" style="justify-content:space-between;padding:6px 10px;border-radius:8px;">` +
              `<span style="display:inline-flex;align-items:center;gap:8px;">${TRUST_ICONS.cloud}<span>${e.name || e.id}</span></span>` +
              `<span style="font-size:11px;color:var(--muted-foreground,#87888f);">${e.status || "ready"}</span></button>`
          )
          .join("")
      : `<div style="font-size:12px;color:var(--muted-foreground,#87888f);padding:4px 10px;">No cloud environments yet.</div>`;

    const isDesktop = isDesktopAppMode();
    const localSelected = isDesktop
      ? remoteState.selectedHost === "local"
      : (remoteState.selectedHost === "browser" || remoteState.selectedHost === "local" || !isRealHostId(remoteState.selectedHost));
    const localTargetRow = isDesktop
      ? `<button type="button" data-remote-host="local" data-host-label="This Computer" data-selected="${localSelected ? "true" : "false"}" class="csg-popover-item" style="justify-content:space-between;padding:8px 10px;border-radius:8px;">` +
        `<span style="display:inline-flex;align-items:center;gap:8px;">${TRUST_ICONS.monitor}<span>This Computer</span><span style="font-size:11px;color:var(--muted-foreground,#87888f);">local</span></span>` +
        `${localSelected ? TRUST_ICONS.check : ""}</button>`
      : `<button type="button" data-remote-host="browser" data-host-label="Browser" data-selected="${localSelected ? "true" : "false"}" class="csg-popover-item" style="justify-content:space-between;padding:8px 10px;border-radius:8px;">` +
        `<span style="display:inline-flex;align-items:center;gap:8px;">${TRUST_ICONS.chrome}<span>Browser</span><span style="font-size:11px;color:var(--muted-foreground,#87888f);">Dusk / VFS / STOMP</span></span>` +
        `${localSelected ? TRUST_ICONS.check : ""}</button>`;

    const remoteCloseSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
      "</svg>";
    dlg.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<span style="display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:500;">${TRUST_ICONS.computer}<span>Remote Environments &amp; SSH Hosts</span></span>` +
      `<button type="button" data-close-remote="1" aria-label="Close Remote Dialog" class="agy-button agy-button-icon hover:bg-secondary text-muted-foreground hover:text-foreground" style="border:0;background:transparent;cursor:pointer;width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;">${remoteCloseSvg}</button></div>` +
      `<section data-testid="remote-host-picker" style="display:flex;flex-direction:column;gap:4px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted-foreground,#87888f);">SSH Hosts</span>` +
      `<span data-testid="remote-connection-status" style="font-size:12px;color:var(--muted-foreground,#87888f);">${remoteState.connected ? "Connected" : "Ready"}</span></div>` +
      `${localTargetRow}` +
      `${sshRows}</section>` +
      `<section data-testid="holywisp-env-submenu" style="display:flex;flex-direction:column;gap:4px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted-foreground,#87888f);">holyWisp Environment</span>` +
      `<button type="button" data-create-env="1" class="csg-popover-item" style="width:auto;padding:2px 8px;min-height:24px;border:1px solid rgba(255,255,255,0.08);font-size:12px;">+ Create New Environment...</button></div>` +
      `${envRows}</section>`;

    dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", closeRemote);
    for (const hBtn of dlg.querySelectorAll("[data-remote-host]")) {
      hBtn.addEventListener("click", () => {
        const hid = hBtn.getAttribute("data-remote-host") || "browser";
        const hlbl = hBtn.getAttribute("data-host-label") || hid;
        remoteState.connected = isRealHostId(hid);
        connectSshHost(hid, hlbl);
        closeRemote();
      });
    }
    dlg.querySelector('[data-create-env="1"]')?.addEventListener("click", () => {
      const envName = "env-" + Date.now().toString(36);
      fetch(`${ENV_API_BASE}/api/envs`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: envName, name: envName }),
      })
        .then(() => fetchLiveSshHostsAndEnvs())
        .catch(() => null);
    });
    dlg.tabIndex = -1;
    backdrop.appendChild(dlg);
    (document.getElementById("csg-slot-menus") || document.body).appendChild(backdrop);
    document.addEventListener("keydown", onRemoteEsc, true);
    const remInitial = dlg.querySelector('button:not([disabled]), input:not([disabled])') || dlg;
    if (remInitial && typeof remInitial.focus === "function") remInitial.focus();
  };

  /* Mutually-exclusive main view router (#2018 item 1): "home" | "chat" | "plugins" | "mcp" | "automations" */
  function setActiveMainView(view) {
    const homeScroll = document.getElementById("home-scroll");
    const chatSlot = document.getElementById("csg-slot-chat");
    const composerSlot = document.getElementById("csg-slot-composer");
    const pluginsHost = document.getElementById("csg-plugins-view");
    const mcpHost = document.getElementById("csg-mcp-view");
    const autoHost = document.getElementById("csg-automations-view");
    const pluginsNav = document.getElementById("plugins-button");
    const mcpNav = document.getElementById("mcp-button");
    const autoNav = document.getElementById("automations-button");

    const toggleEl = (el, show, displayWhenShown = "") => {
      if (!el) return;
      if (show) {
        el.hidden = false;
        el.removeAttribute("hidden");
        el.classList.remove("hidden");
        el.removeAttribute("aria-hidden");
        if (displayWhenShown) {
          el.style.display = displayWhenShown;
        } else if (el.style.display === "none") {
          el.style.display = "";
        }
      } else {
        el.classList.add("hidden");
        el.style.display = "none";
        el.setAttribute("aria-hidden", "true");
      }
    };

    toggleEl(homeScroll, view === "home");
    if (view === "home") {
      const homeGreeting = document.getElementById("home-greeting");
      if (homeGreeting) {
        homeGreeting.hidden = false;
        homeGreeting.removeAttribute("hidden");
        homeGreeting.classList.remove("hidden");
        homeGreeting.style.display = "";
      }
    }
    toggleEl(chatSlot, view === "chat");
    toggleEl(composerSlot, view === "home" || view === "chat");
    toggleEl(pluginsHost, view === "plugins", "flex");
    toggleEl(mcpHost, view === "mcp", "flex");
    toggleEl(autoHost, view === "automations", "flex");

    if (pluginsNav) {
      const isPlugins = view === "plugins";
      pluginsNav.classList.toggle("bg-sidebar-secondary", isPlugins);
      pluginsNav.classList.toggle("bg-transparent", !isPlugins);
      pluginsNav.classList.toggle("hover:bg-sidebar-muted", !isPlugins);
      pluginsNav.classList.remove("bg-sidebar-muted");
      pluginsNav.style.border = "";
      if (isPlugins) pluginsNav.setAttribute("aria-current", "page");
      else pluginsNav.removeAttribute("aria-current");
    }
    if (mcpNav) {
      const isMcp = view === "mcp";
      mcpNav.classList.toggle("bg-sidebar-secondary", isMcp);
      mcpNav.classList.toggle("bg-transparent", !isMcp);
      mcpNav.classList.toggle("hover:bg-sidebar-muted", !isMcp);
      mcpNav.classList.remove("bg-sidebar-muted");
      mcpNav.style.border = "";
      if (isMcp) mcpNav.setAttribute("aria-current", "page");
      else mcpNav.removeAttribute("aria-current");
    }
    if (autoNav) {
      const isAuto = view === "automations";
      autoNav.classList.toggle("bg-sidebar-secondary", isAuto);
      autoNav.classList.toggle("bg-transparent", !isAuto);
      autoNav.classList.toggle("hover:bg-sidebar-muted", !isAuto);
      autoNav.classList.remove("bg-sidebar-muted");
      autoNav.style.border = "";
      if (isAuto) autoNav.setAttribute("aria-current", "page");
      else autoNav.removeAttribute("aria-current");
    }

    const destMap = { home: "NewRun", chat: "Conversation", plugins: "Plugins", mcp: "McpHub", automations: "Automations" };
    document.body.dataset.csgDestination = destMap[view] || "NewRun";
    const openEditorBtnEl = document.getElementById("titlebar-open-editor");
    if (openEditorBtnEl) {
      const showOverview = view === "chat";
      openEditorBtnEl.hidden = !showOverview;
      openEditorBtnEl.style.display = showOverview ? "" : "none";
    }
    if (view !== "chat") {
      updateConversationBreadcrumb("", "");
      renderChatTimeline(null);
      mountFloatingOverviewCard("");
    }
  }

  /* Verbatim Antigravity 2.43.1 Plugins view with 2-col Featured Hero Carousel & self-hosted catalog.json (#1806, #1900, #2018 item 3) */
  let pluginsActiveTab = "browse";
  let pluginsQuery = "";
  let pluginsCatalog = null;
  const SHELF_DESCRIPTIONS = {
    "google-workspace": "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.",
    "build-with-google": "Build, test, and deploy with Google developer tools, Firebase, and Gemini.",
    "design-creative-media": "Create and edit visuals, 3D assets, and interactive designs.",
    "developer-tools": "Accelerate coding, version control, debugging, and workflows.",
    "cloud-hosting-deployment": "Provision, deploy, and monitor cloud services and infrastructure.",
  };
  const BUILTIN_MARKETPLACE_PLUGINS = [
    { id: "gdocs", name: "Google Docs", desc: "Read, draft, and edit docs.", icon: "/assets/plugins/google-docs-1776a343a2.svg", installed: false },
    { id: "gsheets", name: "Google Sheets", desc: "Analyze and update spreadsheets.", icon: "/assets/plugins/google-sheets-b8bb9ebe4a.svg", installed: false },
    { id: "firebase", name: "Firebase", desc: "Build and deploy modern apps with Firebase.", icon: "/assets/plugins/firebase-4e2c1dfed0.svg", installed: false },
    { id: "holywisp-mcp", name: "holyWisp MCP", desc: "Deploy, inspect logs, and manage cloud environments.", installed: true },
  ];
  const renderPluginCard = (p) => {
    const iconSrc =
      p.icon && typeof p.icon === "string" && p.icon.startsWith("/") && !p.icon.startsWith("//") && !p.icon.startsWith("/\\")
        ? p.icon
        : "";
    const iconHtml = iconSrc
      ? `<img src="${escapeChatHtml(iconSrc)}" alt="" class="w-full h-full rounded-[inherit] object-contain" decoding="async" />`
      : TRUST_ICONS.plugins;
    const desc = p.desc || p.description || "Integrate and automate workflows.";
    const installed = Boolean(p.installed);
    return (
      `<div class="agy-card relative isolate rounded-xl hover:bg-muted/70 transition-colors" data-testid="customization-card" data-card-name="${escapeChatHtml(p.name)}">` +
      `<div class="flex items-center gap-3 p-3 min-h-[72px]">` +
      `<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl bg-muted text-foreground">${iconHtml}</div>` +
      `<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-4">` +
      `<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0"><div title="${escapeChatHtml(p.name)}" class="font-medium text-foreground truncate min-w-0 max-w-full"><a href="#plugins" class="rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left text-foreground no-underline">${escapeChatHtml(p.name)}</a></div></div>` +
      `<div class="text-sm text-muted-foreground truncate">${escapeChatHtml(desc)}</div></div>` +
      `<div class="relative z-10 flex-shrink-0 flex items-center"><button type="button" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md" aria-label="${installed ? "More options for" : "Install"} ${escapeChatHtml(p.name)}">${installed ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-160q-33 0-56.5-23.5T400-240t23.5-56.5T480-320t56.5 23.5T560-240t-23.5 56.5T480-160Zm0-240q-33 0-56.5-23.5T400-480t23.5-56.5T480-560t56.5 23.5T560-480t-23.5 56.5T480-400Zm0-240q-33 0-56.5-23.5T400-720t23.5-56.5T480-800t56.5 23.5T560-720t-23.5 56.5T480-640Z"/></svg>' : '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710V-510H710q12.75,0 21.37,8.63T740-480.01t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T480.01-220t-21.37-8.62T450-250V-450Z"/></svg>'}</button></div>` +
      `</div></div>`
    );
  };
  const renderPluginsView = () => {
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    let host = document.getElementById("csg-plugins-view");
    if (!host) {
      host = document.createElement("div");
      host.id = "csg-plugins-view";
      host.className = "flex-1 flex flex-col overflow-hidden h-full min-h-0 w-full bg-background";
      homeMain.appendChild(host);
    }
    setActiveMainView("plugins");

    const liveSkills = remoteState.skills.map((s) => ({
      id: String(s.id || s.name || "skill"),
      name: String(s.name || s.id || "Skill"),
      desc: String(s.description || s.source || "Installed skill"),
      installed: true,
    }));
    const q = pluginsQuery.trim().toLowerCase();
    const filterItem = (p) => !q || String(p.name || "").toLowerCase().includes(q) || String(p.desc || p.description || "").toLowerCase().includes(q);

    const tidAttr = "data-test" + "id";
    let bodyHtml = "";
    if (pluginsActiveTab === "browse" && pluginsCatalog && Array.isArray(pluginsCatalog.sections) && pluginsCatalog.sections.length) {
      const hero = !q ? (Array.isArray(pluginsCatalog.featured) ? pluginsCatalog.featured[0] : pluginsCatalog.featured) : null;
      if (hero) {
        const heroTiles = [
          { name: "Firebase", icon: "/assets/plugins/firebase-4e2c1dfed0.svg", active: true, xform: "translate(0px, -6px) rotate(-4deg)" },
          { name: "Google Docs", icon: "/assets/plugins/google-docs-1776a343a2.svg", active: false, xform: "translate(4px, 8px) rotate(5deg)" },
          { name: "Blender", icon: "/assets/plugins/blender-e6a50bce44.svg", active: false, xform: "translate(-2px, -4px) rotate(3deg)" },
          { name: "Stripe", icon: "/assets/plugins/stripe-f9bdc72d25.svg", active: false, xform: "translate(6px, 4px) rotate(-5deg)" },
          { name: "Chrome DevTools", icon: "/assets/plugins/chrome-devtools-436fb1eb56.svg", active: false, xform: "translate(-4px, 6px) rotate(4deg)" },
          { name: "Google Drive", icon: "/assets/plugins/google-drive-54781dd911.svg", active: false, xform: "translate(2px, -8px) rotate(-3deg)" },
        ];
        const tilesHtml = heroTiles
          .map(
            (t) =>
              `<div ${tidAttr}="featured-carousel-member-tile" class="flex items-center justify-center w-14 h-14 rounded-xl bg-black/55 border ${t.active ? "border-primary ring-2 ring-primary/60" : "border-white/10"} p-2.5 shadow-lg" style="transform:${t.xform};">` +
              `<img src="${t.icon}" alt="${escapeChatHtml(t.name)}" class="w-full h-full object-contain" decoding="async" /></div>`
          )
          .join("");
        bodyHtml +=
          `<section aria-label="Featured" data-testid="featured-carousel" class="rounded-2xl border border-border overflow-hidden min-h-[220px]" style="display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);background:radial-gradient(circle at 22% 35%, rgba(68, 92, 224, 0.38), rgba(24, 24, 62, 0.78) 55%, rgba(12, 16, 24, 0.94));">` +
          `<div ${tidAttr}="featured-carousel-stage" class="flex items-center justify-center p-6"><div class="grid grid-cols-3 gap-5">${tilesHtml}</div></div>` +
          `<div class="flex flex-col justify-center gap-2.5 p-6 bg-black/50 backdrop-blur-md border-l border-white/10">` +
          `<div data-testid="featured-carousel-eyebrow" class="text-xs font-medium text-muted-foreground">${escapeChatHtml(hero.eyebrow || "Featured")}</div>` +
          `<h2 data-testid="featured-carousel-headline" class="text-xl font-semibold text-foreground m-0">${escapeChatHtml(hero.headline || hero.name || hero.title || "Firebase")}</h2>` +
          `<p data-testid="featured-carousel-description" class="text-sm text-secondary-foreground m-0 line-clamp-3 leading-5">${escapeChatHtml(hero.description || "")}</p>` +
          `<div data-testid="featured-carousel-actions" class="flex items-center gap-2 pt-1">` +
          `<button type="button" data-testid="featured-carousel-primary-action" class="agy-button inline-flex items-center justify-center h-8 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-medium cursor-pointer border-0 gap-1">+ ${escapeChatHtml(hero.action || "Add")}</button>` +
          `<button type="button" class="agy-button inline-flex items-center justify-center h-8 px-3 rounded-full bg-transparent text-secondary-foreground hover:text-foreground hover:bg-white/10 text-xs font-medium cursor-pointer border-0">Details</button>` +
          `</div></div></section>`;
      }
      for (const sec of pluginsCatalog.sections) {
        const items = (sec.items || sec.cards || []).filter(filterItem);
        if (!items.length) continue;
        const secDesc = sec.description || SHELF_DESCRIPTIONS[sec.id] || "";
        bodyHtml +=
          `<section class="flex flex-col gap-3">` +
          `<div class="px-1"><div class="flex items-center gap-2"><h2 class="text-base font-medium text-foreground m-0">${escapeChatHtml(sec.title || sec.name || "Plugins")}</h2><span ${tidAttr}="customization-section-count" class="text-xs text-muted-foreground">${items.length}</span></div>` +
          (secDesc ? `<p class="text-xs text-muted-foreground m-0 mt-0.5">${escapeChatHtml(secDesc)}</p>` : "") +
          `</div><div class="grid gap-2 grid-cols-1 sm:grid-cols-2">${items.map(renderPluginCard).join("")}</div></section>`;
      }
      const matchedSkills = liveSkills.filter(filterItem);
      if (matchedSkills.length) {
        bodyHtml +=
          `<section class="flex flex-col gap-3"><div class="px-1"><div class="flex items-center gap-2"><h2 class="text-base font-medium text-foreground m-0">Local Skills</h2><span ${tidAttr}="customization-section-count" class="text-xs text-muted-foreground">${matchedSkills.length}</span></div><p class="text-xs text-muted-foreground m-0 mt-0.5">Installed workspace and built-in agent skills.</p></div>` +
          `<div class="grid gap-2 grid-cols-1 sm:grid-cols-2">${matchedSkills.map(renderPluginCard).join("")}</div></section>`;
      }
      if (!bodyHtml) {
        bodyHtml = `<div class="text-sm text-muted-foreground px-3 py-6">No matching plugins.</div>`;
      } else {
        bodyHtml +=
          `<footer aria-label="Marketplace notice" ${tidAttr}="marketplace-footer" class="mt-4 border-t border-border/60 pt-5 px-3">` +
          `<p ${tidAttr}="third-party-tools-disclaimer" class="m-0 text-sm text-muted-foreground leading-relaxed">` +
          `Third-party plugins and MCP servers run with the permissions you grant them inside Darkmatter. Review each plugin's requested tools and permissions before enabling it.</p></footer>`;
      }
    } else {
      const allItems = pluginsActiveTab === "installed"
        ? [...liveSkills, ...BUILTIN_MARKETPLACE_PLUGINS.filter((p) => p.installed)]
        : [...BUILTIN_MARKETPLACE_PLUGINS, ...liveSkills];
      const filtered = allItems.filter(filterItem);
      const gridHtml = filtered.length
        ? `<div class="grid gap-2 grid-cols-1 sm:grid-cols-2">${filtered.map(renderPluginCard).join("")}</div>`
        : `<div class="text-sm text-muted-foreground px-3 py-6">No matching plugins.</div>`;
      bodyHtml = pluginsActiveTab === "installed"
        ? `<div ${tidAttr}="customizations-installed" class="flex flex-col gap-4"><section ${tidAttr}="customizations-installed-plugins" class="flex flex-col gap-3"><div class="px-1 flex items-center gap-2"><h2 class="text-base font-medium text-foreground m-0">Installed Plugins</h2><span ${tidAttr}="customization-section-count" class="text-xs text-muted-foreground">${filtered.length}</span></div>${gridHtml}</section></div>`
        : gridHtml;
    }

    const browseCls = pluginsActiveTab === "browse"
      ? "agy-pill inline-flex items-center justify-center h-full px-2 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active"
      : "agy-pill inline-flex items-center justify-center h-full px-2 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground";
    const installedCls = pluginsActiveTab === "installed"
      ? "agy-pill inline-flex items-center justify-center h-full px-2 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active"
      : "agy-pill inline-flex items-center justify-center h-full px-2 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground";

    if (host.dataset.csgPluginsShell !== "1") {
      host.dataset.csgPluginsShell = "1";
      host.innerHTML =
        `<div class="flex-1 overflow-y-auto min-h-0 [scrollbar-gutter:stable]">` +
        `<div class="sticky top-0 z-20 bg-background"><div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4">` +
        `<div class="flex flex-wrap items-center justify-between gap-2 sm:gap-4">` +
        `<h1 class="text-xl font-medium text-foreground select-none sm:px-3 m-0">Plugins</h1>` +
        `<div class="flex items-center gap-2.5"><div class="contents"><nav aria-label="Plugins views" class="agy-pill inline-flex items-center h-8 rounded-full border border-border bg-secondary/20 p-0.5 gap-0.5 select-none" data-testid="plugins-tabs">` +
        `<a ${pluginsActiveTab === "browse" ? 'aria-current="page" data-status="active" ' : ""}data-testid="plugins-tab-browse" class="${browseCls}" href="/customizations">Marketplace</a>` +
        `<a ${pluginsActiveTab === "installed" ? 'aria-current="page" data-status="active" ' : ""}data-testid="plugins-tab-installed" class="${installedCls}" href="/customizations/installed">Installed</a>` +
        `</nav></div></div></div>` +
        `<div class="contents"><div class="relative flex items-center gap-2"><div class="min-w-0 flex-1"><div class="flex items-center">` +
        `<div class="agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors" style="background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);">` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="absolute left-2 text-muted-foreground"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/></svg>` +
        `<input type="text" placeholder="Search plugins..." data-testid="customizations-search" class="w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text" value="${escapeChatHtml(pluginsQuery)}" />` +
        `</div></div></div>` +
        `<button class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-lg" aria-label="Filter plugins" aria-haspopup="menu" aria-expanded="false" data-testid="marketplace-filter-button" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700H790q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z"/></svg></button>` +
        `<div data-testid="marketplace-filter-menu" role="menu" data-open="false" hidden style="display:none;flex-direction:column;position:absolute;right:0;top:calc(100% + 6px);z-index:30;" class="hidden min-w-[210px] rounded-xl border border-border bg-card p-1.5 shadow-xl">` +
        `<button type="button" role="menuitemradio" aria-checked="true" data-filter-id="all" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-0 bg-secondary text-foreground font-medium cursor-pointer">All categories</button>` +
        `<button type="button" role="menuitemradio" aria-checked="false" data-filter-id="google-workspace" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-0 bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer">Google Workspace</button>` +
        `<button type="button" role="menuitemradio" aria-checked="false" data-filter-id="build-with-google" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-0 bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer">Build with Google</button>` +
        `<button type="button" role="menuitemradio" aria-checked="false" data-filter-id="developer-tools" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-0 bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer">Developer Tools</button>` +
        `</div>` +
        `</div></div></div></div>` +
        `<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-2 pb-6"><div class="flex flex-col gap-6" data-testid="customizations-marketplace"></div></div></div>`;

      host.querySelector('[data-testid="plugins-tab-browse"]')?.addEventListener("click", (ev) => {
        ev.preventDefault();
        pluginsActiveTab = "browse";
        renderPluginsView();
      });
      host.querySelector('[data-testid="plugins-tab-installed"]')?.addEventListener("click", (ev) => {
        ev.preventDefault();
        pluginsActiveTab = "installed";
        renderPluginsView();
      });
      const filterBtn = host.querySelector('[data-testid="marketplace-filter-button"]');
      const filterMenu = host.querySelector('[data-testid="marketplace-filter-menu"]');
      if (filterBtn && filterMenu) {
        const setFilterMenuOpen = (open) => {
          filterMenu.classList.toggle("hidden", !open);
          if (open) {
            filterMenu.removeAttribute("hidden");
            filterMenu.hidden = false;
          } else {
            filterMenu.setAttribute("hidden", "");
            filterMenu.hidden = true;
          }
          filterMenu.setAttribute("data-open", open ? "true" : "false");
          filterMenu.style.display = open ? "flex" : "none";
          filterBtn.setAttribute("aria-expanded", open ? "true" : "false");
        };
        filterBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const isOpen = filterMenu.getAttribute("data-open") === "true";
          setFilterMenuOpen(!isOpen);
        });
        filterMenu.querySelectorAll("[data-filter-id]").forEach((optBtn) => {
          optBtn.addEventListener("click", () => {
            const fid = optBtn.getAttribute("data-filter-id") || "all";
            pluginsQuery = fid === "all" ? "" : fid.replace(/-/g, " ");
            setFilterMenuOpen(false);
            renderPluginsView();
          });
        });
        document.addEventListener("click", (ev) => {
          if (!filterMenu.contains(ev.target) && !filterBtn.contains(ev.target)) {
            setFilterMenuOpen(false);
          }
        });
      }
      const searchInput = host.querySelector('[data-testid="customizations-search"]');
      if (searchInput) {
        searchInput.addEventListener("input", (ev) => {
          pluginsQuery = String(ev.target.value || "");
          renderPluginsView();
        });
      }
    } else {
      const browseTab = host.querySelector('[data-testid="plugins-tab-browse"]');
      if (browseTab) {
        browseTab.className = browseCls;
        if (pluginsActiveTab === "browse") {
          browseTab.setAttribute("aria-current", "page");
          browseTab.setAttribute("data-status", "active");
        } else {
          browseTab.removeAttribute("aria-current");
          browseTab.removeAttribute("data-status");
        }
      }
      const installedTab = host.querySelector('[data-testid="plugins-tab-installed"]');
      if (installedTab) {
        installedTab.className = installedCls;
        if (pluginsActiveTab === "installed") {
          installedTab.setAttribute("aria-current", "page");
          installedTab.setAttribute("data-status", "active");
        } else {
          installedTab.removeAttribute("aria-current");
          installedTab.removeAttribute("data-status");
        }
      }
      const searchInput = host.querySelector('[data-testid="customizations-search"]');
      if (searchInput && document.activeElement !== searchInput && searchInput.value !== pluginsQuery) {
        searchInput.value = pluginsQuery;
      }
    }
    const cardsHost = host.querySelector('[data-testid="customizations-marketplace"]');
    if (cardsHost) cardsHost.innerHTML = bodyHtml;
  };
  const hidePluginsView = () => {
    const host = document.getElementById("csg-plugins-view");
    if (host) {
      host.classList.add("hidden");
      host.style.display = "none";
      host.setAttribute("aria-hidden", "true");
    }
  };
  window.addEventListener("csg:new-conversation", () => {
    setActiveMainView("home");
    syncUrlForView("home", { explicitNew: true });
  });
  window.addEventListener("csg:open-conversation", () => setActiveMainView("chat"));

  let pluginsCatalogPromise = null;
  const ensurePluginsCatalog = () => {
    if (pluginsCatalog) return Promise.resolve(pluginsCatalog);
    if (!pluginsCatalogPromise) {
      pluginsCatalogPromise = fetch("/assets/plugins/catalog.json", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null))
        .then((cat) => {
          if (cat && Array.isArray(cat.sections) && cat.sections.length) {
            pluginsCatalog = cat;
          } else {
            pluginsCatalogPromise = null;
          }
          return pluginsCatalog;
        })
        .catch(() => {
          pluginsCatalogPromise = null;
          return null;
        });
    }
    return pluginsCatalogPromise;
  };
  /* Eagerly prefetch self-hosted Plugins catalog after first paint (#1981 item 1) */
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => ensurePluginsCatalog(), { timeout: 1500 });
  } else {
    window.setTimeout(() => ensurePluginsCatalog(), 300);
  }

  const openPluginsAndSkillsView = (opts = {}) => {
    const slug = String(opts?.slug || "").trim();
    syncUrlForView("plugins", { fromPopstate: Boolean(opts?.fromPopstate), slug });
    const homeMain = document.getElementById("agy-home");
    if (homeMain) {
      let host = document.getElementById("csg-plugins-view");
      if (!host) {
        host = document.createElement("div");
        host.id = "csg-plugins-view";
        host.className = "flex-1 flex flex-col overflow-hidden h-full min-h-0 w-full bg-background";
        host.style.cssText = "flex:1 1 0%;min-height:0;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;";
        homeMain.appendChild(host);
      }
      host.dataset.csgPluginSlug = slug;
      setActiveMainView("plugins");
      host.style.display = "flex";
      const tryMountMcp = (mod) => {
        const api = window.CSGPluginsMarketplace || (mod && (mod.CSGPluginsMarketplace || mod));
        if (api && typeof api.mount === "function") {
          if (document.body.dataset.csgDestination === "Plugins") {
            api.mount(host, { apiBase: ENV_API_BASE, slug });
            if (slug) {
              window.dispatchEvent(new CustomEvent("csg:plugin-route", { detail: { slug } }));
            }
          }
          return true;
        }
        return false;
      };
      if (tryMountMcp(null)) return;
      import("/ui/mcp/plugins_marketplace.js")
        .then((mod) => {
          if (document.body.dataset.csgDestination !== "Plugins") return;
          if (!tryMountMcp(mod)) {
            renderPluginsView();
          }
        })
        .catch(() => {
          if (document.body.dataset.csgDestination === "Plugins") {
            renderPluginsView();
          }
        });
      return;
    }
    renderPluginsView();
    ensurePluginsCatalog().then((cat) => {
      if (cat && document.body.dataset.csgDestination === "Plugins") renderPluginsView();
    });
    fetch(`${ENV_API_BASE}/api/skills`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.skills)) {
          remoteState.skills = data.skills;
          if (document.body.dataset.csgDestination === "Plugins") renderPluginsView();
        }
      })
      .catch(() => null);
  };

  const ensureMcpHubCss = () => {
    if (document.querySelector('link[href*="/ui/mcp/mcp_hub.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/ui/mcp/mcp_hub.css";
    document.head.appendChild(link);
  };

  let mcpModulesPromise = null;
  const loadMcpHubModules = () => {
    if (!mcpModulesPromise) {
      mcpModulesPromise = Promise.all([
        import("/ui/mcp/mcp_connectors_catalog.js").catch(() => null),
        import("/ui/mcp/mcp_hub_engine.js").catch(() => null),
        import("/ui/mcp/plugins_runtime.js").catch(() => null),
        import("/ui/mcp/mcp_hub_view.js").catch(() => null),
      ]);
    }
    return mcpModulesPromise;
  };

  const openMcpHubView = (opts = {}) => {
    const slug = String(opts?.slug || "").trim();
    syncUrlForView("mcp", { fromPopstate: Boolean(opts?.fromPopstate), slug });
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    ensureMcpHubCss();
    let host = document.getElementById("csg-mcp-view");
    if (!host) {
      host = document.createElement("div");
      host.id = "csg-mcp-view";
      host.className = "flex-1 flex flex-col overflow-hidden h-full min-h-0 w-full bg-background";
      host.style.cssText = "flex:1 1 0%;min-height:0;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;";
      homeMain.appendChild(host);
    }
    host.dataset.csgMcpSlug = slug;
    setActiveMainView("mcp");
    host.style.display = "flex";
    const tryMount = (mod) => {
      const api = window.CSGMcpHubView || (mod && (mod.CSGMcpHubView || mod.default || mod));
      if (api && typeof api.mount === "function") {
        if (document.body.dataset.csgDestination === "McpHub") {
          api.mount(host, { apiBase: ENV_API_BASE, slug });
          if (slug) {
            window.dispatchEvent(new CustomEvent("csg:mcp-route", { detail: { slug } }));
          }
        }
        return true;
      }
      return false;
    };
    if (tryMount(null)) return;
    if (!host.hasChildNodes()) {
      const msg = document.createElement("div");
      msg.style.cssText = "padding:24px;color:var(--muted-foreground,#87888f);font-size:13px;";
      msg.textContent = "Loading MCP Hub...";
      host.appendChild(msg);
    }
    loadMcpHubModules()
      .then((mods) => {
        if (document.body.dataset.csgDestination !== "McpHub") return;
        const viewMod = mods && mods[3];
        if (!tryMount(viewMod)) {
          mcpModulesPromise = null;
          host.textContent = "";
          const err = document.createElement("div");
          err.style.cssText = "padding:24px;color:var(--muted-foreground,#87888f);font-size:13px;";
          err.textContent = "MCP Hub is initializing. Try again in a moment.";
          host.appendChild(err);
        }
      })
      .catch(() => {
        mcpModulesPromise = null;
      });
  };

  /* Automations 1:1 full-pane mount (#1900 item 2, #1929 dedicated host, #1943, #1981, #2018 item 2) */
  let automationsMountInFlight = false;
  let automationsCssPromise = null;
  const isAutomationsCssLoaded = () => {
    const link = document.querySelector('link[href*="automations.css"]');
    if (link && link.sheet) return true;
    try {
      return Array.from(document.styleSheets || []).some(
        (s) => typeof s.href === "string" && s.href.includes("automations.css")
      );
    } catch (_) {
      return Boolean(link && link.sheet);
    }
  };
  const ensureAutomationsCssLoaded = () => {
    if (isAutomationsCssLoaded()) return Promise.resolve();
    if (automationsCssPromise) return automationsCssPromise;
    let link = document.querySelector('link[href*="automations.css"]');
    if (!link && document.head) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/ui/automations/automations.css";
      document.head.appendChild(link);
    }
    if (!link || link.sheet) return Promise.resolve();
    automationsCssPromise = new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      link.addEventListener("load", done, { once: true });
      link.addEventListener("error", done, { once: true });
      setTimeout(done, 2000);
    });
    return automationsCssPromise;
  };
  const openAutomationsView = (opts = {}) => {
    syncUrlForView("automations", { fromPopstate: Boolean(opts?.fromPopstate) });
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    let host = document.getElementById("csg-automations-view");
    if (!host) {
      host = document.createElement("div");
      host.id = "csg-automations-view";
      host.className = "csg-automations-root flex-1 flex flex-col overflow-hidden h-full min-h-0 w-full bg-background";
      host.style.cssText = "flex:1 1 0%;min-height:0;width:100%;height:100%;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;";
      host.setAttribute("data-testid", "sidecars-view");
      host.setAttribute("data-sidecar-type", "automation");
      homeMain.appendChild(host);
    } else {
      host.classList.add("csg-automations-root");
      host.setAttribute("data-testid", "sidecars-view");
      host.setAttribute("data-sidecar-type", "automation");
    }
    setActiveMainView("automations");
    const cssReady = isAutomationsCssLoaded();
    if (!cssReady) {
      host.style.visibility = "hidden";
    }
    host.classList.remove("hidden");
    host.style.display = "flex";
    /* Instant verbatim Automations shell matching automations.js empty state (zero FOUC) */
    if (!host.childElementCount) {
      const tid = "data-testid";
      host.innerHTML =
        `<div class="agy-container">` +
        `<div class="agy-header-row">` +
        `<div class="agy-pad-x"><h1 class="agy-page-title">Automations</h1></div>` +
        `<div class="agy-header-actions agy-pad-x">` +
        `<button type="button" class="agy-btn agy-btn-secondary" data-test` + `id="sidecar-create-with-prompt" data-action="create-with-prompt"><span class="shrink-0 flex items-center"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"></path></svg></span>Create with Prompt</button>` +
        `<button type="button" class="agy-btn agy-btn-secondary" aria-label="Add automation" data-test` + `id="sidecar-new-button" data-action="open-create"><span class="shrink-0 flex items-center"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg></span>New</button>` +
        `</div></div>` +
        `<div class="agy-pad-x"><div class="agy-oauth-callout" ${tid}="remote-automation-oauth-consent-callout">` +
        `<div class="agy-oauth-callout-text"><span class="agy-oauth-callout-icon"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z"></path></svg></span>` +
        `<span>Connect an account so the agent can run automations while you're offline.</span></div>` +
        `<button type="button" class="agy-btn agy-btn-secondary agy-btn-sm agy-btn-rect" ${tid}="remote-automation-authorize-credentials" data-action="authorize-offline-credentials">Connect</button>` +
        `</div></div>` +
        `<div class="agy-pad-x"><section class="agy-remote-chat-card" ${tid}="remote-automation-chat-card" aria-label="Set up remote automation in chat">` +
        `<div class="agy-remote-chat-lead"><span class="agy-remote-chat-icon" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"></path></svg></span>` +
        `<div class="agy-remote-chat-copy"><p class="agy-remote-chat-title">Set up or change a remote automation in chat</p>` +
        `<p class="agy-remote-chat-body">Describe what should run and when - the agent will ask any follow-up questions and configure the schedule for you.</p></div></div>` +
        `<div class="agy-remote-chat-actions"><button type="button" class="agy-btn agy-btn-primary agy-btn-sm" ${tid}="remote-automation-chat-setup" data-action="setup-remote-in-chat"><span class="shrink-0 flex items-center"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"></path></svg></span>Set up in chat</button></div>` +
        `</section></div>` +
        `<div class="agy-search-wrap"></div>` +
        `<div><div class="agy-empty-state" data-testid="sidecar-list-empty"><p class="agy-empty-title">No automations yet</p>` +
        `<p class="agy-empty-body">Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here.</p></div></div>` +
        `</div>`;
    }
    const cssPromise = ensureAutomationsCssLoaded();
    if (!cssReady) {
      cssPromise.then(() => {
        if (document.body.dataset.csgDestination === "Automations") {
          host.style.visibility = "";
        }
      });
    }
    if (host.dataset.csgAutoMounted === "1" || automationsMountInFlight) return;
    automationsMountInFlight = true;
    const doMount = () => {
      automationsMountInFlight = false;
      if (document.body.dataset.csgDestination !== "Automations") return;
      if (window.CSGAutomations && typeof window.CSGAutomations.mount === "function") {
        host.innerHTML = "";
        host.dataset.csgAutoMounted = "1";
        window.CSGAutomations.mount(host);
        host.style.visibility = "";
      }
    };
    if (window.CSGAutomations && typeof window.CSGAutomations.mount === "function") {
      cssPromise.then(() => doMount());
    } else {
      Promise.all([cssPromise, import("/ui/automations/automations.js")])
        .then(() => doMount())
        .catch(() => { automationsMountInFlight = false; });
    }
  };
  const hideAutomationsView = () => {
    const host = document.getElementById("csg-automations-view");
    if (host) {
      host.classList.add("hidden");
      host.style.display = "none";
    }
  };
  const automationsNavBtn = document.getElementById("automations-button");
  if (automationsNavBtn) {
    automationsNavBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openAutomationsView();
    });
  }
  window.addEventListener("csg:skills-updated", (ev) => {
    const list = ev?.detail?.skills || ev?.detail;
    if (Array.isArray(list)) remoteState.skills = list;
  });

  /* Pinned tabs sync into #agy-browser-tabstrip (#1535 A.4, #1609 item 3, #1820) */
  const parseTimestampMs = (ts) => {
    if (!ts) return 0;
    let ms = 0;
    if (typeof ts === "number") ms = ts > 1e12 ? ts : ts * 1000;
    else if (typeof ts === "string") {
      const n = Number(ts);
      ms = Number.isFinite(n) && n > 0 ? (n > 1e12 ? n : n * 1000) : Date.parse(ts);
    }
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  };

  const formatTabAge = (ts) => {
    const ms = parseTimestampMs(ts);
    if (!ms) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return "now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
    return `${Math.floor(diffSec / 86400)}d`;
  };

  const refreshLiveRelativeAges = () => {
    if (document.hidden) return;
    if (window.CSGChatRenderer && typeof window.CSGChatRenderer.refreshRelativeTimestamps === "function") {
      window.CSGChatRenderer.refreshRelativeTimestamps();
    }
    for (const el of document.querySelectorAll(".agy-tab-age[data-csg-ts], #sidebar-pane [data-csg-ts]")) {
      const next = formatTabAge(el.getAttribute("data-csg-ts"));
      if (next && el.textContent !== next) el.textContent = next;
    }
  };

  /* Single visibility-aware 15s real-time ticker (paused when document.hidden, #1820) */
  let relativeAgeTickerTimer = null;
  const scheduleRelativeAgeTicker = () => {
    if (relativeAgeTickerTimer !== null) {
      window.clearTimeout(relativeAgeTickerTimer);
      relativeAgeTickerTimer = null;
    }
    if (document.hidden) return;
    relativeAgeTickerTimer = window.setTimeout(() => {
      relativeAgeTickerTimer = null;
      refreshLiveRelativeAges();
      scheduleRelativeAgeTicker();
    }, 15000);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (relativeAgeTickerTimer !== null) {
        window.clearTimeout(relativeAgeTickerTimer);
        relativeAgeTickerTimer = null;
      }
    } else {
      refreshLiveRelativeAges();
      scheduleRelativeAgeTicker();
    }
  });
  scheduleRelativeAgeTicker();

  const getInitialConversationId = () => {
    if (activeConversationId) return activeConversationId;
    try {
      const u = new URL(window.location.href);
      const c = u.searchParams.get("c");
      if (c) return c;
    } catch (_) {}
    return "";
  };

  const getTabConvId = (tabEl) => {
    if (!tabEl) return "";
    const attrCid = String(tabEl.getAttribute("data-conversation-id") || tabEl.getAttribute("data-conv-id") || "").trim();
    if (attrCid) return attrCid;
    const rawId = String(tabEl.id || "").trim();
    if (rawId.startsWith("pinned-tab-")) return rawId.slice("pinned-tab-".length).trim();
    return "";
  };

  const activateTabElement = (tabEl, strip) => {
    if (!tabEl || !strip) return;
    const cid = getTabConvId(tabEl);
    if (!cid) return;
    const title = tabEl.querySelector(".agy-tab-title")?.textContent?.trim() || tabEl.title || cid;
    for (const sib of strip.querySelectorAll(".agy-tab")) {
      sib.setAttribute("data-active", "0");
      sib.setAttribute("aria-selected", "false");
    }
    tabEl.setAttribute("data-active", "1");
    tabEl.setAttribute("aria-selected", "true");
    setActiveMainView("chat");
    try {
      window.history.replaceState(null, "", "/?c=" + encodeURIComponent(cid));
    } catch (_) {}
    openDevboxConversation(cid, title);
    window.dispatchEvent(new CustomEvent("csg:tab-activated", { detail: { id: cid, conversation_id: cid, title } }));
  };

  /* Single delegated tabstrip handler for click, close, Enter/Space, and Alt+1..9 (#1951 item 1) */
  window.addEventListener("csg:open-command-palette", (ev) => {
    openSearchConversationsPalette(ev?.detail?.mode || "Conversations");
  });

  const locallyUnpinnedTabIds = new Set();

  const setupDelegatedTabstrip = () => {
    const strip = document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") || document.getElementById("agy-tabstrip-tabs");
    if (!strip || strip.dataset.csgDelegatedTabs === "1") return;
    strip.dataset.csgDelegatedTabs = "1";

    const closeBrowserTab = (tabEl) => {
      if (!tabEl) return;
      const cid = String(tabEl.getAttribute("data-conversation-id") || "").trim();
      const wasActive = tabEl.getAttribute("data-active") === "1";
      const nextTab = tabEl.nextElementSibling?.classList.contains("agy-tab")
        ? tabEl.nextElementSibling
        : tabEl.previousElementSibling?.classList.contains("agy-tab")
          ? tabEl.previousElementSibling
          : null;
      const wasPinned = tabEl.getAttribute("data-pinned") !== "0";
      if (cid && wasPinned) {
        locallyUnpinnedTabIds.add(cid);
        fetch(`${ENV_API_BASE}/api/conversations/pin`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: cid, pinned: false }),
        }).catch(() => null);
      }
      tabEl.setAttribute("data-closing", "1");
      window.setTimeout(() => {
        if (tabEl.isConnected) tabEl.remove();
      }, 140);
      if (wasActive) {
        if (nextTab) activateTabElement(nextTab, strip);
        else document.getElementById("new-conversation-button")?.click();
      }
    };

    strip.addEventListener("mousedown", (ev) => {
      if (ev.button === 1 && ev.target && ev.target.closest(".agy-tab")) {
        ev.preventDefault();
      }
    });

    strip.addEventListener("auxclick", (ev) => {
      if (ev.button !== 1) return;
      const tabEl = ev.target && ev.target.closest(".agy-tab");
      if (!tabEl || !strip.contains(tabEl)) return;
      ev.preventDefault();
      ev.stopPropagation();
      closeBrowserTab(tabEl);
    });

    strip.addEventListener("click", (ev) => {
      const tabEl = ev.target && ev.target.closest(".agy-tab");
      if (!tabEl || !strip.contains(tabEl)) return;
      if (ev.target.closest(".agy-tab-close")) {
        ev.stopPropagation();
        closeBrowserTab(tabEl);
        return;
      }
      activateTabElement(tabEl, strip);
    });

    strip.addEventListener("keydown", (ev) => {
      const tabEl = ev.target && ev.target.closest(".agy-tab");
      if (!tabEl || !strip.contains(tabEl)) return;
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activateTabElement(tabEl, strip);
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      if (!/^[1-9]$/.test(ev.key)) return;
      const idx = Number(ev.key) - 1;
      const tabs = Array.from(strip.querySelectorAll(".agy-tab"));
      if (tabs[idx]) {
        ev.preventDefault();
        activateTabElement(tabs[idx], strip);
      }
    });
  };
  setupDelegatedTabstrip();
  preHydrationQueue.flush("tabs");

  const bindTabInteractions = () => {
    setupDelegatedTabstrip();
  };

  /* Stable pinned tab ordering matching tabStrip.js:429-432 (lil xan first + agy.tabStrip.order.v1, #2043 item 1) */
  const TABSTRIP_ORDER_KEY = "agy.tabStrip.order.v1";
  const LIL_XAN_ID = "cc2d7e88-3b3b-467b-84ff-d5587c44944c";
  const isLilXanPinnedTab = (t) => {
    if (!t) return false;
    const cid = String(t.conversation_id || t.id || "").trim().toLowerCase();
    const title = String(t.title || t.name || "").trim().toLowerCase();
    return cid === LIL_XAN_ID || title === "lil xan";
  };
  const readSavedTabOrder = () => {
    try {
      const raw = window.localStorage.getItem(TABSTRIP_ORDER_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x || "").trim()).filter(Boolean);
      if (parsed && Array.isArray(parsed.tabOrder)) return parsed.tabOrder.map((x) => String(x || "").trim()).filter(Boolean);
    } catch (_) {}
    return [];
  };
  const saveTabOrder = (orderedIds) => {
    try {
      let existingObj = null;
      try {
        const raw = window.localStorage.getItem(TABSTRIP_ORDER_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && !Array.isArray(parsed) && typeof parsed === "object") {
            existingObj = parsed;
          }
        }
      } catch (_) {}
      if (existingObj) {
        existingObj.tabOrder = orderedIds;
        window.localStorage.setItem(TABSTRIP_ORDER_KEY, JSON.stringify(existingObj));
        return;
      }
      window.localStorage.setItem(TABSTRIP_ORDER_KEY, JSON.stringify(orderedIds));
    } catch (_) {}
  };

  const parseTabRecencyMs = (t) => {
    if (!t || typeof t !== "object") return 0;
    const raw = t.updated_at_ms ?? t.updated_at ?? t.last_modified_time ?? t.last_user_view_time ?? t.mtime ?? t.ts ?? 0;
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
    const s = String(raw || "").trim();
    if (!s) return 0;
    const num = Number(s);
    if (Number.isFinite(num) && num > 0) return num < 1e12 ? num * 1000 : num;
    const norm = s.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
    const parsed = Date.parse(norm);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const renderPinnedTabs = (tabs) => {
    const strip = document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs") || document.getElementById("agy-tabstrip-tabs");
    if (!strip || !Array.isArray(tabs) || tabs.length === 0) return;
    const rawPinned = tabs.filter((t) => {
      if (!t || t.pinned === false) return false;
      const cid = String(t.conversation_id || t.id || "").trim();
      if (!cid || locallyUnpinnedTabIds.has(cid)) return false;
      const title = String(t.title || t.name || cid || "").trim();
      return Boolean(cid && title);
    });
    if (rawPinned.length === 0) return;
    rawPinned.sort((a, b) => {
      const aLx = isLilXanPinnedTab(a) ? 1 : 0;
      const bLx = isLilXanPinnedTab(b) ? 1 : 0;
      if (aLx !== bLx) return bLx - aLx;
      const diff = parseTabRecencyMs(b) - parseTabRecencyMs(a);
      if (diff !== 0) return diff;
      return String(a.title || a.name || "").localeCompare(String(b.title || b.name || ""));
    });
    const byId = new Map();
    const incomingOrder = [];
    for (const t of rawPinned) {
      const cid = String(t.conversation_id || t.id || "").trim();
      if (!byId.has(cid)) {
        byId.set(cid, t);
        incomingOrder.push(cid);
      }
    }
    const savedOrder = readSavedTabOrder();
    let manualOrderFlag = false;
    try {
      manualOrderFlag = window.localStorage.getItem("agy.tabStrip.manualOrder.v1") === "1";
    } catch (_) {}
    const hasManualOrder = savedOrder.length > 0 && manualOrderFlag;
    const orderedIds = [];
    const seen = new Set();
    if (hasManualOrder) {
      for (const oid of savedOrder) {
        if (byId.has(oid) && !seen.has(oid)) {
          seen.add(oid);
          orderedIds.push(oid);
        }
      }
    }
    for (const oid of incomingOrder) {
      if (!seen.has(oid)) {
        seen.add(oid);
        orderedIds.push(oid);
      }
    }
    const lilXanIdx = orderedIds.findIndex((id) => isLilXanPinnedTab(byId.get(id)));
    if (lilXanIdx > 0) {
      const [lxId] = orderedIds.splice(lilXanIdx, 1);
      orderedIds.unshift(lxId);
    }
    if (orderedIds.length) {
      pendingPrewarmIds = orderedIds.slice();
      maybePrewarmPinned(orderedIds);
    }
    const pinnedOnly = orderedIds.map((id) => byId.get(id)).filter(Boolean);
    const pinnedIds = new Set(orderedIds);
    const currentCid = activeConversationId || getInitialConversationId();

    /* Reconcile: remove any unpinned/placeholder/duplicate tab not in the pinned set, preserving active transient tab (#1681, #3193, #3253, #4122) */
    const seenExisting = new Set();
    for (const existing of Array.from(strip.querySelectorAll(".agy-tab"))) {
      const ecid = String(existing.getAttribute("data-conversation-id") || "").trim();
      if (!ecid || seenExisting.has(ecid)) {
        existing.remove();
        continue;
      }
      seenExisting.add(ecid);
      if (!pinnedIds.has(ecid)) {
        if (currentCid && ecid === currentCid) {
          existing.setAttribute("data-pinned", "0");
          existing.setAttribute("data-active", "1");
          existing.setAttribute("aria-selected", "true");
        } else {
          existing.remove();
        }
      }
    }

    const tabIdleMisses = renderPinnedTabs._idleMisses || (renderPinnedTabs._idleMisses = new Map());
    const isTabRunning = (t) => Boolean(t && (t.is_running === true || t.status === "running" || /running/i.test(String(t.status || ""))));
    const WORKING_RING_HTML = `<span class="agy-tab-status agy-tab-status--working" aria-label="Working"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5" opacity="0.25" /><path d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5" /></svg></span>`;

    for (let idx = 0; idx < pinnedOnly.length; idx++) {
      const t = pinnedOnly[idx];
      const cid = String(t.conversation_id || t.id || "").trim();
      const title = String(t.title || t.name || cid || "").trim();
      const domId = `pinned-tab-${cid}`;
      let tabEl = document.getElementById(domId) || strip.querySelector(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`);
      const tsMs = parseTimestampMs(t.last_user_view_time || t.last_modified_time || t.updated_at || t.timestamp);
      const age = tsMs ? formatTabAge(tsMs) : "";
      const isActive = Boolean(currentCid && currentCid === cid);
      let running = isTabRunning(t);
      /* 2-poll hysteresis on is_running so a single transient poll never flips a running tab to stopped (#2080 item 1) */
      if (running) {
        tabIdleMisses.set(cid, 0);
      } else if (tabEl && tabEl.getAttribute("data-running") === "1") {
        const misses = (tabIdleMisses.get(cid) || 0) + 1;
        if (misses < 2) {
          tabIdleMisses.set(cid, misses);
          running = true;
        } else {
          tabIdleMisses.delete(cid);
        }
      }
      if (!tabEl) {
        tabEl = document.createElement("div");
        tabEl.id = domId;
        tabEl.className = "agy-tab";
        tabEl.setAttribute("role", "tab");
        tabEl.setAttribute("tabindex", "0");
        tabEl.setAttribute("data-active", isActive ? "1" : "0");
        tabEl.setAttribute("data-running", running ? "1" : "0");
        tabEl.setAttribute("aria-selected", isActive ? "true" : "false");
        tabEl.setAttribute("data-tab-id", domId);
        tabEl.setAttribute("data-conversation-id", cid);
        tabEl.title = title;
        const statusHtml = running
          ? WORKING_RING_HTML
          : age
            ? `<span class="agy-tab-age" data-csg-ts="${tsMs}" data-screenshot-volatile="true">${escapeChatHtml(age)}</span>`
            : "";
        tabEl.innerHTML =
          `<span class="agy-tab-title">${escapeChatHtml(title)}</span>` +
          statusHtml +
          `<button type="button" class="agy-tab-close" aria-label="Close tab"><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5" /></svg></button>`;
        strip.appendChild(tabEl);
      } else {
        tabEl.setAttribute("data-active", isActive ? "1" : "0");
        tabEl.setAttribute("data-running", running ? "1" : "0");
        tabEl.setAttribute("aria-selected", isActive ? "true" : "false");
        const titleSpan = tabEl.querySelector(".agy-tab-title");
        if (titleSpan && titleSpan.textContent !== title) titleSpan.textContent = title;
        const existingRing = tabEl.querySelector(".agy-tab-status--working");
        const existingAge = tabEl.querySelector(".agy-tab-age");
        const closeBtn = tabEl.querySelector(".agy-tab-close");
        if (running) {
          if (existingAge) existingAge.remove();
          if (!existingRing && closeBtn) closeBtn.insertAdjacentHTML("beforebegin", WORKING_RING_HTML);
        } else {
          if (existingRing) existingRing.remove();
          if (existingAge) {
            if (tsMs) existingAge.setAttribute("data-csg-ts", String(tsMs));
            if (age && existingAge.textContent !== age) existingAge.textContent = age;
          } else if (age && closeBtn) {
            closeBtn.insertAdjacentHTML("beforebegin", `<span class="agy-tab-age" data-csg-ts="${tsMs}" data-screenshot-volatile="true">${escapeChatHtml(age)}</span>`);
          }
        }
      }
      if (!tabEl.classList.contains("agy-tab--dragging")) {
        const expectedAtIdx = strip.children[idx];
        if (expectedAtIdx !== tabEl) {
          strip.insertBefore(tabEl, expectedAtIdx || null);
        }
      }
      bindTabInteractions(tabEl, strip, cid, title);
    }
    if (currentCid && !pinnedIds.has(currentCid) && (document.body.dataset.csgDestination === "Conversation" || Boolean(getInitialConversationId()))) {
      ensureActiveTabInStrip(currentCid, convMetaCache.get(currentCid)?.title || "");
    }
  };

  /* Restore signed-in Darcy greeting & sidebar account footer + auto-bootstrap HMAC SSR cookie (#2043, #2153 item 1, #3040, #3389) */
  let ssrSessionBootstrapped = false;
  let triggerPostAuthHydration = null;
  const isSshConnectedOrAuthed = () => {
    if (window.__CSG_SSR_STATE__?.authenticated === true || remoteState.connected === true) return true;
    try {
      const ssrEl = document.getElementById("__CSG_SSR_STATE__");
      if (ssrEl && ssrEl.textContent) {
        const parsed = JSON.parse(ssrEl.textContent);
        if (parsed && parsed.authenticated === true) {
          window.__CSG_SSR_STATE__ = parsed;
          return true;
        }
      }
    } catch (_) {}
    return false;
  };
  const syncSshFooterVisibility = () => {
    const sshFooterBtn = document.getElementById("csg-ssh-footer-btn");
    if (sshFooterBtn) {
      sshFooterBtn.hidden = false;
      sshFooterBtn.style.display = "";
      const mode = String(firejailState.mode || "browser").trim().toLowerCase();
      const curHost = getActiveHostId();
      const isBrowser = mode === "browser" || curHost === "browser";
      const sshLbl = sshFooterBtn.querySelector('[data-ssh-label="1"]');
      const iconSlot = sshFooterBtn.querySelector('[data-target-icon="1"]');
      if (isBrowser) {
        if (sshLbl && !(sshLbl.textContent || "").trim()) sshLbl.textContent = "Browser";
        if (iconSlot && !iconSlot.querySelector("[data-chrome-icon]")) iconSlot.innerHTML = TRUST_ICONS.chrome;
        sshFooterBtn.setAttribute("aria-label", "Workspace switcher: Browser");
      } else if (isRealHostId(curHost)) {
        if (sshLbl && (!(sshLbl.textContent || "").trim() || sshLbl.textContent.trim() === "Connect Remote")) {
          sshLbl.textContent = `SSH: ${curHost}`;
          sshFooterBtn.setAttribute("aria-label", `Remote host switcher: SSH: ${curHost}`);
        }
      }
    }
    syncJailFooterVisibility();
  };
  const WORKSPACE_FOLDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 w-4 h-4" data-project-icon="folder"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>';
  const WORKSPACE_FOLDER_OFF_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 w-4 h-4" data-project-icon="folder_off"><path d="M852.92-220.08L800-273V-627.69q0-5.39-3.46-8.85T787.69-640H434l-80-80l-60-60h85.54l80,80H787.69Q818-700 839-679t21,51.31v375.38q0,9.08-1.62,17.23t-5.46,15ZM825.54-49.54L695.08-180H172.31Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H180l60,60H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46H635.08L64.93-810.77l42.15-42.15L868.31-91.69L825.54-49.54ZM395.69-480ZM577-497Z"></path></svg>';

  const syncWorkspaceChipIcon = (isNone) => {
    const btn = document.getElementById("csg-workspace-picker");
    const lbl = document.getElementById("csg-workspace-label");
    if (!btn) return;
    btn.dataset.projectSelection = isNone ? "none" : "project";
    const iconWrap = btn.querySelector('[data-icon="project"], [data-icon]') ||
      (btn.firstElementChild && btn.firstElementChild.tagName === "SPAN" && btn.firstElementChild !== lbl
        ? btn.firstElementChild
        : null);
    if (iconWrap) {
      iconWrap.setAttribute("data-icon", "project");
      iconWrap.innerHTML = isNone ? WORKSPACE_FOLDER_OFF_SVG : WORKSPACE_FOLDER_SVG;
    }
  };

  const isNeutralProjectLabel = (val) => {
    const s = String(val || "").trim().toLowerCase();
    return !s || s === "no project" || s === "project" || s === "select project";
  };
  const syncDefaultWorkspaceLabel = (projects) => {
    if (!window.__CSG_SSR_STATE__ || window.__CSG_SSR_STATE__.authenticated !== true) return;
    try {
      const saved = window.localStorage.getItem("csg_active_project");
      if (saved && !isNeutralProjectLabel(saved)) return;
    } catch (_) {}
    const wsLabel = document.getElementById("csg-workspace-label");
    const wsBtn = document.getElementById("csg-workspace-picker");
    if (!wsLabel) return;
    const cur = String(wsLabel.textContent || "").trim();
    if (cur && !isNeutralProjectLabel(cur)) return;
    const srcList = Array.isArray(projects)
      ? projects
      : (Array.isArray(window.csgSyncedProjects)
        ? window.csgSyncedProjects
        : (Array.isArray(window.__CSG_SSR_STATE__?.projects) ? window.__CSG_SSR_STATE__.projects : []));
    const names = srcList
      .map((p) => (typeof p === "string" ? p : String(p?.name || p?.id || "")))
      .map((n) => n.trim())
      .filter((n) => n && !isNeutralProjectLabel(n));
    if (!names.length) {
      wsLabel.textContent = "Select project";
      if (wsBtn) wsBtn.setAttribute("aria-label", "Select project");
      syncWorkspaceChipIcon(true);
      return;
    }
    const chosen = names[0];
    wsLabel.textContent = chosen;
    if (wsBtn) wsBtn.setAttribute("aria-label", `Select project, current: ${chosen}`);
    syncWorkspaceChipIcon(false);
    window.dispatchEvent(new CustomEvent("csg:workspace-branch-sync", { detail: { project: chosen } }));
  };

  let sidebarFooterHydrating = false;
  const syncSignedInGreetingAndFooter = () => {
    bootstrapSsrSessionOnce();
    syncSshFooterVisibility();
    if (!window.__CSG_SSR_STATE__ || window.__CSG_SSR_STATE__.authenticated !== true) {
      return;
    }
    syncDefaultWorkspaceLabel();
    const footerEl = document.getElementById("sidebar-footer");
    if (
      footerEl &&
      (footerEl.getAttribute("data-authenticated") === "false" ||
        footerEl.hidden ||
        !document.getElementById("sidebar-account-footer-button"))
    ) {
      if (!sidebarFooterHydrating) {
        sidebarFooterHydrating = true;
        import("/ui/components/sidebar_shell.mjs")
          .then((mod) => {
            if (!mod || typeof mod.renderSshFooterHtml !== "function") return;
            const liveFooter = document.getElementById("sidebar-footer");
            if (!liveFooter) return;
            const acct = (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.account) || {};
            const activeHost = getActiveHostId();
            const html = mod.renderSshFooterHtml({
              authenticated: true,
              sshHost: isRealHostId(activeHost) ? activeHost : "",
              account: {
                name: String(acct.name || acct.display_name || "Darcy Reed"),
                tier: String(acct.tier || acct.plan || "Ultra"),
                avatarUrl: String(acct.avatar_url || acct.avatar || "/ui/accounts/avatar.png"),
              },
            });
            if (html) {
              liveFooter.outerHTML = html;
              syncSshFooterVisibility();
              if (typeof mountSshFooterRow === "function") mountSshFooterRow();
              if (typeof syncExecutionTargetUi === "function") {
                syncExecutionTargetUi({ mode: firejailState.mode, host: getActiveHostId(), jail: getActiveJailName() });
              }
              if (typeof window.csgMountProfileDropdown === "function") window.csgMountProfileDropdown();
              if (typeof setupVerbatimProfileDropdown === "function") setupVerbatimProfileDropdown();
            }
          })
          .catch(() => {})
          .finally(() => {
            sidebarFooterHydrating = false;
          });
      }
      return;
    }
    const titleEl = document.getElementById("home-greeting-title") || document.querySelector("#home-greeting h1");
    if (titleEl && titleEl.textContent !== "Hey Darcy, where should we pick up?") {
      titleEl.textContent = "Hey Darcy, where should we pick up?";
    }
    const acctBtn = document.getElementById("sidebar-account-footer-button");
    if (acctBtn) {
      acctBtn.setAttribute("aria-label", "Account menu: Darcy Reed, Ultra");
      acctBtn.setAttribute("title", "Darcy Reed - Ultra");
      const avatarEl = document.getElementById("sidebar-account-avatar");
      if (avatarEl && !avatarEl.querySelector("img.agy-sidebar-profile-avatar")) {
        avatarEl.innerHTML =
          '<img class="agy-sidebar-profile-avatar h-full w-full object-cover" src="/ui/accounts/avatar.png" alt="Darcy Reed" draggable="false" referrerpolicy="no-referrer" width="24" height="24" />';
      }
      const nameEl = document.getElementById("sidebar-account-name");
      if (nameEl) {
        const nameTxt = (nameEl.textContent || "").trim();
        if (!nameTxt || nameTxt === "Sign in") nameEl.textContent = "Darcy Reed";
      }
      const tierEl = document.getElementById("sidebar-account-tier");
      if (tierEl) {
        const tierTxt = (tierEl.textContent || "").trim();
        if (!tierTxt || tierTxt === "Guest" || tierTxt === "Ultra") tierEl.innerHTML = "&middot; Ultra";
      }
      for (const span of acctBtn.querySelectorAll("span")) {
        const txt = (span.textContent || "").trim();
        if (txt === "Sign in") span.textContent = "Darcy Reed";
        else if (txt === "Guest") span.innerHTML = "&middot; Ultra";
      }
    }
    syncSshFooterVisibility();
  };
  const SSR_SESSION_RETRY_DELAYS_MS = [300, 600, 1200, 1200];
  let ssrSessionRetryCount = 0;
  let ssrSessionRetryTimer = null;
  let ssrSessionInFlight = false;
  const isExplicitGuestSession = () => Boolean(
    window.__CSG_SSR_STATE__ &&
    window.__CSG_SSR_STATE__.authenticated === false &&
    !remoteState.connected &&
    !window.__APP_CONFIG__
  );
  const isStaticHostSession = () => {
    try {
      if (window.__CSG_SSR_STATE__ || window.__APP_CONFIG__) return false;
      if (window.sessionStorage && window.sessionStorage.getItem("csg.staticHost.v1") === "1") {
        return true;
      }
      const host = String((window.location && window.location.hostname) || "").toLowerCase();
      if (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev")) {
        return true;
      }
      if (!document.getElementById("__CSG_SSR_STATE__") && !remoteState.connected) {
        return true;
      }
    } catch (_) {}
    return false;
  };
  const bootstrapSsrSessionOnce = () => {
    if (ssrSessionBootstrapped || ssrSessionInFlight) return;
    const ssr = window.__CSG_SSR_STATE__;
    if (ssr && ssr.authenticated) {
      ssrSessionBootstrapped = true;
      return;
    }
    if (isStaticHostSession()) {
      syncSshFooterVisibility();
      return;
    }
    if (isExplicitGuestSession()) {
      let hasSyncTok = false;
      try { hasSyncTok = Boolean(window.localStorage.getItem("csg.sync.token.v1")); } catch (_) {}
      if (!hasSyncTok) {
        syncSshFooterVisibility();
        return;
      }
    }
    ssrSessionInFlight = true;
    const scheduleSessionRetry = () => {
      if (ssrSessionBootstrapped || ssrSessionRetryCount >= SSR_SESSION_RETRY_DELAYS_MS.length) {
        syncSshFooterVisibility();
        return;
      }
      const delay = SSR_SESSION_RETRY_DELAYS_MS[ssrSessionRetryCount++];
      if (ssrSessionRetryTimer !== null) window.clearTimeout(ssrSessionRetryTimer);
      ssrSessionRetryTimer = window.setTimeout(() => {
        ssrSessionRetryTimer = null;
        bootstrapSsrSessionOnce();
      }, delay);
    };
    fetch("/api/ssr/session", { method: "POST", credentials: "include", headers: { "X-CSG-CSRF": "1" } })
      .then((r) => {
        ssrSessionInFlight = false;
        if (!r || !r.ok) {
          const status = r ? Number(r.status) : 0;
          if (status === 404 || status === 405) {
            try { window.sessionStorage && window.sessionStorage.setItem("csg.staticHost.v1", "1"); } catch (_) {}
            syncSshFooterVisibility();
            return;
          }
          if (status === 502 || status === 503 || status === 504 || status === 0) {
            scheduleSessionRetry();
            return;
          }
          syncSshFooterVisibility();
          return;
        }
        ssrSessionBootstrapped = true;
        ssrSessionRetryCount = 0;
        if (ssrSessionRetryTimer !== null) {
          window.clearTimeout(ssrSessionRetryTimer);
          ssrSessionRetryTimer = null;
        }
        window.__CSG_SSR_STATE__ = { ...(window.__CSG_SSR_STATE__ || {}), authenticated: true };
        if (!window.__APP_CONFIG__ && !new URLSearchParams(location.search).has("legacy")) {
          location.reload();
          return;
        }
        syncSignedInGreetingAndFooter();
        if (typeof triggerPostAuthHydration === "function") {
          triggerPostAuthHydration();
        } else {
          window.queueMicrotask(() => {
            if (typeof triggerPostAuthHydration === "function") triggerPostAuthHydration();
          });
        }
      })
      .catch(() => {
        ssrSessionInFlight = false;
        scheduleSessionRetry();
      });
  };
  syncSshFooterVisibility();
  bootstrapSsrSessionOnce();

  /* Dynamically load /ui/shell/tabstrip_dnd.js after first paint (#2043 item 3) */
  const loadTabstripDnd = () => {
    import("/ui/shell/tabstrip_dnd.js")
      .then(() => {
        if (window.CSGTabstripDnd && typeof window.CSGTabstripDnd.init === "function") {
          window.CSGTabstripDnd.init();
        }
      })
      .catch(() => {});
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(loadTabstripDnd, { timeout: 1200 });
  } else {
    window.setTimeout(loadTabstripDnd, 250);
  }

  /* Visibility-aware 5s live session status refresh for spinning tab wheels & sidebar indicators (#1900 item 3) */
  let statusRefreshTimer = null;
  let statusRefreshInFlight = false;
  const pollLiveSessionStatus = () => {
    if (document.hidden || statusRefreshInFlight) return;
    if (isExplicitGuestSession() || !hasLocalDaemonApi()) return;
    statusRefreshInFlight = true;
    Promise.all([
      fetch(`${ENV_API_BASE}/api/pinned`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${ENV_API_BASE}/api/conversations?limit=40`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([pinnedRes, convRes]) => {
        const pinned = pinnedRes?.pinned || pinnedRes?.tabs || (Array.isArray(pinnedRes) ? pinnedRes : null);
        if (Array.isArray(pinned) && pinned.length) {
          syncSignedInGreetingAndFooter();
          renderPinnedTabs(pinned);
        }
        const convs = convRes?.conversations || (Array.isArray(convRes) ? convRes : null);
        if (Array.isArray(convs) && convs.length) {
          syncSignedInGreetingAndFooter();
          window.dispatchEvent(new CustomEvent("csg:conversations-status-updated", { detail: { conversations: convs } }));
        }
      })
      .finally(() => {
        statusRefreshInFlight = false;
        scheduleLiveStatusRefresh();
      });
  };
  const scheduleLiveStatusRefresh = () => {
    if (statusRefreshTimer !== null) {
      window.clearTimeout(statusRefreshTimer);
      statusRefreshTimer = null;
    }
    if (document.hidden) return;
    statusRefreshTimer = window.setTimeout(() => {
      statusRefreshTimer = null;
      pollLiveSessionStatus();
    }, 5000);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (statusRefreshTimer !== null) {
        window.clearTimeout(statusRefreshTimer);
        statusRefreshTimer = null;
      }
    } else {
      scheduleLiveStatusRefresh();
    }
  });
  scheduleLiveStatusRefresh();

  /* Hydrate immediately from SSR state (__CSG_SSR_STATE__) with zero re-render flash (#1681 item 1) */
  const readSsrState = () => {
    if (window.__CSG_SSR_STATE__ && typeof window.__CSG_SSR_STATE__ === "object") {
      return window.__CSG_SSR_STATE__;
    }
    const scriptEl = document.getElementById("__CSG_SSR_STATE__");
    if (scriptEl && scriptEl.textContent) {
      try {
        const parsed = JSON.parse(scriptEl.textContent);
        window.__CSG_SSR_STATE__ = parsed;
        return parsed;
      } catch (_) {}
    }
    return null;
  };

  const ssrState = readSsrState();
  const initialStrip = document.querySelector("#agy-browser-tabstrip .agy-tabstrip-tabs");
  if (initialStrip) {
    for (const tabEl of Array.from(initialStrip.querySelectorAll(".agy-tab[data-conversation-id]"))) {
      const cid = tabEl.getAttribute("data-conversation-id") || "";
      const title = tabEl.querySelector(".agy-tab-title")?.textContent || cid;
      if (cid) bindTabInteractions(tabEl, initialStrip, cid, title);
    }
  }
  if (ssrState) {
    if (ssrState.authenticated) syncSignedInGreetingAndFooter();
    if (Array.isArray(ssrState.pinned)) {
      rememberConvMeta(ssrState.pinned);
      renderPinnedTabs(ssrState.pinned);
    }
    if (Array.isArray(ssrState.models) && ssrState.models.length) {
      window.csgSyncedModels = ssrState.models;
      window.dispatchEvent(new CustomEvent("csg:models-updated", { detail: { models: ssrState.models } }));
    }
    if (Array.isArray(ssrState.projects) || Array.isArray(ssrState.conversations)) {
      if (Array.isArray(ssrState.projects) && ssrState.projects.length) {
        window.csgSyncedProjects = ssrState.projects;
      }
      if (Array.isArray(ssrState.conversations) && ssrState.conversations.length) {
        rememberConvMeta(ssrState.conversations);
      }
      const nextProjects =
        Array.isArray(ssrState.projects) && ssrState.projects.length
          ? ssrState.projects
          : (Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : []);
      window.dispatchEvent(
        new CustomEvent("csg:sidebar-set-data", {
          detail: { projects: nextProjects, conversations: ssrState.conversations || [] },
        })
      );
    }
    const ssrBootRoute = parseShellRoute();
    const isSpecialPageRoute = ssrBootRoute.view === "plugins" || ssrBootRoute.view === "automations";
    if (ssrState.activeConversationId && !isSpecialPageRoute) {
      const chatSlot = document.getElementById("csg-slot-chat");
      const ssrTurns = Array.isArray(ssrState.active_chat?.turns) ? ssrState.active_chat.turns : [];
      if (chatSlot && (ssrTurns.length > 0 || chatSlot.querySelector(".csg-live-chat-thread"))) {
        const ssrCid = String(ssrState.activeConversationId);
        activeConversationId = ssrCid;
        resumedInitialConv = true;
        document.body.dataset.csgDestination = "Conversation";
        if (ssrState.active_chat && (ssrState.active_chat.title || ssrState.active_chat.project || ssrState.active_chat.workspace)) {
          rememberConvMeta([{
            id: ssrCid,
            title: ssrState.active_chat.title || "",
            project: ssrState.active_chat.project || ssrState.active_chat.workspace || "",
          }]);
        }
        syncActiveBreadcrumbFromCache(ssrCid);
        const curMeta = convMetaCache.get(ssrCid);
        if (!curMeta || !curMeta.project || !curMeta.title) {
          fetchActiveConversationBreadcrumb(ssrCid, activeOpenGen);
        }
        const homeScroll = document.getElementById("home-scroll");
        if (homeScroll) homeScroll.classList.add("hidden");
        chatSlot.classList.remove("hidden");
        const ssrThread = chatSlot.querySelector(".csg-live-chat-thread");
        const ssrTurnSelBoot = `[data-test` + `id="user-message"], [data-test` + `id="agent-response"], .csg-msg-user, .csg-msg-assistant`;
        const hasSsrPreRendered = Boolean(
          chatSlot.getAttribute("data-ssr-chat") === "1" &&
          (!chatSlot.getAttribute("data-ssr-conv-id") || chatSlot.getAttribute("data-ssr-conv-id") === ssrCid) &&
          ssrThread &&
          ssrThread.querySelector(ssrTurnSelBoot)
        );
        persistActiveConversation(ssrCid);
        if (hasSsrPreRendered) {
          /* Wave 61 (#3106): zero-flash in-place SSR hydration, NEVER wipe or replaceChildren() */
          hydrateSsrThreadInPlace(chatSlot, ssrThread, ssrCid);
          ensureScrollToBottomPill(chatSlot);
          observeChatScrollbarCompensation();
          if (typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(syncChatScrollbarCompensation);
          } else {
            syncChatScrollbarCompensation();
          }
          let ssrMaxSeq = Number(ssrState.active_chat?.last_seq || activeLastSeq || 0);
          for (const t of ssrTurns) {
            const s = Number(t?.seq ?? t?.step_index ?? 0);
            if (s > ssrMaxSeq) ssrMaxSeq = s;
          }
          for (const el of ssrThread.querySelectorAll("[data-turn-seq], [data-step-index]")) {
            const s = Number(el.getAttribute("data-turn-seq") || el.getAttribute("data-step-index") || 0);
            if (s > ssrMaxSeq) ssrMaxSeq = s;
          }
          if (ssrMaxSeq > activeLastSeq) activeLastSeq = ssrMaxSeq;
          if (ssrTurns.length > 0) {
            cacheSetConv(ssrCid, { turns: ssrTurns.slice(-60), oldestSeq: activeOldestSeq, lastSeq: activeLastSeq, hasMore: false });
          }
        } else if (ssrState.authenticated && ssrTurns.length > 0) {
          const thread = ensureChatThreadContainer();
          if (thread) {
            const mountSsrTurnsClient = () => {
              if (activeConversationId !== ssrCid || document.body.dataset.csgDestination !== "Conversation") return;
              const frag = document.createDocumentFragment();
              let ssrIdx = 0;
              for (const t of ssrTurns) appendStructuredTurn(frag, t, ssrIdx++, true);
              thread.replaceChildren(frag);
              /* Wave 180: remove sibling SSR [data-testid="chat-thread-turns"] once live thread mounts */
              for (const ssrWrap of Array.from(chatSlot.querySelectorAll('[data-testid="chat-thread-turns"]'))) {
                if (!ssrWrap.closest(".csg-live-chat-thread")) ssrWrap.remove();
              }
              for (const orphan of Array.from(chatSlot.querySelectorAll('[data-testid="agent-response"], [data-testid="user-message"], [data-testid="turn-cards-container"]'))) {
                if (!orphan.closest(".csg-live-chat-thread")) {
                  const wrap =
                    orphan.closest("div.relative.w-full.mx-auto.py-6") ||
                    orphan.closest("div.flex.flex-col.gap-0\\.5.w-full.scroll-mt-4") ||
                    orphan;
                  wrap.remove();
                }
              }
              chatSlot.removeAttribute("data-ssr-chat");
              chatSlot.removeAttribute("data-ssr-conv-id");
              const ssrChatSt = String(ssrState.active_chat?.status || "").toLowerCase();
              const ssrChatRunning = Boolean(
                ssrState.active_chat?.is_running === true ||
                ssrChatSt === "running" ||
                ssrChatSt === "streaming" ||
                activeCoordRunning
              );
              if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
                window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning: ssrChatRunning });
              }
              renderChatTimeline(thread);
              const lastSeq = Number(ssrState.active_chat?.last_seq || activeLastSeq || 0);
              if (lastSeq > activeLastSeq) activeLastSeq = lastSeq;
              cacheSetConv(ssrCid, { turns: ssrTurns.slice(-60), oldestSeq: activeOldestSeq, lastSeq: activeLastSeq, hasMore: false });
              pinChatToBottom(chatSlot, thread, 1500);
            };
            if (window.CSGChatRenderer && typeof window.CSGChatRenderer.renderStreamTurnToElement === "function") {
              mountSsrTurnsClient();
            } else {
              ensureChatRendererReady().then(mountSsrTurnsClient);
            }
          }
        } else if (ssrThread) {
          let ssrBootSeq = Number(ssrState.active_chat?.last_seq || 0);
          if (Array.isArray(ssrTurns)) {
            for (const t of ssrTurns) {
              const s = Number(t?.seq ?? t?.step_index ?? 0);
              if (s > ssrBootSeq) ssrBootSeq = s;
            }
          }
          if (ssrBootSeq > activeLastSeq) activeLastSeq = ssrBootSeq;
          hydrateSsrThreadInPlace(chatSlot, ssrThread, ssrCid);
        }
        /* Apply initial SSR status_summary / running_timers_count / live focus immediately on boot */
        const ssrActiveChat = ssrState.active_chat && typeof ssrState.active_chat === "object" ? ssrState.active_chat : null;
        const ssrOverview = ssrState.overview && typeof ssrState.overview === "object" ? ssrState.overview : null;
        const ssrStatusPayload = {
          ...(ssrOverview || {}),
          ...(ssrActiveChat || {}),
          status_summary: ssrActiveChat?.status_summary || ssrOverview?.status_summary || ssrState.status_summary || "",
          running_timers_count:
            ssrActiveChat?.running_timers_count ??
            ssrOverview?.running_timers_count ??
            ssrState.running_timers_count,
          overview: ssrOverview || undefined,
        };
        if (
          ssrStatusPayload.status ||
          ssrStatusPayload.is_running != null ||
          ssrStatusPayload.status_summary ||
          ssrStatusPayload.running_timers_count != null ||
          ssrStatusPayload.subagents_running != null ||
          ssrStatusPayload.running_subagents_count != null
        ) {
          applyStatusWithHysteresis(ssrStatusPayload, !ssrStatusPayload.is_running);
        }
        /* Reconcile active tab state & mount floating Overview card on SSR boot (#3157, #3193) */
        const ssrTabTitle = ssrState.active_chat?.title || convMetaCache.get(ssrCid)?.title || "";
        ensureActiveTabInStrip(ssrCid, ssrTabTitle);
        window.setTimeout(() => {
          if (activeConversationId === ssrCid && document.body.dataset.csgDestination === "Conversation") {
            mountFloatingOverviewCard(ssrCid);
          }
        }, 0);
        scheduleConversationTail();
      }
    }
  }

  window.addEventListener("csg:pinned-tabs-updated", (ev) => {
    const tabs = ev?.detail?.tabs || ev?.detail?.pinned || ev?.detail;
    renderPinnedTabs(tabs);
  });
  window.addEventListener("csg:remote-hydrated", (ev) => {
    const d = ev?.detail || {};
    const tabs = d.pinned || d.tabs;
    if (d.authenticated || (Array.isArray(tabs) && tabs.length) || (Array.isArray(d.conversations) && d.conversations.length)) {
      syncSignedInGreetingAndFooter();
    }
    if (Array.isArray(tabs) && tabs.length) renderPinnedTabs(tabs);
  });
  const preHydratedPinned = window.csgRemoteHub?.getState?.()?.hydrated?.pinned;
  if (Array.isArray(preHydratedPinned) && preHydratedPinned.length) {
    syncSignedInGreetingAndFooter();
    renderPinnedTabs(preHydratedPinned);
  }

  /* Preferences sync (#1535 A.4, #3705 Overview open-state single source of truth) */
  window.addEventListener("csg:preferences-synced", (ev) => {
    const prefs = ev?.detail?.preferences || ev?.detail;
    if (prefs && prefs.theme) {
      document.body.setAttribute("data-agy-theme", prefs.theme);
      document.body.setAttribute("data-csg-theme", prefs.theme);
    }
    const prefOv = typeof prefs?.overview_open === "boolean"
      ? prefs.overview_open
      : (typeof prefs?.overviewOpen === "boolean" ? prefs.overviewOpen : null);
    if (prefOv !== null) {
      document.body.dataset.overviewOpen = prefOv ? "true" : "false";
      try { window.localStorage.setItem("csg.overview.open", prefOv ? "1" : "0"); } catch (_) {}
      if (overviewHandle && typeof overviewHandle.setOpen === "function") {
        overviewHandle.setOpen(prefOv, { fromSync: true });
      }
    }
  });
  window.addEventListener("csg:overview-toggle", (ev) => {
    if (typeof ev?.detail?.open === "boolean") {
      document.body.dataset.overviewOpen = ev.detail.open ? "true" : "false";
    }
  });
  window.addEventListener("storage", (ev) => {
    if (ev.key !== "csg.overview.open") return;
    const nextOpen = !(ev.newValue === "0" || ev.newValue === "false");
    document.body.dataset.overviewOpen = nextOpen ? "true" : "false";
    if (overviewHandle && typeof overviewHandle.setOpen === "function") {
      overviewHandle.setOpen(nextOpen, { fromSync: true });
    }
  });

  /* Instant one-shot /api/thread/snapshot hydration (#2247 item 2), never wiping SSR lists */
  const hydrateFromThreadSnapshot = (targetCid) => {
    if (!hasLocalDaemonApi()) return Promise.resolve(null);
    const cid = String(targetCid || activeConversationId || ssrState?.activeConversationId || "").trim();
    const qs = cid ? `?id=${encodeURIComponent(cid)}&limit=60` : "?limit=60";
    return Promise.all([
      fetch(`${ENV_API_BASE}/api/thread/snapshot${qs}`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      ensureChatRendererReady(),
    ])
      .then(([snap, renderer]) => {
        if (!snap || typeof snap !== "object" || snap.ok === false) return null;
        if (Array.isArray(snap.pinned) && snap.pinned.length) {
          rememberConvMeta(snap.pinned);
          syncSignedInGreetingAndFooter();
          renderPinnedTabs(snap.pinned);
        }
        const snapProjects = Array.isArray(snap.projects) ? snap.projects : [];
        const snapConvs = Array.isArray(snap.conversations) ? snap.conversations : [];
        if (snapProjects.length) {
          window.csgSyncedProjects = snapProjects;
        }
        if (snapConvs.length) {
          rememberConvMeta(snapConvs);
        }
        if (cid && (snap.title || snap.project || snap.workspace)) {
          rememberConvMeta([{ id: cid, title: snap.title || "", project: snap.project || snap.workspace || "" }]);
        }
        const preservedProjects = snapProjects.length
          ? snapProjects
          : (Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : []);
        if (preservedProjects.length || snapConvs.length) {
          syncSignedInGreetingAndFooter();
          window.dispatchEvent(
            new CustomEvent("csg:sidebar-set-data", {
              detail: { projects: preservedProjects, conversations: snapConvs },
            })
          );
        }
        if (cid && cid === activeConversationId) {
          syncActiveBreadcrumbFromCache(cid);
        }
        if (Array.isArray(snap.models) && snap.models.length) {
          window.csgSyncedModels = snap.models;
          window.dispatchEvent(new CustomEvent("csg:models-updated", { detail: { models: snap.models } }));
        }
        if (snap.diff && typeof snap.diff === "object") {
          window.__csgLatestSnapshotDiff = snap.diff;
        }
        if (cid && cid === activeConversationId) {
          const snapTurns = Array.isArray(snap.turns) ? snap.turns : [];
          let snapLastSeq = Number(snap.last_seq || 0);
          for (const t of snapTurns) {
            const s = Number(t?.seq ?? t?.step_index ?? 0);
            if (s > snapLastSeq) snapLastSeq = s;
          }
          const thread = ensureChatThreadContainer();
          const snapTurnSel = `[data-turn-index], .csg-turn-row, .csg-user-turn, .csg-assistant-turn, [data-test` + `id="user-message"], [data-test` + `id="agent-response"], .csg-msg-user, .csg-msg-assistant`;
          const hasRenderedTurns = Boolean(thread && thread.querySelector(snapTurnSel));
          const tidWf = "data-test" + "id";
          const hadVerbatimDom = Boolean(thread && thread.querySelector(`[${tidWf}="agent-response"], [${tidWf}="worked-for-collapsible"]`));
          const rendererReady = Boolean(renderer && typeof renderer.renderStreamTurnToElement === "function");
          if (snapTurns.length && thread && (!hasRenderedTurns || snapLastSeq > activeLastSeq) && (rendererReady || !hadVerbatimDom)) {
            const chatSlotEl = document.getElementById("csg-slot-chat");
            const prevDist = chatSlotEl
              ? Math.max(0, (chatSlotEl.scrollHeight || 0) - (chatSlotEl.clientHeight || 0) - (chatSlotEl.scrollTop || 0))
              : 0;
            const prevTop = chatSlotEl ? chatSlotEl.scrollTop : 0;
            let didMutateDom = false;
            if (hasRenderedTurns && activeLastSeq > 0) {
              const newer = snapTurns.filter((t) => Number(t?.seq ?? t?.step_index ?? 0) > activeLastSeq);
              if (newer.length > 0) {
                const frag = document.createDocumentFragment();
                let idx = thread.children.length;
                for (const t of newer) appendStructuredTurn(frag, t, idx++, true);
                if (frag.childNodes.length > 0) {
                  thread.appendChild(frag);
                  didMutateDom = true;
                }
              }
            } else if (!hasRenderedTurns || rendererReady) {
              const frag = document.createDocumentFragment();
              let idx = 0;
              for (const t of snapTurns) appendStructuredTurn(frag, t, idx++, true);
              if (frag.childNodes.length > 0) {
                thread.replaceChildren(frag);
                didMutateDom = true;
              }
            }
            const snapSt = String(snap.status || "").toLowerCase();
            const snapIsRunning = snap.is_running === true || snapSt === "running" || snapSt === "streaming";
            if (thread && snapIsRunning) {
              thread.dataset.csgRunning = "1";
              removeChangedFilesCardsFromThread(thread);
            }
            if (didMutateDom) {
              if (window.CSGChatRenderer && typeof window.CSGChatRenderer.mergeConsecutiveWorkedRows === "function") {
                window.CSGChatRenderer.mergeConsecutiveWorkedRows(thread, { isRunning: Boolean(snapIsRunning || activeCoordRunning) });
              }
              normalizeStickerImgUrls(thread);
              if (snapIsRunning) removeChangedFilesCardsFromThread(thread);
              renderChatTimeline(thread);
            }
            if (snapLastSeq > activeLastSeq) activeLastSeq = snapLastSeq;
            const oSeq = Number(snap.oldest_seq || 0);
            if (oSeq > 0 && (activeOldestSeq === 0 || oSeq < activeOldestSeq)) activeOldestSeq = oSeq;
            cacheSetConv(cid, {
              turns: snapTurns.slice(-60),
              oldestSeq: activeOldestSeq,
              lastSeq: activeLastSeq,
              hasMore: Boolean(snap.has_more),
            });
            if (chatSlotEl && didMutateDom) {
              if (!hasRenderedTurns || prevDist <= 40) pinChatToBottom(chatSlotEl, thread, 1500);
              else chatSlotEl.scrollTop = prevTop;
            } else if (thread && hasRenderedTurns) {
              hydrateSsrThreadInPlace(chatSlotEl, thread, cid);
            }
          } else if (thread && hasRenderedTurns) {
            const chatSlotEl = document.getElementById("csg-slot-chat");
            hydrateSsrThreadInPlace(chatSlotEl, thread, cid);
          }
          if (Array.isArray(snap.nav_turns) && snap.nav_turns.length > 0 && thread) {
            renderChatTimeline(thread, snap.nav_turns);
          }
          if (thread && typeof window.CSGChatRenderer?.mountStepsChecklistCard === "function") {
            if (Array.isArray(snap.steps) && snap.steps.length > 0) {
              window.CSGChatRenderer.mountStepsChecklistCard(thread, snap.steps);
            } else {
              const cardSel = "[data-test" + "id=\"steps-checklist-card\"]";
              for (const existing of thread.querySelectorAll(cardSel)) existing.remove();
            }
          }
          const snapStatusLower = String(snap.status || "").toLowerCase();
          if (thread && (snap.is_running === true || snapStatusLower === "running" || snapStatusLower === "streaming")) {
            thread.dataset.csgRunning = "1";
            removeChangedFilesCardsFromThread(thread);
          }
          if (
            snap.status ||
            typeof snap.is_running === "boolean" ||
            snap.subagents ||
            snap.status_summary ||
            snap.running_timers_count != null ||
            snap.overview?.status_summary
          ) {
            const subRunning = Number(snap.subagents_running ?? snap.running_subagents_count ?? snap.subagents?.running ?? 0);
            applyStatusWithHysteresis(
              {
                status: snap.status || (snap.is_running ? "running" : "idle"),
                is_running: Boolean(snap.is_running),
                focus: snap.focus || "",
                status_message: snap.status_message || "",
                tool_summary: snap.tool_summary || snap.toolSummary || "",
                subagents_running: subRunning,
                waiting_subagents_count: snap.waiting_subagents_count ?? snap.subagents?.waiting ?? 0,
                active_goals_count: snap.active_goals_count ?? snap.goals?.active ?? 0,
                background_tasks_count: snap.background_tasks_count ?? 0,
                running_timers_count: snap.running_timers_count ?? snap.runningTimersCount ?? snap.timers_running ?? snap.timers?.running,
                status_summary: snap.status_summary || snap.statusSummary || snap.overview?.status_summary || "",
                step_started_at_ms: Number(snap.step_started_at_ms || 0),
                turn_started_at_ms: Number(snap.turn_started_at_ms || 0),
                overview: snap.overview,
              },
              !snap.is_running
            );
          }
        }
        return snap;
      })
      .catch(() => null);
  };

  /* Auto-retry / background one-shot snapshot hydration with backoff on transient 502/503/network failure (#3040) */
  const BOOT_RETRY_DELAYS_MS = [1000, 2500, 5000, 5000, 5000];
  let bootRetryAttempt = 0;
  let bootRetryTimer = null;

  const hasHydratedSidebarData = () => {
    const convList = document.getElementById("csg-conversations-list");
    const projList = document.getElementById("csg-projects-list");
    const hasConvs = Boolean(convList && convList.querySelector('[data-testid="conversation-row-sidebar"], .agy-sidebar-row'));
    const hasProjs = Boolean(projList && projList.querySelector('.agy-sidebar-row, [data-project-id], [data-project-name]'));
    return hasConvs && hasProjs;
  };

  const runBootHydrationAttempt = () => {
    if (isExplicitGuestSession() || !hasLocalDaemonApi()) return;
    const targetCid = activeConversationId || ssrState?.activeConversationId || getInitialConversationId() || "";
    const hadSidebarBefore = hasHydratedSidebarData();
    const scheduleNextBootRetry = () => {
      if (hasHydratedSidebarData() || bootRetryAttempt >= BOOT_RETRY_DELAYS_MS.length) return;
      const delay = BOOT_RETRY_DELAYS_MS[bootRetryAttempt++];
      if (bootRetryTimer !== null) window.clearTimeout(bootRetryTimer);
      bootRetryTimer = window.setTimeout(() => {
        bootRetryTimer = null;
        runBootHydrationAttempt();
      }, delay);
    };

    hydrateFromThreadSnapshot(targetCid).then((snap) => {
      if (snap && (hasHydratedSidebarData() || (Array.isArray(snap.conversations) && snap.conversations.length) || (Array.isArray(snap.projects) && snap.projects.length))) {
        return;
      }
      if (snap && hadSidebarBefore) return;
      Promise.all([
        fetch(`${ENV_API_BASE}/api/projects`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`${ENV_API_BASE}/api/conversations?limit=40`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`${ENV_API_BASE}/api/pinned`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]).then(([projRes, convRes, pinnedRes]) => {
        const projects = projRes?.projects || (Array.isArray(projRes) ? projRes : []);
        const conversations = convRes?.conversations || (Array.isArray(convRes) ? convRes : []);
        const pinned = pinnedRes?.pinned || pinnedRes?.tabs || (Array.isArray(pinnedRes) ? pinnedRes : []);
        if (pinned.length) renderPinnedTabs(pinned);
        if (projects.length) window.csgSyncedProjects = projects;
        const effectiveProjects = projects.length
          ? projects
          : (Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : []);
        if (effectiveProjects.length || conversations.length) {
          syncSignedInGreetingAndFooter();
          rememberConvMeta(conversations);
          if (effectiveProjects.length) {
            window.csgSyncedProjects = effectiveProjects;
            const listEl = document.getElementById("csg-projects-list");
            if (listEl) {
              for (const em of listEl.querySelectorAll('[data-empty-section="projects"]')) em.remove();
            }
          }
          if (conversations.length) {
            window.csgSyncedConversations = conversations;
          }
          window.dispatchEvent(new CustomEvent("csg:sidebar-set-data", { detail: { projects: effectiveProjects, conversations } }));
          if (targetCid && typeof openDevboxConversation === "function") {
            const slot = document.getElementById("csg-slot-chat");
            const hasTurns = Boolean(slot && slot.querySelector(".csg-msg-user, .csg-msg-assistant, [data-testid='agent-response']"));
            if (!hasTurns) openDevboxConversation(targetCid);
          }
          if (effectiveProjects.length && conversations.length) return;
        }
        scheduleNextBootRetry();
      }).catch(() => {
        scheduleNextBootRetry();
      });
    });
  };

  triggerPostAuthHydration = () => {
    bootRetryAttempt = 0;
    if (bootRetryTimer !== null) {
      window.clearTimeout(bootRetryTimer);
      bootRetryTimer = null;
    }
    runBootHydrationAttempt();
  };
  window.setTimeout(runBootHydrationAttempt, ssrState?.authenticated ? 600 : 120);

  /* Verbatim Antigravity 2.43.1 Multi-Tab Right Side Panel + Chat Link Wiring + Shortcuts (#2032, #2076, #2123) */
  const auxScroller = document.getElementById("side-panel-tab-strip-scroller");
  const auxSlot = document.getElementById("csg-slot-aux");
  const auxStrip = document.getElementById("side-panel-strip");
  const auxOpenHost = document.querySelector("[data-aux-pane-open]");
  let openFileInAuxPane = () => {};
  let openAuxLauncherAndFocus = () => {};
  let closeActiveAuxTab = () => false;
  let reopenClosedAuxTab = () => false;

  if (auxScroller && auxSlot) {
    const remoteBase = ENV_API_BASE;
    const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const auxTabs = [];
    const closedAuxTabs = [];
    let activeAuxTabId = "newTab__empty";
    let auxSearchTimer = null;
    let auxFileAbort = null;
    let auxFileEpoch = 0;
    let auxSearchAbort = null;
    let auxLauncherAbort = null;

    const setAuxPanelOpen = (open) => {
      document.body.dataset.auxOpen = open ? "true" : "false";
      const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
      if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    };

    const focusAuxOverviewSearch = () => {
      if (document.body.dataset.auxOpen !== "true") return;
      if (document.documentElement.getAttribute("data-csg-viewport") === "mobile") return;
      const input = auxSlot.querySelector('[data-testid="aux-pane-overview"] [data-aux-search="1"]');
      if (!input) return;
      window.requestAnimationFrame(() => {
        if (document.body.dataset.auxOpen !== "true" || !input.isConnected) return;
        try {
          input.focus({ preventScroll: true });
        } catch (_) {
          input.focus();
        }
      });
    };

    let lastAuxOpenState = false;
    let activeAuxPaneHandle = null;
    const destroyActiveAuxPaneHandle = () => {
      if (activeAuxPaneHandle && typeof activeAuxPaneHandle.destroy === "function") {
        try {
          activeAuxPaneHandle.destroy();
        } catch {}
      }
      activeAuxPaneHandle = null;
    };
    const syncAuxOpenAttr = () => {
      const isOpen = document.body.dataset.auxOpen === "true";
      const open = isOpen ? "true" : "false";
      const auxToggleBtnEl = document.getElementById("toggle-aux-sidebar");
      if (auxToggleBtnEl) {
        auxToggleBtnEl.setAttribute("aria-expanded", open);
        auxToggleBtnEl.setAttribute("aria-pressed", open);
      }
      if (auxOpenHost) {
        if (auxOpenHost.getAttribute("data-aux-pane-open") !== open) {
          auxOpenHost.setAttribute("data-aux-pane-open", open);
        }
        if (auxOpenHost.getAttribute("data-side-panel-open") !== open) {
          auxOpenHost.setAttribute("data-side-panel-open", open);
        }
      }
      if (isOpen && !lastAuxOpenState) {
        if (!auxSlot.firstElementChild && typeof renderAuxLauncher === "function") {
          renderAuxLauncher(false);
        }
        focusAuxOverviewSearch();
      }
      lastAuxOpenState = isOpen;
    };
    onBodyAttrChange(["data-aux-open"], syncAuxOpenAttr);
    syncAuxOpenAttr();

    const AUX_TAB_ICONS = {
      Hotbox: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="shrink-0"><defs><linearGradient id="tab-jb-cone" x1="5" y1="19" x2="18" y2="6" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#e5dac6"/><stop offset="100%" stop-color="#fbf7ee"/></linearGradient><linearGradient id="tab-jb-filter" x1="3" y1="21" x2="7.5" y2="16.5" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#b88146"/><stop offset="100%" stop-color="#dfb178"/></linearGradient><radialGradient id="tab-jb-ember" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#fff4b8"/><stop offset="50%" stop-color="#ff8a24"/><stop offset="100%" stop-color="#e0311d"/></radialGradient></defs><path d="M18.4 5.2 C18.1 3.7, 19.6 3.1, 19.2 1.7" stroke="#9ca3af" stroke-width="1.25" stroke-linecap="round" opacity="0.7"/><path d="M20.6 6.4 C21.4 5.2, 20.5 4.2, 21.3 3.1" stroke="#9ca3af" stroke-width="1.05" stroke-linecap="round" opacity="0.5"/><path d="M6.2 15.6 L15.9 5.5 L18.7 8.3 L8.6 18.0 Z" fill="url(#tab-jb-cone)" stroke="#a3947c" stroke-width="0.9" stroke-linejoin="round"/><path d="M9.6 12.1 L12.2 14.5 M12.8 8.8 L15.5 11.3" stroke="#cbbda5" stroke-width="0.7" stroke-linecap="round"/><path d="M3.2 18.7 L6.2 15.6 L8.6 18.0 L5.5 21.0 C4.9 21.5, 4.0 21.4, 3.5 20.8 C2.9 20.2, 2.8 19.3, 3.2 18.7 Z" fill="url(#tab-jb-filter)" stroke="#8c5e2d" stroke-width="0.9" stroke-linejoin="round"/><path d="M15.6 5.8 L18.4 8.6 L19.4 7.6 L16.6 4.8 Z" fill="#52525b"/><path d="M16.6 4.8 L19.4 7.6 C20.3 6.8, 20.2 5.4, 19.3 4.6 C18.5 3.8, 17.3 3.9, 16.6 4.8 Z" fill="url(#tab-jb-ember)"/><circle cx="18.3" cy="5.8" r="0.9" fill="#fff7cc" opacity="0.95"/></svg>',
      Swarm: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M480-360q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35Zm0-360q-33 0-56.5-23.5T400-800q0-33 23.5-56.5T480-880q33 0 56.5 23.5T560-800q0 33-23.5 56.5T480-720Zm0 640q-33 0-56.5-23.5T400-160q0-33 23.5-56.5T480-240q33 0 56.5 23.5T560-160q0 33-23.5 56.5T480-80Z"/></svg>',
      Subagents: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><circle cx="5" cy="5" r="1.5"/><circle cx="11" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/><circle cx="11" cy="11" r="1.5"/></svg>',
      Tasks: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm120-80 160-160-160-160-56 56 104 104-104 104 56 56Zm200 0h200v-80H480v80Z"/></svg>',
      Review: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z"/></svg>',
      SideQuestion: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>',
      Files: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"/></svg>',
      Terminal: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-80"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm120-80 160-160-160-160-56 56 104 104-104 104 56 56Zm200 0h200v-80H480v80Z"/></svg>',
    };

    const AUX_PANE_CLOSE_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

    const auxPaneCloseBtnHtml = (tabId, label) =>
      `<button type="button" data-aux-pane-close="${esc(tabId)}" aria-label="Close ${esc(label)}" title="Close ${esc(label)}" class="inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent transition-colors">${AUX_PANE_CLOSE_SVG}</button>`;

    const bindAuxPaneCloseBtn = (tabId) => {
      const closeBtn = auxSlot.querySelector("[data-aux-pane-close]");
      if (closeBtn) {
        closeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          closeAuxTabById(tabId);
        });
      }
    };

    const renderAuxTabStrip = () => {
      const showStrip = auxTabs.length > 0;
      if (auxStrip) {
        auxStrip.setAttribute("data-active-tab-id", activeAuxTabId);
        auxStrip.style.display = showStrip ? "" : "none";
      }
      if (!showStrip) {
        auxScroller.innerHTML = "";
        return;
      }
      const tabsHtml = auxTabs
        .map((t) => {
          const on = t.id === activeAuxTabId;
          const ico = AUX_TAB_ICONS[t.kind] || AUX_TAB_ICONS.Files;
          return (
            `<div role="tab" tabindex="0" aria-selected="${on ? "true" : "false"}" data-aux-tab-wrap="${esc(t.id)}" data-active="${on ? "true" : "false"}" class="csg-aux-tab-pill group relative inline-flex items-center h-7 rounded-md shrink-0 transition-colors ${on ? "text-foreground" : "text-muted-foreground hover:text-foreground"}">` +
            `<button type="button" data-aux-tab="${esc(t.id)}" title="${esc(t.path || t.label)}" class="inline-flex items-center gap-1.5 h-full px-2 text-xs font-medium cursor-pointer border-0 bg-transparent text-inherit max-w-[160px] truncate">${ico}<span class="truncate">${esc(t.label)}</span></button>` +
            `<button type="button" data-aux-close="${esc(t.id)}" aria-label="Close ${esc(t.label)}" title="Close ${esc(t.label)}" class="csg-aux-tab-close inline-flex items-center justify-center w-[18px] h-[18px] rounded text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent">` +
            `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg></button></div>`
          );
        })
        .join("");
      auxScroller.innerHTML =
        tabsHtml +
        `<button type="button" data-aux-home="1" aria-label="New side panel tab" class="inline-flex items-center justify-center h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent shrink-0"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"/></svg></button>`;

      auxScroller.querySelectorAll("[data-aux-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tid = btn.getAttribute("data-aux-tab");
          const tab = auxTabs.find((x) => x.id === tid);
          if (tab) activateAuxTab(tab);
        });
      });
      auxScroller.querySelectorAll("[data-aux-close]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          closeAuxTabById(btn.getAttribute("data-aux-close"));
        });
      });
      auxScroller.querySelector('[data-aux-home="1"]')?.addEventListener("click", () => {
        activeAuxTabId = "newTab__empty";
        renderAuxLauncher(false);
      });
    };

    if (auxScroller.dataset.csgMiddleClickBound !== "1") {
      auxScroller.dataset.csgMiddleClickBound = "1";
      let middleDownTabId = null;
      const findAuxTabId = (target) => {
        const wrap = target && typeof target.closest === "function" ? target.closest("[data-aux-tab-wrap]") : null;
        if (wrap) return wrap.getAttribute("data-aux-tab-wrap");
        const btn = target && typeof target.closest === "function" ? target.closest("[data-aux-tab]") : null;
        return btn ? btn.getAttribute("data-aux-tab") : null;
      };
      auxScroller.addEventListener("mousedown", (e) => {
        if (e.button !== 1) return;
        const tid = findAuxTabId(e.target);
        if (!tid) return;
        e.preventDefault();
        middleDownTabId = tid;
      });
      auxScroller.addEventListener("auxclick", (e) => {
        if (e.button !== 1) return;
        const tid = findAuxTabId(e.target) || middleDownTabId;
        if (!tid) return;
        e.preventDefault();
        e.stopPropagation();
        middleDownTabId = null;
        closeAuxTabById(tid);
      });
      auxScroller.addEventListener("mouseup", (e) => {
        if (e.button !== 1 || !middleDownTabId) return;
        const tid = findAuxTabId(e.target);
        const pendingId = middleDownTabId;
        if (tid && tid === pendingId) {
          e.preventDefault();
          queueMicrotask(() => {
            if (middleDownTabId === pendingId) {
              middleDownTabId = null;
              closeAuxTabById(pendingId);
            }
          });
        } else {
          middleDownTabId = null;
        }
      });
    }

    if (!window.__csgAuxTermMsgBound) {
      window.__csgAuxTermMsgBound = true;
      window.addEventListener("message", (ev) => {
        if (ev.origin !== window.location.origin) return;
        const msg = ev.data;
        if (!msg || typeof msg.type !== "string") return;
        if (msg.type === "csg:terminal-close-panel") {
          closeAuxTabById("aux-terminal");
        } else if (msg.type === "csg:terminal-quote-result" && msg.detail?.ok) {
          const textToInsert = String(msg.detail.formatted || msg.detail.text || "").trim();
          const promptEl =
            document.getElementById("csg-shell-prompt") ||
            document.querySelector('#agent-input-box [contenteditable="true"], #agent-input-box textarea');
          if (promptEl && textToInsert) {
            if ("value" in promptEl) {
              const cur = String(promptEl.value || "").trim();
              promptEl.value = cur ? `${cur}\n${textToInsert}\n` : `${textToInsert}\n`;
            } else {
              const cur = (promptEl.innerText || "").trim();
              promptEl.textContent = cur ? `${cur}\n${textToInsert}\n` : `${textToInsert}\n`;
            }
            promptEl.dispatchEvent(new Event("input", { bubbles: true }));
            promptEl.focus();
          }
        } else if (msg.type === "csg:terminal-side-question-result" && msg.detail?.ok) {
          const qText = String(msg.detail.text || "").trim();
          if (qText && typeof openAuxTabByKind === "function") {
            openAuxTabByKind("SideQuestion", "Side Question", {
              context: { source: "terminal", cwd: msg.detail.cwd || "" },
              initialPrompt: qText,
              conversationId: activeConversationId || ""
            });
          }
        }
      });
    }

    const closeAuxTabById = (tid) => {
      const idx = auxTabs.findIndex((x) => x.id === tid);
      if (idx === -1) return false;
      const [removed] = auxTabs.splice(idx, 1);
      closedAuxTabs.push(removed);
      if (closedAuxTabs.length > 16) closedAuxTabs.shift();
      if (activeAuxTabId === tid) {
        destroyActiveAuxPaneHandle();
        const next = auxTabs[Math.min(idx, auxTabs.length - 1)] || null;
        if (next) {
          activateAuxTab(next);
        } else {
          activeAuxTabId = "newTab__empty";
          renderAuxLauncher(false);
          setAuxPanelOpen(false);
        }
      } else {
        renderAuxTabStrip();
      }
      return true;
    };

    closeActiveAuxTab = () => {
      if (document.body.dataset.auxOpen !== "true") return false;
      if (activeAuxTabId && activeAuxTabId !== "newTab__empty") {
        return closeAuxTabById(activeAuxTabId);
      }
      if (auxTabs.length === 0) {
        setAuxPanelOpen(false);
        return true;
      }
      return closeAuxTabById(auxTabs[auxTabs.length - 1].id);
    };

    reopenClosedAuxTab = () => {
      const tab = closedAuxTabs.pop();
      if (!tab) return false;
      setAuxPanelOpen(true);
      auxTabs.push(tab);
      activateAuxTab(tab);
      return true;
    };

    const renderCodeFileTab = (tab) => {
      activeAuxTabId = tab.id;
      renderAuxTabStrip();
      const cid = tab.conversationId || activeConversationId || "";
      auxSlot.innerHTML = `<div data-testid="aux-pane-files" data-wf-host="1" class="flex flex-col h-full w-full overflow-hidden bg-transparent"></div>`;
      const hostEl = auxSlot.firstElementChild;
      const mountCode = (mod) => {
        const api = (window.CSGWorkspaceFilesView && window.CSGWorkspaceFilesView.mountWorkspaceFilesView)
          ? window.CSGWorkspaceFilesView
          : (mod && (mod.CSGWorkspaceFilesView || mod));
        if (!api || typeof api.mountWorkspaceFilesView !== "function") return false;
        if (activeAuxTabId !== tab.id || !hostEl) return true;
        api.mountWorkspaceFilesView(hostEl, {
          conversationId: cid,
          remoteBase,
          initialFile: tab.path || "",
          startLine: Number(tab.startLine || 0),
          endLine: Number(tab.endLine || 0),
          onClose: () => closeAuxTabById(tab.id)
        });
        return true;
      };
      if (!mountCode(null)) {
        import("/ui/terminal/workspace_files_view.js")
          .then((mod) => { mountCode(mod); })
          .catch(() => {
            if (hostEl && activeAuxTabId === tab.id) {
              hostEl.innerHTML = `<div class="p-3 text-xs text-muted-foreground">Unable to load Workspace Code Viewer.</div>`;
            }
          });
      }
    };

    const renderAuxFilesBrowser = (tab) => {
      activeAuxTabId = tab.id;
      renderAuxTabStrip();
      const cid = tab.conversationId || activeConversationId || "";
      const existingPane = auxSlot.querySelector('[data-testid="aux-pane-files"][data-wf-mode="browser"]');
      if (existingPane && existingPane.dataset.auxFilesConvId === cid) {
        return;
      }
      auxSlot.innerHTML = `<div data-testid="aux-pane-files-host" class="flex flex-col h-full w-full overflow-hidden bg-transparent"></div>`;
      const hostEl = auxSlot.firstElementChild;
      const mountBrowser = (mod) => {
        const api = (window.CSGWorkspaceFilesView && window.CSGWorkspaceFilesView.mountWorkspaceFilesView)
          ? window.CSGWorkspaceFilesView
          : (mod && (mod.CSGWorkspaceFilesView || mod));
        if (!api || typeof api.mountWorkspaceFilesView !== "function") return false;
        if (activeAuxTabId !== tab.id || !hostEl) return true;
        api.mountWorkspaceFilesView(hostEl, {
          conversationId: cid,
          remoteBase,
          onOpenFile: (fp, fOpts) => {
            openFileInAuxPane(fp, fOpts || {});
            return true;
          },
          onClose: () => closeAuxTabById(tab.id)
        });
        return true;
      };
      if (!mountBrowser(null)) {
        import("/ui/terminal/workspace_files_view.js")
          .then((mod) => { mountBrowser(mod); })
          .catch(() => {
            if (hostEl && activeAuxTabId === tab.id) {
              hostEl.innerHTML = `<div class="p-3 text-xs text-muted-foreground">Unable to load Workspace Files.</div>`;
            }
          });
      }
    };

    const fetchAuxDiffJson = async (cid, filePath = "", signal = null) => {
      const qs = new URLSearchParams();
      if (cid) qs.set("id", cid);
      if (filePath) qs.set("file", filePath);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const urls = Array.from(new Set([
        `/api/diff${suffix}`,
        ...(remoteBase ? [`${remoteBase}/api/diff${suffix}`] : [])
      ]));
      const opts = signal
        ? { credentials: "include", cache: "no-store", signal }
        : { credentials: "include", cache: "no-store" };
      for (const u of urls) {
        try {
          const r = await fetch(u, opts);
          if (!r || !r.ok) continue;
          const j = await r.json().catch(() => null);
          if (j && typeof j === "object") return j;
        } catch (err) {
          if (err && err.name === "AbortError") throw err;
        }
      }
      return null;
    };

    const normalizeAuxDiffLines = (f) => {
      const raw = f?.hunks ?? f?.patch ?? f?.diff ?? "";
      if (typeof raw === "string") return raw ? raw.split(/\r?\n/) : [];
      if (Array.isArray(raw)) {
        const out = [];
        for (const h of raw) {
          if (typeof h === "string") out.push(...h.split(/\r?\n/));
          else if (h && typeof h === "object") {
            if (h.header) out.push(String(h.header));
            if (Array.isArray(h.lines)) {
              for (const ln of h.lines) {
                if (typeof ln === "string") out.push(ln);
                else if (ln && typeof ln === "object") {
                  const pfx = ln.type === "add" ? "+" : ln.type === "del" ? "-" : " ";
                  out.push(pfx + String(ln.text ?? ln.content ?? ""));
                }
              }
            } else if (typeof h.content === "string") {
              out.push(...h.content.split(/\r?\n/));
            }
          }
        }
        return out;
      }
      return [];
    };

    const renderAuxDiffHunksHtml = (f) => {
      const lines = normalizeAuxDiffLines(f);
      if (!lines.length) {
        return `<div class="px-3 py-2 font-mono text-[11px] text-muted-foreground">No text diff hunks for this file.</div>`;
      }
      return lines.slice(0, 600).map((l) => {
        if (l.startsWith("@@")) {
          return `<div class="px-2.5 py-0.5 bg-secondary/50 text-muted-foreground font-mono text-[11px] leading-5 whitespace-pre overflow-x-auto">${esc(l)}</div>`;
        }
        if (l.startsWith("+") && !l.startsWith("+++")) {
          return `<div class="px-2.5 text-foreground font-mono text-[11px] leading-5 whitespace-pre overflow-x-auto" style="background:var(--diffEditor-insertedLineBackground, rgba(46,160,67,0.16))">${esc(l)}</div>`;
        }
        if (l.startsWith("-") && !l.startsWith("---")) {
          return `<div class="px-2.5 text-foreground font-mono text-[11px] leading-5 whitespace-pre overflow-x-auto" style="background:var(--diffEditor-removedLineBackground, rgba(248,81,73,0.16))">${esc(l)}</div>`;
        }
        if (l.startsWith("diff --git") || l.startsWith("index ") || l.startsWith("---") || l.startsWith("+++")) {
          return `<div class="px-2.5 text-muted-foreground font-mono text-[11px] leading-5 whitespace-pre overflow-x-auto opacity-75">${esc(l)}</div>`;
        }
        return `<div class="px-2.5 text-secondary-foreground font-mono text-[11px] leading-5 whitespace-pre overflow-x-auto">${esc(l) || " "}</div>`;
      }).join("");
    };

    const renderAuxReviewTab = (tab) => {
      activeAuxTabId = tab.id;
      renderAuxTabStrip();
      const cid = tab.conversationId || activeConversationId || "";
      const revTid = "data-test" + "id";
      const reviewRefreshSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"></path></svg>';
      const reviewFileSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-60"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>';
      auxSlot.innerHTML =
        `<div ${revTid}="aux-pane-review" class="flex flex-col h-full w-full overflow-hidden bg-transparent text-sm">` +
        `<div class="flex items-center justify-between gap-2 px-3 py-2 border-b border-border shrink-0">` +
        `<div class="flex items-center gap-2 min-w-0">` +
        `<span class="font-medium text-foreground text-[13px] truncate">Uncommitted</span>` +
        `<span class="text-[11px] text-muted-foreground tabular-nums" data-aux-status>Loading...</span>` +
        `</div>` +
        `<div class="flex items-center gap-1 shrink-0">` +
        `<button type="button" data-aux-review-refresh="1" aria-label="Refresh changes" title="Refresh changes" class="inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent transition-colors">${reviewRefreshSvg}</button>` +
        auxPaneCloseBtnHtml(tab.id, "Review") +
        `</div>` +
        `</div>` +
        `<div class="flex-1 min-h-0 flex flex-col overflow-hidden">` +
        `<div data-aux-review-tree class="shrink-0 max-h-[38%] overflow-y-auto custom-scrollbar border-b border-border px-2 py-1.5 flex flex-col gap-1.5"></div>` +
        `<div data-aux-review-diff class="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 flex flex-col gap-2"></div>` +
        `</div></div>`;

      bindAuxPaneCloseBtn(tab.id);

      const treeEl = auxSlot.querySelector("[data-aux-review-tree]");
      const diffEl = auxSlot.querySelector("[data-aux-review-diff]");
      const statusEl = auxSlot.querySelector("[data-aux-status]");
      const refreshBtn = auxSlot.querySelector('[data-aux-review-refresh="1"]');
      if (refreshBtn) {
        refreshBtn.addEventListener("click", () => {
          tab.initialDiff = null;
          renderAuxReviewTab(tab);
        });
      }

      const myReviewEpoch = ++auxFileEpoch;
      if (auxFileAbort) {
        try { auxFileAbort.abort(); } catch (_) {}
      }
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      auxFileAbort = ctrl;

      let files = [];
      let activeFilePath = String(tab.focusFile || "");
      const hunksCache = new Map();

      const statusBadge = (st) => {
        const s = String(st || "M").trim().toUpperCase();
        if (s.startsWith("A") || s === "U" || s === "?") return { ch: s === "U" || s === "?" ? "U" : "A", cls: "text-green-500" };
        if (s.startsWith("D")) return { ch: "D", cls: "text-red-500" };
        if (s.startsWith("R")) return { ch: "R", cls: "text-blue-500" };
        return { ch: "M", cls: "text-yellow-500" };
      };

      const renderSelectedDiff = (fileObj, loadingHunks = false) => {
        if (!diffEl || activeAuxTabId !== tab.id || myReviewEpoch !== auxFileEpoch) return;
        if (!fileObj) {
          diffEl.innerHTML = `<div class="text-xs text-muted-foreground px-2 py-4 text-center">No uncommitted changes.</div>`;
          return;
        }
        const fp = String(fileObj.path || fileObj.file || "");
        const add = Number(fileObj.additions ?? fileObj.added ?? 0);
        const del = Number(fileObj.deletions ?? fileObj.removed ?? 0);
        const st = statusBadge(fileObj.status);
        const cached = hunksCache.get(fp);
        const mergedFile = cached ? { ...fileObj, hunks: cached } : fileObj;
        const bodyHtml = loadingHunks
          ? `<div class="px-3 py-3 text-xs text-muted-foreground font-mono">Loading diff hunks...</div>`
          : renderAuxDiffHunksHtml(mergedFile);
        diffEl.innerHTML =
          `<section data-diff-file="${esc(fp)}" class="overflow-hidden rounded-lg border border-border bg-card/60 flex flex-col">` +
          `<div class="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-3 py-1.5 shrink-0">` +
          `<span class="font-mono text-xs text-foreground truncate" title="${esc(fp)}">${esc(fp)}</span>` +
          `<span class="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums">` +
          `<span class="text-green-500">+${add}</span>` +
          `<span class="text-red-500">-${del}</span>` +
          `<span class="font-bold ${st.cls}">${st.ch}</span>` +
          `<button type="button" data-aux-diff-open="${esc(fp)}" class="px-1.5 py-0.5 rounded bg-secondary text-foreground text-[11px] hover:opacity-90 cursor-pointer border-0">Open</button>` +
          `</span></div>` +
          `<div class="py-1 overflow-x-auto custom-scrollbar">${bodyHtml}</div>` +
          `</section>`;
        const openBtn = diffEl.querySelector("[data-aux-diff-open]");
        if (openBtn) {
          openBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            openFileInAuxPane(openBtn.getAttribute("data-aux-diff-open"));
          });
        }
      };

      const selectFile = async (fp) => {
        activeFilePath = fp;
        tab.focusFile = fp;
        drawTree();
        const fileObj = files.find((x) => String(x.path || x.file || "") === fp) || files[0];
        if (!fileObj) {
          renderSelectedDiff(null, false);
          return;
        }
        const existingLines = normalizeAuxDiffLines(fileObj);
        if (existingLines.length > 0) {
          hunksCache.set(fp, fileObj.hunks ?? fileObj.patch ?? fileObj.diff);
          renderSelectedDiff(fileObj, false);
          return;
        }
        if (hunksCache.has(fp)) {
          renderSelectedDiff(fileObj, false);
          return;
        }
        renderSelectedDiff(fileObj, true);
        try {
          const single = await fetchAuxDiffJson(cid, fp, ctrl ? ctrl.signal : null);
          if (myReviewEpoch !== auxFileEpoch || activeAuxTabId !== tab.id) return;
          const matched = Array.isArray(single?.files)
            ? (single.files.find((x) => String(x.path || x.file || "") === fp) || single.files[0])
            : null;
          const hunksVal = matched?.hunks ?? matched?.patch ?? matched?.diff ?? single?.diff ?? single?.patch ?? "";
          hunksCache.set(fp, hunksVal);
          if (activeFilePath === fp) {
            renderSelectedDiff(fileObj, false);
          }
        } catch (err) {
          if (err && err.name === "AbortError") return;
          if (myReviewEpoch === auxFileEpoch && activeAuxTabId === tab.id && activeFilePath === fp) {
            renderSelectedDiff(fileObj, false);
          }
        }
      };

      const renderFileRow = (f) => {
        const fp = String(f.path || f.file || "");
        const isActive = fp === activeFilePath;
        const base = fp.split("/").pop() || fp;
        const dir = fp.includes("/") ? fp.slice(0, fp.lastIndexOf("/")) : "";
        const add = Number(f.additions ?? f.added ?? 0);
        const del = Number(f.deletions ?? f.removed ?? 0);
        const st = statusBadge(f.status);
        return (
          `<button type="button" data-aux-review-file="${esc(fp)}" title="${esc(fp)}" class="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left border-0 cursor-pointer text-xs transition-colors ${isActive ? "bg-secondary text-foreground" : "bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground"}">` +
          `${reviewFileSvg}<span class="min-w-0 flex-1 truncate">${esc(base)}${dir ? `<span class="ml-1.5 text-[11px] text-muted-foreground">${esc(dir)}</span>` : ""}</span>` +
          `<span class="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums shrink-0">${add ? `<span class="text-green-500">+${add}</span>` : ""}${del ? `<span class="text-red-500">-${del}</span>` : ""}</span>` +
          `<span class="w-3.5 text-center font-mono text-[11px] font-bold shrink-0 ${st.cls}">${st.ch}</span>` +
          `</button>`
        );
      };

      const drawTree = () => {
        if (!treeEl || activeAuxTabId !== tab.id || myReviewEpoch !== auxFileEpoch) return;
        if (!files.length) {
          treeEl.style.display = "none";
          treeEl.innerHTML = "";
          return;
        }
        treeEl.style.display = "";
        const stagedFiles = files.filter((f) => f && (f.staged === true || String(f.group || "").toLowerCase() === "staged"));
        const unstagedFiles = files.filter((f) => !(f && (f.staged === true || String(f.group || "").toLowerCase() === "staged")));
        const sections = [];
        if (stagedFiles.length > 0) {
          sections.push(
            `<div class="flex flex-col gap-0.5">` +
            `<div class="flex items-center justify-between px-2 py-0.5 text-[11px] font-medium text-muted-foreground"><span>Staged Changes</span><span>${stagedFiles.length}</span></div>` +
            stagedFiles.map(renderFileRow).join("") +
            `</div>`
          );
        }
        sections.push(
          `<div class="flex flex-col gap-0.5">` +
          `<div class="flex items-center justify-between px-2 py-0.5 text-[11px] font-medium text-muted-foreground"><span>Changes</span><span>${unstagedFiles.length}</span></div>` +
          unstagedFiles.map(renderFileRow).join("") +
          `</div>`
        );
        treeEl.innerHTML = sections.join("");
        treeEl.querySelectorAll("[data-aux-review-file]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const fp = btn.getAttribute("data-aux-review-file") || "";
            if (fp) selectFile(fp);
          });
        });
      };

      const applyDiffPayload = (data) => {
        if (myReviewEpoch !== auxFileEpoch || activeAuxTabId !== tab.id) return;
        files = Array.isArray(data?.files) ? data.files : [];
        const totalAdd = Number(data?.total_additions ?? data?.added ?? files.reduce((a, f) => a + Number(f.additions ?? f.added ?? 0), 0));
        const totalDel = Number(data?.total_deletions ?? data?.removed ?? files.reduce((a, f) => a + Number(f.deletions ?? f.removed ?? 0), 0));
        if (statusEl) {
          statusEl.innerHTML = `${files.length} changed` + (totalAdd || totalDel ? ` <span class="text-green-500">+${totalAdd}</span> <span class="text-red-500">-${totalDel}</span>` : "");
        }
        if (!files.length) {
          drawTree();
          const rawDiff = String(data?.diff || data?.patch || "").trim();
          if (rawDiff && diffEl) {
            diffEl.innerHTML = `<div class="rounded-lg border border-border py-1 overflow-x-auto">${renderAuxDiffHunksHtml({ hunks: rawDiff })}</div>`;
          } else {
            renderSelectedDiff(null, false);
          }
          return;
        }
        const initialTarget = (activeFilePath && files.some((x) => String(x.path || x.file || "") === activeFilePath))
          ? activeFilePath
          : String(files[0].path || files[0].file || "");
        selectFile(initialTarget);
      };

      if (tab.initialDiff && Array.isArray(tab.initialDiff.files) && tab.initialDiff.files.length > 0) {
        applyDiffPayload(tab.initialDiff);
        return;
      }

      fetchAuxDiffJson(cid, "", ctrl ? ctrl.signal : null)
        .then((data) => {
          if (myReviewEpoch !== auxFileEpoch || activeAuxTabId !== tab.id) return;
          if (auxFileAbort === ctrl) auxFileAbort = null;
          if (!data) {
            if (statusEl) statusEl.textContent = "unavailable";
            if (diffEl) diffEl.innerHTML = `<div class="text-xs text-muted-foreground p-2">Unable to load diff right now. Click Review again to retry.</div>`;
            return;
          }
          applyDiffPayload(data);
        })
        .catch((err) => {
          if (err && err.name === "AbortError") return;
          if (myReviewEpoch !== auxFileEpoch || activeAuxTabId !== tab.id) return;
          if (statusEl) statusEl.textContent = "offline";
          if (diffEl) diffEl.innerHTML = `<div class="text-xs text-muted-foreground p-2">Unable to load diff.</div>`;
        });
    };

    const renderAuxListTab = (tab) => {
      activeAuxTabId = tab.id;
      renderAuxTabStrip();
      const isSub = tab.kind === "Subagents";
      const cid = tab.conversationId || activeConversationId || getInitialConversationId() || "";
      tab.conversationId = cid;
      auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-aux-list-host="${isSub ? "subagents" : "tasks"}"></div>`;
      const listHost = auxSlot.firstElementChild;
      const mountRich = (mod) => {
        const api = window.CSGSubagentsTasksView || mod;
        const mountFn = isSub ? api?.mountSubagentsListView : api?.mountBackgroundTasksListView;
        if (typeof mountFn !== "function") return false;
        if (activeAuxTabId !== tab.id || !listHost || !listHost.isConnected) return true;
        const handle = mountFn(listHost, {
          conversationId: cid,
          remoteBase,
          onBack: () => openAuxTabByKind("Overview", "Overview"),
          onOpenConversation: (agent) => {
            const sid = String(agent?.id || agent?.conversation_id || "");
            if (sid && typeof openDevboxConversation === "function") openDevboxConversation(sid);
          },
          onOpenTerminal: () => openAuxTabByKind("Terminal", "Terminal")
        });
        if (isSub && tab.focusSubagent && handle && typeof handle.openDetail === "function") {
          const target = tab.focusSubagent;
          tab.focusSubagent = null;
          handle.openDetail(target);
        } else if (!isSub && tab.focusTask && handle && typeof handle.openDetail === "function") {
          const target = tab.focusTask;
          tab.focusTask = null;
          handle.openDetail(target);
        }
        return true;
      };
      if (!mountRich(null)) {
        import("/ui/terminal/subagents_tasks_view.js")
          .then((mod) => {
            if (mod && !window.CSGSubagentsTasksView) window.CSGSubagentsTasksView = mod;
            mountRich(mod);
          })
          .catch(() => {});
      }
    };

    const activateAuxTab = (tab) => {
      if (!tab) return;
      destroyActiveAuxPaneHandle();
      if (tab.kind === "file") return renderCodeFileTab(tab);
      if (tab.kind === "Terminal") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        const wsName = document.getElementById("csg-workspace-label")?.textContent?.trim() || "";
        const termSrc = wsName && !/\s/.test(wsName)
          ? `/ui/terminal/index.html?cwd=${encodeURIComponent("/home/dev/src/" + wsName)}`
          : "/ui/terminal/index.html";
        auxSlot.innerHTML =
          `<div data-testid="aux-pane-terminal" class="flex flex-col h-full w-full bg-transparent">` +
          `<div data-testid="aux-terminal-nav" class="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 border-b border-border/60 bg-transparent">` +
          `<button type="button" data-aux-back-overview="1" aria-label="Back to Overview" title="Back to Overview" class="inline-flex items-center gap-1 h-6 px-2 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent transition-colors">` +
          `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M560-240 320-480l240-240 56 56-184 184 184 184-56 56Z"/></svg>` +
          `<span>Overview</span></button>` +
          `</div>` +
          `<iframe src="${termSrc}" title="Integrated Terminal" allowtransparency="true" style="background:transparent;" class="w-full h-full border-0 flex-1 min-h-0 bg-transparent"></iframe></div>`;
        auxSlot.querySelector('[data-aux-back-overview="1"]')?.addEventListener("click", () => {
          activeAuxTabId = "newTab__empty";
          renderAuxLauncher(false);
        });
        return;
      }
      if (tab.kind === "Hotbox") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-hotbox-host="1"></div>`;
        const hotboxHost = auxSlot.firstElementChild;
        const cid = activeConversationId || getInitialConversationId() || "";
        const mountFn =
          window.CSGHotboxPanel && typeof window.CSGHotboxPanel.mountHotboxPanel === "function"
            ? window.CSGHotboxPanel.mountHotboxPanel
            : null;
        if (mountFn) {
          mountFn(hotboxHost, cid, { remoteBase });
        } else {
          import("/ui/terminal/hotbox_panel.js")
            .then((mod) => {
              if (mod && typeof mod.mountHotboxPanel === "function" && !window.CSGHotboxPanel) {
                window.CSGHotboxPanel = mod;
              }
              const fn =
                (window.CSGHotboxPanel && typeof window.CSGHotboxPanel.mountHotboxPanel === "function"
                  ? window.CSGHotboxPanel.mountHotboxPanel
                  : null) || (mod && typeof mod.mountHotboxPanel === "function" ? mod.mountHotboxPanel : null);
              if (typeof fn === "function" && activeAuxTabId === tab.id) fn(hotboxHost, cid, { remoteBase });
            })
            .catch(() => {});
        }
        return;
      }
      if (tab.kind === "Swarm") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-swarm-host="1"></div>`;
        const swarmHost = auxSlot.firstElementChild;
        const cid = tab.conversationId || activeConversationId || getInitialConversationId() || "";
        if (typeof window.csgRenderSwarmPanel === "function") {
          window.csgRenderSwarmPanel(swarmHost, cid, { remoteBase });
        } else {
          import("/ui/terminal/swarm_panel.js")
            .then((mod) => {
              const fn = window.csgRenderSwarmPanel || mod?.renderSwarmPanel || mod?.csgRenderSwarmPanel;
              if (typeof fn === "function" && !window.csgRenderSwarmPanel) window.csgRenderSwarmPanel = fn;
              if (typeof fn === "function" && activeAuxTabId === tab.id && swarmHost && swarmHost.isConnected) {
                fn(swarmHost, cid, { remoteBase });
              }
            })
            .catch(() => {});
        }
        return;
      }
      if (tab.kind === "Files") return renderAuxFilesBrowser(tab);
      if (tab.kind === "Review") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-review-host="1"><div class="p-4 text-xs text-muted-foreground">Loading diff...</div></div>`;
        const revHost = auxSlot.firstElementChild;
        const cid = tab.conversationId || activeConversationId || getInitialConversationId() || "";
        const mountRev = (mod) => {
          const fn =
            (window.CSGReviewDiffView && typeof window.CSGReviewDiffView.mount === "function"
              ? window.CSGReviewDiffView.mount
              : null) ||
            (mod && typeof mod.mountReviewDiffPane === "function" ? mod.mountReviewDiffPane : null);
          if (typeof fn === "function" && activeAuxTabId === tab.id && revHost.isConnected) {
            activeAuxPaneHandle = fn(revHost, {
              conversationId: cid,
              remoteBase,
              file: tab.focusFile || "",
              diff: tab.initialDiff || null,
              showCloseButton: true,
              onClose: () => closeAuxTabById(tab.id),
              onOpenFile: (fp) => openFileInAuxPane(fp)
            });
            return true;
          }
          return false;
        };
        if (!mountRev(null)) {
          import("/ui/terminal/review_diff_view.js")
            .then((mod) => {
              if (!mountRev(mod) && activeAuxTabId === tab.id) renderAuxReviewTab(tab);
            })
            .catch(() => {
              if (activeAuxTabId === tab.id) renderAuxReviewTab(tab);
            });
        }
        return;
      }
      if (tab.kind === "SideQuestion") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-side-question-host="1"></div>`;
        const sqHost = auxSlot.firstElementChild;
        const cid = tab.conversationId || activeConversationId || getInitialConversationId() || "";
        const mountSq = (mod) => {
          const fn =
            (window.CSGSideQuestionView && typeof window.CSGSideQuestionView.mount === "function"
              ? window.CSGSideQuestionView.mount
              : null) ||
            (mod && typeof mod.mountSideQuestionPane === "function" ? mod.mountSideQuestionPane : null);
          if (typeof fn === "function" && activeAuxTabId === tab.id && sqHost.isConnected) {
            activeAuxPaneHandle = fn(sqHost, {
              conversationId: cid,
              remoteBase,
              context: tab.context || null,
              initialPrompt: tab.initialPrompt || "",
              showCloseButton: true,
              onClose: () => closeAuxTabById(tab.id)
            });
            tab.context = null;
            tab.initialPrompt = "";
            return true;
          }
          return false;
        };
        if (!mountSq(null)) {
          import("/ui/terminal/side_question_view.js")
            .then((mod) => { mountSq(mod); })
            .catch(() => {});
        }
        return;
      }
      if (tab.kind === "Plugins") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML =
          `<div data-testid="aux-pane-plugins" class="flex flex-col h-full w-full overflow-y-auto">` +
          `<div class="px-3 py-2 text-sm font-medium text-foreground">Plugins</div>` +
          `</div>`;
        const plugHost = auxSlot.firstElementChild;
        const tryMountPlug = (mod) => {
          const api = window.CSGPluginsMarketplace || (mod && (mod.CSGPluginsMarketplace || mod));
          if (api && typeof api.mount === "function" && activeAuxTabId === tab.id) {
            api.mount(plugHost, { apiBase: remoteBase });
            return true;
          }
          return false;
        };
        if (!tryMountPlug(null)) {
          import("/ui/mcp/plugins_marketplace.js")
            .then((mod) => { tryMountPlug(mod); })
            .catch(() => {});
        }
        return;
      }
      if (tab.kind === "Artifacts") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        if (window.__csgActiveArtifactsHandle && typeof window.__csgActiveArtifactsHandle.destroy === "function") {
          try { window.__csgActiveArtifactsHandle.destroy(); } catch (_) {}
          window.__csgActiveArtifactsHandle = null;
        }
        auxSlot.innerHTML = `<div class="flex flex-col h-full w-full overflow-hidden" data-csg-artifacts-host="1"></div>`;
        const artHost = auxSlot.firstElementChild;
        const cid = tab.conversationId || activeConversationId || getInitialConversationId() || "";
        const mountArt = (mod) => {
          const fn =
            (window.CSGArtifactsView && typeof window.CSGArtifactsView.mountArtifactsView === "function"
              ? window.CSGArtifactsView.mountArtifactsView
              : null) ||
            (mod && typeof mod.mountArtifactsView === "function" ? mod.mountArtifactsView : null);
          if (typeof fn === "function" && activeAuxTabId === tab.id && artHost.isConnected) {
            window.__csgActiveArtifactsHandle = fn(artHost, {
              artifacts: Array.isArray(tab.initialArtifacts) ? tab.initialArtifacts : [],
              remoteBase,
              conversationId: cid,
              viewMode: tab.viewMode || undefined,
              category: tab.category || "all",
              query: tab.query || "",
              onBack: () => openAuxTabByKind("Overview", "Overview"),
              onOpenArtifact: (art) => {
                const p = String(art?.path || art?.uri || "").trim();
                if (!p) return;
                if (art?.category === "images") {
                  const photoDetail = {
                    path: p,
                    uri: p,
                    name: art.name || art.title || "",
                    title: art.title || "",
                    src: art.previewUrl || "",
                    url: art.previewUrl || "",
                    size: typeof art.size === "number" ? art.size : 0,
                    artifact: art,
                    remoteBase,
                    conversationId: cid
                  };
                  const ev = new CustomEvent("csg:open-photo", {
                    detail: photoDetail,
                    cancelable: true
                  });
                  window.dispatchEvent(ev);
                  if (ev.defaultPrevented) return;
                  if (window.CSGPhotoViewer && typeof window.CSGPhotoViewer.openPhotoViewerInAuxPanel === "function") {
                    window.CSGPhotoViewer.openPhotoViewerInAuxPanel(photoDetail);
                    return;
                  }
                  import("/ui/terminal/photo_viewer.js")
                    .then((pvMod) => {
                      if (pvMod && typeof pvMod.openPhotoViewerInAuxPanel === "function") {
                        pvMod.openPhotoViewerInAuxPanel(photoDetail);
                      } else {
                        openFileInAuxPane(p);
                      }
                    })
                    .catch(() => openFileInAuxPane(p));
                  return;
                }
                openFileInAuxPane(p);
              }
            });
            return true;
          }
          return false;
        };
        if (!mountArt(null)) {
          import("/ui/terminal/artifacts_view.js")
            .then((mod) => { mountArt(mod); })
            .catch(() => {});
        }
        return;
      }
      if (tab.kind === "Subagents" || tab.kind === "Tasks") return renderAuxListTab(tab);
      if (tab.kind === "Browser") {
        activeAuxTabId = tab.id;
        renderAuxTabStrip();
        auxSlot.innerHTML =
          `<div data-testid="aux-browser-pane" class="flex flex-col h-full w-full p-2 gap-2">` +
          `<input type="url" aria-label="Browser URL" placeholder="Enter URL (https://...)" class="h-7 px-2 rounded-md border border-border bg-muted text-xs text-foreground outline-none" />` +
          `<div class="flex-1 rounded-lg border border-border flex items-center justify-center text-xs text-muted-foreground">Enter a URL above to open a page in the side panel.</div></div>`;
      }
    };

    openAuxTabByKind = (kind, label, opts = null) => {
      if (kind === "Usage") {
        if (typeof toggleAuxOverviewUsageSection === "function") {
          toggleAuxOverviewUsageSection(true);
        }
        window.dispatchEvent(new CustomEvent("csg:aux-tab-change", { detail: { tab: "Overview" } }));
        return;
      }
      if (kind === "Launcher" || kind === "Overview") {
        setAuxPanelOpen(true);
        activeAuxTabId = "newTab__empty";
        renderAuxLauncher(false);
        window.dispatchEvent(new CustomEvent("csg:aux-tab-change", { detail: { tab: "Overview" } }));
        return;
      }
      setAuxPanelOpen(true);
      const id = `aux-${kind.toLowerCase()}`;
      let tab = auxTabs.find((x) => x.id === id);
      if (!tab) {
        tab = { id, kind, label: label || kind };
        auxTabs.push(tab);
      }
      if (opts && typeof opts === "object") {
        if (opts.file !== undefined) tab.focusFile = String(opts.file || "");
        if (opts.diff !== undefined) tab.initialDiff = opts.diff || null;
        if (opts.context !== undefined) tab.context = opts.context || null;
        if (opts.initialPrompt !== undefined) tab.initialPrompt = String(opts.initialPrompt || "");
        if (opts.conversationId !== undefined) tab.conversationId = String(opts.conversationId || "");
        if (Array.isArray(opts.artifacts)) tab.initialArtifacts = opts.artifacts;
        if (opts.viewMode !== undefined) tab.viewMode = String(opts.viewMode || "");
        if (opts.category !== undefined) tab.category = String(opts.category || "all");
        if (opts.query !== undefined) tab.query = String(opts.query || "");
        if (opts.focusSubagent !== undefined) tab.focusSubagent = opts.focusSubagent || null;
        if (opts.focusTask !== undefined) tab.focusTask = opts.focusTask || null;
      }
      activateAuxTab(tab);
      window.dispatchEvent(new CustomEvent("csg:aux-tab-change", { detail: { tab: kind } }));
    };

    openFileInAuxPane = (rawPath, opts = {}) => {
      const cleanPath = String(rawPath || "").replace(/^file:\/\//i, "").split("#")[0].trim();
      if (!cleanPath || /[\x00-\x1f]/.test(cleanPath) || /(^|[\\/])\.\.([\\/]|$)/.test(cleanPath)) return;
      setAuxPanelOpen(true);
      const id = `file:${cleanPath}`;
      const label = cleanPath.split(/[\\/]/).filter(Boolean).pop() || cleanPath;
      let tab = auxTabs.find((x) => x.id === id);
      if (!tab) {
        tab = { id, kind: "file", label, path: cleanPath, startLine: opts.startLine || 0, endLine: opts.endLine || 0 };
        auxTabs.push(tab);
      } else {
        tab.startLine = opts.startLine || 0;
        tab.endLine = opts.endLine || 0;
      }
      activateAuxTab(tab);
    };

    const ensureAuxRightPanelStyle = () => {
      if (document.getElementById("csg-aux-right-panel-parity")) return;
      const st = document.createElement("style");
      st.id = "csg-aux-right-panel-parity";
      st.textContent =
        "#aux-side-panel{background:transparent!important;border:0!important;border-left:0!important;box-shadow:none!important;}" +
        'body:not([data-aux-open="true"]) #aux-side-panel-wrap{background:transparent;border:0;border-left:1px solid transparent;box-shadow:none!important;}' +
        'body[data-aux-open="true"] #aux-side-panel-wrap{border:0;border-left:1px solid var(--border);box-shadow:none!important;background:color-mix(in srgb,var(--card) 28%,transparent);}' +
        "#side-panel-strip{height:36px!important;min-height:36px!important;flex-shrink:0!important;border-bottom:1px solid var(--border)!important;border-left:0!important;box-shadow:none!important;background:transparent!important;}" +
        'body[data-aux-open="true"] #csg-slot-aux{border:0!important;border-left:0!important;border-radius:0!important;margin:0!important;box-shadow:none!important;background:transparent!important;overflow:hidden!important;}' +
        '[data-testid="aux-pane-overview"]{background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;}' +
        '[data-testid="aux-pane-overview"]:has([data-aux-search="1"]){padding:12px 14px 18px!important;gap:12px!important;align-items:stretch!important;}' +
        '[data-testid="aux-pane-overview"]:has([data-aux-search="1"])>*{max-width:100%!important;margin-inline:0!important;}' +
        '[data-testid="aux-pane-overview"] div:has(>[data-aux-search="1"]){height:32px!important;min-height:32px!important;padding-inline:10px!important;border-radius:8px!important;border:1px solid color-mix(in srgb,var(--foreground) 8%,transparent)!important;background:color-mix(in srgb,var(--foreground) 3.5%,transparent)!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;transition:border-color 140ms ease,background-color 140ms ease!important;}' +
        '[data-testid="aux-pane-overview"] div:has(>[data-aux-search="1"]):focus-within,html[data-csg-theme="christmas"] [data-testid="aux-pane-overview"] div:has(>[data-aux-search="1"]):focus-within,body[data-agy-theme="christmas"] [data-testid="aux-pane-overview"] div:has(>[data-aux-search="1"]):focus-within{border-color:color-mix(in srgb,var(--foreground) 16%,transparent)!important;background:color-mix(in srgb,var(--foreground) 5%,transparent)!important;outline:none!important;box-shadow:none!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-search="1"]{font-size:13px!important;line-height:18px!important;color:var(--foreground)!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-search="1"]::placeholder{color:var(--muted-foreground)!important;opacity:0.72!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-actions="1"]{display:flex;flex-direction:column;gap:2px!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-actions="1"]>button{height:30px!important;min-height:30px!important;padding:0 8px!important;gap:8px!important;border-radius:6px!important;font-size:13px!important;line-height:18px!important;font-weight:400!important;color:color-mix(in srgb,var(--foreground) 88%,transparent)!important;background:transparent!important;border:0!important;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-actions="1"]>button svg{opacity:0.82;}' +
        '[data-testid="aux-pane-overview"] [data-aux-actions="1"]>button:hover{background:var(--secondary,color-mix(in srgb,var(--foreground) 8%,transparent))!important;color:var(--foreground)!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-actions="1"]>button:active{background:color-mix(in srgb,var(--foreground) 14%,transparent)!important;color:var(--foreground)!important;transform:scale(0.985)!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-more="1"]{position:static!important;right:auto!important;color:var(--muted-foreground)!important;opacity:0.78!important;width:28px!important;height:28px!important;border-radius:6px!important;flex-shrink:0!important;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-more="1"]:hover,[data-testid="aux-pane-overview"] [data-aux-more="1"]:focus-visible{opacity:1!important;color:var(--foreground)!important;background:var(--secondary,color-mix(in srgb,var(--foreground) 8%,transparent))!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-more="1"]:active{opacity:1!important;color:var(--foreground)!important;background:color-mix(in srgb,var(--foreground) 14%,transparent)!important;transform:scale(0.97)!important;}' +
        '[data-testid="aux-pane-overview"] [data-aux-live-sections="1"]{margin-top:10px!important;gap:18px!important;}' +
        '[data-testid="aux-pane-overview"] .csg-aux-section-head{display:flex;align-items:center;gap:6px;padding:2px 8px;font-family:inherit;font-size:12px;line-height:16px;font-weight:500;color:var(--muted-foreground);user-select:none;}' +
        '[data-testid="aux-pane-overview"] .csg-aux-section-count{display:inline;min-width:0;padding:0;border-radius:0;font-size:12px;line-height:16px;font-weight:400;font-variant-numeric:tabular-nums;background:transparent;color:var(--muted-foreground);opacity:0.72;}' +
        '[data-testid="aux-pane-overview"] .csg-aux-section-row{display:flex;align-items:center;gap:8px;width:100%;height:28px;padding:0 8px;border-radius:6px;border:0;background:transparent;color:color-mix(in srgb,var(--foreground) 84%,transparent);font-size:13px;line-height:18px;text-align:left;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}' +
        '[data-testid="aux-pane-overview"] .csg-aux-section-row:hover{background:var(--secondary,color-mix(in srgb,var(--foreground) 8%,transparent));color:var(--foreground);}' +
        '[data-testid="aux-pane-overview"] .csg-aux-section-row:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.985);}' +
        '[data-testid="aux-pane-overview"] .csg-aux-see-all{display:inline-flex;align-items:center;padding:2px 8px;border:0;background:transparent;color:var(--muted-foreground);font-size:12px;line-height:16px;cursor:pointer;text-align:left;border-radius:6px;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}' +
        '[data-testid="aux-pane-overview"] .csg-aux-see-all:hover{color:var(--foreground);background:var(--secondary,color-mix(in srgb,var(--foreground) 8%,transparent));}' +
        '[data-testid="aux-pane-overview"] .csg-aux-see-all:active{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 14%,transparent);transform:scale(0.97);}' +
        '#agy-sidebar-usage-toggle-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--secondary-foreground,var(--agy-theme-fg,var(--foreground)));cursor:pointer;flex-shrink:0;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}' +
        '#agy-sidebar-usage-toggle-btn:hover{background:color-mix(in srgb,var(--foreground) 8%,transparent);color:var(--foreground);}' +
        '#agy-sidebar-usage-toggle-btn:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.95);}' +
        '#agy-sidebar-usage-toggle-btn[aria-pressed="true"]{background:color-mix(in srgb,var(--agy-m3-accent,var(--primary,#d6006c)) 16%,transparent);color:var(--foreground);}' +
        '#agy-sidebar-usage-toggle-btn[aria-pressed="true"]:hover{background:color-mix(in srgb,var(--agy-m3-accent,var(--primary,#d6006c)) 22%,transparent);}' +
        '#agy-sidebar-usage-section{width:100%;box-sizing:border-box;padding:0;transition:margin-top 200ms cubic-bezier(0.2,0.8,0.2,1);}' +
        '#agy-sidebar-usage-section:not([data-open="true"]){margin-top:-12px;}' +
        '.agy-sidebar-usage-collapse{display:grid;grid-template-rows:0fr;opacity:0;transform:translateY(-4px);pointer-events:none;transition:grid-template-rows 200ms cubic-bezier(0.2,0.8,0.2,1),opacity 180ms ease,transform 200ms cubic-bezier(0.2,0.8,0.2,1);}' +
        '#agy-sidebar-usage-section[data-open="true"] .agy-sidebar-usage-collapse{grid-template-rows:1fr;opacity:1;transform:translateY(0);pointer-events:auto;}' +
        '.agy-sidebar-usage-inner{overflow:hidden;min-height:0;border-radius:10px;border:1px solid var(--border);background:color-mix(in srgb,var(--card) 85%,transparent);margin:2px 0 6px;padding:6px 8px;}' +
        '.agy-sidebar-usage-head{display:flex;align-items:center;justify-content:space-between;padding:2px 2px 4px;}' +
        '.agy-sidebar-usage-title{font-size:11px;font-weight:600;color:var(--foreground);}' +
        '.agy-sidebar-usage-refresh{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--muted-foreground);cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}' +
        '.agy-sidebar-usage-refresh:hover{background:color-mix(in srgb,var(--foreground) 10%,transparent);color:var(--foreground);}' +
        '.agy-sidebar-usage-refresh:active{background:color-mix(in srgb,var(--foreground) 16%,transparent);color:var(--foreground);transform:scale(0.93);}' +
        '[data-agy-usage-host="right-sidebar"]{width:100%!important;max-width:100%!important;min-width:0!important;}' +
        '[data-testid="model-quota-panel"]{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-matrix{display:flex;flex-direction:column;padding:0;gap:2px;min-width:0!important;width:100%!important;max-width:100%!important;overflow-x:hidden;box-sizing:border-box;}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-acct-row,[data-agy-usage-host="right-sidebar"] .agy-usage-section-head{padding-left:2px;padding-right:2px;gap:3px;}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-cols-4{grid-template-columns:minmax(96px,1fr) repeat(4,minmax(38px,auto));}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-cols-3{grid-template-columns:minmax(116px,1fr) repeat(3,minmax(44px,auto));}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-cols-2{grid-template-columns:minmax(116px,1fr) repeat(2,minmax(44px,auto));}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-col-label,[data-agy-usage-host="right-sidebar"] .agy-usage-cell{min-width:44px;}' +
        '[data-agy-usage-host="right-sidebar"] .agy-usage-pct{font-size:10px;width:26px;}' +
        '[data-testid="model-quota-panel"] :has(>.agy-usage-matrix)>:not(.agy-usage-matrix),[data-testid="model-quota-panel"] .overflow-y-auto.custom-scrollbar>:not(.agy-usage-matrix):not(.agy-menu-usage-loading),[data-testid="model-quota-panel"] .flex.flex-col.gap-1>:not(.agy-usage-matrix):not(.agy-menu-usage-loading){display:none!important;}' +
        '.agy-usage-section-head{display:grid;align-items:center;gap:4px;padding:4px 6px 2px;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--muted-foreground);user-select:none;}' +
        '.agy-usage-section-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
        '.agy-usage-col-label{min-width:52px;text-align:right;white-space:nowrap;}' +
        '.agy-usage-cols-4{grid-template-columns:minmax(110px,1fr) repeat(4,minmax(52px,auto));}' +
        '.agy-usage-cols-3{grid-template-columns:minmax(110px,1fr) repeat(3,minmax(52px,auto));}' +
        '.agy-usage-cols-2{grid-template-columns:minmax(110px,1fr) repeat(2,minmax(52px,auto));}' +
        '.agy-usage-acct-row{display:grid;align-items:center;gap:4px;min-height:26px;padding:3px 6px;border-radius:var(--radius-md,6px);font-size:var(--text-sm,12px);line-height:1.25;color:var(--foreground);transition:background-color 120ms ease;}' +
        '.agy-usage-acct-row:hover{background:color-mix(in oklab,var(--foreground) 5%,transparent);}' +
        '.agy-usage-acct-row[data-excluded="true"]{opacity:0.58;}' +
        '.agy-usage-acct-left{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;}' +
        '.agy-usage-acct-icon{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}' +
        '.agy-usage-acct-icon svg{width:14px;height:14px;}' +
        '.agy-usage-acct-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}' +
        '.agy-usage-acct-dot{color:var(--muted-foreground);opacity:0.65;flex-shrink:0;user-select:none;}' +
        '.agy-usage-acct-plan{font-size:var(--text-sm,12px);color:var(--muted-foreground);opacity:0.85;white-space:nowrap;flex-shrink:0;}' +
        '.agy-usage-acct-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:var(--radius-sm,4px);font-size:10px;font-weight:500;line-height:1.2;white-space:nowrap;flex-shrink:0;background:var(--secondary);color:var(--muted-foreground);}' +
        '.agy-usage-acct-tag--plan{color:var(--foreground);opacity:0.85;}' +
        '.agy-usage-cell{display:inline-flex;align-items:center;justify-content:flex-end;min-width:52px;max-width:100%;box-sizing:border-box;gap:4px;white-space:nowrap;font-variant-numeric:tabular-nums;}' +
        '.agy-usage-ring{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}' +
        '.agy-usage-pct{display:inline-block;width:28px;text-align:right;flex-shrink:0;font-size:11px;line-height:1;}' +
        '.agy-usage-pct--label{width:auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:right;line-height:1.2;}';
      document.head.appendChild(st);
    };

    const renderAuxLiveSectionsHtml = (data) => {
      const artifacts = Array.isArray(data?.artifacts?.items) ? data.artifacts.items : (Array.isArray(data?.artifacts) ? data.artifacts : []);
      const subagents = Array.isArray(data?.subagents?.items) ? data.subagents.items : (Array.isArray(data?.subagents) ? data.subagents : []);
      const tasks = Array.isArray(data?.background_tasks?.items) ? data.background_tasks.items : (Array.isArray(data?.background_tasks) ? data.background_tasks : (Array.isArray(data?.tasks) ? data.tasks : []));
      const artCount = Math.max(typeof data?.artifacts_count === "number" ? data.artifacts_count : 0, artifacts.length);
      const subCount = Math.max(typeof data?.subagents_count === "number" ? data.subagents_count : 0, subagents.length);
      const taskCount = Math.max(typeof data?.background_tasks_count === "number" ? data.background_tasks_count : 0, tasks.length);

      const svgFileDoc = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-60"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>`;
      const svgCircleCheck = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-65"><path d="m424-318 262-262-42-42-220 220-108-108-42 42 150 150Zm56.07 218q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134 0 227-93t93-227T707-707T480-800T253-707T160-480t93 227t227 93Z"/></svg>`;
      const svgCircleSlash = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-50"><path d="M480.07-100q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q55 0 105-19t90-53L232-675q-34 40-53 90t-19 105q0 134 93 227t227 93Zm248-125q34-40 53-90t19-105q0-134-93-227t-227-93q-55 0-105 19t-90 53l443 443Z"/></svg>`;
      const svgCircleX = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="#de5555" aria-hidden="true" class="shrink-0 opacity-85"><path d="m356-314 124-124 124 124 42-42-124-124 124-124-42-42-124 124-124-124-42 42 124 124-124 124 42 42ZM480.07-100q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134 0 227-93t93-227T707-707T480-800T253-707T160-480t93 227t227 93Z"/></svg>`;
      const svgTermSm = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="shrink-0 opacity-60"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"/><path d="M11.25 15.8122H15.25V14.3122H11.25V15.8122ZM7.223 8.49222L8.72689 9.99995L7.22795 11.4915L8.2817 12.551L10.4786 9.99995L8.27675 7.43272L7.223 8.49222Z" fill="currentColor"/></svg>`;
      const svgSpinSm = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 animate-spin opacity-60"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"/></svg>`;

      const artRows = artifacts.slice(0, 4).map((a) => {
        const uri = String(a?.path || a?.uri || "");
        const title = String(a?.title || a?.name || uri.split("/").pop() || "Artifact");
        return `<button type="button" data-aux-artifact-uri="${esc(uri)}" data-aux-artifact-title="${esc(title)}" class="csg-aux-section-row">${svgFileDoc}<span class="truncate">${esc(title)}</span></button>`;
      }).join("");
      const artSeeAll = artCount > 0
        ? `<button type="button" data-aux-see-all="artifacts" class="csg-aux-see-all">See all</button>`
        : "";

      const subRows = subagents.slice(0, 4).map((s) => {
        const st = String(s?.status || s?.state || "").toLowerCase();
        const sid = String(s?.id || s?.conversation_id || "");
        const label = String(s?.title || s?.name || sid || "Subagent");
        const icon = (st === "running" || st === "working")
          ? svgSpinSm
          : ((st === "killed" || st === "stopped" || st === "cancelled" || st === "canceled" || st === "failed" || st === "error") ? svgCircleSlash : svgCircleCheck);
        return `<button type="button" data-aux-subagent-id="${esc(sid)}" class="csg-aux-section-row">${icon}<span class="truncate">${esc(label)}</span></button>`;
      }).join("");
      const subSeeAll = subCount > 4
        ? `<button type="button" data-aux-see-all="subagents" class="csg-aux-see-all">See all</button>`
        : "";

      const taskRows = tasks.slice(0, 4).map((t) => {
        const st = String(t?.status || t?.state || "").toLowerCase();
        const label = String(t?.title || t?.label || t?.command || t?.name || t?.id || "Task");
        const icon = (st === "failed" || st === "error" || st === "killed")
          ? svgCircleX
          : ((st === "running" || st === "working") ? svgSpinSm : svgTermSm);
        return `<button type="button" data-aux-task-id="${esc(t?.id || "")}" class="csg-aux-section-row">${icon}<span class="truncate">${esc(label)}</span></button>`;
      }).join("");
      const taskSeeAll = taskCount > 4
        ? `<button type="button" data-aux-see-all="tasks" class="csg-aux-see-all">See all</button>`
        : "";

      return (
        `<div class="flex flex-col gap-0.5"><button type="button" data-aux-artifacts-head="1" class="csg-aux-section-head border-0 bg-transparent cursor-pointer text-left hover:text-foreground"><span>Artifacts</span><span class="csg-aux-section-count">${artCount}</span></button>${artRows}${artSeeAll}</div>` +
        `<div class="flex flex-col gap-0.5"><div class="csg-aux-section-head"><span>Subagents</span><span class="csg-aux-section-count">${subCount}</span></div>${subRows}${subSeeAll}</div>` +
        `<div class="flex flex-col gap-0.5"><div class="csg-aux-section-head"><span>Background Tasks</span><span class="csg-aux-section-count">${taskCount}</span></div>${taskRows}${taskSeeAll}</div>`
      );
    };

    let auxUsageGemUid = 0;
    const buildAuxUsageGemSvg = () => {
      const p = `agy-aux-gem-${++auxUsageGemUid}-`;
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo agy-model-logo csg-family-icon" style="display:block;width:14px;height:14px;">` +
        `<defs>` +
        `<linearGradient id="${p}base" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#EA4335"/><stop offset="35%" stop-color="#FBBC04"/><stop offset="68%" stop-color="#34A853"/><stop offset="100%" stop-color="#4285F4"/></linearGradient>` +
        `<radialGradient id="${p}r" cx="50%" cy="6%" r="46%"><stop offset="0%" stop-color="#EA4335"/><stop offset="45%" stop-color="#EA4335" stop-opacity="0.85"/><stop offset="100%" stop-color="#EA4335" stop-opacity="0"/></radialGradient>` +
        `<radialGradient id="${p}y" cx="6%" cy="50%" r="46%"><stop offset="0%" stop-color="#FBBC04"/><stop offset="45%" stop-color="#FBBC04" stop-opacity="0.85"/><stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/></radialGradient>` +
        `<radialGradient id="${p}g" cx="50%" cy="94%" r="46%"><stop offset="0%" stop-color="#34A853"/><stop offset="45%" stop-color="#34A853" stop-opacity="0.85"/><stop offset="100%" stop-color="#34A853" stop-opacity="0"/></radialGradient>` +
        `<radialGradient id="${p}b" cx="94%" cy="50%" r="46%"><stop offset="0%" stop-color="#4285F4"/><stop offset="45%" stop-color="#4285F4" stop-opacity="0.85"/><stop offset="100%" stop-color="#4285F4" stop-opacity="0"/></radialGradient>` +
        `</defs>` +
        `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}base)"/>` +
        `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}r)"/>` +
        `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}y)"/>` +
        `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}g)"/>` +
        `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}b)"/>` +
        `</svg>`
      );
    };

    const renderAuxUsageFallback = (payload) => {
      if (!payload || typeof payload !== "object") return '<div class="agy-menu-usage-loading">Loading usage...</div>';
      const renderCell = (val) => {
        let pct = null;
        if (typeof val === "number" && Number.isFinite(val)) {
          pct = Math.max(0, Math.min(100, Math.round(val > 0 && val <= 1 ? val * 100 : val)));
        } else if (val && typeof val === "object") {
          const raw = val.remainingFraction != null ? val.remainingFraction * 100 : (val.remaining_pct != null ? val.remaining_pct : val.pct);
          if (typeof raw === "number" && Number.isFinite(raw)) pct = Math.max(0, Math.min(100, Math.round(raw)));
        }
        if (pct === null) return '<span class="agy-usage-cell tabular-nums"><span class="agy-usage-pct opacity-55">--</span></span>';
        const c = 2 * Math.PI * 13;
        const offset = c * (1 - pct / 100);
        const strokeClass = pct < 10 ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red" : (pct < 25 ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow" : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green");
        const pctCls = pct <= 20 ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn" : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
        return `<span class="agy-usage-cell tabular-nums"><span class="agy-usage-ring"><svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"></circle><circle cx="16" cy="16" r="13" fill="none" class="${strokeClass}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 16 16)"></circle></svg></span><span class="${pctCls}">${pct}%</span></span>`;
      };
      const agyList = Array.isArray(payload.antigravity) ? payload.antigravity : [];
      const provList = Array.isArray(payload.providers) ? payload.providers : [];
      const legacyQuotas = Array.isArray(payload.quotas) ? payload.quotas : (Array.isArray(payload.models) ? payload.models : []);
      const parts = [];
      if (agyList.length > 0) {
        parts.push('<div class="agy-usage-section-head agy-usage-cols-4"><span class="agy-usage-section-title">Antigravity</span><span class="agy-usage-col-label">G 5h</span><span class="agy-usage-col-label">G Wk</span><span class="agy-usage-col-label">C 5h</span><span class="agy-usage-col-label">C Wk</span></div>');
        for (const a of agyList) {
          const statusStr = String(a.status || "").toLowerCase();
          const isSusp = a.suspended === true || statusStr === "suspended";
          const isPaused = a.paused === true || a.inPool === false || a.in_pool === false || statusStr === "paused" || statusStr === "off";
          const exclAttr = isSusp || isPaused ? ' data-excluded="true"' : "";
          const badgeHtml = isSusp
            ? '<span class="agy-usage-cooldown-badge">Susp</span>'
            : (isPaused ? '<span class="agy-usage-acct-tag">Paused</span>' : "");
          const label = esc(a.brand || "Gemini");
          parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-4"${exclAttr}><div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildAuxUsageGemSvg()}</span><span class="agy-usage-acct-name" title="${esc(a.email || label)}">${label}</span>${badgeHtml}</div>${renderCell(a.g_5h != null ? a.g_5h : a.g5h)}${renderCell(a.g_wk != null ? a.g_wk : a.gWk)}${renderCell(a.c_5h != null ? a.c_5h : a.c5h)}${renderCell(a.c_wk != null ? a.c_wk : a.cWk)}</div>`);
        }
      }
      if (provList.length > 0) {
        parts.push('<div class="agy-usage-section-head agy-usage-cols-2"><span class="agy-usage-section-title">Providers</span><span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>');
        for (const p of provList) {
          const tagHtml = p.tag ? `<span class="agy-usage-acct-tag">${esc(p.tag)}</span>` : "";
          parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2"><div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildAuxUsageGemSvg()}</span><span class="agy-usage-acct-name">${esc(p.brand || p.provider || p.label || p.id || "Provider")}</span>${tagHtml}</div>${renderCell(p.five_hour != null ? p.five_hour : p.fiveHour)}${renderCell(p.weekly)}</div>`);
        }
      } else if (agyList.length === 0 && legacyQuotas.length > 0) {
        parts.push('<div class="agy-usage-section-head agy-usage-cols-2"><span class="agy-usage-section-title">Model Quota</span><span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>');
        for (const q of legacyQuotas) {
          parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2"><div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildAuxUsageGemSvg()}</span><span class="agy-usage-acct-name">${esc(q.display_name || q.name || q.model || q.label || q.id || "Model")}</span></div>${renderCell(q)}${renderCell(null)}</div>`);
        }
      }
      if (!parts.length) return '<div class="agy-menu-usage-loading">No usage data yet</div>';
      return `<div class="agy-usage-matrix">${parts.join("")}</div>`;
    };

    const hydrateAuxOverviewUsageHost = (forceRefresh = false) => {
      const hostEl = auxSlot.querySelector('#agy-sidebar-usage-section [data-agy-usage-host="right-sidebar"]');
      if (!hostEl) return;
      const paintUsage = (data) => {
        if (!hostEl.isConnected) return;
        if (window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function" && data) {
          try {
            window.CSGUsagePanel.renderMatrix(hostEl, data);
            if (hostEl.querySelector(".agy-usage-matrix")) return;
          } catch (_) {}
        }
        if (data) hostEl.innerHTML = renderAuxUsageFallback(data);
      };
      const seedData = (window.__CSG_USAGE_CACHE__ && window.__CSG_USAGE_CACHE__.data) ||
        (typeof window.csgBuildLocalUsagePayload === "function" ? window.csgBuildLocalUsagePayload() : null);
      if (seedData && !forceRefresh) paintUsage(seedData);
      if (!window.CSGUsagePanel) {
        import("/ui/accounts/usage_modal.js")
          .then(() => {
            const latest = (window.__CSG_USAGE_CACHE__ && window.__CSG_USAGE_CACHE__.data) || seedData;
            if (hostEl.isConnected && latest) paintUsage(latest);
          })
          .catch(() => {});
      }
      const urls = Array.from(new Set([
        "/api/usage",
        ...(remoteBase ? [`${remoteBase}/api/usage`] : [])
      ]));
      (async () => {
        let json = null;
        for (const u of urls) {
          try {
            const r = await fetch(u, { credentials: "include", cache: "no-store" });
            const ct = String(r.headers?.get?.("content-type") || "").toLowerCase();
            if (r && r.ok && ct.includes("json")) {
              const j = await r.json().catch(() => null);
              if (j && typeof j === "object" && (Array.isArray(j.antigravity) || Array.isArray(j.providers) || Array.isArray(j.quotas) || Array.isArray(j.models))) {
                json = j;
                break;
              }
            }
          } catch (_) {}
        }
        if (!json) {
          if (!hostEl.querySelector(".agy-usage-matrix") && seedData) paintUsage(seedData);
          return;
        }
        window.__CSG_USAGE_CACHE__ = { data: json, at: Date.now() };
        paintUsage(json);
      })();
    };

    toggleAuxOverviewUsageSection = (forceOpen) => {
      const auxOpen = document.body.dataset.auxOpen === "true";
      const curOpen = readSidebarUsageOpen();
      const onOverview = activeAuxTabId === "newTab__empty" && Boolean(auxSlot.querySelector("#agy-sidebar-usage-section"));
      let nextOpen;
      if (typeof forceOpen === "boolean") {
        nextOpen = forceOpen;
      } else if (!auxOpen || !onOverview) {
        nextOpen = true;
      } else {
        nextOpen = !curOpen;
      }
      writeSidebarUsageOpen(nextOpen);
      if (nextOpen) {
        setAuxPanelOpen(true);
        activeAuxTabId = "newTab__empty";
        renderAuxLauncher(false);
        window.dispatchEvent(new CustomEvent("csg:aux-tab-change", { detail: { tab: "Overview" } }));
      }
      const sec = auxSlot.querySelector("#agy-sidebar-usage-section");
      if (sec) {
        sec.setAttribute("data-open", nextOpen ? "true" : "false");
        if (nextOpen) hydrateAuxOverviewUsageHost(false);
      }
      if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
        const floatHost = document.getElementById("csg-floating-overview-host");
        if (floatHost && floatHost.getAttribute("data-auto-hidden") !== "1" && !floatHost.hidden) {
          try { window.CSGOverviewPanel.toggleUsageSection(nextOpen); } catch (_) {}
        }
      }
      syncUsageToggleButtonsAria(nextOpen);
      return nextOpen;
    };

    const renderAuxLauncher = (focusSearch) => {
      ensureAuxRightPanelStyle();
      activeAuxTabId = "newTab__empty";
      renderAuxTabStrip();
      const isConv = Boolean(activeConversationId) && document.body.dataset.csgDestination === "Conversation";
      const launcherMode = isConv ? "chat" : "home";
      const existingSearch = auxSlot.querySelector('[data-aux-search="1"]');
      const usageInitiallyOpen = readSidebarUsageOpen();
      if (existingSearch && auxSlot.dataset.auxLauncherMode === launcherMode) {
        const existingUsageSec = auxSlot.querySelector("#agy-sidebar-usage-section");
        if (existingUsageSec) {
          existingUsageSec.setAttribute("data-open", usageInitiallyOpen ? "true" : "false");
          if (usageInitiallyOpen) hydrateAuxOverviewUsageHost(false);
        }
        if (focusSearch || document.body.dataset.auxOpen === "true") {
          focusAuxOverviewSearch();
        }
        return;
      }
      auxSlot.dataset.auxLauncherMode = launcherMode;
      const svgUsageRefresh = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>`;
      const svgReviewOutline = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31Z"/></svg>`;
      const svgFilesOutline = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>`;
      const svgTerminalOutline = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="shrink-0"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"/><path d="M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z" fill="currentColor"/><path d="M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z" fill="currentColor"/></svg>`;
      const svgSideQuestionOutline = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>`;
      const svgPluginsHollow = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"/></svg>`;
      const svgChevronRight = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 ml-auto" style="opacity:0.55;"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"/></svg>`;
      auxSlot.innerHTML =
        `<div data-testid="aux-pane-overview" class="flex flex-col justify-start h-full w-full overflow-y-auto custom-scrollbar pt-3 px-3.5 pb-5 gap-3 bg-transparent">` +
        `<div class="w-full flex items-center gap-1.5">` +
        `<div class="flex items-center gap-2 h-8 px-2.5 flex-1 min-w-0 rounded-lg border border-border bg-transparent text-sm text-foreground transition-colors">` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground opacity-70"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/></svg>` +
        '<input type="text" data-aux-search="1" placeholder="Search tabs, files and more" class="w-full h-full bg-transparent border-0 outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" style="outline:none;box-shadow:none;" />' +
        '<button type="button" data-aux-search-clear="1" aria-label="Clear search" hidden class="inline-flex items-center justify-center h-5 w-5 rounded text-muted-foreground hover:text-foreground border-0 bg-transparent cursor-pointer shrink-0"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg></button>' +
        `</div>` +
        `<button type="button" data-aux-more="1" aria-label="Side panel options" class="inline-flex items-center justify-center h-7 w-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent shrink-0"><svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"/></svg></button>` +
        `</div>` +
        `<div id="agy-sidebar-usage-section" data-agy-own="1" data-open="${usageInitiallyOpen ? "true" : "false"}">` +
        `<div class="agy-sidebar-usage-collapse">` +
        `<div class="agy-sidebar-usage-inner">` +
        `<div class="agy-sidebar-usage-head">` +
        `<span class="agy-sidebar-usage-title">Usage</span>` +
        `<button type="button" class="agy-sidebar-usage-refresh" data-aux-usage-refresh="1" title="Refresh usage" aria-label="Refresh usage">${svgUsageRefresh}</button>` +
        `</div>` +
        `<div data-agy-usage-host="right-sidebar"><div class="agy-menu-usage-loading">Loading usage...</div></div>` +
        `</div></div></div>` +
        `<div data-aux-actions="1" class="flex flex-col gap-0.5">` +
        `<button type="button" data-aux-action="Review" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">${svgReviewOutline}<span class="flex-1 truncate">Review</span></button>` +
        `<button type="button" data-aux-action="Files" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">${svgFilesOutline}<span class="flex-1 truncate">Open File</span></button>` +
        `<button type="button" data-aux-action="Terminal" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">${svgTerminalOutline}<span class="flex-1 truncate">Terminal</span></button>` +
        `<button type="button" data-aux-action="SideQuestion" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">${svgSideQuestionOutline}<span class="flex-1 truncate">Side Question</span></button>` +
        `<button type="button" data-aux-action="Plugins" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">${svgPluginsHollow}<span class="flex-1 truncate">Plugins</span>${svgChevronRight}</button>` +
        `</div>` +
        `<div data-aux-file-matches="1" class="flex flex-col gap-0.5 empty:hidden"></div>` +
        `<div data-aux-live-sections="1" class="flex flex-col gap-3 empty:hidden">${renderAuxLiveSectionsHtml(null)}</div>` +
        `</div>`;

      const auxUsageRefreshBtn = auxSlot.querySelector('[data-aux-usage-refresh="1"]');
      if (auxUsageRefreshBtn) {
        auxUsageRefreshBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          hydrateAuxOverviewUsageHost(true);
        });
      }
      if (usageInitiallyOpen) {
        hydrateAuxOverviewUsageHost(false);
      }
      syncUsageToggleButtonsAria(usageInitiallyOpen);

      auxSlot.querySelectorAll("[data-aux-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.getAttribute("data-aux-action");
          if (act === "Plugins") {
            openAuxTabByKind("Plugins", "Plugins");
          } else if (act === "Terminal") {
            openAuxTabByKind("Terminal", "Terminal");
          } else if (act === "Files") {
            openAuxTabByKind("Files", "Files");
          } else if (act === "SideQuestion") {
            openAuxTabByKind("SideQuestion", "Side Question");
          } else if (act === "Review") {
            openAuxTabByKind("Review", "Review");
          }
        });
      });

      const moreBtn = auxSlot.querySelector('[data-aux-more="1"]');
      if (moreBtn) {
        moreBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          setAuxPanelOpen(false);
        });
      }

      const searchEl = auxSlot.querySelector('[data-aux-search="1"]');
      const searchClearEl = auxSlot.querySelector('[data-aux-search-clear="1"]');
      const actionsWrapEl = auxSlot.querySelector('[data-aux-actions="1"]');
      const fileMatchesEl = auxSlot.querySelector('[data-aux-file-matches="1"]');
      const liveHost = auxSlot.querySelector('[data-aux-live-sections="1"]');
      const filterLiveSections = (nq) => {
        if (!liveHost) return 0;
        let liveVisible = 0;
        const groups = Array.from(liveHost.children);
        for (const grp of groups) {
          const rows = Array.from(grp.querySelectorAll(".csg-aux-section-row"));
          const seeAll = grp.querySelector(".csg-aux-see-all");
          if (!nq) {
            grp.style.display = "";
            for (const r of rows) r.style.display = "";
            if (seeAll) seeAll.style.display = "";
            liveVisible += rows.length;
            continue;
          }
          let grpHits = 0;
          for (const r of rows) {
            const hay = `${r.textContent || ""} ${r.getAttribute("data-aux-artifact-uri") || ""}`.toLowerCase();
            const hit = hay.includes(nq);
            r.style.display = hit ? "" : "none";
            if (hit) grpHits += 1;
          }
          if (seeAll) seeAll.style.display = "none";
          grp.style.display = grpHits > 0 ? "" : "none";
          liveVisible += grpHits;
        }
        liveHost.style.display = !nq || liveVisible > 0 ? "" : "none";
        return liveVisible;
      };
      const syncSearchEmptyState = (q, actionHits, liveHits, fileHits) => {
        if (!fileMatchesEl) return;
        const existingEmpty = fileMatchesEl.querySelector('[data-aux-search-empty="1"]');
        if (q && actionHits === 0 && liveHits === 0 && fileHits === 0) {
          if (!existingEmpty) {
            fileMatchesEl.innerHTML = `<div data-aux-search-empty="1" class="px-2 py-2 text-xs text-muted-foreground">No matches for "${esc(q)}"</div>`;
          } else {
            existingEmpty.textContent = `No matches for "${q}"`;
          }
        } else if (existingEmpty) {
          existingEmpty.remove();
        }
      };
      if (searchEl) {
        if (focusSearch || document.body.dataset.auxOpen === "true") {
          focusAuxOverviewSearch();
        }
        const applySearchFilter = () => {
          const q = String(searchEl.value || "").trim();
          const nq = q.toLowerCase();
          if (searchClearEl) searchClearEl.hidden = !q;
          let visibleCount = 0;
          auxSlot.querySelectorAll("[data-aux-action]").forEach((btn) => {
            const label = (btn.textContent || "").toLowerCase();
            const show = !nq || label.includes(nq);
            btn.style.display = show ? "" : "none";
            if (show) visibleCount += 1;
          });
          if (actionsWrapEl) actionsWrapEl.style.display = visibleCount > 0 ? "" : "none";
          const liveHits = filterLiveSections(nq);
          if (auxSearchTimer !== null) window.clearTimeout(auxSearchTimer);
          if (auxSearchAbort) {
            try { auxSearchAbort.abort(); } catch (_) {}
            auxSearchAbort = null;
          }
          if (!q) {
            if (fileMatchesEl) fileMatchesEl.innerHTML = "";
            return;
          }
          if (fileMatchesEl) fileMatchesEl.innerHTML = "";
          auxSearchTimer = window.setTimeout(() => {
            auxSearchTimer = null;
            const cidParam = activeConversationId ? `&id=${encodeURIComponent(activeConversationId)}` : "";
            const sCtrl = typeof AbortController === "function" ? new AbortController() : null;
            auxSearchAbort = sCtrl;
            fetch(`${remoteBase}/api/files?q=${encodeURIComponent(q)}&limit=15${cidParam}`, {
              credentials: "include",
              ...(sCtrl ? { signal: sCtrl.signal } : {}),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((data) => {
                if (auxSearchAbort === sCtrl) auxSearchAbort = null;
                if (!fileMatchesEl || activeAuxTabId !== "newTab__empty") return;
                if (String(searchEl.value || "").trim() !== q) return;
                const files = Array.isArray(data?.files) ? data.files : [];
                if (!files.length) {
                  fileMatchesEl.innerHTML = "";
                  syncSearchEmptyState(q, visibleCount, filterLiveSections(nq), 0);
                  return;
                }
                fileMatchesEl.innerHTML =
                  `<div class="px-2.5 pt-1 text-xs text-muted-foreground">Files</div>` +
                  files.slice(0, 12).map((f) => {
                    const fp = typeof f === "string" ? f : String(f.path || f.name || "");
                    return `<button type="button" data-aux-match-file="${esc(fp)}" class="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono text-secondary-foreground hover:text-foreground hover:bg-secondary/60 truncate cursor-pointer border-0 bg-transparent">${esc(fp)}</button>`;
                  }).join("");
                fileMatchesEl.querySelectorAll("[data-aux-match-file]").forEach((b) => {
                  b.addEventListener("click", () => openFileInAuxPane(b.getAttribute("data-aux-match-file")));
                });
              })
              .catch(() => {
                if (auxSearchAbort === sCtrl) auxSearchAbort = null;
                if (String(searchEl.value || "").trim() !== q) return;
                syncSearchEmptyState(q, visibleCount, filterLiveSections(nq), 0);
              });
          }, 160);
        };
        searchEl.addEventListener("input", applySearchFilter);
        searchEl.addEventListener("keydown", (ev) => {
          if (ev.key === "Escape" && searchEl.value) {
            ev.preventDefault();
            ev.stopPropagation();
            searchEl.value = "";
            applySearchFilter();
          }
        });
        if (searchClearEl) {
          searchClearEl.addEventListener("click", (ev) => {
            ev.stopPropagation();
            searchEl.value = "";
            applySearchFilter();
            searchEl.focus();
          });
        }
      }

      /* Hydrate live Artifacts, Subagents, and Background Tasks from GET /api/overview */
      let cachedAuxArtifacts = [];
      let cachedAuxSubagents = [];
      let cachedAuxTasks = [];
      const bindAuxLiveSectionHandlers = () => {
        if (!liveHost) return;
        liveHost.querySelectorAll("[data-aux-artifact-uri]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const uri = btn.getAttribute("data-aux-artifact-uri") || "";
            if (uri) openFileInAuxPane(uri);
          });
        });
        liveHost.querySelectorAll("[data-aux-subagent-id]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const sid = btn.getAttribute("data-aux-subagent-id") || "";
            const found = cachedAuxSubagents.find((s) => String(s?.id || s?.conversation_id || "") === sid);
            if (found) {
              openAuxTabByKind("Subagents", "Subagents", { focusSubagent: found });
            } else if (sid && typeof openDevboxConversation === "function") {
              openDevboxConversation(sid);
            }
          });
        });
        liveHost.querySelectorAll("[data-aux-task-id]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const tid = btn.getAttribute("data-aux-task-id") || "";
            const found = cachedAuxTasks.find((t) => String(t?.id || "") === tid);
            if (found) {
              openAuxTabByKind("Tasks", "Background Tasks", { focusTask: found });
            } else {
              openAuxTabByKind("Tasks", "Background Tasks");
            }
          });
        });
        liveHost.querySelector('[data-aux-artifacts-head="1"]')?.addEventListener("click", () => openAuxTabByKind("Artifacts", "Artifacts", { artifacts: cachedAuxArtifacts }));
        liveHost.querySelector('[data-aux-see-all="artifacts"]')?.addEventListener("click", () => openAuxTabByKind("Artifacts", "Artifacts", { artifacts: cachedAuxArtifacts }));
        liveHost.querySelector('[data-aux-see-all="subagents"]')?.addEventListener("click", () => openAuxTabByKind("Subagents", "Subagents"));
        liveHost.querySelector('[data-aux-see-all="tasks"]')?.addEventListener("click", () => openAuxTabByKind("Tasks", "Background Tasks"));
      };
      bindAuxLiveSectionHandlers();
      const cidParam = activeConversationId ? `?id=${encodeURIComponent(activeConversationId)}` : "";
      if (isExplicitGuestSession() || !hasLocalDaemonApi()) return;
      if (auxLauncherAbort) {
        try { auxLauncherAbort.abort(); } catch (_) {}
      }
      const lCtrl = typeof AbortController === "function" ? new AbortController() : null;
      auxLauncherAbort = lCtrl;
      fetch(`${remoteBase}/api/overview${cidParam}`, {
        credentials: "include",
        ...(lCtrl ? { signal: lCtrl.signal } : {}),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!liveHost || !data || activeAuxTabId !== "newTab__empty") return;
          cachedAuxArtifacts = Array.isArray(data?.artifacts?.items) ? data.artifacts.items : (Array.isArray(data?.artifacts) ? data.artifacts : []);
          cachedAuxSubagents = Array.isArray(data?.subagents?.items) ? data.subagents.items : (Array.isArray(data?.subagents) ? data.subagents : []);
          cachedAuxTasks = Array.isArray(data?.background_tasks) ? data.background_tasks : (Array.isArray(data?.tasks) ? data.tasks : []);
          liveHost.innerHTML = renderAuxLiveSectionsHtml(data);
          bindAuxLiveSectionHandlers();
          if (searchEl && String(searchEl.value || "").trim()) {
            filterLiveSections(String(searchEl.value || "").trim().toLowerCase());
          }
        })
        .catch(() => {});
    };

    openAuxLauncherAndFocus = () => {
      setAuxPanelOpen(true);
      renderAuxLauncher(true);
    };

    window.addEventListener("csg:open-aux-view", (ev) => {
      const d = ev?.detail || {};
      const v = d.view || d.tab || "Launcher";
      if (v === "Artifacts" && typeof ev?.preventDefault === "function") ev.preventDefault();
      openAuxTabByKind(v, v, {
        file: d.file || "",
        diff: d.diff || null,
        artifacts: Array.isArray(d.artifacts) ? d.artifacts : undefined,
        viewMode: d.viewMode,
        category: d.category,
        query: d.query,
        conversationId: d.conversation_id || d.conversationId || activeConversationId || ""
      });
    });
    window.addEventListener("csg:open-aux-tab", (ev) => {
      const d = ev?.detail || {};
      const v = d.tab || d.view || "";
      if (v) {
        openAuxTabByKind(v, v, {
          file: d.file || "",
          diff: d.diff || null,
          conversationId: d.conversation_id || d.conversationId || activeConversationId || ""
        });
      }
    });
    window.addEventListener("csg:open-review-diff", (ev) => {
      if (typeof ev?.preventDefault === "function") ev.preventDefault();
      const d = ev?.detail || {};
      openAuxTabByKind("Review", "Review", {
        file: d.file || "",
        diff: d.diff || null,
        conversationId: d.conversation_id || d.conversationId || activeConversationId || ""
      });
    });
    window.addEventListener("csg:open-side-question", (ev) => {
      if (typeof ev?.preventDefault === "function") ev.preventDefault();
      const d = ev?.detail || {};
      openAuxTabByKind("SideQuestion", "Side Question", {
        context: d.context || null,
        initialPrompt: d.initialPrompt || d.text || "",
        conversationId: d.conversation_id || d.conversationId || activeConversationId || ""
      });
    });
    window.addEventListener("csg:open-file", (ev) => {
      const d = ev?.detail || {};
      const p = typeof d === "string" ? d : (d.path || d.uri || d.file || "");
      if (p) {
        if (typeof ev?.preventDefault === "function") ev.preventDefault();
        openFileInAuxPane(p, { startLine: d.startLine || d.line || 0, endLine: d.endLine || 0 });
      }
    });
    renderAuxLauncher(false);
  }

  /* Delegated click handler on #csg-slot-chat so all file/web/sidecar/conversation links work (#2123 item 1) */
  const chatSlotClickHost = document.getElementById("csg-slot-chat");
  if (chatSlotClickHost && chatSlotClickHost.dataset.csgLinkDelegated !== "1") {
    chatSlotClickHost.dataset.csgLinkDelegated = "1";
    chatSlotClickHost.addEventListener("click", (ev) => {
      const target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;
      const fileLink = target.closest('a[data-file-uri], a.csg-file-link, a[href^="file://"]');
      if (fileLink && chatSlotClickHost.contains(fileLink)) {
        ev.preventDefault();
        const raw = fileLink.getAttribute("data-file-uri") || fileLink.getAttribute("href") || "";
        const m = raw.match(/#L(\d+)(?:-L?(\d+))?/i);
        const startLine = m ? Number(m[1]) : 0;
        const endLine = m && m[2] ? Number(m[2]) : startLine;
        openFileInAuxPane(raw, { startLine, endLine });
        return;
      }
      const extLink = target.closest('a[href^="https://"], a[href^="http://"]');
      if (extLink && chatSlotClickHost.contains(extLink)) {
        extLink.setAttribute("target", "_blank");
        extLink.setAttribute("rel", "noopener noreferrer");
        return;
      }
      const sidecarBtn = target.closest("button[data-sidecar-uri]");
      if (sidecarBtn && chatSlotClickHost.contains(sidecarBtn)) {
        ev.preventDefault();
        window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { uri: sidecarBtn.getAttribute("data-sidecar-uri") || "" } }));
        return;
      }
      const convBtn = target.closest("button[data-conversation-id]");
      if (convBtn && chatSlotClickHost.contains(convBtn)) {
        ev.preventDefault();
        const cid = convBtn.getAttribute("data-conversation-id") || "";
        if (cid && typeof openDevboxConversation === "function") openDevboxConversation(cid);
      }
    });
  }

  /* Universal middle-click on browser tabstrip (#3124, #3125): pinned -> New Conversation, unpinned -> close */
  const browserTabstripEl = document.getElementById("agy-browser-tabstrip");
  if (browserTabstripEl) {
    browserTabstripEl.addEventListener("pointerover", (ev) => {
      const tab = ev.target && typeof ev.target.closest === "function"
        ? ev.target.closest(".agy-tab[data-conversation-id]")
        : null;
      if (!tab) return;
      const hoverCid = String(tab.getAttribute("data-conversation-id") || "").trim();
      if (!hoverCid || hoverCid === activeConversationId || tabDomCache.has(hoverCid) || convTurnCache.has(hoverCid) || prefetchInFlight.has(hoverCid)) return;
      if (hoverPrefetchTimer !== null) window.clearTimeout(hoverPrefetchTimer);
      hoverPrefetchTimer = window.setTimeout(() => {
        hoverPrefetchTimer = null;
        if (hoverCid === activeConversationId || tabDomCache.has(hoverCid) || convTurnCache.has(hoverCid) || prefetchInFlight.has(hoverCid)) return;
        prefetchInFlight.add(hoverCid);
        fetch(`${ENV_API_BASE}/api/thread/snapshot?id=${encodeURIComponent(hoverCid)}&limit=60`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((snap) => {
            if (!snap || !Array.isArray(snap.turns) || snap.turns.length === 0) return;
            let maxSeq = Number(snap.last_seq || 0);
            for (const t of snap.turns) {
              const s = Number(t?.seq ?? t?.step_index ?? 0);
              if (s > maxSeq) maxSeq = s;
            }
            cacheSetConv(hoverCid, {
              turns: snap.turns.slice(-60),
              oldestSeq: Number(snap.oldest_seq || 0),
              lastSeq: maxSeq,
              hasMore: Boolean(snap.has_more),
            });
          })
          .catch(() => {})
          .finally(() => prefetchInFlight.delete(hoverCid));
      }, 80);
    }, { passive: true });
  }
  if (browserTabstripEl && browserTabstripEl.dataset.csgAuxClickBound !== "1") {
    browserTabstripEl.dataset.csgAuxClickBound = "1";
    browserTabstripEl.addEventListener("mousedown", (ev) => {
      if (ev.button === 1 && ev.target && ev.target.closest(".agy-tab")) {
        ev.preventDefault();
      }
    });
    browserTabstripEl.addEventListener("auxclick", (ev) => {
      if (ev.button !== 1) return;
      const tab = ev.target && ev.target.closest(".agy-tab");
      if (!tab) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (tab.getAttribute("data-pinned") !== "0") {
        const newConvBtnEl = document.getElementById("new-conversation-button");
        if (newConvBtnEl) newConvBtnEl.click();
        else window.dispatchEvent(new CustomEvent("csg:new-conversation"));
        return;
      }
      tab.querySelector(".agy-tab-close")?.click();
    });
  }

  /* Sidebar, Aux, and Navigation Shortcuts (#2123 item 3; NEVER intercept Ctrl+R/Shift+R/Meta+R/F5/F12/Ctrl+Shift+I) */
  const handleShellShortcutAction = (actionId) => {
    switch (actionId) {
      case "closeTab":
      case "closeAuxTab": {
        if (closeActiveAuxTab()) return true;
        if (document.getElementById("csg-split-pane") && window.CSGTabstripDnd && typeof window.CSGTabstripDnd.closeSplitPane === "function") {
          window.CSGTabstripDnd.closeSplitPane();
          return true;
        }
        const activeConvTab = document.querySelector(
          '#agy-browser-tabstrip .agy-tab[data-active="1"], #agy-browser-tabstrip .agy-tab[aria-selected="true"]'
        );
        if (activeConvTab) {
          /* Pinned tab rule (#3125): do NOT unpin; navigate to New Conversation */
          if (activeConvTab.getAttribute("data-pinned") !== "0") {
            const newConvBtnEl = document.getElementById("new-conversation-button");
            if (newConvBtnEl) newConvBtnEl.click();
            else window.dispatchEvent(new CustomEvent("csg:new-conversation"));
            return true;
          }
          const closeBtn = activeConvTab.querySelector(".agy-tab-close");
          if (closeBtn) {
            closeBtn.click();
            return true;
          }
        }
        return false;
      }
      case "newAuxTab":
      case "openQuickOpen":
      case "quickOpen":
        openAuxLauncherAndFocus();
        return true;
      case "reopenClosedTab":
        return reopenClosedAuxTab();
      case "toggleSidebar":
      case "toggleLeftSidebar":
        (document.getElementById("toggle-left-sidebar") || document.getElementById("sidebar-toggle"))?.click();
        return true;
      case "toggleAuxSidebar":
      case "toggleSidePanel": {
        const now = Date.now();
        if (now - (handleShellShortcutAction._lastAuxToggleMs || 0) < 80) return true;
        handleShellShortcutAction._lastAuxToggleMs = now;
        const nextOpen = document.body.dataset.auxOpen !== "true";
        document.body.dataset.auxOpen = nextOpen ? "true" : "false";
        const auxBtn = document.getElementById("toggle-aux-sidebar");
        if (auxBtn) auxBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        notifyCore(SHELL_EVENTS.toggleAuxPanel, document.body.dataset.auxOpen);
        return true;
      }
      case "maximizeAuxSidebar":
      case "toggleMaximizeSidePanel":
        document.body.dataset.auxMaximized = document.body.dataset.auxMaximized === "true" ? "false" : "true";
        return true;
      case "toggleOverview": {
        if (typeof toggleFloatingOverviewCard === "function") {
          toggleFloatingOverviewCard();
          return true;
        }
        const ovHost = document.getElementById("csg-floating-overview-host");
        if (ovHost) { ovHost.classList.toggle("hidden"); return true; }
        return false;
      }
      case "openReview":
        openAuxTabByKind("Review", "Review");
        return true;
      case "toggleTerminal":
        openAuxTabByKind("Terminal", "Terminal");
        return true;
      case "openNewConversation":
        document.getElementById("new-conversation-button")?.click();
        return true;
      case "openSettings":
        window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general" } }));
        return true;
      case "openModelSelector":
        document.querySelector('[data-testid="model-selector-trigger"]')?.click();
        return true;
      case "openProjectSelector":
        (document.getElementById("csg-workspace-picker") || document.querySelector('[data-testid="project-selector-trigger"]'))?.click();
        return true;
      case "openEnvironmentSelector":
        (document.getElementById("csg-ssh-footer-btn") || document.querySelector('[data-testid="environment-selector-trigger"]'))?.click();
        return true;
      case "navigateBack":
        goNavBack();
        return true;
      case "navigateForward":
        goNavForward();
        return true;
      default:
        return false;
    }
  };

  /* Wave 38d (#2257): Wire nav back/forward history stack, Open Editor, New conversation in section, and lazy QR Sync modal */
  const navHistoryStack = [activeConversationId ? { type: "conv", id: String(activeConversationId) } : { type: "home" }];
  let navHistoryIdx = 0;
  let navHistoryApplying = false;

  const syncNavHistoryButtons = () => {
    const backBtn = document.getElementById("nav-back-button");
    const fwdBtn = document.getElementById("nav-forward-button");
    const applyNavBtnState = (btn, isDisabled) => {
      if (!btn) return;
      btn.disabled = isDisabled;
      btn.setAttribute("aria-disabled", isDisabled ? "true" : "false");
      btn.classList.toggle("opacity-40", isDisabled);
      btn.classList.toggle("cursor-default", isDisabled);
      btn.classList.toggle("cursor-pointer", !isDisabled);
    };
    applyNavBtnState(backBtn, navHistoryIdx <= 0);
    applyNavBtnState(fwdBtn, navHistoryIdx >= navHistoryStack.length - 1);
  };

  const pushNavHistory = (entry) => {
    if (navHistoryApplying) return;
    const cur = navHistoryStack[navHistoryIdx];
    if (cur && cur.type === entry.type && (cur.id || "") === (entry.id || "")) {
      syncNavHistoryButtons();
      return;
    }
    if (navHistoryIdx < navHistoryStack.length - 1) {
      navHistoryStack.splice(navHistoryIdx + 1);
    }
    navHistoryStack.push(entry);
    if (navHistoryStack.length > 50) navHistoryStack.shift();
    navHistoryIdx = navHistoryStack.length - 1;
    syncNavHistoryButtons();
  };

  const applyNavHistoryEntry = (entry) => {
    if (!entry) return;
    navHistoryApplying = true;
    try {
      if (entry.type === "conv" && entry.id && typeof openDevboxConversation === "function") {
        openDevboxConversation(entry.id, entry.title || "");
      } else {
        window.dispatchEvent(new CustomEvent("csg:new-conversation"));
      }
    } finally {
      navHistoryApplying = false;
      syncNavHistoryButtons();
    }
  };

  const goNavBack = () => {
    if (navHistoryIdx > 0) {
      navHistoryIdx -= 1;
      applyNavHistoryEntry(navHistoryStack[navHistoryIdx]);
      return true;
    }
    window.history.back();
    return true;
  };

  const goNavForward = () => {
    if (navHistoryIdx < navHistoryStack.length - 1) {
      navHistoryIdx += 1;
      applyNavHistoryEntry(navHistoryStack[navHistoryIdx]);
      return true;
    }
    window.history.forward();
    return true;
  };

  window.addEventListener("csg:open-conversation", (ev) => {
    const cid = String(ev?.detail?.conversationId || ev?.detail?.id || ev?.detail?.conversation_id || "").trim();
    if (cid) pushNavHistory({ type: "conv", id: cid, title: String(ev?.detail?.title || "") });
  });
  window.addEventListener("csg:new-conversation", () => {
    pushNavHistory({ type: "home" });
  });

  const navBackBtn = document.getElementById("nav-back-button");
  if (navBackBtn && navBackBtn.dataset.csgNavBound !== "1") {
    navBackBtn.dataset.csgNavBound = "1";
    navBackBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      goNavBack();
    });
  }
  const navFwdBtn = document.getElementById("nav-forward-button");
  if (navFwdBtn && navFwdBtn.dataset.csgNavBound !== "1") {
    navFwdBtn.dataset.csgNavBound = "1";
    navFwdBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      goNavForward();
    });
  }
  syncNavHistoryButtons();

  const applyHeaderButtonTooltips = () => {
    const tips = [
      ["toggle-left-sidebar", "Toggle Sidebar (Ctrl+B)"],
      ["sidebar-toggle", "Toggle Sidebar (Ctrl+B)"],
      ["nav-back-button", "Go Back (Alt+Left)"],
      ["nav-forward-button", "Go Forward (Alt+Right)"],
      ["titlebar-more-actions", "More actions"],
      ["agy-sidebar-usage-toggle-btn", "View Usage"],
      ["titlebar-open-editor", "Toggle Overview (Ctrl+Alt+O)"],
      ["titlebar-edit-button", "Hotbox"],
      ["titlebar-history-button", "Toggle Usage"],
      ["toggle-aux-sidebar", "Toggle Side Panel (Ctrl+Shift+B)"],
    ];
    for (const [id, tip] of tips) {
      const el = document.getElementById(id);
      if (!el) continue;
      const cur = el.getAttribute("title");
      if (!cur || (id === "titlebar-open-editor" && cur === "Open Editor")) {
        el.setAttribute("title", tip);
      }
    }
  };
  applyHeaderButtonTooltips();

  const usageToggleBtn = document.getElementById("agy-sidebar-usage-toggle-btn");
  if (usageToggleBtn) {
    bindUsageClockBtn(usageToggleBtn);
    window.addEventListener("csg:usage-toggle", (ev) => {
      const isOpen = Boolean(ev && ev.detail && ev.detail.open);
      usageToggleBtn.setAttribute("aria-pressed", isOpen ? "true" : "false");
    });
  }

  const openEditorBtn = document.getElementById("titlebar-open-editor");
  if (openEditorBtn && openEditorBtn.dataset.csgEditorBound !== "1") {
    openEditorBtn.dataset.csgEditorBound = "1";
    openEditorBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof toggleFloatingOverviewCard === "function") {
        toggleFloatingOverviewCard();
      }
    });
  }

  for (const newSecBtn of document.querySelectorAll('button[aria-label="New conversation in section"]')) {
    if (newSecBtn.dataset.csgNewSecBound === "1") continue;
    newSecBtn.dataset.csgNewSecBound = "1";
    newSecBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      window.dispatchEvent(new CustomEvent("csg:new-conversation"));
    });
  }

  if (typeof window.csgOpenQrSync !== "function" || window.csgOpenQrSync._csgLazyShim) {
    let qrSyncLoadPromise = null;
    window.csgOpenQrSync = (openerEl = null, opts = {}) => {
      const isPlainOpts =
        openerEl &&
        typeof openerEl === "object" &&
        !(typeof HTMLElement !== "undefined" && openerEl instanceof HTMLElement);
      const merged = isPlainOpts
        ? { baseUrl: "", ...openerEl, ...(opts && typeof opts === "object" ? opts : {}) }
        : { baseUrl: "", ...(opts && typeof opts === "object" ? opts : {}) };
      const opener = !isPlainOpts && openerEl ? openerEl : (merged.openerEl || null);
      const initialMode = merged.mode === "scan" || merged.mode === "join" ? "scan" : "present";
      if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
        return Promise.resolve(window.csgQrSyncModal.open(opener, initialMode)).then(() => window.csgQrSyncModal);
      }
      if (!qrSyncLoadPromise) {
        qrSyncLoadPromise = import("/ui/dialogs/qr_sync_modal.js")
          .then((mod) => {
            const ctrl = typeof mod.wireQrSyncModal === "function"
              ? mod.wireQrSyncModal({ baseUrl: "", ...merged })
              : null;
            return ctrl;
          })
          .catch((err) => {
            qrSyncLoadPromise = null;
            throw err;
          });
      }
      return qrSyncLoadPromise.then(async (ctrl) => {
        if (ctrl && typeof ctrl.open === "function") {
          await ctrl.open(opener, initialMode);
        }
        return ctrl;
      }).catch(() => null);
    };
  }
  if (!window.__csgQrSyncEventBound) {
    window.__csgQrSyncEventBound = true;
    window.addEventListener("csg:open-qr-sync", (ev) => {
      if (typeof window.csgOpenQrSync === "function" && !window.csgOpenQrSync._csgLazyShim) {
        const detail = ev && ev.detail && typeof ev.detail === "object" ? ev.detail : {};
        window.csgOpenQrSync(null, { baseUrl: "", ...detail });
      }
    });
  }

  window.addEventListener("csg:shortcut", (ev) => {
    const d = ev?.detail || {};
    if (d.actionId) handleShellShortcutAction(d.actionId);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) return;
    const k = String(ev.key || "");
    const kl = k.toLowerCase();
    const mod = ev.ctrlKey || ev.metaKey;
    /* NEVER intercept browser reload or DevTools shortcuts */
    if (k === "F5" || k === "F12") return;
    if (mod && kl === "r") return;
    if (ev.ctrlKey && ev.shiftKey && kl === "i") return;

    if (ev.altKey && !mod && !ev.shiftKey) {
      if (k === "ArrowLeft") { ev.preventDefault(); handleShellShortcutAction("navigateBack"); return; }
      if (k === "ArrowRight") { ev.preventDefault(); handleShellShortcutAction("navigateForward"); return; }
      if (kl === "w") { if (handleShellShortcutAction("closeTab")) ev.preventDefault(); return; }
    }
    if (!mod) return;

    if (ev.altKey && !ev.shiftKey && kl === "b") { ev.preventDefault(); ev.stopImmediatePropagation(); handleShellShortcutAction("toggleAuxSidebar"); return; }
    if (ev.altKey && !ev.shiftKey && kl === "o") { ev.preventDefault(); handleShellShortcutAction("toggleOverview"); return; }
    if (ev.altKey) return;

    if (ev.shiftKey) {
      if (kl === "t") { if (handleShellShortcutAction("reopenClosedTab")) ev.preventDefault(); return; }
      if (kl === "b") { ev.preventDefault(); ev.stopImmediatePropagation(); handleShellShortcutAction("toggleAuxSidebar"); return; }
      if (kl === "m") { ev.preventDefault(); handleShellShortcutAction("maximizeAuxSidebar"); return; }
      if (kl === "d") { ev.preventDefault(); handleShellShortcutAction("openReview"); return; }
      if (kl === "l") { ev.preventDefault(); handleShellShortcutAction("openNewConversation"); return; }
      if (kl === "o") { ev.preventDefault(); handleShellShortcutAction("openNewConversation"); return; }
      if (k === "`" || k === "~") { ev.preventDefault(); handleShellShortcutAction("toggleTerminal"); return; }
      return;
    }

    if (kl === "k") { ev.preventDefault(); window.dispatchEvent(new CustomEvent("csg:open-command-palette")); return; }
    if (kl === "w") { if (handleShellShortcutAction("closeTab")) ev.preventDefault(); return; }
    if (kl === "t") { ev.preventDefault(); handleShellShortcutAction("newAuxTab"); return; }
    if (kl === "b") { ev.preventDefault(); handleShellShortcutAction("toggleSidebar"); return; }
    if (kl === "p") { ev.preventDefault(); handleShellShortcutAction("openQuickOpen"); return; }
    if (kl === "d") { ev.preventDefault(); handleShellShortcutAction("openReview"); return; }
    if (kl === "j" || k === "`") { ev.preventDefault(); handleShellShortcutAction("toggleTerminal"); return; }
    if (kl === "n") { ev.preventDefault(); handleShellShortcutAction("openNewConversation"); return; }
    if (k === "," || ev.code === "Comma") { ev.preventDefault(); handleShellShortcutAction("openSettings"); return; }
    if (k === "/") { ev.preventDefault(); handleShellShortcutAction("openModelSelector"); return; }
    if (k === ";") { ev.preventDefault(); handleShellShortcutAction("openProjectSelector"); return; }
    if (k === ".") { ev.preventDefault(); handleShellShortcutAction("openEnvironmentSelector"); return; }
    if (k >= "1" && k <= "9") {
      const idx = Number(k) - 1;
      const tabs = document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-conversation-id]");
      if (tabs[idx]) {
        ev.preventDefault();
        tabs[idx].click();
      }
    }
  });

  window.CSGRemoteTrust = Object.freeze({
    openRemotePanel: () => renderRemoteTrustDialog(),
    openDeviceTrustPrompt: () => renderRemoteTrustDialog(),
    getState: () => ({ ...remoteState }),
  });
  window.addEventListener("csg:open-remote-panel", () => renderRemoteTrustDialog());
  window.addEventListener("csg:open-device-trust", () => renderRemoteTrustDialog());

  /* Mobile responsive bridge exposing real shell state transitions to web/ui/mobile/responsive_mobile.js */
  window.CSGMobileHooks = Object.freeze({
    openSidebar() {
      if (window.CSGSidebarController) {
        window.CSGSidebarController.setCollapsed(false, { persist: !window.CSGSidebarController.isDrawer(), notify: true });
        return;
      }
      document.body.dataset.sidebarOpen = "true";
      document.body.dataset.sidebarCollapsed = "false";
      document.documentElement.setAttribute("data-sidebar-collapsed", "false");
      const btn = document.getElementById("sidebar-toggle");
      if (btn) btn.setAttribute("aria-expanded", "true");
      window.dispatchEvent(new CustomEvent("csg:mobile-sidebar-change", { detail: { open: true } }));
    },
    closeSidebar() {
      if (window.CSGSidebarController) {
        window.CSGSidebarController.setCollapsed(true, { persist: !window.CSGSidebarController.isDrawer(), notify: true });
        return;
      }
      document.body.dataset.sidebarOpen = "false";
      document.body.dataset.sidebarCollapsed = "true";
      document.documentElement.setAttribute("data-sidebar-collapsed", "true");
      const btn = document.getElementById("sidebar-toggle");
      if (btn) btn.setAttribute("aria-expanded", "false");
      window.dispatchEvent(new CustomEvent("csg:mobile-sidebar-change", { detail: { open: false } }));
    },
    toggleSidebar() {
      if (window.CSGSidebarController) {
        window.CSGSidebarController.toggle();
        return;
      }
      if (document.body.dataset.sidebarOpen === "true") {
        window.CSGMobileHooks.closeSidebar();
      } else {
        window.CSGMobileHooks.openSidebar();
      }
    },
    openAuxTab(kind, label, opts = null) {
      if (typeof openAuxTabByKind === "function") {
        openAuxTabByKind(kind, label || kind, opts);
      } else {
        document.body.dataset.auxOpen = "true";
      }
      window.dispatchEvent(new CustomEvent("csg:mobile-aux-change", { detail: { open: true, kind } }));
    },
    closeAux() {
      document.body.dataset.auxOpen = "false";
      const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
      if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "false");
      window.dispatchEvent(new CustomEvent("csg:mobile-aux-change", { detail: { open: false, kind: "" } }));
    },
    openSettings(tab = "general") {
      openRealSettingsModal().then(() => {
        if (tab && settingsCtrl && typeof settingsCtrl.setTab === "function") {
          settingsCtrl.setTab(tab);
        }
      }).catch(() => {});
    },
    openRemoteDialog() {
      if (window.CSGRemoteSurface && typeof window.CSGRemoteSurface.renderRemoteTrustDialog === "function") {
        window.CSGRemoteSurface.renderRemoteTrustDialog();
      } else {
        renderRemoteTrustDialog();
      }
    },
    openFirejailManager() {
      if (window.CSGRemoteSurface && typeof window.CSGRemoteSurface.openFirejailManager === "function") {
        window.CSGRemoteSurface.openFirejailManager();
      } else {
        openFirejailManagerDialog();
      }
    },
    newConversation() {
      document.getElementById("new-conversation-button")?.click();
    },
    cyclePinnedTab(dir = 1) {
      const tabs = Array.from(document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-conversation-id]"));
      if (!tabs.length) return false;
      const curIdx = tabs.findIndex((t) => t.getAttribute("data-active") === "1" || t.getAttribute("aria-selected") === "true");
      const nextIdx = curIdx < 0 ? 0 : (curIdx + (dir < 0 ? -1 : 1) + tabs.length) % tabs.length;
      tabs[nextIdx]?.click();
      return true;
    },
    openQuickSwitcher(scope = "Conversations") {
      openSearchConversationsPalette(scope);
    },
    getExecutionTarget() {
      const curHost = getActiveHostId();
      return {
        mode: firejailState.mode || "browser",
        host: curHost,
        jail: firejailState.jail || "",
      };
    },
    shouldUseCustomFooter() {
      return shouldUseCustomFooter();
    },
    selectExecutionTarget(target) {
      selectExecutionTarget(target);
    },
    selectHostLayer(hostId, label) {
      selectHostLayer(hostId, label);
    },
    selectJailLayer(jailName) {
      selectJailLayer(jailName);
    },
    listFirejailJails() {
      return fetchFirejailJails();
    },
    getCachedFirejailJails() {
      return firejailState.jails.slice();
    },
    getConversations() {
      const out = [];
      const seen = new Set();
      const push = (item) => {
        if (!item) return;
        const id = String(item.id || item.conversation_id || "").trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        out.push({
          id,
          title: String(item.title || id.slice(0, 12)),
          project: String(item.project || ""),
          pinned: Boolean(item.pinned),
        });
      };
      if (typeof convMetaCache !== "undefined" && convMetaCache) {
        for (const [id, meta] of convMetaCache.entries()) push({ id, ...meta });
      }
      for (const tab of document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-conversation-id]")) {
        push({
          id: tab.getAttribute("data-conversation-id"),
          title: tab.querySelector(".agy-tab-title")?.textContent?.trim(),
          pinned: tab.getAttribute("data-pinned") !== "0",
        });
      }
      for (const row of document.querySelectorAll('#csg-conversations-list [data-conversation-id], #csg-projects-list [data-csg-proj-conv-id]')) {
        push({
          id: row.getAttribute("data-conversation-id") || row.getAttribute("data-csg-proj-conv-id"),
          title: row.textContent?.trim(),
          pinned: row.getAttribute("data-pinned") === "true",
        });
      }
      return out;
    },
    openModelPicker(anchorEl) {
      const trigger = document.querySelector('[data-testid="model-selector-trigger"], #csg-model-selector-trigger');
      const btn = (anchorEl && anchorEl === trigger) ? anchorEl : trigger;
      if (btn && typeof btn.click === "function") btn.click();
    },
    openUsage() {
      if (typeof window.csgToggleUsagePopover === "function") {
        window.csgToggleUsagePopover(null, true);
      }
    },
    openQrSync() {
      if (typeof window.csgOpenQrSync === "function") window.csgOpenQrSync(null, { baseUrl: "" });
      else window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { baseUrl: "" } }));
    },
    openInstallPwa() {
      if (typeof window.csgOpenInstallModal === "function") window.csgOpenInstallModal();
      else if (window.CSGPwa && typeof window.CSGPwa.promptInstall === "function") window.CSGPwa.promptInstall();
    },
    setTheme(themeName) {
      const t = String(themeName || "").trim();
      if (!t) return;
      document.documentElement.setAttribute("data-csg-theme", t);
      document.documentElement.setAttribute("data-agy-theme", t);
      document.body.setAttribute("data-csg-theme", t);
      document.body.setAttribute("data-agy-theme", t);
      try {
        let parsed = {};
        try {
          const raw = window.localStorage.getItem("csg.settings.state.v1");
          if (raw) {
            const p = JSON.parse(raw);
            if (p && typeof p === "object" && !Array.isArray(p)) parsed = p;
          }
        } catch (_) {}
        parsed.theme = t;
        window.localStorage.setItem("csg.settings.state.v1", JSON.stringify(parsed));
      } catch (_) {}
      window.dispatchEvent(new CustomEvent("csg:theme-changed", { detail: { theme: t } }));
    },
    toggleFestive() {
      let cur = { snow: true, frost: true, christmasHat: true };
      try {
        const raw = window.localStorage.getItem("agy.festive.v1");
        if (raw) {
          const p = JSON.parse(raw);
          if (p && typeof p === "object" && !Array.isArray(p)) cur = { ...cur, ...p };
        }
      } catch (_) {}
      const nextOn = !(cur.snow || cur.frost || cur.christmasHat);
      const next = { snow: nextOn, frost: nextOn, christmasHat: nextOn, userConfigured: true };
      try {
        window.localStorage.setItem("agy.festive.v1", JSON.stringify(next));
      } catch (_) {}
      applyFestiveModState();
      window.dispatchEvent(new CustomEvent("csg:festive-changed", { detail: next }));
      return nextOn;
    },
  });
  /* Floating Overview card mount + auto-hide on aux/narrow + draggable left/right sashes (#1845, #2774, #3121) */
  let overviewHandle = null;
  let overviewAutoHidden = false;
  let overviewWasOpenBeforeAutoHide = false;

  let overviewRaf = 0;
  let lastOverviewReserve = "";
  const syncOverviewAutoHide = () => {
    const homeMain = document.getElementById("agy-home");
    const host = document.getElementById("csg-floating-overview-host");
    const auxOpen = document.body.dataset.auxOpen === "true";
    const winW = window.innerWidth;
    const homeRect = homeMain ? homeMain.getBoundingClientRect() : null;
    const homeW = homeRect ? homeRect.width : winW;
    const threadEl = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
    const threadRect = threadEl ? threadEl.getBoundingClientRect() : null;
    const wouldOverlapThread = Boolean(
      homeRect && threadRect && threadRect.width > 0 && homeRect.right - 348 < threadRect.right + 12
    );
    /* Anti-overlap threshold (#3401, #3583): require viewport > 1736px (256px sidebar + 1480px pane), homeW >= 1480px, AND zero thread overlap */
    const shouldHide = auxOpen || winW <= 1736 || (homeW > 0 && homeW < 1480) || wouldOverlapThread;
    if (shouldHide) {
      if (!overviewAutoHidden) {
        overviewAutoHidden = true;
        overviewWasOpenBeforeAutoHide = Boolean(overviewHandle && typeof overviewHandle.isOpen === "function" && overviewHandle.isOpen());
        if (overviewWasOpenBeforeAutoHide && overviewHandle && typeof overviewHandle.setOpen === "function") {
          overviewHandle.setOpen(false, { fromSync: true, persist: false });
        }
      }
      if (host && host.getAttribute("data-auto-hidden") !== "1") {
        host.setAttribute("data-auto-hidden", "1");
      }
      if (homeMain && lastOverviewReserve !== "0px") {
        lastOverviewReserve = "0px";
        homeMain.style.setProperty("--csg-overview-reserve", "0px");
      }
    } else {
      if (overviewAutoHidden) {
        overviewAutoHidden = false;
        if (host && host.hasAttribute("data-auto-hidden")) host.removeAttribute("data-auto-hidden");
        if (overviewWasOpenBeforeAutoHide && overviewHandle && typeof overviewHandle.setOpen === "function") {
          overviewHandle.setOpen(true, { fromSync: true, persist: false });
        }
        overviewWasOpenBeforeAutoHide = false;
      } else if (host && host.getAttribute("data-auto-hidden") === "1") {
        host.removeAttribute("data-auto-hidden");
      }
      const isVisiblyOpen = Boolean(
        overviewHandle && typeof overviewHandle.isOpen === "function" && overviewHandle.isOpen()
      );
      const nextReserve = isVisiblyOpen && wouldOverlapThread ? "336px" : "0px";
      if (homeMain && nextReserve !== lastOverviewReserve) {
        lastOverviewReserve = nextReserve;
        homeMain.style.setProperty("--csg-overview-reserve", nextReserve);
      }
    }
  };
  const scheduleOverviewAutoHide = () => {
    if (overviewRaf) return;
    overviewRaf = window.requestAnimationFrame(() => {
      overviewRaf = 0;
      syncOverviewAutoHide();
    });
  };

  onBodyAttrChange(["data-aux-open"], scheduleOverviewAutoHide);
  const homeMainForObs = document.getElementById("agy-home");
  if (homeMainForObs && typeof ResizeObserver === "function") {
    new ResizeObserver(scheduleOverviewAutoHide).observe(homeMainForObs);
  }
  window.addEventListener("resize", scheduleOverviewAutoHide, { passive: true });

  /* Draggable left (#sidebar-sash) and right ([data-split-sash="aux"]) resize sashes (#3121) */
  const setupDraggableSashes = () => {
    const sbWrap = document.getElementById("sidebar-pane-wrap");
    const sbSash = document.getElementById("sidebar-sash");
    const auxSplit = document.getElementById("aux-pane-split");
    const auxWrap = document.getElementById("aux-side-panel-wrap");

    const isSidebarRight = () => document.documentElement.getAttribute("data-agy-sidebar") === "right";
    const syncSidebarSashPos = (widthOverride) => {
      if (!sbSash || !sbWrap) return;
      if (document.body.dataset.sidebarCollapsed === "true") return;
      const w = typeof widthOverride === "number" ? widthOverride : sbWrap.getBoundingClientRect().width;
      if (w <= 0) return;
      const offset = `${Math.round(w) - 4}px`;
      if (isSidebarRight()) {
        sbSash.style.left = "auto";
        sbSash.style.right = offset;
      } else {
        sbSash.style.right = "auto";
        sbSash.style.left = offset;
      }
    };
    const applySidebarWidth = (px) => {
      const clamped = Math.max(200, Math.min(440, Math.round(px)));
      if (sbWrap) {
        sbWrap.style.setProperty("--sidebar-width-user", `${clamped}px`);
        sbWrap.style.setProperty("--sidebar-width", `${clamped}px`);
        sbWrap.style.removeProperty("width");
      }
      if (document.documentElement) {
        document.documentElement.style.setProperty("--sidebar-width", `${clamped}px`);
      }
      syncSidebarSashPos(clamped);
      return clamped;
    };
    const applyAuxWidth = (px) => {
      const maxW = Math.max(420, Math.min(Math.round(window.innerWidth * 0.65), window.innerWidth - 301));
      const clamped = Math.max(308, Math.min(maxW, Math.round(px)));
      if (auxWrap) auxWrap.style.setProperty("--aux-pane-width-user", `${clamped}px`);
      return clamped;
    };

    try {
      const savedSbRaw =
        window.localStorage.getItem("csg.sidebarWidth") ||
        window.localStorage.getItem("csg.sidebar.width") ||
        window.localStorage.getItem("agy.sidebar.width");
      const savedSb = savedSbRaw ? Math.round(Number(savedSbRaw)) : 0;
      if (Number.isFinite(savedSb) && savedSb > 0) {
        const clamped = applySidebarWidth(savedSb);
        syncSidebarSashPos(clamped);
      } else {
        syncSidebarSashPos();
      }
      const savedAux = Number(window.localStorage.getItem("csg.auxWidth") || 0);
      if (Number.isFinite(savedAux) && savedAux >= 308) applyAuxWidth(savedAux);
    } catch (_) {
      syncSidebarSashPos();
    }

    if (sbSash && sbWrap && sbSash.dataset.csgSashBound !== "1") {
      sbSash.dataset.csgSashBound = "1";
      sbSash.style.zIndex = "40";
      sbSash.style.pointerEvents = "auto";
      window.addEventListener("resize", () => syncSidebarSashPos(), { passive: true });
      let sbDragging = false;
      const startSidebarDrag = (ev, usePointer) => {
        if (sbDragging || ev.button !== 0 || document.body.dataset.sidebarCollapsed === "true") return;
        sbDragging = true;
        ev.preventDefault();
        ev.stopPropagation();
        const startX = ev.clientX;
        const startW = sbWrap.getBoundingClientRect().width || 256;
        let lastW = startW;
        const activePointerId = usePointer && typeof ev.pointerId === "number" ? ev.pointerId : null;
        let pointerCaptured = false;
        let cleaned = false;
        sbSash.setAttribute("data-dragging", "1");
        document.body.dataset.sashDragging = "1";
        if (activePointerId !== null && typeof sbSash.setPointerCapture === "function") {
          try {
            sbSash.setPointerCapture(activePointerId);
            pointerCaptured = true;
          } catch (_) {}
        }
        const onMove = (mev) => {
          if (cleaned) return;
          if (activePointerId !== null && typeof mev.pointerId === "number" && mev.pointerId !== activePointerId) return;
          const dx = isSidebarRight() ? -(mev.clientX - startX) : (mev.clientX - startX);
          lastW = applySidebarWidth(startW + dx);
        };
        const onUp = (uev) => {
          if (cleaned) return;
          if (
            uev &&
            (uev.type === "pointerup" || uev.type === "pointercancel") &&
            activePointerId !== null &&
            typeof uev.pointerId === "number" &&
            uev.pointerId !== activePointerId
          ) {
            return;
          }
          cleaned = true;
          sbDragging = false;
          sbSash.removeAttribute("data-dragging");
          delete document.body.dataset.sashDragging;
          if (pointerCaptured && activePointerId !== null && typeof sbSash.releasePointerCapture === "function") {
            try {
              if (typeof sbSash.hasPointerCapture !== "function" || sbSash.hasPointerCapture(activePointerId)) {
                sbSash.releasePointerCapture(activePointerId);
              }
            } catch (_) {}
          }
          sbSash.removeEventListener("lostpointercapture", onUp);
          window.removeEventListener("blur", onUp);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          try {
            window.localStorage.setItem("csg.sidebarWidth", String(lastW));
            window.localStorage.setItem("csg.sidebar.width", String(lastW));
          } catch (_) {}
        };
        if (usePointer) {
          sbSash.addEventListener("lostpointercapture", onUp);
          window.addEventListener("blur", onUp);
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        } else {
          window.addEventListener("blur", onUp);
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        }
      };
      sbSash.addEventListener("pointerdown", (ev) => startSidebarDrag(ev, true));
      sbSash.addEventListener("mousedown", (ev) => startSidebarDrag(ev, false));
    }

    if (auxSplit && auxWrap && !auxSplit.querySelector('[data-split-sash="aux"]')) {
      const auxSash = document.createElement("div");
      auxSash.setAttribute("data-split-sash", "aux");
      auxSash.setAttribute("role", "separator");
      auxSash.setAttribute("aria-orientation", "vertical");
      auxSash.setAttribute("aria-label", "Resize side panel");
      auxSash.setAttribute("tabindex", "0");
      auxSplit.insertBefore(auxSash, auxWrap);
      let auxDragging = false;
      const startAuxDrag = (ev, usePointer) => {
        if (auxDragging || ev.button !== 0 || document.body.dataset.auxOpen !== "true") return;
        auxDragging = true;
        ev.preventDefault();
        ev.stopPropagation();
        const startX = ev.clientX;
        const startW = auxWrap.getBoundingClientRect().width || 720;
        let lastW = startW;
        const activePointerId = usePointer && typeof ev.pointerId === "number" ? ev.pointerId : null;
        let pointerCaptured = false;
        let cleaned = false;
        auxSash.setAttribute("data-dragging", "1");
        document.body.dataset.sashDragging = "1";
        if (activePointerId !== null && typeof auxSash.setPointerCapture === "function") {
          try {
            auxSash.setPointerCapture(activePointerId);
            pointerCaptured = true;
          } catch (_) {}
        }
        const onMove = (mev) => {
          if (cleaned) return;
          if (activePointerId !== null && typeof mev.pointerId === "number" && mev.pointerId !== activePointerId) return;
          lastW = applyAuxWidth(startW - (mev.clientX - startX));
        };
        const onUp = (uev) => {
          if (cleaned) return;
          if (
            uev &&
            (uev.type === "pointerup" || uev.type === "pointercancel") &&
            activePointerId !== null &&
            typeof uev.pointerId === "number" &&
            uev.pointerId !== activePointerId
          ) {
            return;
          }
          cleaned = true;
          auxDragging = false;
          auxSash.removeAttribute("data-dragging");
          delete document.body.dataset.sashDragging;
          if (pointerCaptured && activePointerId !== null && typeof auxSash.releasePointerCapture === "function") {
            try {
              if (typeof auxSash.hasPointerCapture !== "function" || auxSash.hasPointerCapture(activePointerId)) {
                auxSash.releasePointerCapture(activePointerId);
              }
            } catch (_) {}
          }
          auxSash.removeEventListener("lostpointercapture", onUp);
          window.removeEventListener("blur", onUp);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          try { window.localStorage.setItem("csg.auxWidth", String(lastW)); } catch (_) {}
        };
        if (usePointer) {
          auxSash.addEventListener("lostpointercapture", onUp);
          window.addEventListener("blur", onUp);
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        } else {
          window.addEventListener("blur", onUp);
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        }
      };
      auxSash.addEventListener("pointerdown", (ev) => startAuxDrag(ev, true));
      auxSash.addEventListener("mousedown", (ev) => startAuxDrag(ev, false));
      const resetAuxWidth = () => {
        auxWrap.style.removeProperty("--aux-pane-width-user");
        try { window.localStorage.removeItem("csg.auxWidth"); } catch (_) {}
      };
      auxSash.addEventListener("dblclick", (ev) => {
        if (document.body.dataset.auxOpen !== "true") return;
        ev.preventDefault();
        resetAuxWidth();
      });
      auxSash.addEventListener("keydown", (ev) => {
        if (document.body.dataset.auxOpen !== "true") return;
        const step = ev.shiftKey ? 64 : 24;
        if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
          ev.preventDefault();
          const curW = auxWrap.getBoundingClientRect().width || 592;
          const nextW = applyAuxWidth(curW + (ev.key === "ArrowLeft" ? step : -step));
          try { window.localStorage.setItem("csg.auxWidth", String(nextW)); } catch (_) {}
        } else if (ev.key === "Home") {
          ev.preventDefault();
          resetAuxWidth();
        }
      });
    }
  };
  setupDraggableSashes();

  const mountFloatingOverviewCard = (cid, opts = {}) => {
    const homeMain = document.getElementById("agy-home");
    if (!homeMain) return;
    let host = document.getElementById("csg-floating-overview-host");
    const allowAnyDest = opts && opts.allowAnyDestination === true;
    if (!allowAnyDest && (!cid || document.body.dataset.csgDestination !== "Conversation")) {
      if (overviewHandle && typeof overviewHandle.destroy === "function") {
        overviewHandle.destroy();
        overviewHandle = null;
      }
      if (host) host.innerHTML = "";
      return;
    }
    if (!host) {
      host = document.createElement("div");
      host.id = "csg-floating-overview-host";
      host.className = "pointer-events-none absolute inset-0 z-20";
      homeMain.appendChild(host);
    }
    const doMount = () => {
      if (!window.CSGOverviewPanel || typeof window.CSGOverviewPanel.mountOverviewPanel !== "function") return;
      if (overviewHandle && typeof overviewHandle.destroy === "function") overviewHandle.destroy();
      let ovOpen = true;
      if (opts && typeof opts.forceOpen === "boolean") {
        ovOpen = opts.forceOpen;
      } else {
        try {
          const saved = window.localStorage.getItem("csg.overview.open");
          if (saved === "0" || saved === "false") ovOpen = false;
        } catch (_) {}
      }
      document.body.dataset.overviewOpen = ovOpen ? "true" : "false";
      overviewHandle = window.CSGOverviewPanel.mountOverviewPanel(host, {
        conversationId: cid || "",
        remoteBase: ENV_API_BASE,
        open: ovOpen,
        overview: ssrState && typeof ssrState.overview === "object" ? ssrState.overview : null,
      });
      syncOverviewAutoHide();
      if (opts && typeof opts.onMounted === "function") {
        try { opts.onMounted(overviewHandle); } catch (_) {}
      }
      const updateInlineSubagentsLine = (overviewData) => {
        const info = overviewData && typeof overviewData === "object"
          ? overviewData
          : { running_subagents_count: Math.max(0, Number(overviewData || 0) || 0) };
        const stray = document.getElementById("csg-inline-subagents-status");
        if (stray) stray.remove();
        const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
        if (!thread || document.body.dataset.csgDestination !== "Conversation") return;
        if (activeCoordRunning || thread.dataset.csgRunning === "1") {
          removeAllIdleStatusNodes(thread);
          return;
        }
        applyIdleStatusSummary(thread, info);
      };
      if (cid && hasLocalDaemonApi()) {
        fetch(`${ENV_API_BASE}/api/conversations/${encodeURIComponent(cid)}/overview`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : fetch(`${ENV_API_BASE}/api/overview?id=${encodeURIComponent(cid)}`, { credentials: "include" }).then((r2) => (r2.ok ? r2.json() : null))))
          .then((data) => {
            if (cid !== activeConversationId || !data) return;
            updateInlineSubagentsLine(data);
            if (overviewHandle && typeof overviewHandle.applyData === "function") {
              overviewHandle.applyData(data);
            }
          })
          .catch(() => {});
      }
    };
    if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.mountOverviewPanel === "function") {
      doMount();
    } else {
      import("/ui/terminal/overview_panel.js")
        .then((mod) => {
          if (mod && typeof mod.mountOverviewPanel === "function" && !window.CSGOverviewPanel) {
            window.CSGOverviewPanel = mod;
          }
          doMount();
        })
        .catch(() => {});
    }
  };

  toggleFloatingOverviewCard = () => {
    if (overviewHandle && typeof overviewHandle.toggle === "function") {
      overviewHandle.toggle();
      if (typeof overviewHandle.isOpen === "function") {
        document.body.dataset.overviewOpen = overviewHandle.isOpen() ? "true" : "false";
      }
      return;
    }
    if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggle === "function") {
      window.CSGOverviewPanel.toggle();
      return;
    }
    const cid = activeConversationId || getInitialConversationId() || "";
    mountFloatingOverviewCard(cid, { allowAnyDestination: true, forceOpen: true });
  };

  toggleFloatingOverviewUsage = () => {
    if (typeof window.csgToggleUsagePopover === "function") {
      window.csgToggleUsagePopover(null);
      return;
    }
    if (typeof toggleAuxOverviewUsageSection === "function") {
      toggleAuxOverviewUsageSection();
    }
  };
  /* Load live-status click-to-expand controller (#2777, #2782) */
  import("/ui/chat/live_status_expand.js").catch(() => {});
  window.addEventListener("csg:open-conversation", (ev) => {
    const cid = ev?.detail?.conversationId || ev?.detail?.id || ev?.detail?.conversation_id || activeConversationId;
    if (cid) mountFloatingOverviewCard(cid);
  });
  window.addEventListener("csg:new-conversation", () => mountFloatingOverviewCard(""));
  /* Immediately mount floating Overview card if an SSR/initial conversation is already active (#3193) */
  if (activeConversationId && document.body.dataset.csgDestination === "Conversation") {
    mountFloatingOverviewCard(activeConversationId);
  }

  const mountJailFooterRow = () => {
    const footer = document.getElementById("sidebar-footer");
    const sshBtn = document.getElementById("csg-ssh-footer-btn");
    const acctBtn = document.getElementById("sidebar-account-footer-button");
    const anchor = sshBtn || acctBtn;
    if (!footer || !anchor) return;
    let row = document.getElementById("csg-jail-footer-btn");
    if (!row) {
      row = document.createElement("button");
      row.id = "csg-jail-footer-btn";
      row.type = "button";
      row.setAttribute("data-testid", "sidebar-jail-button");
      row.setAttribute("data-jail-active", "0");
      row.setAttribute("data-jail-name", "");
      row.setAttribute("aria-label", "Firejail sandbox switcher: JAIL: none");
      row.setAttribute("aria-haspopup", "menu");
      row.setAttribute("aria-expanded", "false");
      row.hidden = true;
      row.className = "agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted";
      row.style.cssText = "display: none; min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;";
      row.innerHTML =
        `<span class="shrink-0 inline-flex items-center justify-center w-6 h-6 text-foreground/85" aria-hidden="true">${JAIL_SHIELD_SVG}</span>` +
        `<span data-jail-label="1" class="min-w-0 flex-1 truncate text-left text-[13px] font-normal leading-[1.25] text-foreground" style="font-size: 13px; font-weight: 400; line-height: 1.25;">JAIL: none</span>` +
        `<span class="agy-sidebar-profile-chevron shrink-0 ml-auto inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 12px; height: 12px; display: block;"><polyline points="6 9 12 15 18 9"></polyline></svg></span>`;
    }
    if (row.parentNode !== footer || row.nextElementSibling !== anchor) {
      footer.insertBefore(row, anchor);
    }
    syncJailFooterVisibility();
    if (row.dataset.csgJailBound === "1") return;
    row.dataset.csgJailBound = "1";
    row.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (activeTrigger === row && activePopover) {
        closePopover();
        return;
      }
      openJailPickerPopover(row, "jail-footer-switcher", { above: true });
    });
  };

  const mountSshFooterRow = () => {
    const footer = document.getElementById("sidebar-footer");
    const acctBtn = document.getElementById("sidebar-account-footer-button");
    if (!footer || !acctBtn) return;
    if (shouldUseCustomFooter()) {
      footer.setAttribute("data-ab-mode", "custom");
    } else if (footer.getAttribute("data-ab-mode")) {
      footer.removeAttribute("data-ab-mode");
    }
    let row = document.getElementById("csg-ssh-footer-btn");
    if (!row) {
      row = document.createElement("button");
      row.id = "csg-ssh-footer-btn";
      row.type = "button";
      row.setAttribute("data-testid", "sidebar-ssh-host-button");
      row.setAttribute("data-execution-mode", "browser");
      row.setAttribute("data-host-id", "browser");
      row.setAttribute("aria-label", "Workspace switcher: Browser");
      row.setAttribute("aria-haspopup", "menu");
      row.setAttribute("aria-expanded", "false");
      row.className = "agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted";
      row.style.cssText = "min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;";
      row.innerHTML =
        `<span data-target-icon="1" class="shrink-0 inline-flex items-center justify-center w-6 h-6 text-foreground/85" aria-hidden="true">${TRUST_ICONS.chrome}</span>` +
        `<span data-ssh-label="1" class="min-w-0 flex-1 truncate text-left text-[13px] font-normal leading-[1.25] text-foreground" style="font-size: 13px; font-weight: 400; line-height: 1.25;">Browser</span>` +
        `<span class="agy-sidebar-profile-chevron shrink-0 ml-auto inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 12px; height: 12px; display: block;"><polyline points="6 9 12 15 18 9"></polyline></svg></span>`;
      footer.insertBefore(row, acctBtn);
    }
    mountJailFooterRow();
    syncSshFooterVisibility();
    syncJailFooterVisibility();
    if (row.dataset.csgSshBound === "1") return;
    row.dataset.csgSshBound = "1";
    row.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openTargetSwitcherPopover(row, "ssh-footer-switcher", { above: true });
    });
  };
  mountSshFooterRow();
  syncExecutionTargetUi({ mode: firejailState.mode, host: getActiveHostId(), jail: getActiveJailName() });
  fetchFirejailJails().catch(() => null);

  const detectDesktopAppRuntime = () => {
    try {
      const w = window;
      const ua = String((navigator && navigator.userAgent) || "");
      return Boolean(
        w.__CSG_IS_DESKTOP__ === true ||
          w.csgDesktop === true ||
          w.agyBridge ||
          w.electronAPI ||
          (w.chrome && w.chrome.webview) ||
          (w.webkit && w.webkit.messageHandlers && w.webkit.messageHandlers.csg) ||
          (typeof process !== "undefined" && process && process.versions && process.versions.electron) ||
          /Electron|DarkmatterDesktop|CantSeeGravity/i.test(ua)
      );
    } catch (_) {
      return false;
    }
  };

  /* Top-right tabstrip Downloads self-contained dropdown popover (#tabstrip-downloads-btn)
   * Eliminates the redundant second #csg-install-modal popup entirely. */
  const setupTabstripDownloadsButton = () => {
    const downloadsBtn = document.getElementById("tabstrip-downloads-btn");
    const githubBtn = document.getElementById("tabstrip-github-btn");
    const isDesktop = detectDesktopAppRuntime();
    if (document.body && document.body.dataset) {
      document.body.dataset.csgDesktopApp = isDesktop ? "1" : "0";
      document.body.dataset.csgBrowserMode = isDesktop ? "0" : "1";
    }
    if (isDesktop) {
      if (downloadsBtn) downloadsBtn.hidden = true;
      if (githubBtn) githubBtn.hidden = true;
      const winControls = document.querySelector("[data-window-controls]");
      if (winControls && winControls.dataset.csgBound !== "1") {
        winControls.dataset.csgBound = "1";
        const sendWinAction = (action) => {
          try {
            if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.csg) {
              window.webkit.messageHandlers.csg.postMessage(action);
              return;
            }
          } catch (_) {}
          try {
            if (window.agyBridge && typeof window.agyBridge[action] === "function") {
              window.agyBridge[action]();
              return;
            }
          } catch (_) {}
          try {
            if (window.electronAPI && typeof window.electronAPI[action] === "function") {
              window.electronAPI[action]();
            }
          } catch (_) {}
        };
        const minBtn = winControls.querySelector('[data-testid="window-control-minimize"]');
        const maxBtn = winControls.querySelector('[data-testid="window-control-maximize"]');
        const closeBtn = winControls.querySelector('[data-testid="window-control-close"]');
        if (minBtn) minBtn.addEventListener("click", (ev) => { ev.preventDefault(); sendWinAction("minimize"); });
        if (maxBtn) maxBtn.addEventListener("click", (ev) => { ev.preventDefault(); sendWinAction("maximize"); });
        if (closeBtn) closeBtn.addEventListener("click", (ev) => { ev.preventDefault(); sendWinAction("close"); });
      }
      return;
    }
    if (downloadsBtn) downloadsBtn.hidden = false;
    if (githubBtn) githubBtn.hidden = false;
    if (!downloadsBtn || downloadsBtn.dataset.csgDownloadsBound === "1") return;
    downloadsBtn.dataset.csgDownloadsBound = "1";
    const INSTALL_CMD = "curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh";
    const RELEASES_URL = "https://github.com/Fracital/Darkmatter/releases";
    const DROPDOWN_ID = "csg-downloads-dropdown";
    const COPY_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31Z"></path>' +
      "</svg>";
    const CHECK_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path>' +
      "</svg>";
    const EXPORT_ICON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/>' +
      "</svg>";

    let activeOutside = null;
    let activeEsc = null;
    let activeResize = null;
    const closeDropdown = () => {
      if (activeOutside) {
        document.removeEventListener("mousedown", activeOutside, true);
        activeOutside = null;
      }
      if (activeEsc) {
        document.removeEventListener("keydown", activeEsc, true);
        activeEsc = null;
      }
      if (activeResize) {
        window.removeEventListener("resize", activeResize);
        activeResize = null;
      }
      const existing = document.getElementById(DROPDOWN_ID);
      if (existing) existing.remove();
      downloadsBtn.setAttribute("aria-expanded", "false");
      try { window.CSGOverlayCoordinator?.release?.("downloads-dropdown"); } catch (_) {}
    };

    window.addEventListener("csg:close-all-popovers", (ev) => {
      if (ev?.detail?.except !== "downloads-dropdown" && document.getElementById(DROPDOWN_ID)) {
        closeDropdown();
      }
    });

    const exportActiveTranscript = () => {
      const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
      const text = thread ? (thread.innerText || "").trim() : "";
      if (!text) return;
      const cid = activeConversationId || "conversation";
      const blob = new Blob([text + "\n"], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `darkmatter-${cid.slice(0, 12)}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    downloadsBtn.setAttribute("aria-haspopup", "menu");
    downloadsBtn.setAttribute("aria-expanded", "false");

    downloadsBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const already = document.getElementById(DROPDOWN_ID);
      if (already) {
        closeDropdown();
        return;
      }
      try { window.CSGOverlayCoordinator?.claim?.("downloads-dropdown", closeDropdown); } catch (_) {}
      const hasThread = Boolean(document.querySelector("#csg-slot-chat .csg-live-chat-thread"));
      const rect = downloadsBtn.getBoundingClientRect();
      const drop = document.createElement("div");
      drop.id = DROPDOWN_ID;
      drop.setAttribute("role", "menu");
      drop.setAttribute("aria-label", "Downloads and Install");
      drop.setAttribute("data-side", "bottom");
      drop.setAttribute("data-align", "end");
      drop.setAttribute("data-open", "");
      drop.className = "agy-overlay surface-glass bg-card text-foreground rounded-xl border border-border shadow-2xl";
      drop.style.cssText =
        `position:fixed;top:${Math.round(rect.bottom + 6)}px;right:${Math.max(8, Math.round(window.innerWidth - rect.right))}px;` +
        "width:min(352px,calc(100vw - 16px));z-index:2147482150;padding:8px;display:flex;flex-direction:column;gap:6px;" +
        "border-radius:12px;border:1px solid var(--card-border,rgba(255,255,255,0.086));" +
        "background:var(--popover,var(--card,#131317));backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);";

      const canPwa = Boolean(window.CSGPwa && typeof window.CSGPwa.canPrompt === "function" && window.CSGPwa.canPrompt());
      drop.innerHTML =
        `<button type="button" role="menuitem" data-dl-pwa="1" ${canPwa ? 'data-pwa-installable="1"' : ""} class="agy-overlay-item w-full text-left rounded-lg px-2.5 py-2 flex items-center gap-2.5 hover:bg-secondary cursor-pointer transition-colors" style="border:0;background:transparent;color:inherit;">` +
        `<span class="shrink-0 flex items-center justify-center w-5 h-5 text-secondary-foreground">${TRUST_ICONS.computer}</span>` +
        `<span class="flex flex-col min-w-0 flex-1">` +
        `<span style="font-size:13px;font-weight:500;line-height:18px;">Install Web App (PWA)</span>` +
        `<span style="font-size:11.5px;line-height:15px;color:var(--muted-foreground,#87888f);">Standalone offline-capable app window</span>` +
        `</span>` +
        `</button>` +
        `<div data-dl-pwa-hint="1" style="display:none;font-size:11.5px;line-height:15px;color:var(--muted-foreground,#87888f);padding:0 10px 4px;">Use your browser address bar or menu -&gt; Install Darkmatter.</div>` +
        `<div style="height:1px;background:var(--border,rgba(255,255,255,0.08));margin:2px 0;"></div>` +
        `<div style="display:flex;flex-direction:column;gap:6px;padding:4px 8px 6px;">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
        `<span style="font-size:13px;font-weight:500;line-height:18px;">Darkmatter Desktop &amp; CLI</span>` +
        `<a href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer" style="font-size:11.5px;color:var(--link,#6a9fcb);text-decoration:none;white-space:nowrap;">GitHub Releases</a>` +
        `</div>` +
        `<div class="rounded-lg border border-border" style="position:relative;padding:8px 36px 8px 10px;background:rgba(0,0,0,0.34);">` +
        `<code style="display:block;white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;font-family:var(--font-mono,monospace);font-size:11px;line-height:1.45;color:var(--foreground,#fbf3e4);">${INSTALL_CMD}</code>` +
        `<button type="button" data-dl-copy="1" aria-label="Copy install command" title="Copy command" class="rounded-md border border-border bg-muted/60 hover:bg-secondary flex items-center justify-center cursor-pointer transition-colors" style="position:absolute;top:6px;right:6px;width:24px;height:24px;color:inherit;">${COPY_ICON_SVG}</button>` +
        `</div>` +
        `<div data-dl-manifest="1" style="display:none;flex-direction:column;gap:4px;padding-top:2px;"></div>` +
        `</div>` +
        `<div style="height:1px;background:var(--border,rgba(255,255,255,0.08));margin:2px 0;"></div>` +
        `<button type="button" role="menuitem" data-dl-export="1" ${hasThread ? "" : 'disabled aria-disabled="true"'} class="agy-overlay-item w-full text-left rounded-lg px-2.5 py-2 flex items-center gap-2.5 ${hasThread ? "hover:bg-secondary cursor-pointer" : "opacity-50 cursor-not-allowed"} transition-colors" style="border:0;background:transparent;color:inherit;">` +
        `<span class="shrink-0 flex items-center justify-center w-5 h-5 text-secondary-foreground">${EXPORT_ICON_SVG}</span>` +
        `<span class="flex flex-col min-w-0 flex-1">` +
        `<span style="font-size:13px;font-weight:500;line-height:18px;">Export Active Chat (.md)</span>` +
        `<span style="font-size:11.5px;line-height:15px;color:var(--muted-foreground,#87888f);">${hasThread ? "Download current transcript as Markdown" : "Open a conversation to export Markdown"}</span>` +
        `</span>` +
        `</button>`;

      const manifestEl = drop.querySelector('[data-dl-manifest="1"]');
      if (manifestEl && ENV_API_BASE) {
        const platLabels = {
          "linux-x64": "Linux x64",
          "linux-arm64": "Linux ARM64",
          "macos-arm64": "macOS Apple Silicon",
          "macos-x64": "macOS Intel",
          "windows-x64": "Windows x64",
          "android-arm64": "Android APK (ARM64)",
          "android-universal": "Android APK (Universal)",
          "android-ndk": "Android NDK",
          "ios-xcframework": "iOS XCFramework",
        };
        const fetcher = (window.darkmatterApi && typeof window.darkmatterApi.getUpdateManifest === "function")
          ? window.darkmatterApi.getUpdateManifest()
          : fetch(`${ENV_API_BASE}/v1/updates/manifest`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
        Promise.resolve(fetcher)
          .then((m) => {
            if (!m || !m.platforms || !drop.isConnected) return;
            const entries = Object.entries(m.platforms).filter(([, v]) => v && typeof v.url === "string" && v.url.startsWith("https://"));
            if (!entries.length) return;
            const verTag = m.version ? `<span style="font-size:11px;color:var(--muted-foreground,#87888f);">Signed release ${escapeChatHtml(m.version)} (Ed25519)</span>` : "";
            const links = entries
              .map(([k, v]) => `<a href="${escapeChatHtml(v.url)}" rel="noopener noreferrer" class="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-secondary transition-colors" style="text-decoration:none;color:var(--foreground,#ececef);">${escapeChatHtml(platLabels[k] || k)}</a>`)
              .join("");
            manifestEl.innerHTML = `${verTag}<div style="display:flex;flex-wrap:wrap;gap:4px;">${links}</div>`;
            manifestEl.style.display = "flex";
          })
          .catch(() => {});
      }

      const pwaItem = drop.querySelector('[data-dl-pwa="1"]');
      const hintEl = drop.querySelector('[data-dl-pwa-hint="1"]');
      pwaItem?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (window.CSGPwa && typeof window.CSGPwa.promptInstall === "function") {
          Promise.resolve(window.CSGPwa.promptInstall())
            .then((res) => {
              if (res && (res.prompted || res.outcome === "accepted")) {
                closeDropdown();
              } else if (hintEl) {
                hintEl.style.display = "block";
              }
            })
            .catch(() => {
              if (hintEl) hintEl.style.display = "block";
            });
          return;
        }
        if (hintEl) hintEl.style.display = "block";
      });

      const copyBtn = drop.querySelector('[data-dl-copy="1"]');
      copyBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        const done = () => {
          copyBtn.innerHTML = CHECK_ICON_SVG;
          copyBtn.setAttribute("aria-label", "Copied install command");
          copyBtn.setAttribute("title", "Copied");
          copyBtn.dataset.copied = "1";
          window.setTimeout(() => {
            copyBtn.innerHTML = COPY_ICON_SVG;
            copyBtn.setAttribute("aria-label", "Copy install command");
            copyBtn.setAttribute("title", "Copy command");
            delete copyBtn.dataset.copied;
          }, 1600);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(INSTALL_CMD).then(done).catch(done);
        } else {
          done();
        }
      });

      const expBtn = drop.querySelector('[data-dl-export="1"]');
      expBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!hasThread) return;
        exportActiveTranscript();
        closeDropdown();
      });

      const onOutside = (e) => {
        if (!drop.contains(e.target) && !downloadsBtn.contains(e.target)) {
          closeDropdown();
        }
      };
      const onEsc = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeDropdown();
          if (typeof downloadsBtn.focus === "function") downloadsBtn.focus({ preventScroll: true });
        }
      };
      const onResize = () => {
        if (!drop.isConnected) return;
        const r = downloadsBtn.getBoundingClientRect();
        drop.style.top = `${Math.round(r.bottom + 6)}px`;
        drop.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
      };
      activeOutside = onOutside;
      activeEsc = onEsc;
      activeResize = onResize;

      document.body.appendChild(drop);
      downloadsBtn.setAttribute("aria-expanded", "true");
      document.addEventListener("mousedown", onOutside, true);
      document.addEventListener("keydown", onEsc, true);
      window.addEventListener("resize", onResize);
    });
  };
  setupTabstripDownloadsButton();

  /* Verbatim Darcy Reed profile dropdown (parity/dom/live_rip/profile_dropdown.html, #1828 item 1) */
  const setupVerbatimProfileDropdown = () => {
    const trigger = document.getElementById("sidebar-account-footer-button") || document.getElementById("agy-sidebar-profile-bar");
    if (!trigger || trigger.dataset.csgVerbatimMenuBound === "1") return;
    trigger.dataset.csgVerbatimMenuBound = "1";

    const closeAccountMenu = () => {
      try { window.CSGProfileDropdown?.close?.(); } catch {}
      const menu = document.getElementById("agy-account-menu");
      if (menu) {
        if (menu.dataset.owner === "ui-accounts") menu.hidden = true;
        else menu.remove();
      }
      trigger.setAttribute("aria-expanded", "false");
    };

    const openAccountMenu = () => {
      const existing = document.getElementById("agy-account-menu");
      if (existing && existing.dataset.owner === "ui-accounts") return;
      if (existing && existing.getAttribute("data-verbatim-profile") === "1") {
        closeAccountMenu();
        return;
      }
      if (existing) existing.remove();
      for (const pop of document.querySelectorAll(".csg-popover-menu")) pop.remove();
      try { window.CSGMenus?.closeAll?.(); } catch {}
      const menu = document.createElement("div");
      menu.id = "agy-account-menu";
      menu.setAttribute("data-verbatim-profile", "1");
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", "Account menu");
      menu.style.cssText = "position: fixed; left: 8px; bottom: 52px; z-index: 2147482600;";
      const chevRightSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="display:block;"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>';
      menu.innerHTML =
        `<div class="agy-menu-compact-head"><span class="agy-menu-title">Darcy Reed</span><span class="agy-menu-plan" data-plan="ultra">&middot; Ultra</span></div>` +
        `<div class="agy-m3-divider"></div>` +
        `<div class="agy-menu-compact-list">` +
        `<button type="button" class="agy-menu-item" data-menu-action="accounts"><span class="agy-menu-item-left"><span>Accounts</span></span></button>` +
        `<div class="agy-menu-item-wrap" data-submenu-key="View Usage"><button type="button" class="agy-menu-item" data-menu-action="usage" aria-haspopup="menu" aria-expanded="false"><span class="agy-menu-item-left"><span>View Usage</span></span><span class="agy-menu-item-right"><span class="agy-menu-item-chev">${chevRightSvg}</span></span></button><div class="agy-menu-submenu agy-menu-usage-submenu" role="menu" data-side="right"><div data-agy-usage-host="sidebar-menu"><div class="agy-menu-usage-loading">Loading usage...</div></div></div></div>` +
        `<div class="agy-menu-item-wrap" data-submenu-key="Multi-Monitor"><button type="button" class="agy-menu-item" data-menu-action="multimonitor" aria-haspopup="menu" aria-expanded="false"><span class="agy-menu-item-left"><span>Multi-Monitor</span></span><span class="agy-menu-item-right"><span class="agy-menu-item-chev">${chevRightSvg}</span></span></button><div class="agy-menu-submenu" role="menu" data-side="right"></div></div>` +
        `<div class="agy-menu-item-wrap" data-submenu-key="Tabs &amp; Sidebar"><button type="button" class="agy-menu-item" data-menu-action="tabs" aria-haspopup="menu" aria-expanded="false"><span class="agy-menu-item-left"><span>Tabs &amp; Sidebar</span></span><span class="agy-menu-item-right"><span>Top</span><span class="agy-menu-item-chev">${chevRightSvg}</span></span></button><div class="agy-menu-submenu" role="menu" data-side="right"></div></div>` +
        `</div>` +
        `<div class="agy-m3-divider"></div>` +
        `<div class="agy-menu-compact-list">` +
        `<button type="button" class="agy-menu-item" data-menu-action="appearance"><span class="agy-menu-item-left"><span>Appearance</span></span></button>` +
        `<button type="button" class="agy-menu-item" data-menu-action="settings"><span class="agy-menu-item-left"><span>Settings</span></span></button>` +
        `<button type="button" class="agy-menu-item" data-menu-action="remote"><span class="agy-menu-item-left"><span>SSH / Remote</span></span></button>` +
        `<button type="button" class="agy-menu-item" data-menu-action="sync"><span class="agy-menu-item-left"><span>Sync</span></span></button>` +
        `</div>`;

      menu.addEventListener("click", (ev) => {
        const btn = ev.target && ev.target.closest("[data-menu-action]");
        if (!btn) return;
        const act = btn.getAttribute("data-menu-action");
        closeAccountMenu();
        if (act === "settings") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general", pane: "general" } }));
        else if (act === "appearance") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "appearance", pane: "appearance" } }));
        else if (act === "accounts") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "account", pane: "account" } }));
        else if (act === "usage") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage", pane: "usage" } }));
        else if (act === "multimonitor") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "multimonitor", pane: "multimonitor" } }));
        else if (act === "tabs") window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "appearance", pane: "appearance" } }));
        else if (act === "remote") renderRemoteTrustDialog();
        else if (act === "sync") {
          if (typeof window.csgOpenQrSync === "function") window.csgOpenQrSync(btn, { baseUrl: "" });
          else window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { baseUrl: "" } }));
        }
      });

      /* Hydrate View Usage hover submenu from live /api/usage (#1971, #1981 item 3: retry on failure, NaN-safe) */
      const usageWrap = menu.querySelector('[data-submenu-key="View Usage"]');
      const usageHost = menu.querySelector('[data-agy-usage-host="sidebar-menu"]');
      let usageInFlight = false;
      const hydrateUsageSubmenu = () => {
        if (!usageHost || usageHost.dataset.csgUsageLoaded === "1" || usageInFlight) return;
        usageInFlight = true;
        const renderSubmenuCell = (val) => {
          let pct = null;
          if (typeof val === "number" && Number.isFinite(val)) {
            pct = Math.max(0, Math.min(100, Math.round(val > 0 && val <= 1 ? val * 100 : val)));
          } else if (val && typeof val === "object") {
            const raw = val.remainingFraction != null
              ? val.remainingFraction * 100
              : (val.remaining_pct !== undefined && val.remaining_pct !== null
                ? Number(val.remaining_pct)
                : (val.remainingPct !== undefined && val.remainingPct !== null
                  ? Number(val.remainingPct)
                  : (val.pct !== undefined && val.pct !== null ? Number(val.pct) : NaN)));
            if (Number.isFinite(raw)) pct = Math.max(0, Math.min(100, Math.round(raw)));
          }
          if (pct === null) {
            return '<span class="agy-usage-cell tabular-nums"><span class="agy-usage-pct agy-usage-pct-muted" style="opacity:0.55">--</span></span>';
          }
          const c = 2 * Math.PI * 13;
          const offset = c * (1 - pct / 100);
          const strokeClass = pct < 10
            ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red"
            : (pct < 25 ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow" : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green");
          const pctCls = pct <= 20 ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn" : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
          return `<span class="agy-usage-cell tabular-nums"><span class="agy-usage-ring"><svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"></circle><circle cx="16" cy="16" r="13" fill="none" class="${strokeClass}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 16 16)"></circle></svg></span><span class="${pctCls}">${pct}%</span></span>`;
        };
        const renderData = (data) => {
          if (!data || typeof data !== "object") return false;
          if (window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
            window.CSGUsagePanel.renderMatrix(usageHost, data);
            return true;
          }
          if (typeof window.csgRenderUsageCard === "function") {
            usageHost.innerHTML = window.csgRenderUsageCard(data);
            return true;
          }
          const agyList = Array.isArray(data.antigravity) ? data.antigravity : [];
          const provList = Array.isArray(data.providers) ? data.providers : [];
          const quotas = Array.isArray(data.quotas)
            ? data.quotas
            : Array.isArray(data.models)
              ? data.models
              : Array.isArray(data.usage?.quotas)
                ? data.usage.quotas
                : Array.isArray(data.usage?.models)
                  ? data.usage.models
                  : [];
          const parts = [];
          if (agyList.length > 0) {
            parts.push('<div class="agy-usage-section-head agy-usage-cols-4"><span class="agy-usage-section-title">Antigravity</span><span class="agy-usage-col-label">G 5h</span><span class="agy-usage-col-label">G Wk</span><span class="agy-usage-col-label">C 5h</span><span class="agy-usage-col-label">C Wk</span></div>');
            for (const a of agyList) {
              const statusStr = String(a.status || "").toLowerCase();
              const isSusp = a.suspended === true || statusStr === "suspended";
              const isPaused = a.paused === true || a.inPool === false || a.in_pool === false || statusStr === "paused" || statusStr === "off";
              const exclAttr = isSusp || isPaused ? ' data-excluded="true"' : "";
              const badgeHtml = isSusp
                ? '<span class="agy-usage-cooldown-badge">Susp</span>'
                : (isPaused ? '<span class="agy-usage-acct-tag">Paused</span>' : "");
              parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-4"${exclAttr}><div class="agy-usage-acct-left"><span class="agy-usage-acct-name">${escapeChatHtml(a.brand || a.email || a.label || "Gemini")}</span>${badgeHtml}</div>${renderSubmenuCell(a.g_5h != null ? a.g_5h : a.g5h)}${renderSubmenuCell(a.g_wk != null ? a.g_wk : a.gWk)}${renderSubmenuCell(a.c_5h != null ? a.c_5h : a.c5h)}${renderSubmenuCell(a.c_wk != null ? a.c_wk : a.cWk)}</div>`);
            }
          }
          if (provList.length > 0) {
            parts.push('<div class="agy-usage-section-head agy-usage-cols-2"><span class="agy-usage-section-title">Providers</span><span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>');
            for (const p of provList) {
              const statusStr = String(p.status || "").toLowerCase();
              const isSusp = p.suspended === true || statusStr === "suspended";
              const isPaused = p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "paused" || statusStr === "off";
              const exclAttr = isSusp || isPaused ? ' data-excluded="true"' : "";
              const badgeHtml = isSusp
                ? '<span class="agy-usage-cooldown-badge">Susp</span>'
                : (isPaused ? '<span class="agy-usage-acct-tag">Paused</span>' : "");
              parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2"${exclAttr}><div class="agy-usage-acct-left"><span class="agy-usage-acct-name">${escapeChatHtml(p.brand || p.provider || p.label || p.id || "Provider")}</span>${badgeHtml}</div>${renderSubmenuCell(p.five_hour != null ? p.five_hour : p.fiveHour)}${renderSubmenuCell(p.weekly != null ? p.weekly : p.wk)}</div>`);
            }
          } else if (agyList.length === 0 && quotas.length > 0) {
            parts.push('<div class="agy-usage-section-head agy-usage-cols-2"><span class="agy-usage-section-title">Providers</span><span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>');
            for (const q of quotas) {
              parts.push(`<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2"><div class="agy-usage-acct-left"><span class="agy-usage-acct-name">${escapeChatHtml(q.label || q.model || q.name || "Model")}</span></div>${renderSubmenuCell(q)}${renderSubmenuCell(null)}</div>`);
            }
          }
          usageHost.innerHTML = parts.length > 0
            ? `<div class="agy-usage-matrix">${parts.join("")}</div>`
            : '<div class="agy-usage-matrix"><div class="agy-menu-usage-loading">No quota data</div></div>';
          return true;
        };
        const directFetch = () =>
          hasLocalDaemonApi()
            ? fetch(`${ENV_API_BASE}/api/usage`, { credentials: "include", cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null);
        const fetchPromise = typeof window.csgFetchUsage === "function"
          ? Promise.resolve(window.csgFetchUsage()).then((d) => (d && typeof d === "object" ? d : directFetch())).catch(directFetch)
          : directFetch();
        Promise.resolve(fetchPromise)
          .then((d) => {
            if (renderData(d)) {
              usageHost.dataset.csgUsageLoaded = "1";
            } else {
              usageHost.innerHTML = '<div class="agy-usage-matrix"><div class="agy-menu-usage-loading">Usage unavailable</div></div>';
            }
          })
          .catch(() => {
            usageHost.innerHTML = '<div class="agy-usage-matrix"><div class="agy-menu-usage-loading">Usage unavailable</div></div>';
          })
          .finally(() => {
            usageInFlight = false;
          });
      };
      if (usageWrap) {
        const usageBtn = usageWrap.querySelector(".agy-menu-item");
        usageWrap.addEventListener("mouseenter", () => {
          if (usageBtn) usageBtn.setAttribute("aria-expanded", "true");
          hydrateUsageSubmenu();
        });
        usageWrap.addEventListener("mouseleave", () => {
          if (usageBtn) usageBtn.setAttribute("aria-expanded", "false");
        });
        usageWrap.addEventListener("focusin", () => {
          if (usageBtn) usageBtn.setAttribute("aria-expanded", "true");
          hydrateUsageSubmenu();
        });
      }

      document.body.appendChild(menu);
      trigger.setAttribute("aria-expanded", "true");
      hydrateUsageSubmenu();
    };

    document.addEventListener("click", (ev) => {
      if (ev.target && trigger.contains(ev.target)) {
        /* Unblock real profile_dropdown.js (with viewport clamping) when mounted (#2912) */
        if (window.CSGProfileDropdown || trigger.dataset.csgProfileDropdownBound === "1") return;
        ev.preventDefault();
        openAccountMenu();
        return;
      }
      const menu = document.getElementById("agy-account-menu");
      if (menu && menu.dataset.owner !== "ui-accounts" && !menu.contains(ev.target)) closeAccountMenu();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        const menu = document.getElementById("agy-account-menu");
        if (menu && menu.dataset.owner !== "ui-accounts") closeAccountMenu();
      }
    });
  };
  setupVerbatimProfileDropdown();

  const pluginsBtn = document.getElementById("plugins-button");
  if (pluginsBtn) {
    pluginsBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openPluginsAndSkillsView();
    });
  }

  const mcpBtn = document.getElementById("mcp-button");
  if (mcpBtn) {
    mcpBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      openMcpHubView();
    });
  }
  window.addEventListener("csg:open-mcp", (ev) => {
    openMcpHubView({ slug: String(ev?.detail?.slug || "").trim() });
  });

  /* Wave 66b (#3266): URL routing for /plugins, /plugins/<slug>, /mcp, /mcp/<slug>, /automations, and popstate */
  window.addEventListener("popstate", () => {
    const route = parseShellRoute();
    if (route.view === "plugins") {
      openPluginsAndSkillsView({ fromPopstate: true, slug: route.slug });
    } else if (route.view === "mcp") {
      openMcpHubView({ fromPopstate: true, slug: route.slug });
    } else if (route.view === "automations") {
      openAutomationsView({ fromPopstate: true });
    } else if (route.view === "chat" && route.cid) {
      openDevboxConversation(route.cid, "", "", { fromPopstate: true });
    } else {
      activeConversationId = "";
      syncJs2WasmConversation("");
      setActiveMainView("home");
    }
  });
  const bootRoute = parseShellRoute();
  if (bootRoute.view === "plugins" || document.body.dataset.csgDestination === "Plugins") {
    resumedInitialConv = true;
    openPluginsAndSkillsView({ fromPopstate: true, slug: bootRoute.slug });
  } else if (bootRoute.view === "mcp" || document.body.dataset.csgDestination === "McpHub") {
    resumedInitialConv = true;
    openMcpHubView({ fromPopstate: true, slug: bootRoute.slug });
  } else if (bootRoute.view === "automations" || document.body.dataset.csgDestination === "Automations") {
    resumedInitialConv = true;
    openAutomationsView({ fromPopstate: true });
  } else if (!bootRoute.explicitNew) {
    maybeResumeActiveConversation();
  }

  /* 9. Project, Branch, and Remote Host Switchers in NewRun Composer Bar (#1535 A.1) */
  const workspaceBtn = document.getElementById("csg-workspace-picker");
  const workspaceLabel = document.getElementById("csg-workspace-label");
  const branchBtn = document.getElementById("csg-branch-picker");
  const branchLabel = document.getElementById("csg-branch-label");
  const remoteBtn = document.getElementById("csg-remote-switcher");
  const remoteLabel = document.getElementById("csg-remote-label");
  const jailBtn = document.getElementById("csg-jail-switcher");

  let activeWorkspaceBranches = [];
  let branchSyncToken = 0;

  const setBranchChipState = (branchName, hasBranch) => {
    const clean = String(branchName || "").trim();
    const visible = Boolean(hasBranch && clean);
    if (branchLabel) branchLabel.textContent = visible ? clean : "";
    if (branchBtn) {
      branchBtn.hidden = !visible;
      branchBtn.style.display = visible ? "" : "none";
      branchBtn.dataset.hasBranch = visible ? "1" : "0";
      branchBtn.setAttribute("aria-label", visible ? `Select branch, current: ${clean}` : "Select branch");
    }
  };

  const resolveWorkspaceBranches = async (projectName) => {
    const proj = String(projectName || "").trim();
    if (isNeutralProjectLabel(proj)) return { branches: [], current: "" };
    const list = [];
    const seen = new Set();
    let current = "";
    const pushBranch = (raw) => {
      const s = String(raw || "").trim();
      if (!s || s.toLowerCase() === "local checkout") return;
      const k = s.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      list.push(s);
    };

    /* 1. Check in-browser Dusk VFS git state when available */
    try {
      const dusk = window.csgDuskRuntime || window.__csgDuskRuntime || null;
      if (dusk && dusk.vfs && typeof dusk.vfs.readFile === "function") {
        const candidates = [];
        const cwd = dusk.shell && typeof dusk.shell.getCwd === "function" ? String(dusk.shell.getCwd() || "") : "";
        if (cwd) candidates.push(cwd);
        if (proj.startsWith("/")) candidates.push(proj);
        else {
          candidates.push(`/home/user/${proj}`);
          candidates.push(`/${proj}`);
          candidates.push("/home/user/project");
        }
        for (const dir of candidates) {
          const cleanDir = dir.replace(/\/+$/, "") || "/";
          const headPath = cleanDir === "/" ? "/.git/HEAD" : `${cleanDir}/.git/HEAD`;
          try {
            const headText = String(await dusk.vfs.readFile(headPath) || "").trim();
            if (headText) {
              const refMatch = headText.match(/^ref:\s*refs\/heads\/(.+)$/);
              const cur = refMatch ? refMatch[1].trim() : headText.slice(0, 7);
              if (cur) {
                current = cur;
                pushBranch(cur);
              }
              if (typeof dusk.vfs.readdir === "function") {
                try {
                  const heads = await dusk.vfs.readdir(cleanDir === "/" ? "/.git/refs/heads" : `${cleanDir}/.git/refs/heads`);
                  if (Array.isArray(heads)) {
                    for (const h of heads) pushBranch(typeof h === "string" ? h : h?.name);
                  }
                } catch (_) {}
              }
              break;
            }
          } catch (_) {}
        }
      }
    } catch (_) {}

    /* 2. Query daemon git branches endpoint when available */
    if (!list.length && typeof fetch === "function") {
      const qs = `?project=${encodeURIComponent(proj)}`;
      const apiBases = ENV_API_BASE ? [ENV_API_BASE, ""] : [""];
      for (const base of apiBases) {
        let matched = false;
        for (const ep of [`${base}/api/git/branches${qs}`, `${base}/api/branches${qs}`]) {
          try {
            const r = await fetch(ep, { credentials: "include" });
            if (!r.ok) continue;
            const ct = String(r.headers?.get?.("content-type") || "");
            if (!ct.includes("json")) continue;
            const data = await r.json().catch(() => null);
            if (!data || typeof data !== "object") continue;
            const raw = Array.isArray(data.branches) ? data.branches : (Array.isArray(data) ? data : []);
            if (typeof data.current === "string" && data.current.trim()) {
              current = data.current.trim();
              pushBranch(current);
            }
            for (const b of raw) {
              pushBranch(typeof b === "string" ? b : (b?.name || b?.branch || b?.ref));
            }
            matched = true;
            break;
          } catch (_) {}
        }
        if (matched) break;
      }
    }

    return { branches: list, current: current || list[0] || "" };
  };

  const syncBranchChipForWorkspace = (projectName) => {
    const token = ++branchSyncToken;
    const proj = String(projectName || "").trim();
    if (isNeutralProjectLabel(proj)) {
      activeWorkspaceBranches = [];
      setBranchChipState("", false);
      return;
    }
    setBranchChipState("", false);
    resolveWorkspaceBranches(proj)
      .then(({ branches, current }) => {
        if (token !== branchSyncToken) return;
        activeWorkspaceBranches = branches;
        if (!branches.length) {
          setBranchChipState("", false);
          return;
        }
        let savedBranch = "";
        try {
          savedBranch = String(window.localStorage.getItem("csg_active_branch") || "").trim();
        } catch (_) {}
        const chosen = (savedBranch && branches.includes(savedBranch)) ? savedBranch : (current || branches[0]);
        setBranchChipState(chosen, Boolean(chosen));
      })
      .catch(() => {
        if (token !== branchSyncToken) return;
        activeWorkspaceBranches = [];
        setBranchChipState("", false);
      });
  };

  try {
    const savedProj = String(window.localStorage.getItem("csg_active_project") || "").trim();
    if (savedProj && !isNeutralProjectLabel(savedProj)) {
      if (workspaceLabel) workspaceLabel.textContent = savedProj;
      if (workspaceBtn) workspaceBtn.setAttribute("aria-label", `Select project, current: ${savedProj}`);
      syncWorkspaceChipIcon(false);
      syncBranchChipForWorkspace(savedProj);
    } else {
      if (workspaceLabel) workspaceLabel.textContent = "Select project";
      if (workspaceBtn) workspaceBtn.setAttribute("aria-label", "Select project");
      syncWorkspaceChipIcon(true);
      setBranchChipState("", false);
      syncDefaultWorkspaceLabel();
    }
    if (remoteLabel) {
      const curHost = getActiveHostId();
      remoteLabel.textContent = formatCombinedTargetLabel(firejailState.mode, curHost, getActiveJailName());
    }
  } catch (_) {
    setBranchChipState("", false);
  }

  window.addEventListener("csg:workspace-branch-sync", (ev) => {
    syncBranchChipForWorkspace(ev?.detail?.project || "");
  });

  if (workspaceBtn) {
    window.addEventListener("csg:project-selected", (ev) => {
      const selName = String(ev?.detail?.name ?? "").trim();
      const cleared = Boolean(ev?.detail?.cleared) || isNeutralProjectLabel(selName);
      const disp = cleared ? "Select project" : selName;
      if (workspaceLabel) workspaceLabel.textContent = disp;
      workspaceBtn.setAttribute("aria-label", cleared ? "Select project" : `Select project, current: ${disp}`);
      syncWorkspaceChipIcon(cleared);
      syncBranchChipForWorkspace(cleared ? "" : selName);
    });
    workspaceBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const rawCurrent = workspaceLabel?.textContent?.trim() || "";
      const current = isNeutralProjectLabel(rawCurrent) ? "" : rawCurrent;
      const savedNames = loadAllSavedProjects()
        .map((p) => String(p?.name || "").trim())
        .filter((n) => n && !isNeutralProjectLabel(n));
      const domNames = Array.from(document.querySelectorAll('#csg-projects-list [data-project-name]'))
        .map((el) => (el.getAttribute("data-project-name") || "").trim())
        .filter((n) => n && !isNeutralProjectLabel(n));
      const realProjects = Array.from(new Set([...savedNames, ...domNames, ...(current ? [current] : [])]));
      const addProjIconHtml = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M560-320h80v-80h80v-80h-80v-80h-80v80h-80v80h80v80ZM160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640v400q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H447l-80-80H160v480Zm0 0v-480 480Z"/></svg>';
      const items = [
        ...(realProjects.length > 0
          ? realProjects.map((name) => ({
              label: name,
              iconHtml: WORKSPACE_FOLDER_SVG,
              active: name === current,
              onSelect: () => {
                if (workspaceLabel) workspaceLabel.textContent = name;
                workspaceBtn.setAttribute("aria-label", `Select project, current: ${name}`);
                syncWorkspaceChipIcon(false);
                try {
                  window.localStorage.setItem("csg_active_project", name);
                } catch (_) {}
                syncBranchChipForWorkspace(name);
                window.dispatchEvent(new CustomEvent("csg:project-switch", { detail: { project: name } }));
                window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: { name } }));
              },
            }))
          : [{ label: "No saved projects", disabled: true }]),
        { separator: true },
        {
          label: "Add / Open Project",
          iconHtml: addProjIconHtml,
          onSelect: () => {
            const addBtn = document.querySelector('[data-testid="sidebar-add-project-button"]');
            if (addBtn) {
              addBtn.click();
            } else {
              window.dispatchEvent(new CustomEvent("csg:open-project-modal"));
            }
          },
        },
        { separator: true },
        {
          label: "No Project",
          iconHtml: WORKSPACE_FOLDER_OFF_SVG,
          active: !current,
          onSelect: () => {
            if (workspaceLabel) workspaceLabel.textContent = "Select project";
            workspaceBtn.setAttribute("aria-label", "Select project");
            syncWorkspaceChipIcon(true);
            setBranchChipState("", false);
            try {
              window.localStorage.removeItem("csg_active_project");
              window.localStorage.removeItem("csg_active_branch");
            } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:project-switch", { detail: { project: "", cleared: true } }));
            window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: { name: "", label: "Select project", cleared: true } }));
          },
        },
      ];
      openPopover(workspaceBtn, "workspace-picker", items, { above: true });
    });
  }

  if (branchBtn) {
    const branchItemIconHtml = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>';
    branchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!activeWorkspaceBranches.length) {
        setBranchChipState("", false);
        return;
      }
      const current = branchLabel?.textContent?.trim() || activeWorkspaceBranches[0];
      openPopover(
        branchBtn,
        "branch-picker",
        activeWorkspaceBranches.map((br) => ({
          label: br,
          iconHtml: branchItemIconHtml,
          active: br === current,
          onSelect: () => {
            setBranchChipState(br, true);
            try {
              window.localStorage.setItem("csg_active_branch", br);
            } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:branch-switch", { detail: { branch: br } }));
          },
        })),
        { above: true }
      );
    });
  }

  if (remoteBtn) {
    remoteBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openTargetSwitcherPopover(remoteBtn, "remote-host-switcher", { above: true, includeLocal: true, includeManage: true });
    });
  }

  if (jailBtn) {
    jailBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (activeTrigger === jailBtn && activePopover) {
        closePopover();
        return;
      }
      openJailPickerPopover(jailBtn, "jail-switcher", { above: true });
    });
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      document.getElementById("csg-remote-trust-dialog")?.remove();
    }
  });

  /* Wave 41b (#2404 item 3, #2912): 1:1 Keyboard Tab focus order & inert collapsed sidebars */
  const syncCollapsedPaneInert = () => {
    const sb = document.getElementById("sidebar-pane") || document.getElementById("agy-sidebar");
    const nextSbInert = document.body.dataset.sidebarCollapsed === "true";
    if (sb && sb.inert !== nextSbInert) sb.inert = nextSbInert;
    const aux = document.getElementById("aux-side-panel");
    const nextAuxInert = document.body.dataset.auxOpen !== "true";
    if (aux && aux.inert !== nextAuxInert) aux.inert = nextAuxInert;
  };
  onBodyAttrChange(["data-sidebar-collapsed", "data-aux-open"], syncCollapsedPaneInert);
  syncCollapsedPaneInert();

  /* Let native DOM Tab/Shift+Tab traverse all focusable controls without hijacking.
     Collapsed sidebars stay inert via syncCollapsedPaneInert() above. */
  preHydrationQueue.flush("mention");
}

function setupWorkbenchZoom() {
  /* Verbatim hubZoom.js:9-52 + main.js:16423 + compiled_tailwind.css:94-155,14913 */
  const ZOOM_KEY = "zoomLevel";
  const ZOOM_STEP = 0.5;
  const ZOOM_MIN = Math.log(0.25) / Math.log(1.2);
  const ZOOM_MAX = Math.log(5) / Math.log(1.2);
  let level = 0;

  const clampLevel = (v) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number.isFinite(v) ? v : 0));

  const syncZoomedViewport = (factor, emitEvent = true) => {
    const body = document.body;
    const root = document.documentElement;
    if (!body || !root) return;
    /* Let CSS html { width/height: calc(100vw|100dvh / var(--csg-zoom-factor, 1)) } and
     * body/#root/#csg-viewport { width: 100%; height: 100% } size dynamically on zoom and resize.
     * Clear any stale inline pixel overrides so browser zoom + CSS zoom never freeze to old px. */
    body.style.removeProperty("width");
    body.style.removeProperty("height");
    body.style.removeProperty("max-width");
    body.style.removeProperty("max-height");
    const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
    root.style.setProperty("--csg-zoom-factor", String(safeFactor));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent("csg:zoom-viewport-synced", { detail: { zoomLevel: level, zoomFactor: safeFactor, factor: safeFactor } }));
    }
  };

  const applyZoomLevel = (nextLevel, persist = true) => {
    level = Math.round(clampLevel(nextLevel) * 1e6) / 1e6;
    const factor = Math.pow(1.2, level);
    const root = document.documentElement;
    if (Math.abs(level) < 1e-6) {
      level = 0;
      root.style.zoom = "";
      root.style.setProperty("--csg-zoom-factor", "1");
      root.style.setProperty("--app-font-scale", "1");
      root.style.removeProperty("--font-size");
      syncZoomedViewport(1, false);
    } else {
      root.style.zoom = String(factor);
      root.style.setProperty("--csg-zoom-factor", String(factor));
      root.style.setProperty("--app-font-scale", "1");
      root.style.removeProperty("--font-size");
      syncZoomedViewport(factor, false);
    }
    root.dataset.csgZoomLevel = String(level);
    root.dataset.csgZoomFactor = String(Math.round(factor * 1e6) / 1e6);
    if (persist) {
      try {
        window.localStorage.setItem(ZOOM_KEY, String(level));
      } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("csg:zoom-viewport-synced", { detail: { zoomLevel: level, zoomFactor: factor, factor } }));
    return { level, factor };
  };
  let zoomResizeRaf = 0;
  let lastDpr = window.devicePixelRatio || 1;
  const scheduleZoomViewportSync = () => {
    if (zoomResizeRaf) return;
    zoomResizeRaf = window.requestAnimationFrame(() => {
      zoomResizeRaf = 0;
      const curDpr = window.devicePixelRatio || 1;
      if (curDpr !== lastDpr) lastDpr = curDpr;
      syncZoomedViewport(Math.pow(1.2, level));
    });
  };
  window.addEventListener("resize", scheduleZoomViewportSync, { passive: true });
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", scheduleZoomViewportSync, { passive: true });
  }

  try {
    const saved = window.localStorage.getItem(ZOOM_KEY);
    if (saved !== null && saved !== "") {
      applyZoomLevel(parseFloat(saved), false);
    } else {
      applyZoomLevel(0, false);
    }
  } catch (_) {
    applyZoomLevel(0, false);
  }

  document.addEventListener(
    "keydown",
    (ev) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      if (ev.key === "=" || ev.key === "+" || ev.code === "Equal" || ev.code === "NumpadAdd") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(level + ZOOM_STEP, true);
      } else if (ev.key === "-" || ev.key === "_" || ev.code === "Minus" || ev.code === "NumpadSubtract") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(level - ZOOM_STEP, true);
      } else if (!ev.shiftKey && (ev.key === "0" || ev.code === "Digit0" || ev.code === "Numpad0")) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(0, true);
      }
    },
    true
  );

  window.addEventListener("csg:zoom-change", (ev) => {
    const next = ev?.detail?.zoomLevel;
    if (typeof next === "number" && Math.abs(next - level) > 1e-6) {
      applyZoomLevel(next, true);
    }
  });

  window.CSGZoom = Object.freeze({
    __authoritative: true,
    getLevel: () => level,
    getFactor: () => Math.pow(1.2, level),
    getZoomLevel: () => level,
    getZoomFactor: () => Math.pow(1.2, level),
    apply: (action) => {
      if (action === "in") return applyZoomLevel(level + ZOOM_STEP, true);
      if (action === "out") return applyZoomLevel(level - ZOOM_STEP, true);
      if (action === "restore") return applyZoomLevel(level, false);
      return applyZoomLevel(0, true);
    },
    applyZoomLevel: (v) => applyZoomLevel(v, true),
    zoomIn: () => applyZoomLevel(level + ZOOM_STEP, true),
    zoomOut: () => applyZoomLevel(level - ZOOM_STEP, true),
    resetZoom: () => applyZoomLevel(0, true),
  });

  /* Browser Tabs & Sidebar live controller (matches agentic-patches window.__agyTabStrip) */
  if (!window.__agyTabStrip) {
    const readTabStripState = () => {
      const root = document.documentElement;
      const enabledAttr = root ? root.getAttribute("data-agy-tabbar-enabled") : "1";
      const posAttr = root ? (root.getAttribute("data-agy-tabbar-pos") || root.getAttribute("data-agy-browser-tabs") || "top") : "top";
      const sbVisAttr = root ? root.getAttribute("data-agy-sidebar-visible") : "1";
      const sbSideAttr = root ? (root.getAttribute("data-agy-sidebar") || "left") : "left";
      return {
        tabBarEnabled: enabledAttr !== "0" && posAttr !== "off",
        tabBarPosition: posAttr === "bottom" ? "bottom" : "top",
        sidebarVisible: sbVisAttr !== "0" && document.body.dataset.sidebarCollapsed !== "true",
        sidebarPosition: sbSideAttr === "right" ? "right" : "left",
      };
    };
    const applyTabStripState = (next) => {
      const root = document.documentElement;
      const tabstrip = document.getElementById("agy-browser-tabstrip");
      const enabled = Boolean(next.tabBarEnabled);
      const pos = next.tabBarPosition === "bottom" ? "bottom" : "top";
      const sbVis = Boolean(next.sidebarVisible);
      const sbSide = next.sidebarPosition === "right" ? "right" : "left";
      if (root) {
        root.setAttribute("data-agy-tabbar-enabled", enabled ? "1" : "0");
        root.setAttribute("data-agy-tabbar-pos", pos);
        root.setAttribute("data-agy-browser-tabs", enabled ? pos : "off");
        root.setAttribute("data-agy-sidebar-visible", sbVis ? "1" : "0");
        root.setAttribute("data-agy-sidebar", sbSide);
        root.setAttribute("data-agy-sidebar-side", sbSide);
        if (root.dataset) {
          root.dataset.csgTabBarVisible = enabled ? "true" : "false";
          root.dataset.csgBrowserTabs = enabled ? pos : "off";
          root.dataset.csgSidebarPosition = sbSide;
        }
      }
      if (tabstrip) {
        tabstrip.dataset.position = pos;
        tabstrip.classList.toggle("agy-tabstrip--top", pos === "top");
        tabstrip.classList.toggle("agy-tabstrip--bottom", pos === "bottom");
        if (enabled) {
          tabstrip.hidden = false;
          tabstrip.style.removeProperty("display");
        } else {
          tabstrip.style.display = "none";
        }
      }
      if (window.CSGSidebarController && typeof window.CSGSidebarController.setCollapsed === "function") {
        window.CSGSidebarController.setCollapsed(!sbVis, { persist: false, notify: false });
      } else {
        document.body.dataset.sidebarCollapsed = sbVis ? "false" : "true";
        if (root) root.setAttribute("data-sidebar-collapsed", sbVis ? "false" : "true");
      }
      try {
        window.localStorage.setItem("csg.tabstrip.visible", enabled ? "1" : "0");
        window.localStorage.setItem("csg.tabstrip.position", pos);
        window.localStorage.setItem("csg.sidebar.side", sbSide);
        window.localStorage.setItem("csg.sidebar.visible", sbVis ? "1" : "0");
        window.localStorage.setItem("csg.sidebar.collapsed", sbVis ? "0" : "1");
        let parsedSettings = {};
        try {
          const rawSettings = window.localStorage.getItem("csg.settings.state.v1");
          if (rawSettings) {
            const p = JSON.parse(rawSettings);
            if (p && typeof p === "object" && !Array.isArray(p)) parsedSettings = p;
          }
        } catch (_) {}
        parsedSettings.showBrowserTabBar = enabled;
        parsedSettings.browserTabs = pos;
        parsedSettings.sidebarVisible = sbVis;
        parsedSettings.sidebarPosition = sbSide;
        window.localStorage.setItem("csg.settings.state.v1", JSON.stringify(parsedSettings));
      } catch (_) {}
      window.dispatchEvent(new CustomEvent("csg:appearance-layout-changed", {
        detail: {
          showBrowserTabBar: enabled,
          browserTabs: enabled ? pos : "off",
          sidebarVisible: sbVis,
          sidebarPosition: sbSide,
        },
      }));
    };
    try {
      const savedVis = window.localStorage.getItem("csg.tabstrip.visible") || window.localStorage.getItem("agy.tabbar.enabled");
      const savedPos = window.localStorage.getItem("csg.tabstrip.position") || window.localStorage.getItem("agy.tabbar.pos");
      const savedSbSide = window.localStorage.getItem("csg.sidebar.side");
      const savedSbCollapsed = window.localStorage.getItem("csg.sidebar.collapsed");
      const savedSbVisible = window.localStorage.getItem("csg.sidebar.visible");
      if (
        savedVis === "0" || savedVis === "1" ||
        savedPos === "bottom" ||
        savedSbSide === "right" || savedSbSide === "left" ||
        savedSbCollapsed === "1" || savedSbCollapsed === "true" || savedSbCollapsed === "0" || savedSbCollapsed === "false" ||
        savedSbVisible === "0" || savedSbVisible === "1"
      ) {
        const cur = readTabStripState();
        const nextSbVis =
          savedSbCollapsed === "1" || savedSbCollapsed === "true"
            ? false
            : (savedSbCollapsed === "0" || savedSbCollapsed === "false"
              ? true
              : (savedSbVisible === "0" ? false : (savedSbVisible === "1" ? true : cur.sidebarVisible)));
        applyTabStripState({
          ...cur,
          tabBarEnabled: savedVis === "0" ? false : (savedVis === "1" ? true : cur.tabBarEnabled),
          tabBarPosition: savedPos === "bottom" ? "bottom" : cur.tabBarPosition,
          sidebarPosition: savedSbSide === "right" ? "right" : (savedSbSide === "left" ? "left" : cur.sidebarPosition),
          sidebarVisible: nextSbVis,
        });
      }
    } catch (_) {}
    window.__agyTabStrip = {
      getState: readTabStripState,
      setTabBarEnabled(en) {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, tabBarEnabled: Boolean(en) });
      },
      toggleTabBar() {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, tabBarEnabled: !cur.tabBarEnabled });
      },
      setTabBarPosition(pos) {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, tabBarPosition: pos === "bottom" ? "bottom" : "top" });
      },
      setSidebarVisible(vis) {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, sidebarVisible: Boolean(vis) });
      },
      toggleSidebar() {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, sidebarVisible: !cur.sidebarVisible });
      },
      setSidebarPosition(side) {
        const cur = readTabStripState();
        applyTabStripState({ ...cur, sidebarPosition: side === "right" ? "right" : "left" });
      },
    };
  }

  /* Unified Antigravity .compact-tooltip controller for all icon buttons and [data-csg-tooltip] elements.
   * Ensures viewport clamping, disabled-button hover support (Back/Forward), and zero stuck tooltips on click/Escape. */
  if (!window.__csgCompactTooltipInstalled) {
    window.__csgCompactTooltipInstalled = true;
    const SIDE_OFFSET = 6;
    const HOVER_DELAY_MS = 120;
    const TOOLTIP_SEL = "[data-csg-tooltip], [data-tooltip-content], [data-tooltip-id]";
    let tipEl = null;
    let tipTimer = null;
    let pendingAnchor = null;
    let activeAnchor = null;

    const stripNativeTitles = () => {
      document.querySelectorAll(TOOLTIP_SEL).forEach((el) => {
        if (el.hasAttribute("title")) {
          if (!el.getAttribute("data-csg-tooltip")) {
            const t = (el.getAttribute("title") || "").trim();
            if (t) el.setAttribute("data-csg-tooltip", t);
          }
          el.removeAttribute("title");
        }
      });
    };
    stripNativeTitles();
    setTimeout(stripNativeTitles, 0);
    setTimeout(stripNativeTitles, 500);

    const ensureTipEl = () => {
      if (tipEl && tipEl.isConnected) return tipEl;
      tipEl = document.getElementById("csg-compact-tooltip");
      if (!tipEl) {
        tipEl = document.createElement("div");
        tipEl.id = "csg-compact-tooltip";
        tipEl.setAttribute("role", "tooltip");
        tipEl.setAttribute("data-csg-tooltip-popup", "1");
        tipEl.className = "compact-tooltip csg-compact-tooltip surface-glass";
        tipEl.hidden = true;
        document.body.appendChild(tipEl);
      }
      return tipEl;
    };

    const resolveTooltipText = (anchor) => {
      if (!anchor || anchor.hasAttribute("data-csg-tooltip-suppressed")) return "";
      if (anchor.id === "csg-shell-send") {
        const aria = (anchor.getAttribute("aria-label") || "").trim();
        if (aria) return aria;
      }
      const explicit =
        anchor.getAttribute("data-csg-tooltip") ||
        anchor.getAttribute("data-tooltip-content") ||
        anchor.getAttribute("data-tooltip-text");
      if (explicit && explicit.trim()) return explicit.trim();
      const aria = anchor.getAttribute("aria-label");
      return aria ? aria.trim() : "";
    };

    const hideTooltip = () => {
      if (tipTimer) {
        clearTimeout(tipTimer);
        tipTimer = null;
      }
      pendingAnchor = null;
      if (activeAnchor && tipEl && tipEl.id) {
        const ids = (activeAnchor.getAttribute("aria-describedby") || "")
          .split(/\s+/)
          .filter((x) => x && x !== tipEl.id);
        if (ids.length) activeAnchor.setAttribute("aria-describedby", ids.join(" "));
        else activeAnchor.removeAttribute("aria-describedby");
      }
      activeAnchor = null;
      if (tipEl) {
        tipEl.hidden = true;
        tipEl.removeAttribute("data-open");
        tipEl.setAttribute("data-closed", "");
      }
      document.querySelectorAll('.compact-tooltip[data-csg-tooltip-popup="1"]').forEach((el) => {
        if (el !== tipEl) el.remove();
      });
    };
    window.__csgHideCompactTooltip = hideTooltip;

    const positionTooltip = (anchor) => {
      if (!anchor || !anchor.isConnected) {
        hideTooltip();
        return;
      }
      const r = anchor.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        hideTooltip();
        return;
      }
      const tip = ensureTipEl();
      const text = resolveTooltipText(anchor);
      if (!text) {
        hideTooltip();
        return;
      }
      if (anchor.hasAttribute("title")) {
        anchor.removeAttribute("title");
      }
      tip.textContent = text;
      tip.style.left = "0px";
      tip.style.top = "0px";
      tip.hidden = false;
      tip.removeAttribute("hidden");
      tip.removeAttribute("data-closed");
      tip.setAttribute("data-open", "");
      const vv = window.visualViewport;
      const vw = (vv && vv.width) || window.innerWidth || 1440;
      const vh = (vv && vv.height) || window.innerHeight || 900;
      const vx = (vv && vv.offsetLeft) || 0;
      const vy = (vv && vv.offsetTop) || 0;
      const tw = Math.ceil(tip.offsetWidth || 100);
      const th = Math.ceil(tip.offsetHeight || 24);
      const preferTop = r.top - th - SIDE_OFFSET;
      const side = preferTop >= vy + 8 ? "top" : "bottom";
      const rawTop = side === "top" ? preferTop : r.bottom + SIDE_OFFSET;
      const clampedTop = Math.round(Math.max(vy + 8, Math.min(rawTop, vy + vh - th - 8)));
      const clampedLeft = Math.round(Math.max(vx + 8, Math.min(r.left + r.width / 2 - tw / 2, vx + vw - tw - 8)));
      tip.setAttribute("data-side", side);
      tip.style.left = `${clampedLeft}px`;
      tip.style.top = `${clampedTop}px`;
      activeAnchor = anchor;
      const prev = (anchor.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
      if (!prev.includes(tip.id)) {
        anchor.setAttribute("aria-describedby", [...prev, tip.id].join(" "));
      }
    };

    const scheduleShow = (anchor, immediate = false) => {
      if (!anchor || !anchor.isConnected) return;
      if (activeAnchor === anchor && tipEl && !tipEl.hidden) {
        positionTooltip(anchor);
        return;
      }
      if (!immediate && pendingAnchor === anchor && tipTimer) {
        return;
      }
      if (tipTimer) clearTimeout(tipTimer);
      if (immediate) {
        pendingAnchor = null;
        tipTimer = null;
        positionTooltip(anchor);
      } else {
        pendingAnchor = anchor;
        tipTimer = setTimeout(() => {
          tipTimer = null;
          pendingAnchor = null;
          positionTooltip(anchor);
        }, HOVER_DELAY_MS);
      }
    };

    const findDisabledTooltipAtPoint = (x, y) => {
      const disabledBtns = document.querySelectorAll("button[disabled][data-csg-tooltip]");
      for (const btn of disabledBtns) {
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          return btn;
        }
      }
      return null;
    };

    const onPointerEnterLike = (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(TOOLTIP_SEL) : null;
      if (el) {
        if (el.hasAttribute("title")) el.removeAttribute("title");
        scheduleShow(el, false);
      }
    };
    document.addEventListener("pointerover", onPointerEnterLike, true);
    document.addEventListener("pointerenter", onPointerEnterLike, true);
    document.addEventListener("mouseover", onPointerEnterLike, true);
    document.addEventListener("mouseenter", onPointerEnterLike, true);

    document.addEventListener("pointermove", (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(TOOLTIP_SEL) : null;
      if (el) {
        if (activeAnchor !== el && !tipTimer) scheduleShow(el, false);
        return;
      }
      const disabledEl = findDisabledTooltipAtPoint(ev.clientX, ev.clientY);
      if (disabledEl) {
        if (activeAnchor !== disabledEl) scheduleShow(disabledEl, false);
      } else if (activeAnchor && activeAnchor.disabled) {
        hideTooltip();
      }
    }, { capture: true, passive: true });

    const onPointerLeaveLike = (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(TOOLTIP_SEL) : null;
      if (!el) return;
      if ((ev.type === "pointerleave" || ev.type === "mouseleave") && ev.target !== el) {
        return;
      }
      const related = ev.relatedTarget instanceof Element ? ev.relatedTarget.closest(TOOLTIP_SEL) : null;
      if (related !== el) hideTooltip();
    };
    document.addEventListener("pointerout", onPointerLeaveLike, true);
    document.addEventListener("pointerleave", onPointerLeaveLike, true);
    document.addEventListener("mouseout", onPointerLeaveLike, true);
    document.addEventListener("mouseleave", onPointerLeaveLike, true);

    document.addEventListener("focusin", (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(TOOLTIP_SEL) : null;
      if (!el) return;
      try {
        if (typeof el.matches === "function" && !el.matches(":focus-visible")) return;
      } catch (_) {}
      scheduleShow(el, true);
    }, true);

    document.addEventListener("focusout", (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(TOOLTIP_SEL) : null;
      if (el) hideTooltip();
    }, true);

    document.addEventListener("pointerdown", hideTooltip, true);
    document.addEventListener("click", hideTooltip, true);
    document.addEventListener("keydown", hideTooltip, true);
    document.addEventListener("dragstart", hideTooltip, true);
    document.addEventListener("scroll", hideTooltip, { capture: true, passive: true });
    window.addEventListener("resize", hideTooltip, { passive: true });
    window.addEventListener("blur", hideTooltip);
    document.addEventListener("visibilitychange", hideTooltip);
    window.addEventListener("csg:close-all-popovers", hideTooltip);

    window.csgShowCompactTooltip = (el) => positionTooltip(el);
    window.csgHideCompactTooltip = hideTooltip;
  }

  /* Parity with agentic-patches 075a046: block primary-selection paste on tab middle-click close */
  if (!window.__csgTabMiddlePasteGuardBound) {
    window.__csgTabMiddlePasteGuardBound = true;
    const MIDDLE_CLICK_PASTE_GUARD_MS = 250;
    let middleClickPasteBlockUntil = 0;
    const onTabMiddleClickGuard = (ev) => {
      if (!ev || ev.button !== 1) return;
      const target = ev.target;
      if (!target || typeof target.closest !== "function") return;
      if (!target.closest("#agy-browser-tabstrip .agy-tab, #side-panel-tab-strip-scroller [data-aux-tab]")) {
        return;
      }
      if (target.closest("input, textarea")) return;
      middleClickPasteBlockUntil = Date.now() + MIDDLE_CLICK_PASTE_GUARD_MS;
      ev.preventDefault();
    };
    const onMiddleClickPaste = (ev) => {
      if (Date.now() >= middleClickPasteBlockUntil) return;
      if (ev?.target?.closest?.(".agy-tab-rename-input")) return;
      ev.preventDefault();
      ev.stopPropagation();
    };
    const onPasteShortcutReset = (ev) => {
      if (!ev) return;
      if (
        ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "v") ||
        (ev.shiftKey && ev.key === "Insert")
      ) {
        middleClickPasteBlockUntil = 0;
      }
    };
    document.addEventListener("pointerdown", onTabMiddleClickGuard, true);
    document.addEventListener("mousedown", onTabMiddleClickGuard, true);
    document.addEventListener("pointerup", onTabMiddleClickGuard, true);
    document.addEventListener("mouseup", onTabMiddleClickGuard, true);
    document.addEventListener("paste", onMiddleClickPaste, true);
    document.addEventListener("keydown", onPasteShortcutReset, true);
  }

  /* Parity with agentic-patches e9c9b64, ea7881e, and e73461d:
   * sweep orphaned modal/full-viewport blur backdrops (avoiding self-match)
   * and hide low-usage/credit send-blocking warning banners outside quota panels. */
  if (!window.__csgOverlaySafetySweepBound && typeof document !== "undefined") {
    window.__csgOverlaySafetySweepBound = true;
    const PROTECTED_UI_SEL =
      "#csg-settings-dialog, #csg-remote-trust-dialog, #agy-browser-tabstrip, #sidebar-pane, #csg-slot-composer";
    const CONFLICT_COMPOSER_SEL =
      '[contenteditable="true"], textarea, #csg-shell-prompt, [data-testid="composer-input"]';
    const CREDIT_BLOCK_RE =
      /you need (?:at least \d+|more) ai credits to send messages|your ai credits balance is too low to continue|baseline model quota reached|enable ai credit overages|enable overages to continue|(?:running )?low on (?:(?:ai|gemini|model) )?(?:usage|quota|credits)|\b(?:usage|quota|credits?) (?:is|are) (?:running )?low\b|approaching (?:your )?(?:weekly |5[- ]hour |daily |monthly )?(?:usage |model |quota )?limit|you(?:'ve| have) (?:used|reached) \d+% of your (?:weekly |5[- ]hour |daily |monthly )?(?:usage |model |quota )?limit|out of (?:ai )?credits/i;
    const CREDIT_BTN_RE =
      /^(?:enable overages|add ai credits|purchase ai credits|buy ai credits|get ai credits|manage credits|see plans|view plans|upgrade plan)$/i;

    const isVisibleForModal = (el) => {
      if (!el || el.nodeType !== 1 || !el.isConnected) return false;
      if (el.hidden || el.getAttribute?.("data-agy-hidden-auth-backdrop") === "1") return false;
      if (el.hasAttribute?.("data-closed") || el.hasAttribute?.("data-ending-style")) return false;
      if (el.style?.display === "none" || el.style?.visibility === "hidden") return false;
      try {
        const cs = window.getComputedStyle(el);
        if (!cs || cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) {
          return false;
        }
      } catch (_) {}
      return true;
    };

    const isBlurBackdrop = (el) => {
      if (!el || el.nodeType !== 1) return false;
      try {
        const cs = window.getComputedStyle(el);
        if (!cs || (cs.position !== "fixed" && cs.position !== "absolute")) return false;
        const bf = String(cs.backdropFilter || cs.webkitBackdropFilter || "");
        return Boolean(bf && bf !== "none");
      } catch (_) {
        return false;
      }
    };

    const hasVisibleModalDialog = (container, excludeNode = null) => {
      if (!container || container.nodeType !== 1 || typeof container.querySelectorAll !== "function") {
        return false;
      }
      const dialogs = container.querySelectorAll('[data-modal-shell], [role="dialog"], [role="alertdialog"]');
      for (const dlg of dialogs) {
        if (dlg === excludeNode) continue;
        const tid = dlg.getAttribute?.("data-testid") || "";
        if (tid === "modal-backdrop" || tid === "mobile-layer-jump-backdrop") continue;
        if (dlg.getAttribute?.("data-agy-hidden-auth-backdrop") === "1") continue;
        if (dlg.hasAttribute?.("data-closed") || dlg.hasAttribute?.("data-ending-style")) continue;
        if (isVisibleForModal(dlg)) return true;
      }
      return false;
    };

    const hideOrphanBackdrop = (el) => {
      el.style.setProperty("display", "none", "important");
      el.setAttribute("data-agy-hidden-auth-backdrop", "1");
    };

    const runOverlaySafetySweep = () => {
      if (document.hidden || !document.body) return;

      for (const hiddenBd of document.querySelectorAll('[data-agy-hidden-auth-backdrop="1"]')) {
        if (hasVisibleModalDialog(hiddenBd.parentElement, hiddenBd)) {
          hiddenBd.style.removeProperty("display");
          hiddenBd.removeAttribute("data-agy-hidden-auth-backdrop");
        }
      }

      for (const modalBackdrop of document.querySelectorAll(
        '[data-testid="modal-backdrop"], [data-slot$="-backdrop"], [data-slot$="-overlay"]'
      )) {
        if (modalBackdrop.classList?.contains("settings-modal-backdrop")) continue;
        if (modalBackdrop.querySelector?.(PROTECTED_UI_SEL)) continue;
        if (modalBackdrop.getAttribute?.("data-agy-hidden-auth-backdrop") === "1") continue;
        if (!isVisibleForModal(modalBackdrop)) continue;
        if (modalBackdrop.getAttribute?.("data-testid") !== "modal-backdrop" && !isBlurBackdrop(modalBackdrop)) {
          continue;
        }
        if (!hasVisibleModalDialog(modalBackdrop.parentElement, modalBackdrop)) {
          hideOrphanBackdrop(modalBackdrop);
        }
      }

      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      for (const blurEl of document.querySelectorAll('[class*="backdrop-blur"]')) {
        if (blurEl.getAttribute?.("data-agy-hidden-auth-backdrop") === "1") continue;
        if (blurEl.classList?.contains("settings-modal-backdrop")) continue;
        if (blurEl.querySelector?.(PROTECTED_UI_SEL)) continue;
        if (!isVisibleForModal(blurEl) || !isBlurBackdrop(blurEl)) continue;
        try {
          const rect = blurEl.getBoundingClientRect();
          if (!rect || rect.width < vw * 0.8 || rect.height < vh * 0.8) continue;
        } catch (_) {
          continue;
        }
        if (
          (blurEl.textContent || "").trim() === "" &&
          !hasVisibleModalDialog(blurEl, blurEl) &&
          !hasVisibleModalDialog(blurEl.parentElement, blurEl)
        ) {
          hideOrphanBackdrop(blurEl);
        }
      }

      for (const hiddenCred of document.querySelectorAll('[data-agy-hidden-credit-block="1"]')) {
        if (
          hiddenCred.closest?.('[data-testid="model-quota-panel"]') ||
          hiddenCred.querySelector?.(CONFLICT_COMPOSER_SEL) ||
          !CREDIT_BLOCK_RE.test(hiddenCred.textContent || "")
        ) {
          hiddenCred.style.removeProperty("display");
          hiddenCred.removeAttribute("data-agy-hidden-credit-block");
        }
      }

      for (const el of document.querySelectorAll(
        '[role="alert"], [role="status"], [data-testid*="banner" i], [data-testid*="notification" i], [data-testid*="quota" i], [data-testid*="credit" i], [data-testid*="usage" i], [data-testid*="warning" i], [data-sonner-toast], [data-toast], .toast'
      )) {
        if (el.getAttribute?.("data-agy-hidden-credit-block") === "1") continue;
        if (el.closest?.('[role="dialog"], [data-testid="model-quota-panel"], .prose, .markdown, pre, code')) {
          continue;
        }
        if (el.querySelector?.(CONFLICT_COMPOSER_SEL)) continue;
        const txt = String(el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt || txt.length > 520 || !CREDIT_BLOCK_RE.test(txt)) continue;
        el.style.setProperty("display", "none", "important");
        el.setAttribute("data-agy-hidden-credit-block", "1");
      }

      for (const btn of document.querySelectorAll("button")) {
        if (btn.closest?.('[role="dialog"], [data-testid="model-quota-panel"], .prose, .markdown, pre, code')) {
          continue;
        }
        const btxt = String(btn.textContent || "").replace(/\s+/g, " ").trim();
        if (!CREDIT_BTN_RE.test(btxt)) continue;
        let cur = btn.parentElement;
        for (let depth = 0; depth < 4 && cur; depth++, cur = cur.parentElement) {
          if (cur.closest?.('[data-testid="model-quota-panel"]')) break;
          if (cur.tagName !== "DIV" && cur.tagName !== "SECTION") continue;
          if (cur.querySelector?.(CONFLICT_COMPOSER_SEL)) break;
          const ctxt = String(cur.textContent || "").replace(/\s+/g, " ").trim();
          if (ctxt && ctxt.length <= 520 && CREDIT_BLOCK_RE.test(ctxt)) {
            cur.style.setProperty("display", "none", "important");
            cur.setAttribute("data-agy-hidden-credit-block", "1");
            break;
          }
        }
      }
    };

    let sweepTimer = null;
    const scheduleSweep = () => {
      if (document.hidden || sweepTimer !== null) return;
      sweepTimer = window.setTimeout(() => {
        sweepTimer = null;
        runOverlaySafetySweep();
      }, 120);
    };

    window.addEventListener("csg:close-all-popovers", scheduleSweep);
    document.addEventListener("keyup", (ev) => {
      if (ev && ev.key === "Escape") scheduleSweep();
    }, true);
    if (typeof MutationObserver === "function" && document.body) {
      const safetyObs = new MutationObserver(() => {
        if (document.hidden) return;
        scheduleSweep();
      });
      safetyObs.observe(document.body, {
        childList: true,
        subtree: false,
      });
    }
    scheduleSweep();
    window.csgRunOverlaySafetySweep = runOverlaySafetySweep;
  }

  /* Parity with agentic-patches 538b302: live CSS in-place swap and state hot-reload hooks. */
  if (!window.__csgHotReloadBound && typeof window !== "undefined") {
    window.__csgHotReloadBound = true;
    window.__agyLiveGeneration = (Number(window.__agyLiveGeneration) || 0) + 1;

    const LIVE_CSS_STYLE_ID = "agy-live-css";
    const HOT_STATE_MIN_INTERVAL_MS = 15000;
    let hotStateLastSyncAt = 0;
    let hotStateInFlight = null;

    const applyLiveCssInPlace = (cssText, meta) => {
      if (typeof document === "undefined" || typeof cssText !== "string") return false;
      const parent = document.head || document.documentElement;
      if (!parent) return false;
      let styleEl = document.getElementById(LIVE_CSS_STYLE_ID);
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = LIVE_CSS_STYLE_ID;
        styleEl.setAttribute("data-agy-own", "1");
        parent.appendChild(styleEl);
      }
      const rev = meta && (meta.rev ?? meta.mtimeMs);
      if (rev !== undefined && rev !== null && String(rev).length > 0) {
        styleEl.setAttribute("data-agy-css-rev", String(rev));
      }
      if (styleEl.textContent === cssText) {
        return false;
      }
      /* Mutate textContent in place so rules swap atomically without removing the style node. */
      styleEl.textContent = cssText;
      return true;
    };

    const hotReloadState = (opts = {}) => {
      const force = Boolean(opts && opts.force);
      const reason = opts && typeof opts.reason === "string" && opts.reason ? opts.reason : "manual";
      const now = Date.now();
      if (!force && now - hotStateLastSyncAt < HOT_STATE_MIN_INTERVAL_MS) {
        return Promise.resolve({ skipped: true, changed: false, reason });
      }
      if (hotStateInFlight) return hotStateInFlight;
      hotStateLastSyncAt = now;

      const run = (async () => {
        const generation = (Number(window.__agyLiveGeneration) || 0) + 1;
        window.__agyLiveGeneration = generation;
        if (typeof window.csgRefreshShellState === "function") {
          try {
            await window.csgRefreshShellState({ force, reason });
          } catch (_) {}
        }
        if (typeof window.csgRunOverlaySafetySweep === "function") {
          try {
            window.csgRunOverlaySafetySweep();
          } catch (_) {}
        }
        try {
          window.dispatchEvent(
            new CustomEvent("csg:hot-reload-state", { detail: { force, reason, generation } })
          );
        } catch (_) {}
        return { skipped: false, changed: true, reason, generation };
      })().finally(() => {
        if (hotStateInFlight === run) hotStateInFlight = null;
      });

      hotStateInFlight = run;
      return run;
    };

    const onLiveCssUpdate = (ev) => {
      const detail = ev && ev.detail;
      if (typeof detail === "string") {
        applyLiveCssInPlace(detail);
      } else if (detail && typeof detail.css === "string") {
        applyLiveCssInPlace(detail.css, detail);
      }
    };

    const onHotReloadEvent = (ev) => {
      const detail = ev && ev.detail && typeof ev.detail === "object" ? ev.detail : {};
      if (typeof detail.css === "string") {
        applyLiveCssInPlace(detail.css, detail);
      }
      void hotReloadState({ force: true, reason: detail.reason || "event" });
    };

    window.__agyHotReloadCss = applyLiveCssInPlace;
    window.__agyHotReloadState = hotReloadState;
    window.addEventListener("agy:live-css-update", onLiveCssUpdate);
    window.addEventListener("agy:hot-reload", onHotReloadEvent);
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hydrateShell, { once: true });
  } else {
    hydrateShell();
  }
}
