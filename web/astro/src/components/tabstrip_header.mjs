/*
 * Pure SSR HTML renderers and compact binary ArrayBuffer/DataView state codec
 * for the pinned browser tabstrip and top workbench header bar.
 *
 * Verbatim Antigravity DOM tags, data-testid attributes, and Tailwind classes
 * extracted from parity/dom/live_rip/header.html and web/ui/shell/index.html.
 * Zero JSON.parse/JSON.stringify on the hot path; strict HTML escaping on all
 * user-controlled text and attributes.
 */

const MAGIC_0 = 0x43; /* 'C' */
const MAGIC_1 = 0x53; /* 'S' */
const MAGIC_2 = 0x47; /* 'G' */
const MAGIC_3 = 0x54; /* 'T' */
const WIRE_VERSION = 1;

const FLAG_CAN_GO_BACK = 1 << 0;
const FLAG_CAN_GO_FORWARD = 1 << 1;
const FLAG_SIDEBAR_OPEN = 1 << 2;
const FLAG_USAGE_OPEN = 1 << 3;
const FLAG_OVERVIEW_OPEN = 1 << 4;
const FLAG_AUX_OPEN = 1 << 5;
const FLAG_AUTHENTICATED = 1 << 6;

const TAB_FLAG_RUNNING = 1 << 0;
const TAB_FLAG_ACTIVE = 1 << 1;

