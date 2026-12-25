/*
 * Drop-in application-level menu, tray menu, logo chevron menu, and top-level
 * title menu bar helper. Mirrors src/uikit/ports/ctx-app/csg_uikit_ctx_app.c 1:1.
 *
 * Reference sources:
 * - parity/reverse/asar/dist/menu.js
 * - parity/reverse/asar/dist/tray.js
 * - parity/reverse/asar/dist/main.js
 * - parity/reverse/asar/dist/updater.js
 * - parity/reverse/asar/dist/debugConsole.js
 * - parity/reverse/asar/dist/hubZoom.js
 * - parity/reverse/asar/dist/customPatches.js
 * - parity/reverse/asar/dist/computer/desktopTrayController.js
 * - parity/reverse/bundles/main.js (EIe logo chevron menu, Che title menu bar)
 * - parity/dom/menus/diffs/13_header_more_menu.json
 */

export const CTX_APP_ABI_VERSION = 1;
export const CTX_APP_SURFACE_ID = 12;
export const CTX_APP_EVENT_MIN = 2300;
export const CTX_APP_EVENT_MAX = 2399;
export const CTX_APP_Z_INDEX = 2147482000;

export const CTX_APP_CLS_OVERLAY =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] flex flex-col p-1 gap-px";

export const CTX_APP_CLS_ITEM =
  "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer " +
  "outline-none flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground";

export const CTX_APP_CLS_SEP = "h-px my-1 bg-border";
export const CTX_APP_CLS_HDR = "px-2 py-1 text-xs text-muted-foreground select-none";

