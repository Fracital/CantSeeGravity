/*
 * Verbatim Overview + Subagents + Background Tasks panel ported line-by-line
 * from parity/dom/live_rip/chat_thread.html (v2.43.1).
 *
 * Zero invented inline layout styles; uses verbatim Tailwind classes and
 * verbatim Material Symbols SVGs from parity/dom/live_rip/chat_thread.html.
 *
 * Exposes all 14 captured data-testid anchors:
 *   toggle-overview-panel, overview-panel-host, overview-panel-host-gutter,
 *   overview-panel, overview-panel-settled-sentinel, overview-panel-customize-trigger,
 *   overview-panel-row-review, overview-panel-row-review-detail,
 *   overview-panel-row-files, overview-panel-row-terminal, overview-panel-row-plugins,
 *   subagent-node, status-loading-spinner, subagent-stop.
 *
 * Plain ASCII only, zero npm packages.
 */

import { openReviewDiffView } from "./review_diff_view.js";
import { renderSwarmPanel } from "./swarm_panel.js";
import {
  mountWorkspaceFilesView,
  openWorkspaceFilesView
} from "./workspace_files_view.js";
import {
  mountArtifactsView,
  renderArtifactsViewHtml,
  classifyArtifactType,
  filterArtifacts
} from "./artifacts_view.js";
import {
  isImageFilePath,
  mountPhotoViewer,
  openPhotoViewerInAuxPanel,
  PHOTO_VIEWER_TESTIDS
} from "./photo_viewer.js";
import {
  OVERVIEW_HUB_SECTIONS,
  ensureSubagentsTasksStyle,
  filterOverviewSearchItems,
  mountOverviewHub,
  mountSubagentsListView,
  mountSubagentDetailView,
  mountBackgroundTasksListView,
  mountBackgroundTaskDetailView
} from "./subagents_tasks_view.js";
import {
  renderReviewDetail as renderBridgeReviewDetail,
  renderSubagentRow as renderBridgeSubagentRow,
  renderBackgroundTaskRow as renderBridgeBackgroundTaskRow,
  renderGoalRow as renderBridgeGoalRow,
  renderArtifactRow as renderBridgeArtifactRow,
} from "../extracted/astro_surface_bridge.js";

export {
  isImageFilePath,
  mountPhotoViewer,
  openPhotoViewerInAuxPanel,
  PHOTO_VIEWER_TESTIDS,
  OVERVIEW_HUB_SECTIONS,
  ensureSubagentsTasksStyle,
  filterOverviewSearchItems,
  mountOverviewHub,
  mountSubagentsListView,
  mountSubagentDetailView,
  mountBackgroundTasksListView,
  mountBackgroundTaskDetailView
};

export const OVERVIEW_SURFACE_ID = 35; /* CSG_SURF_ID_OVERVIEW */

function resolveOverviewSurfaceId(options) {
  if (options && typeof options.surfaceId === "number") return options.surfaceId;
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (applier && applier.SURFACE_IDS && typeof applier.SURFACE_IDS.overview === "number") {
      return applier.SURFACE_IDS.overview;
    }
    if (typeof window !== "undefined" && window.CSG_SURFACE_IDS && typeof window.CSG_SURFACE_IDS.overview === "number") {
      return window.CSG_SURFACE_IDS.overview;
    }
  } catch {}
  return OVERVIEW_SURFACE_ID;
}

export function getOverviewRenderMode() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (applier && typeof applier.getMode === "function") {
      return applier.getMode("overview");
    }
  } catch {}
  return "js";
}

export function shouldUseCustomOverview() {
  try {
    return (
      typeof window !== "undefined" &&
      Boolean(
        window.CSGVdomApplier &&
        typeof window.CSGVdomApplier.shouldUseCustom === "function" &&
        window.CSGVdomApplier.shouldUseCustom("overview")
      )
    );
  } catch {
    return false;
  }
}

export async function mountOverviewSurfaceAB(containerEl, options = {}) {
  const surfaceId = resolveOverviewSurfaceId(options);
  if (!containerEl || !shouldUseCustomOverview()) {
    return { mode: "js", surfaceId, usedCustom: false };
  }
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") {
    return { mode: "js", surfaceId, usedCustom: false, fallback: true };
  }
  try {
    const res = await applier.mountSurface(surfaceId, containerEl, {
      bindEvents: false,
      ...(options.mountOptions || {})
    });
    if (res && Number(res.patchLen || 0) > 0) {
      if (typeof containerEl.setAttribute === "function") {
        containerEl.setAttribute("data-ab-mode", "custom");
      }
      return { mode: "custom", surfaceId, usedCustom: true, result: res };
    }
  } catch {}
  return { mode: "js", surfaceId, usedCustom: false, fallback: true };
}

export const OVERVIEW_TESTIDS = Object.freeze([
  "toggle-overview-panel",
  "overview-panel-host",
  "overview-panel-host-gutter",
  "overview-panel",
  "overview-panel-settled-sentinel",
  "overview-panel-customize-trigger",
  "overview-panel-row-review",
  "overview-panel-row-review-detail",
  "overview-panel-row-review-diff-stats",
  "overview-panel-row-files",
  "overview-panel-row-terminal",
  "overview-panel-row-plugins",
  "subagent-node",
  "status-loading-spinner",
  "subagent-stop"
]);

const OVERVIEW_STORAGE_KEY = "csg.overview.open";
const OVERVIEW_SECTIONS_STORAGE_KEY = "csg.overview.sections";
const OVERVIEW_COLLAPSE_STORAGE_KEY = "csg.overview.collapsed";
const SIDEBAR_USAGE_STORAGE_KEY = "agy-sidebar-usage-open";

const J2W_OVERVIEW_NODE = Object.freeze({
  subagentInspect: 201,
  subagentStop: 202
});
const J2W_EV_CLICK = 1 << 1;

function dispatchOverviewJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}
const SVG_USAGE_REFRESH = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z"></path></svg>';
const SVG_GOAL_RING = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 animate-spin opacity-50"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"></path></svg>';
const SVG_CHECK_SM = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z"></path></svg>';

const DEFAULT_OVERVIEW_PLUGINS = Object.freeze([
  { id: "android-compose-preview", title: "Android Compose Preview" },
  { id: "android-device-hub", title: "Android Device Hub" },
  { id: "hotbox", title: "Hotbox", auxKind: "Hotbox" },
  { id: "swarm", title: "Swarm", auxKind: "Swarm" }
]);

function mergeOverviewPlugins(plugins) {
  const seen = new Set();
  const merged = [];
  const addItem = (p) => {
    if (!p || typeof p !== "object") return;
    const title = String(p.title || p.name || p.id || "").trim();
    const id = String(p.id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "plugin").trim();
    const key = title.toLowerCase() || id.toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push({
      id,
      title: title || id,
      auxKind: p.auxKind || (key === "hotbox" ? "Hotbox" : key === "swarm" ? "Swarm" : "")
    });
  };
  for (const d of DEFAULT_OVERVIEW_PLUGINS) addItem(d);
  if (Array.isArray(plugins)) {
    for (const p of plugins) addItem(p);
  }
  return merged;
}

export const OVERVIEW_SECTION_ITEMS = Object.freeze([
  { key: "review", label: "Review" },
  { key: "files", label: "Files" },
  { key: "terminal", label: "Terminal" },
  { key: "plugins", label: "Plugins" },
  { key: "subagents", label: "Subagents" },
  { key: "backgroundTasks", label: "Background Tasks" },
  { key: "goals", label: "Goals" },
  { key: "artifacts", label: "Artifacts" }
]);

function defaultSectionPrefs() {
  return {
    review: true,
    files: true,
    terminal: true,
    plugins: true,
    subagents: true,
    backgroundTasks: true,
    goals: true,
    artifacts: true
  };
}

function readSectionPrefs() {
  const base = defaultSectionPrefs();
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(OVERVIEW_SECTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const k of Object.keys(base)) {
            if (typeof parsed[k] === "boolean") base[k] = parsed[k];
          }
        }
      }
    }
  } catch {}
  return base;
}

function writeSectionPrefs(prefs) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(OVERVIEW_SECTIONS_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {}
}

function defaultCollapsePrefs() {
  return {
    subagents: true,
    backgroundTasks: true,
    goals: true,
    artifacts: true
  };
}

function readCollapsePrefs() {
  const base = defaultCollapsePrefs();
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(OVERVIEW_COLLAPSE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const k of Object.keys(base)) {
            if (typeof parsed[k] === "boolean") base[k] = parsed[k];
          }
        }
      }
    }
  } catch {}
  return base;
}

function writeCollapsePrefs(prefs) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(OVERVIEW_COLLAPSE_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {}
}

function renderCollapsibleWrap(key, expanded, innerHtml) {
  return (
    `<div data-overview-collapse="${key}" data-expanded="${expanded ? "true" : "false"}" aria-hidden="${expanded ? "false" : "true"}" ` +
    `style="display: grid; grid-template-rows: ${expanded ? "1fr" : "0fr"}; opacity: ${expanded ? "1" : "0"}; transition: grid-template-rows 200ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), opacity 180ms ease; overflow: hidden;">` +
    `<div style="min-height: 0; overflow: hidden;">${innerHtml}</div>` +
    "</div>"
  );
}

let cachedOverviewUsageData = null;
let cachedOverviewUsageAt = 0;
let inFlightOverviewUsage = null;

function readSsrOverviewState(conversationId) {
  let ssr = null;
  try {
    if (typeof window !== "undefined" && window.__CSG_SSR_STATE__ && typeof window.__CSG_SSR_STATE__ === "object") {
      ssr = window.__CSG_SSR_STATE__;
    } else if (typeof document !== "undefined" && typeof document.getElementById === "function") {
      const el = document.getElementById("__CSG_SSR_STATE__");
      if (el && el.textContent) {
        ssr = JSON.parse(el.textContent);
      }
    }
  } catch {}
  if (!ssr || typeof ssr !== "object") return null;
  const ov = ssr.overview;
  if (!ov || typeof ov !== "object") return null;
  const ovCid = String(ov.conversation_id || ov.conversationId || ov.id || ssr.conversation_id || ssr.active_conversation_id || "");
  if (conversationId && ovCid && ovCid !== conversationId) return null;
  return ov;
}

function applyOverviewPayload(state, data) {
  if (!state || !data || typeof data !== "object") return false;
  if (data.review) state.review = data.review;
  else if (typeof data.review_added === "number" || typeof data.review_removed === "number") {
    state.review = { added: data.review_added || 0, removed: data.review_removed || 0 };
  }
  if (Array.isArray(data.plugins)) state.plugins = data.plugins;
  if (Array.isArray(data.subagents)) {
    state.subagents = data.subagents;
  } else if (data.subagents && Array.isArray(data.subagents.items)) {
    state.subagents = data.subagents.items;
    if (typeof data.subagents.total === "number") state.subagentsTotal = data.subagents.total;
    else if (typeof data.subagents.count === "number") state.subagentsTotal = data.subagents.count;
  }
  if (typeof data.subagents_count === "number") state.subagentsTotal = data.subagents_count;
  if (typeof data.subagents_total === "number") state.subagentsTotal = data.subagents_total;
  if (Array.isArray(data.background_tasks)) {
    state.backgroundTasks = data.background_tasks;
  } else if (data.background_tasks && Array.isArray(data.background_tasks.items)) {
    state.backgroundTasks = data.background_tasks.items;
    if (typeof data.background_tasks.total === "number") state.backgroundTasksTotal = data.background_tasks.total;
    else if (typeof data.background_tasks.count === "number") state.backgroundTasksTotal = data.background_tasks.count;
  } else if (Array.isArray(data.backgroundTasks)) {
    state.backgroundTasks = data.backgroundTasks;
  } else if (data.backgroundTasks && Array.isArray(data.backgroundTasks.items)) {
    state.backgroundTasks = data.backgroundTasks.items;
    if (typeof data.backgroundTasks.total === "number") state.backgroundTasksTotal = data.backgroundTasks.total;
    else if (typeof data.backgroundTasks.count === "number") state.backgroundTasksTotal = data.backgroundTasks.count;
  }
  if (typeof data.background_tasks_count === "number") state.backgroundTasksTotal = data.background_tasks_count;
  if (typeof data.background_tasks_total === "number") state.backgroundTasksTotal = data.background_tasks_total;
  if (Array.isArray(data.goals)) {
    state.goals = data.goals;
  } else if (data.goals && Array.isArray(data.goals.items)) {
    state.goals = data.goals.items;
    if (typeof data.goals.total === "number") state.goalsTotal = data.goals.total;
    else if (typeof data.goals.count === "number") state.goalsTotal = data.goals.count;
  }
  if (typeof data.goals_count === "number") state.goalsTotal = data.goals_count;
  if (typeof data.active_goals_count === "number" && (state.goalsTotal === null || state.goalsTotal === 0)) state.goalsTotal = data.active_goals_count;
  if (typeof data.goals_total === "number") state.goalsTotal = data.goals_total;
  if (Array.isArray(data.artifacts)) {
    state.artifacts = data.artifacts;
  } else if (data.artifacts && Array.isArray(data.artifacts.items)) {
    state.artifacts = data.artifacts.items;
    if (typeof data.artifacts.total === "number") state.artifactsTotal = data.artifacts.total;
    else if (typeof data.artifacts.count === "number") state.artifactsTotal = data.artifacts.count;
  }
  if (typeof data.artifacts_count === "number") state.artifactsTotal = data.artifacts_count;
  if (typeof data.artifacts_total === "number") state.artifactsTotal = data.artifacts_total;
  return true;
}

