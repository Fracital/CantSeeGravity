/*
 * Verbatim Antigravity context menu registry and renderer.
 * Mirrors parity/dom/live_rip/context_menus.{html,json} verbatim (17 testids,
 * exact Base UI markup and Tailwind classes) and src/uikit/menus/csg_uikit_context_menus.c
 * across sidebar, chat, editor, files, and tabstrip surfaces.
 * Every actionable item dispatches a real action (clipboard, route, zoom, IPC, or CustomEvent).
 */
import { MENU_ICONS } from "./menu_icons.js";
import { MENU_REGISTRY, MENU_Z_INDEX } from "./menu_registry.js";

const CTX_ACTION_ICONS = Object.freeze({
  cut: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M760-120 480-400l-94 94q8 15 11 32t3 34q0 66-47 113T240-80q-66 0-113-47T80-240q0-66 47-113t113-47q17 0 34 3t32 11l94-94-94-94q-15 8-32 11t-34 3q-66 0-113-47T80-720q0-66 47-113t113-47q66 0 113 47t47 113q0 17-3 34t-11 32l494 494v40H760ZM600-520l-80-80 240-240h120v40L600-520ZM240-640q33 0 56.5-23.5T320-720q0-33-23.5-56.5T240-800q-33 0-56.5 23.5T160-720q0 33 23.5 56.5T240-640Zm240 160q8 0 14-6t6-14q0-8-6-14t-14-6q-8 0-14 6t-6 14q0 8 6 14t14 6ZM240-160q33 0 56.5-23.5T320-240q0-33-23.5-56.5T240-320q-33 0-56.5 23.5T160-240q0 33 23.5 56.5T240-160Z\"></path></svg>",
  paste: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h167q11-35 43-57.5T480-920q40 0 71.5 22.5T594-840h166q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560h-80v120H280v-120h-80v560Zm280-560q17 0 28.5-11.5T520-800q0-17-11.5-28.5T480-840q-17 0-28.5 11.5T440-800q0 17 11.5 28.5T480-760Z\"></path></svg>",
  select_all: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M280-280v-400h400v400H280Zm80-80h240v-240H360v240ZM120-760q0-33 23.5-56.5T200-840v80h-80Zm0 160v-80h80v80h-80Zm0 160v-80h80v80h-80Zm0 160v-80h80v80h-80Zm80 160q-33 0-56.5-23.5T120-200h80v80Zm80-640v-80h80v80h-80Zm0 640v-80h80v80h-80Zm160-640v-80h80v80h-80Zm0 640v-80h80v80h-80Zm160-640v-80h80v80h-80Zm0 640v-80h80v80h-80Zm160-640v-80q33 0 56.5 23.5T840-760h-80Zm0 160v-80h80v80h-80Zm0 160v-80h80v80h-80Zm0 160v-80h80v80h-80Zm0 160v-80h80q0 33-23.5 56.5T760-120Z\"></path></svg>",
  settings: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm70-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z\"></path></svg>",
  zoom_in: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Zm-40-60v-80h-80v-80h80v-80h80v80h80v80h-80v80h-80Z\"></path></svg>",
  zoom_out: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400ZM280-540v-80h200v80H280Z\"></path></svg>",
  zoom_reset: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M200-120q-33 0-56.5-23.5T120-200v-160h80v160h160v80H200Zm400 0v-80h160v-160h80v160q0 33-23.5 56.5T760-120H600ZM120-600v-160q0-33 23.5-56.5T200-840h160v80H200v160h-80Zm640 0v-160H600v-80h160q33 0 56.5 23.5T840-760v160h-80ZM480-320q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47Z\"></path></svg>",
  clear_all: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M120-280v-80h560v80H120Zm80-160v-80h560v80H200Zm80-160v-80h560v80H280Z\"></path></svg>",
  power: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-84 31.5-156.5T197-763l56 56q-44 44-68.5 102T160-480q0 134 93 227t227 93q134 0 227-93t93-227q0-67-24.5-125T707-707l56-56q54 54 85.5 126.5T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm-40-360v-440h80v440h-80Z\"></path></svg>",
  add_conv: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z\"></path></svg>",
  terminal: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Zm140-40-56-56 103-104-104-104 57-56 160 160-160 160Zm180 0v-80h240v80H480Z\"></path></svg>",
  arrow_up: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M440-160v-487L216-423l-56-57 320-320 320 320-56 57-224-224v487h-80Z\"></path></svg>",
  arrow_down: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M440-800v487L216-537l-56 57 320 320 320-320-56-57-224 224v-487h-80Z\"></path></svg>",
  ungroup: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M120-280v-520h520v520H120Zm80-80h360v-360H200v360Zm120 240v-80h440v-440h80v520H320Z\"></path></svg>",
  collapse: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"m356-160-56-56 180-180 180 180-56 56-124-124-124 124Zm124-404L300-744l56-56 124 124 124-124 56 56-180 180Z\"></path></svg>",
  file_text: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z\"></path></svg>"
});

function resolveMenuIcon(iconId) {
  if (!iconId) return null;
  return MENU_ICONS[iconId] || CTX_ACTION_ICONS[iconId] || null;
}

const TESTID_ATTR = "data-testid";
const POPUP_TESTID = "context-menu-popup";
const SUBMENU_POPUP_TESTID = "context-menu-submenu-popup";

const J2W_CTX_MENU_NODE = Object.freeze({
  contextMenuOpen: 611,
  actionSelect: 612,
  submenuOpen: 613
});
const J2W_EV_CLICK = 1 << 1;

function dispatchContextMenuJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

export const CLS_CTX_PANEL =
  "agy-overlay bg-card text-foreground rounded-[12px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col " +
  "gap-px scrollbar-none animate-slideIn origin-[var(--transform-origin)]";

export const CLS_CTX_ITEM =
  "agy-overlay-item w-full px-2 py-1 text-left text-compact " +
  "pointer-coarse:min-h-10 pointer-coarse:py-2 pointer-coarse:text-base " +
  "cursor-pointer data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 " +
  "outline-none no-focus-ring transition-colors select-none flex items-center " +
  "gap-1.5 rounded-md focus:bg-secondary focus:text-foreground";

export const CLS_CTX_SUBMENU_TRIGGER = CLS_CTX_ITEM + " justify-between";
export const CLS_CTX_SEP = "h-px my-1 bg-border -mx-1";

export const CLS_DROPDOWN_ITEM =
  "agy-overlay-item group w-full pr-2 pl-2 " +
  "[&:has(>svg:first-child)]:pl-1.5 [&:has(>[data-icon]:first-child)]:pl-1.5 " +
  "[&:has(>.material-symbols-outlined:first-child)]:pl-1.5 " +
  "text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed " +
  "outline-none no-focus-ring transition-colors select-none flex items-center " +
  "rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 " +
  "focus:bg-secondary focus:text-foreground " +
  "data-[highlighted]:bg-secondary data-[highlighted]:text-foreground " +
  "text-secondary-foreground";

export const CLS_DROPDOWN_SUBMENU_TRIGGER =
  "agy-overlay-item group w-full pr-2 pl-2 " +
  "[&:has(>svg:first-child)]:pl-1.5 [&:has(>[data-icon]:first-child)]:pl-1.5 " +
  "[&:has(>.material-symbols-outlined:first-child)]:pl-1.5 " +
  "text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed " +
  "outline-none no-focus-ring transition-colors select-none flex items-center " +
  "rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 " +
  "focus:bg-secondary focus:text-foreground " +
  "data-[highlighted]:bg-secondary data-[highlighted]:text-foreground " +
  "[&:has(>span:first-child>svg:first-child)]:pl-1.5 " +
  "[&:has(>span:first-child>[data-icon]:first-child)]:pl-1.5 " +
  "[&:has(>span:first-child>.material-symbols-outlined:first-child)]:pl-1.5 " +
  "text-secondary-foreground justify-between";

export const CONVERSATION_CONTEXT_MENU = Object.freeze({
  id: "conversation_context_menu",
  title: "Conversation Actions",
  targetAttr: "conversation-row",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 22, y: 209, w: 160, h: 305 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "conv_rename", testid: "conversation-rename-menu-item", kind: "action", label: "Rename", iconId: "pencil", action: "conv:rename", eventId: 1390 },
    { id: "conv_pin", testid: "conversation-pin-menu-item", kind: "action", label: "Unpin", iconId: "unpin", action: "conv:toggle_pin", eventId: 1391 },
    { id: "conv_mark_read", testid: "conversation-mark-read-menu-item", kind: "action", label: "Mark Unread", iconId: "mark_unread", action: "conv:mark_unread", eventId: 1392 },
    { id: "conv_sep_1", kind: "separator" },
    { id: "conv_open_new_tab", testid: "conversation-open-in-new-tab-menu-item", kind: "action", label: "Open in New Tab", iconId: "open_new_tab", action: "conv:open_new_tab", eventId: 1393 },
    { id: "conv_copy", testid: "conversation-copy-submenu", kind: "action", label: "Copy", iconId: "copy", hasSubmenu: true, submenuId: "conversation_copy_submenu", action: "conv:copy_submenu", eventId: 1394 },
    { id: "conv_fork", kind: "action", label: "Fork", iconId: "git_fork", hasSubmenu: true, submenuId: "conversation_fork_submenu", action: "conv:fork_submenu", eventId: 1395 },
    { id: "conv_split", testid: "conversation-split-submenu", kind: "action", label: "Split", iconId: "split_pane", hasSubmenu: true, submenuId: "conversation_split_submenu", action: "conv:split_submenu", eventId: 1396 },
    { id: "conv_sep_2", kind: "separator" },
    { id: "conv_stop", testid: "conversation-stop-menu-item", kind: "action", label: "Stop", iconId: "stop_circle", action: "conv:stop", eventId: 1399 },
    { id: "conv_archive", testid: "conversation-archive-menu-item", kind: "action", label: "Archive", iconId: "archive", action: "conv:archive", eventId: 1397 },
    { id: "conv_delete", testid: "conversation-delete-menu-item", kind: "action", label: "Delete", iconId: "trash", action: "conv:delete", eventId: 1398 }
  ])
});

export const TABSTRIP_FOLDER_GROUPS_SUBMENU = Object.freeze({
  id: "tabstrip_folder_groups_submenu",
  title: "Folder Groups",
  targetAttr: "tabstrip-folder-groups-sub",
  role: "menu",
  testid: SUBMENU_POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  itemCls: CLS_DROPDOWN_ITEM,
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 0, y: 0, w: 196, h: 36 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "tab_new_folder_group", kind: "action", label: "New Folder Group...", iconId: "folder_plus", action: "tab:new_folder_group", eventId: 1559 }
  ])
});

export const TABSTRIP_CONTEXT_MENU = Object.freeze({
  id: "tabstrip_context_menu",
  title: "Tab Actions",
  targetAttr: "tabstrip-tab",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  itemCls: CLS_DROPDOWN_ITEM,
  submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
  sepCls: "h-px bg-border my-1 -mx-1",
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 0, y: 36, w: 276, h: 288 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "tab_unsplit_only", kind: "action", label: "Unsplit to Only This Tab", iconId: "split_pane", action: "tab:unsplit_only", eventId: 1601 },
    { id: "tab_unsplit", kind: "action", label: "Unsplit", iconId: "split_pane", action: "tab:unsplit", eventId: 1602 },
    { id: "tab_sep_split", kind: "separator" },
    { id: "tab_rename", testid: "conversation-rename-menu-item", kind: "action", label: "Rename", iconId: "pencil", action: "tab:rename", eventId: 1550 },
    { id: "tab_unpin", testid: "conversation-pin-menu-item", kind: "action", label: "Unpin", iconId: "unpin", action: "tab:toggle_pin", eventId: 1551 },
    { id: "tab_archive", testid: "conversation-archive-menu-item", kind: "action", label: "Archive", iconId: "archive", action: "tab:archive", eventId: 1552 },
    { id: "tab_open_split_pane", kind: "action", label: "Open in Split Pane", iconId: "split_pane", action: "tab:open_split_pane", eventId: 1553 },
    { id: "tab_sep_mm", kind: "separator" },
    { id: "tab_move_mon_1", kind: "action", label: "Move to Monitor 1", iconId: "open_new_tab", action: "tab:move_monitor_1", eventId: 1603 },
    { id: "tab_move_mon_2", kind: "action", label: "Move to Monitor 2", iconId: "open_new_tab", action: "tab:move_monitor_2", eventId: 1604 },
    { id: "tab_sep_1", kind: "separator" },
    { id: "tab_open_all_split", kind: "action", label: "Open All Pinned in Split View (0)", iconId: "split_pane", action: "tab:open_all_split", eventId: 1554 },
    { id: "tab_open_all_monitors", kind: "action", label: "Open All Pinned Across 2 Monitors (0)", iconId: "open_new_tab", action: "tab:open_all_monitors", eventId: 1555 },
    { id: "tab_move_active_first", kind: "checkbox", role: "menuitemcheckbox", label: "Move Active Session First on Type", checked: false, action: "tab:toggle_move_active_first", eventId: 1556 },
    { id: "tab_sep_2", kind: "separator" },
    { id: "tab_folder_groups", kind: "action", label: "Folder Groups", iconId: "folder", hasSubmenu: true, submenuId: "tabstrip_folder_groups_submenu", action: "tab:folder_groups", eventId: 1557 },
    { id: "tab_sep_3", kind: "separator" },
    { id: "tab_delete", testid: "conversation-delete-menu-item", kind: "action", label: "Delete", iconId: "trash", action: "tab:delete", eventId: 1558 }
  ])
});

