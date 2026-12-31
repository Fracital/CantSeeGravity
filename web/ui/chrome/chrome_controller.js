/*
 * Darkmatter Workbench Window Chrome, Frameless Controls, Zoom, Window State,
 * Context Menu, Machine Switcher, and Multi-Monitor Bridge Controller.
 *
 * Grounded in:
 *   - parity/reverse/asar/dist/preload.js:L86-204, L2454-2486
 *   - parity/reverse/asar/dist/ipcHandlers.js:L487-631
 *   - parity/reverse/asar/dist/customWindowControls.js
 *   - parity/reverse/asar/dist/windowState.js
 *   - parity/reverse/asar/dist/hubZoom.js
 *   - parity/reverse/asar/dist/menu.js:L212-343
 *   - parity/reverse/asar/dist/customPatches.js:L690-705, L1751-1797
 *   - parity/reverse/bundles/main.js:L6016, L6136, L6256, L7071, L13550-13559,
 *     L17132-17136, L19240-19247, L21985, L22117-22140, L22218, L23559-23591,
 *     L29956-29957, L30843-30844
 *
 * Zero bundler, zero idle timers.
 */

export const CHROME_CONSTANTS = Object.freeze({
  DEFAULT_WINDOW_WIDTH: 1400,
  DEFAULT_WINDOW_HEIGHT: 900,
  MIN_WINDOW_WIDTH: 500,
  MIN_WINDOW_HEIGHT: 400,
  MIN_VISIBLE_PX: 64,
  CASCADE_OFFSET_PX: 28,
  SAVE_DEBOUNCE_MS: 250,
  ZOOM_STEP: 0.5,
  MIN_REMOTE_ZOOM_LEVEL: Math.log(0.25) / Math.log(1.2),
  MAX_REMOTE_ZOOM_LEVEL: Math.log(5) / Math.log(1.2),
  TITLEBAR_HEIGHT_PX: 40,
  WINDOW_CONTROLS_RESERVE_W: 96,
});

/* Exact 13x13 SVG glyph paths from main.js:L19240-19241 and customWindowControls.js:L22-26 */
export const WINDOW_CONTROL_GLYPHS = Object.freeze({
  minimize: '<path d="M1.5 6.5h10"/>',
  maximize: '<rect x="1.5" y="1.5" width="10" height="10" rx="1.6"/>',
  restore:
    '<rect x="1.5" y="3.5" width="8" height="8" rx="1.3"/>' +
    '<path d="M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5"/>',
  close: '<path d="M2 2l9 9M11 2l-9 9"/>',
});

/* Shared event IDs coordinated with @ui-shell (1007..1010) and src/uikit/chrome/csg_uikit_chrome.h (1701..1718) */
export const CHROME_EVENTS = Object.freeze({
  SHELL_MORE_ACTIONS: 1007,
  SHELL_TOGGLE_SIDEBAR: 1008,
  SHELL_OPEN_SEARCH: 1009,
  SHELL_TOGGLE_AUX_PANEL: 1010,
  WINDOW_MINIMIZE: 1701,
  WINDOW_MAXIMIZE_TOGGLE: 1702,
  WINDOW_CLOSE: 1703,
  APP_LOGO_MENU: 1704,
  ZOOM_IN: 1705,
  ZOOM_OUT: 1706,
  ZOOM_RESET: 1707,
  TOGGLE_DEVTOOLS: 1708,
  RELAUNCH_APP: 1709,
  CONTEXT_MENU_OPEN: 1710,
  CONTEXT_MENU_CLOSE: 1711,
  COPY_TITLEBAR_LINK: 1712,
  MM_TOGGLE_ENABLED: 1713,
  MM_SWAP_MONITORS: 1714,
  MM_RESNAP: 1715,
  MM_REBALANCE: 1716,
  SSH_SWITCH_LOCAL: 1717,
  PWA_INSTALL: 1718,
  MEDIA_ZOOM_IN: 1719,
  MEDIA_ZOOM_OUT: 1720,
  MEDIA_ZOOM_RESET: 1721,
  MODAL_ZOOM_IN: 1722,
  MODAL_ZOOM_OUT: 1723,
  MODAL_ZOOM_RESET: 1724,
  TOOLBAR_ZOOM_CHANGE: 1725,
});

function notifyCore(eventId, detail = "") {
  if (typeof window === "undefined") return;
  const rt = window.csgRuntime;
  if (rt && typeof rt.dispatchEvent === "function") {
    rt.dispatchEvent(eventId, 1, String(detail));
  }
  window.dispatchEvent(
    new CustomEvent("csg:chrome-action", { detail: { eventId, detail } })
  );
  try {
    const client = window.CSGJs2WasmClient;
    if (client && typeof client.dispatchEvent === "function") {
      Promise.resolve(client.dispatchEvent(Number(eventId) || 753, 2, String(detail))).catch(() => {});
    }
  } catch {}
}

/*
 * Window bounds & state persistence matching parity/reverse/asar/dist/windowState.js
 */
export function parseWindowState(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      width: CHROME_CONSTANTS.DEFAULT_WINDOW_WIDTH,
      height: CHROME_CONSTANTS.DEFAULT_WINDOW_HEIGHT,
      isMaximized: false,
      isFullScreen: false,
    };
  }
  const width =
    typeof raw.width === "number" &&
    Number.isFinite(raw.width) &&
    raw.width >= CHROME_CONSTANTS.MIN_WINDOW_WIDTH
      ? Math.round(raw.width)
      : CHROME_CONSTANTS.DEFAULT_WINDOW_WIDTH;
  const height =
    typeof raw.height === "number" &&
    Number.isFinite(raw.height) &&
    raw.height >= CHROME_CONSTANTS.MIN_WINDOW_HEIGHT
      ? Math.round(raw.height)
      : CHROME_CONSTANTS.DEFAULT_WINDOW_HEIGHT;
  const hasCoords =
    typeof raw.x === "number" &&
    Number.isFinite(raw.x) &&
    typeof raw.y === "number" &&
    Number.isFinite(raw.y);
  return {
    ...(hasCoords ? { x: Math.round(raw.x), y: Math.round(raw.y) } : {}),
    width,
    height,
    isMaximized: Boolean(raw.isMaximized),
    isFullScreen: Boolean(raw.isFullScreen),
  };
}

function clampDim(value, minVal, maxAvail) {
  const rounded = Math.max(minVal, Math.round(value));
  if (maxAvail >= minVal) return Math.min(rounded, Math.round(maxAvail));
  return rounded;
}

export function resolveWindowStateForDisplays(state, displays, primaryDisplay) {
  const norm = parseWindowState(state);
  if (!Array.isArray(displays) || displays.length === 0) return norm;
  const fallback = primaryDisplay || displays[0];
  const fallbackArea = fallback.workArea || fallback.bounds;
  if (norm.x === undefined || norm.y === undefined) {
    return {
      width: clampDim(norm.width, CHROME_CONSTANTS.MIN_WINDOW_WIDTH, fallbackArea.width),
      height: clampDim(norm.height, CHROME_CONSTANTS.MIN_WINDOW_HEIGHT, fallbackArea.height),
      isMaximized: norm.isMaximized,
      isFullScreen: norm.isFullScreen,
    };
  }
  let best = null;
  let bestArea = 0;
  for (const d of displays) {
    const a = d.workArea || d.bounds;
    const ow = Math.min(norm.x + norm.width, a.x + a.width) - Math.max(norm.x, a.x);
    const oh = Math.min(norm.y + norm.height, a.y + a.height) - Math.max(norm.y, a.y);
    if (ow >= CHROME_CONSTANTS.MIN_VISIBLE_PX && oh >= CHROME_CONSTANTS.MIN_VISIBLE_PX) {
      const area = ow * oh;
      if (area > bestArea) {
        bestArea = area;
        best = d;
      }
    }
  }
  if (!best) {
    return {
      width: clampDim(norm.width, CHROME_CONSTANTS.MIN_WINDOW_WIDTH, fallbackArea.width),
      height: clampDim(norm.height, CHROME_CONSTANTS.MIN_WINDOW_HEIGHT, fallbackArea.height),
      isMaximized: norm.isMaximized,
      isFullScreen: norm.isFullScreen,
    };
  }
  const area = best.workArea || best.bounds;
  const width = clampDim(norm.width, CHROME_CONSTANTS.MIN_WINDOW_WIDTH, area.width);
  const height = clampDim(norm.height, CHROME_CONSTANTS.MIN_WINDOW_HEIGHT, area.height);
  const minX = area.x + CHROME_CONSTANTS.MIN_VISIBLE_PX - width;
  const maxX = area.x + area.width - CHROME_CONSTANTS.MIN_VISIBLE_PX;
  const x = Math.max(minX, Math.min(norm.x, maxX));
  const maxY = Math.max(area.y, area.y + area.height - CHROME_CONSTANTS.MIN_VISIBLE_PX);
  const y = Math.max(area.y, Math.min(norm.y, maxY));
  return {
    x,
    y,
    width,
    height,
    isMaximized: norm.isMaximized,
    isFullScreen: norm.isFullScreen,
  };
}