let _ovGemUid = 0;

function buildVerbatimGeminiLogoSvg() {
  const p = `agy-ov-gem-${++_ovGemUid}-`;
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
}

function renderUsageRingCellHtml(val) {
  let pct = null;
  if (typeof val === "number" && Number.isFinite(val)) {
    pct = Math.max(0, Math.min(100, Math.round(val > 0 && val < 1 ? val * 100 : val)));
  } else if (val && typeof val === "object") {
    const raw = val.remainingFraction != null ? val.remainingFraction * 100
      : (val.remaining_pct != null ? val.remaining_pct : val.pct);
    if (typeof raw === "number" && Number.isFinite(raw)) {
      pct = Math.max(0, Math.min(100, Math.round(raw)));
    }
  }
  if (pct === null) {
    return '<span class="agy-usage-cell tabular-nums"><span class="agy-usage-pct opacity-55">--</span></span>';
  }
  const r = 13;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  const strokeCls = pct < 10
    ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red"
    : pct < 25
      ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow"
      : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green";
  const pctCls = pct <= 20
    ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn"
    : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
  return (
    '<span class="agy-usage-cell tabular-nums">' +
    `<span class="agy-usage-ring"><svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true">` +
    '<circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"></circle>' +
    `<circle cx="16" cy="16" r="13" fill="none" class="${strokeCls}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 16 16)"></circle></svg></span>` +
    `<span class="${pctCls}">${pct}%</span>` +
    "</span>"
  );
}

export function renderUsageMatrixFallbackHtml(data) {
  if (!data || typeof data !== "object") {
    return '<div class="agy-menu-usage-loading">Usage unavailable</div>';
  }
  const agyList = Array.isArray(data.antigravity) ? data.antigravity : [];
  const provList = Array.isArray(data.providers) ? data.providers : [];
  const legacyQuotas = Array.isArray(data.quotas) ? data.quotas : (Array.isArray(data.models) ? data.models : []);
  const parts = [];
  if (agyList.length > 0) {
    parts.push(
      '<div class="agy-usage-section-head agy-usage-cols-3">' +
      '<span class="agy-usage-section-title">Darkmatter</span>' +
      '<span class="agy-usage-col-label">G 5h</span><span class="agy-usage-col-label">G Wk</span>' +
      '<span class="agy-usage-col-label">C 5h</span></div>'
    );
    for (const a of agyList) {
      const label = escapeHtml(a.brand || "Gemini");
      parts.push(
        '<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-3">' +
        `<div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildVerbatimGeminiLogoSvg()}</span><span class="agy-usage-acct-name" title="${escapeHtml(a.email || label)}">${label}</span></div>` +
        renderUsageRingCellHtml(a.g_5h != null ? a.g_5h : a.g5h) +
        renderUsageRingCellHtml(a.g_wk != null ? a.g_wk : a.gWk) +
        renderUsageRingCellHtml(a.c_5h != null ? a.c_5h : a.c5h) +
        "</div>"
      );
    }
  }
  if (provList.length > 0) {
    parts.push(
      '<div class="agy-usage-section-head agy-usage-cols-2">' +
      '<span class="agy-usage-section-title">Providers</span>' +
      '<span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>'
    );
    for (const p of provList) {
      const tagHtml = p.tag ? `<span class="agy-usage-acct-tag">${escapeHtml(p.tag)}</span>` : "";
      parts.push(
        '<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2">' +
        `<div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildVerbatimGeminiLogoSvg()}</span><span class="agy-usage-acct-name">${escapeHtml(p.brand || p.provider || p.label || p.id || "Provider")}</span>${tagHtml}</div>` +
        renderUsageRingCellHtml(p.five_hour != null ? p.five_hour : p.fiveHour) +
        renderUsageRingCellHtml(p.weekly) +
        "</div>"
      );
    }
  } else if (agyList.length === 0 && legacyQuotas.length > 0) {
    parts.push(
      '<div class="agy-usage-section-head agy-usage-cols-2">' +
      '<span class="agy-usage-section-title">Model Quota</span>' +
      '<span class="agy-usage-col-label">5h</span><span class="agy-usage-col-label">Wk</span></div>'
    );
    for (const q of legacyQuotas) {
      parts.push(
        '<div class="agy-usage-acct-row agy-usage-row agy-usage-cols-2">' +
        `<div class="agy-usage-acct-left"><span class="agy-usage-acct-icon">${buildVerbatimGeminiLogoSvg()}</span><span class="agy-usage-acct-name">${escapeHtml(q.display_name || q.name || q.model || q.label || q.id || "Model")}</span></div>` +
        renderUsageRingCellHtml(q) +
        renderUsageRingCellHtml(null) +
        "</div>"
      );
    }
  }
  if (parts.length === 0) {
    return '<div class="agy-menu-usage-loading">No usage data yet</div>';
  }
  return `<div class="agy-usage-matrix">${parts.join("")}</div>`;
}

export function formatNicheStatusSummary(overview) {
  if (!overview || typeof overview !== "object") return "";
  if (typeof overview.status_summary === "string" && overview.status_summary.trim()) {
    return overview.status_summary.trim();
  }
  const subsArr = Array.isArray(overview.subagents)
    ? overview.subagents
    : (Array.isArray(overview.subagents?.items) ? overview.subagents.items : []);
  const runningSubs = typeof overview.running_subagents_count === "number"
    ? overview.running_subagents_count
    : (typeof overview.subagents?.running === "number"
      ? overview.subagents.running
      : subsArr.filter((a) => a && (a.state === "running" || a.state === "working" || a.status === "running" || a.running === true)).length);
  const waitingSubs = typeof overview.waiting_subagents_count === "number"
    ? overview.waiting_subagents_count
    : (typeof overview.subagents?.waiting === "number"
      ? overview.subagents.waiting
      : subsArr.filter((a) => a && (a.state === "waiting" || a.status === "waiting")).length);

  const goalsArr = Array.isArray(overview.goals)
    ? overview.goals
    : (Array.isArray(overview.goals?.items) ? overview.goals.items : []);
  const activeGoals = typeof overview.active_goals_count === "number"
    ? overview.active_goals_count
    : goalsArr.filter((g) => g && (g.active === true || (g.done !== true && g.completed !== true && g.status !== "done" && g.status !== "completed"))).length;

  const tasksArr = Array.isArray(overview.background_tasks)
    ? overview.background_tasks
    : (Array.isArray(overview.backgroundTasks)
      ? overview.backgroundTasks
      : (Array.isArray(overview.backgroundTasks?.items) ? overview.backgroundTasks.items : []));
  const runningTasks = typeof overview.running_background_tasks_count === "number"
    ? overview.running_background_tasks_count
    : (typeof overview.backgroundTasks?.running === "number"
      ? overview.backgroundTasks.running
      : tasksArr.filter((t) => t && (t.running === true || t.status === "running")).length);

  const parts = [];
  if (runningSubs > 0) {
    parts.push(`${runningSubs} subagent${runningSubs === 1 ? "" : "s"} running`);
  } else if (waitingSubs > 0) {
    parts.push(`Waiting on ${waitingSubs} subagent${waitingSubs === 1 ? "" : "s"}`);
  }
  if (activeGoals > 0) {
    parts.push(`${activeGoals} active goal${activeGoals === 1 ? "" : "s"}`);
  }
  if (runningTasks > 0 && parts.length === 0) {
    parts.push(`${runningTasks} background task${runningTasks === 1 ? "" : "s"} running`);
  }
  return parts.join(", ");
}

const SVG_TOGGLE = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"></path></svg>';
const SVG_MORE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';
const SVG_CHEVRON_PATH = "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z";
const SVG_REVIEW = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z"></path></svg>';
const SVG_FILES = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"></path></svg>';
const SVG_DESCRIPTION = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-75"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"></path></svg>';
const SVG_TERMINAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"></path><path d="M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z" fill="currentColor"></path><path d="M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z" fill="currentColor"></path></svg>';
const SVG_PLUGINS = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>';
const SVG_SIDE_QUESTION = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>';
const SVG_STOP = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path></svg>';