export const TABSTRIP_GROUP_COLORS = Object.freeze([
  Object.freeze({ id: "blue", hex: "#4285f4" }),
  Object.freeze({ id: "pink", hex: "#f43f5e" }),
  Object.freeze({ id: "green", hex: "#34a853" }),
  Object.freeze({ id: "amber", hex: "#fbbc04" }),
  Object.freeze({ id: "purple", hex: "#a855f7" }),
  Object.freeze({ id: "cyan", hex: "#06b6d4" }),
  Object.freeze({ id: "orange", hex: "#fb923c" }),
  Object.freeze({ id: "teal", hex: "#14b8a6" })
]);

export const TABSTRIP_BAR_CONTEXT_MENU = Object.freeze({
  id: "tabstrip_bar_context_menu",
  title: "Tab Bar Options",
  targetAttr: "tabstrip-bar",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL + " agy-ctx-menu",
  itemCls: CLS_DROPDOWN_ITEM,
  submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
  sepCls: "h-px bg-border my-1 -mx-1",
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 0, y: 36, w: 268, h: 332 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "bar_show_tabs", kind: "checkbox", role: "menuitemcheckbox", label: "Show Browser Tabs", checked: true, action: "tabbar:toggle_tabs", eventId: 1590 },
    { id: "bar_tabs_top", kind: "checkbox", role: "menuitemcheckbox", label: "Tabs on Top", checked: true, action: "tabbar:tabs_top", eventId: 1591 },
    { id: "bar_tabs_bottom", kind: "checkbox", role: "menuitemcheckbox", label: "Tabs on Bottom", checked: false, action: "tabbar:tabs_bottom", eventId: 1592 },
    { id: "bar_sep_1", kind: "separator" },
    { id: "bar_show_sidebar", kind: "checkbox", role: "menuitemcheckbox", label: "Show Sidebar", checked: true, action: "tabbar:toggle_sidebar", eventId: 1593 },
    { id: "bar_sidebar_left", kind: "checkbox", role: "menuitemcheckbox", label: "Sidebar Left", checked: true, action: "tabbar:sidebar_left", eventId: 1594 },
    { id: "bar_sidebar_right", kind: "checkbox", role: "menuitemcheckbox", label: "Sidebar Right", checked: false, action: "tabbar:sidebar_right", eventId: 1595 },
    { id: "bar_sep_2", kind: "separator" },
    { id: "tab_open_all_split", kind: "action", label: "Open All Pinned in Split View (0)", iconId: "split_pane", action: "tab:open_all_split", eventId: 1554 },
    { id: "tab_open_all_monitors", kind: "action", label: "Open All Pinned Across 2 Monitors (0)", iconId: "open_new_tab", action: "tab:open_all_monitors", eventId: 1555 },
    { id: "tab_move_active_first", kind: "checkbox", role: "menuitemcheckbox", label: "Move Active Session First on Type", checked: false, action: "tab:toggle_move_active_first", eventId: 1556 },
    { id: "bar_mm_bridge", kind: "checkbox", role: "menuitemcheckbox", label: "Multi-Monitor Bridge", checked: false, action: "tabbar:toggle_multimonitor", eventId: 1596 },
    { id: "bar_mm_settings", kind: "action", label: "Multi-Monitor Settings", iconId: "settings", action: "tabbar:open_multimonitor_settings", eventId: 1597 }
  ])
});

export const TABSTRIP_GROUP_CONTEXT_MENU = Object.freeze({
  id: "tabstrip_group_context_menu",
  title: "Folder Group Actions",
  targetAttr: "tabstrip-group",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL + " agy-ctx-menu",
  itemCls: CLS_DROPDOWN_ITEM,
  submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
  sepCls: "h-px bg-border my-1 -mx-1",
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 0, y: 36, w: 204, h: 132 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "grp_toggle_collapse", kind: "action", label: "Collapse", iconId: "collapse", action: "group:toggle_collapse", eventId: 1598 },
    { id: "grp_swatches", kind: "swatches", action: "group:set_color" },
    { id: "grp_rename", kind: "action", label: "Rename Group", iconId: "pencil", action: "group:rename", eventId: 1599 },
    { id: "grp_ungroup_all", kind: "action", label: "Ungroup All", iconId: "ungroup", action: "group:ungroup_all", eventId: 1600 }
  ])
});

export const FILE_LINK_CONTEXT_MENU = Object.freeze({
  id: "file_link_context_menu",
  title: "File Link Actions",
  targetAttr: "file-link",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 196, h: 92 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "flink_open", kind: "action", label: "Open File", iconId: "open_new_tab", action: "file_link:open", eventId: 1567 },
    { id: "flink_copy_path", kind: "action", label: "Copy Path", iconId: "copy", action: "file_link:copy_path", eventId: 1568 },
    { id: "flink_copy_rel", kind: "action", label: "Copy Relative Path", iconId: "copy", action: "file_link:copy_rel_path", eventId: 1569 }
  ])
});

export const FILES_CONTEXT_MENU = Object.freeze({
  id: "files_context_menu",
  title: "File Actions",
  targetAttr: "files-row",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 210, h: 224 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "file_open", kind: "action", label: "Open File", iconId: "open_new_tab", action: "files:open", eventId: 1560 },
    { id: "file_copy_rel", kind: "action", label: "Copy Relative Path", iconId: "copy", action: "files:copy_rel_path", eventId: 1561 },
    { id: "file_copy_abs", kind: "action", label: "Copy Full Path", iconId: "copy", action: "files:copy_abs_path", eventId: 1562 },
    { id: "file_sep_1", kind: "separator" },
    { id: "file_ask_agent", kind: "action", label: "Ask Agent About File", iconId: "at_sign", action: "files:ask_agent", eventId: 1563 },
    { id: "file_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder", action: "ipc:shell.reveal", eventId: 1564 },
    { id: "file_sep_2", kind: "separator" },
    { id: "file_rename", kind: "action", label: "Rename", iconId: "pencil", action: "files:rename", eventId: 1565 },
    { id: "file_delete", kind: "action", label: "Delete", iconId: "trash", destructive: true, action: "files:delete", eventId: 1566 }
  ])
});

export const PLUGINS_SUBMENU = Object.freeze({
  id: "plugins_submenu",
  title: "Plugins",
  targetAttr: "plugins-sub",
  role: "menu",
  testid: SUBMENU_POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 180, h: 63 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "plug_manage", kind: "action", label: "Manage Plugins", iconId: "plugins", action: "plugins:open", eventId: 1570 },
    { id: "plug_browse", kind: "action", label: "Browse Marketplace", iconId: "search", action: "plugins:marketplace", eventId: 1571 }
  ])
});

export const TITLEBAR_MORE_MENU = Object.freeze({
  id: "titlebar_more_menu",
  title: "More actions",
  targetAttr: "titlebar-more",
  role: "menu",
  testid: POPUP_TESTID,
  cls:
    "agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border " +
    "shadow-md outline-none no-focus-ring scrollbar-none flex flex-col " +
    "animate-slideIn origin-[var(--transform-origin)] p-1 gap-px min-w-[180px]",
  itemCls: CLS_DROPDOWN_ITEM,
  submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
  sepCls: "h-px bg-border my-1 -mx-1",
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 1545, y: 66, w: 180, h: 247 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "tb_rename", kind: "action", label: "Rename", iconId: "pencil", action: "conv:rename", eventId: 1580 },
    { id: "tb_pin", kind: "action", label: "Unpin", iconId: "unpin", action: "conv:toggle_pin", eventId: 1581 },
    { id: "tb_mark_read", testid: "titlebar-mark-read-menu-item", kind: "action", label: "Mark Unread", iconId: "mark_unread", action: "conv:mark_unread", eventId: 1582 },
    { id: "tb_archive", kind: "action", label: "Archive", iconId: "archive", action: "conv:archive", eventId: 1583 },
    { id: "tb_sep_1", kind: "separator" },
    { id: "tb_split", kind: "action", label: "Split", iconId: "split_pane", hasSubmenu: true, submenuId: "conversation_split_submenu", action: "conv:split_submenu", eventId: 1584 },
    { id: "tb_sep_2", kind: "separator" },
    { id: "tb_copy", kind: "action", label: "Copy", iconId: "copy", hasSubmenu: true, submenuId: "conversation_copy_submenu", action: "conv:copy_submenu", eventId: 1585 },
    { id: "tb_fork", kind: "action", label: "Fork", iconId: "git_fork", hasSubmenu: true, submenuId: "conversation_fork_submenu", action: "conv:fork_submenu", eventId: 1586 },
    { id: "tb_sep_3", kind: "separator" },
    { id: "tb_plugins", testid: "plugins-submenu-trigger", kind: "action", label: "Plugins", iconId: "plugins", hasSubmenu: true, submenuId: "plugins_submenu", action: "plugins:open", eventId: 1587 }
  ])
});

export const APP_LOGO_FILE_SUBMENU = Object.freeze({
  id: "app_logo_file_submenu",
  title: "File",
  targetAttr: "app-logo-file-sub",
  role: "menu",
  testid: SUBMENU_POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  itemCls: CLS_DROPDOWN_ITEM,
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 192, y: 38, w: 210, h: 120 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "app_new_conv", kind: "action", label: "New Conversation", shortcut: "Ctrl+Shift+O", iconId: "add_conv", action: "conv:new", eventId: 1401 },
    { id: "app_new_window", kind: "action", label: "New Window", shortcut: "Ctrl+Shift+N", iconId: "open_new_tab", action: "ipc:window.new", eventId: 1402 },
    { id: "app_open_folder", kind: "action", label: "Open Folder...", shortcut: "Ctrl+O", iconId: "folder", action: "ipc:dialog.open_folder", eventId: 1403 },
    { id: "app_settings", kind: "action", label: "Settings", shortcut: "Ctrl+,", iconId: "settings", action: "route:/settings", eventId: 1404 }
  ])
});

export const APP_LOGO_ZOOM_SUBMENU = Object.freeze({
  id: "app_logo_zoom_submenu",
  title: "Zoom",
  targetAttr: "app-logo-zoom-sub",
  role: "menu",
  testid: SUBMENU_POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  itemCls: CLS_DROPDOWN_ITEM,
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 192, y: 66, w: 180, h: 92 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "app_zoom_in", kind: "action", label: "Zoom In", shortcut: "Ctrl+=", iconId: "zoom_in", action: "ipc:hub-zoom-in", eventId: 1412 },
    { id: "app_zoom_out", kind: "action", label: "Zoom Out", shortcut: "Ctrl+-", iconId: "zoom_out", action: "ipc:hub-zoom-out", eventId: 1413 },
    { id: "app_reset_zoom", kind: "action", label: "Actual Size", shortcut: "Ctrl+0", iconId: "zoom_reset", action: "ipc:hub-reset-zoom", eventId: 1414 }
  ])
});

