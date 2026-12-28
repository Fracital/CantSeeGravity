/*
 * Verbatim Antigravity Sidebar Profile Bar Account Menu (#agy-account-menu).
 *
 * Grounded verbatim in:
 *   - parity/dom/live_rip/profile_dropdown.html (#agy-account-menu)
 *   - parity/dom/live_rip/profile_dropdown.json (44 nodes, 248x325.55)
 *   - parity/css/stylesheets/live.css:244-275,553-557,4144-4225,5729-5830
 *   - parity/reverse/asar/dist/preload.js:2384-2416 (window.agyAccountBridge)
 *   - src/accounts/csg_accounts.h (csg_accounts_set_primary, CSG_ROLE_PRIMARY/ROTATION)
 *
 * Zero npm, zero bundler, plain ASCII.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "csg.accounts.active_primary_id";

  const J2W_PROFILE_NODE = Object.freeze({
    open: 711,
    viewUsage: 712,
    multiMonitor: 713,
    appearance: 714,
    tabsAndSidebar: 715,
    settings: 716
  });
  const J2W_EV_CLICK = 1 << 1;

  function dispatchProfileJs2Wasm(nodeId, eventMask, payload) {
    try {
      const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
      if (!client || typeof client.dispatchEvent !== "function") return;
      const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
      Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
    } catch {}
  }

  function makeMonogramAvatar(initials, bgHex) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
      '<rect width="48" height="48" rx="24" fill="' + bgHex + '"/>' +
      '<text x="24" y="29" text-anchor="middle" fill="#FFFFFF" ' +
      'font-family="system-ui,-apple-system,sans-serif" font-size="18" font-weight="600">' +
      initials + "</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  const DEFAULT_ACCOUNTS = [];

  function ensureStyles() {
    if (document.querySelector('style[data-csg-role="profile-dropdown-style"]')) return;
    const style = document.createElement("style");
    style.dataset.csgRole = "profile-dropdown-style";
    style.textContent =
      "#settings-button[data-agy-hidden-native-settings='1']{display:none;}" +
      "button#sidebar-account-footer-button.agy-button{" +
      "display:flex;flex-direction:row;flex-wrap:nowrap;" +
      "align-items:center;justify-content:flex-start;gap:8px;padding:6px 10px;" +
      "margin:0;border:0;border-top:none;border-radius:8px;" +
      "min-height:36px;height:36px;width:100%;box-sizing:border-box;background:transparent;" +
      "color:var(--agy-theme-fg,var(--foreground,#fbf3e4));cursor:pointer;user-select:none;" +
      "transition:background-color 120ms ease;" +
      "}" +
      "button#sidebar-account-footer-button.agy-button:hover,button#sidebar-account-footer-button.agy-button[aria-expanded='true']{" +
      "background:color-mix(in srgb,var(--agy-theme-fg,#ffffff) 9%,transparent);" +
      "}" +
      "button#sidebar-account-footer-button.agy-button:focus-visible{outline:2px solid var(--agy-m3-accent,#8ab4f8);outline-offset:2px;}" +
      "button#sidebar-account-footer-button .agy-sidebar-profile-avatar{" +
      "width:24px;height:24px;min-width:24px;min-height:24px;" +
      "border-radius:9999px;object-fit:cover;flex-shrink:0;display:block;" +
      "}" +
      "button#sidebar-account-footer-button .agy-sidebar-profile-text{" +
      "display:inline-flex;flex-direction:row;flex-wrap:nowrap;" +
      "align-items:center;flex:1 1 auto;min-width:0;gap:0;white-space:nowrap;overflow:hidden;line-height:1.25;" +
      "}" +
      "button#sidebar-account-footer-button .agy-sidebar-profile-name{" +
      "font-size:13px;font-weight:400;line-height:1.25;color:var(--agy-theme-fg,var(--foreground,#fbf3e4));" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;" +
      "}" +
      "button#sidebar-account-footer-button .agy-sidebar-profile-plan{" +
      "font-size:13px;font-weight:400;line-height:1.25;color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));" +
      "white-space:nowrap;flex-shrink:0;margin-left:5px;" +
      "}" +
      "button#sidebar-account-footer-button .agy-sidebar-profile-chevron{" +
      "display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;margin-left:4px;flex-shrink:0;" +
      "color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));opacity:0.85;" +
      "transition:transform 140ms ease,opacity 140ms ease;" +
      "}" +
      "button#sidebar-account-footer-button[aria-expanded='true'] .agy-sidebar-profile-chevron{" +
      "transform:rotate(180deg);opacity:1;" +
      "}" +
      /* Verbatim #agy-account-menu compact Material 3 popover (live.css:244-275,553-557,4144-4225,5729-5830) */
      "#agy-account-menu{" +
      "position:fixed;z-index:2147483000;min-width:248px;max-width:290px;width:max-content;" +
      "max-height:calc(100vh - 24px);overflow:visible;padding:6px;border-radius:10px;" +
      "background:var(--card,var(--agy-theme-card,var(--agy-theme-surface,#131317)));" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "border:1px solid var(--border,rgba(255,255,255,0.06));" +
      "box-shadow:0 12px 36px rgba(0,0,0,0.34),0 2px 8px rgba(0,0,0,0.2);" +
      "font-family:'Google Sans','Roboto',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;" +
      "font-size:var(--text-compact,13px);line-height:1.35;-webkit-font-smoothing:antialiased;" +
      "user-select:none;contain:layout style;box-sizing:border-box;" +
      "}" +
      "#agy-account-menu[hidden]{display:none !important;}" +
      "#agy-account-menu .agy-menu-compact-head{display:flex;align-items:baseline;gap:6px;padding:8px 10px 6px;}" +
      "#agy-account-menu .agy-menu-title{font-size:13px;font-weight:600;letter-spacing:0.01em;color:var(--agy-theme-fg,var(--foreground,#f3f4f6));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}" +
      "#agy-account-menu .agy-menu-plan{font-size:13px;font-weight:400;line-height:1.25;color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));white-space:nowrap;flex-shrink:0;}" +
      "#agy-account-menu .agy-m3-divider{height:1px;margin:4px 0;background:var(--border);}" +
      "#agy-account-menu .agy-menu-compact-list{display:flex;flex-direction:column;gap:2px;}" +
      "#agy-account-menu .agy-menu-item-wrap{position:relative;}" +
      "#agy-account-menu .agy-menu-item{" +
      "width:100%;height:36px;padding:0 10px;border:0;border-radius:8px;background:transparent;" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));display:flex;align-items:center;" +
      "justify-content:space-between;gap:10px;font:inherit;font-size:13px;font-weight:400;" +
      "line-height:1.25;text-align:left;cursor:pointer;box-sizing:border-box;transition:background 110ms ease;" +
      "}" +
      "#agy-account-menu .agy-menu-item:hover,#agy-account-menu .agy-menu-item[aria-expanded='true']{" +
      "background:color-mix(in srgb,var(--agy-theme-fg,#ffffff) 10%,transparent);" +
      "}" +
      "#agy-account-menu .agy-menu-item:focus-visible{outline:none;box-shadow:0 0 0 1px var(--focus-ring-offset-color,rgb(255 255 255 / 0.25)),0 0 0 3px var(--focus-ring-color,rgb(255 255 255 / 0.10));}" +
      "#agy-account-menu .agy-menu-item-left{display:inline-flex;align-items:center;gap:8px;min-width:0;}" +
      "#agy-account-menu .agy-menu-check{display:inline-flex;align-items:center;justify-content:center;width:14px;flex:0 0 14px;font-size:12px;font-weight:700;color:var(--agy-theme-accent,var(--primary));line-height:1;opacity:0.95;}" +
      "#agy-account-menu .agy-menu-item-right{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;color:var(--agy-theme-fg-muted,rgba(243,244,246,0.7));font-size:11.5px;}" +
      "#agy-account-menu .agy-menu-item-chev{font-size:14px;line-height:1;opacity:0.75;}" +
      "#agy-account-menu .agy-menu-submenu{" +
      "position:absolute;top:-6px;left:calc(100% + 6px);min-width:216px;max-width:calc(100vw - 24px);" +
      "overflow-y:auto;padding:6px;border-radius:12px;" +
      "background:var(--popover,var(--agy-theme-card,var(--card,#0e0e11)));" +
      "backdrop-filter:none;-webkit-backdrop-filter:none;" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "border:1px solid rgba(255,255,255,0.08);" +
      "box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 16px 40px rgba(0,0,0,0.42),0 2px 10px rgba(0,0,0,0.24);" +
      "display:none;flex-direction:column;gap:2px;z-index:2147483010;" +
      "}" +
      "#agy-account-menu .agy-menu-item-wrap > .agy-menu-submenu:empty,#agy-account-menu .agy-menu-item-wrap:hover > .agy-menu-submenu:empty{display:none;}" +
      "#agy-account-menu .agy-menu-submenu::before{content:'';position:absolute;top:-12px;bottom:-12px;width:18px;left:-14px;}" +
      "#agy-account-menu .agy-menu-submenu[data-side='left']{left:auto;right:calc(100% + 6px);}" +
      "#agy-account-menu .agy-menu-submenu[data-side='left']::before{left:auto;right:-14px;}" +
      "#agy-account-menu .agy-menu-item-wrap[data-open='1']>.agy-menu-submenu{display:flex;}" +
      "#agy-account-menu .agy-menu-submenu.agy-menu-usage-submenu{min-width:340px;width:max-content;max-width:min(560px,calc(100vw - 24px));max-height:min(72vh,520px);padding:8px;}" +
      "#agy-account-menu .agy-menu-usage-loading,[data-agy-usage-popover='1'] .agy-menu-usage-loading{padding:8px 10px;font-size:12px;color:var(--agy-theme-fg-muted,#87888F);}" +
      ".agy-usage-matrix{display:flex;flex-direction:column;gap:2px;padding:4px 2px 2px;min-width:340px;max-width:min(560px,calc(100vw - 40px));box-sizing:border-box;}" +
      ".agy-usage-section-head{display:grid;align-items:center;gap:4px;padding:4px 6px 2px;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--agy-theme-fg-muted,var(--muted-foreground));user-select:none;}" +
      ".agy-usage-section-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}" +
      ".agy-usage-col-label{min-width:52px;text-align:right;white-space:nowrap;}" +
      ".agy-usage-cols-4{grid-template-columns:minmax(110px,1fr) repeat(4,minmax(52px,auto));}" +
      ".agy-usage-cols-3{grid-template-columns:minmax(94px,1fr) repeat(3,minmax(48px,auto));}" +
      ".agy-usage-cols-2{grid-template-columns:minmax(110px,1fr) repeat(2,minmax(52px,auto));}" +
      ".agy-usage-acct-row,.agy-usage-acct-row.agy-usage-row{display:grid;flex-direction:unset;align-items:center;gap:4px;min-height:26px;padding:3px 6px;border-radius:var(--radius-md,6px);font-size:var(--text-sm,12px);line-height:1.25;color:var(--agy-theme-fg,var(--foreground));}" +
      ".agy-usage-acct-row[data-excluded='true']{opacity:0.62;}" +
      ".agy-usage-acct-left{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;}" +
      ".agy-usage-acct-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}" +
      ".agy-usage-acct-plan{font-size:11px;color:var(--muted-foreground,#87888F);white-space:nowrap;flex-shrink:0;}" +
      ".agy-usage-acct-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:500;background:var(--secondary,rgba(255,255,255,0.08));color:var(--muted-foreground);flex-shrink:0;}" +
      ".agy-usage-cell{display:inline-flex;align-items:center;justify-content:flex-end;min-width:48px;gap:3px;white-space:nowrap;font-variant-numeric:tabular-nums;}" +
      ".agy-usage-ring{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}" +
      ".agy-usage-ring svg{width:14px;height:14px;display:block;}" +
      ".agy-usage-pct{display:inline-block;min-width:30px;width:30px;text-align:right;flex-shrink:0;font-size:11px;line-height:1;}" +
      ".agy-usage-ring-green{stroke:#22c55e;}.agy-usage-ring-yellow{stroke:#eab308;}.agy-usage-ring-red{stroke:#ef4444;}.agy-usage-ring-muted{stroke:currentColor;}" +
      ".agy-usage-pct-warn{color:#f3c949;font-weight:500;}.agy-usage-pct-muted{color:var(--muted-foreground,#cbc9bb);}" +
      "[data-agy-usage-popover='1']{position:fixed;z-index:2147482010;width:320px;max-width:calc(100vw - 16px);max-height:calc(100vh - 24px);overflow-y:auto;padding:10px 12px;border-radius:12px;background:var(--popover,var(--agy-theme-card,var(--card,#0e0e11)));backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--agy-theme-fg,var(--foreground,#f3f4f6));border:1px solid rgba(255,255,255,0.08);box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 16px 40px rgba(0,0,0,0.42),0 2px 10px rgba(0,0,0,0.24);font-family:'Google Sans','Roboto',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;box-sizing:border-box;}" +
      "div[data-agy-usage-popover='1'][hidden]{display:none;}";
    document.head.appendChild(style);
  }

  function formatResetTimer(sec) {
    const n = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    if (h > 0) return "Resets in " + h + "h " + m + "m";
    return "Resets in " + Math.max(1, m) + "m";
  }

  let cachedUsageData = null;
  let cachedUsageAt = 0;
  let inFlightUsagePromise = null;

  async function fetchLiveUsage(force) {
    const now = Date.now();
    if (!force && cachedUsageData && (now - cachedUsageAt) < 15000) {
      return cachedUsageData;
    }
    if (!force && inFlightUsagePromise) {
      return inFlightUsagePromise;
    }
    const apiBase = (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__)
      ? window.__CSG_API_BASE__.replace(/\/+$/, "")
      : ((typeof window !== "undefined" && window.location && window.location.hostname === "cantseegravity.int.eli.gift")
        ? "https://cantseegravity.env.int.eli.gift"
        : "");
    const urls = apiBase ? Array.from(new Set(["/api/usage", apiBase + "/api/usage"])) : ["/api/usage"];
    const run = (async () => {
      for (const u of urls) {
        let timer = null;
        try {
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          if (ctrl) timer = setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, 6000);
          const opts = ctrl
            ? { credentials: "include", cache: "no-store", signal: ctrl.signal }
            : { credentials: "include", cache: "no-store" };
          const res = await fetch(u, opts);
          if (timer) clearTimeout(timer);
          if (!res || !res.ok) continue;
          const json = await res.json().catch(() => null);
          if (json && typeof json === "object" && (json.ok || Array.isArray(json.antigravity) || Array.isArray(json.providers) || Array.isArray(json.quotas))) {
            cachedUsageData = json;
            cachedUsageAt = Date.now();
            try {
              window.__CSG_USAGE_CACHE__ = { data: json, at: cachedUsageAt };
              window.dispatchEvent(new CustomEvent("csg:usage-updated", { detail: json }));
            } catch (_e) {}
            return json;
          }
        } catch (_e) {
          if (timer) clearTimeout(timer);
        }
      }
      return cachedUsageData;
    })();
    inFlightUsagePromise = run;
    try {
      return await run;
    } finally {
      if (inFlightUsagePromise === run) inFlightUsagePromise = null;
    }
  }

  function formatFallbackReset(resetVal) {
    if (resetVal == null || resetVal === "") return "";
    let sec = 0;
    if (typeof resetVal === "number" && Number.isFinite(resetVal)) {
      if (resetVal > 1e12) sec = Math.max(0, Math.floor((resetVal - Date.now()) / 1000));
      else if (resetVal > 1e9) sec = Math.max(0, Math.floor(resetVal - Date.now() / 1000));
      else sec = Math.max(0, Math.floor(resetVal));
    } else if (typeof resetVal === "string") {
      const trimmed = resetVal.trim();
      if (!trimmed) return "";
      const parsed = Date.parse(trimmed);
      if (Number.isFinite(parsed)) sec = Math.max(0, Math.floor((parsed - Date.now()) / 1000));
      else return trimmed;
    }
    if (sec <= 0) return "";
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return d + "d " + h + "h";
    if (h > 0) return h + "h " + m + "m";
    return Math.max(1, m) + "m";
  }

  function buildFallbackRingCell(val, titlePrefix, fallbackReset) {
    const cell = document.createElement("span");
    cell.className = "agy-usage-cell tabular-nums";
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
    const rawReset =
      val && typeof val === "object"
        ? (val.resetTime || val.reset_time || val.reset_in_seconds || val.resetInSeconds || val.reset || fallbackReset)
        : fallbackReset;
    const resetShort = formatFallbackReset(rawReset);
    if (resetShort) cell.setAttribute("data-reset", resetShort);
    if (pct !== null) {
      const r = 13;
      const c = 2 * Math.PI * r;
      const offset = c * (1 - pct / 100);
      const cls = pct < 15 ? "agy-usage-ring-red" : (pct < 35 ? "agy-usage-ring-yellow" : "agy-usage-ring-green");
      const ring = document.createElement("span");
      ring.className = "agy-usage-ring";
      ring.innerHTML =
        '<svg viewBox="0 0 32 32" width="14" height="14" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2"/>' +
        '<circle cx="16" cy="16" r="13" fill="none" class="' + cls + '" stroke-width="4" stroke-dasharray="' +
        c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 16 16)"/></svg>';
      cell.appendChild(ring);
      const lbl = document.createElement("span");
      lbl.className = pct < 35 ? "agy-usage-pct agy-usage-pct-warn" : "agy-usage-pct agy-usage-pct-muted";
      lbl.textContent = pct + "%";
      cell.appendChild(lbl);
      cell.title = (titlePrefix ? titlePrefix + ": " : "") + pct + "% left" + (resetShort ? ", resets in " + resetShort : "");
    } else {
      const dash = document.createElement("span");
      dash.className = "agy-usage-pct agy-usage-pct-muted";
      dash.style.opacity = "0.55";
      dash.textContent = "--";
      cell.appendChild(dash);
      cell.title = (titlePrefix ? titlePrefix + ": " : "") + "quota unknown" + (resetShort ? ", resets in " + resetShort : "");
    }
    return cell;
  }

  function renderUsageCard(hostElOrData, maybeData) {
    if (window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
      return window.CSGUsagePanel.renderMatrix(hostElOrData, maybeData);
    }
    const isDomHost = Boolean(hostElOrData && typeof hostElOrData.appendChild === "function");
    const hostEl = isDomHost ? hostElOrData : document.createElement("div");
    const data = isDomHost ? maybeData : hostElOrData;
    hostEl.textContent = "";
    if (!data || typeof data !== "object") {
      const loading = document.createElement("div");
      loading.className = "agy-menu-usage-loading";
      loading.textContent = "Usage unavailable";
      hostEl.appendChild(loading);
      return isDomHost ? hostEl : hostEl.innerHTML;
    }

    const matrix = document.createElement("div");
    matrix.className = "agy-usage-matrix";
    const agyList = Array.isArray(data.antigravity) ? data.antigravity : [];
    const provList = Array.isArray(data.providers) ? data.providers : [];
    const legacyQuotas = Array.isArray(data.quotas) ? data.quotas : (Array.isArray(data.models) ? data.models : []);

    if (agyList.length > 0) {
      const head = document.createElement("div");
      head.className = "agy-usage-section-head agy-usage-cols-4";
      for (const lbl of ["Antigravity", "G 5h", "G Wk", "C 5h", "C Wk"]) {
        const s = document.createElement("span");
        s.className = lbl === "Antigravity" ? "agy-usage-section-title" : "agy-usage-col-label";
        s.textContent = lbl;
        head.appendChild(s);
      }
      matrix.appendChild(head);
      for (const a of agyList) {
        const statusStr = String(a.status || "").toLowerCase();
        const isSuspended = a.suspended === true || statusStr === "suspended";
        const isDisabled = a.disabled === true || statusStr === "disabled";
        const isPaused = !isDisabled && (a.paused === true || a.inPool === false || a.in_pool === false || statusStr === "paused" || statusStr === "off");
        const row = document.createElement("div");
        row.className = "agy-usage-acct-row agy-usage-row agy-usage-cols-4";
        if (isSuspended || isDisabled || isPaused) row.setAttribute("data-excluded", "true");
        const left = document.createElement("div");
        left.className = "agy-usage-acct-left";
        const name = document.createElement("span");
        name.className = "agy-usage-acct-name";
        name.textContent = String(a.email || a.label || a.brand || "Gemini");
        left.appendChild(name);
        if (a.plan) {
          const pl = document.createElement("span");
          pl.className = "agy-usage-acct-plan";
          pl.textContent = String(a.plan);
          left.appendChild(pl);
        }
        if (isSuspended || isDisabled || isPaused) {
          const badge = document.createElement("span");
          badge.className = "agy-usage-acct-tag";
          badge.textContent = isSuspended ? "Suspended" : (isDisabled ? "Disabled" : "Paused");
          left.appendChild(badge);
        }
        row.appendChild(left);
        row.appendChild(buildFallbackRingCell(a.g_5h != null ? a.g_5h : a.g5h, "Gemini 5h", a.g_5h_reset || a.g5hReset));
        row.appendChild(buildFallbackRingCell(a.g_wk != null ? a.g_wk : a.gWk, "Gemini Weekly", a.g_wk_reset || a.gWkReset));
        row.appendChild(buildFallbackRingCell(a.c_5h != null ? a.c_5h : a.c5h, "Claude 5h", a.c_5h_reset || a.c5hReset));
        row.appendChild(buildFallbackRingCell(a.c_wk != null ? a.c_wk : a.cWk, "Claude Weekly", a.c_wk_reset || a.cWkReset));
        matrix.appendChild(row);
      }
    }

    if (provList.length > 0) {
      const head = document.createElement("div");
      head.className = "agy-usage-section-head agy-usage-cols-2";
      for (const lbl of ["Providers", "5h", "Wk"]) {
        const s = document.createElement("span");
        s.className = lbl === "Providers" ? "agy-usage-section-title" : "agy-usage-col-label";
        s.textContent = lbl;
        head.appendChild(s);
      }
      matrix.appendChild(head);
      for (const p of provList) {
        const statusStr = String(p.status || "").toLowerCase();
        const isSuspended = p.suspended === true || statusStr === "suspended";
        const isDisabled = p.disabled === true || statusStr === "disabled";
        const isPaused = !isDisabled && (p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "paused" || statusStr === "off");
        const row = document.createElement("div");
        row.className = "agy-usage-acct-row agy-usage-row agy-usage-cols-2";
        if (isSuspended || isDisabled || isPaused) row.setAttribute("data-excluded", "true");
        const left = document.createElement("div");
        left.className = "agy-usage-acct-left";
        const name = document.createElement("span");
        name.className = "agy-usage-acct-name";
        const displayName = String(p.email || p.label || p.brand || p.id || "Provider");
        name.textContent = displayName;
        left.appendChild(name);
        const planText = p.plan || (p.brand && p.email && !displayName.toLowerCase().includes(String(p.brand).toLowerCase()) ? p.brand : "");
        if (planText) {
          const pl = document.createElement("span");
          pl.className = "agy-usage-acct-plan";
          pl.textContent = String(planText);
          left.appendChild(pl);
        }
        const badgeText = isSuspended ? "Suspended" : (isDisabled ? "Disabled" : (isPaused ? "Paused" : (p.tag ? String(p.tag) : "")));
        if (badgeText) {
          const tag = document.createElement("span");
          tag.className = "agy-usage-acct-tag";
          tag.textContent = badgeText;
          left.appendChild(tag);
        }
        row.appendChild(left);
        const provLabel = String(p.brand || p.label || p.id || "Provider");
        row.appendChild(buildFallbackRingCell(p.five_hour != null ? p.five_hour : p.fiveHour, provLabel + " 5h", p.five_hour_reset || p.fiveHourReset));
        row.appendChild(buildFallbackRingCell(p.weekly != null ? p.weekly : p.wk, provLabel + " Weekly", p.weekly_reset || p.weeklyReset));
        matrix.appendChild(row);
      }
    } else if (agyList.length === 0 && legacyQuotas.length > 0) {
      for (const q of legacyQuotas) {
        const row = document.createElement("div");
        row.className = "agy-usage-acct-row agy-usage-row agy-usage-cols-2";
        const left = document.createElement("div");
        left.className = "agy-usage-acct-left";
        const name = document.createElement("span");
        name.className = "agy-usage-acct-name";
        name.textContent = String(q.label || q.id || "Model");
        left.appendChild(name);
        row.appendChild(left);
        row.appendChild(buildFallbackRingCell(q));
        row.appendChild(buildFallbackRingCell(null));
        matrix.appendChild(row);
      }
    }

    if (matrix.childElementCount === 0) {
      const empty = document.createElement("div");
      empty.className = "agy-menu-usage-loading";
      empty.textContent = "No usage data yet";
      hostEl.appendChild(empty);
    } else {
      hostEl.appendChild(matrix);
    }

    /* Upgrade asynchronously with full SVG-icon CSGUsagePanel when loaded */
    try {
      import("/ui/accounts/usage_modal.js")
        .then(() => {
          if (isDomHost && hostEl.isConnected && window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
            window.CSGUsagePanel.renderMatrix(hostEl, data);
          }
        })
        .catch(() => {});
    } catch (_e) {}
    return isDomHost ? hostEl : hostEl.innerHTML;
  }

  function hydrateUsageHost(hostEl, force) {
    if (!hostEl) return;
    if (cachedUsageData && !force) {
      renderUsageCard(hostEl, cachedUsageData);
    }
    fetchLiveUsage(force).then((data) => {
      if (!hostEl.isConnected) return;
      if (data) {
        if (window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
          window.CSGUsagePanel.renderMatrix(hostEl, data);
        } else {
          renderUsageCard(hostEl, data);
        }
      } else if (!cachedUsageData) {
        renderUsageCard(hostEl, null);
      }
    });
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:usage-render-request", (ev) => {
      const host = ev && ev.detail ? ev.detail.host : null;
      if (host) hydrateUsageHost(host, Boolean(ev.detail && ev.detail.forceRefresh));
    });
  }

  /* Verbatim View Usage toggle clock/gauge SVG from /home/dev/.local/share/antigravity-patch/live.js:33775 */
  const LIVE_USAGE_TOGGLE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M8 2a6 6 0 1 1-4.24 1.76"/>' +
    '<path d="M8 5v3.5l2.2 1.3"/>' +
    '</svg>';

  function bindTitlebarUsageClock() {
    const clockBtn = document.getElementById("titlebar-history-button");
    if (!clockBtn || clockBtn.dataset.csgUsagePopoverBound === "1") return;
    clockBtn.dataset.csgUsagePopoverBound = "1";
    clockBtn.setAttribute("aria-label", "Toggle Usage");
    clockBtn.title = "Toggle Usage";
    clockBtn.innerHTML = LIVE_USAGE_TOGGLE_SVG;
    ensureStyles();

    let pop = document.querySelector('[data-agy-usage-popover="1"]');
    if (!pop) {
      pop = document.createElement("div");
      pop.className = "rounded-xl border border-border bg-card surface-glass shadow-md";
      pop.setAttribute("data-agy-usage-popover", "1");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", "Model Usage");
      pop.hidden = true;
      const host = document.createElement("div");
      host.setAttribute("data-agy-usage-host", "titlebar-clock");
      const loading = document.createElement("div");
      loading.className = "agy-menu-usage-loading";
      loading.textContent = "Loading usage...";
      host.appendChild(loading);
      pop.appendChild(host);
      document.body.appendChild(pop);
    }

    function positionPop() {
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const ov = document.getElementById("csg-floating-overview-host");
      const ovRect = ov ? ov.getBoundingClientRect() : null;
      const ovVisible = Boolean(
        ov &&
        !ov.hidden &&
        getComputedStyle(ov).display !== "none" &&
        getComputedStyle(ov).visibility !== "hidden" &&
        ovRect &&
        ovRect.width > 0 &&
        ovRect.height > 0
      );
      if (ovVisible) {
        const belowTop = Math.max(8, Math.round(ovRect.bottom + 8));
        const belowAvail = vh - belowTop - 12;
        if (belowAvail >= 180) {
          const rightPx = Math.max(8, Math.round(vw - ovRect.right));
          pop.style.top = belowTop + "px";
          pop.style.right = rightPx + "px";
          pop.style.left = "auto";
          pop.style.maxHeight = Math.round(belowAvail) + "px";
        } else {
          const sideTop = Math.max(8, Math.round(ovRect.top));
          const sideRight = Math.min(vw - 328, Math.max(8, Math.round(vw - ovRect.left + 8)));
          pop.style.top = sideTop + "px";
          pop.style.right = Math.max(8, sideRight) + "px";
          pop.style.left = "auto";
          pop.style.maxHeight = Math.max(160, Math.round(vh - sideTop - 12)) + "px";
        }
        return;
      }
      const mainHome = document.querySelector("main#agy-home");
      const mr = mainHome ? mainHome.getBoundingClientRect() : null;
      if (mr && mr.width > 0 && mr.height > 0) {
        const topPx = Math.max(8, Math.round(mr.top + 8));
        const rightPx = Math.max(8, Math.round(vw - mr.right + 8));
        pop.style.top = topPx + "px";
        pop.style.right = rightPx + "px";
        pop.style.left = "auto";
        pop.style.maxHeight = Math.max(160, Math.round(vh - topPx - 12)) + "px";
        return;
      }
      const r = clockBtn.getBoundingClientRect();
      pop.style.top = Math.max(8, Math.round(r.bottom + 6)) + "px";
      pop.style.right = Math.max(8, Math.round(vw - r.right)) + "px";
      pop.style.left = "auto";
    }

    window.addEventListener("resize", () => {
      if (!pop.hidden) positionPop();
    });

    clockBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
        pop.hidden = true;
        const isOpen = window.CSGOverviewPanel.toggleUsageSection();
        clockBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        clockBtn.setAttribute("aria-pressed", isOpen ? "true" : "false");
        if (window.CSGUsagePanel && typeof window.CSGUsagePanel.refresh === "function") {
          void window.CSGUsagePanel.refresh(false);
        }
        return;
      }
      const willOpen = pop.hidden;
      pop.hidden = !willOpen;
      clockBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (willOpen) {
        positionPop();
        hydrateUsageHost(pop.querySelector('[data-agy-usage-host="titlebar-clock"]'), true);
      }
    }, true);

    document.addEventListener("click", (ev) => {
      if (pop.hidden) return;
      if (!pop.contains(ev.target) && !clockBtn.contains(ev.target)) {
        pop.hidden = true;
        clockBtn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !pop.hidden) {
        pop.hidden = true;
        clockBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  function mountProfileDropdown(triggerEl, opts) {
    const trigger = triggerEl ||
      document.getElementById("agy-sidebar-profile-bar") ||
      document.getElementById("sidebar-account-footer-button");
    if (!trigger) return null;
    if (trigger.dataset.csgProfileDropdownBound === "1") {
      return trigger._csgProfileDropdownApi || null;
    }
    const existingMenu = document.getElementById("agy-account-menu");
    if (existingMenu && existingMenu.dataset.owner && existingMenu.dataset.owner !== "ui-accounts") {
      return null;
    }
    trigger.dataset.csgProfileDropdownBound = "1";
    ensureStyles();

    function loadStoreAccounts() {
      if (opts && Array.isArray(opts.accounts) && opts.accounts.length > 0) {
        return opts.accounts.map((a) => Object.assign({}, a));
      }
      if (window.csgAccountsApi && !window.csgAccountsApi._isProfileDropdownFallback &&
          typeof window.csgAccountsApi.list === "function") {
        const liveList = window.csgAccountsApi.list();
        if (Array.isArray(liveList) && liveList.length > 0) {
          return liveList.map((a) => Object.assign({}, a));
        }
      }
      const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
      if (ssr && ssr.authenticated === true && ssr.account && typeof ssr.account === "object") {
        const a = ssr.account;
        return [{
          id: a.id || "acct-session",
          email: a.email || "",
          displayName: a.displayName || a.display_name || a.name || "",
          provider: a.provider || "antigravity",
          planTier: a.planTier || a.plan_tier || a.plan || "",
          shortTier: a.shortTier || a.short_tier || "",
          planKey: a.planKey || a.plan_key || String(a.shortTier || a.short_tier || "").toLowerCase(),
          role: "primary",
          quotaPct: 0,
          avatarSrc: a.avatarSrc || a.avatarUrl || a.avatar_url || ""
        }];
      }
      return DEFAULT_ACCOUNTS.map((a) => Object.assign({}, a));
    }

    const accounts = loadStoreAccounts();

    let savedId = null;
    try { savedId = window.localStorage.getItem(STORAGE_KEY); } catch (_e) {}
    if (savedId && accounts.some((a) => a.id === savedId)) {
      for (const a of accounts) {
        a.role = a.id === savedId ? "primary" : "rotation";
      }
    }

    function getActive() {
      return accounts.find((a) => a.role === "primary") || accounts[0] || null;
    }

    let menu = document.getElementById("agy-account-menu");
    if (!menu) {
      menu = document.createElement("div");
      menu.id = "agy-account-menu";
      menu.dataset.owner = "ui-accounts";
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", "Account menu");
      menu.hidden = true;
      document.body.appendChild(menu);
    }

    function syncTriggerUi(active) {
      if (!active) return;
      const tierText = active.shortTier ? " \u00b7 " + active.shortTier : "";
      trigger.setAttribute("aria-label", (active.displayName || "Account") + tierText + " account menu");
      trigger.setAttribute("title", active.email ? (active.displayName + " (" + active.email + ")") : (active.displayName || "Account"));
      trigger.dataset.activeAccount = active.id || "";
      if (active.email) trigger.dataset.accountEmail = active.email;
      const nameEl = trigger.querySelector("#sidebar-account-name, .agy-sidebar-profile-name");
      if (nameEl && active.displayName) nameEl.textContent = active.displayName;
      const tierEl = trigger.querySelector("#sidebar-account-tier, .agy-sidebar-profile-plan");
      if (tierEl && active.shortTier) tierEl.textContent = "\u00b7 " + active.shortTier;
      const imgEl = trigger.querySelector("img.agy-sidebar-profile-avatar, #sidebar-account-avatar img");
      if (imgEl && active.avatarSrc) {
        imgEl.src = active.avatarSrc;
        imgEl.alt = active.displayName || "";
      }
    }

    let switching = false;
    async function selectAccount(accountId) {
      if (switching) return false;
      const target = accounts.find((a) => a.id === accountId || a.email === accountId);
      if (!target) return false;
      switching = true;
      try {
        if (window.csgAccountsApi &&
            !window.csgAccountsApi._isProfileDropdownFallback &&
            typeof window.csgAccountsApi.setPrimary === "function") {
          window.csgAccountsApi.setPrimary(target.id);
        }
        if (window.agyAccountBridge && typeof window.agyAccountBridge.switchProfile === "function") {
          try { await window.agyAccountBridge.switchProfile(target.id, { setPrimary: true }); } catch (_e) {}
        }

        for (const a of accounts) {
          a.role = a.id === target.id ? "primary" : "rotation";
        }
        try { window.localStorage.setItem(STORAGE_KEY, target.id); } catch (_e) {}

        syncTriggerUi(target);
        renderMenu();
        closeMenu();

        if (opts && typeof opts.onSwitch === "function") {
          opts.onSwitch(target);
        }
        window.dispatchEvent(new CustomEvent("csg:account:switched", {
          detail: { accountId: target.id, email: target.email, displayName: target.displayName, provider: target.provider, shortTier: target.shortTier }
        }));
        return true;
      } finally {
        switching = false;
      }
    }

    function openSettingsTab(tab) {
      const targetTab = String(tab || "general");
      if (opts && typeof opts.onOpenSettings === "function") {
        opts.onOpenSettings(targetTab);
        return;
      }
      if (window.__csgSettingsCtrl && typeof window.__csgSettingsCtrl.open === "function") {
        window.__csgSettingsCtrl.open(targetTab);
        return;
      }
      window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: targetTab, pane: targetTab } }));
      window.setTimeout(() => {
        if (window.__csgSettingsCtrl && typeof window.__csgSettingsCtrl.open === "function") {
          const st = typeof window.__csgSettingsCtrl.getState === "function" ? window.__csgSettingsCtrl.getState() : null;
          if (!st || !st.open || st.activeTab !== targetTab || !document.getElementById("csg-settings-dialog")) {
            window.__csgSettingsCtrl.open(targetTab);
          }
          return;
        }
        if (document.getElementById("csg-settings-dialog")) return;
        try {
          if (!document.querySelector('link[data-csg-settings-css="1"]')) {
            const link = document.createElement("link");
            link.dataset.csgSettingsCss = "1";
            link.rel = "stylesheet";
            link.href = "/ui/settings/settings_append.css";
            document.head.appendChild(link);
          }
          import("/ui/settings/settings_modal.js")
            .then((mod) => {
              if (!mod || typeof mod.mountSettingsModal !== "function") return;
              if (document.getElementById("csg-settings-dialog")) {
                if (window.__csgSettingsCtrl && typeof window.__csgSettingsCtrl.open === "function") {
                  window.__csgSettingsCtrl.open(targetTab);
                }
                return;
              }
              let slot = document.getElementById("csg-slot-settings");
              if (!slot) {
                slot = document.createElement("div");
                slot.id = "csg-slot-settings";
                document.body.appendChild(slot);
              }
              mod.mountSettingsModal(slot, { open: true, activeTab: targetTab });
            })
            .catch(() => {});
        } catch (_e) {}
      }, 120);
    }

    let openSubmenuKey = null;
    let submenuCloseTimer = null;

    function clearSubmenuTimer() {
      if (submenuCloseTimer) {
        clearTimeout(submenuCloseTimer);
        submenuCloseTimer = null;
      }
    }

    function positionSubmenu(wrap, sub) {
      if (!wrap || !sub) return;
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const margin = 8;
      sub.style.maxHeight = "calc(100vh - 16px)";
      sub.style.overflowY = "auto";
      sub.style.top = "-6px";
      const rect = wrap.getBoundingClientRect();
      const flyRect = sub.getBoundingClientRect();
      const flyW = Math.max(216, Math.round(flyRect.width || 216));
      const flyH = Math.round(flyRect.height || 0);
      const rightSpace = vw - rect.right - 6 - margin;
      const leftSpace = rect.left - 6 - margin;
      const side = (rect.right + 6 + flyW > vw - margin && leftSpace >= Math.min(flyW, rightSpace))
        ? "left"
        : "right";
      sub.setAttribute("data-side", side);
      const desiredTop = rect.top - 6;
      const maxTop = Math.max(margin, vh - flyH - margin);
      const clampedTop = Math.max(margin, Math.min(desiredTop, maxTop));
      sub.style.top = Math.round(clampedTop - rect.top) + "px";
    }

    function makeSimpleRow(label, onClick, testId, check) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-menu-item";
      btn.setAttribute("role", "menuitem");
      btn.tabIndex = -1;
      if (testId) btn.setAttribute("data-testid", testId);

      const left = document.createElement("span");
      left.className = "agy-menu-item-left";
      if (check !== undefined && check !== null) {
        const ck = document.createElement("span");
        ck.className = "agy-menu-check";
        ck.textContent = check ? "\u2713" : "";
        left.appendChild(ck);
      }
      const lbl = document.createElement("span");
      lbl.textContent = label;
      left.appendChild(lbl);
      btn.appendChild(left);

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (typeof onClick === "function") onClick(btn);
      });
      return btn;
    }

    function makeSubmenuRow(key, rightMeta, submenuClass, buildSubmenu, testId, onOpen, onTriggerClick) {
      const wrap = document.createElement("div");
      wrap.className = "agy-menu-item-wrap";
      wrap.setAttribute("data-submenu-key", key);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-menu-item";
      btn.setAttribute("role", "menuitem");
      btn.tabIndex = -1;
      btn.setAttribute("aria-haspopup", "menu");
      btn.setAttribute("aria-expanded", "false");
      if (testId) btn.setAttribute("data-testid", testId);

      const left = document.createElement("span");
      left.className = "agy-menu-item-left";
      const lbl = document.createElement("span");
      lbl.textContent = key;
      left.appendChild(lbl);

      const right = document.createElement("span");
      right.className = "agy-menu-item-right";
      if (rightMeta) {
        const metaSpan = document.createElement("span");
        metaSpan.textContent = rightMeta;
        right.appendChild(metaSpan);
      }
      const chev = document.createElement("span");
      chev.className = "agy-menu-item-chev";
      chev.textContent = "\u203a";
      right.appendChild(chev);

      btn.appendChild(left);
      btn.appendChild(right);

      const sub = document.createElement("div");
      sub.className = submenuClass ? "agy-menu-submenu " + submenuClass : "agy-menu-submenu";
      sub.setAttribute("role", "menu");
      sub.setAttribute("data-side", "right");
      if (typeof buildSubmenu === "function") buildSubmenu(sub);

      if (openSubmenuKey === key) {
        wrap.dataset.open = "1";
        btn.setAttribute("aria-expanded", "true");
      }

      const closeOthers = () => {
        for (const other of menu.querySelectorAll('.agy-menu-item-wrap[data-submenu-key]')) {
          if (other !== wrap) {
            other.dataset.open = "0";
            const ob = other.querySelector("button.agy-menu-item");
            if (ob) ob.setAttribute("aria-expanded", "false");
            const activeEl = document.activeElement;
            if (activeEl && activeEl !== btn && other.contains(activeEl) && typeof activeEl.blur === "function") {
              activeEl.blur();
            }
          }
        }
      };

      const openThisSub = () => {
        clearSubmenuTimer();
        closeOthers();
        openSubmenuKey = key;
        wrap.dataset.open = "1";
        btn.setAttribute("aria-expanded", "true");
        positionSubmenu(wrap, sub);
        if (typeof onOpen === "function") onOpen(sub);
      };

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearSubmenuTimer();
        if (typeof onTriggerClick === "function" && onTriggerClick() === true) {
          return;
        }
        const isOpen = wrap.dataset.open === "1";
        closeOthers();
        openSubmenuKey = isOpen ? null : key;
        wrap.dataset.open = isOpen ? "0" : "1";
        btn.setAttribute("aria-expanded", isOpen ? "false" : "true");
        if (!isOpen) {
          positionSubmenu(wrap, sub);
          if (typeof onOpen === "function") onOpen(sub);
        }
      });

      wrap.addEventListener("mouseenter", openThisSub);
      wrap.addEventListener("focusin", openThisSub);
      sub.addEventListener("mouseenter", openThisSub);
      wrap.addEventListener("mouseleave", () => {
        clearSubmenuTimer();
        submenuCloseTimer = setTimeout(() => {
          submenuCloseTimer = null;
          const hovered =
            (typeof wrap.matches === "function" && wrap.matches(":hover")) ||
            (typeof sub.matches === "function" && sub.matches(":hover"));
          if (hovered) return;
          if (openSubmenuKey === key) openSubmenuKey = null;
          wrap.dataset.open = "0";
          btn.setAttribute("aria-expanded", "false");
        }, 280);
      });

      wrap.appendChild(btn);
      wrap.appendChild(sub);
      return wrap;
    }

    function renderMenu() {
      const active = getActive();
      const planKey = (active && (active.planKey || String(active.shortTier || "").toLowerCase())) || "free";
      const mmState = window.__agyMultiMonitorUi && typeof window.__agyMultiMonitorUi.getState === "function"
        ? window.__agyMultiMonitorUi.getState()
        : null;
      const mmEnabled = Boolean(mmState && mmState.config && mmState.config.enabled);
      const mmMode = (mmState && mmState.config && mmState.config.workflowMode) || "active-vs-inactive";
      const tabState = window.__agyTabStrip && typeof window.__agyTabStrip.getState === "function"
        ? window.__agyTabStrip.getState()
        : null;
      const curTabBarEnabled = tabState ? tabState.tabBarEnabled !== false : true;
      const curTabBarPos = tabState && tabState.tabBarPosition === "bottom" ? "bottom" : "top";
      const curSidebarVisible = tabState ? tabState.sidebarVisible !== false : true;
      const curSidebarSide = tabState && tabState.sidebarPosition === "right" ? "right" : "left";
      const tabsSummary = curTabBarEnabled ? (curTabBarPos === "bottom" ? "Bottom" : "Top") : "Off";

      const prevActive = document.activeElement;
      const hadFocusInMenu = Boolean(prevActive && menu.contains(prevActive));
      const prevSubWrap = hadFocusInMenu && typeof prevActive.closest === "function"
        ? prevActive.closest(".agy-menu-item-wrap")
        : null;
      const prevSubKey = prevSubWrap ? prevSubWrap.getAttribute("data-submenu-key") : null;
      const prevInSub = Boolean(hadFocusInMenu && prevActive.closest && prevActive.closest(".agy-menu-submenu"));
      const prevLabel = hadFocusInMenu ? String(prevActive.textContent || "").replace(/\u2713/g, "").trim() : "";

      menu.textContent = "";

      /* Verbatim compact header: .agy-menu-compact-head */
      const head = document.createElement("div");
      head.className = "agy-menu-compact-head";
      const titleEl = document.createElement("span");
      titleEl.className = "agy-menu-title";
      titleEl.textContent = active && active.displayName ? active.displayName : "Account";
      const planEl = document.createElement("span");
      planEl.className = "agy-menu-plan";
      planEl.setAttribute("data-plan", planKey);
      planEl.textContent = active && active.shortTier ? "\u00b7 " + active.shortTier : "";
      head.appendChild(titleEl);
      head.appendChild(planEl);
      menu.appendChild(head);

      const div1 = document.createElement("div");
      div1.className = "agy-m3-divider";
      div1.setAttribute("role", "separator");
      menu.appendChild(div1);

      /* Group 1: Accounts, View Usage, Multi-Monitor, Tabs & Sidebar */
      const list1 = document.createElement("div");
      list1.className = "agy-menu-compact-list";

      list1.appendChild(makeSimpleRow("Accounts", () => {
        closeMenu();
        openSettingsTab("accounts");
      }));

      let usageHost = null;
      const usageRow = makeSubmenuRow(
        "View Usage",
        "",
        "agy-menu-usage-submenu",
        (sub) => {
          const host = document.createElement("div");
          host.setAttribute("data-agy-usage-host", "sidebar-menu");
          const loading = document.createElement("div");
          loading.className = "agy-menu-usage-loading";
          loading.textContent = "Loading usage...";
          host.appendChild(loading);
          sub.appendChild(host);
          usageHost = host;
        },
        "account-menu-usage-button",
        () => {
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.viewUsage, J2W_EV_CLICK, { action: "view_usage_submenu" });
          if (usageHost) hydrateUsageHost(usageHost, false);
        },
        () => {
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.viewUsage, J2W_EV_CLICK, { action: "view_usage" });
          if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
            closeMenu();
            window.CSGOverviewPanel.toggleUsageSection(true);
            if (window.CSGUsagePanel && typeof window.CSGUsagePanel.refresh === "function") {
              void window.CSGUsagePanel.refresh(false);
            }
            return true;
          }
          return false;
        }
      );
      const usageBtn = usageRow.querySelector("button.agy-menu-item");
      if (usageBtn) usageBtn.setAttribute("data-testid", "account-menu-usage-button");
      list1.appendChild(usageRow);

      /* Multi-Monitor submenu (verbatim live.js:27620-27700) */
      const getMmBridge = () =>
        window.agyMultiMonitorBridge ||
        (window.__agyMultiMonitorUi && window.__agyMultiMonitorUi.bridge) ||
        null;
      list1.appendChild(makeSubmenuRow(
        "Multi-Monitor",
        mmEnabled ? "On" : "",
        "",
        (sub) => {
          sub.appendChild(makeSimpleRow("Multi-Monitor Bridge", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, {
              action: "multi_monitor_bridge",
              enabled: !mmEnabled
            });
            const bridge = getMmBridge();
            if (bridge && typeof bridge.setEnabled === "function") {
              Promise.resolve(bridge.setEnabled(!mmEnabled))
                .then(() => { if (!menu.hidden) renderMenu(); })
                .catch(() => {});
            } else {
              closeMenu();
              openSettingsTab("multimonitor");
            }
          }, null, mmEnabled));
          const md1 = document.createElement("div");
          md1.className = "agy-m3-divider";
          md1.setAttribute("role", "separator");
          sub.appendChild(md1);
          const modes = [
            ["active-vs-inactive", "Active / Inactive Split"],
            ["even-split", "Even Bridge (50/50)"],
            ["focused-primary", "Focus + Dashboard"]
          ];
          for (const [modeId, modeLabel] of modes) {
            sub.appendChild(makeSimpleRow(modeLabel, () => {
              dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, {
                action: "multi_monitor_mode",
                workflowMode: modeId
              });
              const bridge = getMmBridge();
              if (bridge && typeof bridge.updateConfig === "function") {
                Promise.resolve(bridge.updateConfig({ workflowMode: modeId }))
                  .then(() => { if (!menu.hidden) renderMenu(); })
                  .catch(() => {});
              } else {
                closeMenu();
                openSettingsTab("multimonitor");
              }
            }, null, mmMode === modeId));
          }
          const md2 = document.createElement("div");
          md2.className = "agy-m3-divider";
          md2.setAttribute("role", "separator");
          sub.appendChild(md2);
          sub.appendChild(makeSimpleRow("Swap Monitors", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, { action: "multi_monitor_swap" });
            const bridge = getMmBridge();
            if (bridge && typeof bridge.swapMonitors === "function") {
              Promise.resolve(bridge.swapMonitors()).catch(() => {});
            }
            closeMenu();
          }));
          sub.appendChild(makeSimpleRow("Re-snap Windows", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, { action: "multi_monitor_resnap" });
            const bridge = getMmBridge();
            const fn = bridge && (bridge.resnapWindows || bridge.resnap);
            if (typeof fn === "function") {
              Promise.resolve(fn.call(bridge)).catch(() => {});
            }
            closeMenu();
          }));
          sub.appendChild(makeSimpleRow("Multi-Monitor Settings...", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, { action: "multi_monitor_settings" });
            closeMenu();
            openSettingsTab("multimonitor");
          }));
        },
        null,
        () => {
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.multiMonitor, J2W_EV_CLICK, {
            action: "multi_monitor_submenu",
            enabled: mmEnabled
          });
        }
      ));

      /* Tabs & Sidebar submenu (verbatim live.js:27702-27762) */
      list1.appendChild(makeSubmenuRow(
        "Tabs & Sidebar",
        tabsSummary,
        "",
        (sub) => {
          sub.appendChild(makeSimpleRow("Browser Tabs (Pinned)", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.tabsAndSidebar, J2W_EV_CLICK, {
              action: "toggle_tab_bar",
              enabled: !curTabBarEnabled
            });
            if (window.__agyTabStrip && typeof window.__agyTabStrip.toggleTabBar === "function") {
              window.__agyTabStrip.toggleTabBar();
              renderMenu();
            } else {
              closeMenu();
              openSettingsTab("appearance");
            }
          }, null, curTabBarEnabled));
          for (const [id, label] of [["top", "Tabs on Top"], ["bottom", "Tabs on Bottom"]]) {
            sub.appendChild(makeSimpleRow(label, () => {
              dispatchProfileJs2Wasm(J2W_PROFILE_NODE.tabsAndSidebar, J2W_EV_CLICK, {
                action: "set_tab_bar_position",
                position: id
              });
              if (window.__agyTabStrip && typeof window.__agyTabStrip.setTabBarPosition === "function") {
                window.__agyTabStrip.setTabBarPosition(id);
                renderMenu();
              } else {
                closeMenu();
                openSettingsTab("appearance");
              }
            }, null, curTabBarEnabled && curTabBarPos === id));
          }
          const td1 = document.createElement("div");
          td1.className = "agy-m3-divider";
          td1.setAttribute("role", "separator");
          sub.appendChild(td1);
          sub.appendChild(makeSimpleRow("Sidebar", () => {
            dispatchProfileJs2Wasm(J2W_PROFILE_NODE.tabsAndSidebar, J2W_EV_CLICK, {
              action: "toggle_sidebar",
              visible: !curSidebarVisible
            });
            if (window.__agyTabStrip && typeof window.__agyTabStrip.toggleSidebar === "function") {
              window.__agyTabStrip.toggleSidebar();
              renderMenu();
            } else {
              closeMenu();
              openSettingsTab("appearance");
            }
          }, null, curSidebarVisible));
          for (const [id, label] of [["left", "Sidebar Left"], ["right", "Sidebar Right"]]) {
            sub.appendChild(makeSimpleRow(label, () => {
              dispatchProfileJs2Wasm(J2W_PROFILE_NODE.tabsAndSidebar, J2W_EV_CLICK, {
                action: "set_sidebar_position",
                position: id
              });
              if (window.__agyTabStrip && typeof window.__agyTabStrip.setSidebarPosition === "function") {
                window.__agyTabStrip.setSidebarPosition(id);
                renderMenu();
              } else {
                closeMenu();
                openSettingsTab("appearance");
              }
            }, null, curSidebarVisible && curSidebarSide === id));
          }
        },
        null,
        () => {
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.tabsAndSidebar, J2W_EV_CLICK, {
            action: "tabs_sidebar_submenu",
            summary: tabsSummary
          });
        }
      ));

      menu.appendChild(list1);

      const div2 = document.createElement("div");
      div2.className = "agy-m3-divider";
      div2.setAttribute("role", "separator");
      menu.appendChild(div2);

      /* Group 2: Appearance, Settings, SSH / Remote, Sync */
      const list2 = document.createElement("div");
      list2.className = "agy-menu-compact-list";

      list2.appendChild(makeSimpleRow("Appearance", () => {
        dispatchProfileJs2Wasm(J2W_PROFILE_NODE.appearance, J2W_EV_CLICK, { action: "appearance" });
        closeMenu();
        openSettingsTab("appearance");
      }));

      const settingsBtn = makeSimpleRow("Settings", () => {
        dispatchProfileJs2Wasm(J2W_PROFILE_NODE.settings, J2W_EV_CLICK, { action: "settings" });
        closeMenu();
        openSettingsTab("general");
      }, "account-menu-settings-button");
      settingsBtn.setAttribute("data-testid", "account-menu-settings-button");
      list2.appendChild(settingsBtn);

      list2.appendChild(makeSimpleRow("SSH / Remote", () => {
        closeMenu();
        if (typeof window.csgOpenRemoteHub === "function") {
          window.csgOpenRemoteHub();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-remote-panel", { detail: { source: "account-menu" } }));
          openSettingsTab("environments");
        }
      }));

      const syncBtn = makeSimpleRow("Sync", () => {
        closeMenu();
        openQrSyncSafe("account-menu");
      }, "account-menu-sync-button");
      syncBtn.setAttribute("data-testid", "account-menu-sync-button");
      list2.appendChild(syncBtn);

      menu.appendChild(list2);

      if (openSubmenuKey) {
        for (const wrap of menu.querySelectorAll(".agy-menu-item-wrap[data-submenu-key]")) {
          if (wrap.getAttribute("data-submenu-key") === openSubmenuKey) {
            const sub = wrap.querySelector(".agy-menu-submenu");
            if (sub) positionSubmenu(wrap, sub);
            break;
          }
        }
      }

      if (hadFocusInMenu) {
        let nextFocus = null;
        if (prevSubKey) {
          for (const wrap of menu.querySelectorAll(".agy-menu-item-wrap[data-submenu-key]")) {
            if (wrap.getAttribute("data-submenu-key") === prevSubKey) {
              if (prevInSub) {
                const subBtns = wrap.querySelectorAll(".agy-menu-submenu button.agy-menu-item");
                for (const b of subBtns) {
                  if (String(b.textContent || "").replace(/\u2713/g, "").trim() === prevLabel) {
                    nextFocus = b;
                    break;
                  }
                }
              }
              if (!nextFocus) nextFocus = wrap.querySelector(":scope > button.agy-menu-item");
              break;
            }
          }
        }
        if (!nextFocus && prevLabel) {
          for (const b of menu.querySelectorAll("button.agy-menu-item")) {
            if (String(b.textContent || "").replace(/\u2713/g, "").trim() === prevLabel) {
              nextFocus = b;
              break;
            }
          }
        }
        if (nextFocus && typeof nextFocus.focus === "function") {
          nextFocus.focus();
        } else if (typeof trigger.focus === "function") {
          trigger.focus();
        }
      }
    }

    function positionMenu() {
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const margin = 8;
      const rect = trigger.getBoundingClientRect();
      const flyRect = menu.getBoundingClientRect();
      const menuW = Math.max(248, Math.round(flyRect.width || 248));
      const menuH = Math.round(flyRect.height || 364);
      let left = Math.round(rect.left);
      if (left + menuW > vw - margin) {
        left = Math.round(rect.right - menuW);
      }
      left = Math.max(margin, Math.min(left, Math.max(margin, vw - menuW - margin)));
      const desiredTop = Math.round(rect.top - menuH - 6);
      const maxTop = Math.max(margin, vh - menuH - margin);
      const top = Math.max(margin, Math.min(desiredTop, maxTop));
      menu.style.position = "fixed";
      menu.style.left = left + "px";
      menu.style.top = top + "px";
      menu.style.bottom = "auto";
      menu.style.maxHeight = "calc(100vh - 16px)";
      menu.style.overflowY = (menu.scrollHeight > vh - margin * 2) ? "auto" : "visible";
      const subSide = (left + menuW + 346 > vw - margin && left >= 220) ? "left" : "right";
      const subs = menu.querySelectorAll(".agy-menu-submenu");
      for (const s of subs) {
        s.setAttribute("data-side", subSide);
      }
      if (openSubmenuKey) {
        const activeWrap = menu.querySelector('.agy-menu-item-wrap[data-open="1"]');
        const activeSub = activeWrap ? activeWrap.querySelector(".agy-menu-submenu") : null;
        if (activeWrap && activeSub) positionSubmenu(activeWrap, activeSub);
      }
    }

    const reclampOnViewportChange = () => {
      if (!menu.hidden) positionMenu();
    };
    window.addEventListener("resize", reclampOnViewportChange);
    window.addEventListener("scroll", reclampOnViewportChange, true);

    function getTopLevelItems() {
      return Array.from(
        menu.querySelectorAll(
          ":scope > .agy-menu-compact-list > button.agy-menu-item, :scope > .agy-menu-compact-list > .agy-menu-item-wrap > button.agy-menu-item"
        )
      );
    }

    function openMenu() {
      dispatchProfileJs2Wasm(J2W_PROFILE_NODE.open, J2W_EV_CLICK, { action: "open" });
      renderMenu();
      menu.hidden = false;
      positionMenu();
      trigger.setAttribute("aria-expanded", "true");
      const usageHost = menu.querySelector('[data-agy-usage-host="sidebar-menu"]');
      if (usageHost) hydrateUsageHost(usageHost, false);
      const topItems = getTopLevelItems();
      if (topItems.length > 0 && typeof topItems[0].focus === "function") {
        topItems[0].focus();
      }
    }

    function closeMenu() {
      clearSubmenuTimer();
      openSubmenuKey = null;
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }

    function toggleMenu() {
      if (menu.hidden) {
        openMenu();
      } else {
        closeMenu();
      }
    }

    menu.addEventListener("keydown", (ev) => {
      if (menu.hidden) return;
      const key = ev.key;
      const active = document.activeElement;
      const inSub = active && typeof active.closest === "function" ? active.closest(".agy-menu-submenu") : null;

      if (inSub) {
        const subItems = Array.from(inSub.querySelectorAll('button.agy-menu-item[role="menuitem"]'));
        const idx = subItems.indexOf(active);
        if (key === "ArrowDown") {
          ev.preventDefault();
          if (subItems.length > 0) subItems[(idx + 1) % subItems.length].focus();
          return;
        }
        if (key === "ArrowUp") {
          ev.preventDefault();
          if (subItems.length > 0) subItems[(idx - 1 + subItems.length) % subItems.length].focus();
          return;
        }
        if (key === "Home") {
          ev.preventDefault();
          if (subItems.length > 0) subItems[0].focus();
          return;
        }
        if (key === "End") {
          ev.preventDefault();
          if (subItems.length > 0) subItems[subItems.length - 1].focus();
          return;
        }
        if (key === "ArrowLeft" || key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          const wrap = inSub.closest(".agy-menu-item-wrap");
          if (wrap) {
            wrap.dataset.open = "0";
            const parentBtn = wrap.querySelector(":scope > button.agy-menu-item");
            if (parentBtn) {
              parentBtn.setAttribute("aria-expanded", "false");
              parentBtn.focus();
            }
          }
          openSubmenuKey = null;
          return;
        }
        if (key === "Enter" || key === " ") {
          ev.preventDefault();
          if (active && typeof active.click === "function") active.click();
          return;
        }
        return;
      }

      const topItems = getTopLevelItems();
      const idx = topItems.indexOf(active);
      if (key === "ArrowDown") {
        ev.preventDefault();
        if (topItems.length > 0) topItems[(idx + 1) % topItems.length].focus();
      } else if (key === "ArrowUp") {
        ev.preventDefault();
        if (topItems.length > 0) topItems[(idx - 1 + topItems.length) % topItems.length].focus();
      } else if (key === "Home") {
        ev.preventDefault();
        if (topItems.length > 0) topItems[0].focus();
      } else if (key === "End") {
        ev.preventDefault();
        if (topItems.length > 0) topItems[topItems.length - 1].focus();
      } else if (key === "ArrowRight") {
        const wrap = active && typeof active.closest === "function" ? active.closest(".agy-menu-item-wrap") : null;
        if (wrap) {
          ev.preventDefault();
          const sub = wrap.querySelector(".agy-menu-submenu");
          const subKey = wrap.getAttribute("data-submenu-key");
          for (const other of menu.querySelectorAll('.agy-menu-item-wrap[data-open="1"]')) {
            if (other !== wrap) {
              other.dataset.open = "0";
              const ob = other.querySelector(":scope > button.agy-menu-item");
              if (ob) ob.setAttribute("aria-expanded", "false");
            }
          }
          openSubmenuKey = subKey;
          wrap.dataset.open = "1";
          if (active) active.setAttribute("aria-expanded", "true");
          if (sub) {
            positionSubmenu(wrap, sub);
            const firstSub = sub.querySelector('button.agy-menu-item[role="menuitem"]');
            if (firstSub && typeof firstSub.focus === "function") firstSub.focus();
          }
        }
      } else if (key === "ArrowLeft") {
        if (openSubmenuKey) {
          ev.preventDefault();
          for (const other of menu.querySelectorAll('.agy-menu-item-wrap[data-open="1"]')) {
            other.dataset.open = "0";
            const ob = other.querySelector(":scope > button.agy-menu-item");
            if (ob) ob.setAttribute("aria-expanded", "false");
          }
          openSubmenuKey = null;
        }
      } else if (key === "Enter" || key === " ") {
        ev.preventDefault();
        if (active && typeof active.click === "function") active.click();
      } else if (key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu();
        trigger.focus();
      }
    });

    trigger.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      toggleMenu();
    }, true);

    document.addEventListener("click", (ev) => {
      if (menu.hidden) return;
      if (!menu.contains(ev.target) && !trigger.contains(ev.target)) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !menu.hidden) {
        closeMenu();
        trigger.focus();
      }
    });

    syncTriggerUi(getActive());

    const api = {
      open: openMenu,
      close: closeMenu,
      toggle: toggleMenu,
      selectAccount,
      getActive,
      getAccounts: () => accounts.slice(),
      menuEl: menu
    };
    trigger._csgProfileDropdownApi = api;
    window.CSGProfileDropdown = {
      open: openMenu,
      close: closeMenu,
      toggle: toggleMenu
    };

    if (!window.csgAccountsApi) {
      window.csgAccountsApi = {
        _isProfileDropdownFallback: true,
        list: () => accounts.slice(),
        getActive,
        setPrimary: (id) => { selectAccount(id); return true; },
        selectForIde: (id) => { if (id) selectAccount(id); return getActive(); }
      };
    }
    return api;
  }

  let qrSyncOpening = false;
  function openQrSyncSafe(source) {
    if (typeof window.csgOpenQrSync === "function" && !window.csgOpenQrSync._csgLazyShim) {
      window.csgOpenQrSync();
      return;
    }
    if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
      window.csgQrSyncModal.open();
      return;
    }
    if (qrSyncOpening) return;
    qrSyncOpening = true;
    try {
      import("/ui/dialogs/qr_sync_modal.js")
        .then((mod) => {
          if (mod && typeof mod.openQrSyncModal === "function") {
            return mod.openQrSyncModal({ baseUrl: "" });
          }
          if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
            return window.csgQrSyncModal.open();
          }
        })
        .catch(() => {})
        .finally(() => { qrSyncOpening = false; });
    } catch (_e) {
      qrSyncOpening = false;
    }
  }

  window.csgMountProfileDropdown = mountProfileDropdown;
  window.CSGProfileDropdown = window.CSGProfileDropdown || {
    open: () => {
      const api = mountProfileDropdown();
      if (api) api.open();
    },
    close: () => {
      const api = mountProfileDropdown();
      if (api) api.close();
    },
    toggle: () => {
      const api = mountProfileDropdown();
      if (api) api.toggle();
    }
  };
  window.csgFetchUsage = fetchLiveUsage;
  window.csgRenderUsageCard = renderUsageCard;
  if (typeof window.csgOpenQrSync !== "function") {
    const lazyOpenQr = () => openQrSyncSafe("shim");
    lazyOpenQr._csgLazyShim = true;
    window.csgOpenQrSync = lazyOpenQr;
  }

  function bootSavedAppearance() {
    try {
      import("/ui/settings/theme_presets.js")
        .then((mod) => {
          if (mod && typeof mod.applySavedAppearanceFromStorage === "function") {
            mod.applySavedAppearanceFromStorage();
          }
        })
        .catch(() => {});
    } catch (_e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      bootSavedAppearance();
      mountProfileDropdown();
      bindTitlebarUsageClock();
    });
  } else {
    bootSavedAppearance();
    mountProfileDropdown();
    bindTitlebarUsageClock();
  }
})();