export function cascadeWindowState(baseState, displays) {
  const norm = parseWindowState(baseState);
  if (norm.x === undefined || norm.y === undefined) {
    return { width: norm.width, height: norm.height, isMaximized: false, isFullScreen: false };
  }
  let nextX = norm.x + CHROME_CONSTANTS.CASCADE_OFFSET_PX;
  let nextY = norm.y + CHROME_CONSTANTS.CASCADE_OFFSET_PX;
  if (Array.isArray(displays) && displays.length > 0) {
    const area = (displays[0].workArea || displays[0].bounds);
    if (nextX + norm.width > area.x + area.width || nextY + norm.height > area.y + area.height) {
      nextX = area.x + CHROME_CONSTANTS.CASCADE_OFFSET_PX;
      nextY = area.y + CHROME_CONSTANTS.CASCADE_OFFSET_PX;
    }
    nextX = Math.max(area.x, Math.min(nextX, area.x + area.width - norm.width));
    nextY = Math.max(area.y, Math.min(nextY, area.y + area.height - norm.height));
  }
  return {
    x: nextX,
    y: nextY,
    width: norm.width,
    height: norm.height,
    isMaximized: false,
    isFullScreen: false,
  };
}

/*
 * Hub Zoom Controller matching parity/reverse/asar/dist/hubZoom.js
 */
export function resolveHubZoomShortcutAction(input) {
  const keyLower = (input.key || "").toLowerCase();
  const code = input.code || "";
  if (keyLower === "+" || keyLower === "=" || code === "NumpadAdd") return "in";
  if (keyLower === "-" || keyLower === "_" || code === "NumpadSubtract") return "out";
  if (!input.shift && (keyLower === "0" || code === "Digit0" || code === "Numpad0")) {
    return "reset";
  }
  return null;
}

export function stepHubZoomLevel(currentLevel, action, clampRemote = false) {
  const base = typeof currentLevel === "number" && Number.isFinite(currentLevel) ? currentLevel : 0;
  let next = 0;
  if (action === "in") next = base + CHROME_CONSTANTS.ZOOM_STEP;
  else if (action === "out") next = base - CHROME_CONSTANTS.ZOOM_STEP;
  else if (action === "reset") next = 0;
  else throw new TypeError(`Invalid zoom action: ${String(action)}`);
  if (clampRemote) {
    next = Math.min(
      CHROME_CONSTANTS.MAX_REMOTE_ZOOM_LEVEL,
      Math.max(CHROME_CONSTANTS.MIN_REMOTE_ZOOM_LEVEL, next)
    );
  }
  return next;
}

/*
 * IPC Router with typed validation for all 13 shell-chrome IPC channels
 * (shell-chrome-0001..shell-chrome-0026)
 */
export function createChromeIpcBridge(onLog = () => {}) {
  const state = {
    isMaximized: false,
    isMinimized: false,
    isClosed: false,
    devToolsOpen: false,
    zoomLevel: 0,
    activeContextMenu: null,
    relaunchCount: 0,
    titleBarOverlay: null,
    maximizedListeners: new Set(),
  };

  function emitMaximized() {
    for (const cb of state.maximizedListeners) {
      try {
        cb(state.isMaximized === true);
      } catch (_e) {}
    }
  }

  const handlers = {
    "window:set-title-bar-overlay": async (options) => {
      if (options !== undefined && (typeof options !== "object" || options === null)) {
        throw new TypeError("window:set-title-bar-overlay expects an object or undefined");
      }
      state.titleBarOverlay = options || null;
      onLog("ipc window:set-title-bar-overlay (no-op compatibility)");
      return true;
    },
    "window:minimize": async () => {
      state.isMinimized = true;
      notifyCore(CHROME_EVENTS.WINDOW_MINIMIZE, "minimize");
      onLog("ipc window:minimize");
      return true;
    },
    "window:maximize": async () => {
      state.isMaximized = true;
      state.isMinimized = false;
      emitMaximized();
      notifyCore(CHROME_EVENTS.WINDOW_MAXIMIZE_TOGGLE, "maximize");
      onLog("ipc window:maximize");
      return true;
    },
    "window:unmaximize": async () => {
      state.isMaximized = false;
      emitMaximized();
      notifyCore(CHROME_EVENTS.WINDOW_MAXIMIZE_TOGGLE, "unmaximize");
      onLog("ipc window:unmaximize");
      return true;
    },
    "window:is-maximized": async () => state.isMaximized === true,
    "window:close": async () => {
      state.isClosed = true;
      notifyCore(CHROME_EVENTS.WINDOW_CLOSE, "close");
      onLog("ipc window:close");
      return true;
    },
    "window:toggle-devtools": async () => {
      state.devToolsOpen = !state.devToolsOpen;
      notifyCore(CHROME_EVENTS.TOGGLE_DEVTOOLS, String(state.devToolsOpen));
      onLog(`ipc window:toggle-devtools -> ${state.devToolsOpen}`);
      return state.devToolsOpen;
    },
    "window:show-context-menu": async (items) => {
      if (!Array.isArray(items) || items.length === 0) return null;
      state.activeContextMenu = items;
      notifyCore(CHROME_EVENTS.CONTEXT_MENU_OPEN, String(items.length));
      onLog(`ipc window:show-context-menu (${items.length} items)`);
      return items[0]?.id ?? null;
    },
    "window:close-context-menu": async () => {
      state.activeContextMenu = null;
      notifyCore(CHROME_EVENTS.CONTEXT_MENU_CLOSE, "close");
      onLog("ipc window:close-context-menu");
      return true;
    },
    "window:zoom-in": async () => {
      state.zoomLevel = stepHubZoomLevel(state.zoomLevel, "in", true);
      notifyCore(CHROME_EVENTS.ZOOM_IN, String(state.zoomLevel));
      onLog(`ipc window:zoom-in -> level=${state.zoomLevel.toFixed(2)}`);
      return state.zoomLevel;
    },
    "window:zoom-out": async () => {
      state.zoomLevel = stepHubZoomLevel(state.zoomLevel, "out", true);
      notifyCore(CHROME_EVENTS.ZOOM_OUT, String(state.zoomLevel));
      onLog(`ipc window:zoom-out -> level=${state.zoomLevel.toFixed(2)}`);
      return state.zoomLevel;
    },
    "window:reset-zoom": async () => {
      state.zoomLevel = stepHubZoomLevel(state.zoomLevel, "reset", true);
      notifyCore(CHROME_EVENTS.ZOOM_RESET, "0");
      onLog("ipc window:reset-zoom -> level=0");
      return state.zoomLevel;
    },
    "app:relaunch": async () => {
      state.relaunchCount += 1;
      notifyCore(CHROME_EVENTS.RELAUNCH_APP, String(state.relaunchCount));
      onLog(`ipc app:relaunch (count=${state.relaunchCount})`);
      return true;
    },
  };

  async function invoke(channel, ...args) {
    const fn = handlers[channel];
    if (!fn) throw new Error(`Unknown chrome IPC channel: ${String(channel)}`);
    return fn(...args);
  }

  const electronNativeAPI = {
    customWindowControls: true,
    getZoomLevel: () => Math.pow(1.2, state.zoomLevel),
    setTitleBarOverlay: (opts) => invoke("window:set-title-bar-overlay", opts),
    minimize: () => invoke("window:minimize"),
    maximize: () => invoke("window:maximize"),
    unmaximize: () => invoke("window:unmaximize"),
    isMaximized: () => invoke("window:is-maximized"),
    close: () => invoke("window:close"),
    toggleDevTools: () => invoke("window:toggle-devtools"),
    showContextMenu: (items) => invoke("window:show-context-menu", items),
    closeContextMenu: () => invoke("window:close-context-menu"),
    zoomIn: () => {
      void invoke("window:zoom-in");
    },
    zoomOut: () => {
      void invoke("window:zoom-out");
    },
    resetZoom: () => {
      void invoke("window:reset-zoom");
    },
    relaunchApp: () => invoke("app:relaunch"),
    onMaximizedChange: (cb) => {
      if (typeof cb !== "function") return () => {};
      state.maximizedListeners.add(cb);
      return () => state.maximizedListeners.delete(cb);
    },
  };

  return { state, handlers, invoke, electronNativeAPI };
}

