/*
 * Pure SSR HTML renderers and compact binary ArrayBuffer/DataView state codec
 * for Antigravity View Usage modal, Usage Settings pane, Usage submenu card,
 * QR Sync enrollment dialog, Confirm alertdialog, and Onboarding dialog.
 *
 * Grounded verbatim in parity/dom/live_rip/usage.html and Antigravity UI markup.
 * Zero JSON.parse/JSON.stringify on hot path, strict HTML escaping, zero leaked
 * secrets in SSR, zero invented csg-/custom-/fake-/mock- classes.
 */

const BINARY_MAGIC_0 = 0x43; /* C */
const BINARY_MAGIC_1 = 0x53; /* S */
const BINARY_MAGIC_2 = 0x47; /* G */
const BINARY_MAGIC_3 = 0x55; /* U */
const BINARY_VERSION = 1;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

/* State bitflags for top-level Usage + Dialogs composite state */
const FLAG_AUTHENTICATED = 0x01;
const FLAG_USAGE_OPEN = 0x02;
const FLAG_USAGE_LOADING = 0x04;
const FLAG_OVERAGES_ENABLED = 0x08;
const FLAG_QR_OPEN = 0x10;
const FLAG_QR_WORDS_VISIBLE = 0x20;
const FLAG_CONFIRM_OPEN = 0x40;
const FLAG_CONFIRM_DESTRUCTIVE = 0x80;

const FLAG2_ONBOARDING_OPEN = 0x01;
const FLAG2_SSO_EXPANDED = 0x02;
const FLAG2_TELEMETRY_ENABLED = 0x04;
const FLAG2_MARKETING_EMAILS = 0x08;
const FLAG2_HOLIDAY_DISMISSED = 0x10;

/* Account row bitflags */
const ACCT_ACTIVE = 0x01;
const ACCT_DISABLED = 0x02;
const ACCT_PAUSED = 0x04;
const ACCT_SUSPENDED = 0x08;

/* Quota cell sentinel values in uint8 pct field */
const PCT_UNKNOWN = 0xff;

export const DIALOG_KINDS = Object.freeze([
  "none",
  "usage",
  "qr-sync",
  "confirm",
  "onboarding",
]);

export const QR_MODAL_STATES = Object.freeze([
  "generating",
  "ready",
  "copied",
  "expired",
  "scanning",
  "scanned",
  "failed",
]);

export const QR_MODES = Object.freeze(["present", "scan"]);

export const ONBOARDING_LAYOUTS = Object.freeze([
  "software-engineering",
  "knowledge-work",
]);

export const ONBOARDING_THEMES = Object.freeze([
  "stock-dark",
  "stock-light",
  "system",
]);

const BTN_PRIMARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_SECONDARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_ICON_MD_CLASS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 rounded-md";

const BTN_ICON_SM_CLASS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md";

const BTN_ICON_LG_CLASS =
  "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 flex items-center justify-center rounded-lg";

const ICON_CLOSE_20_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
  "</svg>";

const ICON_CLOSE_16_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
  "</svg>";

const ICON_REFRESH_20_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"></path>' +
  "</svg>";

const ICON_SPINNER_32_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="animate-spin h-6 w-6 text-muted-foreground">' +
  '<path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"></path>' +
  "</svg>";

const ICON_COPY_16_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"></path>' +
  "</svg>";

const ICON_CLOCK_14_SVG =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 2a6 6 0 1 1-4.24 1.76"></path>' +
  '<path d="M8 5v3.5l2.2 1.3"></path>' +
  "</svg>";

