import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertParity,
  extractTextContent,
  loadLiveRipSurface,
  parseHtmlTree,
} from "./parity_harness.mjs";
import {
  decodeUsageDialogState,
  encodeUsageDialogState,
  renderConfirmDialogHtml,
  renderOnboardingDialogHtml,
  renderQrSyncModalHtml,
  renderUsageMatrixHtml,
  renderUsageModalHtml,
  renderUsageSettingsPaneHtml,
  renderUsageSubmenuCardHtml,
  sanitizeUrl,
} from "./usage_dialogs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_PATH = path.join(__dirname, "usage_dialogs.mjs");

/* Verbatim Antigravity classes from usage_modal.js, qr_sync_modal.js, dialogs_registry.js, onboarding_flow.js */
const USAGE_MODAL_ALLOWED_CLASSES = [
  "agy-usage-modal-top",
  "agy-usage-title-wrap",
  "agy-sidebar-usage-title",
  "agy-usage-modal-actions",
  "agy-usage-modal-btn",
  "agy-sidebar-usage-refresh",
  "agy-usage-matrix",
  "agy-usage-section-head",
  "agy-usage-section-title",
  "agy-usage-col-label",
  "agy-usage-cols-4",
  "agy-usage-cols-3",
  "agy-usage-cols-2",
  "agy-usage-acct-row",
  "agy-usage-acct-left",
  "agy-usage-acct-icon",
  "agy-usage-acct-name",
  "agy-usage-acct-dot",
  "agy-usage-acct-plan",
  "agy-usage-acct-tag",
  "agy-usage-cooldown-badge",
  "agy-usage-cell",
  "agy-usage-ring",
  "agy-usage-ring-green",
  "agy-usage-ring-yellow",
  "agy-usage-ring-red",
  "agy-usage-ring-muted",
  "agy-usage-pct-warn",
  "agy-usage-pct-muted",
  "agy-usage-pct--label",
  "agy-menu-usage-loading",
  "agy-gemini-logo",
  "agy-claude-logo",
  "agy-openai-logo",
  "tabular-nums",
  "w-3.5",
  "h-3.5",
  "bg-card",
];

const DIALOG_ALLOWED_CLASSES = [
  "fixed",
  "inset-0",
  "animate-backdropFadeIn",
  "animate-modalFadeIn",
  "bg-black/50",
  "bg-black/25",
  "z-[5000]",
  "pointer-events-none",
  "pointer-events-auto",
  "border-card-border",
  "bg-card",
  "p-5",
  "p-4",
  "mb-4",
  "mb-3",
  "max-w-lg",
  "max-w-md",
  "text-lg",
  "h-[240px]",
  "w-[240px]",
  "bg-white",
  "bg-black",
  "bg-muted",
  "shadow-md",
  "object-cover",
  "grid-cols-5",
  "h-24",
  "p-3",
  "focus:outline-none",
  "focus:ring-1",
  "resize-none",
  "font-mono",
  "tabular-nums",
  "bg-red-500",
  "hover:bg-red-600",
  "text-white",
  "h-8",
  "onboarding-shell",
  "onboarding-intro-mark-sharp",
  "max-h-[85vh]",
  "max-h-full",
  "max-w-full",
  "shadow-lg",
  "text-3xl",
  "font-normal",
  "max-w-[480px]",
  "max-w-[624px]",
  "agy-button-lg",
  "agy-button-icon-sm",
  "h-9",
  "w-4",
  "h-4",
  "h-5",
  "w-5",
  "flex-shrink-0",
  "text-ellipsis",
  "placeholder:text-muted-foreground/60",
  "focus:border-border/80",
  "focus:ring-border/80",
  "bg-foreground",
  "text-background",
  "hover:bg-foreground/90",
  "border-primary",
  "bg-primary/10",
  "rounded-t-2xl",
  "border-b-0",
  "font-semibold",
  "leading-normal",
  "leading-snug",
  "leading-none",
  "mt-0.5",
  "mt-2",
  "w-12",
  "h-12",
  "text-center",
];

const SAMPLE_25_WORDS = [
  "abandon", "ability", "able", "about", "above",
  "absent", "absorb", "abstract", "absurd", "abuse",
  "access", "accident", "account", "accuse", "achieve",
  "acid", "acoustic", "acquire", "across", "act",
  "action", "actor", "actress", "actual", "adapt",
];

