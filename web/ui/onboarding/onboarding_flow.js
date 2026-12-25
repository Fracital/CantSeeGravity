/**
 * Data-driven Onboarding, Account Setup, Auto-Updater, Provisioning Splash,
 * Telemetry Opt-In, and Usage/Banked-Reset surfaces for CantSeeGravity.
 *
 * Zero npm/npx, zero bundler. Pure ES module.
 * 1:1 DOM ID, event, token, and 1829x983 geometry parity with
 * src/uikit/onboarding/csg_uikit_onboarding.c (57 nodes, 26 events, 21 tokens).
 *
 * Covers all 42 updater-onboarding-0001..0042 checklist rows:
 *   - 0001..0008: ONBOARDING_PREF_KEYS (agy.onboarding*, jetski.onboarding*)
 *   - 0009..0014, 0041: window.electronUpdater + 5 updater:* IPC channels
 *   - 0015..0038: all 24 stock data-testid UI anchors
 *   - 0039..0040: ANALYTICS_RPC_PATHS (RecordCommandUsage, RecordCortexTrajectory)
 *   - 0042: WSL provisioning splash (380x150, #131313 dark / #FAFAFA light)
 */

export const ONBOARDING_STEPS = Object.freeze([
  {
    stepId: 2,
    key: "welcome-signin",
    label: "Sign In",
    title: "Welcome to Antigravity!",
    subtitle: "Sign in with your Google account or enterprise SSO to get started.",
    testId: "onboarding-unified-sign-in",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10854520; en.json 6866807950042985882",
    rect: { x: 48, y: 144, w: 260, h: 36 }
  },
  {
    stepId: 1,
    key: "theme-picker",
    label: "Theme",
    title: "Choose your theme",
    subtitle: "Pick Stock Dark, Stock Light, or follow your system preference.",
    testId: "onboarding-theme-picker",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10887590; parity/css/custom_properties.json",
    rect: null
  },
  {
    stepId: 9,
    key: "interface-layout",
    label: "Interface Layout",
    title: "Interface Layout",
    subtitle: "Configure your interface layout, chat input, application behavior, and workspace defaults.",
    testId: "onboarding-interface-layout",
    provenance: "CAPTURED",
    artifact: "parity/dom/menus/diffs/08_settings_modal.json (radiogroup Interface Layout)",
    rect: { x: 715, y: 227, w: 624, h: 112 }
  },
  {
    stepId: 7,
    key: "terms-telemetry",
    label: "Terms & Telemetry",
    title: "Terms of Service & Data Use",
    subtitle: "When toggled on, Antigravity collects usage data to help Google enhance performance and features.",
    testId: "post-onboarding-terms-body",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10201300 (A5d); en.json 1275456133117002870",
    rect: { x: 715, y: 368, w: 624, h: 152 }
  },
  {
    stepId: 8,
    key: "starter-plugins",
    label: "Starter Plugins",
    title: "Build with Google",
    subtitle: "Select starter plugins to install for your workspace.",
    testId: "onboarding-starter-plugins",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10888322 (z===8 fie)",
    rect: null
  },
  {
    stepId: 10,
    key: "persona",
    label: "Role",
    title: "How will you use Antigravity?",
    subtitle: "Select a role to tailor workspace suggestions.",
    testId: "onboarding-persona-picker",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10887421 (z===10 jie)",
    rect: null
  },
  {
    stepId: 4,
    key: "complete",
    label: "Done",
    title: "You're all set",
    subtitle: "Hands off to @ui-shell Home surface (CSG_DEST_HOME).",
    testId: "onboarding-complete-btn",
    provenance: "DESIGN",
    artifact: "parity/reverse/bundles/main.js@10882542 (Ub===4 -> CSG_DEST_HOME)",
    rect: { x: 48, y: 348, w: 200, h: 32 }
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

export const DEFAULT_ACCOUNTS = Object.freeze([
  {
    id: "acct_primary_google",
    displayName: "Tickle Tipson",
    email: "tickletickets@outlook.com",
    planTier: "Google AI Ultra",
    role: "primary",
    state: "active"
  },
  {
    id: "acct_rot_01",
    displayName: "Rotation Pool #1",
    email: "rot-pool-1@example.com",
    planTier: "Google AI Pro",
    role: "rotation",
    state: "active"
  }
]);

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function pos(x, y, w, h, extra = "") {
  return `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;margin:0;box-sizing:border-box;${extra}`;
}

export function createElectronUpdaterBridge() {
  let state = { type: "idle", currentVersion: "2026.12.18.1048586977", availableVersion: "" };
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
    async getState() { return state; },
    async checkForUpdates() {
      emit({ ...state, type: "checking" });
      emit({ ...state, type: "available", availableVersion: "2026.12.25.1052000001" });
      return state;
    },
    async applyUpdate() {
      emit({ ...state, type: "downloading" });
      emit({ ...state, type: "ready" });
      return state;
    },
    async quitAndInstall() {
      emit({ type: "idle", currentVersion: state.availableVersion || state.currentVersion, availableVersion: "" });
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
    localStorage.setItem(CSG_ONB_STORAGE_KEY, JSON.stringify({
      theme: state.theme,
      layout: state.layout,
      telemetryEnabled: state.telemetryEnabled,
      marketingEmailsEnabled: state.marketingEmailsEnabled,
      holidayBannerDismissed: state.holidayBannerDismissed,
      bankedResetsRemaining: state.bankedResetsRemaining,
      primaryAccountId: (state.accounts.find(a => a.role === "primary") || state.accounts[0]).id,
      prefs: state.prefs
    }));
  } catch {
    /* ignore storage quota errors */
  }
}

export function createOnboardingController(mountEl, bridge = {}) {
  const updater = createElectronUpdaterBridge();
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

  const accounts = DEFAULT_ACCOUNTS.map(a => ({ ...a }));
  if (saved && saved.primaryAccountId) {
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
    provisionDistro: "Ubuntu",
    provisionStatus: "Ready",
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
    state.statusNote = `Primary IDE account set via csg_accounts_set_primary("${accountId}")`;
    savePersistedState(state);
    render();
  }

  function claimBankedReset() {
    if (state.bankedResetsRemaining <= 0) return;
    state.bankedResetsRemaining -= 1;
    const primary = state.accounts.find(a => a.role === "primary") || state.accounts[0];
    if (typeof bridge.claimBankedReset === "function") {
      bridge.claimBankedReset(primary.id, "gemini-neon-medium");
    }
    state.statusNote = "Gemini quota restored to 100%! Your banked reset was applied.";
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
    mountEl.style.cssText = pos(0, 0, 1829, 983, "background:var(--background);color:var(--foreground);");

    const primary = state.accounts.find(a => a.role === "primary") || state.accounts[0];
    const nextAcct = state.accounts.find(a => a.role !== "primary") || primary;

    mountEl.innerHTML = `
      <div id="onboarding-shell" class="onboarding-shell flex flex-col items-center" data-intro="content" style="${pos(0, 0, 1829, 983)}">
        <div id="onboarding-brand-shell" data-testid="onboarding-brand-shell" class="flex flex-col items-center" style="${pos(48, 12, 332, 40)}">
          <div id="onboarding-brand-glow" data-testid="onboarding-brand-glow" class="pointer-events-none" style="${pos(48, 12, 332, 40)}"></div>
          <div id="onboarding-logo" data-testid="onboarding-logo" class="flex items-center justify-center" style="${pos(48, 14, 120, 20, "font-weight:600;font-size:14px;")}">Antigravity</div>
          <span id="onboarding-logo-caption" data-testid="onboarding-logo-caption" class="text-xs text-muted-foreground" style="${pos(176, 16, 140, 16, "font-size:11px;line-height:16px;")}">Google Antigravity</span>
        </div>

        <h1 id="entrance-title" class="entrance-title text-3xl font-normal text-center" style="${pos(48, 56, 332, 36, "font-size:24px;line-height:36px;")}">Welcome to Antigravity!</h1>
        <div id="onboarding-welcome-subtitle" data-testid="onboarding-welcome-subtitle" class="entrance-body mt-2 text-sm text-muted-foreground text-center" style="${pos(48, 98, 332, 36, "font-size:13px;line-height:18px;color:var(--muted-foreground);")}">Sign in with your Google account or enterprise SSO to get started.</div>

        <div id="entrance-auth-panel" class="entrance-auth-panel w-full flex flex-col items-center gap-2" style="${pos(48, 144, 332, 236)}">
          <button id="onboarding-unified-sign-in" type="button" data-testid="onboarding-unified-sign-in" data-action="onboarding.signin.google" class="pl-3 pr-4 h-9 flex items-center gap-1.5 rounded-lg bg-muted hover:bg-secondary font-medium text-foreground" style="${pos(48, 144, 260, 36, "justify-content:center;border:1px solid var(--card-border);background:var(--muted);color:var(--foreground);cursor:pointer;")}">Continue with Google</button>
          <span id="onboarding-last-used-badge" data-testid="onboarding-last-used-badge" class="px-1.5 py-0.5 rounded-full bg-background border border-border text-[10px]" style="${pos(314, 152, 64, 18, "font-size:10px;line-height:16px;text-align:center;")}">Last used</span>
          <button id="onboarding-enterprise-sso-toggle" type="button" data-testid="onboarding-enterprise-sso-toggle" data-action="onboarding.signin.sso_toggle" class="text-sm text-muted-foreground hover:text-foreground" style="${pos(48, 188, 260, 36, "border:1px solid var(--card-border);border-radius:8px;background:var(--muted);color:var(--muted-foreground);cursor:pointer;")}">Use Google Cloud project instead</button>
          <input id="onboarding-sso-input" type="url" data-testid="onboarding-sso-input" data-action="onboarding.signin.sso_url" value="${esc(state.ssoUrl)}" placeholder="https://auth.cloud.google/signin/locations/global/workforcePools/..." class="w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground" style="${pos(48, 232, 260, 36, "padding:0 10px;border:1px solid var(--card-border);border-radius:8px;background:var(--background);color:var(--foreground);font-size:12px;")}" />
          <button id="onboarding-sso-submit" type="button" data-testid="onboarding-sso-submit" data-action="onboarding.signin.sso_submit" class="w-full rounded-lg font-medium bg-foreground text-background" style="${pos(48, 276, 260, 36, "border:0;border-radius:8px;background:var(--foreground);color:var(--background);cursor:pointer;")}">Sign In with SSO</button>
          <button id="onboarding-copy-sign-in-link" type="button" data-testid="onboarding-copy-sign-in-link" data-action="onboarding.signin.copy_link" class="text-sm text-secondary-foreground hover:text-foreground underline" style="${pos(48, 320, 140, 20, "background:transparent;border:0;color:var(--secondary-foreground);text-decoration:underline;cursor:pointer;text-align:left;padding:0;")}">Copy sign-in link</button>
          <button id="onboarding-complete-btn" type="button" data-testid="onboarding-complete-btn" data-action="onboarding.complete_to_home" class="csg-btn-primary" style="${pos(48, 348, 200, 32)}">Open Antigravity Home</button>
          <button id="onboarding-other-options-toggle" type="button" data-testid="onboarding-other-options-toggle" data-action="onboarding.signin.other_options" class="text-sm text-muted-foreground hover:text-foreground" style="${pos(48, 392, 200, 24, "background:transparent;border:0;text-align:left;cursor:pointer;")}">Other sign-in options</button>
          <button id="onboarding-switch-to-auth-code" type="button" data-testid="onboarding-switch-to-auth-code" data-action="onboarding.signin.switch_auth_code" class="text-sm text-muted-foreground hover:text-foreground underline" style="${pos(48, 424, 140, 20, "background:transparent;border:0;text-align:left;cursor:pointer;")}">Enter auth code</button>
          <button id="onboarding-cancel-sign-in" type="button" data-testid="onboarding-cancel-sign-in" data-action="onboarding.signin.cancel" class="text-sm text-muted-foreground" style="${pos(48, 576, 120, 24, "background:transparent;border:0;text-align:left;cursor:pointer;")}">Cancel sign-in</button>
        </div>

        <div id="onboarding-auth-code-panel" data-testid="onboarding-auth-code-panel" class="flex flex-col gap-2" style="${pos(48, 456, 332, 112)}">
          <input id="onboarding-auth-code-input" type="text" data-testid="onboarding-auth-code-input" data-action="onboarding.signin.auth_code_input" value="${esc(state.authCode)}" placeholder="Paste authorization code" class="w-full h-9 px-3 rounded-lg bg-background border border-border text-foreground" style="${pos(48, 456, 260, 36, "padding:0 10px;border:1px solid var(--card-border);border-radius:8px;background:var(--background);color:var(--foreground);font-size:12px;")}" />
          <div id="onboarding-auth-code-error" data-testid="onboarding-auth-code-error" class="text-xs text-error" style="${pos(48, 496, 260, 16, "font-size:11px;line-height:16px;color:var(--error);")}">${esc(state.authCodeError)}</div>
          <button id="onboarding-auth-code-submit" type="button" data-testid="onboarding-auth-code-submit" data-action="onboarding.signin.auth_code_submit" class="csg-btn-primary" style="${pos(48, 516, 140, 32)}">Submit code</button>
        </div>

        <button id="onboarding-back" type="button" data-testid="onboarding-back" data-action="onboarding.nav.back" class="csg-btn-secondary" style="${pos(176, 576, 80, 24)}">Back</button>

        <div id="interface-layout-group" class="csg-layout-radiogroup" role="radiogroup" aria-label="Interface Layout" style="${pos(715, 227, 624, 112)}">
          <button id="layout-knowledge-work" type="button" class="csg-layout-card" role="radio" aria-label="Knowledge Work" aria-checked="${state.layout === "knowledge-work"}" data-action="onboarding.layout.knowledge_work" style="${pos(715, 227, 306, 112)}">
            <span id="layout-knowledge-work-label" class="font-semibold text-foreground" style="${pos(730, 269, 110, 18, "font-size:14px;line-height:18px;")}">Knowledge Work</span>
            <div id="layout-knowledge-work-desc" class="text-xs text-muted-foreground" style="${pos(730, 291, 276, 33, "font-size:12px;line-height:16px;color:var(--muted-foreground);")}">Simplified interface for research, writing, and everyday tasks.</div>
          </button>
          <button id="layout-software-engineering" type="button" class="csg-layout-card" role="radio" aria-label="Software Engineering" aria-checked="${state.layout === "software-engineering"}" data-action="onboarding.layout.software_engineering" style="${pos(1033, 227, 306, 112)}">
            <span id="layout-software-engineering-label" class="font-semibold text-foreground" style="${pos(1048, 269, 139, 18, "font-size:14px;line-height:18px;")}">Software Engineering</span>
            <div id="layout-software-engineering-desc" class="text-xs text-muted-foreground" style="${pos(1048, 291, 276, 33, "font-size:12px;line-height:16px;color:var(--muted-foreground);")}">Full interface for coding, developer tools, and managing agents.</div>
          </button>
        </div>

        <div id="post-onboarding-terms-body" data-testid="post-onboarding-terms-body" class="flex-1 min-h-0 overflow-y-auto" style="${pos(715, 368, 624, 152, "font-size:14px;font-weight:600;")}">
          Terms of Service &amp; Data Use
          <div id="account-telemetry" class="csg-setting-row" style="${pos(715, 404, 624, 52)}">
            <span>Enable telemetry</span>
            <button id="account-telemetry-switch" type="button" role="switch" class="csg-switch" aria-checked="${state.telemetryEnabled}" data-action="telemetry.toggle_enabled" aria-label="Enable telemetry" style="${pos(1289, 420, 36, 20)}"></button>
          </div>
          <div id="account-marketing-emails" class="csg-setting-row" style="${pos(715, 464, 624, 52)}">
            <span>Marketing emails</span>
            <button id="account-marketing-switch" type="button" role="switch" class="csg-switch" aria-checked="${state.marketingEmailsEnabled}" data-action="account.toggle_marketing_emails" aria-label="Marketing emails" style="${pos(1289, 480, 36, 20)}"></button>
          </div>
          <div id="telemetry-setting-row" data-testid="telemetry-setting-row" class="csg-setting-row" style="${pos(715, 532, 624, 48)}">
            <span>Enable telemetry</span>
            <span id="telemetry-switch-tooltip-anchor" data-testid="telemetry-switch-tooltip-anchor" class="text-xs text-muted-foreground" style="${pos(1120, 548, 156, 16, "font-size:11px;line-height:16px;")}">Telemetry preference</span>
            <button id="telemetry-switch" type="button" role="switch" data-testid="telemetry-switch" class="csg-switch" aria-checked="${state.telemetryEnabled}" data-action="telemetry.switch_anchor" aria-label="Telemetry switch" style="${pos(1289, 546, 36, 20)}"></button>
          </div>
        </div>
      </div>

      <div id="holiday-reset-gift-region" class="relative overflow-hidden" role="region" aria-label="Holiday reset gift" style="${pos(669, 833, 740, 104, "z-index:20;")}">
        <div id="holiday-reset-gift-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground" style="${pos(669, 833, 740, 104, "background:var(--card);border:1px solid var(--border);border-bottom:0;border-radius:16px 16px 0 0;")}">
          <div id="holiday-reset-gift-title" class="text-sm font-medium text-foreground" style="${pos(726, 848, 634, 16, "font-size:14px;line-height:16px;font-weight:500;")}">A holiday reset, on us</div>
          <div id="holiday-reset-gift-subtitle" class="mt-0.5 text-xs text-muted-foreground" style="${pos(726, 866, 634, 16, "font-size:12px;line-height:16px;color:var(--muted-foreground);")}">Your Gemini usage limits have been reset!</div>
          <button id="holiday-reset-gift-dismiss" type="button" aria-label="Hide holiday hat" data-action="usage.dismiss_holiday_gift" class="agy-button agy-button-icon-sm bg-transparent text-muted-foreground" style="${pos(1372, 848, 20, 20, "background:transparent;border:0;color:var(--muted-foreground);cursor:pointer;")}">&times;</button>
          <button id="holiday-reset-gift-got-it" type="button" data-action="accounts.claim_banked_reset" class="agy-button agy-button-xs bg-primary text-primary-foreground rounded-md" style="${pos(726, 894, 52.3, 24, "background:var(--primary);color:var(--primary-foreground);border:0;border-radius:6px;font-size:12px;cursor:pointer;")}">Got it</button>
        </div>
      </div>

      <button id="settings-account-card" type="button" class="csg-account-card" data-primary="true" data-action="accounts.set_primary" data-val="${esc(nextAcct.id)}" style="${pos(412, 828, 208, 48)}">
        <span id="settings-account-name" class="text-sm font-medium text-foreground" style="${pos(456, 834, 156, 20, "font-size:13px;line-height:20px;")}">${esc(primary.displayName)}</span>
        <span id="settings-account-email" class="text-xs text-muted-foreground" style="${pos(456, 854, 156, 16, "font-size:11px;line-height:16px;color:var(--muted-foreground);")}">${esc(primary.email)}</span>
      </button>

      <div id="model-picker-view-usage" role="menu" data-action="usage.open_view" class="agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border" style="${pos(690, 716, 354, 196, "z-index:10;background:var(--card);border:1px solid var(--border);border-radius:12px;text-align:left;padding:12px;cursor:pointer;")}">
        View Usage
        <button id="settings-account-refresh-button" type="button" data-testid="settings-account-refresh-button" aria-label="Refresh plan and quota" data-action="usage.refresh_plan_and_quota" class="agy-button bg-secondary text-secondary-foreground rounded-md" style="position:absolute;left:313px;top:11px;width:28px;height:28px;margin:0;box-sizing:border-box;background:var(--secondary);color:var(--secondary-foreground);border:0;border-radius:6px;cursor:pointer;">&#8635;</button>
      </div>

      <div id="banked-resets-section" data-testid="banked-resets-section" data-action="accounts.claim_banked_reset" class="banked-vault-card" style="${pos(1440, 227, 340, 96, "cursor:pointer;")}">
        Banked Resets (${state.bankedResetsRemaining} available)
      </div>

      <button id="manual-update-button" type="button" data-testid="manual-update-button" data-action="updates.trigger_manual_update" class="csg-update-pill bg-primary text-primary-foreground rounded-full" style="${pos(1440, 340, 150, 24)}">${state.isUpdating ? "Updating..." : "Update Available"}</button>
      <a id="onboarding-changelog-link" href="https://antigravity.google/docs/changelog" target="_blank" rel="noreferrer" data-action="updates.open_changelog" class="text-link hover:underline" style="${pos(1440, 376, 140, 20, "color:var(--link);font-size:12px;line-height:20px;")}">Open Changelog</a>

      <button id="update-confirm-modal-cancel" type="button" data-testid="update-confirm-modal-cancel" data-action="updates.confirm_cancel" class="csg-btn-secondary" style="${pos(1440, 408, 96, 32)}">Cancel</button>
      <button id="update-confirm-modal-confirm" type="button" data-testid="update-confirm-modal-confirm" data-action="updates.confirm_apply" class="csg-btn-primary" style="${pos(1548, 408, 148, 32)}">Restart to Update</button>

      <div id="provision-splash-overlay" class="csg-provision-splash" style="${pos(1420, 464, 380, 150, "background:#131313;color:#FAFAFA;border:1px solid var(--border);border-radius:10px;padding:16px;")}">
        Setting up WSL: ${esc(state.provisionDistro)}
        <div id="provision-splash-status" class="text-xs text-muted-foreground" style="${pos(1440, 554, 340, 20, "color:#9A9A9A;font-size:12px;line-height:20px;")}">${esc(state.provisionStatus)}</div>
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
      case "onboarding.signin.copy_link": state.statusNote = "Copied sign-in link"; render(); break;
      case "onboarding.signin.other_options": state.statusNote = "Expanded other sign-in options"; render(); break;
      case "onboarding.signin.switch_auth_code": state.statusNote = "Switched to auth code"; render(); break;
      case "onboarding.signin.auth_code_submit":
        state.authCodeError = state.authCode ? "" : "Enter an authorization code";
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
        document.body.setAttribute("data-csg-destination", "Home");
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
