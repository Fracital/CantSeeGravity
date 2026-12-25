/*
 * 1:1 Antigravity Sidebar Profile Bar Account Switcher Dropdown (#agy-account-menu).
 *
 * Grounded in:
 *   - parity/css/stylesheets/live.css:3969-4240 (#agy-sidebar-profile-bar, #agy-account-menu)
 *   - parity/dom/geometry.json (sidebar footer rect 8,943 240x32 at 1829x983)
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
      role: "rotation",
      quotaPct: 100,
      avatarSrc: makeMonogramAvatar("DA", "#2F71E3")
    },
    {
      id: "acct-aistudio-1",
      email: "studio-rot@gmail.com",
      displayName: "AI Studio Pool",
      provider: "ai-studio",
      planTier: "Google AI Pro",
      shortTier: "Pro",
      role: "rotation",
      quotaPct: 100,
      avatarSrc: makeMonogramAvatar("AS", "#34A853")
    },
    {
      id: "acct-claude-1",
      email: "claude-max@anthropic.local",
      displayName: "Claude Code",
      provider: "claude-code",
      planTier: "Claude Max",
      shortTier: "Max",
      role: "rotation",
      quotaPct: 88,
      avatarSrc: makeMonogramAvatar("CC", "#D97757")
    },
    {
      id: "acct-chatgpt-1",
      email: "chatgpt-pro@openai.local",
      displayName: "ChatGPT Web",
      provider: "chatgpt-web",
      planTier: "ChatGPT Plus",
      shortTier: "Plus",
      role: "rotation",
      quotaPct: 95,
      avatarSrc: makeMonogramAvatar("CG", "#10A37F")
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
      "#agy-account-menu{" +
      "position:fixed;z-index:100020;min-width:248px;max-width:290px;padding:6px;" +
      "border-radius:12px;border:1px solid var(--glass-border,var(--card-border,rgb(255 255 255 / 0.08)));" +
      "background:color-mix(in srgb,var(--agy-theme-card,var(--card,#131317)) 86%,transparent);" +
      "backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);" +
      "color:var(--foreground,#FFFFFF);" +
      "box-shadow:inset 0 1px 0 rgb(255 255 255 / 0.086),0 20px 44px -12px rgb(0 0 0 / 0.376),0 3px 10px -2px rgb(0 0 0 / 0.275);" +
      "font-family:var(--font-sans,system-ui,-apple-system,sans-serif);font-size:13px;" +
      "display:flex;flex-direction:column;gap:2px;box-sizing:border-box;" +
      "}" +
      "#agy-account-menu[hidden]{display:none !important;}" +
      "#agy-account-menu .agy-menu-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 14px 8px;border-bottom:1px solid var(--border,rgb(255 255 255 / 0.06));margin-bottom:4px;}" +
      "#agy-account-menu .agy-menu-identity{display:inline-flex;align-items:baseline;gap:5px;min-width:0;overflow:hidden;}" +
      "#agy-account-menu .agy-menu-title{font-size:13px;font-weight:600;color:var(--foreground,#FFFFFF);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "#agy-account-menu .agy-menu-plan{font-size:13px;font-weight:400;line-height:1.25;color:var(--muted-foreground,#87888F);white-space:nowrap;flex-shrink:0;}" +
      "#agy-account-menu .agy-acct-menu-item{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;padding:6px 8px;border:none;border-radius:8px;background:transparent;color:var(--foreground,#FFFFFF);cursor:pointer;text-align:left;font:inherit;box-sizing:border-box;transition:background-color 120ms ease;}" +
      "#agy-account-menu .agy-acct-menu-item:hover{background:var(--secondary,rgb(255 255 255 / 0.075));}" +
      "#agy-account-menu .agy-acct-menu-item[aria-checked='true']{background:color-mix(in srgb,var(--onyx-selected,#1F1F24) 82%,transparent);box-shadow:inset 0 0 0 1px var(--border,rgb(255 255 255 / 0.06));color:var(--foreground,#FFFFFF);}" +
      "#sidebar-account-footer-button:focus-visible{outline:2px solid var(--agy-m3-accent,#8ab4f8) !important;outline-offset:2px !important;}" +
      "#agy-account-menu .agy-acct-menu-item:focus-visible,#agy-account-menu .agy-acct-menu-action:focus-visible{outline:none !important;box-shadow:0 0 0 1px var(--focus-ring-offset-color,rgb(255 255 255 / 0.25)),0 0 0 3px var(--focus-ring-color,rgb(255 255 255 / 0.10)) !important;}" +
      "#agy-account-menu .agy-acct-item-avatar{width:24px;height:24px;border-radius:9999px;object-fit:cover;flex:0 0 24px;display:block;}" +
      "#agy-account-menu .agy-acct-item-meta{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;line-height:1.25;}" +
      "#agy-account-menu .agy-acct-item-name{font-size:13px;font-weight:500;color:var(--foreground,#FFFFFF);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "#agy-account-menu .agy-acct-item-sub{font-size:11px;color:var(--muted-foreground,#87888F);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "#agy-account-menu .agy-acct-item-check{width:14px;height:14px;flex:0 0 14px;color:var(--success,#7aae66);display:inline-flex;align-items:center;justify-content:center;}" +
      "#agy-account-menu .agy-acct-menu-sep{height:1px;background:var(--border,rgb(255 255 255 / 0.06));margin:4px -4px;}" +
      "#agy-account-menu .agy-acct-menu-action{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:28px;padding:4px 8px;border:none;border-radius:7px;background:transparent;color:var(--secondary-foreground,#BCBDC6);cursor:pointer;text-align:left;font-size:13px;font-weight:400;line-height:1.25;}" +
      "#agy-account-menu .agy-acct-menu-action:hover{background:var(--secondary,rgb(255 255 255 / 0.075));color:var(--foreground,#FFFFFF);}" +
      "#agy-account-menu .agy-acct-menu-shortcut{font-size:11px;color:var(--muted-foreground,#87888F);flex-shrink:0;}";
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
      menu.setAttribute("aria-label", "Account switcher");
      menu.hidden = true;
      document.body.appendChild(menu);
    }

    function syncTriggerUi(active) {
      if (!active) return;
      trigger.setAttribute("aria-label", "Account menu: " + active.displayName + ", " + active.shortTier);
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

    function renderMenu() {
      const active = getActive();
      menu.textContent = "";

      const head = document.createElement("div");
      head.className = "agy-menu-head";
      const ident = document.createElement("div");
      ident.className = "agy-menu-identity";
      const title = document.createElement("span");
      title.className = "agy-menu-title";
      title.textContent = active.displayName;
      const plan = document.createElement("span");
      plan.className = "agy-menu-plan";
      plan.textContent = "\u00b7 " + active.shortTier;
      ident.appendChild(title);
      ident.appendChild(plan);
      head.appendChild(ident);
      menu.appendChild(head);

      for (const acct of accounts) {
        const isPrimary = acct.role === "primary";
        const row = document.createElement("button");
        row.type = "button";
        row.className = "agy-acct-menu-item";
        row.setAttribute("role", "menuitemradio");
        row.setAttribute("aria-checked", isPrimary ? "true" : "false");
        row.dataset.accountId = acct.id;
        row.dataset.provider = acct.provider;

        const img = document.createElement("img");
        img.className = "agy-acct-item-avatar";
        img.src = acct.avatarSrc;
        img.alt = acct.displayName;
        img.width = 24;
        img.height = 24;

        const meta = document.createElement("span");
        meta.className = "agy-acct-item-meta";
        const nm = document.createElement("span");
        nm.className = "agy-acct-item-name";
        nm.textContent = acct.displayName;
        const sub = document.createElement("span");
        sub.className = "agy-acct-item-sub";
        sub.textContent = acct.email + " \u00b7 " + acct.shortTier + " \u00b7 " + acct.quotaPct + "%";
        meta.appendChild(nm);
        meta.appendChild(sub);

        const check = document.createElement("span");
        check.className = "agy-acct-item-check";
        check.setAttribute("aria-hidden", "true");
        if (isPrimary) {
          check.innerHTML =
            '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
            '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"/></svg>';
        }

        row.appendChild(img);
        row.appendChild(meta);
        row.appendChild(check);
        row.addEventListener("click", (ev) => {
          ev.stopPropagation();
          selectAccount(acct.id);
        });
        menu.appendChild(row);
      }

      const sep = document.createElement("div");
      sep.className = "agy-acct-menu-sep";
      menu.appendChild(sep);

      const usageBtn = document.createElement("button");
      usageBtn.type = "button";
      usageBtn.className = "agy-acct-menu-action";
      usageBtn.setAttribute("role", "menuitem");
      usageBtn.textContent = "View Usage";
      usageBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        if (opts && typeof opts.onOpenSettings === "function") {
          opts.onOpenSettings("usage");
        } else {
          window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab: "usage" } }));
        }
      });
      menu.appendChild(usageBtn);

      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "agy-acct-menu-action";
      settingsBtn.setAttribute("role", "menuitem");
      const settingsLbl = document.createElement("span");
      settingsLbl.textContent = "Settings";
      const settingsKey = document.createElement("span");
      settingsKey.className = "agy-acct-menu-shortcut";
      settingsKey.textContent = "Ctrl+,";
      settingsBtn.appendChild(settingsLbl);
      settingsBtn.appendChild(settingsKey);
      settingsBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        if (opts && typeof opts.onOpenSettings === "function") {
          opts.onOpenSettings("general");
        } else {
          const nativeSettings = document.getElementById("settings-button");
          if (nativeSettings) nativeSettings.click();
          window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab: "general" } }));
        }
      });
      menu.appendChild(settingsBtn);

      const manageBtn = document.createElement("button");
      manageBtn.type = "button";
      manageBtn.className = "agy-acct-menu-action";
      manageBtn.setAttribute("role", "menuitem");
      manageBtn.textContent = "Manage Accounts & Providers...";
      manageBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        if (opts && typeof opts.onOpenSettings === "function") {
          opts.onOpenSettings("account");
        } else {
          window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab: "account" } }));
        }
      });
      menu.appendChild(manageBtn);
    }

    function positionMenu() {
      const rect = trigger.getBoundingClientRect();
      const left = Math.max(8, Math.round(rect.left));
      const bottom = Math.max(8, Math.round(window.innerHeight - rect.top + 6));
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

    /* Expose canonical window.csgAccountsApi backed by this single account list */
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
