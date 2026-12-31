import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const api = require("./modelpop.js");

/* 1. Verify exact captured rects */
assert.equal(api.CAPTURED_RECTS.viewport.w, 1829);
assert.equal(api.CAPTURED_RECTS.viewport.h, 983);
assert.equal(api.CAPTURED_RECTS.modelTrigger.x, 690);
assert.equal(api.CAPTURED_RECTS.modelTrigger.y, 916);
assert.equal(api.CAPTURED_RECTS.modelPickerPanel.w, 354);
assert.equal(api.CAPTURED_RECTS.modelPickerPanel.h, 222);
assert.equal(api.CAPTURED_RECTS.execModeMenu.x, 980);
assert.equal(api.CAPTURED_RECTS.execModeMenu.y, 737);
assert.equal(api.CAPTURED_RECTS.execModeMenu.w, 406);
assert.equal(api.CAPTURED_RECTS.execModeMenu.h, 173);

/* 2. Verify model family inline SVG contract (14x14 box, 6px gap, .agy-model-logo, verbatim brand SVGs, zero text fallback) */
assert.equal(api.ICON_METRICS.boxPx, 14);
assert.equal(api.ICON_METRICS.gapPx, 6);
assert.equal(api.MODEL_FAMILIES.antigravity.status, "PARITY");
assert.equal(api.MODEL_FAMILIES.antigravity.spriteIconId, "csg-icon-72");
for (const [k, v] of Object.entries(api.MODEL_FAMILIES)) {
  assert.ok(v.viewBox && v.viewBox.length > 0, `Family ${k} missing viewBox`);
  assert.ok((v.svgPath && v.svgPath.startsWith("M")) || v.spriteIconId === "csg-icon-72", `Family ${k} missing verbatim SVG path`);
  const svgHtml = api.renderFamilyIconHtml(k);
  assert.ok(svgHtml.includes("<svg ") && svgHtml.includes("agy-model-logo"), `Family ${k} must render inline svg with agy-model-logo`);
  assert.ok(svgHtml.includes('width="14"') && svgHtml.includes('height="14"'), `Family ${k} must use shared 14x14 box`);
  assert.ok(/<(path|rect|circle|polygon|polyline|line)\b/.test(svgHtml), `Family ${k} must embed inline SVG geometry`);
  assert.ok(!svgHtml.includes("<img"), `Family ${k} must not use external img`);
  if (k !== "antigravity") {
    assert.equal(v.status, "DESIGN", `Family ${k} must be DESIGN without captured sprite SVG`);
    assert.equal(v.spriteIconId, null, `Family ${k} must not invent a sprite icon id`);
  }
}
/* Verify Gemini 4-stop gradient SVG is verbatim from web/ui/brand/svg/family-gemini.svg */
const gemSvg = api.renderFamilyIconHtml("google", "t1_");
assert.ok(gemSvg.includes("linearGradient") && gemSvg.includes('id="t1_'), "Gemini icon must carry verbatim gradient with prefixed defs ID");

/* 3. Verify 11 real providers & 17 imported custom models */
assert.equal(api.PROVIDERS.length, 11);
for (const slug of [
  "antigravity", "gemini-cli", "ai-studio", "claude-code", "minimax-code",
  "opencode", "freebuff", "anthropic", "openai", "openrouter", "custom-openai"
]) {
  assert.ok(api.PROVIDERS.some((p) => p.id === slug), `Missing provider ${slug}`);
}
assert.equal(api.ADAPTER_DETECTED_SEED.length, 17);

const store = api.createStore();
const init = store.getState();
assert.equal(init.detectedModels.length, 17);
assert.equal(init.detectedModels.filter((m) => m.providerId === "minimax-code").length, 12);
assert.equal(init.detectedModels.filter((m) => m.providerId === "opencode").length, 1);
assert.equal(init.detectedModels.filter((m) => m.providerId === "antigravity").length, 4);

