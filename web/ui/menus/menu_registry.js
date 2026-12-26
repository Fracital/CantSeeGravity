/*
 * Data-driven menu registry mirroring src/uikit/menus/csg_uikit_menus.c 1:1.
 * Every rect, label, role, class string, and state comes from the captured
 * Antigravity DOM baselines (parity/dom/menus/ and web/ui/menus/captures/).
 * 12_checkout_picker returned not_found and is intentionally omitted.
 */
import { MENU_ICONS } from "./menu_icons.js";

const CLS_OVERLAY_BASE =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col " +
  "animate-slideIn origin-[var(--transform-origin)] overflow-y-auto " +
  "max-h-[min(var(--available-height,calc(100dvh-16px)),calc(100dvh-16px))] p-1 gap-px";

const CLS_MENU_ITEM =
  "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer " +
  "outline-none no-focus-ring transition-colors select-none flex items-center " +
  "rounded-md py-1 gap-1.5 text-secondary-foreground " +
  "[&:has(>svg:first-child)]:pl-1.5 [&:has(>[data-icon]:first-child)]:pl-1.5 [&:has(>.material-symbols-outlined:first-child)]:pl-1.5";

export const MENU_Z_INDEX = 2147482000;

export const MENU_REGISTRY = Object.freeze([
  Object.freeze({
    id: "composer_plus_menu",
    title: "Add Context",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " w-max",
    anchorDomId: "csg-composer-plus-btn",
    captureSource: "parity/dom/menus/diffs/09_composer_plus_menu.json",
    triggerEventId: 1205,
    triggerRect: Object.freeze({ x: 676, y: 930, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 662, y: 717, w: 160, h: 195 }),
    anchorSide: "top",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "ctx_header", kind: "header", label: "Add Context", role: "presentation", rect: { x: 667, y: 722, w: 150, h: 20 } },
      { id: "ctx_files", kind: "action", label: "Files", iconId: "paperclip", role: "menuitem", eventId: 1301, rect: { x: 693, y: 747, w: 27, h: 19 } },
      { id: "ctx_folder", kind: "action", label: "Folder", iconId: "folder", role: "menuitem", eventId: 1302, rect: { x: 693, y: 775, w: 38, h: 19 } },
      { id: "ctx_mentions", kind: "action", label: "Mentions", iconId: "at_sign", role: "menuitem", eventId: 1303, rect: { x: 693, y: 802, w: 56, h: 19 } },
      { id: "ctx_actions", kind: "action", label: "Actions", iconId: "slash_square", role: "menuitem", eventId: 1304, rect: { x: 693, y: 830, w: 45, h: 19 } },
      { id: "ctx_browser", kind: "action", label: "Browser", iconId: "globe", role: "menuitem", eventId: 1305, rect: { x: 693, y: 857, w: 49, h: 19 } },
      { id: "ctx_drive", kind: "action", label: "Drive", iconId: "drive", badge: "Log in", accentBadge: true, role: "menuitem", eventId: 1306, rect: { x: 667, y: 881, w: 150, h: 27 } }
    ])
  }),

  Object.freeze({
    id: "execution_mode_menu",
    title: "Local Permissions",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " max-w-[calc(100vw-16px)]",
    anchorDomId: "csg-composer-mode-btn",
    captureSource: "parity/dom/menus/diffs/10_execution_mode_menu.json",
    triggerEventId: 1207,
    triggerRect: Object.freeze({ x: 1347, y: 930, w: 79, h: 28 }),
    panelRect: Object.freeze({ x: 980, y: 737, w: 406, h: 173 }),
    anchorSide: "top",
    anchorAlign: "end",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "perm_header", kind: "header", label: "Local Permissions", role: "presentation", rect: { x: 993, y: 742, w: 102, h: 16 } },
      { id: "perm_review", kind: "action", label: "Request Review", sublabel: "Run commands in sandbox; ask before sensitive operations.", iconId: "shield_lock", role: "menuitem", eventId: 1310, rect: { x: 1017, y: 769, w: 334, h: 19 } },
      { id: "perm_auto", kind: "action", label: "Auto", sublabel: "Automatically decide if commands run.", iconId: "shield_auto", role: "menuitem", eventId: 1311, rect: { x: 1017, y: 817, w: 219, h: 19 } },
      { id: "perm_turbo", kind: "action", label: "Turbo", sublabel: "Run all commands without restrictions.", badge: "From settings", infoIcon: true, checked: true, iconId: "shield_turbo", role: "menuitem", eventId: 1312, rect: { x: 985, y: 858, w: 396, h: 47 } }
    ])
  }),

  Object.freeze({
    id: "workspace_picker",
    title: "Search Projects",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " w-[248px] max-w-[80vw] translate-x-0.5",
    anchorDomId: "csg-composer-workspace-btn",
    captureSource: "parity/dom/menus/diffs/11_workspace_picker.json",
    triggerEventId: 1201,
    triggerRect: Object.freeze({ x: 732, y: 852, w: 144, h: 28 }),
    panelRect: Object.freeze({ x: 662, y: 456, w: 248, h: 378 }),
    anchorSide: "top",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    scrollable: true,
    items: Object.freeze([
      { id: "ws_search", kind: "search", placeholder: "Search Projects", iconId: "search", eventId: 1320, rect: { x: 695, y: 463, w: 202, h: 23 } },
      { id: "ws_cantseegravity", kind: "action", label: "cantseegravity", iconId: "folder_project", checked: true, role: "menuitem", eventId: 1321, rect: { x: 667, y: 498, w: 238, h: 27 } },
      { id: "ws_vibeos", kind: "action", label: "vibeos", iconId: "folder_project", role: "menuitem", eventId: 1322, rect: { x: 697, y: 529, w: 180, h: 19 } },
      { id: "ws_holywisp", kind: "action", label: "holyWisp", iconId: "folder_project", role: "menuitem", eventId: 1323, rect: { x: 697, y: 557, w: 180, h: 19 } },
      { id: "ws_krunknative", kind: "action", label: "KrunkNative", iconId: "folder_project", role: "menuitem", eventId: 1324, rect: { x: 697, y: 584, w: 180, h: 19 } },
      { id: "ws_powermouse", kind: "action", label: "powerMouse", iconId: "folder_project", role: "menuitem", eventId: 1325, rect: { x: 697, y: 612, w: 180, h: 19 } },
      { id: "ws_infra", kind: "action", label: "infra", iconId: "folder_project", role: "menuitem", eventId: 1326, rect: { x: 697, y: 639, w: 180, h: 19 } },
      { id: "ws_holt", kind: "action", label: "holt", iconId: "folder_project", role: "menuitem", eventId: 1327, rect: { x: 697, y: 667, w: 180, h: 19 } },
      { id: "ws_fracital", kind: "action", label: "fracital", iconId: "folder_project", role: "menuitem", eventId: 1328, rect: { x: 667, y: 691, w: 238, h: 27 } },
      { id: "ws_kewl", kind: "action", label: "kewl", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 697, y: 722, w: 180, h: 19 } },
      { id: "ws_poppytroppy", offscreen: true, kind: "action", label: "poppytroppy", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 746, w: 238, h: 27 } },
      { id: "ws_estrogen", offscreen: true, kind: "action", label: "estrogen", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 773, w: 238, h: 27 } },
      { id: "ws_wisp_baby", offscreen: true, kind: "action", label: "wisp.baby", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 801, w: 238, h: 27 } },
      { id: "ws_flyinggorilla", offscreen: true, kind: "action", label: "FlyingGorilla", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 828, w: 238, h: 27 } },
      { id: "ws_abstractv2", offscreen: true, kind: "action", label: "abstractv2", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 856, w: 238, h: 27 } },
      { id: "ws_website2", offscreen: true, kind: "action", label: "website2", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 883, w: 238, h: 27 } },
      { id: "ws_systemya", offscreen: true, kind: "action", label: "SystemYA", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 911, w: 238, h: 27 } },
      { id: "ws_home", offscreen: true, kind: "action", label: "home", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 939, w: 238, h: 27 } },
      { id: "ws_stompv1", offscreen: true, kind: "action", label: "stompV1", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 966, w: 238, h: 27 } },
      { id: "ws_cloaks", offscreen: true, kind: "action", label: "cloaks-fracital", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 994, w: 238, h: 27 } },
      { id: "ws_specifications", offscreen: true, kind: "action", label: "specifications", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 1021, w: 238, h: 27 } },
      { id: "ws_cli_project", offscreen: true, kind: "action", label: "CLI Project", iconId: "folder_project", role: "menuitem", eventId: 1329, rect: { x: 667, y: 1049, w: 238, h: 27 } },
      { id: "ws_sep_1", kind: "separator", footer: true, rect: { x: 663, y: 622, w: 246, h: 1 } },
      { id: "ws_new_project", kind: "action", label: "New Project", iconId: "folder_plus", footer: true, role: "menuitem", eventId: 1330, rect: { x: 695, y: 769, w: 72, h: 19 } },
      { id: "ws_sep_2", kind: "separator", footer: true, rect: { x: 663, y: 796, w: 246, h: 1 } },
      { id: "ws_no_project", kind: "action", label: "No Project", iconId: "folder_off", footer: true, role: "menuitem", eventId: 1331, rect: { x: 667, y: 802, w: 238, h: 27 } }
    ])
  }),

  Object.freeze({
    id: "header_more_menu",
    title: "More actions",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " min-w-[180px]",
    anchorDomId: "csg-header-more-btn",
    captureSource: "parity/dom/menus/diffs/13_header_more_menu.json",
    triggerEventId: 1341,
    triggerRect: Object.freeze({ x: 1743, y: 20, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 1577, y: 38, w: 180, h: 37 }),
    anchorSide: "bottom",
    anchorAlign: "end",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "more_plugins", kind: "action", label: "Plugins", iconId: "plugins", hasSubmenu: true, submenuId: "plugins_submenu", role: "menuitem", eventId: 1340, rect: { x: 1582, y: 43, w: 170, h: 27 } }
    ])
  }),

  Object.freeze({
    id: "model_picker",
    title: "Model",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " min-w-64 !w-max",
    anchorDomId: "csg-composer-model-btn",
    captureSource: "parity/dom/menus/05_model_picker.json",
    triggerEventId: 1206,
    triggerRect: Object.freeze({ x: 804, y: 930, w: 228, h: 28 }),
    panelRect: Object.freeze({ x: 690, y: 716, w: 354, h: 196 }),
    anchorSide: "top",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "model_header", domId: "csg-mi-model-header", kind: "header", label: "Model", actionDomId: "csg-mi-model-refresh", actionIconId: "refresh", actionAriaLabel: "Refresh plan and quota", actionRect: { x: 1011, y: 695, w: 20, h: 20 }, eventId: 1350, rect: { x: 703, y: 697, w: 36, h: 16 } },
      { id: "model_gemini_neon", domId: "csg-mi-model-neon", kind: "action", label: "Gemini Neon", iconId: "gemini_family", inlineSub: "Medium", badge: "New", infoIcon: true, hasSubmenu: true, role: "menuitem", eventId: 1351, rect: { x: 695, y: 720, w: 344, h: 24 } },
      { id: "model_orchestrator", domId: "csg-mi-model-orch", kind: "action", label: "Orchestrator", iconId: "orchestrator_family", inlineSub: "Gemini Neon Medium", badge: "New", infoIcon: true, checked: true, hasSubmenu: true, role: "menuitem", eventId: 1352, rect: { x: 695, y: 745, w: 344, h: 24 } },
      { id: "model_claude_55", domId: "csg-mi-model-claude", kind: "action", label: "Claude Sonnet 5.5", iconId: "claude_family", inlineSub: "Medium", hasSubmenu: true, role: "menuitem", eventId: 1353, rect: { x: 695, y: 770, w: 344, h: 24 } },
      { id: "model_helium", domId: "csg-mi-model-helium", kind: "action", label: "Gemini Helium", iconId: "gemini_family", inlineSub: "Medium", badge: "New", infoIcon: true, hasSubmenu: true, role: "menuitem", eventId: 1354, rect: { x: 695, y: 795, w: 344, h: 24 } },
      { id: "model_hydrogen", domId: "csg-mi-model-hydrogen", kind: "action", label: "Gemini Hydrogen", iconId: "gemini_family", inlineSub: "Medium", infoIcon: true, hasSubmenu: true, role: "menuitem", eventId: 1355, rect: { x: 695, y: 820, w: 344, h: 24 } },
      { id: "model_sep_1", domId: "csg-mi-model-sep-1", kind: "separator", rect: { x: 691, y: 852, w: 352, h: 1 } },
      { id: "model_view_usage", domId: "csg-mi-model-usage", kind: "action", label: "View Usage", iconId: "usage", hasSubmenu: true, role: "menuitem", eventId: 1356, rect: { x: 695, y: 857, w: 344, h: 24 } }
    ])
  }),

  Object.freeze({
    id: "search_modal",
    title: "Search Conversations",
    role: "dialog",
    cls: "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none p-1 flex flex-col gap-px",
    anchorDomId: "csg-header-search-btn",
    captureSource: "parity/dom/menus/07_search_modal.json",
    triggerEventId: 1369,
    triggerRect: Object.freeze({ x: 146, y: 20, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 595, y: 246, w: 640, h: 531 }),
    anchorSide: "center",
    anchorAlign: "center",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "search_scope", domId: "csg-mi-search-scope", kind: "button", label: "Conversations", role: "button", eventId: 1360, rect: { x: 600, y: 251, w: 133, h: 28 } },
      { id: "search_input", domId: "csg-mi-search-input", kind: "search", placeholder: "Search for conversations...", iconId: "search", eventId: 1361, rect: { x: 732, y: 255, w: 473, h: 20 } },
      { id: "search_filter", domId: "csg-mi-search-filter", kind: "button", label: "", ariaLabel: "Sort and filter conversations", role: "button", eventId: 1362, rect: { x: 1206, y: 253, w: 24, h: 24 } },
      { id: "search_row_0", domId: "csg-mi-search-row-0", kind: "action", label: "cantseegravity", inlineSub: "cantseegravity", shortcut: "3m", checked: true, role: "option", eventId: 1363, rect: { x: 600, y: 288, w: 630, h: 32 } },
      { id: "search_row_1", domId: "csg-mi-search-row-1", kind: "action", label: "kruger", inlineSub: "KrunkNative", shortcut: "7m", role: "option", eventId: 1364, rect: { x: 600, y: 322, w: 630, h: 32 } },
      { id: "search_row_2", domId: "csg-mi-search-row-2", kind: "action", label: "holyWisp", inlineSub: "holyWisp", shortcut: "8m", role: "option", eventId: 1365, rect: { x: 600, y: 356, w: 630, h: 32 } },
      { id: "search_row_3", domId: "csg-mi-search-row-3", kind: "action", label: "vibeOS", inlineSub: "vibeos", shortcut: "12m", role: "option", eventId: 1366, rect: { x: 600, y: 390, w: 630, h: 32 } },
      { id: "search_row_4", domId: "csg-mi-search-row-4", kind: "action", label: "powerMouse", inlineSub: "powerMouse", shortcut: "1h", role: "option", eventId: 1367, rect: { x: 600, y: 424, w: 630, h: 32 } },
      { id: "search_more", domId: "csg-mi-search-more", kind: "action", label: "Show 96 more...", role: "option", eventId: 1368, rect: { x: 600, y: 1308, w: 630, h: 32 } }
    ])
  }),

  Object.freeze({
    id: "settings_modal",
    title: "Settings",
    role: "dialog",
    cls: "agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none p-2 flex flex-col gap-px",
    anchorDomId: "csg-sidebar-settings-btn",
    captureSource: "parity/dom/menus/diffs/08_settings_modal.json",
    triggerEventId: 1370,
    triggerRect: Object.freeze({ x: 128, y: 959, w: 240, h: 32 }),
    panelRect: Object.freeze({ x: 403, y: 98, w: 1024, h: 786 }),
    anchorSide: "center",
    anchorAlign: "center",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "set_close", domId: "csg-mi-set-close", kind: "button", label: "", ariaLabel: "Close", role: "button", eventId: 1370, rect: { x: 1382, y: 115, w: 28, h: 28 } },
      { id: "set_search", domId: "csg-mi-set-search", kind: "search", placeholder: "Search settings", iconId: "search", eventId: 1371, rect: { x: 413, y: 112, w: 206, h: 30 } },
      { id: "set_hdr_prefs", domId: "csg-mi-set-hdr-prefs", kind: "header", label: "PREFERENCES", role: "presentation", rect: { x: 420, y: 155, w: 192, h: 16 } },
      { id: "set_general", domId: "csg-mi-set-general", kind: "action", label: "General", checked: true, role: "menuitem", eventId: 1372, rect: { x: 442, y: 181, w: 170, h: 20 } },
      { id: "set_appearance", domId: "csg-mi-set-appearance", kind: "action", label: "Appearance", role: "menuitem", eventId: 1373, rect: { x: 442, y: 211, w: 170, h: 20 } },
      { id: "set_voice", domId: "csg-mi-set-voice", kind: "action", label: "Voice", role: "menuitem", eventId: 1374, rect: { x: 442, y: 241, w: 170, h: 20 } },
      { id: "set_shortcuts", domId: "csg-mi-set-shortcuts", kind: "action", label: "Keyboard Shortcuts", role: "menuitem", eventId: 1375, rect: { x: 442, y: 271, w: 170, h: 20 } },
      { id: "set_notifs", domId: "csg-mi-set-notifs", kind: "action", label: "Notifications", role: "menuitem", eventId: 1376, rect: { x: 442, y: 301, w: 170, h: 20 } },
      { id: "set_hdr_agent", domId: "csg-mi-set-hdr-agent", kind: "header", label: "AGENT", role: "presentation", rect: { x: 420, y: 345, w: 192, h: 16 } },
      { id: "set_models", domId: "csg-mi-set-models", kind: "action", label: "Models", role: "menuitem", eventId: 1377, rect: { x: 442, y: 371, w: 170, h: 20 } },
      { id: "set_usage", domId: "csg-mi-set-usage", kind: "action", label: "Usage", role: "menuitem", eventId: 1378, rect: { x: 442, y: 401, w: 170, h: 20 } },
      { id: "set_permissions", domId: "csg-mi-set-permissions", kind: "action", label: "Permissions", role: "menuitem", eventId: 1379, rect: { x: 442, y: 431, w: 170, h: 20 } },
      { id: "set_browser", domId: "csg-mi-set-browser", kind: "action", label: "Browser", role: "menuitem", eventId: 1380, rect: { x: 442, y: 461, w: 170, h: 20 } },
      { id: "set_hdr_proj", domId: "csg-mi-set-hdr-proj", kind: "header", label: "PROJECTS", role: "presentation", rect: { x: 420, y: 505, w: 192, h: 16 } },
      { id: "set_feedback", domId: "csg-mi-set-feedback", kind: "action", label: "Give Feedback", role: "menuitem", eventId: 1381, rect: { x: 442, y: 783, w: 170, h: 20 } }
    ])
  }),

  Object.freeze({
    id: "customize_sidebar",
    title: "Customize Sidebar",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " !w-60",
    anchorDomId: "csg-sidebar-customize-btn",
    captureSource: "web/ui/menus/captures/14_customize_sidebar.json",
    triggerEventId: 1382,
    triggerRect: Object.freeze({ x: 234, y: 181, w: 20, h: 20 }),
    panelRect: Object.freeze({ x: 224, y: 195, w: 240, h: 157 }),
    anchorSide: "bottom",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "sb_group_by", kind: "action", label: "Group By", shortcut: "Status", hasSubmenu: true, role: "menuitem", eventId: 1382, rect: { x: 229, y: 200, w: 230, h: 27 } },
      { id: "sb_sort_by", kind: "action", label: "Sort By", shortcut: "Last Updated", hasSubmenu: true, disabled: true, role: "menuitem", eventId: 1383, rect: { x: 229, y: 228, w: 230, h: 27 } },
      { id: "sb_filters", kind: "action", label: "Filters", hasSubmenu: true, role: "menuitem", eventId: 1384, rect: { x: 229, y: 255, w: 230, h: 27 } },
      { id: "sb_archived", kind: "checkbox", label: "Archived Only", checked: false, role: "menuitemcheckbox", eventId: 1385, rect: { x: 229, y: 283, w: 230, h: 27 } },
      { id: "sb_sep_1", kind: "separator", rect: { x: 225, y: 314, w: 238, h: 1 } },
      { id: "sb_advanced", kind: "action", label: "Advanced", role: "menuitem", eventId: 1386, rect: { x: 229, y: 320, w: 230, h: 27 } }
    ])
  }),

  Object.freeze({
    id: "pinned_actions",
    title: "Pinned Actions",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " !w-56 origin-top-left",
    anchorDomId: "csg-sidebar-pinned-actions-btn",
    captureSource: "web/ui/menus/captures/15_pinned_actions.json",
    triggerEventId: 1387,
    triggerRect: Object.freeze({ x: 210, y: 181, w: 20, h: 20 }),
    panelRect: Object.freeze({ x: 200, y: 195, w: 224, h: 113 }),
    anchorSide: "bottom",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "pin_header", kind: "header", label: "Sort By", role: "presentation", rect: { x: 205, y: 200, w: 214, h: 20 } },
      { id: "pin_last_updated", kind: "radio", label: "Last Updated", checked: false, role: "menuitemradio", eventId: 1387, rect: { x: 205, y: 221, w: 214, h: 27 } },
      { id: "pin_last_prompt", kind: "radio", label: "Last Prompt", checked: false, role: "menuitemradio", eventId: 1388, rect: { x: 205, y: 249, w: 214, h: 27 } },
      { id: "pin_manual_order", kind: "radio", label: "Manual Order", checked: true, role: "menuitemradio", eventId: 1389, rect: { x: 205, y: 276, w: 214, h: 27 } }
    ])
  }),

  Object.freeze({
    id: "conversation_more",
    title: "More options",
    role: "menu",
    cls: CLS_OVERLAY_BASE + " min-w-[180px]",
    anchorDomId: "csg-sidebar-conv-more-btn",
    captureSource: "web/ui/menus/captures/16_conversation_more.json",
    triggerEventId: 1390,
    triggerRect: Object.freeze({ x: 232, y: 209, w: 24, h: 24 }),
    panelRect: Object.freeze({ x: 220, y: 225, w: 180, h: 277 }),
    anchorSide: "bottom",
    anchorAlign: "start",
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "conv_rename", kind: "action", label: "Rename", iconId: "pencil", role: "menuitem", eventId: 1390, rect: { x: 225, y: 230, w: 170, h: 27 } },
      { id: "conv_unpin", kind: "action", label: "Unpin", iconId: "unpin", role: "menuitem", eventId: 1391, rect: { x: 225, y: 258, w: 170, h: 27 } },
      { id: "conv_mark_unread", kind: "action", label: "Mark Unread", iconId: "mark_unread", role: "menuitem", eventId: 1392, rect: { x: 225, y: 285, w: 170, h: 27 } },
      { id: "conv_sep_1", kind: "separator", rect: { x: 221, y: 317, w: 178, h: 1 } },
      { id: "conv_new_tab", kind: "action", label: "Open in New Tab", iconId: "open_new_tab", role: "menuitem", eventId: 1393, rect: { x: 225, y: 323, w: 170, h: 27 } },
      { id: "conv_copy", kind: "action", label: "Copy", iconId: "copy", hasSubmenu: true, role: "menuitem", eventId: 1394, rect: { x: 225, y: 350, w: 170, h: 27 } },
      { id: "conv_fork", kind: "action", label: "Fork", iconId: "git_fork", hasSubmenu: true, role: "menuitem", eventId: 1395, rect: { x: 225, y: 378, w: 170, h: 27 } },
      { id: "conv_split", kind: "action", label: "Split", iconId: "split_pane", hasSubmenu: true, role: "menuitem", eventId: 1396, rect: { x: 225, y: 405, w: 170, h: 27 } },
      { id: "conv_sep_2", kind: "separator", rect: { x: 221, y: 437, w: 178, h: 1 } },
      { id: "conv_archive", kind: "action", label: "Archive", iconId: "archive", role: "menuitem", eventId: 1397, rect: { x: 225, y: 443, w: 170, h: 27 } },
      { id: "conv_delete", kind: "action", label: "Delete", iconId: "trash", destructive: true, role: "menuitem", eventId: 1398, rect: { x: 225, y: 471, w: 170, h: 27 } }
    ])
  })
]);

