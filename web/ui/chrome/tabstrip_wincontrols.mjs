/*
 * Drop-in first-byte SSR helper for the top-tabstrip hard-right window controls
 * (minimize, maximize, close) in #agy-browser-tabstrip.agy-tabstrip--top.
 *
 * Grounded verbatim in:
 *   - parity/css/stylesheets/live.css:L4669-4695 (#agy-browser-tabstrip.agy-tabstrip--top)
 *   - parity/css/stylesheets/live.css:L4787-4829 (.agy-tabstrip-wincontrols, .agy-tabstrip-winbtn)
 *   - parity/css/stylesheets/live.css:L4966-4994 (body padding-top: var(--agy-tabstrip-h))
 *   - parity/reverse/bundles/main.js:L19240-19247 (13x13 SVG glyphs & data-testids)
 *   - parity/reverse/asar/dist/customWindowControls.js:L22-26
 *
 * Imported by @ui-header and @ui-shell (web/ui/shell/build_shell.mjs) so the
 * top tab strip window controls paint on byte 1 with zero duplication and zero
 * collision with the 40px header row below (y = 36..76px).
 */

export const TABSTRIP_WIN_GLYPHS = Object.freeze({
  minimize: '<path d="M1.5 6.5h10"/>',
  maximize: '<rect x="1.5" y="1.5" width="10" height="10" rx="1.6"/>',
  restore:
    '<rect x="1.5" y="3.5" width="8" height="8" rx="1.3"/>' +
    '<path d="M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5"/>',
  close: '<path d="M2 2l9 9M11 2l-9 9"/>',
  /* Verbatim makeCloseIcon() & makePlusIcon() from antigravity-patch/live.js:L7869-7883 */
  tabClose: '<path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5"/>',
  tabPlus: '<path d="M7 2.5v9M2.5 7h9"/>',
  /* Verbatim working spinner ring from antigravity-patch/live.js:L10343-10352 */
  tabWorking:
    '<circle cx="8" cy="8" r="6" opacity="0.25" stroke-width="2"/>' +
    '<path d="M14 8a6 6 0 0 0-6-6" stroke-width="2"/>',
  /* Full-stem arrow_back and arrow_forward matching real screenshot & header_ssr.mjs:33-34 */
  arrowBack: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowForward: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  /* Verbatim Material Symbols download path from parity/reverse/bundles/main.js */
  pwaDownload:
    '<path d="M480-328.46L309.23-499.23l42.15-43.38L450-444V-780h60v336l98.61-98.61l42.15,43.38L480-328.46ZM252.31-180Q222-180 201-201t-21-51.31V-360.77h60v108.46q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-360.77h60v108.46Q780-222 759-201t-51.31,21H252.31Z"/>',
  /* Verbatim Material Symbols article/open-editor path from parity/reverse/bundles/main.js */
  openEditor:
    '<path d="M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"/>',
});

export function getOpenEditorButtonHtml() {
  return (
    '<button id="titlebar-open-editor" type="button" data-testid="open-editor-single" aria-label="Open Editor" title="Open Editor" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary">' +
    `<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none">${TABSTRIP_WIN_GLYPHS.openEditor}</svg></span></span>` +
    "</button>"
  );
}

export function getNavArrowsHtml() {
  return (
    '<button id="nav-back-button" type="button" data-testid="header-nav-back" aria-label="Back" disabled aria-disabled="true" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group bg-transparent text-muted-foreground opacity-40 cursor-default">' +
    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TABSTRIP_WIN_GLYPHS.arrowBack}</svg>` +
    "</button>" +
    '<button id="nav-forward-button" type="button" data-testid="header-nav-forward" aria-label="Forward" disabled aria-disabled="true" data-no-drag="" style="app-region: no-drag;" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group bg-transparent text-muted-foreground opacity-40 cursor-default">' +
    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TABSTRIP_WIN_GLYPHS.arrowForward}</svg>` +
    "</button>"
  );
}