const LIL_XAN_ID = "cc2d7e88-3b3b-467b-84ff-d5587c44944c";
const SENTINEL_PROJECT_RE = /^(?:outside-of-project|default-cli-project|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

const ICON_BTN_CLS =
  "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary";

const BREADCRUMB_SEG_CLS =
  "h-7 flex items-center min-w-0 px-1.5 overflow-hidden cursor-pointer hover:text-foreground focus-visible:text-foreground hover:bg-secondary rounded-lg transition-colors text-secondary-foreground";

const SVG_TAB_CLOSE =
  '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5" /></svg>';

const SVG_TAB_WORKING =
  '<span class="agy-tab-status agy-tab-status--working" data-status="working" aria-label="Working"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5" opacity="0.25" /><path d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5" /></svg></span>';

const SVG_NEW_TAB =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9"/></svg>';

const SVG_LOGO_MARK =
  "<svg width=\"22\" height=\"22\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 400 400\" fill=\"none\"><defs><linearGradient id=\"plG\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#a7afd5\"/><stop offset=\"100%\" stop-color=\"#898eb9\"/></linearGradient><linearGradient id=\"capLipG\" x1=\"-51.2\" y1=\"0\" x2=\"56.1\" y2=\"0\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#505467\" stop-opacity=\"0.79\"/><stop offset=\"52%\" stop-color=\"#505467\" stop-opacity=\"0.91\"/><stop offset=\"100%\" stop-color=\"#505467\" stop-opacity=\"0.34\"/></linearGradient><linearGradient id=\"liqG\" x1=\"0\" y1=\"-14.8\" x2=\"0\" y2=\"133.3\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#e98602\"/><stop offset=\"52%\" stop-color=\"#e25b02\"/><stop offset=\"100%\" stop-color=\"#971d02\"/></linearGradient><linearGradient id=\"nbG\" x1=\"0\" y1=\"-78\" x2=\"0\" y2=\"115\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0%\" stop-color=\"#6e70aa\" stop-opacity=\"0.49\"/><stop offset=\"30%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"68%\" stop-color=\"#000062\" stop-opacity=\"0.98\"/><stop offset=\"100%\" stop-color=\"#363b8a\" stop-opacity=\"1\"/></linearGradient><linearGradient id=\"drG\" x1=\"0.2\" y1=\"0\" x2=\"0.8\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f27c00\"/><stop offset=\"100%\" stop-color=\"#e05a00\"/></linearGradient><linearGradient id=\"pdG\" x1=\"0.2\" y1=\"0\" x2=\"0.5\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#f98300\"/><stop offset=\"100%\" stop-color=\"#e45a00\"/></linearGradient><radialGradient id=\"drGlow\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#ffd580\" stop-opacity=\"0.49\"/><stop offset=\"100%\" stop-color=\"#ff9900\" stop-opacity=\"0\"/></radialGradient><clipPath id=\"brClip\"><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\"/></clipPath><clipPath id=\"drClip\"><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\"/></clipPath><clipPath id=\"pdClip\"><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\"/></clipPath></defs><ellipse cx=\"116.9\" cy=\"356.8\" rx=\"109.4\" ry=\"20.8\" fill=\"#191919\" fill-opacity=\"0.26\"/><ellipse cx=\"328.1\" cy=\"352.5\" rx=\"72.5\" ry=\"16\" fill=\"#191919\" fill-opacity=\"0.23\"/><g transform=\"translate(181.5,159.5) rotate(-38.55)\"><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"#505467\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><rect x=\"-55.5\" y=\"169\" width=\"111.8\" height=\"52\" rx=\"31\" ry=\"22.5\" fill=\"url(#plG)\"/><rect x=\"-17.4\" y=\"128\" width=\"34.8\" height=\"60\" fill=\"url(#plG)\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"#99cccc\" fill-opacity=\"0.32\"/><g clip-path=\"url(#brClip)\"><path d=\"M-62.4,-14.8C-12.8,-4.6 10.3,20.1 60.8,39.8L60.8,139.3L-62.4,139.3Z\" fill=\"url(#liqG)\"/><path d=\"M-58.4,-14.8C-12.8,-4.6 10.3,20.1 56.8,39.8\" stroke=\"#ffc066\" stroke-width=\"2\" stroke-opacity=\"0.36\" fill=\"none\"/><rect x=\"-40.3\" y=\"-86\" width=\"22.8\" height=\"214\" fill=\"#474781\" fill-opacity=\"0.33\"/><path d=\"M12.5,128Q48.7,124 48.7,87.7\" stroke=\"#fff4f0\" stroke-width=\"12.3\" stroke-linecap=\"round\" stroke-opacity=\"0.72\" fill=\"none\"/><rect x=\"27.5\" y=\"-82\" width=\"8.4\" height=\"206\" fill=\"#ffffff\" fill-opacity=\"0.75\"/><rect x=\"40.6\" y=\"-82\" width=\"7.1\" height=\"202\" fill=\"#ffffff\" fill-opacity=\"0.88\"/><rect x=\"36.2\" y=\"-78\" width=\"5.3\" height=\"193\" fill=\"url(#nbG)\"/><rect x=\"8.6\" y=\"-72.5\" width=\"36.8\" height=\"9.7\" fill=\"#ffffff\" fill-opacity=\"0.63\"/><rect x=\"8.6\" y=\"-51\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"-4.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"41.6\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/><rect x=\"8.6\" y=\"88\" width=\"36.8\" height=\"11.4\" fill=\"#ffffff\"/></g><ellipse cx=\"-0.8\" cy=\"-98.2\" rx=\"54.7\" ry=\"17.5\" fill=\"#d1e7ee\"/><path d=\"M-54.4,-98.2A53.6,18.4 0 0 0 52.8,-98.2\" fill=\"none\" stroke=\"url(#capLipG)\" stroke-width=\"8.9\" stroke-linecap=\"round\"/><ellipse cx=\"-24\" cy=\"-91.7\" rx=\"13.6\" ry=\"6.5\" transform=\"rotate(2 -24 -91.7)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/><path d=\"M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z\" fill=\"none\" stroke=\"#505467\" stroke-width=\"9.1\" stroke-linejoin=\"round\"/><ellipse cx=\"-37.8\" cy=\"116.8\" rx=\"7.3\" ry=\"11.2\" transform=\"rotate(-31.3 -37.8 116.8)\" fill=\"#ffffff\" fill-opacity=\"0.87\"/><path d=\"M0,-185.3L-12.4,-99Q0,-93 12.4,-99Z\" fill=\"#2b5050\"/><path d=\"M0.6,-182.3L1.4,-100L8.2,-101Z\" fill=\"#d7e0e0\" fill-opacity=\"0.87\"/></g><g><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"url(#drG)\"/><g clip-path=\"url(#drClip)\"><path d=\"M16.6,129.8C10.6,157.8 12.6,169.2 41.8,175.2\" stroke=\"#ffc870\" stroke-width=\"4.8\" stroke-linecap=\"round\" stroke-opacity=\"0.37\" fill=\"none\"/><ellipse cx=\"26\" cy=\"164\" rx=\"18\" ry=\"11\" fill=\"url(#drGlow)\"/><path d=\"M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z\" fill=\"none\" stroke=\"#a73c00\" stroke-width=\"14\" stroke-linejoin=\"round\"/><ellipse cx=\"27\" cy=\"163\" rx=\"11.3\" ry=\"6.3\" transform=\"rotate(15.3 27 163)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g><g><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"url(#pdG)\"/><g clip-path=\"url(#pdClip)\"><path d=\"M34,323C45,306 88,294 135,289\" stroke=\"#ffc978\" stroke-width=\"4.9\" stroke-linecap=\"round\" stroke-opacity=\"0.21\" fill=\"none\"/><path d=\"M33.4,326.3C43.3,340.5 123.3,346.3 175.9,340C198.9,336.1 207.3,327.5 210,319.5\" stroke=\"#ffce88\" stroke-width=\"10\" stroke-linecap=\"round\" stroke-opacity=\"0.8\" fill=\"none\"/><path d=\"M160.7,296.7C157.1,312.7 152.9,312.1 163.3,313.1\" stroke=\"#ffce88\" stroke-width=\"11.1\" stroke-linecap=\"round\" stroke-opacity=\"0.84\" fill=\"none\"/><path d=\"M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z\" fill=\"none\" stroke=\"#a73800\" stroke-width=\"16.3\" stroke-linejoin=\"round\"/><ellipse cx=\"54.3\" cy=\"335.6\" rx=\"10.7\" ry=\"6.9\" transform=\"rotate(25 54.3 335.6)\" fill=\"#ffffff\" fill-opacity=\"0.96\"/></g></g></svg>";

const SVG_CHEVRON_DOWN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const SVG_SIDEBAR_TOGGLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z"></path></svg>';

const SVG_BACK =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"></path></svg>';

const SVG_FORWARD =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"></path></svg>';

const SVG_SEARCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';

/* Verbatim SVG from parity/dom/live_rip/header.html [data-testid="titlebar-more-actions"] */
const SVG_MORE_ACTIONS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';

/* Verbatim SVG from parity/dom/live_rip/header.html [data-testid="titlebar-extension-shortcut"] */
const SVG_EXTENSION_SHORTCUT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>';

const SVG_USAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M120-120v-200h120v200H120Zm200 0v-400h120v400H320Zm200 0v-560h120v560H520Zm200 0v-720h120v720H720Z"></path></svg>';

const SVG_OVERVIEW =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"></path></svg>';

const SVG_AUX_TOGGLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z"></path></svg>';

const SVG_DOWNLOADS =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/></svg>';

const SVG_WIN_MIN =
  '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.5h10"/></svg>';

const SVG_WIN_MAX =
  '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="10" height="10" rx="1.6"/></svg>';

const SVG_WIN_CLOSE =
  '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l9 9M11 2l-9 9"/></svg>';

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  let out = "";
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    let rep = "";
    if (ch === 38) rep = "&amp;";       /* & */
    else if (ch === 60) rep = "&lt;";   /* < */
    else if (ch === 62) rep = "&gt;";   /* > */
    else if (ch === 34) rep = "&quot;"; /* " */
    else if (ch === 39) rep = "&#39;";  /* ' */
    else if (ch === 96) rep = "&#96;";  /* ` */
    else continue;
    if (i > last) out += str.slice(last, i);
    out += rep;
    last = i + 1;
  }
  return last === 0 ? str : (last < str.length ? out + str.slice(last) : out);
}