const ICON_ONBOARDING_MARK_SVG = "<svg class=\"onboarding-intro-mark-sharp w-full h-full\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 400 400\" fill=\"none\"><defs><linearGradient id=\"plG\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#a7afd5\"/><stop offset=\"100%\" stop-color=\"#898eb9\"/></linearGradient><linearGradient id=\"capLipG\" x1=\"-51.2\" y1=\"0\" x2=\"56.1\" y2=\"0\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#505467\" stop-opacity=\"0.79\"/><stop offset=\"52%\" stop-color=\"#505467\" stop-opacity=\"0.91\"/><stop offset=\"100%\" stop-color=\"#505467\" stop-opacity=\"0.34\"/></linearGradient><linearGradient id=\"liqG\" x1=\"0\" y1=\"-14.8\" x2=\"0\" y2=\"133.3\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#e98602\"/><stop offset=\"52%\" stop-color=\"#e25b02\"/><stop offset=\"100%\" stop-color=\"#971d02\"/></linearGradient><linearGradient id=\"nbG\" x1=\"0\" y1=\"-78\" x2=\"0\" y2=\"115\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#6e70aa\" stop-opacity=\"0.49\"/><stop offset=\"30%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"68%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"100%\" stop-color=\"#363b8a\" stop-opacity=\"1\"/></linearGradient><linearGradient id=\"drG\" x1=\"0.2\" y1=\"0\" x2=\"0.8\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f27c00\"/><stop offset=\"100%\" stop-color=\"#e05a00\"/></linearGradient><linearGradient id=\"pdG\" x1=\"0.2\" y1=\"0\" x2=\"0.5\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f98300\"/><stop offset=\"100%\" stop-color=\"#e45a00\"/></linearGradient><radialGradient id=\"drGlow\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#ffd580\" stop-opacity=\"0.49\"/><stop offset=\"100%\" stop-color=\"#ff9900\" stop-opacity=\"0\"/></radialGradient><clipPath id=\"brClip\"><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\"/></clipPath><clipPath id=\"drClip\"><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\"/></clipPath><clipPath id=\"pdClip\"><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\"/></clipPath></defs><ellipse cx=\"116.9\" cy=\"356.8\" rx=\"109.4\" ry=\"20.8\" fill=\"#191919\" fill-opacity=\"0.26\"/><ellipse cx=\"328.1\" cy=\"352.5\" rx=\"72.5\" ry=\"16\" fill=\"#191919\" fill-opacity=\"0.23\"/><g transform=\"translate(181.5,159.5) rotate(-38.55)\"><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"url(#plG)\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"url(#plG)\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"#99cccc\" fill-opacity=\"0.32\"/><g clip-path=\"url(#brClip)\"><path d=\"M-62.4,-14.8C-12.8,-4.6 10.3,20.1 60.8,39.8L60.8,139.3L-62.4,139.3Z\" fill=\"url(#liqG)\"/><path d=\"M-58.4,-14.8C-12.8,-4.6 10.3,20.1 56.8,39.8\" stroke=\"#ffc066\" stroke-width=\"2\" stroke-opacity=\"0.36\" fill=\"none\"/><rect x=\"-40.3\" y=\"-86\" width=\"22.8\" height=\"214\" fill=\"#474781\" fill-opacity=\"0.33\"/><path d=\"M12.5,128Q48.7,124 48.7,87.7\" stroke=\"#fff4f0\" stroke-width=\"12.3\" stroke-linecap=\"round\" stroke-opacity=\"0.72\" fill=\"none\"/><rect x=\"27.5\" y=\"-82\" width=\"8.4\" height=\"206\" fill=\"#ffffff\" fill-opacity=\"0.75\"/><rect x=\"40.6\" y=\"-82\" width=\"7.1\" height=\"202\" fill=\"#ffffff\" fill-opacity=\"0.88\"/><rect x=\"36.2\" y=\"-78\" width=\"5.3\" height=\"193\" fill=\"url(#nbG)\"/><rect x=\"8.6\" y=\"-72.5\" width=\"36.8\" height=\"9.7\" fill=\"#ffffff\" fill-opacity=\"0.63\"/><rect x=\"8.6\" y=\"-51\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"-4.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"41.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"88\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/></g><ellipse cx=\"-0.8\" cy=\"-98.2\" rx=\"54.7\" ry=\"17.5\" fill=\"#d1e7ee\"/><path d=\"M-54.4,-98.2A53.6,18.4 0 0 0 52.8,-98.2\" fill=\"none\" stroke=\"url(#capLipG)\" stroke-width=\"8.9\" stroke-linecap=\"round\"/><ellipse cx=\"-24\" cy=\"-91.7\" rx=\"13.6\" ry=\"6.5\" transform=\"rotate(2 -24 -91.7)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"none\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><ellipse cx=\"-37.8\" cy=\"116.8\" rx=\"7.3\" ry=\"11.2\" transform=\"rotate(-31.3 -37.8 116.8)\" fill=\"#ffffff\" fill-opacity=\"0.87\"/><path d=\"M0,-185.3L-12.4,-99Q0,-93 12.4,-99Z\" fill=\"#2b5050\"/><path d=\"M0.6,-182.3L1.4,-100L8.2,-101Z\" fill=\"#d7e0e0\" fill-opacity=\"0.87\"/></g><g><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"url(#drG)\"/><g clip-path=\"url(#drClip)\"><path d=\"M16.6,129.8C10.6,157.8 12.6,169.2 41.8,175.2\" stroke=\"#ffc870\" stroke-width=\"4.8\" stroke-linecap=\"round\" stroke-opacity=\"0.37\" fill=\"none\"/><ellipse cx=\"26\" cy=\"164\" rx=\"18\" ry=\"11\" fill=\"url(#drGlow)\"/><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"none\" stroke=\"#a73c00\" stroke-width=\"14\" stroke-linejoin=\"round\"/><ellipse cx=\"27\" cy=\"163\" rx=\"11.3\" ry=\"6.3\" transform=\"rotate(15.3 27 163)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g><g><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"url(#pdG)\"/><g clip-path=\"url(#pdClip)\"><path d=\"M34,323C45,306 88,294 135,289\" stroke=\"#ffc978\" stroke-width=\"4.9\" stroke-linecap=\"round\" stroke-opacity=\"0.21\" fill=\"none\"/><path d=\"M33.4,326.3C43.3,340.5 123.3,346.3 175.9,340C198.9,336.1 207.3,327.5 210,319.5\" stroke=\"#ffce88\" stroke-width=\"10\" stroke-linecap=\"round\" stroke-opacity=\"0.8\" fill=\"none\"/><path d=\"M160.7,296.7C157.1,312.7 152.9,312.1 163.3,313.1\" stroke=\"#ffce88\" stroke-width=\"11.1\" stroke-linecap=\"round\" stroke-opacity=\"0.84\" fill=\"none\"/><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"none\" stroke=\"#a73800\" stroke-width=\"16.3\" stroke-linejoin=\"round\"/><ellipse cx=\"54.3\" cy=\"335.6\" rx=\"10.7\" ry=\"6.9\" transform=\"rotate(25 54.3 335.6)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g></svg>";

const ICON_GOOGLE_14_SVG =
  '<svg width="14" height="14" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path fill-rule="evenodd" clip-rule="evenodd" d="M32.582 370.734C15.127 336.291 5.12 297.425 5.12 256c0-41.426 10.007-80.291 27.462-114.735C74.705 57.484 161.047 0 261.12 0c69.12 0 126.836 25.367 171.287 66.793l-73.31 73.309c-26.763-25.135-60.276-38.168-97.977-38.168-66.56 0-123.113 44.917-143.36 105.426-5.12 15.36-8.146 31.65-8.146 48.64 0 16.989 3.026 33.28 8.146 48.64l-.303.232h.303c20.247 60.51 76.8 105.426 143.36 105.426 34.443 0 63.534-9.31 86.341-24.67 27.23-18.152 45.382-45.148 51.433-77.032H261.12v-99.142h241.105c3.025 16.757 4.654 34.211 4.654 52.364 0 77.963-27.927 143.592-76.334 188.276-42.356 39.098-100.305 61.905-169.425 61.905-100.073 0-186.415-57.483-228.538-141.032v-.233z" fill="currentColor"></path>' +
  "</svg>";

const ICON_KNOWLEDGE_WORK_18_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M172.31-140Q142-140 121-161t-21-51.31V-627.69Q100-658 121-679t51.31-21H340v-67.69Q340-798 361-819t51.31-21H547.69Q578-840 599-819t21,51.31V-700H787.69Q818-700 839-679t21,51.31v415.38Q860-182 839-161t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-627.69q0-4.62-3.85-8.46T787.69-640H172.31q-4.62,0-8.46,3.85T160-627.69v415.38q0,4.62 3.85,8.46t8.46,3.85ZM400-700H560v-67.69q0-4.62-3.85-8.46T547.69-780H412.31q-4.62,0-8.46,3.85T400-767.69V-700Z"></path>' +
  "</svg>";

const ICON_DEV_18_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M732.85-103.31q-6.23-2.31-11.85-7.92L519.31-312.54q-5.62-5.62-7.92-11.85t-2.31-13.46t2.31-13.46t7.92-11.85l75.77-75.77q5.62-5.62 11.85-7.92t13.46-2.31t13.46,2.31t11.85,7.92L847.38-237.23q5.62,5.62 7.92,11.85t2.31,13.46t-2.31,13.46t-7.92,11.85l-75.77,75.38q-5.62,5.62-11.85,7.92T746.31-101t-13.46-2.31Z"></path>' +
  "</svg>";

const GEMINI_LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 select-none agy-gemini-logo" style="display:block;width:14px;height:14px;">' +
  '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z"></path>' +
  "</svg>";

const CLAUDE_LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo" style="display:block;width:14px;height:14px;color:#d97757;">' +
  '<path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z"></path>' +
  "</svg>";

const OPENAI_LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="chatgpt" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#10a37f" class="shrink-0 select-none agy-openai-logo" style="display:block;width:14px;height:14px;color:#10a37f;">' +
  '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z"></path>' +
  "</svg>";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeUrl(rawUrl) {
  const s = String(rawUrl ?? "").trim();
  if (!s) return "";
  if (/^\s*(?:javascript|vbscript|data):/i.test(s)) return "";
  if (s.startsWith("https://") || s.startsWith("http://") || s.startsWith("/")) {
    return s;
  }
  return "";
}

function clampPct(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "object") {
    if (value.disabled === true) return null;
    if (typeof value.remainingFraction === "number" && Number.isFinite(value.remainingFraction)) {
      return Math.max(0, Math.min(100, Math.round(value.remainingFraction * 100)));
    }
    if (typeof value.remaining_fraction === "number" && Number.isFinite(value.remaining_fraction)) {
      return Math.max(0, Math.min(100, Math.round(value.remaining_fraction * 100)));
    }
    if (typeof value.remainingPct === "number" && Number.isFinite(value.remainingPct)) {
      return Math.max(0, Math.min(100, Math.round(value.remainingPct)));
    }
    if (typeof value.remaining_pct === "number" && Number.isFinite(value.remaining_pct)) {
      return Math.max(0, Math.min(100, Math.round(value.remaining_pct)));
    }
    if (typeof value.pct === "number" && Number.isFinite(value.pct)) {
      return Math.max(0, Math.min(100, Math.round(value.pct)));
    }
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const scaled = n > 0 && n < 1 ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

function clampUint16(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffff) return 0xffff;
  return n;
}

function clampUint32(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffffffff) return 0xffffffff;
  return n;
}

function pickProviderLogoSvg(providerKey) {
  const k = String(providerKey || "").toLowerCase();
  if (k.includes("claude") || k.includes("anthropic")) return CLAUDE_LOGO_SVG;
  if (k.includes("openai") || k.includes("chatgpt") || k.includes("gpt")) return OPENAI_LOGO_SVG;
  return GEMINI_LOGO_SVG;
}

function normalizeQuotaWindow(win, fallbackReset) {
  const pct = clampPct(win);
  let reset = "";
  let label = "";
  if (win && typeof win === "object") {
    reset = String(win.reset ?? win.resetTime ?? win.reset_time ?? fallbackReset ?? "").trim();
    if (win.label !== undefined && win.label !== null) {
      label = String(win.label).trim();
    }
  } else if (fallbackReset) {
    reset = String(fallbackReset).trim();
  }
  return { pct, reset, label };
}

function normalizeAccountRow(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const statusStr = String(p.status ?? "").toLowerCase();
  const disabled = p.disabled === true || statusStr === "disabled";
  const paused =
    !disabled &&
    (p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "paused" || statusStr === "off");
  const suspended = p.suspended === true || statusStr === "suspended";
  const active = Boolean(p.active && !disabled && !paused && !suspended);
  const pausedLabel = disabled
    ? "Disabled"
    : statusStr === "paused"
      ? "Paused"
      : String(p.pausedLabel ?? (paused ? "Off" : "")).trim();

  const g5hRaw = p.g5h ?? p.g_5h ?? p.gemini5h ?? p.gemini_5h ?? null;
  const gWkRaw = p.gWk ?? p.g_wk ?? p.geminiWk ?? p.gemini_wk ?? null;
  const c5hRaw = p.c5h ?? p.c_5h ?? p.claude5h ?? p.claude_5h ?? null;
  const cWkRaw = p.cWk ?? p.c_wk ?? p.claudeWk ?? p.claude_wk ?? null;

  return {
    provider: String(p.provider ?? "gemini").trim() || "gemini",
    label: String(p.label ?? p.email ?? p.brand ?? p.name ?? "Account").trim() || "Account",
    plan: String(p.plan ?? p.tier ?? "").trim(),
    active,
    disabled,
    paused,
    suspended,
    pausedLabel,
    statusTag: String(p.statusTag ?? p.tag ?? "").trim(),
    cooldownLabel: String(p.cooldownLabel ?? "").trim(),
    g5h: normalizeQuotaWindow(g5hRaw, p.g5hReset ?? p.g_5h_reset ?? ""),
    gWk: normalizeQuotaWindow(gWkRaw, p.gWkReset ?? p.g_wk_reset ?? ""),
    c5h: normalizeQuotaWindow(c5hRaw, p.c5hReset ?? p.c_5h_reset ?? ""),
    cWk: normalizeQuotaWindow(cWkRaw, p.cWkReset ?? p.c_wk_reset ?? ""),
  };
}