const SAMPLE_STATE = {
  authenticated: true,
  activeDialog: "usage",
  usage: {
    open: true,
    loading: false,
    planName: "Google AI Ultra",
    planSubtitle: "You are subscribed to the best Google AI plan.",
    overagesEnabled: true,
    availableCredits: 420,
    antigravity: [
      {
        provider: "gemini",
        label: "primary@example.com",
        plan: "Ultra",
        active: true,
        disabled: false,
        paused: false,
        suspended: false,
        g5h: { pct: 92, reset: "4h 12m" },
        gWk: { pct: 74, reset: "3d 5h" },
        c5h: { pct: 30, reset: "2h 10m" },
        cWk: { pct: 12, reset: "5d 1h" },
      },
      {
        provider: "gemini",
        label: "backup-disabled@example.com",
        plan: "Pro",
        active: false,
        disabled: true,
        paused: false,
        suspended: false,
        g5h: { pct: 100, reset: "5h 0m" },
        gWk: { pct: 100, reset: "6d 23h" },
        c5h: { pct: 80, reset: "4h 30m" },
        cWk: { pct: null, label: "Off" },
      },
      {
        provider: "gemini",
        label: "paused-pool@example.com",
        plan: "Free",
        active: false,
        disabled: false,
        paused: true,
        suspended: false,
        pausedLabel: "Paused",
        cooldownLabel: "18m",
        g5h: { pct: 0, reset: "18m" },
        gWk: { pct: 45, reset: "2d 0h" },
        c5h: { pct: null, label: "--" },
        cWk: { pct: null, label: "--" },
      },
    ],
    providers: [
      {
        provider: "claude",
        label: "Claude Max",
        plan: "Max",
        active: true,
        disabled: false,
        h5: { pct: 85, reset: "3h 40m" },
        wk: { pct: 60, reset: "4d 2h" },
      },
      {
        provider: "openai",
        label: "ChatGPT Disabled",
        plan: "Plus",
        active: false,
        disabled: true,
        h5: { pct: 50, reset: "1h 15m" },
        wk: { pct: 20, reset: "2d 4h" },
      },
    ],
  },
  qr: {
    open: true,
    state: "ready",
    mode: "present",
    wordsVisible: false,
    ttlSec: 1745,
    statusText: "",
    errorMessage: "",
    words: SAMPLE_25_WORDS,
    svgMarkup: '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#000"></rect></svg>',
  },
  confirm: {
    open: true,
    destructive: true,
    title: "Delete Conversation",
    message: "This removes the conversation permanently.",
    confirmLabel: "Delete",
    cancelLabel: "Cancel",
  },
  onboarding: {
    open: true,
    stepId: 2,
    theme: "stock-dark",
    layout: "knowledge-work",
    ssoExpanded: true,
    telemetryEnabled: true,
    marketingEmailsEnabled: false,
    holidayBannerDismissed: false,
    bankedResetsRemaining: 2,
  },
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

/* 1. Verify live_rip/usage.html reference loads with required Usage markers */
test("live_rip usage surface loads with reference Usage classes and testids", () => {
  const ref = loadLiveRipSurface("usage");
  assert.ok(ref.html.length > 50000, "usage.html should be non-empty");
  assert.ok(ref.testidSet.has("models-quota-section"), "usage reference includes models-quota-section");
  assert.ok(ref.testidSet.has("settings-account-refresh-button"), "usage reference includes refresh button");
  assert.ok(ref.classSet.has("agy-dialog"), "usage reference includes agy-dialog");
  assert.ok(ref.classSet.has("agy-card"), "usage reference includes agy-card");
  assert.ok(ref.classSet.has("agy-usage-card"), "usage reference includes agy-usage-card");
  assert.ok(ref.classSet.has("agy-usage-bar-fill"), "usage reference includes agy-usage-bar-fill");
});

/* 2. View Usage modal renders active + disabled + paused accounts with quotas/meters */
test("renderUsageModalHtml renders active, disabled, and paused accounts with quotas and meters", () => {
  const html = renderUsageModalHtml(SAMPLE_STATE);
  const report = assertParity("usage-modal-active-disabled", html, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: ["modal-backdrop", "usage-modal-refresh", "usage-modal-close"],
    requiredClasses: [
      "agy-dialog",
      "agy-usage-matrix",
      "agy-usage-acct-row",
      "agy-usage-ring-green",
      "agy-usage-ring-yellow",
      "agy-usage-ring-red",
      "agy-usage-acct-tag",
      "agy-usage-cooldown-badge",
    ],
    allowedClasses: USAGE_MODAL_ALLOWED_CLASSES,
  });

  assert.ok(report.textContent.includes("primary@example.com"));
  assert.ok(report.textContent.includes("backup-disabled@example.com"));
  assert.ok(report.textContent.includes("paused-pool@example.com"));
  assert.ok(report.textContent.includes("Disabled"));
  assert.ok(report.textContent.includes("Paused"));
  assert.ok(report.textContent.includes("Claude Max"));
  assert.ok(report.textContent.includes("ChatGPT Disabled"));
  assert.ok(report.textContent.includes("92%"));
  assert.ok(report.textContent.includes("12%"));
  assert.ok(html.includes('data-active="true"'), "active row marked data-active");
  assert.ok(html.includes('data-excluded="true"'), "disabled/paused row marked data-excluded");
  assert.ok(html.includes('data-disabled="true"'), "disabled row marked data-disabled");
});

