/*
 * Interactive UI controller for:
 *   1. Mod & Patch Separation (Stock vs KNOWN_MODS)
 *   2. Seasonal Parity Anchors (main.js L14541-L14542, L20711-L20767)
 *   3. Kali / Security Tooling Surfaces
 */

import {
  KNOWN_MODS,
  SEASONAL_ANCHORS,
  REAL_PROVIDERS,
  KALI_TOOL_ROUTES,
  KALI_DESIGN_SURFACES
} from "./mods_data.js";

/* Canonical C-side action_name table mirrored from src/uikit/mods/csg_uikit_mods.c */
export const CSG_MODS_ACTION_MAP = Object.freeze({
  "toggle-master":   "mods.toggleMasterGate",
  "toggle-mod":      "mods.toggleEntry",
  "prio-up":         "mods.movePriorityUp",
  "prio-down":       "mods.movePriorityDown",
  "reset-stock":     "mods.resetToStock",
  "filter-all":      "mods.filterAll",
  "filter-enabled":  "mods.filterEnabled",
  "filter-conflict": "mods.filterConflicts",
  "toggle-seasonal": "seasonal.toggleTouches",
  "toggle-hat":      "seasonal.openHolidayGift",
  "hide-hat":        "seasonal.hideHolidayHat",
  "celebrate":       "seasonal.celebrate",
  "dismiss-frost":   "seasonal.dismissFrost",
  "tab-mods":        "mods.selectTabMods",
  "tab-seasonal":    "mods.selectTabSeasonal",
  "tab-kali":        "mods.selectTabKali"
});

const SEASONAL_TOUCHES_KEY = "jetski.seasonalTouches.enabled";

function serializeBool(val) {
  return val ? "true" : "false";
}

function deserializeBool(raw) {
  return raw !== "false";
}

const HOLIDAY_HAT_WEBP =
  "data:image/webp;base64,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";

const PARTY_BURST_ITEMS = [
  { emoji: "\ud83c\udf81", fontSizePx: 19 },
  { emoji: "\ud83c\udf84", fontSizePx: 18 },
  { emoji: "\ud83c\udf89", fontSizePx: 18 },
  { emoji: "\u2744\ufe0f", fontSizePx: 15 },
  { emoji: "\ud83c\udf81", fontSizePx: 15 },
  { emoji: "\u2728", fontSizePx: 13 },
  { emoji: "\u2728", fontSizePx: 12 },
  { emoji: "\u2744\ufe0f", fontSizePx: 12 }
];

const SVG_CLOSE_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_CLOSE_12 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_ARROW_UP_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-541.85l-184,184L253.85-400L480-626.15L706.15-400L664-357.85l-184-184Z"></path></svg>';

const SVG_ARROW_DOWN_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"></path></svg>';

const SVG_SEARCH_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="absolute left-2 text-muted-foreground pointer-events-none"><path d="M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';

const SVG_RESTART_ALT_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z"></path></svg>';

const SVG_TUNE_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-colors"><path d="M440-140v-200h60v70h320v60H500v70h-60Zm-300-70v-60h240v60H140Zm160-170v-70H140v-60h160v-70h60v200h-60Zm120-70v-60h400v60H420Zm160-170v-200h60v70h160v60H640v70h-60Zm-440-70v-60h380v60H140Z"></path></svg>';