export function getTabCloseButtonCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L5504-5546 */
.agy-tab-close {
  position: absolute;
  right: 3px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--agy-tabstrip-muted);
  line-height: 0;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 120ms ease, background 120ms ease;
  flex: 0 0 auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.agy-tab-close svg {
  width: 10px;
  height: 10px;
  display: block;
}
.agy-tab:hover .agy-tab-close,
.agy-tab[data-active="1"] .agy-tab-close {
  opacity: 0.85;
  pointer-events: auto;
}
.agy-tab-close:hover {
  opacity: 1 !important;
  background: color-mix(in srgb, var(--agy-tabstrip-fg) 16%, transparent);
  color: var(--agy-tabstrip-fg);
}`;
}

export function getTabCloseButtonHtml(title = "tab") {
  const safe = String(title).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" }[c]));
  return (
    `<button type="button" class="agy-tab-close" data-testid="close-tab" aria-label="Close ${safe}" title="Close tab (unpin)">` +
    `<svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.tabClose}</svg>` +
    "</button>"
  );
}

/*
 * Verbatim pinned-only .agy-tab renderer matching live.js:L10470-10500 and
 * parity/css/stylesheets/live.css:L5280-5546 (pinned-only, zero unpinned flash,
 * active state, running spinner ring, relative age, 10x10 close button).
 */
export function renderPinnedTabHtml(tab) {
  if (!tab || tab.pinned === false) return "";
  const cid = String(tab.conversation_id || tab.id || "").trim();
  const title = String(tab.title || tab.name || cid || "").trim();
  if (!cid || !title) return "";
  const esc = (v) =>
    String(v).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" }[c]));
  const isActive = Boolean(tab.active);
  const isRunning = Boolean(tab.running || tab.status === "running");
  const age = tab.age ? String(tab.age).trim() : "";
  const domId = `pinned-tab-${cid}`;
  const statusHtml = isRunning
    ? '<span class="agy-tab-status agy-tab-status--working" data-status="working" aria-label="Working">' +
      `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TABSTRIP_WIN_GLYPHS.tabWorking}</svg>` +
      "</span>"
    : age
      ? `<span class="agy-tab-age" aria-hidden="true">${esc(age)}</span>`
      : "";
  return (
    `<div id="${esc(domId)}" class="agy-tab" role="tab" tabindex="0" draggable="false"` +
    ` data-tab-id="${esc(domId)}" data-conversation-id="${esc(cid)}"` +
    ` data-active="${isActive ? "1" : "0"}" data-running="${isRunning ? "1" : "0"}"` +
    ` aria-selected="${isActive ? "true" : "false"}" title="${esc(title)}">` +
    `<span class="agy-tab-title">${esc(title)}</span>` +
    statusHtml +
    getTabCloseButtonHtml(title) +
    "</div>"
  );
}

/* Verbatim side-panel-tab-strip-scroller markup from parity/dom/live_rip/tabstrip.html */
export function getSidePanelTabScrollerHtml() {
  return '<div id="side-panel-tab-strip-scroller" data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1" style="scrollbar-width: none; overscroll-behavior-y: none;"></div>';
}

export function getTabstripWinControlsCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L4669-4829, L4966-4994 */
html[data-agy-browser-tabs="top"] body,
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] body {
  padding-top: var(--agy-tabstrip-h, 36px) !important;
  height: 100vh !important;
  max-height: 100vh !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
html[data-agy-browser-tabs="top"] #root,
html[data-agy-browser-tabs="top"] #csg-viewport,
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #root,
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #csg-viewport {
  height: calc(100dvh - var(--agy-tabstrip-h, 36px)) !important;
  max-height: calc(100dvh - var(--agy-tabstrip-h, 36px)) !important;
}
#agy-browser-tabstrip.agy-tabstrip--top {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--agy-tabstrip-h, 36px);
  z-index: 99980;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.agy-tabstrip-wincontrols {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 6px;
  padding-left: 6px;
  border-left: 1px solid var(--agy-tabstrip-border, rgba(255, 255, 255, 0.16));
  flex-shrink: 0;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.agy-tabstrip-winbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 24px;
  padding: 0;
  line-height: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--agy-tabstrip-fg, var(--agy-theme-fg, #f3f4f6));
  opacity: 0.82;
  cursor: pointer;
  -webkit-app-region: no-drag;
  app-region: no-drag;
  transition: background 120ms ease, opacity 120ms ease;
}
.agy-tabstrip-winbtn svg {
  width: 12px;
  height: 12px;
  display: block;
  flex-shrink: 0;
}
.agy-tabstrip-winbtn:hover {
  opacity: 1;
  background: var(--agy-tabstrip-surface-hover, rgba(255, 255, 255, 0.14));
}
.agy-tabstrip-winbtn--close:hover {
  opacity: 1;
  background: #e81123;
  color: #ffffff;
}
/* Verbatim from parity/css/stylesheets/live.css:L5595-5645 */
.agy-tabstrip-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
.agy-tabstrip-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  min-width: 24px;
  max-width: 24px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  color: var(--agy-tabstrip-muted, rgba(243, 244, 246, 0.76));
  cursor: pointer;
  flex: 0 0 24px;
  -webkit-app-region: no-drag;
  app-region: no-drag;
  transition: background 130ms ease, color 130ms ease, border-color 130ms ease;
}
.agy-tabstrip-action svg {
  width: 14px;
  height: 14px;
  display: block;
}
.agy-tabstrip-action:hover {
  background: var(--agy-tabstrip-surface-hover, rgba(255, 255, 255, 0.14));
  color: var(--agy-tabstrip-fg, var(--agy-theme-fg, #f3f4f6));
}`;
}

export function getTabstripInstallButtonHtml() {
  return (
    '<button type="button" id="csg-pwa-install-btn" class="agy-tabstrip-action agy-tabstrip-install-btn" data-testid="window-control-install" aria-label="Install Antigravity App" title="Install Antigravity App">' +
    `<svg aria-hidden="true" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor">${TABSTRIP_WIN_GLYPHS.pwaDownload}</svg>` +
    "</button>"
  );
}

export function getTabstripWinControlsHtml() {
  return (
    '<div class="agy-tabstrip-actions">' +
    getTabstripInstallButtonHtml() +
    '<div class="agy-tabstrip-wincontrols" data-testid="custom-window-controls" data-window-controls="">' +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--min" data-testid="window-control-minimize" aria-label="Minimize" title="Minimize">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.minimize}</svg>` +
    "</button>" +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--max" data-testid="window-control-maximize" aria-label="Maximize" title="Maximize">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.maximize}</svg>` +
    "</button>" +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--close" data-testid="window-control-close" aria-label="Close" title="Close">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.close}</svg>` +
    "</button>" +
    "</div>" +
    "</div>"
  );
}
