/*
 * Responsive desktop-to-mobile controller for Darkmatter (CantSeeGravity).
 * Drives real shell state via window.CSGMobileHooks and custom shell events.
 * Zero npm dependencies; plain ES module; zero side effects on desktop >= 1024px.
 */

const MOBILE_MAX_WIDTH = 767;
const TABLET_MAX_WIDTH = 1023;
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 10;
const EDGE_SWIPE_PX = 28;
const SWIPE_COMMIT_PX = 56;
const VKB_THRESHOLD_PX = 120;

const SVG_ICON_USE = (id, size = 20) =>
  `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><use href="#${id}" /></svg>`;

const M_ICONS = {
  chat: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Z"/></svg>',
  swarm: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-360q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35Zm0-360q-33 0-56.5-23.5T400-800q0-33 23.5-56.5T480-880q33 0 56.5 23.5T560-800q0 33-23.5 56.5T480-720Zm0 640q-33 0-56.5-23.5T400-160q0-33 23.5-56.5T480-240q33 0 56.5 23.5T560-160q0 33-23.5 56.5T480-80ZM160-400q-33 0-56.5-23.5T80-480q0-33 23.5-56.5T160-560q33 0 56.5 23.5T240-480q0 33-23.5 56.5T160-400Zm640 0q-33 0-56.5-23.5T720-480q0-33 23.5-56.5T800-560q33 0 56.5 23.5T880-480q0 33-23.5 56.5T800-400Z"/></svg>',
  files: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M252.31-100Q222-100 201-121t-21-51.31v-615.38Q180-818 201-839t51.31-21h310.77L780-643.08v470.77Q780-142 759-121t-51.31,21H252.31ZM533.08-615.38V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-615.38H533.08Z"/></svg>',
  terminal: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm120-80 160-160-160-160-56 56 104 104-104 104 56 56Zm200 0h200v-80H480v80Z"/></svg>',
  more: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-400q-33 0-56.5-23.5T160-480q0-33 23.5-56.5T240-560q33 0 56.5 23.5T320-480q0 33-23.5 56.5T240-400Zm240 0q-33 0-56.5-23.5T400-480q0-33 23.5-56.5T480-560q33 0 56.5 23.5T560-480q0 33-23.5 56.5T480-400Zm240 0q-33 0-56.5-23.5T640-480q0-33 23.5-56.5T720-560q33 0 56.5 23.5T800-480q0 33-23.5 56.5T720-400Z"/></svg>',
  shield: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-80q-139-35-229.5-159.5T160-516v-244l320-120 320 120v244q0 152-90.5 276.5T480-80Zm0-84q104-33 172-132t68-220v-189l-240-90-240 90v189q0 121 68 220t172 132Z"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>',
  search: SVG_ICON_USE("csg-icon-86", 18),
  menu: SVG_ICON_USE("csg-icon-85", 20),
  plus: SVG_ICON_USE("csg-icon-00", 20),
  automations: SVG_ICON_USE("csg-icon-01", 18),
  plugins: SVG_ICON_USE("csg-icon-02", 18),
  mcp: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-120v-80h-40q-66 0-113-47t-47-113v-100q-33-14-56.5-41.5T160-564v-156h80v-120h80v120h320v-120h80v120h80v156q0 35-23.5 62.5T720-460v100q0 66-47 113t-113 47h-40v80h-80ZM240-564q0 25 17.5 42.5T300-504h360q25 0 42.5-17.5T720-564v-76H240v76Zm160 284h160q33 0 56.5-23.5T640-360v-64H320v64q0 33 23.5 56.5T400-280Z"/></svg>',
  brand: '<svg width="20" height="20" viewBox="0 0 400 400" fill="none" aria-hidden="true"><use href="#csg-icon-72" /></svg>',
  spark: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-80q-2-158-112-268T100-460q158-2 268-112t112-268q2 158 112 268t268 112q-158 2-268 112T480-80Z"/></svg>',
  palette: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 32.5-156t88-127Q256-817 330-848.5T488-880q80 0 151 27.5t124.5 76q53.5 48.5 85 115T880-518q0 115-70 176.5T640-280h-74q-9 0-12.5 5t-3.5 11q0 12 15 34.5t15 51.5q0 50-27.5 74T480-80Z"/></svg>',
  usage: '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2a6 6 0 1 1-4.24 1.76"/><path d="M8 5v3.5l2.2 1.3"/></svg>',
  qr: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M120-520v-320h320v320H120Zm80-80h160v-160H200v160Zm-80 480v-320h320v320H120Zm80-80h160v-160H200v160Zm320-320v-320h320v320H520Zm80-80h160v-160H600v160Zm160 480v-80h80v80h-80ZM520-360v-80h80v80h-80Zm80 80v-80h80v80h-80Zm-80 80v-80h80v80h-80Zm80 80v-80h80v80h-80Zm80-80v-80h80v80h-80Zm0-160v-80h80v80h-80Zm80 80v-80h80v80h-80Z"/></svg>',
  install: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/></svg>',
  settings: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm112-260q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Z"/></svg>',
  pin: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m640-480 80 80v80H520v240l-40 40-40-40v-240H240v-80l80-80v-280h-40v-80h400v80h-40v280Z"/></svg>',
  copy: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Z"/></svg>',
  retry: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z"/></svg>',
  trash: '<svg width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360Z"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M382-253.85L168.62-467.23q-8.31-8.31-8.5-20.88t8.5-21.27T189.69-518t21.08,8.69L382-338.15l367.23-367.23q8.31-8.31 20.88-8.5t21.27,8.5T800-684.31t-8.69,21.08L403.08-275q-9.62,9.62-21.08,9.62T360.92-275Z"/></svg>',
  mic: '<svg width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-400q-50 0-85-35t-35-85v-240q0-50 35-85t85-35q50 0 85 35t35 85v240q0 50-35 85t-85 35Zm-40 280v-123q-104-14-172-93t-68-184h80q0 83 58.5 141.5T480-320q83 0 141.5-58.5T680-520h80q0 105-68 184t-172 93v123h-80Z"/></svg>',
};

const THEMES = [
  { id: "tmobile-card", label: "T-Mobile Card", desc: "Obsidian + magenta velvet" },
  { id: "christmas", label: "Christmas", desc: "Deep pine + crimson" },
  { id: "stock-dark", label: "Stock Dark", desc: "Neutral graphite dark" },
  { id: "stock-light", label: "Stock Light", desc: "Clean daylight surface" },
  { id: "snow", label: "Snow", desc: "Frosty midnight slate" },
  { id: "darcy-pink", label: "Darcy Pink", desc: "High-chroma rose" },
];

const SETTINGS_PANES = [
  { id: "general", label: "General", desc: "Layout, startup & defaults" },
  { id: "appearance", label: "Appearance", desc: "Theme, wallpaper & glass" },
  { id: "account", label: "Account", desc: "Profile, sync & devices" },
  { id: "usage", label: "Usage & Quota", desc: "Token budgets & limits" },
  { id: "keybindings", label: "Keybindings", desc: "Keyboard shortcuts" },
  { id: "firejail", label: "Firejail", desc: "Isolated execution sandboxes" },
  { id: "mcp", label: "MCP Servers", desc: "Connected tool servers" },
];

const HSCROLL_SELECTOR =
  '#csg-composer-workspace-bar, #csg-mobile-quick-bar, #aux-side-panel [role="tablist"], #side-panel-tab-strip-scroller, .csg-mobile-qs-filters, .csg-m-qs-cats, [data-csg-hscroll="1"]';

function syncHScrollFade(el) {
  if (!el || typeof el.scrollWidth !== "number") return;
  const maxScroll = el.scrollWidth - el.clientWidth;
  if (maxScroll <= 2) {
    if (el.hasAttribute("data-scroll-left")) el.removeAttribute("data-scroll-left");
    if (el.hasAttribute("data-scroll-right")) el.removeAttribute("data-scroll-right");
    return;
  }
  const wantLeft = el.scrollLeft > 2;
  const wantRight = el.scrollLeft < maxScroll - 2;
  if (wantLeft) {
    if (!el.hasAttribute("data-scroll-left")) el.setAttribute("data-scroll-left", "1");
  } else if (el.hasAttribute("data-scroll-left")) {
    el.removeAttribute("data-scroll-left");
  }
  if (wantRight) {
    if (!el.hasAttribute("data-scroll-right")) el.setAttribute("data-scroll-right", "1");
  } else if (el.hasAttribute("data-scroll-right")) {
    el.removeAttribute("data-scroll-right");
  }
}

let _hscrollFadeRaf = 0;
function syncAllHScrollFades() {
  if (typeof document === "undefined") return;
  if (_hscrollFadeRaf) return;
  _hscrollFadeRaf = window.requestAnimationFrame(() => {
    _hscrollFadeRaf = 0;
    const list = document.querySelectorAll(HSCROLL_SELECTOR);
    const measurements = [];
    for (const el of list) {
      if (!el || typeof el.scrollWidth !== "number") continue;
      measurements.push([el, el.scrollWidth - el.clientWidth, el.scrollLeft]);
    }
    for (const [el, maxScroll, scrollLeft] of measurements) {
      if (maxScroll <= 2) {
        if (el.hasAttribute("data-scroll-left")) el.removeAttribute("data-scroll-left");
        if (el.hasAttribute("data-scroll-right")) el.removeAttribute("data-scroll-right");
        continue;
      }
      if (scrollLeft > 2) {
        if (!el.hasAttribute("data-scroll-left")) el.setAttribute("data-scroll-left", "1");
      } else if (el.hasAttribute("data-scroll-left")) {
        el.removeAttribute("data-scroll-left");
      }
      if (scrollLeft < maxScroll - 2) {
        if (!el.hasAttribute("data-scroll-right")) el.setAttribute("data-scroll-right", "1");
      } else if (el.hasAttribute("data-scroll-right")) {
        el.removeAttribute("data-scroll-right");
      }
    }
  });
}