export const CONTEXT_MENU_REGISTRY = Object.freeze([
  Object.freeze({
    id: "app_logo_menu",
    title: "Application Menu",
    targetAttr: "app-logo",
    role: "menu",
    testid: POPUP_TESTID,
    cls:
      "agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border " +
      "shadow-md outline-none no-focus-ring scrollbar-none flex flex-col " +
      "animate-slideIn origin-[var(--transform-origin)] p-1 gap-px min-w-[180px]",
    itemCls: CLS_DROPDOWN_ITEM,
    submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
    sepCls: "h-px bg-border my-1 -mx-1",
    dropdownStyle: true,
    panelRect: Object.freeze({ x: 8, y: 38, w: 180, h: 100 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "app_file", kind: "action", label: "File", iconId: "file_text", hasSubmenu: true, submenuId: "app_logo_file_submenu", action: "menu:app_file", eventId: 1401 },
      { id: "app_zoom", kind: "action", label: "Zoom", iconId: "zoom_in", hasSubmenu: true, submenuId: "app_logo_zoom_submenu", action: "menu:app_zoom", eventId: 1412 },
      { id: "app_sep_1", kind: "separator" },
      { id: "app_version", kind: "header", label: "", cls: "px-2 py-1 text-xs font-semibold text-foreground select-none" }
    ])
  }),

  Object.freeze({
    id: "tray_context_menu",
    title: "System Tray",
    targetAttr: "tray",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 204, h: 132 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "tray_running_agents", kind: "action", label: "No agents running", disabled: true, eventId: 1420 },
      { id: "tray_sep_1", kind: "separator" },
      { id: "tray_toggle", kind: "action", label: "Toggle Darkmatter", iconId: "computer", action: "ipc:tray.toggle", eventId: 1421 },
      { id: "tray_wsl", kind: "action", label: "Connect to WSL", iconId: "terminal", hasSubmenu: true, submenuId: "wsl_distros_submenu", action: "ipc:wsl.list_distros", eventId: 1422 },
      { id: "tray_quit", kind: "action", label: "Quit", shortcut: "Ctrl+Q", iconId: "power", action: "ipc:app.quit", eventId: 1423 }
    ])
  }),

  Object.freeze({
    id: "chat_message_context_menu",
    title: "Message Actions",
    targetAttr: "chat-message",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 216, h: 224 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "msg_copy", kind: "action", label: "Copy Message", shortcut: "Ctrl+C", iconId: "copy", action: "chat:copy_message", eventId: 1430 },
      { id: "msg_copy_md", kind: "action", label: "Copy as Markdown", iconId: "copy", action: "chat:copy_markdown", eventId: 1431 },
      { id: "msg_quote_reply", kind: "action", label: "Quote Reply", iconId: "at_sign", action: "chat:quote_reply", eventId: 1432 },
      { id: "msg_sep_1", kind: "separator" },
      { id: "msg_retry", kind: "action", label: "Retry from Here", iconId: "refresh", action: "chat:retry_step", eventId: 1433 },
      { id: "msg_revert", kind: "action", label: "Revert to Here", iconId: "unpin", destructive: true, action: "chat:revert_step", eventId: 1434 },
      { id: "msg_fork", kind: "action", label: "Fork Conversation", iconId: "git_fork", hasSubmenu: true, submenuId: "conversation_fork_submenu", action: "chat:fork_step", eventId: 1435 }
    ])
  }),

  Object.freeze({
    id: "link_context_menu",
    title: "Link Actions",
    targetAttr: "link",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 224, h: 126 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "link_open_preview", kind: "action", label: "Open in Browser Pane", shortcut: "Default", iconId: "globe", action: "browser:open_pane", eventId: 1440 },
      { id: "link_open_external", kind: "action", label: "Open in System Browser", iconId: "open_new_tab", action: "ipc:shell.openExternal", eventId: 1441 },
      { id: "link_sep_1", kind: "separator" },
      { id: "link_copy_url", kind: "action", label: "Copy Link Address", iconId: "copy", action: "clipboard:copy_url", eventId: 1442 },
      { id: "link_bookmark", kind: "action", label: "Bookmark Link", iconId: "paperclip", action: "browser:bookmark_url", eventId: 1443 }
    ])
  }),

  Object.freeze({
    id: "markdown_table_menu",
    title: "Table Actions",
    targetAttr: "markdown-table",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 196, h: 66 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "tbl_copy_md", kind: "action", label: "Copy as Markdown", iconId: "copy", action: "table:copy_markdown", eventId: 1445 },
      { id: "tbl_width_full", kind: "action", label: "Expand to Full Width", iconId: "split_pane", action: "table:toggle_width", eventId: 1446 }
    ])
  }),

  Object.freeze({
    id: "media_overflow_menu",
    title: "Media Actions",
    targetAttr: "media",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 204, h: 120 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "media_open", kind: "action", label: "Open Full Size", iconId: "open_new_tab", action: "media:open_full", eventId: 1450 },
      { id: "media_copy", kind: "action", label: "Copy Image", iconId: "copy", action: "media:copy_image", eventId: 1451 },
      { id: "media_download", kind: "action", label: "Download", iconId: "paperclip", action: "media:download", eventId: 1452 },
      { id: "media_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder", action: "ipc:shell.reveal", eventId: 1453 }
    ])
  }),

  Object.freeze({
    id: "project_row_context_menu",
    title: "Project Actions",
    targetAttr: "project-row",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 224, h: 374 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "proj_sort_hdr", kind: "header", label: "Sort By" },
      { id: "proj_sort_upd", kind: "radio", label: "Last Updated", checked: true, role: "menuitemradio", action: "project:sort_updated", eventId: 1460 },
      { id: "proj_sort_prm", kind: "radio", label: "Last Prompt", checked: false, role: "menuitemradio", action: "project:sort_prompt", eventId: 1461 },
      { id: "proj_sort_man", kind: "radio", label: "Manual Order", checked: false, role: "menuitemradio", action: "project:sort_manual", eventId: 1462 },
      { id: "proj_sep_1", kind: "separator" },
      { id: "proj_pin", kind: "action", label: "Pin Project", iconId: "unpin", action: "project:toggle_pin", eventId: 1463 },
      { id: "proj_copy", kind: "action", label: "Copy Path", iconId: "copy", action: "project:copy_path", eventId: 1464 },
      { id: "proj_settings", kind: "action", label: "Project Settings", iconId: "settings", action: "route:/settings/project", eventId: 1465 },
      { id: "proj_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder", action: "ipc:shell.reveal", eventId: 1466 },
      { id: "proj_rename", kind: "action", label: "Rename", iconId: "pencil", action: "project:rename", eventId: 1467 },
      { id: "proj_move_up", kind: "action", label: "Move Up", iconId: "arrow_up", action: "project:move_up", eventId: 1468 },
      { id: "proj_move_down", kind: "action", label: "Move Down", iconId: "arrow_down", action: "project:move_down", eventId: 1469 },
      { id: "proj_archive", kind: "action", label: "Archive", iconId: "archive", action: "project:archive", eventId: 1470 },
      { id: "proj_delete", kind: "action", label: "Delete", iconId: "trash", destructive: true, action: "project:delete", eventId: 1471 }
    ])
  }),

  Object.freeze({
    id: "conversation_copy_submenu",
    title: "Copy",
    targetAttr: "conv-copy-sub",
    role: "menu",
    testid: SUBMENU_POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 160, h: 90 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "ccopy_name", testid: "conversation-copy-conversation-name", kind: "action", label: "Conversation Name", action: "conv:copy_name", eventId: 1475 },
      { id: "ccopy_id", testid: "conversation-copy-conversation-id", kind: "action", label: "Conversation ID", action: "conv:copy_id", eventId: 1476 },
      { id: "ccopy_project", testid: "conversation-copy-project-name", kind: "action", label: "Project Name", action: "conv:copy_project", eventId: 1477 }
    ])
  }),

  Object.freeze({
    id: "conversation_fork_submenu",
    title: "Fork",
    targetAttr: "conv-fork-sub",
    role: "menu",
    testid: SUBMENU_POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 160, h: 36 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "cfork_current", testid: "conversation-fork-fork-in-current-folder", kind: "action", label: "Fork in Current Folder", action: "conv:fork_current_folder", eventId: 1480 }
    ])
  }),

  Object.freeze({
    id: "conversation_split_submenu",
    title: "Split",
    targetAttr: "conv-split-sub",
    role: "menu",
    testid: SUBMENU_POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 160, h: 63 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "csplit_right", testid: "conversation-split-split-right", kind: "action", label: "Split Right", action: "conv:split_right", eventId: 1485 },
      { id: "csplit_down", testid: "conversation-split-split-down", kind: "action", label: "Split Down", action: "conv:split_down", eventId: 1487 }
    ])
  }),

  Object.freeze({
    id: "file_viewer_context_menu",
    title: "Editor Actions",
    targetAttr: "file-viewer",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 236, h: 224 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "fv_copy", kind: "action", label: "Copy", shortcut: "Ctrl+C", iconId: "copy", action: "editor:copy", eventId: 1490 },
      { id: "fv_copy_link", kind: "action", label: "Copy Line Link", iconId: "copy", action: "editor:copy_line_link", eventId: 1491 },
      { id: "fv_copy_path", kind: "action", label: "Copy Relative Path", iconId: "copy", action: "editor:copy_rel_path", eventId: 1492 },
      { id: "fv_sep_1", kind: "separator" },
      { id: "fv_ask_agent", kind: "action", label: "Ask Agent About Selection", iconId: "at_sign", action: "editor:ask_agent", eventId: 1493 },
      { id: "fv_open_ext", kind: "action", label: "Open in External Editor", iconId: "open_new_tab", action: "ipc:shell.openEditor", eventId: 1494 },
      { id: "fv_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder", action: "ipc:shell.reveal", eventId: 1495 },
      { id: "fv_sep_2", kind: "separator" },
      { id: "fv_word_wrap", kind: "checkbox", label: "Toggle Word Wrap", shortcut: "Alt+Z", checked: true, role: "menuitemcheckbox", action: "editor:toggle_wrap", eventId: 1496 }
    ])
  }),

  Object.freeze({
    id: "diff_view_context_menu",
    title: "Diff Actions",
    targetAttr: "diff-view",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 224, h: 196 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "diff_copy", kind: "action", label: "Copy Selected Lines", shortcut: "Ctrl+C", iconId: "copy", action: "diff:copy_lines", eventId: 1500 },
      { id: "diff_accept", kind: "action", label: "Accept Hunk", iconId: "check", action: "diff:accept_hunk", eventId: 1501 },
      { id: "diff_revert", kind: "action", label: "Revert Hunk", iconId: "unpin", destructive: true, action: "diff:revert_hunk", eventId: 1502 },
      { id: "diff_sep_1", kind: "separator" },
      { id: "diff_open_file", kind: "action", label: "Open File at Line", iconId: "open_new_tab", action: "diff:open_file", eventId: 1503 },
      { id: "diff_side_by", kind: "checkbox", label: "Side-by-Side Diff", checked: false, role: "menuitemcheckbox", action: "diff:toggle_split", eventId: 1504 },
      { id: "diff_ask_agent", kind: "action", label: "Ask Agent About Diff", iconId: "at_sign", action: "diff:ask_agent", eventId: 1505 }
    ])
  }),

  Object.freeze({
    id: "terminal_context_menu",
    title: "Terminal Actions",
    targetAttr: "terminal",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 216, h: 196 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "term_copy", kind: "action", label: "Copy", shortcut: "Ctrl+Shift+C", iconId: "copy", action: "terminal:copy", eventId: 1510 },
      { id: "term_paste", kind: "action", label: "Paste", shortcut: "Ctrl+Shift+V", iconId: "paste", action: "terminal:paste", eventId: 1511 },
      { id: "term_select", kind: "action", label: "Select All", shortcut: "Ctrl+Shift+A", iconId: "select_all", action: "terminal:select_all", eventId: 1512 },
      { id: "term_clear", kind: "action", label: "Clear Terminal", shortcut: "Ctrl+L", iconId: "clear_all", action: "terminal:clear", eventId: 1513 },
      { id: "term_sep_1", kind: "separator" },
      { id: "term_split", kind: "action", label: "Split Terminal", iconId: "split_pane", action: "terminal:split", eventId: 1514 },
      { id: "term_kill", kind: "action", label: "Kill Terminal", iconId: "trash", destructive: true, action: "terminal:kill", eventId: 1515 }
    ])
  }),

  Object.freeze({
    id: "tool_call_card_context_menu",
    title: "Tool Call Actions",
    targetAttr: "tool-call-card",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 224, h: 196 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "tool_copy_out", kind: "action", label: "Copy Command / Output", iconId: "copy", action: "tool:copy_output", eventId: 1520 },
      { id: "tool_open_art", kind: "action", label: "Open Artifact", iconId: "open_new_tab", action: "tool:open_artifact", eventId: 1521 },
      { id: "tool_open_pane", kind: "action", label: "Open in Browser Pane", iconId: "globe", action: "browser:open_pane", eventId: 1522 },
      { id: "tool_reveal", kind: "action", label: "Reveal Output File", iconId: "folder", action: "ipc:shell.reveal", eventId: 1523 },
      { id: "tool_sep_1", kind: "separator" },
      { id: "tool_rerun", kind: "action", label: "Re-run Tool", iconId: "refresh", action: "tool:rerun", eventId: 1524 },
      { id: "tool_ask_agent", kind: "action", label: "Ask Agent About Result", iconId: "at_sign", action: "tool:ask_agent", eventId: 1525 }
    ])
  }),

  Object.freeze({
    id: "agent_row_context_menu",
    title: "Agent Actions",
    targetAttr: "agent-row",
    role: "menu",
    testid: POPUP_TESTID,
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 236, h: 196 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "ag_switch", kind: "action", label: "Switch to Agent", iconId: "plugins", action: "agent:switch", eventId: 1530 },
      { id: "ag_open_tab", kind: "action", label: "Open Agent in New Tab", iconId: "open_new_tab", action: "agent:open_new_tab", eventId: 1531 },
      { id: "ag_new_personal", kind: "action", label: "New Personal Agent", iconId: "pencil", action: "agent:new_personal", eventId: 1532 },
      { id: "ag_new_team", kind: "action", label: "New Team Agent", iconId: "plugins", action: "agent:new_team", eventId: 1533 },
      { id: "ag_sep_1", kind: "separator" },
      { id: "ag_cancel", kind: "action", label: "Cancel Running Turn", iconId: "trash", destructive: true, action: "agent:cancel_turn", eventId: 1534 },
      { id: "ag_transcript", kind: "action", label: "Inspect Subagent Transcript", iconId: "info", action: "agent:inspect_transcript", eventId: 1535 }
    ])
  }),

  Object.freeze({
    id: "jj_worktree_menu",
    title: "Worktree Selector",
    targetAttr: "jj-worktree",
    role: "menu",
    testid: "jj-worktree-menu",
    cls: CLS_CTX_PANEL + " w-80",
    itemCls: CLS_DROPDOWN_ITEM,
    submenuTriggerCls: CLS_DROPDOWN_SUBMENU_TRIGGER,
    sepCls: "h-px bg-border my-1 -mx-1",
    dropdownStyle: true,
    panelRect: Object.freeze({ x: 0, y: 0, w: 320, h: 108 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "wt_local", kind: "action", label: "Local Checkout", iconId: "computer", checked: true, action: "worktree:select_local", eventId: 1540 },
      { id: "wt_new", kind: "action", label: "New Worktree", iconId: "call_split", action: "worktree:create_new", eventId: 1541 },
      { id: "wt_sep_1", kind: "separator" },
      { id: "wt_previous", testid: "jj-previous-worktrees-trigger", kind: "action", label: "Previous Worktrees", iconId: "history", hasSubmenu: true, submenuId: "jj_previous_worktrees_menu", action: "worktree:list_previous", eventId: 1542 }
    ])
  })
]);

export const JJ_PREVIOUS_WORKTREES_MENU = Object.freeze({
  id: "jj_previous_worktrees_menu",
  title: "Previous Worktrees",
  targetAttr: "jj-previous-worktrees-sub",
  role: "menu",
  testid: "jj-previous-worktrees-menu",
  cls: CLS_CTX_PANEL + " w-80 max-h-96",
  itemCls: CLS_DROPDOWN_ITEM,
  dropdownStyle: true,
  panelRect: Object.freeze({ x: 0, y: 0, w: 320, h: 36 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "wt_prev_empty", kind: "header", label: "No previous worktrees" }
  ])
});