function normalizeProviderRow(raw) {
  const pr = raw && typeof raw === "object" ? raw : {};
  const statusStr = String(pr.status ?? "").toLowerCase();
  const disabled = pr.disabled === true || statusStr === "disabled";
  const paused =
    !disabled &&
    (pr.paused === true || pr.inPool === false || pr.in_pool === false || statusStr === "paused" || statusStr === "off");
  const suspended = pr.suspended === true || statusStr === "suspended";
  const active = Boolean(pr.active && !disabled && !paused && !suspended);
  const pausedLabel = disabled
    ? "Disabled"
    : statusStr === "off"
      ? "Off"
      : String(pr.pausedLabel ?? (paused ? "Paused" : "")).trim();

  const h5Raw = pr.h5 ?? pr.fiveHour ?? pr.five_hour ?? pr.daily ?? null;
  const wkRaw = pr.wk ?? pr.weekly ?? pr.wallet ?? null;

  return {
    provider: String(pr.provider ?? pr.id ?? pr.brand ?? "provider").trim() || "provider",
    label: String(pr.label ?? pr.email ?? pr.name ?? pr.brand ?? pr.provider ?? "Provider").trim() || "Provider",
    plan: String(pr.plan ?? pr.tier ?? "").trim(),
    active,
    disabled,
    paused,
    suspended,
    pausedLabel,
    statusTag: String(pr.statusTag ?? pr.tag ?? "").trim(),
    cooldownLabel: String(pr.cooldownLabel ?? "").trim(),
    h5: normalizeQuotaWindow(h5Raw, pr.h5Reset ?? pr.five_hour_reset ?? pr.fiveHourReset ?? ""),
    wk: normalizeQuotaWindow(wkRaw, pr.wkReset ?? pr.weekly_reset ?? pr.weeklyReset ?? ""),
  };
}

function normalizeState(input = {}) {
  const s = input && typeof input === "object" ? input : {};
  const authenticated = Boolean(s.authenticated);
  const rawUsage = s.usage && typeof s.usage === "object" ? s.usage : s;
  const rawQr = s.qr && typeof s.qr === "object" ? s.qr : {};
  const rawConfirm = s.confirm && typeof s.confirm === "object" ? s.confirm : {};
  const rawOnb = s.onboarding && typeof s.onboarding === "object" ? s.onboarding : {};

  const activeDialog = DIALOG_KINDS.includes(s.activeDialog) ? s.activeDialog : "none";
  const qrState = QR_MODAL_STATES.includes(rawQr.state) ? rawQr.state : "generating";
  const qrMode = QR_MODES.includes(rawQr.mode) ? rawQr.mode : "present";
  const onbLayout = ONBOARDING_LAYOUTS.includes(rawOnb.layout) ? rawOnb.layout : "software-engineering";
  const onbTheme = ONBOARDING_THEMES.includes(rawOnb.theme) ? rawOnb.theme : "stock-dark";

  const antigravity = authenticated && Array.isArray(rawUsage.antigravity)
    ? rawUsage.antigravity.map(normalizeAccountRow)
    : [];
  const providers = authenticated && Array.isArray(rawUsage.providers)
    ? rawUsage.providers.map(normalizeProviderRow)
    : [];

  return {
    authenticated,
    activeDialog,
    usage: {
      open: Boolean(rawUsage.open ?? activeDialog === "usage"),
      loading: Boolean(rawUsage.loading),
      planName: authenticated ? String(rawUsage.planName ?? rawUsage.plan ?? "").trim() : "",
      planSubtitle: authenticated ? String(rawUsage.planSubtitle ?? "").trim() : "",
      overagesEnabled: authenticated ? Boolean(rawUsage.overagesEnabled) : false,
      availableCredits: authenticated ? clampUint32(rawUsage.availableCredits ?? 0) : 0,
      antigravity,
      providers,
    },
    qr: {
      open: Boolean(rawQr.open ?? activeDialog === "qr-sync"),
      state: qrState,
      mode: qrMode,
      wordsVisible: Boolean(rawQr.wordsVisible),
      ttlSec: clampUint16(rawQr.ttlSec ?? 1800),
      statusText: String(rawQr.statusText ?? "").trim(),
      errorMessage: String(rawQr.errorMessage ?? "").trim(),
    },
    confirm: {
      open: Boolean(rawConfirm.open ?? activeDialog === "confirm"),
      destructive: Boolean(rawConfirm.destructive),
      title: String(rawConfirm.title ?? "Confirm").trim() || "Confirm",
      message: String(rawConfirm.message ?? "").trim(),
      confirmLabel: String(rawConfirm.confirmLabel ?? "Confirm").trim() || "Confirm",
      cancelLabel: String(rawConfirm.cancelLabel ?? "Cancel").trim() || "Cancel",
    },
    onboarding: {
      open: Boolean(rawOnb.open ?? activeDialog === "onboarding"),
      stepId: clampUint16(rawOnb.stepId ?? 2),
      theme: onbTheme,
      layout: onbLayout,
      ssoExpanded: Boolean(rawOnb.ssoExpanded),
      telemetryEnabled: rawOnb.telemetryEnabled !== false,
      marketingEmailsEnabled: Boolean(rawOnb.marketingEmailsEnabled),
      holidayBannerDismissed: Boolean(rawOnb.holidayBannerDismissed),
      bankedResetsRemaining: clampUint16(rawOnb.bankedResetsRemaining ?? 0),
    },
  };
}

function buildRingSvg(pct) {
  const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  const r = 13;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const strokeClass =
    pct === null
      ? "agy-usage-ring-muted"
      : pct < 15
        ? "agy-usage-ring-red"
        : pct < 35
          ? "agy-usage-ring-yellow"
          : "agy-usage-ring-green";
  return (
    '<svg viewBox="0 0 32 32" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true">' +
    `<circle cx="16" cy="16" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"></circle>` +
    `<circle cx="16" cy="16" r="${r}" fill="none" class="${strokeClass}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 16 16)"></circle>` +
    "</svg>"
  );
}

function renderQuotaCellHtml(win, titlePrefix) {
  const pct = win ? win.pct : null;
  const reset = win && win.reset ? win.reset : "";
  const resetAttr = reset ? ` data-reset="${escapeHtml(reset)}"` : "";
  if (pct !== null) {
    const pctClass = pct < 35 ? "agy-usage-pct agy-usage-pct-warn" : "agy-usage-pct agy-usage-pct-muted";
    const title = `${titlePrefix ? titlePrefix + ": " : ""}${pct}% left${reset ? ", resets in " + reset : ""}`;
    return (
      `<span class="agy-usage-cell tabular-nums"${resetAttr} title="${escapeHtml(title)}">` +
      `<span class="agy-usage-ring">${buildRingSvg(pct)}</span>` +
      `<span class="${pctClass}">${pct}%</span>` +
      "</span>"
    );
  }
  const label = win && win.label ? win.label : "--";
  const title = `${titlePrefix ? titlePrefix + ": " : ""}${label !== "--" ? label : "quota unknown"}${reset ? ", resets in " + reset : ""}`;
  return (
    `<span class="agy-usage-cell tabular-nums"${resetAttr} title="${escapeHtml(title)}">` +
    `<span class="agy-usage-pct agy-usage-pct--label agy-usage-pct-muted" style="opacity:0.55">${escapeHtml(label)}</span>` +
    "</span>"
  );
}

function renderAccountRowHtml(row, colsClass, cellsHtml, iconSvg) {
  const excluded = row.disabled || row.paused;
  const activeAttr = row.active ? ' data-active="true"' : "";
  const excludedAttr = excluded ? ' data-excluded="true"' : "";
  const disabledAttr = row.disabled ? ' data-disabled="true"' : "";
  const suspendedAttr = row.suspended ? ' data-suspended="true"' : "";
  const nameTitle = row.plan ? `${row.label} - ${row.plan}` : row.label;

  let planHtml = "";
  if (row.plan) {
    planHtml =
      '<span class="agy-usage-acct-dot" aria-hidden="true">&#183;</span>' +
      `<span class="agy-usage-acct-plan">${escapeHtml(row.plan)}</span>`;
  }

  let badgeHtml = "";
  if (row.suspended) {
    badgeHtml += '<span class="agy-usage-cooldown-badge">Susp</span>';
  } else if (excluded) {
    const tagText = row.pausedLabel || (row.disabled ? "Disabled" : "Off");
    badgeHtml += `<span class="agy-usage-acct-tag">${escapeHtml(tagText)}</span>`;
  } else if (row.statusTag) {
    badgeHtml += `<span class="agy-usage-acct-tag">${escapeHtml(row.statusTag)}</span>`;
  }

  if (row.cooldownLabel) {
    badgeHtml += `<span class="agy-usage-cooldown-badge">${escapeHtml(row.cooldownLabel)}</span>`;
  }

  return (
    `<div class="agy-usage-acct-row agy-usage-row ${colsClass}"${activeAttr}${excludedAttr}${disabledAttr}${suspendedAttr}>` +
    '<div class="agy-usage-acct-left">' +
    `<span class="agy-usage-acct-icon" aria-hidden="true">${iconSvg}</span>` +
    `<span class="agy-usage-acct-name" title="${escapeHtml(nameTitle)}">${escapeHtml(row.label)}</span>` +
    planHtml +
    badgeHtml +
    "</div>" +
    cellsHtml +
    "</div>"
  );
}