const AUX_RIGHT_PANEL_PARITY_CSS = `
/* Right Side Panel (#aux-side-panel) 1:1 parity with real Antigravity */
#aux-side-panel,
#aux-side-panel-wrap {
  background: transparent !important;
  border: 0 !important;
  border-left: 0 !important;
  box-shadow: none !important;
}
#side-panel-strip {
  display: flex !important;
  height: 40px !important;
  min-height: 40px !important;
  flex-shrink: 0 !important;
  border-bottom: 0 !important;
  border-left: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
}
body[data-aux-open="true"] #csg-slot-aux {
  border: 0 !important;
  border-left: 0 !important;
  border-radius: 12px !important;
  margin: 0 8px 8px 0 !important;
  box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.1) !important;
  background: rgba(17, 17, 20, 0.28) !important;
  overflow: hidden !important;
}
[data-testid="aux-pane-overview"] {
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
[data-testid="aux-pane-overview"]:has([data-aux-search="1"]) {
  padding: 12px 14px 18px !important;
  gap: 12px !important;
  align-items: stretch !important;
}
[data-testid="aux-pane-overview"]:has([data-aux-search="1"]) > * {
  max-width: 100% !important;
  margin-inline: 0 !important;
}
[data-testid="aux-pane-overview"] div:has(> [data-aux-search="1"]) {
  height: 32px !important;
  min-height: 32px !important;
  padding-inline: 10px !important;
  border-radius: 8px !important;
  border: 1px solid rgba(255, 255, 255, 0.06) !important;
  background: rgba(255, 255, 255, 0.03) !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  transition: border-color 140ms ease, background-color 140ms ease !important;
}
[data-testid="aux-pane-overview"] div:has(> [data-aux-search="1"]):focus-within,
html[data-csg-theme="christmas"] [data-testid="aux-pane-overview"] div:has(> [data-aux-search="1"]):focus-within,
body[data-agy-theme="christmas"] [data-testid="aux-pane-overview"] div:has(> [data-aux-search="1"]):focus-within {
  border-color: rgba(255, 255, 255, 0.14) !important;
  background: rgba(255, 255, 255, 0.045) !important;
  outline: none !important;
  box-shadow: none !important;
}
[data-testid="aux-pane-overview"] [data-aux-search="1"] {
  font-size: 13px !important;
  line-height: 18px !important;
  font-weight: 400 !important;
  padding: 0 !important;
  color: var(--foreground, #f5f5f7) !important;
}
[data-testid="aux-pane-overview"] [data-aux-search="1"]::placeholder {
  color: rgba(255, 255, 255, 0.42) !important;
}
[data-testid="aux-pane-overview"] [data-aux-actions="1"] {
  display: flex;
  flex-direction: column;
  gap: 2px !important;
}
[data-testid="aux-pane-overview"] [data-aux-actions="1"] > button {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  width: 100% !important;
  height: 30px !important;
  min-height: 30px !important;
  padding: 0 8px !important;
  gap: 8px !important;
  border-radius: 6px !important;
  font-size: 13px !important;
  line-height: 18px !important;
  font-weight: 400 !important;
  text-align: left !important;
  color: rgba(255, 255, 255, 0.88) !important;
  background: transparent !important;
  border: 0 !important;
  transition: background-color 120ms ease, color 120ms ease;
}
[data-testid="aux-pane-overview"] [data-aux-actions="1"] > button svg {
  opacity: 0.82;
}
[data-testid="aux-pane-overview"] [data-aux-actions="1"] > button:hover {
  background: rgba(255, 255, 255, 0.06) !important;
  color: var(--foreground, #ffffff) !important;
}
[data-testid="aux-pane-overview"] [data-aux-more="1"] {
  position: static !important;
  right: auto !important;
  color: rgba(255, 255, 255, 0.7) !important;
  opacity: 0.7 !important;
  width: 28px !important;
  height: 28px !important;
  padding: 0 !important;
  border-radius: 6px !important;
  flex-shrink: 0 !important;
  transition: opacity 120ms ease, background-color 120ms ease, color 120ms ease;
}
[data-testid="aux-pane-overview"] [data-aux-more="1"]:hover,
[data-testid="aux-pane-overview"] [data-aux-more="1"]:focus-visible {
  opacity: 1 !important;
  color: #ffffff !important;
  background: rgba(255, 255, 255, 0.06) !important;
}
[data-testid="aux-pane-overview"] [data-aux-live-sections="1"] {
  margin-top: 10px !important;
  gap: 18px !important;
}
[data-testid="aux-pane-overview"] .csg-aux-section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  font-family: inherit;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.55);
  user-select: none;
}
[data-testid="aux-pane-overview"] .csg-aux-section-count {
  display: inline;
  min-width: 0;
  padding: 0;
  border-radius: 0;
  font-size: 12px;
  line-height: 16px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  background: transparent;
  color: rgba(255, 255, 255, 0.42);
  opacity: 1;
}
[data-testid="aux-pane-overview"] .csg-aux-section-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 28px;
  min-height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.82);
  font-size: 13px;
  line-height: 18px;
  font-weight: 400;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
[data-testid="aux-pane-overview"] .csg-aux-section-row:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #ffffff;
}
[data-testid="aux-pane-overview"] .csg-aux-see-all {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground, rgb(135, 136, 143));
  font-size: 12px;
  line-height: 16px;
  font-weight: 350;
  cursor: pointer;
  text-align: left;
  transition: color 120ms ease;
}
[data-testid="aux-pane-overview"] .csg-aux-see-all:hover {
  color: rgba(255, 255, 255, 0.85);
}
[data-testid="overview-panel-host-gutter"] {
  border-radius: 12px !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42) !important;
}
[data-testid="overview-panel"] [data-testid^="overview-panel-row-"],
[data-testid="overview-panel"] [data-testid="subagent-node"],
[data-testid="overview-panel"] [data-testid="background-task-row"] {
  height: 32px;
  min-height: 32px;
  padding: 6px 8px;
  gap: 6px;
  border-radius: 8px;
  font-size: 14px;
  line-height: 20px;
  font-weight: 350;
  color: var(--secondary-foreground, rgb(188, 189, 198));
  transition: background-color 120ms ease, color 120ms ease;
}
[data-testid="overview-panel"] > div:first-child .agy-hover-label,
[data-testid="overview-panel"] button[data-overview-subagents-toggle="true"] > .agy-hover-label,
[data-testid="overview-panel"] button[data-overview-tasks-toggle="true"] > .agy-hover-label,
[data-testid="overview-panel"] button[data-overview-goals-toggle="true"] > .agy-hover-label,
[data-testid="overview-panel"] button[data-overview-artifacts-toggle="true"] > .agy-hover-label {
  font-size: 12px;
  line-height: 16px;
  font-weight: 450;
  opacity: 0.5;
}
[data-testid="overview-panel"] [data-overview-subagents-count],
[data-testid="overview-panel"] [data-overview-tasks-count],
[data-testid="overview-panel"] [data-overview-goals-count],
[data-testid="overview-panel"] [data-overview-artifacts-count] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 9999px;
  font-size: 10px;
  line-height: 10px;
  font-weight: 450;
  background: rgba(255, 255, 255, 0.06);
  color: rgb(255, 255, 255);
  opacity: 0.5;
}
/* Verbatim usage matrix rules from live.css:6114-6183,7858-8036 */
[data-agy-usage-host="right-sidebar"],
[data-testid="model-quota-panel"] {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
[data-agy-usage-host="right-sidebar"] .agy-usage-matrix {
  display: flex;
  flex-direction: column;
  padding: 0;
  gap: 2px;
  min-width: 0;
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
}
[data-agy-usage-host="right-sidebar"] .agy-usage-acct-row,
[data-agy-usage-host="right-sidebar"] .agy-usage-section-head {
  padding-left: 2px;
  padding-right: 2px;
  gap: 3px;
}
[data-agy-usage-host="right-sidebar"] .agy-usage-pct {
  font-size: 10px;
}
[data-testid="model-quota-panel"] :has(> .agy-usage-matrix) > :not(.agy-usage-matrix),
[data-testid="model-quota-panel"] .overflow-y-auto.custom-scrollbar > :not(.agy-usage-matrix):not(.agy-menu-usage-loading),
[data-testid="model-quota-panel"] .flex.flex-col.gap-1 > :not(.agy-usage-matrix):not(.agy-menu-usage-loading) {
  display: none !important;
}
.agy-usage-section-head {
  display: grid;
  align-items: center;
  gap: 4px;
  padding: 4px 6px 2px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--muted-foreground);
  user-select: none;
}
.agy-usage-section-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.agy-usage-col-label {
  min-width: 52px;
  text-align: right;
  white-space: nowrap;
}
.agy-usage-cols-4 {
  grid-template-columns: minmax(110px, 1fr) repeat(4, minmax(52px, auto));
}
.agy-usage-cols-3 {
  grid-template-columns: minmax(110px, 1fr) repeat(3, minmax(52px, auto));
}
.agy-usage-cols-2 {
  grid-template-columns: minmax(110px, 1fr) repeat(2, minmax(52px, auto));
}
.agy-usage-acct-row {
  display: grid;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 3px 6px;
  border-radius: var(--radius-md, 6px);
  font-size: var(--text-sm, 12px);
  line-height: 1.25;
  color: var(--foreground);
  transition: background-color 120ms ease;
}
.agy-usage-acct-row:hover {
  background: color-mix(in oklab, var(--foreground) 5%, transparent);
}
.agy-usage-acct-row[data-excluded="true"] {
  opacity: 0.58;
}
.agy-usage-acct-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
}
.agy-usage-acct-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
.agy-usage-acct-icon svg {
  width: 14px;
  height: 14px;
}
.agy-usage-acct-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.agy-usage-acct-dot {
  color: var(--muted-foreground);
  opacity: 0.65;
  flex-shrink: 0;
  user-select: none;
}
.agy-usage-acct-plan {
  font-size: var(--text-sm, 12px);
  color: var(--muted-foreground);
  opacity: 0.85;
  white-space: nowrap;
  flex-shrink: 0;
}
.agy-usage-acct-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border-radius: var(--radius-sm, 4px);
  font-size: 10px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  flex-shrink: 0;
  background: var(--secondary);
  color: var(--muted-foreground);
}
.agy-usage-acct-tag--plan {
  color: var(--foreground);
  opacity: 0.85;
}
.agy-usage-cell {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 52px;
  max-width: 100%;
  box-sizing: border-box;
  gap: 4px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.agy-usage-ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}
.agy-usage-pct {
  display: inline-block;
  width: 28px;
  text-align: right;
  flex-shrink: 0;
  font-size: 11px;
  line-height: 1;
}
.agy-usage-pct--label {
  width: auto;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: right;
  line-height: 1.2;
}
.agy-usage-ring-green { stroke: var(--color-green-600, #4e7c3d); }
.agy-usage-ring-yellow { stroke: var(--color-yellow-600, oklch(68.1% 0.162 75.834)); }
.agy-usage-ring-red { stroke: var(--color-red-600, #cb3d3d); }
.agy-usage-ring-muted { stroke: currentColor; }
html.light .agy-usage-ring-green,
html.agy-theme-light .agy-usage-ring-green { stroke: var(--color-green-500, #63984f); }
html.light .agy-usage-ring-yellow,
html.agy-theme-light .agy-usage-ring-yellow { stroke: var(--color-yellow-500, oklch(79.5% 0.184 86.047)); }
html.light .agy-usage-ring-red,
html.agy-theme-light .agy-usage-ring-red { stroke: var(--color-red-500, #de5555); }
.agy-usage-pct-warn { color: var(--warning, #f3c949); font-weight: 500; }
.agy-usage-pct-muted { color: var(--muted-foreground); }
@media (prefers-reduced-motion: reduce) {
  [data-overview-collapse] {
    transition: none !important;
  }
}
`;

export function ensureAuxRightPanelParityStyle() {
  if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") return;
  if (document.getElementById("csg-aux-right-panel-parity")) return;
  const styleEl = document.createElement("style");
  styleEl.id = "csg-aux-right-panel-parity";
  styleEl.textContent = AUX_RIGHT_PANEL_PARITY_CSS;
  document.head.appendChild(styleEl);
}

const ROW_CLASS = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground has-[:focus-visible]:bg-secondary has-[:focus-visible]:text-foreground cursor-pointer";
const SECTION_BTN_CLASS = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5 group cursor-pointer";
const SECTION_CHEVRON_CLASS = "shrink-0 text-muted-foreground group-hover:text-secondary-foreground transition-[color,opacity,transform] duration-150 can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity";

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function readOverviewOpenPref(fallback = true) {
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(OVERVIEW_STORAGE_KEY);
      if (v === "0" || v === "false") return false;
      if (v === "1" || v === "true") return true;
    }
  } catch {}
  return fallback;
}

function writeOverviewOpenPref(open) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(OVERVIEW_STORAGE_KEY, open ? "true" : "false");
    }
  } catch {}
}

function readSidebarUsageOpenPref() {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(SIDEBAR_USAGE_STORAGE_KEY) === "1";
    }
  } catch {}
  return false;
}

function writeSidebarUsageOpenPref(open) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SIDEBAR_USAGE_STORAGE_KEY, open ? "1" : "false");
    }
  } catch {}
}

export function renderReviewDetailHtml(review) {
  return renderBridgeReviewDetail(review);
}

export function renderSubagentRowHtml(agent) {
  return renderBridgeSubagentRow(agent);
}

export function renderBackgroundTaskRowHtml(task) {
  return renderBridgeBackgroundTaskRow(task);
}

export function renderGoalRowHtml(goal) {
  return renderBridgeGoalRow(goal);
}

export function renderArtifactRowHtml(art) {
  return renderBridgeArtifactRow(art);
}

export function isSafeArtifactPath(p) {
  if (typeof p !== "string") return false;
  const trimmed = p.trim();
  if (!trimmed) return false;
  if (/[\x00-\x1f]/.test(trimmed)) return false;
  if (/(^|[\\/])\.\.([\\/]|$)/.test(trimmed)) return false;
  return true;
}

let activeArtifactEpoch = 0;
let activeArtifactAbort = null;

export function bumpArtifactEpoch() {
  activeArtifactEpoch++;
  if (activeArtifactAbort) {
    try { activeArtifactAbort.abort(); } catch {}
    activeArtifactAbort = null;
  }
  return activeArtifactEpoch;
}

function resolveOverviewApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase =
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    "";
  return winBase ? winBase.replace(/\/+$/, "") : "";
}