export const CTX_APP_TOKENS = Object.freeze([
  Object.freeze({ cssVar: "--background", value: "#070708" }),
  Object.freeze({ cssVar: "--foreground", value: "#FFFFFF" }),
  Object.freeze({ cssVar: "--secondary-foreground", value: "#BCBDC6" }),
  Object.freeze({ cssVar: "--muted-foreground", value: "#87888F" }),
  Object.freeze({ cssVar: "--card", value: "#131317" }),
  Object.freeze({ cssVar: "--card-border", value: "rgb(255 255 255 / 0.08)" }),
  Object.freeze({ cssVar: "--border", value: "rgb(255 255 255 / 0.06)" }),
  Object.freeze({ cssVar: "--glass-border", value: "rgb(255 255 255 / 0.085)" }),
  Object.freeze({ cssVar: "--muted", value: "rgb(255 255 255 / 0.042)" }),
  Object.freeze({ cssVar: "--sidebar-muted", value: "rgb(255 255 255 / 0.048)" }),
  Object.freeze({ cssVar: "--focus-ring-color", value: "rgb(0 0 0 / 0.10)" }),
  Object.freeze({ cssVar: "--focus-ring-offset-color", value: "rgb(0 0 0 / 0.20)" }),
  Object.freeze({ cssVar: "--font-sans", value: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' }),
  Object.freeze({ cssVar: "--font-weight-normal", value: "400" }),
  Object.freeze({ cssVar: "--font-weight-medium", value: "500" }),
  Object.freeze({ cssVar: "--font-weight-semibold", value: "600" }),
  Object.freeze({ cssVar: "--nux-overlay-inset", value: "5px" }),
  Object.freeze({ cssVar: "--nux-radius-md", value: "12px" })
]);

export const CTX_APP_ICONS = Object.freeze({
  brand: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2L4 20l8-5 8 5L12 2z"/></svg>',
  folder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg>',
  folder_plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M12 11v6M9 14h6"/></svg>',
  plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  slash_square: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M15 8l-6 8"/></svg>',
  zoom_in: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/></svg>',
  zoom_out: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/></svg>',
  zoom_reset: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M9 11h4"/></svg>',
  refresh: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></svg>',
  info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
  window_new: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M12 12v5M9.5 14.5h5"/></svg>',
  window_focus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/></svg>',
  terminal: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 17l6-5-6-5M12 19h8"/></svg>',
  home: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/></svg>',
  close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  power: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3v9M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>',
  undo: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
  redo: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
  cut: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  paste: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  select_all: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2"/></svg>',
  code: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/></svg>',
  minimize: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14"/></svg>',
  maximize: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
  globe: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  stop: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  plugins: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2v4M7 6h10v5a5 5 0 0 1-10 0V6zM12 16v6"/></svg>',
  chevron_right: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
});

export const CTX_APP_MENUS = Object.freeze([
  Object.freeze({
    id: "app_logo_menu",
    title: "Application Menu",
    role: "menu",
    anchorDomId: "app-logo-menu-trigger",
    panelDomId: "app-logo-menu",
    refSource: "parity/reverse/bundles/main.js:23555",
    rootNodeId: 5001,
    triggerEventId: 2300,
    triggerRect: Object.freeze({ x: 8, y: 42, w: 44, h: 28 }),
    panelRect: Object.freeze({ x: 8, y: 70, w: 192, h: 122 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_file", label: "File", accelerator: "", iconId: "folder", role: "menuitem", submenuId: "app_logo_file_submenu", channel: "menu:open-submenu", payload: "app_logo_file_submenu", refSource: "parity/reverse/bundles/main.js:23557", nodeId: 5002, eventId: 2301, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 12, y: 74, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom", label: "Zoom", accelerator: "", iconId: "zoom_in", role: "menuitem", submenuId: "app_logo_zoom_submenu", channel: "menu:open-submenu", payload: "app_logo_zoom_submenu", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5003, eventId: 2302, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 12, y: 102, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5004, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 12, y: 132, w: 180, h: 1 }) }),
      Object.freeze({ id: "logo_version", label: "Version 1.24.0", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5005, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 12, y: 136, w: 180, h: 22 }) }),
      Object.freeze({ id: "logo_check_updates", label: "Check for Updates", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:check-for-updates", payload: "manual=true", refSource: "parity/reverse/bundles/main.js:23560", nodeId: 5006, eventId: 2303, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 12, y: 159, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_logo_file_submenu",
    title: "File",
    role: "menu",
    anchorDomId: "app-logo-menu-file-trigger",
    panelDomId: "app-logo-menu-file-submenu",
    refSource: "parity/reverse/bundles/main.js:23557",
    rootNodeId: 5007,
    triggerEventId: 2301,
    triggerRect: Object.freeze({ x: 12, y: 74, w: 180, h: 27 }),
    panelRect: Object.freeze({ x: 192, y: 70, w: 248, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_file_new_convo", label: "New Conversation", accelerator: "CmdOrCtrl+N", iconId: "plus", role: "menuitem", submenuId: "", channel: "command:openNewConversation", payload: "", refSource: "parity/reverse/bundles/main.js:23557", nodeId: 5008, eventId: 2304, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 196, y: 74, w: 240, h: 27 }) }),
      Object.freeze({ id: "logo_file_create_project", label: "Create Project", accelerator: "", iconId: "folder_plus", role: "menuitem", submenuId: "", channel: "dialog:open-workspace", payload: "create=true", refSource: "parity/reverse/bundles/main.js:23558", nodeId: 5009, eventId: 2305, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 102, w: 240, h: 27 }) }),
      Object.freeze({ id: "logo_file_cmd_palette", label: "Open Command Palette", accelerator: "CmdOrCtrl+Shift+P", iconId: "slash_square", role: "menuitem", submenuId: "", channel: "command:openCommandPaletteWithPrefix", payload: "", refSource: "parity/reverse/bundles/main.js:23558", nodeId: 5010, eventId: 2306, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 196, y: 130, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_logo_zoom_submenu",
    title: "Zoom",
    role: "menu",
    anchorDomId: "app-logo-menu-zoom-trigger",
    panelDomId: "app-logo-menu-zoom-submenu",
    refSource: "parity/reverse/bundles/main.js:23559",
    rootNodeId: 5011,
    triggerEventId: 2302,
    triggerRect: Object.freeze({ x: 12, y: 102, w: 180, h: 27 }),
    panelRect: Object.freeze({ x: 192, y: 98, w: 188, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_zoom_in", label: "Zoom In", accelerator: "CmdOrCtrl+Plus", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5012, eventId: 2307, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 102, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom_out", label: "Zoom Out", accelerator: "CmdOrCtrl+-", iconId: "zoom_out", role: "menuitem", submenuId: "", channel: "window:zoom-out", payload: "step=-0.5", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5013, eventId: 2308, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 130, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom_reset", label: "Reset Zoom", accelerator: "CmdOrCtrl+0", iconId: "zoom_reset", role: "menuitem", submenuId: "", channel: "window:reset-zoom", payload: "level=0", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5014, eventId: 2309, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 158, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "title_menu_bar",
    title: "Title Menu Bar",
    role: "menubar",
    anchorDomId: "title-menu-bar",
    panelDomId: "title-menu-bar",
    refSource: "parity/reverse/bundles/main.js:21165",
    rootNodeId: 5015,
    triggerEventId: 2360,
    triggerRect: Object.freeze({ x: 0, y: 0, w: 300, h: 36 }),
    panelRect: Object.freeze({ x: 0, y: 0, w: 300, h: 36 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "tmb_app", label: "Antigravity", accelerator: "", iconId: "brand", role: "menuitem", submenuId: "app_menu_antigravity", channel: "menu:open-submenu", payload: "app_menu_antigravity", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5016, eventId: 2310, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 11, y: 4, w: 84, h: 28 }) }),
      Object.freeze({ id: "tmb_workspace", label: "Workspace", accelerator: "", iconId: "folder", role: "menuitem", submenuId: "app_menu_workspace", channel: "menu:open-submenu", payload: "app_menu_workspace", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5017, eventId: 2311, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 97, y: 4, w: 78, h: 28 }) }),
      Object.freeze({ id: "tmb_view", label: "View", accelerator: "", iconId: "zoom_in", role: "menuitem", submenuId: "app_menu_view", channel: "menu:open-submenu", payload: "app_menu_view", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5018, eventId: 2312, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 177, y: 4, w: 48, h: 28 }) }),
      Object.freeze({ id: "tmb_window", label: "Window", accelerator: "", iconId: "window_new", role: "menuitem", submenuId: "app_menu_window_help", channel: "menu:open-submenu", payload: "app_menu_window_help", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5019, eventId: 2313, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 227, y: 4, w: 64, h: 28 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_antigravity",
    title: "Antigravity",
    role: "menu",
    anchorDomId: "tmb-app-trigger",
    panelDomId: "app-menu-antigravity",
    refSource: "parity/reverse/bundles/main.js:21167",
    rootNodeId: 5020,
    triggerEventId: 2310,
    triggerRect: Object.freeze({ x: 11, y: 4, w: 84, h: 28 }),
    panelRect: Object.freeze({ x: 11, y: 32, w: 208, h: 150 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "ag_version", label: "Version 1.24.0", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:21167", nodeId: 5021, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 11, y: 36, w: 200, h: 22 }) }),
      Object.freeze({ id: "ag_check_updates", label: "Check for Updates", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:check-for-updates", payload: "manual=true", refSource: "parity/reverse/asar/dist/menu.js:278", nodeId: 5022, eventId: 2314, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 59, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_restart_update", label: "Restart to Update", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:quit-and-install", payload: "", refSource: "parity/reverse/asar/dist/updater.js:61", nodeId: 5023, eventId: 2315, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 87, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_relaunch", label: "Relaunch", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "app:relaunch", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:631", nodeId: 5024, eventId: 2316, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 115, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:285", nodeId: 5025, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 11, y: 145, w: 200, h: 1 }) }),
      Object.freeze({ id: "ag_quit", label: "Quit Antigravity", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/keybindings.js:18", nodeId: 5026, eventId: 2317, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 149, w: 200, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_workspace",
    title: "Workspace",
    role: "menu",
    anchorDomId: "tmb-workspace-trigger",
    panelDomId: "app-menu-workspace",
    refSource: "parity/reverse/bundles/main.js:21168",
    rootNodeId: 5027,
    triggerEventId: 2311,
    triggerRect: Object.freeze({ x: 97, y: 4, w: 78, h: 28 }),
    panelRect: Object.freeze({ x: 97, y: 32, w: 248, h: 150 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "ws_new_convo", label: "New Conversation", accelerator: "CmdOrCtrl+N", iconId: "plus", role: "menuitem", submenuId: "", channel: "command:openNewConversation", payload: "", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5028, eventId: 2318, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 36, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_create_project", label: "Create Project", accelerator: "", iconId: "folder_plus", role: "menuitem", submenuId: "", channel: "dialog:open-workspace", payload: "create=true", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5029, eventId: 2319, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 97, y: 64, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_stop_ssh", label: "Stop SSH Server...", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "command:sshRemote.stopServer", payload: "", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5030, eventId: 2320, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 92, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_switch_local", label: "Switch to This Computer", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "command:sshRemote.switchToThisComputer", payload: "", refSource: "parity/reverse/bundles/main.js:21169", nodeId: 5031, eventId: 2321, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 120, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_cmd_palette", label: "Command Palette", accelerator: "CmdOrCtrl+Shift+P", iconId: "slash_square", role: "menuitem", submenuId: "", channel: "command:openCommandPaletteWithPrefix", payload: "", refSource: "parity/reverse/bundles/main.js:21169", nodeId: 5032, eventId: 2322, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 148, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_file",
    title: "File",
    role: "menu",
    anchorDomId: "app-menu-file-trigger",
    panelDomId: "app-menu-file",
    refSource: "parity/reverse/asar/dist/menu.js:256",
    rootNodeId: 5033,
    triggerEventId: 2361,
    triggerRect: Object.freeze({ x: 11, y: 4, w: 50, h: 28 }),
    panelRect: Object.freeze({ x: 11, y: 32, w: 228, h: 156 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "file_new_window", label: "New Window", accelerator: "CmdOrCtrl+Shift+N", iconId: "window_new", role: "menuitem", submenuId: "", channel: "window:new", payload: "cascade=true", refSource: "parity/reverse/asar/dist/menu.js:261", nodeId: 5034, eventId: 2323, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 36, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_connect_wsl", label: "Connect to WSL", accelerator: "", iconId: "terminal", role: "menuitem", submenuId: "app_menu_wsl_submenu", channel: "menu:open-submenu", payload: "app_menu_wsl_submenu", refSource: "parity/reverse/asar/dist/menu.js:338", nodeId: 5035, eventId: 2324, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 11, y: 64, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_reopen_locally", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/menu.js:345", nodeId: 5036, eventId: 2325, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 92, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:354", nodeId: 5037, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 11, y: 122, w: 220, h: 1 }) }),
      Object.freeze({ id: "file_close_window", label: "Close Window", accelerator: "CmdOrCtrl+W", iconId: "close", role: "menuitem", submenuId: "", channel: "window:close", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:514", nodeId: 5038, eventId: 2326, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 126, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_quit", label: "Quit", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/keybindings.js:18", nodeId: 5039, eventId: 2327, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 154, w: 220, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_edit",
    title: "Edit",
    role: "menu",
    anchorDomId: "app-menu-edit-trigger",
    panelDomId: "app-menu-edit",
    refSource: "parity/reverse/asar/dist/menu.js:144",
    rootNodeId: 5040,
    triggerEventId: 2362,
    triggerRect: Object.freeze({ x: 65, y: 4, w: 50, h: 28 }),
    panelRect: Object.freeze({ x: 65, y: 32, w: 228, h: 246 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "edit_undo", label: "Undo", accelerator: "CmdOrCtrl+Z", iconId: "undo", role: "menuitem", submenuId: "", channel: "page:undo", payload: "", refSource: "parity/reverse/asar/dist/menu.js:85", nodeId: 5041, eventId: 2328, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 36, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_redo", label: "Redo", accelerator: "CmdOrCtrl+Shift+Z", iconId: "redo", role: "menuitem", submenuId: "", channel: "page:redo", payload: "", refSource: "parity/reverse/asar/dist/menu.js:86", nodeId: 5042, eventId: 2329, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 64, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:87", nodeId: 5043, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 65, y: 94, w: 220, h: 1 }) }),
      Object.freeze({ id: "edit_cut", label: "Cut", accelerator: "CmdOrCtrl+X", iconId: "cut", role: "menuitem", submenuId: "", channel: "page:cut", payload: "", refSource: "parity/reverse/asar/dist/menu.js:87", nodeId: 5044, eventId: 2330, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 98, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_copy", label: "Copy", accelerator: "CmdOrCtrl+C", iconId: "copy", role: "menuitem", submenuId: "", channel: "page:copy", payload: "", refSource: "parity/reverse/asar/dist/menu.js:88", nodeId: 5045, eventId: 2331, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 126, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_paste", label: "Paste", accelerator: "CmdOrCtrl+V", iconId: "paste", role: "menuitem", submenuId: "", channel: "page:paste", payload: "", refSource: "parity/reverse/asar/dist/menu.js:89", nodeId: 5046, eventId: 2332, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 154, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_paste_match", label: "Paste and Match Style", accelerator: "CmdOrCtrl+Shift+V", iconId: "paste", role: "menuitem", submenuId: "", channel: "page:pasteAndMatchStyle", payload: "", refSource: "parity/reverse/asar/dist/menu.js:90", nodeId: 5047, eventId: 2333, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 182, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_delete", label: "Delete", accelerator: "", iconId: "trash", role: "menuitem", submenuId: "", channel: "page:delete", payload: "", refSource: "parity/reverse/asar/dist/menu.js:91", nodeId: 5048, eventId: 2334, kind: "action", dispatchKind: "page", destructive: true, rect: Object.freeze({ x: 65, y: 210, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_sep_2", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:92", nodeId: 5049, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 65, y: 240, w: 220, h: 1 }) }),
      Object.freeze({ id: "edit_select_all", label: "Select All", accelerator: "CmdOrCtrl+A", iconId: "select_all", role: "menuitem", submenuId: "", channel: "page:selectAll", payload: "", refSource: "parity/reverse/asar/dist/menu.js:92", nodeId: 5050, eventId: 2335, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 244, w: 220, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_view",
    title: "View",
    role: "menu",
    anchorDomId: "tmb-view-trigger",
    panelDomId: "app-menu-view",
    refSource: "parity/reverse/asar/dist/menu.js:161",
    rootNodeId: 5051,
    triggerEventId: 2312,
    triggerRect: Object.freeze({ x: 177, y: 4, w: 48, h: 28 }),
    panelRect: Object.freeze({ x: 177, y: 32, w: 238, h: 220 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "view_reload", label: "Reload", accelerator: "CmdOrCtrl+R", iconId: "refresh", role: "menuitem", submenuId: "", channel: "page:reload", payload: "", refSource: "parity/reverse/asar/dist/menu.js:93", nodeId: 5052, eventId: 2336, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 177, y: 36, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_force_reload", label: "Force Reload", accelerator: "CmdOrCtrl+Shift+R", iconId: "refresh", role: "menuitem", submenuId: "", channel: "page:reloadIgnoringCache", payload: "", refSource: "parity/reverse/asar/dist/menu.js:94", nodeId: 5053, eventId: 2337, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 177, y: 64, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_toggle_devtools", label: "Toggle Developer Tools", accelerator: "Ctrl+Shift+I", iconId: "code", role: "menuitem", submenuId: "", channel: "window:toggle-devtools", payload: "", refSource: "parity/reverse/asar/dist/menu.js:68", nodeId: 5054, eventId: 2338, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 92, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:186", nodeId: 5055, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 177, y: 122, w: 230, h: 1 }) }),
      Object.freeze({ id: "hub-reset-zoom", label: "Actual Size", accelerator: "CmdOrCtrl+0", iconId: "zoom_reset", role: "menuitem", submenuId: "", channel: "window:reset-zoom", payload: "level=0", refSource: "parity/reverse/asar/dist/menu.js:187", nodeId: 5056, eventId: 2339, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 126, w: 230, h: 27 }) }),
      Object.freeze({ id: "hub-zoom-in", label: "Zoom In", accelerator: "CmdOrCtrl+Plus", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/asar/dist/menu.js:198", nodeId: 5057, eventId: 2340, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 154, w: 230, h: 27 }) }),
      Object.freeze({ id: "hub-zoom-in-equal", label: "Zoom In", accelerator: "CmdOrCtrl+=", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/asar/dist/menu.js:209", nodeId: 5058, eventId: 2341, kind: "action", dispatchKind: "ipc", hiddenAccel: true, rect: Object.freeze({ x: 177, y: 154, w: 0, h: 0 }) }),
      Object.freeze({ id: "hub-zoom-out", label: "Zoom Out", accelerator: "CmdOrCtrl+-", iconId: "zoom_out", role: "menuitem", submenuId: "", channel: "window:zoom-out", payload: "step=-0.5", refSource: "parity/reverse/asar/dist/menu.js:221", nodeId: 5059, eventId: 2342, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 182, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_sep_2", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:239", nodeId: 5060, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 177, y: 212, w: 230, h: 1 }) }),
      Object.freeze({ id: "view_toggle_fullscreen", label: "Toggle Full Screen", accelerator: "F11", iconId: "maximize", role: "menuitem", submenuId: "", channel: "window:toggle-fullscreen", payload: "", refSource: "parity/reverse/asar/dist/customWindowControls.js:107", nodeId: 5061, eventId: 2343, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 216, w: 230, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_window_help",
    title: "Window",
    role: "menu",
    anchorDomId: "tmb-window-trigger",
    panelDomId: "app-menu-window-help",
    refSource: "parity/reverse/asar/dist/menu.js:290",
    rootNodeId: 5062,
    triggerEventId: 2313,
    triggerRect: Object.freeze({ x: 227, y: 4, w: 64, h: 28 }),
    panelRect: Object.freeze({ x: 227, y: 32, w: 208, h: 156 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "win_minimize", label: "Minimize", accelerator: "CmdOrCtrl+M", iconId: "minimize", role: "menuitem", submenuId: "", channel: "window:minimize", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:492", nodeId: 5063, eventId: 2344, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 36, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_maximize", label: "Maximize", accelerator: "", iconId: "maximize", role: "menuitem", submenuId: "", channel: "window:maximize", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:498", nodeId: 5064, eventId: 2345, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 64, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_close", label: "Close", accelerator: "CmdOrCtrl+W", iconId: "close", role: "menuitem", submenuId: "", channel: "window:close", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:514", nodeId: 5065, eventId: 2346, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 92, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:290", nodeId: 5066, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 227, y: 122, w: 200, h: 1 }) }),
      Object.freeze({ id: "help_docs", label: "Docs", accelerator: "", iconId: "globe", role: "menuitem", submenuId: "", channel: "shell:open-external", payload: "https://antigravity.google/docs", refSource: "parity/reverse/asar/dist/menu.js:291", nodeId: 5067, eventId: 2347, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 126, w: 200, h: 27 }) }),
      Object.freeze({ id: "dock_new_window", label: "Dock: New Window", accelerator: "", iconId: "window_new", role: "menuitem", submenuId: "", channel: "window:new", payload: "cascade=true", refSource: "parity/reverse/asar/dist/main.js:797", nodeId: 5068, eventId: 2348, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 154, w: 200, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "tray_menu",
    title: "System Tray",
    role: "menu",
    anchorDomId: "csg-tray-trigger",
    panelDomId: "csg-tray-menu",
    refSource: "parity/reverse/asar/dist/tray.js:78",
    rootNodeId: 5069,
    triggerEventId: 2363,
    triggerRect: Object.freeze({ x: 1790, y: 4, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 1576, y: 36, w: 248, h: 240 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "computer-stop-all", label: "Stop all desktop agents", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "computer:stop-all", payload: "reason=tray", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:141", nodeId: 5070, eventId: 2349, kind: "action", dispatchKind: "ipc", destructive: true, rect: Object.freeze({ x: 1580, y: 40, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_review_in_hub", label: "Review in Hub", accelerator: "", iconId: "window_focus", role: "menuitem", submenuId: "", channel: "computer:review-in-hub", payload: "", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:126", nodeId: 5071, eventId: 2350, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 68, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_deny_stop", label: "Deny & Stop", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "computer:stop-agent", payload: "", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:129", nodeId: 5072, eventId: 2351, kind: "action", dispatchKind: "ipc", destructive: true, rect: Object.freeze({ x: 1580, y: 96, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_sep_computer", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/tray.js:162", nodeId: 5073, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 1580, y: 126, w: 240, h: 1 }) }),
      Object.freeze({ id: "running-agents", label: "No agents running", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/main.js:825", nodeId: 5074, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 1580, y: 130, w: 240, h: 22 }) }),
      Object.freeze({ id: "tray_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/main.js:829", nodeId: 5075, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 1580, y: 155, w: 240, h: 1 }) }),
      Object.freeze({ id: "tray_connect_wsl", label: "Connect to WSL", accelerator: "", iconId: "terminal", role: "menuitem", submenuId: "app_menu_wsl_submenu", channel: "menu:open-submenu", payload: "app_menu_wsl_submenu", refSource: "parity/reverse/asar/dist/main.js:850", nodeId: 5076, eventId: 2352, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 1580, y: 159, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_reopen_locally", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/main.js:853", nodeId: 5077, eventId: 2353, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 187, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_toggle_app", label: "Toggle Antigravity", accelerator: "", iconId: "window_focus", role: "menuitem", submenuId: "", channel: "tray:toggle-window", payload: "", refSource: "parity/reverse/asar/dist/main.js:831", nodeId: 5078, eventId: 2354, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 215, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_quit", label: "Quit", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/main.js:835", nodeId: 5079, eventId: 2355, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 243, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_wsl_submenu",
    title: "Connect to WSL",
    role: "menu",
    anchorDomId: "file-connect-wsl-trigger",
    panelDomId: "app-menu-wsl-submenu",
    refSource: "parity/reverse/asar/dist/menu.js:318",
    rootNodeId: 5080,
    triggerEventId: 2324,
    triggerRect: Object.freeze({ x: 11, y: 64, w: 220, h: 27 }),
    panelRect: Object.freeze({ x: 231, y: 60, w: 188, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "wsl_distro_ubuntu", label: "Ubuntu", accelerator: "", iconId: "terminal", role: "menuitemcheckbox", submenuId: "", channel: "wsl:relaunch-distro", payload: "Ubuntu", refSource: "parity/reverse/asar/dist/menu.js:332", nodeId: 5081, eventId: 2356, kind: "checkbox", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 64, w: 180, h: 27 }) }),
      Object.freeze({ id: "wsl_distro_debian", label: "Debian", accelerator: "", iconId: "terminal", role: "menuitemcheckbox", submenuId: "", channel: "wsl:relaunch-distro", payload: "Debian", refSource: "parity/reverse/asar/dist/menu.js:332", nodeId: 5082, eventId: 2357, kind: "checkbox", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 92, w: 180, h: 27 }) }),
      Object.freeze({ id: "wsl_reopen_local", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/menu.js:345", nodeId: 5083, eventId: 2358, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 120, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "header_more_menu",
    title: "More actions",
    role: "menu",
    anchorDomId: "csg-header-more-btn",
    panelDomId: "header-more-menu",
    refSource: "parity/dom/menus/diffs/13_header_more_menu.json:1",
    rootNodeId: 5084,
    triggerEventId: 2364,
    triggerRect: Object.freeze({ x: 1743, y: 20, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 1577, y: 38, w: 180, h: 37 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "hdr_more_plugins", label: "Plugins", accelerator: "", iconId: "plugins", role: "menuitem", submenuId: "plugins_submenu", channel: "menu:open-submenu", payload: "plugins_submenu", refSource: "parity/dom/menus/diffs/13_header_more_menu.json:35", nodeId: 5085, eventId: 2359, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 1582, y: 43, w: 170, h: 27 }) })
    ])
  })
]);

const MENU_BY_ID = new Map(CTX_APP_MENUS.map((m) => [m.id, m]));
const ITEM_BY_EVENT = new Map();
for (const menu of CTX_APP_MENUS) {
  for (const item of menu.items) {
    if (item.eventId > 0) {
      ITEM_BY_EVENT.set(item.eventId, { menu, item });
    }
  }
}

export function getCtxAppMenu(menuId) {
  return MENU_BY_ID.get(menuId) || null;
}

export function getCtxAppItemByEvent(eventId) {
  return ITEM_BY_EVENT.get(eventId) || null;
}

export function formatShortcutHint(accelerator, isMac = false) {
  if (!accelerator) return "";
  return accelerator
    .replace(/CmdOrCtrl/g, isMac ? "Cmd" : "Ctrl")
    .replace(/Plus/g, "+");
}

let currentZoomLevel = 0;

function applyZoomStep(win, action) {
  if (action === "reset") {
    currentZoomLevel = 0;
  } else if (action === "in") {
    currentZoomLevel = Math.min(5, currentZoomLevel + 0.5);
  } else if (action === "out") {
    currentZoomLevel = Math.max(-5, currentZoomLevel - 0.5);
  }
  const factor = Math.pow(1.2, currentZoomLevel);
  if (win && win.document && win.document.documentElement) {
    win.document.documentElement.style.setProperty("--csg-zoom-level", String(currentZoomLevel));
    win.document.documentElement.style.zoom = String(factor);
  }
  return { zoomLevel: currentZoomLevel, factor };
}

function invokeNativeIpc(win, channel, payload) {
  const api = win && (win.electronAPI || win.antigravity || win.csgIpc);
  if (api && typeof api.invoke === "function") {
    return api.invoke(channel, payload);
  }
  if (api && typeof api.send === "function") {
    return api.send(channel, payload);
  }
  return null;
}

/**
 * Dispatches any interactive ctx-app menu item to the exact reference IPC
 * channel, page command, renderer command bus, or submenu. Never a no-op.
 */
export function dispatchCtxAppAction(itemOrEventId, opts = {}) {
  const entry = typeof itemOrEventId === "number"
    ? getCtxAppItemByEvent(itemOrEventId)
    : { menu: opts.menu || null, item: itemOrEventId };
  const item = entry && entry.item;
  if (!item || !item.channel || item.dispatchKind === "none") {
    return { ok: false, dispatched: false, channel: "", payload: "" };
  }

  const win = opts.window || (typeof window !== "undefined" ? window : null);
  const doc = (win && win.document) || null;
  const channel = item.channel;
  const payload = item.payload || "";
  let effect = "dispatched";

  if (item.dispatchKind === "submenu") {
    effect = "open-submenu:" + payload;
    if (opts.onOpenSubmenu) {
      opts.onOpenSubmenu(payload, item);
    }
  } else if (item.dispatchKind === "page") {
    const cmd = channel.slice("page:".length);
    if (cmd === "reload" || cmd === "reloadIgnoringCache") {
      effect = "location-reload:" + cmd;
      if (win && win.location && typeof win.location.reload === "function" && !opts.dryRun) {
        win.location.reload();
      }
    } else {
      effect = "page-command:" + cmd;
      if (doc && typeof doc.execCommand === "function" && !opts.dryRun) {
        try {
          doc.execCommand(cmd === "pasteAndMatchStyle" ? "paste" : cmd);
        } catch (_err) {
          /* Clipboard permissions handled via IPC bridge below */
        }
      }
      invokeNativeIpc(win, channel, payload);
    }
  } else if (item.dispatchKind === "route") {
    const cmdName = channel.slice("command:".length);
    effect = "command:" + cmdName;
    if (win && win.csgCommandBus && typeof win.csgCommandBus.executeCommand === "function") {
      win.csgCommandBus.executeCommand(cmdName, payload);
    }
  } else if (item.dispatchKind === "ipc") {
    effect = "ipc:" + channel;
    invokeNativeIpc(win, channel, payload);
    if (channel === "window:zoom-in") {
      applyZoomStep(win, "in");
    } else if (channel === "window:zoom-out") {
      applyZoomStep(win, "out");
    } else if (channel === "window:reset-zoom") {
      applyZoomStep(win, "reset");
    } else if (channel === "shell:open-external" && payload && win && typeof win.open === "function" && !opts.dryRun) {
      win.open(payload, "_blank", "noopener,noreferrer");
    } else if (channel === "window:toggle-fullscreen" && doc && !opts.dryRun) {
      if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.documentElement && typeof doc.documentElement.requestFullscreen === "function") {
        doc.documentElement.requestFullscreen().catch(() => {});
      }
    }
  }

  const detail = {
    surfaceId: CTX_APP_SURFACE_ID,
    menuId: entry.menu ? entry.menu.id : "",
    itemId: item.id,
    eventId: item.eventId,
    dispatchKind: item.dispatchKind,
    channel,
    payload,
    effect
  };

  if (win && typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function") {
    win.dispatchEvent(new win.CustomEvent("csg:ctx-app:dispatch", { detail }));
  }
  if (typeof opts.onDispatch === "function") {
    opts.onDispatch(detail);
  }
  return { ok: true, dispatched: true, ...detail };
}

export function normalizeKeyboardEvent(ev) {
  const parts = [];
  if (ev.ctrlKey || ev.metaKey) parts.push("CmdOrCtrl");
  if (ev.altKey) parts.push("Alt");
  if (ev.shiftKey) parts.push("Shift");
  const k = String(ev.key || "");
  if (k === "+" || k === "Add") parts.push("Plus");
  else if (k === "=") parts.push("=");
  else if (k === "-" || k === "_") parts.push("-");
  else if (k.length === 1) parts.push(k.toUpperCase());
  else parts.push(k);
  return parts.join("+");
}

export function matchCtxAppAccelerator(accelerator) {
  if (!accelerator) return null;
  for (const menu of CTX_APP_MENUS) {
    for (const item of menu.items) {
      if (item.accelerator && item.accelerator === accelerator) {
        return { menu, item };
      }
    }
  }
  return null;
}

export function installCtxAppMenus(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document) return null;
  const doc = win.document;
  if (win.CsgCtxAppMenus && win.CsgCtxAppMenus.__installed) {
    return win.CsgCtxAppMenus;
  }
  let activeMenuEl = null;
  let activeMenuId = null;
  let activeTriggerEl = null;
  let activeSubmenuEl = null;
  let trayAgentCount = 0;

  function closeAll() {
    if (activeSubmenuEl) {
      activeSubmenuEl.remove();
      activeSubmenuEl = null;
    }
    if (activeMenuEl) {
      activeMenuEl.remove();
      activeMenuEl = null;
    }
    if (activeTriggerEl) {
      activeTriggerEl.setAttribute("aria-expanded", "false");
      activeTriggerEl.removeAttribute("data-popup-open");
      activeTriggerEl = null;
    }
    activeMenuId = null;
  }

  function clampPosition(left, top, panelEl) {
    const vw = win.innerWidth || 1829;
    const vh = win.innerHeight || 983;
    const rect = panelEl.getBoundingClientRect();
    const w = rect.width || 180;
    const h = rect.height || 120;
    const pad = 8;
    const clampedLeft = Math.max(pad, Math.min(left, vw - w - pad));
    const clampedTop = Math.max(pad, Math.min(top, vh - h - pad));
    panelEl.style.left = Math.round(clampedLeft) + "px";
    panelEl.style.top = Math.round(clampedTop) + "px";
  }

  function renderPanel(menuId, anchorRect, isSubmenu, triggerEl) {
    const menu = getCtxAppMenu(menuId);
    if (!menu) return null;
    if (!isSubmenu && activeMenuId === menuId && activeMenuEl) {
      closeAll();
      return null;
    }
    if (isSubmenu) {
      if (activeSubmenuEl) activeSubmenuEl.remove();
    } else {
      closeAll();
    }

    const panel = doc.createElement("div");
    panel.id = menu.panelDomId;
    panel.setAttribute("data-testid", menu.panelDomId);
    panel.setAttribute("role", menu.role);
    panel.className = CTX_APP_CLS_OVERLAY;
    panel.style.position = "fixed";
    panel.style.zIndex = String(menu.zIndex);
    panel.style.padding = "4px";
    panel.style.gap = "1px";
    panel.style.borderRadius = "12px";
    panel.style.backgroundColor = "color-mix(in srgb, var(--agy-theme-card, var(--card, #131317)) 84%, transparent)";
    panel.style.backdropFilter = "blur(20px) saturate(1.6)";
    panel.style.webkitBackdropFilter = "blur(20px) saturate(1.6)";
    panel.style.border = "1px solid var(--glass-border, rgba(255, 255, 255, 0.086))";
    panel.style.boxShadow =
      "inset 0 1px 0 rgba(255, 255, 255, 0.086), " +
      "0 20px 44px -12px rgba(0, 0, 0, 0.375), " +
      "0 3px 10px -2px rgba(0, 0, 0, 0.275)";
    panel.style.isolation = "isolate";
    const initLeft = Math.round(anchorRect ? anchorRect.left : menu.panelRect.x);
    const initTop = Math.round(anchorRect ? anchorRect.bottom + 4 : menu.panelRect.y);
    panel.style.left = initLeft + "px";
    panel.style.top = initTop + "px";

    for (const item of menu.items) {
      if (item.hiddenAccel) continue;
      if (item.kind === "separator") {
        const sep = doc.createElement("div");
        sep.setAttribute("role", "separator");
        sep.className = CTX_APP_CLS_SEP;
        panel.appendChild(sep);
        continue;
      }
      if (item.kind === "header") {
        const hdr = doc.createElement("div");
        hdr.setAttribute("role", "presentation");
        hdr.className = CTX_APP_CLS_HDR;
        hdr.textContent = item.id === "running-agents"
          ? (trayAgentCount > 0 ? `${trayAgentCount} agent${trayAgentCount === 1 ? "" : "s"} running` : "No agents running")
          : item.label;
        panel.appendChild(hdr);
        continue;
      }
      const row = doc.createElement("button");
      row.type = "button";
      row.id = item.id;
      row.setAttribute("role", item.role);
      row.setAttribute("data-event-id", String(item.eventId));
      row.className = CTX_APP_CLS_ITEM;
      row.style.position = "static";
      row.style.width = "100%";
      row.style.minHeight = "27px";
      row.style.padding = "4px 8px";
      row.style.gap = "6px";
      row.style.borderRadius = "6px";
      const iconHtml = item.iconId && CTX_APP_ICONS[item.iconId] ? CTX_APP_ICONS[item.iconId] : "";
      const shortcutHtml = item.accelerator
        ? `<span class="ml-auto pl-4 text-xs text-muted-foreground">${formatShortcutHint(item.accelerator)}</span>`
        : "";
      const subHtml = item.hasSubmenu ? `<span class="ml-auto pl-2">${CTX_APP_ICONS.chevron_right}</span>` : "";
      row.innerHTML = `${iconHtml}<span class="whitespace-nowrap">${item.label}</span>${shortcutHtml}${subHtml}`;

      row.addEventListener("click", (ev) => {
        ev.stopPropagation();
        dispatchCtxAppAction(item, {
          window: win,
          menu,
          onOpenSubmenu: (subId) => {
            const r = row.getBoundingClientRect();
            renderPanel(subId, { left: r.right + 2, bottom: r.top - 4 }, true, null);
          }
        });
        if (!item.hasSubmenu) closeAll();
      });

      if (item.hasSubmenu) {
        row.addEventListener("pointerenter", () => {
          const r = row.getBoundingClientRect();
          renderPanel(item.submenuId, { left: r.right + 2, bottom: r.top - 4 }, true, null);
        });
      }
      panel.appendChild(row);
    }

    doc.body.appendChild(panel);
    clampPosition(initLeft, initTop, panel);
    if (isSubmenu) {
      activeSubmenuEl = panel;
    } else {
      activeMenuEl = panel;
      activeMenuId = menuId;
      if (triggerEl) {
        activeTriggerEl = triggerEl;
        triggerEl.setAttribute("aria-expanded", "true");
        triggerEl.setAttribute("data-popup-open", "");
      }
    }
    return panel;
  }

  const onClickOutside = (ev) => {
    if (activeMenuEl && !activeMenuEl.contains(ev.target) &&
        (!activeSubmenuEl || !activeSubmenuEl.contains(ev.target))) {
      closeAll();
    }
  };
  const onKeyDown = (ev) => {
    if (ev.key === "Escape") {
      closeAll();
      return;
    }
    const norm = normalizeKeyboardEvent(ev);
    const match = matchCtxAppAccelerator(norm);
    if (match) {
      ev.preventDefault();
      dispatchCtxAppAction(match.item, { window: win, menu: match.menu });
    }
  };

  doc.addEventListener("click", onClickOutside);
  doc.addEventListener("keydown", onKeyDown);

  const logoMenu = getCtxAppMenu("app_logo_menu");
  const logoTrigger = logoMenu ? doc.getElementById(logoMenu.anchorDomId) : null;
  if (logoTrigger) {
    logoTrigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      renderPanel("app_logo_menu", logoTrigger.getBoundingClientRect(), false, logoTrigger);
    });
  }

  const moreMenu = getCtxAppMenu("header_more_menu");
  const moreTrigger =
    (moreMenu ? doc.getElementById(moreMenu.anchorDomId) : null) ||
    doc.querySelector('[aria-label="More actions"]');
  if (moreTrigger) {
    moreTrigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const r = moreTrigger.getBoundingClientRect();
      renderPanel("header_more_menu", { left: r.right - 180, bottom: r.bottom }, false, moreTrigger);
    });
  }

  const api = Object.freeze({
    __installed: true,
    surfaceId: CTX_APP_SURFACE_ID,
    menus: CTX_APP_MENUS,
    tokens: CTX_APP_TOKENS,
    openMenu: (id, rect) => renderPanel(id, rect || null, false, null),
    closeAll,
    getActiveMenuId: () => activeMenuId,
    dispatchAction: (idOrItem, opts) => dispatchCtxAppAction(idOrItem, { window: win, ...opts }),
    matchAccelerator: matchCtxAppAccelerator,
    updateTrayAgentCount: (n) => { trayAgentCount = Number(n) || 0; },
    dispose: () => {
      closeAll();
      doc.removeEventListener("click", onClickOutside);
      doc.removeEventListener("keydown", onKeyDown);
    }
  });
  win.CsgCtxAppMenus = api;
  return api;
}