/* 3. Settings Usage pane and Usage submenu card match parity/dom/live_rip/usage.html */
test("renderUsageSettingsPaneHtml and renderUsageSubmenuCardHtml match usage.html", () => {
  const paneHtml = renderUsageSettingsPaneHtml(SAMPLE_STATE);
  const paneReport = assertParity("usage-settings-pane", paneHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: ["settings-account-refresh-button", "models-quota-section"],
    referenceTestids: ["settings-account-refresh-button", "models-quota-section"],
    referenceHtmlContains: ['id="models-plan"', 'id="models-ai-credit-overages"', 'id="models-available-ai-credits"', 'id="models-quota"'],
    requiredClasses: ["agy-card", "agy-usage-matrix", "agy-usage-acct-row"],
    allowedClasses: USAGE_MODAL_ALLOWED_CLASSES,
  });
  assert.ok(paneReport.textContent.includes("Your plan: Google AI Ultra"));
  assert.ok(paneReport.textContent.includes("Available AI credits: 420"));
  assert.ok(paneReport.textContent.includes("backup-disabled@example.com"));

  const cardHtml = renderUsageSubmenuCardHtml(SAMPLE_STATE);
  const cardReport = assertParity("usage-submenu-card", cardHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredClasses: [
      "agy-usage-matrix",
      "agy-usage-cols-4",
      "agy-usage-cols-2",
      "agy-usage-acct-row",
      "agy-usage-ring",
    ],
    allowedClasses: USAGE_MODAL_ALLOWED_CLASSES,
  });
  assert.ok(!cardHtml.includes("Model Usage"), "submenu must not render invented Model Usage header");
  assert.ok(!cardHtml.includes("agy-usage-bar"), "submenu must not render horizontal bar");
  assert.ok(!cardHtml.includes("Resets in "), "submenu must not render invented Resets in text");
  assert.ok(cardReport.textContent.includes("Antigravity"));
  assert.ok(cardReport.textContent.includes("Providers"));
  assert.ok(cardReport.textContent.includes("backup-disabled@example.com"));
});

