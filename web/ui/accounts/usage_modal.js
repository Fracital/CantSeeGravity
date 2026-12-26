/*
 * 1:1 Antigravity View Usage Frosted-Glass Popover & Modal (Wave 41).
 *
 * Grounded verbatim in:
 *   - parity/dom/live_rip/usage.html (@569791 .agy-menu-usage-submenu, @569949 .agy-usage-card)
 *   - parity/css/stylesheets/live.css:1358-1371,5861-5875,6004-6059
 *   - Live backend: GET /api/usage (quotas[], plan, account, reset_in_seconds)
 *
 * Zero npm, zero bundler, plain ASCII, no invented DOM IDs.
 */
(function () {
  "use strict";

  /* Verbatim SVGs from /home/dev/.local/share/antigravity-patch/live.js:33775,33956,33974 */
  const USAGE_TOGGLE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M8 2a6 6 0 1 1-4.24 1.76"/>' +
    '<path d="M8 5v3.5l2.2 1.3"/>' +
    '</svg>';
  const USAGE_REFRESH_SVG =
    '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>';
  const USAGE_CLOSE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
    '<path d="M4 4l8 8M12 4l-8 8"/></svg>';

  function ensureUsageModalStyles() {
    if (document.querySelector('style[data-csg-role="usage-modal-style"]')) return;
    const style = document.createElement("style");
    style.dataset.csgRole = "usage-modal-style";
    style.textContent =
      "[data-agy-usage-backdrop='1']{" +
      "position:fixed;inset:0;z-index:2147482020;display:flex;align-items:center;justify-content:center;" +
      "padding:20px;background:rgba(0,0,0,0.48);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);" +
      "}" +
      "[data-agy-usage-backdrop='1'][hidden]{display:none !important;}" +
      "[data-agy-usage-modal='1']{" +
      "width:min(460px,calc(100vw - 32px));max-height:80vh;overflow-y:auto;" +
      "display:flex;flex-direction:column;gap:12px;padding:16px 18px 18px;border-radius:14px;" +
      "background:color-mix(in srgb,var(--agy-theme-card,var(--card,#0e1d17)) 74%,transparent);" +
      "backdrop-filter:blur(20px) saturate(140%);-webkit-backdrop-filter:blur(20px) saturate(140%);" +
      "border:1px solid rgba(255,255,255,0.08);" +
      "box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 20px 48px rgba(0,0,0,0.44),0 2px 10px rgba(0,0,0,0.24);" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "font-family:'Google Sans','Roboto',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;" +
      "font-size:13px;box-sizing:border-box;" +
      "}" +
      ".agy-usage-modal-top{display:flex;align-items:center;justify-content:space-between;gap:10px;}" +
      ".agy-usage-modal-actions{display:inline-flex;align-items:center;gap:6px;}" +
      ".agy-usage-modal-btn{" +
      "display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;" +
      "border-radius:6px;border:0;background:transparent;" +
      "color:var(--agy-theme-fg-muted,var(--muted-foreground,#9aa0a6));cursor:pointer;" +
      "transition:background-color 120ms ease,color 120ms ease;" +
      "}" +
      ".agy-usage-modal-btn:hover{background:color-mix(in srgb,var(--foreground,#ffffff) 10%,transparent);color:var(--foreground,#f3f4f6);}" +
      ".agy-usage-title-wrap{display:inline-flex;align-items:center;gap:6px;}" +
      ".agy-usage-card{display:flex;flex-direction:column;gap:10px;padding:4px 6px;min-width:268px;box-sizing:border-box;}" +
      ".agy-usage-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.08);}" +
      ".agy-usage-title{font-size:12px;font-weight:600;color:var(--agy-theme-fg,var(--foreground,#f3f4f6));}" +
      ".agy-usage-plan{font-size:11px;font-weight:500;color:var(--agy-plan-ultra,#c58af9);}" +
      ".agy-usage-row{display:flex;flex-direction:column;gap:4px;}" +
      ".agy-usage-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;}" +
      ".agy-usage-model{font-weight:500;color:var(--agy-theme-fg,var(--foreground,#f3f4f6));}" +
      ".agy-usage-pct{font-size:11px;font-variant-numeric:tabular-nums;color:var(--agy-theme-fg-muted,var(--muted-foreground,#9aa0a6));}" +
      ".agy-usage-bar{width:100%;height:6px;border-radius:999px;background:var(--agy-m3-track,rgba(255,255,255,0.10));overflow:hidden;}" +
      ".agy-usage-bar-fill{height:100%;border-radius:999px;background:var(--agy-theme-accent,var(--agy-m3-accent,#8ab4f8));transition:width 180ms ease;}" +
      ".agy-usage-reset{font-size:11px;color:var(--agy-theme-fg-muted,var(--muted-foreground,#9aa0a6));}" +
      ".agy-usage-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:var(--agy-theme-fg-muted,var(--muted-foreground,#9aa0a6));}";
    document.head.appendChild(style);
  }

  function formatReset(sec) {
    const n = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    if (h > 0) return "Resets in " + h + "h " + m + "m";
    return "Resets in " + Math.max(1, m) + "m";
  }

  async function fetchUsage(force) {
    if (typeof window.csgFetchUsage === "function") {
      return window.csgFetchUsage(force);
    }
    const urls = ["/api/usage", "https://cantseegravity.env.int.eli.gift/api/usage"];
    for (const u of urls) {
      try {
        const res = await fetch(u, { credentials: "include", cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && json.ok && Array.isArray(json.quotas)) return json;
      } catch (_e) {}
    }
    return null;
  }

  function renderUsageCard(hostEl, data) {
    if (typeof window.csgRenderUsageCard === "function") {
      window.csgRenderUsageCard(hostEl, data);
      return;
    }
    if (!hostEl) return;
    hostEl.textContent = "";
    if (!data || !Array.isArray(data.quotas)) {
      const msg = document.createElement("div");
      msg.className = "agy-menu-usage-loading";
      msg.textContent = "Usage unavailable";
      hostEl.appendChild(msg);
      return;
    }
    const card = document.createElement("div");
    card.className = "agy-usage-card";

    const header = document.createElement("div");
    header.className = "agy-usage-header";
    const title = document.createElement("span");
    title.className = "agy-usage-title";
    title.textContent = "Model Usage";
    const plan = document.createElement("span");
    plan.className = "agy-usage-plan";
    plan.textContent = String(data.plan || "Ultra");
    header.appendChild(title);
    header.appendChild(plan);
    card.appendChild(header);

    if (data.quotas.length === 0) {
      const empty = document.createElement("div");
      empty.className = "agy-menu-usage-loading";
      empty.textContent = "No usage data yet";
      card.appendChild(empty);
    }

    for (const q of data.quotas) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(q.remaining_pct != null ? q.remaining_pct : 100))));
      const row = document.createElement("div");
      row.className = "agy-usage-row";

      const head = document.createElement("div");
      head.className = "agy-usage-row-head";
      const model = document.createElement("span");
      model.className = "agy-usage-model";
      model.textContent = String(q.label || q.id || "Model");
      const pctEl = document.createElement("span");
      pctEl.className = "agy-usage-pct";
      pctEl.textContent = pct + "%";
      head.appendChild(model);
      head.appendChild(pctEl);

      const bar = document.createElement("div");
      bar.className = "agy-usage-bar";
      const fill = document.createElement("div");
      fill.className = "agy-usage-bar-fill";
      fill.style.width = pct + "%";
      bar.appendChild(fill);

      const reset = document.createElement("div");
      reset.className = "agy-usage-reset";
      reset.textContent = formatReset(q.reset_in_seconds != null ? q.reset_in_seconds : data.reset_in_seconds);

      row.appendChild(head);
      row.appendChild(bar);
      row.appendChild(reset);
      card.appendChild(row);
    }

    if (data.account || data.reset_in_seconds != null) {
      const footer = document.createElement("div");
      footer.className = "agy-usage-footer";
      const acct = document.createElement("span");
      acct.textContent = String(data.account || "");
      const rst = document.createElement("span");
      rst.textContent = formatReset(data.reset_in_seconds);
      footer.appendChild(acct);
      footer.appendChild(rst);
      card.appendChild(footer);
    }

    hostEl.appendChild(card);
  }

  function openUsageModal(forceRefresh) {
    ensureUsageModalStyles();
    let backdrop = document.querySelector('[data-agy-usage-backdrop="1"]');
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.setAttribute("data-agy-usage-backdrop", "1");
      backdrop.hidden = true;

      const modal = document.createElement("div");
      modal.setAttribute("data-agy-usage-modal", "1");
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "View Usage");

      const top = document.createElement("div");
      top.className = "agy-usage-modal-top";
      const titleWrap = document.createElement("span");
      titleWrap.className = "agy-usage-title-wrap";
      titleWrap.innerHTML = USAGE_TOGGLE_SVG;
      const heading = document.createElement("span");
      heading.className = "agy-usage-title";
      heading.textContent = "View Usage";
      titleWrap.appendChild(heading);

      const actions = document.createElement("div");
      actions.className = "agy-usage-modal-actions";

      const refreshBtn = document.createElement("button");
      refreshBtn.type = "button";
      refreshBtn.className = "agy-usage-modal-btn agy-sidebar-usage-refresh";
      refreshBtn.title = "Refresh usage";
      refreshBtn.setAttribute("aria-label", "Refresh usage");
      refreshBtn.innerHTML = USAGE_REFRESH_SVG;
      refreshBtn.addEventListener("click", () => {
        hydrate(true);
      });

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "agy-usage-modal-btn agy-add-modal-close";
      closeBtn.title = "Close";
      closeBtn.setAttribute("aria-label", "Close Usage dialog");
      closeBtn.innerHTML = USAGE_CLOSE_SVG;
      closeBtn.addEventListener("click", () => {
        backdrop.hidden = true;
      });

      actions.appendChild(refreshBtn);
      actions.appendChild(closeBtn);
      top.appendChild(titleWrap);
      top.appendChild(actions);

      const host = document.createElement("div");
      host.setAttribute("data-agy-usage-host", "sidebar-modal");

      modal.appendChild(top);
      modal.appendChild(host);
      backdrop.appendChild(modal);

      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) backdrop.hidden = true;
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !backdrop.hidden) backdrop.hidden = true;
      });

      document.body.appendChild(backdrop);
    }

    function hydrate(force) {
      const host = backdrop.querySelector('[data-agy-usage-host="sidebar-modal"]');
      if (!host) return;
      if (!host.querySelector(".agy-usage-card")) {
        host.innerHTML = '<div class="agy-menu-usage-loading">Loading usage...</div>';
      }
      fetchUsage(force).then((data) => {
        if (backdrop.isConnected) renderUsageCard(host, data);
      });
    }

    backdrop.hidden = false;
    hydrate(Boolean(forceRefresh));
    return backdrop;
  }

  function closeUsageModal() {
    const backdrop = document.querySelector('[data-agy-usage-backdrop="1"]');
    if (backdrop) backdrop.hidden = true;
  }

  window.csgUsageModal = {
    open: openUsageModal,
    close: closeUsageModal,
    fetchUsage,
    renderUsageCard
  };
  window.csgOpenUsageModal = openUsageModal;
})();