export const MENU_EVENT_BINDINGS = Object.freeze([
  { eventId: 1201, domEvent: "click|open", actionName: "menus.workspace_picker.toggle" },
  { eventId: 1205, domEvent: "click|open", actionName: "menus.composer_plus.toggle" },
  { eventId: 1206, domEvent: "click|open", actionName: "menus.model_picker.toggle" },
  { eventId: 1207, domEvent: "click|open", actionName: "menus.execution_mode.toggle" },
  { eventId: 1301, domEvent: "click|pointerenter", actionName: "menus.context.files" },
  { eventId: 1302, domEvent: "click|pointerenter", actionName: "menus.context.folder" },
  { eventId: 1303, domEvent: "click|pointerenter", actionName: "menus.context.mentions" },
  { eventId: 1304, domEvent: "click|pointerenter", actionName: "menus.context.actions" },
  { eventId: 1305, domEvent: "click|pointerenter", actionName: "menus.context.browser" },
  { eventId: 1306, domEvent: "click|pointerenter", actionName: "menus.context.drive_login" },
  { eventId: 1310, domEvent: "click|pointerenter", actionName: "menus.permissions.request_review" },
  { eventId: 1311, domEvent: "click|pointerenter", actionName: "menus.permissions.auto" },
  { eventId: 1312, domEvent: "click|pointerenter", actionName: "menus.permissions.turbo" },
  { eventId: 1320, domEvent: "input|keydown", actionName: "menus.workspace.search" },
  { eventId: 1321, domEvent: "click|pointerenter", actionName: "menus.workspace.select" },
  { eventId: 1330, domEvent: "click|pointerenter", actionName: "menus.workspace.new_project" },
  { eventId: 1331, domEvent: "click|pointerenter", actionName: "menus.workspace.no_project" },
  { eventId: 1340, domEvent: "click|pointerenter|open", actionName: "menus.header_more.plugins_submenu" },
  { eventId: 1341, domEvent: "click|open", actionName: "menus.header_more.toggle" },
  { eventId: 1350, domEvent: "click", actionName: "menus.model.refresh_quota" },
  { eventId: 1351, domEvent: "click|pointerenter|open", actionName: "menus.model.select_neon" },
  { eventId: 1352, domEvent: "click|pointerenter|open", actionName: "menus.model.select_orchestrator" },
  { eventId: 1353, domEvent: "click|pointerenter|open", actionName: "menus.model.select_claude_55" },
  { eventId: 1354, domEvent: "click|pointerenter|open", actionName: "menus.model.select_helium" },
  { eventId: 1355, domEvent: "click|pointerenter|open", actionName: "menus.model.select_hydrogen" },
  { eventId: 1356, domEvent: "click|pointerenter|open", actionName: "menus.model.view_usage" },
  { eventId: 1360, domEvent: "click", actionName: "menus.search.scope" },
  { eventId: 1361, domEvent: "input|keydown", actionName: "menus.search.query" },
  { eventId: 1362, domEvent: "click", actionName: "menus.search.filter" },
  { eventId: 1363, domEvent: "click|pointerenter", actionName: "menus.search.open_conversation" },
  { eventId: 1368, domEvent: "click", actionName: "menus.search.show_more" },
  { eventId: 1369, domEvent: "click|open", actionName: "menus.search_modal.toggle" },
  { eventId: 1370, domEvent: "click|open", actionName: "menus.settings_modal.toggle" },
  { eventId: 1371, domEvent: "input|keydown", actionName: "menus.settings.search" },
  { eventId: 1372, domEvent: "click|pointerenter", actionName: "menus.settings.select_tab" },
  { eventId: 1381, domEvent: "click|pointerenter", actionName: "menus.settings.give_feedback" },
  { eventId: 1382, domEvent: "click|pointerenter|open", actionName: "menus.sidebar.group_by" },
  { eventId: 1384, domEvent: "click|pointerenter|open", actionName: "menus.sidebar.filters" },
  { eventId: 1385, domEvent: "click|pointerenter", actionName: "menus.sidebar.archived_only_toggle" },
  { eventId: 1386, domEvent: "click|pointerenter", actionName: "menus.sidebar.advanced" },
  { eventId: 1387, domEvent: "click|pointerenter", actionName: "menus.pinned.sort_last_updated" },
  { eventId: 1388, domEvent: "click|pointerenter", actionName: "menus.pinned.sort_last_prompt" },
  { eventId: 1389, domEvent: "click|pointerenter", actionName: "menus.pinned.sort_manual_order" },
  { eventId: 1390, domEvent: "click|pointerenter", actionName: "menus.conversation.rename" },
  { eventId: 1391, domEvent: "click|pointerenter", actionName: "menus.conversation.unpin" },
  { eventId: 1392, domEvent: "click|pointerenter", actionName: "menus.conversation.mark_unread" },
  { eventId: 1393, domEvent: "click|pointerenter", actionName: "menus.conversation.open_new_tab" },
  { eventId: 1394, domEvent: "click|pointerenter|open", actionName: "menus.conversation.copy_submenu" },
  { eventId: 1395, domEvent: "click|pointerenter|open", actionName: "menus.conversation.fork_submenu" },
  { eventId: 1396, domEvent: "click|pointerenter|open", actionName: "menus.conversation.split_submenu" },
  { eventId: 1397, domEvent: "click|pointerenter", actionName: "menus.conversation.archive" },
  { eventId: 1398, domEvent: "click|pointerenter", actionName: "menus.conversation.delete" }
]);