/* 4. QR Sync modal: hidden/revealed toggle, top-right copy button, backdrop dismiss, zero leaked secrets in SSR */
test("renderQrSyncModalHtml enforces zero leaked secrets in SSR and hidden/revealed toggle", () => {
  /* Default SSR mode (ssrSafe: true) must never leak any of the 25 words or QR SVG */
  const ssrHiddenHtml = renderQrSyncModalHtml(SAMPLE_STATE);
  assertParity("qr-sync-ssr-hidden", ssrHiddenHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: ["modal-backdrop"],
    requiredClasses: ["agy-dialog", "animate-backdropFadeIn", "animate-modalScaleIn", "max-w-lg"],
    allowedClasses: DIALOG_ALLOWED_CLASSES,
  });
  assert.ok(ssrHiddenHtml.includes('id="qr-copy-all-words"'), "top-right copy button present");
  assert.ok(ssrHiddenHtml.includes('aria-label="Copy 25 sync words"'));
  assert.ok(ssrHiddenHtml.includes("Can&#39;t scan?"), "hidden toggle reads Can't scan?");
  assert.ok(ssrHiddenHtml.includes('id="qr-toggle-words"') && ssrHiddenHtml.includes('aria-expanded="false"'));
  assert.ok(ssrHiddenHtml.includes('id="qr-sync-words-grid"') && ssrHiddenHtml.includes('hidden=""'));
  for (const w of SAMPLE_25_WORDS) {
    assert.ok(!ssrHiddenHtml.includes(`>${w}<`), `SSR must not leak sync word "${w}"`);
  }
  assert.ok(!ssrHiddenHtml.includes("<rect"), "SSR must not leak raw QR SVG");

  /* Even when wordsVisible=true in SSR mode, zero secrets leak */
  const ssrRevealedState = {
    ...SAMPLE_STATE,
    qr: { ...SAMPLE_STATE.qr, wordsVisible: true },
  };
  const ssrRevealedHtml = renderQrSyncModalHtml(ssrRevealedState);
  assert.ok(ssrRevealedHtml.includes("Hide 25 words"), "revealed toggle reads Hide 25 words");
  assert.ok(ssrRevealedHtml.includes('aria-expanded="true"'));
  for (const w of SAMPLE_25_WORDS) {
    assert.ok(!ssrRevealedHtml.includes(`>${w}<`), `SSR revealed must still not leak sync word "${w}"`);
  }

  /* Authenticated client-side render (ssrSafe: false) reveals 25 words safely */
  const clientRevealedHtml = renderQrSyncModalHtml(ssrRevealedState, { ssrSafe: false });
  assertParity("qr-sync-client-revealed", clientRevealedHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: ["modal-backdrop"],
    allowedClasses: DIALOG_ALLOWED_CLASSES,
  });
  assert.ok(clientRevealedHtml.includes("Hide 25 words"));
  assert.ok(clientRevealedHtml.includes(">abandon<") && clientRevealedHtml.includes(">adapt<"));
  assert.ok(clientRevealedHtml.includes("<rect"), "safe QR SVG rendered in authenticated client mode");

  /* Malicious SVG with script/onerror is rejected even in client mode */
  const badSvgHtml = renderQrSyncModalHtml(
    {
      ...ssrRevealedState,
      qr: { ...ssrRevealedState.qr, svgMarkup: '<svg onload="alert(1)"><script>evil()</script></svg>' },
    },
    { ssrSafe: false }
  );
  assert.ok(!badSvgHtml.includes("onload="), "malicious SVG rejected");
  assert.ok(!badSvgHtml.includes("<script"), "script inside SVG rejected");
});

/* 5. Confirm and Onboarding dialogs parity */
test("renderConfirmDialogHtml and renderOnboardingDialogHtml pass parity checks", () => {
  const confirmHtml = renderConfirmDialogHtml(SAMPLE_STATE);
  const confirmReport = assertParity("confirm-dialog-destructive", confirmHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: ["modal-backdrop", "confirm-dialog-close", "confirm-dialog-cancel", "confirm-dialog-ok"],
    requiredClasses: ["agy-dialog", "bg-red-500", "animate-backdropFadeIn", "animate-modalScaleIn"],
    allowedClasses: DIALOG_ALLOWED_CLASSES,
  });
  assert.ok(confirmHtml.includes('role="alertdialog"'));
  assert.ok(confirmReport.textContent.includes("Delete Conversation"));

  const onbHtml = renderOnboardingDialogHtml(SAMPLE_STATE);
  const onbReport = assertParity("onboarding-dialog", onbHtml, {
    surface: "usage",
    expectedRootTag: "div",
    requiredTestids: [
      "modal-backdrop",
      "onboarding-brand-shell",
      "onboarding-logo",
      "onboarding-unified-sign-in",
      "mode-option-non-technical",
      "mode-option-developer",
      "post-onboarding-terms-body",
      "telemetry-setting-row",
      "holiday-hat-card-wrapper",
      "banked-resets-section",
    ],
    referenceTestids: ["mode-option-non-technical", "mode-option-developer", "telemetry-setting-row"],
    allowedClasses: DIALOG_ALLOWED_CLASSES,
  });
  assert.ok(onbReport.textContent.includes("Welcome to Darkmatter"));
  assert.ok(onbReport.textContent.includes("Banked Resets"));
});

