/*
 * First-byte SSR HTML generator for web/ui/shell/index.html.
 * Pure Node.js standard library, zero npm dependencies.
 * Consumes:
 *   - getHeadTags({ deferJetbox: true }) and getInlineSpriteMarkup() from web/ui/assets/delivery.mjs
 *   - CSG_DEFAULT_APPEARANCE from web/ui/settings/settings_data.js (single source of truth)
 * Paints the complete Darkmatter + threads shell on byte 1 with
 * zero spinner, zero external font CDN calls, and deduplicated inline SVG symbols.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { getHeadTags, getInlineSpriteMarkup } from "../assets/delivery.mjs";
import { CSG_DEFAULT_APPEARANCE } from "../settings/settings_data.js";
import { buildThemeCss, THEME_PRESETS, PRESET_ALIASES } from "../settings/theme_presets.js";
import { getTabstripWinControlsHtml, getTabstripWinControlsCss, getNavArrowsHtml, getOpenEditorButtonHtml } from "../chrome/tabstrip_wincontrols.mjs";
import { getFamilyIconSvg, getJointIconSvg } from "../brand/delivery.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const headTags = getHeadTags({ deferJetbox: true });
const rawInlineSprite = getInlineSpriteMarkup();
const githubOctocatBtnHtml =
  '<a id="tabstrip-github-btn" href="https://github.com/Fracital/Darkmatter" target="_blank" rel="noopener noreferrer" class="agy-tabstrip-action" data-testid="tabstrip-github-button" data-web-only="1" aria-label="Darkmatter on GitHub" data-csg-tooltip="Darkmatter on GitHub">' +
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>' +
  '</a>';
const winControlsHtml = getTabstripWinControlsHtml().replace(
  '<button id="tabstrip-downloads-btn"',
  `${githubOctocatBtnHtml}<button id="tabstrip-downloads-btn" data-web-only="1"`
);
const compactCss = (css) =>
  String(css || "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s*([{}:;,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
const winControlsCss = compactCss(getTabstripWinControlsCss()) +
  "@media (min-width:1181px){#csg-mobile-topbar,#csg-mobile-dock,#csg-mobile-backdrop,#csg-mobile-aux-chrome,#csg-mobile-aux-header,#csg-mobile-quick-bar,.csg-mobile-sheet-root{display:none!important;visibility:hidden!important;pointer-events:none!important;}}" +
  '#aux-side-panel [role="tablist"][data-scroll-right="1"]:not([data-scroll-left="1"]),#side-panel-tab-strip-scroller[data-scroll-right="1"]:not([data-scroll-left="1"]),[data-csg-hscroll="1"][data-scroll-right="1"]:not([data-scroll-left="1"]){-webkit-mask-image:linear-gradient(to right,#000 0,#000 calc(100% - 28px),transparent 100%);mask-image:linear-gradient(to right,#000 0,#000 calc(100% - 28px),transparent 100%);}' +
  '#aux-side-panel [role="tablist"][data-scroll-left="1"]:not([data-scroll-right="1"]),#side-panel-tab-strip-scroller[data-scroll-left="1"]:not([data-scroll-right="1"]),[data-csg-hscroll="1"][data-scroll-left="1"]:not([data-scroll-right="1"]){-webkit-mask-image:linear-gradient(to right,transparent 0,#000 28px,#000 100%);mask-image:linear-gradient(to right,transparent 0,#000 28px,#000 100%);}' +
  '#aux-side-panel [role="tablist"][data-scroll-left="1"][data-scroll-right="1"],#side-panel-tab-strip-scroller[data-scroll-left="1"][data-scroll-right="1"],[data-csg-hscroll="1"][data-scroll-left="1"][data-scroll-right="1"]{-webkit-mask-image:linear-gradient(to right,transparent 0,#000 24px,#000 calc(100% - 24px),transparent 100%);mask-image:linear-gradient(to right,transparent 0,#000 24px,#000 calc(100% - 24px),transparent 100%);}';
const navArrowsHtml = getNavArrowsHtml();
const openEditorButtonHtml = getOpenEditorButtonHtml();
const defaultThemeCss = compactCss(buildThemeCss(CSG_DEFAULT_APPEARANCE.theme));
const coreBootMetaJson = JSON.stringify({
  "default": { name: "default", light: false, wp: "none" },
  "light": { name: "light", light: true, wp: "none" },
  "christmas": { name: "christmas", light: false, wp: "threads" },
});
const prepaintThemeMap = {};
for (const p of THEME_PRESETS) {
  prepaintThemeMap[p.name] = [
    p.bg,
    p.sidebar,
    p.selectedBg,
    p.hoverBg,
    p.card,
    p.secondary,
    p.muted,
    p.border,
    p.fg,
    p.fgMuted,
    p.accent,
    p.light ? 1 : 0,
  ];
}
const prepaintThemeMapJson = JSON.stringify(prepaintThemeMap);
const prepaintThemeAliasJson = JSON.stringify(PRESET_ALIASES);
const orchestratorFamilySvg = '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo agy-model-logo" style="display:block;width:14px;height:14px;"><defs><linearGradient id="csg-gem-sparkle" x1="15%" y1="15%" x2="85%" y2="85%"><stop offset="0%" stop-color="#b668a4"/><stop offset="48%" stop-color="#3884f4"/><stop offset="100%" stop-color="#4cbd9f"/></linearGradient><radialGradient id="csg-gem-r" cx="50%" cy="6%" r="52%"><stop offset="0%" stop-color="#b668a4"/><stop offset="45%" stop-color="#994b75" stop-opacity="0.72"/><stop offset="100%" stop-color="#994b75" stop-opacity="0"/></radialGradient><radialGradient id="csg-gem-y" cx="6%" cy="50%" r="50%"><stop offset="0%" stop-color="#caaa6f"/><stop offset="48%" stop-color="#c8af6c" stop-opacity="0.78"/><stop offset="100%" stop-color="#c8af6c" stop-opacity="0"/></radialGradient><radialGradient id="csg-gem-g" cx="50%" cy="94%" r="52%"><stop offset="0%" stop-color="#4cbd9f"/><stop offset="48%" stop-color="#3eaf91" stop-opacity="0.78"/><stop offset="100%" stop-color="#3eaf91" stop-opacity="0"/></radialGradient><radialGradient id="csg-gem-b" cx="94%" cy="50%" r="54%"><stop offset="0%" stop-color="#3990f9"/><stop offset="52%" stop-color="#3884f4" stop-opacity="0.82"/><stop offset="100%" stop-color="#3884f4" stop-opacity="0"/></radialGradient></defs><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#csg-gem-sparkle)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#csg-gem-r)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#csg-gem-y)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#csg-gem-g)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#csg-gem-b)"/></svg>';
const jointIconSvg = getJointIconSvg({ size: 18 });
const chromeProductIconSvg = '<svg xmlns="http://www.w3.org/2000/svg" data-chrome-icon="/brand/svg/chrome-product-icon.svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/></svg>';
const chromeProductIcon14Svg = chromeProductIconSvg.replace('width="16" height="16"', 'width="14" height="14"');
const usageBarChartSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M479.23-140q-129.92,0-226.46-85.54T141.62-440h61.23Q218-336.38 296.12-268.19T479.23-200q117,0 198.5-81.5T759.23-480t-81.5-198.5T479.23-760q-65.54,0-122.85,29.12t-98.69,80.11H362.31v60H159.23V-793.85h60v94.77q48.69-57.46 116.61-89.19T479.23-820q70.77,0 132.61,26.77t107.85,72.77t72.77,107.85T819.23-480T792.46-347.39T719.69-239.54T611.85-166.77T479.23-140ZM599.31-318.92L450.39-467.85V-680h60v187.85L641.46-361.08l-42.15,42.15Z"/></svg>';
const overviewToggleBtnHtml =
  '<button id="titlebar-open-editor" type="button" data-testid="toggle-overview-panel" data-overview-panel-toggle="" aria-label="Toggle Overview" data-csg-tooltip="Toggle Overview (Ctrl+Alt+O)" aria-pressed="false" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary">' +
  '<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"/></svg></span></span>' +
  '</button>';
const sidebarFooterHtml = fs
  .readFileSync(path.join(__dirname, "../accounts/sidebar_footer.html"), "utf8")
  .replace(/<!--[\s\S]*?-->\s*/g, "")
  .replace(
    /(<span[^>]*id="sidebar-account-avatar"[^>]*>)\s*D\s*(<\/span>)/,
    '$1<img class="agy-sidebar-profile-avatar h-full w-full rounded-full object-cover" src="/ui/accounts/avatar.png" alt="Darcy Reed" draggable="false" width="24" height="24" />$2'
  )
  .trim();