export function renderUsageMatrixHtml(input = {}) {
  const st = normalizeState(input);
  if (!st.authenticated) {
    return '<div class="agy-menu-usage-loading" data-testid="usage-unauth-empty">Sign in to view usage and quotas.</div>';
  }
  const { antigravity, providers, loading } = st.usage;
  if (loading && antigravity.length === 0 && providers.length === 0) {
    return '<div class="agy-menu-usage-loading">Loading usage...</div>';
  }
  if (antigravity.length === 0 && providers.length === 0) {
    return '<div class="agy-menu-usage-loading">No usage data yet</div>';
  }

  let sectionsHtml = "";
  if (antigravity.length > 0) {
    const use4Cols = antigravity.some((r) => r.cWk && (r.cWk.pct !== null || r.cWk.label !== ""));
    const colsClass = use4Cols ? "agy-usage-cols-4" : "agy-usage-cols-3";
    const cols = use4Cols ? ["G 5h", "G Wk", "C 5h", "C Wk"] : ["G 5h", "G Wk", "C 5h"];
    let headColsHtml = "";
    for (const c of cols) {
      headColsHtml += `<span class="agy-usage-col-label">${escapeHtml(c)}</span>`;
    }
    sectionsHtml +=
      `<div class="agy-usage-section-head ${colsClass}">` +
      '<span class="agy-usage-section-title">Antigravity</span>' +
      headColsHtml +
      "</div>";

    for (const r of antigravity) {
      let cellsHtml =
        renderQuotaCellHtml(r.g5h, "Gemini 5h") +
        renderQuotaCellHtml(r.gWk, "Gemini Weekly") +
        renderQuotaCellHtml(r.c5h, "Claude 5h");
      if (use4Cols) {
        cellsHtml += renderQuotaCellHtml(r.cWk, "Claude Weekly");
      }
      sectionsHtml += renderAccountRowHtml(r, colsClass, cellsHtml, GEMINI_LOGO_SVG);
    }
  }

  if (providers.length > 0) {
    sectionsHtml +=
      '<div class="agy-usage-section-head agy-usage-cols-2">' +
      '<span class="agy-usage-section-title">Providers</span>' +
      '<span class="agy-usage-col-label">5h</span>' +
      '<span class="agy-usage-col-label">Wk</span>' +
      "</div>";
    for (const r of providers) {
      const cellsHtml =
        renderQuotaCellHtml(r.h5, `${r.label} 5h`) +
        renderQuotaCellHtml(r.wk, `${r.label} Weekly`);
      sectionsHtml += renderAccountRowHtml(r, "agy-usage-cols-2", cellsHtml, pickProviderLogoSvg(r.provider));
    }
  }

  return `<div class="agy-usage-matrix">${sectionsHtml}</div>`;
}

/* Verbatim View Usage modal dialog with backdrop dismiss and all accounts (active + disabled) */
export function renderUsageModalHtml(input = {}) {
  const st = normalizeState(input);
  const isOpen = st.usage.open;
  const hiddenAttr = isOpen ? "" : ' hidden=""';
  const stateAttr = isOpen ? ' data-open=""' : ' data-closed=""';
  const ariaHidden = isOpen ? "false" : "true";
  const matrixHtml = renderUsageMatrixHtml(st);

  return (
    `<div data-agy-usage-backdrop="1" data-testid="modal-backdrop" data-modal-shell="" role="presentation"${stateAttr}${hiddenAttr} aria-hidden="${ariaHidden}">` +
    `<div data-agy-usage-modal="1" role="dialog" aria-modal="true" aria-label="Usage" tabindex="-1" data-modal-shell="" class="agy-dialog bg-card border border-border rounded-2xl shadow-2xl outline-none animate-modalScaleIn"${stateAttr}>` +
    '<div class="agy-usage-modal-top">' +
    '<span class="agy-usage-title-wrap">' +
    ICON_CLOCK_14_SVG +
    '<span class="agy-sidebar-usage-title">Usage</span>' +
    "</span>" +
    '<div class="agy-usage-modal-actions">' +
    `<button type="button" class="agy-usage-modal-btn agy-sidebar-usage-refresh" title="Refresh usage" aria-label="Refresh usage" data-testid="usage-modal-refresh">${ICON_REFRESH_20_SVG}</button>` +
    `<button type="button" class="agy-usage-modal-btn" title="Close" aria-label="Close Usage dialog" data-autofocus="true" data-testid="usage-modal-close">${ICON_CLOSE_16_SVG}</button>` +
    "</div>" +
    "</div>" +
    `<div data-agy-usage-host="sidebar-modal">${matrixHtml}</div>` +
    "</div>" +
    "</div>"
  );
}

/* Verbatim Usage submenu card matching parity/dom/live_rip/usage.html agy_account_menu_usage_submenu */
export function renderUsageSubmenuCardHtml(input = {}) {
  const st = normalizeState(input);
  if (!st.authenticated) {
    return (
      '<div data-agy-usage-host="sidebar-menu">' +
      '<div class="agy-usage-card">' +
      '<div class="agy-usage-header"><span class="agy-usage-title">Model Usage</span><span class="agy-usage-plan">Signed out</span></div>' +
      "</div>" +
      "</div>"
    );
  }

  const planBadge = st.usage.planName || "Plan";
  const rows = [];
  for (const acct of st.usage.antigravity) {
    const suffix = acct.disabled ? " (Disabled)" : acct.paused ? ` (${acct.pausedLabel || "Off"})` : "";
    if (acct.g5h && acct.g5h.pct !== null) {
      rows.push({
        model: `${acct.label} Gemini${suffix}`,
        pct: acct.g5h.pct,
        reset: acct.g5h.reset,
        excluded: acct.disabled || acct.paused,
      });
    }
    if (acct.c5h && acct.c5h.pct !== null) {
      rows.push({
        model: `${acct.label} Claude${suffix}`,
        pct: acct.c5h.pct,
        reset: acct.c5h.reset,
        excluded: acct.disabled || acct.paused,
      });
    }
  }

  let rowsHtml = "";
  for (const r of rows) {
    const exclAttr = r.excluded ? ' data-excluded="true"' : "";
    const resetHtml = r.reset
      ? `<div class="agy-usage-reset">Resets in ${escapeHtml(r.reset)}</div>`
      : "";
    rowsHtml +=
      `<div class="agy-usage-row"${exclAttr}>` +
      '<div class="agy-usage-row-head">' +
      `<span class="agy-usage-model">${escapeHtml(r.model)}</span>` +
      `<span class="agy-usage-pct">${r.pct}%</span>` +
      "</div>" +
      `<div class="agy-usage-bar"><div class="agy-usage-bar-fill" style="width:${r.pct}%"></div></div>` +
      resetHtml +
      "</div>";
  }

  return (
    '<div data-agy-usage-host="sidebar-menu">' +
    '<div class="agy-usage-card">' +
    `<div class="agy-usage-header"><span class="agy-usage-title">Model Usage</span><span class="agy-usage-plan">${escapeHtml(planBadge)}</span></div>` +
    rowsHtml +
    "</div>" +
    "</div>"
  );
}