/* 6. Unauthenticated safe empty state leaks zero accounts, quotas, plans, or sync words */
test("unauthenticated state emits clean empty shells with zero leaked user data", () => {
  const unauthInput = {
    ...SAMPLE_STATE,
    authenticated: false,
  };
  const modalHtml = renderUsageModalHtml(unauthInput);
  const paneHtml = renderUsageSettingsPaneHtml(unauthInput);
  const cardHtml = renderUsageSubmenuCardHtml(unauthInput);
  const qrHtml = renderQrSyncModalHtml(unauthInput, { ssrSafe: false });

  for (const html of [modalHtml, paneHtml, cardHtml, qrHtml]) {
    assert.ok(!html.includes("primary@example.com"), "unauth must not leak active account");
    assert.ok(!html.includes("backup-disabled@example.com"), "unauth must not leak disabled account");
    assert.ok(!html.includes("Google AI Ultra"), "unauth must not leak plan");
    assert.ok(!html.includes("420"), "unauth must not leak credits");
    assert.ok(!html.includes("abandon"), "unauth must not leak sync words");
  }
  assert.ok(modalHtml.includes('data-testid="usage-unauth-empty"'));
  assert.ok(qrHtml.includes("Sign in to link a device."));
  assert.ok(qrHtml.includes('id="qr-copy-all-words"') && qrHtml.includes('disabled=""'));
});