export function parseTimestampMs(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num > 1e8) {
    return num < 1e12 ? num * 1000 : num;
  }
  const normalized = String(raw).trim().replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatRelativeAge(tsMs, nowMs = Date.now()) {
  const ms = parseTimestampMs(tsMs);
  if (!ms) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWk = Math.floor(diffDay / 7);
  if (diffWk < 52) return `${diffWk}w`;
  return `${Math.floor(diffDay / 365)}y`;
}

function isLilXanTab(tab) {
  if (!tab) return false;
  const rawId = String(tab.conversation_id || tab.id || "").trim().toLowerCase();
  if (rawId === LIL_XAN_ID) return true;
  return String(tab.title || "").trim().toLowerCase() === "lil xan";
}

function tabRecencyMs(tab) {
  if (!tab) return 0;
  return (
    parseTimestampMs(tab.updatedAtMs) ||
    parseTimestampMs(tab.updated_at) ||
    parseTimestampMs(tab.last_modified_time) ||
    parseTimestampMs(tab.last_user_view_time) ||
    0
  );
}

export function sortPinnedTabs(pinned) {
  if (!Array.isArray(pinned) || pinned.length <= 1) {
    return Array.isArray(pinned) ? pinned.slice() : [];
  }
  const head = [];
  const rest = [];
  for (let i = 0; i < pinned.length; i++) {
    const item = pinned[i];
    if (!item) continue;
    if (isLilXanTab(item)) head.push(item);
    else rest.push({ item, ts: tabRecencyMs(item), idx: i });
  }
  rest.sort((a, b) => {
    const diff = b.ts - a.ts;
    if (diff !== 0) return diff;
    const tCmp = String(a.item.title || "").localeCompare(String(b.item.title || ""));
    return tCmp !== 0 ? tCmp : a.idx - b.idx;
  });
  const out = head.slice();
  for (let i = 0; i < rest.length; i++) out.push(rest[i].item);
  return out;
}