export const WSL_DISTROS_SUBMENU = Object.freeze({
  id: "wsl_distros_submenu",
  title: "Connect to WSL",
  targetAttr: "wsl-distros-sub",
  role: "menu",
  testid: SUBMENU_POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 204, h: 36 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "wsl_empty", kind: "header", label: "No WSL distributions" }
  ])
});

export const PAGE_CONTEXT_MENU = Object.freeze({
  id: "page_context_menu",
  title: "Page Actions",
  targetAttr: "page",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 184, h: 98 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "page_copy", kind: "action", label: "Copy", shortcut: "Ctrl+C", iconId: "copy", action: "page:copy", eventId: 1610 },
    { id: "page_select_all", kind: "action", label: "Select All", shortcut: "Ctrl+A", iconId: "select_all", action: "page:select_all", eventId: 1611 },
    { id: "page_sep_1", kind: "separator" },
    { id: "page_reload", kind: "action", label: "Reload", shortcut: "Ctrl+R", iconId: "refresh", action: "page:reload", eventId: 1612 }
  ])
});

export const EDITABLE_CONTEXT_MENU = Object.freeze({
  id: "editable_context_menu",
  title: "Edit Actions",
  targetAttr: "editable",
  role: "menu",
  testid: POPUP_TESTID,
  cls: CLS_CTX_PANEL,
  panelRect: Object.freeze({ x: 0, y: 0, w: 184, h: 126 }),
  zIndex: MENU_Z_INDEX,
  items: Object.freeze([
    { id: "edit_cut", kind: "action", label: "Cut", shortcut: "Ctrl+X", iconId: "cut", action: "page:cut", eventId: 1613 },
    { id: "edit_copy", kind: "action", label: "Copy", shortcut: "Ctrl+C", iconId: "copy", action: "page:copy", eventId: 1614 },
    { id: "edit_paste", kind: "action", label: "Paste", shortcut: "Ctrl+V", iconId: "paste", action: "page:paste", eventId: 1615 },
    { id: "edit_sep_1", kind: "separator" },
    { id: "edit_select_all", kind: "action", label: "Select All", shortcut: "Ctrl+A", iconId: "select_all", action: "page:select_all", eventId: 1616 }
  ])
});