/* 4. Verify add/remove, select, fallback, effort, execution mode, and filter */
assert.equal(store.selectModel("persona:raw@minimax:MiniMax-M4"), true);
assert.equal(store.getState().selectedModelId, "persona:raw@minimax:MiniMax-M4");

assert.equal(store.removeModel("persona:raw@minimax:MiniMax-M4"), true);
assert.equal(store.getState().selectedModelId, "orchestrator-gemini-neon-medium");
assert.equal(store.selectModel("persona:raw@minimax:MiniMax-M4"), false);

assert.equal(store.addModel("persona:raw@minimax:MiniMax-M4"), true);
assert.equal(store.selectModel("persona:raw@minimax:MiniMax-M4"), true);

assert.equal(store.setEffort("High"), true);
assert.equal(store.getState().effort, "High");

assert.equal(store.setExecMode("auto"), true);
assert.equal(store.getState().execMode, "auto");

/* 5. Verify live adapter sync appends newly detected models and preserves enabled flags */
store.removeModel("persona:raw@chatgpt:gpt-6-luna");
const countAfterSync = store.syncFromAdapter([
  { modelName: "persona:raw@chatgpt:gpt-6-luna", displayName: "GPT-6 Luna", providerId: "antigravity" },
  { modelName: "custom:qwen3-coder-32b", displayName: "Qwen 3 Coder 32B", providerId: "opencode" }
]);
assert.equal(countAfterSync, 18);
const snap = store.getState();
assert.equal(snap.detectedModels.find((m) => m.modelName === "persona:raw@chatgpt:gpt-6-luna").enabled, false);
const qwen = snap.detectedModels.find((m) => m.modelName === "custom:qwen3-coder-32b");
assert.ok(qwen);
assert.equal(qwen.familyId, "qwen");
assert.equal(qwen.iconStatus, "DESIGN");
assert.equal(qwen.enabled, true);

/* 6. Verify rendered HTML anchors + inline SVG on Orchestrator row */
const pickerHtml = api.renderModelPickerHtml(snap);
const orchMatch = pickerHtml.match(/data-testid="model-selector-orchestrator"[\s\S]*?<\/button>/);
assert.ok(orchMatch && orchMatch[0].includes("<svg ") && orchMatch[0].includes("agy-model-logo"), "Orchestrator row must render real inline SVG family icon");
for (const tid of [
  "model-selector-panel",
  "model-selector-header",
  "model-selector-header-refresh",
  "model-selector-scroll-container",
  "model-selector-effort-group-row",
  "model-selector-orchestrator",
  "model-selector-custom-item",
  "model-selector-view-usage",
  "model-selector-add-custom-model"
]) {
  assert.ok(pickerHtml.includes(`data-testid="${tid}"`), `Missing picker data-testid=${tid}`);
}

const effortHtml = api.renderEffortSubmenuHtml(snap);
assert.ok(effortHtml.includes('data-testid="model-selector-effort-header"'));
assert.ok(effortHtml.includes('data-testid="model-selector-effort-option"'));

const execHtml = api.renderExecModeMenuHtml(snap);
assert.ok(execHtml.includes("Request Review"));
assert.ok(execHtml.includes("From settings"));

const popupHtml = api.renderCustomPopupHtml(store);
for (const tid of [
  "custom-api-model-popup",
  "provider-resource-list",
  "provider-resource-filter",
  "api-keys-section",
  "api-keys-form",
  "api-keys-status-badge",
  "model-selector-api-key-note"
]) {
  assert.ok(popupHtml.includes(`data-testid="${tid}"`), `Missing popup data-testid=${tid}`);
}

const quotaCtxHtml = api.renderQuotaAndContextHtml(snap);
for (const tid of [
  "model-quota-panel",
  "models-quota-section",
  "quota-progress-circle",
  "model-quota-refreshing",
  "model-warning-icon",
  "context-usage-indicator",
  "context-usage-popover",
  "context-usage-panel",
  "thinking-collapsible-content"
]) {
  assert.ok(quotaCtxHtml.includes(`data-testid="${tid}"`), `Missing quota/context data-testid=${tid}`);
}