function isBinaryInput(input) {
  return input instanceof ArrayBuffer || ArrayBuffer.isView(input);
}

function normalizeState(input) {
  if (!input) {
    return {
      authenticated: false,
      activeConversationId: "",
      project: "",
      title: "",
      canGoBack: false,
      canGoForward: false,
      sidebarOpen: true,
      usageOpen: false,
      overviewOpen: false,
      auxOpen: false,
      nowMs: 0,
      pinned: [],
    };
  }
  if (isBinaryInput(input)) {
    return decodeTabstripHeaderState(input);
  }
  const activeConversationId = String(
    input.activeConversationId ?? input.active_conversation_id ?? ""
  ).trim();
  const pinnedRaw = Array.isArray(input.pinned) ? input.pinned : [];
  const pinned = [];
  for (let i = 0; i < pinnedRaw.length; i++) {
    const p = pinnedRaw[i];
    if (!p) continue;
    const id = String(p.conversation_id ?? p.id ?? "").trim();
    if (!id) continue;
    const isRunning = Boolean(
      p.isRunning === true ||
      p.is_running === true ||
      p.running === true ||
      String(p.status || "").toLowerCase() === "running"
    );
    const isActive = Boolean(
      p.isActive === true ||
      p.active === true ||
      (activeConversationId && id.toLowerCase() === activeConversationId.toLowerCase())
    );
    const updatedAtMs = tabRecencyMs(p);
    pinned.push({
      id,
      title: String(p.title ?? p.name ?? id),
      age: typeof p.age === "string" ? p.age : "",
      updatedAtMs,
      isRunning,
      isActive,
    });
  }
  return {
    authenticated: input.authenticated !== false,
    activeConversationId,
    project: String(input.project ?? input.projectName ?? "").trim(),
    title: String(input.title ?? input.conversationTitle ?? "").trim(),
    canGoBack: Boolean(input.canGoBack),
    canGoForward: Boolean(input.canGoForward),
    sidebarOpen: input.sidebarOpen !== false,
    usageOpen: Boolean(input.usageOpen),
    overviewOpen: Boolean(input.overviewOpen),
    auxOpen: Boolean(input.auxOpen),
    nowMs: parseTimestampMs(input.nowMs),
    pinned,
  };
}

function encodeUtf8Bounded(str) {
  const bytes = textEncoder.encode(String(str || ""));
  return bytes.length > 0xffff ? bytes.subarray(0, 0xffff) : bytes;
}

/**
 * Encode tabstrip and header state into a compact binary ArrayBuffer using DataView.
 * Zero JSON.stringify calls.
 */