function clampNum(v, lo, hi) {
  if (hi < lo) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

export function computeRootMenuPlacement(
  triggerRect,
  panelW,
  panelH,
  viewportW,
  viewportH,
  preferredSide = "bottom",
  preferredAlign = "start",
  gap = 6,
  margin = 8
) {
  const vw = viewportW > 0 ? viewportW : 1440;
  const vh = viewportH > 0 ? viewportH : 900;
  const maxW = Math.max(120, vw - margin * 2);
  const maxH = Math.max(80, vh - margin * 2);
  const effW = Math.max(0, Math.min(panelW, maxW));
  const effH = Math.max(0, Math.min(panelH, maxH));
  const tr = triggerRect || { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const trLeft = typeof tr.left === "number" ? tr.left : (tr.x || 0);
  const trTop = typeof tr.top === "number" ? tr.top : (tr.y || 0);
  const trW = typeof tr.width === "number" ? tr.width : (tr.w || 0);
  const trH = typeof tr.height === "number" ? tr.height : (tr.h || 0);
  const trRight = typeof tr.right === "number" ? tr.right : trLeft + trW;
  const trBottom = typeof tr.bottom === "number" ? tr.bottom : trTop + trH;

  let side = preferredSide || "bottom";
  let align = preferredAlign || "start";
  let flippedX = false;
  let flippedY = false;
  let x = trLeft;
  let y = trBottom + gap;

  if (side === "center") {
    x = Math.round((vw - effW) / 2);
    y = Math.round((vh - effH) / 2);
  } else {
    const spaceBelow = vh - (trBottom + gap) - margin;
    const spaceAbove = trTop - gap - margin;
    if (side === "bottom" && effH > spaceBelow && spaceAbove > spaceBelow) {
      side = "top";
      flippedY = true;
    } else if (side === "top" && effH > spaceAbove && spaceBelow > spaceAbove) {
      side = "bottom";
      flippedY = true;
    }

    y = side === "top" ? trTop - effH - gap : trBottom + gap;

    if (align === "end") x = trRight - effW;
    else if (align === "center") x = trLeft + (trW - effW) / 2;
    else x = trLeft;

    if (x + effW > vw - margin && align === "start") {
      const altX = trRight - effW;
      if (altX >= margin) {
        x = altX;
        align = "end";
        flippedX = true;
      }
    } else if (x < margin && align === "end") {
      const altX = trLeft;
      if (altX + effW <= vw - margin) {
        x = altX;
        align = "start";
        flippedX = true;
      }
    }
  }

  return {
    left: Math.round(clampNum(x, margin, vw - effW - margin)),
    top: Math.round(clampNum(y, margin, vh - effH - margin)),
    maxWidth: Math.round(maxW),
    maxHeight: Math.round(maxH),
    side,
    align,
    flippedX,
    flippedY,
    scrollable: panelH > maxH
  };
}

export function computeSubmenuPlacement(
  parentRect,
  rowRect,
  subW,
  subH,
  viewportW,
  viewportH,
  preferredSide = "right",
  gap = 4,
  margin = 8
) {
  const vw = viewportW > 0 ? viewportW : 1440;
  const vh = viewportH > 0 ? viewportH : 900;
  const maxW = Math.max(120, vw - margin * 2);
  const maxH = Math.max(80, vh - margin * 2);
  const effW = Math.max(0, Math.min(subW, maxW));
  const effH = Math.max(0, Math.min(subH, maxH));
  const prLeft = typeof parentRect.left === "number" ? parentRect.left : (parentRect.x || 0);
  const prRight = typeof parentRect.right === "number" ? parentRect.right : prLeft + (parentRect.width || parentRect.w || 0);
  const rrTop = typeof rowRect.top === "number" ? rowRect.top : (rowRect.y || 0);
  const rrBottom = typeof rowRect.bottom === "number" ? rowRect.bottom : rrTop + (rowRect.height || rowRect.h || 0);

  let side = preferredSide === "left" ? "left" : "right";
  const spaceRight = vw - (prRight + gap) - margin;
  const spaceLeft = prLeft - gap - margin;
  let flippedX = false;
  let flippedY = false;

  if (side === "right" && effW > spaceRight && spaceLeft > spaceRight) {
    side = "left";
    flippedX = true;
  } else if (side === "left" && effW > spaceLeft && spaceRight > spaceLeft) {
    side = "right";
    flippedX = true;
  }

  const rawX = side === "left" ? prLeft - effW - gap : prRight + gap;
  let rawY = rrTop - 4;
  if (rawY + effH > vh - margin) {
    const flipY = rrBottom + 4 - effH;
    if (flipY >= margin) {
      rawY = flipY;
      flippedY = true;
    } else {
      rawY = vh - effH - margin;
    }
  }

  return {
    left: Math.round(clampNum(rawX, margin, vw - effW - margin)),
    top: Math.round(clampNum(rawY, margin, vh - effH - margin)),
    maxWidth: Math.round(maxW),
    maxHeight: Math.round(maxH),
    side,
    flippedX,
    flippedY,
    scrollable: subH > maxH
  };
}

const EXTRA_CONTEXT_MENUS = Object.freeze([
  CONVERSATION_CONTEXT_MENU,
  TABSTRIP_CONTEXT_MENU,
  TABSTRIP_BAR_CONTEXT_MENU,
  TABSTRIP_GROUP_CONTEXT_MENU,
  TABSTRIP_FOLDER_GROUPS_SUBMENU,
  FILE_LINK_CONTEXT_MENU,
  FILES_CONTEXT_MENU,
  PLUGINS_SUBMENU,
  TITLEBAR_MORE_MENU,
  APP_LOGO_FILE_SUBMENU,
  APP_LOGO_ZOOM_SUBMENU,
  JJ_PREVIOUS_WORKTREES_MENU,
  WSL_DISTROS_SUBMENU,
  PAGE_CONTEXT_MENU,
  EDITABLE_CONTEXT_MENU
]);

export const ALL_MENUS = Object.freeze([
  ...MENU_REGISTRY,
  ...CONTEXT_MENU_REGISTRY,
  ...EXTRA_CONTEXT_MENUS
]);

export function findContextMenuById(id) {
  return (
    EXTRA_CONTEXT_MENUS.find((m) => m.id === id) ||
    CONTEXT_MENU_REGISTRY.find((m) => m.id === id) ||
    null
  );
}

export function findContextMenuByTarget(targetAttr) {
  return (
    EXTRA_CONTEXT_MENUS.find((m) => m.targetAttr === targetAttr) ||
    CONTEXT_MENU_REGISTRY.find((m) => m.targetAttr === targetAttr) ||
    null
  );
}

const TABSTRIP_MOVE_FIRST_KEY = "csg.tabstrip.moveActiveFirstOnType";

export function getPinnedTabCount() {
  if (typeof document === "undefined") return 0;
  return document.querySelectorAll("#agy-browser-tabstrip .agy-tab").length;
}

export function getMoveActiveFirstOnType() {
  try {
    return typeof window !== "undefined" && window.localStorage?.getItem(TABSTRIP_MOVE_FIRST_KEY) === "1";
  } catch {
    return false;
  }
}

export function toggleMoveActiveFirstOnType() {
  const next = !getMoveActiveFirstOnType();
  try {
    if (typeof window !== "undefined") {
      window.localStorage?.setItem(TABSTRIP_MOVE_FIRST_KEY, next ? "1" : "0");
    }
  } catch {
    /* ignore storage errors */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("csg:tabstrip-move-first-changed", { detail: { enabled: next } }));
  }
  return next;
}

function parseFileLinkTarget(el) {
  if (!(el instanceof Element)) return { fileUri: "", filePath: "", fileRelPath: "" };
  const rawUri = el.getAttribute("data-file-uri") || el.getAttribute("href") || "";
  const noHash = rawUri.split("#")[0];
  let filePath = noHash.startsWith("file://") ? noHash.slice(7) : noHash;
  try {
    filePath = decodeURIComponent(filePath);
  } catch {
    /* keep raw */
  }
  const relMatch = filePath.match(/\/home\/dev\/src\/[^/]+\/(.+)$/);
  const fileRelPath = relMatch ? relMatch[1] : filePath;
  return { fileUri: rawUri, filePath, fileRelPath };
}

function getMenuApiBase() {
  if (typeof window === "undefined") return "";
  const configured =
    (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
    (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
    "";
  return configured ? configured.replace(/\/+$/, "") : "";
}

function postConversationApi(endpoint, payload) {
  if (typeof fetch !== "function") return;
  const base = getMenuApiBase();
  fetch(`${base}/api/conversations/${endpoint}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }).catch(() => {});
}

function copyTextWithFallback(text) {
  if (!text) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      } catch {}
    });
    return true;
  }
  if (typeof document !== "undefined" && typeof document.execCommand === "function") {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    } catch {}
  }
  return false;
}

function isTextInputEl(el) {
  return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
}

function insertTextIntoTarget(targetEl, text, savedStart, savedEnd, savedRange) {
  if (!targetEl || !targetEl.isConnected) return false;
  if (typeof targetEl.focus === "function") {
    try { targetEl.focus({ preventScroll: true }); } catch {}
  }
  if (isTextInputEl(targetEl)) {
    const val = String(targetEl.value || "");
    const s = typeof savedStart === "number" ? savedStart : (targetEl.selectionStart ?? val.length);
    const e = typeof savedEnd === "number" ? savedEnd : (targetEl.selectionEnd ?? s);
    targetEl.value = val.slice(0, s) + text + val.slice(e);
    const nextPos = s + text.length;
    if (typeof targetEl.setSelectionRange === "function") {
      try { targetEl.setSelectionRange(nextPos, nextPos); } catch {}
    }
    targetEl.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  if (targetEl.isContentEditable) {
    try {
      const sel = window.getSelection();
      let range = savedRange && targetEl.contains(savedRange.startContainer) ? savedRange.cloneRange() : null;
      if (!range && sel && sel.rangeCount > 0 && targetEl.contains(sel.anchorNode)) {
        range = sel.getRangeAt(0);
      }
      if (range) {
        range.deleteContents();
        const node = document.createTextNode(text);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } else {
        const node = document.createTextNode(text);
        targetEl.appendChild(node);
        if (sel) {
          const r = document.createRange();
          r.setStartAfter(node);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        }
      }
    } catch {
      targetEl.textContent = String(targetEl.textContent || "") + text;
    }
    targetEl.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  return false;
}

export function executeMenuAction(action, detail = {}) {
  if (!action) return false;
  const cid = String(detail.conversationId || detail.id || "").trim();
  const title = String(detail.conversationTitle || detail.targetText || "").trim();
  dispatchContextMenuJs2Wasm(J2W_CTX_MENU_NODE.actionSelect, J2W_EV_CLICK, {
    action: String(action),
    menuId: String(detail.menuId || ""),
    itemId: String(detail.itemId || ""),
    conversationId: cid
  });
  if (action === "file_link:open") {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("csg:open-file", {
          detail: {
            path: detail.filePath || "",
            uri: detail.fileUri || "",
            relPath: detail.fileRelPath || ""
          }
        })
      );
    }
  } else if (action === "file_link:copy_path") {
    const text = detail.filePath || detail.fileUri || "";
    if (text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
  } else if (action === "file_link:copy_rel_path") {
    const text = detail.fileRelPath || detail.filePath || "";
    if (text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
  } else if (action === "tab:toggle_move_active_first") {
    toggleMoveActiveFirstOnType();
  } else if (action === "tabbar:toggle_sidebar") {
    if (typeof document !== "undefined") {
      (document.getElementById("toggle-left-sidebar") || document.getElementById("sidebar-toggle"))?.click();
    }
  } else if (action === "tabbar:tabs_top" || action === "tabbar:tabs_bottom") {
    if (typeof document !== "undefined") {
      const pos = action === "tabbar:tabs_bottom" ? "bottom" : "top";
      const strip = document.getElementById("agy-browser-tabstrip");
      if (strip) { strip.hidden = false; strip.setAttribute("data-position", pos); }
    }
  } else if (action === "tabbar:toggle_tabs") {
    if (typeof document !== "undefined") {
      const strip = document.getElementById("agy-browser-tabstrip");
      if (strip) strip.hidden = !strip.hidden;
    }
  } else if (action === "tabbar:sidebar_left" || action === "tabbar:sidebar_right") {
    if (typeof document !== "undefined") {
      document.body.setAttribute("data-sidebar-position", action === "tabbar:sidebar_right" ? "right" : "left");
    }
  } else if (action === "tabbar:open_multimonitor_settings") {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { pane: "appearance" } }));
    }
  } else if (action === "conv:toggle_pin" || action === "tab:toggle_pin") {
    if (cid) {
      const nextPinned = detail.pinned === undefined ? false : !detail.pinned;
      postConversationApi("pin", { id: cid, pinned: nextPinned });
      if (!nextPinned && typeof document !== "undefined") {
        document.querySelectorAll(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`).forEach((el) => el.remove());
      }
    }
  } else if (action === "conv:archive" || action === "tab:archive") {
    if (cid) {
      postConversationApi("archive", { id: cid, archived: true });
      if (typeof document !== "undefined") {
        document.querySelectorAll(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`).forEach((el) => el.remove());
      }
    }
  } else if (action === "conv:delete" || action === "tab:delete") {
    if (cid) {
      const ok = typeof window !== "undefined" && typeof window.confirm === "function"
        ? window.confirm(`Delete "${title || cid}"?`)
        : true;
      if (ok) {
        postConversationApi("delete", { id: cid });
        if (typeof document !== "undefined") {
          document.querySelectorAll(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`).forEach((el) => el.remove());
        }
      }
    }
  } else if (action === "conv:rename" || action === "tab:rename") {
    if (cid && typeof window !== "undefined" && typeof window.prompt === "function") {
      const nextTitle = window.prompt("Rename conversation:", title);
      const trimmed = String(nextTitle || "").trim();
      if (trimmed && trimmed !== title) {
        postConversationApi("rename", { id: cid, title: trimmed });
        if (typeof document !== "undefined") {
          document.querySelectorAll(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"] .agy-tab-title`).forEach((el) => {
            el.textContent = trimmed;
          });
        }
      }
    }
  } else if (action === "conv:open_new_tab") {
    if (cid && typeof window !== "undefined") {
      window.open(`/?c=${encodeURIComponent(cid)}`, "_blank", "noopener,noreferrer");
    }
  } else if (action === "tab:open_split_pane" || action === "conv:split_right" || action === "conv:split_down") {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:open-split-pane", { detail: { action, conversationId: cid, ...detail } }));
    }
  } else if (action === "tab:close") {
    if (cid && typeof document !== "undefined") {
      document.querySelectorAll(`.agy-tab[data-conversation-id="${CSS.escape(cid)}"]`).forEach((el) => el.remove());
    }
  } else if (action === "browser:open_pane" || action === "ipc:shell.openExternal") {
    const href = String(detail.href || "").trim();
    if (/^https?:\/\//i.test(href) && typeof window !== "undefined") {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  } else if (action.startsWith("route:")) {
    const path = action.slice(6).trim();
    if (
      path &&
      path.startsWith("/") &&
      !path.startsWith("//") &&
      !path.startsWith("/\\") &&
      !/[\x00-\x1f\x7f]/.test(path) &&
      typeof window !== "undefined" &&
      window.history?.pushState
    ) {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  } else if (action.startsWith("url:")) {
    const targetUrl = action.slice(4).trim();
    if (
      /^https?:\/\//i.test(targetUrl) &&
      !/[\x00-\x1f\x7f]/.test(targetUrl) &&
      typeof window !== "undefined"
    ) {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    }
  } else if (
    action === "page:copy" ||
    action.endsWith(":copy") ||
    action.endsWith(":copy_message") ||
    action.endsWith(":copy_markdown") ||
    action.endsWith(":copy_url") ||
    action.endsWith(":copy_output") ||
    action === "conv:copy_name" ||
    action === "conv:copy_id" ||
    action === "conv:copy_project"
  ) {
    let text = "";
    if (action === "conv:copy_id") {
      text = detail.conversationId || detail.text || detail.targetText || "";
    } else if (action === "conv:copy_project") {
      text = detail.projectName || detail.text || detail.targetText || "";
    } else if (action === "conv:copy_name") {
      text = detail.conversationTitle || detail.text || detail.targetText || "";
    } else if (action.endsWith(":copy_url")) {
      text = detail.href || detail.text || detail.targetText || "";
    } else {
      text =
        detail.selectedText ||
        detail.text ||
        (typeof window !== "undefined" ? String(window.getSelection?.() || "") : "") ||
        detail.targetText ||
        "";
    }
    copyTextWithFallback(text);
  } else if (action === "page:reload" && typeof window !== "undefined") {
    window.location.reload();
  } else if (action === "page:select_all" && typeof document !== "undefined") {
    const target = (detail.sourceEl && detail.sourceEl.isConnected) ? detail.sourceEl : document.activeElement;
    if (target && typeof target.focus === "function") {
      try { target.focus({ preventScroll: true }); } catch {}
    }
    if (isTextInputEl(target) && typeof target.select === "function") {
      target.select();
    } else if (target && target.isContentEditable && typeof window !== "undefined") {
      try {
        const range = document.createRange();
        range.selectNodeContents(target);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch {}
    } else if (typeof document.execCommand === "function") {
      try { document.execCommand("selectAll"); } catch {}
    }
  } else if (action === "page:cut" && typeof document !== "undefined") {
    const target = (detail.sourceEl && detail.sourceEl.isConnected) ? detail.sourceEl : document.activeElement;
    if (isTextInputEl(target)) {
      const val = String(target.value || "");
      const s = typeof detail.selStart === "number" ? detail.selStart : (target.selectionStart ?? 0);
      const e = typeof detail.selEnd === "number" ? detail.selEnd : (target.selectionEnd ?? s);
      const cutText = e > s ? val.slice(s, e) : (detail.selectedText || "");
      if (cutText) {
        copyTextWithFallback(cutText);
        insertTextIntoTarget(target, "", s, e, null);
      }
    } else if (target && target.isContentEditable) {
      let cutText = detail.selectedText || "";
      let range = detail.selRange && target.contains(detail.selRange.startContainer) ? detail.selRange.cloneRange() : null;
      if (!range && typeof window !== "undefined") {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && target.contains(sel.anchorNode)) {
          range = sel.getRangeAt(0);
          if (!cutText) cutText = String(sel);
        }
      }
      if (cutText) {
        copyTextWithFallback(cutText);
        if (range) {
          if (typeof target.focus === "function") {
            try { target.focus({ preventScroll: true }); } catch {}
          }
          range.deleteContents();
          range.collapse(true);
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
          target.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    } else if (typeof document.execCommand === "function") {
      try { document.execCommand("cut"); } catch {}
    }
  } else if (action === "page:paste" && typeof document !== "undefined") {
    const target = (detail.sourceEl && detail.sourceEl.isConnected) ? detail.sourceEl : document.activeElement;
    const savedStart = detail.selStart;
    const savedEnd = detail.selEnd;
    const savedRange = detail.selRange;
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      void navigator.clipboard.readText().then((clip) => {
        if (typeof clip === "string" && clip.length > 0) {
          insertTextIntoTarget(target, clip, savedStart, savedEnd, savedRange);
        }
      }).catch(() => {});
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("csg:menu-action", { detail: { action, ...detail } }));
  }
  return true;
}

function resolveMenuTransformOrigin(side, align) {
  if (side === "top") {
    if (align === "end") return "bottom right";
    if (align === "center") return "bottom center";
    return "bottom left";
  }
  if (side === "left") return "right top";
  if (side === "right") return "left top";
  if (align === "end") return "top right";
  if (align === "center") return "top center";
  return "top left";
}

function makeVerbatimIconSpan(iconId) {
  const html = resolveMenuIcon(iconId);
  if (!html) return null;
  const span = document.createElement("span");
  span.className = "shrink-0 flex items-center";
  span.innerHTML = html;
  return span;
}

function buildVerbatimMenuPopup(def, opts = {}) {
  const isNested = !!opts.nested;
  const onClose = typeof opts.onClose === "function" ? opts.onClose : () => {};
  const contextDetail = opts.context || {};

  const popup = document.createElement("div");
  popup.setAttribute("data-side", isNested ? "right" : (opts.side || "bottom"));
  popup.setAttribute("data-align", opts.align || "start");
  if (isNested) {
    popup.setAttribute("data-closed", "");
    popup.setAttribute("data-nested", "");
  } else {
    popup.setAttribute("data-open", "");
  }
  popup.setAttribute("tabindex", "-1");
  popup.setAttribute("data-base-ui-focusable", "");
  popup.setAttribute("role", def.role || "menu");
  popup.setAttribute("aria-orientation", "vertical");
  const tid = def.testid || (isNested ? SUBMENU_POPUP_TESTID : POPUP_TESTID);
  if (tid) popup.setAttribute(TESTID_ATTR, tid);
  popup.className = def.cls || CLS_CTX_PANEL;
  popup.dataset.menuId = def.id;

  const openSubmenus = [];
  let activeSubmenuEntry = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let submenuOpenTimer = null;
  let submenuCloseTimer = null;
  let layoutRafId = 0;
  let layoutObserver = null;

  const clearSubmenuTimers = () => {
    if (submenuOpenTimer) {
      clearTimeout(submenuOpenTimer);
      submenuOpenTimer = null;
    }
    if (submenuCloseTimer) {
      clearTimeout(submenuCloseTimer);
      submenuCloseTimer = null;
    }
  };

  const repositionSubmenuEntry = (entry) => {
    if (!entry || !entry.wrap || entry.wrap.hasAttribute("hidden")) return;
    if (typeof window === "undefined") return;
    const parentRect = popup.getBoundingClientRect();
    const rowRect = entry.trigger.getBoundingClientRect();
    entry.parentRect = {
      left: parentRect.left,
      top: parentRect.top,
      right: parentRect.right,
      bottom: parentRect.bottom,
      width: parentRect.width,
      height: parentRect.height
    };
    entry.anchorRect = {
      left: rowRect.left,
      top: rowRect.top,
      right: rowRect.right,
      bottom: rowRect.bottom,
      width: rowRect.width,
      height: rowRect.height
    };
    const vw = window.visualViewport?.width || window.innerWidth || 1440;
    const vh = window.visualViewport?.height || window.innerHeight || 900;
    const subRect = entry.subPopup.getBoundingClientRect();
    const subW = subRect.width || entry.subDef?.panelRect?.w || 160;
    const subH = subRect.height || entry.subDef?.panelRect?.h || 90;
    const placed = computeSubmenuPlacement(parentRect, rowRect, subW, subH, vw, vh, "right", 4, 8);
    entry.subPopup.style.maxWidth = `${placed.maxWidth}px`;
    entry.subPopup.style.maxHeight = `${placed.maxHeight}px`;
    if (placed.scrollable) {
      entry.subPopup.style.overflowY = "auto";
    } else {
      entry.subPopup.style.overflowY = "";
    }
    const subOrigin = resolveMenuTransformOrigin(placed.side, "start");
    entry.wrap.setAttribute("data-side", placed.side);
    entry.subPopup.setAttribute("data-side", placed.side);
    entry.subPopup.style.setProperty("--transform-origin", subOrigin);
    entry.subPopup.style.transformOrigin = subOrigin;
    entry.wrap.style.left = `${placed.left}px`;
    entry.wrap.style.top = `${placed.top}px`;
    if (typeof entry.subPopup.__csgRepositionSubmenus === "function") {
      entry.subPopup.__csgRepositionSubmenus();
    }
  };

  const repositionOpenSubmenus = () => {
    for (const entry of openSubmenus) {
      if (!entry.wrap.hasAttribute("hidden")) {
        repositionSubmenuEntry(entry);
      }
    }
  };

  const repositionRootAndSubmenus = () => {
    if (layoutRafId) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(layoutRafId);
      layoutRafId = 0;
    }
    const host = popup.parentElement;
    if (host && host.dataset && host.dataset.rawX !== undefined) {
      clampContextMenuToViewport(host);
    } else {
      repositionOpenSubmenus();
    }
  };

  const scheduleReposition = () => {
    if (layoutRafId) return;
    if (typeof requestAnimationFrame === "function") {
      layoutRafId = requestAnimationFrame(() => {
        layoutRafId = 0;
        repositionRootAndSubmenus();
      });
    } else {
      repositionRootAndSubmenus();
    }
  };

  if (typeof window !== "undefined" && !isNested) {
    window.addEventListener("resize", repositionRootAndSubmenus);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
      window.visualViewport.addEventListener("resize", repositionRootAndSubmenus);
    }
    if (typeof ResizeObserver === "function") {
      layoutObserver = new ResizeObserver(scheduleReposition);
      const targets = [
        typeof document !== "undefined" ? document.body : null,
        typeof document !== "undefined" ? document.getElementById("main-sheet") : null,
        typeof document !== "undefined" ? document.getElementById("sidebar-pane-wrap") : null
      ];
      for (const t of targets) {
        if (t) {
          try { layoutObserver.observe(t); } catch {}
        }
      }
    }
  }

  const onPopupPointerMove = (ev) => {
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
  };
  if (typeof document !== "undefined" && !isNested) {
    document.addEventListener("pointermove", onPopupPointerMove, { passive: true });
  }

  const closeAllSubmenus = () => {
    clearSubmenuTimers();
    activeSubmenuEntry = null;
    for (const entry of openSubmenus) {
      if (typeof entry.subPopup.__csgCloseSubmenus === "function") {
        entry.subPopup.__csgCloseSubmenus();
      }
      entry.trigger.setAttribute("aria-expanded", "false");
      entry.wrap.setAttribute("hidden", "");
      entry.wrap.setAttribute("data-closed", "");
      entry.wrap.removeAttribute("data-open");
      entry.wrap.style.opacity = "0";
      entry.wrap.style.pointerEvents = "none";
      entry.wrap.style.left = "0px";
      entry.wrap.style.top = "0px";
      entry.wrap.style.transform = "translate(0px, 0px)";
      entry.subPopup.setAttribute("data-closed", "");
      entry.subPopup.removeAttribute("data-open");
      if (entry.wrap.parentElement !== popup && entry.anchorSibling) {
        popup.insertBefore(entry.wrap, entry.anchorSibling);
      }
    }
  };

  const isPointerTowardActiveSubmenu = (px, py) => {
    if (!activeSubmenuEntry) return false;
    const subRect = activeSubmenuEntry.subPopup.getBoundingClientRect();
    const rowRect = activeSubmenuEntry.trigger.getBoundingClientRect();
    if (!subRect.width || !subRect.height) return false;
    const side = activeSubmenuEntry.wrap.getAttribute("data-side") || "right";
    const edgeX = side === "left" ? subRect.right : subRect.left;
    const ax = side === "left" ? rowRect.left + 8 : rowRect.right - 8;
    const ay = rowRect.top + rowRect.height / 2;
    return pointInTriangle(
      px, py,
      ax, ay,
      edgeX, subRect.top - 10,
      edgeX, subRect.bottom + 10
    );
  };

  popup.__csgCloseSubmenus = closeAllSubmenus;
  popup.__csgRepositionSubmenus = repositionOpenSubmenus;
  popup.__csgHasOpenSubmenu = () => !!activeSubmenuEntry;
  popup.__csgCloseInnermostSubmenu = () => {
    if (!activeSubmenuEntry) return false;
    if (typeof activeSubmenuEntry.subPopup.__csgCloseInnermostSubmenu === "function" &&
        activeSubmenuEntry.subPopup.__csgCloseInnermostSubmenu()) {
      return true;
    }
    const trig = activeSubmenuEntry.trigger;
    closeAllSubmenus();
    if (trig && typeof trig.focus === "function") {
      trig.focus({ preventScroll: true });
      setHighlighted(trig);
    }
    return true;
  };
  popup.__csgCleanup = () => {
    clearSubmenuTimers();
    if (layoutRafId) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(layoutRafId);
      layoutRafId = 0;
    }
    if (layoutObserver) {
      layoutObserver.disconnect();
      layoutObserver = null;
    }
    if (typeof window !== "undefined" && !isNested) {
      window.removeEventListener("resize", repositionRootAndSubmenus);
      if (window.visualViewport && typeof window.visualViewport.removeEventListener === "function") {
        window.visualViewport.removeEventListener("resize", repositionRootAndSubmenus);
      }
    }
    if (typeof document !== "undefined" && !isNested) {
      document.removeEventListener("pointermove", onPopupPointerMove);
    }
    for (const entry of openSubmenus) {
      if (typeof entry.subPopup.__csgCleanup === "function") {
        entry.subPopup.__csgCleanup();
      }
    }
  };

  const pinnedCount = (def.id === "tabstrip_context_menu" || def.id === "tabstrip_bar_context_menu") ? getPinnedTabCount() : 0;
  const moveFirstEnabled = (def.id === "tabstrip_context_menu" || def.id === "tabstrip_bar_context_menu") ? getMoveActiveFirstOnType() : false;
  const focusableItems = [];
  const setHighlighted = (targetRow) => {
    for (const el of focusableItems) {
      if (el === targetRow) el.setAttribute("data-highlighted", "");
      else el.removeAttribute("data-highlighted");
    }
  };

  for (const item of def.items || []) {
    if (def.id === "tabstrip_context_menu") {
      const inSplit = !!contextDetail.inSplitView;
      const mmActive = !!contextDetail.multiMonitorActive;
      if ((item.id === "tab_unsplit_only" || item.id === "tab_unsplit" || item.id === "tab_sep_split") && !inSplit) {
        continue;
      }
      if (item.id === "tab_open_split_pane" && inSplit) {
        continue;
      }
      if ((item.id === "tab_sep_mm" || item.id === "tab_move_mon_1" || item.id === "tab_move_mon_2") && !mmActive) {
        continue;
      }
    }
    if (item.kind === "separator") {
      const sep = document.createElement("div");
      sep.setAttribute("data-orientation", "horizontal");
      sep.setAttribute("role", "separator");
      sep.setAttribute("aria-orientation", "horizontal");
      sep.className = def.sepCls || CLS_CTX_SEP;
      popup.appendChild(sep);
      continue;
    }

    if (item.kind === "header") {
      const hdr = document.createElement("div");
      hdr.setAttribute("role", "presentation");
      if (item.id) hdr.dataset.itemId = item.id;
      const isEmptyState = item.id === "wt_prev_empty" || item.id === "wsl_empty" || /_empty$/.test(item.id || "");
      hdr.className = item.cls || (
        isEmptyState
          ? "csg-menu-empty px-2 py-1 text-[13px] font-normal text-muted-foreground select-none"
          : "px-2 py-1 text-xs font-medium text-muted-foreground select-none"
      );
      if (item.id === "app_version") {
        const ver = String(
          (typeof window !== "undefined" &&
            ((window.__APP_CONFIG__ && window.__APP_CONFIG__.appVersion) ||
              window.__CSG_VERSION__ ||
              (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.appVersion) ||
              (typeof document !== "undefined" && document.querySelector('meta[name="csg-app-version"]')?.getAttribute("content")))) ||
            item.label ||
            ""
        ).trim();
        if (!ver) {
          if (popup.lastElementChild && popup.lastElementChild.getAttribute("role") === "separator") {
            popup.lastElementChild.remove();
          }
          continue;
        }
        hdr.className = item.cls || "px-2 py-1 text-xs font-semibold text-foreground select-none";
        hdr.style.fontWeight = "600";
        hdr.textContent = /^Version\s+/i.test(ver) ? ver : `Version ${ver}`;
        popup.appendChild(hdr);
        continue;
      }
      hdr.textContent = item.label || "";
      popup.appendChild(hdr);
      continue;
    }

    if (item.kind === "swatches") {
      const swatchRow = document.createElement("div");
      swatchRow.className = "agy-ctx-swatches";
      const activeColor = String(contextDetail.groupColor || "").toLowerCase();
      for (const c of TABSTRIP_GROUP_COLORS) {
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = "agy-ctx-swatch";
        sw.style.backgroundColor = c.hex;
        sw.dataset.color = c.id;
        sw.dataset.active = c.id === activeColor ? "1" : "0";
        sw.title = c.id;
        sw.setAttribute("aria-label", `Color ${c.id}`);
        sw.addEventListener("click", (ev) => {
          ev.stopPropagation();
          executeMenuAction(item.action || "group:set_color", {
            menuId: def.id,
            itemId: item.id,
            color: c.id,
            hex: c.hex,
            ...contextDetail
          });
          onClose();
        });
        swatchRow.appendChild(sw);
      }
      popup.appendChild(swatchRow);
      continue;
    }

    if (item.id === "conv_stop" && contextDetail.running === false) {
      continue;
    }

    let resolvedLabel = item.label || "";
    let resolvedChecked = !!item.checked;
    if (item.id === "conv_pin" || item.id === "tb_pin" || item.id === "tab_unpin") {
      if (contextDetail.pinned === false) resolvedLabel = "Pin";
      else if (contextDetail.pinned === true) resolvedLabel = "Unpin";
    } else if (item.id === "conv_mark_read" || item.id === "tb_mark_read") {
      if (contextDetail.unread === true) resolvedLabel = "Mark Read";
      else if (contextDetail.unread === false) resolvedLabel = "Mark Unread";
    } else if (item.id === "grp_toggle_collapse") {
      resolvedLabel = contextDetail.groupCollapsed ? "Expand" : "Collapse";
    }
    if (def.id === "tabstrip_context_menu" || def.id === "tabstrip_bar_context_menu") {
      if ((item.id === "tab_open_all_split" || item.id === "tab_open_all_monitors") && pinnedCount < 2) {
        continue;
      }
      if (item.id === "tab_open_all_split") {
        resolvedLabel = `Open All Pinned in Split View (${pinnedCount})`;
      } else if (item.id === "tab_open_all_monitors") {
        resolvedLabel = `Open All Pinned Across 2 Monitors (${pinnedCount})`;
      } else if (item.id === "tab_move_active_first") {
        resolvedChecked = moveFirstEnabled;
      }
    }
    if (def.id === "tabstrip_bar_context_menu") {
      const tabPos = contextDetail.tabBarPosition || "top";
      const tabEnabled = contextDetail.tabBarEnabled !== false;
      const sbVis = contextDetail.sidebarVisible !== false;
      const sbPos = contextDetail.sidebarPosition || "left";
      if (item.id === "bar_show_tabs") resolvedChecked = tabEnabled;
      else if (item.id === "bar_tabs_top") resolvedChecked = tabEnabled && tabPos === "top";
      else if (item.id === "bar_tabs_bottom") resolvedChecked = tabEnabled && tabPos === "bottom";
      else if (item.id === "bar_show_sidebar") resolvedChecked = sbVis;
      else if (item.id === "bar_sidebar_left") resolvedChecked = sbVis && sbPos === "left";
      else if (item.id === "bar_sidebar_right") resolvedChecked = sbVis && sbPos === "right";
      else if (item.id === "bar_mm_bridge") resolvedChecked = !!contextDetail.multiMonitorActive;
    }

    const isCheckbox = item.kind === "checkbox" || item.role === "menuitemcheckbox";
    const row = document.createElement(isCheckbox ? "button" : "div");
    if (isCheckbox) {
      row.type = "button";
      row.style.background = "transparent";
      row.style.border = "0";
    }
    row.setAttribute("role", item.role || (isCheckbox ? "menuitemcheckbox" : "menuitem"));
    row.setAttribute("tabindex", "-1");
    if (item.testid) row.setAttribute(TESTID_ATTR, item.testid);
    const itemCls = def.itemCls || CLS_CTX_ITEM;
    const subCls = def.submenuTriggerCls || CLS_CTX_SUBMENU_TRIGGER;
    row.className = item.hasSubmenu ? subCls : itemCls;
    row.dataset.itemId = item.id;
    if (item.destructive) {
      row.setAttribute("data-destructive", "true");
    }
    if (item.disabled) {
      row.setAttribute("aria-disabled", "true");
      row.setAttribute("data-disabled", "");
    }
    if (item.kind === "checkbox" || item.kind === "radio") {
      row.setAttribute("aria-checked", resolvedChecked ? "true" : "false");
    }

    if (item.hasSubmenu) {
      row.setAttribute("aria-haspopup", "menu");
      row.setAttribute("aria-expanded", "false");
      if (def.dropdownStyle) {
        const left = document.createElement("span");
        left.className = "flex items-center gap-1.5 min-w-0 flex-1 truncate";
        const iconHtml = resolveMenuIcon(item.iconId);
        if (iconHtml) {
          left.insertAdjacentHTML("beforeend", iconHtml);
        }
        const lbl = document.createElement("span");
        lbl.textContent = resolvedLabel;
        left.appendChild(lbl);
        row.appendChild(left);
        if (MENU_ICONS.chevron_right) {
          const chWrap = document.createElement("span");
          chWrap.className = "flex shrink-0 pl-1 opacity-50";
          chWrap.innerHTML = MENU_ICONS.chevron_right;
          row.appendChild(chWrap);
        }
      } else {
        const left = document.createElement("div");
        left.className = "flex items-center gap-1.5 min-w-0";
        const ic = makeVerbatimIconSpan(item.iconId);
        if (ic) left.appendChild(ic);
        const lbl = document.createElement("span");
        lbl.className = "truncate";
        lbl.textContent = resolvedLabel;
        left.appendChild(lbl);
        row.appendChild(left);
        if (MENU_ICONS.chevron_right_16) {
          row.insertAdjacentHTML("beforeend", MENU_ICONS.chevron_right_16);
        }
      }
    } else {
      if (def.dropdownStyle) {
        const left = document.createElement("span");
        left.className = "flex items-center gap-1.5 min-w-0 flex-1 truncate";
        const iconHtml = resolveMenuIcon(item.iconId);
        if (iconHtml) {
          left.insertAdjacentHTML("beforeend", iconHtml);
        }
        const lbl = document.createElement("span");
        lbl.className = "truncate";
        lbl.textContent = resolvedLabel;
        left.appendChild(lbl);
        row.appendChild(left);
      } else {
        const ic = makeVerbatimIconSpan(item.iconId);
        if (ic) row.appendChild(ic);
        const lbl = document.createElement("span");
        lbl.className = "truncate";
        lbl.textContent = resolvedLabel;
        row.appendChild(lbl);
      }
      if (item.shortcut) {
        const sc = document.createElement("kbd");
        sc.className = "csg-ctx-shortcut ml-auto pl-4 text-xs text-muted-foreground";
        sc.textContent = item.shortcut;
        row.appendChild(sc);
      }
      if ((isCheckbox || resolvedChecked) && MENU_ICONS.check) {
        const ck = document.createElement("span");
        ck.className = "shrink-0 flex items-center ml-auto";
        ck.setAttribute("aria-hidden", "true");
        ck.style.opacity = resolvedChecked ? "1" : "0";
        ck.innerHTML = MENU_ICONS.check;
        row.appendChild(ck);
      }
    }

    focusableItems.push(row);
    popup.appendChild(row);

    const subDef = item.hasSubmenu && item.submenuId ? findContextMenuById(item.submenuId) : null;
    if (subDef) {
      const wrap = document.createElement("div");
      wrap.setAttribute("data-closed", "");
      wrap.setAttribute("data-side", "right");
      wrap.setAttribute("data-align", "start");
      wrap.setAttribute("data-nested", "");
      wrap.setAttribute("role", "presentation");
      wrap.setAttribute("hidden", "");
      wrap.className = "z-[8000]";
      wrap.style.position = "fixed";
      wrap.style.left = "0px";
      wrap.style.top = "0px";
      wrap.style.opacity = "0";
      wrap.style.pointerEvents = "none";
      wrap.style.transform = "translate(0px, 0px)";

      const subPopup = buildVerbatimMenuPopup(subDef, {
        nested: true,
        onClose,
        context: contextDetail
      });
      wrap.appendChild(subPopup);
      popup.appendChild(wrap);

      const entry = { trigger: row, wrap, subPopup, subDef, anchorSibling: null, anchorRect: null, parentRect: null };
      openSubmenus.push(entry);

      const openThisSubmenu = () => {
        clearSubmenuTimers();
        const wasExpanded = row.getAttribute("aria-expanded") === "true";
        closeAllSubmenus();
        if (!entry.anchorSibling) entry.anchorSibling = wrap.nextSibling;
        const host = popup.parentElement;
        if (host && wrap.parentElement !== host) {
          host.appendChild(wrap);
        }
        wrap.removeAttribute("hidden");
        wrap.removeAttribute("data-closed");
        wrap.setAttribute("data-open", "");
        wrap.style.opacity = "1";
        wrap.style.pointerEvents = "auto";
        wrap.style.transform = "none";
        subPopup.removeAttribute("data-closed");
        subPopup.setAttribute("data-open", "");
        if (typeof window !== "undefined" && (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
          subPopup.style.animation = "none";
          void subPopup.offsetWidth;
          subPopup.style.animation = "";
        }
        wrap.style.zIndex = String((def.zIndex || MENU_Z_INDEX) + 10);
        repositionSubmenuEntry(entry);
        row.setAttribute("aria-expanded", "true");
        activeSubmenuEntry = entry;
        if (!wasExpanded) {
          dispatchContextMenuJs2Wasm(J2W_CTX_MENU_NODE.submenuOpen, J2W_EV_CLICK, {
            menuId: String(def.id || ""),
            itemId: String(item.id || ""),
            submenuId: String(subDef.id || "")
          });
        }
      };

      subPopup.addEventListener("pointerenter", () => {
        clearSubmenuTimers();
      });
      row.addEventListener("pointerenter", (ev) => {
        if (item.disabled) return;
        setHighlighted(row);
        if (activeSubmenuEntry && activeSubmenuEntry !== entry) {
          const px = typeof ev.clientX === "number" ? ev.clientX : lastPointerX;
          const py = typeof ev.clientY === "number" ? ev.clientY : lastPointerY;
          if (isPointerTowardActiveSubmenu(px, py)) {
            if (submenuCloseTimer) clearTimeout(submenuCloseTimer);
            submenuCloseTimer = setTimeout(() => {
              submenuCloseTimer = null;
              openThisSubmenu();
            }, 220);
            return;
          }
          if (submenuOpenTimer) clearTimeout(submenuOpenTimer);
          submenuOpenTimer = setTimeout(() => {
            submenuOpenTimer = null;
            openThisSubmenu();
          }, 60);
          return;
        }
        openThisSubmenu();
      });
      row.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (item.disabled) return;
        setHighlighted(row);
        openThisSubmenu();
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          ev.stopPropagation();
          setHighlighted(row);
          openThisSubmenu();
          const firstSub = subPopup.querySelector("[role='menuitem']:not([aria-disabled='true']), [role='menuitemcheckbox']:not([aria-disabled='true']), [role='menuitemradio']:not([aria-disabled='true'])");
          if (firstSub) firstSub.focus({ preventScroll: true });
        }
      });
      subPopup.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          ev.stopPropagation();
          closeAllSubmenus();
          row.focus({ preventScroll: true });
          setHighlighted(row);
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeAllSubmenus();
          row.focus({ preventScroll: true });
          setHighlighted(row);
        }
      });
    } else {
      row.addEventListener("pointerenter", (ev) => {
        const px = typeof ev.clientX === "number" ? ev.clientX : lastPointerX;
        const py = typeof ev.clientY === "number" ? ev.clientY : lastPointerY;
        if (activeSubmenuEntry && isPointerTowardActiveSubmenu(px, py)) {
          if (submenuCloseTimer) clearTimeout(submenuCloseTimer);
          submenuCloseTimer = setTimeout(() => {
            submenuCloseTimer = null;
            closeAllSubmenus();
            if (!item.disabled) {
              setHighlighted(row);
              row.focus({ preventScroll: true });
            }
          }, 260);
          return;
        }
        closeAllSubmenus();
        if (!item.disabled) {
          setHighlighted(row);
          row.focus({ preventScroll: true });
        }
      });
      row.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (item.disabled) return;
        if (item.action) {
          executeMenuAction(item.action, {
            menuId: def.id,
            itemId: item.id,
            label: item.label || "",
            eventId: item.eventId || 0,
            ...contextDetail
          });
        }
        onClose();
      });
    }
  }

  popup.addEventListener("keydown", (ev) => {
    const enabled = focusableItems.filter((el) => el.getAttribute("aria-disabled") !== "true");
    if (!enabled.length) return;
    const cur = enabled.indexOf(document.activeElement);
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      const next = enabled[(cur + 1) % enabled.length];
      setHighlighted(next);
      next.focus({ preventScroll: true });
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const prev = enabled[(cur - 1 + enabled.length) % enabled.length];
      setHighlighted(prev);
      prev.focus({ preventScroll: true });
    } else if (ev.key === "Tab") {
      ev.preventDefault();
      ev.stopPropagation();
      const step = ev.shiftKey ? -1 : 1;
      const nextIdx = cur < 0 ? (ev.shiftKey ? enabled.length - 1 : 0) : (cur + step + enabled.length) % enabled.length;
      const target = enabled[nextIdx];
      setHighlighted(target);
      target.focus({ preventScroll: true });
    } else if (ev.key === "Home") {
      ev.preventDefault();
      setHighlighted(enabled[0]);
      enabled[0].focus({ preventScroll: true });
    } else if (ev.key === "End") {
      ev.preventDefault();
      const last = enabled[enabled.length - 1];
      setHighlighted(last);
      last.focus({ preventScroll: true });
    } else if (ev.key === "Enter" || ev.key === " ") {
      if (cur >= 0) {
        ev.preventDefault();
        enabled[cur].click();
      }
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (popup.__csgCloseInnermostSubmenu?.()) return;
      onClose();
    }
  });

  return popup;
}