/* 7. Verify verbatim captured SVG glyphs (no HTML character lookalikes) */
for (const [name, expectedSha] of [
  ["refresh", "3fc4d4c7"],
  ["chevronRight", "26969a89"],
  ["keyboardArrowDown", "154fe426"],
  ["check", "8c0754e8"],
  ["speed", "7c043b63"],
  ["info", "1cb0d6b5"],
  ["add", "9d9c3f55"],
  ["close", "f6c0ab8e"],
  ["lock", "efff5134"],
  ["lockOpen", "556ec13c"]
]) {
  assert.equal(api.UI_GLYPHS[name].sha8, expectedSha, `Glyph ${name} path hash mismatch`);
  assert.ok(api.renderGlyphSvg(name).includes(`data-glyph-sha="${expectedSha}"`));
}
assert.ok(pickerHtml.includes('data-glyph-sha="3fc4d4c7"'), "Picker refresh must use verbatim RefreshIcon SVG");
assert.ok(pickerHtml.includes('data-glyph-sha="26969a89"'), "Picker rows must use verbatim ChevronRightRounded SVG");
assert.ok(pickerHtml.includes('data-glyph-sha="7c043b63"'), "View Usage must use verbatim SpeedIcon SVG");
assert.ok(pickerHtml.includes('data-glyph-sha="8c0754e8"'), "Selected row must use verbatim CheckIcon SVG");
assert.ok(pickerHtml.includes('data-glyph-sha="9d9c3f55"'), "Add Custom must use verbatim AddIcon SVG");
assert.ok(pickerHtml.includes('data-action="modelpop.lock.toggle"'), "Picker must include Lock Model toggle row");
assert.ok(pickerHtml.includes("Lock Model"), "Picker must label Lock Model row");
assert.ok(!pickerHtml.includes("&#8250;") && !pickerHtml.includes("&#8635;") && !pickerHtml.includes("&#10003;"), "No HTML entity lookalike glyphs allowed");

/* 8. Verify grouped family submenus (no 25-row flat wall) + Lock Model toggle + View Usage wiring */
const groups = api.groupCustomModels(snap.detectedModels);
const groupKeys = groups.map((g) => g.key);
assert.ok(groupKeys.includes("kali") && groupKeys.includes("openai") && groupKeys.includes("minimax") && groupKeys.includes("deepseek"),
  "Enabled custom models must group cleanly into Kali/GPT/MiniMax/DeepSeek submenus");
const customTriggerCount = (pickerHtml.match(/data-submenu-type="family"/g) || []).length;
assert.equal(customTriggerCount, groups.length, "Main picker must render 1 compact submenu trigger per family group, not a flat wall");
assert.ok(!pickerHtml.includes("MiniMax M2.5"), "Individual MiniMax models must live inside MiniMax flyout submenu, not flat in main picker");
const minimaxFlyout = api.renderFamilySubmenuHtml(snap, "minimax");
assert.ok(minimaxFlyout.includes("MiniMax M2.5") && minimaxFlyout.includes("MiniMax M4"), "MiniMax flyout must list all enabled MiniMax models");
const orchFlyout = api.renderOrchestratorSubmenuHtml(snap);
assert.ok(orchFlyout.includes("Orchestrator Model") && orchFlyout.includes('data-submenu-type="effort"') && !orchFlyout.includes("Reasoning Effort"), "Orchestrator flyout must list base models with cascading effort submenu");

assert.equal(store.getState().modelLocked, false);
assert.equal(store.toggleModelLock(), true);
assert.equal(store.getState().modelLocked, true);
assert.ok(api.renderModelPickerHtml(store.getState()).includes('data-glyph-sha="efff5134"'), "Locked state must render verbatim LockIcon SVG");
assert.equal(store.toggleModelLock(), false);