/* Verbatim Settings -> Usage pane matching parity/dom/live_rip/usage.html */
export function renderUsageSettingsPaneHtml(input = {}) {
  const st = normalizeState(input);
  const refreshing = st.usage.loading;
  const planLine = st.authenticated && st.usage.planName
    ? `Your plan: ${st.usage.planName}`
    : "Sign in to view your plan";
  const planSub = st.authenticated
    ? (st.usage.planSubtitle || "Manage your plan, model quota, and credits.")
    : "Sign in to inspect model quota and credits.";
  const overagesOn = st.authenticated && st.usage.overagesEnabled;
  const switchBg = overagesOn ? "bg-primary" : "bg-secondary";
  const thumbX = overagesOn ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]";
  const creditsCount = st.authenticated ? st.usage.availableCredits : 0;

  let quotaBodyHtml = "";
  if (!st.authenticated) {
    quotaBodyHtml =
      '<div class="py-2 px-3 w-full bg-transparent text-sm text-muted-foreground">Sign in to view model quota.</div>';
  } else if (refreshing && st.usage.antigravity.length === 0 && st.usage.providers.length === 0) {
    quotaBodyHtml =
      `<div class="flex items-center justify-center py-8 w-full bg-transparent">${ICON_SPINNER_32_SVG}</div>`;
  } else {
    quotaBodyHtml = `<div class="py-2 px-3 w-full bg-transparent">${renderUsageMatrixHtml(st)}</div>`;
  }

  return (
    '<div class="w-full bg-transparent h-full overflow-y-auto">' +
    '<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">' +
    '<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">' +
    '<div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">' +
    '<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">' +
    '<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">' +
    '<div class="flex items-center gap-1.5">' +
    "<span>Usage</span>" +
    `<button type="button"${refreshing ? ' disabled=""' : ""} class="${BTN_ICON_LG_CLASS}${refreshing ? " pointer-events-none" : ""}" aria-label="Refresh quota and credits data" title="Refresh quota and credits data" data-testid="settings-account-refresh-button">${ICON_REFRESH_20_SVG}</button>` +
    "</div>" +
    "</h2>" +
    '<div class="text-muted-foreground bg-transparent">Manage your plan, model quota, and credits.</div>' +
    "</div>" +
    "</div>" +
    "</div>" +
    '<div class="flex flex-col gap-8 w-full">' +
    '<div class="space-y-2">' +
    '<div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Plan</h3></div></div></div>' +
    '<div><div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">' +
    '<div id="models-plan" class="w-full">' +
    '<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">' +
    '<div class="min-w-0 flex-1 flex flex-col gap-0.5">' +
    `<div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0"><div class="font-medium">${escapeHtml(planLine)}</div></span></div>` +
    `<span class="text-sm text-muted-foreground whitespace-pre-wrap">${escapeHtml(planSub)}</span>` +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div></div>" +
    "</div>" +
    '<div class="space-y-2">' +
    '<div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Model Credits</h3></div></div></div>' +
    '<div><div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">' +
    '<div id="models-ai-credit-overages" class="w-full">' +
    '<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">' +
    '<div class="min-w-0 flex-1 flex flex-col gap-0.5">' +
    '<div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0" id="usage-overages-label">Enable AI credit overages</span></div>' +
    '<span class="text-sm text-muted-foreground whitespace-pre-wrap" id="usage-overages-desc">When toggled on, Antigravity will use your AI credits to fulfill model requests once you are out of model quota.</span>' +
    "</div>" +
    '<div class="shrink-0">' +
    `<button type="button" role="switch" aria-checked="${overagesOn ? "true" : "false"}" aria-labelledby="usage-overages-label" aria-describedby="usage-overages-desc" class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 ${switchBg} cursor-pointer">` +
    `<span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${thumbX}"></span>` +
    "</button>" +
    "</div>" +
    "</div>" +
    "</div>" +
    '<div id="models-available-ai-credits" class="w-full">' +
    '<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">' +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Available AI credits: ${creditsCount}</span></div></div>` +
    "</div>" +
    "</div>" +
    "</div></div>" +
    "</div>" +
    '<div id="models-quota" class="flex flex-col gap-4" data-testid="models-quota-section">' +
    '<div class="space-y-2">' +
    '<div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Model Quota</h3></div></div></div>' +
    `<div><div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${quotaBodyHtml}</div></div>` +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

function formatTtl(ttlSec) {
  const rem = Math.max(0, Math.floor(Number(ttlSec) || 0));
  if (rem <= 0) return "Code expired";
  const mm = String(Math.floor(rem / 60)).padStart(2, "0");
  const ss = String(rem % 60).padStart(2, "0");
  return `Expires in ${mm}:${ss}`;
}

function formatQrStatusBadge(qr, authenticated) {
  if (!authenticated) return "Sign in to link a device.";
  if (qr.statusText) return qr.statusText;
  switch (qr.state) {
    case "ready":
      return "Scan the QR code on your other device or reveal the 25 words.";
    case "copied":
      return "Copied sync words to clipboard.";
    case "expired":
      return "Enrollment code expired. Regenerate a new code.";
    case "scanning":
      return "Point camera at the enrollment QR code or paste the sync words.";
    case "scanned":
      return "Device linked.";
    case "failed":
      return qr.errorMessage || "Enrollment failed.";
    default:
      return "Generating enrollment code...";
  }
}

/*
 * Pure SSR HTML renderer for QR Sync Enrollment & Scanner dialog.
 * Security invariant: when opts.ssrSafe !== false (default) or !authenticated,
 * zero 25-word seeds, chain_seed, enroll_code, or QR SVG secrets are emitted.
 */
export function renderQrSyncModalHtml(input = {}, opts = {}) {
  const st = normalizeState(input);
  const ssrSafe = opts.ssrSafe !== false;
  const qr = st.qr;
  const isOpen = qr.open;
  const isPresent = qr.mode !== "scan";
  const hiddenAttr = isOpen ? "" : ' hidden=""';
  const stateAttr = isOpen ? ' data-open=""' : ' data-closed=""';
  const ariaHidden = isOpen ? "false" : "true";
  const wordsVisible = st.authenticated && qr.wordsVisible;
  const toggleLabel = wordsVisible ? "Hide 25 words" : "Can't scan?";
  const showRegen = isPresent && st.authenticated && (qr.state === "expired" || qr.state === "failed");
  const statusBadgeText = formatQrStatusBadge(qr, st.authenticated);
  const ttlText = st.authenticated ? formatTtl(qr.ttlSec) : "Sign in required";

  /* Never leak sync words or raw QR secrets into SSR or unauthenticated HTML */
  let wordsGridHtml = "";
  let qrSlotHtml = st.authenticated
    ? '<span class="text-xs text-muted-foreground">Awaiting live QR code</span>'
    : '<span class="text-xs text-muted-foreground">Sign in required</span>';

  if (st.authenticated && !ssrSafe) {
    const rawWords = input && input.qr && Array.isArray(input.qr.words) ? input.qr.words : [];
    if (rawWords.length > 0) {
      for (let i = 0; i < rawWords.length && i < 25; i++) {
        const w = String(rawWords[i] ?? "").trim();
        wordsGridHtml +=
          `<button type="button" class="flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-muted text-foreground hover:bg-secondary text-sm font-mono cursor-pointer transition-colors" data-word-index="${i + 1}" aria-label="Copy word ${i + 1}: ${escapeHtml(w)}">` +
          `<span class="text-xs text-muted-foreground tabular-nums">${i + 1}</span>` +
          `<span class="truncate">${escapeHtml(w)}</span>` +
          "</button>";
      }
    }
    const rawSvg = input && input.qr && typeof input.qr.svgMarkup === "string" ? input.qr.svgMarkup.trim() : "";
    if (
      rawSvg.startsWith("<svg") &&
      rawSvg.endsWith("</svg>") &&
      !/<script\b/i.test(rawSvg) &&
      !/\bon[a-z]+\s*=/i.test(rawSvg) &&
      !/javascript:/i.test(rawSvg)
    ) {
      qrSlotHtml = rawSvg;
    }
  }

  return (
    `<div id="qr-sync-modal" data-qr-state="${escapeHtml(qr.state)}" data-qr-mode="${escapeHtml(qr.mode)}" aria-hidden="${ariaHidden}"${stateAttr}${hiddenAttr}>` +
    `<div id="qr-sync-backdrop" role="presentation" data-modal-shell="" data-testid="modal-backdrop"${stateAttr}${hiddenAttr} class="fixed inset-0 animate-backdropFadeIn bg-black/50 z-[5000]" style="user-select: none;"></div>` +
    `<div id="qr-sync-positioner" class="flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0 pointer-events-none"${stateAttr}${hiddenAttr}>` +
    `<div id="qr-sync-frame" role="dialog" aria-modal="true" aria-labelledby="qr-sync-title" tabindex="-1" data-modal-shell="" data-base-ui-focusable=""${stateAttr}${hiddenAttr} class="agy-dialog relative pointer-events-auto shadow-2xl max-h-full bg-card border border-card-border rounded-2xl flex flex-col outline-none w-full p-5 max-w-lg animate-modalScaleIn">` +
    '<div id="qr-sync-header" class="flex items-center mb-4 justify-between gap-2">' +
    '<h2 id="qr-sync-title" class="text-lg font-medium text-foreground">Link Device with Sync Chain</h2>' +
    '<div class="flex items-center gap-1 shrink-0">' +
    `<button id="qr-copy-all-words" type="button" class="${BTN_ICON_MD_CLASS}" title="Copy 25 sync words" aria-label="Copy 25 sync words"${st.authenticated ? "" : ' disabled=""'}>${ICON_COPY_16_SVG}</button>` +
    `<button id="qr-sync-close" type="button" data-autofocus="true" class="${BTN_ICON_MD_CLASS}" title="Close" aria-label="Close">${ICON_CLOSE_16_SVG}</button>` +
    "</div>" +
    "</div>" +
    '<div class="overflow-y-auto flex-1 min-h-0">' +
    '<div role="tablist" class="flex items-center gap-2 mb-3">' +
    `<button id="qr-tab-present" type="button" class="${isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS}" role="tab" aria-selected="${isPresent ? "true" : "false"}" aria-controls="qr-panel-present">Show QR &amp; Words</button>` +
    `<button id="qr-tab-scan" type="button" class="${!isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS}" role="tab" aria-selected="${!isPresent ? "true" : "false"}" aria-controls="qr-panel-scan">Scan / Paste Code</button>` +
    "</div>" +
    `<div id="qr-sync-status-badge" class="text-sm text-muted-foreground mb-3" role="status" aria-live="polite">${escapeHtml(statusBadgeText)}</div>` +
    `<div id="qr-panel-present" role="tabpanel" aria-labelledby="qr-tab-present" class="flex flex-col gap-3"${isPresent ? "" : ' hidden=""'}>` +
    `<div id="qr-sync-svg-slot" class="mx-auto flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white shadow-md" aria-label="Enrollment QR code">${qrSlotHtml}</div>` +
    `<div id="qr-sync-ttl" class="text-center text-sm text-muted-foreground tabular-nums">${escapeHtml(ttlText)}</div>` +
    '<div class="flex items-center justify-center gap-2">' +
    `<button id="qr-toggle-words" type="button" class="${BTN_SECONDARY_CLASS}" aria-expanded="${wordsVisible ? "true" : "false"}" aria-controls="qr-sync-words-grid"${st.authenticated ? "" : ' disabled=""'}>${escapeHtml(toggleLabel)}</button>` +
    `<button id="qr-sync-regenerate" type="button" class="${BTN_SECONDARY_CLASS}"${showRegen ? "" : ' hidden=""'}>Regenerate</button>` +
    "</div>" +
    `<div id="qr-sync-words-grid" class="grid grid-cols-5 gap-2 w-full" style="grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;max-height:240px;overflow-y:auto;" aria-label="25 sync chain words"${wordsVisible ? "" : ' hidden=""'}>${wordsGridHtml}</div>` +
    "</div>" +
    `<div id="qr-panel-scan" role="tabpanel" aria-labelledby="qr-tab-scan" class="flex flex-col gap-3"${isPresent ? ' hidden=""' : ""}>` +
    '<video id="qr-scan-video" class="mx-auto h-[240px] w-[240px] rounded-xl bg-black object-cover" playsinline="" muted=""></video>' +
    '<div id="qr-scan-camera-status" class="text-center text-sm text-secondary-foreground">Point camera at the Antigravity enrollment QR code</div>' +
    '<div class="flex items-center justify-center">' +
    `<button id="qr-scan-capture" type="button" class="${BTN_SECONDARY_CLASS}" hidden="">Capture / Decode</button>` +
    "</div>" +
    '<textarea id="qr-scan-manual-input" class="w-full h-24 p-3 rounded-md bg-muted text-foreground border border-border focus:outline-none focus:ring-1 resize-none font-mono text-sm" placeholder="Paste QR payload or 25 space-separated sync chain words" aria-label="Manual sync code or 25 words"></textarea>' +
    '<div class="flex items-center justify-end gap-2">' +
    `<button id="qr-scan-manual-submit" type="button" class="${BTN_PRIMARY_CLASS}">Link Device</button>` +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

/* Verbatim Antigravity confirm alertdialog with backdrop dismiss */
export function renderConfirmDialogHtml(input = {}) {
  const st = normalizeState(input);
  const c = st.confirm;
  const isOpen = c.open;
  const hiddenAttr = isOpen ? "" : ' hidden=""';
  const stateAttr = isOpen ? ' data-open=""' : ' data-closed=""';
  const ariaHidden = isOpen ? "false" : "true";

  const confirmBtnClass = c.destructive
    ? "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-red-500 hover:bg-red-600 text-white border-none h-8 text-base rounded-lg gap-1.5 px-2.5"
    : "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 px-2.5";

  return (
    `<div id="confirm-dialog-host" data-modal-shell="" aria-hidden="${ariaHidden}"${stateAttr}${hiddenAttr}>` +
    `<div data-modal-shell="" data-testid="modal-backdrop" role="presentation" class="fixed inset-0 animate-backdropFadeIn bg-black/25 z-[5000]"${stateAttr}${hiddenAttr}></div>` +
    `<div class="flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0"${stateAttr}${hiddenAttr}>` +
    `<div data-modal-shell="" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(c.title)}" tabindex="-1" class="agy-dialog relative shadow-lg max-h-full bg-card border border-border rounded-xl flex flex-col outline-none w-full p-4 max-w-md animate-modalScaleIn"${stateAttr}>` +
    '<div class="flex items-center mb-4 justify-between">' +
    `<h2 class="text-lg font-medium text-foreground">${escapeHtml(c.title)}</h2>` +
    `<button type="button" class="${BTN_ICON_SM_CLASS}" aria-label="Close" data-testid="confirm-dialog-close">${ICON_CLOSE_16_SVG}</button>` +
    "</div>" +
    `<div class="overflow-y-auto flex-1 min-h-0 text-sm text-muted-foreground mb-4">${escapeHtml(c.message)}</div>` +
    '<div class="flex justify-end gap-3">' +
    `<button type="button" data-testid="confirm-dialog-cancel" class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 px-2.5">${escapeHtml(c.cancelLabel)}</button>` +
    `<button type="button" data-autofocus="true" data-testid="confirm-dialog-ok" class="${confirmBtnClass}">${escapeHtml(c.confirmLabel)}</button>` +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