/*
 * Multi-monitor bridge matching parity/reverse/asar/dist/preload.js:2454-2486,
 * parity/reverse/asar/dist/customPatches.js:1751-1797 (shell-grid-0016..0028),
 * and /home/user/src/agentic-patches/patches/antigravity/multiMonitor.js.
 */
const MM_STORAGE_KEY = "csg:multi-monitor:v1";
const MM_CHANNEL_NAME = "csg-multi-monitor";
const MM_VALID_WORKFLOW_MODES = new Set([
  "active-vs-inactive",
  "even-split",
  "focused-primary",
  "custom-ratio",
]);
const MM_VALID_MONITORS = new Set(["primary", "secondary"]);
const MM_RESERVED_ROUTE_SEGMENTS = new Set([
  "new",
  "untitled",
  "settings",
  "home",
  "login",
  "onboarding",
]);

export const DEFAULT_MULTI_MONITOR_CONFIG = Object.freeze({
  enabled: false,
  workflowMode: "even-split",
  primaryDisplayId: null,
  secondaryDisplayId: null,
  activeMonitor: "primary",
  splitRatio: 0.5,
  rearrangeOnChat: false,
  rearrangeOnIdle: false,
  idleDemoteDelaySec: 45,
  pinFocusedToActive: true,
  maxPanesPerMonitor: 0,
  hideSecondarySidebar: true,
  taskbarAware: true,
  windowMarginPx: 0,
  allowSingleMonitorSplit: true,
  autoEnableOnStartup: false,
  syncCloseMerge: true,
  swapMonitors: false,
  primaryMonitorId: "display-1",
  secondaryMonitorId: "display-2",
  autoRebalance: true,
  maxPanesPerWindow: 2,
});

function mmClampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num < min) return min;
  if (num > max) return max;
  return num;
}