/* 9. Verify GET /api/providers 11-provider live hydration & brand icons */
const hydratedCount = store.hydrateProviders({
  providers: [
    { slug: "antigravity", display_name: "Antigravity", enabled: true, has_credentials: true, models: [] },
    { slug: "gemini-cli", display_name: "Gemini CLI", enabled: true, has_credentials: true, models: ["gemini-2.5-pro"] },
    { slug: "ai-studio", display_name: "AI Studio", enabled: true, has_credentials: false, models: [] },
    { slug: "claude-code", display_name: "Claude Code", enabled: true, has_credentials: true, models: [] },
    { slug: "minimax-code", display_name: "MiniMax Code", enabled: true, has_credentials: true, models: [] },
    { slug: "opencode", display_name: "OpenCode", enabled: true, has_credentials: true, models: [] },
    { slug: "freebuff", display_name: "Freebuff", enabled: true, has_credentials: false, models: [] },
    { slug: "anthropic", display_name: "Anthropic API", enabled: true, has_credentials: true, models: [{ id: "claude-opus-4-6", display_name: "Claude Opus 4.6" }] },
    { slug: "openai", display_name: "OpenAI / Codex", enabled: true, has_credentials: true, models: [{ id: "o4-mini", display_name: "OpenAI o4-mini" }] },
    { slug: "openrouter", display_name: "OpenRouter", enabled: true, has_credentials: true, models: [{ id: "openrouter/auto", display_name: "OpenRouter Auto" }] },
    { slug: "custom-openai", display_name: "Custom OpenAI-Compatible", enabled: true, has_credentials: true, custom_base_url: "https://estro.local/v1", models: [{ id: "estro-coder-1", display_name: "Estro Coder 1" }] }
  ]
});
assert.equal(hydratedCount, 11);
const hydratedSnap = store.getState();
assert.equal(hydratedSnap.providersHydrated, true);
assert.equal(hydratedSnap.providers.length, 11);
assert.equal(hydratedSnap.customEndpoint, "https://estro.local/v1");
assert.equal(hydratedSnap.customApiKeyStatus, "API Key Set");
assert.ok(hydratedSnap.detectedModels.some((m) => m.modelName === "openrouter/auto" && m.providerId === "openrouter"));
assert.ok(hydratedSnap.detectedModels.some((m) => m.modelName === "estro-coder-1" && m.providerId === "custom-openai"));
const hydratedPicker = api.renderModelPickerHtml(hydratedSnap);
assert.ok(hydratedPicker.includes('data-family-group="openrouter"'), "Hydrated OpenRouter models must render OpenRouter family group");
assert.ok(hydratedPicker.includes('data-family-group="custom-openai"'), "Hydrated Custom OpenAI-Compatible models must render Custom API family group");
assert.ok(api.renderFamilySubmenuHtml(hydratedSnap, "openrouter").includes("OpenRouter Auto"));
assert.ok(api.renderFamilySubmenuHtml(hydratedSnap, "custom-openai").includes("Estro Coder 1"));
assert.equal(api.renderCustomPopupHtml(store).includes("OpenRouter"), true);
assert.equal(api.renderCustomPopupHtml(store).includes("Custom OpenAI-Compatible"), true);