export function renderContextMenu(def, opts = {}) {
  const positioner = document.createElement("div");
  positioner.setAttribute("role", "presentation");
  positioner.setAttribute("data-side", opts.side || "bottom");
  positioner.setAttribute("data-align", opts.align || "start");
  positioner.setAttribute("data-open", "");
  positioner.style.position = "fixed";
  positioner.style.zIndex = String(def.zIndex || MENU_Z_INDEX);

  const vw = typeof window !== "undefined" ? (window.visualViewport?.width || window.innerWidth) : 1440;
  const vh = typeof window !== "undefined" ? (window.visualViewport?.height || window.innerHeight) : 900;
  const w = def.panelRect?.w || 160;
  const h = def.panelRect?.h || 240;
  const rawX = typeof opts.x === "number" ? opts.x : (def.panelRect?.x || 22);
  const rawY = typeof opts.y === "number" ? opts.y : (def.panelRect?.y || 209);
  const anchorEl = opts.anchorEl || opts.context?.anchorEl || null;
  const anchorRect = anchorEl && anchorEl.isConnected && typeof anchorEl.getBoundingClientRect === "function"
    ? anchorEl.getBoundingClientRect()
    : (opts.anchorRect || opts.context?.anchorRect || null);
  const triggerRect = anchorRect || { left: rawX, top: rawY, width: 0, height: 0, right: rawX, bottom: rawY };
  const initialGap = anchorRect ? 6 : 0;
  const placed = computeRootMenuPlacement(
    triggerRect,
    w,
    h,
    vw,
    vh,
    opts.side || "bottom",
    opts.align || "start",
    initialGap,
    8
  );
  const origin = resolveMenuTransformOrigin(placed.side, placed.align);
  positioner.style.left = `${placed.left}px`;
  positioner.style.top = `${placed.top}px`;
  positioner.setAttribute("data-side", placed.side);
  positioner.setAttribute("data-align", placed.align);
  positioner.style.setProperty("--transform-origin", origin);
  positioner.style.transformOrigin = origin;

  const popup = buildVerbatimMenuPopup(def, opts);
  popup.setAttribute("data-side", placed.side);
  popup.setAttribute("data-align", placed.align);
  popup.style.setProperty("--transform-origin", origin);
  popup.style.transformOrigin = origin;
  positioner.appendChild(popup);
  positioner.dataset.rawX = String(rawX);
  positioner.dataset.rawY = String(rawY);
  positioner.__csgAnchorEl = opts.anchorEl || opts.context?.anchorEl || null;
  positioner.__csgAnchorRect = opts.anchorRect || opts.context?.anchorRect || {
    left: rawX,
    top: rawY,
    width: 0,
    height: 0,
    right: rawX,
    bottom: rawY
  };
  positioner.__csgReposition = () => clampContextMenuToViewport(positioner);
  positioner.__csgCleanup = () => {
    if (typeof popup.__csgCleanup === "function") popup.__csgCleanup();
  };
  positioner.__csgCloseInnermostSubmenu = () => {
    return typeof popup.__csgCloseInnermostSubmenu === "function"
      ? popup.__csgCloseInnermostSubmenu()
      : false;
  };
  return positioner;
}