function mmNormalizeDisplayId(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

function mmOppositeMonitor(side) {
  return side === "secondary" ? "primary" : "secondary";
}

function mmSafeDecode(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function mmDedupeIds(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const out = [];
  const seen = new Set();
  for (const item of rawIds) {
    if (typeof item !== "string" && typeof item !== "number") continue;
    const id = String(item).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function sanitizeMultiMonitorConfig(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const bool = (key, alias) => {
    if (typeof src[key] === "boolean") return src[key];
    if (alias && typeof src[alias] === "boolean") return src[alias];
    return DEFAULT_MULTI_MONITOR_CONFIG[key];
  };
  const numWithAlias = (key, alias) => {
    if (src[key] !== undefined && src[key] !== null && Number.isFinite(Number(src[key]))) {
      return Number(src[key]);
    }
    if (alias && src[alias] !== undefined && src[alias] !== null && Number.isFinite(Number(src[alias]))) {
      return Number(src[alias]);
    }
    return undefined;
  };
  const workflowMode = MM_VALID_WORKFLOW_MODES.has(src.workflowMode)
    ? src.workflowMode
    : DEFAULT_MULTI_MONITOR_CONFIG.workflowMode;
  const activeMonitor = MM_VALID_MONITORS.has(src.activeMonitor)
    ? src.activeMonitor
    : DEFAULT_MULTI_MONITOR_CONFIG.activeMonitor;
  const maxPanesRaw = Number(src.maxPanesPerMonitor);
  const maxPanesPerMonitor =
    Number.isFinite(maxPanesRaw) && maxPanesRaw >= 0
      ? Math.floor(maxPanesRaw)
      : DEFAULT_MULTI_MONITOR_CONFIG.maxPanesPerMonitor;
  let splitRatioRaw = numWithAlias("splitRatio");
  if (splitRatioRaw !== undefined && splitRatioRaw > 1) {
    splitRatioRaw = splitRatioRaw / 100;
  }
  const primaryMonitorId =
    typeof src.primaryMonitorId === "string" && src.primaryMonitorId.trim()
      ? src.primaryMonitorId.trim()
      : DEFAULT_MULTI_MONITOR_CONFIG.primaryMonitorId;
  const secondaryMonitorId =
    typeof src.secondaryMonitorId === "string" && src.secondaryMonitorId.trim()
      ? src.secondaryMonitorId.trim()
      : DEFAULT_MULTI_MONITOR_CONFIG.secondaryMonitorId;
  const maxPanesPerWindowRaw = Number(src.maxPanesPerWindow);
  const maxPanesPerWindow =
    Number.isFinite(maxPanesPerWindowRaw) && maxPanesPerWindowRaw >= 1
      ? Math.floor(maxPanesPerWindowRaw)
      : DEFAULT_MULTI_MONITOR_CONFIG.maxPanesPerWindow;

  return {
    enabled: bool("enabled"),
    workflowMode,
    primaryDisplayId: mmNormalizeDisplayId(src.primaryDisplayId),
    secondaryDisplayId: mmNormalizeDisplayId(src.secondaryDisplayId),
    activeMonitor,
    splitRatio: mmClampNumber(splitRatioRaw, 0.25, 0.75, DEFAULT_MULTI_MONITOR_CONFIG.splitRatio),
    rearrangeOnChat: bool("rearrangeOnChat", "promoteOnChat"),
    rearrangeOnIdle: bool("rearrangeOnIdle", "demoteOnIdle"),
    idleDemoteDelaySec: Math.round(
      mmClampNumber(
        numWithAlias("idleDemoteDelaySec", "idleGraceSeconds"),
        0,
        600,
        DEFAULT_MULTI_MONITOR_CONFIG.idleDemoteDelaySec
      )
    ),
    pinFocusedToActive: bool("pinFocusedToActive", "promoteOnFocus"),
    maxPanesPerMonitor,
    hideSecondarySidebar: bool("hideSecondarySidebar"),
    taskbarAware: bool("taskbarAware"),
    windowMarginPx: Math.round(
      mmClampNumber(
        numWithAlias("windowMarginPx", "edgeMarginPx"),
        0,
        32,
        DEFAULT_MULTI_MONITOR_CONFIG.windowMarginPx
      )
    ),
    allowSingleMonitorSplit: bool("allowSingleMonitorSplit"),
    autoEnableOnStartup: bool("autoEnableOnStartup"),
    syncCloseMerge: bool("syncCloseMerge", "mergeOnSecondaryClose"),
    swapMonitors: bool("swapMonitors"),
    primaryMonitorId,
    secondaryMonitorId,
    autoRebalance: bool("autoRebalance"),
    maxPanesPerWindow,
  };
}

export function parseHubUrlConversations(urlOrPath) {
  if (typeof urlOrPath !== "string" || !urlOrPath.trim()) {
    return { ids: [], focusedId: null };
  }
  let parsed;
  try {
    parsed = new URL(urlOrPath.trim(), "http://127.0.0.1");
  } catch {
    return { ids: [], focusedId: null };
  }
  const pathname = parsed.pathname || "/";
  const match = /^\/c\/([^/?#]+)\/?$/.exec(pathname);
  const rawIds = [];
  if (match && match[1]) {
    const decodedSegment = mmSafeDecode(match[1]);
    for (const part of decodedSegment.split("+")) {
      const id = mmSafeDecode(part).trim();
      if (id && !MM_RESERVED_ROUTE_SEGMENTS.has(id.toLowerCase())) rawIds.push(id);
    }
  }
  const ids = mmDedupeIds(rawIds);
  const rawFocused = parsed.searchParams.get("focused");
  const trimmedFocused = typeof rawFocused === "string" ? rawFocused.trim() : "";
  const focusedId = trimmedFocused && ids.includes(trimmedFocused) ? trimmedFocused : null;
  return { ids, focusedId };
}

/*
 * Builds a clean pop-out URL for primary/secondary windows while preserving
 * ?api= and ?remote= routing query parameters from the base URL.
 */
export function buildMultiMonitorPopoutUrl(baseUrl, options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const fallbackBase =
    typeof window !== "undefined" && window.location && typeof window.location.href === "string"
      ? window.location.href
      : "http://127.0.0.1/";
  const rawBase = typeof baseUrl === "string" && baseUrl.trim() ? baseUrl.trim() : fallbackBase;
  let parsed;
  try {
    parsed = new URL(rawBase, fallbackBase);
  } catch {
    parsed = new URL("http://127.0.0.1/");
  }

  const out = new URL(parsed.origin + parsed.pathname);
  const preservedApi =
    opts.api !== undefined ? opts.api : parsed.searchParams.get("api");
  const preservedRemote =
    opts.remote !== undefined ? opts.remote : parsed.searchParams.get("remote");
  if (typeof preservedApi === "string" && preservedApi.trim()) {
    out.searchParams.set("api", preservedApi.trim());
  }
  if (typeof preservedRemote === "string" && preservedRemote.trim()) {
    out.searchParams.set("remote", preservedRemote.trim());
  }

  if (Array.isArray(opts.ids)) {
    const cleanIds = mmDedupeIds(opts.ids).filter(
      (id) => !MM_RESERVED_ROUTE_SEGMENTS.has(id.toLowerCase())
    );
    if (cleanIds.length === 0) {
      out.pathname = "/";
    } else {
      out.pathname = `/c/${cleanIds.map((id) => encodeURIComponent(id)).join("+")}`;
      const focus = typeof opts.focusedId === "string" ? opts.focusedId.trim() : "";
      if (focus && cleanIds.includes(focus)) {
        out.searchParams.set("focused", focus);
      }
    }
  } else if (typeof opts.focusedId === "string" && opts.focusedId.trim()) {
    const existing = parseHubUrlConversations(parsed.href);
    if (existing.ids.includes(opts.focusedId.trim())) {
      out.searchParams.set("focused", opts.focusedId.trim());
    }
  }

  if (MM_VALID_MONITORS.has(opts.role)) {
    out.searchParams.set("mmRole", opts.role);
  }
  if (opts.hideSidebar === true) {
    out.searchParams.set("hideSidebar", "1");
  }

  return out.toString();
}

function mmPartitionIds({ allIds, pinned, lastActivity, config, now } = {}) {
  const cfg = sanitizeMultiMonitorConfig(config);
  const ids = mmDedupeIds(allIds);
  const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const pinnedMap = pinned && typeof pinned === "object" ? pinned : {};
  const activityMap = lastActivity && typeof lastActivity === "object" ? lastActivity : {};
  const idleWindowMs = Math.max(cfg.idleDemoteDelaySec, 15) * 1000;

  const getTs = (id) => {
    const entry = activityMap[id];
    if (typeof entry === "number" && Number.isFinite(entry)) return entry;
    if (entry && typeof entry === "object") {
      return Math.max(Number(entry.lastFocusAt) || 0, Number(entry.lastChatAt) || 0);
    }
    return 0;
  };

  let mostRecentId = null;
  let maxTs = -1;
  for (const id of ids) {
    const val = getTs(id);
    if (val > maxTs) {
      maxTs = val;
      mostRecentId = id;
    }
  }

  const explicitPrimary = [];
  const explicitSecondary = [];
  const unpinned = [];
  for (const id of ids) {
    const side = pinnedMap[id];
    if (side === "primary") explicitPrimary.push(id);
    else if (side === "secondary") explicitSecondary.push(id);
    else unpinned.push(id);
  }

  let primary = [];
  let secondary = [];

  if (cfg.workflowMode === "custom-ratio") {
    if (unpinned.length === 1) {
      primary = [unpinned[0]];
    } else if (unpinned.length > 1) {
      let count = Math.max(1, Math.round(unpinned.length * cfg.splitRatio));
      if (count >= unpinned.length) count = unpinned.length - 1;
      primary = unpinned.slice(0, count);
      secondary = unpinned.slice(count);
    }
  } else if (cfg.workflowMode === "focused-primary") {
    const focusId =
      mostRecentId && unpinned.includes(mostRecentId) ? mostRecentId : unpinned[0] || null;
    const target = cfg.activeMonitor;
    for (const id of unpinned) {
      const side = id === focusId ? target : mmOppositeMonitor(target);
      if (side === "primary") primary.push(id);
      else secondary.push(id);
    }
  } else if (cfg.workflowMode === "active-vs-inactive") {
    const activeSide = cfg.activeMonitor;
    const inactiveSide = mmOppositeMonitor(activeSide);
    for (const id of unpinned) {
      const entry = activityMap[id];
      const isRunning =
        entry &&
        typeof entry === "object" &&
        (entry.runState === "RUN_STATE_RUNNING" || entry.runState === "RUN_STATE_CANCELLING");
      const lastChatAt = entry && typeof entry === "object" ? Number(entry.lastChatAt) || 0 : 0;
      const isRecentChat =
        cfg.rearrangeOnChat && lastChatAt > 0 && ts - lastChatAt <= idleWindowMs;
      const isFocusedActive = cfg.pinFocusedToActive && id === mostRecentId;
      const side = isRunning || isRecentChat || isFocusedActive ? activeSide : inactiveSide;
      if (side === "primary") primary.push(id);
      else secondary.push(id);
    }
  } else {
    const splitIdx = Math.ceil(unpinned.length / 2);
    primary = unpinned.slice(0, splitIdx);
    secondary = unpinned.slice(splitIdx);
  }

  if (explicitPrimary.length > 0 || explicitSecondary.length > 0) {
    const pSet = new Set([...explicitPrimary, ...primary]);
    const sSet = new Set([...explicitSecondary, ...secondary]);
    primary = ids.filter((id) => pSet.has(id));
    secondary = ids.filter((id) => sSet.has(id));
  }

  if (ids.length === 1) {
    primary = [ids[0]];
    secondary = [];
  } else if (ids.length >= 2 && (primary.length === 0 || secondary.length === 0)) {
    const hasExplicitPin = ids.some((id) => MM_VALID_MONITORS.has(pinnedMap[id]));
    if (!hasExplicitPin || primary.length === 0) {
      const ordered = [];
      if (mostRecentId && ids.includes(mostRecentId)) ordered.push(mostRecentId);
      for (const id of ids) {
        if (!ordered.includes(id)) ordered.push(id);
      }
      const splitIdx = Math.ceil(ordered.length / 2);
      primary = ordered.slice(0, splitIdx);
      secondary = ordered.slice(splitIdx);
    }
  }

  if (cfg.maxPanesPerMonitor > 0) {
    const cap = cfg.maxPanesPerMonitor;
    if (primary.length > cap) {
      secondary.push(...primary.splice(cap));
    } else if (secondary.length > cap && primary.length < cap) {
      primary.push(...secondary.splice(cap, cap - primary.length));
    }
  }

  return { primary, secondary };
}

function getDefaultStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage;
  } catch {}
  return null;
}

function getDefaultBroadcastChannelCtor() {
  if (typeof window !== "undefined" && typeof window.BroadcastChannel === "function") {
    return window.BroadcastChannel;
  }
  if (typeof globalThis !== "undefined" && typeof globalThis.BroadcastChannel === "function") {
    return globalThis.BroadcastChannel;
  }
  return null;
}

function makeInstanceId() {
  return `mm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createMultiMonitorBridge(onLog = () => {}, options = {}) {
  const opts = options && typeof options === "object" ? options : {};
  const storageKey =
    typeof opts.storageKey === "string" && opts.storageKey.trim()
      ? opts.storageKey.trim()
      : MM_STORAGE_KEY;
  const channelName =
    typeof opts.channelName === "string" && opts.channelName.trim()
      ? opts.channelName.trim()
      : MM_CHANNEL_NAME;
  const storage = opts.storage !== undefined ? opts.storage : getDefaultStorage();
  const BroadcastChannelCtor =
    opts.BroadcastChannel !== undefined
      ? opts.BroadcastChannel
      : getDefaultBroadcastChannelCtor();
  const instanceId = makeInstanceId();

  const initialRole = (() => {
    if (MM_VALID_MONITORS.has(opts.windowRole)) return opts.windowRole;
    if (typeof window !== "undefined" && window.location && typeof window.location.search === "string") {
      try {
        const sp = new URLSearchParams(window.location.search);
        const r = sp.get("mmRole");
        if (MM_VALID_MONITORS.has(r)) return r;
      } catch {}
    }
    return "primary";
  })();

  const state = {
    enabled: false,
    windowRole: initialRole,
    config: { ...DEFAULT_MULTI_MONITOR_CONFIG },
    panes: {
      primary: [],
      secondary: [],
    },
    pinned: {},
    lastActivity: {},
    resnapCount: 0,
    rebalanceCount: 0,
    epoch: 0,
  };

  function hydrateFromObject(raw) {
    if (!raw || typeof raw !== "object") return false;
    if (typeof raw.enabled === "boolean") state.enabled = raw.enabled;
    if (raw.config && typeof raw.config === "object") {
      state.config = sanitizeMultiMonitorConfig({
        ...state.config,
        ...raw.config,
        enabled: state.enabled,
      });
    }
    if (raw.panes && typeof raw.panes === "object") {
      if (Array.isArray(raw.panes.primary)) state.panes.primary = mmDedupeIds(raw.panes.primary);
      if (Array.isArray(raw.panes.secondary)) state.panes.secondary = mmDedupeIds(raw.panes.secondary);
    }
    if (raw.pinned && typeof raw.pinned === "object" && !Array.isArray(raw.pinned)) {
      const nextPinned = {};
      for (const [id, side] of Object.entries(raw.pinned)) {
        if (MM_VALID_MONITORS.has(side)) nextPinned[id] = side;
      }
      state.pinned = nextPinned;
    }
    if (raw.lastActivity && typeof raw.lastActivity === "object" && !Array.isArray(raw.lastActivity)) {
      state.lastActivity = { ...raw.lastActivity };
    }
    if (Number.isFinite(Number(raw.resnapCount)) && Number(raw.resnapCount) >= 0) {
      state.resnapCount = Math.floor(Number(raw.resnapCount));
    }
    if (Number.isFinite(Number(raw.rebalanceCount)) && Number(raw.rebalanceCount) >= 0) {
      state.rebalanceCount = Math.floor(Number(raw.rebalanceCount));
    }
    if (Number.isFinite(Number(raw.epoch)) && Number(raw.epoch) >= state.epoch) {
      state.epoch = Math.floor(Number(raw.epoch));
    }
    return true;
  }

  function loadPersistedState() {
    if (!storage || typeof storage.getItem !== "function") return false;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return hydrateFromObject(parsed);
    } catch {
      return false;
    }
  }

  function serializeForSync() {
    return {
      enabled: state.enabled,
      config: { ...state.config, enabled: state.enabled },
      panes: {
        primary: [...state.panes.primary],
        secondary: [...state.panes.secondary],
      },
      pinned: { ...state.pinned },
      lastActivity: { ...state.lastActivity },
      resnapCount: state.resnapCount,
      rebalanceCount: state.rebalanceCount,
      epoch: state.epoch,
    };
  }

  function persistState() {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
      storage.setItem(storageKey, JSON.stringify(serializeForSync()));
    } catch {}
  }

  const stateListeners = new Set();
  const applyPanesListeners = new Set();

  function emitState() {
    const snap = structuredClone(state);
    for (const cb of stateListeners) {
      try {
        cb(snap);
      } catch (_e) {}
    }
  }

  function emitApplyPanes(extra = {}) {
    const payload = {
      primary: [...state.panes.primary],
      secondary: [...state.panes.secondary],
      pinned: { ...state.pinned },
      epoch: state.epoch,
      ...extra,
    };
    for (const cb of applyPanesListeners) {
      try {
        cb(payload);
      } catch (_e) {}
    }
  }

  let channel = null;
  function postSyncMessage(type, payload) {
    if (!channel || typeof channel.postMessage !== "function") return;
    try {
      channel.postMessage({
        type,
        senderId: instanceId,
        epoch: state.epoch,
        payload,
      });
    } catch {}
  }

  function commitAndSync({ applyPanes = false, reason = "update" } = {}) {
    state.epoch += 1;
    state.config.enabled = state.enabled;
    persistState();
    const syncSnapshot = serializeForSync();
    postSyncMessage("state", syncSnapshot);
    if (applyPanes) {
      const panePayload = {
        primary: [...state.panes.primary],
        secondary: [...state.panes.secondary],
        pinned: { ...state.pinned },
        epoch: state.epoch,
        reason,
      };
      emitApplyPanes(panePayload);
      postSyncMessage("apply-panes", panePayload);
    }
    emitState();
  }

  function handleIncomingMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.senderId === instanceId) return;
    if (msg.type === "state" && msg.payload) {
      const incomingEpoch = Number(msg.payload.epoch);
      if (Number.isFinite(incomingEpoch) && incomingEpoch < state.epoch) return;
      if (hydrateFromObject(msg.payload)) {
        emitState();
      }
    } else if (msg.type === "apply-panes" && msg.payload) {
      const incomingEpoch = Number(msg.payload.epoch);
      if (Number.isFinite(incomingEpoch) && incomingEpoch < state.epoch) return;
      if (Number.isFinite(incomingEpoch)) state.epoch = incomingEpoch;
      if (Array.isArray(msg.payload.primary)) state.panes.primary = mmDedupeIds(msg.payload.primary);
      if (Array.isArray(msg.payload.secondary)) state.panes.secondary = mmDedupeIds(msg.payload.secondary);
      if (msg.payload.pinned && typeof msg.payload.pinned === "object") {
        state.pinned = { ...msg.payload.pinned };
      }
      emitApplyPanes(msg.payload);
      emitState();
    }
  }

  loadPersistedState();

  if (typeof BroadcastChannelCtor === "function") {
    try {
      channel = new BroadcastChannelCtor(channelName);
      if (typeof channel.addEventListener === "function") {
        channel.addEventListener("message", (ev) => handleIncomingMessage(ev?.data));
      } else {
        channel.onmessage = (ev) => handleIncomingMessage(ev?.data);
      }
    } catch {
      channel = null;
    }
  }

  const onStorageEvent = (ev) => {
    if (!ev || ev.key !== storageKey || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue);
      const incomingEpoch = Number(parsed?.epoch);
      if (Number.isFinite(incomingEpoch) && incomingEpoch <= state.epoch) return;
      if (hydrateFromObject(parsed)) {
        emitState();
      }
    } catch {}
  };
  const hasWindowStorageEvents =
    typeof window !== "undefined" && typeof window.addEventListener === "function";
  if (hasWindowStorageEvents) {
    window.addEventListener("storage", onStorageEvent);
  }

  function resolveBaseUrl(overrideUrl) {
    if (typeof overrideUrl === "string" && overrideUrl.trim()) return overrideUrl.trim();
    if (typeof opts.baseUrl === "string" && opts.baseUrl.trim()) return opts.baseUrl.trim();
    if (typeof window !== "undefined" && window.location && typeof window.location.href === "string") {
      return window.location.href;
    }
    return "http://127.0.0.1/";
  }

  const bridge = {
    get active() {
      return state.enabled === true;
    },
    getState: async () => structuredClone(state),
    setEnabled: async (enabled) => {
      state.enabled = Boolean(enabled);
      commitAndSync({ reason: "set-enabled" });
      notifyCore(CHROME_EVENTS.MM_TOGGLE_ENABLED, String(state.enabled));
      onLog(`agy-multimonitor:set-enabled -> ${state.enabled}`);
      return structuredClone(state);
    },
    updateConfig: async (partial) => {
      if (!partial || typeof partial !== "object") {
        throw new TypeError("updateConfig expects an object");
      }
      const next = sanitizeMultiMonitorConfig({ ...state.config, ...partial });
      state.config = next;
      if (Object.prototype.hasOwnProperty.call(partial, "enabled")) {
        state.enabled = next.enabled;
      }
      commitAndSync({ reason: "config-update" });
      onLog("agy-multimonitor:update-config");
      return structuredClone(state);
    },
    swapMonitors: async () => {
      state.config.activeMonitor = mmOppositeMonitor(state.config.activeMonitor);
      const tmp = state.config.primaryMonitorId;
      state.config.primaryMonitorId = state.config.secondaryMonitorId;
      state.config.secondaryMonitorId = tmp;
      if (
        state.config.primaryDisplayId !== null &&
        state.config.secondaryDisplayId !== null &&
        state.config.primaryDisplayId !== state.config.secondaryDisplayId
      ) {
        const tmpDisp = state.config.primaryDisplayId;
        state.config.primaryDisplayId = state.config.secondaryDisplayId;
        state.config.secondaryDisplayId = tmpDisp;
      } else {
        state.config.swapMonitors = !state.config.swapMonitors;
      }
      commitAndSync({ reason: "swap" });
      notifyCore(CHROME_EVENTS.MM_SWAP_MONITORS, state.config.primaryMonitorId);
      onLog(
        `agy-multimonitor:swap -> primary=${state.config.primaryMonitorId}, secondary=${state.config.secondaryMonitorId}`
      );
      return structuredClone(state);
    },
    resnapWindows: async () => {
      state.resnapCount += 1;
      commitAndSync({ reason: "resnap" });
      notifyCore(CHROME_EVENTS.MM_RESNAP, String(state.resnapCount));
      onLog(`agy-multimonitor:resnap (count=${state.resnapCount})`);
      return structuredClone(state);
    },
    reportActivity: async (payload) => {
      if (payload && typeof payload === "object") {
        if (payload.kind === "run-states" && payload.states && typeof payload.states === "object") {
          for (const [rawId, runState] of Object.entries(payload.states)) {
            const sid = String(rawId || "").trim();
            if (!sid) continue;
            const prev = state.lastActivity[sid];
            const base = prev && typeof prev === "object" ? { ...prev } : {};
            base.runState = typeof runState === "string" ? runState : null;
            state.lastActivity[sid] = base;
          }
          persistState();
          return { ok: true };
        }
        const convId =
          typeof payload.conversationId === "string" && payload.conversationId.trim()
            ? payload.conversationId.trim()
            : typeof payload.id === "string" && payload.id.trim()
              ? payload.id.trim()
              : "";
        if (convId) {
          const ts = Number.isFinite(Number(payload.timestamp))
            ? Number(payload.timestamp)
            : Date.now();
          if (
            payload.runState !== undefined ||
            payload.chatted ||
            payload.focused ||
            payload.kind === "chat-sent" ||
            payload.kind === "focused"
          ) {
            const prev = state.lastActivity[convId];
            const base = prev && typeof prev === "object" ? { ...prev } : {};
            if (payload.runState !== undefined) {
              base.runState = typeof payload.runState === "string" ? payload.runState : null;
            }
            if (payload.chatted || payload.kind === "chat-sent") base.lastChatAt = ts;
            if (payload.focused || payload.kind === "focused") base.lastFocusAt = ts;
            state.lastActivity[convId] = base;
          } else {
            state.lastActivity[convId] = ts;
          }
          persistState();
        }
      }
      return { ok: true };
    },
    reportWindowPanes: async (payload) => {
      if (payload && typeof payload === "object") {
        const rawSide = payload.role || payload.side;
        const side = rawSide === "secondary" ? "secondary" : "primary";
        const rawIds = Array.isArray(payload.ids)
          ? payload.ids
          : Array.isArray(payload.panes)
            ? payload.panes
            : null;
        if (rawIds) {
          state.panes[side] = mmDedupeIds(rawIds);
        }
        if (typeof payload.focusedId === "string" && payload.focusedId.trim()) {
          const fId = payload.focusedId.trim();
          const prev = state.lastActivity[fId];
          const base = prev && typeof prev === "object" ? { ...prev } : {};
          base.lastFocusAt = Date.now();
          state.lastActivity[fId] = base;
        }
      }
      commitAndSync({ reason: "report-window-panes" });
      return { ok: true };
    },
    pinConversation: async (conversationId, side) => {
      if (typeof conversationId !== "string" || !conversationId) {
        throw new TypeError("pinConversation expects a non-empty conversationId");
      }
      if (side === null || side === undefined) {
        delete state.pinned[conversationId];
      } else {
        const target = side === "secondary" ? "secondary" : "primary";
        state.pinned[conversationId] = target;
      }
      commitAndSync({ reason: "pin" });
      onLog(`agy-multimonitor:pin ${conversationId} -> ${String(side)}`);
      return structuredClone(state);
    },
    moveConversation: async (conversationId, targetSide) => {
      if (typeof conversationId !== "string" || !conversationId) {
        throw new TypeError("moveConversation expects a non-empty conversationId");
      }
      const dst = targetSide === "secondary" ? "secondary" : "primary";
      const src = dst === "secondary" ? "primary" : "secondary";
      state.panes[src] = state.panes[src].filter((id) => id !== conversationId);
      if (!state.panes[dst].includes(conversationId)) {
        state.panes[dst].push(conversationId);
      }
      commitAndSync({ applyPanes: true, reason: "move" });
      onLog(`agy-multimonitor:move ${conversationId} -> ${dst}`);
      return structuredClone(state);
    },
    rebalanceNow: async () => {
      const all = mmDedupeIds([...state.panes.primary, ...state.panes.secondary]);
      const partitioned = mmPartitionIds({
        allIds: all,
        pinned: state.pinned,
        lastActivity: state.lastActivity,
        config: state.config,
      });
      state.panes.primary = partitioned.primary;
      state.panes.secondary = partitioned.secondary;
      state.rebalanceCount += 1;
      commitAndSync({ applyPanes: true, reason: "rebalance" });
      notifyCore(
        CHROME_EVENTS.MM_REBALANCE,
        `${partitioned.primary.length}:${partitioned.secondary.length}`
      );
      onLog(
        `agy-multimonitor:rebalance -> primary=${partitioned.primary.length}, secondary=${partitioned.secondary.length}`
      );
      return structuredClone(state);
    },
    buildPopoutUrl: (popoutOpts = {}) => {
      const role = MM_VALID_MONITORS.has(popoutOpts.role) ? popoutOpts.role : "secondary";
      const ids = Array.isArray(popoutOpts.ids) ? popoutOpts.ids : state.panes[role];
      return buildMultiMonitorPopoutUrl(resolveBaseUrl(popoutOpts.baseUrl), {
        ...popoutOpts,
        role,
        ids,
        hideSidebar:
          popoutOpts.hideSidebar !== undefined
            ? popoutOpts.hideSidebar
            : role === "secondary" && state.config.hideSecondarySidebar,
      });
    },
    openSecondaryWindow: (openOpts = {}) => {
      const url = bridge.buildPopoutUrl({ ...openOpts, role: "secondary" });
      const targetName = openOpts.target || "csg-mm-secondary";
      const features =
        openOpts.features || "noopener=no,noreferrer=no,width=1280,height=800";
      if (typeof window !== "undefined" && typeof window.open === "function") {
        const win = window.open(url, targetName, features);
        return { url, opened: Boolean(win), window: win || null };
      }
      return { url, opened: false, window: null };
    },
    onStateChange: (callback) => {
      if (typeof callback !== "function") return () => {};
      stateListeners.add(callback);
      return () => stateListeners.delete(callback);
    },
    onApplyPanes: (callback) => {
      if (typeof callback !== "function") return () => {};
      applyPanesListeners.add(callback);
      return () => applyPanesListeners.delete(callback);
    },
    dispose: () => {
      stateListeners.clear();
      applyPanesListeners.clear();
      if (channel && typeof channel.close === "function") {
        try {
          channel.close();
        } catch {}
      }
      channel = null;
      if (hasWindowStorageEvents && typeof window.removeEventListener === "function") {
        window.removeEventListener("storage", onStorageEvent);
      }
    },
  };

  return { state, bridge };
}

/* Numeric surface ID registered in src/web/csg_uikit.h (CSG_SURF_ID_CHROME = 27) */
export const CHROME_SURFACE_ID = 27;

export function getChromeSurfaceId() {
  if (typeof window !== "undefined") {
    const map = window.CSG_SURFACE_IDS || window.CSG_SURFACES;
    const raw = map && map.chrome;
    if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  }
  return CHROME_SURFACE_ID;
}

export function shouldUseCustomChrome() {
  if (typeof window === "undefined") return false;
  try {
    const applier = window.CSGVdomApplier;
    return Boolean(applier && typeof applier.shouldUseCustom === "function" && applier.shouldUseCustom("chrome"));
  } catch (_e) {
    return false;
  }
}

export function mountChromeSurfaceAB(containerEl = null, options = {}) {
  const surfaceId = getChromeSurfaceId();
  if (!shouldUseCustomChrome()) {
    return { mode: "js", surfaceId };
  }
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { mode: "js", surfaceId, fallback: true };
  }
  const applier = window.CSGVdomApplier;
  if (!applier || typeof applier.mountSurface !== "function") {
    return { mode: "js", surfaceId, fallback: true };
  }
  let target = containerEl || document.getElementById("csg-slot-chrome-vdom");
  if (!target && document.body && typeof document.createElement === "function") {
    target = document.createElement("div");
    target.id = "csg-slot-chrome-vdom";
    target.dataset.owner = "ui-chrome-vdom";
    target.dataset.abMode = "custom";
    target.hidden = true;
    document.body.appendChild(target);
  }
  if (!target) {
    return { mode: "js", surfaceId, fallback: true };
  }
  try {
    target.dataset.abMode = "custom";
    delete target.dataset.abFallback;
    const pending = Promise.resolve(applier.mountSurface(surfaceId, target, options)).then(
      (res) => {
        if (!res || !(res.patchLen > 0)) {
          target.dataset.abFallback = "js";
          return { mode: "js", surfaceId, fallback: true, result: res || null };
        }
        return { mode: "custom", surfaceId, result: res };
      },
      () => {
        target.dataset.abFallback = "js";
        return { mode: "js", surfaceId, fallback: true };
      }
    );
    return { mode: "custom", surfaceId, pending };
  } catch (_e) {
    target.dataset.abFallback = "js";
    return { mode: "js", surfaceId, fallback: true };
  }
}

/*
 * DOM hydration for web/ui/chrome/index.html
 */
export function hydrateChrome() {
  if (typeof document === "undefined") return null;
  if (window.__csgChromeBooted) return window.__csgChromeBooted;
  const body = document.body;

  const abCustom = shouldUseCustomChrome();
  let abMount = { mode: "js", surfaceId: getChromeSurfaceId() };
  if (abCustom) {
    body.dataset.abMode = "custom";
    abMount = mountChromeSurfaceAB();
  } else {
    delete body.dataset.abMode;
  }

  const ipc = createChromeIpcBridge();
  const mm = createMultiMonitorBridge();
  window.electronNativeAPI = ipc.electronNativeAPI;
  window.agyMultiMonitorBridge = mm.bridge;

  const setGlyph = (btn, kind) => {
    const svg = btn?.querySelector("svg");
    if (svg) svg.innerHTML = WINDOW_CONTROL_GLYPHS[kind];
  };

  const btnMin = document.querySelector('[data-testid="window-control-minimize"]');
  const btnMax = document.querySelector('[data-testid="window-control-maximize"]');
  const btnClose = document.querySelector('[data-testid="window-control-close"]');

  ipc.electronNativeAPI.onMaximizedChange((isMax) => {
    body.dataset.windowMaximized = isMax ? "true" : "false";
    if (btnMax) {
      btnMax.setAttribute("aria-label", isMax ? "Restore" : "Maximize");
      btnMax.setAttribute("title", isMax ? "Restore" : "Maximize");
      setGlyph(btnMax, isMax ? "restore" : "maximize");
    }
  });

  if (btnMin) {
    btnMin.addEventListener("mousedown", (e) => e.preventDefault());
    btnMin.addEventListener("click", () => ipc.electronNativeAPI.minimize());
  }
  if (btnMax) {
    btnMax.addEventListener("mousedown", (e) => e.preventDefault());
    btnMax.addEventListener("click", async () => {
      const isMax = await ipc.electronNativeAPI.isMaximized();
      if (isMax) await ipc.electronNativeAPI.unmaximize();
      else await ipc.electronNativeAPI.maximize();
    });
  }
  if (btnClose) {
    btnClose.addEventListener("mousedown", (e) => e.preventDefault());
    btnClose.addEventListener("click", () => ipc.electronNativeAPI.close());
  }

  /* Sidebar & aux panel toggles inside .agy-shell */
  const sidebarToggle = document.querySelector('[data-testid="sidebar-toggle"]');
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      const collapsed = body.dataset.sidebarCollapsed === "true";
      body.dataset.sidebarCollapsed = collapsed ? "false" : "true";
      sidebarToggle.setAttribute("aria-expanded", collapsed ? "true" : "false");
      notifyCore(CHROME_EVENTS.SHELL_TOGGLE_SIDEBAR, body.dataset.sidebarCollapsed);
    });
  }

  const searchBtn = document.querySelector('[data-testid="sidebar-search-button"]');
  if (searchBtn) {
    searchBtn.addEventListener("click", () => {
      notifyCore(CHROME_EVENTS.SHELL_OPEN_SEARCH, "search");
    });
  }

  const auxToggle = document.querySelector('[data-testid="toggle-aux-sidebar"]');
  if (auxToggle) {
    auxToggle.addEventListener("click", () => {
      const open = body.dataset.auxOpen === "true";
      body.dataset.auxOpen = open ? "false" : "true";
      auxToggle.setAttribute("aria-expanded", open ? "false" : "true");
      notifyCore(CHROME_EVENTS.SHELL_TOGGLE_AUX_PANEL, body.dataset.auxOpen);
    });
  }

  /* App Logo Menu & Zoom Submenu (main.js:23556-23559) */
  const brandTrigger = document.querySelector('[data-testid="app-logo-menu-trigger"]');
  const appMenu = document.querySelector('[data-testid="app-logo-menu"]');
  const zoomTrigger = document.querySelector('[data-testid="app-logo-menu-zoom-trigger"]');
  const zoomSubmenu = document.querySelector('[data-testid="app-logo-menu-zoom-submenu"]');
  const moreBtn = document.querySelector('[data-testid="titlebar-more-actions"]');
  const moreMenuId = moreBtn?.getAttribute("aria-controls");
  const moreMenu = moreMenuId
    ? document.getElementById(moreMenuId)
    : moreBtn?.parentElement?.querySelector('[role="menu"]') ?? null;
  const ctxPopup = document.querySelector('[data-testid="context-menu-popup"]');
  const ctxSubPopup = document.querySelector('[data-testid="context-menu-submenu-popup"]');

  if (zoomSubmenu) {
    const zoomItems = zoomSubmenu.querySelectorAll('[role="menuitem"]');
    zoomItems[0]?.addEventListener("click", () => {
      ipc.electronNativeAPI.zoomIn();
    });
    zoomItems[1]?.addEventListener("click", () => {
      ipc.electronNativeAPI.zoomOut();
    });
    zoomItems[2]?.addEventListener("click", () => {
      ipc.electronNativeAPI.resetZoom();
    });
  }

  const closeAllMenus = () => {
    [appMenu, zoomSubmenu, moreMenu, ctxPopup, ctxSubPopup].forEach((m) => {
      if (m) m.hidden = true;
    });
    if (brandTrigger) brandTrigger.setAttribute("aria-expanded", "false");
    if (moreBtn) moreBtn.setAttribute("aria-expanded", "false");
  };

  if (brandTrigger && appMenu) {
    brandTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = appMenu.hidden;
      closeAllMenus();
      appMenu.hidden = !willOpen;
      brandTrigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
      notifyCore(CHROME_EVENTS.APP_LOGO_MENU, String(willOpen));
    });
  }

  if (zoomTrigger && zoomSubmenu) {
    zoomTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      zoomSubmenu.hidden = !zoomSubmenu.hidden;
    });
  }

  if (moreBtn && moreMenu) {
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = moreMenu.hidden;
      closeAllMenus();
      moreMenu.hidden = !willOpen;
      moreBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      notifyCore(CHROME_EVENTS.SHELL_MORE_ACTIONS, String(willOpen));
    });
  }

  const copyLinkItem = document.querySelector('[data-testid="title-bar-copy-link-menu-item"]');
  if (copyLinkItem) {
    copyLinkItem.addEventListener("click", () => {
      notifyCore(CHROME_EVENTS.COPY_TITLEBAR_LINK, "copy");
      closeAllMenus();
    });
  }

  /* Context menu & submenu (main.js:6155-6159) */
  const shellEl = document.querySelector(".agy-shell") || document;
  shellEl.addEventListener("contextmenu", (e) => {
    if (!ctxPopup) return;
    e.preventDefault();
    closeAllMenus();
    ctxPopup.style.left = `${Math.min(e.clientX, window.innerWidth - 200)}px`;
    ctxPopup.style.top = `${Math.min(e.clientY, window.innerHeight - 160)}px`;
    ctxPopup.hidden = false;
    const menuItems = Array.from(ctxPopup.querySelectorAll('[role="menuitem"]')).map((el, idx) => ({
      id: el.getAttribute("data-testid") || `item-${idx}`,
      label: (el.textContent || "").trim(),
    }));
    if (menuItems.length > 0) {
      void ipc.electronNativeAPI.showContextMenu(menuItems);
    }
  });

  const ctxSubTriggers = ctxPopup
    ? ctxPopup.querySelectorAll('[role="menuitem"][aria-haspopup="menu"]')
    : [];
  if (ctxPopup) {
    ctxPopup.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeAllMenus();
        void ipc.electronNativeAPI.closeContextMenu();
      }
    });
  }
  if (ctxSubPopup && ctxPopup) {
    ctxSubTriggers.forEach((trigger) => {
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        const r = ctxPopup.getBoundingClientRect();
        ctxSubPopup.style.left = `${Math.min(r.right - 4, window.innerWidth - 180)}px`;
        ctxSubPopup.style.top = `${r.top + 32}px`;
        ctxSubPopup.hidden = !ctxSubPopup.hidden;
      });
    });
  }

  document.addEventListener("click", closeAllMenus);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllMenus();
      void ipc.electronNativeAPI.closeContextMenu();
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const action = resolveHubZoomShortcutAction({
        key: e.key,
        code: e.code,
        shift: e.shiftKey,
      });
      if (action === "in") {
        e.preventDefault();
        ipc.electronNativeAPI.zoomIn();
      } else if (action === "out") {
        e.preventDefault();
        ipc.electronNativeAPI.zoomOut();
      } else if (action === "reset") {
        e.preventDefault();
        ipc.electronNativeAPI.resetZoom();
      }
    }
  });

  /* Independent zoom controls: zoomable-media-viewport (main.js:17134-17136), media-modal-zoom-controls (main.js:6256-6258), PDF toolbar-zoom-level (main.js:30844) */
  let mediaViewportPct = 100;
  const mediaPctEls = document.querySelectorAll('[data-testid="media-zoom-percent"]');
  const updateMediaViewportZoom = (pct, eventId) => {
    mediaViewportPct = Math.max(25, Math.min(500, Math.round(pct)));
    mediaPctEls.forEach((el) => {
      el.textContent = `${mediaViewportPct}%`;
    });
    if (eventId !== undefined) notifyCore(eventId, String(mediaViewportPct));
  };
  document.querySelector('[data-testid="media-zoom-in"]')?.addEventListener("click", () =>
    updateMediaViewportZoom(mediaViewportPct + 25, CHROME_EVENTS.MEDIA_ZOOM_IN)
  );
  document.querySelector('[data-testid="media-zoom-out"]')?.addEventListener("click", () =>
    updateMediaViewportZoom(mediaViewportPct - 25, CHROME_EVENTS.MEDIA_ZOOM_OUT)
  );
  document.querySelector('[data-testid="media-zoom-reset"]')?.addEventListener("click", () =>
    updateMediaViewportZoom(100, CHROME_EVENTS.MEDIA_ZOOM_RESET)
  );

  let mediaModalPct = 100;
  const mediaModalResetBtn = document.querySelector('[data-testid="media-modal-zoom-reset"]');
  const updateMediaModalZoom = (pct, eventId) => {
    mediaModalPct = Math.max(25, Math.min(500, Math.round(pct)));
    if (mediaModalResetBtn) mediaModalResetBtn.textContent = `${mediaModalPct}%`;
    if (eventId !== undefined) notifyCore(eventId, String(mediaModalPct));
  };
  document.querySelector('[data-testid="media-modal-zoom-in"]')?.addEventListener("click", () =>
    updateMediaModalZoom(mediaModalPct + 25, CHROME_EVENTS.MODAL_ZOOM_IN)
  );
  document.querySelector('[data-testid="media-modal-zoom-out"]')?.addEventListener("click", () =>
    updateMediaModalZoom(mediaModalPct - 25, CHROME_EVENTS.MODAL_ZOOM_OUT)
  );
  mediaModalResetBtn?.addEventListener("click", () =>
    updateMediaModalZoom(100, CHROME_EVENTS.MODAL_ZOOM_RESET)
  );

  let toolbarZoomPct = 100;
  const toolbarZoomInput = document.querySelector('[data-testid="toolbar-zoom-level"]');
  const updateToolbarZoom = (pct) => {
    toolbarZoomPct = Math.max(25, Math.min(500, Math.round(pct)));
    if (toolbarZoomInput) toolbarZoomInput.value = `${toolbarZoomPct}%`;
    notifyCore(CHROME_EVENTS.TOOLBAR_ZOOM_CHANGE, String(toolbarZoomPct));
  };
  document.querySelector('[data-testid="toolbar-zoom-in"]')?.addEventListener("click", () =>
    updateToolbarZoom(toolbarZoomPct + 25)
  );
  document.querySelector('[data-testid="toolbar-zoom-out"]')?.addEventListener("click", () =>
    updateToolbarZoom(toolbarZoomPct - 25)
  );

  /* SSH Machine Switcher (ui-shell-0001..0002) */
  document.querySelector('[data-testid="ssh-machine-switcher-this-computer"]')?.addEventListener("click", () => {
    notifyCore(CHROME_EVENTS.SSH_SWITCH_LOCAL, "this-computer");
  });

  body.dataset.csgChromeHydrated = "true";
  window.__csgChromeBooted = {
    ipc,
    mm,
    surfaceId: getChromeSurfaceId(),
    getSurfaceId: getChromeSurfaceId,
    shouldUseCustom: shouldUseCustomChrome,
    mountSurfaceAB: mountChromeSurfaceAB,
    ab: abMount,
  };
  window.CSGChrome = window.__csgChromeBooted;
  return window.__csgChromeBooted;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hydrateChrome, { once: true });
  } else {
    hydrateChrome();
  }
}