const SVG_PALETTE_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-colors"><path d="M479.23-100q-77.77,0-146.92-29.96T211.54-211.54T129.96-332.5T100-480q0-79.15 30.77-148.5t83.58-120.65t123.54-81.08T488.77-860q75,0 142.15,25.58t117.96,70.81t80.96,107.5T860-521.08q0,103.85-61.73,162.46T640-300H567.54q-17.08,0-27.31,11.15T530-262.46q0,18.54 15,38.54T560-178q0,39.61-21.92,58.81T479.23-100ZM480-480ZM295.69-464.31Q310-478.62 310-500t-14.31-35.69T260-550t-35.69,14.31T210-500t14.31,35.69T260-450t35.69-14.31Zm120-160Q430-638.62 430-660t-14.31-35.69T380-710t-35.69,14.31T330-660t14.31,35.69T380-610t35.69-14.31Zm200,0Q630-638.62 630-660t-14.31-35.69T580-710t-35.69,14.31T530-660t14.31,35.69T580-610t35.69-14.31Zm120,160Q750-478.62 750-500t-14.31-35.69T700-550t-35.69,14.31T650-500t14.31,35.69T700-450t35.69-14.31ZM479.23-160q9.77,0 15.27-4.81T500-178q0-14-15-31.46t-15-54.69q0-42.77 29-69.31T570-360h70q70.62,0 115.31-41.38T800-521.08q0-121.38-93.08-200.15T488.77-800q-137.15,0-232.96,93T160-480q0,133 93.5,226.5T479.23-160Z"></path></svg>';

const SVG_SHIELD_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-colors"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"></path></svg>';

const BTN_XS_BASE =
  "agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-6 text-sm rounded-md gap-1 px-2.5";