export function clampContextMenuToViewport(positioner) {
  if (!positioner || typeof window === "undefined") return;
  const popup = positioner.firstElementChild;
  if (!popup) return;
  const vw = window.visualViewport?.width || window.innerWidth || 1440;
  const vh = window.visualViewport?.height || window.innerHeight || 900;
  const maxW = Math.max(120, vw - 16);
  const maxH = Math.max(80, vh - 16);
  popup.style.maxWidth = `${maxW}px`;
  popup.style.maxHeight = `${maxH}px`;
  if (popup.scrollHeight > maxH) {
    popup.style.overflowY = "auto";
  } else {
    popup.style.overflowY = "";
  }
  const rect = popup.getBoundingClientRect();
  let triggerRect;
  const anchorEl = positioner.__csgAnchorEl;
  if (anchorEl && anchorEl.isConnected && typeof anchorEl.getBoundingClientRect === "function") {
    const ar = anchorEl.getBoundingClientRect();
    triggerRect = {
      left: ar.left,
      top: ar.top,
      width: ar.width,
      height: ar.height,
      right: ar.right,
      bottom: ar.bottom
    };
    positioner.__csgAnchorRect = triggerRect;
  } else if (positioner.__csgAnchorRect && typeof positioner.__csgAnchorRect.left === "number") {
    triggerRect = positioner.__csgAnchorRect;
  } else {
    const rawX = Number(positioner.dataset.rawX);
    const rawY = Number(positioner.dataset.rawY);
    const baseX = Number.isFinite(rawX) ? rawX : rect.left;
    const baseY = Number.isFinite(rawY) ? rawY : rect.top;
    triggerRect = { left: baseX, top: baseY, width: 0, height: 0, right: baseX, bottom: baseY };
  }
  const gap = anchorEl && anchorEl.isConnected ? 6 : 0;
  const placed = computeRootMenuPlacement(
    triggerRect,
    rect.width,
    rect.height,
    vw,
    vh,
    positioner.getAttribute("data-side") || "bottom",
    positioner.getAttribute("data-align") || "start",
    gap,
    8
  );
  const origin = resolveMenuTransformOrigin(placed.side, placed.align);
  positioner.style.left = `${placed.left}px`;
  positioner.style.top = `${placed.top}px`;
  positioner.setAttribute("data-side", placed.side);
  positioner.setAttribute("data-align", placed.align);
  positioner.style.setProperty("--transform-origin", origin);
  positioner.style.transformOrigin = origin;
  popup.setAttribute("data-side", placed.side);
  popup.setAttribute("data-align", placed.align);
  popup.style.setProperty("--transform-origin", origin);
  popup.style.transformOrigin = origin;
  if (typeof popup.__csgRepositionSubmenus === "function") {
    popup.__csgRepositionSubmenus();
  }
}

