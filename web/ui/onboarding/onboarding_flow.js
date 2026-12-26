/**
 * Data-driven Onboarding, Account Setup, Auto-Updater, Provisioning Splash,
 * Telemetry Opt-In, and Usage/Banked-Reset surfaces for CantSeeGravity.
 *
 * Zero npm/npx, zero bundler. Pure ES module.
 * Grounded in parity/reverse/bundles/main.js, parity/assets/fetched/i18n/en.json,
 * parity/dom/live_rip/settings.html, and parity/css/stylesheets/.
 */

export const ONBOARDING_STEPS = Object.freeze([
  {
    stepId: 2,
    key: "welcome-signin",
    label: "Sign In",
    title: "Welcome to Antigravity!",
    subtitle: "Sign in with your Google account or enterprise SSO to get started.",
    testId: "onboarding-unified-sign-in"
  },
  {
    stepId: 1,
    key: "theme-picker",
    label: "Theme",
    title: "Choose your theme",
    subtitle: "Pick Stock Dark, Stock Light, or follow your system preference.",
    testId: null
  },
  {
    stepId: 9,
    key: "interface-layout",
    label: "Interface Layout",
    title: "Interface Layout",
    subtitle: "Configure your interface layout, chat input, application behavior, and workspace defaults.",
    testId: null
  },
  {
    stepId: 7,
    key: "terms-telemetry",
    label: "Terms & Telemetry",
    title: "Terms of Service & Data Use",
    subtitle: "When toggled on, Antigravity collects usage data to help Google enhance performance and features.",
    testId: "post-onboarding-terms-body"
  },
  {
    stepId: 8,
    key: "starter-plugins",
    label: "Starter Plugins",
    title: "Build with Google",
    subtitle: "Select starter plugins to install for your workspace.",
    testId: null
  },
  {
    stepId: 10,
    key: "persona",
    label: "Role",
    title: "How will you use Antigravity?",
    subtitle: "Select a role to tailor workspace suggestions.",
    testId: null
  },
  {
    stepId: 4,
    key: "complete",
    label: "Done",
    title: "Welcome to Antigravity",
    subtitle: "Your workspace is ready.",
    testId: null
  }
]);

export const ONBOARDING_PREF_KEYS = Object.freeze([
  "agy.onboarding",
  "agy.onboarding.lastLoginIsGcpTos",
  "agy.onboarding.lastLoginStrategy",
  "agy.onboarding.lastLoginUsername",
  "agy.onboarding.lastWifProvider",
  "agy.onboarding.welcomeModalSeen",
  "jetski.onboarding",
  "jetski.onboarding.cloudResourceDisclosureSeen"
]);

export const UPDATER_IPC_CHANNELS = Object.freeze([
  "updater:apply",
  "updater:check-for-updates",
  "updater:get-state",
  "updater:quit-and-install",
  "updater:state-changed"
]);

export const ANALYTICS_RPC_PATHS = Object.freeze([
  "/exa.analytics_pb.AnalyticsService/RecordCommandUsage",
  "/exa.analytics_pb.AnalyticsService/RecordCortexTrajectory"
]);

export const DEFAULT_ACCOUNTS = Object.freeze([]);

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function loadSessionAccounts(bridge) {
  if (bridge && Array.isArray(bridge.accounts) && bridge.accounts.length > 0) {
    return bridge.accounts.map(a => ({ ...a }));
  }
  if (typeof window !== "undefined") {
    if (window.csgAccountsApi && typeof window.csgAccountsApi.list === "function") {
      const live = window.csgAccountsApi.list();
      if (Array.isArray(live) && live.length > 0) {
        return live.map(a => ({ ...a }));
      }
    }
    const ssr = window.__CSG_SSR_STATE__;
    if (ssr && ssr.authenticated === true && ssr.account && typeof ssr.account === "object") {
      const a = ssr.account;
      return [{
        id: a.id || "acct-session",
        displayName: a.displayName || a.display_name || a.name || "",
        email: a.email || "",
        planTier: a.planTier || a.plan_tier || a.plan || "",
        role: "primary",
        state: "active"
      }];
    }
  }
  return DEFAULT_ACCOUNTS.map(a => ({ ...a }));
}

