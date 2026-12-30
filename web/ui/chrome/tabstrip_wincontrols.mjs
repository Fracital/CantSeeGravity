/*
 * Drop-in first-byte SSR helper for the top-tabstrip hard-right window controls
 * (minimize, maximize, close) in #agy-browser-tabstrip.agy-tabstrip--top.
 *
 * Grounded verbatim in:
 *   - parity/css/stylesheets/live.css:L4669-4713 (#agy-browser-tabstrip.agy-tabstrip--top)
 *   - parity/css/stylesheets/live.css:L4787-4828 (.agy-tabstrip-wincontrols, .agy-tabstrip-winbtn)
 *   - parity/css/stylesheets/live.css:L4966-4996 (body padding-top: var(--agy-tabstrip-h))
 *   - parity/css/stylesheets/live.css:L5504-5645 (.agy-tab-close, .agy-tabstrip-actions, .agy-tabstrip-action)
 *   - parity/reverse/bundles/main.js:L4010 (HYa ArrowBackIcon, JYa ArrowForwardIcon)
 *   - parity/reverse/bundles/main.js:L6270-6275 (WI/VI Button), L16260 (HZ), L21973 (aqe), L22075-22077 (xre/yre)
 *   - parity/dom/live_rip/tabstrip.html (side-panel-tab-strip-scroller)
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
  /* Verbatim Material Symbols HYa ArrowBackIcon & JYa ArrowForwardIcon from parity/reverse/bundles/main.js:L4010 */
  arrowBack: '<path d="M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"/>',
  arrowForward: '<path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"/>',
  /* Material Symbols download arrow (24px grid, 0 -960 960 960) */
  download: '<path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/>',
});

export function getOpenEditorButtonHtml() {
  return '<button type="button" data-testid="open-editor-single" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 text-base rounded-md gap-1.5 px-2 whitespace-nowrap !text-compact !font-normal text-secondary-foreground">Open Editor</button>';
}

export function getNavArrowsHtml() {
  const btnClass =
    "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:cursor-default justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary";
  return (
    '<div class="flex items-center gap-1">' +
    `<button type="button" data-testid="header-nav-back" disabled aria-disabled="true" aria-label="Back" data-csg-tooltip="Back" style="-webkit-app-region: no-drag;" class="${btnClass}">` +
    `<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none">${TABSTRIP_WIN_GLYPHS.arrowBack}</svg></span></span>` +
    "</button>" +
    `<button type="button" data-testid="header-nav-forward" disabled aria-disabled="true" aria-label="Forward" data-csg-tooltip="Forward" style="-webkit-app-region: no-drag;" class="${btnClass}">` +
    `<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none">${TABSTRIP_WIN_GLYPHS.arrowForward}</svg></span></span>` +
    "</button>" +
    "</div>"
  );
}

export function getTabCloseButtonCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L5504-5543 */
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
  return '<div data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1" style="scrollbar-width: none; overscroll-behavior-y: none;"></div>';
}

export function getTabstripWinControlsCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L4669-4713, L4787-4828, L4967-4996, L5593-5645 */
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] body {
  padding-top: 0 !important;
  height: 100% !important;
  max-height: 100% !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #root {
  padding-top: var(--agy-tabstrip-h) !important;
  height: 100% !important;
  max-height: 100% !important;
  min-height: 0 !important;
  box-sizing: border-box !important;
}
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #root > div:first-child,
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #root > div[class*="h-[100dvh]"],
html[data-agy-tabbar-enabled="1"][data-agy-tabbar-pos="top"] #root > div[class*="h-screen"] {
  height: 100% !important;
  max-height: 100% !important;
  min-height: 0 !important;
}
#agy-browser-tabstrip {
  position: fixed;
  z-index: 99980;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px 5px 10px;
  box-sizing: border-box;
  background: var(--agy-tabstrip-bg);
  color: var(--agy-tabstrip-fg);
  border: 0 solid var(--agy-tabstrip-border);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  font-family: "Google Sans", "Inter", system-ui, -apple-system, sans-serif;
  user-select: none;
}
#agy-browser-tabstrip.agy-tabstrip--top {
  top: 0;
  left: 0;
  right: 0;
  height: var(--agy-tabstrip-h);
  border-bottom-width: 1px;
  flex-direction: row;
  -webkit-app-region: drag;
}
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-viewport,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-tabs,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-pinned,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab-group,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab-group-members,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab *,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab-group-pill,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-action,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-actions,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-scroll-btn,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-new,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-profile,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-profile *,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tabstrip-winbtn,
#agy-browser-tabstrip.agy-tabstrip--top .agy-tab-close {
  -webkit-app-region: no-drag;
}
.agy-tabstrip-wincontrols {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 6px;
  padding-left: 6px;
  border-left: 1px solid var(--agy-tabstrip-border);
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
  color: var(--agy-tabstrip-fg);
  opacity: 0.82;
  cursor: pointer;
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
  background: var(--agy-tabstrip-surface-hover);
}
.agy-tabstrip-winbtn--close:hover {
  background: #e81123;
  color: #ffffff;
}
.agy-tabstrip-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding-left: 8px;
  border-left: 0;
}
.agy-tabstrip-actions:empty {
  display: none;
}
.agy-tabstrip-actions:has(> .agy-tabstrip-wincontrols:first-child),
html[data-agy-sidebar-visible="1"] .agy-tabstrip-actions:not(:has(> .agy-tabstrip-action)) {
  border-left: 0;
  padding-left: 0;
}
.agy-tabstrip-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  border-radius: 9999px;
  background: transparent;
  color: var(--secondary-foreground, var(--agy-tabstrip-muted));
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.agy-tabstrip-action svg {
  width: 16px;
  height: 16px;
}
.agy-tabstrip-action:hover {
  background: var(--agy-tabstrip-surface-hover);
  color: var(--agy-tabstrip-fg);
}`;
}

export function getTabstripWinControlsHtml() {
  return (
    '<div class="agy-tabstrip-actions">' +
    '<button id="tabstrip-downloads-btn" type="button" class="agy-tabstrip-action" data-testid="tabstrip-downloads-button" aria-label="Downloads" aria-haspopup="menu" aria-expanded="false" data-csg-tooltip="Downloads">' +
    `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor">${TABSTRIP_WIN_GLYPHS.download}</svg>` +
    "</button>" +
    '<div class="agy-tabstrip-wincontrols" data-window-controls="">' +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--min" data-testid="window-control-minimize" aria-label="Minimize" data-csg-tooltip="Minimize">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.minimize}</svg>` +
    "</button>" +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--max" data-testid="window-control-maximize" aria-label="Maximize" data-csg-tooltip="Maximize">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.maximize}</svg>` +
    "</button>" +
    '<button type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--close" data-testid="window-control-close" aria-label="Close" data-csg-tooltip="Close">' +
    `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${TABSTRIP_WIN_GLYPHS.close}</svg>` +
    "</button>" +
    "</div>" +
    "</div>"
  );
}