/* 10. Verify Wave 66b exact 1:1 live AG model picker rows, full-color icons, and View Usage flyout */
const liveHtml = api.renderLiveModelPickerHtml(hydratedSnap);
const expectedOrder = [
  "Gemini Neon",
  "Gemini Carbon",
  "Orchestrator",
  "Claude Sonnet 5.5",
  "Gemini Helium",
  "Gemini Hydrogen",
  "Kali Catgirl",
  "Kali Neon",
  "Kali Helium",
  "MiniMax",
  "ChatGPT",
  "AI Studio",
  "OpenCode",
  "View Usage"
];
let prevIdx = -1;
for (const lbl of expectedOrder) {
  const idx = liveHtml.indexOf(lbl, prevIdx + 1);
  assert.ok(idx > prevIdx, `Live picker missing or out-of-order row: ${lbl}`);
  prevIdx = idx;
}
assert.ok(!liveHtml.includes("Lock Model"), "Live picker must not render invented Lock Model row");
assert.ok(!liveHtml.includes("Manage Custom Models"), "Live picker must not render invented Manage Custom Models row");
assert.ok(!liveHtml.includes("csg-model-group-count"), "Live picker must not render count badges on provider rows");
assert.ok(liveHtml.includes("#EA4335") && liveHtml.includes("#FBBC04") && liveHtml.includes("#34A853") && liveHtml.includes("#4285F4") && liveHtml.includes("#d97757") && liveHtml.includes("#10a37f") && liveHtml.includes("#8b5cf6") && liveHtml.includes("#e23b7c"),
  "Live picker must render full-color brand icons (Gemini 4-color, Claude coral, OpenAI teal, OpenCode purple, MiniMax waveform)");

const usageHtml = api.renderUsageFlyoutHtml({
  quotas: [
    { label: "Gemini Neon", remainingFraction: 0.84, resetsIn: "3h 12m" },
    { label: "Claude Sonnet 5.5", remainingFraction: 0.22, resetsIn: "1h 45m" }
  ]
});
assert.ok(usageHtml.includes("<span>Usage</span>") && !usageHtml.includes("Model Usage") && !usageHtml.includes("Live quota"),
  "Usage flyout header must be plain Usage with no invented right-side label");
assert.ok(usageHtml.includes("agy-usage-matrix") && usageHtml.includes("agy-usage-ring"),
  "Usage flyout must render 1:1 AG agy-usage-matrix with circular SVG rings");
assert.ok(usageHtml.includes("G 5h") && usageHtml.includes("G Wk") && usageHtml.includes("C 5h") && usageHtml.includes("C Wk"));
assert.ok(usageHtml.includes("84%") && usageHtml.includes('data-reset="3h 12m"') && usageHtml.includes("(3h 12m)"),
  "Usage flyout must expose compact reset duration in data-reset and title tooltip");
assert.ok(!/resets?\s+in/i.test(usageHtml), "Usage flyout must not emit invented 'Resets in' text");
assert.ok(usageHtml.includes("22%") && usageHtml.includes("agy-usage-ring-yellow"));
const fallbackUsageHtml = api.renderUsageFlyoutHtml(null);
assert.ok(fallbackUsageHtml.includes("Quota unknown") && !fallbackUsageHtml.includes("100%") && !fallbackUsageHtml.includes("Loading usage"),
  "Usage flyout fallback must show Quota unknown (never fake 100% green bars or Loading usage)");

/* 11. Verify Wave 68 + 71 + 73 grouped multi-account usage headers, sibling resets, remainingFraction <= 0.01, five_hour/weekly, quotas[] dedup */
const multiAcctPayload = {
  quotas: [
    { label: "Gemini (5h)", remainingFraction: 1.0 },
    { label: "Claude (5h)", remainingFraction: 0.9 }
  ],
  antigravity: [
    { label: "Primary Account", brand: "Gemini", g_5h: 0.005, g_5h_reset: "2d 4h", g_wk: 0.73, c_5h: 0.9, c_5h_reset: "3h 10m" },
    { label: "Secondary Account", brand: "Gemini", g_5h: 0.55, c_5h: 0.4 }
  ],
  providers: [
    { id: "minimax", label: "MiniMax", five_hour: 0.88, weekly: 0.62 }
  ]
};
const dedupRows = api.extractUsageRows(multiAcctPayload);
assert.equal(dedupRows.length, 7, "extractUsageRows must skip legacy quotas[] when antigravity[] is non-empty (5 agy + 2 provider = 7 rows)");
assert.ok(!dedupRows.some((r) => r.group === "Model Quotas"), "Legacy Model Quotas duplicates must be skipped when antigravity[] is present");
const multiAcctUsage = api.renderUsageFlyoutHtml(multiAcctPayload);
assert.ok(multiAcctUsage.includes("Antigravity") && multiAcctUsage.includes("Providers") && multiAcctUsage.includes("agy-usage-cols-4") && multiAcctUsage.includes("agy-usage-cols-2"),
  "Usage flyout must render Antigravity 4-col and Providers 2-col matrix sections");
