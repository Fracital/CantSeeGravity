/*
 * First-byte SSR fragment builder for Workbench Top Tab Strip & Header Row.
 * Consumed directly by @ui-shell (web/ui/shell/build_shell.mjs) and @web
 * so the 13-tab top pill strip and header row paint on the first byte.
 *
 * Grounded in:
 *   - parity/css/stylesheets/live.css (#agy-browser-tabstrip.agy-tabstrip--top, .agy-tab)
 *   - parity/dom/live_dom.json & parity/dom/geometry.json
 *   - parity/dom/menus/diffs/13_header_more_menu.json
 *   - parity/assets/svg_icons.json ([0], [2], [71], [72], [85], [86], [87])
 */

import { getTabstripWinControlsHtml, getOpenEditorButtonHtml } from '../chrome/tabstrip_wincontrols.mjs';
import { getJointIconSvg } from '../brand/delivery.mjs';

/* Runtime-driven tab list: zero hardcoded project or conversation tabs. */
export const HEADER_TABS = [];

const SVG_MARK = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 180 180" fill="none" aria-hidden="true"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"/></svg>';
const SVG_CHEVRON_DOWN = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const SVG_SIDEBAR_TOGGLE = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z"></path></svg>';
const SVG_BACK = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>';
const SVG_FORWARD = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
const SVG_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';
const SVG_MORE_VERT = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';
const SVG_HOTBOX_JOINT = getJointIconSvg({ size: 18 });
const SVG_HISTORY = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>';
const SVG_AUX_TOGGLE = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z"></path></svg>';
const SVG_ADD = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg>';
const SVG_CLOSE = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const SVG_WORKING = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" class="agy-tab-status agy-tab-status--working" data-status="working" aria-hidden="true"><circle cx="8" cy="8" r="6" opacity="0.25" stroke-width="2"/><path d="M14 8a6 6 0 0 0-6-6" stroke-width="2"/></svg>';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderTopTabStripHtml(tabs = HEADER_TABS) {
  const pills = tabs.map((tab) => {
    const activeAttr = tab.active ? '1' : '0';
    const runningAttr = tab.running ? '1' : '0';
    const statusHtml = tab.running
      ? SVG_WORKING
      : (tab.age ? `<span class="agy-tab-age">${escapeHtml(tab.age)}</span>` : '');
    return [
      `<div class="agy-tab" role="tab" tabindex="0" data-tab-id="${escapeHtml(tab.id)}" data-active="${activeAttr}" data-running="${runningAttr}" aria-selected="${tab.active ? 'true' : 'false'}" title="${escapeHtml(tab.title)}">`,
      `<span class="agy-tab-title">${escapeHtml(tab.shortTitle || tab.title)}</span>`,
      statusHtml,
      `<button type="button" class="agy-tab-close" data-action="close-tab" aria-label="Close ${escapeHtml(tab.title)}">${SVG_CLOSE}</button>`,
      '</div>'
    ].join('');
  }).join('');

  return [
    '<div id="agy-browser-tabstrip" class="agy-tabstrip agy-tabstrip--top" role="region" aria-label="Open conversations">',
    '  <div class="agy-tabstrip-viewport">',
    `    <div id="agy-tabstrip-tabs" class="agy-tabstrip-tabs" role="tablist">${pills}</div>`,
    `    <button type="button" class="agy-tabstrip-new" id="tabstrip-new-tab-button" data-testid="tabstrip-new-tab-button" aria-label="New Tab" title="New Tab">${SVG_ADD}</button>`,
    '  </div>',
    '  <div class="agy-tabstrip-actions">',
    `    ${getTabstripWinControlsHtml()}`,
    '  </div>',
    '</div>'
  ].join('\n');
}

export function renderHeaderRowHtml() {
  return [
    '<header class="csg-header-bar-row csg-window-drag-region" data-main-content-header="true" role="banner">',
    '  <div class="csg-top-left-cluster csg-no-drag" id="top-left-cluster">',
    '    <button type="button" class="csg-brand-dropdown-btn" data-testid="app-logo-menu-trigger" aria-label="Antigravity menu" aria-haspopup="menu" aria-expanded="false">',
    `      <span class="shrink-0 flex items-center" data-testid="sidebar-header-logo">${SVG_MARK}</span>`,
    `      <span class="csg-brand-dropdown-chevron">${SVG_CHEVRON_DOWN}</span>`,
    '    </button>',
    `    <button type="button" class="csg-icon-btn" data-testid="sidebar-toggle" aria-label="Toggle Sidebar" aria-expanded="true">${SVG_SIDEBAR_TOGGLE}</button>`,
    `    <button type="button" class="csg-icon-btn" data-testid="header-nav-back" aria-label="Back" disabled aria-disabled="true">${SVG_BACK}</button>`,
    `    <button type="button" class="csg-icon-btn" data-testid="header-nav-forward" aria-label="Forward" disabled aria-disabled="true">${SVG_FORWARD}</button>`,
    `    <button type="button" class="csg-icon-btn" data-testid="sidebar-search-button" aria-label="Search Conversations">${SVG_SEARCH}</button>`,
    '  </div>',
    '  <div id="titlebar-service-announcement-slot" class="flex-1 min-w-0 py-0.5" data-testid="titlebar-service-announcement-slot"></div>',
    '  <div class="agy-layout-vars flex items-center justify-end shrink-0" data-testid="pane-titlebar-toolbar">',
    '    <div class="flex items-center gap-1" style="app-region: no-drag;">',
    `      <button type="button" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" data-testid="titlebar-more-actions" aria-label="More actions" aria-haspopup="menu" aria-expanded="false" style="app-region: no-drag;">${SVG_MORE_VERT}</button>`,
    `      ${getOpenEditorButtonHtml()}`,
    `      <button type="button" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" data-testid="titlebar-extension-shortcut" aria-label="Hotbox" title="Hotbox" style="app-region: no-drag;">${SVG_HOTBOX_JOINT}</button>`,
    `      <button type="button" class="csg-icon-btn" data-testid="header-history-button" aria-label="History" title="History">${SVG_HISTORY}</button>`,
    `      <button type="button" class="csg-icon-btn" data-testid="toggle-aux-sidebar" aria-label="Toggle Side Panel" aria-expanded="false">${SVG_AUX_TOGGLE}</button>`,
    '    </div>',
    '  </div>',
    '  <div id="side-panel-strip" data-side-panel-strip="true" class="agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5" style="position:fixed;left:100%;top:0;width:var(--aux-pane-width, 0px);height:40px;"><div id="side-panel-tab-strip-scroller" data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1"></div></div>',
    '</header>'
  ].join('\n');
}

export function getHeaderSsrBundle(tabs = HEADER_TABS) {
  return {
    htmlAttrs: 'data-agy-tabbar-enabled="1" data-agy-tabbar-pos="top" data-agy-sidebar-visible="1"',
    topTabStripHtml: renderTopTabStripHtml(tabs),
    headerRowHtml: renderHeaderRowHtml(),
    cssPath: 'web/ui/header/header_append.css',
    tabsCount: tabs.length
  };
}
