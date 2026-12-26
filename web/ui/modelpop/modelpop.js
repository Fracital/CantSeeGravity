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
      displayName: "Antigravity",
      spriteIconId: "csg-icon-72",
      status: "PARITY",
      viewBox: "0 0 180 180",
      svgPath: "M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z",
      accent: "#909bf5"
    },
    google: {
      familyId: "google",
      displayName: "Google Gemini",
      spriteIconId: null,
      status: "DESIGN",
      viewBox: "0 -960 960 960",
      svgPath: "M480-100q-5.62,0-10.23-3.81t-6.62-9.81q-16.62-63.54-48.88-119.65T335.69-335.69T233.27-414.27T113.23-463.15q-5.62-2-9.42-6.62T100-480t3.81-10.23t9.42-6.62q63.92-16.62 120.04-48.88t102.42-78.58t78.58-102.42t48.88-120.04q2-5.62 6.42-9.42T480-860t10.12,3.81t6.12,9.42q17.23,63.92 49.5,120.04t78.58,102.42t102.42,78.58t120.04,48.88q5.62,2 9.42,6.62T860-480t-3.81,10.23t-9.42,6.62q-63.92,16.62-120.04,48.88T624.31-335.69T545.73-233.27T496.85-113.62q-2,6-6.62,9.81T480-100Z",
      accent: "#4285f4"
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
    }
  });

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

  /* 5 captured built-in model rows from 05_model_picker.json & 05_model_picker_submenu.json */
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
   * 16 imported custom models matching csg_adapter_register_imported_models():
   * 11 minimax-code, 1 opencode, 4 antigravity primary entries.
   */
  const ADAPTER_DETECTED_SEED = Object.freeze([
    { modelName: "persona:kali-beta@minimax:MiniMax-M3.1-Flash", displayName: "Kali Beta (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-epsilon@minimax:MiniMax-M3.1-Flash", displayName: "Kali Epsilon (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-gamma@minimax:MiniMax-M3.1-Flash", displayName: "Kali Gamma (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-helium@minimax:MiniMax-M3.1-Flash", displayName: "Kali Helium (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
    { modelName: "persona:kali-neon@minimax:MiniMax-M3.1-Flash", displayName: "Kali Neon (MiniMax M3.1 Flash)", providerId: "minimax-code", familyId: "minimax", enabled: true },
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
      .replace(/"/g, "&quot;");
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

  function renderFamilyIconHtml(familyId, idPrefix) {
    const info = getFamilyIcon(familyId);
    const key = String(familyId || "antigravity").toLowerCase();
    const verbatim = BRAND_SVGS && (BRAND_SVGS[key] || BRAND_SVGS[info.familyId]);
    let innerSvg;
    if (verbatim) {
      const pfx = idPrefix || ("grad_" + (++svgInstanceSeq) + "_");
      innerSvg = prefixSvgDefs(verbatim, pfx);
    } else {
      innerSvg =
        '<svg class="agy-model-logo csg-family-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" ' +
        'viewBox="' + escapeHtml(info.viewBox) + '" fill="currentColor" aria-hidden="true">' +
        '<path d="' + escapeHtml(info.svgPath) + '"></path></svg>';
    }
    const familyCls = "agy-" + escapeHtml(info.familyId) + "-logo";
    return (
      '<span class="csg-family-icon agy-model-logo ' + familyCls + ' shrink-0 inline-flex items-center justify-center" data-icon="" data-testid="model-selector-icon" ' +
      'data-family="' + escapeHtml(info.familyId) + '" data-icon-status="' + escapeHtml(info.status) + '" ' +
      'title="' + escapeHtml(info.displayName) + '">' +
      innerSvg +
      "</span>"
    );
  }

  function createStore(initialAdapterModels) {
    const seed = Array.isArray(initialAdapterModels) ? initialAdapterModels : ADAPTER_DETECTED_SEED;
    const state = {
      selectedModelId: "orchestrator-gemini-neon-medium",
      effort: "Medium",
      execMode: "turbo",
      modelLocked: (typeof window !== "undefined" && window.localStorage)
        ? window.localStorage.getItem("csg_model_locked") === "1"
        : false,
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
          enabled: m.enabled !== false
        };
      })
    };

    const listeners = [];

    function notify(reason) {
      state.syncGeneration += 1;
      const snap = getState();
      for (let i = 0; i < listeners.length; i++) {
        listeners[i](snap, reason);
      }
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:modelpop:change", {
          detail: { reason: reason, state: snap }
        }));
      }
    }

    function getState() {
      return {
        selectedModelId: state.selectedModelId,
        effort: state.effort,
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
        providers: state.providers.map(function (p) { return Object.assign({}, p); }),
        detectedModels: state.detectedModels.map(function (m) { return Object.assign({}, m); })
      };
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

    function selectModel(modelId) {
      const isBuiltin = BUILTIN_MODELS.some(function (b) { return b.id === modelId; });
      const custom = state.detectedModels.find(function (d) { return d.modelName === modelId && d.enabled; });
      if (!isBuiltin && !custom) return false;
      state.selectedModelId = modelId;
      state.pickerOpen = false;
      state.effortOpenFor = null;
      notify("model-selected");
      return true;
    }

    function setEffort(effort) {
      if (EFFORT_LEVELS.indexOf(effort) === -1) return false;
      state.effort = effort;
      state.effortOpenFor = null;
      notify("effort-changed");
      return true;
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
      setModelEnabled: setModelEnabled,
      addModel: addModel,
      removeModel: removeModel,
      selectModel: selectModel,
      setEffort: setEffort,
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

  function renderModelPickerHtml(snap) {
    const enabledCustom = snap.detectedModels.filter(function (m) { return m.enabled; });
    const familyGroups = groupCustomModels(enabledCustom);

    const builtinDomMap = {
      "gemini-neon": { domId: "csg-model-row-gemini-neon", action: "modelpop.select.gemini-neon" },
      "orchestrator-gemini-neon-medium": { domId: "csg-model-row-orchestrator", action: "modelpop.select.orchestrator" },
      "claude-sonnet-5-5": { domId: "csg-model-row-claude-sonnet", action: "modelpop.select.claude-sonnet-5-5" },
      "gemini-helium": { domId: "csg-model-row-gemini-helium", action: "modelpop.select.gemini-helium" },
      "gemini-hydrogen": { domId: "csg-model-row-gemini-hydrogen", action: "modelpop.select.gemini-hydrogen" }
    };

    let builtinRows = "";
    for (let i = 0; i < BUILTIN_MODELS.length; i++) {
      const b = BUILTIN_MODELS[i];
      const selected = snap.selectedModelId === b.id;
      const testid = b.isOrchestrator ? "model-selector-orchestrator" : "model-selector-effort-group-row";
      const meta = builtinDomMap[b.id] || { domId: "csg-model-row-" + b.id, action: "modelpop.select." + b.id };
      const submenuType = b.isOrchestrator ? "orchestrator" : "effort";
      builtinRows +=
        '<button type="button" role="menuitem" id="' + meta.domId + '" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="' + testid + '" data-model-id="' + escapeHtml(b.id) + '" ' +
        'data-submenu-type="' + submenuType + '" aria-haspopup="menu" ' +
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
      '<div role="menu" id="csg-model-selector-panel" data-side="top" data-align="start" data-open="" aria-orientation="vertical" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-model-picker-panel min-w-64 max-w-[min(24rem,calc(100vw-16px))] !w-max" data-testid="model-selector-panel">' +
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
      '<button type="button" role="menuitem" id="csg-model-selector-view-usage" class="' + AGY_OVERLAY_ITEM_CLASS + '" data-testid="model-selector-view-usage" data-action="modelpop.usage.open">' +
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
    const baseModels = BUILTIN_MODELS.filter(function (b) { return !b.isOrchestrator; });
    const orchModelId = "orchestrator-gemini-neon-medium";
    let rows = "";
    for (let i = 0; i < baseModels.length; i++) {
      const b = baseModels[i];
      const isDefault = i === 0;
      const selected = snap.selectedModelId === orchModelId && isDefault;
      rows +=
        '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-role="orchestrator-submenu-item" data-model-id="' + escapeHtml(orchModelId) + '" ' +
        'data-orch-base="' + escapeHtml(b.id) + '" ' +
        (selected ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-main csg-family-row flex items-center gap-1.5 min-w-0 flex-1 truncate">' +
        renderFamilyIconHtml(b.familyId) +
        '<span class="csg-model-row-label min-w-0 truncate text-sm text-left">' + escapeHtml(b.displayName) + "</span>" +
        '<span class="csg-model-row-effort shrink-0 opacity-70 text-sm">' + escapeHtml(snap.effort) + "</span>" +
        "</span>" +
        '<span class="csg-model-row-right flex shrink-0 pl-1 opacity-50">' +
        (selected ? '<span class="csg-model-row-check" data-checked="" aria-label="Selected">' + renderGlyphSvg("check", 14) + "</span>" : "") +
        "</span></button>";
    }
    let effortBtns = "";
    for (let i = 0; i < EFFORT_LEVELS.length; i++) {
      const lv = EFFORT_LEVELS[i];
      const active = snap.effort === lv;
      effortBtns +=
        '<button type="button" role="menuitemradio" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-effort="' + escapeHtml(lv) + '" ' +
        (active ? 'data-checked="" aria-checked="true" data-selected="true"' : 'data-unchecked="" aria-checked="false" data-selected="false"') + '>' +
        '<span class="csg-model-row-label min-w-0 truncate">' + escapeHtml(lv) + "</span>" +
        '<span class="csg-model-row-right">' + (active ? renderGlyphSvg("check", 14) : "") + "</span></button>";
    }
    return (
      '<div role="menu" data-agy-provider-flyout="orchestrator" data-side="right" data-align="start" data-open="" aria-orientation="vertical" ' +
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72">' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '"><span>Orchestrator Model</span></div>' +
      rows +
      '<div class="csg-model-sep h-px bg-border my-1 -mx-1" role="separator" aria-orientation="horizontal"></div>' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '"><span>Thinking Effort</span></div>' +
      effortBtns +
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
      'class="' + AGY_OVERLAY_PANEL_CLASS + ' agy-effort-flyout csg-family-flyout min-w-52 max-w-72">' +
      '<div class="csg-model-picker-header ' + AGY_HEADER_CLASS + '">' +
      '<span class="csg-family-row">' + renderFamilyIconHtml(grp.familyId) + "<span>" + escapeHtml(grp.label) + "</span></span>" +
      '<span class="csg-model-group-count opacity-60 text-xs">' + grp.models.length + "</span>" +
      "</div>" +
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

  function renderEffortSubmenuHtml(snap) {
    let rows = "";
    for (let i = 0; i < EFFORT_LEVELS.length; i++) {
      const lv = EFFORT_LEVELS[i];
      const active = snap.effort === lv;
      const domId = EFFORT_DOM_IDS[lv];
      const actionName = EFFORT_ACTIONS[lv];
      rows +=
        '<button type="button" role="menuitemradio" id="' + domId + '" class="' + AGY_OVERLAY_ITEM_CLASS + '" ' +
        'data-testid="model-selector-effort-option" data-effort="' + escapeHtml(lv) + '" ' +
        'data-action="' + actionName + '" ' +
        (active ? 'data-checked="" aria-checked="true" ' : 'data-unchecked="" aria-checked="false" ') +
        'data-selected="' + (active ? "true" : "false") + '">' +
        '<span class="csg-model-row-label min-w-0 truncate">' + escapeHtml(lv) + "</span>" +
        '<span class="csg-model-row-right" ' + (active ? 'data-checked="" ' : "") + 'aria-hidden="true">' + (active ? renderGlyphSvg("check", 14) : "") + "</span>" +
        "</button>";
    }
    return (
      '<div role="menu" id="csg-effort-submenu" data-side="right" data-align="start" data-open="" aria-orientation="vertical" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-effort-submenu min-w-40 max-w-60" data-testid="model-selector-effort-group">' +
      '<div id="csg-effort-header" class="csg-model-picker-header ' + AGY_HEADER_CLASS + '" data-testid="model-selector-effort-header" data-action="modelpop.effort.info">' +
      "<span>Thinking Effort</span>" +
      '<span data-testid="model-selector-effort-info" title="Controls reasoning budget per turn">' + renderGlyphSvg("info", 13) + "</span>" +
      "</div>" +
      rows +
      "</div>"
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
        '<button type="button" role="menuitem" id="' + meta.domId + '" class="csg-exec-mode-row" ' +
        'data-exec-mode="' + escapeHtml(m.id) + '" data-action="' + meta.action + '" data-selected="' + (checked ? "true" : "false") + '">' +
        "<div>" +
        '<div class="csg-exec-mode-title"><span>' + escapeHtml(m.label) + "</span>" +
        (m.badge ? '<span class="csg-model-row-badge">' + escapeHtml(m.badge) + "</span>" : "") +
        "</div>" +
        '<div class="csg-exec-mode-desc">' + escapeHtml(m.description) + "</div>" +
        "</div>" +
        '<span class="csg-model-row-right">' + (checked ? renderGlyphSvg("check", 14) : "") + "</span>" +
        "</button>";
    }
    return (
      '<div role="menu" id="csg-exec-mode-menu" data-side="top" data-align="end" data-open="" aria-orientation="vertical" class="' + AGY_OVERLAY_PANEL_CLASS + ' csg-exec-mode-menu" data-testid="execution-mode-menu">' +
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

  function openViewUsage() {
    if (
      typeof window !== "undefined" &&
      window.CSGOverviewPanel &&
      typeof window.CSGOverviewPanel.toggleUsageSection === "function"
    ) {
      window.CSGOverviewPanel.toggleUsageSection(true);
      return true;
    }
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
      return true;
    }
    return false;
  }

  function positionPanelAboveTrigger(panelEl, anchorEl) {
    if (!panelEl || typeof window === "undefined") return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const anchorRect = anchorEl && anchorEl.getBoundingClientRect
      ? anchorEl.getBoundingClientRect()
      : { left: 16, right: 240, top: vh - 48, bottom: vh - 20 };
    panelEl.style.maxHeight = "calc(100vh - 96px)";
    const panelRect = panelEl.getBoundingClientRect();
    const panelW = Math.min(vw - 24, Math.max(panelEl.offsetWidth || 0, panelRect.width || 340));
    const panelH = Math.min(vh - 96, Math.max(panelEl.offsetHeight || 0, panelRect.height || 260));
    const left = Math.max(12, Math.min(anchorRect.left, vw - panelW - 12));
    let top = anchorRect.top - panelH - 6;
    let side = "top";
    if (top < 12) {
      const belowTop = anchorRect.bottom + 6;
      if (belowTop + panelH <= vh - 12) {
        top = belowTop;
        side = "bottom";
      } else {
        top = Math.max(12, vh - panelH - 12);
      }
    }
    panelEl.setAttribute("data-side", side);
    panelEl.style.position = "fixed";
    panelEl.style.left = Math.round(left) + "px";
    panelEl.style.top = Math.round(top) + "px";
  }

  function positionFlyout(flyEl, rowEl, popEl) {
    if (!flyEl || typeof window === "undefined") return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const rowRect = rowEl && rowEl.getBoundingClientRect
      ? rowEl.getBoundingClientRect()
      : { left: 0, right: 200, top: 80, bottom: 112 };
    const popRect = popEl && popEl.getBoundingClientRect ? popEl.getBoundingClientRect() : rowRect;
    flyEl.style.maxHeight = "calc(100vh - 96px)";
    const flyRect = flyEl.getBoundingClientRect();
    const flyW = Math.min(vw - 24, Math.max(flyEl.offsetWidth || 0, flyRect.width || 220));
    const flyH = Math.min(vh - 96, Math.max(flyEl.offsetHeight || 0, flyRect.height || 180));
    let left = popRect.right - 2;
    let side = "right";
    if (left + flyW > vw - 12) {
      const leftCandidate = popRect.left - flyW - 4;
      if (leftCandidate >= 12) {
        left = leftCandidate;
        side = "left";
      } else {
        left = Math.max(12, vw - flyW - 12);
      }
    }
    const top = Math.max(12, Math.min(rowRect.top - 5, vh - flyH - 12));
    flyEl.setAttribute("data-side", side);
    flyEl.style.position = "fixed";
    flyEl.style.left = Math.round(left) + "px";
    flyEl.style.top = Math.round(top) + "px";
  }

  let sharedStore = null;
  let activeLiveSession = null;
  let lastProvidersFetchMs = 0;
  let providersFetchInFlight = null;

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
    const builtin = BUILTIN_MODELS.find(function (b) { return b.id === modelId; });
    if (builtin) {
      const sub = builtin.isOrchestrator ? builtin.effortLabel : snap.effort;
      return {
        family: builtin.displayName,
        variant: sub,
        full: builtin.displayName + (sub ? " " + sub : ""),
        familyId: builtin.familyId,
        id: builtin.id
      };
    }
    const custom = snap.detectedModels.find(function (m) { return m.modelName === modelId; });
    if (custom) {
      return {
        family: custom.displayName,
        variant: "",
        full: custom.displayName,
        familyId: custom.familyId,
        id: custom.modelName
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
    anchorEl.setAttribute("aria-label", "Select model, current: " + info.full);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("csg_active_model", info.full);
      }
    } catch (_) {}
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:model-selected", { detail: info }));
    }
  }

  function closeLivePicker() {
    if (!activeLiveSession) return;
    const s = activeLiveSession;
    activeLiveSession = null;
    if (s.closeTimer) clearTimeout(s.closeTimer);
    if (s.flyEl && s.flyEl.parentNode) s.flyEl.parentNode.removeChild(s.flyEl);
    if (s.hostEl && s.hostEl.parentNode) s.hostEl.parentNode.removeChild(s.hostEl);
    if (s.onDocClick) document.removeEventListener("mousedown", s.onDocClick, true);
    if (s.onDocKey) document.removeEventListener("keydown", s.onDocKey, true);
    if (s.onResize) window.removeEventListener("resize", s.onResize);
    if (s.anchorEl) s.anchorEl.setAttribute("aria-expanded", "false");
  }

  function ensureLiveStylesheet() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.querySelector('link[data-csg-modelpop-css="1"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/ui/modelpop/modelpop_append.css";
    link.setAttribute("data-csg-modelpop-css", "1");
    document.head.appendChild(link);
  }

  function initTriggerAria(triggerEl) {
    if (!triggerEl) return;
    if (!triggerEl.hasAttribute("aria-haspopup")) {
      triggerEl.setAttribute("aria-haspopup", "menu");
    }
    if (!triggerEl.hasAttribute("aria-expanded")) {
      triggerEl.setAttribute("aria-expanded", "false");
    }
  }

  function openLivePicker(anchorEl, opts) {
    if (typeof document === "undefined") return null;
    ensureLiveStylesheet();
    initTriggerAria(anchorEl);
    const wasSame = activeLiveSession && activeLiveSession.anchorEl === anchorEl;
    closeLivePicker();
    if (wasSame && !(opts && opts.forceOpen)) return null;

    const store = (opts && opts.store) || getSharedStore();
    const hostEl = document.createElement("div");
    hostEl.className = "csg-modelpop-layer csg-modelpop-live";
    hostEl.setAttribute("data-csg-modelpop-live", "1");

    const session = {
      anchorEl: anchorEl || null,
      hostEl: hostEl,
      flyEl: null,
      flyKey: null,
      closeTimer: null,
      onDocClick: null,
      onDocKey: null,
      onResize: null
    };
    activeLiveSession = session;

    function closeFlyout() {
      if (session.closeTimer) {
        clearTimeout(session.closeTimer);
        session.closeTimer = null;
      }
      if (session.flyEl && session.flyEl.parentNode) {
        session.flyEl.parentNode.removeChild(session.flyEl);
      }
      session.flyEl = null;
      session.flyKey = null;
    }

    function scheduleFlyoutClose() {
      if (session.closeTimer) clearTimeout(session.closeTimer);
      session.closeTimer = setTimeout(closeFlyout, 180);
    }

    function cancelFlyoutClose() {
      if (session.closeTimer) {
        clearTimeout(session.closeTimer);
        session.closeTimer = null;
      }
    }

    function openFlyoutForRow(rowEl, panelEl) {
      const stype = rowEl.getAttribute("data-submenu-type");
      const gkey = rowEl.getAttribute("data-family-group") || rowEl.getAttribute("data-model-id") || "";
      const flyKey = stype + ":" + gkey;
      cancelFlyoutClose();
      if (session.flyKey === flyKey && session.flyEl && session.flyEl.isConnected) return;
      closeFlyout();

      const snap = store.getState();
      let html = "";
      if (stype === "orchestrator") {
        html = renderOrchestratorSubmenuHtml(snap);
      } else if (stype === "effort") {
        html = renderEffortSubmenuHtml(snap);
      } else if (stype === "family") {
        html = renderFamilySubmenuHtml(snap, gkey);
      }
      if (!html) return;

      const wrap = document.createElement("div");
      wrap.className = "csg-modelpop-layer csg-modelpop-live";
      wrap.innerHTML = html;
      const flyEl = wrap.firstElementChild;
      if (!flyEl) return;
      flyEl.classList.add("agy-effort-flyout", "csg-modelpop-live");
      document.body.appendChild(flyEl);
      positionFlyout(flyEl, rowEl, panelEl);
      session.flyEl = flyEl;
      session.flyKey = flyKey;

      flyEl.addEventListener("mouseenter", cancelFlyoutClose);
      flyEl.addEventListener("mouseleave", scheduleFlyoutClose);
      flyEl.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const eff = btn.getAttribute("data-effort");
        const mid = btn.getAttribute("data-model-id");
        if (eff) {
          store.setEffort(eff);
          const targetMid = rowEl.getAttribute("data-model-id");
          if (targetMid) store.selectModel(targetMid);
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
      const snap = store.getState();
      hostEl.innerHTML = renderModelPickerHtml(snap);
      const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
      if (panelEl) {
        positionPanelAboveTrigger(panelEl, anchorEl);
        const rows = panelEl.querySelectorAll("[data-submenu-type]");
        for (let i = 0; i < rows.length; i++) {
          (function (rowEl) {
            rowEl.addEventListener("mouseenter", function () { openFlyoutForRow(rowEl, panelEl); });
            rowEl.addEventListener("focus", function () { openFlyoutForRow(rowEl, panelEl); });
          })(rows[i]);
        }
        panelEl.addEventListener("mouseleave", scheduleFlyoutClose);
        panelEl.addEventListener("mouseenter", cancelFlyoutClose);
      }
    }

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
        closeLivePicker();
        openViewUsage();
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
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:modelpop:refresh-quota"));
        }
        return;
      }
      const stype = btn.getAttribute("data-submenu-type");
      const mid = btn.getAttribute("data-model-id");
      if (stype === "family") {
        const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
        openFlyoutForRow(btn, panelEl);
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
    fetchLiveProviders({ store: store }).then(function () {
      if (activeLiveSession === session) renderHost();
    });

    session.onDocClick = function (ev) {
      const t = ev.target;
      if (hostEl.contains(t)) return;
      if (session.flyEl && session.flyEl.contains(t)) return;
      if (anchorEl && anchorEl.contains(t)) return;
      closeLivePicker();
    };
    session.onDocKey = function (ev) {
      if (ev.key === "Escape") closeLivePicker();
    };
    session.onResize = function () {
      const panelEl = hostEl.querySelector('[data-testid="model-selector-panel"]');
      if (panelEl) positionPanelAboveTrigger(panelEl, anchorEl);
      closeFlyout();
    };
    document.addEventListener("mousedown", session.onDocClick, true);
    document.addEventListener("keydown", session.onDocKey, true);
    window.addEventListener("resize", session.onResize);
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
    BUILTIN_MODELS: BUILTIN_MODELS,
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
    openViewUsage: openViewUsage,
    positionPanelAboveTrigger: positionPanelAboveTrigger,
    positionFlyout: positionFlyout,
    openLivePicker: openLivePicker,
    closeLivePicker: closeLivePicker,
    bindLiveTrigger: bindLiveTrigger,
    renderModelPickerHtml: renderModelPickerHtml,
    renderOrchestratorSubmenuHtml: renderOrchestratorSubmenuHtml,
    renderFamilySubmenuHtml: renderFamilySubmenuHtml,
    renderEffortSubmenuHtml: renderEffortSubmenuHtml,
    renderExecModeMenuHtml: renderExecModeMenuHtml,
    renderCustomPopupHtml: renderCustomPopupHtml,
    renderQuotaAndContextHtml: renderQuotaAndContextHtml
  };
});