export function encodeTabstripHeaderState(rawState) {
  const st = normalizeState(rawState);
  const activeIdBytes = encodeUtf8Bounded(st.activeConversationId);
  const projectBytes = encodeUtf8Bounded(st.project);
  const titleBytes = encodeUtf8Bounded(st.title);

  const tabCount = Math.min(st.pinned.length, 0xffff);
  const encodedTabs = new Array(tabCount);
  let totalBytes =
    4 + /* magic */
    1 + /* version */
    1 + /* flags */
    2 + /* reserved */
    8 + /* nowMs */
    2 + activeIdBytes.length +
    2 + projectBytes.length +
    2 + titleBytes.length +
    2;  /* tabCount */

  for (let i = 0; i < tabCount; i++) {
    const t = st.pinned[i];
    const idBytes = encodeUtf8Bounded(t.id);
    const tTitleBytes = encodeUtf8Bounded(t.title);
    const ageBytes = encodeUtf8Bounded(t.age);
    encodedTabs[i] = {
      flags: (t.isRunning ? TAB_FLAG_RUNNING : 0) | (t.isActive ? TAB_FLAG_ACTIVE : 0),
      updatedAtMs: t.updatedAtMs || 0,
      idBytes,
      tTitleBytes,
      ageBytes,
    };
    totalBytes += 1 + 8 + 2 + idBytes.length + 2 + tTitleBytes.length + 2 + ageBytes.length;
  }

  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);
  let off = 0;

  out[off++] = MAGIC_0;
  out[off++] = MAGIC_1;
  out[off++] = MAGIC_2;
  out[off++] = MAGIC_3;
  out[off++] = WIRE_VERSION;

  let flags = 0;
  if (st.canGoBack) flags |= FLAG_CAN_GO_BACK;
  if (st.canGoForward) flags |= FLAG_CAN_GO_FORWARD;
  if (st.sidebarOpen) flags |= FLAG_SIDEBAR_OPEN;
  if (st.usageOpen) flags |= FLAG_USAGE_OPEN;
  if (st.overviewOpen) flags |= FLAG_OVERVIEW_OPEN;
  if (st.auxOpen) flags |= FLAG_AUX_OPEN;
  if (st.authenticated) flags |= FLAG_AUTHENTICATED;
  out[off++] = flags;

  view.setUint16(off, 0, true);
  off += 2;

  view.setFloat64(off, st.nowMs || 0, true);
  off += 8;

  const writeStr = (bytes) => {
    view.setUint16(off, bytes.length, true);
    off += 2;
    if (bytes.length > 0) {
      out.set(bytes, off);
      off += bytes.length;
    }
  };

  writeStr(activeIdBytes);
  writeStr(projectBytes);
  writeStr(titleBytes);

  view.setUint16(off, tabCount, true);
  off += 2;

  for (let i = 0; i < tabCount; i++) {
    const et = encodedTabs[i];
    out[off++] = et.flags;
    view.setFloat64(off, et.updatedAtMs, true);
    off += 8;
    writeStr(et.idBytes);
    writeStr(et.tTitleBytes);
    writeStr(et.ageBytes);
  }

  return buf;
}

/**
 * Decode a compact binary ArrayBuffer or ArrayBufferView back into state.
 * Zero JSON.parse calls. Throws RangeError on invalid magic, version, or truncation.
 */