function scrollTabIntoViewSafe(tabEl) {
  if (!tabEl || typeof tabEl.scrollIntoView !== "function") return;
  const reducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  try {
    tabEl.scrollIntoView({ inline: "center", block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
  } catch (_) {
    try {
      tabEl.scrollIntoView(false);
    } catch (__) {}
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getViewportMode() {
  if (typeof window.matchMedia === "function") {
    if (window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`).matches) return "mobile";
    if (window.matchMedia(`(max-width: ${TABLET_MAX_WIDTH}px)`).matches) return "tablet";
    return "desktop";
  }
  const w = window.innerWidth || document.documentElement.clientWidth || 1280;
  if (w <= MOBILE_MAX_WIDTH) return "mobile";
  if (w <= TABLET_MAX_WIDTH) return "tablet";
  return "desktop";
}

function getHooks() {
  return window.CSGMobileHooks || null;
}

function toast(msg) {
  if (typeof window.csgToast === "function") {
    window.csgToast(msg);
  }
}

function fuzzyScore(query, text) {
  const q = String(query || "").trim().toLowerCase();
  const t = String(text || "").toLowerCase();
  if (!q) return 1;
  if (!t) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 600 - t.length;
  const idx = t.indexOf(q);
  if (idx >= 0) return 400 - idx;
  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      qi++;
      streak++;
      score += 10 + streak * 4;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

function formatTargetShort(target) {
  if (!target) {
    return { label: "Browser", hostLabel: "Browser", jailLabel: "", mode: "browser", jail: "", host: "browser" };
  }
  const rawMode = String(target.mode || "browser").trim().toLowerCase();
  const jail = String(target.jail || "").trim();
  const rawHost = String(target.host || "").trim();
  const isBrowser = rawMode === "browser" || rawHost.toLowerCase() === "browser";
  const isLocal = !isBrowser && (rawMode === "host" || rawMode === "firejail-host" || rawHost === "local");
  const host = isBrowser ? "browser" : (isLocal ? "local" : rawHost);
  const hostLabel = isBrowser ? "Browser" : (isLocal ? "This Computer" : (host ? `SSH: ${host}` : "Browser"));
  if (rawMode === "firejail-host" || rawMode === "firejail-remote") {
    const jailLabel = jail ? `JAIL: ${jail}` : "JAIL: none";
    return { label: jailLabel, hostLabel, jailLabel, mode: rawMode, jail, host };
  }
  if (isBrowser || (!isLocal && !host)) {
    return { label: "Browser", hostLabel: "Browser", jailLabel: "", mode: "browser", jail: "", host: "browser" };
  }
  if (isLocal) {
    return { label: "Local", hostLabel: "This Computer", jailLabel: "", mode: "host", jail: "", host: "local" };
  }
  return { label: hostLabel, hostLabel, jailLabel: "", mode: "remote", jail: "", host };
}

let activeMobileSheetClose = null;

function closeActiveMobileSheet() {
  if (typeof activeMobileSheetClose === "function") {
    const fn = activeMobileSheetClose;
    activeMobileSheetClose = null;
    try { fn("programmatic"); } catch (_) {}
  }
  const leftovers = document.querySelectorAll(".csg-mobile-sheet-root:not(.is-closing)");
  for (const el of leftovers) el.remove();
}

function createSheetRoot({ full = false, id = "", ariaLabel = "Sheet", onClose = null } = {}) {
  closeActiveMobileSheet();
  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = document.createElement("div");
  root.className = full ? "csg-mobile-sheet-root csg-m-sheet-modal" : "csg-mobile-sheet-root";
  if (id) root.id = id;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", ariaLabel);
  root.tabIndex = -1;
  let closed = false;
  const close = (reason = "close") => {
    if (closed) return;
    closed = true;
    if (activeMobileSheetClose === close) activeMobileSheetClose = null;
    document.removeEventListener("keydown", onSheetKeyDown, true);
    window.CSGOverlayCoordinator?.release?.("mobile-sheet");
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const finishRemove = () => { if (root.isConnected) root.remove(); };
    if (reason === "programmatic" || reduceMotion) {
      finishRemove();
    } else {
      root.classList.add("is-closing");
      window.setTimeout(finishRemove, full ? 165 : 210);
    }
    if (typeof onClose === "function") {
      try { onClose(reason); } catch (_) {}
    }
    if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
      try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
    }
  };
  activeMobileSheetClose = close;
  window.CSGOverlayCoordinator?.claim?.("mobile-sheet", () => close("coordinator"));
  const onSheetKeyDown = (ev) => {
    if (!root.isConnected) {
      document.removeEventListener("keydown", onSheetKeyDown, true);
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      close("escape");
      return;
    }
    if (ev.key === "Tab") {
      const focusables = Array.from(
        root.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el && !el.hidden && el.getBoundingClientRect().width > 0);
      if (!focusables.length) {
        ev.preventDefault();
        root.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey) {
        if (document.activeElement === first || !root.contains(document.activeElement)) {
          ev.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !root.contains(document.activeElement)) {
        ev.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener("keydown", onSheetKeyDown, true);
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close("backdrop");
  });
  const panel = document.createElement("div");
  panel.className = full ? "csg-mobile-sheet-panel csg-m-full" : "csg-mobile-sheet-panel";
  if (!full) {
    let sheetDragActive = false;
    let sheetTouchId = null;
    let sheetStartY = 0;
    let sheetStartTime = 0;
    let sheetLastDelta = 0;
    let sheetRaf = 0;
    const cancelSheetRaf = () => {
      if (sheetRaf) {
        window.cancelAnimationFrame(sheetRaf);
        sheetRaf = 0;
      }
    };
    const clearSheetDrag = () => {
      cancelSheetRaf();
      sheetDragActive = false;
      sheetTouchId = null;
      sheetLastDelta = 0;
      panel.style.removeProperty("transition");
      panel.style.removeProperty("transform");
    };
    panel.addEventListener("touchstart", (ev) => {
      if (closed || !ev.touches?.length) return;
      if (!panel.querySelector(".csg-m-aux-handle-bar")) return;
      if (ev.target?.closest?.("button, a, input, select, textarea")) return;
      if (!ev.target?.closest?.(".csg-m-aux-handle-bar, .csg-m-sheet-head")) return;
      const touch = ev.touches[0];
      sheetDragActive = true;
      sheetTouchId = touch.identifier;
      sheetStartY = touch.clientY;
      sheetStartTime = Date.now();
      sheetLastDelta = 0;
      panel.style.setProperty("transition", "none", "important");
    }, { passive: true });
    panel.addEventListener("touchmove", (ev) => {
      if (!sheetDragActive || !ev.touches?.length) return;
      const touch = sheetTouchId === null
        ? ev.touches[0]
        : Array.from(ev.touches).find((t) => t.identifier === sheetTouchId);
      if (!touch) return;
      const dy = Math.max(0, touch.clientY - sheetStartY);
      sheetLastDelta = dy;
      if (!sheetRaf) {
        sheetRaf = window.requestAnimationFrame(() => {
          sheetRaf = 0;
          if (!sheetDragActive) return;
          panel.style.setProperty("transform", `translate3d(0, ${sheetLastDelta}px, 0)`, "important");
        });
      }
    }, { passive: true });
    const endSheetDrag = (ev) => {
      if (!sheetDragActive) return;
      const isCancel = Boolean(ev && ev.type === "touchcancel");
      const delta = sheetLastDelta;
      const elapsed = Math.max(1, Date.now() - sheetStartTime);
      const velocity = delta / elapsed;
      clearSheetDrag();
      if (!isCancel && (delta > 100 || velocity > 0.55)) {
        close("swipe");
      }
    };
    panel.addEventListener("touchend", endSheetDrag, { passive: true });
    panel.addEventListener("touchcancel", endSheetDrag, { passive: true });
  }
  root.appendChild(panel);
  document.body.appendChild(root);
  queueMicrotask(() => {
    if (!root.isConnected || root.contains(document.activeElement)) return;
    const first = root.querySelector('input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])') || root;
    if (first && typeof first.focus === "function") {
      try { first.focus({ preventScroll: true }); } catch (_) { first.focus(); }
    }
  });
  return { root, panel, close };
}

function initMobileResponsive() {
  if (window.__csgMobileResponsiveInit) return;
  window.__csgMobileResponsiveInit = true;

  const html = document.documentElement;
  const body = document.body;
  let activeDockTab = "chats";
  let currentAuxKind = "";

  let lastViewportMode = "";
  const syncViewportAttr = () => {
    const mode = getViewportMode();
    const prevMode = lastViewportMode;
    lastViewportMode = mode;
    html.setAttribute("data-csg-viewport", mode);
    if (mode === "tablet" && prevMode !== "tablet" && body.dataset.sidebarOpen !== "true") {
      if (window.CSGSidebarController && typeof window.CSGSidebarController.setCollapsed === "function") {
        window.CSGSidebarController.setCollapsed(true, { persist: false, notify: false });
      } else {
        body.dataset.sidebarCollapsed = "true";
        html.setAttribute("data-sidebar-collapsed", "true");
      }
    }
    if (mode !== "mobile") {
      closeActiveMobileSheet();
      html.removeAttribute("data-csg-vkb-open");
      html.style.setProperty("--csg-vkb-inset", "0px");
    }
    syncBackdrop();
  };

  /* 1. Scrim Backdrop */
  const backdrop = document.createElement("div");
  backdrop.id = "csg-mobile-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  body.appendChild(backdrop);

  let lastSidebarOpen = false;
  const closeOrphanedSidebarPopovers = () => {
    const acctMenu = document.getElementById("agy-account-menu");
    if (acctMenu && !acctMenu.hidden) {
      acctMenu.hidden = true;
      const acctBtn = document.getElementById("sidebar-account-footer-button") || document.getElementById("agy-sidebar-profile-bar");
      if (acctBtn) acctBtn.setAttribute("aria-expanded", "false");
    }
    const projDlg = document.querySelector('[data-testid="project-folder-selection-step"]');
    if (projDlg && projDlg.style.display === "block") {
      projDlg.style.display = "none";
    }
    const openPopovers = document.querySelectorAll('.csg-popover-menu[data-popover-key="create-project"], .csg-popover-menu[data-popover-key="ssh-target"], .csg-popover-menu[data-popover-key="jail-target"]');
    for (const pop of openPopovers) pop.remove();
  };

  const syncBackdrop = () => {
    const mode = getViewportMode();
    const sidebarOpen = body.dataset.sidebarOpen === "true" || (mode === "tablet" && body.dataset.sidebarCollapsed === "false");
    const auxOpen = mode === "mobile" && body.dataset.auxOpen === "true";
    backdrop.setAttribute("data-visible", sidebarOpen || auxOpen ? "1" : "0");
    const drawerBtn = document.querySelector('#csg-mobile-topbar [data-m-drawer="1"]');
    if (drawerBtn) {
      drawerBtn.setAttribute("aria-expanded", sidebarOpen ? "true" : "false");
      drawerBtn.setAttribute("aria-label", sidebarOpen ? "Close menu" : "Open menu");
    }
    if (lastSidebarOpen && !sidebarOpen && (mode === "mobile" || mode === "tablet")) {
      closeOrphanedSidebarPopovers();
    }
    lastSidebarOpen = sidebarOpen;
  };

  backdrop.addEventListener("click", () => {
    const hooks = getHooks();
    if (body.dataset.sidebarOpen === "true" || (getViewportMode() === "tablet" && body.dataset.sidebarCollapsed === "false")) {
      if (hooks) hooks.closeSidebar();
      else {
        body.dataset.sidebarOpen = "false";
        body.dataset.sidebarCollapsed = "true";
      }
    }
    if (getViewportMode() === "mobile" && body.dataset.auxOpen === "true") {
      if (hooks) hooks.closeAux();
      else body.dataset.auxOpen = "false";
      setActiveDock("chats");
    }
    syncBackdrop();
  });

  /* 2. Mobile Top Bar */
  const topbar = document.createElement("header");
  topbar.id = "csg-mobile-topbar";
  topbar.setAttribute("aria-label", "Mobile navigation bar");
  topbar.innerHTML =
    `<button type="button" class="csg-m-icon-btn" data-m-drawer="1" aria-expanded="false" aria-label="Open menu">${M_ICONS.menu}</button>` +
    `<button type="button" class="csg-m-title-pill" data-m-switcher="1" aria-label="Open quick switcher">` +
    `<span class="csg-m-title-brand">${M_ICONS.brand}</span>` +
    `<span class="csg-m-title-text" data-m-title="1">Darkmatter</span>` +
    `</button>` +
    `<button type="button" class="csg-m-target-chip" data-m-target="1" data-mode="browser" aria-label="Switch execution target">` +
    `<span class="csg-m-target-chip-inner"><span class="csg-m-target-label" data-m-target-label="1">Browser</span></span>` +
    `</button>` +
    `<button type="button" class="csg-m-icon-btn" data-m-new="1" aria-label="New conversation">${M_ICONS.plus}</button>`;
  body.appendChild(topbar);

  const titleEl = topbar.querySelector('[data-m-title="1"]');
  const targetBtn = topbar.querySelector('[data-m-target="1"]');
  const targetLblEl = topbar.querySelector('[data-m-target-label="1"]');

  const syncSidebarNavCurrent = () => {
    const dest = body.dataset.csgDestination || "";
    const newConvBtn = document.getElementById("new-conversation-button");
    const mcpBtn = document.getElementById("mcp-button");
    const pluginsBtn = document.getElementById("plugins-button");
    const autoBtn = document.getElementById("automations-button");
    const activeId =
      dest === "MCP" || dest === "McpHub"
        ? "mcp-button"
        : dest === "Plugins"
          ? "plugins-button"
          : dest === "Automations"
            ? "automations-button"
            : dest === "NewRun"
              ? "new-conversation-button"
              : "";
    if (!activeId) return;
    for (const btn of [newConvBtn, mcpBtn, pluginsBtn, autoBtn]) {
      if (!btn) continue;
      if (btn.id === activeId) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
  };

  const syncTitleAndTarget = () => {
    const activeTab = document.querySelector('#agy-browser-tabstrip .agy-tab[data-active="1"] .agy-tab-title');
    const breadcrumb = document.querySelector('#titlebar-service-announcement-slot [data-testid="breadcrumb-segment"]');
    const dest = body.dataset.csgDestination || "";
    const isNewRun = dest === "NewRun";
    const isMcp = dest === "MCP" || dest === "McpHub";
    const isPlugins = dest === "Plugins";
    const isAutomations = dest === "Automations";
    const nextTitle = isMcp
      ? "MCP Hub"
      : (isPlugins
        ? "Plugins"
        : (isAutomations
          ? "Automations"
          : (isNewRun
            ? "Darkmatter"
            : (activeTab?.textContent?.trim() || breadcrumb?.textContent?.trim() || "Darkmatter"))));
    if (titleEl) titleEl.textContent = nextTitle;

    const hooks = getHooks();
    const rawTarget = hooks && typeof hooks.getExecutionTarget === "function"
      ? hooks.getExecutionTarget()
      : { mode: "browser", host: "browser", jail: "" };
    const info = formatTargetShort(rawTarget);
    if (targetBtn) targetBtn.setAttribute("data-mode", info.mode);
    if (targetLblEl) targetLblEl.textContent = info.label;

    const quickTargetLbl = quickBar?.querySelector('[data-m-qtarget-label="1"]');
    if (quickTargetLbl) quickTargetLbl.textContent = info.hostLabel === "This Computer" ? "Local" : info.hostLabel;
    const quickJailChip = quickBar?.querySelector('[data-qact="jail"]');
    const quickJailLbl = quickBar?.querySelector('[data-m-qjail-label="1"]');
    if (quickJailChip) {
      if (info.jail) {
        quickJailChip.hidden = false;
        quickJailChip.style.display = "";
        if (quickJailLbl) quickJailLbl.textContent = info.jailLabel;
      } else {
        quickJailChip.hidden = true;
        quickJailChip.style.display = "none";
      }
    }

    const auxTargetLbl = auxChrome?.querySelector('[data-m-aux-target-label="1"]');
    if (auxTargetLbl) auxTargetLbl.textContent = info.label;
  };

  topbar.querySelector('[data-m-drawer="1"]')?.addEventListener("click", () => {
    const hooks = getHooks();
    const opening = body.dataset.sidebarOpen !== "true";
    if (opening) {
      closeActiveMobileSheet();
      window.CSGOverlayCoordinator?.closeAll?.();
      if (getViewportMode() === "mobile" && body.dataset.auxOpen === "true") {
        if (hooks) hooks.closeAux();
        else body.dataset.auxOpen = "false";
        setActiveDock("chats");
      }
    }
    if (hooks) hooks.toggleSidebar();
    else {
      body.dataset.sidebarOpen = opening ? "true" : "false";
      body.dataset.sidebarCollapsed = opening ? "false" : "true";
    }
    syncBackdrop();
  });

  topbar.querySelector('[data-m-new="1"]')?.addEventListener("click", () => {
    closeActiveMobileSheet();
    window.CSGOverlayCoordinator?.closeAll?.();
    const hooks = getHooks();
    if (hooks) {
      hooks.closeAux();
      hooks.closeSidebar();
      hooks.newConversation();
    } else {
      document.getElementById("new-conversation-button")?.click();
    }
    setActiveDock("chats");
    syncBackdrop();
  });

  const titlePill = topbar.querySelector('[data-m-switcher="1"]');
  let titleSwipeStartX = 0;
  let titleSwipeTouchId = null;
  let titleSwipeMovedUntil = 0;
  titlePill?.addEventListener("touchstart", (ev) => {
    if (!ev.touches || !ev.touches.length) return;
    titleSwipeStartX = ev.touches[0].clientX;
    titleSwipeTouchId = ev.touches[0].identifier;
  }, { passive: true });
  titlePill?.addEventListener("touchcancel", () => {
    titleSwipeTouchId = null;
  }, { passive: true });
  titlePill?.addEventListener("touchend", (ev) => {
    if (!ev.changedTouches || !ev.changedTouches.length) return;
    const touch = titleSwipeTouchId === null
      ? ev.changedTouches[0]
      : Array.from(ev.changedTouches).find((t) => t.identifier === titleSwipeTouchId);
    titleSwipeTouchId = null;
    if (!touch) return;
    const dx = touch.clientX - titleSwipeStartX;
    if (Math.abs(dx) > 42) {
      // Only suppress a synthetic click emitted immediately after this swipe,
      // never swallow a subsequent real tap.
      titleSwipeMovedUntil = Date.now() + 80;
      const hooks = getHooks();
      if (hooks && hooks.cyclePinnedTab(dx < 0 ? 1 : -1)) {
        syncTitleAndTarget();
      } else {
        toast("No pinned tabs to cycle");
      }
    }
  }, { passive: true });
  titlePill?.addEventListener("click", () => {
    if (Date.now() < titleSwipeMovedUntil) {
      titleSwipeMovedUntil = 0;
      return;
    }
    titleSwipeMovedUntil = 0;
    openQuickSwitcher();
  });

  targetBtn?.addEventListener("click", () => openTargetSwitcherSheet());

  /* 3. 5-Tab Frosted Bottom Navigation Dock */
  const dock = document.createElement("nav");
  dock.id = "csg-mobile-dock";
  dock.setAttribute("role", "tablist");
  dock.setAttribute("aria-label", "Primary navigation");
  const dockTabs = [
    { id: "chats", label: "Chats", icon: M_ICONS.chat },
    { id: "swarm", label: "Swarm", icon: M_ICONS.swarm },
    { id: "files", label: "Files", icon: M_ICONS.files },
    { id: "terminal", label: "Terminal", icon: M_ICONS.terminal },
    { id: "more", label: "More", icon: M_ICONS.more },
  ];
  dock.innerHTML = dockTabs
    .map(
      (t) =>
        `<button type="button" role="tab" class="csg-m-dock-btn" data-m-dock-tab="${t.id}" aria-selected="${t.id === "chats" ? "true" : "false"}" data-active="${t.id === "chats" ? "1" : "0"}">` +
        `${t.icon}<span>${t.label}</span></button>`
    )
    .join("");
  body.appendChild(dock);

  const setActiveDock = (tabId) => {
    activeDockTab = tabId;
    for (const btn of dock.querySelectorAll("[data-m-dock-tab]")) {
      const match = btn.getAttribute("data-m-dock-tab") === tabId;
      btn.setAttribute("aria-selected", match ? "true" : "false");
      btn.setAttribute("data-active", match ? "1" : "0");
    }
  };

  const openFirejailSafe = () => {
    const hooks = getHooks();
    if (hooks && typeof hooks.openFirejailManager === "function") {
      try {
        const res = hooks.openFirejailManager();
        if (res && typeof res.catch === "function") {
          res.catch(() => {
            if (typeof hooks.openSettings === "function") hooks.openSettings("firejail");
          });
        }
        return;
      } catch (_) {}
    }
    if (window.CSGRemoteSurface && typeof window.CSGRemoteSurface.openFirejailManager === "function") {
      try {
        window.CSGRemoteSurface.openFirejailManager();
        return;
      } catch (_) {}
    }
    if (hooks && typeof hooks.openSettings === "function") {
      try {
        hooks.openSettings("firejail");
        return;
      } catch (_) {}
    }
    toast("Firejail manager unavailable");
  };

  const openMcpHubSafe = (slug = "") => {
    const hooks = getHooks();
    if (hooks && typeof hooks.closeSidebar === "function") hooks.closeSidebar();
    else body.dataset.sidebarOpen = "false";
    if (hooks && typeof hooks.closeAux === "function") hooks.closeAux();
    else body.dataset.auxOpen = "false";
    const mcpBtn = document.getElementById("mcp-button");
    if (mcpBtn) {
      mcpBtn.setAttribute("aria-current", "page");
      document.getElementById("plugins-button")?.removeAttribute("aria-current");
      document.getElementById("automations-button")?.removeAttribute("aria-current");
    }
    body.dataset.csgDestination = "McpHub";
    if (!slug && mcpBtn) {
      mcpBtn.click();
    } else {
      window.dispatchEvent(new CustomEvent("csg:open-mcp", { detail: { source: "mobile", slug } }));
    }
    setActiveDock("more");
    syncTitleAndTarget();
    syncBackdrop();
  };

  const hideOverlayViewsAndReturnHome = () => {
    const pluginsView = document.getElementById("csg-plugins-view");
    const mcpView = document.getElementById("csg-mcp-view");
    const autoView = document.getElementById("csg-automations-view");
    const isVisible = (el) => Boolean(el && !el.classList.contains("hidden") && el.style.display !== "none");
    const wasOverlay =
      isVisible(pluginsView) ||
      isVisible(mcpView) ||
      isVisible(autoView) ||
      body.dataset.csgDestination === "Plugins" ||
      body.dataset.csgDestination === "MCP" ||
      body.dataset.csgDestination === "McpHub" ||
      body.dataset.csgDestination === "Automations";
    if (pluginsView) {
      pluginsView.classList.add("hidden");
      pluginsView.style.display = "none";
      pluginsView.setAttribute("aria-hidden", "true");
    }
    if (mcpView) {
      mcpView.classList.add("hidden");
      mcpView.style.display = "none";
      mcpView.setAttribute("aria-hidden", "true");
    }
    if (autoView) {
      autoView.classList.add("hidden");
      autoView.style.display = "none";
      autoView.setAttribute("aria-hidden", "true");
    }
    const clearNavActive = (el) => {
      if (!el) return;
      el.removeAttribute("aria-current");
      el.classList.remove("bg-sidebar-secondary");
      el.classList.add("bg-transparent");
    };
    if (!wasOverlay) return;
    const homeScroll = document.getElementById("home-scroll");
    const chatSlot = document.getElementById("csg-slot-chat");
    const composerSlot = document.getElementById("csg-slot-composer");
    const hasLiveChat = Boolean(chatSlot && chatSlot.querySelector(".csg-live-chat-thread"));
    const showEl = (el) => {
      if (!el) return;
      el.hidden = false;
      el.removeAttribute("hidden");
      el.classList.remove("hidden");
      el.removeAttribute("aria-hidden");
      if (el.style.display === "none") el.style.display = "";
    };
    const hideEl = (el) => {
      if (!el) return;
      el.classList.add("hidden");
      el.style.display = "none";
      el.setAttribute("aria-hidden", "true");
    };
    showEl(composerSlot);
    if (hasLiveChat) {
      hideEl(homeScroll);
      showEl(chatSlot);
      body.dataset.csgDestination = "Conversation";
    } else {
      hideEl(chatSlot);
      showEl(homeScroll);
      body.dataset.csgDestination = "NewRun";
    }
    clearNavActive(document.getElementById("plugins-button"));
    clearNavActive(document.getElementById("mcp-button"));
    clearNavActive(document.getElementById("automations-button"));
  };

  const resolveDockForAuxKind = (kind) => {
    const k = String(kind || "").trim().toLowerCase();
    if (k === "swarm" || k === "overview") return "swarm";
    if (k === "files" || k === "review") return "files";
    if (k === "terminal") return "terminal";
    if (k === "plugins") return "more";
    return "chats";
  };

  const resolveRestingDockTab = () => {
    const dest = body.dataset.csgDestination || "";
    if (dest === "MCP" || dest === "McpHub" || dest === "Plugins" || dest === "Automations") {
      return "more";
    }
    if (body.dataset.auxOpen === "true") {
      return resolveDockForAuxKind(currentAuxKind);
    }
    return "chats";
  };

  dock.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-m-dock-tab]");
    if (!btn) return;
    const tabId = btn.getAttribute("data-m-dock-tab");
    const hooks = getHooks();
    if (tabId === "chats") {
      closeActiveMobileSheet();
      window.CSGOverlayCoordinator?.closeAll?.();
      hideOverlayViewsAndReturnHome();
      if (hooks) {
        hooks.closeAux();
        hooks.closeSidebar();
      } else {
        body.dataset.auxOpen = "false";
        body.dataset.sidebarOpen = "false";
      }
      setActiveDock("chats");
      syncTitleAndTarget();
      syncBackdrop();
      return;
    }
    if (tabId === "swarm") {
      closeActiveMobileSheet();
      window.CSGOverlayCoordinator?.closeAll?.();
      if (body.dataset.sidebarOpen === "true") {
        if (hooks) hooks.closeSidebar();
        else body.dataset.sidebarOpen = "false";
      }
      const alreadySwarmOpen =
        body.dataset.auxOpen === "true" &&
        currentAuxKind === "Swarm" &&
        Boolean(document.querySelector('[data-csg-swarm-host="1"]'));
      currentAuxKind = "Swarm";
      if (!alreadySwarmOpen) {
        if (hooks) hooks.openAuxTab("Swarm", "Swarm");
        else body.dataset.auxOpen = "true";
      }
      syncAuxChrome("Swarm");
      setActiveDock("swarm");
      syncBackdrop();
      return;
    }
    if (tabId === "files") {
      closeActiveMobileSheet();
      window.CSGOverlayCoordinator?.closeAll?.();
      if (body.dataset.sidebarOpen === "true") {
        if (hooks) hooks.closeSidebar();
        else body.dataset.sidebarOpen = "false";
      }
      currentAuxKind = "Files";
      if (hooks) hooks.openAuxTab("Files", "Files");
      else body.dataset.auxOpen = "true";
      syncAuxChrome("Files");
      setActiveDock("files");
      syncBackdrop();
      return;
    }
    if (tabId === "terminal") {
      closeActiveMobileSheet();
      window.CSGOverlayCoordinator?.closeAll?.();
      if (body.dataset.sidebarOpen === "true") {
        if (hooks) hooks.closeSidebar();
        else body.dataset.sidebarOpen = "false";
      }
      currentAuxKind = "Terminal";
      if (hooks) hooks.openAuxTab("Terminal", "Terminal");
      else body.dataset.auxOpen = "true";
      syncAuxChrome("Terminal");
      setActiveDock("terminal");
      syncBackdrop();
      return;
    }
    if (tabId === "more") {
      if (document.getElementById("csg-mobile-more-sheet")) {
        closeActiveMobileSheet();
        setActiveDock(resolveRestingDockTab());
        syncBackdrop();
        return;
      }
      if (body.dataset.sidebarOpen === "true") {
        if (hooks) hooks.closeSidebar();
        else body.dataset.sidebarOpen = "false";
      }
      setActiveDock("more");
      openMoreActionSheet();
    }
  });

  /* 4. Draggable Aux Bottom Sheet Chrome */
  const auxPanel = document.getElementById("aux-side-panel");
  const auxWrap = document.getElementById("aux-side-panel-wrap");
  const auxChrome = document.createElement("div");
  auxChrome.id = "csg-mobile-aux-chrome";
  auxChrome.innerHTML =
    `<div id="csg-mobile-aux-header" class="csg-m-aux-header-wrap">` +
    `<div class="csg-m-aux-handle-bar" id="csg-mobile-aux-handle" aria-label="Drag to close panel"><span class="csg-m-aux-handle-pill"></span></div>` +
    `<div class="csg-m-aux-header">` +
    `<span class="csg-m-aux-title" data-m-aux-title="1">Side Panel</span>` +
    `<div class="csg-m-aux-actions" data-m-aux-actions="1"></div>` +
    `<button type="button" id="csg-mobile-aux-close" class="csg-m-icon-btn" data-m-aux-close="1" data-testid="mobile-aux-close" aria-label="Close panel">${M_ICONS.close}</button>` +
    `</div>` +
    `</div>`;
  if (auxPanel) {
    auxPanel.insertBefore(auxChrome, auxPanel.firstChild);
  }

  const AUX_TITLE_LABELS = Object.freeze({
    SideQuestion: "Side Question",
    Tasks: "Background Tasks",
    Launcher: "Overview",
  });

  const syncAuxChrome = (kind) => {
    const k = kind || currentAuxKind || "Overview";
    body.dataset.mAuxKind = k;
    const tEl = auxChrome.querySelector('[data-m-aux-title="1"]');
    const actEl = auxChrome.querySelector('[data-m-aux-actions="1"]');
    if (tEl) tEl.textContent = AUX_TITLE_LABELS[k] || k;
    if (!actEl) return;
    const hooks = getHooks();
    const usageOpen = document.getElementById("agy-sidebar-usage-section")?.getAttribute("data-open") === "true";
    const usageBtnHtml =
      `<button type="button" id="csg-mobile-aux-usage-btn" class="csg-m-aux-pill-btn csg-m-aux-icon-pill" data-m-aux-usage="1" data-active="${usageOpen ? "1" : "0"}" aria-pressed="${usageOpen ? "true" : "false"}" aria-label="Toggle Usage">${M_ICONS.usage}</button>`;
    if (k === "Swarm" || k === "Overview") {
      actEl.innerHTML =
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Swarm" data-active="${k === "Swarm" ? "1" : "0"}">Swarm</button>` +
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Overview" data-active="${k === "Overview" ? "1" : "0"}">Overview</button>` +
        (k === "Overview" ? usageBtnHtml : "");
    } else if (k === "Files" || k === "Review") {
      actEl.innerHTML =
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Overview" data-active="0">Overview</button>` +
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Files" data-active="${k === "Files" ? "1" : "0"}">Files</button>` +
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Review" data-active="${k === "Review" ? "1" : "0"}">Diff</button>`;
    } else if (k === "Terminal") {
      const info = formatTargetShort(hooks?.getExecutionTarget?.());
      actEl.innerHTML =
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Overview" data-active="0">Overview</button>` +
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-target="1">${M_ICONS.shield}<span data-m-aux-target-label="1">${escapeHtml(info.label)}</span></button>`;
    } else if (k === "Hotbox") {
      actEl.innerHTML =
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Swarm" data-active="0">Swarm</button>` +
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Overview" data-active="0">Overview</button>`;
    } else {
      actEl.innerHTML =
        `<button type="button" class="csg-m-aux-pill-btn" data-m-aux-switch="Overview" data-active="0">Overview</button>`;
    }
  };

  auxChrome.addEventListener("click", (ev) => {
    const closeBtn = ev.target.closest('[data-m-aux-close="1"]');
    if (closeBtn) {
      const hooks = getHooks();
      if (hooks) hooks.closeAux();
      else body.dataset.auxOpen = "false";
      setActiveDock("chats");
      syncBackdrop();
      return;
    }
    const usageBtn = ev.target.closest('[data-m-aux-usage="1"]');
    if (usageBtn) {
      const nextOpen = typeof window.csgToggleUsagePopover === "function"
        ? Boolean(window.csgToggleUsagePopover(usageBtn))
        : false;
      usageBtn.setAttribute("data-active", nextOpen ? "1" : "0");
      usageBtn.setAttribute("aria-pressed", nextOpen ? "true" : "false");
      return;
    }
    const switchBtn = ev.target.closest("[data-m-aux-switch]");
    if (switchBtn) {
      const nextKind = switchBtn.getAttribute("data-m-aux-switch");
      if (nextKind === currentAuxKind && body.dataset.auxOpen === "true") {
        syncAuxChrome(nextKind);
        return;
      }
      currentAuxKind = nextKind;
      getHooks()?.openAuxTab(nextKind, nextKind);
      syncAuxChrome(nextKind);
      return;
    }
    if (ev.target.closest('[data-m-aux-target="1"]')) {
      openTargetSwitcherSheet();
    }
  });

  // Swipe-down drag on Aux Bottom Sheet handle
  if (auxWrap) {
    let dragStartY = 0;
    let dragStartTime = 0;
    let dragTouchId = null;
    let dragging = false;
    let lastDelta = 0;

    auxChrome.addEventListener("touchstart", (ev) => {
      if (getViewportMode() !== "mobile" || !ev.touches?.length) return;
      if (ev.target.closest("button")) return;
      dragging = true;
      dragTouchId = ev.touches[0].identifier;
      dragStartY = ev.touches[0].clientY;
      dragStartTime = Date.now();
      lastDelta = 0;
      auxWrap.classList.add("csg-dragging");
    }, { passive: true });

    auxChrome.addEventListener("touchmove", (ev) => {
      if (!dragging || !ev.touches?.length) return;
      const touch = dragTouchId === null
        ? ev.touches[0]
        : Array.from(ev.touches).find((t) => t.identifier === dragTouchId);
      if (!touch) return;
      const dy = Math.max(0, touch.clientY - dragStartY);
      lastDelta = dy;
      auxWrap.style.setProperty("transform", `translate3d(0, ${dy}px, 0)`, "important");
    }, { passive: true });

    const endDrag = (ev) => {
      if (!dragging) return;
      const isCancel = ev && ev.type === "touchcancel";
      dragging = false;
      dragTouchId = null;
      auxWrap.classList.remove("csg-dragging");
      const elapsed = Math.max(1, Date.now() - dragStartTime);
      const velocity = lastDelta / elapsed;
      auxWrap.style.removeProperty("transform");
      if (!isCancel && (lastDelta > 110 || velocity > 0.55)) {
        const hooks = getHooks();
        if (hooks) hooks.closeAux();
        else body.dataset.auxOpen = "false";
        setActiveDock("chats");
        syncBackdrop();
      }
    };
    auxChrome.addEventListener("touchend", endDrag, { passive: true });
    auxChrome.addEventListener("touchcancel", endDrag, { passive: true });
  }

  /* 5. Composer Quick Action Bar (adopt SSR bar when present to avoid mobile CLS) */
  let quickBar = document.getElementById("csg-mobile-quick-bar");
  if (!quickBar) {
    quickBar = document.createElement("div");
    quickBar.id = "csg-mobile-quick-bar";
    quickBar.setAttribute("aria-label", "Quick actions");
    quickBar.innerHTML =
      `<button type="button" class="csg-m-qchip" data-accent="1" data-qact="swarm">/swarm</button>` +
      `<button type="button" class="csg-m-qchip" data-qact="plan">/plan</button>` +
      `<button type="button" class="csg-m-qchip" data-qact="files">@files</button>` +
      `<button type="button" class="csg-m-qchip" data-qact="model">Model</button>` +
      `<button type="button" class="csg-m-qchip" data-qact="jail" data-jail-chip="1" hidden style="display:none;"><span data-m-qjail-label="1">JAIL: none</span></button>` +
      `<button type="button" class="csg-m-qchip" data-qact="target"><span data-m-qtarget-label="1">Browser</span></button>` +
      `<button type="button" class="csg-m-qchip" data-qact="attach">Attach</button>` +
      `<button type="button" class="csg-m-qchip" data-qact="voice">Voice</button>`;

    const composerWrap = document.querySelector("#csg-slot-composer .csg-composer-wrap");
    const inputBox = document.getElementById("antigravity.agentSidePanelInputBox");
    if (composerWrap && inputBox) {
      composerWrap.insertBefore(quickBar, inputBox);
    }
  }

  const setComposerPromptText = (promptEl, nextText) => {
    promptEl.textContent = nextText;
    promptEl.dispatchEvent(new Event("input", { bubbles: true }));
    promptEl.focus();
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(promptEl);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
  };

  const insertIntoComposer = (snippet) => {
    const promptEl = document.getElementById("csg-shell-prompt");
    if (!promptEl) return;
    const cur = promptEl.textContent || "";
    const sep = cur && !cur.endsWith(" ") ? " " : "";
    setComposerPromptText(promptEl, cur + sep + snippet);
  };

  const toggleSlashCommandInComposer = (cmd) => {
    const promptEl = document.getElementById("csg-shell-prompt");
    if (!promptEl) return false;
    const cur = promptEl.textContent || "";
    const trimmed = cur.trim();
    const escaped = cmd.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const trailingRe = new RegExp(`(?:^|\\s)${escaped}\\s*$`);
    const leadingRe = new RegExp(`^${escaped}(?:\\s+|$)`);
    if (trimmed === cmd || trailingRe.test(cur)) {
      const next = cur.replace(trailingRe, "").replace(/\s+$/, "");
      setComposerPromptText(promptEl, next);
      return false;
    }
    if (leadingRe.test(trimmed)) {
      const next = trimmed.replace(leadingRe, "");
      setComposerPromptText(promptEl, next);
      return false;
    }
    const sep = cur && !cur.endsWith(" ") ? " " : "";
    setComposerPromptText(promptEl, cur + sep + cmd + " ");
    return true;
  };

  const syncQuickPillStates = () => {
    const promptEl = document.getElementById("csg-shell-prompt");
    const txt = (promptEl?.textContent || "").trim();
    const swarmChip = quickBar.querySelector('[data-qact="swarm"]');
    const planChip = quickBar.querySelector('[data-qact="plan"]');
    const filesChip = quickBar.querySelector('[data-qact="files"]');
    const voiceChip = quickBar.querySelector('[data-qact="voice"]');
    const hasSwarm = /(?:^|\s)\/swarm(?:\s|$)/.test(txt);
    const hasPlan = /(?:^|\s)\/plan(?:\s|$)/.test(txt);
    const mentionOpen = window.csgComposerPalette?.mode === "mention";
    const micBtn = document.getElementById("csg-shell-mic");
    const voiceOn = Boolean(micBtn && (micBtn.getAttribute("aria-pressed") === "true" || micBtn.dataset.recording === "true"));
    if (swarmChip) {
      swarmChip.setAttribute("aria-pressed", hasSwarm ? "true" : "false");
      swarmChip.setAttribute("data-active", hasSwarm ? "1" : "0");
    }
    if (planChip) {
      planChip.setAttribute("aria-pressed", hasPlan ? "true" : "false");
      planChip.setAttribute("data-active", hasPlan ? "1" : "0");
    }
    if (filesChip) {
      filesChip.setAttribute("aria-pressed", mentionOpen ? "true" : "false");
      filesChip.setAttribute("data-active", mentionOpen ? "1" : "0");
    }
    if (voiceChip) {
      voiceChip.setAttribute("aria-pressed", voiceOn ? "true" : "false");
      voiceChip.setAttribute("data-active", voiceOn ? "1" : "0");
    }
  };

  document.getElementById("csg-shell-prompt")?.addEventListener("input", syncQuickPillStates);

  quickBar.addEventListener("click", (ev) => {
    const chip = ev.target.closest("[data-qact]");
    if (!chip) return;
    // Stop propagation so document outside-click handlers in composer.js do not immediately
    // dismiss popovers (Attach, @files, Model) opened synchronously by this quick pill.
    ev.stopPropagation();
    const act = chip.getAttribute("data-qact");
    const hooks = getHooks();
    if (act === "swarm") {
      toggleSlashCommandInComposer("/swarm");
      syncQuickPillStates();
    } else if (act === "plan") {
      toggleSlashCommandInComposer("/plan");
      syncQuickPillStates();
    } else if (act === "files") {
      const pal = window.csgComposerPalette;
      const promptEl = document.getElementById("csg-shell-prompt");
      if (pal && pal.mode === "mention") {
        pal.close?.();
        if (promptEl && /(?:^|\s)@$/.test(promptEl.textContent || "")) {
          setComposerPromptText(promptEl, (promptEl.textContent || "").replace(/(?:^|\s)@$/, ""));
        }
      } else {
        if (!promptEl || !/(?:^|\s)@$/.test(promptEl.textContent || "")) {
          insertIntoComposer("@");
        }
        pal?.openMentions?.("");
      }
      syncQuickPillStates();
    } else if (act === "model") {
      if (hooks) hooks.openModelPicker(chip);
      else document.querySelector('[data-testid="model-selector-trigger"]')?.click();
    } else if (act === "target" || act === "jail") {
      if (document.getElementById("csg-mobile-target-sheet")) {
        closeActiveMobileSheet();
      } else {
        openTargetSwitcherSheet();
      }
    } else if (act === "attach") {
      document.querySelector('[data-testid="add-context-button"]')?.click();
    } else if (act === "voice") {
      document.getElementById("csg-shell-mic")?.click();
      window.setTimeout(syncQuickPillStates, 30);
    }
  });

  /* 6. Edge-Swipe Gesture to Open/Close Sidebar Drawer */
  let edgeStartX = 0;
  let edgeStartY = 0;
  let edgeTouchId = null;
  let edgeTracking = false;
  let edgeOpening = false;
  let edgeAxis = "";
  let edgeLastDx = 0;
  let edgeRaf = 0;
  let edgeDrawerW = 0;

  const getSidebarWrap = () => document.getElementById("sidebar-pane-wrap");
  const clearEdgeDrag = () => {
    if (edgeRaf) {
      window.cancelAnimationFrame(edgeRaf);
      edgeRaf = 0;
    }
    const sb = getSidebarWrap();
    if (sb) {
      sb.classList.remove("csg-dragging");
      sb.style.removeProperty("transform");
      sb.style.removeProperty("visibility");
    }
    edgeTracking = false;
    edgeTouchId = null;
    edgeAxis = "";
    edgeLastDx = 0;
    edgeDrawerW = 0;
  };

  const hasBlockingOverlayForEdgeSwipe = () => {
    if (body.dataset.auxOpen === "true") return true;
    if (document.querySelector(".csg-mobile-sheet-root")) return true;
    if (window.CSGOverlayCoordinator?.hasActive?.()) return true;
    const modals = document.querySelectorAll('[role="dialog"], [data-modal-shell], #csg-settings-backdrop, #csg-remote-trust-dialog, #qr-sync-frame');
    for (const el of modals) {
      if (!el || el.hidden || el.getAttribute("aria-hidden") === "true") continue;
      const cs = getComputedStyle(el);
      if (cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) > 0) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return true;
      }
    }
    return false;
  };

  document.addEventListener("touchstart", (ev) => {
    if (getViewportMode() !== "mobile" || !ev.touches?.length) return;
    const t = ev.touches[0];
    const sidebarOpen = body.dataset.sidebarOpen === "true";
    if (!sidebarOpen && t.clientX < EDGE_SWIPE_PX && !hasBlockingOverlayForEdgeSwipe()) {
      edgeTracking = true;
      edgeOpening = true;
      edgeTouchId = t.identifier;
      edgeStartX = t.clientX;
      edgeStartY = t.clientY;
      edgeAxis = "";
      edgeLastDx = 0;
      const sb = getSidebarWrap();
      edgeDrawerW = Math.max(200, Math.round(sb?.getBoundingClientRect?.().width || Math.min(304, (window.innerWidth || 360) * 0.84)));
    } else if (sidebarOpen) {
      edgeTracking = true;
      edgeOpening = false;
      edgeTouchId = t.identifier;
      edgeStartX = t.clientX;
      edgeStartY = t.clientY;
      edgeAxis = "";
      edgeLastDx = 0;
      const sb = getSidebarWrap();
      edgeDrawerW = Math.max(200, Math.round(sb?.getBoundingClientRect?.().width || Math.min(304, (window.innerWidth || 360) * 0.84)));
    } else {
      clearEdgeDrag();
    }
  }, { passive: true });

  document.addEventListener("touchmove", (ev) => {
    if (!edgeTracking || !ev.touches?.length) return;
    const t = edgeTouchId === null
      ? ev.touches[0]
      : Array.from(ev.touches).find((c) => c.identifier === edgeTouchId);
    if (!t) return;
    const dx = t.clientX - edgeStartX;
    const dy = t.clientY - edgeStartY;
    if (!edgeAxis) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        clearEdgeDrag();
        return;
      }
      if (Math.abs(dx) >= 6 && Math.abs(dx) >= Math.abs(dy)) {
        edgeAxis = "h";
      } else {
        return;
      }
    }
    edgeLastDx = dx;
    if (!edgeRaf) {
      edgeRaf = window.requestAnimationFrame(() => {
        edgeRaf = 0;
        if (!edgeTracking || edgeAxis !== "h") return;
        const sb = getSidebarWrap();
        if (!sb) return;
        const w = edgeDrawerW || 304;
        sb.classList.add("csg-dragging");
        if (edgeOpening) {
          const clamped = Math.max(0, Math.min(w, edgeLastDx));
          sb.style.setProperty("visibility", "visible", "important");
          sb.style.setProperty("transform", `translate3d(${Math.round(-w + clamped)}px, 0, 0)`, "important");
        } else {
          const clamped = Math.min(0, Math.max(-w, edgeLastDx));
          sb.style.setProperty("transform", `translate3d(${Math.round(clamped)}px, 0, 0)`, "important");
        }
      });
    }
  }, { passive: true });

  document.addEventListener("touchcancel", () => {
    clearEdgeDrag();
  }, { passive: true });

  document.addEventListener("touchend", (ev) => {
    if (!edgeTracking || !ev.changedTouches?.length) return;
    const t = edgeTouchId === null
      ? ev.changedTouches[0]
      : Array.from(ev.changedTouches).find((c) => c.identifier === edgeTouchId);
    const wasOpening = edgeOpening;
    const axis = edgeAxis;
    const startX = edgeStartX;
    const startY = edgeStartY;
    clearEdgeDrag();
    if (!t || axis === "v") return;
    const dx = t.clientX - startX;
    const dy = Math.abs(t.clientY - startY);
    if (dy > Math.abs(dx)) return;
    const hooks = getHooks();
    if (wasOpening && body.dataset.sidebarOpen !== "true" && dx > SWIPE_COMMIT_PX) {
      if (hasBlockingOverlayForEdgeSwipe()) return;
      if (hooks) hooks.openSidebar();
      else body.dataset.sidebarOpen = "true";
      syncBackdrop();
    } else if (!wasOpening && body.dataset.sidebarOpen === "true" && dx < -SWIPE_COMMIT_PX) {
      if (hooks) hooks.closeSidebar();
      else body.dataset.sidebarOpen = "false";
      syncBackdrop();
    }
  }, { passive: true });

  /* 7. Execution Target Switcher Sheet (Host / Browser / SSH / Firejail) */
  const openTargetSwitcherSheet = () => {
    const hooks = getHooks();
    const cur = hooks?.getExecutionTarget?.() || { mode: "browser", host: "browser", jail: "" };
    const curMode = String(cur.mode || "browser").trim().toLowerCase();
    const rawCurHost = String(cur.host || "").trim();
    const curIsBrowser = curMode === "browser" || rawCurHost.toLowerCase() === "browser";
    const curHost = curIsBrowser
      ? "browser"
      : ((curMode === "host" || curMode === "firejail-host") ? "local" : (rawCurHost || "browser"));
    const curJail = (curMode === "firejail-host" || curMode === "firejail-remote") ? String(cur.jail || "") : "";
    const pickHost = (nextHost) => {
      if (hooks && typeof hooks.selectHostLayer === "function") {
        hooks.selectHostLayer(nextHost);
        return;
      }
      const isB = nextHost === "browser";
      const isLoc = nextHost === "local";
      const nextMode = curJail ? (isLoc ? "firejail-host" : "firejail-remote") : (isB ? "browser" : (isLoc ? "host" : "remote"));
      hooks?.selectExecutionTarget({ mode: nextMode, host: nextHost, jail: curJail });
    };
    const pickJail = (nextJail) => {
      if (hooks && typeof hooks.selectJailLayer === "function") {
        hooks.selectJailLayer(nextJail);
        return;
      }
      const isB = curHost === "browser";
      const isLoc = curHost === "local";
      const nextMode = nextJail ? (isLoc ? "firejail-host" : "firejail-remote") : (isB ? "browser" : (isLoc ? "host" : "remote"));
      hooks?.selectExecutionTarget({ mode: nextMode, host: curHost, jail: nextJail });
    };
    const { root, panel, close } = createSheetRoot({ id: "csg-mobile-target-sheet" });
    panel.innerHTML =
      `<div class="csg-m-aux-handle-bar"><span class="csg-m-aux-handle-pill"></span></div>` +
      `<div class="csg-m-sheet-head">` +
      `<div><div class="csg-m-sheet-title">Execution Target</div><div class="csg-m-sheet-subtitle">Independent Host and Firejail sandbox layers</div></div>` +
      `<button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close">${M_ICONS.close}</button>` +
      `</div>` +
      `<div class="csg-m-action-list" data-m-targets="1"></div>`;
    const list = panel.querySelector('[data-m-targets="1"]');
    const appendSectionLabel = (text) => {
      const lbl = document.createElement("div");
      lbl.className = "csg-m-action-section";
      lbl.textContent = text;
      lbl.style.cssText = "padding:8px 14px 4px;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--muted-foreground);";
      list.appendChild(lbl);
    };
    const appendRows = (rows) => {
      for (const it of rows) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "csg-m-action-row";
        if (it.active) btn.setAttribute("data-active", "1");
        btn.innerHTML =
          `<span style="flex-shrink:0;display:inline-flex;color:var(--primary,#d6006c);">${it.icon}</span>` +
          `<span style="flex:1 1 auto;min-width:0;"><span>${escapeHtml(it.label)}</span><span class="csg-m-action-desc">${escapeHtml(it.desc)}</span></span>` +
          `${it.active ? M_ICONS.check : ""}`;
        btn.addEventListener("click", () => {
          if (!root.isConnected) return;
          close();
          it.run();
          syncTitleAndTarget();
        });
        list.appendChild(btn);
      }
    };

    const renderTargetRows = (jails) => {
      list.innerHTML = "";
      appendSectionLabel("Sandbox (Firejail)");
      const jailItems = [
        {
          label: "No Jail (direct)",
          desc: curHost === "browser"
            ? "Run in Browser environment"
            : (curHost === "local" ? "Run directly on This Computer" : `Run directly on SSH: ${curHost}`),
          icon: M_ICONS.shield,
          active: !curJail,
          run: () => pickJail(""),
        },
      ];
      for (const j of jails || []) {
        if (!j || !j.name) continue;
        jailItems.push({
          label: `JAIL: ${j.name}`,
          desc: j.running ? "Running" : (j.privateDir || "Firejail"),
          icon: M_ICONS.shield,
          active: curJail === j.name,
          run: () => pickJail(j.name),
        });
      }
      appendRows(jailItems);

      appendSectionLabel("Host");
      const hostItems = [];
      if (curHost && curHost !== "local" && curHost !== "browser") {
        hostItems.push({
          label: `SSH: ${curHost}`,
          desc: "Active SSH workspace",
          icon: M_ICONS.terminal,
          active: true,
          run: () => pickHost(curHost),
        });
      }
      hostItems.push(
        {
          label: "Browser",
          desc: "Client-side browser environment",
          icon: M_ICONS.spark,
          active: curHost === "browser",
          run: () => pickHost("browser"),
        },
        {
          label: "This Computer",
          desc: "Run directly on local host",
          icon: M_ICONS.chat,
          active: curHost === "local",
          run: () => pickHost("local"),
        }
      );
      appendRows(hostItems);

      appendSectionLabel("Manage");
      appendRows([
        {
          label: "Manage Firejail Sandboxes...",
          desc: "Add, inspect, or select sandbox profiles",
          icon: M_ICONS.shield,
          active: false,
          run: () => openFirejailSafe(),
        },
        {
          label: "Manage Remote Hosts...",
          desc: "SSH hosts, cloud envs & device trust",
          icon: M_ICONS.terminal,
          active: false,
          run: () => hooks?.openRemoteDialog(),
        },
      ]);
    };

    const cached = typeof hooks?.getCachedFirejailJails === "function" ? hooks.getCachedFirejailJails() : [];
    renderTargetRows(cached);
    if (hooks && typeof hooks.listFirejailJails === "function") {
      Promise.resolve(hooks.listFirejailJails())
        .then((liveJails) => {
          if (root.isConnected && Array.isArray(liveJails)) {
            renderTargetRows(liveJails);
          }
        })
        .catch(() => {});
    }
    panel.querySelector('[data-m-close="1"]')?.addEventListener("click", close);
  };

  /* 8. More Frosted Bottom Action Sheet */
  const openMoreActionSheet = () => {
    const hooks = getHooks();
    const rawTheme = html.getAttribute("data-csg-theme") || html.getAttribute("data-agy-theme") || "tmobile-card";
    const currentThemeLabel = THEMES.find((t) => t.id === rawTheme)?.label || rawTheme;
    const { panel, close } = createSheetRoot({
      id: "csg-mobile-more-sheet",
      ariaLabel: "More actions",
      onClose: (reason) => {
        if (reason !== "action" && activeDockTab === "more") {
          setActiveDock(resolveRestingDockTab());
        }
      },
    });

    const cards = [
      { id: "palette", label: "Quick Switcher", sub: "Search everything", icon: M_ICONS.search, run: () => openQuickSwitcher() },
      { id: "firejail", label: "Firejail", sub: "Sandbox profiles", icon: M_ICONS.shield, run: () => { setActiveDock(resolveRestingDockTab()); openFirejailSafe(); } },
      { id: "mcp", label: "MCP Hub", sub: "Servers & tools", icon: M_ICONS.mcp, run: () => openMcpHubSafe() },
      { id: "plugins", label: "Plugins", sub: "Skills & add-ons", icon: M_ICONS.plugins, run: () => { hooks?.openAuxTab("Plugins", "Plugins"); syncAuxChrome("Plugins"); setActiveDock("more"); syncBackdrop(); } },
      { id: "automations", label: "Automations", sub: "Scheduled runs", icon: M_ICONS.automations, run: () => { body.dataset.csgDestination = "Automations"; document.getElementById("automations-button")?.click(); setActiveDock("more"); syncTitleAndTarget(); syncBackdrop(); } },
      { id: "model", label: "Models", sub: "Model & thinking", icon: M_ICONS.spark, run: () => { setActiveDock(resolveRestingDockTab()); hooks?.openModelPicker(); } },
      { id: "theme", label: "Theme", sub: currentThemeLabel, icon: M_ICONS.palette, run: () => openThemeAndFestivitySheet() },
      { id: "usage", label: "Usage & Quota", sub: "Budgets & limits", icon: M_ICONS.usage, run: () => { currentAuxKind = "Overview"; hooks?.openUsage(); syncAuxChrome("Overview"); setActiveDock("swarm"); syncBackdrop(); } },
      { id: "qr", label: "QR Sync", sub: "Pair a device", icon: M_ICONS.qr, run: () => { setActiveDock(resolveRestingDockTab()); hooks?.openQrSync(); } },
      { id: "pwa", label: "Install PWA", sub: "Add to home", icon: M_ICONS.install, run: () => { setActiveDock(resolveRestingDockTab()); hooks?.openInstallPwa(); } },
      { id: "settings", label: "Settings", sub: "Full preferences", icon: M_ICONS.settings, run: () => { setActiveDock(resolveRestingDockTab()); hooks?.openSettings(""); } },
    ];

    panel.innerHTML =
      `<div class="csg-m-aux-handle-bar"><span class="csg-m-aux-handle-pill"></span></div>` +
      `<div class="csg-m-sheet-head">` +
      `<div><div class="csg-m-sheet-title">More</div><div class="csg-m-sheet-subtitle">Power tools & workspace controls</div></div>` +
      `<button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close More">${M_ICONS.close}</button>` +
      `</div>` +
      `<div class="csg-m-more-grid" data-m-more-grid="1"></div>`;

    const grid = panel.querySelector('[data-m-more-grid="1"]');
    for (const c of cards) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-m-more-card";
      btn.setAttribute("data-m-more-item", c.id);
      btn.innerHTML =
        `<span class="csg-m-more-icon">${c.icon}</span>` +
        `<span class="csg-m-more-text"><span class="csg-m-more-label">${escapeHtml(c.label)}</span><span class="csg-m-more-sub">${escapeHtml(c.sub)}</span></span>`;
      btn.addEventListener("click", () => {
        close("action");
        c.run();
      });
      grid.appendChild(btn);
    }

    panel.querySelector('[data-m-close="1"]')?.addEventListener("click", () => {
      close("button");
    });
  };

  const openThemeAndFestivitySheet = () => {
    const hooks = getHooks();
    const activeTheme = html.getAttribute("data-csg-theme") || "tmobile-card";
    const festiveOn = html.dataset.csgFestiveSnow !== "0";
    const { panel, close } = createSheetRoot({
      id: "csg-mobile-theme-sheet",
      ariaLabel: "Theme",
      onClose: () => {
        if (activeDockTab === "more") setActiveDock(resolveRestingDockTab());
      },
    });
    panel.innerHTML =
      `<div class="csg-m-aux-handle-bar"><span class="csg-m-aux-handle-pill"></span></div>` +
      `<div class="csg-m-sheet-head">` +
      `<div><div class="csg-m-sheet-title">Theme</div><div class="csg-m-sheet-subtitle">Live shaders, colors & seasonal snow</div></div>` +
      `<button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close">${M_ICONS.close}</button>` +
      `</div>` +
      `<div class="csg-m-action-list" data-m-themes="1"></div>`;
    const list = panel.querySelector('[data-m-themes="1"]');
    const festBtn = document.createElement("button");
    festBtn.type = "button";
    festBtn.className = "csg-m-action-row";
    festBtn.innerHTML =
      `<span style="display:inline-flex;color:var(--primary,#d6006c);">${M_ICONS.spark}</span>` +
      `<span style="flex:1 1 auto;"><span>Seasonal Snow & Frost</span><span class="csg-m-action-desc">${festiveOn ? "Enabled" : "Disabled"}</span></span>` +
      `<span class="csg-m-qs-badge">${festiveOn ? "ON" : "OFF"}</span>`;
    festBtn.addEventListener("click", () => {
      const next = hooks?.toggleFestive?.();
      toast(next ? "Festive effects enabled" : "Festive effects hidden");
      close();
    });
    list.appendChild(festBtn);

    for (const t of THEMES) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "csg-m-action-row";
      if (t.id === activeTheme) row.setAttribute("data-active", "1");
      row.innerHTML =
        `<span style="display:inline-flex;color:var(--primary,#d6006c);">${M_ICONS.palette}</span>` +
        `<span style="flex:1 1 auto;"><span>${escapeHtml(t.label)}</span><span class="csg-m-action-desc">${escapeHtml(t.desc)}</span></span>` +
        `${t.id === activeTheme ? M_ICONS.check : ""}`;
      row.addEventListener("click", () => {
        hooks?.setTheme?.(t.id);
        toast(`Theme: ${t.label}`);
        close();
      });
      list.appendChild(row);
    }
    panel.querySelector('[data-m-close="1"]')?.addEventListener("click", close);
  };

  /* 9. Mobile Quick Switcher / Fuzzy Command Palette */
  const openQuickSwitcher = (initialCat = "All") => {
    const hooks = getHooks();
    const { panel, close } = createSheetRoot({ full: true, id: "csg-mobile-quick-switcher", ariaLabel: "Quick Switcher" });
    if (activeDockTab === "more") {
      const k = String(currentAuxKind || "").toLowerCase();
      setActiveDock(body.dataset.auxOpen === "true" && (k === "swarm" || k === "terminal" || k === "files") ? k : "chats");
    }
    let activeCat = initialCat;
    let activeIdx = -1;
    let currentEntries = [];

    const buildEntries = () => {
      const entries = [];
      for (const c of hooks?.getConversations?.() || []) {
        entries.push({
          cat: "Chats",
          label: c.title,
          desc: c.project || (c.pinned ? "Pinned conversation" : "Conversation"),
          icon: M_ICONS.chat,
          run: () => {
            const tab = document.querySelector(`#agy-browser-tabstrip .agy-tab[data-conversation-id="${CSS.escape(c.id)}"]`);
            const row = document.querySelector(`#csg-conversations-list [data-conversation-id="${CSS.escape(c.id)}"]`);
            (tab || row)?.click();
            setActiveDock("chats");
            hooks?.closeAux();
            syncBackdrop();
          },
        });
      }
      entries.push(
        { cat: "Files", label: "Browse Workspace Files", desc: "Open Files panel", icon: M_ICONS.files, run: () => { hooks?.openAuxTab("Files", "Files"); syncAuxChrome("Files"); setActiveDock("files"); syncBackdrop(); } },
        { cat: "Files", label: "Review Git Diff", desc: "Inspect uncommitted changes", icon: M_ICONS.files, run: () => { hooks?.openAuxTab("Review", "Review"); syncAuxChrome("Review"); setActiveDock("files"); syncBackdrop(); } },
        { cat: "Files", label: "Open Swarm Board", desc: "Monitor active agents", icon: M_ICONS.swarm, run: () => { hooks?.openAuxTab("Swarm", "Swarm"); syncAuxChrome("Swarm"); setActiveDock("swarm"); syncBackdrop(); } },
        { cat: "Files", label: "Open Terminal", desc: "Integrated shell", icon: M_ICONS.terminal, run: () => { hooks?.openAuxTab("Terminal", "Terminal"); syncAuxChrome("Terminal"); setActiveDock("terminal"); syncBackdrop(); } }
      );
      entries.push(
        { cat: "MCP", label: "MCP Hub", desc: "Connect & inspect MCP servers", icon: M_ICONS.mcp, run: () => openMcpHubSafe() }
      );
      for (const p of SETTINGS_PANES) {
        entries.push({
          cat: "Settings",
          label: `Settings: ${p.label}`,
          desc: p.desc,
          icon: M_ICONS.settings,
          run: () => hooks?.openSettings(p.id),
        });
      }
      for (const t of THEMES) {
        entries.push({
          cat: "Themes",
          label: `Theme: ${t.label}`,
          desc: t.desc,
          icon: M_ICONS.palette,
          run: () => { hooks?.setTheme(t.id); toast(`Theme: ${t.label}`); },
        });
      }
      for (const j of hooks?.getCachedFirejailJails?.() || []) {
        const isRem = j.targetMode === "firejail-remote" || Boolean(j.remoteHost);
        const mode = isRem ? "firejail-remote" : "firejail-host";
        const rawHost = isRem ? String(j.remoteHost || "").trim() : "local";
        const isBrowserHost = rawHost.toLowerCase() === "browser";
        const host = isRem ? (rawHost || "browser") : "local";
        const hostDesc = isBrowserHost ? "Browser" : (rawHost ? `SSH: ${rawHost}` : "Browser");
        entries.push({
          cat: "Sandboxes",
          label: `JAIL: ${j.name}`,
          desc: isRem ? `${hostDesc} | ${j.privateDir || "Firejail"}` : (j.privateDir || "Firejail"),
          icon: M_ICONS.shield,
          run: () => { hooks?.selectExecutionTarget({ mode, host, jail: j.name }); syncTitleAndTarget(); },
        });
      }
      entries.push({
        cat: "Sandboxes",
        label: "Manage Firejail Sandboxes...",
        desc: "Create or configure sandbox profiles",
        icon: M_ICONS.shield,
        run: () => openFirejailSafe(),
      });
      return entries;
    };

    const cats = ["All", "Chats", "Files", "MCP", "Settings", "Themes", "Sandboxes"];
    panel.innerHTML =
      `<div class="csg-m-qs-bar">` +
      `<div class="csg-m-qs-input-wrap">${M_ICONS.search}<input type="search" class="csg-m-qs-input no-focus-ring" data-m-qs-input="1" placeholder="Search chats, files, settings..." aria-label="Quick switcher search" /><button type="button" class="csg-m-qs-clear" data-m-qs-clear="1" aria-label="Clear search" hidden>${M_ICONS.close}</button></div>` +
      `<button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close switcher">${M_ICONS.close}</button>` +
      `</div>` +
      `<div class="csg-m-qs-cats" data-m-qs-cats="1">` +
      cats.map((c) => `<button type="button" class="csg-m-qs-cat" data-m-qs-cat="${c}" aria-pressed="${c === activeCat ? "true" : "false"}">${c}</button>`).join("") +
      `</div>` +
      `<div class="csg-m-qs-results" data-m-qs-results="1" role="listbox" aria-label="Quick switcher results"></div>`;

    const inputEl = panel.querySelector('[data-m-qs-input="1"]');
    const clearBtn = panel.querySelector('[data-m-qs-clear="1"]');
    const catsEl = panel.querySelector('[data-m-qs-cats="1"]');
    const resultsEl = panel.querySelector('[data-m-qs-results="1"]');

    const syncHighlight = (nextIdx, scroll = false) => {
      const rows = Array.from(resultsEl.querySelectorAll('.csg-m-action-row[role="option"]'));
      if (!rows.length) {
        activeIdx = -1;
        return;
      }
      activeIdx = ((nextIdx % rows.length) + rows.length) % rows.length;
      rows.forEach((row, idx) => {
        const isSel = idx === activeIdx;
        row.setAttribute("aria-selected", isSel ? "true" : "false");
        if (isSel) row.setAttribute("data-highlighted", "true");
        else row.removeAttribute("data-highlighted");
      });
      if (scroll && rows[activeIdx]) {
        rows[activeIdx].scrollIntoView({ block: "nearest" });
      }
    };

    const render = () => {
      const q = inputEl?.value || "";
      if (clearBtn) clearBtn.hidden = q.length === 0;
      const scored = buildEntries()
        .filter((e) => activeCat === "All" || e.cat === activeCat)
        .map((e) => ({ e, s: Math.max(fuzzyScore(q, e.label), fuzzyScore(q, e.desc) * 0.7) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 40);
      currentEntries = scored.map((x) => x.e);
      resultsEl.innerHTML = "";
      resultsEl.scrollTop = 0;
      activeIdx = -1;
      if (!scored.length) {
        resultsEl.innerHTML = `<div style="padding:24px 12px;text-align:center;font-size:13px;color:var(--muted-foreground);">No matches found.</div>`;
        return;
      }
      for (let i = 0; i < scored.length; i++) {
        const { e } = scored[i];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "csg-m-action-row";
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", "false");
        btn.innerHTML =
          `<span class="csg-m-qs-icon">${e.icon}</span>` +
          `<span class="csg-m-qs-text"><span class="csg-m-qs-label">${escapeHtml(e.label)}</span><span class="csg-m-action-desc">${escapeHtml(e.desc)}</span></span>` +
          `<span class="csg-m-qs-badge">${escapeHtml(e.cat)}</span>`;
        btn.addEventListener("click", () => {
          close();
          e.run();
        });
        resultsEl.appendChild(btn);
      }
    };

    inputEl?.addEventListener("input", render);
    inputEl?.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        syncHighlight(activeIdx < 0 ? 0 : activeIdx + 1, true);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        syncHighlight(activeIdx < 0 ? currentEntries.length - 1 : activeIdx - 1, true);
      } else if (ev.key === "Enter" && currentEntries.length > 0) {
        ev.preventDefault();
        const pick = currentEntries[activeIdx >= 0 ? activeIdx : 0];
        if (pick) {
          close();
          pick.run();
        }
      }
    });
    clearBtn?.addEventListener("click", () => {
      if (!inputEl) return;
      inputEl.value = "";
      render();
      inputEl.focus();
    });
    catsEl?.addEventListener("scroll", () => syncHScrollFade(catsEl), { passive: true });
    catsEl?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-m-qs-cat]");
      if (!b) return;
      activeCat = b.getAttribute("data-m-qs-cat") || "All";
      for (const btn of panel.querySelectorAll("[data-m-qs-cat]")) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-m-qs-cat") === activeCat ? "true" : "false");
      }
      scrollTabIntoViewSafe(b);
      window.setTimeout(() => syncHScrollFade(catsEl), 180);
      render();
    });
    panel.querySelector('[data-m-close="1"]')?.addEventListener("click", close);
    render();
    syncHScrollFade(catsEl);
    window.requestAnimationFrame(() => syncHScrollFade(catsEl));
    window.setTimeout(() => { if (inputEl && inputEl.isConnected) inputEl.focus(); }, 40);
  };

  /* 10. Touch Long-Press Action Sheets (450ms, cancels on >10px move) */
  let lpTimer = null;
  let lpStartX = 0;
  let lpStartY = 0;
  let lpTarget = null;

  const clearLongPress = () => {
    if (lpTimer !== null) {
      window.clearTimeout(lpTimer);
      lpTimer = null;
    }
    lpTarget = null;
  };

  const openContextActionSheet = (target) => {
    const convRow = target.closest('[data-testid="conversation-row-sidebar"], #csg-conversations-list .agy-sidebar-row, #csg-conversations-list [data-conversation-id], .agy-tab[data-conversation-id]');
    const msgEl = !convRow ? target.closest(".csg-msg-user, .csg-msg-assistant, .csg-msg") : null;
    if (!convRow && !msgEl) return;

    const { panel, close } = createSheetRoot({ id: "csg-mobile-context-sheet" });
    if (convRow) {
      const cid = convRow.getAttribute("data-conversation-id") || convRow.getAttribute("data-conv-id") || "";
      const title = convRow.querySelector(".agy-tab-title")?.textContent?.trim() || convRow.textContent?.trim() || "Conversation";
      const isPinned = convRow.getAttribute("data-pinned") === "true" || convRow.getAttribute("data-pinned") === "1";
      panel.innerHTML =
        `<div class="csg-m-aux-handle-bar"><span class="csg-m-aux-handle-pill"></span></div>` +
        `<div class="csg-m-sheet-head"><div><div class="csg-m-sheet-title">${escapeHtml(title.slice(0, 40))}</div><div class="csg-m-sheet-subtitle">Conversation actions</div></div><button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close">${M_ICONS.close}</button></div>` +
        `<div class="csg-m-action-list" data-m-ctx="1"></div>`;
      const list = panel.querySelector('[data-m-ctx="1"]');
      const acts = [
        { label: isPinned ? "Unpin" : "Pin", icon: M_ICONS.pin, run: () => window.dispatchEvent(new CustomEvent("csg:tab-context-action", { detail: { action: isPinned ? "unpin" : "pin", id: cid, title } })) },
        { label: "Copy Title", icon: M_ICONS.copy, run: () => { navigator.clipboard?.writeText?.(title).catch(() => {}); toast("Copied title"); } },
        { label: "Retry / Open", icon: M_ICONS.retry, run: () => convRow.click() },
        { label: "Delete", icon: M_ICONS.trash, danger: true, run: () => window.dispatchEvent(new CustomEvent("csg:tab-context-action", { detail: { action: "delete", id: cid, title } })) },
      ];
      for (const a of acts) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "csg-m-action-row";
        if (a.danger) b.setAttribute("data-danger", "1");
        b.innerHTML = `<span style="display:inline-flex;">${a.icon}</span><span>${escapeHtml(a.label)}</span>`;
        b.addEventListener("click", () => { close(); a.run(); });
        list.appendChild(b);
      }
    } else if (msgEl) {
      const text = (msgEl.innerText || msgEl.textContent || "").trim();
      panel.innerHTML =
        `<div class="csg-m-aux-handle-bar"><span class="csg-m-aux-handle-pill"></span></div>` +
        `<div class="csg-m-sheet-head"><div><div class="csg-m-sheet-title">Message</div><div class="csg-m-sheet-subtitle">${escapeHtml(text.slice(0, 48))}</div></div><button type="button" class="csg-m-icon-btn" data-m-close="1" aria-label="Close">${M_ICONS.close}</button></div>` +
        `<div class="csg-m-action-list" data-m-ctx="1"></div>`;
      const list = panel.querySelector('[data-m-ctx="1"]');
      const acts = [
        { label: "Copy", icon: M_ICONS.copy, run: () => { navigator.clipboard?.writeText?.(text).catch(() => {}); toast("Copied message"); } },
        { label: "Retry in Composer", icon: M_ICONS.retry, run: () => insertIntoComposer(text.slice(0, 500)) },
        { label: "Remove from View", icon: M_ICONS.trash, danger: true, run: () => { msgEl.remove(); toast("Removed message"); } },
      ];
      for (const a of acts) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "csg-m-action-row";
        if (a.danger) b.setAttribute("data-danger", "1");
        b.innerHTML = `<span style="display:inline-flex;">${a.icon}</span><span>${escapeHtml(a.label)}</span>`;
        b.addEventListener("click", () => { close(); a.run(); });
        list.appendChild(b);
      }
    }
    panel.querySelector('[data-m-close="1"]')?.addEventListener("click", close);
  };

  document.addEventListener("touchstart", (ev) => {
    if (getViewportMode() !== "mobile" || !ev.touches || ev.touches.length !== 1) return;
    const t = ev.touches[0];
    const hit = ev.target.closest?.('[data-testid="conversation-row-sidebar"], #csg-conversations-list .agy-sidebar-row, #csg-conversations-list [data-conversation-id], .agy-tab[data-conversation-id], .csg-msg-user, .csg-msg-assistant, .csg-msg');
    if (!hit) return;
    clearLongPress();
    lpStartX = t.clientX;
    lpStartY = t.clientY;
    lpTarget = hit;
    lpTimer = window.setTimeout(() => {
      const target = lpTarget;
      clearLongPress();
      if (target) {
        if (typeof navigator.vibrate === "function") {
          try { navigator.vibrate(14); } catch (_) {}
        }
        openContextActionSheet(target);
      }
    }, LONG_PRESS_MS);
  }, { passive: true });

  document.addEventListener("touchmove", (ev) => {
    if (!lpTimer || !ev.touches?.length) return;
    const dx = Math.abs(ev.touches[0].clientX - lpStartX);
    const dy = Math.abs(ev.touches[0].clientY - lpStartY);
    if (dx > LONG_PRESS_MOVE_PX || dy > LONG_PRESS_MOVE_PX) clearLongPress();
  }, { passive: true });
  document.addEventListener("touchend", clearLongPress, { passive: true });
  document.addEventListener("touchcancel", clearLongPress, { passive: true });

  /* 11. Virtual Keyboard (visualViewport) Adaptation */
  const syncVisualViewport = () => {
    if (getViewportMode() !== "mobile" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    html.style.setProperty("--csg-vkb-inset", `${inset}px`);
    const isEditable = Boolean(
      document.activeElement &&
      (document.activeElement.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName || ""))
    );
    const open = inset > VKB_THRESHOLD_PX && isEditable;
    if (open) html.setAttribute("data-csg-vkb-open", "1");
    else html.removeAttribute("data-csg-vkb-open");
  };

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncVisualViewport, { passive: true });
    window.visualViewport.addEventListener("scroll", syncVisualViewport, { passive: true });
  }
  document.addEventListener("focusin", () => window.setTimeout(syncVisualViewport, 60));
  document.addEventListener("focusout", () => window.setTimeout(syncVisualViewport, 120));

  /* 12. Horizontal Scroll Wheel, Edge Fades & Active Tab Centering */
  document.addEventListener("wheel", (ev) => {
    if (ev.ctrlKey) return;
    if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    const container = ev.target?.closest?.(HSCROLL_SELECTOR);
    if (!container) return;
    const maxScroll = container.scrollWidth - container.clientWidth;
    if (maxScroll <= 1) return;
    let dy = ev.deltaY;
    if (ev.deltaMode === 1) dy *= 16;
    else if (ev.deltaMode === 2) dy *= container.clientWidth || 300;
    const prev = container.scrollLeft;
    const next = Math.max(0, Math.min(maxScroll, prev + dy));
    if (next !== prev) {
      container.scrollLeft = next;
      ev.preventDefault();
      syncHScrollFade(container);
    }
  }, { passive: false });

  document.addEventListener("scroll", (ev) => {
    const t = ev.target;
    if (t && t.nodeType === 1 && t.matches?.(HSCROLL_SELECTOR)) {
      syncHScrollFade(t);
    }
  }, { capture: true, passive: true });

  document.addEventListener("click", (ev) => {
    const newConvNav = ev.target?.closest?.("#sidebar-pane #new-conversation-button");
    if (newConvNav && getViewportMode() === "mobile") {
      closeActiveMobileSheet();
      hideOverlayViewsAndReturnHome();
      const hooks = getHooks();
      if (hooks && typeof hooks.closeSidebar === "function") hooks.closeSidebar();
      else body.dataset.sidebarOpen = "false";
      if (hooks && typeof hooks.closeAux === "function") hooks.closeAux();
      else body.dataset.auxOpen = "false";
      setActiveDock("chats");
      syncSidebarNavCurrent();
      syncTitleAndTarget();
      syncBackdrop();
      window.queueMicrotask(() => {
        syncSidebarNavCurrent();
        syncTitleAndTarget();
        syncBackdrop();
      });
      return;
    }
    const overlayNav = ev.target?.closest?.("#sidebar-pane #mcp-button, #sidebar-pane #plugins-button, #sidebar-pane #automations-button");
    if (overlayNav && getViewportMode() === "mobile") {
      const navId = overlayNav.id;
      const newConvBtn = document.getElementById("new-conversation-button");
      const mcpBtn = document.getElementById("mcp-button");
      const pluginsBtn = document.getElementById("plugins-button");
      const autoBtn = document.getElementById("automations-button");
      for (const b of [newConvBtn, mcpBtn, pluginsBtn, autoBtn]) {
        if (!b) continue;
        if (b.id === navId) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      }
      if (navId === "mcp-button") body.dataset.csgDestination = "McpHub";
      else if (navId === "plugins-button") body.dataset.csgDestination = "Plugins";
      else if (navId === "automations-button") body.dataset.csgDestination = "Automations";
      const hooks = getHooks();
      if (hooks && typeof hooks.closeSidebar === "function") hooks.closeSidebar();
      else body.dataset.sidebarOpen = "false";
      if (hooks && typeof hooks.closeAux === "function") hooks.closeAux();
      else body.dataset.auxOpen = "false";
      setActiveDock("more");
      syncTitleAndTarget();
      syncBackdrop();
      window.queueMicrotask(() => {
        syncSidebarNavCurrent();
        syncTitleAndTarget();
        syncBackdrop();
      });
      return;
    }
    const stripTab = ev.target?.closest?.("#side-panel-tab-strip-scroller .csg-aux-tab-pill, #side-panel-tab-strip-scroller [data-aux-tab]");
    if (stripTab) {
      const label = stripTab.getAttribute("data-aux-tab") || stripTab.textContent?.trim() || "";
      if (label) {
        currentAuxKind = label;
        syncAuxChrome(label);
      }
      scrollTabIntoViewSafe(stripTab);
      window.requestAnimationFrame(() => syncAllHScrollFades());
      return;
    }
    const innerTab = ev.target?.closest?.('#aux-side-panel [role="tablist"] > [role="tab"]');
    if (!innerTab) return;
    scrollTabIntoViewSafe(innerTab);
    window.requestAnimationFrame(() => syncAllHScrollFades());
  });

  let auxMutObsRaf = 0;
  if (auxPanel) {
    new MutationObserver(() => {
      if (auxMutObsRaf) return;
      auxMutObsRaf = window.requestAnimationFrame(() => {
        auxMutObsRaf = 0;
        syncAllHScrollFades();
      });
    }).observe(auxPanel, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected", "data-active"] });
  }

  /* 13. Sync Listeners */
  window.addEventListener("resize", () => {
    syncViewportAttr();
    syncAllHScrollFades();
  }, { passive: true });
  window.addEventListener("csg:execution-target-changed", syncTitleAndTarget);
  window.addEventListener("csg:remote-host-switch", syncTitleAndTarget);
  window.addEventListener("csg:tab-activated", syncTitleAndTarget);
  window.addEventListener("csg:pinned-tabs-updated", syncTitleAndTarget);
  window.addEventListener("csg:new-conversation", () => {
    syncTitleAndTarget();
    if (getViewportMode() === "mobile") {
      const hooks = getHooks();
      if (hooks && typeof hooks.closeSidebar === "function") hooks.closeSidebar();
      else body.dataset.sidebarOpen = "false";
      setActiveDock("chats");
      syncBackdrop();
    }
  });
  window.addEventListener("csg:aux-tab-change", (ev) => {
    const k = String(ev?.detail?.tab || "");
    if (k) {
      currentAuxKind = k;
      syncAuxChrome(k);
      if (getViewportMode() === "mobile" && body.dataset.auxOpen === "true") {
        if (k === "Terminal") setActiveDock("terminal");
        else if (k === "Swarm" || k === "Overview") setActiveDock("swarm");
        else if (k === "Files" || k === "Review") setActiveDock("files");
      }
    }
    syncBackdrop();
    window.requestAnimationFrame(() => {
      const activeAuxTab = document.querySelector(
        '#aux-side-panel [role="tablist"] [aria-selected="true"], #side-panel-tab-strip-scroller [data-active="true"], #side-panel-tab-strip-scroller [data-active="1"]'
      );
      if (activeAuxTab) scrollTabIntoViewSafe(activeAuxTab);
      syncAllHScrollFades();
    });
  });
  window.addEventListener("csg:usage-toggle", (ev) => {
    const isOpen = Boolean(ev?.detail?.open);
    const mUsageBtn = document.getElementById("csg-mobile-aux-usage-btn");
    if (mUsageBtn) {
      mUsageBtn.setAttribute("data-active", isOpen ? "1" : "0");
      mUsageBtn.setAttribute("aria-pressed", isOpen ? "true" : "false");
    }
    if (isOpen && getViewportMode() === "mobile" && body.dataset.auxOpen === "true") {
      currentAuxKind = "Overview";
      syncAuxChrome("Overview");
      syncBackdrop();
    }
  });
  window.addEventListener("csg:close-all-popovers", (ev) => {
    const except = String(ev?.detail?.except || "");
    if (getViewportMode() !== "mobile") return;
    if (except === "settings-modal" || except === "remote-trust-dialog" || except === "qr-sync-modal" || except === "mobile-sheet") {
      if (body.dataset.sidebarOpen === "true") {
        const hooks = getHooks();
        if (hooks && typeof hooks.closeSidebar === "function") hooks.closeSidebar();
        else body.dataset.sidebarOpen = "false";
        syncBackdrop();
      }
    }
  });
  window.addEventListener("csg:mobile-sidebar-change", syncBackdrop);
  window.addEventListener("csg:mobile-aux-change", () => {
    syncBackdrop();
    window.requestAnimationFrame(() => syncAllHScrollFades());
  });
  new MutationObserver(() => {
    syncBackdrop();
    syncSidebarNavCurrent();
    syncTitleAndTarget();
    if (getViewportMode() === "mobile" && body.dataset.auxOpen !== "true") {
      if (body.dataset.mAuxCloseTimer) window.clearTimeout(Number(body.dataset.mAuxCloseTimer));
      const closingTimer = window.setTimeout(() => {
        if (body.dataset.auxOpen !== "true") delete body.dataset.mAuxKind;
      }, 300);
      body.dataset.mAuxCloseTimer = String(closingTimer);
      const activeBtn = dock.querySelector('[data-active="1"]');
      const activeId = activeBtn?.getAttribute("data-m-dock-tab") || "";
      if (activeId === "terminal" || activeId === "swarm" || activeId === "files") {
        setActiveDock("chats");
      }
    } else if (body.dataset.mAuxCloseTimer) {
      window.clearTimeout(Number(body.dataset.mAuxCloseTimer));
      delete body.dataset.mAuxCloseTimer;
    }
  }).observe(body, {
    attributes: true,
    attributeFilter: ["data-sidebar-open", "data-sidebar-collapsed", "data-aux-open", "data-csg-destination"],
  });

  window.CSGMobileUI = Object.freeze({
    getViewportMode,
    openMoreActionSheet,
    openQuickSwitcher,
    openTargetSwitcherSheet,
    openThemeAndFestivitySheet,
    setActiveDock,
    syncHScrollFades: syncAllHScrollFades,
    closeSheet: closeActiveMobileSheet,
  });

  syncViewportAttr();
  syncTitleAndTarget();
  syncAuxChrome("Overview");
  window.requestAnimationFrame(() => syncAllHScrollFades());
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMobileResponsive, { once: true });
  } else {
    initMobileResponsive();
  }
}
