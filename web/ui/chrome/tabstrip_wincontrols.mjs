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
  /* Full-stem arrow_back and arrow_forward matching real screenshot & header_ssr.mjs:33-34 */
  arrowBack: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowForward: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
});

export function getNavArrowsHtml() {
  return (
    '<button id="nav-back-button" type="button" data-testid="header-nav-back" aria-label="Back" disabled aria-disabled="true" class="inline-flex items-center justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-muted-foreground opacity-40 cursor-default">' +
    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TABSTRIP_WIN_GLYPHS.arrowBack}</svg>` +
    "</button>" +
    '<button id="nav-forward-button" type="button" data-testid="header-nav-forward" aria-label="Forward" disabled aria-disabled="true" class="inline-flex items-center justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-muted-foreground opacity-40 cursor-default">' +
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
#agy-browser-tabstrip.csg-top-tabstrip,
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
}`;
}

export function getTabstripWinControlsHtml() {
  return (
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
    "</div>"
  );
}
