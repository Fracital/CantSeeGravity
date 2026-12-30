/*
 * Data-driven controller for Antigravity Account Switching, Primary Account,
 * AI Studio, Claude, ChatGPT, MiniMax, OpenCode, Freebuff, Quota/Reset,
 * BeyondCorp PAC, and WebAuthn/caBLEv2.
 *
 * Bridges directly to:
 *   1. window.csgAccountsApi (C11 core: csg_accounts_set_primary,
 *      csg_accounts_claim_banked_reset, csg_accounts_select_for_ide,
 *      csg_accounts_select_for_inference)
 *   2. window.agyAccountBridge (captured preload.js L2384-2416)
 *   3. Local deterministic store mirroring src/accounts/csg_accounts.c when
 *      previewed standalone outside Electron/WASM.
 */
(function () {
  "use strict";

  const DEFAULT_AVATAR_SRC = "/ui/accounts/avatar.png";
  const VERBATIM_FAMILY_SVGS = {"antigravity":"<svg width=\"14\" height=\"14\" aria-hidden=\"true\" class=\"shrink-0 select-none agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 400 400\" fill=\"none\"><defs><linearGradient id=\"plG\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#a7afd5\"/><stop offset=\"100%\" stop-color=\"#898eb9\"/></linearGradient><linearGradient id=\"capLipG\" x1=\"-51.2\" y1=\"0\" x2=\"56.1\" y2=\"0\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#505467\" stop-opacity=\"0.79\"/><stop offset=\"52%\" stop-color=\"#505467\" stop-opacity=\"0.91\"/><stop offset=\"100%\" stop-color=\"#505467\" stop-opacity=\"0.34\"/></linearGradient><linearGradient id=\"liqG\" x1=\"0\" y1=\"-14.8\" x2=\"0\" y2=\"133.3\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#e98602\"/><stop offset=\"52%\" stop-color=\"#e25b02\"/><stop offset=\"100%\" stop-color=\"#971d02\"/></linearGradient><linearGradient id=\"nbG\" x1=\"0\" y1=\"-78\" x2=\"0\" y2=\"115\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#6e70aa\" stop-opacity=\"0.49\"/><stop offset=\"30%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"68%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"100%\" stop-color=\"#363b8a\" stop-opacity=\"1\"/></linearGradient><linearGradient id=\"drG\" x1=\"0.2\" y1=\"0\" x2=\"0.8\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f27c00\"/><stop offset=\"100%\" stop-color=\"#e05a00\"/></linearGradient><linearGradient id=\"pdG\" x1=\"0.2\" y1=\"0\" x2=\"0.5\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f98300\"/><stop offset=\"100%\" stop-color=\"#e45a00\"/></linearGradient><radialGradient id=\"drGlow\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#ffd580\" stop-opacity=\"0.49\"/><stop offset=\"100%\" stop-color=\"#ff9900\" stop-opacity=\"0\"/></radialGradient><clipPath id=\"brClip\"><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\"/></clipPath><clipPath id=\"drClip\"><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\"/></clipPath><clipPath id=\"pdClip\"><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\"/></clipPath></defs><ellipse cx=\"116.9\" cy=\"356.8\" rx=\"109.4\" ry=\"20.8\" fill=\"#191919\" fill-opacity=\"0.26\"/><ellipse cx=\"328.1\" cy=\"352.5\" rx=\"72.5\" ry=\"16\" fill=\"#191919\" fill-opacity=\"0.23\"/><g transform=\"translate(181.5,159.5) rotate(-38.55)\"><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"url(#plG)\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"url(#plG)\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"#99cccc\" fill-opacity=\"0.32\"/><g clip-path=\"url(#brClip)\"><path d=\"M-62.4,-14.8C-12.8,-4.6 10.3,20.1 60.8,39.8L60.8,139.3L-62.4,139.3Z\" fill=\"url(#liqG)\"/><path d=\"M-58.4,-14.8C-12.8,-4.6 10.3,20.1 56.8,39.8\" stroke=\"#ffc066\" stroke-width=\"2\" stroke-opacity=\"0.36\" fill=\"none\"/><rect x=\"-40.3\" y=\"-86\" width=\"22.8\" height=\"214\" fill=\"#474781\" fill-opacity=\"0.33\"/><path d=\"M12.5,128Q48.7,124 48.7,87.7\" stroke=\"#fff4f0\" stroke-width=\"12.3\" stroke-linecap=\"round\" stroke-opacity=\"0.72\" fill=\"none\"/><rect x=\"27.5\" y=\"-82\" width=\"8.4\" height=\"206\" fill=\"#ffffff\" fill-opacity=\"0.75\"/><rect x=\"40.6\" y=\"-82\" width=\"7.1\" height=\"202\" fill=\"#ffffff\" fill-opacity=\"0.88\"/><rect x=\"36.2\" y=\"-78\" width=\"5.3\" height=\"193\" fill=\"url(#nbG)\"/><rect x=\"8.6\" y=\"-72.5\" width=\"36.8\" height=\"9.7\" fill=\"#ffffff\" fill-opacity=\"0.63\"/><rect x=\"8.6\" y=\"-51\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"-4.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"41.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"88\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/></g><ellipse cx=\"-0.8\" cy=\"-98.2\" rx=\"54.7\" ry=\"17.5\" fill=\"#d1e7ee\"/><path d=\"M-54.4,-98.2A53.6,18.4 0 0 0 52.8,-98.2\" fill=\"none\" stroke=\"url(#capLipG)\" stroke-width=\"8.9\" stroke-linecap=\"round\"/><ellipse cx=\"-24\" cy=\"-91.7\" rx=\"13.6\" ry=\"6.5\" transform=\"rotate(2 -24 -91.7)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"none\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><ellipse cx=\"-37.8\" cy=\"116.8\" rx=\"7.3\" ry=\"11.2\" transform=\"rotate(-31.3 -37.8 116.8)\" fill=\"#ffffff\" fill-opacity=\"0.87\"/><path d=\"M0,-185.3L-12.4,-99Q0,-93 12.4,-99Z\" fill=\"#2b5050\"/><path d=\"M0.6,-182.3L1.4,-100L8.2,-101Z\" fill=\"#d7e0e0\" fill-opacity=\"0.87\"/></g><g><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"url(#drG)\"/><g clip-path=\"url(#drClip)\"><path d=\"M16.6,129.8C10.6,157.8 12.6,169.2 41.8,175.2\" stroke=\"#ffc870\" stroke-width=\"4.8\" stroke-linecap=\"round\" stroke-opacity=\"0.37\" fill=\"none\"/><ellipse cx=\"26\" cy=\"164\" rx=\"18\" ry=\"11\" fill=\"url(#drGlow)\"/><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"none\" stroke=\"#a73c00\" stroke-width=\"14\" stroke-linejoin=\"round\"/><ellipse cx=\"27\" cy=\"163\" rx=\"11.3\" ry=\"6.3\" transform=\"rotate(15.3 27 163)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g><g><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"url(#pdG)\"/><g clip-path=\"url(#pdClip)\"><path d=\"M34,323C45,306 88,294 135,289\" stroke=\"#ffc978\" stroke-width=\"4.9\" stroke-linecap=\"round\" stroke-opacity=\"0.21\" fill=\"none\"/><path d=\"M33.4,326.3C43.3,340.5 123.3,346.3 175.9,340C198.9,336.1 207.3,327.5 210,319.5\" stroke=\"#ffce88\" stroke-width=\"10\" stroke-linecap=\"round\" stroke-opacity=\"0.8\" fill=\"none\"/><path d=\"M160.7,296.7C157.1,312.7 152.9,312.1 163.3,313.1\" stroke=\"#ffce88\" stroke-width=\"11.1\" stroke-linecap=\"round\" stroke-opacity=\"0.84\" fill=\"none\"/><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"none\" stroke=\"#a73800\" stroke-width=\"16.3\" stroke-linejoin=\"round\"/><ellipse cx=\"54.3\" cy=\"335.6\" rx=\"10.7\" ry=\"6.9\" transform=\"rotate(25 54.3 335.6)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g></svg>","gemini-cli":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gcli-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gcli-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gcli-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gcli-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gcli-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gcli-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gcli-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gcli-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gcli-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gcli-b)\"/></svg>","ai-studio":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-ais-acc-1-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-ais-acc-1-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-1-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-1-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-1-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-1-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-1-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-1-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-1-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-1-b)\"/></svg>","claude-code":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"claude\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#d97757\" class=\"shrink-0 select-none agy-claude-logo agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;color:#d97757;\"><path d=\"M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z\"/></svg>","chatgpt-web":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"chatgpt\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#10a37f\" class=\"shrink-0 select-none agy-openai-logo agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;color:#10a37f;\"><path d=\"M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z\" fill=\"#10a37f\"/></svg>","minimax-code":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"minimax\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" class=\"shrink-0 select-none agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-mm-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#ff6b6b\"/><stop offset=\"50%\" stop-color=\"#e23b7c\"/><stop offset=\"100%\" stop-color=\"#7c3aed\"/></linearGradient></defs><rect x=\"0.5\" y=\"0.5\" width=\"23\" height=\"23\" rx=\"5\" fill=\"#000000\"/><rect x=\"3.5\" y=\"9\" width=\"2.4\" height=\"6\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"7.1\" y=\"6\" width=\"2.4\" height=\"12\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"10.7\" y=\"8\" width=\"2.4\" height=\"8\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"14.3\" y=\"4.5\" width=\"2.4\" height=\"15\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"17.9\" y=\"8.5\" width=\"2.4\" height=\"7\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/></svg>","opencode":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"opencode\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#8b5cf6\" fill-rule=\"evenodd\" class=\"shrink-0 select-none agy-opencode-logo agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;color:#8b5cf6;\"><path d=\"M16 6H8v12h8V6zm4 16H4V2h16v20z\"></path></svg>","freebuff":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"freebuff\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#22c55e\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"shrink-0 select-none agy-model-logo csg-family-icon\" style=\"display:block;width:14px;height:14px;\"><path d=\"M13 2 3 14h9l-1 8 10-12h-9l1-8Z\"/></svg>","gemini":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gem-acc-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gem-acc-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-acc-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-acc-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-acc-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-acc-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-acc-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-acc-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-acc-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-acc-b)\"/></svg>","aistudio":"<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-ais-acc-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-ais-acc-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ais-acc-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ais-acc-b)\"/></svg>"};

  const PROVIDERS = [
    {
      slug: "antigravity",
      displayName: "Darkmatter",
      flowLabel: "Loopback PKCE S256",
      bridgeMethod: "signInAntigravityGoogle",
      canBeIdePrimary: true,
      endpoint: "https://daily-cloudcode-pa.googleapis.com",
      authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      clientId: "1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com",
      iconName: "DarkmatterIcon",
      iconViewBox: "0 0 180 180",
      iconPath: ""
    },
    {
      slug: "gemini-cli",
      displayName: "Gemini CLI",
      flowLabel: "Loopback PKCE S256",
      bridgeMethod: "signInAntigravityGoogle",
      canBeIdePrimary: true,
      endpoint: "https://cloudcode-pa.googleapis.com",
      authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      clientId: "681255809395-oo8ft2oprdrnp9e3aqf6av3hmdib135j.apps.googleusercontent.com",
      iconName: "SparkIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M480-100q-5.62,0-10.23-3.81t-6.62-9.81q-16.62-63.54-48.88-119.65T335.69-335.69T233.27-414.27T113.23-463.15q-5.62-2-9.42-6.62T100-480t3.81-10.23t9.42-6.62q63.92-16.62 120.04-48.88t102.42-78.58t78.58-102.42t48.88-120.04q2-5.62 6.42-9.42T480-860t10.12,3.81t6.12,9.42q17.23,63.92 49.5,120.04t78.58,102.42t102.42,78.58t120.04,48.88q5.62,2 9.42,6.62T860-480t-3.81,10.23t-9.42,6.62q-63.92,16.62-120.04,48.88T624.31-335.69T545.73-233.27T496.85-113.62q-2,6-6.62,9.81T480-100Z"
    },
    {
      slug: "ai-studio",
      displayName: "Google AI Studio",
      flowLabel: "API Key / Web Session",
      bridgeMethod: "signInAiStudioWeb",
      captureMethod: "captureAiStudioWeb",
      canBeIdePrimary: false,
      endpoint: "https://generativelanguage.googleapis.com",
      authUrl: "https://aistudio.google.com",
      iconName: "AutoAwesomeIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"
    },
    {
      slug: "claude-code",
      displayName: "Claude Code & Desktop",
      flowLabel: "Code-Copy PKCE S256",
      bridgeMethod: "saveClaudeDesktopProfile",
      launchMethod: "launchClaudeDesktop",
      canBeIdePrimary: false,
      endpoint: "https://api.anthropic.com",
      authUrl: "https://claude.com/cai/oauth/authorize",
      clientId: "9d1c250a-e61b-44d9-88ed-5944d1962f5e",
      iconName: "SmartToyIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M180-380q-41.92,0-70.96-29.04T80-480t29.04-70.96T180-580v-87.69q0-29.83 21.24-51.07T252.31-740H380q0-41.92 29.04-70.96T480-840t70.96,29.04T580-740H707.69q29.83,0 51.07,21.24T780-667.69V-580q41.92,0 70.96,29.04T880-480t-29.04,70.96T780-380v167.69q0,29.83-21.24,51.07T707.69-140H252.31q-29.83,0-51.07-21.24T180-212.31V-380Zm215.38-84.57Q410-479.14 410-499.95t-14.57-35.43T360.05-550t-35.43,14.57T310-500.05t14.57,35.43T359.95-450t35.43-14.57Zm240,0Q650-479.14 650-499.95t-14.57-35.43T600.05-550t-35.43,14.57T550-500.05t14.57,35.43T599.95-450t35.43-14.57ZM330-290H630v-60H330v60Zm-77.69,90H707.69q5.39,0 8.85-3.46t3.46-8.85V-667.69q0-5.39-3.46-8.85T707.69-680H252.31q-5.39,0-8.85,3.46T240-667.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM480-440Z"
    },
    {
      slug: "chatgpt-web",
      displayName: "ChatGPT Web",
      flowLabel: "Browser Session Capture",
      bridgeMethod: "signInChatGptWeb",
      captureMethod: "captureChatGptWeb",
      canBeIdePrimary: false,
      endpoint: "https://chatgpt.com",
      authUrl: "https://chatgpt.com/auth/login",
      iconName: "ChatIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"
    },
    {
      slug: "minimax-code",
      displayName: "MiniMax Agent",
      flowLabel: "Device Code PKCE S256",
      bridgeMethod: "signInMiniMaxDevice",
      canBeIdePrimary: false,
      endpoint: "https://agent.minimax.io",
      authUrl: "https://account.minimax.io/oauth2/device/code",
      clientId: "mcode-public",
      iconName: "BoltIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z"
    },
    {
      slug: "opencode",
      displayName: "OpenCode",
      flowLabel: "API Key / Bearer",
      bridgeMethod: "saveApiKeyProfile",
      canBeIdePrimary: false,
      endpoint: "https://opencode.ai",
      iconName: "TerminalIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z"
    },
    {
      slug: "freebuff",
      displayName: "Freebuff",
      flowLabel: "API Key / Bearer",
      bridgeMethod: "saveApiKeyProfile",
      canBeIdePrimary: false,
      endpoint: "https://api.codebuff.com",
      iconName: "CloudIcon",
      iconViewBox: "0 -960 960 960",
      iconPath: "M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z"
    }
  ];

  /* Initial data-driven account entries matching pane_usage.png & src/accounts/csg_accounts.h */
  const state = {
    activeTab: "account",
    autoSwitch: true,
    overagesEnabled: true,
    telemetryEnabled: false,
    hideAccountInfo: false,
    flexCredits: 0,
    pacState: "UNCONFIGURED",
    cableQrActive: false,
    accounts: []
  };

  function $(id) {
    return document.getElementById(id) || document.querySelector('[data-role="' + id + '"]');
  }

  function showStatus(msg) {
    const el = $("agy-status-banner");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("visible");
  }

  function initials(name, email) {
    const src = (name || email || "?").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  }

  function loadAuthenticatedSessionAccounts() {
    if (window.csgAccountsApi && typeof window.csgAccountsApi.list === "function") {
      try {
        const list = window.csgAccountsApi.list();
        if (Array.isArray(list) && list.length > 0) return list;
      } catch (_e) {}
    }
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    if (ssr && ssr.authenticated === true && ssr.account && typeof ssr.account === "object") {
      const a = ssr.account;
      return [{
        id: a.id || "acct-session",
        email: a.email || "",
        displayName: a.displayName || a.display_name || a.name || "",
        label: "primary",
        provider: a.provider || "antigravity",
        planTier: a.planTier || a.plan_tier || a.plan || "",
        role: "primary",
        state: "active",
        geminiWeeklyPct: 0,
        gemini5hPct: 0,
        claudeWeeklyPct: 0,
        resetIn: "",
        bankedResetAvailable: false,
        avatarUrl: a.avatarUrl || a.avatar_url || a.avatarSrc || ""
      }];
    }
    return [];
  }

  function getPrimaryAccount() {
    if (state.accounts.length === 0) {
      const sessionAccounts = loadAuthenticatedSessionAccounts();
      if (sessionAccounts.length > 0) state.accounts = sessionAccounts;
    }
    return state.accounts.find((a) => a.role === "primary") || state.accounts[0] || null;
  }

  function ringColor(pct) {
    if (pct >= 50) return "#7aae66";
    if (pct >= 15) return "#f3c949";
    return "#de5555";
  }

  function createQuotaRingSvg(pct) {
    const r = 9;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const dashOffset = c * (1 - clamped / 100);
    const color = ringColor(clamped);
    return (
      '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="' + r + '" fill="none" stroke="rgb(255 255 255 / 0.12)" stroke-width="2.5"></circle>' +
      '<circle cx="12" cy="12" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="2.5" ' +
      'stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + dashOffset.toFixed(2) + '" ' +
      'stroke-linecap="round" transform="rotate(-90 12 12)"></circle></svg>'
    );
  }

  /* Real API adapters: always call window.csgAccountsApi or window.agyAccountBridge first */
  async function apiSetPrimary(accountId) {
    if (window.csgAccountsApi && typeof window.csgAccountsApi.setPrimary === "function") {
      const ok = window.csgAccountsApi.setPrimary(accountId);
      if (!ok) {
        showStatus("csg_accounts_set_primary(" + accountId + ") returned false");
        return false;
      }
    }
    if (window.agyAccountBridge && typeof window.agyAccountBridge.switchProfile === "function") {
      await window.agyAccountBridge.switchProfile(accountId, { setPrimary: true });
    }
    let found = null;
    for (const a of state.accounts) {
      if (a.id === accountId || a.email === accountId) {
        a.role = "primary";
        found = a;
      } else {
        a.role = "rotation";
      }
    }
    if (found) {
      showStatus("csg_accounts_set_primary -> primary=" + found.email + " (provider=" + found.provider + ")");
      renderAll();
      return true;
    }
    return false;
  }

  async function apiClaimBankedReset(accountId, modelId) {
    if (window.csgAccountsApi && typeof window.csgAccountsApi.claimBankedReset === "function") {
      const ok = window.csgAccountsApi.claimBankedReset(accountId, modelId);
      if (!ok) {
        showStatus("csg_accounts_claim_banked_reset(" + accountId + ", " + modelId + ") returned false");
        return false;
      }
    }
    const acct = state.accounts.find((a) => a.id === accountId);
    if (!acct || !acct.bankedResetAvailable) {
      showStatus("No banked reset available for " + accountId);
      return false;
    }
    acct.gemini5hPct = 100;
    acct.geminiWeeklyPct = 100;
    acct.bankedResetAvailable = false;
    showStatus("csg_accounts_claim_banked_reset -> restored 100% quota on " + acct.email);
    renderAll();
    return true;
  }

  async function apiToggleDisable(accountId) {
    const acct = state.accounts.find((a) => a.id === accountId);
    if (!acct) return;
    const nextDisabled = acct.state !== "disabled";
    if (window.agyAccountBridge) {
      if (nextDisabled && typeof window.agyAccountBridge.disableProfile === "function") {
        await window.agyAccountBridge.disableProfile(acct.id);
      } else if (!nextDisabled && typeof window.agyAccountBridge.enableProfile === "function") {
        await window.agyAccountBridge.enableProfile(acct.id);
      }
    }
    acct.state = nextDisabled ? "disabled" : "active";
    showStatus(acct.email + " state -> " + acct.state);
    renderAll();
  }

  async function apiRemoveAccount(accountId) {
    if (window.agyAccountBridge && typeof window.agyAccountBridge.removeProfile === "function") {
      await window.agyAccountBridge.removeProfile(accountId);
    }
    const idx = state.accounts.findIndex((a) => a.id === accountId);
    if (idx >= 0) {
      const removed = state.accounts.splice(idx, 1)[0];
      if (removed.role === "primary" && state.accounts.length > 0) {
        state.accounts[0].role = "primary";
      }
      showStatus("Removed account " + removed.email);
      renderAll();
    }
  }

  async function apiSignInProvider(slug) {
    const prov = PROVIDERS.find((p) => p.slug === slug);
    if (!prov) return;
    if (window.agyAccountBridge && typeof window.agyAccountBridge[prov.bridgeMethod] === "function") {
      await window.agyAccountBridge[prov.bridgeMethod]({ provider: slug });
      showStatus("Invoked agyAccountBridge." + prov.bridgeMethod + "() for " + prov.displayName);
      return;
    }
    showStatus(
      "OAuth flow ready for " + prov.displayName + " (" + prov.flowLabel + ") -> " +
      (prov.authUrl || prov.endpoint)
    );
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeAvatarUrl(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!s) return DEFAULT_AVATAR_SRC;
    if (s === DEFAULT_AVATAR_SRC) return DEFAULT_AVATAR_SRC;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
    if (/^\/(?!\/)[^\s"'<>]*$/.test(s)) return s;
    return DEFAULT_AVATAR_SRC;
  }

  function renderProfileFooter() {
    const primary = getPrimaryAccount();
    const avatarEl = $("agy-profile-avatar");
    const nameEl = $("agy-profile-name");
    const emailEl = $("agy-profile-email");
    const planTitleEl = $("agy-primary-plan-title");
    const primaryEmailEl = $("agy-primary-email-value");

    if (!primary) {
      nameEl.textContent = "Darcy Reed";
      emailEl.textContent = "Guest";
      avatarEl.innerHTML = '<img src="' + DEFAULT_AVATAR_SRC + '" alt="Darcy Reed" draggable="false" referrerpolicy="no-referrer" width="28" height="28" style="width:100%;height:100%;object-fit:cover;display:block;" />';
      planTitleEl.textContent = "Your plan: Guest";
      primaryEmailEl.textContent = "Guest";
      const usagePlan = $("agy-usage-plan-label");
      if (usagePlan) usagePlan.textContent = "Your plan: Guest";
      const usagePlanDesc = $("agy-usage-plan-desc");
      if (usagePlanDesc) usagePlanDesc.textContent = "Sign in to view your plan and quota details.";
      return;
    }

    if (state.hideAccountInfo) {
      avatarEl.textContent = "*";
      nameEl.textContent = "Account";
      emailEl.textContent = "Hidden";
      primaryEmailEl.textContent = "Hidden (HIDE_ACCOUNT_INFO)";
    } else {
      const safeAvatar = escapeHtml(sanitizeAvatarUrl(primary.avatarUrl || DEFAULT_AVATAR_SRC));
      avatarEl.innerHTML = '<img src="' + safeAvatar + '" alt="" draggable="false" referrerpolicy="no-referrer" width="28" height="28" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="if(!this.dataset.fb){this.dataset.fb=\'1\';this.src=\'' + DEFAULT_AVATAR_SRC + '\';}" />';
      nameEl.textContent = primary.displayName;
      emailEl.textContent = primary.email;
      primaryEmailEl.textContent = primary.email;
    }
    const resolvedPlan = primary.planTier || "Guest";
    planTitleEl.textContent = "Your plan: " + resolvedPlan;
    const usagePlan = $("agy-usage-plan-label");
    if (usagePlan) usagePlan.textContent = "Your plan: " + resolvedPlan;
    const usagePlanDesc = $("agy-usage-plan-desc");
    if (usagePlanDesc) {
      usagePlanDesc.textContent = /ultra/i.test(resolvedPlan)
        ? "Active plan: " + resolvedPlan + "."
        : "Sign in to view your plan and quota details.";
    }
  }

  function renderPoolList() {
    const host = $("agy-account-pool-list");
    if (!host) return;
    host.textContent = "";

    let seenPrimary = false;
    let seenRotation = false;
    for (const acct of state.accounts) {
      const row = document.createElement("div");
      row.className = "agy-pool-row" +
        (acct.role === "primary" ? " is-primary" : "") +
        (acct.state === "disabled" ? " is-disabled" : "");
      if (acct.role === "primary" && !seenPrimary) {
        row.id = "agy-pool-row-primary";
        seenPrimary = true;
      } else if (acct.role !== "primary" && !seenRotation) {
        row.id = "agy-pool-row-rotation";
        seenRotation = true;
      }
      row.dataset.accountId = acct.id;
      row.dataset.provider = acct.provider;

      const meta = document.createElement("div");
      meta.className = "agy-pool-meta";

      const head = document.createElement("div");
      head.className = "agy-pool-head";

      const emailSpan = document.createElement("span");
      emailSpan.className = "agy-pool-email";
      emailSpan.textContent = state.hideAccountInfo ? acct.label : acct.email;
      head.appendChild(emailSpan);

      const roleBadge = document.createElement("span");
      roleBadge.className = "agy-badge " + (acct.role === "primary" ? "primary" : "muted");
      roleBadge.textContent = acct.role === "primary" ? "PRIMARY" : "ROTATION";
      head.appendChild(roleBadge);

      const provBadge = document.createElement("span");
      provBadge.className = "agy-badge muted";
      provBadge.textContent = acct.provider;
      head.appendChild(provBadge);

      const stateBadge = document.createElement("span");
      stateBadge.className = "agy-badge " + (acct.state === "active" ? "success" : "warning");
      stateBadge.textContent = acct.state.toUpperCase();
      head.appendChild(stateBadge);

      const sub = document.createElement("div");
      sub.className = "agy-pool-sub";
      sub.textContent =
        acct.planTier + " | 5h quota: " + acct.gemini5hPct + "% | reset: " + acct.resetIn;

      meta.appendChild(head);
      meta.appendChild(sub);

      const actions = document.createElement("div");
      actions.className = "agy-row-actions";

      if (acct.role !== "primary") {
        const btnPrimary = document.createElement("button");
        btnPrimary.type = "button";
        if (row.id === "agy-pool-row-rotation") btnPrimary.id = "agy-btn-set-primary";
        btnPrimary.className = "agy-btn primary";
        btnPrimary.textContent = "Set Primary";
        btnPrimary.addEventListener("click", () => { apiSetPrimary(acct.id); });
        actions.appendChild(btnPrimary);
      }

      if (acct.bankedResetAvailable) {
        const btnReset = document.createElement("button");
        btnReset.type = "button";
        if (row.id === "agy-pool-row-rotation") btnReset.id = "agy-btn-claim-reset";
        btnReset.className = "agy-btn secondary";
        btnReset.textContent = "Claim Reset";
        btnReset.addEventListener("click", () => {
          apiClaimBankedReset(acct.id, "gemini-neon-medium");
        });
        actions.appendChild(btnReset);
      }

      const btnDis = document.createElement("button");
      btnDis.type = "button";
      if (row.id === "agy-pool-row-rotation") btnDis.id = "agy-btn-toggle-disable";
      btnDis.className = "agy-btn secondary";
      btnDis.textContent = acct.state === "disabled" ? "Enable" : "Disable";
      btnDis.addEventListener("click", () => { apiToggleDisable(acct.id); });
      actions.appendChild(btnDis);

      const btnRm = document.createElement("button");
      btnRm.type = "button";
      if (row.id === "agy-pool-row-rotation") btnRm.id = "agy-btn-remove-account";
      btnRm.className = "agy-btn danger";
      btnRm.textContent = "Remove";
      btnRm.addEventListener("click", () => { apiRemoveAccount(acct.id); });
      actions.appendChild(btnRm);

      row.appendChild(meta);
      row.appendChild(actions);
      host.appendChild(row);
    }
  }

  function renderUsageCards() {
    const geminiHost = $("agy-quota-gemini-card");
    const claudeHost = $("agy-quota-claude-card");
    if (!geminiHost || !claudeHost) return;

    const googleAccounts = state.accounts.filter(
      (a) => a.provider === "antigravity" || a.provider === "gemini-cli" || a.provider === "ai-studio"
    );
    if (googleAccounts.length === 0) {
      geminiHost.innerHTML =
        '<div class="agy-card-row" id="agy-quota-gemini-row">' +
        '  <div class="agy-row-text">' +
        '    <div class="agy-row-label">No connected Gemini accounts</div>' +
        '    <div class="agy-row-desc">Sign in to view Gemini weekly and five-hour quota.</div>' +
        "  </div>" +
        '  <div class="agy-quota-ring-wrap"><span class="agy-quota-pct">--</span></div>' +
        "</div>";
    } else {
      const geminiWeeklySummary = googleAccounts
        .map((a) => escapeHtml(a.email) + ": " + a.geminiWeeklyPct + "% (" + escapeHtml(a.resetIn || "--") + ")")
        .join(" | ");
      const gemini5hSummary = googleAccounts
        .map((a) => escapeHtml(a.email) + ": " + a.gemini5hPct + "% (" + escapeHtml(a.resetIn || "--") + ")")
        .join(" | ");
      const maxGeminiWeekly = googleAccounts.reduce((m, a) => Math.max(m, a.geminiWeeklyPct), 0);
      const maxGemini5h = googleAccounts.reduce((m, a) => Math.max(m, a.gemini5hPct), 0);

      geminiHost.innerHTML =
        '<div class="agy-card-row" id="agy-quota-gemini-row">' +
        '  <div class="agy-row-text">' +
        '    <div class="agy-row-label">Weekly Limit Remaining</div>' +
        '    <div class="agy-row-desc">' + geminiWeeklySummary + "</div>" +
        "  </div>" +
        '  <div class="agy-quota-ring-wrap"><span class="agy-quota-pct">' + maxGeminiWeekly + "%</span>" +
        createQuotaRingSvg(maxGeminiWeekly) + "</div>" +
        "</div>" +
        '<div class="agy-card-row">' +
        '  <div class="agy-row-text">' +
        '    <div class="agy-row-label">Five Hour Limit Remaining</div>' +
        '    <div class="agy-row-desc">' + gemini5hSummary + "</div>" +
        "  </div>" +
        '  <div class="agy-quota-ring-wrap"><span class="agy-quota-pct">' + maxGemini5h + "%</span>" +
        createQuotaRingSvg(maxGemini5h) + "</div>" +
        "</div>";
    }

    const claudeAccounts = state.accounts.filter(
      (a) => a.provider === "claude-code" || a.provider === "chatgpt-web" || a.provider === "antigravity"
    );
    if (claudeAccounts.length === 0) {
      claudeHost.innerHTML =
        '<div class="agy-card-row" id="agy-quota-claude-row">' +
        '  <div class="agy-row-text">' +
        '    <div class="agy-row-label">No connected Claude or GPT accounts</div>' +
        '    <div class="agy-row-desc">Sign in to view partner model quota.</div>' +
        "  </div>" +
        '  <div class="agy-quota-ring-wrap"><span class="agy-quota-pct">--</span></div>' +
        "</div>";
    } else {
      const claudeSummary = claudeAccounts
        .map((a) => escapeHtml(a.email) + ": " + a.claudeWeeklyPct + "% (" + escapeHtml(a.resetIn || "--") + ")")
        .join(" | ");
      const maxClaude = claudeAccounts.reduce((m, a) => Math.max(m, a.claudeWeeklyPct), 0);

      claudeHost.innerHTML =
        '<div class="agy-card-row" id="agy-quota-claude-row">' +
        '  <div class="agy-row-text">' +
        '    <div class="agy-row-label">Weekly Limit Remaining</div>' +
        '    <div class="agy-row-desc">' + claudeSummary + "</div>" +
        "  </div>" +
        '  <div class="agy-quota-ring-wrap"><span class="agy-quota-pct">' + maxClaude + "%</span>" +
        createQuotaRingSvg(maxClaude) + "</div>" +
        "</div>";
    }
  }

  function renderProvidersGrid() {
    const grid = $("agy-providers-grid");
    if (!grid) return;
    grid.textContent = "";

    for (const prov of PROVIDERS) {
      const count = state.accounts.filter((a) => a.provider === prov.slug).length;
      const card = document.createElement("div");
      card.className = "agy-provider-card";
      card.id = ["provider", "signin", prov.slug].join("-");
      card.dataset.action = "accounts.signin." + prov.slug.replace("-code", "").replace("-web", "").replace("-", "_");
      card.addEventListener("click", () => { apiSignInProvider(prov.slug); });

      const head = document.createElement("div");
      head.className = "agy-provider-head";

      const titleGroup = document.createElement("div");
      titleGroup.className = "agy-provider-title-group";

      const iconWrap = document.createElement("span");
      iconWrap.className = "agy-family-icon csg-family-icon";
      iconWrap.setAttribute("aria-hidden", "true");
      let svgMarkup = VERBATIM_FAMILY_SVGS[prov.slug] || "";
      if (svgMarkup) {
        const pfx = "acct_" + prov.slug + "_" + (typeof renderProvidersGrid._seq === "number" ? ++renderProvidersGrid._seq : (renderProvidersGrid._seq = 1)) + "_";
        const ids = new Set();
        for (const m of svgMarkup.matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]);
        for (const id of ids) {
          svgMarkup = svgMarkup.split('id="' + id + '"').join('id="' + pfx + id + '"');
          svgMarkup = svgMarkup.split('url(#' + id + ')').join('url(#' + pfx + id + ')');
        }
      }
      iconWrap.innerHTML = svgMarkup;
      titleGroup.appendChild(iconWrap);

      const name = document.createElement("span");
      name.className = "agy-provider-name";
      name.textContent = prov.displayName;
      titleGroup.appendChild(name);
      head.appendChild(titleGroup);

      const badge = document.createElement("span");
      badge.className = "agy-badge " + (count > 0 ? "success" : "muted");
      badge.textContent = count > 0 ? count + " CONNECTED" : "SIGN IN";
      head.appendChild(badge);

      const flow = document.createElement("div");
      flow.className = "agy-provider-flow";
      flow.textContent = prov.flowLabel + " | " + prov.endpoint;

      const foot = document.createElement("div");
      foot.className = "agy-provider-foot";

      const roleHint = document.createElement("span");
      roleHint.className = "agy-badge " + (prov.canBeIdePrimary ? "primary" : "muted");
      roleHint.textContent = prov.canBeIdePrimary ? "PRIMARY / ROTATION" : "ROTATION";
      foot.appendChild(roleHint);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-btn primary";
      btn.textContent = count > 0 ? "Add Account" : "Sign In";
      btn.addEventListener("click", () => { apiSignInProvider(prov.slug); });
      foot.appendChild(btn);

      card.appendChild(head);
      card.appendChild(flow);
      card.appendChild(foot);
      grid.appendChild(card);
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    const titles = {
      account: ["Account", "Manage your primary Darkmatter account, inference rotation pool, and privacy."],
      usage: ["Usage", "Manage your plan, model quota, and credits."],
      providers: ["Providers", "Sign in with Darkmatter, Gemini CLI, AI Studio, Claude, ChatGPT, MiniMax, OpenCode, and Freebuff."],
      security: ["Security & PAC", "BeyondCorp PAC proxy auto-config, WebAuthn caBLEv2 passkey bridge, and Chrome cookie import."]
    };
    const [t, sub] = titles[tabName] || titles.account;
    $("agy-accounts-title").textContent = t;
    $("agy-accounts-subtitle").textContent = sub;

    document.querySelectorAll(".agy-nav-item").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tabName);
    });
    document.querySelectorAll(".agy-tab-panel").forEach((el) => {
      el.classList.toggle("hidden", el.dataset.panel !== tabName);
    });
  }

  function renderAll() {
    renderProfileFooter();
    renderPoolList();
    renderUsageCards();
    renderProvidersGrid();
  }

  function bindEvents() {
    const closeBtn = $("agy-accounts-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        showStatus("accounts.close");
      });
    }

    const tabAccount = $("settings-nav-item-Account-tab");
    if (tabAccount) tabAccount.addEventListener("click", () => switchTab("account"));
    const tabUsage = $("settings-nav-item-Usage");
    if (tabUsage) tabUsage.addEventListener("click", () => switchTab("usage"));
    const tabProviders = $("settings-nav-item-Providers");
    if (tabProviders) tabProviders.addEventListener("click", () => switchTab("providers"));
    const tabSecurity = $("settings-nav-item-Security");
    if (tabSecurity) tabSecurity.addEventListener("click", () => switchTab("security"));

    const primaryBadge = $("account-primary-badge");
    if (primaryBadge) {
      primaryBadge.addEventListener("click", () => {
        const p = getPrimaryAccount();
        showStatus("accounts.select_for_ide -> " + (p ? p.email : "none"));
      });
    }

    const deleteDataBtn = $("delete-all-user-data-button");
    if (deleteDataBtn) {
      deleteDataBtn.addEventListener("click", () => {
        showStatus("accounts.delete_all_data requested");
      });
    }

    [
      ["provider-signin-antigravity", "antigravity"],
      ["provider-signin-gemini-cli", "gemini-cli"],
      ["provider-signin-ai-studio", "ai-studio"],
      ["provider-signin-claude-code", "claude-code"],
      ["provider-signin-chatgpt-web", "chatgpt-web"],
      ["provider-signin-minimax-code", "minimax-code"],
      ["provider-signin-opencode", "opencode"],
      ["provider-signin-freebuff", "freebuff"]
    ].forEach(([domId, slug]) => {
      const el = document.getElementById(domId);
      if (el) el.addEventListener("click", () => { apiSignInProvider(slug); });
    });

    const profileBtn = $("settings-nav-item-Account");
    if (profileBtn) {
      profileBtn.addEventListener("click", () => switchTab("account"));
    }

    const refreshBtn = $("settings-account-refresh-button");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        if (window.agyAccountBridge && typeof window.agyAccountBridge.getUsage === "function") {
          await window.agyAccountBridge.getUsage({ force: true });
        }
        if (typeof window.csgFetchUsage === "function") {
          try { await window.csgFetchUsage(true); } catch (_e) {}
        }
        showStatus("Refreshed account and quota state.");
        renderAll();
      });
    }

    const autoSwitch = $("agy-auto-switch-toggle");
    if (autoSwitch) {
      autoSwitch.addEventListener("click", async () => {
        state.autoSwitch = !state.autoSwitch;
        autoSwitch.classList.toggle("on", state.autoSwitch);
        autoSwitch.setAttribute("aria-checked", String(state.autoSwitch));
        if (window.agyAccountBridge && typeof window.agyAccountBridge.setAutoSwitch === "function") {
          await window.agyAccountBridge.setAutoSwitch(state.autoSwitch);
        }
        showStatus("Auto-rotate inference quota: " + (state.autoSwitch ? "enabled" : "disabled"));
      });
    }

    const overages = $("agy-quota-overages-toggle");
    if (overages) {
      overages.addEventListener("click", () => {
        state.overagesEnabled = !state.overagesEnabled;
        overages.classList.toggle("on", state.overagesEnabled);
        overages.setAttribute("aria-checked", String(state.overagesEnabled));
      });
    }

    const hideInfo = $("agy-hide-info-switch");
    if (hideInfo) {
      hideInfo.addEventListener("click", () => {
        state.hideAccountInfo = !state.hideAccountInfo;
        hideInfo.classList.toggle("on", state.hideAccountInfo);
        hideInfo.setAttribute("aria-checked", String(state.hideAccountInfo));
        renderAll();
      });
    }

    const pacBtn = $("agy-beyondcorp-pac-reload");
    if (pacBtn) {
      pacBtn.addEventListener("click", async () => {
        const badge = $("agy-pac-badge");
        if (window.agyAccountBridge && typeof window.agyAccountBridge.rescanPac === "function") {
          try {
            const res = await window.agyAccountBridge.rescanPac();
            const found = Boolean(res && res.found);
            state.pacState = found ? "EXTENSION_FOUND" : "UNCONFIGURED";
            if (badge) {
              badge.className = "agy-badge " + (found ? "success" : "muted");
              badge.textContent = found ? "PAC FOUND" : "UNCONFIGURED";
            }
            showStatus(found ? "BeyondCorp PAC rescan: configuration loaded." : "BeyondCorp PAC rescan: no PAC configuration found.");
            return;
          } catch (_e) {}
        }
        state.pacState = "UNCONFIGURED";
        if (badge) {
          badge.className = "agy-badge muted";
          badge.textContent = "UNCONFIGURED";
        }
        showStatus("BeyondCorp PAC rescan requires the desktop bridge.");
      });
    }

    const qrBtn = $("agy-webauthn-qr-btn");
    const qrBox = $("agy-cable-qr-box");
    const qrCancel = $("agy-cable-qr-cancel");
    if (qrBtn && qrBox) {
      qrBtn.addEventListener("click", async () => {
        if (window.agyAccountBridge && typeof window.agyAccountBridge.startCableAssertion === "function") {
          try {
            const res = await window.agyAccountBridge.startCableAssertion();
            const uri = res && typeof res.uri === "string" ? res.uri.trim() : "";
            if (uri) {
              state.cableQrActive = true;
              $("agy-cable-qr-uri").textContent = uri;
              qrBox.classList.remove("hidden");
              showStatus("caBLEv2 QR session active.");
              return;
            }
          } catch (_e) {}
        }
        state.cableQrActive = false;
        qrBox.classList.add("hidden");
        showStatus("caBLEv2 passkey bridge requires the desktop bridge.");
      });
    }
    if (qrCancel && qrBox) {
      qrCancel.addEventListener("click", () => {
        state.cableQrActive = false;
        qrBox.classList.add("hidden");
        showStatus("Cancelled caBLEv2 assertion (webauthn:cable-cancel-assertion)");
      });
    }

    const signOutBtn = $("account-signout-button");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", () => {
        const primary = getPrimaryAccount();
        if (primary) {
          if (window.agyAccountBridge && typeof window.agyAccountBridge.signOut === "function") {
            try { window.agyAccountBridge.signOut(primary.id); } catch (_e) {}
          }
          window.dispatchEvent(new CustomEvent("csg:account:signout", {
            detail: { accountId: primary.id, email: primary.email }
          }));
          showStatus("Sign out requested for primary account " + primary.email);
        }
      });
    }

    const searchInput = $("agy-accounts-search");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        const q = searchInput.value.trim().toLowerCase();
        if (!q) return;
        if (q.includes("usage") || q.includes("quota") || q.includes("credit")) {
          switchTab("usage");
        } else if (q.includes("claude") || q.includes("chatgpt") || q.includes("studio") || q.includes("provider")) {
          switchTab("providers");
        } else if (q.includes("pac") || q.includes("webauthn") || q.includes("passkey") || q.includes("cookie")) {
          switchTab("security");
        } else {
          switchTab("account");
        }
      });
    }
  }

  function mountAccountsSurface(containerEl, opts) {
    if (!containerEl) return null;
    if (opts && opts.tab) {
      switchTab(opts.tab);
    }
    const existing = $("agy-accounts-dialog");
    if (existing && containerEl !== existing.parentElement) {
      containerEl.textContent = "";
      containerEl.appendChild(existing);
    }
    renderAll();
    return {
      switchTab,
      setPrimary: apiSetPrimary,
      claimBankedReset: apiClaimBankedReset,
      signInProvider: apiSignInProvider,
      getPrimary: getPrimaryAccount,
      getAccounts: () => state.accounts.slice(),
      getProviders: () => PROVIDERS.slice()
    };
  }

  function shortTierName(planTier) {
    const t = String(planTier || "");
    if (t.includes("Ultra")) return "Ultra";
    if (t.includes("Pro")) return "Pro";
    if (t.includes("Plus")) return "Plus";
    if (t.includes("Enterprise")) return "Enterprise";
    return t || "Free";
  }

  function renderSidebarAccountFooter(containerEl, opts) {
    if (!containerEl) return null;
    const primary = getPrimaryAccount();
    const name = (opts && opts.displayName) || (primary ? primary.displayName : "Darcy Reed");
    const tier = (opts && opts.tier) || (primary ? shortTierName(primary.planTier) : "Guest");
    const avatarUrl = sanitizeAvatarUrl((opts && opts.avatarUrl) || (primary && primary.avatarUrl) || DEFAULT_AVATAR_SRC);

    containerEl.textContent = "";
    const btn = document.createElement("button");
    btn.id = "sidebar-account-footer-button";
    btn.type = "button";
    btn.dataset.testid = "sidebar-account-footer-button";
    btn.setAttribute("aria-label", "Account menu: " + name + ", " + tier);
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.className = "agy-sidebar-account-btn";
    btn.style.cssText =
      "display:inline-flex;align-items:center;gap:8px;width:100%;height:32px;padding:6px 8px;" +
      "border:none;border-radius:8px;background:transparent;color:var(--foreground,#FFFFFF);" +
      "cursor:pointer;text-align:left;";

    const av = document.createElement("span");
    av.id = "sidebar-account-avatar";
    av.setAttribute("aria-hidden", "true");
    av.style.cssText =
      "width:24px;height:24px;flex:0 0 24px;border-radius:9999px;overflow:hidden;" +
      "display:inline-flex;align-items:center;justify-content:center;" +
      "background:var(--agy-m3-accent,var(--primary,#d6006c));color:var(--agy-m3-accent-fg,#FFFFFF);font-size:11px;font-weight:600;";
    if (avatarUrl) {
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "";
      img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
      av.appendChild(img);
    } else {
      av.textContent = initials(name, primary ? primary.email : "");
    }

    const labelWrap = document.createElement("span");
    labelWrap.style.cssText =
      "min-width:0;flex:1 1 auto;display:flex;align-items:center;gap:4px;overflow:hidden;font-size:13px;line-height:20px;";

    const nameEl = document.createElement("span");
    nameEl.id = "sidebar-account-name";
    nameEl.textContent = name;
    nameEl.style.cssText = "font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";

    const tierEl = document.createElement("span");
    tierEl.id = "sidebar-account-tier";
    tierEl.textContent = "\u00b7 " + tier;
    tierEl.style.cssText = "flex-shrink:0;color:var(--muted-foreground,#87888F);";

    labelWrap.appendChild(nameEl);
    labelWrap.appendChild(tierEl);

    const chev = document.createElement("span");
    chev.setAttribute("aria-hidden", "true");
    chev.style.cssText = "flex-shrink:0;margin-left:auto;display:inline-flex;color:var(--muted-foreground,#87888F);";
    chev.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="6 9 12 15 18 9"></polyline></svg>';

    btn.appendChild(av);
    btn.appendChild(labelWrap);
    btn.appendChild(chev);

    btn.addEventListener("click", () => {
      if (opts && typeof opts.onOpen === "function") {
        opts.onOpen(primary);
      } else {
        switchTab("account");
      }
    });

    containerEl.appendChild(btn);
    return btn;
  }

  window.csgMountAccountsSurface = mountAccountsSurface;
  window.csgRenderSidebarAccountFooter = renderSidebarAccountFooter;

  document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("agy-accounts-dialog")) {
      bindEvents();
      renderAll();
    }
  });
})();