export function openArtifactInAuxPanel({
  path = "",
  uri = "",
  title = "",
  remoteBase = "",
  conversationId = "",
  fetchFn = null,
  getActiveConversationId = null
} = {}) {
  remoteBase = resolveOverviewApiBase(remoteBase);
  const targetPath = String(path || uri || "").trim();
  if (!isSafeArtifactPath(targetPath)) return false;
  if (typeof document === "undefined") return false;
  const epoch = bumpArtifactEpoch();
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  activeArtifactAbort = controller;

  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxHost = document.querySelector("[data-aux-pane-open]");
  if (auxHost) {
    auxHost.setAttribute("data-aux-pane-open", "true");
    auxHost.setAttribute("data-side-panel-open", "true");
  }
  if (isImageFilePath(targetPath)) {
    const fetcher = typeof fetchFn === "function" ? fetchFn : (typeof fetch === "function" ? fetch : null);
    const handle = openPhotoViewerInAuxPanel({
      path: targetPath,
      title: title || targetPath.split(/[\\/]/).pop() || "Image",
      remoteBase,
      conversationId,
      fetchFn: fetcher
    });
    if (handle) return true;
  }
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    const openEv = new CustomEvent("csg:open-file", { detail: { path: targetPath, title }, cancelable: true });
    window.dispatchEvent(openEv);
    if (openEv.defaultPrevented) return true;
  }
  const auxSlot = document.getElementById("csg-slot-aux");
  const fetcher = typeof fetchFn === "function" ? fetchFn : (typeof fetch === "function" ? fetch : null);
  if (auxSlot) {
    const label = title || targetPath.split("/").pop() || "Artifact";
    auxSlot.innerHTML =
      '<div class="flex flex-col h-full w-full overflow-hidden bg-background text-foreground">' +
      '<div class="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">' +
      SVG_DESCRIPTION +
      `<span class="text-sm font-medium truncate flex-1" title="${escapeHtml(targetPath)}">${escapeHtml(label)}</span>` +
      "</div>" +
      '<pre class="flex-1 min-h-0 overflow-auto p-3 m-0 text-xs font-mono whitespace-pre-wrap break-words text-secondary-foreground" data-aux-artifact-body="true">Loading artifact...</pre>' +
      "</div>";
    const bodyEl = auxSlot.querySelector('[data-aux-artifact-body="true"]');
    const isStale = () => {
      if (epoch !== activeArtifactEpoch) return true;
      if (typeof getActiveConversationId === "function" && getActiveConversationId() !== conversationId) return true;
      return false;
    };
    if (bodyEl && fetcher) {
      const qs = new URLSearchParams();
      qs.set("path", targetPath);
      if (conversationId) qs.set("id", conversationId);
      const opts = controller ? { credentials: "include", signal: controller.signal } : { credentials: "include" };
      fetcher(`${remoteBase}/api/file?${qs.toString()}`, opts)
        .then((r) => (r && r.ok ? r.json().catch(() => null) : null))
        .then((data) => {
          if (isStale()) return;
          const content = data?.content ?? data?.text ?? "";
          bodyEl.textContent = content || targetPath;
        })
        .catch(() => {
          if (isStale()) return;
          bodyEl.textContent = targetPath;
        });
    } else if (bodyEl) {
      bodyEl.textContent = targetPath || label;
    }
  }
  return true;
}

export function openArtifactsSeeAllInAuxPanel({
  artifacts = [],
  remoteBase = "",
  conversationId = "",
  viewMode = "",
  category = "all",
  query = "",
  vfs = null,
  fetchFn = null,
  onOpenArtifact = null,
  onBack = null
} = {}) {
  remoteBase = resolveOverviewApiBase(remoteBase);
  if (typeof document === "undefined") return null;

  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxHost = document.querySelector("[data-aux-pane-open]");
  if (auxHost) {
    auxHost.setAttribute("data-aux-pane-open", "true");
    auxHost.setAttribute("data-side-panel-open", "true");
  }

  const list = Array.isArray(artifacts) && artifacts.length > 0
    ? artifacts
    : (activeOverviewHandle && typeof activeOverviewHandle.getArtifacts === "function"
      ? activeOverviewHandle.getArtifacts()
      : []);

  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    const ev = new CustomEvent("csg:open-aux-view", {
      detail: {
        view: "Artifacts",
        tab: "Artifacts",
        artifacts: list,
        conversationId,
        remoteBase,
        viewMode,
        category,
        query
      },
      cancelable: true
    });
    window.dispatchEvent(ev);
    if (ev.defaultPrevented) return { delegated: true };
  }

  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountArtifactsView(auxSlot, {
    artifacts: list,
    remoteBase,
    conversationId,
    viewMode: viewMode || undefined,
    category,
    query,
    vfs,
    fetchFn,
    onOpenArtifact: onOpenArtifact || ((art) => {
      openArtifactInAuxPanel({
        path: art.path || art.uri || "",
        uri: art.uri || art.path || "",
        title: art.title || art.name || "",
        remoteBase,
        conversationId,
        fetchFn
      });
    }),
    onBack
  });
}

export function openSubagentsSeeAllInAuxPanel({
  subagents = [],
  remoteBase = "",
  conversationId = "",
  fetchFn = null,
  fetchLive = true,
  onBack = null
} = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountSubagentsListView(auxSlot, {
    subagents,
    remoteBase: resolveOverviewApiBase(remoteBase),
    conversationId,
    fetchFn,
    fetchLive,
    onBack
  });
}

export function openSubagentDetailInAuxPanel(subagent, {
  remoteBase = "",
  conversationId = "",
  fetchFn = null,
  fetchLive = true,
  onBack = null
} = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountSubagentDetailView(auxSlot, subagent, {
    remoteBase: resolveOverviewApiBase(remoteBase),
    conversationId,
    fetchFn,
    fetchLive,
    onBack
  });
}

export function openBackgroundTasksSeeAllInAuxPanel({
  backgroundTasks = [],
  remoteBase = "",
  conversationId = "",
  fetchFn = null,
  fetchLive = true,
  onBack = null
} = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountBackgroundTasksListView(auxSlot, {
    backgroundTasks,
    remoteBase: resolveOverviewApiBase(remoteBase),
    conversationId,
    fetchFn,
    fetchLive,
    onBack
  });
}

export function openBackgroundTaskDetailInAuxPanel(task, {
  remoteBase = "",
  conversationId = "",
  fetchFn = null,
  fetchLive = true,
  onBack = null
} = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountBackgroundTaskDetailView(auxSlot, task, {
    remoteBase: resolveOverviewApiBase(remoteBase),
    conversationId,
    fetchFn,
    fetchLive,
    onBack
  });
}

export function openOverviewHubInAuxPanel(options = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxSlot = document.getElementById("csg-slot-aux");
  if (!auxSlot) return null;
  return mountOverviewHub(auxSlot, {
    ...options,
    remoteBase: resolveOverviewApiBase(options.remoteBase)
  });
}

export function openAuxSidePanel(tab, opts = null) {
  if (typeof document === "undefined") return false;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxHost = document.querySelector("[data-aux-pane-open]");
  if (auxHost) {
    auxHost.setAttribute("data-aux-pane-open", "true");
    auxHost.setAttribute("data-side-panel-open", "true");
  }
  const tabBtn =
    document.querySelector(`#side-panel-tab-strip-scroller button[data-aux-tab="${tab}"]`) ||
    document.querySelector(`[data-aux-tab="${tab}"]`);
  if (tabBtn && typeof tabBtn.click === "function") {
    tabBtn.click();
    return true;
  }
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    const extra = opts && typeof opts === "object" ? opts : {};
    window.dispatchEvent(new CustomEvent("csg:open-aux-tab", { detail: { ...extra, tab } }));
  }
  return true;
}

export function openOrToggleInlineTerminal({ forceOpen = false } = {}) {
  if (typeof document === "undefined") return false;
  const termBtn =
    document.querySelector('#side-panel-tab-strip-scroller button[data-aux-tab="Terminal"]') ||
    document.querySelector('[data-aux-tab="Terminal"]');
  const auxOpen = document.body?.dataset?.auxOpen === "true";
  const termActive = termBtn
    ? (termBtn.getAttribute("aria-selected") === "true" || termBtn.dataset.active === "true")
    : Boolean(document.querySelector('#csg-slot-aux iframe[src*="/ui/terminal/"]'));
  const nextOpen = forceOpen ? true : !(auxOpen && termActive);

  if (document.body) {
    document.body.dataset.auxOpen = nextOpen ? "true" : "false";
  }
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  const auxHost = document.querySelector("[data-aux-pane-open]");
  if (auxHost) {
    auxHost.setAttribute("data-aux-pane-open", nextOpen ? "true" : "false");
    auxHost.setAttribute("data-side-panel-open", nextOpen ? "true" : "false");
  }
  if (nextOpen) {
    if (termBtn && typeof termBtn.click === "function") {
      termBtn.click();
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:open-aux-tab", { detail: { tab: "Terminal", label: "Terminal" } }));
    } else {
      const auxSlot = document.getElementById("csg-slot-aux");
      if (auxSlot && !auxSlot.querySelector('iframe[src*="/ui/terminal/"]')) {
        const wsLabelEl = document.getElementById("csg-workspace-label");
        const wsPath = (typeof window !== "undefined" && typeof window.__CSG_ACTIVE_WORKSPACE_PATH__ === "string"
          ? window.__CSG_ACTIVE_WORKSPACE_PATH__.trim()
          : "") || (wsLabelEl?.dataset?.workspacePath || "").trim();
        const termSrc = wsPath
          ? `/ui/terminal/index.html?cwd=${encodeURIComponent(wsPath)}`
          : "/ui/terminal/index.html";
        auxSlot.innerHTML =
          `<iframe src="${termSrc}" title="Terminal" class="w-full h-full border-0 bg-background" style="min-height:280px;"></iframe>`;
      }
    }
  }
  return nextOpen;
}