export function decodeTabstripHeaderState(input) {
  let buf;
  let byteOffset = 0;
  let byteLength = 0;
  if (input instanceof ArrayBuffer) {
    buf = input;
    byteLength = input.byteLength;
  } else if (ArrayBuffer.isView(input)) {
    buf = input.buffer;
    byteOffset = input.byteOffset;
    byteLength = input.byteLength;
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (byteLength < 24) {
    throw new RangeError("Truncated tabstrip/header binary payload");
  }

  const view = new DataView(buf, byteOffset, byteLength);
  const bytes = new Uint8Array(buf, byteOffset, byteLength);
  let off = 0;

  if (
    bytes[0] !== MAGIC_0 ||
    bytes[1] !== MAGIC_1 ||
    bytes[2] !== MAGIC_2 ||
    bytes[3] !== MAGIC_3
  ) {
    throw new RangeError("Invalid tabstrip/header binary magic");
  }
  const version = bytes[4];
  if (version !== WIRE_VERSION) {
    throw new RangeError(`Unsupported tabstrip/header binary version: ${version}`);
  }
  const flags = bytes[5];
  off = 8;

  const nowMs = view.getFloat64(off, true);
  off += 8;

  const readStr = () => {
    if (off + 2 > byteLength) {
      throw new RangeError("Unexpected EOF reading string length");
    }
    const len = view.getUint16(off, true);
    off += 2;
    if (off + len > byteLength) {
      throw new RangeError("Unexpected EOF reading string bytes");
    }
    const s = len === 0 ? "" : textDecoder.decode(bytes.subarray(off, off + len));
    off += len;
    return s;
  };

  const activeConversationId = readStr();
  const project = readStr();
  const title = readStr();

  if (off + 2 > byteLength) {
    throw new RangeError("Unexpected EOF reading pinned tab count");
  }
  const tabCount = view.getUint16(off, true);
  off += 2;

  const pinned = new Array(tabCount);
  for (let i = 0; i < tabCount; i++) {
    if (off + 9 > byteLength) {
      throw new RangeError("Unexpected EOF reading pinned tab header");
    }
    const tabFlags = bytes[off++];
    const updatedAtMs = view.getFloat64(off, true);
    off += 8;
    const id = readStr();
    const tabTitle = readStr();
    const age = readStr();
    pinned[i] = {
      id,
      title: tabTitle,
      age,
      updatedAtMs,
      isRunning: (tabFlags & TAB_FLAG_RUNNING) !== 0,
      isActive: (tabFlags & TAB_FLAG_ACTIVE) !== 0,
    };
  }

  return {
    authenticated: (flags & FLAG_AUTHENTICATED) !== 0,
    activeConversationId,
    project,
    title,
    canGoBack: (flags & FLAG_CAN_GO_BACK) !== 0,
    canGoForward: (flags & FLAG_CAN_GO_FORWARD) !== 0,
    sidebarOpen: (flags & FLAG_SIDEBAR_OPEN) !== 0,
    usageOpen: (flags & FLAG_USAGE_OPEN) !== 0,
    overviewOpen: (flags & FLAG_OVERVIEW_OPEN) !== 0,
    auxOpen: (flags & FLAG_AUX_OPEN) !== 0,
    nowMs,
    pinned,
  };
}

/**
 * Render pinned browser tabs (.agy-tab) inside #agy-browser-tabstrip.
 * Never renders placeholder tabs when pinned is empty or unauthenticated.
 */
export function renderPinnedTabsHtml(pinned, activeConvId = "", nowMs = 0) {
  if (!Array.isArray(pinned) || pinned.length === 0) return "";
  const ordered = sortPinnedTabs(pinned);
  const activeLower = String(activeConvId || "").trim().toLowerCase();
  const clockMs = nowMs > 0 ? nowMs : Date.now();
  let html = "";

  for (let i = 0; i < ordered.length; i++) {
    const tab = ordered[i];
    const rawId = String(tab.conversation_id ?? tab.id ?? "").trim();
    if (!rawId) continue;
    const safeId = escapeHtml(rawId);
    const safeTitle = escapeHtml(tab.title || rawId || "Chat");
    const isActive = Boolean(
      tab.isActive === true ||
      tab.active === true ||
      (activeLower && rawId.toLowerCase() === activeLower)
    );
    const isRunning = Boolean(
      tab.isRunning === true ||
      tab.is_running === true ||
      tab.running === true ||
      String(tab.status || "").toLowerCase() === "running"
    );
    const tsMs = tabRecencyMs(tab);
    const rawAge = tab.age || (tsMs ? formatRelativeAge(tsMs, clockMs) : "");
    const safeAge = escapeHtml(rawAge);
    const statusHtml = isRunning
      ? SVG_TAB_WORKING
      : safeAge
        ? `<span class="agy-tab-age" data-screenshot-volatile="true"${tsMs ? ` data-csg-ts="${tsMs}"` : ""}>${safeAge}</span>`
        : "";

    html +=
      `<div id="pinned-tab-${safeId}" class="agy-tab" role="tab" tabindex="0" data-tab-id="pinned-tab-${safeId}" ` +
      `data-conversation-id="${safeId}" data-conv-id="${safeId}" data-running="${isRunning ? "1" : "0"}" ` +
      `data-active="${isActive ? "1" : "0"}" aria-selected="${isActive ? "true" : "false"}" title="${safeTitle}" data-ssr="1">` +
      `<span class="agy-tab-title">${safeTitle}</span>` +
      statusHtml +
      `<button type="button" class="agy-tab-close" data-action="close-tab" aria-label="Close tab" title="Close tab">${SVG_TAB_CLOSE}</button>` +
      `</div>`;
  }

  return html;
}

/**
 * Pure SSR renderer for the pinned-only top browser tabstrip (#agy-browser-tabstrip).
 * Accepts either a plain state object or a binary ArrayBuffer/ArrayBufferView.
 */
export function renderTabstripHtml(state) {
  const st = normalizeState(state);
  const tabsHtml = st.authenticated
    ? renderPinnedTabsHtml(st.pinned, st.activeConversationId, st.nowMs)
    : "";

  return (
    `<div id="agy-browser-tabstrip" class="agy-tabstrip agy-tabstrip--top" role="region" aria-label="Open conversations" data-ssr="1">` +
    `<div class="agy-tabstrip-viewport" style="display:flex;align-items:center;flex:1 1 auto;min-width:0;gap:4px;">` +
    `<div id="agy-tabstrip-tabs" class="agy-tabstrip-tabs" role="tablist" aria-label="Pinned conversations">${tabsHtml}</div>` +
    `<button id="tabstrip-new-tab" type="button" class="agy-tabstrip-new" data-testid="tabstrip-new-tab-button" aria-label="New tab" title="New tab">${SVG_NEW_TAB}</button>` +
    `</div>` +
    `<div class="agy-tabstrip-actions">` +
    `<button id="tabstrip-downloads-btn" type="button" class="agy-tabstrip-action" data-testid="tabstrip-downloads-button" aria-label="Downloads" aria-haspopup="menu" aria-expanded="false" title="Downloads">${SVG_DOWNLOADS}</button>` +
    `<div class="agy-tabstrip-wincontrols" data-window-controls="">` +
    `<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--min" data-testid="window-control-minimize" aria-label="Minimize" title="Minimize">${SVG_WIN_MIN}</button>` +
    `<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--max" data-testid="window-control-maximize" aria-label="Maximize" title="Maximize">${SVG_WIN_MAX}</button>` +
    `<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--close" data-testid="window-control-close" aria-label="Close" title="Close">${SVG_WIN_CLOSE}</button>` +
    `</div>` +
    `</div>` +
    `</div>`
  );
}

function renderBreadcrumbHtml(project, title) {
  const rawProj = String(project || "").trim();
  const cleanProj = rawProj && !SENTINEL_PROJECT_RE.test(rawProj) ? rawProj : "";
  const rawTitle = String(title || "").trim();
  if (!cleanProj && !rawTitle) {
    return '<section aria-label="Announcements and tips" class="contents"></section>';
  }
  const safeProj = escapeHtml(cleanProj);
  const safeTitle = escapeHtml(rawTitle);
  const encodedProj = encodeURIComponent(cleanProj);

  let items = "";
  if (safeProj) {
    items +=
      `<li class="flex items-center min-w-10 overflow-hidden shrink-[6]">` +
      `<a href="/?project=${encodedProj}" draggable="false" data-testid="breadcrumb-segment" class="${BREADCRUMB_SEG_CLS} no-underline" style="app-region: no-drag;" title="${safeProj}"><span class="truncate inline-block">${safeProj}</span></a>` +
      (safeTitle
        ? `<span aria-hidden="true" class="font-light text-secondary-foreground mx-0.5 flex-shrink-0 -translate-y-px">/</span>`
        : "") +
      `</li>`;
  }
  if (safeTitle) {
    items +=
      `<li class="flex items-center min-w-0 overflow-hidden">` +
      `<span data-testid="breadcrumb-segment" role="button" tabindex="0" class="${BREADCRUMB_SEG_CLS}" style="app-region: no-drag;" title="${safeTitle}"><span class="truncate inline-block">${safeTitle}</span></span>` +
      `</li>`;
  }

  return (
    `<nav aria-label="Breadcrumb" class="flex items-center overflow-hidden min-w-0 text-secondary-foreground" data-ssr="1">` +
    `<ol class="flex items-center whitespace-nowrap overflow-hidden min-w-0 list-none m-0 p-0">${items}</ol>` +
    `</nav>`
  );
}

function wrapIcon(svg) {
  return `<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${svg}</span></span>`;
}

/**
 * Pure SSR renderer for the top workbench header bar:
 * left nav cluster (logo menu, sidebar toggle, back/forward, search),
 * titlebar breadcrumb slot (titlebar-service-announcement-slot),
 * and right toolbar (pane-titlebar-toolbar: more actions, view usage, overview, extension shortcut, aux toggle).
 * Accepts either a plain state object or a binary ArrayBuffer/ArrayBufferView.
 */
export function renderHeaderHtml(state) {
  const st = normalizeState(state);
  const breadcrumbHtml = st.authenticated
    ? renderBreadcrumbHtml(st.project, st.title)
    : '<section aria-label="Announcements and tips" class="contents"></section>';

  const backDisabledAttr = st.canGoBack ? "" : ' disabled aria-disabled="true"';
  const backDisabledCls = st.canGoBack ? "" : " pointer-events-none";
  const fwdDisabledAttr = st.canGoForward ? "" : ' disabled aria-disabled="true"';
  const fwdDisabledCls = st.canGoForward ? "" : " pointer-events-none";

  return (
    `<header class="relative shrink-0 flex items-center justify-between gap-1 pr-2 select-none overflow-hidden @container/titlebar" data-main-content-header="true" data-ssr="1" role="banner" style="height: 40px; min-height: 40px; app-region: drag;">` +
    `<div id="top-left-cluster" class="flex items-center gap-1 pl-2 shrink-0" data-no-drag="" style="app-region: no-drag;">` +
    `<button id="app-logo-menu-trigger" type="button" data-testid="app-logo-menu-trigger" aria-label="Application Menu" aria-haspopup="menu" aria-expanded="false" data-no-drag="" style="app-region: no-drag;" class="shrink-0 ml-1 mr-1 pl-1 pr-0.5 h-7 flex items-center rounded-lg text-secondary-foreground cursor-pointer outline-none hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground data-[popup-open]:bg-secondary transition-[background-color,color]">` +
    `<span class="shrink-0 flex items-center" data-testid="sidebar-header-logo">${SVG_LOGO_MARK}</span>` +
    `<span class="flex items-center">${SVG_CHEVRON_DOWN}</span>` +
    `</button>` +
    `<button id="sidebar-toggle" type="button" data-testid="sidebar-toggle" aria-label="Toggle Sidebar" aria-expanded="${st.sidebarOpen ? "true" : "false"}" data-no-drag="" style="app-region: no-drag;" class="${ICON_BTN_CLS}">${wrapIcon(SVG_SIDEBAR_TOGGLE)}</button>` +
    `<div class="flex items-center gap-1">` +
    `<button type="button" data-testid="header-nav-back" aria-label="Back"${backDisabledAttr} data-no-drag="" style="app-region: no-drag;" class="${ICON_BTN_CLS}${backDisabledCls}">${wrapIcon(SVG_BACK)}</button>` +
    `<button type="button" data-testid="header-nav-forward" aria-label="Forward"${fwdDisabledAttr} data-no-drag="" style="app-region: no-drag;" class="${ICON_BTN_CLS}${fwdDisabledCls}">${wrapIcon(SVG_FORWARD)}</button>` +
    `</div>` +
    `<button id="sidebar-search-button" type="button" data-testid="sidebar-search-button" aria-label="Search Conversations" data-no-drag="" style="app-region: no-drag;" class="${ICON_BTN_CLS}">${wrapIcon(SVG_SEARCH)}</button>` +
    `</div>` +
    `<div id="titlebar-service-announcement-slot" class="flex-1 min-w-0 py-0.5" data-testid="titlebar-service-announcement-slot">${breadcrumbHtml}</div>` +
    `<div class="agy-layout-vars flex items-center justify-end shrink-0" data-testid="pane-titlebar-toolbar" style="transition: padding-right 500ms var(--ease-expo-out), opacity 80ms ease-out; padding-right: max(8px, calc(var(--right-cluster-width, 44px) - 4px - var(--aux-pane-width) - var(--card-gap-right, 0px)));">` +
    `<div class="flex items-center gap-1" style="app-region: no-drag;">` +
    `<button class="${ICON_BTN_CLS}" aria-label="More actions" data-testid="titlebar-more-actions" type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false" style="app-region: no-drag;">${wrapIcon(SVG_MORE_ACTIONS)}</button>` +
    `<button id="titlebar-open-editor" class="${ICON_BTN_CLS}" aria-label="Toggle Overview" title="Toggle Overview (Ctrl+Alt+O)" data-testid="toggle-overview-panel" data-overview-panel-toggle="" type="button" aria-pressed="${st.overviewOpen ? "true" : "false"}" data-no-drag="" style="app-region: no-drag;">${wrapIcon(SVG_OVERVIEW)}</button>` +
    `<button class="${ICON_BTN_CLS}" aria-label="Hotbox" data-testid="titlebar-extension-shortcut" data-sidecar-id="john-book/john_book" data-sidecar-path="/" type="button" aria-pressed="false" data-no-drag="" style="app-region: no-drag;"><span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><span class="flex items-center justify-center pointer-events-none outline-none">${SVG_EXTENSION_SHORTCUT}</span></span></span></button>` +
    `<button id="agy-sidebar-usage-toggle-btn" class="${ICON_BTN_CLS}" aria-label="View Usage" title="View Usage" data-testid="titlebar-usage-toggle" type="button" aria-pressed="${st.usageOpen ? "true" : "false"}" data-no-drag="" style="app-region: no-drag;">${wrapIcon(SVG_USAGE)}</button>` +
    `<button id="toggle-aux-sidebar" class="${ICON_BTN_CLS}" aria-label="Toggle Side Panel" title="Toggle Side Panel" data-testid="toggle-aux-sidebar" type="button" aria-expanded="${st.auxOpen ? "true" : "false"}" data-no-drag="" style="app-region: no-drag;">${wrapIcon(SVG_AUX_TOGGLE)}</button>` +
    `</div>` +
    `</div>` +
    `</header>`
  );
}
