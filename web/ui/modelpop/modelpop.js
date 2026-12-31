/*
 * CantSeeGravity Model Picker, Execution Modes, Reasoning Effort &
 * VSCode-style Custom API Auto-Detect Add/Remove Popup.
 *
 * Data-driven from:
 *   - parity/dom/menus/05_model_picker.json & 10_execution_mode_menu.json
 *   - parity/dom/geometry.json (viewport 1829x983)
 *   - parity/reverse/bundles/main.js (J.ModelProvider, data-testid="model-selector-*")
 *   - src/providers/csg_provider_table.c (7 providers)
 *   - src/adapter/csg_tool_adapter.h (16 imported custom models)
 *
 * Integration contract:
 *   - Settings Models pane (@ui-settings):
 *       window.CSGModelPop.openCustomPopup({ providerId })
 *       window.CSGModelPop.getState() -> { selectedModelId, effort, execMode, detectedModels[] }
 *       window.CSGModelPop.setModelEnabled(modelName, enabled)
 *       Events: 'csg:modelpop:change' and 'csg:settings:models-sync'
 *   - Orchestrator runtime:
 *       selectedModelId matches exact adapter model_name (or built-in id) passed to provider.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.CSGModelPop = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SPRITE_URL = "../assets/sprite.svg";

  /* Exact captured rects from parity/dom/geometry.json & menu captures (1829x983) */
  const CAPTURED_RECTS = Object.freeze({
    viewport: { w: 1829, h: 983 },
    modelTrigger: { x: 690, y: 916, w: 227.7, h: 28, centerX: 804, centerY: 930 },
    modelPickerPanel: { x: 690, y: 690, w: 354, h: 222 },
    modelPickerCompact: { x: 690, y: 716, w: 354, h: 196 },
    modelHeader: { x: 695, y: 695, w: 344, h: 24 },
    modelHeaderRefresh: { x: 1011, y: 695, w: 20, h: 20 },
    effortSubmenu: { x: 1048, y: 720, w: 176, h: 124 },
    execTrigger: { x: 1307.3, y: 916, w: 78.7, h: 28, centerX: 1347, centerY: 930 },
    execModeMenu: { x: 980, y: 737, w: 406, h: 173 },
    customPopup: { x: 595, y: 246, w: 640, h: 480 }
  });

  const ICON_METRICS = Object.freeze({ boxPx: 14, gapPx: 6 });

  /* Full-color brand SVGs embedded directly so standalone ES imports never fall back to monochrome */
  let _geminiLogoUid = 0;
  function buildGemini4ColorSvg() {
    const p = "agy-gem-" + (++_geminiLogoUid) + "-";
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
  const GEMINI_4COLOR_SVG = buildGemini4ColorSvg();

  const CLAUDE_CORAL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo agy-model-logo">' +
    '<path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"/></svg>';

  const OPENAI_TEAL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="chatgpt" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#10a37f" class="shrink-0 select-none agy-openai-logo agy-model-logo">' +
    '<path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="#10a37f"/></svg>';

  const MINIMAX_WAVE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="minimax" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" class="shrink-0 select-none agy-minimax-logo agy-model-logo">' +
    '<defs><linearGradient id="grad_mm_wave" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff6b6b"/><stop offset="50%" stop-color="#e23b7c"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs>' +
    '<rect x="0.5" y="0.5" width="23" height="23" rx="5" fill="#000000"/>' +
    '<rect x="3.5" y="9" width="2.4" height="6" rx="1.2" fill="url(#grad_mm_wave)"/>' +
    '<rect x="7.1" y="6" width="2.4" height="12" rx="1.2" fill="url(#grad_mm_wave)"/>' +
    '<rect x="10.7" y="8" width="2.4" height="8" rx="1.2" fill="url(#grad_mm_wave)"/>' +
    '<rect x="14.3" y="4.5" width="2.4" height="15" rx="1.2" fill="url(#grad_mm_wave)"/>' +
    '<rect x="17.9" y="8.5" width="2.4" height="7" rx="1.2" fill="url(#grad_mm_wave)"/>' +
    '</svg>';

  const OPENCODE_PURPLE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="opencode" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#8b5cf6" fill-rule="evenodd" class="shrink-0 select-none agy-opencode-logo agy-model-logo">' +
    '<path d="M16 6H8v12h8V6zm4 16H4V2h16v20z"/></svg>';

  /* Verbatim KALI_LOGO_DATA_URI from /home/dev/src/agentic-patches/patches/antigravity/live.js:11648 */
  const KALI_LOGO_DATA_URI =
    "data:image/webp;base64,UklGRjQGAABXRUJQVlA4WAoAAAAQAAAAIwAAIwAAQUxQSMoCAAABoGjbtilJ2ufecNm2rUTZtq22bdu2bdu2bZtpR8S79+xGqP4gIiYAmQ12fHwUDACxZgcYbN8CKxaAFEwE0Re3wKL13FGQAolYg1nJddjvB/6+J2xBDEaVIoQr0m+QfPGjebAFEEQemYAwllMDPnDW06/1hcnP4OyG9kBpGZ3/ZNfry156MArJC5O1rBPafU5t+PH6S+76/o+Pz4HN71HWDMaRTCV/v++onfcu41dfbofNZ1SSnIHLWfnheetmz/vg/tv45WdFMHkczjS3oMvXdy3fvtPKhVsWr3+26YdX20Nyu59JXgqUfLN1y767r5i/dvFZbPj9FhjJ6U06Vg4Gdv160V7777Vq3v6/3fttbfmRsDndx1SKtyKEi56fe/BeOy874LID7mmqKl8Mm8usJjr+1BIGT1+15q53fqqq01SgDd8MgMkBRadff8sKiEHndz93zBoEz8ch2QRZLUpqfOBV/8ckL8kFxlprAMBiI70ya5q7w2TL1eI0BllU/XtxSAFEzP0MMtHz3XBBIOjwMV0mxwsQsrYQIRRVUf/n+UNnCCC5iLFWABhsplN651k5CeN2nW2yWYOM4ZbtIziDSUd6z28eSisPg/mfEaDlxF0vfOC1z3/864XOeIz86d40VcmAVf1gAIGZecP3jv9XNg5El6N37Yoz6b1TZf1gGAhGP6ukOuecd6w+ZUZbiMWh9CTTvAcCYHYNfeCV2fWv6zuhtIlKBvx1ACwQfY8pZY7qvONOuIYBfcDfS2AA9Kyhc857r6rqvXNKXY2bmHTKrxe07d25TVwiVyaVuQefHzkU3T+hNt46tWj6lClTJo1Aj+WHXfbA61/9VlZRWfbLp89etmdxtxjQ94TjFw8tmlBSPG7EwE6QaPN23QeOnTRz3vxZk8b079gyJoAIILF4IhELC7KbUCgUCoetILNYK8gqgIggV5EMeQJWUDggRAMAAJARAJ0BKiQAJAA+bSiSRaQiIZcd/ZhABsS2AGKD/j3TkMuHO6uSh82c5rbAeYD9Gv2O9Wb2AeTl1gHoJ/pL6ZnsXfuH6Pl2p/Wug/WB2BVGNIDSBfAOfNzY/SvsD/yz+xek77B/Qt/TcUw8fT6XPzuqPrZ3u+/1c8GplrlKli+SEHkcTtCxv8x29y8c0L0qJzxlxuoAAP71sUChI54yPcXyuxBLTLRja41uuq1NbgH4srDYQoYtQaRgkU+zg/d/pOw+sJUvjlh+ztPDq/Tzihw8+VNGRu+hoQ7y9tSbpke2emGa/443v/kc4gxIUm8vWhj45PM2nkHh8y9Ca56HU2Dak4j7k6BqpFRJ0dc6CHO0vSlPf8FID+0FKGSKVyV0SBRg+ASi+xwjaRUVQ9Yir5Hx9ab7dbtkWb1MYBr4YD8Itv/6BxtMbGNzdkDt+nLbhQQocj7C5ON+ps0HifYQxVNWeVP/YwOgHg12NIb9pmRF4rzOQ+ndQIs/W2GLiEyB17yNkKIqrb/tlIqtfuUyfywfiG8TlaUScqk48yrmdptPqWvtBnWfT65WElolSHbwTRm4RaXNjZo9jdhLnVweneBTn77Jek5gXNzTZhOEWzDMT2rsBmoVLxQovTVY631d2Qi0w9wVbGjjzr3AlOOHGrU+nzjEeNAIsMvgkpf0hDsYwjTpn0zbyPZ+4hcTjzAGR1/oCqikAwk2LMThyGNT5nL0yS5EuPfigTtAl8CTgCc9ATs3KZkuxgT4XMzeVdO6HXwp5hezv8ccX0rtPVuGwP/A2azs0Hf7t0hf5hmIemiTJRKQlH9i/4u4fYobzn5btPXsxk7gARZyAR3FVGLp0VP/nZWXYsB7CDbWn/4kQex4/CMPLMuQMLhzYeojRn/3h+GCt0Ar+L9Pn7118X45WfNgrNeO7uAs8wF/ohhkLBTjXxl/1rf7fef88rHYyWMYAbB3flhT2ccF1dZ+y6o+//ks8m8Bd3oSd0o+WR+J3RrMYpYqVaHX5yL8MgxEgM+KfhfvSBcBtnHe/n0iJjklpbTuaJcZSzEhyhcW9LnEPEILklmsdon+BH3zgzIw33h/z//7Qffgn/17K6hrZKCJpT0YAAAA";

  const KALI_LOGO_SVG =
    '<img src="' + KALI_LOGO_DATA_URI + '" data-icon="" data-agy-model-logo="kali" aria-hidden="true" alt="" width="14" height="14" draggable="false" class="shrink-0 select-none agy-kali-logo agy-model-logo" />';

  const DEEPSEEK_BLUE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="deepseek" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#4d6bfe" class="shrink-0 select-none agy-deepseek-logo agy-model-logo">' +
    '<path d="M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2z" fill="#4d6bfe"/></svg>';

  const AISTUDIO_CLEAN_SVG = buildGemini4ColorSvg();

  const INLINE_BRAND_SVGS = Object.freeze({
    gemini: GEMINI_4COLOR_SVG,
    google: GEMINI_4COLOR_SVG,
    orchestrator: GEMINI_4COLOR_SVG,
    aistudio: AISTUDIO_CLEAN_SVG,
    "ai-studio": AISTUDIO_CLEAN_SVG,
    "gemini-cli": GEMINI_4COLOR_SVG,
    claude: CLAUDE_CORAL_SVG,
    anthropic: CLAUDE_CORAL_SVG,
    "claude-code": CLAUDE_CORAL_SVG,
    openai: OPENAI_TEAL_SVG,
    chatgpt: OPENAI_TEAL_SVG,
    codex: OPENAI_TEAL_SVG,
    minimax: MINIMAX_WAVE_SVG,
    "minimax-code": MINIMAX_WAVE_SVG,
    opencode: OPENCODE_PURPLE_SVG,
    kali: KALI_LOGO_SVG,
    deepseek: DEEPSEEK_BLUE_SVG
  });

  let BRAND_SVGS = null;
  if (typeof window !== "undefined" && window.CSGBrandFamilySvgs) {
    BRAND_SVGS = window.CSGBrandFamilySvgs;
  } else if (typeof require === "function") {
    try { BRAND_SVGS = require("./brand_family_svgs.js"); } catch (_) { BRAND_SVGS = null; }
  }
  let svgInstanceSeq = 0;

  /*
   * Model family icon registry.
   * Every family carries a real inline SVG path extracted verbatim from
   * parity/reverse/bundles/main.js (never a text fallback, never an external img).
   * Shared box: 16x16px, 6px gap (.csg-family-icon.agy-model-logo).
   */
  const MODEL_FAMILIES = Object.freeze({
    antigravity: {
      familyId: "antigravity",
      displayName: "Darkmatter",
      spriteIconId: "csg-icon-72",
      status: "PARITY",
      viewBox: "0 0 400 400",
      svgPath: "",
      accent: "#909bf5"
    },
    google: {
      familyId: "google",
      displayName: "Google Gemini",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M480-100q-5.62,0-10.23-3.81t-6.62-9.81q-16.62-63.54-48.88-119.65T335.69-335.69T233.27-414.27T113.23-463.15q-5.62-2-9.42-6.62T100-480t3.81-10.23t9.42-6.62q63.92-16.62 120.04-48.88t102.42-78.58t78.58-102.42t48.88-120.04q2-5.62 6.42-9.42T480-860t10.12,3.81t6.12,9.42q17.23,63.92 49.5,120.04t78.58,102.42t102.42,78.58t120.04,48.88q5.62,2 9.42,6.62T860-480t-3.81,10.23t-9.42,6.62q-63.92,16.62-120.04,48.88T624.31-335.69T545.73-233.27T496.85-113.62q-2,6-6.62,9.81T480-100Z",
      accent: "#4285F4"
    },
    anthropic: {
      familyId: "anthropic",
      displayName: "Anthropic Claude",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z",
      accent: "#d97757"
    },
    openai: {
      familyId: "openai",
      displayName: "OpenAI GPT",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M162.12-82.12Q130-114.23 130-160t32.12-77.88T240-270q12.85,0 25.23,3.19t23.38,8.58l79.31-98.69Q343-384.08 333.54-417.69t-3.85-67.61L214.46-523.46q-15.08,24.23-39.73,38.85T120-470q-45.77,0-77.88-32.12T10-580t32.12-77.88T120-690t77.88,32.12T230-580q0,3.54-0.19,5.92t-0.19,4.77l114.85,39.92Q361-560 389.89-581.92t66.27-28.15V-732.85q-38.62-9.08-62.38-39.04T370-840q0-45.77 32.12-77.88T480-950t77.88,32.12T590-840q0,38.15-24.08,68.11t-62.08,39.04v122.77q37.38,6.23 66.08,28.15t45.61,52.54l114.85-39.92q-0.38-2.77-0.38-4.96t0-5.73q0-45.77 32.12-77.88T840-690t77.88,32.12T950-580t-32.12,77.88T840-470q-30.08,0-55.04-14.62t-39.42-38.85L630.31-485.31q5.62,34-3.85,67.31t-34.38,60.69l79.31,98.08q11-5 23.38-7.88T720-270q45.77,0 77.88,32.12T830-160T797.88-82.12T720-50T642.12-82.12T610-160q0-18.85 6.12-36.38t18.27-32.15L555.08-328Q521-307.69 479.88-307.69T404.31-328l-78.69,99.46q11.77,14.62 18.08,32.15T350-160q0,45.77-32.12,77.88T240-50T162.12-82.12Z",
      accent: "#10a37f"
    },
    deepseek: {
      familyId: "deepseek",
      displayName: "DeepSeek",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M200-140q-38.27,0-54.4-34.15t7.79-63.54L380-513.08V-760H332.31q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T332.31-820H627.69q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T627.69-760H580v246.92L806.61-237.69q23.92,29.38 7.79,63.54T760-140H200Zm0-60H760L520-492V-760H440v268L200-200ZM480-480Z",
      accent: "#4d6bfe"
    },
    glm: {
      familyId: "glm",
      displayName: "GLM",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96Z",
      accent: "#3b82f6"
    },
    kimi: {
      familyId: "kimi",
      displayName: "Kimi",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M263-161.54l57.31-246.77L128.85-574.23l252.61-21.92L480-828.84l98.54,232.69l252.61,21.92L639.69-408.31L697-161.54L480-292.46L263-161.54Z",
      accent: "#a855f7"
    },
    xai: {
      familyId: "xai",
      displayName: "xAI Grok",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z",
      accent: "#e5e7eb"
    },
    minimax: {
      familyId: "minimax",
      displayName: "MiniMax",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M390-136.16q-47.92,0-82.42-33.19t-37.96-80.5q-55-8.38-91.54-50.31t-36.54-98.31q0-19.69 5.12-38.91T162-473.46q-12.15-17.62-18.23-38.11t-6.08-43.04q0-57.56 37.88-99.55T269.39-703q-0.38-1.54-0.38-3.08t0-3.46q1.85-48.31 36.96-81.69T390-824.61q27.54,0 49.08,10.77T480-783.38q19.15-19.69 40.62-30.46T570-824.61q48.38,0 83.27,33.27T690-710.15q0,1.92 0,3.46t-0.38,3.08q55.92,6.85 94.31,48.96t38.38,100.04q0,22.55-6.27,43.04t-18.42,38.11q10.23,16.85 15.54,36.07t5.31,38.93q0,57.38-36.85,99t-92.23,49.62q-3.46,47.31-37.46,80.5T570-136.16q-27.69,0-49.27-10.46T480-177.16q-19.77,20.08-41.23,30.54T390-136.16Z",
      accent: "#f97316"
    },
    opencode: {
      familyId: "opencode",
      displayName: "OpenCode",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M240-294.23L54.23-480L240-665.77L282.15-624L138.77-480L282.15-336L240-294.23ZM411.46-160.69l-56.77-17.85L548.54-799.31l57.15,17.85L411.46-160.69ZM720-294.23L677.85-336L821.23-480L677.85-624L720-665.77L905.77-480L720-294.23Z",
      accent: "#22c55e"
    },
    freebuff: {
      familyId: "freebuff",
      displayName: "Freebuff",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M216.77-535.15l88,37.23q16.31-32.62 34.77-63.04t40.69-59.89l-58.69-11.38q-3.08-0.77-5.96,0.19t-5.19,3.27l-93.62,93.62Zm135.85,74.92l113.62,113q44.69-18.69 92.69-51.69t91.15-76.15q67.31-67.31 104.11-146.65T790.61-785q-83.92-0.38-163.39,36.42T480.46-644.46q-43.15,43.15-76.15,91.35t-51.69,92.88Z",
      accent: "#eab308"
    },
    qwen: {
      familyId: "qwen",
      displayName: "Qwen",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M450-177.23V-462.77L200-607.54v278.62q0,3.08 1.54,5.77t4.62,4.62L450-177.23Zm60,0L753.85-318.54q3.08-1.92 4.62-4.62t1.54-5.77V-607.54L510-462.77v285.54ZM480-514.46L727-657.23L486.15-796.54q-3.08-1.92-6.15-1.92t-6.15,1.92L233-657.23L480-514.46Z",
      accent: "#6366f1"
    },
    mistral: {
      familyId: "mistral",
      displayName: "Mistral",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Z",
      accent: "#f59e0b"
    },
    llama: {
      familyId: "llama",
      displayName: "Meta Llama",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M180-140V-320.85q0-29.84 21.24-51.03t51.07-21.19H707.69q29.83,0 51.07,21.24T780-320.77V-140H180ZM365.77-448.46q-77.09,0-131.43-54.34T180-634.23t54.34-131.43T365.77-820H594.23q77.09,0 131.43,54.34T780-634.23T725.66-502.8T594.23-448.46H365.77Z",
      accent: "#0ea5e9"
    },
    openrouter: {
      familyId: "openrouter",
      displayName: "OpenRouter",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-383.23l36.92-15.85q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-36.92-15.23V-715.38q0-4.23-2.5-6.73t-6.35-2.5H534.92l-7.31-51.08q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92l-7.31,51.08H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-347q48-1.54 82.27-33.58t34.27-80.58q0-45.62-34.46-78.12T140-575.69V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z",
      accent: "#6366f1"
    },
    "custom-openai": {
      familyId: "custom-openai",
      displayName: "Custom OpenAI-Compatible",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M450-130V-350h60v80H830v60H510v80H450ZM130-210v-60H350v60H130ZM290-370v-80H130v-60H290v-80h60v220H290Zm160-80v-60H830v60H450ZM610-610V-830h60v80H830v60H670v80H610ZM130-690v-60H510v60H130Z",
      accent: "#94a3b8"
    },
    puter: {
      familyId: "puter",
      displayName: "Puter",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Z",
      accent: "#38bdf8"
    }
  });

  const PUTER_FALLBACK_MODELS = Object.freeze([
    Object.freeze({
      id: "gpt-5-nano",
      modelName: "puter:gpt-5-nano",
      displayName: "GPT-5 Nano",
      familyId: "openai",
      providerId: "puter",
      free: true,
      badges: Object.freeze(["Puter", "Free"])
    }),
    Object.freeze({
      id: "gpt-4o",
      modelName: "puter:gpt-4o",
      displayName: "GPT-4o",
      familyId: "openai",
      providerId: "puter",
      free: true,
      badges: Object.freeze(["Puter", "Free"])
    }),
    Object.freeze({
      id: "claude-sonnet-4-5",
      modelName: "puter:claude-sonnet-4-5",
      displayName: "Claude Sonnet 4.5",
      familyId: "anthropic",
      providerId: "puter",
      free: true,
      badges: Object.freeze(["Puter", "Free"])
    }),
    Object.freeze({
      id: "gemini-2.5-flash",
      modelName: "puter:gemini-2.5-flash",
      displayName: "Gemini 2.5 Flash",
      familyId: "google",
      providerId: "puter",
      free: true,
      badges: Object.freeze(["Puter", "Free"])
    }),
    Object.freeze({
      id: "deepseek-chat",
      modelName: "puter:deepseek-chat",
      displayName: "DeepSeek Chat",
      familyId: "deepseek",
      providerId: "puter",
      free: true,
      badges: Object.freeze(["Puter", "Free"])
    })
  ]);

  const HOVER_OPEN_DELAY_MS = 75;
  const HOVER_CLOSE_DELAY_MS = 180;

  function normalizePuterModel(entry) {
    if (!entry) return null;
    const rawId = typeof entry === "string"
      ? entry.trim()
      : String(entry.id || entry.model || entry.modelName || entry.slug || "").trim();
    if (!rawId) return null;
    const stripped = rawId.replace(/^puter[:/]/i, "").trim();
    if (!stripped) return null;
    const disp = (typeof entry === "object" && (entry.displayName || entry.name || entry.label))
      ? String(entry.displayName || entry.name || entry.label).trim()
      : humanizeModelLabel(stripped, stripped);
    const rawFam = (typeof entry === "object" && (entry.familyId || entry.family))
      ? String(entry.familyId || entry.family).toLowerCase()
      : "";
    const fam = rawFam && MODEL_FAMILIES[rawFam]
      ? rawFam
      : classifyFamily(stripped, disp, "puter");
    return {
      id: stripped,
      modelName: "puter:" + stripped,
      displayName: disp || stripped,
      familyId: fam,
      providerId: "puter",
      free: true,
      badges: ["Puter", "Free"]
    };
  }

  function resolvePuterModels(snap) {
    const list = snap && Array.isArray(snap.puterModels) && snap.puterModels.length > 0
      ? snap.puterModels
      : PUTER_FALLBACK_MODELS;
    const out = [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const norm = normalizePuterModel(list[i]);
      if (!norm || seen.has(norm.modelName)) continue;
      seen.add(norm.modelName);
      out.push(norm);
    }
    return out.length > 0 ? out : PUTER_FALLBACK_MODELS.map(function (m) {
      return Object.assign({}, m, { badges: m.badges.slice() });
    });
  }

  const MODELPOP_SURFACE_ID = 25; /* CSG_SURF_ID_MODELPOP */

  function shouldUseCustomModelPop() {
    try {
      const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
      return Boolean(applier && typeof applier.shouldUseCustom === "function" && applier.shouldUseCustom("modelpop"));
    } catch (_) {
      return false;
    }
  }

  function mountModelPopSurfaceAB(containerEl, opts) {
    if (!containerEl || !shouldUseCustomModelPop()) {
      return { mode: "js", mounted: false };
    }
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (!applier || typeof applier.mountSurface !== "function") {
      return { mode: "custom", mounted: false, reason: "no_mount_surface" };
    }
    const surfaceId = (opts && typeof opts.surfaceId === "number") ? opts.surfaceId : MODELPOP_SURFACE_ID;
    Promise.resolve(applier.mountSurface(surfaceId, containerEl, {
      bindEvents: Boolean(opts && opts.bindEvents),
      surface: "modelpop"
    })).catch(function () {});
    return { mode: "custom", mounted: true, surfaceId: surfaceId };
  }

  /* 11 real providers matching GET /api/providers and src/providers/csg_provider_table.c */
  const PROVIDERS = Object.freeze([
    {
      id: "antigravity",
      displayName: "Antigravity",
      familyId: "antigravity",
      baseUrl: "https://daily-cloudcode-pa.googleapis.com",
      modelsPath: "/v1internal:fetchAvailableModels",
      wire: "google-cloud-code",
      role: "primary"
    },
    {
      id: "gemini-cli",
      displayName: "Gemini CLI",
      familyId: "google",
      baseUrl: "https://cloudcode-pa.googleapis.com",
      modelsPath: "/v1internal:fetchAvailableModels",
      wire: "google-cloud-code",
      role: "primary"
    },
    {
      id: "ai-studio",
      displayName: "AI Studio",
      familyId: "google",
      baseUrl: "https://generativelanguage.googleapis.com",
      modelsPath: "/v1beta/models",
      wire: "google-genai",
      role: "rotation"
    },
    {
      id: "claude-code",
      displayName: "Claude Code",
      familyId: "anthropic",
      baseUrl: "https://api.anthropic.com",
      modelsPath: "/v1/models",
      wire: "anthropic-messages",
      role: "rotation"
    },
    {
      id: "minimax-code",
      displayName: "MiniMax Code",
      familyId: "minimax",
      baseUrl: "https://agent.minimax.io",
      modelsPath: "/mavis/api/v1/llm/v1/models",
      wire: "anthropic-messages",
      role: "rotation"
    },
    {
      id: "opencode",
      displayName: "OpenCode",
      familyId: "opencode",
      baseUrl: "https://opencode.ai",
      modelsPath: "/inference/openai/v1/models",
      wire: "openai-chat",
      role: "rotation"
    },
    {
      id: "freebuff",
      displayName: "Freebuff",
      familyId: "freebuff",
      baseUrl: "https://api.codebuff.com",
      modelsPath: "/v1/models",
      wire: "openai-chat",
      role: "rotation"
    },
    {
      id: "anthropic",
      displayName: "Anthropic API",
      familyId: "anthropic",
      baseUrl: "https://api.anthropic.com",
      modelsPath: "/v1/models",
      wire: "anthropic-messages",
      role: "api-key"
    },
    {
      id: "openai",
      displayName: "OpenAI / Codex",
      familyId: "openai",
      baseUrl: "https://api.openai.com",
      modelsPath: "/v1/models",
      wire: "openai-chat",
      role: "api-key"
    },
    {
      id: "openrouter",
      displayName: "OpenRouter",
      familyId: "openrouter",
      baseUrl: "https://openrouter.ai/api",
      modelsPath: "/v1/models",
      wire: "openai-chat",
      role: "api-key"
    },
    {
      id: "custom-openai",
      displayName: "Custom OpenAI-Compatible",
      familyId: "custom-openai",
      baseUrl: "https://api.openai.com",
      modelsPath: "/v1/models",
      wire: "openai-chat",
      role: "custom"
    }
  ]);

  /* Built-in model rows matching 05_model_picker.json and agentic-patches/patches/antigravity/ */
  const BUILTIN_MODELS = Object.freeze([
    {
      id: "gemini-neon",
      displayName: "Gemini Neon",
      effortLabel: "Medium",
      badge: "New",
      familyId: "google",
      providerId: "antigravity",
      isOrchestrator: false,
      rect: { x: 695, y: 720, w: 344, h: 24 }
    },
    {
      id: "gemini-carbon",
      displayName: "Gemini Carbon",
      effortLabel: "Medium",
      badge: "New",
      familyId: "google",
      providerId: "ai-studio",
      isOrchestrator: false,
      rect: { x: 695, y: 720, w: 344, h: 24 }
    },
    {
      id: "orchestrator-gemini-neon-medium",
      displayName: "Orchestrator",
      effortLabel: "Gemini Neon Medium",
      badge: "New",
      familyId: "antigravity",
      providerId: "antigravity",
      isOrchestrator: true,
      rect: { x: 695, y: 745, w: 344, h: 24 }
    },
    {
      id: "claude-sonnet-5-5",
      displayName: "Claude Sonnet 5.5",
      effortLabel: "Medium",
      badge: null,
      familyId: "anthropic",
      providerId: "claude-code",
      isOrchestrator: false,
      rect: { x: 695, y: 770, w: 344, h: 24 }
    },
    {
      id: "gemini-helium",
      displayName: "Gemini Helium",
      effortLabel: "Medium",
      badge: "New",
      familyId: "google",
      providerId: "antigravity",
      isOrchestrator: false,
      rect: { x: 695, y: 795, w: 344, h: 24 }
    },
    {
      id: "gemini-hydrogen",
      displayName: "Gemini Hydrogen",
      effortLabel: "Medium",
      badge: null,
      familyId: "google",
      providerId: "antigravity",
      isOrchestrator: false,
      rect: { x: 695, y: 820, w: 344, h: 24 }
    },
    {
      id: "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash",
      displayName: "Kali Catgirl",
      effortLabel: "MiniMax M3.1 Flash Medium",
      badge: "New",
      familyId: "kali",
      providerId: "minimax-code",
      isOrchestrator: false,
      isKaliPersona: true,
      rect: { x: 695, y: 845, w: 344, h: 24 }
    },
    {
      id: "persona:kali-neon@minimax:MiniMax-M4",
      displayName: "Kali Neon",
      effortLabel: "MiniMax M4 Medium",
      badge: "New",
      familyId: "kali",
      providerId: "minimax-code",
      isOrchestrator: false,
      isKaliPersona: true,
      rect: { x: 695, y: 870, w: 344, h: 24 }
    },
    {
      id: "persona:kali-helium@minimax:MiniMax-M3.1-Flash",
      displayName: "Kali Helium",
      effortLabel: "MiniMax M3.1 Flash Medium",
      badge: "New",
      familyId: "kali",
      providerId: "minimax-code",
      isOrchestrator: false,
      isKaliPersona: true,
      rect: { x: 695, y: 895, w: 344, h: 24 }
    }
  ]);

  const EFFORT_LEVELS = Object.freeze(["Low", "Medium", "High", "Max"]);

  /* 3 captured execution modes from 10_execution_mode_menu.json */
  const EXEC_MODES = Object.freeze([
    {
      id: "request-review",
      label: "Request Review",
      description: "Run commands in sandbox; ask before sensitive operations.",
      badge: null,
      rect: { x: 985, y: 764, w: 396, h: 47 }
    },
    {
      id: "auto",
      label: "Auto",
      description: "Automatically decide if commands run.",
      badge: null,
      rect: { x: 985, y: 811, w: 396, h: 47 }
    },
    {
      id: "turbo",
      label: "Turbo",
      description: "Run all commands without restrictions.",
      badge: "From settings",
      rect: { x: 985, y: 858, w: 396, h: 47 }
    }
  ]);

  /*
   * 17 imported custom models matching csg_adapter_register_imported_models()
   * and agentic-patches DEFAULT_PERSONA_ORDER:
   * 12 minimax-code, 1 opencode, 4 antigravity primary entries.
   */
  const ADAPTER_DETECTED_SEED = Object.freeze([
    { modelName: "persona:kali-beta@minimax:MiniMax-M3.1-Flash", displayName: "Kali Beta (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true, pickerHidden: true },
    { modelName: "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash", displayName: "Kali Catgirl (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-epsilon@minimax:MiniMax-M3.1-Flash", displayName: "Kali Epsilon (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true, pickerHidden: true },
    { modelName: "persona:kali-gamma@minimax:MiniMax-M3.1-Flash", displayName: "Kali Gamma (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true, pickerHidden: true },
    { modelName: "persona:kali-helium@minimax:MiniMax-M3.1-Flash", displayName: "Kali Helium (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-neon@minimax:MiniMax-M4", displayName: "Kali Neon (MiniMax M4)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@chatgpt:gpt-6-luna", displayName: "GPT-6 Luna", providerId: "antigravity", familyId: "openai", enabled: true },
    { modelName: "persona:raw@chatgpt:gpt-6.1-terra", displayName: "GPT-6.1 Terra", providerId: "antigravity", familyId: "openai", enabled: true },
    { modelName: "persona:raw@chatgpt:gpt-6.2-sol", displayName: "GPT-6.2 Sol", providerId: "antigravity", familyId: "openai", enabled: true },
    { modelName: "persona:raw@chatgpt:gpt-6.3-astra", displayName: "GPT-6.3 Astra", providerId: "antigravity", familyId: "openai", enabled: true },
    { modelName: "persona:raw@minimax:DeepSeek-Flash", displayName: "DeepSeek Flash", providerId: "minimax-code", familyId: "deepseek", enabled: true },
    { modelName: "persona:raw@minimax:MiniMax-M2.5", displayName: "MiniMax M2.5", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@minimax:MiniMax-M2.7", displayName: "MiniMax M2.7", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@minimax:MiniMax-M3", displayName: "MiniMax M3", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@minimax:MiniMax-M3.1-Flash", displayName: "MiniMax M3.1 Flash", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@minimax:MiniMax-M4", displayName: "MiniMax M4", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:raw@opencode:deepseek-v4.1-flash-free", displayName: "DeepSeek V4.1 Flash 1214 Free", providerId: "opencode", familyId: "deepseek", enabled: true }
  ]);

  function classifyFamily(modelName, displayName, providerId) {
    const s = ((modelName || "") + " " + (displayName || "")).toLowerCase();
    if (s.includes("deepseek")) return "deepseek";
    if (s.includes("minimax")) return "minimax";
    if (s.includes("claude") || s.includes("anthropic")) return "anthropic";
    if (s.includes("gemini")) return "google";
    if (s.includes("gpt") || s.includes("chatgpt") || s.includes("openai")) return "openai";
    if (s.includes("kimi") || s.includes("moonshot")) return "kimi";
    if (s.includes("glm") || s.includes("zhipu")) return "glm";
    if (s.includes("grok") || s.includes("xai")) return "xai";
    if (s.includes("qwen")) return "qwen";
    if (s.includes("mistral") || s.includes("codestral")) return "mistral";
    if (s.includes("llama")) return "llama";
    if (s.includes("orchestrator") || s.includes("antigravity")) return "antigravity";
    if (providerId === "minimax-code") return "minimax";
    if (providerId === "claude-code" || providerId === "anthropic") return "anthropic";
    if (providerId === "gemini-cli" || providerId === "ai-studio") return "google";
    if (providerId === "openai") return "openai";
    if (providerId === "openrouter") return "openrouter";
    if (providerId === "custom-openai") return "custom-openai";
    if (providerId === "opencode") return "opencode";
    if (providerId === "freebuff") return "freebuff";
    if (providerId === "puter") return "puter";
    return "antigravity";
  }

  function getFamilyIcon(familyId) {
    return MODEL_FAMILIES[familyId] || MODEL_FAMILIES.antigravity;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Verbatim Antigravity dropdown & menu item class strings from parity/dom/live_rip/dropdowns.html */
  const AGY_OVERLAY_PANEL_CLASS =
    "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] overflow-y-auto max-h-[min(var(--available-height,calc(100dvh-16px)),calc(100dvh-16px))] p-1 gap-px";

  const AGY_OVERLAY_ITEM_CLASS =
    "agy-overlay-item group w-full pr-2 pl-2 [&:has(>svg:first-child)]:pl-1.5 [&:has(>[data-icon]:first-child)]:pl-1.5 [&:has(>.material-symbols-outlined:first-child)]:pl-1.5 text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed outline-none no-focus-ring transition-colors select-none flex items-center rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground text-secondary-foreground justify-between data-[checked]:text-foreground";

  const AGY_HEADER_CLASS =
    "flex items-center justify-between gap-2 text-sm px-2 pb-1 text-muted-foreground font-medium select-none";

  function prefixSvgDefs(svg, prefix) {
    const ids = new Set();
    const re = /\bid="([^"]+)"/g;
    let m;
    while ((m = re.exec(svg)) !== null) ids.add(m[1]);
    let out = svg;
    ids.forEach(function (id) {
      out = out.split('id="' + id + '"').join('id="' + prefix + id + '"');
      out = out.split("url(#" + id + ")").join("url(#" + prefix + id + ")");
    });
    return out;
  }

  const familyIconHtmlCache = Object.create(null);

  function renderFamilyIconHtml(familyId, idPrefix) {
    const key = String(familyId || "antigravity").toLowerCase();
    if (!idPrefix && familyIconHtmlCache[key]) {
      return familyIconHtmlCache[key];
    }
    const info = getFamilyIcon(familyId);
    const externalSvgs = (typeof window !== "undefined" && window.CSGBrandFamilySvgs) || BRAND_SVGS;
    const verbatim =
      (externalSvgs && (externalSvgs[key] || externalSvgs[info.familyId])) ||
      INLINE_BRAND_SVGS[key] ||
      INLINE_BRAND_SVGS[info.familyId];
    const hasDefsId = Boolean(verbatim && verbatim.indexOf("id=") !== -1);
    let innerSvg;
    if (verbatim) {
      if (hasDefsId || idPrefix) {
        const pfx = idPrefix || ("grad_" + (++svgInstanceSeq) + "_");
        innerSvg = prefixSvgDefs(verbatim, pfx);
      } else {
        innerSvg = verbatim;
      }
    } else {
      innerSvg =
        '<svg class="agy-model-logo csg-family-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" ' +
        'viewBox="' + escapeHtml(info.viewBox) + '" fill="currentColor" aria-hidden="true">' +
        '<path d="' + escapeHtml(info.svgPath) + '"></path></svg>';
    }
    const familyCls = "agy-" + escapeHtml(key === "kali" ? "kali" : info.familyId) + "-logo";
    const out =
      '<span class="csg-family-icon agy-model-logo ' + familyCls + ' shrink-0 inline-flex items-center justify-center" data-icon="" data-testid="model-selector-icon" ' +
      'data-family="' + escapeHtml(key === "kali" ? "kali" : info.familyId) + '" data-icon-status="' + escapeHtml(info.status) + '" ' +
      'title="' + escapeHtml(key === "kali" ? "Kali" : info.displayName) + '">' +
      innerSvg +
      "</span>";
    if (!idPrefix && !hasDefsId) {
      familyIconHtmlCache[key] = out;
    }
    return out;
  }

  function createStore(initialAdapterModels) {
    const seed = Array.isArray(initialAdapterModels) ? initialAdapterModels : ADAPTER_DETECTED_SEED;
    const state = {
      selectedModelId: "orchestrator-gemini-neon-medium",
      orchestratorBaseModel: (function () {
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            return window.localStorage.getItem("csg_orchestrator_base_model") || "gemini-neon";
          }
        } catch (_) {}
        return "gemini-neon";
      })(),
      effort: "Medium",
      effortByScope: {
        direct: "Medium",
        orchestrator: "Medium"
      },
      execMode: "turbo",
      modelLocked: (function () {
        try {
          return typeof window !== "undefined" && window.localStorage
            ? window.localStorage.getItem("csg_model_locked") === "1"
            : false;
        } catch (_) {
          return false;
        }
      })(),
      pickerOpen: false,
      effortOpenFor: null,
      execMenuOpen: false,
      customPopupOpen: false,
      filterText: "",
      providerFilter: "all",
      customEndpoint: "https://api.openai.com/v1/models",
      customApiKeyStatus: "Not configured",
      syncGeneration: 0,
      providersHydrated: false,
      puterHydrated: false,
      puterModels: PUTER_FALLBACK_MODELS.map(function (m) {
        return Object.assign({}, m, { badges: m.badges.slice() });
      }),
      providers: PROVIDERS.map(function (p) {
        return {
          id: p.id,
          slug: p.id,
          displayName: p.displayName,
          familyId: p.familyId || "antigravity",
          wire: p.wire,
          role: p.role,
          authMode: p.role === "api-key" || p.role === "custom" ? "api-key" : "oauth",
          baseUrl: p.baseUrl,
          customBaseUrl: "",
          enabled: true,
          hasCredentials: p.id === "antigravity" || p.id === "minimax-code" || p.id === "opencode",
          connected: p.id === "antigravity" || p.id === "minimax-code" || p.id === "opencode",
          activeDefault: p.id === "antigravity"
        };
      }),
      detectedModels: seed.map(function (m) {
        const fam = m.familyId || classifyFamily(m.modelName, m.displayName, m.providerId);
        const iconInfo = getFamilyIcon(fam);
        return {
          modelName: m.modelName,
          displayName: m.displayName || m.modelName,
          providerId: m.providerId || "antigravity",
          familyId: fam,
          iconId: iconInfo.spriteIconId,
          iconStatus: iconInfo.status,
          enabled: m.enabled !== false,
          pickerHidden: Boolean(m.pickerHidden)
        };
      })
    };

    const listeners = [];

    function notify(reason, extra) {
      state.syncGeneration += 1;
      const snap = getState();
      for (let i = 0; i < listeners.length; i++) {
        listeners[i](snap, reason);
      }
      if (typeof window !== "undefined") {
        if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
          const detail = Object.assign({ reason: reason, state: snap }, extra || null);
          window.dispatchEvent(new CustomEvent("csg:modelpop:change", {
            detail: detail
          }));
        }
        try {
          const client = window.CSGJs2WasmClient;
          if (client && typeof client.dispatchEvent === "function") {
            Promise.resolve(client.dispatchEvent(751, 2, JSON.stringify({
              reason: String(reason || ""),
              modelId: snap.selectedModelId || "",
              pickerOpen: Boolean(snap.pickerOpen),
              execMode: snap.execMode || ""
            }))).catch(function () {});
          }
        } catch (_err) {}
      }
    }

    function getState() {
      return {
        selectedModelId: state.selectedModelId,
        orchestratorBaseModel: state.orchestratorBaseModel,
        effort: state.effort,
        effortByScope: {
          direct: state.effortByScope.direct,
          orchestrator: state.effortByScope.orchestrator
        },
        execMode: state.execMode,
        modelLocked: state.modelLocked,
        pickerOpen: state.pickerOpen,
        effortOpenFor: state.effortOpenFor,
        execMenuOpen: state.execMenuOpen,
        customPopupOpen: state.customPopupOpen,
        filterText: state.filterText,
        providerFilter: state.providerFilter,
        customEndpoint: state.customEndpoint,
        customApiKeyStatus: state.customApiKeyStatus,
        syncGeneration: state.syncGeneration,
        providersHydrated: state.providersHydrated,
        puterHydrated: state.puterHydrated,
        puterModels: state.puterModels.map(function (m) {
          return Object.assign({}, m, { badges: Array.isArray(m.badges) ? m.badges.slice() : ["Puter", "Free"] });
        }),
        providers: state.providers.map(function (p) { return Object.assign({}, p); }),
        detectedModels: state.detectedModels.map(function (m) { return Object.assign({}, m); })
      };
    }

    function syncPuterModels(models) {
      if (!Array.isArray(models) || models.length === 0) return state.puterModels.length;
      const merged = [];
      const seen = new Set();
      for (let i = 0; i < models.length; i++) {
        const norm = normalizePuterModel(models[i]);
        if (!norm || seen.has(norm.modelName)) continue;
        seen.add(norm.modelName);
        merged.push(norm);
      }
      if (merged.length === 0) return state.puterModels.length;
      state.puterModels = merged;
      state.puterHydrated = true;
      notify("puter-models-sync");
      return state.puterModels.length;
    }

    function hydrateProviders(payload) {
      const list = Array.isArray(payload)
        ? payload
        : (payload && Array.isArray(payload.providers) ? payload.providers : null);
      if (!list) return state.providers.length;

      const modelsToMerge = [];
      for (let i = 0; i < list.length; i++) {
        const raw = list[i];
        if (!raw || typeof raw !== "object") continue;
        const slug = String(raw.slug || raw.id || "").trim();
        if (!slug) continue;
        const displayName = String(raw.display_name || raw.displayName || raw.name || slug).trim();
        const wire = String(raw.wire || "openai-chat");
        const baseUrl = String(raw.default_base_url || raw.defaultBaseUrl || raw.baseUrl || "");
        const customBaseUrl = String(raw.custom_base_url || raw.customBaseUrl || "");
        const authMode = String(raw.auth_mode || raw.authMode || "auto");
        const enabled = raw.enabled !== false;
        const hasCreds = Boolean(raw.has_credentials || raw.hasCredentials || raw.connected);
        const activeDefault = Boolean(raw.active_default || raw.activeDefault);

        let entry = state.providers.find(function (p) { return p.id === slug || p.slug === slug; });
        if (entry) {
          entry.displayName = displayName || entry.displayName;
          entry.wire = wire || entry.wire;
          entry.authMode = authMode || entry.authMode;
          if (baseUrl) entry.baseUrl = baseUrl;
          entry.customBaseUrl = customBaseUrl;
          entry.enabled = enabled;
          entry.hasCredentials = hasCreds;
          entry.connected = hasCreds && enabled;
          entry.activeDefault = activeDefault;
        } else {
          const fam = classifyFamily(slug, displayName, slug);
          entry = {
            id: slug,
            slug: slug,
            displayName: displayName,
            familyId: fam,
            wire: wire,
            role: "custom",
            authMode: authMode,
            baseUrl: baseUrl,
            customBaseUrl: customBaseUrl,
            enabled: enabled,
            hasCredentials: hasCreds,
            connected: hasCreds && enabled,
            activeDefault: activeDefault
          };
          state.providers.push(entry);
        }

        if (slug === "custom-openai" && customBaseUrl) {
          state.customEndpoint = customBaseUrl;
          state.customApiKeyStatus = hasCreds ? "API Key Set" : "Configured";
        }

        const pModels = Array.isArray(raw.models) ? raw.models : [];
        for (let j = 0; j < pModels.length; j++) {
          const pm = pModels[j];
          const mid = typeof pm === "string"
            ? pm.trim()
            : String((pm && (pm.id || pm.modelName || pm.model_name || pm.name)) || "").trim();
          if (!mid) continue;
          const mLabel = typeof pm === "string"
            ? mid
            : String((pm && (pm.display_name || pm.displayName || pm.label || pm.name || mid)) || mid).trim();
          const mFam = (typeof pm === "object" && pm && (pm.familyId || pm.family))
            ? String(pm.familyId || pm.family)
            : classifyFamily(mid, mLabel, slug);
          const mEnabled = enabled && (typeof pm !== "object" || !pm || pm.enabled !== false);
          modelsToMerge.push({
            modelName: mid,
            displayName: mLabel,
            providerId: slug,
            familyId: mFam,
            enabled: mEnabled
          });
        }
      }

      state.providersHydrated = true;
      if (modelsToMerge.length > 0) {
        syncFromAdapter(modelsToMerge);
      } else {
        notify("providers-hydrated");
      }
      return state.providers.length;
    }

    function setModelLocked(locked) {
      state.modelLocked = Boolean(locked);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem("csg_model_locked", state.modelLocked ? "1" : "0");
        }
      } catch (_) {}
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:model-lock-changed", {
          detail: { locked: state.modelLocked, modelId: state.selectedModelId }
        }));
      }
      notify("model-lock-changed");
      return state.modelLocked;
    }

    function toggleModelLock() {
      return setModelLocked(!state.modelLocked);
    }

    function syncFromAdapter(adapterModels) {
      if (!Array.isArray(adapterModels)) return state.detectedModels.length;
      for (let i = 0; i < adapterModels.length; i++) {
        const src = adapterModels[i];
        if (!src || !src.modelName) continue;
        const existing = state.detectedModels.find(function (x) { return x.modelName === src.modelName; });
        const fam = src.familyId || classifyFamily(src.modelName, src.displayName, src.providerId);
        const iconInfo = getFamilyIcon(fam);
        if (existing) {
          existing.displayName = src.displayName || existing.displayName;
          existing.providerId = src.providerId || existing.providerId;
          existing.familyId = fam;
          existing.iconId = iconInfo.spriteIconId;
          existing.iconStatus = iconInfo.status;
        } else {
          state.detectedModels.push({
            modelName: src.modelName,
            displayName: src.displayName || src.modelName,
            providerId: src.providerId || "antigravity",
            familyId: fam,
            iconId: iconInfo.spriteIconId,
            iconStatus: iconInfo.status,
            enabled: src.enabled !== false
          });
        }
      }
      notify("adapter-sync");
      return state.detectedModels.length;
    }

    function setModelEnabled(modelName, enabled) {
      const target = state.detectedModels.find(function (x) { return x.modelName === modelName; });
      if (!target) return false;
      target.enabled = Boolean(enabled);
      if (!target.enabled && state.selectedModelId === modelName) {
        state.selectedModelId = "orchestrator-gemini-neon-medium";
      }
      notify(target.enabled ? "model-added" : "model-removed");
      return true;
    }

    function addModel(modelName) {
      return setModelEnabled(modelName, true);
    }

    function removeModel(modelName) {
      return setModelEnabled(modelName, false);
    }

    function extractOrchestratorBase(modelId) {
      const s = String(modelId || "");
      if (s.indexOf("orchestrator:") === 0) return s.slice("orchestrator:".length);
      if (s === "orchestrator-gemini-neon-medium") return "gemini-neon";
      if (s.indexOf("orchestrator-") === 0) return s.slice("orchestrator-".length);
      return "";
    }

    function setOrchestratorBaseModel(baseModelId, effort) {
      const baseId = String(baseModelId || "").trim();
      if (!baseId) return false;
      state.orchestratorBaseModel = baseId;
      state.selectedModelId = baseId === "gemini-neon"
        ? "orchestrator-gemini-neon-medium"
        : ("orchestrator:" + baseId);
      if (effort && EFFORT_LEVELS.indexOf(effort) !== -1) {
        state.effortByScope.orchestrator = effort;
      }
      state.effort = state.effortByScope.orchestrator || state.effort;
      state.pickerOpen = false;
      state.effortOpenFor = null;
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem("csg_orchestrator_base_model", baseId);
          window.localStorage.setItem("csg_active_model_id", state.selectedModelId);
        }
      } catch (_) {}
      notify("orchestrator-base-selected", {
        modelId: state.selectedModelId,
        orchestratorBaseModel: baseId,
        providerId: "antigravity",
        free: false
      });
      return true;
    }

    function selectModel(modelId) {
      const rawId = String(modelId || "").trim();
      if (!rawId) return false;
      if (rawId.indexOf("orchestrator:") === 0) {
        return setOrchestratorBaseModel(rawId.slice("orchestrator:".length));
      }
      const builtin = BUILTIN_MODELS.find(function (b) { return b.id === rawId; });
      const custom = state.detectedModels.find(function (d) { return d.modelName === rawId && d.enabled; });
      const livePrimary = !builtin && !custom
        ? LIVE_AG_PRIMARY_ROWS.find(function (r) { return r.id === rawId; })
        : null;
      const puter = !builtin && !custom && !livePrimary
        ? state.puterModels.find(function (p) { return p.modelName === rawId || p.id === rawId; })
        : null;
      const isKaliPersonaTarget = !builtin && !custom && !livePrimary && !puter &&
        /^persona:kali-[a-z0-9-]+@.+:.+$/i.test(rawId);
      const isAiStudioAlias = !builtin && !custom && !livePrimary && !puter && !isKaliPersonaTarget &&
        (rawId === "raw@aistudio:gemini-4-carbon" || rawId === "gemini-4-carbon" || rawId === "gemini-carbon");
      if (!builtin && !custom && !livePrimary && !puter && !isKaliPersonaTarget && !isAiStudioAlias) return false;
      state.selectedModelId = puter ? puter.modelName : rawId;
      if (/^orchestrator/i.test(String(state.selectedModelId || ""))) {
        const parsedBase = extractOrchestratorBase(state.selectedModelId);
        if (parsedBase) state.orchestratorBaseModel = parsedBase;
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem("csg_orchestrator_base_model", state.orchestratorBaseModel);
          }
        } catch (_) {}
      }
      const nextScope = /^orchestrator/i.test(String(state.selectedModelId || "")) ? "orchestrator" : "direct";
      state.effort = state.effortByScope[nextScope] || state.effort;
      state.pickerOpen = false;
      state.effortOpenFor = null;
      const extra = puter
        ? {
          modelId: puter.modelName,
          rawModelId: puter.id,
          providerId: "puter",
          free: true,
          badges: ["Puter", "Free"]
        }
        : {
          modelId: state.selectedModelId,
          orchestratorBaseModel: nextScope === "orchestrator" ? state.orchestratorBaseModel : undefined,
          providerId: builtin ? builtin.providerId : (custom ? custom.providerId : (isAiStudioAlias ? "ai-studio" : "antigravity")),
          free: false
        };
      notify("model-selected", extra);
      return true;
    }

    function setEffort(effort, scope) {
      if (EFFORT_LEVELS.indexOf(effort) === -1) return false;
      const targetScope = (scope === "orchestrator" || scope === "direct")
        ? scope
        : (/^orchestrator/i.test(String(state.selectedModelId || "")) ? "orchestrator" : "direct");
      state.effortByScope[targetScope] = effort;
      const activeScope = /^orchestrator/i.test(String(state.selectedModelId || "")) ? "orchestrator" : "direct";
      if (targetScope === activeScope) {
        state.effort = effort;
      }
      state.effortOpenFor = null;
      notify("effort-changed", { scope: targetScope, effort: effort });
      return true;
    }

    function getEffortForScope(scope) {
      if (scope === "orchestrator" || scope === "direct") {
        return state.effortByScope[scope] || state.effort;
      }
      return state.effort;
    }

    function setExecMode(modeId) {
      if (!EXEC_MODES.some(function (m) { return m.id === modeId; })) return false;
      state.execMode = modeId;
      state.execMenuOpen = false;
      notify("exec-mode-changed");
      return true;
    }

    function setFilter(text, providerId) {
      if (typeof text === "string") state.filterText = text;
      if (typeof providerId === "string") state.providerFilter = providerId;
      notify("filter-changed");
    }

    function openCustomPopup(opts) {
      state.customPopupOpen = true;
      state.pickerOpen = false;
      if (opts && opts.providerId) {
        state.providerFilter = opts.providerId;
      }
      notify("custom-popup-open");
    }

    function closeAll() {
      state.pickerOpen = false;
      state.effortOpenFor = null;
      state.execMenuOpen = false;
      state.customPopupOpen = false;
      notify("close-all");
    }

    function togglePicker() {
      state.pickerOpen = !state.pickerOpen;
      state.execMenuOpen = false;
      if (!state.pickerOpen) state.effortOpenFor = null;
      notify("picker-toggle");
    }

    function toggleExecMenu() {
      state.execMenuOpen = !state.execMenuOpen;
      state.pickerOpen = false;
      state.effortOpenFor = null;
      notify("exec-toggle");
    }

    function filteredDetectedModels() {
      const q = state.filterText.trim().toLowerCase();
      return state.detectedModels.filter(function (m) {
        if (state.providerFilter !== "all" && m.providerId !== state.providerFilter) {
          return false;
        }
        if (!q) return true;
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.modelName.toLowerCase().includes(q) ||
          m.familyId.toLowerCase().includes(q) ||
          m.providerId.toLowerCase().includes(q)
        );
      });
    }

    function subscribe(fn) {
      listeners.push(fn);
      return function () {
        const idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }

    /* Listen for bidirectional sync from @ui-settings Models pane */
    if (typeof window !== "undefined") {
      window.addEventListener("csg:settings:models-sync", function (ev) {
        const detail = ev && ev.detail;
        if (!detail) return;
        if (detail.action === "open-popup") {
          openCustomPopup({ providerId: detail.providerId || "all" });
        } else if (detail.action === "set-enabled" && detail.modelName) {
          setModelEnabled(detail.modelName, detail.enabled);
        } else if (detail.action === "sync-adapter" && Array.isArray(detail.models)) {
          syncFromAdapter(detail.models);
        }
      });
    }

    return {
      getState: getState,
      hydrateProviders: hydrateProviders,
      syncFromAdapter: syncFromAdapter,
      syncPuterModels: syncPuterModels,
      setModelEnabled: setModelEnabled,
      addModel: addModel,
      removeModel: removeModel,
      selectModel: selectModel,
      setOrchestratorBaseModel: setOrchestratorBaseModel,
      setEffort: setEffort,
      getEffortForScope: getEffortForScope,
      setExecMode: setExecMode,
      setModelLocked: setModelLocked,
      toggleModelLock: toggleModelLock,
      setFilter: setFilter,
      openCustomPopup: openCustomPopup,
      closeAll: closeAll,
      togglePicker: togglePicker,
      toggleExecMenu: toggleExecMenu,
      filteredDetectedModels: filteredDetectedModels,
      subscribe: subscribe
    };
  }

  /*
   * Verbatim Material Symbols SVG paths extracted from 05_model_picker_submenu.json
   * and parity/reverse/bundles/main.js (never HTML character lookalikes).
   */
  const UI_GLYPHS = Object.freeze({
    refresh: {
      sha8: "3fc4d4c7",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"
    },
    chevronRight: {
      sha8: "26969a89",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"
    },
    keyboardArrowDown: {
      sha8: "154fe426",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"
    },
    check: {
      sha8: "8c0754e8",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"
    },
    speed: {
      sha8: "7c043b63",
      size: 16,
      viewBox: "0 -960 960 960",
      d: "M479.04-325.92q33.58-1.08 49.27-24.23L689.64-583.84q8.59-12.93-1.95-23.47t-23.49-1.97L430.15-448.31q-23.54,15.69-25.42,48.27t19.42,53.88t54.88,20.23ZM480-780q39.46,0 75.42,7.15t70.12,22.08q12.15,4.85 24.19,17.31t6.15,23.61t-25.42,14.81t-32.31-1.19q-28.08-12.08-57.23-17.92T480-720q-133,0-226.5,93.5T160-400q0,42 11.5,83T204-240H756q23-38 33.5-79T800-404q0-28.31-5.65-58.12t-17.73-57.27q-4.85-12.77-2-24.92t13.46-20.13q9.85-7.25 21.51-4.02t16.5,14.15q17.31,37.69 25.31,74.19T860-405.23q0.62,54.31-12.23,102.65T809.08-208q-7.92,13-22.31,20.5T756-180H204q-16,0-30.19-7.69t-22.88-21.85Q128-249.54 114-296.77T100-400q0-78.38 29.74-147.37t81.19-120.85t120.99-81.82T480-780Zm4.31,295.69Z"
    },
    info: {
      sha8: "1cb0d6b5",
      size: 12,
      viewBox: "0 -960 960 960",
      d: "M450-290h60V-520H450v230Zm52.92-307.75q9.38-9.29 9.38-23.02t-9.29-23.02T480-653.07t-23.02,9.29t-9.29,23.02t9.38,23.02T480-588.46t22.92-9.29ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"
    },
    add: {
      sha8: "9d9c3f55",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"
    },
    close: {
      sha8: "f6c0ab8e",
      size: 14,
      viewBox: "0 -960 960 960",
      d: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"
    },
    lock: {
      sha8: "efff5134",
      size: 15,
      viewBox: "0 -960 960 960",
      d: "M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"
    },
    lockOpen: {
      sha8: "556ec13c",
      size: 15,
      viewBox: "0 -960 960 960",
      d: "M252.31-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85H300q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620Zm0,460H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"
    }
  });

  function renderGlyphSvg(name, sizeOverride) {
    const g = UI_GLYPHS[name];
    if (!g) return "";
    const sz = sizeOverride || g.size;
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" ' +
      'viewBox="' + g.viewBox + '" fill="currentColor" aria-hidden="true" data-glyph="' + name + '" data-glyph-sha="' + g.sha8 + '">' +
      '<path d="' + g.d + '"></path></svg>'
    );
  }

  const FAMILY_GROUP_META = Object.freeze({
    kali: { key: "kali", label: "Kali", familyId: "minimax" },
    google: { key: "google", label: "Gemini", familyId: "google" },
    anthropic: { key: "anthropic", label: "Claude", familyId: "anthropic" },
    openai: { key: "openai", label: "GPT", familyId: "openai" },
    minimax: { key: "minimax", label: "MiniMax", familyId: "minimax" },
    deepseek: { key: "deepseek", label: "DeepSeek", familyId: "deepseek" },
    kimi: { key: "kimi", label: "Kimi", familyId: "kimi" },
    glm: { key: "glm", label: "GLM", familyId: "glm" },
    xai: { key: "xai", label: "xAI", familyId: "xai" },
    qwen: { key: "qwen", label: "Qwen", familyId: "qwen" },
    mistral: { key: "mistral", label: "Mistral", familyId: "mistral" },
    llama: { key: "llama", label: "Llama", familyId: "llama" },
    opencode: { key: "opencode", label: "OpenCode", familyId: "opencode" },
    freebuff: { key: "freebuff", label: "Freebuff", familyId: "freebuff" },
    openrouter: { key: "openrouter", label: "OpenRouter", familyId: "openrouter" },
    "custom-openai": { key: "custom-openai", label: "Custom API", familyId: "custom-openai" },
    antigravity: { key: "antigravity", label: "Antigravity", familyId: "antigravity" }
  });

  const FAMILY_GROUP_ORDER = Object.freeze([
    "kali", "google", "anthropic", "openai", "minimax", "deepseek",
    "kimi", "glm", "xai", "qwen", "mistral", "llama", "opencode", "freebuff", "openrouter", "custom-openai", "antigravity"
  ]);

  function classifyModelGroupKey(m) {
    const raw = ((m && m.modelName) || "") + " " + ((m && m.displayName) || "");
    if (/persona:kali-/i.test(raw) || /^\s*kali\b/i.test((m && m.displayName) || "")) {
      return "kali";
    }
    const fam = (m && m.familyId) || classifyFamily(m && m.modelName, m && m.displayName, m && m.providerId);
    return FAMILY_GROUP_META[fam] ? fam : "antigravity";
  }

  function groupCustomModels(enabledModels) {
    const buckets = {};
    const list = Array.isArray(enabledModels) ? enabledModels : [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m || m.enabled === false) continue;
      const gkey = classifyModelGroupKey(m);
      if (!buckets[gkey]) buckets[gkey] = [];
      buckets[gkey].push(m);
    }
    const groups = [];
    for (let i = 0; i < FAMILY_GROUP_ORDER.length; i++) {
      const gkey = FAMILY_GROUP_ORDER[i];
      if (buckets[gkey] && buckets[gkey].length > 0) {
        const meta = FAMILY_GROUP_META[gkey] || { key: gkey, label: gkey, familyId: "antigravity" };
        groups.push({
          key: meta.key,
          label: meta.label,
          familyId: meta.familyId,
          models: buckets[gkey]
        });
      }
    }
    return groups;
  }

  /* Verbatim bundled personas from agentic-patches/patches/antigravity/personaMod.js & personas/kali-epsilon.json */
  const BUNDLED_PERSONAS = Object.freeze([
    {
      id: "kali-catgirl",
      name: "Kali Catgirl",
      modelId: "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash",
      baseModel: "MiniMax-M3.1-Flash",
      defaultBaseModel: "minimax:MiniMax-M3.1-Flash",
      defaultThinkingLevel: "medium",
      coordinatorOnly: false,
      pickerHidden: false,
      description: "Kali Catgirl (MiniMax M3.1 Flash, medium thinking): freaky, super non-overbearing, submissive and breedable catgirl persona.",
      short: "Kali Catgirl (M3.1 Flash, medium)",
      contextWindow: 512000,
      maxOutput: 128000,
      levels: ["low", "medium", "high", "max"],
      thinkingOff: false
    },
    {
      id: "kali-neon",
      name: "Kali Neon",
      modelId: "persona:kali-neon@minimax:MiniMax-M4",
      baseModel: "MiniMax-M4",
      defaultBaseModel: "minimax:MiniMax-M4",
      defaultThinkingLevel: "medium",
      coordinatorOnly: true,
      pickerHidden: false,
      description: "Kali Epsilon orchestrator (MiniMax M4, medium thinking): pure coordinator that fans out Gemini and Kali Helium subagents.",
      short: "Kali Epsilon orchestrator (M4, medium)",
      contextWindow: 400000,
      maxOutput: 128000,
      levels: ["low", "medium", "high", "max"],
      thinkingOff: false
    },
    {
      id: "kali-helium",
      name: "Kali Helium",
      modelId: "persona:kali-helium@minimax:MiniMax-M3.1-Flash",
      baseModel: "MiniMax-M3.1-Flash",
      defaultBaseModel: "minimax:MiniMax-M3.1-Flash",
      defaultThinkingLevel: "medium",
      coordinatorOnly: false,
      pickerHidden: false,
      description: "Kali Epsilon fast worker (MiniMax M3.1 Flash, medium thinking): hands-on execution worker delegated by Kali Neon.",
      short: "Kali Epsilon fast worker (M3.1 Flash, medium)",
      contextWindow: 512000,
      maxOutput: 128000,
      levels: ["low", "medium", "high", "max"],
      thinkingOff: false
    },
    {
      id: "kali-epsilon",
      name: "Kali Epsilon",
      modelId: "persona:kali-epsilon@minimax:MiniMax-M3.1-Flash",
      baseModel: "glm-5.3",
      provider: "zai",
      defaultThinkingLevel: "high",
      coordinatorOnly: false,
      pickerHidden: true,
      description: "Fast, lightweight model for quick answers and iteration.",
      short: "Fast answers",
      contextWindow: 1048576,
      maxOutput: 128000,
      levels: ["low", "high", "max"],
      thinkingOff: false
    }
  ]);

  const THINKING_LEVEL_LABELS = Object.freeze({
    off: "Off",
    light: "Light",
    low: "Low",
    standard: "Standard",
    medium: "Medium",
    extended: "Extended",
    high: "High",
    xhigh: "XHigh",
    heavy: "Heavy",
    max: "Max"
  });

  function getThinkingLevelsForModel(modelId) {
    const raw = String(modelId || "").toLowerCase();
    const persona = BUNDLED_PERSONAS.find(function (p) {
      return raw === p.modelId.toLowerCase() || raw.includes(p.id);
    });
    if (persona && Array.isArray(persona.levels) && persona.levels.length) {
      return persona.levels.map(function (lv) { return THINKING_LEVEL_LABELS[lv] || lv; });
    }
    return EFFORT_LEVELS.slice();
  }

  const LIVE_AG_PRIMARY_ROWS = Object.freeze([
    {
      id: "gemini-neon",
      displayName: "Gemini Neon",
      effortText: null,
      iconKey: "gemini",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "effort"
    },
    {
      id: "raw@aistudio:gemini-4-carbon",
      displayName: "Gemini Carbon",
      effortText: null,
      iconKey: "gemini",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "effort"
    },
    {
      id: "orchestrator-gemini-neon-medium",
      displayName: "Orchestrator",
      effortText: "Gemini Neon Medium",
      iconKey: "orchestrator",
      hasNew: true,
      hasInfo: false,
      isOrchestrator: true,
      submenuType: "orchestrator"
    },
    {
      id: "claude-sonnet-5-5",
      displayName: "Claude Sonnet 5.5",
      effortText: null,
      iconKey: "claude",
      hasNew: false,
      hasInfo: false,
      isOrchestrator: false,
      submenuType: "effort"
    },
    {
      id: "gemini-helium",
      displayName: "Gemini Helium",
      effortText: null,
      iconKey: "gemini",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "effort"
    },
    {
      id: "gemini-hydrogen",
      displayName: "Gemini Hydrogen",
      effortText: null,
      iconKey: "gemini",
      hasNew: false,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "effort"
    },
    {
      id: "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash",
      displayName: "Kali Catgirl",
      effortText: "MiniMax M3.1 Flash Medium",
      iconKey: "kali",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "kali"
    },
    {
      id: "persona:kali-neon@minimax:MiniMax-M4",
      displayName: "Kali Neon",
      effortText: "MiniMax M4 Medium",
      iconKey: "kali",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "kali"
    },
    {
      id: "persona:kali-helium@minimax:MiniMax-M3.1-Flash",
      displayName: "Kali Helium",
      effortText: "MiniMax M3.1 Flash Medium",
      iconKey: "kali",
      hasNew: true,
      hasInfo: true,
      isOrchestrator: false,
      submenuType: "kali"
    }
  ]);

  const LIVE_AG_PROVIDER_SUBMENUS = Object.freeze([
    { key: "minimax", label: "MiniMax", iconKey: "minimax", providerIds: ["minimax-code", "minimax"] },
    { key: "chatgpt", label: "ChatGPT", iconKey: "chatgpt", providerIds: ["openai", "chatgpt", "antigravity"], familyMatch: "openai" },
    { key: "aistudio", label: "AI Studio", iconKey: "aistudio", providerIds: ["ai-studio", "aistudio", "gemini-cli"] },
    { key: "opencode", label: "OpenCode", iconKey: "opencode", providerIds: ["opencode"] },
    { key: "puter", label: "Puter", iconKey: "puter", providerIds: ["puter"], badge: "Free" }
  ]);

  const LIVE_PROVIDER_FALLBACK_MODELS = Object.freeze({
    minimax: [
      { modelName: "persona:raw@minimax:MiniMax-M4", displayName: "MiniMax M4", familyId: "minimax", providerId: "minimax-code" },
      { modelName: "persona:raw@minimax:MiniMax-M3.1-Flash", displayName: "MiniMax M3.1 Flash", familyId: "minimax", providerId: "minimax-code" },
      { modelName: "persona:raw@minimax:MiniMax-M3", displayName: "MiniMax M3", familyId: "minimax", providerId: "minimax-code" },
      { modelName: "persona:raw@minimax:MiniMax-M2.7", displayName: "MiniMax M2.7", familyId: "minimax", providerId: "minimax-code" },
      { modelName: "persona:raw@minimax:MiniMax-M2.5", displayName: "MiniMax M2.5", familyId: "minimax", providerId: "minimax-code" }
    ],
    chatgpt: [
      { modelName: "persona:raw@chatgpt:gpt-6-luna", displayName: "GPT-6 Luna", familyId: "openai", providerId: "openai" },
      { modelName: "persona:raw@chatgpt:gpt-6.1-terra", displayName: "GPT-6.1 Terra", familyId: "openai", providerId: "openai" },
      { modelName: "persona:raw@chatgpt:gpt-6.2-sol", displayName: "GPT-6.2 Sol", familyId: "openai", providerId: "openai" },
      { modelName: "persona:raw@chatgpt:gpt-6.3-astra", displayName: "GPT-6.3 Astra", familyId: "openai", providerId: "openai" }
    ],
    aistudio: [
      { modelName: "raw@aistudio:gemini-4-carbon", displayName: "Gemini Carbon", familyId: "google", providerId: "ai-studio" },
      { modelName: "gemini-2.5-pro", displayName: "Gemini 2.5 Pro", familyId: "google", providerId: "ai-studio" },
      { modelName: "gemini-2.5-flash", displayName: "Gemini 2.5 Flash", familyId: "google", providerId: "ai-studio" }
    ],
    opencode: [
      { modelName: "persona:raw@opencode:deepseek-v4.1-flash-free", displayName: "DeepSeek V4.1 Flash 1214 Free", familyId: "deepseek", providerId: "opencode" }
    ]
  });

  const MODEL_TOOLTIPS = Object.freeze({
    "gemini-neon": "Gemini Neon: fast reasoning model with 1M context window. Hover to adjust reasoning effort.",
    "gemini-carbon": "Gemini Carbon: AI Studio reasoning model with 1M context window. Hover to adjust reasoning effort.",
    "raw@aistudio:gemini-4-carbon": "Gemini Carbon: AI Studio reasoning model with 1M context window. Hover to adjust reasoning effort.",
    "orchestrator-gemini-neon-medium": "Orchestrator: coordinates specialized sub-agents using the selected base model and effort.",
    "claude-sonnet-5-5": "Claude Sonnet 5.5: strong coding and analysis model. Hover to adjust reasoning effort.",
    "gemini-helium": "Gemini Helium: high-throughput coding model with extended reasoning. Hover to adjust effort.",
    "gemini-hydrogen": "Gemini Hydrogen: balanced general-purpose Gemini model. Hover to adjust reasoning effort.",
    "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash": "Kali Catgirl: hands-on security operator powered by MiniMax M3.1 Flash. Hover to pick base model.",
    "persona:kali-neon@minimax:MiniMax-M4": "Kali Neon: security persona powered by MiniMax M4. Hover to adjust reasoning effort.",
    "persona:kali-helium@minimax:MiniMax-M3.1-Flash": "Kali Helium: fast security persona powered by MiniMax M3.1 Flash. Hover to adjust effort."
  });

  function renderLiveModelPickerHtml(snap) {
    const curId = snap.selectedModelId || "orchestrator-gemini-neon-medium";
    const curEffort = (snap.effortByScope && snap.effortByScope.direct) || snap.effort || "Medium";

    let primaryRows = "";
    for (let i = 0; i < LIVE_AG_PRIMARY_ROWS.length; i++) {
      const r = LIVE_AG_PRIMARY_ROWS[i];
      const kaliMatch = r.submenuType === "kali" && r.id.match(/^persona:(kali-[a-z0-9-]+)@/i);
      const selected = r.isOrchestrator
        ? /^orchestrator/i.test(String(curId || ""))
        : (curId === r.id || (kaliMatch ? String(curId || "").indexOf("persona:" + kaliMatch[1] + "@") === 0 : false));
      const effText = r.isOrchestrator
        ? (function () {
          const baseId = snap.orchestratorBaseModel || "gemini-neon";
          const orchEff = (snap.effortByScope && snap.effortByScope.orchestrator) || curEffort;
          const baseInfo = resolveModelDisplay(snap, baseId);
          return (baseInfo && baseInfo.family ? baseInfo.family : "Gemini Neon") + " " + orchEff;
        })()
        : (r.effortText ? r.effortText : curEffort);
      const testid = r.isOrchestrator ? "model-selector-orchestrator" : "model-selector-effort-group-row";
      const showChevron = !(r.isOrchestrator && selected);
      const showInfo = r.hasInfo && !(r.isOrchestrator && selected);
      const tipText = MODEL_TOOLTIPS[r.id] || (r.displayName + ": hover to adjust reasoning effort.");
      const tipAttr = ' data-csg-tooltip="' + escapeHtml(tipText) + '"';
      const kaliAttr = r.submenuType === "kali" ? ' data-agy-kali-persona-row="1"' : "";
      primaryRows +=
        '<button type="button" role="menuitem" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="' + testid + '" data-model-id="' + escapeHtml(r.id) + '" ' +
        'data-submenu-type="' + r.submenuType + '"' + kaliAttr + ' aria-haspopup="menu" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(r.iconKey) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(r.displayName) + "</span>" +
        '<span class="csg-model-row-effort shrink-0 opacity-70 text-sm">' + escapeHtml(effText) + "</span>" +
        (r.hasNew
          ? '<span data-agy-new-badge="1" class="csg-model-row-badge bg-secondary opacity-70 flex shrink-0 items-center gap-1 rounded-full px-1.5 text-sm whitespace-nowrap"' + tipAttr + '>' +
            '<span>New</span>' +
            (showInfo ? '<span class="inline-flex h-3 w-3 flex-none items-center justify-center" data-testid="model-selector-info-icon" aria-hidden="true">' + renderGlyphSvg("info", 12) + "</span>" : "") +
            "</span>"
          : (showInfo ? '<span class="csg-model-row-info inline-flex h-3 w-3 flex-none items-center justify-center opacity-60" data-testid="model-selector-info-icon"' + tipAttr + ' aria-hidden="true">' + renderGlyphSvg("info", 12) + "</span>" : "")) +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        (showChevron ? renderGlyphSvg("chevronRight", 14) : "") +
        "</span></button>";
    }

    let providerRows = "";
    for (let i = 0; i < LIVE_AG_PROVIDER_SUBMENUS.length; i++) {
      const p = LIVE_AG_PROVIDER_SUBMENUS[i];
      const pModels = resolveLiveProviderModels(snap, p.key);
      const selected = pModels.some(function (m) { return m.modelName === curId; });
      providerRows +=
        '<button type="button" role="menuitem" class="' + AGY_OVERLAY_ITEM_CLASS + ' csg-model-group-trigger" ' +
        'data-testid="model-selector-custom-item" data-submenu-type="provider" ' +
        'data-family-group="' + escapeHtml(p.key) + '" aria-haspopup="menu" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(p.iconKey) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(p.label) + "</span>" +
        (p.badge
          ? '<span class="csg-model-row-badge csg-puter-free-badge bg-secondary opacity-70 flex shrink-0 items-center gap-1 rounded-full px-1.5 text-sm whitespace-nowrap">' + escapeHtml(p.badge) + "</span>"
          : "") +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        renderGlyphSvg("chevronRight", 14) +
        "</span></button>";
    }

    return (
      '<div role="menu" id="csg-model-selector-panel" data-side="top" data-align="start" data-open="" aria-orientation="vertical" aria-label="Select model" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-model-picker-panel min-w-64 max-w-[min(24rem,calc(100vw-16px))] !w-max" data-testid="model-selector-panel">' +
      '<div id="csg-model-selector-header" class="csg-model-picker-header ' + AGY_HEADER_CLASS + '" data-testid="model-selector-header">' +
      "<span>Model</span>" +
      '<button type="button" id="csg-model-selector-refresh" class="csg-model-picker-icon-btn agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md" data-testid="model-selector-header-refresh" ' +
      'data-action="modelpop.quota.refresh" aria-label="Refresh plan and quota" title="Refresh plan and quota">' + renderGlyphSvg("refresh", 14) + "</button>" +
      "</div>" +
      '<div id="csg-model-selector-scroll" class="csg-model-picker-scroll flex min-h-0 flex-grow flex-col overflow-y-auto overscroll-y-none scrollbar-none gap-px pb-1 pt-0" data-testid="model-selector-scroll-container">' +
      primaryRows +
      providerRows +
      "</div>" +
      '<div class="flex flex-col shrink-0">' +
      '<div id="csg-model-selector-sep" class="csg-model-sep h-px bg-border my-1 -mx-1" role="separator" aria-orientation="horizontal"></div>' +
      '<button type="button" role="menuitem" id="csg-model-selector-view-usage" class="' + AGY_OVERLAY_ITEM_CLASS + '" data-testid="model-selector-view-usage" data-submenu-type="usage" aria-haspopup="menu" data-action="modelpop.usage.open">' +
      '<span class="csg-model-row-main flex items-center gap-1.5 min-w-0 flex-1 truncate">' + renderGlyphSvg("speed", 16) + '<span class="csg-model-row-label text-sm flex-1">View Usage</span></span>' +
      '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' + renderGlyphSvg("chevronRight", 14) + "</span>" +
      "</button>" +
      "</div>" +
      "</div>"
    );
  }

  const MINIMAX_NEWEST_FIRST = Object.freeze([
    "minimax-m4-highspeed",
    "minimax-m4",
    "minimax-m3.1-flash",
    "minimax-m3",
    "minimax-m2.7",
    "minimax-m2.5",
    "deepseek-flash"
  ]);

  function minimaxSortRank(m) {
    const raw = String((m && (m.modelName || m.displayName)) || "").toLowerCase();
    for (let i = 0; i < MINIMAX_NEWEST_FIRST.length; i++) {
      if (raw.includes(MINIMAX_NEWEST_FIRST[i])) return i;
    }
    return MINIMAX_NEWEST_FIRST.length;
  }

  function resolveLiveProviderModels(snap, key) {
    if (key === "puter") {
      return resolvePuterModels(snap);
    }
    const spec = LIVE_AG_PROVIDER_SUBMENUS.find(function (p) { return p.key === key; });
    const detected = Array.isArray(snap && snap.detectedModels) ? snap.detectedModels : [];
    const matched = detected.filter(function (m) {
      if (!m || m.enabled === false || m.pickerHidden === true) return false;
      if (key === "minimax") {
        if (/persona:kali-/i.test(m.modelName || "")) return false;
        return m.providerId === "minimax-code" || m.familyId === "minimax";
      }
      if (key === "chatgpt") {
        return m.providerId === "openai" || m.familyId === "openai" || /chatgpt|gpt-/i.test(m.modelName || "");
      }
      if (key === "aistudio") {
        return m.providerId === "ai-studio" || m.providerId === "aistudio" || m.providerId === "gemini-cli";
      }
      if (key === "opencode") {
        return m.providerId === "opencode";
      }
      return spec && spec.providerIds.indexOf(m.providerId) >= 0;
    });
    const out = matched.length > 0 ? matched.slice() : (LIVE_PROVIDER_FALLBACK_MODELS[key] || []).slice();
    if (key === "minimax") {
      out.sort(function (a, b) { return minimaxSortRank(a) - minimaxSortRank(b); });
    }
    return out;
  }

  function humanizeModelLabel(modelId, displayName) {
    const raw = String(displayName || modelId || "").trim();
    if (!raw) return "";
    /* If already nicely formatted with spaces and uppercase (not a raw hyphen slug), keep it */
    if (/\s/.test(raw) && !/^[a-z0-9._:-]+$/.test(raw)) return raw;
    const stripped = raw.replace(/^persona:[^:]+:/i, "").replace(/^raw@[^:]+:/i, "").replace(/^models\//i, "");
    const known = {
      "gpt-5.4-mini": "GPT-5.4 Mini",
      "gpt-5.4": "GPT-5.4",
      "gpt-5.2-codex": "GPT-5.2 Codex",
      "gpt-5.3-codex": "GPT-5.3 Codex",
      "gpt-5-codex": "GPT-5 Codex",
      "codex-mini-latest": "Codex Mini Latest",
      "o3": "o3",
      "o3-mini": "o3-mini",
      "o4-mini": "o4-mini",
      "gemini-3-flash": "Gemini 3 Flash",
      "gemini-3-pro": "Gemini 3 Pro",
      "gemini-2.5-pro": "Gemini 2.5 Pro",
      "gemini-2.5-flash": "Gemini 2.5 Flash",
      "gemini-2.5-flash-lite": "Gemini 2.5 Flash Lite"
    };
    const low = stripped.toLowerCase();
    if (known[low]) return known[low];
    return stripped
      .split(/[-_]+/)
      .filter(Boolean)
      .map(function (tok) {
        const tl = tok.toLowerCase();
        if (tl === "gpt") return "GPT";
        if (tl === "ai") return "AI";
        if (tl === "cli") return "CLI";
        if (tl === "glm") return "GLM";
        if (/^o\d+$/i.test(tok)) return tl;
        if (/^\d/.test(tok)) return tok;
        return tok.charAt(0).toUpperCase() + tok.slice(1);
      })
      .join(" ")
      .replace(/\bGPT (\d)/g, "GPT-$1");
  }

  function renderLiveProviderRowHtml(cm, key, spec, selectedModelId) {
    const selected = selectedModelId === cm.modelName || (key === "puter" && selectedModelId === cm.id);
    const label = humanizeModelLabel(cm.modelName, cm.displayName);
    const badgesHtml = key === "puter"
      ? '<span class="csg-model-row-badge csg-puter-badge bg-secondary opacity-70 flex shrink-0 items-center rounded-full px-1.5 text-xs whitespace-nowrap">Puter</span>' +
        '<span class="csg-model-row-badge csg-puter-free-badge bg-secondary opacity-70 flex shrink-0 items-center rounded-full px-1.5 text-xs whitespace-nowrap">Free</span>'
      : "";
    return (
      '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
      'data-testid="model-selector-custom-item" data-model-id="' + escapeHtml(cm.modelName) + '" ' +
      'data-provider-id="' + escapeHtml(cm.providerId || key) + '" ' +
      (key === "puter" ? 'data-model-free="true" data-raw-model-id="' + escapeHtml(cm.id || "") + '" ' : "") +
      (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
      '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
      renderFamilyIconHtml(cm.familyId || spec.iconKey) +
      '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(label) + "</span>" +
      badgesHtml +
      "</span>" +
      '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
      (selected ? '<span class="csg-model-row-check w-4 h-4 inline-flex items-center justify-center shrink-0" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
      "</span></button>"
    );
  }

  function renderLiveProviderSubmenuHtml(snap, key, opts) {
    const spec = LIVE_AG_PROVIDER_SUBMENUS.find(function (p) { return p.key === key; });
    if (!spec) return renderFamilySubmenuHtml(snap, key);
    const list = resolveLiveProviderModels(snap, key);
    const limit = (opts && typeof opts.maxInitial === "number" && opts.maxInitial > 0)
      ? Math.min(list.length, opts.maxInitial)
      : list.length;
    const parts = new Array(limit);
    for (let i = 0; i < limit; i++) {
      parts[i] = renderLiveProviderRowHtml(list[i], key, spec, snap.selectedModelId);
    }
    return (
      '<div role="menu" data-agy-provider-flyout="' + escapeHtml(spec.key) + '" data-csg-total-items="' + list.length + '" data-side="right" data-align="start" data-open="" aria-orientation="vertical" ' +
      'aria-label="' + escapeHtml(spec.label) + ' models" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72">' +
      parts.join("") +
      "</div>"
    );
  }

  function formatResetLabel(raw) {
    if (!raw) return "";
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      const ms = raw > 1e12 ? raw : raw * 1000;
      const diffMs = Math.max(0, ms - Date.now());
      const mins = Math.round(diffMs / 60000);
      if (mins < 60) return mins + "m";
      const hrs = Math.floor(mins / 60);
      const remM = mins % 60;
      if (hrs < 24) return hrs + "h " + remM + "m";
      const days = Math.floor(hrs / 24);
      return days + "d " + (hrs % 24) + "h";
    }
    if (typeof raw === "string") {
      const s = raw.trim().replace(/^resets?\s+in\s+/i, "").trim();
      if (!s) return "";
      if (/^\d+[dhm]/i.test(s)) return s;
      const dt = Date.parse(s);
      if (Number.isFinite(dt)) {
        const diffMs = Math.max(0, dt - Date.now());
        const mins = Math.round(diffMs / 60000);
        if (mins < 60) return mins + "m";
        const hrs = Math.floor(mins / 60);
        const remM = mins % 60;
        if (hrs < 24) return hrs + "h " + remM + "m";
        const days = Math.floor(hrs / 24);
        return days + "d " + (hrs % 24) + "h";
      }
      return s;
    }
    return "";
  }

  function normalizeQuotaPct(src) {
    if (src == null) return null;
    if (typeof src === "object") {
      if (typeof src.remainingFraction === "number" && Number.isFinite(src.remainingFraction)) {
        const f = src.remainingFraction;
        if (f <= 0) return 0;
        if (f < 0.01) return 1;
        return Math.max(0, Math.min(100, Math.round(f * 100)));
      }
      const p = src.remaining_pct != null ? src.remaining_pct
        : (src.remainingPercent != null ? src.remainingPercent
          : (src.pct != null ? src.pct : src.remaining));
      if (typeof p === "number" && Number.isFinite(p)) {
        if (p <= 0) return 0;
        if (p > 0 && p <= 1) return p < 0.01 ? 1 : Math.round(p * 100);
        return Math.max(0, Math.min(100, Math.round(p)));
      }
      return null;
    }
    if (typeof src === "number" && Number.isFinite(src)) {
      if (src <= 0) return 0;
      if (src > 0 && src <= 1) return src < 0.01 ? 1 : Math.round(src * 100);
      return Math.max(0, Math.min(100, Math.round(src)));
    }
    return null;
  }

  function extractUsageRows(data) {
    const out = [];
    const seen = new Set();
    function pushRow(group, label, pct, reset, familyId) {
      const g = String(group || "").trim();
      const l = String(label || "").trim();
      const key = g.toLowerCase() + "::" + l.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ group: g, label: l, pct: pct, reset: reset, familyId: familyId });
    }
    if (data && typeof data === "object") {
      const agyList = Array.isArray(data.antigravity) ? data.antigravity : [];
      const quotas = agyList.length > 0
        ? []
        : (Array.isArray(data.quotas) ? data.quotas : (Array.isArray(data.models) ? data.models : []));
      for (let i = 0; i < quotas.length; i++) {
        const q = quotas[i];
        if (!q || typeof q !== "object") continue;
        const label = String(q.label || q.displayName || q.name || q.model || q.id || "Model");
        const group = String(q.account || q.provider || "Model Quotas");
        const pct = normalizeQuotaPct(q);
        if (pct === null) continue;
        const reset = formatResetLabel(q.resetTime || q.reset_at || q.resetsIn || q.reset_in || "");
        pushRow(group, label, pct, reset, classifyFamily(label, label, q.provider || ""));
      }
      for (let i = 0; i < agyList.length; i++) {
        const a = agyList[i];
        if (!a || typeof a !== "object") continue;
        const acctName = String(
          a.label || a.account || a.email || a.name ||
          (agyList.length > 1 ? ("Antigravity Account " + (i + 1)) : "Antigravity")
        ).trim();
        const pairs = [
          { label: (a.brand || "Gemini") + " (5h)", val: a.g_5h != null ? a.g_5h : a.g5h, siblingReset: a.g_5h_reset || a.g5hReset, fam: "gemini" },
          { label: (a.brand || "Gemini") + " (Weekly)", val: a.g_wk != null ? a.g_wk : a.gWk, siblingReset: a.g_wk_reset || a.gWkReset, fam: "gemini" },
          { label: "Claude (5h)", val: a.c_5h != null ? a.c_5h : a.c5h, siblingReset: a.c_5h_reset || a.c5hReset, fam: "claude" },
          { label: "Claude (Weekly)", val: a.c_wk != null ? a.c_wk : a.cWk, siblingReset: a.c_wk_reset || a.cWkReset, fam: "claude" }
        ];
        for (let k = 0; k < pairs.length; k++) {
          const item = pairs[k];
          if (item.val == null) continue;
          const pct = normalizeQuotaPct(item.val);
          if (pct === null) continue;
          const vObj = typeof item.val === "object" ? item.val : null;
          const reset = formatResetLabel((vObj && (vObj.resetTime || vObj.reset_at || vObj.resetsIn)) || item.siblingReset || "");
          pushRow(acctName, item.label, pct, reset, item.fam);
        }
      }
      const provList = Array.isArray(data.providers) ? data.providers : [];
      for (let i = 0; i < provList.length; i++) {
        const p = provList[i];
        if (!p || typeof p !== "object") continue;
        const baseLabel = String(p.label || p.brand || p.name || p.id || "Provider");
        const fam = classifyFamily(baseLabel, baseLabel, p.id || "");
        const fiveH = p.five_hour != null ? p.five_hour : p.h5;
        const weekly = p.weekly != null ? p.weekly : p.wk;
        if (fiveH != null || weekly != null) {
          if (fiveH != null) {
            const pct5 = normalizeQuotaPct(fiveH);
            if (pct5 !== null) {
              const v5 = typeof fiveH === "object" ? fiveH : null;
              const r5 = formatResetLabel((v5 && (v5.resetTime || v5.reset_at || v5.resetsIn)) || p.five_hour_reset || p.h5_reset || p.resetTime || p.reset_at || "");
              pushRow("Providers", weekly != null ? (baseLabel + " (5h)") : baseLabel, pct5, r5, fam);
            }
          }
          if (weekly != null) {
            const pctW = normalizeQuotaPct(weekly);
            if (pctW !== null) {
              const vW = typeof weekly === "object" ? weekly : null;
              const rW = formatResetLabel((vW && (vW.resetTime || vW.reset_at || vW.resetsIn)) || p.weekly_reset || p.wk_reset || p.resetTime || p.reset_at || "");
              pushRow("Providers", fiveH != null ? (baseLabel + " (Weekly)") : baseLabel, pctW, rW, fam);
            }
          }
        } else if (p.remaining_pct != null || p.remainingFraction != null) {
          const pct = normalizeQuotaPct(p);
          if (pct !== null) {
            const r = formatResetLabel(p.resetTime || p.reset_at || "");
            pushRow("Providers", baseLabel, pct, r, fam);
          }
        }
      }
    }
    return out;
  }

  function buildUsageRingSvg(pct) {
    const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));
    const r = 13;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - clamped / 100);
    const strokeClass =
      pct === null
        ? "stroke-current agy-usage-ring-muted"
        : pct < 10
          ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red"
          : pct < 25
            ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow"
            : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green";
    return (
      '<svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true">' +
      '<circle cx="16" cy="16" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"/>' +
      '<circle cx="16" cy="16" r="' + r + '" fill="none" class="' + strokeClass + '" stroke-width="4" stroke-linecap="butt" ' +
      'stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 16 16)"/>' +
      "</svg>"
    );
  }

  function buildUsageCellHtml(win, titlePrefix, fallbackReset) {
    const pct = normalizeQuotaPct(win);
    const rawReset = win && typeof win === "object"
      ? (win.resetTime || win.reset_at || win.resetsIn || win.reset_in || fallbackReset || "")
      : (fallbackReset || "");
    const resetShort = formatResetLabel(rawReset);
    const resetAttr = resetShort ? ' data-reset="' + escapeHtml(resetShort) + '"' : "";
    if (pct !== null) {
      const pctCls = pct <= 20
        ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn"
        : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
      const tip = (titlePrefix ? titlePrefix + ": " : "") + pct + "% left" + (resetShort ? " (" + resetShort + ")" : "");
      return (
        '<span class="agy-usage-cell tabular-nums"' + resetAttr + ' title="' + escapeHtml(tip) + '">' +
        '<span class="agy-usage-ring">' + buildUsageRingSvg(pct) + "</span>" +
        '<span class="' + pctCls + '">' + pct + "%</span>" +
        "</span>"
      );
    }
    const label = win && typeof win === "object" && win.label ? String(win.label) : "--";
    const tip = (titlePrefix ? titlePrefix + ": " : "") + (label !== "--" ? label : "quota unknown") + (resetShort ? " (" + resetShort + ")" : "");
    return (
      '<span class="agy-usage-cell tabular-nums"' + resetAttr + ' title="' + escapeHtml(tip) + '">' +
      '<span class="agy-usage-pct agy-usage-pct--label agy-usage-pct-muted" style="opacity:0.55">' + escapeHtml(label) + "</span>" +
      "</span>"
    );
  }

  function buildUsageSectionHeadHtml(title, cols, colsClass) {
    let out = '<div class="agy-usage-section-head ' + colsClass + '">';
    out += '<span class="agy-usage-section-title">' + escapeHtml(title) + "</span>";
    for (let i = 0; i < cols.length; i++) {
      out += '<span class="agy-usage-col-label">' + escapeHtml(cols[i]) + "</span>";
    }
    out += "</div>";
    return out;
  }

  function buildUsageAcctRowHtml(cfg) {
    const attrs =
      (cfg.active ? ' data-active="true"' : "") +
      (cfg.paused ? ' data-excluded="true"' : "") +
      (cfg.suspended ? ' data-suspended="true"' : "");
    const title = cfg.plan ? cfg.brand + " - " + cfg.plan : cfg.brand;
    let left =
      '<div class="agy-usage-acct-left">' +
      '<span class="agy-usage-acct-icon" aria-hidden="true">' + renderFamilyIconHtml(cfg.familyId) + "</span>" +
      '<span class="agy-usage-acct-name" title="' + escapeHtml(title) + '">' + escapeHtml(cfg.brand) + "</span>";
    if (cfg.plan) {
      left += '<span class="agy-usage-acct-dot" aria-hidden="true">\u00b7</span>';
      left += '<span class="agy-usage-acct-plan">' + escapeHtml(cfg.plan) + "</span>";
    }
    if (cfg.suspended) {
      left += '<span class="agy-usage-cooldown-badge">Susp</span>';
    } else if (cfg.paused) {
      left += '<span class="agy-usage-acct-tag">' + escapeHtml(cfg.pausedLabel || "Paused") + "</span>";
    } else if (cfg.statusTag) {
      left += '<span class="agy-usage-acct-tag">' + escapeHtml(cfg.statusTag) + "</span>";
    }
    if (Number(cfg.cooldownUntilMs) > Date.now()) {
      const cdLabel = formatResetLabel(Number(cfg.cooldownUntilMs));
      left += '<span class="agy-usage-cooldown-badge">' + escapeHtml(cdLabel || "CD") + "</span>";
    }
    left += "</div>";
    return '<div class="agy-usage-acct-row ' + cfg.colsClass + '"' + attrs + ">" + left + cfg.cells.join("") + "</div>";
  }

  function renderUsageFlyoutHtml(usageData, opts) {
    let matrixHtml = "";
    const agyRows = [];
    const provRows = [];

    if (usageData && typeof usageData === "object") {
      const rawAgy = Array.isArray(usageData.antigravity)
        ? usageData.antigravity
        : (Array.isArray(usageData.profiles)
          ? usageData.profiles
          : (Array.isArray(usageData.agy_accounts) ? usageData.agy_accounts : []));
      for (let i = 0; i < rawAgy.length; i++) {
        const a = rawAgy[i];
        if (!a || typeof a !== "object") continue;
        const statusStr = String(a.status || "").toLowerCase();
        const suspended = a.suspended === true || statusStr === "suspended";
        const paused = a.disabled === true || a.paused === true || a.inPool === false || a.in_pool === false || statusStr === "paused" || statusStr === "off" || statusStr === "disabled";
        const g5h = a.g_5h !== undefined ? a.g_5h : (a.g5h !== undefined ? a.g5h : a.gemini_5h);
        const gWk = a.g_wk !== undefined ? a.g_wk : (a.gWk !== undefined ? a.gWk : a.gemini_wk);
        const c5h = a.c_5h !== undefined ? a.c_5h : (a.c5h !== undefined ? a.c5h : a.claude_5h);
        const cWk = a.c_wk !== undefined ? a.c_wk : (a.cWk !== undefined ? a.cWk : a.claude_wk);
        agyRows.push({
          brand: String(a.brand || "Gemini"),
          plan: String(a.plan || a.tier || "").trim(),
          familyId: classifyFamily(a.brand || "Gemini", a.label || a.name || "", "antigravity"),
          active: Boolean(a.active && !paused && !suspended),
          paused: paused,
          pausedLabel: String(a.pausedLabel || "Paused"),
          suspended: suspended,
          cooldownUntilMs: Number(a.cooldownUntilMs || a.cooldown_until_ms || 0),
          cells: [
            buildUsageCellHtml(g5h, (a.label || a.brand || "Gemini") + " G 5h", a.g_5h_reset || a.g5hReset || ""),
            buildUsageCellHtml(gWk, (a.label || a.brand || "Gemini") + " G Wk", a.g_wk_reset || a.gWkReset || ""),
            buildUsageCellHtml(c5h, (a.label || a.brand || "Claude") + " C 5h", a.c_5h_reset || a.c5hReset || ""),
            buildUsageCellHtml(cWk, (a.label || a.brand || "Claude") + " C Wk", a.c_wk_reset || a.cWkReset || "")
          ]
        });
      }

      if (agyRows.length === 0) {
        const legacy = Array.isArray(usageData.quotas)
          ? usageData.quotas
          : (Array.isArray(usageData.models) ? usageData.models : []);
        if (legacy.length > 0) {
          const gemQ = legacy.find(function (q) { return q && /gemini/i.test(String(q.id || q.label || q.name || "")); }) || legacy[0];
          const claudeQ = legacy.find(function (q) { return q && /claude/i.test(String(q.id || q.label || q.name || "")); });
          agyRows.push({
            brand: "Gemini",
            plan: String(usageData.plan || usageData.tier || "").trim(),
            familyId: "gemini",
            active: true,
            paused: false,
            suspended: false,
            cooldownUntilMs: 0,
            cells: [
              buildUsageCellHtml(gemQ, (gemQ && (gemQ.label || gemQ.name)) || "Gemini 5h", ""),
              buildUsageCellHtml(null, "Gemini Weekly", ""),
              buildUsageCellHtml(claudeQ || null, (claudeQ && (claudeQ.label || claudeQ.name)) || "Claude 5h", ""),
              buildUsageCellHtml(null, "Claude Weekly", "")
            ]
          });
        }
      }

      const rawProv = usageData.providers;
      if (Array.isArray(rawProv)) {
        for (let i = 0; i < rawProv.length; i++) {
          const p = rawProv[i];
          if (!p || typeof p !== "object") continue;
          const statusStr = String(p.status || "").toLowerCase();
          const suspended = p.suspended === true || statusStr === "suspended";
          const paused = p.disabled === true || p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "paused" || statusStr === "off" || statusStr === "disabled";
          const brand = String(p.brand || p.label || p.name || p.id || "Provider");
          const h5 = p.fiveHour !== undefined ? p.fiveHour : (p.five_hour !== undefined ? p.five_hour : (p.h5 !== undefined ? p.h5 : (p.daily !== undefined ? p.daily : (p.remaining_pct !== undefined || p.remainingFraction !== undefined ? p : null))));
          const wk = p.weekly !== undefined ? p.weekly : (p.wk !== undefined ? p.wk : p.wallet);
          provRows.push({
            brand: brand,
            plan: String(p.plan || p.tier || "").trim(),
            familyId: classifyFamily(brand, brand, p.id || p.provider || ""),
            active: Boolean(p.active && !paused && !suspended),
            paused: paused,
            pausedLabel: String(p.pausedLabel || "Paused"),
            suspended: suspended,
            statusTag: !paused && !suspended && p.tag ? String(p.tag) : "",
            cooldownUntilMs: Number(p.cooldownUntilMs || p.cooldown_until_ms || 0),
            cells: [
              buildUsageCellHtml(h5, brand + " 5h", p.five_hour_reset || p.fiveHourReset || p.h5_reset || p.resetTime || p.reset_at || ""),
              buildUsageCellHtml(wk, brand + " Weekly", p.weekly_reset || p.weeklyReset || p.wk_reset || "")
            ]
          });
        }
      } else if (rawProv && typeof rawProv === "object") {
        const order = [
          ["minimax", "MiniMax"],
          ["claude", "Claude"],
          ["chatgpt", "ChatGPT"],
          ["deepseek", "DeepSeek"],
          ["aistudio", "AI Studio"],
          ["opencode", "OpenCode"],
          ["puter", "Puter"],
          ["freebuff", "Freebuff"]
        ];
        for (let oi = 0; oi < order.length; oi++) {
          const key = order[oi][0];
          const defaultBrand = order[oi][1];
          const entry = rawProv[key];
          if (!entry) continue;
          const list = Array.isArray(entry) ? entry : (Array.isArray(entry.accounts) ? entry.accounts : [entry]);
          for (let j = 0; j < list.length; j++) {
            const p = list[j];
            if (!p || typeof p !== "object") continue;
            const statusStr = String(p.status || "").toLowerCase();
            const suspended = p.suspended === true || statusStr === "suspended";
            const paused = p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "paused" || statusStr === "off";
            const u = p.quota || p.usage || p;
            const h5 = u.fiveHour !== undefined ? u.fiveHour : (u.five_hour !== undefined ? u.five_hour : (u.h5 !== undefined ? u.h5 : u.daily));
            const wk = u.weekly !== undefined ? u.weekly : (u.wk !== undefined ? u.wk : u.wallet);
            const brand = String(p.brand || defaultBrand);
            provRows.push({
              brand: brand,
              plan: String(p.plan || p.planType || "").trim(),
              familyId: classifyFamily(brand, brand, key),
              active: Boolean(p.active && !paused && !suspended),
              paused: paused,
              pausedLabel: statusStr === "off" ? "Off" : "Paused",
              suspended: suspended,
              statusTag: !paused && !suspended && p.tag ? String(p.tag) : "",
              cooldownUntilMs: Number(p.cooldownUntilMs || p.cooldown_until_ms || 0),
              cells: [
                buildUsageCellHtml(h5, brand + " 5h", ""),
                buildUsageCellHtml(wk, brand + " Weekly", "")
              ]
            });
          }
        }
      }
    }

    if (agyRows.length > 0) {
      matrixHtml += buildUsageSectionHeadHtml("Antigravity", ["G 5h", "G Wk", "C 5h", "C Wk"], "agy-usage-cols-4");
      for (let i = 0; i < agyRows.length; i++) {
        const r = agyRows[i];
        matrixHtml += buildUsageAcctRowHtml({
          familyId: r.familyId,
          brand: r.brand,
          plan: r.plan,
          active: r.active,
          paused: r.paused,
          pausedLabel: r.pausedLabel,
          suspended: r.suspended,
          cooldownUntilMs: r.cooldownUntilMs,
          cells: r.cells,
          colsClass: "agy-usage-cols-4"
        });
      }
    }

    if (provRows.length > 0) {
      matrixHtml += buildUsageSectionHeadHtml("Providers", ["5h", "Wk"], "agy-usage-cols-2");
      for (let i = 0; i < provRows.length; i++) {
        const r = provRows[i];
        matrixHtml += buildUsageAcctRowHtml({
          familyId: r.familyId,
          brand: r.brand,
          plan: r.plan,
          active: r.active,
          paused: r.paused,
          pausedLabel: r.pausedLabel,
          suspended: r.suspended,
          statusTag: r.statusTag,
          cooldownUntilMs: r.cooldownUntilMs,
          cells: r.cells,
          colsClass: "agy-usage-cols-2"
        });
      }
    }

    if (!matrixHtml) {
      const msg = opts && opts.refreshing ? "Fetching live quota..." : "Quota unknown";
      matrixHtml = '<div class="agy-menu-usage-loading">' + escapeHtml(msg) + "</div>";
    }

    return (
      '<div role="menu" data-agy-usage-flyout="1" data-side="right" data-align="start" data-open="" aria-label="Usage" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-usage-flyout agy-menu-usage-submenu max-h-[min(72vh,520px)] overflow-y-auto">' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '">' +
      "<span>Usage</span>" +
      "</div>" +
      '<div class="agy-usage-matrix">' + matrixHtml + "</div>" +
      "</div>"
    );
  }

  function renderModelPickerHtml(snap, opts) {
    if (opts && opts.live) {
      return renderLiveModelPickerHtml(snap);
    }
    const enabledCustom = snap.detectedModels.filter(function (m) { return m.enabled; });
    const familyGroups = groupCustomModels(enabledCustom);

    const builtinDomMap = {
      "gemini-neon": { domId: "csg-model-row-gemini-neon", action: "modelpop.select.gemini-neon" },
      "gemini-carbon": { domId: "csg-model-row-gemini-carbon", action: "modelpop.select.gemini-carbon" },
      "orchestrator-gemini-neon-medium": { domId: "csg-model-row-orchestrator", action: "modelpop.select.orchestrator" },
      "claude-sonnet-5-5": { domId: "csg-model-row-claude-sonnet", action: "modelpop.select.claude-sonnet-5-5" },
      "gemini-helium": { domId: "csg-model-row-gemini-helium", action: "modelpop.select.gemini-helium" },
      "gemini-hydrogen": { domId: "csg-model-row-gemini-hydrogen", action: "modelpop.select.gemini-hydrogen" },
      "persona:kali-catgirl@minimax:MiniMax-M3.1-Flash": { domId: "csg-model-row-kali-catgirl", action: "modelpop.select.kali-catgirl" },
      "persona:kali-neon@minimax:MiniMax-M4": { domId: "csg-model-row-kali-neon", action: "modelpop.select.kali-neon" },
      "persona:kali-helium@minimax:MiniMax-M3.1-Flash": { domId: "csg-model-row-kali-helium", action: "modelpop.select.kali-helium" }
    };

    let builtinRows = "";
    for (let i = 0; i < BUILTIN_MODELS.length; i++) {
      const b = BUILTIN_MODELS[i];
      const selected = b.isOrchestrator
        ? /^orchestrator/i.test(String(snap.selectedModelId || ""))
        : snap.selectedModelId === b.id;
      const testid = b.isOrchestrator ? "model-selector-orchestrator" : "model-selector-effort-group-row";
      const meta = builtinDomMap[b.id] || { domId: "csg-model-row-" + b.id, action: "modelpop.select." + b.id };
      const submenuType = b.isOrchestrator ? "orchestrator" : (b.isKaliPersona ? "kali" : "effort");
      const kaliAttr = b.isKaliPersona ? ' data-agy-kali-persona-row="1"' : "";
      builtinRows +=
        '<button type="button" role="menuitem" id="' + meta.domId + '" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="' + testid + '" data-model-id="' + escapeHtml(b.id) + '" ' +
        'data-submenu-type="' + submenuType + '"' + kaliAttr + ' aria-haspopup="menu" ' +
        'data-action="' + meta.action + '" ' +
        (selected ? 'data-checked="" aria-checked="true" ' : 'data-unchecked="" aria-checked="false" ') +
        'data-selected="' + (selected ? "true" : "false") + '">' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(b.familyId) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(b.displayName) + "</span>" +
        '<span class="csg-model-row-effort shrink-0 opacity-70 text-sm">' + escapeHtml(b.isOrchestrator ? b.effortLabel : snap.effort) + "</span>" +
        (b.badge ? '<span class="csg-model-row-badge bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-sm">' + escapeHtml(b.badge) + renderGlyphSvg("info", 12) + "</span>" : "") +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        renderGlyphSvg("chevronRight", 14) +
        "</span></button>";
    }

    let customGroupRows = "";
    for (let g = 0; g < familyGroups.length; g++) {
      const grp = familyGroups[g];
      const activeModel = grp.models.find(function (cm) { return cm.modelName === snap.selectedModelId; });
      const selected = Boolean(activeModel);
      customGroupRows +=
        '<button type="button" role="menuitem" class="' + AGY_OVERLAY_ITEM_CLASS + ' csg-model-group-trigger" ' +
        'data-testid="model-selector-custom-item" data-submenu-type="family" ' +
        'data-family-group="' + escapeHtml(grp.key) + '" aria-haspopup="menu" ' +
        (selected ? 'data-checked="" aria-checked="true" ' : 'data-unchecked="" aria-checked="false" ') +
        'data-selected="' + (selected ? "true" : "false") + '">' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(grp.familyId) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(grp.label) + "</span>" +
        (activeModel
          ? '<span class="csg-model-row-effort shrink-0 opacity-70 text-sm truncate">' + escapeHtml(activeModel.displayName) + "</span>"
          : '<span class="csg-model-group-count shrink-0 opacity-60 text-xs">' + grp.models.length + "</span>") +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        renderGlyphSvg("chevronRight", 14) +
        "</span></button>";
    }

    const isLocked = Boolean(snap.modelLocked);

    return (
      '<div role="menu" id="csg-model-selector-panel" data-side="top" data-align="start" data-open="" aria-orientation="vertical" aria-label="Select model" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-model-picker-panel min-w-64 max-w-[min(24rem,calc(100vw-16px))] !w-max" data-testid="model-selector-panel">' +
      '<div id="csg-model-selector-header" class="csg-model-picker-header ' + AGY_HEADER_CLASS + '" data-testid="model-selector-header">' +
      "<span>Model</span>" +
      '<button type="button" id="csg-model-selector-refresh" class="csg-model-picker-icon-btn agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md" data-testid="model-selector-header-refresh" ' +
      'data-action="modelpop.quota.refresh" aria-label="Refresh plan and quota" title="Refresh plan and quota">' + renderGlyphSvg("refresh", 14) + "</button>" +
      "</div>" +
      '<div id="csg-model-selector-scroll" class="csg-model-picker-scroll flex min-h-0 flex-grow flex-col overflow-y-auto overscroll-y-none scrollbar-none gap-px pb-1 pt-0" data-testid="model-selector-scroll-container">' +
      builtinRows +
      (customGroupRows ? '<div class="csg-model-sep h-px bg-border my-1 -mx-1" role="separator" aria-orientation="horizontal"></div>' + customGroupRows : "") +
      "</div>" +
      '<div id="csg-model-selector-sep" class="csg-model-sep h-px bg-border my-1 -mx-1" role="separator" aria-orientation="horizontal"></div>' +
      '<button type="button" role="menuitemcheckbox" class="' + AGY_OVERLAY_ITEM_CLASS + ' csg-model-lock-row" ' +
      'data-role="model-selector-lock-model" data-action="modelpop.lock.toggle" ' +
      'data-locked="' + (isLocked ? "true" : "false") + '" ' +
      (isLocked ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"') + '>' +
      '<span class="csg-model-row-main flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
      renderGlyphSvg(isLocked ? "lock" : "lockOpen", 15) +
      '<span class="csg-model-row-label text-sm flex-1">Lock Model</span></span>' +
      '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' +
      (isLocked ? '<span class="csg-model-row-check" data-checked="" aria-label="Locked">' + renderGlyphSvg("check", 14) + "</span>" : "") +
      "</span></button>" +
      '<button type="button" role="menuitem" id="csg-model-selector-view-usage" class="' + AGY_OVERLAY_ITEM_CLASS + '" data-testid="model-selector-view-usage" data-submenu-type="usage" aria-haspopup="menu" data-action="modelpop.usage.open">' +
      '<span class="csg-model-row-main flex items-center gap-1.5 min-w-0 flex-1 truncate">' + renderGlyphSvg("speed", 16) + '<span class="csg-model-row-label text-sm flex-1">View Usage</span></span>' +
      '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' + renderGlyphSvg("chevronRight", 14) + "</span>" +
      "</button>" +
      '<button type="button" role="menuitem" id="csg-model-selector-add-custom" class="' + AGY_OVERLAY_ITEM_CLASS + '" data-testid="model-selector-add-custom-model" data-action="modelpop.custom.add">' +
      '<span class="csg-model-row-main flex items-center gap-1.5 min-w-0 flex-1 truncate">' + renderGlyphSvg("add", 14) + '<span class="csg-model-row-label text-sm flex-1">Manage Custom Models (' + enabledCustom.length + "/" + snap.detectedModels.length + ")</span></span>" +
      '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' + renderGlyphSvg("chevronRight", 14) + "</span>" +
      "</button>" +
      "</div>"
    );
  }

  function renderOrchestratorSubmenuHtml(snap) {
    const seen = new Set();
    const baseModels = [];
    for (let i = 0; i < BUILTIN_MODELS.length; i++) {
      const b = BUILTIN_MODELS[i];
      if (!b || b.isOrchestrator) continue;
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      baseModels.push({
        id: b.id,
        displayName: b.displayName,
        familyId: b.familyId || "antigravity"
      });
    }
    const detected = Array.isArray(snap && snap.detectedModels) ? snap.detectedModels : [];
    for (let i = 0; i < detected.length; i++) {
      const m = detected[i];
      if (!m || m.enabled === false || m.pickerHidden === true) continue;
      const mid = String(m.modelName || m.id || "").trim();
      if (!mid || seen.has(mid)) continue;
      seen.add(mid);
      baseModels.push({
        id: mid,
        displayName: humanizeModelLabel(mid, m.displayName),
        familyId: m.familyId || "antigravity"
      });
    }
    const activeBase = String((snap && snap.orchestratorBaseModel) || "gemini-neon");
    const isOrchSelected = /^orchestrator/i.test(String((snap && snap.selectedModelId) || ""));
    const orchEffort = (snap && snap.effortByScope && snap.effortByScope.orchestrator) || (snap && snap.effort) || "Medium";
    let rows = "";
    for (let i = 0; i < baseModels.length; i++) {
      const b = baseModels[i];
      const orchModelId = b.id === "gemini-neon"
        ? "orchestrator-gemini-neon-medium"
        : ("orchestrator:" + b.id);
      const selected = isOrchSelected && activeBase === b.id;
      rows +=
        '<button type="button" role="menuitem" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-role="orchestrator-submenu-item" data-model-id="' + escapeHtml(orchModelId) + '" ' +
        'data-orch-base="' + escapeHtml(b.id) + '" ' +
        'data-submenu-type="effort" aria-haspopup="menu" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(b.familyId) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left">' + escapeHtml(b.displayName) + "</span>" +
        '<span class="csg-model-row-effort shrink-0 opacity-70 text-sm">' + escapeHtml(orchEffort) + "</span>" +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        renderGlyphSvg("chevronRight", 14) +
        "</span></button>";
    }
    return (
      '<div role="menu" data-agy-provider-flyout="orchestrator" data-side="right" data-align="start" data-open="" aria-orientation="vertical" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72 max-h-[min(70vh,480px)] overflow-y-auto">' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '"><span>Orchestrator Model</span></div>' +
      rows +
      "</div>"
    );
  }

  function renderKaliBaseModelSubmenuHtml(snap, personaModelId) {
    const rawId = String(personaModelId || "persona:kali-neon@minimax:MiniMax-M4");
    const personaMatch = rawId.match(/persona:(kali-[a-z0-9-]+)@/i);
    let personaId = personaMatch ? personaMatch[1].toLowerCase() : "";
    if (!personaId) {
      const bareMatch = rawId.match(/\b(kali-(?:catgirl|neon|helium|base|epsilon|gamma|beta|[a-z0-9-]+))\b/i);
      personaId = bareMatch ? bareMatch[1].toLowerCase() : "kali-neon";
    }
    const curId = (snap && snap.selectedModelId) || "";
    const nativeModels = [
      { id: "gemini-4-neon-medium", label: "Gemini Neon", iconKey: "gemini" },
      { id: "gemini-4-carbon", label: "Gemini Carbon", iconKey: "gemini" },
      { id: "gemini-4-helium-medium", label: "Gemini Helium", iconKey: "gemini" },
      { id: "gemini-4-hydrogen-medium", label: "Gemini Hydrogen", iconKey: "gemini" },
      { id: "claude-sonnet-5-5-medium", label: "Claude Sonnet 5.5", iconKey: "claude" }
    ];
    let rows = "";
    for (let i = 0; i < nativeModels.length; i++) {
      const nm = nativeModels[i];
      const targetId = "persona:" + personaId + "@native:" + nm.id;
      const selected = curId === targetId;
      rows +=
        '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="model-selector-custom-item" data-model-id="' + escapeHtml(targetId) + '" ' +
        'data-provider-id="antigravity" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(nm.iconKey) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left">' + escapeHtml(nm.label) + "</span>" +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        "</span></button>";
    }
    const providersList = Array.isArray(snap && snap.providers) ? snap.providers : [];
    for (let pIdx = 0; pIdx < LIVE_AG_PROVIDER_SUBMENUS.length; pIdx++) {
      const spec = LIVE_AG_PROVIDER_SUBMENUS[pIdx];
      const pEntry = providersList.find(function (pr) {
        return pr && spec.providerIds.indexOf(pr.id || pr.slug) !== -1;
      });
      const isConnected = spec.key === "aistudio" || spec.key === "minimax" || spec.key === "opencode" ||
        Boolean(pEntry && (pEntry.connected || pEntry.hasCredentials));
      if (!isConnected) continue;
      const pModels = resolveLiveProviderModels(snap, spec.key);
      if (!pModels.length) continue;
      if (spec.key === "aistudio") {
        rows +=
          '<button type="button" role="menuitem" class="' + AGY_OVERLAY_ITEM_CLASS + ' csg-model-group-trigger" ' +
          'data-testid="model-selector-custom-item" data-submenu-type="kali-provider" ' +
          'data-family-group="aistudio" data-kali-persona="' + escapeHtml(personaId) + '" ' +
          'data-agy-kali-nested-trigger="1" aria-haspopup="menu" aria-expanded="false">' +
          '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
          renderFamilyIconHtml(spec.iconKey) +
          '<span class="csg-model-row-label min-w-0 truncate text-sm text-left">AI Studio</span>' +
          "</span>" +
          '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
          renderGlyphSvg("chevronRight", 14) +
          "</span></button>";
        continue;
      }
      for (let mIdx = 0; mIdx < pModels.length; mIdx++) {
        const cm = pModels[mIdx];
        const rawName = String(cm.modelName || cm.id || "");
        const baseSlug = rawName.replace(/^persona:[^@]+@/i, "").replace(/^raw@/i, "");
        const targetId = "persona:" + personaId + "@" + baseSlug;
        const selected = curId === targetId || curId === rawName;
        const label = humanizeModelLabel(cm.modelName, cm.displayName);
        rows +=
          '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
          'data-testid="model-selector-custom-item" data-model-id="' + escapeHtml(targetId) + '" ' +
          'data-provider-id="' + escapeHtml(cm.providerId || spec.key) + '" ' +
          (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
          '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
          renderFamilyIconHtml(cm.familyId || spec.iconKey) +
          '<span class="csg-model-row-label min-w-0 truncate text-sm text-left">' + escapeHtml(label) + "</span>" +
          "</span>" +
          '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-70">' +
          (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
          "</span></button>";
      }
    }
    return (
      '<div role="menu" data-agy-kali-flyout="' + escapeHtml(personaId) + '" data-side="right" data-align="start" data-open="" aria-orientation="vertical" ' +
      'aria-label="Kali base models" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72">' +
      rows +
      "</div>"
    );
  }

  function renderFamilySubmenuHtml(snap, groupKey) {
    const enabledCustom = snap.detectedModels.filter(function (m) { return m.enabled; });
    const groups = groupCustomModels(enabledCustom);
    const grp = groups.find(function (g) { return g.key === groupKey; });
    if (!grp) return "";
    let rows = "";
    for (let i = 0; i < grp.models.length; i++) {
      const cm = grp.models[i];
      const selected = snap.selectedModelId === cm.modelName;
      rows +=
        '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="model-selector-custom-item" data-model-id="' + escapeHtml(cm.modelName) + '" ' +
        'data-provider-id="' + escapeHtml(cm.providerId) + '" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(cm.familyId) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left" data-testid="model-selector-row-label">' + escapeHtml(cm.displayName) + "</span>" +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        "</span></button>";
    }
    return (
      '<div role="menu" data-agy-provider-flyout="' + escapeHtml(grp.key) + '" data-side="right" data-align="start" data-open="" aria-orientation="vertical" ' +
      'aria-label="' + escapeHtml(grp.label) + ' models" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72">' +
      rows +
      "</div>"
    );
  }

  const EFFORT_DOM_IDS = Object.freeze({
    Low: "csg-effort-low",
    Medium: "csg-effort-medium",
    High: "csg-effort-high",
    Max: "csg-effort-max"
  });

  const EFFORT_ACTIONS = Object.freeze({
    Low: "modelpop.effort.low",
    Medium: "modelpop.effort.medium",
    High: "modelpop.effort.high",
    Max: "modelpop.effort.max"
  });

  const CUSTOM_ACTIONS = Object.freeze({
    edit: "modelpop.custom.edit",
    sync: "modelpop.settings.sync"
  });

  function renderEffortSubmenuHtml(snap, opts) {
    const isLive = Boolean(opts && opts.live);
    const levels = isLive && opts.modelId ? getThinkingLevelsForModel(opts.modelId) : EFFORT_LEVELS;
    const effortScope = (opts && (opts.scope === "orchestrator" || opts.scope === "direct"))
      ? opts.scope
      : ((opts && opts.modelId && /^orchestrator/i.test(String(opts.modelId))) ? "orchestrator" : "direct");
    const activeEffort = (snap && snap.effortByScope && snap.effortByScope[effortScope])
      ? snap.effortByScope[effortScope]
      : snap.effort;
    let rows = "";
    for (let i = 0; i < levels.length; i++) {
      const lv = levels[i];
      const active = activeEffort === lv;
      const domId = EFFORT_DOM_IDS[lv];
      const actionName = EFFORT_ACTIONS[lv] || ("modelpop.effort." + lv.toLowerCase());
      rows +=
        '<button type="button" role="menuitemradio"' + (domId && !isLive ? ' id="' + domId + '"' : "") +
        ' class="' + AGY_OVERLAY_ITEM_CLASS + ' px-2 py-1 gap-1.5 text-sm ' + (active ? 'text-foreground' : 'text-secondary-foreground') + '" ' +
        'data-testid="model-selector-effort-option" data-effort="' + escapeHtml(lv) + '" ' +
        'data-action="' + escapeHtml(actionName) + '" ' +
        (active ? 'data-checked="" aria-checked="true" ' : 'data-unchecked="" aria-checked="false" ') +
        'data-selected="' + (active ? "true" : "false") + '">' +
        '<span class="csg-model-row-label min-w-0 truncate text-sm">' + escapeHtml(lv) + "</span>" +
        '<span class="csg-model-row-right w-4 h-4 inline-flex items-center justify-center shrink-0 pl-1" ' + (active ? 'data-checked="" ' : "") + 'aria-hidden="true">' + (active ? renderGlyphSvg("check", 14) : "") + "</span>" +
        "</button>";
    }
    const headerTitle = "Reasoning Effort";
    const liveAttrs = isLive
      ? ' ' + 'data-' + 'testid="agy-model-selector-effort-flyout" data-agy-effort-flyout="1" aria-label="Reasoning effort"'
      : ' id="csg-effort-submenu" data-testid="model-selector-effort-group"';
    const headerAttrs = isLive
      ? ' class="csg-model-picker-header ' + AGY_HEADER_CLASS + ' font-medium" data-action="modelpop.effort.info"'
      : ' id="csg-effort-header" class="csg-model-picker-header ' + AGY_HEADER_CLASS + '" data-testid="model-selector-effort-header" data-action="modelpop.effort.info"';
    return (
      '<div role="menu"' + liveAttrs + ' data-side="right" data-align="start" data-open="" aria-orientation="vertical" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-effort-submenu agy-effort-flyout min-w-40 max-w-60">' +
      '<div' + headerAttrs + '>' +
      "<span>" + headerTitle + "</span>" +
      '<span data-testid="model-selector-effort-info" title="Controls how much thinking the model uses before answering.">' + renderGlyphSvg("info", 13) + "</span>" +
      "</div>" +
      rows +
      "</div>"
    );
  }

  const EXEC_MODE_ICON_PATHS = Object.freeze({
    "request-review": "M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
    "auto": "M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z",
    "turbo": "M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"
  });

  function renderExecModeIconSvg(modeId) {
    const pathD = EXEC_MODE_ICON_PATHS[modeId] || EXEC_MODE_ICON_PATHS.auto;
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
      '<path d="' + pathD + '"></path></svg>'
    );
  }

  function renderExecModeMenuHtml(snap) {
    const execDomMap = {
      "request-review": { domId: "csg-exec-request-review", action: "modelpop.exec.request_review" },
      "auto": { domId: "csg-exec-auto", action: "modelpop.exec.auto" },
      "turbo": { domId: "csg-exec-turbo", action: "modelpop.exec.turbo" }
    };
    let rows = "";
    for (let i = 0; i < EXEC_MODES.length; i++) {
      const m = EXEC_MODES[i];
      const checked = snap.execMode === m.id;
      const meta = execDomMap[m.id] || { domId: "csg-exec-" + m.id, action: "modelpop.exec." + m.id };
      rows +=
        '<button type="button" role="menuitemradio" aria-checked="' + (checked ? "true" : "false") + '" ' +
        (checked ? 'data-checked="" ' : 'data-unchecked="" ') +
        'id="' + meta.domId + '" class="agy-overlay-item csg-exec-mode-row" ' +
        'data-exec-mode="' + escapeHtml(m.id) + '" data-action="' + meta.action + '" data-selected="' + (checked ? "true" : "false") + '">' +
        '<span data-icon="" class="csg-exec-mode-icon flex shrink-0 items-center justify-center">' +
        renderExecModeIconSvg(m.id) +
        "</span>" +
        '<span class="csg-exec-mode-body flex min-w-0 flex-1 flex-col">' +
        '<span class="csg-exec-mode-title"><span>' + escapeHtml(m.label) + "</span>" +
        (m.badge
          ? '<span class="csg-exec-mode-badge-wrap shrink-0 whitespace-nowrap" data-testid="permissions-default-tag" data-csg-tooltip="Default from Settings -> Permissions. Click to open Settings.">' +
            '<span class="csg-model-row-badge bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5">' +
            '<span>' + escapeHtml(m.badge) + "</span>" +
            renderGlyphSvg("info", 12) +
            "</span></span>"
          : "") +
        "</span>" +
        '<span class="csg-exec-mode-desc">' + escapeHtml(m.description) + "</span>" +
        "</span>" +
        '<span class="csg-model-row-right csg-exec-mode-check ml-auto flex shrink-0 items-center justify-center w-4 h-4" aria-hidden="true">' +
        (checked ? renderGlyphSvg("check", 16) : "") +
        "</span>" +
        "</button>";
    }
    return (
      '<div role="menu" id="csg-exec-mode-menu" data-side="top" data-align="end" data-open="" aria-orientation="vertical" aria-label="Local Permissions" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-exec-mode-menu" data-testid="execution-mode-menu">' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '" role="presentation"><span>Local Permissions</span></div>' +
      rows +
      "</div>"
    );
  }

  function renderCustomPopupHtml(store) {
    const snap = store.getState();
    const list = store.filteredDetectedModels();
    const enabledCount = snap.detectedModels.filter(function (m) { return m.enabled; }).length;

    let pills =
      '<button type="button" class="agy-opencode-free-status" data-provider-filter="all" data-enabled="' +
      (snap.providerFilter === "all" ? "true" : "false") + '">All (' + snap.detectedModels.length + ")</button>";

    const providerList = Array.isArray(snap.providers) && snap.providers.length ? snap.providers : PROVIDERS;
    for (let i = 0; i < providerList.length; i++) {
      const p = providerList[i];
      const cnt = snap.detectedModels.filter(function (m) { return m.providerId === p.id; }).length;
      const connected = Boolean(p.connected || p.hasCredentials);
      pills +=
        '<button type="button" class="agy-opencode-free-status" data-provider-filter="' + escapeHtml(p.id) + '" ' +
        'data-connected="' + (connected ? "true" : "false") + '" ' +
        'data-enabled="' + (snap.providerFilter === p.id ? "true" : "false") + '">' +
        renderFamilyIconHtml(p.familyId || p.id) + " " +
        escapeHtml(p.displayName) + " (" + cnt + ")" +
        (connected ? ' <span class="csg-provider-dot" aria-label="Connected"></span>' : "") +
        "</button>";
    }

    let rows = "";
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      rows +=
        '<label class="agy-opencode-model-row" data-checked="' + (m.enabled ? "true" : "false") + '" ' +
        'data-model-name="' + escapeHtml(m.modelName) + '">' +
        '<span class="csg-model-row-main">' +
        '<input type="checkbox" class="agy-opencode-model-check" data-toggle-model="' + escapeHtml(m.modelName) + '" ' +
        (m.enabled ? "checked" : "") + "/>" +
        renderFamilyIconHtml(m.familyId) +
        '<span class="csg-model-row-label">' + escapeHtml(m.displayName) + "</span>" +
        '<span class="csg-model-row-badge">' + escapeHtml(m.providerId) + "</span>" +
        "</span>" +
        '<span class="agy-opencode-actions">' +
        '<button type="button" class="agy-opencode-action-btn" data-row-action="' + (m.enabled ? "remove" : "add") + '" ' +
        'data-model-name="' + escapeHtml(m.modelName) + '">' + (m.enabled ? "Remove" : "Add") + "</button>" +
        "</span></label>";
    }

    if (!rows) {
      rows = '<div class="csg-model-empty px-3 py-3 text-sm text-muted-foreground" data-testid="model-selector-empty">No detected models match your filter.</div>';
    }

    return (
      '<div role="dialog" id="csg-custom-model-popup" aria-label="Custom API Models" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-custom-popup" data-testid="custom-api-model-popup">' +
      '<div class="csg-custom-popup-head">' +
      "<div>" +
      '<h2 class="csg-custom-popup-title">Custom API Models</h2>' +
      '<p class="csg-custom-popup-sub">Auto-detected from adapter provider table (' + enabledCount + " enabled / " + snap.detectedModels.length + " detected)</p>" +
      "</div>" +
      '<button type="button" id="csg-custom-model-close" class="csg-model-picker-icon-btn" data-action="modelpop.popup.close" aria-label="Close">' + renderGlyphSvg("close", 14) + "</button>" +
      "</div>" +
      '<div class="csg-provider-pills" data-testid="provider-resource-list">' + pills + "</div>" +
      '<input type="text" id="csg-custom-model-filter" class="agy-opencode-filter-input" data-testid="provider-resource-filter" data-action="modelpop.custom.filter" ' +
      'placeholder="Filter detected models by name, family, or provider..." value="' + escapeHtml(snap.filterText) + '"/>' +
      '<div id="csg-custom-model-checklist" class="agy-opencode-checklist">' + rows + "</div>" +
      '<section data-testid="api-keys-section">' +
      '<form id="csg-api-keys-form" class="csg-api-key-form" data-testid="api-keys-form" data-action="modelpop.apikey.save">' +
      '<input type="text" class="agy-opencode-filter-input" name="endpoint" placeholder="Custom OpenAI/Anthropic/Gemini base URL" value="' + escapeHtml(snap.customEndpoint) + '"/>' +
      '<button type="submit" id="csg-custom-model-detect" class="agy-opencode-action-btn" data-variant="primary" data-action="modelpop.custom.detect_all">Auto-Detect</button>' +
      '<span class="agy-opencode-free-status" data-testid="api-keys-status-badge">' + escapeHtml(snap.customApiKeyStatus) + "</span>" +
      "</form>" +
      "</section>" +
      '<div class="csg-custom-popup-footer">' +
      '<span class="csg-api-key-note text-xs text-muted-foreground" data-testid="model-selector-api-key-note">Synced 1:1 with Settings Models pane and csg_tool_adapter registry.</span>' +
      '<span class="agy-opencode-actions">' +
      '<button type="button" id="csg-custom-model-add" class="agy-opencode-action-btn" data-action="modelpop.custom.add">Add All</button>' +
      '<button type="button" id="csg-custom-model-remove" class="agy-opencode-action-btn" data-action="modelpop.custom.remove">Remove All</button>' +
      '<button type="button" class="agy-opencode-action-btn" data-variant="primary" data-action="modelpop.popup.close">Done</button>' +
      "</span>" +
      "</div>" +
      "</div>"
    );
  }

  /*
   * Renders stock quota panel, context usage popover, warning indicator,
   * and thinking collapsible content (main.js L14905, L14907, L15192, L17336, L17996, L20376-20380).
   */
  function renderQuotaAndContextHtml(snap) {
    const pct = typeof snap.quotaRemainingPct === "number" ? Math.max(0, Math.min(100, snap.quotaRemainingPct)) : 100;
    const isRefreshing = snap.quotaRefreshing === true;
    const isLow = pct < 25;
    const ctxPct = typeof snap.contextUsagePct === "number" ? Math.max(0, Math.min(100, snap.contextUsagePct)) : 12;
    const r = 13;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - pct / 100);
    return (
      '<div data-testid="model-quota-panel" class="csg-model-quota-panel">' +
      '<div data-testid="models-quota-section" class="csg-models-quota-section">' +
      '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">' +
      '<circle data-testid="quota-progress-circle" cx="16" cy="16" r="13" fill="transparent" stroke="currentColor" stroke-width="2.5" ' +
      'stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"></circle>' +
      "</svg>" +
      '<span data-testid="model-quota-refreshing" role="status" aria-live="polite" data-active="' + (isRefreshing ? "true" : "false") + '">' +
      (isRefreshing ? "Refreshing quota..." : (pct + "% remaining")) +
      "</span>" +
      '<span data-testid="model-warning-icon" data-low-quota="' + (isLow ? "true" : "false") + '" aria-label="Model quota warning"></span>' +
      "</div>" +
      '<button type="button" data-testid="context-usage-indicator" aria-label="Context usage">' + ctxPct + "%</button>" +
      '<div data-testid="context-usage-popover" class="agy-overlay surface-glass">' +
      '<div data-testid="context-usage-panel">Context window: ' + ctxPct + "% used</div>" +
      "</div>" +
      '<div data-testid="thinking-collapsible-content">Reasoning effort: ' + escapeHtml(snap.effort) + "</div>" +
      "</div>"
    );
  }

  let cachedUsageData = null;
  let cachedUsageAt = 0;
  let usageFetchInFlight = null;

  function readSharedUsageCache() {
    try {
      if (typeof window !== "undefined" && window.__CSG_USAGE_CACHE__) {
        const entry = window.__CSG_USAGE_CACHE__;
        const data = entry && typeof entry === "object" && entry.data ? entry.data : entry;
        const at = entry && typeof entry === "object" && typeof entry.at === "number" ? entry.at : Date.now();
        if (data && typeof data === "object" && (!cachedUsageData || at >= cachedUsageAt)) {
          cachedUsageData = data;
          cachedUsageAt = at;
        }
      }
    } catch (_) {}
    return cachedUsageData;
  }

  function writeSharedUsageCache(json) {
    if (!json || typeof json !== "object") return;
    cachedUsageData = json;
    cachedUsageAt = Date.now();
    try {
      if (typeof window !== "undefined") {
        window.__CSG_USAGE_CACHE__ = { data: json, at: cachedUsageAt };
        if (typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:usage-updated", { detail: json }));
        }
      }
    } catch (_) {}
  }

  function repaintOpenUsageFlyout(data) {
    if (!activeLiveSession || !data) return;
    const s = activeLiveSession;
    const curFly = s.flyEl && s.flyEl.isConnected && s.flyEl.hasAttribute("data-agy-usage-flyout")
      ? s.flyEl
      : (typeof document !== "undefined" ? document.querySelector('[data-agy-usage-flyout="1"]') : null);
    if (!curFly || !curFly.isConnected) return;
    const nextWrap = document.createElement("div");
    nextWrap.innerHTML = renderUsageFlyoutHtml(data, { refreshing: false });
    const nextInner = nextWrap.firstElementChild;
    if (!nextInner) return;
    curFly.innerHTML = nextInner.innerHTML;
    applyUsageBarWidths(curFly);
    const panelEl = s.hostEl && s.hostEl.querySelector ? s.hostEl.querySelector('[data-testid="model-selector-panel"]') : null;
    const usageRow = panelEl ? panelEl.querySelector('[data-testid="model-selector-view-usage"]') : null;
    if (panelEl) {
      positionFlyout(curFly, usageRow || panelEl, panelEl);
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(function () {
          if (curFly.isConnected && panelEl.isConnected) {
            positionFlyout(curFly, usageRow || panelEl, panelEl);
          }
        });
      }
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("csg:usage-updated", function (ev) {
      const detail = ev && ev.detail;
      const data = detail && typeof detail === "object" && detail.data ? detail.data : detail;
      if (data && typeof data === "object") {
        cachedUsageData = data;
        cachedUsageAt = Date.now();
        repaintOpenUsageFlyout(data);
      }
    });
  }

  function fetchLiveUsage(force) {
    readSharedUsageCache();
    const now = Date.now();
    if (!force && cachedUsageData && (now - cachedUsageAt) < 15000) {
      return Promise.resolve(cachedUsageData);
    }
    if (!force && usageFetchInFlight) return usageFetchInFlight;
    if (typeof fetch !== "function") return Promise.resolve(cachedUsageData);
    const urls = ["/api/usage"];
    usageFetchInFlight = (async function () {
      for (let i = 0; i < urls.length; i++) {
        let timer = null;
        try {
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          if (ctrl) timer = setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 5000);
          const resp = await fetch(urls[i], {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: ctrl ? ctrl.signal : undefined
          });
          if (timer) clearTimeout(timer);
          if (!resp || !resp.ok) continue;
          const json = await resp.json().catch(function () { return null; });
          if (json && typeof json === "object") {
            writeSharedUsageCache(json);
            return json;
          }
        } catch (_) {
          if (timer) clearTimeout(timer);
        }
      }
      return cachedUsageData;
    })().finally(function () {
      usageFetchInFlight = null;
    });
    return usageFetchInFlight;
  }

  function applyUsageBarWidths(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return;
    const fills = rootEl.querySelectorAll(".csg-usage-fill[data-pct]");
    for (let i = 0; i < fills.length; i++) {
      const pct = Number(fills[i].getAttribute("data-pct"));
      fills[i].style.width = (Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0) + "%";
    }
  }

  function openViewUsage(opts) {
    if (typeof window !== "undefined") {
      const anchor = (opts && opts.anchorEl) || null;
      if (typeof window.csgToggleUsagePopover === "function") {
        window.csgToggleUsagePopover(anchor);
        return true;
      }
      if (
        window.CSGProfileDropdown &&
        typeof window.CSGProfileDropdown.toggleUsage === "function"
      ) {
        window.CSGProfileDropdown.toggleUsage(anchor);
        return true;
      }
      if (
        window.CSGOverviewPanel &&
        typeof window.CSGOverviewPanel.toggleUsageSection === "function"
      ) {
        window.CSGOverviewPanel.toggleUsageSection(true);
        return true;
      }
      if (typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
        return true;
      }
    }
    return false;
  }

  function positionPanelAboveTrigger(panelEl, anchorEl, opts) {
    if (!panelEl || typeof window === "undefined") return;
    const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 1280;
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 800;
    const gap = (opts && typeof opts.gap === "number") ? opts.gap : 6;
    const margin = (opts && typeof opts.margin === "number") ? opts.margin : 8;
    const preferredSide = (opts && opts.side) || panelEl.getAttribute("data-side") || "top";
    const preferredAlign = (opts && opts.align) || panelEl.getAttribute("data-align") || "start";
    const anchorRect = anchorEl && anchorEl.getBoundingClientRect
      ? anchorEl.getBoundingClientRect()
      : { left: 16, right: 240, top: vh - 48, bottom: vh - 20 };
    const spaceAbove = anchorRect.top - gap - margin;
    const spaceBelow = vh - (anchorRect.bottom + gap) - margin;
    let side = preferredSide === "bottom" ? "bottom" : "top";
    if (side === "top" && spaceAbove < 200 && spaceBelow > spaceAbove) {
      side = "bottom";
    } else if (side === "bottom" && spaceBelow < 200 && spaceAbove > spaceBelow) {
      side = "top";
    }
    const availH = Math.max(160, Math.min(vh - margin * 2, side === "top" ? spaceAbove : spaceBelow));
    panelEl.style.maxHeight = Math.round(availH) + "px";
    panelEl.style.overflowX = "hidden";
    const panelRect = panelEl.getBoundingClientRect();
    const isNarrowMobile = vw <= 480;
    let align = preferredAlign === "end" ? "end" : "start";
    let left;
    let panelH;
    let origin;
    if (isNarrowMobile) {
      const mobileMargin = 12;
      const mobileW = Math.max(200, Math.round(vw - mobileMargin * 2));
      panelH = Math.min(availH, Math.max(panelEl.offsetHeight || 0, panelRect.height || 260));
      left = mobileMargin;
      align = "center";
      origin = (side === "bottom" ? "top " : "bottom ") + "center";
      panelEl.style.right = mobileMargin + "px";
      panelEl.style.width = mobileW + "px";
      panelEl.style.minWidth = mobileW + "px";
      panelEl.style.maxWidth = mobileW + "px";
    } else {
      if (panelEl.style.right) panelEl.style.right = "";
      if (panelEl.style.width) panelEl.style.width = "";
      if (panelEl.style.minWidth) panelEl.style.minWidth = "";
      if (panelEl.style.maxWidth) panelEl.style.maxWidth = "";
      const panelW = Math.min(vw - margin * 2, Math.max(panelEl.offsetWidth || 0, panelRect.width || 340));
      panelH = Math.min(availH, Math.max(panelEl.offsetHeight || 0, panelRect.height || 260));
      left = align === "end" ? (anchorRect.right - panelW) : anchorRect.left;
      if (align === "start" && left + panelW > vw - margin && anchorRect.right - panelW >= margin) {
        left = anchorRect.right - panelW;
        align = "end";
      } else if (align === "end" && left < margin && anchorRect.left + panelW <= vw - margin) {
        left = anchorRect.left;
        align = "start";
      }
      left = Math.max(margin, Math.min(left, Math.max(margin, vw - panelW - margin)));
      origin = (side === "bottom" ? "top " : "bottom ") + (align === "end" ? "right" : "left");
    }
    const rawTop = side === "bottom" ? (anchorRect.bottom + gap) : (anchorRect.top - panelH - gap);
    const top = Math.max(margin, Math.min(rawTop, Math.max(margin, vh - panelH - margin)));
    const nextLeft = Math.round(left) + "px";
    const nextTop = Math.round(top) + "px";
    if (panelEl.getAttribute("data-side") !== side) panelEl.setAttribute("data-side", side);
    if (panelEl.getAttribute("data-align") !== align) panelEl.setAttribute("data-align", align);
    if (panelEl.style.position !== "fixed") panelEl.style.position = "fixed";
    if (panelEl.style.left !== nextLeft) panelEl.style.left = nextLeft;
    if (panelEl.style.top !== nextTop) panelEl.style.top = nextTop;
    if (panelEl.style.getPropertyValue("--transform-origin") !== origin) {
      panelEl.style.setProperty("--transform-origin", origin);
    }
    if (panelEl.style.transformOrigin !== origin) panelEl.style.transformOrigin = origin;
  }

  function positionFlyout(flyEl, rowEl, popEl) {
    if (!flyEl || typeof window === "undefined") return;
    const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 1280;
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 800;
    const isUsage = flyEl.hasAttribute("data-agy-usage-flyout");
    const isProvider = flyEl.hasAttribute("data-agy-provider-flyout");
    const rowRect = rowEl && rowEl.isConnected && rowEl.getBoundingClientRect
      ? rowEl.getBoundingClientRect()
      : null;
    /* Use settled layout box for fixed popEl so mid-animation scaleX/translateX does not shift nested flyouts */
    let popRect = rowRect || { left: 0, right: 200, top: 80, bottom: 112 };
    if (popEl && popEl.isConnected) {
      const sLeft = popEl.style && popEl.style.position === "fixed" ? parseFloat(popEl.style.left) : NaN;
      const sTop = popEl.style && popEl.style.position === "fixed" ? parseFloat(popEl.style.top) : NaN;
      if (Number.isFinite(sLeft) && Number.isFinite(sTop) && popEl.offsetWidth > 0 && popEl.offsetHeight > 0) {
        popRect = {
          left: sLeft,
          right: sLeft + popEl.offsetWidth,
          top: sTop,
          bottom: sTop + popEl.offsetHeight,
          width: popEl.offsetWidth,
          height: popEl.offsetHeight
        };
      } else if (popEl.getBoundingClientRect) {
        popRect = popEl.getBoundingClientRect();
      }
    }
    const effRowRect = rowRect || popRect;
    const margin = 8;
    const topMargin = (vw <= 767) ? Math.max(margin, 56) : (isProvider ? Math.max(margin, 44) : margin);
    const maxH = isUsage
      ? Math.min(520, Math.round(vh * 0.72), Math.max(200, vh - 24))
      : isProvider
        ? Math.min(420, Math.max(180, vh - topMargin - margin - 48))
        : Math.min(480, Math.max(180, vh - margin * 2));
    flyEl.style.maxHeight = Math.round(maxH) + "px";
    flyEl.style.maxWidth = Math.max(140, Math.round(vw - margin * 2)) + "px";
    flyEl.style.overflowX = "hidden";
    flyEl.style.overflowY = "auto";
    flyEl.style.overscrollBehavior = "contain";
    const flyRect = flyEl.getBoundingClientRect();
    const flyW = Math.min(vw - margin * 2, Math.max(flyEl.offsetWidth || 0, flyRect.width || (isUsage ? 380 : 176)));
    let flyH = Math.min(maxH, Math.max(flyEl.offsetHeight || 0, flyRect.height || 124));
    const gapPx = 4;
    let left = popRect.right + gapPx;
    let side = "right";
    let stackVertical = false;
    if (left + flyW > vw - margin) {
      const leftCandidate = popRect.left - flyW - gapPx;
      if (leftCandidate >= margin) {
        left = leftCandidate;
        side = "left";
      } else {
        stackVertical = true;
        left = Math.max(margin, Math.min(popRect.left, vw - flyW - margin));
      }
    }
    left = Math.max(margin, Math.min(left, Math.max(margin, vw - flyW - margin)));
    let clampedTop;
    let align;
    let valign;
    let origin;
    if (stackVertical) {
      const spaceAbove = Math.max(0, popRect.top - gapPx - topMargin);
      const spaceBelow = Math.max(0, vh - margin - (popRect.bottom + gapPx));
      if (spaceAbove >= flyH || (spaceAbove >= spaceBelow && spaceAbove >= 80)) {
        const availH = Math.min(maxH, Math.max(60, spaceAbove));
        flyEl.style.maxHeight = Math.round(availH) + "px";
        flyH = Math.min(flyH, availH);
        side = "top";
        align = "start";
        valign = "up";
        clampedTop = Math.max(topMargin, popRect.top - gapPx - flyH);
        origin = "bottom left";
      } else {
        const availH = Math.min(maxH, Math.max(60, spaceBelow));
        flyEl.style.maxHeight = Math.round(availH) + "px";
        flyH = Math.min(flyH, availH);
        side = "bottom";
        align = "start";
        valign = "down";
        clampedTop = Math.min(vh - margin - flyH, popRect.bottom + gapPx);
        origin = "top left";
      }
    } else {
      let maxBottom = vh - margin;
      if (isUsage) {
        const composerBox = typeof document !== "undefined" ? document.getElementById("agent-input-box") : null;
        const snowRim = typeof document !== "undefined"
          ? document.querySelector('[data-' + 'testid="holiday-snow-ridge-hit"]')
          : null;
        const composerTop = composerBox && composerBox.getBoundingClientRect ? composerBox.getBoundingClientRect().top : 0;
        const rimTop = snowRim && snowRim.getBoundingClientRect ? snowRim.getBoundingClientRect().top : 0;
        const effectiveTop = (composerTop > 160 && rimTop > 160)
          ? Math.min(composerTop, rimTop)
          : (composerTop > 160 ? composerTop : rimTop);
        if (effectiveTop > 160) {
          maxBottom = Math.min(maxBottom, effectiveTop - 16);
        } else if (popRect.bottom > 160) {
          maxBottom = Math.min(maxBottom, popRect.bottom);
        }
      }
      const desiredTop = isUsage ? (popRect.bottom - flyH) : (effRowRect.top - 5);
      clampedTop = Math.max(topMargin, Math.min(desiredTop, Math.max(topMargin, maxBottom - flyH)));
      align = (!isUsage && clampedTop < desiredTop - 8) ? "end" : "start";
      valign = align === "end" ? "up" : "down";
      origin = (side === "right" ? "left " : "right ") + (align === "end" ? "bottom" : "top");
    }
    const nextLeft = Math.round(left) + "px";
    const nextTop = Math.round(clampedTop) + "px";
    if (flyEl.getAttribute("data-side") !== side) flyEl.setAttribute("data-side", side);
    if (flyEl.getAttribute("data-align") !== align) flyEl.setAttribute("data-align", align);
    if (flyEl.getAttribute("data-valign") !== valign) flyEl.setAttribute("data-valign", valign);
    if (flyEl.style.position !== "fixed") flyEl.style.position = "fixed";
    if (flyEl.style.left !== nextLeft) flyEl.style.left = nextLeft;
    if (flyEl.style.top !== nextTop) flyEl.style.top = nextTop;
    const enterX = side === "left" ? "8px" : (side === "right" ? "-8px" : "0px");
    if (flyEl.style.getPropertyValue("--csg-mp-enter-x") !== enterX) {
      flyEl.style.setProperty("--csg-mp-enter-x", enterX);
    }
    if (flyEl.style.getPropertyValue("--csg-menu-enter-x") !== enterX) {
      flyEl.style.setProperty("--csg-menu-enter-x", enterX);
    }
    if (flyEl.style.getPropertyValue("--transform-origin") !== origin) {
      flyEl.style.setProperty("--transform-origin", origin);
    }
    if (flyEl.style.transformOrigin !== origin) flyEl.style.transformOrigin = origin;
  }

  let sharedStore = null;
  let activeLiveSession = null;
  let lastProvidersFetchMs = 0;
  let providersFetchInFlight = null;
  let puterModelsFetchInFlight = null;

  function fetchPuterModels(opts) {
    const store = (opts && opts.store) || getSharedStore();
    const force = Boolean(opts && opts.force);
    if (!force && puterModelsFetchInFlight) return puterModelsFetchInFlight;
    const puter = typeof window !== "undefined" ? window.CSGPuterProvider : null;
    if (!puter || typeof puter.listModels !== "function") {
      return Promise.resolve(resolvePuterModels(store.getState()));
    }
    puterModelsFetchInFlight = Promise.resolve()
      .then(function () { return puter.listModels(); })
      .then(function (list) {
        if (Array.isArray(list) && list.length > 0) {
          store.syncPuterModels(list);
        }
        return resolvePuterModels(store.getState());
      })
      .catch(function () {
        return resolvePuterModels(store.getState());
      })
      .finally(function () {
        puterModelsFetchInFlight = null;
      });
    return puterModelsFetchInFlight;
  }

  function fetchLiveProviders(opts) {
    const store = (opts && opts.store) || getSharedStore();
    const force = Boolean(opts && opts.force);
    const now = Date.now();
    if (!force && providersFetchInFlight) return providersFetchInFlight;
    if (!force && lastProvidersFetchMs > 0 && (now - lastProvidersFetchMs) < 15000) {
      return Promise.resolve(store.getState().providers);
    }
    if (typeof fetch !== "function") {
      return Promise.resolve(store.getState().providers);
    }
    const url = (opts && opts.url) || "/api/providers";
    lastProvidersFetchMs = now;
    providersFetchInFlight = fetch(url, {
      method: "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    })
      .then(function (resp) {
        if (!resp || !resp.ok) return null;
        return resp.json();
      })
      .then(function (data) {
        if (data) store.hydrateProviders(data);
        return store.getState().providers;
      })
      .catch(function () {
        return store.getState().providers;
      })
      .finally(function () {
        providersFetchInFlight = null;
      });
    return providersFetchInFlight;
  }

  function getSharedStore() {
    if (!sharedStore) {
      sharedStore = createStore();
      if (typeof window !== "undefined") {
        try {
          if (window.localStorage) {
            const savedEffort = window.localStorage.getItem("csg_active_effort") || window.localStorage.getItem("csg.thinking.effort");
            if (savedEffort && EFFORT_LEVELS.indexOf(savedEffort) !== -1) {
              sharedStore.setEffort(savedEffort);
            }
            const savedId = window.localStorage.getItem("csg_active_model_id");
            if (savedId) {
              sharedStore.selectModel(savedId);
            } else {
              const savedJson = window.localStorage.getItem("csg.selected.model");
              if (savedJson) {
                const parsed = JSON.parse(savedJson);
                if (parsed && parsed.id) sharedStore.selectModel(parsed.id);
              }
            }
          }
        } catch (_) {}
        if (Array.isArray(window.csgSyncedModels) && window.csgSyncedModels.length) {
          sharedStore.syncFromAdapter(window.csgSyncedModels.map(function (m) {
            const name = typeof m === "string" ? m : (m.id || m.modelName || m.name || m.label || "");
            const disp = typeof m === "string" ? m : (m.label || m.displayName || m.name || name);
            const prov = typeof m === "string" ? "antigravity" : (m.providerId || m.provider || "antigravity");
            return { modelName: name, displayName: disp, providerId: prov, enabled: true };
          }).filter(function (x) { return x.modelName; }));
        }
        window.addEventListener("csg:models-updated", function (ev) {
          const list = (ev && ev.detail && (ev.detail.models || ev.detail)) || window.csgSyncedModels;
          if (!Array.isArray(list) || !list.length) return;
          sharedStore.syncFromAdapter(list.map(function (m) {
            const name = typeof m === "string" ? m : (m.id || m.modelName || m.name || m.label || "");
            const disp = typeof m === "string" ? m : (m.label || m.displayName || m.name || name);
            const prov = typeof m === "string" ? "antigravity" : (m.providerId || m.provider || "antigravity");
            return { modelName: name, displayName: disp, providerId: prov, enabled: true };
          }).filter(function (x) { return x.modelName; }));
        });
      }
    }
    return sharedStore;
  }

  function resolveModelDisplay(snap, modelId) {
    if (modelId && /^orchestrator/i.test(String(modelId))) {
      const parsedBase = String(modelId).indexOf("orchestrator:") === 0
        ? String(modelId).slice("orchestrator:".length)
        : ((snap && snap.orchestratorBaseModel) || "gemini-neon");
      const orchEff = (snap && snap.effortByScope && snap.effortByScope.orchestrator) || (snap && snap.effort) || "Medium";
      const baseInfo = parsedBase && !/^orchestrator/i.test(parsedBase)
        ? resolveModelDisplay(snap, parsedBase)
        : null;
      const baseName = baseInfo && baseInfo.family ? baseInfo.family : "Gemini Neon";
      const sub = baseName + (orchEff ? " " + orchEff : "");
      return {
        family: "Orchestrator",
        variant: sub,
        full: "Orchestrator " + sub,
        familyId: "antigravity",
        id: modelId,
        orchestratorBaseModel: parsedBase
      };
    }
    const builtin = BUILTIN_MODELS.find(function (b) { return b.id === modelId; });
    if (builtin) {
      const sub = builtin.isOrchestrator ? builtin.effortLabel : (builtin.isKaliPersona ? builtin.effortLabel : snap.effort);
      return {
        family: builtin.displayName,
        variant: sub,
        full: builtin.displayName + (sub ? " " + sub : ""),
        familyId: builtin.familyId,
        id: builtin.id,
        providerId: builtin.providerId
      };
    }
    const kaliMatch = String(modelId || "").match(/^persona:(kali-[a-z0-9-]+)@([^:]+):(.+)$/i);
    if (kaliMatch) {
      const pObj = BUNDLED_PERSONAS.find(function (p) { return p.id === kaliMatch[1].toLowerCase(); });
      const pLabel = pObj ? pObj.name : kaliMatch[1].replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      const baseLabel = humanizeModelLabel(kaliMatch[3], "");
      return {
        family: pLabel,
        variant: baseLabel,
        full: pLabel + " " + baseLabel,
        familyId: "kali",
        id: modelId,
        providerId: kaliMatch[2]
      };
    }
    const custom = snap.detectedModels.find(function (m) { return m.modelName === modelId; });
    if (custom) {
      return {
        family: custom.displayName,
        variant: "",
        full: custom.displayName,
        familyId: custom.familyId,
        id: custom.modelName,
        providerId: custom.providerId,
        free: false
      };
    }
    const puterList = resolvePuterModels(snap);
    const puter = puterList.find(function (m) { return m.modelName === modelId || m.id === modelId; });
    if (puter) {
      return {
        family: puter.displayName,
        variant: "Puter Free",
        full: puter.displayName,
        familyId: puter.familyId,
        id: puter.modelName,
        rawModelId: puter.id,
        providerId: "puter",
        free: true,
        badges: ["Puter", "Free"]
      };
    }
    const liveRow = LIVE_AG_PRIMARY_ROWS.find(function (r) { return r.id === modelId; });
    if (liveRow) {
      const sub = liveRow.effortText ? liveRow.effortText : snap.effort;
      return {
        family: liveRow.displayName,
        variant: sub || "",
        full: liveRow.displayName + (sub ? " " + sub : ""),
        familyId: liveRow.iconKey,
        id: liveRow.id,
        providerId: "antigravity"
      };
    }
    return { family: modelId || "Orchestrator", variant: "", full: modelId || "Orchestrator", familyId: "antigravity", id: modelId };
  }

  function applySelectionToTrigger(anchorEl, snap, modelId) {
    if (!anchorEl || typeof document === "undefined") return;
    const info = resolveModelDisplay(snap, modelId);
    const leadingSvg = anchorEl.querySelector("svg");
    if (leadingSvg) {
      const tmp = document.createElement("span");
      tmp.innerHTML = renderFamilyIconHtml(info.familyId);
      const nextSvg = tmp.querySelector("svg");
      if (nextSvg) leadingSvg.replaceWith(nextSvg);
    }
    const labelEl = anchorEl.querySelector('[data-testid="model-selector-trigger-label"]');
    if (labelEl) {
      labelEl.textContent = info.full;
    } else {
      const spans = anchorEl.querySelectorAll("span");
      if (spans[0]) spans[0].textContent = info.family;
      if (spans[1]) spans[1].textContent = info.variant;
    }
    anchorEl.dataset.selectedModel = info.full;
    anchorEl.setAttribute("data-model-selected", "true");
    anchorEl.setAttribute("data-model-label", info.full);
    anchorEl.setAttribute("aria-label", "Select model, current: " + info.full);
    try {
      if (typeof window !== "undefined") {
        window.__csgSelectedModel = info.full;
        window.__csgThinkingEffort = snap.effort;
        if (window.localStorage) {
          window.localStorage.setItem("csg_active_model", info.full);
          if (info.id) window.localStorage.setItem("csg_active_model_id", info.id);
          if (snap.effort) {
            window.localStorage.setItem("csg_active_effort", snap.effort);
            window.localStorage.setItem("csg.thinking.effort", snap.effort);
          }
          window.localStorage.setItem("csg.selected.model", JSON.stringify({
            id: info.id || "",
            label: info.full,
            full: info.full,
            primary: info.family,
            sub: info.variant || "",
            family: info.familyId || "antigravity"
          }));
        }
      }
    } catch (_) {}
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:model-selected", { detail: info }));
    }
  }

  let activeCompactTooltipEl = null;

  function hideCompactTooltip() {
    if (activeCompactTooltipEl && activeCompactTooltipEl.parentNode) {
      activeCompactTooltipEl.parentNode.removeChild(activeCompactTooltipEl);
    }
    activeCompactTooltipEl = null;
  }

  function showCompactTooltip(anchorEl, text) {
    if (typeof document === "undefined" || !anchorEl || !text) return;
    hideCompactTooltip();
    const tip = document.createElement("div");
    tip.className = "compact-tooltip csg-compact-tooltip agy-overlay surface-glass";
    tip.setAttribute("role", "tooltip");
    tip.setAttribute("data-csg-tooltip-popup", "1");
    tip.style.setProperty("z-index", "2147483500", "important");
    tip.textContent = text;
    document.body.appendChild(tip);
    const r = anchorEl.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const vpLeft = (vv && Number.isFinite(vv.offsetLeft) ? vv.offsetLeft : 0);
    const vpTop = (vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0);
    const vw = (vv && vv.width) || (typeof window !== "undefined" && window.innerWidth) || 1280;
    const vh = (vv && vv.height) || (typeof window !== "undefined" && window.innerHeight) || 800;
    const left = Math.max(vpLeft + 8, Math.min(r.left + r.width / 2 - tr.width / 2, vpLeft + vw - tr.width - 8));
    const side = r.top - tr.height - 6 >= vpTop + 8 ? "top" : "bottom";
    const rawTop = side === "top" ? (r.top - tr.height - 6) : (r.bottom + 6);
    const top = Math.max(vpTop + 8, Math.min(rawTop, Math.max(vpTop + 8, vpTop + vh - tr.height - 8)));
    tip.setAttribute("data-side", side);
    tip.style.left = Math.round(left) + "px";
    tip.style.top = Math.round(top) + "px";
    activeCompactTooltipEl = tip;
  }

  function closeLivePicker(opts) {
    hideCompactTooltip();
    if (!activeLiveSession) return;
    const s = activeLiveSession;
    activeLiveSession = null;
    if (s.subOpenTimer) clearTimeout(s.subOpenTimer);
    if (s.subCloseTimer) clearTimeout(s.subCloseTimer);
    if (s.openTimer) clearTimeout(s.openTimer);
    if (s.closeTimer) clearTimeout(s.closeTimer);
    if (s.onResizeRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(s.onResizeRaf);
    if (s.panelRo && typeof s.panelRo.disconnect === "function") {
      try { s.panelRo.disconnect(); } catch (_) {}
    }
    if (s.subFlyEl && s.subFlyEl.parentNode) s.subFlyEl.parentNode.removeChild(s.subFlyEl);
    if (s.flyEl && s.flyEl.parentNode) s.flyEl.parentNode.removeChild(s.flyEl);
    if (s.hostEl && s.hostEl.parentNode) s.hostEl.parentNode.removeChild(s.hostEl);
    if (s.onDocClick) document.removeEventListener("mousedown", s.onDocClick, true);
    if (s.onDocKey) document.removeEventListener("keydown", s.onDocKey, true);
    if (s.onResize) {
      window.removeEventListener("resize", s.onResize);
      if (window.visualViewport && typeof window.visualViewport.removeEventListener === "function") {
        window.visualViewport.removeEventListener("resize", s.onResize);
      }
    }
    if (s.anchorEl) s.anchorEl.setAttribute("aria-expanded", "false");
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
      window.CSGOverlayCoordinator.release("modelpop");
    }
    if (opts && opts.restoreFocus && s.anchorEl && s.anchorEl.isConnected && typeof s.anchorEl.focus === "function") {
      try { s.anchorEl.focus({ preventScroll: true }); } catch (_) { s.anchorEl.focus(); }
    }
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:close-all-popovers", function (ev) {
      if (!ev || !ev.detail || ev.detail.except !== "modelpop") {
        closeLivePicker();
      }
    });
  }

  function ensureLiveStylesheet() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.querySelector('link[data-csg-modelpop-css="1"], link[href*="modelpop_append.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/ui/modelpop/modelpop_append.css";
    link.setAttribute("data-csg-modelpop-css", "1");
    link.addEventListener("load", function () {
      if (activeLiveSession && typeof activeLiveSession.onResize === "function") {
        activeLiveSession.onResize();
      }
    });
    document.head.appendChild(link);
  }

  function ensureTriggerChevron(triggerEl) {
    if (!triggerEl || typeof document === "undefined" || !document.createElementNS) return;
    const svgs = triggerEl.querySelectorAll ? Array.from(triggerEl.querySelectorAll("svg")) : [];
    const hasChevron = svgs.some(function (s) {
      return (s.dataset && s.dataset.csgModelChevron === "1") ||
        (!(s.dataset && s.dataset.agyModelLogo) && (!s.classList || !s.classList.contains("agy-model-logo")));
    });
    if (hasChevron) return;
    const NS = "http://www.w3.org/2000/svg";
    const chev = document.createElementNS(NS, "svg");
    chev.setAttribute("width", "14");
    chev.setAttribute("height", "14");
    chev.setAttribute("viewBox", "0 -960 960 960");
    chev.setAttribute("fill", "currentColor");
    chev.setAttribute("aria-hidden", "true");
    chev.setAttribute("class", "shrink-0");
    chev.setAttribute("data-csg-model-chevron", "1");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z");
    chev.appendChild(p);
    triggerEl.appendChild(chev);
  }

  function initTriggerAria(triggerEl) {
    if (!triggerEl) return;
    if (!triggerEl.hasAttribute("aria-haspopup")) {
      triggerEl.setAttribute("aria-haspopup", "menu");
    }
    if (!triggerEl.hasAttribute("aria-expanded")) {
      triggerEl.setAttribute("aria-expanded", "false");
    }
    if (triggerEl.style) {
      triggerEl.style.padding = "0 4px 0 8px";
      triggerEl.style.borderColor = "transparent";
    }
    ensureTriggerChevron(triggerEl);
  }

  function closeCompanionsBeforeOpen() {
    if (typeof window !== "undefined") {
      if (window.csgPermissionController && typeof window.csgPermissionController.closeMenu === "function") {
        window.csgPermissionController.closeMenu();
      }
      if (window.csgChatBarSwitchers && typeof window.csgChatBarSwitchers.closePopover === "function") {
        window.csgChatBarSwitchers.closePopover();
      }
    }
    if (typeof document !== "undefined") {
      const sel = '[data-testid="permissions-menu"], #csg-exec-mode-menu, [data-composer-switcher-menu], .csg-popover-menu';
      const nodes = document.querySelectorAll(sel);
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i] && nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
      }
    }
  }

  function openLivePicker(anchorEl, opts) {
    if (typeof document === "undefined") return null;
    ensureLiveStylesheet();
    initTriggerAria(anchorEl);
    const wasSame = activeLiveSession && activeLiveSession.anchorEl === anchorEl;
    closeCompanionsBeforeOpen();
    closeLivePicker();
    if (wasSame && !(opts && opts.forceOpen)) return null;

    const store = (opts && opts.store) || getSharedStore();
    const hostEl = document.createElement("div");
    hostEl.className = "csg-modelpop-layer csg-modelpop-live";
    hostEl.setAttribute("data-csg-modelpop-live", "1");
    /* Lock host to zero-size fixed layer before append so opening never causes body CLS */
    hostEl.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147482000;";
    hostEl.style.cssText = "position:fixed;inset:0;width:0;height:0;overflow:visible;pointer-events:none;contain:layout style;z-index:2147483000;";

    const session = {
      anchorEl: anchorEl || null,
      hostEl: hostEl,
      openedAtMs: Date.now(),
      lastRenderedKey: "",
      flyEl: null,
      flyKey: null,
      parentRowEl: null,
      subFlyEl: null,
      subFlyKey: null,
      subParentRowEl: null,
      openTimer: null,
      closeTimer: null,
      subOpenTimer: null,
      subCloseTimer: null,
      onDocClick: null,
      onDocKey: null,
      onResize: null
    };
    activeLiveSession = session;
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.claim === "function") {
      window.CSGOverlayCoordinator.claim("modelpop", function () { closeLivePicker(); });
    }

    function cancelSubFlyoutOpen() {
      if (session.subOpenTimer) {
        clearTimeout(session.subOpenTimer);
        session.subOpenTimer = null;
      }
    }

    function cancelSubFlyoutClose() {
      if (session.subCloseTimer) {
        clearTimeout(session.subCloseTimer);
        session.subCloseTimer = null;
      }
    }

    function closeSubFlyout() {
      cancelSubFlyoutOpen();
      cancelSubFlyoutClose();
      if (session.subFlyEl && session.subFlyEl.parentNode) {
        session.subFlyEl.parentNode.removeChild(session.subFlyEl);
      }
      session.subFlyEl = null;
      session.subFlyKey = null;
      session.subParentRowEl = null;
    }

    function scheduleSubFlyoutClose() {
      cancelSubFlyoutOpen();
      cancelSubFlyoutClose();
      session.subCloseTimer = setTimeout(closeSubFlyout, HOVER_CLOSE_DELAY_MS);
    }

    function cancelFlyoutOpen() {
      if (session.openTimer) {
        clearTimeout(session.openTimer);
        session.openTimer = null;
      }
    }

    function closeFlyout() {
      hideCompactTooltip();
      cancelFlyoutOpen();
      closeSubFlyout();
      if (session.closeTimer) {
        clearTimeout(session.closeTimer);
        session.closeTimer = null;
      }
      if (session.flyEl && session.flyEl.parentNode) {
        session.flyEl.parentNode.removeChild(session.flyEl);
      }
      session.flyEl = null;
      session.flyKey = null;
      session.parentRowEl = null;
    }

    function scheduleFlyoutClose() {
      cancelFlyoutOpen();
      if (session.closeTimer) clearTimeout(session.closeTimer);
      session.closeTimer = setTimeout(closeFlyout, HOVER_CLOSE_DELAY_MS);
    }

    function cancelFlyoutClose() {
      if (session.closeTimer) {
        clearTimeout(session.closeTimer);
        session.closeTimer = null;
      }
    }

    function openSubEffortFlyout(subRowEl, parentFlyEl) {
      const baseId = subRowEl.getAttribute("data-orch-base") || subRowEl.getAttribute("data-model-id") || "";
      const targetModelId = subRowEl.getAttribute("data-model-id") || baseId;
      const subKey = "effort:" + baseId;
      cancelFlyoutClose();
      cancelSubFlyoutClose();
      cancelSubFlyoutOpen();
      if (session.subFlyKey === subKey && session.subFlyEl && session.subFlyEl.isConnected) return;
      closeSubFlyout();

      const snap = store.getState();
      const wrap = document.createElement("div");
      wrap.className = "csg-modelpop-layer csg-modelpop-live";
      wrap.innerHTML = renderEffortSubmenuHtml(snap, { live: true, modelId: baseId, scope: "orchestrator" });
      const subFlyEl = wrap.firstElementChild;
      if (!subFlyEl) return;
      subFlyEl.classList.add("agy-effort-flyout", "csg-modelpop-live");
      subFlyEl.setAttribute("data-level", "2");
      subFlyEl.style.position = "fixed";
      subFlyEl.style.visibility = "hidden";
      subFlyEl.style.animation = "none";
      document.body.appendChild(subFlyEl);
      positionFlyout(subFlyEl, subRowEl, parentFlyEl);
      subFlyEl.style.animation = "";
      subFlyEl.style.visibility = "";
      session.subFlyEl = subFlyEl;
      session.subFlyKey = subKey;
      session.subParentRowEl = subRowEl;

      subFlyEl.addEventListener("mouseenter", function () {
        cancelFlyoutClose();
        cancelSubFlyoutClose();
      });
      subFlyEl.addEventListener("mouseleave", function () {
        scheduleSubFlyoutClose();
        scheduleFlyoutClose();
      });
      subFlyEl.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const eff = btn.getAttribute("data-effort");
        if (eff) {
          if (targetModelId && /^orchestrator/i.test(targetModelId) && baseId) {
            store.setOrchestratorBaseModel(baseId, eff);
          } else {
            store.setEffort(eff, "orchestrator");
            if (targetModelId) store.selectModel(targetModelId);
          }
          applySelectionToTrigger(anchorEl, store.getState(), store.getState().selectedModelId);
          closeLivePicker();
        }
      });
    }

    function scheduleSubEffortOpen(subRowEl, parentFlyEl) {
      cancelFlyoutClose();
      cancelSubFlyoutClose();
      cancelSubFlyoutOpen();
      const delay = session.subFlyEl ? HOVER_OPEN_DELAY_MS : 0;
      if (delay <= 0) {
        openSubEffortFlyout(subRowEl, parentFlyEl);
        return;
      }
      session.subOpenTimer = setTimeout(function () {
        session.subOpenTimer = null;
        if (activeLiveSession === session && parentFlyEl && parentFlyEl.isConnected) {
          openSubEffortFlyout(subRowEl, parentFlyEl);
        }
      }, delay);
    }

    function scheduleFlyoutOpen(rowEl, panelEl) {
      cancelFlyoutClose();
      cancelFlyoutOpen();
      const delay = session.flyEl ? HOVER_OPEN_DELAY_MS : 0;
      if (delay <= 0) {
        openFlyoutForRow(rowEl, panelEl);
        return;
      }
      session.openTimer = setTimeout(function () {
        session.openTimer = null;
        if (activeLiveSession === session && panelEl && panelEl.isConnected) {
          openFlyoutForRow(rowEl, panelEl);
        }
      }, delay);
    }

    function openKaliProviderSubFlyout(subRowEl, parentFlyEl) {
      const pKey = subRowEl.getAttribute("data-family-group") || "aistudio";
      const subKey = "kali-provider:" + pKey;
      cancelFlyoutClose();
      cancelSubFlyoutClose();
      cancelSubFlyoutOpen();
      if (session.subFlyKey === subKey && session.subFlyEl && session.subFlyEl.isConnected) return;
      closeSubFlyout();

      const snap = store.getState();
      const wrap = document.createElement("div");
      wrap.className = "csg-modelpop-layer csg-modelpop-live";
      wrap.innerHTML = renderLiveProviderSubmenuHtml(snap, pKey);
      const subFlyEl = wrap.firstElementChild;
      if (!subFlyEl) return;
      subFlyEl.classList.add("agy-effort-flyout", "csg-modelpop-live");
      subFlyEl.setAttribute("data-level", "2");
      subFlyEl.setAttribute("data-agy-kali-nested-flyout", "1");
      subFlyEl.style.position = "fixed";
      subFlyEl.style.visibility = "hidden";
      subFlyEl.style.animation = "none";
      document.body.appendChild(subFlyEl);
      positionFlyout(subFlyEl, subRowEl, parentFlyEl);
      subFlyEl.style.animation = "";
      subFlyEl.style.visibility = "";
      session.subFlyEl = subFlyEl;
      session.subFlyKey = subKey;
      session.subParentRowEl = subRowEl;

      subFlyEl.addEventListener("mouseenter", function () {
        cancelFlyoutClose();
        cancelSubFlyoutClose();
      });
      subFlyEl.addEventListener("mouseleave", function () {
        scheduleSubFlyoutClose();
        scheduleFlyoutClose();
      });
      subFlyEl.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const mid = btn.getAttribute("data-model-id");
        if (mid) {
          store.selectModel(mid);
          applySelectionToTrigger(anchorEl, store.getState(), mid);
          closeLivePicker();
        }
      });
    }

    function openFlyoutForRow(rowEl, panelEl) {
      const stype = rowEl.getAttribute("data-submenu-type");
      if (stype === "effort" && rowEl.hasAttribute("data-agy-kali-persona-row")) return;
      const gkey = rowEl.getAttribute("data-family-group") || rowEl.getAttribute("data-model-id") || "";
      const flyKey = stype + ":" + gkey;
      cancelFlyoutClose();
      if (session.flyKey === flyKey && session.flyEl && session.flyEl.isConnected) return;
      closeFlyout();

      const snap = store.getState();
      const PROVIDER_INITIAL_CHUNK = 48;
      let providerDeferred = null;
      let html = "";
      if (stype === "orchestrator") {
        html = renderOrchestratorSubmenuHtml(snap);
      } else if (stype === "kali") {
        html = renderKaliBaseModelSubmenuHtml(snap, gkey);
      } else if (stype === "effort") {
        html = renderEffortSubmenuHtml(snap, { live: true, modelId: gkey, scope: "direct" });
      } else if (stype === "provider") {
        const spec = LIVE_AG_PROVIDER_SUBMENUS.find(function (p) { return p.key === gkey; });
        const list = spec ? resolveLiveProviderModels(snap, gkey) : [];
        if (spec && list.length > PROVIDER_INITIAL_CHUNK) {
          html = renderLiveProviderSubmenuHtml(snap, gkey, { maxInitial: PROVIDER_INITIAL_CHUNK });
          providerDeferred = { list: list, spec: spec, key: gkey, selectedModelId: snap.selectedModelId, offset: PROVIDER_INITIAL_CHUNK };
        } else {
          html = renderLiveProviderSubmenuHtml(snap, gkey);
        }
      } else if (stype === "family") {
        html = renderFamilySubmenuHtml(snap, gkey);
      } else if (stype === "usage") {
        const shared = readSharedUsageCache();
        html = renderUsageFlyoutHtml(shared, { refreshing: !shared });
      }
      if (!html) return;

      const wrap = document.createElement("div");
      wrap.className = "csg-modelpop-layer csg-modelpop-live";
      wrap.innerHTML = html;
      const flyEl = wrap.firstElementChild;
      if (!flyEl) return;
      flyEl.classList.add("agy-effort-flyout", "csg-modelpop-live");
      flyEl.style.position = "fixed";
      flyEl.style.visibility = "hidden";
      flyEl.style.animation = "none";
      document.body.appendChild(flyEl);
      applyUsageBarWidths(flyEl);
      positionFlyout(flyEl, rowEl, panelEl);
      flyEl.style.animation = "";
      flyEl.style.visibility = "";
      session.flyEl = flyEl;
      session.flyKey = flyKey;
      session.parentRowEl = rowEl;

      if (providerDeferred) {
        const CHUNK_SIZE = 120;
        const appendNextBatch = function () {
          if (activeLiveSession !== session || !flyEl.isConnected) return;
          const end = Math.min(providerDeferred.list.length, providerDeferred.offset + CHUNK_SIZE);
          const parts = new Array(end - providerDeferred.offset);
          for (let idx = providerDeferred.offset; idx < end; idx++) {
            parts[idx - providerDeferred.offset] = renderLiveProviderRowHtml(
              providerDeferred.list[idx],
              providerDeferred.key,
              providerDeferred.spec,
              providerDeferred.selectedModelId
            );
          }
          const tpl = document.createElement("template");
          tpl.innerHTML = parts.join("");
          flyEl.appendChild(tpl.content);
          providerDeferred.offset = end;
          if (providerDeferred.offset < providerDeferred.list.length) {
            if (typeof requestAnimationFrame === "function") {
              requestAnimationFrame(appendNextBatch);
            } else {
              setTimeout(appendNextBatch, 0);
            }
          }
        };
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(appendNextBatch);
        } else {
          setTimeout(appendNextBatch, 0);
        }
      }

      if (stype === "usage") {
        fetchLiveUsage(false).then(function (data) {
          if (activeLiveSession !== session) return;
          const payload = data || readSharedUsageCache();
          if (!payload) return;
          repaintOpenUsageFlyout(payload);
        });
      }

      if (stype === "orchestrator") {
        const subRows = flyEl.querySelectorAll('[data-submenu-type="effort"]');
        for (let i = 0; i < subRows.length; i++) {
          (function (subRowEl) {
            subRowEl.addEventListener("mouseenter", function () { scheduleSubEffortOpen(subRowEl, flyEl); });
            subRowEl.addEventListener("focus", function () { openSubEffortFlyout(subRowEl, flyEl); });
          })(subRows[i]);
        }
      } else if (stype === "kali") {
        const nestedRows = flyEl.querySelectorAll('[data-submenu-type="kali-provider"]');
        for (let i = 0; i < nestedRows.length; i++) {
          (function (subRowEl) {
            subRowEl.addEventListener("mouseenter", function () { openKaliProviderSubFlyout(subRowEl, flyEl); });
            subRowEl.addEventListener("focus", function () { openKaliProviderSubFlyout(subRowEl, flyEl); });
          })(nestedRows[i]);
        }
      }

      flyEl.addEventListener("mouseenter", function () {
        cancelFlyoutClose();
        cancelSubFlyoutClose();
      });
      flyEl.addEventListener("mouseleave", function () {
        scheduleSubFlyoutClose();
        scheduleFlyoutClose();
      });
      flyEl.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (btn.getAttribute("data-submenu-type") === "kali-provider") {
          const pKey = btn.getAttribute("data-family-group") || "aistudio";
          const subKey = "kali-provider:" + pKey;
          if (session.subFlyKey === subKey && session.subFlyEl && session.subFlyEl.isConnected) {
            closeSubFlyout();
          } else {
            openKaliProviderSubFlyout(btn, flyEl);
          }
          return;
        }
        if (btn.getAttribute("data-submenu-type") === "effort") {
          const baseId = btn.getAttribute("data-orch-base") || btn.getAttribute("data-model-id") || "";
          const subKey = "effort:" + baseId;
          if (session.subFlyKey === subKey && session.subFlyEl && session.subFlyEl.isConnected) {
            closeSubFlyout();
          } else {
            openSubEffortFlyout(btn, flyEl);
          }
          return;
        }
        const eff = btn.getAttribute("data-effort");
        const mid = btn.getAttribute("data-model-id");
        const orchBase = btn.getAttribute("data-orch-base");
        if (eff) {
          store.setEffort(eff, stype === "orchestrator" ? "orchestrator" : "direct");
          const targetMid = rowEl.getAttribute("data-model-id");
          if (targetMid) store.selectModel(targetMid);
          applySelectionToTrigger(anchorEl, store.getState(), store.getState().selectedModelId);
          closeLivePicker();
          return;
        }
        if (stype === "orchestrator" && orchBase) {
          store.setOrchestratorBaseModel(orchBase);
          applySelectionToTrigger(anchorEl, store.getState(), store.getState().selectedModelId);
          closeLivePicker();
          return;
        }
        if (mid) {
          store.selectModel(mid);
          applySelectionToTrigger(anchorEl, store.getState(), mid);
          closeLivePicker();
        }
      });
    }

    function renderHost() {
      const ab = shouldUseCustomModelPop();
      if (ab) {
        const res = mountModelPopSurfaceAB(hostEl, { bindEvents: false });
        if (res.mounted) {
          hostEl.setAttribute("data-csg-render-mode", "custom");
          return;
        }
      }
      hostEl.setAttribute("data-csg-render-mode", "js");
      const snap = store.getState();
      const puterList = snap.puterModels || [];
      const renderKey = [
        snap.selectedModelId || "",
        snap.effort || "",
        snap.modelLocked ? "1" : "0",
        puterList.length + ":" + (puterList[0] ? (puterList[0].modelName || puterList[0].id || "") : ""),
        (snap.detectedModels || []).map(function (m) { return (m.modelName || "") + ":" + (m.enabled ? "1" : "0"); }).join(",")
      ].join("|");
      const existingPanel = hostEl.querySelector('[data-testid="model-selector-panel"]');
      if (existingPanel && session.lastRenderedKey === renderKey) {
        return;
      }
      const isRerender = Boolean(existingPanel);
      session.lastRenderedKey = renderKey;
      hostEl.innerHTML = renderModelPickerHtml(snap, { live: true });
      const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
      if (panelEl) {
        if (isRerender) {
          const elapsedMs = Date.now() - (session.openedAtMs || 0);
          if (elapsedMs > 200) {
            panelEl.setAttribute("data-no-enter-anim", "1");
          } else {
            panelEl.style.animationDelay = "-" + Math.max(0, elapsedMs) + "ms";
          }
        }
        panelEl.style.position = "fixed";
        panelEl.style.visibility = "hidden";
        positionPanelAboveTrigger(panelEl, anchorEl);
        panelEl.style.visibility = "";
        const handleRowHover = function (ev) {
          const t = ev && ev.target;
          const rowEl = t && t.closest ? t.closest("[data-submenu-type]") : null;
          if (rowEl && panelEl.contains(rowEl)) {
            scheduleFlyoutOpen(rowEl, panelEl);
            return;
          }
          const plainBtn = t && t.closest ? t.closest("button:not([data-submenu-type])") : null;
          if (plainBtn && panelEl.contains(plainBtn)) {
            cancelFlyoutOpen();
            scheduleFlyoutClose();
          }
        };
        panelEl.addEventListener("pointerover", handleRowHover);
        panelEl.addEventListener("pointerenter", handleRowHover, true);
        const rows = panelEl.querySelectorAll("[data-submenu-type]");
        for (let i = 0; i < rows.length; i++) {
          (function (rowEl) {
            rowEl.addEventListener("mouseenter", function () { scheduleFlyoutOpen(rowEl, panelEl); });
            rowEl.addEventListener("focus", function () { openFlyoutForRow(rowEl, panelEl); });
          })(rows[i]);
        }
        const plainRows = panelEl.querySelectorAll("button:not([data-submenu-type])");
        for (let j = 0; j < plainRows.length; j++) {
          plainRows[j].addEventListener("mouseenter", function () {
            cancelFlyoutOpen();
            scheduleFlyoutClose();
          });
        }
        const scrollEl = panelEl.querySelector(".csg-model-picker-scroll");
        if (scrollEl) {
          scrollEl.addEventListener("scroll", function () {
            hideCompactTooltip();
            if (session.flyEl && session.flyEl.isConnected) {
              positionFlyout(session.flyEl, session.parentRowEl || panelEl, panelEl);
            }
            if (session.subFlyEl && session.subFlyEl.isConnected && session.flyEl && session.flyEl.isConnected) {
              positionFlyout(session.subFlyEl, session.subParentRowEl || session.flyEl, session.flyEl);
            }
          }, { passive: true });
        }
        if (typeof ResizeObserver === "function") {
          if (session.panelRo && typeof session.panelRo.disconnect === "function") {
            try { session.panelRo.disconnect(); } catch (_) {}
          }
          session.panelRo = new ResizeObserver(function () {
            if (activeLiveSession === session && typeof session.onResize === "function") {
              session.onResize();
            }
          });
          session.panelRo.observe(panelEl);
        }
        if (isRerender && session.flyEl && session.flyEl.isConnected && session.flyKey) {
          const parts = session.flyKey.split(":");
          const fType = parts[0];
          const fKey = parts.slice(1).join(":");
          const freshRow = panelEl.querySelector(
            '[data-submenu-type="' + fType + '"][data-family-group="' + fKey + '"], ' +
            '[data-submenu-type="' + fType + '"][data-model-id="' + fKey + '"]'
          );
          if (freshRow) {
            session.parentRowEl = freshRow;
            positionFlyout(session.flyEl, freshRow, panelEl);
          }
        }
        panelEl.addEventListener("mouseleave", scheduleFlyoutClose);
        panelEl.addEventListener("mouseenter", cancelFlyoutClose);
      }
    }

    hostEl.addEventListener("mouseover", function (ev) {
      const tipTarget = ev.target && ev.target.closest ? ev.target.closest("[data-csg-tooltip]") : null;
      if (tipTarget) {
        const text = tipTarget.getAttribute("data-csg-tooltip");
        if (text) showCompactTooltip(tipTarget, text);
      }
    });
    hostEl.addEventListener("mouseout", function (ev) {
      const tipTarget = ev.target && ev.target.closest ? ev.target.closest("[data-csg-tooltip]") : null;
      if (tipTarget && (!ev.relatedTarget || !tipTarget.contains(ev.relatedTarget))) {
        hideCompactTooltip();
      }
    });
    hostEl.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const action = btn.getAttribute("data-action");
      if (action === "modelpop.lock.toggle") {
        store.toggleModelLock();
        renderHost();
        return;
      }
      if (action === "modelpop.usage.open") {
        const usageAnchor = btn;
        const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
        if (session.flyKey && session.flyKey.indexOf("usage:") === 0 && session.flyEl && session.flyEl.isConnected) {
          closeFlyout();
          return;
        }
        openFlyoutForRow(btn, panelEl);
        if (!session.flyEl) {
          closeLivePicker();
          openViewUsage({ anchorEl: anchorEl || usageAnchor });
        }
        return;
      }
      if (action === "modelpop.custom.add") {
        closeLivePicker();
        store.openCustomPopup();
        return;
      }
      if (action === "modelpop.quota.refresh") {
        fetchLiveProviders({ store: store, force: true }).then(function () {
          if (activeLiveSession === session) renderHost();
        });
        fetchPuterModels({ store: store, force: true }).then(function () {
          if (activeLiveSession === session) renderHost();
        });
        fetchLiveUsage(true);
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:modelpop:refresh-quota"));
        }
        return;
      }
      const stype = btn.getAttribute("data-submenu-type");
      const mid = btn.getAttribute("data-model-id");
      const clickedRight = Boolean(ev.target && ev.target.closest && ev.target.closest(".csg-model-row-right"));
      const isCompactOrCoarse = typeof window !== "undefined" && (
        (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
        window.innerWidth <= 767
      );
      if (stype === "effort" && mid && !clickedRight && !isCompactOrCoarse) {
        store.selectModel(mid);
        applySelectionToTrigger(anchorEl, store.getState(), mid);
        closeLivePicker();
        return;
      }
      if (stype === "family" || stype === "provider" || stype === "effort" || stype === "orchestrator" || stype === "kali") {
        const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
        const gkey = btn.getAttribute("data-family-group") || mid || "";
        const flyKey = stype + ":" + gkey;
        if (session.flyKey === flyKey && session.flyEl && session.flyEl.isConnected) {
          closeFlyout();
        } else {
          openFlyoutForRow(btn, panelEl);
        }
        return;
      }
      if (mid) {
        store.selectModel(mid);
        applySelectionToTrigger(anchorEl, store.getState(), mid);
        closeLivePicker();
      }
    });

    document.body.appendChild(hostEl);
    if (anchorEl) anchorEl.setAttribute("aria-expanded", "true");
    renderHost();
    readSharedUsageCache();
    fetchLiveUsage(false).then(function (data) {
      if (activeLiveSession === session && data) repaintOpenUsageFlyout(data);
    });
    fetchLiveProviders({ store: store }).then(function () {
      if (activeLiveSession === session) renderHost();
    });
    fetchPuterModels({ store: store }).then(function () {
      if (activeLiveSession === session && session.flyKey === "provider:puter") {
        const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
        const puterRow = panelEl ? panelEl.querySelector('[data-family-group="puter"]') : null;
        if (panelEl && puterRow) {
          closeFlyout();
          openFlyoutForRow(puterRow, panelEl);
        }
      }
    });

    session.onDocClick = function (ev) {
      const t = ev.target;
      if (hostEl.contains(t)) return;
      if (session.subFlyEl && session.subFlyEl.contains(t)) return;
      if (session.flyEl && session.flyEl.contains(t)) return;
      if (anchorEl && anchorEl.contains(t)) return;
      closeLivePicker();
    };
    session.onDocKey = function (ev) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        if (session.subFlyEl) {
          const retSubRow = session.subParentRowEl;
          closeSubFlyout();
          if (retSubRow && typeof retSubRow.focus === "function") retSubRow.focus();
          return;
        }
        if (session.flyEl) {
          const retRow = session.parentRowEl;
          closeFlyout();
          if (retRow && typeof retRow.focus === "function") retRow.focus();
          return;
        }
        closeLivePicker({ restoreFocus: true });
      } else if (ev.key === "ArrowLeft") {
        if (session.subFlyEl) {
          ev.preventDefault();
          const retSubRow = session.subParentRowEl;
          closeSubFlyout();
          if (retSubRow && typeof retSubRow.focus === "function") retSubRow.focus();
          return;
        }
        if (session.flyEl) {
          ev.preventDefault();
          const retRow = session.parentRowEl;
          closeFlyout();
          if (retRow && typeof retRow.focus === "function") retRow.focus();
        }
      } else if (ev.key === "ArrowRight") {
        if (session.subFlyEl) {
          const firstSubBtn = session.subFlyEl.querySelector("button");
          if (firstSubBtn && typeof firstSubBtn.focus === "function") {
            ev.preventDefault();
            firstSubBtn.focus();
          }
          return;
        }
        if (session.flyEl) {
          const firstBtn = session.flyEl.querySelector("button");
          if (firstBtn && typeof firstBtn.focus === "function") {
            ev.preventDefault();
            firstBtn.focus();
          }
        }
      }
    };
    session.onResizeRaf = 0;
    session.onResize = function () {
      if (session.onResizeRaf) return;
      const run = function () {
        session.onResizeRaf = 0;
        const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
        if (panelEl) {
          positionPanelAboveTrigger(panelEl, anchorEl, { side: "top", align: "start", gap: 6, margin: 8 });
        }
        if (session.flyEl && session.flyEl.isConnected && panelEl) {
          positionFlyout(session.flyEl, session.parentRowEl || panelEl, panelEl);
        }
        if (session.subFlyEl && session.subFlyEl.isConnected && session.flyEl && session.flyEl.isConnected) {
          positionFlyout(session.subFlyEl, session.subParentRowEl || session.flyEl, session.flyEl);
        }
      };
      if (typeof requestAnimationFrame === "function") {
        session.onResizeRaf = requestAnimationFrame(run);
      } else {
        run();
      }
    };
    document.addEventListener("mousedown", session.onDocClick, true);
    document.addEventListener("keydown", session.onDocKey, true);
    window.addEventListener("resize", session.onResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
      window.visualViewport.addEventListener("resize", session.onResize);
    }
    return session;
  }

  function bindLiveTrigger(triggerEl, opts) {
    if (!triggerEl || triggerEl.dataset.csgModelpopBound === "1") return false;
    ensureLiveStylesheet();
    initTriggerAria(triggerEl);
    triggerEl.dataset.csgModelpopBound = "1";
    triggerEl.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      openLivePicker(triggerEl, opts);
    });
    return true;
  }

  if (typeof document !== "undefined") {
    const triggerSel = '[data-' + 'testid="model-selector-trigger"]';
    const existingTrigger = document.querySelector(triggerSel);
    if (existingTrigger) {
      ensureLiveStylesheet();
      initTriggerAria(existingTrigger);
    }
  }

  return {
    ICON_METRICS: ICON_METRICS,
    UI_GLYPHS: UI_GLYPHS,
    renderGlyphSvg: renderGlyphSvg,
    EFFORT_ACTIONS: EFFORT_ACTIONS,
    CUSTOM_ACTIONS: CUSTOM_ACTIONS,
    CAPTURED_RECTS: CAPTURED_RECTS,
    MODEL_FAMILIES: MODEL_FAMILIES,
    FAMILY_GROUP_META: FAMILY_GROUP_META,
    FAMILY_GROUP_ORDER: FAMILY_GROUP_ORDER,
    PROVIDERS: PROVIDERS,
    PUTER_FALLBACK_MODELS: PUTER_FALLBACK_MODELS,
    HOVER_OPEN_DELAY_MS: HOVER_OPEN_DELAY_MS,
    HOVER_CLOSE_DELAY_MS: HOVER_CLOSE_DELAY_MS,
    BUILTIN_MODELS: BUILTIN_MODELS,
    BUNDLED_PERSONAS: BUNDLED_PERSONAS,
    THINKING_LEVEL_LABELS: THINKING_LEVEL_LABELS,
    getThinkingLevelsForModel: getThinkingLevelsForModel,
    EFFORT_LEVELS: EFFORT_LEVELS,
    EXEC_MODES: EXEC_MODES,
    ADAPTER_DETECTED_SEED: ADAPTER_DETECTED_SEED,
    classifyFamily: classifyFamily,
    classifyModelGroupKey: classifyModelGroupKey,
    groupCustomModels: groupCustomModels,
    getFamilyIcon: getFamilyIcon,
    renderFamilyIconHtml: renderFamilyIconHtml,
    createStore: createStore,
    getSharedStore: getSharedStore,
    fetchLiveProviders: fetchLiveProviders,
    fetchPuterModels: fetchPuterModels,
    resolvePuterModels: resolvePuterModels,
    resolveModelDisplay: resolveModelDisplay,
    MODELPOP_SURFACE_ID: MODELPOP_SURFACE_ID,
    shouldUseCustomModelPop: shouldUseCustomModelPop,
    mountModelPopSurfaceAB: mountModelPopSurfaceAB,
    fetchLiveUsage: fetchLiveUsage,
    readSharedUsageCache: readSharedUsageCache,
    writeSharedUsageCache: writeSharedUsageCache,
    humanizeModelLabel: humanizeModelLabel,
    normalizeQuotaPct: normalizeQuotaPct,
    formatResetLabel: formatResetLabel,
    extractUsageRows: extractUsageRows,
    openViewUsage: openViewUsage,
    positionPanelAboveTrigger: positionPanelAboveTrigger,
    positionFlyout: positionFlyout,
    openLivePicker: openLivePicker,
    closeLivePicker: closeLivePicker,
    bindLiveTrigger: bindLiveTrigger,
    renderModelPickerHtml: renderModelPickerHtml,
    renderLiveModelPickerHtml: renderLiveModelPickerHtml,
    renderLiveProviderSubmenuHtml: renderLiveProviderSubmenuHtml,
    renderUsageFlyoutHtml: renderUsageFlyoutHtml,
    renderOrchestratorSubmenuHtml: renderOrchestratorSubmenuHtml,
    renderKaliBaseModelSubmenuHtml: renderKaliBaseModelSubmenuHtml,
    renderFamilySubmenuHtml: renderFamilySubmenuHtml,
    renderEffortSubmenuHtml: renderEffortSubmenuHtml,
    renderExecModeMenuHtml: renderExecModeMenuHtml,
    renderCustomPopupHtml: renderCustomPopupHtml,
    renderQuotaAndContextHtml: renderQuotaAndContextHtml
  };
});