export function renderOverviewPanelHtml({
  open = true,
  usageOpen = false,
  customizeOpen = false,
  pluginsOpen = false,
  plugins = [],
  visibleSections = null,
  review = null,
  reviewDetail = "",
  subagents = [],
  subagentsTotal = null,
  subagentsExpanded = true,
  showAllSubagents = false,
  backgroundTasks = [],
  backgroundTasksTotal = null,
  tasksExpanded = true,
  showAllTasks = false,
  goals = [],
  goalsTotal = null,
  goalsExpanded = true,
  showAllGoals = false,
  artifacts = [],
  artifactsTotal = null,
  artifactsExpanded = true,
  showAllArtifacts = false
} = {}) {
  const sec = { ...defaultSectionPrefs(), ...(visibleSections || {}) };
  const allSubs = Array.isArray(subagents) ? subagents : [];
  const subTotal = Math.max(typeof subagentsTotal === "number" ? subagentsTotal : 0, allSubs.length);
  const activeRealSubs = allSubs.filter((a) => {
    if (!a) return false;
    const isActive = a.state === "working" || a.state === "running" || a.state === "waiting" || a.status === "running" || a.status === "waiting" || a.running === true;
    const nm = String(a.title || a.name || "").toLowerCase();
    return isActive && !nm.includes("(self)");
  });
  const visibleSubs = showAllSubagents ? allSubs : activeRealSubs.slice(0, 6);
  const subagentRows = visibleSubs.length
    ? visibleSubs.map(renderSubagentRowHtml).join("")
    : '<div class="text-muted-foreground text-sm px-2">No active subagents</div>';
  const seeAllBtn = (allSubs.length > visibleSubs.length || subTotal > visibleSubs.length)
    ? `<button type="button" data-overview-see-all="true" aria-expanded="${showAllSubagents ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${showAllSubagents ? "Show less" : "See all"}</button>`
    : "";

  const allTasks = Array.isArray(backgroundTasks) ? backgroundTasks : [];
  const tasksTotal = Math.max(typeof backgroundTasksTotal === "number" ? backgroundTasksTotal : 0, allTasks.length);
  const runningTasks = allTasks.filter((t) => t && (t.running === true || String(t.status || "").toLowerCase() === "running"));
  const visibleTasks = showAllTasks
    ? allTasks
    : (runningTasks.length > 0 ? runningTasks.slice(0, 3) : allTasks.slice(0, 2));
  const taskRows = visibleTasks.length ? visibleTasks.map(renderBackgroundTaskRowHtml).join("") : "";
  const seeAllTasksBtn = (allTasks.length > visibleTasks.length || tasksTotal > visibleTasks.length)
    ? `<button type="button" data-overview-tasks-see-all="true" aria-expanded="${showAllTasks ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${showAllTasks ? "Show less" : "See all"}</button>`
    : "";

  const detailHtml = review ? renderReviewDetailHtml(review) : escapeHtml(reviewDetail);
  const subChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${subagentsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const taskChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${tasksExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const pluginsChevron = `<div class="ml-auto flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-150${pluginsOpen ? " rotate-90" : ""}" style="width: 14px; height: 14px;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="${SVG_CHEVRON_PATH}"></path></svg></div>`;

  const isGoalActive = (g) => {
    if (!g) return false;
    const done = g.done === true || g.completed === true || g.status === "done" || g.status === "completed" || g.status === "cancelled" || g.active === false;
    return !done;
  };
  const allGoals = (Array.isArray(goals) ? goals.filter(Boolean) : []).slice().sort((a, b) => {
    const aa = isGoalActive(a);
    const ba = isGoalActive(b);
    return aa && !ba ? -1 : (!aa && ba ? 1 : 0);
  });
  const goalsCount = Math.max(typeof goalsTotal === "number" ? goalsTotal : 0, allGoals.length);
  const visibleGoals = showAllGoals ? allGoals : allGoals.slice(0, 1);
  const goalsChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${goalsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const seeAllGoalsBtn = (allGoals.length > 1 || goalsCount > visibleGoals.length)
    ? `<button type="button" data-overview-goals-see-all="true" aria-expanded="${showAllGoals ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${showAllGoals ? "Show less" : "See all"}</button>`
    : "";
  const goalsSection = sec.goals && (allGoals.length > 0 || goalsCount > 0)
    ? '<div class="p-1" data-overview-goals-section="true">' +
      `<button type="button" data-overview-goals-toggle="true" aria-expanded="${goalsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-xs opacity-50 font-[450] leading-4 select-none group-hover:opacity-100 transition-opacity">Goals</span><span class="text-[10px] font-[450] opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-goals-count>${goalsCount}</span>${goalsChevron}</button>` +
      renderCollapsibleWrap("goals", goalsExpanded, `<div data-testid="overview-goals-body"><div class="flex flex-col gap-px" data-overview-goals-list="true">${visibleGoals.map(renderGoalRowHtml).join("")}</div>${seeAllGoalsBtn}</div>`) +
      "</div>"
    : "";

  const allArtifacts = Array.isArray(artifacts) ? artifacts : [];
  const artifactsCount = Math.max(typeof artifactsTotal === "number" ? artifactsTotal : 0, allArtifacts.length);
  const visibleArtifacts = showAllArtifacts ? allArtifacts : allArtifacts.slice(0, 5);
  const artifactsChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${artifactsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const seeAllArtifactsBtn = (allArtifacts.length > 5 || artifactsCount > visibleArtifacts.length)
    ? `<button type="button" data-overview-artifacts-see-all="true" aria-expanded="${showAllArtifacts ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${showAllArtifacts ? "Show less" : "See all"}</button>`
    : "";
  const artifactsSection = sec.artifacts && (allArtifacts.length > 0 || artifactsCount > 0)
    ? '<div class="p-1" data-overview-artifacts-section="true">' +
      `<button type="button" data-overview-artifacts-toggle="true" aria-expanded="${artifactsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-xs opacity-50 font-[450] leading-4 select-none group-hover:opacity-100 transition-opacity">Artifacts</span><span class="text-[10px] font-[450] opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-artifacts-count>${artifactsCount}</span>${artifactsChevron}</button>` +
      renderCollapsibleWrap("artifacts", artifactsExpanded, `<div class="flex flex-col gap-px" data-overview-artifacts-list="true">${visibleArtifacts.map(renderArtifactRowHtml).join("")}</div>${seeAllArtifactsBtn}`) +
      "</div>"
    : "";

  const customizeMenu = customizeOpen
    ? '<div role="menu" data-overview-customize-menu="true" class="agy-overlay surface-glass rounded-[10px] p-1 gap-px border border-border shadow-md flex flex-col min-w-[180px]" style="position: absolute; top: 36px; right: 8px; z-index: 40;">' +
      OVERVIEW_SECTION_ITEMS.map((item) => {
        const checked = !!sec[item.key];
        return `<button type="button" role="menuitemcheckbox" aria-checked="${checked ? "true" : "false"}" data-overview-section-toggle="${item.key}" class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left"><span>${item.label}</span><span class="inline-flex items-center justify-center w-4 h-4 text-foreground">${checked ? SVG_CHECK_SM : ""}</span></button>`;
      }).join("") +
      "</div>"
    : "";

  const allPlugins = mergeOverviewPlugins(plugins);
  const pluginsSubmenu = pluginsOpen
    ? '<div role="menu" aria-label="Plugins" data-overview-plugins-menu="true" class="agy-overlay surface-glass rounded-[10px] p-1 gap-px border border-border bg-card shadow-lg flex flex-col min-w-[216px] pointer-events-auto" style="position: absolute; top: 144px; right: 336px; z-index: 60;">' +
      allPlugins.map((p) => {
        const pid = escapeHtml(p.id || p.title || "plugin");
        const pname = escapeHtml(p.title || pid);
        const auxAttr = p.auxKind ? ` data-overview-plugin-aux="${escapeHtml(p.auxKind)}"` : "";
        return `<button type="button" role="menuitem" data-overview-plugin-id="${pid}"${auxAttr} class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left transition-colors"><span class="truncate">${pname}</span></button>`;
      }).join("") +
      '<div role="separator" class="my-1 h-px bg-border"></div>' +
      '<button type="button" role="menuitem" data-overview-plugins-manage="true" class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left transition-colors"><span>Manage Plugins</span></button>' +
      "</div>"
    : "";

  const navRows = [
    sec.review ? `<button data-testid="overview-panel-row-review" data-overview-nav="Review" class="${ROW_CLASS}" type="button">${SVG_REVIEW}<span class="agy-hover-label min-w-0 flex-1 truncate">Review</span><span data-testid="overview-panel-row-review-detail" class="empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground">${detailHtml}</span></button>` : "",
    sec.files ? `<button data-testid="overview-panel-row-files" data-overview-nav="Files" class="${ROW_CLASS}" type="button">${SVG_FILES}<span class="agy-hover-label min-w-0 flex-1 truncate">Files</span></button>` : "",
    sec.terminal ? `<button data-testid="overview-panel-row-terminal" data-overview-nav="Terminal" class="${ROW_CLASS}" type="button">${SVG_TERMINAL}<span class="agy-hover-label min-w-0 flex-1 truncate">Terminal</span></button>` : "",
    sec.plugins ? `<button type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" data-testid="overview-panel-row-plugins" data-overview-nav="Plugins" class="${ROW_CLASS}" aria-expanded="${pluginsOpen ? "true" : "false"}">${SVG_PLUGINS}<span class="agy-hover-label min-w-0 flex-1 truncate">Plugins</span>${pluginsChevron}</button>` : ""
  ].join("");

  const subagentsSection = sec.subagents
    ? '<div class="p-1" data-overview-subagents-section="true">' +
      `<button type="button" data-overview-subagents-toggle="true" aria-expanded="${subagentsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-xs opacity-50 font-[450] leading-4 select-none group-hover:opacity-100 transition-opacity">Subagents</span><span class="text-[10px] font-[450] opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-subagents-count>${subTotal}</span>${subChevron}</button>` +
      renderCollapsibleWrap("subagents", subagentsExpanded, `<div class="flex flex-col gap-px" data-overview-subagents="true">${subagentRows}</div>${seeAllBtn}`) +
      "</div>"
    : "";

  const tasksSection = sec.backgroundTasks
    ? '<div class="p-1" data-overview-tasks-section="true">' +
      `<button type="button" data-overview-tasks-toggle="true" aria-expanded="${tasksExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-xs opacity-50 font-[450] leading-4 select-none group-hover:opacity-100 transition-opacity">Background Tasks</span><span class="text-[10px] font-[450] opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-tasks-count>${tasksTotal}</span>${taskChevron}</button>` +
      renderCollapsibleWrap("backgroundTasks", tasksExpanded, `<div class="flex flex-col gap-px" data-overview-tasks-list="true">${taskRows}</div>${seeAllTasksBtn}`) +
      "</div>"
    : "";

  return (
    '<div data-testid="overview-panel-host" tabindex="-1" class="relative flex h-full w-full min-h-0 min-w-0 outline-none">' +
    '<div aria-hidden="true" class="pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden">' +
    '<div data-testid="overview-panel-settled-sentinel" class="agy-layout-vars invisible h-0" style="width: var(--settled-content-width);"></div></div>' +
    `<div data-testid="overview-panel-host-gutter" role="region" aria-label="Overview" data-open="${open ? "true" : "false"}" aria-hidden="${open ? "false" : "true"}" class="animate-overview-panel ${open ? "pointer-events-auto" : "pointer-events-none"} origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden max-h-[calc(100%-1rem)] rounded-xl border border-border bg-card z-30 shadow-md" style="width: 320px; max-width: calc(100% - 16px); opacity: ${open ? "1" : "0"}; visibility: ${open ? "visible" : "hidden"}; pointer-events: ${open ? "auto" : "none"}; transform: ${open ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, -8px, 0) scale(0.95)"};">` +
    '<div data-testid="overview-panel" data-layout="single" class="flex flex-auto w-full min-h-0 flex-col">' +
    '<div class="flex shrink-0 flex-col px-1 pt-1 pb-px">' +
    '<div class="flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5">' +
    '<span class="agy-hover-label text-xs opacity-50 font-[450] leading-4 select-none">Overview</span>' +
    '<span class="ml-auto flex items-center -my-1 pointer-coarse:-my-2">' +
    `<button type="button" aria-label="Customize Sections" title="Customize Sections" data-testid="overview-panel-customize-trigger" class="group flex items-center justify-center border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring text-muted-foreground hover:text-foreground disabled:pointer-events-none transition-colors cursor-pointer h-5 w-5 rounded-md hover:bg-secondary pointer-coarse:h-7 pointer-coarse:w-7 pointer-coarse:-mr-0.5" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="${customizeOpen ? "true" : "false"}">${SVG_MORE}</button>` +
    "</span></div></div>" +
    customizeMenu +
    `<div id="agy-sidebar-usage-section" data-agy-own="1" data-open="${usageOpen ? "true" : "false"}">` +
    '<div class="agy-sidebar-usage-collapse">' +
    '<div class="agy-sidebar-usage-inner">' +
    '<div class="agy-sidebar-usage-head">' +
    '<span class="agy-sidebar-usage-title">Usage</span>' +
    `<button type="button" class="agy-sidebar-usage-refresh" data-usage-refresh="true" title="Refresh usage" aria-label="Refresh usage">${SVG_USAGE_REFRESH}</button>` +
    "</div>" +
    `<div data-agy-usage-host="right-sidebar">${(cachedOverviewUsageData || (typeof window !== "undefined" && window.__CSG_USAGE_CACHE__?.data)) ? renderUsageMatrixFallbackHtml(cachedOverviewUsageData || window.__CSG_USAGE_CACHE__.data) : '<div class="agy-menu-usage-loading">Loading usage...</div>'}</div>` +
    "</div></div></div>" +
    '<div tabindex="-1" class="flex flex-col overflow-y-auto scrollbar-none w-full outline-none flex-grow min-h-0 divide-y divide-border empty:hidden" style="scrollbar-width: none;">' +
    `<div class="flex flex-col gap-px px-1 pb-1 empty:hidden">${navRows}</div>` +
    subagentsSection +
    tasksSection +
    goalsSection +
    artifactsSection +
    "</div></div></div>" +
    pluginsSubmenu +
    "</div>"
  );
}

let activeOverviewHandle = null;

export function mountOverviewPanel(containerEl, options = {}) {
  if (!containerEl) return null;
  ensureAuxRightPanelParityStyle();
  const remoteBase = resolveOverviewApiBase(options.remoteBase);
  const collapsePrefs = readCollapsePrefs();
  const state = {
    open: typeof options.open === "boolean" ? options.open : readOverviewOpenPref(true),
    usageOpen: typeof options.usageOpen === "boolean" ? options.usageOpen : readSidebarUsageOpenPref(),
    customizeOpen: false,
    pluginsOpen: false,
    plugins: Array.isArray(options.plugins) ? options.plugins : [],
    visibleSections: readSectionPrefs(),
    conversationId: options.conversationId || "",
    review: options.review || null,
    reviewDetail: options.reviewDetail || "",
    subagents: options.subagents || [],
    subagentsTotal: options.subagentsTotal ?? null,
    subagentsExpanded: typeof options.subagentsExpanded === "boolean" ? options.subagentsExpanded : collapsePrefs.subagents,
    showAllSubagents: false,
    backgroundTasks: options.backgroundTasks || [],
    backgroundTasksTotal: options.backgroundTasksTotal ?? null,
    tasksExpanded: typeof options.tasksExpanded === "boolean" ? options.tasksExpanded : collapsePrefs.backgroundTasks,
    showAllTasks: false,
    goals: options.goals || [],
    goalsTotal: options.goalsTotal ?? null,
    goalsExpanded: typeof options.goalsExpanded === "boolean" ? options.goalsExpanded : collapsePrefs.goals,
    showAllGoals: false,
    artifacts: options.artifacts || [],
    artifactsTotal: options.artifactsTotal ?? null,
    artifactsExpanded: typeof options.artifactsExpanded === "boolean" ? options.artifactsExpanded : collapsePrefs.artifacts,
    showAllArtifacts: false
  };

  const ssrOverview = options.overview || readSsrOverviewState(state.conversationId);
  if (ssrOverview) {
    applyOverviewPayload(state, ssrOverview);
  }

  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (url, init) => fetch(url, init) : null);
  let refreshTimer = null;
  let convEpoch = 0;
  let overviewAbort = null;
  let destroyed = false;
  let userToggledInSession = false;

  const syncExternalToggles = () => {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    for (const el of document.querySelectorAll('[data-testid="toggle-overview-panel"]')) {
      el.setAttribute("aria-pressed", state.open ? "true" : "false");
    }
  };

  const readSharedUsageCache = () => {
    try {
      const shared = typeof window !== "undefined" ? window.__CSG_USAGE_CACHE__ : null;
      if (shared && shared.data && typeof shared.data === "object") {
        if (!cachedOverviewUsageData || (Number(shared.at) || 0) > cachedOverviewUsageAt) {
          cachedOverviewUsageData = shared.data;
          cachedOverviewUsageAt = Number(shared.at) || Date.now();
        }
      }
    } catch {}
    return cachedOverviewUsageData;
  };

  const writeSharedUsageCache = (data) => {
    if (!data || typeof data !== "object") return;
    const now = Date.now();
    cachedOverviewUsageData = data;
    cachedOverviewUsageAt = now;
    try {
      if (typeof window !== "undefined") {
        window.__CSG_USAGE_CACHE__ = { data, at: now };
        if (typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:usage-updated", { detail: data }));
        }
      }
    } catch {}
  };

  const fetchUsageData = async (forceRefresh = false) => {
    const now = Date.now();
    readSharedUsageCache();
    if (!forceRefresh && cachedOverviewUsageData && (now - cachedOverviewUsageAt) < 15000) {
      return cachedOverviewUsageData;
    }
    if (!forceRefresh && inFlightOverviewUsage) {
      return inFlightOverviewUsage;
    }
    const run = (async () => {
      if (!fetchImpl) return cachedOverviewUsageData;
      const base = resolveOverviewApiBase(remoteBase);
      const urls = Array.from(new Set([
        "/api/usage",
        ...(base ? [`${base}/api/usage`] : [])
      ]));
      for (const u of urls) {
        let timer = null;
        try {
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          if (ctrl) timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, 5000);
          const opts = ctrl
            ? { credentials: "include", cache: "no-store", signal: ctrl.signal }
            : { credentials: "include", cache: "no-store" };
          const res = await fetchImpl(u, opts);
          if (timer) clearTimeout(timer);
          if (!res || !res.ok) continue;
          const json = await res.json().catch(() => null);
          if (json && typeof json === "object" && (Array.isArray(json.antigravity) || Array.isArray(json.providers) || Array.isArray(json.quotas) || Array.isArray(json.models))) {
            writeSharedUsageCache(json);
            return json;
          }
        } catch {
          if (timer) clearTimeout(timer);
        }
      }
      return cachedOverviewUsageData;
    })();
    inFlightOverviewUsage = run;
    try {
      return await run;
    } finally {
      if (inFlightOverviewUsage === run) inFlightOverviewUsage = null;
    }
  };

  const paintUsageHost = (data) => {
    const liveHost = containerEl.querySelector?.('[data-agy-usage-host="right-sidebar"]');
    if (!liveHost) return;
    const panelApi = typeof window !== "undefined" ? window.CSGUsagePanel : null;
    if (panelApi && typeof panelApi.renderMatrix === "function" && data) {
      try {
        panelApi.renderMatrix(liveHost, data);
        if (liveHost.querySelector?.(".agy-usage-matrix")) return;
      } catch {}
    }
    liveHost.innerHTML = renderUsageMatrixFallbackHtml(data);
  };

  const renderUsageInsideOverview = (forceRefresh = false) => {
    const usageHost = containerEl.querySelector?.('[data-agy-usage-host="right-sidebar"]');
    if (!usageHost) return;
    if (!state.usageOpen && !forceRefresh) return;
    readSharedUsageCache();
    if (cachedOverviewUsageData && !forceRefresh) {
      paintUsageHost(cachedOverviewUsageData);
    }
    if (options.fetchLive === false) return;
    fetchUsageData(forceRefresh)
      .then((data) => {
        if (destroyed) return;
        paintUsageHost(data);
        if (data && typeof window !== "undefined" && !window.CSGUsagePanel && typeof location !== "undefined" && /^https?:/.test(location.protocol || "")) {
          import("/ui/accounts/usage_modal.js")
            .then(() => {
              if (!destroyed && window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
                const liveHost = containerEl.querySelector?.('[data-agy-usage-host="right-sidebar"]');
                if (liveHost) {
                  try { window.CSGUsagePanel.renderMatrix(liveHost, data); } catch {}
                }
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!destroyed) paintUsageHost(cachedOverviewUsageData);
      });
  };

  const setOpen = (next, { fromSync = false, persist = true } = {}) => {
    const wasOpen = state.open;
    if (!fromSync) userToggledInSession = true;
    state.open = !!next;
    if (persist) writeOverviewOpenPref(state.open);
    const gutter = containerEl.querySelector?.('[data-testid="overview-panel-host-gutter"]');
    if (gutter) {
      gutter.setAttribute("data-open", state.open ? "true" : "false");
      gutter.setAttribute("aria-hidden", state.open ? "false" : "true");
      if (gutter.classList) {
        gutter.classList.toggle("pointer-events-auto", state.open);
        gutter.classList.toggle("pointer-events-none", !state.open);
      }
      if (gutter.style) {
        gutter.style.opacity = state.open ? "1" : "0";
        gutter.style.visibility = state.open ? "visible" : "hidden";
        gutter.style.pointerEvents = state.open ? "auto" : "none";
        gutter.style.transform = state.open ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, -8px, 0) scale(0.95)";
      }
    } else {
      paint();
    }
    syncExternalToggles();
    if (state.open && !wasOpen) {
      fetchOverview();
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:overview-toggle", { detail: { open: state.open } }));
    }
  };

  const toggleUsageSection = (force) => {
    const next = typeof force === "boolean" ? force : (!state.open ? true : !state.usageOpen);
    state.usageOpen = next;
    writeSidebarUsageOpenPref(next);
    if (next && !state.open) {
      setOpen(true);
    }
    const section = containerEl.querySelector?.("#agy-sidebar-usage-section");
    if (section) {
      section.setAttribute("data-open", next ? "true" : "false");
    } else {
      paint();
    }
    if (next) renderUsageInsideOverview(false);
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:usage-toggle", { detail: { open: next } }));
    }
    return next;
  };

  const toggleCollapsibleSection = (prefKey, stateKey, toggleBtn) => {
    const next = !state[stateKey];
    state[stateKey] = next;
    writeCollapsePrefs({
      subagents: state.subagentsExpanded,
      backgroundTasks: state.tasksExpanded,
      goals: state.goalsExpanded,
      artifacts: state.artifactsExpanded
    });
    const wrap = containerEl.querySelector?.(`[data-overview-collapse="${prefKey}"]`);
    if (wrap && toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", next ? "true" : "false");
      const chev = toggleBtn.querySelector?.("svg");
      if (chev && chev.classList) chev.classList.toggle("rotate-90", next);
      wrap.setAttribute("data-expanded", next ? "true" : "false");
      wrap.setAttribute("aria-hidden", next ? "false" : "true");
      if (wrap.style) {
        wrap.style.gridTemplateRows = next ? "1fr" : "0fr";
        wrap.style.opacity = next ? "1" : "0";
      }
    } else {
      paint();
    }
  };

  const openPluginsView = () => {
    const pluginsBtn = document.getElementById("plugins-button");
    if (pluginsBtn && typeof pluginsBtn.click === "function") {
      pluginsBtn.click();
    } else {
      openAuxSidePanel("Plugins", { remoteBase, conversationId: state.conversationId });
    }
  };

  const buildCustomizeMenuHtml = () => {
    const sec = { ...defaultSectionPrefs(), ...(state.visibleSections || {}) };
    return (
      '<div role="menu" data-overview-customize-menu="true" class="agy-overlay surface-glass rounded-[10px] p-1 gap-px border border-border shadow-md flex flex-col min-w-[180px]" style="position: absolute; top: 36px; right: 8px; z-index: 40;">' +
      OVERVIEW_SECTION_ITEMS.map((item) => {
        const checked = !!sec[item.key];
        return `<button type="button" role="menuitemcheckbox" aria-checked="${checked ? "true" : "false"}" data-overview-section-toggle="${item.key}" class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left"><span>${item.label}</span><span class="inline-flex items-center justify-center w-4 h-4 text-foreground">${checked ? SVG_CHECK_SM : ""}</span></button>`;
      }).join("") +
      "</div>"
    );
  };

  const bindCustomizeMenuItems = (menuEl) => {
    if (!menuEl || typeof menuEl.querySelectorAll !== "function") return;
    for (const secBtn of menuEl.querySelectorAll("[data-overview-section-toggle]")) {
      secBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const key = secBtn.getAttribute("data-overview-section-toggle") || "";
        if (key && Object.prototype.hasOwnProperty.call(state.visibleSections, key)) {
          state.visibleSections[key] = !state.visibleSections[key];
          writeSectionPrefs(state.visibleSections);
          paint();
        }
      });
    }
  };

  const syncCustomizePopover = () => {
    const trig = containerEl.querySelector?.('[data-testid="overview-panel-customize-trigger"]');
    if (trig && typeof trig.setAttribute === "function") {
      trig.setAttribute("aria-expanded", state.customizeOpen ? "true" : "false");
    }
    const existing = containerEl.querySelector?.('[data-overview-customize-menu="true"]');
    if (!state.customizeOpen) {
      if (existing && typeof existing.remove === "function") existing.remove();
      return;
    }
    if (existing) return;
    const panel = containerEl.querySelector?.('[data-testid="overview-panel"]');
    if (panel && typeof document !== "undefined" && typeof document.createElement === "function") {
      const wrap = document.createElement("div");
      wrap.innerHTML = buildCustomizeMenuHtml();
      const menuEl = wrap.firstElementChild;
      if (menuEl) {
        bindCustomizeMenuItems(menuEl);
        panel.appendChild(menuEl);
        return;
      }
    }
    paint();
  };

  let pluginsHoverCloseTimer = null;
  const clearPluginsHoverClose = () => {
    if (pluginsHoverCloseTimer !== null) {
      clearTimeout(pluginsHoverCloseTimer);
      pluginsHoverCloseTimer = null;
    }
  };
  const schedulePluginsHoverClose = () => {
    clearPluginsHoverClose();
    pluginsHoverCloseTimer = setTimeout(() => {
      pluginsHoverCloseTimer = null;
      if (state.pluginsOpen) {
        state.pluginsOpen = false;
        paint();
      }
    }, 180);
  };
  const positionPluginsSubmenu = () => {
    const menuEl = containerEl.querySelector?.('[data-overview-plugins-menu="true"]');
    const rowEl = containerEl.querySelector?.('[data-testid="overview-panel-row-plugins"]');
    const hostEl = containerEl.querySelector?.('[data-testid="overview-panel-host"]');
    const gutterEl = containerEl.querySelector?.('[data-testid="overview-panel-host-gutter"]');
    if (!menuEl || !rowEl || !hostEl || typeof rowEl.getBoundingClientRect !== "function" || typeof hostEl.getBoundingClientRect !== "function") {
      return;
    }
    const hostRect = hostEl.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const gutterRect = gutterEl && typeof gutterEl.getBoundingClientRect === "function" ? gutterEl.getBoundingClientRect() : null;
    if (hostRect.width > 0 && rowRect.height > 0) {
      const topPx = Math.max(8, Math.round(rowRect.top - hostRect.top));
      const rightPx = gutterRect && gutterRect.width > 0
        ? Math.max(16, Math.round(hostRect.right - gutterRect.left + 8))
        : 336;
      menuEl.style.top = `${topPx}px`;
      menuEl.style.right = `${rightPx}px`;
    }
  };

  let customMountPending = false;
  let customMounted = false;
  let customMountFailed = false;

  const bindPanelInteractions = () => {
    positionPluginsSubmenu();
    for (const btn of containerEl.querySelectorAll("button[data-overview-nav]")) {
      const tabName = btn.getAttribute("data-overview-nav");
      if (tabName === "Plugins") {
        btn.addEventListener("mouseenter", () => {
          clearPluginsHoverClose();
          if (!state.pluginsOpen) {
            state.customizeOpen = false;
            state.pluginsOpen = true;
            paint();
          }
        });
        btn.addEventListener("mouseleave", () => {
          schedulePluginsHoverClose();
        });
      }
      btn.addEventListener("click", (ev) => {
        const tab = btn.getAttribute("data-overview-nav");
        if (tab === "Review") {
          const hasDockedAux = typeof document !== "undefined" && Boolean(document.getElementById("aux-side-panel-wrap"));
          if (hasDockedAux && typeof window !== "undefined" && typeof CustomEvent === "function") {
            const revEv = new CustomEvent("csg:open-review-diff", {
              detail: { conversation_id: state.conversationId, conversationId: state.conversationId, remoteBase },
              cancelable: true
            });
            window.dispatchEvent(revEv);
            if (!revEv.defaultPrevented) {
              window.dispatchEvent(new CustomEvent("csg:open-aux-view", {
                detail: { view: "Review", conversationId: state.conversationId }
              }));
              openAuxSidePanel("Review");
            }
          } else {
            openReviewDiffView({
              conversationId: state.conversationId,
              remoteBase
            });
          }
        } else if (tab === "Terminal") {
          openOrToggleInlineTerminal({ forceOpen: true });
        } else if (tab === "Files") {
          const hasDockedStrip = typeof document !== "undefined" && Boolean(document.getElementById("side-panel-tab-strip-scroller"));
          openAuxSidePanel("Files", { remoteBase, conversationId: state.conversationId });
          if (!hasDockedStrip) {
            openWorkspaceFilesView({ remoteBase, conversationId: state.conversationId });
          }
        } else if (tab === "Plugins") {
          ev.stopPropagation();
          clearPluginsHoverClose();
          state.customizeOpen = false;
          state.pluginsOpen = !state.pluginsOpen;
          paint();
        } else {
          openAuxSidePanel(tab, { remoteBase, conversationId: state.conversationId });
        }
        window.dispatchEvent(new CustomEvent("csg:overview-nav", { detail: { tab } }));
      });
    }
    const plugMenuEl = containerEl.querySelector('[data-overview-plugins-menu="true"]');
    if (plugMenuEl) {
      plugMenuEl.addEventListener("mouseenter", () => {
        clearPluginsHoverClose();
      });
      plugMenuEl.addEventListener("mouseleave", () => {
        schedulePluginsHoverClose();
      });
    }
    const managePluginsBtn = containerEl.querySelector('[data-overview-plugins-manage="true"]');
    if (managePluginsBtn) {
      managePluginsBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearPluginsHoverClose();
        state.pluginsOpen = false;
        paint();
        openPluginsView();
      });
    }
    for (const plugBtn of containerEl.querySelectorAll("[data-overview-plugin-id]")) {
      plugBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearPluginsHoverClose();
        const id = plugBtn.getAttribute("data-overview-plugin-id") || "";
        const auxKind = plugBtn.getAttribute("data-overview-plugin-aux") || "";
        state.pluginsOpen = false;
        paint();
        if (auxKind) {
          window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: auxKind } }));
          openAuxSidePanel(auxKind);
        } else {
          openPluginsView();
        }
        window.dispatchEvent(new CustomEvent("csg:plugin-select", { detail: { id, auxKind } }));
      });
    }
    const toggleBtn = containerEl.querySelector('[data-testid="toggle-overview-panel"]');
    if (toggleBtn) toggleBtn.addEventListener("click", () => setOpen(!state.open));
    const customizeBtn = containerEl.querySelector('[data-testid="overview-panel-customize-trigger"]');
    if (customizeBtn) {
      customizeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (state.pluginsOpen) {
          state.pluginsOpen = false;
          const plugBtn = containerEl.querySelector?.('[data-testid="overview-panel-row-plugins"]');
          if (plugBtn) plugBtn.setAttribute("aria-expanded", "false");
          const plugMenu = containerEl.querySelector?.('[data-overview-plugins-menu="true"]');
          if (plugMenu && typeof plugMenu.remove === "function") plugMenu.remove();
        }
        state.customizeOpen = !state.customizeOpen;
        syncCustomizePopover();
      });
    }
    const existingCustMenu = containerEl.querySelector('[data-overview-customize-menu="true"]');
    if (existingCustMenu) {
      bindCustomizeMenuItems(existingCustMenu);
    }
    const usageHead = containerEl.querySelector(".agy-sidebar-usage-head");
    if (usageHead) {
      usageHead.addEventListener("click", (ev) => {
        if (ev.target?.closest?.('[data-usage-refresh="true"]')) return;
        toggleUsageSection();
      });
    }
    const usageRefreshBtn = containerEl.querySelector('[data-usage-refresh="true"]');
    if (usageRefreshBtn) {
      usageRefreshBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        renderUsageInsideOverview(true);
      });
    }
    renderUsageInsideOverview(false);
    const tasksSeeAll = containerEl.querySelector('[data-overview-tasks-see-all="true"]');
    if (tasksSeeAll) {
      tasksSeeAll.addEventListener("click", () => {
        const hasDockedAux = typeof document !== "undefined" && Boolean(document.getElementById("csg-slot-aux"));
        if (hasDockedAux) {
          openBackgroundTasksSeeAllInAuxPanel({
            backgroundTasks: state.backgroundTasks,
            remoteBase,
            conversationId: state.conversationId,
            fetchFn: fetchImpl
          });
          return;
        }
        state.showAllTasks = !state.showAllTasks;
        paint();
      });
    }
    const goalsSeeAll = containerEl.querySelector('[data-overview-goals-see-all="true"]');
    if (goalsSeeAll) goalsSeeAll.addEventListener("click", () => { state.showAllGoals = !state.showAllGoals; paint(); });
    const artSeeAll = containerEl.querySelector('[data-overview-artifacts-see-all="true"]');
    if (artSeeAll) {
      artSeeAll.addEventListener("click", () => {
        const hasDockedAux = typeof document !== "undefined" && Boolean(document.getElementById("csg-slot-aux"));
        if (hasDockedAux) {
          openArtifactsSeeAllInAuxPanel({
            artifacts: state.artifacts,
            remoteBase,
            conversationId: state.conversationId,
            fetchFn: fetchImpl
          });
          return;
        }
        state.showAllArtifacts = !state.showAllArtifacts;
        paint();
      });
    }
    for (const goalBtn of containerEl.querySelectorAll("[data-goal-id]")) {
      goalBtn.addEventListener("click", () => {
        window.dispatchEvent(new CustomEvent("csg:goal-click", {
          detail: { id: goalBtn.getAttribute("data-goal-id") || "", conversationId: state.conversationId }
        }));
      });
    }
    const subToggle = containerEl.querySelector('[data-overview-subagents-toggle="true"]');
    if (subToggle) {
      subToggle.addEventListener("click", () => {
        toggleCollapsibleSection("subagents", "subagentsExpanded", subToggle);
      });
    }
    const seeAllBtn = containerEl.querySelector('[data-overview-see-all="true"]');
    if (seeAllBtn) {
      seeAllBtn.addEventListener("click", () => {
        const hasDockedAux = typeof document !== "undefined" && Boolean(document.getElementById("csg-slot-aux"));
        if (hasDockedAux) {
          openSubagentsSeeAllInAuxPanel({
            subagents: state.subagents,
            remoteBase,
            conversationId: state.conversationId,
            fetchFn: fetchImpl
          });
          return;
        }
        state.showAllSubagents = !state.showAllSubagents;
        paint();
      });
    }
    const tasksToggle = containerEl.querySelector('[data-overview-tasks-toggle="true"]');
    if (tasksToggle) {
      tasksToggle.addEventListener("click", () => {
        toggleCollapsibleSection("backgroundTasks", "tasksExpanded", tasksToggle);
      });
    }
    const goalsToggle = containerEl.querySelector('[data-overview-goals-toggle="true"]');
    if (goalsToggle) {
      goalsToggle.addEventListener("click", () => {
        toggleCollapsibleSection("goals", "goalsExpanded", goalsToggle);
      });
    }
    const artifactsToggle = containerEl.querySelector('[data-overview-artifacts-toggle="true"]');
    if (artifactsToggle) {
      artifactsToggle.addEventListener("click", () => {
        toggleCollapsibleSection("artifacts", "artifactsExpanded", artifactsToggle);
      });
    }
    for (const artBtn of containerEl.querySelectorAll("[data-artifact-uri]")) {
      artBtn.addEventListener("click", () => {
        const id = artBtn.getAttribute("data-artifact-id") || "";
        const uri = artBtn.getAttribute("data-artifact-uri") || "";
        const title = artBtn.getAttribute("data-artifact-title") || id;
        openArtifactInAuxPanel({
          path: uri,
          uri,
          title,
          remoteBase,
          conversationId: state.conversationId,
          fetchFn: fetchImpl,
          getActiveConversationId: () => state.conversationId
        });
        window.dispatchEvent(new CustomEvent("csg:open-artifact", {
          detail: { id, uri, path: uri, title }
        }));
      });
    }
    for (const subNode of containerEl.querySelectorAll('[data-testid="subagent-node"]')) {
      const openSubagent = () => {
        const cascadeId = subNode.getAttribute("data-cascade-id") || "";
        if (!cascadeId || cascadeId === "active-session") return;
        const label = subNode.querySelector(".agy-hover-label")?.textContent || cascadeId;
        dispatchOverviewJs2Wasm(J2W_OVERVIEW_NODE.subagentInspect, J2W_EV_CLICK, {
          action: "subagent_inspect",
          id: cascadeId,
          conversation_id: state.conversationId || ""
        });
        window.dispatchEvent(new CustomEvent("csg:open-conversation", {
          detail: { id: cascadeId, conversation_id: cascadeId, title: label }
        }));
      };
      subNode.addEventListener("click", (ev) => {
        if (ev.target?.closest?.('[data-testid="subagent-stop"]')) return;
        openSubagent();
      });
      subNode.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openSubagent();
        }
      });
    }
    for (const stopBtn of containerEl.querySelectorAll('[data-testid="subagent-stop"]')) {
      stopBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = stopBtn.getAttribute("data-subagent-id") || "";
        dispatchOverviewJs2Wasm(J2W_OVERVIEW_NODE.subagentStop, J2W_EV_CLICK, {
          action: "subagent_stop",
          id,
          conversation_id: state.conversationId || ""
        });
        window.dispatchEvent(new CustomEvent("csg:subagent-stop", { detail: { id } }));
      });
    }
    for (const taskRow of containerEl.querySelectorAll('[data-testid="background-task-row"]')) {
      const openTask = () => {
        const id = taskRow.getAttribute("data-task-id") || "";
        const kind = taskRow.getAttribute("data-task-kind") || "command";
        if (kind === "command" || kind === "terminal") {
          openOrToggleInlineTerminal({ forceOpen: true });
        }
        window.dispatchEvent(new CustomEvent("csg:background-task-click", {
          detail: { id, kind, conversationId: state.conversationId }
        }));
      };
      taskRow.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("[data-task-cancel-id]")) return;
        openTask();
      });
      taskRow.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openTask();
        }
      });
    }
    for (const cancelBtn of containerEl.querySelectorAll("[data-task-cancel-id]")) {
      cancelBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = cancelBtn.getAttribute("data-task-cancel-id") || "";
        window.dispatchEvent(new CustomEvent("csg:background-task-cancel", {
          detail: { id, conversationId: state.conversationId }
        }));
      });
    }
  };

  const paintJs = () => {
    containerEl.innerHTML = renderOverviewPanelHtml(state);
    bindPanelInteractions();
  };

  const tryMountCustomOverview = () => {
    if (
      destroyed ||
      customMounted ||
      customMountPending ||
      customMountFailed ||
      !shouldUseCustomOverview()
    ) {
      return false;
    }
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (!applier || typeof applier.mountSurface !== "function") {
      return false;
    }
    const surfaceId = resolveOverviewSurfaceId(options);
    customMountPending = true;
    try {
      Promise.resolve(applier.mountSurface(surfaceId, containerEl, { bindEvents: false }))
        .then((res) => {
          customMountPending = false;
          if (destroyed) return;
          if (res && Number(res.patchLen || 0) > 0) {
            customMounted = true;
            if (typeof containerEl.setAttribute === "function") {
              containerEl.setAttribute("data-ab-mode", "custom");
            }
            bindPanelInteractions();
          } else {
            customMountFailed = true;
            if (typeof containerEl.setAttribute === "function") {
              containerEl.setAttribute("data-ab-mode", "js-fallback");
            }
            paintJs();
          }
        })
        .catch(() => {
          customMountPending = false;
          if (destroyed) return;
          customMountFailed = true;
          if (typeof containerEl.setAttribute === "function") {
            containerEl.setAttribute("data-ab-mode", "js-fallback");
          }
          paintJs();
        });
      return true;
    } catch {
      customMountPending = false;
      customMountFailed = true;
      return false;
    }
  };

  const paint = () => {
    if (!customMounted && shouldUseCustomOverview() && tryMountCustomOverview()) {
      return;
    }
    paintJs();
  };

  const fetchOverview = () => {
    if (destroyed || options.fetchLive === false || !fetchImpl) return Promise.resolve();
    if (typeof document !== "undefined" && document.hidden) return Promise.resolve();
    if (overviewAbort) {
      try { overviewAbort.abort(); } catch {}
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    overviewAbort = controller;
    const reqEpoch = convEpoch;
    const reqCid = state.conversationId;
    const isStale = () => destroyed || reqEpoch !== convEpoch || reqCid !== state.conversationId;
    const qs = reqCid ? `?id=${encodeURIComponent(reqCid)}` : "";
    const fetchOpts = controller ? { credentials: "include", signal: controller.signal } : { credentials: "include" };

    const primaryUrl = reqCid
      ? `${remoteBase}/api/conversations/${encodeURIComponent(reqCid)}/overview`
      : `${remoteBase}/api/overview`;
    const fallbackUrl = reqCid ? `${remoteBase}/api/overview${qs}` : null;

    const isGuestNoRemote =
      typeof window !== "undefined" &&
      window.__CSG_SSR_STATE__ &&
      window.__CSG_SSR_STATE__.authenticated === false &&
      !window.__APP_CONFIG__;
    if (isGuestNoRemote) {
      return Promise.resolve(null);
    }

    const loadOverviewJson = () => fetchImpl(primaryUrl, fetchOpts)
      .then((r) => (r && r.ok ? r.json().catch(() => null) : null))
      .then((data) => {
        if ((data && data.ok !== false) || !fallbackUrl || isStale()) return data;
        return fetchImpl(fallbackUrl, fetchOpts).then((r2) => (r2 && r2.ok ? r2.json().catch(() => null) : null));
      });

    const overviewSig = () => {
      try {
        return JSON.stringify([
          state.review,
          state.subagents,
          state.subagentsTotal,
          state.backgroundTasks,
          state.backgroundTasksTotal,
          state.goals,
          state.goalsTotal,
          state.artifacts,
          state.artifactsTotal,
          state.plugins
        ]);
      } catch {
        return "";
      }
    };

    return loadOverviewJson()
      .then((data) => {
        if (isStale() || !data) return;
        const prevSig = overviewSig();
        applyOverviewPayload(state, data);
        if (typeof data.overview_open === "boolean" && !userToggledInSession && data.overview_open !== state.open) {
          setOpen(data.overview_open, { fromSync: true });
        }
        const nextSig = overviewSig();
        if (!prevSig || nextSig !== prevSig) {
          paint();
        }
        if (reqCid && (!Array.isArray(state.artifacts) || state.artifacts.length === 0)) {
          return fetchImpl(`${remoteBase}/api/thread/snapshot?id=${encodeURIComponent(reqCid)}&limit=1`, fetchOpts)
            .then((sr) => (sr && sr.ok ? sr.json().catch(() => null) : null))
            .then((snap) => {
              if (isStale()) return;
              if (snap && Array.isArray(snap.artifacts) && snap.artifacts.length > 0) {
                state.artifacts = snap.artifacts;
                state.artifactsTotal = snap.artifacts.length;
                paint();
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  };

  const scheduleRefresh = () => {
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    if (options.fetchLive === false) return;
    if (typeof document !== "undefined" && document.hidden) return;
    refreshTimer = setInterval(fetchOverview, options.pollMs || 5000);
  };

  const onVisChange = () => {
    if (typeof document !== "undefined" && document.hidden) {
      if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    } else {
      fetchOverview();
      scheduleRefresh();
    }
  };

  const onDocToggle = (ev) => {
    const t = ev.target?.closest?.('[data-testid="toggle-overview-panel"]');
    if (t && !containerEl.contains(t)) {
      if (t.dataset && t.dataset.csgEditorBound === "1") return;
      setOpen(!state.open);
      return;
    }
    if (state.customizeOpen) {
      const inMenu = ev.target?.closest?.('[data-overview-customize-menu="true"]');
      const inTrig = ev.target?.closest?.('[data-testid="overview-panel-customize-trigger"]');
      if (!inMenu && !inTrig) {
        state.customizeOpen = false;
        syncCustomizePopover();
      }
    }
    if (state.pluginsOpen) {
      const inPlugMenu = ev.target?.closest?.('[data-overview-plugins-menu="true"]');
      const inPlugBtn = ev.target?.closest?.('[data-testid="overview-panel-row-plugins"]');
      if (!inPlugMenu && !inPlugBtn) {
        state.pluginsOpen = false;
        paint();
      }
    }
  };

  const onDocKeyDown = (ev) => {
    if (state.customizeOpen && ev.key === "Escape") {
      ev.stopPropagation();
      state.customizeOpen = false;
      syncCustomizePopover();
      containerEl.querySelector?.('[data-testid="overview-panel-customize-trigger"]')?.focus?.();
    } else if (state.pluginsOpen && ev.key === "Escape") {
      ev.stopPropagation();
      state.pluginsOpen = false;
      paint();
      containerEl.querySelector?.('[data-testid="overview-panel-row-plugins"]')?.focus?.();
    }
  };

  const onThreadSnapshot = (ev) => {
    const snap = ev?.detail;
    if (!snap || (snap.conversation_id && state.conversationId && snap.conversation_id !== state.conversationId)) return;
    if (Array.isArray(snap.artifacts)) {
      state.artifacts = snap.artifacts;
      state.artifactsTotal = snap.artifacts.length;
      paint();
    }
  };

  const onUsageUpdated = (ev) => {
    const data = ev?.detail;
    if (destroyed || !data || typeof data !== "object") return;
    cachedOverviewUsageData = data;
    cachedOverviewUsageAt = Date.now();
    paintUsageHost(data);
  };

  readSharedUsageCache();
  paint();
  syncExternalToggles();
  fetchOverview();
  scheduleRefresh();
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisChange);
    document.addEventListener("click", onDocToggle);
    document.addEventListener("keydown", onDocKeyDown);
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:thread-snapshot", onThreadSnapshot);
    window.addEventListener("csg:usage-updated", onUsageUpdated);
  }

  const handle = {
    el: containerEl,
    isOpen: () => state.open,
    isUsageOpen: () => state.usageOpen,
    setOpen,
    toggle: () => setOpen(!state.open),
    toggleUsageSection,
    refresh: fetchOverview,
    applyData: (data) => {
      if (destroyed || !data || typeof data !== "object") return false;
      applyOverviewPayload(state, data);
      paint();
      return true;
    },
    setArtifacts: (list) => {
      state.artifacts = Array.isArray(list) ? list : [];
      state.artifactsTotal = state.artifacts.length;
      paint();
    },
    setConversationId: (cid) => {
      convEpoch++;
      bumpArtifactEpoch();
      state.conversationId = cid || "";
      state.artifacts = [];
      state.artifactsTotal = 0;
      state.subagents = [];
      state.subagentsTotal = 0;
      state.backgroundTasks = [];
      state.backgroundTasksTotal = 0;
      state.goals = [];
      state.goalsTotal = 0;
      state.review = { files: 0, additions: 0, deletions: 0 };
      state.reviewDetail = null;
      paint();
      return fetchOverview();
    },
    getArtifacts: () => state.artifacts.slice(),
    destroy: () => {
      destroyed = true;
      convEpoch++;
      clearPluginsHoverClose();
      bumpArtifactEpoch();
      if (activeOverviewHandle === handle) activeOverviewHandle = null;
      if (overviewAbort) {
        try { overviewAbort.abort(); } catch {}
        overviewAbort = null;
      }
      if (refreshTimer) clearInterval(refreshTimer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisChange);
        document.removeEventListener("click", onDocToggle);
        document.removeEventListener("keydown", onDocKeyDown);
      }
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("csg:thread-snapshot", onThreadSnapshot);
        window.removeEventListener("csg:usage-updated", onUsageUpdated);
      }
    }
  };
  activeOverviewHandle = handle;
  return handle;
}

export function toggleUsageSection(force) {
  if (activeOverviewHandle && typeof activeOverviewHandle.toggleUsageSection === "function") {
    return activeOverviewHandle.toggleUsageSection(force);
  }
  const next = typeof force === "boolean" ? force : !readSidebarUsageOpenPref();
  writeSidebarUsageOpenPref(next);
  if (typeof document !== "undefined") {
    const sec = document.getElementById("agy-sidebar-usage-section");
    if (sec) sec.setAttribute("data-open", next ? "true" : "false");
  }
  return next;
}

if (typeof window !== "undefined") {
  ensureAuxRightPanelParityStyle();
  window.CSGOverviewPanel = Object.freeze({
    OVERVIEW_SURFACE_ID,
    OVERVIEW_TESTIDS,
    OVERVIEW_SECTION_ITEMS,
    ensureAuxRightPanelParityStyle,
    getOverviewRenderMode,
    shouldUseCustomOverview,
    mountOverviewSurfaceAB,
    formatNicheStatusSummary,
    renderReviewDetailHtml,
    renderOverviewPanelHtml,
    renderSubagentRowHtml,
    renderBackgroundTaskRowHtml,
    renderGoalRowHtml,
    renderArtifactRowHtml,
    isSafeArtifactPath,
    isImageFilePath,
    mountPhotoViewer,
    openPhotoViewerInAuxPanel,
    PHOTO_VIEWER_TESTIDS,
    openArtifactInAuxPanel,
    openArtifactsSeeAllInAuxPanel,
    openSubagentsSeeAllInAuxPanel,
    openSubagentDetailInAuxPanel,
    openBackgroundTasksSeeAllInAuxPanel,
    openBackgroundTaskDetailInAuxPanel,
    openOverviewHubInAuxPanel,
    OVERVIEW_HUB_SECTIONS,
    filterOverviewSearchItems,
    mountOverviewHub,
    mountSubagentsListView,
    mountSubagentDetailView,
    mountBackgroundTasksListView,
    mountBackgroundTaskDetailView,
    mountArtifactsView,
    renderArtifactsViewHtml,
    classifyArtifactType,
    filterArtifacts,
    getArtifacts: () => (activeOverviewHandle ? activeOverviewHandle.getArtifacts() : []),
    openAuxSidePanel,
    openOrToggleInlineTerminal,
    renderSwarmPanel,
    mountOverviewPanel,
    toggle: () => (activeOverviewHandle ? activeOverviewHandle.toggle() : false),
    setOpen: (next) => (activeOverviewHandle ? activeOverviewHandle.setOpen(next) : false),
    toggleUsageSection
  });

  if (!window.__csgOverviewTermToggleBound && typeof window.addEventListener === "function") {
    window.__csgOverviewTermToggleBound = true;
    window.addEventListener("csg:toggle-terminal-pane", (ev) => {
      if (ev?.defaultPrevented) return;
      const action = ev?.detail?.action || "toggle";
      openOrToggleInlineTerminal({ forceOpen: action === "open" || action === "new" || action === "split" });
    });
  }
}