function buildDedupedSprite(spriteMarkup, referencedIds) {
  const symRe = /<symbol\s+id="([^"]+)"([^>]*)>([\s\S]*?)<\/symbol>/g;
  const allSyms = new Map();
  let m;
  while ((m = symRe.exec(spriteMarkup)) !== null) {
    allSyms.set(m[1], { attrs: m[2], body: m[3].trim() });
  }
  const preferredOrder = [
    "csg-icon-72",
    "csg-icon-70",
    "csg-icon-33",
    ...referencedIds,
  ];
  const bodyToCanonicalId = new Map();
  const idAlias = new Map();
  const keptSymbols = [];
  for (const id of preferredOrder) {
    if (idAlias.has(id) || !allSyms.has(id)) continue;
    const sym = allSyms.get(id);
    const key = `${sym.attrs}|${sym.body}`;
    if (bodyToCanonicalId.has(key)) {
      idAlias.set(id, bodyToCanonicalId.get(key));
    } else {
      bodyToCanonicalId.set(key, id);
      idAlias.set(id, id);
      keptSymbols.push(`  <symbol id="${id}"${sym.attrs}>${sym.body}</symbol>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none" width="0" height="0" aria-hidden="true">\n${keptSymbols.join("\n")}\n</svg>`;
  return { svg, idAlias, uniqueCount: keptSymbols.length };
}

const SHELL_ICON_IDS = [
  "csg-icon-00", "csg-icon-01", "csg-icon-02", "csg-icon-04", "csg-icon-05",
  "csg-icon-33", "csg-icon-70", "csg-icon-71", "csg-icon-72", "csg-icon-76",
  "csg-icon-77", "csg-icon-78", "csg-icon-79", "csg-icon-80", "csg-icon-81",
  "csg-icon-82", "csg-icon-83", "csg-icon-84", "csg-icon-85", "csg-icon-86",
  "csg-icon-87", "csg-icon-03",
];

const { svg: inlineSprite, idAlias, uniqueCount: uniqueSymbolCount } =
  buildDedupedSprite(rawInlineSprite, SHELL_ICON_IDS);

function iconUse(id, size, cls = "") {
  const canonical = idAlias.get(id) || id;
  const c = cls ? ` class="${cls}"` : "";
  return `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true"${c}><use href="#${canonical}" /></svg>`;
}

/* Tabstrip is strictly reserved for real pinned conversations from GET /api/pinned (#1638 item 3). */
const INITIAL_TABS = [];

const tabsHtml = INITIAL_TABS.map((t) => {
  return `      <div class="agy-tab" role="tab" tabindex="0" data-active="${t.active ? "1" : "0"}" data-running="${t.running ? "1" : "0"}" aria-selected="${t.active ? "true" : "false"}"><span class="agy-tab-title">${t.label}</span><button type="button" class="agy-tab-close" aria-label="Close tab"><svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg></button></div>`;
}).join("\n");

const html = `<!doctype html>
<html lang="en" class="dark agy-bg-active agy-bg-glass agy-custom-theme-active" data-csg-theme="${CSG_DEFAULT_APPEARANCE.theme}" data-agy-wallpaper="${CSG_DEFAULT_APPEARANCE.wallpaper}" data-agy-browser-tabs="${CSG_DEFAULT_APPEARANCE.browserTabs}" data-agy-tabbar-enabled="1" data-agy-tabbar-pos="${CSG_DEFAULT_APPEARANCE.browserTabs}" data-agy-sidebar="${CSG_DEFAULT_APPEARANCE.sidebar}" data-agy-sidebar-visible="1" style="color-scheme: dark; background-color: #05000a;">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="theme-color" content="#05000a" />
  <title>Darkmatter</title>
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="Darkmatter" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <link rel="icon" type="image/svg+xml" href="/brand/svg/favicon.svg" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
${headTags}
  <link rel="stylesheet" href="shell_append.css" />
  <link rel="stylesheet" href="sash_parity.css" />
  <link rel="stylesheet" href="/ui/dialogs/dialogs.css" />
  <link rel="stylesheet" href="/ui/composer/composer_append.css" />
  <link rel="stylesheet" href="/ui/mobile/responsive_mobile.css" media="(max-width: 1180px)" />
  <link rel="preload" as="style" href="/ui/motion/motion.css" onload="this.onload=null;this.rel='stylesheet'" />
  <noscript><link rel="stylesheet" href="/ui/motion/motion.css" /></noscript>
  <style id="agy-theme-style">${defaultThemeCss}</style>
  <style>${winControlsCss}</style>
  <script>(function(){var r=document.documentElement;r.setAttribute("data-csg-prepaint","1");try{var core=${coreBootMetaJson};var AL=${prepaintThemeAliasJson};var PM=${prepaintThemeMapJson};var s=null;try{var raw=localStorage.getItem("csg.settings.state.v1");if(raw){var p=JSON.parse(raw);if(p&&typeof p==="object"&&!Array.isArray(p))s=p;}}catch(_){}var theme=s&&typeof s.theme==="string"&&s.theme?s.theme.trim().toLowerCase():"";var canon=theme?(AL[theme]||theme):"";var isLight=false;if(canon&&canon!=="${CSG_DEFAULT_APPEARANCE.theme}"){var boot=null;try{var bRaw=localStorage.getItem("csg.theme.boot.v1")||localStorage.getItem("csg.theme.css.v1");if(bRaw){var bp=JSON.parse(bRaw);if(bp&&typeof bp.css==="string"&&(bp.theme===canon||bp.theme===theme||bp.rawTheme===theme))boot=bp;}}catch(_){}var meta=core[canon]||core[theme]||null;var entry=boot||null;if(!entry&&PM[canon]){var t=PM[canon];var lt=t[11]===1;var name=meta?meta.name:canon;entry={name:name,light:lt,bg:t[0],wp:meta?meta.wp:"none",css:":root,html.agy-custom-theme-active,html.agy-custom-theme-active body,html.agy-custom-theme-active body.dark,body[data-agy-theme],body[data-agy-theme].dark,body[data-csg-theme=\\""+name+"\\"],[data-csg-theme=\\""+name+"\\"]{--agy-theme-bg:"+t[0]+";--agy-theme-sidebar:"+t[1]+";--agy-theme-sidebar-active:"+t[2]+";--agy-theme-hover-bg:"+t[3]+";--agy-theme-hover-fg:"+t[8]+";--agy-theme-selected-bg:"+t[2]+";--agy-theme-selected-fg:"+t[8]+";--agy-theme-card:"+t[4]+";--agy-theme-surface:"+t[4]+";--agy-theme-raised:"+t[5]+";--agy-theme-secondary:"+t[5]+";--agy-theme-muted:"+t[6]+";--agy-theme-border:"+t[7]+";--agy-theme-fg:"+t[8]+";--agy-theme-fg-muted:"+t[9]+";--agy-theme-accent:"+t[10]+";--body-background:"+t[0]+"!important;--background:"+t[0]+"!important;--color-background:"+t[0]+"!important;--shell:"+t[0]+"!important;--shell-canvas:"+t[0]+"!important;--bg-primary:"+t[0]+"!important;--bg-secondary:"+t[4]+"!important;--bg-tertiary:"+t[5]+"!important;--sidebar:"+t[1]+"!important;--color-sidebar:"+t[1]+"!important;--sidebar-secondary:"+t[2]+"!important;--sidebar-accent:"+t[3]+"!important;--sidebar-foreground:"+t[8]+"!important;--sidebar-border:"+t[7]+"!important;--card:"+t[4]+"!important;--color-card:"+t[4]+"!important;--card-foreground:"+t[8]+"!important;--secondary:"+t[5]+"!important;--color-secondary:"+t[5]+"!important;--muted:"+t[6]+"!important;--muted-foreground:"+t[9]+"!important;--border:"+t[7]+"!important;--color-border:"+t[7]+"!important;--foreground:"+t[8]+"!important;--color-foreground:"+t[8]+"!important;--text-primary:"+t[8]+"!important;--text-secondary:"+t[9]+"!important;--primary:"+t[10]+"!important;--color-primary:"+t[10]+"!important;color-scheme:"+(lt?"light":"dark")+";}"};}var appliedName=entry&&entry.name?entry.name:canon;r.setAttribute("data-csg-theme",appliedName);r.setAttribute("data-agy-theme",appliedName);if(entry){var st=document.getElementById("agy-theme-style");if(st&&entry.css)st.textContent=entry.css;isLight=Boolean(entry.light);r.classList.toggle("dark",!isLight);r.classList.toggle("agy-theme-dark",!isLight);r.classList.toggle("agy-theme-light",isLight);r.style.colorScheme=isLight?"light":"dark";if(entry.bg){r.style.backgroundColor=entry.bg;var mt=document.querySelector('meta[name="theme-color"]');if(mt)mt.setAttribute("content",entry.bg);}if(entry.glass===false){r.classList.remove("agy-bg-glass");r.style.setProperty("--agy-panel-blur","0px");}}if(!(s&&typeof s.wallpaper==="string"&&s.wallpaper)){r.setAttribute("data-agy-wallpaper",(entry&&entry.wp)||"none");}}if(s&&typeof s.wallpaper==="string"&&s.wallpaper){r.setAttribute("data-agy-wallpaper",s.wallpaper);}if(s&&s.glass===false){r.classList.remove("agy-bg-glass");r.style.setProperty("--agy-panel-blur","0px");}if(s&&s.showBrowserTabBar===false){r.setAttribute("data-agy-tabbar-enabled","0");}var tv=localStorage.getItem("csg.tabstrip.visible");if(tv==="0"){r.setAttribute("data-agy-tabbar-enabled","0");}var tp=localStorage.getItem("csg.tabstrip.position")||(s&&typeof s.browserTabs==="string"?s.browserTabs:"");if(tp==="bottom"){r.setAttribute("data-agy-tabbar-pos","bottom");}var ss=localStorage.getItem("csg.sidebar.side")||(s&&typeof s.sidebarPosition==="string"?s.sidebarPosition:"");if(ss==="right"||ss==="left"){r.setAttribute("data-agy-sidebar",ss);}var sw=localStorage.getItem("csg.sidebarWidth")||localStorage.getItem("csg.sidebar.width")||localStorage.getItem("agy.sidebar.width");if(sw){var swNum=Math.round(Number(sw));if(Number.isFinite(swNum)&&swNum>0){var clamped=Math.max(200,Math.min(440,swNum));r.style.setProperty("--sidebar-width-user",clamped+"px");r.style.setProperty("--sidebar-width",clamped+"px");}}var sc=localStorage.getItem("csg.sidebar.collapsed");var sv=localStorage.getItem("csg.sidebar.visible");if(sc==="1"||sc==="true"||sv==="0"||(s&&s.sidebarVisible===false&&sc!=="0"&&sc!=="false"&&sv!=="1")){r.setAttribute("data-sidebar-collapsed","true");}var fOn=new Date().getMonth()===11;var fSt={snow:fOn,frost:fOn,christmasHat:fOn};try{var fRaw=localStorage.getItem("agy.festive.v1");if(fRaw){var fp=JSON.parse(fRaw);if(fp&&typeof fp==="object"&&(fp.userConfigured===true||fp.snow===false||fp.frost===false||fp.christmasHat===false)){fSt={snow:fp.snow!==false,frost:fp.frost!==false,christmasHat:fp.christmasHat!==false};}}}catch(_){}var fRules=[];if(!fSt.snow)fRules.push('[data-testid="holiday-snow-overlay"],#csg-snow-canvas{display:none!important;}');if(!fSt.frost)fRules.push('[data-testid="holiday-frost-overlay"],[data-testid="holiday-frost-dismiss-button"],#csg-frost-canvas{display:none!important;}');if(!fSt.christmasHat)fRules.push('[data-testid^="holiday-hat-"]{display:none!important;}');if(fRules.length){var fs=document.createElement("style");fs.setAttribute("data-csg-festive-style","1");fs.textContent=fRules.join("");document.head.appendChild(fs);}}catch(_){}finally{requestAnimationFrame(function(){requestAnimationFrame(function(){r.removeAttribute("data-csg-prepaint");});});}})();</script>
</head>
<body class="dark overlay-scrollbars" data-agy-theme="${CSG_DEFAULT_APPEARANCE.theme}" data-csg-theme="${CSG_DEFAULT_APPEARANCE.theme}" data-agy-font="google-sans" data-csg-destination="NewRun">
  <script>(function(){try{var r=document.documentElement,b=document.body;var t=r.getAttribute("data-csg-theme");if(t&&b){b.setAttribute("data-csg-theme",t);b.setAttribute("data-agy-theme",t);}if(r.classList.contains("agy-theme-light")&&b){b.classList.remove("dark");}if(r.getAttribute("data-sidebar-collapsed")==="true"&&b){b.setAttribute("data-sidebar-collapsed","true");}var w=window,ua=String((navigator&&navigator.userAgent)||""),isDesk=Boolean(w.__CSG_IS_DESKTOP__===true||w.csgDesktop===true||w.agyBridge||w.electronAPI||(w.chrome&&w.chrome.webview)||(w.webkit&&w.webkit.messageHandlers&&w.webkit.messageHandlers.csg)||(typeof process!=="undefined"&&process&&process.versions&&process.versions.electron)||/Electron|DarkmatterDesktop|CantSeeGravity/i.test(ua));if(b){b.dataset.csgDesktopApp=isDesk?"1":"0";b.dataset.csgBrowserMode=isDesk?"0":"1";}if(isDesk){var dl=document.getElementById("tabstrip-downloads-btn"),gh=document.getElementById("tabstrip-github-btn");if(dl)dl.hidden=true;if(gh)gh.hidden=true;}}catch(_){}})();</script>
  <!-- Full-viewport byte-1 wallpaper + WebGL threads ribbon shader canvas behind frosted glass panels (#1564) -->
  <div class="csg-threads-wallpaper" aria-hidden="true"></div>
  <canvas id="agy-bg-canvas" aria-hidden="true"></canvas>

  <!-- Deduplicated inline SVG sprite (${uniqueSymbolCount} unique canonical symbols, zero duplicate paths) -->
  ${inlineSprite}

  <div id="root">
    <div id="csg-viewport" class="relative w-full h-full flex flex-col">

      <!-- Main IDE Workbench Body -->
      <div class="flex-1 min-h-0 w-full relative">
        <div id="csg-theme-root" class="h-full w-full dark">
          <div id="agy-shell" class="agy-shell self-start h-full w-full flex flex-col browser-hole-ancestor">
            <div id="agy-inset-shell" class="flex-1 flex min-w-0 min-h-0 relative agy-inset-shell browser-hole-ancestor bg-[var(--shell-canvas)]">

              <!-- 2. Top-left Header Cluster: Logo mark + dropdown, sidebar toggle, back/forward, search (#316 item 2) -->
              <div id="top-left-cluster" class="absolute left-0 top-0 flex items-center shrink-0 z-50" style="height: 40px; padding-top: 0px;">
                <div class="flex items-center gap-1 pl-2" data-no-drag="" style="app-region: no-drag;">
                  <button id="app-logo-menu-trigger" type="button" data-testid="app-logo-menu-trigger" aria-label="Application Menu" data-csg-tooltip="Application Menu" aria-haspopup="menu" aria-expanded="false" data-no-drag="" style="app-region: no-drag;" class="shrink-0 pl-1 pr-0.5 h-7 flex items-center rounded-lg text-secondary-foreground cursor-pointer outline-none hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground data-[popup-open]:bg-secondary transition-[background-color,color]">
                    <img src="/brand/svg/darkmatter-logo.svg" width="22" height="22" alt="" aria-hidden="true" style="display:block;width:22px;height:22px;flex-shrink:0;" />
                    ${iconUse("csg-icon-77", 14)}
                  </button>
                  <button id="sidebar-toggle" type="button" data-testid="sidebar-toggle" aria-label="Toggle Sidebar" data-csg-tooltip="Toggle Sidebar (Ctrl+B)" aria-expanded="true" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer">
                    <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${iconUse("csg-icon-85", 18, "pointer-events-none outline-none")}</span></span>
                  </button>
                  ${navArrowsHtml}
                  <button id="sidebar-search-button" type="button" data-testid="sidebar-search-button" aria-label="Search Conversations" data-csg-tooltip="Search Conversations (Ctrl+K)" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer">
                    <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${iconUse("csg-icon-86", 18, "pointer-events-none outline-none")}</span></span>
                  </button>
                </div>
              </div>

              <!-- 2b. Pinned Top-right Cluster: Fullscreen + Right Side Panel toggle (never shifts when aux panel slides open) -->
              <div id="top-right-cluster" class="absolute right-0 top-0 flex items-center shrink-0 z-50" style="right: 8px; height: 40px; padding-top: 0px;">
                <div class="flex items-center gap-1" data-no-drag="" style="app-region: no-drag;">
                  <button id="toggle-fullscreen-btn" type="button" data-testid="toggle-fullscreen-btn" aria-label="Toggle Fullscreen" data-csg-tooltip="Toggle Fullscreen" data-no-drag="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" style="app-region: no-drag;">
                    <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M140-140v-210h60v150h150v60H140Zm470 0v-60h150v-150h60v210H610ZM140-610v-210h210v60H200v150h-60Zm620 0v-150H610v-60h210v210h-60Z"/></svg></span>
                  </button>
                  <button id="toggle-aux-sidebar" type="button" data-testid="toggle-aux-sidebar" aria-label="Toggle Side Panel" data-csg-tooltip="Toggle Side Panel" aria-expanded="false" aria-pressed="false" data-no-drag="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" style="app-region: no-drag;">
                    <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;">
                      <span data-aux-icon="closed" class="absolute inset-0 flex items-center justify-center">${iconUse("csg-icon-87", 18, "pointer-events-none outline-none")}</span>
                      <span data-aux-icon="open" class="absolute inset-0 flex items-center justify-center" style="display: none;"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM580-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z"/></svg></span>
                    </span>
                  </button>
                </div>
              </div>

              <!-- Split layout: Left Sidebar + Main Sheet + Aux Panel -->
              <div id="sidebar-split" data-testid="sidebar-split" class="relative flex w-full h-full outline-none">

                <!-- 4. Left Sidebar: Nav + Projects + Conversations + Account Footer (#316 items 4 & 5) -->
                <div id="sidebar-pane-wrap" class="flex">
                  <aside id="sidebar-pane" role="navigation" aria-label="Sidebar" class="h-full w-full flex flex-col pb-2 bg-sidebar">
                    <div id="sidebar-top-spacer" class="shrink-0 flex items-center pr-2 z-50" style="height: 40px;">
                      <span id="sidebar-header-wordmark" data-testid="sidebar-header-wordmark" class="sr-only font-semibold truncate text-[15px]">Darkmatter</span>
                    </div>

                    <div class="px-2">
                      <div id="sidebar-navigation-items" data-testid="sidebar-navigation-items" class="flex flex-col gap-1">
                        <a id="new-conversation-button" href="/?new=1" data-testid="new-conversation-button" data-csg-tooltip="New Conversation (Ctrl+N)" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card" style="height: 32px;">
                          <span class="shrink-0 flex items-center"><span class="flex shrink-0 [&_svg]:size-4">${iconUse("csg-icon-00", 16)}</span></span>
                          <span class="truncate">New Conversation</span>
                          <kbd id="new-conversation-shortcut" aria-hidden="true" data-testid="new-conversation-shortcut" class="agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex">Ctrl+Shift+O</kbd>
                        </a>

                        <button id="automations-button" type="button" data-testid="automations-button" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="height: 32px;">
                          <span class="shrink-0 flex items-center"><span class="flex shrink-0 [&_svg]:size-4">${iconUse("csg-icon-01", 16)}</span></span>
                          <span class="truncate">Automations</span>
                        </button>

                        <div class="group relative flex w-full items-center">
                          <a id="plugins-button" href="/plugins" data-testid="plugins-button" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="height: 32px;">
                            <span class="shrink-0 flex items-center"><span class="flex shrink-0 [&_svg]:size-4">${iconUse("csg-icon-02", 16)}</span></span>
                            <span class="truncate">Plugins</span>
                          </a>
                        </div>

                        <div class="group relative flex w-full items-center">
                          <a id="mcp-button" href="/mcp" data-testid="mcp-button" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="height: 32px;">
                            <span class="shrink-0 flex items-center"><span class="flex shrink-0 [&_svg]:size-4"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-120v-80h-40q-66 0-113-47t-47-113v-100q-33-14-56.5-41.5T160-564v-156h80v-120h80v120h320v-120h80v120h80v156q0 35-23.5 62.5T720-460v100q0 66-47 113t-113 47h-40v80h-80ZM240-564q0 25 17.5 42.5T300-504h360q25 0 42.5-17.5T720-564v-76H240v76Zm160 284h160q33 0 56.5-23.5T640-360v-64H320v64q0 33 23.5 56.5T400-280Z"/></svg></span></span>
                            <span class="truncate">MCP</span>
                          </a>
                        </div>
                      </div>
                    </div>

                    <div id="sidebar-divider" class="mt-3 shrink-0" style="height: 0; background: transparent;"></div>

                    <div class="relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3" style="gap: 14px;">
                      <div id="conversation-list-sidebar" data-testid="conversation-list-sidebar" data-sidebar-scroll-container="true" tabindex="-1" class="relative w-full h-full overflow-y-auto overscroll-none outline-none px-2">
                        <div class="sr-only" aria-hidden="false">
                          <span class="text-xs leading-4 overflow-hidden">Pinned</span>
                          <button type="button" aria-label="Pinned Actions"></button>
                          <button type="button" aria-label="Customize Sidebar"></button>
                          <span class="text-xs leading-4 overflow-hidden">Unread</span>
                        </div>
                        <div data-testid="section-header" data-title="Projects" data-collapsed="false" class="bg-sidebar">
                          <div data-testid="projects-section-header" class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar z-10">
                            <div class="flex min-w-0 flex-1 items-center gap-1.5">
                              <h2 id="projects-section-header" class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium"><button type="button" aria-expanded="true" data-sidebar-section-toggle="projects" class="flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5"><span class="truncate">Projects</span>${iconUse("csg-icon-03", 12, "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100")}</button></h2>
                            </div>
                            <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
                              <span class="flex items-center gap-1 transition-opacity duration-100 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">
                                <button type="button" data-testid="sidebar-add-project-button" aria-label="Create New Project" data-csg-tooltip="Create New Project" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary">${iconUse("csg-icon-00", 14)}</button>
                              </span>
                            </div>
                          </div>
                        </div>
                        <div id="csg-projects-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5 mt-1.5 mb-3"></div>

                        <div class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1" style="display: none;">
                          <div class="flex min-w-0 flex-1 items-center gap-1.5">
                            <h2 id="conversations-section-header" class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium"><button type="button" aria-expanded="true" data-sidebar-section-toggle="conversations" class="flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5"><span class="truncate">Conversations</span>${iconUse("csg-icon-03", 12, "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100")}</button></h2>
                          </div>
                          <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
                            <button type="button" aria-label="New conversation in section" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-full hover:bg-sidebar-secondary">${iconUse("csg-icon-00", 14)}</button>
                          </div>
                        </div>
                        <div id="csg-conversations-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5" style="display: none;"><div data-empty-section="conversations" class="px-2 py-1 text-[13px] leading-[18px] text-muted-foreground select-none" style="font-size: 13px; line-height: 18px;">No conversations</div></div>
                      </div>
                    </div>

                    <!-- 5. Sidebar Footer: continuous frosted glass over #sidebar-pane (no internal divider, #1535 B.2) -->
                    <div id="sidebar-footer" class="flex flex-col gap-px pt-2 px-2">
                      <button id="csg-jail-footer-btn" type="button" data-testid="sidebar-jail-button" data-jail-active="0" data-jail-name="" aria-label="Firejail sandbox switcher: JAIL: none" aria-haspopup="menu" aria-expanded="false" hidden class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="display: none; min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;">
                        <span class="shrink-0 inline-flex items-center justify-center w-6 h-6 text-foreground/85" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"/></svg></span>
                        <span data-jail-label="1" class="min-w-0 flex-1 truncate text-left text-[13px] font-normal leading-[1.25] text-foreground" style="font-size: 13px; font-weight: 350; line-height: 1.25;">JAIL: none</span>
                        <span class="agy-sidebar-profile-chevron shrink-0 ml-auto inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 12px; height: 12px; display: block;"><polyline points="6 9 12 15 18 9"></polyline></svg></span>
                      </button>
                      <button id="csg-ssh-footer-btn" type="button" data-testid="sidebar-ssh-host-button" data-execution-mode="browser" data-host-id="browser" aria-label="Workspace switcher: Browser" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;">
                        <span data-target-icon="1" class="shrink-0 inline-flex items-center justify-center w-6 h-6 text-foreground/85" aria-hidden="true">${chromeProductIconSvg}</span>
                        <span data-ssh-label="1" class="min-w-0 flex-1 truncate text-left text-[14px] font-[350] leading-5 text-foreground" style="font-size: 14px; font-weight: 350; line-height: 20px;">Browser</span>
                        <span class="agy-sidebar-profile-chevron shrink-0 ml-auto inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 12px; height: 12px; display: block;"><polyline points="6 9 12 15 18 9"></polyline></svg></span>
                      </button>
                      ${sidebarFooterHtml}
                    </div>
                  </aside>
                </div>

                <!-- 8px invisible drag sash (parity/dom/live_dom.json #sidebar-sash) + 1px layout spacer -->
                <div id="sidebar-sash" data-testid="sidebar-sash" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" class="absolute top-0 w-2 h-full cursor-col-resize z-40" style="left: calc(var(--sidebar-width-user, var(--sidebar-width, 256px)) - 4px);"></div>
                <div class="relative z-30 w-px shrink-0 h-full pointer-events-none"></div>

                <!-- Main Sheet: full-width header (#agy-header) above single outer split frame (#aux-pane-split) -->
                <div id="main-sheet" class="agy-sheet browser-hole-ancestor relative z-0 flex-1 flex flex-col min-w-0 min-h-0 overflow-x-clip bg-transparent" style="margin-right: 8px; margin-bottom: 8px; margin-left: 0; height: calc(100% - 8px);">
                  <!-- 2b. Right Header Controls: spans full width above both chat and aux side pane -->
                  <div id="agy-header" class="relative shrink-0 flex items-center justify-end gap-1 @container/titlebar" data-main-content-header="true" style="height: 40px; padding-right: 72px; app-region: drag;">
                    <div id="titlebar-service-announcement-slot" data-testid="titlebar-service-announcement-slot" class="flex-1 min-w-0 py-0.5"><section aria-label="Announcements and tips" class="contents"></section></div>
                    <div id="pane-titlebar-toolbar" data-testid="pane-titlebar-toolbar" class="agy-layout-vars flex items-center justify-end shrink-0" style="transition: opacity 80ms ease-out; padding-right: 0;">
                      <div class="flex items-center gap-1" data-agy-usage-cluster="1" style="app-region: no-drag;">
                        <button id="titlebar-more-actions" type="button" data-testid="titlebar-more-actions" aria-label="More actions" data-csg-tooltip="More actions" tabindex="0" aria-haspopup="menu" aria-expanded="false" data-no-drag="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" style="app-region: no-drag;">
                          <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${iconUse("csg-icon-71", 18, "pointer-events-none outline-none")}</span></span>
                        </button>
                        ${overviewToggleBtnHtml}
                        <button id="titlebar-edit-button" type="button" data-testid="titlebar-extension-shortcut" aria-label="Hotbox" data-csg-tooltip="Hotbox" aria-pressed="false" data-no-drag="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" style="app-region: no-drag;">
                          <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${jointIconSvg}</span></span>
                        </button>
                        <button id="agy-sidebar-usage-toggle-btn" type="button" data-testid="titlebar-usage-toggle" aria-label="Toggle Usage" data-csg-tooltip="Toggle Usage" aria-pressed="false" data-no-drag="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" style="app-region: no-drag;">
                          <span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${usageBarChartSvg}</span></span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- Single outer rounded frame (#aux-pane-split) splitting chat (#agy-home) and right side pane (#aux-side-panel-wrap) with one 1px divider -->
                  <div id="aux-pane-split" data-split-root="true" data-split-three-layer-slide="true" data-testid="aux-pane-split" class="relative flex flex-1 min-w-0 min-h-0 w-full outline-none rounded-xl overflow-hidden">

                  <!-- 7. Home / NewRun Canvas over full-viewport WebGL threads shader -->
                  <main id="agy-home" class="agy-home relative isolate flex-1 min-w-0 min-h-0 flex flex-col items-center overflow-hidden">
                    <div id="home-scroll" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4">
                      <div id="home-greeting" data-testid="home-greeting" class="flex flex-col items-center select-none">
                        <img id="home-greeting-mark" src="/brand/svg/darkmatter-logo.svg" width="112" height="112" alt="" aria-hidden="true" class="home-greeting-mark transition-all" style="display:block;" />
                        <h1 id="home-greeting-title" class="home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground">Hey Darcy, where should we pick up?</h1>
                      </div>
                    </div>

                    <div id="csg-slot-chat" class="hidden relative z-[1] w-full flex-1 min-h-0 @container/session-chat"></div>

                    <!-- 6. NewRun Composer Dock with 1:1 main.js snow + frost canvas, dynamic git branch chip, mic icon, red circular send button -->
                    <div id="csg-slot-composer" class="relative z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6">
                      <div class="csg-composer-wrap">
                        <button id="csg-composer-seasonal-hat" type="button" data-testid="holiday-hat-button" aria-label="Holiday gift" data-seasonal-hat="false" hidden class="absolute left-0 top-0 cursor-pointer select-none rounded-xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring z-[5] [&_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]"></button>
                        <div data-role="csg-composer-holiday-notice" data-testid="holiday-hat-card-wrapper" role="region" aria-label="Holiday reset gift" class="relative overflow-hidden" hidden>
                          <div data-testid="holiday-hat-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground">
                            <div data-testid="holiday-hat-title" class="text-sm font-medium text-foreground"></div>
                            <div data-testid="holiday-hat-subtitle" class="mt-0.5 text-xs text-muted-foreground"></div>
                            <button type="button" data-testid="holiday-hat-close-button" aria-label="Dismiss holiday card" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 pointer-events-none bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md ms-auto shrink-0"></button>
                            <button type="button" data-testid="holiday-hat-celebrate-button" class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 pointer-events-none bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-6 text-sm rounded-md gap-1 px-2.5"></button>
                          </div>
                        </div>
                        <div id="csg-composer-workspace-bar" data-only-destination="NewRun" class="csg-workspace-bar flex items-center gap-0.5 pl-1 pr-2 py-1 text-sm leading-5 text-muted-foreground">
                          <button id="csg-remote-switcher" type="button" data-testid="remote-host-switcher" data-location-kind="browser" data-location-label="Browser" aria-label="Select workspace target: Browser" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary py-1 text-base rounded-full gap-1 pl-2 pr-1.5 max-w-[200px] w-fit min-w-0 font-normal">
                            ${chromeProductIcon14Svg}
                            <span id="csg-remote-label" class="truncate flex-1 min-w-0">Browser</span>
                            ${iconUse("csg-icon-77", 14, "shrink-0 -ml-0.5")}
                          </button>
                          <button id="csg-jail-switcher" type="button" data-testid="jail-selector-trigger" data-jail-active="0" data-jail-name="" aria-label="Select Firejail sandbox" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary py-1 text-base rounded-full gap-1 pl-2 pr-1.5 max-w-[200px] w-fit min-w-0 font-normal">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"/></svg>
                            <span id="csg-jail-label" class="truncate flex-1 min-w-0">Jail</span>
                            ${iconUse("csg-icon-77", 14, "shrink-0 -ml-0.5")}
                          </button>
                          <button id="csg-workspace-picker" type="button" data-testid="project-selector-trigger" data-project-selection="none" aria-label="Select project" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary text-base gap-1 pl-2 pr-1.5 py-1 rounded-full max-w-[300px] w-fit min-w-0 font-normal">
                            <span data-icon="project" class="relative inline-flex shrink-0"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 w-4 h-4" data-project-icon="folder_off"><path d="M852.92-220.08L800-273V-627.69q0-5.39-3.46-8.85T787.69-640H434l-80-80l-60-60h85.54l80,80H787.69Q818-700 839-679t21,51.31v375.38q0,9.08-1.62,17.23t-5.46,15ZM825.54-49.54L695.08-180H172.31Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H180l60,60H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46H635.08L64.93-810.77l42.15-42.15L868.31-91.69L825.54-49.54ZM395.69-480ZM577-497Z"></path></svg></span>
                            <span id="csg-workspace-label" class="truncate flex-1 min-w-0">Select project</span>
                            ${iconUse("csg-icon-77", 14, "shrink-0 -ml-0.5")}
                          </button>
                          <button id="csg-branch-picker" type="button" data-testid="branch-pill-trigger" data-has-branch="0" aria-label="Select branch" aria-haspopup="menu" aria-expanded="false" hidden style="display: none;" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:!bg-transparent focus-visible:text-foreground focus-visible:bg-secondary w-fit min-w-0 h-7 px-1 gap-0.5 font-normal rounded-full text-base popover-trigger-element">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>
                            <span id="csg-branch-label" data-testid="branch-pill-label" class="select-none truncate min-w-0 max-w-40"></span>
                            ${iconUse("csg-icon-79", 14, "ml-auto shrink-0")}
                          </button>
                        </div>
                        <script>(function(){try{var p=String(localStorage.getItem("csg_active_project")||"").trim();if(p&&p!=="Select project"&&p!=="No Project"&&p!=="No project"&&p!=="none"){var wl=document.getElementById("csg-workspace-label");var wb=document.getElementById("csg-workspace-picker");if(wl)wl.textContent=p;if(wb)wb.setAttribute("aria-label","Select project, current: "+p);var b=String(localStorage.getItem("csg_active_branch")||"").trim();if(b){var bl=document.getElementById("csg-branch-label");var bb=document.getElementById("csg-branch-picker");if(bl)bl.textContent=b;if(bb){bb.hidden=false;bb.style.display="";}}}}catch(_){}})();</script>
                        <div id="csg-mobile-quick-bar" aria-label="Quick actions"><button type="button" class="csg-m-qchip" data-accent="1" data-qact="swarm">/swarm</button><button type="button" class="csg-m-qchip" data-qact="plan">/plan</button><button type="button" class="csg-m-qchip" data-qact="files">@files</button><button type="button" class="csg-m-qchip" data-qact="model">Model</button><button type="button" class="csg-m-qchip" data-qact="jail" data-jail-chip="1" hidden style="display:none;"><span data-m-qjail-label="1">JAIL: none</span></button><button type="button" class="csg-m-qchip" data-qact="target"><span data-m-qtarget-label="1">Browser</span></button><button type="button" class="csg-m-qchip" data-qact="attach">Attach</button><button type="button" class="csg-m-qchip" data-qact="voice">Voice</button></div>
                        <div id="antigravity.agentSidePanelInputBox" class="relative w-full surface-composer">
                          <div data-testid="holiday-snow-overlay" data-context-fraction="0.50" class="pointer-events-none absolute inset-0 z-[2]">
                            <canvas id="csg-snow-canvas" width="800" height="124" aria-hidden="true" style="position: absolute; left: -16px; top: -96px; width: calc(100% + 32px); height: 124px; pointer-events: none; z-index: 2;"></canvas>
                            <div data-testid="holiday-snow-ridge-hit" class="pointer-events-auto absolute left-4 right-4 h-[8px] [&_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]" style="top: var(--snow-ridge-top, -8px);"></div>
                            <button type="button" data-testid="holiday-frost-dismiss-button" aria-label="Turn off snow" style="top: var(--snow-dismiss-top, -97px); right: -12px;" class="absolute z-[3] flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm transition-[opacity,background-color] duration-150 hover:bg-secondary hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring pointer-events-auto can-hover:pointer-events-none can-hover:opacity-0"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg></button>
                          </div>
                          <div id="agent-input-box" data-testid="agent-input-box" class="flex flex-col w-full shrink-0">
                          <div data-testid="holiday-frost-overlay" aria-hidden="true" class="pointer-events-none absolute inset-0 z-[0] overflow-hidden rounded-[inherit]">
                            <canvas id="csg-frost-canvas" width="766" height="80" class="absolute left-0 top-0 block w-full h-full"></canvas>
                          </div>
                          <div id="csg-shell-prompt" role="combobox" contenteditable="true" aria-multiline="true" aria-label="Message input" data-placeholder="Ask anything, @ to mention, / for actions" data-empty="1" class="csg-composer-input no-focus-ring relative z-[1]"></div>
                          <div data-testid="input-box-bottom-toolbar" class="agy-composer-footer relative z-[1] flex w-full items-center justify-between gap-1 p-0.5 @container/input-footer">
                            <div class="flex min-w-0 flex-1 items-center gap-0">
                              <button type="button" data-testid="add-context-button" aria-label="Add Context" aria-haspopup="menu" aria-expanded="false" data-csg-tooltip="Add Context" class="inline-flex items-center justify-center w-7 h-7 p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer transition-colors">${iconUse("csg-icon-80", 16)}</button>
                              <button type="button" data-testid="model-selector-trigger" aria-haspopup="menu" aria-expanded="false" aria-label="Select model, current: Orchestrator Gemini Neon Medium" data-csg-tooltip="Select model" style="border-color: transparent;" class="flex cursor-pointer items-center h-7 pointer-coarse:h-9 gap-1 rounded-full pl-2 [&:has(>[data-icon]:first-child)]:pl-1.5 [&:has(>svg:first-child)]:pl-1.5 [&:has(>.google-symbols:first-child)]:pl-1.5 pr-1 text-sm text-secondary-foreground select-none outline-none hover:bg-secondary transition-colors min-w-0 max-w-full">
                                ${orchestratorFamilySvg}
                                <span data-testid="model-selector-trigger-label" class="min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap supports-[text-box:trim-both_cap_alphabetic]:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:my-[max(0px,calc((1lh-1cap)/2))]">Orchestrator</span>
                                <span class="opacity-70">Gemini Neon Medium</span>
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0" data-csg-model-chevron="1"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path></svg>
                              </button>
                            </div>
                            <div class="shrink-0 flex items-center gap-1.5">
                              <button type="button" data-testid="permissions-selector-trigger" aria-label="Agent permissions preset selector, current: Turbo" aria-haspopup="menu" aria-expanded="false" data-csg-tooltip="Agent permissions" style="border-color: transparent;" class="flex cursor-pointer items-center h-7 pointer-coarse:h-9 gap-1 rounded-full pl-2 [&:has(>[data-icon]:first-child)]:pl-1.5 [&:has(>svg:first-child)]:pl-1.5 [&:has(>.google-symbols:first-child)]:pl-1.5 pr-1 text-sm text-secondary-foreground select-none outline-none hover:bg-secondary transition-colors shrink-0 whitespace-nowrap @max-[400px]/input-footer:w-7 @max-[400px]/input-footer:pointer-coarse:w-9 @max-[400px]/input-footer:justify-center @max-[400px]/input-footer:!p-1.5">
                                ${iconUse("csg-icon-82", 14)}
                                <span>Turbo</span>
                                ${iconUse("csg-icon-83", 14)}
                              </button>
                              <button id="csg-shell-mic" type="button" aria-label="Voice input" data-csg-tooltip="Voice input" class="inline-flex items-center justify-center w-7 h-7 p-1.5 rounded-full text-secondary-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM480-640ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Zm58.5-361.5Q520-503 520-520V-760q0-17-11.5-28.5T480-800t-28.5,11.5T440-760v240q0,17 11.5,28.5T480-480t28.5-11.5Z"></path></svg>
                              </button>
                              <button id="csg-shell-send" type="button" data-testid="send-button" aria-label="Send message" data-csg-tooltip="Send message" data-empty="1" disabled aria-disabled="true" class="agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full transition-all duration-150 text-muted-foreground bg-secondary cursor-not-allowed">${iconUse("csg-icon-84", 16)}</button>
                            </div>
                          </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </main>

                  <!-- Aux Right Side Panel Sash + Panel inside the single outer chat frame -->
                  <div data-split-sash="true" class="flex-shrink-0 relative z-30 bg-transparent w-0 h-full"></div>
                  <div id="aux-side-panel-wrap" class="flex" style="position: relative; flex-shrink: 0; overflow: hidden; transition: width 200ms var(--ease-expo-out), height 200ms var(--ease-expo-out), visibility 200ms step-end;">
                    <div class="relative flex-1 flex min-w-0 h-full browser-hole-ancestor bg-transparent">
                      <div class="relative h-full w-full min-w-0 min-h-0 flex-1">
                        <div class="h-full w-full" data-aux-pane-open="false" data-side-panel-open="false">
                          <aside id="aux-side-panel" class="h-full w-full flex flex-col browser-hole-ancestor" data-side-panel-focus-scope="true">
                            <div id="side-panel-strip" data-side-panel-strip="true" data-active-tab-id="newTab__empty" class="agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5" style="display: none; height: 36px; padding-top: 0px; --strip-top-padding: 0px; --strip-row-height: 36px; padding-right: 8px;"><div id="side-panel-tab-strip-scroller" data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1" style="scrollbar-width: none; overscroll-behavior-y: none;"></div></div>
                            <div id="csg-slot-aux" class="flex-grow basis-0 overflow-hidden" data-side-panel-body="true"></div>
                          </aside>
                        </div>
                      </div>
                    </div>
                  </div>

                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 1. Top Browser Tab Strip placed as a sibling after #csg-viewport inside #root so it does not match #root > div:first-child height:100% or clip the WebGL backdrop inside #csg-viewport -->
    <div id="agy-browser-tabstrip" class="agy-tabstrip--top" role="tablist" aria-label="Open conversations">
      <div class="agy-tabstrip-viewport" style="display:flex;align-items:center;flex:1 1 auto;min-width:0;gap:4px;">
        <div class="agy-tabstrip-tabs">${tabsHtml}</div>
        <button id="tabstrip-new-tab" type="button" class="agy-tabstrip-new" aria-label="New tab" data-csg-tooltip="New tab">${iconUse("csg-icon-00", 14)}</button>
      </div>
      ${winControlsHtml}
    </div>
  </div>

  <!-- Overlay mount slots for peer surfaces (@ui-menus, @ui-settings) + SSH machine switcher (main.js:L29956-29957) -->
  <div id="csg-slot-menus">
    <div id="ssh-machine-switcher-menu" role="menu" aria-label="Machine switcher" hidden>
      <div id="ssh-machine-switcher-status" role="presentation" data-testid="ssh-machine-switcher-status" class="flex items-center gap-1.5 px-2 py-1 text-sm text-muted-foreground contain-inline-size">
        <span class="flex shrink-0" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path></svg></span>
        <span class="min-w-0 break-words">Connected</span>
      </div>
      <button id="ssh-machine-switcher-this-computer" type="button" role="menuitem" data-testid="ssh-machine-switcher-this-computer" class="flex items-center gap-1.5 w-full px-2 py-1 text-sm text-foreground rounded-md hover:bg-secondary cursor-pointer">
        <span class="flex shrink-0" aria-hidden="true">${chromeProductIcon14Svg}</span>
        <span class="truncate">Browser</span>
      </button>
    </div>
  </div>
  <div id="csg-slot-settings"></div>

  <!-- 1:1 holiday snow + frost engine, single @ui-accounts PFP dropdown, WASM runtime, and post-paint hydration bridge -->
  <script defer src="/ui/menus/overlay_coordinator.js"></script>
  <script defer src="/ui/chrome/status_tray_state.js"></script>
  <script defer src="holiday_snow.js"></script>
  <script type="module" defer src="/ui/hot/csg_hot_bridge.js"></script>
  <script defer src="/profile_dropdown.js"></script>
  <script defer src="/pwa/pwa_install.js"></script>
  <script type="module" defer src="csg_runtime.js"></script>
  <script type="module" defer src="/ui/settings/theme_presets.js"></script>
  <script type="module" defer src="/ui/dialogs/dialogs_registry.js"></script>
  <script type="module" defer src="shell_hydrate.js"></script>
  <script type="module" defer src="/ui/voice/nemotron_voice_agent.js"></script>
  <script type="module" defer src="/ui/vdom/csg_vdom_applier.js"></script>
  <script type="module" defer src="/ui/mobile/responsive_mobile.js"></script>
  <script type="module">
    (function () {
      let puterPromise = null;
      let duskPromise = null;
      window.csgEnsurePuter = () => {
        if (window.CSGPuterProvider) return Promise.resolve(window.CSGPuterProvider);
        if (!puterPromise) {
          puterPromise = import("/ui/providers/puter_provider.js")
            .then((m) => window.CSGPuterProvider || m?.default || m || null)
            .catch(() => { puterPromise = null; return null; });
        }
        return puterPromise;
      };
      window.csgEnsureDusk = () => {
        if (window.CSGDusk) return Promise.resolve(window.CSGDusk);
        if (!duskPromise) {
          duskPromise = import("/ui/dusk/dusk_runtime.js")
            .then((m) => window.CSGDusk || m?.CSGDusk || m?.default || m || null)
            .catch(() => { duskPromise = null; return null; });
        }
        return duskPromise;
      };
      const scheduleIdleModules = () => {
        setTimeout(() => {
          const run = () => { void window.csgEnsureDusk(); void window.csgEnsurePuter(); };
          if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 5000 });
          else setTimeout(run, 1000);
        }, 4000);
      };
      if (document.readyState === "complete") scheduleIdleModules();
      else window.addEventListener("load", scheduleIdleModules, { once: true });
      const openOnboarding = async (opts) => {
        try {
          const mod = await import("/ui/onboarding/onboarding_flow.js");
          if (mod && typeof mod.openOnboarding === "function") {
            return mod.openOnboarding(opts);
          }
          if (window.CSGOnboarding && typeof window.CSGOnboarding.open === "function") {
            return window.CSGOnboarding.open(opts);
          }
          if (mod && typeof mod.initOnboardingSurface === "function") {
            const ctrl = mod.initOnboardingSurface(opts || {});
            if (ctrl && typeof ctrl.openSurface === "function") ctrl.openSurface();
            return ctrl;
          }
        } catch (_) {}
        return null;
      };
      window.csgOpenOnboarding = openOnboarding;
      try {
        const sp = new URLSearchParams(window.location.search);
        const force = sp.get("onboarding") === "1";
        const optInFirstRun = window.__CSG_AUTO_ONBOARDING__ === true;
        if (force || optInFirstRun) {
          void openOnboarding({ force });
        }
      } catch (_) {}
    })();
  </script>
</body>
</html>
`;

const outPath = path.join(__dirname, "index.html");
fs.writeFileSync(outPath, html, "utf8");

const rawBuf = Buffer.from(html, "utf8");
const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
const brBuf = zlib.brotliCompressSync(rawBuf);
const appendBuf = fs.readFileSync(path.join(__dirname, "shell_append.css"));
const appendGz = zlib.gzipSync(appendBuf, { level: 6 });
const appendBr = zlib.brotliCompressSync(appendBuf);

console.log(JSON.stringify({
  outPath: "web/ui/shell/index.html",
  appearance: CSG_DEFAULT_APPEARANCE,
  htmlBytes: { raw: rawBuf.length, gzip: gzBuf.length, brotli: brBuf.length },
  appendCssBytes: { raw: appendBuf.length, gzip: appendGz.length, brotli: appendBr.length },
  uniqueSymbolCount,
  usesSpriteMark72: html.includes('src="/brand/svg/darkmatter-logo.svg"'),
  defersJetbox: html.includes('rel="preload" as="style"')
}, null, 2));
