/*
 * 1:1 Antigravity Sidebar Profile Bar Account Menu (#agy-account-menu).
 *
 * Grounded in:
 *   - parity/css/stylesheets/live.css:244-396 (.agy-m3-* Material 3 popover)
 *   - parity/css/stylesheets/live.css:3969-4090 (#agy-sidebar-profile-bar)
 *   - parity/reverse/bundles/main.js:4018,4128,4157,4173 (verbatim Material Symbols)
 *   - parity/reverse/asar/dist/preload.js:2384-2416 (window.agyAccountBridge)
 *   - src/accounts/csg_accounts.h (csg_accounts_set_primary, CSG_ROLE_PRIMARY/ROTATION)
 *
 * Zero npm, zero bundler, plain ASCII.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "csg.accounts.active_primary_id";

  const ICONS = {
    settings:
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z"/></svg>',
    usage:
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M100-140v-60H860v60H100Zm40-115.38V-500H240v244.61H140Zm193.08,0V-700h100v444.61h-100Zm193.46,0V-580h100v324.61h-100Zm193.46,0V-820H820v564.61H720Z"/></svg>',
    sync:
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"/></svg>',
    signout:
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
      '<path d="M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H480.38v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H480.38v60H212.31ZM649.23-309.23l-41.54-43.38L705.08-450H363.85v-60H705.08l-97.38-97.38l41.54-43.38L820-480L649.23-309.23Z"/></svg>'
  };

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
      /* Verbatim Google Material 3 Account Chooser popover (parity/css/stylesheets/live.css:244-396) */
      "#agy-account-menu{" +
      "position:fixed;z-index:2147483000;min-width:248px;max-width:290px;width:max-content;" +
      "max-height:calc(100vh - 24px);overflow:visible;padding:4px;border-radius:10px;" +
      "background:var(--card,var(--agy-theme-card,var(--agy-theme-surface,#131317)));" +
      "color:var(--agy-theme-fg,var(--foreground,#FFFFFF));" +
      "border:1px solid var(--border,var(--agy-theme-border,rgb(255 255 255 / 0.08)));" +
      "box-shadow:0 12px 36px rgba(0,0,0,0.34),0 2px 8px rgba(0,0,0,0.2);" +
      "font-family:'Google Sans','Roboto',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;" +
      "font-size:var(--text-compact,13px);line-height:1.35;-webkit-font-smoothing:antialiased;" +
      "user-select:none;contain:layout style;will-change:transform,opacity;transform:translateZ(0);" +
      "display:flex;flex-direction:column;gap:1px;box-sizing:border-box;" +
      "}" +
      "#agy-account-menu[hidden]{display:none !important;will-change:auto;}" +
      "#agy-account-menu .agy-m3-profile-head{display:flex;align-items:center;gap:10px;padding:8px 10px 9px;border-bottom:1px solid var(--border,rgb(255 255 255 / 0.06));margin-bottom:3px;}" +
      "#agy-account-menu .agy-m3-avatar-lg{width:40px;height:40px;box-sizing:border-box;border-radius:50%;object-fit:cover;border:1px solid var(--agy-m3-border,var(--border,rgb(255 255 255 / 0.12)));flex-shrink:0;display:block;}" +
      "#agy-account-menu .agy-m3-account-meta{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}" +
      "#agy-account-menu .agy-m3-account-top{display:flex;align-items:center;gap:6px;min-width:0;}" +
      "#agy-account-menu .agy-m3-email{font-size:var(--text-compact,13px);font-weight:500;line-height:1.3;color:var(--agy-theme-fg,var(--foreground,#FFFFFF));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "#agy-account-menu .agy-m3-sub{font-size:var(--text-xs,11px);font-weight:400;line-height:1.3;color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      "#agy-account-menu .agy-m3-type-tag{display:inline-flex;align-items:center;padding:1px 6px;border-radius:9999px;font-size:11px;font-weight:500;line-height:1.3;color:var(--agy-plan-ultra,#c58af9);background:color-mix(in srgb,var(--agy-plan-ultra,#c58af9) 14%,transparent);white-space:nowrap;flex-shrink:0;}" +
      "#agy-account-menu .agy-m3-account-list{display:flex;flex-direction:column;gap:1px;padding:0;contain:layout style;}" +
      "#agy-account-menu .agy-m3-account-item{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:28px;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--secondary-foreground,#BCBDC6);text-align:left;cursor:pointer;font:inherit;font-size:var(--text-compact,13px);box-sizing:border-box;transition:background-color 120ms ease,color 120ms ease;}" +
      "#agy-account-menu .agy-m3-account-item:hover:not(:disabled){background:var(--secondary,rgb(255 255 255 / 0.075));color:var(--foreground,#FFFFFF);}" +
      "#agy-account-menu .agy-m3-account-item:focus-visible{outline:none !important;box-shadow:0 0 0 1px var(--focus-ring-offset-color,rgb(255 255 255 / 0.25)),0 0 0 3px var(--focus-ring-color,rgb(255 255 255 / 0.10)) !important;}" +
      "#agy-account-menu .agy-m3-item-left{display:inline-flex;align-items:center;gap:8px;min-width:0;}" +
      "#agy-account-menu .agy-m3-item-right{font-size:11px;color:var(--agy-theme-fg-muted,var(--muted-foreground,#87888F));flex-shrink:0;}" +
      "#agy-account-menu .agy-m3-sep{height:1px;background:var(--border,rgb(255 255 255 / 0.06));margin:3px -4px;}";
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

    function makeActionRow(label, iconSvg, rightText, testId, onClick) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-m3-account-item";
      btn.setAttribute("role", "menuitem");
      if (testId) btn.setAttribute("data-testid", testId);

      const left = document.createElement("span");
      left.className = "agy-m3-item-left";
      left.innerHTML = iconSvg;
      const lbl = document.createElement("span");
      lbl.textContent = label;
      left.appendChild(lbl);
      btn.appendChild(left);

      if (rightText) {
        const right = document.createElement("span");
        right.className = "agy-m3-item-right";
        right.textContent = rightText;
        btn.appendChild(right);
      }

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeMenu();
        onClick();
      });
      return btn;
    }

    function renderMenu() {
      const active = getActive();
      menu.textContent = "";

      /* Active profile header (Material 3 .agy-m3-avatar-lg + name + Ultra badge + email) */
      const head = document.createElement("div");
      head.className = "agy-m3-profile-head";

      const avatar = document.createElement("img");
      avatar.className = "agy-m3-avatar-lg";
      avatar.src = active.avatarSrc;
      avatar.alt = active.displayName;
      avatar.width = 40;
      avatar.height = 40;
      avatar.draggable = false;

      const meta = document.createElement("div");
      meta.className = "agy-m3-account-meta";

      const top = document.createElement("div");
      top.className = "agy-m3-account-top";
      const nameEl = document.createElement("span");
      nameEl.className = "agy-m3-email";
      nameEl.textContent = active.displayName;
      const badgeEl = document.createElement("span");
      badgeEl.className = "agy-m3-type-tag";
      badgeEl.textContent = active.shortTier;
      top.appendChild(nameEl);
      top.appendChild(badgeEl);

      const emailEl = document.createElement("span");
      emailEl.className = "agy-m3-sub";
      emailEl.textContent = active.email;

      meta.appendChild(top);
      meta.appendChild(emailEl);
      head.appendChild(avatar);
      head.appendChild(meta);
      menu.appendChild(head);

      const list = document.createElement("div");
      list.className = "agy-m3-account-list";

      /* 1. Settings (Ctrl+,) */
      const settingsBtn = makeActionRow("Settings", ICONS.settings, "Ctrl+,", "account-menu-settings-button", () => {
        if (opts && typeof opts.onOpenSettings === "function") {
          opts.onOpenSettings("general");
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general" } }));
          window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab: "general" } }));
        }
      });
      settingsBtn.setAttribute("data-testid", "account-menu-settings-button");
      list.appendChild(settingsBtn);

      /* 2. View Usage -> Settings usage tab */
      const usageBtn = makeActionRow("View Usage", ICONS.usage, "", "account-menu-usage-button", () => {
        if (opts && typeof opts.onOpenSettings === "function") {
          opts.onOpenSettings("usage");
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
          window.dispatchEvent(new CustomEvent("csg:accounts:open-settings", { detail: { tab: "usage" } }));
        }
      });
      usageBtn.setAttribute("data-testid", "account-menu-usage-button");
      list.appendChild(usageBtn);

      /* 3. Sync -> QR Sync onboarding modal */
      let syncLabel = "E2EE";
      if (window.CSGRemoteTrust && typeof window.CSGRemoteTrust.getState === "function") {
        const rs = window.CSGRemoteTrust.getState();
        if (rs && rs.syncState) syncLabel = String(rs.syncState);
      } else if (window.csgSyncState && window.csgSyncState.status) {
        syncLabel = String(window.csgSyncState.status);
      }
      const syncBtn = makeActionRow("Sync", ICONS.sync, syncLabel, "account-menu-sync-button", () => {
        if (typeof window.csgOpenQrSync === "function") {
          window.csgOpenQrSync();
        } else if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
          window.csgQrSyncModal.open();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { source: "account-menu" } }));
        }
      });
      syncBtn.setAttribute("data-testid", "account-menu-sync-button");
      list.appendChild(syncBtn);

      const sep = document.createElement("div");
      sep.className = "agy-m3-sep";
      list.appendChild(sep);

      /* 4. Sign out */
      const signoutBtn = makeActionRow("Sign out", ICONS.signout, "", "account-menu-signout-button", () => {
        if (opts && typeof opts.onSignOut === "function") {
          opts.onSignOut(active);
        } else if (window.agyAccountBridge && typeof window.agyAccountBridge.signOut === "function") {
          try { window.agyAccountBridge.signOut(active.id); } catch (_e) {}
        }
        window.dispatchEvent(new CustomEvent("csg:account:signout", {
          detail: { accountId: active.id, email: active.email }
        }));
      });
      signoutBtn.setAttribute("data-testid", "account-menu-signout-button");
      list.appendChild(signoutBtn);

      menu.appendChild(list);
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