assert.ok(multiAcctUsage.includes("1%") && multiAcctUsage.includes("agy-usage-ring-red"), "remainingFraction 0.005 must render 1% red ring, not 50% green");
assert.ok(multiAcctUsage.includes('data-reset="2d 4h"') && multiAcctUsage.includes('data-reset="3h 10m"'), "Sibling g_5h_reset/c_5h_reset must render in data-reset");
assert.ok(multiAcctUsage.includes("88%") && multiAcctUsage.includes("62%"), "Provider five_hour and weekly fields must render");
assert.ok(multiAcctUsage.includes("5h") && multiAcctUsage.includes("Wk"));
assert.ok(multiAcctUsage.includes("max-h-[min(72vh,520px)]"), "Usage flyout must clamp height and scroll");

/* 12. Verify Wave 70 + 71: ONLY ONE divider, [New (i)] pill, REAL Kali webp icon, zero header in provider flyouts, effort flyout attrs, humanized labels */
const sepCount = (liveHtml.match(/role="separator"/g) || []).length;
assert.equal(sepCount, 1, "Live picker must have ONLY ONE divider (right above View Usage)");
assert.ok(liveHtml.includes('data-agy-new-badge="1"') && liveHtml.includes('<span>New</span><span class="inline-flex h-3 w-3'),
  "Info icon (i) must sit INSIDE the New pill");
assert.ok(liveHtml.includes('<img src="data:image/webp;base64,UklGRjQG') && liveHtml.includes('data-agy-model-logo="kali"'),
  "Kali rows must emit bare <img data-agy-model-logo=\"kali\" src=\"data:image/webp;base64,...\"> matching real AG live.js:11650");
assert.ok(!liveHtml.includes("grad_kali_flame"), "Fake orange fire flame must be removed");
assert.equal(api.BUNDLED_PERSONAS.length, 4);
assert.ok(api.BUNDLED_PERSONAS.some((p) => p.id === "kali-catgirl" && p.modelId === "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash"));
assert.ok(api.BUNDLED_PERSONAS.some((p) => p.id === "kali-neon" && p.modelId === "persona:kali-neon@minimax:MiniMax-M4"));
assert.ok(api.BUNDLED_PERSONAS.some((p) => p.id === "kali-epsilon" && p.baseModel === "glm-5.3"));
assert.ok(liveHtml.includes("MiniMax M4 Medium"), "Kali Neon live row must show MiniMax M4 Medium");
for (const legacy of ["kali-beta", "kali-epsilon", "kali-gamma"]) {
  const row = api.ADAPTER_DETECTED_SEED.find((m) => m.modelName.includes(legacy));
  assert.ok(row && row.pickerHidden === true, `Legacy ${legacy} must have pickerHidden=true`);
}
const mmSub = api.renderLiveProviderSubmenuHtml(hydratedSnap, "minimax");
assert.ok(!mmSub.includes("csg-model-picker-header"), "Provider flyout must have ZERO header row");
assert.ok(mmSub.indexOf("MiniMax M4") < mmSub.indexOf("MiniMax M2.5"), "MiniMax submenu must be newest-first (M4 -> M2.5)");
assert.equal(api.humanizeModelLabel("gpt-5.4-mini"), "GPT-5.4 Mini");
assert.equal(api.humanizeModelLabel("o3"), "o3");
assert.equal(api.humanizeModelLabel("codex-mini-latest"), "Codex Mini Latest");
assert.equal(api.humanizeModelLabel("gemini-3-flash"), "Gemini 3 Flash");
assert.equal(api.humanizeModelLabel("gemini-2.5-pro"), "Gemini 2.5 Pro");
assert.deepEqual(api.getThinkingLevelsForModel("persona:kali-epsilon@minimax:MiniMax-M3.1-Flash"), ["Low", "High", "Max"]);
const liveEffortHtml = api.renderEffortSubmenuHtml(hydratedSnap, { live: true, modelId: "gemini-neon" });
assert.ok(liveEffortHtml.includes("Reasoning Effort") && liveEffortHtml.includes('data-agy-effort-flyout="1"') &&
  liveEffortHtml.includes('aria-label="Reasoning effort"') && liveEffortHtml.includes('agy-model-selector-effort-flyout'),
  "Live effort flyout must match real AG attributes");