/* Verbatim Antigravity onboarding dialog shell (zero auth codes or tokens in SSR) */
export function renderOnboardingDialogHtml(input = {}) {
  const st = normalizeState(input);
  const o = st.onboarding;
  const isOpen = o.open;
  const hiddenAttr = isOpen ? "" : ' hidden=""';
  const stateAttr = isOpen ? ' data-open=""' : ' data-closed=""';
  const ariaHidden = isOpen ? "false" : "true";
  const kwSelected = o.layout === "knowledge-work";
  const seSelected = !kwSelected;
  const telBg = o.telemetryEnabled ? "bg-primary" : "bg-secondary";
  const telX = o.telemetryEnabled ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]";
  const mktBg = o.marketingEmailsEnabled ? "bg-primary" : "bg-secondary";
  const mktX = o.marketingEmailsEnabled ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]";

  const ssoPanelHtml = o.ssoExpanded
    ? '<div class="flex flex-col gap-3 mt-2">' +
      '<input type="url" data-testid="onboarding-sso-input" value="" placeholder="https://auth.cloud.google/signin/locations/global/workforcePools/..." class="w-full h-9 px-3 rounded-lg bg-background border border-border text-base text-foreground text-ellipsis placeholder:text-muted-foreground/60 outline-none focus:border-border/80 focus:ring-1 focus:ring-border/80 transition-all shadow-sm">' +
      '<button type="button" data-testid="onboarding-sso-submit" class="agy-button agy-button-lg inline-flex items-center justify-center transition-colors select-none outline-none cursor-pointer h-9 text-base px-3 w-full shrink-0 gap-2 rounded-lg font-medium shadow-sm bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50"><span>Sign In with SSO</span></button>' +
      "</div>"
    : "";

  const holidayHtml = !o.holidayBannerDismissed
    ? '<div role="region" aria-label="Holiday reset gift" data-testid="holiday-hat-card-wrapper" data-open="true" class="relative overflow-hidden">' +
      '<div data-testid="holiday-hat-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground p-4">' +
      '<div class="flex items-start gap-3">' +
      '<div class="min-w-0 flex-1">' +
      '<div data-testid="holiday-hat-title" class="text-sm font-medium text-foreground">A holiday reset, on us</div>' +
      '<div data-testid="holiday-hat-subtitle" class="mt-0.5 text-xs text-muted-foreground">Your Gemini usage limits have been reset!</div>' +
      "</div>" +
      `<button type="button" aria-label="Hide holiday hat" data-testid="holiday-hat-close-button" class="agy-button agy-button-icon-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-5 w-5 shrink-0 rounded-md">${ICON_CLOSE_16_SVG}</button>` +
      "</div>" +
      "</div>" +
      "</div>"
    : "";

  return (
    `<div id="onboarding-dialog-host" data-modal-shell="" data-agy-theme="${escapeHtml(o.theme)}" aria-hidden="${ariaHidden}"${stateAttr}${hiddenAttr}>` +
    `<div data-modal-shell="" data-testid="modal-backdrop" role="presentation" class="fixed inset-0 animate-backdropFadeIn bg-black/50 z-[5000]"${stateAttr}${hiddenAttr}></div>` +
    `<div class="flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0"${stateAttr}${hiddenAttr}>` +
    `<div role="dialog" aria-modal="true" aria-label="Welcome to Darkmatter" tabindex="-1" data-modal-shell="" data-testid="onboarding-brand-shell" class="agy-dialog onboarding-shell relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-background text-foreground shadow-2xl p-6 flex flex-col items-center gap-4 outline-none animate-modalScaleIn"${stateAttr}>` +
    `<button type="button" aria-label="Close" data-testid="onboarding-close-button" class="${BTN_ICON_LG_CLASS} absolute top-4 right-4">${ICON_CLOSE_20_SVG}</button>` +
    '<div class="w-12 h-12 text-foreground">' +
    `<div data-testid="onboarding-logo" class="relative w-full h-full">${ICON_ONBOARDING_MARK_SVG}</div>` +
    "</div>" +
    '<div class="text-3xl font-normal text-center px-4 max-w-full">Welcome to Darkmatter</div>' +
    '<div data-testid="onboarding-welcome-subtitle" class="text-sm text-muted-foreground text-center px-4 max-w-full">Sign in with your Google account or enterprise SSO to get started.</div>' +
    '<div class="relative border border-border bg-card rounded-2xl shadow-sm w-full max-w-[480px] p-6 flex flex-col items-center gap-4">' +
    '<button type="button" data-testid="onboarding-unified-sign-in" title="Continue with Google" class="agy-button agy-button-lg inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 border-none h-9 text-base rounded-lg px-3 w-full shrink-0 gap-2 shadow-sm">' +
    `<div class="w-4 h-4 flex items-center justify-center flex-shrink-0">${ICON_GOOGLE_14_SVG}</div>` +
    "<span>Continue with Google</span>" +
    "</button>" +
    '<div class="flex flex-col gap-0.5 w-full">' +
    `<button type="button" data-testid="onboarding-enterprise-sso-toggle" aria-expanded="${o.ssoExpanded ? "true" : "false"}" class="flex items-center justify-between rounded-md py-1 text-left transition-colors cursor-pointer outline-none ${o.ssoExpanded ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}"><span>Use Google Cloud project instead</span></button>` +
    ssoPanelHtml +
    "</div>" +
    "</div>" +
    '<div id="general-interface-layout" class="w-full max-w-[624px]">' +
    '<div id="project4kMode" role="radiogroup" aria-label="Interface Layout" class="grid grid-cols-2 gap-3">' +
    `<span role="radio" tabindex="${kwSelected ? "0" : "-1"}" aria-checked="${kwSelected ? "true" : "false"}" aria-label="Knowledge Work" data-testid="mode-option-non-technical" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${kwSelected ? "border-primary bg-primary/10" : "border-border bg-transparent hover:bg-secondary/60"}">` +
    `<div class="text-foreground flex items-center">${ICON_KNOWLEDGE_WORK_18_SVG}</div>` +
    '<div class="mt-2"><span class="font-medium text-foreground leading-normal">Knowledge Work</span></div>' +
    '<div class="text-sm text-muted-foreground mt-0.5 leading-snug">Simplified interface for research, writing, and everyday tasks.</div>' +
    "</span>" +
    `<span role="radio" tabindex="${seSelected ? "0" : "-1"}" aria-checked="${seSelected ? "true" : "false"}" aria-label="Software Engineering" data-testid="mode-option-developer" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${seSelected ? "border-primary bg-primary/10" : "border-border bg-transparent hover:bg-secondary/60"}">` +
    `<div class="text-foreground flex items-center">${ICON_DEV_18_SVG}</div>` +
    '<div class="mt-2"><span class="font-medium text-foreground leading-normal">Software Engineering</span></div>' +
    '<div class="text-sm text-muted-foreground mt-0.5 leading-snug">Full interface for coding, developer tools, and managing agents.</div>' +
    "</span>" +
    "</div>" +
    "</div>" +
    '<div class="w-full max-w-[624px] flex flex-col gap-4">' +
    '<div data-testid="post-onboarding-terms-body" class="text-sm font-semibold text-foreground">Terms of Service &amp; Data Use</div>' +
    '<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">' +
    '<div id="account-telemetry" class="w-full">' +
    '<div data-testid="telemetry-setting-row" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">' +
    '<div class="min-w-0 flex-1 flex flex-col gap-0.5">' +
    '<div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Enable telemetry</span></div>' +
    '<span class="text-sm text-muted-foreground whitespace-pre-wrap">When toggled on, Darkmatter collects usage data to help Google enhance performance and features.</span>' +
    "</div>" +
    `<button type="button" role="switch" data-testid="telemetry-switch" aria-checked="${o.telemetryEnabled ? "true" : "false"}" aria-label="Enable telemetry" class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer ${telBg}">` +
    `<span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${telX}"></span>` +
    "</button>" +
    "</div>" +
    "</div>" +
    '<div id="account-marketing-emails" class="w-full">' +
    '<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">' +
    '<div class="min-w-0 flex-1 flex flex-col gap-0.5">' +
    '<div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Marketing emails</span></div>' +
    '<span class="text-sm text-muted-foreground whitespace-pre-wrap">Receive product updates, tips, and promotions from Darkmatter via email.</span>' +
    "</div>" +
    `<button type="button" role="switch" aria-checked="${o.marketingEmailsEnabled ? "true" : "false"}" aria-label="Marketing emails" class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer ${mktBg}">` +
    `<span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${mktX}"></span>` +
    "</button>" +
    "</div>" +
    "</div>" +
    "</div>" +
    holidayHtml +
    '<div data-testid="banked-resets-section" class="agy-card bg-transparent rounded-xl border border-border overflow-hidden p-3 flex items-center justify-between">' +
    `<div data-testid="banked-resets-count" class="flex flex-col items-start"><span class="text-2xl leading-none font-medium tabular-nums text-foreground">${o.bankedResetsRemaining}</span><span class="text-sm text-muted-foreground">Banked Resets</span></div>` +
    `<button type="button" data-testid="banked-resets-use-button" class="${BTN_PRIMARY_CLASS}">Use reset</button>` +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

/*
 * Compact binary ArrayBuffer/DataView codec (zero JSON.parse/JSON.stringify).
 * Never encodes sync words, tokens, cookies, or secrets.
 */
class BinaryWriter {
  constructor(initialSize = 512) {
    this.buf = new Uint8Array(initialSize);
    this.view = new DataView(this.buf.buffer);
    this.offset = 0;
  }

  ensure(extra) {
    const needed = this.offset + extra;
    if (needed <= this.buf.byteLength) return;
    let nextCap = this.buf.byteLength;
    while (nextCap < needed) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.offset), 0);
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  u8(v) {
    this.ensure(1);
    this.view.setUint8(this.offset, v & 0xff);
    this.offset += 1;
  }

  u16(v) {
    this.ensure(2);
    this.view.setUint16(this.offset, v & 0xffff, false);
    this.offset += 2;
  }

  u32(v) {
    this.ensure(4);
    this.view.setUint32(this.offset, v >>> 0, false);
    this.offset += 4;
  }

  str(s) {
    const encoded = TEXT_ENCODER.encode(String(s ?? ""));
    if (encoded.byteLength > 0xffff) {
      throw new RangeError("String field exceeds uint16 byte length limit (65535)");
    }
    this.u16(encoded.byteLength);
    this.ensure(encoded.byteLength);
    this.buf.set(encoded, this.offset);
    this.offset += encoded.byteLength;
  }

  quotaWindow(w) {
    const pctByte = w && w.pct !== null && w.pct !== undefined ? Math.max(0, Math.min(100, w.pct)) : PCT_UNKNOWN;
    this.u8(pctByte);
    this.str(w ? w.reset : "");
    this.str(w ? w.label : "");
  }

  finish() {
    return this.buf.slice(0, this.offset).buffer;
  }
}

