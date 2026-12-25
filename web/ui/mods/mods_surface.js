/*
 * Interactive UI controller for:
 *   1. Mod & Patch Separation (Stock vs KNOWN_MODS) [Mod Manager controls: DESIGN; 15 KNOWN_MODS & seasonal anchors: PARITY]
 *   2. Seasonal Parity Anchors (controls.json idx 71/72 + main.js L14542, L20711-L20767)
 *   3. Kali / Security Tooling Surfaces (4 DESIGN rows grounded in csg_tool_adapter.h & csg_provider_table.c)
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

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function validateScope(target, scope) {
  const t = String(target || "").trim();
  const s = String(scope || "").trim();
  if (!t || !s || t.length > 253 || s.length > 253) return false;
  if (!/^[A-Za-z0-9.:-]+$/.test(t)) return false;
  return t === s || t.endsWith("." + s);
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
      if (typeof window !== "undefined" && window.agyAccountBridge?.saveConfig) {
        void Promise.resolve(window.agyAccountBridge.saveConfig({
          patchesEnabled: payload.patchesEnabled,
          mods: payload.mods
        })).catch(() => {});
      }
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

  const state = {
    activeTab: initialOpts.activeTab || "mods",
    patchesEnabled: typeof saved?.patchesEnabled === "boolean" ? saved.patchesEnabled : true,
    enabledSet: initialEnabled,
    order: initialOrder,
    filter: "all",
    query: "",
    resetCount: Number.isFinite(saved?.resetCount) ? saved.resetCount : 0,
    seasonalTouchesEnabled: Boolean(saved?.seasonalTouchesEnabled),
    holidayHatOpen: Boolean(saved?.seasonalTouchesEnabled),
    holidayFrostDismissed: !Boolean(saved?.seasonalTouchesEnabled),
    selectedProvider: "antigravity",
    kaliTarget: "127.0.0.1",
    kaliScope: "127.0.0.1",
    kaliScopeChecked: null,
    kaliDiffOpen: true
  };

  const modByKey = new Map(KNOWN_MODS.map((m) => [m.key, m]));

  function isStockMode() {
    return !state.patchesEnabled || state.enabledSet.size === 0;
  }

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
      const cardCls = `csg-mod-card${enabled ? " is-enabled" : ""}${conflicts.length ? " has-conflict" : ""}`;
      const upIdAttr = slot === 0 ? ' id="csg-mod-prio-up"' : "";
      const downIdAttr = slot === 0 ? ' id="csg-mod-prio-down"' : "";
      return `
        <article id="mod-${escapeHtml(m.key)}" class="${cardCls}" data-mod-key="${escapeHtml(m.key)}">
          <div class="csg-priority-col">
            <span class="csg-priority-badge">#${slot + 1}</span>
            <div class="csg-priority-btns">
              <button type="button"${upIdAttr} class="csg-btn csg-btn-icon" data-action="prio-up" data-slot="${slot}" ${slot === 0 ? "disabled" : ""} aria-label="Move ${escapeHtml(m.key)} up">^</button>
              <button type="button"${downIdAttr} class="csg-btn csg-btn-icon" data-action="prio-down" data-slot="${slot}" ${slot === state.order.length - 1 ? "disabled" : ""} aria-label="Move ${escapeHtml(m.key)} down">v</button>
            </div>
          </div>
          <div>
            <div class="csg-mod-key">${escapeHtml(m.key)}</div>
            <div class="csg-mod-field"><strong>${escapeHtml(m.displayName)}</strong></div>
            <div class="csg-mod-meta">
              <span class="csg-pill">${escapeHtml(m.checklistId)}</span>
              <span class="csg-pill">L${m.line}</span>
              <span class="csg-pill">${escapeHtml(m.layer)}</span>
              ${m.requiresRestart ? '<span class="csg-pill is-design">Restart</span>' : '<span class="csg-pill">Live</span>'}
              ${conflicts.length ? `<span class="csg-pill is-conflict">Conflict: ${escapeHtml(conflicts.join(", "))}</span>` : ""}
            </div>
          </div>
          <div>
            <p class="csg-mod-desc">${escapeHtml(m.behavior)}</p>
            <div class="csg-mod-field"><strong>Patch target:</strong> <span class="csg-code">${escapeHtml(m.patchTarget)}</span></div>
            <div class="csg-mod-field"><strong>Stock override:</strong> ${escapeHtml(m.stockOverride)}</div>
          </div>
          <div>
            <div class="csg-mod-field"><strong>Enable / disable:</strong> ${escapeHtml(m.enableDisable)}</div>
          </div>
          <div class="csg-toggle-col">
            <label class="csg-switch">
              <input type="checkbox" data-action="toggle-mod" data-mod="${escapeHtml(m.key)}" ${enabled ? "checked" : ""} ${!state.patchesEnabled ? "disabled" : ""} />
              <span>${enabled ? "Enabled" : "Stock"}</span>
            </label>
          </div>
        </article>
      `;
    }).join("");

    return `
      <div class="csg-notice">
        <strong>Stock vs Mod Boundary (DESIGN surface over PARITY data):</strong>
        Stock Antigravity does not ship a native Mod Manager page. The 15 <code>KNOWN_MODS</code> entries come verbatim from
        <code>parity/reverse/asar/dist/customPatches.js:L58-L75</code>, while the list, per-mod toggle, priority controls, conflict indicators,
        and reset-to-stock button below are marked <strong>DESIGN</strong>. When all 15 mods are off or Master Gate is off,
        <code>getPatchesGate()</code> (L97-L115) runs pure stock mode and calls <code>restoreStockAuthOnce()</code> (L174).
      </div>
      <div class="csg-toolbar">
        <div id="csg-mods-filters" class="csg-filter-group">
          ${[
            ["all", `All (${KNOWN_MODS.length})`, "csg-filter-all"],
            ["enabled", `Enabled (${state.enabledSet.size})`, "csg-filter-enabled"],
            ["disabled", `Stock (${KNOWN_MODS.length - state.enabledSet.size})`, ""],
            ["restart", "Restart Required", ""],
            ["conflicts", "Conflicts", "csg-filter-conflict"]
          ].map(([id, label, domId]) => `
            <button type="button"${domId ? ` id="${domId}"` : ""} class="csg-chip${state.filter === id ? " is-active" : ""}" data-action="set-filter" data-filter="${id}">${label}</button>
          `).join("")}
        </div>
        <input type="search" class="csg-search" data-action="search-mods" value="${escapeHtml(state.query)}" placeholder="Filter KNOWN_MODS, patch target, stock symbol..." />
      </div>
      <div id="csg-mods-list" class="csg-mod-table">${rowsHtml || '<div class="csg-notice">No KNOWN_MODS match the current filter.</div>'}</div>
    `;
  }

  function renderSeasonalTab() {
    return `
      <div class="csg-notice">
        <strong>Seasonal Parity Anchors (PARITY):</strong>
        Scoped under <code>.csg-mod-layer</code> so <code>.holiday-snow-overlay</code> (<code>live.css:L2108</code>) and
        <code>.holiday-frost-overlay</code> (<code>live.css:L2123</code>) never leak into stock themes.
        Native C snow engine: <code>src/snow/csg_snow.c</code> (<code>mod-separation-0035</code>, DESIGN).
      </div>
      <div class="csg-seasonal-grid csg-mod-layer">
        <section class="csg-panel-card">
          <h3>Live Seasonal Controls &amp; DOM Anchors</h3>
          <div id="appearance-seasonal-touches" data-testid="seasonal-touches-setting-row" style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);">
            <div>
              <strong>jetski.seasonalTouches.enabled</strong>
              <div class="csg-mod-field">parity/reverse/bundles/main.js:L14542</div>
            </div>
            <label class="csg-switch">
              <input type="checkbox" data-action="toggle-seasonal" ${state.seasonalTouchesEnabled ? "checked" : ""} />
              <span>${state.seasonalTouchesEnabled ? "On" : "Off"}</span>
            </label>
          </div>
          <div style="display:flex;gap:10px;align-items:center;margin-top:12px;">
            <button type="button" class="csg-btn" data-testid="holiday-hat-button" aria-label="Holiday gift" style="width:70px;height:54px;" data-action="toggle-hat">Gift</button>
            <button type="button" class="csg-btn csg-btn-icon" data-testid="holiday-hat-close-button" aria-label="Hide holiday hat" style="width:20px;height:20px;" data-action="hide-hat">x</button>
            <button type="button" class="csg-btn csg-btn-primary" data-testid="holiday-hat-celebrate-button" data-action="celebrate">Celebrate</button>
            <a href="https://antigravity.google" target="_blank" rel="noopener noreferrer" data-testid="holiday-hat-blog-link" style="color:var(--link);font-size:12px;">Holiday blog</a>
          </div>
          <div data-testid="holiday-hat-card-wrapper" data-open="${state.holidayHatOpen ? "true" : "false"}" style="margin-top:12px;">
            <div data-testid="holiday-hat-card" class="csg-notice" style="margin-top:0;">
              <div data-testid="holiday-hat-title"><strong>Seasonal Hat Card (${state.holidayHatOpen ? "Open" : "Closed"})</strong></div>
              <div data-testid="holiday-hat-subtitle" class="csg-mod-field">Captured controls.json idx 71 (70x54 at 656,818) and idx 72 (20x20 at 1382,858).</div>
              <div data-testid="holiday-hat-party-burst" aria-hidden="true"></div>
            </div>
          </div>
          <div style="margin-top:12px;">
            <div data-testid="holiday-snow-overlay" class="holiday-snow-overlay" data-context-fraction="0.00">
              <div data-testid="holiday-snow-ridge-hit" style="height:8px;"></div>
            </div>
            <div data-testid="holiday-frost-overlay" class="holiday-frost-overlay" style="margin-top:8px;">
              <button type="button" class="csg-btn" data-testid="holiday-frost-dismiss-button" style="pointer-events:auto;margin:8px;" data-action="dismiss-frost">
                ${state.holidayFrostDismissed ? "Frost Dismissed" : "Dismiss Frost"}
              </button>
            </div>
          </div>
        </section>
        <section class="csg-panel-card">
          <h3>Captured Checklist Anchors (${SEASONAL_ANCHORS.length})</h3>
          <ul class="csg-anchor-list">
            ${SEASONAL_ANCHORS.map((a) => `
              <li class="csg-anchor-item">
                <span><strong>${escapeHtml(a.id)}</strong> <code>${escapeHtml(a.testId)}</code></span>
                <span class="csg-code">${escapeHtml(a.artifact)}</span>
              </li>
            `).join("")}
          </ul>
        </section>
      </div>
    `;
  }

  function renderKaliTab() {
    const scopeResult = state.kaliScopeChecked === null
      ? "Enter a target host and authorized scope to run the zero-alloc scope gate."
      : state.kaliScopeChecked
        ? `ALLOWED: "${state.kaliTarget}" matches authorized scope "${state.kaliScope}".`
        : `BLOCKED: "${state.kaliTarget}" is outside authorized scope "${state.kaliScope}".`;

    return `
      <div class="csg-notice">
        <strong>Kali / Security Tooling Surfaces (4 DESIGN rows):</strong>
        These surfaces are CantSeeGravity additions, not stock Antigravity features. Every tool name comes verbatim from
        <code>src/adapter/csg_tool_adapter.h</code> and <code>src/adapter/csg_tool_adapter.c</code>, and every provider comes from
        <code>src/providers/csg_provider_table.c</code>.
      </div>
      <div class="csg-kali-grid">
        <section class="csg-panel-card" id="kali-security-0001">
          <h3>${escapeHtml(KALI_DESIGN_SURFACES[0].id)}: ${escapeHtml(KALI_DESIGN_SURFACES[0].title)} <span class="csg-pill is-design">DESIGN</span></h3>
          <div class="csg-mod-field">Artifact: <span class="csg-code">${escapeHtml(KALI_DESIGN_SURFACES[0].artifact)}</span></div>
          <div class="csg-filter-group" style="margin-top:10px;">
            ${REAL_PROVIDERS.map((p) => `
              <button type="button" class="csg-chip${state.selectedProvider === p.slug ? " is-active" : ""}" data-action="select-provider" data-provider="${escapeHtml(p.slug)}">${escapeHtml(p.slug)}</button>
            `).join("")}
          </div>
          <table class="csg-kali-table">
            <thead>
              <tr><th>Generic Tool</th><th>Antigravity</th><th>Claude Code</th><th>Gemini CLI</th><th>Scope Gate</th></tr>
            </thead>
            <tbody>
              ${KALI_TOOL_ROUTES.map((r) => `
                <tr>
                  <td><code>${escapeHtml(r.generic)}</code></td>
                  <td><code>${escapeHtml(r.antigravity)}</code></td>
                  <td><code>${escapeHtml(r.claudeCode)}</code></td>
                  <td><code>${escapeHtml(r.geminiCli)}</code></td>
                  <td>${r.scopeGate ? '<span class="csg-pill is-design">Required</span>' : '<span class="csg-pill">Local</span>'}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </section>

        <section class="csg-panel-card" id="kali-security-0002">
          <h3>${escapeHtml(KALI_DESIGN_SURFACES[1].id)}: ${escapeHtml(KALI_DESIGN_SURFACES[1].title)} <span class="csg-pill is-design">DESIGN</span></h3>
          <div class="csg-mod-field">Artifact: <span class="csg-code">${escapeHtml(KALI_DESIGN_SURFACES[1].artifact)}</span></div>
          <p class="csg-mod-desc">${escapeHtml(KALI_DESIGN_SURFACES[1].summary)}</p>
          <div class="csg-scope-form">
            <input type="text" class="csg-search" data-action="kali-target" value="${escapeHtml(state.kaliTarget)}" placeholder="Target host (e.g. 127.0.0.1)" />
            <input type="text" class="csg-search" data-action="kali-scope" value="${escapeHtml(state.kaliScope)}" placeholder="Authorized scope" />
            <button type="button" class="csg-btn csg-btn-primary" data-action="verify-scope">Verify Scope</button>
          </div>
          <div class="csg-scope-result"><strong>${escapeHtml(scopeResult)}</strong></div>

          <hr style="border:0;border-top:1px solid var(--border);margin:16px 0;" />

          <div id="kali-security-0003">
            <h3>${escapeHtml(KALI_DESIGN_SURFACES[2].id)}: ${escapeHtml(KALI_DESIGN_SURFACES[2].title)} <span class="csg-pill is-design">DESIGN</span></h3>
            <div class="csg-mod-field">Artifact: <span class="csg-code">${escapeHtml(KALI_DESIGN_SURFACES[2].artifact)}</span></div>
            <button type="button" class="csg-btn" style="margin-top:8px;" data-action="toggle-diff">${state.kaliDiffOpen ? "Hide Diff Viewer" : "Show Diff Viewer"}</button>
            ${state.kaliDiffOpen ? `<div class="csg-diff-box">--- stock/antigravity_state.pbtxt
+++ mods/antigravity_state.pbtxt
- custom_models_config: { /* stripped in stock mode (customPatches.js:L132) */ }
+ provider_route: "${escapeHtml(state.selectedProvider)}" (verified via csg_tool_adapter.h)</div>` : ""}
          </div>

          <hr style="border:0;border-top:1px solid var(--border);margin:16px 0;" />

          <div id="kali-security-0004">
            <h3>${escapeHtml(KALI_DESIGN_SURFACES[3].id)}: ${escapeHtml(KALI_DESIGN_SURFACES[3].title)} <span class="csg-pill is-design">DESIGN</span></h3>
            <div class="csg-mod-field">Artifact: <span class="csg-code">${escapeHtml(KALI_DESIGN_SURFACES[3].artifact)}</span></div>
            <p class="csg-mod-desc">${escapeHtml(KALI_DESIGN_SURFACES[3].summary)}</p>
            <div class="csg-mod-meta">
              <span class="csg-pill is-stock">Sandbox Locked</span>
              <span class="csg-pill">csg_harness_deterministic_uuid</span>
              <span class="csg-pill">Zero Heap / Zero Idle Timers</span>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function render() {
    const stock = isStockMode();
    rootEl.innerHTML = `
      <main class="csg-mods-shell">
        <header id="csg-mods-header" class="csg-mods-header">
          <div class="csg-mods-title-wrap">
            <h1>Mods &amp; Patch Separation + Kali Security</h1>
            <p class="csg-mods-subtitle">Authority: parity/reverse/asar/dist/customPatches.js (15 KNOWN_MODS) | Resets: ${state.resetCount}</p>
          </div>
          <div class="csg-mods-header-actions">
            <span class="csg-pill ${stock ? "is-stock" : "is-modded"}">${stock ? "STOCK MODE" : `MODDED (${state.enabledSet.size}/15)`}</span>
            <button type="button" id="csg-mods-master" class="csg-btn" data-action="toggle-master">Master Gate: ${state.patchesEnabled ? "ON" : "OFF"}</button>
            <button type="button" id="csg-mods-reset" class="csg-btn csg-btn-danger" data-action="reset-stock">Reset to Stock</button>
          </div>
        </header>

        <nav id="csg-mods-tabs" class="csg-tabs" role="tablist">
          <button type="button" id="csg-tab-mods" class="csg-tab${state.activeTab === "mods" ? " is-active" : ""}" data-action="set-tab" data-tab="mods">KNOWN_MODS (15)</button>
          <button type="button" id="csg-tab-seasonal" class="csg-tab${state.activeTab === "seasonal" ? " is-active" : ""}" data-action="set-tab" data-tab="seasonal">Seasonal Parity Anchors</button>
          <button type="button" id="csg-tab-kali" class="csg-tab${state.activeTab === "kali" ? " is-active" : ""}" data-action="set-tab" data-tab="kali">Kali / Security (DESIGN)</button>
        </nav>

        ${state.activeTab === "mods" ? renderModsTab() : state.activeTab === "seasonal" ? renderSeasonalTab() : renderKaliTab()}
      </main>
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
    } else if (action === "toggle-hat") {
      state.holidayHatOpen = !state.holidayHatOpen;
      render();
    } else if (action === "hide-hat") {
      state.holidayHatOpen = false;
      render();
    } else if (action === "celebrate") {
      state.seasonalTouchesEnabled = true;
      state.holidayHatOpen = true;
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

  rootEl.addEventListener("change", (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    if (el.dataset.action === "toggle-mod") {
      const key = el.dataset.mod;
      if (el.checked) state.enabledSet.add(key);
      else state.enabledSet.delete(key);
      persistState();
      render();
    } else if (el.dataset.action === "toggle-seasonal") {
      state.seasonalTouchesEnabled = el.checked;
      state.holidayHatOpen = el.checked;
      state.holidayFrostDismissed = !el.checked;
      persistState();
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

  render();
  return { getState: () => state, render };
}