/* 13. Verify Wave 80 shared window.__CSG_USAGE_CACHE__ read/write */
globalThis.window = globalThis.window || {};
globalThis.window.__CSG_USAGE_CACHE__ = { data: multiAcctPayload, at: Date.now() };
const sharedRead = api.readSharedUsageCache();
assert.ok(sharedRead && Array.isArray(sharedRead.antigravity) && sharedRead.antigravity.length === 2,
  "readSharedUsageCache must read window.__CSG_USAGE_CACHE__ populated by profile_dropdown.js");
api.writeSharedUsageCache({ antigravity: [{ label: "Updated", brand: "Gemini", g_5h: 0.77 }] });
assert.equal(globalThis.window.__CSG_USAGE_CACHE__.data.antigravity[0].label, "Updated");

/* 14. Verify narrow/mobile viewport positionFlyout never overlaps model picker */
const prevInnerW = globalThis.window.innerWidth;
const prevInnerH = globalThis.window.innerHeight;
globalThis.window.innerWidth = 390;
globalThis.window.innerHeight = 844;
function makeMockEl(rect, attrs = {}) {
  const styleMap = {};
  const attrMap = Object.assign({}, attrs);
  return {
    isConnected: true,
    offsetWidth: rect.width,
    offsetHeight: rect.height,
    style: {
      position: "",
      left: "",
      top: "",
      maxHeight: "",
      maxWidth: "",
      overflowX: "",
      overflowY: "",
      overscrollBehavior: "",
      transformOrigin: "",
      getPropertyValue(k) { return styleMap[k] || ""; },
      setProperty(k, v) { styleMap[k] = v; }
    },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrMap, k); },
    getAttribute(k) { return attrMap[k] ?? null; },
    setAttribute(k, v) { attrMap[k] = String(v); },
    getBoundingClientRect() { return rect; }
  };
}
const mobilePop = makeMockEl({ left: 8, right: 382, top: 460, bottom: 760, width: 374, height: 300 });
const mobileFly = makeMockEl({ left: 0, right: 340, top: 0, bottom: 200, width: 340, height: 200 }, { "data-agy-usage-flyout": "1" });
api.positionFlyout(mobileFly, mobilePop, mobilePop);
const mobileTop = parseFloat(mobileFly.style.top);
const mobileMaxH = parseFloat(mobileFly.style.maxHeight);
const mobileBottom = mobileTop + Math.min(200, mobileMaxH);
assert.equal(mobileFly.getAttribute("data-side"), "top", "Narrow viewport Usage flyout must stack above model picker when roomier");
assert.ok(mobileBottom <= 460, `Usage flyout bottom (${mobileBottom}) must not overlap model picker top (460)`);
assert.ok(mobileTop >= 56, `Usage flyout top (${mobileTop}) must stay below mobile top margin (56)`);