export function createElectronUpdaterBridge(bridge = {}) {
  if (typeof window !== "undefined" && window.electronUpdater) {
    return window.electronUpdater;
  }
  let state = { type: "idle", currentVersion: "", availableVersion: "" };
  const listeners = new Set();
  function emit(next) {
    state = next;
    for (const cb of listeners) cb(state);
  }
  const api = {
    channels: UPDATER_IPC_CHANNELS,
    onStateChanged(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    async getState() {
      if (typeof bridge.getUpdaterState === "function") {
        const remote = await bridge.getUpdaterState();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      }
      return state;
    },
    async checkForUpdates() {
      emit({ ...state, type: "checking" });
      if (typeof bridge.checkForUpdates === "function") {
        const remote = await bridge.checkForUpdates();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      } else {
        emit({ ...state, type: "idle" });
      }
      return state;
    },
    async applyUpdate() {
      if (typeof bridge.applyUpdate === "function") {
        const remote = await bridge.applyUpdate();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      }
      return state;
    },
    async quitAndInstall() {
      if (typeof bridge.quitAndInstall === "function") {
        await bridge.quitAndInstall();
      }
      return state;
    }
  };
  if (typeof window !== "undefined" && !window.electronUpdater) {
    window.electronUpdater = api;
  }
  return api;
}

const CSG_ONB_STORAGE_KEY = "csg_onboarding_state_v1";

function loadPersistedState() {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CSG_ONB_STORAGE_KEY) : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePersistedState(state) {
  try {
    if (typeof localStorage === "undefined") return;
    const primary = state.accounts.find(a => a.role === "primary") || state.accounts[0] || null;
    localStorage.setItem(CSG_ONB_STORAGE_KEY, JSON.stringify({
      theme: state.theme,
      layout: state.layout,
      telemetryEnabled: state.telemetryEnabled,
      marketingEmailsEnabled: state.marketingEmailsEnabled,
      holidayBannerDismissed: state.holidayBannerDismissed,
      bankedResetsRemaining: state.bankedResetsRemaining,
      primaryAccountId: primary ? primary.id : null,
      prefs: state.prefs
    }));
  } catch {
    /* ignore storage quota errors */
  }
}

export function createOnboardingController(mountEl, bridge = {}) {
  const updater = createElectronUpdaterBridge(bridge);
  const saved = loadPersistedState();
  const prefs = Object.create(null);
  for (const k of ONBOARDING_PREF_KEYS) prefs[k] = "false";
  prefs["agy.onboarding.lastLoginStrategy"] = "consumer";
  prefs["agy.onboarding.lastLoginUsername"] = "";
  prefs["agy.onboarding.lastWifProvider"] = "";
  if (saved && saved.prefs && typeof saved.prefs === "object") {
    for (const k of ONBOARDING_PREF_KEYS) {
      if (typeof saved.prefs[k] === "string") prefs[k] = saved.prefs[k];
    }
  }

  const accounts = loadSessionAccounts(bridge);
  if (saved && saved.primaryAccountId && accounts.some(a => a.id === saved.primaryAccountId)) {
    for (const a of accounts) {
      a.role = a.id === saved.primaryAccountId ? "primary" : "rotation";
    }
  }

  const state = {
    open: true,
    theme: (saved && saved.theme) || "stock-dark",
    layout: (saved && saved.layout) || "software-engineering",
    ssoExpanded: true,
    ssoUrl: prefs["agy.onboarding.lastWifProvider"] || "",
    authCode: "",
    authCodeError: "",
    telemetryEnabled: saved && typeof saved.telemetryEnabled === "boolean" ? saved.telemetryEnabled : true,
    marketingEmailsEnabled: saved && typeof saved.marketingEmailsEnabled === "boolean" ? saved.marketingEmailsEnabled : false,
    isUpdating: false,
    holidayBannerDismissed: Boolean(saved && saved.holidayBannerDismissed),
    bankedResetsRemaining: saved && typeof saved.bankedResetsRemaining === "number" ? saved.bankedResetsRemaining : 1,
    provisionDistro: "",
    provisionStatus: "",
    accounts,
    prefs,
    updater,
    analyticsLog: [],
    statusNote: ""
  };

  function recordCommandUsage(commandName) {
    state.analyticsLog.push({ rpc: ANALYTICS_RPC_PATHS[0], command: commandName, count: 1 });
  }

  function recordCortexTrajectory(trajectoryId, steps, completed) {
    state.analyticsLog.push({ rpc: ANALYTICS_RPC_PATHS[1], trajectoryId, steps, completed });
  }

  function setPrimaryAccount(accountId) {
    for (const a of state.accounts) {
      a.role = a.id === accountId ? "primary" : "rotation";
    }
    if (typeof bridge.setPrimaryAccount === "function") {
      bridge.setPrimaryAccount(accountId);
    }
    const cur = state.accounts.find(a => a.role === "primary");
    if (cur) state.prefs["agy.onboarding.lastLoginUsername"] = cur.email;
    state.statusNote = "";
    savePersistedState(state);
    render();
  }

  function claimBankedReset() {
    if (state.bankedResetsRemaining <= 0) return;
    state.bankedResetsRemaining -= 1;
    const primary = state.accounts.find(a => a.role === "primary") || state.accounts[0] || null;
    if (typeof bridge.claimBankedReset === "function" && primary) {
      bridge.claimBankedReset(primary.id, "gemini-neon-medium");
    }
    state.statusNote = "Your Gemini usage limits have been reset!";
    savePersistedState(state);
    render();
  }

  function openSurface() {
    state.open = true;
    mountEl.hidden = false;
    mountEl.style.display = "block";
    render();
  }

  function closeSurface() {
    state.open = false;
    mountEl.hidden = true;
    mountEl.style.display = "none";
  }

  function render() {
    document.body.setAttribute("data-agy-theme", state.theme);
    mountEl.className = "relative isolate w-full h-full bg-background text-foreground";

    const primary = state.accounts.find(a => a.role === "primary") || state.accounts[0] || null;
    const nextAcct = state.accounts.find(a => a.role !== "primary") || primary;
    const kwSelected = state.layout === "knowledge-work";
    const seSelected = state.layout === "software-engineering";

    mountEl.innerHTML = `
      <div data-testid="onboarding-brand-shell" class="onboarding-shell @container isolate w-full h-full relative flex flex-col items-center justify-start overflow-y-auto overflow-x-hidden select-none">
        <div data-testid="onboarding-brand-glow" aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10 overflow-hidden"><canvas class="block w-full h-full"></canvas></div>
        <div class="mt-auto shrink-0 flex flex-col items-center max-w-full pt-16 pb-6 @lg:pt-8 @lg:pb-10">
          <div class="w-12 h-12 text-foreground">
            <div data-testid="onboarding-logo" class="relative w-full h-full">
              <svg viewBox="14 15 178 178" fill="none" xmlns="http://www.w3.org/2000/svg" class="onboarding-intro-mark-sharp w-full h-full" aria-hidden="true"><path d="M175.277 181.636C185.19 189.071 200.06 184.115 186.429 170.484C145.536 130.83 154.211 21.7824 103.404 21.7824C52.598 21.7824 61.2723 130.83 20.3794 170.484C5.50927 185.354 21.6186 189.071 31.532 181.636C69.9465 155.614 67.4682 109.764 103.404 109.764C139.341 109.764 136.862 155.614 175.277 181.636Z" fill="currentColor"></path></svg>
            </div>
          </div>
          <div data-testid="onboarding-logo-caption" class="entrance-body mt-3 h-6 max-w-full px-6 flex items-center justify-center text-xs text-muted-foreground"></div>
        </div>

        <div class="@container w-full h-full flex flex-col items-center justify-start pb-4 @lg:pb-0 relative select-none">
          <div class="entrance-title text-3xl font-normal z-10 text-center px-4 max-w-full break-words">Welcome to Antigravity</div>
          <div data-testid="onboarding-welcome-subtitle" class="entrance-body mt-2 min-h-5 text-sm text-muted-foreground z-10 text-center px-4 max-w-full break-words">Sign in with your Google account or enterprise SSO to get started.</div>

          <div class="entrance-auth-panel w-full max-w-full px-4 flex flex-col items-center z-10 mt-5 @lg:mt-8">
            <div class="relative border border-border bg-card rounded-2xl shadow-sm !bg-card/90 w-[480px] max-w-full max-h-[440px] overflow-y-auto [scrollbar-gutter:stable_both-edges] p-6 flex flex-col items-center gap-4 mb-4">
              <button type="button" data-testid="onboarding-back" data-action="onboarding.nav.back" aria-label="Back" title="Back" class="agy-button agy-button-icon inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 rounded-md absolute top-6 left-5">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"></path></svg>
              </button>

              <div class="relative w-full">
                <button type="button" data-testid="onboarding-unified-sign-in" data-action="onboarding.signin.google" title="Continue with Google" class="agy-button agy-button-lg inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 border-none h-9 text-base rounded-lg px-3 w-full shrink-0 gap-2 shadow-sm">
                  <div class="w-4 h-4 flex items-center justify-center flex-shrink-0">
                    <svg width="14" height="14" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M32.582 370.734C15.127 336.291 5.12 297.425 5.12 256c0-41.426 10.007-80.291 27.462-114.735C74.705 57.484 161.047 0 261.12 0c69.12 0 126.836 25.367 171.287 66.793l-73.31 73.309c-26.763-25.135-60.276-38.168-97.977-38.168-66.56 0-123.113 44.917-143.36 105.426-5.12 15.36-8.146 31.65-8.146 48.64 0 16.989 3.026 33.28 8.146 48.64l-.303.232h.303c20.247 60.51 76.8 105.426 143.36 105.426 34.443 0 63.534-9.31 86.341-24.67 27.23-18.152 45.382-45.148 51.433-77.032H261.12v-99.142h241.105c3.025 16.757 4.654 34.211 4.654 52.364 0 77.963-27.927 143.592-76.334 188.276-42.356 39.098-100.305 61.905-169.425 61.905-100.073 0-186.415-57.483-228.538-141.032v-.233z" fill="currentColor"></path></svg>
                  </div>
                  <span>Continue with Google</span>
                </button>
                <span data-testid="onboarding-last-used-badge" class="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-background border border-border text-[10px] leading-none font-medium text-muted-foreground shadow-sm">Last used</span>
              </div>

              <div class="flex flex-col gap-0.5 mt-3 w-full">
                <button type="button" data-testid="onboarding-enterprise-sso-toggle" data-action="onboarding.signin.sso_toggle" aria-expanded="${state.ssoExpanded}" class="flex items-center justify-between rounded-md py-1 text-left transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border/80 disabled:cursor-not-allowed ${state.ssoExpanded ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}">
                  <span>Use Google Cloud project instead</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" class="flex-shrink-0" aria-hidden="true"><path d="M480-134.62L313.08-301.54l43.38-43.38L480-221.38L603.54-344.92l43.38,43.38L480-134.62Zm-123.54-478L313.08-656L480-822.92L646.92-656l-43.38,43.38L480-736.16L356.46-612.62Z"></path></svg>
                </button>
                ${state.ssoExpanded ? `
                  <div class="flex flex-col gap-6 mt-2">
                    <input type="url" data-testid="onboarding-sso-input" data-action="onboarding.signin.sso_url" value="${esc(state.ssoUrl)}" placeholder="https://auth.cloud.google/signin/locations/global/workforcePools/..." class="w-full h-9 px-3 rounded-lg bg-background border border-border text-base text-foreground text-ellipsis placeholder:text-muted-foreground/60 outline-none focus:border-border/80 focus:ring-1 focus:ring-border/80 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" />
                    <button type="button" data-testid="onboarding-sso-submit" data-action="onboarding.signin.sso_submit" class="agy-button agy-button-lg inline-flex items-center justify-center transition-colors select-none outline-none cursor-pointer h-9 text-base px-3 w-full shrink-0 gap-2 rounded-lg font-medium shadow-sm bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50 disabled:cursor-not-allowed">
                      <span>Sign In with SSO</span>
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" class="flex-shrink-0" aria-hidden="true"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"></path></svg>
                    </button>
                  </div>
                ` : ""}
              </div>

              <button type="button" data-testid="onboarding-other-options-toggle" data-action="onboarding.signin.other_options" class="flex items-center gap-1 rounded-md px-1 py-1 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border/80">
                <span>Having trouble signing in?</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" class="flex-shrink-0 transition-transform" aria-hidden="true"><path d="M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z"></path></svg>
              </button>

              <button type="button" data-testid="onboarding-copy-sign-in-link" data-action="onboarding.signin.copy_link" class="text-sm text-secondary-foreground hover:text-foreground underline bg-transparent border-none outline-none cursor-pointer p-0 font-normal mt-1">Copy sign-in link</button>

              <button type="button" data-testid="onboarding-switch-to-auth-code" data-action="onboarding.signin.switch_auth_code" class="text-sm text-muted-foreground hover:text-foreground underline bg-transparent border-none outline-none cursor-pointer p-0 font-normal">Trouble signing in? Enter authorization code</button>

              <div data-testid="onboarding-auth-code-panel" class="w-full max-w-[360px] flex flex-col gap-2 mt-1">
                <p class="text-sm text-muted-foreground text-center leading-relaxed">Sign in in your browser, then paste the authorization code shown on the callback page.</p>
                <div class="flex flex-col gap-1.5">
                  <label for="onboarding-auth-code-input" class="text-sm font-medium text-foreground">Authorization code</label>
                  <input id="onboarding-auth-code-input" type="password" autocomplete="off" spellcheck="false" data-testid="onboarding-auth-code-input" data-action="onboarding.signin.auth_code_input" value="${esc(state.authCode)}" placeholder="Paste authorization code" class="w-full h-9 px-3 rounded-lg bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-border/80 focus:ring-1 focus:ring-border/80 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" />
                </div>
                ${state.authCodeError ? `<div id="onboarding-auth-code-error" role="alert" data-testid="onboarding-auth-code-error" class="text-sm text-destructive leading-snug">${esc(state.authCodeError)}</div>` : ""}
                <button type="button" data-testid="onboarding-auth-code-submit" data-action="onboarding.signin.auth_code_submit" class="agy-button agy-button-custom inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground border-none w-full shrink-0 h-9 gap-2 rounded-lg text-sm shadow-sm">Submit code</button>
              </div>

              <button type="button" data-testid="onboarding-cancel-sign-in" data-action="onboarding.signin.cancel" class="agy-button agy-button-custom inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer text-link hover:underline bg-transparent border-none p-0 text-sm text-muted-foreground hover:text-secondary-foreground">Cancel</button>
            </div>
          </div>

          <div class="w-full max-w-[624px] px-4 flex flex-col gap-6 mt-4 mb-8">
            <div id="general-interface-layout">
              <div id="project4kMode" role="radiogroup" aria-label="Interface Layout" class="grid grid-cols-2 gap-3">
                <span role="radio" tabindex="${kwSelected ? "0" : "-1"}" aria-checked="${kwSelected}" aria-label="Knowledge Work" data-testid="mode-option-non-technical" data-action="onboarding.layout.knowledge_work" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${kwSelected ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border bg-transparent hover:bg-secondary/60"}">
                  <div class="text-foreground flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M172.31-140Q142-140 121-161t-21-51.31V-627.69Q100-658 121-679t51.31-21H340v-67.69Q340-798 361-819t51.31-21H547.69Q578-840 599-819t21,51.31V-700H787.69Q818-700 839-679t21,51.31v415.38Q860-182 839-161t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-627.69q0-4.62-3.85-8.46T787.69-640H172.31q-4.62,0-8.46,3.85T160-627.69v415.38q0,4.62 3.85,8.46t8.46,3.85ZM400-700H560v-67.69q0-4.62-3.85-8.46T547.69-780H412.31q-4.62,0-8.46,3.85T400-767.69V-700Z"></path></svg>
                  </div>
                  <div class="mt-2"><span class="font-medium text-foreground leading-normal">Knowledge Work</span></div>
                  <div class="text-sm text-muted-foreground mt-0.5 leading-snug">Simplified interface for research, writing, and everyday tasks.</div>
                </span>
                <span role="radio" tabindex="${seSelected ? "0" : "-1"}" aria-checked="${seSelected}" aria-label="Software Engineering" data-testid="mode-option-developer" data-action="onboarding.layout.software_engineering" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${seSelected ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border bg-transparent hover:bg-secondary/60"}">
                  <div class="text-foreground flex items-center">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M732.85-103.31q-6.23-2.31-11.85-7.92L519.31-312.54q-5.62-5.62-7.92-11.85t-2.31-13.46t2.31-13.46t7.92-11.85l75.77-75.77q5.62-5.62 11.85-7.92t13.46-2.31t13.46,2.31t11.85,7.92L847.38-237.23q5.62,5.62 7.92,11.85t2.31,13.46t-2.31,13.46t-7.92,11.85l-75.77,75.38q-5.62,5.62-11.85,7.92T746.31-101t-13.46-2.31Zm13.46-66.15l42.46-42.46L621-379.69l-42.46,42.46L746.31-169.46ZM198.92-103q-6.54-2.62-12.15-8.23L111.62-186q-5.62-5.62-8.23-12.15t-2.62-13.77t2.62-13.65t8.23-12.04L320.54-446.54h84.23L437.23-479L269.92-646.31h-57l-111-111l99.15-99.15l111,111v57L479.38-521.15L597.69-639.46l-58.39-58.39l50.61-50.61H488.08l-22.23-21.85L593.61-898.08l21.85,21.85V-774l50.61-50.61L816.54-674.92q15.85,15.46 23.88,35.23t8.04,41.85q0,19.38-6.69,37.35t-19.46,32.65l-83.46-83.46l-56.38,56.38l-42.38-42.38L446.54-403.77v84.38L238-111.23q-5.62,5.62-11.85,8.23t-13.46,2.62T198.92-103Zm13.77-66.84L396.16-353.31v-42.46H353.69L170.23-212.31l42.46,42.46Z"></path></svg>
                  </div>
                  <div class="mt-2"><span class="font-medium text-foreground leading-normal">Software Engineering</span></div>
                  <div class="text-sm text-muted-foreground mt-0.5 leading-snug">Full interface for coding, developer tools, and managing agents.</div>
                </span>
              </div>
            </div>

            <div class="flex flex-col flex-1 min-h-0 outline-none">
              <div data-testid="post-onboarding-terms-body" class="flex-1 min-h-0 overflow-y-auto text-sm font-semibold text-foreground">Terms of Service &amp; Data Use</div>
            </div>

            <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div id="account-telemetry" class="w-full">
                <div data-testid="telemetry-setting-row" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Enable telemetry</span></div>
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">When toggled on, Antigravity collects usage data to help Google enhance performance and features.</span>
                  </div>
                  <span data-testid="telemetry-switch-tooltip-anchor" class="inline-flex">
                    <button type="button" role="switch" data-testid="telemetry-switch" data-action="telemetry.toggle_enabled" aria-checked="${state.telemetryEnabled}" aria-label="Enable telemetry" class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer ${state.telemetryEnabled ? "bg-primary" : "bg-secondary"}">
                      <span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${state.telemetryEnabled ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]"}"></span>
                    </button>
                  </span>
                </div>
              </div>
              <div id="account-marketing-emails" class="w-full">
                <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Marketing emails</span></div>
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">Receive product updates, tips, and promotions from Google Antigravity via email.</span>
                  </div>
                  <button type="button" role="switch" data-action="account.toggle_marketing_emails" aria-checked="${state.marketingEmailsEnabled}" aria-label="Marketing emails" class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer ${state.marketingEmailsEnabled ? "bg-primary" : "bg-secondary"}">
                    <span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${state.marketingEmailsEnabled ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]"}"></span>
                  </button>
                </div>
              </div>
            </div>

            ${!state.holidayBannerDismissed ? `
              <div style="margin-inline: 14px;">
                <div role="region" aria-label="Holiday reset gift" data-testid="holiday-hat-card-wrapper" data-open="true" class="relative overflow-hidden">
                  <div data-testid="holiday-hat-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground" style="padding: 14px 16px 19px">
                    <div class="flex items-start gap-3">
                      <span aria-hidden="true" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-142.77Q330.08-159.15 255.04-243.46T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z"></path></svg>
                      </span>
                      <div class="min-w-0 flex-1">
                        <div data-testid="holiday-hat-title" class="text-sm font-medium text-foreground">A holiday reset, on us</div>
                        <div data-testid="holiday-hat-subtitle" class="mt-0.5 text-xs text-muted-foreground">Your Gemini usage limits have been reset!</div>
                      </div>
                      <button type="button" aria-label="Hide holiday hat" data-testid="holiday-hat-close-button" data-action="usage.dismiss_holiday_gift" class="agy-button agy-button-icon-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-5 w-5 shrink-0 rounded-md ms-auto">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>
                      </button>
                    </div>
                    <div class="mt-3 flex flex-wrap items-center gap-2 ps-10">
                      <button type="button" data-testid="holiday-hat-celebrate-button" data-action="accounts.claim_banked_reset" class="agy-button agy-button-xs inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-6 text-sm rounded-md gap-1 px-2.5">Got it</button>
                    </div>
                  </div>
                </div>
              </div>
            ` : ""}

            ${primary ? `
              <div class="flex items-center justify-between rounded-xl border border-border bg-card p-3">
                <button type="button" data-primary="true" data-action="accounts.set_primary" data-val="${esc(nextAcct ? nextAcct.id : primary.id)}" class="flex flex-col text-left bg-transparent border-none p-0 cursor-pointer">
                  <span class="text-sm font-medium text-foreground">${esc(primary.displayName)}</span>
                  <span class="text-xs text-muted-foreground">${esc(primary.email)}</span>
                </button>
                <button type="button" data-testid="settings-account-refresh-button" aria-label="Refresh plan and quota" data-action="usage.refresh_plan_and_quota" class="agy-button agy-button-icon-lg inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 rounded-lg">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"></path></svg>
                </button>
              </div>
            ` : ""}

            <div data-testid="banked-resets-section" class="banked-vault-card">
              <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden">
                <div class="flex flex-col sm:flex-row items-stretch gap-5 p-2.5">
                  <div class="flex flex-col justify-center items-start min-w-0">
                    <div data-testid="banked-resets-count" class="flex flex-col items-start mb-3.5">
                      <span class="text-5xl leading-none font-medium tracking-tight tabular-nums text-foreground">${state.bankedResetsRemaining}</span>
                      <span class="text-sm text-muted-foreground">Banked Resets</span>
                    </div>
                    <button type="button" data-testid="banked-resets-use-button" data-action="accounts.claim_banked_reset" class="agy-button agy-button-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5">Use reset</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <div role="button" data-testid="manual-update-button" data-action="updates.trigger_manual_update" class="transition-all duration-[3000ms] ease-in-out overflow-hidden flex items-center whitespace-nowrap cursor-pointer hover:bg-primary/90 text-[11px] font-medium h-6 pl-2.5 pr-2 rounded-full text-primary-foreground w-[150px] bg-primary">${state.isUpdating ? "Updating..." : "Update Available"}</div>
              <a href="https://antigravity.google/docs/changelog" target="_blank" rel="noreferrer" data-action="updates.open_changelog" class="text-link hover:underline text-sm">Open Changelog</a>
              <button type="button" data-testid="update-confirm-modal-cancel" data-action="updates.confirm_cancel" class="agy-button agy-button-md inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 px-3">Cancel</button>
              <button type="button" data-testid="update-confirm-modal-confirm" data-action="updates.confirm_apply" class="agy-button agy-button-md inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 px-3">Restart to Update</button>
            </div>

            ${state.provisionDistro ? `
              <div class="bg-card text-foreground border border-border rounded-xl p-4">
                <div class="text-sm font-medium text-foreground">Setting up WSL: ${esc(state.provisionDistro)}</div>
                <div class="text-xs text-muted-foreground mt-1">${esc(state.provisionStatus)}</div>
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  }

  mountEl.addEventListener("input", (ev) => {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    const act = el.getAttribute("data-action");
    if (act === "onboarding.signin.sso_url") {
      state.ssoUrl = el.value;
      state.prefs["agy.onboarding.lastWifProvider"] = el.value;
      savePersistedState(state);
    } else if (act === "onboarding.signin.auth_code_input") {
      state.authCode = el.value;
      state.authCodeError = "";
    }
  });

  mountEl.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const val = btn.getAttribute("data-val");
    recordCommandUsage(action);
    switch (action) {
      case "onboarding.signin.google": state.prefs["agy.onboarding.lastLoginStrategy"] = "consumer"; savePersistedState(state); render(); break;
      case "onboarding.signin.sso_toggle": state.ssoExpanded = !state.ssoExpanded; render(); break;
      case "onboarding.signin.sso_submit": state.prefs["agy.onboarding.lastLoginStrategy"] = "wif"; savePersistedState(state); render(); break;
      case "onboarding.signin.copy_link": state.statusNote = "Copied!"; render(); break;
      case "onboarding.signin.other_options": state.statusNote = "Expanded other sign-in options"; render(); break;
      case "onboarding.signin.switch_auth_code": state.statusNote = "Switched to auth code"; render(); break;
      case "onboarding.signin.auth_code_submit":
        state.authCodeError = state.authCode ? "" : "Authorization code was rejected. Paste a fresh code and try again.";
        render();
        break;
      case "onboarding.signin.cancel": state.statusNote = "Sign-in cancelled"; render(); break;
      case "onboarding.nav.back": state.statusNote = "Navigated back"; render(); break;
      case "onboarding.layout.knowledge_work": state.layout = "knowledge-work"; savePersistedState(state); render(); break;
      case "onboarding.layout.software_engineering": state.layout = "software-engineering"; savePersistedState(state); render(); break;
      case "telemetry.toggle_enabled":
      case "telemetry.switch_anchor":
        state.telemetryEnabled = !state.telemetryEnabled;
        savePersistedState(state);
        render();
        break;
      case "account.toggle_marketing_emails": state.marketingEmailsEnabled = !state.marketingEmailsEnabled; savePersistedState(state); render(); break;
      case "onboarding.complete_to_home":
        state.prefs["agy.onboarding"] = "true";
        state.prefs["agy.onboarding.welcomeModalSeen"] = "true";
        state.prefs["jetski.onboarding"] = "true";
        savePersistedState(state);
        recordCortexTrajectory("onboarding-flow", 7, true);
        if (typeof bridge.onOnboardingComplete === "function") bridge.onOnboardingComplete();
        render();
        break;
      case "usage.dismiss_holiday_gift": state.holidayBannerDismissed = true; savePersistedState(state); render(); break;
      case "accounts.claim_banked_reset": claimBankedReset(); break;
      case "accounts.set_primary": setPrimaryAccount(val); break;
      case "usage.open_view": state.statusNote = "Opened View Usage"; render(); break;
      case "usage.refresh_plan_and_quota": state.statusNote = "Refreshed plan and quota"; render(); break;
      case "updates.trigger_manual_update": state.isUpdating = !state.isUpdating; void updater.checkForUpdates(); render(); break;
      case "updates.confirm_cancel": state.isUpdating = false; render(); break;
      case "updates.confirm_apply": void updater.applyUpdate().then(() => updater.quitAndInstall()); state.isUpdating = false; render(); break;
      case "updates.open_changelog": state.statusNote = "Opened changelog"; break;
    }
  });

  render();
  return {
    state,
    render,
    openSurface,
    closeSurface,
    setPrimaryAccount,
    claimBankedReset,
    recordCommandUsage,
    recordCortexTrajectory
  };
}

export function initOnboardingSurface(options = {}) {
  if (typeof document === "undefined") return null;
  let mountEl = options.mountEl || document.getElementById("csg-onboarding-root");
  if (!mountEl) {
    mountEl = document.createElement("div");
    mountEl.id = "csg-onboarding-root";
    mountEl.hidden = true;
    mountEl.style.display = "none";
    document.body.appendChild(mountEl);
  }
  const ctrl = createOnboardingController(mountEl, options.bridge || {});
  if (options.startHidden) {
    ctrl.closeSurface();
  }
  if (typeof window !== "undefined") {
    window.csgOnboarding = ctrl;
  }
  return ctrl;
}