/* 7. Strict XSS escaping across all surfaces */
test("XSS payloads are strictly escaped across usage, QR, confirm, and onboarding dialogs", () => {
  const xssScript = "<script>alert('xss')</script>";
  const xssImg = '<img src=x onerror="alert(1)">';
  const xssAttr = '" onmouseover="alert(2)';

  const xssState = {
    authenticated: true,
    activeDialog: "usage",
    usage: {
      open: true,
      planName: xssScript,
      planSubtitle: xssImg,
      antigravity: [
        {
          label: `${xssImg}${xssAttr}`,
          plan: xssScript,
          active: false,
          disabled: true,
          cooldownLabel: xssScript,
          g5h: { pct: 50, reset: xssAttr },
          gWk: { pct: null, label: xssImg },
          c5h: { pct: 10, reset: "1h" },
        },
      ],
      providers: [],
    },
    qr: {
      open: true,
      state: "failed",
      mode: "present",
      wordsVisible: true,
      errorMessage: xssScript,
      words: [xssScript, xssImg],
    },
    confirm: {
      open: true,
      destructive: true,
      title: xssScript,
      message: xssImg,
      confirmLabel: xssAttr,
      cancelLabel: "<b>Cancel</b>",
    },
    onboarding: {
      open: true,
      theme: `dark${xssAttr}`,
    },
  };

  const payloads = [xssScript, xssImg, 'onmouseover="alert(2)', 'onerror="alert(1)"'];

  const modalHtml = renderUsageModalHtml(xssState);
  assertParity("xss-usage-modal", modalHtml, {
    surface: "usage",
    allowedClasses: USAGE_MODAL_ALLOWED_CLASSES,
    xssPayloads: payloads,
  });

  const qrHtml = renderQrSyncModalHtml(xssState, { ssrSafe: false });
  assertParity("xss-qr-modal", qrHtml, {
    surface: "usage",
    allowedClasses: DIALOG_ALLOWED_CLASSES,
    xssPayloads: payloads,
  });

  const confirmHtml = renderConfirmDialogHtml(xssState);
  assertParity("xss-confirm-dialog", confirmHtml, {
    surface: "usage",
    allowedClasses: DIALOG_ALLOWED_CLASSES,
    xssPayloads: payloads,
  });
  const confirmText = extractTextContent(parseHtmlTree(confirmHtml));
  assert.ok(confirmText.includes(xssScript), "escaped confirm title preserved as literal text");

  assert.equal(sanitizeUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(sanitizeUrl("https://antigravity.google/terms"), "https://antigravity.google/terms");
});

/* 8. Compact binary ArrayBuffer/DataView codec round-trip and validation */
test("binary codec round-trips active+disabled accounts, QR, confirm, and onboarding states", () => {
  const buf = encodeUsageDialogState(SAMPLE_STATE);
  assert.ok(buf instanceof ArrayBuffer, "codec returns ArrayBuffer");
  assert.ok(buf.byteLength > 32 && buf.byteLength < 1024, `compact buffer size: ${buf.byteLength}B`);

  const view = new DataView(buf);
  assert.equal(view.getUint8(0), 0x43);
  assert.equal(view.getUint8(1), 0x53);
  assert.equal(view.getUint8(2), 0x47);
  assert.equal(view.getUint8(3), 0x55);
  assert.equal(view.getUint8(4), 1);

  /* Verify sync words are never serialized into the binary buffer */
  const rawAscii = Buffer.from(buf).toString("utf8");
  assert.ok(!rawAscii.includes("abandon"), "binary codec must not serialize sync words");

  const decoded = decodeUsageDialogState(buf);
  assert.equal(decoded.authenticated, true);
  assert.equal(decoded.activeDialog, "usage");
  assert.equal(decoded.usage.planName, "Google AI Ultra");
  assert.equal(decoded.usage.availableCredits, 420);
  assert.equal(decoded.usage.overagesEnabled, true);
  assert.equal(decoded.usage.antigravity.length, 3);
  assert.equal(decoded.usage.antigravity[0].active, true);
  assert.equal(decoded.usage.antigravity[0].g5h.pct, 92);
  assert.equal(decoded.usage.antigravity[1].disabled, true);
  assert.equal(decoded.usage.antigravity[1].cWk.pct, null);
  assert.equal(decoded.usage.antigravity[1].cWk.label, "Off");
  assert.equal(decoded.usage.antigravity[2].paused, true);
  assert.equal(decoded.usage.antigravity[2].cooldownLabel, "18m");
  assert.equal(decoded.usage.providers.length, 2);
  assert.equal(decoded.usage.providers[1].disabled, true);
  assert.equal(decoded.qr.state, "ready");
  assert.equal(decoded.qr.wordsVisible, false);
  assert.equal(decoded.qr.ttlSec, 1745);
  assert.equal(decoded.confirm.destructive, true);
  assert.equal(decoded.confirm.title, "Delete Conversation");
  assert.equal(decoded.onboarding.layout, "knowledge-work");
  assert.equal(decoded.onboarding.bankedResetsRemaining, 2);

  /* Render parity before and after binary round-trip */
  assert.equal(renderUsageModalHtml(decoded), renderUsageModalHtml(SAMPLE_STATE));
  assert.equal(renderQrSyncModalHtml(decoded), renderQrSyncModalHtml(SAMPLE_STATE));
  assert.equal(renderConfirmDialogHtml(decoded), renderConfirmDialogHtml(SAMPLE_STATE));
  assert.equal(renderOnboardingDialogHtml(decoded), renderOnboardingDialogHtml(SAMPLE_STATE));

  /* Unauthenticated binary round-trip strips account data */
  const unauthBuf = encodeUsageDialogState({ ...SAMPLE_STATE, authenticated: false });
  const unauthDecoded = decodeUsageDialogState(unauthBuf);
  assert.equal(unauthDecoded.authenticated, false);
  assert.equal(unauthDecoded.usage.antigravity.length, 0);
  assert.equal(unauthDecoded.usage.providers.length, 0);
  assert.equal(unauthDecoded.usage.planName, "");

  /* Subarray view decode and error handling */
  const padded = new Uint8Array(buf.byteLength + 8);
  padded.set(new Uint8Array(buf), 4);
  const subDecoded = decodeUsageDialogState(padded.subarray(4, 4 + buf.byteLength));
  assert.equal(subDecoded.usage.planName, "Google AI Ultra");

  assert.throws(() => decodeUsageDialogState(new ArrayBuffer(3)), /Truncated binary buffer/);
  assert.throws(() => decodeUsageDialogState(new Uint8Array(24)), /Invalid binary usage dialog magic/);
  assert.throws(() => decodeUsageDialogState("bad"), /Expected ArrayBuffer/);
});

/* 9. Source hygiene: zero JSON.parse/stringify on hot path and plain ASCII only */
test("usage_dialogs.mjs has zero JSON.parse/JSON.stringify and plain ASCII punctuation", () => {
  const src = fs.readFileSync(SOURCE_PATH, "utf8");
  assert.ok(!/\bJSON\.(parse|stringify)\s*\(/.test(src), "hot path must not call JSON.parse or JSON.stringify");
  for (let i = 0; i < src.length; i++) {
    const code = src.charCodeAt(i);
    assert.ok(code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 126), `non-ASCII char 0x${code.toString(16)} at index ${i}`);
  }
});

console.log(`PASS test_usage_dialogs.mjs (${passed} tests)`);