/* 15. Verify narrow/mobile <=480px positionPanelAboveTrigger centers panel with equal 12px insets */
const mobileAnchor = makeMockEl({ left: 33, right: 180, top: 760, bottom: 788, width: 147, height: 28 });
const mobilePanel = makeMockEl({ left: 0, right: 349, top: 0, bottom: 300, width: 349, height: 300 });
globalThis.window.innerWidth = 390;
globalThis.window.innerHeight = 844;
api.positionPanelAboveTrigger(mobilePanel, mobileAnchor, { side: "top", align: "start", gap: 6, margin: 8 });
assert.equal(mobilePanel.style.left, "12px", "Mobile <=480px panel must have 12px left inset");
assert.equal(mobilePanel.style.right, "12px", "Mobile <=480px panel must have 12px right inset");
assert.equal(mobilePanel.style.width, "366px", "Mobile <=480px panel width must be vw - 24px");
assert.equal(mobilePanel.getAttribute("data-align"), "center", "Mobile <=480px panel must set data-align=center");

/* 16. Verify formatResetLabel returns compact durations without invented 'Resets in' */
assert.equal(api.formatResetLabel("3h 12m"), "3h 12m");
assert.equal(api.formatResetLabel("Resets in 2d 4h"), "2d 4h");
assert.ok(!/resets?\s+in/i.test(api.renderUsageFlyoutHtml(multiAcctPayload)), "Multi-account usage flyout must contain zero 'Resets in' copy");

/* 17. Verify non-live View Usage row carries data-submenu-type=usage for click/pointerenter */
assert.ok(pickerHtml.includes('data-testid="model-selector-view-usage" data-submenu-type="usage"'),
  "View Usage row must carry data-submenu-type=usage");

/* 18. Verify Orchestrator submenu lists ALL models including Kali Catgirl/Neon/Helium & Gemini Carbon, and selecting persists base model */
const orchFull = api.renderOrchestratorSubmenuHtml(store.getState());
for (const expectedName of [
  "Gemini Neon", "Gemini Carbon", "Claude Sonnet 5.5", "Gemini Helium", "Gemini Hydrogen",
  "Kali Catgirl", "Kali Neon", "Kali Helium"
]) {
  assert.ok(orchFull.includes(expectedName), `Orchestrator submenu missing ${expectedName}`);
}
assert.equal(store.setOrchestratorBaseModel("gemini-carbon", "High"), true);
assert.equal(store.getState().orchestratorBaseModel, "gemini-carbon");
assert.equal(store.getState().selectedModelId, "orchestrator:gemini-carbon");
assert.equal(store.getState().effort, "High");
assert.equal(api.resolveModelDisplay(store.getState(), "orchestrator:gemini-carbon").full, "Orchestrator Gemini Carbon High");

/* 19. Verify Kali base model submenu supports ALL personas (including kali-catgirl) + Gemini Carbon + MiniMax targets */
const catgirlSub = api.renderKaliBaseModelSubmenuHtml(store.getState(), "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash");
assert.ok(catgirlSub.includes('data-agy-kali-flyout="kali-catgirl"'), "Kali base submenu must keep kali-catgirl persona id");
assert.ok(catgirlSub.includes('data-model-id="persona:kali-catgirl@native:gemini-4-carbon"'), "Kali submenu must include Gemini Carbon target");
assert.ok(catgirlSub.includes('data-model-id="persona:kali-catgirl@minimax:MiniMax-M4"'), "Kali submenu must target kali-catgirl for MiniMax M4");
assert.equal(store.selectModel("persona:kali-catgirl@native:gemini-4-carbon"), true);
assert.equal(store.getState().selectedModelId, "persona:kali-catgirl@native:gemini-4-carbon");
assert.equal(store.selectModel("persona:kali-catgirl@minimax:MiniMax-M4"), true);

globalThis.window.innerWidth = prevInnerW;
globalThis.window.innerHeight = prevInnerH;

console.log("[PASS] test_modelpop.mjs (11 providers, 17 models, 4 bundled personas, Gemini Carbon, Kali Catgirl, Orchestrator base model selection & persistence, REAL Kali icon, 1 divider, [New (i)] pill, Wave 80 shared usage cache, all checklist anchors verified)");
