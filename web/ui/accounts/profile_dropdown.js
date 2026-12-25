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

  function makeMonogramAvatar(initials, bgHex) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
      '<rect width="48" height="48" rx="24" fill="' + bgHex + '"/>' +
      '<text x="24" y="29" text-anchor="middle" fill="#FFFFFF" ' +
      'font-family="system-ui,-apple-system,sans-serif" font-size="18" font-weight="600">' +
      initials + "</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  const DEFAULT_ACCOUNTS = [
    {
      id: "acct-primary",
      email: "tickletickets@outlook.com",
      displayName: "Darcy Reed",
      provider: "antigravity",
      planTier: "Google AI Ultra",
      shortTier: "Ultra",
      planKey: "ultra",
      role: "primary",
      quotaPct: 90,
      avatarSrc: "/assets/images/darcy-avatar.8e9769ba.png"
    },
    {
      id: "acct-rot-1",
      email: "dingallen47@gmail.com",
      displayName: "Ding Allen",
      provider: "antigravity",
      planTier: "Google AI Ultra",
      shortTier: "Ultra",
      planKey: "ultra",
      role: "rotation",
      quotaPct: 100,
      avatarSrc: makeMonogramAvatar("DA", "#2F71E3")
    }
  ];

  function ensureStyles() {
    if (document.querySelector('style[data-csg-role="profile-dropdown-style"]')) return;
    const style = document.createElement("style");
    style.dataset.csgRole = "profile-dropdown-style";
    style.textContent =
      "[data-agy-hidden-native-settings='1']{display:none !important;}" +
      "#sidebar-account-footer-button{" +
      "display:flex !important;flex-direction:row !important;flex-wrap:nowrap !important;" +
      "align-items:center !important;justify-content:flex-start;gap:8px;padding:6px 10px;" +
      "margin:0;border:0 !important;border-top:none !important;border-radius:8px !important;" +
      "min-height:36px;height:36px;width:100%;box-sizing:border-box;background:transparent !important;" +
      "color:var(--agy-theme-fg,var(--foreground,#fbf3e4));cursor:pointer;user-select:none;" +
      "transition:background-color 120ms ease;" +
      "}" +
      "#sidebar-account-footer-button:hover,#sidebar-account-footer-button[aria-expanded='true']{" +
      "background:color-mix(in srgb,var(--agy-theme-fg,#ffffff) 9%,transparent) !important;" +
      "}" +
      "#sidebar-account-footer-button:focus-visible{outline:2px solid var(--agy-m3-accent,#8ab4f8) !important;outline-offset:2px !important;}" +
      "#sidebar-account-footer-button .agy-sidebar-profile-avatar{" +
      "width:24px !important;height:24px !important;min-width:24px !important;min-height:24px !important;" +
      "border-radius:9999px !important;object-fit:cover !important;flex-shrink:0 !important;display:block;" +
      "}" +
      "#sidebar-account-footer-button .agy-sidebar-profile-text{" +
      "display:inline-flex !important;flex-direction:row !important;flex-wrap:nowrap !important;" +
      "align-items:center !important;flex:1 1 auto;min-width:0;gap:0;white-space:nowrap;overflow:hidden;line-height:1.25;" +
      "}" +
      "#sidebar-account-footer-button .agy-sidebar-profile-name{" +
      "font-size:13px;font-weight:400;line-height:1.25;color:var(--agy-theme-fg,var(--foreground,#fbf3e4));" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;" +
      "}" +
      "#sidebar-account-footer-button .agy-sidebar-profile-plan{" +
      "font-size:13px;font-weight:400;line-height:1.25;color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));" +
      "white-space:nowrap;flex-shrink:0;margin-left:5px;" +
      "}" +
      "#sidebar-account-footer-button .agy-sidebar-profile-chevron{" +
      "display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;margin-left:4px;flex-shrink:0;" +
      "color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));opacity:0.85;" +
      "transition:transform 140ms ease,opacity 140ms ease;" +
      "}" +
      "#sidebar-account-footer-button[aria-expanded='true'] .agy-sidebar-profile-chevron{" +
      "transform:rotate(180deg);opacity:1;" +
      "}" +
      /* Verbatim #agy-account-menu compact Material 3 popover (live.css:244-275,553-557,4144-4225,5729-5830) */
      "#agy-account-menu{" +
      "position:fixed;z-index:2147482000;min-width:248px;max-width:290px;width:248px;" +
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
      "#agy-account-menu .agy-m3-divider{height:1px;margin:4px 0;background:var(--border,rgba(255,255,255,0.06));}" +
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
      "#agy-account-menu .agy-menu-item:focus-visible{outline:none !important;box-shadow:0 0 0 1px var(--focus-ring-offset-color,rgb(255 255 255 / 0.25)),0 0 0 3px var(--focus-ring-color,rgb(255 255 255 / 0.10)) !important;}" +
      "#agy-account-menu .agy-menu-item-left{display:inline-flex;align-items:center;gap:8px;min-width:0;}" +
      "#agy-account-menu .agy-menu-item-right{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;color:var(--agy-theme-fg-muted,rgba(243,244,246,0.7));font-size:11.5px;}" +
      "#agy-account-menu .agy-menu-item-chev{font-size:14px;line-height:1;opacity:0.75;}" +
      "#agy-account-menu .agy-menu-submenu{" +
      "position:absolute;top:-6px;left:calc(100% + 6px);min-width:216px;max-width:calc(100vw - 24px);" +
      "overflow-y:auto;padding:6px;border-radius:12px;" +
      "background:var(--card,var(--agy-theme-card,var(--agy-theme-surface,#131317)));" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "border:1px solid var(--border,rgba(255,255,255,0.06));" +
      "box-shadow:0 12px 32px rgba(0,0,0,0.36);display:none;flex-direction:column;gap:2px;z-index:2147483010;" +
      "}" +
      "#agy-account-menu .agy-menu-usage-loading{padding:8px 10px;font-size:12px;color:var(--agy-theme-fg-muted,#87888F);}";
    document.head.appendChild(style);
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
      return accounts.find((a) => a.role === "primary") || accounts[0];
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
      trigger.setAttribute("aria-label", active.displayName + " \u00b7 " + active.shortTier + " account menu");
      trigger.setAttribute("title", active.displayName + " (" + active.email + ")");
      trigger.dataset.activeAccount = active.id;
      trigger.dataset.accountEmail = active.email;
      const nameEl = trigger.querySelector("#sidebar-account-name, .agy-sidebar-profile-name");
      if (nameEl) nameEl.textContent = active.displayName;
      const tierEl = trigger.querySelector("#sidebar-account-tier, .agy-sidebar-profile-plan");
      if (tierEl) tierEl.textContent = "\u00b7 " + active.shortTier;
      const imgEl = trigger.querySelector("img.agy-sidebar-profile-avatar, #sidebar-account-avatar img");
      if (imgEl) {
        imgEl.src = active.avatarSrc;
        imgEl.alt = active.displayName;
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
      if (opts && typeof opts.onOpenSettings === "function") {
        opts.onOpenSettings(tab);
      } else {
        window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab } }));
        window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab } }));
      }
    }

    function makeSimpleRow(label, onClick, testId) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-menu-item";
      if (testId) btn.setAttribute("data-testid", testId);

      const left = document.createElement("span");
      left.className = "agy-menu-item-left";
      const lbl = document.createElement("span");
      lbl.textContent = label;
      left.appendChild(lbl);
      btn.appendChild(left);

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        onClick();
      });
      return btn;
    }

    function makeSubmenuRow(key, rightMeta, submenuClass, buildSubmenu, onClick, testId) {
      const wrap = document.createElement("div");
      wrap.className = "agy-menu-item-wrap";
      wrap.setAttribute("data-submenu-key", key);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-menu-item";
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

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        onClick();
      });

      wrap.appendChild(btn);
      wrap.appendChild(sub);
      return wrap;
    }

    function renderMenu() {
      const active = getActive();
      const planKey = active.planKey || String(active.shortTier || "ultra").toLowerCase();
      menu.textContent = "";

      /* Verbatim compact header: .agy-menu-compact-head */
      const head = document.createElement("div");
      head.className = "agy-menu-compact-head";
      const titleEl = document.createElement("span");
      titleEl.className = "agy-menu-title";
      titleEl.textContent = active.displayName;
      const planEl = document.createElement("span");
      planEl.className = "agy-menu-plan";
      planEl.setAttribute("data-plan", planKey);
      planEl.textContent = "\u00b7 " + active.shortTier;
      head.appendChild(titleEl);
      head.appendChild(planEl);
      menu.appendChild(head);

      const div1 = document.createElement("div");
      div1.className = "agy-m3-divider";
      menu.appendChild(div1);

      /* Group 1: Accounts, View Usage, Multi-Monitor, Tabs & Sidebar */
      const list1 = document.createElement("div");
      list1.className = "agy-menu-compact-list";

      list1.appendChild(makeSimpleRow("Accounts", () => {
        openSettingsTab("accounts");
      }));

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
        },
        () => {
          openSettingsTab("usage");
        },
        "account-menu-usage-button"
      );
      const usageBtn = usageRow.querySelector("button.agy-menu-item");
      if (usageBtn) usageBtn.setAttribute("data-testid", "account-menu-usage-button");
      list1.appendChild(usageRow);

      list1.appendChild(makeSubmenuRow(
        "Multi-Monitor",
        "",
        "",
        null,
        () => {
          openSettingsTab("multi-monitor");
        }
      ));

      list1.appendChild(makeSubmenuRow(
        "Tabs & Sidebar",
        "Top",
        "",
        null,
        () => {
          openSettingsTab("appearance");
        }
      ));

      menu.appendChild(list1);

      const div2 = document.createElement("div");
      div2.className = "agy-m3-divider";
      menu.appendChild(div2);

      /* Group 2: Appearance, Settings, SSH / Remote, Sync */
      const list2 = document.createElement("div");
      list2.className = "agy-menu-compact-list";

      list2.appendChild(makeSimpleRow("Appearance", () => {
        openSettingsTab("appearance");
      }));

      const settingsBtn = makeSimpleRow("Settings", () => {
        openSettingsTab("general");
      }, "account-menu-settings-button");
      settingsBtn.setAttribute("data-testid", "account-menu-settings-button");
      list2.appendChild(settingsBtn);

      list2.appendChild(makeSimpleRow("SSH / Remote", () => {
        if (typeof window.csgOpenRemoteHub === "function") {
          window.csgOpenRemoteHub();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-remote-panel", { detail: { source: "account-menu" } }));
          openSettingsTab("environments");
        }
      }));

      const syncBtn = makeSimpleRow("Sync", () => {
        if (typeof window.csgOpenQrSync === "function") {
          window.csgOpenQrSync();
        } else if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
          window.csgQrSyncModal.open();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { source: "account-menu" } }));
        }
      }, "account-menu-sync-button");
      syncBtn.setAttribute("data-testid", "account-menu-sync-button");
      list2.appendChild(syncBtn);

      menu.appendChild(list2);
    }

    function positionMenu() {
      const rect = trigger.getBoundingClientRect();
      const left = Math.max(8, Math.round(rect.left));
      const bottom = Math.max(52, Math.round(window.innerHeight - rect.top + 6));
      menu.style.position = "fixed";
      menu.style.left = left + "px";
      menu.style.bottom = bottom + "px";
      menu.style.top = "auto";
    }

    function openMenu() {
      renderMenu();
      menu.hidden = false;
      positionMenu();
      trigger.setAttribute("aria-expanded", "true");
    }

    function closeMenu() {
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

  window.csgMountProfileDropdown = mountProfileDropdown;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { mountProfileDropdown(); });
  } else {
    mountProfileDropdown();
  }
})();