class BinaryReader {
  constructor(input) {
    if (input instanceof ArrayBuffer) {
      this.bytes = new Uint8Array(input);
    } else if (ArrayBuffer.isView(input)) {
      this.bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    } else {
      throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
    }
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    this.offset = 0;
  }

  need(n) {
    if (this.offset + n > this.bytes.byteLength) {
      throw new RangeError(`Truncated binary buffer at offset ${this.offset} (need ${n} bytes)`);
    }
  }

  u8() {
    this.need(1);
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  u16() {
    this.need(2);
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  u32() {
    this.need(4);
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  str() {
    const len = this.u16();
    this.need(len);
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return TEXT_DECODER.decode(slice);
  }

  quotaWindow() {
    const pctByte = this.u8();
    const reset = this.str();
    const label = this.str();
    return {
      pct: pctByte === PCT_UNKNOWN ? null : Math.min(100, pctByte),
      reset,
      label,
    };
  }
}

export function encodeUsageDialogState(input = {}) {
  const st = normalizeState(input);
  const w = new BinaryWriter(512);

  /* Header: 4B magic + 1B version + 1B flags1 + 1B flags2 + 1B enums */
  w.u8(BINARY_MAGIC_0);
  w.u8(BINARY_MAGIC_1);
  w.u8(BINARY_MAGIC_2);
  w.u8(BINARY_MAGIC_3);
  w.u8(BINARY_VERSION);

  let flags1 = 0;
  if (st.authenticated) flags1 |= FLAG_AUTHENTICATED;
  if (st.usage.open) flags1 |= FLAG_USAGE_OPEN;
  if (st.usage.loading) flags1 |= FLAG_USAGE_LOADING;
  if (st.usage.overagesEnabled) flags1 |= FLAG_OVERAGES_ENABLED;
  if (st.qr.open) flags1 |= FLAG_QR_OPEN;
  if (st.qr.wordsVisible) flags1 |= FLAG_QR_WORDS_VISIBLE;
  if (st.confirm.open) flags1 |= FLAG_CONFIRM_OPEN;
  if (st.confirm.destructive) flags1 |= FLAG_CONFIRM_DESTRUCTIVE;
  w.u8(flags1);

  let flags2 = 0;
  if (st.onboarding.open) flags2 |= FLAG2_ONBOARDING_OPEN;
  if (st.onboarding.ssoExpanded) flags2 |= FLAG2_SSO_EXPANDED;
  if (st.onboarding.telemetryEnabled) flags2 |= FLAG2_TELEMETRY_ENABLED;
  if (st.onboarding.marketingEmailsEnabled) flags2 |= FLAG2_MARKETING_EMAILS;
  if (st.onboarding.holidayBannerDismissed) flags2 |= FLAG2_HOLIDAY_DISMISSED;
  w.u8(flags2);

  w.u8(DIALOG_KINDS.indexOf(st.activeDialog));
  w.u8(QR_MODAL_STATES.indexOf(st.qr.state));
  w.u8(QR_MODES.indexOf(st.qr.mode));
  w.u8(ONBOARDING_LAYOUTS.indexOf(st.onboarding.layout));
  w.u8(ONBOARDING_THEMES.indexOf(st.onboarding.theme));

  w.u16(st.qr.ttlSec);
  w.u16(st.onboarding.stepId);
  w.u16(st.onboarding.bankedResetsRemaining);
  w.u32(st.usage.availableCredits);

  w.str(st.usage.planName);
  w.str(st.usage.planSubtitle);
  w.str(st.qr.statusText);
  w.str(st.qr.errorMessage);
  w.str(st.confirm.title);
  w.str(st.confirm.message);
  w.str(st.confirm.confirmLabel);
  w.str(st.confirm.cancelLabel);

  w.u16(st.usage.antigravity.length);
  for (const r of st.usage.antigravity) {
    let rf = 0;
    if (r.active) rf |= ACCT_ACTIVE;
    if (r.disabled) rf |= ACCT_DISABLED;
    if (r.paused) rf |= ACCT_PAUSED;
    if (r.suspended) rf |= ACCT_SUSPENDED;
    w.u8(rf);
    w.str(r.provider);
    w.str(r.label);
    w.str(r.plan);
    w.str(r.pausedLabel);
    w.str(r.statusTag);
    w.str(r.cooldownLabel);
    w.quotaWindow(r.g5h);
    w.quotaWindow(r.gWk);
    w.quotaWindow(r.c5h);
    w.quotaWindow(r.cWk);
  }

  w.u16(st.usage.providers.length);
  for (const r of st.usage.providers) {
    let rf = 0;
    if (r.active) rf |= ACCT_ACTIVE;
    if (r.disabled) rf |= ACCT_DISABLED;
    if (r.paused) rf |= ACCT_PAUSED;
    if (r.suspended) rf |= ACCT_SUSPENDED;
    w.u8(rf);
    w.str(r.provider);
    w.str(r.label);
    w.str(r.plan);
    w.str(r.pausedLabel);
    w.str(r.statusTag);
    w.str(r.cooldownLabel);
    w.quotaWindow(r.h5);
    w.quotaWindow(r.wk);
  }

  return w.finish();
}

export function decodeUsageDialogState(input) {
  const r = new BinaryReader(input);
  r.need(20);
  if (
    r.u8() !== BINARY_MAGIC_0 ||
    r.u8() !== BINARY_MAGIC_1 ||
    r.u8() !== BINARY_MAGIC_2 ||
    r.u8() !== BINARY_MAGIC_3
  ) {
    throw new Error("Invalid binary usage dialog magic header");
  }
  const version = r.u8();
  if (version !== BINARY_VERSION) {
    throw new Error(`Unsupported binary usage dialog version: ${version}`);
  }

  const flags1 = r.u8();
  const flags2 = r.u8();
  const dialogIdx = r.u8();
  const qrStateIdx = r.u8();
  const qrModeIdx = r.u8();
  const layoutIdx = r.u8();
  const themeIdx = r.u8();

  const ttlSec = r.u16();
  const stepId = r.u16();
  const bankedResetsRemaining = r.u16();
  const availableCredits = r.u32();

  const planName = r.str();
  const planSubtitle = r.str();
  const qrStatusText = r.str();
  const qrErrorMessage = r.str();
  const confirmTitle = r.str();
  const confirmMessage = r.str();
  const confirmLabel = r.str();
  const cancelLabel = r.str();

  const agyCount = r.u16();
  const antigravity = [];
  for (let i = 0; i < agyCount; i++) {
    const rf = r.u8();
    antigravity.push({
      active: (rf & ACCT_ACTIVE) !== 0,
      disabled: (rf & ACCT_DISABLED) !== 0,
      paused: (rf & ACCT_PAUSED) !== 0,
      suspended: (rf & ACCT_SUSPENDED) !== 0,
      provider: r.str(),
      label: r.str(),
      plan: r.str(),
      pausedLabel: r.str(),
      statusTag: r.str(),
      cooldownLabel: r.str(),
      g5h: r.quotaWindow(),
      gWk: r.quotaWindow(),
      c5h: r.quotaWindow(),
      cWk: r.quotaWindow(),
    });
  }

  const provCount = r.u16();
  const providers = [];
  for (let i = 0; i < provCount; i++) {
    const rf = r.u8();
    providers.push({
      active: (rf & ACCT_ACTIVE) !== 0,
      disabled: (rf & ACCT_DISABLED) !== 0,
      paused: (rf & ACCT_PAUSED) !== 0,
      suspended: (rf & ACCT_SUSPENDED) !== 0,
      provider: r.str(),
      label: r.str(),
      plan: r.str(),
      pausedLabel: r.str(),
      statusTag: r.str(),
      cooldownLabel: r.str(),
      h5: r.quotaWindow(),
      wk: r.quotaWindow(),
    });
  }

  const authenticated = (flags1 & FLAG_AUTHENTICATED) !== 0;

  return {
    authenticated,
    activeDialog: DIALOG_KINDS[dialogIdx] ?? "none",
    usage: {
      open: (flags1 & FLAG_USAGE_OPEN) !== 0,
      loading: (flags1 & FLAG_USAGE_LOADING) !== 0,
      planName: authenticated ? planName : "",
      planSubtitle: authenticated ? planSubtitle : "",
      overagesEnabled: authenticated && (flags1 & FLAG_OVERAGES_ENABLED) !== 0,
      availableCredits: authenticated ? availableCredits : 0,
      antigravity: authenticated ? antigravity : [],
      providers: authenticated ? providers : [],
    },
    qr: {
      open: (flags1 & FLAG_QR_OPEN) !== 0,
      state: QR_MODAL_STATES[qrStateIdx] ?? "generating",
      mode: QR_MODES[qrModeIdx] ?? "present",
      wordsVisible: (flags1 & FLAG_QR_WORDS_VISIBLE) !== 0,
      ttlSec,
      statusText: qrStatusText,
      errorMessage: qrErrorMessage,
    },
    confirm: {
      open: (flags1 & FLAG_CONFIRM_OPEN) !== 0,
      destructive: (flags1 & FLAG_CONFIRM_DESTRUCTIVE) !== 0,
      title: confirmTitle,
      message: confirmMessage,
      confirmLabel,
      cancelLabel,
    },
    onboarding: {
      open: (flags2 & FLAG2_ONBOARDING_OPEN) !== 0,
      stepId,
      theme: ONBOARDING_THEMES[themeIdx] ?? "stock-dark",
      layout: ONBOARDING_LAYOUTS[layoutIdx] ?? "software-engineering",
      ssoExpanded: (flags2 & FLAG2_SSO_EXPANDED) !== 0,
      telemetryEnabled: (flags2 & FLAG2_TELEMETRY_ENABLED) !== 0,
      marketingEmailsEnabled: (flags2 & FLAG2_MARKETING_EMAILS) !== 0,
      holidayBannerDismissed: (flags2 & FLAG2_HOLIDAY_DISMISSED) !== 0,
      bankedResetsRemaining,
    },
  };
}