export function findMenu(id) {
  return MENU_REGISTRY.find((m) => m.id === id) || null;
}

function makeIconSpan(iconId) {
  const html = MENU_ICONS[iconId];
  if (!html) return null;
  const span = document.createElement("span");
  span.className = "inline-flex items-center shrink-0";
  span.innerHTML = html;
  return span;
}

function dispatchMenuEvent(menuId, itemId, eventId, type, payload = "") {
  if (typeof window.CsgMenuDispatch === "function") {
    window.CsgMenuDispatch({ menuId, itemId, eventId, type, payload });
  }
}

export function renderMenu(def, opts = {}) {
  const panel = document.createElement("div");
  const panelDomIds = {
    composer_plus_menu: "csg-menu-composer-plus",
    execution_mode_menu: "csg-menu-execution-mode",
    workspace_picker: "csg-menu-workspace-picker",
    header_more_menu: "csg-menu-header-more",
    model_picker: "csg-menu-model-picker",
    search_modal: "csg-menu-search-modal",
    settings_modal: "csg-menu-settings-dialog",
    customize_sidebar: "csg-menu-customize-sidebar",
    pinned_actions: "csg-menu-pinned-actions",
    conversation_more: "csg-menu-conversation-more"
  };
  panel.id = panelDomIds[def.id] || `csg-menu-${def.id.replace(/_/g, "-")}`;
  panel.className = `csg-menu-surface ${def.cls}`;
  panel.setAttribute("role", def.role || "menu");
  panel.setAttribute("data-menu-id", def.id);
  panel.setAttribute("data-side", def.anchorSide || "bottom");
  panel.setAttribute("data-align", def.anchorAlign || "start");
  panel.setAttribute("data-open", opts.open === false ? "false" : "true");
  panel.style.setProperty("width", `${def.panelRect.w}px`, "important");
  panel.style.zIndex = String(def.zIndex || MENU_Z_INDEX);

  const exact = !!opts.exactParity;
  const applyExactRect = (node, r, isPanel = false) => {
    if (!exact || !r) return;
    if (isPanel) {
      node.style.setProperty("position", "fixed", "important");
      node.style.setProperty("left", `${r.x}px`, "important");
      node.style.setProperty("top", `${r.y}px`, "important");
    } else {
      node.style.setProperty("position", "absolute", "important");
      node.style.setProperty("left", `${r.x - def.panelRect.x - 1}px`, "important");
      node.style.setProperty("top", `${r.y - def.panelRect.y - 1}px`, "important");
    }
    node.style.setProperty("width", `${r.w}px`, "important");
    node.style.setProperty("height", `${r.h}px`, "important");
    node.style.setProperty("min-width", "0px", "important");
    node.style.setProperty("min-height", "0px", "important");
    node.style.setProperty("margin", "0px", "important");
    node.style.setProperty("transform", "none", "important");
    node.style.setProperty("translate", "none", "important");
    node.style.setProperty("box-sizing", "border-box", "important");
  };

  if (exact) {
    applyExactRect(panel, def.panelRect, true);
  } else if (opts.absolute) {
    panel.style.left = `${def.panelRect.x}px`;
    panel.style.top = `${def.panelRect.y}px`;
  }

  let scrollWrap = null;
  if (def.scrollable) {
    scrollWrap = document.createElement("div");
    scrollWrap.className = "csg-menu-scroll-list";
  }

  const itemEls = [];
  let searchInputEl = null;

  for (const item of def.items) {
    if (exact && item.offscreen) continue;
    if (item.kind === "header") {
      const hdr = document.createElement("div");
      hdr.id = item.domId || `csg-mi-${item.id.replace(/_/g, "-")}`;
      hdr.className = "csg-menu-header";
      hdr.setAttribute("role", "presentation");
      applyExactRect(hdr, item.rect);
      const lbl = document.createElement("span");
      lbl.textContent = item.label;
      hdr.appendChild(lbl);
      if (item.actionIconId && MENU_ICONS[item.actionIconId]) {
        const btn = document.createElement("button");
        btn.id = item.actionDomId || `csg-mi-${item.id.replace(/_/g, "-")}-btn`;
        btn.type = "button";
        btn.className = "inline-flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer";
        btn.setAttribute("aria-label", item.actionAriaLabel || "");
        btn.innerHTML = MENU_ICONS[item.actionIconId];
        applyExactRect(btn, item.actionRect);
        btn.addEventListener("click", () => dispatchMenuEvent(def.id, item.id, item.eventId, "click"));
        if (exact) panel.appendChild(btn);
        else hdr.appendChild(btn);
      }
      panel.appendChild(hdr);
      continue;
    }

    if (item.kind === "button") {
      const btn = document.createElement("button");
      btn.id = item.domId || `csg-mi-${item.id.replace(/_/g, "-")}`;
      btn.type = "button";
      btn.className = "csg-menu-icon-btn";
      if (item.ariaLabel) btn.setAttribute("aria-label", item.ariaLabel);
      if (item.label) btn.textContent = item.label;
      applyExactRect(btn, item.rect);
      btn.addEventListener("click", () => dispatchMenuEvent(def.id, item.id, item.eventId, "click"));
      panel.appendChild(btn);
      continue;
    }

    if (item.kind === "search") {
      const wrap = document.createElement("div");
      wrap.className = "csg-menu-search-wrap";
      const ic = makeIconSpan(item.iconId || "search");
      if (ic) wrap.appendChild(ic);
      const inp = document.createElement("input");
      inp.id = item.domId || `csg-mi-${item.id.replace(/_/g, "-")}`;
      inp.type = "text";
      inp.placeholder = item.placeholder || "";
      inp.setAttribute("aria-label", item.placeholder || "Search");
      applyExactRect(inp, item.rect);
      searchInputEl = inp;
      inp.addEventListener("input", () => {
        const q = inp.value.trim().toLowerCase();
        for (const el of itemEls) {
          if (el.dataset.footer === "true") continue;
          const txt = (el.dataset.searchText || "").toLowerCase();
          el.style.display = !q || txt.includes(q) ? "" : "none";
        }
        dispatchMenuEvent(def.id, item.id, item.eventId, "input", inp.value);
      });
      if (exact) {
        panel.appendChild(inp);
      } else {
        wrap.appendChild(inp);
        panel.appendChild(wrap);
        if (scrollWrap) panel.appendChild(scrollWrap);
      }
      continue;
    }

    if (item.kind === "separator") {
      const sep = document.createElement("div");
      sep.id = item.domId || `csg-mi-${item.id.replace(/_/g, "-")}`;
      sep.className = "csg-menu-sep";
      sep.setAttribute("role", "separator");
      sep.setAttribute("aria-orientation", "horizontal");
      applyExactRect(sep, item.rect);
      if (exact || item.footer || !scrollWrap) panel.appendChild(sep);
      else scrollWrap.appendChild(sep);
      continue;
    }

    const el = document.createElement("div");
    el.id = item.domId || `csg-mi-${item.id.replace(/_/g, "-")}`;
    el.className = CLS_MENU_ITEM;
    applyExactRect(el, item.rect);
    el.setAttribute("role", item.role || "menuitem");
    el.setAttribute("tabindex", item.disabled ? "-1" : "0");
    el.dataset.itemId = item.id;
    el.dataset.searchText = `${item.label || ""} ${item.sublabel || ""} ${item.inlineSub || ""}`;
    if (item.footer) el.dataset.footer = "true";
    if (item.disabled) {
      el.setAttribute("aria-disabled", "true");
      el.setAttribute("data-disabled", "true");
    }
    if (item.hasSubmenu) {
      el.setAttribute("aria-haspopup", "menu");
      el.setAttribute("aria-expanded", "false");
    }
    if (item.kind === "checkbox" || item.kind === "radio") {
      el.setAttribute("aria-checked", item.checked ? "true" : "false");
    }

    const ic = makeIconSpan(item.iconId);
    if (ic) el.appendChild(ic);

    const body = document.createElement("div");
    body.className = "csg-menu-item-body";

    const row = document.createElement("div");
    row.className = "csg-menu-item-row";

    const labelSpan = document.createElement("span");
    labelSpan.className = "truncate";
    labelSpan.textContent = item.label || "";
    row.appendChild(labelSpan);

    if (item.inlineSub) {
      const isub = document.createElement("span");
      isub.className = "csg-menu-item-sub truncate";
      isub.textContent = item.inlineSub;
      row.appendChild(isub);
    }

    if (item.badge && !item.accentBadge) {
      const b = document.createElement("span");
      b.className = "csg-menu-badge-pill";
      b.textContent = item.badge;
      row.appendChild(b);
    }

    if (item.infoIcon && MENU_ICONS.info) {
      const inf = document.createElement("span");
      inf.className = "inline-flex items-center opacity-60";
      inf.innerHTML = MENU_ICONS.info;
      row.appendChild(inf);
    }

    body.appendChild(row);

    if (item.sublabel) {
      const sub = document.createElement("span");
      sub.className = "csg-menu-item-sub";
      sub.textContent = item.sublabel;
      body.appendChild(sub);
    }

    el.appendChild(body);

    const trailing = document.createElement("span");
    trailing.className = "csg-menu-trailing";

    if (item.badge && item.accentBadge) {
      const ab = document.createElement("span");
      ab.className = "csg-menu-badge-amber";
      ab.textContent = item.badge;
      trailing.appendChild(ab);
    }

    if (item.shortcut) {
      const sc = document.createElement("span");
      sc.className = "csg-menu-shortcut";
      sc.textContent = item.shortcut;
      trailing.appendChild(sc);
    }

    if (item.kind === "checkbox") {
      const sw = document.createElement("span");
      sw.className = "csg-menu-switch";
      trailing.appendChild(sw);
    } else if (item.checked && MENU_ICONS.check) {
      const ck = document.createElement("span");
      ck.className = "csg-menu-check";
      ck.innerHTML = MENU_ICONS.check;
      trailing.appendChild(ck);
    }

    if (item.hasSubmenu && MENU_ICONS.chevron_right) {
      const ch = document.createElement("span");
      ch.className = "inline-flex items-center opacity-60";
      ch.innerHTML = MENU_ICONS.chevron_right;
      trailing.appendChild(ch);
    }

    if (trailing.childNodes.length > 0) {
      el.appendChild(trailing);
    }

    el.addEventListener("pointerenter", () => {
      if (item.disabled) return;
      for (const other of itemEls) other.removeAttribute("data-highlighted");
      el.setAttribute("data-highlighted", "");
      dispatchMenuEvent(def.id, item.id, item.eventId, "hover");
    });

    el.addEventListener("click", () => {
      if (item.disabled) return;
      if (item.kind === "checkbox") {
        const next = el.getAttribute("aria-checked") !== "true";
        el.setAttribute("aria-checked", next ? "true" : "false");
      } else if (item.kind === "radio") {
        for (const other of itemEls) {
          if (other.getAttribute("role") === "menuitemradio") {
            other.setAttribute("aria-checked", other === el ? "true" : "false");
            const existing = other.querySelector(".csg-menu-check");
            if (existing) existing.remove();
          }
        }
        if (MENU_ICONS.check) {
          let tr = el.querySelector(".csg-menu-trailing");
          if (!tr) {
            tr = document.createElement("span");
            tr.className = "csg-menu-trailing";
            el.appendChild(tr);
          }
          const ck = document.createElement("span");
          ck.className = "csg-menu-check";
          ck.innerHTML = MENU_ICONS.check;
          tr.appendChild(ck);
        }
      }
      dispatchMenuEvent(def.id, item.id, item.eventId, "click");
    });

    itemEls.push(el);
    if (exact || item.footer || !scrollWrap) panel.appendChild(el);
    else scrollWrap.appendChild(el);
  }

  panel.addEventListener("keydown", (ev) => {
    const enabled = itemEls.filter((e) => e.getAttribute("aria-disabled") !== "true" && e.style.display !== "none");
    if (!enabled.length) return;
    const cur = enabled.findIndex((e) => e.hasAttribute("data-highlighted"));
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      const next = enabled[(cur + 1) % enabled.length];
      enabled.forEach((e) => e.removeAttribute("data-highlighted"));
      next.setAttribute("data-highlighted", "");
      next.focus();
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const prev = enabled[(cur - 1 + enabled.length) % enabled.length];
      enabled.forEach((e) => e.removeAttribute("data-highlighted"));
      prev.setAttribute("data-highlighted", "");
      prev.focus();
    } else if (ev.key === "Escape") {
      panel.setAttribute("data-open", "false");
      dispatchMenuEvent(def.id, "", def.triggerEventId, "close");
    }
  });

  if (searchInputEl && opts.autofocus) {
    queueMicrotask(() => searchInputEl.focus());
  }

  return panel;
}