const BTN_SM_SECONDARY =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_SM_PRIMARY =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_ICON_SM =
  "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md";

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeHttpsUrl(rawUrl) {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed || !/^https:\/\/[^/\\]/i.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function validateScope(target, scope) {
  const t = String(target || "").trim();
  const s = String(scope || "").trim();
  if (!t || !s || t.length > 253 || s.length > 253) return false;
  if (!/^[A-Za-z0-9.:-]+$/.test(t)) return false;
  return t === s || t.endsWith("." + s);
}

function renderSwitchButton({ action, checked, disabled = false, extraAttrs = "" }) {
  const bgCls = checked ? "bg-primary" : "bg-secondary";
  const thumbCls = checked ? "translate-x-[24px]" : "translate-x-[4px]";
  return `<button type="button" role="switch" aria-checked="${checked ? "true" : "false"}" data-action="${escapeHtml(action)}"${extraAttrs}${disabled ? " disabled" : ""} class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 ${bgCls} cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${thumbCls} rtl:-translate-x-[4px]"></span></button>`;
}

export function mountModsSurface(rootEl, initialOpts = {}) {
  if (!rootEl) return null;

  const STORAGE_KEY = "csg.known_mods.state.v1";

  function loadPersistedState() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function loadSeasonalSetting(savedObj) {
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(SEASONAL_TOUCHES_KEY);
        if (raw !== null) return deserializeBool(raw);
      }
    } catch {}
    return typeof savedObj?.seasonalTouchesEnabled === "boolean" ? savedObj.seasonalTouchesEnabled : true;
  }

  function persistState() {
    try {
      if (typeof localStorage === "undefined") return;
      const payload = {
        patchesEnabled: state.patchesEnabled,
        mods: Object.fromEntries(KNOWN_MODS.map((m) => [m.key, state.enabledSet.has(m.key)])),
        order: state.order,
        seasonalTouchesEnabled: state.seasonalTouchesEnabled,
        resetCount: state.resetCount
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem(SEASONAL_TOUCHES_KEY, serializeBool(state.seasonalTouchesEnabled));
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:mods:state-changed", { detail: payload }));
      }
    } catch {}
  }

  const saved = loadPersistedState();
  const validKeys = new Set(KNOWN_MODS.map((m) => m.key));
  const initialOrder = Array.isArray(saved?.order) && saved.order.length === KNOWN_MODS.length && saved.order.every((k) => validKeys.has(k))
    ? saved.order.slice()
    : KNOWN_MODS.map((m) => m.key);
  const initialEnabled = new Set(
    saved?.mods && typeof saved.mods === "object"
      ? KNOWN_MODS.filter((m) => saved.mods[m.key] === true).map((m) => m.key)
      : []
  );
  const initialSeasonal = loadSeasonalSetting(saved);
  const holidayBlogUrl = sanitizeHttpsUrl(initialOpts.holidayBlogUrl);

  const state = {
    activeTab: initialOpts.activeTab || "mods",
    patchesEnabled: typeof saved?.patchesEnabled === "boolean" ? saved.patchesEnabled : true,
    enabledSet: initialEnabled,
    order: initialOrder,
    filter: "all",
    query: "",
    resetCount: Number.isFinite(saved?.resetCount) ? saved.resetCount : 0,
    seasonalTouchesEnabled: initialSeasonal,
    holidayHatOpen: initialSeasonal,
    holidayFrostDismissed: !initialSeasonal,
    selectedProvider: "antigravity",
    kaliTarget: initialOpts.kaliTarget ?? "",
    kaliScope: initialOpts.kaliScope ?? "",
    kaliScopeChecked: null,
    kaliDiffOpen: true
  };

  const modByKey = new Map(KNOWN_MODS.map((m) => [m.key, m]));

  function activeConflictsFor(mod) {
    if (!state.enabledSet.has(mod.key)) return [];
    return mod.conflicts.filter((c) => state.enabledSet.has(c));
  }

  function renderModsTab() {
    const q = state.query.trim().toLowerCase();
    const orderedMods = state.order.map((k) => modByKey.get(k));
    const filtered = orderedMods.filter((m) => {
      const enabled = state.enabledSet.has(m.key);
      const conflicts = activeConflictsFor(m);
      if (state.filter === "enabled" && !enabled) return false;
      if (state.filter === "disabled" && enabled) return false;
      if (state.filter === "restart" && !m.requiresRestart) return false;
      if (state.filter === "conflicts" && conflicts.length === 0) return false;
      if (q) {
        const hay = `${m.key} ${m.displayName} ${m.patchTarget} ${m.stockOverride} ${m.behavior}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rowsHtml = filtered.map((m) => {
      const slot = state.order.indexOf(m.key);
      const enabled = state.enabledSet.has(m.key);
      const conflicts = activeConflictsFor(m);
      return `
        <div id="mod-${escapeHtml(m.key)}" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" data-mod-key="${escapeHtml(m.key)}">
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="text-xs font-medium text-muted-foreground tabular-nums w-5 text-center">#${slot + 1}</span>
            <div class="flex flex-col gap-0.5">
              <button type="button" class="${BTN_ICON_SM}" data-action="prio-up" data-slot="${slot}" ${slot === 0 ? "disabled" : ""} aria-label="Move ${escapeHtml(m.key)} up">${SVG_ARROW_UP_14}</button>
              <button type="button" class="${BTN_ICON_SM}" data-action="prio-down" data-slot="${slot}" ${slot === state.order.length - 1 ? "disabled" : ""} aria-label="Move ${escapeHtml(m.key)} down">${SVG_ARROW_DOWN_14}</button>
            </div>
          </div>
          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <div class="flex min-w-0 flex-wrap items-center gap-1.5">
              <span class="font-medium text-foreground">${escapeHtml(m.displayName)}</span>
              <code class="text-xs text-muted-foreground font-mono">${escapeHtml(m.key)}</code>
              <span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-xs bg-secondary text-secondary-foreground">${escapeHtml(m.layer)}</span>
              ${m.requiresRestart ? '<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-xs bg-secondary text-secondary-foreground">Restart</span>' : ""}
              ${conflicts.length ? `<span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-xs bg-secondary text-error">Conflict: ${escapeHtml(conflicts.join(", "))}</span>` : ""}
            </div>
            <span class="text-sm text-muted-foreground whitespace-pre-wrap">${escapeHtml(m.behavior)}</span>
            <span class="text-xs text-muted-foreground font-mono truncate">${escapeHtml(m.patchTarget)}</span>
          </div>
          <div class="shrink-0">
            ${renderSwitchButton({
              action: "toggle-mod",
              checked: enabled,
              disabled: !state.patchesEnabled,
              extraAttrs: ` data-mod="${escapeHtml(m.key)}" aria-label="${escapeHtml(m.displayName)}"`
            })}
          </div>
        </div>
      `;
    }).join("");

    const filterBtns = [
      ["all", `All (${KNOWN_MODS.length})`],
      ["enabled", `Enabled (${state.enabledSet.size})`],
      ["disabled", `Inactive (${KNOWN_MODS.length - state.enabledSet.size})`],
      ["restart", "Restart Required"],
      ["conflicts", "Conflicts"]
    ].map(([id, label]) => {
      const cls = state.filter === id
        ? `${BTN_XS_BASE} bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none`
        : `${BTN_XS_BASE} bg-secondary text-secondary-foreground hover:text-foreground border-none`;
      return `<button type="button" class="${cls}" data-action="set-filter" data-filter="${id}">${label}</button>`;
    }).join("");

    return `
      <div class="flex flex-col gap-2 w-full mb-2 bg-transparent">
        <div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">
          <div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">
            <h2 class="text-2xl m-0 font-medium truncate text-foreground">Mods</h2>
            <div class="text-muted-foreground bg-transparent">Manage extensions, priority order, and patch overrides.</div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" class="${BTN_SM_SECONDARY}" data-action="toggle-master">Master Gate: ${state.patchesEnabled ? "ON" : "OFF"}</button>
            <button type="button" class="${BTN_SM_SECONDARY}" data-action="reset-stock">Reset to Default</button>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-4 w-full">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">${filterBtns}</div>
          <div class="agy-field focus-within-ring relative flex items-center h-8 rounded-lg bg-sidebar-muted border border-border w-64">
            ${SVG_SEARCH_16}
            <input type="search" data-action="search-mods" value="${escapeHtml(state.query)}" placeholder="Filter mods..." aria-label="Filter mods" class="w-full h-full !pl-7 pr-3 bg-transparent outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" />
          </div>
        </div>

        <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          ${rowsHtml || '<div class="py-3 px-3 text-sm text-muted-foreground">No matching entries.</div>'}
        </div>
      </div>
    `;
  }

  function renderSeasonalTab() {
    const burstSpans = PARTY_BURST_ITEMS.map((item) =>
      `<span class="absolute left-0 top-0 block leading-none" style="font-size: ${item.fontSizePx}px; opacity: 0;">${item.emoji}</span>`
    ).join("");

    const blogLinkHtml = holidayBlogUrl
      ? `<a class="${BTN_XS_BASE} bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" href="${escapeHtml(holidayBlogUrl)}" target="_blank" rel="noopener noreferrer" data-testid="holiday-hat-blog-link"${!state.holidayHatOpen ? ' tabindex="-1"' : ""}>Learn more</a>`
      : "";

    return `
      <div class="flex flex-col gap-2 w-full mb-2 bg-transparent">
        <div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">
          <div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">
            <h2 class="text-2xl m-0 font-medium truncate text-foreground">Appearance</h2>
            <div class="text-muted-foreground bg-transparent">Customize theme and seasonal interface details.</div>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-8 w-full">
        <div class="space-y-2">
          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div id="appearance-seasonal-touches" class="w-full" data-testid="seasonal-touches-setting-row">
              <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span class="min-w-0" id="seasonal-touches-label">Seasonal touches</span>
                  </div>
                  <span class="text-sm text-muted-foreground whitespace-pre-wrap" id="seasonal-touches-desc">Small holiday details through Jan 1</span>
                </div>
                <div class="shrink-0">
                  ${renderSwitchButton({
                    action: "toggle-seasonal",
                    checked: state.seasonalTouchesEnabled,
                    extraAttrs: ' aria-labelledby="seasonal-touches-label" aria-describedby="seasonal-touches-desc"'
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <div data-testid="agent-input-box" class="flex flex-col w-full shrink-0 pt-12">
            <div class="relative w-full">
              <div aria-hidden="true" data-find-ignore="true" data-testid="holiday-hat-party-burst" class="pointer-events-none absolute overflow-visible select-none z-[5]" style="left: 26px; top: -8px; width: 0px; height: 0px;">
                ${burstSpans}
              </div>
              <button type="button" data-testid="holiday-hat-button" aria-label="Holiday gift" aria-expanded="${state.holidayHatOpen ? "true" : "false"}" aria-controls="csg-holiday-hat-card-wrapper" data-action="toggle-hat" class="absolute left-0 top-0 cursor-pointer select-none rounded-xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring z-[5]" style="width: 70px; transform: translate(-34px, -42px); transform-origin: 62% 88%; filter: drop-shadow(rgba(0, 0, 0, 0.6) 0px 5px 7px); opacity: 1; pointer-events: auto; transition: opacity 300ms ease;">
                <img src="${HOLIDAY_HAT_WEBP}" alt="" draggable="false" class="pointer-events-none block h-auto w-full select-none" style="transform: rotate(-18deg); transform-origin: 62% 88%;">
              </button>
              <div id="csg-holiday-hat-card-wrapper" role="region" aria-label="Holiday reset gift"${!state.holidayHatOpen ? ' aria-hidden="true"' : ""} data-testid="holiday-hat-card-wrapper" data-open="${state.holidayHatOpen ? "true" : "false"}" class="relative overflow-hidden" style="height: ${state.holidayHatOpen ? "auto" : "0px"}; margin-inline: 14px; transition: height 460ms cubic-bezier(0.22, 1, 0.36, 1);">
                <div data-testid="holiday-hat-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground" style="padding: 14px 16px 19px;">
                  <div class="flex items-start gap-3">
                    <span aria-hidden="true" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">${SVG_RESTART_ALT_16}</span>
                    <div class="min-w-0 flex-1">
                      <div data-testid="holiday-hat-title" class="text-sm font-medium text-foreground">A holiday reset, on us</div>
                      <div data-testid="holiday-hat-subtitle" class="mt-0.5 text-xs text-muted-foreground">Your Gemini usage limits have been reset!</div>
                    </div>
                    <button class="${BTN_ICON_SM} ms-auto shrink-0" aria-label="Hide holiday hat" type="button" data-action="hide-hat" data-testid="holiday-hat-close-button"${!state.holidayHatOpen ? ' disabled="" tabindex="-1"' : ""}>${SVG_CLOSE_14}</button>
                  </div>
                  <div class="mt-3 flex flex-wrap items-center gap-2 ps-10" style="visibility: visible;">
                    <button class="${BTN_XS_BASE} bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none" type="button" data-action="celebrate" data-testid="holiday-hat-celebrate-button"${!state.holidayHatOpen ? ' disabled="" tabindex="-1"' : ""}>Got it</button>
                    ${blogLinkHtml}
                  </div>
                </div>
              </div>
            </div>

            <div id="antigravity.agentSidePanelInputBox" class="surface-composer relative flex flex-col p-px rounded-2xl bg-card-border">
              <div data-testid="holiday-snow-overlay" data-context-fraction="0.00" class="pointer-events-none absolute inset-0 z-[2]" style="contain: layout; --snow-ridge-top: -8px; --snow-dismiss-top: -97px;">
                <canvas aria-hidden="true" class="pointer-events-none absolute block"></canvas>
                <div data-testid="holiday-snow-ridge-hit" class="pointer-events-auto absolute left-4 right-4 h-[8px]" style="top: var(--snow-ridge-top, -8px);"></div>
                <button type="button" data-testid="holiday-frost-dismiss-button" aria-label="Hide Seasonal Touches" data-action="dismiss-frost" class="absolute z-[3] flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm transition-[opacity,background-color] duration-150 hover:bg-secondary hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring pointer-events-auto can-hover:pointer-events-none can-hover:opacity-0" style="top: var(--snow-dismiss-top, -97px); right: -12px;">${SVG_CLOSE_12}</button>
              </div>
              <div data-chat-mention-drop-target="" class="surface-composer-card relative z-[1] flex flex-col gap-0 p-1 rounded-[calc(theme(borderRadius.2xl)-1px)] bg-card">
                <div aria-hidden="true" data-testid="holiday-frost-overlay" class="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]">
                  <canvas class="absolute left-0 top-0 block"></canvas>
                </div>
                <div class="px-3 py-2 text-xs text-muted-foreground">Seasonal composer preview</div>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <h3 class="m-0 font-medium">Seasonal Anchors (${SEASONAL_ANCHORS.length})</h3>
          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${SEASONAL_ANCHORS.map((a) => `
              <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center text-sm">
                <span class="font-mono text-xs text-foreground">${escapeHtml(a.testId)}</span>
                <span class="text-xs text-muted-foreground font-mono truncate">${escapeHtml(a.artifact)}</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderKaliTab() {
    const scopeResult = state.kaliScopeChecked === null
      ? "Enter a target host and authorized scope to verify."
      : state.kaliScopeChecked
        ? `ALLOWED: "${state.kaliTarget}" matches authorized scope "${state.kaliScope}".`
        : `BLOCKED: "${state.kaliTarget}" is outside authorized scope "${state.kaliScope}".`;

    const providerBtns = REAL_PROVIDERS.map((p) => {
      const cls = state.selectedProvider === p.slug
        ? `${BTN_XS_BASE} bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none`
        : `${BTN_XS_BASE} bg-secondary text-secondary-foreground hover:text-foreground border-none`;
      return `<button type="button" class="${cls}" data-action="select-provider" data-provider="${escapeHtml(p.slug)}">${escapeHtml(p.slug)}</button>`;
    }).join("");

    return `
      <div class="flex flex-col gap-2 w-full mb-2 bg-transparent">
        <div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">
          <div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">
            <h2 class="text-2xl m-0 font-medium truncate text-foreground">Security</h2>
            <div class="text-muted-foreground bg-transparent">Provider routing, scope validation, and audit state.</div>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-6 w-full">
        <div id="kali-security-0001" class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="py-2 px-3 flex flex-col gap-2">
            <div class="font-medium text-foreground">${escapeHtml(KALI_DESIGN_SURFACES[0].title)}</div>
            <div class="flex flex-wrap items-center gap-1.5">${providerBtns}</div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-border text-muted-foreground">
                  <th class="py-2 px-3 font-medium">Generic Tool</th>
                  <th class="py-2 px-3 font-medium">Antigravity</th>
                  <th class="py-2 px-3 font-medium">Claude Code</th>
                  <th class="py-2 px-3 font-medium">Gemini CLI</th>
                  <th class="py-2 px-3 font-medium">Scope Gate</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                ${KALI_TOOL_ROUTES.map((r) => `
                  <tr>
                    <td class="py-2 px-3 font-mono">${escapeHtml(r.generic)}</td>
                    <td class="py-2 px-3 font-mono">${escapeHtml(r.antigravity)}</td>
                    <td class="py-2 px-3 font-mono">${escapeHtml(r.claudeCode)}</td>
                    <td class="py-2 px-3 font-mono">${escapeHtml(r.geminiCli)}</td>
                    <td class="py-2 px-3">${r.scopeGate ? "Required" : "Local"}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div id="kali-security-0002" class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="py-3 px-3 flex flex-col gap-3">
            <div class="font-medium text-foreground">${escapeHtml(KALI_DESIGN_SURFACES[1].title)}</div>
            <div class="text-sm text-muted-foreground">${escapeHtml(KALI_DESIGN_SURFACES[1].summary)}</div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="agy-field focus-within-ring relative flex items-center h-8 rounded-lg bg-sidebar-muted border border-border flex-1 min-w-[160px]">
                <input type="text" data-action="kali-target" value="${escapeHtml(state.kaliTarget)}" placeholder="Target host" aria-label="Target host" class="w-full h-full px-2.5 bg-transparent outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" />
              </div>
              <div class="agy-field focus-within-ring relative flex items-center h-8 rounded-lg bg-sidebar-muted border border-border flex-1 min-w-[160px]">
                <input type="text" data-action="kali-scope" value="${escapeHtml(state.kaliScope)}" placeholder="Authorized scope" aria-label="Authorized scope" class="w-full h-full px-2.5 bg-transparent outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" />
              </div>
              <button type="button" class="${BTN_SM_PRIMARY}" data-action="verify-scope">Verify Scope</button>
            </div>
            <div class="text-xs font-medium text-foreground">${escapeHtml(scopeResult)}</div>
          </div>

          <div id="kali-security-0003" class="py-3 px-3 flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <div class="font-medium text-foreground">${escapeHtml(KALI_DESIGN_SURFACES[2].title)}</div>
              <button type="button" class="${BTN_SM_SECONDARY}" data-action="toggle-diff">${state.kaliDiffOpen ? "Hide Diff" : "Show Diff"}</button>
            </div>
            ${state.kaliDiffOpen ? `<pre class="m-0 p-2.5 rounded-lg bg-sidebar-muted border border-border font-mono text-xs overflow-x-auto text-foreground">--- stock/antigravity_state.pbtxt
+++ mods/antigravity_state.pbtxt
- custom_models_config: { /* stripped in stock mode */ }
+ provider_route: "${escapeHtml(state.selectedProvider)}"</pre>` : ""}
          </div>

          <div id="kali-security-0004" class="py-3 px-3 flex flex-col gap-1">
            <div class="font-medium text-foreground">${escapeHtml(KALI_DESIGN_SURFACES[3].title)}</div>
            <div class="text-sm text-muted-foreground">${escapeHtml(KALI_DESIGN_SURFACES[3].summary)}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderNavButton(tabId, label, iconSvg) {
    const active = state.activeTab === tabId;
    const btnCls = active
      ? "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none bg-sidebar-secondary"
      : "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none hover:bg-sidebar-muted";
    const textCls = active
      ? "transition-colors select-none truncate flex-1 text-foreground"
      : "transition-colors select-none truncate flex-1 text-secondary-foreground group-hover/nav-item:text-foreground";
    return `
      <div class="relative group/nav-item mx-2">
        <button type="button" data-action="set-tab" data-tab="${tabId}"${active ? ' aria-current="page"' : ""} class="${btnCls}">
          ${iconSvg}
          <span class="${textCls}">${escapeHtml(label)}</span>
        </button>
      </div>
    `;
  }

  function render() {
    const contentHtml = state.activeTab === "mods"
      ? renderModsTab()
      : state.activeTab === "seasonal"
        ? renderSeasonalTab()
        : renderKaliTab();

    rootEl.innerHTML = `
      <div role="dialog" data-modal-shell="" aria-label="Settings" class="agy-dialog bg-background w-full h-full overflow-hidden flex flex-col relative settings-modal-container outline-none max-w-5xl max-h-[80vh] rounded-2xl shadow-2xl border mx-auto my-6">
        <div class="flex-1 overflow-hidden min-h-0">
          <div class="h-full w-full bg-background text-foreground overflow-hidden">
            <div class="relative w-full h-full flex flex-col overflow-hidden">
              <div class="flex-1 min-h-0 w-full relative">
                <div data-split-root="true" class="relative flex w-full h-full outline-none">
                  <div class="flex" style="position: relative; width: 224px; flex-shrink: 0; overflow: hidden;">
                    <div class="h-full w-full flex flex-col bg-sidebar" data-testid="settings-sidebar">
                      <div class="flex-1 flex flex-col gap-1 py-3 overflow-y-auto">
                        <div class="px-4 pb-0.5 pt-1">
                          <h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none">Preferences</h2>
                        </div>
                        <div class="flex flex-col gap-0.5">
                          ${renderNavButton("mods", "Mods", SVG_TUNE_16)}
                          ${renderNavButton("seasonal", "Appearance", SVG_PALETTE_16)}
                          ${renderNavButton("kali", "Security", SVG_SHIELD_16)}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div data-split-fill-edge="left" style="position: relative; flex-grow: 1; flex-basis: 0px; min-width: 0px;">
                    <div class="relative w-full h-full min-h-0 flex-grow flex flex-col">
                      <div data-testid="settings-main-scroller" class="flex w-full h-full overflow-auto min-h-0">
                        <div class="grow w-full">
                          <div class="w-full bg-transparent h-full overflow-y-auto">
                            <div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">
                              ${contentHtml}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  rootEl.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "set-tab") {
      state.activeTab = btn.dataset.tab;
      render();
    } else if (action === "toggle-master") {
      state.patchesEnabled = !state.patchesEnabled;
      persistState();
      syncModRuntimes();
      render();
    } else if (action === "reset-stock") {
      state.patchesEnabled = false;
      state.enabledSet.clear();
      state.order = KNOWN_MODS.map((m) => m.key);
      state.seasonalTouchesEnabled = false;
      state.holidayHatOpen = false;
      state.holidayFrostDismissed = true;
      state.resetCount += 1;
      persistState();
      syncModRuntimes();
      render();
    } else if (action === "set-filter") {
      state.filter = btn.dataset.filter;
      render();
    } else if (action === "prio-up" || action === "prio-down") {
      const slot = Number(btn.dataset.slot);
      const next = action === "prio-up" ? slot - 1 : slot + 1;
      if (next >= 0 && next < state.order.length) {
        const tmp = state.order[slot];
        state.order[slot] = state.order[next];
        state.order[next] = tmp;
        persistState();
        render();
      }
    } else if (action === "toggle-mod") {
      if (!state.patchesEnabled) return;
      const key = btn.dataset.mod;
      if (state.enabledSet.has(key)) state.enabledSet.delete(key);
      else state.enabledSet.add(key);
      persistState();
      syncModRuntimes();
      render();
    } else if (action === "toggle-seasonal") {
      state.seasonalTouchesEnabled = !state.seasonalTouchesEnabled;
      state.holidayHatOpen = state.seasonalTouchesEnabled;
      state.holidayFrostDismissed = !state.seasonalTouchesEnabled;
      persistState();
      render();
    } else if (action === "toggle-hat") {
      state.holidayHatOpen = !state.holidayHatOpen;
      render();
    } else if (action === "hide-hat") {
      state.holidayHatOpen = false;
      render();
    } else if (action === "celebrate") {
      state.seasonalTouchesEnabled = true;
      state.holidayHatOpen = true;
      persistState();
      render();
    } else if (action === "dismiss-frost") {
      state.holidayFrostDismissed = true;
      render();
    } else if (action === "select-provider") {
      state.selectedProvider = btn.dataset.provider;
      render();
    } else if (action === "verify-scope") {
      state.kaliScopeChecked = validateScope(state.kaliTarget, state.kaliScope);
      render();
    } else if (action === "toggle-diff") {
      state.kaliDiffOpen = !state.kaliDiffOpen;
      render();
    }
  });

  rootEl.addEventListener("input", (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    if (el.dataset.action === "search-mods") {
      state.query = el.value;
      render();
    } else if (el.dataset.action === "kali-target") {
      state.kaliTarget = el.value;
    } else if (el.dataset.action === "kali-scope") {
      state.kaliScope = el.value;
    }
  });

  function syncModRuntimes() {
    const modelFallbackActive = state.patchesEnabled && state.enabledSet.has("modelFallback");
    const tabAutocompleteActive = state.patchesEnabled && state.enabledSet.has("tabAutocomplete");
    const fallbackApi = typeof window !== "undefined" ? window.__csgModelFallback || null : null;
    const tabApi = typeof window !== "undefined" ? window.__csgTabAutocomplete || null : null;
    const snapshot = {
      patchesEnabled: state.patchesEnabled,
      modelFallback: {
        enabled: modelFallbackActive,
        runtimeLoaded: Boolean(fallbackApi),
        config: fallbackApi
          ? fallbackApi.normalizeFallbackConfig({ enabled: modelFallbackActive })
          : { enabled: modelFallbackActive }
      },
      tabAutocomplete: {
        enabled: tabAutocompleteActive,
        runtimeLoaded: Boolean(tabApi)
      }
    };
    if (typeof window !== "undefined") {
      window.__csgModsRuntimeState = snapshot;
      if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:mods-runtime-change", { detail: snapshot }));
      }
    }
    return snapshot;
  }

  render();
  syncModRuntimes();
  return {
    getState: () => state,
    render,
    getRuntimeHooks: syncModRuntimes
  };
}