function resolveContextMenuForElement(el) {
  const startEl = el instanceof Element ? el : (el && el.parentElement instanceof Element ? el.parentElement : null);
  if (!startEl) return null;

  const explicit = startEl.closest("[data-ctx-target]");
  if (explicit) {
    const def = findContextMenuByTarget(explicit.getAttribute("data-ctx-target"));
    if (def) return { def, host: explicit };
  }

  let cur = startEl;
  while (cur && cur !== document.body) {
    if (cur.tagName === "A") {
      const href = cur.getAttribute("href") || "";
      if (cur.classList.contains("csg-file-link") || cur.hasAttribute("data-file-uri") || href.startsWith("file://")) {
        return { def: FILE_LINK_CONTEXT_MENU, host: cur };
      }
      if (/^https?:\/\//i.test(href)) {
        return { def: findContextMenuById("link_context_menu"), host: cur };
      }
    }
    const tid = cur.getAttribute(TESTID_ATTR) || "";
    if (cur.hasAttribute("data-project-row") || cur.getAttribute("data-action") === "project-kebab" || (cur.closest && cur.closest('[data-project-row="true"]'))) {
      const projHost = cur.closest ? (cur.closest('[data-project-row="true"]') || cur) : cur;
      return { def: findContextMenuById("project_row_context_menu"), host: projHost };
    }
    if (tid === "conversation-row-sidebar" || cur.classList.contains("agy-sidebar-row") || cur.classList.contains("csg-sidebar-row")) {
      return { def: CONVERSATION_CONTEXT_MENU, host: cur };
    }
    if (cur.classList.contains("agy-tab") && cur.closest("#agy-browser-tabstrip")) {
      return { def: TABSTRIP_CONTEXT_MENU, host: cur };
    }
    if ((cur.classList.contains("agy-tab-group-pill") || cur.classList.contains("agy-tab-group") || cur.hasAttribute("data-group-id")) && cur.closest("#agy-browser-tabstrip")) {
      return { def: TABSTRIP_GROUP_CONTEXT_MENU, host: cur };
    }
    if (cur.id === "agy-browser-tabstrip" || cur.classList.contains("agy-tabstrip-tabs")) {
      return { def: TABSTRIP_BAR_CONTEXT_MENU, host: cur };
    }
    if (cur.tagName === "BUTTON" && cur.closest("#csg-projects-list")) {
      return { def: findContextMenuById("project_row_context_menu"), host: cur };
    }
    if (
      cur.getAttribute("data-ctx-target") === "chat-message" ||
      tid === "agent-response" ||
      tid === "user-message" ||
      cur.classList.contains("agy-user-bubble") ||
      cur.classList.contains("csg-msg") ||
      cur.classList.contains("csg-msg-user") ||
      cur.classList.contains("csg-msg-assistant")
    ) {
      return { def: findContextMenuById("chat_message_context_menu"), host: cur };
    }
    if (cur.classList.contains("csg-tool-group-collapsible") || cur.hasAttribute("data-tool-call")) {
      return { def: findContextMenuById("tool_call_card_context_menu"), host: cur };
    }
    if (cur.classList.contains("csg-files-tree") || cur.getAttribute("data-surface") === "files") {
      return { def: FILES_CONTEXT_MENU, host: cur };
    }
    if (cur.classList.contains("csg-diff-view") || cur.getAttribute("data-surface") === "diff") {
      return { def: findContextMenuById("diff_view_context_menu"), host: cur };
    }
    if (cur.classList.contains("csg-file-viewer") || cur.classList.contains("monaco-editor") || cur.getAttribute("data-surface") === "editor") {
      return { def: findContextMenuById("file_viewer_context_menu"), host: cur };
    }
    if (cur.classList.contains("csg-terminal") || cur.classList.contains("xterm") || cur.getAttribute("data-surface") === "terminal") {
      return { def: findContextMenuById("terminal_context_menu"), host: cur };
    }
    if (cur.classList.contains("csg-agent-row") || cur.hasAttribute("data-agent-row")) {
      return { def: findContextMenuById("agent_row_context_menu"), host: cur };
    }
    if (cur.tagName === "TABLE") {
      return { def: findContextMenuById("markdown_table_menu"), host: cur };
    }
    if (cur.tagName === "IMG" && (cur.classList.contains("csg-att-thumb") || cur.hasAttribute("data-media"))) {
      return { def: findContextMenuById("media_overflow_menu"), host: cur };
    }
    cur = cur.parentElement;
  }

  if (
    startEl.tagName === "INPUT" ||
    startEl.tagName === "TEXTAREA" ||
    startEl.isContentEditable
  ) {
    return { def: EDITABLE_CONTEXT_MENU, host: startEl };
  }

  return { def: PAGE_CONTEXT_MENU, host: startEl };
}

export function bindContextMenus(rootEl = document.body) {
  let activeEl = null;
  let lastTriggerEl = null;
  const close = (opts = {}) => {
    if (activeEl) {
      if (typeof activeEl.__csgCleanup === "function") activeEl.__csgCleanup();
      activeEl.remove();
      activeEl = null;
    }
    if (opts && opts.restoreFocus && lastTriggerEl && lastTriggerEl.isConnected && typeof lastTriggerEl.focus === "function") {
      try { lastTriggerEl.focus({ preventScroll: true }); } catch {}
    }
    lastTriggerEl = null;
    if (typeof window !== "undefined") {
      try { window.CSGOverlayCoordinator?.release?.("context-menus"); } catch {}
    }
  };

  const open = (menuIdOrDef, x, y, context = {}) => {
    const def = typeof menuIdOrDef === "string" ? findContextMenuById(menuIdOrDef) : menuIdOrDef;
    if (!def) return null;
    close();
    if (typeof window !== "undefined") {
      try { window.CSGOverlayCoordinator?.claim?.("context-menus", () => close()); } catch {}
      try { window.CsgMenusRuntime?.closeActiveMenu?.(); } catch {}
      try { window.CSGProfileDropdown?.close?.(); } catch {}
    }
    const acctMenu = document.getElementById("agy-account-menu");
    if (acctMenu) {
      if (acctMenu.dataset.owner === "ui-accounts") acctMenu.hidden = true;
      else acctMenu.remove();
    }
    const acctBtn = document.getElementById("sidebar-account-footer-button");
    if (acctBtn) acctBtn.setAttribute("aria-expanded", "false");
    for (const pop of document.querySelectorAll(".csg-popover-menu, .csg-menu-surface")) pop.remove();
    lastTriggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const pos = renderContextMenu(def, { x, y, onClose: () => close({ restoreFocus: true }), context });
    document.body.appendChild(pos);
    clampContextMenuToViewport(pos);
    if (def.id === "editable_context_menu" && context.composerBoxTop > 0) {
      const mRect = (pos.firstElementChild || pos).getBoundingClientRect();
      const targetTop = Math.round(context.composerBoxTop - mRect.height - 6);
      if (targetTop >= 8 && mRect.bottom > context.composerBoxTop - 6) {
        pos.style.top = `${targetTop}px`;
      }
    }
    activeEl = pos;
    const popup = pos.firstElementChild;
    const firstItem = popup?.querySelector("[role='menuitem']:not([aria-disabled='true']), [role='menuitemcheckbox']:not([aria-disabled='true']), [role='menuitemradio']:not([aria-disabled='true'])");
    if (firstItem && typeof firstItem.focus === "function") {
      firstItem.setAttribute("data-highlighted", "");
      firstItem.focus({ preventScroll: true });
    } else if (popup && typeof popup.focus === "function") {
      popup.focus({ preventScroll: true });
    }
    dispatchContextMenuJs2Wasm(J2W_CTX_MENU_NODE.contextMenuOpen, J2W_EV_CLICK, {
      menuId: String(def.id || ""),
      target: String(def.targetAttr || ""),
      conversationId: String(context.conversationId || "")
    });
    return pos;
  };

  rootEl.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    const resolved = resolveContextMenuForElement(ev.target);
    if (!resolved || !resolved.def) return;
    const fileInfo = resolved.def === FILE_LINK_CONTEXT_MENU ? parseFileLinkTarget(resolved.host) : {};
    const targetText = (resolved.host.textContent || "").trim().slice(0, 4096);
    const convId = resolved.host.getAttribute("data-conversation-id") || resolved.host.getAttribute("data-id") || "";
    const convTitle =
      resolved.host.getAttribute("data-conversation-title") ||
      resolved.host.getAttribute("title") ||
      targetText.slice(0, 120);
    const projectName =
      resolved.host.getAttribute("data-project-name") ||
      resolved.host.getAttribute("data-project") ||
      "";
    const href = resolved.host.getAttribute("href") || "";
    const isTab = resolved.host.classList.contains("agy-tab");
    const pinnedAttr = resolved.host.getAttribute("data-pinned");
    const pinned = isTab || pinnedAttr === "true" || pinnedAttr === "1" || !!resolved.host.closest("[data-section='pinned'], #csg-pinned-list");
    const runningAttr = resolved.host.getAttribute("data-running");
    const running = runningAttr === "true" || runningAttr === "1" || !!resolved.host.querySelector(`[${TESTID_ATTR}='status-loading-spinner'], .agy-row-running`);
    const unreadAttr = resolved.host.getAttribute("data-unread");
    const unread = unreadAttr === "true" || unreadAttr === "1" || !!resolved.host.querySelector(`[${TESTID_ATTR}='status-unread-dot']`);
    const groupId = resolved.host.getAttribute("data-group-id") || "";
    const groupColor = resolved.host.getAttribute("data-group-color") || "";
    const groupCollapsed = resolved.host.getAttribute("data-collapsed") === "1" || resolved.host.getAttribute("data-collapsed") === "true";
    const sidebarEl = document.getElementById("sidebar-pane");
    const sidebarVisible = sidebarEl ? !sidebarEl.hidden && sidebarEl.getBoundingClientRect().width > 10 : true;
    const tabstripEl = document.getElementById("agy-browser-tabstrip");
    const tabBarEnabled = tabstripEl ? !tabstripEl.hidden : true;
    const tabBarPosition = tabstripEl?.getAttribute("data-position") === "bottom" ? "bottom" : "top";
    const sidebarPosition = document.body.getAttribute("data-sidebar-position") === "right" ? "right" : "left";
    const inSplitView =
      resolved.host.getAttribute("data-in-split") === "1" ||
      resolved.host.getAttribute("data-in-split") === "true" ||
      resolved.host.classList.contains("agy-tab-split");
    const multiMonitorActive =
      !!(typeof window !== "undefined" && window.agyMultiMonitorBridge && window.agyMultiMonitorBridge.active) ||
      document.body.getAttribute("data-multimonitor-active") === "1";
    const composerBox = ev.target && typeof ev.target.closest === "function" ? ev.target.closest("#agent-input-box") : null;
    const composerBoxTop = composerBox ? composerBox.getBoundingClientRect().top : 0;
    const sourceEl = resolved.host instanceof HTMLElement ? resolved.host : (ev.target instanceof HTMLElement ? ev.target : null);
    let selStart = null;
    let selEnd = null;
    let selRange = null;
    let selectedText = "";
    if (isTextInputEl(sourceEl)) {
      selStart = typeof sourceEl.selectionStart === "number" ? sourceEl.selectionStart : null;
      selEnd = typeof sourceEl.selectionEnd === "number" ? sourceEl.selectionEnd : null;
      if (selStart !== null && selEnd !== null && selEnd > selStart) {
        selectedText = String(sourceEl.value || "").slice(selStart, selEnd);
      }
    } else if (typeof window !== "undefined") {
      const sel = window.getSelection?.();
      if (sel && sel.rangeCount > 0) {
        selectedText = String(sel);
        try { selRange = sel.getRangeAt(0).cloneRange(); } catch {}
      }
    }
    open(resolved.def, ev.clientX, ev.clientY, {
      sourceEl,
      selStart,
      selEnd,
      selRange,
      selectedText,
      text: selectedText || targetText,
      targetText: targetText.slice(0, 120),
      composerBoxTop,
      conversationId: convId,
      conversationTitle: convTitle,
      projectName,
      href,
      pinned,
      running,
      unread,
      groupId,
      groupColor,
      groupCollapsed,
      tabBarEnabled,
      tabBarPosition,
      sidebarVisible,
      sidebarPosition,
      inSplitView,
      multiMonitorActive,
      ...fileInfo
    });
  });

  document.addEventListener("pointerdown", (ev) => {
    if (activeEl && !activeEl.contains(ev.target)) close();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && activeEl) {
      if (activeEl.__csgCloseInnermostSubmenu?.()) {
        ev.preventDefault();
        return;
      }
      close({ restoreFocus: true });
    }
  });

  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => {
      if (activeEl) clampContextMenuToViewport(activeEl);
    });
    window.addEventListener("csg:close-all-popovers", (ev) => {
      if (ev?.detail?.except !== "context-menus") close();
    });
  }

  if (typeof window !== "undefined") {
    window.CsgContextMenus = {
      open,
      close,
      renderContextMenu,
      clampContextMenuToViewport,
      computeRootMenuPlacement,
      computeSubmenuPlacement,
      pointInTriangle,
      findContextMenuById,
      findContextMenuByTarget,
      getPinnedTabCount,
      getMoveActiveFirstOnType,
      toggleMoveActiveFirstOnType,
      CONTEXT_MENU_REGISTRY,
      CONVERSATION_CONTEXT_MENU,
      TABSTRIP_CONTEXT_MENU,
      TABSTRIP_BAR_CONTEXT_MENU,
      TABSTRIP_GROUP_CONTEXT_MENU,
      TABSTRIP_GROUP_COLORS,
      TABSTRIP_FOLDER_GROUPS_SUBMENU,
      FILE_LINK_CONTEXT_MENU,
      FILES_CONTEXT_MENU,
      PLUGINS_SUBMENU,
      TITLEBAR_MORE_MENU,
      APP_LOGO_FILE_SUBMENU,
      APP_LOGO_ZOOM_SUBMENU,
      PAGE_CONTEXT_MENU,
      EDITABLE_CONTEXT_MENU
    };
  }

  return { open, close };
}
