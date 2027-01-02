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

  const ACCOUNTS_SURFACE_ID = 7; /* CSG_SURF_ID_ACCOUNTS */
  const STORAGE_KEY = "csg.accounts.active_primary_id";
  const PROFILE_STORAGE_KEY = "csg.profile.v1";
  const PUTER_STORAGE_KEY = "csg.puter.account.v1";
  const USAGE_LEDGER_KEY = "csg.usage.ledger.v1";
  const DEFAULT_AVATAR_SRC = "/brand/svg/favicon.svg";
  const DEFAULT_GUEST_NAME = "Guest";
  const DEFAULT_GUEST_TIER = "Guest";
  const USAGE_WINDOW_5H_MS = 5 * 60 * 60 * 1000;
  const USAGE_WINDOW_WK_MS = 7 * 24 * 60 * 60 * 1000;
  const DEFAULT_5H_TOKEN_BUDGET = 250000;
  const DEFAULT_WK_TOKEN_BUDGET = 2500000;
  const DEFAULT_5H_REQ_BUDGET = 120;
  const DEFAULT_WK_REQ_BUDGET = 1200;
  const SUBMENU_OPEN_INTENT_MS = 85;
  const SUBMENU_CLOSE_GRACE_MS = 280;

  function shouldUseCustomAccounts() {
    try {
      return (
        typeof window !== "undefined" &&
        Boolean(
          window.CSGVdomApplier &&
          typeof window.CSGVdomApplier.shouldUseCustom === "function" &&
          window.CSGVdomApplier.shouldUseCustom("accounts")
        )
      );
    } catch (_e) {
      return false;
    }
  }

  function sanitizeAvatarSrc(raw) {
    const src = String(raw || "").trim();
    if (!src || /[\x00-\x1f\x7f"'<>]/.test(src)) return "";
    if (/^https?:\/\/[^\s"'<>]+$/i.test(src)) return src;
    if (/^\/(?!\/|\\)[^\s"'<>]*$/.test(src)) return src;
    if (/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(src)) return src;
    return "";
  }

  function cleanDisplayName(raw) {
    const s = String(raw || "").trim().replace(/^\?+\s*/, "");
    if (!s || /^sign\s+in(\s+guest)?$/i.test(s)) return "";
    return s;
  }

  function formatTierSuffix(displayName, shortTier) {
    const d = cleanDisplayName(displayName);
    const t = cleanDisplayName(shortTier);
    if (!t) return "";
    if (d && d.toLowerCase() === t.toLowerCase()) return "";
    return " \u00b7 " + t;
  }

  function isNonLoopbackHost() {
    try {
      if (typeof window === "undefined" || !window.location) return false;
      const host = String(window.location.hostname || "").toLowerCase();
      if (!host) return false;
      return host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]";
    } catch (_e) {
      return false;
    }
  }

  const REAL_PLAN_TIER_RE = /^(?:ai\s+)?(?:ultra|pro|max|plus|team(?:\s+standard|\s+premium)?|enterprise|business|hobby)$/i;

  function extractRealPlanTier(rawTier) {
    const s = String(rawTier || "").trim();
    if (!s || !REAL_PLAN_TIER_RE.test(s)) return "";
    return s;
  }

  function readSavedProfile() {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return {
        displayName: cleanDisplayName(parsed.displayName || parsed.display_name || parsed.name || ""),
        tierLabel: cleanDisplayName(parsed.tierLabel || parsed.badgeLabel || parsed.badge || ""),
        avatarSrc: sanitizeAvatarSrc(parsed.avatarSrc || parsed.avatarUrl || parsed.avatar_url || parsed.avatar || "")
      };
    } catch (_e) {
      return null;
    }
  }

  function saveLocalProfilePatch(patch) {
    try {
      let cur = {};
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") cur = parsed;
      }
      const next = Object.assign({}, cur, patch || {});
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      try {
        window.dispatchEvent(new CustomEvent("csg:profile-changed", { detail: { profile: next } }));
      } catch (_e) {}
      return next;
    } catch (_e) {
      return null;
    }
  }

  function normalizePuterAccount(raw) {
    if (!raw || typeof raw !== "object" || raw.signedIn === false) return null;
    const email = String(raw.email || "").trim();
    const rawName = cleanDisplayName(
      raw.displayName || raw.display_name || raw.username || raw.user_name || raw.name || (email ? email.split("@")[0] : "")
    );
    if (!rawName && !email) return null;
    const realTier = extractRealPlanTier(raw.plan || raw.tier || raw.planTier || raw.shortTier);
    return {
      id: "puter:" + String(raw.uuid || raw.id || rawName || email),
      email,
      displayName: rawName || email,
      provider: "puter",
      planTier: realTier || "Puter",
      shortTier: realTier,
      planKey: realTier ? realTier.toLowerCase().replace(/\s+/g, "-") : "guest",
      role: "primary",
      quotaPct: 100,
      avatarSrc: sanitizeAvatarSrc(raw.avatarUrl || raw.avatar_url || raw.avatar || raw.picture || "")
    };
  }

  function readCachedPuterAccount() {
    try {
      const raw = window.localStorage.getItem(PUTER_STORAGE_KEY);
      if (!raw) return null;
      return normalizePuterAccount(JSON.parse(raw));
    } catch (_e) {
      return null;
    }
  }

  function makeGuestAccount(profile) {
    const displayName = (profile && profile.displayName) || DEFAULT_GUEST_NAME;
    const avatarSrc = (profile && profile.avatarSrc) || DEFAULT_AVATAR_SRC;
    return {
      id: "guest",
      email: "",
      displayName,
      provider: "guest",
      planTier: DEFAULT_GUEST_TIER,
      shortTier: DEFAULT_GUEST_TIER,
      planKey: "guest",
      role: "primary",
      quotaPct: 0,
      avatarSrc
    };
  }

  function getMonogramInitial(name) {
    const clean = cleanDisplayName(name) || DEFAULT_GUEST_NAME;
    return clean.charAt(0).toUpperCase();
  }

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
      "button#sidebar-account-footer-button.agy-button:focus:not(:focus-visible){outline:none !important;box-shadow:none !important;}" +
      "button#sidebar-account-footer-button.agy-button:focus-visible{outline:1px solid rgba(255,255,255,0.18) !important;outline-offset:-1px !important;box-shadow:none !important;}" +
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
      "button#sidebar-account-footer-button .agy-sidebar-profile-chevron svg{" +
      "width:12px;height:12px;display:block;" +
      "}" +
      "button#sidebar-account-footer-button[aria-expanded='true'] .agy-sidebar-profile-chevron{" +
      "transform:rotate(180deg);opacity:1;" +
      "}" +
      /* Verbatim #agy-account-menu compact Material 3 popover (live.css:244-275,553-557,4275-4290,5873-5995) */
      "@keyframes csg-acct-menu-in{from{opacity:0;transform:translate3d(0,8px,0) scaleY(0.95);}to{opacity:1;transform:none;}}" +
      "@keyframes csg-acct-sub-in{from{opacity:0;transform:translate3d(-8px,0,0) scaleX(0.95);}to{opacity:1;transform:none;}}" +
      "@keyframes csg-acct-sub-in-left{from{opacity:0;transform:translate3d(8px,0,0) scaleX(0.95);}to{opacity:1;transform:none;}}" +
      "#agy-account-menu{" +
      "position:fixed;z-index:2147483000;min-width:248px;max-width:290px;width:max-content;" +
      "max-height:calc(100vh - 24px);overflow:visible;padding:6px;gap:normal;border-radius:12px;" +
      "background:var(--card,var(--agy-theme-card,var(--agy-theme-surface,#0e0e11)));" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "border:1px solid rgba(255,255,255,0.14);" +
      "box-shadow:0 12px 32px rgba(0,0,0,0.36);" +
      "font-family:var(--font-sans,'Google Sans Flex','Google Sans',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif);" +
      "font-size:14px;font-weight:350;line-height:1.35;-webkit-font-smoothing:antialiased;" +
      "user-select:none;contain:layout style;box-sizing:border-box;" +
      "transform-origin:bottom left;" +
      "}" +
      "#agy-account-menu:not([hidden]){animation:csg-acct-menu-in 160ms cubic-bezier(0.34,1.35,0.64,1) both;}" +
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
      "line-height:1.25;text-align:left;cursor:pointer;box-sizing:border-box;transition:background-color 120ms ease,color 120ms ease;" +
      "}" +
      "#agy-account-menu .agy-menu-item:hover,#agy-account-menu .agy-menu-item[aria-expanded='true']{" +
      "background:var(--agy-theme-hover-bg,color-mix(in srgb,var(--agy-theme-fg,#ffffff) 10%,transparent));" +
      "color:var(--agy-theme-hover-fg,var(--agy-theme-fg,var(--foreground,#f3f4f6)));" +
      "}" +
      "#agy-account-menu .agy-menu-item:active{" +
      "background:color-mix(in srgb,var(--agy-theme-fg,#ffffff) 14%,transparent);" +
      "}" +
      "#agy-account-menu .agy-menu-item:focus:not(:focus-visible){outline:none !important;box-shadow:none !important;}" +
      "#agy-account-menu .agy-menu-item:focus-visible{outline:1px solid rgba(255,255,255,0.18) !important;outline-offset:-1px !important;box-shadow:none !important;}" +
      "#agy-account-menu .agy-menu-item-left{display:inline-flex;align-items:center;gap:8px;min-width:0;}" +
      "#agy-account-menu .agy-menu-check{display:inline-flex;align-items:center;justify-content:center;width:14px;flex:0 0 14px;font-size:12px;font-weight:700;color:var(--agy-theme-accent,var(--primary,#8ab4f8));line-height:1;opacity:0.95;}" +
      "#agy-account-menu .agy-menu-item-right{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;color:var(--agy-theme-fg-muted,rgba(243,244,246,0.7));font-size:11.5px;}" +
      "#agy-account-menu .agy-menu-item-chev{display:inline-flex;font-size:14px;line-height:1;opacity:0.7;transition:transform 140ms ease,opacity 120ms ease;}" +
      "#agy-account-menu .agy-menu-submenu{" +
      "position:absolute;top:-6px;left:calc(100% + 11px);min-width:216px;max-width:calc(100vw - 24px);" +
      "overflow-y:auto;padding:6px;border-radius:12px;box-sizing:border-box;" +
      "background:var(--popover,var(--agy-theme-card,var(--card,#0e0e11)));" +
      "backdrop-filter:none;-webkit-backdrop-filter:none;" +
      "color:var(--agy-theme-fg,var(--foreground,#f3f4f6));" +
      "border:1px solid rgba(255,255,255,0.14);" +
      "box-shadow:0 12px 32px rgba(0,0,0,0.36);" +
      "display:none;flex-direction:column;gap:2px;z-index:2147483010;" +
      "transform-origin:left center;" +
      "}" +
      "#agy-account-menu .agy-menu-item-wrap > .agy-menu-submenu:empty,#agy-account-menu .agy-menu-item-wrap:hover > .agy-menu-submenu:empty{display:none;}" +
      "#agy-account-menu .agy-menu-submenu::before{content:'';position:absolute;top:-12px;bottom:-12px;width:22px;left:-18px;}" +
      "#agy-account-menu .agy-menu-submenu[data-side='left']{left:auto;right:calc(100% + 11px);transform-origin:right center;}" +
      "#agy-account-menu .agy-menu-submenu[data-side='left']::before{left:auto;right:-18px;}" +
      "#agy-account-menu .agy-menu-item-wrap[data-open='1']>.agy-menu-submenu{display:flex;animation:csg-acct-sub-in 160ms cubic-bezier(0.34,1.35,0.64,1) both;}" +
      "#agy-account-menu .agy-menu-item-wrap[data-open='1']>.agy-menu-submenu[data-side='left']{animation:csg-acct-sub-in-left 160ms cubic-bezier(0.34,1.35,0.64,1) both;}" +
      "@media (prefers-reduced-motion:reduce){#agy-account-menu,#agy-account-menu .agy-menu-submenu,#agy-account-menu .agy-menu-item,#agy-account-menu .agy-menu-item-chev,.agy-usage-acct-row,[data-agy-usage-popover='1'],button#sidebar-account-footer-button.agy-button,button#sidebar-account-footer-button .agy-sidebar-profile-chevron,#csg-bridge-device-backdrop,#csg-bridge-device-modal{animation:none !important;transition:none !important;}}" +
      "@keyframes csg-bridge-fade-in{from{opacity:0;}to{opacity:1;}}" +
      "@keyframes csg-bridge-pop-in{from{opacity:0;transform:translate3d(0,10px,0) scale(0.97);}to{opacity:1;transform:none;}}" +
      "#csg-bridge-device-backdrop{position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,0,10,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);animation:csg-bridge-fade-in 140ms ease both;}" +
      "#csg-bridge-device-modal{width:100%;max-width:400px;background:rgba(18,0,16,0.90);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid rgba(214,0,108,0.34);border-radius:14px;padding:24px;color:#ececef;box-shadow:0 24px 64px rgba(0,0,0,0.65),inset 0 1px 0 rgba(255,255,255,0.06);font-family:var(--font-sans,'Google Sans Flex','Google Sans',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif);box-sizing:border-box;animation:csg-bridge-pop-in 160ms cubic-bezier(0.34,1.35,0.64,1) both;}" +
      "#csg-bridge-device-modal .csg-bridge-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;}" +
      "#csg-bridge-device-modal .csg-bridge-title{margin:0;font-size:17px;font-weight:600;letter-spacing:-0.01em;color:#ececef;}" +
      "#csg-bridge-device-modal .csg-bridge-close{width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:#a8a4b0;font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}" +
      "#csg-bridge-device-modal .csg-bridge-close:hover{background:rgba(255,255,255,0.09);color:#ececef;}" +
      "#csg-bridge-device-modal .csg-bridge-sub{margin:0 0 18px;font-size:13px;line-height:1.45;color:#a8a4b0;}" +
      "#csg-bridge-device-modal label{display:block;font-size:12px;font-weight:500;color:#c9c5d2;margin:0 0 6px;}" +
      "#csg-bridge-device-modal input{width:100%;padding:10px 12px;margin:0 0 14px;border-radius:8px;border:1px solid rgba(255,255,255,0.14);background:#05000a;color:#ececef;font-size:14px;font-family:inherit;outline:none;box-sizing:border-box;}" +
      "#csg-bridge-device-modal input[data-testid='bridge-code-input']{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;letter-spacing:0.06em;}" +
      "#csg-bridge-device-modal input:focus{border-color:#d6006c;box-shadow:0 0 0 2px rgba(214,0,108,0.28);}" +
      "#csg-bridge-device-modal .csg-bridge-submit{width:100%;padding:10px 14px;border:0;border-radius:8px;background:#d6006c;color:#ffffff;font-size:14px;font-weight:600;font-family:inherit;cursor:pointer;transition:background-color 120ms ease,opacity 120ms ease;}" +
      "#csg-bridge-device-modal .csg-bridge-submit:hover{background:#ff1a88;}" +
      "#csg-bridge-device-modal .csg-bridge-submit:disabled{opacity:0.6;cursor:default;}" +
      "#csg-bridge-device-modal .csg-bridge-err{margin-top:10px;min-height:18px;font-size:12px;line-height:1.4;color:#ff6b9d;}" +
      "#csg-bridge-device-modal .csg-bridge-ok{color:#6ee7b7;}" +
      "#csg-bridge-device-modal .csg-bridge-scan-toggle{width:100%;margin:0 0 14px;padding:9px 12px;border-radius:8px;border:1px solid rgba(214,0,108,0.45);background:rgba(214,0,108,0.12);color:#ececef;font-size:13px;font-weight:500;font-family:inherit;cursor:pointer;transition:background-color 120ms ease,border-color 120ms ease;}" +
      "#csg-bridge-device-modal .csg-bridge-scan-toggle:hover{background:rgba(214,0,108,0.22);border-color:rgba(255,26,136,0.7);}" +
      "#csg-bridge-device-modal .csg-bridge-scan-toggle[aria-pressed='true']{background:rgba(214,0,108,0.28);border-color:#ff1a88;}" +
      "#csg-bridge-device-modal .csg-bridge-scan-box{margin:0 0 14px;border-radius:10px;overflow:hidden;border:1px solid rgba(214,0,108,0.34);background:#05000a;position:relative;}" +
      "#csg-bridge-device-modal .csg-bridge-scan-video{display:block;width:100%;max-height:220px;object-fit:cover;background:#05000a;}" +
      "#csg-bridge-device-modal .csg-bridge-scan-hint{padding:6px 10px;font-size:11px;color:#a8a4b0;text-align:center;background:rgba(18,0,16,0.92);border-top:1px solid rgba(255,255,255,0.08);}" +
      "#agy-account-menu .agy-menu-submenu.agy-menu-usage-submenu{min-width:340px;width:max-content;max-width:min(560px,calc(100vw - 24px));max-height:min(72vh,520px);padding:8px;}" +
      "#agy-account-menu .agy-menu-usage-loading,[data-agy-usage-popover='1'] .agy-menu-usage-loading{padding:8px 10px;font-size:12px;color:var(--muted-foreground,var(--agy-theme-fg-muted,#87888F));}" +
      ".agy-usage-matrix{display:flex;flex-direction:column;gap:2px;padding:4px 2px 2px;min-width:340px;max-width:min(560px,calc(100vw - 40px));}" +
      ".agy-usage-section-head{display:grid;align-items:center;gap:4px;padding:4px 6px 2px;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--muted-foreground);user-select:none;}" +
      ".agy-usage-section-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}" +
      ".agy-usage-col-label{min-width:52px;text-align:right;white-space:nowrap;}" +
      ".agy-usage-cols-4{grid-template-columns:minmax(110px,1fr) repeat(4,minmax(52px,auto));}" +
      ".agy-usage-cols-3{grid-template-columns:minmax(110px,1fr) repeat(3,minmax(52px,auto));}" +
      ".agy-usage-cols-2{grid-template-columns:minmax(110px,1fr) repeat(2,minmax(52px,auto));}" +
      ".agy-usage-acct-row{display:grid;align-items:center;gap:4px;min-height:26px;padding:3px 6px;border-radius:var(--radius-md,6px);font-size:var(--text-sm,12px);line-height:1.25;color:var(--foreground);transition:background-color 120ms ease;}" +
      ".agy-usage-acct-row:hover{background:color-mix(in oklab,var(--foreground) 5%,transparent);}" +
      ".agy-usage-acct-row[data-excluded='true']{opacity:0.58;}" +
      ".agy-usage-acct-left{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;}" +
      ".agy-usage-acct-icon{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}" +
      ".agy-usage-acct-icon svg{width:14px;height:14px;}" +
      ".agy-usage-acct-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}" +
      ".agy-usage-acct-dot{color:var(--muted-foreground);opacity:0.65;flex-shrink:0;user-select:none;}" +
      ".agy-usage-acct-plan{font-size:var(--text-sm,12px);color:var(--muted-foreground);opacity:0.85;white-space:nowrap;flex-shrink:0;}" +
      ".agy-usage-acct-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:var(--radius-sm,4px);font-size:10px;font-weight:500;line-height:1.2;white-space:nowrap;flex-shrink:0;background:var(--secondary);color:var(--muted-foreground);}" +
      ".agy-usage-acct-tag--plan{color:var(--foreground);opacity:0.85;}" +
      ".agy-usage-cell{display:inline-flex;align-items:center;justify-content:flex-end;min-width:52px;max-width:100%;box-sizing:border-box;gap:4px;white-space:nowrap;font-variant-numeric:tabular-nums;}" +
      ".agy-usage-ring{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}" +
      ".agy-usage-pct{display:inline-block;width:28px;text-align:right;flex-shrink:0;font-size:11px;line-height:1;}" +
      ".agy-usage-pct--label{width:auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:right;line-height:1.2;}" +
      ".agy-usage-ring-green{stroke:var(--color-green-600,#4e7c3d);}" +
      ".agy-usage-ring-yellow{stroke:var(--color-yellow-600,oklch(68.1% 0.162 75.834));}" +
      ".agy-usage-ring-red{stroke:var(--color-red-600,#cb3d3d);}" +
      ".agy-usage-ring-muted{stroke:currentColor;}" +
      "html.light .agy-usage-ring-green,html.agy-theme-light .agy-usage-ring-green{stroke:var(--color-green-500,#63984f);}" +
      "html.light .agy-usage-ring-yellow,html.agy-theme-light .agy-usage-ring-yellow{stroke:var(--color-yellow-500,oklch(79.5% 0.184 86.047));}" +
      "html.light .agy-usage-ring-red,html.agy-theme-light .agy-usage-ring-red{stroke:var(--color-red-500,#de5555);}" +
      ".agy-usage-pct-warn{color:var(--warning,#f3c949);font-weight:500;}" +
      ".agy-usage-pct-muted{color:var(--muted-foreground);}" +
      "[data-agy-usage-popover='1']{position:fixed;z-index:2147482600;width:320px;max-width:calc(100vw - 16px);max-height:calc(100vh - 24px);overflow-y:auto;padding:10px 12px;border-radius:12px;background:var(--popover,var(--agy-theme-card,var(--card,#0e0e11)));backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--agy-theme-fg,var(--foreground,#f3f4f6));border:1px solid rgba(255,255,255,0.08);box-shadow:inset 0 1px 0 rgba(255,255,255,0.08),0 16px 40px rgba(0,0,0,0.42),0 2px 10px rgba(0,0,0,0.24);font-family:var(--font-sans,'Google Sans Flex','Google Sans',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif);font-size:14px;box-sizing:border-box;}" +
      "@keyframes csg-usage-pop-in{from{opacity:0;transform:translate3d(0,-6px,0) scaleY(0.95);}to{opacity:1;transform:none;}}" +
      "div[data-agy-usage-popover='1']:not([hidden]){transform-origin:top right;animation:csg-usage-pop-in 160ms cubic-bezier(0.34,1.35,0.64,1) both;}" +
      "div[data-agy-usage-popover='1'][hidden]{display:none;}";
    document.head.appendChild(style);
  }

  let cachedUsageData = null;
  let cachedUsageAt = 0;
  let inFlightUsagePromise = null;

  function createEmptyUsageLedger(now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    return {
      version: 1,
      window5hStartMs: ts,
      windowWkStartMs: ts,
      requests5h: 0,
      requestsWk: 0,
      requestsTotal: 0,
      tokensIn5h: 0,
      tokensOut5h: 0,
      tokensInWk: 0,
      tokensOutWk: 0,
      tokensInTotal: 0,
      tokensOutTotal: 0,
      byProvider: {},
      byModel: {},
      updatedAt: ts
    };
  }

  function normalizeUsageLedger(raw, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    const base = raw && typeof raw === "object" ? Object.assign(createEmptyUsageLedger(ts), raw) : createEmptyUsageLedger(ts);
    if (!Number.isFinite(base.window5hStartMs) || base.window5hStartMs <= 0 || ts - base.window5hStartMs >= USAGE_WINDOW_5H_MS) {
      base.window5hStartMs = ts;
      base.requests5h = 0;
      base.tokensIn5h = 0;
      base.tokensOut5h = 0;
      if (base.byProvider && typeof base.byProvider === "object") {
        for (const k of Object.keys(base.byProvider)) {
          if (base.byProvider[k] && typeof base.byProvider[k] === "object") {
            base.byProvider[k].requests5h = 0;
            base.byProvider[k].tokensIn5h = 0;
            base.byProvider[k].tokensOut5h = 0;
          }
        }
      }
      if (base.byModel && typeof base.byModel === "object") {
        for (const k of Object.keys(base.byModel)) {
          if (base.byModel[k] && typeof base.byModel[k] === "object") {
            base.byModel[k].requests5h = 0;
            base.byModel[k].tokensIn5h = 0;
            base.byModel[k].tokensOut5h = 0;
          }
        }
      }
    }
    if (!Number.isFinite(base.windowWkStartMs) || base.windowWkStartMs <= 0 || ts - base.windowWkStartMs >= USAGE_WINDOW_WK_MS) {
      base.windowWkStartMs = ts;
      base.requestsWk = 0;
      base.tokensInWk = 0;
      base.tokensOutWk = 0;
      if (base.byProvider && typeof base.byProvider === "object") {
        for (const k of Object.keys(base.byProvider)) {
          if (base.byProvider[k] && typeof base.byProvider[k] === "object") {
            base.byProvider[k].requestsWk = 0;
            base.byProvider[k].tokensInWk = 0;
            base.byProvider[k].tokensOutWk = 0;
          }
        }
      }
      if (base.byModel && typeof base.byModel === "object") {
        for (const k of Object.keys(base.byModel)) {
          if (base.byModel[k] && typeof base.byModel[k] === "object") {
            base.byModel[k].requestsWk = 0;
            base.byModel[k].tokensInWk = 0;
            base.byModel[k].tokensOutWk = 0;
          }
        }
      }
    }
    if (!base.byProvider || typeof base.byProvider !== "object") base.byProvider = {};
    if (!base.byModel || typeof base.byModel !== "object") base.byModel = {};
    return base;
  }

  function readUsageLedger() {
    const now = Date.now();
    try {
      const raw = window.localStorage.getItem(USAGE_LEDGER_KEY);
      if (raw) {
        return normalizeUsageLedger(JSON.parse(raw), now);
      }
    } catch (_e) {}
    return createEmptyUsageLedger(now);
  }

  function writeUsageLedger(ledger) {
    try {
      const json = JSON.stringify(ledger);
      window.localStorage.setItem(USAGE_LEDGER_KEY, json);
      const duskVfs = typeof window !== "undefined" && window.CSGDusk && window.CSGDusk.vfs;
      if (duskVfs && typeof duskVfs.writeFile === "function") {
        Promise.resolve(duskVfs.writeFile("/state/usage_ledger.json", json)).catch(() => {});
      }
    } catch (_e) {}
  }

  function remainingBudgetPct(usedTokens, tokenBudget, usedReqs, reqBudget) {
    const tRatio = tokenBudget > 0 ? Math.max(0, Number(usedTokens) || 0) / tokenBudget : 0;
    const rRatio = reqBudget > 0 ? Math.max(0, Number(usedReqs) || 0) / reqBudget : 0;
    const ratio = Math.max(tRatio, rRatio);
    return Math.max(0, Math.min(100, Math.round((1 - ratio) * 100)));
  }

  function readConfiguredLocalProviders() {
    const out = [];
    const seen = new Set();
    const pushProv = (id, brand, plan, tag, active) => {
      const key = String(id || brand || "").toLowerCase().trim();
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ id: key, brand, plan: plan || "", tag: tag || "", active: active !== false });
    };
    const puter = readCachedPuterAccount();
    if (puter) {
      pushProv("puter", "Puter", puter.planTier || "Puter", "Connected", true);
    }
    try {
      const rawProv = window.localStorage.getItem("csg.providers.v1");
      if (rawProv) {
        const parsed = JSON.parse(rawProv);
        const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.providers) ? parsed.providers : []);
        for (const p of list) {
          if (!p || typeof p !== "object") continue;
          if (p.configured || p.hasKey || p.apiKey || p.enabled === true) {
            const label = String(p.name || p.brand || p.label || p.slug || p.id || "Provider");
            pushProv(p.slug || p.id || label, label, p.plan || "API Key", "Key", p.enabled !== false);
          }
        }
      }
    } catch (_e) {}
    return out;
  }

  function recordUsageEvent(entry) {
    if (!entry || typeof entry !== "object") return readUsageLedger();
    const now = Date.now();
    const ledger = readUsageLedger();
    const reqs = Math.max(0, Number(entry.requests != null ? entry.requests : 1) || 0);
    const tokIn = Math.max(0, Number(entry.inputTokens != null ? entry.inputTokens : (entry.input_tokens != null ? entry.input_tokens : (entry.promptTokens || entry.prompt_tokens || 0))) || 0);
    const tokOut = Math.max(0, Number(entry.outputTokens != null ? entry.outputTokens : (entry.output_tokens != null ? entry.output_tokens : (entry.completionTokens || entry.completion_tokens || 0))) || 0);
    const modelId = String(entry.model || entry.modelId || entry.model_id || "default").trim() || "default";
    const provKey = String(entry.provider || (modelId.toLowerCase().includes("claude") ? "claude" : (modelId.toLowerCase().includes("gpt") ? "chatgpt" : (modelId.toLowerCase().includes("minimax") ? "minimax" : "darkmatter")))).toLowerCase().trim() || "darkmatter";

    ledger.requests5h += reqs;
    ledger.requestsWk += reqs;
    ledger.requestsTotal += reqs;
    ledger.tokensIn5h += tokIn;
    ledger.tokensOut5h += tokOut;
    ledger.tokensInWk += tokIn;
    ledger.tokensOutWk += tokOut;
    ledger.tokensInTotal += tokIn;
    ledger.tokensOutTotal += tokOut;
    ledger.updatedAt = now;

    if (!ledger.byProvider[provKey]) {
      ledger.byProvider[provKey] = {
        requests5h: 0, requestsWk: 0, requestsTotal: 0,
        tokensIn5h: 0, tokensOut5h: 0, tokensInWk: 0, tokensOutWk: 0,
        tokensInTotal: 0, tokensOutTotal: 0
      };
    }
    const pv = ledger.byProvider[provKey];
    pv.requests5h += reqs;
    pv.requestsWk += reqs;
    pv.requestsTotal += reqs;
    pv.tokensIn5h += tokIn;
    pv.tokensOut5h += tokOut;
    pv.tokensInWk += tokIn;
    pv.tokensOutWk += tokOut;
    pv.tokensInTotal += tokIn;
    pv.tokensOutTotal += tokOut;

    if (!ledger.byModel[modelId]) {
      ledger.byModel[modelId] = {
        provider: provKey,
        requests5h: 0, requestsWk: 0, requestsTotal: 0,
        tokensIn5h: 0, tokensOut5h: 0, tokensInWk: 0, tokensOutWk: 0,
        tokensInTotal: 0, tokensOutTotal: 0
      };
    }
    const mv = ledger.byModel[modelId];
    mv.provider = provKey;
    mv.requests5h += reqs;
    mv.requestsWk += reqs;
    mv.requestsTotal += reqs;
    mv.tokensIn5h += tokIn;
    mv.tokensOut5h += tokOut;
    mv.tokensInWk += tokIn;
    mv.tokensOutWk += tokOut;
    mv.tokensInTotal += tokIn;
    mv.tokensOutTotal += tokOut;

    writeUsageLedger(ledger);
    const localPayload = buildLocalUsagePayload(ledger);
    cachedUsageData = localPayload;
    cachedUsageAt = now;
    try {
      window.__CSG_USAGE_CACHE__ = { data: localPayload, at: cachedUsageAt };
      window.dispatchEvent(new CustomEvent("csg:usage-updated", { detail: localPayload }));
    } catch (_e) {}
    return ledger;
  }

  function buildLocalUsagePayload(existingLedger) {
    const now = Date.now();
    const ledger = existingLedger || readUsageLedger();
    const reset5hSec = Math.max(60, Math.floor((ledger.window5hStartMs + USAGE_WINDOW_5H_MS - now) / 1000));
    const resetWkSec = Math.max(60, Math.floor((ledger.windowWkStartMs + USAGE_WINDOW_WK_MS - now) / 1000));
    const reset5hIso = new Date(now + reset5hSec * 1000).toISOString();
    const resetWkIso = new Date(now + resetWkSec * 1000).toISOString();

    const profile = readSavedProfile();
    const puter = readCachedPuterAccount();
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    const ssrAcct = ssr && ssr.authenticated === true && ssr.account ? ssr.account : null;
    const activeLabel = cleanDisplayName(
      (ssrAcct && (ssrAcct.email || ssrAcct.displayName || ssrAcct.name)) ||
      (puter && puter.displayName) ||
      (profile && profile.displayName) ||
      DEFAULT_GUEST_NAME
    ) || DEFAULT_GUEST_NAME;
    const activePlan = (ssrAcct && (ssrAcct.planTier || ssrAcct.plan)) || (puter && puter.planTier) || "";

    let g5hTok = 0;
    let g5hReq = 0;
    let gWkTok = 0;
    let gWkReq = 0;
    let c5hTok = 0;
    let c5hReq = 0;
    let cWkTok = 0;
    let cWkReq = 0;
    for (const [mId, mv] of Object.entries(ledger.byModel || {})) {
      const mLower = mId.toLowerCase();
      const isClaude = mLower.includes("claude") || (mv && mv.provider === "claude");
      const t5 = (Number(mv && mv.tokensIn5h) || 0) + (Number(mv && mv.tokensOut5h) || 0);
      const tW = (Number(mv && mv.tokensInWk) || 0) + (Number(mv && mv.tokensOutWk) || 0);
      const r5 = Number(mv && mv.requests5h) || 0;
      const rW = Number(mv && mv.requestsWk) || 0;
      if (isClaude) {
        c5hTok += t5;
        c5hReq += r5;
        cWkTok += tW;
        cWkReq += rW;
      } else {
        g5hTok += t5;
        g5hReq += r5;
        gWkTok += tW;
        gWkReq += rW;
      }
    }

    const g5hPct = remainingBudgetPct(g5hTok, DEFAULT_5H_TOKEN_BUDGET, g5hReq, DEFAULT_5H_REQ_BUDGET);
    const gWkPct = remainingBudgetPct(gWkTok, DEFAULT_WK_TOKEN_BUDGET, gWkReq, DEFAULT_WK_REQ_BUDGET);
    const c5hPct = remainingBudgetPct(c5hTok, DEFAULT_5H_TOKEN_BUDGET, c5hReq, DEFAULT_5H_REQ_BUDGET);
    const cWkPct = remainingBudgetPct(cWkTok, DEFAULT_WK_TOKEN_BUDGET, cWkReq, DEFAULT_WK_REQ_BUDGET);

    const antigravity = (ssrAcct || ledger.requestsTotal > 0)
      ? [{
          id: "local-session",
          brand: "Gemini",
          label: activeLabel,
          email: (ssrAcct && ssrAcct.email) || activeLabel,
          plan: activePlan,
          active: true,
          g_5h: { remaining_pct: g5hPct, resetTime: reset5hIso, reset_in_seconds: reset5hSec },
          g_wk: { remaining_pct: gWkPct, resetTime: resetWkIso, reset_in_seconds: resetWkSec },
          c_5h: { remaining_pct: c5hPct, resetTime: reset5hIso, reset_in_seconds: reset5hSec },
          c_wk: { remaining_pct: cWkPct, resetTime: resetWkIso, reset_in_seconds: resetWkSec },
          g_5h_reset: reset5hIso,
          g_wk_reset: resetWkIso,
          c_5h_reset: reset5hIso,
          c_wk_reset: resetWkIso
        }]
      : [];

    const providers = [];
    const configured = readConfiguredLocalProviders();
    const provKeys = new Set(configured.map((p) => p.id));
    for (const k of Object.keys(ledger.byProvider || {})) {
      if (k !== "darkmatter" && k !== "gemini" && k !== "claude" && k !== "antigravity") {
        provKeys.add(k);
      }
    }
    for (const p of configured) {
      const stats = ledger.byProvider[p.id] || null;
      const t5 = stats ? (Number(stats.tokensIn5h) || 0) + (Number(stats.tokensOut5h) || 0) : 0;
      const tW = stats ? (Number(stats.tokensInWk) || 0) + (Number(stats.tokensOutWk) || 0) : 0;
      const r5 = stats ? Number(stats.requests5h) || 0 : 0;
      const rW = stats ? Number(stats.requestsWk) || 0 : 0;
      providers.push({
        id: p.id,
        provider: p.id,
        brand: p.brand,
        label: p.brand,
        plan: p.plan,
        tag: p.tag,
        active: p.active,
        five_hour: { remaining_pct: remainingBudgetPct(t5, DEFAULT_5H_TOKEN_BUDGET, r5, DEFAULT_5H_REQ_BUDGET), resetTime: reset5hIso, reset_in_seconds: reset5hSec },
        weekly: { remaining_pct: remainingBudgetPct(tW, DEFAULT_WK_TOKEN_BUDGET, rW, DEFAULT_WK_REQ_BUDGET), resetTime: resetWkIso, reset_in_seconds: resetWkSec },
        five_hour_reset: reset5hIso,
        weekly_reset: resetWkIso
      });
    }
    for (const k of provKeys) {
      if (configured.some((p) => p.id === k)) continue;
      const stats = ledger.byProvider[k];
      if (!stats) continue;
      const label = k.charAt(0).toUpperCase() + k.slice(1);
      const t5 = (Number(stats.tokensIn5h) || 0) + (Number(stats.tokensOut5h) || 0);
      const tW = (Number(stats.tokensInWk) || 0) + (Number(stats.tokensOutWk) || 0);
      providers.push({
        id: k,
        provider: k,
        brand: label,
        label,
        plan: "Session",
        tag: "",
        active: true,
        five_hour: { remaining_pct: remainingBudgetPct(t5, DEFAULT_5H_TOKEN_BUDGET, stats.requests5h, DEFAULT_5H_REQ_BUDGET), resetTime: reset5hIso, reset_in_seconds: reset5hSec },
        weekly: { remaining_pct: remainingBudgetPct(tW, DEFAULT_WK_TOKEN_BUDGET, stats.requestsWk, DEFAULT_WK_REQ_BUDGET), resetTime: resetWkIso, reset_in_seconds: resetWkSec },
        five_hour_reset: reset5hIso,
        weekly_reset: resetWkIso
      });
    }

    const models = Object.entries(ledger.byModel || {}).map(([mId, mv]) => {
      const t5 = (Number(mv && mv.tokensIn5h) || 0) + (Number(mv && mv.tokensOut5h) || 0);
      return {
        id: mId,
        label: mId,
        remaining_pct: remainingBudgetPct(t5, DEFAULT_5H_TOKEN_BUDGET, mv && mv.requests5h, DEFAULT_5H_REQ_BUDGET),
        resetTime: reset5hIso,
        reset_in_seconds: reset5hSec,
        requests: Number(mv && mv.requestsTotal) || 0,
        tokens_in: Number(mv && mv.tokensInTotal) || 0,
        tokens_out: Number(mv && mv.tokensOutTotal) || 0
      };
    });
    return {
      ok: true,
      source: "local-ledger",
      plan: activePlan,
      antigravity,
      providers,
      models,
      requests_total: ledger.requestsTotal,
      requests_5h: ledger.requests5h,
      tokens_in: ledger.tokensInTotal,
      tokens_out: ledger.tokensOutTotal,
      tokens_5h: ledger.tokensIn5h + ledger.tokensOut5h,
      reset_in_seconds: ledger.requestsTotal > 0 ? reset5hSec : 0,
      reset_at_epoch: ledger.requestsTotal > 0 ? Math.floor((now + reset5hSec * 1000) / 1000) : 0
    };
  }

  async function fetchLiveUsage(force) {
    const now = Date.now();
    if (!force && cachedUsageData && (now - cachedUsageAt) < 15000) {
      return cachedUsageData;
    }
    if (!force && inFlightUsagePromise) {
      return inFlightUsagePromise;
    }
    const apiBase = (
      (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      ""
    ).replace(/\/+$/, "");
    const urls = apiBase ? Array.from(new Set([apiBase + "/api/usage", "/api/usage"])) : ["/api/usage"];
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
      const cls = pct < 10
        ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red"
        : pct < 25
          ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow"
          : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green";
      const ring = document.createElement("span");
      ring.className = "agy-usage-ring";
      ring.innerHTML =
        '<svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"/>' +
        '<circle cx="16" cy="16" r="13" fill="none" class="' + cls + '" stroke-width="4" stroke-linecap="butt" stroke-dasharray="' +
        c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 16 16)"/></svg>';
      cell.appendChild(ring);
      const lbl = document.createElement("span");
      lbl.className = pct <= 20 ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn" : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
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

  let _fallbackGeminiUid = 0;
  function buildFallbackGeminiIconSvg() {
    const p = "agy-fb-gem-" + (++_fallbackGeminiUid) + "-";
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo" style="display:block;width:14px;height:14px;">' +
      "<defs>" +
      '<linearGradient id="' + p + 'base" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#EA4335"/><stop offset="35%" stop-color="#FBBC04"/><stop offset="68%" stop-color="#34A853"/><stop offset="100%" stop-color="#4285F4"/></linearGradient>' +
      '<radialGradient id="' + p + 'r" cx="50%" cy="6%" r="46%"><stop offset="0%" stop-color="#EA4335"/><stop offset="45%" stop-color="#EA4335" stop-opacity="0.85"/><stop offset="100%" stop-color="#EA4335" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + p + 'y" cx="6%" cy="50%" r="46%"><stop offset="0%" stop-color="#FBBC04"/><stop offset="45%" stop-color="#FBBC04" stop-opacity="0.85"/><stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + p + 'g" cx="50%" cy="94%" r="46%"><stop offset="0%" stop-color="#34A853"/><stop offset="45%" stop-color="#34A853" stop-opacity="0.85"/><stop offset="100%" stop-color="#34A853" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + p + 'b" cx="94%" cy="50%" r="46%"><stop offset="0%" stop-color="#4285F4"/><stop offset="45%" stop-color="#4285F4" stop-opacity="0.85"/><stop offset="100%" stop-color="#4285F4" stop-opacity="0"/></radialGradient>' +
      "</defs>" +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#' + p + 'base)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#' + p + 'r)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#' + p + 'y)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#' + p + 'g)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#' + p + 'b)"/>' +
      "</svg>"
    );
  }

  function renderUsageCard(hostElOrData, maybeData) {
    const isDomHost = Boolean(hostElOrData && typeof hostElOrData.appendChild === "function");
    const rawData = isDomHost ? maybeData : hostElOrData;
    const data = (rawData && typeof rawData === "object") ? rawData : null;
    if (!data) {
      const hostEl = isDomHost ? hostElOrData : document.createElement("div");
      hostEl.textContent = "";
      const empty = document.createElement("div");
      empty.className = "agy-menu-usage-loading";
      empty.textContent = "Usage unavailable";
      hostEl.appendChild(empty);
      return isDomHost ? hostEl : hostEl.innerHTML;
    }
    if (window.CSGUsagePanel && typeof window.CSGUsagePanel.renderMatrix === "function") {
      return window.CSGUsagePanel.renderMatrix(hostElOrData, data);
    }
    const hostEl = isDomHost ? hostElOrData : document.createElement("div");
    hostEl.textContent = "";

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
        const iconWrap = document.createElement("span");
        iconWrap.className = "agy-usage-acct-icon";
        iconWrap.setAttribute("aria-hidden", "true");
        iconWrap.innerHTML = buildFallbackGeminiIconSvg();
        left.appendChild(iconWrap);
        const name = document.createElement("span");
        name.className = "agy-usage-acct-name";
        name.textContent = String(a.brand || a.email || a.label || "Gemini");
        left.appendChild(name);
        if (a.plan) {
          const dot = document.createElement("span");
          dot.className = "agy-usage-acct-dot";
          dot.setAttribute("aria-hidden", "true");
          dot.textContent = "\u00b7";
          left.appendChild(dot);
          const pl = document.createElement("span");
          pl.className = "agy-usage-acct-plan";
          pl.textContent = String(a.plan);
          left.appendChild(pl);
        }
        if (isSuspended || isDisabled || isPaused) {
          const badge = document.createElement("span");
          badge.className = isSuspended ? "agy-usage-cooldown-badge" : "agy-usage-acct-tag";
          badge.textContent = isSuspended ? "Susp" : (isDisabled ? "Disabled" : "Paused");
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
        const displayName = String(p.brand || p.email || p.label || p.id || "Provider");
        name.textContent = displayName;
        left.appendChild(name);
        const planText = p.plan || "";
        if (planText) {
          const dot = document.createElement("span");
          dot.className = "agy-usage-acct-dot";
          dot.setAttribute("aria-hidden", "true");
          dot.textContent = "\u00b7";
          left.appendChild(dot);
          const pl = document.createElement("span");
          pl.className = "agy-usage-acct-plan";
          pl.textContent = String(planText);
          left.appendChild(pl);
        }
        const badgeText = isSuspended ? "Susp" : (isDisabled ? "Disabled" : (isPaused ? "Paused" : (p.tag ? String(p.tag) : "")));
        if (badgeText) {
          const tag = document.createElement("span");
          tag.className = isSuspended ? "agy-usage-cooldown-badge" : "agy-usage-acct-tag";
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
    } else if (!hostEl.querySelector(".agy-usage-matrix")) {
      hostEl.innerHTML = '<div class="agy-menu-usage-loading">Loading usage...</div>';
    }
    fetchLiveUsage(force).then((data) => {
      if (!hostEl.isConnected) return;
      renderUsageCard(hostEl, data || null);
    });
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:usage-render-request", (ev) => {
      const host = ev && ev.detail ? ev.detail.host : null;
      if (host) hydrateUsageHost(host, Boolean(ev.detail && ev.detail.forceRefresh));
    });
    window.addEventListener("csg:model-usage", (ev) => {
      if (ev && ev.detail) recordUsageEvent(ev.detail);
    });
  }

  /* Verbatim View Usage toggle clock/gauge SVG from /home/dev/.local/share/antigravity-patch/live.js:33775 */
  const LIVE_USAGE_TOGGLE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M8 2a6 6 0 1 1-4.24 1.76"/>' +
    '<path d="M8 5v3.5l2.2 1.3"/>' +
    '</svg>';

  function getUsageToggleButtons() {
    const found = [];
    const add = (el) => {
      if (el && !found.includes(el)) found.push(el);
    };
    add(document.getElementById("agy-sidebar-usage-toggle-btn"));
    for (const el of document.querySelectorAll('[data-testid="titlebar-usage-toggle"]')) add(el);
    add(document.getElementById("titlebar-history-button"));
    return found;
  }

  function syncUsageToggleAria(isOpen) {
    const val = isOpen ? "true" : "false";
    for (const btn of getUsageToggleButtons()) {
      btn.setAttribute("aria-expanded", val);
      btn.setAttribute("aria-pressed", val);
    }
  }

  function ensureUsagePopover() {
    ensureStyles();
    let pop = document.querySelector('[data-agy-usage-popover="1"]');
    if (!pop) {
      pop = document.createElement("div");
      pop.className = "rounded-xl border border-border bg-card surface-glass shadow-md";
      pop.setAttribute("data-agy-usage-popover", "1");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", "Usage");
      pop.hidden = true;
      const host = document.createElement("div");
      host.setAttribute("data-agy-usage-host", "titlebar-clock");
      const loading = document.createElement("div");
      loading.className = "agy-menu-usage-loading";
      loading.textContent = "Loading usage...";
      host.appendChild(loading);
      pop.appendChild(host);
      document.body.appendChild(pop);
    } else if (!pop.isConnected && document.body) {
      document.body.appendChild(pop);
    }
    return pop;
  }

  function isOverviewHostMounted() {
    const ov = document.getElementById("csg-floating-overview-host");
    if (!ov || ov.hidden) return false;
    const cs = typeof getComputedStyle === "function" ? getComputedStyle(ov) : null;
    if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
    const r = ov.getBoundingClientRect();
    return Boolean(r && r.width > 0 && r.height > 0);
  }

  function positionUsagePopover(pop, anchorEl) {
    if (!pop) return;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const margin = 8;
    const popW = 320;
    const anchor = anchorEl && typeof anchorEl.getBoundingClientRect === "function" ? anchorEl : null;
    const ar = anchor ? anchor.getBoundingClientRect() : null;
    if (ar && ar.width > 0 && ar.height > 0) {
      const belowSpace = vh - ar.bottom - margin - 6;
      const aboveSpace = ar.top - margin - 6;
      if (belowSpace >= 140 || belowSpace >= aboveSpace) {
        const topPx = Math.max(margin, Math.round(ar.bottom + 6));
        const rightPx = Math.max(margin, Math.min(vw - popW - margin, Math.round(vw - ar.right)));
        pop.style.top = topPx + "px";
        pop.style.bottom = "auto";
        pop.style.right = rightPx + "px";
        pop.style.left = "auto";
        pop.style.maxHeight = Math.max(140, Math.round(vh - topPx - margin)) + "px";
      } else {
        const bottomPx = Math.max(margin, Math.round(vh - ar.top + 6));
        const leftPx = Math.max(margin, Math.min(vw - popW - margin, Math.round(ar.left)));
        pop.style.top = "auto";
        pop.style.bottom = bottomPx + "px";
        pop.style.left = leftPx + "px";
        pop.style.right = "auto";
        pop.style.maxHeight = Math.max(140, Math.round(aboveSpace)) + "px";
      }
      return;
    }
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
      const belowTop = Math.max(margin, Math.round(ovRect.bottom + 6));
      const belowAvail = vh - belowTop - 12;
      if (belowAvail >= 180) {
        const rightPx = Math.max(margin, Math.round(vw - ovRect.right));
        pop.style.top = belowTop + "px";
        pop.style.bottom = "auto";
        pop.style.right = rightPx + "px";
        pop.style.left = "auto";
        pop.style.maxHeight = Math.round(belowAvail) + "px";
      } else {
        const sideTop = Math.max(margin, Math.round(ovRect.top));
        const sideRight = Math.min(vw - 328, Math.max(margin, Math.round(vw - ovRect.left + 6)));
        pop.style.top = sideTop + "px";
        pop.style.bottom = "auto";
        pop.style.right = Math.max(margin, sideRight) + "px";
        pop.style.left = "auto";
        pop.style.maxHeight = Math.max(160, Math.round(vh - sideTop - 12)) + "px";
      }
      return;
    }
    const mainHome = document.querySelector("main#agy-home");
    const mr = mainHome ? mainHome.getBoundingClientRect() : null;
    if (mr && mr.width > 0 && mr.height > 0) {
      const topPx = Math.max(margin, Math.round(mr.top + 8));
      const rightPx = Math.max(margin, Math.round(vw - mr.right + 8));
      pop.style.top = topPx + "px";
      pop.style.bottom = "auto";
      pop.style.right = rightPx + "px";
      pop.style.left = "auto";
      pop.style.maxHeight = Math.max(160, Math.round(vh - topPx - 12)) + "px";
      return;
    }
    pop.style.top = "48px";
    pop.style.bottom = "auto";
    pop.style.right = "12px";
    pop.style.left = "auto";
    pop.style.maxHeight = Math.max(160, Math.round(vh - 60)) + "px";
  }

  function closeUsagePopover(skipRelease) {
    const livePop = document.querySelector('[data-agy-usage-popover="1"]');
    if (livePop && !livePop.hidden) {
      livePop.hidden = true;
      syncUsageToggleAria(false);
    }
    if (!skipRelease) {
      try {
        if (window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
          window.CSGOverlayCoordinator.release("usage-popover");
        }
      } catch (_e) {}
    }
  }

  let _lastUsageAnchor = null;
  function toggleUsagePopover(anchorEl, forceOpen) {
    const pop = ensureUsagePopover();
    if (anchorEl) _lastUsageAnchor = anchorEl;
    const activeAnchor = anchorEl || _lastUsageAnchor || getUsageToggleButtons()[0] || null;
    if (
      window.CSGOverviewPanel &&
      typeof window.CSGOverviewPanel.toggleUsageSection === "function" &&
      isOverviewHostMounted()
    ) {
      closeUsagePopover();
      const isOpen = forceOpen === true
        ? Boolean(window.CSGOverviewPanel.toggleUsageSection(true))
        : (forceOpen === false
          ? Boolean(window.CSGOverviewPanel.toggleUsageSection(false))
          : Boolean(window.CSGOverviewPanel.toggleUsageSection()));
      syncUsageToggleAria(isOpen);
      if (window.CSGUsagePanel && typeof window.CSGUsagePanel.refresh === "function") {
        void window.CSGUsagePanel.refresh(false);
      }
      return isOpen;
    }
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : pop.hidden;
    if (willOpen) {
      try {
        if (window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.claim === "function") {
          window.CSGOverlayCoordinator.claim("usage-popover", () => closeUsagePopover(true));
        }
      } catch (_e) {}
      pop.hidden = false;
      syncUsageToggleAria(true);
      positionUsagePopover(pop, activeAnchor);
      const host = pop.querySelector('[data-agy-usage-host="titlebar-clock"]') || pop;
      hydrateUsageHost(host, true);
    } else {
      closeUsagePopover();
    }
    return willOpen;
  }

  function bindTitlebarUsageClock() {
    const buttons = getUsageToggleButtons();
    if (buttons.length === 0) return;
    const pop = ensureUsagePopover();

    for (const clockBtn of buttons) {
      if (clockBtn.dataset.csgUsagePopoverBound === "1") continue;
      clockBtn.dataset.csgUsagePopoverBound = "1";
      if (!clockBtn.getAttribute("aria-label")) {
        clockBtn.setAttribute("aria-label", "Toggle Usage");
      }
      if (!clockBtn.title) {
        clockBtn.title = "Toggle Usage";
      }
      if (clockBtn.id === "titlebar-history-button" || clockBtn.childElementCount === 0) {
        clockBtn.innerHTML = LIVE_USAGE_TOGGLE_SVG;
      }
      clockBtn.addEventListener("click", (ev) => {
        if (ev && ev.__csgUsageHandled) return;
        if (ev) {
          ev.__csgUsageHandled = true;
          ev.preventDefault();
          ev.stopImmediatePropagation();
        }
        if (typeof window.csgToggleUsagePopover === "function") {
          window.csgToggleUsagePopover(clockBtn);
        } else {
          toggleUsagePopover(clockBtn);
        }
      }, true);
    }

    if (document.documentElement.dataset.csgUsageDocBound === "1") return;
    document.documentElement.dataset.csgUsageDocBound = "1";

    window.addEventListener("resize", () => {
      if (!pop.hidden) positionUsagePopover(pop, _lastUsageAnchor || getUsageToggleButtons()[0] || null);
    });

    document.addEventListener("click", (ev) => {
      const livePop = document.querySelector('[data-agy-usage-popover="1"]');
      if (!livePop || livePop.hidden) return;
      const onBtn = getUsageToggleButtons().some((b) => b.contains(ev.target));
      if (!livePop.contains(ev.target) && !onBtn) {
        closeUsagePopover();
      }
    });

    document.addEventListener("keydown", (ev) => {
      const livePop = document.querySelector('[data-agy-usage-popover="1"]');
      if (ev.key === "Escape" && !ev.defaultPrevented && livePop && !livePop.hidden) {
        ev.preventDefault();
        ev.stopPropagation();
        closeUsagePopover();
      }
    });

    window.addEventListener("csg:close-all-popovers", (ev) => {
      const except = ev && ev.detail ? ev.detail.except : null;
      if (except !== "usage-popover") closeUsagePopover(true);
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
    let puterAccount = readCachedPuterAccount();

    let savedId = null;
    try { savedId = window.localStorage.getItem(STORAGE_KEY); } catch (_e) {}
    if (savedId && accounts.some((a) => a.id === savedId)) {
      for (const a of accounts) {
        a.role = a.id === savedId ? "primary" : "rotation";
      }
    }

    function getActive() {
      const profile = readSavedProfile();
      const localDisplayName = (profile && cleanDisplayName(profile.displayName)) || DEFAULT_GUEST_NAME;
      const localTierLabel = (profile && cleanDisplayName(profile.tierLabel)) || DEFAULT_GUEST_TIER;
      const localAvatarSrc = (profile && sanitizeAvatarSrc(profile.avatarSrc)) || DEFAULT_AVATAR_SRC;
      const storePrimary = accounts.find((a) => a.role === "primary") || accounts[0] || null;
      if (storePrimary) {
        const realTier =
          extractRealPlanTier(storePrimary.shortTier) ||
          extractRealPlanTier(storePrimary.planTier) ||
          extractRealPlanTier(storePrimary.planKey);
        const resolvedTier = realTier || localTierLabel;
        return Object.assign({}, storePrimary, {
          displayName: localDisplayName,
          shortTier: resolvedTier,
          planKey: realTier ? realTier.toLowerCase().replace(/\s+/g, "-") : "guest",
          avatarSrc: localAvatarSrc
        });
      }
      if (puterAccount) {
        const realTier =
          extractRealPlanTier(puterAccount.shortTier) ||
          extractRealPlanTier(puterAccount.planTier);
        const resolvedTier = realTier || localTierLabel;
        return Object.assign({}, puterAccount, {
          displayName: localDisplayName,
          shortTier: resolvedTier,
          planKey: realTier ? realTier.toLowerCase().replace(/\s+/g, "-") : "guest",
          avatarSrc: localAvatarSrc
        });
      }
      return Object.assign({}, makeGuestAccount(profile), {
        displayName: localDisplayName,
        shortTier: localTierLabel,
        planKey: "guest",
        avatarSrc: localAvatarSrc
      });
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

    function syncAvatarElement(displayName, avatarSrc) {
      const safeSrc = sanitizeAvatarSrc(avatarSrc) || DEFAULT_AVATAR_SRC;
      const initial = getMonogramInitial(displayName);
      const avatarHost = trigger.querySelector("#sidebar-account-avatar");
      if (avatarHost && avatarHost.tagName && avatarHost.tagName.toLowerCase() !== "img") {
        if (safeSrc) {
          let img = avatarHost.querySelector("img.agy-sidebar-profile-avatar");
          if (!img) {
            avatarHost.textContent = "";
            img = document.createElement("img");
            img.className = "agy-sidebar-profile-avatar h-full w-full rounded-full object-cover";
            img.draggable = false;
            img.referrerPolicy = "no-referrer";
            img.width = 24;
            img.height = 24;
            img.addEventListener("error", () => {
              if (img.getAttribute("src") !== DEFAULT_AVATAR_SRC) {
                img.src = DEFAULT_AVATAR_SRC;
              } else {
                avatarHost.textContent = getMonogramInitial(displayName);
              }
            });
            avatarHost.appendChild(img);
          }
          if (img.getAttribute("src") !== safeSrc) img.src = safeSrc;
          img.alt = displayName;
        } else {
          avatarHost.textContent = initial;
        }
        return;
      }
      const imgEl = trigger.querySelector("img.agy-sidebar-profile-avatar, #sidebar-account-avatar img");
      if (imgEl && safeSrc) {
        imgEl.src = safeSrc;
        imgEl.alt = displayName;
      }
    }

    function syncTriggerUi(active) {
      const resolved = active || getActive();
      const displayName = cleanDisplayName(resolved.displayName) || DEFAULT_GUEST_NAME;
      const shortTier = cleanDisplayName(resolved.shortTier) || DEFAULT_GUEST_TIER;
      const tierText = formatTierSuffix(displayName, shortTier);
      trigger.setAttribute("aria-label", displayName + tierText + " account menu");
      trigger.setAttribute("title", resolved.email ? (displayName + " (" + resolved.email + ")") : (displayName + tierText));
      trigger.dataset.activeAccount = resolved.id || "";
      if (resolved.email) trigger.dataset.accountEmail = resolved.email;
      else delete trigger.dataset.accountEmail;
      if (resolved.provider) trigger.dataset.accountProvider = resolved.provider;
      const nameEl = trigger.querySelector("#sidebar-account-name, .agy-sidebar-profile-name");
      if (nameEl) nameEl.textContent = displayName;
      const tierEl = trigger.querySelector("#sidebar-account-tier, .agy-sidebar-profile-plan");
      if (tierEl) {
        tierEl.textContent = tierText;
        tierEl.hidden = !tierText;
        tierEl.style.display = tierText ? "" : "none";
      }
      syncAvatarElement(displayName, resolved.avatarSrc);
    }

    function refreshAll() {
      const active = getActive();
      syncTriggerUi(active);
      if (!menu.hidden) {
        renderMenu();
        positionMenu();
      }
    }

    async function refreshPuterAccount() {
      try {
        const provider = typeof window !== "undefined" ? window.CSGPuterProvider : null;
        if (!provider || typeof provider.getUser !== "function") return;
        const user = await provider.getUser();
        const next = normalizePuterAccount(user);
        const prevKey = puterAccount ? (puterAccount.id + "|" + puterAccount.displayName + "|" + puterAccount.avatarSrc) : "";
        const nextKey = next ? (next.id + "|" + next.displayName + "|" + next.avatarSrc) : "";
        if (prevKey !== nextKey) {
          puterAccount = next;
          refreshAll();
        }
      } catch (_e) {}
    }

    function mountCustomAccountsSlot() {
      if (!shouldUseCustomAccounts()) {
        delete menu.dataset.abMode;
        return;
      }
      menu.dataset.abMode = "custom";
      try {
        const applier = window.CSGVdomApplier;
        if (!applier || typeof applier.mountSurface !== "function") return;
        let slot = document.getElementById("csg-slot-accounts-vdom");
        if (!slot) {
          slot = document.createElement("div");
          slot.id = "csg-slot-accounts-vdom";
          slot.dataset.owner = "ui-accounts-vdom";
          slot.dataset.abMode = "custom";
          slot.hidden = true;
          document.body.appendChild(slot);
        }
        Promise.resolve(applier.mountSurface(ACCOUNTS_SURFACE_ID, slot, { active: getActive() })).catch(() => {});
      } catch (_e) {}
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
    let submenuOpenTimer = null;
    let submenuOpenTargetKey = null;

    function clearSubmenuTimer() {
      if (submenuCloseTimer) {
        clearTimeout(submenuCloseTimer);
        submenuCloseTimer = null;
      }
    }

    function clearSubmenuOpenTimer(onlyKey) {
      if (onlyKey && submenuOpenTargetKey && submenuOpenTargetKey !== onlyKey) return;
      if (submenuOpenTimer) {
        clearTimeout(submenuOpenTimer);
        submenuOpenTimer = null;
      }
      submenuOpenTargetKey = null;
    }

    function isCompactMobileViewport() {
      const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
      if (vw > 767) return false;
      return Boolean(
        document.getElementById("csg-mobile-topbar") ||
        (document.documentElement && document.documentElement.dataset && document.documentElement.dataset.csgViewport === "mobile")
      );
    }

    function closeMobileDrawerIfOpen() {
      if (!isCompactMobileViewport()) return;
      try {
        const hooks = window.__csgMobileHooks || window.CSGMobileHooks || null;
        if (hooks && typeof hooks.closeSidebar === "function") {
          hooks.closeSidebar();
        } else if (document.body && document.body.dataset.sidebarOpen === "true") {
          document.body.dataset.sidebarOpen = "false";
        }
      } catch (_e) {}
    }

    function positionSubmenu(wrap, sub) {
      if (!wrap || !sub) return;
      if (isCompactMobileViewport()) {
        sub.setAttribute("data-side", "inline");
        sub.style.top = "";
        sub.style.minWidth = "";
        sub.style.maxWidth = "";
        sub.style.maxHeight = "";
        sub.style.overflowY = "";
        positionMenu();
        try {
          if (typeof wrap.scrollIntoView === "function") {
            wrap.scrollIntoView({ block: "nearest", behavior: "auto" });
          }
        } catch (_e) {}
        return;
      }
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const margin = 8;
      const gap = 4;
      const isUsageSub = sub.classList.contains("agy-menu-usage-submenu");
      const baseMinW = isUsageSub ? 340 : 216;
      sub.style.maxHeight = Math.max(120, vh - margin * 2) + "px";
      sub.style.overflowY = "auto";
      sub.style.top = "-6px";
      sub.style.minWidth = "";
      sub.style.maxWidth = "";
      const rect = wrap.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const anchorRight = menuRect.width > 0 ? menuRect.right : rect.right;
      const anchorLeft = menuRect.width > 0 ? menuRect.left : rect.left;
      const rightSpace = Math.max(0, vw - anchorRight - gap - margin);
      const leftSpace = Math.max(0, anchorLeft - gap - margin);
      const flyW = Math.max(baseMinW, Math.round(sub.offsetWidth || sub.getBoundingClientRect().width || baseMinW));
      const side = (rightSpace < flyW && leftSpace > rightSpace) ? "left" : "right";
      sub.setAttribute("data-side", side);
      const rawAvailW = Math.round(side === "left" ? leftSpace : rightSpace);
      const availW = Math.max(120, rawAvailW);
      sub.style.maxWidth = availW + "px";
      sub.style.minWidth = Math.min(baseMinW, availW) + "px";
      const flyH = Math.round(sub.offsetHeight || sub.getBoundingClientRect().height || 0);
      const desiredTop = rect.top - 6;
      const maxTop = Math.max(margin, vh - flyH - margin);
      const clampedTop = Math.max(margin, Math.min(desiredTop, maxTop));
      sub.style.top = Math.round(clampedTop - rect.top) + "px";
      if (menuResizeObserver) {
        try { menuResizeObserver.observe(sub); } catch (_e) {}
      }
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

      let lastAutoOpenAt = 0;
      const openThisSub = () => {
        clearSubmenuTimer();
        clearSubmenuOpenTimer();
        closeOthers();
        const wasOpen = wrap.dataset.open === "1";
        openSubmenuKey = key;
        wrap.dataset.open = "1";
        btn.setAttribute("aria-expanded", "true");
        if (!wasOpen) lastAutoOpenAt = Date.now();
        positionSubmenu(wrap, sub);
        if (!wasOpen && (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
          sub.style.animation = "none";
          void sub.offsetWidth;
          sub.style.animation = "";
        }
        if (typeof onOpen === "function") onOpen(sub);
      };

      const scheduleOpenThisSub = () => {
        clearSubmenuTimer();
        clearSubmenuOpenTimer();
        if (openSubmenuKey && openSubmenuKey !== key) {
          submenuOpenTargetKey = key;
          submenuOpenTimer = setTimeout(() => {
            submenuOpenTimer = null;
            submenuOpenTargetKey = null;
            openThisSub();
          }, SUBMENU_OPEN_INTENT_MS);
          return;
        }
        openThisSub();
      };

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearSubmenuTimer();
        clearSubmenuOpenTimer();
        const isMobile = isCompactMobileViewport();
        if (typeof onTriggerClick === "function" && onTriggerClick() === true) {
          return;
        }
        const isOpen = wrap.dataset.open === "1";
        if (!isMobile && isOpen && (Date.now() - lastAutoOpenAt < 1000 || (typeof wrap.matches === "function" && wrap.matches(":hover")))) {
          positionSubmenu(wrap, sub);
          return;
        }
        closeOthers();
        openSubmenuKey = isOpen ? null : key;
        wrap.dataset.open = isOpen ? "0" : "1";
        btn.setAttribute("aria-expanded", isOpen ? "false" : "true");
        if (!isOpen) {
          positionSubmenu(wrap, sub);
          if (!isMobile && (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
            sub.style.animation = "none";
            void sub.offsetWidth;
            sub.style.animation = "";
          }
          if (typeof onOpen === "function") onOpen(sub);
        } else if (isMobile) {
          positionMenu();
        }
      });

      wrap.addEventListener("mouseenter", () => {
        if (isCompactMobileViewport()) return;
        scheduleOpenThisSub();
      });
      wrap.addEventListener("focusin", () => {
        if (isCompactMobileViewport()) return;
        openThisSub();
      });
      sub.addEventListener("mouseenter", () => {
        if (isCompactMobileViewport()) return;
        openThisSub();
      });
      wrap.addEventListener("mouseleave", () => {
        if (isCompactMobileViewport()) return;
        clearSubmenuOpenTimer(key);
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
        }, SUBMENU_CLOSE_GRACE_MS);
      });

      wrap.appendChild(btn);
      wrap.appendChild(sub);
      return wrap;
    }

    function renderMenu() {
      const active = getActive();
      const planKey = (active && (active.planKey || String(active.shortTier || "").toLowerCase())) || "guest";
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

      /* Verbatim compact header: .agy-menu-compact-head with inline edit toggle for Display Name & Badge */
      const head = document.createElement("div");
      head.className = "agy-menu-compact-head";
      head.style.justifyContent = "space-between";
      const headLeft = document.createElement("div");
      headLeft.style.cssText = "display:flex;align-items:baseline;gap:6px;min-width:0;flex:1 1 auto;";
      const headName = cleanDisplayName(active && active.displayName) || DEFAULT_GUEST_NAME;
      const headTier = cleanDisplayName(active && active.shortTier) || DEFAULT_GUEST_TIER;
      const headTierSuffix = formatTierSuffix(headName, headTier);
      const titleEl = document.createElement("span");
      titleEl.className = "agy-menu-title";
      titleEl.textContent = headName;
      const planEl = document.createElement("span");
      planEl.className = "agy-menu-plan";
      planEl.setAttribute("data-plan", planKey);
      planEl.textContent = headTierSuffix;
      planEl.hidden = !headTierSuffix;
      headLeft.appendChild(titleEl);
      if (headTierSuffix) headLeft.appendChild(planEl);
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.setAttribute("aria-label", "Edit profile label");
      editBtn.setAttribute("title", "Edit name and badge");
      editBtn.dataset.testid = "profile-edit-toggle";
      editBtn.style.cssText = "border:0;background:transparent;color:var(--muted-foreground);cursor:pointer;padding:2px 4px;border-radius:6px;display:inline-flex;align-items:center;flex-shrink:0;";
      editBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/></svg>';
      head.appendChild(headLeft);
      head.appendChild(editBtn);
      menu.appendChild(head);

      const editForm = document.createElement("form");
      editForm.dataset.testid = "profile-inline-editor";
      editForm.hidden = true;
      editForm.style.cssText = "display:none;flex-direction:column;gap:6px;padding:4px 8px 8px;";
      const nameInp = document.createElement("input");
      nameInp.type = "text";
      nameInp.setAttribute("aria-label", "Display Name");
      nameInp.placeholder = DEFAULT_GUEST_NAME;
      nameInp.value = cleanDisplayName(active && active.displayName) || DEFAULT_GUEST_NAME;
      nameInp.style.cssText = "width:100%;height:28px;padding:0 8px;border-radius:6px;border:1px solid var(--border,rgba(255,255,255,0.14));background:var(--input,var(--agy-theme-input-bg,rgba(0,0,0,0.3)));color:var(--foreground);font-size:12px;box-sizing:border-box;outline:none;";
      const tierInp = document.createElement("input");
      tierInp.type = "text";
      tierInp.setAttribute("aria-label", "Badge Label");
      tierInp.placeholder = DEFAULT_GUEST_TIER;
      const savedProfNow = readSavedProfile();
      tierInp.value = (savedProfNow && savedProfNow.tierLabel) || DEFAULT_GUEST_TIER;
      tierInp.style.cssText = nameInp.style.cssText;
      const btnRow = document.createElement("div");
      btnRow.style.cssText = "display:flex;justify-content:flex-end;gap:6px;";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = "Cancel";
      cancelBtn.style.cssText = "height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--border,rgba(255,255,255,0.14));background:transparent;color:var(--muted-foreground);font-size:11px;cursor:pointer;";
      const saveBtn = document.createElement("button");
      saveBtn.type = "submit";
      saveBtn.textContent = "Save";
      saveBtn.style.cssText = "height:24px;padding:0 10px;border-radius:6px;border:0;background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);font-size:11px;font-weight:500;cursor:pointer;";
      btnRow.appendChild(cancelBtn);
      btnRow.appendChild(saveBtn);
      editForm.appendChild(nameInp);
      editForm.appendChild(tierInp);
      editForm.appendChild(btnRow);
      editBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const show = editForm.hidden;
        editForm.hidden = !show;
        editForm.style.display = show ? "flex" : "none";
        if (show) {
          nameInp.focus();
          nameInp.select();
        }
      });
      cancelBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        editForm.hidden = true;
        editForm.style.display = "none";
      });
      editForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        saveLocalProfilePatch({
          displayName: cleanDisplayName(nameInp.value) || DEFAULT_GUEST_NAME,
          tierLabel: cleanDisplayName(tierInp.value) || DEFAULT_GUEST_TIER
        });
        editForm.hidden = true;
        editForm.style.display = "none";
        refreshAll();
      });
      menu.appendChild(editForm);

      const div1 = document.createElement("div");
      div1.className = "agy-m3-divider";
      div1.setAttribute("role", "separator");
      menu.appendChild(div1);

      /* Group 1: Accounts, View Usage, Multi-Monitor, Tabs & Sidebar */
      const list1 = document.createElement("div");
      list1.className = "agy-menu-compact-list";

      list1.appendChild(makeSimpleRow("Accounts", () => {
        closeMenu();
        closeMobileDrawerIfOpen();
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
        (sub) => {
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.viewUsage, J2W_EV_CLICK, { action: "view_usage_submenu" });
          if (usageHost) {
            hydrateUsageHost(usageHost, false);
            const wrap = sub && sub.closest ? sub.closest(".agy-menu-item-wrap") : null;
            if (wrap) {
              requestAnimationFrame(() => positionSubmenu(wrap, sub));
            }
          }
        },
        () => {
          if (isCompactMobileViewport()) {
            return false;
          }
          dispatchProfileJs2Wasm(J2W_PROFILE_NODE.viewUsage, J2W_EV_CLICK, { action: "view_usage" });
          closeMenu();
          if (typeof window.csgToggleUsagePopover === "function") {
            window.csgToggleUsagePopover(trigger, true);
          } else {
            toggleUsagePopover(trigger, true);
          }
          return true;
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
            closeMobileDrawerIfOpen();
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
              scheduleReposition();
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
                scheduleReposition();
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
              scheduleReposition();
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
                scheduleReposition();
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
        closeMobileDrawerIfOpen();
        openSettingsTab("appearance");
      }));

      const settingsBtn = makeSimpleRow("Settings", () => {
        dispatchProfileJs2Wasm(J2W_PROFILE_NODE.settings, J2W_EV_CLICK, { action: "settings" });
        closeMenu();
        closeMobileDrawerIfOpen();
        openSettingsTab("general");
      }, "account-menu-settings-button");
      settingsBtn.setAttribute("data-testid", "account-menu-settings-button");
      list2.appendChild(settingsBtn);

      list2.appendChild(makeSimpleRow("SSH / Remote", () => {
        closeMenu();
        closeMobileDrawerIfOpen();
        if (typeof window.csgOpenRemoteHub === "function") {
          window.csgOpenRemoteHub();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-remote-panel", { detail: { source: "account-menu" } }));
          openSettingsTab("environments");
        }
      }));

      const syncBtn = makeSimpleRow("Sync", () => {
        closeMenu();
        closeMobileDrawerIfOpen();
        if (isNonLoopbackUnauth(active)) {
          openBridgeDeviceModal();
          return;
        }
        openQrSyncSafe("account-menu");
      }, "account-menu-sync-button");
      syncBtn.setAttribute("data-testid", "account-menu-sync-button");
      list2.appendChild(syncBtn);

      if (isNonLoopbackUnauth(active)) {
        const bridgeBtn = makeSimpleRow("Bridge Device (QR / Code)", () => {
          closeMenu();
          closeMobileDrawerIfOpen();
          openBridgeDeviceModal();
        }, "account-menu-bridge-device-button");
        bridgeBtn.setAttribute("data-testid", "account-menu-bridge-device-button");
        list2.appendChild(bridgeBtn);
      }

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

    let lastValidTriggerRect = null;
    function positionMenu() {
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const margin = 8;
      const isMobile = isCompactMobileViewport();
      const rect = trigger.getBoundingClientRect();
      const triggerVisible = rect.width > 0 && rect.height > 0 && rect.left >= -20 && rect.right <= vw + 20;
      if (triggerVisible) {
        lastValidTriggerRect = {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height
        };
      }
      const anchorRect = triggerVisible
        ? rect
        : (lastValidTriggerRect || { left: margin, right: margin + 240, top: vh - 46, bottom: vh - 8, width: 240, height: 38 });
      const hasAnchor = triggerVisible || Boolean(lastValidTriggerRect);
      const menuW = Math.min(
        vw - margin * 2,
        Math.max(isMobile ? 220 : 248, Math.round(menu.offsetWidth || menu.getBoundingClientRect().width || 248))
      );
      const menuH = Math.round(menu.offsetHeight || menu.getBoundingClientRect().height || 364);
      let left = hasAnchor ? Math.round(anchorRect.left) : margin;
      if (left + menuW > vw - margin) {
        left = hasAnchor ? Math.round(anchorRect.right - menuW) : margin;
      }
      left = Math.max(margin, Math.min(left, Math.max(margin, vw - menuW - margin)));

      if (isMobile) {
        const topbarEl = document.getElementById("csg-mobile-topbar");
        const topbarH = topbarEl ? Math.round(topbarEl.getBoundingClientRect().height || 48) : 48;
        const dockEl = document.getElementById("csg-mobile-dock");
        const dockH = dockEl ? Math.round(dockEl.getBoundingClientRect().height || 56) : 56;
        const topMin = topbarH + margin;
        const bottomGap = triggerVisible
          ? Math.max(margin, Math.round(vh - rect.top + 6))
          : (dockH + margin);
        const availH = Math.max(180, vh - topMin - bottomGap);
        menu.style.position = "fixed";
        menu.style.left = left + "px";
        menu.style.top = "auto";
        menu.style.bottom = bottomGap + "px";
        menu.style.maxHeight = availH + "px";
        menu.style.overflowY = "auto";
        const subs = menu.querySelectorAll(".agy-menu-submenu");
        for (const s of subs) {
          s.setAttribute("data-side", "inline");
          s.style.top = "";
          s.style.minWidth = "";
          s.style.maxWidth = "";
          s.style.maxHeight = "";
          s.style.overflowY = "";
        }
        return;
      }

      const desiredBottom = Math.max(margin, Math.round(vh - anchorRect.top + 6));
      const maxTop = Math.max(margin, vh - menuH - margin);
      const top = Math.max(margin, Math.min(Math.round(anchorRect.top - menuH - 6), maxTop));
      menu.style.position = "fixed";
      menu.style.left = left + "px";
      if (anchorRect.top - menuH - 6 >= margin) {
        menu.style.top = "auto";
        menu.style.bottom = desiredBottom + "px";
      } else {
        menu.style.top = top + "px";
        menu.style.bottom = "auto";
      }
      menu.style.maxHeight = "calc(100vh - 16px)";
      const openWraps = menu.querySelectorAll('.agy-menu-item-wrap[data-open="1"]');
      menu.style.overflowY = (openWraps.length === 0 && !openSubmenuKey && menu.scrollHeight > vh - margin * 2) ? "auto" : "visible";
      const subSide = (left + menuW + 346 > vw - margin && left >= 220) ? "left" : "right";
      const subs = menu.querySelectorAll(".agy-menu-submenu");
      for (const s of subs) {
        s.setAttribute("data-side", subSide);
      }
      for (const activeWrap of openWraps) {
        const activeSub = activeWrap.querySelector(".agy-menu-submenu");
        if (activeSub) positionSubmenu(activeWrap, activeSub);
      }
    }

    let menuResizeObserver = null;
    let menuPositionRaf = 0;
    const scheduleReposition = () => {
      if (menu.hidden || menuPositionRaf) return;
      if (typeof requestAnimationFrame === "function") {
        menuPositionRaf = requestAnimationFrame(() => {
          menuPositionRaf = 0;
          if (!menu.hidden) positionMenu();
        });
      } else {
        positionMenu();
      }
    };
    const reclampOnViewportChange = () => {
      if (!menu.hidden) scheduleReposition();
    };
    window.addEventListener("resize", reclampOnViewportChange, { passive: true });
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
      window.visualViewport.addEventListener("resize", reclampOnViewportChange, { passive: true });
    }
    window.addEventListener("scroll", reclampOnViewportChange, { capture: true, passive: true });

    function getTopLevelItems() {
      return Array.from(
        menu.querySelectorAll(
          ":scope > .agy-menu-compact-list > button.agy-menu-item, :scope > .agy-menu-compact-list > .agy-menu-item-wrap > button.agy-menu-item"
        )
      );
    }

    function openMenu(openOpts) {
      dispatchProfileJs2Wasm(J2W_PROFILE_NODE.open, J2W_EV_CLICK, { action: "open" });
      try {
        if (window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.claim === "function") {
          window.CSGOverlayCoordinator.claim("profile-dropdown", () => closeMenu(true));
        }
      } catch (_e) {}
      for (const existing of document.querySelectorAll("#agy-account-menu")) {
        if (existing !== menu && existing.dataset.owner !== "ui-accounts") {
          existing.remove();
        }
      }
      if (!menu.isConnected && document.body) {
        document.body.appendChild(menu);
      }
      mountCustomAccountsSlot();
      if (!puterAccount) void refreshPuterAccount();
      renderMenu();
      menu.hidden = false;
      positionMenu();
      if (typeof ResizeObserver === "function") {
        if (menuResizeObserver) menuResizeObserver.disconnect();
        menuResizeObserver = new ResizeObserver(scheduleReposition);
        try { menuResizeObserver.observe(menu); } catch (_e) {}
        try { menuResizeObserver.observe(trigger); } catch (_e) {}
      }
      trigger.setAttribute("aria-expanded", "true");
      const usageHost = menu.querySelector('[data-agy-usage-host="sidebar-menu"]');
      if (usageHost) hydrateUsageHost(usageHost, false);
      if (openOpts && openOpts.focusFirst) {
        const topItems = getTopLevelItems();
        if (topItems.length > 0 && typeof topItems[0].focus === "function") {
          topItems[0].focus();
        }
      }
    }

    function closeMenu(skipRelease) {
      clearSubmenuTimer();
      clearSubmenuOpenTimer();
      if (menuResizeObserver) {
        menuResizeObserver.disconnect();
        menuResizeObserver = null;
      }
      if (menuPositionRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(menuPositionRaf);
        menuPositionRaf = 0;
      }
      openSubmenuKey = null;
      for (const wrap of menu.querySelectorAll('.agy-menu-item-wrap[data-open="1"]')) {
        wrap.dataset.open = "0";
        const wb = wrap.querySelector(":scope > button.agy-menu-item");
        if (wb) wb.setAttribute("aria-expanded", "false");
      }
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (!skipRelease) {
        try {
          if (window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
            window.CSGOverlayCoordinator.release("profile-dropdown");
          }
        } catch (_e) {}
      }
    }

    function toggleMenu() {
      if (menu.hidden || !menu.isConnected) {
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
        const openWrap = menu.querySelector('.agy-menu-item-wrap[data-open="1"]');
        if (openWrap) {
          openWrap.dataset.open = "0";
          const parentBtn = openWrap.querySelector(":scope > button.agy-menu-item");
          if (parentBtn) {
            parentBtn.setAttribute("aria-expanded", "false");
            if (typeof parentBtn.focus === "function") parentBtn.focus();
          }
          openSubmenuKey = null;
          if (isCompactMobileViewport()) positionMenu();
          return;
        }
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
      if (ev.key === "Escape" && !ev.defaultPrevented && !menu.hidden) {
        ev.preventDefault();
        ev.stopPropagation();
        const openWrap = menu.querySelector('.agy-menu-item-wrap[data-open="1"]');
        if (openWrap) {
          openWrap.dataset.open = "0";
          const parentBtn = openWrap.querySelector(":scope > button.agy-menu-item");
          if (parentBtn) {
            parentBtn.setAttribute("aria-expanded", "false");
            if (typeof parentBtn.focus === "function") parentBtn.focus();
          }
          openSubmenuKey = null;
          if (isCompactMobileViewport()) positionMenu();
          return;
        }
        closeMenu();
        trigger.focus();
        return;
      }
      if (!menu.hidden && !ev.defaultPrevented && document.activeElement === trigger) {
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp" || ev.key === "Home" || ev.key === "End") {
          const topItems = getTopLevelItems();
          if (topItems.length > 0) {
            ev.preventDefault();
            ev.stopPropagation();
            const target = (ev.key === "ArrowUp" || ev.key === "End") ? topItems[topItems.length - 1] : topItems[0];
            if (target && typeof target.focus === "function") target.focus();
          }
        }
      }
    }, true);

    window.addEventListener("csg:accounts-changed", (ev) => {
      const detail = ev && ev.detail ? ev.detail : null;
      if (detail && detail.provider === "puter") {
        if (detail.action === "signOut" || !detail.account) {
          puterAccount = null;
        } else {
          puterAccount = normalizePuterAccount(detail.account);
        }
        refreshAll();
        return;
      }
      refreshAll();
      void refreshPuterAccount();
    });

    window.addEventListener("csg:profile-updated", () => {
      refreshAll();
    });

    window.addEventListener("csg:usage-updated", () => {
      if (menu.hidden || openSubmenuKey !== "View Usage") return;
      const wrap = menu.querySelector('.agy-menu-item-wrap[data-submenu-key="View Usage"]');
      const sub = wrap ? wrap.querySelector(".agy-menu-submenu") : null;
      if (wrap && sub) requestAnimationFrame(() => positionSubmenu(wrap, sub));
    });

    window.addEventListener("csg:close-all-popovers", (ev) => {
      const except = ev && ev.detail ? ev.detail.except : null;
      if (except !== "profile-dropdown") closeMenu(true);
      if (except !== "usage-popover") closeUsagePopover(true);
    });

    window.addEventListener("storage", (ev) => {
      if (!ev || !ev.key) return;
      if (ev.key === PROFILE_STORAGE_KEY || ev.key === PUTER_STORAGE_KEY || ev.key === STORAGE_KEY) {
        if (ev.key === PUTER_STORAGE_KEY) puterAccount = readCachedPuterAccount();
        refreshAll();
      }
    });

    syncTriggerUi(getActive());
    void refreshPuterAccount();

    const api = {
      open: openMenu,
      close: closeMenu,
      toggle: toggleMenu,
      toggleUsage: toggleUsagePopover,
      refresh: refreshAll,
      selectAccount,
      getActive,
      getAccounts: () => accounts.slice(),
      surfaceId: ACCOUNTS_SURFACE_ID,
      shouldUseCustom: shouldUseCustomAccounts,
      menuEl: menu
    };
    trigger._csgProfileDropdownApi = api;
    window.CSGProfileDropdown = {
      open: openMenu,
      close: closeMenu,
      toggle: toggleMenu,
      toggleUsage: toggleUsagePopover,
      refresh: refreshAll,
      getActive,
      surfaceId: ACCOUNTS_SURFACE_ID,
      shouldUseCustom: shouldUseCustomAccounts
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

  let ownerAuthKnown = null;
  let ownerAuthProbeStarted = false;

  function probeOwnerAuthStatus() {
    if (!isNonLoopbackHost() || ownerAuthProbeStarted) return;
    ownerAuthProbeStarted = true;
    try {
      fetch("/api/auth/owner-status", { credentials: "include", cache: "no-store" })
        .then((res) => (res && res.ok ? res.json().catch(() => null) : null))
        .then((data) => {
          if (data && typeof data.authenticated === "boolean") {
            ownerAuthKnown = data.authenticated;
          }
        })
        .catch(() => {});
    } catch (_e) {}
  }

  function isNonLoopbackUnauth(active) {
    if (!isNonLoopbackHost()) return false;
    if (ownerAuthKnown === true) return false;
    if (ownerAuthKnown === false) return true;
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    if (ssr && ssr.authenticated === true) return false;
    return !active || active.provider === "guest" || active.provider === "puter";
  }

  function stopBridgeQrScanner() {
    if (typeof window._csgBridgeStopScanner === "function") {
      try { window._csgBridgeStopScanner(); } catch (_e) {}
      window._csgBridgeStopScanner = null;
    }
  }

  function closeBridgeDeviceModal() {
    stopBridgeQrScanner();
    const existing = document.getElementById("csg-bridge-device-backdrop");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    if (typeof window._csgBridgeEscHandler === "function") {
      document.removeEventListener("keydown", window._csgBridgeEscHandler, true);
      window._csgBridgeEscHandler = null;
    }
  }

  function openBridgeDeviceModal() {
    ensureStyles();
    closeBridgeDeviceModal();

    const backdrop = document.createElement("div");
    backdrop.id = "csg-bridge-device-backdrop";
    backdrop.setAttribute("role", "presentation");

    const modal = document.createElement("div");
    modal.id = "csg-bridge-device-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "csg-bridge-device-title");
    modal.setAttribute("data-testid", "bridge-device-modal");

    const head = document.createElement("div");
    head.className = "csg-bridge-head";
    const title = document.createElement("h2");
    title.id = "csg-bridge-device-title";
    title.className = "csg-bridge-title";
    title.textContent = "Bridge Device";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "csg-bridge-close";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "x";
    closeBtn.addEventListener("click", closeBridgeDeviceModal);
    head.appendChild(title);
    head.appendChild(closeBtn);

    const sub = document.createElement("p");
    sub.className = "csg-bridge-sub";
    sub.textContent = "Enter an 8-character pairing code or paste a QR link from a trusted device.";

    const form = document.createElement("form");
    form.setAttribute("autocomplete", "off");

    const codeLabel = document.createElement("label");
    codeLabel.setAttribute("for", "csg-bridge-code-input");
    codeLabel.textContent = "Pairing code or link";
    const codeInput = document.createElement("input");
    codeInput.id = "csg-bridge-code-input";
    codeInput.type = "text";
    codeInput.required = true;
    codeInput.placeholder = "XXXX-XXXX or https://kali.best/?pair=...";
    codeInput.setAttribute("spellcheck", "false");
    codeInput.setAttribute("autocomplete", "off");
    codeInput.setAttribute("data-testid", "bridge-code-input");

    const labelLabel = document.createElement("label");
    labelLabel.setAttribute("for", "csg-bridge-label-input");
    labelLabel.textContent = "Device label (optional)";
    const labelInput = document.createElement("input");
    labelInput.id = "csg-bridge-label-input";
    labelInput.type = "text";
    labelInput.maxLength = 63;
    const defaultLabel = (typeof navigator !== "undefined" && navigator.platform) ? String(navigator.platform) : "Browser";
    labelInput.placeholder = defaultLabel;
    labelInput.setAttribute("autocomplete", "off");
    labelInput.setAttribute("data-testid", "bridge-label-input");

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "csg-bridge-submit";
    submitBtn.textContent = "Bridge Device";
    submitBtn.setAttribute("data-testid", "bridge-submit-button");

    const errBox = document.createElement("div");
    errBox.className = "csg-bridge-err";
    errBox.setAttribute("role", "alert");
    errBox.setAttribute("data-testid", "bridge-error");

    const canScanQr = Boolean(
      typeof window !== "undefined" &&
      typeof window.BarcodeDetector === "function" &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function"
    );

    let scanBtn = null;
    let scanBox = null;
    let scanVideo = null;
    let scanStream = null;
    let scanTimer = null;
    let scanRaf = 0;
    let scanActive = false;
    let scanGen = 0;
    let submitting = false;

    function stopCameraTracks(stream) {
      if (!stream || typeof stream.getTracks !== "function") return;
      const tracks = stream.getTracks();
      for (let i = 0; i < tracks.length; i++) {
        try { tracks[i].stop(); } catch (_e) {}
      }
    }

    function teardownScanner() {
      scanGen += 1;
      scanActive = false;
      if (scanTimer) {
        clearTimeout(scanTimer);
        scanTimer = null;
      }
      if (scanRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(scanRaf);
        scanRaf = 0;
      }
      if (scanStream) {
        stopCameraTracks(scanStream);
        scanStream = null;
      }
      if (scanVideo) {
        try { scanVideo.pause(); } catch (_e) {}
        try { scanVideo.srcObject = null; } catch (_e) {}
      }
      if (scanBox) {
        scanBox.hidden = true;
      }
      if (scanBtn) {
        scanBtn.setAttribute("aria-pressed", "false");
        scanBtn.textContent = "Scan QR";
      }
    }

    window._csgBridgeStopScanner = teardownScanner;

    async function submitBridgeCode() {
      if (submitting) return;
      const rawCode = String(codeInput.value || "").trim();
      const rawLabel = String(labelInput.value || "").trim() || defaultLabel;
      errBox.className = "csg-bridge-err";
      errBox.textContent = "";
      if (!rawCode) {
        errBox.textContent = "Enter a pairing code or QR link.";
        codeInput.focus();
        return;
      }
      const isLinkOrHex = rawCode.indexOf("pair=") !== -1 || /^[0-9a-fA-F]{32}$/.test(rawCode);
      const bodyPayload = isLinkOrHex
        ? { enroll_code: rawCode, label: rawLabel }
        : { pair_code: rawCode, label: rawLabel };
      submitting = true;
      submitBtn.disabled = true;
      try {
        const res = await fetch("/api/sync/qr-redeem", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyPayload)
        });
        if (res && res.ok) {
          ownerAuthKnown = true;
          errBox.className = "csg-bridge-err csg-bridge-ok";
          errBox.textContent = "Device bridged. Loading workspace...";
          window.location.assign("/");
          return;
        }
        if (res && res.status === 429) {
          errBox.textContent = "Too many attempts. Try again in 60 seconds.";
        } else {
          errBox.textContent = "Invalid, expired, or already used pairing code.";
        }
      } catch (_e) {
        errBox.textContent = "Network error while bridging this device.";
      } finally {
        submitting = false;
        submitBtn.disabled = false;
        try { codeInput.focus(); } catch (_e) {}
      }
    }

    if (canScanQr) {
      scanBtn = document.createElement("button");
      scanBtn.type = "button";
      scanBtn.className = "csg-bridge-scan-toggle";
      scanBtn.setAttribute("aria-pressed", "false");
      scanBtn.setAttribute("data-testid", "bridge-scan-qr-button");
      scanBtn.textContent = "Scan QR";

      scanBox = document.createElement("div");
      scanBox.className = "csg-bridge-scan-box";
      scanBox.hidden = true;
      scanBox.setAttribute("data-testid", "bridge-scan-viewfinder");

      scanVideo = document.createElement("video");
      scanVideo.className = "csg-bridge-scan-video";
      scanVideo.setAttribute("playsinline", "");
      scanVideo.setAttribute("autoplay", "");
      scanVideo.muted = true;

      const scanHint = document.createElement("div");
      scanHint.className = "csg-bridge-scan-hint";
      scanHint.textContent = "Point camera at the QR code on your trusted device.";

      scanBox.appendChild(scanVideo);
      scanBox.appendChild(scanHint);

      const startScanner = async () => {
        const myGen = ++scanGen;
        errBox.className = "csg-bridge-err";
        errBox.textContent = "";
        let detector = null;
        try {
          detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        } catch (_e) {
          errBox.textContent = "QR camera scanning is not supported on this browser. Enter the code below.";
          return;
        }
        let stream = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false
          });
        } catch (err) {
          if (myGen !== scanGen || !modal.isConnected) return;
          const ename = err && err.name ? String(err.name) : "";
          if (ename === "NotAllowedError" || ename === "PermissionDeniedError") {
            errBox.textContent = "Camera permission denied. Allow camera access or enter the pairing code below.";
          } else {
            errBox.textContent = "Unable to open camera. Enter the pairing code below.";
          }
          teardownScanner();
          return;
        }
        if (myGen !== scanGen || !modal.isConnected) {
          stopCameraTracks(stream);
          return;
        }
        scanStream = stream;
        scanActive = true;
        scanBox.hidden = false;
        scanBtn.setAttribute("aria-pressed", "true");
        scanBtn.textContent = "Stop Camera";
        scanVideo.srcObject = stream;
        try {
          await scanVideo.play();
        } catch (_e) {}

        let detectBusy = false;
        const scheduleNext = () => {
          if (!scanActive || myGen !== scanGen || !modal.isConnected) return;
          scanTimer = setTimeout(() => {
            scanTimer = null;
            if (!scanActive || myGen !== scanGen || !modal.isConnected) return;
            if (typeof requestAnimationFrame === "function") {
              scanRaf = requestAnimationFrame(scanTick);
            } else {
              scanTick();
            }
          }, 150);
        };

        const scanTick = async () => {
          scanRaf = 0;
          if (!scanActive || myGen !== scanGen || !modal.isConnected) return;
          if (detectBusy || !scanVideo || scanVideo.readyState < 2) {
            scheduleNext();
            return;
          }
          detectBusy = true;
          try {
            const codes = await detector.detect(scanVideo);
            if (!scanActive || myGen !== scanGen || !modal.isConnected) return;
            if (Array.isArray(codes) && codes.length > 0) {
              for (let i = 0; i < codes.length; i++) {
                const rawVal = codes[i] && typeof codes[i].rawValue === "string"
                  ? codes[i].rawValue.trim()
                  : "";
                if (rawVal) {
                  teardownScanner();
                  codeInput.value = rawVal;
                  submitBridgeCode();
                  return;
                }
              }
            }
          } catch (_e) {
            if (!scanActive || myGen !== scanGen || !modal.isConnected) return;
            teardownScanner();
            errBox.textContent = "QR camera scanning failed. Enter the pairing code below.";
            return;
          } finally {
            detectBusy = false;
          }
          scheduleNext();
        };

        scheduleNext();
      };

      scanBtn.addEventListener("click", () => {
        if (scanActive || scanStream) {
          teardownScanner();
        } else {
          startScanner();
        }
      });
    }

    if (scanBtn && scanBox) {
      form.appendChild(scanBtn);
      form.appendChild(scanBox);
    }
    form.appendChild(codeLabel);
    form.appendChild(codeInput);
    form.appendChild(labelLabel);
    form.appendChild(labelInput);
    form.appendChild(submitBtn);
    form.appendChild(errBox);

    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      teardownScanner();
      submitBridgeCode();
    });

    modal.appendChild(head);
    modal.appendChild(sub);
    modal.appendChild(form);
    backdrop.appendChild(modal);

    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeBridgeDeviceModal();
    });
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeBridgeDeviceModal();
      }
    };
    window._csgBridgeEscHandler = onEsc;
    document.addEventListener("keydown", onEsc, true);

    document.body.appendChild(backdrop);
    try { codeInput.focus(); } catch (_e) {}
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
        .catch(() => {
          try {
            window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { source: source || "account-menu" } }));
          } catch (_e2) {}
        })
        .finally(() => { qrSyncOpening = false; });
    } catch (_e) {
      qrSyncOpening = false;
    }
  }

  window.csgMountProfileDropdown = mountProfileDropdown;
  window.csgOpenBridgeDeviceModal = openBridgeDeviceModal;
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
    },
    toggleUsage: toggleUsagePopover
  };
  if (typeof window.csgToggleUsagePopover !== "function") {
    window.csgToggleUsagePopover = toggleUsagePopover;
  }
  window.csgFetchUsage = fetchLiveUsage;
  window.csgRenderUsageCard = renderUsageCard;
  window.csgRecordUsageEvent = recordUsageEvent;
  window.csgBuildLocalUsagePayload = buildLocalUsagePayload;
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
      probeOwnerAuthStatus();
      bootSavedAppearance();
      mountProfileDropdown();
      bindTitlebarUsageClock();
    });
  } else {
    probeOwnerAuthStatus();
    bootSavedAppearance();
    mountProfileDropdown();
    bindTitlebarUsageClock();
  }
})();