/**
 * Mounts the full 86-node ctx-app VDOM surface at 1829x983 with exact 1:1
 * DOM IDs, tags, rects, and event bindings matching src/uikit/ports/ctx-app/csg_uikit_ctx_app.c.
 */
export function mountCtxAppSurface(container) {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.id = "csg-ctx-app-root";
  root.className = "fixed inset-0 pointer-events-none";
  root.style.position = "fixed";
  root.style.left = "0px";
  root.style.top = "0px";
  root.style.width = "1829px";
  root.style.height = "983px";

  for (const menu of CTX_APP_MENUS) {
    const panel = doc.createElement("div");
    panel.id = menu.panelDomId;
    panel.setAttribute("role", menu.role);
    panel.setAttribute("data-event-id", String(menu.triggerEventId));
    panel.className = menu.id === "title_menu_bar"
      ? "flex items-center gap-0.5 pl-[11px] pr-1.5 h-full w-full"
      : CTX_APP_CLS_OVERLAY;
    panel.style.position = "fixed";
    panel.style.left = menu.panelRect.x + "px";
    panel.style.top = menu.panelRect.y + "px";
    panel.style.width = menu.panelRect.w + "px";
    panel.style.height = menu.panelRect.h + "px";

    for (const item of menu.items) {
      const tag = menu.id === "title_menu_bar" ? "button" : "div";
      const el = doc.createElement(tag);
      el.id = item.id;
      el.setAttribute("role", item.role);
      if (item.eventId > 0) {
        el.setAttribute("data-event-id", String(item.eventId));
      }
      if (item.hiddenAccel) {
        el.className = "hidden";
      } else if (item.kind === "separator") {
        el.className = CTX_APP_CLS_SEP;
      } else if (item.kind === "header") {
        el.className = CTX_APP_CLS_HDR;
      } else {
        el.className = CTX_APP_CLS_ITEM;
      }
      const borderInset = menu.id === "title_menu_bar" ? 0 : 1;
      el.style.position = "absolute";
      el.style.left = (item.rect.x - menu.panelRect.x - borderInset) + "px";
      el.style.top = (item.rect.y - menu.panelRect.y - borderInset) + "px";
      el.style.width = item.rect.w + "px";
      el.style.height = item.rect.h + "px";
      if (item.label) {
        el.textContent = item.label;
      }
      if (item.dispatchKind !== "none") {
        el.addEventListener("click", () => {
          dispatchCtxAppAction(item, { window: doc.defaultView, menu });
        });
      }
      panel.appendChild(el);
    }
    root.appendChild(panel);
  }

  container.appendChild(root);
  return root;
}
